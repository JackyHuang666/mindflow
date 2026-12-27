/*!
 * EarthTerrain — 地元素特殊技能的「可改變地形」：0.25 公尺細格的高度圖，一次改變一個土塊（邊長 o.size 公尺，大地藍圖＝2；場景固定地形維持 1 公尺一塊）
 *   土塊放置位置對齊 0.25 m 網格：土塊和土塊只要有 0.25×0.25 的面重疊就能往上疊或往下挖（可以錯開 0.25 m 做樓梯）
 *
 *   每一格有高度 h（0＝原本地面）：
 *     h > 0：隆起的岩塊（實體碰撞箱：比角色腳下高出一個台階 0.45 m 以上就擋路，要跳上去；能量球會撞上）
 *     h < 0：凹陷的坑（用 stencil 把地面挖空，看得到坑壁；坑深超過台階要跳出來）
 *     plate：整平後的「可建造平台」（略高 8 cm 的石板，頂面有碧綠網格）
 *   高度變化 0.45 秒平滑升降，伴隨綠色光粒子；變化中網格發亮，結束後淡成細線。
 *
 * 用法：
 *   var tg = new MFChar.EarthTerrain({ THREE, scene, vfx, ground: 地面 mesh（挖坑用）, max: 16 });
 *   controller.groundAt = function (x, z, y) { return tg.groundAt(x, z, y); };
 *   controller.collider = function (P, v, r) { tg.collide(P, v, r); };
 *   tg.cellAt(x, z) → { i, j, x, z }（格子中心）
 *   tg.shape(i, j, h, plate)   改變一格（h 公尺；plate＝整平平台）
 *   tg.preview(cell|null, h, mode)  瞄準時的網格與高度預覽
 *   tg.beam(from, to)          碧綠測量光束
 *   tg.solidAt(x, y, z)        給投射物：這點是否在岩塊裡
 *   tg.update(dt)
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {};
  var EMERALD = 0x2fe39a, EMERALD_D = 0x14a868, ROCK = 0x7a5536, ROCK_TOP = 0x8f7458, PIT = 0x5a3e26;
  var STEP = 0.45, MORPH = 0.45, PLATE = 0.08, DROP = 1.5, DELAY = 0.22;     // DELAY：地面先裂開，再開始升降（佔 MORPH 的比例，約 0.1 秒）

  /* 瞄準框的面板：深色襯底＋細格＋四角亮框＋掃描線（淺色草地上也看得清楚） */
  var GRID_VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }";
  var GRID_FS = "uniform vec3 uColor; uniform float uGlow, uTime, uN; uniform sampler2D uCut; varying vec2 vUv; float line(float v, float w){ float d = min(v, 1.0 - v); return 1.0 - smoothstep(w * 0.5, w, d); }" +
    "void main(){ if (texture2D(uCut, vUv).r > 0.5) discard; vec2 e = min(vUv, 1.0 - vUv); float ed = min(e.x, e.y); float edge = 1.0 - smoothstep(0.012, 0.022, ed); float cor = (1.0 - smoothstep(0.036, 0.048, ed)) * step(max(e.x, e.y), 0.24); vec2 g = fract(vUv * uN); float inner = max(line(g.x, 0.09), line(g.y, 0.09));" +
    " float scan = exp(-abs(fract(uTime * 0.7) * 1.4 - 0.2 - vUv.y) * 16.0); float pulse = 0.75 + 0.25 * uGlow; float L = max(max(edge, cor), inner * (0.60 + 0.4 * scan)) * pulse; vec3 c = mix(uColor * 0.42, mix(uColor, vec3(0.88, 1.0, 0.95), 0.45 * cor + 0.35 * scan), clamp(L, 0.0, 1.0)); float a = max(0.44, L); gl_FragColor = vec4(c * a + uColor * scan * 0.28, a); }";
  /* 框的側面：從目標高度往下漸淡的光幕＋每 0.25 m 一條刻度 */
  var SIDE_FS = "uniform vec3 uColor; uniform float uGlow, uTime, uH; varying vec2 vUv; void main(){ float y = vUv.y * uH; float e = min(vUv.x, 1.0 - vUv.x); float ed = 1.0 - smoothstep(0.010, 0.022, e); float tk = abs(fract(y * 4.0 + 0.5) - 0.5) / 4.0; float t = (1.0 - smoothstep(0.004, 0.010, tk)) * step(e, 0.16); float fl = exp(-abs(fract(vUv.y - uTime * 0.8) - 0.5) * 9.0); float a = max(ed * 0.95, max(t * 0.8, 0.10 + 0.16 * vUv.y + fl * 0.14)); vec3 c = mix(uColor * 0.55, mix(uColor, vec3(0.88, 1.0, 0.95), 0.35), max(ed, t)); gl_FragColor = vec4(c * a, a); }";
  /* 岩塊側面：岩層、裂縫透碧綠光（剛成形最亮，之後留一點微光）；頂面：六邊形石板 */
  function rockify(m, top) {
    m.onBeforeCompile = function (sh) {
      var E = NS.EarthCataclysm, F = NS.EarthFX;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aGlow; varying vec3 vWp; varying float vGl; varying float vNx;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWp = position; vGl = aGlow; vNx = abs(normal.x);");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vWp; varying float vGl; varying float vNx;\n" + E.NOISE + F.HEX)
        .replace("#include <map_fragment>", "#include <map_fragment>\n" + (top ?
          "vec4 hc = hexGrid(vWp.xz * 4.0); float hid = h21(hc.zw), he = hexE(hc.xy), rn = fbm(vWp.xz * 7.0); float seam = 1.0 - smoothstep(0.02, 0.07, he); diffuseColor.rgb *= (0.62 + 0.45 * hid) * (0.75 + 0.5 * rn) * (0.70 + 0.30 * smoothstep(0.05, 0.16, he)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.02, 0.012), seam * 0.85); float vein = seam * 0.55;" :
          "vec2 q = vec2(mix(vWp.x, vWp.z, vNx), vWp.y); float rn = fbm(q * vec2(3.0, 4.0)); float st = vn(vec2(rn * 1.5, q.y * 9.0 + rn * 2.5)); diffuseColor.rgb *= mix(0.45, 1.25, rn) * mix(0.68, 1.12, smoothstep(0.3, 0.7, st)); float cf = abs(fbm(q * 1.7 + 4.0) - 0.5); float vein = 1.0 - smoothstep(0.006, 0.022, cf); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.016, 0.01), (1.0 - smoothstep(0.01, 0.045, cf)) * 0.7);"))
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(0.03, 0.80, 0.38) * vein * (0.10 + 1.5 * vGl);");
    };
    m.customProgramCacheKey = function () { return top ? "mfTerrTop" : "mfTerrSide"; };
    return m;
  }

  /* 程式繪製的貼圖（不需要圖檔）：岩石表面、地面裂紋 */
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function rockCanvas(base, dark, light) {
    var c = document.createElement("canvas"); c.width = c.height = 128; var g = c.getContext("2d");
    g.fillStyle = base; g.fillRect(0, 0, 128, 128);
    for (var i = 0; i < 70; i++) { g.fillStyle = Math.random() < 0.5 ? dark : light; g.globalAlpha = rnd(0.08, 0.22); g.beginPath(); g.arc(rnd(0, 128), rnd(0, 128), rnd(3, 14), 0, 7); g.fill(); }
    g.globalAlpha = 0.55; g.strokeStyle = dark; g.lineWidth = 1.4;
    for (var k = 0; k < 5; k++) {                                // 岩層裂縫
      var x = rnd(0, 128), y = rnd(0, 128); g.beginPath(); g.moveTo(x, y);
      for (var n = 0; n < 5; n++) { x += rnd(-18, 18); y += rnd(6, 20); g.lineTo(x, y); } g.stroke();
    }
    g.globalAlpha = 0.35; g.fillStyle = dark; for (var h = 0; h < 3; h++) g.fillRect(0, rnd(0, 128), 128, 1.5);   // 水平岩層
    return c;
  }
  var JADE = null, BAD = null;
  var S = 0.25, N = 4;            // 細格大小；場景固定地形一塊＝N×N 細格（1m×1m）。玩家施放的土塊用 this.n（邊長 this.sz 公尺）

  function EarthTerrain(o) {
    var THREE = this.THREE = o.THREE;
    this.o = o; this.scene = o.scene; this.vfx = o.vfx;
    this.sz = o.size || 1; this.n = Math.round(this.sz / S);
    this.cells = {}; this.ops = []; this.t = 0; this.dirty = false;
    if (!JADE) { JADE = new THREE.Color(0.10, 0.84, 0.52); BAD = new THREE.Color(1.0, 0.35, 0.22); }   // glowMaterial 用的顏色（畫面色）
    this.baseFn = o.base || null; this.baseCache = {};
    this.lifetime = o.lifetime || 0;                                 // 秒：改變的地形維持多久後自動恢復原狀（3D 學院＝60，多人共用的地圖不會被改壞；0＝不恢復）             // base(x, z)：原本地面的高度（3D 學院有高低起伏；練習場沒給＝0）
    var lin = function (c) { return new THREE.Color(c).convertSRGBToLinear(); };
    this.lin = lin; this.cEm = lin(EMERALD);
    var tex = function (cv) { var t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
    this.tSide = tex(rockCanvas("#7a5536", "#3e2a18", "#a07a52")); this.tTop = tex(rockCanvas("#8f7458", "#5a4530", "#b49a78"));
    this.mSolid = [rockify(new THREE.MeshStandardMaterial({ map: this.tTop, roughness: 0.9 }), true), rockify(new THREE.MeshStandardMaterial({ map: this.tSide, roughness: 0.95 }), false)];
    this.solid = new THREE.Mesh(new THREE.BufferGeometry(), this.mSolid); this.solid.castShadow = true; this.solid.receiveShadow = true; this.solid.frustumCulled = false; this.scene.add(this.solid);
    // 表面網格（細格 0.25 m 的碧綠線，剛改變的地方比較亮）
    this.mGrid = NS.EarthCataclysm.glowMaterial(THREE, "attribute float aGlow; varying vec2 vW; varying float vG; void main(){ vW = position.xz; vG = aGlow; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      "uniform float uTime; varying vec2 vW; varying float vG; float line(float v, float w){ float d = min(v, 1.0 - v); return 1.0 - smoothstep(w * 0.5, w, d); }" +
      "void main(){ vec2 g = fract(vW * 4.0); float l = max(line(g.x, 0.06), line(g.y, 0.06)); float scan = exp(-abs(fract(vW.y * 0.5 - uTime * 0.8) - 0.5) * 14.0) * vG; float a = clamp(l * (0.14 + 0.86 * vG) + scan * 0.35 * vG, 0.0, 1.0); vec3 c = mix(vec3(0.06, 0.66, 0.40), vec3(0.80, 1.0, 0.92), clamp(vG * l * 0.7 + scan * 0.4, 0.0, 1.0)); gl_FragColor = vec4(c * a, a); }", { uTime: { value: 0 } });
    this.mGrid.polygonOffset = true; this.mGrid.polygonOffsetFactor = -2; this.mGrid.polygonOffsetUnits = -2;
    this.grid = new THREE.Mesh(new THREE.BufferGeometry(), this.mGrid); this.grid.renderOrder = 15; this.grid.frustumCulled = false; this.scene.add(this.grid);
    this.mEdge = new THREE.LineBasicMaterial({ color: lin(EMERALD), transparent: true, opacity: 0.85, toneMapped: false });
    this.edges = new THREE.LineSegments(new THREE.BufferGeometry(), this.mEdge); this.edges.frustumCulled = false; this.scene.add(this.edges);
    // 挖坑：遮罩寫入 stencil，地面在 stencil＝1 的地方不畫
    this.mMask = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    this.mMask.stencilWrite = true; this.mMask.stencilRef = 1; this.mMask.stencilFunc = THREE.AlwaysStencilFunc; this.mMask.stencilZPass = THREE.ReplaceStencilOp;
    this.mask = new THREE.Mesh(new THREE.BufferGeometry(), this.mMask); this.mask.renderOrder = -10; this.mask.frustumCulled = false; this.scene.add(this.mask);
    if (o.ground) {
      var gm = o.ground.material; gm.stencilWrite = true; gm.stencilRef = 1; gm.stencilFunc = THREE.NotEqualStencilFunc;
      gm.stencilZPass = THREE.KeepStencilOp; gm.stencilFail = THREE.KeepStencilOp; gm.stencilZFail = THREE.KeepStencilOp; gm.needsUpdate = true;
    }
    this.fx = o.fx || null;                                         // 裂地、碎岩、流光（EarthFX，和其他地元素技能共用）
    // 瞄準預覽：網格＋高度框（邊長 this.sz）
    var box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
    this.gPlane = new THREE.PlaneGeometry(this.sz, this.sz); this.gPlane.rotateX(-Math.PI / 2);
    this.cut = new THREE.DataTexture(new Uint8Array(this.n * this.n * 4), this.n, this.n, THREE.RGBAFormat); this.cut.needsUpdate = true;      // 預覽時挖掉不能改變的細格
    this.pv = new THREE.Group(); this.pv.visible = false; this.scene.add(this.pv);
    this.pvGrid = new THREE.Mesh(this.gPlane, this.gridMat(1)); this.pvGrid.renderOrder = 18; this.pv.add(this.pvGrid);
    this.pvBox = new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: lin(EMERALD), transparent: true, opacity: 0.9, toneMapped: false, depthTest: false }));
    this.pvBox.renderOrder = 19; this.pv.add(this.pvBox);
    var sg = new THREE.BoxGeometry(1, 1, 1); sg.translate(0, 0.5, 0); sg.setIndex(Array.prototype.slice.call(sg.index.array).filter(function (v, n) { return n < 12 || n >= 24; }));   // 只留四個側面
    this.pvSide = new THREE.Mesh(sg, NS.EarthCataclysm.glowMaterial(THREE, GRID_VS, SIDE_FS, { uColor: { value: JADE.clone ? JADE.clone() : JADE }, uGlow: { value: 1 }, uTime: { value: 0 }, uH: { value: 1 } })); this.pvSide.renderOrder = 17; this.pv.add(this.pvSide);
    this.pvArrow = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.3, 4), new THREE.MeshBasicMaterial({ color: lin(EMERALD), transparent: true, opacity: 0.85, toneMapped: false, depthTest: false }));
    this.pvArrow.renderOrder = 19; this.pv.add(this.pvArrow);
    // 測量光束：一道主光＋四條細光拉到方格的四個角（第一次施放才建立）
    this.beamT = 0;
  }
  var P = EarthTerrain.prototype;

  P.gridMat = function (glow) {
    var m = NS.EarthCataclysm.glowMaterial(this.THREE, GRID_VS, GRID_FS, { uColor: { value: JADE.clone() }, uGlow: { value: glow }, uTime: { value: 0 }, uN: { value: this.n }, uCut: { value: this.cut } });
    m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; return m;
  };
  P.key = function (i, j) { return i + "," + j; };
  P.baseIJ = function (i, j) {                                     // 細格中心的原本地面高度（快取）
    if (!this.baseFn) return 0;
    var k = this.key(i, j), v = this.baseCache[k];
    if (v === undefined) { v = this.baseFn((i + 0.5) * S, (j + 0.5) * S); if (v == null) v = 0; this.baseCache[k] = v; }
    return v;
  };
  P.hAt = function (i, j) { var c = this.cells[this.key(i, j)]; return c ? c.h : this.baseIJ(i, j); };   // 細格高度
  P.cellH = function (x, z) { var c = this.cells[this.key(Math.floor(x / S), Math.floor(z / S))]; return c ? c.h : null; };   // 有被改過的細格才回傳（3D 學院和原本地面合併用）
  P.groundBase = function (i, j) { var m = -Infinity, N = this.n; for (var a = 0; a < N; a++) for (var b = 0; b < N; b++) m = Math.max(m, this.baseIJ(i + a, j + b)); return m; };
  /** 指向 (x, z) 的土塊：以指向點為中心、對齊 0.25 m 網格；i, j＝左下角細格 */
  P.cellAt = function (x, z) { var h = this.sz / 2, i = Math.round((x - h) / S), j = Math.round((z - h) / S); return { i: i, j: j, x: i * S + h, z: j * S + h }; };
  /** 土塊範圍內最高的高度（往上疊的基準；有 0.25×0.25 重疊就算疊在上面） */
  P.heightIJ = function (i, j, skip) { var m = -Infinity, N = this.n; for (var a = 0; a < N; a++) for (var b = 0; b < N; b++) if (!skip || !skip[a * N + b]) m = Math.max(m, this.hAt(i + a, j + b)); return m; };
  P.heightAt = function (x, z) { return this.hAt(Math.floor(x / S), Math.floor(z / S)); };
  P.groundAt = function (x, z) { return this.heightAt(x, z); };
  P.limits = function (i, j) { return { min: this.o.noDig ? this.groundBase(i, j) : -Infinity, max: Infinity }; };   // noDig：原本的地面不能往下挖（3D 學院）
  /** 土塊裡不能改變的細格：站著的角色／怪獸腳下（actors＝[{ x, z, r }]）、練習場的固定高台（keepFixed）。
   *  回傳 null＝全部可以改；否則 Uint8Array（a * n + b，1＝跳過），.left＝還能改變的格數，.fixed＝有碰到高台 */
  P.skipOf = function (i, j, actors) {
    var N = this.n, m = null, a, b, k, q, c, x0, z0, hit;
    for (a = 0; a < N; a++) for (b = 0; b < N; b++) {
      x0 = (i + a) * S; z0 = (j + b) * S; c = this.keepFixed && this.cells[this.key(i + a, j + b)]; hit = !!(c && c.fixed);
      if (hit) { m = m || new Uint8Array(N * N); m.fixed = true; }
      for (k = 0; !hit && k < actors.length; k++) { q = actors[k]; if (q) hit = Math.hypot(q.x - Math.max(x0, Math.min(x0 + S, q.x)), q.z - Math.max(z0, Math.min(z0 + S, q.z))) < (q.r || 0.3) + 0.04; }
      if (hit) { m = m || new Uint8Array(N * N); m[a * N + b] = 1; }
    }
    if (m) { m.left = N * N; for (k = 0; k < m.length; k++) m.left -= m[k]; } return m;
  };
  /** 角色碰撞：身體範圍內的細格，比腳下高出一個台階以上就推開；站在地上時，比腳下低超過 1.5 m 的也擋住（不會摔落） */
  P.collide = function (P2, v, r, ctrl) {
    if (!this.has) return;
    var lim = P2.y + STEP, low = ctrl && ctrl.grounded ? P2.y - DROP - 0.01 : -1e9;
    for (var pass = 0; pass < 2; pass++) {
      var i0 = Math.floor((P2.x - r) / S), i1 = Math.floor((P2.x + r) / S), j0 = Math.floor((P2.z - r) / S), j1 = Math.floor((P2.z + r) / S);
      for (var i = i0; i <= i1; i++) for (var j = j0; j <= j1; j++) {
        if (this.baseFn && !this.cells[this.key(i, j)]) continue;   // 3D 學院：原本的地面、建築交給地圖自己的碰撞
        var hh = this.hAt(i, j); if (hh <= lim && hh >= low) continue;
        var x0 = i * S, z0 = j * S, qx = Math.max(x0, Math.min(x0 + S, P2.x)), qz = Math.max(z0, Math.min(z0 + S, P2.z)), ex = P2.x - qx, ez = P2.z - qz, d = Math.hypot(ex, ez);
        if (d >= r) continue;
        if (d < 1e-6) {
          var e = [P2.x - x0, x0 + S - P2.x, P2.z - z0, z0 + S - P2.z], k = e.indexOf(Math.min.apply(null, e));
          ex = [-1, 1, 0, 0][k]; ez = [0, 0, -1, 1][k]; P2.x += ex * (e[k] + r); P2.z += ez * (e[k] + r);
        } else { ex /= d; ez /= d; P2.x = qx + ex * r; P2.z = qz + ez * r; }
        var vn = v.x * ex + v.z * ez; if (vn < 0) { v.x -= vn * ex; v.z -= vn * ez; }
      }
    }
  };
  P.solidAt = function (x, y, z) { var i = Math.floor(x / S), j = Math.floor(z / S), c = this.cells[this.key(i, j)]; return !!c && c.h > this.baseIJ(i, j) + 0.2 && y < c.h; };

  /** 改變一個土塊（i, j＝左下角細格）：h＝施放後的高度；plate＝整平平台；fixed＝場景固定地形（直接成形）；skip＝不改變的細格（skipOf） */
  P.shape = function (i, j, h, plate, quiet, fixed, skip) {
    var N = fixed ? 4 : this.n, sz = this.sz;                      // 場景固定地形：一塊 1m×1m
    if (plate && Math.abs((h || 0) - this.groundBase(i, j)) < 0.01) h = this.groundBase(i, j) + PLATE;   // 整平原本的地面＝8 cm 石板平台
    for (var a = 0; a < N; a++) for (var b = 0; b < N; b++) {
      if (skip && skip[a * N + b]) continue;
      var k = this.key(i + a, j + b), b0 = this.baseIJ(i + a, j + b), c = this.cells[k] || (this.cells[k] = { i: i + a, j: j + b, h: b0, from: b0, to: b0, t: 1, plate: false, glow: 0 });
      c.plate = !!plate;
      if (fixed) { c.h = c.from = c.to = h; c.t = 1; c.glow = 0; c.fixed = true; }
      else { c.from = c.h; c.to = h; c.t = -DELAY; c.glow = 1; c.fixed = false; c.reverting = false; c.expire = this.lifetime ? this.t + this.lifetime : 0; }
    }
    this.has = true; this.dirty = true;
    if (fixed) return;
    var x = i * S + sz / 2, z = j * S + sz / 2, rising = h >= this.heightIJ(i, j, skip) - 0.01;
    this.ops.push({ i: i, j: j, t: -DELAY, rising: rising, quiet: !!quiet });
    if (!quiet && this.vfx) {
      var gb = this.groundBase(i, j), fx = this.fx, V = this.THREE.Vector3;
      if (fx) {                                                      // 地面裂開、碎岩噴出、鏡頭一震
        fx.mark({ x: x, y: gb, z: z }, (plate ? 1.05 : 1.7) * (0.35 + 0.65 * sz), { dur: plate ? 1.4 : 2.8, hot: plate ? 0.7 : 1.1, shock: plate ? 0.7 : 1, hole: rising ? 0 : 0.5 });
        if (!plate) { fx.chunks({ x: x, y: gb, z: z }, (rising ? 16 : 9) + (sz > 1 ? 6 : 0), { r0: 0.5 * sz, r1: 0.5 * sz + 0.22, speed: [0.6, 1.9], up: rising ? [1.8, 3.8] : [0.9, 1.9], size: [0.04, 0.11] }); fx.shake(0.05, 0.25); }
      }
      if (!plate) this.vfx.burst({ pos: new V(x, gb + 0.08, z), count: this.o.low ? 8 : 16, speed: [0.9, 2.0], life: [0.4, 0.8], size: [0.17, 0.30], color: [0xb49a78, 0x7a6248], up: 0.5, drag: 3 });
    }
  };

  /** 依高度圖重建網格：頂面、側牆（和旁邊細格的高低差）、坑的 stencil 遮罩、網格線、輪廓線 */
  P.rebuild = function () {
    var THREE = this.THREE, cells = this.cells, self = this;
    var tp = [], tn = [], tu = [], sp = [], sn = [], su = [], gp = [], gg = [], mp = [], ep = [], tg = [], sg2 = [], cur = 0;
    function quad(P, Nn, U, a, b, c, d, n, ua, ub, uc, ud) {
      [a, b, c, a, c, d].forEach(function (v) { P.push(v[0], v[1], v[2]); Nn.push(n[0], n[1], n[2]); });
      [ua, ub, uc, ua, uc, ud].forEach(function (t) { U.push(t[0], t[1]); }); var G = P === tp ? tg : sg2; G.push(cur, cur, cur, cur, cur, cur);
    }
    var SIDES = [[1, 0, 1, 0], [-1, 0, -1, 0], [0, 1, 0, 1], [0, -1, 0, -1]];
    function wall(x0, z0, side, y0, y1, inward) {     // side：0 +x、1 −x、2 +z、3 −z 的那一邊；inward＝牆面朝向這一格（坑壁）
      if (y1 - y0 < 0.002) return;
      var xa, za, xb, zb;
      if (side === 0) { xa = x0 + S; za = z0 + S; xb = x0 + S; zb = z0; }
      else if (side === 1) { xa = x0; za = z0; xb = x0; zb = z0 + S; }
      else if (side === 2) { xa = x0; za = z0 + S; xb = x0 + S; zb = z0 + S; }
      else { xa = x0 + S; za = z0; xb = x0; zb = z0; }
      var n = [SIDES[side][0], 0, SIDES[side][1]], ua = side < 2 ? za : xa, ub = side < 2 ? zb : xb;
      if (inward) { n = [-n[0], 0, -n[2]]; var t1 = xa; xa = xb; xb = t1; t1 = za; za = zb; zb = t1; t1 = ua; ua = ub; ub = t1; }
      quad(sp, sn, su, [xa, y0, za], [xb, y0, zb], [xb, y1, zb], [xa, y1, za], n, [ua, y0], [ub, y0], [ub, y1], [ua, y1]);
    }
    Object.keys(cells).forEach(function (k) {
      var c = cells[k], h = c.h, x0 = c.i * S, z0 = c.j * S, cb = self.baseIJ(c.i, c.j), flat = Math.abs(h - cb) < 0.004;
      if (flat && !c.plate && c.glow <= 0.01) return;
      cur = c.glow;
      if (!flat || c.plate) {
        var y = h;
        quad(tp, tn, tu, [x0, y, z0 + S], [x0 + S, y, z0 + S], [x0 + S, y, z0], [x0, y, z0], [0, 1, 0], [x0, z0 + S], [x0 + S, z0 + S], [x0 + S, z0], [x0, z0]);
        if (h < cb - 0.004) { var ym = cb + 0.002; [[x0, ym, z0 + S], [x0 + S, ym, z0 + S], [x0 + S, ym, z0], [x0, ym, z0 + S], [x0 + S, ym, z0], [x0, ym, z0]].forEach(function (v) { mp.push(v[0], v[1], v[2]); }); }
      }
      var gy = h + 0.004, g = Math.max(c.glow, c.plate ? 0.15 : (flat ? 0 : 0.12));
      if (g > 0.01) [[x0, gy, z0 + S], [x0 + S, gy, z0 + S], [x0 + S, gy, z0], [x0, gy, z0 + S], [x0 + S, gy, z0], [x0, gy, z0]].forEach(function (v) { gp.push(v[0], v[1], v[2]); gg.push(g); });
      for (var s2 = 0; s2 < 4; s2++) {
        var ni = c.i + SIDES[s2][2], nj = c.j + SIDES[s2][3], nc = cells[self.key(ni, nj)], nh = nc ? nc.h : self.baseIJ(ni, nj);
        if (h > nh + 0.002) wall(x0, z0, s2, nh, h, false);                     // 比旁邊高：朝外的牆
        else if (!nc && h < nh - 0.002) wall(x0, z0, s2, h, nh, true);          // 旁邊是原本地面、這格比較低：坑壁（朝內）
        if (h > nh + 0.05) {                                                     // 頂邊輪廓線（土塊的幾何邊）
          var e = [[x0 + S, z0 + S, x0 + S, z0], [x0, z0, x0, z0 + S], [x0, z0 + S, x0 + S, z0 + S], [x0 + S, z0, x0, z0]][s2];
          ep.push(e[0], h + 0.003, e[1], e[2], h + 0.003, e[3]);
        }
      }
    });
    function geo(mesh, pos, nor, uv, extra) {
      var gq = new THREE.BufferGeometry(); gq.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      if (nor) gq.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
      if (uv) gq.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      if (extra) gq.setAttribute(extra[0], new THREE.Float32BufferAttribute(extra[1], 1));
      mesh.geometry.dispose(); mesh.geometry = gq; return gq;
    }
    var sg = geo(this.solid, tp.concat(sp), tn.concat(sn), tu.concat(su), ["aGlow", tg.concat(sg2)]);
    sg.addGroup(0, tp.length / 3, 0); sg.addGroup(tp.length / 3, sp.length / 3, 1);
    geo(this.grid, gp, null, null, ["aGlow", gg]);
    geo(this.mask, mp);
    geo(this.edges, ep);
    this.dirty = false;
  };

  /** 瞄準預覽：target＝施放後的高度（Z），base＝目前高度；ok＝false 顯示紅色（太遠、有角色） */
  P.preview = function (cell, target, base, ok, skip) {
    if (!cell) { this.pv.visible = false; return; }
    if (base == null) base = this.heightIJ(cell.i, cell.j);
    this.pv.visible = true; this.pv.position.set(cell.x, 0, cell.z);
    var col = ok === false ? this.cBad || (this.cBad = this.lin(0xff5a3a)) : this.cEm;
    var sc = ok === false ? BAD : JADE; this.pvGrid.material.uniforms.uColor.value.copy(sc); this.pvSide.material.uniforms.uColor.value.copy(sc); this.pvBox.material.color.copy(col); this.pvArrow.material.color.copy(col);
    this.pvGrid.position.y = target + 0.02;                        // 網格＝施放後的表面（XY 平面）
    var top = Math.max(target, base), bot = Math.min(target, base);
    this.pvBox.position.y = bot; this.pvBox.scale.set(this.sz + 0.02, Math.max(0.02, top - bot), this.sz + 0.02);   // 框＝增加／減少的空間（Z）
    var d = target - base, N = this.n, px = this.cut.image.data, dif = false;
    for (var a = 0; a < N; a++) for (var b = 0; b < N; b++) { var v = skip && skip[a * N + b] ? 255 : 0, o = ((N - 1 - b) * N + a) * 4; if (px[o] !== v) { px[o] = v; dif = true; } }
    if (dif) this.cut.needsUpdate = true;
    this.pvSide.visible = Math.abs(d) > 0.01; this.pvSide.position.y = bot; this.pvSide.scale.set(this.sz + 0.02, Math.max(0.02, top - bot), this.sz + 0.02); this.pvSide.material.uniforms.uH.value = top - bot;
    this.pvArrow.visible = Math.abs(d) > 0.01;
    this.pvArrow.position.y = top + 0.35; this.pvArrow.rotation.z = d < 0 ? Math.PI : 0;
  };
  P.beam = function (from, to) {
    var V = this.THREE.Vector3; if (!this.fx) return;
    if (!this.bm) { this.bm = this.fx.ribbon(5, { w: 0.11, wig: 0.012 }); var of = this.bm.u.uOff.value, k = this.sz; [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].forEach(function (c, i) { of[i + 1].set(c[0] * k, 0, c[1] * k); }); }
    var u = this.bm.u; u.uA.value.copy(from); u.uB.value.copy(to); u.uLen.value = Math.max(1.5, from.distanceTo(to)); this.bm.visible = true; this.beamT = 0.5;
    if (this.vfx) this.vfx.burst({ pos: new V(to.x, to.y + 0.03, to.z), count: 12, speed: [0.4, 1.4], life: [0.3, 0.6], size: [0.07, 0.02], color: [0x9fffd0, EMERALD_D], up: 0.8, drag: 2 });
  };

  P.update = function (dt) {
    this.t += dt; this.mGrid.uniforms.uTime.value = this.t;
    if (this.pv.visible) { this.pvGrid.material.uniforms.uTime.value = this.t; this.pvSide.material.uniforms.uTime.value = this.t; this.pvGrid.material.uniforms.uGlow.value = 0.6 + Math.sin(this.t * 6) * 0.4; }
    if (this.beamT > 0) { this.beamT -= dt; var bk = Math.max(0, this.beamT / 0.5); this.bm.u.uAl.value = Math.min(1, bk * 1.8); this.bm.u.uW.value = 0.04 + 0.09 * bk; if (this.beamT <= 0) this.bm.visible = false; }
    var cells = this.cells, busy = false, move = false, gone = null;
    for (var k in cells) {
      var c = cells[k];
      if (c.expire && !c.reverting && this.t >= c.expire) {          // 時間到：平滑回到原本的地面
        c.reverting = true; c.from = c.h; c.to = this.baseIJ(c.i, c.j); c.t = 0; c.plate = false; c.glow = 0.6;
      }
      if (c.reverting && c.t >= 1) { (gone || (gone = [])).push(k); continue; }
      if (c.t < 1) {
        c.t = Math.min(1, c.t + dt / MORPH);
        var q0 = Math.max(0, c.t), e = c.to > c.from && !c.reverting ? 1 - Math.pow(1 - q0, 3) : q0 < 0.5 ? 2 * q0 * q0 : 1 - Math.pow(-2 * q0 + 2, 2) / 2;   // 隆起：衝出來再穩住；下降、恢復：平滑
        c.h = c.from + (c.to - c.from) * e; busy = move = true;
      }
      if (c.glow > 0) { c.glow = Math.max(0, c.glow - dt * 0.7); busy = true; }
    }
    // 升降中：土塊邊緣冒出綠色光粒子（隆起往上飄、凹陷往下落）
    for (var n = this.ops.length - 1; n >= 0; n--) {
      var op = this.ops[n]; op.t += dt / MORPH;
      if (op.t >= 1) { this.ops.splice(n, 1); continue; }
      if (this.vfx && !op.quiet && Math.random() < dt * 60) {
        var s = Math.random() * 4, u = s % 1, side = Math.floor(s), x0 = op.i * S, z0 = op.j * S, z1 = this.sz, e1 = z1 - 0.01; u *= z1;
        var x = x0 + (side === 0 ? u : side === 1 ? z1 : side === 2 ? z1 - u : 0), z = z0 + (side === 0 ? 0 : side === 1 ? u : side === 2 ? z1 : z1 - u);
        var y = Math.max(this.baseIJ(Math.floor(Math.min(x, x0 + e1) / S), Math.floor(Math.min(z, z0 + e1) / S)), this.heightAt(Math.min(x, x0 + e1), Math.min(z, z0 + e1)));
        this.vfx._spawn(x, y + 0.02, z, (x - x0 - z1 / 2) * 0.4, op.rising ? 1.2 + Math.random() : 0.25, (z - z0 - z1 / 2) * 0.4, 0.5 + Math.random() * 0.4, 0.11, 0.02,
          this.cEm, this.cDk || (this.cDk = new this.THREE.Color(0x0e5a34)), 1.5, op.rising ? -0.6 : 1.2, 1);
      }
    }
    if (gone) { for (var g2 = 0; g2 < gone.length; g2++) delete cells[gone[g2]]; this.dirty = true; this.has = Object.keys(cells).length > 0; }
    // 重建次數：升降中每格畫面（土塊很多時每 0.03 秒）；只剩發光淡出時每 0.1 秒；停下來再補最後一次
    this.rbT = (this.rbT || 0) + dt; if (busy) this.late = true; else if (this.late) { this.late = false; this.dirty = true; }
    if (this.dirty || (busy && this.rbT >= (move ? (Object.keys(cells).length > 600 ? 0.03 : 0) : 0.1))) { this.rebuild(); this.rbT = 0; }
  };
  P.clear = function () { this.cells = {}; this.ops = []; this.has = false; this.rebuild(); };
  P.stats = function () { return { cells: Object.keys(this.cells).length }; };

  NS.EarthTerrain = EarthTerrain;
})(window);
