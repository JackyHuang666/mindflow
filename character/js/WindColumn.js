/*!
 * WindColumn — 風元素特殊技能 5「托舉旋風」的特效與風柱資料；施放、上升、滑翔在 CharacterSkillSystem 的 type: "updraft"
 *   地面升起一道旋轉的半透明青白色龍捲風柱（三層反向旋轉的風壁），發光的蒲公英光點向上盤旋；
 *   滑翔時手上抓著一朵大蒲公英
 * 用法：
 *   var c = new MFChar.WindColumn({ THREE, scene, vfx, low, groundAt });
 *   c.raise({ owner, name, x, y, z, r, h, left })   升起（同一位玩家只留最新一道；隊友的風柱連線後也用這個）
 *   c.puff(id, 手的位置(out), 傾斜 { x, z })   每幀呼叫＝顯示大蒲公英；停止呼叫就飄散
 *   c.clear()   c.update(dt)   c.dispose()；WindColumn.live：目前的風柱
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, E = NS.EarthCataclysm, PI = Math.PI, OUT = 0.8; if (!E) return;
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function es(x) { x = c01(x); return x * x * (3 - 2 * x); }
  function oc(x) { return 1 - Math.pow(1 - c01(x), 3); }
  var COL = "const vec3 TEAL = vec3(0.08, 0.74, 0.60); const vec3 MIST = vec3(0.92, 1.0, 0.98); const vec3 DEEP = vec3(0.01, 0.32, 0.34);";
  var WN = "float wn(vec2 p, float n){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float x0 = mod(i.x, n), x1 = mod(i.x + 1.0, n); return mix(mix(h21(vec2(x0, i.y)), h21(vec2(x1, i.y)), f.x), mix(h21(vec2(x0, i.y + 1.0)), h21(vec2(x1, i.y + 1.0)), f.x), f.y); }";
  // 風柱中心線隨高度搖擺，半徑下窄上寬
  var SH = "uniform float uT, uH, uK, uR; vec2 sway(float y){ return vec2(sin(y * 0.42 - uT * 1.9), cos(y * 0.36 - uT * 1.5)) * 0.05 * y * smoothstep(0.0, 4.0, y); } float rad(float s){ return uR * (0.36 + 1.55 * pow(s, 1.05) + 0.42 * exp(-s * 16.0)); }";
  var VS = SH + "uniform float uRk; varying vec2 vQ; varying float vF; varying float vC; void main(){ float s = uv.y, y = s * uH * uK, a = (uv.x > 0.9999 ? 0.0 : uv.x) * 6.2831853; float r = rad(s) * uRk * (1.0 + 0.10 * sin(a * 2.0 + y * 0.9 - uT * 5.0) + 0.05 * sin(a * 5.0 - y * 1.7 + uT * 7.0)); vec2 c = sway(y); vec4 q = modelMatrix * vec4(c.x + cos(a) * r, y, c.y + sin(a) * r, 1.0); vec3 n = vec3(cos(a), 0.0, sin(a)); vec3 v = cameraPosition - q.xyz; vC = length(v); vF = abs(dot(n, normalize(vec3(v.x, 0.0, v.z)))); vQ = vec2(uv.x, y); gl_Position = projectionMatrix * viewMatrix * q; }";
  // 風壁：一條條細碎的螺旋風絲（三種粗細），中間大多是透的
  var FS = E.NOISE + WN + COL + "uniform float uT, uO, uH, uK, uS; varying vec2 vQ; varying float vF; varying float vC; float wire(float a, float y, float N, float tw, float sp, float w0, float seed){ float g = sign(uS), wr = fbm(vec2(y * 0.8 + seed, seed * 3.0 - uT * 0.6)) * 0.9; float x = a * N * g + y * tw - uT * sp + wr, id = floor(x), f = abs(fract(x) - 0.5); float br = wn(vec2(a * 6.0 + y * 0.35, y * 0.9 - uT * 1.9 + mod(id, N) * 3.7 + seed), 6.0); float w1 = w0 * (0.45 + 1.1 * br); return (1.0 - smoothstep(w1 * 0.35, w1, f)) * smoothstep(0.34, 0.60, br); }" +
    " void main(){ float a = vQ.x, y = vQ.y, s = y / uH; float n = wn(vec2(a * 9.0 + y * 0.7 * uS - uT * 2.2 * uS, y * 0.8 - uT * 1.6), 9.0); float l1 = wire(a, y, 2.0, 0.52, 1.7, 0.20, 1.0), l2 = wire(a, y, 5.0, 1.25, 3.3, 0.17, 4.0), l3 = wire(a, y, 11.0, 2.6, 6.2, 0.20, 9.0); float rim = pow(1.0 - vF, 2.2); float v = clamp(l1 * 0.85 + l2 * 0.70 + l3 * 0.42, 0.0, 1.0);" +
    " float al = (0.03 + 0.12 * smoothstep(0.50, 0.8, n) + v * 0.68) * smoothstep(0.02, 0.42, vF + (n - 0.5) * 0.18) * (1.0 - smoothstep(0.70, 1.0, s + (n - 0.5) * 0.25)) * smoothstep(0.0, 0.05, s); al *= 0.22 + 0.78 * smoothstep(1.2, 5.0, vC); al = clamp(al, 0.0, 0.90) * uO; if (al < 0.006) discard; vec3 c = mix(mix(DEEP, TEAL, 0.55 + 0.5 * n), MIST, clamp(v * 0.80 + rim * 0.12, 0.0, 1.0)); gl_FragColor = vec4(c * al, al * 0.88); }";
  /* 底部塵土裙：被捲起的沙塵，貼著地面往外翻 */
  var KV = "uniform float uT, uR; varying vec2 vU; varying float vF; void main(){ vU = uv; float y = uv.y, a = (uv.x > 0.9999 ? 0.0 : uv.x) * 6.2831853, r = uR * (0.62 + 1.30 * pow(1.0 - y, 2.6) + 0.16 * sin(a * 3.0 - uT * 4.0 + y * 3.0)); vec4 q = modelMatrix * vec4(cos(a) * r, y * (1.15 + 0.35 * sin(a * 2.0 + uT * 1.7)), sin(a) * r, 1.0); vec3 v = cameraPosition - q.xyz; vF = abs(dot(vec2(cos(a), sin(a)), normalize(v.xz))); gl_Position = projectionMatrix * viewMatrix * q; }";
  var KF = E.NOISE + WN + "uniform float uT, uO; varying vec2 vU; varying float vF; void main(){ float a = vU.x, y = vU.y; float n = wn(vec2(a * 7.0 + y * 1.4 - uT * 1.6, y * 1.8 - uT * 0.9), 7.0) * 0.6 + wn(vec2(a * 18.0 + y * 3.2 - uT * 3.4, y * 3.6 - uT * 1.6), 18.0) * 0.4; float al = smoothstep(0.46, 0.80, n + (1.0 - y) * 0.16) * (1.0 - smoothstep(0.35, 1.0, y)) * smoothstep(0.0, 0.08, y) * smoothstep(0.05, 0.60, vF) * 0.85 * uO; if (al < 0.006) discard; gl_FragColor = vec4(mix(vec3(0.50, 0.50, 0.38), vec3(0.92, 0.95, 0.86), n) * al, al * 0.9); }";
  /* 頂端雲環：風柱散開成一圈旋轉的雲霧 */
  var CV = "varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  var CF = E.NOISE + COL + "uniform float uT, uO, uSp; varying vec2 vP; void main(){ float r = length(vP); if (r > 1.0) discard; float sp = atan(vP.y, vP.x) + log(r + 0.15) * 2.2 + uT * 1.3 * uSp; float n = fbm(vec2(cos(sp), sin(sp)) * 1.9 + r * 2.5), n2 = fbm(vec2(cos(sp), sin(sp)) * 4.6 - r * 3.0); float e = smoothstep(0.24, 0.52, r) * (1.0 - smoothstep(0.62, 1.0, r + (n2 - 0.5) * 0.3)); float al = smoothstep(0.36, 0.70, n * 0.65 + n2 * 0.4) * e * 0.62 * uO; if (al < 0.006) discard; gl_FragColor = vec4(mix(vec3(0.45, 0.82, 0.80), MIST, smoothstep(0.35, 0.65, n2)) * al, al * 0.88); }";
  /* 蒲公英光點：沿風柱往上盤旋，近看是一圈細絲 */
  var DV = SH + "attribute vec4 aS; uniform float uPx, uO; varying float vA; varying float vS; varying float vG; void main(){ vG = step(0.62, aS.x); float k = fract(uT * (0.20 + 0.16 * aS.x) + aS.y), y = k * uH * uK; float a = aS.z * 6.2831853 + y * 0.75 + uT * (2.2 + aS.x), r = rad(k) * (0.35 + 0.85 * aS.w); vec2 c = sway(y); vec4 e = viewMatrix * modelMatrix * vec4(c.x + cos(a) * r, y + 0.1, c.y + sin(a) * r, 1.0); gl_Position = projectionMatrix * e; gl_PointSize = clamp(uPx * (0.12 + 0.14 * aS.w) / max(-e.z, 0.1), 3.0, 64.0); vA = smoothstep(0.0, 0.06, k) * (1.0 - smoothstep(0.78, 1.0, k)) * uO; vS = aS.z * 6.28 + uT * 1.5 * (aS.x - 0.5); }";
  var DF = COL + "varying float vA; varying float vS; void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float c = cos(vS), s = sin(vS); p = vec2(c * p.x - s * p.y, s * p.x + c * p.y); float r = length(p); if (r > 1.0) discard; float a = atan(p.x, -p.y); float f = pow(0.5 + 0.5 * cos(a * 11.0), 5.0) * smoothstep(1.0, 0.78, r) * smoothstep(0.05, 0.22, r) * 0.8; float tip = f * smoothstep(0.55, 0.8, r); float g = exp(-r * r * 10.0) * 1.2, h = exp(-r * r * 2.4) * 0.34; float v = clamp(f + tip + g + h, 0.0, 1.0) * vA; if (v < 0.01) discard; gl_FragColor = vec4(mix(TEAL, vec3(1.0), clamp(f + g, 0.0, 1.0)) * v, v * 0.82); }";
  var DG = COL + "varying float vA; varying float vS; varying float vG; void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float c = cos(vS), s = sin(vS); p = vec2(c * p.x - s * p.y, s * p.x + c * p.y); float r = length(p); if (r > 1.0) discard; float a = atan(p.x, -p.y); float f = pow(0.5 + 0.5 * cos(a * 11.0), 5.0) * smoothstep(1.0, 0.78, r) * smoothstep(0.05, 0.22, r) * 0.8; float tip = f * smoothstep(0.55, 0.8, r); float g = exp(-r * r * 10.0) * 1.2, h = exp(-r * r * 2.4) * 0.34; float v = clamp(f + tip + g + h, 0.0, 1.0) * vA; if (v < 0.01) discard; gl_FragColor = vec4(mix(mix(TEAL, vec3(1.0, 0.66, 0.16), vG), mix(vec3(1.0), vec3(1.0, 0.95, 0.74), vG), clamp(f + g, 0.0, 1.0)) * v, v * 0.82); }";
  /* 底部地面：往內捲的風紋與塵環 */
  var GV = "varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  var GF = E.NOISE + COL + "uniform float uT, uO; varying vec2 vP; void main(){ float r = length(vP); if (r > 1.0) discard; float a = atan(vP.y, vP.x); float sp = a + log(r + 0.08) * 2.6 + uT * 4.2; float n = fbm(vec2(cos(sp), sin(sp)) * 1.8 + r * 2.0), arm = 1.0 - smoothstep(0.05, 0.22, abs(fract(sp * 5.0 / 6.2831853) - 0.5)); float v = max(arm * 0.8, smoothstep(0.45, 0.7, n) * 0.7) * smoothstep(0.02, 0.2, r) * (1.0 - smoothstep(0.55, 1.0, r)); float core = exp(-r * r * 9.0) * 0.6, dk = (1.0 - smoothstep(0.4, 1.0, r)) * 0.30, al = clamp(max(max(v, core), dk), 0.0, 1.0) * uO; if (al < 0.005) discard; gl_FragColor = vec4(mix(DEEP, mix(TEAL, MIST, v * 0.7 + core), clamp(max(v, core) * 1.7, 0.0, 1.0)) * al, al * 0.9); }";
  /* 大蒲公英 */
  var LV = "attribute float aK; varying float vK; void main(){ vK = aK; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  var LF = COL + "uniform float uO; varying float vK; void main(){ float a = mix(0.95, 0.55, vK) * uO; gl_FragColor = vec4(mix(vec3(0.20, 0.62, 0.42), MIST, vK) * a, a); }";
  var TV = "attribute float aZ; uniform float uPx, uO; varying float vA; varying float vS; void main(){ vec4 e = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * e; gl_PointSize = clamp(uPx * 0.22 * uO / max(-e.z, 0.1), 3.0, 90.0); vA = 0.85 * uO; vS = aZ; }";

  function WindColumn(o) { this.o = o; this.tm = { value: 0 }; this.px = { value: 600 }; this.on = []; this.pool = []; this.pf = {}; this.g = new o.THREE.Group(); this.g.name = "WindColumn"; this.g.userData.mfFx = true; o.scene.add(this.g); }
  WindColumn.live = [];
  var P = WindColumn.prototype;
  P.pix = function (m) { var self = this; m.onBeforeRender = function (r, s, cam) { var t = r.getRenderTarget(); self.px.value = (t ? t.height : r.domElement.height) * cam.projectionMatrix.elements[5] * 0.5; }; };
  P.make = function () {
    if (this.pool.length) return this.pool.pop(); var T = this.o.THREE, self = this, low = !!this.o.low, V = function (x) { return { value: x }; }, B = { g: new T.Group() }, i; this.g.add(B.g);
    if (!this.geo) this.geo = { cyl: new T.CylinderGeometry(1, 1, 1, low ? 28 : 44, low ? 36 : 64, true) };
    var u = B.u = { uT: this.tm, uH: V(15), uK: V(0), uR: V(1.5), uO: V(0), uPx: this.px }; B.walls = [[1, 1, 17], [0.72, -0.75, 16], [0.40, 1.5, 15]].map(function (q) { var x = { uRk: V(q[0]), uS: V(q[1]) }; for (var k in u) x[k] = u[k]; var m = new T.Mesh(self.geo.cyl, E.glowMaterial(T, VS, FS, x)); m.frustumCulled = false; m.renderOrder = q[2]; B.g.add(m); return m; });
    var n = low ? 60 : 140, a = new Float32Array(n * 4); for (i = 0; i < a.length; i++) a[i] = Math.random(); var dg = new T.BufferGeometry(); dg.setAttribute("position", new T.BufferAttribute(new Float32Array(n * 3), 3)); dg.setAttribute("aS", new T.BufferAttribute(a, 4)); B.dots = new T.Points(dg, E.glowMaterial(T, DV, DG, u)); B.dots.frustumCulled = false; B.dots.renderOrder = 19; this.pix(B.dots); B.g.add(B.dots);
    B.sk = new T.Mesh(this.geo.cyl, E.glowMaterial(T, KV, KF, u)); B.sk.frustumCulled = false; B.sk.renderOrder = 14; B.g.add(B.sk); if (low) B.walls[2].visible = false;      // 手機少一層風壁
    B.cl = (low ? [[1, 1, 0]] : [[1, 1, 0], [0.78, -1.5, 0.7]]).map(function (q) { var m = new T.Mesh(new T.PlaneGeometry(2, 2).rotateX(-PI / 2), E.glowMaterial(T, CV, CF, { uT: self.tm, uO: u.uO, uSp: V(q[1]) })); m.renderOrder = 18; m.frustumCulled = false; m.userData.k = q; B.g.add(m); return m; });
    B.gr = new T.Mesh(new T.PlaneGeometry(2, 2).rotateX(-PI / 2), E.glowMaterial(T, GV, GF, u)); B.gr.material.polygonOffset = true; B.gr.material.polygonOffsetFactor = B.gr.material.polygonOffsetUnits = -4; B.gr.renderOrder = 13; B.g.add(B.gr); B.g.visible = false; return B;
  };
  P.warm = function () { if (this.geo) return; var B = this.wB = this.make(); B.g.visible = true; B.g.position.set(0, -80, 0); this.puff("warm", function (v) { return v.set(0, -80, 0); }); this.wN = 3; };
  P.raise = function (q) {
    var B = this.make(), T = this.o.THREE, L = WindColumn.live, i, R = q.r * 1.9; this.on.forEach(function (X) { if (X.q.owner === q.owner) X.q.left = Math.min(X.q.left, 0.4); }); for (i = L.length - 1; i >= 0; i--) if (L[i].owner === q.owner) L.splice(i, 1);
    B.q = q; B.t = 0; L.push(q); this.on.push(B); B.g.visible = true; B.g.position.set(q.x, q.y, q.z); B.u.uH.value = q.h + 2.5; B.u.uR.value = q.r; B.gr.scale.setScalar(R); B.gr.position.y = 0.04; E.drape(T, B.gr, q, R, this.o.groundAt, true);
    var v = this.o.vfx, c = new T.Vector3(q.x, q.y + 0.2, q.z); if (v) { v.burst({ pos: c, count: this.o.low ? 18 : 46, speed: [1.5, 5], life: [0.5, 1.1], size: [0.14, 0.02], color: [0xf2fff9, 0x35dcb0], up: 5, drag: 1.8 }); v.shockwave({ pos: c, color: 0x7ff5d2, r0: 0.3, r1: q.r * 2.4, dur: 0.5, opacity: 0.7 }); }
  };
  P.end = function (B) { this.on.splice(this.on.indexOf(B), 1); var i = WindColumn.live.indexOf(B.q); if (i >= 0) WindColumn.live.splice(i, 1); B.g.visible = false; this.pool.push(B); };
  P.puff = function (id, at, tilt) {
    var W = this.pf[id], T = this.o.THREE; if (!W) {
      W = this.pf[id] = { k: 0, g: new T.Group(), u: { uO: { value: 0 }, uPx: this.px } }; this.g.add(W.g); var n = 44, L = [], K = [], C = [], Z = [], i, HY = 0.62, R = 0.46;
      function seg(a, b, ka, kb) { L.push(a[0], a[1], a[2], b[0], b[1], b[2]); K.push(ka, kb); } [-0.008, 0, 0.008].forEach(function (x) { seg([x, -0.25, 0], [x, HY, 0], 0, 0.3); seg([0, -0.25, x], [0, HY, x], 0, 0.3); });
      for (i = 0; i < n; i++) { var y = 1 - (i + 0.5) / n * 1.35, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996, p = [Math.cos(a) * r * R * 1.12, HY + y * R * 0.86, Math.sin(a) * r * R * 1.12]; seg([0, HY, 0], p, 0.4, 1); C.push(p[0], p[1], p[2]); Z.push(a); }
      var lg = new T.BufferGeometry(); lg.setAttribute("position", new T.Float32BufferAttribute(L, 3)); lg.setAttribute("aK", new T.Float32BufferAttribute(K, 1)); var ln = new T.LineSegments(lg, E.glowMaterial(T, LV, LF, W.u)); ln.frustumCulled = false; ln.renderOrder = 20; W.g.add(ln);
      var tg = new T.BufferGeometry(); tg.setAttribute("position", new T.Float32BufferAttribute(C, 3)); tg.setAttribute("aZ", new T.Float32BufferAttribute(Z, 1)); var pt = new T.Points(tg, E.glowMaterial(T, TV, DF, W.u)); pt.frustumCulled = false; pt.renderOrder = 21; this.pix(pt); W.g.add(pt);
      var hd = new T.Mesh(new T.SphereGeometry(0.055, 12, 8), new T.MeshStandardMaterial({ color: new T.Color(0x9fdc8a).convertSRGBToLinear(), roughness: 0.6 })); hd.position.y = HY; W.g.add(hd); W.head = hd;
    }
    if (!W.g.visible) W.k = 0; W.keep = 2; W.fn = at; W.tl = tilt; W.g.visible = true;
  };
  P.clear = function () { while (this.on.length) this.end(this.on[0]); for (var k in this.pf) this.pf[k].g.visible = false; };
  P.update = function (dt) {
    this.tm.value += dt; if (this.wN && !--this.wN) { this.wB.g.visible = false; this.pool.push(this.wB); this.wB = null; this.pf.warm.g.visible = false; } var i, B, k, W;
    for (i = this.on.length - 1; i >= 0; i--) { B = this.on[i]; B.t += dt; B.q.left -= dt; if (B.q.left <= 0) { this.end(B); continue; } var o = es(B.q.left / OUT), cp = this.o.camera && this.o.camera.position; B.u.uO.value = o * (cp ? 0.28 + 0.72 * es((Math.hypot(cp.x - B.q.x, cp.z - B.q.z) - 2.5) / 5) : 1);      // 鏡頭在風柱裡時調淡
      B.u.uK.value = Math.max(0.02, oc(B.t / 0.7)); B.u.uR.value = B.q.r * (0.5 + 0.5 * oc(B.t / 0.5)) * (1 + 0.5 * (1 - o)); }
    var fx = this.fx, hum = 0; for (i = 0; i < this.on.length; i++) {
      B = this.on[i]; var kk = oc(B.t / 0.9), q = B.q; B.cl.forEach(function (m) { var z = m.userData.k; m.position.y = (q.h + 0.6 + z[2]) * oc(B.t / 0.7); m.scale.setScalar(q.r * (1.2 + 2.6 * kk) * z[0]); }); if (!fx) continue; hum = Math.max(hum, fx.near({ x: q.x, y: q.y + 1, z: q.z }) * es(q.left / OUT));
      if ((B.lt = (B.lt || 0) - dt) <= 0) { B.lt = this.o.low ? 0.22 : 0.09; fx.leaves({ x: q.x, y: q.y + 0.1, z: q.z }, 1, { r0: q.r * 0.8, r1: q.r * 1.5, speed: [-0.4, 0.3], up: [4, 9], spin: 4.5, life: 1.3 }); if (this.o.vfx) this.o.vfx.burst({ pos: new this.o.THREE.Vector3(q.x, q.y + 0.15, q.z), count: 1, speed: [1.6, 3], life: [0.6, 1.1], size: [0.18, 0.5], color: [0xe9efe0, 0xb9b79a], up: 0.5, drag: 2.2, alpha: 0.28, jitter: q.r * 0.6 }); }
      if ((B.pt = (B.pt || 0) - dt) <= 0) { B.pt = 0.7; fx.pulse(q, 5.5, 0.75, 1.3); }
    } if (fx && hum > 0.01) fx.hum("column", hum * 0.13, 340);
    for (k in this.pf) {
      W = this.pf[k]; if (!W.g.visible || k === "warm") continue; W.keep--; if (W.keep > 0) { W.k = Math.min(1, W.k + dt * 3.2); W.fn(W.g.position); var t = W.tl || { x: 0, z: 0 }; W.g.rotation.x += (t.z * 0.35 - W.g.rotation.x) * Math.min(1, dt * 5); W.g.rotation.z += (-t.x * 0.35 - W.g.rotation.z) * Math.min(1, dt * 5); }
      else { if (W.keep === 0 && this.o.vfx) this.o.vfx.burst({ pos: W.g.position.clone().add(new this.o.THREE.Vector3(0, 0.6, 0)), count: this.o.low ? 12 : 28, speed: [0.4, 1.6], life: [0.7, 1.5], size: [0.09, 0.02], color: [0xffffff, 0x6fe8c8], up: 0.7, drag: 1.4 }); W.k -= dt * 5; if (W.k <= 0) { W.g.visible = false; continue; } }
      W.u.uO.value = es(W.k); W.g.scale.setScalar(0.2 + 0.8 * es(W.k));
    }
  };
  P.dispose = function () { this.clear(); this.o.scene.remove(this.g); this.g.traverse(function (m) { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); this.pool = []; this.pf = {}; this.geo = null; };
  NS.WindColumn = WindColumn;
})(window);
