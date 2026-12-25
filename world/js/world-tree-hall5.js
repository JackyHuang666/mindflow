/*!
 * MFWorld Tree Hall 5F — 世界樹 5F「研發實驗室」，2026-12-25
 *   c.treeHall5({ x, z, y, rot })（公尺）：由 world-tree-isle.js 呼叫；共用室內工具 NS.hallRoom（world-hall-room.js）。
 *   從光梯（90°）往中央看：左 0°、右 180°、正後方 270°。
 *     236～291° 研發流程圖白板（world-board.js：rnd）｜338～364° 品牌主視覺牆，兩側曲木展示架｜223.5～231.5° DNA 光柱｜207～220° 兩塊發光標語
 *     18～60°、130～200°、306～323° 落地窗（鏤空看真實戶外）｜65～83°、97～122° 標本與文獻書牆
 *   天花：五層盤旋的同心圓曲木，一層比一層高，中央是天窗；每層都有燈環與垂藤。
 *   家具與實驗設備：world-tree-hall5-lab.js。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld; if (!NS || !NS.Ctx || !NS.hallRoom) return;
  NS.Ctx.prototype.treeHall5 = function (o) {
    var R = NS.hallRoom(this, o, { name: "TreeHall5", tag: "h5", seed: 517, ceil: 7.4, sub: "研發實驗室" }), THREE = R.THREE, V3 = THREE.Vector3, V2 = THREE.Vector2, D = R.D, K = R.K, W = R.W, CY = R.CY, low = R.low, put = R.put, T = R.T, at = R.at, cv = R.cv, r = R.r, gw = R.gw, i, j;

    // ── 1. 地坪：拋光灰白大理石（暖光）、金線鑲邊；牆與窗；樹柱 ──
    R.floor({ color: 0x7a6e60, glow: 0xffc48c, e: 0.27 });
    [[7.9, 0.035, "goldF", 0.021], [8.05, 0.2, "oakF", 0.02], [8.34, 0.035, "goldF", 0.021]].forEach(function (q) { R.inlay(0, 0, q[0], q[1], q[2], q[3]); });
    R.walls([[60, 83.4], [96.6, 130], [200, 306], [323, 378]]); R.windows([[18, 60, 2], [130, 200, 3], [306, 323, 1]]);
    R.trees([[15.8, 13.6, 0.82, 0.4], [62.2, 13.65, 0.72, 0.36], [126.2, 13.6, 0.8, 0.42], [203.2, 13.6, 0.8, 0.3], [304.2, 13.55, 0.78, 0.3], [325.6, 13.6, 0.78, 0.3]]);

    // ── 2. 天花：盤旋的同心圓曲木 ──
    var N = low ? 64 : 128, wave = function (b, amp, k, ph, ex, ez) { return function (dd) { var a = []; for (var n = 0; n < N; n++) { var t = n / N * 6.2832, q = b + (dd || 0) + amp * Math.sin(k * t + ph); a.push([ex + Math.sin(t) * q, ez + Math.cos(t) * q]); } return a; }; };
    var LV = [wave(10.5, 0.28, 3, 0.4, 0, 0), wave(8.5, 0.3, 2, 1.6, -0.25, 0.2), wave(6.5, 0.26, 3, 2.6, -0.45, 0.1), wave(4.5, 0.22, 2, 0.2, -0.45, -0.15), wave(2.6, 0.14, 3, 1.2, -0.3, -0.2)], ceilM = R.rep(R.wood(0.3, THREE.DoubleSide, 0xf6e2c4), 0.24, 0.24), sv = function (a) { return a.map(function (p) { return new V2(p[0], -p[1]); }); };
    R.band2("sdV", R.circ(14.4), R.circ(12.2), CY - 0.012);
    LV.forEach(function (f, n) { var y = CY + n * 0.27, inn = f(0), s = n ? new THREE.Shape(sv(LV[n - 1](0.42))) : R.hole(R.disk(14.9), 1.68); s.holes.push(new THREE.Path(sv(inn).reverse())); R.flat(new THREE.ShapeGeometry(s, 48), ceilM, y);
      R.band2("cream", inn.map(function (p) { return p; }), inn, y - 0.04, y + 0.29); R.band2("glV", f(0.02), f(1.35), y - 0.025); R.tube("led", f(0.05).filter(function (p, k) { return k % 2 === 0; }).map(function (p) { return new V3(p[0], y - 0.012, p[1]); }), 0.034, true); R.tube("led", f(-0.05).filter(function (p, k) { return k % 2 === 0; }).map(function (p) { return new V3(p[0], y + 0.17, p[1]); }), 0.04, true);
      // 盤旋的曲木條：上下起伏、互相交錯
      for (var s2 = 0; s2 < (low ? 2 : 4); s2++) { var pts = [], dd = 0.32 + s2 * 0.34; for (j = 0; j <= N; j += 2) { var p = f(dd + 0.16 * Math.sin(j / N * 6.2832 * 3 + s2 * 1.7 + n))[j % N]; pts.push(new V3(p[0], y - 0.05 - 0.05 * Math.cos(j / N * 6.2832 * 5 + s2 * 2.1), p[1])); } if (s2 === 0) gw.vine(pts, 0.085, { ridge: 0.8, prof: [[0, 1], [1, 1]], leaf: 110 - n * 12, light: 40, rs: low ? 5 : 7 }); else R.tube("oak", pts, 0.062 - s2 * 0.008); }
      for (j = 0; j < (low ? 7 : 22 - n * 3); j++) { var k0 = Math.floor(r() * N), h0 = f(r() * 0.4)[k0], l0 = 0.5 + r() * (1.5 - n * 0.12); if (!n && h0[0] > 9.2 && Math.abs(h0[1]) < 2.4) continue; gw.vine([new V3(h0[0], y, h0[1]), new V3(h0[0] + 0.05, y - l0 * 0.5, h0[1]), new V3(h0[0] - 0.04, y - l0, h0[1] + 0.05)], 0.013, { leaf: Math.round(l0 * 26), light: 2, end: 0.5 }); } });
    var sc = cv(256, 256), g = sc.getContext("2d"), gr = g.createRadialGradient(128, 128, 10, 128, 128, 140); gr.addColorStop(0, "#fff6df"); gr.addColorStop(0.6, "#d9ecf4"); gr.addColorStop(1, "#9cc8dc"); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); for (i = 0; i < 620; i++) { var ta = r() * 6.2832, rr = 128 * (1 - Math.pow(r(), 1.8) * 0.6); g.fillStyle = "hsla(" + (72 + r() * 36) + ",50%," + (22 + r() * 32) + "%,.85)"; g.beginPath(); g.ellipse(128 + Math.cos(ta) * rr, 128 + Math.sin(ta) * rr, 3 + r() * 6, 2 + r() * 3, r() * 3, 0, 6.2832); g.fill(); }
    var skM = R.bas({ map: R.tex(sc), side: THREE.DoubleSide }); this.todHooks.push(function (t) { skM.color.setScalar(1 - 0.72 * ((t && t.night) || 0)); }); put("sky", new THREE.CircleGeometry(3.2, 40), T(-0.3, CY + 1.42, -0.2, 0, Math.PI / 2)); R.blob("glR", T(0, 0, 0), 17, 17, 0.031);
    var dl = new THREE.CircleGeometry(0.08, 10); for (i = 0; i < 30; i++) { var da = i * 12 + 5; if (Math.abs(da - 90) < 11) continue; var dp = at(da, 12.7); put("led", dl, T(dp.x, CY - 0.02, dp.z, 0, Math.PI / 2)); }

    // ── 3. 品牌主視覺牆：圓角燈箱、金色樹徽、六個圖標；外圈大曲木框＋兩側展示架 ──
    var INK = "#2c2418", paper = function (g, a, h) { var b = g.createRadialGradient(a / 2, h * 0.45, a * 0.05, a / 2, h / 2, Math.max(a, h) * 0.64); b.addColorStop(0, "#fffaf0"); b.addColorStop(0.65, "#fbf0dc"); b.addColorStop(1, "#ffe2b0"); g.fillStyle = b; g.fillRect(0, 0, a, h); g.textAlign = "center"; g.lineCap = g.lineJoin = "round"; }, tx = function (g, t, x, y, sz, wt, mx) { g.font = wt + " " + sz + "px " + K.SANS; g.fillStyle = "rgba(120,80,30,.2)"; g.fillText(t, x + 2, y + 4, mx); g.fillStyle = INK; g.fillText(t, x, y, mx); };
    var B0 = 338.5, B1 = 363.5, BY = 1.62, BH = 4.45, bc = cv(low ? 768 : 1536, 1); bc.height = Math.round(bc.width * BH / R.wdOf(B0, B1)); (function () { var g = bc.getContext("2d"), S = bc.width / 1536, H = bc.height / S; g.scale(S, S); paper(g, 1536, H); tx(g, "晁海研發實驗室", 768, H * 0.49, 158, "900", 1300); tx(g, "CHAOHAI R&D LABORATORY", 768, H * 0.575, 68, "800", 1200); tx(g, "創新・驗證・優化・落地", 768, H * 0.665, 64, "700", 1100);
      ["探索", "假設", "設計", "驗證", "優化", "落地"].forEach(function (t, n) { var x = 208 + n * 224, y = H * 0.785, q = function (f) { g.beginPath(); f(); g.stroke(); }; g.strokeStyle = INK; g.fillStyle = INK; g.lineWidth = 4.5; q(function () { g.arc(x, y, 56, 0, 6.2832); });
        if (n === 0) q(function () { g.arc(x - 8, y - 8, 22, 0, 6.2832); g.moveTo(x + 9, y + 9); g.lineTo(x + 30, y + 30); }); else if (n === 1) q(function () { g.arc(x, y - 8, 20, 2.4, 7.0); g.lineTo(x + 9, y + 18); g.lineTo(x - 9, y + 18); g.closePath(); g.moveTo(x - 8, y + 27); g.lineTo(x + 8, y + 27); }); else if (n === 2) q(function () { g.rect(x - 28, y - 22, 44, 48); g.moveTo(x - 8, y + 8); g.lineTo(x + 28, y - 30); g.lineTo(x + 34, y - 24); g.lineTo(x - 2, y + 14); g.closePath(); }); else if (n === 3) q(function () { g.moveTo(x - 9, y - 32); g.lineTo(x - 9, y - 8); g.lineTo(x - 28, y + 28); g.lineTo(x + 28, y + 28); g.lineTo(x + 9, y - 8); g.lineTo(x + 9, y - 32); g.moveTo(x - 15, y - 32); g.lineTo(x + 15, y - 32); g.moveTo(x - 19, y + 10); g.lineTo(x + 19, y + 10); }); else if (n === 4) q(function () { g.arc(x, y, 24, 0.5, 3.0); g.moveTo(x + 21, y + 12); g.lineTo(x + 32, y + 4); g.moveTo(x + 21, y + 12); g.lineTo(x + 12, y + 2); g.moveTo(x - 24, y + 3); g.arc(x, y, 24, 3.6, 6.1); g.moveTo(x - 22, y - 11); g.lineTo(x - 32, y - 2); g.moveTo(x - 22, y - 11); g.lineTo(x - 12, y - 2); }); else q(function () { g.moveTo(x - 30, y + 28); g.lineTo(x + 30, y + 28); g.moveTo(x, y + 28); g.lineTo(x, y - 6); g.moveTo(x, y + 6); g.quadraticCurveTo(x - 28, y + 4, x - 26, y - 22); g.quadraticCurveTo(x - 2, y - 20, x, y + 6); g.moveTo(x, y - 4); g.quadraticCurveTo(x + 28, y - 8, x + 24, y - 34); g.quadraticCurveTo(x, y - 30, x, y - 4); });
        tx(g, t, x, H * 0.905, 44, "800", 200); tx(g, ["EXPLORE", "HYPOTHESIZE", "DESIGN", "VALIDATE", "OPTIMIZE", "IMPLEMENT"][n], x, H * 0.947, 25, "700", 210); }); })();
    R.panel(B0, B1, BY, BH, bc, 0.72, 0.74); R.logoDisc((B0 + B1) / 2, BY + BH * 0.79, 0.62, "#2e2a22", "#14110c");
    gw.sweep("oak", 328.6, 373.4, 0.05, 6.75, 1.9, 0.36, 0.72, W, true); gw.sweep("led", 330.4, 371.6, 0.9, 6.36, 1.55, 0.035, 0.6, W, true); R.ivyTop(331, 371, 6.68);

    // ── 4. 研發流程圖白板（GM 可編輯）、DNA 光柱、兩塊發光標語 ──
    var bh = R.board("rnd", 236, 291, 1.62, 0.5, "研發流程圖", "靠近看探索到落地的六個模組", "🧪", [258, 11.6, 1.6]); R.ivyTop(235, 292, 1.62 + (bh || 4.4) + 0.3);
    var sign = function (d0, d1, y0, h, rad, draw) { var e = cv(low ? 256 : 512, 1); e.height = Math.round(e.width * h / R.wdOf(d0, d1)); var g = e.getContext("2d"), S = e.width / 512; g.scale(S, S); paper(g, 512, e.height / S); g.strokeStyle = INK; g.lineWidth = 7; draw(g, e.height / S); R.panel(d0, d1, y0, h, e, rad, 0.86, 0.6); };
    sign(223.4, 231.4, 0.75, 5.75, 0.95, function (g, H) { var y0 = H * 0.13, y1 = H * 0.5, n = 60, k; [0, Math.PI].forEach(function (ph) { g.beginPath(); for (k = 0; k <= n; k++) g[k ? "lineTo" : "moveTo"](256 + Math.sin(k / n * 12.57 + ph) * 62, y0 + (y1 - y0) * k / n); g.stroke(); }); g.lineWidth = 4; for (k = 2; k < n; k += 3) { var a = Math.sin(k / n * 12.57) * 62, y = y0 + (y1 - y0) * k / n; if (Math.abs(a) < 12) continue; g.beginPath(); g.moveTo(256 - a, y); g.lineTo(256 + a, y); g.stroke(); } tx(g, "創新驅動", 256, H * 0.605, 76, "900", 400); tx(g, "未來", 256, H * 0.662, 76, "900", 400); tx(g, "INNOVATION", 256, H * 0.755, 46, "700", 380); tx(g, "DRIVES", 256, H * 0.798, 46, "700", 380); tx(g, "THE FUTURE", 256, H * 0.841, 46, "700", 380); });
    sign(207.2, 219.4, 3.72, 2.75, 0.55, function (g, H) { [50, 32, 13].forEach(function (q) { g.beginPath(); g.arc(250, H * 0.23, q, 0, 6.2832); g.stroke(); }); g.beginPath(); g.moveTo(250, H * 0.23); g.lineTo(318, H * 0.23 - 64); g.moveTo(300, H * 0.23 - 47); g.lineTo(303, H * 0.23 - 72); g.moveTo(300, H * 0.23 - 47); g.lineTo(326, H * 0.23 - 45); g.stroke(); tx(g, "精準驗證價值", 256, H * 0.565, 64, "900", 440); tx(g, "VALIDATE VALUE", 256, H * 0.71, 40, "700", 420); tx(g, "PRECISELY", 256, H * 0.82, 40, "700", 420); });
    sign(207.2, 219.4, 0.62, 2.55, 0.55, function (g, H) { var y = H * 0.4; g.beginPath(); g.moveTo(166, y); g.lineTo(224, y - 74); g.lineTo(252, y - 40); g.lineTo(268, y - 58); g.lineTo(330, y); g.closePath(); g.moveTo(224, y - 74); g.lineTo(224, y - 124); g.lineTo(264, y - 110); g.lineTo(224, y - 96); g.stroke(); tx(g, "從實驗到影響", 256, H * 0.6, 64, "900", 440); tx(g, "FROM EXPERIMENTS", 256, H * 0.75, 40, "700", 430); tx(g, "TO IMPACT", 256, H * 0.86, 40, "700", 430); });

    var extra = this.treeHall5Lab ? this.treeHall5Lab(R) : {}; extra.sky = skM;
    this.treeHall5G = { group: R.finish(extra) }; return this.treeHall5G.group;
  };
})(window);
