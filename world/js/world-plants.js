/*!
 * MFWorld 植栽登記工具（plants）
 *
 * 目的：之後要新增大量植栽（約 50 種）時，每一種都受「畫質密度、陰影政策、面數與實例數預算」管理，
 *       並且只放進「地圖模組」（world-stream.js），玩家走近才載入、走遠就卸載，不累積在學院本體。
 *
 * 用法（在地圖模組的 build(c) 裡）：
 *   MFWorld.plants.define({ id:"fern", name:"蕨", matKey:"leaf",
 *     geometry:function(THREE){ return new THREE.ConeGeometry(0.4, 1, 6); },     // 每個實例的形狀（越少三角面越好）
 *     castShadow:false, maxTris:40, maxInstances:12000, density:{ low:0.4, mid:0.6, high:1 } });
 *   MFWorld.plants.scatter(c, "fern", { x:700, z:0, r:30, n:1500, seed:3, scale:[0.7,1.3] });   // 圓形範圍亂數撒
 *   MFWorld.plants.scatter(c, "fern", { items:[{x,y,z,s,ry}, ...] });                           // 或指定位置
 *   登記時加 gm:{ icon:"🌿", cat:"花卉植栽", n:300, r:6 } → GM 佈置模式的素材庫會出現這一種（一次放一片：半徑 r 公尺、基礎數量 n，實際數量仍乘畫質密度）。
 *   scatter 的 opt.parent 可指定掛到哪個 Object3D（GM 佈置用；預設掛 ctx.live）；opt.y(x,z) 可指定取地面高度的函式。
 *
 * 規則：
 *   ① 密度＝登記的 density[畫質]（預設 低0.4／中0.6／高1／極高1）；實際實例數 = 基礎數 × 密度。網址 ?vd=0.5 可強制全部植栽改用 0.5（測試）。
 *   ② 陰影：預設不投射；只有登記 castShadow:true 的種類（大型樹）才進陰影 pass。網址 ?ish=0 可強制全部關閉（測試）。
 *   ③ 預算：每個實例面數 ≤ maxTris、單一種類單次實例數 ≤ maxInstances（超過會截斷並警告）、全部登記植栽總三角面 ≤ budget.tris。
 *   ④ 片區：每種植栽依位置切成約 cell 公尺的片區，每片一個 InstancedMesh，視錐裁切與陰影裁切自然生效；單種最多 maxPatches 片。
 *   ⑤ 回報：MFWorld.plants.report(scene) 回傳每種的實例數、三角面、繪製呼叫、是否超標；效能面板「植栽成本」按鈕會複製這份報告。
 *
 * 另附 thinLegacy()：舊有學院本體的大型 InstancedMesh 做疏化／關陰影，只為手機 A/B 測試（?vd、?ish 對舊植栽的作用），預設不執行。
 */
(function (w) {
  "use strict";
  var MW = w.MFWorld = w.MFWorld || {};
  var DENS = { low: 0.4, mid: 0.6, high: 1, ultra: 1 };
  var P = MW.plants = { defs: {}, budget: { tris: 400000, instances: 60000 }, ROUGH_MS_PER_100K_TRIS: 1 };

  function qs(name) { var m = new RegExp("[?&]" + name + "=([^&]*)").exec(w.location ? w.location.search : ""); return m ? m[1] : null; }
  /** 網址覆寫（測試用）：?vd=0.5 密度；?ish=0 全部不投射陰影 */
  P.overrides = function () { var vd = parseFloat(qs("vd")); return { density: vd > 0 && vd <= 1 ? vd : null, noShadow: qs("ish") === "0" }; };

  /** 某種植栽在這個畫質的實際密度（含網址覆寫）。 */
  P.densityOf = function (id, q) { var d = P.defs[id]; return d ? densityFor(d, q || "mid", P.overrides()) : 1; };

  /** 登記一種植栽（不建立任何物件）。 */
  P.define = function (def) {
    if (!def || !def.id) throw new Error("plants.define 需要 id");
    if (!def.geometry) throw new Error("plants.define(" + def.id + ") 需要 geometry(THREE) 函式");
    P.defs[def.id] = Object.assign({ name: def.id, matKey: "leaf", castShadow: false, maxTris: 60, maxInstances: 20000, cell: 60, maxPatches: 12, density: null, scale: [0.8, 1.2], gm: null }, def);
    return P.defs[def.id];
  };

  function lcg(seed) { var s = (seed >>> 0) || 1; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function triCount(g) { return (g.index ? g.index.count : g.attributes.position.count) / 3; }
  function densityFor(def, q, ov) { if (ov.density != null) return ov.density; var d = def.density && def.density[q]; return d != null ? d : (DENS[q] != null ? DENS[q] : 0.6); }

  /** 在地圖模組的 ctx 撒一種植栽。回傳 { id, instances, patches, tris, density, truncated }。 */
  P.scatter = function (ctx, id, opt) {
    var def = P.defs[id]; if (!def) throw new Error("plants.scatter：沒有登記 " + id);
    opt = opt || {};
    var THREE = ctx.THREE, ov = P.overrides(), q = ctx.q || "mid", dens = densityFor(def, q, ov);
    // 每個 ctx 自己一份基礎幾何體（模組卸載時一起釋放，不會影響別的模組）
    ctx._plantGeo = ctx._plantGeo || {};
    var geo = ctx._plantGeo[id] || (ctx._plantGeo[id] = def.geometry(THREE, ctx)), triPer = triCount(geo);
    if (triPer > def.maxTris) console.warn("[plants] " + id + " 每個實例 " + triPer + " 三角面，超過預算 " + def.maxTris);
    var mat = def.material ? def.material(ctx) : ctx.mat(def.matKey), items = [], i;
    if (opt.items) {                                                  // 指定位置：打散順序後取前段，疏密才會均勻
      items = opt.items.slice(); var rs = lcg(opt.seed || 7);
      for (i = items.length - 1; i > 0; i--) { var j = (rs() * (i + 1)) | 0, t = items[i]; items[i] = items[j]; items[j] = t; }
      items = items.slice(0, Math.max(0, Math.ceil(items.length * dens)));
    } else {                                                          // 圓形範圍亂數撒（座標是引擎公尺）
      var n = Math.ceil((opt.n || 0) * dens), r = lcg(opt.seed || 7), sc = opt.scale || def.scale, gy = opt.y || (ctx.phys && ctx.phys.groundAt ? function (x, z) { return ctx.phys.groundAt(x, z); } : null);
      for (i = 0; i < n; i++) {
        var a = r() * Math.PI * 2, d = Math.sqrt(r()) * (opt.r || 10), x = (opt.x || 0) + Math.cos(a) * d, z = (opt.z || 0) + Math.sin(a) * d, y = gy ? gy(x, z) : 0;
        if (y == null) { r(); r(); continue; }                        // 沒有地面的位置不放（仍消耗亂數，位置才穩定）
        items.push({ x: x, y: y + (opt.lift || 0), z: z, s: sc[0] + r() * (sc[1] - sc[0]), ry: r() * Math.PI * 2 });
      }
    }
    var truncated = false; if (items.length > def.maxInstances) { items.length = def.maxInstances; truncated = true; console.warn("[plants] " + id + " 實例數超過預算 " + def.maxInstances + "，已截斷"); }
    // 依位置切成片區
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    var gR = geo.boundingSphere.radius, gC = geo.boundingSphere.center, cell = def.cell, cells, tries;
    for (tries = 0; tries < 4; tries++) {
      cells = new Map();
      items.forEach(function (it) { var k = Math.floor(it.x / cell) + "," + Math.floor(it.z / cell), a = cells.get(k); if (!a) cells.set(k, a = []); a.push(it); });
      if (cells.size <= def.maxPatches) break; cell *= 2;
    }
    var shadow = !!def.castShadow && !ov.noShadow, m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), ax = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), scl = new THREE.Vector3(), patches = 0;
    cells.forEach(function (list) {
      var cn = list.length, geoC = new THREE.BufferGeometry();
      geoC.index = geo.index; geoC.attributes = geo.attributes; geoC.groups = geo.groups.slice();     // 同一份 GPU 緩衝
      var im = new THREE.InstancedMesh(geoC, mat, cn), x0 = 1e18, x1 = -1e18, y0 = 1e18, y1 = -1e18, z0 = 1e18, z1 = -1e18, k, it, rr;
      for (k = 0; k < cn; k++) {
        it = list[k]; qt.setFromAxisAngle(ax, it.ry || 0); pos.set(it.x, it.y, it.z); scl.set(it.s || 1, it.s || 1, it.s || 1);
        m4.compose(pos, qt, scl); im.setMatrixAt(k, m4);
        rr = gR * (it.s || 1); x0 = Math.min(x0, it.x - rr); x1 = Math.max(x1, it.x + rr); y0 = Math.min(y0, it.y - rr); y1 = Math.max(y1, it.y + rr * 2); z0 = Math.min(z0, it.z - rr); z1 = Math.max(z1, it.z + rr);
      }
      var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, hx = (x1 - x0) / 2, hy = (y1 - y0) / 2, hz = (z1 - z0) / 2;
      geoC.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), Math.sqrt(hx * hx + hy * hy + hz * hz) + gR + Math.hypot(gC.x, gC.y, gC.z));   // 網格在世界原點，包圍球即世界座標
      im.instanceMatrix.needsUpdate = true; im.castShadow = shadow; im.receiveShadow = true; im.frustumCulled = true;
      im.name = "plant:" + id; im.userData.plant = id; im.userData.noChunk = true; im.userData.triPer = triPer; im.userData.density = dens;
      (opt.parent || ctx.live).add(im); patches++;
    });
    return { id: id, instances: items.length, patches: patches, tris: Math.round(items.length * triPer), density: dens, truncated: truncated };
  };

  /** 移除一片植栽（GM 佈置用）：釋放片區的實例緩衝與包裝幾何，共用的頂點緩衝留給同一個基礎幾何體。 */
  P.disposePatch = function (parent) {
    parent.children.slice().forEach(function (im) {
      parent.remove(im); if (im.dispose) im.dispose();
      var g = im.geometry; if (g) { g.index = null; g.attributes = {}; g.dispose(); }
    });
  };

  /** 成本報告：掃描場景裡的登記植栽。 */
  P.report = function (scene) {
    var by = {}, tot = { instances: 0, tris: 0, calls: 0, shadowCalls: 0 };
    scene.traverse(function (o) {
      if (!o.isInstancedMesh || !o.userData.plant) return;
      var id = o.userData.plant, def = P.defs[id] || {}, e = by[id] || (by[id] = { id: id, name: def.name || id, instances: 0, patches: 0, triPer: o.userData.triPer, tris: 0, castShadow: false, density: o.userData.density, flags: [] });
      e.instances += o.count; e.patches++; e.tris += Math.round(o.count * o.userData.triPer); e.castShadow = e.castShadow || o.castShadow;
    });
    var list = Object.keys(by).map(function (k) {
      var e = by[k], def = P.defs[k] || {};
      if (def.maxTris && e.triPer > def.maxTris) e.flags.push("每實例面數超標(" + e.triPer + ">" + def.maxTris + ")");
      if (def.maxInstances && e.instances > def.maxInstances) e.flags.push("實例數超標");
      tot.instances += e.instances; tot.tris += e.tris; tot.calls += e.patches; if (e.castShadow) tot.shadowCalls += e.patches;
      return e;
    }).sort(function (a, b) { return b.tris - a.tris; });
    var over = []; if (tot.tris > P.budget.tris) over.push("植栽總三角面超標(" + tot.tris + ">" + P.budget.tris + ")"); if (tot.instances > P.budget.instances) over.push("植栽總實例數超標(" + tot.instances + ">" + P.budget.instances + ")");
    return { species: list, total: tot, budget: P.budget, over: over, roughMs: +(tot.tris / 100000 * P.ROUGH_MS_PER_100K_TRIS).toFixed(1), note: "roughMs 是 iPhone 11 的粗估（每 10 萬三角面約 1 ms），只供比較，以實機錄製為準", overrides: P.overrides() };
  };

  /** 舊有學院本體的大型 InstancedMesh 疏化／關陰影（手機 A/B 測試用，預設不執行）。 */
  P.thinLegacy = function (THREE, ctx, opt) {
    opt = opt || {};
    var frac = opt.frac != null ? opt.frac : 1, MIN = opt.min || 1500, skip = opt.skip || [], st = { meshes: 0, before: 0, after: 0, noShadow: 0 }, seed = 987654321;
    [ctx.root, ctx.live].forEach(function (g) {
      g.traverse(function (m) {
        if (!m.isInstancedMesh || m.userData.plant || m.count < MIN || skip.indexOf(m) >= 0 || m.userData.noChunk) return;
        var n = m.count, a = m.instanceMatrix.array, ca = m.instanceColor ? m.instanceColor.array : null, t = new Float32Array(16), i, j, e, tc;
        st.meshes++; st.before += n;
        if (frac < 1) {
          for (i = n - 1; i > 0; i--) {
            seed = (seed * 1664525 + 1013904223) >>> 0; j = seed % (i + 1);
            for (e = 0; e < 16; e++) { t[e] = a[i * 16 + e]; a[i * 16 + e] = a[j * 16 + e]; a[j * 16 + e] = t[e]; }
            if (ca) for (e = 0; e < 3; e++) { tc = ca[i * 3 + e]; ca[i * 3 + e] = ca[j * 3 + e]; ca[j * 3 + e] = tc; }
          }
          m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
          m.count = Math.max(1, Math.floor(n * frac));
        }
        st.after += m.count;
        if (opt.noShadow && m.castShadow) { m.castShadow = false; st.noShadow++; }
      });
    });
    return st;
  };
})(window);
