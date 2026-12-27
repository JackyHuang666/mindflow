/*!
 * world-forest — 養生村後山森林高台的「森林花園」（2026-12-27，只有 GM）：石磚步道、木拱門、林緣果園 3 格、葡萄棚架 2 格、樹蔭花圃 3 格的位置
 *   走近（150 公尺）才建立、離開就釋放，由 world-garden.js 的 life() 呼叫 build／free；種植格本身也由 world-garden.js 建（plots）。
 *   座標：中心 AT 為原點，單位公尺，+x 往東、+z 往南；地面高度用 ctx.pcgLandY。景觀樹不在這裡種：使用者自己用 GM 佈置（2026-12-27 決定）。
 */
(function (w) {
  "use strict";
  var MW = w.MFWorld, d = w.document; if (!MW || new URLSearchParams(location.search).get("gm") !== "1") return;
  var PI = Math.PI, C = Math.cos, S = Math.sin, AT = { x: -122, z: -291 }, A = MW.forest = { x: AT.x, z: AT.z, plots: null };
  /* 種植格：地點（garden-data.js 的 envs）、位置、朝向（正面朝步道） */
  var PLOT = [["grove", -13, -7.6, 0], ["grove", -6.2, -8.2, 0], ["grove", 0.6, -7.6, 0], ["vine", 8, -7.4, 0], ["vine", 12.6, -7.4, 0], ["glade", 1.0, 6.4, PI], ["glade", -4.2, 6.9, PI], ["glade", -9.4, 6.4, PI]];
  /* 步道：從坡道頂往東進拱門，走到底 */
  var WAY = [[[-38, 2.6], [-31, 1.2], [-24, -0.4], [-17, -0.6], [-8, -0.8], [0, -0.8], [8, -0.6], [13.5, 0.2]]];
  function rnd(s) { return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

  A.build = function (W) {
    var T = w.THREE, ctx = W.ctx, Y = function (x, z) { return ctx.pcgLandY(AT.x + x, AT.z + z); }, r = rnd(41), g = new T.Group(), circ = [], i, j; g.name = "Forest"; g.position.set(AT.x, 0, AT.z); W.scene.add(g); A.group = g;
    var lin = function (h) { return new T.Color(h).convertSRGBToLinear(); }, mat = function (h, k) { return new T.MeshStandardMaterial({ color: lin(h), roughness: k || 0.9 }); };
    var W1 = mat("#a98a62"), W2 = mat("#8a6d4c"), parts = [[], []];
    var push = function (k, q, x, y, z, ry, rx, rz) { if (rz) q.rotateZ(rz); if (rx) q.rotateX(rx); if (ry) q.rotateY(ry); q.translate(x, y, z); parts[k].push(q); };
    var box = function (k, x, y, z, a, b, e, ry, rx, rz) { push(k, new T.BoxGeometry(a, b, e), x, y, z, ry, rx, rz); }, log = function (k, x, y, z, R, h, ry, rx, rz) { push(k, new T.CylinderGeometry(R * 0.92, R, h, 12), x, y, z, ry, rx, rz); };
    // ── 步道：石磚，交錯排列、貼著地面起伏 ──
    var pal = ["#a89c86", "#998d78", "#b3a791", "#8f8573", "#a1937c"], P = WAY[0], BL = 0.62, BW = 0.4, COL = 5, GAP = 0.03;
    var cur = new T.CatmullRomCurve3(P.map(function (q) { return new T.Vector3(q[0], 0, q[1]); })), len = cur.getLength(), rows = Math.floor(len / (BL + GAP)), brick = [], v = new T.Vector3(), tg;
    for (j = -1; j <= COL; j++) { var edge = j < 0 || j === COL, off = (j - (COL - 1) / 2) * (BW + GAP) * (edge ? 0.935 : 1); for (i = 0; i < rows; i++) { var u = Math.min(1, (i + 0.5 + (j & 1 ? 0.5 : 0)) / rows); cur.getPointAt(u, v); tg = cur.getTangentAt(u); var bx = v.x - tg.z * off, bz = v.z + tg.x * off; brick.push([bx, bz, Math.atan2(-tg.z, tg.x), edge, tg.x, tg.z]); } }
    brick = brick.concat(brick.map(function (q) { return [q[0], q[1], q[2], 2, q[4], q[5]]; }));      // 每塊磚底下各墊一塊深色的，填滿磚縫；分開墊才跟得上坡度
    [false, true, 2].forEach(function (E) {      // 路面磚、兩側較高較深的收邊磚
      var L = brick.filter(function (q) { return q[3] === E; }), geo = new T.BoxGeometry(E === 2 ? BL + 0.1 : BL, 0.12, E === 2 ? BW + 0.1 : E ? 0.2 : BW), m1 = mat("#ffffff", 0.95), q = new T.InstancedMesh(geo, m1, L.length), m = new T.Matrix4(), e = new T.Quaternion(), eu = new T.Euler(0, 0, 0, "YXZ"), one = new T.Vector3(1, 1, 1);
      L.forEach(function (s, h) { var ya = Y(s[0] - s[4] * 0.3, s[1] - s[5] * 0.3), yb = Y(s[0] + s[4] * 0.3, s[1] + s[5] * 0.3); eu.set(0, s[2], Math.atan2(yb - ya, 0.6)); m.compose(new T.Vector3(s[0], (ya + yb) / 2 - (E === 2 ? 0.035 : E ? -0.005 : 0.012) + (E === 2 ? 0 : (r() - 0.5) * 0.008), s[1]), e.setFromEuler(eu), one); q.setMatrixAt(h, m); var c = lin(pal[(r() * 5) | 0]); if (E) c.multiplyScalar(E === 2 ? 0.42 : 0.72); q.setColorAt(h, c); });
      q.receiveShadow = true; q.frustumCulled = false; g.add(q); });
    // ── 木拱門（西側入口）：兩根原木柱、弧形橫梁、招牌 ──
    var gx = -20.5, gz = -0.5, gy = Y(gx, gz); [-2.3, 2.3].forEach(function (u) { log(0, gx, gy + 1.65, gz + u, 0.17, 3.5); log(1, gx, gy + 0.12, gz + u, 0.27, 0.36); push(1, new T.CylinderGeometry(0.06, 0.06, 1.1, 8), gx, gy + 2.85, gz + u * 0.82, 0, u > 0 ? -0.8 : 0.8); circ.push([gx, gz + u, 0.32, 3]); });
    for (i = 0; i < 8; i++) { var t0 = -1 + i / 4, t1 = t0 + 0.25, za = t0 * 2.75, zb = t1 * 2.75, ya = 3.3 + (1 - t0 * t0) * 0.55, yb = 3.3 + (1 - t1 * t1) * 0.55; box(0, gx, gy + (ya + yb) / 2, gz + (za + zb) / 2, 0.22, 0.2, Math.hypot(zb - za, yb - ya) + 0.05, 0, -Math.atan2(yb - ya, zb - za)); }
    var sign = function (t, x, y, z, a, b, ry, two) { var cv = d.createElement("canvas"); cv.width = 512; cv.height = Math.round(512 * b / a); var q = cv.getContext("2d"), H = cv.height; q.fillStyle = "#8d6f50"; q.fillRect(0, 0, 512, H); q.strokeStyle = "rgba(60,38,18,.35)"; q.lineWidth = 3; for (var k = 1; k < 4; k++) { q.beginPath(); q.moveTo(0, H * k / 4); q.lineTo(512, H * k / 4 + 3); q.stroke(); } q.fillStyle = "#fff7e2"; q.font = "bold " + Math.min(H * 0.62, 480 / t.length) + "px sans-serif"; q.textAlign = "center"; q.textBaseline = "middle"; q.fillText(t, 256, H * 0.53); var tx = new T.CanvasTexture(cv); tx.encoding = T.sRGBEncoding; tx.anisotropy = 4; var m = new T.MeshLambertMaterial({ map: tx, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.38 }); (two ? [0, PI] : [0]).forEach(function (f) { var p = new T.Mesh(new T.PlaneGeometry(a, b), m), yy = ry + f; p.rotation.y = yy; p.position.set(x + S(yy) * 0.055, y, z + C(yy) * 0.055); g.add(p); }); box(1, x, y, z, a + 0.12, b + 0.12, 0.08, ry); };
    sign("森林花園", gx, gy + 3.05, gz, 2.5, 0.66, -PI / 2, true);
    // ── 分區小木牌 ──
    [["林緣果園", -16.4, -5.6, 0], ["葡萄棚架", 5.0, -5.6, 0], ["樹蔭花圃", 4.2, 4.6, PI]].forEach(function (q) { var y = Y(q[1], q[2]); box(1, q[1], y + 0.45, q[2] - C(q[3]) * 0.05, 0.1, 1.0, 0.08); sign(q[0], q[1], y + 1.0, q[2], 1.5, 0.42, q[3]); circ.push([q[1], q[2], 0.2, 1.2]); });
    parts.forEach(function (L, k) { var g1 = MW.forest.merge(T, L), m = new T.Mesh(g1, k ? W2 : W1); m.castShadow = m.receiveShadow = true; g.add(m); });
    // ── 種植格位置（world-garden.js 會建格子、土、棚架） ──
    A.plots = PLOT.map(function (p) { var h = -1e9; [[0, 0], [1.2, 0.9], [-1.2, 0.9], [1.2, -0.9], [-1.2, -0.9]].forEach(function (o) { h = Math.max(h, Y(p[1] + o[0], p[2] + o[1])); }); return { at: p[0], x: AT.x + p[1], y: h + 0.02, z: AT.z + p[2], yaw: p[3] }; });
    PLOT.forEach(function (p) { (p[0] === "grove" ? [[0, 1.2]] : p[0] === "vine" ? [[-0.85, 0.5], [0, 0.5], [0.85, 0.5]] : [[-0.7, 0.85], [0.7, 0.85]]).forEach(function (o) { circ.push([p[1] + o[0], p[2], o[1], 1.6]); }); });
    A.circ = circ.map(function (c) { return { x: AT.x + c[0], z: AT.z + c[1], r: c[2], base: Y(c[0], c[1]) - 1, top: Y(c[0], c[1]) + c[3] }; }); A.circ.forEach(function (c) { W.phys.circles.push(c); });
    A.ready = true; W.phys._cc = W.phys._pn = null;
  };
  /** 合併成一個 mesh（位置、法線） */
  A.merge = function (T, L) { var p = [], n = [], g = new T.BufferGeometry(); L.forEach(function (q) { var k = q.index ? q.toNonIndexed() : q; p = p.concat(Array.from(k.attributes.position.array)); n = n.concat(Array.from(k.attributes.normal.array)); if (k !== q) k.dispose(); q.dispose(); }); g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(n, 3)); return g; };
  A.free = function (W) {
    if (!A.group) return; var own = A.circ; A.ready = false; A.plots = null; W.scene.remove(A.group);
    A.group.traverse(function (m) { if (m.geometry) m.geometry.dispose(); if (m.isInstancedMesh) m.dispose(); if (m.material) { if (m.material.map) m.material.map.dispose(); m.material.dispose(); } }); A.group = null;
    W.phys.circles = W.phys.circles.filter(function (c) { return own.indexOf(c) < 0; }); W.phys._cc = W.phys._pn = null;
  };
})(window);
