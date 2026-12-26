/*!
 * DragonFire：噴火龍的火焰特效（大型火焰粒子、噴流、燃燒地面、地面預警），由 DragonBoss.js 使用
 *   var fx = new MFChar.DragonFire({ THREE, parent, groundAt(x,z), low });
 *   fx.puff(x,y,z, vx,vy,vz, life, size0, size1, floor)   一顆火焰粒子（黃白 → 橘紅 → 黑煙；floor＝碰到地面往外攤開）
 *   fx.jet(mouth, target, 強度0～1)                        嘴巴到落點的連續噴流（每幀呼叫；0＝收掉）
 *   fx.scorch(x, z, 半徑, 秒數)                            燃燒的地面（fx.burning(x,z)＝腳下有沒有火）
 *   var w = fx.warn(); w.cone(x,z,yaw,R,arc) / w.lane(x,z,yaw,長,寬) / w.circle(x,z,R)；w.show(進度, 透明度)；w.hide()
 *   fx.update(dt, camera, renderer)
 * 繪製次數固定：粒子 1 次、噴流 2 次、每塊燃燒地面 1 次。
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {};
  var NOISE = "float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }" +
    "float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1,0)), f.x), mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), f.x), f.y); }" +
    "float fb(vec2 p){ return vn(p) * 0.6 + vn(p * 2.3 + 7.1) * 0.28 + vn(p * 5.1 + 3.7) * 0.12; }" +
    "vec3 fire(float h){ return mix(mix(vec3(0.55, 0.05, 0.01), vec3(1.0, 0.33, 0.04), smoothstep(0.08, 0.42, h)), vec3(1.0, 0.9, 0.55), smoothstep(0.45, 0.95, h)); }";

  function DragonFire(o) {
    var THREE = this.THREE = o.THREE; this.o = o; this.low = !!o.low; this.t = 0;
    /* ---- 粒子 ---- */
    var N = this.N = this.low ? 260 : 640, g = new THREE.BufferGeometry();
    this.pos = new Float32Array(N * 3); this.vel = new Float32Array(N * 3); this.dat = new Float32Array(N * 3); this.life = new Float32Array(N); this.max = new Float32Array(N); this.sz = new Float32Array(N * 2); this.flo = new Uint8Array(N); this.cur = 0;
    this.aP = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage); this.aD = new THREE.BufferAttribute(this.dat, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("position", this.aP); g.setAttribute("aD", this.aD);
    this.pm = new THREE.ShaderMaterial({ uniforms: { uS: { value: 400 } }, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,   // 預乘透明：火是加亮、煙是遮蔽，一次畫完
      vertexShader: "attribute vec3 aD; uniform float uS; varying vec2 vD; void main(){ vD = aD.yz; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aD.x > 0.0 ? min(aD.x * uS / max(0.3, -mv.z), 420.0) : 0.0; gl_Position = projectionMatrix * mv; }",
      fragmentShader: "varying vec2 vD;" + NOISE + "void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float r = length(p); if (r > 1.0) discard; float c = cos(vD.y * 6.28), s = sin(vD.y * 6.28); p = mat2(c, -s, s, c) * p;" +
        " float n = fb(p * 1.9 + vD.y * 37.0 + vec2(0.0, vD.x * 1.6)); float m = smoothstep(0.0, 0.6, 1.0 - r - (1.0 - n) * 0.62); if (m < 0.01) discard;" +
        " float u = vD.x, hot = clamp(1.0 - u * 1.35, 0.0, 1.0), heat = hot * (0.35 + m * 0.9) * (0.55 + n * 0.8); float f = smoothstep(0.0, 0.12, hot) * m, sm = m * smoothstep(0.45, 0.75, u) * (1.0 - u) * 1.3;" +
        " gl_FragColor = vec4(fire(heat) * f * (0.35 + hot * 0.5) + vec3(0.06, 0.045, 0.04) * sm, clamp(f * 0.5 + sm, 0.0, 0.9)); }" });
    this.pts = new THREE.Points(g, this.pm); this.pts.frustumCulled = false; this.pts.renderOrder = 21; o.parent.add(this.pts);
    /* ---- 噴流：兩層錐形（外焰＋白熱核心）---- */
    var cg = new THREE.CylinderGeometry(1, 0.1, 1, 20, 10, true); cg.translate(0, 0.5, 0); cg.rotateX(Math.PI / 2);   // 嘴巴在原點，朝 +Z，長 1
    this.jets = [1, 0.5].map(function (k, i) {
      var mt = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uA: { value: 0 }, uC: { value: i }, uL: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        vertexShader: "uniform float uT; varying vec2 vU; varying float vF;" + NOISE + "void main(){ vU = uv; vec3 p = position; float n = vn(vec2(uv.x * 9.0, uv.y * 7.0 - uT * 9.0)); p.xy *= 0.78 + 0.5 * n * smoothstep(0.0, 0.4, uv.y); vec4 mv = modelViewMatrix * vec4(p, 1.0); vec3 nn = normalize(normalMatrix * normal); vF = abs(dot(nn, normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }",
        fragmentShader: "uniform float uT, uA, uC, uL; varying vec2 vU; varying float vF;" + NOISE + "void main(){ float y = vU.y; vec2 q = vec2(vU.x * 6.0, y * 7.5 - uT * 9.0); float n = mix(fb(q), fb(vec2(q.x - 6.0, q.y)), smoothstep(0.85, 1.0, vU.x));" +
          " float reach = 1.0 - smoothstep(uL - 0.3, uL, y); float a = smoothstep(0.12, 0.95, vF) * smoothstep(0.38 + y * 0.12, 0.78, n + (1.0 - y) * 0.3) * reach * (1.0 - smoothstep(0.45, 0.95, y)) * smoothstep(0.0, 0.05, y);" +
          " float h = clamp(n * 0.7 + (1.0 - y) * 0.25 + uC * 0.2, 0.0, 1.0); gl_FragColor = vec4(fire(h) * a * uA * (0.42 + uC * 0.2), 1.0); }" });
      var me = new THREE.Mesh(cg, mt); me.frustumCulled = false; me.renderOrder = 20; me.visible = false; me.userData.k = k; o.parent.add(me); return me;
    });
    /* ---- 燃燒地面 ---- */
    this.sc = []; this.scMax = this.low ? 10 : 18;
    /* ---- 光（手機不開）---- */
    if (!this.low) { this.light = new THREE.PointLight(0xff7a30, 0, 18, 1.6); o.parent.add(this.light); }
    this.lk = 0;
  }
  var P = DragonFire.prototype;

  P.puff = function (x, y, z, vx, vy, vz, life, s0, s1, floor) {
    var i = this.cur, k = i * 3; this.cur = (i + 1) % this.N;
    this.pos[k] = x; this.pos[k + 1] = y; this.pos[k + 2] = z; this.vel[k] = vx; this.vel[k + 1] = vy; this.vel[k + 2] = vz;
    this.life[i] = this.max[i] = life; this.sz[i * 2] = s0; this.sz[i * 2 + 1] = s1; this.flo[i] = floor ? 1 : 0; this.dat[k + 2] = Math.random();
  };
  P.jet = function (a, b, k) {
    var L = a.distanceTo(b) * 1.12; if (k > 0) { this.jk = k; this.jT = 0.08; }
    for (var i = 0; i < 2; i++) { var j = this.jets[i]; j.position.copy(a); j.lookAt(b); var r = Math.min(1.9, L * 0.16) * j.userData.k; j.scale.set(r, r, L); j.material.uniforms.uL.value = k * 1.15; }
    this.glow(b, 2.4 * k);
  };
  P.glow = function (p, k) { if (!this.light) return; this.light.position.set(p.x, p.y + 1.6, p.z); this.lk = Math.max(this.lk, k); };

  P.scorch = function (x, z, r, dur) {
    var THREE = this.THREE, s = null, i;
    for (i = 0; i < this.sc.length; i++) if (!this.sc[i].on) { s = this.sc[i]; break; }
    if (!s && this.sc.length >= this.scMax) s = this.sc.reduce(function (a, b) { return a.end - a.t < b.end - b.t ? a : b; });
    if (!s) {
      var g = new THREE.RingGeometry(0, 1, 28, 5); g.rotateX(-Math.PI / 2);
      var U = new Float32Array(g.attributes.position.count * 2); for (i = 0; i < U.length / 2; i++) { U[i * 2] = g.attributes.position.getX(i); U[i * 2 + 1] = g.attributes.position.getZ(i); }
      g.setAttribute("aU", new THREE.BufferAttribute(U, 2));
      var m = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uK: { value: 0 }, uS: { value: Math.random() * 50 } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: "attribute vec2 aU; varying vec2 vU; void main(){ vU = aU; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: "uniform float uT, uK, uS; varying vec2 vU;" + NOISE + "void main(){ float r = length(vU), e = fb(vU * 2.2 + uS); float m = smoothstep(0.0, 0.28, 1.0 - r - e * 0.42); if (m < 0.01) discard;" +
          " float v = fb(vU * 4.0 + uS + vec2(uT * 0.25, -uT * 0.35)), g = smoothstep(0.42, 0.78, v) * uK; gl_FragColor = vec4(vec3(0.03, 0.02, 0.015) * m * 0.8 + fire(g) * g * m * 1.1, m * (0.35 + 0.45 * min(1.0, uK * 2.0)) * smoothstep(0.0, 0.25, uK)); }" });
      s = { mesh: new THREE.Mesh(g, m), U: U }; s.mesh.frustumCulled = false; s.mesh.renderOrder = 3; this.o.parent.add(s.mesh); this.sc.push(s);
    }
    s.on = true; s.t = 0; s.end = dur; s.x = x; s.z = z; s.r = r; s.em = 0; s.mesh.visible = true;
    var p = s.mesh.geometry.attributes.position;
    for (i = 0; i < p.count; i++) { var X = x + s.U[i * 2] * r * 1.25, Z = z + s.U[i * 2 + 1] * r * 1.25; p.setXYZ(i, X, this.o.groundAt(X, Z) + 0.07, Z); }
    p.needsUpdate = true;
  };
  /** 澆熄被水浪掃到的燃燒地面（柔水化勁） */
  P.douse = function (inFan) { var n = 0; this.sc.forEach(function (s) { if (s.on && s.t < s.end - 0.6 && inFan(s.x, s.z, s.r)) { s.end = s.t + 0.6; n++; } }); return n; };
  P.burning = function (x, z) { return this.sc.some(function (s) { return s.on && s.t < s.end - 0.6 && Math.hypot(x - s.x, z - s.z) < s.r; }); };

  /* ---- 地面預警：同一張 24×24 網格變形成扇形／長條／圓，順著地形起伏，不做深度測試（和其他怪獸的預警一致）---- */
  P.warn = function () {
    var THREE = this.THREE, at = this.o.groundAt, n = 24, g = new THREE.PlaneGeometry(1, 1, n, n), pos = g.attributes.position, uv = g.attributes.uv;
    var mt = new THREE.ShaderMaterial({ uniforms: { uP: { value: 0 }, uA: { value: 0 }, uT: { value: 0 }, uSz: { value: new THREE.Vector2(1, 1) }, uK: { value: 0 } }, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
      vertexShader: "varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform float uP, uA, uT, uK; uniform vec2 uSz; varying vec2 vU; void main(){ float w = uK > 1.5 ? 1.0 : (uK > 0.5 ? max(0.05, vU.x) : 1.0); float e = (1.0 - vU.x) * uSz.x; if (uK < 0.5) e = min(e, vU.x * uSz.x); if (uK < 1.5) e = min(e, min(vU.y, 1.0 - vU.y) * uSz.y * w);" +
        " float line = 1.0 - smoothstep(0.07, 0.14, e), fill = step(vU.x, uP), front = 1.0 - smoothstep(0.0, 0.35, abs(vU.x - uP) * uSz.x), ch = step(0.5, fract(vU.x * uSz.x * 0.5 - uT * 1.6));" +
        " float a = 0.16 + fill * 0.2 + ch * 0.06 + front * 0.25 + line * (0.55 + 0.25 * sin(uT * 16.0)); gl_FragColor = vec4(mix(vec3(1.0, 0.14, 0.05), vec3(1.0, 0.62, 0.2), max(front, line * 0.5)), clamp(a, 0.0, 0.95) * uA); }" });
    var me = new THREE.Mesh(g, mt), U = mt.uniforms, self = this; me.frustumCulled = false; me.renderOrder = 8; me.visible = false; this.o.parent.add(me);
    function map(fn) { for (var i = 0; i < pos.count; i++) { var q = fn(uv.getX(i), uv.getY(i)); pos.setXYZ(i, q[0], at(q[0], q[1]) + 0.07, q[1]); } pos.needsUpdate = true; }
    return {
      cone: function (x, z, yaw, R, arc, r0) { U.uK.value = 1; U.uSz.value.set(R, 2 * arc * R); map(function (u, v) { var a = yaw + (v * 2 - 1) * arc, r = (r0 || 0) + (R - (r0 || 0)) * u; return [x + Math.sin(a) * r, z + Math.cos(a) * r]; }); },
      lane: function (x, z, yaw, len, wd) { U.uK.value = 0; U.uSz.value.set(len, wd); var s = Math.sin(yaw), c = Math.cos(yaw); map(function (u, v) { var a = u * len, b = (v - 0.5) * wd; return [x + s * a + c * b, z + c * a - s * b]; }); },
      circle: function (x, z, R) { U.uK.value = 2; U.uSz.value.set(R, 1); map(function (u, v) { return [x + Math.sin(v * 6.2832) * R * u, z + Math.cos(v * 6.2832) * R * u]; }); },
      show: function (p, a) { me.visible = a > 0.01; U.uP.value = p; U.uA.value = a; U.uT.value = self.t; }, hide: function () { me.visible = false; }
    };
  };

  P.update = function (dt, cam, rn) {
    this.t += dt; var i, k, N = this.N, any = false, at = this.o.groundAt, self = this;
    if (cam && rn) this.pm.uniforms.uS.value = rn.domElement.height / Math.tan((cam.fov || 50) * Math.PI / 360);
    this.sc.forEach(function (s) {
      if (!s.on) return; s.t += dt; var u = s.mesh.material.uniforms, q = Math.min(1, s.t / 0.25) * Math.min(1, (s.end - s.t) / 1.2);
      if (s.t >= s.end) { s.on = false; s.mesh.visible = false; return; }
      u.uT.value = self.t; u.uK.value = q; s.em += dt * (self.low ? 3 : 7) * q;
      while (s.em > 1) { s.em--; var a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * s.r, X = s.x + Math.cos(a) * r, Z = s.z + Math.sin(a) * r; self.puff(X, at(X, Z) + 0.25, Z, 0, 1.1 + Math.random(), 0, 0.5 + Math.random() * 0.45, 0.75, 0.35); }
    });
    for (i = 0; i < N; i++) {
      k = i * 3; if (this.life[i] <= 0) { this.dat[k] = 0; continue; }
      this.life[i] -= dt; var u = 1 - Math.max(0, this.life[i]) / this.max[i], dr = Math.exp(-1.3 * dt); any = true;
      this.vel[k] *= dr; this.vel[k + 1] = this.vel[k + 1] * dr + 2.2 * u * dt; this.vel[k + 2] *= dr;
      this.pos[k] += this.vel[k] * dt; this.pos[k + 1] += this.vel[k + 1] * dt; this.pos[k + 2] += this.vel[k + 2] * dt;
      if (this.flo[i] && this.vel[k + 1] < 0) { var gy = at(this.pos[k], this.pos[k + 2]) + 0.3; if (this.pos[k + 1] < gy) { this.pos[k + 1] = gy; var a2 = Math.random() * 6.283, sp = 1.5 + Math.random() * 2; this.vel[k] = this.vel[k] * 0.35 + Math.cos(a2) * sp; this.vel[k + 2] = this.vel[k + 2] * 0.35 + Math.sin(a2) * sp; this.vel[k + 1] = 0.8 + Math.random() * 1.6; } }
      this.dat[k] = this.life[i] > 0 ? this.sz[i * 2] + (this.sz[i * 2 + 1] - this.sz[i * 2]) * Math.pow(u, 0.6) : 0; this.dat[k + 1] = u;
    }
    this.pts.visible = any; if (any) { this.aP.needsUpdate = this.aD.needsUpdate = true; }
    this.jT = Math.max(0, (this.jT || 0) - dt); if (this.jT <= 0) this.jk = Math.max(0, (this.jk || 0) - dt * 5);
    this.jets.forEach(function (j) { j.visible = self.jk > 0.02; j.material.uniforms.uT.value = self.t; j.material.uniforms.uA.value = Math.min(1, self.jk * 1.5); });
    if (this.light) { this.light.intensity = this.lk * (0.85 + 0.15 * Math.sin(this.t * 37)); this.lk = Math.max(0, this.lk - dt * 6); }
  };
  P.stop = function () { this.jk = 0; this.sc.forEach(function (s) { s.end = Math.min(s.end, s.t + 1.2); }); };

  NS.DragonFire = DragonFire;
})(window);
