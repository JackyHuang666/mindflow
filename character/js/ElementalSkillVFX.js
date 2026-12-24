/*!
 * ElementalSkillVFX — 能量球（技能 1）與範圍魔法（技能 3）的 Lv.1～5 等級進化：傷害計算＋漸進式特效（所有 MindFlow 3D 遊戲共用）
 *
 * 設定檔：character/skills/skillLevels.js（window.MFCHAR_SKILL_LEVELS）
 *
 *   MFChar.SkillLevels.get(招式, 元素) / set(招式, 元素, 等級)        招式＝"orb"｜"aoe"；get＝技能樹升的等級，set＝GM 試看（只在這個分頁）
 *   MFChar.SkillLevels.calc(招式, 元素, 等級, 基礎傷害) → { damage, crit, level, element, skill, mult, base, info }
 *
 *   var lx = new MFChar.ElementalSkillVFX({ THREE, scene, vfx, low, aoe });   // aoe＝ElementalAoEManager（共用法陣貼圖、鏡頭震動）
 *   o.drape＝true：地面法陣順著地形起伏（3D 學院）；groundAt 由 CharacterSkillSystem 提供
 *   lx.enabled(元素, 等級)                 這個元素已經做好等級特效
 *   lx.castCircle(位置, 元素, 等級)        能量球 Lv.4／5 的起手法陣
 *   lx.orbAttach(火球, 元素, 等級) → h     h.update(火球, dt)／h.hit(位置, 爆炸半徑)／h.release()
 *   lx.aoeAttach(範圍事件, 元素, 等級)      依 ElementalAoEManager 事件的時間軸（前搖→爆發→消散）加上等級層
 *   lx.update(dt)；lx.timeScale(dt)（頓幀：Lv.5 範圍魔法命中瞬間放慢）；lx.dispose()
 *
 * 效能：幾何、材質、法陣貼圖共用；拖尾、環繞物、法陣、光柱都在物件池裡重用，update 不建立新物件；粒子走 VFXManager 的共用 Points（有上限）
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {};
  function cfg() { return w.MFCHAR_SKILL_LEVELS || null; }
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  /* ======================= 等級資料與傷害計算 ======================= */
  var SkillLevels = {
    cfg: cfg,
    /** 玩家等級（技能樹升級後由主程式寫入）；GM 或直接開測試頁時，試看等級優先 */
    load: function () { var C = cfg(); try { return JSON.parse(w.localStorage.getItem(C.storageKey) || "{}") || {}; } catch (e) { return {}; } },
    canTest: function () { var q = w.location.search; return /[?&]gm=1(&|$)/.test(q) || !/[?&]embed=1(&|$)/.test(q); },
    loadTest: function () { var C = cfg(); if (!this.canTest()) return {}; try { return JSON.parse(w.sessionStorage.getItem(C.testKey) || "{}") || {}; } catch (e) { return {}; } },
    get: function (type, el) {
      var C = cfg(); if (!C) return 1; var t = this.loadTest(), d = t[type] && t[type][el] ? t : this.load(), v = d[type] && d[type][el];
      return Math.max(1, Math.min(C.maxLevel, v | 0 || 1));
    },
    /** 試看等級（只影響這個分頁，不改玩家資料） */
    set: function (type, el, lv) {
      var C = cfg(); if (!C || !this.canTest()) return; var d = this.loadTest(); d[type] = d[type] || {}; d[type][el] = Math.max(1, Math.min(C.maxLevel, lv | 0));
      try { w.sessionStorage.setItem(C.testKey, JSON.stringify(d)); } catch (e) { /* 無痕模式 */ }
    },
    clearTest: function () { try { w.sessionStorage.removeItem(cfg().testKey); } catch (e) { /* 無痕模式 */ } },
    /** 這個元素（的這一級）是否已做好等級特效；沒做好的照原本的特效與傷害 */
    ready: function (el, lv) { var C = cfg(), f = C && C.elements[el] && C.elements[el].fx; return Array.isArray(f) ? (lv ? f.indexOf(lv) >= 0 : true) : !!f; },
    info: function (type, lv) { var C = cfg(); return C && C[type] && C[type][lv] || null; },
    calc: function (type, el, lv, base) {
      var C = cfg(), L = this.info(type, lv) || { mult: 1, critAdd: 0 }, E = (C && C.elements[el]) || { dmg: 1, crit: 0 };
      var rate = (E.crit || 0) + (L.critAdd || 0), crit = Math.random() < rate;
      var dmg = base * L.mult * (E.dmg || 1) * (crit ? (C ? C.crit.mult : 1.5) : 1);
      return { damage: Math.max(1, Math.round(dmg)), crit: crit, level: lv, element: el, skill: type, mult: L.mult * (E.dmg || 1), base: base, critRate: rate, info: L };
    }
  };
  NS.SkillLevels = SkillLevels;

  /* ======================= 特效管理器 ======================= */
  var RIB_N = 22;                                                  // 拖尾記錄的點數
  var RIB_VS = "attribute float aA; varying float vA; void main(){ vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }";
  var RIB_FS = "uniform vec3 uC; uniform vec3 uH; uniform float uO; varying float vA; void main(){ gl_FragColor = vec4(mix(uC, uH, vA * vA), vA * uO); }";
  var PIL_VS = "varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }";
  var PIL_FS = "uniform vec3 uC; uniform float uO; uniform float uT; varying vec2 vU; void main(){ float a = (1.0 - vU.y) * (0.6 + 0.4 * sin(vU.y * 18.0 - uT * 6.0)); float edge = 1.0 - abs(vU.x - 0.5) * 2.0; gl_FragColor = vec4(uC * 1.4, a * edge * uO); }";

  function ElementalSkillVFX(o) {
    this.THREE = o.THREE; this.scene = o.scene; this.vfx = o.vfx; this.low = !!o.low; this.aoe = o.aoe || null; this.drape = !!o.drape;
    this.mine = {};                                                // 各元素的專屬特效（own() 建立）
    this.fx = [];                                                  // 進行中的時間軸特效（法陣、殘留場域、範圍魔法的等級層）
    this.pool = { ribbon: [], ring: [], shard: [], circle: [], pillar: [] };
    this.hs = 0;                                                   // 頓幀剩餘秒數
    this.dimK = 0; this.lights = null;
    this.c = {};
  }
  var P = ElementalSkillVFX.prototype;
  /** fx：true＝全部等級、陣列＝只有列出的等級已完成 */
  P.enabled = function (el, lv) { return SkillLevels.ready(el, lv); };
  P.raw = function (hex) { var r = this.r || (this.r = {}); return r[hex] || (r[hex] = new this.THREE.Color(hex)); };   // 法陣 shader 用未轉換的顏色（和範圍魔法本體一致）
  P.col = function (hex) { return this.c[hex] || (this.c[hex] = new this.THREE.Color(hex).convertSRGBToLinear()); };
  P.E = function (el) { return cfg().elements[el]; };
  P.take = function (kind, make) {
    var list = this.pool[kind], o = list.filter(function (x) { return !x.used; })[0];
    if (!o) { o = make.call(this); list.push(o); }
    o.used = true; if (o.obj) { o.obj.visible = true; if (!o.obj.parent) this.scene.add(o.obj); }
    return o;
  };
  P.give = function (o) { if (!o) return; o.used = false; if (o.obj) { o.obj.visible = false; if (o.obj.parent) o.obj.parent.remove(o.obj); } };

  /* ---------- 共用物件 ---------- */
  P.mkRibbon = function () {
    var THREE = this.THREE, g = new THREE.BufferGeometry(), n = RIB_N;
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3));
    g.setAttribute("aA", new THREE.BufferAttribute(new Float32Array(n * 2), 1));
    var idx = []; for (var i = 0; i < n - 1; i++) { var a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx);
    var m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: RIB_VS, fragmentShader: RIB_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uC: { value: new THREE.Color() }, uH: { value: new THREE.Color() }, uO: { value: 1 } } }));
    m.frustumCulled = false; m.renderOrder = 18;
    return { obj: m, hist: new Float32Array(n * 3), cnt: 0 };
  };
  P.mkRing = function () {
    var THREE = this.THREE, g = this.ringGeo || (this.ringGeo = new THREE.TorusGeometry(1, 0.06, 6, 40));
    var m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    m.renderOrder = 18; return { obj: m };
  };
  P.mkShard = function () {
    var THREE = this.THREE, g = this.shardGeo || (this.shardGeo = new THREE.DodecahedronGeometry(1, 0));
    var mat = this.shardMat || (this.shardMat = new THREE.MeshStandardMaterial({ color: this.col(0x9a6a38), emissive: this.col(0x7a4410), emissiveIntensity: 0.5, roughness: 0.6, flatShading: true }));
    var m = new THREE.Mesh(g, mat); m.castShadow = false; return { obj: m };
  };
  P.mkCircle = function () {
    var THREE = this.THREE, geo = this.aoe ? this.aoe.planeGeo() : new THREE.PlaneGeometry(2, 2);
    var mat = this.aoe ? this.aoe.circleMat(0xffffff, 0xffffff) : new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true });
    var m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.renderOrder = 15;
    var g = new THREE.Group(); g.add(m); return { obj: g, mesh: m, u: mat.uniforms };
  };
  P.mkPillar = function () {
    var THREE = this.THREE, g = this.pilGeo || (this.pilGeo = (function () { var c = new THREE.CylinderGeometry(0.16, 0.22, 1, 10, 1, true); c.translate(0, 0.5, 0); return c; })());
    var m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: PIL_VS, fragmentShader: PIL_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uC: { value: new THREE.Color() }, uO: { value: 0 }, uT: { value: 0 } } }));
    m.renderOrder = 18; return { obj: m };
  };
  P.setCircle = function (c, color, hot, a, ring, ringA) {
    if (!c.u) { c.mesh.material.opacity = a; return; }
    c.u.uColor.value.copy(this.raw(color)); c.u.uHot.value.copy(this.raw(hot)); c.u.uAlpha.value = a; c.u.uRing.value = ring || 0; c.u.uRingA.value = ringA || 0;
  };
  P.shake = function (amp, dur) { if (amp && this.aoe) this.aoe.shake(amp, dur || 0.3); };
  /** 環境光微幅壓暗（場景所有燈光的亮度乘上 1−k，結束時恢復原值） */
  P.dim = function (k) {
    if (k > 0 && !this.lights) { var L = []; this.scene.traverse(function (o) { if (o.isLight && !o.userData.mfNoDim) L.push([o, o.intensity, o.intensity]); }); this.lights = L; }
    if (!this.lights) return;
    this.lights.forEach(function (x) { if (x[0].intensity !== x[2]) x[1] = x[0].intensity; x[2] = x[0].intensity = x[1] * (1 - k); });   // 壓暗途中被改過（3D 學院切換時段）：以新的亮度為準
    if (k <= 0) this.lights = null;
  };
  P.timeScale = function (dt) { if (this.hs > 0) { this.hs -= dt; return dt * 0.08; } return dt; };

  /* ======================= 能量球 ======================= */
  /** Lv.4／5 起手法陣（施法者腳下） */
  P.castCircle = function (pos, el, lv) {
    var eo = this.orbFx(el); if (eo) { eo.circle(pos, lv); return; }
    var L = SkillLevels.info("orb", lv); if (!L || !L.circle) return;
    var E = this.E(el), c = this.take("circle", this.mkCircle), R = L.circle >= 2 ? 1.5 : 0.85, self = this;
    c.obj.position.set(pos.x, pos.y + 0.03, pos.z);
    this.fx.push({ t: 0, dur: 1.1, step: function (k, dt) {
      c.mesh.rotation.z += dt * 2.2; c.mesh.scale.setScalar(R * (0.6 + 0.4 * Math.min(1, k * 3)));
      self.setCircle(c, E.primary, E.emissive, (k < 0.25 ? k / 0.25 : 1 - (k - 0.25) / 0.75) * 0.9, k, 1 - k);
    }, end: function () { self.give(c); } });
    if (L.circle >= 2 && this.vfx) this.vfx.converge({ to: { x: pos.x, y: pos.y + 1, z: pos.z }, radius: 1.4, count: this.low ? 10 : 22, life: [0.35, 0.6], size: [0.1, 0.02], color: [E.emissive, E.primary] });
  };

  P.orbAttach = function (p, el, lv) {
    var eo = this.orbFx(el); if (eo) { var eh = eo.attach(p, lv); eh.solo = true; return eh; }   // solo：不再畫原本的光球與爆炸
    var L = SkillLevels.info("orb", lv); if (!L) return null;
    var THREE = this.THREE, E = this.E(el), self = this, h = { L: L, el: el, lv: lv, t: 0, rib: [], rings: [], shards: [], side: [] };
    for (var i = 0; i < L.ribbon; i++) {                           // 絲帶拖尾：Lv.2 一條、Lv.5 兩條（水平＋垂直）
      var r = this.take("ribbon", this.mkRibbon); r.cnt = 0; r.vert = i === 1;
      r.obj.material.uniforms.uC.value.copy(this.col(i ? E.deep : E.primary)); r.obj.material.uniforms.uH.value.copy(this.col(E.emissive)); r.obj.material.uniforms.uO.value = i ? 0.55 : 0.75;
      h.rib.push(r);
    }
    for (i = 0; i < L.rings; i++) { var g = this.take("ring", this.mkRing); g.obj.material.color.copy(this.col(i ? E.emissive : E.primary)); h.rings.push(g); }
    for (i = 0; i < L.shards; i++) { var s = this.take("shard", this.mkShard); s.ph = i / L.shards * Math.PI * 2; s.sp = rnd(0.7, 1.3); h.shards.push(s); }
    if (L.side && this.vfx) for (i = 0; i < L.side; i++) { var o = this.vfx.orb({ color: E.primary, glow: E.deep, hot: E.emissive, optional: true }); if (o) h.side.push({ o: o, ph: i * Math.PI }); }
    h.update = function (pp, dt) { self.orbStep(h, pp, dt); };
    h.hit = function (pos, splash) { self.orbHit(h, pos, splash); };
    h.release = function () { h.rib.forEach(function (x) { self.give(x); }); h.rings.forEach(function (x) { self.give(x); }); h.shards.forEach(function (x) { self.give(x); }); h.side.forEach(function (x) { x.o.release(); }); h.rib = h.rings = h.shards = h.side = []; };
    return h;
  };
  P.orbStep = function (h, p, dt) {
    var L = h.L, pos = p.pos, r = p.r, dir = p.dir, T = (h.t += dt), E = this.E(h.el);
    var px = -dir.z, pz = dir.x;                                   // 水平垂直方向（飛行方向的左右）
    h.rib.forEach(function (rb) {                                  // 拖尾：記錄最近的位置，往後越細越淡
      var H = rb.hist, n = RIB_N;
      for (var i = n - 1; i > 0; i--) { H[i * 3] = H[(i - 1) * 3]; H[i * 3 + 1] = H[(i - 1) * 3 + 1]; H[i * 3 + 2] = H[(i - 1) * 3 + 2]; }
      H[0] = pos.x; H[1] = pos.y; H[2] = pos.z;
      if (rb.cnt === 0) for (i = 1; i < n; i++) { H[i * 3] = pos.x; H[i * 3 + 1] = pos.y; H[i * 3 + 2] = pos.z; }
      rb.cnt = Math.min(n, rb.cnt + 1);
      var A = rb.obj.geometry.attributes.position.array, AA = rb.obj.geometry.attributes.aA.array, wid = r * (L.lvW || 1.1);
      for (i = 0; i < n; i++) {
        var k = 1 - i / (n - 1), ww = wid * k, ox = rb.vert ? 0 : px * ww, oy = rb.vert ? ww : 0, oz = rb.vert ? 0 : pz * ww;
        A[i * 6] = H[i * 3] + ox; A[i * 6 + 1] = H[i * 3 + 1] + oy; A[i * 6 + 2] = H[i * 3 + 2] + oz;
        A[i * 6 + 3] = H[i * 3] - ox; A[i * 6 + 4] = H[i * 3 + 1] - oy; A[i * 6 + 5] = H[i * 3 + 2] - oz;
        AA[i * 2] = AA[i * 2 + 1] = i < rb.cnt ? k : 0;
      }
      rb.obj.geometry.attributes.position.needsUpdate = true; rb.obj.geometry.attributes.aA.needsUpdate = true;
    });
    h.rings.forEach(function (g, i) {                              // 旋轉能量環：兩層不同軸向
      g.obj.position.copy(pos); g.obj.scale.setScalar(r * (i ? 2.3 : 1.8));
      g.obj.rotation.set(T * (i ? -3.1 : 2.4), T * (i ? 1.7 : -1.2), i ? 0.6 : 0);
    });
    h.shards.forEach(function (s, i) {                             // 環繞碎岩：繞著球轉、自己也翻滾
      var a = s.ph + T * 6 * s.sp, R = r * 2.4 + 0.06;
      s.obj.position.set(pos.x + Math.cos(a) * px * R + Math.sin(a) * 0, pos.y + Math.sin(a) * R * 0.85, pos.z + Math.cos(a) * pz * R);
      s.obj.position.x += dir.x * Math.sin(a * 0.5) * R * 0.3; s.obj.position.z += dir.z * Math.sin(a * 0.5) * R * 0.3;
      s.obj.rotation.set(T * 5 + i, T * 4, 0); s.obj.scale.setScalar(0.045 + r * 0.18);
    });
    var self = this;
    h.side.forEach(function (s) {                                  // 兩側螺旋小光彈
      var a = s.ph + T * 11, R = r * 2.8 + 0.12, sp = self._sp || (self._sp = new self.THREE.Vector3());
      sp.set(pos.x + Math.cos(a) * px * R, pos.y + Math.sin(a) * R, pos.z + Math.cos(a) * pz * R);
      s.o.set(sp, r * 0.42, 1);
      if (self.vfx && Math.random() < dt * 30) self.vfx._spawn(sp.x, sp.y, sp.z, 0, 0.2, 0, 0.25, r * 0.5, 0.01, self.col(E.emissive), self.col(E.primary), 3, 0, 0.9);
    });
  };
  P.orbHit = function (h, pos, splash) {
    var L = h.L, E = this.E(h.el), v = this.vfx, THREE = this.THREE, self = this;
    var g = pos.clone(); g.y = Math.max(0.03, g.y < 0.5 ? 0.03 : g.y);
    if (L.hitWave && v) v.shockwave({ pos: new THREE.Vector3(pos.x, 0.04, pos.z), color: E.primary, r0: 0.2, r1: splash * 2.2, dur: 0.55, opacity: 0.8 });   // Lv.3：擴散波紋
    if (L.side && v) h.side.forEach(function (s) { v.burst({ pos: pos, count: 8, speed: [1, 2.4], life: [0.25, 0.45], size: [0.12, 0.02], color: [E.emissive, E.primary], up: 0.6, drag: 2.5 }); });
    if (L.shards && v) v.burst({ pos: pos, count: L.shards * 4, speed: [1.5, 3.5], life: [0.5, 0.9], size: [0.12, 0.05], color: [0x9a6a38, 0x5a3a1a], up: 2.2, gravity: 9, drag: 0.6 });   // 碎岩炸開
    this.shake(L.shake, 0.3);
    if (L.after) {                                                 // Lv.5：二次衝擊波＋殘留場域
      var c = this.take("circle", this.mkCircle); c.obj.position.set(pos.x, 0.035, pos.z);
      var fired = false;
      this.fx.push({ t: 0, dur: 1.8, step: function (k, dt) {
        c.mesh.rotation.z += dt * 0.8; c.mesh.scale.setScalar(splash * 1.9);
        self.setCircle(c, E.primary, E.emissive, (k < 0.1 ? k / 0.1 : 1 - (k - 0.1) / 0.9) * 0.85, 0, 0);
        if (!fired && k * 1.8 >= 0.22) {
          fired = true;
          if (v) {
            v.shockwave({ pos: new THREE.Vector3(pos.x, 0.05, pos.z), color: E.emissive, r0: 0.3, r1: splash * 3.2, dur: 0.6, opacity: 0.9 });
            v.burst({ pos: new THREE.Vector3(pos.x, 0.2, pos.z), count: self.low ? 14 : 28, speed: [2, 4.5], life: [0.5, 1], size: [0.14, 0.05], color: [0xc58a3a, 0x6a4a2a], up: 3, gravity: 9, drag: 0.6, jitter: 0.3 });
          }
          self.shake(L.shake * 0.8, 0.28);
        }
        if (v && Math.random() < dt * 14) { var a = rnd(0, 6.28), d = rnd(0, splash * 1.7); v._spawn(pos.x + Math.cos(a) * d, 0.08, pos.z + Math.sin(a) * d, 0, rnd(0.4, 0.9), 0, 0.6, 0.09, 0.02, self.col(E.emissive), self.col(E.primary), 1, 0, 0.9); }
      }, end: function () { self.give(c); } });
    }
  };

  /* ======================= 範圍魔法 ======================= */
  /** 各元素的專屬特效：nova＝範圍魔法與能量球命中、skin／vx＝能量球外觀與配色（沒列的元素回傳 null，照疊層做法） */
  function pack(el) {
    if (el === "earth" && NS.EarthCataclysm && NS.EarthOrb) return { nova: NS.EarthCataclysm, skin: NS.EarthOrb.SKIN, vx: NS.EarthOrb.VX };
    if (el === "fire" && NS.FireNova && NS.EarthOrb) return { nova: NS.FireNova, skin: NS.FireOrb.SKIN, vx: NS.FireOrb.VX };
    if (el === "water" && NS.TideSurge && NS.EarthOrb) return { nova: NS.TideSurge, skin: NS.WaterOrb.SKIN, vx: NS.WaterOrb.VX };
    if (el === "wind" && NS.GaleBurst && NS.EarthOrb) return { nova: NS.GaleBurst, skin: NS.WindOrb.SKIN, vx: NS.WindOrb.VX };
    if (el === "light" && NS.LightDescent && NS.EarthOrb) return { nova: NS.LightDescent, skin: NS.LightOrb.SKIN, vx: NS.LightOrb.VX };
    return null;
  }
  /** 取得（第一次才建立）某元素的特效物件；kind：aoe 範圍魔法、hit 能量球命中、orb 能量球飛行 */
  P.own = function (el, kind) {
    var K = pack(el), key = el + "_" + kind, self = this; if (!K) return null;
    if (this.mine[key]) return this.mine[key];
    var o = { THREE: this.THREE, scene: this.scene, vfx: this.vfx, low: this.low };
    if (kind === "orb") {
      o.skin = K.skin;
      o.burst = function (pos, R, lv) {
        var g = self.groundAt ? self.groundAt(pos.x, pos.z, pos.y) : 0; if (g == null || pos.y - g > 2.2) g = pos.y - 0.4;   // 半空中爆開：以爆點下方為準
        self.own(el, "hit").fire({ x: pos.x, y: g, z: pos.z }, R, { preset: "orb" + lv, cast: 0 });
      };
      return (this.mine[key] = new NS.EarthOrb(o));
    }
    if (this.drape) o.groundAt = function (x, z, y) { return self.groundAt ? self.groundAt(x, z, y) : null; };   // 地面法陣貼合地形
    o.shake = function (a, d) { self.shake(a, d); }; o.dim = function (k) { self.dim(k); }; o.hitStop = function (s) { self.hs = s; };
    return (this.mine[key] = new K.nova(o));
  };
  P.special = function (el, lv) { return lv ? this.own(el, "aoe") : null; };
  P.orbFx = function (el) { return this.own(el, "orb"); };
  /** 蓄力與尾跡的配色（沒有專屬特效時回傳 null） */
  P.orbVx = function (el) { var K = pack(el); return K && K.vx; };
  /** 瞄準、蓄力時先編譯 shader，避免施放瞬間卡頓 */
  P.warm = function (el, lv, type) { var c = this.own(el, type === "orb" ? "hit" : "aoe"); if (c) c.warm(); };
  P.aoeAttach = function (e, el, lv) {
    var L = SkillLevels.info("aoe", lv); if (!L || !e) return;
    var E = this.E(el), self = this, v = this.vfx, THREE = this.THREE, R = e.R;
    var layers = [], pillars = [], fired = 0, rain = 0;
    if (L.layers >= 2) { var c2 = this.take("circle", this.mkCircle); c2.obj.position.copy(e.pos); c2.obj.position.y += 0.04; c2.scale = 0.62; c2.dir = -1; layers.push(c2); }   // 內層逆向
    if (L.layers >= 3) { var c3 = this.take("circle", this.mkCircle); c3.obj.position.copy(e.pos); c3.obj.position.y += 0.05; c3.scale = 1.14; c3.dir = 0.5; layers.push(c3); }  // 外層星芒
    if (L.domain) for (var i = 0; i < (this.low ? 4 : 6); i++) {    // 結界光柱
      var pl = this.take("pillar", this.mkPillar), a = i / (this.low ? 4 : 6) * Math.PI * 2;
      pl.obj.position.set(e.pos.x + Math.cos(a) * R * 1.05, e.pos.y, e.pos.z + Math.sin(a) * R * 1.05); pl.obj.scale.set(1, 0.01, 1);
      pl.obj.material.uniforms.uC.value.copy(this.col(E.emissive)); pillars.push(pl);
    }
    var total = e.cast + e.imp + e.fade, T = 0;
    this.fx.push({ t: 0, dur: total, step: function (k, dt) {
      T += dt;
      var ph = T < e.cast ? "cast" : T < e.cast + e.imp ? "impact" : "fade", kc = clamp01(T / e.cast), ki = clamp01((T - e.cast) / e.imp), kf = clamp01((T - e.cast - e.imp) / e.fade);
      var gather = L.domain && ph === "cast" ? 1.15 - 0.3 * kc * kc : 1;   // Lv.5：先聚能收縮
      layers.forEach(function (c) {
        c.mesh.rotation.z += dt * (ph === "cast" ? 1.1 : 0.45) * c.dir;
        c.mesh.scale.setScalar(R * c.scale * gather * (ph === "impact" ? 1 + 0.08 * Math.sin(ki * Math.PI) : 1));
        var a = ph === "cast" ? kc * 0.85 : ph === "impact" ? 1 : 1 - kf;
        self.setCircle(c, c.dir > 0 && c.scale > 1 ? E.emissive : E.primary, E.emissive, a * 0.9, ph === "impact" ? ki : 0, ph === "impact" ? 1 - ki : 0);
      });
      pillars.forEach(function (pl, j) {
        var hgt = ph === "cast" ? kc * 6 : ph === "impact" ? 6 + ki * 2 : 8 * (1 - kf);
        pl.obj.scale.set(1 + (ph === "impact" ? 0.6 * Math.sin(ki * Math.PI) : 0), Math.max(0.01, hgt), 1);
        pl.obj.material.uniforms.uO.value = ph === "fade" ? 1 - kf : 0.9; pl.obj.material.uniforms.uT.value = T + j;
      });
      if (L.domain && ph === "cast" && v && Math.random() < dt * 60) {   // 聚能：碎光從四周往中心收
        var aa = rnd(0, 6.28), dd = R * rnd(1, 1.3); v._spawn(e.pos.x + Math.cos(aa) * dd, e.pos.y + rnd(0.2, 2), e.pos.z + Math.sin(aa) * dd, -Math.cos(aa) * dd * 2, -0.3, -Math.sin(aa) * dd * 2, 0.45, 0.1, 0.02, self.col(E.emissive), self.col(E.primary), 0, 0, 1);
      }
      if (ph !== "cast" && !fired) {                               // 爆發瞬間
        fired = 1;
        self.shake(L.shake, 0.4);
        if (L.hitStop) self.hs = L.hitStop;
        if (v && L.layers >= 2) v.burst({ pos: new THREE.Vector3(e.pos.x, e.pos.y + 0.2, e.pos.z), count: self.low ? 14 : 30, speed: [2.5, 6], life: [0.5, 1], size: [0.14, 0.04], color: [E.emissive, E.primary], up: 4.5, gravity: 7, drag: 0.6, jitter: R * 0.3 });   // Lv.2：爆發更高、粒子更多
        for (var wv = 1; wv < L.waves; wv++) (function (n) {       // Lv.4／5：多波衝擊
          self.fx.push({ t: 0, dur: 0.18 * n, step: function () {}, end: function () { if (v) v.shockwave({ pos: new THREE.Vector3(e.pos.x, e.pos.y + 0.05, e.pos.z), color: n % 2 ? E.emissive : E.primary, r0: 0.3, r1: R * (1.2 + n * 0.15), dur: 0.55, opacity: 0.85 }); self.shake(L.shake * 0.6, 0.25); } });
        })(wv);
      }
      if (L.dim) self.dim(L.dim * (ph === "cast" ? kc : ph === "impact" ? 1 : 1 - kf));   // Lv.4：環境光壓暗
      if (L.domain && ph === "impact" && v) {                      // Lv.5：碎石從天而降
        rain += dt * (self.low ? 40 : 90);
        while (rain >= 1) { rain -= 1; var a2 = rnd(0, 6.28), d2 = Math.sqrt(Math.random()) * R; v._spawn(e.pos.x + Math.cos(a2) * d2, e.pos.y + rnd(4, 7), e.pos.z + Math.sin(a2) * d2, 0, -rnd(4, 7), 0, 0.9, 0.13, 0.06, self.col(0xc58a3a), self.col(E.primary), 0, 6, 1); }
      }
    }, end: function () { layers.forEach(function (c) { self.give(c); }); pillars.forEach(function (p) { self.give(p); }); if (L.dim) self.dim(0); } });
  };

  P.update = function (dt) {
    for (var key in this.mine) this.mine[key].update(dt);
    for (var i = this.fx.length - 1; i >= 0; i--) {
      var f = this.fx[i]; f.t += dt; var k = Math.min(1, f.t / f.dur);
      f.step(k, dt);
      if (k >= 1) { this.fx.splice(i, 1); f.end(); }
    }
  };
  P.dispose = function () {
    var self = this;
    this.fx.slice().forEach(function (f) { f.end(); }); this.fx = [];
    Object.keys(this.mine).forEach(function (k) { self.mine[k].dispose(); }); this.mine = {};
    this.dim(0);
    Object.keys(this.pool).forEach(function (k) { self.pool[k].forEach(function (o) { if (o.obj) { if (o.obj.parent) o.obj.parent.remove(o.obj); o.obj.traverse(function (m) { if (m.material && m.material.dispose && m.material !== self.shardMat) m.material.dispose(); if (m.geometry && k === "ribbon") m.geometry.dispose(); }); } }); self.pool[k] = []; });
    [this.ringGeo, this.shardGeo, this.pilGeo, this.shardMat].forEach(function (x) { if (x) x.dispose(); });
  };

  NS.ElementalSkillVFX = ElementalSkillVFX;
})(window);
