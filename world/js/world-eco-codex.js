/*!
 * MFWorld 圖鑑植物（低面數）— 在 world-eco.js、world-eco-plants.js、world-eco-trees.js 之後載入
 *   id：eco_pl_<圖鑑 id>（與 index.html 的 PLANTS 對應）。草本 ≤180 面、果樹 ≤900 面，三階距離模型，共用同一個材質。
 */
(function (w) {
  "use strict";
  w.MFWorld.ECO_CODEX_TRIS = {"eco_pl_monstera":[175,65,35],"eco_pl_snake":[154,60,30],"eco_pl_orbifolia":[161,66,28],"eco_pl_perle":[170,102,84],"eco_pl_lilyvalley":[119,69,38],"eco_pl_phalaenopsis":[124,102,54],"eco_pl_bleeding":[118,85,55],"eco_pl_foxglove":[144,80,47],"eco_pl_strawberry":[167,134,42],"eco_pl_watermelon":[173,67,37],"eco_pl_dragonfruit":[180,126,66],"eco_pl_apple":[898,362,129]};
  var E = w.MFWorld.eco, K = E.kit, G = E.generators, Mesh = K.Mesh, pal = K.pal, mix = K.mix, mix3 = K.mix3, norm = K.norm, leaf = K.leaf, blade = K.blade, stem = K.stem, limb = K.limb, TAU = Math.PI * 2, C = Math.cos, S = Math.sin;
  function gen(fn) { return function (T, l, s) { var M = new Mesh(); fn(M, T, l, K.rng(s)); return M.build(T); }; }
  function lerp(a, b, t) { return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]; }
  /** 有輪廓的葉片：out＝[[沿葉長 t, 半寬, 中肋對應的 t], …]；cf(i) → [葉緣色, 中肋色]；fold 葉緣上翹、droop 末端下垂 */
  function sheet(M, o, dir, up, L, W, out, cf, wi, fold, droop) {
    var sd = norm([dir[1] * up[2] - dir[2] * up[1], dir[2] * up[0] - dir[0] * up[2], dir[0] * up[1] - dir[1] * up[0]]);
    function P(t, s, h) { return [0, 1, 2].map(function (k) { return o[k] + dir[k] * L * t + sd[k] * W * s + up[k] * h - (k === 1 ? droop * L * t * t : 0); }); }
    [-1, 1].forEach(function (q) { var n = [up[0] + sd[0] * q * 0.35, up[1], up[2] + sd[2] * q * 0.35]; for (var i = 0; i < out.length - 1; i++) { var a = out[i], b = out[i + 1], ca = cf(i), cb = cf(i + 1), m0 = M.v(P(a[2] == null ? a[0] : a[2], 0, 0), n, ca[1], wi * a[0]), m1 = M.v(P(b[2] == null ? b[0] : b[2], 0, 0), n, cb[1], wi * b[0]), e0 = M.v(P(a[0], q * a[1], fold * a[1]), n, ca[0], wi * a[0]), e1 = M.v(P(b[0], q * b[1], fold * b[1]), n, cb[0], wi * b[0]); if (a[1] > 0.01) M.t(m0, e0, e1); if (b[0] < 1) M.t(m0, e1, m1); } });
  }
  function two(c0, c1) { return function (i) { return [mix3(c0, c1, 0.12 + i * 0.05), mix3(c0, c1, 0.78)]; }; }
  /** 小果：np 角雙錐 */
  function gem(M, x, y, z, R, h0, h1, np, c0, c1, c2, wi) { var t = M.v([x, y + h0, z], [0, 1, 0], c2, wi), b = M.v([x, y - h1, z], [0, -0.4, 0], c0, wi), g = [], j; for (j = 0; j < np; j++) { var a = j / np * TAU; g.push(M.v([x + C(a) * R, y, z + S(a) * R], [C(a), 0.4, S(a)], c1, wi)); } for (j = 0; j < np; j++) { M.t(t, g[(j + 1) % np], g[j]); M.t(b, g[j], g[(j + 1) % np]); } }

  /* ══ 觀葉 ══ */
  // 龜背芋葉：心形輪廓、順著葉脈彎的弧形裂口。半片輪廓 [沿葉長, 半寬, 類型]，類型 0 中肋、1 裂口、2 葉緣；三角化由輪廓自動算（面數＝點數－2）
  var MP = [[0, 0, 0], [-0.17, 0.08, 2], [-0.28, 0.25, 2], [-0.24, 0.46, 2], [-0.1, 0.61, 2], [0.07, 0.675, 2], [-0.01, 0.47, 1], [0.02, 0.25, 1], [0.115, 0.68, 2], [0.38, 0.63, 2], [0.265, 0.44, 1], [0.24, 0.21, 1], [0.425, 0.605, 2], [0.66, 0.455, 2], [0.47, 0.17, 1], [0.7, 0.42, 2], [0.92, 0.2, 2], [1.1, 0, 2], [0.5, 0, 0]],
    MP1 = [[0, 0, 0], [-0.22, 0.14, 2], [-0.22, 0.46, 2], [0.08, 0.64, 2], [0.12, 0.25, 1], [0.32, 0.64, 2], [0.68, 0.42, 2], [1.06, 0, 2]], MP2 = [[0, 0, 0], [-0.22, 0.2, 2], [0.0, 0.6, 2], [0.4, 0.6, 2], [1.06, 0, 2]];
  function monsteraLeaf(M, T, o, dir, up, L, P, c, k) {
    var F = T.ShapeUtils.triangulateShape(P.map(function (p) { return new T.Vector2(p[0], p[1]); }), []), sd = norm([dir[1] * up[2] - dir[2] * up[1], dir[2] * up[0] - dir[0] * up[2], dir[0] * up[1] - dir[1] * up[0]]);
    [-1, 1].forEach(function (q) { var id = P.map(function (p) { var h = p[1] * 0.3 - p[1] * p[1] * 0.42, n = [up[0] + sd[0] * q * p[1] * 0.7, up[1], up[2] + sd[2] * q * p[1] * 0.7], cc = p[2] === 0 ? c[2] : p[2] === 1 ? c[0] : mix3(c[1], c[3], K.clamp(0.1 + p[0] * 0.6, 0, 0.75)); cc = cc.map(function (v) { return v * k; });
      return M.v([0, 1, 2].map(function (a) { return o[a] + (dir[a] * p[0] + sd[a] * p[1] * q + up[a] * h) * L - (a === 1 ? 0.2 * L * p[0] * Math.abs(p[0]) : 0); }), n, cc, 0.03 + 0.05 * Math.max(0, p[0])); }); F.forEach(function (t) { M.t(id[t[0]], id[t[1]], id[t[2]]); }); });
  }
  G.pl_monstera = gen(function (M, T, l, r) {                             // 龜背芋
    var c = pal(T, ["#2a7347", "#22683f", "#62aa62", "#4f9d5a"]), st = pal(T, ["#2f7a48", "#8cc97a"]), n = 5;
    for (var i = 0; i < n; i++) { var f = i / n, a = i * 2.4 + 0.5, ca = C(a), sa = S(a), d = 0.1 + 0.3 * f, h = 0.78 - f * 0.5 + r() * 0.04, tilt = 0.55 + r() * 0.2, L = 0.52 - f * 0.08; stem(M, 0, 0, ca * d, h, sa * d, 0.018, st[0], st[1], 0.03);
      monsteraLeaf(M, T, [ca * d, h, sa * d], norm([ca, -tilt, sa]), norm([ca * tilt, 1, sa * tilt]), L, [MP, MP1, MP2][l], c, 1.08 - f * 0.22); }
  });
  G.pl_snake = gen(function (M, T, l, r) {                                // 虎尾蘭：直立劍葉、橫斑、金邊
    var c = pal(T, ["#d6cf6a", "#1d4a34", "#7fb07e"]), n = [7, 6, 5][l], O = [[[0, 0.55], [0.18, 0.8], [0.36, 1], [0.54, 0.95], [0.72, 0.8], [0.88, 0.45], [1, 0]], [[0, 0.6], [0.4, 1], [0.75, 0.75], [1, 0]], [[0, 0.7], [0.55, 1], [1, 0]]][l];
    for (var i = 0; i < n; i++) { var a = i * 2.4, d = 0.03 + 0.1 * Math.sqrt(i / n), ln = 0.1 + r() * 0.16; sheet(M, [C(a) * d, 0, S(a) * d], norm([C(a) * ln, 1, S(a) * ln]), norm([-C(a + 0.9), 0.35, -S(a + 0.9)]), 0.72 - i * 0.065 + r() * 0.08, 0.078 * [1, 1.1, 1.3][l], O, function (k) { return [mix3(c[0], c[1], 0.3), k % 2 ? mix3(c[1], c[2], 0.7) : c[1]]; }, 0.02, 0.018, 0); }
  });
  G.pl_orbifolia = gen(function (M, T, l, r) {                            // 圓葉竹芋：圓葉銀綠條紋
    var c = pal(T, ["#2f7350", "#bfe0c0", "#3f8a5c", "#8fbf8a"]), n = [7, 6, 4][l], O = [[[-0.05, 0.3, 0.02], [0.12, 0.8, 0.1], [0.3, 1, 0.26], [0.48, 1.02, 0.42], [0.66, 0.88, 0.6], [0.84, 0.55, 0.8], [1, 0]], [[0, 0.4], [0.3, 1], [0.7, 0.85], [1, 0]], [[0, 0.5], [0.5, 1], [1, 0]]][l];
    for (var i = 0; i < n; i++) { var a = i * 2.4 + 1, ca = C(a), sa = S(a), d = 0.06 + 0.2 * (i / n), h = 0.42 - i * 0.045 + r() * 0.03; stem(M, 0, 0, ca * d, h, sa * d, 0.012, c[2], c[3], 0.02); sheet(M, [ca * d, h, sa * d], norm([ca, -0.12, sa]), norm([ca * 0.3, 1, sa * 0.3]), 0.36, 0.17, O, function (k) { return k % 2 ? [c[1], mix3(c[1], c[2], 0.35)] : [c[0], c[2]]; }, 0.03, 0.02, 0.35); }
  });
  G.pl_perle = gen(function (M, T, l, r) {                                // 紐倫堡珍珠：粉紫多肉蓮座
    var c = pal(T, ["#6f6787", "#a97f9f", "#e3a9bd", "#8f9a9c"]), R = [[8, 0.2, 0.18, 0.02], [6, 0.155, 0.62, 0.045], [3, 0.1, 1.1, 0.06]].slice(0, [3, 3, 2][l]);
    R.forEach(function (q, k) { for (var i = 0; i < q[0]; i++) { var a = (i + k * 0.5) / q[0] * TAU, ca = C(a), sa = S(a), ce = C(q[2]), se = S(q[2]); sheet(M, [ca * 0.02, q[3], sa * 0.02], norm([ca * ce, se, sa * ce]), norm([-ca * se, ce, -sa * se]), q[1], 0.084 - k * 0.012, l ? [[0, 0.5], [0.62, 1], [1, 0]] : [[0, 0.4], [0.5, 1], [0.84, 0.72], [1, 0]], function (j) { return [[c[0], c[1], c[2]][Math.min(2, j)], [c[3], mix3(c[1], c[3], 0.4), c[2]][Math.min(2, j)]]; }, 0, 0.022, -0.12); } });
  });

  /* ══ 開花 ══ */
  G.pl_lilyvalley = gen(function (M, T, l, r) {                           // 鈴蘭
    var c = pal(T, ["#2c6e46", "#8cc87c", "#dfe9d8", "#ffffff"]), i, j, k, nl = [5, 4, 3][l], ns = [3, 3, 2][l], a, ca, sa;
    for (i = 0; i < nl; i++) { a = i * TAU / nl; ca = C(a); sa = S(a); sheet(M, [ca * 0.03, 0, sa * 0.03], norm([ca * 0.55, 1, sa * 0.55]), norm([-ca, 0.55, -sa]), 0.4 + r() * 0.06, 0.1, l ? [[0, 0.2], [0.45, 1], [1, 0]] : [[0, 0.15], [0.3, 0.85], [0.6, 0.9], [1, 0]], two(c[0], c[1]), 0.03, 0.02, 0.25); }
    for (i = 0; i < ns; i++) { a = i * TAU / ns + 0.6; ca = C(a); sa = S(a); var H = 0.42 + r() * 0.05; blade(M, 0, 0, 0, a, H, 0.24, 0.008, 0.35, [2, 2, 1][l], c[0], c[1], 0.05); for (j = 0; j < [5, 4, 3][l]; j++) { var t = 0.5 + j * 0.115, d = 0.24 * t * (0.5 + 0.5 * t) + 0.012, y = H * S(t * 1.92) - 0.012, s = (j % 2 ? 1 : -1) * 0.022; bell(M, ca * d - sa * s, y, sa * d + ca * s, 0.026 * (1.15 - j * 0.08) * [1, 1.2, 1.7][l], 1.5, l ? 3 : 4, c[2], c[3], 0, 0); } }
  });
  function bell(M, x, y, z, R, len, np, c0, c1, tx, tz) { var ap = M.v([x, y, z], [0, 1, 0], c0, 0.06), g = [], k; for (k = 0; k < np; k++) { var b = k / np * TAU + 0.4; g.push(M.v([x + C(b) * R + tx, y - R * len, z + S(b) * R + tz], [C(b), 0.5, S(b)], c1, 0.06)); } for (k = 0; k < np; k++) M.t(ap, g[(k + 1) % np], g[k]); }
  G.pl_phalaenopsis = gen(function (M, T, l, r) {                         // 蝴蝶蘭：拱形花梗、一排展翅的花
    var c = pal(T, ["#24613f", "#7ab56c"]), f = pal(T, ["#f3a6c8", "#fff0f6", "#c22a77", "#ffd04a"]), i, j, a, ca, sa; for (i = 0; i < [4, 4, 3][l]; i++) { a = i * TAU / 4 + 0.5; ca = C(a); sa = S(a); sheet(M, [0, 0.02, 0], norm([ca, 0.4, sa]), norm([-ca * 0.4, 1, -sa * 0.4]), 0.34, 0.075, [[0, 0.5], [0.55, 1], [1, 0]], two(c[0], c[1]), 0.01, 0.03, 0.42); }
    for (i = 0; i < 2; i++) { a = i ? 2.75 : 0.25; ca = C(a); sa = S(a); var H = i ? 0.62 : 0.74, L = 0.46; blade(M, 0, 0, 0, a, H, L, 0.009, 0.5, [3, 2, 2][l], c[0], c[1], 0.05);
      for (j = 0; j < [5, 4, 3][l]; j++) { var t = 0.46 + j * 0.13, d = L * t * (0.5 + 0.5 * t), y = H * S(t * 2.07) - 0.03, x = ca * d, z = sa * d + 0.02, R = 0.085 * (1.08 - j * 0.09) * [1, 1.12, 1.4][l], n = [0.15, 0.35, 1], P = function (u, v, h) { return [x + u * R, y + v * R, z + (h || 0) * R + 0.01]; };
        [-1, 1].forEach(function (q) { var o = M.v(P(0, 0, 0.12), n, f[0], 0.07), p1 = M.v(P(q * 0.62, 0.62, 0), n, f[1], 0.07), p2 = M.v(P(q * 1.08, 0.1, -0.12), n, f[1], 0.07), p3 = M.v(P(q * 0.55, -0.32, 0), n, f[0], 0.07); M.t(o, p1, p2); M.t(o, p2, p3); });      // 兩片大花瓣
        [1.57, 3.67, 5.76].forEach(function (b, m) { if (l === 2 && m) return; M.t(M.v(P(C(b - 1.2) * 0.2, S(b - 1.2) * 0.2, -0.05), n, f[0], 0.07), M.v(P(C(b + 1.2) * 0.2, S(b + 1.2) * 0.2, -0.05), n, f[0], 0.07), M.v(P(C(b) * 0.95, S(b) * 0.95, -0.1), n, f[1], 0.07)); });
        if (l < 2) { var q0 = M.v(P(0, 0.12, 0.2), n, f[3], 0.07), q3 = M.v(P(0, -0.42, 0.42), n, f[2], 0.07); M.t(q0, M.v(P(-0.24, -0.14, 0.3), n, f[2], 0.07), q3); M.t(q0, q3, M.v(P(0.24, -0.14, 0.3), n, f[2], 0.07)); } } }
  });
  G.pl_bleeding = gen(function (M, T, l, r) {                             // 荷包牡丹：拱莖下垂掛一排心形花
    var c = pal(T, ["#2f7048", "#94c77f"]), f = pal(T, ["#c72b63", "#ff86ad", "#ffffff"]), i, j; for (i = 0; i < [14, 8, 5][l]; i++) { var a = i * 2.4, d = 0.06 + 0.12 * (i / 14), h = 0.1 + (i % 4) * 0.055; leaf(M, [C(a) * d, h, S(a) * d], norm([C(a), 0.25, S(a)]), [-S(a), 0, C(a)], [0, 1, 0], 0.17 * [1, 1.3, 1.6][l], 0.055 * [1, 1.3, 1.6][l], mix3(c[0], c[1], r()), 0.02); }
    for (i = 0; i < 3; i++) { a = i * TAU / 3 + 0.35; var ca = C(a), sa = S(a), H = 0.5 + r() * 0.06, L = 0.5; blade(M, 0, 0, 0, a, H, L, 0.01, 0.55, [3, 2, 2][l], pal(T, ["#8a4a4a"])[0], c[1], 0.05);
      for (j = 0; j < [5, 4, 3][l]; j++) { var t = 0.4 + j * 0.135, dd = L * t * (0.5 + 0.5 * t), y = H * S(t * 2.12) - 0.02, x = ca * dd, z = sa * dd, R = 0.047 * (1.12 - j * 0.1) * [1, 1.15, 1.6][l], n = [sa, 0.4, -ca], P = function (u, v, h) { return [x + ca * u * R + sa * (h || 0) * R, y + v * R, z + sa * u * R - ca * (h || 0) * R]; };
        var top = M.v(P(0, 0, 0.25), n, f[1], 0.08), tip = M.v(P(0, -1.5, 0), n, f[0], 0.08); [-1, 1].forEach(function (q) { var a1 = M.v(P(q * 0.55, 0.3, 0.1), n, f[1], 0.08), a2 = M.v(P(q * 0.98, -0.25, 0), n, f[0], 0.08); M.t(top, a1, a2); M.t(top, a2, tip); }); if (l < 2) M.t(M.v(P(-0.22, -1.3, 0.06), n, f[2], 0.08), M.v(P(0.22, -1.3, 0.06), n, f[2], 0.08), M.v(P(0, -2.05, 0), n, f[2], 0.08)); } }
  });
  G.pl_foxglove = gen(function (M, T, l, r) {                             // 毛地黃：高花穗、垂掛的鐘形花
    var c = pal(T, ["#2f6b45", "#8dbf78"]), f = pal(T, ["#a83a93", "#f0b3dd", "#e9d9a0"]), i, j; for (i = 0; i < [9, 6, 4][l]; i++) { var a = i * 2.4, q = i / 9; sheet(M, [0, 0.02 + q * 0.12, 0], norm([C(a), 0.45, S(a)]), norm([-C(a) * 0.45, 1, -S(a) * 0.45]), 0.32 - q * 0.08, 0.068, [[0, 0.3], [0.5, 1], [1, 0]], two(c[0], c[1]), 0.01, 0.02, 0.4); }
    [[0.04, 0, 1.02], [-0.13, 0.07, 0.78]].forEach(function (p, k) { stem(M, p[0] * 0.5, p[1] * 0.5, p[0], p[2], p[1], 0.014, c[0], c[1], 0.05); var n = [12, 8, 4][l] - k * [2, 2, 1][l]; for (j = 0; j < n; j++) { var t = j / n, b = j * 2.4 + k, y = p[2] * (0.42 + 0.56 * t), R = 0.06 * (1.15 - t * 0.8) * [1, 1.25, 2][l], x = p[0] + C(b) * 0.018, z = p[1] + S(b) * 0.018; bell(M, x, y, z, R, 1.7, l ? 3 : 4, f[0], mix3(f[1], f[0], t * 0.3), C(b) * R * 0.95, S(b) * R * 0.95); } });
  });

  /* ══ 結果 ══ */
  G.pl_strawberry = gen(function (M, T, l, r) {                           // 草莓
    var c = pal(T, ["#2a6b3c", "#83bf5e"]), f = pal(T, ["#a81226", "#f0394a", "#ff8f86"]), w0 = pal(T, ["#f4f2ea", "#ffffff", "#f0b429"]), i, j, n = [5, 5, 4][l], a, ca, sa, d, b;
    for (i = 0; i < n; i++) { a = i * 2.4; ca = C(a); sa = S(a); d = 0.12 + 0.13 * Math.sqrt(i / n); var h = 0.3 - 0.13 * (i / n) + r() * 0.03; stem(M, 0, 0, ca * d, h, sa * d, 0.009, c[0], c[1], 0.03); for (j = -1; j < 2; j++) { if (l === 2 && j) continue; b = a + j * 0.95; sheet(M, [ca * d, h, sa * d], norm([C(b), 0.05, S(b)]), [0, 1, 0], 0.15 * (l === 2 ? 1.5 : 1), 0.068 * (l === 2 ? 1.6 : 1), [[0, 0.1], [0.55, 1], [1, 0]], two(c[0], c[1]), 0.03, 0.02, 0.3); } }
    for (i = 0; i < [4, 3, 2][l]; i++) { a = i * 1.7 + 0.9; ca = C(a) * 0.3; sa = S(a) * 0.3; var y = 0.13 + r() * 0.03; blade(M, 0, 0.04, 0, a, 0.2, 0.3, 0.006, 0.6, 1, c[0], c[1], 0.02); gem(M, ca, y - 0.012, sa, 0.05 * [1, 1.1, 1.4][l], 0.032, 0.083, [5, 4, 3][l], f[0], f[1], f[2], 0.02); if (l === 0) for (j = 0; j < 4; j++) { b = j / 4 * TAU; M.t(M.v([ca, y + 0.026, sa], [0, 1, 0], c[1], 0.02), M.v([ca + C(b + 0.5) * 0.02, y + 0.022, sa + S(b + 0.5) * 0.02], [0, 1, 0], c[0], 0.02), M.v([ca + C(b) * 0.056, y + 0.012, sa + S(b) * 0.056], [0, 1, 0], c[1], 0.02)); } }
    if (l < 2) [0.2, 3.4].forEach(function (a) { var x = C(a) * 0.12, z = S(a) * 0.12, y = 0.37; stem(M, 0, 0, x, y, z, 0.007, c[0], c[1], 0.04); for (var j = 0; j < 5; j++) { var b = j / 5 * TAU; M.t(M.v([x, y, z], [0, 1, 0], w0[2], 0.04), M.v([x + C(b + 0.55) * 0.055, y + 0.01, z + S(b + 0.55) * 0.055], [0, 1, 0], w0[1], 0.04), M.v([x + C(b - 0.55) * 0.055, y + 0.01, z + S(b - 0.55) * 0.055], [0, 1, 0], w0[1], 0.04)); } });
  });
  G.pl_watermelon = gen(function (M, T, l, r) {                           // 西瓜：完整的橢圓瓜、深色條紋、藤蔓與裂葉
    var c = pal(T, ["#2d6b3b", "#8cc062", "#0f3a26", "#66a655"]), ns = [16, 10, 6][l], rg = [[-1.12, -0.6, 0, 0.6, 1.12], [-0.85, 0, 0.85], [-0.6, 0.6]][l], i, j, k, X = 0.36, R = 0.25, ax = C(0.3), az = -S(0.3);
    function mp(t, a, col) { var u = S(t), q = C(t), y = S(a) * q, z = C(a) * q, nx = u / X, ny = y / R, nz = z / R; return M.v([u * X * ax - z * R * az, R * 0.97 + y * R, u * X * az + z * R * ax], [nx * ax - nz * az, ny + 0.4, nx * az + nz * ax], col, 0); }
    var rows = rg.map(function (t, gi) { var o = []; for (j = 0; j < ns; j++) o.push(mp(t, (j + 0.5 + (gi % 2 ? 0.1 : -0.1)) / ns * TAU, j % 2 ? c[2] : mix3(c[3], c[2], r() * 0.12))); return o; }), e0 = mp(-Math.PI / 2, 0, mix3(c[2], c[3], 0.4)), e1 = mp(Math.PI / 2, 0, mix3(c[2], c[3], 0.4)), m = rows.length - 1;
    for (j = 0; j < ns; j++) { k = (j + 1) % ns; if (S((j + 1) / ns * TAU) < -0.9) continue; M.t(e0, rows[0][j], rows[0][k]); M.t(e1, rows[m][k], rows[m][j]); for (i = 0; i < m; i++) { M.t(rows[i][j], rows[i + 1][j], rows[i + 1][k]); M.t(rows[i][j], rows[i + 1][k], rows[i][k]); } }
    blade(M, -0.3 * ax, 0.2, -0.3 * az, 2.85, -0.17, 0.34, 0.013, 0, 1, c[0], c[1], 0);
    [[-0.46, 0.14, 2.5, 1], [0.4, 0.2, 0.7, 1.05], [-0.3, 0.33, 1.7, 0.85]].slice(0, [3, 3, 2][l]).forEach(function (v) { sheet(M, [v[0], 0.07 + r() * 0.03, v[1]], norm([C(v[2]), 0.12, S(v[2])]), norm([-C(v[2]) * 0.12, 1, -S(v[2]) * 0.12]), 0.27 * v[3], 0.14 * v[3], l ? [[0, 0.5], [0.45, 1], [1, 0]] : [[-0.08, 0.5, 0], [0.24, 1, 0.2], [0.4, 0.5, 0.36], [0.68, 0.72, 0.6], [1, 0]], two(c[0], c[1]), 0.02, 0.03, 0.3); });
  });
  /** 火龍果果實：橢圓果身、翻翹的鱗片、頂端一束長鱗 */
  function pitaya(M, x, y, z, R, f, l, ph) {
    if (l) return gem(M, x, y, z, R * 1.1, R * 1.75, R * 1.25, l === 1 ? 5 : 3, f[0], f[1], f[2], 0.03);
    var j, np = 5, b, bt = M.v([x, y - R * 1.3, z], [0, -0.3, 0], f[0], 0.03), g = [[-0.62, 0.74], [0.18, 1.02]].map(function (q, i) { var o = []; for (j = 0; j < np; j++) { b = (j + i * 0.5) / np * TAU + ph; o.push(M.v([x + C(b) * R * q[1], y + R * 1.2 * q[0], z + S(b) * R * q[1]], [C(b), q[0] * 0.7 + 0.2, S(b)], i ? f[1] : mix3(f[0], f[1], 0.45), 0.03)); } return o; }), tp = M.v([x, y + R * 1.45, z], [0, 1, 0], mix3(f[1], f[2], 0.4), 0.03);
    for (j = 0; j < np; j++) { var k = (j + 1) % np; M.t(bt, g[0][j], g[0][k]); M.t(g[0][j], g[1][j], g[0][k]); M.t(g[0][k], g[1][j], g[1][k]); M.t(g[1][j], tp, g[1][k]); }
    function sc(b, y0, r0, w1, y1, r1) { var n = [C(b), 0.45, S(b)]; M.t(M.v([x + C(b - w1) * R * r0, y + R * y0, z + S(b - w1) * R * r0], n, f[1], 0.03), M.v([x + C(b + w1) * R * r0, y + R * y0, z + S(b + w1) * R * r0], n, f[1], 0.03), M.v([x + C(b) * R * r1, y + R * y1, z + S(b) * R * r1], n, f[2], 0.05)); }
    for (j = 0; j < 4; j++) sc(j * TAU / 4 + ph + 0.4, -0.5 + (j % 2) * 0.55, 1.0, 0.5, 0.5 + (j % 2) * 0.55, 1.5);
    for (j = 0; j < 4; j++) sc(j * TAU / 4 + ph, 0.72, 0.8, 0.62, 2.1 + (j % 2) * 0.4, 0.95);
  }
  G.pl_dragonfruit = gen(function (M, T, l, r) {                          // 火龍果：粗短支柱、肥厚三稜莖、鱗片紅果
    var c = pal(T, ["#1f5a3b", "#74b45f", "#6b513c", "#94755a"]), f = pal(T, ["#a80f4a", "#ea2f70", "#a5d24e"]), n = [5, 5, 4][l], i; limb(M, [[0, -0.05, 0, 0.07], [0, 0.5, 0, 0.055]], 1, 3, [c[2], c[3]], {});
    for (i = 0; i < n; i++) { var a = i * TAU / 5 + 0.3, up = i % 2, ca = C(a), sa = S(a), W = 0.078 + r() * 0.008, L = up ? 0.26 : 0.46, tp = up ? 0.98 + r() * 0.08 : 0.33 + r() * 0.08;
      limb(M, up ? [[ca * 0.02, 0.36, sa * 0.02, W * 0.7], [ca * L * 0.55, 0.62, sa * L * 0.55, W], [ca * L * 0.95, 0.84, sa * L * 0.95, W * 0.95], [ca * L * 1.05, tp, sa * L * 1.05, W * 0.22]] : [[ca * 0.02, 0.44, sa * 0.02, W * 0.75], [ca * L * 0.45, 0.76, sa * L * 0.45, W], [ca * L * 0.95, 0.66, sa * L * 0.95, W], [ca * L * 1.2, tp, sa * L * 1.2, W * 0.25]], [3, 3, 2][l], 3, [c[0], c[1]], {}); }
    [[0, 0.41, 0.85], [2, 0.41, 0.85], [3, 0.27, 1.1]].slice(0, [3, 3, 2][l]).forEach(function (q, k) { var a = q[0] * TAU / 5 + 0.3; pitaya(M, C(a) * q[1], q[2], S(a) * q[1], 0.105 * [1, 1.05, 1.25][l], f, l, k * 1.3); });
  });
  /** 圓果（蘋果、梨、桃、柑橘）：七角球，軸心朝外（近景 42 面），從外面看是圓的 */
  function pome(M, T, x, y, z, R, o, c0, c1, c2, wi, out, k, lod) {
    var np = lod ? 5 : 7, u = norm([-out[2], 0, out[0]]), w = [out[1] * u[2] - out[2] * u[1], out[2] * u[0] - out[0] * u[2], out[0] * u[1] - out[1] * u[0]], pr = null, j, h;
    function V(t, a) { var d = [0, 1, 2].map(function (m) { return out[m] * C(t) + (u[m] * C(a) + w[m] * S(a)) * S(t); }), e = d[1]; return M.v([x + d[0] * R, y + e * R * (o.tall || 0.94), z + d[2] * R], [d[0], e + 0.2, d[2]], e > 0 ? mix3(c1, c2, 0.4 * e * e) : mix3(c1, c0, -e * 0.85), wi); }
    var top = V(0, 0); (lod ? [0.95, 1.9] : [0.76, 1.52, 2.34]).forEach(function (t, m) { var g = []; for (j = 0; j < np; j++) g.push(V(t, (j + (m % 2) * 0.5) / np * TAU)); for (j = 0; j < np; j++) { h = (j + 1) % np; if (!pr) M.t(top, g[j], g[h]); else if (m % 2) { M.t(pr[j], g[j], pr[h]); M.t(pr[h], g[j], g[h]); } else { M.t(pr[j], g[j], g[h]); M.t(pr[j], g[h], pr[h]); } } pr = g; });
    if (!lod) { top = V(Math.PI, 0); for (j = 0; j < np; j++) M.t(top, pr[(j + 1) % np], pr[j]); }
  }
  /** 果樹：沿用闊葉樹外形，果實掛在葉團表面、避開埋進別團葉子的位置 */
  function orchard(o) { return function (T, l, s) { var col = pal(T, o.fruit), n = [o.n, Math.round(o.n * 0.6), Math.round(o.n * 0.4)][l];
    return K.leafy(T, l, s, Object.assign({}, K.SP.round, { leaf: o.leaf, bark: o.bark, top: o.top || 3.7, ringY: 2.65, R0: 1.12, R1: 0.82, spread: 1.15, tr: 0.16, step: 0.55, card: 0.42, n: o.clumps || 6, reserve: o.n * 42, after: function (M, B, r, lod) {
      var made = 0, i, R = o.r * [1, 1.1, 1.45][lod];
      for (i = 0; i < 200 && made < n; i++) { var b = B[i % B.length], a = i * 2.39996 + 0.7, u = -0.45 + ((i * 0.37) % 1) * 0.95, q = Math.sqrt(1 - u * u), d = [C(a) * q, u, S(a) * q], p = [b.p[0] + d[0] * b.r * 0.97, b.p[1] + (u < 0 ? u * 0.72 : u) * b.r * b.q * 0.97, b.p[2] + d[2] * b.r * 0.97];
        if (B.some(function (e) { return e !== b && Math.hypot(p[0] - e.p[0], (p[1] - e.p[1]) / e.q, p[2] - e.p[2]) < e.r + R * 0.8; })) continue;
        var c1 = made % 3 === 2 && o.blush ? mix3(col[1], col[2], o.blush) : col[1]; made++;
        if (lod === 2) gem(M, p[0], p[1], p[2], R, R, R, 3, col[0], c1, col[2], 0.08); else pome(M, T, p[0], p[1], p[2], R, o, col[0], c1, col[2], 0.08, d, i, lod); } } }), typeof o.style === "object" ? o.style : K.STYLE[o.style || "straight"]); }; }
  var ORCH = { trunks: [[[0, 0, 0, 2.5], [0.1, 0.16, 0, 1.75], [-0.1, 0.36, 0.05, 1.45], [0.06, 0.6, 0, 1.0], [0, 1, 0, 0.35]]], roots: 0, wide: 1.12 };   // 果園樹形：粗短、微彎、開展
  G.pl_apple = orchard({ fruit: ["#9c1622", "#e23236", "#ffc277"], leaf: ["#2b6a3f", "#579d4b", "#a9cf6b"], bark: ["#554033", "#927159"], n: 8, r: 0.21, style: ORCH, blush: 0.16, top: 3.4 });

  var FL = [12, 26, 90], TR = [28, 65, 900];
  [["monstera", "龜背芋", "🌿", "shrub"], ["snake", "虎尾蘭", "🌿", "shrub"], ["orbifolia", "圓葉竹芋", "🌿", "shrub"], ["perle", "紐倫堡珍珠", "🪴", "shrub"],
   ["lilyvalley", "鈴蘭", "🌼", "flower"], ["phalaenopsis", "蝴蝶蘭", "🌸", "flower"], ["bleeding", "荷包牡丹", "💗", "flower"], ["foxglove", "毛地黃", "🌷", "flower"],
   ["strawberry", "草莓", "🍓", "shrub"], ["watermelon", "西瓜", "🍉", "shrub"], ["dragonfruit", "火龍果", "🌵", "shrub"], ["apple", "蘋果樹", "🍎", "tree"]
  ].forEach(function (p, i) { var id = "eco_pl_" + p[0]; K.def(id, p[1], p[2], p[3], "pl_" + p[0], 3 + i, w.MFWorld.ECO_CODEX_TRIS[id], p[3] === "tree" ? TR : FL, p[3] === "tree" ? 2 : 1, p[3] === "tree" ? [{ x: 0, z: 0, r: 0.32, h: 2 }] : []); E.defs[id].codex = p[0]; });
})(window);
