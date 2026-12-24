/*!
 * BlinkFX — 基礎技能 2「瞬移」的元素特效：地「遁地行」、水「流影步」、火「焰閃」、風「乘風步」、光「光躍」；移動規則在 CharacterSkillSystem 的 type: "blink"
 *
 *   var fx = new MFChar.BlinkFX({ THREE, scene, vfx, low, shake });
 *   fx.has(元素)                         這個元素已經做好
 *   fx.start(元素, 起點, 終點, { out, go, in })   out＝起步、go＝移動、in＝現身（秒），位置是腳底
 *   fx.update(dt)；fx.dispose()
 *
 * 新增元素：在 BlinkFX.THEMES 加一個函式 (ctx) → { start(a, b, T), update(t) → 還在播？, group }
 * 物件只建立一次、重複使用；材質走 EarthCataclysm.glowMaterial／out（3D 學院的後製色彩換算共用）
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, E = NS.EarthCataclysm; if (!E) return;
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function smooth(a, b, x) { x = c01((x - a) / (b - a)); return x * x * (3 - 2 * x); }
  var THEMES = {};

  function BlinkFX(o) { this.o = o; this.units = {}; }
  var P = BlinkFX.prototype;
  P.has = function (el) { return !!THEMES[el]; };
  P.start = function (el, a, b, T) {
    if (!THEMES[el]) return;
    var u = this.units[el] || (this.units[el] = THEMES[el](this.o));
    if (!u.group.parent) { u.group.userData.mfFx = true; this.o.scene.add(u.group); }
    u.group.visible = true; u.t = 0; u.on = true; u.start(a, b, T); u.update(0);
  };
  P.update = function (dt) {
    for (var k in this.units) { var u = this.units[k]; if (!u.on) continue; u.t += dt; if (!u.update(u.t)) { u.on = false; u.group.visible = false; } }
  };
  P.dispose = function () {
    for (var k in this.units) { var g = this.units[k].group; if (g.parent) g.parent.remove(g); g.traverse(function (m) { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); }
    this.units = {};
  };

  /* ======================= 風「乘風步」：旋風捲起 → 兩道交纏的氣流 → 氣流散開 ======================= */
  // 氣流帶：position.x＝沿路徑 0～1、position.y＝±1；aR＝（相位, 纏繞半徑, 高度, 寬度）
  var R_VS = "attribute vec4 aR; uniform vec3 uP0, uP1; uniform vec2 uTurn; uniform float uT, uAmp, uHead; varying vec2 vU; varying float vW; varying float vPh;" +
    "vec3 path(float s){ vec3 d = uP1 - uP0; vec3 f = normalize(d + vec3(0.0001, 0.0, 0.0)), r = normalize(vec3(-f.z, 0.0, f.x)); float a = aR.x + s * uTurn.x - uT * uTurn.y; float e = aR.y * uAmp * (0.35 + 0.65 * sin(3.14159 * clamp(s, 0.0, 1.0))); return uP0 + d * s + vec3(0.0, aR.z, 0.0) + r * cos(a) * e + vec3(0.0, sin(a) * e, 0.0); }" +
    "void main(){ float s = position.x; vU = vec2(s, position.y); vW = aR.w; vPh = aR.x; vec3 c = path(s), t = path(s + 0.02) - path(s - 0.02); vec4 m = modelViewMatrix * vec4(c, 1.0); vec3 tv = normalize((modelViewMatrix * vec4(t, 0.0)).xyz); vec3 n = normalize(cross(tv, normalize(m.xyz))); float tp = smoothstep(0.0, 0.30, s) * (1.0 - smoothstep(0.72, 1.0, s)); float hd = smoothstep(0.0, 0.22, uHead - s + step(0.999, uHead)); m.xyz += n * position.y * aR.w * (0.12 + 0.88 * tp) * hd; gl_Position = projectionMatrix * m; }";
  var HEAD = "uniform float uT, uHead, uTail, uA; varying vec2 vU; varying float vW; varying float vPh;";
  var R_MAIN = "void main(){ float s = vU.x, y = vU.y; if (s > uHead) discard; float body = smoothstep(uTail - 0.02, uTail + 0.35, s) * uA; if (body < 0.01) discard; float e = 1.0 - y * y; float n = fbm(vec2(s * 3.2 - uT * 5.0 + vPh, y * 3.4 + vPh)), n2 = fbm(vec2(s * 7.0 - uT * 9.0, y * 9.0 + vPh * 2.0)); float th = step(vW, 0.06);" +
    " float b = mix(n * 0.55 + n2 * 0.62 - 0.52 + e * 0.13 - (1.0 - body) * 0.45, 0.30, th); if (b <= 0.0) discard; float a = smoothstep(0.0, 0.12, b) * smoothstep(0.0, 0.35, e) * mix(1.0, 0.75, th) * min(1.0, body * 1.5); float hd = exp(-(uHead - s) * 9.0) * step(uHead, 0.999); gl_FragColor = vec4(air(clamp(0.18 + b * 2.3 + hd * 0.6, 0.0, 1.0)) * a, a * 0.80); }";
  // 面向鏡頭的小旋風（起點、終點）
  var T_VS = "uniform vec2 uS; uniform float uK, uSeed; varying vec2 vU; varying float vSeed; varying float vA; void main(){ vU = vec2(uv.x * 2.0 - 1.0, uv.y); vSeed = uSeed; vA = uK; vec4 c = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); vec2 v = normalize(cameraPosition.xz - c.xz + 0.0001); vec3 wp = c.xyz + vec3(v.y, 0.0, -v.x) * position.x * uS.x + vec3(0.0, uv.y * uS.y, 0.0); gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0); }";
  // 地面：淡淡壓暗＋弧形氣流往外散
  var G_VS = "varying vec2 vP; void main(){ vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  var G_MAIN = "uniform float uT, uK, uA; varying vec2 vP; void main(){ float r = length(vP), th = atan(vP.y, vP.x); if (r > 1.0) discard; float dk = 0.26 * (1.0 - smoothstep(0.15, 0.95, r)) * uA; vec3 col = vec3(0.038, 0.093, 0.123) * dk; float al = dk;" +
    " for (int i = 0; i < 4; i++) { float fi = float(i); float k = max(0.0, fract((th + uT * (6.0 - fi * 0.8)) / 6.28318 + fi * 0.41) * 1.9 - 0.9); float R = (0.22 + 0.17 * fi) * (0.45 + 0.75 * uK) + 0.16 * k; float w_ = 0.040 * k * (1.0 - k * 0.75) * 2.2 + 0.0005; float l = (1.0 - smoothstep(w_ * 0.4, w_, abs(r - R))) * smoothstep(0.0, 0.25, k) * uA * (1.0 - smoothstep(0.85, 1.0, r)); col = mix(col, air(0.35 + 0.65 * k), l); al = max(al, l * 0.85); } gl_FragColor = vec4(col, al); }";
  THEMES.wind = function (o) {
    var THREE = o.THREE, low = !!o.low, SH = NS.GaleBurst.SH, G = new THREE.Group(), i, tm = { value: 0 }, p0 = { value: new THREE.Vector3() }, p1 = { value: new THREE.Vector3() };
    G.name = "BlinkWind";
    function add(m, ord) { m.frustumCulled = false; m.renderOrder = ord; G.add(m); return m; }
    // 氣流帶：2 道交纏＋3 條細線
    var n = 36, pos = [], idx = [];
    for (i = 0; i <= n; i++) pos.push(i / n, -1, 0, i / n, 1, 0);
    for (i = 0; i < n; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    var rg = new THREE.InstancedBufferGeometry(); rg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); rg.setIndex(idx);
    var RB = [0, 0.27, 0.62, 0.13, Math.PI, 0.27, 0.62, 0.13, 1.2, 0.42, 0.72, 0.013, 3.4, 0.38, 0.52, 0.010, 5.3, 0.22, 0.88, 0.009];
    rg.setAttribute("aR", new THREE.InstancedBufferAttribute(new Float32Array(RB), 4)); rg.instanceCount = 5;
    var ru = { uT: tm, uP0: p0, uP1: p1, uHead: { value: 0 }, uTail: { value: 0 }, uA: { value: 1 }, uAmp: { value: 1 }, uTurn: { value: new THREE.Vector2(7.6, 5) } };
    var rib = add(new THREE.Mesh(rg, E.glowMaterial(THREE, R_VS, E.NOISE + SH.air + HEAD + R_MAIN, ru)), 19);
    // 小旋風 ×2、地面氣流 ×2
    var quad = new THREE.PlaneGeometry(2, 2), flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    function twist(seed) { var u = { uT: tm, uS: { value: new THREE.Vector2(1, 1) }, uK: { value: 0 }, uSeed: { value: seed } }; return { m: add(new THREE.Mesh(quad, E.glowMaterial(THREE, T_VS, SH.twistF, u)), 20), u: u }; }
    function gust() { var u = { uT: tm, uK: { value: 0 }, uA: { value: 0 } }, m = add(new THREE.Mesh(flat, E.glowMaterial(THREE, G_VS, SH.air + G_MAIN, u)), 14); m.material.polygonOffset = true; m.material.polygonOffsetFactor = -4; m.material.polygonOffsetUnits = -4; return { m: m, u: u }; }
    var t0 = twist(0.21), t1 = twist(0.67), g0 = gust(), g1 = gust();
    var T = { out: 0.08, go: 0.1, in: 0.18 }, seen = false, last = 0;
    return {
      group: G,
      start: function (a, b, tt) {
        T = tt; seen = false; last = 0; tm.value = Math.floor(Math.random() * 4) * 7.854;   // 7.854＝地面四道弧線相對位置重複的週期：每次都平均分布，不會擠在同一側
        p0.value.set(a.x, a.y, a.z); p1.value.set(b.x, b.y, b.z);
        t0.m.position.copy(p0.value); t1.m.position.copy(p1.value); g0.m.position.set(a.x, a.y + 0.03, a.z); g1.m.position.set(b.x, b.y + 0.03, b.z);
      },
      update: function (t) {
        tm.value += t - last; last = t;
        var A = T.out, B = T.out + T.go, k, q;
        // 起點：旋風快速收緊、往上抽走
        k = c01(t / 0.42); t0.u.uK.value = smooth(0, 0.05, t) * (1 - smooth(0.16, 0.42, t)); t0.u.uS.value.set(0.62 - 0.24 * k, 1.25 + 0.55 * k); t0.m.visible = t0.u.uK.value > 0.01;
        k = c01(t / 0.55); g0.u.uK.value = 1 - Math.pow(1 - k, 2); g0.u.uA.value = smooth(0, 0.04, t) * (1 - smooth(0.2, 0.55, t)); g0.m.scale.setScalar(0.75); g0.m.visible = g0.u.uA.value > 0.01;
        // 路徑：氣流頭往前衝，尾巴慢慢追上、散開
        ru.uHead.value = t < A * 0.5 ? 0 : t < B ? (t - A * 0.5) / (B - A * 0.5) : 1.0; ru.uTail.value = -0.35 + 1.35 * smooth(B + 0.02, B + 0.62, t); ru.uA.value = 1 - smooth(B + 0.25, B + 0.65, t); ru.uAmp.value = 1 + 0.7 * smooth(B, B + 0.6, t);
        rib.visible = ru.uHead.value > 0 && ru.uA.value > 0.01;
        // 終點：旋風由窄變寬散開，地面氣流往外推
        q = t - B + 0.02; k = c01(q / 0.55); t1.u.uK.value = q < 0 ? 0 : smooth(0, 0.04, q) * (1 - smooth(0.12, 0.5, q)); t1.u.uS.value.set(0.5 + 0.75 * k, 1.5 - 0.45 * k); t1.m.visible = t1.u.uK.value > 0.01;
        k = c01(q / 0.7); g1.u.uK.value = 1 - Math.pow(1 - k, 2.4); g1.u.uA.value = q < 0 ? 0 : smooth(0, 0.03, q) * (1 - smooth(0.25, 0.7, q)); g1.m.scale.setScalar(1.25); g1.m.visible = g1.u.uA.value > 0.01;
        if (!seen && q >= 0) { seen = true; if (o.vfx) o.vfx.burst({ pos: new THREE.Vector3(p1.value.x, p1.value.y + 0.6, p1.value.z), count: low ? 6 : 12, speed: [0.8, 2.2], life: [0.25, 0.5], size: [0.07, 0.015], color: [0xf6fdff, 0x6fcfea], up: 0.6, drag: 3 }); }
        return t < 0.95;
      }
    };
  };
  /* ======================= 共用零件（地、水、火、光） ======================= */
  // 貼地長條：沿路徑，vU＝（0～1, −1～1）
  var S_VS = "uniform vec3 uP0, uP1; uniform float uW; varying vec2 vU; void main(){ float s = uv.x * 1.12 - 0.06; vU = vec2(s, uv.y * 2.0 - 1.0); vec3 d = uP1 - uP0, f = normalize(d + vec3(0.0001, 0.0, 0.0)), r = normalize(vec3(-f.z, 0.0, f.x)); gl_Position = projectionMatrix * modelViewMatrix * vec4(uP0 + d * s + r * vU.y * uW + vec3(0.0, 0.035, 0.0), 1.0); }";
  // 一批面向鏡頭的立片：aJ＝（沿路徑位置, 橫向偏移, 種子, 高度）、aO＝終點往外散的方向（路徑上的為 0）
  var J_VS = "attribute vec4 aJ; attribute vec2 aO; uniform vec3 uP0, uP1; uniform float uTI, uA0, uGo, uLife, uAsp; varying vec2 vU; varying float vSeed; varying float vA; void main(){ vU = vec2(uv.x * 2.0 - 1.0, uv.y); vSeed = aJ.z; float k = (uTI - uA0 - aJ.x * uGo - aJ.z * 0.03) / (uLife * (0.75 + 0.25 * aJ.z)); vA = k <= 0.0 || k >= 1.0 ? 0.0 : smoothstep(0.0, 0.14, k) * (1.0 - smoothstep(0.35, 0.95, k)) * step(k, 0.64); k = clamp(k, 0.0, 1.0);" +
    " vec3 d = uP1 - uP0, f = normalize(d + vec3(0.0001, 0.0, 0.0)), r = normalize(vec3(-f.z, 0.0, f.x)); vec4 c = modelMatrix * vec4(uP0 + d * aJ.x + r * aJ.y + vec3(aO.x, 0.0, aO.y) * (0.45 + 0.55 * (1.0 - pow(1.0 - k, 2.5))), 1.0); vec2 v = normalize(cameraPosition.xz - c.xz + 0.0001); float h = aJ.w * (0.45 + 0.55 * smoothstep(0.0, 0.25, k)); vec3 wp = c.xyz + vec3(v.y, 0.0, -v.x) * position.x * h * uAsp + vec3(0.0, uv.y * h, 0.0); gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0); }";
  var LINE = "uniform float uT, uHead, uTail, uA, uLen; varying vec2 vU; float body(float s){ return smoothstep(0.0, 0.05, uHead + 0.07 - 0.13 * vU.y * vU.y - s) * smoothstep(uTail - 0.02, uTail + 0.30, s) * uA * smoothstep(-0.06, 0.02, s) * (1.0 - smoothstep(0.98, 1.06, s)); }";
  var DEC = "uniform float uT, uK, uA; varying vec2 vP;";
  function kit(o, name) {
    var THREE = o.THREE, G = new THREE.Group(), V = THREE.Vector3, K = { G: G, tm: { value: 0 }, ti: { value: 0 }, p0: { value: new V() }, p1: { value: new V() }, len: { value: 3 }, quad: new THREE.PlaneGeometry(2, 2), last: 0 };
    G.name = "Blink" + name;
    K.add = function (m, ord) { m.frustumCulled = false; m.renderOrder = ord; G.add(m); return m; };
    K.ribbon = function (list, frag, tx, ty) {
      var n = 36, pos = [], idx = [], i, g = new THREE.InstancedBufferGeometry();
      for (i = 0; i <= n; i++) pos.push(i / n, -1, 0, i / n, 1, 0);
      for (i = 0; i < n; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.setAttribute("aR", new THREE.InstancedBufferAttribute(new Float32Array(list), 4)); g.instanceCount = list.length / 4;
      var u = { uT: K.tm, uP0: K.p0, uP1: K.p1, uHead: { value: 0 }, uTail: { value: 0 }, uA: { value: 1 }, uAmp: { value: 1 }, uTurn: { value: new THREE.Vector2(tx, ty) } };
      return { m: K.add(new THREE.Mesh(g, E.glowMaterial(THREE, R_VS, frag, u)), 19), u: u };
    };
    K.strip = function (wd, frag) {
      var u = { uT: K.tm, uP0: K.p0, uP1: K.p1, uW: { value: wd }, uHead: { value: 0 }, uTail: { value: 0 }, uA: { value: 1 }, uLen: K.len }, m = K.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 16, 1), E.glowMaterial(THREE, S_VS, frag, u)), 15);
      m.material.polygonOffset = true; m.material.polygonOffsetFactor = -5; m.material.polygonOffsetUnits = -5; return { m: m, u: u };
    };
    K.bill = function (frag, seed) { var u = { uT: K.tm, uS: { value: new THREE.Vector2(1, 1) }, uK: { value: 0 }, uSeed: { value: seed } }; return { m: K.add(new THREE.Mesh(K.quad, E.glowMaterial(THREE, T_VS, frag, u)), 20), u: u }; };
    K.decal = function (frag) { var u = { uT: K.tm, uK: { value: 0 }, uA: { value: 0 } }, m = K.add(new THREE.Mesh(K.flat || (K.flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)), E.glowMaterial(THREE, G_VS, frag, u)), 14); m.material.polygonOffset = true; m.material.polygonOffsetFactor = -4; m.material.polygonOffsetUnits = -4; return { m: m, u: u }; };
    /** list：[{ s, x, h, ox, oz }]；asp＝寬高比、life＝每片壽命 */
    K.jets = function (list, frag, asp, life) {
      var g = new THREE.InstancedBufferGeometry(), J = [], O = []; list.forEach(function (q, i) { J.push(q.s, q.x || 0, (i * 0.618 + 0.13) % 1, q.h); O.push(q.ox || 0, q.oz || 0); });
      g.index = K.quad.index; g.setAttribute("position", K.quad.attributes.position); g.setAttribute("uv", K.quad.attributes.uv); g.setAttribute("aJ", new THREE.InstancedBufferAttribute(new Float32Array(J), 4)); g.setAttribute("aO", new THREE.InstancedBufferAttribute(new Float32Array(O), 2)); g.instanceCount = list.length;
      var u = { uT: K.tm, uTI: K.ti, uP0: K.p0, uP1: K.p1, uA0: { value: 0.08 }, uGo: { value: 0.1 }, uLife: { value: life }, uAsp: { value: asp } }; return { m: K.add(new THREE.Mesh(g, E.glowMaterial(THREE, J_VS, frag, u)), 20), u: u };
    };
    K.start = function (a, b, T) { K.T = T; K.last = 0; K.tm.value = Math.random() * 12; K.p0.value.set(a.x, a.y, a.z); K.p1.value.set(b.x, b.y, b.z); K.len.value = K.p0.value.distanceTo(K.p1.value); K.hit = false; };
    /** 每幀：推進時鐘，回傳落地後經過的秒數（負＝還沒到） */
    K.tick = function (t) { K.tm.value += t - K.last; K.last = t; K.ti.value = t; return t - K.T.out - K.T.go + 0.02; };
    /** 路徑類（ribbon、strip）：頭往前衝，尾巴在落地後 d0～d1 秒內追上 */
    K.run = function (L, t, d0, d1) {
      var A = K.T.out * 0.5, B = K.T.out + K.T.go; L.u.uHead.value = t < A ? -0.2 : Math.min(1, (t - A) / (B - A)); L.u.uTail.value = -0.35 + 1.4 * smooth(B + d0, B + d1, t); L.u.uA.value = 1 - smooth(B + d0 + (d1 - d0) * 0.5, B + d1, t);
      L.m.visible = t >= A && L.u.uA.value > 0.01;
    };
    /** 立片：q＝經過秒數，life＝壽命，寬高由 (w0,h0) 變成 (w1,h1) */
    K.pop = function (L, at, q, life, w0, h0, w1, h1) { var k = c01(q / life); L.m.position.copy(at.value); L.u.uK.value = q < 0 ? 0 : smooth(0, 0.04, q) * (1 - smooth(life * 0.35, life, q)); if (q > life * 0.82) L.u.uK.value = 0; L.u.uS.value.set(w0 + (w1 - w0) * k, h0 + (h1 - h0) * k); L.m.visible = L.u.uK.value > 0.01; };
    K.mark = function (L, at, q, life, R) { var k = c01(q / life); L.m.position.set(at.value.x, at.value.y + 0.03, at.value.z); L.m.scale.setScalar(R); L.u.uK.value = 1 - Math.pow(1 - k, 2.4); L.u.uA.value = q < 0 ? 0 : smooth(0, 0.03, q) * (1 - smooth(life * 0.35, life, q)); L.m.visible = L.u.uA.value > 0.01; };
    K.burst = function (at, y, n, sp, c0, c1, up, gr, sz) { if (o.vfx) o.vfx.burst({ pos: new V(at.value.x, at.value.y + y, at.value.z), count: o.low ? Math.ceil(n / 2) : n, speed: sp, life: [0.25, 0.5], size: [sz || 0.08, 0.015], color: [c0, c1], up: up, gravity: gr || 0, drag: gr ? 0.8 : 3, jitter: 0.12 }); };
    return K;
  }

  /* ======================= 火「焰閃」：身體爆成火焰 → 火線竄出 → 火焰炸開一圈 ======================= */
  THEMES.fire = function (o) {
    var K = kit(o, "Fire"), S = NS.FireNova.SH, i, P1 = [], P2 = [], n = o.low ? 5 : 8, m = o.low ? 6 : 9;
    var rib = K.ribbon([0, 0.05, 0.55, 0.24, 1.5, 0.26, 0.62, 0.05, 4.6, 0.24, 0.55, 0.045], E.NOISE + S.ramp + HEAD + "void main(){ float s = vU.x, y = vU.y; if (s > uHead) discard; float b0 = smoothstep(uTail - 0.02, uTail + 0.45, s) * uA; float n = fbm(vec2(s * 4.0 - uT * 6.0 + vPh, y * 1.8 + vPh)), n2 = fbm(vec2(s * 9.0 - uT * 10.0, y * 4.5 + vPh)); float v = (1.0 - abs(y)) * 1.15 + (n - 0.5) * 1.5 + (n2 - 0.5) * 0.8 - 0.35 - (1.0 - b0) * 1.2; if (v <= 0.0) discard; float a = smoothstep(0.0, 0.18, v); float h = clamp(v * 0.95 + exp(-(uHead - s) * 8.0) * 0.4 * step(uHead, 0.999), 0.0, 1.0); gl_FragColor = vec4(fire(h) * a, a * mix(0.88, 0.6, h)); }", 6.5, 6);
    var line = K.strip(0.30, E.NOISE + S.ramp + LINE + "void main(){ float b = body(vU.x); if (b < 0.01) discard; vec2 p = vec2(vU.x * uLen, vU.y * 0.30); float n = fbm(p * 5.0), n1 = fbm(p * 14.0 + 3.0); float e = 1.0 - smoothstep(0.25, 0.85, abs(vU.y) + (n - 0.5) * 0.9); float ht = clamp(b * 1.1, 0.0, 1.0); float co = 1.0 - smoothstep(0.03, 0.10 + 0.10 * ht, abs(n1 - 0.5)); float mid = exp(-abs(vU.y + (n - 0.5) * 0.7) * 7.0); float h = clamp(co * 0.45 * ht + mid * 0.75 * ht, 0.0, 1.0); vec3 c = mix(vec3(0.05, 0.028, 0.025), fire(h), smoothstep(0.08, 0.35, h)); float a = e * min(1.0, b * 1.6); gl_FragColor = vec4(c * a, a * 0.9); }");
    for (i = 0; i < n; i++) P1.push({ s: (i + 0.6) / n, x: (i % 2 ? 1 : -1) * 0.07, h: 0.55 + (i * 0.37 % 1) * 0.35 });
    for (i = 0; i < m; i++) P2.push({ s: 1, h: 0.42 + (i * 0.41 % 1) * 0.28, ox: Math.cos(i / m * 6.283) * 0.85, oz: Math.sin(i / m * 6.283) * 0.85 });
    var fl = K.jets(P1, S.tongueF, 0.34, 0.5), rg = K.jets(P2, S.tongueF, 0.40, 0.42), b0 = K.bill(S.tongueF, 0.31), b1 = K.bill(S.tongueF, 0.77);
    var BURN = E.NOISE + S.ramp + DEC + "void main(){ float r = length(vP); if (r > 1.0) discard; float th = atan(vP.y, vP.x); float n = fbm(vP * 4.0 + 2.0), n2 = fbm(vec2(cos(th), sin(th)) * 4.0 + uT * 1.5); float R = 0.15 + 0.72 * uK; float d = r - R - (n2 - 0.5) * 0.16; float ring = exp(-abs(d) * (d > 0.0 ? 26.0 : 9.0)); float ch = (1.0 - smoothstep(R - 0.12, R, r + (n - 0.5) * 0.2)) * 0.62; float h = clamp(ring * (1.15 - uK * 0.45), 0.0, 1.0); vec3 c = mix(vec3(0.05, 0.028, 0.025), fire(h), smoothstep(0.1, 0.4, h)); float a = max(ch * (1.0 - smoothstep(0.7, 1.0, r)), smoothstep(0.08, 0.4, h) * (1.0 - smoothstep(0.88, 1.0, r))) * uA; gl_FragColor = vec4(c * a, a * 0.9); }", dk = K.decal(BURN), d0 = K.decal(BURN);
    return { group: K.G,
      start: function (a, b, T) { K.start(a, b, T); fl.u.uA0.value = T.out * 0.6; fl.u.uGo.value = T.go; rg.u.uA0.value = T.out; rg.u.uGo.value = T.go; },
      update: function (t) {
        var q = K.tick(t); K.run(rib, t, 0.0, 0.32); K.run(line, t, 0.2, 0.75);
        K.pop(b0, K.p0, t, 0.42, 0.62, 1.45, 0.40, 1.75); K.pop(b1, K.p1, q, 0.45, 0.55, 1.75, 0.85, 1.35); K.mark(d0, K.p0, t, 0.5, 0.7); K.mark(dk, K.p1, q, 0.62, 1.25);
        if (!K.hit && q >= 0) { K.hit = true; K.burst(K.p1, 0.5, 14, [1, 2.8], 0xffe9a0, 0xff5a1a, 1.6, 0, 0.08); }
        return t < 1.0;
      } };
  };

  /* ======================= 水「流影步」：化成水 → 貼地水流 → 水柱凝成人形 ======================= */
  THEMES.water = function (o) {
    var K = kit(o, "Water"), S = NS.TideSurge.SH, i, P2 = [], m = o.low ? 5 : 8;
    var st = K.strip(0.42, E.NOISE + S.vor + S.water + LINE + "void main(){ float b = body(vU.x); if (b < 0.01) discard; vec2 p = vec2(vU.x * uLen - uT * 2.6, vU.y * 0.42); float n = fbm(p * vec2(2.2, 4.0)), n2 = fbm(p * vec2(5.0, 11.0) + 4.0); float w_ = 0.62 + (n - 0.5) * 0.75 - (1.0 - b) * 0.55; float e = w_ - abs(vU.y); if (e <= 0.0) discard; float web = 1.0 - smoothstep(0.0, 0.10, caus(vec2(p.x * 2.6, p.y * 5.0) + n, uT * 2.4)); float foam = clamp(1.0 - smoothstep(0.04, 0.16 + 0.14 * n2, e) + smoothstep(0.58, 0.76, n2) * 0.7, 0.0, 1.0); vec3 c = water(0.30 + 0.5 * e + (n - 0.5) * 0.5, foam, 0.0) + vec3(0.25, 0.6, 0.68) * web * 0.45; float a = smoothstep(0.0, 0.05, e) * min(1.0, b * 2.0); gl_FragColor = vec4(c * a, a * 0.93); }");
    var rib = K.ribbon([0, 0.20, 0.42, 0.085, 3.14, 0.20, 0.42, 0.085, 1.6, 0.30, 0.55, 0.014, 4.4, 0.28, 0.36, 0.012], E.NOISE + S.water + HEAD + "void main(){ float s = vU.x, y = vU.y; if (s > uHead) discard; float b = smoothstep(uTail - 0.02, uTail + 0.35, s) * uA; float n = fbm(vec2(s * 6.0 - uT * 5.0 + vPh, y * 1.6)), n2 = fbm(vec2(s * 14.0 - uT * 8.0, y * 4.0 + vPh)); float th = step(vW, 0.05); float v = 1.0 - abs(y) - (n2 - 0.35) * 0.55 - (1.0 - b) * 1.1; if (v <= 0.0) discard; float a = smoothstep(0.0, 0.16, v); float foam = clamp(1.0 - smoothstep(0.0, 0.32, v) + smoothstep(0.56, 0.74, n2) * 0.6 + th, 0.0, 1.0); gl_FragColor = vec4(water(0.35 + v * 0.55 + (n - 0.5) * 0.5, foam, 0.25) * a, a * 0.92); }", 8.5, 6);
    for (i = 0; i < m; i++) P2.push({ s: 1, h: 0.34 + (i * 0.41 % 1) * 0.22, ox: Math.cos(i / m * 6.283 + 0.3) * 0.72, oz: Math.sin(i / m * 6.283 + 0.3) * 0.72 });
    var rg = K.jets(P2, S.jetF, 0.42, 0.42), b0 = K.bill(S.jetF, 0.42), b1 = K.bill(S.jetF, 0.18);
    var RIP = E.NOISE + S.water + DEC + "void main(){ float r = length(vP), th = atan(vP.y, vP.x); if (r > 1.0) discard; float n = fbm(vec2(cos(th), sin(th)) * 3.0 + uT * 0.8); float w_ = 0.006 * sin(th * 7.0 + uT * 6.0) + (n - 0.5) * 0.02; vec3 c = vec3(0.0); float a = 0.0; for (int i = 0; i < 3; i++) { float fi = float(i); float R = (0.92 - 0.27 * fi) * (0.18 + 0.82 * uK) + w_; float l = 1.0 - smoothstep(0.008, 0.026 - 0.004 * fi, abs(r - R)); float g = exp(-max(R - r, 0.0) * 14.0) * step(r, R) * 0.45; float q = max(l, g) * (1.0 - 0.22 * fi); if (q > a) { a = q; c = mix(vec3(0.10, 0.52, 0.76), vec3(0.94, 0.99, 1.0), l); } } float bs = (1.0 - smoothstep(0.1, 0.85, r / max(0.2, uK))) * 0.42; c = mix(vec3(0.03, 0.30, 0.50), c, clamp(a * 1.4, 0.0, 1.0)); a = max(a, bs) * uA * (1.0 - smoothstep(0.92, 1.0, r)); gl_FragColor = vec4(c * a, a * 0.9); }";
    var r0 = K.decal(RIP), r1 = K.decal(RIP);
    return { group: K.G,
      start: function (a, b, T) { K.start(a, b, T); rg.u.uA0.value = T.out; rg.u.uGo.value = T.go; },
      update: function (t) {
        var q = K.tick(t); K.run(st, t, 0.05, 0.6); K.run(rib, t, 0.02, 0.45);
        K.pop(b0, K.p0, t, 0.42, 0.42, 1.35, 0.72, 0.55); K.pop(b1, K.p1, q, 0.48, 0.42, 1.65, 0.80, 1.05); K.mark(r0, K.p0, t, 0.65, 0.85); K.mark(r1, K.p1, q, 0.8, 1.3);
        if (!K.hit && q >= 0) { K.hit = true; K.burst(K.p1, 0.8, 16, [1, 2.6], 0xf2fdff, 0x3aa8e8, 1.8, 7, 0.07); }
        return t < 1.05;
      } };
  };

  /* ======================= 光「光躍」：化成光 → 一瞬的光束 → 小光柱落下 ======================= */
  THEMES.light = function (o) {
    var K = kit(o, "Light"), S = NS.LightDescent.SH;
    var rib = K.ribbon([0, 0.0, 0.66, 0.36, 0.8, 0.18, 0.66, 0.018, 2.9, 0.20, 0.66, 0.015, 5.0, 0.17, 0.66, 0.015], HEAD + "void main(){ float s = vU.x, y = abs(vU.y); if (s > uHead) discard; float b = smoothstep(uTail - 0.02, uTail + 0.5, s) * uA; float th = step(vW, 0.05); float core = exp(-y * y * 38.0), glow = pow(1.0 - y, 2.0) * 0.80; float a = mix(clamp(core + glow, 0.0, 1.0), smoothstep(1.0, 0.3, y) * 0.9, th) * b; if (a < 0.01) discard; vec3 c = mix(vec3(1.0, 0.76, 0.34), vec3(1.0, 0.99, 0.94), mix(clamp(core * 1.2 + glow * 0.4, 0.0, 1.0), 0.75, th)); gl_FragColor = vec4(c * a * 1.05, a * 0.88); }", 4.5, 0);
    var STAR = E.NOISE + S.lib + DEC + "void main(){ float r = length(vP); if (r > 1.0) discard; float aa = fwidth(r) * 0.9; vec2 p = vP / (0.35 + 0.65 * uK); float pr = length(p); vec2 s = vec2(0.0); add(s, stroke(pr - 0.92, 0.012, aa * 1.5), 1.0); float e = ray(rot(p, uT * 0.35), 8.0, 0.88, 0.10); add(s, vec2(smoothstep(0.0, 0.03, e) * 0.9, 0.0), 1.0); float e2 = ray(rot(p, PI / 8.0 - uT * 0.35), 8.0, 0.60, 0.05); add(s, vec2(smoothstep(0.0, 0.02, e2) * 0.65, 0.0), 1.0); float g = exp(-pr * pr * 5.0) * 0.6; float dk = 0.34 * (1.0 - smoothstep(0.4, 1.0, r)); float l = clamp(s.x + g, 0.0, 1.0); vec3 c = mix(vec3(0.055, 0.055, 0.15) * dk, mix(vec3(1.0, 0.78, 0.36), vec3(1.0, 0.99, 0.93), l), l) + vec3(0.85, 0.58, 0.20) * s.y * 0.25 * step(pr, 1.1); float a = max(l, dk); a *= uA * (1.0 - smoothstep(0.93, 1.0, r)); gl_FragColor = vec4(c * uA * (1.0 - smoothstep(0.93, 1.0, r)), a * 0.9); }";
    var s0 = K.decal(STAR), s1 = K.decal(STAR), b0 = K.bill(S.beamF, 0.2), b1 = K.bill(S.beamF, 0.6), h0 = E.haloMesh(o.THREE, K.quad, [[1.0, 0.82, 0.45], [1.0, 1.0, 0.95]]); K.G.add(h0); var hu = h0.material.uniforms;
    return { group: K.G,
      start: function (a, b, T) { K.start(a, b, T); },
      update: function (t) {
        var q = K.tick(t), f = q < 0 ? t : q, k = c01(f / 0.26); K.run(rib, t, -0.02, 0.3);
        K.pop(b0, K.p0, t, 0.26, 0.42, 1.9, 0.08, 2.6); K.pop(b1, K.p1, q, 0.5, 0.52, 3.4, 0.16, 3.4); K.mark(s0, K.p0, t, 0.42, 0.75); K.mark(s1, K.p1, q, 0.62, 1.15);
        h0.position.copy(q < 0 ? K.p0.value : K.p1.value); h0.position.y += 0.7; hu.uA.value = (1 - k) * (q < 0 ? 0.7 : 0.95); hu.uS.value = 0.7 + 1.0 * k; hu.uHot.value = 1 - k; h0.visible = hu.uA.value > 0.01;   // 起點、終點的一閃
        if (!K.hit && q >= 0) { K.hit = true; K.burst(K.p1, 0.7, 12, [0.8, 2.2], 0xffffff, 0xf0c64a, 0.8, 0, 0.06); }
        return t < 0.9;
      } };
  };

  /* ======================= 地「遁地行」：沉入地面 → 土脊往前竄 → 破土而出 ======================= */
  THEMES.earth = function (o) {
    var K = kit(o, "Earth"), THREE = o.THREE, i, heat = { value: 1 }, D = new THREE.Object3D(), n = o.low ? 8 : 13, m = o.low ? 6 : 8, list = [];
    var crack = K.strip(0.34, E.NOISE + LINE + "void main(){ float b = body(vU.x); if (b < 0.01) discard; vec2 p = vec2(vU.x * uLen, vU.y * 0.34); float n = fbm(p * 5.0 + 2.0), n1 = fbm(vec2(p.x * 7.0, 3.0)); float e = 1.0 - smoothstep(0.35, 0.95, abs(vU.y) + (n - 0.5) * 0.9); float y = vU.y + (n1 - 0.5) * 1.1; float br = abs(abs(fract(p.x * 2.2) - 0.5) * 1.5 - abs(vU.y) * 0.9 - 0.08 + (n - 0.5) * 0.5); float mw = 0.11; float cr = max(1.0 - smoothstep(mw * 0.6, mw, abs(y)), (1.0 - smoothstep(0.03, 0.07, br)) * 0.8 * step(abs(vU.y), 0.75)); float ht = clamp(b * 1.15, 0.0, 1.0); vec3 lava = mix(vec3(0.10, 0.035, 0.015), vec3(0.78, 0.26, 0.03), smoothstep(0.0, 0.4, ht)); lava = mix(lava, vec3(1.0, 0.72, 0.24), smoothstep(0.4, 0.9, ht)); vec3 c = mix(vec3(0.13, 0.075, 0.035), lava, cr); float a = max(e * 0.8, cr) * min(1.0, b * 1.6); gl_FragColor = vec4(c * a + vec3(0.8, 0.32, 0.05) * exp(-abs(y) * 4.0) * ht * 0.30 * a, a * 0.95); }");
    var mat = E.rockMaterial(THREE, heat, false), im = [0, 1].map(function (v) { var x = new THREE.InstancedMesh(E.spireGeo(THREE, v + 5), mat, Math.ceil((n + m) / 2)); x.instanceMatrix.setUsage(THREE.DynamicDrawUsage); x.castShadow = !o.low; return K.add(x, 0); });
    for (i = 0; i < n; i++) list.push({ s: (i + 0.5) / n, x: (i % 2 ? 1 : -1) * (0.07 + (i * 0.37 % 1) * 0.08), h: 0.24 + (i * 0.618 % 1) * 0.20, w: 0.62 + (i * 0.41 % 1) * 0.3, ry: i * 2.4, tz: (i % 2 ? -1 : 1) * 0.35 });
    for (i = 0; i < m; i++) list.push({ ring: i / m * 6.283 + 0.2, h: 0.34 + (i * 0.618 % 1) * 0.22, w: 0.75, ry: i * 1.7 });
    function gnd(R) { var g = E.groundMesh(THREE); g.frustumCulled = false; K.G.add(g); g.scale.setScalar(R * E.EXT); var u = g.material.uniforms; u.uLen.value = 0.85; u.uDet.value = 0; return { m: g, u: u, R: R }; }
    var g0 = gnd(0.62), g1 = gnd(1.0);
    function ground(L, at, q, life) { L.m.visible = q >= 0 && q < life; if (!L.m.visible) return; var k = c01(q / life), f = 1 - smooth(0.45, 1, k); L.m.position.set(at.value.x, at.value.y + 0.035, at.value.z); L.u.uT.value = K.tm.value; L.u.uDark.value = 0.5 * f * c01(q / 0.05); L.u.uCrack.value = f; L.u.uFront.value = 1.3 * (1 - Math.pow(1 - c01(q / 0.16), 3)); L.u.uHeat.value = Math.pow(1 - k, 1.3); L.u.uShock.value = 0.1 + 1.25 * (1 - Math.pow(1 - c01(q / 0.35), 2)); L.u.uShockA.value = 1 - c01(q / 0.35); }
    var ang = 0, SEED = 1;
    return { group: K.G,
      start: function (a, b, T) { K.start(a, b, T); ang = Math.atan2(b.x - a.x, b.z - a.z); SEED = 1 + Math.random() * 30; g0.u.uSeed.value = SEED; g1.u.uSeed.value = SEED + 5; K.burst(K.p0, 0.1, 12, [0.8, 2.0], 0xc9a26a, 0x5a3a1a, 2.0, 9, 0.09); },
      update: function (t) {
        var q = K.tick(t), T = K.T, cnt = [0, 0], cs = Math.cos(ang), sn = Math.sin(ang), k, h, x, z, y; heat.value = 0.25 + 0.95 * (1 - c01(t / 0.7));
        K.run(crack, t, 0.12, 0.7); ground(g0, K.p0, t, 0.7); ground(g1, K.p1, q, 0.95);
        list.forEach(function (r, j) {
          var v = j % 2, age = r.ring != null ? q : t - T.out * 0.7 - r.s * T.go, life = r.ring != null ? 0.72 : 0.5; k = c01(age / life);
          h = age <= 0 ? 0 : k < 0.2 ? 1 - Math.pow(1 - k / 0.2, 3) * 1.0 : 1 - smooth(0.42, 1, k);                                     // 竄出來 → 沉回去
          if (r.ring != null) { x = K.p1.value.x + Math.sin(r.ring) * 0.62; z = K.p1.value.z + Math.cos(r.ring) * 0.62; y = K.p1.value.y; D.rotation.set(0.62 * Math.cos(r.ring), 0, -0.62 * Math.sin(r.ring)); }   // 一圈往外斜的岩片
          else { x = K.p0.value.x + (K.p1.value.x - K.p0.value.x) * r.s + cs * r.x; z = K.p0.value.z + (K.p1.value.z - K.p0.value.z) * r.s - sn * r.x; y = K.p0.value.y + (K.p1.value.y - K.p0.value.y) * r.s; D.rotation.set(0.35 * cs - r.tz * sn * 0.6, 0, -0.35 * sn - r.tz * cs * 0.6); }   // 往前傾、左右交錯
          D.position.set(x, y - (1 - h) * r.h * 1.15, z); D.scale.set(r.h * r.w * 1.5, r.h, r.h * r.w * 1.5); if (h <= 0.01) D.scale.setScalar(0.0001); D.updateMatrix(); im[v].setMatrixAt(cnt[v]++, D.matrix);
        });
        im.forEach(function (x2, v) { x2.count = cnt[v]; x2.instanceMatrix.needsUpdate = true; });
        if (!K.hit && q >= 0) { K.hit = true; K.burst(K.p1, 0.15, 18, [1.2, 3.0], 0xd8b27a, 0x5a3a1a, 2.8, 9, 0.11); if (o.shake) o.shake(0.045, 0.22); }
        return t < 1.2;
      } };
  };

  BlinkFX.THEMES = THEMES;
  NS.BlinkFX = BlinkFX;
})(window);
