/* 元素導師的眼飾（眼鏡）：用程式產生模型，掛在頭骨上，男女通用。
   網址 eye=<款式>（例 eye=round），由主畫面依「我的穿搭」帶進來；沒帶或不認得＝透明眼鏡（不戴）。
   座標＝角色模型座標（臉朝 +X、上 +Y、左右 Z）。加新款：在 DEF 加一筆，wardrobe.js 的 EYE 也要加，並重拍 wardrobe/img/r/g/
   用法：NS.Glasses.wear(THREE, rig, 模型設定 m) */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {};
  // 臉型對位（量自導師模型）：y 眼睛高度、x 鏡框最前緣、k 鏡面弧度、z 兩眼半距倍率
  var FIT = { m: { y: 0.800, x: 0.167, s: 1.0, ear: 0.024 }, f: { y: 0.812, x: 0.177, s: 1.0, ear: 0.020 } }, K = 2.6;
  var TAU = Math.PI * 2;

  function Kit(THREE, g, zoom) {
    var F = FIT[g], bag = {}, Z = zoom || [1, 1];   // Z：整副的左右、上下倍率（墨鏡鏡片略大）
    function V(x, y, z) { return new THREE.Vector3(x, y, z); }
    /** 鏡面座標：u＝左右（正＝角色左手邊）、v＝高低、d＝往前凸 */
    function face(u, v, d) { u *= Z[0]; v *= Z[1]; return V(F.x - K * u * u - 0.18 * Math.max(0, -v) + (d || 0), F.y + v * F.s, u * F.s); }
    function put(mat, P, N, C, I) { var b = bag[mat] = bag[mat] || { p: [], n: [], c: [], i: [] }, o = b.p.length / 3; P.forEach(function (q) { b.p.push(q.x, q.y, q.z); }); N.forEach(function (q) { b.n.push(q.x, q.y, q.z); }); C.forEach(function (q) { b.c.push(q[0], q[1], q[2]); }); I.forEach(function (q) { b.i.push(q + o); }); }
    function lin(h) { var c = new THREE.Color(h); if (c.convertSRGBToLinear) c.convertSRGBToLinear(); return [c.r, c.g, c.b]; }
    /** 沿路徑的管子。rad(t)→[朝外半徑, 上下半徑]；col(t, a)→色碼 */
    function tube(mat, pts, rad, col, closed, seg, out) {
      var n = pts.length, P = [], N = [], C = [], I = [], i, j; seg = seg || 10;
      for (i = 0; i < n; i++) {
        var a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], t = b.clone().sub(a).normalize(), o = out ? out(i / n, pts[i]) : V(1, 0, 0);
        var e1 = o.clone().addScaledVector(t, -o.dot(t)).normalize(), e2 = t.clone().cross(e1), r = rad(i / (closed ? n : n - 1));
        for (j = 0; j < seg; j++) { var q = j / seg * TAU, c = Math.cos(q), s = Math.sin(q); P.push(pts[i].clone().addScaledVector(e1, c * r[0]).addScaledVector(e2, s * r[1])); N.push(e1.clone().multiplyScalar(c / r[0]).addScaledVector(e2, s / r[1]).normalize()); C.push(lin(col(i / n, q))); }
      }
      var m = closed ? n : n - 1;
      for (i = 0; i < m; i++) for (j = 0; j < seg; j++) { var A = i * seg + j, B = i * seg + (j + 1) % seg, D = ((i + 1) % n) * seg + j, E = ((i + 1) % n) * seg + (j + 1) % seg; I.push(A, D, B, B, D, E); }
      if (!closed) [0, n - 1].forEach(function (k) { var o = P.length, t = (k ? pts[k].clone().sub(pts[k - 1]) : pts[0].clone().sub(pts[1])).normalize(); P.push(pts[k].clone().addScaledVector(t, rad(k ? 1 : 0)[1] * 0.5)); N.push(t); C.push(C[k * seg]); for (var j = 0; j < seg; j++) { var a = k * seg + j, b = k * seg + (j + 1) % seg; if (k) I.push(a, o, b); else I.push(a, b, o); } });
      put(mat, P, N, C, I);
    }
    function path(list, n) { return new THREE.CatmullRomCurve3(list, false, "centripetal").getPoints(n); }
    /** 鏡片：外框點往中心收成扇形，多一圈讓弧面平順 */
    function lens(mat, pts, col, fit) {
      var c = V(0, 0, 0), n = pts.length; pts.forEach(function (q) { c.add(q); }); c.multiplyScalar(1 / n); c.x += 0.003;
      fit = fit || 0.985; var P = [], N = [], C = [], I = [], R = [fit, fit * 0.66, fit * 0.33]; R.forEach(function (r) { pts.forEach(function (q) { var p = c.clone().lerp(q, r); p.x = c.x + (q.x - c.x) * r * r; P.push(p); N.push(V(1, (p.y - c.y) * 5, (p.z - c.z) * 5 + (c.z > 0 ? 0.25 : -0.25)).normalize()); C.push(lin(col(p.y, p.z))); }); }); P.push(c); N.push(V(1, 0, c.z > 0 ? 0.25 : -0.25).normalize()); C.push(lin(col(c.y, c.z)));
      for (var k = 0; k < 2; k++) for (var i = 0; i < n; i++) { var j = (i + 1) % n; I.push(k * n + i, k * n + j, (k + 1) * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i); }
      for (i = 0; i < n; i++) I.push(2 * n + i, 2 * n + (i + 1) % n, 3 * n); put(mat, P, N, C, I);
    }
    /** 小珠子（八面體壓扁） */
    function bead(mat, c, rx, ry, h, twist) {
      var g = new THREE.OctahedronGeometry(1, 1), p = g.attributes.position, P = [], N = [], C = [], I = [], q = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0); for (var i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); q.multiplyScalar(1 / Math.pow(Math.abs(q.x) + Math.abs(q.y) + Math.abs(q.z), 0.55)); var nn = q.clone(); q.set(q.x * rx, q.y * ry, q.z * rx * 0.62); nn.set(nn.x / rx, nn.y / ry, nn.z / rx / 0.62).normalize(); q.applyAxisAngle(Y, twist); nn.applyAxisAngle(Y, twist); P.push(q.clone().add(c)); N.push(nn); C.push(lin(h)); I.push(i); } put(mat, P, N, C, I);
    }
    /** 鏡腳：鉸鏈往後直直走到耳朵上方，再往耳後彎 */
    function arms(mat, u, v, rad, col) { [1, -1].forEach(function (s) { var a = face(u, v, 0), L = [], z0 = a.z, y1 = F.y + F.ear, i; for (i = 0; i <= 8; i++) { var t = i / 8; L.push(V(a.x + (0.022 - a.x) * t, a.y + (y1 - a.y) * t, s * (z0 + (0.1355 - z0) * Math.pow(t, 0.62)))); } L.push(V(0.004, y1 - 0.003, s * 0.137), V(-0.010, y1 - 0.016, s * 0.136), V(-0.018, y1 - 0.036, s * 0.137)); tube(mat, path(L, 44), rad, col, false, 8, function () { return V(0, 0, s); }); }); }
    function build(mats) {
      var G = new THREE.Group(); Object.keys(bag).forEach(function (k) { var b = bag[k], g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(b.c, 3)); g.setIndex(b.i); var m = new THREE.Mesh(g, mats[k]); m.name = "Glasses_" + k; if (mats[k].transparent) m.renderOrder = 3; else m.castShadow = true; G.add(m); }); return G;
    }
    return { F: F, V: V, face: face, tube: tube, path: path, lens: lens, bead: bead, arms: arms, build: build };
  }
  /** 封閉外框：f(角度)→[u,v]，s＝左右 */
  function ring(k, f, s, n) { var o = []; for (var i = 0; i < n; i++) { var q = f(i / n * TAU); o.push(k.face(s * q[0], q[1], 0)); } if (s < 0) o.reverse(); return o; }

  function mix(a, b, t) { var r = 0; [16, 8, 0].forEach(function (q) { r |= Math.round((a >> q & 255) * (1 - t) + (b >> q & 255) * t) << q; }); return r; }

  var DEF = {
    // 遊戲原有的圓框（男生設定圖）：細金屬圓框、透明鏡片
    round: { zh: "圓框眼鏡", make: function (k) {
      var c = 0x8d7668, col = function () { return c; }, f = function (a) { return [0.047 + 0.0365 * Math.cos(a), -0.001 + 0.0365 * Math.sin(a)]; };
      [1, -1].forEach(function (s) { var r = ring(k, f, s, 56); k.tube("metal", r, function () { return [0.0021, 0.0021]; }, col, true, 8); k.lens("clear", r, function () { return 0xffffff; }); });
      k.tube("metal", k.path([k.face(0.0125, 0.012, 0), k.face(0.006, 0.0165, 0.002), k.face(0, 0.0178, 0.003), k.face(-0.006, 0.0165, 0.002), k.face(-0.0125, 0.012, 0)], 14), function () { return [0.0021, 0.0021]; }, col, false, 8);
      k.arms("metal", 0.0825, 0.006, function () { return [0.0019, 0.0021]; }, col);
    } },
    // 復古眉框：深色上框、金屬細邊
    brow: { zh: "復古眉框眼鏡", make: function (k) {
      var gold = 0xd9b878, dark = 0x3a2a24, g = function () { return gold; }, d = function () { return dark; };
      var f = function (a) { var c = Math.cos(a), s = Math.sin(a), e = 0.62, x = Math.sign(c) * Math.pow(Math.abs(c), e), y = Math.sign(s) * Math.pow(Math.abs(s), e); return [0.0475 + (0.0375 - 0.004 * Math.max(0, -y)) * x, -0.001 + 0.031 * y]; };
      [1, -1].forEach(function (s) {
        var r = ring(k, f, s, 64); k.tube("metal", r, function () { return [0.0016, 0.0016]; }, g, true, 8); k.lens("clear", r, function () { return 0xffffff; });
        var b = [], n = 30; for (var i = 0; i <= n; i++) { var a = 0.42 + (Math.PI - 0.62) * i / n, q = f(a), e = Math.max(0, 1 - i / 5); b.push(k.face(s * (q[0] + 0.0085 * e), q[1] + 0.0012 + 0.0045 * e, 0.0006)); }
        k.tube("frame", b, function (t) { var h = t < 0.12 ? 0.0052 + 0.018 * t : 0.0074 - 0.0050 * Math.pow((t - 0.12) / 0.88, 1.6); return [0.0040, h]; }, d, false, 14);
        [0.0815].forEach(function (u) { k.bead("metal", k.face(s * u, 0.0265, 0.0044), 0.0030, 0.0018, gold, 0); });
      });
      k.tube("metal", k.path([k.face(0.0135, 0.014, 0), k.face(0, 0.0185, 0.003), k.face(-0.0135, 0.014, 0)], 12), function () { return [0.002, 0.0022]; }, g, false, 8);
      k.arms("frame", 0.0895, 0.0262, function (t) { return [0.0024, 0.0046 - 0.0018 * Math.min(1, t * 1.6)]; }, d);
    } },
    // 飛行員墨鏡：玫瑰金細框、酒紅漸層鏡片、雙鼻樑
    aviator: { zh: "飛行員墨鏡", zoom: [1.06, 1.12], make: function (k) {
      var c = 0xd9a58c, col = function () { return c; }, r1 = function () { return [0.0018, 0.0018]; };
      var f = function (a) { var x = Math.cos(a), y = Math.sin(a), top = Math.sign(y) * Math.pow(Math.abs(y), y > 0 ? 0.72 : 1); return [0.0500 + (0.0420 - 0.0040 * Math.max(0, -y)) * Math.sign(x) * Math.pow(Math.abs(x), 0.88) + 0.0055 * Math.max(0, -y), 0.002 + (y > 0 ? 0.0270 : 0.0430) * top + (x < 0 && y > 0 ? 0.0010 * -x : 0)]; };
      [1, -1].forEach(function (s) { var r = ring(k, f, s, 64); k.tube("metal", r, r1, col, true, 8); k.lens("dark", r, function (y) { var t = Math.min(1, Math.max(0, (y - k.F.y + 0.036) / 0.062)); return mix(0x8a4a42, 0x2c1213, t); }); });
      k.tube("metal", k.path([k.face(0.028, 0.0275, 0.0005), k.face(0, 0.0275, 0.002), k.face(-0.028, 0.0275, 0.0005)], 12), r1, col, false, 8);
      k.tube("metal", k.path([k.face(0.0100, 0.008, 0), k.face(0, 0.0120, 0.003), k.face(-0.0100, 0.008, 0)], 12), r1, col, false, 8);
      k.arms("metal", 0.0905, 0.0120, function () { return [0.0018, 0.0020]; }, col);
    } },
    // 玳瑁大圓框：琥珀色粗框、透明鏡片
    tortoise: { zh: "玳瑁大圓框眼鏡", make: function (k) {
      var col = function (t, a) { var h = Math.cos(a || 0), q = Math.sin(t * TAU * 4 + 0.6 + 0.35 * h) + 0.75 * Math.sin(t * TAU * 7 + 2.1 - 0.5 * h) + 0.3 * h; return mix(0xe09a3c, 0x7a3813, Math.min(1, Math.max(0, q * 0.75 + 0.18))); };
      var f = function (a) { return [0.0500 + 0.0400 * Math.cos(a), -0.001 + 0.0400 * Math.sin(a)]; };
      [1, -1].forEach(function (s) { var r = ring(k, f, s, 80); k.tube("frame", r, function () { return [0.0040, 0.0050]; }, col, true, 12); k.lens("clear", r, function () { return 0xffffff; }, 0.93); });
      k.tube("frame", k.path([k.face(0.0125, 0.0095, 0), k.face(0, 0.0135, 0.003), k.face(-0.0125, 0.0095, 0)], 14), function () { return [0.0034, 0.0042]; }, col, false, 10);
      k.arms("frame", 0.0905, 0.0060, function (t) { return [0.0024, 0.0040 - 0.0012 * t]; }, col);
    } },
    // 運動墨鏡：包覆式灰色鏡面、黑框、螢光綠內側
    sport: { zh: "運動墨鏡", zoom: [1.06, 1.12], make: function (k) {
      var K1 = function () { return 0x25262a; }, f = function (a) {   // 上緣平、外角收尖、下緣往外上收
        var P = [[0.0085, 0.0150], [0.0300, 0.0195], [0.0600, 0.0210], [0.0880, 0.0220], [0.0925, 0.0130], [0.0890, -0.0080], [0.0720, -0.0275], [0.0460, -0.0350], [0.0265, -0.0310], [0.0165, -0.0150], [0.0110, 0.0030]], t = a / TAU * P.length, i = Math.floor(t) % P.length, u = t - Math.floor(t), p = function (q) { return P[(i + q + P.length) % P.length]; };
        return [0, 1].map(function (c) { var a0 = p(-1)[c], b = p(0)[c], d = p(1)[c], e = p(2)[c]; return 0.5 * (2 * b + (d - a0) * u + (2 * a0 - 5 * b + 4 * d - e) * u * u + (3 * b - a0 - 3 * d + e) * u * u * u); }); };
      [1, -1].forEach(function (s) {
        var r = ring(k, f, s, 88); k.lens("mirror", r, function (y) { var t = Math.min(1, Math.max(0, (y - k.F.y + 0.034) / 0.056)); return mix(0xc9cecf, 0x4d5257, t); });
        var L = [[0.0180, -0.0200], [0.0115, 0.0030], [0.0100, 0.0150], [0.0300, 0.0200], [0.0600, 0.0218], [0.0880, 0.0225], [0.0945, 0.0190]].map(function (q) { return k.face(s * q[0], q[1], 0.0012); }); k.tube("frame", k.path(L, 48), function (t) { return [0.0034, 0.0022 + 0.0026 * Math.min(1, t * 2.2)]; }, K1, false, 10);
      });
      k.tube("frame", k.path([k.face(0.0125, 0.0140, 0.001), k.face(0, 0.0125, 0.004), k.face(-0.0125, 0.0140, 0.001)], 12), function () { return [0.0036, 0.0050]; }, K1, false, 10);
      k.arms("frame", 0.0930, 0.0185, function (t) { return [0.0028, 0.0072 - 0.0034 * t]; }, function (t) { return t > 0.62 ? 0xa5d63a : 0x25262a; });
    } },
    // 無框眼鏡：銀色細鏡腳、只有鏡片邊緣反光
    rimless: { zh: "無框眼鏡", make: function (k) {
      var c = 0xd5dbe2, col = function () { return c; }, w1 = function () { return 0xffffff; }, f = function (a) { var x = Math.cos(a), y = Math.sin(a); return [0.0460 + 0.0325 * Math.sign(x) * Math.pow(Math.abs(x), 0.70), -0.003 + 0.0240 * Math.sign(y) * Math.pow(Math.abs(y), 0.70)]; };
      [1, -1].forEach(function (s) { var r = ring(k, f, s, 64); k.lens("clear2", r, w1); k.tube("edge", r, function () { return [0.0010, 0.0010]; }, w1, true, 6); [[0.0160, 0.0060], [0.0765, 0.0085]].forEach(function (q) { k.bead("metal", k.face(s * q[0], q[1], 0.0022), 0.0022, 0.0022, c, 0); }); });
      k.tube("metal", k.path([k.face(0.0165, 0.0060, 0.001), k.face(0.007, 0.0105, 0.003), k.face(0, 0.0112, 0.004), k.face(-0.007, 0.0105, 0.003), k.face(-0.0165, 0.0060, 0.001)], 18), function () { return [0.0016, 0.0016]; }, col, false, 8);
      k.arms("metal", 0.0775, 0.0085, function () { return [0.0016, 0.0018]; }, col);
    } },
    // 貓眼墨鏡：深棕粗框、外角上揚
    cat: { zh: "貓眼墨鏡", zoom: [1.06, 1.12], make: function (k) {
      var col = function () { return 0x34231d; }, P = [[0.0920, 0.0300], [0.0700, 0.0225], [0.0460, 0.0185], [0.0250, 0.0145], [0.0130, 0.0070], [0.0130, -0.0070], [0.0225, -0.0240], [0.0430, -0.0315], [0.0650, -0.0265], [0.0800, -0.0090], [0.0880, 0.0130]];
      var f = function (a) { var t = a / TAU * P.length, i = Math.floor(t) % P.length, u = t - Math.floor(t), p = function (q) { return P[(i + q + P.length) % P.length]; }; return [0, 1].map(function (c) { var a0 = p(-1)[c], b = p(0)[c], d = p(1)[c], e = p(2)[c]; return 0.5 * (2 * b + (d - a0) * u + (2 * a0 - 5 * b + 4 * d - e) * u * u + (3 * b - a0 - 3 * d + e) * u * u * u); }); };
      [1, -1].forEach(function (s) { var r = ring(k, f, s, 88); k.tube("frame", r, function (t) { if (s < 0) t = 1 - t; var q = Math.min(t, 1 - t); return [0.0036, 0.0058 + 0.0036 * Math.exp(-Math.pow(q / 0.07, 2)) + 0.0010 * Math.exp(-Math.pow((t - 0.2) / 0.12, 2))]; }, col, true, 12); k.lens("dark", r, function (y) { var t = Math.min(1, Math.max(0, (y - k.F.y + 0.028) / 0.050)); return mix(0x8b8280, 0x4a4342, t); }, 0.90); });
      k.tube("frame", k.path([k.face(0.0125, 0.0040, 0), k.face(0, 0.0075, 0.003), k.face(-0.0125, 0.0040, 0)], 12), function () { return [0.0036, 0.0056]; }, col, false, 10);
      k.arms("frame", 0.0925, 0.0250, function (t) { return [0.0028, 0.0070 - 0.0032 * t]; }, col);
    } }
  };
  function mats(THREE) {
    var P = THREE.MeshPhysicalMaterial;
    return {
      metal: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.45, roughness: 0.32 }),
      frame: new P({ vertexColors: true, metalness: 0, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.2 }),
      dark: new P({ vertexColors: true, transparent: true, opacity: 0.80, roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06, depthWrite: false, side: THREE.DoubleSide }),
      mirror: new P({ vertexColors: true, transparent: true, opacity: 0.96, roughness: 0.18, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05, depthWrite: false, side: THREE.DoubleSide }),
      clear2: new P({ vertexColors: true, transparent: true, opacity: 0.17, roughness: 0.05, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, depthWrite: false, side: THREE.DoubleSide }),
      edge: new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.45, roughness: 0.2, metalness: 0, depthWrite: false }),
      clear: new P({ vertexColors: true, transparent: true, opacity: 0.10, roughness: 0.05, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, depthWrite: false, side: THREE.DoubleSide })
    };
  }
  function attach(THREE, rig, id, g) {
    var d = DEF[id], head = rig.bones && rig.bones.Head, skin = (rig.meshes || []).filter(function (x) { return x.isSkinnedMesh; })[0]; if (!d || !head || !skin) return null;
    var k = Kit(THREE, g, d.zoom); d.make(k); var G = k.build(mats(THREE)), M = new THREE.Matrix4().copy(skin.skeleton.boneInverses[skin.skeleton.bones.indexOf(head)]).multiply(skin.bindMatrix);
    G.name = "Glasses"; G.children.forEach(function (m) { m.geometry.applyMatrix4(M); }); head.add(G); return G;
  }
  var spec = ""; try { spec = new URLSearchParams(w.location.search).get("eye") || ""; } catch (e) {}
  function wear(THREE, rig, m) {
    var k = m && /^(earth|water|fire|wind|light|wiz|sage|biz|school|teach|sci|story|ball|yoga|swim|bp)-(boy|girl)$/.exec(m.kind || m.id); if (!k || !Object.prototype.hasOwnProperty.call(DEF, spec)) return null;
    try { return attach(THREE, rig, spec, k[2] === "girl" ? "f" : "m"); } catch (e) { console.error("眼鏡載入失敗", e); return null; }
  }
  NS.Glasses = { DEF: DEF, attach: attach, wear: wear };
})(window);
