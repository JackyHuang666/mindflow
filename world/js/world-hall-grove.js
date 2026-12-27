/*!
 * MFWorld Hall Grove — 室內森林工具：盤根樹幹、藤葉、蕨類、闊葉、苔石、發光蘑菇、水晶叢、小燈，2026-12-25
 *   var g = NS.hallGrove(ctx, { G, low, seed, ceil 天花高度 })；加完東西後呼叫 g.flush()，同一種東西合併成一次繪製。
 *   g.vine(點陣列, 粗細, { leaf, light, end })  一條藤（end＝末端粗細比例）
 *   g.tree(x, z, { s, up, tw, tops, crown, roots, rootLen, thin, leaf, light })  大樹：粗主幹扭轉往上，沿 tops 長成由粗到細、會分叉的長枝
 *     規則（使用者 2026-12-25）：樹幹是柱、樹枝是樑，要有自然的彎曲和粗細變化（不要做成呆板的直樑），每條枝的末端都要沒入天花或木框，不可以有懸空、插出來的短枝；相鄰的兩棵樹各自獨立，樹枝不可以相連，中間要留空隙。樹皮材質見 NS.hallBark
 *   g.fern／g.broad／g.rock／g.mush／g.coral(x, y, z, 大小)；g.put(種類, 幾何, 矩陣, 顏色) 合併單色件；g.sweep 弧形牆上的框
 *   單位公尺，座標＝G 的區域座標。目前由世界樹 1F（world-tree-hall-s.js）、2F（world-tree-hall2.js）使用。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld; if (!NS || !NS.util) return;
  var D = Math.PI / 180, TX = {};
  function leafCv(kind) {
    var c = document.createElement("canvas"); c.width = c.height = 128; var g = c.getContext("2d");
    if (kind === "ivy") { g.translate(64, 64); [[-24, -14, -0.9, 0.62], [24, -14, 0.9, 0.62], [-15, 22, -2.4, 0.5], [15, 22, 2.4, 0.5], [0, 4, 0, 1]].forEach(function (q) { g.save(); g.translate(q[0], q[1]); g.rotate(q[2]); g.scale(q[3], q[3]); var r = g.createLinearGradient(0, -50, 0, 40); r.addColorStop(0, "#8fbf4e"); r.addColorStop(1, "#3f7a2c"); g.fillStyle = r; g.beginPath(); g.moveTo(0, -56); g.quadraticCurveTo(34, -18, 24, 26); g.quadraticCurveTo(0, 46, -24, 26); g.quadraticCurveTo(-34, -18, 0, -56); g.fill(); g.restore(); }); }
    else if (kind === "fern") { g.strokeStyle = "#4f8a34"; g.lineWidth = 3; g.beginPath(); g.moveTo(64, 128); g.lineTo(64, 2); g.stroke(); for (var a = 0; a < 21; a++) { var y = 122 - a * 5.8, l = Math.sin(Math.min(1, (a + 3) / 9) * 1.57) * (1 - a / 23) * 58 + 3; [-1, 1].forEach(function (s) { var r = g.createLinearGradient(64, 0, 64 + s * l, 0); r.addColorStop(0, "#4c8a30"); r.addColorStop(1, "#9ed05c"); g.fillStyle = r; g.beginPath(); g.moveTo(64, y + 2.6); g.quadraticCurveTo(64 + s * l * 0.6, y + 1, 64 + s * l, y - 9); g.quadraticCurveTo(64 + s * l * 0.5, y - 6, 64, y - 2.4); g.fill(); }); } }
    else { var b = g.createLinearGradient(0, 0, 128, 0); b.addColorStop(0, "#2f6b2c"); b.addColorStop(0.5, "#6aa845"); b.addColorStop(1, "#2f6b2c"); g.fillStyle = b; g.beginPath(); g.moveTo(64, 2); g.quadraticCurveTo(116, 48, 88, 104); g.quadraticCurveTo(64, 130, 40, 104); g.quadraticCurveTo(12, 48, 64, 2); g.fill(); g.strokeStyle = "rgba(215,235,160,.8)"; g.lineWidth = 3; g.beginPath(); g.moveTo(64, 6); g.lineTo(64, 126); g.stroke(); }
    return c;
  }

  // 樹皮：順著枝幹流動的木筋與橫裂紋（程式產生，可平鋪；顏色主要由頂點色決定）。所有大廳共用一份
  var BARK = null;
  NS.hallBark = function (c, low) {
    if (BARK) return BARK; var THREE = c.THREE, W = low ? 128 : 256, H = low ? 256 : 512, q = NS.util.rng(57), P = [], i, x, y;
    for (i = 0; i < 4096; i++) P.push(q()); var vn = function (u, v, px, py, o) { var x0 = Math.floor(u), y0 = Math.floor(v), a = u - x0, b = v - y0, g = function (m, n) { return P[(((n % py + py) % py) * 67 + ((m % px + px) % px) * 13 + o * 311) & 4095]; }; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); return (g(x0, y0) * (1 - a) + g(x0 + 1, y0) * a) * (1 - b) + (g(x0, y0 + 1) * (1 - a) + g(x0 + 1, y0 + 1) * a) * b; };
    var h = new Float32Array(W * H); for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      var u = x / W, v = y / H, wp = (vn(u * 3, v * 4, 3, 4, 1) - 0.5) * 0.34 + (vn(u * 6, v * 9, 6, 9, 2) - 0.5) * 0.1, uu = u + wp;
      var r1 = 1 - Math.abs(2 * vn(uu * 7, v * 3, 7, 3, 3) - 1), r2 = 1 - Math.abs(2 * vn(uu * 17, v * 5, 17, 5, 4) - 1), fi = vn(uu * 52, v * 7, 52, 7, 5), cr = Math.pow(1 - Math.abs(2 * vn(u * 5 + wp * 3, v * 15 + vn(u * 9, v * 6, 9, 6, 7) * 1.6, 5, 15, 6) - 1), 16);
      h[y * W + x] = 0.95 - Math.pow(r1, 6) * 0.5 - Math.pow(r2, 4) * 0.24 - fi * 0.2 - cr * 0.2; }
    var mk = function (f) { var cv = document.createElement("canvas"); cv.width = W; cv.height = H; var g = cv.getContext("2d"), im = g.createImageData(W, H); for (y = 0; y < H; y++) for (x = 0; x < W; x++) { var o = f(x, y), k = (y * W + x) * 4; im.data[k] = o[0]; im.data[k + 1] = o[1]; im.data[k + 2] = o[2]; im.data[k + 3] = 255; } g.putImageData(im, 0, 0); var t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = c.aniso || 1; return t; }, at = function (x, y) { return h[((y + H) % H) * W + (x + W) % W]; };
    var map = mk(function (x, y) { var a = Math.max(0, Math.min(1, (at(x, y) - 0.05) / 0.85)); a = 0.27 + 0.73 * Math.pow(a, 1.1); return [255 * a, 255 * Math.pow(a, 1.12), 255 * Math.pow(a, 1.28)]; }); map.encoding = THREE.sRGBEncoding;
    var nor = mk(function (x, y) { var dx = (at(x - 1, y) - at(x + 1, y)) * 3.4, dy = (at(x, y - 1) - at(x, y + 1)) * 3.4, l = Math.sqrt(dx * dx + dy * dy + 1); return [(dx / l + 1) * 127.5, (-dy / l + 1) * 127.5, (1 / l + 1) * 127.5]; });
    BARK = new THREE.MeshStandardMaterial({ map: map, normalMap: nor, normalScale: new THREE.Vector2(1.5, 1.5), vertexColors: true, roughness: 0.62, metalness: 0, envMapIntensity: 0.35, emissiveMap: map, emissive: 0xffb464, emissiveIntensity: 0.34 });
    BARK.onBeforeCompile = function (sh) { sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n#ifdef USE_COLOR\n totalEmissiveRadiance *= vColor;\n#endif"); };   // 自發光也乘頂點色，縫隙才會真的暗
    return BARK;
  };

  NS.hallGrove = function (c, H) {
    var THREE = c.THREE, G = H.G, low = H.low, r = NS.util.rng(H.seed || 7), V3 = THREE.Vector3, M4 = THREE.Matrix4, dm = new THREE.Object3D(), nc = new THREE.Color();
    var tubes = [], ivy = [], ferns = [], broads = [], rocks = [], mushs = [], corals = [], fairy = [], halo = [], B = {};
    var A = { r: r }, NP = NS.hallPlants, plants = [];
    var tex = function (k) { if (!TX[k]) { TX[k] = new THREE.CanvasTexture(leafCv(k)); TX[k].encoding = THREE.sRGBEncoding; } return TX[k]; };
    var leafM = function (k, e) { return new THREE.MeshStandardMaterial({ map: tex(k), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8, envMapIntensity: 0.35, emissiveMap: tex(k), emissive: 0xffffff, emissiveIntensity: e }); };
    var inst = function (geo, mat, list, put, tint) { if (!list.length) return null; var im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach(function (q, n) { dm.position.set(0, 0, 0); dm.rotation.set(0, 0, 0, "YXZ"); dm.scale.set(1, 1, 1); put(q, n); dm.updateMatrix(); im.setMatrixAt(n, dm.matrix); if (tint) { var s = tint[0] + r() * tint[1]; nc.setRGB(s * (0.9 + r() * 0.25), s, s * (0.8 + r() * 0.25)); im.setColorAt(n, nc); } }); im.receiveShadow = true; im.frustumCulled = false; G.add(im); return im; };

    A.vine = function (pts, R, o) { tubes.push([new THREE.CatmullRomCurve3(pts), R, o || {}]); };
    var wob = function (p, k) { return new V3(p.x + (r() - 0.5) * k, p.y + (r() - 0.5) * k * 0.6, p.z + (r() - 0.5) * k); }, inR = function (p, m) { var q = Math.hypot(p.x, p.z); if (q > m) { p.x *= m / q; p.z *= m / q; } return p; };
    // 小分枝：從主枝長出來，繞一段再長回主枝——不留懸空的斷頭
    var forks = function (cu, R, t0, t1, n) { for (var k = 0; k < n; k++) { var a = t0 + (t1 - t0) * (k + r() * 0.8) / n, b = Math.min(1, a + 0.1 + r() * 0.16), p = cu.getPointAt(a), q = cu.getPointAt(b), T = cu.getTangentAt(a), s = r() < 0.5 ? 1 : -1, sd = new V3(-T.z, 0, T.x).normalize().multiplyScalar(s), of = 0.22 + r() * 0.34, up = r() * 0.42 - 0.1, pts;
      pts = [p, p.clone().lerp(q, 0.25).addScaledVector(sd, of).add(new V3(0, up, 0)), p.clone().lerp(q, 0.62).addScaledVector(sd, of * (0.7 + r() * 0.6)).add(new V3(0, up * 0.6 - 0.05, 0)), q];
      pts.forEach(function (v) { inR(v, 14.15); }); tubes.push([new THREE.CatmullRomCurve3(pts), Math.min(0.09, R * 0.42) * (0.65 + r() * 0.6), { prof: [[0, 1.25], [0.5, 0.75], [1, 0.8]], leaf: Math.round(5 + r() * 6), light: 2, rs: 6 }]); } };
    /* 大樹（撐住主結構的特殊造型）：深色樹心＋粗主幹，每股主幹都接一條長枝；沒有指定去處的主幹往上長，再順著天花彎過去、收細沒入。o＝{ s 整體大小, up 樹幹高, tw 扭轉方向, tops 每條長枝的路徑（終點要在天花或木框裡，不接別棵樹）, roots, leaf, light } */
    A.tree = function (x, z, o) {
      var S = o.s || 1, up = o.up || 4.4, tw = (o.tw || 1) * 0.3, ax = [x, z, up], j, y, k, tops = (o.tops || []).slice(), nU = o.crown == null ? 4 : o.crown, wa = function (y) { return S * (0.42 + 0.3 * Math.pow(Math.max(0, 1 - y / 1.5), 2) + 0.05 * Math.sin(y * 1.7 + x) + 0.22 * Math.pow(Math.max(0, y / up - 0.72) / 0.28, 2)); };
      for (j = 0; j < nU; j++) { var ua = j / nU * 6.2832 + 0.6 + r() * 0.5, Uf = function (d, y) { return inR(new V3(x + Math.cos(ua + y * 0.05) * S * d, y, z + Math.sin(ua + y * 0.05) * S * d), 14.1); }; var cL = S * (0.5 + r() * 0.4), cw = (r() - 0.5) * 0.9, Uc = function (d, y, t) { return inR(new V3(x + Math.cos(ua + cw * t) * (S * 0.8 + d), y, z + Math.sin(ua + cw * t) * (S * 0.8 + d)), 14.1); }; tops.push([Uf(0.5, up + (H.ceil - up) * 0.42), Uf(0.72, H.ceil - 0.5), Uc(cL * 0.3, H.ceil - 0.17, 0.4), Uc(cL * 0.65, H.ceil - 0.07, 0.75), Uc(cL, H.ceil + 0.03, 1)]); }
      var strand = function (a0, dir, bulge, y0, y1, amp) { var pts = [], w1 = r() * 6, w2 = r() * 6; for (var y = y0; y <= y1 + 0.01; y += 0.42) { var t = a0 + y * tw * dir + (Math.sin(y * 0.9 + w1) * amp + Math.sin(y * 2.1 + w2) * amp * 0.4) * Math.min(1, (y1 - y) / 1.5), s = wa(y) * bulge + Math.sin(y * 1.5 + w2) * 0.05 * S; pts.push(new V3(x + Math.cos(t) * s, y, z + Math.sin(t) * s)); } return pts; };
      var co = []; for (y = -0.1; y <= up + 0.3; y += 0.5) co.push(new V3(x + Math.sin(y) * 0.05, y, z + Math.cos(y * 1.3) * 0.05)); tubes.push([new THREE.CatmullRomCurve3(co), 0.44 * S, { core: 1, prof: [[0, 1.4], [0.2, 1], [0.8, 0.95], [1, 0.6]], ax: ax, rs: 10 }]);
      tops.forEach(function (tl, j) { var cr = j >= tops.length - nU, R = (0.2 + (j % 3 === 0 ? 0.075 : j % 3 === 1 ? 0.03 : 0) + r() * 0.03) * S * (cr ? 0.85 : 1), pts = strand(Math.atan2(tl[0].z - z, tl[0].x - x) - up * tw + (r() - 0.5) * 0.25, 1, 1, -0.15, up, 0.16), last = pts[pts.length - 1], f = tl[0];
        pts.push(new V3((last.x + f.x) / 2 + (r() - 0.5) * 0.2, last.y * 0.45 + f.y * 0.55, (last.z + f.z) / 2 + (r() - 0.5) * 0.2)); tl.forEach(function (p, m) { var e = m === tl.length - 1; pts.push(wob(p, e ? 0.05 : 0.2)); if (!e) { var nx = tl[m + 1]; pts.push(wob(new V3((p.x + nx.x) / 2, (p.y + nx.y) / 2 + (cr ? 0 : m % 2 ? -0.14 : 0.16), (p.z + nx.z) / 2), 0.26)); } });
        var cu = new THREE.CatmullRomCurve3(pts), tu = Math.min(0.9, up / cu.getLength()); tubes.push([cu, R, { ax: ax, ridge: 1, prof: [[0, 1.5], [tu * 0.25, 1.05], [tu, 0.92], [tu + (1 - tu) * 0.5, 0.62], [1, cr || o.thin || tl[tl.length - 1].y > H.ceil ? 0.1 : 0.26]], leaf: o.leaf == null ? 18 : o.leaf, leafFrom: tu * 0.7, light: o.light == null ? 26 : o.light, rs: low ? 7 : 13 }]);
        if (!cr) forks(cu, R * 0.75, tu + (1 - tu) * 0.1, 0.86, low ? 2 : 5); });
      for (j = 0; j < (low ? 4 : 9); j++) { var R2 = (0.06 + r() * 0.06) * S; tubes.push([new THREE.CatmullRomCurve3(strand(r() * 6.28, j % 2 ? -0.9 : 1.6, 1.2 + r() * 0.12, -0.15, up * (0.75 + r() * 0.3), 0.3)), R2, { ax: ax, ridge: 0.6, prof: [[0, 1.5], [0.3, 1], [1, 0.3]], leaf: j % 3 ? 0 : 8, light: 5, rs: low ? 5 : 8 }]); }   // 交錯的中根（貼著主幹收細）
      for (j = 0; j < (low ? 3 : 6); j++) tubes.push([new THREE.CatmullRomCurve3(strand(r() * 6.28, j % 2 ? -2.4 : 2.1, 1.4, -0.1, up * (0.65 + r() * 0.35), 0.4)), 0.03 * S, { ax: ax, prof: [[0, 1.4], [1, 0.5]], leaf: 12, light: 2, rs: 4, green: 0.35 }]);   // 細藤
      var nr = o.roots == null ? (low ? 7 : 11) : o.roots; for (j = 0; j < nr; j++) { var a = j / nr * 6.2832 + r() * 0.35, Ln = S * (0.6 + r() * 0.5) * (o.rootLen || 1), rp = [], bend = (r() - 0.5) * 1.0, h0 = S * (0.7 + r() * 0.5); for (k = 0; k <= 6; k++) { var t = k / 6, ds = wa(h0) * 0.75 + Ln * Math.pow(t, 0.88), aa = a + bend * t * t + Math.sin(t * 7 + j) * 0.06; rp.push(inR(new V3(x + Math.cos(aa) * ds, h0 * Math.pow(1 - t, 1.9) + 0.06 * S - t * t * 0.28, z + Math.sin(aa) * ds), 14.1)); }
        tubes.push([new THREE.CatmullRomCurve3(rp), (0.15 + r() * 0.06) * S, { ax: ax, ridge: 0.9, root: 1, prof: [[0, 0.9], [0.35, 1.05], [0.75, 0.75], [1, 0.5]], light: 3, rs: low ? 6 : 10 }]); }   // 柱腳盤根：末端沒入地面
    };
    A.fern = function (x, y, z, s) { var n = low ? 6 : 9, a = r() * 6.28; for (var j = 0; j < n; j++) ferns.push([x, y, z, a + j / n * 6.283 + r() * 0.4, s * (0.75 + r() * 0.45), (r() - 0.5) * 0.35]); if (NP) { ferns.length = 0; plants.push(["fern", x, y, z, s]); } };
    A.broad = function (x, y, z, s) { var n = low ? 6 : 11, a = r() * 6.28; for (var j = 0; j < n; j++) broads.push([x, y, z, a + j * 2.4, s * (0.7 + r() * 0.5), -0.25 + r() * 0.6]); if (NP) { broads.length = 0; plants.push(["broad", x, y, z, s]); } };
    /** 室內植栽（圖鑑植物，world-hall-plants.js）。plant 不動用亂數，新增的位置不會影響樹與藤的長相；上面 fern、broad 仍照舊取亂數，也是同樣原因 */
    A.plant = function (kind, x, y, z, s) { if (NP) plants.push([kind, x, y, z, s]); };
    /** 盆栽：盆口半徑 rt、盆高 hh（公尺） */
    A.pot = function (x, y, z, s, col, fern, rt, hh) { A[fern ? "fern" : "broad"](x, y + hh * 0.85, z, 0.27 * s); if (NP) plants[plants.length - 1] = ["pot", x, y, z, s, col, rt, hh]; else A.put("solid", new THREE.CylinderGeometry(rt, rt * 0.68, hh, 12), A.T(x, y + hh / 2, z), col); };
    A.rock = function (x, y, z, s) { rocks.push([x, y, z, s, r() * 6]); };
    A.mush = function (x, y, z, s) { for (var j = 0; j < (low ? 2 : 4); j++) { var a = r() * 6.28, d = j ? s * (0.3 + r() * 0.4) : 0; mushs.push([x + Math.cos(a) * d, y, z + Math.sin(a) * d, s * (j ? 0.4 + r() * 0.35 : 1), r()]); } halo.push(x, y + s * 0.8, z); };
    A.coral = function (x, y, z, s) { corals.push([x, y, z, s, r() * 6]); halo.push(x, y + s * 0.4, z); };
    A.put = function (kind, g, m, col) { var q = B[kind] || (B[kind] = { p: [], n: [], u: [], c: [] }), k; g = g.index ? g.toNonIndexed() : g.clone(); if (m) g.applyMatrix4(m); var a = g.attributes; for (k = 0; k < a.position.array.length; k++) { q.p.push(a.position.array[k]); q.n.push(a.normal.array[k]); } for (k = 0; k < a.uv.array.length; k++) q.u.push(a.uv.array[k]); if (col != null) { nc.set(col).convertSRGBToLinear(); for (k = 0; k < a.position.count; k++) q.c.push(nc.r, nc.g, nc.b); } };
    A.take = function (kind) { var q = B[kind], g = new THREE.BufferGeometry(); delete B[kind]; if (!q) return null; g.setAttribute("position", new THREE.Float32BufferAttribute(q.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(q.n, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(q.u, 2)); if (q.c.length) g.setAttribute("color", new THREE.Float32BufferAttribute(q.c, 3)); return g; };   // 取出合併好的幾何
    A.T = function (x, y, z, ry, rx, rz) { return new M4().makeRotationFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0, "YXZ")).setPosition(x, y, z); };
    A.mul = function (a, b) { return new M4().multiplyMatrices(a, b); };
    // 弧形牆上的圓角框：角度 d0～d1、高 y0～y1、圓角 rad、框寬 wd、突出 dp；open＝底部不封（落地）
    A.sweep = function (kind, d0, d1, y0, y1, rad, wd, dp, R, open, col) {
      var hw = (d1 - d0) / 2 * D * R, cd = (d0 + d1) / 2, P = [], n = low ? 4 : 9, seg = function (x0, ya, x1, yb, nx, ny) { var m = Math.max(1, Math.ceil(Math.hypot(x1 - x0, yb - ya) / 0.7)); for (var j = 0; j <= m; j++) P.push([x0 + (x1 - x0) * j / m, ya + (yb - ya) * j / m, nx, ny]); }, cor = function (cx, cy, a0) { for (var j = 1; j < n; j++) { var a = (a0 - j / n * 90) * D; P.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, Math.cos(a), Math.sin(a)]); } };
      seg(-hw, open ? y0 : y0 + rad, -hw, y1 - rad, -1, 0); cor(-hw + rad, y1 - rad, 180); seg(-hw + rad, y1, hw - rad, y1, 0, 1); cor(hw - rad, y1 - rad, 90); seg(hw, y1 - rad, hw, open ? y0 : y0 + rad, 1, 0); if (!open) { cor(hw - rad, y0 + rad, 0); seg(hw - rad, y0, -hw + rad, y0, 0, -1); cor(-hw + rad, y0 + rad, 270); P.push(P[0]); }
      var ps = [], uv = [], ix = [], pt = function (q, o, d) { var a = cd * D - (q[0] + q[2] * o) / R, rr = R - d; return [Math.sin(a) * rr, q[1] + q[3] * o, Math.cos(a) * rr]; }, L = 0;
      [[[0, 0], [0, dp]], [[0, dp], [wd, dp]], [[wd, dp], [wd, 0]]].forEach(function (f) { L = 0; P.forEach(function (q, j) { if (j) L += Math.hypot(q[0] - P[j - 1][0], q[1] - P[j - 1][1]); var b = ps.length / 3; f.forEach(function (e, k) { ps.push.apply(ps, pt(q, e[0], e[1])); uv.push(L * 0.4, k * 0.25); }); if (j < P.length - 1) ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }); });
      var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(ps, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); A.put(kind, g, null, col);
    };

    A.flush = function () {
      // 樹幹與藤：斷面有木筋起伏、沿長度變粗細；頂點色＝縫隙陰影、亮面、青苔。全部合成一個網格
      var P = [], C = [], U = [], X = [], seams = [], nm = new V3(), DK = [0.07, 0.03, 0.012], LT = [0.86, 0.5, 0.2], MO = [0.09, 0.16, 0.025];
      tubes.forEach(function (q, qi) {
        var o = q[2], Ln = q[0].getLength(), rs = o.rs || 5, thin = q[1] < 0.03, sg = Math.max(4, Math.round(Ln * (thin ? 3 : low ? 2 : 4.6))), F = q[0].computeFrenetFrames(sg, false), b = P.length / 3, pf = o.prof || [[0, 1], [1, o.end == null ? 0.6 : o.end]], rg = o.ridge || 0, f1 = qi * 1.7, f2 = qi * 2.9, un = Math.max(1, Math.round(q[1] * 6.28 / 0.62));
        var prof = function (t) { for (var k = 1; k < pf.length; k++) if (t <= pf[k][0]) { var a = (t - pf[k - 1][0]) / Math.max(1e-4, pf[k][0] - pf[k - 1][0]); a = a * a * (3 - 2 * a); return pf[k - 1][1] + (pf[k][1] - pf[k - 1][1]) * a; } return pf[pf.length - 1][1]; };
        for (var a = 0; a <= sg; a++) { var t = a / sg, l = t * Ln, p = q[0].getPointAt(t), R = q[1] * prof(t) * (1 + 0.09 * Math.sin(l * 2.1 + f1) + 0.06 * Math.sin(l * 4.7 + f2)), v0 = b + a * (rs + 1); seams.push(v0, v0 + rs);
          for (var k = 0; k <= rs; k++) { var kk = k % rs, th = kk / rs * 6.2832, w = rg * (0.15 * Math.sin(3 * th + f1 + l * 0.9) + 0.1 * Math.sin(5 * th + f2 - l * 1.3) + 0.06 * Math.sin(8 * th + l * 0.7)), Rk = R * (1 + w); nm.set(0, 0, 0).addScaledVector(F.normals[a], Math.cos(th)).addScaledVector(F.binormals[a], Math.sin(th));
            var x = p.x + nm.x * Rk, y = p.y + nm.y * Rk, z = p.z + nm.z * Rk; P.push(x, y, z); U.push(k / rs * un, l * 0.62 + qi * 0.37);
            var sh = 0.62 + nm.y * 0.3; if (o.ax) { var ox = p.x - o.ax[0], oz = p.z - o.ax[1], ol = Math.hypot(ox, oz) || 1, trunk = Math.max(0, Math.min(1, (o.ax[2] + 0.6 - y) / 1.2)), out = (nm.x * ox + nm.z * oz) / ol; sh = sh * (1 - trunk) + (0.1 + 0.9 * Math.pow(Math.max(0, out * 0.5 + 0.5), 1.7)) * trunk; } if (o.root) { sh = 0.3 + 0.62 * Math.max(0, nm.y * 0.6 + 0.4); }
            if (o.core) sh = 0.05; sh = Math.max(0.03, Math.min(1, sh * (1 + w * 2.6) * (0.9 + 0.2 * Math.sin(l * 1.3 + qi)) * (y < 0.25 && o.ax ? 0.55 + y * 1.8 : 1)));
            var ms = Math.max(0, Math.min(0.85, (nm.y * 1.5 - 0.25) * (0.5 + 0.8 * Math.sin(l * 1.9 + qi * 1.3)) + (o.root ? 0.18 : 0))) * (thin ? 0.4 : 0.75) + (o.green || 0); ms = o.core ? 0 : Math.min(0.9, ms);
            for (var c3 = 0; c3 < 3; c3++) C.push((DK[c3] + (LT[c3] - DK[c3]) * sh) * (1 - ms) + MO[c3] * (0.4 + sh) * ms);
            if (a < sg && k < rs) { var v = v0 + k; X.push(v, v + rs + 1, v + 1, v + 1, v + rs + 1, v + rs + 2); } } }
        var spot = function (n, from, cb) { for (var j = 0; j < n; j++) { var t = from + (1 - from) * (j + r()) / n, i = Math.min(sg, Math.round(t * sg)), p = q[0].getPointAt(Math.min(1, t)), an = r() * 6.283; nm.set(0, 0, 0).addScaledVector(F.normals[i], Math.cos(an)).addScaledVector(F.binormals[i], Math.sin(an)); if (o.ax && p.y < o.ax[2] && (nm.x * (p.x - o.ax[0]) + nm.z * (p.z - o.ax[1])) < 0) nm.negate(); if (Math.hypot(p.x, p.z) > 14.2 && nm.x * p.x + nm.z * p.z > 0) nm.negate(); cb(p, nm, q[1] * prof(t) + 0.04); } };
        spot(Math.round((o.leaf || 0) * (low ? 0.4 : 1)), o.tipLeaf ? 0.45 : o.leafFrom || 0, function (p, n, d) { ivy.push([p.x + n.x * d + (r() - 0.5) * 0.22, p.y + n.y * d + (r() - 0.5) * 0.08, p.z + n.z * d + (r() - 0.5) * 0.22, Math.atan2(n.x, n.z), 0.5 + r() * 0.6]); });
        spot(Math.round((o.light || 0) * (low ? 0.6 : 1)), 0, function (p, n, d) { fairy.push(p.x + n.x * d, p.y + n.y * d, p.z + n.z * d); }); });
      if (P.length) { var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); g.setIndex(X); g.computeVertexNormals(); var na = g.attributes.normal.array; for (var si = 0; si < seams.length; si += 2) for (var ax3 = 0; ax3 < 3; ax3++) { var i0 = seams[si] * 3 + ax3, i1 = seams[si + 1] * 3 + ax3; na[i0] = na[i1] = (na[i0] + na[i1]) / 2; } var tm = new THREE.Mesh(g, H.bark || NS.hallBark(c, low)); tm.receiveShadow = true; tm.name = "grove-bark"; G.add(tm); A.tris = X.length / 3; }
      var lg = new THREE.PlaneGeometry(0.25, 0.25); lg.translate(0, -0.05, 0.03); inst(lg, leafM("ivy", 0.14), ivy, function (q) { dm.position.set(q[0], q[1], q[2]); dm.rotation.set((r() - 0.5) * 1.1, q[3] + (r() - 0.5) * 1.2, (r() - 0.5) * 1.6, "YXZ"); dm.scale.setScalar(q[4]); }, [0.6, 0.5]);
      if (NP) NP(c, { G: G, low: low, theme: H.plants, list: plants });
      var fg = new THREE.PlaneGeometry(0.36, 1, 1, 5), fp = fg.attributes.position, i, t; for (i = 0; i < fp.count; i++) { t = fp.getY(i) + 0.5; fp.setXYZ(i, fp.getX(i), Math.sin(t * 1.75) * 0.62, t * 0.35 + t * t * 0.42); } fg.computeVertexNormals();
      inst(fg, leafM("fern", 0.16), ferns, function (q) { dm.position.set(q[0], q[1], q[2]); dm.rotation.set(q[5], q[3], 0, "YXZ"); dm.scale.setScalar(q[4]); }, [0.6, 0.45]);
      var bg = new THREE.PlaneGeometry(0.34, 1, 1, 4), bp = bg.attributes.position; for (i = 0; i < bp.count; i++) { t = bp.getY(i) + 0.5; bp.setXYZ(i, bp.getX(i), t * 0.85 - t * t * 0.12, t * 0.12 + t * t * 0.42); } bg.computeVertexNormals();
      inst(bg, leafM("broad", 0.12), broads, function (q) { dm.position.set(q[0], q[1], q[2]); dm.rotation.set(q[5], q[3], 0, "YXZ"); dm.scale.setScalar(q[4]); }, [0.6, 0.4]);
      var rg = new THREE.IcosahedronGeometry(0.5, low ? 1 : 2), rp = rg.attributes.position; for (i = 0; i < rp.count; i++) { var x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i), s = 1 + 0.16 * Math.sin(x * 7 + y * 3) + 0.13 * Math.sin(z * 8 - y * 5) + 0.06 * Math.sin(x * 17 + z * 13); rp.setXYZ(i, x * s, y * s * 0.78, z * s); } rg.computeVertexNormals();
      inst(rg, new THREE.MeshStandardMaterial({ color: 0x5b6a5a, roughness: 0.95, envMapIntensity: 0.3 }), rocks, function (q) { dm.position.set(q[0], q[1] + q[3] * 0.18, q[2]); dm.rotation.set(q[4], q[4] * 3, 0, "YXZ"); dm.scale.set(q[3], q[3] * 0.85, q[3]); }, [0.55, 0.5]);
      // 發光物：頂點色漸層、不受光
      var paint = function (g, f) { var p = g.attributes.position, a = []; for (var n = 0; n < p.count; n++) { var k = f(p.getX(n), p.getY(n), p.getZ(n)); nc.set(k[0]).lerp(new THREE.Color(k[1]), Math.max(0, Math.min(1, k[2]))).convertSRGBToLinear(); a.push(nc.r, nc.g, nc.b); } g.setAttribute("color", new THREE.Float32BufferAttribute(a, 3)); return g; };
      var stem = paint(new THREE.CylinderGeometry(0.035, 0.06, 0.9, 6, 3, true).translate(0, 0.45, 0), function (x, y) { return ["#1c6fc0", "#c8f6ff", y / 0.9]; }), cap = paint(new THREE.LatheGeometry([[0, 1.08], [0.13, 1.05], [0.26, 0.96], [0.33, 0.84], [0.31, 0.8], [0.18, 0.86], [0, 0.88]].map(function (q) { return new THREE.Vector2(q[0], q[1]); }), low ? 8 : 14), function (x, y, z) { return ["#1f86e0", "#a8f2ff", Math.pow(Math.hypot(x, z) / 0.33, 2)]; });
      A.put("_m", stem); var mc = Array.from(stem.toNonIndexed().attributes.color.array); A.put("_m", cap); mc = mc.concat(Array.from(cap.toNonIndexed().attributes.color.array)); var mg = A.take("_m"); mg.setAttribute("color", new THREE.Float32BufferAttribute(mc, 3));
      var glowM = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }); inst(mg, glowM, mushs, function (q) { dm.position.set(q[0], q[1], q[2]); dm.rotation.set((q[4] - 0.5) * 0.35, q[4] * 6, 0, "YXZ"); dm.scale.setScalar(q[3]); });
      var cc = [], n; for (n = 0; n < (low ? 9 : 17); n++) { var h = 0.45 + r() * 0.55, cg = paint(new THREE.ConeGeometry(0.05 + r() * 0.025, h, 5).translate(0, h / 2, 0), function (x, y) { return ["#0f63b8", "#dcfbff", Math.pow(Math.max(0, y / h), 1.4)]; }), ti = 0.15 + r() * 0.85, m = A.T(0, 0, 0, n * 2.4, ti); cc = cc.concat(Array.from(cg.toNonIndexed().attributes.color.array)); A.put("_c", cg, m); } var kg = A.take("_c"); kg.setAttribute("color", new THREE.Float32BufferAttribute(cc, 3));
      inst(kg, glowM, corals, function (q) { dm.position.set(q[0], q[1], q[2]); dm.rotation.set(0, q[4], 0); dm.scale.setScalar(q[3]); });
      var pts = function (list, size, col, op) { if (!list.length) return null; var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(list, 3)); var m = new THREE.PointsMaterial({ color: col, map: c.softDotTex ? c.softDotTex() : null, size: size, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }); G.add(new THREE.Points(g, m)); return m; };
      A.fairyM = pts(fairy, 0.11, 0xffd68a, 0.95); A.haloM = pts(halo, 1.7, 0x2f9bff, 0.3);
    };
    return A;
  };
})(window);
