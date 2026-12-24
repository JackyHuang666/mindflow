/*!
 * MFWorld Tree Hall — 世界樹 1F「晁海品質認證委員會」室內裝潢
 *   c.treeHall1F({ x, z, y, rot, K })：由 world-props.js 的 worldTreeGLB() 呼叫。
 *   座標：以世界樹中心為原點、跟著世界樹旋轉（rot），單位公尺；+Z＝大門（面向學院），−Z＝主背牆，−X＝左側證書牆，+X＝右側承諾牆。
 *   第 1 步：議事廳弧牆、深色石材地坪、金色同心圓光帶、生命樹徽章拼花（中央＝螺旋光梯）、C 形會議桌、委員椅、桌上平板、碰撞。
 *   第 2 步：主背牆（金色生命樹徽章、委員會字樣、樹藤拱柱、點點燈、發光蘑菇）、左側證書獎座牆（18 件證書／獎章、典藏櫃、獎座）、
 *          右側「我們的承諾」立柱牆與核心價值立柱；互動：坐委員席（c.interacts＋world.js 的 requestSit）、點證書看內容（c.clickables＋c.viewer）。
 *   質感優化：發光材質 HDR 提亮（泛光）、事先畫好的接觸陰影與暗角、洗牆光、吊燈光錐、穹頂光柱、藍色光霧、室內環境反射（world.js 拍一次），
 *            飾板牆面、地坪放射金線與菱形金飾、桌上名牌／資料夾／水杯、主背牆發光水晶、證書畫燈。
 *   第 3 步：右側景觀大落地窗（山水瀑布、流動水幕）、藍光洞穴造景拱門、生態植栽槽、天花（星空穹頂光圈、樹枝結構、點點燈）、金色光環吊燈。
 *   全部以程式生成（畫布貼圖），不需要外部素材。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld, P = NS.Ctx.prototype, rng = NS.util.rng, D2R = Math.PI / 180;

  // ── 版面（公尺；角度 φ 從 +Z 往 +X 量） ─────────────────────────
  var HALL = {
    floorR: 46,                                   // 深色石材地坪半徑（大廳岩壁內緣約 48 m）
    rings: [[3.5, 0.16, 0x7fe9ff], [9.4, 0.22, 0xe8c36a], [11.6, 0.14, 0xe8c36a], [19.5, 0.22, 0xe8c36a], [31, 0.18, 0xe8c36a], [43.5, 0.22, 0xe8c36a]],
    medal: [3.6, 9.2],                            // 生命樹拼花（內圈留給光梯、電梯井）
    table: { r0: 13.2, r1: 14.6, h: 0.76, gap: 30 },   // C 形會議桌：開口 ±30°（朝大門）
    chairR: 15.55, chairStep: 9, chairSpan: 135,  // 委員椅：主委席在 φ 180°，左右各 15 張
    sideWall: { r: 46.5, h: 8.5, arcs: [[28, 152], [208, 332]] },
    mainWall: { r: 28.5, h: 11, a0: 155, a1: 205 }
  };

  function canvasTex(THREE, N, draw, srgb, rep) {
    var c = document.createElement("canvas"); c.width = c.height = N; draw(c.getContext("2d"), N);
    var t = new THREE.CanvasTexture(c); if (srgb !== false) t.encoding = THREE.sRGBEncoding;
    if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); }
    return t;
  }
  // 深藍灰石材＋白／金色紋路
  function darkStone(g, N, seed, base) {
    var r = rng(seed); g.fillStyle = base || "#1b2736"; g.fillRect(0, 0, N, N);
    for (var i = 0; i < 26; i++) { var gr = g.createRadialGradient(r() * N, r() * N, 0, r() * N, r() * N, N * (0.15 + r() * 0.3)); gr.addColorStop(0, "rgba(70,100,135," + (0.12 + r() * 0.15) + ")"); gr.addColorStop(1, "rgba(20,30,45,0)"); g.fillStyle = gr; g.fillRect(0, 0, N, N); }
    for (var v = 0; v < 22; v++) {
      var gold = v % 4 === 0; g.strokeStyle = gold ? "rgba(225,190,110," + (0.45 + r() * 0.3) + ")" : "rgba(200,215,235," + (0.12 + r() * 0.25) + ")";
      g.lineWidth = (gold ? 1.2 : 0.6 + r() * 1.8) * N / 1024; g.beginPath();
      var x = r() * N, y = r() * N, a = r() * 6.28; g.moveTo(x, y);
      for (var s = 0; s < 9; s++) { a += (r() - 0.5) * 1.1; var L = N * (0.04 + r() * 0.08); var nx = x + Math.cos(a) * L, ny = y + Math.sin(a) * L; g.quadraticCurveTo(x + (r() - 0.5) * L, y + (r() - 0.5) * L, nx, ny); x = nx; y = ny; }
      g.stroke();
    }
  }
  function wood(g, N, seed, dark) {
    var r = rng(seed); g.fillStyle = dark ? "#3a2416" : "#7a4e2c"; g.fillRect(0, 0, N, N);
    for (var i = 0; i < 140; i++) {
      var y = r() * N, l = dark ? 18 + r() * 14 : 30 + r() * 22; g.strokeStyle = "hsla(" + (24 + r() * 8) + ",45%," + l + "%," + (0.25 + r() * 0.35) + ")";
      g.lineWidth = 0.6 + r() * 2.2; g.beginPath(); g.moveTo(0, y); for (var x = 0; x <= N; x += N / 8) g.lineTo(x, y + Math.sin(x / N * 6.28 * (1 + r())) * 3); g.stroke();
    }
  }
  // 生命樹拼花（俯視）：中央是光梯（樹幹），根與枝從中心往外放射，外圈兩道金框
  function medallion(g, N, seed) {
    var r = rng(seed), C = N / 2, R = N / 2; g.clearRect(0, 0, N, N);
    var gold = function (a) { return "rgba(232,196,110," + a + ")"; };
    g.strokeStyle = gold(1); g.lineCap = "round";
    [[0.985, 10], [0.94, 4], [0.41, 6]].forEach(function (q) { g.lineWidth = q[1] * N / 1024; g.beginPath(); g.arc(C, C, R * q[0], 0, 6.2832); g.stroke(); });
    function branch(x, y, a, len, wdt, depth) {
      var nx = x + Math.cos(a) * len, ny = y + Math.sin(a) * len, d = Math.hypot(nx - C, ny - C) / R;
      if (d > 0.92) { len *= (0.92 - Math.hypot(x - C, y - C) / R) / (d - Math.hypot(x - C, y - C) / R + 1e-3); nx = x + Math.cos(a) * len; ny = y + Math.sin(a) * len; }
      g.lineWidth = wdt; g.strokeStyle = gold(0.95); g.beginPath(); g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.cos(a + 0.25) * len * 0.5, y + Math.sin(a + 0.25) * len * 0.5, nx, ny); g.stroke();
      if (depth <= 0 || wdt < 1.2) { g.fillStyle = gold(0.9); for (var k = 0; k < 3; k++) { g.beginPath(); g.ellipse(nx + (r() - 0.5) * 14, ny + (r() - 0.5) * 14, 5 * N / 1024, 9 * N / 1024, a + r(), 0, 6.2832); g.fill(); } return; }
      var sp = 0.35 + r() * 0.25;
      branch(nx, ny, a - sp, len * (0.68 + r() * 0.1), wdt * 0.68, depth - 1);
      branch(nx, ny, a + sp, len * (0.68 + r() * 0.1), wdt * 0.68, depth - 1);
    }
    for (var i = 0; i < 10; i++) { var a = i / 10 * 6.2832 + 0.15, x = C + Math.cos(a) * R * 0.42, y = C + Math.sin(a) * R * 0.42; branch(x, y, a, R * 0.17, 9 * N / 1024, 4); }
    // 內圈：根系紋（細線往內收）
    g.lineWidth = 2 * N / 1024; g.strokeStyle = gold(0.7);
    for (var j = 0; j < 36; j++) { var b = j / 36 * 6.2832; g.beginPath(); g.moveTo(C + Math.cos(b) * R * 0.41, C + Math.sin(b) * R * 0.41); g.quadraticCurveTo(C + Math.cos(b + 0.12) * R * 0.38, C + Math.sin(b + 0.12) * R * 0.38, C + Math.cos(b + 0.2) * R * 0.365, C + Math.sin(b + 0.2) * R * 0.365); g.stroke(); }
  }

  /** 環形扇區（公尺；角度用 φ） */
  function sector(THREE, r0, r1, a0, a1, depth, seg) {
    var s = new THREE.Shape(), n = seg || Math.max(8, Math.round((a1 - a0) / 2)), i, f;
    var pt = function (r, a) { return [r * Math.sin(a * D2R), -r * Math.cos(a * D2R)]; };   // 形狀在 XY，轉 −90° 後 Y→−Z
    var p = pt(r1, a0); s.moveTo(p[0], p[1]);
    for (i = 1; i <= n; i++) { f = a0 + (a1 - a0) * i / n; p = pt(r1, f); s.lineTo(p[0], p[1]); }
    for (i = n; i >= 0; i--) { f = a0 + (a1 - a0) * i / n; p = pt(r0, f); s.lineTo(p[0], p[1]); }
    var g = new THREE.ExtrudeGeometry(s, { depth: depth, bevelEnabled: false, curveSegments: 1 });
    g.rotateX(-Math.PI / 2); return g;
  }

  P.treeHall1F = function (o) {
    var THREE = this.THREE, self = this, low = this.low || this.phone, H = HALL;
    var G = new THREE.Group(); G.name = "TreeHall1F"; G.position.set(o.x, o.y, o.z); G.rotation.y = o.rot; this.live.add(G);
    var cr = Math.cos(o.rot), sr = Math.sin(o.rot);
    var toW = function (lx, lz) { return [o.x + lx * cr + lz * sr, o.z - lx * sr + lz * cr]; };
    var add = function (m, shadow) { m.castShadow = !!shadow; m.receiveShadow = true; G.add(m); return m; };
    var N = low ? 512 : 1024;

    // ── 地坪：深色石材＋金色同心圓光帶＋生命樹拼花 ──────────────────
    var stoneTex = canvasTex(THREE, N, function (g, n) { darkStone(g, n, 31); }, true, 7);
    var floorM = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.22, metalness: 0.1, envMapIntensity: 0.9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    if (this.realTex) {   // 大理石地板：使用者提供的材質球（ambientCG Onyx011，CC0）；藍綠與古銅流紋，大片石材（每片約 9 m）
      var FR = 10;
      floorM.map = this.realTex("onyx011_diff_1k.jpg", 1, FR, FR); floorM.normalMap = this.realTex("onyx011_nor_1k.jpg", 0, FR, FR); floorM.normalScale = new THREE.Vector2(0.6, 0.6);
      floorM.roughnessMap = this.realTex("onyx011_rough_1k.jpg", 0, FR, FR); floorM.roughness = 0.55; floorM.metalness = 0.08; floorM.color = new THREE.Color(0x8c97a6); floorM.envMapIntensity = 1.1;
    }
    var floor = add(new THREE.Mesh(new THREE.RingGeometry(3.25, H.floorR, 96, 1), floorM)); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.015;
    var ringMs = [];
    H.rings.forEach(function (q) {
      var m = new THREE.MeshBasicMaterial({ color: q[2], transparent: true, opacity: 0.9, toneMapped: false, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
      var rg = add(new THREE.Mesh(new THREE.RingGeometry(q[0] - q[1] / 2, q[0] + q[1] / 2, Math.max(64, Math.round(q[0] * 8)), 1), m)); rg.rotation.x = -Math.PI / 2; rg.position.y = 0.03; rg.receiveShadow = false; ringMs.push(m);
    });
    var medTex = canvasTex(THREE, N, function (g, n) { medallion(g, n, 7); }, true);
    var medM = new THREE.MeshStandardMaterial({ map: medTex, emissiveMap: medTex, emissive: 0x8a6420, emissiveIntensity: 0.6, metalness: 0.75, roughness: 0.3, transparent: true, alphaTest: 0.25, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    var medG = new THREE.RingGeometry(H.medal[0], H.medal[1], 96, 1);   // RingGeometry 的 UV 是以外半徑為準的平面投影，貼圖直接對上
    var med = add(new THREE.Mesh(medG, medM)); med.rotation.x = -Math.PI / 2; med.position.y = 0.025;
    // 大門 → 光梯的導引光帶
    var guideM = new THREE.MeshBasicMaterial({ color: 0xe8c36a, transparent: true, opacity: 0.55, toneMapped: false, depthWrite: false });
    [-0.9, 0.9].forEach(function (sx) { var gl = add(new THREE.Mesh(new THREE.PlaneGeometry(0.08, 9.8), guideM)); gl.rotation.x = -Math.PI / 2; gl.position.set(sx, 0.03, 14.6); gl.receiveShadow = false; });

    // ── C 形會議桌 ─────────────────────────────────────────────
    var T = H.table, a0 = T.gap, a1 = 360 - T.gap;
    var woodTex = canvasTex(THREE, low ? 256 : 512, function (g, n) { wood(g, n, 5); }, true, 6);
    var woodDark = canvasTex(THREE, low ? 256 : 512, function (g, n) { wood(g, n, 9, true); }, true, 6);
    var topM = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.38, metalness: 0.05 });
    var bodyM = new THREE.MeshStandardMaterial({ map: woodDark, roughness: 0.55 });
    var goldM = new THREE.MeshStandardMaterial({ color: 0xd8b25e, metalness: 0.9, roughness: 0.25, emissive: 0x3a2a08, emissiveIntensity: 0.6 });
    // 圓桌木紋沿著弧線走（UV＝弧長、半徑或高度，單位公尺）
    var arcUV = function (geo) {
      var p = geo.attributes.position, nm = geo.attributes.normal, uv = geo.attributes.uv;
      for (var i = 0; i < p.count; i++) { var x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = Math.atan2(x, z); if (f < 0) f += Math.PI * 2;
        uv.setXY(i, f * (T.r0 + T.r1) / 2, Math.abs(nm.getY(i)) > 0.5 ? Math.hypot(x, z) : y); }
      uv.needsUpdate = true; return geo;
    };
    if (this.realTex) {   // 圓桌：使用者提供的材質球（ambientCG Wood052，CC0）
      var WR = 0.6;
      topM.map = this.realTex("wood052_diff_1k.jpg", 1, WR, WR); topM.normalMap = this.realTex("wood052_nor_1k.jpg", 0, WR, WR); topM.normalScale = new THREE.Vector2(0.5, 0.5);
      topM.roughnessMap = this.realTex("wood052_rough_1k.jpg", 0, WR, WR); topM.roughness = 0.75; topM.metalness = 0.02; topM.color = new THREE.Color(0xe6c8b0); topM.envMapIntensity = 0.8;
      bodyM.map = topM.map; bodyM.normalMap = topM.normalMap; bodyM.normalScale = new THREE.Vector2(0.5, 0.5); bodyM.roughnessMap = topM.roughnessMap; bodyM.roughness = 0.85; bodyM.color = new THREE.Color(0x9a6a4c);
    }
    var top = add(new THREE.Mesh(arcUV(sector(THREE, T.r0, T.r1, a0, a1, 0.07)), topM), true); top.position.y = T.h - 0.07;
    var body = add(new THREE.Mesh(arcUV(sector(THREE, T.r0 + 0.25, T.r1 - 0.2, a0 + 0.6, a1 - 0.6, T.h - 0.07)), bodyM), true);
    var trim = add(new THREE.Mesh(sector(THREE, T.r1 - 0.03, T.r1 + 0.02, a0, a1, 0.05), goldM)); trim.position.y = T.h - 0.1;
    var glowM = new THREE.MeshBasicMaterial({ color: 0x5fd8ff, transparent: true, opacity: 0.35, toneMapped: false, depthWrite: false, blending: THREE.AdditiveBlending });
    var glow = add(new THREE.Mesh(sector(THREE, T.r0 + 0.1, T.r1 - 0.05, a0, a1, 0.01), glowM)); glow.position.y = 0.02; glow.receiveShadow = false;
    // 碰撞：每 4° 一個盒子
    for (var fa = a0; fa < a1 - 0.01; fa += 4) {
      var fb = Math.min(a1, fa + 4), fm = (fa + fb) / 2 * D2R, rm = (T.r0 + T.r1) / 2, wp = toW(Math.sin(fm) * rm, Math.cos(fm) * rm);
      this.phys.addBoxObstacle(wp[0], wp[1], 2 * T.r1 * Math.sin((fb - fa) / 2 * D2R) + 0.05, T.r1 - T.r0 + 0.1, fm + o.rot, o.y, o.y + T.h + 0.05);
    }

    // ── 委員椅＋桌上平板（InstancedMesh） ─────────────────────────
    var seats = [];
    for (var k = -Math.round(H.chairSpan / H.chairStep); k <= Math.round(H.chairSpan / H.chairStep); k++) seats.push(180 + k * H.chairStep);
    var leather = new THREE.MeshStandardMaterial({ color: 0x141519, roughness: 0.6, metalness: 0.05, envMapIntensity: 0.15 });
    var chrome = new THREE.MeshStandardMaterial({ color: 0xc9ccd2, roughness: 0.25, metalness: 0.9 });
    if (this.realTex) {   // 椅子坐墊與椅背：使用者提供的材質球（ambientCG Leather023，CC0）
      leather.map = this.realTex("leather023_diff_1k.jpg", 1, 1, 1); leather.normalMap = this.realTex("leather023_nor_1k.jpg", 0, 1, 1); leather.normalScale = new THREE.Vector2(0.8, 0.8);
      leather.roughnessMap = this.realTex("leather023_rough_1k.jpg", 0, 1, 1); leather.roughness = 0.9; leather.color = new THREE.Color(0xffffff); leather.envMapIntensity = 0.35;
    }
    var parts = [
      [new THREE.BoxGeometry(0.56, 0.09, 0.52), leather, [0, 0.48, 0.02], 0],
      [new THREE.BoxGeometry(0.54, 0.66, 0.08), leather, [0, 0.86, -0.25], -0.12],
      [new THREE.BoxGeometry(0.05, 0.05, 0.42), chrome, [-0.3, 0.66, 0.02], 0],
      [new THREE.BoxGeometry(0.05, 0.05, 0.42), chrome, [0.3, 0.66, 0.02], 0],
      [new THREE.CylinderGeometry(0.03, 0.03, 0.4, 8), chrome, [0, 0.25, 0], 0],
      [new THREE.CylinderGeometry(0.32, 0.32, 0.04, 12), chrome, [0, 0.05, 0], 0]
    ];
    var dummy = new THREE.Object3D(), mtx = new THREE.Matrix4(), pm = new THREE.Matrix4(), pr = new THREE.Matrix4();
    parts.forEach(function (pt) {
      var im = new THREE.InstancedMesh(pt[0], pt[1], seats.length); im.castShadow = !low; im.receiveShadow = true;
      pm.makeTranslation(pt[2][0], pt[2][1], pt[2][2]); pr.makeRotationX(pt[3]); pm.multiply(pr);
      seats.forEach(function (deg, i) {
        var a = deg * D2R, sc = deg === 180 ? 1.18 : 1;
        dummy.position.set(Math.sin(a) * H.chairR, 0, Math.cos(a) * H.chairR); dummy.rotation.set(0, a + Math.PI, 0); dummy.scale.set(sc, deg === 180 ? 1.25 : 1, sc); dummy.updateMatrix();
        mtx.multiplyMatrices(dummy.matrix, pm); im.setMatrixAt(i, mtx);
      });
      G.add(im);
    });
    var tabM = new THREE.MeshStandardMaterial({ color: 0x1b1f27, roughness: 0.3, metalness: 0.4 });
    var scrM = new THREE.MeshBasicMaterial({ color: 0x6fd9ff, toneMapped: false });
    var tabs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 0.015, 0.24), tabM, seats.length);
    var scr = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.3, 0.2), scrM, seats.length);
    seats.forEach(function (deg, i) {
      var a = deg * D2R, rr = T.r1 - 0.42;
      dummy.position.set(Math.sin(a) * rr, T.h + 0.01, Math.cos(a) * rr); dummy.rotation.set(0, a + Math.PI, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); tabs.setMatrixAt(i, dummy.matrix);
      dummy.position.set(Math.sin(a) * (rr - 0.07), T.h + 0.1, Math.cos(a) * (rr - 0.07)); dummy.rotation.set(-1.2, a + Math.PI, 0, "YXZ"); dummy.updateMatrix(); scr.setMatrixAt(i, dummy.matrix);
    });
    G.add(tabs); G.add(scr);

    // ── 議事廳弧牆 ─────────────────────────────────────────────
    var wallTex = canvasTex(THREE, low ? 256 : 512, function (g, n) { wood(g, n, 13, true); }, true); wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping;
    var navyM = new THREE.MeshStandardMaterial({ color: 0x1c2d44, roughness: 0.5, metalness: 0.2 });
    var ledM = new THREE.MeshBasicMaterial({ color: 0xf2cf7a, toneMapped: false });
    var self2 = this;
    var arcWall = function (r, h, d0, d1, mat, rep) {
      var len = (d1 - d0) * D2R, tex = mat.map;
      if (tex && rep) { tex = tex.clone(); tex.needsUpdate = true; tex.repeat.set(rep, 1); mat = mat.clone(); mat.map = tex; }
      var m = add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, Math.max(12, Math.round((d1 - d0) / 1.5)), 1, true, d0 * D2R, len), mat)); m.position.y = h / 2; m.material.side = THREE.DoubleSide;
      [0.12, h - 0.06].forEach(function (y) { var s = add(new THREE.Mesh(new THREE.CylinderGeometry(r - 0.05, r - 0.05, 0.1, Math.max(12, Math.round((d1 - d0) / 1.5)), 1, true, d0 * D2R, len), ledM)); s.position.y = y; s.material.side = THREE.DoubleSide; s.receiveShadow = false; });
      for (var fa2 = d0; fa2 < d1 - 0.01; fa2 += 3) {   // 碰撞
        var fb2 = Math.min(d1, fa2 + 3), fm2 = (fa2 + fb2) / 2 * D2R, wq = toW(Math.sin(fm2) * r, Math.cos(fm2) * r);
        self2.phys.addBoxObstacle(wq[0], wq[1], 2 * r * Math.sin((fb2 - fa2) / 2 * D2R) + 0.1, 0.6, fm2 + o.rot, o.y, o.y + h);
      }
      m.userData.span = d1 - d0; return m;
    };
    var sideM = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.6, metalness: 0.05 });
    var sideMeshes = H.sideWall.arcs.map(function (q) { return arcWall(H.sideWall.r, H.sideWall.h, q[0], q[1], sideM, Math.round((q[1] - q[0]) / 6)); });
    // 側牆的深藍立柱（每 15°，金色頂蓋）
    var pil = [], capG = new THREE.BoxGeometry(1.0, 0.25, 1.0), pilG = new THREE.BoxGeometry(0.9, H.sideWall.h, 0.9);
    H.sideWall.arcs.forEach(function (q) { for (var d = q[0]; d <= q[1] + 0.01; d += 15.5) if (!(d > 54 && d < 126) && !(d > 234 && d < 306)) pil.push(d); });   // 左右主題牆區不放立柱
    var pI = new THREE.InstancedMesh(pilG, navyM, pil.length), cI = new THREE.InstancedMesh(capG, goldM, pil.length);
    pil.forEach(function (deg, i) {
      var a = deg * D2R, rr = H.sideWall.r - 0.5; dummy.rotation.set(0, a, 0); dummy.scale.set(1, 1, 1);
      dummy.position.set(Math.sin(a) * rr, H.sideWall.h / 2, Math.cos(a) * rr); dummy.updateMatrix(); pI.setMatrixAt(i, dummy.matrix);
      dummy.position.y = H.sideWall.h + 0.12; dummy.updateMatrix(); cI.setMatrixAt(i, dummy.matrix);
    });
    pI.castShadow = cI.castShadow = false; pI.receiveShadow = true; G.add(pI); G.add(cI);
    // 主背牆（第 2 步再加徽章、字樣、樹藤拱柱）：藍光石材
    var blueTex = canvasTex(THREE, N, function (g, n) { darkStone(g, n, 77, "#14243a"); }, true); blueTex.wrapS = blueTex.wrapT = THREE.RepeatWrapping; blueTex.repeat.set(3, 1);
    var blueM = new THREE.MeshStandardMaterial({ map: blueTex, emissiveMap: blueTex, emissive: 0x2a5a9a, emissiveIntensity: 0.35, roughness: 0.35, metalness: 0.15 });
    if (this.realTex) {   // 主背牆：依使用者 2K 效果圖延伸的藍光板岩（皺褶岩面、斷續金脈、右下藍色側光；tex/hall/）
      blueM.map = this.realTex("../hall/main_slate_diff.jpg", 1, 1, 1); blueM.emissiveMap = this.realTex("../hall/main_slate_emit.jpg", 1, 1, 1);
      blueM.normalMap = this.realTex("../hall/main_slate_nor.jpg", 0, 1, 1); blueM.normalScale = new THREE.Vector2(1.2, 1.2);
      blueM.emissive = new THREE.Color(0xffffff); blueM.emissiveIntensity = 1.25; blueM.roughness = 0.42; blueM.metalness = 0.2; blueM.color = new THREE.Color(0xffffff);
    }
    arcWall(H.mainWall.r, H.mainWall.h, H.mainWall.a0, H.mainWall.a1, blueM, 0);

    // ── 遠處不畫、光帶微微呼吸 ───────────────────────────────────
    (this._realLod || (this._realLod = [])).push({ im: G, c: new THREE.Vector3(o.x, o.y + 6, o.z), r: 50, d: 140 });
    (this.indoors || (this.indoors = [])).push({ x: o.x, z: o.z, r: 47, y0: o.y - 2, y1: o.y + 100 });   // 鏡頭在世界樹裡：隱藏外面的地名牌
    this.anims.push(function (t) { var b = 0.78 + Math.sin(t * 1.6) * 0.12; for (var i = 0; i < ringMs.length; i++) ringMs[i].opacity = b; glowM.opacity = 0.28 + Math.sin(t * 2.2) * 0.08; });
    this.treeHall = { group: G, layout: H, seats: seats };
    var MM = { gold: goldM, navy: navyM, wood: sideM, woodTex: woodDark, low: low, N: N, seats: seats, add: add };
    hallStep2(this, G, o, toW, MM);
    hallStep3(this, G, o, toW, MM);
    hallPolish(this, G, o, toW, MM, { led: ledM, rings: ringMs, glow: glowM, sideWalls: sideMeshes, lamps: MM.lamps, certSlots: MM.certSlots,
      envMats: [floorM, topM, goldM, chrome, blueM, navyM, bodyM, tabM] });
    return G;
  };

  // ═════════ 第 2 步：主背牆、證書獎座牆、承諾立柱＋互動（坐委員席、看證書） ═════════
  var FONT = "'Noto Serif TC','Source Han Serif TC','PingFang TC','Microsoft JhengHei','Heiti TC',serif";
  var SANS = "'Noto Sans TC','PingFang TC','Microsoft JhengHei','Heiti TC',sans-serif";
  var GOLD = "#f0cf7f", GOLD2 = "#c99a3e";

  // 展示的證書與獎章（遊戲內虛構內容）
  var CERTS = [
    ["品質管理系統認證", "身心智慧學院", "符合 SWT-QMS 9001 教育品質管理系統標準，課程設計、教學執行與學習評量流程完整且持續改善。", "QC-2026-0001"],
    ["正念教學品質認證", "智慧村・水學院", "正念課程之引導品質、學習者回饋與安全規範，經本會審查符合認證標準。", "QC-2026-0102"],
    ["身心健康促進認證", "養生村・地學院", "身心健康促進課程與活動設計，兼顧科學依據與學習者身心安全。", "QC-2026-0118"],
    ["團隊共創卓越獎", "共創村・風學院", "於團隊共創、策略思考與合作學習之推動，表現卓越，特頒此獎。", "QC-2026-0125"],
    ["導師培育認證", "導師村・火學院", "導師培訓制度、陪伴品質與專業倫理，經本會評鑑達認證標準。", "QC-2026-0137"],
    ["生命教育推廣認證", "圓滿村・光學院", "生命價值與生命教育課程之推廣成效良好，符合本會認證標準。", "QC-2026-0149"],
    ["數位學習安全認證", "身心智慧學院 雲端平台", "學習資料保護、帳號安全與適齡內容管理，符合數位學習安全規範。", "QC-2026-0203"],
    ["教材內容品質認證", "身心智慧學院 教材中心", "教材內容之正確性、適切性與可讀性，經專家委員審查通過。", "QC-2026-0211"],
    ["學習成效評量認證", "身心智慧學院 評量中心", "能力成長紀錄與評量方式公正、透明，並能回饋教學改善。", "QC-2026-0226"],
    ["智慧校園永續認證", "世界樹 學習生態園區", "校園環境、能源與生態設計符合永續發展與綠色學習精神。", "QC-2026-0240"],
    ["公正評審宣言", "晁海品質認證委員會 全體委員", "本會委員秉持嚴謹、公正、專業、榮譽四大原則，獨立審查、利益迴避。", "QC-CHARTER-01"],
    ["年度卓越品質獎", "身心智慧學院", "年度教育品質整體表現卓越，於學習成效與學習者滿意度皆名列前茅。", "QC-AWARD-2026"],
    ["優良課程設計獎", "情緒氣象站 課程團隊", "以遊戲化設計引導情緒覺察與調節，課程創新且成效顯著。", "QC-AWARD-0307"],
    ["傑出導師貢獻獎", "導師村 導師群", "長期投入學員陪伴與培育，貢獻卓著，特頒此獎以資表揚。", "QC-AWARD-0315"]
  ];
  var MEDALS = [["金質獎章", 2, "品質卓越・金質雙章"], ["榮譽勳章", 3, "榮譽傳承・三星勳章"], ["傑出貢獻獎章", 1, "傑出貢獻・特別獎章"], ["十年品質傳承紀念章", 2, "十年品質・紀念雙章"]];
  var PROMISES = [["品質把關", "Quality Assurance", "shield"], ["專業評估", "Professional Evaluation", "eye"], ["公正客觀", "Fair and Objective", "scale"], ["榮譽傳承", "Honor and Legacy", "laurel"]];
  var ITEMS = CERTS.map(function (c) { return { kind: "cert", d: c }; }).concat(MEDALS.map(function (m) { return { kind: "medal", d: m }; }));

  function fit(g, txt, max, size, font, weight) { var s = size; do { g.font = (weight || "700") + " " + s + "px " + font; s -= 2; } while (g.measureText(txt).width > max && s > 8); }
  function wrapText(g, txt, x, y, maxW, lh) {
    var line = "", lines = [];
    for (var i = 0; i < txt.length; i++) { var t = line + txt[i]; if (g.measureText(t).width > maxW && line) { lines.push(line); line = txt[i]; } else line = t; }
    lines.push(line); lines.forEach(function (l, k) { g.fillText(l, x, y + k * lh); }); return lines.length;
  }
  // 金色生命樹徽章（正面）
  function emblem(g, N, ring) {
    var C = N / 2, R = N / 2 * 0.96; g.clearRect(0, 0, N, N);
    var gr = g.createRadialGradient(C, C * 0.8, R * 0.1, C, C, R); gr.addColorStop(0, "#fff1c2"); gr.addColorStop(0.55, "#e2b04e"); gr.addColorStop(1, "#8a5a14");
    g.fillStyle = gr; g.beginPath(); g.arc(C, C, R, 0, 6.2832); g.fill();
    g.strokeStyle = "#fff4cf"; g.lineWidth = N * 0.012; g.beginPath(); g.arc(C, C, R * 0.93, 0, 6.2832); g.stroke();
    g.strokeStyle = "rgba(90,55,10,.65)"; g.lineWidth = N * 0.006; g.beginPath(); g.arc(C, C, R * 0.86, 0, 6.2832); g.stroke();
    // 盾形底＋生命樹
    g.fillStyle = "rgba(70,40,5,.18)"; g.beginPath(); g.moveTo(C, C - R * 0.62); g.quadraticCurveTo(C + R * 0.55, C - R * 0.6, C + R * 0.5, C - R * 0.1); g.quadraticCurveTo(C + R * 0.42, C + R * 0.45, C, C + R * 0.66); g.quadraticCurveTo(C - R * 0.42, C + R * 0.45, C - R * 0.5, C - R * 0.1); g.quadraticCurveTo(C - R * 0.55, C - R * 0.6, C, C - R * 0.62); g.fill();
    g.strokeStyle = "#5a3608"; g.lineCap = "round";
    var r = rng(3);
    function br(x, y, a, len, wd, dep) {
      var nx = x + Math.cos(a) * len, ny = y + Math.sin(a) * len; g.lineWidth = wd; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
      if (dep <= 0) { g.fillStyle = "#5a3608"; g.beginPath(); g.arc(nx, ny, N * 0.012, 0, 6.2832); g.fill(); return; }
      br(nx, ny, a - 0.42 - r() * 0.2, len * 0.72, wd * 0.68, dep - 1); br(nx, ny, a + 0.42 + r() * 0.2, len * 0.72, wd * 0.68, dep - 1);
    }
    br(C, C + R * 0.35, -Math.PI / 2, R * 0.3, N * 0.03, 5);
    for (var k = -2; k <= 2; k++) br(C, C + R * 0.35, Math.PI / 2 + k * 0.35, R * 0.16, N * 0.016, 1);   // 根
    if (ring) {   // 外圈字
      g.fillStyle = "#4a2c06"; g.font = "700 " + Math.round(N * 0.055) + "px " + FONT; g.textAlign = "center"; g.textBaseline = "middle";
      var t = "晁海品質認證委員會 ・ CHAOHAI QUALITY ・ ", L = t.length;
      for (var i = 0; i < L; i++) { var a = -Math.PI / 2 + (i - L / 2) / L * 6.2832; g.save(); g.translate(C + Math.cos(a) * R * 0.895, C + Math.sin(a) * R * 0.895); g.rotate(a + Math.PI / 2); g.fillText(t[i], 0, 0); g.restore(); }
    }
  }
  function paper(g, W, H) {
    var gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, "#fbf4e2"); gr.addColorStop(1, "#efe2c2"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.strokeStyle = GOLD2; g.lineWidth = W * 0.012; g.strokeRect(W * 0.03, W * 0.03, W - W * 0.06, H - W * 0.06);
    g.strokeStyle = "#d9b866"; g.lineWidth = W * 0.003; g.strokeRect(W * 0.05, W * 0.05, W - W * 0.1, H - W * 0.1);
    // 四角紋樣
    [[0.05, 0.05], [0.95, 0.05], [0.05, 0.95], [0.95, 0.95]].forEach(function (c) { g.fillStyle = GOLD2; g.beginPath(); g.arc(c[0] * W, c[1] * H + (c[1] > 0.5 ? -W * 0.0 : 0), W * 0.016, 0, 6.2832); g.fill(); });
  }
  function drawCert(cv, W, H, it) {
    cv.width = W; cv.height = H; var g = cv.getContext("2d"), u = W / 1000;
    if (it.kind === "medal") {   // 獎章展示框：深藍絨布＋金質獎章
      var m = it.d; g.fillStyle = "#0e1a33"; g.fillRect(0, 0, W, H); g.strokeStyle = GOLD2; g.lineWidth = 14 * u; g.strokeRect(10 * u, 10 * u, W - 20 * u, H - 20 * u);
      for (var k = 0; k < m[1]; k++) {
        var cx = W * (k + 1) / (m[1] + 1), cy = H * 0.5;
        g.fillStyle = k % 2 ? "#1d4fa8" : "#9b1c2c"; g.beginPath(); g.moveTo(cx - 55 * u, cy - 230 * u); g.lineTo(cx + 55 * u, cy - 230 * u); g.lineTo(cx + 30 * u, cy - 60 * u); g.lineTo(cx - 30 * u, cy - 60 * u); g.fill();
        g.fillStyle = "#f2d07a"; g.fillRect(cx - 55 * u, cy - 230 * u, 110 * u, 18 * u);
        var md = document.createElement("canvas"); md.width = md.height = 256; emblem(md.getContext("2d"), 256, false); g.drawImage(md, cx - 105 * u, cy - 70 * u, 210 * u, 210 * u);
      }
      g.fillStyle = "#f2d58e"; g.textAlign = "center"; fit(g, m[2], W * 0.8, 44 * u, FONT); g.fillText(m[2], W / 2, H - 52 * u);
      return m[0];
    }
    var c = it.d; paper(g, W, H); g.textAlign = "center"; g.textBaseline = "alphabetic";
    var em = document.createElement("canvas"); em.width = em.height = 256; emblem(em.getContext("2d"), 256, false); g.drawImage(em, W / 2 - 55 * u, 50 * u, 110 * u, 110 * u);
    g.fillStyle = "#7a5212"; g.font = "600 " + Math.round(22 * u) + "px " + SANS; g.fillText("CHAOHAI QUALITY CERTIFICATION COMMITTEE", W / 2, 190 * u);
    g.fillStyle = "#3b2508"; fit(g, c[0], W * 0.8, 64 * u, FONT, "900"); g.fillText(c[0], W / 2, 262 * u);
    g.fillStyle = "#5a3a10"; g.font = "500 " + Math.round(28 * u) + "px " + FONT; g.fillText("茲證明", W / 2, 318 * u);
    g.fillStyle = "#1f1608"; fit(g, c[1], W * 0.8, 46 * u, FONT, "800"); g.fillText(c[1], W / 2, 375 * u);
    g.strokeStyle = GOLD2; g.lineWidth = 2 * u; g.beginPath(); g.moveTo(W * 0.25, 392 * u); g.lineTo(W * 0.75, 392 * u); g.stroke();
    g.fillStyle = "#3b2a14"; g.font = "500 " + Math.round(26 * u) + "px " + FONT; g.textAlign = "left"; wrapText(g, c[2], W * 0.17, 440 * u, W * 0.66, 38 * u);
    g.textAlign = "left"; g.fillStyle = "#6b4a1a"; g.font = "500 " + Math.round(22 * u) + "px " + SANS; g.fillText("證書編號：" + c[3], W * 0.1, H - 70 * u); g.fillText("發證日期：2026 年 12 月", W * 0.1, H - 40 * u);
    g.textAlign = "right"; g.fillText("晁海品質認證委員會　主任委員", W * 0.9, H - 40 * u);
    // 紅色印章
    g.save(); g.translate(W * 0.8, H - 120 * u); g.rotate(-0.12); g.strokeStyle = "rgba(190,30,30,.85)"; g.lineWidth = 5 * u; g.strokeRect(-48 * u, -48 * u, 96 * u, 96 * u);
    g.fillStyle = "rgba(190,30,30,.85)"; g.textAlign = "center"; g.font = "800 " + Math.round(30 * u) + "px " + FONT; g.fillText("晁海", 0, -6 * u); g.fillText("認證", 0, 30 * u); g.restore();
    return c[0];
  }
  // 承諾圖示（線條金色）
  function icon(g, kind, x, y, R) {
    g.save(); g.translate(x, y); g.strokeStyle = GOLD; g.fillStyle = GOLD; g.lineWidth = R * 0.08; g.lineJoin = g.lineCap = "round";
    g.beginPath(); g.arc(0, 0, R, 0, 6.2832); g.stroke(); g.lineWidth = R * 0.07;
    if (kind === "shield") { g.beginPath(); g.moveTo(0, -R * 0.62); g.lineTo(R * 0.5, -R * 0.4); g.lineTo(R * 0.42, R * 0.2); g.quadraticCurveTo(R * 0.25, R * 0.5, 0, R * 0.65); g.quadraticCurveTo(-R * 0.25, R * 0.5, -R * 0.42, R * 0.2); g.lineTo(-R * 0.5, -R * 0.4); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(-R * 0.22, 0); g.lineTo(-R * 0.04, R * 0.2); g.lineTo(R * 0.26, -R * 0.18); g.stroke(); }
    else if (kind === "eye") { g.beginPath(); g.moveTo(-R * 0.6, 0); g.quadraticCurveTo(0, -R * 0.55, R * 0.6, 0); g.quadraticCurveTo(0, R * 0.55, -R * 0.6, 0); g.stroke(); g.beginPath(); g.arc(0, 0, R * 0.18, 0, 6.2832); g.fill(); for (var k = 0; k < 3; k++) { g.beginPath(); g.moveTo((k - 1) * R * 0.35, -R * 0.42); g.lineTo((k - 1) * R * 0.45, -R * 0.62); g.stroke(); } }
    else if (kind === "scale") { g.beginPath(); g.moveTo(0, -R * 0.6); g.lineTo(0, R * 0.5); g.moveTo(-R * 0.3, R * 0.5); g.lineTo(R * 0.3, R * 0.5); g.moveTo(-R * 0.5, -R * 0.4); g.lineTo(R * 0.5, -R * 0.4); g.stroke(); [-1, 1].forEach(function (sd) { g.beginPath(); g.moveTo(sd * R * 0.5, -R * 0.4); g.lineTo(sd * R * 0.68, R * 0.05); g.lineTo(sd * R * 0.32, R * 0.05); g.closePath(); g.stroke(); }); }
    else { for (var sd = -1; sd <= 1; sd += 2) for (var i = 0; i < 5; i++) { var a = Math.PI / 2 + sd * (0.5 + i * 0.32); g.beginPath(); g.ellipse(Math.cos(a) * R * 0.52, Math.sin(a) * R * 0.52 - R * 0.05, R * 0.09, R * 0.2, a + sd * 0.6, 0, 6.2832); g.fill(); } g.beginPath(); g.moveTo(0, -R * 0.45); g.lineTo(R * 0.12, -R * 0.15); g.lineTo(-R * 0.12, -R * 0.15); g.closePath(); g.fill(); g.beginPath(); g.arc(0, R * 0.05, R * 0.14, 0, 6.2832); g.fill(); }
    g.restore();
  }
  function promisePanel(cv, W, H) {
    cv.width = W; cv.height = H; var g = cv.getContext("2d"), u = W / 1000;
    wood(g, W, 21, true); var gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, "rgba(255,200,120,.12)"); gr.addColorStop(1, "rgba(0,0,0,.35)"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.strokeStyle = GOLD; g.lineWidth = 10 * u; g.beginPath(); g.moveTo(40 * u, H - 30 * u); g.lineTo(40 * u, 420 * u); g.arc(W / 2, 420 * u, W / 2 - 40 * u, Math.PI, 0); g.lineTo(W - 40 * u, H - 30 * u); g.stroke();
    g.fillStyle = GOLD; g.textAlign = "center"; g.font = "900 " + Math.round(110 * u) + "px " + FONT; g.fillText("我們的承諾", W / 2, 330 * u);
    g.font = "600 " + Math.round(34 * u) + "px " + SANS; g.fillStyle = "#e8d3a0"; g.fillText("OUR PROMISE", W / 2, 390 * u);
    g.strokeStyle = GOLD2; g.lineWidth = 3 * u; g.beginPath(); g.moveTo(W * 0.2, 430 * u); g.lineTo(W * 0.8, 430 * u); g.stroke();
    PROMISES.forEach(function (p, i) {
      var y = 560 * u + i * 245 * u; icon(g, p[2], 230 * u, y, 85 * u);
      g.textAlign = "left"; g.fillStyle = "#f6e6bd"; g.font = "800 " + Math.round(80 * u) + "px " + FONT; g.fillText(p[0], 360 * u, y + 10 * u);
      g.fillStyle = "#d8c18a"; g.font = "500 " + Math.round(36 * u) + "px " + SANS; g.fillText(p[1], 362 * u, y + 62 * u);
    });
  }
  function pillarSide(cv, p) {
    cv.width = 512; cv.height = 1536; var g = cv.getContext("2d");
    g.fillStyle = "#16243a"; g.fillRect(0, 0, 512, 1536); g.strokeStyle = GOLD2; g.lineWidth = 10; g.strokeRect(20, 20, 472, 1496);
    g.fillStyle = GOLD; g.textAlign = "center"; g.font = "800 46px " + FONT; g.fillText("我們的承諾", 256, 140);
    icon(g, p[2], 256, 560, 160);
    g.font = "900 110px " + FONT; g.fillStyle = "#f6e6bd"; g.fillText(p[0].slice(0, 2), 256, 900); g.fillText(p[0].slice(2), 256, 1030);
    g.font = "600 36px " + SANS; g.fillStyle = "#d8c18a"; wrapText(g, p[1], 256, 1170, 420, 46);
  }

  function hallStep2(ctx, G, o, toW, M) {
    var THREE = ctx.THREE, D2 = D2R, low = M.low, add = M.add, H = HALL, inter = ctx.interacts || (ctx.interacts = []), clk = ctx.clickables || (ctx.clickables = []);
    var basic = function (map, extra) { return new THREE.MeshBasicMaterial(Object.assign({ map: map, transparent: true, toneMapped: false, depthWrite: false }, extra || {})); };
    var tex = function (cv) { var t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = ctx.opt && ctx.opt.aniso || 1; return t; };
    var cv = function (w, h) { var c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
    var at = function (deg, r, y) { var a = deg * D2; return new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r); };
    var face = function (m, deg) { m.rotation.y = deg * D2 + Math.PI; return m; };   // 平面朝向中心
    var curved = function (r, dc, wd, y0, h, map, mat) {                            // 弧面看板（內側看字不反）
      var th = wd / r; map.wrapS = THREE.RepeatWrapping; map.repeat.x = -1; map.offset.x = 1;
      var m = add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, Math.max(16, Math.round(th / D2 / 1.5)), 1, true, dc * D2 - th / 2, th), mat || basic(map, { side: THREE.BackSide })));
      m.position.y = y0 + h / 2; m.receiveShadow = false; return m;
    };

    // ── 1. 主背牆：徽章、字樣、樹藤拱柱、發光蘑菇 ─────────────────────
    var mw = H.mainWall, er = mw.r - 0.25;
    var ec = cv(low ? 512 : 1024, low ? 512 : 1024); emblem(ec.getContext("2d"), ec.width, true);
    var emG = new THREE.Group(); emG.position.copy(at(180, er, 8.4)); face(emG, 180); G.add(emG);
    var emFace = new THREE.Mesh(new THREE.CircleGeometry(1.8, 64), new THREE.MeshStandardMaterial({ map: tex(ec), emissiveMap: tex(ec), emissive: 0xffd88a, emissiveIntensity: 0.55, metalness: 0.7, roughness: 0.3 })); emFace.position.z = 0.09; emG.add(emFace);
    var rim = new THREE.Mesh(new THREE.TorusGeometry(1.86, 0.1, 10, 64), M.gold); rim.position.z = 0.06; emG.add(rim);
    var halo = new THREE.Mesh(new THREE.RingGeometry(1.95, 2.9, 64), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.22, toneMapped: false, depthWrite: false, blending: THREE.AdditiveBlending })); emG.add(halo);
    var tc = cv(2048, 640), g = tc.getContext("2d"); g.textAlign = "center";
    g.shadowColor = "rgba(255,200,90,.65)"; g.shadowBlur = 18; g.fillStyle = GOLD; fit(g, "晁海品質認證委員會", 1900, 230, FONT, "900"); g.fillText("晁海品質認證委員會", 1024, 250);
    g.shadowBlur = 8; g.fillStyle = "#f6e3b0"; g.font = "600 70px " + SANS; g.fillText("CHAOHAI QUALITY CERTIFICATION COMMITTEE", 1024, 360);
    g.strokeStyle = GOLD2; g.lineWidth = 4; g.beginPath(); g.moveTo(230, 410); g.lineTo(1818, 410); g.stroke();
    g.fillStyle = GOLD; g.font = "800 110px " + FONT; g.fillText("— 嚴謹 ・ 公正 ・ 專業 ・ 榮譽 —", 1024, 530);
    g.fillStyle = "#e8d3a0"; g.font = "600 52px " + SANS; g.fillText("RIGOR · JUSTICE · PROFESSIONAL · HONOR", 1024, 610);
    curved(er + 0.05, 180, 15, 2.6, 4.7, tex(tc));
    // 樹藤拱柱（兩側）＋枝幹拱過主背牆上方
    var barkT = canvasTex(THREE, low ? 256 : 512, function (g2, n2) { wood(g2, n2, 57, false); var r3 = rng(58); for (var v = 0; v < 60; v++) { g2.fillStyle = "rgba(255,225,170," + (0.08 + r3() * 0.15) + ")"; g2.fillRect(0, r3() * n2, n2, 1 + r3() * 3); } }, true); barkT.wrapS = barkT.wrapT = THREE.RepeatWrapping; barkT.repeat.set(4, 1);
    var bark = new THREE.MeshStandardMaterial({ map: barkT, color: 0xd8b48a, roughness: 0.75, metalness: 0.05, emissive: 0x2a1a08, emissiveIntensity: 0.4 });   // 暖金色樹藤（程式木紋）
    if (ctx.realTex) { var bkT = ctx.realTex("../hall/bark_ref.jpg", 1, 5, 1); bkT.wrapS = THREE.MirroredRepeatWrapping; bark.map = bkT; bark.color = new THREE.Color(0xffffff); bark.emissiveMap = bkT; bark.emissive = new THREE.Color(0x6a4a24); bark.emissiveIntensity = 0.55; bark.roughness = 0.7; }   // 樹皮：取自使用者效果圖（tex/hall/）
    M.bark = bark;
    var curves = [];
    [151.5, 208.5].forEach(function (deg, side) {
      var base = at(deg, mw.r + 0.3, 0), sgn = side ? -1 : 1;
      for (var k = 0; k < 5; k++) {
        var pts = [], ph = k / 5 * 6.2832, rr = 0.55 + (k % 2) * 0.35;
        for (var y = 0; y <= 12.5; y += 0.5) { var tw = ph + y * 0.38 * sgn, sp = rr * (1 + Math.max(0, y - 9) * 0.25 + (y < 1.2 ? (1.2 - y) * 0.9 : 0)); pts.push(new THREE.Vector3(base.x + Math.cos(tw) * sp, y, base.z + Math.sin(tw) * sp)); }
        curves.push([new THREE.CatmullRomCurve3(pts), 0.34 - (k % 2) * 0.1]);
      }
      for (var b = 0; b < 3; b++) {   // 拱向中央的枝幹
        var tgt = side ? 180 + (4 + b * 7) : 180 - (4 + b * 7), p0 = at(deg, mw.r + 0.2, 11.5 + b * 0.4), p1 = at((deg + tgt) / 2, mw.r - 1.2 - b * 0.5, 13.2 + b * 0.3), p2 = at(tgt, mw.r - 0.3, 11.6 - b * 0.6);
        curves.push([new THREE.CatmullRomCurve3([p0, p1, p2]), 0.22 - b * 0.04]);
      }
    });
    curves.forEach(function (q) { var m = add(new THREE.Mesh(new THREE.TubeGeometry(q[0], low ? 24 : 48, q[1], low ? 5 : 8, false), bark), !low); m.receiveShadow = true; });
    [151.5, 208.5].forEach(function (deg) { var p = toW(Math.sin(deg * D2) * (mw.r + 0.3), Math.cos(deg * D2) * (mw.r + 0.3)); ctx.phys.addCircleObstacle(p[0], p[1], 1.7, o.y, o.y + 12); });
    // 枝幹上的點點燈
    var fl = []; curves.forEach(function (q, i) { var n = i % 8 > 4 ? 26 : 14; for (var k = 0; k < n; k++) { var p = q[0].getPointAt((k + 0.5) / n); fl.push(p.x + (Math.random() - 0.5) * 0.4, p.y + (Math.random() - 0.5) * 0.3, p.z + (Math.random() - 0.5) * 0.4); } });
    var flG = new THREE.BufferGeometry(); flG.setAttribute("position", new THREE.Float32BufferAttribute(fl, 3));
    var flM = new THREE.PointsMaterial({ color: 0xffd98a, size: 0.16, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }); G.add(new THREE.Points(flG, flM));
    // 發光藍蘑菇（主背牆腳、樹藤柱腳）
    var mush = [], r0 = rng(41); for (var i = 0; i < (low ? 26 : 48); i++) { var dg = i < 18 ? 148 + r0() * 10 : i < 36 ? 202 + r0() * 10 : 157 + r0() * 46, rr2 = i < 36 ? mw.r - 0.6 - r0() * 1.6 : mw.r - 0.5 - r0() * 0.5; mush.push([dg, rr2, 0.25 + r0() * 0.55]); }
    var stM = new THREE.MeshBasicMaterial({ color: 0x9fe8ff, toneMapped: false }), capM = new THREE.MeshBasicMaterial({ color: 0x46b8ff, toneMapped: false, transparent: true, opacity: 0.92 });
    var stI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.04, 0.06, 1, 6), stM, mush.length), cpI = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 12, 6, 0, 6.2832, 0, Math.PI / 2), capM, mush.length), dm = new THREE.Object3D();
    mush.forEach(function (q, i) { var p = at(q[0], q[1], 0), s2 = q[2]; dm.position.set(p.x, s2 / 2, p.z); dm.scale.set(s2, s2, s2); dm.rotation.set(0, 0, 0); dm.updateMatrix(); stI.setMatrixAt(i, dm.matrix); dm.position.y = s2 * 0.95; dm.scale.set(s2 * 0.55, s2 * 0.4, s2 * 0.55); dm.updateMatrix(); cpI.setMatrixAt(i, dm.matrix); });
    G.add(stI); G.add(cpI);

    // ── 2. 左側證書、獎座與典藏展示牆（−X，φ 238～302） ────────────────
    var wr = H.sideWall.r, AW = low ? 1024 : 2048, cols = 4, cw = AW / cols, ch = Math.round(cw * 0.72), rows = Math.ceil(ITEMS.length / cols);
    var atlas = cv(AW, ch * rows), ag = atlas.getContext("2d"), tmp = document.createElement("canvas");
    ITEMS.forEach(function (it, i) { drawCert(tmp, cw, ch, it); ag.drawImage(tmp, (i % cols) * cw, Math.floor(i / cols) * ch); });
    var atlasT = tex(atlas);
    var nC = ITEMS.length / 2, pos = [], uv = [], idx = [], fw = 1.9, fh2 = 1.37, slots = [];
    for (var q = 0; q < ITEMS.length; q++) {
      var col = q % nC, row = Math.floor(q / nC), deg = 270 + (col - (nC - 1) / 2) * 3.05, y = row ? 3.35 : 5.35, a = deg * D2, rr = wr - 0.17;
      var cx = Math.sin(a) * rr, cz = Math.cos(a) * rr, rx = -Math.cos(a), rz = Math.sin(a), b0 = pos.length / 3;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c2) { pos.push(cx + rx * c2[0] * fw / 2, y + c2[1] * fh2 / 2, cz + rz * c2[0] * fw / 2); });
      var u0 = (q % cols) * cw / AW, u1 = u0 + cw / AW, v1 = 1 - Math.floor(q / cols) * ch / atlas.height, v0 = v1 - ch / atlas.height;
      uv.push(u0, v0, u1, v0, u1, v1, u0, v1); idx.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3);
      slots.push({ deg: deg, y: y });
    }
    var fg = new THREE.BufferGeometry(); fg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); fg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); fg.setIndex(idx); fg.computeVertexNormals();
    var faces = add(new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ map: atlasT, roughness: 0.6, emissiveMap: atlasT, emissive: 0xffffff, emissiveIntensity: 0.28 })));
    var frI = new THREE.InstancedMesh(new THREE.BoxGeometry(fw + 0.18, fh2 + 0.18, 0.08), M.gold, slots.length);
    slots.forEach(function (sl, i) { var p = at(sl.deg, wr - 0.1, sl.y); dm.position.copy(p); dm.rotation.set(0, sl.deg * D2 + Math.PI, 0); dm.scale.set(1, 1, 1); dm.updateMatrix(); frI.setMatrixAt(i, dm.matrix); });
    G.add(frI);
    // 標語
    var sc = cv(2048, 256), sg = sc.getContext("2d"); sg.textAlign = "center"; sg.shadowColor = "rgba(255,200,90,.6)"; sg.shadowBlur = 12; sg.fillStyle = GOLD; sg.font = "900 120px " + FONT; sg.fillText("認證 ・ 標準 ・ 榮譽 ・ 信賴", 1024, 130);
    sg.shadowBlur = 4; sg.fillStyle = "#e8d3a0"; sg.font = "600 56px " + SANS; sg.fillText("CERTIFICATION · STANDARDS · HONOR · TRUST", 1024, 215);
    curved(wr - 0.12, 270, 22, 6.6, 1.55, tex(sc));
    // 下方典藏櫃：書櫃立面＋檯面＋暖金層板燈
    var bc = cv(2048, 256), bg = bc.getContext("2d"), rb = rng(19);
    bg.fillStyle = "#24160c"; bg.fillRect(0, 0, 2048, 256);
    for (var sh = 0; sh < 2; sh++) { var y0 = 14 + sh * 120; bg.fillStyle = "rgba(255,190,100,.18)"; bg.fillRect(0, y0, 2048, 100);
      for (var x = 6; x < 2040;) { var bw = 10 + rb() * 16, bh = 60 + rb() * 34; if (rb() < 0.08) { bg.fillStyle = "rgba(120,220,255,.85)"; bg.beginPath(); bg.moveTo(x + 14, y0 + 100 - 70); bg.lineTo(x + 28, y0 + 100); bg.lineTo(x, y0 + 100); bg.fill(); x += 44; continue; }
        bg.fillStyle = "hsl(" + [20, 30, 200, 350, 110, 45][Math.floor(rb() * 6)] + "," + (30 + rb() * 40) + "%," + (22 + rb() * 22) + "%)"; bg.fillRect(x, y0 + 100 - bh, bw, bh); bg.fillStyle = "rgba(240,205,120,.6)"; bg.fillRect(x + 2, y0 + 100 - bh + 8, bw - 4, 3); x += bw + 1 + (rb() < 0.1 ? 18 : 0); }
      bg.fillStyle = "#3b2414"; bg.fillRect(0, y0 + 100, 2048, 6); }
    var bt = tex(bc); bt.wrapS = THREE.RepeatWrapping;
    var span = 64, cr0 = wr - 0.95;
    var front = curved(cr0, 270, cr0 * span * D2, 0.04, 0.94, bt, new THREE.MeshStandardMaterial({ map: bt, side: THREE.BackSide, roughness: 0.8, emissiveMap: bt, emissive: 0xffffff, emissiveIntensity: 0.25 }));
    bt.repeat.x = -3; bt.offset.x = 0;
    var topS = add(new THREE.Mesh(sector(THREE, cr0 - 0.12, wr - 0.1, 270 - span / 2, 270 + span / 2, 0.07), new THREE.MeshStandardMaterial({ map: M.woodTex, roughness: 0.4 })), true); topS.position.y = 0.98;
    var lip = add(new THREE.Mesh(new THREE.CylinderGeometry(cr0 - 0.13, cr0 - 0.13, 0.04, 96, 1, true, (270 - span / 2) * D2, span * D2), new THREE.MeshBasicMaterial({ color: 0xffd27a, toneMapped: false, side: THREE.DoubleSide }))); lip.position.y = 0.96;
    for (var fa = 270 - span / 2; fa < 270 + span / 2 - 0.01; fa += 3) { var fm = (fa + 1.5) * D2, wq = toW(Math.sin(fm) * (wr - 0.55), Math.cos(fm) * (wr - 0.55)); ctx.phys.addBoxObstacle(wq[0], wq[1], 2 * wr * Math.sin(1.5 * D2) + 0.05, 1.0, fm + o.rot, o.y, o.y + 1.1); }
    // 檯面上的獎座、植栽
    var crys = new THREE.MeshStandardMaterial({ color: 0x9fdcff, emissive: 0x3aa8ff, emissiveIntensity: 0.6, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.8 });
    var types = [[new THREE.OctahedronGeometry(0.16, 0), crys, [1, 2.6, 1], 0.5], [new THREE.CylinderGeometry(0.13, 0.07, 0.3, 12), M.gold, [1, 1, 1], 0.3], [new THREE.IcosahedronGeometry(0.28, 1), new THREE.MeshStandardMaterial({ color: 0x3f8a3a, roughness: 0.8 }), [1, 1.1, 1], 0.34]];
    var place = [[], [], []], potI = [];
    for (var td = 270 - span / 2 + 1.5, n = 0; td < 270 + span / 2 - 1; td += 1.6, n++) { var tp = n % 5 === 2 ? 2 : n % 2; place[tp].push(td); }
    types.forEach(function (ty, k) {
      if (!place[k].length) return; var im = new THREE.InstancedMesh(ty[0], ty[1], place[k].length);
      place[k].forEach(function (d0, i) { var p = at(d0, wr - 0.5, 1.05 + ty[3]); dm.position.copy(p); dm.rotation.set(0, d0 * D2, 0); dm.scale.set(ty[2][0], ty[2][1], ty[2][2]); dm.updateMatrix(); im.setMatrixAt(i, dm.matrix); });
      im.castShadow = false; G.add(im);
    });
    var baseI = new THREE.InstancedMesh(new THREE.BoxGeometry(0.26, 0.1, 0.26), M.navy, place[0].length + place[1].length + place[2].length), bi = 0;
    place.forEach(function (arr) { arr.forEach(function (d0) { var p = at(d0, wr - 0.5, 1.1); dm.position.copy(p); dm.rotation.set(0, d0 * D2, 0); dm.scale.set(1, 1, 1); dm.updateMatrix(); baseI.setMatrixAt(bi++, dm.matrix); }); });
    G.add(baseI);
    // 互動：點證書看內容；靠近展示牆按「查看證書」
    M.certSlots = slots;
    var viewCert = function (i) { ctx.viewer && ctx.viewer({ n: ITEMS.length, i: i, draw: function (c2, k) { return drawCert(c2, 1000, 720, ITEMS[k]); } }); };
    var cpos = toW(Math.sin(270 * D2) * wr, Math.cos(270 * D2) * wr);
    clk.push({ mesh: faces, near: [cpos[0], cpos[1], 24], onClick: function (h) { viewCert(Math.floor(h.faceIndex / 2)); } });
    var ip = toW(Math.sin(270 * D2) * (wr - 3), Math.cos(270 * D2) * (wr - 3));
    inter.push({ x: ip[0], z: ip[1], y: o.y, r: 5.5, name: "證書與獎座展示牆", sub: "點牆上的證書也可以直接查看", btn: "📜 查看證書", act: function () { viewCert(0); } });

    // ── 3. 右側「我們的承諾」立柱牆（+X，φ 90）＋核心價值立柱 ────────────
    var pc = cv(1000, 1400); promisePanel(pc, 1000, 1400);
    var pW = 6.4, pH = 9.0, pd = 90, pr = wr - 0.75;
    var panel = add(face(new THREE.Mesh(new THREE.PlaneGeometry(pW, pH), new THREE.MeshStandardMaterial({ map: tex(pc), emissiveMap: tex(pc), emissive: 0xffffff, emissiveIntensity: 0.32, roughness: 0.55 })), pd)); panel.position.copy(at(pd, pr, pH / 2 + 0.05));
    var back = add(face(new THREE.Mesh(new THREE.BoxGeometry(pW + 0.5, pH + 0.4, 0.4), M.navy), pd)); back.position.copy(at(pd, pr + 0.25, pH / 2 - 0.1));
    // 暖色拱形燈框
    var arch = []; for (var t2 = 0; t2 <= 40; t2++) { var aa = Math.PI * t2 / 40; arch.push(new THREE.Vector3(Math.cos(aa) * (pW / 2 + 0.5), pH * 0.68 + Math.sin(aa) * (pW / 2 + 0.5), 0)); }
    arch.unshift(new THREE.Vector3(pW / 2 + 0.5, 0, 0)); arch.push(new THREE.Vector3(-pW / 2 - 0.5, 0, 0));
    var archM = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arch), 80, 0.09, 6, false), new THREE.MeshBasicMaterial({ color: 0xffcf7a, toneMapped: false }));
    var archG = new THREE.Group(); archG.add(archM); archG.position.copy(at(pd, pr - 0.15, 0)); face(archG, pd); G.add(archG);
    var bw2 = toW(Math.sin(pd * D2) * (pr + 0.1), Math.cos(pd * D2) * (pr + 0.1)); ctx.phys.addBoxObstacle(bw2[0], bw2[1], pW + 1.4, 0.9, pd * D2 + o.rot, o.y, o.y + pH);
    var viewPromise = function () { ctx.viewer && ctx.viewer({ n: 1, i: 0, draw: function (c2) { promisePanel(c2, 700, 980); return "我們的承諾"; } }); };
    var pp = toW(Math.sin(pd * D2) * (pr - 3), Math.cos(pd * D2) * (pr - 3));
    inter.push({ x: pp[0], z: pp[1], y: o.y, r: 4.5, name: "我們的承諾", sub: "品質把關・專業評估・公正客觀・榮譽傳承", btn: "✨ 查看", act: viewPromise });
    clk.push({ mesh: panel, near: [pp[0], pp[1], 24], onClick: viewPromise });
    // 核心價值立柱（主背牆右前方，四面各一項承諾）
    var pmats = PROMISES.map(function (p) { var c2 = cv(512, 1536); pillarSide(c2, p); var t3 = tex(c2); return new THREE.MeshStandardMaterial({ map: t3, emissiveMap: t3, emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.5 }); });
    var pil = add(new THREE.Mesh(new THREE.BoxGeometry(1.7, 6.2, 1.7), [pmats[1], pmats[3], M.gold, M.gold, pmats[0], pmats[2]]), true);
    pil.position.copy(at(140, 34, 3.1)); pil.rotation.y = 140 * D2 + Math.PI;
    var capT = add(new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.3, 2.0), M.gold)); capT.position.copy(at(140, 34, 6.35)); capT.rotation.y = pil.rotation.y;
    var capB = add(new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.3, 2.0), M.navy)); capB.position.copy(at(140, 34, 0.15)); capB.rotation.y = pil.rotation.y;
    var pw3 = toW(Math.sin(140 * D2) * 34, Math.cos(140 * D2) * 34); ctx.phys.addBoxObstacle(pw3[0], pw3[1], 2.1, 2.1, 140 * D2 + Math.PI + o.rot, o.y, o.y + 6.5);
    clk.push({ mesh: pil, near: [pw3[0], pw3[1], 20], onClick: viewPromise });

    // ── 4. 委員席：可以坐下 ───────────────────────────────────────
    M.seats.forEach(function (deg, i) {
      var a = deg * D2, sp = toW(Math.sin(a) * (H.chairR + 0.03), Math.cos(a) * (H.chairR + 0.03)), boss = deg === 180, k = Math.round((deg - 180) / H.chairStep);
      var nm = boss ? "主任委員席" : "審議委員席　" + (k < 0 ? "左 " + -k : "右 " + k);
      var it = { x: sp[0], z: sp[1], y: o.y, r: 0.95, name: nm, sub: "晁海品質認證委員會", btn: "🪑 坐下" };
      it.act = function () { ctx.requestSit && ctx.requestSit({ x: sp[0], z: sp[1], y: o.y, yaw: a + Math.PI + o.rot, top: boss ? 0.62 : 0.53, it: it }); };
      inter.push(it);
    });
    ctx.anims.push(function (t) { halo.material.opacity = 0.16 + Math.sin(t * 1.3) * 0.07; flM.opacity = 0.75 + Math.sin(t * 3.1) * 0.2; capM.opacity = 0.8 + Math.sin(t * 2) * 0.12; });
  }

  // ═════════ 第 3 步：景觀落地窗（瀑布動態）、藍光洞穴造景拱門、生態植栽槽、圓形穹頂光圈、樹枝天花、吊燈與燈光 ═════════
  function landscape(g, W, H, seed) {
    var r = rng(seed), sky = g.createLinearGradient(0, 0, 0, H * 0.6); sky.addColorStop(0, "#7fb6e8"); sky.addColorStop(1, "#e8f3fb"); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    var layer = function (base, amp, col, step) { g.fillStyle = col; g.beginPath(); g.moveTo(0, H); for (var x = 0; x <= W; x += step) g.lineTo(x, base - Math.abs(Math.sin(x * 0.004 + r() * 0.3)) * amp - r() * amp * 0.35); g.lineTo(W, H); g.fill(); };
    layer(H * 0.5, H * 0.22, "rgba(120,150,190,.75)", W / 60); layer(H * 0.58, H * 0.2, "rgba(80,115,150,.85)", W / 80);
    // 綠色峭壁＋三道瀑布
    g.fillStyle = "#3f6b45"; g.beginPath(); g.moveTo(0, H); for (var x = 0; x <= W; x += W / 100) g.lineTo(x, H * 0.33 + Math.sin(x * 0.01) * H * 0.04 + r() * H * 0.03); g.lineTo(W, H); g.fill();
    g.fillStyle = "rgba(30,60,35,.5)"; for (var k = 0; k < 120; k++) { g.beginPath(); g.ellipse(r() * W, H * (0.36 + r() * 0.4), 10 + r() * 30, 6 + r() * 14, 0, 0, 6.2832); g.fill(); }
    [0.22, 0.5, 0.78].forEach(function (u, i) { var x = u * W, w = W * (0.018 + i % 2 * 0.01); var fg = g.createLinearGradient(0, H * 0.33, 0, H * 0.8); fg.addColorStop(0, "rgba(255,255,255,.95)"); fg.addColorStop(1, "rgba(230,245,255,.6)"); g.fillStyle = fg; g.fillRect(x - w / 2, H * 0.34, w, H * 0.44); });
    var lake = g.createLinearGradient(0, H * 0.78, 0, H); lake.addColorStop(0, "#9fd4e8"); lake.addColorStop(1, "#4f8aa8"); g.fillStyle = lake; g.fillRect(0, H * 0.78, W, H * 0.22);
    g.fillStyle = "rgba(255,255,255,.55)"; for (var m = 0; m < 30; m++) { g.beginPath(); g.ellipse(r() * W, H * (0.76 + r() * 0.05), 30 + r() * 60, 8 + r() * 10, 0, 0, 6.2832); g.fill(); }   // 霧
    g.fillStyle = "#1f3a24"; for (var t = 0; t < 26; t++) { var tx = r() * W, th = H * (0.12 + r() * 0.12); g.beginPath(); g.moveTo(tx, H); g.lineTo(tx - 24, H); g.lineTo(tx - 2, H - th); g.lineTo(tx + 22, H); g.fill(); }
  }
  function cave(g, W, H) {
    var bg = g.createRadialGradient(W / 2, H * 0.55, 10, W / 2, H * 0.55, W * 0.7); bg.addColorStop(0, "#3fa8e6"); bg.addColorStop(0.5, "#10427a"); bg.addColorStop(1, "#04122a"); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    var r = rng(91);
    g.fillStyle = "rgba(8,28,55,.85)"; for (var k = 0; k < 40; k++) { g.beginPath(); g.ellipse(r() * W, r() * H * 0.5, 30 + r() * 80, 20 + r() * 60, r(), 0, 6.2832); g.fill(); }   // 洞頂岩
    g.strokeStyle = "rgba(60,140,80,.7)"; g.lineWidth = 3; for (var v = 0; v < 26; v++) { var x = r() * W; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 20, H * 0.2, x - 20, H * 0.3, x + (r() - 0.5) * 40, H * (0.25 + r() * 0.3)); g.stroke(); }   // 藤
    g.fillStyle = "#0b2a3a"; g.fillRect(0, H * 0.8, W, H * 0.2); g.fillStyle = "rgba(120,220,255,.35)"; g.fillRect(W * 0.2, H * 0.83, W * 0.6, H * 0.05);   // 水面
    for (var m = 0; m < 34; m++) { var mx = r() * W, my = H * (0.6 + r() * 0.3), s = 8 + r() * 22;   // 發光蘑菇
      g.fillStyle = "rgba(160,240,255,.9)"; g.fillRect(mx - 2, my, 4, s * 1.2); var cg = g.createRadialGradient(mx, my, 0, mx, my, s * 1.6); cg.addColorStop(0, "rgba(150,235,255,.9)"); cg.addColorStop(1, "rgba(60,160,255,0)"); g.fillStyle = cg; g.beginPath(); g.arc(mx, my, s * 1.6, 0, 6.2832); g.fill();
      g.fillStyle = "#6fd8ff"; g.beginPath(); g.ellipse(mx, my, s, s * 0.5, 0, Math.PI, 0); g.fill(); }
    // 拱形以外透明
    g.globalCompositeOperation = "destination-in"; g.beginPath(); g.moveTo(0, H); g.lineTo(0, H * 0.45); g.ellipse(W / 2, H * 0.45, W / 2, H * 0.45, 0, Math.PI, 0); g.lineTo(W, H); g.closePath(); g.fill(); g.globalCompositeOperation = "source-over";
  }

  function hallStep3(ctx, G, o, toW, M) {
    var THREE = ctx.THREE, D2 = D2R, low = M.low, add = M.add, H = HALL, wr = H.sideWall.r, dm = new THREE.Object3D();
    var cv = function (w, h) { var c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
    var tex = function (c) { var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t; };
    var at = function (deg, r, y) { var a = deg * D2; return new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r); };
    var arcMesh = function (r, d0, d1, y0, h, mat) { var m = add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, Math.max(12, Math.round((d1 - d0) / 1.2)), 1, true, d0 * D2, (d1 - d0) * D2), mat)); m.position.y = y0 + h / 2; m.receiveShadow = false; return m; };
    var flip = function (t) { t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1; return t; };

    // ── 1. 景觀大落地窗（右側 +X）：山水瀑布＋流動水幕 ────────────────
    var WIN = [[30, 80], [114, 150]], LW = low ? 1024 : 2048, lc = cv(LW, LW / 2); landscape(lc.getContext("2d"), LW, LW / 2, 5);
    var lt = flip(tex(lc)), winM = new THREE.MeshBasicMaterial({ map: lt, side: THREE.BackSide, toneMapped: false, color: 0xe8eef5 });
    var fallT = { offset: { y: 0 } };
    var mull = [], wy0 = 0.3, wh = H.sideWall.h - 0.55, photo = !!ctx.realTex;
    var drape = new THREE.MeshStandardMaterial({ color: 0xcdbca4, roughness: 0.95, side: THREE.DoubleSide }), sheer = new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.9, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
    var curtain = function (deg, side, mat, wdt, z) {   // 有皺褶的窗簾（平面加正弦起伏）
      var g = new THREE.PlaneGeometry(wdt, wh + 0.2, 28, 1), pp = g.attributes.position;
      for (var k = 0; k < pp.count; k++) pp.setZ(k, Math.sin(pp.getX(k) * 6.5) * 0.12 + Math.sin(pp.getX(k) * 2.1) * 0.06);
      g.computeVertexNormals(); var m = add(new THREE.Mesh(g, mat), false);
      m.position.copy(at(deg + side * (wdt / 2 + 0.3) / wr / D2, wr - 0.55 - z, wy0 + wh / 2 + 0.05)); m.rotation.y = deg * D2 + Math.PI; return m;
    };
    WIN.forEach(function (q) {
      var mat = winM;
      if (photo) { var rep = Math.round((q[1] - q[0]) * D2 * wr / (wh * 970 / 730)), t = ctx.realTex("../hall/window_view.jpg", 1, -rep, 1); t.wrapS = THREE.MirroredRepeatWrapping; t.repeat.set(-rep, 1); /* 每段窗各自一張貼圖（不能 clone 還沒載入的貼圖） */ mat = new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, toneMapped: false, color: 0xf2f2f2 }); }
      arcMesh(wr - 0.12, q[0], q[1], wy0, wh, mat);
      for (var d = q[0]; d <= q[1] + 0.01; d += 3.2) mull.push(d);
      curtain(q[0], 1, drape, 2.4, 0); curtain(q[0], 1, sheer, 1.6, -0.12); curtain(q[1], -1, drape, 2.4, 0); curtain(q[1], -1, sheer, 1.6, -0.12);
    });
    var mI = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, wh, 0.18), M.navy, mull.length), gI = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.08, 0.22), M.gold, mull.length * 2);
    mull.forEach(function (deg, i) { var p = at(deg, wr - 0.2, wy0 + wh / 2); dm.position.copy(p); dm.rotation.set(0, deg * D2, 0); dm.scale.set(1, 1, 1); dm.updateMatrix(); mI.setMatrixAt(i, dm.matrix);
      [wy0 + 0.04, wy0 + wh - 0.04].forEach(function (y, k) { dm.position.y = y; dm.updateMatrix(); gI.setMatrixAt(i * 2 + k, dm.matrix); }); });
    G.add(mI); G.add(gI);

    // ── 2. 藍光洞穴造景拱門（承諾牆旁，φ 104） ─────────────────────
    var cd = 104, cW = 7.4, cH = 7.2, ccv = cv(low ? 512 : 1024, low ? 512 : 1024); cave(ccv.getContext("2d"), ccv.width, ccv.height);
    var caveMat = new THREE.MeshBasicMaterial({ map: flip(tex(ccv)), side: THREE.BackSide, transparent: true, alphaTest: 0.1, toneMapped: false });
    if (ctx.realTex) {   // 洞穴：使用者 2K 效果圖裡的藍光洞穴實景（tex/hall/），拱形以外透明
      var am = cv(256, 256), ag2 = am.getContext("2d"); ag2.fillStyle = "#fff"; ag2.beginPath(); ag2.moveTo(0, 256); ag2.lineTo(0, 115); ag2.ellipse(128, 115, 128, 115, 0, Math.PI, 0); ag2.lineTo(256, 256); ag2.closePath(); ag2.fill();
      var cp2 = ctx.realTex("../hall/cave_view.jpg", 1, 1, 1); cp2.wrapS = THREE.RepeatWrapping; cp2.repeat.x = -1; cp2.offset.x = 1;
      caveMat = new THREE.MeshBasicMaterial({ map: cp2, alphaMap: new THREE.CanvasTexture(am), side: THREE.BackSide, transparent: true, alphaTest: 0.5, toneMapped: false, color: 0xffffff });
    }
    arcMesh(wr - 0.14, cd - cW / wr / D2 / 2, cd + cW / wr / D2 / 2, 0.02, cH, caveMat);
    var bark = M.bark, roots = [], rr0 = rng(77);
    for (var k = 0; k < 6; k++) {   // 拱門邊的樹根
      var pts = [], off = (k - 2.5) * 0.18;
      for (var t = 0; t <= 24; t++) { var a = Math.PI * t / 24, x = Math.cos(a) * (cW / 2 + 0.2 + off), y = cH * 0.45 + Math.sin(a) * (cH * 0.55 + off) - (t === 0 || t === 24 ? cH * 0.45 : 0);
        pts.push(new THREE.Vector3(x + (rr0() - 0.5) * 0.25, Math.max(0, y + (rr0() - 0.5) * 0.25), (rr0() - 0.5) * 0.3)); }
      roots.push(new THREE.CatmullRomCurve3(pts));
    }
    var archG = new THREE.Group(); archG.position.copy(at(cd, wr - 0.6, 0)); archG.rotation.y = cd * D2 + Math.PI; G.add(archG);
    roots.forEach(function (c, i) { var m = new THREE.Mesh(new THREE.TubeGeometry(c, low ? 30 : 60, 0.18 + (i % 3) * 0.06, 6, false), bark); m.castShadow = !low; archG.add(m); });

    // ── 3. 室內生態植栽槽（右側窗下、左側角落）＋苔蘚岩石、蕨類、藍蘑菇 ───
    var PL = [[30, 80], [114, 150], [212, 236], [304, 328]], stoneM = new THREE.MeshStandardMaterial({ color: 0x4b5560, roughness: 0.8 }), soilM = new THREE.MeshStandardMaterial({ color: 0x2b2416, roughness: 1 });
    var plants = [], rocks = [], shrooms = [], rp = rng(63);
    PL.forEach(function (q) {
      var r0 = wr - 1.9, r1 = wr - 0.3, box = add(new THREE.Mesh(sector(THREE, r0, r1, q[0], q[1], 0.55), stoneM), true);
      var soil = add(new THREE.Mesh(sector(THREE, r0 + 0.12, r1 - 0.12, q[0] + 0.3, q[1] - 0.3, 0.02), soilM)); soil.position.y = 0.53;
      var trim = add(new THREE.Mesh(sector(THREE, r0 - 0.02, r0 + 0.06, q[0], q[1], 0.03), M.gold)); trim.position.y = 0.55;
      for (var fa = q[0]; fa < q[1] - 0.01; fa += 3) { var fm = (fa + 1.5) * D2, wq = toW(Math.sin(fm) * (r0 + r1) / 2, Math.cos(fm) * (r0 + r1) / 2); ctx.phys.addBoxObstacle(wq[0], wq[1], 2 * r1 * Math.sin(1.5 * D2) + 0.05, r1 - r0, fm + o.rot, o.y, o.y + 0.6); }
      for (var d = q[0] + 0.6; d < q[1] - 0.4; d += low ? 1.4 : 0.8) {
        plants.push([d + (rp() - 0.5) * 0.5, r0 + 0.4 + rp() * (r1 - r0 - 0.8), 0.5 + rp() * 0.9]);
        if (rp() < 0.35) rocks.push([d + (rp() - 0.5) * 0.6, r0 + 0.3 + rp() * 0.6, 0.25 + rp() * 0.35]);
        if (rp() < 0.4) shrooms.push([d + (rp() - 0.5) * 0.6, r0 + 0.3 + rp() * 0.5, 0.2 + rp() * 0.35]);
      }
    });
    // 洞穴拱門前也放一些
    for (var c2 = 0; c2 < (low ? 10 : 22); c2++) { var dd = cd + (rp() - 0.5) * 9, rr = wr - 0.8 - rp() * 2.2; shrooms.push([dd, rr, 0.25 + rp() * 0.6, 1]); if (c2 % 3 === 0) rocks.push([dd, rr - 0.3, 0.3 + rp() * 0.4, 1]); }
    var leafM = new THREE.MeshStandardMaterial({ color: 0x2f6d33, roughness: 0.8, flatShading: true }), leaf2 = new THREE.MeshStandardMaterial({ color: 0x4f9a43, roughness: 0.8, flatShading: true });
    var fernG = new THREE.IcosahedronGeometry(0.5, 1), bushG = new THREE.DodecahedronGeometry(0.5, 0);   // 葉叢（低多邊形）
    var fI = new THREE.InstancedMesh(fernG, leafM, plants.length), bI = new THREE.InstancedMesh(bushG, leaf2, plants.length);
    plants.forEach(function (q, i) { var p = at(q[0], q[1], 0.55); dm.position.set(p.x, 0.55 + q[2] * 0.4, p.z); dm.rotation.set(q[1], q[0] * 7, 0); dm.scale.set(q[2] * 1.1, q[2] * 0.85, q[2] * 1.1); dm.updateMatrix(); fI.setMatrixAt(i, dm.matrix);
      dm.position.y = 0.55 + q[2] * 0.25; dm.rotation.set(0, q[0] * 3, 0); dm.scale.set(q[2] * 0.7, q[2] * 0.5, q[2] * 0.7); dm.updateMatrix(); bI.setMatrixAt(i, dm.matrix); });
    var rI = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.5, 0), new THREE.MeshStandardMaterial({ color: 0x5f6f58, roughness: 0.9, flatShading: true }), rocks.length);
    rocks.forEach(function (q, i) { var y = q[3] ? 0 : 0.55, p = at(q[0], q[1], y + q[2] * 0.3); dm.position.copy(p); dm.rotation.set(q[0], q[1], 0); dm.scale.set(q[2] * 1.3, q[2] * 0.8, q[2]); dm.updateMatrix(); rI.setMatrixAt(i, dm.matrix); });
    var stM = new THREE.MeshBasicMaterial({ color: 0x9fe8ff, toneMapped: false }), capM = new THREE.MeshBasicMaterial({ color: 0x46b8ff, toneMapped: false, transparent: true, opacity: 0.9 });
    var sI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.04, 0.06, 1, 6), stM, shrooms.length), kI = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 12, 6, 0, 6.2832, 0, Math.PI / 2), capM, shrooms.length);
    shrooms.forEach(function (q, i) { var y = q[3] ? 0 : 0.55, p = at(q[0], q[1], 0); dm.rotation.set(0, 0, 0); dm.position.set(p.x, y + q[2] / 2, p.z); dm.scale.set(q[2], q[2], q[2]); dm.updateMatrix(); sI.setMatrixAt(i, dm.matrix); dm.position.y = y + q[2] * 0.95; dm.scale.set(q[2] * 0.6, q[2] * 0.4, q[2] * 0.6); dm.updateMatrix(); kI.setMatrixAt(i, dm.matrix); });
    [fI, bI, rI].forEach(function (m) { m.castShadow = false; m.receiveShadow = true; G.add(m); }); G.add(sI); G.add(kI);
    var cp = toW(Math.sin(cd * D2) * (wr - 2), Math.cos(cd * D2) * (wr - 2)); ctx.phys.addBoxObstacle(cp[0], cp[1], cW, 2.6, cd * D2 + o.rot, o.y, o.y + 1);   // 洞穴前的蘑菇、岩石區

    // ── 4. 天花：深色天花板、圓形穹頂光圈（星空藍石）、樹枝結構、點點燈 ─────
    var CY = 14.6, ceilM = new THREE.MeshStandardMaterial({ map: M.woodTex, color: 0x6a5a4a, roughness: 0.7, side: THREE.DoubleSide });
    var ceil = add(new THREE.Mesh(new THREE.RingGeometry(16.4, wr + 1, 96, 1), ceilM)); ceil.rotation.x = Math.PI / 2; ceil.position.y = CY;
    var dc = cv(low ? 512 : 1024, low ? 512 : 1024), dg = dc.getContext("2d"); darkStone(dg, dc.width, 101, "#0c1a33");
    var rs = rng(5); for (var st = 0; st < 260; st++) { var x = rs() * dc.width, y = rs() * dc.height, sz = rs() * 2.4 + 0.4; dg.fillStyle = "rgba(255,240,200," + (0.4 + rs() * 0.6) + ")"; dg.beginPath(); dg.arc(x, y, sz, 0, 6.2832); dg.fill(); }
    var domeT = tex(dc), dome = add(new THREE.Mesh(new THREE.CircleGeometry(16.4, 96), new THREE.MeshBasicMaterial({ map: domeT, toneMapped: false, color: 0xbfd2ff, side: THREE.DoubleSide }))); dome.rotation.x = Math.PI / 2; dome.position.y = CY + 0.05;
    var ringL = new THREE.MeshBasicMaterial({ color: 0xffd98a, toneMapped: false });
    [[16.3, 0.22, CY - 0.1], [12.4, 0.1, CY - 0.05], [20.5, 0.12, CY - 0.12]].forEach(function (q) { var t = add(new THREE.Mesh(new THREE.TorusGeometry(q[0], q[1], 8, 160), ringL)); t.rotation.x = Math.PI / 2; t.position.y = q[2]; t.receiveShadow = false; });
    var branches = [], fl = [];
    for (var bI2 = 0; bI2 < 10; bI2++) {
      var bd = bI2 * 36 + 18, mid = bd + (bI2 % 2 ? 8 : -8), c3 = new THREE.CatmullRomCurve3([at(bd, 16.3, CY - 0.2), at(mid, 30, CY - 1.1), at(bd + (bI2 % 2 ? 4 : -4), wr - 1.2, H.sideWall.h + 0.4)]);
      branches.push(c3); var m2 = add(new THREE.Mesh(new THREE.TubeGeometry(c3, low ? 20 : 40, 0.32, 6, false), bark)); m2.castShadow = false;
      for (var q2 = 0; q2 < 20; q2++) { var pp = c3.getPointAt((q2 + 0.5) / 20); fl.push(pp.x + (rs() - 0.5) * 0.5, pp.y - 0.25 - rs() * 0.2, pp.z + (rs() - 0.5) * 0.5); }
    }
    var flG = new THREE.BufferGeometry(); flG.setAttribute("position", new THREE.Float32BufferAttribute(fl, 3));
    var flM = new THREE.PointsMaterial({ color: 0xffd98a, size: 0.2, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }); G.add(new THREE.Points(flG, flM));

    // ── 5. 吊燈：會議桌上方的金色光環吊燈（主背牆側較密） ─────────────────
    var lampDeg = [140, 165, 195, 220, 250, 110, 290, 70], lampG = new THREE.TorusGeometry(1.5, 0.11, 8, 48), diskG = new THREE.CircleGeometry(1.42, 40), rodG = new THREE.CylinderGeometry(0.025, 0.025, 1, 4);
    var lampM = new THREE.MeshStandardMaterial({ color: 0xd8b25e, metalness: 0.9, roughness: 0.25, emissive: 0xffc860, emissiveIntensity: 1.2 });
    var diskM = new THREE.MeshBasicMaterial({ color: 0xfff0c8, transparent: true, opacity: 0.55, toneMapped: false, side: THREE.DoubleSide, depthWrite: false });
    M.lamps = lampDeg.map(function (deg, i) { return [deg, i < 5 ? 8.2 + (i % 2) * 0.7 : 9.2]; });
    var lI = new THREE.InstancedMesh(lampG, lampM, lampDeg.length), dI = new THREE.InstancedMesh(diskG, diskM, lampDeg.length), roI = new THREE.InstancedMesh(rodG, M.gold, lampDeg.length * 3);
    lampDeg.forEach(function (deg, i) {
      var y = i < 5 ? 8.2 + (i % 2) * 0.7 : 9.2, p = at(deg, 13.9, y);
      dm.position.copy(p); dm.rotation.set(Math.PI / 2, 0, 0); dm.scale.set(1, 1, 1); dm.updateMatrix(); lI.setMatrixAt(i, dm.matrix); dm.position.y = y - 0.02; dm.updateMatrix(); dI.setMatrixAt(i, dm.matrix);
      for (var k2 = 0; k2 < 3; k2++) { var a2 = k2 / 3 * 6.2832, L = CY - y; dm.position.set(p.x + Math.cos(a2) * 1.3, y + L / 2, p.z + Math.sin(a2) * 1.3); dm.rotation.set(0, 0, 0); dm.scale.set(1, L, 1); dm.updateMatrix(); roI.setMatrixAt(i * 3 + k2, dm.matrix); }
    });
    lI.castShadow = false; G.add(lI); G.add(dI); G.add(roI);
    ctx.anims.push(function (t, dt) { fallT.offset.y = (fallT.offset.y - (dt || 0.016) * 0.9) % 1; flM.opacity = 0.7 + Math.sin(t * 2.6) * 0.2; capM.opacity = 0.8 + Math.sin(t * 2.2 + 1) * 0.12; lampM.emissiveIntensity = 1.1 + Math.sin(t * 1.2) * 0.15; });
  }

  // ═════════ 質感優化 A（燈光與光暈）＋E（細節） ═════════
  // 漸層貼圖：radial＝圓環（環形扇區的平面 UV），vert＝上下漸層
  function gradTex(THREE, kind, stops, N) {
    N = N || 256; var c = document.createElement("canvas"); c.width = c.height = N; var g = c.getContext("2d"), gr;
    if (kind === "vert") gr = g.createLinearGradient(0, 0, 0, N); else gr = g.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
    stops.forEach(function (s) { gr.addColorStop(s[0], s[1]); }); g.fillStyle = gr; g.fillRect(0, 0, N, N);
    var t = new THREE.CanvasTexture(c); return t;
  }
  function hallPolish(ctx, G, o, toW, M, S) {
    var THREE = ctx.THREE, D2 = D2R, low = M.low, H = HALL, wr = H.sideWall.r, dm = new THREE.Object3D(), T = H.table;
    var at = function (deg, r, y) { var a = deg * D2; return new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r); };
    var gadd = function (m) { m.castShadow = m.receiveShadow = false; G.add(m); return m; };
    var additive = function (map, col, op, extra) { return new THREE.MeshBasicMaterial(Object.assign({ color: col, alphaMap: map, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }, extra || {})); };
    var shade = function (map, op) { return new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: map, transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); };

    // ── A1. 發光材質提亮（HDR）：燈帶、光帶、吊燈超過泛光門檻才會有光暈 ─────────
    [S.led].concat(S.rings).forEach(function (m) { var cyan = m.color.b > m.color.r; m.color.setHex(cyan ? 0x38c8ff : 0xffb040).multiplyScalar(1.35); });   // 提亮但保留金色／青色（不會過曝成白色）
    S.glow.color.multiplyScalar(1.6);

    // ── A2. 接觸陰影（事先畫好的柔和陰影）：牆腳、會議桌、委員椅、主背牆、櫃子、植栽槽 ─────
    var ringShadow = function (rIn, rOut, rPeak, a0, a1, op) {   // 地板上的環形陰影；a0..a1 是 φ 角度
      var c = document.createElement("canvas"), N = 512; c.width = c.height = N; var g = c.getContext("2d");
      var gr = g.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2), k = function (r) { return Math.max(0, Math.min(1, r / rOut)); };
      gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(k(rIn), "rgba(255,255,255,0)"); gr.addColorStop(k(rPeak), "rgba(255,255,255,1)"); gr.addColorStop(1, rPeak >= rOut - 0.01 ? "rgba(255,255,255,1)" : "rgba(255,255,255,0)");
      g.fillStyle = gr; g.fillRect(0, 0, N, N); var t = new THREE.CanvasTexture(c);
      var m = gadd(new THREE.Mesh(new THREE.RingGeometry(rIn, rOut, Math.max(48, Math.round((a1 - a0) / 1.5)), 1, (a0 - 90) * D2, (a1 - a0) * D2), shade(t, op)));
      m.rotation.x = -Math.PI / 2; m.position.y = 0.035; return m;
    };
    ringShadow(wr - 2.2, wr, wr, 0, 360, 0.55);                                  // 側牆牆腳
    ringShadow(T.r0 - 0.9, T.r1 + 1.1, (T.r0 + T.r1) / 2, T.gap - 2, 360 - T.gap + 2, 0.5);   // 會議桌下
    ringShadow(H.mainWall.r - 2.4, H.mainWall.r + 0.2, H.mainWall.r, H.mainWall.a0 - 3, H.mainWall.a1 + 3, 0.55);
    var csT = gradTex(THREE, "radial", [[0, "rgba(255,255,255,1)"], [0.55, "rgba(255,255,255,.6)"], [1, "rgba(255,255,255,0)"]]);
    var csI = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.1, 1.1), shade(csT, 0.45), M.seats.length);
    M.seats.forEach(function (deg, i) { var p = at(deg, H.chairR, 0.04); dm.position.copy(p); dm.rotation.set(-Math.PI / 2, 0, 0); dm.scale.set(1, 1, 1); dm.updateMatrix(); csI.setMatrixAt(i, dm.matrix); });
    gadd(csI);
    // 牆面下緣的暗角（牆跟地板交界不再是一條硬線）
    var aoV = gradTex(THREE, "vert", [[0, "rgba(255,255,255,0)"], [1, "rgba(255,255,255,1)"]]);
    var aoWall = function (r, d0, d1, h, op) { var m = gadd(new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, Math.max(16, Math.round((d1 - d0) / 1.5)), 1, true, d0 * D2, (d1 - d0) * D2), new THREE.MeshBasicMaterial({ color: 0, alphaMap: aoV, transparent: true, opacity: op, depthWrite: false, side: THREE.BackSide }))); m.position.y = h / 2 + 0.01; };
    H.sideWall.arcs.forEach(function (q) { aoWall(wr - 0.06, q[0], q[1], 1.6, 0.5); });
    aoWall(H.mainWall.r - 0.06, H.mainWall.a0, H.mainWall.a1, 2.2, 0.45);

    // ── A3. 燈帶光暈：牆頂往下洗牆的暖光、牆腳往上的光、地板上的反光帶 ──────────
    var washT = gradTex(THREE, "vert", [[0, "rgba(255,255,255,1)"], [0.25, "rgba(255,255,255,.45)"], [1, "rgba(255,255,255,0)"]]);
    var upT = gradTex(THREE, "vert", [[0, "rgba(255,255,255,0)"], [0.7, "rgba(255,255,255,.35)"], [1, "rgba(255,255,255,1)"]]);
    var band = function (r, d0, d1, y0, h, map, col, op) { var m = gadd(new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, Math.max(16, Math.round((d1 - d0) / 1.5)), 1, true, d0 * D2, (d1 - d0) * D2), additive(map, col, op, { side: THREE.BackSide }))); m.position.y = y0 + h / 2; return m; };
    H.sideWall.arcs.forEach(function (q) { band(wr - 0.08, q[0], q[1], H.sideWall.h - 2.2, 2.1, washT, 0xffc878, 0.32); band(wr - 0.08, q[0], q[1], 0.1, 0.9, upT, 0xffc878, 0.22); });
    band(H.mainWall.r - 0.08, H.mainWall.a0, H.mainWall.a1, H.mainWall.h - 2.6, 2.5, washT, 0xffd59a, 0.26);
    var floorGlowT = (function () { var c = document.createElement("canvas"), N = 512; c.width = c.height = N; var g = c.getContext("2d"), gr = g.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2), k = (wr - 1.4) / wr;
      gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(k, "rgba(255,255,255,0)"); gr.addColorStop(0.985, "rgba(255,255,255,.9)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, N, N); return new THREE.CanvasTexture(c); })();
    var fgm = gadd(new THREE.Mesh(new THREE.RingGeometry(wr - 1.4, wr, 160, 1), additive(floorGlowT, 0xffc878, 0.18))); fgm.rotation.x = -Math.PI / 2; fgm.position.y = 0.04;
    // 光帶周圍的柔光（同心圓光帶外再加一圈寬的淡光）
    var hT = gradTex(THREE, "vert", [[0, "rgba(255,255,255,0)"], [0.5, "rgba(255,255,255,1)"], [1, "rgba(255,255,255,0)"]]);
    H.rings.forEach(function (q) {
      var c = document.createElement("canvas"), N = 512; c.width = c.height = N; var g = c.getContext("2d"), R = q[0] + 0.7, gr = g.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2), k = function (r) { return r / R; };
      gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(k(q[0] - 0.7), "rgba(255,255,255,0)"); gr.addColorStop(k(q[0]), "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, N, N);
      var m = gadd(new THREE.Mesh(new THREE.RingGeometry(Math.max(0.1, q[0] - 0.7), R, Math.max(64, Math.round(q[0] * 8)), 1), additive(new THREE.CanvasTexture(c), q[2], 0.22))); m.rotation.x = -Math.PI / 2; m.position.y = 0.032;
    });

    // ── A4. 吊燈光錐、穹頂光柱、主背牆前的藍色光霧 ───────────────────────
    var coneT = gradTex(THREE, "vert", [[0, "rgba(255,255,255,.9)"], [0.4, "rgba(255,255,255,.35)"], [1, "rgba(255,255,255,0)"]]);
    var coneM = additive(coneT, 0xffc070, 0.05);
    (S.lamps || []).forEach(function (q) { var hgt = q[1] - T.h, m = gadd(new THREE.Mesh(new THREE.CylinderGeometry(1.35, 2.6, hgt, 28, 1, true), coneM)); m.position.copy(at(q[0], 13.9, T.h + hgt / 2)); });
    var shaft = gadd(new THREE.Mesh(new THREE.CylinderGeometry(16.2, 14.5, 9, 64, 1, true), additive(coneT, 0xbcd6ff, 0.07))); shaft.position.y = 14.4 - 4.5;
    var fogT = gradTex(THREE, "radial", [[0, "rgba(255,255,255,1)"], [1, "rgba(255,255,255,0)"]]);
    var fogM = new THREE.SpriteMaterial({ map: fogT, color: 0x4aa8ff, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    for (var f = 0; f < (low ? 4 : 8); f++) { var sp = new THREE.Sprite(fogM); sp.position.copy(at(158 + f * (44 / ((low ? 4 : 8) - 1)), H.mainWall.r - 1.5, 1.2)); sp.scale.set(7, 3.2, 1); G.add(sp); }

    // ── E1. 牆面飾板：深色護牆板、金色腰線、上方鑲金框木板 ───────────────────
    var panel = canvasTex(THREE, low ? 256 : 512, function (g, n) {
      wood(g, n, 13, true);
      g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(0, n * 0.7, n, n * 0.3);                    // 下方護牆板較深
      g.fillStyle = "rgba(240,205,120,.95)"; g.fillRect(0, n * 0.695, n, n * 0.012); g.fillRect(0, n * 0.04, n, n * 0.008);   // 金色腰線、頂線
      g.strokeStyle = "rgba(240,205,120,.85)"; g.lineWidth = n * 0.008; g.strokeRect(n * 0.1, n * 0.1, n * 0.8, n * 0.54);    // 上方鑲金框
      g.strokeStyle = "rgba(0,0,0,.45)"; g.lineWidth = n * 0.012; g.strokeRect(n * 0.13, n * 0.13, n * 0.74, n * 0.48);
      g.fillStyle = "rgba(255,220,160,.06)"; g.fillRect(n * 0.14, n * 0.14, n * 0.72, n * 0.46);
      g.strokeStyle = "rgba(240,205,120,.6)"; g.lineWidth = n * 0.006; g.strokeRect(n * 0.12, n * 0.75, n * 0.76, n * 0.18);   // 護牆板框
      g.fillStyle = "rgba(0,0,0,.5)"; g.fillRect(0, 0, n * 0.012, n); g.fillRect(n - n * 0.012, 0, n * 0.012, n);               // 板縫
    }, true);
    panel.wrapS = panel.wrapT = THREE.RepeatWrapping;
    S.sideWalls.forEach(function (m) { var bays = Math.round(m.userData.span / 5.2); var t = panel.clone(); t.needsUpdate = true; t.repeat.set(bays, 1); m.material = m.material.clone(); m.material.map = t; m.material.roughness = 0.45; m.material.metalness = 0.08; });

    // ── E2. 地坪：放射金線、菱形金飾 ─────────────────────────────────────
    var lineM = new THREE.MeshBasicMaterial({ color: 0xe8c36a, transparent: true, opacity: 0.6, toneMapped: false, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    var spokes = []; for (var sd = 15; sd < 360; sd += 30) if (sd > 20 && sd < 340) spokes.push(sd);
    var segs = [[9.6, 11.5], [11.7, 19.4], [19.6, 30.9], [31.1, 43.4]];
    var sI = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.07, 1), lineM, spokes.length * segs.length), si = 0;
    spokes.forEach(function (deg) { segs.forEach(function (sg) { var mid = (sg[0] + sg[1]) / 2, L = sg[1] - sg[0]; dm.position.copy(at(deg, mid, 0.031)); dm.rotation.set(-Math.PI / 2, deg * D2, 0, "YXZ"); dm.scale.set(1, L, 1); dm.updateMatrix(); sI.setMatrixAt(si++, dm.matrix); }); });
    gadd(sI);
    var dia = []; for (var dd = 5; dd < 360; dd += 10) if (dd > 12 && dd < 348) dia.push(dd);
    var dI = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.55, 0.55), lineM, dia.length * 2), di = 0;
    dia.forEach(function (deg) { [25.2, 37.2].forEach(function (rr) { dm.position.copy(at(deg, rr, 0.031)); dm.rotation.set(-Math.PI / 2, deg * D2, Math.PI / 4, "YXZ"); dm.scale.set(1, 1, 1); dm.updateMatrix(); dI.setMatrixAt(di++, dm.matrix); }); });
    gadd(dI);

    // ── E3. 會議桌桌面：名牌、資料夾、水杯 ─────────────────────────────────
    var plateM = new THREE.MeshStandardMaterial({ color: 0x1b1b20, metalness: 0.5, roughness: 0.3 }), folderM = new THREE.MeshStandardMaterial({ color: 0xf4eee0, roughness: 0.7 });
    var glassM = new THREE.MeshStandardMaterial({ color: 0xdff2ff, transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.1 });
    var n = M.seats.length, plI = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 0.09, 0.03), plateM, n), pgI = new THREE.InstancedMesh(new THREE.BoxGeometry(0.36, 0.015, 0.035), M.gold, n);
    var foI = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.012, 0.23), folderM, n), glI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.03, 0.12, 10), glassM, n);
    M.seats.forEach(function (deg, i) {
      var a = deg * D2, rot = a + Math.PI;
      dm.scale.set(1, 1, 1); dm.position.copy(at(deg, T.r0 + 0.2, T.h + 0.045)); dm.rotation.set(0, rot, 0); dm.updateMatrix(); plI.setMatrixAt(i, dm.matrix);
      dm.position.y = T.h + 0.095; dm.updateMatrix(); pgI.setMatrixAt(i, dm.matrix);
      dm.position.copy(at(deg + 1.3, T.r1 - 0.45, T.h + 0.008)); dm.rotation.set(0, rot + 0.15, 0); dm.updateMatrix(); foI.setMatrixAt(i, dm.matrix);
      dm.position.copy(at(deg - 1.5, T.r1 - 0.55, T.h + 0.06)); dm.rotation.set(0, 0, 0); dm.updateMatrix(); glI.setMatrixAt(i, dm.matrix);
    });
    [plI, pgI, foI, glI].forEach(function (m) { G.add(m); });

    // ── E4. 主背牆下的發光水晶座、證書畫燈、承諾牆光暈 ──────────────────────
    var crysM = new THREE.MeshBasicMaterial({ color: 0x7fd6ff, toneMapped: false, transparent: true, opacity: 0.9 }); crysM.color.multiplyScalar(1.5);
    var cr = rng(29), cl = []; for (var cc = 0; cc < (low ? 9 : 15); cc++) { var d0 = 160 + cc * (40 / ((low ? 9 : 15) - 1)); for (var k = 0; k < 3; k++) cl.push([d0 + (cr() - 0.5) * 1.2, H.mainWall.r - 0.7 - cr() * 0.5, 0.3 + cr() * 0.6, cr()]); }
    var cI = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.22, 0), crysM, cl.length);
    cl.forEach(function (q, i) { dm.position.copy(at(q[0], q[1], q[2] * 0.6)); dm.rotation.set((q[3] - 0.5) * 0.6, q[3] * 6, (q[3] - 0.5) * 0.5); dm.scale.set(q[2], q[2] * 2.6, q[2]); dm.updateMatrix(); cI.setMatrixAt(i, dm.matrix); });
    gadd(cI);
    var barI = new THREE.InstancedMesh(new THREE.BoxGeometry(1.0, 0.07, 0.12), M.gold, S.certSlots.length), washM = additive(coneT, 0xffd9a0, 0.2), wI = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.3, 1.9), washM, S.certSlots.length);
    S.certSlots.forEach(function (sl, i) { var rot = sl.deg * D2 + Math.PI; dm.scale.set(1, 1, 1);
      dm.position.copy(at(sl.deg, wr - 0.35, sl.y + 0.98)); dm.rotation.set(0, rot, 0); dm.updateMatrix(); barI.setMatrixAt(i, dm.matrix);
      dm.position.copy(at(sl.deg, wr - 0.22, sl.y + 0.1)); dm.updateMatrix(); wI.setMatrixAt(i, dm.matrix); });
    G.add(barI); gadd(wI);
    var haloT = gradTex(THREE, "radial", [[0, "rgba(255,255,255,.9)"], [0.6, "rgba(255,255,255,.35)"], [1, "rgba(255,255,255,0)"]]);
    var ph = gadd(new THREE.Mesh(new THREE.PlaneGeometry(10, 12), additive(haloT, 0xffc070, 0.22))); ph.position.copy(at(90, wr - 0.95, 5)); ph.rotation.y = 90 * D2 + Math.PI;

    // ── A5. 室內反射：第一次走進大廳時，從大廳中央拍一張環境貼圖給地板、桌面、金屬用（world.js） ──
    (ctx.indoorEnvs || (ctx.indoorEnvs = [])).push({ pos: new THREE.Vector3().copy(G.position).add(new THREE.Vector3(0, 3, 0)), mats: S.envMats, low: low });
    ctx.anims.push(function (t) { coneM.opacity = 0.045 + Math.sin(t * 1.2) * 0.012; fogM.opacity = 0.13 + Math.sin(t * 0.8) * 0.04; crysM.opacity = 0.8 + Math.sin(t * 2.4) * 0.15; });
  }
  // 給新世界樹 1F 的小廳版（world-tree-hall-s.js）共用的畫布貼圖與資料
  NS.hallKit = { canvasTex: canvasTex, darkStone: darkStone, wood: wood, medallion: medallion, sector: sector, emblem: emblem, drawCert: drawCert, promisePanel: promisePanel, pillarSide: pillarSide, landscape: landscape, gradTex: gradTex, fit: fit, ITEMS: ITEMS, PROMISES: PROMISES, FONT: FONT, SANS: SANS, GOLD: GOLD, GOLD2: GOLD2 };
})(window);
