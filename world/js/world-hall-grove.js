/*!
 * MFWorld Hall Grove — 室內森林工具：盤根樹幹、藤葉、蕨類、闊葉、苔石、發光蘑菇、水晶叢、小燈，2026-12-25
 *   var g = NS.hallGrove(ctx, { G, low, seed, bark })；加完東西後呼叫 g.flush()，同一種東西合併成一次繪製。
 *   g.vine(點陣列, 粗細, { leaf, light, end })  一條藤或枝（end＝末端粗細比例）
 *   g.tree(x, z, { n, foot, waist, up, tw, tops })  大樹：n 股樹根往上扭轉，再沿 tops（每股的後段路徑）散開
 *   g.fern／g.broad／g.rock／g.mush／g.coral(x, y, z, 大小)；g.put(種類, 幾何, 矩陣, 顏色) 合併單色件；g.sweep 弧形牆上的框
 *   單位公尺，座標＝G 的區域座標。目前由世界樹 1F（world-tree-hall-s.js）使用。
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

  NS.hallGrove = function (c, H) {
    var THREE = c.THREE, G = H.G, low = H.low, r = NS.util.rng(H.seed || 7), V3 = THREE.Vector3, M4 = THREE.Matrix4, dm = new THREE.Object3D(), nc = new THREE.Color();
    var tubes = [], ivy = [], ferns = [], broads = [], rocks = [], mushs = [], corals = [], fairy = [], halo = [], B = {};
    var A = { r: r };
    var tex = function (k) { if (!TX[k]) { TX[k] = new THREE.CanvasTexture(leafCv(k)); TX[k].encoding = THREE.sRGBEncoding; } return TX[k]; };
    var leafM = function (k, e) { return new THREE.MeshStandardMaterial({ map: tex(k), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8, envMapIntensity: 0.35, emissiveMap: tex(k), emissive: 0xffffff, emissiveIntensity: e }); };
    var inst = function (geo, mat, list, put, tint) { if (!list.length) return null; var im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach(function (q, n) { dm.position.set(0, 0, 0); dm.rotation.set(0, 0, 0, "YXZ"); dm.scale.set(1, 1, 1); put(q, n); dm.updateMatrix(); im.setMatrixAt(n, dm.matrix); if (tint) { var s = tint[0] + r() * tint[1]; nc.setRGB(s * (0.9 + r() * 0.25), s, s * (0.8 + r() * 0.25)); im.setColorAt(n, nc); } }); im.receiveShadow = true; im.frustumCulled = false; G.add(im); return im; };

    A.vine = function (pts, R, o) { o = o || {}; tubes.push([new THREE.CatmullRomCurve3(pts), R, o]); };
    A.tree = function (x, z, o) {
      var n = low ? Math.ceil(o.n * 0.65) : o.n, up = o.up || 5, tw = (o.tw || 1) * 0.34, waist = o.waist || 0.5, foot = o.foot || 0.9;
      for (var j = 0; j < n; j++) { var pts = [], a0 = j / n * 6.2832 + r() * 0.3, f = foot * (0.7 + r() * 0.5), wv = r() * 6;
        for (var y = 0; y <= up + 0.01; y += 0.5) { var k = Math.max(0, 1 - y / 1.7), s = waist * (0.75 + (j % 3) * 0.16) + f * k * k + Math.max(0, y - up * 0.7) * 0.12, t = a0 + y * tw * (j % 4 === 3 ? -0.8 : 1) + Math.sin(y * 1.1 + wv) * 0.12; pts.push(new V3(x + Math.cos(t) * s, y === 0 ? -0.08 : y, z + Math.sin(t) * s)); }
        var tail = o.tops && o.tops[j % o.tops.length]; if (tail) tail.forEach(function (p, m) { var e = m === tail.length - 1 ? 0.12 : 0.35; pts.push(new V3(p.x + (r() - 0.5) * e, p.y + (r() - 0.5) * e * 0.6, p.z + (r() - 0.5) * e)); });
        tubes.push([new THREE.CatmullRomCurve3(pts), (o.R || 0.15) * (0.8 + r() * 0.5), { leaf: o.leaf == null ? 22 : o.leaf, light: o.light == null ? 12 : o.light, end: 0.36 }]); }
    };
    A.fern = function (x, y, z, s) { var n = low ? 6 : 9, a = r() * 6.28; for (var j = 0; j < n; j++) ferns.push([x, y, z, a + j / n * 6.283 + r() * 0.4, s * (0.75 + r() * 0.45), (r() - 0.5) * 0.35]); };
    A.broad = function (x, y, z, s) { var n = low ? 6 : 11, a = r() * 6.28; for (var j = 0; j < n; j++) broads.push([x, y, z, a + j * 2.4, s * (0.7 + r() * 0.5), -0.25 + r() * 0.6]); };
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
      // 樹幹與藤：粗細有起伏，全部合成一個網格；藤葉、小燈長在表面
      var P = [], N = [], U = [], X = [], nm = new V3();
      tubes.forEach(function (q, qi) { var Ln = q[0].getLength(), sg = Math.max(6, Math.round(Ln * (low ? 1.6 : 3.2))), rs = low ? 5 : 8, F = q[0].computeFrenetFrames(sg, false), b = P.length / 3, o = q[2], end = o.end == null ? 0.7 : o.end;
        for (var a = 0; a <= sg; a++) { var p = q[0].getPointAt(a / sg), R = q[1] * (1 + 0.17 * Math.sin(a * 0.8 + qi) + 0.08 * Math.sin(a * 2.3 + qi * 2)) * (1 - (1 - end) * a / sg); for (var k = 0; k <= rs; k++) { var th = k / rs * 6.2832; nm.set(0, 0, 0).addScaledVector(F.normals[a], Math.cos(th)).addScaledVector(F.binormals[a], Math.sin(th)); P.push(p.x + nm.x * R, p.y + nm.y * R, p.z + nm.z * R); N.push(nm.x, nm.y, nm.z); U.push(k / rs * 0.8 + qi * 0.37, a / sg * Ln * 0.45); if (a < sg && k < rs) { var v = b + a * (rs + 1) + k; X.push(v, v + rs + 1, v + 1, v + 1, v + rs + 1, v + rs + 2); } } }
        var spot = function (n, cb) { for (var j = 0; j < n; j++) { var t = (j + r()) / n, i = Math.min(sg, Math.round(t * sg)), p = q[0].getPointAt(t), an = r() * 6.283; nm.set(0, 0, 0).addScaledVector(F.normals[i], Math.cos(an)).addScaledVector(F.binormals[i], Math.sin(an)); if (Math.hypot(p.x, p.z) > 14.2 && nm.x * p.x + nm.z * p.z > 0) nm.negate(); cb(p, nm, q[1] * (1 - (1 - end) * t) + 0.05); } };
        spot(Math.round((o.leaf || 0) * (low ? 0.35 : 1)), function (p, n, d) { ivy.push([p.x + n.x * d + (r() - 0.5) * 0.25, p.y + n.y * d, p.z + n.z * d + (r() - 0.5) * 0.25, Math.atan2(n.x, n.z), 0.6 + r() * 0.7]); });
        spot(Math.round((o.light || 0) * (low ? 0.6 : 1)), function (p, n, d) { fairy.push(p.x + n.x * d, p.y + n.y * d, p.z + n.z * d); }); });
      if (P.length) { var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); g.setIndex(X); var tm = new THREE.Mesh(g, H.bark); tm.receiveShadow = true; G.add(tm); }
      var lg = new THREE.PlaneGeometry(0.25, 0.25); lg.translate(0, -0.05, 0.03); inst(lg, leafM("ivy", 0.14), ivy, function (q) { dm.position.set(q[0], q[1], q[2]); dm.rotation.set((r() - 0.5) * 1.1, q[3] + (r() - 0.5) * 1.2, (r() - 0.5) * 1.6, "YXZ"); dm.scale.setScalar(q[4]); }, [0.6, 0.5]);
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
