/*!
 * LightTruth — 光元素特殊技能 1「真理光束」：掌心射出純白金色光束，照到機關就折射出七彩稜鏡光譜，並顯示隱形的金色電路與開關順序
 *   可以照的機關由頁面提供（CharacterSkillSystem 的 o.truths()）：
 *     { id, name, x, y, z（要照的那一點）, r, links: [{ x, y, z, mark }] }   links 依開關順序排列；mark 省略＝顯示順序數字，也可以給 MechLog 的圖案（drop、flame…）表示需要什麼元素
 *   t.beam(起點, 終點, 照到的機關或 null, dt)   每幀呼叫；t.end() 收掉光束；t.update(dt)
 *   照到 0.35 秒後開始顯示，每一段 0.4 秒；光束離開後電路再停留 KEEP 秒
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, E = NS.EarthCataclysm, PI = Math.PI, KEEP = 10, WAIT = 0.35, SEG = 0.4, MAXL = 7; if (!E) return;
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function es(x) { x = c01(x); return x * x * (3 - 2 * x); }
  var HUE = [[0.95, 0.10, 0.09], [1.0, 0.36, 0.03], [0.98, 0.70, 0.05], [0.10, 0.68, 0.20], [0.03, 0.55, 0.90], [0.14, 0.22, 0.95], [0.52, 0.13, 0.90]], HEX = ["#ff4b46", "#ff9a2e", "#ffd83a", "#4fd873", "#3cc2ff", "#6f7dff", "#c06cff"];
  var COL = E.NOISE + "const vec3 WHT = vec3(1.0, 0.97, 0.88); const vec3 GLD = vec3(1.0, 0.62, 0.10); const vec3 DGD = vec3(0.45, 0.20, 0.01); vec3 hue(float x){ return clamp(abs(fract(x + vec3(0.0, 0.6667, 0.3333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); } ";
  /* 光束：aQ＝(沿光束 0～1, 寬度 ±1) */
  var BV = "attribute vec2 aQ; uniform vec3 uP, uQ; uniform float uW; varying vec2 vQ; void main(){ vQ = aQ; vec3 p = mix(uP, uQ, aQ.x), d = normalize(uQ - uP + vec3(0.00001)), s = normalize(cross(d, cameraPosition - p)); gl_Position = projectionMatrix * viewMatrix * vec4(p + s * aQ.y * uW, 1.0); }";
  var BF = COL + "uniform float uT, uA, uL; varying vec2 vQ; void main(){ float m = vQ.x * uL, y = vQ.y, v = abs(y); float n = fbm(vec2(m * 1.3 - uT * 11.0, y * 3.0)), n2 = fbm(vec2(m * 3.4 - uT * 19.0, y * 6.0 + 4.0)); float h1 = abs(y - 0.30 * sin(m * 3.2 - uT * 9.0)), h2 = abs(y + 0.30 * sin(m * 3.2 - uT * 9.0));" +
    " float core = 1.0 - smoothstep(0.15, 0.31, v + (n - 0.5) * 0.05), sh = exp(-v * v * 9.0) * (0.55 + 0.6 * n), hx = (1.0 - smoothstep(0.02, 0.07, h1)) * 0.75 + (1.0 - smoothstep(0.02, 0.07, h2)) * 0.55, sp = smoothstep(0.66, 0.80, n2) * exp(-v * v * 4.0), pr = exp(-pow((v - 0.60) * 7.0, 2.0)) * (0.20 + 0.25 * n); float ends = smoothstep(0.0, 0.02, vQ.x);" +
    " float a = clamp(max(max(core, sh * 0.85), max(hx, sp)) + pr * 0.6, 0.0, 0.97) * ends * uA * (1.0 - smoothstep(0.82, 1.0, v)); if (a < 0.006) discard; vec3 c = mix(mix(DGD, GLD, clamp(sh * 1.6 + hx, 0.0, 1.0)), WHT, clamp(core + sp * 0.8 + hx * 0.35, 0.0, 1.0)); c = mix(c, hue(0.62 - (v - 0.45) * 2.0 + 0.1 * sin(m)), pr * (1.0 - core) * 1.5); gl_FragColor = vec4(c * a, a * 0.92); }";
  /* 神聖幾何陣：掌心與照射點；六芒星、雙環、刻度 */
  var QV = "varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  var GF = COL + "uniform float uT, uA, uK; uniform vec3 uC; varying vec2 vP; float tri(vec2 p, float a){ float c = cos(a), s = sin(a); p = mat2(c, -s, s, c) * p; float d = -1.0; for (int i = 0; i < 3; i++){ float t = float(i) * 2.0944; d = max(d, dot(p, vec2(sin(t), cos(t)))); } return abs(d - 0.36); } void main(){ float r = length(vP), R = 1.0; if (r > R) discard; vec2 p = vP / max(uK, 0.05); r = length(p); if (r > 1.0) discard; float a = atan(p.y, p.x), aa = fwidth(r) * 1.4 + 0.004;" +
    " float l = 1.0 - smoothstep(0.012, 0.012 + aa, abs(r - 0.92)); l = max(l, 1.0 - smoothstep(0.008, 0.008 + aa, abs(r - 0.76))); l = max(l, (1.0 - smoothstep(0.012, 0.012 + aa, tri(p, uT * 0.7))) * step(r, 0.76)); l = max(l, (1.0 - smoothstep(0.012, 0.012 + aa, tri(p, uT * 0.7 + 3.14159))) * step(r, 0.76)); l = max(l, (1.0 - smoothstep(0.008, 0.008 + aa, abs(r - 0.30)))); float tk = smoothstep(0.86, 0.95, cos((a - uT * 0.5) * 24.0)) * step(0.79, r) * step(r, 0.89); l = max(l, tk);" +
    " float g = exp(-r * r * 5.0) * 0.42, dk = (1.0 - smoothstep(0.55, 1.0, r)) * 0.18; float al = clamp(max(l, g) + dk, 0.0, 0.95) * uA; if (al < 0.006) discard; gl_FragColor = vec4(mix(DGD, mix(uC, WHT, clamp(l * 0.55 + g, 0.0, 1.0)), clamp(l + g * 1.6, 0.0, 1.0)) * al, al * 0.88); }";
  /* 稜鏡折射的光譜：第 n 道射向第 n 個開關 */
  var RV = "attribute vec3 aQ; uniform vec3 uO; uniform vec3 uE[7]; uniform float uK[7]; varying vec2 vQ; varying float vN, vKk; void main(){ int i = int(aQ.z + 0.5); vec3 e = uO; float k = 0.0; for (int j = 0; j < 7; j++) if (j == i) { e = uE[j]; k = uK[j]; } vQ = aQ.xy; vN = aQ.z; vKk = k; vec3 p = mix(uO, e, aQ.x * k), d = normalize(e - uO + vec3(0.00001)), s = normalize(cross(d, cameraPosition - p)); gl_Position = projectionMatrix * viewMatrix * vec4(p + s * aQ.y * (0.045 + 0.13 * aQ.x), 1.0); }";
  var RF = COL + "uniform float uT, uA; uniform vec3 uH[7]; varying vec2 vQ; varying float vN, vKk; void main(){ if (vKk < 0.01) discard; vec3 h = vec3(1.0); for (int j = 0; j < 7; j++) if (abs(float(j) - vN) < 0.5) h = uH[j]; float v = abs(vQ.y), n = fbm(vec2(vQ.x * 9.0 - uT * 5.0 + vN * 7.0, vQ.y * 2.0)); float a = clamp(exp(-v * v * 5.0) * (0.55 + 0.7 * n) + (1.0 - smoothstep(0.08, 0.24, v)) * 0.6, 0.0, 0.95) * (1.0 - smoothstep(0.85, 1.0, v)) * (1.0 - 0.45 * vQ.x) * uA; if (a < 0.006) discard; gl_FragColor = vec4(mix(h, WHT, (1.0 - smoothstep(0.02, 0.16, v)) * 0.6) * a, a * 0.85); }";
  /* 稜鏡後方散開的彩虹光扇：七色帶，朝著光束前進的方向 */
  var SV = "attribute vec2 aQ; uniform vec3 uO, uD; uniform float uLn, uA; varying vec2 vQ; void main(){ vQ = aQ; vec3 s = normalize(cross(uD, cameraPosition - uO)); float u = aQ.x * uLn * (0.4 + 0.6 * uA); gl_Position = projectionMatrix * viewMatrix * vec4(uO + uD * u + s * aQ.y * (0.06 + u * 0.60), 1.0); }";
  var SF = COL + "uniform float uT, uA; uniform vec3 uH[7]; varying vec2 vQ; void main(){ float u = vQ.x, x = (vQ.y * 0.5 + 0.5) * 7.0, i = floor(clamp(x, 0.0, 6.99)), f = x - i; vec3 a0 = uH[0], b0 = uH[0]; for (int j = 0; j < 7; j++) { if (abs(float(j) - i) < 0.5) a0 = uH[j]; if (abs(float(j) - min(i + 1.0, 6.0)) < 0.5) b0 = uH[j]; } vec3 h = mix(a0, b0, smoothstep(0.75, 1.0, f)); float n = fbm(vec2(x * 1.6, u * 3.0 - uT * 2.2)); float a = pow(max(0.0, 1.0 - u), 1.1) * smoothstep(0.0, 0.05, u) * (0.62 + 0.5 * n) * (1.0 - smoothstep(0.90, 1.0, abs(vQ.y))) * uA; a = min(a, 0.92); if (a < 0.006) discard; gl_FragColor = vec4(mix(h, WHT, 0.65 * exp(-u * 9.0)) * a, a * 0.88); }";
  /* 金色電路：aQ＝(沿線距離公尺, ±1)；兩條平行細線，中間有往前跑的光點 */
  var CV = "attribute vec2 aQ; varying vec2 vQ; void main(){ vQ = aQ; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  var CF = COL + "uniform float uT, uA, uHd; varying vec2 vQ; void main(){ float m = vQ.x, v = abs(vQ.y); if (m > uHd) discard; float aa = fwidth(vQ.y) * 1.3; float ln = 1.0 - smoothstep(0.10, 0.10 + aa, abs(v - 0.46)); float f = fract(m / 1.5 - uT * 1.3), pl = exp(-pow((f - 0.5) * 9.0, 2.0)) * (1.0 - smoothstep(0.12, 0.40, v)); float hd = exp(-(uHd - m) * 3.0) * (1.0 - smoothstep(0.3, 1.0, v)), gw = exp(-v * v * 3.0) * 0.30, dk = (1.0 - smoothstep(0.55, 1.0, v)) * 0.42;" +
    " float b = clamp(ln * (0.75 + 0.25 * sin(m * 4.0 - uT * 6.0)) + pl + hd + gw, 0.0, 1.0), al = clamp(max(b, dk), 0.0, 0.96) * uA; if (al < 0.006) discard; gl_FragColor = vec4(mix(DGD, mix(GLD, WHT, clamp(pl + hd * 0.9 + ln * 0.25, 0.0, 1.0)), clamp(b * 1.4, 0.0, 1.0)) * al, al * 0.9); }";

  function strip(T, n, S, three) { var q = [], p = [], ix = [], s, i, g = new T.BufferGeometry(); for (s = 0; s < S; s++) for (i = 0; i <= n; i++) { var b = p.length / 3; p.push(i / n, -1, s, i / n, 1, s); if (three) q.push(i / n, -1, s, i / n, 1, s); else q.push(i / n, -1, i / n, 1); if (i < n) ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); g.setAttribute("aQ", new T.Float32BufferAttribute(q, three ? 3 : 2)); g.setIndex(ix); return g; }
  function LightTruth(o) {
    var T = o.THREE, self = this, V = function (v) { return { value: v }; }, i; this.o = o; this.tm = V(0); this.shown = {}; this.a = 0; this.on = false; this.g = new T.Group(); this.g.name = "LightTruth"; this.g.userData.mfFx = true; o.scene.add(this.g);
    function add(geo, vs, fs, u, ord, off) { u.uT = self.tm; var mt = E.glowMaterial(T, vs, fs, u); if (off) { mt.polygonOffset = true; mt.polygonOffsetFactor = mt.polygonOffsetUnits = -4; } var m = new T.Mesh(geo, mt); m.frustumCulled = false; m.renderOrder = ord; m.visible = false; self.g.add(m); return m; } this.add = add;
    this.bu = { uP: V(new T.Vector3()), uQ: V(new T.Vector3()), uW: V(0.20), uA: V(0), uL: V(1) }; this.bm = add(strip(T, 32, 1), BV, BF, this.bu, 20); this.quad = new T.PlaneGeometry(2, 2);
    this.pu = { uA: V(0), uK: V(0), uC: V(new T.Color(1, 0.62, 0.10)) }; this.pm = add(this.quad, QV, GF, this.pu, 21); this.hu = { uA: V(0), uK: V(0), uC: V(new T.Color(1, 0.62, 0.10)) }; this.hm = add(this.quad, QV, GF, this.hu, 21);
    var E7 = [], K7 = [], H7 = []; for (i = 0; i < MAXL; i++) { E7.push(new T.Vector3()); K7.push(0); H7.push(new T.Vector3().fromArray(HUE[i])); } this.ru = { uO: V(new T.Vector3()), uE: V(E7), uK: V(K7), uH: V(H7), uA: V(0) }; this.rm = add(strip(T, 10, MAXL, true), RV, RF, this.ru, 19); this.rk = 0;
    this.fu = { uO: V(new T.Vector3()), uD: V(new T.Vector3(0, 0, 1)), uLn: V(3.2), uA: V(0), uH: V(H7) }; this.fm = add(strip(T, 14, 1), SV, SF, this.fu, 18); this.fk = 0;
  }
  var P = LightTruth.prototype;
  LightTruth.HUE = HUE; LightTruth.HEX = HEX;
  P.badge = function (n, mark, multi) {      // 開關順序：金邊圓牌＋數字（或圖案），顏色和那一道光譜相同
    var T = this.o.THREE, cv = w.document.createElement("canvas"), c = cv.getContext("2d"), t; cv.width = cv.height = 128; c.beginPath(); c.arc(64, 64, 54, 0, 7); c.fillStyle = "rgba(38,26,6,.88)"; c.fill(); c.lineWidth = 9; c.strokeStyle = HEX[n % MAXL]; c.stroke(); c.beginPath(); c.arc(64, 64, 46, 0, 7); c.lineWidth = 3; c.strokeStyle = "#ffe9b0"; c.stroke(); c.fillStyle = "#fffaf0";
    if (mark && NS.MechLog) NS.MechLog.draw(c, mark, 64, 64, 27); else { c.font = "bold 64px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(String(n + 1), 64, 68); } t = new T.CanvasTexture(cv); t.encoding = T.sRGBEncoding; return new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false, opacity: 0, toneMapped: false }));
  };
  /** 走線：像電路板，先直走、45 度轉角、再直走；貼著地面 */
  P.wire = function (tr) {
    var T = this.o.THREE, at = this.o.groundAt, pts = [], stops = [], L = 0, self = this, i; function gy(x, z, y) { var h = at ? at(x, z, y + 0.6) : 0; return (h == null || Math.abs(h - y) > 1.2 ? y : h) + 0.045; } var y0 = tr.gy != null ? tr.gy : tr.links[0].y || 0, cur = [tr.x, tr.z]; pts.push(cur);
    tr.links.forEach(function (l, n) { var dx = l.x - cur[0], dz = l.z - cur[1], ax = Math.abs(dx), az = Math.abs(dz), d = Math.min(ax, az), sx = Math.sign(dx), sz = Math.sign(dz), e = [l.x, l.z], h; if (d > 0.3) { if (ax > az) { h = (ax - az) / 2; pts.push([cur[0] + sx * h, cur[1]], [cur[0] + sx * (h + d), cur[1] + sz * d]); } else { h = (az - ax) / 2; pts.push([cur[0], cur[1] + sz * h], [cur[0] + sx * d, cur[1] + sz * (h + d)]); } } pts.push(e); stops.push(pts.length - 1); cur = e; });
    var P0 = [], Q = [], ix = [], W = 0.11, sl = []; for (i = 0; i < pts.length - 1; i++) {
      var A = pts[i], B = pts[i + 1], x = B[0] - A[0], z = B[1] - A[1], d = Math.hypot(x, z); sl[i] = L; if (d < 0.01) continue; x /= d; z /= d; var n = Math.max(1, Math.ceil(d / 0.5)), k; for (k = 0; k <= n; k++) { var ex = k === 0 ? -W * 0.42 : k === n ? W * 0.42 : 0, s = d * k / n + ex, px = A[0] + x * s, pz = A[1] + z * s, y = gy(px, pz, y0), b = P0.length / 3; P0.push(px - z * W, y, pz + x * W, px + z * W, y, pz - x * W); Q.push(L + d * k / n, -1, L + d * k / n, 1); if (k < n) ix.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); } L += d;
    } sl.push(L); var g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P0, 3)); g.setAttribute("aQ", new T.Float32BufferAttribute(Q, 2)); g.setIndex(ix); var u = { uA: { value: 0 }, uHd: { value: 0 } }, m = this.add(g, CV, CF, u, 14, true); m.material.side = T.DoubleSide; return { m: m, u: u, L: L, at: stops.map(function (q) { return sl[q]; }) };
  };
  P.show = function (tr) {
    var T = this.o.THREE, self = this, S = this.shown[tr.id]; if (S && S.key === (tr.key || "")) { S.tr = tr; return S; } if (S) this.hide(S); S = this.shown[tr.id] = { tr: tr, key: tr.key || "", t: 0, left: KEEP, a: 0, w: this.wire(tr) };
    S.nodes = tr.links.slice(0, MAXL).map(function (l, n) { var u = { uA: { value: 0 }, uK: { value: 0 }, uC: { value: new T.Color().fromArray(HUE[n]) } }, m = self.add(self.quad, QV, GF, u, 13, true); m.rotation.x = -PI / 2; m.position.set(l.x, (self.o.groundAt ? (function (h) { return h == null ? l.y || 0 : h; })(self.o.groundAt(l.x, l.z, (l.y || 0) + 0.6)) : l.y || 0) + 0.05, l.z); m.scale.setScalar(l.r || 0.85); var b = self.badge(n, l.mark); b.position.set(l.x, (l.y || 0) + (l.h || 1.75), l.z); b.scale.setScalar(0.01); b.renderOrder = 24; self.g.add(b); return { u: u, m: m, b: b, k: 0 }; }); return S;
  };
  P.hide = function (S) { this.g.remove(S.w.m); S.w.m.geometry.dispose(); S.w.m.material.dispose(); S.nodes.forEach(function (n) { this.g.remove(n.m); n.m.material.dispose(); this.g.remove(n.b); n.b.material.map.dispose(); n.b.material.dispose(); }, this); if (this.shown[S.tr.id] === S) delete this.shown[S.tr.id]; };
  /** 每幀：光束從 a 射到 b；tr＝照到的機關 */
  P.beam = function (a, b, tr, dt) {
    var u = this.bu, v = this.o.vfx, T = this.o.THREE; u.uP.value.copy(a); u.uQ.value.copy(b); u.uL.value = a.distanceTo(b); this.on = true; this.fresh = 2; if (this.hit !== (tr ? tr.id : null)) { this.hit = tr ? tr.id : null; this.ht = 0; this.hk = 0; } this.ht += dt;
    if (tr && this.ht > WAIT) { var S = this.show(tr); S.left = KEEP; if (S.t === 0) { if (this.o.onReveal) this.o.onReveal(tr); if (v) v.burst({ pos: b.clone(), count: this.o.low ? 14 : 34, speed: [1, 3.4], life: [0.5, 1.1], size: [0.12, 0.02], color: [0xffffff, 0xffc83a], up: 0.6, drag: 1.8 }); } S.t += dt; this.cur = S; } else this.cur = null;
    if (v && (this.vt = (this.vt || 0) - dt) <= 0) { this.vt = this.o.low ? 0.12 : 0.05; var k = Math.random(); v.burst({ pos: new T.Vector3().lerpVectors(a, b, k), count: 1, speed: [0.1, 0.5], life: [0.5, 1.0], size: [0.07, 0.015], color: [0xffffff, 0xffcf5a], up: 0.25, drag: 1.2 }); v.burst({ pos: b.clone(), count: 1, speed: [0.5, 1.8], life: [0.3, 0.7], size: [0.10, 0.02], color: [0xffffff, tr ? [0xff6a5a, 0xffc83a, 0x5fe07a, 0x4fb8ff, 0xb070ff][Math.floor(Math.random() * 5)] : 0xffc83a], up: 0.5, drag: 1.4 }); }
  };
  P.end = function () { this.on = false; this.hit = null; this.cur = null; };
  P.update = function (dt) {
    var self = this, u = this.bu, cm = this.o.camera, id; this.tm.value += dt; if (this.on && --this.fresh < 0) this.end();
    this.a += ((this.on ? 1 : 0) - this.a) * Math.min(1, dt * (this.on ? 12 : 9)); if (!this.on && this.a < 0.02) this.a = 0; var vis = this.a > 0; this.bm.visible = this.pm.visible = this.hm.visible = vis;
    if (vis) { var A = u.uP.value, B = u.uQ.value, fl = 1 + 0.06 * Math.sin(this.tm.value * 31) + 0.04 * Math.sin(this.tm.value * 53); u.uA.value = es(this.a); u.uW.value = 0.24 * (0.25 + 0.75 * this.a) * fl; this.pm.position.copy(A); this.pm.lookAt(B); this.pm.scale.setScalar(0.34); this.pu.uA.value = this.a; this.pu.uK.value = es(this.a * 1.1); this.hm.position.copy(B); if (cm) { this.hm.position.lerp(cm.position, 0.03); this.hm.quaternion.copy(cm.quaternion); } this.hm.scale.setScalar(this.cur ? 0.62 : 0.30); this.hu.uA.value = this.a * (this.cur ? 0.95 : 0.7); this.hu.uK.value = 0.9 + 0.1 * fl * 0.5; }
    var pz = this.on && this.hit != null; this.fk += ((pz ? 1 : 0) - this.fk) * Math.min(1, dt * (pz ? 7 : 6)); this.fm.visible = this.fk > 0.02; this.fu.uA.value = this.fk; if (pz) { this.fu.uO.value.copy(u.uQ.value); this.fu.uD.value.subVectors(u.uQ.value, u.uP.value).normalize(); }
    // 折射光譜：照著的時候才有，一道一道射向開關
    var S = this.cur; this.rk += ((S && this.on ? 1 : 0) - this.rk) * Math.min(1, dt * (S ? 8 : 5)); this.rm.visible = this.rk > 0.02; this.ru.uA.value = this.rk; if (S) { this.ru.uO.value.copy(u.uQ.value); for (var i = 0; i < MAXL; i++) { var l = S.tr.links[i]; this.ru.uK.value[i] = l ? es((S.t - i * SEG) / SEG) : 0; if (l) this.ru.uE.value[i].set(l.x, (l.y || 0) + (l.ry == null ? 0.55 : l.ry), l.z); } }
    for (id in this.shown) {
      S = this.shown[id]; if (S !== this.cur) { S.left -= dt; if (S.t > 0) S.t += dt; } S.a += ((S.left > 0 ? 1 : 0) - S.a) * Math.min(1, dt * (S.left > 0 ? 9 : 2.6)); if (S.left <= 0 && S.a < 0.02) { this.hide(S); continue; }
      var f = S.t / SEG, n0 = Math.min(S.w.at.length, Math.floor(f)), h0 = n0 ? S.w.at[n0 - 1] : 0, h1 = n0 < S.w.at.length ? S.w.at[n0] : S.w.L; S.w.m.visible = true; S.w.u.uA.value = S.a; S.w.u.uHd.value = n0 >= S.w.at.length ? S.w.L + 1 : h0 + (h1 - h0) * es(f - n0);
      S.nodes.forEach(function (n, i) { n.k = es((S.t - (i + 0.85) * SEG) / 0.3); n.m.visible = n.k > 0.01; n.u.uA.value = S.a * n.k * 0.9; n.u.uK.value = n.k; n.b.visible = n.k > 0.01; n.b.material.opacity = S.a * n.k; n.b.scale.setScalar(0.52 * n.k * (1 + 0.25 * Math.sin(PI * n.k))); });
    }
  };
  P.clear = function () { this.end(); this.a = this.rk = this.fk = 0; for (var id in this.shown) this.hide(this.shown[id]); };
  P.dispose = function () { this.clear(); this.o.scene.remove(this.g); this.g.traverse(function (m) { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); };
  NS.LightTruth = LightTruth;
})(window);
