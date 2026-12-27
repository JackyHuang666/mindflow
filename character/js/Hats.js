/* 元素導師的頭飾（男生六款帽子、女生六款髮箍、頭冠）：用程式產生模型，掛在頭骨上。
   網址 hat=<款式>.<顏色>（例 hat=fedora.2；0 或省略＝原色，其他見各款 alt，順序和 wardrobe.js 的 HAT 一致），由主畫面依「我的穿搭」帶進來；沒帶或不認得＝不戴。
   戴上後會把帽子蓋住的頭髮往內收（只改這個角色載入後的頂點，不動模型檔），原本髮型與新髮型都適用。
   座標＝角色模型座標（臉朝 +X、上 +Y、左右 Z）；帽子自己的座標以帽圍中心為原點，at＝位置、tilt＝[左右歪, 前後仰]（度）。
   用法：NS.Hats.wear(THREE, rig, 模型設定 m)，要在頭髮掛好之後呼叫 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, TAU = Math.PI * 2, STAFF = 0.112;
  function sm(a, b, x) { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }
  function gs(x, s) { return Math.exp(-x * x / (s * s)); }

  function Kit(THREE) {
    var parts = [];
    /** 繞一圈的曲面：f(角度, 0～1)→[x,y,z]；角度 0＝正前方 */
    function shell(mat, f, nu, nv) {
      var P = [], I = [], U = [], i, j, m = nu + 1;
      for (j = 0; j <= nv; j++) for (i = 0; i <= nu; i++) { P.push.apply(P, f((i % nu) / nu * TAU, j / nv)); U.push(i / nu, j / nv); }
      for (j = 0; j < nv; j++) for (i = 0; i < nu; i++) { var a = j * m + i; I.push(a, a + m, a + 1, a + 1, a + m, a + m + 1); }
      var g = add(mat, P, I), N = g.attributes.normal; g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2));
      for (j = 0; j <= nv; j++) { var k0 = j * m, k1 = k0 + nu, x = N.getX(k0) + N.getX(k1), y = N.getY(k0) + N.getY(k1), z = N.getZ(k0) + N.getZ(k1), l = Math.hypot(x, y, z) || 1; N.setXYZ(k0, x / l, y / l, z / l); N.setXYZ(k1, x / l, y / l, z / l); }   // 接縫處法線接平
      return g;
    }
    /** 一塊曲面（不繞圈）：f(-1～1, 0～1)→[x,y,z] */
    function sheet(mat, f, nu, nv) {
      var P = [], I = [], i, j; for (j = 0; j <= nv; j++) for (i = 0; i <= nu; i++) P.push.apply(P, f(i / nu * 2 - 1, j / nv));
      for (j = 0; j < nv; j++) for (i = 0; i < nu; i++) { var a = j * (nu + 1) + i, c = a + nu + 1; I.push(a, c, a + 1, a + 1, c, c + 1); }
      var g = add(mat, P, I), U = []; for (j = 0; j <= nv; j++) for (i = 0; i <= nu; i++) U.push(i / nu, j / nv); g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); return g;
    }
    /** 圓線：沿著點走的管子 */
    function line(mat, pts, rad, n) { var q = pts.map(function (v) { return new THREE.Vector3(v[0], v[1], v[2]); }), g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(q, false, "centripetal"), n || pts.length * 6, rad, 8, false); parts.push([mat, g]); return g; }
    function ball(mat, at, sx, sy, sz) { var g = new THREE.SphereGeometry(1, 20, 14); g.scale(sx, sy, sz); g.translate(at[0], at[1], at[2]); parts.push([mat, g]); return g; }
    function add(mat, P, I) { var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); parts.push([mat, g]); return g; }
    function curve(list) { return new THREE.CatmullRomCurve3(list.map(function (q) { return new THREE.Vector3(q[0], q[1], 0); }), false, "centripetal"); }
    return { shell: shell, sheet: sheet, line: line, ball: ball, add: add, curve: curve, parts: parts, T: THREE };
  }

  /** 寬簷帽（紳士帽、草編帽共用）：Q＝{ H 帽高, W 簷寬, dent 帽頂凹折深度, pinch 前方捏褶 } */
  function brimHat(k, Q) {
    var X = 0.137, Z = 0.1315, H = Q.H;
    var c = k.curve([[1, 0], [0.985, 0.18], [0.945, 0.42], [0.885, 0.68], [0.82, 0.86], [0.72, 0.965], [0.55, 1.0], [0.28, 0.99], [0.0005, 0.975]]);
    function crown(a, t, off) {
      var q = c.getPoint(t), h = q.y * H, ca = Math.cos(a), sa = Math.sin(a), r = q.x;
      var d = Math.abs(a > Math.PI ? a - TAU : a), up = sm(0.38 * H, 0.92 * H, h);
      r *= 1 - Q.pinch * gs(d - 0.72, 0.42) * up * sm(0.2, 0.6, r);                  // 前方兩側捏褶
      var x = ca * r * X + off * ca, z = sa * r * Z + off * sa;
      h -= Q.dent * gs(z, 0.036) * sm(0.55 * H, 0.98 * H, h) * (0.80 + 0.35 * ca * r);   // 前後向凹折，前方較深
      return [x - 0.006 * up, h + off * 0.3, z];
    }
    k.shell("felt", function (a, t) { return crown(a, t, 0); }, 96, 56);
    // 緞帶：下緣貼著帽簷，上下都收邊
    k.shell("band", function (a, t) { var e = Math.sin(Math.PI * t), p = crown(a, 0.012 + 0.205 * t, -0.002 + 0.0058 * Math.pow(e, 0.35)); return p; }, 96, 12);
    // 左側平結
    (function () {
      var P = [], I = [], n = 14, m = 8, i, j;
      for (j = 0; j <= m; j++) for (i = 0; i <= n; i++) { var u = i / n * 2 - 1, v = j / m, e = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 6)), 0.5) * Math.pow(Math.max(0, Math.sin(Math.PI * v)), 0.3), p = crown(TAU * 0.75 + 0.02 + u * 0.15, 0.012 + 0.20 * v, -0.001 + 0.0095 * e - 0.004 * e * gs(u, 0.16)); P.push(p[0], p[1], p[2]); }
      for (j = 0; j < m; j++) for (i = 0; i < n; i++) { var a = j * (n + 1) + i, b = a + 1, c2 = a + n + 1; I.push(a, c2, b, b, c2, c2 + 1); }
      k.add("band", P, I);
    })();
    // 帽簷：上下兩面加圓邊；兩側微垂、前後微揚
    k.shell("felt", function (a, t) {
      var W = Q.W, ph = t < 0.44 ? t / 0.44 : t > 0.56 ? (1 - t) / 0.44 : 1, th = 0.0042, ca = Math.cos(a), sa = Math.sin(a), y;
      var q = (t - 0.44) / 0.12, o = 0; y = t < 0.44 ? th : t > 0.56 ? -th : th * Math.cos(Math.PI * q); if (t >= 0.44 && t <= 0.56) o = th * Math.sin(Math.PI * q);
      var r = -0.012 + (W + 0.012) * ph + o, f = Math.max(0, r / W);
      var droop = -0.016 * sa * sa + 0.004 * ca * ca;
      return [ca * (X + r * 1.02), y + droop * f * f - 0.004 * f, sa * (Z + r)];
    }, 120, 34);
  }

  var DEF = {
    // 紳士帽：棕色毛氈、帽頂前後向凹折、兩側捏褶、深棕緞帶
    fedora: { zh: "紳士帽", at: [0.000, 0.850, 0], tilt: [0, 13], alt: [{}, { felt: 0x3b3d42, band: 0x17181a }, { felt: 0x34435f, band: 0x1a2236 }, { felt: 0x6b2f33, band: 0x2f1719 }], col: { felt: 0x7c5f4d, band: 0x472d24 },
      make: function (k) { brimHat(k, { H: 0.143, W: 0.078, dent: 0.030, pinch: 0.13 }); },
      fit: { X: 0.137, Z: 0.1315, top: 0.100, r: function (h) { return 0.975 - 0.17 * sm(0.004, 0.045, h); } } },
    // 山形棒球帽：墨綠帽身、前方白色山形繡線、微彎帽舌、後方調節孔
    cap: { zh: "山形棒球帽", at: [-0.001, 0.838, 0], tilt: [0, 14], alt: [{}, { green: 0x2c3f66, seam: 0x22324f, dark: 0x1b2740 }, { green: 0xa8383a, seam: 0x862c2e, dark: 0x5e2022 }, { green: 0x2e2f33, seam: 0x222327, dark: 0x141517 }], col: { green: 0x2f5a47, seam: 0x274c3c, white: 0xf2f0e8, dark: 0x1f3a2f },
      make: function (k) {
        var X = 0.139, Z = 0.1335, H = 0.138, c = k.curve([[1, 0], [1.0, 0.2], [0.975, 0.45], [0.89, 0.71], [0.70, 0.90], [0.38, 0.985], [0.0005, 1.0]]);
        function low(a) { var d = Math.abs(a - Math.PI) / 0.46; return d < 1 ? 0.052 * Math.sqrt(1 - d * d) : 0; }        // 後方拱形開口
        function at(a, t, off) { var q = c.getPoint(t), h = q.y * H, ca = Math.cos(a), sa = Math.sin(a), f = Math.max(0, ca) * sm(0.25, 0.75, q.y) * q.x; return [ca * (q.x * X + off) + 0.010 * f, h + 0.006 * f + off * sm(0.6, 1, q.y), sa * (q.x * Z + off)]; }
        function hT(h) { var a = 0, b = 0.6, i; for (i = 0; i < 18; i++) { var m = (a + b) / 2; if (c.getPoint(m).y * H < h) a = m; else b = m; } return a; }
        k.shell("green", function (a, t) { var t0 = hT(low(a)); return at(a, t0 + (1 - t0) * t, 0); }, 160, 44);
        k.shell("green", function (a, t) { var t0 = hT(low(a)); return at(a, t0 + 0.004 * t, 0.0002 - 0.008 * t); }, 160, 2);  // 內摺邊
        [0, 1, 2, 3, 4, 5].forEach(function (i) { var a = Math.PI / 6 + i * Math.PI / 3, P = [], n; for (n = 0; n <= 14; n++) P.push(at(a, 0.01 + 0.97 * n / 14, 0.0002)); k.line("seam", P, 0.0009, 60); });
        k.ball("green", [0, H + 0.002, 0], 0.011, 0.005, 0.011);
        // 調節帶
        k.sheet("green", function (u, v) { var p = at(Math.PI + u * 0.47, hT(0.001 + 0.017 * v), 0.0005 + 0.003 * Math.sin(Math.PI * v)); return p; }, 24, 6);
        k.sheet("dark", function (u, v) { return at(Math.PI + 0.12 + u * 0.05, hT(0.0005 + 0.018 * v), 0.0015 + 0.0035 * Math.sin(Math.PI * v)); }, 6, 6);
        // 帽舌：上下兩面加圓邊，兩端收到帽圍
        k.sheet("green", function (u, t) {
          var a = u * 1.12, w = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 2.6)), 0.5), L = 0.098 * w, th = 0.0036 * Math.min(1, w * 1.6), e = (t - 0.45) / 0.10, v = t < 0.45 ? t / 0.45 : t > 0.55 ? (1 - t) / 0.45 : 1;
          var y = t < 0.45 ? th : t > 0.55 ? -th : th * Math.cos(Math.PI * e), o = t >= 0.45 && t <= 0.55 ? th * Math.sin(Math.PI * e) : 0, p = [Math.cos(a) * (X - 0.004), 0, Math.sin(a) * (Z - 0.002)];
          var z = p[2] * (1 + 0.04 * v * w);
          return [p[0] + L * v + o, y + 0.004 - 0.010 * v * w - 1.5 * z * z * v * w, z];
        }, 64, 30);
        // 山形繡線
        function m(q) { return q.map(function (v) { return at(v[0], hT(v[1]), 0.0016); }); }
        function seg(q) { var o = [], i, n; for (i = 0; i < q.length - 1; i++) for (n = 0; n < 6; n++) o.push([q[i][0] + (q[i + 1][0] - q[i][0]) * n / 6, q[i][1] + (q[i + 1][1] - q[i][1]) * n / 6]); o.push(q[q.length - 1]); return m(o); }
        [[[0.40, 0.034], [0.23, 0.062], [0.15, 0.052], [-0.03, 0.090], [-0.17, 0.060], [-0.23, 0.068], [-0.42, 0.034]], [[0.40, 0.034], [-0.42, 0.034]], [[0.07, 0.068], [0.03, 0.060], [-0.01, 0.068], [-0.05, 0.058], [-0.11, 0.070]], [[0.21, 0.056], [0.19, 0.047], [0.11, 0.055]]]
          .forEach(function (q) { k.line("white", seg(q), 0.0017, 90); });
      },
      fit: { X: 0.139, Z: 0.1335, top: 0.100, r: function (h) { return 0.965 - 0.10 * sm(0.02, 0.07, h); } } },
    // 毛線帽：灰色粗羅紋、寬反摺邊、帽頂微微往後垂
    beanie: { zh: "羅紋毛線帽", at: [0.000, 0.834, 0], tilt: [0, 13], alt: [{}, { knit: 0xb98a2f }, { knit: 0x34486b }, { knit: 0x8a3b3a }], col: { knit: 0x5b5a5e }, rough: 1,
      make: function (k) {
        var X = 0.140, Z = 0.1345, H = 0.155, n = 46, c = k.curve([[1.0, 0], [1.04, 0.25], [1.03, 0.50], [0.91, 0.75], [0.63, 0.94], [0.28, 1.01], [0.0005, 1.0]]);
        function rib(a) { return Math.pow(Math.abs(Math.cos(a * n / 2)), 0.7); }
        k.shell("knit", function (a, t) {
          var q = c.getPoint(t), s = q.y, w = sm(0, 0.35, q.x), o = 0.0052 * rib(a) * w, ca = Math.cos(a), sa = Math.sin(a), wob = 0.0022 * Math.sin(s * 9 + 2 * a) * w, back = sm(0.25, 1, s);
          return [ca * (q.x * X + o + wob) - 0.020 * back, s * H + 0.6 * o * s + 0.010 * back * gs(ca + 0.5, 0.9) - 0.004, sa * (q.x * Z + o + wob)];
        }, n * 8, 40);
        k.shell("knit", function (a, t) {                       // 反摺邊：外面鼓起、上下收圓
          var e = Math.sin(Math.PI * Math.min(1, Math.max(0, t))), o = 0.0005 + 0.0100 * Math.pow(e, 0.32) + 0.0050 * rib(a) * Math.pow(e, 0.5), h = -0.008 + 0.056 * t + 0.0015 * Math.sin(3 * a);
          return [Math.cos(a) * (X + o), h, Math.sin(a) * (Z + o)];
        }, n * 8, 16);
      },
      fit: { X: 0.140, Z: 0.1345, top: 0.105, r: function (h) { return 0.975 - 0.06 * sm(0.03, 0.08, h); } } },
    // 草編帽：米黃斜紋編織、深色寬帶，帽型同紳士帽
    straw: { zh: "草編紳士帽", at: [0.000, 0.850, 0], tilt: [0, 13], alt: [{}, { band: 0x2c3f66 }, { band: 0x9a3436 }, { felt: 0xe6dcc6, band: 0x2f5a47 }], col: { felt: 0xd8bd90, band: 0x3a2f29 }, weave: "felt",
      make: function (k) { brimHat(k, { H: 0.136, W: 0.080, dent: 0.024, pinch: 0.10 }); },
      fit: { X: 0.137, Z: 0.1315, top: 0.100, r: function (h) { return 0.975 - 0.17 * sm(0.004, 0.045, h); } } },
    // 貝雷帽：深藍毛呢、往角色右側垂、左前方金色徽章、皮革收邊
    beret: { zh: "貝雷帽", at: [-0.001, 0.842, 0], tilt: [0, 15], alt: [{}, { wool: 0x8c2f35 }, { wool: 0x2b2c30 }, { wool: 0x4c5a3a }], col: { wool: 0x222d4f, rim: 0x3a2c27, gold: 0xd6a94a },
      make: function (k) {
        var X = 0.136, Z = 0.1305, c = k.curve([[1.0, 0], [1.09, 0.10], [1.18, 0.30], [1.20, 0.52], [1.10, 0.76], [0.80, 0.94], [0.40, 1.01], [0.0005, 1.02]]), H = 0.102;
        function at(a, t, off) {
          var q = c.getPoint(t), ca = Math.cos(a), sa = Math.sin(a), s = sm(0.02, 0.5, q.y), bag = 0.5 + 0.5 * Math.cos(a - 1.95), R = 1 + (q.x - 1) * (q.x > 1 ? 0.45 + 0.75 * bag : 1);   // 往角色右後側鼓出去
          var x = ca * (R * X + off), z = sa * (R * Z + off) + 0.016 * s; x -= 0.010 * s;
          var y = q.y * H * (1 - 0.06 * ca) - s * 0.17 * (z - 0.016) + 0.0022 * Math.sin(5 * a + 1) * gs(q.y - 0.35, 0.3) + off * sm(0.6, 1, q.y) + 0.012 * s;
          return [x, y, z];
        }
        k.shell("wool", function (a, t) { return at(a, t, 0); }, 120, 44);
        k.shell("rim", function (a, t) { var e = Math.sin(Math.PI * t); return [Math.cos(a) * (X - 0.001 + 0.0055 * Math.pow(e, 0.4)), -0.006 + 0.016 * t, Math.sin(a) * (Z - 0.001 + 0.0055 * Math.pow(e, 0.4))]; }, 96, 10);
        k.line("wool", [at(0, 1, 0), [at(0, 1, 0)[0], at(0, 1, 0)[1] + 0.010, at(0, 1, 0)[2] - 0.002]], 0.0026, 6);
        var b = at(-0.62, 0.17, 0.003), t2 = at(-0.62, 0.30, 0.003), m = [(b[0] + t2[0]) / 2, (b[1] + t2[1]) / 2, (b[2] + t2[2]) / 2];   // 徽章：橢圓牌＋小葉
        var n = new k.T.Vector3(Math.cos(-0.62), 0.12, Math.sin(-0.62)).normalize(), g = k.ball("gold", [0, 0, 0], 0.0105, 0.0150, 0.0035), g2 = k.ball("gold", [0, 0.002, 0.0028], 0.0055, 0.0085, 0.0035), Q = new k.T.Matrix4().makeRotationFromQuaternion(new k.T.Quaternion().setFromUnitVectors(new k.T.Vector3(0, 0, 1), n)).setPosition(m[0], m[1], m[2]);
        g.applyMatrix4(Q); g2.applyMatrix4(Q);
      },
      fit: { X: 0.136, Z: 0.1305, top: 0.082, r: function (h) { return 0.965 - 0.04 * sm(0.02, 0.06, h); } } },
    // 運動頭帶：黑色寬帶、後方扣環；頭頂的頭髮照常露出來
    headband: { zh: "運動頭帶", at: [-0.001, 0.845, 0], tilt: [0, 14], alt: [{}, { band: 0xb23a3a, loop: 0x7e2728 }, { band: 0x2f4f86, loop: 0x20375e }, { band: 0xd4d0c8, loop: 0xaaa59b }], col: { band: 0x2f2d2c, loop: 0x1d1c1b },
      make: function (k) {
        var X = 0.1375, Z = 0.1335;
        function at(a, t, o) { var h = -0.004 + 0.050 * t, f = 1 - 0.055 * sm(0, 1, t) * Math.max(0, Math.cos(a)) - 0.03 * t; return [Math.cos(a) * (X * f + o), h, Math.sin(a) * (Z * f + o)]; }
        k.shell("band", function (a, t) { return at(a, t, -0.0015 + 0.0052 * Math.pow(Math.sin(Math.PI * t), 0.3) + 0.0006 * Math.sin(t * 22)); }, 120, 24);
        k.sheet("loop", function (u, v) { return at(Math.PI - 0.12 + u * 0.075, -0.05 + 1.1 * v, 0.0010 + 0.0095 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 5)), 0.5) * Math.pow(Math.max(0, Math.sin(Math.PI * v)), 0.3)); }, 14, 14);
        k.line("loop", [[0, 0, 0], [-0.004, -0.010, 0.001], [-0.002, -0.020, 0.002]].map(function (q) { var p = at(Math.PI - 0.12, 0.02, 0.005); return [p[0] + q[0], p[1] + q[1], p[2] + q[2]]; }), 0.0042, 10);
      },
      fit: { X: 0.1375, Z: 0.1335, open: 0.046, top: 1, r: function (h) { return 0.965 - 0.045 * sm(0, 0.046, h); } } }
  };


  // ---- 女生款：貼著目前髮型的表面（surf），不收頭髮。方位 az＝從臉的正前方往角色左邊轉的角度、el＝仰角（度）
  var GIRL = {
    // 扭結髮帶：葉紋布，從兩耳上方繞過頭頂，前方打一個扭結
    scarf: { zh: "扭結髮帶", col: { cloth: 0x5f9a9a, leaf: 0xf0e8d2 }, alt: [{}, { cloth: 0xc9707c, leaf: 0xf7e6dc }, { cloth: 0x46557f, leaf: 0xe9e3d0 }, { cloth: 0xd9ab4c, leaf: 0xfbf3dc }], map: { cloth: leaves },
      make: function (k) {
        var A = 0.64, T = [Math.sin(A), Math.cos(A)], W = [Math.cos(A), -Math.sin(A)], C = [-0.008, 0.852], END = 1.92, n = 72, R = [], i, j;
        for (i = 0; i <= n; i++) { var f = (i / n * 2 - 1) * END, m = 0; for (j = -1; j <= 1; j++) { var h = k.ray([C[0] + W[0] * j * 0.016 + Math.cos(f) * T[0] * 0.5, C[1] + W[1] * j * 0.016 + Math.cos(f) * T[1] * 0.5, -Math.sin(f) * 0.5], [-Math.cos(f) * T[0], -Math.cos(f) * T[1], Math.sin(f)]); m = Math.max(m, h ? 0.5 - h : 0.13); } R.push(Math.min(m, 0.182)); }
        for (j = 0; j < 14; j++) R = R.map(function (v, i) { return ((R[i - 1] || v) + 2 * v + (R[i + 1] || v)) / 4; });
        function at(f, w, off) { var q = (f / END + 1) / 2 * n, i = Math.max(0, Math.min(n - 1, Math.floor(q))), e = R[i] + (R[i + 1] - R[i]) * (q - i) + off - 1.6 * w * w; return [C[0] + W[0] * w + Math.cos(f) * T[0] * e, C[1] + W[1] * w + Math.cos(f) * T[1] * e, -Math.sin(f) * e]; }
        k.sheet("cloth", function (u, t) {
          var f = u * END, d = Math.abs(f), w = (0.013 + 0.024 * sm(0.03, 0.50, d)) * (1 - 0.70 * sm(1.20, END, d)), v = t * 2 - 1, e = Math.pow(Math.max(0, 1 - v * v), 0.35);
          return at(f, v * w, -0.003 + 0.0105 * e + 0.0024 * Math.sin(v * 9 + d * 4) * (1 - sm(0.25, 1.1, d)) * e - 0.030 * sm(1.60, END, d));
        }, 150, 20);
        // 扭結：斜斜跨過髮帶的一小段布
        k.shell("cloth", function (a, t) {
          var v = t * 2 - 1, w = v * 0.036, th = 0.34 * v, r = Math.sqrt(Math.max(0, 1 - v * v * 0.93)), f = th * 0.9 + Math.cos(a) * 0.150 * (0.70 + 0.30 * r);
          return at(f, w, 0.006 + (0.023 * r) * Math.max(-0.4, Math.sin(a)) + 0.0020 * Math.sin(3 * a + v * 4));
        }, 40, 24);
      } },
    // 花環：綠藤繞著頭頂，前方大花、兩側小花與葉子
    wreath: { zh: "花環", col: { vine: 0x6f8f55, leaf: 0x86a860, petal: 0xf6ecd8, petal2: 0xf0a9b4, bud: 0xe9c36a, core: 0xd79a3c }, alt: [{}, { petal: 0xcdb8ea, petal2: 0x9d8fd6, bud: 0xf3e6fa }, { petal: 0xffffff, petal2: 0x9cc4e6, bud: 0xd9ecf6 }, { petal: 0xf6c15a, petal2: 0xe5744f, bud: 0xf8e3a6, core: 0x8a4a22 }], mt: { petal: { roughness: 0.55 }, petal2: { roughness: 0.55 }, bud: { roughness: 0.5 }, core: { roughness: 0.6 }, leaf: { roughness: 0.6 } },
      make: function (k) {
        var B = k.band(0.62, 1.80, 0.012), i, n;
        [0, 1, 2].forEach(function (q) { var L = []; for (n = 0; n <= 90; n++) { var f = (n / 45 - 1) * 1.80, a = f * 9 + q * TAU / 3; L.push(B.at(f, Math.cos(a) * 0.0055, 0.004 + Math.sin(a) * 0.0045 - 0.02 * sm(1.6, 1.80, Math.abs(f)))); } k.line("vine", L, 0.0026, 220); });
        function flower(f, w, z, mat, spin, tip) {
          var F = B.frame(f, w, 0.007).multiply(new k.T.Matrix4().makeRotationX(tip)), g, a, i;
          [[5, 0.60, 0.52, 0.45, 0.28, 0], [5, 0.36, 0.36, 0.33, 0.44, 0.63]].forEach(function (q) { for (i = 0; i < q[0]; i++) { a = spin + q[5] + i * TAU / 5; g = k.ball(mat, [0, 0, 0], z * q[2], z * q[3], z * 0.13); g.applyMatrix4(new k.T.Matrix4().makeRotationZ(a).multiply(new k.T.Matrix4().makeTranslation(z * q[1], 0, z * q[4])).multiply(new k.T.Matrix4().makeRotationY(q[5] ? -0.75 : -0.35))); g.applyMatrix4(F); } });
          k.ball("core", [0, 0, z * 0.46], z * 0.20, z * 0.20, z * 0.16).applyMatrix4(F);
        }
        function leaf(f, w, a, L) { var F = B.frame(f, w, 0.006).multiply(new k.T.Matrix4().makeRotationZ(a)); k.sheet("leaf", function (u, t) { var W = L * 0.24 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.8); return [t * L, u * W, 0.002 + 0.20 * L * Math.sin(Math.PI * t * 0.8) + 0.10 * L * u * u]; }, 8, 14).applyMatrix4(F); }
        [[0.02, 0.004, 0.030, "petal2", 0.2], [-0.27, 0.000, 0.025, "petal", 0.6], [0.31, 0.000, 0.026, "petal", 0.1], [-0.52, 0.004, 0.021, "petal2", 0.9], [0.57, 0.003, 0.021, "petal2", 0.4], [-0.78, 0.000, 0.019, "petal", 0.3], [0.84, 0.000, 0.019, "petal", 0.8], [-1.05, 0.003, 0.016, "petal2", 0.5], [1.12, 0.003, 0.016, "petal2", 0.2], [-1.32, 0, 0.014, "petal", 0.7], [1.38, 0, 0.014, "petal", 0.1]].forEach(function (q) { flower(q[0], q[1], q[2], q[3], q[4], 0.55 * Math.cos(q[0])); });
        [[0.16, 0.014, 0.7], [-0.13, 0.014, 2.6], [0.44, 0.013, 0.4], [-0.40, 0.013, 2.8], [0.70, 0.010, 0.3], [-0.66, 0.010, 2.9], [0.98, 0.009, 0.4], [-0.92, 0.009, 2.8], [1.25, 0.008, 0.3], [-1.19, 0.008, 2.9], [0.16, -0.012, -0.6], [-0.14, -0.012, -2.6], [0.70, -0.010, -0.4], [-0.66, -0.010, -2.8], [1.52, 0, 0.1], [-1.47, 0, 3.0]].forEach(function (q) { leaf(q[0], q[1] * -1, q[2], 0.030); });
        [[0.17, 0.014], [-0.15, 0.015], [0.45, 0.012], [-0.41, -0.012], [0.71, -0.011], [-0.92, 0.010], [0.98, 0.010]].forEach(function (q) { k.ball("bud", B.at(q[0], q[1], 0.013), 0.0055, 0.0055, 0.0055); });
      } },
    // 珍珠髮箍：緞面細髮箍上排一列大小珍珠
    pearl: { zh: "珍珠髮箍", col: { pearl: 0xfaf3ea, gold: 0xe2bb63, satin: 0xf1e2d0 }, alt: [{}, { pearl: 0xf7cfd6, satin: 0xf0b6c2 }, { pearl: 0xcfdcf0, gold: 0xd9dde2, satin: 0x8ba4cb }, { pearl: 0x5a5662, satin: 0x34313a }], mt: { pearl: { roughness: 0.16 }, gold: { roughness: 0.3, metalness: 0.5 }, satin: { roughness: 0.4 } },
      make: function (k) {
        var B = k.band(0.58, 1.86, 0.010), n; B.strip("satin", 0.0095, 0.0045);
        for (n = -13; n <= 13; n++) { var f = n * 0.120, big = n % 2 === 0, z = (big ? 0.0120 : 0.0078) * (1 - 0.28 * Math.pow(Math.abs(n) / 14, 1.5)); k.ball("pearl", B.at(f, 0, 0.0035 + z * 0.75), z, z, z); if (big && n < 13) { [-1, 1].forEach(function (e) { k.ball("gold", B.at(f + 0.059, e * 0.0085, 0.0055), 0.0030, 0.0030, 0.0030); }); } }
      } },
    // 蝴蝶結髮箍：緞面髮箍，頭頂偏左一個大蝴蝶結
    ribbon: { zh: "蝴蝶結髮箍", col: { satin: 0xd9576b, knot: 0xc4475c }, alt: [{}, { satin: 0xf3a9bd, knot: 0xe690a8 }, { satin: 0x3e5590, knot: 0x32467a }, { satin: 0xf0e8da, knot: 0xdccfb9 }], mt: { satin: { roughness: 0.38 }, knot: { roughness: 0.38 } },
      make: function (k) {
        var B = k.band(0.56, 1.86, 0.010), M = B.stand(0.40, 0.004, 0.010); B.strip("satin", 0.0125, 0.0055);
        M.multiply(new k.T.Matrix4().makeRotationZ(-0.10));
        [-1, 1].forEach(function (e) {
          k.shell("satin", function (a, t) {                       // 圈：外大內小、中間有摺
            var en = Math.sqrt(Math.max(0, 1 - Math.pow(t, 9))), c = Math.cos(a), q = Math.sin(a), H = (0.0100 + 0.0320 * Math.pow(Math.sin(t * Math.PI / 2), 0.9)) * en, D = (0.0065 + 0.0135 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08))) * en;
            return [e * (0.004 + 0.068 * t), c * H + 0.012 * t + 0.006, q * D + (q > 0 ? -0.0045 * gs(c - 0.15, 0.30) * Math.sin(Math.PI * t) + 0.0016 * Math.cos(c * 9) * (1 - t) : 0)];
          }, 48, 28).applyMatrix4(M);
        });
        k.ball("knot", [0, 0.008, 0.002], 0.0115, 0.0150, 0.0130).applyMatrix4(M);
      } },
    // 貓耳髮箍：絨毛細髮箍、兩隻貓耳，耳內淺色
    catear: { zh: "貓耳髮箍", col: { fur: 0x4a4450, inner: 0xf2b3bd }, alt: [{}, { fur: 0xf3ece2, inner: 0xf5bfc6 }, { fur: 0xd08a4e, inner: 0xf8dcc0 }, { fur: 0x9a97a3, inner: 0xe9c6d2 }], mt: { fur: { roughness: 0.95 }, inner: { roughness: 0.9 } },
      make: function (k) {
        var B = k.band(0.42, 1.86, 0.010); B.strip("fur", 0.0085, 0.0060);
        [-1, 1].forEach(function (e) {
          var M = B.stand(e * 0.56, 0, 0.002).multiply(new k.T.Matrix4().makeRotationZ(e * 0.10)).multiply(new k.T.Matrix4().makeRotationY(e * 0.22)), H = 0.074;
          function prof(t) { return 0.0375 * Math.pow(Math.max(0, 1 - Math.pow(t, 1.35)), 0.72); }
          function lean(t) { return e * 0.007 * t * t; }
          k.shell("fur", function (a, t) { var w = prof(t), c = Math.cos(a), q = Math.sin(a), d = 0.0125 * Math.pow(Math.max(0, 1 - t * t), 0.5); return [lean(t) + c * w, -0.006 + H * t, q * d + (q > 0 ? -0.0075 * (1 - c * c) * Math.sin(Math.PI * Math.min(1, t + 0.12)) : 0) - 0.010 * c * c * (1 - t)]; }, 40, 30).applyMatrix4(M);
          k.sheet("inner", function (u, t) { var v = 0.06 + 0.76 * t, w = prof(v) * 0.66 * Math.pow(Math.min(1, 1.03 - 0.25 * t), 1), d = 0.0125 * Math.sqrt(1 - v * v), c = u * 0.66, q = Math.sqrt(1 - c * c); return [lean(v) + u * w, -0.006 + H * v, q * d - 0.0075 * (1 - c * c) * Math.sin(Math.PI * Math.min(1, v + 0.12)) - 0.010 * c * c * (1 - v) + 0.0016 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 4)), 0.5)]; }, 16, 20).applyMatrix4(M);
        });
      } },
    // 星月寶石冠：細金冠，中央彎月托著寶石，兩側星星與小寶石
    tiara: { zh: "星月寶石冠", col: { gold: 0xe5bd62, gem: 0x3f7fd0, gem2: 0xa9d3f5 }, alt: [{}, { gold: 0xdfe3ea, gem: 0x8b5fd0, gem2: 0xd9c4f6 }, { gold: 0xe6ab94, gem: 0xe0567d, gem2: 0xfbcbd6 }, { gem: 0x2f9e6b, gem2: 0xbfeccb }], mt: { gold: { roughness: 0.26, metalness: 0.5 }, gem: { roughness: 0.08 }, gem2: { roughness: 0.08 } },
      make: function (k) {
        var B = k.band(0.74, 1.80, 0.010), S = 0.82; B.strip("gold", 0.0034, 0.0030);
        function up(f, h, o) { var a = B.at(f, 0, 0.004), M = B.up; return [a[0] + M[0] * h + (o || 0) * 0.8, a[1] + M[1] * h, a[2] * (1 + h * 0.6)]; }
        function wire(q, rad, n) { k.line("gold", q, rad, n || 40); }
        var L = [], n; for (n = 0; n <= 40; n++) L.push(up((n / 20 - 1) * S, 0.0085)); wire(L, 0.0019, 120);
        [-3, -2, -1, 0, 1, 2, 3].forEach(function (i) {            // 花瓣形拱：越靠中間越高
          var c = i * 0.225, h = 0.044 - 0.0105 * Math.abs(i), q = [], t; for (t = 0; t <= 16; t++) { var u = t / 8 - 1; q.push(up(c + u * 0.112 * (1 - 0.25 * (1 - u * u)), 0.0085 + (h - 0.0085) * Math.pow(1 - Math.pow(Math.abs(u), 1.7), 0.8))); } wire(q, 0.0017, 60);
          if (i) { var g = up(c, h + 0.004), m = up(c, 0.0175, 0.002), z = 0.0052 - 0.0005 * Math.abs(i); k.ball("gem2", m, z * 0.8, z * 1.15, z * 0.9); if (Math.abs(i) === 2) star(c, h + 0.007, 0.0095); else k.ball("gold", g, 0.0034, 0.0034, 0.0034); }
        });
        function face(f, h) { var p = up(f, h, 0.002), q = up(f + 0.02, h, 0.002), x = new k.T.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize(), y = new k.T.Vector3(B.up[0], B.up[1], 0), z = new k.T.Vector3().crossVectors(x, y).normalize(); y.crossVectors(z, x); return new k.T.Matrix4().makeBasis(x, y, z).setPosition(p[0], p[1], p[2]); }
        function star(f, h, R) { var M = face(f, h), P = [0, 0, 0.0030, 0, 0, -0.0030], I = [], j; for (j = 0; j < 10; j++) { var a = Math.PI / 2 + j * Math.PI / 5, r = j % 2 ? R * 0.45 : R; P.push(Math.cos(a) * r, Math.sin(a) * r, 0); } for (j = 0; j < 10; j++) { var a1 = 2 + j, a2 = 2 + (j + 1) % 10; I.push(0, a1, a2, 1, a2, a1); } k.add("gold", P, I).applyMatrix4(M); }
        var C = face(0, 0.0605);                                      // 彎月（開口朝上）＋寶石
        k.shell("gold", function (a, t) { var b = -Math.PI / 2 + (t * 2 - 1) * 2.15, w = 0.0062 * Math.pow(Math.max(0, Math.cos((t * 2 - 1) * Math.PI / 2)), 0.7) + 0.0004, R = 0.0175 - 0.0035 * Math.cos((t * 2 - 1) * Math.PI / 2) * 0; return [Math.cos(b) * (R + Math.cos(a) * w - w), Math.sin(b) * (R + Math.cos(a) * w - w), Math.sin(a) * Math.min(w, 0.0036)]; }, 14, 40).applyMatrix4(C);
        var J = new k.T.OctahedronGeometry(1, 0); J.scale(0.0072, 0.0098, 0.0052); J = J.toNonIndexed(); J.computeVertexNormals(); J.translate(0, 0.002, 0.001); k.parts.push(["gem", J]); J.applyMatrix4(C);
        k.ball("gem", up(0, 0.022, 0.003), 0.0062, 0.0088, 0.0055);
      } }
  };
  Object.keys(GIRL).forEach(function (q) { GIRL[q].g = "f"; DEF[q] = GIRL[q]; });

  /** 布紋、玳瑁紋：小圖重複貼，顏色取自該款設定 */
  function hex(h) { return "#" + ("00000" + h.toString(16)).slice(-6); }
  function canvasMap(THREE, W, H, rx, ry, draw) { var c = document.createElement("canvas"), t; c.width = W; c.height = H; draw(c.getContext("2d")); t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding; return t; }
  function wrapDraw(x, W, H, f) { [-W, 0, W].forEach(function (a) { [-H, 0, H].forEach(function (b) { x.save(); x.translate(a, b); f(); x.restore(); }); }); }
  function leaves(THREE, c) {
    return canvasMap(THREE, 256, 128, 3, 1, function (x) {
      x.fillStyle = hex(c.cloth); x.fillRect(0, 0, 256, 128);
      [[28, 28, 0.6, 1.15], [92, 74, -0.5, 1.35], [146, 22, 2.4, 1.1], [205, 82, 0.9, 1.3], [128, 118, 1.4, 0.9], [236, 22, -0.9, 1.0], [44, 100, 2.9, 1.1], [80, 14, 2.0, 0.8], [174, 60, -0.2, 0.8], [246, 116, 2.5, 0.9]].forEach(function (q, i) { wrapDraw(x, 256, 128, function () {
        x.translate(q[0], q[1]); x.rotate(q[2]); x.scale(q[3], q[3]); x.fillStyle = hex(c.leaf); x.globalAlpha = i % 3 === 1 ? 0.55 : 0.95; x.beginPath(); x.moveTo(-34, 0); x.bezierCurveTo(-14, -26, 18, -22, 36, 4); x.bezierCurveTo(14, 12, -12, 16, -34, 0); x.fill();
        x.globalAlpha = 0.8; x.strokeStyle = hex(c.cloth); x.lineWidth = 2.4; x.beginPath(); x.moveTo(-30, 0); x.quadraticCurveTo(0, -8, 30, 3); x.moveTo(-10, -4); x.quadraticCurveTo(2, -14, 12, -13); x.moveTo(-4, -4); x.quadraticCurveTo(6, 6, 14, 6); x.stroke(); }); });
    });
  }
  function spots(THREE, c) {
    return canvasMap(THREE, 128, 128, 1, 1, function (x) {
      var sd = 7, i; function rnd() { sd = (sd * 16807) % 2147483647; return sd / 2147483647; } x.fillStyle = hex(c.shell); x.fillRect(0, 0, 128, 128); x.filter = "none";
      for (i = 0; i < 44; i++) { var a = rnd() * 128, b = rnd() * 128, r = 6 + rnd() * 12, w = 0.5 + rnd() * 0.6, o = rnd() * 3; wrapDraw(x, 128, 128, function () { var g = x.createRadialGradient(0, 0, r * 0.25, 0, 0, r); x.translate(a, b); x.rotate(o); x.scale(1, w); g = x.createRadialGradient(0, 0, r * 0.3, 0, 0, r); g.addColorStop(0, hex(c.spot)); g.addColorStop(1, hex(c.spot) + "00"); x.fillStyle = g; x.globalAlpha = 0.9; x.beginPath(); x.arc(0, 0, r, 0, TAU); x.fill(); }); }
    });
  }

  /** 草編紋路：人字斜紋小圖，重複貼 */
  function weave(THREE) {
    var c = document.createElement("canvas"), x = c.getContext("2d"), i, j; c.width = c.height = 64; x.fillStyle = "#c9b99c"; x.fillRect(0, 0, 64, 64); x.lineCap = "round"; x.lineWidth = 5.4;
    for (j = 0; j < 2; j++) for (i = -4; i < 12; i++) { x.save(); x.beginPath(); x.rect(j * 32, 0, 32, 64); x.clip(); x.strokeStyle = i % 2 ? "#ffffff" : "#efe4cf"; x.beginPath(); var y = i * 8; if (j) { x.moveTo(32, y + 24); x.lineTo(64, y); } else { x.moveTo(0, y); x.lineTo(32, y + 24); } x.stroke(); x.restore(); }
    var t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(30, 10); t.anisotropy = 4; if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding; return t;
  }
  function mats(THREE, d, n) {
    function lin(h) { var c = new THREE.Color(h); return c.convertSRGBToLinear ? c.convertSRGBToLinear() : c; }
    var o = {}, tx = null, cs = Object.assign({}, d.col, d.alt[n] || {}); Object.keys(cs).forEach(function (k) { o[k] = new THREE.MeshStandardMaterial({ color: lin(cs[k]), roughness: k === "gold" ? 0.35 : k === "band" || k === "rim" ? 0.55 : d.rough || 0.85, metalness: k === "gold" ? 0.6 : 0, side: THREE.DoubleSide }); });
    Object.keys(o).forEach(function (k) { var e = d.mt && (d.mt[k] || d.mt["*"]); if (e) o[k].setValues(e); if (d.map && d.map[k]) { o[k].map = d.map[k](THREE, cs); o[k].color.set(0xffffff); } });
    if (d.weave) { tx = weave(THREE); o[d.weave].map = tx; o[d.weave].bumpMap = tx; o[d.weave].bumpScale = 0.0012; }
    return o;
  }
  /** 把帽子裡（與帽圍下緣附近）的頭髮往內收。geo 的座標經 M 轉成帽子座標 */
  function tuck(THREE, mesh, M, d, ok) {
    var F = d.fit, g = mesh.geometry.clone(), p = g.attributes.position, n = p.count, A = new Float32Array(n * 3), v = new THREE.Vector3(), R = new THREE.Matrix4().getInverse ? new THREE.Matrix4().copy(M).invert() : M, i;
    for (i = 0; i < n; i++) {
      v.fromBufferAttribute(p, i); var x0 = v.x, y0 = v.y, z0 = v.z;
      if (!ok || ok(i)) {
        v.applyMatrix4(M); var h = v.y, ch = false;
        if (h > -0.070) {
          if (!F.open && h > F.top * 0.6) { v.y = F.top * 0.6 + F.top * 0.4 * (1 - Math.exp(-(h - F.top * 0.6) / (F.top * 0.4))); ch = true; }
          var r = Math.hypot(v.x / F.X, v.z / F.Z), lim = F.r(Math.max(0, h)) + (h < 0 ? Math.pow(-h / 0.070, 1.6) * 0.34 : 0);
          var top = Math.max(0, (v.y - F.top * 0.55) / (F.top * 0.45)); lim *= Math.sqrt(Math.max(0.02, 1 - top * top * 0.9));
          if (F.open) { top = 0; lim = F.r(Math.max(0, h)) + (h < 0 ? Math.pow(-h / 0.070, 1.6) * 0.34 : h > F.open ? Math.pow((h - F.open) / 0.045, 1.4) * 0.30 : 0); }
          if (r > lim) { v.x *= lim / r; v.z *= lim / r; ch = true; }
        }
        if (ch) { v.applyMatrix4(R); x0 = v.x; y0 = v.y; z0 = v.z; }
      }
      A[i * 3] = x0; A[i * 3 + 1] = y0; A[i * 3 + 2] = z0;
    }
    g.setAttribute("position", new THREE.BufferAttribute(A, 3)); mesh.geometry = g;
  }
  /** 頭髮表面的量測工具：ray 射線、frame 一個貼著表面的座標（x＝從外面看的右邊、y＝上、z＝朝外）、patch 一小塊平滑曲面 */
  function surface(THREE, k, geos) {
    var T = [], V = function () { return new THREE.Vector3(); }, O = V(), Dv = V(), a = V(), b = V(), c = V(), e1 = V(), e2 = V(), h = V(), q = V(), t = V();
    geos.forEach(function (G) { var p = G.g.attributes.position, I = G.g.index, n = I ? I.count : p.count, i, j; for (i = 0; i < n; i += 3) { var ok = true, L = []; for (j = 0; j < 3; j++) { var x = I ? I.getX(i + j) : i + j; a.fromBufferAttribute(p, x); if (G.m) a.applyMatrix4(G.m); if (a.y < 0.66 || (G.ok && !G.ok(x))) { ok = false; break; } L.push(a.x, a.y, a.z); } if (ok) T.push(L); } });
    k.ray = function (o, d) {
      var best = 0, i; O.set(o[0], o[1], o[2]); Dv.set(d[0], d[1], d[2]).normalize();
      for (i = 0; i < T.length; i++) { var L = T[i]; a.set(L[0], L[1], L[2]); e1.set(L[3], L[4], L[5]).sub(a); e2.set(L[6], L[7], L[8]).sub(a); h.crossVectors(Dv, e2); var D = e1.dot(h); if (D > -1e-12 && D < 1e-12) continue; t.subVectors(O, a); var u = t.dot(h) / D; if (u < 0 || u > 1) continue; q.crossVectors(t, e1); var v = Dv.dot(q) / D; if (v < 0 || u + v > 1) continue; var s = e2.dot(q) / D; if (s > 0 && (!best || s < best)) best = s; }
      return best;
    };
    function dir(az, el) { var A = az * Math.PI / 180, E = el * Math.PI / 180; return [Math.cos(E) * Math.cos(A), Math.sin(E), -Math.cos(E) * Math.sin(A)]; }
    function base(d) { var n = new THREE.Vector3(d[0], d[1], d[2]), x = new THREE.Vector3(0, 1, 0).cross(n).normalize(), y = new THREE.Vector3().crossVectors(n, x); return [x, y, n]; }
    var C = [-0.005, 0.862, 0];
    k.patch = function (az, el, roll, U, Vv) {
      var d = dir(az, el), B = base(d), M = [], i, j, z, K = 0.4;
      function o(u, v) { return [0, 1, 2].map(function (m) { var w = m === 0 ? "x" : m === 1 ? "y" : "z"; return C[m] + B[0][w] * u + B[1][w] * v + B[2][w] * K; }); }
      for (i = -3; i <= 3; i++) for (j = -3; j <= 3; j++) { var u = i / 3 * U, v = j / 3 * Vv, s = k.ray(o(u, v), [-d[0], -d[1], -d[2]]); if (s && K - s > 0.03) M.push([i / 3, j / 3, K - s]); }
      // 二次曲面最小平方
      var N = 6, S = [], x; for (i = 0; i < N; i++) { S.push([]); for (j = 0; j <= N; j++) S[i].push(i === j ? 1e-6 : 0); }
      function row(u, v) { return [1, u, v, u * u, u * v, v * v]; }
      M.forEach(function (m) { var f = row(m[0], m[1]); for (i = 0; i < N; i++) { for (j = 0; j < N; j++) S[i][j] += f[i] * f[j]; S[i][N] += f[i] * m[2]; } });
      for (i = 0; i < N; i++) { var p = i; for (j = i + 1; j < N; j++) if (Math.abs(S[j][i]) > Math.abs(S[p][i])) p = j; x = S[i]; S[i] = S[p]; S[p] = x; for (j = 0; j < N; j++) if (j !== i) { z = S[j][i] / S[i][i]; for (var w = i; w <= N; w++) S[j][w] -= z * S[i][w]; } }
      var X = S.map(function (r, i) { return r[N] / r[i]; }), lift = 0;
      function H(u, v) { return row(u / U, v / Vv).reduce(function (a, f, i) { return a + f * X[i]; }, 0); }
      M.forEach(function (m) { lift = Math.max(lift, m[2] - H(m[0] * U, m[1] * Vv)); }); lift = Math.min(lift * 0.6, 0.010);
      return function (u, v, off) { var g = o(u, v), z = H(u, v) + lift + off - K; return [g[0] + d[0] * z, g[1] + d[1] * z, g[2] + d[2] * z]; };
    };
    /** 側邊有丸子頭擋住時，要往臉的方向移幾度 */
    k.dodge = function (az, el) { var m = 0; function out(a, e) { var d = dir(a, e), s = k.ray([C[0] + d[0] * 0.5, C[1] + d[1] * 0.5, C[2] + d[2] * 0.5], [-d[0], -d[1], -d[2]]); return s && 0.5 - s > 0.168; } while (m < 42 && (out(az - m, el) || out(az - m + 14, el + 4) || out(az - m, el + 14))) m += 6; return m; };
    /** 從方位 az、高度 y0 往下垂：沿頭髮外緣走，頭髮收進去的地方就自然垂直掛著；側邊有丸子頭時改掛到丸子後方 */
    k.hang = function (az, y0) {
      var A, d, x, N = 36, st = 0.26 / N, E = [], i, j, last = 0;
      function cast(u, y) { var s = k.ray([C[0] + d[0] * 0.5 + x[0] * u, y, d[1] * 0.5 + x[1] * u], [-d[0], 0, -d[1]]); return s ? 0.5 - s : 0; }
      function aim(a) { A = a * Math.PI / 180; d = [Math.cos(A), -Math.sin(A)]; x = [-d[1], d[0]]; }
      aim(az); for (j = 0; j < 9 && Math.max(cast(0, y0), cast(-0.03, y0), cast(-0.02, y0 - 0.05)) > 0.165; j++) aim(az += 6);
      for (i = 0; i <= N; i++) { var m = 0; for (j = -1; j <= 1; j++) m = Math.max(m, cast(j * 0.016, y0 + 0.02 - i * st)); last = Math.max(m, last - 0.10 * st); E.push(last); }
      var F = E.slice(); for (j = 0; j < 8; j++) F = F.map(function (v, i) { return Math.max(E[i], ((F[i - 1] || v) + 2 * v + (F[i + 1] || v)) / 4); });
      return function (u, v, off) { var q = Math.max(0, Math.min(N - 0.001, (0.02 - v) / st)), n = Math.floor(q), z = F[n] + (F[n + 1] - F[n]) * (q - n) + off - 2.2 * u * u; return [C[0] + d[0] * z + x[0] * u, y0 + v, d[1] * z + x[1] * u]; };
    };
    /** 髮箍路徑：平面往前傾 A（弧度），從頭頂往兩側到 ±END。at(f, w, off)：f＝角度（正＝角色左邊）、w＝往前方的寬度、off＝離頭髮的高度 */
    k.band = function (A, END, half) {
      var T0 = [Math.sin(A), Math.cos(A)], W = [Math.cos(A), -Math.sin(A)], P0 = [-0.008, 0.852], n = 72, R = [], i, j;
      for (i = 0; i <= n; i++) { var f = (i / n * 2 - 1) * END, m = 0; for (j = -1; j <= 1; j++) { var h = k.ray([P0[0] + W[0] * j * half + Math.cos(f) * T0[0] * 0.5, P0[1] + W[1] * j * half + Math.cos(f) * T0[1] * 0.5, -Math.sin(f) * 0.5], [-Math.cos(f) * T0[0], -Math.cos(f) * T0[1], Math.sin(f)]); m = Math.max(m, h ? 0.5 - h : 0.13); } R.push(Math.min(m, 0.182)); }
      for (j = 0; j < 14; j++) R = R.map(function (v, i) { return ((R[i - 1] || v) + 2 * v + (R[i + 1] || v)) / 4; });
      function at(f, w, off) { var q = (Math.max(-END, Math.min(END, f)) / END + 1) / 2 * n, i = Math.max(0, Math.min(n - 1, Math.floor(q))), e = R[i] + (R[i + 1] - R[i]) * (q - i) + off - 1.6 * w * w; return [P0[0] + W[0] * w + Math.cos(f) * T0[0] * e, P0[1] + W[1] * w + Math.cos(f) * T0[1] * e, -Math.sin(f) * e]; }
      function axes(f) { var a = at(f - 0.02, 0, 0), b = at(f + 0.02, 0, 0), x = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), y = new THREE.Vector3(-W[0], -W[1], 0), z = new THREE.Vector3().crossVectors(x, y).normalize(); return [x, y, z]; }
      return { at: at, up: [-Math.sin(0.16), Math.cos(0.16)],
        /** 貼著髮箍的座標：x＝往角色左、y＝往後、z＝朝外 */
        frame: function (f, w, off) { var X = axes(f), p = at(f, w, off); return new THREE.Matrix4().makeBasis(X[0], X[1], X[2]).setPosition(p[0], p[1], p[2]); },
        /** 立在髮箍上、面朝前方的座標：x＝往角色左、y＝朝外、z＝往前 */
        stand: function (f, w, off) { var X = axes(f), p = at(f, w, off); return new THREE.Matrix4().makeBasis(X[0], X[2], X[1].clone().negate()).setPosition(p[0], p[1], p[2]); },
        strip: function (mat, wide, thick) { k.sheet(mat, function (u, t) { var v = t * 2 - 1, d = Math.abs(u) * END; return at(u * END, v * wide * (1 - 0.35 * sm(END - 0.5, END, d)), -0.003 + (thick + 0.003) * Math.pow(Math.max(0, 1 - v * v), 0.35) - 0.026 * sm(END - 0.28, END, d)); }, 130, 12); } };
    };
    k.frame = function (az, el, roll) {
      var P = k.patch(az, el, 0, 0.018, 0.018), p = P(0, 0, 0), a = P(0.012, 0, 0), b = P(0, 0.012, 0), x = new THREE.Vector3(a[0] - p[0], a[1] - p[1], a[2] - p[2]).normalize(), y = new THREE.Vector3(b[0] - p[0], b[1] - p[1], b[2] - p[2]), z = new THREE.Vector3().crossVectors(x, y).normalize(); y.crossVectors(z, x);
      return new THREE.Matrix4().makeBasis(x, y, z).setPosition(p[0], p[1], p[2]).multiply(new THREE.Matrix4().makeRotationZ(roll || 0));
    };
  }
  function attach(THREE, rig, spec) {
    var sp = String(spec).split("."), id = sp[0], d = Object.prototype.hasOwnProperty.call(DEF, id) && DEF[id], head = rig.bones && rig.bones.Head, skin = (rig.meshes || []).filter(function (x) { return x.isSkinnedMesh; })[0]; if (!d || !head || !skin) return null;
    var hi = skin.skeleton.bones.indexOf(head), toHead = new THREE.Matrix4().copy(skin.skeleton.boneInverses[hi]).multiply(skin.bindMatrix), D = Math.PI / 180;
    var L = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(d.g ? 0 : d.tilt[0] * D, 0, d.g ? 0 : d.tilt[1] * D)); if (!d.g) L.setPosition(d.at[0], d.at[1], d.at[2]);   // 帽子座標 → 模型座標
    var Li = new THREE.Matrix4().copy(L).invert(), k = Kit(THREE), G = new THREE.Group(), mt = mats(THREE, d, +sp[1] || 0), sj = skin.geometry.attributes.skinIndex, sw = skin.geometry.attributes.skinWeight;
    function onHead(i) { var s = 0; ["X", "Y", "Z", "W"].forEach(function (c) { if (sj["get" + c](i) === hi) s += sw["get" + c](i); }); return s > 0.6; }
    if (d.g) { var back = new THREE.Matrix4().copy(toHead).invert(); surface(THREE, k, [{ g: skin.geometry, ok: onHead }].concat(head.children.filter(function (c) { return c.name === "HairStyle"; }).map(function (c) { return { g: c.geometry, m: back }; }))); }
    d.make(k);
    G.name = "Hat"; var B = new THREE.Matrix4().copy(toHead).multiply(L);
    k.parts.forEach(function (q) { q[1].applyMatrix4(B); var m = new THREE.Mesh(q[1], mt[q[0]]); m.name = q[0]; m.castShadow = true; G.add(m); });
    if (!d.g) {
      tuck(THREE, skin, Li, d, onHead);
      head.children.forEach(function (c) { if (c.name === "HairStyle") tuck(THREE, c, new THREE.Matrix4().copy(B).invert(), d); });
    }
    head.add(G);
    // 戴頭飾時法杖往下握一點，水晶才不會穿過帽簷（整支沿杖身下移，握法不變；六款一致）。短的主武器（古風學者的鑰匙）碰不到帽簷，不用移
    var st = rig.props && rig.props.staff; if (st && !st.userData.short) st.children.forEach(function (c) { if (!/^Prop_(grip|sleeve)/.test(c.name)) c.position.y -= STAFF; });
    return G;
  }
  var spec = ""; try { spec = new URLSearchParams(w.location.search).get("hat") || ""; } catch (e) {}
  function wear(THREE, rig, m) {
    var g = m && /^(earth|water|fire|wind|light|wiz|sage|biz|school|teach|sci|story|ball|yoga|swim|bp)-(boy|girl)$/.exec(m.kind || m.id), d = DEF[spec.split(".")[0]];
    if (!g || !spec || !d || (d.g === "f") !== (g[2] === "girl")) return null;   // 男女款各戴各的
    try { return attach(THREE, rig, spec); } catch (e) { console.error("頭飾載入失敗", e); return null; }
  }
  NS.Hats = { DEF: DEF, attach: attach, wear: wear, mats: mats };
})(window);
