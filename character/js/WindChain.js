/*!
 * WindChain — 風元素特殊技能 2「氣流鎖鏈」的特效；選目標、加速、拉近在 CharacterSkillSystem 的 type: "chain"
 *   兩端之間是兩條互相纏繞、螺旋流動的青白色氣流絲帶，光點沿絲帶往兩端同時流動；兩端各有一圈氣流環
 *   拉近時（pull＝1）絲帶繃直、轉得更快更亮；結束時鬆開散去
 * 用法：
 *   var c = new MFChar.WindChain({ THREE, scene, vfx, low });
 *   c.link(取自己端點(out), 取對方端點(out), 對方半徑)   c.pull 目標繃緊程度 0～1   c.text(文字) 提示條   c.unlink()   c.update(dt)   c.dispose()
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, E = NS.EarthCataclysm, PI = Math.PI; if (!E) return;
  function es(x) { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }
  var COL = "const vec3 TEAL = vec3(0.24, 0.80, 0.84); const vec3 MIST = vec3(0.90, 1.0, 0.97); const vec3 DEEP = vec3(0.01, 0.32, 0.34);";
  /* 絲帶中心線：兩端固定，中間隨風起伏；hx＝繞著中心線的螺旋 */
  var PATH = "uniform vec3 uA, uB; uniform float uT, uLen, uP, uR; vec3 pc(float s){ float e = sin(3.14159 * s), l = 1.0 - uP * 0.85; vec3 p = mix(uA, uB, s); p.y += e * (0.10 + uLen * 0.020) * l + e * sin(s * 5.0 + uT * 2.1) * 0.07 * l; vec3 d = uB - uA; vec3 h = normalize(vec3(d.z, 0.0, -d.x) + vec3(0.0001, 0.0, 0.0)); return p + h * e * sin(s * 4.0 - uT * 1.6) * 0.10 * l; }" +
    " vec3 hx(float s, float ph, float r){ vec3 d = normalize(uB - uA + vec3(0.0, 0.0001, 0.0)), h = normalize(vec3(d.z, 0.0, -d.x) + vec3(0.0001, 0.0, 0.0)), u = cross(d, h); float a = s * uLen * 2.3 - uT * mix(3.2, 8.0, uP) + ph, k = r * uR * smoothstep(0.0, 0.10, s) * smoothstep(1.0, 0.90, s) * (1.0 - uP * 0.35); return pc(s) + (h * cos(a) + u * sin(a)) * k; }";
  var RV = PATH + "uniform float uPh, uW, uRr; varying vec2 vU; void main(){ float s = uv.x; vec3 p = hx(s, uPh, uRr), q = hx(min(s + 0.012, 1.0), uPh, uRr), o = hx(max(s - 0.012, 0.0), uPh, uRr); vec3 n = normalize(cross(q - o, cameraPosition - p) + vec3(0.00001)); float wd = uW * (0.75 + 0.25 * sin(s * uLen * 1.7 + uT * 2.0 + uPh)) * (0.35 + 0.65 * smoothstep(0.0, 0.08, s) * smoothstep(1.0, 0.92, s)); vU = vec2(s, uv.y * 2.0 - 1.0); gl_Position = projectionMatrix * viewMatrix * vec4(p + n * vU.y * wd, 1.0); }";
  // 繞一圈接得起來的雜訊（p.x 每 n 格重複）
  var WN = "float wn(vec2 p, float n){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float x0 = mod(i.x, n), x1 = mod(i.x + 1.0, n); return mix(mix(h21(vec2(x0, i.y)), h21(vec2(x1, i.y)), f.x), mix(h21(vec2(x0, i.y + 1.0)), h21(vec2(x1, i.y + 1.0)), f.x), f.y); }";
  /* 絲帶：一束細碎的風絲，邊緣不整齊；uZ＝連上時沿鎖鏈跑過去的光波 */
  var RF = E.NOISE + WN + COL + "uniform float uT, uK, uO, uLen, uP, uPh, uCore, uZ; varying vec2 vU; void main(){ float s = vU.x, y = abs(vU.y), m = s * uLen; if (s > uK) discard; float sp = mix(2.6, 6.5, uP); float w1 = wn(vec2(vU.y * 3.4 + m * 0.55 + uPh * 5.0 + 40.0, m * 0.75 - uT * sp), 4096.0), w2 = wn(vec2(vU.y * 7.5 - m * 0.40 + uPh * 9.0 + 90.0, m * 1.3 - uT * sp * 1.5), 4096.0), n = wn(vec2(m * 1.6 - uT * sp * 0.6 + uPh * 3.0 + 40.0, 2.5), 4096.0);" +
    " float ed = 1.0 - smoothstep(0.30, 1.0, y + (n - 0.5) * 0.75); float v = (smoothstep(0.42, 0.82, w1) * 0.80 + smoothstep(0.58, 0.92, w2) * 0.65) * (0.55 + 0.75 * n) + 0.07; v = mix(v, exp(-y * y * 6.0) * (0.12 + 0.5 * smoothstep(0.45, 0.8, w2)), uCore); float z = exp(-pow((s - uZ) * uLen * 1.1, 2.0)), hd = exp(-(uK - s) * uLen * 1.6) * step(uK, 0.999); float a = v * ed * (1.0 + 0.55 * uP) + (z * 0.75 + hd * 0.6) * ed; a = min(a, 0.95) * uO * mix(1.0, smoothstep(0.0, 0.55, (uK - s) * uLen + (w1 - 0.5) * 0.5), step(uK, 0.999)); a *= 1.0 - smoothstep(0.0, 1.0, (1.0 - uO) * 2.0 * w1); if (a < 0.006) discard;" +
    " vec3 c = mix(mix(DEEP, TEAL, 0.55 + 0.6 * n), MIST, clamp(v * 0.85 + z + hd * 0.6 + uP * 0.2, 0.0, 1.0)); gl_FragColor = vec4(c * a, a * 0.86); }";
  /* 光點：aS.x 起點、aS.y 往哪一端（±1）、aS.z 相位、aS.w 大小 */
  var DV = PATH + "attribute vec4 aS; uniform float uK, uO, uPx; varying float vA; void main(){ float s = fract(aS.x + aS.y * uT * mix(0.85, 2.0, uP) / max(uLen * 0.5, 1.0)); vec3 p = hx(s, aS.z, 0.16 + 0.05 * sin(uT * 3.0 + aS.z)); vec4 e = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * e; gl_PointSize = clamp(uPx * (0.055 + 0.055 * aS.w) * (1.0 + 0.4 * uP) / max(-e.z, 0.1), 2.5, 46.0); vA = smoothstep(0.0, 0.06, s) * smoothstep(1.0, 0.94, s) * step(s, uK) * uO; }";
  var DF = COL + "varying float vA; void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot(p, p); if (r > 1.0) discard; float a = (exp(-r * 9.0) + exp(-r * 2.8) * 0.45) * vA; gl_FragColor = vec4(mix(TEAL, vec3(1.0), clamp(exp(-r * 7.0) * 1.2, 0.0, 1.0)) * min(a, 1.0), min(a, 1.0) * 0.85); }";
  /* 兩端的氣流環 */
  var GV = "varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  var GF = E.NOISE + COL + "uniform float uT, uO, uP, uS; varying vec2 vU; void main(){ float a0 = vU.x * 6.2831853 + uT * mix(3.0, 7.0, uP) * uS; vec2 q = vec2(cos(a0), sin(a0)); float n = fbm(q * 1.5 + vec2(3.0, vU.y * 1.3)), n2 = fbm(q * 3.6 + vec2(8.0, vU.y * 5.0)), v = 1.0 - abs(vU.y * 2.0 - 1.0); float a = smoothstep(0.36, 0.66, n) * smoothstep(0.0, 0.5, v - (1.0 - n2) * 0.4) * uO * 0.85; if (a < 0.006) discard; gl_FragColor = vec4(mix(TEAL, MIST, smoothstep(0.35, 0.75, n2 * 0.7 + v * 0.35)) * a, a * 0.8); }";

  function WindChain(o) { this.o = o; this.on = false; this.pull = 0; this.k = 0; var T = o.THREE; this.a = new T.Vector3(); this.b = new T.Vector3(); this.g = new T.Group(); this.g.name = "WindChain"; this.g.userData.mfFx = true; this.g.visible = false; o.scene.add(this.g); }
  /** 提示條樣式與容器（氣流鎖鏈、風脈傳送、領航風場共用）：同時有好幾條時由下往上排 */
  WindChain.pill = function (el) { WindChain.css(); var b = w.document.querySelector(".mfc-pills"); if (!b) { b = w.document.createElement("div"); b.className = "mfc-pills"; w.document.body.appendChild(b); } b.appendChild(el); };
  WindChain.css = function () {
    if (!w.document.getElementById("mfc-chain-css")) { var st = w.document.createElement("style"); st.id = "mfc-chain-css"; st.textContent = ".mfc-pills{position:fixed;left:50%;bottom:calc(150px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:30;pointer-events:none;display:flex;flex-direction:column-reverse;align-items:center;gap:6px}.mfc-chain{display:flex;align-items:center;gap:8px;padding:5px 12px;border-radius:999px;background:rgba(6,62,66,.8);color:#eafff8;font:700 13px/1.2 system-ui,'Noto Sans TC',sans-serif;white-space:nowrap;box-shadow:0 0 0 1.5px rgba(140,255,222,.7)}.mfc-chain[hidden]{display:none}.mfc-chain i{width:64px;height:6px;border-radius:3px;background:rgba(255,255,255,.2);overflow:hidden}.mfc-chain u{display:block;height:100%;background:linear-gradient(90deg,#e6fff7,#3df0bd)}.mfc-chain span{color:#8dffdc}@media (max-height:480px){.mfc-pills{bottom:calc(14px + env(safe-area-inset-bottom))}.mfc-chain{font-size:12px}}"; w.document.head.appendChild(st); }
  };
  var P = WindChain.prototype;
  P.build = function () {
    if (this.u) return; var T = this.o.THREE, self = this, low = !!this.o.low, V = function (x) { return { value: x }; }, u = this.u = { uA: V(this.a), uB: V(this.b), uT: V(0), uLen: V(1), uP: V(0), uR: V(1), uK: V(0), uO: V(0), uPx: V(600), uZ: V(-9) };
    function mk(vs, fs, geo, ex, ord) { var q = {}; for (var k in u) q[k] = u[k]; for (k in ex) q[k] = V(ex[k]); var m = E.glowMaterial(T, vs, fs, q); return m; }
    var sg = this.sg = new T.PlaneGeometry(1, 1, low ? 80 : 150, 1);
    (low ? [[0, 0.13, 0.14, 0], [PI, 0.13, 0.14, 0], [0, 0.05, 0.0, 1]] : [[0, 0.14, 0.15, 0], [PI * 2 / 3, 0.11, 0.17, 0], [PI * 4 / 3, 0.14, 0.13, 0], [0, 0.05, 0.0, 1]]).forEach(function (q) { var m = new T.Mesh(sg, mk(RV, RF, sg, { uPh: q[0], uW: q[1], uRr: q[2], uCore: q[3] })); m.frustumCulled = false; m.renderOrder = q[3] ? 18 : 19; self.g.add(m); });
    var n = low ? 28 : 56, a = new Float32Array(n * 4), i; for (i = 0; i < n; i++) { a[i * 4] = i / n + Math.random() * 0.02; a[i * 4 + 1] = i % 2 ? 1 : -1; a[i * 4 + 2] = Math.random() * 6.28; a[i * 4 + 3] = Math.random(); }
    var dg = this.dg = new T.BufferGeometry(); dg.setAttribute("position", new T.BufferAttribute(new Float32Array(n * 3), 3)); dg.setAttribute("aS", new T.BufferAttribute(a, 4)); var d = new T.Points(dg, mk(DV, DF)); d.frustumCulled = false; d.renderOrder = 20; this.g.add(d);
    d.onBeforeRender = function (r, s, cam) { var t = r.getRenderTarget(); u.uPx.value = (t ? t.height : r.domElement.height) * cam.projectionMatrix.elements[5] * 0.5; };
    this.rg = new T.CylinderGeometry(1, 1, 1, low ? 32 : 48, 1, true); this.rings = [1, -1].map(function (s) { var m = new T.Mesh(self.rg, mk(GV, GF, null, { uS: s })); m.frustumCulled = false; m.renderOrder = 19; self.g.add(m); return m; });
    var el = this.el = w.document.createElement("div"); el.className = "mfc-chain"; el.hidden = true; el.innerHTML = "<b></b><i><u></u></i><span></span>"; WindChain.pill(el);
  };
  P.warm = function () { if (this.u) return; this.build(); this.wN = 3; this.g.visible = true; this.a.set(0, -50, 0); this.b.set(1, -50, 0); };
  P.link = function (fa, fb, r) {
    this.build(); this.wN = 0; this.on = true; this.t = 0; this.k = 0; this.end = 0; this.pull = 0; this.fa = fa; this.fb = fb; this.rb = r || 0.35; this.g.visible = true; this.el.hidden = false; fa(this.a); fb(this.b); this.hit = false; this.u.uP.value = 0; this.u.uZ.value = -9;
    if (this.o.vfx) this.o.vfx.burst({ pos: this.a.clone(), count: this.o.low ? 8 : 16, speed: [0.6, 2], life: [0.3, 0.6], size: [0.08, 0.015], color: [0xf2fff9, 0x35dcb0], up: 0.4, drag: 2.6 });
  };
  P.text = function (name, k, tip) { if (!this.el) return; var c = this.el.children; if (c[0].textContent !== name) c[0].textContent = name; c[1].firstChild.style.width = (k * 100).toFixed(1) + "%"; if (c[2].textContent !== tip) c[2].textContent = tip; };
  P.unlink = function () { if (!this.on) return; this.on = false; this.end = 0.001; this.pull = 0; this.el.hidden = true; if (this.o.vfx) { var self = this; [0.2, 0.5, 0.8].forEach(function (s) { self.o.vfx.burst({ pos: self.a.clone().lerp(self.b, s), count: self.o.low ? 4 : 9, speed: [0.3, 1.2], life: [0.5, 1.1], size: [0.08, 0.015], color: [0xf2fff9, 0x35dcb0], up: 0.4, drag: 1.8 }); }); } };
  P.clear = function () { this.on = false; this.end = 0; this.g.visible = false; if (this.el) this.el.hidden = true; };
  P.update = function (dt) {
    if (!this.u) return; var u = this.u; if (this.wN) { if (!--this.wN) this.g.visible = false; return; } if (!this.g.visible) return;
    u.uT.value += dt; this.t += dt; if (this.fa) { this.fa(this.a); this.fb(this.b); } u.uLen.value = Math.max(0.6, this.a.distanceTo(this.b)); var x = this.on ? this.t - 0.28 : -1, jk = x > 0 ? Math.exp(-x * 4.5) : 0; u.uP.value += (Math.max(this.pull, jk * 0.9) - u.uP.value) * Math.min(1, dt * (jk > 0.3 ? 30 : 9)); u.uZ.value = x > 0 && x < 0.7 ? x / 0.38 : -9;
    if (this.on) { u.uK.value = Math.min(1, this.t / 0.28); u.uO.value = 1; u.uR.value = x < 0 ? 1.9 - 1.45 * es((this.t - 0.18) / 0.10) : 1 - 0.55 * Math.exp(-x * 5) * Math.cos(x * 15);      // 甩出去是鬆的，連上瞬間收緊，彈一下才穩定
      if (!this.hit && u.uK.value >= 1) { this.hit = true; if (this.o.vfx) this.o.vfx.burst({ pos: this.b.clone(), count: this.o.low ? 10 : 24, speed: [0.8, 2.6], life: [0.35, 0.8], size: [0.09, 0.015], color: [0xf2fff9, 0x35dcb0], up: 0.6, drag: 2.4 }); } }
    else { this.end += dt; var e = this.end / 0.55; if (e >= 1) { this.g.visible = false; return; } u.uO.value = 1 - es(e); u.uR.value = 1 + e * 2.2; }
    var self = this; this.rings.forEach(function (m, i) { var r = i ? self.rb + 0.22 : 0.36, p = i ? self.b : self.a, k = i ? es((self.t - 0.24) / 0.3) : es(self.t / 0.25); m.position.copy(p); m.rotation.set(0.16 * Math.sin(self.t * 1.7 + i), 0, 0.16 * Math.cos(self.t * 1.3 + i)); if (i) r *= 1 + 1.3 * Math.exp(-Math.max(0, self.t - 0.26) * 8); m.scale.set(r * k + 0.001, 0.13 + 0.07 * u.uP.value, r * k + 0.001); });
    var fx = this.fx; if (fx && this.on && this.hit) { fx.hum("chain", 0.045 + 0.10 * u.uP.value, 620 + 420 * u.uP.value); if ((this.lt = (this.lt || 0) - dt) <= 0) { this.lt = this.pull ? 0.08 : 0.5; var lp = Math.random(); fx.leaves({ x: this.a.x + (this.b.x - this.a.x) * lp, y: this.a.y + (this.b.y - this.a.y) * lp, z: this.a.z + (this.b.z - this.a.z) * lp }, 1, { r1: 0.2, speed: [0.2, 0.9], up: [0.1, 0.7], life: 0.7 }); } }
  };
  P.dispose = function () { this.clear(); this.o.scene.remove(this.g); this.g.traverse(function (m) { if (m.material) m.material.dispose(); }); [this.sg, this.dg, this.rg].forEach(function (g) { if (g) g.dispose(); }); if (this.el) this.el.remove(); this.u = null; };
  NS.WindChain = WindChain;
})(window);
