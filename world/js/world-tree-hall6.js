/*!
 * MFWorld Tree Hall 6F — 世界樹 6F「品牌總策劃」，2026-12-25
 *   c.treeHall6({ x, z, y, rot })（公尺）：由 world-tree-isle.js 呼叫；共用室內工具 NS.hallRoom（world-hall-room.js）。
 *   從光梯（90°）往中央看：左 0°、右 180°、正後方 270°。
 *     338～364° 品牌主視覺牆｜152～208° 品牌與世界觀展示牆（world-board.js：bstrat，五塊展板，GM 可編輯）
 *     18～60°、123～146°、224～322° 落地窗（鏤空看真實戶外）｜66～83°、97～121.5° 書牆
 *   天花：多層曲木（等高線式偏心天窗）、樹根狀木肋、三條蛇形燈帶、垂墜紫藤。
 *   燈光情境：光梯旁的旋鈕柱可切換「日常辦公／提案簡報／靈感冥想」（只影響自己的畫面）。
 *   家具：world-tree-hall6-lab.js。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld; if (!NS || !NS.Ctx || !NS.hallRoom) return;
  NS.Ctx.prototype.treeHall6 = function (o) {
    var self = this, R = NS.hallRoom(this, o, { name: "TreeHall6", tag: "h6", seed: 619, ceil: 7.4, sub: "品牌總策劃" }), THREE = R.THREE, V3 = THREE.Vector3, V2 = THREE.Vector2, D = R.D, K = R.K, W = R.W, CY = R.CY, low = R.low, put = R.put, T = R.T, at = R.at, cv = R.cv, r = R.r, gw = R.gw, G = R.G, PI = Math.PI, i, j;
    var pale = function (m, k) { m.color.setRGB(1.2 * k, 1.13 * k, 1.04 * k); m.emissive.multiplyScalar(1.12 * k); return m; };   // 淺橡木：同一份木紋提亮

    // ── 1. 地坪、牆、窗、樹柱 ──
    R.floor({ color: 0x837665, glow: 0xffcb98, e: 0.29 });
    [[9.0, 0.03, "goldF", 0.021], [9.12, 0.12, "oakF", 0.02]].forEach(function (q) { R.inlay(0, 0, q[0], q[1], q[2], q[3]); });
    var n0 = G.children.length; R.walls([[60, 83.4], [96.6, 123], [146, 224], [322, 378]]); G.children.slice(n0).forEach(function (m) { if (m.material.isMeshStandardMaterial) pale(m.material, 1); });
    R.windows([[18, 60, 2], [123, 146, 1], [224, 322, 4]]);
    R.trees([[15.8, 13.6, 0.8, 0.36], [62.2, 13.65, 0.7, 0.34], [147.4, 13.6, 0.76, 0.26], [215.6, 13.55, 0.8, 0.3], [326.2, 13.6, 0.8, 0.28]]);

    // ── 2. 天花：等高線曲木（往右上方的天窗收）、樹根狀木肋 ──
    var N = low ? 72 : 144, SX = -1.6, SZ = -4.2, LV = [[10.9, 0.5, 3, 0.5], [9.0, 0.55, 4, 1.7], [7.1, 0.5, 3, 2.9], [5.2, 0.4, 4, 0.4], [3.4, 0.24, 3, 1.4]].map(function (q, n) { var e = n / 4, ex = SX * e, ez = SZ * e; return function (dd) { var a = []; for (var k = 0; k < N; k++) { var t = k / N * 6.2832, b = q[0] + (dd || 0) + q[1] * Math.sin(q[2] * t + q[3]) + q[1] * 0.3 * Math.sin((q[2] + 2) * t + q[3] * 2); a.push([ex + Math.sin(t) * b, ez + Math.cos(t) * b]); } return a; }; });
    var inside = function (P, x, z) { var c = false; for (var a = 0, b = P.length - 1; a < P.length; b = a++) if ((P[a][1] > z) !== (P[b][1] > z) && x < (P[b][0] - P[a][0]) * (z - P[a][1]) / (P[b][1] - P[a][1]) + P[a][0]) c = !c; return c; }, C0 = LV.map(function (f) { return f(0); }), ceilY = function (x, z) { var n = 0; while (n < 5 && inside(C0[n], x, z)) n++; return CY + n * 0.27; };
    var ceilM = pale(R.rep(R.wood(0.3, THREE.DoubleSide), 0.24, 0.24), 1), sv = function (a) { return a.map(function (p) { return new V2(p[0], -p[1]); }); }, half = function (a, y) { return a.filter(function (p, k) { return k % 2 === 0; }).map(function (p) { return new V3(p[0], y, p[1]); }); };
    R.band2("sdV", R.circ(14.4), R.circ(12.2), CY - 0.012);
    LV.forEach(function (f, n) { var y = CY + n * 0.27, inn = C0[n], s = n ? new THREE.Shape(sv(LV[n - 1](0.4))) : R.hole(R.disk(14.9), 1.68); s.holes.push(new THREE.Path(sv(inn).reverse())); R.flat(new THREE.ShapeGeometry(s, 48), ceilM, y);
      R.band2("cream", inn, inn, y - 0.04, y + 0.29); R.band2("glV", f(0.02), f(1.2), y - 0.025); R.tube("oak", half(f(0.12), y - 0.03), 0.075, true); R.tube("led", half(f(-0.03), y + 0.1), 0.036, true); });
    // 收細的木肋：從牆邊蜿蜒伸向天窗，像樹根，末端沒入天花
    var rib = function (pts, R0) { var cu = new THREE.CatmullRomCurve3(pts), sg = Math.ceil(cu.getLength() * (low ? 2 : 4)), rs = low ? 4 : 6, g = new THREE.TubeGeometry(cu, sg, 1, rs, false), p = g.attributes.position, q = new V3(); for (var a = 0; a <= sg; a++) { cu.getPointAt(a / sg, q); var rd = R0 * (1 - 0.82 * a / sg) * (1 + 0.12 * Math.sin(a * 0.9)); for (var b = 0; b <= rs; b++) { var k = a * (rs + 1) + b; p.setXYZ(k, q.x + (p.getX(k) - q.x) * rd, q.y + (p.getY(k) - q.y) * rd * 0.8, q.z + (p.getZ(k) - q.z) * rd); } } put("oak", g); };
    var root = function (x, z, ang, len, R0, dep) { var pts = [], n = Math.ceil(len / 0.8), ph = r() * 6, a = ang; for (var k = 0; k <= n; k++) { pts.push(new V3(x, ceilY(x, z) - R0 * 0.35 * (1 - k / n) + (k === n ? 0.05 : 0), z)); var to = Math.atan2(SX - x, SZ - z), df = Math.atan2(Math.sin(to - a), Math.cos(to - a)); a += df * 0.16 + Math.sin(k * 1.15 + ph) * 0.34; if (dep && k > 1 && k < n - 2 && r() < 0.3) root(x, z, a + (r() < 0.5 ? 0.75 : -0.75), len * (1 - k / n) * 0.75 + 0.8, R0 * 0.62, dep - 1); x += Math.sin(a) * 0.8; z += Math.cos(a) * 0.8; if (Math.hypot(x - SX, z - SZ) < 3.7) break; } if (pts.length > 2) rib(pts, R0); };
    for (i = 0; i < (low ? 14 : 26); i++) { var ra = i / (low ? 14 : 26) * 360 + r() * 6; if (Math.abs(ra - 90) < 12) continue; var rp = at(ra, 14.2); root(rp.x, rp.z, ra * D + PI + (r() - 0.5) * 0.5, 5 + r() * 5, 0.1 + r() * 0.07, low ? 1 : 2); }
    // 天窗
    var sc = cv(256, 256), g = sc.getContext("2d"), gr = g.createLinearGradient(0, 0, 256, 256); gr.addColorStop(0, "#6fb4e4"); gr.addColorStop(1, "#d3ecf8"); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); g.filter = "blur(7px)"; g.fillStyle = "rgba(255,255,255,.85)"; for (i = 0; i < 16; i++) { g.beginPath(); g.ellipse(60 + r() * 150, 70 + r() * 120, 14 + r() * 26, 8 + r() * 10, 0, 0, 6.3); g.fill(); } g.filter = "none"; for (i = 0; i < 420; i++) { var ta = r() * 6.2832, rr = 128 * (1 - Math.pow(r(), 2.2) * 0.42); g.fillStyle = "hsla(" + (r() < 0.25 ? 268 + r() * 16 : 76 + r() * 34) + ",48%," + (34 + r() * 30) + "%,.85)"; g.beginPath(); g.ellipse(128 + Math.cos(ta) * rr, 128 + Math.sin(ta) * rr, 3 + r() * 6, 2 + r() * 3, r() * 3, 0, 6.2832); g.fill(); }
    var skM = R.bas({ map: R.tex(sc), side: THREE.DoubleSide }); this.todHooks.push(function (t) { skM.color.setScalar(1 - 0.72 * ((t && t.night) || 0)); }); put("sky", new THREE.CircleGeometry(4.0, 40), T(SX, CY + 1.42, SZ, 0, PI / 2)); R.blob("glR", T(SX, 0, SZ), 12, 12, 0.031); R.blob("glR", T(2, 0, 0), 15, 11, 0.032);
    var dl = new THREE.CircleGeometry(0.08, 10); for (i = 0; i < 24; i++) { var da = i * 15 + 6; if (Math.abs(da - 90) < 11) continue; var dp = at(da, 12.9); put("led", dl, T(dp.x, CY - 0.02, dp.z, 0, PI / 2)); }

    // ── 3. 蛇形燈帶：曲木條懸在桌子上方，下緣嵌燈，兩端彎回天花 ──
    var snake = function (P, closed) { var up = [], dn = [], pts = P.map(function (p) { return new V3(p[0], p[2] == null ? 6.35 : p[2], p[1]); }), cu = new THREE.CatmullRomCurve3(pts, !!closed), n = Math.ceil(cu.getLength() / 0.3); for (var k = 0; k < n + (closed ? 0 : 1); k++) { var p = cu.getPointAt(k / n); up.push(p); dn.push(new V3(p.x, p.y - 0.085, p.z)); } R.tube("oak", up, 0.085, closed); R.tube("led", dn, 0.045, closed); [0.2, 0.5, 0.8].forEach(function (t) { var p = cu.getPointAt(t), y = ceilY(p.x, p.z); if (y - p.y > 0.3) put("solid", R.cyl(0.008, 0.008, y - p.y, 5), T(p.x, (p.y + y) / 2, p.z), "#c9a45a"); }); };
    snake([[8.6, 4.6, CY + 0.1], [7.4, 3.9, 6.7], [5.6, 3.6], [4.2, 2.6], [4.9, 1.3], [6.2, 0.4], [5.4, -0.9], [3.6, -0.7], [2.4, 0.6], [1.2, 1.9], [-0.6, 1.6], [-1.8, 0.4, 6.7], [-2.6, -0.4, CY + 0.7]]);
    snake([[-2.2, 3.4, 6.45], [-0.4, 3.9, 6.45], [0.8, 5.0, 6.45], [-0.2, 6.4, 6.45], [-2.0, 6.2, 6.45], [-3.0, 7.0, 6.45], [-4.6, 6.4, 6.45], [-4.8, 4.8, 6.45], [-3.6, 4.2, 6.45]], true);
    snake([[3.2, -9.6, CY + 0.1], [2.6, -8.2, 6.6], [3.4, -6.8, 6.4], [2.2, -5.6, 6.4], [0.4, -6.2, 6.4], [-1.0, -7.6, 6.4], [-2.8, -7.0, 6.4], [-3.4, -5.2, 6.4], [-5.0, -4.6, 6.4], [-6.6, -5.6, 6.7], [-7.8, -5.2, CY + 0.3]]);

    // ── 4. 紫藤：垂墜花串（實例化） ──
    var wt = cv(96, 256); g = wt.getContext("2d"); for (i = 0; i < 300; i++) { var ty = Math.pow(r(), 0.85), wd2 = 40 * Math.pow(1 - ty, 0.62) + 3, tx0 = 48 + (r() + r() - 1) * wd2, hu = 272 + r() * 24, li = 76 + r() * 16 - ty * 16; g.fillStyle = "hsl(" + hu + "," + (46 + r() * 16) + "%," + li + "%)"; g.save(); g.translate(tx0, 8 + ty * 238); g.rotate(r() * 6.3); g.beginPath(); g.ellipse(-3, 0, 5.5, 3.6, 0.5, 0, 6.3); g.ellipse(4, 1, 5, 3.4, -0.6, 0, 6.3); g.fill(); g.fillStyle = "hsla(" + (hu + 10) + ",60%,92%,.8)"; g.beginPath(); g.arc(0, 0, 1.7, 0, 6.3); g.fill(); g.restore(); }
    var wT = R.tex(wt), wisM = R.std({ map: wT, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.85, envMapIntensity: 0.25, emissiveMap: wT, emissive: 0xffeaf0, emissiveIntensity: 0.5 }), wis = [], wi = function (x, y, z, s) { wis.push([x, y, z, s * (0.75 + r() * 0.5)]); };
    var bunch = function (x, y, z, n, s) { var c = new V3(x, y, z); for (var k = 0; k < n; k++) { var a = r() * 6.3, d = Math.sqrt(r()) * 0.75, px = c.x + Math.sin(a) * d, pz = c.z + Math.cos(a) * d, q = Math.hypot(px, pz); if (q > 14) { px *= 14 / q; pz *= 14 / q; } wi(px, y - 0.05 - r() * 0.5, pz, s); } };
    LV.slice(0, 3).forEach(function (f, n) { var y = CY + n * 0.27, L = f(0.15); gw.vine(half(L, y - 0.07).concat(half(L, y - 0.07).slice(0, 1)), 0.035, { prof: [[0, 1], [1, 1]], leaf: 230 - n * 40, light: 34 }); for (j = 0; j < (low ? 12 : 30 - n * 6); j++) { var h0 = L[Math.floor(r() * N)]; if (h0[0] > 9.4 && Math.abs(h0[1]) < 2.6) continue; if (r() < 0.62) { for (var e = 0; e < 3; e++) wi(h0[0] + (r() - 0.5) * 0.5, y - 0.06, h0[1] + (r() - 0.5) * 0.5, 0.62 + r() * 0.35); } else { var l0 = 0.5 + r() * 1.1; gw.vine([new V3(h0[0], y, h0[1]), new V3(h0[0] + 0.05, y - l0 * 0.5, h0[1]), new V3(h0[0] - 0.04, y - l0, h0[1] + 0.05)], 0.013, { leaf: Math.round(l0 * 26), light: 2, end: 0.5 }); } } });
    [[15.8, 13], [62.2, 13], [147.4, 13], [215.6, 12.8], [326.2, 12.9]].forEach(function (q) { [-9, -3, 4, 10].forEach(function (e) { var p = at(q[0] + e, q[1] - r() * 1.2); bunch(p.x, CY - 0.15, p.z, low ? 5 : 11, 0.95); }); });
    [[331, 371, 6.62], [148.5, 211.5, 6.75]].forEach(function (q) { for (var d = q[0]; d <= q[1]; d += low ? 5 : 2.4) { var k = Math.min(d - q[0], q[1] - d) / (q[1] - q[0]) * 2, p = at(d, 13.55); if (k < 0.3 || r() < 0.4) bunch(p.x, k < 0.3 ? q[2] : q[2] + 0.22, p.z, low ? 1 : k < 0.3 ? 5 : 2, k < 0.3 ? (q[0] < 200 ? 0.52 : 1.1 - k) : 0.4); } });

    // ── 5. 品牌主視覺牆：圓角燈箱、黑金樹徽、五個圖標；外圈曲木框 ──
    var sign0 = G.children.length, INK = "#2c2418", tx = function (g, t, x, y, sz, wt, mx) { g.font = wt + " " + sz + "px " + K.SANS; g.fillStyle = "rgba(150,104,40,.35)"; g.fillText(t, x + 2, y + 4, mx); g.fillStyle = INK; g.fillText(t, x, y, mx); };
    var B0 = 338.5, B1 = 363.5, BY = 1.78, BH = 4.4, bc = cv(low ? 768 : 1536, 1); bc.height = Math.round(bc.width * BH / R.wdOf(B0, B1)); (function () { var g = bc.getContext("2d"), S = bc.width / 1536, H = bc.height / S; g.scale(S, S); var b = g.createRadialGradient(768, H * 0.45, 80, 768, H / 2, 980); b.addColorStop(0, "#fff9ee"); b.addColorStop(0.65, "#faefdb"); b.addColorStop(1, "#ffe0ac"); g.fillStyle = b; g.fillRect(0, 0, 1536, H); for (var a = 0; a < 5000; a++) { g.fillStyle = "rgba(150,120,80," + r() * 0.07 + ")"; g.fillRect(r() * 1536, r() * H, 2 + r() * 5, 1 + r() * 2); } g.textAlign = "center"; g.lineCap = g.lineJoin = "round";
      tx(g, "晁海品牌總策劃", 768, H * 0.5, 160, "900", 1300); tx(g, "CHAOHAI BRAND STRATEGY CENTER", 768, H * 0.585, 62, "800", 1240); tx(g, "品牌靈魂・美學創意・世界觀設計", 768, H * 0.675, 60, "700", 1100);
      ["品牌定位", "世界觀設計", "視覺識別", "故事敘事", "品牌體驗"].forEach(function (t, n) { var x = 224 + n * 272, y = H * 0.79, q = function (f) { g.beginPath(); f(); g.stroke(); }; g.strokeStyle = INK; g.lineWidth = 4.5; q(function () { g.arc(x, y, 58, 0, 6.2832); });
        if (n === 0) q(function () { g.moveTo(x, y + 30); g.bezierCurveTo(x - 34, y - 4, x - 20, y - 34, x, y - 34); g.bezierCurveTo(x + 20, y - 34, x + 34, y - 4, x, y + 30); g.moveTo(x + 9, y - 12); g.arc(x, y - 12, 9, 0, 6.3); }); else if (n === 1) q(function () { g.arc(x, y, 31, 0, 6.2832); g.moveTo(x + 13, y); g.ellipse(x, y, 13, 31, 0, 0, 6.2832); g.moveTo(x - 31, y); g.lineTo(x + 31, y); g.moveTo(x - 27, y - 15); g.lineTo(x + 27, y - 15); g.moveTo(x - 27, y + 15); g.lineTo(x + 27, y + 15); }); else if (n === 2) q(function () { g.moveTo(x - 36, y); g.quadraticCurveTo(x, y - 36, x + 36, y); g.quadraticCurveTo(x, y + 36, x - 36, y); g.moveTo(x + 12, y); g.arc(x, y, 12, 0, 6.2832); }); else if (n === 3) q(function () { g.moveTo(x, y - 16); g.quadraticCurveTo(x - 18, y - 28, x - 34, y - 20); g.lineTo(x - 34, y + 22); g.quadraticCurveTo(x - 18, y + 14, x, y + 26); g.quadraticCurveTo(x + 18, y + 14, x + 34, y + 22); g.lineTo(x + 34, y - 20); g.quadraticCurveTo(x + 18, y - 28, x, y - 16); g.lineTo(x, y + 26); }); else q(function () { for (var a = 0; a <= 10; a++) { var u = a * 0.6283 - 1.571, k = a % 2 ? 15 : 34; g[a ? "lineTo" : "moveTo"](x + Math.cos(u) * k, y + Math.sin(u) * k); } });
        tx(g, t, x, H * 0.91, 44, "800", 250); tx(g, ["Brand Positioning", "World Building", "Visual Identity", "Storytelling", "Brand Experience"][n], x, H * 0.952, 28, "600", 252); }); })();
    R.panel(B0, B1, BY, BH, bc, 0.8, 0.76); R.logoDisc((B0 + B1) / 2, BY + BH * 0.8, 0.62, "#2e2a22", "#0f0c08");
    gw.sweep("oak", 328.6, 373.4, 0.05, 6.75, 2.0, 0.4, 0.74, W, true); gw.sweep("led", 330.5, 371.5, 1.7, 6.32, 1.6, 0.035, 0.6, W, true); R.ivyTop(331, 371, 6.7);

    // ── 6. 品牌與世界觀展示牆（GM 可編輯）、核心價值畫架 ──
    var bh = R.board("bstrat", 152, 208, 1.7, 0.42, "品牌與世界觀展示牆", "靠近看五塊展板", "🎨", [181, 12.45, 1.5]); gw.sweep("oak", 149.2, 210.8, 1.1, 6.95, 1.0, 0.3, 0.62, W, false); gw.sweep("led", 150.6, 209.4, 1.4, 6.62, 0.8, 0.035, 0.52, W, false); R.ivyTop(150, 210, Math.max(6.8, 1.7 + (bh || 4.4) + 0.4));
    G.children.slice(sign0).forEach(function (m) { m.userData.sign = 1; });

    var extra = this.treeHall6Lab ? this.treeHall6Lab(R) : {}; extra.sky = skM; extra.oak = pale(R.wood(0.29, THREE.DoubleSide), 1); extra.led = R.bas({ color: 0xffa04a, side: THREE.DoubleSide }); extra.led.color.multiplyScalar(1.35);
    if (wis.length) { var pg = [0, 1, 2].map(function (k) { return new THREE.PlaneGeometry(0.36, 1).translate(0, -0.5, 0).rotateY(k * PI / 3); }); pg.forEach(function (q) { put("_w", q); }); var wg = gw.take("_w"), im = new THREE.InstancedMesh(wg, wisM, wis.length), dm = new THREE.Object3D(), nc = new THREE.Color(); wis.forEach(function (q, n) { dm.position.set(q[0], q[1], q[2]); dm.rotation.set((r() - 0.5) * 0.24, r() * 6.3, (r() - 0.5) * 0.24); dm.scale.set(q[3] * 1.05, q[3], q[3] * 1.05); dm.updateMatrix(); im.setMatrixAt(n, dm.matrix); var s = 0.86 + r() * 0.3; im.setColorAt(n, nc.setRGB(s * (0.92 + r() * 0.2), s * 0.94, s)); }); im.name = "h6-wisteria"; im.frustumCulled = false; im.receiveShadow = true; G.add(im); }
    R.finish(extra);

    // ── 7. 燈光情境：一般燈光、展板、燈帶三組各自變亮變暗 ──
    var MODES = [["日常辦公", 1, 1, 1, "☀️"], ["提案簡報", 0.52, 1.08, 0.5, "📽️"], ["靈感冥想", 0.26, 0.26, 0.8, "🌙"]], cur = [1, 1, 1], goal = 0, mats = [], skip = [skM], seen = [];
    G.traverse(function (m) { var a = m.material; if (!a || Array.isArray(a) || seen.indexOf(a) >= 0 || skip.indexOf(a) >= 0) return; if (m.isPoints || a.isMeshStandardMaterial || a === extra.led || (a.isMeshBasicMaterial && m.userData.sign && !a.transparent)) { seen.push(a); mats.push([a, a === extra.led || m.isPoints ? 2 : m.userData.sign ? 1 : 0, a.color.clone(), a.emissiveIntensity]); } });
    var apply = function () { mats.forEach(function (q) { var k = cur[q[1]]; q[0].color.copy(q[2]).multiplyScalar(k); if (q[3] != null) q[0].emissiveIntensity = q[3] * k; }); };
    var kn = at(76, 11.3), kp = R.wp(kn.x, kn.z), it = { x: kp[0], z: kp[1], y: o.y, r: 1.3, name: "燈光情境", sub: "目前：日常辦公", btn: "💡 切換" }; it.act = function () { goal = (goal + 1) % 3; it.sub = "目前：" + MODES[goal][0]; it.btn = MODES[(goal + 1) % 3][4] + " 切換"; }; this.interacts.push(it);
    this.anims.push(function () { var M = MODES[goal], ch = 0; for (var k = 0; k < 3; k++) { var d = M[k + 1] - cur[k]; if (!d) continue; ch = 1; cur[k] = Math.abs(d) < 0.004 ? M[k + 1] : cur[k] + d * 0.06; } if (ch) apply(); });
    this.treeHall6G = { group: G, light: function (n) { goal = n; cur = MODES[n].slice(1, 4); apply(); } }; return G;
  };
})(window);
