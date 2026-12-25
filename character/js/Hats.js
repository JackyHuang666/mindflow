/* 元素導師的頭飾（男生）：用程式產生模型，掛在頭骨上。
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
      return add(mat, P, I);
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

  /** 草編紋路：人字斜紋小圖，重複貼 */
  function weave(THREE) {
    var c = document.createElement("canvas"), x = c.getContext("2d"), i, j; c.width = c.height = 64; x.fillStyle = "#c9b99c"; x.fillRect(0, 0, 64, 64); x.lineCap = "round"; x.lineWidth = 5.4;
    for (j = 0; j < 2; j++) for (i = -4; i < 12; i++) { x.save(); x.beginPath(); x.rect(j * 32, 0, 32, 64); x.clip(); x.strokeStyle = i % 2 ? "#ffffff" : "#efe4cf"; x.beginPath(); var y = i * 8; if (j) { x.moveTo(32, y + 24); x.lineTo(64, y); } else { x.moveTo(0, y); x.lineTo(32, y + 24); } x.stroke(); x.restore(); }
    var t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(30, 10); t.anisotropy = 4; if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding; return t;
  }
  function mats(THREE, d, n) {
    function lin(h) { var c = new THREE.Color(h); return c.convertSRGBToLinear ? c.convertSRGBToLinear() : c; }
    var o = {}, tx = null, cs = Object.assign({}, d.col, d.alt[n] || {}); Object.keys(cs).forEach(function (k) { o[k] = new THREE.MeshStandardMaterial({ color: lin(cs[k]), roughness: k === "gold" ? 0.35 : k === "band" || k === "rim" ? 0.55 : d.rough || 0.85, metalness: k === "gold" ? 0.6 : 0, side: THREE.DoubleSide }); });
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
  function attach(THREE, rig, spec) {
    var sp = String(spec).split("."), id = sp[0], d = Object.prototype.hasOwnProperty.call(DEF, id) && DEF[id], head = rig.bones && rig.bones.Head, skin = (rig.meshes || []).filter(function (x) { return x.isSkinnedMesh; })[0]; if (!d || !head || !skin) return null;
    var hi = skin.skeleton.bones.indexOf(head), toHead = new THREE.Matrix4().copy(skin.skeleton.boneInverses[hi]).multiply(skin.bindMatrix), D = Math.PI / 180;
    var L = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(d.tilt[0] * D, 0, d.tilt[1] * D)).setPosition(d.at[0], d.at[1], d.at[2]);   // 帽子座標 → 模型座標
    var Li = new THREE.Matrix4().copy(L).invert(), k = Kit(THREE), G = new THREE.Group(), mt = mats(THREE, d, +sp[1] || 0); d.make(k);
    G.name = "Hat"; var B = new THREE.Matrix4().copy(toHead).multiply(L);
    k.parts.forEach(function (q) { q[1].applyMatrix4(B); var m = new THREE.Mesh(q[1], mt[q[0]]); m.name = q[0]; m.castShadow = true; G.add(m); });
    var sj = skin.geometry.attributes.skinIndex, sw = skin.geometry.attributes.skinWeight;
    tuck(THREE, skin, Li, d, function (i) { var s = 0; ["X", "Y", "Z", "W"].forEach(function (c) { if (sj["get" + c](i) === hi) s += sw["get" + c](i); }); return s > 0.6; });
    head.children.forEach(function (c) { if (c.name === "HairStyle") tuck(THREE, c, new THREE.Matrix4().copy(B).invert(), d); });
    head.add(G);
    // 戴頭飾時法杖往下握一點，水晶才不會穿過帽簷（整支沿杖身下移，握法不變；六款一致）
    var st = rig.props && rig.props.staff; if (st) st.children.forEach(function (c) { if (!/^Prop_(grip|sleeve)/.test(c.name)) c.position.y -= STAFF; });
    return G;
  }
  var spec = ""; try { spec = new URLSearchParams(w.location.search).get("hat") || ""; } catch (e) {}
  function wear(THREE, rig, m) {
    if (!m || !/^(earth|water|fire|wind|light)-boy$/.test(m.id) || !spec) return null;
    try { return attach(THREE, rig, spec); } catch (e) { console.error("頭飾載入失敗", e); return null; }
  }
  NS.Hats = { DEF: DEF, attach: attach, wear: wear };
})(window);
