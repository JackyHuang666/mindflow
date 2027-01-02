/*!
 * MFWorld Boulders — 3D 學院可以搬的石頭（地元素「巨岩搬運」，2026-12-27）
 *   岸邊、草地上的石頭改用 c.looseStone(...)（參數同 c.put，最後多一個 { g 地面高度, h 露出高度, r 碰撞半徑 }）登記：
 *     平常：同一種石頭一個 InstancedMesh（不和地形合併）；太小的（半徑不到 0.42 公尺）照舊用 c.put，不能搬。
 *     被舉起：藏掉那一個實例，換成單獨的網格（紋路固定在石頭上，不會跟著移動滑動）。
 *     放下後 2 分鐘：自動回到原本的位置（多人共用的地圖不會被改壞，和大地藍圖同一個規則）；玩家站在旁邊時先等一下。
 *   c.liftStones：給 CharacterSkillSystem 的 liftObjects；c.stoneTick(dt, 玩家位置)：每幀呼叫。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld, P = NS.Ctx.prototype, MIN = 0.42, BACK = 120;

  P.looseStone = function (geo, mat, x, y, z, ry, sx, sy, sz, opt, rx, rz, info) {
    if (Math.max(sx, sz) < MIN || !info) { this.put(geo, mat, x, y, z, ry, sx, sy, sz, opt, rx, rz); return null; }
    var T = this.THREE, self = this, L = this.liftStones;
    if (!L) { L = this.liftStones = []; (this.lateJobs || (this.lateJobs = [])).push(function () { self.buildStones(); }); }
    var m = new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0, "YXZ")), new T.Vector3(sx, sy, sz));
    var ob = { id: "stone" + L.length, name: "巨石", kind: "boulder", asleep: true, x: x, y: info.g, z: z, r: info.r, h: info.h, mesh: null, col: info.col || null, home: { x: x, y: info.g, z: z }, m0: m, geo: geo, mat: typeof mat === "string" ? this.mat(mat) : mat, cast: !(opt && opt.cast === false), left: 0 };
    ob.wake = function () { self.wakeStone(ob); }; ob.onState = function (s) { self.stoneState(ob, s); };
    L.push(ob); return ob;
  };
  /** 地圖蓋好後：同幾何、同材質的石頭合成一個 InstancedMesh */
  P.buildStones = function () {
    var T = this.THREE, G = {}, self = this;
    this.liftStones.forEach(function (o) { var k = o.geo.uuid + o.mat.uuid + o.cast; (G[k] || (G[k] = [])).push(o); });
    Object.keys(G).forEach(function (k) {
      var a = G[k], im = new T.InstancedMesh(a[0].geo, a[0].mat, a.length); im.name = "liftStones"; im.frustumCulled = false; im.castShadow = a[0].cast; im.receiveShadow = true;
      a.forEach(function (o, i) { o.im = im; o.i = i; im.setMatrixAt(i, o.m0); }); im.instanceMatrix.needsUpdate = true; self.live.add(im);
    });
  };
  P.wakeStone = function (o) {
    if (o.mesh) return; var T = this.THREE, g = o.geo.index ? o.geo.toNonIndexed() : o.geo.clone(), tri = o.mat.userData.tri;
    g.applyMatrix4(o.m0);
    if (tri) { g.setAttribute("aHP", g.attributes.position.clone()); g.setAttribute("aHN", g.attributes.normal.clone()); }      // 原本位置的座標：石材紋路用它算
    g.translate(-o.home.x, -o.home.y, -o.home.z);
    o.mesh = new T.Mesh(g, tri ? this.triRock(Object.assign({}, tri, { home: 1 })) : o.mat); o.mesh.name = "liftStone"; o.mesh.castShadow = !this.low; o.mesh.receiveShadow = true;
    o.mesh.position.set(o.x, o.y, o.z); this.live.add(o.mesh);
    o.im.setMatrixAt(o.i, new T.Matrix4().makeScale(0, 0, 0)); o.im.instanceMatrix.needsUpdate = true; o.asleep = false;
  };
  P.stoneState = function (o, s) {
    if (s === "up") { if (o.col) o.col.x = o.col.z = 1e7; return; }                     // 舉起來：不擋路
    if (!o.col) this.phys.circles.push(o.col = {}); o.col.x = o.x; o.col.z = o.z; o.col.r = o.r * 0.9; o.col.base = o.y - 0.5; o.col.top = o.y + Math.max(0.45, o.h); o.left = BACK;
  };
  P.stoneTick = function (dt, pos) {
    var L = this.liftStones; if (!L) return;
    for (var i = 0; i < L.length; i++) {
      var o = L[i]; if (o.gone && !o.held && !o.flying) { if (o.back) o.back(); L.splice(i--, 1); continue; } if (o.asleep || o.held || o.flying) continue; o.left -= dt; if (o.left > 0) continue;
      if (Math.hypot(pos.x - o.home.x, pos.z - o.home.z) < o.r + 1.5 || Math.hypot(pos.x - o.x, pos.z - o.z) < o.r + 1.5) continue;      // 玩家在旁邊：等他走開
      if (o.back) { o.back(); o.resync(); continue; }
      this.live.remove(o.mesh); o.mesh.geometry.dispose(); o.mesh = null; o.asleep = true; o.x = o.home.x; o.y = o.home.y; o.z = o.home.z;
      o.im.setMatrixAt(o.i, o.m0); o.im.instanceMatrix.needsUpdate = true;
      if (o.col0) Object.assign(o.col, o.col0); else if (o.col) { this.phys.circles.splice(this.phys.circles.indexOf(o.col), 1); o.col = null; }
    }
  };
  /** GM 素材庫擺放的石頭（world-layout.js）：it＝佈置物件、FE＝渲染場、sync＝佈置的同步函式（重算位置與碰撞）。規則同上：放下 2 分鐘後回原位，佈置存檔不受影響 */
  P.gmStone = function (it, FE, sync) {
    var self = this, T = this.THREE, L = this.liftStones || (this.liftStones = []), A = FE.geometryOf(it.d.a, 0), b = A.geo.boundingBox, o = { id: "gm" + (this._gmN = (this._gmN || 0) + 1), name: it.eco.t.def.name, kind: "boulder", asleep: true, mesh: null, home: {}, left: 0 };
    o.place = function () {                                          // GM 移動、縮放後：更新原位
      if (o.mesh && !o.held && !o.flying) o.back(); var d = it.d, s = d.s; o.home = { x: d.x, y: d.y, z: d.z }; o.r = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2 * 0.9 * s; o.h = b.max.y * s; if (o.asleep) { o.x = d.x; o.y = d.y; o.z = d.z; }
    };
    o.wake = function () {
      if (o.mesh) return; var m = o.mesh = new T.Mesh(A.geo, A.mat); m.name = "liftStone"; m.scale.setScalar(it.d.s); m.rotation.y = it.d.r * Math.PI / 180; m.position.set(o.x, o.y, o.z); m.castShadow = !self.low; m.receiveShadow = true; self.live.add(m); FE.hide(it.eco, true); o.asleep = false;
    };
    o.onState = function (s) {
      if (s === "up") { it.phys.forEach(function (c) { c.x = c.z = 1e7; }); return; }
      var y = o.mesh.rotation.y, c = Math.cos(y), n = Math.sin(y), k = it.d.s; o.mesh.rotation.set(0, y, 0); it.phys.forEach(function (q, i) { var e = it.base[i]; q.x = o.x + (e.x * c + e.z * n) * k; q.z = o.z + (-e.x * n + e.z * c) * k; q.base = o.y + e.b * k; q.top = o.y + e.t * k; }); o.left = BACK;
    };
    o.back = function () { if (o.mesh) { self.live.remove(o.mesh); o.mesh = null; } if (it.eco) FE.hide(it.eco, false); o.asleep = true; o.x = o.home.x; o.y = o.home.y; o.z = o.home.z; };      // 幾何、材質是共用的，不釋放
    o.resync = function () { sync(it); };
    o.place(); L.push(o);
    return { place: o.place, gone: function () { o.gone = true; if (!o.held && !o.flying) { o.back(); var i = L.indexOf(o); if (i >= 0) L.splice(i, 1); } }, ob: o };
  };
  /** 記住原本的碰撞（addStone、addCircleObstacle 建好後呼叫） */
  P.stoneCol = function (o, c) { if (o && c) { o.col = c; o.col0 = { x: c.x, z: c.z, r: c.r, base: c.base, top: c.top }; } };
})(window);
