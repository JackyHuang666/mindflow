/*!
 * LightRenew — 光元素特殊技能 3「萬象歸光」的特效：胸前的稜鏡亮起、單一白金稜鏡光環向外擴散、受惠者腳下的短暫光圈；冷卻規則在 CharacterSkillSystem 的 type: "renew"
 *
 *   var fx = new MFChar.LightRenew({ THREE, scene, vfx, low, groundAt });
 *   fx.charge(取胸口位置的函式, 秒)   出手前胸前聚光
 *   fx.fire({ x, y 腳底, z }, 半徑)   光環擴散；fx.reach(距離) → 光環走到那個距離要幾秒
 *   fx.foot(取腳底位置的函式)          腳下光圈（錶盤弧線由整圈縮成半圈＝冷卻減半）
 *   fx.update(dt)；fx.warm()；fx.clear()；fx.dispose()
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, E = NS.EarthCataclysm, LT = NS.LightTruth, PI = Math.PI, GO = 0.75, FOOT = 1.05, FN = 6; if (!E || !LT) return;
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function es(x) { x = c01(x); return x * x * (3 - 2 * x); }
  var COL = E.NOISE + "const vec3 WHT = vec3(1.0, 0.97, 0.88); const vec3 GLD = vec3(1.0, 0.62, 0.10); const vec3 DGD = vec3(0.45, 0.20, 0.01); uniform vec3 uH[7]; vec3 band(float x){ x = clamp(x, 0.0, 6.99); float i = floor(x), f = x - i; vec3 a = uH[0], b = uH[0]; for (int j = 0; j < 7; j++) { if (abs(float(j) - i) < 0.5) a = uH[j]; if (abs(float(j) - min(i + 1.0, 6.0)) < 0.5) b = uH[j]; } return mix(a, b, smoothstep(0.4, 1.0, f)); } ";
  /* 光環：直立的稜鏡環帶，中央白金光、上下緣折射出七彩 */
  var WV = "varying vec2 vQ; void main(){ vQ = vec2(uv.x, uv.y * 2.0 - 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  var WF = COL + "uniform float uA, uT, uN; varying vec2 vQ; void main(){ float y = vQ.y, v = abs(y), f = fract(vQ.x * uN), tri = abs(f - 0.5) * 2.0, fc = 0.55 + 0.45 * tri; float core = 1.0 - smoothstep(0.10, 0.20, v), sh = exp(-v * v * 7.0) * fc, pr = smoothstep(0.26, 0.42, v) * (1.0 - smoothstep(0.72, 1.0, v)) * (0.45 + 0.55 * fc), ed = smoothstep(0.93, 1.0, tri) * (1.0 - smoothstep(0.5, 0.95, v)) * 0.7; float gl = pow(0.5 + 0.5 * sin(vQ.x * 37.7 + uT * 9.0), 12.0) * exp(-v * v * 5.0) * 0.5; float a = clamp(max(max(core, sh * 0.8), max(pr * 0.72, ed)) + gl, 0.0, 0.97) * uA; if (a < 0.006) discard; vec3 c = mix(mix(DGD, GLD, clamp(sh * 1.8, 0.0, 1.0)), WHT, clamp(core + gl + ed * 0.8, 0.0, 1.0)); c = mix(c, band((0.5 - y * 0.5) * 7.0), pr * (1.0 - core)); gl_FragColor = vec4(c * a, a * 0.9); }";
  /* 光環經過地面的投影：細金線＋往內淡掉的光 */
  var DV = "varying vec2 vP; void main(){ vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  var GF = COL + "uniform float uA, uT, uK, uR; varying vec2 vP; void main(){ float r = length(vP) * uR, k = uK * uR, d = r - k; if (d > 0.35 || r > uR) discard; float a = atan(vP.y, vP.x), ln = 1.0 - smoothstep(0.03, 0.03 + fwidth(r) * 1.5, abs(d)), gw = exp(-max(0.0, -d) * 1.5) * 0.40 * step(d, 0.0), tk = smoothstep(0.93, 0.97, cos(a * 48.0)) * step(-0.42, d) * step(d, -0.10) * 0.8; float al = clamp(max(max(ln, gw), tk), 0.0, 0.95) * uA; if (al < 0.006) discard; vec3 c = mix(GLD, WHT, clamp(ln * 0.8 + tk * 0.5, 0.0, 1.0)); gl_FragColor = vec4(c * al, al * 0.85); }";
  /* 腳下光圈：錶盤刻度，亮弧由整圈縮成半圈 */
  var FF = COL + "uniform float uA, uT, uK, uS; varying vec2 vP; void main(){ vec2 p = vP / max(uS, 0.05); float r = length(p); if (r > 1.0) discard; float aa = fwidth(r) * 1.4 + 0.004, t = fract(atan(p.x, p.y) / 6.28318 + 1.0), on = 1.0 - smoothstep(uK, uK + 0.012, t); float o = 1.0 - smoothstep(0.014, 0.014 + aa, abs(r - 0.95)), arc = (1.0 - smoothstep(0.055, 0.055 + aa, abs(r - 0.80))) * on, dim = (1.0 - smoothstep(0.055, 0.055 + aa, abs(r - 0.80))) * 0.30, tk = smoothstep(0.90, 0.96, cos(t * 6.28318 * 12.0)) * step(0.58, r) * step(r, 0.70), in_ = 1.0 - smoothstep(0.010, 0.010 + aa, abs(r - 0.52)); float hd = exp(-pow((t - uK) * 38.0, 2.0)) * exp(-pow((r - 0.80) * 9.0, 2.0)); float g = exp(-r * r * 4.0) * 0.30, l = max(max(o, arc), max(max(tk, in_), hd)); float al = clamp(max(max(l, dim), g) + (1.0 - smoothstep(0.7, 1.0, r)) * 0.14, 0.0, 0.96) * uA; if (al < 0.006) discard; vec3 c = mix(DGD, mix(GLD, WHT, clamp(arc * 0.75 + hd + g + tk * 0.4, 0.0, 1.0)), clamp(l + g * 1.5, 0.0, 1.0)); gl_FragColor = vec4(c * al, al * 0.9); }";
  /* 胸前：六角稜鏡＋十字星芒 */
  var CV = "varying vec2 vQ; void main(){ vQ = position.xy; vec4 m = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); m.xy += position.xy * length(modelMatrix[0].xyz); m.z += 0.04; gl_Position = projectionMatrix * m; }";
  var CF = COL + "uniform float uA, uT, uK; varying vec2 vQ; void main(){ float r = length(vQ); if (r > 1.0) discard; float a = atan(vQ.y, vQ.x); vec2 q = abs(vQ) / 0.17; float hx = max(q.x * 1.25, q.x * 0.72 + q.y * 0.62), body = 1.0 - smoothstep(0.92, 1.0, hx), rim = body * smoothstep(0.72, 0.86, hx), fc = body * (0.55 + 0.45 * step(0.0, vQ.x)); float ry = (pow(abs(cos(a * 2.0)), 40.0) + 0.5 * pow(abs(sin(a * 2.0)), 60.0)) * pow(1.0 - r, 1.8) * uK; float dr = (r - 0.55) / 0.09, rg = exp(-dr * dr) * 0.7 * uK, g = exp(-r * r * 11.0) * 0.8; float al = clamp(max(max(body, ry), max(rg, g)), 0.0, 0.97) * uA * (1.0 - smoothstep(0.85, 1.0, r)); if (al < 0.006) discard; vec3 c = mix(GLD, WHT, clamp(fc + ry + g * 0.6, 0.0, 1.0)); c = mix(c, vec3(0.85, 0.45, 0.04), rim * 0.8); c = mix(c, band((dr * 0.35 + 0.5) * 7.0), rg * (1.0 - body) * 0.9); gl_FragColor = vec4(c * al, al * 0.88); }";

  function LightRenew(o) {
    var T = o.THREE, i; this.o = o; this.tm = { value: 0 }; this.hue = { value: LT.HUE.map(function (h) { return new T.Vector3().fromArray(h); }) }; this.g = new T.Group(); this.g.name = "LightRenew"; this.g.userData.mfFx = true; o.scene.add(this.g);
    this.wave = this.add(new T.CylinderGeometry(1, 1, 1, 96, 1, true), WV, WF, { uN: { value: 48 } }, 20); this.gnd = this.add(new T.PlaneGeometry(2, 2).rotateX(-PI / 2), DV, GF, { uK: { value: 0 }, uR: { value: 10 } }, 13, true); this.chest = this.add(new T.PlaneGeometry(2, 2), CV, CF, { uK: { value: 0 } }, 22);
    this.flat = new T.PlaneGeometry(2, 2).rotateX(-PI / 2); this.feet = []; for (i = 0; i < FN; i++) { var F = this.add(this.flat, DV, FF, { uK: { value: 1 }, uS: { value: 1 } }, 14, true); F.t = -1; this.feet.push(F); } this.wt = -1; this.ct = -1; this.p = new T.Vector3(); this.R = 10;
  }
  var P = LightRenew.prototype;
  P.add = function (geo, vs, fs, u, ord, off) { u.uT = this.tm; u.uH = this.hue; u.uA = { value: 0 }; var m = new this.o.THREE.Mesh(geo, E.glowMaterial(this.o.THREE, vs, fs, u)); if (off) { m.material.polygonOffset = true; m.material.polygonOffsetFactor = m.material.polygonOffsetUnits = -4; } m.frustumCulled = false; m.renderOrder = ord; m.visible = false; this.g.add(m); return { m: m, u: u }; };
  function out(k) { return 1 - Math.pow(1 - k, 1.7); }
  P.reach = function (d) { return GO * (1 - Math.pow(1 - c01(d / this.R), 1 / 1.7)); };
  P.charge = function (at, sec) { this.at = at; this.ct = 0; this.cs = Math.max(0.05, sec); };
  P.fire = function (c, R) {
    var v = this.o.vfx, T = this.o.THREE; this.R = R; this.p.set(c.x, c.y, c.z); this.wt = 0; this.gnd.u.uR.value = R; if (this.o.groundAt) E.drape(T, this.gnd.m, c, R, this.o.groundAt, true); this.gnd.m.position.set(c.x, c.y + 0.04, c.z); this.gnd.m.scale.set(R, 1, R);
    if (v) v.burst({ pos: new T.Vector3(c.x, c.y + 0.75, c.z), count: this.o.low ? 12 : 30, speed: [1.5, 5], life: [0.4, 0.9], size: [0.10, 0.02], color: [0xffffff, 0xffcf5a], up: 0.2, drag: 2.4 });
  };
  P.foot = function (at) {
    var F = this.feet.filter(function (f) { return f.t < 0; })[0] || this.feet[0], v = this.o.vfx, T = this.o.THREE, p = at(new T.Vector3()); F.t = 0; F.at = at; F.m.position.copy(p);
    if (v) for (var i = 0; i < (this.o.low ? 4 : 10); i++) { var a = i * 2.4; v.burst({ pos: new T.Vector3(p.x + Math.cos(a) * 0.55, p.y + 0.08, p.z + Math.sin(a) * 0.55), count: 1, speed: [0.05, 0.2], life: [0.6, 1.1], size: [0.08, 0.015], color: [0xffffff, 0xffcf5a], up: 1.6, drag: 1 }); }
  };
  P.update = function (dt) {
    var wm = this.wN > 0, k, a; this.tm.value += dt;
    if (this.ct >= 0) { this.ct += dt; k = this.ct / this.cs; a = k < 1 ? es(k) : 1 - es((this.ct - this.cs) / 0.55); this.at(this.chest.m.position); this.chest.m.scale.setScalar(k < 1 ? 0.35 + 0.35 * es(k) : 0.70 + 0.55 * es((this.ct - this.cs) / 0.3)); this.chest.u.uA.value = a; this.chest.u.uK.value = k < 1 ? 0.35 * k : 1; if (k > 1 && a <= 0.01) { this.ct = -1; this.chest.u.uA.value = 0; } }
    this.chest.m.visible = this.ct >= 0 || wm;
    if (this.wt >= 0) { this.wt += dt; k = c01(this.wt / GO); var r = Math.max(0.12, this.R * out(k)), f = c01((this.wt - GO * 0.72) / (GO * 0.5)); a = es(this.wt / 0.05) * (1 - es(f)); this.wave.m.position.set(this.p.x, this.p.y + 0.78 - 0.30 * k, this.p.z); this.wave.m.scale.set(r, 0.30 + 0.42 * k, r); this.wave.u.uA.value = a; this.gnd.u.uK.value = r / this.R; this.gnd.u.uA.value = a * 0.9; if (f >= 1) { this.wt = -1; this.wave.u.uA.value = this.gnd.u.uA.value = 0; } }
    this.wave.m.visible = this.gnd.m.visible = this.wt >= 0 || wm;
    this.feet.forEach(function (F) { if (F.t >= 0) { F.t += dt; k = c01(F.t / FOOT); F.at(F.m.position); F.m.position.y += 0.05; F.m.scale.set(0.85, 1, 0.85); F.u.uS.value = 0.5 + 0.5 * out(c01(F.t / 0.18)); F.u.uK.value = 1 - 0.5 * es((F.t - 0.16) / 0.42); F.u.uA.value = es(F.t / 0.08) * (1 - es((k - 0.66) / 0.34)); if (k >= 1) { F.t = -1; F.u.uA.value = 0; } } F.m.visible = F.t >= 0 || wm; });
    if (wm) this.wN--;
  };
  P.warm = function () { if (this.warmed) return; this.warmed = true; this.wN = 3; };      // 先編譯著色器，第一次施放不卡
  P.clear = function () { this.wt = this.ct = -1; [this.wave, this.gnd, this.chest].concat(this.feet).forEach(function (q) { q.u.uA.value = 0; q.m.visible = false; if (q.t != null) q.t = -1; }); };
  P.dispose = function () { this.clear(); this.o.scene.remove(this.g); this.g.traverse(function (m) { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); };
  NS.LightRenew = LightRenew;
})(window);
