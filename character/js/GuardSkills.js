/*!
 * GuardSkills：水晶守護獸的專屬技能（每種屬性一招），由 MonsterSystem 呼叫
 *   設定：monsters.js 的 guard.variants[].special（一個招式池項目，seq 段落帶 skill: { type, … }）
 *   gs.begin(m, ph)   段落開始：地上出現預警、手上蓄力
 *   gs.cast(m, ph)    判定瞬間（ph.hitAt）：放出技能
 *   gs.update(dt)     每幀；gs.clear() 換場景時收起
 *
 * type "fire" 焚天炎環：雙拳砸地 → 近身爆炸（core）→ 火牆由內往外擴散到 r 公尺（跳起來可以躲過）→ 沿路留下 n 塊燃燒地面
 *   { r 最大半徑, speed 擴散速度, core 近身爆炸半徑, dmg 火牆與爆炸傷害, n 燃燒地面數, pr 燃燒半徑, dps 每秒傷害, dur 秒數, rings 圈數, rage 狂暴時圈數, gap 圈與圈的間隔 }
 * type "earth" 裂地岩脊：n 道裂縫朝玩家方向散開（arc 總角度），岩刺以 speed 往前竄到 r 公尺；站在裂縫之間或跳起來躲過；stun 暈眩
 *   { r, n, rage, arc, width, speed, stun, dmg }
 * type "water" 深淵漩渦：以自己為中心半徑 r 的漩渦，每秒把玩家往中心拉 pull 公尺，持續 dur 秒，最後在半徑 burst 內爆開
 *   { r, pull, dur, burst, dmg }；狂暴時拉力 × rage
 * type "wind" 風刃：朝玩家射出 n 道（arc 總角度，狂暴 rage 道），速度 speed、最遠 r、寬 width；往左右閃
 * type "light" 聖光橫掃：先得到 shield 點護盾（shieldT 秒），光束長 r，在 sweep 秒內掃過 arc 度；跳起來或退出範圍躲過；狂暴時來回掃 rage 次
 * 新增一種：在 TYPES 加 { warn(gs, m, k, W) 畫預警, hands 蓄力顏色, start(gs, q), step(gs, q, dt, E) 回傳 false＝結束, stop(gs, q) 收起 }
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, PI2 = Math.PI * 2, JUMP = 0.4;
  function rnd(a, b) { return a + Math.random() * (b - a); }

  function GuardSkills(sys) { this.sys = sys; this.fx = {}; this.warns = []; this.waves = []; this.acts = []; this.pools = {}; this.t = 0; }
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
  P.at = function (x, z) { var f = this.sys.o.groundAt; return f ? f(x, z) : 0; };
  P.aim = function (m) { var C = this.sys.o.player.controller.pos; return Math.atan2(C.x - m.x, C.z - m.z); };
  /** 重複使用的網格：同一種（key）先找閒置的，沒有才用 make() 建立 */
  P.take = function (key, site, make) {
    var L = this.pools[key + site] || (this.pools[key + site] = []), i; for (i = 0; i < L.length; i++) if (!L[i].on) break;
    if (i === L.length) { L.push(make()); L[i].mesh.frustumCulled = false; this.sys.parentFor(site).add(L[i].mesh); } L[i].on = true; L[i].mesh.visible = true; return L[i];
  };
  P.free = function (f) { if (f) { f.on = false; f.mesh.visible = false; } return null; };
  /** 命中：在地面附近才會被打中（跳起來躲過）；每個技能同一段只打一次 */
  P.strike = function (q, ex) { this.sys.hurtPlayer(q.m, Object.assign({ dmg: q.dmg }, ex || {})); };
  /** 光守護獸的護盾：先吸收傷害，回傳剩下要扣的血 */
  P.absorb = function (m, dmg) {
    if (!(m.gsh > 0)) return dmg; var a = Math.min(m.gsh, dmg), s = this.sys; m.gsh -= a; m.gshF = 1;
    if (s.o.popNum) s.o.popNum(new s.THREE.Vector3(m.x, m.y + m.h + 0.6, m.z), m.gsh > 0 ? "護盾 -" + a : "護盾破碎", false); return dmg - a;
  };
  P.begin = function (m, ph) {
    var fx = this.prepare(m.site); if (!fx) return; var k = ph.skill, T = TYPES[k.type], W = m._gw || (m._gw = group(fx));
    W.n = 0; if (T) T.warn(this, m, k, W); else W.next().circle(m.x, m.z, k.r); this.warns = this.warns.filter(function (x) { return x.m !== m; });
    this.warns.push({ m: m, W: W, ph: ph, t: 0, dur: m.act[ph.act].getClip().duration / (ph.speed * this.sys.animK(m)) * ph.hitAt });
  };
  P.cast = function (m, ph) {
    var k = ph.skill, n = m.enraged ? k.rage || k.rings || 1 : k.rings || 1, id = (this._id = (this._id || 0) + 1);
    this.warns = this.warns.filter(function (x) { if (x.m === m) { x.W.hide(); return false; } return true; });
    if (TYPES[k.type]) { var q = { type: k.type, T: TYPES[k.type], m: m, k: k, dmg: k.dmg, n: m.enraged ? k.rage || k.n : k.n, x: m.x, z: m.z, y: this.at(m.x, m.z), t: 0, aim: this.aim(m), site: m.site }; q.T.start(this, q); this.acts.push(q); return; }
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
    var dt0 = dt, SZ = w.MFChar.SlowZones && w.MFChar.SlowZones.any() ? w.MFChar.SlowZones : null; function slow(q) { var m = q.m; return SZ && m ? dt0 * SZ.at(m.x, (m.y || 0) + 0.8, m.z) : dt0; }      // 施法的怪獸在止水領域內：招式一起變慢
    /* 蓄力：預警圈＋雙拳聚火 */
    this.warns = this.warns.filter(function (q) {
      var m = q.m, dt = slow(q); q.t += dt; if (m.site !== site || m.down || m.state !== "ATTACK" || q.t > q.dur + 0.3) { q.W.hide(); return false; }
      q.W.show(Math.min(1, q.t / q.dur), Math.min(1, q.t * 5)); var T = TYPES[q.ph.skill.type];
      if (T && T.follow) { q.W.n = 0; T.warn(self, m, q.ph.skill, q.W); }
      if (T) { self.hands(m).forEach(function (b) { if (vfx && vfx.converge && Math.random() < dt * 22) vfx.converge({ to: b.getWorldPosition(new THREE.Vector3()), count: 3, radius: 1.1, life: [0.25, 0.45], size: [0.13, 0.03], color: T.hands }); }); return true; }
      self.hands(m).forEach(function (b) {
        var v = b.getWorldPosition(new THREE.Vector3()), k = q.t / q.dur; if (Math.random() < dt * (14 + 26 * k)) fx.puff(v.x, v.y, v.z, rnd(-0.3, 0.3), rnd(0.4, 1.2), rnd(-0.3, 0.3), 0.4, 0.12 + 0.12 * k, 0.32 + 0.2 * k, false);
        if (vfx && vfx.converge && Math.random() < dt * 10) vfx.converge({ to: v, count: 2, radius: 1.1, life: [0.25, 0.4], size: [0.12, 0.02], color: [0xffd27a, 0xff4a10] }); fx.glow(v, 1.1 * k);
      }); return true;
    });
    /* 其他屬性的技能 */
    var E = { P0: P0, gy: gy, low: P0.y < gy + JUMP, vfx: vfx, lite: low, fx: fx, THREE: THREE, C: C };
    this.acts = this.acts.filter(function (q) { var dt = slow(q); q.t += dt; if (q.site !== site || q.T.step(self, q, dt, E) === false) { q.T.stop(self, q); return false; } return true; });
    this.shields(dt, site);
    /* 火牆 */
    this.waves = this.waves.filter(function (q) {
      var k = q.k, m = q.m; if (m.site !== site) { if (q.f) { q.f.on = false; q.f.mesh.visible = false; } return false; }
      var dt = slow(q); q.t += dt; if (q.t < 0) return true;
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
    var self = this; this.acts.forEach(function (q) { q.T.stop(self, q); }); this.acts = []; this.sys.list.forEach(function (m) { m.lockYaw = false; m.gsh = 0; m.gshM = self.free(m.gshM); });
    for (var k in this.fx) this.fx[k].stop(); this.sys.fire = 0;
  };

  /* ---------- 共用小工具 ---------- */
  /** 一次要畫好幾個預警（例如三道裂縫）：next() 依序取用 */
  function group(fx) {
    var L = [], g = { n: 0, next: function () { if (!L[g.n]) L[g.n] = fx.warn(); return L[g.n++]; }, show: function (p, a) { for (var i = 0; i < L.length; i++) if (i < g.n) L[i].show(p, a); else L[i].hide(); }, hide: function () { L.forEach(function (x) { x.hide(); }); } }; return g;
  }
  var NOISE = "float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); } float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1,0)), f.x), mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), f.x), f.y); }";
  function shader(THREE, u, frag, o) {
    return new THREE.ShaderMaterial(Object.assign({ uniforms: Object.assign({ uT: { value: 0 }, uA: { value: 0 } }, u || {}), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: "varying vec2 vU; varying float vF; void main(){ vU = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }",
      fragmentShader: "uniform float uT, uA; varying vec2 vU; varying float vF; " + NOISE + frag }, o || {}));
  }
  function angDiff(a, b) { return Math.atan2(Math.sin(a - b), Math.cos(a - b)); }
  function spread(i, n, arc) { return n < 2 ? 0 : (i / (n - 1) - 0.5) * arc * Math.PI / 180; }

  var TYPES = {};

  /* ---------- 地：裂地岩脊 ---------- */
  TYPES.earth = {
    hands: [0xc9a46a, 0x3ddc84],
    warn: function (gs, m, k, W) { var n = m.enraged ? k.rage || k.n : k.n, a = gs.aim(m); m._ga = a; for (var i = 0; i < n; i++) { var y = a + spread(i, n, k.arc * (n > k.n ? 1.6 : 1)); W.next().lane(m.x + Math.sin(y) * 0.9, m.z + Math.cos(y) * 0.9, y, k.r - 0.9, k.width); } },
    start: function (gs, q) {
      var s = gs.sys, THREE = s.THREE, k = q.k, n = q.n, a = m0(q); function m0(x) { return x.m._ga != null ? x.m._ga : x.aim; }
      q.step = 0.62; q.per = Math.ceil((k.r - 1) / q.step); q.lines = []; for (var i = 0; i < n; i++) q.lines.push(a + spread(i, n, k.arc * (n > k.n ? 1.6 : 1)));
      q.f = gs.take("rock", q.site, function () {
        var g = new THREE.CylinderGeometry(0.07, 0.36, 1.35, 6, 3), p = g.attributes.position; g.translate(0, 0.45, 0); for (var j = 0; j < p.count; j++) { var y = p.getY(j), an = Math.atan2(p.getZ(j), p.getX(j)), h = 1 + 0.28 * Math.sin(an * 2 + y * 4.1) + 0.16 * Math.sin(an * 3 - y * 7.3), top = Math.max(0, y - 0.5); p.setXYZ(j, p.getX(j) * h + top * 0.18, y + 0.12 * Math.sin(an + 1) * (y > 1 ? 1 : 0), p.getZ(j) * h * 0.8); }
        var gg = g.toNonIndexed(); gg.computeVertexNormals(); var mt = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, flatShading: true });
        var im = new THREE.InstancedMesh(gg, mt, 240), cl = [0x4a3d33, 0x5c4c3f, 0x3a3029, 0x6a5a4a, 0x1f9e58].map(function (c) { return new THREE.Color(c).convertSRGBToLinear(); }); for (var q0 = 0; q0 < 240; q0++) im.setColorAt(q0, cl[q0 % 7 === 3 ? 4 : (q0 * 5 + (q0 >> 2)) % 4]); im.castShadow = true; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return { mesh: im };
      });
      q.sp = []; q.lines.forEach(function (y, li) { for (var j = 0; j < q.per; j++) for (var c = 0; c < 2; c++) { var d = 1 + j * q.step + rnd(-0.12, 0.12), off = (c ? 1 : -1) * k.width * rnd(0.1, 0.36), x = q.x + Math.sin(y) * d + Math.cos(y) * off, z = q.z + Math.cos(y) * d - Math.sin(y) * off; if (q.sp.length < 240) q.sp.push({ x: x, z: z, y: gs.at(x, z), d: d, s: rnd(0.55, 1.25) * (0.75 + 0.45 * j / q.per), rx: rnd(-0.3, 0.3), ry: rnd(0, 6.28), rz: (c ? -1 : 1) * rnd(0.05, 0.35), li: li }); } });
      q.hold = 1.7; q.D = new THREE.Object3D(); q.hit = false; if (s.o.shake) s.o.shake(0.06, 0.3);
      var c0 = new THREE.Vector3(q.x, q.y + 0.1, q.z), v = s.o.vfx; if (v) { v.burst({ pos: c0, count: v.low ? 12 : 26, speed: [2, 5], life: [0.4, 0.9], size: [0.22, 0.45], color: [0x8a7a62, 0x4a3e30], up: 1, drag: 1.4, alpha: 0.55 }); if (v.shockwave) v.shockwave({ pos: c0, color: 0xc9a46a, r0: 0.4, r1: 2.6, dur: 0.35, opacity: 0.8 }); }
    },
    step: function (gs, q, dt, E) {
      var k = q.k, front = 1 + q.t * k.speed, end = (k.r - 1) / k.speed + q.hold, D = q.D, n = q.sp.length, P0 = E.P0, back = front - k.speed * dt - 0.5;
      for (var i = 0; i < n; i++) {
        var p = q.sp[i], a = q.t - (p.d - 1) / k.speed, u = a <= 0 ? 0 : Math.min(1, a / 0.13), over = u >= 1 ? 1 : u * (2.2 - 1.2 * u), out = Math.max(0, Math.min(1, (q.t - end + 0.4) / 0.4));
        D.position.set(p.x, p.y - 1.1 * p.s * (1 - over) - out * 1.3 * p.s, p.z); D.rotation.set(p.rx, p.ry, p.rz); D.scale.setScalar(u > 0 ? p.s : 0.0001); D.updateMatrix(); q.f.mesh.setMatrixAt(i, D.matrix);
        if (u > 0 && !p.b) { p.b = true; if (E.vfx && i % (E.lite ? 4 : 2) === 0) E.vfx.burst({ pos: new E.THREE.Vector3(p.x, p.y + 0.2, p.z), count: 3, speed: [1, 3], life: [0.3, 0.7], size: [0.14, 0.05], color: [0x9a8a70, 0x4a3e30], up: 2.5, drag: 1.4, alpha: 0.8 }); }
      }
      q.f.mesh.count = n; q.f.mesh.instanceMatrix.needsUpdate = true;
      if (!q.hit && !gs.sys.dead && !q.m.down && E.low && front < k.r + 0.6) q.lines.forEach(function (y) {   // 岩刺前端掃過腳下
        var dx = P0.x - q.x, dz = P0.z - q.z, al = dx * Math.sin(y) + dz * Math.cos(y), sd = Math.abs(dx * Math.cos(y) - dz * Math.sin(y)); if (!q.hit && al >= back && al <= front + 0.2 && sd <= k.width * 0.5 + 0.12) { q.hit = true; gs.strike(q, { stun: k.stun }); }
      });
      return q.t < end;
    },
    stop: function (gs, q) { q.f = gs.free(q.f); }
  };

  /* ---------- 水：深淵漩渦 ---------- */
  TYPES.water = {
    hands: [0xbfe6ff, 0x2f8cff],
    warn: function (gs, m, k, W) { W.next().circle(m.x, m.z, k.r); },
    start: function (gs, q) {
      var THREE = gs.sys.THREE, k = q.k, R = k.r;
      q.f = gs.take("whirl", q.site, function () {
        var g = new THREE.RingGeometry(0.02, 1, 56, 9), n = g.attributes.position.count, U = new Float32Array(n * 2); g.rotateX(-Math.PI / 2); for (var i = 0; i < n; i++) { U[i * 2] = g.attributes.position.getX(i); U[i * 2 + 1] = g.attributes.position.getZ(i); } g.setAttribute("uv", new THREE.BufferAttribute(U, 2));
        return { U: U, mesh: new THREE.Mesh(g, shader(THREE, null, "void main(){ float r = length(vU), a = atan(vU.y, vU.x); float tw = a + log(r + 0.06) * 3.2 + uT * (1.6 + 1.4 * (1.0 - r));" +
          " vec2 q = vec2(cos(tw), sin(tw)); float n = vn(q * 2.2 + r * 5.0 + 9.0) * 0.6 + vn(q * 5.0 + r * 11.0) * 0.4; float arm = pow(0.5 + 0.5 * sin(tw * 4.0 + n * 2.4), 3.0), foam = smoothstep(0.6, 1.05, arm * 0.62 + n * 0.62) * smoothstep(1.0, 0.75, r);" +
          " vec3 c = mix(vec3(0.004, 0.03, 0.1), vec3(0.02, 0.22, 0.5), smoothstep(0.05, 0.8, r) * (0.6 + n * 0.5)); c = mix(c, vec3(0.45, 0.8, 0.95), foam * 0.75); float rim = smoothstep(0.86, 0.95, r) * smoothstep(1.0, 0.96, r); c += vec3(0.15, 0.5, 0.75) * rim;" +
          " c *= 0.7 + 0.6 * n; float al = smoothstep(1.0, 0.8, r + n * 0.12) * uA * (0.5 + 0.28 * (1.0 - r) + foam * 0.3); gl_FragColor = vec4(c * al, al); }", { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })) };
      });
      var p = q.f.mesh.geometry.attributes.position, U = q.f.U; for (var i = 0; i < p.count; i++) { var r = Math.hypot(U[i * 2], U[i * 2 + 1]), x = q.x + U[i * 2] * R, z = q.z + U[i * 2 + 1] * R; p.setXYZ(i, x, gs.at(x, z) + 0.09, z); } p.needsUpdate = true; q.f.mesh.renderOrder = 4;
      q.W = gs.fx[q.site].warn(); q.W.circle(q.x, q.z, k.burst); q.pull = k.pull * (q.m.enraged ? k.rage || 1 : 1);
      if (gs.sys.o.toast && !gs.told) { gs.told = true; gs.sys.o.toast("🌀 漩渦正在把你拉過去，快跑離開！"); }
    },
    step: function (gs, q, dt, E) {
      var k = q.k, u = q.f.mesh.material.uniforms, P0 = E.P0, dx = q.x - P0.x, dz = q.z - P0.z, d = Math.hypot(dx, dz), s = gs.sys, st = s.o.player.status; u.uT.value = gs.t * 1.5;
      if (q.m.down && !q.end) q.end = q.t;                     // 被打倒：漩渦消退、不再爆開
      if (!q.end) {
        u.uA.value = Math.min(1, q.t * 3); if (q.t > k.dur - 0.9) q.W.show((q.t - k.dur + 0.9) / 0.9, 1);
        if (!s.dead && d < k.r && d > 0.95 && P0.y < E.gy + 1 && !(st && (st.immune || st.armor)) && !(s.o.player.parry && s.o.player.parry("pull", q)) && !(s.o.player.absorb && s.o.player.absorb("pull", q))) { var v = q.pull * Math.min(1, q.t * 2) * dt / d; P0.x += dx * v; P0.z += dz * v; }   // 往中心拉；霸體、瞬移中不受影響
        if (E.vfx && Math.random() < dt * (E.lite ? 14 : 34)) { var a = rnd(0, PI2), r = k.r * rnd(0.3, 1), x = q.x + Math.cos(a) * r, z = q.z + Math.sin(a) * r; E.vfx.burst({ pos: new E.THREE.Vector3(x, gs.at(x, z) + 0.15, z), count: 2, speed: [0.5, 1.4], life: [0.35, 0.7], size: [0.1, 0.02], color: [0xdff4ff, 0x4aa8ff], up: 1.6, drag: 1.2, alpha: 0.9 }); }
        if (q.t >= k.dur) {                                    // 爆開：水柱
          q.end = q.t; q.W.hide(); q.col = gs.take("column", q.site, function () { var THREE = E.THREE, g = new THREE.CylinderGeometry(1.25, 0.8, 1, 26, 6, true); g.translate(0, 0.5, 0);
            return { mesh: new THREE.Mesh(g, shader(THREE, null, "void main(){ float n = vn(vec2(vU.x * 14.0, vU.y * 3.0 - uT * 5.0)) * 0.6 + vn(vec2(vU.x * 28.0, vU.y * 7.0 - uT * 9.0)) * 0.4; n = mix(n, vn(vec2(0.0, vU.y * 3.0 - uT * 5.0)), smoothstep(0.92, 1.0, vU.x)); float tip = 0.55 + n * 0.55; float a = smoothstep(tip, tip - 0.3, vU.y) * (0.35 + 0.65 * n) * uA; vec3 c = mix(vec3(0.02, 0.2, 0.5), vec3(0.6, 0.88, 1.0), smoothstep(0.45, 0.85, n)); gl_FragColor = vec4(c * a, a * 0.8); }")) }; });
          q.col.mesh.position.set(q.x, q.y - 0.1, q.z); q.col.mesh.renderOrder = 19;
          var c = new E.THREE.Vector3(q.x, q.y + 0.2, q.z); if (E.vfx) { E.vfx.burst({ pos: c, count: E.lite ? 18 : 44, speed: [2.5, 6], life: [0.5, 1.1], size: [0.17, 0.04], color: [0xffffff, 0x4aa8ff], up: 6, drag: 1, alpha: 0.95 }); if (E.vfx.shockwave) E.vfx.shockwave({ pos: c, color: 0x6fc0ff, r0: 0.4, r1: k.burst * 1.4, dur: 0.45, opacity: 0.9 }); }
          if (s.o.shake && d < 14) s.o.shake(0.09 * (1 - d / 14), 0.4);
          if (!s.dead && d <= k.burst + 0.1 && E.low) gs.strike(q);
        }
      } else {
        var o = q.t - q.end; u.uA.value = Math.max(0, 1 - o / 0.6); q.W.hide();
        if (q.col) { var m = q.col.mesh, h = Math.min(1, o / 0.16); m.scale.set(k.burst * 0.62 * (0.6 + 0.5 * h), 4.6 * h, k.burst * 0.62 * (0.6 + 0.5 * h)); m.material.uniforms.uT.value = gs.t; m.material.uniforms.uA.value = Math.max(0, 1 - Math.max(0, o - 0.3) / 0.5); }
        return o < 0.9;
      }
    },
    stop: function (gs, q) { q.W.hide(); q.f = gs.free(q.f); q.col = gs.free(q.col); }
  };

  /* ---------- 風：疾風連刃 ---------- */
  TYPES.wind = {
    hands: [0xffffff, 0x9fe8ff], follow: true,                 // 預警跟著玩家轉，出手瞬間鎖定
    warn: function (gs, m, k, W) { var n = m.enraged ? k.rage || k.n : k.n, a = gs.aim(m); for (var i = 0; i < n; i++) { var y = a + spread(i, n, k.arc || 0); W.next().lane(m.x + Math.sin(y) * 0.8, m.z + Math.cos(y) * 0.8, y, k.r * 0.7, k.width * 0.55); } },
    start: function (gs, q) {
      var k = q.k; q.b = [];
      for (var i = 0; i < q.n; i++) {
        var y = q.aim + spread(i, q.n, k.arc || 0), f = gs.take("blade", q.site, function () {
          var THREE = gs.sys.THREE, g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2); g.rotateY(Math.PI);   // uv.y＝前方
          return { mesh: new THREE.Mesh(g, shader(THREE, null, "void main(){ vec2 p = vU * 2.0 - 1.0; float o = length(p - vec2(0.0, -0.25)), i = length(p - vec2(0.0, -0.62)); float a = smoothstep(0.98, 0.9, o) * smoothstep(0.93, 1.04, i); float n = vn(vec2(atan(p.x, p.y + 0.25) * 6.0, o * 9.0 - uT * 9.0));" +
            " float edge = smoothstep(0.78, 0.95, o); float tail = smoothstep(0.95, 0.2, i) * smoothstep(-1.0, 0.1, p.y) * smoothstep(0.9, 0.5, abs(p.x)) * smoothstep(0.55, 0.8, vn(vec2(p.x * 11.0, p.y * 1.6 + uT * 5.0))) * 0.35;" +
            " vec3 c = mix(vec3(0.12, 0.55, 0.75), vec3(0.85, 0.98, 1.0), edge * (0.6 + 0.4 * n)); float al = min(1.0, a * (0.8 + 0.4 * n) + tail * 1.5) * uA; gl_FragColor = vec4(c * al, al * 0.75); }")) };
        });
        f.mesh.renderOrder = 19; q.b.push({ f: f, y: y, d: 0.7, tilt: (i % 2 ? -1 : 1) * rnd(0.4, 0.7), hit: false });
      }
      if (gs.sys.o.vfx) gs.sys.o.vfx.burst({ pos: new gs.sys.THREE.Vector3(q.x + Math.sin(q.aim) * 0.8, q.y + 1, q.z + Math.cos(q.aim) * 0.8), count: 8, speed: [2, 4], life: [0.2, 0.45], size: [0.1, 0.02], color: [0xffffff, 0x9fe8ff], up: 0.4, drag: 2, alpha: 0.9 });
    },
    step: function (gs, q, dt, E) {
      var k = q.k, live = 0;
      q.b.forEach(function (b) {
        if (!b.f) return; var d0 = b.d; b.d += k.speed * dt; var x = q.x + Math.sin(b.y) * b.d, z = q.z + Math.cos(b.y) * b.d, m = b.f.mesh, u = m.material.uniforms, gy = gs.at(x, z);
        m.position.set(x, gy + 0.62, z); m.rotation.set(0, b.y, 0); m.rotateZ(b.tilt); m.scale.setScalar(k.width * 0.78); u.uT.value = gs.t; u.uA.value = Math.min(1, (b.d - 0.6) * 2) * Math.min(1, (k.r - b.d) / 1.5);
        if (E.vfx && Math.random() < dt * (E.lite ? 8 : 20)) E.vfx.burst({ pos: new E.THREE.Vector3(x, gy + 0.5, z), count: 1, speed: [0.2, 0.8], life: [0.25, 0.5], size: [0.07, 0.01], color: [0xffffff, 0x9fe8ff], up: 0.3, drag: 2, alpha: 0.8 });
        var dx = E.P0.x - q.x, dz = E.P0.z - q.z, al = dx * Math.sin(b.y) + dz * Math.cos(b.y), sd = Math.abs(dx * Math.cos(b.y) - dz * Math.sin(b.y));
        if (!gs.sys.dead && !q.m.down && !q.hit && E.P0.y < E.gy + 1.1 && al >= d0 - 0.35 && al <= b.d + 0.35 && sd <= k.width * 0.5) { q.hit = true; gs.strike(q); b.d = k.r; }   // 同一次出手只打中一次
        if (b.d >= k.r) b.f = gs.free(b.f); else live++;
      });
      return live > 0;
    },
    stop: function (gs, q) { q.b.forEach(function (b) { b.f = gs.free(b.f); }); }
  };

  /* ---------- 光：聖光橫掃＋護盾 ---------- */
  TYPES.light = {
    hands: [0xffffff, 0xffd873],
    warn: function (gs, m, k, W) { m._ga = gs.aim(m); W.next().cone(m.x, m.z, m._ga, k.r, k.arc / 2 * Math.PI / 180, 0.8); if (!(m.gsh > 0)) { m.gsh = k.shield; m.gshT = k.shieldT; m.gshF = 1; if (gs.sys.o.popNum) gs.sys.o.popNum(new gs.sys.THREE.Vector3(m.x, m.y + m.h + 0.9, m.z), "聖光護盾 " + k.shield, false); } },
    start: function (gs, q) {
      q.mid = q.m._ga; q.dir = Math.random() < 0.5 ? 1 : -1; q.pass = 0; q.passes = q.m.enraged ? q.k.rage || 1 : 1; q.pt = 0; q.hit = false; q.prev = null; q.m.lockYaw = true;
      q.f = gs.take("beam", q.site, function () {
        var THREE = gs.sys.THREE, g = new THREE.CylinderGeometry(1, 0.55, 1, 18, 1, true); g.translate(0, 0.5, 0); g.rotateX(Math.PI / 2);
        return { mesh: new THREE.Mesh(g, shader(THREE, null, "void main(){ float n = vn(vec2(vU.x * 12.0, vU.y * 9.0 - uT * 14.0)); float c = smoothstep(0.25, 0.95, vF); float a = (0.22 + 0.6 * c) * (0.75 + 0.25 * n) * uA * smoothstep(0.0, 0.04, vU.y) * smoothstep(1.0, 0.94, vU.y); vec3 k = mix(vec3(0.75, 0.42, 0.08), vec3(1.0, 0.9, 0.62), c * (0.65 + 0.35 * n)); gl_FragColor = vec4(k * a, a * 0.55); }")) };
      }); q.f.mesh.renderOrder = 20;
    },
    step: function (gs, q, dt, E) {
      var k = q.k, m = q.m, T3 = E.THREE, mt = q.f.mesh, u = mt.material.uniforms, A = k.arc / 2 * Math.PI / 180; u.uT.value = gs.t;
      if (m.down || m.state !== "ATTACK" && q.pass >= q.passes) { q.out = q.out || q.t; }
      if (q.pass >= q.passes || q.out) { q.out = q.out || q.t; u.uA.value = Math.max(0, 1 - (q.t - q.out) / 0.2); if (q.t - q.out > 0.05) m.lockYaw = false; return q.t - q.out < 0.2; }
      q.pt += dt; var p = Math.min(1, q.pt / k.sweep), e = p * p * (3 - 2 * p), a = q.mid + q.dir * (-A + 2 * A * e), s = Math.sin(a), c = Math.cos(a), P0 = E.P0;
      m.yaw = a; u.uA.value = Math.min(1, q.t * 8) * 0.95;
      var from = new T3.Vector3(m.x + s * 0.7, m.y + 1.35, m.z + c * 0.7), ex = m.x + s * k.r, ez = m.z + c * k.r, to = new T3.Vector3(ex, gs.at(ex, ez) + 0.35, ez); mt.position.copy(from); mt.lookAt(to); var L = from.distanceTo(to); mt.scale.set(0.2, 0.2, L);
      if (E.fx.light) { E.fx.light.color.setHex(0xffd890); E.fx.glow(from.clone().lerp(to, 0.6), 1.3); }
      if (E.vfx && Math.random() < dt * (E.lite ? 20 : 55)) { var f = rnd(0.2, 1), x = m.x + s * k.r * f, z = m.z + c * k.r * f; E.vfx.burst({ pos: new T3.Vector3(x, gs.at(x, z) + 0.25, z), count: 2, speed: [0.6, 2], life: [0.25, 0.55], size: [0.09, 0.02], color: [0xffffff, 0xffd873], up: 1.6, drag: 1.4, alpha: 0.95 }); }
      var dx = P0.x - m.x, dz = P0.z - m.z, d = Math.hypot(dx, dz), da = angDiff(Math.atan2(dx, dz), a) * q.dir, w = 0.22 / Math.max(0.6, d), da0 = q.prev == null ? da : q.prev;
      if (!q.hit && !gs.sys.dead && d <= k.r && E.low && Math.abs(da) < 1 && (Math.abs(da) < w || da0 > 0 && da <= 0)) { q.hit = true; gs.strike(q); }   // 光束掃過腳下：跳起來躲過
      q.prev = da;
      if (p >= 1) { q.pass++; q.pt = 0; q.dir = -q.dir; q.hit = false; q.prev = null; }
    },
    stop: function (gs, q) { q.m.lockYaw = false; q.f = gs.free(q.f); if (gs.fx[q.site] && gs.fx[q.site].light) gs.fx[q.site].light.color.setHex(0xff7a30); }
  };
  P.shields = function (dt, site) {                            // 光守護獸身上的護盾罩
    var gs = this, THREE = this.sys.THREE;
    this.sys.list.forEach(function (m) {
      if (m.gshT == null) return; m.gshT -= dt; if (m.down || m.gshT <= 0 || m.site !== site) m.gsh = 0;
      if (!(m.gsh > 0)) { m.gshM = gs.free(m.gshM); return; }
      if (!m.gshM) m.gshM = gs.take("shield", site, function () { return { mesh: new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), shader(THREE, { uF: { value: 0 } }, "uniform float uF; void main(){ float r = pow(1.0 - vF, 2.4), n = vn(vU * vec2(26.0, 14.0) + uT * 0.7); float a = (r * 0.75 + 0.05 + uF * 0.3 * n) * uA; vec3 c = mix(vec3(0.8, 0.5, 0.12), vec3(1.0, 0.92, 0.66), r + uF * 0.4); gl_FragColor = vec4(c * a, a * 0.5); }", { side: THREE.FrontSide })) }; });
      m.gshF = Math.max(0, (m.gshF || 0) - dt * 3); var u = m.gshM.mesh.material.uniforms; u.uT.value = gs.t; u.uF.value = m.gshF; u.uA.value = Math.min(1, m.gshT * 2); m.gshM.mesh.renderOrder = 18;
      m.gshM.mesh.position.set(m.x, m.y + m.h * 0.48, m.z); m.gshM.mesh.scale.set(1.35, m.h * 0.62, 1.35);
    });
  };
  NS.GuardSkills = GuardSkills;
})(window);
