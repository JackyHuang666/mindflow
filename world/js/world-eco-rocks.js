/*!
 * MFWorld 素材庫石頭 60 種（2027-01-02；含苔石 30 種造型）— 在 world-eco.js 之後載入
 *   每顆近景 ≤100 面（使用者規定），三階距離模型；全部共用一個材質、兩張 512 質感圖（tools/rocks/bake.py）。
 *   表面：0 裂紋、1 苔石起伏、2 火山氣孔、3 層理、4 礦物顆粒、5 亮石脈、6 暗石脈、7 崖壁（裂紋＋起伏＋灰白斑）。青苔長在朝上的面；每個像素只讀 2 次貼圖，凹凸由同一次取樣算出。
 *   新增一種：在 LIST 加一行 → 開 tools/rocks/view.html 看外觀與面數 → 把面數、碰撞填進 DIM。
 */
(function (w) {
  "use strict";
  var E = w.MFWorld.eco, K = E.kit, G = E.generators, TAU = Math.PI * 2, S = Math.sin, C = Math.cos;
  var clamp = K.clamp, mix3 = K.mix3, norm = K.norm, DIST = [22, 52, 320], FLOOR = -0.08;
  function smooth(a, b, v) { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }
  function wob(p, f, k) { return (S(p[0] * f + k) * C(p[1] * f * 1.13 + k * 1.7) + S(p[2] * f * 0.91 + k * 2.3 + p[0]) * 0.6) / 1.6; }

  /* ── 網格：每個面各自貼圖投影；法線在「平面」與「圓滑」之間 ── */
  function Rock(st, pal) { this.st = st; this.pal = pal; this.P = []; this.F = []; this.g = 0; }
  Rock.prototype.add = function (V, F, o) { var b = this.P.length, s = this, id = this.g++; V.forEach(function (v) { s.P.push(v); }); F.forEach(function (f) { s.F.push([f[0] + b, f[1] + b, f[2] + b, id, o || {}]); }); };
  Rock.prototype.build = function (T, r) {
    var P = this.P, st = this.st, pal = this.pal, N = P.map(function () { return [0, 0, 0]; }), top = 0.01, pos = [], nor = [], col = [], uv = [], rk = [], k0 = r() * 9;
    P.forEach(function (p) { top = Math.max(top, p[1]); });
    var L = this.F.map(function (f) {
      var a = P[f[0]], b = P[f[1]], c = P[f[2]], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      for (var i = 0; i < 3; i++) for (var j = 0; j < 3; j++) N[f[i]][j] += n[j]; return norm(n);
    });
    /* st.cr：夾角小的面共用圓滑法線，夾角大的保持銳利稜邊（鑿過的岩塊） */
    var at = null; if (st.cr) { at = P.map(function () { return []; }); this.F.forEach(function (f, q) { var A = P[f[0]], b = P[f[1]], c = P[f[2]], u = [b[0] - A[0], b[1] - A[1], b[2] - A[2]], v = [c[0] - A[0], c[1] - A[1], c[2] - A[2]], ar = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]); for (var i = 0; i < 3; i++) at[f[i]].push([q, ar]); }); }
    this.F.forEach(function (f, q) {
      var n = L[q], o = f[4], ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]), sm = o.sm == null ? st.sm : o.sm, sc = (o.sc || st.sc), t0 = 1 + (r() - 0.5) * 0.14, pl = o.pal || pal, ou = f[3] * 0.37, sf = o.s == null ? st.s : o.s;
      for (var i = 0; i < 3; i++) {
        var p = P[f[i]], h = clamp(p[1] / top, 0, 1), m = norm([n[0] + (norm(N[f[i]])[0] - n[0]) * sm, n[1] + (norm(N[f[i]])[1] - n[1]) * sm, n[2] + (norm(N[f[i]])[2] - n[2]) * sm]);
        if (at) { m = [0, 0, 0]; at[f[i]].forEach(function (e) { var l = L[e[0]]; if (l[0] * n[0] + l[1] * n[1] + l[2] * n[2] > st.cr) { m[0] += l[0] * e[1]; m[1] += l[1] * e[1]; m[2] += l[2] * e[1]; } }); m = m[0] || m[1] || m[2] ? norm(m) : n; }
        var c = h < 0.5 ? mix3(pl[0], pl[1], h * 2) : mix3(pl[1], pl[2], h * 2 - 1), ao = 0.5 + 0.5 * smooth(-0.06, 0.3 * Math.min(1, top), p[1]), g = t0 * ao * (1 + 0.1 * wob(p, 2.3, k0)) * (0.9 + 0.1 * m[1]) * (o.dk || 1);
        pos.push(p[0], p[1], p[2]); nor.push(m[0], m[1], m[2]); col.push(c[0] * g, c[1] * g, c[2] * g);
        if (ay > ax && ay > az) uv.push(p[0] * sc + ou, p[2] * sc); else if (ax > az) uv.push(p[2] * sc + ou, p[1] * sc); else uv.push(p[0] * sc + ou, p[1] * sc);
        rk.push(sf, clamp((o.moss == null ? st.moss : o.moss) * (smooth(0.25, 0.85, m[1]) * (0.45 + 0.55 * h) + 0.18 * wob(p, 2.9, k0 + 3)), 0, 1), o.ro == null ? st.ro : o.ro, o.glow == null ? st.glow || 0 : o.glow);
      }
    });
    var g = new T.BufferGeometry(); [["position", pos, 3], ["normal", nor, 3], ["color", col, 3], ["uv", uv, 2], ["aRock", rk, 4]].forEach(function (a) { g.setAttribute(a[0], new T.Float32BufferAttribute(a[1], a[2])); });
    var ix = []; for (var i = 0; i < pos.length / 3; i++) ix.push(i); g.setIndex(ix); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  };

  /* ── 外形工具 ── */
  var BALLS = {};
  function ball(T, n) {                                                // n＝面數 80／32／20／8，共用頂點
    if (BALLS[n]) return BALLS[n]; if (n === 80 || n === 20) return (BALLS[n] = K.ico(T, n === 80 ? 1 : 0));
    if (n < 0) {                                                       // 負數＝方塊，每邊切 |n| 格（有明確的角，方岩、玄武岩塊用）
      var q = -n, vm = {}, vv = [], tt = [], at = function (p) { var k = p.join(); if (vm[k] == null) { vm[k] = vv.length; vv.push(p.map(function (e) { return e / q * 2 - 1; })); } return vm[k]; };
      for (var d = 0; d < 3; d++) for (var sd = 0; sd < 2; sd++) for (var u = 0; u < q; u++) for (var w2 = 0; w2 < q; w2++) { var P4 = [[u, w2], [u + 1, w2], [u + 1, w2 + 1], [u, w2 + 1]].map(function (e) { var p = []; p[d] = sd * q; p[(d + 1) % 3] = e[0]; p[(d + 2) % 3] = e[1]; return at(p); }); if (!sd) P4.reverse(); tt.push([P4[0], P4[1], P4[2]], [P4[0], P4[2], P4[3]]); }
      return (BALLS[n] = { v: vv, t: tt, box: true });
    }
    var g = new T.OctahedronGeometry(1, n === 32 ? 1 : 0), a = g.attributes.position.array, map = {}, v = [], t = [], tri = [];
    for (var i = 0; i < a.length; i += 3) { var k = [a[i], a[i + 1], a[i + 2]].map(function (q) { return Math.round(q * 1e3); }).join(); if (map[k] == null) { map[k] = v.length; v.push([a[i], a[i + 1], a[i + 2]]); } tri.push(map[k]); if (tri.length === 3) { t.push(tri); tri = []; } }
    return (BALLS[n] = { v: v, t: t });
  }
  /** 一顆石頭：o = { p 位置, R 三軸半徑, n 面數, pw 方正程度（2 圓 → 7 方）, cut 削面數, cd 削深, am 起伏, tp 往上收尖, ry 轉向, tl 傾斜, lift 露出比例, free 底部不收平, df(x, y, z) 自訂變形（單位球座標，在削面之後、縮放之前） } */
  function stone(M, T, r, o) {
    var B = ball(T, o.n), pw = o.pw || 2, k = r() * 9, cuts = [], i, R = o.R, c = C(o.ry || 0), s = S(o.ry || 0), tl = o.tl || 0, lift = R[1] * (o.lift == null ? 0.55 : o.lift), n = o.cut == null ? 8 : o.cut, am = o.am == null ? 0.1 : o.am;
    for (i = 0; i < n; i++) { var a = i * 2.4 + r() * 1.3, u = -0.35 + (i + r()) / n * 1.3, q = Math.sqrt(Math.max(0, 1 - u * u)); cuts.push([C(a) * q, u, S(a) * q, 1 - (o.cd || 0.25) * (0.35 + 0.65 * r())]); }
    var V = B.v.map(function (d) {
      var l = Math.pow(Math.pow(Math.abs(d[0]), pw) + Math.pow(Math.abs(d[1]), pw) + Math.pow(Math.abs(d[2]), pw), -1 / pw) * (1 + am * wob(d, 2.3, k) + am * 0.5 * wob(d, 5.1, k + 4)), p = [d[0] * l, d[1] * l, d[2] * l];
      cuts.forEach(function (q) { var e = p[0] * q[0] + p[1] * q[1] + p[2] * q[2] - q[3]; if (e > 0) { p[0] -= q[0] * e * 0.94; p[1] -= q[1] * e * 0.94; p[2] -= q[2] * e * 0.94; } });
      if (o.df) p = o.df(p[0], p[1], p[2]);
      var t = 1 - (o.tp || 0) * clamp(p[1] * 0.5 + 0.5, 0, 1); p = [p[0] * R[0] * t, p[1] * R[1], p[2] * R[2] * t];
      p = [p[0] * C(tl) - p[1] * S(tl), p[0] * S(tl) + p[1] * C(tl), p[2]]; p = [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c];
      var y = p[1] + lift + (o.p ? o.p[1] : 0); return [p[0] + (o.p ? o.p[0] : 0), o.free ? y : Math.max(FLOOR, y), p[2] + (o.p ? o.p[2] : 0)];
    });
    M.add(V, B.t.filter(function (t) { return o.free || !t.every(function (i) { return V[i][1] <= FLOOR + 1e-4; }); }), o.o);
  }
  /** 多角石板／石柱：n 邊、底 y0、高 h、bv 削邊、tx/tz 頂面斜度、ir 不規則 */
  function prism(M, r, o) {
    var n = o.n, V = [], F = [], i, ir = o.ir || 0, a0 = o.a || 0, rx = o.r, rz = o.rz || o.r, bv = o.bv || 0, rr = [], x = o.p[0], z = o.p[1], tilt = o.tl || 0;
    for (i = 0; i < n; i++) rr.push(1 - ir * r());
    function ring(k, y, top) { for (i = 0; i < n; i++) { var a = a0 + (i + (ir ? 0.3 * S(i * 5 + a0) : 0)) / n * TAU, px = C(a) * rx * rr[i] * k, pz = S(a) * rz * rr[i] * k, py = y + (top ? px * (o.tx || 0) + pz * (o.tz || 0) : 0); V.push([x + px * C(tilt) - py * S(tilt), (o.y || 0) + px * S(tilt) + py * C(tilt), z + pz]); } }
    ring(o.fl || 1, o.y0 == null ? FLOOR : o.y0); ring(1, o.h - bv, 1); var K2 = 2; if (bv) { ring(1 - bv / rx * 0.9, o.h, 1); K2 = 3; }
    for (var k = 0; k < K2 - 1; k++) for (i = 0; i < n; i++) { var j = (i + 1) % n, A = k * n; F.push([A + i, A + n + i, A + j], [A + j, A + n + i, A + n + j]); }
    for (i = 1; i < n - 1; i++) F.push([(K2 - 1) * n, (K2 - 1) * n + i + 1, (K2 - 1) * n + i]);
    if (o.bot) for (i = 1; i < n - 1; i++) F.push([0, i, i + 1]);
    M.add(V, F, o.o);
  }
  /** 沿路徑的粗管（石拱、太湖石）：path(t) → [x, y, z, 粗]；loop＝首尾相接 */
  function tube(M, path, sg, sd, loop, k, am) {
    var V = [], F = [], i, j, n = loop ? sg : sg + 1;
    for (i = 0; i < n; i++) { var t = i / sg, p = path(t), q = path(t + 0.01), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / l, ny = (q[0] - p[0]) / l;
      for (j = 0; j < sd; j++) { var a = j / sd * TAU + 0.4, w0 = p[3] * (1 + am * wob([i * 1.7, j * 2.1, 0], 1.9, k)), c = C(a) * w0, s = S(a) * w0 * 0.9; V.push([p[0] + nx * c, Math.max(FLOOR, p[1] + ny * c), p[2] + s]); } }
    for (i = 0; i < sg; i++) for (j = 0; j < sd; j++) { var a1 = i * sd + j, b1 = i * sd + (j + 1) % sd, a2 = ((i + 1) % n) * sd + j, b2 = ((i + 1) % n) * sd + (j + 1) % sd; F.push([a1, b1, a2], [b1, b2, a2]); }
    F = F.filter(function (f) { return !f.every(function (i) { return V[i][1] <= FLOOR + 1e-4; }); });
    // 朝外檢查：體積為負就整組翻面
    var vol = 0; F.forEach(function (f) { var a = V[f[0]], b = V[f[1]], c = V[f[2]]; vol += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]); });
    if (vol < 0) F = F.map(function (f) { return [f[0], f[2], f[1]]; }); M.add(V, F);
  }
  /** 水晶：五邊柱＋尖頂 */
  function crystal(M, r, x, y, z, rad, h, ta, tl, o) {
    var V = [], F = [], n = 5, i, dx = C(ta) * S(tl), dz = S(ta) * S(tl), dy = C(tl);
    [[0, 0.8], [h * 0.74, 1]].forEach(function (q) { for (i = 0; i < n; i++) { var a = i / n * TAU + ta; V.push([x + dx * q[0] + C(a) * rad * q[1], y + dy * q[0] - (C(a) * dx + S(a) * dz) * rad, z + dz * q[0] + S(a) * rad * q[1]]); } }); V.push([x + dx * h, y + dy * h, z + dz * h]);
    for (i = 0; i < n; i++) { var j = (i + 1) % n; F.push([i, n + i, j], [j, n + i, n + j], [n + i, 2 * n, n + j]); } M.add(V, F, o);
  }

  /* ── 基本 30 種：[代號, 名稱, 圖示, 顏色 暗/中/亮, 表面設定, 外形(M, T, r, lod)] ──
     表面設定 s 種類、sc 每公尺重複次數、sm 圓滑、moss 青苔、ro 粗糙、glow 發光 */
  var GY = ["#3d3b39", "#6c6862", "#948d82"], N1 = [80, 32, 20], NB = [-3, -2, -1], N2 = [32, 20, 20], N3 = [20, 8, 8];
  function one(o) { return function (M, T, r, l) { stone(M, T, r, Object.assign({}, o, { n: (o.bx ? NB : N1)[l] })); }; }
  function cols(L, rad) { return function (M, T, r, l) { L.slice(0, l < 2 ? 9 : 4).forEach(function (q) { var k = l > 1 ? 1.4 : 1; prism(M, r, { n: [6, 4, 4][l], p: [q[0] * rad, q[1] * rad], r: rad * 1.08 * k, h: q[2], tx: (r() - 0.5) * 0.3, tz: (r() - 0.5) * 0.3, a: 0.52, o: { dk: 0.86 + r() * 0.26 } }); }); }; }
  var LIST = [
    ["river", "河岸圓石", "🪨", ["#403d39", "#736d64", "#9a9285"], { s: 1, sc: 0.6, sm: 0.8, moss: 0.6, ro: 0.85 }, one({ R: [1.0, 0.62, 0.8], pw: 2.3, cut: 5, cd: 0.16, am: 0.09 })],
    ["pebbles", "鵝卵石群", "🪨", ["#4a4640", "#7e776c", "#a89f90"], { s: 1, sc: 0.9, sm: 0.9, moss: 0.25, ro: 0.7 }, function (M, T, r, l) { [[0, 0, 0.38], [0.58, 0.18, 0.28], [-0.52, 0.22, 0.3], [0.12, 0.58, 0.25]].slice(0, l < 2 ? 4 : 3).forEach(function (q, i) { stone(M, T, r, { p: [q[0], 0, q[1]], R: [q[2] * 1.15, q[2] * 0.68, q[2]], n: i ? N3[l] : N2[l], cut: 0, am: 0.08, ry: i * 1.3, lift: 0.45, o: { dk: [1, 0.82, 1.12, 0.9, 1.05][i] } }); }); }],
    ["step", "扁平踏石", "⬜", GY, { s: 0, sc: 0.6, sm: 0.25, moss: 0.55, ro: 0.9 }, function (M, T, r, l) { prism(M, r, { n: [10, 7, 6][l], p: [0, 0], r: 0.85, rz: 0.68, h: 0.2, bv: l < 2 ? 0.07 : 0, ir: 0.16 }); }],
    ["moss", "苔蘚巨石", "🪨", GY, { s: 1, sc: 0.55, sm: 0.6, moss: 1.35, ro: 0.95 }, one({ R: [1.35, 1.0, 1.15], pw: 2.8, cut: 7, cd: 0.28 })],
    ["peak", "尖峭山岩", "⛰️", ["#353439", "#625f62", "#8e8985"], { s: 0, sc: 0.45, sm: 0.1, moss: 0.6, ro: 0.95 }, function (M, T, r, l) { [[0, 0, 0.62, 1.75, 0.08], [0.55, 0.2, 0.5, 1.05, -0.2], [-0.5, 0.25, 0.48, 0.8, 0.24]].slice(0, l < 2 ? 3 : 2).forEach(function (q, i) { stone(M, T, r, { p: [q[0], 0, q[1]], R: [q[2], q[3], q[2] * 0.9], n: [32, 20, 20][l], pw: 3.5, cut: 5, cd: 0.3, tp: 0.66, lift: 0.35, am: 0.2, tl: q[4], ry: i * 1.7, o: { dk: [1, 0.9, 0.95][i] } }); }); }],
    ["rubble", "碎石堆", "🪨", GY, { s: 0, sc: 0.9, sm: 0.1, moss: 0.3, ro: 0.95 }, function (M, T, r, l) { [[0, 0, 0.5], [0.62, 0.15, 0.34], [-0.55, 0.3, 0.38], [-0.15, -0.58, 0.32], [0.35, 0.62, 0.27]].slice(0, l < 2 ? 5 : 3).forEach(function (q, i) { stone(M, T, r, { p: [q[0], 0, q[1]], R: [q[2] * 1.1, q[2] * 0.85, q[2]], n: N3[l], pw: 3.5, cut: 5, cd: 0.3, am: 0.16, ry: i * 1.9, tl: 0.3 * S(i * 3), lift: 0.4 }); }); }],
    ["block", "崖壁方岩", "🧱", ["#40392f", "#6f6555", "#978a75"], { s: 0, sc: 0.4, sm: 0.25, moss: 0.95, ro: 0.95 }, one({ bx: 1, R: [1.35, 0.9, 1.0], pw: 7, cut: 5, cd: 0.16, am: 0.13, lift: 0.75 })],
    ["cairn", "疊石", "🗿", ["#45413c", "#76706a", "#9d968a"], { s: 1, sc: 0.9, sm: 0.7, moss: 0.25, ro: 0.85 }, function (M, T, r, l) { stone(M, T, r, { R: [0.64, 0.34, 0.52], n: N2[l], cut: 3, cd: 0.14, lift: 0.5 }); stone(M, T, r, { p: [0.05, 0.42, 0.02], R: [0.45, 0.22, 0.38], n: N2[l], pw: 2.6, cut: 3, cd: 0.14, lift: 0.7, free: 1, ry: 1, o: { dk: 0.86 } }); stone(M, T, r, { p: [-0.02, 0.73, 0], R: [0.25, 0.17, 0.22], n: N3[l], cut: 0, lift: 0.75, free: 1, ry: 2, o: { dk: 1.08 } }); }],
    ["arch", "天然石拱", "🌉", ["#40382f", "#706452", "#978872"], { s: 0, sc: 0.5, sm: 0.35, moss: 0.95, ro: 0.95 }, function (M, T, r, l) { tube(M, function (t) { var a = Math.PI * (1 - t); return [C(a) * 1.55, S(a) * 1.75 - 0.12, 0.12 * S(t * 7), 0.42 + 0.2 * Math.pow(Math.abs(t - 0.5) * 2, 2) + 0.06 * S(t * 9)]; }, [8, 6, 5][l], [6, 4, 3][l], false, 3.1, 0.24); }],
    ["menhir", "立石", "🗿", ["#3b3a39", "#66635f", "#8e897f"], { s: 0, sc: 0.55, sm: 0.2, moss: 0.7, ro: 0.95 }, one({ bx: 1, R: [0.5, 1.3, 0.34], pw: 6, cut: 6, cd: 0.22, tp: 0.32, lift: 0.7, tl: 0.03, am: 0.1 })],
    ["slab", "斜插岩板", "🪨", ["#47484b", "#787a7c", "#a5a6a4"], { s: 3, sc: 0.5, sm: 0.1, moss: 0.4, ro: 0.9 }, function (M, T, r, l) { [[0, 0, 0.95, 1.3, 0.34], [0.42, 0.3, 0.7, 0.85, 0.42], [-0.45, -0.22, 0.6, 0.62, 0.28]].slice(0, l < 2 ? 3 : 2).forEach(function (q) { stone(M, T, r, { p: [q[0], 0, q[1]], R: [0.2, q[3], q[2]], n: [32, 20, 20][l], pw: 5, cut: 4, cd: 0.25, tl: -q[4], lift: 0.3, am: 0.08 }); }); }],
    ["split", "裂縫巨岩", "🪨", GY, { s: 0, sc: 0.5, sm: 0.3, moss: 0.85, ro: 0.95 }, function (M, T, r, l) { stone(M, T, r, { p: [-0.62, 0, 0], R: [0.66, 1.15, 1.0], n: [32, 20, 20][l], pw: 4.5, cut: 5, cd: 0.2, tl: 0.12, lift: 0.4 }); stone(M, T, r, { p: [0.6, 0, 0.08], R: [0.58, 0.95, 0.9], n: [32, 20, 20][l], pw: 4.5, cut: 5, cd: 0.2, tl: -0.16, lift: 0.4, o: { dk: 0.92 } }); if (l < 2) stone(M, T, r, { p: [0.1, 0, 1.02], R: [0.3, 0.22, 0.25], n: N3[l], pw: 3, cut: 3 }); }],
    ["volcanic", "火山岩", "🌋", ["#1f1c1c", "#3b3635", "#5b5350"], { s: 2, sc: 0.8, sm: 0.5, moss: 0.05, ro: 1 }, one({ R: [1.05, 0.78, 0.92], pw: 2.6, cut: 6, cd: 0.25, am: 0.18 })],
    ["scoria", "紅火山渣岩", "🌋", ["#3a1c16", "#6b3527", "#93513c"], { s: 2, sc: 1.1, sm: 0.35, moss: 0, ro: 1 }, function (M, T, r, l) { [[0, 0, 0.62], [0.72, 0.25, 0.42], [-0.4, 0.62, 0.36]].slice(0, l < 2 ? 3 : 2).forEach(function (q, i) { stone(M, T, r, { p: [q[0], 0, q[1]], R: [q[2] * 1.1, q[2] * 0.85, q[2]], n: i < 2 ? N2[l] : N3[l], cut: 4, cd: 0.25, am: 0.2, ry: i * 2 }); }); }],
    ["lava", "熔岩裂石", "🔥", ["#151212", "#2b2423", "#463a36"], { s: 0, sc: 0.5, sm: 0.3, moss: 0, ro: 0.95, glow: 1 }, one({ R: [1.1, 0.75, 1.0], pw: 3, cut: 7, cd: 0.28, am: 0.14 })],
    ["obsidian", "黑曜石", "🖤", ["#08080b", "#14141a", "#2a2a35"], { s: 6, sc: 0.35, sm: 0, moss: 0, ro: 0.16 }, function (M, T, r, l) { stone(M, T, r, { R: [0.7, 0.85, 0.6], n: N2[l], pw: 3, cut: 9, cd: 0.42, tp: 0.4, lift: 0.6, tl: 0.15, am: 0.05 }); [[0.72, 0.2, 0.34], [-0.58, 0.42, 0.28], [0.1, -0.66, 0.24]].slice(0, l < 2 ? 3 : 1).forEach(function (q, i) { stone(M, T, r, { p: [q[0], 0, q[1]], R: [q[2] * 0.8, q[2] * 1.3, q[2] * 0.7], n: N3[l], pw: 3, cut: 5, cd: 0.4, tp: 0.5, tl: 0.5 * S(i * 2 + 1), ry: i * 2, am: 0.05 }); }); }],
    ["pumice", "浮石", "⚪", ["#6b655b", "#978f82", "#b9b1a2"], { s: 2, sc: 1.2, sm: 0.7, moss: 0.05, ro: 1 }, one({ R: [0.8, 0.58, 0.68], pw: 2.3, cut: 5, cd: 0.2, am: 0.16 })],
    ["bcol", "玄武岩石柱", "🏛️", ["#26282b", "#474a4d", "#6d706f"], { s: 4, sc: 0.5, sm: 0, moss: 0.3, ro: 0.92 }, cols([[0, 0, 2.3], [1.74, 0, 1.75], [-0.87, 1.5, 1.95], [0.87, 1.5, 1.3], [-0.87, -1.5, 1.5], [0.87, -1.5, 0.95]], 0.36)],
    ["bstep", "玄武岩矮柱", "🏛️", ["#292b2e", "#4b4e50", "#737674"], { s: 4, sc: 0.5, sm: 0, moss: 0.45, ro: 0.92 }, cols([[0, 0, 0.62], [1.74, 0, 0.42], [-0.87, 1.5, 0.34], [0.87, 1.5, 0.5], [-1.74, 0, 0.26], [0.87, -1.5, 0.2]], 0.4)],
    ["basalt", "玄武岩塊", "🪨", ["#232528", "#434649", "#686b6b"], { s: 0, sc: 0.55, sm: 0.15, moss: 0.25, ro: 0.92 }, one({ bx: 1, R: [1.0, 0.78, 0.85], pw: 7, cut: 7, cd: 0.22, am: 0.1, lift: 0.65 })],
    ["sand", "砂岩", "🏜️", ["#66523c", "#917a5c", "#b7a284"], { s: 3, sc: 0.24, sm: 0.2, moss: 0.05, ro: 1 }, one({ bx: 1, R: [1.25, 0.72, 0.92], pw: 4.5, cut: 6, cd: 0.18, am: 0.14, lift: 0.7 })],
    ["hoodoo", "紅砂岩柱", "🏜️", ["#58291a", "#86452c", "#a96845"], { s: 3, sc: 0.6, sm: 0.4, moss: 0, ro: 1 }, function (M, T, r, l) { var Q = [[[0, 0.62], [0.5, 0.42], [1.05, 0.32], [1.3, 0.62], [1.68, 0.56]], [[0, 0.6], [1.0, 0.33], [1.3, 0.62], [1.66, 0.52]], [[0, 0.58], [1.2, 0.36], [1.6, 0.56]]][l], n = [9, 6, 4][l], V = [], F = [], k = r() * 9; Q.forEach(function (q, i) { for (var j = 0; j < n; j++) { var a = j / n * TAU, e = q[1] * (1 + 0.22 * wob([C(a) * 2, i * 0.5, S(a) * 2], 1.6, k)); V.push([C(a) * e + 0.06 * S(i * 2), i ? q[0] : FLOOR, S(a) * e]); } }); for (var i = 0; i < Q.length - 1; i++) for (var j = 0; j < n; j++) { var b = (j + 1) % n; F.push([i * n + j, i * n + n + j, i * n + b], [i * n + b, i * n + n + j, i * n + n + b]); } var t = (Q.length - 1) * n; for (j = 1; j < n - 1; j++) F.push([t, t + j + 1, t + j]); M.add(V, F); }],
    ["lime", "石灰岩", "⬜", ["#65625a", "#928e81", "#b3ad9d"], { s: 2, sc: 0.45, sm: 0.5, moss: 0.35, ro: 0.95 }, one({ R: [1.1, 0.85, 0.9], pw: 3.2, cut: 7, cd: 0.26, am: 0.2 })],
    ["taihu", "太湖石", "🗿", ["#55534e", "#83807a", "#a8a49a"], { s: 2, sc: 0.5, sm: 0.6, moss: 0.2, ro: 0.9 }, function (M, T, r, l) { tube(M, function (t) { var a = t * TAU - 1.57; return [C(a) * (0.52 + 0.1 * S(a * 2 + 1)) + 0.1 * S(a), 0.98 + S(a) * 0.86, 0.1 * S(a * 2), 0.34 + 0.12 * S(a * 3 + 0.6) + 0.06 * C(a * 2)]; }, [9, 7, 6][l], [5, 4, 3][l], true, 5.2, 0.3); }],
    ["slate", "板岩", "📚", ["#33383f", "#565d66", "#808891"], { s: 3, sc: 0.8, sm: 0, moss: 0.3, ro: 0.75 }, function (M, T, r, l) { var y = FLOOR; for (var i = 0; i < [5, 4, 2][l]; i++) { var h = [0.17, 0.2, 0.36][l] * (0.8 + r() * 0.5), k = 1 - i * [0.11, 0.14, 0.2][l]; prism(M, r, { n: [6, 5, 4][l], p: [(r() - 0.5) * 0.3, (r() - 0.5) * 0.24], r: 0.98 * k, rz: 0.76 * k, y0: y, h: y + h, a: r() * 6, ir: 0.22, tx: (r() - 0.5) * 0.06, o: { dk: 0.8 + r() * 0.4 } }); y += h - 0.015; } }],
    ["conglo", "礫岩", "🪨", ["#473a2d", "#77664f", "#998769"], { s: 4, sc: 0.13, sm: 0.5, moss: 0.25, ro: 0.95 }, one({ R: [1.05, 0.82, 0.95], pw: 2.8, cut: 5, cd: 0.2, am: 0.12 })],
    ["granite", "花崗岩", "🪨", ["#57443e", "#8a6e65", "#ae968b"], { s: 4, sc: 0.5, sm: 0.5, moss: 0.15, ro: 0.75 }, one({ R: [1.2, 0.9, 1.0], pw: 3, cut: 6, cd: 0.22, am: 0.08 })],
    ["marble", "大理石", "🤍", ["#868687", "#aeadab", "#c9c6c0"], { s: 6, sc: 0.3, sm: 0.1, moss: 0, ro: 0.42 }, one({ bx: 1, R: [0.95, 0.85, 0.8], pw: 7, cut: 8, cd: 0.26, am: 0.07, lift: 0.65 })],
    ["jade", "玉石原石", "💚", ["#1d4a38", "#3a7c5c", "#74b08a"], { s: 5, sc: 0.5, sm: 0.65, moss: 0, ro: 0.3 }, one({ R: [0.85, 0.65, 0.7], pw: 2.6, cut: 7, cd: 0.24, am: 0.1 })],
    ["quartz", "紫水晶簇", "💎", ["#45315f", "#8a66b8", "#cdb4ec"], { s: 5, sc: 0.6, sm: 0, moss: 0, ro: 0.14 }, function (M, T, r, l) { stone(M, T, r, { R: [0.72, 0.34, 0.62], n: N3[l], cut: 3, am: 0.14, o: { s: 0, ro: 0.95, moss: 0.3, pal: K.pal(T, GY), sm: 0.3 } }); [[0, 0, 0.19, 1.15, 0, 0.06], [0.28, 0.1, 0.14, 0.8, 0.3, 0.42], [-0.25, 0.16, 0.15, 0.88, 2.5, 0.38], [0.05, -0.28, 0.12, 0.68, 4.7, 0.5], [0.05, 0.34, 0.11, 0.55, 1.5, 0.6]].slice(0, [5, 3, 1][l]).forEach(function (q) { var k = l > 1 ? 1.8 : 1; crystal(M, r, q[0], 0.1, q[1], q[2] * k, q[3], q[4], q[5]); }); }]
  ];

  /* ── 苔蘚巨石 30 種造型（2027-01-02 使用者要求：面數和原本的苔蘚巨石相同，近景 ≤74 面） ──
     mg(代號, 名稱, 外形, 青苔量, 色調)；色調 0 灰、1 暖褐、2 青灰、3 深灰 */
  var TONE = [GY, ["#40392f", "#6f6555", "#978a75"], ["#343b3c", "#5f6a69", "#8b9590"], ["#2f2e30", "#565457", "#807c7a"]];
  function mg(id, name, f, moss, tone, st) { LIST.push(["m_" + id, "苔石・" + name, "🪨", TONE[tone || 0], Object.assign({ s: tone === 1 || tone === 3 ? 0 : 1, sc: 0.5, sm: 0.5, moss: moss || 1.35, ro: 0.95 }, st), typeof f === "function" ? f : one(Object.assign({ pw: 2.6, cut: 5, cd: 0.16, am: 0.08 }, f))]); }
  function bell(v, c, w0) { v = (v - c) / w0; return Math.exp(-v * v); }
  function pos(v) { return Math.max(0, v); }
  function grp(L) { return function (M, T, r, l) { L.slice(0, l < 2 ? 9 : 3).forEach(function (q, i) { stone(M, T, r, Object.assign({ pw: 2.8, cut: 5, cd: 0.2, am: 0.1, ry: i * 1.9, lift: 0.42 }, q, { n: q.n[l] })); }); }; }
  mg("dome", "圓頂", { R: [1.35, 1.0, 1.25], pw: 2.2, cut: 2, cd: 0.1, lift: 0.35 }, 1.5);
  mg("ox", "臥牛", { R: [1.6, 0.85, 0.85], lift: 0.5, df: function (x, y, z) { return [x, y + pos(y + 0.3) * (0.55 * bell(x, -0.35, 0.4) + 0.3 * bell(x, 0.85, 0.3) - 0.35 * bell(x, 0.35, 0.28)), z * (1 - 0.28 * bell(x, 0.5, 0.3))]; } }, 1.3);
  mg("turtle", "龜背", { R: [1.35, 0.62, 1.15], pw: 2.2, cut: 2, lift: 0.4, df: function (x, y, z) { var h = pos(x - 0.72) * bell(z, 0, 0.42); return [x + h * 2.1, y * (1 - 0.3 * Math.min(1, h * 3)) - 0.25 * Math.min(1, h * 2), z * (1 - Math.min(0.5, h))]; } }, 1.45, 2);
  mg("twin", "雙峰", { R: [1.5, 1.0, 0.95], lift: 0.45, cut: 2, df: function (x, y, z) { return [x, y + pos(y + 0.35) * (0.62 * bell(x, -0.52, 0.46) + 0.3 * bell(x, 0.68, 0.36) - 0.6 * bell(x, 0.14, 0.22)), z]; } }, 1.3);
  mg("wedge", "斜頂", { R: [1.3, 1.15, 1.05], pw: 4, lift: 0.5, df: function (x, y, z) { return [x, Math.min(y, 0.15 + x * 0.72), z]; } }, 1.5, 1);
  mg("table", "平台", { R: [1.4, 0.72, 1.15], pw: 4.5, cut: 3, lift: 0.5, df: function (x, y, z) { return [x * (1 + 0.12 * y), Math.min(y, 0.72 + 0.05 * x), z * (1 + 0.12 * y)]; } }, 1.5);
  mg("mushroom", "蘑菇", { R: [1.2, 1.15, 1.1], cut: 2, lift: 0.72, df: function (x, y, z) { var k = y < 0.1 ? 0.52 + 0.16 * pos(-y - 0.5) : 1.05; return [x * k, y, z * k]; } }, 1.4);
  mg("beak", "鷹嘴", { R: [1.1, 1.25, 0.9], lift: 0.6, df: function (x, y, z) { var k = pos(y); return [x + k * k * 1.0 + 0.45 * k * pos(x), y - 0.3 * k * pos(x), z * (1 - 0.35 * k)]; } }, 1.25, 1);
  mg("boat", "船形", { R: [1.9, 0.7, 0.8], lift: 0.6, cut: 1, am: 0.04, ry: 0.35, df: function (x, y, z) { var e = Math.abs(x); return [x * 1.05, Math.min(y, 0.35) + 0.95 * e * e * e * pos(y + 0.9), z * (1 - 0.82 * e * e)]; } }, 1.45);
  mg("saddle", "馬鞍", { R: [1.4, 1.0, 1.0], pw: 3.2, cut: 2, lift: 0.45, df: function (x, y, z) { return [x, y + pos(y) * (0.75 * x * x - 0.5 + 0.1 * z), z]; } }, 1.5, 2);
  mg("steps", "階梯", { R: [1.5, 1.15, 1.0], pw: 6, cut: 0, am: 0.05, lift: 0.5, df: function (x, y, z) { return [x, Math.min(y, x < -0.33 ? 0.95 : x < 0.34 ? 0.35 : -0.15), z]; } }, 1.5, 1, { sm: 0.15 });
  mg("spire", "孤峰", { R: [0.95, 1.75, 0.9], pw: 3, lift: 0.5, tp: 0.35, df: function (x, y, z) { var k = 1 - 0.45 * smooth(-0.3, 0.9, y); return [x * k + 0.12 * y, y, z * k]; } }, 1.15, 3, { sm: 0.2 });
  mg("camel", "三駝峰", grp([{ p: [0, 0, 0], R: [0.85, 1.15, 0.85], n: [32, 20, 20], pw: 2.3 }, { p: [1.0, 0, 0.08], R: [0.75, 0.78, 0.7], n: [20, 8, 8], pw: 2.3, ry: 0 }, { p: [-1.05, 0, -0.05], R: [0.78, 0.92, 0.74], n: [20, 20, 8], pw: 2.3, ry: 0 }]), 1.5);
  mg("notch", "裂口", { R: [1.4, 1.2, 1.0], pw: 4, cut: 2, lift: 0.5, df: function (x, y, z) { var b = bell(x - 0.18 * z, 0, 0.24); return [x * (1 + 0.1 * (1 - b)), y - pos(y + 0.25) * 1.05 * b, z * (1 - 0.15 * b)]; } }, 1.25, 1);
  mg("basin", "凹盆", { R: [1.35, 0.85, 1.25], pw: 3, cut: 1, lift: 0.5, df: function (x, y, z) { var q = x * x + z * z; return [x * (1 + 0.12 * pos(y)), y - pos(y) * 1.05 * Math.exp(-q / 0.28), z * (1 + 0.12 * pos(y))]; } }, 1.5, 2);
  mg("moon", "月牙", { R: [1.5, 0.95, 0.85], cut: 2, lift: 0.45, df: function (x, y, z) { return [x, y * (1 - 0.25 * x * x), z * (1 - 0.45 * x * x) + 1.15 * x * x - 0.35]; } }, 1.4);
  mg("lean", "斜倚", { R: [0.85, 1.5, 1.0], pw: 3.4, cut: 6, cd: 0.2, tl: -0.52, lift: 0.42 }, 1.3);
  mg("tower", "方塔", { R: [0.9, 1.5, 0.85], pw: 6.5, cut: 4, cd: 0.14, lift: 0.55, tp: 0.12 }, 1.3, 1, { sm: 0.25 });
  mg("pyramid", "三角錐", { R: [1.5, 1.45, 1.4], pw: 2, cut: 0, am: 0.06, lift: 0.3, df: function (x, y, z) { var a = Math.atan2(z, x), k = (0.72 + 0.28 * C(3 * a)) * (1 - 0.8 * smooth(-0.35, 1, y)); return [x * k * 1.15, y, z * k * 1.15]; } }, 1.2, 3, { sm: 0.15 });
  mg("shelf", "層架", { R: [1.25, 1.2, 1.05], pw: 3.5, cut: 2, lift: 0.55, df: function (x, y, z) { var k = 1 + 0.24 * C(y * 7.2) * (y < 0.85 ? 1 : 0.4); return [x * k, y, z * k]; } }, 1.45, 2, { s: 3, sc: 0.3 });
  mg("pair", "相依", grp([{ p: [-0.55, 0, 0], R: [0.8, 1.3, 0.95], n: [32, 20, 20], tl: -0.2, ry: 0, pw: 3.6 }, { p: [0.72, 0, 0.12], R: [0.72, 1.0, 0.85], n: [32, 20, 8], tl: 0.24, ry: 0, pw: 3.6 }]), 1.3);
  mg("mother", "母子", grp([{ p: [-0.25, 0, 0], R: [1.1, 1.1, 1.0], n: [32, 20, 20] }, { p: [1.0, 0, 0.5], R: [0.5, 0.45, 0.48], n: [20, 8, 8] }, { p: [0.45, 0, 1.05], R: [0.36, 0.3, 0.34], n: [20, 8, 8] }]), 1.4);
  mg("three", "三兄弟", grp([{ p: [0, 0, -0.1], R: [0.62, 1.45, 0.6], n: [32, 20, 20], pw: 3.4, tp: 0.25 }, { p: [0.95, 0, 0.15], R: [0.52, 0.95, 0.52], n: [20, 20, 8], pw: 3.4 }, { p: [-0.9, 0, 0.25], R: [0.5, 0.7, 0.5], n: [20, 8, 8], pw: 3.4 }]), 1.3, 2);
  mg("gate", "石門", function (M, T, r, l) { tube(M, function (t) { var a = Math.PI * (1 - t), q = Math.pow(Math.abs(t - 0.5) * 2, 2); return [C(a) * 1.25 * (1 + 0.1 * S(a)), S(a) * 1.7 - 0.12, 0.1 * S(t * 7), 0.56 + 0.16 * q + 0.1 * S(t * 8 + 1)]; }, [6, 5, 4][l], [6, 4, 4][l], false, 2.2, 0.26); }, 1.5, 1);
  mg("balance", "懸石", function (M, T, r, l) { stone(M, T, r, { R: [0.85, 0.75, 0.75], n: [32, 20, 20][l], pw: 3, cut: 3, cd: 0.15, lift: 0.4, tp: 0.3 }); stone(M, T, r, { p: [0.14, 0.88, 0], R: [1.15, 0.58, 0.9], n: [32, 20, 20][l], pw: 3, cut: 4, cd: 0.18, free: 1, lift: 0.85, tl: 0.08 }); }, 1.35);
  mg("dolmen", "石桌", function (M, T, r, l) { stone(M, T, r, { p: [0, 1.0, 0], R: [1.45, 0.3, 1.0], n: [-2, -1, -1][l], pw: 5, cut: 3, cd: 0.1, am: 0.1, free: 1, lift: 0.9, tl: 0.05 }); [-0.85, 0.85].forEach(function (x, i) { stone(M, T, r, { p: [x, 0, 0], R: [0.34, 0.78, 0.68], n: -1, pw: 6, cut: 0, am: 0.12, lift: 0.7, o: { moss: 0.5 } }); }); }, 1.6, 1, { sm: 0.2 });
  mg("cave", "石穴", { R: [1.5, 1.3, 1.25], pw: 2.6, cut: 2, lift: 0.42, df: function (x, y, z) { var b = pos(z) * bell(x, 0.05, 0.42) * bell(y, -0.45, 0.62); return [x * (1 + 0.15 * b), y, z - 1.5 * b]; } }, 1.45);
  mg("wave", "浪頭", function (M, T, r, l) { tube(M, function (t) { var a = 3.5 - t * 3.3; return [C(a) * 0.95 + 0.25, S(a) * 1.15 + 0.42 + 0.18 * t, 0.06 * S(t * 6), 0.8 * Math.pow(1 - t, 0.75) + 0.05]; }, [6, 5, 4][l], [6, 4, 4][l], false, 4.1, 0.2); }, 1.4, 2);
  mg("egg", "立蛋", { R: [0.95, 1.4, 0.9], pw: 2, cut: 1, cd: 0.1, am: 0.05, tp: 0.25, lift: 0.72 }, 1.25, 0, { sm: 0.8 });
  mg("ridge", "刀脊", { R: [1.8, 1.5, 0.95], pw: 2.4, cut: 0, lift: 0.3, am: 0.1, ry: 0.75, df: function (x, y, z) { var k = smooth(-0.35, 0.8, y); return [x * (1 - 0.15 * k), y * (1 + 0.28 * S(x * 4 + 0.6)), z * (1 - 0.94 * k)]; } }, 1.0, 3, { sm: 0.1 });

  /* ── 材質：全部石頭共用 ── */
  E.rockMat = function (T, sh) {
    if (E.rockKeep) return E.rockKeep;
    var X = sh.tex || (sh.tex = {}); if (X["#rock"]) return X["#rock"].p;
    var x = X["#rock"] = {}, m = x.mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 0.45 }); m.name = "eco-rocks"; m.extensions = { derivatives: true };
    function load(n) { return new Promise(function (ok, no) { var t = new T.TextureLoader().load(E.rockBase + n, function () { ok(t); }, null, function () { no(new Error("載入失敗 " + n)); }); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; }); }
    return (x.p = Promise.all([load("rock-a.webp?v=1"), load("rock-b.webp?v=1")]).then(function (t) {
      x.extra = t;
      m.onBeforeCompile = function (s) {
        s.uniforms.rkA = { value: t[0] }; s.uniforms.rkB = { value: t[1] };
        s.vertexShader = "attribute vec4 aRock; varying vec4 vRk; varying vec3 vRu;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vRk = aRock; vRu = vec3(uv, 0.5);\n#ifdef USE_INSTANCING\n vec3 rP = instanceMatrix[3].xyz; vRu.z = fract(sin(dot(floor(rP.xz * 10.0), vec2(12.99, 78.23))) * 43758.5); vRu.xy += vRu.z * 3.0;\n#endif");
        s.fragmentShader = "uniform sampler2D rkA, rkB; varying vec4 vRk; varying vec3 vRu; float rkH, rkMo, rkV;\n" + s.fragmentShader
          .replace("#include <color_fragment>", ["#include <color_fragment>",
            "vec3 ra = texture2D(rkA, vRu.xy).rgb, rb = texture2D(rkB, vRu.xy).rgb; float rc = floor(vRk.x + 0.5);",
            "rkH = rc > 6.5 ? clamp(0.5 + (ra.r - 0.5) * 1.1 + (ra.g - 0.5) * 0.5, 0.0, 1.0) : rc < 0.5 ? ra.r : rc < 1.5 ? ra.g : rc < 2.5 ? ra.b : rc < 3.5 ? rb.r : rc < 4.5 ? rb.g : 0.5 + 0.25 * (ra.g - 0.5); rkV = rc > 4.5 && rc < 6.5 ? rb.b : 0.0;",
            "diffuseColor.rgb *= mix(0.30, 1.72, rkH) * (0.93 + 0.14 * vRu.z);",
            "diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * vec3(0.20, 0.21, 0.24), diffuseColor.rgb * 2.4 + 0.04, step(rc, 5.5)), smoothstep(0.1, 0.55, rkV) * 0.85);",       // 石脈：深色石頭走亮線、淺色石頭走暗線
            "if (rc > 6.5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.36, 0.42, 0.3))) * 1.35, smoothstep(0.6, 0.95, rkH) * 0.55);",       // 崖壁：裂紋旁的灰白斑
            "rkMo = smoothstep(0.34, 0.62, vRk.y + (ra.g - 0.5) * 0.75) * step(0.001, vRk.y);",
            "diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.030, 0.048, 0.010), vec3(0.195, 0.225, 0.048), ra.g), rkMo * 0.9);"].join("\n"))
          .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(roughness * vRk.z, 1.0, rkMo);")
          .replace("#include <normal_fragment_maps>", ["float hh = mix(rkH, ra.g * 1.1, rkMo); vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 k1 = cross(sy, normal), k2 = cross(normal, sx); float dt = dot(sx, k1);",
            "vec3 gr = sign(dt) * (dFdx(hh) * k1 + dFdy(hh) * k2); float cl = step(6.5, vRk.x), far = smoothstep(mix(26.0, 90.0, cl), mix(8.0, 25.0, cl), length(vViewPosition)); normal = normalize(abs(dt) * normal - mix(0.020, 0.038, cl) * far * gr);"].join("\n"))
          .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += vRk.w * (1.0 - rkMo) * (smoothstep(0.16, 0.6, rb.b) * 1.1 + smoothstep(0.22, 0.05, rkH) * 0.5) * vec3(2.6, 0.42, 0.03);");
      };
      m.customProgramCacheKey = function () { return "ecoRocks2"; }; m.needsUpdate = true; return m;
    }, function (e) { delete X["#rock"]; throw e; }));
  };
  E.rockBase = "models/rocks/";
  /** 地圖上的石頭（world-boulders.js）：和素材庫共用同一個材質，載入後一直保留 */
  E.rockShared = function (T) { return E.rockKeep || (E.rockKeep = E.rockMat(T, {})); };
  /** 被舉起來的石頭：底部是空的，用雙面版材質，翻滾時看不到洞 */
  E.rockLifted = function (m) { if (m.name !== "eco-rocks") return m; var q = m.userData.two; if (!q) { q = m.clone(); q.userData = {}; q.side = 2; q.onBeforeCompile = m.onBeforeCompile; q.customProgramCacheKey = m.customProgramCacheKey; m.userData.two = q; } return q; };
  /** 取一種石頭的幾何；river_c＝有稜角的封底岩塊（不在素材庫；斜放、懸在岩壁上也看不到洞） */
  E.rockGeo = function (T, k, lod) { return G["rk_" + k](T, lod, 101 + E.rocks.indexOf("eco_rk_" + (k === "river_c" ? "river" : k)) * 7); };
  G.rk_river_c = function (T, lod, seed) { var r = K.rng(seed), M = new Rock(Object.assign({}, LIST[0][4], { s: 0, sc: 0.5, sm: 0.22, moss: 1.1 }), K.pal(T, GY)); stone(M, T, r, { n: N1[lod], R: [1.0, 0.85, 0.85], pw: 3.4, cut: 10, cd: 0.34, am: 0.16, free: 1, lift: 0.5 }); return M.build(T, r); };

  /* ── 浮島崖壁的岩塊（world-cliff.js 用，不在素材庫）：封底圓角方石 3 種，近 80、中 48、遠 20 面；+x＝朝外，靠岩壁那側壓暗成石縫 ── */
  [0, 1, 2].forEach(function (q) {
    G["rk_cliff" + q] = function (T, lod) {
      var r = K.rng(31 + q * 7), B = ball(T, [80, -2, 20][lod]), a = r() * 6, b = r() * 6, c = r() * 6, cut = [], i, M = new Rock({ s: 7, sc: 0.55, sm: 0, cr: 0.94, moss: 1.2, ro: 0.97 }, K.pal(T, ["#625d53", "#8e897c", "#a7a191"]));
      for (i = 0; i < 13; i++) { var u = -0.62 + 1.24 * ((i * 0.618 + r() * 0.3) % 1), w1 = i * 2.4 + r() * 0.9, k1 = Math.sqrt(1 - u * u); cut.push([C(w1) * k1, u, S(w1) * k1, 0.6 + 0.24 * r()]); }      // 鑿面：切出大塊平面，三階共用同一組，換模時輪廓一致
      M.add(B.v.map(function (d) {
        var n = Math.pow(Math.pow(Math.abs(d[0]), 6) + Math.pow(Math.abs(d[1]), 6) + Math.pow(Math.abs(d[2]), 6), -1 / 6), x = d[0] * n, y = d[1] * n, z = d[2] * n; n = 0.92 + 0.17 * S(x * 2.6 + a + y * 1.7) + 0.2 * S(z * 3.1 + b - y * 2.2) + 0.14 * S(y * 4.3 + c + z * 2.6);
        var p = [x * n, y * n, z * n]; cut.forEach(function (e) { var o = p[0] * e[0] + p[1] * e[1] + p[2] * e[2] - e[3]; if (o > 0) { p[0] -= e[0] * o; p[1] -= e[1] * o; p[2] -= e[2] * o; } });
        return [p[0], p[1] + 1, p[2]];
      }), B.t);
      var g = M.build(T, r), p = g.attributes.position, k = g.attributes.color, e; for (i = 0; i < p.count; i++) { e = Math.min(1.1, 0.42 + 0.95 * Math.max(0, p.getX(i))); k.setXYZ(i, k.getX(i) * e, k.getY(i) * e, k.getZ(i) * e); } return g;
    };
  });

  /* ── 登記：DIM＝[近、中、遠面數, 碰撞 [x, z, r, 高]…]（面數不符時載入會報錯） ── */
  var DIM = E.rockDim = {
    river: [[74,28,20],[0.03,-0.03,0.81,0.97]],
    pebbles: [[92,44,36],[-0.03,0.23,0.66,0.39]],
    step: [[48,33,16],[0.03,0.01,0.63,0.2]],
    moss: [[74,28,20],[0.01,-0.0,1.1,1.5]],
    peak: [[84,54,36],[-0.02,0.15,0.7,2.32]],
    rubble: [[100,40,24],[0.04,-0.01,0.85,0.57]],
    block: [[93,43,12],[0.04,0.03,1.09,1.54]],
    cairn: [[84,48,48],[-0.01,-0.01,0.53,1]],
    arch: [[96,48,30],[-1.5,0.1,0.55,1.1],[1.5,0.1,0.55,1.1]],
    menhir: [[91,41,11],[0.05,-0.02,0.34,2.29]],
    slab: [[84,54,36],[0.05,0.04,0.83,1.5]],
    split: [[76,44,36],[-0.04,0.16,1.08,1.59]],
    volcanic: [[74,28,20],[-0.02,-0.04,0.85,1.14]],
    scoria: [[82,48,40],[0.23,0.17,0.79,0.79]],
    lava: [[73,28,19],[0.07,0.04,0.94,1.1]],
    obsidian: [[88,44,28],[0.15,-0.12,0.74,1.26]],
    pumice: [[74,30,20],[0.04,0.03,0.68,0.93]],
    bcol: [[96,60,40],[0.16,0,0.8,2.38]],
    bstep: [[96,60,40],[0,0,0.97,0.65]],
    basalt: [[91,41,11],[-0.02,0.01,0.85,1.35]],
    sand: [[96,45,12],[0.05,-0.06,0.97,1.24]],
    hoodoo: [[79,40,18],[0.04,0.01,0.56,1.68]],
    lime: [[71,28,20],[0.07,0.01,0.91,1.35]],
    taihu: [[90,56,36],[0.05,0.01,0.65,2.07]],
    slate: [[80,52,20],[-0.1,-0.08,0.7,0.75]],
    conglo: [[74,28,20],[-0.0,-0.02,0.9,1.29]],
    granite: [[74,28,20],[0.02,0.03,0.98,1.3]],
    marble: [[90,40,10],[-0.01,0.01,0.82,1.44]],
    jade: [[74,28,20],[0,-0.01,0.66,1.02]],
    quartz: [[95,53,23],[-0.02,0.02,0.61,1.25]],
    m_dome: [[66,28,18],[-0.04,0.05,1.2,1.32]],
    m_ox: [[74,28,20],[-0.07,-0.0,1.09,1.76]],
    m_turtle: [[70,28,19],[0.45,0.01,1.33,0.88]],
    m_twin: [[69,28,18],[0,-0.03,1.11,2.08]],
    m_wedge: [[70,28,19],[0.03,0.03,1.05,1.25]],
    m_table: [[73,28,20],[0.07,0.06,1.2,0.9]],
    m_mushroom: [[74,32,20],[0.04,0.04,0.99,1.96]],
    m_beak: [[74,28,20],[0.36,0.01,1.03,2.04]],
    m_boat: [[74,30,20],[-0.02,-0.01,1.27,1.33]],
    m_saddle: [[66,28,18],[-0.03,0.03,1.11,1.17]],
    m_steps: [[66,28,18],[-0.02,-0.02,1.16,1.67]],
    m_spire: [[66,28,18],[-0.03,0.01,0.71,2.67]],
    m_camel: [[65,44,34],[-0.05,0.03,1.18,1.61]],
    m_notch: [[66,28,18],[-0.06,0.01,1.18,1.8]],
    m_basin: [[74,28,20],[-0.01,-0.03,1.22,1.08]],
    m_moon: [[72,28,18],[-0.12,-0.12,1.16,1.4]],
    m_lean: [[67,28,18],[-0.1,0.03,0.96,2.08]],
    m_tower: [[72,28,18],[-0.02,0.01,0.77,2.25]],
    m_pyramid: [[66,28,18],[0.27,0.01,1.17,1.87]],
    m_shelf: [[74,28,20],[0.05,-0.01,1.31,1.9]],
    m_pair: [[56,36,26],[0.04,-0.03,1.09,1.78]],
    m_mother: [[68,34,34],[0.06,0.16,1.17,1.45]],
    m_three: [[64,44,34],[0.01,0.05,0.96,2.02]],
    m_gate: [[72,40,32],[-1.25,0,0.6,1.3],[1.25,0,0.6,1.3]],
    m_balance: [[60,38,38],[0.12,-0.05,0.9,1.97]],
    m_dolmen: [[68,32,32],[-0.85,0,0.55,1.55],[0.85,0,0.55,1.55]],
    m_cave: [[66,28,18],[-0.95,-0.1,0.6,1.5],[0.95,-0.1,0.6,1.5],[0,-0.75,0.6,1.7]],
    m_wave: [[72,40,32],[-0.07,0.02,0.92,2.14]],
    m_egg: [[74,32,20],[0,0.01,0.75,2.34]],
    m_ridge: [[62,28,18],[-0.05,0.07,1.28,2.19]]
  };
  E.rocks = LIST.map(function (q) { return "eco_rk_" + q[0]; });
  LIST.forEach(function (q, i) {
    G["rk_" + q[0]] = function (T, lod, seed) { var r = K.rng(seed), M = new Rock(q[4], K.pal(T, q[3])); q[5](M, T, r, lod); return M.build(T, r); };
    var d = DIM[q[0]]; if (!d) return;
    E.define({ id: "eco_rk_" + q[0], version: 1, name: q[1], icon: q[2], cat: "石頭", category: "rock", triangleCount: d[0][0], renderMode: "instanced", pivot: { type: "ground-center", up: "+Y", forward: "+Z", unit: "m" }, seed: 101 + i * 7, rock: true,
      lodLevels: d[0].map(function (t, l) { return { level: l, triangleCount: t, maxDistance: DIST[l], castShadow: l < 1, source: { generator: "rk_" + q[0], lod: l } }; }),
      colliders: d.slice(1).map(function (c) { return { x: c[0], z: c[1], r: c[2], h: c[3] }; }), license: "自製（程式生成；質感圖含 ambientCG CC0）" });
  });
})(window);
