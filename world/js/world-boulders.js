/*!
 * MFWorld Boulders — 3D 學院可以搬的石頭（地元素「巨岩搬運」，2026-12-27）
 *   2027-01-02：河岸、瀑布、草地的石頭全部換成素材庫的新石頭（?oldstone=1 可看回舊石頭比較，舊石頭不能搬）。
 *   岸邊、草地上的石頭用 c.looseStone(...)（參數同 c.put，最後多一個 { g 地面高度, h 露出高度, r 碰撞半徑 }）登記；瀑布口、碎石用 c.rockPut(...)（參數同 c.put）：
 *     平常：依距離換模、鏡頭外不畫；太小的（半徑不到 0.42 公尺）不能搬。
 *     被舉起：藏掉那一個實例，換成單獨的網格（紋路固定在石頭上，不會跟著移動滑動）。
 *     放下後 2 分鐘：自動回到原本的位置（多人共用的地圖不會被改壞，和大地藍圖同一個規則）；玩家站在旁邊時先等一下。
 *   c.liftStones：給 CharacterSkillSystem 的 liftObjects；c.stoneTick(dt, 玩家位置)：每幀呼叫。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld, P = NS.Ctx.prototype, MIN = 0.42, BACK = 120;

  /* ── 石頭的外觀：素材庫的新石頭（world-eco-rocks.js），每顆 ≤100 面 ──
     近景 4 種：封底岩塊（瀑布、斜放的都用它）、苔蘚巨石、河岸圓石、崖壁方岩；中景、遠景全部共用封底岩塊的低面數版 → 整張地圖最多 6 次繪製（電腦近景另有影子）。
     崖壁岩塊另有 3 種（近 80 面），中、遠景共用一種（48、20 面）→ 最多 5 次繪製，近景有影子。
     每顆存「要佔多大」，近、中、遠各算好一個矩陣；每幀依距離換、鏡頭外不畫（stoneDraw）。 */
  var KIND = [["river_c", 1], ["moss", 1], ["river", 1], ["block", 1], ["cliff0", 1], ["cliff1", 1], ["cliff2", 1]], ROCKN = 4, DIST = [20, 55], NEW = function () { return !!(NS.eco && NS.eco.rockShared) && !/[?&]oldstone=1(&|$)/.test(w.location.search); };
  function field(c) {
    if (c.stones) return c.stones; var T = c.THREE, E = NS.eco, F = c.stones = { recs: [], im: null, dirty: true, n: [] };
    F.geo = KIND.map(function (k) { return E.rockGeo(T, k[0], 0); }); F.geo.push(E.rockGeo(T, "river_c", 1), E.rockGeo(T, "river_c", 2), E.rockGeo(T, "cliff0", 1), E.rockGeo(T, "cliff0", 2));
    (c.lateJobs || (c.lateJobs = [])).push(function () {
      E.rockShared(T).then(function (mat) {
        var cap = F.geo.map(function (g, i) { return i < KIND.length ? F.recs.filter(function (r) { return r.k === i; }).length : F.recs.filter(function (r) { return (r.k >= ROCKN) === (i >= KIND.length + 2); }).length; });
        F.im = F.geo.map(function (g, i) {
          var im = new T.InstancedMesh(g, mat, Math.max(1, cap[i])); im.name = "stones:" + i; im.count = 0; im.visible = false; im.frustumCulled = false; im.instanceMatrix.setUsage(T.DynamicDrawUsage); im.userData.noChunk = true;
          im.receiveShadow = true; im.castShadow = !c.low && (i < KIND.length ? i >= ROCKN || !c.phone : i === KIND.length + 2); c.live.add(im); return im;
        }); F.dirty = true;
        if (NS.liveNative) F.recs.forEach(function (r) {                    // GM 佈置模式：地圖上的石頭也能刪除（外觀、碰撞、巨岩搬運一起拿掉）
          if (r.R < 0.3 || r.k >= ROCKN) return;                            // 崖壁岩塊是島的一部分，不開放刪除
          var ob = (c.liftStones || []).filter(function (o) { return o.rec === r; })[0];
          NS.liveNative.add({ kind: "stone", name: "石頭", id: "stone@" + r.x.toFixed(1) + "," + r.y.toFixed(1) + "," + r.z.toFixed(1), tol: 0.3, x: r.x, y: r.y - r.R * 0.4, z: r.z, pick: r.R * 0.8, ring: Math.max(0.4, r.R), h: r.R,
            set: function (k) {
              if (ob && ob.mesh) { c.live.remove(ob.mesh); ob.mesh.geometry.dispose(); ob.mesh = null; ob.asleep = true; ob.x = ob.home.x; ob.y = ob.home.y; ob.z = ob.home.z; if (ob.col && ob.col0) Object.assign(ob.col, ob.col0); }
              r.hide = k; F.dirty = true; if (!ob) return; var L = c.liftStones, i = L.indexOf(ob); if (k && i >= 0) L.splice(i, 1); else if (!k && i < 0) L.push(ob);
              if (ob.col) ob.col.x = k ? 1e7 : (ob.col0 || ob.home).x;
            } }, c.phys);
        });
      }).catch(function (e) { w.console.error("石頭材質載入失敗", e); });
    });
    return F;
  }
  /** 登記一顆：b = { x, z, ry, rx 半寬, rz 半深, tx, tz 傾斜, g＋h（放在地上：地面高度、露出高度）或 y＋ry2（懸空、斜放：中心高度、半高） } */
  function addRec(c, k, b) {
    var T = c.THREE, F = field(c), q = b.q || new T.Quaternion().setFromEuler(new T.Euler(b.tx || 0, b.ry || 0, b.tz || 0, "YXZ")), fa = KIND.length + (k >= ROCKN ? 2 : 0), M = [k, fa, fa + 1].map(function (gi) {
      var B = F.geo[gi].boundingBox, sx = b.rx * 2 / (B.max.x - B.min.x), sz = b.rz * 2 / (B.max.z - B.min.z), sy = b.g != null ? b.h / B.max.y : b.ry2 * 2 / (B.max.y - B.min.y);
      var m = new T.Matrix4().compose(new T.Vector3(b.x, b.g != null ? b.g : b.y, b.z), q, new T.Vector3(sx, sy, sz)); return m.multiply(new T.Matrix4().makeTranslation(-(B.max.x + B.min.x) / 2, b.g != null ? 0 : -(B.max.y + B.min.y) / 2, -(B.max.z + B.min.z) / 2));
    });
    var R = Math.max(b.rx, b.rz), r = { k: k, M: M, x: b.x, y: b.g != null ? b.g + b.h / 2 : b.y, z: b.z, R: Math.hypot(R, b.h || b.ry2), s: Math.max(0.6, Math.min(k >= ROCKN ? 3.2 : 2.2, R)) * KIND[k][1], far: fa, hide: false };
    F.recs.push(r); return r;
  }
  /** 浮島崖壁的一塊岩石（world-cliff.js）：中心 x、y、z，朝向 q，厚 th、高 ht、寬 wd；回傳 false＝用舊做法 */
  P.cliffBlock = function (x, y, z, q, th, ht, wd, n) {
    if (!NEW()) return false; addRec(this, ROCKN + n % 3, { x: x, y: y, z: z, q: q.clone(), rx: th * 0.53, rz: wd * 0.57, ry2: ht * 0.56 }); return true;
  };
  /** 取代 put(石頭幾何…)：參數相同（y＝石頭中心），給瀑布口、落水處、河邊的碎石 */
  P.rockPut = function (geo, mat, x, y, z, ry, sx, sy, sz, opt, rx, rz) {
    if (!NEW()) return this.put(geo, mat, x, y, z, ry, sx, sy, sz, opt, rx, rz);
    addRec(this, 0, { x: x, y: y, z: z, ry: ry, rx: sx * 0.95, rz: sz * 0.95, ry2: sy * 0.85, tx: ((rx || 0) % 0.9) * 0.5, tz: ((rz || 0) % 0.9) * 0.5 });
  };
  function pick(x, z, big) { if (!big) return 0; var v = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1; return v < 0.4 ? 0 : v < 0.66 ? 1 : v < 0.82 ? 2 : 3; }      // 依位置決定種類，每次進場都相同

  P.looseStone = function (geo, mat, x, y, z, ry, sx, sy, sz, opt, rx, rz, info) {
    var big = Math.max(sx, sz) >= MIN; if (!NEW()) { this.put(geo, mat, x, y, z, ry, sx, sy, sz, opt, rx, rz); return null; }
    if (!info) { this.rockPut(geo, mat, x, y, z, ry, sx, sy, sz, opt, rx, rz); return null; }
    var k = pick(x, z, big), up = (k === 2 ? 1.05 : 1.2) + 0.65 * (Math.abs(Math.sin(x * 39.3 + z * 11.7) * 9137.7) % 1), vis = info.h * up + 0.05, sink = 0.38 * Math.min(1.5, Math.max(sx, sz)), rec = addRec(this, k, { x: x, z: z, ry: ry, g: info.g - sink, rx: sx * 0.95, rz: sz * 0.95, h: vis + sink, tx: ((rx || 0) % 0.2) - 0.1, tz: ((rz || 0) % 0.2) - 0.1 });
    if (!big) return null;                                        // sink：埋進土裡的深度，斜坡上不會有一角懸空
    var self = this, L = this.liftStones || (this.liftStones = []);
    var ob = { id: "stone" + L.length, name: "巨石", kind: "boulder", asleep: true, x: x, y: info.g, z: z, r: info.r, h: vis - 0.05, mesh: null, col: info.col || null, home: { x: x, y: info.g, z: z }, rec: rec, left: 0 };
    ob.wake = function () { self.wakeStone(ob); }; ob.onState = function (s) { self.stoneState(ob, s); };
    L.push(ob); return ob;
  };
  /** 依距離換模、略過鏡頭外的；鏡頭沒動就不重算 */
  P.stoneDraw = function (cam, q) {
    var F = this.stones; if (!F || !F.im || !cam) return; var T = this.THREE, U = F.U || (F.U = { fr: new T.Frustum(), pm: new T.Matrix4(), sp: new T.Sphere(), p: new T.Vector3(1e9, 0, 0), q: new T.Quaternion(), c: new T.Vector3(), cq: new T.Quaternion(), f: 0 }), i;
    cam.updateMatrixWorld(); U.c.setFromMatrixPosition(cam.matrixWorld); cam.getWorldQuaternion(U.cq); var f = cam.projectionMatrix.elements[0] * 31 + cam.projectionMatrix.elements[5];
    if (!F.dirty && f === U.f && U.c.distanceToSquared(U.p) < 0.04 && Math.abs(U.cq.dot(U.q)) > 0.99999) return; F.dirty = false; U.f = f; U.p.copy(U.c); U.q.copy(U.cq);
    U.fr.setFromProjectionMatrix(U.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); var n = F.n, R = F.recs; for (i = 0; i < F.im.length; i++) n[i] = 0;
    for (i = 0; i < R.length; i++) {
      var r = R[i]; if (r.hide) continue; var D = Math.sqrt((r.x - U.c.x) * (r.x - U.c.x) + (r.y - U.c.y) * (r.y - U.c.y) + (r.z - U.c.z) * (r.z - U.c.z)), d = D / (r.s * (q || 1)), l = d < DIST[0] * (r.l === 0 ? 1.08 : 1) ? 0 : d < DIST[1] * (r.l === 1 ? 1.08 : 1) ? 1 : 2;      // 8% 緩衝：邊界上不會來回跳
      r.l = l; U.sp.center.set(r.x, r.y, r.z); U.sp.radius = r.R + 0.5 + D * 0.05 + (l ? 0 : r.k >= ROCKN ? r.R * 1.5 : 2); if (!U.fr.intersectsSphere(U.sp)) continue;
      var g = l ? r.far + l - 1 : r.k; F.im[g].instanceMatrix.array.set(r.M[l].elements, n[g]++ * 16);
    }
    for (i = 0; i < F.im.length; i++) { var im = F.im[i]; im.count = n[i]; im.visible = n[i] > 0; if (n[i]) { im.instanceMatrix.updateRange.count = n[i] * 16; im.instanceMatrix.needsUpdate = true; } }
  };
  P.wakeStone = function (o) {
    if (o.mesh) return; var T = this.THREE, F = this.stones, g = F.geo[o.rec.k].clone(); if (!F.im) return;
    g.applyMatrix4(o.rec.M[0]); g.translate(-o.home.x, -o.home.y, -o.home.z);
    o.mesh = new T.Mesh(g, NS.eco.rockLifted(F.im[0].material)); o.mesh.name = "liftStone"; o.mesh.castShadow = !this.low; o.mesh.receiveShadow = true; o.mesh.position.set(o.x, o.y, o.z); this.live.add(o.mesh); o.rec.hide = true; F.dirty = true; o.asleep = false;
  };
  P.stoneState = function (o, s) {
    if (s === "up") { if (o.col) o.col.x = o.col.z = 1e7; return; }                     // 舉起來：不擋路
    if (!o.col) this.phys.circles.push(o.col = {}); o.col.x = o.x; o.col.z = o.z; o.col.r = o.r * 0.9; o.col.base = o.y - 0.5; o.col.top = o.y + Math.max(0.45, o.h); o.left = BACK;
  };
  P.stoneTick = function (dt, pos, cam, q) {
    this.stoneDraw(cam, q);
    var L = this.liftStones; if (!L) return;
    for (var i = 0; i < L.length; i++) {
      var o = L[i]; if (o.gone && !o.held && !o.flying) { if (o.back) o.back(); L.splice(i--, 1); continue; } if (o.asleep || o.held || o.flying) continue; o.left -= dt; if (o.left > 0) continue;
      if (Math.hypot(pos.x - o.home.x, pos.z - o.home.z) < o.r + 1.5 || Math.hypot(pos.x - o.x, pos.z - o.z) < o.r + 1.5) continue;      // 玩家在旁邊：等他走開
      if (o.back) { o.back(); o.resync(); continue; }
      this.live.remove(o.mesh); o.mesh.geometry.dispose(); o.mesh = null; o.asleep = true; o.x = o.home.x; o.y = o.home.y; o.z = o.home.z;
      o.rec.hide = false; this.stones.dirty = true;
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
      if (o.mesh) return; var m = o.mesh = new T.Mesh(A.geo, NS.eco.rockLifted ? NS.eco.rockLifted(A.mat) : A.mat); m.name = "liftStone"; m.scale.setScalar(it.d.s); m.rotation.y = it.d.r * Math.PI / 180; m.position.set(o.x, o.y, o.z); m.castShadow = !self.low; m.receiveShadow = true; self.live.add(m); FE.hide(it.eco, true); o.asleep = false;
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
  P.stoneCol = function (o, c) { if (o && c) { c.top = Math.max(c.top, o.y + o.h * 0.92); o.col = c; o.col0 = { x: c.x, z: c.z, r: c.r, base: c.base, top: c.top }; } };
})(window);
