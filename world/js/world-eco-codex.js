/*!
 * MFWorld 圖鑑植物（低面數）— 在 world-eco.js、world-eco-plants.js、world-eco-trees.js 之後載入
 *   id：eco_pl_<圖鑑 id>（與 index.html 的 PLANTS 對應）。草本 ≤180 面、果樹 ≤900 面，三階距離模型，共用同一個材質。
 */
(function (w) {
  "use strict";
  w.MFWorld.ECO_CODEX_TRIS = {"eco_pl_monstera":[175,65,35],"eco_pl_snake":[154,60,30],"eco_pl_orbifolia":[161,66,28],"eco_pl_perle":[170,102,84],"eco_pl_lilyvalley":[119,69,38],"eco_pl_phalaenopsis":[124,102,54],"eco_pl_bleeding":[118,85,55],"eco_pl_foxglove":[144,80,47],"eco_pl_strawberry":[167,134,42],"eco_pl_watermelon":[173,67,37],"eco_pl_dragonfruit":[180,126,66],"eco_pl_apple":[898,362,129],"eco_pl_fiddle":[156,20,16],"eco_pl_bambino":[180,24,18],"eco_pl_tineke":[156,22,16],"eco_pl_peperomia":[144,33,21],"eco_pl_zz":[174,95,60],"eco_pl_raven":[174,95,60],"eco_pl_parlour":[169,27,18],"eco_pl_maidenhair":[169,24,15],"eco_pl_rabbitfoot":[167,36,15],"eco_pl_pilea":[153,33,21],"eco_pl_silverdragon":[161,42,35],"eco_pl_cuprea":[161,42,35],"eco_pl_polly":[174,35,28],"eco_pl_clarinervium":[153,18,12],"eco_pl_crystalhope":[147,15,12],"eco_pl_whitestar":[170,21,15],"eco_pl_ornata":[175,42,35],"eco_pl_maranta":[175,42,35],"eco_pl_freddie":[175,42,35],"eco_pl_ctenanthe":[170,21,15],"eco_pl_rattlesnake":[160,14,10],"eco_pl_triostar":[160,26,16],"eco_pl_tillandsia":[175,54,14],"eco_pl_cylindrica":[162,84,30],"eco_pl_violet":[177,35,23],"eco_pl_strelitzia":[129,61,39],"eco_pl_flytrap":[160,72,48],"eco_pl_lithops":[175,90,60]};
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

  /* ══ 第二批：觀葉 28 種 ══ 共用三種長法（clump 有葉柄、rosette 從基部長、stalk 沿直莖長、frond 羽狀），差別在葉形、斑紋、配色 */
  var OUT = {                                                             // 葉形 [沿葉長, 半寬, 中肋對應位置]
    oval: [[0, 0.3], [0.2, 0.84], [0.47, 1], [0.77, 0.66], [1, 0]], round: [[-0.09, 0.36, 0.02], [0.14, 0.88, 0.12], [0.46, 1.06, 0.44], [0.82, 0.7, 0.76], [1, 0]], lance: [[0, 0.35], [0.28, 1], [0.64, 0.74], [1, 0]],
    fiddle: [[0, 0.34], [0.2, 0.62], [0.42, 0.62], [0.7, 1], [0.92, 0.62], [1, 0]], heart: [[-0.24, 0.42, 0], [-0.08, 0.9, 0.04], [0.22, 1.04, 0.2], [0.6, 0.66, 0.56], [1, 0]], arrow: [[-0.36, 0.58, 0], [-0.06, 0.8, 0.08], [0.22, 0.6, 0.24], [0.34, 0.76, 0.36], [0.62, 0.42, 0.6], [1, 0]],
    band: [[0, 0.6], [0.12, 0.9], [0.27, 1], [0.42, 1], [0.57, 0.94], [0.72, 0.8], [0.87, 0.5], [1, 0]], stripe: [[0, 0.4], [0.16, 0.85], [0.32, 1.02], [0.48, 1], [0.64, 0.84], [0.82, 0.5], [1, 0]]
  };
  function thin(o, l) { return l ? [o[0], o[Math.floor((o.length - 1) / 2)], o[o.length - 1]] : o; }
  function patt(k, c, l) {                                                // 斑紋：edge 鑲邊、vein 淺色葉脈、stripe 橫紋、plain 漸層
    return function (i) { var o = i % 2; if (k === "edge") return [c[1], o ? c[0] : mix3(c[0], c[1], 0.12)]; if (k === "vein") return [o ? mix3(c[0], c[1], 0.22) : c[0], c[1]]; if (k === "stripe") return l ? [mix3(c[0], c[1], 0.4), mix3(c[0], c[1], 0.55)] : o ? [c[1], mix3(c[1], c[0], 0.2)] : [c[0], c[0]]; if (k === "spot") return l ? [mix3(c[0], c[1], 0.3), c[1]] : o ? [mix3(c[0], c[1], 0.75), c[1]] : [c[0], mix3(c[1], c[0], 0.75)]; return [mix3(c[0], c[1], 0.08 + i * 0.05), mix3(c[0], c[1], 0.75)]; };
  }
  /** 細葉脈：中肋一條、兩側各 k 條，貼在葉面上方（每條 1 面）；pts＝[起點 t, 終點 t, 終點半寬] */
  function veins(M, o, dir, up, L, W, V, c, wi, fold, droop) {
    var sd = norm([dir[1] * up[2] - dir[2] * up[1], dir[2] * up[0] - dir[0] * up[2], dir[0] * up[1] - dir[1] * up[0]]);
    function P(t, s) { return M.v([0, 1, 2].map(function (k) { return o[k] + dir[k] * L * t + sd[k] * W * s + up[k] * (fold * Math.abs(s) + 0.007) - (k === 1 ? droop * L * t * t : 0); }), up, c, wi * Math.max(0, t)); }
    M.t(P(V.t0, -V.w), P(V.t0, V.w), P(0.5, 0)); M.t(P(0.42, -V.w * 0.6), P(0.42, V.w * 0.6), P(0.94, 0)); V.p.forEach(function (q) { [-1, 1].forEach(function (g) { M.t(P(q[0] - V.h, 0), P(q[0] + V.h, 0), P(q[1], g * q[2])); }); });
  }
  var VH = { t0: 0, w: 0.045, h: 0.022, p: [[0.05, -0.13, 0.66], [0.16, 0.27, 0.86], [0.42, 0.6, 0.55]] }, VA = { t0: -0.05, w: 0.07, h: 0.022, p: [[0, -0.3, 0.52], [0.1, 0.07, 0.68], [0.28, 0.37, 0.64], [0.5, 0.62, 0.34]] }, VS = { t0: 0, w: 0.05, h: 0.026, p: [[0.1, 0.3, 0.88], [0.27, 0.5, 0.88], [0.45, 0.68, 0.74], [0.63, 0.83, 0.46]] };
  function clump(o) { return gen(function (M, T, l, r) {
    var c = pal(T, o.c), st = pal(T, o.st || ["#3a7a48", "#8cc97a"]), n = Math.max(3, Math.round(o.n * [1, 0.85, 0.65][l])), O = thin(OUT[o.sh], l), cf = patt(o.p, c, l);
    for (var i = 0; i < n; i++) { var f = i / n, a = i * 2.39996 + (o.a || 0.5), ca = C(a), sa = S(a), d = o.D * (0.25 + 0.75 * f), h = o.H * (1 - f * (o.fall == null ? 0.55 : o.fall)) + r() * 0.04, t = (o.tilt || 0.35) + r() * 0.15, k = 1 - f * 0.18; stem(M, 0, 0, ca * d, h, sa * d, o.sw || 0.012, st[0], st[1], 0.03); sheet(M, [ca * d, h, sa * d], norm([ca, -t, sa]), norm([ca * t, 1, sa * t]), o.L * k, o.W * k, O, o.back && i % 3 === 2 ? function (j) { return [c[2], mix3(c[2], c[1], 0.3)]; } : cf, 0.03, o.fold == null ? 0.025 : o.fold, o.dr == null ? 0.28 : o.dr); if (o.v && !l) veins(M, [ca * d, h, sa * d], norm([ca, -t, sa]), norm([ca * t, 1, sa * t]), o.L * k, o.W * k, o.v, o.vc ? pal(T, [o.vc])[0] : c[1], 0.03, o.fold == null ? 0.025 : o.fold, o.dr == null ? 0.28 : o.dr); }
    if (o.extra) o.extra(M, T, l, r); }); }
  function rosette(o) { return gen(function (M, T, l, r) {
    var c = pal(T, o.c), n = Math.max(3, Math.round(o.n * [1, 0.8, 0.6][l])), O = thin(OUT[o.sh], l), cf = patt(o.p, c, l);
    for (var i = 0; i < n; i++) { var f = (i + 0.5) / n, a = i * 2.39996 + (o.a || 0.4), ca = C(a), sa = S(a), e = mix(o.e0, o.e1, f), ce = C(e), se = S(e), k = (o.grow ? 0.7 + 0.3 * f : 1 - 0.25 * f) * (0.92 + r() * 0.16); sheet(M, [ca * 0.02, 0.01, sa * 0.02], norm([ca * ce, se, sa * ce]), norm([-ca * se, ce, -sa * se]), o.L * k, o.W * k * [1, 1.1, 1.3][l], O, o.back && i % (o.bk || 3) === 1 ? function () { return [c[2], mix3(c[2], c[0], 0.25)]; } : cf, 0.05, o.fold == null ? 0.02 : o.fold, o.dr || 0); }
    if (o.extra) o.extra(M, T, l, r); }); }
  function stalk(o) { return gen(function (M, T, l, r) {
    var c = pal(T, o.c), b = pal(T, o.bark || ["#5d4836", "#8a7050"]), n = Math.round(o.n * [1, 0.75, 0.5][l]), O = thin(OUT[o.sh], l), cf = patt(o.p, c, l); limb(M, [[0, -0.04, 0, o.R || 0.022], [0.02, o.H * 0.5, 0.01, (o.R || 0.022) * 0.85], [0, o.H * 0.96, 0, (o.R || 0.022) * 0.5]], l ? 1 : 2, 3, b, {});
    for (var i = 0; i < n; i++) { var f = i / Math.max(1, n - 1), a = i * 2.39996 + 0.3, ca = C(a), sa = S(a), e = mix(o.e0, o.e1, f), ce = C(e), se = S(e), y = o.H * mix(o.y0 || 0.25, 1, f), k = (1 - 0.35 * f * f) * (0.92 + r() * 0.16) * [1, 1.1, 1.3][l]; sheet(M, [ca * 0.015, y, sa * 0.015], norm([ca * ce, se, sa * ce]), norm([-ca * se, ce, -sa * se]), o.L * k, o.W * k, O, cf, 0.05, 0.03, o.dr == null ? 0.2 : o.dr); } }); }
  /** 羽狀：n 片葉軸，各 m 對小葉（每片 2 面） */
  function frond(o) { return gen(function (M, T, l, r) {
    var c = pal(T, o.c), n = Math.round(o.n * [1, 0.85, 0.6][l]), m = Math.round(o.m * [1, 0.6, 0.45][l]), F = [1, 1.45, 1.9][l];
    for (var i = 0; i < n; i++) { var a = i * 2.39996 + 0.3, ca = C(a), sa = S(a), f = i / n, H = o.H * (1 - f * 0.35) * (0.92 + r() * 0.16), L = o.R * (0.45 + 0.55 * f), dr = o.dr;
      blade(M, 0, 0, 0, a, H, L, o.w || 0.009, dr, [2, 1, 1][l], c[2], c[1], 0.05);
      for (var j = 0; j < m; j++) { var t = mix(o.t0 || 0.28, 1, (j + 0.6) / m), k = L * t * (0.5 + 0.5 * t), y = H * S(t * (1.57 + dr)), dy = H * (1.57 + dr) * C(t * (1.57 + dr)), dk = L * (0.5 + t), fw = norm([ca * dk, dy, sa * dk]), sz = o.l * F * Math.sin(Math.PI * mix(0.3, o.end || 0.86, (j + 0.5) / m)); [-1, 1].forEach(function (q) { var sd = [-sa * q, 0, ca * q], d = norm([sd[0] + fw[0] * o.fw, fw[1] * o.fw - (o.hang || 0.1), sd[2] + fw[2] * o.fw]); leaf(M, [ca * k, y, sa * k], d, norm([fw[0], fw[1], fw[2]]), norm([ca * -0.3, 1, sa * -0.3]), sz, sz * o.lw, mix3(c[0], c[1], K.clamp(t * 0.7 + (r() - 0.5) * 0.35, 0, 1)), 0.05); }); } }
    if (o.extra) o.extra(M, T, l, r, c); }); }
  function bloom(M, x, y, z, R, np, c0, c1, wi) { for (var j = 0; j < np; j++) { var b = j / np * TAU, h = Math.PI / np * 1.02; M.t(M.v([x, y - R * 0.15, z], [0, 1, 0], c1, wi), M.v([x + C(b + h) * R, y + R * 0.12, z + S(b + h) * R], [C(b), 1, S(b)], c0, wi), M.v([x + C(b - h) * R, y + R * 0.12, z + S(b - h) * R], [C(b), 1, S(b)], c0, wi)); } }

  G.pl_silverdragon = clump({ c: ["#5d8a80", "#8fb5a6"], v: VH, vc: "#1f4a44", sh: "heart", n: 7, H: 0.48, D: 0.24, L: 0.34, W: 0.17, tilt: 0.6, st: ["#6c8a6a", "#b4c8a0"], dr: 0.2 });
  G.pl_cuprea = clump({ c: ["#8a4034", "#c47a5c"], v: VH, vc: "#4a1c22", sh: "heart", n: 7, H: 0.52, D: 0.24, L: 0.36, W: 0.17, tilt: 0.7, st: ["#7a5a48", "#b89a78"], dr: 0.2 });
  G.pl_polly = clump({ c: ["#0f3a2a", "#23604a"], v: VA, vc: "#e4f2da", sh: "arrow", n: 6, H: 0.66, D: 0.22, L: 0.42, W: 0.155, tilt: 0.8, st: ["#8a6a5c", "#c8a890"], dr: 0.2 });
  G.pl_ornata = clump({ c: ["#16402c", "#2c6a48"], v: VS, vc: "#f0bccb", sh: "oval", n: 7, H: 0.4, D: 0.18, L: 0.4, W: 0.125, tilt: 0.1, dr: 0.4, st: ["#6a2a4a", "#8a5a5a"] });
  G.pl_maranta = clump({ c: ["#2a5a30", "#86b04a"], v: VS, vc: "#d8405a", sh: "round", n: 7, H: 0.24, D: 0.22, L: 0.3, W: 0.115, tilt: 0.12, dr: 0.2, st: ["#a83a52", "#d06a78"] });
  G.pl_freddie = clump({ c: ["#5fa67c", "#a4d2b0"], v: VS, vc: "#17503a", sh: "oval", n: 7, H: 0.4, D: 0.2, L: 0.4, W: 0.1, tilt: 0.1, dr: 0.4 });
  G.pl_strelitzia = clump({ c: ["#2a6a4c", "#8cc48a"], sh: "oval", p: "vein", n: 6, H: 0.62, D: 0.16, L: 0.52, W: 0.115, tilt: -1.1, fall: 0.45, dr: 0.25, sw: 0.016, extra: function (M, T, l, r) {   // 天堂鳥
    var c = pal(T, ["#3a7a4c", "#7a9a5c", "#c8505a", "#f08a1c", "#ffc23c", "#2a4ac0"]); [[0.9, 0.98, 0.2], [3.6, 0.84, 0.18], [5.3, 0.9, 0.16]].slice(0, [3, 2, 1][l]).forEach(function (q) { var a = q[0], ca = C(a), sa = S(a), x = ca * q[2], z = sa * q[2], y = q[1], P = function (u, v, s) { return [x + ca * u - sa * s, y + v, z + sa * u + ca * s]; }; stem(M, 0, 0, x, y, z, 0.013, c[0], c[1], 0.05);
      M.t(M.v(P(-0.05, 0.02, 0.025), [-sa, 0.5, ca], c[0], 0.06), M.v(P(0.34, 0.05, 0), [0, 0.6, 0], c[2], 0.07), M.v(P(-0.02, -0.05, 0), [-sa, -0.3, ca], c[0], 0.06)); M.t(M.v(P(-0.05, 0.02, -0.025), [sa, 0.5, -ca], c[0], 0.06), M.v(P(0.34, 0.05, 0), [0, 0.6, 0], c[2], 0.07), M.v(P(-0.02, -0.05, 0), [sa, -0.3, -ca], c[0], 0.06));
      [[-0.1, 1, 0.24], [0.28, 1, 0.27], [0.62, 0.9, 0.26], [0.95, 0.72, 0.22]].forEach(function (p, k) { leaf(M, P(0.02 + k * 0.03, 0.02, 0), norm([ca * p[0], p[1], sa * p[0]]), [ca * p[1], -p[0], sa * p[1]], [-sa, 0.4, ca], p[2], 0.034, k % 2 ? c[4] : c[3], 0.08); }); if (l < 2) leaf(M, P(0.07, 0.03, 0.01), norm([ca, 0.5, sa]), [ca * -0.4, 0.9, sa * -0.4], [-sa, 0.4, ca], 0.24, 0.02, c[5], 0.08); }); } });
  G.pl_flytrap = gen(function (M, T, l, r) {                              // 捕蠅草：葉柄、張開的紅色捕蟲夾、睫毛
    var c = pal(T, ["#4f8a34", "#b6d45a", "#c8364a", "#f08a7a"]), n = [8, 6, 4][l]; for (var i = 0; i < n; i++) { var f = i / n, a = i * 2.4 + 0.4, ca = C(a), sa = S(a), e = 1.25 - f * 0.85, L = 0.3 + r() * 0.05, ce = C(e), se = S(e), u = [ca * ce, se, sa * ce], up = [-ca * se, ce, -sa * se], sd = [-sa, 0, ca], R = 0.085 * [1, 1.1, 1.3][l], o = [u[0] * L, u[1] * L, u[2] * L]; sheet(M, [0, 0.01, 0], u, up, L, 0.04, [[0, 0.3], [0.65, 1], [1, 0]], two(c[0], c[1]), 0.03, 0.01, 0);
      [-1, 1].forEach(function (q) { var W = norm([sd[0] * q * 0.75 + up[0] * 0.66, sd[1] * q * 0.75 + up[1] * 0.66, sd[2] * q * 0.75 + up[2] * 0.66]), P = function (t, w) { return [0, 1, 2].map(function (k) { return o[k] + u[k] * R * t + W[k] * R * w; }); }, nn = norm([up[0] - sd[0] * q * 0.6, up[1] + 0.3, up[2] - sd[2] * q * 0.6]), V = function (t, w, k) { return M.v(P(t, w), nn, k, 0.05); }; var h0 = V(0, 0, c[2]), h1 = V(1.5, 0, c[2]), e0 = V(-0.05, 0.72, c[1]), e1 = V(0.75, 1.15, c[3]), e2 = V(1.6, 0.72, c[1]); M.t(h0, e1, e0); M.t(h0, h1, e1); M.t(h1, e2, e1);
        if (l === 0) for (var j = 0; j < 4; j++) { var t = 0.05 + j * 0.45, w = 1.12 - Math.abs(t - 0.75) * 0.5, b = 0.09; M.t(V(t - b, w - 0.08, c[1]), V(t + b, w - 0.08, c[1]), V(t + (t - 0.75) * 0.25, w + 0.55, c[1])); } }); } });

  /* ══ 貼圖葉片 ══ 葉形與紋路畫在圖集 models/plants/codex-leaves.webp（1024，每格 128×256）；面數只負責彎曲。[欄, 列, 橫跨格數, 寬/長] */
  var TEX = "models/plants/codex-leaves.webp?v=1", CELL = {"fiddle": [0, 0, 2, 0.8], "bambino": [2, 0, 2, 0.74], "peperomia": [4, 0, 2, 0.88], "pilea": [6, 0, 2, 0.96], "clarinervium": [0, 1, 2, 0.84], "crystalhope": [2, 1, 2, 0.96], "parlour": [4, 1, 2, 0.8], "maidenhair": [6, 1, 2, 0.8], "rabbitfoot": [0, 2, 2, 0.52], "zz": [2, 2, 1, 0.42], "raven": [3, 2, 1, 0.4], "whitestar": [4, 2, 1, 0.44], "ctenanthe": [5, 2, 1, 0.54], "rattlesnake": [6, 2, 1, 0.2], "triostar": [7, 2, 1, 0.25], "triback": [0, 3, 1, 0.25], "tineke": [1, 3, 2, 0.52], "cylindrica": [3, 3, 1, 0.2], "violetleaf": [4, 3, 1, 0.74], "flower": [5, 3, 1, 0.5], "lithops": [6, 3, 1, 0.5], "white": [7, 3, 1, 0.5]};
  function tgen(fn) { return function (T, l, s) { var M = new Mesh(), g, i, n, uv; M.uv = {}; fn(M, T, l, K.rng(s)); g = M.build(T); n = g.attributes.position.count; uv = new Float32Array(n * 2); for (i = 0; i < n; i++) { uv[i * 2] = M.uv[i] ? M.uv[i][0] : 0.9375; uv[i * 2 + 1] = M.uv[i] ? M.uv[i][1] : 0.125; } g.setAttribute("uv", new T.BufferAttribute(uv, 2)); return g; }; }
  function cuv(c, s, t) { return [(c[0] * 128 + c[2] * 64 + s * (c[2] * 64 - 3.5)) / 1024, 1 - (c[1] * 256 + 252.5 - 249 * t) / 1024]; }
  /** 一片貼圖葉：o 葉柄接點、dir 葉尖方向、up 葉面朝向、L 葉長；q＝{ ny 縱向段數, nx 1 平／2 對折, t0 接點在葉長的位置, fold 對折深, dr 下垂, cup 葉緣上翹, wd 寬度倍率, flip 圖格上下顛倒（心形葉畫成葉尖朝下）, v0／v1 只取圖格的一段, tint 明暗 } */
  function card(M, o, dir, up, L, cell, q) {
    var c = CELL[cell], W = L * c[3] / 2 * (q.wd || 1), ny = q.ny || 1, nx = q.nx || 2, t0 = q.t0 || 0, sd = norm([dir[1] * up[2] - dir[2] * up[1], dir[2] * up[0] - dir[0] * up[2], dir[0] * up[1] - dir[1] * up[0]]), R = [], i, j, k = q.tint == null ? 1 : q.tint, v0 = q.v0 || 0, v1 = q.v1 == null ? 1 : q.v1; if (v1 - v0 < 1) W = L * c[3] / 2 / (v1 - v0) * (q.wd || 1);
    for (i = 0; i <= ny; i++) { var t = i / ny, e = t - t0, row = []; for (j = 0; j <= nx; j++) { var s = j / nx * 2 - 1, a = Math.abs(s), h = (q.fold || 0) * a * W + (q.cup || 0) * L * (e * e + a * a * 0.3), dy = (q.dr || 0) * L * e * Math.abs(e);
      var b = M.v([0, 1, 2].map(function (m) { return o[m] + dir[m] * L * e + sd[m] * W * s + up[m] * h - (m === 1 ? dy : 0); }), [up[0] + sd[0] * s * 0.4 + dir[0] * e * (q.dr || 0), up[1], up[2] + sd[2] * s * 0.4 + dir[2] * e * (q.dr || 0)], [k, k, k * (q.tb || 1)], (q.wi == null ? 0.04 : q.wi) * Math.max(0, e)); M.uv[b] = cuv(c, s, mix(v0, v1, q.flip ? 1 - t : t)); row.push(b); } R.push(row); }
    for (i = 0; i < ny; i++) for (j = 0; j < nx; j++) { var A = R[i][j], B = R[i][j + 1], D = R[i + 1][j], F = R[i + 1][j + 1]; if (j < nx / 2) { M.t(A, B, F); M.t(A, F, D); } else { M.t(A, B, D); M.t(B, F, D); } }
  }
  function polar(a, e) { var ca = C(a), sa = S(a), ce = C(e), se = S(e); return { d: [ca * ce, se, sa * ce], u: [-ca * se, ce, -sa * se], ca: ca, sa: sa }; }   // 朝方位 a、仰角 e 的葉向與葉面
  /** 葉柄叢生：n 近／中／遠片數，e 葉片仰角範圍 [中央, 外圍] */
  function tclump(o) { return tgen(function (M, T, l, r) {
    var st = pal(T, o.st || ["#3a7a48", "#8cc97a"]), n = o.n[l]; for (var i = 0; i < n; i++) { var f = (i + 0.3) / n, a = i * 2.39996 + (o.a || 0.5), p = polar(a, mix(o.e[0], o.e[1], f) + (r() - 0.5) * 0.12), d = o.D * Math.pow(f, 0.7), h = o.H * (1 - f * (o.fall == null ? 0.5 : o.fall)) + r() * 0.03, q = Object.assign({}, o.q, { ny: l ? 1 : o.ny, nx: l > 0 ? (o.nx1 || 1) : (o.nx || 2), tint: 0.86 + 0.2 * (1 - f) + r() * 0.08 }); if (H0(o, l)) stem(M, 0, 0, p.ca * d, h, p.sa * d, o.sw || 0.012, st[0], st[1], 0.03); card(M, [p.ca * d, h, p.sa * d], p.d, p.u, o.L * (1 - f * 0.12) * [1, 1.04, 1.2][l], o.alt && i % o.alt[1] === 1 ? o.alt[0] : o.cell, q); } if (o.extra) o.extra(M, T, l, r); }); }
  function H0(o, l) { return o.H > 0.03 && !(o.nostem && l); }
  /** 直莖：葉子沿莖螺旋著生 */
  function tstalk(o) { return tgen(function (M, T, l, r) {
    var b = pal(T, o.bark), n = o.n[l], R = o.R; limb(M, [[0, -0.04, 0, R], [o.bend || 0.02, o.H * 0.5, 0.01, R * 0.85], [0, o.H * 0.97, 0, R * 0.5]], l ? 1 : 2, 3, b, {});
    for (var i = 0; i < n; i++) { var f = i / Math.max(1, n - 1), a = i * (o.da || 2.39996) + 0.3, p = polar(a, mix(o.e[0], o.e[1], f)), y = o.H * mix(o.y0, 1, f), k = mix(1, o.top, f * f) * (0.94 + r() * 0.12) * [1, 1.08, 1.3][l]; card(M, [p.ca * R * 0.7, y, p.sa * R * 0.7], p.d, p.u, o.L * k, o.cell, Object.assign({}, o.q, { ny: l ? 1 : o.ny, nx: l ? 1 : 2, tint: mix(0.82, 1.08, f), tb: o.tb })); } }); }

  // 琴葉榕：小樹形，莖幹露出、少數直立的大葉；迷你琴葉榕：矮而密，從基部疊到頂的小葉，偏橄欖綠
  G.pl_fiddle = tstalk({ cell: "fiddle", n: [9, 7, 5], ny: 4, H: 1.0, y0: 0.42, L: 0.6, top: 0.85, e: [0.5, 1.3], R: 0.03, bend: 0.05, bark: ["#4f3a2c", "#8a6a4c"], q: { fold: 0.18, dr: 0.3 } });
  G.pl_bambino = tstalk({ cell: "bambino", n: [14, 9, 6], ny: 3, H: 0.52, y0: 0.08, L: 0.25, top: 0.7, e: [0.12, 1.15], R: 0.022, bark: ["#6a4a30", "#9a7450"], q: { fold: 0.3, dr: 0.12 } });
  G.pl_tineke = tstalk({ cell: "tineke", n: [12, 8, 5], ny: 3, H: 0.7, y0: 0.16, L: 0.42, top: 0.75, e: [0.35, 1.25], R: 0.02, bark: ["#7a5548", "#b98a78"], q: { fold: 0.2, dr: 0.1, wd: 1.15 } });
  G.pl_peperomia = tclump({ cell: "peperomia", n: [16, 11, 7], ny: 2, H: 0.34, D: 0.2, L: 0.2, e: [0.75, 0.1], fall: 0.75, sw: 0.014, st: ["#7d4a3c", "#a86a54"], q: { cup: 0.3, fold: 0.05, wd: 1.12 } });
  function zzp(cell, o) { return tgen(function (M, T, l, r) {               // 金錢樹：弧形肉質葉軸，兩側成對的寬披針葉、頂端一片
    var c = pal(T, o.st), n = [6, 5, 4][l], m = [6, 4, 3][l]; for (var i = 0; i < n; i++) { var a = i * 2.39996 + 0.3, ca = C(a), sa = S(a), f = i / n, H = o.H * (1 - f * 0.3) * (0.94 + r() * 0.12), R = o.R * (0.3 + 0.7 * f), sd = [-sa, 0, ca]; if (l) stem(M, 0, 0, ca * R, H, sa * R, 0.018, c[0], c[1], 0.03); else blade(M, 0, 0, 0, a, H, R, 0.017, 0, 2, c[0], c[1], 0.03);
      for (var j = 0; j <= m; j++) { var t = mix(0.24, 0.97, j / m), x = R * t * (0.5 + 0.5 * t), y = H * S(t * 1.57), fw = norm([ca * R * (0.5 + t), H * 1.57 * C(t * 1.57) + 0.12, sa * R * (0.5 + t)]), nn = norm([-ca * fw[1], Math.hypot(fw[0], fw[2]) + 0.25, -sa * fw[1]]), L = o.L * [1, 1.35, 1.6][l] * (0.8 + 0.3 * S(Math.PI * j / m)); if (j === m) { card(M, [ca * x, y, sa * x], fw, nn, L, cell, { nx: 1, tint: 1.08 }); break; } [-1, 1].forEach(function (q) { var d = norm([sd[0] * q * 0.85 + fw[0] * 0.75, fw[1] * 0.75, sd[2] * q * 0.85 + fw[2] * 0.75]); card(M, [ca * x, y + (q > 0 ? 0.02 : 0), sa * x], d, nn, L, cell, { nx: 1, tint: 0.85 + 0.2 * t + r() * 0.1 }); }); } } }); }
  G.pl_zz = zzp("zz", { st: ["#2f5e3c", "#6a9a5a"], H: 0.8, R: 0.42, L: 0.2 });
  G.pl_raven = zzp("raven", { st: ["#2a2530", "#4a4452"], H: 0.62, R: 0.46, L: 0.2 });
  // 羽狀葉：整片葉畫在一張貼圖，拱起下垂
  G.pl_parlour = tclump({ cell: "parlour", n: [13, 9, 6], ny: 3, H: 0.42, D: 0.09, L: 0.62, e: [1.45, 0.45], fall: 0.45, sw: 0.012, q: { dr: 0.45, fold: 0.15, wi: 0.07 }, st: ["#4a7a3a", "#8ab85c"] });
  G.pl_maidenhair = tclump({ cell: "maidenhair", n: [13, 8, 5], ny: 3, H: 0.16, D: 0.09, L: 0.46, e: [1.4, 0.45], fall: 0.5, sw: 0.005, q: { dr: 0.4, wi: 0.08 }, st: ["#2a1c1a", "#33231f"] });
  G.pl_rabbitfoot = tclump({ cell: "rabbitfoot", n: [11, 8, 5], ny: 3, H: 0.12, D: 0.06, L: 0.62, e: [1.2, 0.15], fall: 0.5, sw: 0.007, q: { dr: 0.5, wi: 0.06, wd: 1.25 }, st: ["#5a4028", "#8a6a40"], extra: function (M, T, l, r) { var b = pal(T, ["#8a6440", "#d0a878"]); [0.3, 1.8, 3.2, 4.9].slice(0, [4, 2, 0][l]).forEach(function (a) { var L = 0.26 + r() * 0.08; limb(M, [[0, 0.07, 0, 0.026], [C(a) * L * 0.55, 0.075, S(a) * L * 0.55, 0.024], [C(a) * L, 0.0, S(a) * L, 0.012]], 1, 3, b, {}); }); } });
  G.pl_pilea = tclump({ cell: "pilea", n: [17, 11, 7], ny: 2, H: 0.5, D: 0.36, L: 0.2, e: [0.25, -0.75], fall: 0.72, sw: 0.007, st: ["#6a5638", "#98b468"], q: { t0: 0.68, cup: 0.12 } });
  // 絨葉花燭：長心形尖尾、低垂、葉多；晶葉花燭：寬圓大葉、半直立、葉少
  G.pl_clarinervium = tclump({ cell: "clarinervium", n: [9, 6, 4], ny: 4, H: 0.36, D: 0.24, L: 0.37, e: [-0.15, -0.8], q: { t0: 0.235, flip: 1, fold: 0.12, dr: 0.12 } });
  G.pl_crystalhope = tclump({ cell: "crystalhope", n: [7, 5, 4], ny: 5, H: 0.56, D: 0.3, L: 0.42, e: [-0.5, -1.0], a: 1.3, fall: 0.55, sw: 0.015, st: ["#5a8a5a", "#a8cc98"], q: { t0: 0.26, flip: 1, fold: 0.1, cup: 0.08 } });
  G.pl_whitestar = tclump({ cell: "whitestar", n: [10, 7, 5], ny: 4, H: 0.12, D: 0.07, L: 0.44, e: [1.25, 0.35], st: ["#8a4a5c", "#b88a80"], q: { fold: 0.25, dr: 0.35 } });
  G.pl_ctenanthe = tclump({ cell: "ctenanthe", n: [10, 7, 5], ny: 4, H: 0.12, D: 0.06, L: 0.3, e: [0.95, 0.12], q: { fold: 0.15, dr: 0.15 } });
  G.pl_rattlesnake = tclump({ cell: "rattlesnake", n: [10, 7, 5], ny: 4, H: 0.02, D: 0.05, L: 0.68, e: [1.5, 0.95], q: { fold: 0.3, dr: 0.12, wd: 1.15 } });
  G.pl_triostar = tclump({ cell: "triostar", alt: ["triback", 5], n: [20, 13, 8], ny: 2, H: 0.02, D: 0.04, L: 0.5, e: [1.4, 0.3], q: { fold: 0.3, dr: 0.18 } });
  G.pl_tillandsia = tgen(function (M, T, l, r) {                          // 空氣鳳梨：葉基寬、一路收細，先上揚再往外彎、葉尖捲曲
    var c = pal(T, ["#3c6654", "#6f9a80", "#a9c6ae"]), n = [25, 18, 14][l], sg = [4, 2, 1][l]; for (var i = 0; i < n; i++) { var f = (i + 0.5) / n, a = i * 2.39996 + r() * 0.3, L = 0.46 * (0.8 + r() * 0.35), e = mix(1.5, 0.75, f), bend = mix(0.5, 1.75, f) * (0.8 + r() * 0.45), curl = i % 3 === 0 ? -1.5 : 0.5, x = 0.012, y = 0.02, z = 0, P = null, tw = 0; for (var j = 0; j <= sg; j++) { var t = j / sg, W = 0.021 * [1, 1.3, 2][l] * Math.pow(1 - t, 0.75), ca = C(a + tw), sa = S(a + tw), nn = [-ca * S(e) * 0.7, 1, -sa * S(e) * 0.7], cc = t < 0.5 ? mix3(c[0], c[1], t * 2) : mix3(c[1], c[2], t * 2 - 1), px = x, pz = z; if (j === sg) { M.t(P[0], P[1], M.v([px, y, pz], nn, cc, 0.05)); break; } var Q = [M.v([px - sa * W, y, pz + ca * W], nn, cc, 0.05 * t), M.v([px + sa * W, y, pz - ca * W], nn, cc, 0.05 * t)]; if (P) { M.t(P[0], P[1], Q[1]); M.t(P[0], Q[1], Q[0]); } P = Q; x += ca * C(e) * L / sg; z += sa * C(e) * L / sg; y += S(e) * L / sg; e -= bend / sg * (j >= sg - 2 && l === 0 ? (curl < 0 ? -0.9 : 1.5) : 1); tw += (i % 2 ? 0.16 : -0.16); if (y < 0.012) y = 0.012; } } });
  G.pl_cylindrica = tgen(function (M, T, l, r) {                          // 棒葉虎尾蘭：圓棒葉、深色橫帶與直溝（貼圖）、尖端木質色，扇形排開
    var w0 = [[1, 1, 1], [0.8, 0.8, 0.8]], n = [9, 7, 5][l], sg = [3, 2, 1][l]; for (var i = 0; i < n; i++) { var u = i / (n - 1) * 2 - 1, L = 0.86 - Math.abs(u) * 0.3 + (i % 2) * 0.08, z = (i % 2 ? 0.045 : -0.045), ln = u * 0.62, R = 0.032, k0 = M.w.length / 2, cl = C(ln), sl = S(ln); limb(M, [[u * 0.09, -0.02, z, R * 0.9], [u * 0.09 + sl * L * 0.35, cl * L * 0.35, z * 1.4, R], [u * 0.09 + sl * L * 0.7, cl * L * 0.7, z * 1.8, R * 0.82], [u * 0.09 + sl * L, cl * L, z * 2, 0.004]], sg, 3, i % 2 ? [w0[1], w0[0]] : [w0[0], w0[0]], {}); for (var v = k0; v < M.w.length / 2; v++) M.uv[v] = cuv(CELL.cylindrica, [-0.9, -0.1, 0.75][(v - k0) % 3], Math.floor((v - k0) / 3) / sg); } });
  G.pl_violet = tclump({ cell: "violetleaf", n: [9, 7, 5], ny: 2, H: 0.05, D: 0.05, L: 0.27, e: [0.55, 0.08], fall: 0.3, sw: 0.012, q: { fold: 0.12, dr: 0.18 }, extra: function (M, T, l, r) {   // 非洲堇：五片圓瓣的花聚成半球
    var n = [12, 7, 4][l]; for (var i = 0; i < n; i++) { var f = (i + 0.4) / n, a = i * 2.39996 + 0.4, t = Math.acos(1 - f * 0.8), d = 0.115, o = [C(a) * S(t) * d, 0.13 + C(t) * 0.09, S(a) * S(t) * d], N = norm([C(a) * S(t), C(t) + 0.25, S(a) * S(t)]), y = norm([-N[0] * N[1], 1 - N[1] * N[1] + 0.001, -N[2] * N[1]]), k = i % 3 === 1 ? 0 : 0.5, z = 0.118 * [1, 1.2, 1.6][l]; card(M, o, y, N, z, "flower", { t0: 0.5, ny: l ? 1 : 2, nx: l ? 1 : 2, v0: k, v1: k + 0.5, cup: 0.5, tint: 0.95 + r() * 0.12, wi: 0 }); } } });
  G.pl_lithops = tgen(function (M, T, l, r) {                             // 生石花：圓鼓的肉葉，頂面的裂縫、裂紋與顆粒畫在貼圖
    var c = pal(T, ["#746a60", "#a39787", "#b8ab9a"]), Q = [[0.02, 0.05, 1, 0.3], [0.27, 0.02, 0.84, 1.3], [-0.25, 0.07, 0.88, 2.2], [0.1, -0.21, 0.8, 0.7], [0.17, 0.27, 0.62, 2.7]], np = [7, 6, 4][l], P = l ? [[0, 0.9], [0.82, 0.86]] : [[0, 0.86], [0.42, 1.03], [0.84, 0.92]];
    Q.forEach(function (q, qi) { var R = 0.135 * q[2], H = 0.17 * q[2] + 0.015, G2 = P.map(function (p, k) { var o = []; for (var j = 0; j < np; j++) { var a = (j + (k % 2) * 0.5) / np * TAU, x = C(a), z = S(a); o.push(M.v([q[0] + x * R * p[1] * 1.1, H * p[0], q[1] + z * R * p[1]], [x, k * 0.35, z], c[k], 0)); } return o; }), n = P.length - 1, top = [], j, k, h;
      for (j = 0; j < np; j++) { var a = (j + (n % 2) * 0.5) / np * TAU, x = C(a), z = S(a), b = a + q[3], v = M.v([q[0] + x * R * P[n][1] * 1.1, H * P[n][0], q[1] + z * R * P[n][1]], [x * 0.75, 0.75, z * 0.75], [0.84, 0.8, 0.8], 0); M.uv[v] = cuv(CELL.lithops, C(b) * 0.9, 0.25 + S(b) * 0.225 + (qi % 2) * 0.5); top.push(v); }
      var o = M.v([q[0], H, q[1]], [0, 1, 0], [0.9, 0.86, 0.86], 0); M.uv[o] = cuv(CELL.lithops, 0, 0.25 + (qi % 2) * 0.5);
      for (j = 0; j < np; j++) { h = (j + 1) % np; for (k = 0; k < n; k++) if (k % 2) { M.t(G2[k][j], G2[k + 1][h], G2[k][h]); M.t(G2[k][j], G2[k + 1][j], G2[k + 1][h]); } else { M.t(G2[k][j], G2[k + 1][j], G2[k][h]); M.t(G2[k][h], G2[k + 1][j], G2[k + 1][h]); } M.t(top[j], o, top[h]); } }); });


  var FL = [12, 26, 90], TR = [28, 65, 900];
  [["monstera", "龜背芋", "🌿", "shrub"], ["snake", "虎尾蘭", "🌿", "shrub"], ["orbifolia", "圓葉竹芋", "🌿", "shrub"], ["perle", "紐倫堡珍珠", "🪴", "shrub"],
   ["lilyvalley", "鈴蘭", "🌼", "flower"], ["phalaenopsis", "蝴蝶蘭", "🌸", "flower"], ["bleeding", "荷包牡丹", "💗", "flower"], ["foxglove", "毛地黃", "🌷", "flower"],
   ["strawberry", "草莓", "🍓", "shrub"], ["watermelon", "西瓜", "🍉", "shrub"], ["dragonfruit", "火龍果", "🌵", "shrub"], ["apple", "蘋果樹", "🍎", "tree"],
   ["fiddle", "琴葉榕", "🌿", "shrub"], ["bambino", "迷你琴葉榕", "🌿", "shrub"], ["tineke", "斑葉橡膠樹", "🌿", "shrub"], ["peperomia", "圓葉椒草", "🌿", "shrub"], ["zz", "金錢樹", "🌿", "shrub"], ["raven", "黑金錢樹", "🌿", "shrub"], ["parlour", "袖珍椰子", "🌿", "shrub"], ["maidenhair", "鐵線蕨", "🌿", "shrub"], ["rabbitfoot", "兔腳蕨", "🌿", "shrub"], ["pilea", "鏡面草", "🌿", "shrub"], ["silverdragon", "銀龍觀音蓮", "🌿", "shrub"], ["cuprea", "銅葉觀音蓮", "🌿", "shrub"], ["polly", "亞馬遜觀音蓮", "🌿", "shrub"], ["clarinervium", "絨葉花燭", "🌿", "shrub"], ["crystalhope", "晶葉花燭", "🌿", "shrub"], ["whitestar", "白雪公主竹芋", "🌿", "shrub"], ["ornata", "條紋竹芋", "🌿", "shrub"], ["maranta", "紅脈豹紋竹芋", "🌿", "shrub"], ["freddie", "佛萊迪竹芋", "🌿", "shrub"], ["ctenanthe", "櫛花竹芋", "🌿", "shrub"], ["rattlesnake", "響尾蛇竹芋", "🌿", "shrub"], ["triostar", "三色竹芋", "🌿", "shrub"], ["tillandsia", "空氣鳳梨", "🌿", "shrub"], ["cylindrica", "棒葉虎尾蘭", "🌿", "shrub"], ["violet", "非洲堇", "🌿", "shrub"], ["strelitzia", "天堂鳥", "🌿", "shrub"], ["flytrap", "捕蠅草", "🌿", "shrub"], ["lithops", "生石花", "🌿", "shrub"]
  ].forEach(function (p, i) { var id = "eco_pl_" + p[0]; K.def(id, p[1], p[2], p[3], "pl_" + p[0], 3 + i, w.MFWorld.ECO_CODEX_TRIS[id], p[3] === "tree" ? TR : FL, p[3] === "tree" ? 2 : 1, p[3] === "tree" ? [{ x: 0, z: 0, r: 0.32, h: 2 }] : []); E.defs[id].codex = p[0]; if (CELL[p[0]] || /^(tillandsia|violet)$/.test(p[0])) E.defs[id].tex = TEX; });
})(window);
