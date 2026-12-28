/*!
 * WindFX — 風元素五種特殊技能共用的特效零件
 *   cast(秒數)            聚風起手：兩道絲帶從腳邊繞身往上，匯到法杖尖端，落葉跟著捲起
 *   gust(pos, R, 力道)    陣風：落葉與塵土往外吹、附近的草往外倒、斗篷揚起
 *   leaves(pos, n, opt)   立體落葉：翻飛、受風與重力飄落
 *   sound(種類, pos)      單次風聲：cast 起手、gust 陣風、lift 上升
 *   rush(力道)            高速移動：畫面邊緣速度線＋鏡頭視野拉寬，每幀呼叫，停止呼叫就恢復（系統設定「減少動態效果」時不做）
 *   wake(id, pos, 力道, 大) 移動風痕：跟在身後的細風絲，每幀呼叫；站著不動就看不到（大＝true：拉近、飛行用）
 *   ghost()               身後的青白殘影（沿 wake("me") 走過的路），每幀呼叫，停止呼叫就淡出
 *   hum(key, 音量, 音高)  持續風聲：每幀呼叫，停止呼叫就淡出
 * 草：WindFX.G＝{ x, y: 半徑, z, w: 力道 }，草的著色器（浮空群島、3D 學院）讀這份，用 WindFX.BEND 這段程式
 * 斗篷：WindFX.cloak＝0～1.2，Cloak.js 取它和跑步飄動的較大值
 * 用法：var fx = new MFChar.WindFX({ THREE, scene, vfx, low, tip(out), center(), groundAt }); 每幀 fx.update(dt)
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, PI = Math.PI;
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function es(x) { x = c01(x); return x * x * (3 - 2 * x); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  var COL = "const vec3 TEAL = vec3(0.10, 0.74, 0.62); const vec3 MIST = vec3(0.93, 1.0, 0.98); const vec3 DEEP = vec3(0.02, 0.36, 0.38);";
  var BV = "attribute vec3 aQ; uniform vec3 uC, uTip; uniform float uT; varying vec3 vQ; vec3 H(float u, float s){ float a = s * 2.0944 + u * 8.6 - uT * 6.4; float r = mix(0.66, 0.04, smoothstep(0.30, 1.0, u)) * (0.72 + 0.28 * sin(u * 3.14159)); vec3 b = mix(uC, uTip, smoothstep(0.45, 1.0, u)); b.y = mix(uC.y + 0.05, uTip.y, pow(u, 1.3)); return b + vec3(cos(a) * r, 0.03 * sin(uT * 7.0 + u * 9.0), sin(a) * r); }" +
    " void main(){ vQ = aQ; vec3 p = H(aQ.x, aQ.z), q = H(min(aQ.x + 0.02, 1.0), aQ.z), o = H(max(aQ.x - 0.02, 0.0), aQ.z); vec3 n = normalize(cross(q - o, cameraPosition - p) + vec3(0.00001)); float wd = 0.060 * (0.35 + 0.65 * sin(3.14159 * clamp(aQ.x * 1.05, 0.0, 1.0))); gl_Position = projectionMatrix * viewMatrix * vec4(p + n * aQ.y * wd, 1.0); }";
  var BF = COL + "uniform float uT, uK, uA; varying vec3 vQ; void main(){ float u = vQ.x, v = abs(vQ.y), head = uK * 1.45; if (u > head) discard; float tail = smoothstep(head - 1.0, head - 0.3, u); float n = fbm(vec2(u * 8.0 - uT * 5.0, vQ.y * 1.2 + vQ.z * 5.0)), n2 = fbm(vec2(u * 20.0 - uT * 9.0, vQ.y * 2.2 + vQ.z * 9.0)); float a = (1.0 - smoothstep(0.35, 1.0, v + (n - 0.5) * 0.7)) * (0.35 + 0.85 * smoothstep(0.35, 0.6, n2)) * tail * uA; if (a < 0.01) discard; a = min(a, 1.0); gl_FragColor = vec4(mix(mix(DEEP, TEAL, 0.5 + n), MIST, clamp(smoothstep(0.42, 0.66, n2) * 0.8 + (1.0 - v) * 0.2, 0.0, 1.0)) * a, a * 0.82); }";

  function WindFX(o) { this.o = o; this.tm = { value: 0 }; this.g = new o.THREE.Group(); this.g.name = "WindFX"; this.g.userData.mfFx = true; o.scene.add(this.g); this.hs = {}; this.gu = null; }
  WindFX.G = { x: 0, y: 1, z: 0, w: 0 }; WindFX.cloak = 0;
  /** 草著色器片段：wx＝世界座標、hh＝離根部高度（公尺）；算出要加到世界方向的位移 mfB */
  WindFX.BEND = "vec2 mfd = wx.xz - uGust.xz; float mfl = length(mfd) + 0.001, mfk = uGust.w * (1.0 - smoothstep(uGust.y * 0.55, uGust.y, mfl)) * hh; vec2 mfB = mfd / mfl * mfk * (0.85 + 0.25 * sin(uGust.w * 9.0 + mfl * 2.4 + wx.x * 3.0));";
  var P = WindFX.prototype;

  P.cast = function (dur) {
    var T = this.o.THREE, E = NS.EarthCataclysm; if (!E) return;
    if (!this.cs) { var n = 44, S = this.o.low ? 2 : 3, pos = [], idx = [], g = new T.BufferGeometry(), s, i; for (s = 0; s < S; s++) for (i = 0; i <= n; i++) { var b = pos.length / 3; pos.push(i / n, -1, s * 3 / S, i / n, 1, s * 3 / S); if (i < n) idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("aQ", new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); var u = { uT: this.tm, uC: { value: new T.Vector3() }, uTip: { value: new T.Vector3() }, uK: { value: 0 }, uA: { value: 0 } }; this.cs = { u: u, m: new T.Mesh(g, E.glowMaterial(T, BV, E.NOISE + BF, u)) }; this.cs.m.frustumCulled = false; this.cs.m.renderOrder = 18; this.g.add(this.cs.m); }
    var c = this.o.center(); this.cs.on = true; this.cs.t = 0; this.cs.dur = Math.max(0.3, dur || 0.6); this.cs.m.visible = true; this.leaves({ x: c.x, y: c.y + 0.08, z: c.z }, 7, { r0: 0.35, r1: 0.7, speed: [0.1, 0.5], up: [1.0, 2.2], spin: 3.2 }); this.pulse(c, 2.2, 0.35, 0.55); this.sound("cast");
  };
  /** 草與斗篷的陣風：同時只有一個中心，力道大的優先 */
  P.pulse = function (p, R, k, dur) { var G = this.gu; if (G && G.k * (1 - G.t / G.dur) > k * 1.2) return; this.gu = { x: p.x, z: p.z, R: R, k: k, t: 0, dur: dur || 1 }; };
  P.gust = function (p, R, k) {
    k = k == null ? 1 : k; var T = this.o.THREE, v = this.o.vfx; this.pulse(p, R * 1.35, k, 1.1 + R * 0.08); this.leaves({ x: p.x, y: p.y + 0.1, z: p.z }, Math.round(6 + R * 4), { r0: R * 0.1, r1: R * 0.5, speed: [1.2 + R * 0.4, 2.4 + R * 0.8], up: [0.8, 2.4], spin: 1.2 });
    if (v) v.burst({ pos: new T.Vector3(p.x, p.y + 0.12, p.z), count: Math.round((this.o.low ? 6 : 14) * (0.6 + R * 0.12)), speed: [R * 0.5, R * 1.1], life: [0.6, 1.2], size: [0.16, 0.55], color: [0xe9efe0, 0xb9b79a], up: 0.35, drag: 2.6, alpha: 0.32 }); this.sound("gust", p, Math.min(1, 0.45 + R * 0.1));
  };
  /** opt：r0/r1 起始半徑、speed 往外、up 往上、spin 繞著中心轉的速度、life */
  P.leaves = function (p, n, opt) {
    opt = opt || {}; var T = this.o.THREE, i, q, a, r, s, sp = opt.speed || [0.4, 1.4], up = opt.up || [0.8, 2];
    if (!this.lv) {
      var N = this.N = this.o.low ? 36 : 90, sh = new T.Shape(); sh.moveTo(0, -0.5); sh.quadraticCurveTo(0.34, -0.1, 0, 0.5); sh.quadraticCurveTo(-0.34, -0.1, 0, -0.5); var g = new T.ShapeGeometry(sh, 5), A = g.attributes.position; for (i = 0; i < A.count; i++) A.setZ(i, Math.abs(A.getX(i)) * 0.45 - A.getY(i) * A.getY(i) * 0.35); g.computeVertexNormals();
      this.lm = new T.InstancedMesh(g, new T.MeshStandardMaterial({ color: 0xffffff, side: T.DoubleSide, roughness: 0.75, emissive: new T.Color(0x24502a).convertSRGBToLinear(), emissiveIntensity: 0.3 }), N); this.lm.frustumCulled = false; this.lm.instanceMatrix.setUsage(T.DynamicDrawUsage); this.g.add(this.lm); this.lv = []; this.lI = 0; var c = new T.Color(); this._m = new T.Matrix4(); this._q = new T.Quaternion(); this._s = new T.Vector3(); this._e = new T.Euler(); this._p = new T.Vector3();
      for (i = 0; i < N; i++) { this.lv.push({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }); this.lm.setColorAt(i, c.set([0x57c46a, 0x8fdc6b, 0xc6d86a, 0x3fa866, 0xe8c85a, 0xf0b8c8][i % 6]).convertSRGBToLinear()); this.lm.setMatrixAt(i, this._m.makeScale(1e-4, 1e-4, 1e-4)); }
    }
    n = Math.max(1, Math.round(n * (this.o.low ? 0.45 : 1))); for (i = 0; i < n; i++) { q = this.lv[this.lI = (this.lI + 1) % this.N]; a = rnd(0, 6.283); r = rnd(opt.r0 || 0, opt.r1 || 0.2); s = rnd(sp[0], sp[1]); q.x = p.x + Math.cos(a) * r; q.z = p.z + Math.sin(a) * r; q.y = p.y + rnd(0, opt.h || 0.1); q.vx = Math.cos(a) * s - Math.sin(a) * (opt.spin || 0) * r; q.vz = Math.sin(a) * s + Math.cos(a) * (opt.spin || 0) * r; q.vy = rnd(up[0], up[1]); q.f = p.y; q.cx = p.x; q.cz = p.z; q.sp = opt.spin || 0; q.t = 0; q.L = rnd(1.3, 2.4) * (opt.life || 1); q.s = rnd(0.10, 0.20); q.a = rnd(0, 6.28); q.w = rnd(4, 11); q.on = true; }
    this.lLive = true;
  };

  /* ---------- 風聲（程式合成，不需要音檔） ---------- */
  var AC = null, NB = null, OFF = /[?&]mute=1/.test(w.location.search);
  function ac() {
    if (OFF || (NS.SoundSwitch && NS.SoundSwitch.off())) return null;
    try { AC = AC || new (w.AudioContext || w.webkitAudioContext)(); if (AC.state === "suspended") AC.resume(); } catch (e) { OFF = true; return null; }
    if (!NB) { var n = Math.floor(AC.sampleRate * 3), d, a = 0, b = 0, i; NB = AC.createBuffer(1, n, AC.sampleRate); d = NB.getChannelData(0); for (i = 0; i < n; i++) { var x = Math.random() * 2 - 1; a = 0.985 * a + x * 0.12; b = 0.90 * b + x * 0.3; d[i] = (a + b) * 0.42; } for (i = 0; i < 4000; i++) { var k = i / 4000; d[i] = d[i] * k + d[n - 4000 + i] * (1 - k); } } return AC;
  }
  function chain(A, type, f, q) { var s = A.createBufferSource(), fl = A.createBiquadFilter(), g = A.createGain(); s.buffer = NB; s.loop = true; s.loopEnd = 3 - 4000 / A.sampleRate; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0.0001; s.connect(fl); fl.connect(g); g.connect(NS.SoundSwitch ? NS.SoundSwitch.out(A) : A.destination); return { s: s, f: fl.frequency, g: g.gain }; }
  var SND = { cast: [380, 1500, 0.45, 0.10, 1.6], gust: [900, 260, 0.95, 0.20, 0.9], lift: [300, 1900, 1.5, 0.15, 1.8] };      // 起始頻率、結束頻率、秒數、音量、共振
  P.near = function (p) { if (!p) return 1; var c = this.o.center(), d = Math.hypot(p.x - c.x, (p.y || 0) - c.y, p.z - c.z); return Math.pow(c01(1 - d / 32), 2); };
  P.sound = function (kind, p, k) { var A = ac(), S = SND[kind], v = (k == null ? 1 : k) * this.near(p); if (!A || !S || v < 0.03) return; var c = chain(A, "bandpass", S[0], S[4]), t = A.currentTime; c.f.setValueAtTime(S[0], t); c.f.exponentialRampToValueAtTime(S[1], t + S[2] * 0.8); c.g.setValueAtTime(0.0001, t); c.g.exponentialRampToValueAtTime(S[3] * v, t + S[2] * 0.25); c.g.exponentialRampToValueAtTime(0.0001, t + S[2]); c.s.start(t, Math.random() * 2); c.s.stop(t + S[2] + 0.05); };
  P.hum = function (key, vol, f) { if (NS.SoundSwitch && NS.SoundSwitch.off()) return; var h = this.hs[key]; if (!h) { if (vol < 0.01) return; var A = ac(); if (!A) return; h = this.hs[key] = chain(A, "bandpass", f, 0.8); h.s.start(0, Math.random() * 2); } h.keep = 3; h.v = vol; h.hz = f; };

  P.update = function (dt) {
    this.tm.value += dt; this.rushStep(dt); this.wakeStep(dt); var q = this.cs, i, k, self = this;
    if (q && q.on) { q.t += dt; if (q.t >= q.dur + 0.35) { q.on = false; q.m.visible = false; } else { var c = this.o.center(); q.u.uC.value.set(c.x, c.y, c.z); this.o.tip(q.u.uTip.value); q.u.uK.value = q.t / q.dur; q.u.uA.value = Math.min(1, q.t * 9) * (1 - es((q.t - q.dur) / 0.35)); } }
    var G = this.gu, U = WindFX.G; if (G) { G.t += dt; if (G.t >= G.dur) { this.gu = null; U.w = 0; } else { var e = Math.min(1, G.t / 0.12) * Math.pow(1 - G.t / G.dur, 1.4) * G.k; U.x = G.x; U.z = G.z; U.y = G.R; U.w = e; } }
    if (this.hold > 0) { this.hold -= dt; } var cp = this.o.center(), cl = U.w > 0 ? U.w * (1 - es((Math.hypot(cp.x - U.x, cp.z - U.z) - U.y * 0.6) / (U.y * 0.5 + 0.1))) : 0; WindFX.cloak += (Math.max(cl * 1.1, this.hold > 0 ? this.hk : 0) - WindFX.cloak) * Math.min(1, dt * 8);
    if (this.lLive) {
      var any = false; for (i = 0; i < this.N; i++) {
        q = this.lv[i]; if (!q.on) continue; q.t += dt; k = q.t / q.L; if (k >= 1) { q.on = false; this.lm.setMatrixAt(i, this._m.makeScale(1e-4, 1e-4, 1e-4)); continue; } any = true;
        if (q.sp) { var dx = q.x - q.cx, dz = q.z - q.cz; q.vx += (-dz * q.sp - q.vx) * dt * 1.6; q.vz += (dx * q.sp - q.vz) * dt * 1.6; } var dr = Math.max(0, 1 - dt * 1.3); q.vx *= dr; q.vz *= dr; q.vy += (-0.9 - q.vy) * dt * 1.8;
        q.x += (q.vx + Math.sin(q.t * 4 + q.a) * 0.35) * dt; q.z += (q.vz + Math.cos(q.t * 3.4 + q.a) * 0.35) * dt; q.y += q.vy * dt; if (q.y < q.f + 0.02) { q.y = q.f + 0.02; q.vx *= 0.9; q.vz *= 0.9; q.w *= 0.9; }
        this._e.set(q.a + q.t * q.w, q.a * 2 + q.t * q.w * 0.6, q.t * q.w * 0.4); this._q.setFromEuler(this._e); this._p.set(q.x, q.y, q.z); this._s.setScalar(q.s * Math.min(1, q.t * 8) * (1 - es((k - 0.75) / 0.25)) + 1e-4); this.lm.setMatrixAt(i, this._m.compose(this._p, this._q, this._s));
      } this.lm.instanceMatrix.needsUpdate = true; this.lLive = any;
    }
    for (k in this.hs) { var h = this.hs[k], t = AC.currentTime; if (--h.keep > 0) { h.g.setTargetAtTime(Math.max(0.0001, h.v), t, 0.12); h.f.setTargetAtTime(h.hz, t, 0.2); } else { h.g.setTargetAtTime(0.0001, t, 0.15); h.s.stop(t + 0.9); delete this.hs[k]; } }
  };
  /* 速度線：鏡頭前的一片全螢幕薄幕，只在畫面邊緣有往外拉的細風絲 */
  var RV = "varying vec2 vU; void main(){ vU = position.xy * 2.0; gl_Position = vec4(vU, 0.0, 1.0); }";
  var RF = COL + "uniform float uT, uA, uAs; varying vec2 vU; float hn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 a = vec2(mod(i.x, 150.0), i.y), b = vec2(mod(i.x + 1.0, 150.0), i.y); return mix(mix(h21(a), h21(b), f.x), mix(h21(a + vec2(0.0, 1.0)), h21(b + vec2(0.0, 1.0)), f.x), f.y); } void main(){ vec2 p = vU * vec2(mix(1.0, uAs, 0.45), 1.0); float r = length(p), a = atan(p.y, p.x) / 6.2831853 + 0.5; float n = hn(vec2(a * 150.0, r * 1.5 - uT * 7.0)), g = hn(vec2(a * 150.0 + 31.0, r * 0.7 - uT * 4.0)); float v = smoothstep(0.70, 0.98, n) * (0.25 + g) * smoothstep(0.66, 1.35, r) * uA; v = min(v * 0.8, 0.6); if (v < 0.01) discard; gl_FragColor = vec4(mix(TEAL, MIST, 0.55 + 0.45 * n) * v, v * 0.85); }";
  var CALM = false; try { CALM = w.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}
  P.rush = function (k) { this.rt = 0.1; this.rv = k; };
  P.rushStep = function (dt) {
    var on = this.rt > 0, cm = this.o.camera, T = this.o.THREE, E = NS.EarthCataclysm, self = this, m = this.rm; if (on) this.rt -= dt; if (CALM || !E || !cm || (!on && !this.rk)) return;
    this.rk = (this.rk || 0) + ((on ? this.rv : 0) - (this.rk || 0)) * Math.min(1, dt * (on ? 9 : 5)); if (!on && this.rk < 0.01) this.rk = 0;
    if (!m) { m = this.rm = new T.Mesh(new T.PlaneGeometry(1, 1), E.glowMaterial(T, RV, E.NOISE + RF, { uT: this.tm, uA: { value: 0 }, uAs: { value: 1.6 } })); m.material.depthTest = false; m.frustumCulled = false; m.renderOrder = 60; m.onBeforeRender = function (r, s, c) { m.material.uniforms.uA.value = c === cm ? self.rk : 0; m.material.uniforms.uAs.value = cm.aspect || 1.6; }; this.g.add(m); }
    m.visible = this.rk > 0; if (this.fs == null || cm.fov !== this.fs) this.f0 = cm.fov;      // 視窗改變大小時，頁面會重設視野，以新的為準
    cm.fov = this.f0 + 10 * this.rk; this.fs = this.rk ? cm.fov : null; cm.updateProjectionMatrix();
  };
  /* 風痕：走過的路徑上三道細風絲，越舊越淡 */
  var NW = 18, KV = "attribute vec3 aD, aQ; uniform float uR, uH, uT; varying vec3 vQ; void main(){ vQ = aQ; vec3 sd = normalize(vec3(aD.z, 0.0, -aD.x) + vec3(0.0001, 0.0, 0.0)); vec3 p = position + sd * (aQ.z * uR * (1.0 + 0.5 * aQ.x) + 0.05 * sin(aQ.x * 7.0 - uT * 9.0 + aQ.z * 3.0)); p.y += uH * (1.0 + 0.9 * abs(aQ.z) + 0.7 * step(0.5, aQ.z)); vec3 n = normalize(cross(aD, cameraPosition - p) + vec3(0.00001)); gl_Position = projectionMatrix * viewMatrix * vec4(p + n * aQ.y * uH * 0.42 * (0.35 + 0.65 * sin(3.14159 * min(1.0, aQ.x * 1.1 + 0.12))), 1.0); }";
  var KF = COL + "uniform float uT, uA, uL; varying vec3 vQ; void main(){ float m = vQ.x * uL, y = abs(vQ.y); float n = fbm(vec2(m * 2.2 + uT * 5.0, vQ.y * 2.6 + vQ.z * 7.0)); float a = smoothstep(0.34, 0.62, n) * (1.0 - smoothstep(0.30, 1.0, y + (n - 0.5) * 0.6)) * smoothstep(0.0, 0.10, vQ.x) * pow(1.0 - vQ.x, 1.3) * uA; if (a < 0.01) discard; gl_FragColor = vec4(mix(TEAL, MIST, clamp(0.35 + n, 0.0, 1.0)) * a, a * 0.85); }";
  P.wake = function (id, p, k, big) {
    var W = (this.wk || (this.wk = {}))[id], T = this.o.THREE, E = NS.EarthCataclysm, i, s; if (!E) return;
    if (!W) {
      var g = new T.BufferGeometry(), q = [], ix = [], N = NW * 6, u = { uT: this.tm, uA: { value: 0 }, uR: { value: 0.14 }, uH: { value: 0.1 }, uL: { value: 1 } }; for (s = -1; s <= 1; s++) for (i = 0; i < NW; i++) { var b = q.length / 3; q.push(i / (NW - 1), -1, s, i / (NW - 1), 1, s); if (i < NW - 1) ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
      g.setAttribute("position", new T.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute("aD", new T.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute("aQ", new T.Float32BufferAttribute(q, 3)); g.setIndex(ix); W = this.wk[id] = { u: u, h: [], k: 0, m: new T.Mesh(g, E.glowMaterial(T, KV, E.NOISE + KF, u)) }; W.m.frustumCulled = false; W.m.renderOrder = 18; this.g.add(W.m);
    }
    W.keep = 2; W.p = p; W.want = k == null ? 1 : k; W.big = !!big;
  };
  P.wakeStep = function (dt) {
    for (var id in this.wk) {
      var W = this.wk[id], h = W.h, on = W.keep > 0, L = 0, i, s, now = this.tm.value, life = W.big ? 0.42 : 0.34; W.keep--; if (!W.m.visible && !on) { h.length = 0; continue; }
      if (on) { if (h.length && Math.hypot(W.p.x - h[0].x, W.p.y - h[0].y, W.p.z - h[0].z) > 3) h.length = 0; h.unshift({ x: W.p.x, y: W.p.y, z: W.p.z, t: now }); W.k += (W.want - W.k) * Math.min(1, dt * 10); } else W.k *= Math.max(0, 1 - dt * 7);
      while (h.length > 2 && now - h[h.length - 1].t > life) h.pop(); for (i = 1; i < h.length; i++) L += Math.hypot(h[i].x - h[i - 1].x, h[i].y - h[i - 1].y, h[i].z - h[i - 1].z);
      var a = W.k * es((L - 0.25) / 0.6); W.m.visible = h.length > 2 && a > 0.01; if (!W.m.visible) { if (!on) h.length = 0; continue; } W.u.uA.value = Math.min(1, a); W.u.uL.value = L; W.u.uR.value = W.big ? 0.24 : 0.13; W.u.uH.value = W.big ? 0.30 : 0.13;
      var P0 = W.m.geometry.attributes.position, D = W.m.geometry.attributes.aD, j = 0, acc = 0; for (i = 0; i < NW; i++) {      // 依路徑長度平均取樣
        var want = L * i / (NW - 1); while (j < h.length - 2) { var sg = Math.hypot(h[j + 1].x - h[j].x, h[j + 1].y - h[j].y, h[j + 1].z - h[j].z); if (acc + sg >= want) break; acc += sg; j++; } var A = h[j], B = h[j + 1], sl = Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z) || 1e-4, f = c01((want - acc) / sl), x = A.x + (B.x - A.x) * f, y = A.y + (B.y - A.y) * f, z = A.z + (B.z - A.z) * f; if (sl > 0.002 || !W.d) W.d = [(A.x - B.x) / sl, (A.y - B.y) / sl, (A.z - B.z) / sl];
        for (s = 0; s < 3; s++) for (var e = 0; e < 2; e++) { var n = (s * NW + i) * 2 + e; P0.setXYZ(n, x, y, z); D.setXYZ(n, W.d[0], W.d[1], W.d[2]); }
      } P0.needsUpdate = D.needsUpdate = true;
    }
    this.ghostStep(dt);
  };
  /* 殘影：沿用火元素衝刺的蒙皮外層做法，換成青白風色 */
  var HF = COL + "uniform float uFT, uFA; varying vec3 vWp, vWn, vWv; varying float vB; void main(){ if (uFA < 0.005) discard; float f = 1.0 - abs(dot(normalize(vWn), normalize(vWv))); float n = fbm(vec2(vWp.y * 9.0, (vWp.x + vWp.z) * 1.6 - uFT * 3.0)); float a = uFA * (0.30 + 0.55 * smoothstep(0.25, 0.95, f)) * smoothstep(0.24, 0.62, n + 0.06); gl_FragColor = vec4(mix(TEAL, MIST, clamp(f * 0.8 + n * 0.4, 0.0, 1.0)) * a, a * 0.6); }";
  P.ghostBuild = function () {
    var T = this.o.THREE, E = NS.EarthCataclysm, pl = this.o.player, rig = pl && pl.rig, F = NS.FireDash; if (!E || !F || !F.layer || !rig) return false; if (this.gRig === rig) return true; this.ghostDrop(); this.gRig = rig; this.gs = [];
    for (var k = 1; k <= (this.o.low ? 2 : 3); k++) { var u = { uFT: this.tm, uFA: { value: 0 }, uOut: { value: 0.004 }, uDrag: { value: 0.10 }, uOff: { value: new T.Vector3() }, uDir: { value: new T.Vector3(0, 0, 1) } }; this.gs.push({ k: k, u: u, ms: F.layer(T, rig, this.o.renderer, F.BODY_VS, E.NOISE + HF, u, 12) }); } return true;
  };
  P.ghostDrop = function () { (this.gs || []).forEach(function (G) { G.ms.forEach(function (q) { if (q.parent) q.parent.remove(q); q.material.dispose(); }); }); this.gs = null; this.gRig = null; this.gOn = false; };
  P.ghostShow = function (on) { if (this.gOn === on || !this.gs) return; this.gOn = on; this.gs.forEach(function (G) { G.ms.forEach(function (q) { q.visible = on; }); }); };
  /** 先把殘影材質畫一次（透明），第一次拉近才不會卡 */
  P.warm = function () { var rig = this.o.player && this.o.player.rig; if (!rig || this.gWarm === rig || !this.ghostBuild()) return; this.gWarm = rig; this.ghostShow(true); this.gN = 3; };
  P.ghost = function () { if (this.ghostBuild()) { this.gt = 0.05; this.gN = 0; } };
  P.ghostStep = function (dt) {
    if (!this.gs) return; if (this.gN) { if (!--this.gN) this.ghostShow(false); return; } var on = this.gt > 0, W = this.wk && this.wk.me, h = W && W.h; if (on) this.gt -= dt; this.gk = (this.gk || 0) + ((on ? 1 : 0) - (this.gk || 0)) * Math.min(1, dt * (on ? 14 : 7)); if (this.gk < 0.02 || !h || h.length < 2) { this.ghostShow(false); return; } this.ghostShow(true);
    var c = h[0], d = W.d || [0, 0, 1]; this.gs.forEach(function (G) { var want = G.k * 0.75, acc = 0, i, q = null; for (i = 1; i < h.length; i++) { acc += Math.hypot(h[i].x - h[i - 1].x, h[i].y - h[i - 1].y, h[i].z - h[i - 1].z); if (acc >= want) { q = h[i]; break; } } G.u.uDir.value.set(d[0], 0, d[2]); if (q) G.u.uOff.value.set(q.x - c.x, q.y - c.y, q.z - c.z); G.u.uFA.value = q ? [0, 0.62, 0.42, 0.26][G.k] * this.gk : 0; }, this);
  };
  /** 斗篷持續揚起（滑翔、上升時每幀呼叫） */
  P.blow = function (k) { this.hold = 0.12; this.hk = k; };
  P.clear = function () { this.rt = 0; for (var id in this.wk) { this.wk[id].h.length = 0; this.wk[id].keep = this.wk[id].k = 0; this.wk[id].m.visible = false; } this.gt = this.gk = 0; if (!this.gN) this.ghostShow(false); if (this.rk) { this.rk = 0; this.rm.visible = false; if (this.fs != null && this.o.camera.fov === this.fs) { this.o.camera.fov = this.f0; this.o.camera.updateProjectionMatrix(); } this.fs = null; } this.gu = null; WindFX.G.w = 0; if (this.cs) { this.cs.on = false; this.cs.m.visible = false; } if (this.lv) { var self = this; this.lv.forEach(function (q, i) { q.on = false; self.lm.setMatrixAt(i, self._m.makeScale(1e-4, 1e-4, 1e-4)); }); this.lm.instanceMatrix.needsUpdate = true; } for (var k in this.hs) { try { this.hs[k].s.stop(); } catch (e) {} } this.hs = {}; };
  P.dispose = function () { this.clear(); this.ghostDrop(); this.o.scene.remove(this.g); this.g.traverse(function (m) { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); };
  NS.WindFX = WindFX;
})(window);
