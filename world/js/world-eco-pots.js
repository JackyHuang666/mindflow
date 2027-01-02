/*!
 * MFWorld 花盆 10 款 — 在其他 world-eco-*.js 之後載入；給 GM 佈置模式的植物配盆（world-layout.js）
 *   單位尺寸：盆口半徑 1、底部在 0；實際大小由佈置模式依植物算。全部用頂點色，和其他植栽共用同一個材質，不用貼圖。
 *   MFWorld.eco.pots[代號] = { id, name, soil 盆土高度, w 盆身最大半徑 }；新增一款：加一筆 POT，並重跑 tools/pots/tris.js，再用 tools/pots/view.html?thumb=1 重拍縮圖
 */
(function (w) {
  "use strict";
  var E = w.MFWorld && w.MFWorld.eco; if (!E) return; var K = E.kit, pal = K.pal, mix3 = K.mix3, norm = K.norm, TAU = Math.PI * 2;
  E.TRI_LIMIT.pot = 400;
  function dim(c, k) { return [c[0] * k, c[1] * k, c[2] * k]; }
  /** 圓盆：profile [[半徑, 高]…] 由底往上、翻過盆口往內；col(t 高度比例, 第幾圈, 角度) */
  function round(M, P, n, col, H) {
    var R = [], i, j; for (i = 0; i < P.length; i++) {
      var a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], nr = b[1] - a[1], ny = -(b[0] - a[0]), ring = [];
      for (j = 0; j < n; j++) { var t = j / n * TAU, c = Math.cos(t), s = Math.sin(t); ring.push(M.v([c * P[i][0], P[i][1], s * P[i][0]], [c * nr, ny, s * nr], col(P[i][1] / H, i, t), 0, 0)); } R.push(ring);
    }
    for (i = 0; i + 1 < R.length; i++) for (j = 0; j < n; j++) { var k = (j + 1) % n; M.t(R[i][j], R[i + 1][j], R[i + 1][k]); M.t(R[i][j], R[i + 1][k], R[i][k]); }
  }
  function soil(M, r, y, n, rz) { var c = pal(w.THREE, ["#3a2a1c", "#4d3a28"]), o = M.v([0, y + 0.03, 0], [0, 1, 0], c[1], 0, 0), q = [], j; for (j = 0; j < n; j++) { var t = (j + (n === 4 ? 0.5 : 0)) / n * TAU, f = n === 4 ? Math.SQRT2 : 1; q.push(M.v([Math.cos(t) * r * f, y, Math.sin(t) * (rz || r) * f], [0, 1, 0], c[0], 0, 0)); } for (j = 0; j < n; j++) M.t(o, q[(j + 1) % n], q[j]); }
  function quad(M, a, b, c, d, n, c0, c1) { var i = [M.v(a, n, c0, 0, 0), M.v(b, n, c0, 0, 0), M.v(c, n, c1, 0, 0), M.v(d, n, c1, 0, 0)]; M.t(i[0], i[1], i[2]); M.t(i[0], i[2], i[3]); }
  /** 方盒：中心 x、z，底 y0、頂 y1，半寬 a、半深 b，底部縮成 k 倍 */
  function box(M, x, y0, z, y1, a, b, k, c0, c1, top) {
    [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(function (d) { var ex = d[0] ? a : 0, ez = d[1] ? b : 0, u = d[0] ? b : a, tx = -d[1], tz = d[0], P = function (s, y, f) { return [x + (d[0] * ex + tx * u * s) * f, y, z + (d[1] * ez + tz * u * s) * f]; }; quad(M, P(1, y0, k), P(-1, y0, k), P(-1, y1, 1), P(1, y1, 1), norm([d[0], 0.06, d[1]]), c0, c1); });
    if (top) quad(M, [x - a, y1, z + b], [x + a, y1, z + b], [x + a, y1, z - b], [x - a, y1, z - b], [0, 1, 0], c1, c1);
  }
  /** 方盆盆口：外框平面＋內壁 */
  function rim(M, y, a, b, ia, ib, yi, c, ci) {
    [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(function (d) { var P = function (s, A, B, yy) { return [d[0] * A - d[1] * s * A, yy, d[1] * B + d[0] * s * B]; }; quad(M, P(1, a, b, y), P(-1, a, b, y), P(-1, ia, ib, y), P(1, ia, ib, y), [0, 1, 0], c, c); quad(M, P(1, ia, ib, y), P(-1, ia, ib, y), P(-1, ia, ib, yi), P(1, ia, ib, yi), [-d[0], 0.2, -d[1]], ci, dim(ci, 0.6)); });
  }
  var N = [23, 14, 8];
  var BOWL = [[0.5, 0], [0.8, 0.18], [0.97, 0.46], [1, 0.74], [0.93, 1.06], [0.8, 1.32], [0.74, 1.38], [0.68, 1.34], [0.68, 1.2]];
  function bowl(c0, c1, c2) { return function (M, T, l) { var c = pal(T, [c0, c1, c2]); round(M, l > 1 ? [BOWL[0], BOWL[2], BOWL[4], BOWL[6], BOWL[8]] : BOWL, N[l], function (t, i) { return i > 6 ? dim(c[2], 0.7) : t < 0.5 ? mix3(c[0], c[1], t * 2) : mix3(c[1], c[2], t * 2 - 1); }, 1.38); soil(M, 0.69, 1.22, N[l]); }; }
  var POT = {
    white: ["白色圓盆", 1.22, 1, bowl("#d9d3c8", "#f4f0e8", "#fffdf8")],
    pink: ["粉彩圓盆", 1.22, 1, bowl("#b9635c", "#dd948a", "#f3c3b2")],
    terra: ["紅陶盆", 1.38, 1.06, function (M, T, l) {
      var c = pal(T, ["#8e4a30", "#bd6c46", "#d58a62"]); round(M, [[0.62, 0], [0.9, 1.12], [0.92, 1.16], [1.06, 1.18], [1.06, 1.5], [0.94, 1.52], [0.9, 1.36]], N[l], function (t, i, a) { return i === 2 ? dim(c[0], 0.75) : i > 5 ? dim(c[0], 0.6) : mix3(c[0], i > 2 ? c[2] : c[1], Math.min(1, t * 1.1 + 0.08 * Math.sin(a * 3 + i))); }, 1.52); soil(M, 0.91, 1.38, N[l]); }],
    celadon: ["青瓷鼓盆", 1.3, 1.12, function (M, T, l) {
      var c = pal(T, ["#2f6a60", "#6aa896", "#b4dccb", "#9a6c40"]); round(M, [[0.66, 0], [0.7, 0.1], [0.98, 0.34], [1.12, 0.7], [1.04, 1.06], [0.86, 1.3], [0.9, 1.42], [0.8, 1.43], [0.76, 1.28]], N[l], function (t, i) { return i === 0 ? c[3] : i === 6 || i === 7 ? c[2] : i === 8 ? c[0] : mix3(c[0], c[2], 0.15 + Math.pow(t, 1.3) * 0.75); }, 1.43); soil(M, 0.77, 1.3, N[l]); }],
    black: ["黑金高盆", 1.95, 1, function (M, T, l) {
      var c = pal(T, ["#1e1f22", "#3b3d42", "#d9b25f"]); round(M, [[0.7, 0], [0.74, 0.03], [0.98, 1.86], [0.985, 1.9], [1, 1.9], [1, 2.06], [0.9, 2.08], [0.88, 1.93]], N[l], function (t, i) { return i === 4 || i === 5 || i === 6 ? c[2] : i === 7 ? dim(c[0], 0.6) : mix3(c[0], c[1], t); }, 2.08); soil(M, 0.89, 1.95, N[l]); }],
    basket: ["藤編籃", 1.22, 1.06, function (M, T, l) {
      var c = pal(T, ["#9c6c3a", "#b98a52", "#cfa56c", "#4a2f16"]), P = [[0.78, 0], [0.96, 0.24], [1.05, 0.5], [1.06, 0.76], [1, 1.02], [0.94, 1.26]], n = [26, 14, 8][l], i, j;      // 一格一色：上下交錯成編織紋
      for (i = 0; i + 1 < P.length; i++) for (j = 0; j < n; j++) { var a = j / n * TAU, b = (j + 1) / n * TAU, on = (i + j) % 2, p = function (t, q, k) { return [Math.cos(t) * q[0] * k, q[1], Math.sin(t) * q[0] * k]; }, na = norm([Math.cos((a + b) / 2), on ? 0.35 : -0.15, Math.sin((a + b) / 2)]); quad(M, p(b, P[i], 1), p(a, P[i], 1), p(a, P[i + 1], 1), p(b, P[i + 1], 1), na, on ? c[1] : c[0], on ? c[2] : c[1]); }
      round(M, [[0.97, 1.24], [1.01, 1.33], [0.88, 1.33], [0.86, 1.22]], [14, 12, 8][l], function (t, i2) { return i2 > 2 ? c[3] : c[2]; }, 1.33); soil(M, 0.87, 1.24, [14, 12, 8][l]); }],
    stand: ["木腳架圓盆", 2.0, 1, function (M, T, l) {
      var c = pal(T, ["#e9e3d6", "#faf6ec", "#8a5a34", "#b98254"]), j; round(M, [[0.84, 0.8], [0.95, 0.84], [1, 1.2], [1, 2.05], [0.96, 2.12], [0.88, 2.12], [0.87, 1.98]], N[l], function (t, i) { return i === 6 ? dim(c[0], 0.6) : mix3(c[0], c[1], t); }, 2.12); soil(M, 0.88, 2.0, N[l]);
      for (j = 0; j < 4; j++) { var t = j * TAU / 4 + 0.785; box(M, Math.cos(t) * 0.98, 0, Math.sin(t) * 0.98, 1.5, 0.1, 0.1, 1, c[2], c[3], true); } if (l < 2) { box(M, 0, 0.66, 0, 0.8, 0.98, 0.09, 1, c[2], c[3], true); box(M, 0, 0.66, 0, 0.8, 0.09, 0.98, 1, c[2], c[3], true); } }],
    concrete: ["清水模方盆", 1.5, 1, function (M, T, l) { var c = pal(T, ["#8d8a84", "#bdb9b1", "#cfcbc3"]); box(M, 0, 0, 0, 1.66, 1, 1, 0.8, c[0], c[1]); rim(M, 1.66, 1, 1, 0.86, 0.86, 1.46, c[2], c[0]); soil(M, 0.87, 1.5, 4); }],
    wood: ["原木方盆", 1.36, 1.05, function (M, T, l) {
      var c = pal(T, ["#7a4f2c", "#b07a48", "#c99660", "#4a2f1a"]), n = [5, 3, 1][l], j; box(M, 0, 0.1, 0, 1.4, 0.93, 0.93, 1, c[3], c[3]);
      [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(function (d, q) { for (j = 0; j < n; j++) { var a = (j + 0.05) / n * 2 - 1, b = (j + 0.95) / n * 2 - 1, tx = -d[1], tz = d[0], P = function (s, y) { return [d[0] + tx * s * 0.96, y, d[1] + tz * s * 0.96]; }, k = 0.86 + 0.28 * ((j * 7 + q * 3) % 5) / 5; quad(M, P(b, 0.12), P(a, 0.12), P(a, 1.44), P(b, 1.44), [d[0], 0.05, d[1]], dim(c[0], k), dim(c[1], k)); } });
      rim(M, 1.5, 1.05, 1.05, 0.84, 0.84, 1.3, c[2], c[0]); [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (d) { box(M, d[0] * 0.95, 0, d[1] * 0.95, 1.5, 0.1, 0.1, 1, c[0], c[2]); }); soil(M, 0.85, 1.36, 4); }],
    tray: ["盆景淺盆", 0.56, 1.45, function (M, T, l) {
      var c = pal(T, ["#4b2e2a", "#754a40", "#8e6051"]); box(M, 0, 0.12, 0, 0.58, 1.38, 0.98, 0.86, c[0], c[1]); box(M, 0, 0.58, 0, 0.68, 1.45, 1.05, 1, c[1], c[2]); rim(M, 0.68, 1.45, 1.05, 1.3, 0.9, 0.52, c[2], c[0]); soil(M, 1.31, 0.56, 4, 0.91);
      [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (d) { box(M, d[0] * 0.95, 0, d[1] * 0.62, 0.14, 0.2, 0.16, 0.85, dim(c[0], 0.8), c[0]); }); }]
  };
  E.pots = {};
  function gen(k) { return function (T, lod) { w.THREE = w.THREE || T; var M = new K.Mesh(); POT[k][3](M, T, lod); return M.build(T); }; }
  E.POT_TRIS = /*TRIS*/{"white":[391,238,72],"pink":[391,238,72],"terra":[299,182,104],"celadon":[391,238,136],"black":[345,210,120],"basket":[358,224,136],"stand":[359,242,144],"concrete":[28,28,28],"wood":[100,84,68],"tray":[68,68,68]}/*END*/;
  Object.keys(POT).forEach(function (k, i) {
    var q = POT[k], id = "eco_pot_" + k; E.generators["pot_" + k] = gen(k); E.pots[k] = { id: id, key: k, name: q[0], soil: q[1], w: q[2], th: i }; if (!E.POT_TRIS[k]) return;
    K.def(id, q[0], "🪴", "pot", "pot_" + k, 1, E.POT_TRIS[k], [18, 45, 300], 2); E.defs[id].hide = true;                                            // hide：不單獨列在素材列，由「花盆」選單使用
  });
})(window);
