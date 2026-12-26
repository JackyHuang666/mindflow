/*!
 * WindField — 風元素特殊技能 4「領航風場」的特效與風場資料；施放、加速、二段跳在 CharacterSkillSystem 的 type: "gale"
 *   腳下展開直徑 12 公尺的青色風紋陣（貼合地形），風暴往外推開，邊緣一圈矮風牆、陣內往上飄的氣流與蒲公英；
 *   御風中的成員兩腳腳踝各有一圈旋轉的白色小風翼
 * 用法：
 *   var f = new MFChar.WindField({ THREE, scene, vfx, low, groundAt });
 *   f.open({ owner, name, x, y, z, r, left })   展開（同一位玩家只留最新一座；隊友的風場連線後也用這個）
 *   f.wings(id, 腳踝位置(side 0｜1, out), 大小)  每幀呼叫；停止呼叫就自動收起
 *   f.leap(腳底位置)  二段跳的風圈   f.clear()   f.update(dt)   f.dispose()
 *   WindField.live：目前的風場；WindField.inside(p)＝所在的風場或 null
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, E = NS.EarthCataclysm, PI = Math.PI, OUT = 0.9; if (!E) return;
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function es(x) { x = c01(x); return x * x * (3 - 2 * x); }
  function oc(x) { return 1 - Math.pow(1 - c01(x), 3); }
  var COL = "const vec3 TEAL = vec3(0.34, 0.80, 0.74); const vec3 MIST = vec3(0.90, 1.0, 0.97); const vec3 DEEP = vec3(0.10, 0.42, 0.44);";
  /* 風紋陣：外圈雙環＋刻度、八道風形紋、內圈反向旋轉的捲葉、流動的渦線；uG 展開半徑 0～1、uW 往外推的風暴波前 */
  var GV = "varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  // 繞一圈接得起來的雜訊（p.x 每 n 格重複）
  var WN = "float wn(vec2 p, float n){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float x0 = mod(i.x, n), x1 = mod(i.x + 1.0, n); return mix(mix(h21(vec2(x0, i.y)), h21(vec2(x1, i.y)), f.x), mix(h21(vec2(x0, i.y + 1.0)), h21(vec2(x1, i.y + 1.0)), f.x), f.y); }";
  var GF = E.NOISE + WN + COL + "uniform float uT, uO, uG, uW, uR, uLy; varying vec2 vP; const float PI = 3.14159265; float ln(float d, float w, float aa){ return 1.0 - smoothstep(w, w + aa, abs(d)); }" +
    " float sector(float a, float n){ return (fract(a / (2.0 * PI) * n) - 0.5) * 2.0 * PI / n; }" +
    // 一片捲起的風葉：在扇形區內，a 為離中線的角度、r 為半徑（公尺）；邊緣柔和，再由風絲打散
    " float blade(float r, float a, float r0, float r1, float bend, float w){ float k = clamp((r - r0) / (r1 - r0), 0.0, 1.0); float c = bend * (k - 0.35) * (k - 0.35); float d = (a - c) * r; float th = w * sin(PI * pow(k, 0.7)); float s = wn(vec2(d * 15.0 + 60.0 + r1 * 7.0, r * 0.75 - uT * 1.3 + 30.0), 4096.0), s2 = wn(vec2(d * 34.0 + 90.0, r * 1.3 - uT * 2.0 + 30.0), 4096.0); return (1.0 - smoothstep(th * 0.45, th * 1.5 + 0.03, abs(d) + (s - 0.5) * 0.10)) * (0.42 + 0.55 * smoothstep(0.25, 0.75, s) + 0.35 * s2) * step(r0, r) * step(r, r1); }" +
    " void main(){ vec2 p = vP * uR * 1.06; float r = length(p); if (r > uR * 1.06) discard; float R = uR * uG, a = atan(p.y, p.x) + uLy * 0.35, q = r / max(R, 0.01) * uR, aa = fwidth(r) * 1.3; float in1 = 1.0 - smoothstep(R * 0.94, R * 1.01, r); float sa = a / (2.0 * PI) + 0.5, lr = log(q + 0.5);" +
    " float f = wn(vec2(sa * 60.0 + lr * 22.0, lr * 3.4 - uT * 1.5), 60.0), g = wn(vec2(sa * 22.0 + lr * 8.0, lr * 1.8 - uT * 0.9), 22.0), h = wn(vec2(sa * 9.0 - uT * 0.5, q * 0.6), 9.0); float st = 0.70 + 0.35 * h;" +
    " float b = blade(q, sector(a - uT * 0.22, 8.0), uR * 0.50, uR * 0.92, 1.35, 0.20); b = max(b, blade(q, sector(a - uT * 0.22 + PI / 8.0, 8.0), uR * 0.60, uR * 0.88, 1.1, 0.10) * 0.8); b = max(b, blade(q, sector(a + uT * 0.40, 6.0), uR * 0.10, uR * 0.44, -1.5, 0.15) * 0.95);" +
    " float rg = max(ln(q - uR + 0.10, 0.05, aa + 0.05), ln(q - uR * 0.48, 0.03, aa + 0.05) * 0.8) * smoothstep(0.30, 0.65, h) * (0.35 + 0.8 * f); float th = smoothstep(0.52, 0.86, g) * (0.20 + 0.9 * f) * smoothstep(0.03, 0.2, q / uR) * (0.35 + 0.45 * smoothstep(0.4, 1.0, q / uR));" +
    " float d = uW * uR * 1.06 - r; float wave = uW < 1.0 ? (exp(-pow(d * 1.5, 2.0)) * 0.95 + smoothstep(0.0, 0.3, d) * exp(-d * 0.7) * 0.45) * (0.25 + 0.95 * f) * (1.0 - uW * uW) : 0.0;" +
    " float lineA = max(b * st, rg) * in1, wi = th * 0.62 * in1, glow = (0.05 + 0.09 * smoothstep(0.55, 1.0, q / uR)) * in1; float al = clamp(mix(max(max(lineA * 0.95, wi), max(wave, glow)), max(b * st * 0.75, wi * 0.55) * in1, uLy), 0.0, 1.0) * uO; if (al < 0.004) discard; vec3 c = mix(mix(DEEP, TEAL, clamp(0.35 + lineA + wi, 0.0, 1.0)), MIST, clamp(lineA * 0.95 + wave * 0.6 + wi * 0.6 + uLy * 0.25, 0.0, 1.0)); gl_FragColor = vec4(c * al, al * 0.90); }";
  /* 邊緣矮風牆：斜斜往上捲的細風絲 */
  var WV = "uniform float uH, uRr; varying vec2 vU; void main(){ vU = uv; if (vU.x > 0.9999) vU.x = 0.0; float s = 1.0 + 0.05 * uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x * uRr * s, uv.y * uH, position.z * uRr * s, 1.0); vU.x = uv.x; }";
  var WF = E.NOISE + WN + COL + "uniform float uT, uO, uS; varying vec2 vU; void main(){ float x = vU.x, y = vU.y; float s = wn(vec2(x * 40.0 + y * 1.5 + uT * 1.7 * uS, y * 1.6 - uT * 0.5), 40.0), f = wn(vec2(x * 120.0 + y * 5.0 + uT * 5.0 * uS, y * 5.0 - uT * 1.2), 120.0), n = wn(vec2(x * 14.0 + uT * 0.5 * uS, 1.5), 14.0); float v = smoothstep(0.40, 0.80, s) * (0.25 + 0.95 * f) * (1.0 - smoothstep(0.10, 0.45 + 0.6 * n, y)); float al = (v * 0.85 + exp(-y * 12.0) * 0.16) * uO; if (al < 0.006) discard; gl_FragColor = vec4(mix(TEAL, MIST, clamp(v * 1.1 + 0.15, 0.0, 1.0)) * al, al * 0.80); }";
  /* 陣內的小旋風：上寬下窄、左右擺動，在陣裡繞行 */
  var SV = "uniform float uT, uH, uRr, uS; varying vec2 vU; varying float vF; void main(){ vU = uv; float y = uv.y, a = (uv.x > 0.9999 ? 0.0 : uv.x) * 6.2831853, r = uRr * (0.22 + 0.78 * pow(y, 1.3)) * (1.0 + 0.10 * sin(a * 2.0 + y * 5.0 - uT * 6.0)); vec3 q = vec3(cos(a) * r + 0.16 * y * sin(uT * 2.3 + y * 3.0 + uS), y * uH, sin(a) * r + 0.16 * y * cos(uT * 1.9 + y * 2.6 + uS)); vec4 wq = modelMatrix * vec4(q, 1.0); vec3 v = cameraPosition - wq.xyz; vF = dot(vec2(cos(a), sin(a)), normalize(v.xz + vec2(0.0001))); gl_Position = projectionMatrix * viewMatrix * wq; }";
  var SF = E.NOISE + WN + COL + "uniform float uT, uO; varying vec2 vU; varying float vF; void main(){ float x = vU.x, y = vU.y; float s = wn(vec2(x * 5.0 + y * 4.6 + uT * 2.6, y * 1.5 - uT * 0.8), 5.0), f = wn(vec2(x * 18.0 + y * 16.5 + uT * 7.0, y * 3.5 - uT * 1.6), 18.0); float al = min(0.9, smoothstep(0.26, 0.74, s) * (0.40 + 0.85 * f) + 0.15) * smoothstep(0.10, 0.62, abs(vF)) * smoothstep(0.0, 0.08, y) * (1.0 - smoothstep(0.50, 1.0, y + (s - 0.5) * 0.4)) * uO; if (al < 0.006) discard; gl_FragColor = vec4(mix(TEAL, MIST, clamp(s * 0.6 + f * 0.6, 0.0, 1.0)) * al, al * 0.82); }";
  var DV = "attribute vec4 aS; uniform float uT, uPx, uO, uR; varying float vA; void main(){ float k = fract(uT * (0.16 + 0.14 * aS.x) + aS.y); float r = uR * sqrt(aS.w) * 0.96, a = aS.z * 6.2831853 + uT * 0.35 + k * 0.9; vec4 e = modelViewMatrix * vec4(cos(a) * r, 0.05 + k * (1.3 + 1.2 * aS.x), sin(a) * r, 1.0); gl_Position = projectionMatrix * e; gl_PointSize = clamp(uPx * (0.05 + 0.05 * aS.x) / max(-e.z, 0.1), 2.0, 40.0); vA = smoothstep(0.0, 0.15, k) * (1.0 - smoothstep(0.55, 1.0, k)) * uO; }";
  var DF = COL + "varying float vA; void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot(p, p); if (r > 1.0) discard; float a = (exp(-r * 8.0) + exp(-r * 2.6) * 0.4) * vA; gl_FragColor = vec4(mix(TEAL, vec3(1.0), clamp(exp(-r * 6.0) * 1.1, 0.0, 1.0)) * min(a, 1.0), min(a, 1.0) * 0.8); }";
  var TV = "varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  var TF = "uniform sampler2D uM; uniform float uO; varying vec2 vU; void main(){ vec4 t = texture2D(uM, vU); float a = t.a * uO; if (a < 0.01) discard; gl_FragColor = vec4(t.rgb * a, a * 0.96); }";
  /* 腳踝外的細風圈 */
  var RF = E.NOISE + COL + "uniform float uT, uO; varying vec2 vU; void main(){ float a = vU.x * 6.2831853 - uT * 9.0; vec2 q = vec2(cos(a), sin(a)); float n = fbm(q * 1.4 + vU.y); float al = smoothstep(0.38, 0.66, n) * (1.0 - abs(vU.y * 2.0 - 1.0)) * uO; if (al < 0.01) discard; gl_FragColor = vec4(mix(TEAL, MIST, 0.65) * al, al * 0.75); }";

  function wingTex(T) {                                           // 小風翼：三層白羽，根部在左下
    var c = w.document.createElement("canvas"), g; c.width = c.height = 128; g = c.getContext("2d"); g.lineJoin = g.lineCap = "round";
    [[[8, 100], [40, 118], [86, 108], [104, 84], [70, 82], [30, 84]], [[8, 92], [44, 96], [104, 80], [118, 50], [76, 56], [28, 72]], [[8, 82], [36, 66], [96, 48], [122, 10], [66, 16], [18, 52]]].forEach(function (p, i) {
      g.beginPath(); g.moveTo(p[0][0], p[0][1]); g.quadraticCurveTo(p[1][0], p[1][1], p[2][0], p[2][1]); g.quadraticCurveTo(p[3][0] + 2, p[3][1] + 10, p[3][0], p[3][1]); g.quadraticCurveTo(p[4][0], p[4][1], p[5][0], p[5][1]); g.quadraticCurveTo(p[0][0], p[0][1] - 8, p[0][0], p[0][1]); g.closePath();
      var r = g.createLinearGradient(0, 100, 124, 20); r.addColorStop(0, "#c8fff0"); r.addColorStop(0.45, "#ffffff"); r.addColorStop(1, "#ffffff"); g.fillStyle = r; g.fill(); g.strokeStyle = "#1fa58c"; g.lineWidth = 3; g.stroke();
    });
    return new T.CanvasTexture(c);
  }

  function WindField(o) { this.o = o; this.tm = { value: 0 }; this.px = { value: 600 }; this.on = []; this.pool = []; this.wg = {}; this.g = new o.THREE.Group(); this.g.name = "WindField"; this.g.userData.mfFx = true; o.scene.add(this.g); this.v = new o.THREE.Vector3(); }
  WindField.live = [];
  WindField.inside = function (p) { for (var i = 0; i < WindField.live.length; i++) { var q = WindField.live[i]; if (Math.hypot(p.x - q.x, p.z - q.z) < q.r && p.y > q.y - 2.5 && p.y < q.y + 6) return q; } return null; };
  var P = WindField.prototype;
  P.build = function () { if (this.geo) return; var T = this.o.THREE; this.tex = wingTex(T); this.geo = { cyl: new T.CylinderGeometry(1, 1, 1, this.o.low ? 48 : 80, 1, true), ring: new T.CylinderGeometry(1, 1, 1, 24, 1, true), tw: new T.CylinderGeometry(1, 1, 1, 36, 16, true), wing: new T.PlaneGeometry(1, 1).translate(0.5, 0.05, 0) }; };
  P.make = function () {
    if (this.pool.length) return this.pool.pop(); this.build(); var T = this.o.THREE, self = this, V = function (x) { return { value: x }; }, B = { g: new T.Group() }, u = B.u = { uT: this.tm, uO: V(0), uG: V(0), uW: V(0), uR: V(6), uPx: this.px }; this.g.add(B.g);
    B.gr = new T.Mesh(new T.PlaneGeometry(2, 2).rotateX(-PI / 2), E.glowMaterial(T, GV, GF, Object.assign({ uLy: V(0) }, u))); B.gr.material.polygonOffset = true; B.gr.material.polygonOffsetFactor = B.gr.material.polygonOffsetUnits = -4; B.gr.renderOrder = 13; B.gr.frustumCulled = false; B.g.add(B.gr);
    if (!this.o.low) { B.up = new T.Mesh(B.gr.geometry, E.glowMaterial(T, GV, GF, Object.assign({ uLy: V(1) }, u))); B.up.renderOrder = 16; B.up.frustumCulled = false; B.g.add(B.up); }      // 浮起的第二層風紋
    B.tw = [0, 1, 2].slice(0, this.o.low ? 2 : 3).map(function (n) { var m = new T.Mesh(self.geo.tw, E.glowMaterial(T, SV, SF, { uT: self.tm, uO: V(0), uH: V(1.55 + n * 0.3), uRr: V(0.46 + n * 0.06), uS: V(n * 2.1) })); m.renderOrder = 17; m.frustumCulled = false; B.g.add(m); return m; });
    B.walls = [[1, 0.95, 1], [0.985, 0.55, -1.4]].map(function (q) { var x = { uT: self.tm, uO: V(0), uH: V(q[1]), uRr: V(6), uS: V(q[2]) }, m = new T.Mesh(self.geo.cyl, E.glowMaterial(T, WV, WF, x)); m.userData.k = q[0]; m.userData.h = q[1]; m.renderOrder = 17; m.frustumCulled = false; B.g.add(m); return m; });
    var n = this.o.low ? 36 : 90, a = new Float32Array(n * 4), i; for (i = 0; i < a.length; i++) a[i] = Math.random(); var dg = new T.BufferGeometry(); dg.setAttribute("position", new T.BufferAttribute(new Float32Array(n * 3), 3)); dg.setAttribute("aS", new T.BufferAttribute(a, 4)); B.dots = new T.Points(dg, E.glowMaterial(T, DV, DF, u)); B.dots.frustumCulled = false; B.dots.renderOrder = 18; B.g.add(B.dots);
    B.dots.onBeforeRender = function (r, s, cam) { var t = r.getRenderTarget(); self.px.value = (t ? t.height : r.domElement.height) * cam.projectionMatrix.elements[5] * 0.5; }; B.g.visible = false; return B;
  };
  P.warm = function () { if (this.geo) return; var B = this.wB = this.make(); B.g.visible = true; B.g.position.set(0, -60, 0); this.wings("warm", function (s, v) { return v.set(s, -60, 0); }, 1); this.wN = 3; };
  P.open = function (q) {
    var B = this.make(), T = this.o.THREE, L = WindField.live, i; this.on.forEach(function (X) { if (X.q.owner === q.owner) X.q.left = Math.min(X.q.left, 0.4); }); for (i = L.length - 1; i >= 0; i--) if (L[i].owner === q.owner) L.splice(i, 1);
    B.q = q; B.t = 0; L.push(q); this.on.push(B); B.g.visible = true; B.g.position.set(q.x, q.y, q.z); B.u.uR.value = q.r; B.gr.scale.setScalar(q.r * 1.06); B.gr.position.y = 0.04; if (B.up) B.up.scale.copy(B.gr.scale); E.drape(T, B.gr, q, q.r * 1.06, this.o.groundAt, !!this.o.low);
    var v = this.o.vfx; if (v) { var c = new T.Vector3(q.x, q.y + 0.2, q.z); v.burst({ pos: c, count: this.o.low ? 22 : 60, speed: [3, 9], life: [0.5, 1.1], size: [0.12, 0.02], color: [0xf2fff9, 0x35dcb0], up: 0.8, drag: 2.2 }); v.shockwave({ pos: c, color: 0x7ff5d2, r0: 0.4, r1: q.r * 1.05, dur: 0.6, opacity: 0.55 }); }
  };
  P.end = function (B) { this.on.splice(this.on.indexOf(B), 1); var i = WindField.live.indexOf(B.q); if (i >= 0) WindField.live.splice(i, 1); B.g.visible = false; this.pool.push(B); };
  P.wings = function (id, ankle, s) {
    this.build(); var W = this.wg[id], T = this.o.THREE, self = this; if (!W) {
      W = this.wg[id] = { k: 0, g: new T.Group(), u: { uM: { value: this.tex }, uO: { value: 0 } }, feet: [] }; this.g.add(W.g);
      [0, 1].forEach(function (f) { var g = new T.Group(); W.g.add(g); var sp = new T.Group(); g.add(sp); [0, 1, 2].forEach(function (n) { var h = new T.Group(); h.rotation.y = n * 2 * PI / 3; sp.add(h); var m = new T.Mesh(self.geo.wing, E.glowMaterial(T, TV, TF, W.u)); m.position.x = 0.075; m.scale.setScalar(0.125); m.renderOrder = 21; m.frustumCulled = false; h.add(m); }); var r = new T.Mesh(self.geo.ring, E.glowMaterial(T, TV, RF, { uT: self.tm, uO: W.u.uO })); r.scale.set(0.115, 0.035, 0.115); r.renderOrder = 20; r.frustumCulled = false; g.add(r); W.feet.push({ g: g, sp: sp }); });
    }
    W.keep = 2; W.fn = ankle; W.s = s || 1; W.g.visible = true;
  };
  P.leap = function (p) { var v = this.o.vfx, T = this.o.THREE, c = new T.Vector3(p.x, p.y + 0.05, p.z); this.flare = 1; if (!v) return; v.shockwave({ pos: c, color: 0x9ffbe0, r0: 0.15, r1: 1.15, dur: 0.4, opacity: 0.9 }); v.shockwave({ pos: c.clone(), color: 0xffffff, r0: 0.1, r1: 0.7, dur: 0.3, opacity: 0.8 }); v.burst({ pos: c.clone(), count: this.o.low ? 10 : 22, speed: [0.8, 2.6], life: [0.35, 0.8], size: [0.10, 0.02], color: [0xffffff, 0x4fe8c0], up: -0.8, drag: 2.2 }); };
  P.clear = function () { while (this.on.length) this.end(this.on[0]); for (var k in this.wg) { this.wg[k].g.visible = false; this.wg[k].k = 0; } };
  P.update = function (dt) {
    this.tm.value += dt; if (this.wN && !--this.wN) { this.wB.g.visible = false; this.pool.push(this.wB); this.wB = null; } var i, B, k, self = this; this.flare = Math.max(0, (this.flare || 0) - dt * 2);
    for (i = this.on.length - 1; i >= 0; i--) {
      B = this.on[i]; B.t += dt; B.q.left -= dt; if (B.q.left <= 0) { this.end(B); continue; } var o = es(B.q.left / OUT), g = oc(B.t / 0.55), u = B.u; u.uO.value = o; u.uG.value = Math.max(0.02, g * (0.55 + 0.45 * o)); u.uW.value = Math.min(1, B.t / 0.8);
      B.walls.forEach(function (m) { var x = m.material.uniforms; x.uRr.value = B.q.r * u.uG.value * m.userData.k; x.uH.value = m.userData.h * (1 + 2.2 * Math.exp(-B.t * 3.2)); x.uO.value = o * es(B.t / 0.2) * 0.9; }); if (B.up) B.up.position.y = 0.04 + (0.24 + 0.05 * Math.sin(B.t * 1.6)) * oc(B.t / 0.9) * o; this.air(B, dt, o);
    }
    for (k in this.wg) {
      var W = this.wg[k]; if (!W.g.visible) continue; W.keep--; W.k += ((W.keep > 0 ? 1 : 0) - W.k) * Math.min(1, dt * 7); if (W.keep <= 0 && W.k < 0.03) { W.g.visible = false; if (k === "warm") { this.g.remove(W.g); W.g.traverse(function (m) { if (m.material) m.material.dispose(); }); delete this.wg[k]; } continue; } W.u.uO.value = Math.min(1, W.k * 1.2);
      W.feet.forEach(function (f, n) { W.fn(n, f.g.position); f.sp.rotation.y = self.tm.value * (n ? -7 : 7) + n * 0.6; var fl = Math.sin(self.tm.value * 16 + n * 2) * 0.22 + self.flare * 0.4; f.sp.children.forEach(function (h) { h.children[0].rotation.z = fl; if (n) h.children[0].scale.x = -Math.abs(h.children[0].scale.x), h.children[0].position.x = -0.075; }); f.g.scale.setScalar(W.s * es(W.k) * (1 + self.flare * 0.7) + 1e-4); });
    }
  };
  /** 陣內的環境：小旋風繞行（貼著地面）、草往外倒、落葉打轉、風聲 */
  P.air = function (B, dt, o) {
    var q = B.q, fx = this.fx, G = this.o.groundAt, tm = B.t, n = B.tw.length; B.tw.forEach(function (m, i) { var a = i * 2 * PI / n + tm * (0.55 + 0.08 * i), r = q.r * (0.60 + 0.16 * Math.sin(tm * 0.7 + i * 2)), x = Math.cos(a) * r, z = Math.sin(a) * r, y = G ? G(q.x + x, q.z + z, q.y + 1.2) : null, ok = !G || (y != null && Math.abs(y - q.y) < 1.5), U = m.material.uniforms; m.position.set(x, G && ok ? y - q.y : m.position.y, z); U.uO.value += ((ok ? o * es((tm - 0.35) / 0.5) : 0) - U.uO.value) * Math.min(1, dt * 8); m.visible = U.uO.value > 0.01; });
    if (!fx) return; var k = fx.near(q); if (k < 0.02) return; fx.hum("gale", 0.085 * k * o, 420); if ((B.pt = (B.pt || 0.9) - dt) <= 0) { B.pt = 1.1; fx.pulse(q, q.r * 1.15, 0.45, 1.5); }
    if ((B.lt = (B.lt || 0) - dt) <= 0) { B.lt = this.o.low ? 0.3 : 0.12; var w0 = B.tw[Math.floor(Math.random() * n)].position; fx.leaves({ x: q.x + w0.x, y: q.y + w0.y + 0.1, z: q.z + w0.z }, 1, { r0: 0.15, r1: 0.4, speed: [0, 0.4], up: [1.2, 2.6], spin: 4, life: 0.8 }); }
  };
  P.dispose = function () { this.clear(); this.o.scene.remove(this.g); this.g.traverse(function (m) { if (m.material) m.material.dispose(); }); this.pool.forEach(function (B) { B.gr.geometry.dispose(); B.dots.geometry.dispose(); }); if (this.geo) for (var k in this.geo) this.geo[k].dispose(); if (this.tex) this.tex.dispose(); this.pool = []; this.wg = {}; this.geo = null; };
  NS.WindField = WindField;
})(window);
