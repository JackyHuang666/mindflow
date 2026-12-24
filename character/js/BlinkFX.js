/*!
 * BlinkFX — 基礎技能 2「瞬移」的元素特效（目前完成：風「乘風步」）；移動規則在 CharacterSkillSystem 的 type: "blink"
 *
 *   var fx = new MFChar.BlinkFX({ THREE, scene, vfx, low });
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
  var GOLD = 2.39996, THEMES = {};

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
  var R_VS = "attribute vec4 aR; uniform vec3 uP0, uP1; uniform float uT, uAmp, uHead; varying vec2 vU; varying float vW; varying float vPh;" +
    "vec3 path(float s){ vec3 d = uP1 - uP0; vec3 f = normalize(d + vec3(0.0001, 0.0, 0.0)), r = normalize(vec3(-f.z, 0.0, f.x)); float a = aR.x + s * 7.6 - uT * 5.0; float e = aR.y * uAmp * (0.35 + 0.65 * sin(3.14159 * clamp(s, 0.0, 1.0))); return uP0 + d * s + vec3(0.0, aR.z, 0.0) + r * cos(a) * e + vec3(0.0, sin(a) * e, 0.0); }" +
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
  // 落葉：起點被捲起、沿途帶走、終點飄落
  var L_VS = "attribute vec4 aL; attribute vec3 aM; uniform vec3 uP0, uP1; uniform float uTI, uT, uGo; varying vec2 vU; varying float vS; varying float vL; void main(){ vU = uv * 2.0 - 1.0; vS = aL.w; float k = clamp(uTI / 1.05, 0.0, 1.0); float s = aL.y * smoothstep(0.0, uGo, uTI) + 0.10 * k; vec3 d = uP1 - uP0; float a = aL.x + uT * (5.0 - 3.6 * k); float r = 0.18 + (0.30 + 0.45 * aL.z) * sqrt(k); float h = 0.15 + (0.55 + 0.75 * aL.z) * sin(3.14159 * pow(k, 0.62)); vec3 c = uP0 + d * s + vec3(cos(a) * r, max(h, 0.04), sin(a) * r);" +
    " float u = uT * aM.x + aL.x * 7.0, v = uT * aM.y + aL.w * 9.0; vec3 ax = vec3(cos(u), sin(u) * 0.6, sin(u) * 0.8), ay = vec3(-sin(u) * cos(v), cos(u) * 0.8, sin(v)); vL = 0.65 + 0.35 * abs(normalize(cross(ax, ay)).y); float sz = (0.030 + 0.022 * aL.w) * smoothstep(0.0, 0.06, uTI) * (1.0 - smoothstep(0.82, 1.0, k)); gl_Position = projectionMatrix * modelViewMatrix * vec4(c + ax * position.x * sz * 1.7 + ay * position.y * sz * 0.8, 1.0); }";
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
    var ru = { uT: tm, uP0: p0, uP1: p1, uHead: { value: 0 }, uTail: { value: 0 }, uA: { value: 1 }, uAmp: { value: 1 } };
    var rib = add(new THREE.Mesh(rg, E.glowMaterial(THREE, R_VS, E.NOISE + SH.air + HEAD + R_MAIN, ru)), 19);
    // 小旋風 ×2、地面氣流 ×2
    var quad = new THREE.PlaneGeometry(2, 2), flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    function twist(seed) { var u = { uT: tm, uS: { value: new THREE.Vector2(1, 1) }, uK: { value: 0 }, uSeed: { value: seed } }; return { m: add(new THREE.Mesh(quad, E.glowMaterial(THREE, T_VS, SH.twistF, u)), 20), u: u }; }
    function gust() { var u = { uT: tm, uK: { value: 0 }, uA: { value: 0 } }, m = add(new THREE.Mesh(flat, E.glowMaterial(THREE, G_VS, SH.air + G_MAIN, u)), 14); m.material.polygonOffset = true; m.material.polygonOffsetFactor = -4; m.material.polygonOffsetUnits = -4; return { m: m, u: u }; }
    var t0 = twist(0.21), t1 = twist(0.67), g0 = gust(), g1 = gust();
    // 落葉
    var nL = low ? 9 : 16, aL = new Float32Array(nL * 4), aM = new Float32Array(nL * 3), lg = new THREE.InstancedBufferGeometry();
    for (i = 0; i < nL; i++) { aL.set([i * GOLD, i % 3 ? Math.random() : 0, Math.random(), Math.random()], i * 4); aM.set([3 + Math.random() * 5, 2 + Math.random() * 4, 0], i * 3); }
    lg.index = quad.index; lg.setAttribute("position", quad.attributes.position); lg.setAttribute("uv", quad.attributes.uv); lg.instanceCount = nL;
    lg.setAttribute("aL", new THREE.InstancedBufferAttribute(aL, 4)); lg.setAttribute("aM", new THREE.InstancedBufferAttribute(aM, 3));
    var lu = { uT: tm, uTI: { value: 0 }, uP0: p0, uP1: p1, uGo: { value: 0.2 } };
    add(new THREE.Mesh(lg, E.out(new THREE.ShaderMaterial({ vertexShader: L_VS, fragmentShader: SH.leafF, uniforms: lu, side: THREE.DoubleSide }))), 2);
    var T = { out: 0.08, go: 0.1, in: 0.18 }, seen = false, last = 0;
    return {
      group: G,
      start: function (a, b, tt) {
        T = tt; seen = false; last = 0; tm.value = Math.random() * 20;
        p0.value.set(a.x, a.y, a.z); p1.value.set(b.x, b.y, b.z);
        t0.m.position.copy(p0.value); t1.m.position.copy(p1.value); g0.m.position.set(a.x, a.y + 0.03, a.z); g1.m.position.set(b.x, b.y + 0.03, b.z);
        lu.uGo.value = T.out + T.go + 0.12;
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
        lu.uTI.value = t;
        if (!seen && q >= 0) { seen = true; if (o.vfx) o.vfx.burst({ pos: new THREE.Vector3(p1.value.x, p1.value.y + 0.6, p1.value.z), count: low ? 6 : 12, speed: [0.8, 2.2], life: [0.25, 0.5], size: [0.07, 0.015], color: [0xf6fdff, 0x6fcfea], up: 0.6, drag: 3 }); }
        return t < 1.1;
      }
    };
  };
  BlinkFX.THEMES = THEMES;
  NS.BlinkFX = BlinkFX;
})(window);
