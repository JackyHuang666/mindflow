/*!
 * ChairModels — 造型椅的 3D 模型（程式建模，不用下載檔案）：蘑菇、荷葉、貝殼、月亮
 *   MFChar.ChairModels.build(THREE, id) → Group；尺寸和 character/chairs.js 的 seat／back 對應（單位公尺、原點在地面中央、+Z 是坐著面對的方向）
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, PI = Math.PI;
  function es(x) { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }
  function kit(T) {
    var G = new T.Group(), K = { G: G };
    K.col = function (h) { return new T.Color(h).convertSRGBToLinear(); };
    K.mat = function (h, r, o) { var m = new T.MeshStandardMaterial({ color: h == null ? 0xffffff : K.col(h), roughness: r == null ? 0.7 : r }); for (var k in o) m[k] = o[k]; return m; };
    K.add = function (g, m, x, y, z, rx, ry, rz, p) { var o = new T.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); o.rotation.set(rx || 0, ry || 0, rz || 0); o.castShadow = o.receiveShadow = true; (p || G).add(o); return o; };
    K.lathe = function (P, n) { return new T.LatheGeometry(P.map(function (p) { return new T.Vector2(p[0], p[1]); }), n || 40); };
    /** 參數曲面：f(u, v) → [x, y, z, 顏色]；cu＝u 方向頭尾相接 */
    K.surf = function (nu, nv, f, m) { var p = [], c = [], x = [], i, j; for (j = 0; j <= nv; j++) for (i = 0; i <= nu; i++) { var q = f(i / nu, j / nv); p.push(q[0], q[1], q[2]); c.push(q[3].r, q[3].g, q[3].b); if (i < nu && j < nv) { var k = j * (nu + 1) + i; x.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1); } } var g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); g.setAttribute("color", new T.Float32BufferAttribute(c, 3)); g.setIndex(x); g.computeVertexNormals(); return K.add(g, m || K.mat(null, 0.6, { vertexColors: true, side: T.DoubleSide })); };
    K.mix = function (a, b, t) { return new T.Color().copy(K.col(a)).lerp(K.col(b), es(t)); };
    K.star = function (R, d) { var s = new T.Shape(), i; for (i = 0; i < 10; i++) { var a = PI / 2 + i * PI / 5, r = i % 2 ? R * 0.48 : R; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } var g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: d * 0.6, bevelSize: R * 0.12, bevelSegments: 2 }); g.translate(0, 0, -d / 2); return g; };
    return K;
  }
  var B = {
    /* 蘑菇椅：大紅傘當椅面，後面一朵更大的傘斜立著當椅背 */
    mushroom: function (T, K) {
      var red = K.mat(0xd8412f, 0.45), dot = K.mat(0xfff6e6, 0.7), stem = K.mat(0xf6e7c8, 0.85), gill = K.mat(0xeed7ae, 0.9), moss = K.mat(0x7fb35a, 0.95);
      K.add(K.lathe([[0, 0], [0.2, 0], [0.19, 0.05], [0.14, 0.13], [0.145, 0.24], [0, 0.24]]), stem);
      K.add(K.lathe([[0, 0.24], [0.2, 0.235], [0.4, 0.225], [0.43, 0.235]]), gill);
      K.add(K.lathe([[0.43, 0.235], [0.45, 0.26], [0.435, 0.3], [0.39, 0.34], [0.3, 0.362], [0.15, 0.37], [0, 0.372]]), red);
      var disc = new T.SphereGeometry(1, 16, 8); [[0.36, 0.345, 0.95, 0.055], [0.36, 0.345, -0.75, 0.065], [0.4, 0.325, 0.25, 0.045], [0.385, 0.332, 2.1, 0.05], [0.385, 0.332, -1.75, 0.045]].forEach(function (d) { var o = K.add(disc, dot, Math.sin(d[2]) * d[0], d[1], Math.cos(d[2]) * d[0]); o.scale.set(d[3], d[3] * 0.3, d[3]); o.rotation.set(Math.cos(d[2]) * 0.55, 0, -Math.sin(d[2]) * 0.55); });
      var b = new T.Group(); b.position.set(0, 0.72, -0.4); b.rotation.x = 1.38; K.G.add(b);
      K.add(K.lathe([[0.41, -0.05], [0.43, -0.025], [0.415, 0.01], [0.36, 0.05], [0.24, 0.085], [0, 0.1]]), red, 0, 0, 0, 0, 0, 0, b); b.add(K.surf(180, 4, function (u, v) { var a = u * PI * 2, k = Math.abs(Math.sin(a * 15)), r = 0.06 + v * 0.355; return [Math.sin(a) * r, -0.1 + 0.05 * v * v + 0.022 * k * Math.min(1, v * 2), Math.cos(a) * r, K.mix(0xfbeccb, 0xcfa873, k * 0.9)]; }));   // 菇摺
      [[0, 0, 0.085], [0.24, 0.6, 0.06], [0.25, 1.75, 0.05], [0.24, 2.9, 0.062], [0.25, 4.1, 0.052], [0.24, 5.3, 0.06]].forEach(function (d) { var o = K.add(disc, dot, Math.sin(d[1]) * d[0], d[0] ? 0.075 : 0.092, Math.cos(d[1]) * d[0], 0, 0, 0, b); o.scale.set(d[2], d[2] * 0.3, d[2]); });
      K.add(K.lathe([[0, 0], [0.13, 0], [0.1, 0.12], [0.075, 0.4], [0.07, 0.62], [0, 0.62]]), stem, 0, 0, -0.5, 0.06);
      [[-0.4, 0.2, 0.7], [0.43, -0.06, 0.9], [0.36, 0.2, 0.5]].forEach(function (s) { var g = new T.Group(); g.position.set(s[0], 0, s[1]); g.scale.setScalar(s[2]); K.G.add(g); K.add(K.lathe([[0, 0], [0.04, 0], [0.028, 0.1], [0, 0.1]], 14), stem, 0, 0, 0, 0, 0, 0, g); K.add(K.lathe([[0, 0.085], [0.09, 0.085], [0.085, 0.12], [0.05, 0.155], [0, 0.165]], 18), red, 0, 0, 0, 0, 0, 0, g); });
      var bl = new T.ConeGeometry(0.012, 0.13, 5); for (var i = 0; i < 16; i++) { var a = i * 2.4, r = 0.24 + (i % 4) * 0.05; if (Math.cos(a) > 0.55) continue; K.add(bl, moss, Math.sin(a) * r, 0.06, Math.cos(a) * r, Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3); }
    },
    /* 荷葉椅：一片大荷葉，前面平放當椅面，後面往上捲成椅背 */
    lotus: function (T, K) {
      function leaf(u, v) {
        var a = u * PI * 2, r = v, wav = 0.025 * Math.sin(a * 9) * Math.pow(r, 4), x = Math.sin(a) * r * 0.46, z = Math.cos(a) * r * 0.46, y = 0.35 + 0.012 * r * r + wav, back = Math.max(0, -z - 0.13);
        if (back > 0) { var t = Math.min(1, back / 0.33), L = back * 2.05; x *= 1 + 0.18 * t; z = -0.13 - L * 0.3 * (1 - 0.25 * t) - 0.05 * t; y += L * 0.98 * es(0.35 + t * 0.65); }
        var side = Math.abs(x) / 0.46; y += 0.06 * Math.pow(side, 4) * (z > -0.2 ? 1 : 0.2);
        var vein = Math.pow(Math.abs(Math.cos(a * 6)), 40) * Math.min(1, r * 3) * (1 - r * 0.3); return [x, y, z, K.mix(0x3f9e5b, 0x9fd67a, r * 0.55 + vein * 0.75 + (r > 0.94 ? 0.5 : 0))];
      }
      K.surf(108, 26, leaf); var under = K.surf(72, 12, function (u, v) { var p = leaf(u, v * 0.985); return [p[0], p[1] - 0.02, p[2] - (p[2] < -0.2 ? 0.02 : 0), K.mix(0x2c7a48, 0x5fae68, v)]; }); under.castShadow = false;
      var stem = K.mat(0x4f9a52, 0.8), tube = function (P, r) { K.add(new T.TubeGeometry(new T.CatmullRomCurve3(P.map(function (p) { return new T.Vector3(p[0], p[1], p[2]); })), 20, r, 8), stem); };
      K.add(K.lathe([[0, 0], [0.24, 0], [0.22, 0.025], [0.08, 0.07], [0.055, 0.2], [0.09, 0.33], [0, 0.34]], 24), stem); tube([[0, 0.25, -0.05], [0, 0.4, -0.27], [0, 0.72, -0.36]], 0.026);
      function flower(x, y, z, s) { var g = new T.Group(), pt = new T.SphereGeometry(1, 10, 8); g.position.set(x, y, z); g.scale.setScalar(s); K.G.add(g); [[8, 0.085, 0.62, 0xf59ac0], [6, 0.055, 0.28, 0xffc9de]].forEach(function (L) { for (var i = 0; i < L[0]; i++) { var a = i / L[0] * PI * 2 + L[0], o = K.add(pt, K.mat(L[3], 0.55), Math.sin(a) * L[1], 0.07, Math.cos(a) * L[1], 0, 0, 0, g); o.scale.set(0.038, 0.095, 0.018); o.rotation.order = "YXZ"; o.rotation.set(L[2], a, 0); } }); K.add(new T.SphereGeometry(0.035, 12, 8), K.mat(0xffd24a, 0.5), 0, 0.05, 0, 0, 0, 0, g); }
      tube([[0.1, 0.02, -0.1], [0.42, 0.22, -0.2], [0.47, 0.5, -0.24]], 0.014); flower(0.47, 0.5, -0.24, 1.15); tube([[-0.1, 0.02, 0.02], [-0.44, 0.14, 0.02], [-0.5, 0.28, 0.0]], 0.012); flower(-0.5, 0.28, 0, 0.75);
      for (var i = 0; i < 5; i++) { var a = 0.9 + i * 1.15, o = K.add(new T.CircleGeometry(0.13 + (i % 2) * 0.03, 22, 0.25, PI * 2 - 0.5), K.mat(i % 2 ? 0x6fb865 : 0x54a35c, 0.7, { side: T.DoubleSide }), Math.sin(a) * 0.34, 0.012 + i * 0.002, Math.cos(a) * 0.3 - 0.04, -PI / 2, 0, i); o.castShadow = false; }
    },
    /* 貝殼椅：扇形大貝殼當椅背，下半片托著珍珠色坐墊 */
    shell: function (T, K) {
      var N = 11; function rib(t) { return Math.abs(Math.sin(t * PI * N)); }
      function fan(t, r) { var a = (t - 0.5) * 2.75, e = 1 - 0.07 * (1 - rib(t)) * r; return [Math.sin(a) * r * 0.5 * e, Math.cos(a) * r * 0.62 * e]; }
      var top = function (off) { return function (t, r) { var p = fan(t, 0.06 + r * 0.94), bump = (0.03 * rib(t) * Math.min(1, r * 2)), bow = 0.13 * Math.pow(r, 1.6) - 0.1 * Math.pow(Math.abs(p[0]) / 0.5, 2); return [p[0], 0.33 + p[1], -0.2 - bow - (off ? -bump * 0.6 + 0.035 : -bump * 0.9), K.mix(off ? 0xf29ab0 : 0xffe9e4, off ? 0xffd9cf : 0xf7a6bd, off ? r : Math.pow(r, 2) + 0.35 * (1 - rib(t)))]; }; };
      K.surf(132, 18, top(false)); K.surf(132, 18, top(true));
      function low(u, v) { var a = u * PI * 2, f = Math.cos(a), rx = 0.42, rz = f > 0 ? 0.42 : 0.3, rb = 0.03 * Math.abs(Math.sin(a * 8)), q = Math.sin(v * PI / 2), R = q * (1 + rb * v); return [Math.sin(a) * rx * R, 0.02 + 0.27 * (1 - Math.cos(v * PI / 2)) + 0.02 * v, f * rz * R - 0.02, K.mix(0xffe6dd, 0xf08fa8, v * 0.8 + 6 * rb * v)]; }
      K.surf(128, 14, low); K.add(K.lathe([[0, 0], [0.26, 0], [0.24, 0.03], [0, 0.05]], 28), K.mat(0xf0dcb4, 0.95));
      var cu = K.add(K.lathe([[0, 0.25], [0.34, 0.25], [0.385, 0.285], [0.38, 0.33], [0.32, 0.358], [0.16, 0.368], [0, 0.37]], 40), K.mat(0xfdf4f6, 0.35)); cu.scale.z = 1.02;
      var pearl = K.mat(0xffffff, 0.12, { emissive: K.col(0xffd9ea), emissiveIntensity: 0.18, metalness: 0.15 }), sp = new T.SphereGeometry(1, 20, 14); [[0.4, 0.045, 0.2, 0.045], [0.47, 0.03, 0.1, 0.03], [-0.44, 0.05, 0.12, 0.05]].forEach(function (p) { K.add(sp, pearl, p[0], p[1], p[2]).scale.setScalar(p[3]); }); K.add(sp, pearl, 0, 0.36, -0.215).scale.setScalar(0.05);
      var st = K.add(K.star(0.085, 0.02), K.mat(0xff9a5c, 0.7), -0.33, 0.03, 0.32, -PI / 2, 0, 0.4); st.castShadow = false;
    },
    /* 月亮椅：彎彎的月亮，內側當椅面和椅背，坐在一朵雲上 */
    moon: function (T, K) {
      var cy = 0.66, cz = 0.02, pw = function (x) { return (x < 0 ? -1 : 1) * Math.pow(Math.abs(x), 0.55); };   // 沿著圓弧掃出來的弦月：中段又厚又寬，往兩端收尖
      K.surf(40, 64, function (u, v) {
        var a = -0.62 - 3.4 * v, th = 0.02 + 0.28 * Math.pow(Math.sin(PI * v), 0.8), W = v > 0.45 ? 0.05 + 0.27 * es((1 - v) / 0.5) : 0.22 + 0.1 * es(v / 0.25), b = u * PI * 2, r = 0.62 - th / 2 + pw(Math.sin(b)) * th / 2;
        return [pw(Math.cos(b)) * W, cy + Math.sin(a) * r, cz + Math.cos(a) * r, K.mix(0xffcf55, 0xffe796, v)];
      }, K.mat(null, 0.42, { vertexColors: true, side: T.DoubleSide, emissive: K.col(0xffb52e), emissiveIntensity: 0.2 }));
      var cloud = K.mat(0xf4f7ff, 0.95), sp = new T.SphereGeometry(1, 18, 12); [[0, 0.07, 0.02, 0.24], [0.24, 0.07, 0.0, 0.17], [-0.24, 0.07, 0.02, 0.18], [0.12, 0.07, -0.24, 0.19], [-0.14, 0.07, -0.25, 0.18], [0.4, 0.05, -0.1, 0.12], [-0.41, 0.05, -0.08, 0.13]].forEach(function (c) { var o = K.add(sp, cloud, c[0], c[1], c[2]); o.scale.set(c[3], c[3] * 0.5, c[3]); });
      var gold = K.mat(0xfff0a0, 0.3, { emissive: K.col(0xffc83a), emissiveIntensity: 0.55 });
      K.add(K.star(0.1, 0.03), gold, 0, 1.2, -0.4, -0.2, 0, 0.15);                                      // 月尖上的大星星
      [[1, 0.2, -0.12, 0.06], [1, 0.33, -0.33, 0.045], [1, 0.16, 0.12, 0.035], [-1, 0.2, -0.1, 0.06], [-1, 0.34, -0.33, 0.045]].forEach(function (q, i) { K.add(K.star(q[3], 0.02), gold, q[0] * (q[2] > 0 ? 0.3 : 0.325), q[1], q[2], 0, PI / 2, i * 0.5); });
      K.add(K.lathe([[0, 0.0], [0.2, 0.0], [0.23, 0.025], [0.2, 0.05], [0, 0.058]], 28), K.mat(0x7f95e8, 0.8), 0, 0.325, 0.1).scale.set(1.15, 1, 1.05);
    }
  };
  NS.ChairModels = { ids: Object.keys(B), build: function (T, id) { var K = kit(T); B[id](T, K); K.G.traverse(function (m) { m.frustumCulled = false; }); return K.G; } };
})(window);
