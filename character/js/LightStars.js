/*!
 * LightStars — 光元素特殊技能 2「星盤投影」的特效：金色八芒星標、幾何星象連線、七彩殘影與彩虹光帶、光爆；放置與瞬移規則在 CharacterSkillSystem 的 type: "astral"
 *
 *   var fx = new MFChar.LightStars({ THREE, scene, vfx, camera, low, groundAt, rig: function () { return player.rig } });
 *   fx.aim(點或 null, n)        瞄準中的半透明星標（第 n 顆，0 起算）；點＝{ x, y 星標高度, z, g 地面高度 }
 *   fx.put(點, 手的位置)        放下一顆；fx.leg(起點, 終點, n)  瞬移經過一段：連線＋彩虹光帶＋殘影；fx.boom(n, 半徑)  光爆，星標消失
 *   fx.end()                    星標全部收掉（連線自己淡出）；fx.update(dt)；fx.warm()；fx.clear()；fx.dispose()
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, E = NS.EarthCataclysm, LT = NS.LightTruth, PI = Math.PI, MAX = 3, GN = 7, HOLD = 1.1; if (!E || !LT) return;
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function es(x) { x = c01(x); return x * x * (3 - 2 * x); }
  var COL = E.NOISE + "const vec3 WHT = vec3(1.0, 0.97, 0.88); const vec3 GLD = vec3(1.0, 0.62, 0.10); const vec3 DGD = vec3(0.45, 0.20, 0.01); uniform vec3 uH[7]; vec3 band(float x){ x = clamp(x, 0.0, 6.99); float i = floor(x), f = x - i; vec3 a = uH[0], b = uH[0]; for (int j = 0; j < 7; j++) { if (abs(float(j) - i) < 0.5) a = uH[j]; if (abs(float(j) - min(i + 1.0, 6.0)) < 0.5) b = uH[j]; } return mix(a, b, smoothstep(0.7, 1.0, f)); } ";
  /* 八芒星本體：四長四短的立體切面星 */
  var SV = "varying vec3 vN, vP; varying float vR; void main(){ vP = (modelMatrix * vec4(position, 1.0)).xyz; vN = normalize(mat3(modelMatrix) * normal); vR = length(position.xy); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }";
  var SF = COL + "uniform float uA, uT; varying vec3 vN, vP; varying float vR; void main(){ vec3 n = normalize(vN), v = normalize(cameraPosition - vP); if (dot(n, v) < 0.0) discard; float l = 0.5 + 0.5 * dot(n, normalize(vec3(0.45, 0.8, 0.35))), s = pow(max(0.0, dot(reflect(-v, n), normalize(vec3(0.3, 0.8, 0.5)))), 6.0), c = exp(-vR * vR * 26.0); vec3 k = mix(mix(vec3(0.62, 0.27, 0.01), GLD, smoothstep(0.15, 0.62, l)), vec3(1.0, 0.86, 0.45), smoothstep(0.60, 0.95, l)); k = mix(k, WHT, clamp(s * 0.8 + c * 0.9, 0.0, 1.0)); if (uA < 0.006) discard; gl_FragColor = vec4(k * uA, uA); }";
  /* 面向鏡頭的光暈：八道光芒＋細彩虹環 */
  var QV = "varying vec2 vQ; void main(){ vQ = position.xy; vec4 m = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); m.xy += position.xy * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * m; }";
  var HF = COL + "uniform float uA, uT, uB; varying vec2 vQ; void main(){ float r = length(vQ); if (r > 1.0) discard; float a = atan(vQ.y, vQ.x), sp = a + uT * 0.35; float r4 = pow(abs(cos(sp * 2.0)), 26.0), r8 = pow(abs(sin(sp * 2.0)), 34.0) * 0.6, ry = max(r4, r8) * pow(max(0.0, 1.0 - r), 1.5); float g = exp(-r * r * 9.0) * 0.62; float rr = 0.62 + uB * 0.30, dr = (r - rr) / (0.055 + 0.05 * uB), ring = exp(-dr * dr) * (0.45 + 0.35 * uB); float al = clamp(g + ry * (0.75 + uB) + ring, 0.0, 0.95) * uA * (1.0 - smoothstep(0.9, 1.0, r)); if (al < 0.006) discard; vec3 c = mix(GLD, WHT, clamp(g * (1.1 + uB) + ry * 0.7, 0.0, 1.0)); c = mix(c, band((clamp(dr * 0.4 + 0.5, 0.0, 1.0)) * 7.0), clamp(ring * 1.5 - g, 0.0, 1.0)); gl_FragColor = vec4(c * al, al * 0.85); }";
  /* 地面：八芒星法陣（兩個正方形＋雙環＋刻度）；uB > 0 ＝光爆的擴散環 */
  var DV = "varying vec2 vP; void main(){ vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  var DF = COL + "uniform float uA, uT, uB, uK; varying vec2 vP; float sq(vec2 p, float a){ float c = cos(a), s = sin(a); p = abs(mat2(c, -s, s, c) * p); return abs(max(p.x, p.y) - 0.53); } void main(){ vec2 p = vP / max(uK, 0.05); float r = length(p); if (r > 1.0) discard; float aa = fwidth(r) * 1.4 + 0.004, th = 0.010, a = atan(p.y, p.x), t = uT * 0.4;" +
    " float l = 1.0 - smoothstep(th, th + aa, abs(r - 0.94)); l = max(l, 1.0 - smoothstep(th * 0.7, th * 0.7 + aa, abs(r - 0.77))); l = max(l, 1.0 - smoothstep(th, th + aa, sq(p, t))); l = max(l, 1.0 - smoothstep(th, th + aa, sq(p, t + 0.7854))); l = max(l, 1.0 - smoothstep(th * 0.7, th * 0.7 + aa, abs(r - 0.36))); l = max(l, smoothstep(0.86, 0.95, cos((a + uT * 0.3) * 32.0)) * step(0.80, r) * step(r, 0.91)); l = max(l, (1.0 - smoothstep(0.006, 0.006 + aa, abs(sin((a - t) * 4.0)) * r * 0.25)) * step(0.36, r) * step(r, 0.53) * 0.7);" +
    " float g = exp(-r * r * 4.0) * (0.25 + 0.5 * uB), dk = (1.0 - smoothstep(0.6, 1.0, r)) * 0.18, rb = smoothstep(0.66, 0.74, r) * (1.0 - smoothstep(0.90, 0.97, r)) * uB * 0.8; float al = clamp(max(max(l, g), rb) + dk, 0.0, 0.95) * uA; if (al < 0.006) discard; vec3 c = mix(DGD, mix(GLD, WHT, clamp(l * 0.5 + g, 0.0, 1.0)), clamp(l + g * 1.6, 0.0, 1.0)); c = mix(c, band((r - 0.68) / 0.27 * 7.0), rb * (1.0 - l * 0.6)); gl_FragColor = vec4(c * al, al * 0.88); }";
  /* 線與光帶：aQ＝(沿線 0～1, 寬度 ±1)；uM 0 星象連線、1 預覽虛線、2 彩虹光帶 */
  var LV = "attribute vec2 aQ; uniform vec3 uP, uQ; uniform float uW; varying vec2 vQ; void main(){ vQ = aQ; vec3 p = mix(uP, uQ, aQ.x), d = normalize(uQ - uP + vec3(0.00001)), s = cross(d, cameraPosition - p); s = normalize(s + vec3(0.0, 0.00001, 0.0)); if (s.y < 0.0) s = -s; gl_Position = projectionMatrix * viewMatrix * vec4(p + s * aQ.y * uW, 1.0); }";
  var LF = COL + "uniform float uA, uT, uL, uHd, uM, uW; varying vec2 vQ; void main(){ if (vQ.x > uHd) discard; float m = vQ.x * uL, y = vQ.y, v = abs(y), a, aa = fwidth(y) * 1.2; vec3 c;" +
    " if (uM < 0.5) { float core = 1.0 - smoothstep(0.10, 0.10 + aa, v), sd = 1.0 - smoothstep(0.045, 0.045 + aa, abs(v - 0.62)), tk = smoothstep(0.90, 0.96, cos(m * 6.28318 * 1.6)) * step(v, 0.62) * 0.8, pl = exp(-pow((fract(m / 2.2 - uT * 1.4) - 0.5) * 8.0, 2.0)) * (1.0 - smoothstep(0.1, 0.5, v)), gw = exp(-v * v * 4.0) * 0.42; float b = clamp(core + sd * 0.85 + tk + pl + gw, 0.0, 1.0); a = max(b, (1.0 - smoothstep(0.6, 1.0, v)) * 0.34); c = mix(DGD, mix(GLD, WHT, clamp(core + pl, 0.0, 1.0)), clamp(b * 1.5, 0.0, 1.0)); }" +
    " else if (uM < 1.5) { float f = fract(m * 2.2 - uT * 1.2), d = length(vec2((f - 0.5) / 2.2 / uW, y)); a = (1.0 - smoothstep(0.55, 0.95, d)); c = mix(DGD, mix(GLD, WHT, 1.0 - smoothstep(0.0, 0.5, d)), 1.0 - smoothstep(0.5, 0.9, d)); }" +
    " else { float n = fbm(vec2(m * 0.9 - uT * 6.0, y * 5.0)), st = smoothstep(0.35, 0.75, fbm(vec2(m * 0.5 - uT * 9.0, y * 16.0 + 3.0))); a = (0.34 + 0.36 * n + 0.30 * st) * (1.0 - smoothstep(0.80, 1.0, v)) * smoothstep(0.0, 0.08, vQ.x) * (0.45 + 0.55 * vQ.x); c = mix(band((0.5 - y * 0.5) * 7.0), WHT, st * 0.35); }" +
    " a = min(a, 0.96) * uA; if (a < 0.006) discard; gl_FragColor = vec4(c * a, a * 0.88); }";
  /* 七彩殘影：角色的蒙皮模型，骨架停在瞬移當下的姿勢 */
  var KV = "#include <common>\n#include <skinning_pars_vertex>\nuniform vec3 uP0, uTo; uniform float uYaw; varying vec3 vWp, vWn;\nvoid main(){\n#include <beginnormal_vertex>\n#include <skinbase_vertex>\n#include <skinnormal_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\n float c = cos(uYaw), s = sin(uYaw); mat3 R = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); vWp = R * (transformed - uP0) + uTo; vWn = normalize(R * objectNormal); gl_Position = projectionMatrix * viewMatrix * vec4(vWp, 1.0); }";
  var KF = COL + "uniform float uA, uT, uI; varying vec3 vWp, vWn; void main(){ float f = 1.0 - abs(dot(normalize(vWn), normalize(cameraPosition - vWp))); vec3 h = band(uI + 0.3); float ln = 0.5 + 0.5 * sin(vWp.y * 42.0 - uT * 14.0); float a = (0.46 + 0.50 * pow(f, 1.6) + 0.10 * ln) * uA; if (a < 0.006) discard; gl_FragColor = vec4(mix(h, WHT, smoothstep(0.62, 1.0, f) * 0.75) * a, a * 0.85); }";

  function starGeo(T) {
    var N = 16, R = [0.34, 0.095, 0.235, 0.095], Z = 0.085, p = [], i, s, a, b, g = new T.BufferGeometry(); function v(i) { var t = i / N * 2 * PI, r = R[i % 4]; return [Math.sin(t) * r, Math.cos(t) * r, 0]; }
    for (i = 0; i < N; i++) for (s = 1; s >= -1; s -= 2) { a = v(i); b = v(i + 1); if (s > 0) p.push(0, 0, Z, b[0], b[1], 0, a[0], a[1], 0); else p.push(0, 0, -Z, a[0], a[1], 0, b[0], b[1], 0); }
    g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g;
  }
  function strip(T, n) { var q = [], p = [], ix = [], i, g = new T.BufferGeometry(); for (i = 0; i <= n; i++) { p.push(i / n, -1, 0, i / n, 1, 0); q.push(i / n, -1, i / n, 1); if (i < n) { var b = i * 2; ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } } g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); g.setAttribute("aQ", new T.Float32BufferAttribute(q, 2)); g.setIndex(ix); return g; }

  function LightStars(o) {
    var T = o.THREE, i; this.o = o; this.tm = { value: 0 }; this.hue = { value: LT.HUE.map(function (h) { return new T.Vector3().fromArray(h); }) }; this.g = new T.Group(); this.g.name = "LightStars"; this.g.userData.mfFx = true; o.scene.add(this.g);
    this.geo = { star: starGeo(T), quad: new T.PlaneGeometry(2, 2), flat: new T.PlaneGeometry(2, 2).rotateX(-PI / 2), line: strip(T, 20) };
    this.stars = []; this.lines = []; this.ghosts = []; this.gi = 0; this.pts = []; for (i = 0; i <= MAX; i++) this.stars.push(this.star(i));      // 最後一顆＝瞄準預覽
    this.dots = [this.line(1, 0.09), this.line(1, 0.09)]; this.legs = []; this.rib = []; for (i = 0; i < MAX; i++) { this.legs.push(this.line(0, 0.105)); this.rib.push(this.line(2, 0.55)); } this.close = this.line(0, 0.07); this.spk = []; for (i = 0; i < MAX; i++) this.spk.push(this.line(0, 0.05));
  }
  var P = LightStars.prototype;
  P.add = function (geo, vs, fs, u, ord) { u.uT = this.tm; u.uH = this.hue; if (!u.uA) u.uA = { value: 0 }; var m = new this.o.THREE.Mesh(geo, E.glowMaterial(this.o.THREE, vs, fs, u)); m.frustumCulled = false; m.renderOrder = ord; m.visible = false; this.g.add(m); return { m: m, u: u }; };
  P.star = function (n) {
    var T = this.o.THREE, S = { n: n, on: false, k: 0, a: 0, b: 0, boom: -1, p: new T.Vector3(), g: 0, from: new T.Vector3(), fly: 1 };
    S.body = this.add(this.geo.star, SV, SF, {}, 22); S.halo = this.add(this.geo.quad, QV, HF, { uB: { value: 0 } }, 21); S.disc = this.add(this.geo.flat.clone(), DV, DF, { uB: { value: 0 }, uK: { value: 1 } }, 13); S.disc.m.material.polygonOffset = true; S.disc.m.material.polygonOffsetFactor = S.disc.m.material.polygonOffsetUnits = -4; S.th = this.line(1, 0.05);
    if (n < MAX) { S.num = LT.prototype.badge.call(this, n); S.num.renderOrder = 24; S.num.visible = false; this.g.add(S.num); } return S;
  };
  P.line = function (mode, wd) { var T = this.o.THREE, L = this.add(this.geo.line, LV, LF, { uP: { value: new T.Vector3() }, uQ: { value: new T.Vector3() }, uW: { value: wd }, uL: { value: 1 }, uHd: { value: 1 }, uM: { value: mode } }, mode === 2 ? 17 : 19); L.t = -1; this.lines.push(L); return L; };
  P.setLine = function (L, a, b) { L.u.uP.value.copy(a); L.u.uQ.value.copy(b); L.u.uL.value = a.distanceTo(b); };
  P.lay = function (S, r) { var d = S.disc.m; if (this.o.groundAt) E.drape(this.o.THREE, d, { x: S.p.x, y: S.g, z: S.p.z }, r, this.o.groundAt, true); d.position.set(S.p.x, S.g + 0.035, S.p.z); d.scale.set(r, 1, r); };
  /** 瞄準預覽 */
  P.aim = function (q, n) {
    var S = this.stars[MAX]; S.on = !!q; if (!q) return; S.k = 1; S.fly = 1; S.a = 0.62; if (Math.hypot(S.p.x - q.x, S.p.y - q.y, S.p.z - q.z) > 0.02 || !S.laid) { S.p.set(q.x, q.y, q.z); S.g = q.g; this.lay(S, 0.8); S.laid = true; }
  };
  P.put = function (q, from) {
    var S = this.stars[this.pts.length]; if (!S) return; this.pts.push(q); this.aim(null); S.on = true; S.boom = -1; S.k = 0; S.fly = 0; S.a = 1; S.p.set(q.x, q.y, q.z); S.g = q.g; S.from.copy(from || S.p); this.lay(S, 0.95);
    if (S.n > 0) { var L = this.dots[S.n - 1]; this.setLine(L, this.stars[S.n - 1].p, S.p); L.t = 0; L.u.uHd.value = 0; L.on = true; }
  };
  /** 瞬移經過第 n 段：a、b 是身體中心 */
  P.leg = function (a, b, n) {
    var T = this.o.THREE, i, c = this.o.low ? 1 : 2, A = new T.Vector3(a.x, a.y, a.z), B = new T.Vector3(b.x, b.y, b.z), L = this.legs[n], R = this.rib[n], yaw = Math.atan2(b.x - a.x, b.z - a.z); [L, R].forEach(function (q) { this.setLine(q, A, B); q.t = 0; q.on = true; q.u.uHd.value = 0; }, this);
    if (n > 0) this.dots[n - 1].on = false; if (n === 0) this.fig = 0; for (i = 0; i < c; i++) this.ghost(new T.Vector3().lerpVectors(A, B, (i + 0.35) / c), yaw, i * 0.03);
    if (n === this.pts.length - 1) for (i = 1; i < n; i++) if (this.pts.length > 1) { this.setLine(this.legs[i], this.stars[i - 1].p, this.stars[i].p); this.legs[i].t = 0; this.legs[i].on = true; }      // 最後一顆：前面的連線重新亮起，組成完整星象
    if (n === this.pts.length - 1 && this.pts.length === MAX) { var S = this.stars, o = new T.Vector3().add(S[0].p).add(S[1].p).add(S[2].p).multiplyScalar(1 / 3); this.setLine(this.close, S[2].p, S[0].p); this.close.t = -0.12; this.close.on = true; this.close.u.uHd.value = 0; for (i = 0; i < MAX; i++) { this.setLine(this.spk[i], S[i].p, o); this.spk[i].t = -0.2; this.spk[i].on = true; this.spk[i].u.uHd.value = 0; } }
  };
  P.body = function () { var rig = this.o.rig && this.o.rig(), best = null, n = 0; if (!rig || !rig.root) return null; if (this.skRig === rig) return this.skin; rig.root.traverse(function (m) { if (m.isSkinnedMesh && m.skeleton && m.geometry.attributes.normal && !m.userData.waterSkin && !m.userData.fireSkin && !m.userData.lightGhost && m.geometry.attributes.position.count > n) { n = m.geometry.attributes.position.count; best = m; } }); this.skRig = rig; this.skin = best; this.ghosts.forEach(function (G) { this.g.remove(G.m); G.m.material.dispose(); if (G.sk.boneTexture) G.sk.boneTexture.dispose(); }, this); this.ghosts = []; return best; };
  P.ghost = function (to, yaw, late) {
    var T = this.o.THREE, src = this.body(), rig = this.o.rig && this.o.rig(), G, i; if (!src) return; for (i = 0; i < this.ghosts.length; i++) if (!this.ghosts[i].on) { G = this.ghosts[i]; break; }
    if (!G && this.ghosts.length < GN) {
      G = { on: false, i: this.ghosts.length, u: { uA: { value: 0 }, uT: this.tm, uH: this.hue, uI: { value: this.ghosts.length }, uP0: { value: new T.Vector3() }, uTo: { value: new T.Vector3() }, uYaw: { value: 0 } } }; var mt = E.glowMaterial(T, KV, KF, G.u); mt.skinning = true; mt.side = T.FrontSide; var m = G.m = new T.SkinnedMesh(src.geometry, mt), sk = G.sk = new T.Skeleton(src.skeleton.bones, src.skeleton.boneInverses); sk.update = function () {};
      m.skeleton = sk; m.bindMatrix.copy(src.bindMatrix); m.bindMatrixInverse.identity(); m.updateMatrixWorld = function () {}; m.frustumCulled = false; m.renderOrder = 12; m.userData.lightGhost = true; m.visible = false; this.g.add(m); this.ghosts.push(G);
    }
    if (!G) { G = this.ghosts[this.gi++ % this.ghosts.length]; } var ss = src.skeleton, e = rig.root; while (e.parent && e.parent !== this.o.scene) e = e.parent; if (!ss.boneMatrices) return;
    G.sk.boneMatrices.set(ss.boneMatrices.subarray ? ss.boneMatrices.subarray(0, G.sk.boneMatrices.length) : ss.boneMatrices); if (G.sk.boneTexture) G.sk.boneTexture.needsUpdate = true;      // 骨架貼圖由渲染器第一次畫的時候建立
    var q = this.o.root(); G.u.uP0.value.set(q.x, q.y + 0.75, q.z); G.u.uTo.value.copy(to); G.u.uYaw.value = yaw - q.yaw; G.on = true; G.t = -(late || 0);
  };
  P.boom = function (n, R) {
    var S = this.stars[n], v = this.o.vfx, T = this.o.THREE; if (!S) return; S.boom = 0; S.fly = 1; S.k = 1; S.R = R; this.lay(S, R);
    if (v) { v.burst({ pos: S.p.clone(), count: this.o.low ? 16 : 40, speed: [2, 6.5], life: [0.45, 1.0], size: [0.13, 0.02], color: [0xffffff, 0xffc83a], up: 0.3, drag: 2.6 }); [0xff5a50, 0xffc83a, 0x5fe07a, 0x4fb8ff, 0xb070ff].forEach(function (c) { v.burst({ pos: new T.Vector3(S.p.x, S.p.y, S.p.z), count: this.o.low ? 2 : 5, speed: [1.5, 4.5], life: [0.6, 1.2], size: [0.10, 0.02], color: c, up: 0.5, drag: 2 }); }, this); }
  };
  P.end = function () { this.pts = []; this.aim(null); this.stars.forEach(function (S) { if (S.boom < 0) S.on = false; }); this.dots.forEach(function (L) { L.on = false; }); };
  P.update = function (dt) {
    var t = (this.tm.value += dt), self = this, v = this.o.vfx, T = this.o.THREE;
    this.stars.forEach(function (S) {
      var pv = S.n === MAX, A, bk = 0; if (S.on) S.vis = Math.min(1, (S.vis || 0) + dt * 8); else S.vis = Math.max(0, (S.vis || 0) - dt * 5);
      if (S.fly < 1) { S.fly = Math.min(1, S.fly + dt / 0.24); if (S.fly >= 1 && v) v.burst({ pos: S.p.clone(), count: self.o.low ? 6 : 16, speed: [0.6, 2.4], life: [0.4, 0.9], size: [0.09, 0.02], color: [0xffffff, 0xffcf5a], up: 0.4, drag: 2 }); }
      if (S.boom >= 0) { S.boom += dt; bk = c01(S.boom / 0.55); if (bk >= 1) { S.boom = -1; S.on = false; S.vis = 0; } }
      A = S.vis * S.a; var show = A > 0.01 || self.wN > 0; [S.body.m, S.halo.m, S.disc.m, S.th.m].forEach(function (m) { m.visible = show; }); if (S.num) S.num.visible = show && S.fly >= 1 && S.boom < 0; if (!show) return;
      var e = es(S.fly), p = S.body.m.position, pop = S.fly >= 1 ? (S.k = Math.min(1, S.k + dt * 3.5)) : 0, bob = pv || S.boom >= 0 ? 0 : Math.sin(t * 2 + S.n * 2.1) * 0.05 * pop; p.lerpVectors(S.from, S.p, S.fly >= 1 ? 1 : e); if (S.fly < 1) p.y += Math.sin(PI * e) * 0.5; else p.y += bob;
      var z = S.fly < 1 ? 0.35 + 0.4 * e : 0.75 + 0.35 * es(pop) + 0.35 * Math.sin(PI * pop) * (pv ? 0 : 1); if (S.boom >= 0) z = 1.1 + bk * 1.1; S.body.m.scale.setScalar(z); S.body.m.rotation.y = (self.o.camera ? Math.atan2(self.o.camera.position.x - p.x, self.o.camera.position.z - p.z) : 0) + Math.sin(t * 1.7 + S.n * 1.3) * 0.6; S.body.u.uA.value = A * (S.boom >= 0 ? 1 - es(bk * 2.2) : 1);
      S.halo.m.position.copy(p); S.halo.m.scale.setScalar(S.boom >= 0 ? 0.9 + 1.4 * (1 - Math.pow(1 - bk, 3)) : (0.78 + 0.04 * Math.sin(t * 5 + S.n)) * (0.6 + 0.4 * e)); S.halo.u.uB.value = S.boom >= 0 ? 1 : 0; S.halo.u.uA.value = A * (S.boom >= 0 ? Math.pow(1 - bk, 1.8) : 0.9);
      S.disc.u.uB.value = S.boom >= 0 ? 1 : 0; S.disc.u.uK.value = S.boom >= 0 ? 0.25 + 0.75 * (1 - Math.pow(1 - bk, 2.6)) : pv ? 1 : Math.max(0.05, es(pop)); S.disc.u.uA.value = A * (S.boom >= 0 ? 1 - bk * bk : S.fly < 1 ? 0 : 0.8);
      S.th.u.uP.value.set(S.p.x, S.g + 0.05, S.p.z); S.th.u.uQ.value.set(S.p.x, S.p.y - 0.3, S.p.z); S.th.u.uL.value = Math.max(0.1, S.p.y - S.g - 0.35); S.th.u.uA.value = S.boom >= 0 || S.fly < 1 ? 0 : A * 0.75;
      if (S.num) { S.num.position.set(S.p.x, S.p.y + 0.58 + bob, S.p.z); S.num.scale.setScalar(0.34 * es(pop) + 0.001); S.num.material.opacity = A; }
      if (S.boom < 0 && S.fly >= 1 && v && !pv && (S.dt = (S.dt || 0) - dt) <= 0) { S.dt = self.o.low ? 0.35 : 0.14; v.burst({ pos: new T.Vector3(S.p.x + (Math.random() - 0.5) * 0.5, S.p.y + (Math.random() - 0.5) * 0.4, S.p.z + (Math.random() - 0.5) * 0.5), count: 1, speed: [0.05, 0.2], life: [0.7, 1.4], size: [0.06, 0.01], color: [0xffffff, 0xffcf5a], up: -0.15, drag: 0.6 }); }
    });
    this.lines.forEach(function (L) {
      var M = L.u.uM.value; if (self.stars.some(function (S) { return S.th === L; })) return; if (L.t === -1 && !L.on) { L.m.visible = self.wN > 0; return; }
      if (M === 1) { L.u.uHd.value = Math.min(1.01, L.u.uHd.value + dt * 3); L.u.uA.value += ((L.on ? 0.95 : 0) - L.u.uA.value) * Math.min(1, dt * 9); if (!L.on && L.u.uA.value < 0.02) { L.t = -1; L.u.uA.value = 0; } }
      else { L.t += dt; L.u.uHd.value = L.t <= 0 ? 0 : Math.min(1.01, L.t / 0.11); var life = M === 2 ? 0.75 : HOLD + (L === self.close || self.spk.indexOf(L) >= 0 ? -0.1 : 0.35); L.u.uA.value = L.t <= 0 ? 0 : 1 - es((L.t - life * 0.45) / (life * 0.55)); if (M === 2) L.u.uA.value *= 0.9; if (L.t > life) { L.t = -1; L.on = false; L.u.uA.value = 0; } }
      L.m.visible = L.u.uA.value > 0.01 || self.wN > 0;
    });
    this.ghosts.forEach(function (G) { if (!G.on) { G.m.visible = self.wN > 0; G.u.uA.value = 0; return; } G.t += dt; var k = c01(G.t / 1.2); G.u.uA.value = G.t < 0 ? 0 : 1 - es(k); G.m.visible = G.t >= 0; if (k >= 1) { G.on = false; G.m.visible = false; } });
    if (this.wN > 0) this.wN--;
  };
  /** 光元素導師登場時先把材質畫一次（透明），第一次施放才不會卡頓 */
  P.warm = function () { var rig = this.o.rig && this.o.rig(); if (!rig || this.wR === rig || this.pts.length || !this.body()) return; this.wR = rig; this.ghost(new this.o.THREE.Vector3(0, -50, 0), 0, 0); if (this.ghosts[0]) this.ghosts[0].on = false; this.wN = 3; };
  P.clear = function () { this.end(); this.stars.forEach(function (S) { S.on = false; S.vis = 0; S.boom = -1; }); this.lines.forEach(function (L) { L.on = false; L.t = -1; L.u.uA.value = 0; }); this.ghosts.forEach(function (G) { G.on = false; }); };
  P.dispose = function () { this.clear(); this.o.scene.remove(this.g); this.g.traverse(function (m) { if (m.geometry && !m.isSkinnedMesh) m.geometry.dispose(); if (m.material) { if (m.material.map) m.material.map.dispose(); m.material.dispose(); } if (m.isSkinnedMesh && m.skeleton.boneTexture) m.skeleton.boneTexture.dispose(); }); };
  NS.LightStars = LightStars;
})(window);
