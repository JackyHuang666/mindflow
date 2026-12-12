/*!
 * ElementalAoEManager — 五元素導師的範圍魔法特效（技能 3，所有 MindFlow 3D 遊戲共用）
 *
 *   var aoe = new MFChar.ElementalAoEManager({ THREE, scene, vfx, low });   // vfx＝VFXManager（共用粒子）
 *   aoe.trigger("earth", 位置 Vector3, 半徑, { cast: 前搖秒數, onImpact: function (e) {…} });
 *   每幀（遊戲原本的主迴圈）：aoe.update(dt)
 *   畫面繪製前（鏡頭位置算好之後）：aoe.applyShake(camera)        ← 鏡頭震動，不會累積漂移
 *
 * 生命週期（總長約 1.5～2.5 秒）：
 *   cast 前搖聚氣（法陣浮現、能量聚集；長度＝角色動作到出手的時間）
 *   → impact 爆發擴散（傷害在這一刻結算，onImpact）
 *   → fade 消散淡出 → 物件回收到物件池（隱藏，下次重用）
 *
 * 純程式生成：法陣用 Canvas 畫成貼圖（只畫一次、各元素共用），岩柱用低面數 Cone，粒子用 VFXManager 的共用 Points。
 * 效能：每個元素最多同時 2 組（物件池），單次粒子約 150 顆；dispose() 釋放全部 Geometry／Material／Texture。
 *
 * 目前：地元素「大地脈動」完整版（樣品）；水、火、風、光先用基本版（元素色法陣＋衝擊波），確認樣品風格後再做專屬特效。
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {};

  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function easeOutBack(k) { var c = 1.9; k -= 1; return 1 + (c + 1) * k * k * k + c * k * k; }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  /* ---------- 共用：法陣貼圖（Canvas，白色線條，顏色由 shader 決定） ---------- */
  function circleTexture(THREE) {
    var S = 512, c = w.document.createElement("canvas"); c.width = c.height = S;
    var g = c.getContext("2d"), C = S / 2;
    g.translate(C, C); g.strokeStyle = "#fff"; g.fillStyle = "#fff"; g.lineCap = "round";
    function ring(r, lw, a) { g.globalAlpha = a; g.lineWidth = lw; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); }
    ring(250, 6, 1); ring(238, 2, 0.8); ring(196, 3, 0.9); ring(120, 3, 0.9); ring(60, 2, 0.8);
    // 外圈刻度
    g.globalAlpha = 0.9; g.lineWidth = 3;
    for (var i = 0; i < 48; i++) { var a = i / 48 * Math.PI * 2, l = i % 4 ? 8 : 18; g.beginPath(); g.moveTo(Math.cos(a) * 238, Math.sin(a) * 238); g.lineTo(Math.cos(a) * (238 - l), Math.sin(a) * (238 - l)); g.stroke(); }
    // 兩個交錯的六角星（幾何法陣）
    function poly(n, r, rot, lw, a, step) {
      g.globalAlpha = a; g.lineWidth = lw; g.beginPath();
      for (var k = 0; k <= n; k++) { var t = rot + (k * step % n) / n * Math.PI * 2, x = Math.cos(t) * r, y = Math.sin(t) * r; if (k) g.lineTo(x, y); else g.moveTo(x, y); }
      g.stroke();
    }
    poly(6, 196, -Math.PI / 2, 4, 0.95, 2); poly(6, 196, -Math.PI / 2 + Math.PI / 6, 2.5, 0.6, 2); poly(6, 120, 0, 3, 0.9, 1);
    // 符文點（六角星頂點的小圓）
    for (var j = 0; j < 6; j++) { var b = -Math.PI / 2 + j / 6 * Math.PI * 2; g.globalAlpha = 1; g.beginPath(); g.arc(Math.cos(b) * 217, Math.sin(b) * 217, 9, 0, Math.PI * 2); g.fill(); }
    // 中心
    g.globalAlpha = 0.9; g.beginPath(); g.arc(0, 0, 18, 0, Math.PI * 2); g.fill();
    var t = new THREE.CanvasTexture(c); t.anisotropy = 4;
    return t;
  }
  // 法陣 shader：貼圖線條 × 顏色；uRing＝擴散波紋的半徑（0～1），在波紋處加亮
  var CVS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  var CFS = "uniform sampler2D uTex; uniform vec3 uColor; uniform vec3 uHot; uniform float uAlpha; uniform float uRing; uniform float uRingA; varying vec2 vUv;" +
    "void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p); if (r > 1.0) discard;" +
    " float line = texture2D(uTex, vUv).r;" +
    " float band = uRingA * exp(-pow((r - uRing) * 9.0, 2.0));" +                 // 擴散波紋
    " float fill = 0.22 * smoothstep(1.05, 0.2, r);" +                            // 法陣內的淡淡底色
    " vec3 col = mix(uColor, uHot, clamp(line * 0.5 + band, 0.0, 1.0));" +
    " float a = clamp(line * 1.1 + band * 0.95 + fill, 0.0, 1.0) * uAlpha; if (a < 0.01) discard;" +
    " gl_FragColor = vec4(col, a); }";

  function ElementalAoEManager(o) {
    this.THREE = o.THREE; this.scene = o.scene; this.vfx = o.vfx; this.low = !!o.low;
    this.active = []; this.pools = {}; this.shared = {};
    this.shakeT = 0; this.shakeDur = 0; this.shakeAmp = 0;
    this.cap = 2;                                             // 每個元素同時最多 2 組
  }
  var P = ElementalAoEManager.prototype;

  P.tex = function () { return this.shared.tex || (this.shared.tex = circleTexture(this.THREE)); };
  P.planeGeo = function () { return this.shared.plane || (this.shared.plane = new this.THREE.PlaneGeometry(2, 2)); };
  P.circleMat = function (color, hot) {
    var THREE = this.THREE;
    return new THREE.ShaderMaterial({ vertexShader: CVS, fragmentShader: CFS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTex: { value: this.tex() }, uColor: { value: new THREE.Color(color) }, uHot: { value: new THREE.Color(hot || 0xffffff) }, uAlpha: { value: 0 }, uRing: { value: 0 }, uRingA: { value: 0 } } });
  };
  /** 範圍預覽圈用的顏色（和該元素範圍魔法的主色一致） */
  P.colorOf = function (element) { var B = BUILDERS[element]; return B && B.color != null ? B.color : (ELEM[element] || [0xffffff])[0]; };
  P.shake = function (amp, dur) { if (amp > this.shakeAmp * (this.shakeT / (this.shakeDur || 1))) { this.shakeAmp = amp; this.shakeDur = this.shakeT = dur; } };
  /** 畫面繪製前呼叫：在宿主算好的鏡頭位置上加一點隨機偏移（下一幀宿主會重算位置，所以不會漂移） */
  P.applyShake = function (camera) {
    if (this.shakeT <= 0 || !camera) return;
    var k = this.shakeT / this.shakeDur, a = this.shakeAmp * k * k;
    camera.position.x += rnd(-a, a); camera.position.y += rnd(-a, a) * 0.7; camera.position.z += rnd(-a, a);
  };

  /** 統一觸發介面 */
  P.trigger = function (element, pos, radius, opt) {
    opt = opt || {};
    var B = BUILDERS[element] && BUILDERS[element].ready !== false ? BUILDERS[element] : BUILDERS.generic;
    var key = B === BUILDERS.generic ? "generic" : element;
    var pool = this.pools[key] || (this.pools[key] = []);
    var inst = pool.filter(function (x) { return !x.used; })[0];
    if (!inst) {
      if (pool.length >= this.cap) { inst = this.active.filter(function (e) { return e.key === key; })[0]; if (inst) this.finish(inst); inst = pool.filter(function (x) { return !x.used; })[0]; }
      else { inst = B.create(this, element); pool.push(inst); }
    }
    if (!inst) return null;
    inst.used = true;
    var e = { key: key, element: element, B: B, inst: inst, pos: pos.clone(), R: radius || 2, t: 0,
      cast: Math.max(0.25, opt.cast == null ? 0.5 : opt.cast), imp: B.impact || 0.9, fade: B.fade || 0.6, onImpact: opt.onImpact, hit: false, color: opt.color, glow: opt.glow };
    B.start(this, e);
    this.active.push(e);
    return e;
  };
  P.finish = function (e) {
    e.B.end(this, e); e.inst.used = false;
    var i = this.active.indexOf(e); if (i >= 0) this.active.splice(i, 1);
  };
  P.update = function (dt) {
    if (this.shakeT > 0) this.shakeT = Math.max(0, this.shakeT - dt);
    for (var i = this.active.length - 1; i >= 0; i--) {
      var e = this.active[i]; e.t += dt;
      var t = e.t, ph, k;
      if (t < e.cast) { ph = "cast"; k = t / e.cast; }
      else if (t < e.cast + e.imp) { ph = "impact"; k = (t - e.cast) / e.imp; }
      else { ph = "fade"; k = (t - e.cast - e.imp) / e.fade; }
      if (ph !== "cast" && !e.hit) { e.hit = true; e.B.impactStart(this, e); if (e.onImpact) e.onImpact(e); }
      e.B.step(this, e, ph, clamp01(k), dt);
      if (ph === "fade" && k >= 1) this.finish(e);
    }
  };
  P.stats = function () {
    var self = this, n = 0; Object.keys(this.pools).forEach(function (k) { n += self.pools[k].length; });
    return { active: this.active.length, pooled: n };
  };
  P.dispose = function () {
    var self = this;
    this.active.slice().forEach(function (e) { self.finish(e); });
    Object.keys(this.pools).forEach(function (k) { self.pools[k].forEach(function (inst) { BUILDERS[k].dispose(self, inst); }); });
    this.pools = {};
    if (this.shared.tex) this.shared.tex.dispose();
    Object.keys(this.shared).forEach(function (k) { var s = self.shared[k]; if (s && s.dispose && k !== "tex") s.dispose(); });
    this.shared = {};
  };

  /* =====================================================================
   * 元素特效
   *   create(mgr, element) → 物件池的一組物件（只建一次）
   *   start／impactStart／step(ph, k)／end／dispose
   * ===================================================================== */
  var BUILDERS = {};

  /* ---------- 地元素：大地脈動・岩晶震盪（Terra Resonance）---------- */
  var AMBER = 0xc27a12, AMBER_HOT = 0xffcf6a, AMBER_DEEP = 0x7a4410;   // 琥珀／金棕（白天草地上要夠深才看得清楚）
  BUILDERS.earth = {
    impact: 0.85, fade: 0.55, color: AMBER,
    create: function (m) {
      var THREE = m.THREE, grp = new THREE.Group(); grp.visible = false; grp.name = "AoE_earth";
      var circle = new THREE.Mesh(m.planeGeo(), m.circleMat(AMBER, AMBER_HOT)); circle.rotation.x = -Math.PI / 2; circle.renderOrder = 15; grp.add(circle);
      // 岩晶柱：低面數五角錐（半透明琥珀色、平面著色）
      var geo = m.shared.rock || (m.shared.rock = (function () { var g = new THREE.ConeGeometry(0.2, 1, 5, 1); g.translate(0, 0.5, 0); return g; })());
      var mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0xc9801e).convertSRGBToLinear(), emissive: new THREE.Color(0x9a520a).convertSRGBToLinear(), emissiveIntensity: 0.6,
        roughness: 0.3, metalness: 0.08, flatShading: true, transparent: true, opacity: 0.84, depthWrite: true });
      var rings = m.low ? [[0, 1], [0.45, 5], [0.8, 8]] : [[0, 1], [0.42, 7], [0.78, 12]], rocks = [];   // 半徑 4.4：中心 1＋內圈 7＋外圈 12（手機 1＋5＋8）
      rings.forEach(function (rg) {
        for (var i = 0; i < rg[1]; i++) {
          var mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; grp.add(mesh);
          rocks.push({ mesh: mesh, rr: rg[0], ang: (i + (rg[0] > 0.6 ? 0.5 : 0)) / rg[1] * Math.PI * 2 });
        }
      });
      m.scene.add(grp);
      return { grp: grp, circle: circle, rocks: rocks, mat: mat };
    },
    start: function (m, e) {
      var I = e.inst, R = e.R;
      I.grp.position.copy(e.pos); I.grp.position.y += 0.02; I.grp.visible = true;
      I.circle.scale.setScalar(R); I.circle.rotation.z = 0;
      var u = I.circle.material.uniforms; u.uAlpha.value = 0; u.uRing.value = 0; u.uRingA.value = 0;
      I.mat.opacity = 0.84;
      I.rocks.forEach(function (r) {   // 每根岩柱的位置、高度、外傾角度、出現時間（由中心往外）
        var jit = r.rr > 0 ? rnd(-0.18, 0.18) : 0, a = r.ang + jit, d = r.rr * R * rnd(0.9, 1.05);
        r.x = Math.cos(a) * d; r.z = Math.sin(a) * d;
        r.h = (r.rr === 0 ? 1.35 : r.rr < 0.6 ? rnd(0.75, 1.05) : rnd(0.5, 0.8)) * Math.min(1.3, 0.55 + R * 0.25);
        r.w = (r.rr === 0 ? 1.5 : rnd(0.85, 1.2)) * Math.min(1.25, 0.6 + R * 0.2);
        r.delay = r.rr * 0.28 + rnd(0, 0.05); r.up = false;
        var tilt = r.rr === 0 ? 0 : rnd(0.18, 0.38);
        r.mesh.position.set(r.x, 0, r.z); r.mesh.rotation.set(0, rnd(0, Math.PI * 2), 0);
        r.mesh.rotateOnWorldAxis(new m.THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), -tilt);   // 往外傾
        r.mesh.scale.set(r.w, 0.001, r.w); r.mesh.visible = false;
      });
      e.acc = 0;
    },
    impactStart: function (m, e) {
      var v = m.vfx, p = e.pos.clone(); p.y += 0.05;
      m.shake(0.09, 0.32);
      if (v) {
        v.shockwave({ pos: p, color: AMBER, r0: 0.2, r1: e.R * 1.15, dur: 0.5, opacity: 0.85 });
        v.burst({ pos: p.clone().setY(p.y + 0.2), count: 36, speed: [2, 4.5], life: [0.6, 1.1], size: [0.13, 0.05], color: [0xc58a3a, 0x6a4a2a], up: 3, gravity: 9, drag: 0.6, jitter: 0.25 });   // 中心碎石
        v.burst({ pos: p.clone().setY(p.y + 0.15), count: 18, speed: [0.4, 1.2], life: [0.8, 1.4], size: [0.35, 0.6], color: [0xd8b88a, 0x9a8a72], up: 0.6, drag: 1.2, alpha: 0.45, jitter: e.R * 0.4 });   // 塵土
      }
    },
    step: function (m, e, ph, k, dt) {
      var I = e.inst, u = I.circle.material.uniforms, R = e.R, v = m.vfx;
      I.circle.rotation.z += dt * (ph === "cast" ? 0.9 : 0.35);
      if (ph === "cast") {
        u.uAlpha.value = k * 0.85;
        I.circle.scale.setScalar(R * (0.75 + 0.25 * k));
        e.acc += dt * 40;                                     // 前搖：碎光從法陣邊緣往中心聚集
        while (e.acc >= 1 && v) { e.acc -= 1; var a = rnd(0, Math.PI * 2), d = R * rnd(0.6, 1); v._spawn(e.pos.x + Math.cos(a) * d, e.pos.y + 0.1, e.pos.z + Math.sin(a) * d, -Math.cos(a) * d * 1.6, rnd(0.3, 1), -Math.sin(a) * d * 1.6, 0.55, 0.1, 0.03, m.c1 || (m.c1 = new m.THREE.Color(AMBER_HOT)), m.c2 || (m.c2 = new m.THREE.Color(AMBER)), 0, 0, 1); }
      } else if (ph === "impact") {
        var tt = k * e.imp;
        u.uAlpha.value = 1; I.circle.scale.setScalar(R);
        u.uRing.value = Math.min(1.1, tt / 0.5); u.uRingA.value = tt < 0.5 ? 1 : Math.max(0, 1 - (tt - 0.5) / 0.3);
        I.rocks.forEach(function (r) {                         // 岩柱依序竄出（彈出效果），出現時噴碎石
          var lt = tt - r.delay; if (lt < 0) return;
          if (!r.up) {
            r.up = true; r.mesh.visible = true;
            if (v) v.burst({ pos: new m.THREE.Vector3(e.pos.x + r.x, e.pos.y + 0.1, e.pos.z + r.z), count: r.rr === 0 ? 12 : 7, speed: [1.2, 3], life: [0.5, 0.9], size: [0.1, 0.04], color: [0xd09a4a, 0x5a3a1a], up: 2.6, gravity: 9, drag: 0.5, jitter: 0.12 });
          }
          var s = easeOutBack(clamp01(lt / 0.2));
          r.mesh.scale.set(r.w, Math.max(0.001, r.h * s), r.w);
        });
      } else {
        u.uAlpha.value = 1 - k; u.uRingA.value = 0;
        I.mat.opacity = 0.84 * (1 - k);
        I.rocks.forEach(function (r) { r.mesh.position.y = -r.h * 0.6 * k * k; });   // 岩柱沉回地面
      }
    },
    end: function (m, e) { e.inst.grp.visible = false; e.inst.rocks.forEach(function (r) { r.mesh.position.y = 0; }); },
    dispose: function (m, inst) { m.scene.remove(inst.grp); inst.circle.material.dispose(); inst.mat.dispose(); }
  };

  /* ---------- 基本版（水、火、風、光的專屬特效完成前）：元素色法陣＋衝擊波＋粒子 ---------- */
  var ELEM = { water: [0x2f8fe0, 0xbfe6ff], fire: [0xff6a14, 0xffe08a], wind: [0x3fc9b0, 0xe8fffb], light: [0xf0c64a, 0xffffff] };
  BUILDERS.generic = {
    impact: 0.8, fade: 0.6,
    create: function (m) {
      var THREE = m.THREE, grp = new THREE.Group(); grp.visible = false;
      var circle = new THREE.Mesh(m.planeGeo(), m.circleMat(0xffffff, 0xffffff)); circle.rotation.x = -Math.PI / 2; circle.renderOrder = 15; grp.add(circle);
      m.scene.add(grp);
      return { grp: grp, circle: circle };
    },
    start: function (m, e) {
      var I = e.inst, c = ELEM[e.element] || [e.color || 0xffffff, e.glow || 0xffffff], u = I.circle.material.uniforms;
      e.c = c; u.uColor.value.set(c[0]); u.uHot.value.set(c[1]); u.uAlpha.value = 0; u.uRing.value = 0; u.uRingA.value = 0;
      I.grp.position.copy(e.pos); I.grp.position.y += 0.02; I.grp.visible = true; I.circle.scale.setScalar(e.R);
    },
    impactStart: function (m, e) {
      var v = m.vfx, p = e.pos.clone(); p.y += 0.05; if (!v) return;
      v.shockwave({ pos: p, color: e.c[0], r0: 0.2, r1: e.R * 1.1, dur: 0.5, opacity: 0.85 });
      v.flash({ pos: p.clone().setY(p.y + 0.4), color: e.c[1], r0: 0.2, r1: e.R * 0.6, dur: 0.35 });
      v.burst({ pos: p.clone().setY(p.y + 0.3), count: 60, speed: [1, 3], life: [0.6, 1.1], size: [0.14, 0.03], color: [e.c[1], e.c[0]], up: 1.6, drag: 1.2, jitter: e.R * 0.5 });
    },
    step: function (m, e, ph, k, dt) {
      var u = e.inst.circle.material.uniforms; e.inst.circle.rotation.z += dt * 0.6;
      if (ph === "cast") u.uAlpha.value = k * 0.85;
      else if (ph === "impact") { u.uAlpha.value = 1; u.uRing.value = Math.min(1.1, k * 1.6); u.uRingA.value = 1 - k; }
      else { u.uAlpha.value = 1 - k; u.uRingA.value = 0; }
    },
    end: function (m, e) { e.inst.grp.visible = false; },
    dispose: function (m, inst) { m.scene.remove(inst.grp); inst.circle.material.dispose(); }
  };
  ["water", "fire", "wind", "light"].forEach(function (k) { BUILDERS[k] = { ready: false }; });   // 專屬特效待確認後製作（先用基本版）

  NS.ElementalAoEManager = ElementalAoEManager;
  NS.ElementalAoEManager.BUILDERS = BUILDERS;
})(window);
