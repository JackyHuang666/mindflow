/*!
 * MFWorld 效能統計（診斷工具，只在網址帶 ?perf=1 時載入；不改畫面、不改遊戲流程）
 *
 * 用法：https://jackyhuang666.github.io/mindflow/world/?perf=1            （可再加 &q=low|mid|high|ultra 比較畫質）
 * 面板：左下角。
 *   FPS／幀時間：用獨立的 requestAnimationFrame 量到的實際畫面更新間隔。
 *   Calls／三角面：每幀所有 renderer.render() 的加總（主畫面＋後製 pass；three r128 會在陰影 pass 之後才歸零，所以不含陰影）。
 *   陰影 pass：另外單獨統計（shadowCalls／shadowTris／shadowCpuMs），實際每幀總負擔 = 主畫面 + 陰影。
 *   CPU 繪製：每幀所有 renderer.render() 呼叫的 JS 提交時間（不含 GPU 實際執行時間）。
 *   貼圖估算：長寬 × 4 × mip（1.33）的 GPU 記憶體估算，不含 RenderTarget、壓縮貼圖會偏高。
 * 按鈕：
 *   錄 15 秒：邊走邊測，結束後顯示 平均／最低／p95 的 FPS 與平均 Calls／三角面。
 *   自動比對：約 35 秒，依序量 基準／空場景＋不用後製（這支手機在此頁的速度上限）／空場景／全部降載／基準複測，
 *             判斷是系統頻率上限還是場景太重；結束後全部還原。測試中畫面會短暫變化。
 *   複製：把最近一次報告（沒有則目前數值）的 JSON 複製起來；複製不了時會跳出文字框可以手動全選。
 *   －／＋：縮成一行。
 * 程式介面：window.__perf.report() 回傳目前報告；window.__perf.record(ms) 開始錄製。
 * 對遊戲的影響：只包裝 renderer.render 與多開一個 rAF 計時；關掉（沒有 ?perf=1）時完全不載入。
 */
(function () {
  "use strict";
  if (window.__perf) return;
  var d = document;

  /* ===== 純計算（可單獨測試） ===== */
  function pct(sorted, p) { if (!sorted.length) return 0; var i = Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length * p))); return sorted[i]; }
  function summarize(dts, buckets) {
    var n = dts.length; if (!n) return null;
    var sum = 0, i, s = dts.slice().sort(function (a, b) { return a - b; });
    for (i = 0; i < n; i++) sum += dts[i];
    var avgMs = sum / n, long33 = 0, long50 = 0;
    for (i = 0; i < n; i++) { if (dts[i] > 33.4) long33++; if (dts[i] > 50) long50++; }
    var calls = 0, tris = 0, cpu = 0, sC = 0, sT = 0, sU = 0, bn = buckets.length;
    for (i = 0; i < bn; i++) { calls += buckets[i].calls; tris += buckets[i].tris; cpu += buckets[i].cpu; sC += buckets[i].sCalls || 0; sT += buckets[i].sTris || 0; sU += buckets[i].sCpu || 0; }
    // 最低 FPS 以「最慢 1% 的幀」估算，比單一最慢幀穩定
    var worst1 = pct(s, 0.99);
    return {
      frames: n, avgFps: +(1000 / avgMs).toFixed(1), avgMs: +avgMs.toFixed(1),
      p50Ms: +pct(s, 0.5).toFixed(1), p95Ms: +pct(s, 0.95).toFixed(1), p99Ms: +worst1.toFixed(1), maxMs: +s[n - 1].toFixed(1),
      lowFps1pct: +(1000 / worst1).toFixed(1), framesOver33ms: long33, framesOver50ms: long50,
      callsPerFrame: bn ? Math.round(calls / bn) : 0, trisPerFrame: bn ? Math.round(tris / bn) : 0, cpuRenderMs: bn ? +(cpu / bn).toFixed(1) : 0,
      shadowCalls: bn ? Math.round(sC / bn) : 0, shadowTris: bn ? Math.round(sT / bn) : 0, shadowCpuMs: bn ? +(sU / bn).toFixed(1) : 0
    };
  }
  function refreshHz(dts) { // 用最快的 10% 幀間隔推估螢幕更新率
    if (dts.length < 20) return 0; var s = dts.slice().sort(function (a, b) { return a - b; });
    var ms = s[Math.floor(s.length * 0.1)] || 16.7, hz = 1000 / ms, c = [30, 48, 50, 60, 72, 90, 120, 144], best = c[0], k;
    for (k = 0; k < c.length; k++) if (Math.abs(c[k] - hz) < Math.abs(best - hz)) best = c[k];
    return best;
  }
  window.__perfCalc = { summarize: summarize, refreshHz: refreshHz }; // 給測試用

  /* ===== 等 world.js 建好 window.__world ===== */
  var tries = 0, wait = setInterval(function () {
    if (window.__world && window.__world.renderer && window.__world.scene) { clearInterval(wait); init(window.__world); }
    else if (++tries > 400) clearInterval(wait);          // 最多等 2 分鐘
  }, 300);

  function init(w) {
    var r = w.renderer, info = r.info, THREE = w.THREE;
    var ring = [], ringB = [], RING = 240;                 // 最近 240 幀（約 4 秒 @60）
    var bucket = { calls: 0, tris: 0, cpu: 0, sCalls: 0, sTris: 0, sCpu: 0 };
    var ab = null, lastAB = null, rec = null, lastReport = null, lastScan = null, scanT = -1e9, gpu = "";
    try { var gl = r.getContext(), ext = gl.getExtension("WEBGL_debug_renderer_info"); gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : ""; } catch (e) { }

    /* ---- 包裝 renderer.render：累計每幀 calls / triangles / CPU 提交時間 ---- */
    var orig = r.render;
    r.render = function (scene, camera) {
      var a = performance.now(), c0 = info.render.calls, t0 = info.render.triangles;
      orig.call(r, scene, camera);
      bucket.cpu += performance.now() - a;
      var c1 = info.render.calls, t1 = info.render.triangles;
      // info.autoReset 為真時，每次 render 開頭歸零，直接取值；否則取差
      if (info.autoReset !== false) { bucket.calls += c1; bucket.tris += t1; } else { bucket.calls += c1 - c0; bucket.tris += t1 - t0; }
    };

    /* ---- 包裝陰影 pass：量陰影圖每幀畫多少 calls / 三角面 / CPU 提交時間 ---- */
    try {
      var sm0 = r.shadowMap, sOrig = sm0.render;
      if (sOrig) sm0.render = function (lights, scene, camera) {
        var a = performance.now(), c0 = info.render.calls, t0 = info.render.triangles;
        sOrig.call(sm0, lights, scene, camera);
        bucket.sCpu += performance.now() - a;
        bucket.sCalls += info.render.calls - c0; bucket.sTris += info.render.triangles - t0;
      };
    } catch (e) { }

    /* ---- 場景掃描（每 5 秒一次，避免自己造成負擔） ---- */
    function scan() {
      var meshes = 0, vis = 0, inst = 0, instN = 0, cast = 0, noCull = 0, sprites = 0, points = 0, lights = {}, tex = {}, texMB = 0, bigTex = 0, sm = 0;
      w.scene.traverse(function (o) {
        if (o.isLight) { lights[o.type] = (lights[o.type] || 0) + 1; if (o.isDirectionalLight && o.shadow) sm = o.shadow.mapSize.x; }
        if (o.isSprite) sprites++; if (o.isPoints) points++;
        if (o.isMesh) {
          meshes++; if (o.visible) vis++; if (o.castShadow) cast++; if (o.frustumCulled === false) noCull++;
          if (o.isInstancedMesh) { inst++; instN += o.count; }
          var ms = Array.isArray(o.material) ? o.material : [o.material];
          for (var i = 0; i < ms.length; i++) { var m = ms[i]; if (!m) continue; for (var k in m) { var v = m[k]; if (v && v.isTexture && !tex[v.uuid]) { var im = v.image, wd = im && (im.width || im.videoWidth) || 0, ht = im && (im.height || im.videoHeight) || 0; tex[v.uuid] = 1; texMB += wd * ht * 4 * (v.generateMipmaps !== false ? 1.33 : 1) / 1048576; if (wd >= 1024 || ht >= 1024) bigTex++; } } }
        }
      });
      var st = w.ctx && w.ctx.stats || {};
      lastScan = { staticMeshes: st.staticMeshes || null, chunkCell: st.chunkCell == null ? null : st.chunkCell, staticVerts: st.staticVerts == null ? null : st.staticVerts, indexed: st.indexed == null ? null : st.indexed, meshes: meshes, visibleMeshes: vis, instancedMeshes: inst, instanceTotal: instN, shadowCasters: cast, frustumCulledOff: noCull, sprites: sprites, points: points, lights: lights, shadowMapSize: sm, texturesScanned: Object.keys(tex).length, texturesOver1024: bigTex, texMBEstimate: Math.round(texMB) };
    }

    /* ---- 報告 ---- */
    function env() {
      var cv = r.domElement, mem = performance.memory;
      return {
        time: new Date().toISOString(), url: location.pathname + location.search, quality: w.quality,
        ua: navigator.userAgent, touchPoints: navigator.maxTouchPoints || 0, cores: navigator.hardwareConcurrency || 0, deviceMemoryGB: navigator.deviceMemory || 0,
        gpu: gpu, dpr: window.devicePixelRatio, pixelRatio: r.getPixelRatio(), canvas: [cv.width, cv.height], viewport: [innerWidth, innerHeight],
        refreshHz: refreshHz(ring), post: !!w.post, jsHeapMB: mem ? Math.round(mem.usedJSHeapSize / 1048576) : null,
        glMemory: { geometries: info.memory.geometries, textures: info.memory.textures, programs: info.programs ? info.programs.length : null },
        focus: d.hasFocus(), visibility: d.visibilityState
      };
    }
    function report(source) {
      var s = source || summarize(ring, ringB);
      return { env: env(), perf: s, scene: lastScan, reliable: d.hasFocus() && d.visibilityState === "visible", ab: lastAB };
    }

    /* ---- 分區成本盤點（地圖規劃用；只在電腦上有意義：手機上傳後會釋放 CPU 端頂點資料）----
       把靜態網格逐三角形、實例化物件逐實例，依位置分到最近的地圖中心，回報每區的三角面／實例／網格數。 */
    var REGIONS = [   // 中心（公尺 = 配置單位 × 5），名稱對應 academy-hub.js 的島與入口
      ["智慧殿堂區", 0, -60], ["入口觀景台", 0, 170], ["智慧村", -180, 2.5], ["養生村", -177, -130],
      ["共創村", 147, 20], ["導師村", 175, -100], ["世界樹浮島", 202, -300], ["圓滿村", 117, 130]];
    function regionOf(x, z) {
      var best = -1, bd = 1e18, i, dx, dz, d;
      for (i = 0; i < REGIONS.length; i++) { dx = x - REGIONS[i][1]; dz = z - REGIONS[i][2]; d = dx * dx + dz * dz; if (d < bd) { bd = d; best = i; } }
      return Math.sqrt(bd) > 260 ? REGIONS.length : best;
    }
    /* ---- 靜態面數排行：建地圖時記下每個零件（名稱、面數、位置、材質），回報最重的零件、各區最重的零件、熱點格子。手機也能用 ---- */
    function statics() {
      var st = w.ctx && w.ctx.batchStat; if (!st) return { error: "沒有記錄：網址要帶 ?perf=1 或 ?bstat=1" };
      var byL = {}, byR = {}, cells = {}, byM = {}, total = 0, i, p, matName = {};
      Object.keys(w.ctx.mats || {}).forEach(function (k) { matName[w.ctx.mats[k].uuid] = k; });
      for (i = 0; i < st.length; i++) {
        p = st[i]; total += p[1];
        var L = byL[p[0]] || (byL[p[0]] = { name: p[0], uses: 0, triEach: p[1], tris: 0 }); L.uses++; L.tris += p[1];
        var ri = regionOf(p[2], p[3]), rn = ri < REGIONS.length ? REGIONS[ri][0] : "其他／遠景", R = byR[rn] || (byR[rn] = { name: rn, tris: 0, parts: 0, labels: {} });
        R.tris += p[1]; R.parts++; R.labels[p[0]] = (R.labels[p[0]] || 0) + p[1];
        var ck = Math.floor(p[2] / 100) * 100 + "," + Math.floor(p[3] / 100) * 100, C = cells[ck] || (cells[ck] = { cell: "x" + ck.split(",")[0] + "~+100,z" + ck.split(",")[1] + "~+100", tris: 0, labels: {} });
        C.tris += p[1]; C.labels[p[0]] = (C.labels[p[0]] || 0) + p[1];
        var mn = matName[p[4]] || p[4].slice(0, 6), M = byM[mn] || (byM[mn] = { material: mn, tris: 0, parts: 0 }); M.tris += p[1]; M.parts++;
      }
      function top(o, n) { return Object.keys(o).map(function (k) { return { name: k, tris: Math.round(o[k]), pct: +(o[k] / total * 100).toFixed(1) }; }).sort(function (a, b) { return b.tris - a.tris; }).slice(0, n); }
      var out = { totalPartTris: Math.round(total), parts: st.length, note: "這是合併前的零件三角面總數（含手機降級前），用來找最重的零件；各項占比為占總零件面數的百分比",
        topParts: Object.keys(byL).map(function (k) { return byL[k]; }).sort(function (a, b) { return b.tris - a.tris; }).slice(0, 30).map(function (l) { return { part: l.name, uses: l.uses, triEach: Math.round(l.triEach), tris: Math.round(l.tris), pct: +(l.tris / total * 100).toFixed(1) }; }),
        regions: Object.keys(byR).map(function (k) { var r = byR[k]; return { name: r.name, tris: Math.round(r.tris), pct: +(r.tris / total * 100).toFixed(1), parts: r.parts, top: top(r.labels, 6) }; }).sort(function (a, b) { return b.tris - a.tris; }),
        hotCells: Object.keys(cells).map(function (k) { var c = cells[k]; return { cell: c.cell, tris: Math.round(c.tris), pct: +(c.tris / total * 100).toFixed(1), top: top(c.labels, 3) }; }).sort(function (a, b) { return b.tris - a.tris; }).slice(0, 12),
        materials: Object.keys(byM).map(function (k) { return byM[k]; }).sort(function (a, b) { return b.tris - a.tris; }).slice(0, 15).map(function (m) { return { material: m.material, tris: Math.round(m.tris), pct: +(m.tris / total * 100).toFixed(1), parts: m.parts }; }) };
      return out;
    }
    function regions() {
      var names = REGIONS.map(function (q) { return q[0]; }).concat(["其他／遠景"]), out = names.map(function (n) { return { name: n, staticTris: 0, instTris: 0, instances: 0, staticMeshes: 0, instMeshes: 0, otherMeshes: 0, sprites: 0, shadowCastTris: 0 }; });
      var v = new THREE.Vector3(), m4 = new THREE.Matrix4(), skipped = 0;
      w.scene.updateMatrixWorld(true);
      w.scene.traverse(function (o) {
        if (o.isSprite) { o.getWorldPosition(v); out[regionOf(v.x, v.z)].sprites++; return; }
        if (!o.isMesh || !o.geometry) return;
        var g = o.geometry, pos = g.attributes && g.attributes.position;
        if (!pos || !pos.array) { skipped++; return; }
        var idx = g.index ? g.index.array : null, triN = (idx ? idx.length : pos.count) / 3, i, a, b, c, ar = pos.array, e = o.matrixWorld.elements;
        if (o.isInstancedMesh) {
          var R = out[0], n = o.count, im = o.instanceMatrix.array, k;
          for (k = 0; k < n; k++) { var tx = im[k * 16 + 12], ty = im[k * 16 + 13], tz = im[k * 16 + 14]; v.set(tx, ty, tz).applyMatrix4(o.matrixWorld); R = out[regionOf(v.x, v.z)]; R.instTris += triN; R.instances++; if (k === 0) R.instMeshes++; if (o.castShadow) R.shadowCastTris += triN; }
          return;
        }
        // 靜態網格：每 N 個三角形抽一個，估算分區比例（N 隨大小調整，避免卡住）
        var step = triN > 400000 ? 7 : triN > 100000 ? 3 : 1, cnt = [], r0;
        for (r0 = 0; r0 < out.length; r0++) cnt[r0] = 0;
        for (i = 0; i < triN; i += step) {
          a = idx ? idx[i * 3] : i * 3; b = idx ? idx[i * 3 + 1] : i * 3 + 1; c = idx ? idx[i * 3 + 2] : i * 3 + 2;
          var x = (ar[a * 3] + ar[b * 3] + ar[c * 3]) / 3, y = (ar[a * 3 + 1] + ar[b * 3 + 1] + ar[c * 3 + 1]) / 3, z = (ar[a * 3 + 2] + ar[b * 3 + 2] + ar[c * 3 + 2]) / 3;
          v.set(x, y, z).applyMatrix4(o.matrixWorld); cnt[regionOf(v.x, v.z)]++;
        }
        for (r0 = 0; r0 < out.length; r0++) if (cnt[r0]) { var t = cnt[r0] * step; out[r0].staticTris += t; if (o.castShadow) out[r0].shadowCastTris += t; out[r0].staticMeshes++; }
      });
      out.forEach(function (q) { q.staticTris = Math.round(q.staticTris); q.shadowCastTris = Math.round(q.shadowCastTris); q.totalTris = q.staticTris + q.instTris; });
      return { quality: w.quality, buildMs: w.ctx && w.ctx.stats && w.ctx.stats.buildMs || null, skippedMeshesNoCpuData: skipped, regions: out };
    }
    window.__perf = { statics: function () { return statics(); }, report: function () { return report(); }, record: function (ms) { startRec(ms); }, last: function () { return lastReport; }, regions: regions };

    /* ---- 面板 ---- */
    var box = d.createElement("div");
    box.style.cssText = "position:fixed;left:max(6px,env(safe-area-inset-left));bottom:max(6px,env(safe-area-inset-bottom));z-index:99999;font:11px/1.35 ui-monospace,Menlo,Consolas,monospace;color:#d8ffe6;background:rgba(0,0,0,.62);border-radius:8px;padding:6px 8px;max-width:min(92vw,330px);pointer-events:none;user-select:none;-webkit-user-select:none;white-space:pre;";
    var txt = d.createElement("div"), bar = d.createElement("div");
    bar.style.cssText = "display:flex;gap:6px;margin-top:5px;pointer-events:auto;";
    function btn(label, fn) {
      var b = d.createElement("button"); b.textContent = label; b.type = "button";
      b.style.cssText = "font:inherit;color:#fff;background:rgba(60,110,200,.85);border:0;border-radius:6px;padding:4px 9px;min-height:28px;";
      ["pointerdown", "touchstart", "mousedown"].forEach(function (ev) { b.addEventListener(ev, function (e) { e.stopPropagation(); }, { passive: true }); });
      b.addEventListener("click", function (e) { e.stopPropagation(); fn(); }); return b;
    }
    var bRec = btn("錄 15 秒", function () { startRec(15000); }), bCopy = btn("複製", copy), bMin = btn("－", function () { mini = !mini; bMin.textContent = mini ? "＋" : "－"; bar.style.display = mini ? "none" : "flex"; draw(); });
    var bAB = btn("自動比對", function () { runAB(); });
    var bReg = btn("分區成本", function () {            // 電腦上用：逐區統計三角面／實例（手機上傳後 CPU 端頂點已釋放，不適用）
      setNote("計算中…", 20000);
      setTimeout(function () {
        var rr; try { rr = regions(); } catch (e) { setNote("分區成本失敗：" + e.message, 8000); return; }
        lastReport = lastReport || report(); lastReport.regions = rr; copy(); setNote("分區成本已放進報告並複製", 6000);
      }, 50);
    });
    var bPl = btn("植栽成本", function () {            // 新登記植栽（world-plants.js）：每種的實例數、三角面、繪製呼叫、是否超標
      if (!window.MFWorld || !window.MFWorld.plants) { setNote("沒有載入植栽登記工具", 5000); return; }
      lastReport = lastReport || report(); lastReport.plants = window.MFWorld.plants.report(w.scene); copy(); setNote("植栽成本已放進報告並複製（" + lastReport.plants.species.length + " 種）", 6000);
    });
    var bSt = btn("靜態面數排行", function () {
      var r = statics(); if (r.error) { setNote(r.error, 6000); return; }
      lastReport = lastReport || report(); lastReport.statics = r; copy(); setNote("靜態面數排行已放進報告並複製", 6000);
    });
    bar.appendChild(bRec); bar.appendChild(bAB); bar.appendChild(bReg); bar.appendChild(bPl); bar.appendChild(bSt); bar.appendChild(bCopy); bar.appendChild(bMin);
    box.appendChild(txt); box.appendChild(bar); d.body.appendChild(box);
    var mini = false, note = "", noteT = 0;

    function startRec(ms) { rec = { end: performance.now() + (ms || 15000), dts: [], bs: [] }; bRec.textContent = "錄製中…"; }
    function finishRec() {
      var s = summarize(rec.dts, rec.bs); lastReport = report(s); lastReport.perf.recordedSeconds = Math.round(rec.dts.reduce(function (a, b) { return a + b; }, 0) / 100) / 10; lastReport.recorded = true;
      rec = null; bRec.textContent = "錄 15 秒"; setNote("錄製完成：平均 " + lastReport.perf.avgFps + " FPS，最低(1%) " + lastReport.perf.lowFps1pct + " FPS", 12000);
      try { console.log("[perf] 15秒報告", JSON.stringify(lastReport)); } catch (e) { }
    }
    /* ---- 自動 A/B：暫時關掉某一項，量幀時間差（全部可還原，只在 ?perf=1 使用） ---- */
    function sleep(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
    function hideWhere(test) {                                // 隱藏符合條件的物件，回傳還原函式
      var list = []; w.scene.traverse(function (o) { if (o.visible && test(o)) list.push(o); });
      list.forEach(function (o) { o.visible = false; });
      return function () { list.forEach(function (o) { o.visible = true; }); };
    }
    function setRes(pr) {                                     // 改繪圖解析度（含後製緩衝），不動畫面比例
      var cv = r.domElement, W = cv.clientWidth || innerWidth, H = cv.clientHeight || innerHeight, comp = w.postPasses && w.postPasses.comp;
      r.setPixelRatio(pr); r.setSize(W, H, false); if (comp) { comp.setPixelRatio(pr); comp.setSize(W, H); }
    }
    function combo(list) { var undos = list.map(function (f) { return f(); }); return function () { for (var i = undos.length - 1; i >= 0; i--) undos[i](); }; }
    function xShadow() { var was = w.shadowEvery; w.shadowEvery = 1e9; return function () { w.shadowEvery = was; }; }
    function xInst() { return hideWhere(function (o) { return o.isInstancedMesh; }); }
    function instKind(o) {   // 實例化植栽分類：草葉／樹葉片(2 面方片)／花與其他
      if (!o.isInstancedMesh) return null; var g = o.geometry, t = (g.index ? g.index.count : g.attributes.position.count) / 3;
      if (/blade/i.test(g.name || "")) return "grass"; if (!g.name && t === 2) return "leaf"; return "other";
    }
    function xGrass() { return hideWhere(function (o) { return instKind(o) === "grass"; }); }
    function xLeaf() { return hideWhere(function (o) { return instKind(o) === "leaf"; }); }
    function xFlower() { return hideWhere(function (o) { return instKind(o) === "other"; }); }
    function xTrans() { return hideWhere(function (o) { return o.isSprite || o.isPoints || (o.isMesh && o.material && !Array.isArray(o.material) && o.material.transparent); }); }
    function xRes() { var pr = r.getPixelRatio(); setRes(0.6); return function () { setRes(pr); }; }
    function xNoPost() {
      var comp = w.postPasses && w.postPasses.comp; if (!comp) return function () { };
      var o = comp.render; comp.render = function () { r.render(w.scene, w.camera); }; return function () { comp.render = o; };
    }
    function xEmpty() { var v = w.scene.visible; w.scene.visible = false; return function () { w.scene.visible = v; }; }   // 場景整個不畫（天空背景與後製仍在）
    var EXPS = [
      { id: "base", name: "基準", on: function () { return function () { }; } },
      { id: "empty_nopost", name: "空場景＋不用後製(速度上限)", on: function () { return combo([xEmpty, xNoPost]); } },
      { id: "empty", name: "空場景(保留後製)", on: function () { return combo([xEmpty]); } },
      { id: "x_shadow", name: "只關陰影", on: function () { return xShadow(); } },
      { id: "x_inst", name: "只隱藏草樹花(實例化)", on: function () { return xInst(); } },
      { id: "x_grass", name: "只隱藏草葉(realBlade)", on: function () { return xGrass(); } },
      { id: "x_leaf", name: "只隱藏樹葉片(2面方片)", on: function () { return xLeaf(); } },
      { id: "x_flower", name: "只隱藏花與其他實例化", on: function () { return xFlower(); } },
      { id: "x_trans", name: "只隱藏透明特效/Sprite", on: function () { return xTrans(); } },
      { id: "x_post", name: "只關後製", on: function () { return xNoPost(); } },
      { id: "alloff", name: "全部降載(陰影+草樹花+透明特效+解析度0.6)", on: function () { return combo([xShadow, xInst, xTrans, xRes]); } },
      { id: "base2", name: "基準(複測)", on: function () { return function () { }; } }
    ];
    function runAB() {
      if (ab || rec) return;
      ab = { col: null }; var res = [], undo = null;
      bAB.textContent = "比對中…"; setNote("自動比對開始，約 35 秒，請保持不動、畫面會短暫變化", 8000);
      (async function () {
        try {
          for (var i = 0; i < EXPS.length; i++) {
            var e = EXPS[i]; setNote("比對 " + (i + 1) + "/" + EXPS.length + "：" + e.name, 9000);
            undo = e.on(); await sleep(1500);                 // 等畫面穩定（含解析度重建）
            ab.col = { dts: [], bs: [] }; await sleep(4500);
            var sm = summarize(ab.col.dts, ab.col.bs); ab.col = null;
            undo(); undo = null; await sleep(800);
            if (sm) res.push({ id: e.id, name: e.name, avgMs: sm.avgMs, avgFps: sm.avgFps, p95Ms: sm.p95Ms, calls: sm.callsPerFrame, tris: sm.trisPerFrame, cpuRenderMs: sm.cpuRenderMs });
          }
          var b = res[0] ? res[0].avgMs : 0;
          res.forEach(function (x) { x.deltaMs = +(x.avgMs - b).toFixed(1); });
          lastAB = { results: res, note: "deltaMs 為相對第一次基準的平均幀時間差，負數＝省下的時間；基準與複測差距大代表量測不穩定。空場景＋不用後製仍遠低於60FPS，代表是系統/瀏覽器頻率上限，不是場景負載。" };
          setNote("自動比對完成，可按『複製』", 15000);
          try { console.log("[perf] A/B", JSON.stringify(lastAB)); } catch (er) { }
        } catch (err) { setNote("比對中斷：" + err.message, 8000); }
        finally { if (undo) { try { undo(); } catch (er) { } } ab = null; bAB.textContent = "自動比對"; }
      })();
    }
    function setNote(t, ms) { note = t; noteT = performance.now() + (ms || 4000); }
    function copy() {
      var text = JSON.stringify(lastReport || report(), null, 1);
      function fallback() {
        var ta = d.createElement("textarea"); ta.value = text; ta.readOnly = true;
        ta.style.cssText = "position:fixed;left:8px;right:8px;top:8px;bottom:40%;z-index:100000;font:11px monospace;background:#101820;color:#cfe;border:1px solid #4a8;border-radius:8px;padding:8px;";
        var close = btn("關閉", function () { ta.remove(); close.remove(); }); close.style.cssText += "position:fixed;right:12px;top:12px;z-index:100001;pointer-events:auto;";
        d.body.appendChild(ta); d.body.appendChild(close); ta.focus(); ta.select();
        setNote("請長按全選並複製文字框內容", 6000);
      }
      try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { setNote("已複製報告", 3000); }, fallback); else fallback(); } catch (e) { fallback(); }
    }

    function fmt(n) { return n >= 1e6 ? (n / 1e6).toFixed(2) + "M" : n >= 1e3 ? (n / 1e3).toFixed(0) + "k" : String(n); }
    function draw() {
      var s = summarize(ring, ringB); if (!s) return;
      var e = env(), warn = (d.hasFocus() && d.visibilityState === "visible") ? "" : "  ⚠ 無焦點/隱藏，數值不準";
      var line1 = "FPS " + s.avgFps + "  " + s.avgMs + "ms  p95 " + s.p95Ms + "ms  (" + e.refreshHz + "Hz)";
      if (mini) { txt.textContent = line1 + warn; return; }
      var L = [line1 + warn,
        "低1% " + s.lowFps1pct + "FPS  >33ms:" + s.framesOver33ms + "/" + s.frames,
        "主畫面 Calls " + s.callsPerFrame + "  三角面 " + fmt(s.trisPerFrame) + "  CPU繪製 " + s.cpuRenderMs + "ms",
        "陰影 pass（另計）：" + s.shadowCalls + " calls / " + fmt(s.shadowTris) + " 面（隔幀時為平均）  CPU " + s.shadowCpuMs + "ms",
        "畫質 " + e.quality + "  PR " + e.pixelRatio + "  畫布 " + e.canvas[0] + "×" + e.canvas[1] + (e.post ? "  後製" : "")];
      if (lastScan) L.push("Mesh " + lastScan.meshes + "(見" + lastScan.visibleMeshes + ")  實例 " + lastScan.instancedMeshes + "/" + fmt(lastScan.instanceTotal) + "  光 " + Object.keys(lastScan.lights).map(function (k) { return k.replace("Light", "") + lastScan.lights[k]; }).join(" "),
        "靜態 " + lastScan.staticMeshes + "塊 頂點 " + (lastScan.staticVerts == null ? "?" : fmt(lastScan.staticVerts)) + (lastScan.indexed ? " 索引" : " 非索引") + "  陰影 " + lastScan.shadowCasters + "個/" + lastScan.shadowMapSize + "  免裁切 " + lastScan.frustumCulledOff + "  Sprite " + lastScan.sprites,
        "貼圖 " + e.glMemory.textures + "張 ≈" + lastScan.texMBEstimate + "MB(估)  >1024:" + lastScan.texturesOver1024,
        "幾何 " + e.glMemory.geometries + "  程式 " + e.glMemory.programs + (e.jsHeapMB != null ? "  JS堆 " + e.jsHeapMB + "MB" : ""));
      if (rec) L.push("● 錄製中，剩 " + Math.max(0, Math.ceil((rec.end - performance.now()) / 1000)) + " 秒（請正常移動）");
      else if (lastReport && lastReport.recorded) L.push("上次15秒：" + lastReport.perf.avgFps + " FPS / 低1% " + lastReport.perf.lowFps1pct + " / " + lastReport.perf.callsPerFrame + " calls / " + fmt(lastReport.perf.trisPerFrame) + " 面");
      if (lastAB && !ab) { L.push("A/B 平均幀時間(ms，括號為差)："); lastAB.results.forEach(function (x) { L.push(" " + x.name + " " + x.avgMs + (x.id === "base" ? "" : " (" + (x.deltaMs > 0 ? "+" : "") + x.deltaMs + ")")); }); }
      if (note && performance.now() < noteT) L.push(note);
      txt.textContent = L.join("\n");
    }

    /* ---- 獨立的 rAF 計時（只量間隔，不碰場景） ---- */
    var last = 0, lastDraw = 0;
    function tick(t) {
      requestAnimationFrame(tick);
      if (last) {
        var dt = t - last;
        if (dt < 1000) {                                       // 超過 1 秒視為切換分頁／暫停，不計入
          if (ab && ab.col) { ab.col.dts.push(dt); ab.col.bs.push(bucket); }
          ring.push(dt); ringB.push(bucket); if (ring.length > RING) { ring.shift(); ringB.shift(); }
          if (rec) { rec.dts.push(dt); rec.bs.push(bucket); if (performance.now() >= rec.end) finishRec(); }
        }
      }
      bucket = { calls: 0, tris: 0, cpu: 0, sCalls: 0, sTris: 0, sCpu: 0 };                // 第一幀也歸零，避免把載入期的計數算進平均
      last = t;
      var now = performance.now();
      if (now - scanT > 5000) { scanT = now; try { scan(); } catch (e) { } }
      if (now - lastDraw > 500) { lastDraw = now; draw(); }
    }
    requestAnimationFrame(tick);
  }
})();
