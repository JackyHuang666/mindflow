/*!
 * MFWorld Real — 寫實風格景物（入口觀景台先試做，之後逐區擴大）
 *   c.realEntrance({ x, z, h, r, reg })：大理石廣場與步道、金色鑲嵌、鏤空大理石護欄（嵌藍水晶）、
 *     藍寶石水晶燈、沿步道彎曲的金邊花台、寫實草皮、櫸木老樹、櫻花樹、樹下植被（蕨類、苔蘚岩石、花叢）。
 *   樹皮、葉片、草皮、岩石貼圖：Poly Haven CC0（tex/cc0/CREDITS.md）。其他全部以程式生成。
 *   依畫質自動減量（low／手機／mid／high）。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld, P = NS.Ctx.prototype, rng = NS.util.rng;

  P.realQ = function () { return this.low ? 0.25 : this.phone ? 0.4 : this.q === "mid" ? 0.6 : 1; };
  P.realTex = function (name, srgb, rx, ry, rot) {
    var k = "realtex_" + name + "_" + (rx || 1) + "_" + (ry || 1) + "_" + (rot || 0); if (this.mats[k]) return this.mats[k];
    var THREE = this.THREE, small = this.low || this.phone, t = new THREE.TextureLoader().load((w.WORLD_TEX_BASE || "tex/") + "cc0/" + name, small ? function (tx) {
      // 手機／低畫質：貼圖縮成 512（顯示記憶體少 3/4，避免 iPhone 載入 3D 學院時因記憶體不足被系統關掉）
      var im = tx.image; if (!im || (im.width || 0) <= 512) return; var cv = document.createElement("canvas"); cv.width = cv.height = 512; cv.getContext("2d").drawImage(im, 0, 0, 512, 512); tx.image = cv; tx.needsUpdate = true;
    } : undefined);
    if (srgb) t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx || 1, ry || rx || 1); t.anisotropy = this.opt.aniso || 1;
    if (rot) t.rotation = rot; return (this.mats[k] = t);
  };

  /** 加入大量重複物件：依實際位置算出包圍球（避免整批被誤判在畫面外而消失） */
  // 遠處的小東西（草葉、花、灌叢、落花、蕨類）超過距離就不畫，減輕手機負擔
  var baseUpdate = P.update;
  P.update = function (t, dt, camPos) {
    if (baseUpdate) baseUpdate.apply(this, arguments);
    var L = this._realLod, T = this._realThin, now = performance.now(); if ((!L && !T) || !camPos || now - (this._lodT || 0) < 250) return; this._lodT = now;
    var k = this.phone || this.low ? 0.75 : 1;
    if (L) for (var i = 0; i < L.length; i++) { var e = L[i]; e.im.visible = camPos.distanceTo(e.c) - e.r < e.d * k; }
    // 樹葉片距離分級（只在手機／低畫質）：離樹冠邊緣越遠，只畫前面一部分葉片（實例順序本來就隨機散布，截斷後仍均勻）。檔位切換有 6 m 緩衝避免閃動。
    if (T) for (var j = 0; j < T.length; j++) {
      var t2 = T[j], d = camPos.distanceTo(t2.c) - t2.r, lv = t2.lv;
      while (lv < LEAF_T.length && d > LEAF_T[lv] + 6) lv++; while (lv > 0 && d < LEAF_T[lv - 1] - 6) lv--;
      if (lv !== t2.lv) { t2.lv = lv; t2.im.count = Math.max(1, Math.ceil(t2.n * LEAF_F[lv])); }
    }
  };
  var LEAF_T = [35, 70, 120], LEAF_F = [1, 0.75, 0.55, 0.4];   // 樹冠邊緣距離（m）→ 保留的葉片比例
  P.realAdd = function (im, lod, thin) {
    var THREE = this.THREE, n = im.count, m = new THREE.Matrix4(), p = new THREE.Vector3(), box = new THREE.Box3();
    var mxS = 2; for (var i = 0; i < n; i++) { im.getMatrixAt(i, m); p.setFromMatrixPosition(m); box.expandByPoint(p); var e = m.elements; mxS = Math.max(mxS, Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10])); }   // mxS＝實例最大縮放（包圍球邊界要夠大，視錐裁切才不會誤裁邊緣）
    var g = im.geometry.clone(), sp = new THREE.Sphere(); if (!g.boundingSphere) g.computeBoundingSphere(); box.getBoundingSphere(sp); sp.radius += (g.boundingSphere.radius + g.boundingSphere.center.length()) * mxS + 1; g.boundingSphere = sp; im.geometry = g;
    if (!/[?&]fc=0(&|$)/.test(location.search)) im.frustumCulled = true;   // three r128 的 InstancedMesh 預設不做視錐裁切；這裡包圍球已設成整批實例的範圍，可以安全開啟（?fc=0 關閉做對照）
    this.live.add(im); if (lod) (this._realLod || (this._realLod = [])).push({ im: im, c: sp.center.clone(), r: sp.radius, d: lod });
    if (thin && (this.phone || this.low) && !/[?&]lf=0(&|$)/.test(location.search) && n > 300 && sp.radius < 60) (this._realThin || (this._realThin = [])).push({ im: im, c: sp.center.clone(), r: sp.radius, n: n, lv: 0 });   // 葉片距離分級；?lf=0 關閉做對照
    return im;
  };

  /* ---------------- 程式貼圖：大理石板（金色細裂紋）、白大理石、金色鑲嵌圓紋、櫻花 ---------------- */
  function canvasTex(THREE, N, draw, srgb) { var c = document.createElement("canvas"); c.width = c.height = N; draw(c.getContext("2d"), N); var t = new THREE.CanvasTexture(c); if (srgb) t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
  /** 戶外鋪路磁磚（使用者提供的 ambientCG Travertine001）：一張貼圖＝3 m 見方，磁磚 1.5 × 0.75 m、交錯鋪；每塊磚取石材不同的位置（部分翻轉），紋路不會整片重複。
   *  nor＝true 畫法線貼圖（每塊磚貼石材的法線，磚縫畫成往下凹的溝）。 */
  function travertine(THREE, img, N, seed, nor) {
    var r = rng(seed);
    return canvasTex(THREE, N, function (g) {
      g.fillStyle = nor ? "rgb(128,128,255)" : "#cbbfa8"; g.fillRect(0, 0, N, N);
      var rows = 4, cols = 2, w0 = N / cols, h0 = N / rows, sw = img.width, sh = img.height;
      for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) {
        var off = y % 2 ? w0 / 2 : 0, sy = r() * (sh * 0.5), flip = r() < 0.5, sx = r() * sw * 0.15;
        [0, -N].forEach(function (wrap) {
          var X = x * w0 + off + (off ? wrap : 0); if (!off && wrap) return;
          g.save(); g.beginPath(); g.rect(X, y * h0, w0, h0); g.clip();
          if (flip && !nor) { g.translate(X + w0, y * h0 + h0); g.scale(-1, -1); g.drawImage(img, sx, sy, sw * 0.85, sh * 0.5, 0, 0, w0, h0); }
          else g.drawImage(img, sx, sy, sw * 0.85, sh * 0.5, X, y * h0, w0, h0);
          g.restore();
          if (!nor) { g.fillStyle = "rgba(" + (r() < 0.5 ? "255,250,240," : "60,50,40,") + (r() * 0.07) + ")"; g.fillRect(X, y * h0, w0, h0); }   // 每塊磚深淺略有不同
        });
      }
      // 磚縫
      var gw = Math.max(2, 4 * N / 1024);
      var line = function (x0, y0, x1, y1) { if (nor) { g.lineWidth = gw * 1.6; g.strokeStyle = "rgb(128,128,235)"; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
        g.lineWidth = gw; g.strokeStyle = nor ? "rgb(128,128,200)" : "rgba(92,80,66,0.85)"; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
      for (y = 0; y <= rows; y++) { line(0, y * h0, N, y * h0); if (y < rows) for (x = 0; x <= cols; x++) { var xx = (x * w0 + (y % 2 ? w0 / 2 : 0)) % N; line(xx, y * h0, xx, (y + 1) * h0); if (xx === 0) line(N, y * h0, N, (y + 1) * h0); } }
    }, !nor);
  }
  function marble(THREE, slab, N, seed) {
    var r = rng(seed);
    return canvasTex(THREE, N, function (g) {
      g.fillStyle = "#efe4d6"; g.fillRect(0, 0, N, N);
      var rows = slab ? 4 : 1, cols = slab ? 2 : 1;
      for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) {
        var off = slab && y % 2 ? N / cols / 2 : 0, w0 = N / cols, h0 = N / rows, y0 = y * h0;
        [0, -N].forEach(function (wrap) {
          var X = x * w0 + off + (off ? wrap : 0); if (!off && wrap) return;
          g.save(); g.beginPath(); g.rect(X, y0, w0, h0); g.clip();
          var hue = 30 + r() * 12, li = 80 + r() * 8; g.fillStyle = "hsl(" + hue + ",34%," + li + "%)"; g.fillRect(X, y0, w0, h0);
          for (var v = 0; v < 9; v++) { g.strokeStyle = "hsla(" + (hue + r() * 10) + ",22%," + (40 + r() * 25) + "%," + (0.3 + r() * 0.35) + ")"; g.lineWidth = (0.8 + r() * 2.8) * N / 1024; g.beginPath(); var px = X + r() * w0, py = y0 + r() * h0; g.moveTo(px, py); for (var t = 0; t < 14; t++) { px += (r() - 0.3) * w0 * 0.12; py += (r() - 0.5) * h0 * 0.12; g.lineTo(px, py); } g.stroke(); }
          var gr = g.createRadialGradient(X + w0 * r(), y0 + h0 * r(), 0, X + w0 / 2, y0 + h0 / 2, w0); gr.addColorStop(0, "rgba(255,248,235,0.35)"); gr.addColorStop(1, "rgba(200,180,160,0.12)"); g.fillStyle = gr; g.fillRect(X, y0, w0, h0); g.restore();
        });
      }
      if (slab) {
        g.strokeStyle = "rgba(120,100,80,0.75)"; g.lineWidth = 5 * N / 1024;
        for (y = 0; y <= rows; y++) { g.beginPath(); g.moveTo(0, y * N / rows); g.lineTo(N, y * N / rows); g.stroke(); for (x = 0; x <= cols; x++) { var xx = (x * N / cols + (y % 2 ? N / cols / 2 : 0)) % N; if (y < rows) { g.beginPath(); g.moveTo(xx, y * N / rows); g.lineTo(xx, (y + 1) * N / rows); g.stroke(); } } }
        g.lineCap = "round";
        for (var k = 0; k < 9; k++) { var px2 = r() * N, py2 = r() * N, dx = (r() - 0.5) * 2, dy = (r() - 0.5) * 2; g.strokeStyle = "rgba(205,150,45," + (0.5 + r() * 0.35) + ")"; g.lineWidth = (0.7 + r() * 1.1) * N / 1024; g.beginPath(); g.moveTo(px2, py2); for (var tt = 0; tt < 18; tt++) { px2 += dx * 22 * N / 1024 + (r() - 0.5) * 26 * N / 1024; py2 += dy * 22 * N / 1024 + (r() - 0.5) * 26 * N / 1024; g.lineTo(px2, py2); } g.stroke(); }
      }
    }, true);
  }
  function inlay(THREE) {
    return canvasTex(THREE, 1024, function (g) {
      g.strokeStyle = "#fff"; g.lineCap = "round";
      function ring(r, w) { g.lineWidth = w; g.beginPath(); g.arc(512, 512, r, 0, 7); g.stroke(); }
      ring(470, 30); ring(420, 14); ring(240, 18); ring(80, 16);
      for (var k = 0; k < 8; k++) { var a = k * Math.PI / 4, l = k % 2 ? 330 : 470; g.lineWidth = k % 2 ? 8 : 14; g.beginPath(); g.moveTo(512 + Math.cos(a) * 80, 512 + Math.sin(a) * 80); g.lineTo(512 + Math.cos(a) * l, 512 + Math.sin(a) * l); g.stroke();
        g.lineWidth = 7; g.beginPath(); g.moveTo(512 + Math.cos(a) * 240, 512 + Math.sin(a) * 240); g.quadraticCurveTo(512 + Math.cos(a + 0.39) * 340, 512 + Math.sin(a + 0.39) * 340, 512 + Math.cos(a + 0.785) * 240, 512 + Math.sin(a + 0.785) * 240); g.stroke(); }
    });
  }
  function blossom(THREE, seed) {
    var r = rng(seed);
    return canvasTex(THREE, 1024, function (g, N) {
      function flower(x, y, rr, rot, sh) {
        g.save(); g.translate(x, y); g.rotate(rot);
        for (var p = 0; p < 5; p++) { g.save(); g.rotate(p * Math.PI * 2 / 5); var gr = g.createRadialGradient(0, -rr * 0.2, 0, 0, -rr * 0.5, rr * 0.75); gr.addColorStop(0, "rgba(255,250,252,1)"); gr.addColorStop(0.55, "hsl(340," + (55 + sh * 25) + "%," + (88 - sh * 8) + "%)"); gr.addColorStop(1, "hsl(342," + (62 + sh * 20) + "%," + (80 - sh * 10) + "%)");
          g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-rr * 0.55, -rr * 0.25, -rr * 0.5, -rr * 0.95, -rr * 0.12, -rr); g.lineTo(0, -rr * 0.86); g.lineTo(rr * 0.12, -rr); g.bezierCurveTo(rr * 0.5, -rr * 0.95, rr * 0.55, -rr * 0.25, 0, 0); g.fill(); g.restore(); }
        g.fillStyle = "rgba(235,110,140,0.9)"; g.beginPath(); g.arc(0, 0, rr * 0.16, 0, 7); g.fill();
        g.strokeStyle = "rgba(250,220,120,0.95)"; g.lineWidth = 1; for (var s = 0; s < 10; s++) { var a = s / 10 * 6.28; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * rr * 0.32, Math.sin(a) * rr * 0.32); g.stroke(); }
        g.restore();
      }
      g.fillStyle = "rgba(246,206,218,0.02)"; g.fillRect(0, 0, N, N);   // 透明處帶粉色，遠看縮小時邊緣不會變黑
      for (var cy = 0; cy < 2; cy++) for (var cx = 0; cx < 2; cx++) {
        var ox = cx * N / 2, oy = cy * N / 2; g.save(); g.beginPath(); g.rect(ox, oy, N / 2, N / 2); g.clip();
        g.strokeStyle = "rgba(90,55,45,1)"; g.lineWidth = 5; g.beginPath(); g.moveTo(ox + 60, oy + 460); g.quadraticCurveTo(ox + 250, oy + 300, ox + 440, oy + 90); g.stroke();
        for (var lf = 0; lf < 4; lf++) { g.fillStyle = "hsl(" + (80 + r() * 30) + ",45%," + (38 + r() * 12) + "%)"; g.beginPath(); g.ellipse(ox + 120 + r() * 280, oy + 120 + r() * 280, 26, 10, r() * 6, 0, 7); g.fill(); }
        for (var f = 0; f < 38; f++) { var a2 = r() * 6.28, rr2 = Math.sqrt(r()) * 190; flower(ox + 256 + Math.cos(a2) * rr2, oy + 256 + Math.sin(a2) * rr2 * 0.9, 26 + r() * 16, r() * 6.28, r()); }
        g.restore();
      }
    }, true);
  }

  /* ---------------- 材質 ---------------- */
  P.realMats = function () {
    if (this._real) return this._real;
    var THREE = this.THREE, self = this, M = {}, hi = this.q === "high" || this.q === "ultra";
    var N = this.low || this.phone ? 512 : 1024;
    var TV = this.art && this.art.travertine, TVN = this.art && this.art.travertineN;
    if (TV) M.slab = new THREE.MeshStandardMaterial({ map: travertine(THREE, TV, N, 11, false), normalMap: TVN ? travertine(THREE, TVN, N, 11, true) : null, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.42, envMapIntensity: 0.5, color: 0xffffff });   // 戶外鋪路磁磚：石灰華（使用者提供）
    else M.slab = new THREE.MeshStandardMaterial({ map: marble(THREE, true, N, 11), normalMap: this.realTex("stone_tiles_nor_1k.jpg", 0, 3, 3), normalScale: new THREE.Vector2(0.15, 0.15), roughness: 0.3, envMapIntensity: 0.55, color: 0xf2e2cc });
    M.white = new THREE.MeshStandardMaterial({ map: marble(THREE, false, N / 2, 23), color: 0xffffff, roughness: 0.28, envMapIntensity: 0.6 });
    M.white.onBeforeCompile = function (sh) { sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb=mix(vec3(0.96,0.94,0.91),diffuseColor.rgb,0.5);"); };
    M.gold = this.mat("gold");
    M.wall = M.white.clone(); M.wall.color = new THREE.Color(0xc9b9a2); M.wall.roughness = 0.45;          // 擋土牆：暖灰大理石（和白色台階、平台拉出層次）
    M.stepA = M.white.clone(); M.stepA.color = new THREE.Color(0xeee3d3); M.stepB = M.white.clone(); M.stepB.color = new THREE.Color(0xd9cab5);
    M.inlay = M.gold.clone(); M.inlay.alphaMap = inlay(THREE); M.inlay.alphaTest = 0.5; M.inlay.polygonOffset = true; M.inlay.polygonOffsetFactor = -2;
    M.guide = new THREE.MeshBasicMaterial({ color: 0xd2c2ff, toneMapped: false });
    M.lawn = new THREE.MeshStandardMaterial({ map: this.realTex("grass_diff_1k.jpg", 1, 1, 1), normalMap: this.realTex("grass_nor_1k.jpg", 0, 1, 1), color: 0x8fbf6a, roughness: 0.95 });
    M.soil = new THREE.MeshStandardMaterial({ color: 0x3b2a1c, roughness: 1 });
    // 藍寶石水晶燈
    M.crystal = new THREE.MeshStandardMaterial({ color: 0x0a3cc8, emissive: 0x1650ff, emissiveIntensity: 0.55, roughness: 0.05, metalness: 0, envMapIntensity: 0.35, transparent: true, opacity: 0.74, depthWrite: false, flatShading: true });
    M.crystal.onBeforeCompile = function (sh) {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vH;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvH=uv.y;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vH;").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(0.3,0.6,1.0)*1.2*smoothstep(0.75,0.0,vH);");
    };
    M.crystalIn = new THREE.MeshBasicMaterial({ color: 0x8cc4ff, transparent: true, opacity: 0.85, toneMapped: false, depthWrite: false });
    M.heart = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    M.gem = new THREE.MeshStandardMaterial({ color: 0x2a7bff, emissive: 0x2a6cff, emissiveIntensity: 1.1, roughness: 0.05, flatShading: true, toneMapped: false });
    M.edge = new THREE.LineBasicMaterial({ color: 0xe6f6ff, transparent: true, opacity: 0.85, toneMapped: false });
    M.lampGlow = new THREE.SpriteMaterial({ map: canvasTex(THREE, 128, function (g) { var gr = g.createRadialGradient(64, 80, 0, 64, 80, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.3, "rgba(120,185,255,0.6)"); gr.addColorStop(1, "rgba(60,130,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }), transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
    M.stripGlow = new THREE.MeshBasicMaterial({ map: canvasTex(THREE, 64, function (g) { var gr = g.createLinearGradient(0, 0, 64, 0); gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(0.5, "rgba(255,255,255,0.8)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }), color: 0xb49bff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    // 樹皮（櫸木、櫻花）
    function bark(id, big, rep, pw, tint, ns, col) {
      var rot = Math.PI / 2, m = new THREE.MeshStandardMaterial({ map: self.realTex(id + "_diff_" + big + ".jpg", 1, rep[0], rep[1], rot), normalMap: self.realTex(id + "_nor_" + big + ".jpg", 0, rep[0], rep[1], rot), roughnessMap: self.realTex(id + "_arm_1k.jpg", 0, rep[0], rep[1], rot), normalScale: new THREE.Vector2(ns, ns), roughness: 1, vertexColors: true, color: col });
      m.onBeforeCompile = function (sh) { sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb=pow(diffuseColor.rgb,vec3(" + pw + "))*vec3(" + tint + ");"); };
      m.customProgramCacheKey = function () { return "realbark" + id; }; return m;
    }
    M.zelkova = bark("zelkova_bark", hi ? "2k" : "1k", [1.3, 5], "1.0", "1.0,0.97,0.92", 1.6, 0xe2d6c8);
    M.sakura = bark("sakura_bark", "1k", [0.7, 2.4], "0.85", "1.0,1.0,1.0", 2.6, 0xc9aa9a);
    // 葉片／櫻花（每片卡片從貼圖裡取一個區塊）
    function cards(map, alpha, nmap, uvs, tl, cacheKey, extra) {
      var m = new THREE.MeshStandardMaterial(Object.assign({ map: map, alphaMap: alpha, normalMap: nmap, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.65 }, extra || {}));
      m.onBeforeCompile = function (sh) {
        sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 uvOff;").replace("#include <uv_vertex>", "#include <uv_vertex>\nvUv=vUv*" + uvs + "+uvOff;");
        sh.fragmentShader = sh.fragmentShader.replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.directDiffuse+=diffuseColor.rgb*" + tl + "*max(0.,-dot(normal,directionalLights[0].direction));");
      };
      m.customProgramCacheKey = function () { return cacheKey; }; return m;
    }
    var lD = this.realTex("leaves_diff_1k.jpg", 1), lA = this.realTex("leaves_alpha_1k.jpg"), lN = this.realTex("leaves_nor_1k.jpg");
    M.leafA = lA; M.leaves = cards(lD, lA, lN, "0.27", "vec3(0.55,0.7,0.25)*0.6", "realleaf");
    M.blossomTex = blossom(THREE, 5);
    M.blossom = cards(M.blossomTex, null, null, "0.5", "vec3(1.0,0.82,0.88)*0.9", "realblossom", { alphaTest: 0.22, roughness: 0.75, emissive: new THREE.Color(0x40202a), emissiveIntensity: 0.55 });
    M.bushLeaf = new THREE.MeshStandardMaterial({ map: lD, alphaMap: lA, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.65, emissive: 0x1a2a08, emissiveIntensity: 0.6 });
    M.fern = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.7 });
    M.rock = new THREE.MeshStandardMaterial({ map: this.realTex("rock_diff_1k.jpg", 1, 1.5, 1.5), normalMap: this.realTex("rock_nor_1k.jpg", 0, 1.5, 1.5), roughness: 0.9, vertexColors: true });
    M.rock.onBeforeCompile = function (sh) { sh.fragmentShader = sh.fragmentShader.replace("#include <color_fragment>", "vec3 bc=vec3(dot(diffuseColor.rgb,vec3(0.33)))*1.35;diffuseColor.rgb=mix(bc*vec3(0.95,0.93,0.9),vec3(0.24,0.36,0.12)*(0.6+bc),1.0-vColor.r);"); };
    M.petal = new THREE.MeshStandardMaterial({ color: 0xf4b3c6, side: THREE.DoubleSide, roughness: 0.6 });
    M.stem = new THREE.MeshStandardMaterial({ color: 0x3a6020, roughness: 0.8 });
    M.fc = new THREE.MeshStandardMaterial({ color: 0xf2b520, roughness: 0.6 });
    return (this._real = M);
  };

  /* ---------------- 共用幾何 ---------------- */
  function nz(x, y, z) { return Math.sin(x * 2.3 + y * 1.1) * 0.5 + Math.sin(y * 3.7 + z * 2.9) * 0.3 + Math.sin(z * 5.3 + x * 4.1 + y * 2.2) * 0.2 + Math.sin(x * 9.1 - y * 7.3 + z * 8.7) * 0.1; }
  P.realGeo = function () {
    if (this._rg) return this._rg;
    var THREE = this.THREE, G = {}, LITE = !!(this.low || this.phone);   // 手機／低畫質：燈柱金杯與心形降分段（約 800→490 面／盞）
    var hex = new THREE.LatheGeometry([[0, -0.1], [0.12, 0.04], [0.135, 0.42], [0, 0.78]].map(function (a) { return new THREE.Vector2(a[0], a[1]); }), 6);
    G.hex = hex.toNonIndexed(); G.hex.computeVertexNormals(); G.hexEdges = new THREE.EdgesGeometry(G.hex, 1);
    G.inner = new THREE.LatheGeometry([[0, -0.02], [0.06, 0.06], [0.05, 0.35], [0, 0.6]].map(function (a) { return new THREE.Vector2(a[0], a[1]); }), 6);
    G.cup = new THREE.LatheGeometry([[0, 0], [0.13, 0], [0.12, 0.03], [0.05, 0.07], [0.04, 0.14], [0.09, 0.17], [0.15, 0.24], [0.16, 0.27], [0.05, 0.27]].map(function (a) { return new THREE.Vector2(a[0], a[1]); }), LITE ? 10 : 24);
    G.prong = new THREE.ConeGeometry(0.045, 0.17, 3); G.prong.scale(1, 1, 0.4); G.prong.translate(0, 0.085, 0);
    G.heart = new THREE.SphereGeometry(0.06, LITE ? 6 : 10, LITE ? 4 : 8); G.heart.scale(1, 2.4, 1);
    G.box = new THREE.BoxGeometry(1, 1, 1);
    G.gem = new THREE.OctahedronGeometry(0.065, 0); G.gem.scale(0.35, 1.25, 0.7);
    G.gemRing = new THREE.TorusGeometry(0.075, 0.008, 3, 12); G.gemRing.scale(1, 1.2, 0.75); G.gemRing.rotateY(Math.PI / 2);
    return (this._rg = G);
  };

  /** 藍寶石水晶燈柱（石柱＋金杯＋六角水晶） */
  P.realLamp = function (x, y, z, post) {
    var M = this.realMats(), G = this.realGeo(), THREE = this.THREE, self = this;
    if (post !== false) {
      this.put(G.box, M.white, x, y + 0.06, z, 0, 0.5, 0.12, 0.5); this.put(G.box, M.white, x, y + 0.6, z, 0, 0.38, 1.0, 0.38);
      this.put(G.box, M.white, x, y + 1.14, z, 0, 0.5, 0.1, 0.5); this.put(G.box, M.gold, x, y + 1.08, z, 0, 0.52, 0.03, 0.52, { cast: false });
    }
    var cy = y + 1.51;
    this.put(G.cup, M.gold, x, y + 1.19, z, 0, 1, 1, 1);
    for (var k = 0; k < 6; k++) { var a = k / 6 * Math.PI * 2 + Math.PI / 6; this.put(G.prong, M.gold, x + Math.cos(a) * 0.125, cy - 0.03, z + Math.sin(a) * 0.125, -a + Math.PI / 2, 1, 1, 1, { cast: false }, -0.35); }
    this.put(G.inner, M.crystalIn, x, cy, z, 0, 1, 1, 1, { cast: false });
    this.put(G.heart, M.heart, x, cy + 0.1, z, 0, 1, 1, 1, { cast: false });
    this.put(G.hex, M.crystal, x, cy, z, 0, 1, 1, 1, { cast: false });
    if (!this.low) {
      (this._realEdges || (this._realEdges = [])).push([x, cy, z]);
      var s = new THREE.Sprite(M.lampGlow); s.position.set(x, cy + 0.16, z); s.scale.set(0.42, 0.75, 1); this.live.add(s);
    }
    (this.lampPts || (this.lampPts = [])).push([x, cy + 0.2, z]);
    this.phys.addCircleObstacle(x, z, 0.32, y - 0.5, y + 2.2);
    if (!this._realEdgeJob) { this._realEdgeJob = true; this.railJobs.push(function () { self.realFlushEdges(); }); }
  };
  P.realFlushEdges = function () {
    var pts = this._realEdges; if (!pts || !pts.length) return;
    var THREE = this.THREE, e = this.realGeo().hexEdges.attributes.position, arr = new Float32Array(pts.length * e.count * 3), o = 0;
    pts.forEach(function (p) { for (var i = 0; i < e.count; i++) { arr[o++] = e.getX(i) + p[0]; arr[o++] = e.getY(i) + p[1]; arr[o++] = e.getZ(i) + p[2]; } });
    var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(arr, 3));
    var l = new THREE.LineSegments(g, this.realMats().edge); l.renderOrder = 4; this.live.add(l); this._realEdges = [];
  };

  /** 鏤空大理石護欄（一段一段沿折線放置，嵌藍水晶；遇到別的通道自動留缺口） */
  P.realRail = function (pts, owner, h, lampEvery, force) {
    var THREE = this.THREE, M = this.realMats(), G = this.realGeo(), ph = this.phys, self = this, PL = 2.0;
    var panelGeo = this.geo("realPanel", function () {
      var len = PL, ph2 = 0.68, sh = new THREE.Shape(); sh.moveTo(-len / 2, 0); sh.lineTo(len / 2, 0); sh.lineTo(len / 2, ph2); sh.lineTo(-len / 2, ph2); sh.lineTo(-len / 2, 0);
      var n = 4, cw = len / n;
      for (var k = 0; k < n; k++) { var cx = -len / 2 + (k + 0.5) * cw, cy = ph2 / 2, hw = cw * 0.47, hh = ph2 * 0.43, ho = new THREE.Path();
        ho.moveTo(cx, cy - hh); ho.quadraticCurveTo(cx + hw * 0.3, cy - hh * 0.3, cx + hw, cy); ho.quadraticCurveTo(cx + hw * 0.3, cy + hh * 0.3, cx, cy + hh); ho.quadraticCurveTo(cx - hw * 0.3, cy + hh * 0.3, cx - hw, cy); ho.quadraticCurveTo(cx - hw * 0.3, cy - hh * 0.3, cx, cy - hh); sh.holes.push(ho); }
      var g = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: false, curveSegments: 3 }); g.translate(0, 0, -0.05); return g;
    }), panelMat = M.white;
    if (this.low || this.phone) {   // 手機／低畫質：鏤空花格改成一片平板＋鏤空貼圖（頂點數約 1/80，外觀幾乎一樣）
      panelGeo = this.geo("realPanelLite", function () { var g = new THREE.PlaneGeometry(PL, 0.68); g.translate(0, 0.34, 0); return g; });
      panelMat = M.panelLite || (M.panelLite = (function () {
        var cv = document.createElement("canvas"); cv.width = 256; cv.height = 88; var x = cv.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, 256, 88); x.fillStyle = "#000";
        for (var k = 0; k < 4; k++) { var cx = 32 + k * 64, cy = 44, hw = 30, hh = 19; x.beginPath(); x.moveTo(cx, cy - hh); x.quadraticCurveTo(cx + hw * 0.3, cy - hh * 0.3, cx + hw, cy); x.quadraticCurveTo(cx + hw * 0.3, cy + hh * 0.3, cx, cy + hh); x.quadraticCurveTo(cx - hw * 0.3, cy + hh * 0.3, cx - hw, cy); x.quadraticCurveTo(cx - hw * 0.3, cy - hh * 0.3, cx, cy - hh); x.fill(); }
        var m = M.white.clone(); m.alphaMap = new THREE.CanvasTexture(cv); m.alphaTest = 0.5; m.side = THREE.DoubleSide; return m;
      })());
    }
    // 欄杆的碰撞：只加在兩側都有差不多高的地面可走的地方（橋落在草地上的那一段、廣場草坡），其他地方本來就由可走範圍擋住
    var solid = []; ph.later(function (p) { solid.forEach(function (s) { var dx = s[2] - s[0], dz = s[3] - s[1], L = Math.hypot(dx, dz) || 1, xm = (s[0] + s[2]) / 2, zm = (s[1] + s[3]) / 2, nx = -dz / L * 0.9, nz = dx / L * 0.9, g1 = p.groundAt(xm + nx, zm + nz, s[4] + 0.2), g2 = p.groundAt(xm - nx, zm - nz, s[4] + 0.2);
      if (g1 == null || g2 == null || g1 < s[4] - 1.4 || g2 < s[4] - 1.4) return; p.addBoxObstacle(xm, zm, L + 0.1, 0.28, Math.atan2(-dz, dx), s[4] - 0.3, s[4] + 1.05); }); });
    var acc = 0, nextLamp = lampEvery ? lampEvery * 0.5 : 1e9, segs = 0; var hiQ = this.q === "high" || this.q === "ultra";
    for (var i = 0; i < pts.length - 1; i++) {
      var a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), n = Math.max(1, Math.round(L / PL)), yaw = Math.atan2(-dz, dx), ha = a[2] != null ? a[2] : h, hb = b[2] != null ? b[2] : h, tilt = Math.atan2(hb - ha, L);
      for (var k = 0; k < n; k++) {
        var t0 = k / n, t1 = (k + 1) / n, x0 = a[0] + dx * t0, z0 = a[1] + dz * t0, x1 = a[0] + dx * t1, z1 = a[1] + dz * t1, xm = (x0 + x1) / 2, zm = (z0 + z1) / 2, sl = L / n;
        var s = sl / PL, hm = ha + (hb - ha) * (t0 + t1) / 2, h0 = ha + (hb - ha) * t0, sl2 = sl / Math.cos(tilt);
        if (typeof force === "function") { if (!force(x0, z0, h0) || !force(x1, z1, ha + (hb - ha) * t1)) { segs = 0; continue; } }   // 自訂判斷（橋：只有橋面跟地面一樣高的地方才留缺口）
        else if (!force && (ph.covered(x0, z0, owner, 0.35) || ph.covered(x1, z1, owner, 0.35))) { segs = 0; continue; }
        solid.push([x0, z0, x1, z1, hm]); this.put(panelGeo, panelMat, xm, hm + 0.32, zm, yaw, s / Math.cos(tilt), 1, 1, {}, 0, tilt);
        this.put(G.box, M.white, xm, hm + 1.05, zm, yaw, sl2 + 0.04, 0.1, 0.3, {}, 0, tilt); this.put(G.box, M.white, xm, hm + 0.27, zm, yaw, sl2 + 0.04, 0.1, 0.26, {}, 0, tilt);
        this.put(G.box, M.gold, xm, hm + 1.0, zm, yaw, sl2 + 0.04, 0.02, 0.31, { cast: false }, 0, tilt);
        var NG = this.low || this.phone ? 2 : 4;   // 手機：每片護欄寶石 4→2
        for (var q = 0; q < NG; q++) { var tq = (q + 0.5) / NG, gx = x0 + (x1 - x0) * tq, gz = z0 + (z1 - z0) * tq, gh = ha + (hb - ha) * (t0 + (t1 - t0) * tq); this.put(G.gem, M.gem, gx, gh + 0.66, gz, yaw, 1, 1, 1, { cast: false }); if (hiQ) this.put(G.gemRing, M.gold, gx, gh + 0.66, gz, yaw, 1, 1, 1, { cast: false }); }
        acc += sl; segs++;
        if (segs % 4 === 1) {
          if (acc >= nextLamp) { nextLamp += lampEvery; this.realLamp(x0, h0, z0); }
          else { this.put(G.box, M.white, x0, h0 + 0.06, z0, yaw, 0.5, 0.12, 0.5); this.put(G.box, M.white, x0, h0 + 0.6, z0, yaw, 0.38, 1.0, 0.38); this.put(G.box, M.white, x0, h0 + 1.14, z0, yaw, 0.5, 0.1, 0.5); this.put(G.box, M.gold, x0, h0 + 1.08, z0, yaw, 0.52, 0.03, 0.52, { cast: false }); }
        }
      }
    }
  };

  /* ---------------- 樹 ---------------- */
  // 樹枝管（粗細由 rf(t) 決定；表面有起伏、縫隙較暗；sq＝板根壓扁）
  var PLQ = (function () { var v = parseFloat(new URLSearchParams(location.search).get("lq")); return v >= 0.2 && v <= 1 ? v : 0.4; })();   // 手機樹幹細節（?lq=0.4 可試）
  var LQ = 1;   // 樹幹細節倍率（手機／低畫質 0.55，在 realTree / realCypress 開頭設定）
  function limbGeo(THREE, pts, rf, rs, seg, bump, center, sq) {
    if (LQ < 1) { rs = Math.max(3, Math.round(rs * LQ)); seg = Math.max(2, Math.round(seg * 0.6)); }
    var cv = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(cv, seg, 1, rs, false), p = g.attributes.position, n = g.attributes.normal, cols = new Float32Array(p.count * 3);
    for (var i = 0; i < p.count; i++) {
      var t = Math.floor(i / (rs + 1)) / seg, r = rf(t), c = cv.getPointAt(Math.min(1, t));
      var px = c.x + n.getX(i) * r, py = c.y + n.getY(i) * r, pz = c.z + n.getZ(i) * r, b = 1 + (bump || 0) * nz(px * 1.3, py * 1.3, pz * 1.3); r *= b;
      var oy = n.getY(i) * r, wx = 1; if (sq) { oy *= sq; if (oy < 0) oy *= 0.6; wx = 1.25; }
      p.setXYZ(i, c.x + n.getX(i) * r * wx, c.y + oy, c.z + n.getZ(i) * r * wx);
      var ao = 1;
      if (sq) ao = 0.55 + 0.45 * Math.min(1, Math.max(0, (c.y + oy + 0.05) / 0.45));
      if (center) { var dx = c.x + n.getX(i) * r, dz = c.z + n.getZ(i) * r, out = (n.getX(i) * dx + n.getZ(i) * dz) / Math.max(0.01, Math.hypot(dx, dz)); ao = 0.45 + 0.55 * Math.max(0, Math.min(1, out * 0.7 + 0.5)); }
      ao *= 0.8 + 0.2 * b;
      var mz = Math.max(0, n.getY(i)) * Math.max(0, nz(px * 0.7 + 3, py * 0.7, pz * 0.7)) * 0.9; if (sq) mz = Math.min(1, mz + Math.max(0, 0.35 - c.y) * 1.2 * Math.max(0, nz(px * 2, py * 2, pz * 2) + 0.3));
      var cv2 = 0.92 + 0.12 * nz(px * 0.4, py * 0.5, pz * 0.4);
      cols[i * 3] = ao * cv2 * (1 - mz * 0.45); cols[i * 3 + 1] = ao * cv2 * (1 - mz * 0.15); cols[i * 3 + 2] = ao * cv2 * (1 - mz * 0.6);
    }
    g.setAttribute("color", new THREE.BufferAttribute(cols, 3)); g.computeVertexNormals();
    return { g: g, cv: cv };
  }

  /**
   * 寫實樹：kind "zelkova"（櫸木老樹：七股扭轉主幹＋板根）或 "cherry"（櫻花樹：短粗主幹）。
   * 枝條逐層分岔、粗細連續變細（子枝合起來接上母枝）。
   */
  P.realTree = function (o) {
    LQ = this.low || this.phone ? PLQ : 1;
    var THREE = this.THREE, M = this.realMats(), self = this, r = rng(o.seed || 7), X = o.x, Y = o.y || 0, Z = o.z, K = o.kind || "zelkova", cherry = K === "cherry";
    var SC = o.scale || 1, bark = cherry ? M.sakura : o.dome ? (M.zelkovaWarm || (M.zelkovaWarm = (function () { var m = M.zelkova.clone(); m.color = new THREE.Color(0xb98a5c); return m; })())) : M.zelkova, Q = this.realQ() * SC * SC, maxD = o.dome ? 4 : o.small ? 4 : this.low || this.phone || o.lite || (o.scale || 1) < 0.8 ? 4 : 5, spots = [], tips = [], UP = new THREE.Vector3(0, 1, 0), mat4 = new THREE.Matrix4();
    function add(res) { mat4.makeScale(SC, SC, SC).setPosition(X, Y, Z); self.batch.add(res.g, bark, mat4, {}); return res.cv; }
    function grow(p0, dir, len, r0, depth) {
      var pts = [p0.clone()], d = dir.clone(), p = p0.clone(), NSg = 4;
      for (var k = 1; k <= NSg; k++) { d.add(new THREE.Vector3((r() - 0.5) * 0.5, (r() - 0.5) * 0.3, (r() - 0.5) * 0.5)); d.y += cherry ? (depth < 3 ? 0.035 : -0.025 * (depth - 3)) : (depth < 3 ? 0.04 : -0.02 * (depth - 2)); d.normalize(); p = p.clone().addScaledVector(d, len / NSg); pts.push(p); }
      var kids = depth < maxD ? (depth === 0 ? 5 : depth < 3 ? 3 : 2 + (r() < 0.5 ? 1 : 0)) : 0, rEnd = kids ? r0 * 0.72 : 0.005;
      var rf = function (t) { var rr = r0 + (rEnd - r0) * t; if (depth === 0) rr += Math.pow(Math.max(0, 0.18 - t) / 0.18, 2) * r0 * 0.9; return rr; };
      var rs = r0 > 0.2 ? 12 : r0 > 0.06 ? 7 : r0 > 0.02 ? 5 : 3, cv = add(limbGeo(THREE, pts, rf, rs, depth === 0 ? 14 : depth < 3 ? 8 : 3, depth < 3 ? 0.1 : 0));
      if (depth >= 3) for (var b = 0; b < 4; b++) spots.push(cv.getPointAt(0.35 + r() * 0.65));
      if (depth >= maxD - 1) spots.push(pts[NSg]);
      for (var c = 0; c < kids; c++) {
        var tt = depth === 0 ? 1 : c === 0 ? 1 : 0.4 + r() * 0.5, cp = cv.getPointAt(tt), td = cv.getTangentAt(tt).normalize();
        var ax = new THREE.Vector3().crossVectors(td, UP); if (ax.lengthSq() < 1e-4) ax.set(1, 0, 0); ax.normalize().applyAxisAngle(td, r() * 6.283);
        var nd = td.clone().applyAxisAngle(ax, c === 0 ? 0.12 + r() * 0.2 : 0.4 + r() * 0.4);
        if (depth === 0) { var az = c / kids * 6.283 + r() * 0.5; nd.set(Math.cos(az) * 0.8, 0.62 + r() * 0.2, Math.sin(az) * 0.8).normalize(); }
        var cr = depth === 0 ? r0 * 0.5 : c === 0 ? rf(tt) * 0.82 : rf(tt) * 0.62;
        grow(cp, nd, len * (depth === 0 ? 1.7 : 0.74) * (0.85 + r() * 0.3), cr, depth + 1);
      }
    }
    var cen;
    if (cherry) {
      grow(new THREE.Vector3(0, -0.3, 0), new THREE.Vector3(0.05, 1, 0.02).normalize(), 2.4, 0.62, 0);
      for (var k = 0; k < 7; k++) { var ra = k / 7 * 6.283 + r() * 0.4, L0 = 1.4 + r() * 0.8; add(limbGeo(THREE, [new THREE.Vector3(Math.cos(ra) * 0.2, 0.35, Math.sin(ra) * 0.2), new THREE.Vector3(Math.cos(ra) * 0.63, 0.08, Math.sin(ra) * 0.63), new THREE.Vector3(Math.cos(ra) * (0.45 + L0), -0.2, Math.sin(ra) * (0.45 + L0))], function (t) { return 0.28 * (1 - t) + 0.02; }, 8, 8, 0.2, false, 0.6)); }
      cen = new THREE.Vector3(0, 4.5, 0);
      this.phys.addCircleObstacle(X, Z, 0.55 * SC, Y - 0.5, Y + 3);
    } else {
      var NSt = 7, TH = 4.6;
      for (k = 0; k < NSt; k++) {
        var a0 = k / NSt * Math.PI * 2, pts = [];
        for (var j = 0; j <= 12; j++) { var t = j / 12, y = -0.3 + t * TH, tw = a0 + t * Math.PI * 1.1, rad = 0.5 * (1 - t * 0.25) + Math.pow(1 - t, 5) * (o.dome ? 0.55 : 1.7) * (0.8 + 0.4 * Math.sin(k * 2.1)); pts.push(new THREE.Vector3(Math.cos(tw) * rad, y, Math.sin(tw) * rad)); }
        add(limbGeo(THREE, pts, function (tt) { var rr = 0.42 + (0.3 - 0.42) * Math.pow(tt, 0.75); return tt > 0.97 ? rr * 0.25 : rr; }, o.lite ? 8 : 12, o.lite ? 20 : 32, 0.16, true));
        var top = pts[12], ang = a0 + Math.PI * 1.1, dir = new THREE.Vector3(Math.cos(ang) * 0.85, (o.dome ? 0.72 : 0.55) + 0.2 * Math.sin(k * 1.7), Math.sin(ang) * 0.85).normalize();
        // 主枝從每股樹幹頂端開始（逐層分岔，depth 1 起算）
        growFrom(top.clone().add(new THREE.Vector3(0, -0.35, 0)), dir, 3.6 * 0.85 * (0.85 + r() * 0.3), 0.3);
      }
      var NRt = o.small ? 5 : o.lite ? 8 : 12;
      for (k = 0; k < NRt; k++) {
        var ra2 = k / NRt * 6.283 + 0.3 + r() * 0.3, R0 = 0.55 + r() * 0.25, ln = 3.2 + r() * 1.4, RK = o.dome ? 0.34 : 1;
        var RK0 = RK; while (RK > 0.2 && this.realOnPave(X + Math.cos(ra2 + 0.25) * (R0 + ln * RK) * SC, Z + Math.sin(ra2 + 0.25) * (R0 + ln * RK) * SC, 0.3)) RK *= 0.75;   // 樹根不伸到步道上
        var rc = add(limbGeo(THREE, [new THREE.Vector3(Math.cos(ra2) * R0 * 0.6, 1.05, Math.sin(ra2) * R0 * 0.6), new THREE.Vector3(Math.cos(ra2) * (R0 + 0.9 * RK), 0.28, Math.sin(ra2) * (R0 + 0.9 * RK)), new THREE.Vector3(Math.cos(ra2 + 0.12) * (R0 + ln * 0.55 * RK), 0.02, Math.sin(ra2 + 0.12) * (R0 + ln * 0.55 * RK)), new THREE.Vector3(Math.cos(ra2 + 0.25) * (R0 + ln * RK) + (r() - 0.5) * 0.4 * RK, -0.22, Math.sin(ra2 + 0.25) * (R0 + ln * RK) + (r() - 0.5) * 0.4 * RK)],
          function (t) { var rr = 0.42 + (0.03 - 0.42) * Math.pow(t, 0.75); return t > 0.97 ? rr * 0.25 : rr; }, 10, 18, 0.28, false, 0.55));
        if (k % 2 === 0 && !o.dome && RK === RK0) { var ro = rc.getPointAt(0.55), re = ro.clone().add(new THREE.Vector3(Math.cos(ra2 + 1), 0, Math.sin(ra2 + 1)).multiplyScalar(1 + r() * 0.8)); re.y = -0.2; add(limbGeo(THREE, [ro, ro.clone().lerp(re, 0.5).setY(0.02), re], function (t) { return 0.14 + (0.02 - 0.14) * t; }, 10, 12, 0.25, false, 0.6)); }
      }
      cen = new THREE.Vector3(0, 7.2, 0);
      this.phys.addCircleObstacle(X, Z, 1.15 * SC, Y - 0.5, Y + 4);
    }
    function growFrom(p0, d0, len, r0) { grow2(p0, d0, len, r0, 1); }
    function grow2(p0, dir, len, r0, depth) {
      var pts = [p0.clone()], d = dir.clone(), p = p0.clone(), NSg = 4, capped = false;
      for (var k2 = 1; k2 <= NSg; k2++) { d.add(new THREE.Vector3((r() - 0.5) * 0.45, (r() - 0.5) * 0.25, (r() - 0.5) * 0.45)); d.y += depth < 3 ? 0.04 : -0.02 * (depth - 2); if (o.dome && depth < 3 && d.y < 0.25) d.y = 0.25; d.normalize(); p = p.clone().addScaledVector(d, len / NSg); if (o.dome && p.y > o.dome.Hc + o.dome.Rv * 0.7) { p.y = o.dome.Hc + o.dome.Rv * 0.7 - r() * 0.3; d.y = Math.min(d.y, -0.05); d.normalize(); } if (o.dome) { var hr = Math.hypot(p.x, p.z), lim = o.dome.Rh * (depth < 3 ? 0.8 : 0.92); if (hr > lim) { p.x *= lim / hr; p.z *= lim / hr; capped = true; } } pts.push(p); }
      var kids = depth < maxD && !(capped && depth >= 2) ? (depth < 3 ? 3 : 2 + (r() < 0.5 ? 1 : 0)) : 0, rEnd = kids ? r0 * 0.72 : 0.005;
      var rs = r0 > 0.2 ? 12 : r0 > 0.06 ? 7 : r0 > 0.02 ? 5 : 3, cv = add(limbGeo(THREE, pts, function (t) { return r0 + (rEnd - r0) * t; }, rs, depth < 3 ? 8 : 3, depth < 3 ? 0.1 : 0));
      if (depth >= 3) for (var b = 0; b < 4; b++) spots.push(cv.getPointAt(0.35 + r() * 0.65)); if (depth >= maxD - 1) spots.push(pts[NSg]);
      if (!kids) tips.push(pts[NSg]);
      for (var c = 0; c < kids; c++) {
        var tt2 = c === 0 ? 1 : 0.4 + r() * 0.5, cp = cv.getPointAt(tt2), td = cv.getTangentAt(tt2).normalize();
        if (o.dome && depth >= 2 && c !== 0 && cp.y < o.dome.Hc - o.dome.Rv * 0.45) continue;   // 樹冠下方不長細枝（不會有枯枝露在外面）
        var ax = new THREE.Vector3().crossVectors(td, UP); if (ax.lengthSq() < 1e-4) ax.set(1, 0, 0); ax.normalize().applyAxisAngle(td, r() * 6.283);
        var nd = td.clone().applyAxisAngle(ax, c === 0 ? 0.12 + r() * 0.2 : 0.4 + r() * 0.4), rr0 = r0 + (rEnd - r0) * tt2;
        grow2(cp, nd, len * 0.74 * (0.85 + r() * 0.3), c === 0 ? rr0 * 0.82 : rr0 * 0.62, depth + 1);
      }
    }
    // 葉片／花朵卡片（沿細枝成簇，朝外、朝光；內層較暗）
    // dome：樹冠整理成飽滿的傘形圓頂（一團一團的葉叢沿圓頂排列；上亮下暗、黃綠色），聖殿三樓的大樹用
    var DM = o.dome, clumps = [];
    if (DM) {   // 分層的扁平葉片層（像參考圖一片一片疊起來）：層與層、片與片之間留空隙，背後的光圈會從縫裡透出來
      cen = new THREE.Vector3(0, DM.Hc - DM.Rv * 0.4, 0);
      [[-0.3, 0.92, 9, 1.35], [0.05, 0.96, 11, 1.4], [0.38, 0.8, 10, 1.4], [0.66, 0.56, 7, 1.35], [0.88, 0.28, 4, 1.3], [1.0, 0, 1, 1.3]].forEach(function (T, ti) {
        for (var ci = 0; ci < T[2]; ci++) { var th = (ci + (ti % 2) * 0.5) / T[2] * 6.283 + (r() - 0.5) * 0.3, rr = DM.Rh * T[1] * (0.9 + r() * 0.15);
          clumps.push([new THREE.Vector3(Math.cos(th) * rr, DM.Hc + DM.Rv * T[0] + (r() - 0.5) * 0.7, Math.sin(th) * rr), T[3] * 0.88 * (0.75 + r() * 0.4)]); }
      });
      // 每根樹枝末端都要接到葉子：不在任何葉片層裡的枝端，長一小叢葉子
      var NP0 = clumps.length;
      tips.forEach(function (tp) {
        for (var q2 = 0; q2 < NP0; q2++) { var cq = clumps[q2], dx = (tp.x - cq[0].x) / cq[1], dy = (tp.y - cq[0].y) / (cq[1] * 0.5), dz = (tp.z - cq[0].z) / cq[1]; if (dx * dx + dy * dy + dz * dz < 1.1) return; }
        for (var q3 = NP0; q3 < clumps.length; q3++) if (clumps[q3][0].distanceTo(tp) < 0.6) return;
        clumps.push([tp.clone().add(new THREE.Vector3(0, 0.15, 0)), 0.65 + r() * 0.2]);
      });
      var cw = [], cs = 0; clumps.forEach(function (cq) { cs += cq[1] * cq[1]; cw.push(cs); });
      var pick = function () { var x = r() * cs, lo = 0; while (cw[lo] < x) lo++; return clumps[lo]; };
    }
    var card = new THREE.PlaneGeometry(1, 1), NL = DM ? Math.min(19000, Math.round(2250 * Q)) : (o.small ? Math.min(this.phone || this.low ? 1400 : 2600, Math.round((cherry ? 9000 : 11000) * Q * (this.phone || this.low ? 0.42 : 0.6))) : Math.round((cherry ? 9000 : 11000) * Q * (o.lite ? 0.55 : 1))), offs = new Float32Array(NL * 2);
    var OF = cherry ? [[0, 0], [0.5, 0], [0, 0.5], [0.5, 0.5]] : [[0.03, 0.47], [0.03, 0.1], [0.27, 0.62], [0.26, 0.25], [0.02, 0.72]];
    var lv = new THREE.InstancedMesh(card, o.leafMat || (cherry ? M.blossom : M.leaves), NL), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s3 = new THREE.Vector3(), col = new THREE.Color(), out = new THREE.Vector3(), mt = new THREE.Matrix4(), base = new THREE.Vector3(X, Y, Z);
    for (var i = 0; i < NL; i++) {
      var sp, pos;
      if (DM) { var cl = pick(); v.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); v.y *= v.y > 0 ? 0.55 : 0.32; v.multiplyScalar((0.45 + 0.55 * Math.pow(r(), 0.5)) * cl[1]); pos = cl[0].clone().add(v); }
      else { sp = spots[i % spots.length]; v.set(r() - 0.5, cherry ? r() - 0.3 : (r() - 0.2) * 1.4, r() - 0.5).normalize().multiplyScalar(Math.pow(r(), 0.7) * (cherry ? 0.45 : 0.5)); pos = sp.clone().add(v); }
      if (cherry) { e.set(r() * 6.28, r() * 6.28, r() * 6.28); q.setFromEuler(e); }
      else { out.copy(pos).sub(cen).normalize().lerp(UP, 0.45).normalize(); mt.lookAt(pos, pos.clone().add(out), new THREE.Vector3(r() - 0.5, 1, r() - 0.5).normalize()); q.setFromRotationMatrix(mt); q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 1.2, (r() - 0.5) * 1.2, r() * 6.28))); }
      var sz = (cherry ? 0.32 + r() * 0.22 : 0.34 + r() * 0.22) * (Q < 0.5 ? 1.35 : 1) * (o.lite ? 1.3 : 1) * SC;
      var lp = pos.clone(); m4.compose(pos.multiplyScalar(SC).add(base), q, s3.set(sz, sz, sz)); lv.setMatrixAt(i, m4); pos.copy(lp).add(base);
      var lit = cherry ? 0.72 + 0.28 * Math.min(1, pos.sub(base).distanceTo(cen) / 5) : Math.min(1, Math.max(0.35, pos.sub(base).distanceTo(cen) / 4.2 * 0.9));
      if (DM) { var hy = Math.min(1, Math.max(0, (pos.y - (DM.Hc - DM.Rv * 0.25)) / (DM.Rv * 1.2))), dd = Math.min(1, Math.hypot(pos.x, pos.z) / DM.Rh); var cu = Math.min(1, Math.max(0, (pos.y - cl[0].y) / (cl[1] * 0.48) * 0.5 + 0.5)); lit = (0.28 + 0.62 * hy + 0.2 * dd) * (0.22 + 1.0 * cu * cu); lit *= 2.1; col.setRGB(lit * (1.5 + r() * 0.25) * (0.72 + 0.62 * hy), lit * (1.45 + r() * 0.1), lit * (0.38 + r() * 0.12)); }
      else if (cherry) col.setRGB(lit, lit * 0.98, lit * 0.99); else col.setRGB(lit * (0.92 + r() * 0.16), lit * (0.95 + r() * 0.1), lit * (0.75 + r() * 0.2));
      lv.setColorAt(i, col); var oo = OF[Math.floor(r() * OF.length)]; offs[i * 2] = oo[0]; offs[i * 2 + 1] = oo[1];
    }
    if (o.small) {   // 散布的小樹：葉片先收進共用池，全部建好後每種樹合成一個 InstancedMesh（一棵樹一個 draw call 太多，手機會掉幀）
      var self2 = this, key = cherry ? "c" : "z", pool = this._leafPool || (this._leafPool = {});
      if (!pool.c && !pool.z) (this.lateJobs || (this.lateJobs = [])).push(function () {
        Object.keys(self2._leafPool).forEach(function (k) {
          var P2 = self2._leafPool[k], tot = P2.n; if (!tot) return;
          var mats = new Float32Array(tot * 16), cols = new Float32Array(tot * 3), of2 = new Float32Array(tot * 2), at = 0;
          P2.parts.forEach(function (pt) { mats.set(pt[0], at * 16); cols.set(pt[1], at * 3); of2.set(pt[2], at * 2); at += pt[0].length / 16; });
          var cd = new THREE.PlaneGeometry(1, 1); cd.setAttribute("uvOff", new THREE.InstancedBufferAttribute(of2, 2));
          var big = new THREE.InstancedMesh(cd, k === "c" ? M.blossom : M.leaves, tot); big.instanceMatrix.array.set(mats); big.instanceMatrix.needsUpdate = true; big.instanceColor = new THREE.InstancedBufferAttribute(cols, 3);
          big.castShadow = !self2.low; big.receiveShadow = true;
          big.customDepthMaterial = new THREE.MeshDepthMaterial(k === "c" ? { depthPacking: THREE.RGBADepthPacking, map: M.blossomTex, alphaTest: 0.22 } : { depthPacking: THREE.RGBADepthPacking, alphaMap: M.leafA, alphaTest: 0.42 });
          self2.realAdd(big);
          if (self2.phone || self2.low) [big.instanceMatrix, big.instanceColor, cd.attributes.uvOff, big.geometry.attributes.uvOff].forEach(function (at) { if (at && at.onUpload) at.onUpload(function () { this.array = null; w.__mfArraysFreed = true; }); });   // 上傳後丟掉 JS 副本
        });
        self2._leafPool = {};
      });
      var PP = pool[key] || (pool[key] = { n: 0, parts: [] }); PP.parts.push([lv.instanceMatrix.array, lv.instanceColor.array, offs]); PP.n += NL;
      card.dispose(); return { x: X, z: Z };
    }
    card.setAttribute("uvOff", new THREE.InstancedBufferAttribute(offs, 2));
    lv.castShadow = !this.low; lv.receiveShadow = true;
    lv.customDepthMaterial = new THREE.MeshDepthMaterial(cherry ? { depthPacking: THREE.RGBADepthPacking, map: M.blossomTex, alphaTest: 0.22 } : { depthPacking: THREE.RGBADepthPacking, alphaMap: M.leafA, alphaTest: 0.42 });
    this.realAdd(lv, null, true);
    if (cherry && !o.noPetals && !o.small) this.realPetals(X, Y, Z, 6 * SC, Math.round((o.lite ? 1500 : 4200) * Q), r);
    return { x: X, z: Z };
  };


  /** 寫實義大利柏樹（細長紡錘形、深綠色密葉）：H 高度、R 最大半徑（公尺） */
  P.realCypress = function (x, y, z, H, R, seed) {
    LQ = this.low || this.phone ? PLQ : 1;
    var THREE = this.THREE, M = this.realMats(), r = rng(seed || 61), Q = this.realQ(), mat4 = new THREE.Matrix4().makeTranslation(x, y, z);
    var tr = limbGeo(THREE, [new THREE.Vector3(0, -0.2, 0), new THREE.Vector3(0.05, H * 0.3, 0), new THREE.Vector3(0, H * 0.85, 0.03)], function (t) { return 0.32 * (1 - t) + 0.04; }, 8, 10, 0.1);
    this.batch.add(tr.g, M.zelkova, mat4, {});
    var prof = function (t) { return R * Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.94)), 0.75) * (1 - t * 0.35); };
    var core = this.geo("realCypCore", function () { var pts = []; for (var i = 0; i <= 12; i++) { var t = i / 12; pts.push(new THREE.Vector2(i === 12 ? 0 : Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.94)), 0.75) * (1 - t * 0.35) * 0.78, t)); } return new THREE.LatheGeometry(pts, 10); });
    var cm = this.mats.realCypCore || (this.mats.realCypCore = new THREE.MeshStandardMaterial({ color: 0x1c2e14, roughness: 0.95 }));
    this.put(core, cm, x, y + H * 0.12, z, 0, R, H * 0.88, R);
    var card = new THREE.PlaneGeometry(1, 1), n = Math.round(2600 * Q), offs = new Float32Array(n * 2), OF = [[0.03, 0.47], [0.03, 0.1], [0.27, 0.62], [0.26, 0.25], [0.02, 0.72]];
    var lv = new THREE.InstancedMesh(card, M.leaves, n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), mt = new THREE.Matrix4(), v = new THREE.Vector3(), out = new THREE.Vector3(), s3 = new THREE.Vector3(), col = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);
    for (var i = 0; i < n; i++) {
      var t = Math.pow(r(), 0.85), a = r() * 6.283, rr = prof(t) * (0.72 + 0.28 * Math.pow(r(), 0.4)), pos = new THREE.Vector3(Math.cos(a) * rr, H * 0.12 + t * H * 0.88, Math.sin(a) * rr);
      out.set(Math.cos(a), 0.8, Math.sin(a)).normalize(); mt.lookAt(pos, pos.clone().add(out), UP); q.setFromRotationMatrix(mt); q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 1.4, (r() - 0.5) * 1.4, r() * 6.28)));
      var sz = 0.42 + r() * 0.25; m4.compose(pos.add(v.set(x, y, z)), q, s3.set(sz, sz * 1.3, sz)); lv.setMatrixAt(i, m4);
      var lit = 0.38 + 0.4 * (rr / (prof(t) + 1e-3) - 0.72) / 0.28 + 0.12 * t; col.setRGB(lit * 0.7, lit * 0.85, lit * 0.55); lv.setColorAt(i, col);
      var oo = OF[Math.floor(r() * OF.length)]; offs[i * 2] = oo[0]; offs[i * 2 + 1] = oo[1];
    }
    card.setAttribute("uvOff", new THREE.InstancedBufferAttribute(offs, 2)); lv.castShadow = !this.low; lv.receiveShadow = true;
    lv.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaMap: M.leafA, alphaTest: 0.42 }); this.realAdd(lv, null, true);
    this.phys.addCircleObstacle(x, z, R * 0.7, y - 0.5, y + H);
  };

  /** 樹下落花（地面上的櫻花瓣，浮在草尖上） */
  P.realPetals = function (X, Y, Z, R, n, r) {
    var THREE = this.THREE, M = this.realMats();
    var geo = this.geo("realPetal", function () { var s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(-0.028, 0.012, -0.026, 0.05, -0.008, 0.058); s.lineTo(0, 0.05); s.lineTo(0.008, 0.058); s.bezierCurveTo(0.026, 0.05, 0.028, 0.012, 0, 0); return new THREE.ShapeGeometry(s, 2); });
    var im = new THREE.InstancedMesh(geo, M.petal, n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s3 = new THREE.Vector3(1, 1, 1), col = new THREE.Color();
    for (var i = 0; i < n; i++) { var a = r() * 6.28, rr = Math.pow(r(), 0.6) * R; e.set(-Math.PI / 2 + (r() - 0.5) * 0.8, 0, r() * 6); q.setFromEuler(e); m4.compose(v.set(X + Math.cos(a) * rr, Y + 0.25 + r() * 0.1, Z + Math.sin(a) * rr), q, s3); im.setMatrixAt(i, m4); im.setColorAt(i, col.setHSL(0.94 + r() * 0.03, 0.55 + r() * 0.2, 0.82 + r() * 0.1)); }
    im.receiveShadow = true; this.realAdd(im, 90);
  };

  /** 樹下植被：蕨類、苔蘚岩石、花叢 */
  /** 這一點是不是步道／廣場／階梯（含邊緣 pad 公尺）：樹下植被、樹根都不能長到上面 */
  P.realOnPave = function (x, z, pad) {
    var ph = this.phys; pad = pad || 0.7;
    for (var i = 0; i < ph.regions.length; i++) { var g = ph.regions[i]; if (g.tag !== "plaza" && g.tag !== "realAve" && g.tag !== "curveStair" && g.tag !== "plazaStair" && g.tag !== "palaceStairUp") continue;
      if (ph.heightIn(g, x, z, -pad) != null || ph.heightIn(g, x + pad, z, -pad) != null || ph.heightIn(g, x - pad, z, -pad) != null || ph.heightIn(g, x, z + pad, -pad) != null || ph.heightIn(g, x, z - pad, -pad) != null) return true; }
    return false;
  };
  P.realUnderstory = function (X, Y, Z, seed, offPave) {
    var THREE = this.THREE, M = this.realMats(), r = rng(seed || 31), Q = this.realQ(), self = this;
    // 樹下植被不能長到步道、廣場、階梯上（offPave：呼叫端另外指定的鋪面判斷，例如村莊的中庭與橋頭步道）
    var onPave = function (x, z, pad) { pad = pad || 0.7; return !!(offPave && offPave(x, z, pad)) || self.realOnPave(x, z, pad); };
    var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s3 = new THREE.Vector3(), col = new THREE.Color();
    // 蕨葉
    var fg = this.geo("realFrond", function () {
      var pos = [], idx = [], N = 22, vi = 0, L = 0.9;
      for (var i = 0; i < N; i++) {
        var t = i / N, t2 = (i + 1) / N, y = L * (0.55 * Math.sin(t * 2.4) - 0.35 * t * t), z = t * L * (1 - 0.15 * t), yy = L * (0.55 * Math.sin(t2 * 2.4) - 0.35 * t2 * t2), zz = t2 * L * (1 - 0.15 * t2), wd = L * 0.22 * Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.05)) * (1 - t * 0.35);
        pos.push(0, y, z, 0, yy, zz); var b = vi; vi += 2;
        [-1, 1].forEach(function (sd) { var mz = (z + zz) / 2, my = (y + yy) / 2; pos.push(sd * wd, my - wd * 0.25, mz + L * 0.02, sd * wd * 0.5, my - wd * 0.05, mz + L * 0.035); idx.push(b, vi, vi + 1, b, vi + 1, b + 1); vi += 2; });
      }
      var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
    });
    var ferns = []; for (var i = 0; i < 14; i++) { var a = r() * 6.283, rr = 1.4 + r() * 2.4, fx = X + Math.cos(a) * rr, fz = Z + Math.sin(a) * rr; if (!onPave(fx, fz, 1.3)) ferns.push([fx, fz, 0.7 + r() * 0.6]); }
    if (!ferns.length) ferns.push([X, Z, 0.6]);
    var NF = Math.round(320 * Math.max(0.4, Q)), fr = new THREE.InstancedMesh(fg, M.fern, NF);
    for (i = 0; i < NF; i++) { var f = ferns[i % ferns.length]; e.set(-0.45 + r() * 0.35, r() * 6.283, (r() - 0.5) * 0.4, "YXZ"); q.setFromEuler(e); var sc = f[2] * (0.6 + r() * 0.6); m4.compose(v.set(f[0], Y + 0.02, f[1]), q, s3.set(sc, sc, sc)); fr.setMatrixAt(i, m4); fr.setColorAt(i, col.setHSL(0.25 + r() * 0.05, 0.55 + r() * 0.2, 0.16 + r() * 0.1)); }
    fr.castShadow = !this.low; fr.receiveShadow = true; this.realAdd(fr, 90);
    // 苔蘚岩石
    [[2.1, 0.8, 0.75], [-1.9, 1.6, 0.55], [0.6, -2.3, 0.9], [2.8, -1.4, 0.45], [-2.7, -0.6, 0.6], [1.2, 2.6, 0.4]].forEach(function (R, k) {
      if (onPave(X + R[0], Z + R[1], R[2] * 1.3 + 0.2)) return;
      var g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position, cols = [];
      for (var i = 0; i < p.count; i++) { var x = p.getX(i), y = p.getY(i), z = p.getZ(i), kk = 1 + 0.22 * nz(x * 1.3 + R[0], y * 1.3, z * 1.3) + 0.08 * nz(x * 4, y * 4 + R[1], z * 4); p.setXYZ(i, x * kk * 1.2, y * kk * 0.62, z * kk); }
      g.computeVertexNormals(); var n = g.attributes.normal;
      for (i = 0; i < p.count; i++) { var m = Math.max(0, Math.min(1, (n.getY(i) - 0.55) * 2.2 + 0.55 * nz(p.getX(i) * 3, p.getY(i) * 3, p.getZ(i) * 3))); cols.push(1 - m, 1, 1); }
      g.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
      self.put(g, M.rock, X + R[0], Y + R[2] * 0.18, Z + R[1], k * 1.3, R[2], R[2], R[2]);
      self.phys.addCircleObstacle(X + R[0], Z + R[1], R[2] * 1.05, Y - 0.5, Y + R[2] * 0.6);
    });
    // 花叢
    var clumps = []; for (i = 0; i < 16; i++) { var a2 = r() * 6.283, r2 = 1.2 + r() * 2.8, cx2 = X + Math.cos(a2) * r2, cz2 = Z + Math.sin(a2) * r2; if (!onPave(cx2, cz2)) clumps.push([cx2, cz2, 0.25 + r() * 0.25]); }
    if (!clumps.length) clumps.push([X, Z, 0.2]);
    this.realBush(clumps, Y, Math.round(1800 * Q), r);
    [[0xff6fae, 700, 5, 0.05], [0xffffff, 500, 6, 0.04], [0xd987ff, 260, 5, 0.045]].forEach(function (F) {
      self.realFlowers(clumps, Y, Math.round(F[1] * Q), F[0], F[2], F[3], r, true);
    });
  };
  P.realBush = function (clumps, Y, n, r, lsz) {
    var THREE = this.THREE, M = this.realMats(), card = this.geo("realBushCard", function () { var c = new THREE.PlaneGeometry(1, 1), u = c.attributes.uv; for (var i = 0; i < 4; i++) { u.setX(i, u.getX(i) * 0.27 + 0.03); u.setY(i, u.getY(i) * 0.27 + 0.47); } return c; });
    var im = new THREE.InstancedMesh(card, M.bushLeaf, n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s3 = new THREE.Vector3(), col = new THREE.Color();
    for (var i = 0; i < n; i++) { var c = clumps[i % clumps.length]; v.set(r() - 0.5, r() * 0.8, r() - 0.5).normalize().multiplyScalar(Math.pow(r(), 0.5) * c[2]); e.set(r() * 6, r() * 6, r() * 6); q.setFromEuler(e); var sz = (0.16 + r() * 0.1) * (lsz || 1); m4.compose(v.add(new THREE.Vector3(c[0], (c[3] != null ? c[3] : Y) + c[2] * 0.45, c[1])), q, s3.set(sz, sz, sz)); im.setMatrixAt(i, m4); im.setColorAt(i, col.setHSL(0.24, 0.45, 0.62 + r() * 0.3)); }
    im.castShadow = !this.low; im.receiveShadow = true; this.realAdd(im, 120);
  };
  /** 花朵（圓潤花瓣＋黃色花心）；clumps 的每一叢 [x, z, 半徑] */
  P.realFlowers = function (clumps, Y, n, color, petals, size, r, center, yLift) {
    var THREE = this.THREE, M = this.realMats(), key = "realFlower" + petals + "_" + size;
    var geo = this.geo(key, function () { var sh = new THREE.Shape(), PS = petals > 8 ? 3 : 5; for (var k = 0; k <= petals * PS; k++) { var a = k / (petals * PS) * 6.2832, rr = size * (0.3 + 0.7 * Math.pow(Math.abs(Math.cos(a * petals / 2)), 0.6)); if (k === 0) sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } var g = new THREE.ShapeGeometry(sh, 1); g.rotateX(-Math.PI / 2); var p = g.attributes.position; for (var i = 0; i < p.count; i++) { var d = Math.hypot(p.getX(i), p.getZ(i)); p.setY(i, d * d * 4); } g.computeVertexNormals(); return g; });
    var mk = "realFlowerMat" + color; var mat = this.mats[mk] || (this.mats[mk] = new THREE.MeshStandardMaterial({ color: color, side: THREE.DoubleSide, roughness: 0.55 }));
    var im = new THREE.InstancedMesh(geo, mat, n), ic = center ? new THREE.InstancedMesh(this.geo("realFC" + size, function () { var g = new THREE.OctahedronGeometry(size * 0.22, 0); g.scale(1, 0.5, 1); return g; }), M.fc, n) : null;
    var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s3 = new THREE.Vector3();
    for (var i = 0; i < n; i++) { var c = clumps[Math.floor(r() * clumps.length)]; v.set(r() - 0.5, r() * 0.9, r() - 0.5).normalize().multiplyScalar(c[2] * (0.7 + r() * 0.35)); e.set(0.4 + r() * 0.7, r() * 6.28, (r() - 0.5) * 0.4, "YXZ"); q.setFromEuler(e); var sz = (0.8 + r() * 0.5) * (yLift ? 2 : 1); m4.compose(v.add(new THREE.Vector3(c[0], (c[3] != null ? c[3] : Y) + c[2] * 0.5 + 0.05 + (yLift || 0), c[1])), q, s3.set(sz, sz, sz)); im.setMatrixAt(i, m4); if (ic) ic.setMatrixAt(i, m4); }
    im.castShadow = !this.low; this.realAdd(im, 110); if (ic) this.realAdd(ic, 110);
  };

  /** 沿著曲線（中心線 pts＝[[x,z],...]）的白大理石金邊花台，裡面種滿花 */
  P.realPlanter = function (pts, Y, seed, dmul) {
    var THREE = this.THREE, M = this.realMats(), G = this.realGeo(), r = rng(seed || 51), Q = this.realQ() * (dmul || 1), W = 0.75, T = 0.2, self = this, i;
    var cv = new THREE.CatmullRomCurve3(pts.map(function (p) { return new THREE.Vector3(p[0], 0, p[1]); })), N = 60, smp = cv.getSpacedPoints(N);
    function offs(off) { return smp.map(function (p, k) { var t = cv.getTangentAt(k / N), nx = -t.z, nz2 = t.x; return [p.x + nx * off, p.z + nz2 * off]; }); }
    function band(o0, o1) { var a = offs(o0), b = offs(o1).reverse(), sh = new THREE.Shape(); a.concat(b).forEach(function (p, k) { if (k === 0) sh.moveTo(p[0], -p[1]); else sh.lineTo(p[0], -p[1]); }); return sh; }
    function strip(o0, o1, h, y, mat) { var g = new THREE.ExtrudeGeometry(band(o0, o1), { depth: h, bevelEnabled: false, curveSegments: 2 }); g.rotateX(-Math.PI / 2); self.put(g, mat, 0, Y + y, 0, 0, 1, 1, 1); }
    strip(-W - T, -W, 0.42, 0, M.white); strip(W, W + T, 0.42, 0, M.white); strip(-W - T - 0.05, -W + 0.03, 0.06, 0.42, M.white); strip(W - 0.03, W + T + 0.05, 0.06, 0.42, M.white);
    [0, N].forEach(function (k) { var p = smp[k], t = cv.getTangentAt(k / N); self.put(G.box, M.white, p.x, Y + 0.21, p.z, Math.atan2(-t.z, t.x) + Math.PI / 2, 2 * (W + T), 0.42, T); });
    [-W - T - 0.055, W + T + 0.055].forEach(function (off) { var g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(offs(off).map(function (p) { return new THREE.Vector3(p[0], Y + 0.47, p[1]); })), 60, 0.013, 3, false); self.put(g, M.gold, 0, 0, 0, 0, 1, 1, 1, { cast: false }); });
    var sg = new THREE.ShapeGeometry(band(-W, W)); sg.rotateX(-Math.PI / 2); this.put(sg, M.soil, 0, Y + 0.36, 0, 0, 1, 1, 1, { cast: false });
    for (i = 0; i <= N; i += 2) this.phys.addCircleObstacle(smp[i].x, smp[i].z, W + T, Y - 0.5, Y + 0.48);
    // 花：一叢一叢沿著花台中心線
    var clumps = []; for (i = 0; i < 70; i++) { var t = r(), p = cv.getPointAt(t), tg = cv.getTangentAt(t), off = (r() - 0.5) * 2 * (W - 0.15); clumps.push([p.x - tg.z * off, p.z + tg.x * off, 0.14 + r() * 0.14]); }
    this.realBush(clumps, Y + 0.36, Math.round(4200 * Q), r);
    var L = cv.getLength(), dens = L / 21;
    [[0xffffff, 700, 14, 0.055], [0xff5fa2, 1000, 5, 0.055], [0xffa6c9, 900, 5, 0.055]].forEach(function (F) { self.realFlowers(clumps, Y + 0.36, Math.round(F[1] * dens * Q), F[0], F[2], F[3], r, true, 0.12); });
    if (!clumps.length) return;   // GM 把整個花台的花叢都刪光：不種薰衣草（下面要從花叢清單挑位置，空清單會讓整張地圖建不起來，B-25）
    // 薰衣草花穗
    var lg = this.geo("realLav", function () { var lp = []; for (var k = 0; k <= 7; k++) { var ly = k / 7; lp.push(new THREE.Vector2(k === 7 ? 0 : 0.014 + 0.008 * (k % 2) * (1 - ly * 0.5), ly * 0.24)); } return new THREE.LatheGeometry(lp, 4); });
    var nl = Math.round(380 * dens * Q), lm = this.mats.realLav || (this.mats.realLav = new THREE.MeshStandardMaterial({ roughness: 0.8 })), li = new THREE.InstancedMesh(lg, lm, nl), st = new THREE.InstancedMesh(this.geo("realStem", function () { var g = new THREE.CylinderGeometry(0.0025, 0.0035, 1, 4); g.translate(0, 0.5, 0); return g; }), M.stem, nl);
    var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s3 = new THREE.Vector3(), col = new THREE.Color(), q0 = new THREE.Quaternion();
    for (i = 0; i < nl; i++) { var c = clumps[Math.floor(r() * clumps.length)], hh = Y + 0.36 + 0.28 + r() * 0.24; e.set((r() - 0.5) * 0.25, r() * 6, (r() - 0.5) * 0.25); q.setFromEuler(e); var px = c[0] + (r() - 0.5) * 0.3, pz = c[1] + (r() - 0.5) * 0.3; m4.compose(v.set(px, hh, pz), q, s3.set(1, 1, 1)); li.setMatrixAt(i, m4); li.setColorAt(i, col.setHSL(0.74 + r() * 0.04, 0.45 + r() * 0.2, 0.5 + r() * 0.12)); m4.compose(v.set(px, Y + 0.36, pz), q0, s3.set(1, hh - Y - 0.36, 1)); st.setMatrixAt(i, m4); }
    li.castShadow = !this.low; this.realAdd(li, 110); this.realAdd(st, 110);
  };

  /** 寫實草葉（細長、深淺綠、隨機傾斜）；dens(x,z) 回傳 0～1 的密度 */
  P.realBlades = function (X, Z, R, h, dens, nMax, yAt) {   // yAt(x, z)：有地形起伏時的地面高度（選填）
    var THREE = this.THREE, ph = this.phys, r = rng(77), n = Math.round((nMax || 90000) * this.realQ()), self = this;
    var geo = this.geo("realBlade", function () { var g = new THREE.PlaneGeometry(0.03, 0.2, 1, 3); g.translate(0, 0.1, 0); var p = g.attributes.position; for (var i = 0; i < p.count; i++) { var t = p.getY(i) / 0.2; p.setX(i, p.getX(i) * (1 - t)); p.setZ(i, t * t * 0.07); } return g; });
    var mat = this.mats.realBladeMat || (this.mats.realBladeMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }));
    var im = new THREE.InstancedMesh(geo, mat, n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s3 = new THREE.Vector3(), col = new THREE.Color(), cnt = 0, tries = 0;
    while (cnt < n && tries < n * 12) {
      tries++; var a = r() * 6.283, rr = Math.sqrt(r()) * R, x = X + Math.cos(a) * rr, z = Z + Math.sin(a) * rr;
      if (r() > dens(x, z)) continue;
      var cov = false; for (var i = 0; i < ph.regions.length; i++) { var g = ph.regions[i]; if ((g.tag === "plaza" || g.tag === "realAve") && ph.heightIn(g, x, z, -0.1) != null) { cov = true; break; } }
      if (cov || ph.blocked(x, z, h, 0.05)) continue;
      e.set((r() - 0.5) * 0.5, r() * 6.28, (r() - 0.5) * 0.5); q.setFromEuler(e); var ss = 0.7 + r() * 0.9;
      m4.compose(v.set(x, (yAt ? yAt(x, z) : h) - 0.02, z), q, s3.set(ss, ss * (0.5 + r() * 0.9), ss)); im.setMatrixAt(cnt, m4);
      im.setColorAt(cnt, col.setHSL(0.22 + r() * 0.06, 0.45 + r() * 0.25, 0.14 + r() * 0.14)); cnt++;
    }
    im.count = cnt; im.receiveShadow = true; this.realAdd(im, 70);
  };


  /**
   * 寫實林蔭大道（直線橋面上的裝飾）：o = { x, z0, z1（z0 > z1）, w（橋寬，公尺）, h, skip: [[z, 半徑], ...]（不放鑲嵌圓紋的位置） }
   * 中央 12 公尺車道的金線與紫色導引光、每 32 公尺一個金色鑲嵌圓紋；兩側是一段段花台，花台之間交錯種櫻花樹與櫸木。
   */
  P.realBoulevard = function (o) {
    var THREE = this.THREE, M = this.realMats(), G = this.realGeo(), self = this, h = o.h || 0, X = o.x, L = o.z0 - o.z1, zc = (o.z0 + o.z1) / 2, AW = Math.min(6, o.w * 0.136), TSC = Math.min(1, o.w / 30);   // 窄橋：車道與樹跟著縮
    var pl = this.geo("plane", function () { var g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; });
    if (!o.glow) [-1, 1].forEach(function (sd) {   // 有石縫光帶時，中間這組白紫色導引線不用
      self.put(G.box, M.gold, X + sd * AW, h + 0.012, zc, 0, 0.06, 0.02, L, { cast: false });
      self.put(G.box, M.guide, X + sd * (AW + 0.12), h + 0.014, zc, 0, 0.05, 0.02, L, { cast: false });
      if (!self.low) self.put(pl, M.stripGlow, X + sd * (AW + 0.12), h + 0.016, zc, 0, 0.9, 1, L, { cast: false, receive: false });
    });
    var inl = this.geo("realInlay", function () { var g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; });
    for (var z = o.z0 - 16; z > o.z1 + 8; z -= 32) { if ((o.skip || []).some(function (s) { return Math.abs(z - s[0]) < s[1]; })) continue; this.put(inl, M.inlay, X, h + 0.015, z, 0, AW * 1.4, 1, AW * 1.4, { cast: false }); }
    // 花台＋樹（樹放在花台之間的空檔，兩側交錯）
    var PX = o.w / 2 - Math.max(2.6, o.w * 0.11), seg = o.segs || 4, span = (L - 8) / seg, k = 0;
    var ph = this.phys, free = function (x, z, pad) { for (var i = 0; i < ph.regions.length; i++) { var g = ph.regions[i]; if (g === o.reg || g.tag === "plaza" || g.tag === "realAve") continue; if (ph.heightIn(g, x, z, -pad) != null) return false; } return true; };
    [-1, 1].forEach(function (sd, side) {
      for (var i = 0; i < seg; i++) {
        var za = o.z0 - 4 - i * span - 4, zb = za - span + 8, pts = [];
        // 有別的通道接進來的地方留空（花台切成幾段，樹與燈也避開）
        var px = function (zp) { return X + sd * PX; }, run = [];
        var flush = function () { if (run.length > 1 && run[0][1] - run[run.length - 1][1] > 6) { var pp = [], n6 = 6; for (var t = 0; t <= n6; t++) { var zp = run[0][1] + (run[run.length - 1][1] - run[0][1]) * t / n6; pp.push([px(zp), zp]); } self.realPlanter(pp, h, 200 + side * 10 + i + pp[0][1], 0.6); } run = []; };
        for (var zp = za; zp >= zb; zp -= 1) { if (free(px(zp), zp, 3)) run.push([px(zp), zp]); else flush(); } flush();
        if (i < seg - 1) { var tz = zb - 4, kind = (i + side) % 2 ? "zelkova" : "cherry", tx = X + sd * (PX + (kind === "zelkova" ? -0.8 : 0));
          if (free(tx, tz, 6)) { self.realTree({ x: tx, y: h, z: tz, kind: kind, seed: 500 + k * 13, scale: TSC }); self.realLamp(X + sd * (PX - 3.2 * TSC), h, tz + 3.5); self.realLamp(X + sd * (PX - 3.2 * TSC), h, tz - 3.5); } k++; }
      }
    });
  };


  /**
   * 寫實圓形廣場：o = { x, z, R（半徑，公尺）, h, reg, beds: [{ x, z, r, kind: "cherry"|"zelkova" }] }
   * 大理石鋪面＋圍著中心的大型金色鑲嵌圓紋、島緣鏤空護欄與水晶燈；四角花圃＝白大理石金邊矮牆＋寫實草皮＋一圈花＋中央一棵樹（含樹下植被）。
   */
  P.realPlaza = function (o) {
    var THREE = this.THREE, M = this.realMats(), self = this, h = o.h || 0, X = o.x, Z = o.z, R = o.R, Q = this.realQ();
    var disc = this.geo("disc96", function () { var g = new THREE.CircleGeometry(1, 96); g.rotateX(-Math.PI / 2); return g; });
    var pave = M.slab.clone(); pave.map = M.slab.map.clone(); pave.map.repeat.set(R * 2 / 3, R * 2 / 3); pave.map.needsUpdate = true;
    this.put(disc, o.paveMat || pave, X, h + 0.005, Z, 0, o.paveR || R, 1, o.paveR || R, { cast: false });
    var inl = this.geo("realInlay", function () { var g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; });
    this.put(inl, M.inlay, X, h + 0.015, Z, 0, R * 0.95, 1, R * 0.95, { cast: false });
    (o.beds || []).forEach(function (b, k) {
      var r = rng(700 + k), rr = b.r;
      var wall = self.geo("realBedWall" + rr, function () { return new THREE.CylinderGeometry(rr, rr, 0.42, 96, 1, true); });
      self.put(wall, M.white, b.x, h + 0.21, b.z, 0, 1, 1, 1);
      var cap = self.geo("realBedCap" + rr, function () { var g = new THREE.RingGeometry(rr - 0.3, rr + 0.06, 96); g.rotateX(-Math.PI / 2); return g; });
      self.put(cap, M.white, b.x, h + 0.43, b.z, 0, 1, 1, 1, { cast: false });
      [[rr + 0.065, 0.45], [rr + 0.005, 0.2]].forEach(function (q) { var tg = self.geo("realBedGold" + q[0].toFixed(2), function () { var g = new THREE.TorusGeometry(q[0], 0.014, 3, 96); g.rotateX(Math.PI / 2); return g; }); self.put(tg, M.gold, b.x, h + q[1], b.z, 0, 1, 1, 1, { cast: false }); });
      var LR = Math.max(1, Math.round(rr / 2.5)), lawn = self.fxLawn ? self.fxLawn({ edge: [0, 0, -99] }) : self.mats["realBedLawn" + LR] || (self.mats["realBedLawn" + LR] = (function () { var m = M.lawn.clone(); m.map = self.realTex("grass_diff_1k.jpg", 1, LR, LR); m.normalMap = self.realTex("grass_nor_1k.jpg", 0, LR, LR); return m; })());
      self.put(disc, lawn, b.x, h + 0.4, b.z, 0, rr - 0.3, 1, rr - 0.3, { cast: false });
      // 沿牆內側一圈花
      var clumps = [], nC = Math.round(rr * 7); for (var i = 0; i < nC; i++) { var a = i / nC * Math.PI * 2 + r() * 0.1, d = rr - 0.9 - r() * 2.2; clumps.push([b.x + Math.cos(a) * d, b.z + Math.sin(a) * d, 0.18 + r() * 0.16]); }
      self.realBush(clumps, h + 0.4, Math.round(nC * 45 * Q), r);
      [[0xffffff, 14, 0.055, 12], [0xff5fa2, 5, 0.055, 16], [0xffa6c9, 5, 0.055, 14]].forEach(function (F) { self.realFlowers(clumps, h + 0.4, Math.round(nC * F[3] * Q), F[0], F[1], F[2], r, true, 0.1); });
      // 樹＋樹下植被
      self.realTree({ x: b.x, y: h + 0.4, z: b.z, kind: b.kind, seed: 800 + k * 7 });
      [[0.45, -0.3, 0.62], [-0.4, 0.4, 0.68]].forEach(function (t, j) { self.realTree({ x: b.x + rr * t[0], y: h + 0.4, z: b.z + rr * t[1], kind: b.kind, scale: t[2], seed: 850 + k * 7 + j, noPetals: true }); });
      self.realUnderstory(b.x, h + 0.4, b.z, 900 + k);
      if (b.kind === "cherry") self.realPetals(b.x, h, b.z, rr + 4, Math.round(1500 * Q), r);
    });
  };


  /** 大理石鋪面材質（給 c.island 的 paveMat 用；radius 公尺） */
  P.realPaveMat = function (radius) {
    var k = "realPave" + Math.round(radius); if (this.mats[k]) return this.mats[k];
    var m = this.realMats().slab.clone(); m.map = m.map.clone(); m.map.needsUpdate = true; m.map.repeat.set(radius * 2 / 3, radius * 2 / 3); return (this.mats[k] = m);
  };

  /**
   * 村莊周圍環境（寫實版）：o = { x, z, r（可走半徑）, R（外緣）, h, pave（鋪面半徑）, reg, keep: [[x0,z0,x1,z1], ...]（步道，公尺）, kinds: ["zelkova","cherry","cypress"], trees, seed }
   * 寫實草皮＋草葉、島緣鏤空護欄與水晶燈、草地上的寫實樹（避開步道、建築、橋）、花叢。
   */
  P.realVillage = function (o) {
    var THREE = this.THREE, M = this.realMats(), self = this, h = o.h, X = o.x, Z = o.z, r = rng(o.seed || 41), ph = this.phys, Q = this.realQ();
    if (o.reg) o.reg.realRim = true;   // 島緣灌叢改寫實（cliffGreen）
    var LR = Math.max(1, Math.round(o.R / 2.5)), lawn = this.fxLawn ? this.fxLawn({ vc: !!(o.carve && o.carve.field && this.carvedLawn), edge: [X, Z, o.pave], glow: o.glow ? { col: o.glow.ring, r: o.pave - 2.075, seg: (o.apron || []).map(function (A) { return [A[0], A[1], X, Z, A[2] / 2 - 1.47]; }).concat((o.roads || []).map(function (A) { return [A.pts[2][0], A.pts[2][1], A.pts[0][0], A.pts[0][1], A.w / 2 - 1.47]; })) } : null }) : this.mats["realLawn" + LR] || (this.mats["realLawn" + LR] = (function () { var m = M.lawn.clone(); m.map = self.realTex("grass_diff_1k.jpg", 1, LR, LR); m.normalMap = self.realTex("grass_nor_1k.jpg", 0, LR, LR); return m; })());
    var disc = this.geo("disc96", function () { var g = new THREE.CircleGeometry(1, 96); g.rotateX(-Math.PI / 2); return g; });
    var carveD = o.carve && o.carve.field && this.carvedLawn ? this.carvedLawn(X, Z, o.R, h, o.carve.field, lawn) : null;   // 挖了寫實河道的草地（world-water.js）
    if (!carveD) this.put(disc, lawn, X, h - 0.02, Z, 0, o.R, 1, o.R, { cast: false });
    if (o.pcg && this.pcgValley) this.pcgValley(o, lawn);   // Vision PCG 森林河谷資料：地形起伏、樹木岩石、古樹（world-pcg.js）
    function segD(px, pz, k) { var ax = k[0], az = k[1], bx = k[2] - ax, bz = k[3] - az, L2 = bx * bx + bz * bz, t = L2 ? Math.max(0, Math.min(1, ((px - ax) * bx + (pz - az) * bz) / L2)) : 0; return Math.hypot(px - ax - bx * t, pz - az - bz * t); }
    function clear(px, pz, need) {
      for (var i = 0; i < (o.keep || []).length; i++) if (segD(px, pz, o.keep[i]) < need + 3) return false;
      if (aprons.length && onApron(px, pz, need)) return false;
      if (ph.blocked(px, pz, h, need)) return false;
      for (i = 0; i < ph.regions.length; i++) { var g = ph.regions[i]; if (g !== o.reg && ph.heightIn(g, px, pz, -need) != null) return false; }
      return true;
    }
    // 橋尾引道：和橋面同寬、同一套石板，順著橋的方向彎進圓形鋪面，照圓弧切齊
    var aprons = []; if (this.fxRibbon) (o.apron || []).forEach(function (A) {
      var dir = null; ph.regions.forEach(function (g) { if (g.type !== "path" || dir) return; var n = g.pts.length; [[g.pts[0], g.pts[1]], [g.pts[n - 1], g.pts[n - 2]]].forEach(function (e) { if (Math.hypot(e[0][0] - A[0], e[0][1] - A[1]) < 0.6) { var l = Math.hypot(e[0][0] - e[1][0], e[0][1] - e[1][1]) || 1; dir = [(e[0][0] - e[1][0]) / l, (e[0][1] - e[1][1]) / l]; } }); });
      var cx = X - A[0], cz = Z - A[1], D = Math.hypot(cx, cz), len = D - o.pave + 6; cx /= D; cz /= D; dir = dir || [cx, cz]; if (len < 6.5) return;
      var E = [A[0] + cx * len, A[1] + cz * len], hw = A[2] / 2, P1 = [A[0] + dir[0] * len * 0.42, A[1] + dir[1] * len * 0.42], P2 = [E[0] - cx * len * 0.42, E[1] - cz * len * 0.42], pts = [];
      for (var i = 0; i <= 16; i++) { var t = i / 16, w = 1 - t, b0 = w * w * w, b1 = 3 * w * w * t, b2 = 3 * w * t * t, b3 = t * t * t; pts.push([A[0] * b0 + P1[0] * b1 + P2[0] * b2 + E[0] * b3, A[1] * b0 + P1[1] * b1 + P2[1] * b2 + E[1] * b3, h]); }
      pts.unshift([A[0] - dir[0] * 0.8, A[1] - dir[1] * 0.8, h - 0.02]);   // 往橋面底下多塞一截：兩段方向差一點點時，接縫不會露出草
      self.batch.add(self.fxRibbon(pts, A[2]), self.fxDeckMat([[X, Z, o.pave - 0.2]], o.glow && o.glow.road), new THREE.Matrix4(), { cast: false }); aprons.push({ pts: pts, hw: hw });
    });
    // 草地上的石板路（o.roads＝[{ pts: [[x, z]…], w }]，第一點在鋪面裡，照圓弧切齊）
    if (this.fxRibbon) (o.roads || []).forEach(function (A) {
      var cu = new THREE.CatmullRomCurve3(A.pts.map(function (p) { return new THREE.Vector3(p[0], h, p[1]); }), false, "centripetal"), pts = cu.getSpacedPoints(Math.max(8, Math.round(cu.getLength() / 1.6))).map(function (v) { return [v.x, v.z, h]; });
      self.batch.add(self.fxRibbon(pts, A.w), self.fxDeckMat([[X, Z, o.pave - 0.2]], o.glow && o.glow.road), new THREE.Matrix4(), { cast: false }); aprons.push({ pts: pts, hw: A.w / 2 });
    });
    function onApron(x, z, pad) { return aprons.some(function (a) { return a.pts.some(function (p, i) { if (!i) return false; var q = a.pts[i - 1], dx = p[0] - q[0], dz = p[1] - q[1], t = Math.max(0, Math.min(1, ((x - q[0]) * dx + (z - q[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - q[0] - dx * t, z - q[1] - dz * t) < a.hw + pad; }); }); }
    // 步道（橋頭到鋪面）：大理石板＋兩側金邊
    var G = this.realGeo(), pl = this.geo("plane", function () { var g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; }), PW = o.pathW || 6;
    (self.fxRibbon && o.apron ? [] : o.keep || []).forEach(function (k) {
      var ax = k[0], az = k[1], dx = k[2] - ax, dz = k[3] - az, L = Math.hypot(dx, dz); if (L < 1) return;
      var t1 = 1; for (var t = 0; t <= 1; t += 0.01) if (Math.hypot(ax + dx * t - X, az + dz * t - Z) < o.pave - 1) { t1 = t; break; }
      var L1 = L * t1, cx = ax + dx * t1 / 2, cz = az + dz * t1 / 2, yaw = Math.atan2(dx, dz), ux = dz / L, uz = -dx / L; if (self.fxLawn && L1 < 3) return;   // 橋面已照圓弧接到鋪面，不用補這一小段
      var m = self.mats["realPath" + Math.round(L1)] || (self.mats["realPath" + Math.round(L1)] = (function () { var mm = M.slab.clone(); mm.map = mm.map.clone(); mm.map.needsUpdate = true; mm.map.repeat.set(PW / 3, L1 / 3); return mm; })());
      self.put(pl, m, cx, h + 0.012, cz, yaw, PW, 1, L1, { cast: false });
      [-1, 1].forEach(function (sd) { self.put(G.box, M.gold, cx + ux * sd * PW / 2, h + 0.02, cz + uz * sd * PW / 2, yaw, 0.06, 0.02, L1, { cast: false }); });
    });
    var onVPave = function (x, z, pad) {   // 村莊中庭鋪面＋橋頭步道（含邊緣 pad）
      pad = pad || 0.7; if (Math.hypot(x - X, z - Z) < o.pave + pad || onApron(x, z, pad)) return true;
      return (o.keep || []).some(function (k) { var dx = k[2] - k[0], dz = k[3] - k[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - k[0]) * dx + (z - k[1]) * dz) / L2)); return Math.hypot(x - k[0] - dx * t, z - k[1] - dz * t) < (o.pathW || 6) / 2 + pad; });
    };
    // 樹與花叢要等建築、橋都建好（才知道哪裡要避開）
    this.railJobs.unshift(function () {
      var kinds = o.kinds || ["zelkova"], nT = o.trees || 6, placed = 0, a0 = r() * 6.283;
      for (var tries = 0; tries < nT * 12 && placed < nT; tries++) {
        var a = a0 + tries * 2.39996, d = o.pave + 4 + r() * Math.max(0.5, o.r - o.pave - 9), px = X + Math.cos(a) * d, pz = Z + Math.sin(a) * d, kind = kinds[placed % kinds.length];
        if (!clear(px, pz, kind === "cypress" ? 2.5 : 4.8)) continue;
        if (kind === "cypress") self.realCypress(px, h, pz, 13 + r() * 4, 1.9 + r() * 0.4, (o.seed || 41) + placed);
        else { self.realTree({ x: px, y: h, z: pz, kind: kind, seed: (o.seed || 41) * 7 + placed, scale: 0.85 + r() * 0.15, lite: true }); if (placed < 1) self.realUnderstory(px, h, pz, (o.seed || 41) + 50 + placed, onVPave); }
        placed++;
      }
      var clumps = [];
      for (tries = 0; tries < 160 && clumps.length < 26; tries++) { var a2 = r() * 6.283, d2 = o.pave + 1.5 + r() * (o.r - o.pave - 3), qx = X + Math.cos(a2) * d2, qz = Z + Math.sin(a2) * d2; if (clear(qx, qz, 0.6)) clumps.push([qx, qz, 0.3 + r() * 0.3]); }
      if (clumps.length && o.flowers !== false) {
        self.realBush(clumps, h, Math.round(clumps.length * 90 * Q), r);
        [[0xff6fae, 5, 0.05, 30], [0xffffff, 14, 0.055, 26], [0xd987ff, 5, 0.045, 16]].forEach(function (F) { self.realFlowers(clumps, h, Math.round(clumps.length * F[3] * Q), F[0], F[1], F[2], r, true); });
      }
      var decks = ph.regions.filter(function (g) { return g.type === "path" && g.pts.some(function (p) { return Math.hypot(p[0] - X, p[1] - Z) < o.r + 4; }); });   // 草葉不長在橋面、步道上
      if (o.pave < o.r - 1) self.realBlades(X, Z, o.r - 0.4, h, function (x, z) { for (var d = 0; d < decks.length; d++) if (ph.heightIn(decks[d], x, z, -0.4) != null) return 0; if (Math.hypot(x - X, z - Z) < o.pave + 0.3 || onApron(x, z, 0.3)) return 0; if (carveD && carveD(x, z).e < 2.6) return 0; for (var i = 0; i < (o.keep || []).length; i++) if (!aprons.length && segD(x, z, o.keep[i]) < (o.pathW || 6) / 2 + 0.2) return 0; return 0.5; }, 22000, o.pcgY);
    });
  };

  /**
   * 入口觀景台（寫實版）：o = { x, z, h, r（可走半徑）, R（外緣半徑）, reg, plazaR, aveW, aveTo（步道終點 z）, trees: [{x,z,kind}] }
   * 島本身用 c.island({... pave: 0, rail: false })，這裡只加上寫實外觀。
   */
  P.realEntrance = function (o) {
    var THREE = this.THREE, M = this.realMats(), G = this.realGeo(), self = this, h = o.h || 0, X = o.x, Z = o.z, PR = o.plazaR, AW = o.aveW / 2, z0 = Z - PR * 0.85, z1 = o.aveTo;
    // 寫實草皮（蓋住原本的草地頂面）
    var lawn = M.lawn.clone(), LR = Math.round(o.R / 2.5); lawn.map = this.realTex("grass_diff_1k.jpg", 1, LR, LR); lawn.normalMap = this.realTex("grass_nor_1k.jpg", 0, LR, LR);
    if (this.fxLawn) lawn = this.fxLawn();
    var disc = this.geo("disc96", function () { var g = new THREE.CircleGeometry(1, 96); g.rotateX(-Math.PI / 2); return g; });
    this.put(disc, lawn, X, h - 0.02, Z, 0, o.R, 1, o.R, { cast: false });
    // 大理石廣場＋步道（金色細裂紋石板）
    var plaza = M.slab.clone(); plaza.map = M.slab.map.clone(); plaza.map.repeat.set(PR / 3, PR / 3); plaza.map.needsUpdate = true;
    var pd = new THREE.CircleGeometry(1, 96); pd.rotateX(-Math.PI / 2); var uv = pd.attributes.uv; for (var i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), uv.getY(i));
    this.put(pd, plaza, X, h + 0.012, Z, 0, PR, 1, PR, { cast: false });
    var aL = z0 - z1, ave = M.slab.clone(); ave.map = M.slab.map.clone(); ave.map.repeat.set(AW * 2 / 3, aL / 3); ave.map.needsUpdate = true;
    var pl = this.geo("plane", function () { var g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; });
    this.put(pl, ave, X, h + 0.011, (z0 + z1) / 2, 0, AW * 2, 1, aL, { cast: false });
    this.phys.addCircle(X, Z, PR, h, "plaza");
    this.phys.addRect(X, (z0 + z1) / 2, AW * 2, aL, 0, h, h, "realAve");
    // 中央金色鑲嵌圓紋＋步道上的兩個小圓紋
    var inl = this.geo("realInlay", function () { var g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; });
    this.put(inl, M.inlay, X, h + 0.02, Z, 0, PR * 1.3, 1, PR * 1.3, { cast: false });
    for (var zz = z0 - 12; zz > z1 + 6; zz -= 16) this.put(inl, M.inlay, X, h + 0.02, zz, 0, AW * 1.4, 1, AW * 1.4, { cast: false });
    // 步道路緣、金線、紫色導引光
    [-1, 1].forEach(function (sd) {
      self.put(G.box, M.white, X + sd * (AW + 0.2), h + 0.08, (z0 + z1) / 2, 0, 0.4, 0.2, aL);
      self.put(G.box, M.gold, X + sd * (AW - 0.08), h + 0.022, (z0 + z1) / 2, 0, 0.05, 0.02, aL, { cast: false });
      self.put(G.box, M.guide, X + sd * (AW + 0.02), h + 0.19, (z0 + z1) / 2, 0, 0.045, 0.03, aL, { cast: false });
      if (!self.low) self.put(pl, M.stripGlow, X + sd * (AW - 0.1), h + 0.024, (z0 + z1) / 2, 0, 0.9, 1, aL, { cast: false, receive: false });
    });
    // 廣場周圍的水晶燈（避開步道口）
    for (i = 0; i < 10; i++) { var a = i / 10 * Math.PI * 2 + Math.PI / 10, lx = X + Math.cos(a) * (PR + 0.6), lz = Z + Math.sin(a) * (PR + 0.6); if (lz < Z && Math.abs(lx - X) < AW + 1.2) continue; this.realLamp(lx, h, lz); }
    // 沿步道兩側、和步道平行的花台（花台兩端放水晶燈）
    [-1, 1].forEach(function (sd, k) {
      var pts = []; for (var t = 0; t <= 8; t++) { var zp = z0 - 2 - (z0 - 2 - (z1 + 6)) * t / 8; pts.push([X + sd * (AW + 2.1), zp]); }
      self.realPlanter(pts, h, 60 + k);
      self.realLamp(pts[0][0], h, pts[0][1] + 1.2); self.realLamp(pts[8][0], h, pts[8][1] - 1.2);
    });
    // 樹（櫻花樹下有植被）
    (o.trees || []).forEach(function (t, k) { self.realTree({ x: t.x, y: h, z: t.z, kind: t.kind, seed: 100 + k * 17 }); if (t.kind === "cherry") self.realUnderstory(t.x, h, t.z, 300 + k); });
    // 寫實草葉：集中在步道、廣場、花台與樹的周圍（離路越遠越稀）
    this.railJobs.push(function () { self.realBlades(X, Z, o.r - 1, h, function (x, z) { var dz = Math.max(0, z - Z), dp = Math.hypot(x - X, dz > 0 ? z - Z : 0); var d1 = Math.hypot(x - X, z - Z) - PR, d2 = (z < z0 && z > z1) ? Math.abs(x - X) - AW : 1e9, d = Math.min(Math.max(0, d1), Math.max(0, d2)); (o.trees || []).forEach(function (t) { d = Math.min(d, Math.max(0, Math.hypot(x - t.x, z - t.z) - 2)); }); return Math.exp(-d / 7); }); });
  };

  /** 弧形大階梯（貝茲曲線）：真人尺寸的台階（每階約 28 公分）、每階前緣金線、兩側鏤空護欄；物理是沿曲線的平滑坡道（可以走上走下）。
   *  pts：四個控制點 [[x,z],...]（世界座標）；h0→h1：起點到終點高度；w：寬；slab：懸空斜板的厚度（省略＝實心到底） */
  P.realCurveStair = function (o) {
    var THREE = this.THREE, M = this.realMats(), self = this, b = o.pts, W = o.w;
    function bez(t) { var u = 1 - t; return [u * u * u * b[0][0] + 3 * u * u * t * b[1][0] + 3 * u * t * t * b[2][0] + t * t * t * b[3][0], u * u * u * b[0][1] + 3 * u * u * t * b[1][1] + 3 * u * t * t * b[2][1] + t * t * t * b[3][1]]; }
    var NS = 240, cum = [0], P0 = bez(0), pp = [P0];
    for (var i = 1; i <= NS; i++) { var q = bez(i / NS); pp.push(q); cum.push(cum[i - 1] + Math.hypot(q[0] - pp[i - 1][0], q[1] - pp[i - 1][1])); }
    var L = cum[NS];
    function at(f) { var d = f * L, k = 1; while (k < NS && cum[k] < d) k++; var t = (d - cum[k - 1]) / Math.max(1e-6, cum[k] - cum[k - 1]), a = pp[k - 1], c = pp[k]; return { x: a[0] + (c[0] - a[0]) * t, z: a[1] + (c[1] - a[1]) * t, tx: c[0] - a[0], tz: c[1] - a[1] }; }
    var n = Math.max(4, Math.round(Math.abs(o.h1 - o.h0) / 0.28)), seg = L / n, base0 = Math.min(o.h0, o.h1) - 0.6 * this.S;
    for (var k = 0; k < n; k++) {
      var f = (k + 0.5) / n, p = at(f), ry = Math.atan2(p.tx, p.tz), top = o.h0 + (o.h1 - o.h0) * f, bot = o.slab ? top - o.slab : base0, tl = Math.hypot(p.tx, p.tz) || 1;
      this.box(this.fxStepMat ? this.fxStepMat() : k % 2 ? M.stepA : M.stepB, p.x, (top + bot) / 2, p.z, W, top - bot, seg + 0.03, ry, { cast: false });
      var e = (o.h1 < o.h0 ? 1 : -1) * seg / 2;
      this.box(M.gold, p.x + p.tx / tl * e, top + 0.005, p.z + p.tz / tl * e, W, 0.012, 0.05, ry, { cast: false });
    }
    if (this.fxWall) [-1, 1].forEach(function (sd) {   // 側面連續貼石材，跟著弧度走
      var sk = [], NK = 48; for (var j = 0; j <= NK; j++) { var r = at(j / NK), tl = Math.hypot(r.tx, r.tz) || 1, off = sd * (W / 2 + 0.07); sk.push([r.x - r.tz / tl * off, r.z + r.tx / tl * off, o.h0 + (o.h1 - o.h0) * j / NK - 0.16]); }
      if (sd < 0) sk.reverse(); self.fxWall(sk, function (i) { return o.slab ? sk[i][2] - o.slab + 0.14 : base0; });
    });
    // 物理：沿曲線的坡道（兩端各多延伸一點，和平台重疊）
    var pts = [], NP = 28, s0 = at(0), s1 = at(1), l0 = Math.hypot(s0.tx, s0.tz) || 1, l1 = Math.hypot(s1.tx, s1.tz) || 1, ext = 0.8;
    pts.push([s0.x - s0.tx / l0 * ext, s0.z - s0.tz / l0 * ext, o.h0]);
    for (var j = 0; j <= NP; j++) { var r = at(j / NP); pts.push([r.x, r.z, o.h0 + (o.h1 - o.h0) * j / NP]); }
    pts.push([s1.x + s1.tx / l1 * ext, s1.z + s1.tz / l1 * ext, o.h1]);
    var reg = this.phys.addPath(pts, W - 0.4, o.tag || "curveStair");
    this.railJobs.push(function () {
      [-1, 1].forEach(function (sd) {
        var rp = []; for (var j = 0; j <= NP; j++) { var r = at(j / NP), tl2 = Math.hypot(r.tx, r.tz) || 1, nx = -r.tz / tl2, nz = r.tx / tl2, off = sd * (W / 2 + 0.05); rp.push([r.x + nx * off, r.z + nz * off, o.h0 + (o.h1 - o.h0) * j / NP]); }
        self.realRail(rp, reg, 0, 0, true);
      });
    });
    return reg;
  };

  /** 舊的卡通樹、卡通灌木全部換成寫實版（11-30 使用者要求）：c.tree / c.bush 在寫實模式（c.realMode）改走 realTree／realCypress／realBush。
   *  金葉盆景（kind "gold"）保留原樣。散布的樹用精簡版（small：分枝少一層、葉量 0.4、不落花）；灌木先收集起來，最後合成一個 InstancedMesh（省 draw call）。 */
  var cartoonTree = P.tree, cartoonBush = P.bush;
  P.tree = function (x, y, z, s, kind, solid, lite) {
    if (!this.realMode || kind === "gold") return cartoonTree.apply(this, arguments);
    s = s || 1; kind = kind || "round";
    this._rtN = (this._rtN || 0) + 1;
    if (kind === "cypress") { this.realCypress(x, y, z, 5.2 * s, 0.7 * s, 500 + this._rtN); return; }
    this.realTree({ x: x, y: y, z: z, kind: kind === "pink" ? "cherry" : "zelkova", seed: 3000 + this._rtN * 13, scale: 0.52 * s, lite: true, small: true });
    if (kind === "pink") (this.pinkTrees || (this.pinkTrees = [])).push([x, y + 2.3 * s, z, s]);
  };
  P.bush = function (x, y, z, s) {
    if (!this.realMode) return cartoonBush.apply(this, arguments);
    var self = this;
    if (!this._rbQ) { this._rbQ = []; (this.lateJobs || (this.lateJobs = [])).push(function () { var Q = self.realQ(), byY = {}; self._rbQ.forEach(function (b) { var k = Math.round(b[3] * 2); (byY[k] = byY[k] || []).push(b); });
      Object.keys(byY).forEach(function (k) { var L = byY[k], n = Math.min(60000, Math.round(L.reduce(function (a, b) { return a + b[2] * b[2]; }, 0) * (self.phone || self.low ? 380 : 520) * Q)); if (n > 0) self.realBush(L.map(function (b) { return [b[0], b[1], b[2]]; }), L[0][3], n, rng(900 + (+k)), 2.0); });
      self._rbQ = []; }); }
    this._rbQ.push([x, z, 0.85 * s, y]);
  };
})(window);
