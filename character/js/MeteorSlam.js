/*!
 * MeteorSlam — 火元素特殊技能 5「破陣火隕」的特效；躍起、傷害、擊碎障礙在 CharacterSkillSystem 的 type: "meteor"
 *   蓄力與躍起：雙拳纏繞電漿火焰（火球＋跳動電弧）；下砸：身後拖出隕石般的火尾；
 *   落地：輻射狀岩漿裂紋由中心往外炸開、玄武岩塊噴起、大量火星往上飛濺、裂縫竄出火舌；岩漿慢慢冷卻
 * 用法：
 *   var f = new MFChar.MeteorSlam({ THREE, scene, vfx, player, low, shake, hitStop, groundAt, wave(pos, R) });
 *   f.fists(0～1)（每幀呼叫，0＝收起）   f.fall(true／false)   f.impact(腳底位置, 半徑, 蓄力 0～1)   f.warm()   f.update(dt)
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, E = NS.EarthCataclysm, F = NS.FireNova, PI = Math.PI; if (!E || !F) return;
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function es(x) { x = c01(x); return x * x * (3 - 2 * x); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  var HD = E.NOISE + F.SH.ramp;
  /* 岩漿裂紋：uR 半徑（公尺）、uK 0～1 往外炸開、uH 熱度、uA 淡出 */
  var PV = "varying vec2 vP; void main(){ vP = vec2(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  var CF = HD + "uniform float uT, uR, uK, uH, uA, uSeed; varying vec2 vP; const float N = 13.0; float h1(float x){ return fract(sin(x * 91.73 + uSeed * 7.1) * 43758.55); }" +
    // 一條主裂縫：回傳到裂縫中心線的距離（公尺）與這一段的寬度；帶兩條分岔
    " vec2 crack(float k, float r, float th){ float a0 = (k + 0.5 + (h1(k) - 0.5) * 0.75) / N * 6.2831853 - 3.14159265; float L = uR * mix(0.52, 0.98, h1(k + 20.0)); float wob = (vn(vec2(r * 1.7, k * 9.1 + uSeed)) - 0.5) * 0.62 + (vn(vec2(r * 5.5, k * 5.3 + uSeed)) - 0.5) * 0.20; float da = th - a0; da = mod(da + 3.14159265, 6.2831853) - 3.14159265; float d = abs(da * r - wob * smoothstep(0.15, 1.2, r)); float wd = 0.15 * pow(max(0.0, 1.0 - r / L), 0.7); vec2 res = vec2(d, r < L ? wd : 0.0);" +
    "  for (int b = 0; b < 2; b++) { float fb = float(b), rb = L * mix(0.22, 0.62, h1(k * 3.0 + fb + 40.0)), sg = h1(k + fb * 11.0 + 60.0) > 0.5 ? 1.0 : -1.0, Lb = L * 0.36; float q = r - rb; if (q > 0.0 && q < Lb) { float off = sg * q * mix(0.55, 1.0, h1(k + fb + 80.0)) + (vn(vec2(r * 4.0, k * 3.0 + fb * 5.0)) - 0.5) * 0.25; float d2 = abs(da * r - wob * smoothstep(0.15, 1.2, r) - off), w2 = 0.075 * (1.0 - q / Lb); if (d2 - w2 < res.x - res.y) res = vec2(d2, w2); } } return res; }" +
    " void main(){ float rn = length(vP); if (rn > 1.0) discard; float r = rn * uR, th = atan(vP.y, vP.x); vec2 q = vP * uR; float n = fbm(q * 1.3 + uSeed), n2 = fbm(q * 5.0 + uSeed * 2.0); float kk = floor((th + 3.14159265) / 6.2831853 * N); vec2 best = vec2(9.0, 0.0); for (int i = -1; i <= 1; i++) { vec2 c = crack(mod(kk + float(i) + N, N), r, th); if (c.y > 0.0 && c.x - c.y < best.x - best.y) best = c; }" +
    " float front = uK * uR * 1.08; float open = smoothstep(front, front - 0.7, r); float wd = best.y * open; float jag = (n2 - 0.5) * 0.09; float sd = best.x + jag * min(1.0, best.y * 9.0) - wd; float lava = wd > 0.002 ? 1.0 - smoothstep(-0.035, 0.012, sd) : 0.0; float rim = wd > 0.002 ? 1.0 - smoothstep(0.0, 0.16, sd) : 0.0; float gl = wd > 0.002 ? exp(-max(sd, 0.0) * 5.5) : 0.0;" +
    // 中心坑：龜裂的岩板與熔池
    " float cr = 1.0 - smoothstep(uR * 0.15, uR * 0.24, r + (n - 0.5) * 0.7); vec2 vq = q * 2.6; vec2 g = floor(vq), f = fract(vq); float a = 8.0, b2 = 8.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = vec2(float(i), float(j)); vec2 hh = h22(g + o + uSeed); float d = length(o + hh - f); if (d < a) { b2 = a; a = d; } else b2 = min(b2, d); } float web = (1.0 - smoothstep(0.03, 0.13, b2 - a)) * cr * open; float pool = (1.0 - smoothstep(uR * 0.05, uR * 0.11, r + (n2 - 0.5) * 0.35)) * open;" +
    " float flow = fbm(vec2(r * 2.2 - uT * 1.6, th * 4.0 + n * 2.0)); float hot = clamp(max(max(lava, web * 0.85), pool), 0.0, 1.0); float h = clamp(uH * (0.62 + 0.55 * flow + 0.25 * pool) * (1.0 - 0.28 * rn) , 0.0, 1.0); vec3 lc = mix(vec3(0.10, 0.03, 0.02), fire(h), smoothstep(0.03, 0.30, uH));" +
    " float sc = (1.0 - smoothstep(0.35, 1.0, rn + (n - 0.5) * 0.35)) * open; float base = clamp(sc * 0.62 + rim * 0.85 + cr * 0.4 * open, 0.0, 0.94); vec3 rock = vec3(0.060, 0.040, 0.038) * (0.6 + 1.1 * n2); vec3 c = rock * base; c = mix(c, lc, hot); c += vec3(0.95, 0.24, 0.03) * gl * uH * uH * 0.55 * open; float al = max(max(base, hot), gl * uH * 0.4 * open);" +
    " float fr = exp(-pow((r - front) * 2.6, 2.0)) * (1.0 - uK); c += fire(0.85) * fr; al = max(al, fr); al *= uA; if (al < 0.004) discard; gl_FragColor = vec4(c * uA, al); }";
  /* 雙拳的電漿火焰 */
  var BV = "uniform float uSz; varying vec2 vP; void main(){ vP = position.xy; vec4 e = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); e.xy += position.xy * uSz; e.z += 0.12; gl_Position = projectionMatrix * e; }";
  var FF = HD + "uniform float uT, uA, uS; varying vec2 vP; void main(){ float r = length(vP); if (r > 1.0) discard; float th = atan(vP.y, vP.x); vec2 p = vP; float n = fbm(vec2(p.x * 2.6 + uS, p.y * 2.0 - uT * 3.4)), n2 = fbm(vec2(p.x * 6.0 - uS, p.y * 5.0 - uT * 6.0)); float up = clamp(p.y * 0.5 + 0.5, 0.0, 1.0); float bd = length(vec2(p.x * mix(1.15, 2.0, up), p.y + 0.12)) ; float v = 0.62 - bd - (n - 0.42) * (0.55 + 0.7 * up) - (n2 - 0.45) * 0.25; float a = smoothstep(0.0, 0.16, v);" +
    " float arc = 0.0; for (int i = 0; i < 3; i++) { float fi = float(i), sd = floor(uT * 17.0 + fi * 5.3); float a0 = fract(sin(sd * 12.9 + fi * 78.2 + uS) * 43758.5) * 6.2831853; float da = mod(th - a0 + 3.14159, 6.28318) - 3.14159; float jg = (vn(vec2(r * 9.0 + sd * 3.0, fi * 7.0 + uS)) - 0.5) * 0.9; arc = max(arc, (1.0 - smoothstep(0.012, 0.050, abs(da * r - jg * 0.34 * r))) * step(0.16, r) * smoothstep(0.98, 0.55, r)); }" +
    " float h = clamp(0.10 + v * 1.9 + (n2 - 0.45) * 0.4, 0.0, 1.0); float gl = exp(-r * 3.8) * 0.45; vec3 c = fire(h) * a + vec3(1.0, 0.42, 0.08) * gl * (1.0 - a); c = mix(c, vec3(1.0, 0.93, 0.82), arc * 0.95); float al = max(max(a * mix(0.92, 0.66, h), arc * 0.9), gl * 0.45) * uA; gl_FragColor = vec4(c * uA, al); }";
  /* 下砸的火尾：直立、面向鏡頭；vP.y 0＝身體、1＝尾端 */
  var TV = "uniform float uL; varying vec2 vP; void main(){ vP = vec2(position.x, uv.y); vec4 c = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); vec2 v = normalize(cameraPosition.xz - c.xz + 0.0001); vec3 q = c.xyz + vec3(v.y, 0.0, -v.x) * position.x * 0.62 + vec3(0.0, uv.y * uL, 0.0); gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0); }";
  var TF = HD + "uniform float uT, uA; varying vec2 vP; void main(){ float y = vP.y, x = abs(vP.x); float n = fbm(vec2(vP.x * 2.2, y * 3.0 + uT * 9.0)), n2 = fbm(vec2(vP.x * 5.0, y * 8.0 + uT * 15.0)); float wd = mix(0.80, 0.16, pow(y, 0.7)); float v = 1.0 - x / wd - (n - 0.4) * 1.3 - (n2 - 0.45) * 0.6 - y * 0.35; if (v <= 0.0) discard; float a = smoothstep(0.0, 0.2, v) * uA * smoothstep(0.0, 0.10, y); float h = clamp(v * 0.8 - y * 0.18, 0.0, 1.0); gl_FragColor = vec4(fire(h) * a, a * mix(0.9, 0.6, h)); }";

  function MeteorSlam(o) { this.o = o; this.tm = { value: 0 }; this.g = new o.THREE.Group(); this.g.name = "MeteorSlam"; this.g.userData.mfFx = true; o.scene.add(this.g); this.on = false; this.fk = 0; this.fa = 0; this.tail = 0; }
  var P = MeteorSlam.prototype;
  P.build = function () {
    if (this.gr) return; var T = this.o.THREE, low = this.o.low, self = this, V = function (x) { return { value: x }; }, i;
    function add(geo, vs, fs, u, ord) { if (!u.uT) u.uT = self.tm; var m = new T.Mesh(geo, E.glowMaterial(T, vs, fs, u)); m.frustumCulled = false; m.renderOrder = ord; m.visible = false; self.g.add(m); return m; }
    this.cu = { uR: V(5), uK: V(0), uH: V(0), uA: V(0), uSeed: V(1) }; this.gr = add(new T.PlaneGeometry(2, 2).rotateX(-PI / 2), PV, CF, this.cu, 14); this.gr.material.polygonOffset = true; this.gr.material.polygonOffsetFactor = -5; this.gr.material.polygonOffsetUnits = -5;
    var q = new T.PlaneGeometry(2, 2); this.fs = [0, 1].map(function (k) { var u = { uSz: V(0.3), uA: V(0), uS: V(k * 13.7) }; return { m: add(q, BV, FF, u, 22), u: u }; });
    this.tu = { uL: V(1), uA: V(0) }; this.tl = add(q, TV, TF, this.tu, 21);
    // 火星：GPU 拋物線，全部往上噴
    var nS = low ? 110 : 280, aV = new Float32Array(nS * 4), aO = new Float32Array(nS * 2), sg = new T.InstancedBufferGeometry(); sg.index = q.index; sg.setAttribute("position", q.attributes.position); sg.setAttribute("uv", q.attributes.uv); sg.instanceCount = nS;
    for (i = 0; i < nS; i++) { var a = rnd(0, 6.283), d = Math.pow(Math.random(), 0.7) * 3.6, s = rnd(0.4, 3.6); aV.set([Math.cos(a) * s, rnd(6, 21), Math.sin(a) * s, rnd(0.8, 2.1)], i * 4); aO.set([Math.cos(a) * d, Math.sin(a) * d], i * 2); }
    sg.setAttribute("aV", new T.InstancedBufferAttribute(aV, 4)); sg.setAttribute("aO", new T.InstancedBufferAttribute(aO, 2)); this.ti = V(-1); var C3 = function (c) { return new T.Color().fromArray(c); }; this.sp = add(sg, E.SH.sparkV.replace("(0.07 + L * 0.045)", "(0.035 + L * 0.017)").replace("position.x * 0.05", "position.x * 0.032"), E.SH.sparkF.replace("a * 0.4);", "a * 0.88);"), { uTI: this.ti, uZ: V(0.95), uK0: V(C3([0.75, 0.08, 0.01])), uK1: V(C3([1.0, 0.56, 0.13])) }, 20);
    // 裂縫竄出的火舌
    var nF = this.nF = low ? 9 : 18, fg = new T.InstancedBufferGeometry(); fg.index = q.index; fg.setAttribute("position", q.attributes.position); fg.setAttribute("uv", q.attributes.uv); fg.instanceCount = nF; this.aF = new T.InstancedBufferAttribute(new Float32Array(nF * 4), 4); this.aS = new T.InstancedBufferAttribute(new Float32Array(nF * 3), 3); this.aS.setUsage(T.DynamicDrawUsage); fg.setAttribute("aF", this.aF); fg.setAttribute("aS", this.aS); this.fl = add(fg, F.THEME.tongueV, F.THEME.tongueF, {}, 18); this.fd = [];
    // 玄武岩塊
    var nR = this.nR = low ? 12 : 28, geo = new T.DodecahedronGeometry(1, 0), rm = new T.MeshStandardMaterial({ color: new T.Color(0x3a302e).convertSRGBToLinear(), emissive: new T.Color(0x8a2406).convertSRGBToLinear(), emissiveIntensity: 0.35, roughness: 0.95, flatShading: true }); this.rk = new T.InstancedMesh(geo, rm, nR); this.rk.frustumCulled = false; this.rk.castShadow = true; this.rk.visible = false; this.g.add(this.rk);
    this.rd = []; for (i = 0; i < nR; i++) this.rd.push({ p: new T.Vector3(), v: new T.Vector3(), r: new T.Euler(), s: new T.Vector3(), w: 0 }); this._m = new T.Matrix4(); this._q = new T.Quaternion(); this._s = new T.Vector3();
  };
  P.warm = function () { if (this.warmed) return; this.warmed = true; this.build(); this.wN = 3; this.g.children.forEach(function (m) { m.visible = true; }); var M = this._m.makeScale(0, 0, 0); for (var i = 0; i < this.nR; i++) this.rk.setMatrixAt(i, M); };
  P.fists = function (k) { this.fk = k; if (k > 0) this.build(); };
  P.fall = function (on) { this.tail = on ? 1 : 0; if (on) this.build(); };
  P.impact = function (pos, R, chg) {
    this.build(); var T = this.o.THREE, v = this.o.vfx, i, a, d, u = this.cu, at = this.o.groundAt, k = 0.75 + 0.25 * chg; this.on = true; this.t = 0; this.p = { x: pos.x, y: pos.y, z: pos.z }; this.k = k;
    u.uR.value = R; u.uSeed.value = Math.floor(rnd(1, 40)); this.gr.position.set(pos.x, pos.y + 0.03, pos.z); this.gr.scale.setScalar(R); var dy = E.drape(T, this.gr, pos, R, at, !!this.o.low); this.sp.position.set(pos.x, pos.y, pos.z); this.sp.material.uniforms.uZ.value = 0.75 + 0.35 * chg; this.fl.position.set(pos.x, pos.y, pos.z);
    this.fd = []; for (i = 0; i < this.nF; i++) { a = i * 2.39996 + rnd(-0.2, 0.2); d = R * (0.14 + 0.72 * Math.sqrt((i + 0.5) / this.nF)); var x = Math.cos(a) * d, z = Math.sin(a) * d; this.aF.setXYZW(i, x, z, dy(x, z), Math.random()); this.fd.push({ dl: d / R * 0.22, h: rnd(0.7, 1.5) * (1.25 - d / R * 0.6) * k, L: rnd(0.45, 1.15) }); } this.aF.needsUpdate = true;
    this.rd.forEach(function (q) { a = rnd(0, 6.283); d = rnd(0.4, R * 0.62); q.p.set(pos.x + Math.cos(a) * d, pos.y, pos.z + Math.sin(a) * d); q.f = pos.y + dy(Math.cos(a) * d, Math.sin(a) * d); var s = rnd(0.6, 2.6); q.v.set(Math.cos(a) * s, rnd(3.2, 7.2) * k, Math.sin(a) * s); q.r.set(rnd(0, 6), rnd(0, 6), 0); q.w = rnd(5, 13); var z = rnd(0.05, 0.19); q.s.set(z * rnd(0.7, 1.4), z * rnd(0.6, 1.1), z); q.b = 0; });
    if (this.o.wave) this.o.wave(pos, R); if (this.o.shake) this.o.shake(0.13 + 0.08 * chg, 0.6); if (this.o.hitStop) this.o.hitStop(0.07 + 0.04 * chg);
    if (v) { var c = new T.Vector3(pos.x, pos.y + 0.15, pos.z); v.burst({ pos: c, count: this.o.low ? 24 : 60, speed: [2, 8], life: [0.4, 1.1], size: [0.15, 0.02], color: [0xffe6a0, 0xff3a0c], up: 5, drag: 1.8 }); v.burst({ pos: c, count: this.o.low ? 10 : 24, speed: [1.5, 4.5], life: [0.7, 1.4], size: [0.34, 0.6], color: [0x7a5a4c, 0x3a2c28], up: 1.0, drag: 2.6, alpha: 0.5 }); }
  };
  P.update = function (dt) {
    this.tm.value += dt; if (!this.gr) return; var self = this, i, k, rig = this.o.player.rig, B = rig && rig.bones, T = this.o.THREE;
    if (this.wN) { if (!--this.wN) this.g.children.forEach(function (m) { m.visible = false; }); else return; }
    this.fa += (this.fk - this.fa) * Math.min(1, dt * (this.fk > this.fa ? 14 : 9)); if (this.fk <= 0 && this.fa < 0.02) this.fa = 0;
    this.fs.forEach(function (f, n) { var b = B && B[n ? "LeftHand" : "RightHand"]; f.m.visible = self.fa > 0.01 && !!b; if (!f.m.visible) return; b.getWorldPosition(f.m.position); f.u.uSz.value = 0.20 + 0.26 * self.fa; f.u.uA.value = Math.min(1, self.fa * 1.6); });
    this.tlA = (this.tlA || 0) + ((this.tail ? 1 : 0) - (this.tlA || 0)) * Math.min(1, dt * (this.tail ? 26 : 12)); this.tl.visible = this.tlA > 0.02; if (this.tl.visible) { var C = this.o.player.controller.pos; this.tl.position.set(C.x, C.y + 0.35, C.z); this.tu.uL.value = 0.6 + 2.1 * this.tlA; this.tu.uA.value = this.tlA; }
    if (this.fk > 0.3 && this.o.vfx && Math.random() < dt * 40 * this.fk) this.o.vfx.burst({ pos: this.fs[Math.random() < 0.5 ? 0 : 1].m.position.clone(), count: 1, speed: [0.3, 1.2], life: [0.2, 0.45], size: [0.07, 0.012], color: [0xfff0c0, 0xff4a14], up: 0.8, drag: 2 });
    if (!this.on) return; this.t += dt; var t = this.t, u = this.cu; if (t > 3.6) { this.on = false; this.gr.visible = this.sp.visible = this.fl.visible = this.rk.visible = false; return; }
    this.gr.visible = true; u.uK.value = 1 - Math.pow(1 - c01(t / 0.34), 2.2); u.uH.value = Math.pow(1 - c01((t - 0.25) / 2.7), 1.15); u.uA.value = 1 - es((t - 2.6) / 1.0); this.ti.value = t; this.sp.visible = t < 2.2;
    this.fl.visible = t < 1.7; if (this.fl.visible) { this.fd.forEach(function (f, n) { k = (t - f.dl) / f.L; var a = k <= 0 || k >= 1 ? 0 : Math.min(1, k * 7) * (1 - es((k - 0.45) / 0.55)); self.aS.setXYZ(n, f.h * 0.42, f.h * (0.4 + 0.6 * Math.min(1, k * 4)), a); }); this.aS.needsUpdate = true; }
    this.rk.visible = t < 2.4; if (this.rk.visible) { this.rd.forEach(function (q, n) { if (q.b < 3) { q.v.y -= 15 * dt; q.p.addScaledVector(q.v, dt); q.r.x += q.w * dt; q.r.z += q.w * 0.6 * dt; if (q.p.y < q.f + q.s.y * 0.5 && q.v.y < 0) { q.p.y = q.f + q.s.y * 0.5; q.b++; q.v.multiplyScalar(0.38); q.v.y *= -0.8; q.w *= 0.4; if (Math.abs(q.v.y) < 0.5) q.b = 3; } } var z = 1 - es((t - 1.6) / 0.7); self._s.copy(q.s).multiplyScalar(z + 1e-4); self._m.compose(q.p, self._q.setFromEuler(q.r), self._s); self.rk.setMatrixAt(n, self._m); }); this.rk.instanceMatrix.needsUpdate = true; this.rk.material.emissiveIntensity = 0.38 * (1 - c01(t / 1.2)) + 0.02; }
  };
  P.dispose = function () { this.o.scene.remove(this.g); this.g.traverse(function (m) { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); };
  NS.MeteorSlam = MeteorSlam;
})(window);
