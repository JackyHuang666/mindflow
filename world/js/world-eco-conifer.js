/*!
 * MFWorld 寫實松柏 — 在 world-eco-trees.js 之後載入，取代同名松柏的外觀（id、尺寸、原點、碰撞、換模距離都不變）
 *   近景 ≤800 面。針葉是圖集裁切的枝片，樹幹是不對稱、有板根的扭曲管；全部松柏共用一個材質、兩張 1024 貼圖（tools/conifer/bake.py 產生）。
 *   停用：網址加 ?conifer=0，恢復原本的無貼圖版。
 */
(function (w) {
  "use strict";
  var E = w.MFWorld.eco, K = E.kit, G = E.generators, mix = K.mix, mix3 = K.mix3, norm = K.norm, curve = K.curve, clamp = K.clamp, TAU = Math.PI * 2, RAD = Math.PI / 180, MAX = 800, Y = -0.12;
  E.coniferBase = "models/plants/";
  function add(a, b, k) { return [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

  /* ───────── 一、網格：樹皮頂點共用（法線由實際形狀算），針葉法線由樹冠方向給 ───────── */
  // 圖集格 [u0, v0, u1, v1]，根部在下
  function cell(x, y, h) { var e = 4 / 1024; return [x / 1024 + e, 1 - (y + h) / 1024 + e, (x + 256) / 1024 - e, 1 - y / 1024 - e]; }
  var C = { pineSide: cell(512, 0, 512), pineTop: cell(512, 512, 256), pineUp: cell(512, 768, 256), cypUp: cell(768, 0, 512), junSide: cell(768, 512, 256), junTop: cell(768, 768, 256) };
  function Mesh() { this.p = []; this.n = []; this.c = []; this.u = []; this.w = []; this.i = []; this.bark = 0; }
  Mesh.prototype = {
    v: function (p, n, c, u, v, wind, leaf) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.c.push(c[0], c[1], c[2]); this.u.push(u, v); this.w.push(wind || 0, leaf || 0); return this.w.length / 2 - 1; },
    t: function (a, b, c) { this.i.push(a, b, c); },
    tris: function () { return this.i.length / 3; },
    barkNormals: function () {                                            // 樹皮做完就呼叫：依面積平均
      var n = this.n, p = this.p, I = this.i, k, j; for (k = 0; k < n.length; k++) n[k] = 0;
      function V(i) { return [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]; }
      for (k = 0; k < I.length; k += 3) { var a = V(I[k]), f = cross(add(V(I[k + 1]), a, -1), add(V(I[k + 2]), a, -1)); for (j = 0; j < 3; j++) { n[I[k + j] * 3] += f[0]; n[I[k + j] * 3 + 1] += f[1]; n[I[k + j] * 3 + 2] += f[2]; } }
      for (k = 0; k < n.length; k += 3) { var q = norm([n[k], n[k + 1], n[k + 2]]); n[k] = q[0]; n[k + 1] = q[1]; n[k + 2] = q[2]; }
      this.bark = this.tris();
    },
    /** 尺寸貼齊原模型的包圍盒：以樹根原點為中心，六個方向各自微調，原點不動 */
    fit: function (b) {
      var p = this.p, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], k, i; for (i = 0; i < p.length; i++) { k = i % 3; if (p[i] < lo[k]) lo[k] = p[i]; if (p[i] > hi[k]) hi[k] = p[i]; }
      for (i = 0; i < p.length; i++) { k = i % 3; p[i] *= p[i] < 0 ? b[k] / lo[k] : b[k + 3] / hi[k]; }
      this.ratio = [0, 1, 2].map(function (k) { return [+(b[k] / lo[k]).toFixed(2), +(b[k + 3] / hi[k]).toFixed(2)]; });
    },
    build: function (T) {
      var g = new T.BufferGeometry(), F = T.Float32BufferAttribute; g.setAttribute("position", new F(this.p, 3)); g.setAttribute("normal", new F(this.n, 3)); g.setAttribute("color", new F(this.c, 3)); g.setAttribute("uv", new F(this.u, 2)); g.setAttribute("aWind", new F(this.w, 2));
      g.setIndex(this.i); g.computeBoundingBox(); g.computeBoundingSphere(); g.userData = { bark: this.bark, fit: this.ratio }; return g;
    }
  };

  /**
   * 樹幹、樹枝、樹根共用的管：截面不是圓的（幾道順著扭轉方向走的筋），粗細有起伏，末端收尖。
   * o：{ strip 樹皮條 0 松／1 柏, twist 扭轉, rib 筋的深度, base 底部往外擴, kt 亂數, col 染色(t, a, h), tip 收尖 }
   */
  function trunk(M, pts, seg, sides, o) {
    var prev = null, u = null, len = 0, lp = null, x0 = (o.strip ? 256 : 0) + 5, span = 246 * (o.wide || 1), k = o.kt || 0, j, s;
    for (j = 0; j <= seg; j++) {
      var f = o.base && seg > 6 ? Math.pow(j / seg, 1.25) : j / seg, p = curve(pts, f), a = curve(pts, Math.min(1, f + 0.03)), b = curve(pts, Math.max(0, f - 0.03)), d = norm(add(a, b, -1)), ring = [];
      u = u ? norm(add(u, d, -dot(u, d))) : norm(add([0.9, 0.1, 0.4], d, -dot([0.9, 0.1, 0.4], d))); var v = cross(u, d); if (lp) len += Math.hypot(p[0] - lp[0], p[1] - lp[1], p[2] - lp[2]); lp = p;
      if (o.tip && j === seg) { var e = M.v(p, d, o.col(f, 0, p), (x0 + span / 2) / 1024, len / 2.3 + k); for (s = 0; s < sides; s++) M.t(prev[s], prev[(s + 1) % sides], e); return; }
      for (s = 0; s < sides; s++) {
        var q = s / sides * TAU, tw = q - (o.twist || 0) * f, r = p[3] * (1 + (o.rib || 0) * (0.6 * Math.cos(tw * 2 + k * 5) + 0.55 * Math.cos(tw * 3 + k * 9 + f * 2)) + (o.rib || 0) * 0.5 * Math.sin(f * 17 + k * 7 + Math.cos(q)));
        if (o.base) r *= 1 + o.base * Math.pow(1 - f, 7) * (0.75 + 0.6 * Math.cos(q * o.lobes + k * 3));                     // 板根：底部往樹根方向鼓出
        var P = add(add(p, u, Math.cos(q) * r), v, Math.sin(q) * r); if (o.base && j === 0) P[1] = p[1];
        var z = s / sides * (sides > 7 ? 2 : 1), m = sides < 5 ? s / (sides - 1) : Math.abs(1 - (z % 1) * 2);      // 樹皮左右鏡射繞圈：沒有接縫、不必多頂點
        ring.push(M.v(P, [0, 1, 0], o.col(f, q, P), (x0 + span * m) / 1024, len / 2.3 + k));
      }
      if (prev) for (s = 0; s < sides; s++) { var n = (s + 1) % sides; if ((s + j) % 2) { M.t(prev[s], prev[n], ring[s]); M.t(prev[n], ring[n], ring[s]); } else { M.t(prev[s], ring[n], ring[s]); M.t(prev[s], prev[n], ring[n]); } }
      prev = ring;
    }
  }

  /** 一張針葉片：2 面。p 根部（top 時為中心）、up 生長方向、face 片面朝向、nn 受光法線 */
  function card(M, uv, p, up, face, W, H, nn, c0, c1, wi, top) {
    var si = norm(cross(up, face)), o = top ? add(p, up, -H / 2) : p, hw = W / 2, flip = M.fl = !M.fl, a = flip ? uv[2] : uv[0], b = flip ? uv[0] : uv[2], e = add(o, up, H);
    var n = function (s, t) { return norm(add(add(nn, si, s * 0.28), up, t)); };
    var i = [M.v(add(o, si, -hw), n(-1, top ? -0.25 : 0), c0, a, uv[1], wi * 0.6, 1), M.v(add(o, si, hw), n(1, top ? -0.25 : 0), c0, b, uv[1], wi * 0.6, 1), M.v(add(e, si, hw), n(1, 0.25), c1, b, uv[3], wi, 1), M.v(add(e, si, -hw), n(-1, 0.25), c1, a, uv[3], wi, 1)];
    M.t(i[0], i[1], i[2]); M.t(i[0], i[2], i[3]);
  }

  /* ───────── 二、盆景樹形（迎客松、真柏、層雲柏）：沿用原本的主幹曲線與雲片位置 ───────── */
  var KIND = {
    pine: { strip: 0, rib: 0.15, twist: 1.6, q: 0.5, br: 0.11, top: C.pineTop, up: C.pineUp, side: C.pineSide, tint: [[0.46, 0.50, 0.52], [0.92, 0.94, 0.80], [1.34, 1.26, 0.82]], size: 0.72 },
    juniper: { strip: 1, rib: 0.2, twist: 4.2, q: 0.7, br: 0.1, dead: 1, top: C.junTop, up: C.junSide, side: C.cypUp, tint: [[0.44, 0.50, 0.54], [0.90, 0.94, 0.86], [1.28, 1.24, 0.90]], size: 0.66 },
    cypress: { strip: 1, rib: 0.16, twist: 2.2, q: 0.95, br: 0.1, top: C.junTop, up: C.junSide, side: C.cypUp, tint: [[0.44, 0.50, 0.48], [0.92, 0.95, 0.78], [1.34, 1.26, 0.82]], size: 0.72 },
    spruce: { strip: 0, twist: 1, side: C.cypUp, tint: [[0.42, 0.52, 0.60], [0.84, 0.94, 0.98], [1.22, 1.24, 1.08]] }
  };
  function barkCol(S, r, H, dead) {                                        // 根部偏暗帶濕氣，往上轉灰；每棵色調不同；舍利（枯白帶）順著扭轉走
    var w0 = 0.9 + r() * 0.25, red = r() * 0.14;
    return function (f, q, P) {
      var h = clamp(P[1] / H, 0, 1), k = w0 * mix(0.78, 1.22, h) * (0.92 + 0.12 * Math.cos(q * 2 + f * 9)), c = [k * (1.06 + red), k, k * (0.96 - red * 0.5)];
      if (dead) { var s = Math.cos(q - S.twist * f * 1.0 - 2.2); if (s > 0.55 && f > 0.08 && f < dead) c = [2.1, 2.15, 2.2]; }
      return c;
    };
  }
  function roots(M, S, r, n, R, o, col, sides) {                            // 露根：從板根接出去，貼地彎曲，末端鑽進土裡
    var k0 = r() * TAU;
    for (var i = 0; i < n; i++) { var a = k0 + i / n * TAU + (r() - 0.5) * 0.7, b = a + (r() - 0.5) * 0.9, L = R * (2.0 + r() * 1.3), rr = R * (0.3 + r() * 0.16);
      trunk(M, [[o[0] + Math.cos(a) * R * 0.3, R * 0.55, o[2] + Math.sin(a) * R * 0.3, rr * 1.15], [o[0] + Math.cos(a) * R * 1.15, R * 0.3, o[2] + Math.sin(a) * R * 1.15, rr * 0.85], [o[0] + Math.cos(b) * L * 0.78, R * 0.1, o[2] + Math.sin(b) * L * 0.78, rr * 0.5], [o[0] + Math.cos(b) * L * 1.1, Y * 0.8, o[2] + Math.sin(b) * L * 1.1, 0.02]], 3, sides, { strip: S.strip, rib: 0.14, kt: r(), tip: 1, col: col }); }
  }
  function bonsai(T, lod, s, S, v, box) {
    var r = K.rng(s + 5), M = new Mesh(), nt = v.t.length, B = [], q0 = v.q || S.q, H = box[4], col = barkCol(S, r, H, S.dead && (v.dead || 0.8)), plain = barkCol(S, r, H, 0), nr = lod ? 0 : v.roots === 0 ? 0 : v.roots || 4;
    v.t.forEach(function (p, k) { var big = nt < 3 || k === 0, leg = v.legs && k; if (v.legs && lod === 2 && k > 2) return; trunk(M, p, leg ? [4, 2, 1][lod] : lod === 2 ? (nt > 1 ? 3 : p.length - 1) : lod ? 6 : nt > 1 ? (big ? 8 : 6) : 13, leg ? [5, 3, 3][lod] : lod === 2 ? 3 : lod ? 6 : nt > 1 ? 6 : 8, { strip: S.strip, rib: S.rib, twist: v.twist || S.twist, base: p[0][1] <= 0 ? 0.55 : 0, lobes: nr > 4 ? 5 : 4, kt: r(), col: k ? plain : col }); });
    if (nr) roots(M, S, r, nr, v.t[0][0][3], v.t[0][0], plain, 3);
    (v.jin || []).forEach(function (j) { if (lod < 2) { var f = curve(v.t[0], j[0]), a = j[1] * RAD; trunk(M, [[f[0], f[1], f[2], Math.max(0.05, f[3] * 0.6)], [f[0] + Math.cos(a) * j[2] * 0.5, f[1] + j[3] * 0.3, f[2] + Math.sin(a) * j[2] * 0.5, 0.045], [f[0] + Math.cos(a) * j[2], f[1] + j[3], f[2] + Math.sin(a) * j[2], 0.01]], 2, 3, { strip: 1, rib: 0.1, kt: r(), tip: 1, wide: 0.5, col: function () { return [2.1, 2.15, 2.2]; } }); } });
    v.p.forEach(function (d, i) {
      var tk = v.t[d[6] || 0], f = curve(tk, d[0]), a = d[1] * RAD, c = [f[0] + Math.cos(a) * d[2], f[1] + d[3], f[2] + Math.sin(a) * d[2]], g = curve(tk, Math.max(0, d[0] - 0.05));
      B.push({ p: c, r: d[4], q: q0, a: a, l: d[2] });
      if (lod < 2 && d[2] > 0.1) {                                          // 橫枝：從樹幹裡面、順著樹幹方向長出來再轉彎，根部較粗，接點不會像插上去
        var R = Math.min(S.br, f[3] * 0.62), z = (i % 2 ? 1 : -1) * 0.1 * d[2], px = -Math.sin(a) * z, pz = Math.cos(a) * z;
        trunk(M, [[g[0], g[1], g[2], R * 1.5], [mix(f[0], c[0], 0.3) + px * 0.5, mix(f[1], c[1], 0.3) + 0.06, mix(f[2], c[2], 0.3) + pz * 0.5, R], [mix(f[0], c[0], 0.66) - px, mix(f[1], c[1], 0.7) - 0.1, mix(f[2], c[2], 0.66) - pz, R * 0.7], [c[0], c[1] - 0.04, c[2], 0.02]], lod ? 2 : 3, 3, { strip: S.strip, rib: 0.12, kt: r(), tip: 1, wide: 0.5, col: plain });
      }
      else if (lod < 2 && d[3] > 0.12) trunk(M, [[f[0], f[1] - 0.12, f[2], f[3] * 1.05], [f[0] + 0.05, f[1] + d[3] * 0.5, f[2] - 0.03, f[3] * 0.8], [c[0], c[1] + 0.12, c[2], 0.02]], 2, lod ? 3 : 6, { strip: S.strip, rib: 0.12, kt: r(), tip: 1, col: plain });     // 頂冠較高的老樹：主幹接進樹冠，不懸空
      if (d[5]) { var b = a + (i % 2 ? 1.9 : -1.9); B.push({ p: [c[0] + Math.cos(b) * d[4] * 0.72, c[1] + d[4] * 0.16, c[2] + Math.sin(b) * d[4] * 0.72], r: d[4] * 0.66, q: q0, a: b, l: 0 }); }
    });
    M.barkNormals();
    /* 針葉：每片雲片由三種枝片交錯——平鋪的放射針束（蓋住頂面）、往外伸的側枝（打散邊緣）、直立新梢（頂面起伏） */
    var left = ((lod === 2 ? 118 : lod ? 330 : MAX) - M.tris()) >> 1, sum = 0, acc = 0, used = 0, big = [1, 1.42, 2.1][lod]; B.forEach(function (b) { sum += b.r * b.r; });
    B.forEach(function (b, bi) {
      acc += b.r * b.r; var up2 = Math.round(left * acc / sum), n = up2 - used, k0 = r() * TAU, w1 = r() * 9, w2 = r() * 9; used = up2;
      for (var j = 0; j < n; j++) {
        var t = (j + 0.5) / n, a = k0 + j * 2.39996 + (r() - 0.5) * 0.7, rim = 1 + 0.17 * Math.sin(a * 2 + w1) + 0.12 * Math.sin(a * 3 + w2), x = Math.sqrt(t) * (0.9 + r() * 0.16), ca = Math.cos(a), sa = Math.sin(a), dome = Math.sqrt(Math.max(0, 1 - x * x * 0.96));
        var kind = lod === 2 ? (j % 3 ? 0 : 2) : j % 7, y = b.r * b.q * (dome * 0.62 - 0.2 + (r() - 0.5) * 0.18), R = b.r * rim * x, L = b.r * S.size * big * (0.84 + r() * 0.34), out = [ca, 0, sa], lo = false;
        var P = [b.p[0] + ca * R * 0.86, b.p[1] + y, b.p[2] + sa * R * 0.86], nn = norm([ca * x * 0.9, 0.35 + dome * 0.8, sa * x * 0.9]), h = clamp(0.3 + dome * 0.4 + (y / (b.r * b.q)) * 0.35 + (r() - 0.5) * 0.34, 0, 1), wi = 0.05 * clamp((P[1] - 1) / 4, 0, 1);
        if (kind === 5 || (kind === 3 && x < 0.5)) { lo = true; h *= 0.4; P = [b.p[0] + ca * R * 0.6, P[1] - b.r * b.q * 0.14, b.p[2] + sa * R * 0.6]; nn = norm([ca, 0.1, sa]); }                            // 底層暗枝：從下往上看有厚度
        var gray = r() < 0.22, c1 = h < 0.5 ? mix3(S.tint[0], S.tint[1], h * 2) : mix3(S.tint[1], S.tint[2], h * 2 - 1); if (gray) c1 = [c1[0] * 1.02, c1[1] * 0.97, c1[2] * 1.22]; var c0 = [c1[0] * 0.66, c1[1] * 0.68, c1[2] * 0.72];
        if (kind === 2 || kind === 6) {                                      // 側枝：往外、微微上揚
          var el = (r() - 0.25) * 0.55, a2 = a + (r() - 0.5) * 0.8, dir = norm([Math.cos(a2), el, Math.sin(a2)]), ln = L * 1.35, ba = add(P, dir, -ln * 0.52);
          card(M, S.side, ba, dir, norm([(r() - 0.5) * 0.9, 1, (r() - 0.5) * 0.9]), ln * 0.56, ln, nn, c0, c1, wi);
        } else if (kind === 1 || kind === 4) {                               // 直立新梢
          var u3 = norm([ca * x * 0.75 + (r() - 0.5) * 0.3, 1, sa * x * 0.75 + (r() - 0.5) * 0.3]), fa = r() * TAU; card(M, S.up, add(P, u3, -L * 0.34), u3, [Math.cos(fa), 0.1, Math.sin(fa)], L * 0.95, L * 0.86, nn, c0, mix3(c1, S.tint[2], 0.3), wi * 1.2);
        } else {                                                            // 平鋪針束，隨雲片弧度傾斜
          var fn = norm([ca * x * (lo ? -0.3 : 0.55) + (r() - 0.5) * 0.5, 1, sa * x * (lo ? -0.3 : 0.55) + (r() - 0.5) * 0.5]), sp = r() * TAU, dr = norm(add([Math.cos(sp), 0, Math.sin(sp)], fn, -dot([Math.cos(sp), 0, Math.sin(sp)], fn))); card(M, S.top, P, dr, fn, L * 1.12, L * 1.12, nn, mix3(c0, c1, 0.6), c1, wi, 1);
        }
      }
    });
    M.fit(box); return M.build(T);
  }

  /* ───────── 三、直立柏樹：沿用原本的輪廓，改成一層層往上伸的長枝片 ───────── */
  function flame(T, lod, s, v, box) {
    var S = KIND.cypress, r = K.rng(s + 5), M = new Mesh(), H = box[4], plain = barkCol(S, r, H, 0), B = v.c, top = 0, k, tk = v.tk;
    B.forEach(function (q) { top = Math.max(top, q[1]); });
    if (!tk) { var e = [(r() - 0.5) * 0.16, (r() - 0.5) * 0.16]; tk = [[[0, Y, 0, 0.3], [e[0], 0.55, e[1], 0.2], [-e[0] * 0.8, 1.2, -e[1], 0.16], [0, Math.max(top * 0.62, v.th || 0), 0, 0.07]]]; }
    tk.forEach(function (p) { trunk(M, p, lod === 2 ? 2 : lod ? 4 : 9, lod === 2 ? 3 : lod ? 6 : 8, { strip: 1, rib: 0.2, twist: 2.6, base: 0.6, lobes: 4, kt: r(), col: plain }); });
    if (!lod) roots(M, S, r, 4, 0.3, [0, 0, 0], plain, 3);
    M.barkNormals();
    var left = ((lod === 2 ? 110 : lod ? 340 : MAX) - M.tris()) >> 1, sum = 0, acc = 0, used = 0, big = [1, 1.4, 2][lod], A = B.map(function (q) { var a = q[3] * q[3] * Math.sqrt(q[4]); sum += a; return a; });
    B.forEach(function (b, bi) {
      acc += A[bi]; var up2 = Math.round(left * acc / sum), n = up2 - used, k0 = r() * TAU, w1 = r() * 9; used = up2; var hh = b[3] * b[4];
      for (var j = 0; j < n; j++) {
        var t = (j + 0.5) / n, u = mix(-0.92, 0.9, t), a = k0 + j * 2.39996 + (r() - 0.5) * 0.6, ca = Math.cos(a), sa = Math.sin(a), q = Math.sqrt(1 - u * u), inn = j % 4 === 3, R = b[3] * q * (1 + 0.13 * Math.sin(a * 2 + w1 + u * 2) + (r() - 0.5) * 0.16) * (inn ? 0.3 : 0.62) * (v.fat ? 1.25 : 1), y = b[1] + hh * u;
        var P = [b[0] + ca * R, y, b[2] + sa * R], lean = 0.2 + r() * 0.3 + (u < -0.4 ? 0.25 : 0), up = norm([ca * lean * (u > 0.3 ? 0.3 : 1), 1, sa * lean * (u > 0.3 ? 0.3 : 1)]), L = (v.fat ? hh * 1.9 : Math.min(hh * 1.25, (v.card || 0.4) * 2.5)) * big * (0.8 + r() * 0.4), yaw = (r() - 0.5) * 1.5, fa = [Math.cos(a + yaw), 0, Math.sin(a + yaw)];
        var h = clamp(0.28 + 0.34 * (y / H) + 0.24 * u + (r() - 0.5) * 0.42 - (inn ? 0.3 : 0), 0, 1), c1 = h < 0.5 ? mix3(S.tint[0], S.tint[1], h * 2) : mix3(S.tint[1], S.tint[2], h * 2 - 1); if (r() < 0.22) c1 = [c1[0], c1[1] * 0.97, c1[2] * 1.2]; var c0 = [c1[0] * 0.58, c1[1] * 0.6, c1[2] * 0.64], nn = norm([ca, 0.3 + u * 0.4, sa]), wi = 0.09 * clamp((y - 0.6) / 4, 0, 1);
        if (j % 5 === 2) card(M, S.up, add(P, up, -L * 0.25), norm([ca * 0.9, 0.9, sa * 0.9]), norm([-sa * 0.3 + ca * 0.5, 0.2, ca * 0.3 + sa * 0.5]), L * 0.72, L * 0.62, nn, c0, c1, wi);
        else card(M, S.side, add(P, up, -L * 0.48), up, fa, L * 0.46, L, nn, c0, c1, wi);
      }
    });
    M.fit(box); return M.build(T);
  }

  /* ───────── 雲杉：一層層外伸、微微下垂的枝片，越往上越短；面數維持原本的 364／202／46 ───────── */
  function spruce(T, lod, s, box) {
    var S = KIND.spruce, r = K.rng(s + 5), M = new Mesh(), H = box[4], plain = barkCol(S, r, H, 0), n, j, k0 = r() * TAU;
    trunk(M, [[0, Y, 0, 0.27], [0.05, 1.2, 0.03, 0.17], [-0.03, 3, -0.02, 0.1], [0, H * 0.93, 0, 0.02]], [5, 3, 1][lod], [6, 5, 3][lod], { strip: 0, rib: 0.14, twist: 1, base: 0.5, lobes: 3, kt: r(), tip: 1, col: plain });
    M.barkNormals(); n = ([364, 202, 46][lod] - M.tris()) >> 1;
    if (lod === 2) {                                                      // 遠景：四層直立交錯片，蓋住主幹、輪廓成錐形
      for (j = 0; j < n; j++) { var k = Math.floor(j * 4 / n), y0 = 0.45 + k * H * 0.205, b = j * 2.39996, R2 = (1 - y0 / H) * 1.75 + 0.3, fx = Math.cos(b), fz = Math.sin(b), c2 = mix3(S.tint[0], S.tint[1], 0.5 + 0.12 * k + r() * 0.3);
        card(M, S.side, [fx * R2 * 0.22, y0, fz * R2 * 0.22], norm([-fx * 0.12, 1, -fz * 0.12]), [fx, 0, fz], R2 * 1.75, H * (k === 3 ? 0.37 : 0.42), norm([fx, 0.5, fz]), [c2[0] * 0.5, c2[1] * 0.54, c2[2] * 0.6], c2, 0.05); }
      M.fit(box); return M.build(T);
    }
    for (j = 0; j < n; j++) {
      var t = Math.pow((j + 0.5) / n, 1.12), tier = [10, 7, 4][lod], q = t * tier, y = mix(0.75, H * 0.9, (Math.floor(q) + 0.8 * (q % 1) + 0.1) / tier), h = y / H, a = k0 + j * 2.39996 + (r() - 0.5) * 0.5, ca = Math.cos(a), sa = Math.sin(a);
      var L = (1.6 * Math.pow(1 - h, 0.8) + 0.42) * (0.84 + r() * 0.3) * [1, 1.03, 1.1][lod], dn = mix(-0.36, 0.75, h * h) + (r() - 0.5) * 0.3, dir = norm([ca, dn, sa]), roll = (j % 3 === 1 ? (r() < 0.5 ? -1 : 1) * (0.95 + r() * 0.4) : (r() - 0.5) * 1.5), side = [-sa, 0, ca], up = cross(side, dir); if (up[1] < 0) up = [-up[0], -up[1], -up[2]];
      var face = norm(add(add([0, 0, 0], up, Math.cos(roll)), side, Math.sin(roll))), in0 = 0.02 + 0.06 * r(), P = [ca * in0, y, sa * in0], lit = clamp(0.3 + 0.3 * h + (r() - 0.5) * 0.5 + (Math.cos(roll) - 0.8) * 0.3, 0, 1), c1 = lit < 0.5 ? mix3(S.tint[0], S.tint[1], lit * 2) : mix3(S.tint[1], S.tint[2], lit * 2 - 1);
      card(M, S.side, P, dir, face, L * [0.62, 0.74, 1.0][lod], L, norm([ca * 0.8, 0.55, sa * 0.8]), [c1[0] * 0.42, c1[1] * 0.46, c1[2] * 0.52], c1, 0.02 + 0.06 * h);
    }
    M.fit(box); return M.build(T);
  }

  /* ───────── 四、材質：PBR（MeshStandardMaterial），全部松柏共用一個 ───────── */
  var WIND = "\n#ifdef USE_INSTANCING\n vec3 iP = instanceMatrix[3].xyz; float ph = dot(iP.xz, vec2(0.37, 0.53)) + position.x * 0.8 + position.z * 0.6;\n transformed.xz += aWind.x * vec2(sin(uEcoT * 1.6 + ph), cos(uEcoT * 1.25 + ph * 1.3) * 0.7);\n vCf.y = fract(sin(dot(floor(iP.xz * 10.0), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;\n#endif\n";
  E.coniferMat = function (T, sh) {
    var X = sh.tex || (sh.tex = {}); if (X["#conifer"]) return X["#conifer"].p;
    var x = X["#conifer"] = {}, m = x.mat = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, alphaTest: 0.42, roughness: 1, metalness: 0, envMapIntensity: 0.55 }); m.name = "eco-conifer"; m.extensions = { derivatives: true };
    function load(n, srgb) { return new Promise(function (ok, no) { var u = E.coniferBase + n, t = new T.TextureLoader().load(E.smallUrl ? E.smallUrl(u) : u, function () { ok(t); }, null, function () { delete X["#conifer"]; no(new Error("載入失敗 " + n)); }); t.wrapT = T.RepeatWrapping; t.anisotropy = 4; if (srgb) t.encoding = T.sRGBEncoding; }); }
    return (x.p = Promise.all([load("conifer-a.webp?v=2", 1), load("conifer-b.webp?v=2")]).then(function (t) {
      x.extra = [t[1]]; m.map = t[0];
      m.onBeforeCompile = function (s) {
        s.uniforms.uEcoT = sh.U; s.uniforms.cfB = { value: t[1] };
        s.vertexShader = "attribute vec2 aWind; uniform float uEcoT; varying vec2 vCf;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vCf = vec2(aWind.y, 0.0);" + WIND);
        s.fragmentShader = "uniform sampler2D cfB; varying vec2 vCf; vec3 cfT; float cfAo;\n" + s.fragmentShader
          .replace("#include <map_fragment>", ["vec4 tx = texture2D(map, vUv); cfT = texture2D(cfB, vUv).rgb; bool leaf = vCf.x > 0.5; cfAo = 1.0;",
            "if (leaf) { tx.a = (tx.a - 0.12) / 0.88; vec2 px = fwidth(vUv) * 1024.0; vec3 fn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); tx.a *= (1.0 + 0.24 * max(0.0, log2(min(px.x, px.y)))) * smoothstep(0.06, 0.30, abs(dot(fn, normalize(vViewPosition)))); } else { cfAo = clamp(tx.a * 2.0 - 1.0, 0.0, 1.0); tx.a = 1.0; }",      // 遠處縮圖時補回針葉覆蓋率，樹冠不會越遠越稀；正好側對鏡頭的片淡掉，不會拉出一條線
            "diffuseColor *= mapTexelToLinear(tx);"].join("\n"))
          .replace("#include <color_fragment>", "#include <color_fragment>\n diffuseColor.rgb *= (leaf ? 1.22 : 1.45) * (1.0 + vCf.y * vec3(0.22, 0.12, 0.18));")
          .replace("#include <roughnessmap_fragment>", "float roughnessFactor = roughness * (leaf ? 0.86 : cfT.b);")
          .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n normal = normalize(vNormal); geometryNormal = normal;")                                // 針葉兩面受光一致
          .replace("#include <normal_fragment_maps>", ["vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vUv), s1 = dFdy(vUv); vec3 a1 = cross(q1, normal), a0 = cross(normal, q0), tT = a1 * s0.x + a0 * s1.x, tB = a1 * s0.y + a0 * s1.y; float dt = max(dot(tT, tT), dot(tB, tB));",
            "vec2 nx = (cfT.rg * 2.0 - 1.0) * (leaf ? 0.5 : 1.15); normal = normalize((tT * nx.x + tB * nx.y) * (dt == 0.0 ? 0.0 : inversesqrt(dt)) + normal * sqrt(max(0.05, 1.0 - min(0.95, dot(nx, nx)))));"].join("\n"))
          .replace("#include <lights_physical_pars_fragment>", ["#include <lights_physical_pars_fragment>", "#undef RE_Direct", "#define RE_Direct cfDirect",
            "void cfDirect(const in IncidentLight L, const in GeometricContext g, const in PhysicalMaterial M, inout ReflectedLight R) { vec3 s0 = R.directSpecular; RE_Direct_Physical(L, g, M, R); if (vCf.x > 0.5) R.directSpecular = mix(s0, R.directSpecular, 0.12);",
            " if (vCf.x > 0.5) { float b = saturate(dot(g.viewDir, -L.direction)); R.directDiffuse += L.color * M.diffuseColor * vec3(0.62, 0.72, 0.22) * (0.10 + 0.55 * b * b * b) * saturate(0.55 - dot(g.normal, L.direction)); } }"].join("\n"))                    // 逆光時針葉微微透光；含陰影，不多算光源
          .replace("#include <aomap_fragment>", "reflectedLight.indirectDiffuse *= cfAo * (leaf ? 1.5 : 2.1); reflectedLight.indirectSpecular *= leaf ? 0.15 : cfAo * 0.6; reflectedLight.directDiffuse *= mix(0.55, 1.0, cfAo);");
      };
      m.customProgramCacheKey = function () { return "ecoConifer1"; }; m.needsUpdate = true;
      m.customDepth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, alphaTest: 0.49, map: t[0] }); return m;
    }));
  };

  /* ───────── 五、換上：只改生成器與面數登記，其他欄位照舊 ───────── */
  // id: [近, 中, 遠面數, [原模型包圍盒 min xyz, max xyz]]
  E.CONIFER_DATA = /*DATA*/{"eco_tree_spruce":[364,201,45,[-1.81,-0.1,-1.887,1.823,6.25,1.775]],"eco_tree_pine_1":[800,330,118,[-2.603,-0.12,-1.855,2.796,5.503,2.258]],"eco_tree_pine_2":[799,329,118,[-2.914,-0.12,-1.424,2.632,4.902,2.056]],"eco_tree_pine_3":[799,329,118,[-2.822,-0.12,-1.356,2.93,4.567,2.064]],"eco_tree_pine_4":[800,330,118,[-2.897,-0.12,-1.259,3.03,5.152,1.858]],"eco_tree_pine_5":[800,330,118,[-2.66,-0.12,-1.817,3.058,3.326,1.868]],"eco_tree_pine_6":[799,329,118,[-1.975,-0.12,-1.508,2.792,3.909,1.618]],"eco_tree_pine_7":[799,329,118,[-1.96,-0.12,-1.028,2.44,5.846,1.493]],"eco_tree_pine_8":[800,330,118,[-2.175,-0.12,-1.592,2.849,4.113,1.918]],"eco_tree_pine_9":[800,330,118,[-2.289,-0.12,-1.725,2.575,5.051,1.765]],"eco_tree_pine_10":[800,330,118,[-2.359,-0.12,-2.392,2.834,4.811,2.463]],"eco_tree_juniper_1":[800,330,118,[-2.52,-0.12,-1.95,1.819,4.425,2.526]],"eco_tree_juniper_2":[800,330,118,[-2.749,-0.12,-1.635,2.747,4.644,1.277]],"eco_tree_juniper_3":[799,329,118,[-2.321,-0.12,-1.762,2.532,4.191,1.442]],"eco_tree_juniper_4":[799,329,118,[-2.378,-0.12,-1.269,2.568,4.481,1.778]],"eco_tree_juniper_5":[799,329,118,[-2.294,-0.12,-1.685,3.063,3.053,1.527]],"eco_tree_juniper_6":[799,329,118,[-2.038,-0.12,-1.447,2.458,3.563,1.39]],"eco_tree_juniper_7":[799,329,118,[-2.559,-0.12,-1.859,2.166,4.504,2.012]],"eco_tree_juniper_8":[800,330,118,[-2.517,-0.12,-1.465,2.507,3.864,1.678]],"eco_tree_juniper_9":[800,330,118,[-2.228,-0.12,-1.678,1.973,4.783,1.811]],"eco_tree_juniper_10":[799,329,118,[-2.519,-0.12,-1.784,2.057,4.264,1.934]],"eco_tree_cypress_1":[800,340,110,[-1.044,-0.12,-0.923,1.013,5.6,0.962]],"eco_tree_cypress_2":[800,340,110,[-0.67,-0.12,-0.681,0.704,6.094,0.673]],"eco_tree_cypress_3":[800,340,110,[-1.347,-0.12,-1.354,1.486,4.888,1.336]],"eco_tree_cypress_4":[800,340,110,[-1.092,-0.12,-1.048,1.344,5.246,1.249]],"eco_tree_cypress_5":[800,340,110,[-1.008,-0.12,-1.088,0.98,5.392,1.098]],"eco_tree_cypress_6":[800,340,110,[-1.065,-0.12,-1.041,1.168,4.795,1.026]],"eco_tree_cypress_7":[800,340,110,[-0.918,-0.12,-0.928,1.432,5.188,0.94]],"eco_tree_cypress_8":[800,340,110,[-1.029,-0.12,-0.972,1.035,5.759,0.996]],"eco_tree_cypress_9":[800,330,118,[-1.956,-0.12,-1.541,1.888,5.339,1.683]],"eco_tree_cypress_10":[800,330,118,[-2.421,-0.124,-1.884,1.997,5.49,1.973]]}/*END*/;
  E.coniferGeo = function (T, id, lod, box) {
    if (id === "eco_tree_spruce") return spruce(T, lod, E.defs[id].seed, box);
    var z = /^eco_tree_(pine|juniper|cypress)_(\d+)$/.exec(id), q = K.CONIFER[z[1]][z[2] - 1][1], s = E.defs[id].seed; if (q.f) return flame(T, lod, s, q, box);
    if (q.legs) { q = Object.assign({}, q); q.t = q.t.concat([0, 1, 2, 3].map(function (k) { var a = k * 1.57 + 0.4, c = Math.cos(a), d = Math.sin(a); return [[c * 0.62, Y, d * 0.62, 0.1], [c * (k % 2 ? 0.5 : 0.3), 0.5, d * (k % 2 ? 0.3 : 0.5), 0.12], [c * 0.06, 1.12, d * 0.06, 0.2]]; })); }
    return bonsai(T, lod, s, KIND[z[1]], q, box);
  };
  if (!/[?&]conifer=0/.test(w.location ? w.location.search : "")) Object.keys(E.CONIFER_DATA).forEach(function (id) {
    var D = E.CONIFER_DATA[id], d = E.defs[id], g = d.lodLevels[0].source.generator; G[g] = function (T, lod) { return E.coniferGeo(T, id, lod, D[3]); };
    d.conifer = true; d.triangleCount = D[0]; d.lodLevels.forEach(function (L, i) { L.triangleCount = D[i]; });
  });
})(window);
