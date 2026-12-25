/*!
 * PhoenixRise — 火元素特殊技能 4「浴火涅槃」的特效；代價、解除負面、安全立足點、傳送在 CharacterSkillSystem 的 type: "phoenix"
 *   原地：背後展開火鳳凰（燃燒的長飛羽、鳳首與冠羽、五條帶鳳眼翎的長尾羽）→ 雙翼往前合攏包住全身 → 全身轉為金焰、由上往下化成灰燼散去，周身火焰炸開
 *   安全點：火柱竄起，灰燼由下往上重新凝成角色，鳳凰展翅、離身升空後散去
 * 用法：
 *   var f = new MFChar.PhoenixRise({ THREE, scene, vfx, player, renderer, low, shake, groundAt, blast(pos, R) });
 *   f.start(起點, 面向, { wrap, gone, rise })   f.boom(起點, 半徑)   f.land(終點, 面向)   f.stop()   f.warm()   f.update(dt)
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, E = NS.EarthCataclysm, F = NS.FireNova, D = NS.FireDash, PI = Math.PI; if (!E || !F || !D) return;
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function es(x) { x = c01(x); return x * x * (3 - 2 * x); }
  var HD = E.NOISE + F.SH.ramp + "vec3 gold(float h){ vec3 c = mix(vec3(0.80, 0.16, 0.02), vec3(1.0, 0.58, 0.10), smoothstep(0.0, 0.4, h)); c = mix(c, vec3(1.0, 0.84, 0.36), smoothstep(0.35, 0.68, h)); return mix(c, vec3(1.0, 0.98, 0.86), smoothstep(0.68, 1.0, h)); } ";
  /* 火鳳凰的羽毛：aF＝（沿翼骨位置 0～1, 層 0 飛羽／1 中覆羽／2 小覆羽, 左右 ±1, 種子）；uW 0＝展翅、1＝合攏包住身體；uLift 升空高度 */
  var WV = "attribute vec4 aF; uniform float uT, uW, uG, uLift; varying vec2 vU; varying float vS, vL, vA1; const float PI = 3.14159265; vec3 openP(float s, float l, float t, float sd){ float fl = sin(uT * 6.0 - s * 1.8); float ex = pow(s, 0.85); vec3 a = vec3(0.08 + 0.98 * ex, 0.86 + 0.60 * sin(s * 2.15) + fl * 0.13 * s, -0.20 - 0.22 * s + l * 0.03);" +
    " float ph = mix(-1.62, 0.55, pow(s, 1.25)) + fl * 0.10 + (sd - 0.5) * 0.10; float L = mix(0.55, 1.42, smoothstep(0.0, 0.85, s)) * (1.0 - 0.34 * l) * (0.92 + 0.16 * sd); vec3 d = vec3(cos(ph), sin(ph), -0.16); vec3 p = a + d * L * t; p.y -= 0.16 * t * t * L; p += vec3(d.y, -d.x, 0.35) * sin(uT * 5.0 + sd * 20.0 - t * 4.0) * 0.045 * t; return p; }" +
    " vec3 wrapP(float s, float l, float t, float sd){ float th = PI - 0.10 - s * 3.25 - t * 0.55; float y = 1.32 + 0.10 * sin(s * PI) - l * 0.20 - t * (1.22 - 0.30 * l) * (0.92 + 0.10 * sd); float r = (0.41 + 0.03 * s - 0.02 * l) * (0.16 + 0.96 * sin(clamp(t * 1.02 + 0.10 + l * 0.16, 0.0, 1.0) * 2.55)); return vec3(sin(th) * r, y, cos(th) * r); }" +
    " vec3 at(float t){ vec3 p = mix(openP(aF.x, aF.y, t, aF.w), wrapP(aF.x, aF.y, t, aF.w), uW); p.x *= aF.z; return mix(vec3(0.05 * aF.z, 0.74, -0.16), p, uG); }" +
    " void main(){ float t = uv.y; vU = vec2(uv.x * 2.0 - 1.0, t); vS = aF.w; vL = aF.y; vA1 = aF.x; vec3 p = at(t), q = at(t + 0.04) - at(t - 0.04); vec3 nr = mix(vec3(0.0, 0.0, 1.0), normalize(vec3(p.x, 0.0, p.z) + 0.0001), uW); vec3 sd = normalize(cross(q, nr)); float w = mix(0.105, 0.135, aF.x) * (1.0 - 0.10 * aF.y) * sin(PI * pow(clamp(t * 0.93 + 0.07, 0.0, 1.0), 0.62)) * mix(1.0, 1.25, uW) + 0.012; p += sd * vU.x * w * 1.5; p.y += uLift; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }";
  // 羽毛本身就是火：羽軸白金、羽枝是往羽尖流的火絲、邊緣咬碎、羽尖化成火舌
  var FE = "vec4 plume(vec2 q, float sd, float l, float x, float tm){ float y = q.y, ax = abs(q.x); float n = fbm(vec2(q.x * 1.7 + sd * 31.0, y * 3.2 - tm * 2.6)), n2 = fbm(vec2(q.x * 5.0 - sd * 17.0, y * 9.0 - tm * 5.0)); float bar = 0.5 + 0.5 * sin((y * 13.0 - ax * 3.2 - tm * 1.2) * 6.2831853 * 0.5 + sd * 9.0); float body = 0.68 - ax - (n - 0.42) * (0.45 + 1.0 * y) - bar * 0.10 * ax - smoothstep(0.62, 1.0, y) * (0.12 + n2 * 0.75) - x * (1.4 + n) * 0.9; if (body <= 0.0) return vec4(0.0);" +
    " float quill = (1.0 - smoothstep(0.03, 0.13, ax)) * (1.0 - smoothstep(0.80, 0.98, y)); float h = clamp(0.06 + body * 0.85 + quill * 0.46 + (n2 - 0.45) * 0.55 + bar * 0.08 - y * 0.10 + l * 0.05, 0.0, 1.0); float a = smoothstep(0.0, 0.16, body); return vec4(h, a, quill, body); }";
  var WF = HD + FE + "uniform float uT, uA, uX; varying vec2 vU; varying float vS, vL, vA1; void main(){ vec4 f = plume(vec2(vU.x, vU.y), vS, vL, uX, uT); if (f.y <= 0.0) discard; float a = f.y * uA; vec3 c = mix(fire(f.x), gold(f.x), 0.35 + 0.4 * f.z) * (0.92 + 0.16 * f.x); gl_FragColor = vec4(c * a, a * mix(0.93, 0.70, f.x)); }";
  /* 長尾羽：五條從腰後流下的火帶，末端是鳳眼翎；aF＝（第幾條 −1～1, 長度, 相位, −） */
  var TV = "attribute vec4 aF; uniform float uT, uW, uG, uLift; varying vec2 vU; varying float vS; vec3 at(float t){ float k = aF.x, L = aF.y; float w = sin(uT * 3.4 + aF.z - t * 5.0) * 0.16 * t, w2 = cos(uT * 2.6 + aF.z * 1.7 - t * 4.0) * 0.12 * t; vec3 o = vec3(k * (0.05 + 0.62 * t) + w, 0.62 - 0.42 * t * L + 0.42 * t * t * L * (1.0 - 0.5 * abs(k)) + w2, -0.20 - 1.15 * t * L); float th = 3.1416 + k * 2.2 + t * 3.0; vec3 c = vec3(sin(th) * 0.50, 0.55 - 0.45 * t, cos(th) * 0.50); return mix(vec3(0.0, 0.62, -0.15), mix(o, c, uW), uG); }" +
    " void main(){ float t = uv.y; vU = vec2(uv.x * 2.0 - 1.0, t); vS = aF.z; vec3 p = at(t); vec3 q = at(t + 0.03) - at(t - 0.03); p.y += uLift; vec4 m = modelViewMatrix * vec4(p, 1.0); vec3 tv = normalize((modelViewMatrix * vec4(q, 0.0)).xyz + 0.00001), n = normalize(cross(tv, normalize(m.xyz))); float w = 0.040 + 0.030 * t + 0.115 * exp(-pow((t - 0.86) * 8.0, 2.0)); m.xyz += n * vU.x * w * 1.35; gl_Position = projectionMatrix * m; }";
  var TF = HD + "uniform float uT, uA, uX, uW; varying vec2 vU; varying float vS; void main(){ float t = vU.y, ax = abs(vU.x); float n = fbm(vec2(vU.x * 1.6 + vS, t * 7.0 - uT * 3.0)), n2 = fbm(vec2(vU.x * 4.0, t * 19.0 - uT * 6.0 + vS)); float b = 0.74 - ax - (n - 0.42) * 0.85 - smoothstep(0.93, 1.0, t) * (0.3 + n2) - uX * (1.3 + n) - uW * 1.5; if (b <= 0.0) discard; float e = length(vec2(vU.x * 0.9, (t - 0.86) * 9.0)); float eye = (1.0 - smoothstep(0.16, 0.26, e)); float er = 1.0 - smoothstep(0.05, 0.13, abs(e - 0.46)); float h = clamp(b * 0.95 + (n2 - 0.45) * 0.5 + (1.0 - smoothstep(0.03, 0.16, ax)) * 0.30 + er * 0.45, 0.0, 1.0); vec3 c = mix(fire(h), gold(h), 0.45); c = mix(c, vec3(0.62, 0.05, 0.02), eye * 0.85); float a = smoothstep(0.0, 0.18, b) * uA * smoothstep(0.0, 0.08, t); gl_FragColor = vec4(c * a, a * mix(0.93, 0.68, h)); }";
  /* 鳳首：面向鏡頭的側影，S 形頸、喙、三根冠羽，火焰填色；uO 0～1 由下往上長出來 */
  var HV = "uniform float uLift, uG; varying vec2 vP; void main(){ vP = position.xy; vec4 e = modelViewMatrix * vec4(0.0, 1.06 + uLift, -0.16, 1.0); e.xy += position.xy * vec2(0.62, 0.62) * (0.4 + 0.6 * uG) + vec2(0.0, 0.34 * uG); gl_Position = projectionMatrix * e; }";
  var HF2 = HD + "uniform float uT, uA, uX, uO; varying vec2 vP; float seg(vec2 p, vec2 a, vec2 b, float r1, float r2){ vec2 q = p - a, d = b - a; float h = clamp(dot(q, d) / dot(d, d), 0.0, 1.0); return length(q - d * h) - mix(r1, r2, h); } float sm(float a, float b, float k){ float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }" +
    " void main(){ float n = fbm(vP * 3.4 + vec2(0.0, -uT * 2.4)), n2 = fbm(vP * 8.0 + vec2(2.0, -uT * 4.0)); vec2 p = vP + vec2((n - 0.45) * 0.10, (n2 - 0.45) * 0.07) * (0.4 + smoothstep(0.35, -0.9, vP.y)); p.x += 0.03 * sin(uT * 3.0);" +
    " float d = seg(p, vec2(0.0, -0.98), vec2(-0.13, -0.50), 0.42, 0.17); d = sm(d, seg(p, vec2(-0.13, -0.52), vec2(-0.10, -0.14), 0.16, 0.105), 0.12); d = sm(d, seg(p, vec2(-0.10, -0.14), vec2(0.07, 0.14), 0.105, 0.10), 0.08); d = sm(d, length((p - vec2(0.13, 0.20)) * vec2(0.88, 1.0)) - 0.135, 0.06); float bk = seg(p, vec2(0.22, 0.20), vec2(0.43, 0.10), 0.075, 0.004); d = sm(d, bk, 0.02);" +
    " float w = sin(uT * 4.0) * 0.03; float c1 = min(min(seg(p, vec2(0.06, 0.28), vec2(-0.16, 0.56 + w), 0.045, 0.02), seg(p, vec2(-0.16, 0.56 + w), vec2(-0.40, 0.70 + w), 0.02, 0.045)), min(seg(p, vec2(0.02, 0.24), vec2(-0.27, 0.36 - w), 0.045, 0.018), seg(p, vec2(-0.27, 0.36 - w), vec2(-0.55, 0.38 - w), 0.018, 0.042))); c1 = min(c1, min(seg(p, vec2(0.12, 0.30), vec2(0.02, 0.66), 0.04, 0.02), seg(p, vec2(0.02, 0.66), vec2(-0.12, 0.90 + w), 0.02, 0.045))); d = min(d, c1);" +
    " float b = -d + 0.012 - (n2 - 0.45) * 0.07 - uX * (0.25 + n * 0.35) - smoothstep(uO * 2.4 - 1.5, uO * 2.4 - 1.0, vP.y) * 0.6; b -= smoothstep(-0.80, -1.0, vP.y) * 0.45; float gl = exp(-max(-b, 0.0) * 13.0) * 0.30 * uO * (1.0 - uX); if (b <= 0.0 && gl < 0.01) discard; float h = clamp(0.14 + b * 2.7 + (n - 0.45) * 1.1 + (n2 - 0.45) * 0.4, 0.0, 0.92); h = mix(h, 0.95, 1.0 - smoothstep(0.0, 0.03, bk)); vec3 c = mix(fire(h), gold(h), 0.45); float ey = 1.0 - smoothstep(0.022, 0.034, length(p - vec2(0.17, 0.225))); c = mix(c, vec3(0.30, 0.02, 0.01), ey); float a = smoothstep(0.0, 0.05, b); gl_FragColor = vec4((c * a + vec3(1.0, 0.40, 0.08) * gl * (1.0 - a)) * uA, max(a * mix(0.93, 0.72, h), gl * 0.4) * uA); }";
  /* 身體：金焰覆蓋（uC）＋化灰（uX 由上往下／uUp＝1 由下往上凝成） */
  var BF = HD + "uniform float uFT, uFA, uX, uUp, uBase; varying vec3 vWp, vWn, vWv; varying float vB; void main(){ if (uFA < 0.005) discard; float f = 1.0 - abs(dot(normalize(vWn), normalize(vWv))); float n = fbm(vWp.xy * 6.0 + vec2(vWp.z * 5.0, -uFT * 3.0)), n2 = fbm(vWp.xy * 19.0 + vWp.zy * 13.0); float y = clamp((vWp.y - uBase) / 1.15, 0.0, 1.0); float th = mix(1.0 - y, y, uUp); float d = th + (n2 - 0.5) * 0.45 + (n - 0.5) * 0.3 - uX * 1.7 + 0.35; if (uX > 0.001 && d <= 0.0) discard; float em = uX > 0.001 ? 1.0 - smoothstep(0.0, 0.16, d) : 0.0; float ch = uX > 0.001 ? 1.0 - smoothstep(0.10, 0.5, d) : 0.0; float h = clamp(0.10 + n * 0.70 + f * 0.25, 0.0, 1.0); vec3 c = mix(gold(h), vec3(0.10, 0.075, 0.07) + 0.10 * n2, ch * (1.0 - uUp) * 0.85); c = mix(c, gold(0.85), em); gl_FragColor = vec4(c * uFA, uFA); }";

  function PhoenixRise(o) { this.o = o; this.tm = { value: 0 }; this.on = false; this.g = new o.THREE.Group(); this.g.name = "PhoenixRise"; this.g.userData.mfFx = true; o.scene.add(this.g); this.hid = []; this.bodyU = { uFT: this.tm, uFA: { value: 0 }, uX: { value: 0 }, uUp: { value: 0 }, uBase: { value: 0 }, uOut: { value: 0.012 }, uDrag: { value: 0 }, uOff: { value: new o.THREE.Vector3() }, uDir: { value: new o.THREE.Vector3(0, 0, 1) } }; }
  var P = PhoenixRise.prototype;
  P.build = function () {
    var T = this.o.THREE, self = this;
    if (!this.wings) {
      var low = this.o.low, V = function (x) { return { value: x }; }; this.wu = { uT: this.tm, uW: V(0), uG: V(0), uA: V(0), uX: V(0), uLift: V(0), uO: V(0) }; this.wings = [];
      function add(geo, vs, fs, ord) { var m = new T.Mesh(geo, E.glowMaterial(T, vs, fs, self.wu)); m.frustumCulled = false; m.renderOrder = ord; m.visible = false; self.g.add(m); self.wings.push(m); }
      function inst(seg, L) { var q = new T.PlaneGeometry(1, 1, 2, seg), g = new T.InstancedBufferGeometry(); g.index = q.index; g.setAttribute("position", q.attributes.position); g.setAttribute("uv", q.attributes.uv); g.setAttribute("aF", new T.InstancedBufferAttribute(new Float32Array(L), 4)); g.instanceCount = L.length / 4; return g; }
      var L = [], N = low ? [11, 8, 6] : [15, 12, 9], l, i, k = 0; for (l = 0; l < 3; l++) for (i = 0; i < N[l]; i++) [-1, 1].forEach(function (sd) { L.push((i + 0.3 * l) / (N[l] - 0.4), l, sd, (k++ * 0.618) % 1); });      // 飛羽在下、覆羽在上
      var TL = []; [-1, -0.5, 0, 0.5, 1].forEach(function (x, n) { TL.push(x, 1.25 - Math.abs(x) * 0.3, n * 1.9, 0); });
      add(inst(16, TL), TV, TF, 19); add(new T.PlaneGeometry(2, 2), HV, HF2, 20); add(inst(8, L), WV, WF, 21);
      this.nova = new F({ THREE: T, scene: this.o.scene, vfx: this.o.vfx, low: this.o.low, shake: this.o.shake, groundAt: this.o.groundAt });
    }
    var rig = this.o.player.rig; if (!rig || this.rig === rig) return; this.drop(); this.rig = rig; this.body = D.layer(T, rig, this.o.renderer, D.BODY_VS, BF, this.bodyU, 14);
  };
  P.drop = function () { (this.body || []).forEach(function (q) { if (q.parent) q.parent.remove(q); q.material.dispose(); }); this.body = []; this.rig = null; };
  P.warm = function () { var rig = this.o.player.rig; if (!rig || this.on || this.warmRig === rig) return; this.warmRig = rig; this.build(); this.wN = 3; this.body.concat(this.wings).forEach(function (m) { m.visible = true; }); this.nova.warm(); };
  /** 真正的身體、法杖、配件一起藏起來／恢復 */
  P.hide = function (on) {
    if (on && !this.hid.length) { var L = this.hid; this.o.player.object.traverse(function (m) { if ((m.isMesh || m.isSprite || m.isPoints) && m.visible && !m.userData.fireSkin && !m.userData.waterSkin) { L.push(m); m.visible = false; } }); }
    else if (!on) { this.hid.forEach(function (m) { m.visible = true; }); this.hid = []; }
  };
  P.start = function (pos, yaw, T0) { this.stop(); this.build(); this.on = true; this.t = 0; this.T = T0; this.pos = { x: pos.x, y: pos.y, z: pos.z }; this.yaw = yaw; this.at2 = null; this.k = 0; this.bodyU.uUp.value = 0; };
  P.stop = function () { this.on = false; this.hide(false); if (this.wings) this.wings.concat(this.body).forEach(function (m) { m.visible = false; }); };
  P.boom = function (pos, R) {
    var T = this.o.THREE, v = this.o.vfx, c = new T.Vector3(pos.x, pos.y + 0.55, pos.z); if (this.o.blast) this.o.blast(pos, R); if (!v) return;
    v.burst({ pos: c, count: this.o.low ? 16 : 40, speed: [0.5, 2.4], life: [0.7, 1.5], size: [0.10, 0.03], color: [0x6a5a54, 0x2a2220], up: 1.3, drag: 1.4, alpha: 0.9 });        // 灰燼
    v.burst({ pos: c, count: this.o.low ? 14 : 34, speed: [0.8, 3], life: [0.5, 1.1], size: [0.09, 0.012], color: [0xfff0b0, 0xff8a1e], up: 1.8, drag: 1.7 });
  };
  P.land = function (pos, yaw) {
    var T = this.o.THREE, v = this.o.vfx, c = new T.Vector3(pos.x, pos.y + 0.6, pos.z), a = this.pos, i; this.at2 = { x: pos.x, y: pos.y, z: pos.z }; this.yaw = yaw; this.tl = this.t;
    if (v) { var n = this.o.low ? 6 : 12; for (i = 1; i < n; i++) { var k = i / n; v.burst({ pos: new T.Vector3(a.x + (pos.x - a.x) * k, a.y + (pos.y - a.y) * k + 0.6 + Math.sin(k * PI) * 0.8, a.z + (pos.z - a.z) * k), count: 2, speed: [0.1, 0.5], life: [0.35, 0.8], size: [0.09, 0.012], color: [0xffe9a0, 0xff7a1e], up: 0.4, drag: 2 }); } }
    this.nova.fire(pos, 1.15, { preset: "orb4", cast: 0 }); if (v) for (i = 0; i < 2; i++) v.converge({ to: c, count: this.o.low ? 8 : 18, radius: 1 + i * 0.5, life: [0.25, 0.5], size: [0.09, 0.02], color: [0xffe9a0, 0xb0461a] });
  };
  P.update = function (dt) {
    this.tm.value += dt; if (this.nova) this.nova.update(dt); var self = this;
    if (this.wN && !--this.wN && !this.on) this.body.concat(this.wings).forEach(function (m) { m.visible = false; });
    if (!this.on) return; this.t += dt; var t = this.t, T = this.T, B = this.bodyU, W = this.wu, t1 = T.wrap, t2 = t1 + T.gone, p, k; if (this.o.player.rig !== this.rig) return this.stop();
    if (t < t2) {                                                 // 張翼 → 合攏 → 化灰
      p = this.pos; W.uG.value = es(t / (t1 * 0.4)); W.uW.value = es((t - t1 * 0.35) / (t1 * 0.6)); W.uA.value = 1; W.uLift.value = 0; W.uO.value = es((t - t1 * 0.05) / (t1 * 0.4)) * (1 - es((t - t1 * 0.5) / (t1 * 0.35))); W.uX.value = es((t - t1) / (T.gone * 0.95)); B.uBase.value = p.y; B.uFA.value = es((t - t1 * 0.25) / (t1 * 0.45)); B.uX.value = c01((t - t1) / (T.gone * 0.9)); if (t > t1 * 0.75) this.hide(true);
    } else if (this.at2) {                                        // 重新凝聚
      k = t - this.tl; p = this.at2; B.uBase.value = p.y; B.uUp.value = 1; B.uX.value = 1 - c01(k / (T.rise * 0.7)); if (B.uX.value <= 0) B.uX.value = 0; if (k > T.rise * 0.72) this.hide(false); B.uFA.value = 1 - es((k - T.rise * 0.72) / 0.35);
      W.uG.value = es(k / 0.12); W.uW.value = 1 - es((k - T.rise * 0.35) / 0.32); W.uO.value = es((k - T.rise * 0.45) / 0.28); W.uX.value = es((k - T.rise - 0.40) / 0.65); W.uLift.value = 1.9 * Math.pow(c01((k - T.rise - 0.10) / 0.95), 1.8); W.uA.value = es((k - 0.05) / 0.12); if (k > T.rise + 1.1) return this.stop();
    } else p = this.pos;
    var C = this.o.player.controller, live = false;      // 鳳凰升空時留在重生點，不跟著角色跑
    this.wings.forEach(function (m) { m.visible = W.uX.value < 0.99; m.position.set(p.x, p.y, p.z); m.rotation.y = live ? C.yaw : self.yaw; }); this.body.forEach(function (m) { m.visible = B.uFA.value > 0.01 && B.uX.value < 0.995; });
  };
  P.dispose = function () { this.stop(); this.drop(); if (this.nova) this.nova.dispose(); this.o.scene.remove(this.g); this.g.traverse(function (m) { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); };
  NS.PhoenixRise = PhoenixRise;
})(window);
