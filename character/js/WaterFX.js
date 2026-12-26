/*!
 * WaterFX — 水元素五種特殊技能共用的特效零件（潮汐之眼、靈泉聲納、水鏡回溯、止水領域、柔水化勁）
 *   ripple(pos, R, opt)   地面水波：一圈圈往外推的水紋，浪峰有白沫、水面有光紋（取代平面色環）；貼合地形
 *   crown(pos, R, H, opt) 皇冠水花：水面被撞開的一圈水冠，尖端甩出水珠
 *   drops(pos, n, opt)    立體水珠：依速度拉長、受重力落下
 *   cast(秒數)            施法水流：兩道水帶從腳邊繞身往上，匯到法杖尖端
 *   wave(...)             捲浪波前：沿弧線推進、頂端往前捲的水浪（潮汐之眼）
 *   ring(...)             整圈捲浪（靈泉聲納）
 *   shell(pos, R, opt)    往外擴散的半球水膜
 *   rise(腳下, 鏡心, R, 右方, 秒數)  水從地面湧起、沿兩側繞成圓（水鏡回溯）
 *   aimMesh(T) / aimOn(T) 水波瞄準圈；每幀呼叫 aimOn，停止呼叫就自動隱藏
 *   dropMat()             立體水滴材質（靈泉聲納的標記與方向指引）
 * 水色共用 TideSurge.SH，材質都走 EarthCataclysm.glowMaterial：淺色草地不洗白，3D 學院與練習場顏色一致。
 * 用法：var fx = new MFChar.WaterFX({ THREE, scene, low, groundAt, tip(out), center() }); 每幀 fx.update(dt)
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, PI = Math.PI;
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function es(x) { x = c01(x); return x * x * (3 - 2 * x); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  var PV = "varying vec2 vP; void main(){ vP = vec2(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  // 水波：最外圈浪峰最亮，後面跟著越來越淡的水紋；淺水底色＋光紋，讓淺色草地上也看得清楚
  var RIP = "uniform float uT, uK, uA, uR, uTeal, uSeed; varying vec2 vP; void main(){ float r = length(vP); if (r > 1.0) discard; vec2 q = vP * uR; float n = fbm(q * 1.6 + uSeed), rr = r + (n - 0.5) * 0.035; float d = uK - rr; if (d < -0.05) discard;" +
    " float w = 0.0, i = clamp(d, 0.0, 1.0); float f = 5.5; float s = 0.5 + 0.5 * cos(d * uR * f); w = pow(s, 5.0) * exp(-i * 3.6); float front = exp(-pow((d - 0.02) * uR * mix(13.0, 7.0, smoothstep(1.0, 4.0, uR)), 2.0)) * (0.55 + 0.75 * smoothstep(0.3, 0.6, vn(q * 4.5 + uSeed))); float ca = caus(q * 1.7, uT * 1.1);" +
    " float wet = smoothstep(-0.02, 0.05, d) * exp(-i * 2.2) * (1.0 - smoothstep(0.86, 1.0, r)); float foam = clamp(front * (0.75 + 0.7 * n) + w * 0.55 * smoothstep(0.42, 0.62, n + 0.12), 0.0, 1.0); vec3 c = water(0.35 + 0.35 * w + ca * 0.45, foam, 0.25); c = mix(c, c * vec3(0.55, 1.12, 0.95), uTeal);" +
    " float a = clamp(wet * (0.34 + 0.30 * ca) + w * 0.45 + front * 0.95, 0.0, 1.0) * (1.0 - smoothstep(0.93, 1.0, r)) * uA; if (a < 0.004) discard; gl_FragColor = vec4(c * a, a * 0.92); }";
  // 皇冠水花
  var CV = "uniform float uT, uK, uH, uR, uSeed; varying vec2 vU; varying float vRim; void main(){ vU = uv; float a = uv.x * 6.2831853, y = uv.y; float sp = 0.5 + 0.5 * sin(a * 9.0 + uSeed) ; sp = 0.52 + 0.48 * pow(sp, 1.6) * (0.75 + 0.25 * sin(a * 4.0 + uSeed * 2.0)); float up = sin(min(uK * 1.12, 1.0) * 3.14159); float h = y * uH * sp * up; float rr = uR * (0.45 + 0.55 * sqrt(uK)) * (1.0 + 0.42 * y * y); vec3 p = vec3(cos(a) * rr, h, sin(a) * rr); vec3 nv = normalize(normalMatrix * vec3(cos(a), 0.0, sin(a))); vRim = pow(1.0 - abs(nv.z), 1.5); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }";
  var CF = "uniform float uT, uK, uSeed, uTeal; varying vec2 vU; varying float vRim; void main(){ float y = vU.y; vec2 q = vec2(cos(vU.x * 6.2831853), sin(vU.x * 6.2831853)); float n = fbm(q * 2.6 + vec2(y * 2.2 - uT * 2.6, uSeed)), n2 = fbm(q * 6.0 + vec2(uSeed, y * 5.0 - uT * 4.0)); float cut = 0.16 + 0.42 * y * y + uK * uK * 0.55; float v = n * 0.65 + n2 * 0.55 - cut; if (v <= 0.0) discard; float a = smoothstep(0.0, 0.09, v) * smoothstep(0.0, 0.06, y + 0.02); float foam = clamp(smoothstep(0.55, 1.0, y + (n2 - 0.5) * 0.5) + (1.0 - smoothstep(0.0, 0.12, v)) * 0.7 + smoothstep(0.52, 0.7, n2) * 0.35, 0.0, 1.0); vec3 c = water(0.35 + n * 0.6, foam, vRim); c = mix(c, c * vec3(0.55, 1.12, 0.95), uTeal); a *= 1.0 - smoothstep(0.75, 1.0, uK); gl_FragColor = vec4(c * a, a * 0.88); }";
  // 立體水珠：高光＋下緣透光
  var DV = "varying vec3 vN; varying vec3 vE; void main(){ vec4 q = instanceMatrix * vec4(position, 1.0); vN = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * normal); vec4 m = modelViewMatrix * q; vE = -m.xyz; gl_Position = projectionMatrix * m; }";
  var DF = "varying vec3 vN; varying vec3 vE; void main(){ vec3 N = normalize(vN), V = normalize(vE); float f = max(0.0, dot(N, V)); vec3 c = mix(vec3(0.10, 0.50, 0.86), vec3(0.62, 0.94, 1.0), pow(1.0 - f, 1.5)); c += vec3(0.30, 0.55, 0.60) * pow(max(0.0, dot(N, normalize(vec3(0.4, -0.75, 0.4)))), 2.0) * 0.8; float sp = pow(max(0.0, dot(N, normalize(V + normalize(vec3(-0.45, 0.8, 0.4))))), 34.0); c = mix(c, vec3(1.0), clamp(sp * 1.5, 0.0, 1.0)); gl_FragColor = vec4(c, 0.94); }";
  // 施法水帶：u 沿帶子、v 寬度、s 第幾條
  var BV = "attribute vec3 aQ; uniform vec3 uC, uTip, uX; uniform float uT, uK, uS, uM; varying vec3 vQ; vec3 H(float u, float s){ if (uM > 0.0) { float sd = s * 2.0 - 1.0; if (u < 0.38) { float k = u / 0.38; vec3 b = mix(uC, uTip - vec3(0.0, uM, 0.0), k); return b + uX * sd * 0.22 * sin(k * 3.14159) * cos(uT * 4.0 + k * 3.0); } float g = (u - 0.38) / 0.62 * 3.3; return uTip + uX * sd * sin(g) * uM - vec3(0.0, cos(g) * uM, 0.0); } float a = s * 3.14159 + u * 7.4 - uT * 5.2; float r = mix(0.62, 0.05, smoothstep(0.35, 1.0, u)) * (0.75 + 0.25 * sin(u * 3.14159)); vec3 b = mix(uC, uTip, smoothstep(0.45, 1.0, u)); b.y = mix(uC.y + 0.06, uTip.y, pow(u, 1.25)); return b + vec3(cos(a) * r, 0.035 * sin(uT * 6.0 + u * 9.0), sin(a) * r); }" +
    " void main(){ vQ = aQ; float u = aQ.x; vec3 p = H(u, aQ.z), t = H(u + 0.015, aQ.z) - H(u - 0.015, aQ.z), s = cross(t, cameraPosition - p); s = length(s) > 0.00001 ? normalize(s) : vec3(0.0, 1.0, 0.0); float wd = uS * (0.25 + 0.75 * sin(clamp(u, 0.0, 1.0) * 3.14159)); gl_Position = projectionMatrix * viewMatrix * vec4(p + s * aQ.y * wd, 1.0); }";
  var BF = "uniform float uT, uK, uA; varying vec3 vQ; void main(){ float u = vQ.x, v = abs(vQ.y); float head = uK * 1.35; if (u > head) discard; float tail = smoothstep(head - 1.0, head - 0.35, u); float n = fbm(vec2(u * 7.0 - uT * 5.0, vQ.y * 1.3 + vQ.z * 5.0)), n2 = fbm(vec2(u * 16.0 - uT * 8.0, vQ.y * 3.0 + vQ.z * 9.0)); float e = 1.0 - v - (n - 0.3) * 0.55; if (e <= 0.0) discard; float a = smoothstep(0.0, 0.28, e) * tail * uA; float foam = clamp((1.0 - smoothstep(0.0, 0.25, e)) * 0.75 + smoothstep(0.55, 0.75, n2) * 0.7, 0.0, 1.0); gl_FragColor = vec4(water(0.45 + n * 0.5, foam, 0.35) * a, a * 0.9); }";
  // 捲浪波前：aT 弧上位置 0～1、y 剖面 0（後緣）～1（往前捲的浪尖）
  var WV = "uniform float uT, uR, uFan, uH, uA, uFull; varying vec2 vU; varying float vC; void main(){ vU = uv; float t = uv.x, y = uv.y, th = (t - 0.5) * uFan; float env = max(uFull, smoothstep(0.0, 0.14, t) * smoothstep(1.0, 0.86, t)); float hh = uH * env * (0.86 + 0.10 * sin(th * 9.0 + uT * 2.2) + 0.08 * sin(th * 17.0 - uT * 3.1)) * (1.0 - uFull * 0.16 * sin(th * 5.0 + 1.0)); vC = env; float off, h; if (y < 0.68) { float k = y / 0.68; off = mix(-1.9, 0.0, k); h = pow(k, 2.0) * 0.80; } else { float a = (y - 0.68) / 0.32 * 2.75; off = 0.36 * sin(a) + 0.10 * (1.0 - cos(a)); h = 0.80 + 0.21 * sin(min(a, 1.5708)) - 0.34 * (1.0 - cos(max(a - 1.2, 0.0))); }" +
    " float rr = max(0.05, uR + off * hh); vec3 p = vec3(sin(th) * rr, max(h, 0.0) * hh + 0.02, cos(th) * rr); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }";
  var WF = "uniform float uT, uR, uFan, uA, uFull; varying vec2 vU; varying float vC; void main(){ float y = vU.y, x = mix(vU.x, abs(vU.x - 0.5), uFull) * uFan * max(uR, 1.0); float n = fbm(vec2(x * 1.5, y * 3.2 - uT * 2.4)), n2 = fbm(vec2(x * 3.6 + 7.0, y * 6.5 - uT * 4.2)); float crest = smoothstep(0.62, 0.92, y + (n2 - 0.5) * 0.4), streak = smoothstep(0.54, 0.72, n2) * smoothstep(0.12, 0.6, y); float foam = clamp(crest * 0.9 + streak * 0.55 + (1.0 - smoothstep(0.0, 0.16, y)) * 0.35, 0.0, 1.0); float a = smoothstep(0.0, 0.34, y) * 0.9 * smoothstep(0.0, 0.22, vC) * uA; a *= smoothstep(0.0, 0.10, n * 0.7 + n2 * 0.5 + 0.55 - y * 0.62 - (1.0 - uA) * 0.7); if (a < 0.01) discard; gl_FragColor = vec4(water(0.18 + 0.62 * y + (n - 0.5) * 0.6, foam, 0.3 * y) * a, a * 0.92); }";

  // 半球水膜：邊緣亮、中間通透
  var SV = "varying vec3 vP; varying vec3 vN; varying vec3 vE; void main(){ vP = position; vN = normalMatrix * normal; vec4 m = modelViewMatrix * vec4(position, 1.0); vE = -m.xyz; gl_Position = projectionMatrix * m; }";
  var SF = "uniform float uT, uK, uA, uTeal; varying vec3 vP; varying vec3 vN; varying vec3 vE; void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vE))); float n = fbm(vP.xz * 3.0 + vP.y * 2.0 + uT * 0.5); float b = pow(0.5 + 0.5 * sin(vP.y * 26.0 - uT * 9.0 + n * 4.0), 5.0); float a = clamp(pow(f, 2.6) * 0.85 + b * 0.20 * (0.3 + f), 0.0, 1.0) * uA * smoothstep(0.0, 0.10, vP.y + 0.02); if (a < 0.004) discard; vec3 c = water(0.4 + f * 0.4, clamp(b * 0.5 + smoothstep(0.82, 1.0, f) * 0.7, 0.0, 1.0), f); c = mix(c, c * vec3(0.55, 1.12, 0.95), uTeal); gl_FragColor = vec4(c * a, a * 0.85); }";
  // 瞄準圈：水面邊緣的浪花、往內收的水紋、光紋
  var AV = "varying vec2 vP; varying vec3 vW; void main(){ vP = position.xy; vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  var AF = "uniform float uT, uR; varying vec2 vP; varying vec3 vW; void main(){ float r = length(vP); if (r > 1.0 || abs(normalize(cross(dFdx(vW), dFdy(vW))).y) < 0.5) discard; float th = atan(vP.y, vP.x), m = r * uR; vec2 q = vP * uR; float n = fbm(q * 1.3 + uT * 0.15), ca = caus(q * 1.2, uT * 0.9); float e = uR * (1.0 - r) - 0.10 - 0.05 * sin(th * 10.0 + uT * 2.0) - (n - 0.5) * 0.12; float rim = 1.0 - smoothstep(0.03, 0.11, abs(e)), body = smoothstep(-0.02, 0.05, e); float rp = pow(0.5 + 0.5 * cos((m + uT * 1.1) * 4.6), 9.0) * smoothstep(0.3, 1.2, m); float c0 = 1.0 - smoothstep(0.02, 0.06, abs(m - 0.22)); float foam = clamp(rim + rp * 0.65 + c0, 0.0, 1.0); float a = clamp(body * (0.26 + ca * 0.26 + rp * 0.30) + rim + c0 * 0.9, 0.0, 1.0); if (a < 0.01) discard; gl_FragColor = vec4(water(0.35 + ca * 0.4, foam, 0.2) * a, a * 0.9); }";
  // 單顆立體水滴（標記、方向指引）：深藍描邊、內部水光、高光
  var MV = "varying vec3 vN; varying vec3 vE; varying vec3 vL; void main(){ vL = position; vN = normalMatrix * normal; vec4 m = modelViewMatrix * vec4(position, 1.0); vE = -m.xyz; gl_Position = projectionMatrix * m; }";
  var MF = "uniform float uT, uA; uniform vec4 uTc; varying vec3 vN; varying vec3 vE; varying vec3 vL; void main(){ vec3 N = normalize(vN), V = normalize(vE); float f = max(0.0, dot(N, V)); float n = fbm(vL.xy * 14.0 + vec2(vL.z * 9.0, -uT * 1.2)); vec3 c = mix(vec3(0.02, 0.22, 0.62), vec3(0.16, 0.72, 1.0), smoothstep(0.15, 0.75, f + (n - 0.5) * 0.4)); c += vec3(0.35, 0.65, 0.62) * pow(max(0.0, dot(N, normalize(vec3(0.35, -0.8, 0.4)))), 2.0) * 0.8; c += vec3(0.4, 0.75, 0.8) * (1.0 - smoothstep(0.0, 0.05, abs(n - 0.5))) * 0.35 * f; float sp = pow(max(0.0, dot(N, normalize(V + normalize(vec3(-0.5, 0.8, 0.4))))), 30.0); c = mix(c, uTc.rgb * (0.80 + 0.35 * f), uTc.a * smoothstep(0.45, 0.92, f + (n - 0.5) * 0.12)); c = mix(c, vec3(1.0), clamp(sp * 1.6, 0.0, 1.0)); gl_FragColor = vec4(c, 0.96 * uA); }";

  function WaterFX(o) {
    this.o = o; this.THREE = o.THREE; this.tm = { value: 0 }; this.rips = []; this.crs = []; this.waves = []; this.shs = []; this.cs = null;
    var S = NS.TideSurge && NS.TideSurge.SH, E = NS.EarthCataclysm; this.HD = E.NOISE + S.water + S.vor; this.g = new o.THREE.Group(); this.g.name = "WaterFX"; this.g.userData.mfFx = true; o.scene.add(this.g);
  }
  var P = WaterFX.prototype;
  P.mat = function (vs, fs, u, off) { u.uT = this.tm; var m = NS.EarthCataclysm.glowMaterial(this.THREE, vs, this.HD + fs, u); if (off) { m.polygonOffset = true; m.polygonOffsetFactor = -3; m.polygonOffsetUnits = -3; } return m; };
  function slot(L, max) { for (var i = 0; i < L.length; i++) if (!L[i].on) return L[i]; if (L.length < max) return null; return L.reduce(function (a, b) { return b.t / b.dur > a.t / a.dur ? b : a; }); }

  /** opt：dur 秒、teal 0～1 偏青碧、a 濃度 */
  P.ripple = function (p, R, opt) {
    opt = opt || {}; var T = this.THREE, q = slot(this.rips, 8), at = this.o.groundAt;
    if (!q) { var u = { uK: { value: 0 }, uA: { value: 0 }, uR: { value: 1 }, uTeal: { value: 0 }, uSeed: { value: 0 } }; q = { u: u, m: new T.Mesh(new T.PlaneGeometry(2, 2).rotateX(-PI / 2), this.mat(PV, RIP, u, true)) }; q.m.renderOrder = 14; this.g.add(q.m); this.rips.push(q); }
    q.on = true; q.hold = null; q.t = -(opt.delay || 0); q.dur = opt.dur || 1.2; q.a = opt.a == null ? 1 : opt.a; q.u.uR.value = R; q.u.uTeal.value = opt.teal || 0; q.u.uSeed.value = rnd(0, 30); q.u.uA.value = 0; q.m.visible = q.t >= 0; q.m.position.set(p.x, p.y + 0.03, p.z); q.m.scale.setScalar(R); NS.EarthCataclysm.drape(T, q.m, p, R, at, true); return q;
  };
  P.crown = function (p, R, H, opt) {
    opt = opt || {}; var T = this.THREE, q = slot(this.crs, 6);
    if (!q) { var u = { uK: { value: 0 }, uH: { value: 1 }, uR: { value: 1 }, uSeed: { value: 0 }, uTeal: { value: 0 } }; q = { u: u, m: new T.Mesh(new T.PlaneGeometry(1, 1, 90, 10), this.mat(CV, CF, u)) }; q.m.frustumCulled = false; q.m.renderOrder = 16; this.g.add(q.m); this.crs.push(q); }
    q.on = true; q.t = 0; q.dur = opt.dur || 0.75; q.u.uR.value = R; q.u.uH.value = H; q.u.uSeed.value = rnd(0, 20); q.u.uTeal.value = opt.teal || 0; q.m.visible = true; q.m.position.set(p.x, p.y, p.z); if (opt.drops !== 0) this.drops({ x: p.x, y: p.y + H * 0.25, z: p.z }, opt.drops || Math.round(10 + R * 14), { r0: R * 0.5, r1: R * 0.8, speed: [0.5 + R, 1.2 + R * 1.6], up: [1.8 + H, 2.8 + H * 2] }); return q;
  };
  /** opt：r0/r1 起始半徑、speed 往外、up 往上、size、dir {x,y,z}、floor、g 重力 */
  P.drops = function (p, n, opt) {
    opt = opt || {}; var T = this.THREE, i, q, a, r, s, sp = opt.speed || [0.6, 1.8], up = opt.up || [1.2, 2.8], sz = opt.size || [0.018, 0.05];
    if (!this.dr) { var N = this.N = this.o.low ? 70 : 160; this.dm = new T.InstancedMesh(new T.SphereGeometry(1, 10, 8), NS.EarthCataclysm.out(new T.ShaderMaterial({ vertexShader: DV, fragmentShader: DF, uniforms: {}, transparent: true, depthWrite: true })), N); this.dm.frustumCulled = false; this.dm.renderOrder = 15; this.g.add(this.dm); this.dr = []; for (i = 0; i < N; i++) this.dr.push({ on: false, p: new T.Vector3(), v: new T.Vector3() }); this.dI = 0; this._m = new T.Matrix4(); this._q = new T.Quaternion(); this._s = new T.Vector3(); this._u = new T.Vector3(0, 1, 0); this._d = new T.Vector3(); }
    n = Math.round(n * (this.o.low ? 0.5 : 1));
    for (i = 0; i < n; i++) { q = this.dr[this.dI = (this.dI + 1) % this.N]; a = rnd(0, 6.283); r = rnd(opt.r0 || 0, opt.r1 || opt.r0 || 0.08); s = rnd(sp[0], sp[1]); q.p.set(p.x + Math.cos(a) * r, p.y + rnd(0, opt.h || 0), p.z + Math.sin(a) * r); q.v.set(Math.cos(a) * s + (opt.dir ? opt.dir.x : 0), rnd(up[0], up[1]) + (opt.dir ? opt.dir.y || 0 : 0), Math.sin(a) * s + (opt.dir ? opt.dir.z : 0)); q.s = rnd(sz[0], sz[1]); q.t = 0; q.f = opt.floor != null ? opt.floor : p.y - 2; q.G = opt.g == null ? 9 : opt.g; q.L = opt.life || 1.3; q.on = true; }
    this.dLive = true;
  };
  /** 施法水流；同時只有一組，跟著角色與法杖尖端 */
  P.cast = function (dur) {
    var T = this.THREE;
    if (!this.cs) { var n = 40, S = 2, pos = [], idx = [], g = new T.BufferGeometry(); for (var s = 0; s < S; s++) for (var i = 0; i <= n; i++) { var b = pos.length / 3; pos.push(i / n, -1, s, i / n, 1, s); if (i < n) idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("aQ", new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); var u = { uC: { value: new T.Vector3() }, uTip: { value: new T.Vector3() }, uK: { value: 0 }, uA: { value: 0 }, uS: { value: 0.075 }, uX: { value: new T.Vector3(1, 0, 0) }, uM: { value: 0 } }; this.cs = { u: u, m: new T.Mesh(g, this.mat(BV, BF, u)) }; this.cs.m.frustumCulled = false; this.cs.m.renderOrder = 17; this.g.add(this.cs.m); }
    this.cs.on = true; this.cs.t = 0; this.cs.dur = dur || 0.7; this.cs.m.visible = true;
  };
  P.castEnd = function () { if (this.cs && this.cs.on && this.cs.t < this.cs.dur) this.cs.t = this.cs.dur; };
  P.rise = function (foot, top, R, right, dur) {
    var T = this.THREE; if (!this.rs) { this.cast(0.01); this.castEnd(); var u = { uC: { value: new T.Vector3() }, uTip: { value: new T.Vector3() }, uK: { value: 0 }, uA: { value: 0 }, uS: { value: 0.1 }, uX: { value: new T.Vector3() }, uM: { value: 1 } }; this.rs = { u: u, m: new T.Mesh(this.cs.m.geometry, this.mat(BV, BF, u)) }; this.rs.m.frustumCulled = false; this.rs.m.renderOrder = 20; this.g.add(this.rs.m); }
    var q = this.rs; q.on = true; q.t = 0; q.dur = dur; q.m.visible = true; q.u.uC.value.set(foot.x, foot.y, foot.z); q.u.uTip.value.set(top.x, top.y, top.z); q.u.uX.value.set(right.x, 0, right.z); q.u.uM.value = R; q.u.uK.value = 0;
  };
  /** opt：dur、teal、a、sy 高度比例 */
  P.shell = function (p, R, opt) {
    opt = opt || {}; var T = this.THREE, q = slot(this.shs, 3); if (!q) { var u = { uK: { value: 0 }, uA: { value: 0 }, uTeal: { value: 0 } }; q = { u: u, m: new T.Mesh(new T.SphereGeometry(1, 40, 18, 0, PI * 2, 0, PI / 2), this.mat(SV, SF, u)) }; q.m.frustumCulled = false; q.m.renderOrder = 17; this.g.add(q.m); this.shs.push(q); }
    q.on = true; q.t = 0; q.dur = opt.dur || 0.8; q.R = R; q.a = opt.a == null ? 1 : opt.a; q.sy = opt.sy || 1; q.u.uTeal.value = opt.teal || 0; q.m.position.set(p.x, p.y, p.z); q.m.scale.setScalar(0.01); q.m.visible = true; return q;
  };
  P.aimMesh = function () { if (!this.am) { var T = this.THREE, u = { uR: { value: 1 } }; this.am = new T.Mesh(new T.PlaneGeometry(2, 2, 18, 18), this.mat(AV, AF, u, true)); this.am.rotation.x = -PI / 2; this.am.frustumCulled = false; this.am.renderOrder = 13; this.am.visible = false; this.aU = u; this.g.add(this.am); } return this.am; };
  P.aimOn = function (R) { this.aU.uR.value = R; this.am.visible = true; this.aN = 0; };
  P.dropMat = function () { return NS.EarthCataclysm.out(new this.THREE.ShaderMaterial({ vertexShader: MV, fragmentShader: this.HD + MF, uniforms: { uT: this.tm, uA: { value: 0 }, uTc: { value: new this.THREE.Vector4(0, 0, 0, 0) } }, transparent: true, depthWrite: false })); };      // uTc：中心透出的顏色（柔水化勁的勁珠，看得出化解了什麼）
  /** 整圈捲浪，同 wave 的控制物件 */
  P.ring = function (c, H) { return this.wave(c, 0, PI * 2, H); };
  /** 捲浪：回傳控制物件 { set(R, a), end() } */
  P.wave = function (c, yaw, fan, H) {
    var T = this.THREE, q = this.waves.filter(function (x) { return !x.on; })[0], self = this;
    if (!q) { var u = { uR: { value: 1 }, uFan: { value: fan }, uH: { value: H }, uA: { value: 1 }, uFull: { value: 0 } }; q = { u: u, m: new T.Mesh(new T.PlaneGeometry(1, 1, this.o.low ? 48 : 84, 18), this.mat(WV, WF, u)) }; q.m.frustumCulled = false; q.m.renderOrder = 15; this.g.add(q.m); this.waves.push(q); }
    q.on = true; q.m.visible = true; q.m.position.set(c.x, c.y, c.z); q.m.rotation.y = yaw; q.u.uFan.value = fan; q.u.uH.value = H; q.u.uFull.value = fan > 6.2 ? 1 : 0;
    q.set = function (R, a, h) { q.u.uR.value = R; q.u.uA.value = a; if (h != null) q.u.uH.value = h; }; q.end = function () { q.on = false; q.m.visible = false; }; q.c = c; q.yaw = yaw; q.fan = fan; return q;
  };

  P.update = function (dt) {
    this.tm.value += dt; var self = this, k;
    this.rips.forEach(function (q) { if (!q.on) return; if (q.hold) { q.u.uK.value = q.hold.k; q.u.uA.value = q.hold.a; q.m.visible = true; return; } q.t += dt; if (q.t < 0) return; k = q.t / q.dur; q.m.visible = true; if (k >= 1) { q.on = q.m.visible = false; return; } q.u.uK.value = 1.05 * (1 - Math.pow(1 - k, 1.9)); q.u.uA.value = q.a * (1 - es((k - 0.5) / 0.5)); });
    this.crs.forEach(function (q) { if (!q.on) return; q.t += dt; k = q.t / q.dur; if (k >= 1) { q.on = q.m.visible = false; return; } q.u.uK.value = 1 - Math.pow(1 - k, 1.5); });
    var c = this.cs; if (c && c.on) { c.t += dt; k = c.t / c.dur; if (k > 1.35) { c.on = c.m.visible = false; } else { var p = this.o.center(); c.u.uC.value.set(p.x, p.y, p.z); this.o.tip(c.u.uTip.value); c.u.uK.value = k; c.u.uA.value = 1 - es((k - 1) / 0.35); } }
    this.shs.forEach(function (q) { if (!q.on) return; q.t += dt; k = q.t / q.dur; if (k >= 1) { q.on = q.m.visible = false; return; } var r = Math.max(0.05, q.R * (1 - Math.pow(1 - k, 2))); q.m.scale.set(r, r * q.sy, r); q.u.uA.value = q.a * Math.min(1, k * 8) * (1 - k * k); });
    c = this.rs; if (c && c.on) { c.t += dt; k = c.t / c.dur; if (k > 1.5) c.on = c.m.visible = false; else { c.u.uK.value = Math.min(1.1, k * 1.05); c.u.uA.value = 1 - es((k - 0.9) / 0.6); } }
    if (this.am && this.am.visible && ++this.aN > 2) this.am.visible = false;
    if (this.dLive) {
      var live = false, M = this._m; this.dr.forEach(function (q, i) {
        if (q.on) { q.t += dt; q.v.y -= q.G * dt; q.p.addScaledVector(q.v, dt); if (q.p.y < q.f || q.t > q.L) q.on = false; }
        if (!q.on) { M.makeScale(0, 0, 0); self.dm.setMatrixAt(i, M); return; }
        live = true; var v = q.v.length(), s = q.s * (1 - es((q.t / q.L - 0.6) / 0.4)), l = 1 + Math.min(1.8, v * 0.28); self._d.copy(q.v).multiplyScalar(1 / Math.max(v, 0.001)); self._q.setFromUnitVectors(self._u, self._d); self._s.set(s / Math.sqrt(l), s * l, s / Math.sqrt(l)); M.compose(q.p, self._q, self._s); self.dm.setMatrixAt(i, M);
      }); this.dm.instanceMatrix.needsUpdate = true; this.dm.visible = live; this.dLive = live;
    }
  };
  NS.WaterFX = WaterFX;
})(window);
