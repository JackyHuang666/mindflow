/*!
 * MFWorld Tree Hall 2F・第 3、4 區 — 世界地圖牆、今日目標白板、書架、團隊工作站、品牌展示桌，2026-12-25
 *   c.treeHall2Team(H)：由 world-tree-hall2.js 呼叫，H＝該檔的座標與材質工具（at、toW、add、arc、std、bas、flip、tex…）。
 *   牆面內容（文字、連線地點、目標、便利貼）在 world-board.js（world、goals、brand），GM 可在遊戲內編輯。
 *   家具全部合併成四個網格（木作、單色件＝頂點色、螢幕、印刷品），一次繪製一種。
 *   座位座標系：原點＝椅子、+Z＝坐著面對的方向；桌上的東西都放在自己座位的 +Z 那一側。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld; if (!NS || !NS.Ctx || !NS.hallKit) return;
  var P = NS.Ctx.prototype, K = NS.hallKit, D = Math.PI / 180;
  var L = { map: [158, 206, 1.0], goals: [119, 147, 1.2], deskR: [13.0, 14.2], h: 0.76, desks: [[116.5, 149.5], [157, 207]], wallSeats: [123, 133, 143, 164, 175, 186, 197], islands: [[139, 8.7], [177, 8.7]], isl: [2.15, 0.78], brand: [90, 7.5, 2.4, 0.88] };

  P.treeHall2Team = function (H) {
    var THREE = this.THREE, self = this, low = H.low, o = H.o, W = H.W, at = H.at, toW = H.toW, V3 = THREE.Vector3, r = NS.util.rng(331), M4 = THREE.Matrix4, i;
    var inter = this.interacts || (this.interacts = []);
    // ── 合併工具：put(種類, 幾何, 矩陣, 顏色) ──
    var B = {}, nc = new THREE.Color(), put = function (kind, g, m, col) {
      var q = B[kind] || (B[kind] = { p: [], n: [], u: [], c: [] }); g = g.index ? g.toNonIndexed() : g.clone(); if (m) g.applyMatrix4(m);
      var a = g.attributes, k; for (k = 0; k < a.position.array.length; k++) { q.p.push(a.position.array[k]); q.n.push(a.normal.array[k]); } for (k = 0; k < a.uv.array.length; k++) q.u.push(a.uv.array[k]);
      if (col != null) { nc.set(col).convertSRGBToLinear(); for (k = 0; k < a.position.count; k++) q.c.push(nc.r, nc.g, nc.b); } g.dispose();
    };
    var T = function (x, y, z, ry, rx, rz) { var e = new THREE.Euler(rx || 0, ry || 0, rz || 0, "YXZ"); return new M4().makeRotationFromEuler(e).setPosition(x, y, z); }, mul = function (a, b) { return new M4().multiplyMatrices(a, b); };
    var seatM = function (deg, rr, turn) { var p = at(deg, rr, 0); return T(p.x, 0, p.z, deg * D + (turn || 0)); };
    var box = function (a, b, c) { return new THREE.BoxGeometry(a, b, c); }, cyl = function (a, b, h, n) { return new THREE.CylinderGeometry(a, b, h, low ? Math.min(8, n || 10) : n || 12); };

    // ── 1. 世界地圖牆：石材面板、上下燈帶、立體流光連線 ──
    var wall = function (id, q, pad, back) {   // 弧形面板＋背板＋燈帶；內容改了自動重畫
      var s = NS.Board.size(id), a0 = q[0], a1 = q[1], y = q[2], h = (a1 - a0) * D * (W - 0.24) * s[1] / s[0], c = document.createElement("canvas"); c.width = low ? s[0] / 2 : s[0]; c.height = Math.round(c.width * s[1] / s[0]); var t = H.tex(c);
      NS.Board.draw(id, c, null, true); NS.Board.onChange(id, function (d) { NS.Board.draw(id, c, d, true); t.needsUpdate = true; });
      H.arc(W - 0.2, a0 - pad, a1 + pad, y - pad * 0.24, h + pad * 0.48, back); H.arc(W - 0.24, a0, a1, y, h, H.std({ map: H.flip(t), side: THREE.BackSide, roughness: 0.75, envMapIntensity: 0.3, color: 0xb8b8b8, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.52 }));
      [y - pad * 0.24 - 0.03, y + h + pad * 0.24].forEach(function (yy) { H.arc(W - 0.19, a0 - pad, a1 + pad, yy, 0.04, H.ledM); }); return { a0: a0, a1: a1, y: y, h: h };
    };
    if (NS.Board) {
      var frameM = H.std({ color: 0x8a5d34, roughness: 0.5, side: THREE.BackSide, emissive: 0x3a2412, emissiveIntensity: 0.6 }), aluM = H.std({ color: 0xe9e6e0, roughness: 0.35, metalness: 0.4, side: THREE.BackSide, emissive: 0x8a8680, emissiveIntensity: 0.4 });
      var MW = wall("world", L.map, 0.5, frameM); wall("goals", L.goals, 0.45, aluM);
      var pc = document.createElement("canvas"); pc.width = 256; pc.height = 4; var pg = pc.getContext("2d"), gr = pg.createLinearGradient(0, 0, 256, 0); [[0, 0.55], [0.55, 0.55], [0.88, 1], [0.94, 1], [1, 0.55]].forEach(function (s) { gr.addColorStop(s[0], "rgba(255,255,255," + s[1] + ")"); }); pg.fillStyle = gr; pg.fillRect(0, 0, 256, 4);
      var pT = H.tex(pc); pT.wrapS = THREE.RepeatWrapping; var arcM = H.bas({ color: 0xf0920c, map: pT, transparent: true, depthWrite: false, side: THREE.DoubleSide }), arcs = H.add(new THREE.Mesh(new THREE.BufferGeometry(), arcM)); arcs.frustumCulled = false;
      var build = function (d) {   // 總部（第一列）→ 其他地點：沿牆面往上拱、往室內凸出的光帶
        var hb = NS.Board.hubs(d), ps = [], uv = [], ix = [], N = low ? 14 : 28, A = hb[0]; hb.slice(1).forEach(function (b, n) {
          var len = Math.hypot(b[0] - A[0], (b[1] - A[1]) * 0.43), P = function (t) { var u = A[0] + (b[0] - A[0]) * t, v = A[1] + (b[1] - A[1]) * t, s = Math.sin(Math.PI * t); return at(MW.a1 - u * (MW.a1 - MW.a0), W - 0.27 - s * Math.min(0.55, len * 1.1), MW.y + (1 - v) * MW.h + s * len * 2.4); };
          for (var k = 0; k <= N; k++) { var t = k / N, p = P(t), a = P(Math.max(0, t - 0.02)), c = P(Math.min(1, t + 0.02)), tan = c.sub(a).normalize(), nor = new V3(-p.x, 0, -p.z).normalize(), sd = new V3().crossVectors(tan, nor).multiplyScalar(0.022), q = ps.length / 3; ps.push(p.x + sd.x, p.y + sd.y, p.z + sd.z, p.x - sd.x, p.y - sd.y, p.z - sd.z); uv.push(t + n * 0.37, 0, t + n * 0.37, 1); if (k < N) ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } });
        var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(ps, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); arcs.geometry.dispose(); arcs.geometry = g; arcs.visible = ps.length > 0;
      }; build(NS.Board.get("world")); NS.Board.onChange("world", build); this.anims.push(function (t) { if (H.G.visible) pT.offset.x = -(t * 0.28 % 1); });
      [["world", 181.5, "全球市場地圖", "🌏 查看"], ["goals", 128, "今日目標白板", "📝 查看"]].forEach(function (q) { var p = toW(q[1], 11.5); inter.push({ x: p[0], z: p[1], y: o.y, r: 1.5, name: q[2], sub: NS.Board.isGM ? "GM 可以直接修改內容" : "靠近看看內容", btn: NS.Board.isGM ? "✏️ 編輯" : q[3], act: function () { NS.Board.isGM ? NS.Board.edit(q[0]) : NS.Board.view(q[0], self); } }); });
    }

    // ── 2. 白板上方的書架：層板、隔板、書、盆栽、收納盒 ──
    var SH = [4.45, 5.22, 5.99], S0 = 118.6, S1 = 147.4, BK = ["#8c3b2e", "#c98d3a", "#3f6a58", "#2f4a6b", "#d9cdb4", "#6b4a34", "#a5b58a"]; SH.concat([6.76]).forEach(function (y) { put("wood", K.sector(THREE, 14.0, 14.42, S0, S1, 0.05), T(0, y, 0)); });
    var pot = function (x, y, z, s, col) { put("solid", cyl(0.1 * s, 0.075 * s, 0.17 * s, 14), T(x, y + 0.085 * s, z), col || "#f1ede4"); H.bed(x, z, y + 0.15 * s, 0.3 * s); };
    for (i = 0; i <= 7; i++) { var dv = at(S0 + (S1 - S0) * i / 7, 14.21, 0); put("wood", box(0.04, 2.33, 0.4), T(dv.x, 5.62, dv.z, (S0 + (S1 - S0) * i / 7) * D)); }
    for (i = 0; i < 21; i++) { var sy = SH[i % 3] + 0.05, sd0 = S0 + (S1 - S0) * (Math.floor(i / 3) + 0.5) / 7, kd = (i * 5 + 2) % 4, sp = at(sd0, 14.18, 0);
      if (kd < 2) { for (var b = 0; b < (low ? 4 : 7); b++) { var bh = 0.3 + r() * 0.16, bp = at(sd0 - 1.1 + b * (low ? 0.5 : 0.28), 14.18, 0); put("solid", box(low ? 0.1 : 0.055, bh, 0.24), T(bp.x, sy + bh / 2, bp.z, sd0 * D, 0, b === 6 ? 0.16 : 0), BK[Math.floor(r() * 7)]); } if (kd) { var p1 = at(sd0 + 1.35, 14.18, 0); pot(p1.x, sy, p1.z, 0.9); } }
      else if (kd === 2) pot(sp.x, sy, sp.z, 1.5, i % 2 ? "#c9a27a" : "#f1ede4"); else { put("solid", box(0.44, 0.24, 0.28), T(sp.x, sy + 0.12, sp.z, sd0 * D), "#c49a68"); put("solid", box(0.26, 0.34, 0.03), T(sp.x, sy + 0.41, sp.z, sd0 * D, 0.12), "#efe6d4"); } }

    // ── 3. 桌子：靠牆弧形長桌（內緣自然起伏）＋兩張原木中島桌 ──
    var slab = function (shape, y, m) { [[0.055, 0, "wood", null], [0.05, -0.05, "solid", "#6b4426"]].forEach(function (q) { var g = new THREE.ExtrudeGeometry(shape, { depth: q[0], bevelEnabled: !low, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1, curveSegments: 1 }); g.rotateX(-Math.PI / 2); var u = g.attributes.uv; for (var n = 0; n < u.count; n++) u.setXY(n, u.getX(n) * 0.42, u.getY(n) * 0.42); put(q[2], g, mul(m || new M4(), T(0, y + q[1], 0)), q[3]); }); };   // 上層木面、下層深色樹皮邊
    L.desks.forEach(function (q, n) {
      var s = new THREE.Shape(), a, f, rr, N = Math.round((q[1] - q[0]) / 1.2); for (a = 0; a <= N; a++) { f = (q[0] + (q[1] - q[0]) * a / N) * D; s[a ? "lineTo" : "moveTo"](Math.sin(f) * L.deskR[1], -Math.cos(f) * L.deskR[1]); }
      for (a = N; a >= 0; a--) { f = (q[0] + (q[1] - q[0]) * a / N) * D; rr = L.deskR[0] + Math.sin(a * 0.55 + n) * 0.05 + Math.sin(a * 1.3) * 0.025; s.lineTo(Math.sin(f) * rr, -Math.cos(f) * rr); } slab(s, L.h);
      put("wood", K.sector(THREE, 13.95, 14.0, q[0] + 0.5, q[1] - 0.5, 0.7), T(0, 0.02, 0)); for (a = 0, N = Math.round((q[1] - q[0]) / 10); a <= N; a++) { f = q[0] + 0.7 + (q[1] - q[0] - 1.4) * a / N; var lp = at(f, 13.6, 0); put("wood", box(0.06, 0.7, 0.8), T(lp.x, 0.36, lp.z, f * D)); }
      for (f = q[0]; f < q[1]; f += 5.5) { var e = Math.min(5.5, q[1] - f), cp = toW(f + e / 2, 13.62); self.phys.addBoxObstacle(cp[0], cp[1], 2 * 13.6 * Math.sin(e / 2 * D) + 0.05, 1.2, (f + e / 2) * D + o.rot, o.y - 0.2, o.y + L.h + 0.05); } });
    var IA = L.isl[0], IB = L.isl[1], table = function (q, n, IA, IB) {   // 原木桌（q＝[角度, 半徑]，IA／IB＝半長／半寬）＋碰撞
      var s = new THREE.Shape(), N = low ? 7 : 14, m = seatM(q[0], q[1]), ts = [], qd = [0]; for (var a = 1; a < N; a++) { qd.push(a / N * 1.5708, Math.acos(Math.pow(a / N, 2.38))); } qd.sort(function (x, y) { return x - y; });   // 角落與長邊都要夠密，桌緣才平滑
      [0, 1, 2, 3].forEach(function (k) { var l = k % 2 ? qd.slice(1).map(function (v) { return 1.5708 - v; }).reverse() : qd; if (k % 2) l.unshift(0); l.forEach(function (v) { ts.push(k * 1.5708 + v); }); });
      for (a = 0; a < ts.length; a++) { var t = ts[a], c = Math.cos(t), v = Math.sin(t), x = IA * Math.sign(c) * Math.pow(Math.abs(c), 0.42), y = IB * Math.sign(v) * Math.pow(Math.abs(v), 0.42) * (1 + 0.07 * Math.sin(x * 2.1 + n * 2) + 0.03 * Math.sin(x * 5 + n)); s[a ? "lineTo" : "moveTo"](x, y); } s.closePath(); slab(s, L.h, m);
      [-1, 1].forEach(function (d) { put("wood", box(0.5, 0.69, 0.9), mul(m, T(d * (IA - 0.7), 0.35, 0))); if (!low) [0.18, 0.42].forEach(function (y) { put("solid", box(0.012, 0.018, 0.4), mul(m, T(d * (IA - 0.7) - d * 0.255, y, 0)), "#3a2818"); }); }); put("wood", box(2.6, 0.08, 0.3), mul(m, T(0, 0.3, 0)));
      var p = toW(q[0], q[1]); self.phys.addBoxObstacle(p[0], p[1], IA * 2, IB * 2, q[0] * D + o.rot, o.y - 0.2, o.y + L.h + 0.05); return m;
    };
    L.islands.forEach(function (q, n) { var m = table(q, n, IA, IB);
      put("solid", new THREE.CylinderGeometry(0.075, 0.075, 0.62, 3), mul(m, T(0, L.h + 0.09, -0.12, 0, 0, Math.PI / 2)), "#5a3a20"); });

    // ── 4. 椅子（白框、綠網背與坐墊）、螢幕、筆電、桌上小物 ──
    var bend = function (g) { var p = g.attributes.position; for (var n = 0; n < p.count; n++) { var x = p.getX(n), y = p.getY(n); p.setZ(n, p.getZ(n) + x * x * 0.75 - 0.05 * Math.cos((y - 0.05) * 5)); } g.computeVertexNormals(); return g; };
    var rs = function (a, b, c) { var s = new THREE.Shape(); s.moveTo(-a + c, -b); s.lineTo(a - c, -b); s.quadraticCurveTo(a, -b, a, -b + c); s.lineTo(a, b - c); s.quadraticCurveTo(a, b, a - c, b); s.lineTo(-a + c, b); s.quadraticCurveTo(-a, b, -a, b - c); s.lineTo(-a, -b + c); s.quadraticCurveTo(-a, -b, -a + c, -b); return s; };
    var seatG = new THREE.ExtrudeGeometry(rs(0.23, 0.22, 0.09), { depth: 0.04, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.018, bevelSegments: low ? 1 : 2, curveSegments: low ? 2 : 4 }); seatG.rotateX(-Math.PI / 2); var backG = bend(box(0.44, 0.58, 0.022).index ? new THREE.BoxGeometry(0.44, 0.58, 0.022, low ? 3 : 6, low ? 2 : 5, 1) : null);
    var ringP = rs(0.235, 0.305, 0.1).getPoints(low ? 2 : 4).map(function (q) { return new V3(q.x, q.y, q.x * q.x * 0.75 - 0.05 * Math.cos((q.y - 0.05) * 5)); }); ringP.pop(); var ringG = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ringP, true, "catmullrom", 0.2), low ? 16 : 36, 0.019, low ? 4 : 6, true);
    var GREEN = "#9cb83c", MESH = "#a9bd6a", WHITE = "#f4f3ef", DARK = "#23262b";
    var chair = function (m) {
      var P = function (g, x, y, z, ry, rx, rz, c) { put("solid", g, mul(m, T(x, y, z, ry, rx, rz)), c); }; P(seatG, 0, 0.45, 0, 0, 0, 0, GREEN); P(backG, 0, 0.9, -0.25, 0, -0.14, 0, MESH); P(ringG, 0, 0.9, -0.25, 0, -0.14, 0, WHITE);
      P(box(0.07, 0.36, 0.03), 0, 0.6, -0.27, 0, -0.1, 0, WHITE); P(box(0.2, 0.04, 0.3), 0, 0.42, -0.06, 0, 0, 0, WHITE); P(cyl(0.028, 0.028, 0.3, 8), 0, 0.27, 0, 0, 0, 0, "#b9bcc0");
      [-1, 1].forEach(function (s) { P(box(0.04, 0.24, 0.05), s * 0.285, 0.55, -0.02, 0, 0.12, 0, WHITE); P(box(0.075, 0.03, 0.27), s * 0.285, 0.675, 0.03, 0, 0, 0, WHITE); P(box(0.12, 0.03, 0.05), s * 0.24, 0.43, -0.02, 0, 0, 0, WHITE); });
      for (var k = 0; k < 5; k++) { var a = k * 1.2566; P(box(0.045, 0.035, 0.29), Math.sin(a) * 0.15, 0.1, Math.cos(a) * 0.15, a, 0.1, 0, WHITE); if (!low) P(new THREE.SphereGeometry(0.035, 6, 5), Math.sin(a) * 0.29, 0.036, Math.cos(a) * 0.29, 0, 0, 0, DARK); }
    };
    // 螢幕圖集：0 長條圖、1 折線圖、2 地圖與佔比、3 桌牌
    var ac = document.createElement("canvas"); ac.width = low ? 512 : 1024; ac.height = ac.width * 0.625; var g = ac.getContext("2d"), S = ac.width / 1024; g.scale(S, S); [[0, 0], [512, 0], [0, 320]].forEach(function (q, n) {
      g.save(); g.translate(q[0], q[1]); var bg = g.createLinearGradient(0, 0, 0, 320); bg.addColorStop(0, "#122a48"); bg.addColorStop(1, "#0a1626"); g.fillStyle = bg; g.fillRect(0, 0, 512, 320); g.fillStyle = "#f6d98c"; g.font = "700 26px " + K.SANS; g.fillText(["市場開發進度", "品牌聲量趨勢", "全球據點"][n], 24, 42); var k;
      if (n === 0) for (k = 0; k < 9; k++) { var h = 50 + (k * 37 % 60) + k * 13; g.fillStyle = k % 3 === 2 ? "#f0b24a" : "#4aa8ea"; g.fillRect(34 + k * 51, 290 - h, 32, h); }
      else if (n === 1) [["#4be08c", 0], ["#f0b24a", 50]].forEach(function (c) { g.strokeStyle = c[0]; g.lineWidth = 5; g.beginPath(); for (k = 0; k < 9; k++) g[k ? "lineTo" : "moveTo"](30 + k * 56, 250 - k * 16 + ((k * 53 + c[1]) % 46) - c[1] * 0.4); g.stroke(); });
      else if (NS.Board) { g.fillStyle = "#d9a552"; NS.Board.land(g, 20, 66, 472 / 360); g.fill(); }
      g.restore(); }); g.fillStyle = "#5a3a20"; g.fillRect(512, 320, 512, 320); g.fillStyle = "#f6d98c"; g.font = "800 58px " + K.SANS; g.textAlign = "center"; g.fillText("市場開發團隊", 768, 420, 470); g.font = "600 28px " + K.SANS; g.fillText("MARKET DEVELOPMENT TEAM", 768, 468, 470);
    var CELL = [[0, 1, 0.5, 0.5], [0.5, 1, 1, 0.5], [0, 0.5, 0.5, 0], [0.52, 0.42, 0.98, 0.24]], scr = function (a, b, n, m) { var q = new THREE.PlaneGeometry(a, b), u = q.attributes.uv, c = CELL[n]; for (var k = 0; k < 4; k++) u.setXY(k, u.getX(k) ? c[2] : c[0], u.getY(k) ? c[1] : c[3]); put("screen", q, m); };
    var laptop = function (m, x, z, n, ry) { var q = mul(m, T(x, L.h + 0.07, z, ry || 0)); put("solid", box(0.36, 0.016, 0.24), q, "#c9ccd1"); put("solid", box(0.3, 0.004, 0.11), mul(q, T(0, 0.01, 0.03)), DARK); var s = mul(q, T(0, 0.125, 0.165, 0, 0.3)); put("solid", box(0.36, 0.235, 0.01), s, "#3a3e45"); scr(0.34, 0.213, n, mul(s, T(0, 0, -0.007, Math.PI))); };
    var monitor = function (m, x, z, n, ry) { var q = mul(m, T(x, L.h + 0.06, z, ry)); put("solid", box(0.2, 0.012, 0.16), q, "#d8dade"); put("solid", box(0.05, 0.2, 0.02), mul(q, T(0, 0.1, 0.05)), "#d8dade"); var s = mul(q, T(0, 0.36, 0.03, 0, 0.05)); put("solid", box(0.62, 0.39, 0.025), s, "#1b1e23"); scr(0.59, 0.362, n, mul(s, T(0, 0, -0.014, Math.PI))); };
    var extras = function (m, n) { var y = L.h + 0.065; put("solid", box(0.22, 0.006, 0.3), mul(m, T(0.36, y, 0.72, 0.2)), n % 2 ? "#fbfaf5" : "#e8e2d2"); if (n % 2) put("solid", cyl(0.04, 0.035, 0.095, 12), mul(m, T(-0.36, y + 0.045, 0.7)), n % 3 ? "#f4f1ea" : "#c9803a"); else if (!low) { put("solid", cyl(0.042, 0.042, 0.11, 10), mul(m, T(-0.38, y + 0.055, 0.84)), "#9a6236"); [-1, 0, 1].forEach(function (k) { put("solid", cyl(0.005, 0.005, 0.17, 4), mul(m, T(-0.38 + k * 0.015, y + 0.12, 0.84, 0, 0, k * 0.12)), ["#e0b050", "#3f6a58", "#c4583a"][k + 1]); }); } };
    var sit = function (deg, rr, turn, lx, name) {   // 座位＋「坐下」
      var m = mul(seatM(deg, rr, turn), T(lx || 0, 0, 0)), e = m.elements, q = [o.x + e[12] * Math.cos(o.rot) + e[14] * Math.sin(o.rot), o.z - e[12] * Math.sin(o.rot) + e[14] * Math.cos(o.rot)]; chair(m); var it = { x: q[0], z: q[1], y: o.y, r: 0.75, name: name, sub: "營運市場中心", btn: "🪑 坐下" };
      it.act = function () { self.requestSit && self.requestSit({ x: q[0], z: q[1], y: o.y, yaw: deg * D + (turn || 0) + o.rot, chair: "office_mesh", back: 0.7, it: it }); }; inter.push(it); return m;
    };
    L.wallSeats.forEach(function (d, n) { var m = sit(d, 12.52, 0, 0, "市場開發工作站"); laptop(m, 0, 0.76, n % 3); extras(m, n); if (n % 2 === 0) { var p = at(d + 4.4, 13.75, 0); pot(p.x, L.h + 0.06, p.z, 1.15, n % 4 ? "#c9a27a" : "#f1ede4"); } });
    L.islands.forEach(function (q, n) { [[-0.95, 0], [0.95, 0], [-0.95, 1], [0.95, 1]].forEach(function (s, k) { var m = sit(q[0], q[1] + (s[1] ? 1.2 : -1.2), s[1] ? Math.PI : 0, s[0], "團隊討論桌"); if (k === n) { monitor(m, -0.33, 0.98, 0, -0.14); monitor(m, 0.33, 0.98, 1, 0.14); put("solid", box(0.42, 0.014, 0.13), mul(m, T(0, L.h + 0.07, 0.62)), "#eceded"); put("solid", box(0.06, 0.02, 0.1), mul(m, T(0.31, L.h + 0.07, 0.62)), "#f7f7f7"); } else { laptop(m, 0, 0.72, (k + n) % 3); extras(m, k + n); } });
      var m0 = seatM(q[0], q[1]), sg = mul(m0, T(0, L.h + 0.1, -0.172, Math.PI, 0)); scr(0.56, 0.1, 3, mul(m0, T(0, L.h + 0.098, -0.168, Math.PI, 0))); var pp = new V3(0, 0, 0.1).applyMatrix4(m0); pot(pp.x, L.h + 0.06, pp.z, 1.25);
      [-1, 1].forEach(function (d) { var f = new V3(d * (IA + 0.42), 0, 0.2 * d).applyMatrix4(m0); if ((n ? 1 : -1) === d) { pot(f.x, 0.01, f.z, 2.6, "#d9cbb2"); var fw = toW(Math.atan2(f.x, f.z) / D, Math.hypot(f.x, f.z)); self.phys.addCircleObstacle(fw[0], fw[1], 0.28, o.y - 0.2, o.y + 1); } }); });

    // ── 5. 第 4 區：品牌展示桌（光梯與巨樹之間；東西都朝光梯方向，訪客一出來就看得到） ──
    if (NS.Board) {
      var bm = table(L.brand, 3, L.brand[2], L.brand[3]).multiply(T(0, 0, 0, Math.PI)), TY = L.h + 0.067, CE = NS.Board.cells, bs = NS.Board.size("brand");   // bm：+Z 朝巨樹、訪客站在 −Z 側，訪客的左手邊＝+X
      var prt = function (k, a, b, m) { var g = new THREE.PlaneGeometry(a, b), u = g.attributes.uv, c = CE[k]; for (var n = 0; n < 4; n++) u.setXY(n, (c[0] + u.getX(n) * c[2]) / bs[0], 1 - (c[1] + (1 - u.getY(n)) * c[3]) / bs[1]); put("print", g, mul(m, T(0, 0, 0, Math.PI))); };
      var B4 = function (a, b, c, x, y, z, ry, col, rx) { put("solid", box(a, b, c), mul(bm, T(x, y, z, ry, rx || 0)), col); };
      var stand = function (k, a, b, x, z, ry) { var m = mul(bm, T(x, TY + b / 2 * 0.98 + 0.01, z, ry, 0.16)); put("solid", box(a + 0.03, b + 0.03, 0.014), m, "#4a3220"); prt(k, a, b, mul(m, T(0, 0, -0.009))); put("solid", box(0.05, b * 0.9, 0.012), mul(bm, mul(T(x, 0, z, ry), T(0, TY + b * 0.43, 0.17, 0, -0.28))), "#4a3220"); };
      var flat = function (k, a, b, h, x, z, ry, col, n) { for (var j = 0; j < (n || 1); j++) { var yy = TY + j * (h + 0.003), jr = ry + (n > 1 ? Math.sin(j * 2.3) * 0.07 : 0); B4(a, h, b, x, yy + h / 2, z, jr, col); if (n > 1) B4(a - 0.006, h * 0.72, b + 0.002, x, yy + h / 2, z, jr, "#f6f1e4"); if (j === (n || 1) - 1) prt(k, a, b, mul(bm, T(x, yy + h + 0.002, z, jr, Math.PI / 2))); } };
      stand("poster", 0.48, 0.64, 1.72, 0.3, 0.2); stand("co", 0.39, 0.52, 0.78, 0.38, 0.06);
      flat("guide", 0.52, 0.39, 0.022, -0.78, -0.42, -0.1, "#17181b"); flat("report", 0.46, 0.345, 0.028, -1.5, -0.34, 0.12, "#e9e0cc", 4);
      ["#2a2320", "#7a4a2a", "#1f3448", "#c9a05a"].forEach(function (c, n) { B4(0.36 - n * 0.015, 0.03, 0.26, 1.2, TY + 0.015 + n * 0.032, 0.32, 0.12 + Math.sin(n * 2) * 0.12, c); });
      B4(0.3, 0.018, 0.22, 0.02, TY + 0.009, -0.5, 0.14, "#1b1c20"); B4(0.03, 0.02, 0.22, 0.13, TY + 0.01, -0.516, 0.14, "#c99a4a");   // 黑色筆記本
      var tb = mul(bm, T(0.9, TY + 0.075, -0.36, 0.12, 0.95)); put("solid", box(0.3, 0.21, 0.012), tb, "#23262b"); prt("tablet", 0.282, 0.19, mul(tb, T(0, 0, -0.008))); B4(0.2, 0.05, 0.05, 0.9, TY + 0.025, -0.3, 0.12, "#8a5d34");   // 平板＋木座
      var lt = mul(bm, T(-0.12, 0, 0.12, -0.06)); put("solid", box(0.42, 0.018, 0.28), mul(lt, T(0, TY + 0.009, 0)), "#c9ccd1"); put("solid", box(0.36, 0.004, 0.13), mul(lt, T(0, TY + 0.02, 0.03)), DARK); var ls = mul(lt, T(0, TY + 0.15, 0.185, 0, 0.28)); put("solid", box(0.42, 0.285, 0.01), ls, "#3a3e45"); prt("laptop", 0.4, 0.2625, mul(ls, T(0, 0, -0.007)));
      [[0.4, 0.42, "#c9803a"], [-0.62, 0.1, "#f4f1ea"], [1.42, -0.42, "#f4f1ea"]].forEach(function (q, n) { put("solid", cyl(0.045, 0.04, 0.1, 14), mul(bm, T(q[0], TY + 0.05, q[1])), q[2]); if (!low) put("solid", new THREE.TorusGeometry(0.028, 0.007, 5, 10), mul(bm, T(q[0] - 0.052, TY + 0.052, q[1])), q[2]); if (!n) [-1, 0, 1].forEach(function (k) { put("solid", cyl(0.005, 0.005, 0.18, 4), mul(bm, T(q[0] + k * 0.014, TY + 0.13, q[1], 0, 0, k * 0.12)), ["#e0b050", "#3f6a58", "#c4583a"][k + 1]); }); });
      [[2.12, 0.05, 1.2, "#f1ede4"], [-0.62, 0.45, 1.25, "#c9a27a"], [-1.75, 0.36, 1.2, "#f1ede4"]].forEach(function (q) { var v = new V3(q[0], 0, q[1]).applyMatrix4(bm); pot(v.x, TY, v.z, q[2], q[3]); });
      [-1, 1].forEach(function (d) { var v = new V3(d * (L.brand[2] + 0.45), 0, 0.25).applyMatrix4(bm), fw = toW(Math.atan2(v.x, v.z) / D, Math.hypot(v.x, v.z)); pot(v.x, 0.01, v.z, 2.6, "#d9cbb2"); self.phys.addCircleObstacle(fw[0], fw[1], 0.28, o.y - 0.2, o.y + 1); });
      var bc4 = document.createElement("canvas"); bc4.width = low ? 800 : 1600; bc4.height = bc4.width * bs[1] / bs[0]; var bT4 = H.tex(bc4), re4 = function (d) { NS.Board.draw("brand", bc4, d); bT4.needsUpdate = true; }; re4(); K.onLogo(function () { re4(); }); NS.Board.onChange("brand", re4);
      var p4 = toW(L.brand[0], 9.1); inter.push({ x: p4[0], z: p4[1], y: o.y, r: 1.5, name: "品牌展示桌", sub: NS.Board.isGM ? "GM 可以直接修改內容" : "品牌指南・共創計畫・市場報告", btn: NS.Board.isGM ? "✏️ 編輯" : "📖 翻閱", act: function () { NS.Board.isGM ? NS.Board.edit("brand") : NS.Board.view("brand", self); } });
    }

    // ── 6. 合併輸出 ──
    var MT = { wood: H.woodM(1, 1, { emissiveIntensity: 0.2, envMapIntensity: 0.35 }), solid: H.std({ vertexColors: true, roughness: 0.6, metalness: 0.02, envMapIntensity: 0.5 }), screen: H.bas({ map: H.tex(ac), color: 0xe0e0e0 }), print: bT4 && H.std({ map: bT4, roughness: 0.55, envMapIntensity: 0.35, color: 0xb8b8b8, emissiveMap: bT4, emissive: 0xffffff, emissiveIntensity: 0.45 }) };
    Object.keys(B).forEach(function (k) { var q = B[k], g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(q.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(q.n, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(q.u, 2)); if (q.c.length) g.setAttribute("color", new THREE.Float32BufferAttribute(q.c, 3)); H.add(new THREE.Mesh(g, MT[k])).name = "team-" + k; });
  };
})(window);
