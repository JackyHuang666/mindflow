/*!
 * EarthTerrain — 地元素特殊技能的「可改變地形」：0.25 公尺細格的高度圖，一次改變 1m×1m 的土塊（練習場用；3D 學院之後再接）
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
  var STEP = 0.45, MORPH = 0.45, PLATE = 0.08, DROP = 1.5;

  var GRID_VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }";
  var GRID_FS = [
    "uniform vec3 uColor; uniform float uGlow; uniform float uTime; varying vec2 vUv;",
    "float line(float v, float w){ float d = min(v, 1.0 - v); return 1.0 - smoothstep(w * 0.5, w, d); }",
    "void main(){",
    "  float edge = max(line(vUv.x, 0.05), line(vUv.y, 0.05));",
    "  vec2 g = fract(vUv * 4.0); float inner = max(line(g.x, 0.06), line(g.y, 0.06));",
    "  float scan = smoothstep(0.08, 0.0, abs(fract(vUv.y - uTime * 0.9) - 0.5) - 0.42) * uGlow;",   // 掃描線（量測感）
    "  float a = edge * (0.35 + 0.6 * uGlow) + inner * (0.12 + 0.4 * uGlow) + 0.05 * uGlow + scan * 0.25;",
    "  gl_FragColor = vec4(uColor * (1.0 + 0.6 * uGlow), clamp(a, 0.0, 1.0));",
    "}"].join("\n");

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
  function crackCanvas() {
    var c = document.createElement("canvas"); c.width = c.height = 256; var g = c.getContext("2d");
    g.strokeStyle = "#ffffff"; g.lineCap = "round";
    for (var k = 0; k < 11; k++) {                              // 從中心往外的裂紋
      var a = k / 11 * Math.PI * 2 + rnd(-0.2, 0.2), r = 40, x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r;
      g.beginPath(); g.moveTo(x, y); g.lineWidth = 3.2;
      while (r < 122) { r += rnd(10, 20); a += rnd(-0.28, 0.28); x = 128 + Math.cos(a) * r; y = 128 + Math.sin(a) * r; g.lineTo(x, y); }
      g.stroke();
    }
    return c;
  }

  var S = 0.25, N = 4;            // 細格大小；一個土塊＝N×N 細格（1m×1m）

  function EarthTerrain(o) {
    var THREE = this.THREE = o.THREE;
    this.o = o; this.scene = o.scene; this.vfx = o.vfx;
    this.cells = {}; this.ops = []; this.t = 0; this.dirty = false;
    this.baseFn = o.base || null; this.baseCache = {};
    this.lifetime = o.lifetime || 0;                                 // 秒：改變的地形維持多久後自動恢復原狀（3D 學院＝60，多人共用的地圖不會被改壞；0＝不恢復）             // base(x, z)：原本地面的高度（3D 學院有高低起伏；練習場沒給＝0）
    var lin = function (c) { return new THREE.Color(c).convertSRGBToLinear(); };
    this.lin = lin; this.cEm = lin(EMERALD);
    var tex = function (cv) { var t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
    this.tSide = tex(rockCanvas("#7a5536", "#3e2a18", "#a07a52")); this.tTop = tex(rockCanvas("#8f7458", "#5a4530", "#b49a78"));
    this.mSolid = [new THREE.MeshStandardMaterial({ map: this.tTop, roughness: 0.9 }), new THREE.MeshStandardMaterial({ map: this.tSide, roughness: 0.95 })];
    this.solid = new THREE.Mesh(new THREE.BufferGeometry(), this.mSolid); this.solid.castShadow = true; this.solid.receiveShadow = true; this.solid.frustumCulled = false; this.scene.add(this.solid);
    // 表面網格（細格 0.25 m 的碧綠線，剛改變的地方比較亮）
    this.mGrid = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { uColor: { value: this.cEm.clone() }, uTime: { value: 0 } },
      vertexShader: "attribute float aGlow; varying vec2 vW; varying float vG; void main(){ vW = position.xz; vG = aGlow; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: "uniform vec3 uColor; uniform float uTime; varying vec2 vW; varying float vG;" +
        "float line(float v, float w){ float d = min(v, 1.0 - v); return 1.0 - smoothstep(w * 0.5, w, d); }" +
        "void main(){ vec2 g = fract(vW * 4.0); float l = max(line(g.x, 0.08), line(g.y, 0.08));" +
        " float scan = smoothstep(0.1, 0.0, abs(fract(vW.y * 0.5 - uTime * 0.8) - 0.5) - 0.42) * vG;" +
        " float a = l * (0.18 + 0.7 * vG) + 0.06 * vG + scan * 0.25; gl_FragColor = vec4(uColor * (1.0 + 0.6 * vG), clamp(a, 0.0, 1.0)); }" });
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
    // 地面裂紋（隆起、凹陷的瞬間出現，慢慢淡掉）
    this.tCrack = new THREE.CanvasTexture(crackCanvas());
    this.mCrack = new THREE.MeshBasicMaterial({ map: this.tCrack, color: lin(0x3a2a1a), transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    this.cracks = [];
    // 瞄準預覽：網格＋高度框（1m×1m）
    var box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
    this.gPlane = new THREE.PlaneGeometry(1, 1); this.gPlane.rotateX(-Math.PI / 2);
    this.pv = new THREE.Group(); this.pv.visible = false; this.scene.add(this.pv);
    this.pvGrid = new THREE.Mesh(this.gPlane, this.gridMat(1)); this.pvGrid.renderOrder = 18; this.pv.add(this.pvGrid);
    this.pvBox = new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: lin(EMERALD), transparent: true, opacity: 0.9, toneMapped: false, depthTest: false }));
    this.pvBox.renderOrder = 19; this.pv.add(this.pvBox);
    this.pvArrow = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.3, 4), new THREE.MeshBasicMaterial({ color: lin(EMERALD), transparent: true, opacity: 0.85, toneMapped: false, depthTest: false }));
    this.pvArrow.renderOrder = 19; this.pv.add(this.pvArrow);
    // 測量光束
    this.beamMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.035, 1, 6, 1, true), new THREE.MeshBasicMaterial({ color: lin(0x7dffc0), transparent: true, opacity: 0, toneMapped: false, depthWrite: false }));
    this.beamMesh.visible = false; this.beamMesh.renderOrder = 18; this.scene.add(this.beamMesh);
    this.beamT = 0;
  }
  var P = EarthTerrain.prototype;

  P.gridMat = function (glow) {
    return new this.THREE.ShaderMaterial({ vertexShader: GRID_VS, fragmentShader: GRID_FS, transparent: true, depthWrite: false, toneMapped: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { uColor: { value: this.cEm.clone() }, uGlow: { value: glow }, uTime: { value: 0 } } });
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
  P.groundBase = function (i, j) { var m = -Infinity; for (var a = 0; a < N; a++) for (var b = 0; b < N; b++) m = Math.max(m, this.baseIJ(i + a, j + b)); return m; };
  /** 指向 (x, z) 的土塊：以指向點為中心、對齊 0.25 m 網格的 1m×1m；i, j＝左下角細格 */
  P.cellAt = function (x, z) { var i = Math.round((x - 0.5) / S), j = Math.round((z - 0.5) / S); return { i: i, j: j, x: i * S + 0.5, z: j * S + 0.5 }; };
  /** 土塊範圍內最高的高度（往上疊的基準；有 0.25×0.25 重疊就算疊在上面） */
  P.heightIJ = function (i, j) { var m = -Infinity; for (var a = 0; a < N; a++) for (var b = 0; b < N; b++) m = Math.max(m, this.hAt(i + a, j + b)); return m; };
  P.heightAt = function (x, z) { return this.hAt(Math.floor(x / S), Math.floor(z / S)); };
  P.groundAt = function (x, z) { return this.heightAt(x, z); };
  P.limits = function (i, j) { return { min: this.o.noDig ? this.groundBase(i, j) : -Infinity, max: Infinity }; };   // noDig：原本的地面不能往下挖（3D 學院）
  /** 土塊範圍有沒有被站著的角色／怪獸佔用：actors＝[{ x, z, r }] */
  P.occupied = function (i, j, actors) {
    var x0 = i * S, z0 = j * S;
    for (var k = 0; k < actors.length; k++) {
      var a = actors[k]; if (!a) continue;
      var qx = Math.max(x0, Math.min(x0 + 1, a.x)), qz = Math.max(z0, Math.min(z0 + 1, a.z));
      if (Math.hypot(a.x - qx, a.z - qz) < (a.r || 0.3)) return a;
    }
    return null;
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

  /** 改變一個土塊（i, j＝左下角細格）：h＝施放後的高度；plate＝整平平台；fixed＝場景固定地形（直接成形） */
  P.shape = function (i, j, h, plate, quiet, fixed) {
    if (plate && Math.abs((h || 0) - this.groundBase(i, j)) < 0.01) h = this.groundBase(i, j) + PLATE;   // 整平原本的地面＝8 cm 石板平台
    for (var a = 0; a < N; a++) for (var b = 0; b < N; b++) {
      var k = this.key(i + a, j + b), b0 = this.baseIJ(i + a, j + b), c = this.cells[k] || (this.cells[k] = { i: i + a, j: j + b, h: b0, from: b0, to: b0, t: 1, plate: false, glow: 0 });
      c.plate = !!plate;
      if (fixed) { c.h = c.from = c.to = h; c.t = 1; c.glow = 0; c.fixed = true; }
      else { c.from = c.h; c.to = h; c.t = 0; c.glow = 1; c.fixed = false; c.reverting = false; c.expire = this.lifetime ? this.t + this.lifetime : 0; }
    }
    this.has = true; this.dirty = true;
    if (fixed) return;
    var x = i * S + 0.5, z = j * S + 0.5, rising = h >= this.heightIJ(i, j) - 0.01;
    this.ops.push({ i: i, j: j, t: 0, rising: rising, quiet: !!quiet });
    if (!quiet && this.vfx) {
      this.vfx.shockwave({ pos: new this.THREE.Vector3(x, Math.max(this.groundBase(i, j), h) + 0.05, z), color: EMERALD, r0: 0.3, r1: 1.1, dur: 0.45, opacity: 0.8 });
      if (!plate) this.crack(x, z);
    }
  };

  /** 依高度圖重建網格：頂面、側牆（和旁邊細格的高低差）、坑的 stencil 遮罩、網格線、輪廓線 */
  P.rebuild = function () {
    var THREE = this.THREE, cells = this.cells, self = this;
    var tp = [], tn = [], tu = [], sp = [], sn = [], su = [], gp = [], gg = [], mp = [], ep = [];
    function quad(P, Nn, U, a, b, c, d, n, ua, ub, uc, ud) {
      [a, b, c, a, c, d].forEach(function (v) { P.push(v[0], v[1], v[2]); Nn.push(n[0], n[1], n[2]); });
      [ua, ub, uc, ua, uc, ud].forEach(function (t) { U.push(t[0], t[1]); });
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
    var sg = geo(this.solid, tp.concat(sp), tn.concat(sn), tu.concat(su));
    sg.addGroup(0, tp.length / 3, 0); sg.addGroup(tp.length / 3, sp.length / 3, 1);
    geo(this.grid, gp, null, null, ["aGlow", gg]);
    geo(this.mask, mp);
    geo(this.edges, ep);
    this.dirty = false;
  };

  /** 瞄準預覽：target＝施放後的高度（Z），base＝目前高度；ok＝false 顯示紅色（太遠、有角色） */
  P.preview = function (cell, target, base, ok) {
    if (!cell) { this.pv.visible = false; return; }
    if (base == null) base = this.heightIJ(cell.i, cell.j);
    this.pv.visible = true; this.pv.position.set(cell.x, 0, cell.z);
    var col = ok === false ? this.cBad || (this.cBad = this.lin(0xff5a3a)) : this.cEm;
    this.pvGrid.material.uniforms.uColor.value.copy(col); this.pvBox.material.color.copy(col); this.pvArrow.material.color.copy(col);
    this.pvGrid.position.y = target + 0.02;                        // 網格＝施放後的表面（XY 平面）
    var top = Math.max(target, base), bot = Math.min(target, base);
    this.pvBox.position.y = bot; this.pvBox.scale.set(1.02, Math.max(0.02, top - bot), 1.02);   // 框＝增加／減少的空間（Z）
    var d = target - base;
    this.pvArrow.visible = Math.abs(d) > 0.01;
    this.pvArrow.position.y = top + 0.35; this.pvArrow.rotation.z = d < 0 ? Math.PI : 0;
  };
  P.crack = function (x, z, y) {
    var THREE = this.THREE, m = this.cracks.filter(function (q) { return q.t <= 0; })[0];
    if (!m) {
      if (this.cracks.length >= 4) m = this.cracks[0];
      else { var mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.8).rotateX(-Math.PI / 2), this.mCrack.clone()); mesh.renderOrder = 14; this.scene.add(mesh); m = { mesh: mesh, t: 0 }; this.cracks.push(m); }
    }
    m.mesh.position.set(x, (y != null ? y : this.baseFn ? this.baseFn(x, z) || 0 : 0) + 0.008, z); m.mesh.rotation.y = Math.random() * 6.28; m.mesh.visible = true; m.t = 2.6;
  };
  P.beam = function (from, to) {
    var m = this.beamMesh, d = to.clone().sub(from), L = d.length();
    m.position.copy(from).addScaledVector(d, 0.5); m.scale.set(1, L, 1);
    m.quaternion.setFromUnitVectors(new this.THREE.Vector3(0, 1, 0), d.normalize());
    m.visible = true; this.beamT = 0.35;
    if (this.vfx) this.vfx.burst({ pos: to, count: 18, speed: [0.4, 1.4], life: [0.3, 0.6], size: [0.09, 0.02], color: [0x9fffd0, EMERALD_D], up: 0.8, drag: 2 });
  };

  P.update = function (dt) {
    this.t += dt; this.mGrid.uniforms.uTime.value = this.t;
    if (this.pv.visible) { this.pvGrid.material.uniforms.uTime.value = this.t; this.pvGrid.material.uniforms.uGlow.value = 0.75 + Math.sin(this.t * 8) * 0.25; }
    if (this.beamT > 0) { this.beamT -= dt; var bm = this.beamMesh; bm.material.opacity = Math.max(0, this.beamT / 0.35) * 0.95; bm.scale.x = bm.scale.z = 0.6 + this.beamT * 2; if (this.beamT <= 0) bm.visible = false; }
    for (var q = 0; q < this.cracks.length; q++) { var cr = this.cracks[q]; if (cr.t <= 0) continue; cr.t -= dt; cr.mesh.material.opacity = Math.min(1, cr.t / 1.2) * 0.75; if (cr.t <= 0) cr.mesh.visible = false; }
    var cells = this.cells, busy = false, gone = null;
    for (var k in cells) {
      var c = cells[k];
      if (c.expire && !c.reverting && this.t >= c.expire) {          // 時間到：平滑回到原本的地面
        c.reverting = true; c.from = c.h; c.to = this.baseIJ(c.i, c.j); c.t = 0; c.plate = false; c.glow = 0.6;
      }
      if (c.reverting && c.t >= 1) { (gone || (gone = [])).push(k); continue; }
      if (c.t < 1) {
        c.t = Math.min(1, c.t + dt / MORPH);
        var e = c.t < 0.5 ? 2 * c.t * c.t : 1 - Math.pow(-2 * c.t + 2, 2) / 2;   // easeInOut：平滑升降
        c.h = c.from + (c.to - c.from) * e; busy = true;
      }
      if (c.glow > 0) { c.glow = Math.max(0, c.glow - dt * 0.7); busy = true; }
    }
    // 升降中：土塊邊緣冒出綠色光粒子（隆起往上飄、凹陷往下落）
    for (var n = this.ops.length - 1; n >= 0; n--) {
      var op = this.ops[n]; op.t += dt / MORPH;
      if (op.t >= 1) { this.ops.splice(n, 1); continue; }
      if (this.vfx && !op.quiet && Math.random() < dt * 60) {
        var s = Math.random() * 4, u = s % 1, side = Math.floor(s), x0 = op.i * S, z0 = op.j * S;
        var x = x0 + (side === 0 ? u : side === 1 ? 1 : side === 2 ? 1 - u : 0), z = z0 + (side === 0 ? 0 : side === 1 ? u : side === 2 ? 1 : 1 - u);
        var y = Math.max(this.baseIJ(Math.floor(Math.min(x, x0 + 0.99) / S), Math.floor(Math.min(z, z0 + 0.99) / S)), this.heightAt(Math.min(x, x0 + 0.99), Math.min(z, z0 + 0.99)));
        this.vfx._spawn(x, y + 0.02, z, (x - x0 - 0.5) * 0.4, op.rising ? 1.2 + Math.random() : 0.25, (z - z0 - 0.5) * 0.4, 0.5 + Math.random() * 0.4, 0.11, 0.02,
          this.cEm, this.cDk || (this.cDk = new this.THREE.Color(0x0e5a34)), 1.5, op.rising ? -0.6 : 1.2, 1);
      }
    }
    if (gone) { for (var g2 = 0; g2 < gone.length; g2++) delete cells[gone[g2]]; this.dirty = true; this.has = Object.keys(cells).length > 0; }
    if (busy || this.dirty) this.rebuild();
  };
  P.clear = function () { this.cells = {}; this.ops = []; this.has = false; this.rebuild(); };
  P.stats = function () { return { cells: Object.keys(this.cells).length }; };

  NS.EarthTerrain = EarthTerrain;
})(window);
