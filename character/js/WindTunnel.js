/*!
 * WindTunnel — 風元素特殊技能 3「風脈傳送」的特效與通道資料；瞄準、乘風位移在 CharacterSkillSystem 的 type: "tunnel"
 *   風箭沿弧線射向遠處平台，箭後面展開一條半透明的螺旋風洞；洞裡樹葉與氣流線往兩個方向高速穿梭，兩端張開成喇叭口
 * 用法：
 *   var t = new MFChar.WindTunnel({ THREE, scene, vfx, low, groundAt });
 *   t.preview(起點, 終點, 拱高) / t.preview(null)   瞄準時的淡淡弧線
 *   t.shoot({ owner, name, a, b, h, left }, onReady)   架設（同一位玩家只留最新一條；隊友的通道連線後也用這個）
 *   t.clear()   t.update(dt)   t.dispose()
 *   WindTunnel.live：目前可以搭乘的通道；WindTunnel.at(q, s, out)＝通道中心線上的位置
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, E = NS.EarthCataclysm, PI = Math.PI, LIFT = 0.8, OUT = 0.8; if (!E) return;
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function es(x) { x = c01(x); return x * x * (3 - 2 * x); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  /** 中心線：二次曲線，h＝中間控制點比較高的一端再高多少 */
  function at(q, s, o) { var a = q.a, b = q.b, y1 = Math.max(a.y, b.y) + LIFT + q.h, i = 1 - s, u = i * i, v = 2 * i * s, z = s * s; o.x = a.x * u + (a.x + b.x) * 0.5 * v + b.x * z; o.y = (a.y + LIFT) * u + y1 * v + (b.y + LIFT) * z; o.z = a.z * u + (a.z + b.z) * 0.5 * v + b.z * z; return o; }
  function len(q) { var p = {}, o = {}, L = 0, i; at(q, 0, o); for (i = 1; i <= 24; i++) { at(q, i / 24, p); L += Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z); o.x = p.x; o.y = p.y; o.z = p.z; } return L; }
  var COL = "const vec3 TEAL = vec3(0.06, 0.58, 0.80); const vec3 MIST = vec3(0.90, 1.0, 0.97); const vec3 DEEP = vec3(0.01, 0.24, 0.42);";
  // 繞一圈接得起來的雜訊（p.x 每 n 格重複）
  var WN = "float wn(vec2 p, float n){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float x0 = mod(i.x, n), x1 = mod(i.x + 1.0, n); return mix(mix(h21(vec2(x0, i.y)), h21(vec2(x1, i.y)), f.x), mix(h21(vec2(x0, i.y + 1.0)), h21(vec2(x1, i.y + 1.0)), f.x), f.y); }";
  var VS = "uniform vec3 uA, uM, uB; uniform float uL, uK, uR, uT, uFl; varying vec2 vQ; varying float vF; varying float vD; varying float vC; void main(){ float s = uv.y * uK, i = 1.0 - s; vec3 p = uA * i * i + uM * 2.0 * i * s + uB * s * s, t = normalize((uM - uA) * i + (uB - uM) * s + vec3(0.0001)); vec3 h = normalize(cross(t, vec3(0.0, 1.0, 0.0)) + vec3(0.0001, 0.0, 0.0)), u = cross(h, t); float d0 = s * uL, d1 = (1.0 - s) * uL, a = uv.x * 6.2831853;" +
    " float r = uR * (1.0 + uFl * (exp(-d0 * 1.5) + exp(-d1 * 1.5))) * (1.0 + 0.05 * sin(a * 3.0 + d0 * 1.3 - uT * 5.0)); vec3 n = h * cos(a) + u * sin(a), q = p + n * r; vQ = vec2(uv.x, d0); vD = min(d0, d1); vC = length(cameraPosition - q); vF = abs(dot(n, normalize(cameraPosition - q))); gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0); }";
  /* 風洞壁：只畫細碎的螺旋風絲（兩層反方向），不鋪底色；輪廓、兩端都淡出，不會像塑膠套 */
  var FS = E.NOISE + WN + COL + "uniform float uT, uO, uIn, uK; varying vec2 vQ; varying float vF; varying float vD; varying float vC; void main(){ float a = vQ.x, d = vQ.y; float s1 = wn(vec2(a * 13.0 + d * 1.35, d * 0.20 - uT * 3.2), 13.0), s2 = wn(vec2(a * 10.0 - d * 1.05, d * 0.24 + uT * 2.8), 10.0), f = wn(vec2(a * 42.0 + d * 4.36, d * 0.42 - uT * 6.0), 42.0), g = wn(vec2(a * 34.0 - d * 3.57, d * 0.45 + uT * 5.4), 34.0), br = wn(vec2(a * 3.0 + d * 0.3, d * 0.55 - uT * 1.4), 3.0);" +
    " float l1 = smoothstep(0.50, 0.88, s1) * (0.30 + 0.95 * f), l2 = smoothstep(0.52, 0.90, s2) * (0.30 + 0.95 * g), l3 = smoothstep(0.66, 0.95, f) * 0.45; float sil = smoothstep(0.02, 0.42, vF), end = smoothstep(0.05, 1.1, vD); float v = (l1 * 0.95 + l2 * 0.70 + l3) * (0.45 + 0.85 * br); float al = clamp(v + 0.045 + 0.05 * br, 0.0, 0.88) * sil * mix(0.25, 1.0, end) * mix(1.0, 0.7, uIn) * uO * (0.20 + 0.80 * smoothstep(0.6, 4.5, vC)); if (al < 0.006) discard;" +
    " vec3 c = mix(mix(DEEP, TEAL, 0.50 + 0.6 * s2), MIST, clamp(v * 0.95, 0.0, 1.0)); gl_FragColor = vec4(c * al, al * 0.86); }";
  /* 漩渦門：立在兩端洞口，外圈是翻捲的風絲、往中心捲進去，正中間透著深藍 */
  var DV = "varying vec2 vP; varying float vC; void main(){ vP = position.xy; vec4 q = modelMatrix * vec4(position, 1.0); vC = length(cameraPosition - q.xyz); gl_Position = projectionMatrix * viewMatrix * q; }";
  var DF = E.NOISE + WN + COL + "uniform float uT, uO, uG; varying vec2 vP; varying float vC; void main(){ float r = length(vP) / max(uG, 0.01); if (r > 1.15) discard; float a = atan(vP.y, vP.x) / 6.2831853 + 0.5, lr = log(r + 0.10); float s = wn(vec2(a * 11.0 + lr * 5.5, lr * 1.5 + uT * 1.5), 11.0), f = wn(vec2(a * 40.0 + lr * 20.0, lr * 2.4 + uT * 3.2), 40.0), n = wn(vec2(a * 7.0 + uT * 0.9, r * 2.0), 7.0);" +
    " float e = r + (n - 0.5) * 0.20, rim = smoothstep(0.60, 0.82, e) * (1.0 - smoothstep(0.86, 1.04, e)); float arm = smoothstep(0.46, 0.84, s) * (0.35 + 0.9 * f) * smoothstep(0.06, 0.34, r) * (1.0 - smoothstep(0.80, 1.02, e)); float wr = rim * (0.35 + 0.95 * f) * (0.55 + 0.6 * s), dk = (1.0 - smoothstep(0.30, 0.95, e)) * 0.34, ey = exp(-r * r * 26.0) * 0.45; float v = clamp(arm * 0.70 + wr + ey, 0.0, 1.0) * smoothstep(-0.82, -0.50, vP.y), al = clamp(max(v, dk), 0.0, 0.92) * uO * (0.22 + 0.78 * smoothstep(0.8, 3.6, vC)); if (al < 0.006) discard; gl_FragColor = vec4(mix(DEEP, mix(TEAL, MIST, clamp(v * 0.95, 0.0, 1.0)), clamp(v * 1.7, 0.0, 1.0)) * al, al * 0.88); }";
  /* 洞口地面風紋：往洞口捲的細弧線，外緣淡出 */
  var GV = "varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  var GF = E.NOISE + WN + COL + "uniform float uT, uO; varying vec2 vP; void main(){ float r = length(vP); if (r > 1.0) discard; float a = atan(vP.y, vP.x) / 6.2831853 + 0.5, lr = log(r + 0.1); float s = wn(vec2(a * 6.0 + lr * 2.4, lr * 0.8 + uT * 1.1), 6.0), f = wn(vec2(a * 26.0 + lr * 10.4, lr * 1.6 + uT * 2.2), 26.0); float v = smoothstep(0.44, 0.82, s) * (0.35 + 0.8 * f) * smoothstep(0.05, 0.3, r) * (1.0 - smoothstep(0.45, 0.98, r)), dk = (1.0 - smoothstep(0.3, 0.95, r)) * 0.24, al = clamp(max(v, dk), 0.0, 1.0) * uO; if (al < 0.005) discard; gl_FragColor = vec4(mix(DEEP, mix(TEAL, MIST, v * 0.8), clamp(v * 1.6, 0.0, 1.0)) * al, al * 0.9); }";

  function WindTunnel(o) { this.o = o; this.tm = { value: 0 }; this.on = []; this.pool = []; this.pv = null; this.g = new o.THREE.Group(); this.g.name = "WindTunnel"; this.g.userData.mfFx = true; o.scene.add(this.g); this.v = new o.THREE.Vector3(); this.v2 = new o.THREE.Vector3(); }
  WindTunnel.live = []; WindTunnel.at = at; WindTunnel.len = len;
  var P = WindTunnel.prototype;
  P.make = function () {
    if (this.pool.length) return this.pool.pop();
    var T = this.o.THREE, self = this, low = !!this.o.low, V = function (x) { return { value: x }; }, B = { g: new T.Group() }, i; this.g.add(B.g);
    if (!this.geo) {
      var sh = new T.Shape(); sh.moveTo(0, -0.5); sh.quadraticCurveTo(0.34, -0.1, 0, 0.5); sh.quadraticCurveTo(-0.34, -0.1, 0, -0.5); var lf = new T.ShapeGeometry(sh, 5), lp = lf.attributes.position; for (i = 0; i < lp.count; i++) lp.setZ(i, Math.abs(lp.getX(i)) * 0.45 - lp.getY(i) * lp.getY(i) * 0.35); lf.computeVertexNormals();
      this.geo = { tube: new T.CylinderGeometry(1, 1, 1, low ? 20 : 32, low ? 48 : 90, true), leaf: lf, disc: new T.PlaneGeometry(2, 2).rotateX(-PI / 2), door: new T.PlaneGeometry(2.4, 2.4), head: new T.ConeGeometry(0.13, 0.46, 4).rotateX(PI / 2), shaft: new T.CylinderGeometry(0.028, 0.028, 0.9, 6).rotateX(PI / 2).translate(0, 0, -0.6), fin: new T.PlaneGeometry(0.26, 0.3).rotateX(PI / 2).translate(0, 0, -0.95) };
      this.mLeaf = new T.MeshStandardMaterial({ color: 0xffffff, side: T.DoubleSide, roughness: 0.7, emissive: new T.Color(0x1c6b3a).convertSRGBToLinear(), emissiveIntensity: 0.35, transparent: true }); this.mArr = new T.MeshBasicMaterial({ color: new T.Color(0xeafff8).convertSRGBToLinear(), side: T.DoubleSide, toneMapped: false }); this.mFin = new T.MeshBasicMaterial({ color: new T.Color(0x3fe8bd).convertSRGBToLinear(), side: T.DoubleSide, toneMapped: false });
    }
    var u = B.u = { uA: V(new T.Vector3()), uM: V(new T.Vector3()), uB: V(new T.Vector3()), uL: V(1), uK: V(0), uT: this.tm, uO: V(0) };
    B.tubes = [[0.80, 0.30, 0, 16], [0.50, 0.30, 1, 17]].map(function (q) { var x = { uR: V(q[0]), uFl: V(q[1]), uIn: V(q[2]) }; for (var k in u) x[k] = u[k]; var m = new T.Mesh(self.geo.tube, E.glowMaterial(T, VS, FS, x)); m.frustumCulled = false; m.renderOrder = q[3]; m.userData.r = q[0]; B.g.add(m); return m; });
    B.du = { uT: this.tm, uO: V(0) }; B.discs = [0, 1].map(function () { var m = new T.Mesh(self.geo.disc.clone(), E.glowMaterial(T, GV, GF, B.du)); m.material.polygonOffset = true; m.material.polygonOffsetFactor = m.material.polygonOffsetUnits = -4; m.renderOrder = 14; m.scale.setScalar(1.7); B.g.add(m); return m; });
    B.doors = [0, 1].map(function () { var m = new T.Mesh(self.geo.door, E.glowMaterial(T, DV, DF, { uT: self.tm, uO: B.du.uO, uG: V(0) })); m.scale.setScalar(1.28); m.renderOrder = 18; m.userData.t = -1; B.g.add(m); return m; });
    var n = B.n = low ? 22 : 48, L = B.leaves = new T.InstancedMesh(this.geo.leaf, this.mLeaf, n), c = new T.Color(); L.frustumCulled = false; L.renderOrder = 15; L.instanceMatrix.setUsage(T.DynamicDrawUsage); B.lf = []; B.g.add(L);
    for (i = 0; i < n; i++) { B.lf.push({ s: Math.random(), d: i % 2 ? 1 : -1, v: rnd(9, 17), r: rnd(0.12, 0.6), a: rnd(0, 6.28), w: rnd(1.5, 4), z: rnd(0.10, 0.20), p: rnd(0, 6.28), q: rnd(4, 11) }); L.setColorAt(i, c.set([0x57c46a, 0x8fdc6b, 0x2fa866, 0xc6ea7a, 0xe8f5c0][i % 5]).convertSRGBToLinear()); }
    var A = B.arrow = new T.Group(); A.add(new T.Mesh(this.geo.head, this.mFin)); A.add(new T.Mesh(this.geo.shaft, this.mArr)); [0, PI / 2].forEach(function (r) { var f = new T.Mesh(self.geo.fin, self.mFin); f.rotation.z = r; A.add(f); }); A.children.forEach(function (m) { m.renderOrder = 22; }); B.g.add(A); B.halo = E.haloMesh(T, null, [[0.10, 0.80, 0.62], [0.85, 1.0, 0.95]]); B.g.add(B.halo);
    B.g.visible = false; return B;
  };
  P.free = function (B) { B.g.visible = false; this.pool.push(B); };
  P.warm = function () { if (this.geo) return; var B = this.wB = this.make(); this.wN = 3; B.g.visible = true; B.u.uA.value.set(0, -60, 0); B.u.uM.value.set(2, -60, 0); B.u.uB.value.set(4, -60, 0); B.g.position.y = 0; B.leaves.count = 0; B.arrow.visible = false; };
  P.put = function (B, q) { var u = B.u, y1 = Math.max(q.a.y, q.b.y) + LIFT + q.h; u.uA.value.set(q.a.x, q.a.y + LIFT, q.a.z); u.uB.value.set(q.b.x, q.b.y + LIFT, q.b.z); u.uM.value.set((q.a.x + q.b.x) / 2, y1, (q.a.z + q.b.z) / 2); u.uL.value = B.L = len(q); };
  P.preview = function (a, b, h) {
    if (!a) { if (this.pv) { this.free(this.pv); this.pv = null; } return; } var B = this.pv || (this.pv = this.make()); this.put(B, { a: a, b: b, h: h }); B.g.visible = true; B.u.uK.value = 1; B.u.uO.value = 0.55; B.tubes[0].material.uniforms.uR.value = 0.11; B.tubes[0].material.uniforms.uFl.value = 0; B.tubes[1].visible = B.leaves.visible = B.arrow.visible = B.halo.visible = false; B.discs[0].visible = B.discs[1].visible = B.doors[0].visible = B.doors[1].visible = false;
  };
  P.shoot = function (q, cb) {
    var B = this.make(), self = this; this.on.forEach(function (X) { if (X.q.owner === q.owner) X.q.left = Math.min(X.q.left, OUT); }); B.q = q; B.cb = cb; B.t = 0; B.ready = false; this.put(B, q); q.len = B.L; B.fly = B.L / 42; B.tubes[0].material.uniforms.uR.value = 0.78; B.tubes[0].material.uniforms.uFl.value = 0.30; B.tubes[1].visible = B.leaves.visible = B.arrow.visible = B.halo.visible = true; B.leaves.count = B.n; B.discs[0].visible = true; B.discs[1].visible = B.doors[1].visible = false; B.doors[0].visible = true; B.g.visible = true; var ry = Math.atan2(q.b.x - q.a.x, q.b.z - q.a.z);
    [q.a, q.b].forEach(function (p, i) { var m = B.discs[i]; m.position.set(p.x, p.y + 0.04, p.z); E.drape(self.o.THREE, m, m.position, 1.7, self.o.groundAt, true); var D = B.doors[i]; D.position.set(p.x, p.y + 0.98, p.z); D.rotation.y = ry; D.userData.t = 0; D.material.uniforms.uG.value = 0.01; }); this.on.push(B);
    if (this.o.vfx) this.o.vfx.burst({ pos: new this.o.THREE.Vector3(q.a.x, q.a.y + LIFT, q.a.z), count: this.o.low ? 10 : 24, speed: [1, 3], life: [0.3, 0.7], size: [0.10, 0.02], color: [0xf2fff9, 0x35dcb0], up: 0.6, drag: 2.4 });
  };
  P.end = function (B) { this.on.splice(this.on.indexOf(B), 1); var i = WindTunnel.live.indexOf(B.q); if (i >= 0) WindTunnel.live.splice(i, 1); this.free(B); };
  P.clear = function () { this.preview(null); while (this.on.length) this.end(this.on[0]); };
  P.update = function (dt) {
    this.tm.value += dt; if (this.wN && !--this.wN) { this.free(this.wB); this.wB = null; } var self = this, T = this.o.THREE, v = this.v, v2 = this.v2, M = this._m || (this._m = new T.Matrix4()), Q = this._q || (this._q = new T.Quaternion()), Q2 = this._q2 || (this._q2 = new T.Quaternion()), S = this._s || (this._s = new T.Vector3()), EU = this._e || (this._e = new T.Euler()), F = this._f || (this._f = new T.Vector3(0, 0, 1)), i, k;
    for (i = this.on.length - 1; i >= 0; i--) {
      var B = this.on[i], q = B.q, u = B.u; B.t += dt; k = c01(B.t / B.fly);
      if (!B.ready) {                                            // 風箭飛行，風洞跟著展開
        at(q, k, v); at(q, Math.max(0, k - 0.02), v2); B.arrow.position.copy(v); v2.subVectors(v, v2).normalize(); if (v2.lengthSq() > 0.1) B.arrow.quaternion.setFromUnitVectors(F, v2); B.halo.position.copy(v); B.halo.material.uniforms.uS.value = 0.7; B.halo.material.uniforms.uA.value = 0.8;
        if (k >= 1) { B.ready = true; B.arrow.visible = B.halo.visible = false; B.discs[1].visible = B.doors[1].visible = true; WindTunnel.live.push(q); if (this.o.vfx) this.o.vfx.burst({ pos: new T.Vector3(q.b.x, q.b.y + LIFT, q.b.z), count: this.o.low ? 12 : 32, speed: [1.2, 4], life: [0.4, 0.9], size: [0.11, 0.02], color: [0xf2fff9, 0x35dcb0], up: 1, drag: 2.2 }); if (B.cb) B.cb(q); }
      } else { q.left -= dt; if (q.left <= 0) { this.end(B); continue; } }
      var o = B.ready ? es(q.left / OUT) : 1; u.uK.value = k; u.uO.value = o; B.du.uO.value = o * es(B.t / 0.3); this.mLeaf.opacity = 1;
      B.doors.forEach(function (m) { if (m.visible) { m.userData.t += dt; var g = es(m.userData.t / 0.55); m.material.uniforms.uG.value = Math.max(0.01, g * (1 + 0.14 * Math.sin(PI * g)) * (0.5 + 0.5 * o)); } });      // 門：由小轉大打開，結束時縮小
      if (this.fx && B.ready) this.air(B, dt, o);
      B.lf.forEach(function (f, n) {                              // 樹葉：沿風洞往兩端高速穿梭，邊飛邊打轉
        f.s += f.d * f.v * dt / B.L; if (f.s > 1) f.s -= 1; if (f.s < 0) f.s += 1; f.a += f.w * dt * 2; at(q, f.s, v); at(q, Math.min(1, f.s + 0.01), v2); var dx = v2.x - v.x, dz = v2.z - v.z, d = Math.hypot(dx, dz) || 1, edge = Math.min(1, Math.min(f.s, 1 - f.s) * B.L * 1.2), r = f.r * 0.9; v.x += -dz / d * Math.cos(f.a) * r; v.z += dx / d * Math.cos(f.a) * r; v.y += Math.sin(f.a) * r;
        EU.set(f.p + self.tm.value * f.q, Math.atan2(dx, dz), self.tm.value * f.q * 0.6 + f.p); Q.setFromEuler(EU); S.setScalar(f.s < k ? f.z * edge * o + 1e-4 : 1e-4); M.compose(v, Q, S); B.leaves.setMatrixAt(n, M);
      }); B.leaves.instanceMatrix.needsUpdate = true;
    }
  };
  /** 洞口的環境：草往外倒、落葉被捲進去、靠近時有風聲 */
  P.air = function (B, dt, o) {
    var fx = this.fx, a = B.q.a, b = B.q.b, na = fx.near(a), nb = fx.near(b), p = na > nb ? a : b, k = Math.max(na, nb); if (k < 0.02) return; fx.hum("tunnel", 0.075 * k * o, 560);
    if ((B.pt = (B.pt || 0) - dt) <= 0) { B.pt = 0.9; fx.pulse(p, 3.4, 0.45, 1.3); } if ((B.lt = (B.lt || 0) - dt) <= 0) { B.lt = this.o.low ? 0.5 : 0.22; fx.leaves({ x: p.x, y: p.y + 0.3, z: p.z }, 1, { r0: 1.0, r1: 1.8, h: 0.9, speed: [-1.6, -0.6], up: [0.3, 1.1], spin: 2.4, life: 0.7 }); }
  };
  P.dispose = function () { this.clear(); this.o.scene.remove(this.g); this.g.traverse(function (m) { if (m.material) m.material.dispose(); }); this.pool.forEach(function (B) { B.discs.forEach(function (m) { m.geometry.dispose(); }); }); if (this.geo) for (var k in this.geo) this.geo[k].dispose(); this.pool = []; this.geo = null; };
  NS.WindTunnel = WindTunnel;
})(window);
