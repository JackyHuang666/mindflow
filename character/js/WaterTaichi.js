/*!
 * WaterTaichi — 柔水化勁的「接、蓄、還」（水元素特殊技能 5，由 CharacterSkillSystem 使用）
 *   接：兩條水袖繞身打太極，受擊時往受力方向彎，把力道帶到身後      start() / hit(來源)
 *   蓄：每化解一次多一顆勁珠（最多 max 顆），繞身旋轉，越多水流越快越亮  add(起點)
 *   看得出化解了什麼  kind(種類, 位置)：火＝蒸氣、泥沼＝甩掉泥巴變清水、暈眩＝星屑被沖走、墜落＝水花軟著地；勁珠中心透出對應顏色
 *   加速移動時踏浪：身後一道 V 形水帶；站著時腳下有緩慢旋轉的太極水紋；結束時化成一攤水窪
 *   還：推出水掌；1 顆＝水掌、2 顆＝加雙龍水流、3 顆＝加大浪與太極水紋   push({ n, pos, yaw, range, fan, onFront(半徑) })
 * 用法：var t = new MFChar.WaterTaichi({ THREE, scene, fx: WaterFX, low, camera, player, max: 3 }); 每幀 t.update(dt)
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, PI = Math.PI, DEG = PI / 180;
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function es(x) { x = c01(x); return x * x * (3 - 2 * x); }
  function oc(x) { x = c01(x); return 1 - Math.pow(1 - x, 2.2); }
  /* 水袖：aQ＝(沿帶子 0～1, 寬度 ±1, 第幾條)，兩條相對，像太極圖的陰陽兩氣 */
  var SV = "attribute vec3 aQ; uniform vec3 uC, uB; uniform float uT, uPh, uW, uA; varying vec3 vQ; varying float vBk; vec3 H(float u, float s){ float a = s * 3.14159 + u * 5.4 - uPh; float r = 0.34 + 0.13 * sin(u * 3.14159) + 0.03 * sin(uT * 2.0 + s * 3.0); float y = 0.20 + 0.72 * u + 0.10 * sin(uPh * 0.7 + s * 3.14159 + u * 3.0); return uC + vec3(cos(a) * r, y, sin(a) * r) + uB * sin(u * 3.14159) ; }" +
    " void main(){ vQ = aQ; float u = aQ.x; vec3 p = H(u, aQ.z), t = H(u + 0.015, aQ.z) - H(u - 0.015, aQ.z), s = cross(t, cameraPosition - p); s = length(s) > 0.00001 ? normalize(s) : vec3(0.0, 1.0, 0.0); vBk = dot(normalize(p.xz - uC.xz + vec2(0.0001)), normalize(cameraPosition.xz - uC.xz)); gl_Position = projectionMatrix * viewMatrix * vec4(p + s * aQ.y * uW * pow(sin(clamp(u, 0.0, 1.0) * 3.14159), 0.7), 1.0); }";
  var SF = "uniform float uT, uPh, uA, uG; varying vec3 vQ; varying float vBk; void main(){ float u = vQ.x, v = abs(vQ.y); float n = fbm(vec2(u * 6.0 - uPh * 1.1, vQ.y * 1.2 + vQ.z * 5.0)), n2 = fbm(vec2(u * 15.0 - uPh * 2.0, vQ.y * 3.2 + vQ.z * 9.0)); float e = 1.0 - v - (n - 0.3) * 0.6; if (e <= 0.0) discard; float a = smoothstep(0.0, 0.35, e) * smoothstep(0.0, 0.18, u) * (1.0 - smoothstep(0.78, 1.0, u)) * uA * mix(0.62, 0.92, smoothstep(-0.4, 0.4, vBk)); float foam = clamp((1.0 - smoothstep(0.0, 0.22, e)) * 0.6 + smoothstep(0.54, 0.72, n2) * (0.45 + 0.5 * uG), 0.0, 1.0); vec3 c = water(0.40 + n * 0.45 + uG * 0.2, foam, 0.35); c = mix(c, c * vec3(0.6, 1.12, 0.98), 0.6 * vQ.z); gl_FragColor = vec4(c * a, a * 0.88); }";
  /* 水掌：張開的手掌（距離場），邊緣有厚度與高光，中間是流動的水 */
  var HV = "varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  var HF = "uniform float uT, uA, uK; varying vec2 vP; float cap(vec2 p, vec2 a, vec2 b, float r){ vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)) - r; } float sm(float a, float b, float k){ float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }" +
    " float hand(vec2 p){ vec2 q = abs(p - vec2(0.0, -0.30)) - vec2(0.22, 0.22); float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.15; float f = cap(p, vec2(-0.27, -0.05), vec2(-0.42, 0.34), 0.100); f = min(f, cap(p, vec2(-0.10, 0.0), vec2(-0.155, 0.55), 0.112)); f = min(f, cap(p, vec2(0.09, 0.0), vec2(0.115, 0.60), 0.116)); f = min(f, cap(p, vec2(0.26, -0.05), vec2(0.375, 0.47), 0.106)); d = sm(d, f, 0.07); return sm(d, cap(p, vec2(0.24, -0.34), vec2(0.60, 0.00), 0.115), 0.10); }" +
    " void main(){ vec2 p = vP; float n = fbm(p * 3.0 + vec2(0.0, uT * 2.2)), n2 = fbm(p * 7.0 + vec2(3.0, uT * 3.8)); p += (vec2(n, n2) - 0.5) * (0.07 + 0.25 * uK); float d = hand(p), e = 0.012; if (d > 0.10) discard; vec2 g = vec2(hand(p + vec2(e, 0.0)) - d, hand(p + vec2(0.0, e)) - d) / e; float h = sqrt(clamp(-d / 0.13, 0.0, 1.0)); vec3 N = normalize(vec3(g * (1.0 - h), 0.25 + h));" +
    " float body = smoothstep(0.012, -0.030, d), fr = pow(1.0 - h, 2.0) * body, ca = caus(p * 3.4 + vec2(0.0, uT * 0.5), uT * 1.5), sp = pow(max(0.0, dot(N, normalize(vec3(-0.45, 0.75, 0.5)))), 16.0), lo = max(0.0, dot(N, normalize(vec3(0.4, -0.7, 0.3)))); float st = smoothstep(0.56, 0.74, fbm(vec2(p.x * 7.0, p.y * 1.7 + uT * 3.2)));" +
    " float foam = clamp(fr * (0.10 + 0.75 * n2) + sp * 0.85 + st * 0.50 * body, 0.0, 1.0); float ho = exp(-max(d, 0.0) * 30.0) * 0.16; float ws = smoothstep(-0.86, -0.40, vP.y + (n - 0.5) * 0.5); float a = clamp(max(body * (0.74 + 0.2 * ca), ho), 0.0, 0.94) * ws * uA * (1.0 - smoothstep(0.35, 0.75, uK * 1.2 + (n - 0.5) * 0.9)); if (a < 0.006) discard; vec3 c = water(0.12 + 0.42 * h + ca * 0.45 + lo * 0.35, foam, 0.45 * fr); gl_FragColor = vec4(c * a, a * 0.92); }";
  /* 雙龍水流：往前交纏的兩道水柱，前端是龍頭般的浪頭 */
  var DV = "attribute vec3 aQ; uniform vec3 uC, uD; uniform float uT, uR, uA; varying vec3 vQ; vec3 H(float u, float s){ float d = uR * u, a = s * 3.14159 + d * 1.55 - uT * 7.0; float r = 0.55 * smoothstep(0.0, 0.18, u) * (1.0 - 0.45 * smoothstep(0.8, 1.0, u)); vec3 X = vec3(uD.z, 0.0, -uD.x); return uC + uD * d + X * cos(a) * r + vec3(0.0, sin(a) * r * 0.8, 0.0); }" +
    " void main(){ vQ = aQ; float u = aQ.x; vec3 p = H(u, aQ.z), t = H(u + 0.012, aQ.z) - H(u - 0.012, aQ.z), s = cross(t, cameraPosition - p); s = length(s) > 0.00001 ? normalize(s) : vec3(0.0, 1.0, 0.0); float wd = 0.06 + 0.24 * smoothstep(0.1, 0.85, u) + 0.12 * exp(-pow((u - 0.93) * 18.0, 2.0)); wd *= sqrt(max(0.0, 1.0 - pow(u, 30.0))); gl_Position = projectionMatrix * viewMatrix * vec4(p + s * aQ.y * wd, 1.0); }";
  var DF = "uniform float uT, uR, uA; varying vec3 vQ; void main(){ float u = vQ.x, v = abs(vQ.y), m = u * uR; float n = fbm(vec2(m * 1.5 - uT * 8.0, vQ.y * 1.4 + vQ.z * 5.0)), n2 = fbm(vec2(m * 3.6 - uT * 13.0, vQ.y * 3.0 + vQ.z * 9.0)); float e = 1.0 - v - (n - 0.32) * 0.75; if (e <= 0.0) discard; float hd = smoothstep(0.80, 0.98, u), a = smoothstep(0.0, 0.3, e) * smoothstep(0.02, 0.30, u) * uA; float foam = clamp((1.0 - smoothstep(0.0, 0.25, e)) * 0.7 + smoothstep(0.52, 0.72, n2) * 0.75 + hd * 0.35, 0.0, 1.0); gl_FragColor = vec4(water(0.30 + n * 0.6 + hd * 0.2, foam, 0.35) * a, a * 0.92); }";
  /* 太極水紋：地面上旋開的陰陽兩色水面 */
  var TV = "varying vec2 vP; void main(){ vP = vec2(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  var TF = "uniform float uT, uA, uAn, uR; varying vec2 vP; void main(){ float r = length(vP); if (r > 1.0) discard; float c0 = cos(uAn), s0 = sin(uAn); vec2 p = mat2(c0, -s0, s0, c0) * vP / 0.90; vec2 q = vP * uR; float n = fbm(q * 1.4 + uT * 0.4), ca = caus(q * 1.5, uT * 1.2); p += (n - 0.5) * 0.07; float R = length(p); float up = length(p - vec2(0.0, 0.5)), dn = length(p + vec2(0.0, 0.5)); float yy = smoothstep(-0.025, 0.025, p.x); yy = mix(yy, 1.0, 1.0 - smoothstep(0.48, 0.52, up)); yy = mix(yy, 0.0, 1.0 - smoothstep(0.48, 0.52, dn)); yy = mix(yy, 0.0, 1.0 - smoothstep(0.12, 0.155, up)); yy = mix(yy, 1.0, 1.0 - smoothstep(0.12, 0.155, dn));" +
    " yy = mix(yy, 0.6, smoothstep(0.84, 0.95, R)); float ins = 1.0 - smoothstep(0.94, 1.0, R), rim = exp(-pow((R - 0.97) * 16.0, 2.0)) * (0.5 + 0.9 * n), ed = (1.0 - smoothstep(0.0, 0.22, abs(yy - 0.5))) * (1.0 - smoothstep(0.80, 0.90, R)); float foam = clamp(rim + ed * 0.55 + yy * (0.30 + 0.35 * ca), 0.0, 1.0); vec3 c = water(mix(0.16, 0.75, yy) + ca * 0.3, foam, 0.25); c = mix(c * vec3(0.30, 0.95, 1.55), c, yy); float a = clamp(ins * mix(0.72, 0.66, yy) + rim, 0.0, 0.92) * uA; if (a < 0.005) discard; gl_FragColor = vec4(c * a, a * 0.9); }";

  /* 踏浪的水帶：貼地的 V 形船痕，兩側翻起浪花，越後面越寬越淡。aQ＝(沿路徑 0～1, 橫向 -1～1) */
  var NK = 22, CR = [-1, -0.72, 0, 0.72, 1];
  var KV = "attribute vec3 aD; attribute vec2 aQ; uniform float uT; varying vec2 vQ; varying float vH; void main(){ vQ = aQ; float u = aQ.x, s = abs(aQ.y); float wd = 0.13 + 0.42 * pow(u, 0.75); float up = smoothstep(0.45, 0.72, s) * (1.0 - smoothstep(0.72, 1.0, s) * 0.55); vH = up * (0.36 * smoothstep(0.0, 0.10, u) * exp(-u * 2.6)) * (0.8 + 0.3 * sin(u * 22.0 + uT * 11.0 + aQ.y * 2.0)); vec3 p = position + vec3(aD.z, 0.0, -aD.x) * aQ.y * wd; p.y += 0.035 + vH; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }";
  var KF = "uniform float uT, uA, uL; varying vec2 vQ; varying float vH; void main(){ float u = vQ.x, m = u * uL, s = abs(vQ.y); float n = fbm(vec2(m * 2.4 + uT * 1.2, vQ.y * 2.2)), n2 = fbm(vec2(m * 6.0 + uT * 2.0, vQ.y * 5.0 + 3.0)), ca = caus(vec2(m * 1.6, vQ.y * 0.9), uT * 1.3); float ed = 1.0 - smoothstep(0.78, 1.0, s + (n - 0.5) * 0.45); float foam = clamp(smoothstep(0.50, 0.80, s) * (0.55 + 0.9 * n2) + smoothstep(0.60, 0.76, n2) * 0.5 + (1.0 - smoothstep(0.0, 0.10, u)) * 0.5, 0.0, 1.0); float a = ed * smoothstep(0.0, 0.04, u) * pow(1.0 - u, 0.8) * min(1.0, 0.85 + 0.3 * ca + foam * 0.4) * uA; a *= smoothstep(0.0, 0.25, n + 0.55 - u * 0.75); if (a < 0.006) discard; gl_FragColor = vec4(water(0.35 + ca * 0.4 + n * 0.2, foam, 0.25) * a, a * 0.9); }";
  /* 水窪：不規則的一攤水，先流開、停一下、再滲進地面 */
  var PF = "uniform float uT, uA, uK, uR; varying vec2 vP; void main(){ float r = length(vP); if (r > 1.0) discard; vec2 q = vP * uR; float th = atan(vP.y, vP.x), n = fbm(q * 2.2 + 5.0), ca = caus(q * 1.8, uT * 0.8); float R = uK * (0.74 + 0.10 * sin(th * 3.0 + 1.0) + 0.07 * sin(th * 5.0 + 2.6)) + (n - 0.5) * 0.10 * uK; float d = R - r; if (d < 0.0) discard; float rim = exp(-pow((d - 0.02) * 26.0, 2.0)), rp = pow(0.5 + 0.5 * cos((r * uR - uT * 0.7) * 11.0), 8.0) * exp(-r * 3.0); float foam = clamp(rim * 0.75 + rp * 0.5, 0.0, 1.0); float a = clamp(smoothstep(0.0, 0.05, d) * (0.52 + 0.28 * ca) + rim * 0.5, 0.0, 0.92) * uA; if (a < 0.005) discard; gl_FragColor = vec4(water(0.30 + ca * 0.45, foam, 0.2) * a, a * 0.9); }";
  var TINT = { hit: [0, 0, 0, 0], pull: [0, 0, 0, 0], stun: [1.0, 0.82, 0.30, 0.75], fire: [1.0, 0.42, 0.12, 0.8], burn: [1.0, 0.42, 0.12, 0.8], swamp: [0.42, 0.62, 0.20, 0.75], fall: [0.92, 0.98, 1.0, 0.6] };
  function strip(T, n, S) { var pos = [], idx = [], g = new T.BufferGeometry(); for (var s = 0; s < S; s++) for (var i = 0; i <= n; i++) { var b = pos.length / 3; pos.push(i / n, -1, s, i / n, 1, s); if (i < n) idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("aQ", new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g; }
  function WaterTaichi(o) {
    var T = o.THREE, self = this, f = o.fx, V = function (v) { return { value: v }; }; this.o = o; this.max = o.max || 3; this.n = 0; this.on = false; this.k = 0; this.g = new T.Group(); this.g.name = "WaterTaichi"; this.g.userData.mfFx = true; o.scene.add(this.g);
    function add(geo, vs, fs, u, ord, off) { var m = new T.Mesh(geo, f.mat(vs, fs, u, off)); m.frustumCulled = false; m.renderOrder = ord; m.visible = false; self.g.add(m); return m; }
    this.su = { uC: V(new T.Vector3()), uB: V(new T.Vector3()), uPh: V(0), uW: V(0.07), uA: V(0), uG: V(0) }; this.sl = add(strip(T, o.low ? 28 : 44, 2), SV, SF, this.su, 16); this.bv = new T.Vector3();
    this.hu = { uA: V(0), uK: V(0) }; this.hd = add(new T.PlaneGeometry(1.7, 1.9), HV, HF, this.hu, 19);
    this.du = { uC: V(new T.Vector3()), uD: V(new T.Vector3(0, 0, 1)), uR: V(1), uA: V(0) }; this.dr = add(strip(T, o.low ? 36 : 64, 2), DV, DF, this.du, 18);
    this.tu = { uA: V(0), uAn: V(0), uR: V(1) }; this.tj = add(new T.PlaneGeometry(2, 2).rotateX(-PI / 2), TV, TF, this.tu, 13, true);
    this.iu = { uA: V(0), uAn: V(0), uR: V(1) }; this.ij = add(new T.PlaneGeometry(2, 2).rotateX(-PI / 2), TV, TF, this.iu, 13, true); this.ip = new T.Vector3(1e6, 0, 0);
    this.pu = { uA: V(0), uK: V(0), uR: V(1.15) }; this.pd = add(new T.PlaneGeometry(2, 2).rotateX(-PI / 2), TV, PF, this.pu, 13, true);
    var kg = new T.BufferGeometry(), kq = [], kx = [], W = CR.length, j; for (j = 0; j < NK; j++) CR.forEach(function (c, i) { kq.push(j / (NK - 1), c); if (j < NK - 1 && i < W - 1) { var b = j * W + i; kx.push(b, b + 1, b + W, b + 1, b + W + 1, b + W); } });
    kg.setAttribute("position", new T.BufferAttribute(new Float32Array(NK * W * 3), 3)); kg.setAttribute("aD", new T.BufferAttribute(new Float32Array(NK * W * 3), 3)); kg.setAttribute("aQ", new T.Float32BufferAttribute(kq, 2)); kg.setIndex(kx); this.ku = { uA: V(0), uL: V(1) }; this.wk = add(kg, KV, KF, this.ku, 14); this.hs = [];
    var og = new T.SphereGeometry(1, 18, 14); this.orbs = []; for (var i = 0; i < this.max; i++) { var om = f.dropMat(); om.uniforms.uA.value = 1; var m = new T.Mesh(og, om); m.renderOrder = 18; m.visible = false; this.g.add(m); this.orbs.push({ m: m, on: false, t: 0, from: new T.Vector3() }); }
  }
  var P = WaterTaichi.prototype;
  P.start = function () { this.on = true; this.pt = 0; this.pd.visible = false; this.clearOrbs(); this.sl.visible = true; };
  P.clearOrbs = function () { this.n = 0; this.orbs.forEach(function (q) { q.on = false; q.m.visible = false; }); };
  /** 技能結束：水袖散開；沒用掉的勁珠化成水珠落下 */
  P.stop = function () { var f = this.o.fx, y = this.o.player.controller.pos.y; this.orbs.forEach(function (q) { if (q.on) f.drops(q.m.position, 7, { r1: 0.06, speed: [0.1, 0.6], up: [0.2, 1], floor: y }); }); if (this.on) { var c = this.o.player.controller, p = c.pos; if (c.grounded !== false) { this.pt = 0.001; this.pd.visible = true; this.pd.position.set(p.x, p.y + 0.03, p.z); this.pd.scale.setScalar(1.15); NS.EarthCataclysm.drape(this.o.THREE, this.pd, p, 1.15, f.o.groundAt, true); } } this.on = false; this.clearOrbs(); };
  /** 化解當下的反應，依種類不同；p＝受力點 */
  P.kind = function (kd, p) {
    var T = this.o.THREE, v = this.o.vfx, f = this.o.fx, C = this.o.player.controller.pos, low = this.o.low, i, a; if (!v) return; function at(r, y) { a = Math.random() * 2 * PI; return new T.Vector3(C.x + Math.cos(a) * r, C.y + y, C.z + Math.sin(a) * r); }
    if (kd === "fire" || kd === "burn") for (i = 0; i < (low ? 6 : 14); i++) v.burst({ pos: at(0.25, 0.1 + Math.random() * 0.5), count: 1, speed: [0.1, 0.4], life: [0.7, 1.3], size: [0.30, 0.75], color: [0xffffff, 0xe4eef2], up: 1.0, drag: 0.8, alpha: 0.85 });      // 蒸氣
    else if (kd === "swamp") { for (i = 0; i < (low ? 5 : 12); i++) v.burst({ pos: at(0.22, 0.08), count: 1, speed: [0.8, 1.8], life: [0.35, 0.6], size: [0.09, 0.05], color: [0x7a6a34, 0x3c3418], up: 1.6, drag: 1.2, alpha: 0.95 }); f.ripple(C, 0.95, { dur: 0.9, teal: 0.2 }); }      // 甩掉泥巴，腳邊變清水
    else if (kd === "stun") for (i = 0; i < (low ? 6 : 14); i++) v.burst({ pos: at(0.28, 0.95), count: 1, speed: [0.8, 1.8], life: [0.4, 0.8], size: [0.13, 0.03], color: [0xfff4b8, 0xffc23a], up: 0.8, drag: 1.4 });      // 星屑被沖走
    else if (kd === "fall") { f.crown(C, 1.05, 0.5, { teal: 0.5, drops: 22, dur: 0.95 }); f.ripple(C, 2.6, { dur: 1.3, teal: 0.4 }); }      // 水花接住身體
  };
  /** 受力：水袖順著力道彎向身後，再盪回來 */
  P.hit = function (from, k) { var C = this.o.player.controller.pos, dx = from ? C.x - from.x : Math.sin(this.su.uPh.value), dz = from ? C.z - from.z : Math.cos(this.su.uPh.value), d = Math.hypot(dx, dz) || 1; this.bv.set(dx / d * 5.2 * k, 0, dz / d * 5.2 * k); };
  /** 多一顆勁珠；回傳是否真的增加 */
  P.add = function (p, kd) { if (this.n >= this.max) return false; var q = this.orbs[this.n++]; q.m.material.uniforms.uTc.value.fromArray(TINT[kd] || TINT.hit); q.on = true; q.t = 0; q.from.set(p.x, p.y, p.z); q.m.visible = true; return true; };
  P.push = function (o) {
    var f = this.o.fx, p = o.pos, d = { x: Math.sin(o.yaw), z: Math.cos(o.yaw) }, n = o.n, S = this.p = { o: o, t: 0, T: 0.34 + o.range * 0.055, d: d, h: [0, 1.0, 1.2, 1.75][n], done: false }; if (this.wv) this.wv.end();
    this.wv = n >= 3 ? f.wave({ x: p.x, y: p.y, z: p.z }, o.yaw, o.fan * DEG, 1.7) : null;      // 大浪只有 3 顆才有
    this.hd.visible = true; this.hu.uK.value = 0;
    var cm = this.o.camera, cy = cm ? Math.atan2(p.x - cm.position.x, p.z - cm.position.z) : o.yaw, df = Math.atan2(Math.sin(cy - o.yaw), Math.cos(cy - o.yaw)); S.ry = Math.abs(df) < 1.6 ? o.yaw + PI + Math.max(-0.9, Math.min(0.9, df)) * 0.75 : o.yaw; S.back = Math.abs(df) < 1.6;      // 手掌略微轉向鏡頭，斜看也看得出掌形
    if (n >= 2) { this.dr.visible = true; this.du.uC.value.set(p.x + d.x * 0.3, p.y + 0.85, p.z + d.z * 0.3); this.du.uD.value.set(d.x, 0, d.z); }
    if (n >= 3) { this.tj.visible = true; this.tj.position.set(p.x, p.y + 0.035, p.z); this.tu.uR.value = 2.5; this.tj.scale.setScalar(2.5); NS.EarthCataclysm.drape(this.o.THREE, this.tj, p, 2.5, f.o.groundAt, true); }
    f.ripple(p, 0.9 + n * 0.5, { dur: 0.9, teal: 0.6 }); f.drops({ x: p.x + d.x * 0.5, y: p.y + 0.7, z: p.z + d.z * 0.5 }, 8 + n * 8, { r1: 0.2, speed: [0.4, 1.4], up: [0.4, 2], dir: { x: d.x * 4, z: d.z * 4 }, floor: p.y }); if (n >= 2) f.crown(p, 0.55 + n * 0.15, 0.4 + n * 0.12, { teal: 0.6, drops: 8 }); this.clearOrbs();
  };
  P.update = function (dt) {
    var C = this.o.player.controller.pos, u = this.su, f = this.o.fx, self = this, tm = f.tm.value;
    // 水袖
    this.k += ((this.on ? 1 : 0) - this.k) * Math.min(1, dt * (this.on ? 5 : 8)); if (!this.on && this.k < 0.02) { this.k = 0; this.sl.visible = false; }
    if (this.sl.visible) { u.uC.value.set(C.x, C.y, C.z); u.uPh.value += dt * (1.7 + 1.1 * this.n); u.uA.value = this.k; u.uG.value += (this.n / this.max - u.uG.value) * Math.min(1, dt * 4); u.uW.value = 0.048 + 0.014 * u.uG.value * 2; var B = u.uB.value; this.bv.addScaledVector(B, -70 * dt); this.bv.multiplyScalar(Math.max(0, 1 - 6 * dt)); B.addScaledVector(this.bv, dt); if (B.length() > 0.6) B.setLength(0.6); }
    // 勁珠：從受力點繞到身邊
    this.orbs.forEach(function (q, i) { if (!q.on) return; q.t += dt; var a = -u.uPh.value * 0.8 + i * 2 * PI / self.max, e = es(q.t / 0.55), x = C.x + Math.cos(a) * 0.62, y = C.y + 0.62 + 0.10 * Math.sin(tm * 2.2 + i * 2), z = C.z + Math.sin(a) * 0.62; q.m.position.set(q.from.x + (x - q.from.x) * e, q.from.y + (y - q.from.y) * e + 0.35 * Math.sin(PI * e), q.from.z + (z - q.from.z) * e); var s = 0.092 * es(q.t / 0.25) * (1 + 0.5 * Math.exp(-q.t * 5)), wb = 0.08 * Math.sin(tm * 7 + i); q.m.scale.set(s * (1 + wb), s * (1 - wb), s * (1 + wb)); });
    this.ground(dt);
    // 推出
    var S = this.p; if (!S) return; var o = S.o, n = o.n; S.t += dt; var k = S.t / S.T, R = Math.max(0.15, o.range * oc(k)), fade = 1 - es((S.t - S.T * 0.72) / 0.42); if (this.wv) this.wv.set(R, fade, 1.7 * (0.45 + 0.55 * es(k * 2.5)) * (0.4 + 0.6 * fade));
    var hk = c01(S.t / (S.T * 0.95)), hr = 0.45 + (o.range * 0.72) * oc(hk), s = S.h * (0.35 + 0.65 * es(S.t / 0.16)) * (1 + 0.25 * hk), gy = f.o.groundAt ? f.o.groundAt(o.pos.x + S.d.x * hr, o.pos.z + S.d.z * hr, o.pos.y + 1.2) : o.pos.y; if (gy == null || Math.abs(gy - o.pos.y) > 1.5) gy = o.pos.y;
    this.hd.position.set(o.pos.x + S.d.x * hr, gy + 0.10 + s * 0.72, o.pos.z + S.d.z * hr); this.hd.rotation.y = S.ry; this.hd.scale.set(S.back ? s : -s, s, s); this.hu.uA.value = es(S.t / 0.08); this.hu.uK.value = es((hk - 0.55) / 0.45); this.hd.visible = hk < 1;
    if (n >= 2) { this.du.uR.value = R; this.du.uA.value = fade; this.dr.visible = fade > 0.01; }
    if (n >= 3) { this.tu.uAn.value = -oc(S.t / 1.5) * 4.6; this.tu.uA.value = es(S.t / 0.18) * (1 - es((S.t - 0.85) / 0.6)); this.tj.visible = this.tu.uA.value > 0.01 || S.t < 0.3; }
    if (k <= 1.05 && o.onFront) o.onFront(R); if (k < 0.95 && R - (S.rp || 0) > 1.1) { S.rp = R; f.ripple({ x: o.pos.x + S.d.x * R, y: gy, z: o.pos.z + S.d.z * R }, 0.7 + n * 0.25, { dur: 0.8, teal: 0.4, a: 0.85 }); } S.dt = (S.dt || 0) - dt; if (k < 0.9 && S.dt <= 0) { S.dt = 0.05; var a = o.yaw + (Math.random() - 0.5) * o.fan * DEG * 0.8; f.drops({ x: o.pos.x + Math.sin(a) * R, y: gy + 0.3, z: o.pos.z + Math.cos(a) * R }, 1 + n, { r1: 0.25, speed: [0.3, 1], up: [1, 2.4], dir: { x: Math.sin(a) * 2, z: Math.cos(a) * 2 }, floor: gy }); }
    if (S.t > 1.7 && fade <= 0) { if (this.wv) this.wv.end(); this.wv = null; this.p = null; this.hd.visible = this.dr.visible = this.tj.visible = false; } 
  };
  /** 地面：待機太極水紋、踏浪水帶、結束水窪 */
  P.ground = function (dt) {
    var c = this.o.player.controller, C = c.pos, f = this.o.fx, sp = Math.hypot(c.vel.x, c.vel.z), gr = c.grounded !== false, st = this.o.player.status, run = this.on && st && st.boost && sp > 1 && gr, I = this.iu, i, k;
    I.uA.value += ((this.on && gr && sp < 0.6 && !this.p ? 0.62 : 0) - I.uA.value) * Math.min(1, dt * (sp < 0.6 ? 3.5 : 9)); this.ij.visible = I.uA.value > 0.015;
    if (this.ij.visible) { I.uAn.value -= dt * (0.35 + 0.35 * this.n); I.uR.value = 0.9; if (Math.hypot(C.x - this.ip.x, C.z - this.ip.z) > 0.03 || Math.abs(C.y - this.ip.y) > 0.03) { this.ip.copy(C); this.ij.position.set(C.x, C.y + 0.03, C.z); this.ij.scale.setScalar(0.9); NS.EarthCataclysm.drape(this.o.THREE, this.ij, C, 0.9, f.o.groundAt, true); } } else this.ip.x = 1e6;
    var h = this.hs, now = f.tm.value, K = this.ku; if (run) { if (h.length && Math.hypot(C.x - h[0].x, C.z - h[0].z) > 2) h.length = 0; h.unshift({ x: C.x, y: C.y, z: C.z, t: now }); } while (h.length && now - h[h.length - 1].t > 0.75) h.pop(); K.uA.value += ((run ? 1 : 0) - K.uA.value) * Math.min(1, dt * (run ? 7 : 4)); var L = 0; for (i = 1; i < h.length; i++) L += Math.hypot(h[i].x - h[i - 1].x, h[i].z - h[i - 1].z); this.wk.visible = h.length > 2 && L > 0.25 && K.uA.value > 0.02;
    if (this.wk.visible) {
      K.uL.value = L; var P0 = this.wk.geometry.attributes.position, D = this.wk.geometry.attributes.aD, W = CR.length, j = 0, acc = 0, d = this.wd || [0, 1]; for (i = 0; i < NK; i++) {
        var want = L * i / (NK - 1), sg; while (j < h.length - 2) { sg = Math.hypot(h[j + 1].x - h[j].x, h[j + 1].z - h[j].z); if (acc + sg >= want) break; acc += sg; j++; } var A = h[j], B = h[j + 1], sl = Math.hypot(B.x - A.x, B.z - A.z) || 1e-4, e = c01((want - acc) / sl); if (sl > 0.004) d = [(A.x - B.x) / sl, (A.z - B.z) / sl]; for (k = 0; k < W; k++) { P0.setXYZ(i * W + k, A.x + (B.x - A.x) * e, A.y + (B.y - A.y) * e, A.z + (B.z - A.z) * e); D.setXYZ(i * W + k, d[0], 0, d[1]); }
      } this.wd = d; P0.needsUpdate = D.needsUpdate = true;
    }
    if (this.pt) { this.pt += dt; k = this.pt; this.pu.uK.value = oc(k / 0.8) * (1 - 0.35 * es((k - 1.7) / 0.9)); this.pu.uA.value = 1 - es((k - 1.7) / 0.9); if (k > 2.7) { this.pt = 0; this.pd.visible = false; } }
  };
  P.clear = function () { this.hs.length = 0; this.pt = 0; this.ku.uA.value = this.iu.uA.value = 0; this.wk.visible = this.ij.visible = this.pd.visible = false; if (this.wv) this.wv.end(); this.wv = this.p = null; this.on = false; this.k = 0; this.clearOrbs(); this.sl.visible = this.hd.visible = this.dr.visible = this.tj.visible = false; };
  P.dispose = function () { this.clear(); this.o.scene.remove(this.g); this.g.traverse(function (m) { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); };
  NS.WaterTaichi = WaterTaichi;
})(window);
