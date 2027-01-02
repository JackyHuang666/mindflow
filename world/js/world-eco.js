/*!
 * MFWorld 輕量環境素材（eco）— three.js r128，原生 JS，無相依
 *   素材登記（面數硬上限、LOD、版本、原點）＋低面數生成器＋GLB 載入器＋遠景替身＋可編輯的批次渲染場。
 *
 *   var E = MFWorld.eco;
 *   var F = E.createField({ THREE: THREE, scene: scene, renderer: renderer, quality: "mid", phys: phys });
 *   F.add({ a: "eco_tree_round", x: 3, y: 0, z: 5, r: 30, s: 1 }).then(function (it) { ... });
 *   F.update(it, { x: 4, r: 45, s: 1.2 });  F.remove(it);  F.pick(ray);
 *   F.tick(camera, 秒數);                    // 每幀呼叫：距離換模、視錐裁切、風
 *   var data = F.serialize();               // 沿用佈置存檔格式 {a,x,y,z,r,s,sd}，多一個 v（素材版本）
 *   F.dispose();                            // 沒有其他渲染場在用的素材，幾何／貼圖一併釋放
 *
 *   繪製次數上限＝用到的素材種數 × 該素材的 LOD 階數，跟放了幾個無關。
 */
(function (w) {
  "use strict";
  var MW = w.MFWorld = w.MFWorld || {}, E = MW.eco = { defs: {}, SCHEMA_VERSION: 1 };

  // 每類 LOD0 三角面硬上限：超過就拒絕登記／載入，不是只警告
  E.TRI_LIMIT = { grass: 180, flower: 180, shrub: 180, tree: 900, rock: 100, bridge: 1500 };
  E.MODES = ["instanced", "merged"];
  E.PIVOTS = ["ground-center", "deck-start-center"];
  var LOD_SCALE = { low: 0.6, mid: 0.8, high: 1, ultra: 1.3 };   // 畫質 → 換模距離倍率
  var DEG = Math.PI / 180;

  /* ───────── 一、登記與驗證 ───────── */
  E.validate = function (d) {
    var e = [], lim = E.TRI_LIMIT[d.category], prev = 0, prevTri = Infinity;
    if (!/^[a-z0-9_]+$/.test(d.id || "")) e.push("id 只能用小寫英數與底線");
    if (!(d.version >= 1) || d.version % 1) e.push("version 要是 ≥1 的整數");
    if (!lim) e.push("category 不在上限表：" + d.category);
    if (E.MODES.indexOf(d.renderMode) < 0) e.push("renderMode 不支援：" + d.renderMode);
    if (!d.pivot || E.PIVOTS.indexOf(d.pivot.type) < 0) e.push("pivot.type 不支援");
    if (!d.lodLevels || !d.lodLevels.length) e.push("至少要有一階 lodLevels");
    (d.lodLevels || []).forEach(function (L, i) {
      if (!(L.maxDistance > prev)) e.push("LOD" + i + " maxDistance 要遞增"); prev = L.maxDistance;
      if (!(L.triangleCount > 0)) e.push("LOD" + i + " 缺 triangleCount");
      if (L.triangleCount > prevTri) e.push("LOD" + i + " 面數比前一階多"); prevTri = L.triangleCount;
      var s = L.source || {}; if (!s.generator && !s.glb && s.impostorOf == null) e.push("LOD" + i + " 缺 source"); if (s.impostorOf != null && !(s.impostorOf < i)) e.push("LOD" + i + " impostorOf 要指向前面的階");
    });
    if (d.lodLevels && d.lodLevels[0] && d.triangleCount !== d.lodLevels[0].triangleCount) e.push("triangleCount 要等於 LOD0 的面數");
    if (lim && d.triangleCount > lim) e.push("面數 " + d.triangleCount + " 超過 " + d.category + " 上限 " + lim);
    return e;
  };
  E.define = function (d) {
    var e = E.validate(d); if (e.length) throw new Error("[eco] " + (d.id || "?") + "：" + e.join("；"));
    E.defs[d.id] = d; return d;
  };

  /* ───────── 二、幾何工具 ───────── */
  function rng(seed) { var s = (seed >>> 0) || 1; return function () { s = (s + 0x6D2B79F5) >>> 0; var t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function mix(a, b, t) { return a + (b - a) * t; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(a, b, v) { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }
  function norm(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function mix3(a, b, t) { return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]; }
  /** 平滑起伏（不規則但不尖銳），回傳約 -1～1 */
  function wob(p, f, k) { return (Math.sin(p[0] * f + k) * Math.cos(p[1] * f * 1.13 + k * 1.7) + Math.sin(p[2] * f * 0.91 + k * 2.3 + p[0]) * 0.6) / 1.6; }

  function Mesh() { this.p = []; this.n = []; this.c = []; this.w = []; this.i = []; }
  Mesh.prototype.v = function (p, n, c, wind, leafy) { this.p.push(p[0], p[1], p[2]); n = norm(n); this.n.push(n[0], n[1], n[2]); this.c.push(c[0], c[1], c[2]); this.w.push(wind || 0, leafy || 0); return this.w.length / 2 - 1; };
  Mesh.prototype.t = function (a, b, c) { this.i.push(a, b, c); };
  Mesh.prototype.build = function (T) {
    var g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(this.c, 3)); g.setAttribute("aWind", new T.Float32BufferAttribute(this.w, 2));
    if (this.b) { var bl = new Float32Array(this.p.length / 3 * 4), k; for (k in this.b) bl.set(this.b[k], k * 4); g.setAttribute("aBall", new T.BufferAttribute(bl, 4)); }
    g.setIndex(this.i); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  };
  function pal(T, hex) { return hex.map(function (h) { var c = new T.Color(h).convertSRGBToLinear(); return [c.r, c.g, c.b]; }); }

  /** 共用頂點的單位球：detail 0/1/2/3 ＝ 20/80/180/320 面 */
  function ico(T, detail) {
    var g = new T.IcosahedronGeometry(1, detail), a = g.attributes.position.array, map = {}, vs = [], ts = [], tri = [];
    for (var i = 0; i < a.length; i += 3) {
      var k = Math.round(a[i] * 1e4) + "," + Math.round(a[i + 1] * 1e4) + "," + Math.round(a[i + 2] * 1e4);
      if (map[k] == null) { map[k] = vs.length; vs.push([a[i], a[i + 1], a[i + 2]]); }
      tri.push(map[k]); if (tri.length === 3) { ts.push(tri); tri = []; }
    }
    g.dispose(); return { v: vs, t: ts };
  }

  /**
   * 一叢柔軟的葉團：多顆起伏球相疊。埋在別顆球裡的三角面直接丟掉（看不到又省面數）；
   * 法線混合「自己這顆」與「整體樹冠」兩個方向 → 受光柔和但仍分得出層次；相接的凹處壓暗。
   */
  function foliage(M, T, B, o) {
    if (E.kit.bare) return;                                             // 只看枝幹（挑選樹形時用）
    var y0 = Infinity, y1 = -Infinity, balls = {};
    B.forEach(function (b) { y0 = Math.min(y0, b.p[1] - b.r * b.q); y1 = Math.max(y1, b.p[1] + b.r * b.q); });
    function depth(p, self) { var m = 9; B.forEach(function (b, k) { if (k === self) return; var d = Math.hypot(p[0] - b.p[0], (p[1] - b.p[1]) / b.q, p[2] - b.p[2]) / b.r; if (d < m) m = d; }); return m; }
    function shade(p, up, self, k) {
      var h = clamp((p[1] - y0) / (y1 - y0), 0, 1); if (o.local) h = clamp(h * (1 - o.local) + o.local * (0.18 + 0.8 * smooth(-0.35, 0.95, up)), 0, 1);   // 每片雲片自己上亮下暗
      var c = h < 0.5 ? mix3(o.col[0], o.col[1], h * 2) : mix3(o.col[1], o.col[2], h * 2 - 1);
      var lit = (0.78 + 0.22 * smooth(-0.5, 0.8, up)) * mix(0.62, 1, smooth(0.86, 1.3, depth(p, self))) * (1 + k);
      return [c[0] * lit, c[1] * lit, c[2] * lit];
    }
    B.forEach(function (b, bi) {
      var P = [], D = [], id = {}, dt = Math.max(0, o.detail + (b.dt || 0)), S = balls[dt] || (balls[dt] = ico(T, dt));
      S.v.forEach(function (d, i) {
        var k = b.r * (o.grow || 1) * (b.dt && o.detail === 1 && o.fluff ? 1.1 : 1) * (1 + 0.09 * wob(d, 3.1, b.k)) * (o.floor != null && d[1] < -0.2 ? 0.9 : 1), y = d[1] < 0 ? d[1] * (o.under || 0.72) : d[1];   // 底部收平
        P[i] = [b.p[0] + d[0] * k, o.floor != null && d[1] < -0.2 ? o.floor - 0.04 : b.p[1] + y * k * b.q, b.p[2] + d[2] * k]; D[i] = depth(P[i], bi);
      });
      S.t.forEach(function (t) {
        if (o.fluff ? (D[t[0]] + D[t[1]] + D[t[2]]) / 3 < (o.cull || 0.95) : D[t[0]] < 0.97 && D[t[1]] < 0.97 && D[t[2]] < 0.97) return;                                       // 被別顆包住
        if (o.floor != null && t.every(function (i) { return S.v[i][1] < -0.2; })) return;                   // 貼地、朝下的面
        M.t.apply(M, t.map(function (i) {
          if (id[i] != null) return id[i];
          var own = S.v[i], all = norm(sub(P[i], o.center));
          return (id[i] = M.v(P[i], mix3(own, all, 0.45), shade(P[i], own[1], bi, b.tint), o.wind * clamp((P[i][1] - (o.windY || 0)) / o.windH, 0, 1), o.dapple || 1));
        }));
      });
    });
    if (o.fluff) return shingle(M, B, o, depth, shade);
    // 葉片：對折菱形，打破圓球輪廓
    var r = rng(o.seed + 77), made = 0, guard = 0, n = o.leaves || 0;
    while (made < n && guard++ < n * 20) {
      var bi = Math.floor(r() * B.length), b = B[bi], a = r() * 6.283, u = mix(-0.35, 1, r()), q = Math.sqrt(1 - u * u), d = [Math.cos(a) * q, u, Math.sin(a) * q];
      var c = [b.p[0] + d[0] * b.r, b.p[1] + d[1] * b.r * b.q, b.p[2] + d[2] * b.r]; if (depth(c, bi) < 1.02 || (o.floor != null && c[1] < o.floor + 0.05)) continue;
      var side = norm(cross(d, [r() - 0.5, r() - 0.5, r() - 0.5])), out = norm(mix3(cross(side, d), d, 0.35 + r() * 0.3)), L = o.leaf * (0.75 + r() * 0.5), W = L * 0.3;
      var cc = shade(c, d[1], bi, b.tint - 0.06 + r() * 0.3), wi = o.wind * 1.25 * clamp((c[1] - (o.windY || 0)) / o.windH, 0, 1), nn = mix3(d, norm(sub(c, o.center)), 0.45);
      var at = function (l, s, h) { return [c[0] + out[0] * l + side[0] * s + d[0] * h, c[1] + out[1] * l + side[1] * s + d[1] * h, c[2] + out[2] * l + side[2] * s + d[2] * h]; };
      var i0 = M.v(at(-L * 0.4, 0, -0.02), nn, cc, wi), i1 = M.v(at(L * 0.1, W, L * 0.1), mix3(nn, side, 0.25), cc, wi), i2 = M.v(at(L * 0.1, -W, L * 0.1), mix3(nn, side, -0.25), cc, wi), i3 = M.v(at(L * 0.65, 0, 0), nn, cc, wi);
      M.t(i0, i1, i3); M.t(i0, i3, i2); made++;
    }
  }

  /**
   * 蓬鬆葉層：葉片均勻鋪滿看得到的表面（像鱗片一樣疊），張數固定，面數可預期。
   * mode "leaf" 葉尖往外下垂；"petal" 短圓、方向散；"needle" 細長、朝上外放射（松柏）。
   */
  function shingle(M, B, o, depth, shade) {
    var r = rng(o.seed + 31), C = [], n = o.leaves || 0, sum = 0, md = o.fluff; if (o.budget) n = Math.min(n, Math.floor((o.budget - M.i.length / 3) / 2)); if (!(n > 0)) return;   // 骨架用剩的面數才給葉片
    B.forEach(function (b) { sum += b.r * b.r; });
    // 先試鋪一次算出「看得到的比例」，再用剛好的密度重鋪；若鋪太密再跳著取，會跟螺旋角度重合、葉片擠在同一側
    var dens = 1, ks = B.map(function () { return r() * 6.283; });
    for (var pass = 0; pass < 2; pass++) { if (pass) { dens = 1.03 * n / Math.max(1, C.length); C = []; }
    B.forEach(function (b, bi) {
      var m = Math.ceil(n * dens * b.r * b.r / sum) + 1, k0 = ks[bi];
      for (var i = 0; i < m; i++) {
        var u = 1 - (i + 0.5) / m * (o.span || (md === "needle" ? 1.12 : 1.55)), a = i * 2.39996 + k0, q = Math.sqrt(Math.max(0, 1 - u * u)), d = [Math.cos(a) * q, u, Math.sin(a) * q], y = u < 0 ? u * (o.under || 0.72) : u, g = (o.grow || 1) * (1 + 0.09 * wob(d, 3.1, b.k)) * 0.99;
        var c = [b.p[0] + d[0] * b.r * g, b.p[1] + y * b.r * b.q * g, b.p[2] + d[2] * b.r * g]; if (depth(c, bi) < 1) continue; C.push({ c: c, d: d, b: bi });
      }
    }); }
    for (var j = 0; j < n && C.length; j++) {
      var e = C[Math.floor((j + 0.5) / n * C.length)], d2 = e.d, c2 = e.c, b2 = B[e.b], down = norm([d2[0] * d2[1], d2[1] * d2[1] - 1 - 1e-3, d2[2] * d2[1]]), sd = norm(cross(d2, Math.abs(d2[1]) > 0.98 ? [1, 0, 0] : [0, 1, 0])), an = (r() - 0.5) * (md === "leaf" ? 2.2 : 6.283);
      var t = [0, 1, 2].map(function (k) { return down[k] * Math.cos(an) + sd[k] * Math.sin(an); }), out, L = o.leaf * (0.75 + r() * 0.5), W = L * (o.leafW || 0.36), lift = o.lift == null ? 0.42 : o.lift;
      out = md === "needle" ? norm([d2[0] * 0.8 + t[0] * 0.55, d2[1] * 0.5 + 0.55 + t[1] * 0.3, d2[2] * 0.8 + t[2] * 0.55]) : norm([t[0] + d2[0] * lift, t[1] + d2[1] * lift, t[2] + d2[2] * lift]);
      var si = norm(cross(out, d2)), up = norm(cross(si, out)), sh = shade(c2, d2[1], e.b, b2.tint + (md === "needle" ? 0.12 : 0.1) + (r() - 0.35) * 0.34), hi = o.tip ? mix3(sh, o.tip, 0.35 * r()) : sh.map(function (v) { return v * 1.12; });
      var wi = o.wind * 1.2 * clamp((c2[1] - (o.windY || 0)) / o.windH, 0, 1), nn = mix3(d2, norm(sub(c2, o.center)), 0.4);
      var P = function (l, w0, h) { return [0, 1, 2].map(function (k) { return c2[k] + out[k] * l + si[k] * w0 + up[k] * h; }); };
      var A = M.v(P(-L * 0.35, 0, -0.03), nn, sh, wi), Q = M.v(P(L * 0.18, W, 0.02), mix3(nn, si, 0.3), sh, wi), S2 = M.v(P(L * 0.18, -W, 0.02), mix3(nn, si, -0.3), sh, wi), T2 = M.v(P(L * 0.65, 0, L * 0.05), nn, hi, wi);
      M.t(A, Q, T2); M.t(A, T2, S2);
    }
  }

  /** 平滑曲線上 t（0～1）的位置與半徑 */
  function curve(pts, t) { var n = pts.length, f = t * (n - 1), i = Math.min(n - 2, Math.floor(f)), k = f - i, a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(n - 1, i + 2)]; return [0, 1, 2, 3].map(function (q) { return q === 3 ? mix(b[3], c[3], k) : 0.5 * (2 * b[q] + (c[q] - a[q]) * k + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * k * k + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * k * k * k); }); }
  /** 枝幹：順著曲線走的漸細圓管，截面垂直於走向，大彎也不會變扁。pts：[x,y,z,半徑]；回傳每圈頂點位置（貼樹皮紋用） */
  function limb(M, pts, seg, sides, col, o) {
    o = o || {}; var n = pts.length, rings = [], prev = null, u = null, j, s;
    function at(t) { return curve(pts, t); }
    for (j = 0; j <= seg; j++) {
      var f = j / seg, p = at(f), e = at(Math.min(1, f + 0.02)), g = at(Math.max(0, f - 0.02)), dir = norm(sub(e, g)), ring = [], pos = [];
      u = u ? sub(u, dir.map(function (v) { return v * (u[0] * dir[0] + u[1] * dir[1] + u[2] * dir[2]); })) : cross(Math.abs(dir[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], dir); u = norm(u); var w0 = cross(dir, u);
      if (o.flat && j === 0) { u = [1, 0, 0]; w0 = [0, 0, -1]; }
      for (s = 0; s < sides; s++) {
        var a2 = s / sides * 6.283 + (o.twist || 0) * f, fl = 1 + (o.flare && j === 0 ? 0.3 * Math.cos(a2 * 3) : 0), nn = [0, 1, 2].map(function (k) { return u[k] * Math.cos(a2) + w0[k] * Math.sin(a2); }), P = [0, 1, 2].map(function (k) { return p[k] + nn[k] * p[3] * fl; });
        var c0 = mix3(col[0], col[1], clamp(0.25 + f * 0.6 + 0.35 * Math.cos(a2 * 2 + j * 1.3), 0, 1)); if (o.dead && s === o.dead[0] && f > o.dead[1] && f < o.dead[2]) c0 = o.deadCol;
        pos.push(P); ring.push(M.v(P, nn, c0, 0));
      }
      if (prev) for (s = 0; s < sides; s++) { var e2 = (s + 1) % sides; M.t(prev[s], ring[e2], ring[s]); M.t(prev[s], prev[e2], ring[e2]); }
      prev = ring; rings.push(pos);
    }
    return rings;
  }

  /** 沿路徑的漸細圓管（簡單直管） */
  function tube(M, path, sides, col, k) {
    var prev = null;
    path.forEach(function (q, j) {
      var ring = [], f = j / (path.length - 1);
      for (var s = 0; s < sides; s++) { var a = s / sides * 6.283 + k, fl = 1 + (j === 0 ? 0.22 * Math.cos(a * 3 + k) : 0), n = [Math.cos(a), 0.12, Math.sin(a)]; ring.push(M.v([q[0] + n[0] * q[3] * fl, q[1], q[2] + n[2] * q[3] * fl], n, mix3(col[0], col[1], clamp(f * 1.2 + 0.12 * Math.cos(a * 2), 0, 1)), 0)); }
      if (prev) for (s = 0; s < sides; s++) { var e = (s + 1) % sides; M.t(prev[s], ring[s], ring[e]); M.t(prev[s], ring[e], prev[e]); }
      prev = ring;
    });
  }

  /* ───────── 三、生成器：fn(THREE, lod, seed) → BufferGeometry ───────── */
  var G = E.generators = {};

  /** 圓葉灌木：高約 1 m */
  G.shrub_round = function (T, lod, seed) {
    var r = rng(seed), M = new Mesh(), B = [{ p: [0, 0.5, 0], r: 0.52, q: 0.92, k: r() * 9, tint: 0.04 }], a0 = r() * 6.283;
    for (var i = 0; i < 2; i++) { var a = a0 + i * 2.5; B.push({ p: [Math.cos(a) * 0.46, 0.3 + i * 0.04, Math.sin(a) * 0.46], r: 0.36 + r() * 0.06, q: 0.9, k: r() * 9, tint: -0.06 + i * 0.1 }); }
    foliage(M, T, lod === 2 ? B.slice(0, 1) : B, { detail: [1, 0, 0][lod], grow: [1, 1.1, 1.3][lod], floor: 0, col: pal(T, ["#2c6044", "#54944f", "#9cc562"]), center: [0, 0.1, 0], seed: seed, leaves: [13, 4, 0][lod], leaf: [0.26, 0.34, 0][lod], wind: 0.035, windH: 1, dapple: 2.6 });
    return M.build(T);
  };

  /** 花草叢：彎曲草葉＋五瓣花，高約 0.6 m */
  G.flower_tuft = function (T, lod, seed) {
    var r = rng(seed), M = new Mesh(), gr = pal(T, ["#2c6040", "#5e9f4e", "#a6cc68"]), pet = pal(T, ["#ee6f9b", "#fff3ea", "#9a7be6"]), core = pal(T, ["#f2b632"])[0];
    var nb = [22, 10, 5][lod], nf = [7, 5, 3][lod], fat = [1, 1.5, 2.3][lod], i;
    for (i = 0; i < nb; i++) {                                       // 草葉：3 面（遠階 1 面），根暗尖亮
      var a = i * 2.4 + r() * 0.6, d = 0.05 + Math.sqrt(r()) * 0.26, h = 0.26 + r() * 0.24, ln = 0.1 + r() * 0.16, W = (0.017 + r() * 0.01) * fat;
      var x = Math.cos(a) * d, z = Math.sin(a) * d, ox = Math.cos(a), oz = Math.sin(a), n = [ox * 0.35, 1, oz * 0.35];
      var b0 = M.v([x - oz * W, 0, z + ox * W], n, gr[0], 0), b1 = M.v([x + oz * W, 0, z - ox * W], n, gr[0], 0), tip = M.v([x + ox * ln, h, z + oz * ln], n, gr[2], 0.07);
      if (lod) { M.t(b0, b1, tip); continue; }
      var m0 = M.v([x + ox * ln * 0.3 - oz * W * 0.8, h * 0.6, z + oz * ln * 0.3 + ox * W * 0.8], n, gr[1], 0.03), m1 = M.v([x + ox * ln * 0.3 + oz * W * 0.8, h * 0.6, z + oz * ln * 0.3 - ox * W * 0.8], n, gr[1], 0.03);
      M.t(b0, b1, m1); M.t(b0, m1, m0); M.t(m0, m1, tip);
    }
    for (i = 0; i < nf; i++) {
      var fa = i * 2.4 + 1 + r() * 0.5, fd = 0.06 + r() * 0.2, fh = 0.4 + r() * 0.2, fx = Math.cos(fa) * fd * 1.5, fz = Math.sin(fa) * fd * 1.5, R = (0.078 + r() * 0.022) * [1, 1.15, 1.5][lod], col = pet[i % 3], u = [fx * 0.9, 1, fz * 0.9];
      var s0 = M.v([fx * 0.5 - 0.007, 0, fz * 0.5], u, gr[0], 0), s1 = M.v([fx * 0.5 + 0.007, 0, fz * 0.5], u, gr[0], 0), s2 = M.v([fx, fh, fz], u, gr[1], 0.08); if (lod < 2) M.t(s0, s1, s2);
      var np = [5, 4, 4][lod], c0 = M.v([fx, fh + 0.004, fz], u, lod < 2 ? core : mix3(core, col, 0.6), 0.08), tl = [fx * 1.1, fz * 1.1], ring = [];
      for (var k = 0; k < np * 2; k++) {                                // 瓣尖與瓣縫交錯：每瓣 2 面，中央帶花心色
        var pa = k / (np * 2) * 6.283 + fa, pr = k % 2 ? R * 0.52 : R, px = Math.cos(pa) * pr, pz = Math.sin(pa) * pr;
        ring.push(M.v([fx + px, fh + (k % 2 ? 0.006 : 0.016) - (px * tl[0] + pz * tl[1]), fz + pz], u, k % 2 ? mix3(col, core, 0.18) : col, 0.08));
      }
      if (lod === 0) for (k = 0; k < np * 2; k++) M.t(c0, ring[(k + 1) % (np * 2)], ring[k]);
      else { M.t(ring[0], ring[4], ring[2]); M.t(ring[0], ring[6], ring[4]); }
    }
    return M.build(T);
  };

  /** 圓潤岩石：平切面做出塊面，法線半平滑；頂部苔、底部暗 */
  G.rock_soft = function (T, lod, seed) {
    var r = rng(seed), M = new Mesh(), c = pal(T, ["#6d6a72", "#a19c9d", "#d2cabd", "#86a862"]);
    function stone(cx, cz, R, sq, det) {
      var S = ico(T, det), cuts = [], k = r() * 9, i, P;
      for (i = 0; i < 9; i++) { var a = i * 2.4 + r(), u = -0.25 + i / 9 * 1.15; cuts.push({ n: norm([Math.cos(a), u, Math.sin(a)]), d: 0.7 + r() * 0.2 }); }
      P = S.v.map(function (d) {
        var p = d.map(function (v) { return v * (1 + 0.1 * wob(d, 2.2, k)); });
        cuts.forEach(function (q) { var o = p[0] * q.n[0] + p[1] * q.n[1] + p[2] * q.n[2] - q.d; if (o > 0) p = [p[0] - q.n[0] * o * 0.9, p[1] - q.n[1] * o * 0.9, p[2] - q.n[2] * o * 0.9]; });
        return [cx + p[0] * R * sq[0], Math.max(-0.08, p[1] * R * sq[1] + R * 0.32), cz + p[2] * R * sq[2]];
      });
      var N = P.map(function () { return [0, 0, 0]; }), keep = S.t.filter(function (t) { return !t.every(function (i) { return P[i][1] <= -0.079; }); });
      keep.forEach(function (t) { var n = cross(sub(P[t[1]], P[t[0]]), sub(P[t[2]], P[t[0]])); t.forEach(function (i) { N[i][0] += n[0]; N[i][1] += n[1]; N[i][2] += n[2]; }); });
      var top = R * sq[1] * 0.9 + R * 0.32;
      var id = P.map(function (p, i) {
        var n = norm(N[i]), h = clamp(p[1] / top, 0, 1), col = h < 0.45 ? mix3(c[0], c[1], h / 0.45) : mix3(c[1], c[2], (h - 0.45) / 0.55);
        var g = 1 + 0.07 * wob([p[0] / R, p[1] / R, p[2] / R], 5, k), moss = smooth(0.62, 0.9, n[1] + 0.16 * wob([p[0] / R, p[1] / R, p[2] / R], 3.4, k + 2)) * smooth(0.35, 0.65, h) * 0.85;
        return M.v(p, n, mix3(col.map(function (v) { return v * g; }), c[3], moss), 0);
      });
      keep.forEach(function (t) { M.t(id[t[0]], id[t[1]], id[t[2]]); });
    }
    stone(0, 0, 0.85, [1.15, 0.85, 0.95], [3, 1, 0][lod]);
    if (lod < 2) stone(0.98, 0.42, 0.36, [1, 0.85, 1.1], [1, 0][lod]);
    return M.build(T);
  };

  /* ───────── 四、材質：全部生成素材共用一個（只多一組著色器） ───────── */
  var AMB = { value: 1 };                                             // 環境光倍率：場景其他材質還有環境貼圖的光，這裡用倍率補上（createField 的 ambient）
  /* 圓滑果實：每顆只用 2 面，頂點著色器讓它永遠面向鏡頭，輪廓由貼圖決定，不會有稜角。
     aBall＝(果心 xyz, ±2 左右；橫躺的瓜用 ±(3＋長軸方位角)；一般頂點是 0，沒有這組資料的模型顯示卡會補 1，兩者都略過)；上下看時依橢圓球的投影改變高度。畫影子時往後退，免得果實被自己的影子蓋住。 */
  var BALL = "attribute vec4 aBall;\nvoid ecoBall(inout vec3 P, inout vec3 N, float push) {\n#ifdef USE_INSTANCING\n if (abs(aBall.w) < 1.5) return; float side = sign(aBall.w); float g = abs(aBall.w) - 3.0; vec3 A = g < -0.01 ? vec3(0.0, 1.0, 0.0) : vec3(cos(g), 0.0, sin(g)); vec3 o = P - aBall.xyz; float e = dot(o, A), a = length(o - A * e), b = abs(e); mat4 MV = modelViewMatrix * instanceMatrix; vec3 c = (MV * vec4(aBall.xyz, 1.0)).xyz;\n vec3 D = normalize((projectionMatrix[3][3] > 0.5 ? vec3(0.0, 0.0, 1.0) : normalize(-c)) * mat3(MV)), X = normalize(cross(A, D) + vec3(1e-5, 0.0, 0.0)), Y = cross(D, X); float t = dot(D, A), h = sqrt(b * b * (1.0 - t * t) + a * a * t * t), v = sign(e);\n P = aBall.xyz + X * a * side + Y * h * v + D * a * push; N = normalize(D * 0.8 + X * side * 0.35 + Y * v * 0.35 + vec3(0.0, 0.3, 0.0));\n#endif\n}\n";
  function patchDepth(s) { s.vertexShader = BALL + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vec3 bN = vec3(0.0); ecoBall(transformed, bN, -0.95);"); }
  function patch(U) {
    return function (s) {
      s.uniforms.uEcoT = U; s.uniforms.uEcoA = AMB;
      s.vertexShader = BALL + "attribute vec2 aWind; uniform float uEcoT; uniform float uEcoA;\n#ifdef ECO_VC\nvarying float vTint; varying vec4 vLeaf;\n#endif\n" + s.vertexShader
        .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\n vec3 bP = position; ecoBall(bP, objectNormal, 0.5);")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\n transformed = bP;\n#ifdef USE_INSTANCING\n vec3 iP = instanceMatrix[3].xyz;\n float ph = dot(iP.xz, vec2(0.37, 0.53)) + position.x * 0.8 + position.z * 0.6;\n transformed.xz += aWind.x * vec2(sin(uEcoT * 1.6 + ph), cos(uEcoT * 1.25 + ph * 1.3) * 0.7);\n#ifdef ECO_VC\n vLeaf = vec4(position, aWind.y); vTint = fract(sin(dot(floor(iP.xz * 10.0), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;\n#endif\n#endif")
        .replace("#include <lights_lambert_vertex>", "#include <lights_lambert_vertex>\n vIndirectFront *= uEcoA;\n#ifdef DOUBLE_SIDED\n vLightBack = vLightFront; vIndirectBack = vIndirectFront;\n#endif");   // 葉片背面跟正面一樣亮，不會出現黑片
      s.fragmentShader = "#ifdef ECO_VC\nvarying float vTint; varying vec4 vLeaf;\n#endif\n" + s.fragmentShader
        .replace("#include <map_fragment>", "#ifdef ECO_IMP\n vec4 tx = texture2D(map, vUv); tx.rgb /= max(tx.a, 0.01); diffuseColor *= mapTexelToLinear(tx);\n#else\n#include <map_fragment>\n#endif")   // 替身邊緣還原底色，不出現黑邊
        .replace("#include <color_fragment>", "#include <color_fragment>\n#ifdef ECO_VC\n diffuseColor.rgb *= 1.0 + vTint * vec3(0.2, 0.12, 0.16);\n if (abs(vLeaf.w) > 0.01) { float st = vLeaf.w < 0.0 ? 0.45 : 1.0; vec3 q = vLeaf.xyz * 8.5 * abs(vLeaf.w); q += 1.3 * sin(q.yzx * 0.63 + 1.7); float k = sin(q.x) * sin(q.y + 0.8) + sin(q.y * 1.7) * sin(q.z * 1.6) * 0.8; diffuseColor.rgb *= 1.0 + st * (smoothstep(0.1, 0.55, k) * vec3(0.26, 0.2, 0.06) - smoothstep(0.1, 0.6, -k) * 0.2); }\n#endif");   // 每株微幅色差；葉團再加柔和筆觸般的明暗斑（用算的，不佔貼圖）
    };
  }

  /* ───────── 五、素材載入與快取（參照計數，最後一個使用者離開才釋放） ───────── */
  var CACHE = {}, SHARED = null;
  function triOf(g) { return (g.index ? g.index.count : g.attributes.position.count) / 3; }
  function freeMat(m) { if (!m) return; if (m.map) m.map.dispose(); m.dispose(); }
  function freeLevel(L) { if (L.geo) L.geo.dispose(); if (L.ownMat) freeMat(L.mat); if (L.rt) L.rt.dispose(); }
  function acquireShared(T) {
    if (!SHARED) { var U = { value: 0 }, m = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }); m.defines = { ECO_VC: 1 }; m.name = "eco-shared"; m.onBeforeCompile = patch(U); SHARED = { mat: m, U: U, n: 0 }; }
    SHARED.n++; return SHARED;
  }
  function releaseShared() { if (SHARED && --SHARED.n <= 0) { SHARED.mat.dispose(); var k, X = SHARED.tex || {}; for (k in X) { if (X[k].mat.customDepth) X[k].mat.customDepth.dispose(); (X[k].extra || []).forEach(function (t) { t.dispose(); }); freeMat(X[k].mat); } SHARED = null; } }
  /** 葉片圖集材質：登記資料有 tex（圖集網址）的素材用這個；同一張圖集共用一個材質，透明處用裁切 */
  function texMat(T, sh, url) {
    var X = sh.tex || (sh.tex = {}); if (X[url]) return X[url].p;
    var x = X[url] = {}, mp = null, m = x.mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, alphaTest: 0.45 }); m.defines = { ECO_VC: 1 }; m.name = "eco-leaves"; m.onBeforeCompile = patch(sh.U); m.customDepth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, alphaTest: 0.45 }); m.customDepth.onBeforeCompile = patchDepth;
    return (x.p = new Promise(function (ok, no) { mp = new T.TextureLoader().load(E.texBase + url, function () { ok(m); }, null, function () { delete X[url]; no(new Error("載入失敗 " + url)); }); mp.encoding = T.sRGBEncoding; mp.anisotropy = 4; m.map = m.customDepth.map = mp; }));
  }
  E.texBase = "";

  /** GLB → 單一幾何＋單一貼圖；原點移到底部中心；多材質直接退件（多材質＝多次繪製） */
  function loadGlb(T, url, U) {
    return new Promise(function (ok, no) {
      if (!T.GLTFLoader) return no(new Error("沒有 GLTFLoader"));
      new T.GLTFLoader().load(url, function (gl) {
        var parts = [], mats = [], err = null; gl.scene.updateMatrixWorld(true);
        gl.scene.traverse(function (o) { if (!o.isMesh) return; if (o.isSkinnedMesh || Array.isArray(o.material)) err = "不支援骨架或多材質網格"; if (mats.indexOf(o.material) < 0) mats.push(o.material); parts.push(o); });
        if (!parts.length) err = "沒有網格"; else if (mats.length > 1) err = "有 " + mats.length + " 個材質，請先合併成 1 個";
        var geo = null, mat = null;
        if (!err) {
          var P = [], N = [], V = [], I = [], v = new T.Vector3(), nm = new T.Matrix3();
          parts.forEach(function (o) {
            var g = o.geometry, a = g.attributes, base = P.length / 3, i; nm.getNormalMatrix(o.matrixWorld); if (!a.normal) g.computeVertexNormals();
            for (i = 0; i < a.position.count; i++) { v.fromBufferAttribute(a.position, i).applyMatrix4(o.matrixWorld); P.push(v.x, v.y, v.z); v.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); V.push(a.uv ? a.uv.getX(i) : 0, a.uv ? a.uv.getY(i) : 0); }
            if (g.index) for (i = 0; i < g.index.count; i++) I.push(base + g.index.getX(i)); else for (i = 0; i < a.position.count; i++) I.push(base + i);
          });
          geo = new T.BufferGeometry(); geo.setAttribute("position", new T.Float32BufferAttribute(P, 3)); geo.setAttribute("normal", new T.Float32BufferAttribute(N, 3)); geo.setAttribute("uv", new T.Float32BufferAttribute(V, 2)); geo.setIndex(I);
          geo.computeBoundingBox(); var b = geo.boundingBox; geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
          geo.setAttribute("aWind", new T.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); geo.computeBoundingBox(); geo.computeBoundingSphere();
          var m = mats[0]; mat = new T.MeshLambertMaterial({ map: m.map || null, color: m.color, side: T.DoubleSide, alphaTest: m.transparent || m.alphaTest ? 0.5 : 0 }); mat.onBeforeCompile = patch(U);
        }
        parts.forEach(function (o) { o.geometry.dispose(); });
        mats.forEach(function (m) { ["normalMap", "roughnessMap", "metalnessMap", "aoMap", "emissiveMap"].forEach(function (k) { if (m[k]) m[k].dispose(); }); if (err && m.map) m.map.dispose(); m.dispose(); });
        err ? no(new Error(url + "：" + err)) : ok({ geo: geo, mat: mat, ownMat: true });
      }, null, function () { no(new Error("載入失敗 " + url)); });
    });
  }

  /** 遠景替身：把一階模型的正面、側面拍進一張貼圖，做成十字面片（4 面） */
  function bakeImpostor(T, renderer, src, U, px) {
    var b = src.geo.boundingBox, W = Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z) * 1.03, H = b.max.y * 1.02, w0 = px || 128, h0 = w0 * 2, k;
    var rt = new T.WebGLRenderTarget(w0 * 2, h0, { minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true }); rt.texture.encoding = T.sRGBEncoding;
    var bm = new T.MeshBasicMaterial({ map: src.mat.map || null, color: src.mat.color, vertexColors: !!src.mat.vertexColors, side: T.DoubleSide, alphaTest: src.mat.alphaTest }); bm.toneMapped = false; bm.fog = false;
    var sc = new T.Scene(), me = new T.Mesh(src.geo, bm), cam = new T.OrthographicCamera(-W, W, H, 0, 0.01, W * 4 + 1); sc.add(me);
    var old = { rt: renderer.getRenderTarget(), c: renderer.getClearColor(new T.Color()).clone(), a: renderer.getClearAlpha(), ac: renderer.autoClear, sh: renderer.shadowMap.autoUpdate, nu: renderer.shadowMap.needsUpdate };
    renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false;
    renderer.autoClear = false; renderer.setClearColor(0x000000, 0); rt.scissorTest = true;
    for (k = 0; k < 2; k++) { rt.viewport.set(k * w0, 0, w0, h0); rt.scissor.set(k * w0, 0, w0, h0); renderer.setRenderTarget(rt); renderer.clear(); cam.position.set(k ? W * 2 : 0, 0, k ? 0 : W * 2); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(true); renderer.render(sc, cam); }
    renderer.setRenderTarget(old.rt); renderer.setClearColor(old.c, old.a); renderer.autoClear = old.ac; renderer.shadowMap.autoUpdate = old.sh; renderer.shadowMap.needsUpdate = old.nu; bm.map = null; bm.dispose();
    var g = new T.BufferGeometry(), n = [], i; for (i = 0; i < 8; i++) n.push(0, 1, 0);
    g.setAttribute("position", new T.Float32BufferAttribute([-W, 0, 0, W, 0, 0, W, H, 0, -W, H, 0, 0, 0, W, 0, 0, -W, 0, H, -W, 0, H, W], 3)); g.setAttribute("normal", new T.Float32BufferAttribute(n, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute([0, 0, .5, 0, .5, 1, 0, 1, .5, 0, 1, 0, 1, 1, .5, 1], 2)); g.setAttribute("aWind", new T.Float32BufferAttribute(new Float32Array(16), 2)); g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]); g.computeBoundingBox(); g.computeBoundingSphere();
    var mat = new T.MeshLambertMaterial({ map: rt.texture, side: T.DoubleSide, alphaTest: 0.45 }); mat.defines = { ECO_IMP: 1 }; mat.onBeforeCompile = patch(U);
    return { geo: g, mat: mat, ownMat: true, rt: rt };
  }

  /** 取得素材（同一素材只建一次）；實際面數超過上限會退件並釋放 */
  function acquire(T, renderer, id) {
    var d = E.defs[id]; if (!d) return Promise.reject(new Error("沒有登記素材 " + id));
    var key = id + "@" + d.version, R = CACHE[key];
    if (!R) {
      var sh = acquireShared(T); R = CACHE[key] = { key: key, def: d, n: 0, levels: [], ready: null, dead: false };
      var chain = Promise.resolve();
      d.lodLevels.forEach(function (L, i) {
        chain = chain.then(function () {
          if (R.dead) return; var s = L.source;
          if (s.generator && d.rock) return E.rockMat(T, sh).then(function (m) { return { geo: G[s.generator](T, s.lod == null ? i : s.lod, d.seed || 1), mat: m, ownMat: false }; });   // 石頭 30 種：world-eco-rocks.js
          if (s.generator && d.conifer) return E.coniferMat(T, sh).then(function (m) { return { geo: G[s.generator](T, s.lod == null ? i : s.lod, d.seed || 1), mat: m, ownMat: false }; });   // 松柏：world-eco-conifer.js
          if (s.generator && d.tex) return texMat(T, sh, d.tex).then(function (m) { return { geo: G[s.generator](T, s.lod == null ? i : s.lod, d.seed || 1), mat: m, ownMat: false }; });
          if (s.generator) return { geo: G[s.generator](T, s.lod == null ? i : s.lod, d.seed || 1), mat: sh.mat, ownMat: false };
          if (s.glb) return loadGlb(T, s.glb, sh.U);
          return bakeImpostor(T, renderer, R.levels[s.impostorOf], sh.U, s.size);
        }).then(function (o) {
          if (!o) return; R.levels.push(o); if (R.dead) return;
          o.tris = triOf(o.geo); o.def = L; var lim = E.TRI_LIMIT[d.category];
          if (o.tris > lim) throw new Error(id + " LOD" + i + " 實際 " + o.tris + " 面，超過上限 " + lim);
          if (o.tris !== L.triangleCount) throw new Error(id + " LOD" + i + " 登記 " + L.triangleCount + " 面，實際 " + o.tris + " 面，請更正登記");
        });
      });
      R.free = function () { if (R.freed) return; R.freed = true; R.levels.forEach(freeLevel); R.levels = []; if (CACHE[key] === R) delete CACHE[key]; releaseShared(); };
      R.ready = chain.then(function () { if (R.dead) { R.free(); throw new Error("已取消"); } R.ok = true; return R; }, function (e) { R.dead = true; R.free(); throw e; });
    }
    R.n++; return R.ready;
  }
  function release(id, ver) { var R = CACHE[id + "@" + ver]; if (!R || --R.n > 0) return; R.dead = true; if (R.ok) R.free(); else delete CACHE[R.key]; }

  /* ───────── 六、渲染場：每素材每階一個 InstancedMesh，每株可單獨編輯 ───────── */
  E.createField = function (o) {
    var T = o.THREE, scene = o.scene, items = [], missing = [], types = {}, dirty = true, disposed = false, seq = 1;
    var q = LOD_SCALE[o.quality] || LOD_SCALE.mid, maxItems = o.maxItems || 300, shadowR = o.shadowRadius || 40;
    var fr = new T.Frustum(), pm = new T.Matrix4(), sp = new T.Sphere(), lastP = new T.Vector3(1e9, 0, 0), lastQ = new T.Quaternion(), lastF = 0, m4 = new T.Matrix4(), qt = new T.Quaternion(), UP = new T.Vector3(0, 1, 0), v1 = new T.Vector3(), v2 = new T.Vector3(), ray = new T.Ray();
    if (o.ambient) AMB.value = o.ambient;
    var root = new T.Group(); root.name = "EcoField"; scene.add(root);
    var F = { items: items, missing: missing, root: root };

    function mesh(L, cap, id, i) {
      var im = new T.InstancedMesh(L.geo, L.mat, cap); im.instanceMatrix.setUsage(T.DynamicDrawUsage); im.count = 0; im.visible = false;
      im.frustumCulled = false; im.matrixAutoUpdate = false; im.receiveShadow = true; im.castShadow = !!L.def.castShadow; im.name = "eco:" + id + ":LOD" + i; im.userData.noChunk = true; if (L.mat.customDepth) im.customDepthMaterial = L.mat.customDepth; root.add(im); return im;
    }
    function type(id) {
      var t = types[id]; if (t) { t.n++; return t.p; }
      t = types[id] = { n: 1, id: id, ver: (E.defs[id] || {}).version, L: null };
      t.p = acquire(T, o.renderer, id).then(function (R) {
        if (disposed || types[id] !== t) throw new Error("已取消");
        t.def = R.def; t.box = R.levels[0].geo.boundingBox; t.ctr = R.levels[0].geo.boundingSphere.center; t.rad = R.levels[0].geo.boundingSphere.radius + 0.15;
        t.L = R.levels.map(function (L, i) { return { src: L, im: mesh(L, 16, id, i), k: 0 }; }); return t;
      });
      t.p.catch(function () { if (types[id] === t) delete types[id]; });
      return t.p;
    }
    function untype(id) {
      var t = types[id]; if (!t || --t.n > 0) return; delete types[id];
      if (t.L) t.L.forEach(function (x) { root.remove(x.im); x.im.dispose(); }); release(id, t.ver);
    }
    function clearPhys(it) { it.phys.forEach(function (c) { var i = o.phys.circles.indexOf(c); if (i >= 0) o.phys.circles.splice(i, 1); }); it.phys = []; }
    function sync(it) {                                                  // 由存檔資料重算矩陣、包圍球、碰撞圓
      var d = it.d; qt.setFromAxisAngle(UP, d.r * DEG); m4.compose(v1.set(d.x, d.y, d.z), qt, v2.set(d.s, d.s, d.s)); m4.toArray(it.m, 0);
      it.c = v1.copy(it.t.ctr).applyMatrix4(m4).toArray(); it.rad = it.t.rad * d.s;
      if (o.phys && o.phys.circles) { clearPhys(it); var cs = Math.cos(d.r * DEG), sn = Math.sin(d.r * DEG);
        (it.t.def.colliders || []).forEach(function (k) { var c = { x: d.x + (k.x * cs + k.z * sn) * d.s, z: d.z + (-k.x * sn + k.z * cs) * d.s, r: k.r * d.s, base: d.y - 0.5, top: d.y + k.h * d.s, gm: true }; o.phys.circles.push(c); it.phys.push(c); }); }
      dirty = true;
    }

    /** 放一個。素材不存在或載入失敗時，原始資料留在 missing，serialize 會原樣寫回，不會因為存檔而遺失 */
    F.add = function (raw) {
      if (disposed) return Promise.reject(new Error("渲染場已釋放"));
      if (items.length + missing.length >= maxItems) return Promise.reject(new Error("已達上限 " + maxItems + " 個物件"));
      var def = E.defs[raw.a], d = Object.assign({ x: 0, y: 0, z: 0, r: 0, s: 1 }, raw), hold = { raw: raw }; missing.push(hold);
      if (!def) return Promise.reject(new Error("沒有登記素材 " + raw.a));
      if (def.renderMode !== "instanced") return Promise.reject(new Error(raw.a + " 是 " + def.renderMode + "，要由地圖模組合併，不能放進渲染場"));
      if (raw.v != null && raw.v > def.version) return Promise.reject(new Error(raw.a + " 存檔版本 " + raw.v + " 比目前的 " + def.version + " 新"));
      if (raw.v != null && raw.v < def.version && def.upgrade) d = def.upgrade(d, raw.v) || d;      // 舊版資料升級（例：新版模型高度不同，修正 s）
      d.v = def.version; d.s = clamp(+d.s || 1, 0.05, 3);
      return type(d.a).then(function (t) {
        var i = missing.indexOf(hold); if (i < 0) { untype(d.a); throw new Error("已取消"); }
        missing.splice(i, 1); var it = { id: seq++, d: d, t: t, m: new Float32Array(16), lod: -1, phys: [] }; items.push(it); sync(it); return it;
      });
    };
    var pre = {};
    /** 先把素材備妥（之後 F.put 可以立刻放）；備妥後一直保留到渲染場釋放 */
    F.preload = function (id) { return pre[id] || (pre[id] = type(id).catch(function (e) { delete pre[id]; throw e; })); };
    /** 立刻放一個（要先 preload 完成） */
    F.put = function (raw) {
      var t = types[raw.a]; if (!t || !t.L) throw new Error("素材還沒備妥 " + raw.a);
      if (items.length >= maxItems) throw new Error("已達上限 " + maxItems + " 個物件");
      t.n++; var d = Object.assign({ x: 0, y: 0, z: 0, r: 0, s: 1 }, raw); d.v = t.def.version; d.s = clamp(+d.s || 1, 0.05, 3);
      var it = { id: seq++, d: d, t: t, m: new Float32Array(16), lod: -1, phys: [] }; items.push(it); sync(it); return it;
    };
    /** 某一階的幾何（佈置模式的預覽、點選用；共用，不要釋放） */
    F.geometryOf = function (id, lod) { var t = types[id]; return t && t.L ? t.L[Math.min(lod || 0, t.L.length - 1)].src : null; };
    F.update = function (it, p) { if (items.indexOf(it) < 0) return false; ["x", "y", "z", "r", "s", "ls"].forEach(function (k) { if (p[k] != null) it.d[k] = p[k]; }); it.d.s = clamp(it.d.s, 0.05, 3); sync(it); return true; };
    F.remove = function (it) { var i = items.indexOf(it); if (i < 0) return false; items.splice(i, 1); if (o.phys) clearPhys(it); untype(it.d.a); dirty = true; return true; };
    F.hide = function (it, v) { it.hide = v; dirty = true; };
    F.clear = function () { items.slice().forEach(F.remove); missing.length = 0; };

    /** 射線點選：轉到物件座標，跟包圍盒相交，取最近（不逐面檢查，三百個也很快） */
    F.pick = function (r) {
      var best = null, bd = Infinity; items.forEach(function (it) { m4.fromArray(it.m).invert(); ray.copy(r).applyMatrix4(m4); if (!ray.intersectBox(it.t.box, v1)) return; m4.fromArray(it.m); var d = v1.applyMatrix4(m4).distanceTo(r.origin); if (d < bd) { bd = d; best = it; } }); return best;
    };

    /** 每幀呼叫。鏡頭沒動、資料沒改就只更新風的時間 */
    F.tick = function (cam, time) {
      if (disposed) return; if (SHARED) SHARED.U.value = time || 0;
      cam.updateMatrixWorld(); var cp = v2.setFromMatrixPosition(cam.matrixWorld); cam.getWorldQuaternion(qt); pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      var pe = cam.projectionMatrix.elements, f = pe[0] * 31 + pe[5];
      if (!dirty && f === lastF && cp.distanceToSquared(lastP) < 0.04 && Math.abs(qt.dot(lastQ)) > 0.99999) return;
      dirty = false; lastP.copy(cp); lastQ.copy(qt); lastF = f; fr.setFromProjectionMatrix(pm);
      var id, t, i; for (id in types) { t = types[id]; if (t.L) for (i = 0; i < t.L.length; i++) t.L[i].k = 0; }
      items.forEach(function (it) {
        if (it.hide) return;                                                // 正被「巨岩搬運」搬走：由 world-boulders.js 的單獨網格顯示
        var L = it.t.L, D = Math.hypot(it.c[0] - cp.x, it.c[1] - cp.y, it.c[2] - cp.z), d = Math.max(0, D - it.rad) / (q * (it.d.ls || it.d.s)), n = 0;     // 物件越大，換模距離越遠
        while (n < L.length && d > L[n].src.def.maxDistance * (it.lod >= 0 && it.lod <= n ? 1.08 : 1)) n++;                                     // 8% 緩衝，邊界上不會來回閃
        it.lod = n; if (n >= L.length) return;
        var cast = L[n].src.def.castShadow && D < shadowR; sp.center.set(it.c[0], it.c[1], it.c[2]); sp.radius = it.rad + 0.3 + D * 0.01 + (cast ? it.rad * 2 : 0);   // 會投影的，畫面外多留一圈，影子才不會突然消失
        if (!fr.intersectsSphere(sp)) return;
        var x = L[n], cap = x.im.instanceMatrix.count;
        if (x.k >= cap) { var old = x.im, a = old.instanceMatrix.array; x.im = mesh(x.src, cap * 2, it.d.a, n); x.im.instanceMatrix.array.set(a); root.remove(old); old.dispose(); }
        x.im.instanceMatrix.array.set(it.m, x.k++ * 16);
      });
      for (id in types) { t = types[id]; if (t.L) for (i = 0; i < t.L.length; i++) { var x = t.L[i], im = x.im; im.count = x.k; im.visible = x.k > 0; if (x.k) { im.instanceMatrix.updateRange.count = x.k * 16; im.instanceMatrix.needsUpdate = true; } } }
    };

    F.serialize = function () {
      function rd(v) { return +v.toFixed(2); }
      return items.map(function (it) { var d = it.d, z = { a: d.a, v: d.v, x: rd(d.x), y: rd(d.y), z: rd(d.z), r: Math.round(d.r), s: rd(d.s) }; if (d.sd != null) z.sd = d.sd; return z; }).concat(missing.map(function (h) { return h.raw; }));
    };
    F.load = function (list) { return Promise.all((list || []).map(function (d) { return F.add(d).then(function (it) { return { ok: true, item: it }; }, function (e) { return { ok: false, a: d.a, reason: e.message }; }); })); };
    F.report = function () {
      var out = { items: items.length, missing: missing.length, drawCalls: 0, tris: 0, trisIfAllLod0: 0, byAsset: {} };
      items.forEach(function (it) { out.trisIfAllLod0 += it.t.L[0].src.tris; });
      Object.keys(types).forEach(function (id) { var t = types[id]; if (!t.L) return; out.byAsset[id] = t.L.map(function (x) { if (x.k) { out.drawCalls++; out.tris += x.k * x.src.tris; } return x.k; }); }); return out;
    };
    F.dispose = function () { if (disposed) return; F.clear(); disposed = true; Object.keys(types).forEach(function (id) { types[id].n = 1; untype(id); }); scene.remove(root); };
    return F;
  };
  E.debug = function () { return { cached: Object.keys(CACHE), shared: SHARED ? SHARED.n : 0 }; };

  /* ───────── 七、第一批素材 ───────── */
  /** 登記程式生成素材的捷徑（world-eco-plants.js 等擴充檔共用） */
  function def(id, name, icon, cat, gen, seed, tris, dist, shadow, col) {
    E.define({ id: id, version: 1, name: name, icon: icon, cat: cat === "rock" ? "石頭" : "花卉植栽", category: cat, triangleCount: tris[0], renderMode: "instanced", pivot: { type: "ground-center", up: "+Y", forward: "+Z", unit: "m" }, seed: seed,
      lodLevels: tris.map(function (t, i) { return { level: i, triangleCount: t, maxDistance: dist[i], castShadow: i < shadow, source: { generator: gen, lod: i } }; }), colliders: col || [], license: "自製（程式生成）" });
  }
  /** 給擴充素材檔用的幾何工具 */
  E.kit = { Mesh: Mesh, pal: pal, rng: rng, mix: mix, mix3: mix3, clamp: clamp, norm: norm, ico: ico, foliage: foliage, tube: tube, limb: limb, curve: curve, def: def };
  def("eco_shrub_round", "圓葉灌木", "🌿", "shrub", "shrub_round", 5, [179, 60, 18], [16, 38, 160], 1);
  def("eco_flower_tuft", "花草叢", "🌼", "flower", "flower_tuft", 3, [143, 25, 11], [12, 26, 90], 0);
  // 舊的「圓潤岩石」：已下架（素材列不顯示），只給以前放好的佈置用；近景改用 89 面版（石頭一律 ≤100 面，2027-01-02）
  E.define({ id: "eco_rock_soft", version: 1, name: "圓潤岩石", icon: "🪨", cat: "石頭", category: "rock", hide: true, triangleCount: 89, renderMode: "instanced", pivot: { type: "ground-center", up: "+Y", forward: "+Z", unit: "m" }, seed: 11,
    lodLevels: [{ level: 0, triangleCount: 89, maxDistance: 50, castShadow: true, source: { generator: "rock_soft", lod: 1 } }, { level: 1, triangleCount: 18, maxDistance: 300, castShadow: false, source: { generator: "rock_soft", lod: 2 } }], colliders: [{ x: 0, z: 0, r: 0.85, h: 0.95 }, { x: 0.98, z: 0.42, r: 0.36, h: 0.45 }], license: "自製（程式生成）" });
})(window);
