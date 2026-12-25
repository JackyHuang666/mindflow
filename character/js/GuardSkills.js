/*!
 * GuardSkills：水晶守護獸的專屬技能（每種屬性一招），由 MonsterSystem 呼叫
 *   設定：monsters.js 的 guard.variants[].special（一個招式池項目，seq 段落帶 skill: { type, … }）
 *   gs.begin(m, ph)   段落開始：地上出現預警、手上蓄力
 *   gs.cast(m, ph)    判定瞬間（ph.hitAt）：放出技能
 *   gs.update(dt)     每幀；gs.clear() 換場景時收起
 *
 * type "fire" 焚天炎環：雙拳砸地 → 近身爆炸（core）→ 火牆由內往外擴散到 r 公尺（跳起來可以躲過）→ 沿路留下 n 塊燃燒地面
 *   { r 最大半徑, speed 擴散速度, core 近身爆炸半徑, dmg 火牆與爆炸傷害, n 燃燒地面數, pr 燃燒半徑, dps 每秒傷害, dur 秒數, rings 圈數, rage 狂暴時圈數, gap 圈與圈的間隔 }
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, PI2 = Math.PI * 2, JUMP = 0.4;
  function rnd(a, b) { return a + Math.random() * (b - a); }

  function GuardSkills(sys) { this.sys = sys; this.fx = {}; this.warns = []; this.waves = []; this.t = 0; }
  var P = GuardSkills.prototype;

  /** 先建立特效（怪獸生成時呼叫，避免第一次施放才編譯而卡頓） */
  P.prepare = function (site) {
    var s = this.sys, o = s.o; if (this.fx[site] || !NS.DragonFire) return this.fx[site];
    return (this.fx[site] = new NS.DragonFire({ THREE: s.THREE, parent: s.parentFor(site), groundAt: function (x, z) { return o.groundAt ? o.groundAt(x, z) : 0; }, low: !!(o.vfx && o.vfx.low) }));
  };
  P.hands = function (m) {
    if (!m._gh) { var L = null, R = null; m.obj.traverse(function (b) { if (!b.isBone) return; if (/LeftHand$/.test(b.name)) L = b; if (/RightHand$/.test(b.name)) R = b; }); m._gh = [L, R].filter(Boolean); }
    return m._gh;
  };
  P.begin = function (m, ph) {
    var fx = this.prepare(m.site); if (!fx) return; var k = ph.skill, W = m._gw || (m._gw = fx.warn());
    W.circle(m.x, m.z, k.r); this.warns = this.warns.filter(function (x) { return x.m !== m; });
    this.warns.push({ m: m, W: W, ph: ph, t: 0, dur: m.act[ph.act].getClip().duration / (ph.speed * this.sys.animK(m)) * ph.hitAt });
  };
  P.cast = function (m, ph) {
    var k = ph.skill, n = m.enraged ? k.rage || k.rings || 1 : k.rings || 1, id = (this._id = (this._id || 0) + 1);
    this.warns = this.warns.filter(function (x) { if (x.m === m) { x.W.hide(); return false; } return true; });
    for (var i = 0; i < n; i++) this.waves.push({ m: m, k: k, x: m.x, z: m.z, t: -i * (k.gap || 0.8), r: 0.5, id: id, first: !i, left: i ? 0 : k.n, a0: rnd(0, PI2), hit: false, mesh: null });
  };

  /* ---- 火牆：一圈 96 段、4 排頂點（地面餘燼 → 牆腳 → 牆身 → 焰尖），順著地形 ---- */
  P.ring = function (site) {
    var THREE = this.sys.THREE, S = this.sys.o.vfx && this.sys.o.vfx.low ? 56 : 96, pool = this._pool || (this._pool = []), i, j, f = null;
    for (i = 0; i < pool.length; i++) if (!pool[i].on && pool[i].site === site) f = pool[i];
    if (!f) {
      var g = new THREE.BufferGeometry(), U = new Float32Array((S + 1) * 4 * 2), I = [];
      for (i = 0; i <= S; i++) for (j = 0; j < 4; j++) { U[(i * 4 + j) * 2] = i / S; U[(i * 4 + j) * 2 + 1] = [0, 0.34, 0.67, 1][j]; if (i < S && j < 3) { var a = i * 4 + j; I.push(a, a + 4, a + 1, a + 1, a + 4, a + 5); } }
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array((S + 1) * 12), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute("uv", new THREE.BufferAttribute(U, 2)); g.setIndex(I);
      var mt = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uA: { value: 0 }, uR: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: "varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: "uniform float uT, uA, uR; varying vec2 vU;" +
          "float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); } float vn(vec2 p, float w){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 j = vec2(mod(i.x + 1.0, w), i.y); i.x = mod(i.x, w); return mix(mix(h21(i), h21(j), f.x), mix(h21(i + vec2(0,1)), h21(j + vec2(0,1)), f.x), f.y); }" +
          "vec3 fire(float h){ return mix(mix(vec3(0.5, 0.04, 0.01), vec3(1.0, 0.33, 0.04), smoothstep(0.05, 0.42, h)), vec3(1.0, 0.9, 0.55), smoothstep(0.5, 1.0, h)); }" +
          "void main(){ float w = floor(uR * 9.0) + 8.0, n = vn(vec2(vU.x * w, vU.y * 2.6 - uT * 3.6), w) * 0.62 + vn(vec2(vU.x * w * 2.0, vU.y * 5.5 - uT * 6.5), w * 2.0) * 0.38; float a, h;" +
          " if (vU.y < 0.34) { float k = vU.y / 0.34; a = k * k * (0.45 + n * 0.55); h = k * 0.55 + n * 0.2; }" +
          " else { float k = (vU.y - 0.34) / 0.66; float tip = 0.25 + n * 0.95; a = smoothstep(tip, tip - 0.35, k); h = clamp(1.05 - k * 1.05 + (n - 0.5) * 0.5, 0.0, 1.0); }" +
          " gl_FragColor = vec4(fire(h) * a * uA * 1.05, a * uA * 0.6); }" });
      f = { site: site, S: S, mesh: new THREE.Mesh(g, mt) }; f.mesh.frustumCulled = false; f.mesh.renderOrder = 19; this.sys.parentFor(site).add(f.mesh); pool.push(f);
    }
    f.on = true; f.mesh.visible = true; return f;
  };
  P.shape = function (f, x, z, r, H) {
    var p = f.mesh.geometry.attributes.position, A = p.array, at = this.sys.o.groundAt || function () { return 0; }, S = f.S, q = 0;
    for (var i = 0; i <= S; i++) {
      var a = i / S * PI2, s = Math.sin(a), c = Math.cos(a), r0 = Math.max(0.05, r - 1.5), y0 = at(x + s * r0, z + c * r0), y1 = at(x + s * r, z + c * r);
      A[q++] = x + s * r0; A[q++] = y0 + 0.06; A[q++] = z + c * r0; A[q++] = x + s * r; A[q++] = y1 + 0.05; A[q++] = z + c * r;
      A[q++] = x + s * (r + 0.12); A[q++] = y1 + H * 0.5; A[q++] = z + c * (r + 0.12); A[q++] = x + s * (r + 0.05); A[q++] = y1 + H; A[q++] = z + c * (r + 0.05);
    }
    p.needsUpdate = true;
  };

  P.update = function (dt) {
    var self = this, s = this.sys, o = s.o, C = o.player.controller, THREE = s.THREE, site = s.site, fx = this.fx[site], vfx = o.vfx, low = !!(vfx && vfx.low), at = o.groundAt || function () { return 0; };
    if (!fx) return; this.t += dt; var P0 = C.pos, gy = at(P0.x, P0.z), dps = 0;
    /* 蓄力：預警圈＋雙拳聚火 */
    this.warns = this.warns.filter(function (q) {
      var m = q.m; q.t += dt; if (m.site !== site || m.down || m.state !== "ATTACK" || q.t > q.dur + 0.3) { q.W.hide(); return false; }
      q.W.show(Math.min(1, q.t / q.dur), Math.min(1, q.t * 5));
      self.hands(m).forEach(function (b) {
        var v = b.getWorldPosition(new THREE.Vector3()), k = q.t / q.dur; if (Math.random() < dt * (14 + 26 * k)) fx.puff(v.x, v.y, v.z, rnd(-0.3, 0.3), rnd(0.4, 1.2), rnd(-0.3, 0.3), 0.4, 0.12 + 0.12 * k, 0.32 + 0.2 * k, false);
        if (vfx && vfx.converge && Math.random() < dt * 10) vfx.converge({ to: v, count: 2, radius: 1.1, life: [0.25, 0.4], size: [0.12, 0.02], color: [0xffd27a, 0xff4a10] }); fx.glow(v, 1.1 * k);
      }); return true;
    });
    /* 火牆 */
    this.waves = this.waves.filter(function (q) {
      var k = q.k, m = q.m; if (m.site !== site) { if (q.f) { q.f.on = false; q.f.mesh.visible = false; } return false; }
      q.t += dt; if (q.t < 0) return true;
      if (!q.f) {                                              // 砸地：近身爆炸
        q.f = self.ring(site); var c = new THREE.Vector3(q.x, at(q.x, q.z), q.z), i, n = low ? 12 : 26;
        for (i = 0; i < n; i++) { var a = i / n * PI2; fx.puff(q.x + Math.sin(a) * 0.5, c.y + 0.3, q.z + Math.cos(a) * 0.5, Math.sin(a) * rnd(1, 3), rnd(3, 6.5), Math.cos(a) * rnd(1, 3), rnd(0.45, 0.8), 0.35, rnd(0.7, 1.1), false); }
        if (vfx) { vfx.burst({ pos: c.clone().setY(c.y + 0.2), count: low ? 10 : 22, speed: [3, 7], life: [0.4, 0.9], size: [0.1, 0.02], color: [0xffe08a, 0xff3a0a], up: 5, drag: 1.1, alpha: 1 }); if (vfx.shockwave) vfx.shockwave({ pos: c.clone().setY(c.y + 0.06), color: 0xff6a1a, r0: 0.4, r1: k.core * 1.5, dur: 0.35, opacity: 0.9 }); }
        if (o.shake) { var ds = Math.hypot(P0.x - q.x, P0.z - q.z); if (ds < 14) o.shake(0.07 * (1 - ds / 14), 0.35); }
        if (q.first && !s.dead && !m.down && Math.hypot(P0.x - q.x, P0.z - q.z) <= k.core && P0.y < gy + JUMP) { q.hit = true; s.hurtPlayer(m, { dmg: k.dmg }); }
      }
      var r0 = q.r; q.r = 0.5 + q.t * k.speed; var end = q.r >= k.r, u = Math.min(1, q.r / k.r), H = 1.15 * (1 - 0.35 * u);
      self.shape(q.f, q.x, q.z, Math.min(q.r, k.r), H * (end ? Math.max(0.05, 1 - (q.r - k.r) / 1.6) : 1));
      var U = q.f.mesh.material.uniforms; U.uT.value = self.t; U.uR.value = Math.max(1, k.r * 0.6); U.uA.value = end ? Math.max(0, 1 - (q.r - k.r) / 1.6) : Math.min(1, q.t * 8);
      if (!end) {
        for (var j = 0, nn = low ? 1 : 3; j < nn; j++) { var b = rnd(0, PI2), X = q.x + Math.sin(b) * q.r, Z = q.z + Math.cos(b) * q.r; fx.puff(X, at(X, Z) + 0.35, Z, Math.sin(b) * k.speed * 0.5, rnd(0.8, 2), Math.cos(b) * k.speed * 0.5, rnd(0.35, 0.6), 0.25, 0.5, false); }
        var dp = Math.hypot(P0.x - q.x, P0.z - q.z);
        if (!q.hit && !s.dead && !m.down && dp >= r0 - 0.3 && dp <= q.r + 0.25 && P0.y < gy + JUMP) { q.hit = true; s.hurtPlayer(m, { dmg: k.dmg }); }   // 火牆掃過腳下：跳起來就躲過
        while (q.left > 0 && q.r >= k.r * (0.4 + 0.45 * ((k.n - q.left) % 2))) {                                                                          // 留下燃燒地面：內外兩圈交錯，中間有路可走
          var g = k.n - q.left, ga = q.a0 + g / k.n * PI2, gr = k.r * (0.42 + 0.33 * (g % 2)); if ((k.n - q.left) % 2 && q.r < k.r * 0.75) break;
          q.left--; fx.scorch(q.x + Math.sin(ga) * gr, q.z + Math.cos(ga) * gr, k.pr, k.dur); (self.burns = self.burns || []).push({ x: q.x + Math.sin(ga) * gr, z: q.z + Math.cos(ga) * gr, r: k.pr, t: k.dur - 0.6, dps: k.dps, name: m.name });
        }
        fx.glow(new THREE.Vector3(q.x, at(q.x, q.z), q.z), 2);
      }
      if (U.uA.value <= 0) { q.f.on = false; q.f.mesh.visible = false; return false; } return true;
    });
    /* 燃燒地面：踩到每秒扣血（MonsterSystem.burn，護盾先吸收） */
    this.burns = (this.burns || []).filter(function (b) { b.t -= dt; if (b.t > 0 && !s.dead && P0.y < gy + 0.8 && Math.hypot(P0.x - b.x, P0.z - b.z) < b.r) { dps = Math.max(dps, b.dps); s.fireBy = b.name; } return b.t > 0; });
    s.fire = dps; fx.update(dt, o.camera, o.renderer);
  };
  P.clear = function () {
    this.warns.forEach(function (q) { q.W.hide(); }); this.waves.forEach(function (q) { if (q.f) { q.f.on = false; q.f.mesh.visible = false; } }); this.warns = []; this.waves = []; this.burns = [];
    for (var k in this.fx) this.fx[k].stop(); this.sys.fire = 0;
  };
  NS.GuardSkills = GuardSkills;
})(window);
