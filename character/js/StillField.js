/*!
 * StillField — 水元素特殊技能 4「止水領域」：丟出水球，在目標點炸開成半透明水球結界（直徑 8 公尺）
 *   結界內空氣中懸浮著靜止的水滴，慢動作的波紋緩緩散開；範圍登記在 SlowZones，機關、平台、敵人變慢
 * 用法：
 *   var f = new MFChar.StillField({ THREE, scene, vfx, low });
 *   f.throw(起點 Vector3, 中心 {x,y,z}, 半徑, 持續秒數, 速度倍率, onOpen)   f.update(dt)   f.clear()
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, PI = Math.PI, FLY = 0.55, IN = 0.5, OUT = 0.8;
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function es(x) { x = c01(x); return x * x * (3 - 2 * x); }
  function back(x) { x = c01(x); var s = 1.4, y = x - 1; return 1 + (s + 1) * y * y * y + s * y * y; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  var TAIL = "#include <encodings_fragment>\n}";
  // 球面：邊緣亮、中間通透；四個波源在球面上緩慢擴散（慢動作波紋）
  var SV = "uniform float uT; varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = normalize(position); vec3 p = position * (1.0 + 0.007 * sin(vP.y * 9.0 + uT * 0.9) + 0.006 * sin(vP.x * 11.0 - uT * 0.7)); vec4 e = modelViewMatrix * vec4(p,1.0); vV = -e.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * e; }";
  var SF = "uniform float uT; uniform float uA; varying vec3 vP; varying vec3 vN; varying vec3 vV;\n" +
    "float rp(vec3 s, float ph){ float d = acos(clamp(dot(vP, normalize(s)), -1.0, 1.0)); float k = fract(uT * 0.085 + ph); float r = k * 1.9; float w = sin((d - r) * 34.0) * exp(-pow((d - r) * 5.5, 2.0)); return w * (1.0 - k) * smoothstep(0.0, 0.12, k); }\n" +
    "void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));\n" +
    " float w = rp(vec3(0.6, 0.7, 0.5), 0.0) + rp(vec3(-0.8, 0.45, 0.3), 0.27) + rp(vec3(0.1, 0.5, -0.9), 0.52) + rp(vec3(-0.2, 0.95, 0.1), 0.76);\n" +
    " float cau = pow(0.5 + 0.5 * sin(vP.x * 9.0 + 2.0 * sin(vP.y * 6.0 + uT * 0.35) + vP.z * 7.0 + uT * 0.25), 5.0);\n" +
    " vec3 c = mix(vec3(0.02, 0.20, 0.55), vec3(0.30, 0.86, 1.0), clamp(f * f * 1.15 + max(w, 0.0) * 0.9 + cau * 0.22, 0.0, 1.0)) + vec3(0.7, 0.95, 1.0) * pow(max(w, 0.0), 2.0) * 0.7;\n" +
    " gl_FragColor = vec4(c, uA * clamp(0.10 + 0.62 * pow(f, 2.2) + 0.42 * abs(w) + cau * 0.07, 0.0, 0.92));\n" + TAIL;
  // 地面水盤與空中的水平波紋：一圈圈很慢地往外
  var DF = "uniform float uT; uniform float uA; uniform float uN; varying vec2 vU; void main(){ vec2 p = vU * 2.0 - 1.0; float r = length(p); if (r > 1.0) discard; float a = atan(p.y, p.x); float s = 0.0;" +
    " for (int i = 0; i < 3; i++){ float k = fract(uT * 0.11 + float(i) / 3.0); s += exp(-pow((r + 0.006 * sin(a * 9.0) - k) * 26.0, 2.0)) * (1.0 - k) * smoothstep(0.0, 0.1, k); }" +
    " float e = smoothstep(0.93, 1.0, r); gl_FragColor = vec4(mix(vec3(0.03, 0.30, 0.66), vec3(0.55, 0.95, 1.0), clamp(s + e, 0.0, 1.0)), uA * (uN * (0.16 + 0.1 * r) + s * 0.75 + e * uN * 0.55));\n" + TAIL;
  var DV = "varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }";

  function StillField(o) {
    var T = this.THREE = o.THREE, self = this; this.o = o; this.fields = []; this.ball = null; this.t = 0;
    this.gS = new T.SphereGeometry(1, o.low ? 36 : 56, o.low ? 24 : 40); this.gD = new T.CircleGeometry(1, 64).rotateX(-PI / 2); this.gDrop = new T.SphereGeometry(1, 10, 8);
    this.mDrop = new T.MeshStandardMaterial({ color: new T.Color(0x9fe8ff).convertSRGBToLinear(), emissive: new T.Color(0x1f86d8).convertSRGBToLinear(), emissiveIntensity: 0.55, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.92 });
    // 飛行中的水球
    var b = this.b = new T.Group(); b.visible = false; o.scene.add(b);
    var core = this.core = new T.Mesh(this.gS, this.sMat()); core.scale.setScalar(0.24); core.material.uniforms.uA.value = 2.2; b.add(core);
    for (var i = 0; i < 6; i++) { var d = new T.Mesh(this.gDrop, this.mDrop); d.scale.setScalar(0.03 + (i % 3) * 0.012); b.add(d); d.userData.a = i; } this.up = new T.Vector3(0, 1, 0);
  }
  var P = StillField.prototype;
  P.sMat = function () { var T = this.THREE; return new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false, uniforms: { uT: { value: Math.random() * 20 }, uA: { value: 0 } }, vertexShader: SV, fragmentShader: SF }); };
  P.dMat = function (n) { var T = this.THREE; return new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uT: { value: Math.random() * 9 }, uA: { value: 0 }, uN: { value: n } }, vertexShader: DV, fragmentShader: DF }); };

  P.throw = function (from, c, R, dur, k, cb) {
    this.ball = { t: 0, a: from.clone(), c: { x: c.x, y: c.y, z: c.z }, R: R, dur: dur, k: k, cb: cb }; this.b.visible = true; this.b.position.copy(from);
  };
  P.open = function (q) {
    var T = this.THREE, g = new T.Group(), R = q.R, F, n = this.o.low ? 46 : 96, i; g.position.set(q.c.x, q.c.y, q.c.z); this.o.scene.add(g);
    var s = new T.Mesh(this.gS, this.sMat()), d = new T.Mesh(this.gD, this.dMat(1)); s.renderOrder = 20; d.position.y = 0.05; d.renderOrder = 13; g.add(s); g.add(d);
    var rings = [0.95, 1.9, 2.75].map(function (h, j) { var m = new T.Mesh(this.gD, this.dMat(0)); m.position.set(rnd(-0.6, 0.6), h, rnd(-0.6, 0.6)); m.renderOrder = 19; m.userData.r = Math.sqrt(R * R - h * h) * (0.62 - j * 0.1); g.add(m); return m; }, this);
    // 懸浮的水滴：均勻散在上半球內，幾乎不動
    var im = new T.InstancedMesh(this.gDrop, this.mDrop, n), dr = []; im.frustumCulled = false; im.renderOrder = 18;
    for (i = 0; i < n; i++) { var u = Math.pow(Math.random(), 0.4) * R * 0.93, th = Math.random() * PI * 2, ph = Math.acos(rnd(0.02, 0.98)); dr.push({ x: Math.sin(ph) * Math.cos(th) * u, y: Math.max(0.25, Math.cos(ph) * u), z: Math.sin(ph) * Math.sin(th) * u, s: rnd(0.02, 0.062), p: rnd(0, 6), v: 0 }); }
    g.add(im);
    F = { g: g, s: s, d: d, rings: rings, im: im, dr: dr, t: 0, q: q, R: R, zone: NS.SlowZones ? NS.SlowZones.add({ x: q.c.x, y: q.c.y, z: q.c.z, r: R, k: q.k }) : null }; this.fields.push(F);
    var fx = this.o.fx; if (fx) { fx.crown(q.c, R * 0.42, 1.9, { dur: 0.95, drops: 46 }); fx.ripple(q.c, R * 1.3, { dur: 1.5 }); }
    else if (this.o.vfx) { var P0 = new T.Vector3(q.c.x, q.c.y + 0.4, q.c.z); this.o.vfx.burst({ pos: P0, count: this.o.low ? 16 : 34, speed: [2, 5.5], life: [0.4, 0.9], size: [0.13, 0.02], color: [0xeaffff, 0x2f9cf0], up: 1.6, drag: 2.2 }); this.o.vfx.shockwave({ pos: new T.Vector3(q.c.x, q.c.y + 0.1, q.c.z), color: 0x5fd8ff, r0: 0.4, r1: R, dur: 0.6, opacity: 0.9 }); }
    if (q.cb) q.cb(F.zone);
  };
  P.kill = function (F) { if (F.zone) { NS.SlowZones.remove(F.zone); F.zone = null; } this.o.scene.remove(F.g); F.s.material.dispose(); F.d.material.dispose(); F.rings.forEach(function (m) { m.material.dispose(); }); if (F.im.dispose) F.im.dispose(); };
  P.clear = function () { var s = this; this.fields.forEach(function (F) { s.kill(F); }); this.fields = []; this.ball = null; this.b.visible = false; };

  P.update = function (dt) {
    var self = this, T = this.THREE, q = this.ball; this.t += dt;
    if (q) {                                                     // 水球拋物線飛向落點
      q.t += dt; var k = Math.min(1, q.t / FLY), a = q.a, c = q.c, h = 1.3 + Math.hypot(c.x - a.x, c.z - a.z) * 0.09; this.b.position.set(a.x + (c.x - a.x) * k, a.y + (c.y + 0.2 - a.y) * k + 4 * h * k * (1 - k), a.z + (c.z - a.z) * k);
      this.core.material.uniforms.uT.value += dt * 9; this.core.scale.setScalar(0.24 * (1 + 0.08 * Math.sin(q.t * 30)));
      this.b.children.forEach(function (d, i) { if (d === self.core) return; var g = q.t * 9 + d.userData.a * 1.05; d.position.set(Math.cos(g) * 0.33, Math.sin(g * 1.3) * 0.2, Math.sin(g) * 0.33); });
      if (this.o.fx) { if (Math.random() < dt * 45) this.o.fx.drops(this.b.position, 1, { r1: 0.12, speed: [0, 0.4], up: [-0.2, 0.6], size: [0.02, 0.055], life: 0.6 }); }
      else if (this.o.vfx && Math.random() < dt * 60) this.o.vfx.burst({ pos: this.b.position.clone(), count: 1, speed: [0, 0.3], life: [0.25, 0.45], size: [0.1, 0.02], color: [0xd8fbff, 0x2f8ae8], drag: 2 });
      if (k >= 1) { this.ball = null; this.b.visible = false; this.open(q); }
    }
    for (var i = this.fields.length - 1; i >= 0; i--) {
      var F = this.fields[i]; F.t += dt; var left = F.q.dur - F.t; if (left <= 0) { this.kill(F); this.fields.splice(i, 1); continue; }
      if (left < OUT * 0.45 && !F.rp && this.o.fx) { F.rp = 1; for (var z = 0; z < 3; z++) { var an = z * 2.1 + F.t; this.o.fx.ripple({ x: F.q.c.x + Math.cos(an) * F.R * 0.5, y: F.q.c.y, z: F.q.c.z + Math.sin(an) * F.R * 0.5 }, F.R * 0.45, { dur: 1.2, delay: z * 0.08, a: 0.8 }); } } var o = c01(left / OUT), a1 = es(F.t / IN), sc = F.R * Math.max(0.02, back(F.t / IN)); if (left < OUT * 0.5 && F.zone) { NS.SlowZones.remove(F.zone); F.zone = null; }
      F.s.scale.setScalar(sc * (1 + 0.05 * (1 - o))); F.s.material.uniforms.uT.value += dt; F.s.material.uniforms.uA.value = a1 * o; F.d.scale.setScalar(sc * 0.985); F.d.material.uniforms.uT.value += dt; F.d.material.uniforms.uA.value = a1 * o;
      F.rings.forEach(function (m) { m.scale.setScalar(m.userData.r * a1); m.material.uniforms.uT.value += dt; m.material.uniforms.uA.value = 0.55 * a1 * o; });
      var M = this._m || (this._m = new T.Matrix4()), fall = left < OUT;
      F.dr.forEach(function (d, j) {                             // 炸開時從中心飛到定位就停住；結束時一起落下
        if (fall) { d.v += 9 * dt; d.y = Math.max(0.03, d.y - d.v * dt); } var e = es((F.t - 0.08) / 0.55), s = d.s * e * (fall && d.y <= 0.04 ? 0.4 : 1), w2 = 1 + 0.12 * Math.sin(F.t * 1.1 + d.p);
        M.makeScale(s / Math.sqrt(w2), s * w2 * (fall ? 1.5 : 1), s / Math.sqrt(w2)); M.setPosition(d.x * e, 0.4 + (d.y - 0.4) * e + 0.012 * Math.sin(F.t * 0.8 + d.p), d.z * e); F.im.setMatrixAt(j, M);
      }); F.im.instanceMatrix.needsUpdate = true;
    }
  };
  NS.StillField = StillField;
})(window);
