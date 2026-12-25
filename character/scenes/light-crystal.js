/* ============================================================================
 * 場景：光｜水晶洞窟（light-crystal）— 100 × 100 × 100，原點在中心，地面基準 Y＝0
 *   地形層次：中央高台（安全區）→ 一圈下沉的環形窪地 → 往岩壁一階一階升高的岩棚；
 *     環繞岩壁（半徑約 43 m）往上收成穹頂（頂高約 42 m），穹頂開了幾個天窗。
 *   動態：多組半透明發光晶簇（各自呼吸脈動、顏色青／紫／金白）、穹頂垂下的倒掛晶簇、
 *         天窗射下的定向光束（裡面有往上飄的光塵）、整個洞窟漂浮的光塵。Bloom 比其他場景強。
 *   中央安全區：半徑 7 m 平坦白石台＋金白符文環，外圈 6 根發光水晶柱。
 *   可走範圍：半徑 39 m（岩壁內）。
 * ========================================================================== */
(function (w) {
  "use strict";
  var K = w.MFSceneKit; if (!K) return;

  K.register({
    id: "light-crystal", element: "light", name: "光｜水晶洞窟", walkRadius: 39,
    bounds: { x: [-50, 50], y: [0, 100], z: [-50, 50] },
    landing: { radius: 7, spawn: [0, 0, 2.2], yaw: Math.PI },
    env: {
      background: "#120f22",
      fog: { color: "#1d1838", near: 12, far: 75 },
      hemi: { sky: "#9aa8ff", ground: "#1a1430", intensity: 0.5 },
      sun: { color: "#fff3d0", intensity: 0.65 },
      fill: { color: "#b48cff", intensity: 0.4 },
      exposure: 1.1, far: 140,
      bloom: { strength: 0.32, radius: 0.5, threshold: 0.8 }   // 2026-12-25 調暗（原 1.15／0.7／0.62，太刺眼）
    },
    create: create
  });

  var WALL = 43, WALL_H = 28, DOME = 14;                          // 岩壁半徑、岩壁高度、穹頂再往上的高度
  var SKY = [[14, -10], [-18, 6], [4, 22], [-6, -24], [24, 14]]; // 天窗（穹頂上的開口）水平位置
  function wallR(a) { return WALL + 2.2 * Math.sin(3 * a + 0.4) + 1.3 * Math.sin(7 * a + 1.3); }

  function create(ctx) {
    var THREE = ctx.THREE, low = ctx.low;
    var root = new THREE.Group(), obstacles = [], U = { value: 0 };
    var col = function (hex) { return new THREE.Color(hex).convertSRGBToLinear(); };
    var tmpC = new THREE.Color(), D = new THREE.Object3D(), R = K.rng(1111);

    /* ---------------- 地面：中央高台、環形窪地、外圈岩棚 ---------------- */
    var HC = 3.2;
    function rawH(x, z) {
      var r = Math.hypot(x, z), a = Math.atan2(z, x), n = K.fbm(x * 0.07, z * 0.07, 301, 3);
      var basin = -2.4 * K.smooth(9, 15, r) * (1 - K.smooth(20, 27, r));                 // 環形窪地
      var q = K.smooth(24, wallR(a) - 3, r) * 4.2, ledge = (Math.floor(q) + K.smooth(0.8, 1, q - Math.floor(q))) * 1.6;   // 往岩壁的階梯岩棚
      var h = HC + basin + ledge + 0.5 * n * K.smooth(8, 12, r);
      return Math.max(0, h * K.edge(x, z));
    }
    var SEG = low ? 100 : 150, STEP = 100 / SEG, G = new Float32Array((SEG + 1) * (SEG + 1));
    for (var iy = 0; iy <= SEG; iy++) for (var ix = 0; ix <= SEG; ix++) G[iy * (SEG + 1) + ix] = rawH(-50 + ix * STEP, -50 + iy * STEP);
    function groundAt(x, z) {
      if (x <= -50 || x >= 50 || z <= -50 || z >= 50) return 0;
      var fx = (x + 50) / STEP, fz = (z + 50) / STEP, i = Math.min(SEG - 1, Math.floor(fx)), j = Math.min(SEG - 1, Math.floor(fz)), u = fx - i, v = fz - j;
      var a = G[j * (SEG + 1) + i], b = G[j * (SEG + 1) + i + 1], c = G[(j + 1) * (SEG + 1) + i], d = G[(j + 1) * (SEG + 1) + i + 1];
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    }
    var gGeo = new THREE.PlaneGeometry(100, 100, SEG, SEG); gGeo.rotateX(-Math.PI / 2);
    var gp = gGeo.attributes.position, gc = new Float32Array(gp.count * 3);
    var cRk = col(0x3a3450), cRk2 = col(0x575070), cPale = col(0x8a86a8), cDeep = col(0x221d36);
    for (var k = 0; k < gp.count; k++) {
      var x = gp.getX(k), z = gp.getZ(k), ii = Math.round((x + 50) / STEP), jj = Math.round((z + 50) / STEP), h = G[jj * (SEG + 1) + ii];
      gp.setY(k, h);
      var hN = G[Math.min(SEG, jj + 1) * (SEG + 1) + ii], hE = G[jj * (SEG + 1) + Math.min(SEG, ii + 1)], slope = Math.hypot(hN - h, hE - h) / STEP;
      var n1 = K.fbm(x * 0.13, z * 0.13, 303, 2) * 0.5 + 0.5;
      tmpC.copy(cRk).lerp(cRk2, n1 * 0.8).lerp(cPale, K.smooth(0.7, 0.95, n1) * 0.5 * (1 - K.smooth(0.3, 0.7, slope))).lerp(cDeep, K.smooth(0.4, 1.0, slope) * 0.7 + K.smooth(2.5, 0.8, h) * 0.4);
      gc[k * 3] = tmpC.r; gc[k * 3 + 1] = tmpC.g; gc[k * 3 + 2] = tmpC.b;
    }
    gGeo.setAttribute("color", new THREE.BufferAttribute(gc, 3)); gGeo.computeVertexNormals();
    var grain = K.canvasTex(THREE, 256, function (g, s) { g.fillStyle = "#d4d4d4"; g.fillRect(0, 0, s, s); for (var q = 0; q < 2400; q++) { var v = 140 + Math.random() * 115 | 0; g.fillStyle = "rgb(" + v + "," + v + "," + v + ")"; g.beginPath(); g.arc(Math.random() * s, Math.random() * s, 0.5 + Math.random() * 2.2, 0, 6.29); g.fill(); } }, 12);
    var veins = K.canvasTex(THREE, 1024, function (g, s) {      // 岩面上的發光水晶脈（emissiveMap）
      g.fillStyle = "#000"; g.fillRect(0, 0, s, s); g.lineCap = "round";
      for (var q = 0; q < 34; q++) {
        var x0 = Math.random() * s, y0 = Math.random() * s, a = Math.random() * 6.28, L = 60 + Math.random() * 160;
        g.strokeStyle = ["rgba(120,240,255,", "rgba(190,150,255,", "rgba(255,240,190,"][q % 3] + (0.4 + Math.random() * 0.5) + ")"; g.lineWidth = 1 + Math.random() * 2;
        g.beginPath(); g.moveTo(x0, y0); for (var sg = 0; sg < 6; sg++) { a += (Math.random() - 0.5) * 0.9; x0 += Math.cos(a) * L / 6; y0 += Math.sin(a) * L / 6; g.lineTo(x0, y0); } g.stroke();
      }
    }, 12);
    var floorMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: grain, roughness: 0.8, emissive: col(0xffffff), emissiveMap: veins, emissiveIntensity: 0.55 });
    var terrain = new THREE.Mesh(gGeo, floorMat); terrain.receiveShadow = true; root.add(terrain);

    /* ---------------- 環繞岩壁＋穹頂（天窗處開口） ---------------- */
    (function shell() {
      var SA = low ? 72 : 110, SV = low ? 26 : 40, P = [], C = [], UV = [], I = [], cW = col(0x2c2640), cW2 = col(0x4a4266), cTop = col(0x1c1830);
      for (var j = 0; j <= SV; j++) for (var i = 0; i <= SA; i++) {
        var a = i / SA * 6.2832, v = j / SV, rw = wallR(a), rr, y;
        if (v < 0.6) { var t = v / 0.6; rr = rw * (1 - 0.06 * t); y = -1 + (WALL_H + 1) * t; }
        else { var u = (v - 0.6) / 0.4, ang = u * Math.PI / 2; rr = rw * 0.94 * Math.cos(ang); y = WALL_H + DOME * Math.sin(ang); }
        var bump = 1.6 * K.fbm(a * 4, v * 6, 307, 3); rr -= bump;
        P.push(Math.cos(a) * rr, y, Math.sin(a) * rr); UV.push(a * 6, v * 8);
        tmpC.copy(cW).lerp(cW2, K.noise(a * 9, v * 12, 309) * 0.5 + 0.5).lerp(cTop, K.smooth(0.55, 1, v));
        C.push(tmpC.r, tmpC.g, tmpC.b);
      }
      var row = SA + 1;
      for (j = 0; j < SV; j++) for (i = 0; i < SA; i++) {
        var a0 = j * row + i, cx = (P[a0 * 3] + P[(a0 + row + 1) * 3]) / 2, cy = (P[a0 * 3 + 1] + P[(a0 + row + 1) * 3 + 1]) / 2, cz = (P[a0 * 3 + 2] + P[(a0 + row + 1) * 3 + 2]) / 2;
        if (cy > WALL_H + 4 && SKY.some(function (s) { return Math.hypot(cx - s[0], cz - s[1]) < 4.2; })) continue;   // 天窗開口
        I.push(a0, a0 + row, a0 + 1, a0 + 1, a0 + row, a0 + row + 1);
      }
      var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals();
      var m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, map: grain, roughness: 0.9, side: THREE.DoubleSide, emissive: col(0xffffff), emissiveMap: veins, emissiveIntensity: 0.7 }));
      m.receiveShadow = true; root.add(m);
    })();

    /* ---------------- 晶簇：六角柱＋尖頂，各自呼吸脈動（顏色來自 instanceColor） ---------------- */
    var crystalGeo = (function () {
      var a = new THREE.CylinderGeometry(0.5, 0.5, 0.8, 6, 1, true); a.translate(0, 0.4, 0);
      var b = new THREE.ConeGeometry(0.5, 0.42, 6, 1, true); b.translate(0, 1.01, 0);
      var g = new THREE.BufferGeometry(), pa = a.toNonIndexed().attributes.position.array, pb = b.toNonIndexed().attributes.position.array, all = new Float32Array(pa.length + pb.length);
      all.set(pa); all.set(pb, pa.length); g.setAttribute("position", new THREE.BufferAttribute(all, 3)); g.computeVertexNormals(); a.dispose(); b.dispose(); return g;
    })();
    var PAL = [0x6ff0ff, 0xb98cff, 0xffe9a0, 0x9fd8ff];
    var cMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.84, flatShading: true, toneMapped: false });
    cMat.onBeforeCompile = function (sh) {                       // 自發光＝晶體顏色 × 呼吸脈動（相位依位置）；峰值 0.46，保留顏色、不燒成白色
      sh.uniforms.uT = U;
      sh.vertexShader = "varying vec3 vIC; varying float vPh;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vIC = instanceColor; vPh = instanceMatrix[3][0] * 0.21 + instanceMatrix[3][2] * 0.17 + instanceMatrix[3][1] * 0.3;");
      sh.fragmentShader = "uniform float uT; varying vec3 vIC; varying float vPh;\n" + sh.fragmentShader.replace("#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\n totalEmissiveRadiance += vIC * (0.32 + 0.14 * sin(uT * 1.3 + vPh));");
    };
    var CR = [];                                                 // [x, y, z, 寬, 高, ry, rx, rz, 顏色]
    // 水晶守護獸的地盤（位置在 monsters.js 的 guard.variants）：周圍不放晶簇，礦脈才看得清楚、守護獸也不會穿過水晶
    var gd = w.MF_MONSTERS ? w.MF_MONSTERS.list.filter(function (q) { return q.id === "guard"; })[0] : null, KEEP = gd ? gd.variants.map(function (v) { return v.home; }) : [];
    function cluster(cx, cz, size, palIdx, hang, cy) {
      var free = hang || !KEEP.some(function (p) { return Math.hypot(p[0] - cx, p[1] - cz) < 5 + size * 0.5; });
      var n = 4 + (R() * 6 | 0), base = hang ? cy : groundAt(cx, cz) - 0.15, colr = PAL[palIdx];
      for (var q = 0; q < n; q++) {
        var main = q === 0, a = R() * 6.28, lean = main ? R() * 0.2 : 0.35 + R() * 0.45, s = size * (main ? 1 : 0.35 + R() * 0.45), off = main ? 0 : size * (0.15 + R() * 0.2);
        if (free) CR.push([cx + Math.cos(a) * off, base, cz + Math.sin(a) * off, s * 0.42, s * (main ? 2.4 : 1.6 + R()), a, hang ? Math.PI + Math.cos(a) * lean : Math.cos(a) * lean, Math.sin(a) * lean, colr]);
      }
      if (!hang && free && size > 1.2) obstacles.push({ x: cx, z: cz, r: size * 0.5, h: base + size * 2.2, id: "crystal" });
    }
    var spots = K.scatter({ count: low ? 30 : 52, seed: 41, minDist: 4.5, landing: 10, margin: 6, weight: function (x, z) { var r = Math.hypot(x, z); return r < WALL - 6 ? 1 : 0; } });
    spots.forEach(function (s, i) { var r = Math.hypot(s.x, s.z), big = r > 28 ? 1.4 + s.k * 2.6 : 0.6 + s.k * 1.6; cluster(s.x, s.z, big, i % 4, false); });
    for (var gi = 0; gi < 4; gi++) { var ga = gi / 4 * 6.283 + 0.6, gr = 31 + R() * 4; cluster(Math.cos(ga) * gr, Math.sin(ga) * gr, 3.4 + R() * 1.2, gi % 3, false); }   // 巨型晶簇（5～9 m）
    for (gi = 0; gi < (low ? 8 : 16); gi++) {                   // 穹頂倒掛的晶簇
      var ha = R() * 6.28, hr = 10 + R() * 22, hy = WALL_H + DOME * Math.sin(Math.acos(Math.min(1, hr / (WALL * 0.94)))) - 1.5;
      if (SKY.some(function (s) { return Math.hypot(Math.cos(ha) * hr - s[0], Math.sin(ha) * hr - s[1]) < 6; })) continue;
      cluster(Math.cos(ha) * hr, Math.sin(ha) * hr, 0.9 + R() * 1.3, (gi + 1) % 4, true, hy);
    }
    // 中央安全區外圈 6 根水晶柱（半徑 8 m）
    var pillars = [];
    for (gi = 0; gi < 6; gi++) { var pa2 = gi / 6 * 6.283 + 0.26, px = Math.cos(pa2) * 8, pz = Math.sin(pa2) * 8; pillars.push([px, pz]); CR.push([px, groundAt(px, pz) - 0.1, pz, 0.32, 2.1, pa2, 0, 0, 0xffe9a0]); obstacles.push({ x: px, z: pz, r: 0.4, h: HC + 2.4, id: "pillar" }); }
    var cm = new THREE.InstancedMesh(crystalGeo, cMat, CR.length); cm.renderOrder = 5;
    CR.forEach(function (c, i) { D.position.set(c[0], c[1], c[2]); D.rotation.set(c[6], c[5], c[7]); D.scale.set(c[3], c[4], c[3]); D.updateMatrix(); cm.setMatrixAt(i, D.matrix); cm.setColorAt(i, tmpC.set(c[8]).convertSRGBToLinear()); });
    root.add(cm);

    /* ---------------- 中央安全區：白石台＋金白符文環 ---------------- */
    var pad = K.landingPad(THREE, { radius: 3.4, ring: 0xffe9a0, stone: [104, 100, 124], speck: "#6fa8d8", y: HC });
    root.add(pad.group);

    /* ---------------- 天窗光束（從開口直射到地面，加法混色、往下淡出） ---------------- */
    var beamMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, fog: false,
      uniforms: { uT: { value: 0 }, uColor: { value: col(0xfff4d6) } },
      vertexShader: "varying float vY; varying float vF; void main(){ vY = uv.y; vec4 wp = modelMatrix * vec4(position,1.0); vec3 n = normalize(mat3(modelMatrix) * normal); vF = pow(abs(dot(n, normalize(cameraPosition - wp.xyz))), 1.4); gl_Position = projectionMatrix * viewMatrix * wp; }",
      fragmentShader: "uniform float uT; uniform vec3 uColor; varying float vY; varying float vF; void main(){ float a = 0.3 * smoothstep(0.0, 0.3, vY) * (0.55 + 0.45 * vY) * vF * (0.85 + 0.15 * sin(uT * 0.9 + vY * 5.0)); gl_FragColor = vec4(uColor * a * 1.6, a); }"
    });
    var beams = [], motesP = [], motesS = [];
    SKY.forEach(function (s, i) {
      var top = WALL_H + DOME * Math.sin(Math.acos(Math.min(1, Math.hypot(s[0], s[1]) / (WALL * 0.94)))), gy = groundAt(s[0] * 0.92, s[1] * 0.92), L = top - gy;
      var g = new THREE.CylinderGeometry(3.6, 2.4, L, 22, 1, true); g.translate(0, L / 2, 0);
      var m = new THREE.Mesh(g, beamMat); m.position.set(s[0] * 0.92, gy, s[1] * 0.92); m.rotation.set(0, 0, 0); m.renderOrder = 8; m.frustumCulled = false; root.add(m); beams.push(m);
      for (var q = 0; q < (low ? 40 : 90); q++) { var a = R() * 6.28, rr = Math.sqrt(R()) * 2.6; motesP.push(s[0] * 0.92 + Math.cos(a) * rr, gy + R() * L, s[1] * 0.92 + Math.sin(a) * rr); motesS.push(R()); }
    });
    var NP = low ? 300 : 700;                                    // 洞窟裡漂浮的光塵
    for (var q2 = 0; q2 < NP; q2++) { var a3 = R() * 6.28, r3 = Math.sqrt(R()) * (WALL - 4); motesP.push(Math.cos(a3) * r3, 0.5 + R() * 20, Math.sin(a3) * r3); motesS.push(R() + 1); }   // aSeed ≥ 1＝一般光塵
    var mGeo = new THREE.BufferGeometry(); mGeo.setAttribute("position", new THREE.Float32BufferAttribute(motesP, 3)); mGeo.setAttribute("aSeed", new THREE.Float32BufferAttribute(motesS, 1));
    var mMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      uniforms: { uT: { value: 0 }, uScale: { value: 1 } },
      vertexShader: "attribute float aSeed; uniform float uT; uniform float uScale; varying float vA; varying float vB;" +
        "void main(){ vec3 p = position; float s = fract(aSeed); vB = step(1.0, aSeed);" +
        " if (vB < 0.5) { p.y += mod(uT * (0.25 + 0.3 * s) + s * 30.0, 6.0) - 3.0; } else { p.y += sin(uT * 0.3 + s * 20.0) * 0.8; p.x += sin(uT * 0.21 + s * 13.0) * 1.2; p.z += cos(uT * 0.17 + s * 7.0) * 1.2; }" +
        " vA = (0.45 + 0.55 * sin(uT * (1.0 + s * 2.5) + s * 50.0)) * (vB > 0.5 ? 0.7 : 1.0);" +
        " vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0); gl_PointSize = (vB > 0.5 ? 3.0 + 5.0 * s : 3.0 + 4.0 * s) * uScale * 10.0 / -mv.z; gl_Position = projectionMatrix * mv; }",
      fragmentShader: "varying float vA; varying float vB; void main(){ float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * vA; vec3 c = vB > 0.5 ? vec3(0.75, 0.95, 1.2) : vec3(1.4, 1.25, 0.9); gl_FragColor = vec4(c * a, a); }"
    });
    var motes = new THREE.Points(mGeo, mMat); motes.frustumCulled = false; motes.renderOrder = 9; root.add(motes);

    return {
      root: root, groundAt: groundAt, obstacles: obstacles,
      stats: function () { return { crystals: CR.length, clusters: spots.length + 4, beams: beams.length, motes: motesS.length, landingY: HC }; },
      update: function (dt, t) {
        U.value = t; beamMat.uniforms.uT.value = t; mMat.uniforms.uT.value = t;
        mMat.uniforms.uScale.value = Math.min(2, (w.innerHeight || 800) / 800 * (w.devicePixelRatio || 1));
        pad.update(t);
      },
      dispose: function () {}
    };
  }
})(window);
