/* ============================================================================
 * SceneKit — 練習場多場景的共用工具與場景管理器（window.MFSceneKit）
 *
 * 場景規範（每個場景都要遵守，未來才能直接拼進 3D 學院地圖）：
 *   1. 原點與邊界：場景放在自己的根群組 root，以 (0,0,0) 為中心，X、Z 在 [-50, 50]，Y 在 [0, 100]
 *      （地面基準 Y＝0）。靠近 ±50 的邊緣，地形高度、植物／石頭密度、粒子要收斂到 0（用 edge()），霧變濃。
 *   2. 中央傳送區：半徑 landing.radius（6～8）內保持平坦開闊，scatter() 會自動避開。
 *   3. 燈光與後處理隔離：場景只放模型與材質（自發光可以），不自己 new 全域燈光或後處理；
 *      全域光影寫在 def.env，練習場由 SceneManager 套用，未來 3D 學院由學院主場景統一管理（忽略 env）。
 *   4. 統一介面：MFSceneKit.register(def)，def.create(ctx) 回傳 handle：
 *        { root, groundAt(x,z), obstacles:[{x,z,r,h}], update(dt, t, focus), dispose() }
 *      選用：groundAt(x,z,y) 多層地面（浮空群島：y＝角色目前高度，回傳腳下那一層）＋ layered: true、
 *            collide(P,v,r,ctrl) 額外碰撞、fallY（掉到這個高度以下就回傳送台）、def.walkRadius（可走半徑，預設 48）
 *      SceneManager.go(id) 一鍵切換：舊場景 dispose（幾何、材質、貼圖全部釋放）→ 套 env → 建新場景。
 * ========================================================================== */
(function (w) {
  "use strict";

  var HALF = 50;                       // 場景半邊長（100 × 100）
  var EDGE_IN = 40;                    // 從這裡開始往邊緣收斂

  /* ---- 基本數學 ---- */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(a, b, v) { var t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function rng(seed) {                 // mulberry32：同一個種子每次長得一樣
    var s = seed >>> 0;
    return function () { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function hash(i, j, seed) { var h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed | 0, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function noise(x, z, seed) {         // 2D value noise，-1～1
    var i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
    var u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
    var a = hash(i, j, seed), b = hash(i + 1, j, seed), c = hash(i, j + 1, seed), d = hash(i + 1, j + 1, seed);
    return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
  }
  function fbm(x, z, seed, oct) { var s = 0, amp = 0.5, f = 1, n = 0; for (var k = 0; k < (oct || 3); k++) { s += noise(x * f, z * f, seed + k * 17) * amp; n += amp; amp *= 0.5; f *= 2.03; } return s / n; }

  /** 邊緣收斂係數：內部＝1，離中心 40～50 之間平滑降到 0（以 X、Z 較大的那一軸計算，正方形邊界） */
  function edge(x, z) { return 1 - smooth(EDGE_IN, HALF, Math.max(Math.abs(x), Math.abs(z))); }
  /** 中央傳送區係數：半徑 r 內＝0（完全平坦／不擺東西），r～r+blend 平滑升到 1 */
  function landing(x, z, r, blend) { return smooth(r, r + (blend == null ? 4 : blend), Math.hypot(x, z)); }

  /**
   * 散佈點位：自動避開中央傳送區與邊緣，密度乘上 edge()（越靠近邊緣越稀疏）。
   *   o: { count, seed, minDist, landing (半徑), margin (離邊緣), avoid:[{x,z,r}], weight(x,z)→0..1, tries }
   *   回傳 [{x, z, k (0..1 隨機值)}]
   */
  function scatter(o) {
    var R = rng(o.seed || 1), out = [], md = o.minDist || 0, margin = o.margin == null ? 2 : o.margin, lim = HALF - margin;
    var lr = o.landing == null ? 7 : o.landing, tries = o.tries || o.count * 30, avoid = o.avoid || [];
    for (var t = 0; t < tries && out.length < o.count; t++) {
      var x = (R() * 2 - 1) * lim, z = (R() * 2 - 1) * lim;
      if (Math.hypot(x, z) < lr + (o.pad || 0)) continue;                  // 傳送區
      if (R() > edge(x, z) * (o.weight ? o.weight(x, z) : 1)) continue;   // 邊緣密度收斂
      var ok = true, i;
      for (i = 0; i < out.length && ok; i++) if (Math.hypot(out[i].x - x, out[i].z - z) < md) ok = false;
      for (i = 0; i < avoid.length && ok; i++) if (Math.hypot(avoid[i].x - x, avoid[i].z - z) < avoid[i].r) ok = false;
      if (ok) out.push({ x: x, z: z, k: R() });
    }
    return out;
  }

  /** 釋放整棵物件樹的 GPU 資源（幾何、材質、材質上的貼圖、InstancedMesh） */
  function disposeTree(root) {
    var seen = new Set(), n = { geo: 0, mat: 0, tex: 0 };
    root.traverse(function (o) {
      if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); n.geo++; }
      var ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      ms.forEach(function (m) {
        if (seen.has(m)) return; seen.add(m);
        Object.keys(m).forEach(function (k) { var v = m[k]; if (v && v.isTexture && !seen.has(v)) { seen.add(v); v.dispose(); n.tex++; } });
        if (m.uniforms) Object.keys(m.uniforms).forEach(function (k) { var v = m.uniforms[k].value; if (v && v.isTexture && !seen.has(v)) { seen.add(v); v.dispose(); n.tex++; } });
        m.dispose(); n.mat++;
      });
      if (o.isInstancedMesh && o.dispose) o.dispose();
    });
    if (root.parent) root.parent.remove(root);
    return n;
  }

  /** 霧在邊緣變濃：焦點（角色）離中心 38～50 時，霧的遠距離從 far 拉近到 far×0.55 */
  function edgeFog(fog, env, fx, fz) {
    if (!fog || !env || !env.fog) return;
    var k = smooth(38, HALF, Math.max(Math.abs(fx), Math.abs(fz)));
    fog.far = env.fog.far * (1 - 0.45 * k); fog.near = Math.min(env.fog.near, fog.far * 0.4);
  }

  /** 小張程式貼圖（給材質加細節顆粒），size px，painter(ctx2d, size) */
  function canvasTex(THREE, size, painter, repeat) {
    var cv = document.createElement("canvas"); cv.width = cv.height = size;
    painter(cv.getContext("2d"), size);
    var t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (repeat) t.repeat.set(repeat, repeat); t.anisotropy = 4;
    return t;
  }

  /**
   * 中央安全區：石材圓台＋發光符文環（各場景換顏色）。回傳 { group, update(t) }
   *   o: { radius, ring (符文顏色), stone ([r,g,b] 石材基色 0..255), speck ('rgba(...)' 石面斑點), y }
   */
  function landingPad(THREE, o) {
    o = o || {}; var R0 = o.radius || 3.4, st = o.stone || [138, 135, 124], g = new THREE.Group();
    var tex = canvasTex(THREE, 512, function (c2, s) {
      var c = s / 2; c2.fillStyle = "rgb(" + st.join(",") + ")"; c2.fillRect(0, 0, s, s);
      for (var ring = 0; ring < 5; ring++) {
        var r0 = ring * c / 5, r1 = (ring + 1) * c / 5, nSeg = ring ? 6 + ring * 5 : 1;
        for (var sg = 0; sg < nSeg; sg++) {
          var a0 = sg / nSeg * 6.283, a1 = (sg + 1) / nSeg * 6.283, v = Math.random() * 36 - 18;
          c2.fillStyle = "rgb(" + (st[0] + v | 0) + "," + (st[1] + v | 0) + "," + (st[2] + v | 0) + ")";
          c2.beginPath(); c2.arc(c, c, r1 - 2, a0 + 0.012, a1 - 0.012); c2.arc(c, c, Math.max(0, r0 + 2), a1 - 0.012, a0 + 0.012, true); c2.closePath(); c2.fill();
        }
      }
      if (o.speck) for (var q = 0; q < 700; q++) { c2.fillStyle = o.speck; c2.globalAlpha = 0.15 + Math.random() * 0.35; c2.beginPath(); c2.arc(Math.random() * s, Math.random() * s, 1 + Math.random() * 4, 0, 6.29); c2.fill(); }
      c2.globalAlpha = 1;
    });
    var disc = new THREE.Mesh(new THREE.CircleGeometry(R0, 64), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -1 }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.02; disc.receiveShadow = true; g.add(disc);
    var rc = new THREE.Color(o.ring || 0x2fe39a).convertSRGBToLinear();
    var rune = new THREE.Mesh(new THREE.RingGeometry(R0 * 0.77, R0 * 0.82, 72), new THREE.MeshBasicMaterial({ color: rc, transparent: true, opacity: 0.55, toneMapped: false, depthWrite: false }));
    rune.rotation.x = -Math.PI / 2; rune.position.y = 0.035; g.add(rune);
    g.position.y = o.y || 0;
    return { group: g, update: function (t) { rune.material.opacity = 0.42 + 0.18 * Math.sin(t * 1.6); } };
  }

  /** ShaderMaterial 加上場景霧（uniforms 會合併 THREE.UniformsLib.fog） */
  function fogShader(THREE, o) {
    var u = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, o.uniforms || {}]);
    return new THREE.ShaderMaterial(Object.assign({}, o, { uniforms: u, fog: true }));
  }

  /* ---- Bloom（輝光）：讀場景 env.bloom，練習場用；第一次需要時才載入 three r128 的後處理腳本（MIT） ----
   * o: { THREE, renderer, scene, camera, disabled（手機／低畫質關閉）, base（examples/js 網址） }
   * render()：有 Bloom 就走 EffectComposer（RenderPass → UnrealBloomPass → 色彩空間轉換），否則一般繪製 */
  function Bloom(o) { this.o = o; this.on = false; this.ready = false; this.cfg = null; this.loading = null; }
  Bloom.prototype.load = function () {
    if (this.loading) return this.loading;
    var base = this.o.base || "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/", self = this;
    var files = ["shaders/CopyShader.js", "shaders/LuminosityHighPassShader.js", "shaders/GammaCorrectionShader.js",
      "postprocessing/EffectComposer.js", "postprocessing/RenderPass.js", "postprocessing/ShaderPass.js", "postprocessing/UnrealBloomPass.js"];
    this.loading = files.reduce(function (p, f) {
      return p.then(function () { return new Promise(function (ok, bad) { var s = document.createElement("script"); s.src = base + f; s.onload = ok; s.onerror = function () { bad(new Error("載入失敗：" + f)); }; document.head.appendChild(s); }); });
    }, Promise.resolve()).then(function () { self.build(); });
    return this.loading;
  };
  Bloom.prototype.build = function () {
    var THREE = this.o.THREE, r = this.o.renderer, sz = r.getSize(new THREE.Vector2()), pr = r.getPixelRatio();
    var opt = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };   // 半浮點：亮部超過 1 的熔岩、水晶才有層次
    var rt = r.capabilities.isWebGL2 && THREE.WebGLMultisampleRenderTarget ? new THREE.WebGLMultisampleRenderTarget(sz.x * pr, sz.y * pr, opt) : new THREE.WebGLRenderTarget(sz.x * pr, sz.y * pr, opt);
    this.composer = new THREE.EffectComposer(r, rt);
    this.composer.addPass(new THREE.RenderPass(this.o.scene, this.o.camera));
    this.pass = new THREE.UnrealBloomPass(new THREE.Vector2(sz.x, sz.y), 0.5, 0.5, 0.8);
    this.composer.addPass(this.pass);
    this.composer.addPass(new THREE.ShaderPass(THREE.GammaCorrectionShader));   // 繪製到暫存時是線性色彩，最後轉成 sRGB
    this.composer.setSize(sz.x, sz.y);
    this.ready = true; this.apply();
  };
  Bloom.prototype.apply = function () {
    var c = this.cfg; this.on = !!(c && !this.o.disabled && this.ready);
    if (this.on) { this.pass.strength = c.strength; this.pass.radius = c.radius; this.pass.threshold = c.threshold; }
  };
  Bloom.prototype.set = function (cfg) {
    this.cfg = cfg || null;
    if (cfg && !this.o.disabled && !this.ready) { var self = this; this.load().catch(function (e) { console.warn("Bloom 停用：", e); self.o.disabled = true; }); }
    this.apply();
  };
  Bloom.prototype.resize = function (w, h) { if (this.composer && (w !== this.w || h !== this.h)) { this.w = w; this.h = h; this.composer.setSize(w, h); } };
  Bloom.prototype.render = function () { if (this.on) this.composer.render(); else this.o.renderer.render(this.o.scene, this.o.camera); };

  /* ---- 場景登錄 ---- */
  var REG = {};
  // 五大場景規劃（地水火風光）；有登錄 create 的才能進入，其他在選單顯示「製作中」
  var PLAN = [
    { id: "earth-moss", element: "earth", name: "地｜青苔古林" },
    { id: "water-bamboo", element: "water", name: "水｜竹林溪澗" },
    { id: "fire-lava", element: "fire", name: "火｜熔岩裂谷" },
    { id: "wind-islands", element: "wind", name: "風｜浮空群島" },
    { id: "light-crystal", element: "light", name: "光｜水晶洞窟" }
  ];
  function register(def) {
    def.bounds = def.bounds || { x: [-HALF, HALF], y: [0, 100], z: [-HALF, HALF] };
    def.landing = def.landing || { radius: 7, spawn: [0, 0, 2.5], yaw: 0 };
    REG[def.id] = def;
  }
  function list() { return PLAN.map(function (p) { return { id: p.id, element: p.element, name: (REG[p.id] && REG[p.id].name) || p.name, ready: !!REG[p.id] }; }); }

  /* ---- 場景管理器（練習場用）----
   * o: { THREE, scene, camera, renderer, lights: { hemi, sun, fill }, tier: "low"|"mid"|"high",
   *      enter(def, handle), leave(def, handle) }   ← 練習場把原本場地的東西收起來／還原
   * 原本的練習場＝id "field"（不卸載，只是被 enter/leave 隱藏與還原）
   */
  function SceneManager(o) {
    this.o = o; this.cur = "field"; this.h = null; this.def = null; this.t = 0;
    this.home = { id: "field", name: "原練習場", env: this.captureEnv() };
  }
  SceneManager.prototype.captureEnv = function () {
    var o = this.o, s = o.scene, L = o.lights || {};
    var c = function (x) { return x ? "#" + x.getHexString() : null; };
    return {
      background: s.background && s.background.isColor ? c(s.background) : null,
      fog: s.fog ? { color: c(s.fog.color), near: s.fog.near, far: s.fog.far } : null,
      hemi: L.hemi ? { sky: c(L.hemi.color), ground: c(L.hemi.groundColor), intensity: L.hemi.intensity } : null,
      sun: L.sun ? { color: c(L.sun.color), intensity: L.sun.intensity } : null,
      fill: L.fill ? { color: c(L.fill.color), intensity: L.fill.intensity } : null,
      exposure: o.renderer.toneMappingExposure, far: o.camera.far
    };
  };
  /** 套用場景的全域光影設定（只在練習場使用；3D 學院之後會忽略 env） */
  SceneManager.prototype.applyEnv = function (env) {
    var o = this.o, s = o.scene, L = o.lights || {}, H = this.home.env, THREE = o.THREE;
    var e = function (k) { return env && env[k] != null ? env[k] : H[k]; };
    var bg = e("background"); if (bg) { if (s.background && s.background.isColor) s.background.set(bg); else s.background = new THREE.Color(bg); }
    var fg = e("fog"); if (fg && s.fog) { s.fog.color.set(fg.color); s.fog.near = fg.near; s.fog.far = fg.far; }
    var hm = e("hemi"); if (hm && L.hemi) { L.hemi.color.set(hm.sky); L.hemi.groundColor.set(hm.ground); L.hemi.intensity = hm.intensity; }
    var sn = e("sun"); if (sn && L.sun) { L.sun.color.set(sn.color); L.sun.intensity = sn.intensity; }
    var fl = e("fill"); if (fl && L.fill) { L.fill.color.set(fl.color); L.fill.intensity = fl.intensity; }
    o.renderer.toneMappingExposure = e("exposure");
    o.camera.far = e("far"); o.camera.updateProjectionMatrix();
    this.env = env || H;
    if (o.bloom) o.bloom.set(env && env.bloom);                 // 場景的 Bloom 強度（原練習場沒有）
  };
  SceneManager.prototype.go = function (id) {
    if (id === this.cur) return true;
    var o = this.o;
    if (id !== "field" && !REG[id]) return false;
    // 1. 離開目前場景
    if (this.cur !== "field") {
      if (o.leave) o.leave(this.def, this.h);
      if (this.h.dispose) this.h.dispose();
      this.lastDispose = disposeTree(this.h.root);
      this.h = null; this.def = null;
    }
    // 2. 回到原練習場
    if (id === "field") { this.cur = "field"; this.applyEnv(null); if (o.enter) o.enter(null, null); return true; }
    // 3. 建立新場景
    var def = REG[id];
    var ctx = { THREE: o.THREE, tier: o.tier || "mid", low: o.tier === "low", kit: KIT };
    var h = def.create(ctx);
    h.root.name = "sceneRoot:" + def.id;
    o.scene.add(h.root);
    this.cur = id; this.def = def; this.h = h; this.t = 0;
    this.applyEnv(def.env);
    if (o.enter) o.enter(def, h);
    return true;
  };
  SceneManager.prototype.update = function (dt, focus) {
    if (!this.h) return;
    this.t += dt;
    if (this.h.update) this.h.update(dt, this.t, focus);
    if (focus) edgeFog(this.o.scene.fog, this.def.env, focus.x, focus.z);
  };
  SceneManager.prototype.name = function () { return this.def ? this.def.name : this.home.name; };

  var KIT = {
    HALF: HALF, EDGE_IN: EDGE_IN,
    clamp: clamp, smooth: smooth, rng: rng, noise: noise, fbm: fbm,
    edge: edge, landing: landing, scatter: scatter, edgeFog: edgeFog,
    disposeTree: disposeTree, canvasTex: canvasTex, landingPad: landingPad, fogShader: fogShader,
    register: register, list: list, get: function (id) { return REG[id]; },
    SceneManager: SceneManager, Bloom: Bloom
  };
  w.MFSceneKit = KIT;
})(window);
