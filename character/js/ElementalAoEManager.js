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
 * 五元素專屬特效：地「大地脈動」、水「潮汐漩渦」、火「烈焰新星」、風「疾風領域」、光「聖光審判」；設定檔出現其他元素時用基本版。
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
      cast: Math.max(0.25, opt.cast == null ? 0.5 : opt.cast), imp: B.impact || 0.9, fade: B.fade || 0.6, onImpact: opt.onImpact, hit: false, color: opt.color, glow: opt.glow, lv: opt.lv || 0 };   // lv：技能等級（0＝不分等級，原本的樣子）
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
      var rings = m.low ? [[0, 1], [0.45, 5], [0.8, 8], [0.95, 6, 4]] : [[0, 1], [0.42, 7], [0.78, 12], [0.95, 10, 4]], rocks = [];   // 半徑 4.4：中心 1＋內圈 7＋外圈 12（手機 1＋5＋8）；第 4 圈只有技能 Lv.4 以上才出現
      rings.forEach(function (rg) {
        for (var i = 0; i < rg[1]; i++) {
          var mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; grp.add(mesh);
          rocks.push({ mesh: mesh, rr: rg[0], minLv: rg[2] || 0, ang: (i + (rg[0] > 0.6 ? 0.5 : 0)) / rg[1] * Math.PI * 2 });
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
      I.mat.emissiveIntensity = e.lv >= 4 ? 1.35 : 0.6;                // 技能 Lv.4 以上：岩刺帶發光邊緣
      I.rocks.forEach(function (r) {   // 每根岩柱的位置、高度、外傾角度、出現時間（由中心往外）
        r.off = e.lv ? (e.lv < 3 || r.minLv > e.lv) : r.minLv > 0;     // 技能等級：Lv.1／2 沒有岩刺，第 4 圈 Lv.4 以上才有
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
          var lt = tt - r.delay; if (lt < 0 || r.off) return;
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

  /* ---------- 共用工具（水、火、風、光） ---------- */
  var ELEM = { water: [0x1f6fd0, 0xbff4ff], fire: [0xff6a14, 0xffe08a], wind: [0x2fbfa6, 0xeefffb], light: [0xf0c64a, 0xffffff] };
  function col(m, hex) { var c = m._cc || (m._cc = {}); return c[hex] || (c[hex] = new m.THREE.Color(hex)); }
  // 沿管子流動的光帶：uv.x 沿著長度。uHead＝顯示到多長（0～1，做「長出來」的效果）
  var TVS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  var TFS = "uniform vec3 uA; uniform vec3 uB; uniform float uTime; uniform float uAlpha; uniform float uSpeed; uniform float uRep; uniform float uHead; varying vec2 vUv;" +
    "void main(){ float s = fract(vUv.x * uRep - uTime * uSpeed);" +
    " float streak = smoothstep(0.0, 0.35, s) * (1.0 - smoothstep(0.55, 1.0, s));" +
    " float ends = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.85, vUv.x);" +
    " float grow = 1.0 - smoothstep(uHead - 0.06, uHead, vUv.x);" +
    " vec3 c = mix(uB, uA, streak); float a = (0.3 + 0.7 * streak) * ends * grow * uAlpha; if (a < 0.01) discard;" +
    " gl_FragColor = vec4(c, a); }";
  function flowMat(m, a, b, rep, speed, blend) {
    var THREE = m.THREE;
    return new THREE.ShaderMaterial({ vertexShader: TVS, fragmentShader: TFS, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: blend || THREE.NormalBlending,
      uniforms: { uA: { value: new THREE.Color(a) }, uB: { value: new THREE.Color(b) }, uTime: { value: 0 }, uAlpha: { value: 0 }, uSpeed: { value: speed || 1 }, uRep: { value: rep || 3 }, uHead: { value: 1 } } });
  }
  // 單位大小的螺旋曲線（半徑 1、往上 h 公尺、轉 turns 圈），mesh 用 scale(R, 1, R) 放大
  function helixGeo(m, key, r0, r1, h, turns, rad, seg) {
    var sh = m.shared; if (sh[key]) return sh[key];
    var THREE = m.THREE, pts = [], n = 48;
    for (var i = 0; i <= n; i++) { var t = i / n, a = t * turns * Math.PI * 2, r = r0 + (r1 - r0) * t; pts.push(new THREE.Vector3(Math.cos(a) * r, t * h, Math.sin(a) * r)); }
    return (sh[key] = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg || 80, rad, 5, false));
  }
  // 單位大小的弧線（風刃）：半徑 1、角度 0～arc、高度 y0→y1
  function arcGeo(m, key, arc, y0, y1, rad) {
    var sh = m.shared; if (sh[key]) return sh[key];
    var THREE = m.THREE, pts = [], n = 24;
    for (var i = 0; i <= n; i++) { var t = i / n, a = t * arc; pts.push(new THREE.Vector3(Math.cos(a), y0 + (y1 - y0) * t, Math.sin(a))); }
    return (sh[key] = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, rad, 5, false));
  }
  // 地面圓盤 shader 的共用頂點
  var DVS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  function discMat(m, fs, uniforms, blend) {
    var THREE = m.THREE;
    return new THREE.ShaderMaterial({ vertexShader: DVS, fragmentShader: fs, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: blend || THREE.NormalBlending, uniforms: uniforms });
  }
  function emit(m, e, rate, dt, fn) { e.acc = (e.acc || 0) + dt * rate * (m.low ? 0.5 : 1); while (e.acc >= 1) { e.acc -= 1; fn(); } }

  /* ---------- 水元素：潮汐漩渦・淨化波濤（Tidal Vortex）---------- */
  var WATER_FS = "uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uFoam; uniform float uTime; uniform float uAlpha; uniform float uSwirl; varying vec2 vUv;" +
    "void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p); if (r > 1.0) discard; float a = atan(p.y, p.x);" +
    " float sw = a + r * 5.0 * uSwirl - uTime * 2.4;" +                                       // 旋轉水流
    " float b1 = 0.5 + 0.5 * sin(sw * 5.0); float b2 = 0.5 + 0.5 * sin(sw * 9.0 + r * 18.0 - uTime * 3.0);" +
    " vec3 c = mix(uDeep, uShallow, clamp(0.25 + 0.45 * b1 * b2 + 0.3 * (1.0 - r), 0.0, 1.0));" +
    " float foam = smoothstep(0.86, 0.96, r) * (1.0 - smoothstep(0.97, 1.0, r)) + 0.35 * smoothstep(0.82, 1.0, b2) * r;" +  // 邊緣白色浪花
    " c = mix(c, uFoam, clamp(foam, 0.0, 1.0));" +
    " float al = (0.45 + 0.3 * b1) * smoothstep(1.0, 0.88, r) + foam * 0.8; gl_FragColor = vec4(c, clamp(al, 0.0, 1.0) * uAlpha); }";
  BUILDERS.water = {
    impact: 1.0, fade: 0.6, color: 0x2a8ae0,
    create: function (m) {
      var THREE = m.THREE, grp = new THREE.Group(); grp.visible = false; grp.name = "AoE_water";
      var disc = new THREE.Mesh(m.planeGeo(), discMat(m, WATER_FS, { uDeep: { value: new THREE.Color(0x0b3a8a) }, uShallow: { value: new THREE.Color(0x38d6d0) }, uFoam: { value: new THREE.Color(0xffffff) }, uTime: { value: 0 }, uAlpha: { value: 0 }, uSwirl: { value: 1 } }));
      disc.rotation.x = -Math.PI / 2; disc.renderOrder = 15; grp.add(disc);
      var circle = new THREE.Mesh(m.planeGeo(), m.circleMat(0x1f6fd0, 0xbff4ff)); circle.rotation.x = -Math.PI / 2; circle.renderOrder = 16; circle.position.y = 0.01; grp.add(circle);
      var ribbons = [];                                         // 3 條螺旋上升的水流光帶
      for (var i = 0; i < 3; i++) {
        var mesh = new THREE.Mesh(helixGeo(m, "wHelix" + i, 0.62 - i * 0.12, 0.28 - i * 0.05, 2.6 + i * 0.4, 1.6, 0.018, 90), flowMat(m, 0xdfffff, 0x2aa8ff, 4, 1.4));
        mesh.rotation.y = i / 3 * Math.PI * 2; mesh.renderOrder = 17; grp.add(mesh); ribbons.push(mesh);
      }
      m.scene.add(grp);
      return { grp: grp, disc: disc, circle: circle, ribbons: ribbons };
    },
    start: function (m, e) {
      var I = e.inst; I.grp.position.copy(e.pos); I.grp.position.y += 0.02; I.grp.visible = true; I.grp.rotation.y = 0;
      I.disc.scale.setScalar(e.R); I.circle.scale.setScalar(e.R);
      I.disc.material.uniforms.uAlpha.value = 0; I.circle.material.uniforms.uAlpha.value = 0;
      I.ribbons.forEach(function (r) { r.scale.set(e.R, 1, e.R); r.material.uniforms.uAlpha.value = 0; r.material.uniforms.uHead.value = 0; });
      e.acc = 0;
    },
    impactStart: function (m, e) {
      var v = m.vfx, p = e.pos.clone(); p.y += 0.06; m.shake(0.04, 0.25); if (!v) return;
      v.shockwave({ pos: p, color: 0xe8ffff, r0: e.R * 0.3, r1: e.R * 1.08, dur: 0.6, opacity: 0.9 });   // 浪花圈
      v.burst({ pos: p.clone().setY(p.y + 0.2), count: 40, speed: [1.5, 3.5], life: [0.5, 0.9], size: [0.12, 0.04], color: [0xffffff, 0x4ab8ff], up: 3, gravity: 7, drag: 0.6, jitter: e.R * 0.3 });   // 水花
    },
    step: function (m, e, ph, k, dt) {
      var I = e.inst, du = I.disc.material.uniforms, cu = I.circle.material.uniforms, T = e.t, R = e.R, v = m.vfx;
      du.uTime.value = T; I.circle.rotation.z -= dt * 0.8; I.grp.rotation.y += dt * (ph === "impact" ? 1.6 : 0.6);
      I.ribbons.forEach(function (r) { r.material.uniforms.uTime.value = T; });
      if (ph === "cast") { du.uAlpha.value = k * 0.7; cu.uAlpha.value = k * 0.8; du.uSwirl.value = 0.4 + k; }
      else if (ph === "impact") {
        du.uAlpha.value = 0.85; cu.uAlpha.value = 0.9 - k * 0.4; du.uSwirl.value = 1.4;
        I.ribbons.forEach(function (r, i) { var h = clamp01(k * 2.4 - i * 0.15); r.material.uniforms.uHead.value = h; r.material.uniforms.uAlpha.value = 0.9; });
        if (v) emit(m, e, 160, dt, function () {                // 發光水珠氣泡：從範圍內往上冒
          var a = rnd(0, Math.PI * 2), d = Math.sqrt(Math.random()) * R * 0.9;
          v._spawn(e.pos.x + Math.cos(a) * d, e.pos.y + 0.1, e.pos.z + Math.sin(a) * d, rnd(-0.2, 0.2), rnd(0.8, 2), rnd(-0.2, 0.2), rnd(0.8, 1.3), rnd(0.12, 0.22), 0.05, col(m, 0xeaffff), col(m, 0x2a9cff), 0.3, -0.4, 0.95);
        });
      } else {
        du.uAlpha.value = 0.85 * (1 - k); cu.uAlpha.value = 0.5 * (1 - k);
        I.ribbons.forEach(function (r) { r.material.uniforms.uAlpha.value = 0.9 * (1 - k); });
      }
    },
    end: function (m, e) { e.inst.grp.visible = false; },
    dispose: function (m, inst) { m.scene.remove(inst.grp); inst.disc.material.dispose(); inst.circle.material.dispose(); inst.ribbons.forEach(function (r) { r.material.dispose(); }); }
  };

  /* ---------- 火元素：烈焰新星・焚天火環（Solar Flare Nova）---------- */
  var FIRE_RING_FS = "uniform vec3 uRed; uniform vec3 uYellow; uniform float uTime; uniform float uAlpha; uniform float uR; uniform float uScorch; varying vec2 vUv;" +
    "void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p); if (r > 1.0) discard; float a = atan(p.y, p.x);" +
    " float n = 0.5 + 0.5 * sin(a * 13.0 + uTime * 9.0) * sin(a * 7.0 - uTime * 6.0 + r * 9.0);" +
    " float w = 0.07 + 0.07 * n;" +
    " float ring = smoothstep(uR - w - 0.1, uR - w * 0.3, r) * (1.0 - smoothstep(uR, uR + 0.025, r));" +   // 貼地擴散的火焰環
    " float inner = (1.0 - smoothstep(0.0, max(uR, 0.01), r)) * 0.35 * uScorch;" +                       // 環內燒灼的光
    " vec3 c = mix(uRed, uYellow, clamp(smoothstep(uR - w - 0.1, uR, r) * (0.5 + n * 0.6), 0.0, 1.0));" +
    " float al = clamp(ring * (0.7 + 0.5 * n) + inner, 0.0, 1.0) * uAlpha; if (al < 0.01) discard; gl_FragColor = vec4(c, al); }";
  var FIRE_WALL_FS = "uniform vec3 uRed; uniform vec3 uYellow; uniform float uTime; uniform float uAlpha; varying vec2 vUv;" +
    "void main(){ float n = 0.5 + 0.5 * sin(vUv.x * 80.0 + uTime * 11.0) * sin(vUv.x * 37.0 - uTime * 7.0);" +
    " float h = vUv.y; float flame = (1.0 - smoothstep(0.15 + 0.6 * n, 0.95, h));" +              // 參差的火舌
    " vec3 c = mix(uYellow, uRed, smoothstep(0.0, 0.8, h)); float al = flame * (1.0 - h * 0.6) * uAlpha; if (al < 0.01) discard; gl_FragColor = vec4(c, al); }";
  var CORE_FS = "uniform vec3 uCore; uniform vec3 uEdge; uniform float uAlpha; varying vec3 vN; varying vec3 vV;" +
    "void main(){ float f = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0); vec3 c = mix(uEdge, uCore, pow(f, 1.4)); gl_FragColor = vec4(c, pow(f, 0.9) * uAlpha); }";
  var CORE_VS = "varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }";
  BUILDERS.fire = {
    impact: 0.8, fade: 0.6, color: 0xff6a14,
    create: function (m) {
      var THREE = m.THREE, grp = new THREE.Group(); grp.visible = false; grp.name = "AoE_fire";
      var circle = new THREE.Mesh(m.planeGeo(), m.circleMat(0xe8400a, 0xffd36b)); circle.rotation.x = -Math.PI / 2; circle.renderOrder = 15; grp.add(circle);
      // 火環、火牆用一般混合（白天草地上加法混合會被洗成白色），核心光球才用加法混合發光
      var ring = new THREE.Mesh(m.planeGeo(), discMat(m, FIRE_RING_FS, { uRed: { value: new THREE.Color(0xd2280a) }, uYellow: { value: new THREE.Color(0xffb52a) }, uTime: { value: 0 }, uAlpha: { value: 0 }, uR: { value: 0 }, uScorch: { value: 0 } }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; ring.renderOrder = 16; grp.add(ring);
      var wallGeo = m.shared.fireWall || (m.shared.fireWall = new THREE.CylinderGeometry(1, 1, 1, 64, 1, true).translate(0, 0.5, 0));
      var wall = new THREE.Mesh(wallGeo, discMat(m, FIRE_WALL_FS, { uRed: { value: new THREE.Color(0xc8240a) }, uYellow: { value: new THREE.Color(0xffa820) }, uTime: { value: 0 }, uAlpha: { value: 0 } }));
      wall.renderOrder = 17; grp.add(wall);
      var core = new THREE.Mesh(m.shared.coreGeo || (m.shared.coreGeo = new THREE.SphereGeometry(1, 20, 14)), new THREE.ShaderMaterial({ vertexShader: CORE_VS, fragmentShader: CORE_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uCore: { value: new THREE.Color(0xffd27a) }, uEdge: { value: new THREE.Color(0xe8500a) }, uAlpha: { value: 0 } } }));
      core.renderOrder = 18; grp.add(core);
      m.scene.add(grp);
      return { grp: grp, circle: circle, ring: ring, wall: wall, core: core };
    },
    start: function (m, e) {
      var I = e.inst; I.grp.position.copy(e.pos); I.grp.position.y += 0.02; I.grp.visible = true;
      I.circle.scale.setScalar(e.R); I.ring.scale.setScalar(e.R);
      I.circle.material.uniforms.uAlpha.value = 0; I.ring.material.uniforms.uAlpha.value = 0; I.wall.material.uniforms.uAlpha.value = 0; I.core.material.uniforms.uAlpha.value = 0;
      I.wall.visible = false; I.core.position.set(0, 0.9, 0); I.core.scale.setScalar(0.05); e.acc = 0;
    },
    impactStart: function (m, e) {
      var v = m.vfx, p = e.pos.clone(); m.shake(0.075, 0.3); if (!v) return;
      v.burst({ pos: p.clone().setY(p.y + 0.9), count: 50, speed: [3, 7], life: [0.35, 0.7], size: [0.18, 0.04], color: [0xffe08a, 0xe8300a], up: 1, drag: 2.2, jitter: 0.2 });   // 爆發火花
      v.shockwave({ pos: p.clone().setY(p.y + 0.9), color: 0xffb040, r0: 0.3, r1: e.R * 0.55, dur: 0.35, opacity: 0.7, flat: false, faceCam: true });
    },
    step: function (m, e, ph, k, dt) {
      var I = e.inst, T = e.t, R = e.R, v = m.vfx, cu = I.circle.material.uniforms, ru = I.ring.material.uniforms, wu = I.wall.material.uniforms, ku = I.core.material.uniforms;
      ru.uTime.value = wu.uTime.value = T; I.circle.rotation.z += dt * 0.7;
      if (ph === "cast") {                                       // 前搖：法陣浮現、核心慢慢聚集
        cu.uAlpha.value = k * 0.8; ku.uAlpha.value = k * 0.8; I.core.scale.setScalar(0.08 + 0.3 * k * k);
        if (v) emit(m, e, 30, dt, function () { var a = rnd(0, Math.PI * 2), d = R * rnd(0.5, 0.9); v._spawn(e.pos.x + Math.cos(a) * d, e.pos.y + 0.1, e.pos.z + Math.sin(a) * d, -Math.cos(a) * d * 1.5, 1.4, -Math.sin(a) * d * 1.5, 0.6, 0.12, 0.04, col(m, 0xffd36b), col(m, 0xff5a14), 0, 0, 1); });
      } else if (ph === "impact") {
        var tt = k * e.imp, ex = clamp01(tt / 0.45), ee = 1 - Math.pow(1 - ex, 3);
        I.core.scale.setScalar(0.35 + 0.55 * Math.sin(Math.min(1, tt / 0.3) * Math.PI * 0.5) * (1 - clamp01((tt - 0.3) / 0.4)));   // 核心爆閃（金橘高溫光球）
        ku.uAlpha.value = 0.85 * (1 - clamp01((tt - 0.25) / 0.45));
        ru.uR.value = 0.08 + 0.92 * ee; ru.uAlpha.value = 1; ru.uScorch.value = 1 - ex * 0.5;   // 火環急速擴張
        I.wall.visible = true; I.wall.scale.set(R * (0.08 + 0.92 * ee), 0.5 + 0.4 * (1 - ex) + 0.3 * ex, R * (0.08 + 0.92 * ee)); wu.uAlpha.value = 0.9 * (1 - clamp01((tt - 0.45) / 0.35));
        cu.uAlpha.value = 0.8 * (1 - k);
        if (v) emit(m, e, 170, dt, function () {                // 往上飄的火星餘燼＋熱氣
          var a = rnd(0, Math.PI * 2), d = Math.sqrt(Math.random()) * R * ee;
          if (Math.random() < 0.8) v._spawn(e.pos.x + Math.cos(a) * d, e.pos.y + 0.1, e.pos.z + Math.sin(a) * d, rnd(-0.3, 0.3), rnd(1.2, 2.6), rnd(-0.3, 0.3), rnd(0.7, 1.2), rnd(0.06, 0.12), 0.02, col(m, 0xffd36b), col(m, 0xb81e06), 0.4, -0.6, 1);
          else v._spawn(e.pos.x + Math.cos(a) * d, e.pos.y + 0.2, e.pos.z + Math.sin(a) * d, 0, rnd(0.6, 1.2), 0, rnd(0.8, 1.2), 0.4, 0.8, col(m, 0xffb070), col(m, 0x9a8a80), 0.8, 0, 0.25);
        });
      } else {
        ru.uAlpha.value = 1 - k; ru.uScorch.value = 0.5 * (1 - k); wu.uAlpha.value = 0; I.wall.visible = false; ku.uAlpha.value = 0; cu.uAlpha.value = 0;
      }
    },
    end: function (m, e) { e.inst.grp.visible = false; },
    dispose: function (m, inst) { m.scene.remove(inst.grp); [inst.circle, inst.ring, inst.wall, inst.core].forEach(function (x) { x.material.dispose(); }); }
  };

  /* ---------- 風元素：疾風領域・蒼穹風暴（Gale Domain）---------- */
  BUILDERS.wind = {
    impact: 1.2, fade: 0.55, color: 0x2fbfa6,
    create: function (m) {
      var THREE = m.THREE, grp = new THREE.Group(); grp.visible = false; grp.name = "AoE_wind";
      var circle = new THREE.Mesh(m.planeGeo(), m.circleMat(0x2fbfa6, 0xf2fffd)); circle.rotation.x = -Math.PI / 2; circle.renderOrder = 15; grp.add(circle);
      var spin = new THREE.Group(); grp.add(spin);
      var blades = [];                                          // 高速旋轉的風刃弧線（青綠／銀白交錯）
      var BL = m.low ? 4 : 6;
      for (var i = 0; i < BL; i++) {
        var mesh = new THREE.Mesh(arcGeo(m, "wArc" + (i % 3), 1.5 + (i % 3) * 0.25, 0.2 + (i % 3) * 0.25, 0.7 + (i % 3) * 0.45, 0.014), flowMat(m, i % 2 ? 0xffffff : 0xb8fff0, i % 2 ? 0x8fd8ff : 0x1fae96, 1, -0.6));
        mesh.userData.rr = 0.3 + 0.65 * (i / Math.max(1, BL - 1)); mesh.rotation.y = i / BL * Math.PI * 2; mesh.renderOrder = 17;
        spin.add(mesh); blades.push(mesh);
      }
      var lines = [];                                           // 邊緣螺旋上升的氣流軌跡
      for (var j = 0; j < 3; j++) {
        var ln = new THREE.Mesh(helixGeo(m, "windHelix", 1.0, 0.92, 3.2, 1.2, 0.01, 90), flowMat(m, 0xffffff, 0x6fe8d0, 5, 1.8));
        ln.rotation.y = j / 3 * Math.PI * 2; ln.renderOrder = 17; grp.add(ln); lines.push(ln);
      }
      m.scene.add(grp);
      return { grp: grp, circle: circle, spin: spin, blades: blades, lines: lines };
    },
    start: function (m, e) {
      var I = e.inst, R = e.R; I.grp.position.copy(e.pos); I.grp.position.y += 0.02; I.grp.visible = true;
      I.circle.scale.setScalar(R); I.circle.material.uniforms.uAlpha.value = 0; I.spin.rotation.y = 0;
      I.blades.forEach(function (b) { b.scale.set(R * b.userData.rr, 1, R * b.userData.rr); b.material.uniforms.uAlpha.value = 0; b.material.uniforms.uHead.value = 0; });
      I.lines.forEach(function (l) { l.scale.set(R, 1, R); l.material.uniforms.uAlpha.value = 0; l.material.uniforms.uHead.value = 0; });
      e.acc = 0;
    },
    impactStart: function (m, e) {
      var v = m.vfx, p = e.pos.clone(); p.y += 0.05; m.shake(0.035, 0.3); if (!v) return;
      v.shockwave({ pos: p, color: 0xd8fff8, r0: e.R * 0.2, r1: e.R * 1.05, dur: 0.5, opacity: 0.8 });
    },
    step: function (m, e, ph, k, dt) {
      var I = e.inst, T = e.t, R = e.R, v = m.vfx, cu = I.circle.material.uniforms;
      I.circle.rotation.z += dt * (ph === "impact" ? 2.4 : 1);
      I.blades.forEach(function (b) { b.material.uniforms.uTime.value = T; }); I.lines.forEach(function (l) { l.material.uniforms.uTime.value = T; });
      if (ph === "cast") { cu.uAlpha.value = k * 0.7; I.spin.rotation.y += dt * (2 + 4 * k); }
      else if (ph === "impact") {
        cu.uAlpha.value = 0.75; I.spin.rotation.y += dt * 7.5;                 // 風刃高速旋轉
        I.blades.forEach(function (b, i) { b.material.uniforms.uHead.value = clamp01(k * 3 - i * 0.08); b.material.uniforms.uAlpha.value = 0.95; });
        I.lines.forEach(function (l, i) { l.rotation.y += dt * 3; l.material.uniforms.uHead.value = clamp01(k * 2.2 - i * 0.1); l.material.uniforms.uAlpha.value = 0.85; });
        if (v) emit(m, e, 150, dt, function () {                // 光點／葉片：沿切線捲動並上升（離心＋向上）
          var a = rnd(0, Math.PI * 2), d = R * rnd(0.3, 1), sp = rnd(3, 5.5), leaf = Math.random() < 0.35;
          v._spawn(e.pos.x + Math.cos(a) * d, e.pos.y + rnd(0.1, 1.2), e.pos.z + Math.sin(a) * d, -Math.sin(a) * sp + Math.cos(a) * 0.6, rnd(0.8, 2), Math.cos(a) * sp + Math.sin(a) * 0.6,
            rnd(0.5, 0.9), leaf ? 0.14 : 0.08, leaf ? 0.08 : 0.02, col(m, leaf ? 0x8fe08a : 0xffffff), col(m, leaf ? 0x3fa86a : 0x6fe8d0), 1.2, 0, 1);
        });
      } else {
        cu.uAlpha.value = 0.75 * (1 - k); I.spin.rotation.y += dt * 7.5 * (1 - k);
        I.blades.forEach(function (b) { b.material.uniforms.uAlpha.value = 0.95 * (1 - k); }); I.lines.forEach(function (l) { l.material.uniforms.uAlpha.value = 0.85 * (1 - k); });
      }
    },
    end: function (m, e) { e.inst.grp.visible = false; },
    dispose: function (m, inst) { m.scene.remove(inst.grp); inst.circle.material.dispose(); inst.blades.forEach(function (b) { b.material.dispose(); }); inst.lines.forEach(function (l) { l.material.dispose(); }); }
  };

  /* ---------- 光元素：聖光審判・輝耀法陣（Radiant Sanctuary）---------- */
  var PILLAR_FS = "uniform vec3 uGold; uniform vec3 uWhite; uniform float uAlpha; uniform float uTime; varying vec3 vN; varying vec3 vV; varying vec2 vUv2;" +
    "void main(){ float fres = 1.0 - abs(dot(normalize(vN), normalize(vV)));" +                   // Fresnel：邊緣較亮
    " float v = vUv2.y; float fadeV = smoothstep(0.0, 0.08, v) * (1.0 - smoothstep(0.55, 1.0, v));" +
    " float shimmer = 0.85 + 0.15 * sin(vUv2.x * 40.0 + uTime * 3.0 + v * 12.0);" +
    " vec3 c = mix(uGold, uWhite, 0.35 + 0.5 * (1.0 - v));" +
    " float a = (0.2 + 0.75 * pow(fres, 2.2)) * fadeV * shimmer * uAlpha; if (a < 0.01) discard; gl_FragColor = vec4(c, a); }";
  var PILLAR_VS = "varying vec3 vN; varying vec3 vV; varying vec2 vUv2; void main(){ vUv2 = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }";
  BUILDERS.light = {
    impact: 1.0, fade: 0.65, color: 0xf0c64a,
    create: function (m) {
      var THREE = m.THREE, grp = new THREE.Group(); grp.visible = false; grp.name = "AoE_light";
      var c1 = new THREE.Mesh(m.planeGeo(), m.circleMat(0xf2c44a, 0xffffff)); c1.rotation.x = -Math.PI / 2; c1.renderOrder = 15; grp.add(c1);   // 外層：淡金
      var c2 = new THREE.Mesh(m.planeGeo(), m.circleMat(0xfff4d0, 0xffffff)); c2.rotation.x = -Math.PI / 2; c2.position.y = 0.012; c2.renderOrder = 16; grp.add(c2);   // 內層：純白（反向旋轉）
      var pg = m.shared.pillar || (m.shared.pillar = new THREE.CylinderGeometry(1, 1, 1, 48, 1, true).translate(0, 0.5, 0));
      var pillar = new THREE.Mesh(pg, new THREE.ShaderMaterial({ vertexShader: PILLAR_VS, fragmentShader: PILLAR_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { uGold: { value: new THREE.Color(0xf0c040) }, uWhite: { value: new THREE.Color(0xfffbe8) }, uAlpha: { value: 0 }, uTime: { value: 0 } } }));
      pillar.renderOrder = 18; grp.add(pillar);
      m.scene.add(grp);
      return { grp: grp, c1: c1, c2: c2, pillar: pillar };
    },
    start: function (m, e) {
      var I = e.inst, R = e.R; I.grp.position.copy(e.pos); I.grp.position.y += 0.02; I.grp.visible = true;
      I.c1.scale.setScalar(R); I.c2.scale.setScalar(R * 0.72);
      I.c1.material.uniforms.uAlpha.value = 0; I.c2.material.uniforms.uAlpha.value = 0; I.pillar.material.uniforms.uAlpha.value = 0;
      I.pillar.visible = false; e.acc = 0;
    },
    impactStart: function (m, e) {
      var v = m.vfx, p = e.pos.clone(); p.y += 0.05; m.shake(0.03, 0.25); if (!v) return;
      v.shockwave({ pos: p, color: 0xfff0b0, r0: e.R * 0.4, r1: e.R * 1.12, dur: 0.7, opacity: 0.75 });   // 邊緣聖光光暈
      v.burst({ pos: p.clone().setY(p.y + 0.3), count: 40, speed: [1, 2.5], life: [0.6, 1], size: [0.14, 0.04], color: [0xffffff, 0xf0c040], up: 1, drag: 1.5, jitter: e.R * 0.4 });
    },
    step: function (m, e, ph, k, dt) {
      var I = e.inst, T = e.t, R = e.R, v = m.vfx, u1 = I.c1.material.uniforms, u2 = I.c2.material.uniforms, pu = I.pillar.material.uniforms;
      I.c1.rotation.z += dt * 0.35; I.c2.rotation.z -= dt * 0.5; pu.uTime.value = T;   // 雙層反向緩慢旋轉
      if (ph === "cast") {
        u1.uAlpha.value = k * 0.85; u2.uAlpha.value = clamp01(k * 1.3 - 0.3) * 0.9;
        if (k > 0.55) {                                         // 光柱從天而降（前搖後段開始落下）
          var d = (k - 0.55) / 0.45; I.pillar.visible = true; pu.uAlpha.value = d * 0.6;
          var H = 9, top = H * (1 - d * d); I.pillar.scale.set(R * 0.98, H - top + 0.01, R * 0.98); I.pillar.position.y = top;
        }
      } else if (ph === "impact") {
        u1.uAlpha.value = 0.95; u2.uAlpha.value = 0.95;
        I.pillar.visible = true; I.pillar.position.y = 0; I.pillar.scale.set(R * 0.98, 9, R * 0.98); pu.uAlpha.value = 0.9 - 0.25 * k;
        if (v) emit(m, e, 150, dt, function () {                // 細碎金色光塵緩緩升起
          var a = rnd(0, Math.PI * 2), d = Math.sqrt(Math.random()) * R * 0.95;
          v._spawn(e.pos.x + Math.cos(a) * d, e.pos.y + rnd(0.05, 0.6), e.pos.z + Math.sin(a) * d, rnd(-0.1, 0.1), rnd(0.5, 1.3), rnd(-0.1, 0.1), rnd(1, 1.6), rnd(0.11, 0.2), 0.04, col(m, 0xfffbe0), col(m, 0xe8b020), 0.4, -0.15, 1);
        });
      } else {
        u1.uAlpha.value = 0.95 * (1 - k); u2.uAlpha.value = 0.95 * (1 - k); pu.uAlpha.value = 0.65 * (1 - k);
        I.pillar.scale.x = I.pillar.scale.z = R * 0.98 * (1 - 0.3 * k);
      }
    },
    end: function (m, e) { e.inst.grp.visible = false; },
    dispose: function (m, inst) { m.scene.remove(inst.grp); inst.c1.material.dispose(); inst.c2.material.dispose(); inst.pillar.material.dispose(); }
  };

  /* ---------- 基本版（設定檔出現未知元素時的備用）：元素色法陣＋衝擊波＋粒子 ---------- */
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

  NS.ElementalAoEManager = ElementalAoEManager;
  NS.ElementalAoEManager.BUILDERS = BUILDERS;
})(window);
