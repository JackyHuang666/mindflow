/* ============================================================================
 * 場景：地｜青苔古林（earth-moss）— 100 × 100 × 100，原點在中心，地面基準 Y＝0
 *   起伏苔地、粗壯古樹樹幹與樹冠層（留縫隙透光）、散落巨石與青苔、
 *   緩慢下落的孢子／光塵、樹冠縫隙的光束、樹根旁的發光菇。
 *   中央半徑 7 m 是平坦的古石圓台（傳送點），邊緣 40～50 m 地形與密度收斂、霧變濃。
 *   全部程式建模，不用外部素材；手機（ctx.low）自動減量。
 * ========================================================================== */
(function (w) {
  "use strict";
  var K = w.MFSceneKit; if (!K) return;

  K.register({
    id: "earth-moss", element: "earth", name: "地｜青苔古林",
    bounds: { x: [-50, 50], y: [0, 100], z: [-50, 50] },
    landing: { radius: 7, spawn: [0, 0, 2.2], yaw: Math.PI },
    // 場景專屬的全域光影（只在練習場套用；未來 3D 學院由主場景統一管理，忽略這一段）
    env: {
      background: "#8eaa86",
      fog: { color: "#8eaa86", near: 16, far: 72 },
      hemi: { sky: "#dcefd2", ground: "#35452a", intensity: 0.8 },
      sun: { color: "#ffe0a6", intensity: 1.05 },
      fill: { color: "#9fc0ff", intensity: 0.22 },
      exposure: 1.0, far: 140,
      bloom: { strength: 0.35, radius: 0.6, threshold: 0.82 }
    },
    create: create
  });

  function create(ctx) {
    var THREE = ctx.THREE, low = ctx.low;
    var root = new THREE.Group();
    var obstacles = [];
    var col = function (hex) { return new THREE.Color(hex).convertSRGBToLinear(); };
    var tmpC = new THREE.Color(), D = new THREE.Object3D();
    var R = K.rng(20261214);

    /* ---------------- 地形：起伏苔地 ---------------- */
    var SEG = low ? 80 : 120, STEP = 100 / SEG, G = new Float32Array((SEG + 1) * (SEG + 1));
    function rawH(x, z) {
      var n = K.fbm(x * 0.035 + 3.1, z * 0.035 - 1.7, 11, 3), b = K.noise(x * 0.16, z * 0.16, 23) * 0.25;
      var h = Math.max(0, 1.4 + 2.0 * n + b);
      return h * K.landing(x, z, 7, 5) * K.edge(x, z);          // 傳送區平坦、邊緣收斂到 0
    }
    for (var iy = 0; iy <= SEG; iy++) for (var ix = 0; ix <= SEG; ix++) G[iy * (SEG + 1) + ix] = rawH(-50 + ix * STEP, -50 + iy * STEP);
    function groundAt(x, z) {                                    // 和網格同一份高度（雙線性），腳一定貼地
      if (x <= -50 || x >= 50 || z <= -50 || z >= 50) return 0;
      var fx = (x + 50) / STEP, fz = (z + 50) / STEP, i = Math.min(SEG - 1, Math.floor(fx)), j = Math.min(SEG - 1, Math.floor(fz)), u = fx - i, v = fz - j;
      var a = G[j * (SEG + 1) + i], b = G[j * (SEG + 1) + i + 1], c = G[(j + 1) * (SEG + 1) + i], d = G[(j + 1) * (SEG + 1) + i + 1];
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    }
    var gGeo = new THREE.PlaneGeometry(100, 100, SEG, SEG); gGeo.rotateX(-Math.PI / 2);
    var gp = gGeo.attributes.position, gc = new Float32Array(gp.count * 3);
    var cDark = col(0x34491f), cMoss = col(0x5d7c2e), cLite = col(0x7d9a3e), cSoil = col(0x5a4a32), cFog = col(0x8eaa86);
    for (var k = 0; k < gp.count; k++) {
      var x = gp.getX(k), z = gp.getZ(k), ii = Math.round((x + 50) / STEP), jj = Math.round((z + 50) / STEP), h = G[jj * (SEG + 1) + ii];
      gp.setY(k, h);
      var n1 = K.fbm(x * 0.11, z * 0.11, 41, 2) * 0.5 + 0.5, n2 = K.noise(x * 0.07, z * 0.07, 57);
      tmpC.copy(cDark).lerp(cMoss, K.clamp(n1 * 1.2, 0, 1)).lerp(cLite, K.smooth(0.65, 0.95, n1) * 0.6);
      tmpC.lerp(cSoil, K.smooth(0.45, 0.75, n2) * 0.55);                              // 露出的泥土
      tmpC.lerp(cDark, K.smooth(1.0, 0.0, h) * 0.25 * K.landing(x, z, 7, 5));          // 低窪處偏暗
      var e = K.edge(x, z); tmpC.lerp(cFog, Math.pow(1 - e, 1.5) * 0.7);               // 邊緣融進霧色
      gc[k * 3] = tmpC.r; gc[k * 3 + 1] = tmpC.g; gc[k * 3 + 2] = tmpC.b;
    }
    gGeo.setAttribute("color", new THREE.BufferAttribute(gc, 3)); gGeo.computeVertexNormals();
    var grain = K.canvasTex(THREE, 256, function (g, s) {         // 苔蘚顆粒（灰階，乘在頂點色上）
      g.fillStyle = "#d8d8d8"; g.fillRect(0, 0, s, s);
      for (var q = 0; q < 2600; q++) { var v = 150 + Math.random() * 105 | 0; g.fillStyle = "rgb(" + v + "," + v + "," + v + ")"; g.beginPath(); g.arc(Math.random() * s, Math.random() * s, 0.6 + Math.random() * 2.2, 0, 6.29); g.fill(); }
    }, 34);
    var terrain = new THREE.Mesh(gGeo, new THREE.MeshStandardMaterial({ vertexColors: true, map: grain, roughness: 1, metalness: 0 }));
    terrain.receiveShadow = true; root.add(terrain);

    function inst(geo, mat, n, shadow) { var m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = !!shadow; m.receiveShadow = true; root.add(m); return m; }
    function put(m, i, x, y, z, ry, sx, sy, sz, rx, rz) { D.position.set(x, y, z); D.rotation.set(rx || 0, ry || 0, rz || 0); D.scale.set(sx, sy, sz); D.updateMatrix(); m.setMatrixAt(i, D.matrix); }
    function vColors(geo, fn) {                                  // 依頂點位置／法線上色
      var p = geo.attributes.position, nr = geo.attributes.normal, c = new Float32Array(p.count * 3);
      for (var q = 0; q < p.count; q++) { fn(p.getX(q), p.getY(q), p.getZ(q), nr ? nr.getY(q) : 0, tmpC); c[q * 3] = tmpC.r; c[q * 3 + 1] = tmpC.g; c[q * 3 + 2] = tmpC.b; }
      geo.setAttribute("color", new THREE.BufferAttribute(c, 3));
    }

    /* ---------------- 古樹：粗壯樹幹（板根）＋樹冠層 ---------------- */
    var trees = K.scatter({ count: low ? 12 : 16, seed: 7, minDist: 10, landing: 7, pad: 6, margin: 6 });
    var cBark = col(0x4a3a2c), cBark2 = col(0x6b5844), cMossB = col(0x4e6b2a);
    function trunkGeo(seed) {
      var g = new THREE.CylinderGeometry(0.85, 1.25, 26, 16, 14, true); g.translate(0, 13, 0);
      var p = g.attributes.position;
      for (var q = 0; q < p.count; q++) {
        var x = p.getX(q), y = p.getY(q), z = p.getZ(q), t = y / 26, a = Math.atan2(z, x);
        var flare = 1 - K.smooth(0, 0.14, t), ridge = 0.5 + 0.5 * Math.cos(a * 5 + seed);
        var s = 1 + flare * (0.7 + 0.9 * ridge) + 0.07 * K.noise(a * 3 + seed, y * 0.8, 5);
        var bend = Math.sin(t * 2.2 + seed) * 0.7 * t;
        p.setXYZ(q, x * s + bend, y - 0.6, z * s + Math.cos(t * 1.7 + seed) * 0.5 * t);
      }
      g.computeVertexNormals();
      vColors(g, function (x, y, z, ny, c) {
        var n = K.noise(x * 1.3 + seed, y * 0.6, 9) * 0.5 + 0.5;
        c.copy(cBark).lerp(cBark2, n * 0.7);
        var moss = (1 - K.smooth(0.5, 5.5, y)) * 0.85 + K.smooth(0.2, 1, -x * 0.5 + z * 0.5) * 0.35 * (1 - K.smooth(6, 14, y));
        c.lerp(cMossB, K.clamp(moss * (0.6 + 0.6 * n), 0, 0.9));
      });
      return g;
    }
    var barkMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, map: grain });
    var NV = 3, trunks = [], per = [[], [], []];
    trees.forEach(function (t, i) { t.v = i % NV; t.s = 0.85 + t.k * 0.45; t.y = groundAt(t.x, t.z); t.ry = R() * 6.28; per[t.v].push(t); });
    for (var v = 0; v < NV; v++) {
      var tm = inst(trunkGeo(v * 2.3 + 1), barkMat, Math.max(1, per[v].length), true);
      per[v].forEach(function (t, i) { put(tm, i, t.x, t.y, t.z, t.ry, t.s, 0.95 + t.k * 0.12, t.s); });
      tm.count = per[v].length; trunks.push(tm);
    }
    trees.forEach(function (t) { obstacles.push({ x: t.x, z: t.z, r: 1.55 * t.s, h: t.y + 40, id: "tree" }); });
    // 樹冠：每棵 5～7 團扁平葉叢，高 19～26 m；樹與樹之間自然留下縫隙讓光透下來
    var crownGeo = new THREE.IcosahedronGeometry(1, 1), cp = crownGeo.attributes.position;
    for (var q = 0; q < cp.count; q++) { var x0 = cp.getX(q), y0 = cp.getY(q), z0 = cp.getZ(q), s0 = 1 + 0.22 * K.noise(x0 * 2.1, z0 * 2.1 + y0, 3); cp.setXYZ(q, x0 * s0, y0 * s0, z0 * s0); }
    crownGeo.computeVertexNormals();
    var cLeafD = col(0x203a18), cLeaf = col(0x3f6a26), cLeafL = col(0x6f9a3a);
    vColors(crownGeo, function (x, y, z, ny, c) { c.copy(cLeafD).lerp(cLeaf, K.smooth(-0.6, 0.4, ny)).lerp(cLeafL, K.smooth(0.5, 1, ny) * 0.6); });
    var crowns = [], crownMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
    trees.forEach(function (t) { var n = 5 + (R() * 3 | 0); for (var q = 0; q < n; q++) { var a = R() * 6.28, r = (q ? 2.5 + R() * 5 : 0) * t.s; crowns.push([t.x + Math.cos(a) * r, t.y + (19 + R() * 6) * t.s, t.z + Math.sin(a) * r, (5 + R() * 3.5) * t.s, (2.2 + R() * 1.4) * t.s, R() * 6.28]); } });
    var cm = inst(crownGeo, crownMat, crowns.length, false);
    crowns.forEach(function (c, i) { put(cm, i, c[0], c[1], c[2], c[5], c[3], c[4], c[3] * (0.8 + R() * 0.4)); });

    /* ---------------- 巨石：散落、頂部長滿青苔 ---------------- */
    var stones = K.scatter({ count: low ? 16 : 26, seed: 31, minDist: 5, landing: 7, pad: 2, margin: 4, avoid: trees.map(function (t) { return { x: t.x, z: t.z, r: 4 * t.s }; }) });
    var cRock = col(0x7d7a70), cRock2 = col(0x56544d), cRockM = col(0x5d7a2e), rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, map: grain });
    var rockMs = [];
    for (v = 0; v < 4; v++) {
      var rg = new THREE.DodecahedronGeometry(1, 2), rp = rg.attributes.position;
      for (q = 0; q < rp.count; q++) { var a1 = rp.getX(q), b1 = rp.getY(q), c1 = rp.getZ(q), s1 = 1 + 0.28 * K.fbm(a1 * 1.4 + v * 5, c1 * 1.4 + b1 * 1.1, 13 + v, 2); rp.setXYZ(q, a1 * s1, b1 * s1 * 0.8, c1 * s1); }
      rg.computeVertexNormals();
      (function (vv) { vColors(rg, function (x, y, z, ny, c) { c.copy(cRock).lerp(cRock2, K.noise(x * 2 + vv, z * 2, 17) * 0.5 + 0.5); c.lerp(cRockM, K.smooth(0.15, 0.55, ny + 0.25 * K.noise(x * 3, z * 3, 19)) * 0.9); }); })(v);
      rockMs.push({ m: inst(rg, rockMat, stones.length, true), n: 0 });
    }
    stones.forEach(function (s, i) {
      var sz = 0.8 + s.k * s.k * 2.2, gy = groundAt(s.x, s.z), slot = rockMs[i % 4];
      put(slot.m, slot.n++, s.x, gy + sz * 0.45, s.z, R() * 6.28, sz * 1.2, sz, sz * (0.9 + R() * 0.3));
      obstacles.push({ x: s.x, z: s.z, r: sz * 1.05, h: gy + sz * 1.1, id: "rock" });
    });
    rockMs.forEach(function (r) { r.m.count = r.n; });

    /* ---------------- 地被：苔丘、蕨類、樹根旁的發光菇 ---------------- */
    function nearTree(x, z) { var m = 99; for (var i = 0; i < trees.length; i++) m = Math.min(m, Math.hypot(trees[i].x - x, trees[i].z - z) - 1.6 * trees[i].s); return m; }
    var mounds = K.scatter({ count: low ? 140 : 380, seed: 53, landing: 7, pad: 0.6, margin: 1 });
    var moundGeo = new THREE.IcosahedronGeometry(1, 1); vColors(moundGeo, function (x, y, z, ny, c) { c.copy(cDark).lerp(cMoss, K.smooth(-0.2, 0.9, ny) * (0.75 + 0.25 * K.noise(x * 3, z * 3, 61))); });
    var mm = inst(moundGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, map: grain }), mounds.length, false);
    mounds.forEach(function (s, i) { var r = 0.4 + s.k * 1.0; put(mm, i, s.x, groundAt(s.x, s.z) - 0.05, s.z, s.k * 6.28, r, 0.16 + s.k * 0.2, r * 0.8); });

    var fernGeo = (function () {                                // 7 片拱形蕨葉
      var pos = [], cl = [], cA = col(0x2f5a1e), cB = col(0x7fae46), SEGS = 6;
      for (var f = 0; f < 7; f++) {
        var a = f / 7 * 6.28 + (f % 2) * 0.2, ca = Math.cos(a), sa = Math.sin(a), L = 0.75 + (f % 3) * 0.12;
        for (var s = 0; s < SEGS; s++) {
          var t0 = s / SEGS, t1 = (s + 1) / SEGS;
          var w0 = 0.13 * Math.sin(Math.PI * Math.min(1, t0 * 1.15 + 0.08)), w1 = 0.13 * Math.sin(Math.PI * Math.min(1, t1 * 1.15 + 0.08));
          var y0 = Math.sin(t0 * Math.PI * 0.85) * 0.42 * L, y1 = Math.sin(t1 * Math.PI * 0.85) * 0.42 * L, r0 = t0 * L, r1 = t1 * L;
          var P = function (r, wd, y) { return [ca * r - sa * wd, y, sa * r + ca * wd]; };
          var A = P(r0, -w0, y0), B = P(r0, w0, y0), C = P(r1, -w1, y1), Dd = P(r1, w1, y1);
          [A, B, C, B, Dd, C].forEach(function (pp, n) { pos.push(pp[0], pp[1], pp[2]); var tt = (n === 2 || n === 4 || n === 5) ? t1 : t0; tmpC.copy(cA).lerp(cB, tt); cl.push(tmpC.r, tmpC.g, tmpC.b); });
        }
      }
      var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(cl, 3)); g.computeVertexNormals(); return g;
    })();
    var ferns = K.scatter({ count: low ? 90 : 240, seed: 71, landing: 7, pad: 0.8, margin: 1, weight: function (x, z) { return 0.25 + 0.75 * (1 - K.smooth(1, 9, nearTree(x, z))); } });
    var fm = inst(fernGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), ferns.length, false);
    ferns.forEach(function (s, i) { var sc = 0.7 + s.k * 0.9; put(fm, i, s.x, groundAt(s.x, s.z) - 0.03, s.z, s.k * 9, sc, sc * (0.8 + R() * 0.5), sc); });

    var shrooms = [];
    trees.forEach(function (t) { var n = low ? 3 : 5; for (var q = 0; q < n; q++) { var a = R() * 6.28, r = (1.9 + R() * 1.4) * t.s, x = t.x + Math.cos(a) * r, z = t.z + Math.sin(a) * r; shrooms.push([x, groundAt(x, z), z, 0.6 + R() * 0.8]); } });
    var stemGeo = new THREE.CylinderGeometry(0.035, 0.05, 0.22, 6); stemGeo.translate(0, 0.11, 0);
    var capGeo = new THREE.SphereGeometry(0.11, 10, 5, 0, 6.29, 0, Math.PI / 2); capGeo.scale(1, 0.6, 1); capGeo.translate(0, 0.21, 0);
    var sm = inst(stemGeo, new THREE.MeshStandardMaterial({ color: col(0xd8e6cf), roughness: 0.8 }), shrooms.length, false);
    var capMat = new THREE.MeshStandardMaterial({ color: col(0x9effd6), emissive: col(0x3cffb4), emissiveIntensity: 0.9, roughness: 0.5 });
    var kp = inst(capGeo, capMat, shrooms.length, false);
    shrooms.forEach(function (s, i) { put(sm, i, s[0], s[1], s[2], 0, s[3], s[3], s[3]); put(kp, i, s[0], s[1], s[2], i, s[3], s[3], s[3]); });

    /* ---------------- 中央傳送區：古石圓台＋碧綠符文環＋外圈立石（r＝8，在傳送區外） ---------------- */
    var stoneTex = K.canvasTex(THREE, 512, function (g, s) {
      var c = s / 2; g.fillStyle = "#8a877c"; g.fillRect(0, 0, s, s);
      for (var ring = 0; ring < 5; ring++) {
        var r0 = ring * c / 5, r1 = (ring + 1) * c / 5, nSeg = ring ? 6 + ring * 5 : 1;
        for (var sg = 0; sg < nSeg; sg++) {
          var a0 = sg / nSeg * 6.283, a1 = (sg + 1) / nSeg * 6.283, v = 118 + Math.random() * 40 | 0;
          g.fillStyle = "rgb(" + v + "," + (v - 3) + "," + (v - 12) + ")"; g.beginPath(); g.arc(c, c, r1 - 2, a0 + 0.012, a1 - 0.012); g.arc(c, c, Math.max(0, r0 + 2), a1 - 0.012, a0 + 0.012, true); g.closePath(); g.fill();
        }
      }
      for (var q = 0; q < 900; q++) { g.fillStyle = "rgba(" + (60 + Math.random() * 40 | 0) + "," + (100 + Math.random() * 50 | 0) + ",40," + (0.15 + Math.random() * 0.35) + ")"; g.beginPath(); g.arc(Math.random() * s, Math.random() * s, 1 + Math.random() * 5, 0, 6.29); g.fill(); }
    });
    var disc = new THREE.Mesh(new THREE.CircleGeometry(3.4, 64), new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1 }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.02; disc.receiveShadow = true; root.add(disc);
    var rune = new THREE.Mesh(new THREE.RingGeometry(2.62, 2.78, 72), new THREE.MeshBasicMaterial({ color: col(0x2fe39a), transparent: true, opacity: 0.55, toneMapped: false, depthWrite: false }));
    rune.rotation.x = -Math.PI / 2; rune.position.y = 0.035; root.add(rune);
    var menGeo = new THREE.BoxGeometry(0.7, 1.6, 0.45, 2, 4, 2), mp = menGeo.attributes.position;
    for (q = 0; q < mp.count; q++) { var mx = mp.getX(q), my = mp.getY(q), mz = mp.getZ(q), sj = 1 + 0.12 * K.noise(mx * 4 + my * 2, mz * 4, 29) - (my > 0.5 ? 0.15 * (my - 0.5) : 0); mp.setXYZ(q, mx * sj, my + 0.8, mz * sj); }
    menGeo.computeVertexNormals();
    vColors(menGeo, function (x, y, z, ny, c) { c.copy(cRock).lerp(cRock2, K.noise(x * 3, y * 3, 37) * 0.5 + 0.5).lerp(cRockM, K.smooth(0.4, 0.9, ny) * 0.8 + (1 - K.smooth(0, 0.5, y)) * 0.4); });
    var NM = 6, men = inst(menGeo, rockMat, NM, true);
    for (q = 0; q < NM; q++) {
      var am = q / NM * 6.283 + 0.26, xm = Math.cos(am) * 8, zm = Math.sin(am) * 8, ym = groundAt(xm, zm) - 0.1, hm2 = 0.75 + R() * 0.45;
      put(men, q, xm, ym, zm, -am + Math.PI / 2, 1, hm2, 1, 0, (R() - 0.5) * 0.12);
      obstacles.push({ x: xm, z: zm, r: 0.5, h: ym + 1.6 * hm2, id: "menhir" });
    }

    /* ---------------- 樹冠縫隙的光束（加法混色、往地面淡出） ---------------- */
    var shaftMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, fog: false,
      uniforms: { uT: { value: 0 }, uColor: { value: col(0xfff0c0) } },
      vertexShader: "varying float vY; varying float vF; uniform float uT; void main(){ vY = uv.y; vec4 wp = modelMatrix * vec4(position,1.0); vec3 n = normalize(mat3(modelMatrix) * normal); vec3 vd = normalize(cameraPosition - wp.xyz); vF = pow(abs(dot(n, vd)), 1.6); gl_Position = projectionMatrix * viewMatrix * wp; }",
      fragmentShader: "uniform float uT; uniform vec3 uColor; varying float vY; varying float vF; void main(){ float a = 0.17 * smoothstep(0.0, 0.35, vY) * (1.0 - smoothstep(0.88, 1.0, vY)) * vF * (0.82 + 0.18 * sin(uT * 0.7 + vY * 3.0)); gl_FragColor = vec4(uColor * a, a); }"
    });
    var gaps = K.scatter({ count: low ? 3 : 6, seed: 97, minDist: 12, landing: 0, margin: 10, avoid: trees.map(function (t) { return { x: t.x, z: t.z, r: 6 * t.s }; }) });
    gaps.unshift({ x: 1.5, z: -2.5, k: 0.5 });                    // 一道落在傳送石台旁邊
    var shaftGeo = new THREE.CylinderGeometry(1.6, 3.6, 24, 20, 1, true); shaftGeo.translate(0, 12, 0);
    var shafts = gaps.map(function (g2) {
      var m = new THREE.Mesh(shaftGeo, shaftMat); m.position.set(g2.x, groundAt(g2.x, g2.z) - 0.2, g2.z); m.rotation.set(0.16, g2.k * 6.28, -0.12); m.renderOrder = 8; m.frustumCulled = false; root.add(m); return m;
    });

    /* ---------------- 孢子／光塵：緩慢下落、跟著角色的 40 m 範圍循環，邊緣淡出 ---------------- */
    var NP = low ? 350 : 900, pPos = new Float32Array(NP * 3), pSeed = new Float32Array(NP);
    for (q = 0; q < NP; q++) { pPos[q * 3] = (R() * 2 - 1) * 20; pPos[q * 3 + 1] = R() * 16; pPos[q * 3 + 2] = (R() * 2 - 1) * 20; pSeed[q] = R(); }
    var pGeo = new THREE.BufferGeometry(); pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute("aSeed", new THREE.BufferAttribute(pSeed, 1));
    var pMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      uniforms: { uT: { value: 0 }, uFocus: { value: new THREE.Vector3() }, uScale: { value: 1 } },
      vertexShader: "attribute float aSeed; uniform float uT; uniform vec3 uFocus; uniform float uScale; varying float vA; varying float vS;" +
        "void main(){ vec3 p = position; p.y = mod(p.y - uT * (0.18 + 0.28 * aSeed), 16.0);" +
        " p.x += sin(uT * 0.37 + aSeed * 21.0) * 0.9; p.z += cos(uT * 0.29 + aSeed * 13.0) * 0.9;" +
        " vec3 wp = vec3(p.x + floor((uFocus.x - p.x) / 40.0 + 0.5) * 40.0, p.y + uFocus.y - 2.0, p.z + floor((uFocus.z - p.z) / 40.0 + 0.5) * 40.0);" +
        " float e = 1.0 - smoothstep(40.0, 50.0, max(abs(wp.x), abs(wp.z)));" +
        " vA = e * smoothstep(0.0, 1.5, p.y) * (1.0 - smoothstep(13.0, 16.0, p.y)) * (0.55 + 0.45 * sin(uT * (1.0 + aSeed * 2.0) + aSeed * 40.0)); vS = aSeed;" +
        " vec4 mv = viewMatrix * vec4(wp, 1.0); gl_PointSize = (2.0 + 5.0 * aSeed) * uScale * 10.0 / -mv.z; gl_Position = projectionMatrix * mv; }",
      fragmentShader: "varying float vA; varying float vS; void main(){ vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(d)) * vA; vec3 c = mix(vec3(1.0, 0.86, 0.5), vec3(0.65, 1.0, 0.6), vS); gl_FragColor = vec4(c * a, a); }"
    });
    var spores = new THREE.Points(pGeo, pMat); spores.frustumCulled = false; spores.renderOrder = 9; root.add(spores);

    return {
      root: root, groundAt: groundAt, obstacles: obstacles,
      stats: function () { return { trees: trees.length, rocks: stones.length, ferns: ferns.length, mounds: mounds.length, shrooms: shrooms.length, spores: NP, shafts: shafts.length }; },
      update: function (dt, t, focus) {
        shaftMat.uniforms.uT.value = t; pMat.uniforms.uT.value = t;
        if (focus) pMat.uniforms.uFocus.value.set(focus.x, focus.y, focus.z);
        pMat.uniforms.uScale.value = Math.min(2, (w.innerHeight || 800) / 800 * (w.devicePixelRatio || 1));
        rune.material.opacity = 0.42 + 0.18 * Math.sin(t * 1.6);
        capMat.emissiveIntensity = 0.75 + 0.2 * Math.sin(t * 0.9);
      },
      dispose: function () {}                                    // 共用的 disposeTree 會釋放 root 底下所有幾何、材質、貼圖
    };
  }
})(window);
