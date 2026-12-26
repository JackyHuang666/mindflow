/*!
 * MFWorld 輕量植物庫（垂柳、雲杉、竹叢、灌木、花草）— 在 world-eco.js 之後載入
 *   每種都是 fn(THREE, lod, seed) → BufferGeometry，三階距離模型，全部共用同一個材質、不用貼圖。
 *   新增一種：寫一個生成器 → 檔尾 K.def 登記；面數超過類別上限會直接報錯。
 */
(function (w) {
  "use strict";
  var E = w.MFWorld.eco, K = E.kit, G = E.generators, Mesh = K.Mesh, pal = K.pal, mix = K.mix, mix3 = K.mix3, norm = K.norm, TAU = Math.PI * 2;

  /* ── 共用零件 ── */
  /** 彎曲葉條：面數＝段數×2－1。a 方向、h 高、ln 外傾、W 半寬、droop 末端下垂 */
  function blade(M, x, y, z, a, h, ln, W, droop, seg, c0, c1, wind) {
    var ox = Math.cos(a), oz = Math.sin(a), n = [ox * 0.4, 1, oz * 0.4], L = null;
    for (var j = 0; j <= seg; j++) {
      var t = j / seg, k = ln * t * (0.5 + 0.5 * t), yy = y + h * Math.sin(t * (1.57 + droop)), ww = W * (1 - t * t * 0.7), c = mix3(c0, c1, t), wi = wind * t * t;
      if (j === seg) { var e = M.v([x + ox * k, yy, z + oz * k], n, c, wi); M.t(L[0], L[1], e); return; }
      var P = [M.v([x + ox * k - oz * ww, yy, z + oz * k + ox * ww], n, c, wi), M.v([x + ox * k + oz * ww, yy, z + oz * k - ox * ww], n, c, wi)];
      if (L) { M.t(L[0], L[1], P[1]); M.t(L[0], P[1], P[0]); } L = P;
    }
  }
  /** 對折菱形葉：2 面 */
  function leaf(M, p, dir, side, up, L, W, c, wind, leafy) {
    function at(l, s, u) { return [p[0] + dir[0] * l + side[0] * s + up[0] * u, p[1] + dir[1] * l + side[1] * s + up[1] * u, p[2] + dir[2] * l + side[2] * s + up[2] * u]; }
    var a = M.v(at(0, 0, 0), up, c, wind, leafy), b = M.v(at(L * 0.45, W, W * 0.35), up, c, wind, leafy), d = M.v(at(L * 0.45, -W, W * 0.35), up, c, wind, leafy), e = M.v(at(L, 0, 0), up, mix3(c, [1, 1, 0.8], 0.08), wind, leafy);
    M.t(a, b, e); M.t(a, e, d);
  }
  /** 小花球／花穗：20 面球拉長，丟掉朝下的面 */
  function bud(M, T, x, y, z, rx, ry, c0, c1, wind, leafy, det) {
    var S = K.ico(T, det || 0), id = S.v.map(function (d) { return M.v([x + d[0] * rx, y + d[1] * ry, z + d[2] * rx], [d[0], d[1] + 0.35, d[2]], mix3(c0, c1, K.clamp(d[1] * 0.6 + 0.5, 0, 1)), wind, leafy); });
    S.t.forEach(function (t) { if (S.v[t[0]][1] < -0.1 && S.v[t[1]][1] < -0.1 && S.v[t[2]][1] < -0.1) return; M.t(id[t[0]], id[t[1]], id[t[2]]); });
  }
  /** 四角花穗：8 面 */
  function spike(M, x, y, z, r, h, lx, lz, c0, c1, wind) {
    var b = M.v([x, y, z], [0, 1, 0], c0, wind), t = M.v([x + lx, y + h, z + lz], [0, 1, 0], c1, wind * 1.2), R = [], i;
    for (i = 0; i < 4; i++) { var a = i / 4 * TAU + x * 9; R.push(M.v([x + lx * 0.35 + Math.cos(a) * r, y + h * 0.35, z + lz * 0.35 + Math.sin(a) * r], [Math.cos(a), 0.5, Math.sin(a)], mix3(c0, c1, 0.45), wind)); }
    for (i = 0; i < 4; i++) { M.t(b, R[i], R[(i + 1) % 4]); M.t(R[i], t, R[(i + 1) % 4]); }
  }
  function stem(M, x0, z0, x1, y1, z1, W, c0, c1, wind) { var n = [x1, 1, z1]; M.t(M.v([x0 - W, 0, z0], n, c0, 0), M.v([x0 + W, 0, z0], n, c0, 0), M.v([x1, y1, z1], n, c1, wind)); }
  var limb = K.limb;
  K.blade = blade; K.leaf = leaf; K.bud = bud; K.spike = spike; K.stem = stem;   // 給花叢等擴充檔共用

  /* ── 樹 ── */
  G.tree_willow = function (T, lod, s) {                                 // 垂柳：寬圓樹冠，柳條從樹冠各高度貼著往下披，直到近地面
    var r = K.rng(s), M = new Mesh(), bk = pal(T, ["#463a2d", "#8c7760"]), c = pal(T, ["#4a7a37", "#7fa947", "#bcd16c"]), i, j, k, na = [5, 4, 2][lod];
    limb(M, [[-0.15, -0.12, 0, 0.5], [0.12, 0.7, 0.05, 0.32], [-0.08, 1.6, 0, 0.27], [0.1, 2.6, 0, 0.18]], [4, 3, 1][lod], [7, 5, 3][lod], bk, { flare: 1, flat: 1 });
    var B = [{ p: [0.1, 4.05, 0], r: 1.6, q: 0.68, k: 2, tint: 0.02 }, { p: [-1.05, 3.7, 0.35], r: 1.05, q: 0.72, k: 5, tint: -0.05 }, { p: [1.1, 3.75, -0.3], r: 1.0, q: 0.75, k: 7, tint: 0.05 }];
    for (i = 0; i < na; i++) { var a = i / na * TAU + 0.4; if (lod < 2) limb(M, [[0, 1.75 + (i % 3) * 0.2, 0, 0.16], [Math.cos(a) * 0.6, 2.9, Math.sin(a) * 0.6, 0.1], [Math.cos(a) * 1.15, 3.7, Math.sin(a) * 1.15, 0.05]], lod ? 1 : 2, 3, bk); }
    // 柳條：起點在樹冠表面，先貼著樹冠往外，再垂直落下
    var ns = [44, 24, 12][lod], nl = [18, 12, 8][lod], sg = [7, 4, 2][lod];
    function start(i, n, lo, hi) { var b = i * 2.39996, el = mix(lo, hi, ((i * 0.7549) % 1)), ox = Math.cos(b), oz = Math.sin(b), rx = 2.0 * Math.cos(el), rz = 1.6 * Math.cos(el); return { x: ox * rx + 0.05, z: oz * rz, y: 3.85 + 1.2 * Math.sin(el), ox: ox, oz: oz, el: el }; }
    function path(o, end, sw) { return function (t) { var u = (0.18 + 0.75 * Math.sin(o.el)) * Math.sin(Math.min(1, t * 2.4) * 1.57), g = Math.pow(t, 1.0 + 0.9 * Math.sin(Math.max(0, o.el))); return [o.x + o.ox * u - o.oz * sw * t * t, o.y - (o.y - end) * g, o.z + o.oz * u + o.ox * sw * t * t]; }; }
    for (i = 0; i < nl; i++) {                                           // 內層：較寬、較暗的柳簾，撐出份量
      var o = start(i, nl, -0.15, 0.25), P = path(o, 0.9 + r() * 1.3, (r() - 0.5) * 0.3), W = [0.2, 0.28, 0.5][lod], sL = [3, 2, 1][lod], pv = null, n = [o.ox, 0.4, o.oz], d = mix3(c[0], c[1], 0.15 + r() * 0.4);
      for (j = 0; j <= sL; j++) { var t = j / sL, p = P(t), w2 = W * (1 - t * 0.55), cc = mix3(d, c[0], t * 0.5); if (j === sL) { M.t(pv[0], pv[1], M.v(p, n, cc, 0.18)); break; } var q = [M.v([p[0] - o.oz * w2, p[1], p[2] + o.ox * w2], n, cc, 0.18 * t), M.v([p[0] + o.oz * w2, p[1], p[2] - o.ox * w2], n, cc, 0.18 * t)]; if (pv) { M.t(pv[0], pv[1], q[1]); M.t(pv[0], q[1], q[0]); } pv = q; }
    }
    for (i = 0; i < ns; i++) {                                           // 外層：細長柳葉一片接一片，葉尖朝下
      o = start(i, ns, -0.2, 0.95); P = path(o, 0.4 + r() * 1.5, (r() - 0.5) * 0.4); W = [0.085, 0.15, 0.32][lod]; var col = mix3(c[1], c[2], K.clamp(0.15 + o.el * 0.6 + (r() - 0.5) * 0.5, 0, 1));
      for (k = 0; k < sg; k++) { var t0 = k / sg, p0 = P(t0), p1 = P(Math.min(1, (k + 0.35) / sg)), p2 = P(Math.min(1.04, (k + 1.45) / sg)), sd = k % 2 ? 1 : -1, nn = [o.ox + o.oz * sd * 0.3, 0.5, o.oz - o.ox * sd * 0.3], wi = 0.24 * t0, c2 = mix3(col, c[1], t0 * 0.5);
        M.t(M.v([p0[0] - o.oz * sd * 0.02, p0[1], p0[2] + o.ox * sd * 0.02], nn, c2, wi), M.v([p1[0] + o.oz * sd * W, p1[1], p1[2] - o.ox * sd * W], nn, mix3(c2, c[2], 0.3), wi), M.v([p2[0] + o.oz * sd * 0.03, p2[1], p2[2] - o.ox * sd * 0.03], nn, c2, 0.24 * Math.min(1, t0 + 0.2))); }
    }
    K.foliage(M, T, B, { detail: [1, 0, 0][lod], under: 0.45, grow: [0.97, 1.1, 1.15][lod], col: c, center: [0, 3, 0], seed: s, span: 1.35, fluff: "leaf", lift: 0.18, budget: lod ? 0 : 898, leaves: [200, 24, 0][lod], leaf: [0.8, 1.2, 0][lod], leafW: 0.16, tip: c[2], wind: 0.08, windY: 2, windH: 4, dapple: -1.4 });
    return M.build(T);
  };

  G.tree_spruce = function (T, lod, s) {                                 // 雲杉：下垂的鋸齒枝層
    var r = K.rng(s), M = new Mesh(), g = pal(T, ["#1c4a42", "#3b7a5c", "#9cc487"]), nt = [8, 6, 4][lod], np = [11, 8, 5][lod];
    K.tube(M, [[0, -0.1, 0, 0.28], [0, 1.3, 0, 0.18]], [6, 5, 3][lod], pal(T, ["#4a372c", "#7c5a45"]), 0);
    for (var i = 0; i < nt; i++) {
      var f = i / (nt - 1), y = mix(1.0, 5.1, f), R = mix(1.75, 0.5, Math.pow(f, 0.9)), h = mix(1.35, 1.15, f) + (lod === 2 ? 0.65 * (1 - f) : 0), a0 = r() * TAU, wi = 0.02 + 0.07 * f, ap = M.v([0, y + h, 0], [0, 1, 0], mix3(g[1], g[2], 0.3 + f * 0.4), wi, 1.8), md = [], rm = [], k;
      for (k = 0; k < np * 2; k++) { var a = a0 + k / (np * 2) * TAU, o = k % 2 === 0, q = R * (o ? 0.95 + r() * 0.14 : 0.7), ca = Math.cos(a), sa = Math.sin(a); rm.push(M.v([ca * q, y + (o ? -0.16 : 0.12), sa * q], [ca, 0.55, sa], o ? mix3(g[1], g[2], 0.45 + f * 0.3) : g[0], wi, 1.8)); }
      if (lod < 2) { for (k = 0; k < np; k++) { a = a0 + (k * 2) / (np * 2) * TAU; ca = Math.cos(a); sa = Math.sin(a); md.push(M.v([ca * R * 0.42, y + h * 0.4, sa * R * 0.42], [ca, 0.8, sa], mix3(g[0], g[1], 0.6 + f * 0.4), wi, 1.8)); }
        for (k = 0; k < np; k++) { var e = (k + 1) % np; M.t(ap, md[e], md[k]); M.t(md[k], rm[k * 2 + 1], rm[k * 2]); M.t(md[k], md[e], rm[k * 2 + 1]); M.t(md[e], rm[e * 2], rm[k * 2 + 1]); }
      } else for (k = 0; k < np * 2; k++) M.t(ap, rm[(k + 1) % (np * 2)], rm[k]);
    }
    return M.build(T);
  };
  G.tree_bamboo = function (T, lod, s) {
    var r = K.rng(s), M = new Mesh(), c = pal(T, ["#4a8546", "#93bb58", "#2a653b", "#74a84e", "#a5c763"]), nc = [11, 9, 6][lod];
    for (var i = 0; i < nc; i++) {
      var a = i * 2.4, d = 0.15 + Math.sqrt(i / 11) * 0.85, x = Math.cos(a) * d, z = Math.sin(a) * d, H = 4.4 + r() * 1.8, ln = 0.35 + r() * 0.6, R = 0.05 + r() * 0.018, col = mix(0, 0.5, r());
      function at(t) { return [x + Math.cos(a) * ln * t * t, H * t, z + Math.sin(a) * ln * t * t]; }
      var ks = [[0, 0.33, 0.66, 1], [0, 0.5, 1], [0, 1]][lod], pv = null, sd = lod === 2 ? 2 : 3;
      ks.forEach(function (t, j) { var p = at(t), ring = []; for (var k = 0; k < sd; k++) { var b = k / sd * TAU, q = R * (1 - t * 0.55) * (lod === 2 ? 1.6 : 1); ring.push(M.v([p[0] + Math.cos(b) * q, p[1], p[2] + Math.sin(b) * q], [Math.cos(b), 0.15, Math.sin(b)], mix3(mix3(c[0], c[1], col), c[4], j % 2 ? 0.45 : 0), 0.14 * t * t)); }
        if (pv) for (k = 0; k < (sd === 2 ? 1 : sd); k++) { var e = (k + 1) % sd; M.t(pv[k], ring[k], ring[e]); M.t(pv[k], ring[e], pv[e]); } pv = ring; });
      var nl = [30, 12, 5][lod], big = [1, 1.7, 3][lod];
      for (var j = 0; j < nl; j++) { var t = 0.42 + 0.6 * (j + r()) / nl, p = at(Math.min(1, t)), b = r() * TAU, o = r() * 0.42 * (1.35 - t), dir = norm([Math.cos(b), -0.35 - r() * 0.5, Math.sin(b)]); leaf(M, [p[0] + Math.cos(b) * o, p[1] + 0.1, p[2] + Math.sin(b) * o], dir, [-Math.sin(b), 0, Math.cos(b)], norm([Math.cos(b) * 0.5, 1, Math.sin(b) * 0.5]), (0.56 + r() * 0.26) * Math.sqrt(big), 0.085 * big, mix3(c[2], c[4], K.clamp((t - 0.4) * 1.1 + r() * 0.3, 0, 1)), 0.16 * t); }
    }
    return M.build(T);
  };

  /* ── 灌木 ── */
  G.shrub_hydrangea = function (T, lod, s) {
    var r = K.rng(s), M = new Mesh(), g = pal(T, ["#2b6142", "#5b9a50"]), hue = pal(T, ["#5a6fd0", "#b9c8ff", "#9a62c9", "#e6c4f7", "#d8709f", "#ffd3e2"]), nh = [7, 5, 3][lod], nl = [17, 7, 3][lod], i;
    bud(M, T, 0, 0.2, 0, 0.44, 0.36, g[0], mix3(g[0], g[1], 0.5), 0, 3, 0);
    for (i = 0; i < nl; i++) { var a = i * 2.4, d = 0.22 + 0.3 * Math.sqrt(i / nl), el = 1 - i / nl, dir = norm([Math.cos(a), 0.15 + el * 0.5, Math.sin(a)]); leaf(M, [Math.cos(a) * d, 0.03 + el * 0.36, Math.sin(a) * d], dir, [-Math.sin(a), 0, Math.cos(a)], norm([Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4]), 0.36 * [1, 1.3, 1.7][lod], 0.11 * [1, 1.6, 2.2][lod], mix3(g[0], g[1], el * 0.7 + r() * 0.3), 0.02); }
    for (i = 0; i < nh; i++) { a = i * 2.4 + 0.4; d = i ? 0.36 : 0; var R = 0.2 + r() * 0.04, h = i ? 0.42 + r() * 0.14 : 0.62, k = (i % 3) * 2; bud(M, T, Math.cos(a) * d, h, Math.sin(a) * d, R * (lod === 2 ? 1.2 : 1), R * 0.85, hue[k], hue[k + 1], 0.03, 4.5); }
    return M.build(T);
  };
  G.shrub_azalea = function (T, lod, s) {
    var r = K.rng(s), M = new Mesh(), B = [{ p: [0, 0.4, 0], r: 0.5, q: 0.8, k: 2, tint: 0 }, { p: [0.4, 0.28, 0.2], r: 0.34, q: 0.85, k: 5, tint: 0.05 }], pk = pal(T, ["#d92f73", "#ff8fb6", "#ffe3ec"]), n = [22, 12, 6][lod];
    K.foliage(M, T, lod === 2 ? B.slice(0, 1) : B, { detail: [1, 0, 0][lod], grow: [1, 1.1, 1.3][lod], floor: 0, col: pal(T, ["#255a3e", "#478648", "#86b35a"]), center: [0.1, 0.05, 0], seed: s, leaves: 0, leaf: 0.2, wind: 0.03, windH: 1, dapple: 2.8 });
    for (var i = 0; i < n; i++) { var b = B[lod === 2 ? 0 : i % 4 === 3 ? 1 : 0], u = 0.12 + 0.86 * (i + 0.5) / n, a = i * 2.4, q = Math.sqrt(1 - u * u), d = [Math.cos(a) * q, u, Math.sin(a) * q], sd = norm([-d[2], 0.1, d[0]]), f = [sd[1] * d[2] - sd[2] * d[1], sd[2] * d[0] - sd[0] * d[2], sd[0] * d[1] - sd[1] * d[0]], L = 0.2 * [1, 1.4, 2][lod], R = b.r * 1.06;
      leaf(M, [b.p[0] + d[0] * R - f[0] * L / 2, b.p[1] + d[1] * R * b.q - f[1] * L / 2, b.p[2] + d[2] * R - f[2] * L / 2], f, sd, d, L, L * 0.5, mix3(pk[i % 2], pk[2], r() * 0.45), 0.03); }
    return M.build(T);
  };
  G.shrub_fern = function (T, lod, s) {
    var r = K.rng(s), M = new Mesh(), c = pal(T, ["#1f5535", "#4a9145", "#8cc058"]), nf = [14, 10, 6][lod], sg = [6, 3, 1][lod];
    for (var i = 0; i < nf; i++) {
      var a = i * 2.4 + r() * 0.3, L = 0.62 + r() * 0.28, up = 0.5 + r() * 0.28, ca = Math.cos(a), sa = Math.sin(a), n = [ca * 0.8, 0.8, sa * 0.8]; function at(t) { return [ca * L * t, up * Math.sin(t * 2.15) - 0.05, sa * L * t]; }
      for (var j = 0; j < sg; j++) { var t0 = j / sg * 0.92 + 0.06, t1 = (j + 1) / sg * 0.92 + 0.08, p0 = at(t0), p1 = at(t1), W = (lod === 2 ? 0.16 : 0.21 * Math.sin(0.5 + t0 * 2.4)), tm = Math.min(1, t1 + 0.06), pt = at(tm), k = mix3(c[0], c[2], t0 * 0.8 + r() * 0.15), wi = 0.05 * t0;
        for (var q = -1; q < 2; q += 2) M.t(M.v(p0, n, mix3(k, c[0], 0.4), wi), M.v(p1, n, k, wi), M.v([pt[0] - sa * W * q, pt[1] - 0.03, pt[2] + ca * W * q], n, k, wi)); }
    }
    return M.build(T);
  };

  /* ── 花草 ── */
  G.flower_lavender = function (T, lod, s) {
    var r = K.rng(s), M = new Mesh(), c = pal(T, ["#4f7a5a", "#9ab98a", "#5b3fa6", "#b79cf0"]), n = [13, 9, 6][lod], i, a, d;
    for (i = 0; i < [12, 6, 3][lod]; i++) blade(M, 0, 0, 0, i * 2.4, 0.26 + r() * 0.1, 0.28, 0.014 * [1, 1.6, 3][lod], 0.3, [2, 1, 1][lod], c[0], c[1], 0.03);
    for (i = 0; i < n; i++) { a = i * 2.4 + r() * 0.4; d = 0.07 + 0.25 * Math.sqrt(i / n); var x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.36 + r() * 0.16, H = 0.2 + r() * 0.06; stem(M, x * 0.35, z * 0.35, x, h + 0.03, z, 0.008, c[0], c[1], 0.05); if (lod < 2) spike(M, x, h, z, 0.032 * (lod ? 1.4 : 1), H, x * 0.25, z * 0.25, c[2], c[3], 0.06); else leaf(M, [x, h, z], [0, 1, 0], [1, 0, 0], [0, 0.6, 0.8], H, 0.06, mix3(c[2], c[3], 0.5), 0.06); }
    return M.build(T);
  };
  G.flower_tulip = function (T, lod, s) {
    var r = K.rng(s), M = new Mesh(), g = pal(T, ["#33704a", "#8fc07a"]), hue = pal(T, ["#c92f3e", "#ff8a7a", "#e8942a", "#ffe08a", "#8a3f9e", "#e5b3ef"]), n = [7, 6, 4][lod];
    for (var i = 0; i < n; i++) {
      var a = i * 2.4, d = i ? 0.1 + 0.2 * Math.sqrt(i / n) : 0, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.36 + r() * 0.12, k = (i % 3) * 2, R = 0.058 * [1, 1.15, 1.5][lod], j; stem(M, x, z, x, h + 0.02, z, 0.011, g[0], g[1], 0.05);
      for (j = 0; j < [2, 1, 1][lod]; j++) blade(M, x, 0, z, a + 1 + j * 2.8, 0.26 + r() * 0.06, 0.14, 0.03, 0, [2, 1, 1][lod], g[0], g[1], 0.02);
      var np = [6, 4, 3][lod], b = M.v([x, h, z], [0, 0.4, 0], hue[k], 0.05), mid = [], c2 = mix3(hue[k], hue[k + 1], 0.35);
      for (j = 0; j < np; j++) { var q = j / np * TAU; mid.push(M.v([x + Math.cos(q) * R, h + 0.05, z + Math.sin(q) * R], [Math.cos(q), 0.4, Math.sin(q)], c2, 0.05)); }
      for (j = 0; j < np; j++) { var e = (j + 1) % np; q = (j + 0.5) / np * TAU; M.t(b, mid[j], mid[e]); M.t(mid[j], M.v([x + Math.cos(q) * R * 0.8, h + 0.15, z + Math.sin(q) * R * 0.8], [Math.cos(q), 0.7, Math.sin(q)], hue[k + 1], 0.055), mid[e]); }
    }
    return M.build(T);
  };
  G.flower_lotus = function (T, lod, s) {                                // 荷花：原點在水面
    var r = K.rng(s), M = new Mesh(), g = pal(T, ["#2f7350", "#6cae6b", "#b6d98c"]), pk = pal(T, ["#fff4f2", "#ef7fa5", "#f3c24a"]), i, j;
    [[0, 0.62, 0.02, 0.42], [2.1, 0.72, 0.02, 0.36], [4.1, 0.62, 0.34, 0.34], [5.3, 0.5, 0.02, 0.27], [1.1, 0.38, 0.24, 0.28]].slice(0, [5, 4, 3][lod]).forEach(function (q, li) {
      var x = Math.cos(q[0]) * q[1], z = Math.sin(q[0]) * q[1], n = [8, 6, 4][lod], up = q[2] > 0.1, c = M.v([x, q[2] - (up ? 0.05 : 0), z], [0, 1, 0], g[2], up ? 0.02 : 0), R = [];
      for (j = 0; j <= n; j++) { var a = q[0] + 0.15 + j / n * (TAU - 0.3), k = q[3] * (0.95 + r() * 0.08); R.push(M.v([x + Math.cos(a) * k, q[2] + (up ? 0.03 * (j % 2) : 0), z + Math.sin(a) * k], [Math.cos(a) * 0.25, 1, Math.sin(a) * 0.25], mix3(g[0], g[1], 0.35 + li * 0.13), up ? 0.02 : 0)); }
      for (j = 0; j < n; j++) M.t(c, R[j + 1], R[j]); if (up && lod < 2) stem(M, x, z, x, q[2] - 0.05, z, 0.014, g[0], g[1], 0);
    });
    [[0.05, -0.05, 0.5, 1], [-0.3, 0.42, 0.34, 0.72]].slice(0, lod === 2 ? 1 : 2).forEach(function (f) {
      stem(M, f[0], f[1], f[0], f[2] + 0.03, f[1], 0.014, g[0], g[1], 0.02);
      [[9, 0.24, 0.2], [7, 0.17, 0.75], [4, 0.1, 1.3]].slice(0, [3, 2, 1][lod]).forEach(function (l, li) { var n = Math.max(4, Math.round(l[0] * [1, 0.7, 0.6][lod])); for (j = 0; j < n; j++) { var a = (j + li * 0.5) / n * TAU, ca = Math.cos(a), sa = Math.sin(a), e = l[2], L = l[1] * f[3], W = 0.055 * f[3] * [1, 1.3, 1.6][lod], dx = ca * Math.cos(e), dz = sa * Math.cos(e), dy = Math.sin(e), n0 = [ca * 0.4, 1, sa * 0.4], b = M.v([f[0], f[2], f[1]], n0, pk[0], 0.02), m0 = M.v([f[0] + dx * L * 0.55 - sa * W, f[2] + dy * L * 0.55 + 0.02, f[1] + dz * L * 0.55 + ca * W], n0, mix3(pk[0], pk[1], 0.3), 0.02), m1 = M.v([f[0] + dx * L * 0.55 + sa * W, f[2] + dy * L * 0.55 + 0.02, f[1] + dz * L * 0.55 - ca * W], n0, mix3(pk[0], pk[1], 0.3), 0.02), t = M.v([f[0] + dx * L, f[2] + dy * L + 0.05, f[1] + dz * L], n0, pk[1], 0.02); M.t(b, m0, m1); M.t(m0, t, m1); } });
      if (lod === 0) spike(M, f[0], f[2] - 0.01, f[1], 0.035 * f[3], 0.08, 0, 0, pk[2], pk[2], 0.02);
    });
    return M.build(T);
  };
  G.grass_silver = function (T, lod, s) {                                // 芒草
    var r = K.rng(s), M = new Mesh(), c = pal(T, ["#4d7a45", "#b9c878", "#d9c39a", "#fff6e2"]), nb = [24, 11, 6][lod], np = [11, 7, 5][lod], i;
    for (i = 0; i < nb; i++) blade(M, Math.cos(i) * 0.06, 0, Math.sin(i) * 0.06, i * 2.4, 0.7 + r() * 0.35, 0.4 + r() * 0.35, 0.014 * [1, 1.8, 3][lod], 0.75, [2, 1, 1][lod], c[0], c[1], 0.12);
    for (i = 0; i < np; i++) { var a = i * 2.4 + 1, d = 0.1 + r() * 0.28, h = 1.05 + r() * 0.35, x = Math.cos(a) * d, z = Math.sin(a) * d; stem(M, x * 0.2, z * 0.2, x, h + 0.02, z, 0.008, c[0], c[1], 0.14); if (lod < 2) spike(M, x, h, z, 0.045 * (lod ? 1.3 : 1), 0.36, Math.cos(a) * 0.16, Math.sin(a) * 0.16, c[2], c[3], 0.17); else leaf(M, [x, h, z], norm([Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4]), [-Math.sin(a), 0, Math.cos(a)], [Math.cos(a), 0.6, Math.sin(a)], 0.38, 0.09, c[3], 0.17); }
    return M.build(T);
  };

  /* ── 登記：id、名稱、圖示、類別、生成器、種子、面數、換模距離、投影階數、碰撞 ── */
  var TR = [28, 65, 900], SH = [16, 38, 160], FL = [12, 26, 90];
  function trunk(r, h) { return [{ x: 0, z: 0, r: r, h: h }]; }
  [
    ["eco_tree_willow", "垂柳", "🍃", "tree", "tree_willow", 8, [898, 268, 76], TR, 2, trunk(0.42, 2.4)],
    ["eco_tree_spruce", "雲杉", "🎄", "tree", "tree_spruce", 9, [364, 202, 46], TR, 2, trunk(0.4, 2)],
    ["eco_tree_bamboo", "竹叢", "🎋", "tree", "tree_bamboo", 7, [858, 324, 72], TR, 2, trunk(0.95, 4)],
    ["eco_shrub_hydrangea", "繡球花", "💠", "shrub", "shrub_hydrangea", 3, [178, 122, 78], SH, 1],
    ["eco_shrub_azalea", "杜鵑花叢", "🌺", "shrub", "shrub_azalea", 5, [150, 58, 30], SH, 1],
    ["eco_shrub_fern", "蕨類", "🌿", "shrub", "shrub_fern", 4, [168, 60, 12], SH, 0],
    ["eco_flower_lavender", "薰衣草", "🪻", "flower", "flower_lavender", 2, [153, 87, 21], FL, 0],
    ["eco_flower_tulip", "鬱金香", "🌷", "flower", "flower_tulip", 6, [133, 60, 32], FL, 0],
    ["eco_flower_lotus", "荷花（水面）", "🪷", "flower", "flower_lotus", 3, [140, 71, 23], FL, 0],
    ["eco_grass_silver", "芒草", "🌾", "grass", "grass_silver", 5, [171, 74, 21], FL, 0]
  ].forEach(function (a) { K.def.apply(null, a); });
})(window);
