/*!
 * LightSky — 光元素特殊技能 5「天穹聖眼」的特效：背後的光翼、鏡頭穿過時散開的雲層、直衝天際的金色光柱；規則與鏡頭在 CharacterSkillSystem 的 type: "sky"
 *
 *   var fx = new MFChar.LightSky({ THREE, scene, vfx, low, root: function () { return { x, y, z, yaw } } });
 *   fx.wing(0～1)                       光翼展開程度
 *   fx.cloud(camera, 0～1)              0＝沒有雲、0.5＝滿布、1＝散到畫面四周
 *   fx.pillar(編號, { x, y, z }, 寬, 高, 0～1, 是否解鎖)   金色光柱；fx.hide(從第幾根開始)
 *   fx.update(dt)；fx.warm()；fx.clear()；fx.dispose()
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, E = NS.EarthCataclysm, PN = 14; if (!E) return;
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  var COL = E.NOISE + "const vec3 WHT = vec3(1.0, 0.97, 0.88); const vec3 GLD = vec3(1.0, 0.62, 0.10); const vec3 DGD = vec3(0.45, 0.20, 0.01); ";
  /* 光翼：aF＝(左右 ±1, 第幾根羽毛 0～1, 層 0～1, 亂數) */
  var WV = "attribute vec4 aF; uniform float uK, uT; varying vec2 vQ; varying vec4 vF; void main(){ vQ = position.xy; vF = aF; float k = clamp(uK * 1.35 - aF.y * 0.35, 0.0, 1.0); k = k * k * (3.0 - 2.0 * k); float i = aF.y, len = mix(mix(1.02, 0.50, i), mix(0.62, 0.34, i), aF.z) * (0.35 + 0.65 * k); float th = mix(0.15, mix(0.42, 2.25, i) - aF.z * 0.05, k) + sin(uT * 2.1 - i * 1.4) * 0.09 * k; vec2 d = vec2(sin(th), cos(th)), n = vec2(d.y, -d.x), r = vec2(0.05 + 0.30 * (1.0 - i) * k, 0.20 * (1.0 - i) * k); vec2 p = r + d * position.y * len + n * position.x * (0.15 + 0.05 * i) * (0.4 + 0.6 * k); vec3 q = vec3(p.x * aF.x, p.y, -0.05 - 0.16 * p.x - 0.03 * aF.z); gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.0); }";
  var WF = COL + "uniform float uK, uT; varying vec2 vQ; varying vec4 vF; void main(){ float y = vQ.y, x = abs(vQ.x) * 2.0, wd = sqrt(clamp(y * 6.0, 0.0, 1.0)) * pow(max(0.0, 1.0 - y), 0.55); float e = wd - x; if (e < 0.0) discard; float ed = smoothstep(0.0, 0.16, e), sh = 1.0 - smoothstep(0.03, 0.10, x), br = 0.5 + 0.5 * sin((x * 7.0 + y * 46.0) + vF.w * 6.0), n = fbm(vec2(y * 3.0 - uT * 1.1 + vF.w * 9.0, x * 2.0)); float a = (0.50 + 0.22 * n + 0.10 * br) * ed + (1.0 - ed) * 0.72 + sh * 0.25; a = min(a, 0.95) * smoothstep(0.02, 0.25, uK); if (a < 0.008) discard; vec3 c = mix(mix(GLD, vec3(1.0, 0.84, 0.46), 0.55), WHT, clamp(0.25 + 0.75 * y * ed + sh * 0.6 + n * 0.25, 0.0, 1.0)); c = mix(c, GLD, (1.0 - ed) * 0.75); gl_FragColor = vec4(c * a, a * 0.88); }";
  /* 雲：貼在鏡頭前，從中央往四周散開 */
  var CV = "varying vec2 vQ; void main(){ vQ = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  var CF = COL + "uniform float uA, uT, uS; varying vec2 vQ; void main(){ float r = length(vQ); if (r > 1.0) discard; vec2 p = vQ * 1.6 + uS * 7.0; float n = fbm(p + vec2(uT * 0.05, 0.0)) * 0.65 + fbm(p * 2.3 - vec2(0.0, uT * 0.07)) * 0.45; float a = smoothstep(0.12, 0.75, n * 1.35 - r * 0.72 + 0.10) * (1.0 - smoothstep(0.65, 1.0, r)) * uA; if (a < 0.006) discard; vec3 c = mix(vec3(0.78, 0.83, 0.93), vec3(1.0, 0.985, 0.95), clamp(n * 1.2 + vQ.y * 0.25, 0.0, 1.0)); gl_FragColor = vec4(c * a, a); }";
  /* 光柱：直立、永遠面向鏡頭；uC 0＝未解鎖（灰藍）、1＝金色 */
  var PV = "uniform vec3 uP; uniform float uW, uHt, uK; varying vec2 vQ; void main(){ vQ = vec2(position.x, position.y * 0.5 + 0.5); vec3 p = uP + vec3(0.0, vQ.y * uHt * uK, 0.0), v = cameraPosition - p; vec3 s = normalize(vec3(v.z, 0.0001, -v.x)); s.y = 0.0; gl_Position = projectionMatrix * viewMatrix * vec4(p + s * position.x * uW, 1.0); }";
  var PF = COL + "uniform float uT, uA, uC, uHt, uW; varying vec2 vQ; void main(){ float x = abs(vQ.x), y = vQ.y, m = y * uHt / max(uW, 0.01) * 0.25; float n = fbm(vec2(vQ.x * 2.0, m - uT * 1.6)), st = smoothstep(0.5, 0.9, fbm(vec2(vQ.x * 9.0, m * 0.6 - uT * 2.4))); float core = 1.0 - smoothstep(0.10, 0.26, x), sh = exp(-x * x * 7.0); float a = max(core, sh * (0.62 + 0.4 * n) + st * sh * 0.4) * pow(1.0 - y, 0.45) * smoothstep(0.0, 0.015, y) * (1.0 - smoothstep(0.8, 1.0, x)); a = clamp(a, 0.0, 0.96) * uA * mix(0.55, 1.0, uC); if (a < 0.006) discard; vec3 g = mix(mix(DGD, GLD, clamp(sh * 1.8, 0.0, 1.0)), WHT, clamp(core * 0.95 + st * 0.3, 0.0, 1.0)), b = mix(vec3(0.24, 0.30, 0.42), vec3(0.72, 0.78, 0.90), core); gl_FragColor = vec4(mix(b, g, uC) * a, a * 0.9); }";

  function LightSky(o) {
    var T = o.THREE, i, s, l, n, p = [], f = [], ix = []; this.o = o; this.tm = { value: 0 }; this.g = new T.Group(); this.g.name = "LightSky"; this.g.userData.mfFx = true; o.scene.add(this.g);
    for (l = 1; l >= 0; l--) { n = l ? 7 : 10; for (s = -1; s <= 1; s += 2) for (i = n - 1; i >= 0; i--) { var b = p.length / 3, r = Math.random(); [[-0.5, 0], [0.5, 0], [-0.5, 1], [0.5, 1]].forEach(function (q) { p.push(q[0], q[1], 0); f.push(s, i / (n - 1), l, r); }); ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } }
    var g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); g.setAttribute("aF", new T.Float32BufferAttribute(f, 4)); g.setIndex(ix); this.wg = this.add(g, WV, WF, { uK: { value: 0 } }, 15); this.wk = 0;
    this.cl = []; var q2 = new T.PlaneGeometry(2, 2); for (i = 0; i < (o.low ? 9 : 15); i++) { var c = this.add(q2, CV, CF, { uA: { value: 0 }, uS: { value: i * 0.37 + 0.1 } }, 60 + i); c.m.material.depthTest = false; c.a = i * 2.39996; c.r = 0.15 + 0.85 * Math.sqrt((i + 0.5) / (o.low ? 9 : 15)); c.z = 0.75 + 0.5 * ((i * 7) % 5) / 5; this.cl.push(c); }
    this.pl = []; for (i = 0; i < PN; i++) this.pl.push(this.add(q2, PV, PF, { uP: { value: new T.Vector3() }, uW: { value: 1 }, uHt: { value: 10 }, uK: { value: 0 }, uA: { value: 0 }, uC: { value: 1 } }, 30)); this.v = new T.Vector3();
  }
  var P = LightSky.prototype; LightSky.MAX = PN;
  P.add = function (geo, vs, fs, u, ord) { u.uT = this.tm; var m = new this.o.THREE.Mesh(geo, E.glowMaterial(this.o.THREE, vs, fs, u)); m.frustumCulled = false; m.renderOrder = ord; m.visible = false; this.g.add(m); return { m: m, u: u }; };
  P.wing = function (k) { this.wk = k; };
  P.cloud = function (cam, k) {
    var on = k > 0.001 || this.wN > 0, H = Math.tan(cam.fov * Math.PI / 360) * 3, W = H * cam.aspect; this.cl.forEach(function (c) {
      c.m.visible = on; if (!on) return; var s = c01((k - 0.42) / 0.58), sp = 0.55 + s * s * 1.15, r = c.r * sp + s * 0.35, a = c01(k / 0.4) * (1 - 0.62 * s); c.m.position.set(Math.cos(c.a) * r * W, Math.sin(c.a) * r * H, -3).applyQuaternion(cam.quaternion).add(cam.position); c.m.quaternion.copy(cam.quaternion); c.m.scale.setScalar(Math.max(W * 0.55, H * 0.8) * c.z * (1 + s * 0.25)); c.u.uA.value = k > 0.001 ? a : 0;
    });
  };
  P.pillar = function (i, p, wd, ht, k, on) { var q = this.pl[i]; if (!q) return; q.u.uP.value.set(p.x, p.y, p.z); q.u.uW.value = wd; q.u.uHt.value = ht; q.u.uK.value = k; q.u.uA.value = c01(k * 3); q.u.uC.value = on ? 1 : 0; q.m.visible = k > 0.001; };
  P.hide = function (i) { for (; i < PN; i++) { this.pl[i].m.visible = false; this.pl[i].u.uA.value = 0; } };
  P.update = function (dt) {
    this.tm.value += dt; var r = this.o.root(), v = this.o.vfx, on = this.wk > 0.01; this.wg.m.visible = on || this.wN > 0; this.wg.u.uK.value = this.wk; this.wg.m.position.set(r.x - Math.sin(r.yaw) * 0.12, r.y + 0.56, r.z - Math.cos(r.yaw) * 0.12); this.wg.m.rotation.y = r.yaw;
    if (on && v && (this.pt = (this.pt || 0) - dt) <= 0) { this.pt = this.o.low ? 0.18 : 0.07; var a = (Math.random() - 0.5) * 2; v.burst({ pos: this.v.set(r.x + Math.cos(r.yaw) * a * 0.8, r.y + 0.4 + Math.random() * 0.7, r.z - Math.sin(r.yaw) * a * 0.8).clone(), count: 1, speed: [0.05, 0.25], life: [0.8, 1.5], size: [0.07, 0.012], color: [0xffffff, 0xffcf5a], up: -0.35, drag: 0.8 }); }
    if (this.wN > 0) { if (--this.wN === 0) { this.hide(0); this.cl.forEach(function (c) { c.m.visible = false; }); } else this.pl[0].m.visible = this.cl[0].m.visible = true; }
  };
  P.warm = function () { if (this.warmed) return; this.warmed = true; this.wN = 4; };
  P.clear = function () { this.wk = 0; this.wg.m.visible = false; this.hide(0); this.cl.forEach(function (c) { c.m.visible = false; c.u.uA.value = 0; }); };
  P.dispose = function () { this.clear(); this.o.scene.remove(this.g); this.g.children.forEach(function (m) { m.geometry.dispose(); m.material.dispose(); }); };
  NS.LightSky = LightSky;
})(window);
