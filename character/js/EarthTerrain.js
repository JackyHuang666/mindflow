/*!
 * EarthTerrain — 地元素特殊技能的「可改變地形」：1 公尺方格的高度圖（練習場用；3D 學院之後再接）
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

  function EarthTerrain(o) {
    var THREE = this.THREE = o.THREE;
    this.o = o; this.scene = o.scene; this.vfx = o.vfx; this.max = o.max || 32;
    this.cells = {}; this.order = []; this.t = 0; this.fx = [];
    var lin = function (c) { return new THREE.Color(c).convertSRGBToLinear(); };
    this.cEm = lin(EMERALD);
    // 共用幾何與材質
    var box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0); this.gBox = box;
    var pit = new THREE.BoxGeometry(1, 1, 1); pit.translate(0, -0.5, 0);
    pit.clearGroups(); pit.addGroup(0, 12, 0); pit.addGroup(24, 12, 0); pit.addGroup(18, 6, 1);   // 四面牆＋底（不要頂面）
    this.gPit = pit;
    var tex = function (cv) { var t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t; };
    this.tSide = tex(rockCanvas("#7a5536", "#3e2a18", "#a07a52")); this.tTop = tex(rockCanvas("#8f7458", "#5a4530", "#b49a78"));
    var side = new THREE.MeshStandardMaterial({ map: this.tSide, roughness: 0.95 }), top = new THREE.MeshStandardMaterial({ map: this.tTop, roughness: 0.9 });
    this.mRock = [side, side, top, side, side, side];
    var pw = new THREE.MeshStandardMaterial({ map: this.tSide, color: lin(0x9a8a7a), roughness: 1, side: THREE.BackSide });
    this.mPit = [pw, new THREE.MeshStandardMaterial({ map: this.tTop, color: lin(0x6a5a4a), roughness: 1, side: THREE.BackSide })];
    // 地面裂紋（隆起、凹陷的瞬間出現，慢慢淡掉）
    this.tCrack = new THREE.CanvasTexture(crackCanvas());
    this.mCrack = new THREE.MeshBasicMaterial({ map: this.tCrack, color: lin(0x3a2a1a), transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    this.cracks = [];
    this.gPlane = new THREE.PlaneGeometry(1, 1); this.gPlane.rotateX(-Math.PI / 2);
    // 挖坑：遮罩寫入 stencil，地面在 stencil＝1 的地方不畫
    this.mMask = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    this.mMask.stencilWrite = true; this.mMask.stencilRef = 1; this.mMask.stencilFunc = THREE.AlwaysStencilFunc; this.mMask.stencilZPass = THREE.ReplaceStencilOp;
    if (o.ground) {
      var gm = o.ground.material; gm.stencilWrite = true; gm.stencilRef = 1; gm.stencilFunc = THREE.NotEqualStencilFunc;
      gm.stencilZPass = THREE.KeepStencilOp; gm.stencilFail = THREE.KeepStencilOp; gm.stencilZFail = THREE.KeepStencilOp; gm.needsUpdate = true;
    }
    this.mEdge = new THREE.LineBasicMaterial({ color: lin(EMERALD), transparent: true, opacity: 0.9, toneMapped: false });
    this.gEdge = new THREE.EdgesGeometry(box);
    // 瞄準預覽：網格＋高度框
    this.pv = new THREE.Group(); this.pv.visible = false; this.scene.add(this.pv);
    this.pvGrid = new THREE.Mesh(this.gPlane, this.gridMat(1)); this.pvGrid.renderOrder = 18; this.pv.add(this.pvGrid);
    this.pvBox = new THREE.LineSegments(this.gEdge, new THREE.LineBasicMaterial({ color: lin(EMERALD), transparent: true, opacity: 0.9, toneMapped: false, depthTest: false }));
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
  P.cellAt = function (x, z) { var i = Math.floor(x), j = Math.floor(z); return { i: i, j: j, x: i + 0.5, z: j + 0.5 }; };
  P.heightIJ = function (i, j) { var c = this.cells[this.key(i, j)]; return c ? c.h : 0; };
  P.heightAt = function (x, z) { return this.heightIJ(Math.floor(x), Math.floor(z)); };
  P.groundAt = function (x, z) { return this.heightAt(x, z); };

  /** 角色碰撞：周圍 3×3 格中，比腳下高出一個台階以上的格子當成方塊推開；
   *  站在地上時，比腳下低超過 1.5 m 的格子也擋住（不會從高台走下去摔落） */
  P.collide = function (P2, v, r, ctrl) {
    if (!this.order.length) return;
    var ci = Math.floor(P2.x), cj = Math.floor(P2.z), lim = P2.y + STEP, low = ctrl && ctrl.grounded ? P2.y - DROP - 0.01 : -1e9;
    for (var di = -1; di <= 1; di++) for (var dj = -1; dj <= 1; dj++) {
      var i = ci + di, j = cj + dj, hh = this.heightIJ(i, j); if (hh <= lim && hh >= low) continue;
      var qx = Math.max(i, Math.min(i + 1, P2.x)), qz = Math.max(j, Math.min(j + 1, P2.z)), ex = P2.x - qx, ez = P2.z - qz, d = Math.hypot(ex, ez);
      if (d >= r) continue;
      if (d < 1e-6) {                                          // 中心進到格子裡：從最近的邊推出去
        var e = [P2.x - i, i + 1 - P2.x, P2.z - j, j + 1 - P2.z], k = e.indexOf(Math.min.apply(null, e));
        ex = [-1, 1, 0, 0][k]; ez = [0, 0, -1, 1][k]; P2.x += ex * (e[k] + r); P2.z += ez * (e[k] + r);
      } else { ex /= d; ez /= d; P2.x = qx + ex * r; P2.z = qz + ez * r; }
      var vn = v.x * ex + v.z * ez; if (vn < 0) { v.x -= vn * ex; v.z -= vn * ez; }
    }
  };
  /** 投射物：這點是否在隆起的岩塊裡 */
  P.solidAt = function (x, y, z) { var h = this.heightAt(x, z); return h > 0.2 && y < h; };

  P.cell = function (i, j) {
    var k = this.key(i, j), c = this.cells[k], THREE = this.THREE;
    if (c) return c;
    c = { i: i, j: j, h: 0, from: 0, to: 0, t: 1, plate: false, glow: 1 };
    var x = i + 0.5, z = j + 0.5;
    c.rock = new THREE.Mesh(this.gBox, this.mRock); c.rock.position.set(x, 0, z); c.rock.castShadow = true; c.rock.receiveShadow = true; c.rock.visible = false;
    c.edge = new THREE.LineSegments(this.gEdge, this.mEdge); c.rock.add(c.edge);
    c.pit = new THREE.Mesh(this.gPit, this.mPit); c.pit.position.set(x, 0, z); c.pit.receiveShadow = true; c.pit.visible = false; c.pit.renderOrder = -2;
    c.mask = new THREE.Mesh(this.gPlane, this.mMask); c.mask.position.set(x, 0.002, z); c.mask.renderOrder = -10; c.mask.visible = false;
    c.grid = new THREE.Mesh(this.gPlane, this.gridMat(1)); c.grid.position.set(x, 0.01, z); c.grid.renderOrder = 15;
    [c.rock, c.pit, c.mask, c.grid].forEach(function (m) { this.scene.add(m); }, this);
    this.cells[k] = c; this.order.push(c);
    var free = this.order.filter(function (q) { return !q.fixed && !q.dying; });   // 場景固定的地形（fixed）不算在上限內
    if (free.length > this.max) { var old = free[0]; this.shape(old.i, old.j, 0, false, true); }
    return c;
  };
  /** 改變一格：h 公尺（正＝隆起、負＝凹陷）；plate＝整平平台 */
  P.shape = function (i, j, h, plate, quiet, fixed) {
    var c = this.cell(i, j);
    if (fixed) { c.fixed = true; c.h = c.from = c.to = plate ? PLATE : h; c.t = 1; c.plate = !!plate; c.glow = 0; this.apply(c); return c; }   // 場景地形：直接成形
    c.fixed = false;
    if (plate && Math.abs(h || 0) < 0.01) h = PLATE;               // 整平：原本是平地＝8 cm 石板；已經隆起／凹陷＝維持高度、表面變成平台網格
    c.from = c.h; c.to = h; c.t = 0; c.plate = !!plate; c.glow = 1; c.quiet = !!quiet; c.dying = !plate && h === 0;
    var idx = this.order.indexOf(c); if (idx >= 0 && !c.dying) { this.order.splice(idx, 1); this.order.push(c); }   // 最近改的放最後
    if (!quiet && this.vfx) {
      var p = new this.THREE.Vector3(i + 0.5, Math.max(0, c.from) + 0.05, j + 0.5);
      this.vfx.shockwave({ pos: p, color: EMERALD, r0: 0.3, r1: 1.1, dur: 0.45, opacity: 0.8 });
      if (!plate) this.crack(i + 0.5, j + 0.5);
    }
    return c;
  };
  P.apply = function (c) {
    var h = c.h, up = h > 0.004, dn = h < -0.004;
    c.rock.visible = up; if (up) c.rock.scale.y = h;
    c.pit.visible = dn; c.mask.visible = dn; if (dn) c.pit.scale.y = -h;
    c.grid.position.y = h + (dn ? 0.004 : 0.006);
    c.edge.material = this.mEdge;
  };
  /** 瞄準預覽：cell＝null 隱藏；target＝施放後的高度（Z），base＝目前高度；ok＝false 顯示紅色（太遠） */
  P.preview = function (cell, target, base, ok) {
    if (!cell) { this.pv.visible = false; return; }
    if (base == null) base = this.heightIJ(cell.i, cell.j);
    this.pv.visible = true; this.pv.position.set(cell.x, 0, cell.z);
    var col = ok === false ? this.cBad || (this.cBad = new this.THREE.Color(0xff5a3a).convertSRGBToLinear()) : this.cEm;
    this.pvGrid.material.uniforms.uColor.value.copy(col); this.pvBox.material.color.copy(col); this.pvArrow.material.color.copy(col);
    this.pvGrid.position.y = target + 0.02;                        // 網格＝施放後的表面（XY 平面）
    var top = Math.max(target, base), bot = Math.min(target, base);
    this.pvBox.position.y = bot; this.pvBox.scale.set(1.02, Math.max(0.02, top - bot), 1.02);   // 框＝增加／減少的空間（Z）
    var d = target - base;
    this.pvArrow.visible = Math.abs(d) > 0.01;
    this.pvArrow.position.y = d < 0 ? top + 0.35 : top + 0.35;
    this.pvArrow.rotation.z = d < 0 ? Math.PI : 0;
  };
  /** 這格施放後的高度範圍：沒有上下限（每一格都是從地面連上來的柱體，一定和地面或旁邊的格子連著，可以一直往上疊、往下挖） */
  P.limits = function () { return { min: -Infinity, max: Infinity }; };
  /** 方格 (i, j) 有沒有被站著的角色／怪獸佔用：actors＝[{ x, z, r }] */
  P.occupied = function (i, j, actors) {
    for (var k = 0; k < actors.length; k++) {
      var a = actors[k]; if (!a) continue;
      var qx = Math.max(i, Math.min(i + 1, a.x)), qz = Math.max(j, Math.min(j + 1, a.z));
      if (Math.hypot(a.x - qx, a.z - qz) < (a.r || 0.3)) return a;
    }
    return null;
  };
  P.crack = function (x, z) {
    var THREE = this.THREE, m = this.cracks.filter(function (q) { return q.t <= 0; })[0];
    if (!m) {
      if (this.cracks.length >= 4) m = this.cracks[0];
      else { var mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.8).rotateX(-Math.PI / 2), this.mCrack.clone()); mesh.renderOrder = 14; this.scene.add(mesh); m = { mesh: mesh, t: 0 }; this.cracks.push(m); }
    }
    m.mesh.position.set(x, 0.008, z); m.mesh.rotation.y = Math.random() * 6.28; m.mesh.visible = true; m.t = 2.6;
  };
  P.beam = function (from, to) {
    var m = this.beamMesh, d = to.clone().sub(from), L = d.length();
    m.position.copy(from).addScaledVector(d, 0.5); m.scale.set(1, L, 1);
    m.quaternion.setFromUnitVectors(new this.THREE.Vector3(0, 1, 0), d.normalize());
    m.visible = true; this.beamT = 0.35;
    if (this.vfx) this.vfx.burst({ pos: to, count: 18, speed: [0.4, 1.4], life: [0.3, 0.6], size: [0.09, 0.02], color: [0x9fffd0, EMERALD_D], up: 0.8, drag: 2 });
  };

  P.update = function (dt) {
    this.t += dt;
    if (this.pv.visible) { this.pvGrid.material.uniforms.uTime.value = this.t; this.pvGrid.material.uniforms.uGlow.value = 0.75 + Math.sin(this.t * 8) * 0.25; }
    if (this.beamT > 0) { this.beamT -= dt; var bm = this.beamMesh; bm.material.opacity = Math.max(0, this.beamT / 0.35) * 0.95; bm.scale.x = bm.scale.z = 0.6 + this.beamT * 2; if (this.beamT <= 0) bm.visible = false; }
    for (var q = 0; q < this.cracks.length; q++) { var cr = this.cracks[q]; if (cr.t <= 0) continue; cr.t -= dt; cr.mesh.material.opacity = Math.min(1, cr.t / 1.2) * 0.75; if (cr.t <= 0) cr.mesh.visible = false; }
    var vfx = this.vfx, gone = [];
    for (var n = 0; n < this.order.length; n++) {
      var c = this.order[n];
      if (c.t < 1) {
        c.t = Math.min(1, c.t + dt / MORPH);
        var e = c.t < 0.5 ? 2 * c.t * c.t : 1 - Math.pow(-2 * c.t + 2, 2) / 2;   // easeInOut：平滑升降
        c.h = c.from + (c.to - c.from) * e;
        this.apply(c);
        if (vfx && !c.quiet && Math.random() < dt * 60) {          // 邊緣冒出綠色光粒子（隆起往上飄、凹陷往下落）
          var s = Math.random() * 4, u = s % 1, side = Math.floor(s), x = c.i + (side === 0 ? u : side === 1 ? 1 : side === 2 ? 1 - u : 0), z = c.j + (side === 0 ? 0 : side === 1 ? u : side === 2 ? 1 : 1 - u);
          var rising = c.to >= c.from, y = Math.max(0, c.h);
          vfx._spawn(x, y + 0.02, z, (x - c.i - 0.5) * 0.4, rising ? 1.2 + Math.random() : 0.25, (z - c.j - 0.5) * 0.4, 0.5 + Math.random() * 0.4, 0.11, 0.02,
            this.cEm, new this.THREE.Color(0x0e5a34), 1.5, rising ? -0.6 : 1.2, 1);
        }
        if (c.t >= 1 && c.dying) gone.push(c);
      }
      var rest = c.dying ? 0 : 0.12;                             // 結束後保留細細的碧綠網格（沉穩的幾何光暈）
      if (c.glow > rest) c.glow = Math.max(rest, c.glow - dt * 0.7);
      var gm = c.grid.material.uniforms; gm.uGlow.value = c.glow; gm.uTime.value = this.t;
      c.grid.visible = c.glow > 0.01;
    }
    for (var g = 0; g < gone.length; g++) this.remove(gone[g]);
  };
  P.remove = function (c) {
    [c.rock, c.pit, c.mask, c.grid].forEach(function (m) { this.scene.remove(m); }, this);
    c.grid.material.dispose();
    delete this.cells[this.key(c.i, c.j)];
    var k = this.order.indexOf(c); if (k >= 0) this.order.splice(k, 1);
  };
  P.clear = function () { var self = this; this.order.slice().forEach(function (c) { self.remove(c); }); };
  P.stats = function () { return { cells: this.order.length }; };

  NS.EarthTerrain = EarthTerrain;
})(window);
