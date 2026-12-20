/*!
 * MFWorld Tree Hall — 世界樹 1F「晁海品質認證委員會」室內裝潢
 *   c.treeHall1F({ x, z, y, rot, K })：由 world-props.js 的 worldTreeGLB() 呼叫。
 *   座標：以世界樹中心為原點、跟著世界樹旋轉（rot），單位公尺；+Z＝大門（面向學院），−Z＝主背牆，−X＝左側證書牆，+X＝右側承諾牆。
 *   第 1 步：議事廳弧牆、深色石材地坪、金色同心圓光帶、生命樹徽章拼花（中央＝螺旋光梯）、C 形會議桌、委員椅、桌上平板、碰撞。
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
    var top = add(new THREE.Mesh(sector(THREE, T.r0, T.r1, a0, a1, 0.07), topM), true); top.position.y = T.h - 0.07;
    var body = add(new THREE.Mesh(sector(THREE, T.r0 + 0.25, T.r1 - 0.2, a0 + 0.6, a1 - 0.6, T.h - 0.07), bodyM), true);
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
    var leather = new THREE.MeshStandardMaterial({ color: 0x2a2b30, roughness: 0.5, metalness: 0.05 });
    var chrome = new THREE.MeshStandardMaterial({ color: 0xc9ccd2, roughness: 0.25, metalness: 0.9 });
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
    };
    var sideM = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.6, metalness: 0.05 });
    H.sideWall.arcs.forEach(function (q) { arcWall(H.sideWall.r, H.sideWall.h, q[0], q[1], sideM, Math.round((q[1] - q[0]) / 6)); });
    // 側牆的深藍立柱（每 15°，金色頂蓋）
    var pil = [], capG = new THREE.BoxGeometry(1.0, 0.25, 1.0), pilG = new THREE.BoxGeometry(0.9, H.sideWall.h, 0.9);
    H.sideWall.arcs.forEach(function (q) { for (var d = q[0]; d <= q[1] + 0.01; d += 15.5) pil.push(d); });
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
    arcWall(H.mainWall.r, H.mainWall.h, H.mainWall.a0, H.mainWall.a1, blueM, 0);

    // ── 遠處不畫、光帶微微呼吸 ───────────────────────────────────
    (this._realLod || (this._realLod = [])).push({ im: G, c: new THREE.Vector3(o.x, o.y + 6, o.z), r: 50, d: 140 });
    this.anims.push(function (t) { var b = 0.78 + Math.sin(t * 1.6) * 0.12; for (var i = 0; i < ringMs.length; i++) ringMs[i].opacity = b; glowM.opacity = 0.28 + Math.sin(t * 2.2) * 0.08; });
    this.treeHall = { group: G, layout: H, seats: seats };
    return G;
  };
})(window);
