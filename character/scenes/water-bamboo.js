/* ============================================================================
 * 場景：水｜竹林溪澗（water-bamboo）— 100 × 100 × 100，原點在中心，地面基準 Y＝0
 *   地形層次：由北往南四階台地（每階約 2.4 m，陡坎處是岩壁），溪流兩岸隆起成谷。
 *   蜿蜒溪流貫穿南北（離中心 15 m），經過台地落差處變成小瀑布（流速變快、白色水花）。
 *   動態：水流（流動波紋、反光、半透明）、竹林隨風擺動（頂點著色器）、水面薄霧飄移、水面光點與瀑布水花。
 *   中央安全區：半徑 7 m 平坦石台＋水藍符文環，外圈半徑 8 m 六盞石燈籠。
 *   全部程式建模；手機（ctx.low）自動減量。
 * ========================================================================== */
(function (w) {
  "use strict";
  var K = w.MFSceneKit; if (!K) return;

  K.register({
    id: "water-bamboo", element: "water", name: "水｜竹林溪澗",
    bounds: { x: [-50, 50], y: [0, 100], z: [-50, 50] },
    landing: { radius: 7, spawn: [0, 0, 2.2], yaw: Math.PI },
    env: {                                                       // 場景專屬全域光影（只在練習場套用）
      background: "#a9c9c4",
      fog: { color: "#a9c9c4", near: 14, far: 70 },
      hemi: { sky: "#e4f4ee", ground: "#3a5a48", intensity: 0.85 },
      sun: { color: "#fff2d6", intensity: 1.0 },
      fill: { color: "#a8d4ff", intensity: 0.3 },
      exposure: 1.0, far: 140,
      bloom: { strength: 0.4, radius: 0.5, threshold: 0.85 }
    },
    create: create
  });

  var HW = 2.6;                                                  // 溪流半寬（m）
  function streamX(z) { return 22 * Math.sin(z * 0.045 + 0.75) + 4 * Math.sin(z * 0.12); }   // 溪流中心線 x(z)；z＝0 時約 15 m
  function streamD(x, z) { var s = (streamX(z + 0.3) - streamX(z - 0.3)) / 0.6; return Math.abs(x - streamX(z)) / Math.sqrt(1 + s * s); }   // 到溪流中心線的垂直距離
  function terrace(z) {                                          // 由南（低）往北（高）四階台地：平台＋陡坎
    var t = (z + 50) / 100 * 4 + 0.45, f = Math.floor(t), fr = t - f;
    return (f + K.smooth(0.86, 1.0, fr)) * 2.4;
  }

  function create(ctx) {
    var THREE = ctx.THREE, low = ctx.low;
    var root = new THREE.Group(), obstacles = [];
    var col = function (hex) { return new THREE.Color(hex).convertSRGBToLinear(); };
    var tmpC = new THREE.Color(), D = new THREE.Object3D(), R = K.rng(4242), U = { value: 0 };

    /* ---------------- 地形：台地＋溪谷＋河道 ---------------- */
    function baseH(x, z) {                                       // 沒挖河道前的地面
      var dx = streamD(x, z);
      return terrace(z) + 1.6 * K.smooth(6, 26, dx) + 0.6 * K.fbm(x * 0.06, z * 0.06, 77, 3) + 0.6;
    }
    var HC = baseH(0, 0);                                        // 中央安全區的高度（整片壓平到這個高度）
    function rawH(x, z) {
      var dx = streamD(x, z), e = K.edge(x, z), lk = K.landing(x, z, 7, 5);
      var h = HC + (baseH(x, z) - HC) * lk;
      h -= 1.05 * (1 - K.smooth(HW - 0.6, HW + 1.4, dx));        // 河道
      return Math.max(0, h * e);
    }
    var SEG = low ? 90 : 130, STEP = 100 / SEG, G = new Float32Array((SEG + 1) * (SEG + 1));
    for (var iy = 0; iy <= SEG; iy++) for (var ix = 0; ix <= SEG; ix++) G[iy * (SEG + 1) + ix] = rawH(-50 + ix * STEP, -50 + iy * STEP);
    function groundAt(x, z) {
      if (x <= -50 || x >= 50 || z <= -50 || z >= 50) return 0;
      var fx = (x + 50) / STEP, fz = (z + 50) / STEP, i = Math.min(SEG - 1, Math.floor(fx)), j = Math.min(SEG - 1, Math.floor(fz)), u = fx - i, v = fz - j;
      var a = G[j * (SEG + 1) + i], b = G[j * (SEG + 1) + i + 1], c = G[(j + 1) * (SEG + 1) + i], d = G[(j + 1) * (SEG + 1) + i + 1];
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    }
    function waterY(z) {                                         // 水面：河道中心原本地面往下 0.5 m（經過台地陡坎就成了瀑布）
      var x = streamX(z); return Math.max(0.05, (baseH(x, z) - 0.5) * K.edge(x, z));
    }
    var gGeo = new THREE.PlaneGeometry(100, 100, SEG, SEG); gGeo.rotateX(-Math.PI / 2);
    var gp = gGeo.attributes.position, gc = new Float32Array(gp.count * 3);
    var cGrass = col(0x5f8a4a), cGrass2 = col(0x86a85a), cWet = col(0x3c5a3e), cSand = col(0x9a9278), cRock = col(0x7a7f78), cFog = col(0xa9c9c4);
    for (var k = 0; k < gp.count; k++) {
      var x = gp.getX(k), z = gp.getZ(k), ii = Math.round((x + 50) / STEP), jj = Math.round((z + 50) / STEP), h = G[jj * (SEG + 1) + ii];
      gp.setY(k, h);
      var hN = G[Math.min(SEG, jj + 1) * (SEG + 1) + ii], hE = G[jj * (SEG + 1) + Math.min(SEG, ii + 1)], slope = Math.hypot(hN - h, hE - h) / STEP;
      var dx = streamD(x, z), n1 = K.fbm(x * 0.12, z * 0.12, 81, 2) * 0.5 + 0.5;
      tmpC.copy(cGrass).lerp(cGrass2, n1 * 0.8);
      tmpC.lerp(cWet, 1 - K.smooth(HW + 0.5, HW + 4, dx));                // 溪邊潮濕
      tmpC.lerp(cSand, (1 - K.smooth(HW - 0.4, HW + 0.8, dx)) * 0.85);     // 河床砂石
      tmpC.lerp(cRock, K.smooth(0.45, 0.9, slope) * 0.85);                 // 台地陡坎露出岩石
      tmpC.lerp(cFog, Math.pow(1 - K.edge(x, z), 1.5) * 0.7);
      gc[k * 3] = tmpC.r; gc[k * 3 + 1] = tmpC.g; gc[k * 3 + 2] = tmpC.b;
    }
    gGeo.setAttribute("color", new THREE.BufferAttribute(gc, 3)); gGeo.computeVertexNormals();
    var grain = K.canvasTex(THREE, 256, function (g, s) {
      g.fillStyle = "#d8d8d8"; g.fillRect(0, 0, s, s);
      for (var q = 0; q < 2600; q++) { var v = 150 + Math.random() * 105 | 0; g.fillStyle = "rgb(" + v + "," + v + "," + v + ")"; g.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 2.5, 1 + Math.random() * 5); }
    }, 30);
    var terrain = new THREE.Mesh(gGeo, new THREE.MeshStandardMaterial({ vertexColors: true, map: grain, roughness: 0.95 }));
    terrain.receiveShadow = true; root.add(terrain);

    function inst(geo, mat, n, shadow) { var m = new THREE.InstancedMesh(geo, mat, Math.max(1, n)); m.count = n; m.castShadow = !!shadow; m.receiveShadow = true; root.add(m); return m; }
    function put(m, i, x, y, z, ry, sx, sy, sz) { D.position.set(x, y, z); D.rotation.set(0, ry || 0, 0); D.scale.set(sx, sy, sz); D.updateMatrix(); m.setMatrixAt(i, D.matrix); }
    function vColors(geo, fn) { var p = geo.attributes.position, nr = geo.attributes.normal, c = new Float32Array(p.count * 3); for (var q = 0; q < p.count; q++) { fn(p.getX(q), p.getY(q), p.getZ(q), nr ? nr.getY(q) : 0, tmpC); c[q * 3] = tmpC.r; c[q * 3 + 1] = tmpC.g; c[q * 3 + 2] = tmpC.b; } geo.setAttribute("color", new THREE.BufferAttribute(c, 3)); }

    /* ---------------- 溪流：沿中心線的水面帶（流速依坡度，瀑布處白色水花） ---------------- */
    var NZ = low ? 160 : 260, pos = [], uv = [], slp = [], idx = [], WW = HW + 0.5;
    for (var r = 0; r <= NZ; r++) {
      var zz = -50 + 100 * r / NZ, xc = streamX(zz), yy = waterY(zz), dz = 0.6, sl = Math.abs(waterY(zz + dz) - waterY(zz - dz)) / (2 * dz);
      var tx = streamX(zz + 0.5) - streamX(zz - 0.5), nx = 1 / Math.hypot(1, tx), nz = -tx * nx;   // 垂直於流向
      for (var sd = 0; sd <= 4; sd++) {
        var u = sd / 4, off = (u - 0.5) * 2 * WW;
        pos.push(xc + nx * off, yy + (sd === 0 || sd === 4 ? 0.02 : 0), zz + nz * off); uv.push(u, 100 * r / NZ); slp.push(K.clamp(sl * 1.2, 0, 1));
      }
      if (r < NZ) for (sd = 0; sd < 4; sd++) { var a = r * 5 + sd; idx.push(a, a + 5, a + 1, a + 1, a + 5, a + 6); }
    }
    var wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); wGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); wGeo.setAttribute("aSlope", new THREE.Float32BufferAttribute(slp, 1)); wGeo.setIndex(idx);
    var wMat = K.fogShader(THREE, {
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 } },
      vertexShader: "#include <fog_pars_vertex>\nattribute float aSlope; varying vec2 vUv; varying float vS; varying vec3 vW;" +
        "void main(){ vUv = uv; vS = aSlope; vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}",
      fragmentShader: "#include <fog_pars_fragment>\nuniform float uT; varying vec2 vUv; varying float vS; varying vec3 vW;" +
        "void main(){ float flow = vUv.y * 0.9 - uT * (1.2 + 5.0 * vS);" +
        " float n = sin(vUv.x * 13.0 + sin(flow * 1.7) * 2.0) * sin(flow * 2.6 + vUv.x * 4.0);" +
        " float n2 = sin(vUv.x * 31.0 - flow * 4.1 + sin(vUv.y * 0.7)) * 0.5 + 0.5;" +
        " float edge = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);" +
        " vec3 deep = vec3(0.07, 0.30, 0.34), shal = vec3(0.32, 0.66, 0.66);" +
        " vec3 c = mix(deep, shal, 0.35 + 0.25 * n + 0.2 * (1.0 - edge));" +
        " c += vec3(0.55, 0.75, 0.8) * smoothstep(0.6, 1.0, n) * 0.35;" +
        " float glint = pow(max(0.0, sin(flow * 7.0 + vUv.x * 23.0) * sin(vUv.y * 1.3 + uT * 0.8)), 24.0);" +
        " c += vec3(1.0) * glint * 0.7;" +
        " float foam = clamp(vS * 1.6, 0.0, 1.0) * (0.55 + 0.45 * n2) + (1.0 - edge) * 0.35 * n2;" +
        " c = mix(c, vec3(0.92, 0.97, 1.0), clamp(foam, 0.0, 0.9));" +
        " gl_FragColor = vec4(c, (0.62 + 0.3 * clamp(foam, 0.0, 1.0)) * (0.35 + 0.65 * edge));\n#include <fog_fragment>\n}"
    });
    var water = new THREE.Mesh(wGeo, wMat); water.renderOrder = 6; water.frustumCulled = false; root.add(water);

    /* ---------------- 竹林：一叢一叢的竹竿＋竹葉，頂點著色器擺動 ---------------- */
    function sway(mat, amp) {                                    // 竹竿越高擺越大；竹葉用固定幅度（和竹竿頂端一致）
      mat.onBeforeCompile = function (sh) {
        sh.uniforms.uT = U;
        sh.vertexShader = "uniform float uT;\n" + sh.vertexShader.replace("#include <begin_vertex>",
          "#include <begin_vertex>\n float hh = " + (amp == null ? "clamp(position.y, 0.0, 1.0)" : "1.0") + "; float k = hh * hh;" +
          " vec2 ip = vec2(instanceMatrix[3][0], instanceMatrix[3][2]); float ph = ip.x * 0.31 + ip.y * 0.23;" +
          " float a = " + (amp == null ? "0.55" : amp.toFixed(3)) + ";" +
          " transformed.x += (sin(uT * 1.25 + ph) * 0.8 + sin(uT * 2.9 + ph * 1.7) * 0.2) * k * a;" +
          " transformed.z += cos(uT * 1.05 + ph * 1.3) * k * a * 0.6;");
      };
      return mat;
    }
    var nodeTex = K.canvasTex(THREE, 64, function (g, s) {       // 竹節（沿高度的深色環，直向重複）
      var gr = g.createLinearGradient(0, 0, 0, s); gr.addColorStop(0, "#5e8a3a"); gr.addColorStop(0.5, "#86ad52"); gr.addColorStop(1, "#6e9a44"); g.fillStyle = gr; g.fillRect(0, 0, s, s);
      g.fillStyle = "#3e5e26"; g.fillRect(0, s - 4, s, 3); g.fillStyle = "#b8cf86"; g.fillRect(0, s - 7, s, 2);
    });
    nodeTex.repeat.set(1, 9);
    var culmGeo = new THREE.CylinderGeometry(0.06, 0.085, 1, 7, 1, true); culmGeo.translate(0, 0.5, 0);
    var groves = K.scatter({ count: low ? 22 : 34, seed: 9, minDist: 6, landing: 9, pad: 1, margin: 3, weight: function (x, z) { return K.smooth(HW + 2.5, HW + 6, Math.abs(x - streamX(z))); } });
    var culms = [];
    groves.forEach(function (g) {
      var n = (low ? 5 : 7) + (R() * (low ? 4 : 7) | 0);
      for (var q = 0; q < n; q++) {
        var a = R() * 6.28, rr = Math.sqrt(R()) * 2.6, x = g.x + Math.cos(a) * rr, z = g.z + Math.sin(a) * rr;
        if (Math.abs(x - streamX(z)) < HW + 1.5 || Math.hypot(x, z) < 8.5) continue;
        culms.push({ x: x, z: z, y: groundAt(x, z) - 0.1, h: 7 + R() * 5.5, s: 0.85 + R() * 0.5 });
      }
    });
    var culmMat = sway(new THREE.MeshStandardMaterial({ map: nodeTex, roughness: 0.6 }));
    var cm = inst(culmGeo, culmMat, culms.length, true);
    culms.forEach(function (c, i) { put(cm, i, c.x, c.y, c.z, R() * 6.28, c.s, c.h, c.s); obstacles.push({ x: c.x, z: c.z, r: 0.13 * c.s + 0.05, h: c.y + c.h, id: "bamboo" }); });
    var sprayGeo = (function () {                               // 竹葉：向下垂的細長葉片
      var P = [], C = [], cA = col(0x3f7a2e), cB = col(0x9ccf5e);
      for (var f = 0; f < 16; f++) {
        var a = f / 16 * 6.283 + (f % 3) * 0.4, L = 0.7 + (f % 4) * 0.12, droop = -0.35 - (f % 3) * 0.12, y0 = -(f % 5) * 0.25;
        var ca = Math.cos(a), sa = Math.sin(a), wd = 0.07;
        var p0 = [0, y0, 0], p1 = [ca * L * 0.5 - sa * wd, y0 + droop * 0.3, sa * L * 0.5 + ca * wd], p2 = [ca * L, y0 + droop, sa * L], p3 = [ca * L * 0.5 + sa * wd, y0 + droop * 0.3, sa * L * 0.5 - ca * wd];
        [p0, p1, p2, p0, p2, p3].forEach(function (pp, n) { P.push(pp[0], pp[1], pp[2]); tmpC.copy(cA).lerp(cB, n === 2 || n === 4 ? 1 : n === 0 || n === 3 ? 0 : 0.5); C.push(tmpC.r, tmpC.g, tmpC.b); });
      }
      var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); return g;
    })();
    var leafTop = inst(sprayGeo, sway(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), 0.55), culms.length, false);
    var leafMid = inst(sprayGeo, sway(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), 0.55 * 0.64), culms.length, false);
    culms.forEach(function (c, i) { var s = 1.3 + R() * 0.6; put(leafTop, i, c.x, c.y + c.h, c.z, R() * 6.28, s, s, s); put(leafMid, i, c.x, c.y + c.h * 0.8, c.z, R() * 6.28, s * 0.9, s * 0.9, s * 0.9); });

    /* ---------------- 溪石：河岸石塊＋傳送區旁的跳石 ---------------- */
    var stoneGeo = new THREE.DodecahedronGeometry(1, 1), sp = stoneGeo.attributes.position;
    for (var q = 0; q < sp.count; q++) { var a1 = sp.getX(q), b1 = sp.getY(q), c1 = sp.getZ(q), s1 = 1 + 0.18 * K.noise(a1 * 2 + b1, c1 * 2, 91); sp.setXYZ(q, a1 * s1, b1 * s1 * 0.6, c1 * s1); }
    stoneGeo.computeVertexNormals();
    var cSt = col(0x8a8f88), cSt2 = col(0x5f6660), cStM = col(0x5d7a3e);
    vColors(stoneGeo, function (x, y, z, ny, c) { c.copy(cSt).lerp(cSt2, K.noise(x * 3, z * 3, 93) * 0.5 + 0.5).lerp(cStM, K.smooth(0.5, 0.9, ny) * 0.5); });
    var banks = K.scatter({ count: low ? 40 : 70, seed: 21, minDist: 2.2, landing: 8, margin: 2, weight: function (x, z) { var d = Math.abs(x - streamX(z)); return d > HW - 0.8 && d < HW + 3 ? 1 : 0; } });
    var hop = [];                                                // 跳石：z＝0 附近橫越溪流
    for (q = 0; q < 4; q++) { var zq = -0.5 + q * 0.2, xq = streamX(zq) - HW + 0.7 + q * 1.3; hop.push({ x: xq, z: zq, k: 0.4 }); }
    var sm = inst(stoneGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, map: grain }), banks.length + hop.length, true);
    banks.forEach(function (s, i) { var sz = 0.35 + s.k * 0.9; put(sm, i, s.x, groundAt(s.x, s.z) + sz * 0.1, s.z, s.k * 9, sz * 1.2, sz, sz); if (sz > 0.6) obstacles.push({ x: s.x, z: s.z, r: sz, h: groundAt(s.x, s.z) + sz * 0.7, id: "rock" }); });
    hop.forEach(function (s, i) { put(sm, banks.length + i, s.x, waterY(s.z) + 0.02, s.z, i * 1.7, 0.6, 0.35, 0.55); });

    /* ---------------- 中央安全區：石台＋水藍符文環＋六盞石燈籠 ---------------- */
    var pad = K.landingPad(THREE, { radius: 3.4, ring: 0x4aa8ff, stone: [150, 156, 150], speck: "#5d7a4e", y: HC });
    root.add(pad.group);
    var lanBase = new THREE.BoxGeometry(0.34, 0.9, 0.34); lanBase.translate(0, 0.45, 0);
    var lanCap = new THREE.BoxGeometry(0.42, 0.32, 0.42); lanCap.translate(0, 1.06, 0);
    var lanRoof = new THREE.ConeGeometry(0.38, 0.28, 4); lanRoof.rotateY(Math.PI / 4); lanRoof.translate(0, 1.36, 0);
    var NL = 6, lb = inst(lanBase, new THREE.MeshStandardMaterial({ color: col(0x8e938c), roughness: 0.9, map: grain }), NL, true);
    var lroof = inst(lanRoof, new THREE.MeshStandardMaterial({ color: col(0x6e736c), roughness: 0.9 }), NL, true);
    var lampMat = new THREE.MeshStandardMaterial({ color: col(0xfff0c8), emissive: col(0xffd890), emissiveIntensity: 1.1 });
    var lc = inst(lanCap, lampMat, NL, false);
    for (q = 0; q < NL; q++) {
      var al = q / NL * 6.283 + 0.26, xl = Math.cos(al) * 8, zl = Math.sin(al) * 8, yl = groundAt(xl, zl);
      [lb, lroof, lc].forEach(function (m) { put(m, q, xl, yl, zl, al, 1, 1, 1); });
      obstacles.push({ x: xl, z: zl, r: 0.3, h: yl + 1.5, id: "lantern" });
    }

    /* ---------------- 水面薄霧（貼著溪面飄移） ---------------- */
    var mistTex = K.canvasTex(THREE, 128, function (g, s) { var gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, "rgba(255,255,255,0.9)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, s, s); });
    var mists = [];
    for (q = 0; q < (low ? 10 : 22); q++) {
      var spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTex, color: 0xeaf6f4, transparent: true, opacity: 0.22, depthWrite: false, fog: true }));
      spr.userData.s = R() * 100; spr.userData.v = 0.5 + R() * 0.6; spr.userData.o = (R() - 0.5) * HW; spr.renderOrder = 7; root.add(spr); mists.push(spr);
    }

    /* ---------------- 水面光點＋瀑布水花（Points） ---------------- */
    var NP = low ? 300 : 700, ppos = new Float32Array(NP * 3), pk = new Float32Array(NP), ps = new Float32Array(NP);
    var risers = [-38, -13, 12, 37];                    // 台地陡坎（瀑布）的位置
    for (q = 0; q < NP; q++) {
      var fall = q % 3 === 0, zp = fall ? risers[q % 4] + (R() - 0.5) * 3 : -48 + R() * 96, xp = streamX(zp) + (R() - 0.5) * 2 * HW * 0.9;
      ppos[q * 3] = xp; ppos[q * 3 + 1] = waterY(zp) + (fall ? 0 : 0.05 + R() * 0.9); ppos[q * 3 + 2] = zp; pk[q] = fall ? 1 : 0; ps[q] = R();
    }
    var pGeo = new THREE.BufferGeometry(); pGeo.setAttribute("position", new THREE.BufferAttribute(ppos, 3)); pGeo.setAttribute("aK", new THREE.BufferAttribute(pk, 1)); pGeo.setAttribute("aSeed", new THREE.BufferAttribute(ps, 1));
    var pMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      uniforms: { uT: { value: 0 }, uScale: { value: 1 } },
      vertexShader: "attribute float aK; attribute float aSeed; uniform float uT; uniform float uScale; varying float vA; varying float vK;" +
        "void main(){ vec3 p = position; vK = aK; float tw = 0.5 + 0.5 * sin(uT * (1.5 + aSeed * 3.0) + aSeed * 40.0);" +
        " if (aK > 0.5) { float f = fract(aSeed * 7.0 + uT * (0.5 + aSeed * 0.4)); p.y += 1.6 * (1.0 - f) * (1.0 - f) - 0.2; p.x += (aSeed - 0.5) * f * 1.5; vA = (1.0 - f) * 0.9; }" +
        " else { p.y += sin(uT * 0.8 + aSeed * 20.0) * 0.08; vA = tw * 0.8; }" +
        " vA *= 1.0 - smoothstep(40.0, 50.0, max(abs(p.x), abs(p.z)));" +
        " vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0); gl_PointSize = (aK > 0.5 ? 7.0 : 4.0 + 4.0 * aSeed) * uScale * 10.0 / -mv.z; gl_Position = projectionMatrix * mv; }",
      fragmentShader: "varying float vA; varying float vK; void main(){ float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * vA; vec3 c = mix(vec3(0.75, 0.95, 1.0), vec3(1.0), vK); gl_FragColor = vec4(c * a, a); }"
    });
    var sparks = new THREE.Points(pGeo, pMat); sparks.frustumCulled = false; sparks.renderOrder = 9; root.add(sparks);

    return {
      root: root, groundAt: groundAt, obstacles: obstacles,
      waterAt: function (x, z) { return streamD(x, z) < HW - 0.2 ? waterY(z) : null; },   // 釣魚用：水面高度
      stats: function () { return { culms: culms.length, groves: groves.length, rocks: banks.length, mist: mists.length, sparks: NP, waterRows: NZ, landingY: +HC.toFixed(2) }; },
      update: function (dt, t, focus) {
        U.value = t; wMat.uniforms.uT.value = t; pMat.uniforms.uT.value = t;
        pMat.uniforms.uScale.value = Math.min(2, (w.innerHeight || 800) / 800 * (w.devicePixelRatio || 1));
        pad.update(t);
        mists.forEach(function (m) {                             // 霧沿著溪流往南飄、循環；靠近邊緣淡出
          var d = m.userData; d.s = (d.s + dt * d.v) % 100; var zm = 50 - d.s, xm = streamX(zm) + d.o;
          m.position.set(xm, waterY(zm) + 0.5, zm); m.scale.set(6, 2.2, 1);
          m.material.opacity = 0.22 * K.edge(xm, zm) * (0.7 + 0.3 * Math.sin(t * 0.5 + d.v * 9));
        });
        lampMat.emissiveIntensity = 1.0 + 0.12 * Math.sin(t * 3.1) * Math.sin(t * 1.7);
      },
      dispose: function () {}
    };
  }
})(window);
