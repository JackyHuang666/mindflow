/*!
 * EarthBulwark — 地元素特殊技能 5「厚土庇護壁」
 *
 *   實體屏障：角色周圍 2 m 升起一圈六邊形晶體岩壁（span 360＝整圈；也可設成弧形）、厚 0.5 m、高 1.2 m，持續 duration 秒後沉回地面
 *     ・角色撞得到、站得上去（臨時墊腳台；1.2 m 也能用攀爬上去），怪獸走不過去
 *     ・blocks(a, b)：線段 a→b 是否被岩壁擋住（敵方投射物、穿牆攻擊用）；solidAt(x, y, z)：這點是否在岩壁裡
 *     ・hit(pos)：岩壁受擊——六邊形網格泛起岩石褐色漣漪並釋放治癒光波
 *   溫潤庇護區：以施放點為中心半徑 heal.radius（3 m）的地面光環；站在裡面的成員每秒觸發一次回復（由外部 onTick 處理數值）
 *
 * 用法：
 *   var bw = new MFChar.EarthBulwark({ THREE, scene, vfx, low, groundAt });
 *   bw.deploy(center, yaw, { radius: 2, span: 150, height: 1.2, thick: 0.5, duration: 7, healRadius: 3 });
 *   bw.update(dt, members, onTick)   members＝[{ id, pos }]；每秒對區內成員呼叫 onTick(member)
 *   bw.groundAt(x, z, y, g)          站在岩壁頂端時回傳頂端高度，否則回傳 g
 *   bw.collide(P, v, r)              角色碰撞
 *   bw.pushOut(o, r)                 把怪獸（{x, z}）推出岩壁
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {};
  var STEP = 0.45;

  function EarthBulwark(o) {
    var THREE = this.THREE = o.THREE;
    this.o = o; this.scene = o.scene; this.vfx = o.vfx;
    this.active = false; this.t = 0; this.rise = 0; this.hitT = 9; this.tickT = 0;
    var lin = function (c) { return new THREE.Color(c).convertSRGBToLinear(); };
    this.cAmber = lin(0xe0a63a); this.cBrown = lin(0x8a6440); this.cEm = lin(0x4fe3a0); this.cGold = lin(0xffd77a);
    this.sprouts = [];
  }
  var P = EarthBulwark.prototype;

  /** 六邊形晶體磚（尖頂朝上）：外緣半徑 1、厚度 1（z＝徑向），前後兩面有倒角 */
  P.brickGeo = function () {
    var THREE = this.THREE, pos = [], i, C = [[0.84, 0.5], [1, 0.33], [1, -0.33], [0.84, -0.5]];
    function v(l, k) { var a = Math.PI / 6 + k * Math.PI / 3; return [Math.cos(a) * C[l][0], Math.sin(a) * C[l][0], C[l][1]]; }
    for (i = 0; i < 6; i++) { pos = pos.concat([0, 0, 0.5], v(0, i), v(0, i + 1), [0, 0, -0.5], v(3, i + 1), v(3, i)); for (var l = 0; l < 3; l++) pos = pos.concat(v(l, i), v(l + 1, i), v(l, i + 1), v(l, i + 1), v(l + 1, i), v(l + 1, i + 1)); }
    var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
  };
  var HITF = "uniform vec3 uHit; uniform float uHitT; float ripple(vec3 w){ float d = distance(w, uHit); return exp(-abs(d - uHitT * 3.2) * 7.0) * (1.0 - smoothstep(0.0, 0.8, uHitT)) + exp(-d * 3.0) * (1.0 - smoothstep(0.0, 0.35, uHitT)); }";
  /** 牆：晶體磚（琥珀岩褐色的厚晶體、金色稜邊、根部透碧綠光） */
  P.wallMat = function (H) {
    var E = NS.EarthCataclysm;
    var m = E.glowMaterial(this.THREE, HITF + "attribute vec2 aR; varying vec3 vL, vN, vV, vW; varying vec2 vR; void main(){ vL = position; vR = aR; vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0); mat3 im = mat3(instanceMatrix); vec3 n = normal / vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2])); vN = normalize(mat3(modelMatrix) * (im * n)); vW = wp.xyz; vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }",
      E.NOISE + HITF + "uniform float uT, uA, uBase, uH, uHot; varying vec3 vL, vN, vV, vW; varying vec2 vR; void main(){ vec3 N = normalize(vN), V = normalize(vV); vec2 q = abs(vL.xy); float hd = max(q.x, q.x * 0.5 + q.y * 0.8660254) / 0.8660254; float face = smoothstep(0.45, 0.49, abs(vL.z)); float aa = fwidth(hd); float ed = max(face * smoothstep(0.80 - aa, 0.835, hd), (1.0 - face) * smoothstep(0.05, 0.0, abs(abs(vL.z) - 0.335)));" +
      " float f = pow(1.0 - abs(dot(N, V)), 2.0); float lam = 0.55 + 0.45 * dot(N, normalize(vec3(0.45, 0.8, 0.4))); vec2 pq = vL.xy - V.xy * 0.22; float n = fbm(pq * 1.7 + vR.x * 37.0), n2 = fbm(pq * 5.0 + vR.x * 91.0); float y = clamp((vW.y - uBase) / uH, 0.0, 1.0);" +
      " vec3 c = mix(vec3(0.30, 0.17, 0.07), vec3(0.80, 0.53, 0.23), clamp(n * 1.05 + y * 0.22 - 0.12, 0.0, 1.0)) * (0.70 + 0.55 * lam) * (0.82 + 0.36 * vR.x); float vein = (1.0 - smoothstep(0.010, 0.050, abs(n2 - 0.5))) * face; c = mix(c, vec3(1.0, 0.80, 0.42), vein * 0.42);" +
      " float rn = face * (1.0 - smoothstep(0.03, 0.06, abs(hd - 0.44))) * step(0.62, vR.x); float br = 0.5 + 0.5 * sin(uT * 2.2 + vR.x * 30.0); c = mix(c, vec3(0.45, 1.0, 0.74), rn * (0.45 + 0.5 * br)); float root = exp(-y * 5.0); c = mix(c, vec3(0.10, 0.80, 0.48), root * (0.30 + 0.25 * br) + root * ed * 0.4); c = mix(c, mix(vec3(1.0, 0.80, 0.42), vec3(0.72, 1.0, 0.86), root), ed * 0.85);" +
      " float hp = ripple(vW); c = mix(c, vec3(1.0, 0.95, 0.76), clamp(hp, 0.0, 1.0) * 0.8); c = mix(c, vec3(0.80, 1.0, 0.90), uHot * 0.55); float a = 0.50 + 0.16 * n + ed * 0.42 + f * 0.20 + rn * 0.2 + root * 0.15 + hp * 0.35 + uHot * 0.3; a = clamp(a, 0.0, 0.96) * uA; gl_FragColor = vec4(c * a, a); }",
      { uT: { value: 0 }, uA: { value: 1 }, uBase: { value: 0 }, uH: { value: H }, uHot: { value: 0 }, uHit: { value: new this.THREE.Vector3() }, uHitT: { value: 9 } });
    m.side = this.THREE.FrontSide; return m;
  };
  /** 穹頂：同樣的六邊形晶體，比牆薄很多（看得到天空），由牆頂往上一片片合起來 */
  P.domeMat = function () {
    var E = NS.EarthCataclysm, wu = this.mat.uniforms;
    var m = E.glowMaterial(this.THREE, HITF + "attribute float aE, aId; attribute vec3 aC; uniform float uF; varying float vE, vId, vF, vY; varying vec3 vW; void main(){ vE = aE; vY = aC.y; float k = clamp(uF * 1.6 - aC.y * 0.6, 0.0, 1.0); vId = k > 0.01 && aC.y > 0.03 ? aId : -1.0; vec3 q = aC + (position - aC) * mix(0.1, 0.97, k); q *= 1.0 + (1.0 - k) * 0.22; q.y = max(q.y, 0.0); vec4 wp = modelMatrix * vec4(q, 1.0); vW = wp.xyz; vec4 m = viewMatrix * wp; vF = 1.0 - abs(dot(normalize(normalMatrix * normal), normalize(m.xyz))); gl_Position = projectionMatrix * m; }",
      HITF + "uniform float uT, uA; varying float vE, vId, vF, vY; varying vec3 vW; void main(){ if (vId < 0.0) discard; float w = fwidth(vE) * 1.2, ed = smoothstep(0.90 - w, 0.93, vE), bev = smoothstep(0.5, 1.0, vE), f = vF * vF; float tw = pow(max(0.0, sin(uT * 1.4 + vId * 44.0)), 10.0); float hp = ripple(vW); vec3 c = mix(vec3(0.66, 0.42, 0.15), vec3(1.0, 0.84, 0.50), clamp(ed + tw * 0.5, 0.0, 1.0)); c = mix(c, vec3(0.40, 0.98, 0.70), tw * 0.5); c = mix(c, vec3(1.0, 0.96, 0.80), clamp(hp, 0.0, 1.0) * 0.8); float a = clamp((0.055 + bev * 0.08 + ed * (0.26 + 0.30 * f) + f * f * 0.30 + tw * 0.14 + hp * 0.45) * uA, 0.0, 0.85); gl_FragColor = vec4(c * a, a * 0.85); }",
      { uT: wu.uT, uA: wu.uA, uF: { value: 0 }, uHit: wu.uHit, uHitT: wu.uHitT });
    m.side = this.THREE.FrontSide; return m;
  };
  /** 地面：牆腳裂開的土帶（縫隙透碧綠光）＋庇護區的治癒法陣（金色與碧綠的年輪往外散開、葉形紋） */
  P.zoneMat = function (R, wallR, thick) {
    var F = NS.EarthFX, E = NS.EarthCataclysm;
    var m = E.glowMaterial(this.THREE, F.FLAT_VS, E.NOISE + F.HEX + "uniform float uT, uA, uO, uHot, uHeal; varying vec2 vP; float ln(float d, float w, float aa){ return 1.0 - smoothstep(w - aa, w + aa, abs(d)); }" +
      "void main(){ vec2 p = vP * " + (R * 1.08).toFixed(3) + "; float r = length(p), th = atan(p.y, p.x), aa = fwidth(r) * 0.8; float n = fbm(p * 2.4), n2 = fbm(p * 7.0); const float W = " + wallR.toFixed(3) + ", T = " + (thick / 2).toFixed(3) + ", R = " + R.toFixed(3) + "; vec3 jd = vec3(0.05, 0.64, 0.37), br = vec3(0.74, 1.0, 0.86), gd = vec3(1.0, 0.80, 0.40);" +
      " float dw = abs(r - W) - T; float band = 1.0 - smoothstep(0.03 + 0.10 * n, 0.12 + 0.34 * n, dw); band *= uO; vec3 soil = mix(vec3(0.13, 0.095, 0.06), vec3(0.30, 0.22, 0.14), n2) * (0.75 + 0.5 * n); vec3 c = soil; float a = band * 0.92; vec4 h = hexGrid(p * 3.4); float e = hexE(h.xy); float seam = (1.0 - smoothstep(0.02, 0.09, e)) * band; float ht = 0.30 + 0.70 * uHot + 0.12 * sin(uT * 2.2); c = mix(c, mix(jd, br, uHot), seam * ht); c += jd * exp(-abs(dw) * 16.0) * (0.35 + 0.6 * uHot) * uO;" +
      " float k = th * 3.5014 + (n - 0.5) * 2.0; float cid = floor(k + 0.5); float len = 0.32 + 0.45 * h21(vec2(mod(cid, 22.0), 5.0)); float o = r - W - T; float cw = 0.13 * (1.0 - smoothstep(0.0, len, o)); float ck = (1.0 - smoothstep(cw * 0.6, cw, abs(k - cid))) * step(0.0, o) * step(o, len) * uO; c = mix(c, mix(vec3(0.03, 0.05, 0.03), mix(jd, br, uHot), 0.2 + 0.8 * uHot), ck); a = max(a, ck * 0.94);" +
      " float inn = 1.0 - smoothstep(W - T - 0.10, W - T, r); float fl = inn * uO * 0.40; vec3 ic = vec3(0.17, 0.20, 0.08); c = mix(ic, c, step(fl, a)); a = max(a, fl); float L = ln(r - (W - T - 0.16), 0.014, aa); float pt = 0.62 + 0.42 * abs(cos(3.0 * (th + uT * 0.10))); L = max(L, ln(r - pt, 0.018, aa)); L = max(L, ln(r - (0.36 + 0.24 * abs(cos(3.0 * (th - uT * 0.14)))), 0.014, aa) * 0.9); float vn1 = abs(fract((th + uT * 0.10) / 1.0471976 + 0.5) - 0.5) * 1.0471976 * r; L = max(L, ln(vn1, 0.007, aa) * step(0.30, r) * step(r, 0.98) * 0.8); L *= inn * uO;" +
      " vec3 lc = mix(gd, vec3(0.50, 1.0, 0.72), 0.5 + 0.5 * sin(uT * 1.3 + r * 3.0)); c = mix(c, lc, L * 0.92); a = max(a, L * 0.92); float rg = 0.0; for (int i = 0; i < 2; i++) { float q = fract(uT * 0.32 + float(i) * 0.5); float d = r - q * R; rg += exp(-abs(d) * (d > 0.0 ? 34.0 : 7.0)) * (1.0 - q) * q * 3.2; } rg *= 1.0 - band * 0.7; float ed = ln(r - R * 0.985, 0.022, aa) + exp(-abs(r - R * 0.985) * 12.0) * 0.18; c = mix(c, lc, clamp(ed, 0.0, 1.0) * 0.9 * step(a, 0.5)); a = max(a, clamp(ed, 0.0, 1.0) * 0.8 * uO);" +
      " float hr = r - uHeal * R * 1.1; float hw = exp(-abs(hr) * (hr > 0.0 ? 30.0 : 6.0)) * (1.0 - uHeal) * step(uHeal, 0.999); vec3 g = lc * (rg * 0.55 + hw * 0.7) * uO; c = c * a + g; a = max(a, (rg * 0.30 + hw * 0.4) * uO); a *= uA; c *= uA; if (a < 0.004) discard; gl_FragColor = vec4(c, min(a, 1.0)); }",
      { uT: this.mat.uniforms.uT, uA: { value: 0 }, uO: { value: 0 }, uHot: { value: 0 }, uHeal: { value: 1 } });
    m.polygonOffset = true; m.polygonOffsetFactor = -3; m.polygonOffsetUnits = -3; return m;
  };
  /** 建立牆、穹頂、地面（同樣的規格只建一次，之後重複使用） */
  P.build = function (p) {
    var key = [p.radius, p.thick, p.height, p.healRadius, this.span].join(); if (this.key === key) return;
    this.free(); this.key = key;
    var THREE = this.THREE, g = this.group = new THREE.Group(), full = this.full(), i, j; g.userData.mfFx = true; g.visible = false; this.scene.add(g);
    var arc = this.span * p.radius, n = Math.max(3, Math.round(arc / 0.45)), wd = arc / n, a = wd / Math.sqrt(3), rows = Math.max(2, Math.round((p.height - 0.5 * a) / (1.5 * a))), sy = p.height / (1.5 * a * rows + 0.5 * a), D = this.D = new THREE.Object3D(), br = this.bricks = [];
    for (j = 0; j < rows; j++) for (i = 0; i < n; i++) {
      var ang = -this.span / 2 + this.span * (i + (j % 2 ? 1 : 0.5)) / n; if (!full && j % 2 && i === n - 1) continue;
      var q = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453; q -= Math.floor(q);
      br.push({ a: ang, y: (a + 1.5 * a * j) * sy, j: j, q: q, dl: 0.05 + j * 0.085 + q * 0.09 });
    }
    this.bs = { w: a * 0.965, h: a * sy * 0.965, z: p.thick };
    this.mat = this.wallMat(p.height);
    var geo = this.brickGeo(), ar = new Float32Array(br.length * 2); br.forEach(function (b, k) { ar[k * 2] = b.q; ar[k * 2 + 1] = b.j; }); geo.setAttribute("aR", new THREE.InstancedBufferAttribute(ar, 2));
    var im = this.wall = new THREE.InstancedMesh(geo, this.mat, br.length); im.frustumCulled = false; im.renderOrder = 18; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.add(im);
    this.dome = null;                                              // 整圈時加上穹頂：上方也受保護（怪獸跳不進來、從上方打不到）
    if (full) { this.dmat = this.domeMat(); this.dome = new THREE.Mesh(NS.EarthWard.crystalGeo(THREE, 4), this.dmat); var dr = p.radius + p.thick * 0.36; this.dome.scale.set(dr, dr * 0.5, dr); this.dome.frustumCulled = false; this.dome.renderOrder = 19; g.add(this.dome); }
    this.zmat = this.zoneMat(p.healRadius, p.radius, p.thick);
    this.zone = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), this.zmat); this.zone.scale.setScalar(p.healRadius * 1.08); this.zone.renderOrder = 14; this.zone.visible = false; this.zone.userData.mfFx = true; this.scene.add(this.zone);
  };
  P.free = function () {
    if (this.group) { this.scene.remove(this.group); this.group.traverse(function (m) { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); }
    if (this.zone) { this.scene.remove(this.zone); this.zone.geometry.dispose(); this.zone.material.dispose(); }
    this.group = this.zone = this.key = null;
  };
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function back(k) { var c = 1.5; k = c01(k) - 1; return 1 + (c + 1) * k * k * k + c * k * k; }
  /** 晶體磚的位置：由下往上一塊塊從地面頂出來；結束時由上往下沉回去 */
  P.pose = function () {
    var self = this, D = this.D, p = this.p, t = this.t, T = p.duration, im = this.wall, bs = this.bs;
    this.bricks.forEach(function (b, k) {
      var o = c01((t - (T - 0.5) - (2 - Math.min(2, b.j)) * 0.07 - b.q * 0.05) / 0.24), kk = back((t - b.dl) / 0.22) * (t > b.dl ? 1 : 0) * (1 - o * o), out = (1 - Math.min(1, kk)) * 0.10;
      var r = p.radius + (b.q - 0.5) * 0.05 + out; D.position.set(Math.sin(b.a) * r, b.dy + b.y - (1 - kk) * (b.y + bs.h + 0.05), Math.cos(b.a) * r); D.rotation.set(0, b.a, 0); D.scale.set(bs.w, bs.h, bs.z); if (kk < 0.01) D.scale.setScalar(0.0001);
      D.updateMatrix(); im.setMatrixAt(k, D.matrix);
    });
    im.instanceMatrix.needsUpdate = true;
  };

  P.deploy = function (c, yaw, p) {
    this.clear();
    var THREE = this.THREE, vfx = this.vfx;
    this.p = p = Object.assign({ radius: 2, span: 150, height: 1.2, thick: 0.5, duration: 7, healRadius: 3 }, p || {});
    this.c = { x: c.x, y: c.y, z: c.z }; this.yaw = yaw; this.span = p.span * Math.PI / 180;
    this.active = true; this.t = 0; this.rise = 0; this.tickT = 0; this.hitT = 9; this.build(p);
    var g = this.group, fx = this.o.fx, self = this, i, a, V = THREE.Vector3; g.position.set(c.x, c.y, c.z); g.rotation.y = yaw; g.visible = true;
    this.zone.visible = true; this.zone.position.set(c.x, c.y + 0.025, c.z);
    var dy = NS.EarthCataclysm.drape(THREE, this.zone, c, p.healRadius * 1.08, fx.o.groundAt, true);
    this.bricks.forEach(function (b) { b.dy = dy(Math.sin(yaw + b.a) * p.radius, Math.cos(yaw + b.a) * p.radius); });   // 磚牆貼合起伏的地面
    this.mat.uniforms.uBase.value = c.y; this.mat.uniforms.uHitT.value = 9; this.zmat.uniforms.uHeal.value = 1; this.healT = 9;
    // 地面裂開：沿牆腳噴出碎岩與塵土
    var n = this.o.low ? 6 : 10;
    for (i = 0; i < n; i++) {
      a = yaw - this.span / 2 + this.span * (i + 0.5) / n; var q = { x: c.x + Math.sin(a) * p.radius, z: c.z + Math.cos(a) * p.radius }; q.y = c.y + dy(q.x - c.x, q.z - c.z);
      fx.chunks(q, 3, { r0: 0.1, r1: 0.4, speed: [0.5, 1.5], up: [1.4, 3.0], size: [0.04, 0.10] });
      if (vfx) vfx.burst({ pos: new V(q.x, q.y + 0.08, q.z), count: this.o.low ? 3 : 5, speed: [0.5, 1.4], life: [0.4, 0.8], size: [0.16, 0.30], color: [0xb49a78, 0x7a6248], up: 0.7, drag: 3 });
    }
    fx.shake(0.07, 0.4); this.pose();
  };

  P.clear = function () {
    if (this.group) { this.group.visible = false; this.zone.visible = false; } this.active = false;
  };

  /** 是否有實體（升起一半以上、還沒沉下去） */
  P.solid = function () { return this.active && this.rise > 0.5; };
  P.top = function () { return this.c.y + this.p.height * this.rise; };
  /** 平面上的點是否在岩壁範圍內（pad＝外擴，例如角色半徑） */
  P.inWall = function (x, z, pad) {
    if (!this.solid()) return false;
    var dx = x - this.c.x, dz = z - this.c.z, d = Math.hypot(dx, dz), half = this.p.thick / 2 + (pad || 0);
    if (Math.abs(d - this.p.radius) > half) return false;
    var a = Math.atan2(dx, dz) - this.yaw; a = Math.atan2(Math.sin(a), Math.cos(a));
    return Math.abs(a) <= this.span / 2 + (pad || 0) / this.p.radius;
  };
  P.solidAt = function (x, y, z) { return this.inWall(x, z, 0) && y < this.top() && y > this.c.y - 0.2; };
  P.groundAt = function (x, z, y, g) {
    if (!this.inWall(x, z, 0)) return g;
    var t = this.top();
    if (y != null && y < t - STEP) return g;                    // 在牆腳下：交給碰撞擋住
    return g == null ? t : Math.max(g, t);
  };
  /** 角色碰撞：從內側或外側推開；站在頂端（比頂端高或差一個台階內）時不推 */
  P.collide = function (P2, v, r) {
    if (!this.solid() || P2.y >= this.top() - STEP || !this.inWall(P2.x, P2.z, r)) return;
    var dx = P2.x - this.c.x, dz = P2.z - this.c.z, d = Math.hypot(dx, dz) || 1e-6, R = this.p.radius, half = this.p.thick / 2 + r;
    var a = Math.atan2(dx, dz) - this.yaw; a = Math.atan2(Math.sin(a), Math.cos(a));
    var radial = half - Math.abs(d - R), side = this.full() ? Infinity : (this.span / 2 - Math.abs(a)) * d + r;   // 整圈沒有兩端   // 往內外推的距離、往兩端推的距離
    var nx, nz;
    if (side < radial) {                                         // 在岩壁兩端：沿弧往外推
      var s = a > 0 ? 1 : -1, ta = this.yaw + a; nx = Math.cos(ta) * s; nz = -Math.sin(ta) * s;
      P2.x += nx * side; P2.z += nz * side;
    } else {
      var out = d > R ? 1 : -1; nx = dx / d * out; nz = dz / d * out;
      var nd = R + out * half; P2.x = this.c.x + dx / d * nd; P2.z = this.c.z + dz / d * nd;
    }
    var vn = v.x * nx + v.z * nz; if (vn < 0) { v.x -= vn * nx; v.z -= vn * nz; }
  };
  P.full = function () { return this.span >= Math.PI * 2 - 1e-3; };
  /** 怪獸：整圈時一律推到牆外（圈內不會有怪獸） */
  P.pushOut = function (m, r) {
    if (!this.solid()) return;                                // 還沒施放／已消失：沒有岩壁（this.c 可能還沒設定）
    if (this.full()) {
      if (!this.solid()) return;
      var dx = m.x - this.c.x, dz = m.z - this.c.z, d = Math.hypot(dx, dz), lim = this.p.radius + this.p.thick / 2 + (r || 0.35);
      if (d < lim && m.from) { dx = m.from.x - this.c.x; dz = m.from.z - this.c.z; d = Math.hypot(dx, dz); if (d < 1e-6) d = 0; m.x = this.c.x; m.z = this.c.z; }   // 落點：改到怪獸那一側的牆外
      if (Math.hypot(m.x - this.c.x, m.z - this.c.z) < lim) { if (d < 1e-6) { dx = 1; dz = 0; d = 1; } m.x = this.c.x + dx / d * lim; m.z = this.c.z + dz / d * lim; }
      return;
    }
    var y = m.y != null ? m.y : this.c.y, v = { x: 0, z: 0 }, p = { x: m.x, y: y, z: m.z };
    this.collide(p, v, r || 0.35); m.x = p.x; m.z = p.z;
  };
  /** 線段 a→b（平面）是否穿過岩壁；回傳擋下的點或 null */
  P.blocks = function (a, b) {
    if (!this.solid()) return null;
    for (var i = 1; i < 16; i++) {
      var k = i / 16, x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k;
      if (this.inWall(x, z, 0.05)) return { x: x, y: this.c.y + this.p.height * 0.55, z: z };
    }
    return null;
  };
  /** 怪獸 m 的攻擊是否被擋：整圈時，怪獸在圈外、玩家在圈內或站在牆上就一律擋下；弧形時看攻擊線有沒有穿過岩壁 */
  P.blockAttack = function (m, target) {
    if (!this.solid()) return null;
    if (this.full()) {
      var R = this.p.radius, dm = Math.hypot(m.x - this.c.x, m.z - this.c.z), dp = Math.hypot(target.x - this.c.x, target.z - this.c.z);
      if (dm > R && dp <= R + this.p.thick / 2 + 0.05) {
        var dx = m.x - this.c.x, dz = m.z - this.c.z;
        return { x: this.c.x + dx / dm * R, y: this.c.y + this.p.height * 0.55, z: this.c.z + dz / dm * R };
      }
      return null;
    }
    return this.blocks({ x: m.x, z: m.z }, target);
  };
  /** 岩壁受擊：褐色漣漪＋治癒光波 */
  P.hit = function (pos) {
    if (!this.active) return;
    var THREE = this.THREE;
    this.mat.uniforms.uHit.value.set(pos.x, pos.y, pos.z); this.hitT = 0;
    if (this.vfx) {
      this.vfx.burst({ pos: new THREE.Vector3(pos.x, pos.y, pos.z), count: this.o.low ? 6 : 12, speed: [0.5, 1.6], life: [0.3, 0.6], size: [0.09, 0.02], color: [0xffe2a0, 0xe0a63a], up: 0.6, drag: 2.5 });
      this.healT = 0;                                              // 治癒光波：由中心往外掃過庇護區
    }
  };
  P.inZone = function (pos) { return this.active && Math.hypot(pos.x - this.c.x, pos.z - this.c.z) <= this.p.healRadius && Math.abs(pos.y - this.c.y) < 2.5; };

  /** 補血回饋：生命光點＋嫩芽往上飄 */
  P.healFx = function (pos) {
    var THREE = this.THREE, vfx = this.vfx;
    if (vfx) {
      var n = this.o.low ? 8 : 16;
      for (var i = 0; i < n; i++) {
        var a = Math.random() * 6.28, r = 0.15 + Math.random() * 0.35, col = Math.random() < 0.5 ? this.cGold : this.cEm;
        vfx._spawn(pos.x + Math.cos(a) * r, pos.y + 0.1 + Math.random() * 0.6, pos.z + Math.sin(a) * r, 0, 0.8 + Math.random() * 0.7, 0, 0.9 + Math.random() * 0.5, 0.07, 0.01, col, col, 0.4, 0, 1);
      }
    }
    var k = this.o.low ? 2 : 4, g = this.sproutGeo || (this.sproutGeo = new THREE.ConeGeometry(0.035, 0.12, 4)), m = this.sproutMat || (this.sproutMat = new THREE.MeshBasicMaterial({ color: 0x8fe86a, transparent: true, toneMapped: false }));
    for (var j = 0; j < k; j++) {
      var s = new THREE.Mesh(g, m.clone()), aa = Math.random() * 6.28;
      s.position.set(pos.x + Math.cos(aa) * 0.3, pos.y + 0.05, pos.z + Math.sin(aa) * 0.3); s.scale.setScalar(0.01);
      this.scene.add(s); this.sprouts.push({ m: s, t: 0, vy: 0.5 + Math.random() * 0.4 });
    }
  };

  P.update = function (dt, members, onTick) {
    var p = this.p;
    for (var i = this.sprouts.length - 1; i >= 0; i--) {             // 嫩芽：長出來、往上飄、淡出
      var s = this.sprouts[i]; s.t += dt; s.m.position.y += s.vy * dt; s.m.rotation.y += dt * 3;
      s.m.scale.setScalar(Math.min(1, s.t / 0.25)); s.m.material.opacity = Math.max(0, 1 - s.t / 1.1);
      if (s.t > 1.1) { this.scene.remove(s.m); s.m.material.dispose(); this.sprouts.splice(i, 1); }
    }
    if (!this.active) return;
    this.t += dt; this.hitT += dt;
    var T = p.duration, rise = this.t < 0.45 ? 1 - Math.pow(1 - this.t / 0.45, 3) : this.t > T - 0.5 ? Math.max(0, (T - this.t) / 0.5) : 1;
    this.rise = rise;
    var u = this.mat.uniforms, z = this.zmat.uniforms, S = NS.EarthFX.smooth;
    u.uT.value = this.t; u.uHitT.value = this.hitT; u.uHot.value = Math.pow(1 - c01((this.t - 0.1) / 0.7), 1.5); u.uA.value = 1 - S(T - 0.12, T, this.t);
    if (this.t < 0.65 || this.t > T - 0.55) this.pose();
    if (this.dome) { this.dmat.uniforms.uF.value = this.t > T - 0.5 ? c01((T - 0.08 - this.t) / 0.34) : c01((this.t - 0.42) / 0.5); this.dome.position.y = p.height; }   // 牆升起後穹頂一片片合起來；沉下時先散開
    z.uO.value = 1 - Math.pow(1 - c01(this.t / 0.25), 3); z.uHot.value = u.uHot.value; z.uA.value = 1 - S(T - 0.5, T, this.t); this.healT += dt; z.uHeal.value = Math.min(1, this.healT / 0.7);
    this.tickT += dt;
    if (this.tickT >= 1) {                                            // 每秒一次：庇護區內的成員回復
      this.tickT -= 1; this.healT = 0;
      var self = this;
      (members || []).forEach(function (mb) { if (self.inZone(mb.pos)) { self.healFx(mb.pos); if (onTick) onTick(mb); } });
    }
    if (this.t >= T) this.clear();
  };

  NS.EarthBulwark = EarthBulwark;
})(window);
