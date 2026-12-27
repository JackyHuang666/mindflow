/* ============================================================================
 * world-debug.js — 3D 學院「除錯資訊」（GM 分頁，2026-12-27）
 *   選單 → GM → 除錯資訊：第一次點才載入這支檔案，一般玩家不會下載。放在上方中間，搖桿與技能鈕都能照常用，可以邊走邊看。
 *   按「複製」把目前數值（含版本、瀏覽器）複製起來回報問題。更細的效能報告仍是網址加 ?perf=1（world-perf.js）。
 *   統計繪製次數時會包住 renderer.render；關閉面板就還原。繪製次數不含陰影（three r128 在陰影之後才歸零）。
 * ========================================================================== */
(function (w) {
  "use strict";
  if (w.__wdebug) return;
  var d = w.document, W = w.__world, R = W.renderer, info = R.info, box = null, qBox = null, lastQ = "", qT = 0, timer = 0, raf = 0, orig = null, rows = [];
  var t0 = 0, sum = 0, calls = 0, tris = 0, drawn = 0, gapMax = 0, lastT = 0, S = { fps: 0, ms: 0, worst: 0, calls: 0, tris: 0 };

  function css() {
    var s = d.createElement("style");
    s.textContent = ".wdbg{position:fixed;z-index:28;box-sizing:border-box;padding:calc(5px*var(--fu,1)) calc(8px*var(--fu,1));border-radius:calc(10px*var(--fu,1));background:rgba(10,18,40,.7);border:1px solid rgba(255,255,255,.2);color:#eaf1ff;font:500 calc(11px*var(--fu,1))/1.4 'Noto Sans TC',system-ui,sans-serif;pointer-events:none}" +
      ".wdbg[hidden]{display:none}.wdbg-hd{display:flex;align-items:center;gap:calc(4px*var(--fu,1));margin-bottom:2px}.wdbg-hd b{color:#ffe7a6;flex:1;white-space:nowrap}" +
      ".wdbg-hd button{position:relative;pointer-events:auto;min-width:calc(30px*var(--fu,1));height:calc(24px*var(--fu,1));padding:0 calc(6px*var(--fu,1));border-radius:7px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.12);color:inherit;font:inherit;cursor:pointer;white-space:nowrap}" +
      ".wdbg-hd button::before{content:'';position:absolute;inset:-7px 0}.wdbg-hd button[aria-pressed=true]{background:rgba(255,224,138,.3);color:#ffe7a6}" +
      ".wdbg-b{display:grid;grid-template-columns:minmax(0,1fr);column-gap:12px;font-variant-numeric:tabular-nums}.wdbg.two .wdbg-b{grid-template-columns:repeat(2,minmax(0,1fr))}" +
      ".wdbg-q{display:flex;gap:6px;margin-top:3px;padding-top:3px;border-top:1px solid rgba(255,255,255,.18)}.wdbg-q i{flex:none;font-style:normal;color:#ffe7a6}.wdbg-q p{margin:0;display:flex;flex-wrap:wrap;column-gap:10px;min-width:0}.wdbg-q u{text-decoration:none;white-space:nowrap;color:#9ff0b8}.wdbg-q u b{font-weight:700}.wdbg-q s{text-decoration:none;color:#c9d6f2;width:100%}.wdbg.sm .wdbg-q s{display:none}.wdbg-q small{margin-left:3px;font-size:.9em;color:#a9bfe8}.wdbg-q .warn{color:#ffd36b}.wdbg-q .bad{color:#ff9a9a}.wdbg.sm .wdbg-q{display:block}.wdbg.sm .wdbg-q p{display:block}.wdbg.sm .wdbg-q u{display:block}html.mfc-touch body:has(.wdbg:not([hidden])) .wprompt{top:var(--wdbg-b)}.wdbg.sm{font-size:calc(10px*var(--fu,1))}.wdbg.sm .wdbg-hd b{font-size:0}.wdbg.sm button{min-width:0;padding:0 calc(5px*var(--fu,1))}.wdbg-b div{display:flex;gap:6px;min-width:0}.wdbg-b i{flex:none;font-style:normal;color:#a9bfe8}.wdbg-b span{min-width:0;overflow-wrap:anywhere}";
    d.head.appendChild(s);
  }
  function wan(v) { return v >= 1e4 ? (v / 1e4).toFixed(v >= 1e6 ? 0 : 1) + " 萬" : String(v); }
  function top() { try { return w.parent !== w && w.parent.document ? w.parent : w; } catch (e) { return w; } }
  function read() {
    var P = W.player, C = P.controller, p = C.pos, mt = W.input.mt, cv = R.domElement, T = top();
    var own = mt && mt.snapshot ? mt.snapshot().map(function (o) { return o.name; }).join("、") : "";
    return [
      ["幀率", S.fps + " FPS・最慢 " + S.worst + " ms"],
      ["繪製", S.calls + " 次・" + wan(S.tris) + "面"],
      ["資源", "幾何 " + info.memory.geometries + "・貼圖 " + info.memory.textures],
      ["畫質", W.quality + "・" + cv.width + "×" + cv.height + "（" + (+R.getPixelRatio().toFixed(2)) + " 倍）"],
      ["位置", p.x.toFixed(1) + ", " + p.y.toFixed(1) + ", " + p.z.toFixed(1)],
      ["角色", P.sm.state + (P.sm.sub ? "／" + P.sm.sub : "") + "・" + C.speed().toFixed(1) + " m/s・" + (C.grounded ? "地面" : "空中")],
      ["觸控", mt && mt.owners ? mt.owners.size + " 指" + (own ? "（" + own + "）" : "") + "・最多 " + mt.stats.maxSimultaneous + "・中斷 " + mt.stats.cancels : "—"],
      ["頁面", T.innerWidth + "×" + T.innerHeight + "／螢幕 " + w.screen.width + "×" + w.screen.height]
    ];
  }
  /* 這裡還可用：world-budget.js 的總量，扣掉玩家所在場地現有的東西；佈置模式用同一份 */
  function quota() {
    var q = w.MFWorld.siteBudget && w.MFWorld.siteBudget(), L = w.__layout; if (!q) return null;
    var c = function (v) { return v + " 次"; }, mb = function (v) { return Math.round(v) + " MB"; }, k = [["三角面", q.used, q.total, wan], ["繪製", q.calls, q.callsMax, c]];
    if (q.mem) k.push(["記憶體", q.mem.used, q.mem.max, mb]); if (L && L.count) k.push(["物件", L.count().n, L.count().max, function (v) { return v + " 個"; }]);
    var r = k.map(function (x) { var left = x[2] - x[1], p = Math.round(x[1] / x[2] * 100); return { name: x[0], left: left > 0 ? x[3](left).trim() : left < 0 ? "超過 " + x[3](-left).trim() : "已滿", used: x[3](x[1]).trim(), max: x[3](x[2]).trim(), pct: p, lv: p >= 100 ? "bad" : p >= 80 ? "warn" : "" }; });
    r.kinds = [["建築", "build"], ["草皮", "grass"], ["場佈", "deco"], ["角色", "char"]].map(function (x) { return x[0] + " " + Math.round(q.kinds[x[1]] / 1e4) + " 萬"; }).join("・"); return r;
  }
  function drawQuota() {
    var q = quota(), h = q ? q.map(function (x) { return '<u class="' + x.lv + '">' + x.name + " <b>" + x.left + "</b><small>已用 " + x.pct + "%</small></u>"; }).join("") + "<s>目前：" + q.kinds + "</s>" : "<u>場地資料載入中…</u>";
    if (h !== lastQ) { lastQ = h; qBox.innerHTML = h; place(); }
  }
  function extra() {   // 只放進「複製」的內容
    var pl = d.getElementById("wPlace"), mem = performance.memory, dv = W.input.device || {};
    return [["地點", pl && pl.textContent || "—"], ["平均", S.ms + " ms"], ["裝置", dv.kind || "—"]].concat((quota() || []).map(function (x) { return ["這裡的" + x.name, "還可用 " + x.left + "（已用 " + x.used + "／" + x.max + "，" + x.pct + "%）"]; }), mem ? [["記憶體", Math.round(mem.usedJSHeapSize / 1048576) + " MB"]] : []);
  }
  function place() {   // 橫式放在左上玩家卡與右上圖示之間；空間不夠（直式）就放到小地圖下面
    if (!box || box.hidden) return;
    var vw = w.innerWidth, l = 8, r = vw - 8, tp = 8, bottom = 0, st = box.style;
    [".mfp-me", ".mfp-more", ".mfp-mate:last-of-type", ".whud .wmenu-wrap", "#wFs", ".whud .mfb-btn", ".wmap:not(.big)", ".fh-place"].forEach(function (q, i) {
      var e = d.querySelector(q), b = e && e.getBoundingClientRect(); if (!b || !b.width) return; bottom = Math.max(bottom, b.bottom);
      if (i < 3) { l = Math.max(l, b.right + 8); if (!i) tp = Math.max(4, b.top); } else if (b.left > vw / 2) r = Math.min(r, b.left - 8);
    });
    if (vw < w.innerHeight || r - l < 170) { l = 8; r = vw - 8; tp = bottom + 8; }
    var fu = parseFloat(getComputedStyle(d.documentElement).getPropertyValue("--fu")) || 1, wd = Math.min(r - l, 470 * fu);
    st.left = Math.round(Math.min(Math.max(l, (vw - wd) / 2), r - wd)) + "px"; st.top = Math.round(tp) + "px"; st.width = Math.round(wd) + "px"; box.classList.toggle("two", wd >= 330 * fu); box.classList.toggle("sm", wd < 260 * fu); d.documentElement.style.setProperty("--wdbg-b", Math.round(tp + box.offsetHeight + 6) + "px");
  }
  function draw() {
    var a = read(); rows.forEach(function (e, i) { if (e.textContent !== a[i][1]) e.textContent = a[i][1]; });
  }
  function tick(t) {
    raf = w.requestAnimationFrame(tick); if (t0) { var k = t - t0; if (k < 1000) sum += k; } t0 = t;
  }
  function flush() {
    // 用實際有畫的格數算，30／60 FPS 上限時才會準
    if (drawn && sum) { S.fps = Math.round(drawn * 1000 / sum); S.ms = Math.round(sum / drawn); S.worst = Math.round(gapMax); S.calls = Math.round(calls / drawn); S.tris = Math.round(tris / drawn); }
    sum = calls = tris = drawn = gapMax = 0; draw(); if (++qT % 4 === 0) drawQuota();
  }
  function hook() {
    orig = R.render;
    R.render = function (s, c) {
      var out = orig.apply(R, arguments), t = performance.now();
      if (s === W.scene) { drawn++; if (lastT && t - lastT < 1000) gapMax = Math.max(gapMax, t - lastT); lastT = t; }   // 主場景每格只畫一次
      calls += info.render.calls; tris += info.render.triangles; return out;
    };
  }
  function cap(v) { W.fpsCap = v; box.querySelectorAll("[data-cap]").forEach(function (b) { b.setAttribute("aria-pressed", String(+b.dataset.cap === v)); }); }
  function copy(b) {
    var T = top(), mv = T.document.querySelector('meta[name="app-version"]'), v = mv ? mv.content : "", txt = "3D 學院 除錯資訊 " + new Date().toLocaleString("zh-TW") + (v ? "\n版本 " + v : "") + "\n" + read().concat(extra()).map(function (x) { return x[0] + "：" + x[1]; }).join("\n") + "\n" + w.navigator.userAgent;
    function say(s) { b.textContent = s; w.setTimeout(function () { b.textContent = "複製"; }, 1600); }
    function old() { var a = d.createElement("textarea"), ok = false; a.value = txt; a.style.cssText = "position:fixed;top:0;opacity:0"; d.body.appendChild(a); a.select(); try { ok = d.execCommand("copy"); } catch (e) {} a.remove(); say(ok ? "已複製" : "複製失敗"); }
    if (w.navigator.clipboard && w.navigator.clipboard.writeText) w.navigator.clipboard.writeText(txt).then(function () { say("已複製"); }, old); else old();
  }
  function build() {
    css(); box = d.createElement("div"); box.className = "wdbg"; box.hidden = true;
    box.innerHTML = '<div class="wdbg-hd"><b>除錯資訊</b>' + [[0, "自動"], [60, "60"], [30, "30"]].map(function (x) { return '<button type="button" data-mfc-pass data-cap="' + x[0] + '" aria-label="幀率上限 ' + x[1] + '">' + x[1] + "</button>"; }).join("") +
      '<button type="button" data-mfc-pass data-copy>複製</button><button type="button" data-mfc-pass data-x aria-label="關閉">✕</button></div><div class="wdbg-b">' + read().map(function (x) { return "<div><i>" + x[0] + "</i><span></span></div>"; }).join("") + '</div><div class="wdbg-q"><i>這裡還可用</i><p></p></div>';
    d.body.appendChild(box); qBox = box.querySelector(".wdbg-q p"); rows = [].slice.call(box.querySelectorAll(".wdbg-b span")); cap(W.fpsCap || 0);
    box.addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b) return; if (b.dataset.cap != null) cap(+b.dataset.cap); else if (b.dataset.copy != null) copy(b); else show(false); });
    w.addEventListener("resize", function () { w.setTimeout(place, 300); });
  }
  function show(on) {
    if (!box) build(); if (on === !box.hidden) return; box.hidden = !on;
    if (on) { hook(); t0 = lastT = 0; raf = w.requestAnimationFrame(tick); timer = w.setInterval(flush, 500); draw(); lastQ = ""; drawQuota(); }
    else { w.clearInterval(timer); w.cancelAnimationFrame(raf); if (orig) R.render = orig; orig = null; cap(0); }   // 關掉就回到平常的幀率
  }
  w.__wdebug = { show: show, toggle: function () { show(!box || box.hidden); }, read: read };
})(window);
