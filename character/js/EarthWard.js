/*!
 * EarthWard — 地元素特殊技能 3「不動明王陣」：原地部署的防禦法陣（持續 5 秒）
 *
 *   陣內（半徑由技能設定，目前 2 m）所有隊友：「霸體」（免疫擊退、吹飛與打斷：status.armor＝true）＋護盾持續回復（status.shield）
 *   特效：踏地震開六邊形石板（縫隙透碧綠光）、裂紋往外竄；六根岩柱破土而出，撐起六邊形晶體護牆；石板上是反向轉動的符文六芒陣，持續由中心往外脈動
 *
 * 用法：
 *   var ward = new MFChar.EarthWard({ THREE, scene, vfx, low, groundAt });   // groundAt：法陣貼合起伏的地面
 *   ward.deploy(pos, { radius: 10, duration: 5 })
 *   ward.update(dt, members)   members＝[{ id, pos: {x,y,z}, status }]：在陣內的成員 status.armor＝true、status.shield 回復
 *   ward.active  ward.inside(pos)
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {};
  var EM = 0x2fe39a;

  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function smooth(a, b, x) { x = c01((x - a) / (b - a)); return x * x * (3 - 2 * x); }
  function back(k) { var c = 1.9; k = c01(k) - 1; return 1 + (c + 1) * k * k * k + c * k * k; }     // 衝出來略微過頭再回穩
  var EXT = 1.42;                                                  // 地面網格比法陣大一些：放往外竄的裂紋
  var HEX = "float hexR(vec2 p){ p = abs(p); return max(p.x * 0.8660254 + p.y * 0.5, p.y); }" +       // 六邊形距離：頂點在 0°、60°…
    "vec4 hexGrid(vec2 p){ vec2 s = vec2(1.7320508, 1.0); vec4 c = floor(vec4(p, p - vec2(0.8660254, 0.5)) / s.xyxy) + 0.5; vec4 h = vec4(p - c.xy * s, p - (c.zw + 0.5) * s); return dot(h.xy, h.xy) < dot(h.zw, h.zw) ? vec4(h.xy, c.xy) : vec4(h.zw, c.zw + 7.3); }";
  /* 地面：壓暗的土＋震開的六邊形石板（縫隙透光）＋符文六芒陣＋往外竄的裂紋＋震波 */
  var G_FS = HEX + "uniform float uT, uOpen, uA, uHot, uShock, uShockA, uSeed, uPulse; varying vec2 vP; mat2 R2(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }" +
    "float ln(float d, float w, float aa){ return 1.0 - smoothstep(w - aa, w + aa, abs(d)); }" +
    "void main(){ vec2 p = vP * " + EXT.toFixed(2) + "; float r = length(p), th = atan(p.y, p.x), aa = fwidth(r) * 0.9 + 0.0008; float hr = hexR(p) / 0.8660254; float n = fbm(p * 5.0 + uSeed), n2 = fbm(p * 13.0 + uSeed);" +
    " float open = smoothstep(uOpen * 1.5, uOpen * 1.5 - 0.16, r + (n - 0.5) * 0.2);" +
    " float inside = (1.0 - smoothstep(0.985, 1.0, hr)) * open; vec3 jd = vec3(0.05, 0.62, 0.36), br = vec3(0.70, 1.0, 0.86); vec3 c = vec3(0.0); float a = 0.0;" +
    // 石板
    " vec4 h = hexGrid(R2(0.5236) * p * 5.4); float id = h21(h.zw + uSeed); float e = 0.5 - max(abs(h.x) * 0.8660254 + abs(h.y) * 0.5, abs(h.y)); float seam = 1.0 - smoothstep(0.02, 0.05 + 0.02 * n2, e); float bev = smoothstep(0.04, 0.13, e);" +
    " vec3 stone = mix(vec3(0.145, 0.115, 0.08), vec3(0.30, 0.24, 0.165), id * 0.55 + n * 0.5) * (0.70 + 0.55 * n2) * (0.62 + 0.38 * bev) * (1.0 + 0.35 * dot(normalize(h.xy + 0.001), vec2(-0.6, -0.8)) * (1.0 - bev));" +
    " float wave = exp(-abs(r - uPulse * 1.15) * 9.0) * (1.0 - uPulse); float lit = smoothstep(0.72, 1.0, id + wave * 0.55) * (0.30 + 0.35 * sin(uT * 2.2 + id * 40.0)) + wave * 0.35; stone = mix(stone, jd * 1.05, clamp(lit, 0.0, 0.75) * bev);" +
    " float glow = seam * (0.35 + 0.65 * uHot + wave * 1.2) * (1.0 - r * 0.25); stone = mix(stone * (1.0 - seam * 0.65), mix(jd, br, clamp(glow - 0.25, 0.0, 1.0)), clamp(glow, 0.0, 1.0)); c = stone; a = inside * 0.97;" +
    // 符文陣：外框雙線、刻文、兩個反向轉動的六邊形、中央蓮座
    " float L = 0.0; L = max(L, ln(hr - 0.965, 0.013, aa)); L = max(L, ln(hr - 0.80, 0.007, aa));" +
    " float sx = th / 1.0471976; float side = fract(sx) - 0.5; float cell = side * 9.0; float ci = floor(cell + 0.5); vec2 g = vec2(cell - ci, (hr - 0.8825) * 14.0); float gh = h21(vec2(ci, floor(sx)) + 3.0); float gl = 0.0; if (abs(ci) < 3.6) { gl = max(ln(g.x - (gh - 0.5) * 0.4, 0.075, 0.06) * step(abs(g.y), 0.62), ln(g.y - (gh > 0.5 ? 0.34 : -0.30), 0.10, 0.08) * step(abs(g.x), 0.30)); gl = max(gl, gh > 0.33 ? ln(g.y + g.x * (gh > 0.66 ? 1.6 : -1.6), 0.13, 0.09) * step(abs(g.x), 0.26) : ln(length(g) - 0.26, 0.07, 0.06)); } L = max(L, gl * 0.95);" +
    " vec2 q1 = R2(uT * 0.22) * p, q2 = R2(-uT * 0.30 + 0.5236) * p; float h1 = hexR(q1) / 0.8660254, h2 = hexR(q2) / 0.8660254; L = max(L, ln(h1 - 0.70, 0.011, aa)); L = max(L, ln(h2 - 0.70, 0.011, aa)); L = max(L, ln(h1 - 0.40, 0.009, aa)); L = max(L, ln(h2 - 0.355, 0.005, aa) * 0.8);" +
    " float pt = 0.215 + 0.065 * abs(cos(3.0 * (th + uT * 0.22))); L = max(L, ln(r - pt, 0.009, aa)); L = max(L, ln(r - 0.50, 0.004, aa) * 0.7);" +
    " float br2 = 0.80 + 0.20 * sin(uT * 3.0) + wave * 0.6 + uHot * 0.4; vec3 lc = mix(vec3(0.12, 0.86, 0.52), br, clamp(br2 * 0.62, 0.0, 1.0)); c = mix(c, lc, L * 0.96); a = max(a, L * inside);" +
    " float bl = exp(-abs(hr - 0.965) * 16.0) * 0.30 + exp(-abs(h1 - 0.70) * 22.0) * 0.12 + exp(-abs(h2 - 0.70) * 22.0) * 0.12; c += jd * bl * inside;" +
    // 邊緣翻起的碎土與往外竄的裂紋
    " float out1 = smoothstep(0.985, 1.0, hr); float rim = out1 * (1.0 - smoothstep(1.0, 1.14 + 0.14 * n, hr)) * open; float k = th * 2.8648 + (n - 0.5) * 1.6 * (r - 0.9) * 4.0; float cid = floor(k + 0.5); float cl = 1.08 + 0.32 * h21(vec2(cid, uSeed)); float cw = (0.085 * (1.0 - smoothstep(0.95, cl, r))); float ck = (1.0 - smoothstep(cw * 0.55, cw, abs(k - cid))) * out1 * step(r, cl) * open;" +
    " vec3 dirt = vec3(0.17, 0.125, 0.08) * (0.6 + 0.9 * n2); float ra = rim * (0.75 - 0.3 * n); vec3 oc = mix(dirt, mix(vec3(0.03, 0.05, 0.03), mix(jd, br, uHot), 0.25 + 0.75 * uHot), ck); float oa = max(ra, ck * 0.95); c = mix(c, oc, step(a, 0.01) * step(0.001, oa) + out1 * step(0.01, a)); a = max(a * (1.0 - out1), oa);" +
    " a *= uA; c *= a; float sd = r - uShock; float sh = exp(-abs(sd) * (sd > 0.0 ? 60.0 : 10.0)) * uShockA * (1.0 - smoothstep(1.25, " + EXT.toFixed(2) + ", r)); c += vec3(0.55, 1.0, 0.78) * sh * 0.9; a = max(a, sh * 0.55); if (a < 0.004) discard; gl_FragColor = vec4(c, a); }";
  /* 六邊形晶體護牆：vU＝（沿牆 0～6, 高 0～1） */
  var W_VS = "uniform float uH; varying vec2 vU; varying float vF; void main(){ vU = uv; vec3 q = vec3(position.x, 0.0, position.z); vec3 w = vec3(position.x * RR, position.y * uH + gh(position.xz * RR), position.z * RR); vec4 m = modelViewMatrix * vec4(w, 1.0); vF = abs(dot(normalize(normalMatrix * normal), normalize(m.xyz))); gl_Position = projectionMatrix * m; }";
  var W_FS = HEX + "uniform float uT, uA, uRise, uHot, uLen; varying vec2 vU; varying float vF; void main(){ float y = vU.y; float top = uRise * (0.80 + 0.20 * vn(vec2(vU.x * 3.0, uT * 0.7))); if (y > top) discard; vec2 p = vec2(vU.x * uLen, y * 1.05) * 4.6; vec4 h = hexGrid(p); float id = h21(h.zw); float e = 0.5 - max(abs(h.x) * 0.8660254 + abs(h.y) * 0.5, abs(h.y)); float ed = 1.0 - smoothstep(0.015, 0.055, e); float cell = smoothstep(0.0, 0.5, e);" +
    " float up = pow(1.0 - y / max(top, 0.01), 0.85); float tw = 0.5 + 0.5 * sin(uT * 2.4 + id * 38.0); float scan = exp(-abs(fract(uT * 0.45) * 1.25 - y) * 14.0); float corner = exp(-min(fract(vU.x), 1.0 - fract(vU.x)) * 14.0);" +
    " float a = (0.10 + 0.13 * tw * step(0.5, id) + ed * (0.42 + 0.4 * scan) + (1.0 - cell) * 0.10 + corner * 0.30) * up + exp(-y * 13.0) * 0.55; a += uHot * 0.35 * up; vec3 c = mix(vec3(0.04, 0.55, 0.33), vec3(0.62, 1.0, 0.82), clamp(ed * 0.75 + scan * 0.35 * ed + exp(-y * 16.0) * 0.6 + uHot * 0.5, 0.0, 1.0));" +
    " float d = fbm(vec2(vU.x * uLen * 2.2, y * 2.4 - uT * 0.55)); float dust = smoothstep(0.42, 0.75, d) * exp(-y * 3.4) * 0.62; c = mix(c, vec3(0.43, 0.33, 0.22) * (0.75 + 0.6 * d), dust / (dust + a + 0.001)); a = clamp(max(a, dust) * uA * (0.72 + 0.28 * vF), 0.0, 0.92); gl_FragColor = vec4(c * a, a * 0.85); }";

  function EarthWard(o) {
    var THREE = this.THREE = o.THREE, E = NS.EarthCataclysm, self = this, i;
    this.o = o; this.scene = o.scene; this.vfx = o.vfx; this.active = false; this.t = 0; this.dur = 5; this.R = 10; this.fade = 0;
    var lin = function (c) { return new THREE.Color(c).convertSRGBToLinear(); };
    this.cEm = lin(EM); this.cEmL = lin(0x9fffd0);
    var g = this.group = new THREE.Group(); g.visible = false; g.name = "EarthWard"; g.userData.mfFx = true; this.scene.add(g);
    this.tm = { value: 0 }; this.gh = E.ghNew(); this.dy = E.flat0;
    // 地面
    this.gu = { uT: this.tm, uOpen: { value: 0 }, uA: { value: 0 }, uHot: { value: 0 }, uShock: { value: 0 }, uShockA: { value: 0 }, uSeed: { value: 1 }, uPulse: { value: 1 } };
    var gm = E.glowMaterial(THREE, "varying vec2 vP; void main(){ vP = vec2(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", E.NOISE + G_FS, this.gu);
    gm.polygonOffset = true; gm.polygonOffsetFactor = -3; gm.polygonOffsetUnits = -3;
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), gm); this.ground.renderOrder = 14; this.ground.position.y = 0.03; g.add(this.ground);
    // 護牆：六面，每面再切 5 段（貼合地形）
    var pos = [], uv = [], nor = [], idx = [], SEG = 5;
    for (i = 0; i < 6; i++) {
      var a0 = i * Math.PI / 3, a1 = a0 + Math.PI / 3, am = a0 + Math.PI / 6;
      for (var k = 0; k <= SEG; k++) { var u = k / SEG, x = Math.cos(a0) * (1 - u) + Math.cos(a1) * u, z = Math.sin(a0) * (1 - u) + Math.sin(a1) * u, b = pos.length / 3; pos.push(x, 0, z, x, 1, z); uv.push(i + u * 0.9999, 0, i + u * 0.9999, 1); nor.push(Math.cos(am), 0, Math.sin(am), Math.cos(am), 0, Math.sin(am)); if (k < SEG) idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    }
    var wg = new THREE.BufferGeometry(); wg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); wg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); wg.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); wg.setIndex(idx);
    this.wu = { uT: this.tm, uH: { value: 1 }, uA: { value: 0 }, uRise: { value: 0 }, uHot: { value: 0 }, uLen: { value: 2 }, uRR: { value: 1 }, uGH: this.gh.uGH, uGR: this.gh.uGR };
    this.wall = new THREE.Mesh(wg, E.glowMaterial(THREE, E.GH + "uniform float uRR;" + W_VS.replace(/\bRR\b/g, "uRR"), E.NOISE + W_FS, this.wu)); this.wall.renderOrder = 17; this.wall.frustumCulled = false; g.add(this.wall);
    // 六個頂點的岩柱：一根主柱＋兩塊碎岩
    this.heat = { value: 1 }; this.rocks = [];
    for (i = 0; i < 6; i++) { var A = i * Math.PI / 3; this.rocks.push({ a: A, d: 1.0, h: 0.86 + (i * 0.37 % 1) * 0.14, w: 1.25, lean: 0.12, dl: 0.03 + i * 0.022 }, { a: A + 0.13, d: 1.05, h: 0.40, w: 1.15, lean: 0.34, dl: 0.09 + i * 0.022 }, { a: A - 0.12, d: 1.07, h: 0.30, w: 1.3, lean: 0.42, dl: 0.11 + i * 0.022 }); }
    var rm = E.rockMaterial(THREE, this.heat, false, true);
    this.im = [0, 1].map(function (v) { var m = new THREE.InstancedMesh(E.spireGeo(THREE, v + 9), rm, 9); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.castShadow = !o.low; m.frustumCulled = false; g.add(m); return m; });
    this.D = new THREE.Object3D();
    this.shakeT = 0;
  }
  var P = EarthWard.prototype;

  P.deploy = function (pos, opt) {
    opt = opt || {};
    var E = NS.EarthCataclysm, R = this.R = opt.radius || 10; this.dur = opt.duration || 5; this.t = 0; this.active = true;
    this.center = { x: pos.x, y: pos.y, z: pos.z };
    var g = this.group; g.visible = true; g.position.set(pos.x, pos.y, pos.z);
    this.ground.scale.setScalar(R * EXT); this.dy = E.drape(this.THREE, this.ground, pos, R * EXT, this.o.groundAt, true); E.ghFill(this.gh, this.dy, R * 1.15);
    this.gu.uSeed.value = 1 + Math.random() * 30; this.wu.uRR.value = R; this.wu.uLen.value = R; this.wu.uH.value = Math.min(2.4, Math.max(1.05, R * 0.55));
    this.burst = 0; this.shakeT = 0.35;
    var vfx = this.vfx, V = this.THREE.Vector3;
    if (vfx) vfx.burst({ pos: new V(pos.x, pos.y + 0.08, pos.z), count: this.o.low ? 10 : 18, speed: [1.4, 3.2], life: [0.35, 0.6], size: [0.10, 0.03], color: [0xb49a78, 0x5a4632], up: 1.4, gravity: 8, drag: 1.2 });
    this.pose(0);
  };
  /** 依時間更新外觀：踏裂（0～0.2 秒）→ 岩柱破土 → 護牆升起 → 常駐脈動 → 收回 */
  P.pose = function (dt) {
    var t = this.t, T = this.dur, R = this.R, gu = this.gu, wu = this.wu, D = this.D, self = this, cnt = [0, 0], out = smooth(T - 0.6, T, t), hot = Math.pow(1 - c01(t / 0.75), 1.6);
    this.tm.value += dt;
    gu.uOpen.value = 1 - Math.pow(1 - c01(t / 0.24), 3); gu.uHot.value = hot; gu.uA.value = 1 - smooth(T - 0.4, T, t);
    gu.uShock.value = 0.08 + 1.3 * (1 - Math.pow(1 - c01(t / 0.42), 2)); gu.uShockA.value = 1 - c01(t / 0.42); gu.uPulse.value = t < 0.8 ? 1 : ((t - 0.8) % 1.2) / 1.2;   // 每 1.2 秒一道由中心往外的脈動
    wu.uRise.value = smooth(0.16, 0.55, t) * (1 - out); wu.uA.value = 1 - smooth(T - 0.35, T, t); wu.uHot.value = Math.pow(1 - c01((t - 0.25) / 0.6), 2) * step01(t, 0.25);
    this.heat.value = (0.55 + 0.25 * Math.sin(this.tm.value * 2.6) + hot * 1.1) * (1 - out * 0.6);
    this.rocks.forEach(function (r, i) {
      var v = i % 2, h = back((t - r.dl) / 0.2) * (t > r.dl ? 1 : 0) * (1 - smooth(T - 0.55 + r.dl * 0.6, T, t)), x = Math.cos(r.a) * R * r.d, z = Math.sin(r.a) * R * r.d;
      D.position.set(x, self.dy(x, z) - (1 - h) * r.h * 1.12, z); D.rotation.set(r.lean * Math.sin(r.a), r.a * 2.3, -r.lean * Math.cos(r.a)); D.scale.set(r.h * r.w, r.h, r.h * r.w); if (h <= 0.01) D.scale.setScalar(0.0001);
      D.updateMatrix(); self.im[v].setMatrixAt(cnt[v]++, D.matrix);
    });
    this.im.forEach(function (m) { m.instanceMatrix.needsUpdate = true; });
  };
  function step01(t, a) { return t >= a ? 1 : 0; }
  P.inside = function (p) { return this.active && Math.hypot(p.x - this.center.x, p.z - this.center.z) <= this.R && Math.abs((p.y || 0) - this.center.y) < 3; };
  /** 鏡頭震動（猛踏地面） */
  P.applyShake = function (camera) {
    if (!(this.shakeT > 0) || !camera) return;
    var k = this.shakeT / 0.35 * 0.075; camera.position.x += (Math.random() - 0.5) * k; camera.position.y += (Math.random() - 0.5) * k;
  };
  P.update = function (dt, members) {
    if (this.shakeT > 0) this.shakeT -= dt;
    if (!this.active) return;
    this.t += dt; this.pose(dt);
    var t = this.t, D = this.dur, vfx = this.vfx, c = this.center, V = this.THREE.Vector3;
    if (vfx && this.burst < 6 && t > 0.05 + this.burst * 0.022) {      // 岩柱破土：各噴一小把碎土
      var ab = this.burst * Math.PI / 3, bx = Math.cos(ab) * this.R, bz = Math.sin(ab) * this.R; this.burst++;
      vfx.burst({ pos: new V(c.x + bx, c.y + this.dy(bx, bz) + 0.12, c.z + bz), count: this.o.low ? 3 : 6, speed: [0.8, 2.0], life: [0.3, 0.55], size: [0.10, 0.03], color: [0xb49a78, 0x5a4632], up: 1.8, gravity: 8, drag: 1 });
    }
    if (vfx && t > 0.5 && t < D - 0.6 && Math.random() < dt * (this.o.low ? 6 : 14)) {   // 石縫裡飄出的碧綠光點
      var a2 = Math.random() * 6.28, rr = Math.sqrt(Math.random()) * this.R * 0.9, mx = Math.cos(a2) * rr, mz = Math.sin(a2) * rr;
      vfx._spawn(c.x + mx, c.y + this.dy(mx, mz) + 0.05, c.z + mz, 0, 0.45 + Math.random() * 0.4, 0, 0.9, 0.055, 0.01, this.cEmL, this.cEm, 0.6, -0.1, 1);
    }
    var self = this;
    (members || []).forEach(function (mb) {                       // 陣內：霸體＋護盾回復
      var st = mb.status || (mb.status = {});
      if (self.inside(mb.pos)) { st.armor = true; st.shieldMax = st.shieldMax || 100; st.shield = Math.min(st.shieldMax, (st.shield || 0) + (self.o.regen || 12) * dt); }
      else st.armor = false;
    });
    if (t >= D) {
      this.active = false; this.group.visible = false;
      (members || []).forEach(function (mb) { if (mb.status) mb.status.armor = false; });
    }
  };
  P.dispose = function () { this.scene.remove(this.group); };

  /**
   * ShieldBubble — 有護盾時圍在角色身上的「六邊形晶體護盾」：半透明碧綠光罩（六角格紋＋邊緣光）＋三片環繞的六角晶片
   *   bubble.update(dt, pos, status)：status.shield > 0 就顯示，越滿越亮；霸體時邊緣多一層亮光
   */
  /** 六邊形晶體多面體（二十面體細分的對偶：六邊形＋12 個五邊形）；aE＝到邊緣 0～1、aId＝每片的編號、aC＝這片的中心方向 */
  function crystalGeo(THREE, detail) {
    var src = new THREE.IcosahedronGeometry(1, detail || 2).attributes.position, map = {}, vs = [], i, k, V = THREE.Vector3;
    function vid(v) { var q = Math.round(v.x * 1e3) + "," + Math.round(v.y * 1e3) + "," + Math.round(v.z * 1e3); if (map[q] == null) { map[q] = vs.length; vs.push({ p: v.clone().normalize(), f: [] }); } return map[q]; }
    for (i = 0; i < src.count; i += 3) { var t = [0, 1, 2].map(function (n) { return new V().fromBufferAttribute(src, i + n); }), c = t[0].clone().add(t[1]).add(t[2]).normalize(); t.forEach(function (v) { vs[vid(v)].f.push(c); }); }
    var pos = [], nor = [], e = [], id = [], cc = [];
    vs.forEach(function (v, n) {
      var X = new V().crossVectors(v.p, Math.abs(v.p.y) < 0.9 ? new V(0, 1, 0) : new V(1, 0, 0)).normalize(), Y = new V().crossVectors(v.p, X), f = v.f.slice().sort(function (a, b) { return Math.atan2(a.dot(Y), a.dot(X)) - Math.atan2(b.dot(Y), b.dot(X)); }), m = new V(); f.forEach(function (q) { m.add(q); }); m.multiplyScalar(1 / f.length);
      for (k = 0; k < f.length; k++) [m, f[k], f[(k + 1) % f.length]].forEach(function (q, w3) { pos.push(q.x, q.y, q.z); nor.push(v.p.x, v.p.y, v.p.z); e.push(w3 ? 1 : 0); id.push((n * 0.618) % 1); cc.push(v.p.x, v.p.y, v.p.z); });
    });
    var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("aE", new THREE.Float32BufferAttribute(e, 1)); g.setAttribute("aId", new THREE.Float32BufferAttribute(id, 1)); g.setAttribute("aC", new THREE.Float32BufferAttribute(cc, 3)); return g;
  }
  /** 晶體光殼材質（uForm：由下往上一片片拼起來）；巨岩搬運的重力光殼也用這個 */
  function crystalMat(THREE, u) {
    var E = NS.EarthCataclysm;
    var m = E.glowMaterial(THREE, "attribute float aE, aId; attribute vec3 aC; uniform float uForm; varying float vE, vId, vF, vY; void main(){ vE = aE; vId = aId; vY = aC.y; float k = clamp(uForm * 1.7 - (aC.y * 0.5 + 0.5) * 0.7, 0.0, 1.0); vec3 q = aC + (position - aC) * mix(0.2, 0.985, k); q *= 1.0 + (1.0 - k) * 0.35; vec4 m = modelViewMatrix * vec4(q, 1.0); vF = 1.0 - abs(dot(normalize(normalMatrix * normal), normalize(m.xyz))); vId = k > 0.01 ? aId : -1.0; gl_Position = projectionMatrix * m; }",
      "uniform float uT, uA, uArmor, uHit; varying float vE, vId, vF, vY; void main(){ if (vId < 0.0) discard; float w = fwidth(vE) * 1.2; float ed = smoothstep(0.90 - w, 0.93, vE); float bev = smoothstep(0.45, 1.0, vE); float f = vF * vF; float tw = pow(max(0.0, sin(uT * 1.6 + vId * 44.0)), 8.0); float sw = exp(-abs(fract(uT * 0.28) * 2.8 - 1.4 - vY) * 7.0);" +
      " float a = 0.035 + bev * 0.09 + ed * (0.20 + 0.42 * f) + f * f * 0.42 + tw * 0.13 + sw * (0.06 + ed * 0.30) + uHit * (0.10 + ed * 0.25); vec3 c = mix(vec3(0.04, 0.58, 0.35), vec3(0.72, 1.0, 0.87), clamp(ed * 0.6 + sw * 0.35 + tw * 0.35 + uHit * 0.4, 0.0, 1.0)); c = mix(c, vec3(0.93, 0.74, 0.36), uArmor * clamp(f * 1.1, 0.0, 0.8)); a = clamp((a + uArmor * f * 0.18) * uA, 0.0, 0.88); gl_FragColor = vec4(c * a, a * 0.80); }", u);
    m.side = THREE.FrontSide; return m;                              // 只畫正面：不會和背面的線疊在一起
  }
  function ShieldBubble(o) {
    var THREE = this.THREE = o.THREE, E = NS.EarthCataclysm; this.o = o; this.t = 0; this.a = 0; this.last = 0;
    var g = this.group = new THREE.Group(); g.visible = false; g.userData.mfFx = true; o.scene.add(g);
    var u = this.u = { uT: { value: 0 }, uA: { value: 0 }, uArmor: { value: 0 }, uHit: { value: 0 }, uForm: { value: 0 } };
    this.mat = crystalMat(THREE, u);
    this.ball = new THREE.Mesh(crystalGeo(THREE), this.mat); this.ball.renderOrder = 18; g.add(this.ball);
    // 三片環繞的六角晶片（護盾狀態的圖示）
    var shard = new THREE.CylinderGeometry(0.095, 0.095, 0.03, 6).rotateX(Math.PI / 2);
    this.sm = E.glowMaterial(THREE, "varying vec2 vQ; varying float vF; void main(){ vQ = position.xy / 0.095; vec4 m = modelViewMatrix * vec4(position, 1.0); vF = abs(dot(normalize(normalMatrix * normal), normalize(m.xyz))); gl_Position = projectionMatrix * m; }",
      "uniform float uA; varying vec2 vQ; varying float vF; void main(){ vec2 p = abs(vQ); float h = max(p.x * 0.8660254 + p.y * 0.5, p.y) / 0.8660254; float ed = smoothstep(0.74, 0.82, h), core = 1.0 - smoothstep(0.30, 0.40, h); vec3 c = mix(vec3(0.05, 0.60, 0.37), vec3(0.80, 1.0, 0.90), clamp(ed + core * 0.8, 0.0, 1.0)); float a = (0.62 + 0.35 * ed) * uA; gl_FragColor = vec4(c * a, a); }", { uA: u.uA });
    this.shards = [0, 1, 2].map(function () { var m = new THREE.Mesh(shard, this.sm); m.renderOrder = 19; g.add(m); return m; }, this);
  }
  ShieldBubble.prototype.update = function (dt, pos, st) {
    this.t += dt;
    var sh = (st && st.shield) || 0, max = (st && st.shieldMax) || 100, want = sh > 0.5 ? 0.45 + 0.55 * Math.min(1, sh / max) : 0;
    this.a += (want - this.a) * (1 - Math.exp(-6 * dt));
    if (sh < this.last - 3) this.hit = 1; else if (sh > this.last + 0.5) this.hit = Math.min(0.6, (this.hit || 0) + 0.15);   // 被打到：整顆亮一下；增加時微閃
    this.last = sh; this.hit = Math.max(0, (this.hit || 0) - dt * 2.2);
    var g = this.group;
    g.visible = this.a > 0.01; if (!g.visible) { this.form = 0; return; }
    this.form = c01((this.form || 0) + (want ? dt / 0.55 : -dt / 0.35));      // 晶片由下往上一片片拼起來；消失時散開
    g.position.set(pos.x, pos.y + 0.60, pos.z); this.ball.scale.set(0.62, 0.72, 0.62); this.ball.rotation.y = this.t * 0.25;
    var u = this.u; u.uT.value = this.t; u.uA.value = this.a; u.uArmor.value += ((st && st.armor ? 1 : 0) - u.uArmor.value) * (1 - Math.exp(-8 * dt)); u.uHit.value = this.hit; u.uForm.value = this.form;
    for (var i = 0; i < 3; i++) {
      var m = this.shards[i], ang = this.t * 1.1 + i * Math.PI * 2 / 3, q = 0.78 * (1.6 - 0.6 * this.form);
      m.position.set(Math.cos(ang) * q, 0.05 + Math.sin(this.t * 1.8 + i * 2) * 0.10, Math.sin(ang) * q); m.rotation.set(0, Math.PI / 2 - ang, 0);
    }
  };
  ShieldBubble.prototype.dispose = function () { this.o.scene.remove(this.group); };

  NS.ShieldBubble = ShieldBubble;
  EarthWard.crystalGeo = crystalGeo; EarthWard.crystalMat = crystalMat;
  NS.EarthWard = EarthWard;
})(window);
