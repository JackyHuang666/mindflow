/* ============================================================================
 * 場景：火｜熔岩裂谷（fire-lava）— 100 × 100 × 100，原點在中心，地面基準 Y＝0
 *   地形層次：玄武岩台地（高 3～7 m，一層一層的岩棚）被兩條裂谷切開：
 *     主裂谷南北蜿蜒（離中心 15 m），支裂谷在北側東西橫越，谷底是 0.5 m 高的熔岩河，兩側焦黑峭壁。
 *   動態：熔岩流動發光（程式雜訊）、峭壁下緣與台地裂縫的發光脈動、上升火星、
 *         跟著角色移動的熔岩暖光（點光源閃爍）、中央火盆的火焰。
 *   中央安全區：半徑 7 m 平坦黑曜石台＋赤紅符文環，外圈半徑 8 m 四座火盆。
 *   全部程式建模；手機（ctx.low）自動減量（點光源只留 1 盞）。
 * ========================================================================== */
(function (w) {
  "use strict";
  var K = w.MFSceneKit; if (!K) return;

  K.register({
    id: "fire-lava", element: "fire", name: "火｜熔岩裂谷",
    bounds: { x: [-50, 50], y: [0, 100], z: [-50, 50] },
    landing: { radius: 7, spawn: [0, 0, 2.2], yaw: Math.PI },
    env: {
      background: "#4a2a22",
      fog: { color: "#4a2a22", near: 12, far: 66 },
      hemi: { sky: "#ffb48a", ground: "#2a1410", intensity: 0.65 },
      sun: { color: "#ffcf9a", intensity: 0.85 },
      fill: { color: "#ff7a40", intensity: 0.35 },
      exposure: 1.05, far: 140,
      bloom: { strength: 0.8, radius: 0.6, threshold: 0.7 }
    },
    create: create
  });

  var FLOOR = 0.2, LAVA = 0.55, FW = 2.6, TW = 6.4;              // 谷底高度、熔岩面、谷底半寬、谷口半寬
  function mainX(z) { return -20 * Math.sin(z * 0.04 + 0.9) - 6 * Math.sin(z * 0.11); }   // 主裂谷中心線 x(z)，z＝0 時約 -15.7
  function branchZ(x) { return 27 + 4 * Math.sin(x * 0.09 + 0.5); }                        // 支裂谷中心線 z(x)
  function riftD(x, z) {                                         // 到最近裂谷中心線的垂直距離（彎道處用斜率修正，谷寬一致）
    var sm = (mainX(z + 0.3) - mainX(z - 0.3)) / 0.6, dm = Math.abs(x - mainX(z)) / Math.sqrt(1 + sm * sm);
    if (x < mainX(z)) return dm;
    var sb = (branchZ(x + 0.3) - branchZ(x - 0.3)) / 0.6, db = Math.abs(z - branchZ(x)) / Math.sqrt(1 + sb * sb);
    return -2.5 * Math.log(Math.exp(-dm / 2.5) + Math.exp(-db / 2.5));   // 平滑取最小：交會處圓順，不留尖脊
  }

  function create(ctx) {
    var THREE = ctx.THREE, low = ctx.low;
    var root = new THREE.Group(), obstacles = [];
    var col = function (hex) { return new THREE.Color(hex).convertSRGBToLinear(); };
    var tmpC = new THREE.Color(), D = new THREE.Object3D(), R = K.rng(6661), U = { value: 0 };

    /* ---------------- 地形：岩棚台地＋裂谷 ---------------- */
    function shelves(x, z) {                                     // 一層一層的玄武岩棚（量化雜訊、陡坎）
      var q = (K.fbm(x * 0.03 + 7, z * 0.03 - 3, 101, 3) * 0.5 + 0.5) * 4, f = Math.floor(q), fr = q - f;
      return (f + K.smooth(0.72, 0.95, fr)) * 1.15;
    }
    function plateau(x, z) { return 2.8 + shelves(x, z) + 0.25 * K.noise(x * 0.4, z * 0.4, 103); }
    var HC = plateau(0, 0);
    function rawH(x, z) {
      var e = K.edge(x, z), lk = K.landing(x, z, 7, 5);
      var p = HC + (plateau(x, z) - HC) * lk, d = riftD(x, z);
      var wall = K.smooth(FW, TW, d);                          // 谷壁：底部和熔岩面平順相接、中段陡
      var h = FLOOR + (p - FLOOR) * wall;
      return Math.max(0, h * e);
    }
    var SEG = low ? 120 : 200, STEP = 100 / SEG, G = new Float32Array((SEG + 1) * (SEG + 1));
    for (var iy = 0; iy <= SEG; iy++) for (var ix = 0; ix <= SEG; ix++) G[iy * (SEG + 1) + ix] = rawH(-50 + ix * STEP, -50 + iy * STEP);
    function groundAt(x, z) {
      if (x <= -50 || x >= 50 || z <= -50 || z >= 50) return 0;
      var fx = (x + 50) / STEP, fz = (z + 50) / STEP, i = Math.min(SEG - 1, Math.floor(fx)), j = Math.min(SEG - 1, Math.floor(fz)), u = fx - i, v = fz - j;
      var a = G[j * (SEG + 1) + i], b = G[j * (SEG + 1) + i + 1], c = G[(j + 1) * (SEG + 1) + i], d = G[(j + 1) * (SEG + 1) + i + 1];
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    }
    var gGeo = new THREE.PlaneGeometry(100, 100, SEG, SEG); gGeo.rotateX(-Math.PI / 2);
    var gp = gGeo.attributes.position, gc = new Float32Array(gp.count * 3), glow = new Float32Array(gp.count);
    var cBas = col(0x2c2624), cBas2 = col(0x4a403a), cAsh = col(0x6a5e56), cScorch = col(0x1a1210), cHot = col(0x7a2a12), cFog = col(0x4a2a22);
    for (var k = 0; k < gp.count; k++) {
      var x = gp.getX(k), z = gp.getZ(k), ii = Math.round((x + 50) / STEP), jj = Math.round((z + 50) / STEP), h = G[jj * (SEG + 1) + ii];
      gp.setY(k, h);
      var hN = G[Math.min(SEG, jj + 1) * (SEG + 1) + ii], hE = G[jj * (SEG + 1) + Math.min(SEG, ii + 1)], slope = Math.hypot(hN - h, hE - h) / STEP;
      var n1 = K.fbm(x * 0.15, z * 0.15, 107, 2) * 0.5 + 0.5, d = riftD(x, z), e = K.edge(x, z);
      tmpC.copy(cBas).lerp(cBas2, n1 * 0.7).lerp(cAsh, K.smooth(0.7, 0.95, n1) * 0.5 * (1 - K.smooth(0.3, 0.8, slope)));   // 平台上灰色火山灰
      tmpC.lerp(cScorch, K.smooth(0.6, 1.4, slope) * 0.7);                                                                    // 峭壁焦黑
      var heat = (1 - K.smooth(FW - 0.5, FW + 3.5, d)) * (1 - K.smooth(FLOOR, FLOOR + 3, h));                              // 峭壁下緣被熔岩烤紅
      tmpC.lerp(cHot, heat * 0.8);
      tmpC.lerp(cFog, Math.pow(1 - e, 1.5) * 0.6);
      gc[k * 3] = tmpC.r; gc[k * 3 + 1] = tmpC.g; gc[k * 3 + 2] = tmpC.b;
      glow[k] = heat * e;
    }
    gGeo.setAttribute("color", new THREE.BufferAttribute(gc, 3)); gGeo.setAttribute("aGlow", new THREE.BufferAttribute(glow, 1)); gGeo.computeVertexNormals();
    var grain = K.canvasTex(THREE, 256, function (g, s) {
      g.fillStyle = "#d0d0d0"; g.fillRect(0, 0, s, s);
      for (var q = 0; q < 2200; q++) { var v = 120 + Math.random() * 135 | 0; g.fillStyle = "rgb(" + v + "," + v + "," + v + ")"; g.beginPath(); g.arc(Math.random() * s, Math.random() * s, 0.5 + Math.random() * 2.5, 0, 6.29); g.fill(); }
    }, 10);
    var cracks = K.canvasTex(THREE, 1024, function (g, s) {      // 台地上的發光裂縫（emissiveMap，黑底＋亮線）
      g.fillStyle = "#000"; g.fillRect(0, 0, s, s); g.lineCap = "round";
      for (var q = 0; q < 46; q++) {
        var x0 = Math.random() * s, y0 = Math.random() * s, a = Math.random() * 6.28, L = 40 + Math.random() * 150;
        g.strokeStyle = "rgba(255," + (110 + Math.random() * 80 | 0) + ",40," + (0.5 + Math.random() * 0.5) + ")"; g.lineWidth = 1 + Math.random() * 2.5;
        g.beginPath(); g.moveTo(x0, y0);
        for (var sgm = 0; sgm < 7; sgm++) { a += (Math.random() - 0.5) * 1.1; x0 += Math.cos(a) * L / 7; y0 += Math.sin(a) * L / 7; g.lineTo(x0, y0); }
        g.stroke();
      }
    }, 10);
    var tMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: grain, roughness: 0.95, emissive: col(0xff5a1a), emissiveMap: cracks, emissiveIntensity: 0.9 });
    tMat.onBeforeCompile = function (sh) {                       // 峭壁下緣熔岩熱光（頂點屬性 aGlow），脈動
      sh.uniforms.uT = U;
      sh.vertexShader = "attribute float aGlow; varying float vGlow; varying vec2 vXZ;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vGlow = aGlow; vXZ = position.xz;");
      sh.fragmentShader = "uniform float uT; varying float vGlow; varying vec2 vXZ;\n" + sh.fragmentShader.replace("#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\n float pulse = 0.75 + 0.25 * sin(uT * 1.7 + vXZ.x * 0.21 + vXZ.y * 0.17);" +
        " totalEmissiveRadiance *= pulse;" +
        " totalEmissiveRadiance += vec3(1.0, 0.32, 0.06) * vGlow * vGlow * 1.6 * pulse;");
    };
    var terrain = new THREE.Mesh(gGeo, tMat); terrain.receiveShadow = true; root.add(terrain);

    function inst(geo, mat, n, shadow) { var m = new THREE.InstancedMesh(geo, mat, Math.max(1, n)); m.count = n; m.castShadow = !!shadow; m.receiveShadow = true; root.add(m); return m; }
    function put(m, i, x, y, z, ry, sx, sy, sz) { D.position.set(x, y, z); D.rotation.set(0, ry || 0, 0); D.scale.set(sx, sy, sz); D.updateMatrix(); m.setMatrixAt(i, D.matrix); }

    /* ---------------- 熔岩河（兩條裂谷的谷底）：流動、結殼、發光 ---------------- */
    var lavaMat = K.fogShader(THREE, {
      toneMapped: false, side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 } },
      vertexShader: "#include <fog_pars_vertex>\nvarying vec2 vUv; void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}",
      fragmentShader: "#include <fog_pars_fragment>\nuniform float uT; varying vec2 vUv;" +
        "float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }" +
        "float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hs(i), hs(i + vec2(1.0, 0.0)), f.x), mix(hs(i + vec2(0.0, 1.0)), hs(i + vec2(1.0, 1.0)), f.x), f.y); }" +
        "float fb(vec2 p){ return vn(p) * 0.55 + vn(p * 2.1 + 3.7) * 0.3 + vn(p * 4.3 + 7.1) * 0.15; }" +
        "void main(){ vec2 q = vec2(vUv.x * 3.0, vUv.y * 0.35 - uT * 0.18);" +
        " float n = fb(q + vec2(fb(q * 1.7 + uT * 0.05), 0.0) * 0.8);" +
        " float crust = smoothstep(0.52, 0.72, n);" +
        " float edge = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);" +
        " vec3 hot = mix(vec3(2.4, 1.5, 0.45), vec3(1.6, 0.42, 0.08), smoothstep(0.25, 0.55, n));" +
        " vec3 c = mix(hot, vec3(0.09, 0.035, 0.02), crust * (0.55 + 0.4 * edge));" +
        " c *= 0.85 + 0.15 * sin(uT * 2.3 + vUv.y * 0.4);" +
        " gl_FragColor = vec4(c, 1.0);\n#include <fog_fragment>\n}"
    });
    function lavaStrip(pt, len, n, dy) {                         // pt(s) → {x, z, nx, nz}：沿中心線的帶狀網格；dy：支流略低，交會處不和主流重疊閃爍
      var P = [], UV = [], I = [], WL = FW + 1.0;
      for (var r = 0; r <= n; r++) {
        var a = pt(r / n);
        for (var sd = 0; sd <= 2; sd++) { var off = (sd / 2 - 0.5) * 2 * WL; P.push(a.x + a.nx * off, LAVA * K.edge(a.x, a.z) + 0.02 - (dy || 0), a.z + a.nz * off); UV.push(sd / 2, len * r / n); }
        if (r < n) for (sd = 0; sd < 2; sd++) { var b = r * 3 + sd; I.push(b, b + 3, b + 1, b + 1, b + 3, b + 4); }
      }
      var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I);
      var m = new THREE.Mesh(g, lavaMat); m.frustumCulled = false; root.add(m); return m;
    }
    lavaStrip(function (s) { var z = -50 + 100 * s, tx = mainX(z + 0.5) - mainX(z - 0.5), nx = 1 / Math.hypot(1, tx); return { x: mainX(z), z: z, nx: nx, nz: -tx * nx }; }, 100, low ? 160 : 240);
    var bx0 = mainX(27) - 1;                                     // 支裂谷：從主裂谷往東到邊緣
    lavaStrip(function (s) { var x = bx0 + (50 - bx0) * s, tz = branchZ(x + 0.5) - branchZ(x - 0.5), nz = 1 / Math.hypot(1, tz); return { x: x, z: branchZ(x), nx: -tz * nz, nz: nz }; }, 50 - bx0, low ? 90 : 140, 0.03);

    /* ---------------- 玄武岩柱群（谷口邊緣與台地上，六角柱） ---------------- */
    var colGeo = new THREE.CylinderGeometry(0.5, 0.55, 1, 6); colGeo.translate(0, 0.5, 0);
    var colPos = [], clusters = K.scatter({ count: low ? 16 : 26, seed: 17, minDist: 7, landing: 9, margin: 4,
      weight: function (x, z) { var d = riftD(x, z); return d > TW + 0.5 ? (d < TW + 5 ? 1 : 0.35) : 0; } });
    clusters.forEach(function (c) {
      var n = 4 + (R() * 8 | 0);
      for (var q = 0; q < n; q++) {
        var a = q * 1.05 + R() * 0.4, rr = q ? 0.95 + (q > 6 ? 0.95 : 0) : 0, x = c.x + Math.cos(a) * rr, z = c.z + Math.sin(a) * rr;
        if (riftD(x, z) < TW || Math.hypot(x, z) < 8.6) continue;
        colPos.push({ x: x, z: z, y: groundAt(x, z) - 0.3, h: (1.2 + R() * 3.2) * (q ? 0.8 : 1.25) });
      }
    });
    var cBc = col(0x3a3330);
    var cMat = new THREE.MeshStandardMaterial({ color: cBc, roughness: 0.85, flatShading: true, map: grain });
    var cmesh = inst(colGeo, cMat, colPos.length, true);
    colPos.forEach(function (c, i) { put(cmesh, i, c.x, c.y, c.z, R() * 1.05, 1, c.h + 0.3, 1); obstacles.push({ x: c.x, z: c.z, r: 0.55, h: c.y + c.h + 0.3, id: "basalt" }); });
    // 黑曜石碎塊（散落、不擋路）
    var obsGeo = new THREE.OctahedronGeometry(0.35, 0); obsGeo.scale(1, 1.6, 0.8);
    var shards = K.scatter({ count: low ? 40 : 90, seed: 23, minDist: 2, landing: 8, margin: 2, weight: function (x, z) { return riftD(x, z) > TW ? 1 : 0; } });
    var smesh = inst(obsGeo, new THREE.MeshStandardMaterial({ color: col(0x15121a), roughness: 0.25, metalness: 0.2, flatShading: true }), shards.length, false);
    shards.forEach(function (s, i) { D.position.set(s.x, groundAt(s.x, s.z) + 0.1, s.z); D.rotation.set((s.k - 0.5) * 0.8, s.k * 9, (R() - 0.5) * 0.8); var sc = 0.5 + s.k; D.scale.set(sc, sc, sc); D.updateMatrix(); smesh.setMatrixAt(i, D.matrix); });

    /* ---------------- 中央安全區：黑曜石台＋赤紅符文環＋四座火盆 ---------------- */
    var pad = K.landingPad(THREE, { radius: 3.4, ring: 0xff4a2a, stone: [58, 52, 56], speck: "#8a3a22", y: HC });
    root.add(pad.group);
    var bowlGeo = new THREE.CylinderGeometry(0.42, 0.22, 0.32, 10); bowlGeo.translate(0, 1.0, 0);
    var postGeo = new THREE.CylinderGeometry(0.12, 0.2, 0.85, 8); postGeo.translate(0, 0.42, 0);
    var NB = 4, bm = inst(bowlGeo, new THREE.MeshStandardMaterial({ color: col(0x2a2422), roughness: 0.6, metalness: 0.4 }), NB, true);
    var pm = inst(postGeo, new THREE.MeshStandardMaterial({ color: col(0x3a3330), roughness: 0.85 }), NB, true);
    var flameTex = K.canvasTex(THREE, 128, function (g, s) {
      var gr = g.createRadialGradient(s / 2, s * 0.72, 2, s / 2, s * 0.6, s * 0.5);
      gr.addColorStop(0, "rgba(255,240,180,1)"); gr.addColorStop(0.35, "rgba(255,150,40,0.85)"); gr.addColorStop(1, "rgba(255,60,0,0)");
      g.fillStyle = gr; g.beginPath(); g.moveTo(s / 2, 4); g.quadraticCurveTo(s * 0.95, s * 0.75, s / 2, s - 4); g.quadraticCurveTo(s * 0.05, s * 0.75, s / 2, 4); g.fill();
    });
    var flames = [];
    for (var q = 0; q < NB; q++) {
      var ab = q / NB * 6.283 + Math.PI / 4, xb = Math.cos(ab) * 8, zb = Math.sin(ab) * 8, yb = groundAt(xb, zb);
      put(bm, q, xb, yb, zb, 0, 1, 1, 1); put(pm, q, xb, yb, zb, 0, 1, 1, 1);
      obstacles.push({ x: xb, z: zb, r: 0.45, h: yb + 1.2, id: "brazier" });
      for (var f = 0; f < 2; f++) {
        var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: true }));
        sp.position.set(xb, yb + 1.45, zb); sp.userData.ph = R() * 10; sp.userData.f = f; root.add(sp); flames.push(sp);
      }
    }

    /* ---------------- 暖光：一盞跟著角色找最近的熔岩、一盞在中央（手機只留跟隨的那盞） ---------------- */
    var lavaLight = new THREE.PointLight(0xff6a2a, 2.2, 20, 1.6); lavaLight.position.set(mainX(0), 1.6, 0); root.add(lavaLight);
    var padLight = low ? null : new THREE.PointLight(0xff8a40, 1.2, 13, 1.8);
    if (padLight) { padLight.position.set(0, HC + 2, 0); root.add(padLight); }
    function nearestLava(px, pz) {
      var bx = mainX(pz), bz = pz, bd = Math.abs(px - bx);
      for (var dz = -6; dz <= 6; dz += 2) { var xx = mainX(pz + dz), dd = Math.hypot(px - xx, dz); if (dd < bd) { bd = dd; bx = xx; bz = pz + dz; } }
      if (px > bx0) { var zz = branchZ(px), d2 = Math.abs(pz - zz); if (d2 < bd) { bd = d2; bx = px; bz = zz; } }
      return { x: bx, z: bz, d: bd };
    }

    /* ---------------- 上升火星（跟著角色 40 m 範圍循環，邊緣淡出） ---------------- */
    var NP = low ? 300 : 750, ppos = new Float32Array(NP * 3), ps = new Float32Array(NP);
    for (q = 0; q < NP; q++) { ppos[q * 3] = (R() * 2 - 1) * 20; ppos[q * 3 + 1] = R() * 14; ppos[q * 3 + 2] = (R() * 2 - 1) * 20; ps[q] = R(); }
    var pGeo = new THREE.BufferGeometry(); pGeo.setAttribute("position", new THREE.BufferAttribute(ppos, 3)); pGeo.setAttribute("aSeed", new THREE.BufferAttribute(ps, 1));
    var pMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      uniforms: { uT: { value: 0 }, uFocus: { value: new THREE.Vector3() }, uScale: { value: 1 } },
      vertexShader: "attribute float aSeed; uniform float uT; uniform vec3 uFocus; uniform float uScale; varying float vA; varying float vS;" +
        "void main(){ vec3 p = position; p.y = mod(p.y + uT * (0.7 + 1.1 * aSeed), 14.0);" +
        " p.x += sin(uT * 0.9 + aSeed * 31.0) * 0.7 + p.y * 0.12; p.z += cos(uT * 0.7 + aSeed * 17.0) * 0.7;" +
        " vec3 wp = vec3(p.x + floor((uFocus.x - p.x) / 40.0 + 0.5) * 40.0, p.y + uFocus.y - 3.0, p.z + floor((uFocus.z - p.z) / 40.0 + 0.5) * 40.0);" +
        " float e = 1.0 - smoothstep(40.0, 50.0, max(abs(wp.x), abs(wp.z)));" +
        " vA = e * (1.0 - smoothstep(6.0, 14.0, p.y)) * (0.55 + 0.45 * sin(uT * (6.0 + aSeed * 8.0) + aSeed * 50.0)); vS = aSeed;" +
        " vec4 mv = viewMatrix * vec4(wp, 1.0); gl_PointSize = (3.5 + 5.5 * aSeed) * uScale * 10.0 / -mv.z; gl_Position = projectionMatrix * mv; }",
      fragmentShader: "varying float vA; varying float vS; void main(){ float a = smoothstep(0.5, 0.05, length(gl_PointCoord - 0.5)) * vA; vec3 c = mix(vec3(1.6, 0.55, 0.12), vec3(1.8, 1.25, 0.5), vS); gl_FragColor = vec4(c * a, a); }"
    });
    var embers = new THREE.Points(pGeo, pMat); embers.frustumCulled = false; embers.renderOrder = 9; root.add(embers);

    return {
      root: root, groundAt: groundAt, obstacles: obstacles,
      hazardAt: function (x, z, y) { return riftD(x, z) < FW + 0.3 && y < LAVA + 0.4; },   // 熔岩區：玩家灼燒、怪獸繞開
      burn: 10,                                                  // 熔岩灼燒：每秒扣 10
      stats: function () { return { basalt: colPos.length, shards: shards.length, embers: NP, lights: padLight ? 2 : 1, landingY: +HC.toFixed(2) }; },
      update: function (dt, t, focus) {
        U.value = t; lavaMat.uniforms.uT.value = t; pMat.uniforms.uT.value = t;
        pMat.uniforms.uScale.value = Math.min(2, (w.innerHeight || 800) / 800 * (w.devicePixelRatio || 1));
        if (focus) {
          pMat.uniforms.uFocus.value.set(focus.x, focus.y, focus.z);
          var nl = nearestLava(focus.x, focus.z);
          lavaLight.position.x += (nl.x - lavaLight.position.x) * Math.min(1, dt * 3); lavaLight.position.z += (nl.z - lavaLight.position.z) * Math.min(1, dt * 3);
          lavaLight.position.y = LAVA + 1.4;
        }
        lavaLight.intensity = 2.0 + 0.5 * Math.sin(t * 7.3) * Math.sin(t * 3.1) + 0.2 * Math.sin(t * 17.0);
        if (padLight) padLight.intensity = 1.1 + 0.25 * Math.sin(t * 9.1) * Math.sin(t * 4.3);
        flames.forEach(function (sp) {
          var d = sp.userData, fl = Math.sin(t * 11 + d.ph) * 0.08 + Math.sin(t * 5.3 + d.ph * 2) * 0.1;
          sp.scale.set((0.75 + fl) * (d.f ? 0.7 : 1), (1.2 + fl * 2) * (d.f ? 0.75 : 1), 1);
          sp.material.opacity = d.f ? 0.7 : 0.95;
        });
        pad.update(t);
      },
      dispose: function () {}
    };
  }
})(window);
