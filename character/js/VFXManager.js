/*!
 * VFXManager — 輕量技能特效（所有 MindFlow 3D 遊戲共用）
 *
 *   var vfx = new MFChar.VFXManager({ THREE, scene, low: 手機低效能模式 });
 *   每幀（遊戲原本的主迴圈裡）：vfx.update(dt, camera, renderer)
 *
 * 設計（手機友善）：
 *   - 粒子：整個場景只有 1 個 THREE.Points（1 次繪製），固定大小的環狀緩衝區，粒子用完自動覆蓋最舊的，
 *     不會因為連續施放而累積記憶體。形狀在 ShaderMaterial 裡算（圓形柔邊），不用貼圖。
 *   - 光球／衝擊波：預先建立的物件池（共用幾何），用完回收；沒有即時光源。
 *   - 不寫深度、不受色調映射影響。blend："normal"（預設，白天明亮場景顏色才不會被洗白）｜"additive"（夜晚、暗色場景發光感較強）。
 *   - low 模式：粒子上限與發射量減半。
 *
 * API：
 *   vfx.burst({ pos, count, speed:[a,b], life:[a,b], size:[開始,結束], color:[開始,結束], up, drag, gravity, dir, spread })
 *   vfx.converge({ to, count, radius, life, size, color })      // 粒子從四周聚向一點（蓄力）
 *   var orb = vfx.orb({ color, glow })                            // 能量光球：orb.set(pos, 半徑, 透明度)；orb.release()
 *   vfx.shockwave({ pos, color, r0, r1, dur, opacity, flat })     // 衝擊波圓環
 *   vfx.flash({ pos, color, r0, r1, dur })                        // 爆炸閃光（光球放大淡出）
 *   vfx.stats() / vfx.clear() / vfx.dispose()
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {};

  var VS = [
    "attribute vec3 aColor; attribute float aSize; attribute float aAlpha;",
    "uniform float uScale; varying vec3 vColor; varying float vAlpha;",
    "void main(){ vColor = aColor; vAlpha = aAlpha;",
    "  vec4 mv = modelViewMatrix * vec4(position, 1.0);",
    "  gl_PointSize = aAlpha > 0.003 ? aSize * uScale / max(0.2, -mv.z) : 0.0;",
    "  gl_Position = projectionMatrix * mv; }"
  ].join("\n");
  var FS = [
    "varying vec3 vColor; varying float vAlpha;",
    "void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d) * 2.0;",
    "  float a = 1.0 - smoothstep(0.0, 1.0, r); a *= a;",
    "  if (a * vAlpha < 0.01) discard;",
    "  gl_FragColor = vec4(min(vec3(1.0), vColor * (1.0 + (1.0 - r) * 0.35)), a * vAlpha); }"
  ].join("\n");

  // 光球：中心亮、邊緣柔和透明（依法線與視線夾角），看起來是發光的球，不是平面圓片
  var OVS = "varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }";
  var OFS = "uniform vec3 uCore; uniform vec3 uEdge; uniform float uAlpha; uniform float uPow; uniform float uTime; varying vec3 vN; varying vec3 vV;" +
    "void main(){ float f = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);" +
    " float flick = 0.94 + 0.06 * sin(uTime * 31.0);" +
    " vec3 c = mix(uEdge, uCore, pow(f, 1.25)) * flick; float a = clamp(pow(f, uPow) * 1.25, 0.0, 1.0) * uAlpha;" +
    " if (a < 0.01) discard; gl_FragColor = vec4(min(vec3(1.0), c), a); }";
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pair(v, d) { return v == null ? [d, d] : typeof v === "number" ? [v, v] : v; }

  function VFXManager(o) {
    var THREE = this.THREE = o.THREE;
    this.scene = o.scene;
    this.low = !!o.low;
    this.blend = o.blend === "additive" ? THREE.AdditiveBlending : THREE.NormalBlending;
    var N = this.N = o.max || (this.low ? 180 : 420);
    // ---- 粒子（環狀緩衝區）----
    this.p = { pos: new Float32Array(N * 3), vel: new Float32Array(N * 3), col: new Float32Array(N * 3), c0: new Float32Array(N * 3), c1: new Float32Array(N * 3),
      size: new Float32Array(N), s0: new Float32Array(N), s1: new Float32Array(N), alpha: new Float32Array(N), a0: new Float32Array(N),
      life: new Float32Array(N), max: new Float32Array(N), drag: new Float32Array(N), grav: new Float32Array(N) };
    this.cursor = 0; this.alive = 0;
    var g = this.geo = new THREE.BufferGeometry();
    var ap = new THREE.BufferAttribute(this.p.pos, 3), ac = new THREE.BufferAttribute(this.p.col, 3), as = new THREE.BufferAttribute(this.p.size, 1), aa = new THREE.BufferAttribute(this.p.alpha, 1);
    [ap, ac, as, aa].forEach(function (a) { a.setUsage(THREE.DynamicDrawUsage); });
    g.setAttribute("position", ap); g.setAttribute("aColor", ac); g.setAttribute("aSize", as); g.setAttribute("aAlpha", aa);
    this.attr = [ap, ac, as, aa];
    this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { uScale: { value: 400 } },
      transparent: true, depthWrite: false, blending: this.blend });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false; this.points.renderOrder = 20; this.points.name = "VFX_particles";
    this.scene.add(this.points);
    // ---- 物件池：光球、圓環 ----
    this.sphGeo = new THREE.SphereGeometry(1, this.low ? 12 : 18, this.low ? 8 : 12);
    this.ringGeo = new THREE.RingGeometry(0.82, 1, this.low ? 32 : 56);
    this.orbs = []; this.rings = []; this.fx = [];
    this.capOrb = this.low ? 8 : 12; this.capRing = this.low ? 6 : 10;   // 物件池上限：超過就不再新增（閃光、圓環略過），連續施放也不會累積
    this.tmpC = new THREE.Color();
  }

  /* ---------- 粒子 ---------- */
  VFXManager.prototype._spawn = function (x, y, z, vx, vy, vz, life, s0, s1, c0, c1, drag, grav, a0) {
    var p = this.p, i = this.cursor, k = i * 3;
    this.cursor = (i + 1) % this.N;
    p.pos[k] = x; p.pos[k + 1] = y; p.pos[k + 2] = z;
    p.vel[k] = vx; p.vel[k + 1] = vy; p.vel[k + 2] = vz;
    p.c0[k] = c0.r; p.c0[k + 1] = c0.g; p.c0[k + 2] = c0.b;
    p.c1[k] = c1.r; p.c1[k + 1] = c1.g; p.c1[k + 2] = c1.b;
    p.s0[i] = s0; p.s1[i] = s1; p.life[i] = life; p.max[i] = life; p.drag[i] = drag || 0; p.grav[i] = grav || 0; p.a0[i] = a0 == null ? 1 : a0;
  };
  VFXManager.prototype._cols = function (c) {
    var C = this.THREE.Color;
    c = c || [0xffffff, 0xffffff];
    if (!Array.isArray(c)) c = [c, c];
    return [new C(c[0]), new C(c[1])];
  };
  VFXManager.prototype.scaleN = function (n) { return Math.max(1, Math.round(n * (this.low ? 0.5 : 1))); };

  /** 爆散：從一點往外（球形，或 dir＋spread 的錐形） */
  VFXManager.prototype.burst = function (o) {
    var n = this.scaleN(o.count || 20), sp = pair(o.speed, 2), lf = pair(o.life, 0.6), sz = pair(o.size, 0.15), cc = this._cols(o.color);
    var up = o.up || 0, d = o.dir, spread = o.spread == null ? 1 : o.spread;
    for (var i = 0; i < n; i++) {
      var u = rnd(-1, 1), t = rnd(0, Math.PI * 2), r = Math.sqrt(1 - u * u);
      var vx = r * Math.cos(t), vy = u, vz = r * Math.sin(t);
      if (d) { vx = d.x + vx * spread; vy = d.y + vy * spread; vz = d.z + vz * spread; var L = Math.hypot(vx, vy, vz) || 1; vx /= L; vy /= L; vz /= L; }
      var s = rnd(sp[0], sp[1]), jit = o.jitter || 0;
      this._spawn(o.pos.x + rnd(-jit, jit), o.pos.y + rnd(-jit, jit), o.pos.z + rnd(-jit, jit), vx * s, vy * s + up, vz * s,
        rnd(lf[0], lf[1]), sz[0] * rnd(0.7, 1.3), sz[1], cc[0], cc[1], o.drag, o.gravity, o.alpha);
    }
  };
  /** 聚集：粒子從半徑 radius 的球面飛向 to（蓄力） */
  VFXManager.prototype.converge = function (o) {
    var n = this.scaleN(o.count || 4), lf = pair(o.life, 0.45), sz = pair(o.size, [0.08, 0.02]), cc = this._cols(o.color), R = o.radius || 0.6;
    for (var i = 0; i < n; i++) {
      var u = rnd(-1, 1), t = rnd(0, Math.PI * 2), r = Math.sqrt(1 - u * u), L = R * rnd(0.7, 1.1), life = rnd(lf[0], lf[1]);
      var ox = r * Math.cos(t) * L, oy = u * L, oz = r * Math.sin(t) * L;
      this._spawn(o.to.x + ox, o.to.y + oy, o.to.z + oz, -ox / life, -oy / life, -oz / life, life, sz[0], sz[1], cc[0], cc[1], 0, 0, o.alpha);
    }
  };

  /* ---------- 物件池 ---------- */
  VFXManager.prototype._orbObj = function (force) {
    var THREE = this.THREE, o = this.orbs.filter(function (x) { return !x.used; })[0];
    if (!o) {
      if (this.orbs.length >= this.capOrb && !force) return null;
      var bl = this.blend, mk = function (pw) { return new THREE.ShaderMaterial({ vertexShader: OVS, fragmentShader: OFS, transparent: true, depthWrite: false, blending: bl,
        uniforms: { uCore: { value: new THREE.Color() }, uEdge: { value: new THREE.Color() }, uAlpha: { value: 1 }, uPow: { value: pw }, uTime: { value: 0 } } }); };
      var core = new THREE.Mesh(this.sphGeo, mk(0.35)), glow = new THREE.Mesh(this.sphGeo, mk(1.5));
      var grp = new THREE.Group(); grp.add(glow, core); grp.renderOrder = 19; core.renderOrder = 19; glow.renderOrder = 18;
      o = { grp: grp, core: core, glow: glow, used: false };
      this.orbs.push(o);
    }
    o.used = true; o.grp.visible = true; this.scene.add(o.grp);
    return o;
  };
  /** 能量光球（蓄力、火球本體）。回傳控制器：set(pos, 半徑, 透明度 0–1)、release() */
  VFXManager.prototype.orb = function (opt) {
    var self = this, o = this._orbObj(!opt.optional), cc = this._cols([opt.color, opt.glow || opt.color]);
    if (!o) return null;
    var cu = o.core.material.uniforms, gu = o.glow.material.uniforms;
    cu.uCore.value.set(opt.hot || 0xfff2c0); cu.uEdge.value.copy(cc[0]); // 核心：熱點 → 元素主色
    gu.uCore.value.copy(cc[0]); gu.uEdge.value.copy(cc[1]);             // 光暈：主色 → 外圈色
    var h = {
      obj: o.grp,
      set: function (pos, r, a) {
        o.grp.position.copy(pos);
        o.core.scale.setScalar(Math.max(0.001, r));
        o.glow.scale.setScalar(Math.max(0.001, r * (opt.glowScale || 1.7)));
        a = a == null ? 1 : a;
        cu.uAlpha.value = a; gu.uAlpha.value = (opt.glowAlpha || 0.7) * a;
        cu.uTime.value = gu.uTime.value = w.performance.now() / 1000;
      },
      release: function () { if (!o.used) return; o.used = false; o.grp.visible = false; self.scene.remove(o.grp); }
    };
    h.set(opt.pos || o.grp.position, opt.r || 0.1, 1);
    return h;
  };
  VFXManager.prototype._ringObj = function () {
    var THREE = this.THREE, o = this.rings.filter(function (x) { return !x.used; })[0];
    if (!o) {
      if (this.rings.length >= this.capRing) return null;
      var m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: this.blend }));
      m.renderOrder = 17; o = { mesh: m, used: false }; this.rings.push(o);
    }
    o.used = true; o.mesh.visible = true; this.scene.add(o.mesh);
    return o;
  };
  /** 衝擊波：圓環由 r0 放大到 r1 並淡出（flat＝平貼地面） */
  VFXManager.prototype.shockwave = function (opt) {
    var self = this, o = this._ringObj(); if (!o) return;
    var m = o.mesh, dur = opt.dur || 0.5, r0 = opt.r0 || 0.2, r1 = opt.r1 || 2, op = opt.opacity == null ? 0.9 : opt.opacity;
    m.material.color.set(opt.color || 0xffffff).convertSRGBToLinear();
    m.position.copy(opt.pos);
    if (opt.flat !== false) m.rotation.set(-Math.PI / 2, 0, 0);
    this.fx.push({ t: 0, dur: dur, step: function (k) {
      var e = 1 - Math.pow(1 - k, 3);
      m.scale.setScalar(r0 + (r1 - r0) * e); m.material.opacity = op * (1 - k);
      if (opt.faceCam && self.cam) m.quaternion.copy(self.cam.quaternion);
    }, end: function () { o.used = false; m.visible = false; self.scene.remove(m); } });
  };
  /** 閃光：光球快速放大後淡出 */
  VFXManager.prototype.flash = function (opt) {
    var h = this.orb({ color: opt.color, glow: opt.glow || opt.color, glowAlpha: 0.4, optional: true }); if (!h) return;
    var dur = opt.dur || 0.28, r0 = opt.r0 || 0.2, r1 = opt.r1 || 1, pos = opt.pos.clone();
    this.fx.push({ t: 0, dur: dur, step: function (k) { h.set(pos, r0 + (r1 - r0) * (1 - Math.pow(1 - k, 2)), 1 - k); }, end: function () { h.release(); } });
  };

  /* ---------- 每幀 ---------- */
  VFXManager.prototype.update = function (dt, camera, renderer) {
    this.cam = camera;
    if (camera && renderer) {   // 粒子大小：世界單位 → 像素
      var hpx = renderer.domElement.height;
      this.mat.uniforms.uScale.value = hpx * 0.5 / Math.tan((camera.fov || 50) * Math.PI / 360);
    }
    var p = this.p, N = this.N, alive = 0, i, k;
    for (i = 0; i < N; i++) {
      if (p.life[i] <= 0) { if (p.alpha[i] !== 0) p.alpha[i] = 0; continue; }
      p.life[i] -= dt;
      if (p.life[i] <= 0) { p.alpha[i] = 0; continue; }
      alive++;
      k = i * 3;
      var dr = p.drag[i] ? Math.exp(-p.drag[i] * dt) : 1;
      p.vel[k] *= dr; p.vel[k + 1] = p.vel[k + 1] * dr - p.grav[i] * dt; p.vel[k + 2] *= dr;
      p.pos[k] += p.vel[k] * dt; p.pos[k + 1] += p.vel[k + 1] * dt; p.pos[k + 2] += p.vel[k + 2] * dt;
      var u = 1 - p.life[i] / p.max[i];                         // 0 → 1
      p.size[i] = p.s0[i] + (p.s1[i] - p.s0[i]) * u;
      p.col[k] = p.c0[k] + (p.c1[k] - p.c0[k]) * u; p.col[k + 1] = p.c0[k + 1] + (p.c1[k + 1] - p.c0[k + 1]) * u; p.col[k + 2] = p.c0[k + 2] + (p.c1[k + 2] - p.c0[k + 2]) * u;
      p.alpha[i] = p.a0[i] * (u < 0.15 ? u / 0.15 : 1 - (u - 0.15) / 0.85);   // 淡入後淡出
    }
    this.alive = alive;
    if (alive || this._wasAlive) for (i = 0; i < this.attr.length; i++) this.attr[i].needsUpdate = true;
    this._wasAlive = alive > 0;
    this.points.visible = alive > 0;
    for (i = this.fx.length - 1; i >= 0; i--) {
      var f = this.fx[i]; f.t += dt;
      var kk = Math.min(1, f.t / f.dur); f.step(kk);
      if (kk >= 1) { f.end(); this.fx.splice(i, 1); }
    }
  };
  VFXManager.prototype.stats = function () {
    return { particles: this.alive, max: this.N, effects: this.fx.length,
      orbs: this.orbs.filter(function (o) { return o.used; }).length + "/" + this.orbs.length,
      rings: this.rings.filter(function (o) { return o.used; }).length + "/" + this.rings.length, low: this.low };
  };
  VFXManager.prototype.clear = function () {
    this.p.life.fill(0); this.p.alpha.fill(0);
    this.fx.forEach(function (f) { f.end(); }); this.fx.length = 0;
    this.orbs.forEach(function (o) { o.used = false; o.grp.visible = false; });
  };
  VFXManager.prototype.dispose = function () {
    var self = this;
    this.clear();
    this.scene.remove(this.points); this.geo.dispose(); this.mat.dispose();
    this.orbs.forEach(function (o) { self.scene.remove(o.grp); o.core.material.dispose(); o.glow.material.dispose(); });
    this.rings.forEach(function (o) { self.scene.remove(o.mesh); o.mesh.material.dispose(); });
    this.sphGeo.dispose(); this.ringGeo.dispose();
    this.orbs = []; this.rings = [];
  };

  NS.VFXManager = VFXManager;
})(window);
