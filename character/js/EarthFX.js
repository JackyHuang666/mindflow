/*!
 * EarthFX — 地元素特殊技能共用的特效零件（大地藍圖、巨岩搬運、大地脈衝、厚土庇護壁）
 *
 *   mark(pos, R, opt)     裂地：深色土面＋震開的六邊形石板＋透碧綠光的放射裂紋＋一圈震波；貼合地形
 *   chunks(pos, n, opt)   碎岩：真的岩塊往外噴、落地彈一下、縮小消失
 *   ribbon(n, opt)        流光絲帶：n 條面向鏡頭的柔邊光帶（起點、終點、下垂或拋物線、能量往終點流動）
 *   reticle(opt)          地面瞄準框：六邊形準星（深色襯底，淺色草地上也看得清楚）
 *
 * 材質都走 EarthCataclysm.glowMaterial：淺色草地上不會洗白，3D 學院的顏色和練習場一致。
 * 用法：var fx = new MFChar.EarthFX({ THREE, scene, low, groundAt, shake }); 每幀 fx.update(dt)
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {};
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function smooth(a, b, x) { x = c01((x - a) / (b - a)); return x * x * (3 - 2 * x); }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  var HEX = "vec4 hexGrid(vec2 p){ vec2 s = vec2(1.7320508, 1.0); vec4 c = floor(vec4(p, p - vec2(0.8660254, 0.5)) / s.xyxy) + 0.5; vec4 h = vec4(p - c.xy * s, p - (c.zw + 0.5) * s); return dot(h.xy, h.xy) < dot(h.zw, h.zw) ? vec4(h.xy, c.xy) : vec4(h.zw, c.zw + 7.3); }" +
    "float hexE(vec2 h){ h = abs(h); return 0.5 - max(h.x * 0.8660254 + h.y * 0.5, h.y); }";       // 到格子邊緣的距離：中心 0.5、邊緣 0
  var FLAT_VS = "varying vec2 vP; void main(){ vP = vec2(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";

  var MARK_FS = HEX + "uniform float uOpen, uA, uHot, uShock, uShockA, uSeed, uHole; varying vec2 vP; const float N = 9.0; void main(){ vec2 p = vP; float r = length(p), th = atan(p.y, p.x); if (r > 1.0 || max(abs(p.x), abs(p.y)) < uHole) discard; float n = fbm(p * 5.0 + uSeed), n2 = fbm(p * 14.0 + uSeed); vec3 jd = vec3(0.05, 0.62, 0.36), br = vec3(0.70, 1.0, 0.86);" +
    " float dirt = smoothstep(0.66 + 0.26 * n, 0.30 + 0.12 * n, r) * smoothstep(uOpen, uOpen - 0.2, r); vec3 c = mix(vec3(0.135, 0.10, 0.065), vec3(0.27, 0.205, 0.135), n2) * (0.75 + 0.5 * n); float a = dirt * 0.93;" +
    " vec4 h = hexGrid(p * 6.2 + (n - 0.5) * 0.5 + uSeed); float id = h21(h.zw), e = hexE(h.xy); float sl = step(r, 0.34 + 0.30 * id) * step(r, uOpen); float seam = (1.0 - smoothstep(0.02, 0.075, e)); vec3 st = mix(vec3(0.20, 0.155, 0.10), vec3(0.40, 0.32, 0.22), id) * (0.65 + 0.6 * n2) * (0.72 + 0.28 * smoothstep(0.05, 0.16, e)) * (1.0 + 0.4 * dot(normalize(h.xy + 0.001), vec2(-0.6, -0.8)) * (1.0 - smoothstep(0.08, 0.2, e))); c = mix(c, st, sl * dirt); c = mix(c, mix(vec3(0.02, 0.045, 0.03), mix(jd, br, uHot), 0.12 + 0.88 * uHot), seam * sl * dirt);" +
    " float k = th * N / 6.2831853 + (fbm(p * 4.0 + uSeed + 11.0) - 0.5) * 2.2 * r; float cid = mod(floor(k + 0.5), N); float hh = h21(vec2(cid + 1.0, uSeed)); float len = 0.60 + 0.38 * hh; float d = abs(fract(k + 0.5) - 0.5) * 6.2831853 / N * r; float w = 0.030 * (0.7 + 0.6 * hh) * (1.0 - smoothstep(0.12, len, r)); float aa = fwidth(r) * 0.8; float ck = (1.0 - smoothstep(w - aa, w + aa, d)) * step(0.001, w) * step(0.10, r) * step(r, uOpen);" +
    " vec3 cc = mix(vec3(0.025, 0.05, 0.035), mix(jd, br, clamp(uHot * 1.2 - r * 0.6, 0.0, 1.0)), 0.18 + 0.82 * uHot); c = mix(c, cc, ck); a = max(a, ck * 0.96); float gl = exp(-max(d - w, 0.0) * 26.0) * step(0.004, w) * uHot * step(r, uOpen) * step(0.08, r); c += jd * gl * 0.75 / max(a, 0.35);" +
    " a *= uA; c *= a; float sd = r - uShock; float sh = exp(-abs(sd) * (sd > 0.0 ? 70.0 : 13.0)) * uShockA * (1.0 - smoothstep(0.82, 1.0, r)); c += vec3(0.50, 1.0, 0.76) * sh * 0.85; a = max(a, sh * 0.55); if (a < 0.004) discard; gl_FragColor = vec4(c, a); }";

  var RIB_VS = "attribute vec3 aQ; uniform vec3 uA, uB; uniform vec3 uOff[6]; uniform float uSag, uPar, uWig, uW, uT; varying vec3 vQ;" +
    "vec3 R(float u, float s){ vec3 b = uB + uOff[int(s + 0.5)]; vec3 p = mix(uA, b, u); float e = sin(clamp(u, 0.0, 1.0) * 3.14159); p.y += uPar * 4.0 * u * (1.0 - u) - uSag * e * (1.0 + 0.45 * sin(uT * 2.6 + s * 1.9)); float ph = u * 8.0 - uT * 5.5 + s * 1.7; return p + vec3(sin(ph), sin(ph * 1.3 + 1.0), cos(ph * 0.9)) * uWig * e; }" +
    "void main(){ vQ = aQ; vec3 p = R(aQ.x, aQ.z); vec3 t = R(aQ.x + 0.02, aQ.z) - R(aQ.x - 0.02, aQ.z); vec3 s = cross(t, cameraPosition - p); s = length(s) > 0.00001 ? normalize(s) : vec3(1.0, 0.0, 0.0); float w = uW * (aQ.z < 0.5 ? 1.0 : 0.62) * (0.65 + 0.35 * sin(clamp(aQ.x, 0.0, 1.0) * 3.14159)); gl_Position = projectionMatrix * viewMatrix * vec4(p + s * aQ.y * w, 1.0); }";
  var RIB_FS = "uniform float uT, uAl, uDash, uLen; varying vec3 vQ; uniform vec3 uK; void main(){ float v = abs(vQ.y), u = vQ.x; float n = vn(vec2(u * uLen * 3.0 - uT * 6.0, vQ.z * 7.0 + vQ.y * 1.2)); float body = exp(-v * v * 7.0) - 0.001, core = exp(-v * v * (60.0 - 30.0 * n)); float pl = pow(0.5 + 0.5 * sin(u * uLen * 3.2 - uT * 13.0 + vQ.z * 2.4), 6.0);" +
    " float a = body * (0.34 + 0.32 * n + 0.45 * pl) + core * (0.55 + 0.45 * pl); if (uDash > 0.0) a *= smoothstep(0.30, 0.38, abs(fract(u * uLen * uDash - uT * 1.6) - 0.5) * 2.0); a *= smoothstep(1.0, 0.8, v) * uAl; vec3 c = mix(uK, vec3(0.82, 1.0, 0.92), clamp(core * 0.75 + pl * body * 0.5, 0.0, 1.0)); a = clamp(a, 0.0, 1.0); gl_FragColor = vec4(c * a, a * 0.9); }";

  var RET_FS = "uniform float uT, uA, uOn; uniform vec3 uK; varying vec2 vP; float hx(vec2 p){ p = abs(p); return max(p.x * 0.8660254 + p.y * 0.5, p.y) / 0.8660254; } float ln(float d, float w, float aa){ return 1.0 - smoothstep(w - aa, w + aa, abs(d)); }" +
    "void main(){ float r = length(vP), aa = fwidth(r) * 0.8 + 0.001; float c0 = cos(uT * 0.5), s0 = sin(uT * 0.5); vec2 q = mat2(c0, -s0, s0, c0) * vP; float h = hx(vP * 1.02), h2 = hx(q * 1.02); float L = ln(h - 0.93, 0.022 + 0.012 * uOn, aa); float ang = abs(fract(atan(q.y, q.x) / 1.0471976) - 0.5); L = max(L, ln(h2 - 0.74, 0.020, aa) * smoothstep(0.28, 0.33, ang) * uOn);" +
    " float in1 = 1.0 - smoothstep(0.93, 0.95, h); float dk = in1 * (0.20 + 0.22 * uOn) * smoothstep(0.1, 0.95, r) + (1.0 - in1) * exp(-(h - 0.95) * 26.0) * 0.30; float gl = exp(-abs(h - 0.93) * 20.0) * 0.30 * (0.7 + 0.3 * sin(uT * 5.0)); vec3 c = mix(vec3(0.03, 0.09, 0.06), mix(uK, vec3(0.86, 1.0, 0.94), 0.30 * uOn), L); float a = max(dk, L); c = c * a + uK * gl; a *= uA; gl_FragColor = vec4(c * uA, a); }";

  function EarthFX(o) {
    this.o = o; this.THREE = o.THREE; this.t = 0; this.tm = { value: 0 }; this.marks = []; this.live = 0;
    var g = this.group = new o.THREE.Group(); g.name = "EarthFX"; g.userData.mfFx = true; o.scene.add(g);
  }
  var P = EarthFX.prototype, HEXG = HEX;

  /** 裂地；opt：dur 停留秒數、hot 發光秒數、shock 震波強度（0＝沒有）、hole 中間挖空的半邊長（挖坑時不蓋住坑口） */
  P.mark = function (pos, R, opt) {
    opt = opt || {};
    var THREE = this.THREE, E = NS.EarthCataclysm, m = null, at = this.o.groundAt, i, a, h;
    if (at) for (i = 0; i < 8; i++) { a = i * 0.785; h = at(pos.x + Math.cos(a) * R * 0.6, pos.z + Math.sin(a) * R * 0.6, pos.y + 1); if (h != null && pos.y - h > 0.4) { R *= 0.45; break; } }   // 在土塊、平台邊緣：縮小，裂紋才不會懸在空中
    for (i = 0; i < this.marks.length; i++) if (!this.marks[i].on) { m = this.marks[i]; break; }
    if (!m && this.marks.length >= 5) { m = this.marks[0]; this.marks.forEach(function (q) { if (q.t / q.dur > m.t / m.dur) m = q; }); }
    if (!m) {
      var u = { uOpen: { value: 0 }, uA: { value: 0 }, uHot: { value: 0 }, uShock: { value: 0 }, uShockA: { value: 0 }, uSeed: { value: 1 }, uHole: { value: 0 } };
      var mt = E.glowMaterial(THREE, FLAT_VS, E.NOISE + MARK_FS, u); mt.polygonOffset = true; mt.polygonOffsetFactor = -3; mt.polygonOffsetUnits = -3;
      m = { u: u, mesh: new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), mt) }; m.mesh.renderOrder = 14; this.group.add(m.mesh); this.marks.push(m);
    }
    m.on = true; m.t = 0; m.dur = opt.dur || 2; m.hot = opt.hot || 0.8; m.sk = opt.shock == null ? 1 : opt.shock; m.hole = (opt.hole || 0) / R; m.u.uSeed.value = Math.floor(rnd(1, 40));
    m.mesh.visible = true; m.mesh.position.set(pos.x, pos.y + 0.022, pos.z); m.mesh.scale.setScalar(R); E.drape(THREE, m.mesh, pos, R, at, true);
    this.pose(m); return m;
  };
  P.pose = function (m) {
    var t = m.t, u = m.u; u.uOpen.value = 1.25 * (1 - Math.pow(1 - c01(t / 0.22), 3)); u.uHot.value = Math.pow(1 - c01(t / m.hot), 1.4); u.uHole.value = t > 0.1 ? m.hole : 0; u.uA.value = 1 - smooth(m.dur * 0.6, m.dur, t);
    u.uShock.value = 0.15 + 0.85 * (1 - Math.pow(1 - c01(t / 0.4), 2)); u.uShockA.value = m.sk * (1 - c01(t / 0.4));
  };

  /** 碎岩；opt：r0 起始半徑、r1、speed [小,大] 往外、up [小,大] 往上、size [小,大]、dir {x,z} 整體方向、floor 落地高度 */
  P.chunks = function (pos, n, opt) {
    opt = opt || {}; this.initChunks();
    var sp = opt.speed || [0.8, 2.2], up = opt.up || [1.6, 3.4], sz = opt.size || [0.05, 0.13], q;
    n = Math.round(n * (this.o.low ? 0.5 : 1));
    for (var i = 0; i < n; i++) {
      q = this.ck[this.ckI = (this.ckI + 1) % this.ck.length]; var a = rnd(0, 6.283), r = rnd(opt.r0 || 0, opt.r1 || opt.r0 || 0.1), s = rnd(sp[0], sp[1]);
      q.p.set(pos.x + Math.cos(a) * r, pos.y + 0.05 + (opt.h ? rnd(0, opt.h) : 0), pos.z + Math.sin(a) * r); q.v.set(Math.cos(a) * s + (opt.dir ? opt.dir.x : 0), rnd(up[0], up[1]), Math.sin(a) * s + (opt.dir ? opt.dir.z : 0));
      q.r.set(rnd(0, 6), rnd(0, 6), 0); q.w = rnd(4, 11) * (Math.random() < 0.5 ? -1 : 1); q.s = rnd(sz[0], sz[1]); q.t = 0; q.L = rnd(0.7, 1.25); q.f = opt.floor != null ? opt.floor : pos.y; q.on = true;
    }
    this.live = 1;
  };
  P.initChunks = function () {
    if (this.ck) return;
    var THREE = this.THREE, N = this.o.low ? 28 : 60, m; this.ck = []; this.ckI = -1; this.D = new THREE.Object3D();
    m = this.cm = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), this.stoneMat(0.05), N); m.castShadow = !this.o.low; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(m);
    for (var i = 0; i < N; i++) this.ck.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), on: false, s: 0 });
  };
  /** 岩石材質（裂紋透碧綠光）；heat 不給＝共用的微亮 */
  P.rockMat = function (heat, ball) { return NS.EarthCataclysm.rockMaterial(this.THREE, heat || { value: 0.55 }, ball !== false, true); };

  /** 小碎岩：素面的岩塊（太小，不需要裂紋），e＝透出的碧綠光 */
  P.stoneMat = function (e) { var T = this.THREE; return new T.MeshStandardMaterial({ color: new T.Color(0x86684a).convertSRGBToLinear(), roughness: 0.9, flatShading: true, emissive: new T.Color(0x18b070).convertSRGBToLinear(), emissiveIntensity: e }); };

  /** 流光絲帶：回傳 mesh，mesh.u 是 uniforms；opt：w 寬、sag 下垂、wig 擺動、dash 虛線密度、top 永遠畫在最上層 */
  P.ribbon = function (n, opt) {
    opt = opt || {};
    var THREE = this.THREE, SEG = 28, q = [], ix = [], s, i, off = []; for (i = 0; i < 6; i++) off.push(new THREE.Vector3());
    for (s = 0; s < n; s++) for (i = 0; i <= SEG; i++) { var b = q.length / 3; q.push(i / SEG, -1, s, i / SEG, 1, s); if (i < SEG) ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    var g = new THREE.BufferGeometry(); g.setAttribute("aQ", new THREE.Float32BufferAttribute(q, 3)); g.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(q.length), 3)); g.setIndex(ix);
    var u = { uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uOff: { value: off }, uSag: { value: opt.sag || 0 }, uPar: { value: 0 }, uWig: { value: opt.wig || 0 }, uW: { value: opt.w || 0.05 }, uT: this.tm, uAl: { value: 1 }, uDash: { value: opt.dash || 0 }, uLen: { value: 3 }, uK: { value: new THREE.Vector3(0.05, 0.74, 0.43) } };
    var m = new THREE.Mesh(g, NS.EarthCataclysm.glowMaterial(THREE, RIB_VS, NS.EarthCataclysm.NOISE + RIB_FS, u)); if (opt.top) m.material.depthTest = false;
    m.frustumCulled = false; m.visible = false; m.renderOrder = opt.top ? 19 : 18; m.u = u; this.group.add(m); return m;
  };
  /** 六邊形準星；on＝選中（亮）、0＝可以選（淡） */
  P.reticle = function (opt) {
    opt = opt || {};
    var THREE = this.THREE, u = { uT: this.tm, uA: { value: opt.a || 1 }, uOn: { value: opt.on ? 1 : 0 }, uK: { value: new THREE.Vector3(0.10, 0.82, 0.50) } };
    var mt = NS.EarthCataclysm.glowMaterial(THREE, FLAT_VS, RET_FS, u); mt.polygonOffset = true; mt.polygonOffsetFactor = -4; mt.polygonOffsetUnits = -4; if (opt.top) mt.depthTest = false;
    var m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2).rotateX(-Math.PI / 2), mt); m.visible = false; m.renderOrder = opt.top ? 19 : 15; m.u = u; this.group.add(m); return m;
  };

  P.update = function (dt) {
    this.t += dt; this.tm.value = this.t % 600;
    var i, q, D = this.D, any = false;
    for (i = 0; i < this.marks.length; i++) { q = this.marks[i]; if (!q.on) continue; q.t += dt; this.pose(q); if (q.t >= q.dur) { q.on = false; q.mesh.visible = false; } }
    if (!this.ck || !this.live) return;
    for (i = 0; i < this.ck.length; i++) {
      q = this.ck[i]; var s = 0;
      if (q.on) {
        q.t += dt; q.v.y -= 11 * dt; q.p.addScaledVector(q.v, dt); q.r.x += q.w * dt; q.r.y += q.w * 0.6 * dt;
        if (q.p.y < q.f + q.s * 0.6 && q.v.y < 0) { q.p.y = q.f + q.s * 0.6; q.v.y *= -0.32; if (q.v.y < 0.5) q.v.y = 0; q.v.x *= 0.5; q.v.z *= 0.5; q.w *= 0.4; }
        s = q.s * (1 - smooth(q.L * 0.7, q.L, q.t)); if (q.t >= q.L) { q.on = false; s = 0; } else any = true;
      }
      D.position.copy(q.p); D.rotation.copy(q.r); D.scale.set(s * 1.15 || 1e-4, s * 0.85 || 1e-4, s || 1e-4); D.updateMatrix(); this.cm.setMatrixAt(i, D.matrix);
    }
    this.cm.instanceMatrix.needsUpdate = true; this.cm.visible = any; this.live = any ? 1 : 0;
  };
  P.shake = function (a, d) { if (this.o.shake) this.o.shake(a, d); };
  P.dispose = function () { this.o.scene.remove(this.group); };

  EarthFX.HEX = HEXG; EarthFX.FLAT_VS = FLAT_VS; EarthFX.smooth = smooth; EarthFX.c01 = c01;
  NS.EarthFX = EarthFX;
})(window);
