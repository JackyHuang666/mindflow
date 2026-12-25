/* ============================================================================
 * 場景：風｜浮空群島（wind-islands）— 100 × 100 × 100，原點在中心，Y 0～100
 *   地形層次：大小浮空島在 Y 軸分層（島頂 6～22 m，遠處裝飾島到 40 m），島身底尖上平、岩塊垂吊。
 *     島與島之間用「光橋」（可走的斜坡）或「跳石」（一顆一顆往上，要跳過去）連接。
 *     腳下是雲海（y≈2）；掉下去會回到傳送台。
 *   動態：水平流動的風軌跡線、隨風飄的花瓣、流動的雲海、島邊漂浮的碎石、隨風擺動的草叢、轉動的風車。
 *   中央安全區：中央島（島頂 12 m，半徑 11 m），半徑 7 m 平坦石台＋天青符文環，外圈 4 座風車。
 *   多層地面：groundAt(x, z, y) 回傳腳下那一層（y＝角色高度）；collide 讓角色站著時不會走出島緣。
 * ========================================================================== */
(function (w) {
  "use strict";
  var K = w.MFSceneKit; if (!K) return;

  K.register({
    id: "wind-islands", element: "wind", name: "風｜浮空群島",
    bounds: { x: [-50, 50], y: [0, 100], z: [-50, 50] },
    landing: { radius: 7, spawn: [0, 0, 2.2], yaw: Math.PI },
    env: {
      background: "#bfe3f5",
      fog: { color: "#bfe3f5", near: 30, far: 115 },
      hemi: { sky: "#ffffff", ground: "#8fb3c9", intensity: 0.95 },
      sun: { color: "#fff6e0", intensity: 1.15 },
      fill: { color: "#cfe8ff", intensity: 0.35 },
      exposure: 1.0, far: 170,
      bloom: { strength: 0.35, radius: 0.5, threshold: 0.86 }
    },
    create: create
  });

  // 島：x, z, 半徑 R, 島頂高度 top, 種子；walk＝可以走上去（連接在路網上）
  var ISLANDS = [
    { id: "C", x: 0, z: 0, R: 11, top: 12, s: 1, walk: true },
    { id: "A", x: 25, z: 8, R: 7, top: 14, s: 2, walk: true },
    { id: "B", x: 30, z: -22, R: 6, top: 18, s: 3, walk: true },
    { id: "E", x: 6, z: -31, R: 7, top: 22, s: 4, walk: true },
    { id: "N", x: -24, z: 14, R: 8, top: 9, s: 5, walk: true },
    { id: "D", x: -30, z: -16, R: 6, top: 13, s: 6, walk: true },
    { id: "F", x: -8, z: 34, R: 6, top: 6, s: 7, walk: true },
    { id: "G", x: 27, z: 31, R: 5, top: 16.5, s: 8, walk: true },
    { id: "H", x: -38, z: -38, R: 4, top: 34, s: 9 },             // 遠處裝飾島（分層用，走不到）
    { id: "I", x: 38, z: -40, R: 3, top: 40, s: 10 },
    { id: "J", x: -40, z: 36, R: 4, top: 28, s: 11 },
    { id: "K", x: 12, z: 42, R: 3, top: 31, s: 12 }
  ];
  var LINKS = [                                                   // bridge＝光橋（斜坡），stones＝跳石（每顆升高 ≤ 0.55 m）
    { a: "C", b: "A", kind: "bridge" }, { a: "C", b: "N", kind: "bridge" }, { a: "N", b: "F", kind: "bridge" },
    { a: "A", b: "B", kind: "stones" }, { a: "B", b: "E", kind: "stones" }, { a: "N", b: "D", kind: "stones" }, { a: "A", b: "G", kind: "stones" }
  ];

  function create(ctx) {
    var THREE = ctx.THREE, low = ctx.low;
    var root = new THREE.Group(), obstacles = [], U = { value: 0 };
    var col = function (hex) { return new THREE.Color(hex).convertSRGBToLinear(); };
    var tmpC = new THREE.Color(), D = new THREE.Object3D(), R = K.rng(8080);
    var byId = {}; ISLANDS.forEach(function (I) { byId[I.id] = I; });

    /* ---------------- 島的形狀（地面與網格共用同一組函式） ---------------- */
    function rimR(I, a) { return I.R * (1 + 0.1 * Math.sin(3 * a + I.s) + 0.06 * Math.sin(5 * a + 2 * I.s)); }
    function topAt(I, x, z) {                                    // 島頂高度：平緩起伏，島緣稍微圓下去；中央島的石台範圍完全平坦
      var dx = x - I.x, dz = z - I.z, d = Math.hypot(dx, dz), k = d / rimR(I, Math.atan2(dz, dx));
      var bump = 0.3 * K.noise(x * 0.25 + I.s, z * 0.25, 201) * (I.id === "C" ? K.smooth(7, 9.5, d) : 1);
      return I.top + bump - 0.45 * K.smooth(0.82, 1, k);
    }
    function onIsland(I, x, z, pad) { var dx = x - I.x, dz = z - I.z; return Math.hypot(dx, dz) < rimR(I, Math.atan2(dz, dx)) - (pad || 0.25); }

    /* ---------------- 連接：光橋與跳石（可走的面） ---------------- */
    var SURF = [];                                               // { kind: "isl"|"bridge"|"stone", test(x,z)→高度或 null }
    ISLANDS.forEach(function (I) { if (I.walk) SURF.push({ kind: "isl", I: I, test: function (x, z) { return onIsland(I, x, z) ? topAt(I, x, z) : null; } }); });
    var bridges = [], stones = [];
    LINKS.forEach(function (L) {
      var A = byId[L.a], B = byId[L.b], dx = B.x - A.x, dz = B.z - A.z, dd = Math.hypot(dx, dz), ux = dx / dd, uz = dz / dd;
      var ra = rimR(A, Math.atan2(uz, ux)), rb = rimR(B, Math.atan2(-uz, -ux));
      var p0 = { x: A.x + ux * (ra - 1.2), z: A.z + uz * (ra - 1.2) }, p1 = { x: B.x - ux * (rb - 1.2), z: B.z - uz * (rb - 1.2) };
      p0.y = topAt(A, p0.x, p0.z); p1.y = topAt(B, p1.x, p1.z);
      if (L.kind === "bridge") {
        var br = { p0: p0, p1: p1, len: Math.hypot(p1.x - p0.x, p1.z - p0.z), hw: 0.85, ux: ux, uz: uz };
        bridges.push(br);
        SURF.push({ kind: "bridge", test: function (x, z) {
          var t = ((x - br.p0.x) * br.ux + (z - br.p0.z) * br.uz) / br.len, s = Math.abs(-(x - br.p0.x) * br.uz + (z - br.p0.z) * br.ux);
          return t >= 0 && t <= 1 && s <= br.hw ? br.p0.y + (br.p1.y - br.p0.y) * t + 0.08 : null;
        } });
      } else {
        var gap = Math.hypot(p1.x - p0.x, p1.z - p0.z) - 1.4, rise = p1.y - p0.y, n = Math.max(Math.ceil(gap / 2.4), Math.ceil(Math.abs(rise) / 0.5) - 1);
        for (var i = 1; i <= n; i++) {
          var t = i / (n + 1), st = { x: p0.x + (p1.x - p0.x) * t + (R() - 0.5) * 0.5, z: p0.z + (p1.z - p0.z) * t + (R() - 0.5) * 0.5, y: p0.y + rise * t, r: 0.85 };
          stones.push(st);
          (function (st) { SURF.push({ kind: "stone", test: function (x, z) { return Math.hypot(x - st.x, z - st.z) < st.r ? st.y : null; } }); })(st);
        }
      }
    });
    /** 腳下的地面：y 給定時取「不高於 y＋0.6」的最高那一層（站在下層時不會被上層吸上去）；沒有就是雲海底（0） */
    function groundAt(x, z, y) {
      var best = null, lim = y == null ? Infinity : y + 0.6;
      for (var i = 0; i < SURF.length; i++) { var h = SURF[i].test(x, z); if (h != null && h <= lim && (best == null || h > best)) best = h; }
      return best == null ? 0 : best;
    }
    function standable(x, z, y) { for (var i = 0; i < SURF.length; i++) { var h = SURF[i].test(x, z); if (h != null && Math.abs(h - y) < 0.65) return true; } return false; }
    var last = null;
    function collide(P, v, r, c) {                               // 站在地面上時不會走出島緣／橋邊／跳石（跳起來才過得去）
      if (!c.grounded || c.pos.y < 3) { last = null; return; }
      if (standable(P.x, P.z, c.pos.y)) { last = { x: P.x, z: P.z }; return; }
      if (!last) return;
      if (standable(last.x, P.z, c.pos.y)) { P.x = last.x; v.x = 0; }
      else if (standable(P.x, last.z, c.pos.y)) { P.z = last.z; v.z = 0; }
      else { P.x = last.x; P.z = last.z; v.x = v.z = 0; }
    }

    /* ---------------- 島的網格：草地島頂＋泥土→岩石島身（底尖），每座島一個網格 ---------------- */
    var cGrass = col(0x7cb85a), cGrass2 = col(0xa6d070), cEdge = col(0x5f9a46), cSoil = col(0x8a6a48), cRock = col(0x8f8e96), cRock2 = col(0x6a6a78);
    var grain = K.canvasTex(THREE, 256, function (g, s) { g.fillStyle = "#dcdcdc"; g.fillRect(0, 0, s, s); for (var q = 0; q < 2200; q++) { var v = 160 + Math.random() * 95 | 0; g.fillStyle = "rgb(" + v + "," + v + "," + v + ")"; g.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 2, 1 + Math.random() * 4); } }, 1);
    var islMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, map: grain });
    function islandMesh(I) {
      var SEGA = low ? 40 : 56, NR = 9, NB = low ? 7 : 10, P = [], C = [], UV = [], idx = [], depth = I.R * 1.35;
      function push(x, y, z, c) { P.push(x, y, z); C.push(c.r, c.g, c.b); UV.push(x * 0.12, z * 0.12 + y * 0.05); }
      for (var j = 0; j <= NR + NB; j++) for (var i = 0; i <= SEGA; i++) {
        var a = i / SEGA * 6.2832, rr = rimR(I, a), x, y, z, cx = Math.cos(a), cz = Math.sin(a);
        if (j <= NR) {                                           // 島頂
          var f = j / NR; x = I.x + cx * rr * f; z = I.z + cz * rr * f; y = topAt(I, x, z);
          var n = K.noise(x * 0.3, z * 0.3, 211) * 0.5 + 0.5; tmpC.copy(cGrass).lerp(cGrass2, n * 0.7).lerp(cEdge, K.smooth(0.75, 1, f) * 0.6);
        } else {                                                 // 島身：往下收成尖底，岩塊起伏
          var b = (j - NR) / NB, shrink = Math.pow(1 - b, 1.25), jag = 1 + 0.18 * K.noise(a * 3 + I.s, b * 4, 213) * (0.3 + b);
          x = I.x + cx * rr * shrink * jag; z = I.z + cz * rr * shrink * jag; y = I.top - 0.45 - depth * Math.pow(b, 0.85) - 0.6 * K.noise(a * 5, b * 3 + I.s, 217) * b;
          tmpC.copy(cSoil).lerp(cRock, K.smooth(0.08, 0.45, b)).lerp(cRock2, K.noise(a * 4 + I.s, b * 5, 219) * 0.5 + 0.5);
        }
        push(x, y, z, tmpC);
      }
      var row = SEGA + 1;
      for (j = 0; j < NR + NB; j++) for (i = 0; i < SEGA; i++) { var a0 = j * row + i; idx.push(a0, a0 + 1, a0 + row, a0 + 1, a0 + row + 1, a0 + row); }
      var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(idx); g.computeVertexNormals();
      var m = new THREE.Mesh(g, islMat); m.castShadow = true; m.receiveShadow = true; root.add(m);
    }
    ISLANDS.forEach(islandMesh);

    function inst(geo, mat, n, shadow) { var m = new THREE.InstancedMesh(geo, mat, Math.max(1, n)); m.count = n; m.castShadow = !!shadow; m.receiveShadow = true; root.add(m); return m; }
    function put(m, i, x, y, z, ry, sx, sy, sz, rx, rz) { D.position.set(x, y, z); D.rotation.set(rx || 0, ry || 0, rz || 0); D.scale.set(sx, sy, sz); D.updateMatrix(); m.setMatrixAt(i, D.matrix); }

    /* ---------------- 光橋：半透明光板＋流動的箭紋（往風的方向） ---------------- */
    var bridgeMat = K.fogShader(THREE, {
      transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      uniforms: { uT: { value: 0 } },
      vertexShader: "#include <fog_pars_vertex>\nvarying vec2 vUv; void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}",
      fragmentShader: "#include <fog_pars_fragment>\nuniform float uT; varying vec2 vUv;" +
        "void main(){ float edge = smoothstep(0.42, 0.5, abs(vUv.x - 0.5)); float chev = smoothstep(0.75, 1.0, sin((vUv.y * 2.0 - abs(vUv.x - 0.5) * 1.5 - uT * 0.9) * 6.2832));" +
        " vec3 c = mix(vec3(0.55, 0.9, 1.0), vec3(1.0), edge) * (1.0 + edge * 0.8 + chev * 0.5);" +
        " gl_FragColor = vec4(c, 0.38 + edge * 0.5 + chev * 0.25);\n#include <fog_fragment>\n}"
    });
    bridges.forEach(function (br) {
      var len3 = Math.hypot(br.len, br.p1.y - br.p0.y), g = new THREE.BoxGeometry(br.hw * 2, 0.08, len3);
      var uv = g.attributes.uv, p = g.attributes.position;
      for (var q = 0; q < p.count; q++) uv.setXY(q, p.getX(q) / (br.hw * 2) + 0.5, (p.getZ(q) / len3 + 0.5) * len3 / 2);
      var m = new THREE.Mesh(g, bridgeMat); m.renderOrder = 7;
      m.position.set((br.p0.x + br.p1.x) / 2, (br.p0.y + br.p1.y) / 2 + 0.04, (br.p0.z + br.p1.z) / 2);
      m.rotation.order = "YXZ"; m.rotation.y = Math.atan2(br.ux, br.uz); m.rotation.x = -Math.atan2(br.p1.y - br.p0.y, br.len);
      root.add(m);
    });
    /* ---------------- 跳石：平頂、尖底的小浮石，頂面有一圈淡淡的風紋 ---------------- */
    var stoneGeo = new THREE.CylinderGeometry(0.85, 0.05, 1.3, 9, 3); stoneGeo.translate(0, -0.65, 0);
    var sp = stoneGeo.attributes.position;
    for (var q = 0; q < sp.count; q++) { var sy = sp.getY(q); if (sy < -0.01) { var k2 = 1 + 0.2 * K.noise(sp.getX(q) * 3, sp.getZ(q) * 3 + sy, 223); sp.setX(q, sp.getX(q) * k2); sp.setZ(q, sp.getZ(q) * k2); } }
    stoneGeo.computeVertexNormals();
    var stoneMat = new THREE.MeshStandardMaterial({ color: col(0x9a9aa6), roughness: 0.9, map: grain });
    var sm = inst(stoneGeo, stoneMat, stones.length, true);
    stones.forEach(function (st, i) { put(sm, i, st.x, st.y, st.z, R() * 6.28, 1, 1, 1); });
    var ringGeo = new THREE.RingGeometry(0.55, 0.62, 28); ringGeo.rotateX(-Math.PI / 2);
    var rm = inst(ringGeo, new THREE.MeshBasicMaterial({ color: col(0x9fe8ff), transparent: true, opacity: 0.6, toneMapped: false, depthWrite: false }), stones.length, false);
    stones.forEach(function (st, i) { put(rm, i, st.x, st.y + 0.02, st.z, 0, 1, 1, 1); });

    /* ---------------- 島上：圓樹、隨風擺動的草叢 ---------------- */
    var trees = [];
    ISLANDS.forEach(function (I) {
      var n = I.id === "C" ? 5 : Math.round(I.R * 0.5);
      for (var t = 0; t < n * 4 && trees.filter(function (tt) { return tt.I === I; }).length < n; t++) {
        var a = R() * 6.28, rr = (0.3 + R() * 0.55) * I.R, x = I.x + Math.cos(a) * rr, z = I.z + Math.sin(a) * rr;
        if (I.id === "C" && Math.hypot(x, z) < 9.5) continue;
        if (!onIsland(I, x, z, 1.2) || trees.some(function (tt) { return Math.hypot(tt.x - x, tt.z - z) < 3; })) continue;
        trees.push({ I: I, x: x, z: z, y: topAt(I, x, z), s: 0.8 + R() * 0.6 });
      }
    });
    var trunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 2.2, 7); trunkGeo.translate(0, 1.1, 0);
    var crownGeo = new THREE.IcosahedronGeometry(1.25, 1); crownGeo.translate(0, 2.9, 0);
    var tm = inst(trunkGeo, new THREE.MeshStandardMaterial({ color: col(0x7a5a3e), roughness: 0.9 }), trees.length, true);
    var crownMat = new THREE.MeshStandardMaterial({ color: col(0x8fd06a), roughness: 0.85, flatShading: true });
    var cm = inst(crownGeo, crownMat, trees.length, true);
    trees.forEach(function (t, i) { put(tm, i, t.x, t.y - 0.05, t.z, R() * 6, t.s, t.s, t.s); put(cm, i, t.x, t.y - 0.05, t.z, R() * 6, t.s, t.s * (0.9 + R() * 0.3), t.s); obstacles.push({ x: t.x, z: t.z, r: 0.3 * t.s, h: t.y + 4, id: "tree" }); });
    var tuftGeo = (function () {                                // 草叢：幾片細長草葉
      var P = [], C = [], cA = col(0x4f8f3a), cB = col(0xc6e88a);
      for (var f = 0; f < 7; f++) { var a = f / 7 * 6.28, L = 0.35 + (f % 3) * 0.12, ca = Math.cos(a), sa = Math.sin(a), wd = 0.035;
        [[-sa * wd, 0, ca * wd], [sa * wd, 0, -ca * wd], [ca * L * 0.35, L, sa * L * 0.35]].forEach(function (pp, n) { P.push(pp[0], pp[1], pp[2]); tmpC.copy(cA).lerp(cB, n === 2 ? 1 : 0); C.push(tmpC.r, tmpC.g, tmpC.b); }); }
      var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); return g;
    })();
    var tuftMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
    tuftMat.onBeforeCompile = function (sh) {                    // 隨風擺動（風往 +x 吹，陣風）
      var WF = w.MFChar && w.MFChar.WindFX, GU = { value: WF ? WF.G : { x: 0, y: 1, z: 0, w: 0 } }; sh.uniforms.uT = U; sh.uniforms.uGust = GU;      // uGust：風元素技能的陣風，草往外倒
      sh.vertexShader = "uniform float uT; uniform vec4 uGust;\n" + sh.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\n float k = clamp(position.y / 0.6, 0.0, 1.0); vec2 ip = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);" +
        " float gust = 0.6 + 0.4 * sin(uT * 0.7 + ip.x * 0.05); transformed.x += (0.12 + 0.1 * sin(uT * 3.1 + ip.x * 0.9 + ip.y * 0.7)) * k * k * gust; transformed.z += 0.05 * sin(uT * 2.3 + ip.y) * k;" +
        (WF ? " { vec3 wx = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; float hh = k * 0.55; " + WF.BEND + " vec3 iv = vec3(mfB.x, -length(mfB) * 0.45, mfB.y) * mat3(instanceMatrix); transformed += iv / max(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), 0.01); }" : ""));
    };
    var tufts = [];
    ISLANDS.forEach(function (I) { if (!I.walk) return; var n = Math.round(I.R * I.R * (low ? 0.9 : 2.2)); for (var t = 0; t < n; t++) { var a = R() * 6.28, rr = Math.sqrt(R()) * I.R, x = I.x + Math.cos(a) * rr, z = I.z + Math.sin(a) * rr; if ((I.id === "C" && Math.hypot(x, z) < 7.5) || !onIsland(I, x, z, 0.5)) continue; tufts.push([x, topAt(I, x, z), z]); } });
    var tum = inst(tuftGeo, tuftMat, tufts.length, false);
    tufts.forEach(function (t, i) { var s = 0.8 + R() * 0.8; put(tum, i, t[0], t[1] - 0.02, t[2], R() * 6.28, s, s, s); });

    /* ---------------- 中央安全區：石台＋天青符文環＋四座風車（轉動） ---------------- */
    var C0 = byId.C, pad = K.landingPad(THREE, { radius: 3.4, ring: 0x9fe8ff, stone: [176, 178, 186], speck: "#7a9aaa", y: C0.top });
    root.add(pad.group);
    var mills = [], postMat = new THREE.MeshStandardMaterial({ color: col(0xe8e2d4), roughness: 0.7 }), bladeMat = new THREE.MeshStandardMaterial({ color: col(0xffffff), roughness: 0.6, side: THREE.DoubleSide });
    var bladeCols = [0x9fe8ff, 0xffd6e8, 0xfff2b0, 0xc8f0c0];
    for (q = 0; q < 4; q++) {
      var am = q / 4 * 6.283 + Math.PI / 4, xm = Math.cos(am) * 8, zm = Math.sin(am) * 8, ym = topAt(C0, xm, zm);
      var post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 2.4, 8), postMat); post.position.set(xm, ym + 1.2, zm); post.castShadow = true; root.add(post);
      var hub = new THREE.Group(); hub.position.set(xm, ym + 2.4, zm); hub.rotation.y = -am + Math.PI / 2; root.add(hub);
      var rot = new THREE.Group(); hub.add(rot);
      for (var bl = 0; bl < 4; bl++) { var b = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.75), bl % 2 ? bladeMat : new THREE.MeshStandardMaterial({ color: col(bladeCols[q]), roughness: 0.6, side: THREE.DoubleSide })); b.position.y = 0.4; var arm = new THREE.Group(); arm.rotation.z = bl * Math.PI / 2; b.rotation.y = 0.5; arm.add(b); rot.add(arm); }
      mills.push(rot); obstacles.push({ x: xm, z: zm, r: 0.25, h: ym + 2.6, id: "mill" });
    }

    /* ---------------- 雲海（y≈2，流動、邊緣淡出）＋雲團 ---------------- */
    var cloudMat = K.fogShader(THREE, {
      transparent: true, depthWrite: false,
      uniforms: { uT: { value: 0 } },
      vertexShader: "#include <fog_pars_vertex>\nvarying vec2 vW; void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}",
      fragmentShader: "#include <fog_pars_fragment>\nuniform float uT; varying vec2 vW;" +
        "float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }" +
        "float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hs(i), hs(i + vec2(1.0, 0.0)), f.x), mix(hs(i + vec2(0.0, 1.0)), hs(i + vec2(1.0, 1.0)), f.x), f.y); }" +
        "void main(){ vec2 p = vW * 0.06 + vec2(uT * 0.04, uT * 0.01); float n = vn(p) * 0.55 + vn(p * 2.3 + 5.0) * 0.3 + vn(p * 5.1 - uT * 0.03) * 0.15;" +
        " float e = 1.0 - smoothstep(40.0, 50.0, max(abs(vW.x), abs(vW.y)));" +
        " vec3 c = mix(vec3(0.82, 0.9, 0.98), vec3(1.0), smoothstep(0.4, 0.8, n));" +
        " gl_FragColor = vec4(c, (0.55 + 0.4 * n) * e);\n#include <fog_fragment>\n}"
    });
    var cgeo = new THREE.PlaneGeometry(100, 100, 1, 1); cgeo.rotateX(-Math.PI / 2);
    var cloud = new THREE.Mesh(cgeo, cloudMat); cloud.position.y = 2; cloud.renderOrder = 2; root.add(cloud);
    var puffTex = K.canvasTex(THREE, 128, function (g, s) { var gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, "rgba(255,255,255,0.95)"); gr.addColorStop(0.6, "rgba(255,255,255,0.45)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, s, s); });
    var puffs = [];
    for (q = 0; q < (low ? 12 : 26); q++) {
      var pz = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, opacity: 0.8, depthWrite: false, fog: true }));
      pz.userData = { x: (R() * 2 - 1) * 44, z: (R() * 2 - 1) * 44, y: 1 + R() * 3, s: 8 + R() * 10, v: 0.4 + R() * 0.6 }; pz.renderOrder = 3; root.add(pz); puffs.push(pz);
    }

    /* ---------------- 風軌跡線（水平流動的光帶） ---------------- */
    var streakMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
      uniforms: { uT: { value: 0 } },
      vertexShader: "attribute float aPh; varying vec2 vUv; varying float vPh; varying float vE; void main(){ vUv = uv; vPh = aPh; vec4 wp = modelMatrix * vec4(position,1.0); vE = 1.0 - smoothstep(38.0, 48.0, max(abs(wp.x), abs(wp.z))); gl_Position = projectionMatrix * viewMatrix * wp; }",
      fragmentShader: "uniform float uT; varying vec2 vUv; varying float vPh; varying float vE; void main(){ float head = fract(uT * 0.22 + vPh); float d = vUv.x - head; d = d < 0.0 ? d + 1.0 : d;" +
        " float a = smoothstep(0.35, 0.0, d) * smoothstep(0.0, 0.02, d + 0.02) * (1.0 - abs(vUv.y - 0.5) * 2.0) * vE * 0.55; gl_FragColor = vec4(vec3(0.9, 0.98, 1.0) * a, a); }"
    });
    var NS = low ? 22 : 46, sP = [], sU = [], sPh = [], sI = [];
    for (q = 0; q < NS; q++) {
      var L = 10 + R() * 14, sx0 = (R() * 2 - 1) * 38, sz0 = (R() * 2 - 1) * 38, sy0 = 3 + R() * 34, curve = (R() - 0.5) * 3, ph = R(), base = sP.length / 3;
      for (var sgi = 0; sgi <= 16; sgi++) {
        var u = sgi / 16, xx = sx0 - L / 2 + L * u, zz = sz0 + Math.sin(u * 3.1416) * curve, yy = sy0 + Math.sin(u * 6.28 + ph * 6) * 0.4;
        sP.push(xx, yy - 0.04, zz, xx, yy + 0.04, zz); sU.push(u, 0, u, 1); sPh.push(ph, ph);
        if (sgi < 16) { var b0 = base + sgi * 2; sI.push(b0, b0 + 2, b0 + 1, b0 + 1, b0 + 2, b0 + 3); }
      }
    }
    var sGeo = new THREE.BufferGeometry(); sGeo.setAttribute("position", new THREE.Float32BufferAttribute(sP, 3)); sGeo.setAttribute("uv", new THREE.Float32BufferAttribute(sU, 2)); sGeo.setAttribute("aPh", new THREE.Float32BufferAttribute(sPh, 1)); sGeo.setIndex(sI);
    var streaks = new THREE.Mesh(sGeo, streakMat); streaks.frustumCulled = false; streaks.renderOrder = 9; root.add(streaks);

    /* ---------------- 花瓣與氣流粒子（順著風飄，跟著角色 40 m 範圍循環） ---------------- */
    var NP = low ? 260 : 650, ppos = new Float32Array(NP * 3), ps = new Float32Array(NP);
    for (q = 0; q < NP; q++) { ppos[q * 3] = (R() * 2 - 1) * 20; ppos[q * 3 + 1] = (R() * 2 - 1) * 9; ppos[q * 3 + 2] = (R() * 2 - 1) * 20; ps[q] = R(); }
    var pGeo = new THREE.BufferGeometry(); pGeo.setAttribute("position", new THREE.BufferAttribute(ppos, 3)); pGeo.setAttribute("aSeed", new THREE.BufferAttribute(ps, 1));
    var pMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false,
      uniforms: { uT: { value: 0 }, uFocus: { value: new THREE.Vector3() }, uScale: { value: 1 } },
      vertexShader: "attribute float aSeed; uniform float uT; uniform vec3 uFocus; uniform float uScale; varying float vA; varying float vS; varying float vR;" +
        "void main(){ vec3 p = position; p.x += uT * (2.2 + 1.6 * aSeed); p.y += sin(uT * (0.8 + aSeed) + aSeed * 30.0) * 1.2; p.z += sin(uT * 0.5 + aSeed * 11.0) * 2.0;" +
        " vec3 wp = vec3(p.x + floor((uFocus.x - p.x) / 40.0 + 0.5) * 40.0, p.y + uFocus.y + 2.0, p.z + floor((uFocus.z - p.z) / 40.0 + 0.5) * 40.0);" +
        " vA = 1.0 - smoothstep(40.0, 50.0, max(abs(wp.x), abs(wp.z))); vS = aSeed; vR = uT * (2.0 + aSeed * 4.0) + aSeed * 20.0;" +
        " vec4 mv = viewMatrix * vec4(wp, 1.0); gl_PointSize = (4.0 + 5.0 * aSeed) * uScale * 10.0 / -mv.z; gl_Position = projectionMatrix * mv; }",
      fragmentShader: "varying float vA; varying float vS; varying float vR; void main(){ vec2 d = gl_PointCoord - 0.5; float c = cos(vR), s = sin(vR); d = vec2(c * d.x - s * d.y, s * d.x + c * d.y); d.x *= 1.0 + 1.2 * abs(sin(vR * 0.7));" +
        " float a = smoothstep(0.5, 0.35, length(d * vec2(1.0, 2.0))) * vA; vec3 col = vS < 0.55 ? vec3(1.0, 0.82, 0.88) : vS < 0.8 ? vec3(1.0) : vec3(1.0, 0.95, 0.7); if (a < 0.02) discard; gl_FragColor = vec4(col, a * 0.9); }"
    });
    var petals = new THREE.Points(pGeo, pMat); petals.frustumCulled = false; petals.renderOrder = 9; root.add(petals);

    /* ---------------- 島邊漂浮的碎石（上下浮動、慢慢轉） ---------------- */
    var debris = [], dGeo = new THREE.DodecahedronGeometry(0.5, 0);
    ISLANDS.forEach(function (I) { var n = Math.max(2, Math.round(I.R / 2.5)); for (var t = 0; t < n; t++) { var a = R() * 6.28; debris.push({ I: I, a: a, r: I.R + 1.5 + R() * 3, y: I.top - 2 - R() * I.R, s: 0.4 + R() * 0.9, ph: R() * 6, sp: (R() - 0.5) * 0.08 }); } });
    var dm = inst(dGeo, stoneMat, debris.length, false);

    return {
      root: root, groundAt: groundAt, obstacles: obstacles, layered: true, collide: collide, fallY: 3.5,
      stats: function () { return { islands: ISLANDS.length, bridges: bridges.length, stones: stones.length, trees: trees.length, tufts: tufts.length, streaks: NS, petals: NP, debris: debris.length, landingY: C0.top }; },
      update: function (dt, t, focus) {
        U.value = t; bridgeMat.uniforms.uT.value = t; cloudMat.uniforms.uT.value = t; streakMat.uniforms.uT.value = t; pMat.uniforms.uT.value = t;
        pMat.uniforms.uScale.value = Math.min(2, (w.innerHeight || 800) / 800 * (w.devicePixelRatio || 1));
        if (focus) pMat.uniforms.uFocus.value.set(focus.x, focus.y, focus.z);
        pad.update(t);
        mills.forEach(function (m, i) { m.rotation.z -= dt * (3 + 1.5 * Math.sin(t * 0.7 + i)); });
        puffs.forEach(function (p) { var d = p.userData; var x = ((d.x + t * d.v + 50) % 100 + 100) % 100 - 50; p.position.set(x, d.y, d.z); p.scale.set(d.s, d.s * 0.45, 1); p.material.opacity = 0.8 * K.edge(x, d.z); });
        debris.forEach(function (b, i) { b.a += b.sp * dt; put(dm, i, b.I.x + Math.cos(b.a) * b.r, b.y + Math.sin(t * 0.6 + b.ph) * 0.5, b.I.z + Math.sin(b.a) * b.r, t * 0.2 + b.ph, b.s, b.s, b.s, b.ph); });
        dm.instanceMatrix.needsUpdate = true;
      },
      dispose: function () {}
    };
  }
})(window);
