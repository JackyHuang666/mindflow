/*!
 * MFWorld Tree Hall 4F — 世界樹 4F「課程研發中心」，2026-12-25
 *   c.treeHall4({ x, z, y, rot })（公尺）：由 world-tree-isle.js 呼叫；共用 NS.hallKit（world-tree-hall.js）與 NS.hallGrove（world-hall-grove.js）。
 *   座標：以樹中心為原點，角度 φ 從 +Z 往 +X（光梯 90°）量；從光梯往中央看：左手邊 0°、右手邊 180°、正後方 270°。
 *     240～300° 十階成長路徑白板（world-board.js：path）｜333～371° 品牌主視覺牆｜62～83°、97～123°、211～233° 知識書牆
 *     19～57°、133～203°、308～326° 落地窗（鏤空看真實戶外；擋住視線的樹幹由 world-tree-isle.js 的 VIEW 處理）
 *   這一層的主角是中央長桌與後方白板，所以中央沒有巨樹：8 棵牆邊樹柱往天花展開，天花是樹冠狀曲木＋7 個橢圓天窗（使用者效果圖）。
 *   家具：world-tree-hall4-lab.js。人不在 4F 附近時整層不畫（_realLod）。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld; if (!NS || !NS.Ctx || !NS.hallKit || !NS.hallGrove) return;
  var P = NS.Ctx.prototype, K = NS.hallKit, rng = NS.util.rng, D = Math.PI / 180;
  var L = { wall: 14.45, floorR: 14.8, h: 8.75, lift: { r: 13.25, hole: 1.68 }, ceil: 7.4, board: [240, 300, 1.45], brand: [333, 371, 1.5], books: [[62, 83.4], [96.6, 123], [211, 233]], win: [[19, 57, 2], [133, 203, 3], [308, 326, 1]] };
  // 天窗 [x, z, 半徑沿 x, 半徑沿 z, 轉角]
  var OV = [[-0.4, 0, 2.3, 3.3, 0], [-8.0, 0, 1.9, 3.1, 0], [-5.0, 7.7, 1.8, 2.7, 0.62], [-5.0, -7.7, 1.8, 2.7, -0.62], [3.4, 8.2, 1.8, 2.7, -1.15], [3.4, -8.2, 1.8, 2.7, 1.15], [6.6, 0, 1.6, 2.4, 0]];

  P.treeHall4 = function (o) {
    var THREE = this.THREE, self = this, low = this.low || this.phone, V3 = THREE.Vector3, r = rng(411), W = L.wall, i, k;
    var G = new THREE.Group(); G.name = "TreeHall4"; G.position.set(o.x, o.y, o.z); G.rotation.y = o.rot; this.live.add(G);
    var cr = Math.cos(o.rot), sr = Math.sin(o.rot), wp = function (x, z) { return [o.x + x * cr + z * sr, o.z - x * sr + z * cr]; }, toW = function (deg, rr) { return wp(Math.sin(deg * D) * rr, Math.cos(deg * D) * rr); };
    var at = function (deg, rr, y) { return new V3(Math.sin(deg * D) * rr, y || 0, Math.cos(deg * D) * rr); };
    var add = function (m) { var q = m.material.userData.rep, uv = q && m.geometry.attributes.uv; if (uv) for (var n = 0; n < uv.count; n++) uv.setXY(n, uv.getX(n) * q[0], uv.getY(n) * q[1]); m.castShadow = false; m.receiveShadow = true; G.add(m); return m; };
    var std = function (q) { return new THREE.MeshStandardMaterial(q); }, bas = function (q) { q.toneMapped = false; return new THREE.MeshBasicMaterial(q); }, rep = function (m, u, v) { m.userData.rep = [u, v]; return m; };
    var cv = function (a, b) { var c = document.createElement("canvas"); c.width = a; c.height = b; return c; };
    var tex = function (c) { var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = self.aniso || 1; return t; }, flip = function (t) { t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1; return t; };
    var arc = function (rr, d0, d1, y0, h, mat) { var m = add(new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, h, Math.max(4, Math.round((d1 - d0) / 3)), 1, true, d0 * D, (d1 - d0) * D), mat)); m.position.y = y0 + h / 2; return m; };
    var flat = function (geo, mat, y) { var m = add(new THREE.Mesh(geo, mat)); m.rotation.x = -Math.PI / 2; m.position.y = y; return m; };
    var glow = function (map, col, op, side) { return bas({ color: col, map: map, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, side: side == null ? THREE.DoubleSide : side }); };
    var bk0 = NS.hallBark(this, low), bark = bk0.clone(); bark.color.setRGB(1.75, 1.6, 1.4); bark.emissiveIntensity = 0.62; bark.onBeforeCompile = bk0.onBeforeCompile;   // 效果圖的樹柱是淺色原木雕刻：比 1～3F 亮
    var gw = NS.hallGrove(this, { G: G, low: low, seed: 47, ceil: L.ceil, bark: bark }), put = gw.put, T = gw.T, mul = gw.mul;
    var tube = function (kind, pts, R, closed) { var cu = new THREE.CatmullRomCurve3(pts, !!closed); put(kind, new THREE.TubeGeometry(cu, Math.ceil(cu.getLength() / (low ? 0.5 : 0.25)), R, low ? 4 : 6, !!closed)); };

    // ── 材質：蜂蜜色原木、暖白燈帶、奶油白背板、金 ──
    var grain = function (base, h0, l0, l1, seed) { var t = K.canvasTex(THREE, low ? 256 : 512, function (g, n) { var q = rng(seed); g.fillStyle = base; g.fillRect(0, 0, n, n); for (var a = 0; a < 230; a++) { var y = q() * n, wv = 1 + Math.floor(q() * 3); g.strokeStyle = "hsla(" + (h0 + q() * 8) + ",52%," + (l0 + q() * l1) + "%," + (0.1 + q() * 0.26) + ")"; g.lineWidth = 0.6 + q() * 2.6; g.beginPath(); for (var x = 0; x <= n; x += n / 16) g.lineTo(x, y + Math.sin(x / n * 6.2832 * wv + a) * (2 + n / 160)); g.stroke(); } }, true); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
    var oakT = grain("#cda468", 33, 42, 32, 31), wood = function (e, side, col) { return std({ map: oakT, color: col || 0xffffff, roughness: 0.5, metalness: 0.02, emissiveMap: oakT, emissive: col || 0xffffff, emissiveIntensity: e, side: side || THREE.FrontSide, envMapIntensity: 0.45 }); };
    var ledM = bas({ color: 0xffc670, side: THREE.DoubleSide }), creamM = std({ color: 0xf0e4cc, roughness: 0.6, emissive: 0xffe2b4, emissiveIntensity: 0.45, side: THREE.DoubleSide }), goldM = std({ color: 0xc99a4a, metalness: 0.85, roughness: 0.32, emissive: 0x4a3410, emissiveIntensity: 0.7 }); ledM.color.multiplyScalar(1.15);

    // ── 1. 地坪：奶油色大理石、原木與金線同心鑲邊 ──
    var RT = this.realTex ? function (n) { return self.realTex(n, 1, 1, 1); } : null, mbT = RT ? RT("../hall/marble_cream.jpg") : oakT, noSpec = function (m) { m.onBeforeCompile = function (sh) { sh.fragmentShader = sh.fragmentShader.replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n reflectedLight.directSpecular *= 0.0;"); }; return m; };   // 室內沒有直射陽光：地板、桌面不反白
    var floorM = noSpec(rep(std({ color: 0xa8977c, map: mbT, roughness: low ? 1 : 0.2, metalness: 0.02, envMapIntensity: 0.3, emissiveMap: mbT, emissive: 0xffdca8, emissiveIntensity: 0.4 }), 1 / 6, 1 / 6));
    var hole = function (s, x, rr) { var h = new THREE.Path(); h.absarc(x, 0, rr, 0, Math.PI * 2, true); s.holes.push(h); return s; }, disk = function (rr) { var s = new THREE.Shape(); s.absarc(0, 0, rr, 0, Math.PI * 2, false); return s; };
    flat(new THREE.ShapeGeometry(hole(disk(L.floorR), L.lift.r, 1.55), 48), floorM, 0.015);
    var inlay = function (x, z, r0, wd, kind, y) { var g = new THREE.RingGeometry(r0, r0 + wd, low ? 40 : 72); put(kind, g, T(x, y, z, 0, -Math.PI / 2)); };
    [[0, 0, 7.35, 0.26, "oakF", 0.02], [0, 0, 7.28, 0.035, "goldF", 0.021], [0, 0, 7.66, 0.035, "goldF", 0.021], [0, 0, 6.6, 0.03, "goldF", 0.021]].forEach(function (q) { inlay.apply(null, q); });

    // ── 2. 牆：原木直板；書牆背光板 ──
    var pnT = K.canvasTex(THREE, low ? 256 : 512, function (g, n) { g.save(); g.translate(n / 2, n / 2); g.rotate(Math.PI / 2); g.drawImage(oakT.image, -n / 2, -n / 2, n, n); g.restore(); for (var a = 0; a < 5; a++) { var x = a * n / 5, gr = g.createLinearGradient(x, 0, x + n / 5, 0); gr.addColorStop(0, "rgba(60,30,8,.6)"); gr.addColorStop(0.05, "rgba(255,225,170,.14)"); gr.addColorStop(0.12, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(60,30,8,.16)"); g.fillStyle = gr; g.fillRect(x, 0, n / 5, n); } }, true); pnT.wrapS = pnT.wrapT = THREE.RepeatWrapping;
    var pnM = function (u, v, side) { return rep(std({ map: pnT, roughness: 0.55, emissiveMap: pnT, emissive: 0xffffff, emissiveIntensity: 0.22, side: side || THREE.BackSide, envMapIntensity: 0.35 }), u, v); };
    var washT = K.gradTex(THREE, "vert", [[0, "rgba(255,255,255,1)"], [0.3, "rgba(255,255,255,.4)"], [1, "rgba(255,255,255,0)"]]);
    [[57, 83.4], [96.6, 133], [203, 308], [326, 379]].forEach(function (q) { arc(W, q[0], q[1], 0, L.h, pnM(Math.max(1, Math.round((q[1] - q[0]) * D * W / 2.4)), 2)); arc(W - 0.07, q[0], q[1], 5.1, 2.25, glow(washT, 0xffc070, 0.2, THREE.BackSide)); });
    var lw = add(new THREE.Mesh(new THREE.CylinderGeometry(1.66, 1.66, L.h, 20, 1, true, -5 * D, 190 * D), pnM(2, 2))), ljM = pnM(0.5, 2, THREE.DoubleSide); lw.position.set(L.lift.r, L.h / 2, 0); [-1, 1].forEach(function (z) { var m = add(new THREE.Mesh(new THREE.PlaneGeometry(1.6, L.h), ljM)); m.position.set(13.85, L.h / 2, z * 1.67); });   // 光梯井背後與兩側

    // ── 3. 落地窗：圓角木框、鏤空 ──
    var glassM = bas({ color: 0xcfe8ff, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.BackSide }), WY0 = 0.3, WY1 = 6.85, WR = 1.7;
    L.win.forEach(function (q) {
      arc(W - 0.02, q[0], q[1], WY0, WY1 - WY0, glassM); put("oak", K.sector(THREE, W - 0.12, 15.1, q[0], q[1], 0.05, 48), T(0, WY0 - 0.02, 0)); arc(W - 0.04, q[0], q[1], 0, WY0, rep(wood(0.22, THREE.BackSide), 5, 0.3)); arc(W - 0.04, q[0], q[1], WY1, L.h - WY1, rep(wood(0.22, THREE.BackSide), 5, 1));
      var bw = (q[1] - q[0]) / q[2]; for (var b = 0; b < q[2]; b++) { var a0 = q[0] + b * bw, a1 = a0 + bw, da = WR / (W - 0.06) / D;
        gw.sweep("oak", a0 - 0.05, a1 + 0.05, 0.15, WY1, WR, 0.3, 0.32, W, true); gw.sweep("led", a0 + 1.35, a1 - 1.35, 0.35, WY1 - 0.36, WR - 0.34, 0.03, 0.28, W, true);
        [[a0, 1], [a1, -1]].forEach(function (c) { var ps = [], ns = [], us = [], ix = [], N = low ? 6 : 12; for (var j = 0; j <= N; j++) { var t = j / N * 90 * D, x = WR * (1 - Math.sin(t)), y = WY1 - WR * (1 - Math.cos(t)); [[x, y], [x, WY1 + 0.05]].forEach(function (e) { var p = at(c[0] + c[1] * (e[0] / WR * da - 0.1), W - 0.06, e[1]); ps.push(p.x, p.y, p.z); ns.push(-p.x / W, 0, -p.z / W); us.push(e[0] * 0.4, e[1] * 0.4); }); if (j < N) { var J = j * 2; if (c[1] > 0) ix.push(J, J + 2, J + 1, J + 1, J + 2, J + 3); else ix.push(J, J + 1, J + 2, J + 1, J + 3, J + 2); } } var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(ps, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(ns, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(us, 2)); g.setIndex(ix); put("oak", g); });   // 拱角
        for (var v = 1; v < 4; v++) { var md = a0 + bw * v / 4, mp = at(md, W - 0.1); put("solid", new THREE.BoxGeometry(0.05, 6.5, 0.08), T(mp.x, 3.55, mp.z, md * D), "#e6dfd0"); } }
      [1.5, 4.6].forEach(function (y) { put("solid", K.sector(THREE, W - 0.13, W - 0.06, q[0] + 0.8, q[1] - 0.8, 0.05), T(0, y, 0), "#e6dfd0"); }); });
    var sunM = glow(K.gradTex(THREE, "radial", [[0, "rgba(255,255,255,1)"], [1, "rgba(255,255,255,0)"]]), 0xffe6b4, 0.16); [28, 47, 146, 168, 191, 317].forEach(function (d) { var m = flat(new THREE.PlaneGeometry(3.2, 7), sunM, 0.034); m.position.copy(at(d, 10.4, 0.034)); m.rotation.z = d * D; });
    (this.todHooks || (this.todHooks = [])).push(function (T0) { sunM.opacity = 0.16 * (1 - 0.9 * ((T0 && T0.night) || 0)); });

    // ── 4. 樹冠天花：木作板開 7 個橢圓天窗，曲木邊框纏繞、燈環、垂藤；曲木肋從樹柱流向天窗 ──
    var CY = L.ceil, ov = function (q, t, dd) { var a = Math.cos(t) * (q[2] + dd), b = Math.sin(t) * (q[3] + dd), wv = 1 + 0.03 * Math.sin(t * 3 + q[0]); a *= wv; b *= wv; return [q[0] + a * Math.cos(q[4]) + b * Math.sin(q[4]), q[1] - a * Math.sin(q[4]) + b * Math.cos(q[4])]; }, NO = low ? 28 : 56, loop = function (q, dd) { var a = []; for (var j = 0; j < NO; j++) a.push(ov(q, j / NO * 6.2832, dd)); return a; };
    var cs = hole(disk(14.9), L.lift.r, L.lift.hole); OV.forEach(function (q) { cs.holes.push(new THREE.Path(loop(q, 0).map(function (p) { return new THREE.Vector2(p[0], -p[1]); }))); });
    flat(new THREE.ShapeGeometry(cs, 48), rep(wood(0.4, THREE.DoubleSide, 0xf2e2c8), 0.24, 0.24), CY);
    var skT = (function () { var c = cv(256, 256), g = c.getContext("2d"), q = rng(9), gr = g.createRadialGradient(128, 128, 10, 128, 128, 140); gr.addColorStop(0, "#e8f6ff"); gr.addColorStop(0.7, "#b4dcf4"); gr.addColorStop(1, "#8cc0dc"); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); for (var a = 0; a < 520; a++) { var t = q() * 6.2832, rr = 128 * (1 - Math.pow(q(), 2.2) * 0.55); g.fillStyle = "hsla(" + (78 + q() * 34) + ",48%," + (20 + q() * 30) + "%,.85)"; g.beginPath(); g.ellipse(128 + Math.cos(t) * rr, 128 + Math.sin(t) * rr, 3 + q() * 6, 2 + q() * 3, q() * 3, 0, 6.2832); g.fill(); } return tex(c); })();   // 天窗：天光與樹葉
    var skM = bas({ map: skT, color: 0xffffff, side: THREE.DoubleSide }); this.todHooks.push(function (T0) { skM.color.setScalar(1 - 0.72 * ((T0 && T0.night) || 0)); });
    OV.forEach(function (q, n) {
      var a = loop(q, 0), ps = [], us = [], ns = [], ix = []; for (var j = 0; j <= NO; j++) { var p = a[j % NO], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1; ps.push(p[0], CY - 0.02, p[1], p[0], CY + 1.15, p[1]); ns.push(dx / l, 0, dz / l, dx / l, 0, dz / l); us.push(j / 5, 0, j / 5, 0.6); if (j < NO) ix.push(j * 2, j * 2 + 1, j * 2 + 2, j * 2 + 1, j * 2 + 3, j * 2 + 2); }
      var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(ps, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(ns, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(us, 2)); g.setIndex(ix); put("cream", g);
      var sg = new THREE.CircleGeometry(1, 40); put("sky", sg, mul(T(q[0], CY + 1.12, q[1], q[4]), new THREE.Matrix4().makeRotationX(Math.PI / 2).multiply(new THREE.Matrix4().makeScale(q[2] * 1.05, q[3] * 1.05, 1))));
      var ln = function (dd, y) { return loop(q, dd).filter(function (p, j) { return j % 2 === 0; }).map(function (p) { return new V3(p[0], y, p[1]); }); }; tube("led", ln(-0.07, CY + 0.2), 0.045, true); tube("led", ln(-0.1, CY + 0.62), 0.03, true); tube("led", ln(0.46, CY - 0.015), 0.03, true); [0.62, 0.86, 1.06].forEach(function (dd, z) { tube("oak", ln(dd, CY + 0.012), 0.07 - z * 0.015, true); });   // 環繞天窗的曲木層次
      for (var s = 0; s < (low ? 2 : 3); s++) { var rp = []; for (j = 0; j <= NO; j++) { var t = j / NO * 6.2832 + s * 2.1, pp = ov(q, t, 0.16 + Math.sin(t * 3 + s * 2.1 + n) * 0.13); rp.push(new V3(pp[0], CY - 0.02 + Math.cos(t * 3 + s * 2.1 + n) * 0.09, pp[1])); } gw.vine(rp, 0.12 - s * 0.025, { ridge: 0.8, prof: [[0, 1], [1, 1]], leaf: s ? 26 : 60, light: 22, rs: low ? 5 : 8 }); }   // 曲木邊框：兩三股互相纏繞
      for (j = 0; j < (low ? 4 : 11); j++) { var ta = r() * 6.2832, h0 = ov(q, ta, -0.05), l0 = 0.7 + r() * 1.5; gw.vine([new V3(h0[0], CY + 0.1, h0[1]), new V3(h0[0] + 0.05, CY - l0 * 0.5, h0[1]), new V3(h0[0] - 0.04, CY - l0, h0[1] + 0.05)], 0.013, { leaf: Math.round(l0 * 24), light: 2, end: 0.5 }); } });
    var dl = new THREE.CircleGeometry(0.08, 10); for (i = 0; i < 30; i++) { var da0 = i * 12 + 5, dp = at(da0, i % 2 ? 12.7 : 11.6); if (Math.abs(da0 - 90) < 11 || OV.some(function (q) { return Math.hypot(dp.x - q[0], dp.z - q[1]) < q[3] + 0.5; })) continue; put("led", dl, T(dp.x, CY - 0.02, dp.z, 0, Math.PI / 2)); }

    // ── 5. 樹柱（分區界線、撐住樹冠；相鄰的樹不相連，枝末端沒入天花） ──
    var Tp = function (a) { return a.map(function (e) { return at(e[0], e[1], e[2]); }); };
    [[14.7, 13.5, 0.95, 0.42], [59.3, 13.6, 0.8, 0.42], [128, 13.6, 0.85, 0.5], [207, 13.5, 0.9, 0.42], [236.6, 13.35, 1.05, 0.42], [303.8, 13.35, 1.05, 0.42], [329.6, 13.5, 0.85, 0.4]].forEach(function (q, n) { var d = q[0], p = at(d, q[1]), side = function (s) { var e = s * q[3]; return Tp([[d + e * 2, 13.4, 5.7], [d + e * 7, 13.5, 6.5], [d + e * 14, 13.3, 7.05], [d + e * 20, 12.9, 7.45]]); }, inn = function (s) { return Tp([[d + s * 1.5, 12.5, 5.9], [d + s * 3.5, 11.4, 6.75], [d + s * 4.5, 10.3, 7.15], [d + s * 5.5, 9.2, 7.46]]); };
      gw.tree(p.x, p.z, { s: q[2], up: 4.6, tw: n % 2 ? -1 : 1, tops: [side(1), side(-1), inn(0.7), inn(-0.7)], crown: 2, roots: 7, rootLen: 0.75, thin: 1, leaf: 60, light: 26 }); var c = toW(d, q[1]); self.phys.addCircleObstacle(c[0], c[1], q[2] * 0.72, o.y, o.y + 7); });
    // 天花曲木肋：沿著天窗之間流動，兩端都埋進天花或天窗邊框
    [[[236, 10.4], [246, 8.2], [262, 5.6], [282, 4.6]], [[304, 10.4], [297, 8.4], [283, 6.0], [262, 4.9]], [[207, 11.2], [200, 9.2], [178, 6.4], [150, 5.6]], [[330, 11.2], [338, 9.2], [2, 6.4], [30, 5.6]], [[128, 11.4], [132, 9.0], [150, 6.4], [186, 5.3]], [[59, 11.4], [52, 9.0], [30, 6.6], [354, 5.3]], [[15, 11.8], [8, 10.4], [352, 9.8], [338, 10.6]], [[196, 12.6], [176, 11.6], [160, 11.6], [144, 12.6]]].forEach(function (q, n) { var pts = q.map(function (e, j) { return at(e[0], e[1], j === 0 || j === q.length - 1 ? CY + 0.12 : CY - 0.06); }), i2; gw.vine(pts.map(function (p, j) { var c = p.clone(); c.x -= 0.3; c.z -= 0.22; return c; }), 0.1, { ridge: 0.8, prof: [[0, 0.8], [0.5, 1], [1, 0.4]], leaf: 24, light: 10, rs: low ? 5 : 8 }); gw.vine(pts, 0.22, { ridge: 0.9, prof: [[0, 0.9], [0.5, 1], [1, 0.5]], leaf: 40, light: 18, rs: low ? 6 : 10 }); tube("led", pts.map(function (p, j) { return new V3(p.x + 0.26, CY - (j === 0 || j === q.length - 1 ? -0.05 : 0.03), p.z + 0.26); }), 0.02); });

    // ── 6. 品牌主視覺牆：圓角奶油白背板、背光、金色樹徽、五個圖標 ──
    var seatM = function (deg, rr, turn) { var p = at(deg, rr); return T(p.x, 0, p.z, deg * D + (turn || 0)); };
    var b0 = L.brand[0], b1 = L.brand[1], BW = (b1 - b0) * D * (W - 0.24), BH = 4.85, bc = cv(low ? 1024 : 2048, 1); bc.height = Math.round(bc.width * BH / BW); var bT = tex(bc);
    var rrect = function (g, x, y, a, b, q) { g.beginPath(); g.moveTo(x + q, y); g.arcTo(x + a, y, x + a, y + b, q); g.arcTo(x + a, y + b, x, y + b, q); g.arcTo(x, y + b, x, y, q); g.arcTo(x, y, x + a, y, q); g.closePath(); };
    var maskR = function (c, rad) { var g = c.getContext("2d"); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "destination-in"; rrect(g, 0, 0, c.width, c.height, rad); g.fillStyle = "#000"; g.fill(); g.restore(); };   // 圓角：外面挖空
    (function () { var g = bc.getContext("2d"), S = bc.width / 2048, H = bc.height / S, INK = "#1f3a28", ic = ["課程研發", "教學設計", "學習路徑", "成效評估", "知識創新"], ie = ["Curriculum Development", "Instructional Design", "Learning Pathway", "Learning Assessment", "Knowledge Innovation"]; g.scale(S, S); var b = g.createRadialGradient(1024, H * 0.45, 100, 1024, H * 0.5, 1250); b.addColorStop(0, "#fffaf0"); b.addColorStop(0.6, "#f6e9d2"); b.addColorStop(1, "#ffdda4"); g.fillStyle = b; g.fillRect(0, 0, 2048, H); g.textAlign = "center"; var tx = function (t, x, y, sz, wt, mx, c) { g.font = wt + " " + sz + "px " + K.SANS; g.fillStyle = "rgba(120,80,30,.22)"; g.fillText(t, x + 3, y + 5, mx); g.fillStyle = c || INK; g.fillText(t, x, y, mx); };
      tx("晁海課程研發中心", 1024, H * 0.525, 152, "900", 1500); tx("CHAOHAI COURSE R&D CENTER", 1024, H * 0.6, 66, "800", 1500); g.fillStyle = "#8a6a3a"; g.fillRect(420, H * 0.632, 1208, 4); tx("知識創新・課程研發・教學設計・學習成效", 1024, H * 0.7, 62, "700", 1400);
      g.lineCap = g.lineJoin = "round"; for (var n = 0; n < 5; n++) { var x = 344 + n * 340, y = H * 0.815, q = function (f) { g.beginPath(); f(); g.stroke(); }; g.strokeStyle = INK; g.lineWidth = 5; q(function () { g.arc(x, y, 62, 0, 6.2832); }); g.lineWidth = 4.5;
        if (n === 0) { q(function () { g.moveTo(x - 32, y - 20); g.quadraticCurveTo(x - 14, y - 28, x, y - 16); g.quadraticCurveTo(x + 14, y - 28, x + 32, y - 20); g.lineTo(x + 32, y + 22); g.quadraticCurveTo(x + 14, y + 14, x, y + 26); g.quadraticCurveTo(x - 14, y + 14, x - 32, y + 22); g.closePath(); g.moveTo(x, y - 16); g.lineTo(x, y + 26); }); }
        else if (n === 1) { q(function () { g.rect(x - 32, y - 28, 64, 42); g.moveTo(x, y + 14); g.lineTo(x - 18, y + 34); g.moveTo(x, y + 14); g.lineTo(x + 18, y + 34); g.moveTo(x - 18, y - 6); g.lineTo(x - 4, y - 16); g.lineTo(x + 6, y - 4); g.lineTo(x + 20, y - 18); }); }
        else if (n === 2) { q(function () { g.moveTo(x - 30, y + 26); g.bezierCurveTo(x + 30, y + 26, x - 34, y - 8, x + 22, y - 12); }); [[-30, 26], [22, -12], [0, 8]].forEach(function (e) { g.beginPath(); g.arc(x + e[0], y + e[1], 8, 0, 6.2832); g.fillStyle = INK; g.fill(); }); q(function () { g.moveTo(x + 22, y - 12); g.lineTo(x + 22, y - 38); g.lineTo(x + 40, y - 30); g.lineTo(x + 22, y - 22); }); }
        else if (n === 3) { q(function () { [-24, -6, 12].forEach(function (e, j) { g.rect(x + e, y + 24 - (16 + j * 14), 12, 16 + j * 14); }); g.moveTo(x - 32, y - 6); g.lineTo(x - 8, y - 22); g.lineTo(x + 6, y - 18); g.lineTo(x + 30, y - 36); }); }
        else { q(function () { g.arc(x, y - 8, 21, 2.4, 7.0); g.lineTo(x + 10, y + 18); g.lineTo(x - 10, y + 18); g.closePath(); g.moveTo(x - 9, y + 28); g.lineTo(x + 9, y + 28); }); for (var a = 0; a < 5; a++) q(function () { var e = -3.14 + a * 0.785; g.moveTo(x + Math.cos(e) * 30, y - 8 + Math.sin(e) * 30); g.lineTo(x + Math.cos(e) * 41, y - 8 + Math.sin(e) * 41); }); }
        tx(ic[n], x, H * 0.925, 46, "800", 300); tx(ie[n], x, H * 0.96, 25, "600", 310); } maskR(bc, 190 * S); })();
    var panel = function (d0, d1, y0, h, t, e) { arc(W - 0.22, d0, d1, y0, h, std({ map: t, alphaTest: 0.5, side: THREE.BackSide, roughness: 0.45, envMapIntensity: 0.2, color: 0x98948c, emissiveMap: t, emissive: 0xfff4e4, emissiveIntensity: e })); };
    var frame = function (d0, d1, y0, y1, rad) { gw.sweep("oak", d0 - 0.9, d1 + 0.9, y0 - 0.26, y1 + 0.26, rad + 0.3, 0.24, 0.42, W, false); gw.sweep("led", d0 - 0.35, d1 + 0.35, y0 - 0.09, y1 + 0.09, rad + 0.08, 0.05, 0.3, W, false); };
    panel(b0, b1, L.brand[2], BH, flip(bT), 0.74); frame(b0, b1, L.brand[2], L.brand[2] + BH, 0.88);
    var ec = cv(512, 512), eT = tex(ec), ep = function (logo) { var g = ec.getContext("2d"), gr = g.createRadialGradient(256, 256, 20, 256, 256, 256); gr.addColorStop(0, "#1f5a3c"); gr.addColorStop(1, "#0c2a1c"); g.fillStyle = gr; g.fillRect(0, 0, 512, 512); if (logo) { var c = cv(512, 512); K.emblem(c.getContext("2d"), 512); g.drawImage(c, 40, 40, 432, 432); } eT.needsUpdate = true; }; ep(false); K.onLogo(function () { ep(true); });
    var bm = (b0 + b1) / 2, eY = L.brand[2] + BH * 0.775, em = function (m, z) { m.applyMatrix4(mul(seatM(bm, W - 0.24 - z, Math.PI), T(0, eY, 0))); return add(m); }; em(new THREE.Mesh(new THREE.CircleGeometry(0.72, 48), bas({ map: eT })), 0.1); em(new THREE.Mesh(new THREE.TorusGeometry(0.735, 0.035, 8, 56), goldM), 0.1); em(new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 0.1, 48).rotateX(Math.PI / 2), goldM), 0.045);

    // ── 7. 十階成長路徑白板（GM 可在遊戲內編輯） ──
    var ivyTop = function (d0, d1, y) { [[0, 0.36], [0.3, 0.68], [0.62, 1]].forEach(function (q, n) { var a = []; for (var j = 0; j <= 8; j++) { var t = q[0] + (q[1] - q[0]) * j / 8; a.push(at(d0 + (d1 - d0) * t, W - 0.4, y + Math.sin(j * 1.7 + n) * 0.1)); } gw.vine(a, 0.04, { leaf: 120, light: 14, end: 0.7 }); }); [[0, 2.6], [0.06, 1.1], [0.42, 0.5], [0.9, 0.9], [1, 2.8]].forEach(function (q) { var d = d0 + (d1 - d0) * q[0]; gw.vine([at(d, W - 0.42, y), at(d + 0.3, W - 0.43, y - q[1] * 0.5), at(d - 0.2, W - 0.43, y - q[1])], 0.018, { leaf: Math.round(q[1] * 34), light: 3, end: 0.4 }); }); };
    ivyTop(b0 - 0.8, b1 + 0.8, L.brand[2] + BH + 0.36);
    if (NS.Board) { var C = L.board, bs = NS.Board.size("path"), ch = (C[1] - C[0]) * D * (W - 0.24) * bs[1] / bs[0], cc = cv(low ? 1024 : 2048, 1); cc.height = Math.round(cc.width * bs[1] / bs[0]); var cT = tex(cc), pd = function (d) { NS.Board.draw("path", cc, d || null, true); maskR(cc, cc.height * 0.13); cT.needsUpdate = true; }; pd(); NS.Board.onChange("path", pd);
      panel(C[0], C[1], C[2], ch, flip(cT), 0.76); frame(C[0], C[1], C[2], C[2] + ch, 0.64); ivyTop(C[0] - 0.8, C[1] + 0.8, C[2] + ch + 0.34);
      var ip = toW(270, 11.9); (this.interacts || (this.interacts = [])).push({ x: ip[0], z: ip[1], y: o.y, r: 1.5, name: "晁海十階成長路徑", sub: NS.Board.isGM ? "GM 可以直接修改內容" : "靠近看成長路徑與研發流程", btn: NS.Board.isGM ? "✏️ 編輯" : "🌱 查看", act: function () { NS.Board.isGM ? NS.Board.edit("path") : NS.Board.view("path", self); } }); }

    // ── 8. 家具（world-tree-hall4-lab.js） ──
    var H = { o: o, G: G, W: W, L: L, low: low, at: at, toW: toW, wp: wp, add: add, arc: arc, std: std, bas: bas, tex: tex, cv: cv, gw: gw, seatM: seatM, tube: tube, r: r, inlay: inlay, box: function (a, b, c) { return new THREE.BoxGeometry(a, b, c); } };
    if (this.treeHall4Lab) this.treeHall4Lab(H);

    // ── 9. 合併輸出；只在人在 4F 附近時才畫；反射、小燈動畫 ──
    var solid = std({ vertexColors: true, roughness: 0.6, metalness: 0.03, envMapIntensity: 0.5, side: THREE.DoubleSide }); solid.onBeforeCompile = function (sh) { sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor * vec3(0.32, 0.27, 0.19);"); };   // 自己帶一點亮，夜晚不會死黑
    var topM = noSpec(std({ map: oakT, color: 0xd8b98c, roughness: low ? 1 : 0.28, envMapIntensity: 0.3, emissiveMap: oakT, emissive: 0xffe0b0, emissiveIntensity: 0.3, side: THREE.DoubleSide }));
    var kinds = { oak: wood(0.28, THREE.DoubleSide), oakF: noSpec(wood(0.3, THREE.DoubleSide, 0xb89468)), goldF: noSpec(std({ color: 0x9a6f2c, roughness: 0.5, metalness: 0.2, emissive: 0xb07a2c, emissiveIntensity: 0.4, side: THREE.DoubleSide })), top: topM, led: ledM, cream: creamM, sky: skM, solid: solid, print: H.prtM };
    Object.keys(kinds).forEach(function (n) { var g = gw.take(n); if (!g || !kinds[n]) return; var m = new THREE.Mesh(g, kinds[n]); m.name = "h4-" + n; m.receiveShadow = true; G.add(m); });
    gw.flush();
    (this._realLod || (this._realLod = [])).push({ im: G, c: new V3(o.x, o.y + 4, o.z), r: 12, d: 30 });
    (this.indoorEnvs || (this.indoorEnvs = [])).push({ pos: new V3(o.x, o.y + 4.4, o.z), mats: [floorM, goldM, topM, solid], low: low });
    this.anims.push(function (t) { if (G.visible && gw.fairyM) gw.fairyM.opacity = 0.82 + Math.sin(t * 2.6) * 0.15; });
    this.treeHall4G = { group: G, layout: L };
    return G;
  };
})(window);
