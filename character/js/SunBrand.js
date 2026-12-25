/*!
 * SunBrand — 火元素特殊技能 2「炎陽鎖定」的特效；選目標、傷害、冷卻在 CharacterSkillSystem 的 type: "brand"
 *   鎖定：橘紅色雙層十字準星從外快速收縮到目標身上，同時一圈高溫熱浪讓背景扭曲；
 *   倒數：外圈火弧逐秒縮短、頭頂顯示數字，最後一秒準星收攏、中心凝成一顆小太陽；引爆：火柱與熱浪
 * 用法：
 *   var b = new MFChar.SunBrand({ THREE, scene, vfx, low, shake, hitStop, groundAt });
 *   b.lock(目標 { x, z, h, y?, down }, 法杖尖端 Vector3, 倒數秒數, 腳底高度函式(t), 引爆回呼(t), 目標先倒下的回呼(t))
 *   b.update(dt)   b.clear()   b.dispose()
 * 熱浪：直接畫到畫面時複製目前畫面做折射；經過後製（光暈）時不能複製，改用往上流動的熱氣紋路
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, E = NS.EarthCataclysm, F = NS.FireNova, PI = Math.PI; if (!E || !F) return;
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function es(x) { x = c01(x); return x * x * (3 - 2 * x); }
  function back(x) { x = c01(x); var y = x - 1, s = 1.9; return 1 + (s + 1) * y * y * y + s * y * y; }
  var HD = E.NOISE + F.SH.ramp;
  // 面向鏡頭的方片：uSz 半徑（公尺）；稍微往鏡頭移，不會被目標身體切到
  var BV = "uniform float uSz; varying vec2 vP; void main(){ vP = position.xy; vec4 e = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); e.xy += position.xy * uSz; gl_Position = projectionMatrix * e; }";
  /* 準星：uO 外層倍率、uI 內層倍率（收縮用）、uL 倒數剩餘 0～1、uP 每秒的脈動、uC 中心太陽 0～1 */
  var RF = HD + "uniform float uT, uA, uO, uI, uL, uP, uC, uHot; varying vec2 vP; float ln(float d, float w, float aa){ return 1.0 - smoothstep(w, w + aa, abs(d)); } vec2 rot(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }" +
    "void main(){ float aa = fwidth(vP.x) * 1.3; float ink = 0.0, glo = 0.0, h = 0.0; vec2 p = rot(vP, uT * 0.55) / uO; float r = length(p), ax = aa / uO; float th = atan(vP.x, vP.y) / 6.2831853; th = fract(th + 1.0);" +
    // 外層：火弧倒數圈＋四個往內的尖刺＋日珥
    " float on = step(th, uL); float arc = ln(r - 0.60, 0.020, ax) ; float thin = ln(r - 0.60, 0.004, ax); vec2 q = abs(p); float lg = max(q.x, q.y), sm = min(q.x, q.y); float sp = (1.0 - smoothstep(0.0, ax, sm - 0.055 * clamp((lg - 0.42) / 0.26, 0.0, 1.0))) * step(0.42, lg) * step(lg, 0.72);" +
    " vec2 d = p / max(r, 0.01); float n = fbm(d * 3.2 + vec2(uT * 0.6, -uT * 1.6)), n2 = fbm(d * 8.0 - uT * 1.8); float fl = 1.0 - (r - 0.62) / (0.02 + 0.26 * n * n2 * (1.0 + uP * 1.2 + uHot)); float cor = step(0.60, r) * smoothstep(0.0, 0.5, fl) * mix(0.25, 1.0, on);" +
    // 內層：反向旋轉的十字＋細環
    " vec2 k = rot(vP, -uT * 1.1 + 0.785) / uI; float ay = aa / uI, rk = length(k); vec2 u = abs(k); float l2 = max(u.x, u.y), s2 = min(u.x, u.y); float cr = ln(s2, 0.012, ay) * step(0.13, l2) * step(l2, 0.40); float ri = ln(rk - 0.29, 0.011, ay) * smoothstep(0.03, 0.05, s2 ); float tip = (1.0 - smoothstep(0.0, ay, s2 - 0.045 * clamp((0.44 - l2) / 0.10, 0.0, 1.0))) * step(0.34, l2) * step(l2, 0.44);" +
    " float outer = max(max(arc * on, thin * 0.7), sp), inner = max(max(cr, ri), tip); float line = max(outer, inner);" +
    // 中心太陽
    " float rs = length(vP), R = 0.17 * uC; float sn = fbm(vP * 14.0 / max(uC, 0.2) + uT * vec2(1.4, 2.0)); float sun = uC > 0.01 ? 1.0 - smoothstep(R * 0.86, R, rs + (sn - 0.5) * 0.03) : 0.0; float sg = uC > 0.01 ? exp(-max(rs - R, 0.0) * 11.0) * uC : 0.0;" +
    " float a = max(max(line, cor * 0.85), sun); float dk = max(ln(r - 0.60, 0.040, ax * 2.0) * mix(0.5, 1.0, on), max(ln(s2, 0.030, ay * 2.0) * step(0.11, l2) * step(l2, 0.43), ln(rk - 0.29, 0.028, ay * 2.0))) * 0.55;" +      // 深色描邊：淺色背景上也看得清楚
    " h = max(line * (0.33 + 0.20 * uP + 0.24 * uHot + 0.07 * inner), cor * clamp(fl * 0.42 + 0.08, 0.0, 0.7)); h = mix(h, 0.62 + sn * 0.45, sun); vec3 c = fire(clamp(h, 0.0, 1.0)); vec3 o = mix(vec3(0.16, 0.02, 0.01) * dk, c, a) + vec3(1.0, 0.42, 0.10) * sg * 0.75; float al = max(max(a, dk), sg * 0.4) * uA; if (al < 0.004) discard; gl_FragColor = vec4(o * uA, al); }";
  /* 熱浪：折射版（uG＝1 有畫面可用）與熱氣版 */
  var HF = HD + "uniform sampler2D uB; uniform vec2 uRes; uniform float uT, uK, uA, uG; varying vec2 vP; void main(){ float r = length(vP); if (r > 1.0 || uG < -0.5) discard; vec2 d = vP / max(r, 0.01); float ed = 1.0 - smoothstep(0.72, 1.0, r); float R = 0.10 + 0.85 * uK; float wv = exp(-pow((r - R) * 7.0, 2.0)); float n = fbm(vec2(vP.x * 5.0, vP.y * 4.0 - uT * 3.2)) - 0.5, n2 = fbm(vec2(vP.x * 9.0 + 5.0, vP.y * 7.0 - uT * 5.0)) - 0.5; float body = smoothstep(R + 0.05, R - 0.25, r) * 0.55;" +
    " if (uG > 0.5) { vec2 off = (d * wv * 0.050 + vec2(n, n2) * 0.050 * (body + wv)) * ed * uA; vec2 uv = gl_FragCoord.xy / uRes; vec3 c = vec3(texture2D(uB, uv - off).r, texture2D(uB, uv - off * 1.12).g, texture2D(uB, uv - off * 1.24).b); c += vec3(0.10, 0.018, -0.03) * wv * ed * uA; gl_FragColor = vec4(c, smoothstep(0.0, 0.10, ed)); return; }" +
    " float s = smoothstep(0.10, 0.28, abs(n + n2 * 0.6)) * (body + wv) * ed * uA; float a = (s * 0.22 + wv * ed * uA * 0.35); gl_FragColor = vec4(vec3(1.0, 0.52, 0.20) * a, a * 0.35); }";
  /* 法杖到目標的一道火線 */
  var LV = "uniform vec3 uA0, uB0; uniform float uW; varying vec2 vU; void main(){ vU = vec2(uv.x, uv.y * 2.0 - 1.0); vec4 a = viewMatrix * vec4(uA0, 1.0), b = viewMatrix * vec4(uB0, 1.0), p = mix(a, b, uv.x); vec3 t = normalize(b.xyz - a.xyz), n = normalize(cross(t, normalize(p.xyz))); p.xyz += n * vU.y * uW; gl_Position = projectionMatrix * p; }";
  var LF = HD + "uniform float uT, uK; varying vec2 vU; void main(){ float s = vU.x; float n = fbm(vec2(s * 9.0 - uT * 14.0, vU.y * 1.6)); float b = smoothstep(uK * 2.0 - 1.0, uK * 2.0 - 0.4, s) * step(s, uK * 2.6); float v = (1.0 - abs(vU.y)) * 1.3 - n * 0.8 - (1.0 - b) * 1.5; if (v <= 0.0) discard; float a = smoothstep(0.0, 0.2, v); gl_FragColor = vec4(fire(clamp(v * 0.9 + 0.15, 0.0, 1.0)) * a, a * 0.8); }";
  var NF = "uniform sampler2D uN; uniform float uD, uA, uP; varying vec2 vP; void main(){ vec2 uv = vP * 0.5 + 0.5; float m = texture2D(uN, vec2((uv.x + uD) / 5.0, uv.y)).r, o = texture2D(uN, vec2((uv.x + uD) / 5.0, uv.y)).g; float a = max(m, o) * uA; if (a < 0.01) discard; vec3 c = mix(vec3(0.20, 0.02, 0.01), mix(vec3(1.0, 0.46, 0.08), vec3(1.0, 0.95, 0.72), clamp(uv.y * 0.8 + uP * 0.6, 0.0, 1.0)), m); gl_FragColor = vec4(c * a, a); }";

  function SunBrand(o) { this.o = o; this.tm = { value: 0 }; this.cur = null; this.waves = []; this.g = new o.THREE.Group(); this.g.name = "SunBrand"; this.g.userData.mfFx = true; o.scene.add(this.g); }
  var P = SunBrand.prototype;
  P.build = function () {
    if (this.ret) return; var T = this.o.THREE, self = this, q = this.q = new T.PlaneGeometry(2, 2), G = this.g;
    function add(vs, fs, u, ord, test) { u.uT = self.tm; var m = new T.Mesh(q, E.glowMaterial(T, vs, fs, u)); m.material.depthTest = !!test; m.frustumCulled = false; m.renderOrder = ord; m.visible = false; G.add(m); return m; }
    var V = function (x) { return { value: x }; };
    this.ru = { uSz: V(1), uA: V(0), uO: V(1), uI: V(1), uL: V(1), uP: V(0), uC: V(0), uHot: V(0) }; this.ret = add(BV, RF, this.ru, 24);
    this.lu = { uA0: V(new T.Vector3()), uB0: V(new T.Vector3()), uW: V(0.09), uK: V(0) }; this.line = add(LV, LF, this.lu, 23, true);
    // 數字 1～5：r＝字、g＝描邊
    var cv = w.document.createElement("canvas"); cv.width = 640; cv.height = 128; var x = cv.getContext("2d"); x.fillStyle = "#000"; x.fillRect(0, 0, 640, 128); x.font = "900 104px system-ui,'Noto Sans TC',sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.lineJoin = "round"; x.globalCompositeOperation = "lighter";
    for (var i = 1; i <= 5; i++) { x.strokeStyle = "#0f0"; x.lineWidth = 18; x.strokeText(i, i * 128 - 64, 68); x.fillStyle = "#f0f"; x.fillText(i, i * 128 - 64, 68); }
    var tx = this.tx = new T.CanvasTexture(cv); tx.generateMipmaps = false; tx.minFilter = T.LinearFilter; this.nu = { uN: V(tx), uD: V(4), uA: V(0), uP: V(0), uSz: V(0.24) }; this.num = add(BV, NF, this.nu, 25);
    for (i = 0; i < 2; i++) this.waves.push(this.mkWave());
    this.nova = new F({ THREE: T, scene: this.o.scene, vfx: this.o.vfx, low: this.o.low, shake: this.o.shake, hitStop: this.o.hitStop, groundAt: this.o.groundAt });
  };
  P.mkWave = function () {
    var T = this.o.THREE, u = { uB: { value: null }, uRes: { value: new T.Vector2(1, 1) }, uT: this.tm, uK: { value: 0 }, uA: { value: 0 }, uG: { value: 0 }, uSz: { value: 1 } }, W = { on: false, u: u }, self = this;
    // 折射用一般混色（取樣的是已經算好的畫面），熱氣版用預乘混色：兩個材質，畫之前才知道用哪一個
    var A = W.a = new T.Mesh(this.q, new T.ShaderMaterial({ vertexShader: BV, fragmentShader: HF, uniforms: u, transparent: true, depthWrite: false, depthTest: false, toneMapped: false })), B = W.b = new T.Mesh(this.q, E.glowMaterial(T, BV, HF, { uB: u.uB, uRes: u.uRes, uT: this.tm, uK: u.uK, uA: u.uA, uG: { value: 0 }, uSz: u.uSz })); B.material.depthTest = false;
    u.uG.value = 1; [A, B].forEach(function (m) { m.frustumCulled = false; m.visible = false; self.g.add(m); }); A.renderOrder = 21; B.renderOrder = 22;
    A.onBeforeRender = function (r) {                              // 複製目前畫面（只有直接畫到畫布時）
      if (r.getRenderTarget()) { self.direct = false; u.uG.value = -1; return; } self.direct = true; u.uG.value = 1; var s = r.getDrawingBufferSize(self._s || (self._s = new T.Vector2())), t = self.buf;
      if (!t || t.image.width !== s.x || t.image.height !== s.y) { if (t) t.dispose(); t = self.buf = new T.DataTexture(null, s.x, s.y, T.RGBFormat); t.minFilter = t.magFilter = T.LinearFilter; t.generateMipmaps = false; }
      r.copyFramebufferToTexture(self._z || (self._z = new T.Vector2()), t); u.uB.value = t; u.uRes.value.set(s.x, s.y);
    };
    return W;
  };
  /** 熱浪扭曲：R 公尺、dur 秒 */
  P.heat = function (p, R, dur, a) {
    var W = this.waves.filter(function (x) { return !x.on; })[0] || this.waves[0]; W.on = true; W.t = 0; W.dur = dur; W.A = a; W.u.uSz.value = R; W.a.position.copy(p); W.b.position.copy(p); W.u.uK.value = 0; W.u.uA.value = 0;
  };

  P.lock = function (t, tip, dur, footY, onBoom, onLost) {
    this.build(); this.clear(); var T = this.o.THREE, h = t.h || 1.6, C = this.cur = { t: 0, dur: dur, tg: t, foot: footY, boom: onBoom, lost: onLost, p: new T.Vector3(), sz: Math.max(0.95, Math.min(2.4, h * 0.66)), tip: tip.clone(), sec: 6, end: 0 };
    this.place(C); this.lu.uA0.value.copy(tip); this.lu.uB0.value.copy(C.p); this.heat(C.p, C.sz * 1.9, 0.75, 1); this.nova.warm();
    if (this.o.vfx) this.o.vfx.burst({ pos: C.p.clone(), count: this.o.low ? 10 : 22, speed: [1.2, 3.4], life: [0.25, 0.55], size: [0.09, 0.015], color: [0xffe2a0, 0xff4a14], up: 0.6, drag: 2.6 });
  };
  P.place = function (C) { var y = C.foot(C.tg); C.fy = y; C.p.set(C.tg.x, y + (C.tg.h || 1.6) * 0.55, C.tg.z); };
  P.clear = function () { this.cur = null; if (!this.ret) return; this.ret.visible = this.num.visible = this.line.visible = false; };

  P.update = function (dt) {
    this.tm.value += dt; if (!this.ret) return; var C = this.cur, u = this.ru, self = this; this.nova.update(dt);
    this.waves.forEach(function (W) { if (!W.on) return; W.t += dt; var k = W.t / W.dur; if (k >= 1) { W.on = W.a.visible = W.b.visible = false; return; } W.a.visible = true; W.b.visible = self.direct === false; W.u.uK.value = 1 - Math.pow(1 - k, 2); W.u.uA.value = W.A * Math.min(1, k * 8) * (1 - k * k); });
    if (!C) return; C.t += dt; var t = C.t, left = C.dur - t;
    if (C.end) {                                                  // 目標先倒下：準星散開消失
      C.end += dt; var e = C.end / 0.35; u.uA.value = 1 - e; u.uO.value = 1 + e * 0.6; u.uI.value = 1 + e; this.num.visible = false; if (e >= 1) this.clear(); return;
    }
    if (C.tg.down || C.tg.gone) { C.end = 0.001; if (C.lost) C.lost(C.tg); return; }
    this.place(C); this.ret.position.copy(C.p); this.ret.visible = true; this.line.visible = t < 0.3; this.lu.uK.value = c01(t / 0.3); this.lu.uB0.value.copy(C.p);
    if (left <= 0) {                                              // 引爆
      var B = C.p.clone(), foot = { x: C.tg.x, y: C.fy, z: C.tg.z }, tg = C.tg, fn = C.boom, sz = C.sz; this.clear();
      this.heat(B, sz * 2.8, 0.85, 1.3); this.nova.fire(foot, Math.max(1.5, sz * 1.5), { preset: "orb5", cast: 0 });
      if (this.o.vfx) this.o.vfx.burst({ pos: B, count: this.o.low ? 22 : 54, speed: [3, 8], life: [0.35, 0.9], size: [0.14, 0.02], color: [0xfff0c0, 0xff3a10], up: 1.6, drag: 2.4 });
      if (fn) fn(tg, B); return;
    }
    // 雙層先後收縮：外層 3.4 倍、內層 5 倍 → 1 倍，稍微過頭再回彈
    var a = back(t / 0.34), b = back((t - 0.10) / 0.34), beat = 1 - c01((t % 1) / 0.35), hot = es((1.2 - left) / 1.2), col = es((0.55 - left) / 0.5);
    u.uA.value = Math.min(1, t * 9); u.uSz.value = C.sz; u.uO.value = Math.max(0.2, (3.4 - 2.4 * a) * (1 + 0.05 * beat) * (1 - 0.62 * col)); u.uI.value = Math.max(0.16, (t < 0.1 ? 5 : 5 - 4 * b) * (1 - 0.06 * beat) * (1 - 0.72 * col));
    u.uSz.value = C.sz * Math.max(1, u.uO.value * 0.95, u.uI.value * 0.6); var f = u.uSz.value / C.sz; u.uO.value /= f; u.uI.value /= f;       // 收縮中方片要夠大才不會切邊
    u.uL.value = left / C.dur; u.uP.value = t > 0.34 ? beat : 1; u.uHot.value = hot; u.uC.value = es((1.0 - left) / 0.8) * (1 + 0.12 * Math.sin(t * 40)) + 0.0001;
    var s = Math.ceil(left); if (s !== C.sec) { C.sec = s; if (s < C.dur && this.o.vfx) this.o.vfx.burst({ pos: C.p.clone(), count: this.o.low ? 4 : 8, speed: [0.6, 1.5], life: [0.3, 0.6], size: [0.08, 0.015], color: [0xffc060, 0xff3a10], up: 1.4, drag: 2 }); }
    this.num.visible = t > 0.3 && s >= 1 && s <= 5; this.num.position.set(C.p.x, C.p.y + C.sz * 0.98, C.p.z); this.nu.uD.value = s - 1; var fr = 1 - (left - (s - 1)); this.nu.uSz.value = 0.22 * (1 + 0.55 * (1 - c01(fr / 0.18))); this.nu.uA.value = Math.min(1, fr * 12); this.nu.uP.value = hot;
  };
  P.dispose = function () { this.clear(); if (this.nova) this.nova.dispose(); this.o.scene.remove(this.g); this.g.traverse(function (m) { if (m.material) m.material.dispose(); }); if (this.q) this.q.dispose(); if (this.tx) this.tx.dispose(); if (this.buf) this.buf.dispose(); };
  NS.SunBrand = SunBrand;
})(window);
