/* ============================================================================
 * worldMap.js — 3D 學院的地圖（2026-12-27）
 *   小地圖（#wMap）：身邊約 75 公尺的空照圖，北方朝上；遠處的區域、標記、隊友用邊緣圓點表示方向
 *   大地圖：點小地圖或按 M 打開，✕／Esc／M 收起；拖曳、兩指（滾輪）縮放、回到自己；右側是探索進度
 *   走過＝全彩；沒走過＝藍灰色仍看得出地形，地名用虛線框；圖騰還沒走近前顯示「？」
 *   探索紀錄：80×80 格（每格 12 公尺）的位元圖，存在玩家存檔 p.wmap（主畫面 __mfMap，跟著帳號同步）；單獨開啟時存 localStorage
 *   底圖與走得到的範圍：world/map/（tools/map/ 重拍、產生）。圖載入失敗時沿用 world.js 原本的簡圖
 *   載入順序：world/map/academy-map.js、fieldHUD.js 之後
 * ========================================================================== */
(function (w) {
  "use strict";
  var d = w.document, M = w.MFMapData, mini = d.getElementById("wMap"), html = d.documentElement;
  if (!M || !mini) return;
  var LS = "mf-wmap", SEE = 26, VIEW = 150, DONE = 85, ARRIVE = 18;
  // 區域：名稱、說明、中心 x、z、半徑（公尺）、顏色
  var AREAS = [
    ["入口觀景台", "出生點，雲端步道的起點", 0, 170, 40, "#e8d7a2"], ["中央廣場", "能量核心廣場，中間是旋轉地球", 0, 0, 66, "#8fd3ff"],
    ["智慧殿堂", "整合心智、精神、策略與團隊智慧", 0, -128, 92, "#ffe39a"], ["智慧村", "認知覺醒・水學院", -180, 2, 84, "#62b6ff"],
    ["養生村", "覺察之門・地學院", -178, -130, 70, "#8fe07a"], ["共創村", "智慧棋局・風學院", 150, 20, 64, "#c99bff"],
    ["導師村", "心智突破・火學院", 175, -100, 72, "#ff9a5c"], ["圓滿村", "生命價值・光學院", 120, 130, 64, "#ffb7d6"],
    ["後山梯田", "養生村後山的藥草梯田，從養生村西北邊的橋過去", -370, -268, 125, "#c9e08a"], ["世界樹", "晁海十階成長路徑；從導師村搭光梯上來，樹裡共有八層", 202, -300, 135, "#7ee0a0"]
  ].map(function (a) { return { name: a[0], sub: a[1], x: a[2], z: a[3], r: a[4], c: a[5], total: 0, seen: 0 }; });
  var LOGO = { "智慧村": "../src/ui/mind-logo.svg" };                          // 村莊標誌（白色去背）：大地圖名牌上方的小圓章；到過該區才出現
  Object.keys(LOGO).forEach(function (k) { var i = new Image(); i.src = LOGO[k]; LOGO[k] = i; });
  function el(tag, cls, h) { var e = d.createElement(tag); if (cls) e.className = cls; if (h) e.innerHTML = h; return e; }
  function W() { return w.__world; }
  function P() { return W().player.controller; }
  function areaIn(x, z, k) { var b = null, bd = k || 1; AREAS.forEach(function (a) { var q = Math.hypot(x - a.x, z - a.z) / a.r; if (q <= bd) { bd = q; b = a; } }); return b; }

  /* ---------- 探索紀錄 ---------- */
  var G = M.grid, N = G * G, walk = unpack(M.walk), seen = new Uint8Array(N), of = [], pin = -1, metSet = {}, dirty = false, savedAt = 0;
  function unpack(s) { var o = new Uint8Array(N); try { var b = w.atob(s); for (var i = 0; i < N; i++) o[i] = (b.charCodeAt(i >> 3) >> (7 - (i & 7))) & 1; } catch (e) {} return o; }
  function pack(a) { var s = "", i, v = 0; for (i = 0; i < N; i++) { v = v << 1 | a[i]; if ((i & 7) === 7) { s += String.fromCharCode(v); v = 0; } } return w.btoa(s); }
  function store() { try { return w.parent !== w && w.parent.__mfMap || null; } catch (e) { return null; } }
  (function load() {
    var o = null; try { var s = store(); o = s ? s.get() : JSON.parse(w.localStorage.getItem(LS) || "null"); } catch (e) {}
    if (o && o.m) seen = unpack(o.m); if (o && o.pin >= 0 && o.pin < AREAS.length) pin = o.pin | 0; if (o) AREAS.forEach(function (a, i) { if ((o.t | 0) >> i & 1) metSet[a.name] = 1; });   // t：到過的區域（位元）
    for (var i = 0; i < N; i++) { var a = walk[i] ? areaIn(M.x0 + (i % G + 0.5) * M.cell, M.z0 + (Math.floor(i / G) + 0.5) * M.cell) : null; of[i] = a; if (a) { a.total++; if (seen[i]) a.seen++; } }
  })();
  function save() {
    if (!dirty) return; dirty = false; savedAt = Date.now(); var o = { v: 1, m: pack(seen), pin: pin, t: AREAS.reduce(function (t, a, i) { return t | (metSet[a.name] ? 1 << i : 0); }, 0) };
    try { var s = store(); if (s) s.set(o); else w.localStorage.setItem(LS, JSON.stringify(o)); } catch (e) {}
  }
  w.addEventListener("pagehide", save); d.addEventListener("visibilitychange", function () { if (d.hidden) save(); });
  function pct(a) { return a.total ? Math.min(100, Math.round(a.seen / a.total * 100 / DONE * 100)) : 0; }   // 走到 85% 就算走完（角落不必踩滿）
  function known(x, z) { var i = Math.floor((x - M.x0) / M.cell), j = Math.floor((z - M.z0) / M.cell); return i >= 0 && j >= 0 && i < G && j < G && !!seen[j * G + i]; }

  // 遮罩：每格一個點，放大時自然變成柔邊
  var mask = d.createElement("canvas"); mask.width = mask.height = G; var mg = mask.getContext("2d"), mi = mg.createImageData(G, G);
  function drawMask() { for (var i = 0; i < N; i++) mi.data[i * 4 + 3] = seen[i] ? 255 : 0; mg.putImageData(mi, 0, 0); }
  drawMask();
  var lastC = -1;
  function reveal() {
    var p = P().pos, i0 = Math.floor((p.x - M.x0) / M.cell), j0 = Math.floor((p.z - M.z0) / M.cell), k = j0 * G + i0, n = 0, R = Math.ceil(SEE / M.cell); if (k === lastC) return; lastC = k;
    for (var j = j0 - R; j <= j0 + R; j++) for (var i = i0 - R; i <= i0 + R; i++) {
      if (i < 0 || j < 0 || i >= G || j >= G) continue; var q = j * G + i; if (seen[q]) continue;
      if (Math.hypot(M.x0 + (i + 0.5) * M.cell - p.x, M.z0 + (j + 0.5) * M.cell - p.z) > SEE) continue;
      seen[q] = 1; n++; var a = of[q]; if (a) { var b = pct(a); a.seen++; if (b < 100 && pct(a) === 100) say("「" + a.name + "」走完了！"); }
    }
    if (n) { dirty = true; drawMask(); }
    var here = areaIn(p.x, p.z); if (here && !areaMet(here)) met(here);
  }
  function areaMet(a) { return !!metSet[a.name]; }
  function met(a) { metSet[a.name] = 1; dirty = true; if (a !== AREAS[0]) say("發現新區域：" + a.name + "（" + AREAS.filter(areaMet).length + "／" + AREAS.length + "）"); }
  function say(t) { var e = d.getElementById("wToast"); if (!e) return; e.textContent = t; e.classList.add("on"); w.clearTimeout(say.t); say.t = w.setTimeout(function () { e.classList.remove("on"); }, 2400); }

  /* ---------- 底圖 ---------- */
  var phone = Math.min(w.screen.width, w.screen.height) < 600, sfx = (phone ? "-s" : "") + ".webp?v=" + M.ver, col = new Image(), dim = new Image(), ok = 0;
  col.onload = dim.onload = function () { if (++ok === 2) takeMini(); };
  col.src = M.base + "color" + sfx; dim.src = M.base + "dim" + sfx;
  var tmp = d.createElement("canvas"), tg = tmp.getContext("2d");
  /** 把 (x, z) 為中心、每公尺 s 像素的範圍畫到 g（大小 w×h 像素） */
  function paint(g, cw, ch, cx, cz, s) {
    var x1 = Math.max(M.x0, cx - cw / 2 / s), z1 = Math.max(M.z0, cz - ch / 2 / s), x2 = Math.min(M.x0 + M.size, cx + cw / 2 / s), z2 = Math.min(M.z0 + M.size, cz + ch / 2 / s); if (x2 <= x1 || z2 <= z1) return;
    var dx = cw / 2 + (x1 - cx) * s, dy = ch / 2 + (z1 - cz) * s, dw = (x2 - x1) * s, dh = (z2 - z1) * s;
    function part(gg, im, S) { var k = S / M.size; gg.drawImage(im, (x1 - M.x0) * k, (z1 - M.z0) * k, (x2 - x1) * k, (z2 - z1) * k, dx, dy, dw, dh); }
    g.imageSmoothingQuality = "high"; part(g, dim, dim.naturalWidth);
    if (tmp.width !== cw || tmp.height !== ch) { tmp.width = cw; tmp.height = ch; } else { tg.globalCompositeOperation = "source-over"; tg.clearRect(0, 0, cw, ch); }
    tg.globalCompositeOperation = "source-over"; tg.imageSmoothingEnabled = true; tg.imageSmoothingQuality = "high"; part(tg, mask, G);
    tg.globalCompositeOperation = "source-in"; part(tg, col, col.naturalWidth); g.drawImage(tmp, 0, 0);
  }
  function arrow(g, x, y, a) {
    g.save(); g.translate(x, y); g.fillStyle = "rgba(47,127,224,.28)"; g.beginPath(); g.arc(0, 0, a * 1.7, 0, 7); g.fill(); g.rotate(Math.PI - P().yaw); g.fillStyle = "#2f7fe0"; g.strokeStyle = "#fff"; g.lineWidth = a * 0.18; g.lineJoin = "round";
    g.beginPath(); g.moveTo(0, -a); g.lineTo(a * 0.75, a * 0.75); g.lineTo(0, a * 0.35); g.lineTo(-a * 0.75, a * 0.75); g.closePath(); g.fill(); g.stroke(); g.restore();
  }
  function dot(g, x, y, r, c, st) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = c; g.fill(); g.lineWidth = Math.max(1, r * 0.28); g.strokeStyle = st || "#10203c"; g.stroke(); }
  function mates() { return w.__mfParty ? w.__mfParty.remotes().filter(function (r) { return r.party; }) : []; }
  function beacons() { return (w.MFChar && w.MFChar.WindBeacon && w.MFChar.WindBeacon.live) || []; }
  function totems() { var T = W().totems; return T && T.list || []; }
  var DPR = Math.min(w.devicePixelRatio || 1, 2);

  /* ---------- 小地圖 ---------- */
  function takeMini() { mini.__mf = 1; mini.onclick = function () { open(true); }; mini.title = "打開地圖（M）"; }
  function drawMini() {
    var r = mini.clientWidth, S = Math.round(r * DPR); if (!S) return; if (mini.width !== S || mini.height !== S) { mini.width = S; mini.height = S; }
    var g = mini.getContext("2d"), p = P().pos, s = S / VIEW, u = S / 88, c = S / 2; g.clearRect(0, 0, S, S); paint(g, S, S, p.x, p.z, s);
    function edge(x, z, rad, color, st) { var dx = (x - p.x) * s, dy = (z - p.z) * s, L = Math.hypot(dx, dy), R = c - 6 * u; if (L > R) { dx *= R / L; dy *= R / L; } dot(g, c + dx, c + dy, rad * u, color, st); }
    beacons().forEach(function (b) { edge(b.x, b.z, 3.4, "#19c79c", "#fff"); });
    var near = AREAS.map(function (a) { return { a: a, q: Math.hypot(a.x - p.x, a.z - p.z) }; }).filter(function (o) { return o.q > VIEW * 0.42 && o.q < 260; }).sort(function (a, b) { return a.q - b.q; }).slice(0, 4);
    near.forEach(function (o) { edge(o.a.x, o.a.z, 3.4, areaMet(o.a) ? o.a.c : "#b7c4da"); });
    mates().forEach(function (m) { edge(m.position.x, m.position.z, 4, m.elementColor || "#62b6ff", "#fff"); });
    if (pin >= 0) { var a = AREAS[pin]; g.setLineDash([5 * u, 4 * u]); g.lineWidth = 1.8 * u; g.strokeStyle = "#ffd97a"; g.beginPath(); g.moveTo(c, c); g.lineTo(c + (a.x - p.x) * s, c + (a.z - p.z) * s); g.stroke(); g.setLineDash([]); edge(a.x, a.z, 4.6, "#ffd97a", "#3a2600"); }
    g.font = "800 " + 10 * u + "px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.lineWidth = 3 * u; g.strokeStyle = "rgba(10,18,40,.85)"; g.lineJoin = "round"; g.strokeText("北", c, 8.5 * u); g.fillStyle = "#ffe7a6"; g.fillText("北", c, 8.5 * u);
    arrow(g, c, c, 8 * u);
  }

  /* ---------- 大地圖 ---------- */
  var big = null, cv, ls, cd, S = 1, cx = 0, cz = 0, sel = -1, on = false, was = true, U = 1;
  var I = { me: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/></svg>' };
  function build() {
    big = el("div", "mfw"); big.setAttribute("data-mfc-pass", ""); big.setAttribute("role", "dialog"); big.setAttribute("aria-label", "地圖");
    big.innerHTML = '<canvas></canvas><div class="mfw-t">身心智慧學院</div><div class="mfw-ls" data-mfc-scroll><div class="mfw-pg"><span>探索進度</span><b></b></div><div class="mfw-bar"><i></i></div><div class="mfw-ar"></div></div>' +
      '<button type="button" class="mfw-b in" aria-label="放大">＋</button><button type="button" class="mfw-b out" aria-label="縮小">－</button><button type="button" class="mfw-b me" aria-label="回到我的位置">' + I.me + '</button>' +
      '<button type="button" class="mfw-b x" aria-label="收起地圖">✕</button><div class="mfw-cd" hidden></div>';
    d.body.appendChild(big); cv = big.querySelector("canvas"); ls = big.querySelector(".mfw-ar"); cd = big.querySelector(".mfw-cd");
    var q = function (c) { return big.querySelector(c); };
    q(".x").onclick = function () { open(false); }; q(".in").onclick = function () { zoom(1.4, mid(), cv.clientHeight / 2); }; q(".out").onclick = function () { zoom(1 / 1.4, mid(), cv.clientHeight / 2); };
    q(".me").onclick = function () { S = Math.max(S, 1.1 * U); var p = P().pos; cx = p.x + (cv.clientWidth / 2 - mid()) / S; cz = p.z; draw(); };
    ls.onclick = function (e) { var b = e.target.closest("button"); if (b) pick(+b.dataset.i); };
    var pt = {}, mv = 0, pd = 0;
    function at(e) { var r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    cv.onpointerdown = function (e) { try { cv.setPointerCapture(e.pointerId); } catch (x) {} if (!Object.keys(pt).length) mv = 0; else mv = 99; pt[e.pointerId] = at(e); pd = 0; };
    cv.onpointermove = function (e) {
      var o = pt[e.pointerId]; if (!o) return; var n = at(e), k = Object.keys(pt); mv += Math.abs(n[0] - o[0]) + Math.abs(n[1] - o[1]); pt[e.pointerId] = n;
      if (k.length === 1) { if (mv < 6) return; cx -= (n[0] - o[0]) / S; cz -= (n[1] - o[1]) / S; clamp(); draw(); }
      else { var a = pt[k[0]], b = pt[k[1]], L = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pd) zoom(L / pd, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pd = L; }
    };
    cv.onpointercancel = function (e) { delete pt[e.pointerId]; pd = 0; };
    cv.onpointerup = function (e) {
      if (!pt[e.pointerId]) return; var n = pt[e.pointerId]; delete pt[e.pointerId]; pd = 0; if (mv >= 6) return;
      var h = -1, bd = 34 * U; AREAS.forEach(function (a, i) { var L = Math.hypot(X(a.x) - n[0], Y(a.z) - n[1]); if (L < bd) { bd = L; h = i; } });
      if (h >= 0) pick(h); else { sel = -1; cd.hidden = true; list(); draw(); }
    };
    cv.addEventListener("wheel", function (e) { e.preventDefault(); var n = at(e); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, n[0], n[1]); }, { passive: false });
    w.addEventListener("resize", function () { if (on) { fit(); draw(); } });
  }
  function X(x) { return cv.clientWidth / 2 + (x - cx) * S; }
  function Y(z) { return cv.clientHeight / 2 + (z - cz) * S; }
  function side() { return cv.clientWidth - big.querySelector(".mfw-ls").offsetLeft + 12; }
  function mid() { return (cv.clientWidth - side() + 40 * U) / 2; }           // 右側清單以外的中央
  function clamp() { cx = Math.max(M.x0, Math.min(M.x0 + M.size, cx)); cz = Math.max(M.z0, Math.min(M.z0 + M.size, cz)); }
  function fitS() { return Math.min((cv.clientWidth - side() - 80 * U) / 790, (cv.clientHeight - 24) / 640); }
  function fit() { U = parseFloat(w.getComputedStyle(html).getPropertyValue("--fu")) || 1; S = fitS(); cx = -62 + (cv.clientWidth / 2 - mid()) / S; cz = -117; }
  function zoom(k, x, y) { var n = Math.max(fitS() * 0.8, Math.min(4 * U, S * k)), wx = cx + (x - cv.clientWidth / 2) / S, wz = cz + (y - cv.clientHeight / 2) / S; S = n; cx = wx - (x - cv.clientWidth / 2) / S; cz = wz - (y - cv.clientHeight / 2) / S; clamp(); draw(); }
  function font(g, f) { g.font = "700 " + f + 'px "Noto Sans TC", "PingFang TC", system-ui, sans-serif'; }
  function draw() {
    if (!on) return; var cw = Math.round(cv.clientWidth * DPR), ch = Math.round(cv.clientHeight * DPR); if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    var g = cv.getContext("2d"), p = P().pos; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cw, ch); if (ok === 2) paint(g, cw, ch, cx, cz, S * DPR); g.setTransform(DPR, 0, 0, DPR, 0, 0); g.textAlign = "center"; g.textBaseline = "middle";
    if (pin >= 0) { var a = AREAS[pin]; g.setLineDash([7, 6]); g.lineWidth = 2.5; g.strokeStyle = "#ffd97a"; g.beginPath(); g.moveTo(X(p.x), Y(p.z)); g.lineTo(X(a.x), Y(a.z)); g.stroke(); g.setLineDash([]); }
    var tz = Math.min(1, S / 0.9);
    totems().forEach(function (t) {                                            // 圖騰：走近才知道是什麼；解鎖後亮起
      var x = X(t.x), y = Y(t.z), r = (6 + 3 * tz) * U, k = t.on || known(t.x, t.z); if (S < 0.75 * U) return;
      dot(g, x, y, r, t.on ? "#ffd97a" : k ? "#e8eefc" : "rgba(40,58,92,.92)", t.on ? "#fff" : "rgba(255,255,255,.6)"); font(g, r * 1.15); g.fillStyle = k ? "#1b2b4d" : "#d5deef"; g.fillText(k ? "騰" : "？", x, y + 0.5);
      if (k && S > 1.5 * U) { font(g, 10.5 * U); g.lineWidth = 3; g.strokeStyle = "rgba(10,18,40,.85)"; g.strokeText(t.on ? "圖騰（已解鎖）" : "圖騰", x, y + r + 9 * U); g.fillStyle = "#fff"; g.fillText(t.on ? "圖騰（已解鎖）" : "圖騰", x, y + r + 9 * U); }
    });
    AREAS.forEach(function (a, i) {
      var x = X(a.x), y = Y(a.z), k = areaMet(a), hot = i === sel || i === pin, f = (hot ? 13.5 : 12) * U; font(g, f); var tw = g.measureText(a.name).width + 14 * U, th = f + 9 * U, r = th / 2;
      g.beginPath(); g.moveTo(x - tw / 2 + r, y - r); g.arcTo(x + tw / 2, y - r, x + tw / 2, y + r, r); g.arcTo(x + tw / 2, y + r, x - tw / 2, y + r, r); g.arcTo(x - tw / 2, y + r, x - tw / 2, y - r, r); g.arcTo(x - tw / 2, y - r, x + tw / 2, y - r, r); g.closePath();
      g.fillStyle = k ? "rgba(12,20,48,.88)" : "rgba(40,58,92,.82)"; g.fill(); g.lineWidth = hot ? 2.5 : 1.5; g.strokeStyle = hot ? "#ffd97a" : k ? a.c : "rgba(255,255,255,.45)"; if (!k) g.setLineDash([4, 3]); g.stroke(); g.setLineDash([]); g.fillStyle = k ? "#fff" : "#d3dcec"; g.fillText(a.name, x, y + 0.5);
      var lg = LOGO[a.name]; if (lg && lg.naturalWidth && k) { var q = 13 * U, ly = y - r - q - 3 * U; dot(g, x, ly, q, "#1a7fb5", "#fff"); g.drawImage(lg, x - q * 0.92, ly - q * 0.92, q * 1.84, q * 1.84); }
    });
    beacons().forEach(function (b) { dot(g, X(b.x), Y(b.z), 6 * U, "#19c79c", "#fff"); });
    mates().forEach(function (m) { var x = X(m.position.x), y = Y(m.position.z); dot(g, x, y, 9 * U, m.elementColor || "#62b6ff", "#fff"); font(g, 10 * U); g.fillStyle = "#10203c"; g.fillText(Array.from(m.name || "?")[0], x, y + 0.5); });
    arrow(g, X(p.x), Y(p.z), 11 * U);
  }
  function list() {
    var n = AREAS.filter(areaMet).length, all = 0; ls.innerHTML = AREAS.map(function (a, i) {
      var k = areaMet(a), q = pct(a); all += k ? q : 0;
      return '<button type="button" data-i="' + i + '" class="' + (k ? "" : "no ") + (i === sel ? "sel" : "") + '"><i' + (k ? ' style="background:' + a.c + '"' : "") + "></i>" + a.name + (i === pin ? " 📍" : "") + "<small>" + (!k ? "未探索" : q >= 100 ? "已走完" : q + "%") + "</small></button>";
    }).join("");
    big.querySelector(".mfw-pg b").textContent = n + "／" + AREAS.length + " 區"; big.querySelector(".mfw-bar i").style.width = all / AREAS.length + "%";
  }
  function pick(i) {
    sel = i; var a = AREAS[i], p = P().pos, L = Math.round(Math.hypot(a.x - p.x, a.z - p.z)), inIt = areaIn(p.x, p.z) === a; cd.hidden = false;
    cd.innerHTML = "<div><b>" + a.name + "</b><span>" + (inIt ? "你在這裡" : (areaMet(a) ? "" : "還沒走過・") + "距離 " + L + " 公尺") + "</span><p>" + a.sub + "</p></div>" + (inIt && pin !== i ? "" : '<button type="button">' + (pin === i ? "取消標記" : "標記目的地") + "</button>");
    var b = cd.querySelector("button"); if (b) b.onclick = function () { pin = pin === i ? -1 : i; dirty = true; pick(i); }; list(); draw();
  }
  function open(v) {
    if (v === on || (v && (!W() || !W().ready || W().intro || ok < 2 || html.classList.contains("mfs-port")))) return;
    if (!big) build(); on = v; var inp = W().input;
    if (v) {
      was = inp.enabled !== false; if (inp.joystick && inp.joystick.value.active) inp.joystick._end(true); inp.enabled = false; html.classList.add("mfw-open");   // 地圖開著時不操作角色
      sel = -1; cd.hidden = true; fit(); list(); draw(); void big.offsetWidth; big.classList.add("on");
    } else { inp.enabled = was; big.classList.remove("on"); html.classList.remove("mfw-open"); save(); }
  }
  w.addEventListener("keydown", function (e) {
    var a = d.activeElement; if ((a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === "KeyM") { if (!on && W() && W().input.enabled === false) return; e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) open(!on); return; }   // 背包、技能設定開著時不開地圖
    if (e.code === "Escape" && on) { e.preventDefault(); e.stopImmediatePropagation(); open(false); }
  }, true);
  w.addEventListener("keyup", function (e) { if (e.code === "KeyM") e.stopImmediatePropagation(); }, true);
  (function fixKey(n) { var K = w.MFChar && w.MFChar.KeyLayout; if (K && K.fixed) { K.fixed.KeyM = "地圖"; if (K.icons) K.icons.KeyM = "🗺️"; return; } if (n < 150) w.setTimeout(function () { fixKey(n + 1); }, 200); })(0);   // 技能鍵盤設定：M 標成固定操作

  /* ---------- 更新 ---------- */
  w.setInterval(function () {
    if (!W() || !W().ready || ok < 2 || W().intro) return; reveal();
    if (pin >= 0) { var a = AREAS[pin], p = P().pos; if (Math.hypot(a.x - p.x, a.z - p.z) < Math.max(ARRIVE, a.r * 0.6)) { pin = -1; dirty = true; say("到達「" + a.name + "」"); if (on) list(); } }
    if (on) draw(); else if (mini.offsetParent !== null) drawMini();
    if (dirty && Date.now() - savedAt > 20000) save();
  }, 100);

  w.MFWorldMap = { areas: AREAS, areaAt: function (x, z) { var a = areaIn(x, z, 1.15); return a && a.name; }, open: open, isOpen: function () { return on; }, pct: pct, met: areaMet, save: save, _seen: function () { return seen; }, pick: function (i) { pick(i); } };
})(window);
