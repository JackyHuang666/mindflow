/*!
 * MFWorld Layout — GM 佈置模式（最小示意，2026-12-20）
 *   只有 GM（網址帶 gm=1）看得到「🛠 佈置模式」：設定選單裡多一個按鈕。
 *   點素材 → 點地面放置（自動貼地）；點已放的物件可選取，再用面板按鈕轉向、縮放、移動、複製、刪除。
 *   佈置結果存在這台裝置的 localStorage（swt-layout-<地圖 id>），進 3D 學院時自動載入（所有人都看得到這台裝置上的佈置）。
 *   素材沿用既有的寫實景物（world-real.js）：建好後收進一個 Group，可以搬動；碰撞跟著物件移動。
 *   素材可以是既有的寫實景物，或使用者提供的 GLB（ASSETS 裡寫 glb 路徑，第一次用到才載入）。
 *   第一步只開放植栽與燈具；怪獸、家具、雲端同步在之後的步驟。
 *   原有植栽（地圖本來種的樹、柏樹、灌叢、樹下植被）也可以點選刪除：建地圖時記下每一株的位置當 id，
 *   刪除的 id 存在同一份資料（removed），下次建地圖時直接不建（重新載入後生效）。
 */
(function (w) {
  "use strict";
  var QS = new URLSearchParams(location.search), GM = QS.get("gm") === "1";
  var MAP_ID = QS.get("map") || "academy-hub", KEY = "swt-layout-" + MAP_ID, MAX = 300;   // 物件上限；三角面、繪製次數、記憶體的總量在 world-budget.js（扣掉場地現有的東西，剩下的才是場佈額度）

  // ── 素材庫（id、名稱、分類、建立方式；建立時原點在 (0,0,0)、朝 +Z） ──────────
  var ASSETS = [
    // 2026-12-26：高面數的櫻花樹、櫸木、柏樹、紅楓、松樹、竹林、白樺樹叢、花叢（3,000～19,700 面）已下架，改用 world-eco*.js 的低面數植栽（樹 ≤900 面、花草灌木 ≤180 面）
    { id: "crystal_lamp", name: "水晶燈", cat: "道具", icon: "💡", build: function (c) { c.realLamp(0, 0, 0); } }
  ];
  var BY_ID = {}; ASSETS.forEach(function (a) { BY_ID[a.id] = a; });
  // 植栽登記工具（world-plants.js）：登記時帶 gm 欄位的種類自動進素材庫；一次放一片（半徑 pr 公尺、基礎數量 n）
  function syncPlantAssets() {
    var D = (w.MFWorld && w.MFWorld.plants && w.MFWorld.plants.defs) || {};
    Object.keys(D).forEach(function (id) {
      var q = D[id]; if (!q.gm || BY_ID["plant:" + id]) return;
      var a = { id: "plant:" + id, name: q.name, cat: q.gm.cat || "花卉植栽", icon: q.gm.icon || "🌱", plant: id, n: q.gm.n || 200, pr: q.gm.r || 6 };
      ASSETS.push(a); BY_ID[a.id] = a;
    });
  }
  syncPlantAssets();
  // 輕量植栽（world-eco*.js）：樹、灌木花草、石頭全部進素材庫；放再多株，同一種最多 3 次繪製
  var ECO = w.MFWorld && w.MFWorld.eco, OLDSET = { cherry_tree: 1, zelkova_tree: 1, cypress: 1, maple_tree: 1, pine_tree: 1, bamboo_grove: 1, birch_trio: 1, flower_bush: 1 };
  if (ECO) Object.keys(ECO.defs).forEach(function (id, k) {
    var q = ECO.defs[id], t = q.category, a = { id: id, name: q.name, icon: q.icon, eco: q, water: id === "eco_flower_lotus", th: k, cat: q.codex ? "圖鑑植物" : t === "rock" ? "石頭" : t !== "tree" ? "灌木花草" : /_(pine|juniper|cypress|spruce)/.test(id) ? "松柏" : "闊葉樹" };
    if (!q.hide) ASSETS.push(a); BY_ID[id] = a;                            // hide：已下架，只給舊佈置用
  });
  // 怪獸（world-eco-monsters.js）：練習場的怪獸當擺設，原地待機、不攻擊
  var MON = w.MFWorld && w.MFWorld.monsters; if (MON) MON.list.forEach(function (a) { ASSETS.push(a); BY_ID[a.id] = a; });
  var CATO = ["闊葉樹", "松柏", "灌木花草", "圖鑑植物", "石頭", "花卉植栽", "道具", "怪獸"]; ASSETS.sort(function (a, b) { return CATO.indexOf(a.cat) - CATO.indexOf(b.cat); });   // 頁籤順序

  /* ---------- 原有植栽：建地圖時記下每一株（位置當 id），GM 刪除過的直接不建 ---------- */
  var SAVED = null; try { SAVED = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) {}
  var REMOVED = new Set((SAVED && SAVED.removed) || []), NATIVE = [], CAPT = { on: false }, BUSHXZ = {};
  /** 地圖調整時島的位移（地圖檔的 c.layoutMoves）：back＝由新位置推回舊位置；否則舊位置 → 新位置（找不到回傳 null） */
  function moved(c, x, z, back) {
    var L = (c && c.layoutMoves) || [];
    for (var i = 0; i < L.length; i++) { var m = L[i], ox = back ? x - m.dx : x, oz = back ? z - m.dz : z; if (Math.hypot(ox - m.x0, oz - m.z0) < m.r) return back ? [ox, oz] : [x + m.dx, z + m.dz, m.dy]; }
    return null;
  }
  /* 2026-12-26 使用者要求：學院內所有高面數的樹與花叢全部刪除（地圖仍會跑種植程式，但不建外觀，只留建圖期間的佔位，其他景物位置不變）。
     不含：聖殿三樓圓頂大樹（dome）、世界樹、金葉盆景。網址 ?oldplants=1 可暫時看回舊植栽（比較效能用） */
  var PURGE = QS.get("oldplants") === "1" ? {} : { cherry: 1, zelkova: 1, maple: 1, pine: 1, bamboo: 1, cypress: 1, understory: 1, bush: 1, clump: 1 };
  function nid(kind, x, z) { return kind + "@" + (+x).toFixed(1) + "," + (+z).toFixed(1); }
  /* 刪掉的植栽在建地圖期間仍要「佔位」：森林、村莊散布時會避開已經種下的植栽，少了佔位，附近的候選樹會補種上去、後面的位置也跟著改變（B-28）。
     佔位的碰撞圓標記 ghost，地圖建好後（start）移除，角色不會撞到 */
  function ghost(c, o, f, args) {
    var ph = c.phys; if (!ph || !ph.circles) return; var n0 = ph.circles.length;
    if (f) {   // 碰撞形狀由亂數決定、或會用到共用亂數的（樹下植被、金葉樹）：照跑一次，但外觀丟掉，只留碰撞
      var sv = { batch: c.batch, live: c.live, lod: c._realLod, d: c._nativeDepth };
      c.batch = { add: function () {} }; c.live = { add: function () {} }; c._realLod = []; c._nativeDepth = 1;
      try { f.apply(c, args); } finally { c.batch = sv.batch; c.live = sv.live; c._realLod = sv.lod; c._nativeDepth = sv.d; }
    } else if (o.solid) ph.addCircleObstacle(o.x, o.z, o.solid, o.y - 0.5, o.y + (o.h || 4));
    for (var i = n0; i < ph.circles.length; i++) ph.circles[i].ghost = true;
  }
  /* ---------- 隨時可刪的原有物件（室內植栽、溫室植物、地圖石頭）：建好後由各模組登記，刪除、還原立刻生效，不用重新載入 ----------
     MFWorld.liveNative.add({ kind, name, id（kind@x,y,z，建議用該場景的區域座標）, x, y, z 世界座標, pick, ring, h, root 所屬群組, room 只在同一層樓附近才選得到, post 連同盆栽的碰撞圓, set(刪除?) })
       加入時若已在刪除清單，會馬上呼叫 set(true)。root 離開場景（區域釋放）後自動失效；下次建好重新登記。 */
  var PH = null, LIVEID = /^(hp|gh|stone)[:@]/;
  function alive(o) { var g = o.root; if (!g) return true; while (g.parent) g = g.parent; return !!g.isScene; }
  /** 刪除清單裡有沒有它：不同畫質的位置可能差一點，同種類 tol 公尺內視為同一個；回傳清單裡的 id */
  function goneId(id, tol) {
    if (REMOVED.has(id)) return id; var i = id.lastIndexOf("@"), k = id.slice(0, i + 1), p = id.slice(i + 1).split(","), hit = null, bd = tol || 0.04;
    REMOVED.forEach(function (r) { if (r.lastIndexOf(k, 0) !== 0) return; var q = r.slice(i + 1).split(","), d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (d < bd) { bd = d; hit = r; } }); return hit;
  }
  function liveSet(o, gone) {
    if (!!o.gone === gone) return; o.gone = gone; if (!alive(o)) return; o.set(gone);
    if (o.post && PH) {                                                    // 落地盆栽的碰撞圓：刪掉後不能留下看不見的障礙
      if (gone) { o.cols = PH.circles.filter(function (q) { return !q.gm && q.r < 0.7 && q.base != null && Math.abs(q.base - o.y) < 1 && Math.hypot(q.x - o.x, q.z - o.z) < 0.3; }).map(function (q) { var r = { q: q, x: q.x }; q.x = 1e7; return r; }); }
      else (o.cols || []).forEach(function (r) { r.q.x = r.x; });
      PH._cc = PH._pn = null;
    }
  }
  if (w.MFWorld) w.MFWorld.liveNative = {
    add: function (o, phys) {
      PH = phys || PH; o.live = true; for (var i = NATIVE.length - 1; i >= 0; i--) if (NATIVE[i].live && (NATIVE[i].id === o.id || !alive(NATIVE[i]))) NATIVE.splice(i, 1);
      var r = goneId(o.id, o.tol); if (r) { o.rid = r; liveSet(o, true); } if (GM || r || o.room) NATIVE.push(o); if (o.room && REMOVED.size) settle(o.kind); return o;
    },
    /** 這一個是不是已經被刪除（建之前先問，省得建了又拿掉） */
    gone: function (id, tol) { return !!goneId(id, tol); }
  };
  /** 省電畫質的層架小盆位置和其他畫質差幾公分：刪除清單裡對不到的，改刪同一層、35 公分內最近的那一盆（整間登記完才比對） */
  var STM = {};
  function settle(kind) {
    clearTimeout(STM[kind]); STM[kind] = setTimeout(function () {
      var L = NATIVE.filter(function (o) { return o.live && o.kind === kind && alive(o); }), P = function (id) { return id.slice(kind.length + 1).split(",").map(Number); };
      REMOVED.forEach(function (r) {
        if (r.lastIndexOf(kind + "@", 0) !== 0 || L.some(function (o) { return o.rid === r; })) return; var q = P(r), hit = null, bd = 0.35;
        L.forEach(function (o) { if (o.gone) return; var p = P(o.id), d = Math.hypot(p[0] - q[0], p[2] - q[2]); if (Math.abs(p[1] - q[1]) < 0.1 && d < bd) { bd = d; hit = o; } });
        if (hit) { hit.rid = r; liveSet(hit, true); }
      });
    }, 500);
  }
  function liveSync() { NATIVE.forEach(function (o) { if (o.live) { var r = o.rid && REMOVED.has(o.rid) ? o.rid : goneId(o.id, o.tol); o.rid = r; liveSet(o, !!r); } }); }
  (function hook() {
    var NS = w.MFWorld; if (!NS || !NS.Ctx) return; var P = NS.Ctx.prototype;
    function wrap(name, info) {
      var f = P[name]; if (!f) return;
      P[name] = function () {
        if (CAPT.on || this._nativeDepth) return f.apply(this, arguments);
        var o = info.apply(null, arguments); if (!o) return f.apply(this, arguments);
        o.id = nid(o.kind, o.x, o.z);
        var mv = moved(this, o.x, o.z, true); if (mv && REMOVED.has(nid(o.kind, mv[0], mv[1]))) REMOVED.add(o.id);   // 島移動過：舊位置刪除過的植栽，新位置也不建
        if (PURGE[o.kind]) { if (o.solid) ghost(this, o); return { x: o.x, z: o.z }; }
        if (REMOVED.has(o.id)) { ghost(this, o, o.kind === "understory" || o.kind === "goldtree" ? f : null, arguments); return { x: o.x, z: o.z }; }
        NATIVE.push(o); this._nativeDepth = 1;
        try { return f.apply(this, arguments); } finally { this._nativeDepth = 0; }
      };
    }
    wrap("realTree", function (o) { var sc = o.scale || 1, ch = o.kind === "cherry", mp = !!o.leafMat; if (o.dome) return null; return { kind: ch ? "cherry" : mp ? "maple" : "zelkova", name: ch ? "櫻花樹" : mp ? "紅楓" : "櫸木", x: o.x, y: o.y || 0, z: o.z, pick: Math.max(1.2, 2.2 * sc), ring: (ch ? 8.5 : 7.5) * sc, h: (ch ? 14 : 12.5) * sc, solid: (ch ? 0.55 : 1.15) * sc }; });
    wrap("realPine", function (x, y, z, H, R) { return { kind: "pine", name: "松樹", x: x, y: y, z: z, pick: Math.max(1, R * 0.6), ring: R * 1.1, h: H, solid: 0.7 }; });
    wrap("realBamboo", function (x, y, z, R) { return { kind: "bamboo", name: "竹林", x: x, y: y, z: z, pick: Math.max(1.2, R * 0.8), ring: R * 1.2, h: 10, solid: R * 0.85 }; });
    wrap("realCypress", function (x, y, z, H, R) { return { kind: "cypress", name: "柏樹", x: x, y: y, z: z, pick: Math.max(0.9, R * 1.2), ring: R * 1.4, h: H * 1.07, solid: R * 0.7 }; });
    wrap("realUnderstory", function (x, y, z) { return { kind: "understory", name: "樹下植被", x: x, y: y, z: z, pick: 2.6, ring: 4, h: 0.9 }; });
    wrap("realLamp", function (x, y, z) { return { kind: "lamp", name: "水晶燈柱", x: x, y: y, z: z, pick: 0.9, ring: 0.7, h: 2.6, solid: 0.32 }; });   // 護欄／橋邊的水晶燈柱（連石柱一起刪）
    wrap("tree", function (x, y, z, s, kind) { if (kind !== "gold") return null; s = s || 1; return { kind: "goldtree", name: "金葉樹", x: x, y: y, z: z, pick: Math.max(0.8, 1.2 * s), ring: 1.4 * s, h: 3.6 * s }; });   // 只有金葉盆景走卡通樹，其他樹由 realTree／realCypress 登記
    /* 成片種的花叢、草地灌木、島緣灌叢：一次呼叫種一整批（合成一個網格），改成每一叢各自登記，刪掉的叢在建之前從清單拿掉 */
    (function () {
      var fB = P.realBush, fF = P.realFlowers; if (!fB || !fF) return;
      var seen = typeof WeakSet === "function" ? new WeakSet() : null, remC = null;
      function remNear(x, z, r) {   // 島緣灌叢的間距跟畫質有關（高 1.5、中／手機 2.2），各裝置位置不完全一樣：附近有刪過的叢就算同一叢
        if (!remC) { remC = []; REMOVED.forEach(function (id) { var m = /^clump@(-?[\d.]+),(-?[\d.]+)$/.exec(id); if (m) remC.push([+m[1], +m[2]]); }); }
        var tol = Math.max(0.6, r * 1.5); for (var i = 0; i < remC.length; i++) if (Math.hypot(remC[i][0] - x, remC[i][1] - z) <= tol) return true; return false;
      }
      P.realBush = function (clumps, Y) {
        if (PURGE.clump && !CAPT.on) { if (Array.isArray(clumps)) clumps.length = 0; return; }   // 清單清空：後面的花朵、薰衣草也不種
        if (!CAPT.on && !this._nativeDepth && Array.isArray(clumps) && (!seen || !seen.has(clumps))) {
          if (seen) seen.add(clumps);
          var self = this, keep = [];
          clumps.forEach(function (cl) {
            var x = cl[0], z = cl[1], r = cl[2] || 0.3, id = nid("clump", x, z);
            if (BUSHXZ[(+x).toFixed(1) + "," + (+z).toFixed(1)]) { keep.push(cl); return; }   // P.bush 已經單獨登記過
            var mv = moved(self, x, z, true); if (mv && REMOVED.has(nid("clump", mv[0], mv[1]))) REMOVED.add(id);
            if (REMOVED.has(id) || remNear(x, z, r)) return;
            NATIVE.push({ kind: "clump", name: r >= 0.9 ? "灌叢" : "花叢", id: id, x: x, y: cl[3] != null ? cl[3] : Y || 0, z: z, pick: Math.max(0.5, r * 1.3), ring: Math.max(0.5, r * 1.25), h: Math.max(0.5, r * 1.3) });
            keep.push(cl);
          });
          if (keep.length !== clumps.length) { clumps.length = 0; keep.forEach(function (cl) { clumps.push(cl); }); }   // 原地改：同一批後面的花朵（realFlowers）也一起少掉
        }
        if (Array.isArray(clumps) && !clumps.length) return;
        return fB.apply(this, arguments);
      };
      P.realFlowers = function (clumps) { if (Array.isArray(clumps) && !clumps.length) return; return fF.apply(this, arguments); };
    })();
    wrap("bush", function (x, y, z, s) { if (s == null) s = 1; BUSHXZ[(+x).toFixed(1) + "," + (+z).toFixed(1)] = 1; return { kind: "bush", name: "灌叢", x: x, y: y, z: z, pick: Math.max(0.8, 0.9 * s), ring: 0.95 * s, h: 1.1 * s }; });
  })();

  function start(W) {
    var THREE = W.THREE, c = W.ctx, ph = W.phys, scene = W.scene, camera = W.camera, cv = W.renderer.domElement;
    var root = new THREE.Group(); root.name = "GMLayout"; scene.add(root);
    for (var gi = ph.circles.length - 1; gi >= 0; gi--) if (ph.circles[gi].ghost) ph.circles.splice(gi, 1);   // 地圖建好了：拿掉刪除植栽的佔位
    var FE = ECO ? ECO.createField({ THREE: THREE, scene: scene, renderer: W.renderer, quality: c.q, maxItems: 1000, ambient: 2.6 }) : null;
    if (FE) {                                                          // 畫面真正要畫之前才挑階數與裁切，用的是這一幀的鏡頭
      var obr = scene.onBeforeRender; scene.onBeforeRender = function (rd, sc, cam) { if (obr) obr.apply(this, arguments); if (cam === camera) FE.tick(camera, performance.now() / 1000 % 3600); };
    }
    if (MON) {
      var obm = scene.onBeforeRender, mt0 = 0; scene.onBeforeRender = function (rd, sc, cam) { if (obm) obm.apply(this, arguments); if (cam !== camera) return; var n = performance.now() / 1000, L = []; items.forEach(function (it) { if (it.g.userData.mon) L.push(it.g); }); if (L.length && n - mt0 > 0.001) MON.tick(THREE, L, camera, Math.min(0.1, n - mt0)); mt0 = n; };
    }
    var KEEP = [];                                                     // 找不到素材或載入失敗的物件：原始資料留著，存檔時原樣寫回，不會因為按「套用」而消失
    var items = [], proto = {}, sel = null, mode = null, armed = null, ghost = null, open = false;

    /* ---------- 把既有的景物函式「錄」進一個 Group（暫時換掉 batch／live／碰撞） ---------- */
    function capture(asset) {
      var grp = new THREE.Group(), circles = [], byMat = new Map();
      var sv = { batch: c.batch, live: c.live, add: ph.addCircleObstacle, lod: c._realLod, lamps: c.lampPts, edges: c._realEdges, job: c._realEdgeJob };
      c.batch = { add: function (g, mat, m4, opt) {
        var gg = g.clone(); if (gg.index) gg = gg.toNonIndexed(); gg.applyMatrix4(m4);
        var k = mat.uuid; (byMat.get(k) || byMat.set(k, { mat: mat, parts: [], cast: !opt || opt.cast !== false }).get(k)).parts.push(gg);
      } };
      c.live = grp; c._realLod = []; c.lampPts = []; c._realEdges = []; c._realEdgeJob = true;
      ph.addCircleObstacle = function (x, z, r, b, t) { circles.push({ x: x, z: z, r: r, b: b, t: t }); };
      CAPT.on = true;
      try { asset.build(c, 4000 + items.length * 7); }
      finally { CAPT.on = false; c.batch = sv.batch; c.live = sv.live; ph.addCircleObstacle = sv.add; c._realLod = sv.lod; c.lampPts = sv.lamps; c._realEdges = sv.edges; c._realEdgeJob = sv.job; }
      byMat.forEach(function (g) { var m = new THREE.Mesh(merge(g.parts), g.mat); m.castShadow = g.cast; m.receiveShadow = true; grp.add(m); });
      grp.traverse(function (o) { if (o.isInstancedMesh) o.frustumCulled = false; });
      return { group: grp, circles: circles };
    }
    function merge(parts) {   // 同材質的零件合成一個網格（省 draw call）
      if (parts.length === 1) return parts[0];
      var names = Object.keys(parts[0].attributes).filter(function (n) { return parts.every(function (p) { return p.attributes[n]; }); });
      var out = new THREE.BufferGeometry();
      names.forEach(function (n) {
        var sz = parts[0].attributes[n].itemSize, tot = 0; parts.forEach(function (p) { tot += p.attributes[n].count; });
        var arr = new Float32Array(tot * sz), o = 0; parts.forEach(function (p) { arr.set(p.attributes[n].array, o); o += p.attributes[n].count * sz; });
        out.setAttribute(n, new THREE.BufferAttribute(arr, sz));
      });
      parts.forEach(function (p) { p.dispose(); });
      return out;
    }
    /* ---------- 使用者提供的 GLB 素材：第一次用到才載入；碰撞圓從貼地的頂點（樹幹底部）自動算出 ---------- */
    var glbWait = {};
    function loadGlb(id) {
      if (proto[id]) return Promise.resolve(proto[id]);
      if (glbWait[id]) return glbWait[id];
      var a = BY_ID[id];
      return (glbWait[id] = new Promise(function (ok, no) {
        if (!THREE.GLTFLoader) return no(new Error("沒有 GLTFLoader"));
        new THREE.GLTFLoader().load(a.glb + "?v=1", function (gl) {
          var grp = new THREE.Group(), sc = gl.scene; sc.updateMatrixWorld(true);
          var box = new THREE.Box3().setFromObject(sc), cells = {}, v = new THREE.Vector3(), lim = box.min.y + (box.max.y - box.min.y) * 0.06;
          sc.traverse(function (o) {
            if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true;
            var pos = o.geometry.attributes.position;
            for (var i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); if (v.y > lim) continue;
              var k = Math.floor(v.x / 0.6) + "," + Math.floor(v.z / 0.6), cl = cells[k] || (cells[k] = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 });
              cl.x0 = Math.min(cl.x0, v.x); cl.x1 = Math.max(cl.x1, v.x); cl.z0 = Math.min(cl.z0, v.z); cl.z1 = Math.max(cl.z1, v.z); }
          });
          var circles = Object.keys(cells).map(function (k) { var cl = cells[k]; return { x: (cl.x0 + cl.x1) / 2, z: (cl.z0 + cl.z1) / 2, r: Math.max(0.15, Math.max(cl.x1 - cl.x0, cl.z1 - cl.z0) / 2 + 0.05), b: box.min.y, t: box.max.y * 0.6 }; });
          sc.position.y -= box.min.y; circles.forEach(function (o) { o.b = 0; });   // 底部貼齊地面
          grp.add(sc); proto[id] = { group: grp, circles: circles }; ok(proto[id]);
        }, null, function (e) { delete glbWait[id]; no(e); });
      }));
    }
    function ready(id) { return BY_ID[id] && BY_ID[id].eco ? FE.preload(id) : BY_ID[id] && BY_ID[id].glb ? loadGlb(id) : BY_ID[id] && BY_ID[id].mon ? loadMon(id) : Promise.resolve(); }
    function loadMon(id) { return glbWait[id] || (glbWait[id] = MON.load(THREE, BY_ID[id], { small: c.phone || c.q === "low", cast: c.q !== "low" }).then(function (P) { return (proto[id] = P); }, function (e) { delete glbWait[id]; throw e; })); }
    var pickM = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    function ecoInst(A) {                                              // 批次物件本身沒有網格：放一個看不見的簡化外形，給點選、選取圈、拖曳用
      var g = new THREE.Group(), G1 = FE.geometryOf(A.id, 1).geo, b = FE.geometryOf(A.id, 0).geo.boundingBox, m;
      if (A.eco.category === "tree") m = new THREE.Mesh(G1, pickM); else { m = new THREE.Mesh(A.boxG || (A.boxG = new THREE.BoxGeometry(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z).translate((b.max.x + b.min.x) / 2, (b.max.y + b.min.y) / 2, (b.max.z + b.min.z) / 2)), pickM); }
      m.visible = false; g.add(m);
      return { group: g, circles: (A.eco.colliders || []).map(function (k) { return { x: k.x, z: k.z, r: k.r, b: 0, t: k.h }; }) };
    }
    function instance(id) {   // 同一種素材只建一次，之後複製（共用幾何與材質）
      if (!proto[id]) proto[id] = capture(BY_ID[id]);
      var P = proto[id], g = BY_ID[id].mon ? MON.clone(P.group) : P.group.clone(true);
      return { group: g, circles: P.circles };
    }

    /* ---------- 物件 ---------- */
    function ground(x, z, y) { var g = ph.groundAt(x, z, y == null ? 999 : y + 1.5); return g == null ? null : g; }
    function place(d) {   // d = { a:素材, x, z, y, r:旋轉(度), s:大小 }
      var A = BY_ID[d.a], inst = A && A.plant ? { group: new THREE.Group(), circles: [] } : A && A.eco ? ecoInst(A) : instance(d.a), it = { d: d, g: inst.group, base: inst.circles, phys: [], plant: A && A.plant ? A : null };
      if (it.plant) { if (d.sd == null) d.sd = Math.floor(Math.random() * 1e6); it.g.name = "GMPlant:" + it.plant.plant; }
      if (A && A.eco) { if (d.p && !potable(A)) d.p = undefined; it.eco = FE.put(ecoD(it)); repot(it); }
      it.g.userData.layoutItem = it; root.add(it.g); items.push(it); sync(it); stoneOn(it); return it;
    }
    /* 素材庫的石頭也能用「巨岩搬運」（world-boulders.js 的 c.gmStone）；搬走中被 GM 編輯或刪除時先歸位 */
    function stoneOn(it) { if (it.eco && BY_ID[it.d.a].eco.category === "rock" && c.gmStone) it.stone = c.gmStone(it, FE, sync); }
    function buildPlant(it) {   // 一片植栽：依位置、半徑、數量、種子，用植栽登記工具重建（密度、陰影、預算照登記規則）
      var P = w.MFWorld.plants, d = it.d, A = it.plant, sc = d.s || 1;
      P.disposePatch(it.g);
      try { P.scatter(c, A.plant, { x: d.x, z: d.z, r: A.pr * sc, n: Math.round(A.n * sc * sc), seed: d.sd, parent: it.g, y: function (x, z) { return ph.groundAt(x, z, d.y + 1.5); } }); }
      catch (e) { console.warn("[layout] 植栽建立失敗", e); }
    }
    function sync(it) {
      if (it.plant) { buildPlant(it); if (it === sel) outline(); return; }
      if (it.stone) it.stone.place();
      var d = it.d, g = it.g; g.position.set(d.x, d.y, d.z); g.rotation.set(0, d.r * Math.PI / 180, 0); g.scale.setScalar(d.s); if (it.pick) it.pick.position.y = liftOf(it) / d.s; g.updateMatrixWorld(true); if (it.eco) { FE.update(it.eco, ecoD(it)); if (it.pot) FE.update(it.pot, potD(it)); }
      it.phys.forEach(function (o) { var k = ph.circles.indexOf(o); if (k >= 0) ph.circles.splice(k, 1); });
      var cs = Math.cos(d.r * Math.PI / 180), sn = Math.sin(d.r * Math.PI / 180);
      it.phys = (d.f ? [] : potCol(it)).map(function (o) { return { x: d.x + (o.x * cs + o.z * sn) * d.s, z: d.z + (-o.x * sn + o.z * cs) * d.s, r: o.r * d.s, base: d.y + o.b * d.s, top: d.y + o.t * d.s, gm: true }; });
      it.phys.forEach(function (o) { ph.circles.push(o); });
      if (it === sel) outline();
    }
    /* ---------- 花盆：d.p＝款式代號（world-eco-pots.js），尺寸依植物自動算；植物往上抬到盆土高度 ---------- */
    var POTS = (ECO && ECO.pots) || {}, OWNPOT = /_(pearls|hearts|burro|hoyacompacta|kerrii|xmascactus|bonsai)$/, curPot = "auto", potMode = false;      // OWNPOT：模型本身就有盆
    function potable(A) { return !!(A && A.eco && !A.water && A.eco.category !== "rock" && !OWNPOT.test(A.id)); }
    function readyPot(p) { return p && POTS[p] ? FE.preload(POTS[p].id).catch(function () {}) : Promise.resolve(); }
    function potR(A) { var b = FE.geometryOf(A.id, 0).geo.boundingBox, rad = (b.max.x - b.min.x + b.max.z - b.min.z) / 4; return Math.max(0.13, Math.min(0.4 * b.max.y, 0.52 * rad)); }      // 盆口半徑（植物原尺寸時）
    function liftAt(A, p, s) { return p && POTS[p] && FE.geometryOf(POTS[p].id, 0) ? POTS[p].soil * potR(A) * s : 0; }
    function liftOf(it) { return liftAt(BY_ID[it.d.a], it.d.p, it.d.s); }
    function near(s) { return s < 1 ? Math.sqrt(s) : s; }                  // 縮小的盆栽：換模距離不要跟著縮太多，走近兩步就看得清楚
    function ecoD(it) { var d = it.d; return { a: d.a, x: d.x, y: d.y + liftOf(it), z: d.z, r: d.r, s: d.s, ls: d.p || d.f ? near(d.s) : d.s }; }
    function potD(it) { var d = it.d; return { a: POTS[d.p].id, x: d.x, y: d.y, z: d.z, r: d.r, s: potR(BY_ID[d.a]) * d.s, ls: 1 }; }
    function repot(it) {
      if (it.pot) { FE.remove(it.pot); it.pot = null; } if (it.pbox) { it.g.remove(it.pbox); it.pbox.geometry.dispose(); it.pbox = null; }
      it.pick = it.pick || it.g.children[0]; var p = it.d.p; if (!p || !POTS[p] || !FE.geometryOf(POTS[p].id, 0)) return;
      it.pot = FE.put(potD(it)); var R = potR(BY_ID[it.d.a]), h = POTS[p].soil * R, w2 = POTS[p].w * R * 2;
      it.pbox = new THREE.Mesh(new THREE.BoxGeometry(w2, h, w2).translate(0, h / 2, 0), pickM); it.pbox.visible = false; it.g.add(it.pbox);      // 點花盆也能選到
    }
    function potCol(it) { var p = it.d.p; if (!it.pot) return it.base; var R = potR(BY_ID[it.d.a]); return R * it.d.s < 0.12 ? it.base : it.base.concat([{ x: 0, z: 0, r: R * POTS[p].w, b: 0, t: POTS[p].soil * R + 0.2 }]); }
    function indoor(h) { return (c.indoors || []).some(function (q) { return h.y > q.y0 - 0.5 && h.y < q.y1 && Math.hypot(h.x - q.x, h.z - q.z) < q.r; }); }
    /** 這次要用哪個盆：自動＝桌面、書架、室內配盆（松柏用盆景淺盆），戶外直接種在地上 */
    function pickPot(A, hit) { if (!potable(A)) return undefined; if (curPot !== "auto") return curPot === "none" ? undefined : curPot; return hit.surf || indoor(hit) ? (A.cat === "松柏" ? "tray" : "white") : undefined; }
    function fitS(A, hit) { if (!A.eco || hit.water || !hit.surf && !(A.eco.category === "tree" && indoor(hit))) return 1; var h = FE.geometryOf(A.id, 0).geo.boundingBox.max.y, t = !hit.surf ? 1.8 : A.eco.category === "tree" ? 0.55 : A.eco.category === "rock" ? 0.22 : 0.34; return h > t ? Math.max(0.05, +(t / h).toFixed(3)) : 1; }      // 桌面、書架：自動縮成小盆栽；大樹放進室內：約 1.8 公尺，不會頂到天花
    function setPot(it, p) {
      if (!potable(BY_ID[it.d.a])) { toast(OWNPOT.test(it.d.a) ? "這款植物本身就有花盆" : "這個素材不能配花盆"); return; }
      readyPot(p).then(function () { if (items.indexOf(it) < 0) return; var b = snap(it.d); it.d.p = p || undefined; repot(it); sync(it); rec("換花盆", function () { Object.assign(it.d, b); if (items.indexOf(it) >= 0) { repot(it); sync(it); } }); dirty = true; ui(); });
    }

    /* ---------- 怪獸：擺設／可戰鬥、重生時間（戰鬥由 world-combat.js 執行）。佈置模式開著時全部停在擺放的位置，不會攻擊 ---------- */
    var RS = [[10, "10 秒"], [30, "30 秒"], [60, "1 分鐘"], [120, "2 分鐘"], [180, "3 分鐘"], [300, "5 分鐘"], [600, "10 分鐘"], [900, "15 分鐘"], [1800, "30 分鐘"], [3600, "1 小時"], [10800, "3 小時"], [86400, "1 天"]], fightT = 0;
    function mobs() { return items.filter(function (it) { return !!BY_ID[it.d.a].mon; }); }
    function rsOf(d) { var m = MON.def(d.a); return d.rs || (m && m.respawn) || 30; }
    function rsSel(v, all) { var L = RS.slice(); if (v && !L.some(function (q) { return q[0] === v; })) L.push([v, v + " 秒"]); return '<label>⏱ ' + (all ? "全部重生" : "重生") + ' <select data-k="' + (all ? "rsall" : "rs") + '">' + (all ? "<option value=\"\">選擇…</option>" : "") + L.map(function (q) { return '<option value="' + q[0] + '"' + (q[0] === v ? " selected" : "") + ">" + q[1] + "</option>"; }).join("") + "</select></label>"; }
    function setMob(list, ch, label) { if (!list.length) return; var b = list.map(function (it) { return [it, snap(it.d)]; }); list.forEach(function (it) { Object.assign(it.d, ch); }); rec(label, function () { b.forEach(function (q) { Object.assign(q[0].d, q[1]); }); }); dirty = true; ui(); }
    function fightSoon() { clearTimeout(fightT); fightT = setTimeout(function () { fight(); }, 250); }
    function fight(say) {
      var F = W.combat, L = mobs(); if (!MON || !F) return;
      if (open) { F.stop(); L.forEach(function (it) { if (it.g.userData.off) { it.g.userData.off = false; it.g.visible = true; sync(it); } }); return; }
      var on = L.filter(function (it) { return it.d.cb; });
      on.forEach(function (it) { it.g.userData.off = true; it.g.visible = false; it.phys.forEach(function (o) { var k = ph.circles.indexOf(o); if (k >= 0) ph.circles.splice(k, 1); }); it.phys = []; });
      F.start(on.map(function (it) { var d = it.d, A = BY_ID[d.a]; return { mon: A.mon.id, variant: A.variant, x: d.x, y: d.y, z: d.z, r: d.r, s: d.s, rs: rsOf(d) }; }));
      if (say && L.length) toast(on.length ? "⚔️ " + on.length + " 隻怪獸進入戰鬥" + (dirty ? "（試玩；按「✓ 套用」才會存檔、給所有玩家）" : "") : "怪獸都是擺設，不會攻擊");
    }
    function remove(it) {
      if (it.stone) { it.stone.gone(); it.stone = null; }
      it.phys.forEach(function (o) { var k = ph.circles.indexOf(o); if (k >= 0) ph.circles.splice(k, 1); });
      it.phys = [];
      if (it.plant) w.MFWorld.plants.disposePatch(it.g);
      if (it.eco) { FE.remove(it.eco); it.eco = null; } if (it.pot) { FE.remove(it.pot); it.pot = null; }
      root.remove(it.g); var k = items.indexOf(it); if (k >= 0) items.splice(k, 1); if (sel === it) select(null);
    }
    function restore(it) { if (items.indexOf(it) >= 0) return; if (BY_ID[it.d.a].eco) { it.eco = FE.put(ecoD(it)); repot(it); } root.add(it.g); items.push(it); sync(it); stoneOn(it); }   // 還原：把刪掉的同一個物件放回去

    /* ---------- 還原（↶）：每個動作記一筆反向操作，最多 50 筆 ---------- */
    var hist = [];
    function rec(label, undo) { hist.push({ label: label, undo: undo }); if (hist.length > 50) hist.shift(); }
    function snap(d) { return { x: d.x, y: d.y, z: d.z, r: d.r, s: d.s, sd: d.sd, p: d.p, f: d.f, cb: d.cb, rs: d.rs }; }
    function recEdit(it, before, label) { rec(label, function () { Object.assign(it.d, before); if (items.indexOf(it) >= 0) sync(it); }); }
    function undo() {
      var h = hist.pop(); if (!h) { toast("沒有可以還原的動作"); return; }
      h.undo(); dirty = true; outline(); ui(); toast("已還原：" + h.label);
    }

    /* ---------- 存檔（這台裝置）：「套用」＝正式存檔；每次修改另外自動存草稿（DKEY），當機或關錯頁可以恢復 ---------- */
    var DKEY = KEY + "-draft", draftT = 0;
    /* 雲端同步：嵌在主畫面裡時，把套用的佈置交給主畫面存進 DB.rw.lay（GM 帳號才會上傳，所有玩家下次進入生效） */
    var EMB = w.parent && w.parent !== w;
    function upload(P) { if (!EMB) return; try { w.parent.postMessage({ type: "mf-layout-save", map: MAP_ID, data: P }, location.origin === "null" ? "*" : location.origin); } catch (e) {} }
    addEventListener("message", function (e) {
      var m = e.data; if (!m || m.type !== "mf-layout-saved" || e.source !== w.parent) return;
      setTimeout(function () { toast((m.ok ? "☁️ " : "⚠️ ") + m.msg); }, 700);   // 等「已套用」的提示先出現，再顯示雲端結果
    });
    function payload() { return { v: 1, mv: (c.layoutMoves || []).length, map: MAP_ID, at: new Date().toISOString(), removed: Array.from(REMOVED), items: items.map(function (it) { var d = it.d, A = BY_ID[d.a]; return { a: d.a, v: A && A.eco ? A.eco.version : undefined, x: +d.x.toFixed(2), y: +d.y.toFixed(2), z: +d.z.toFixed(2), r: Math.round(d.r), s: +d.s.toFixed(d.s < 0.5 ? 3 : 2), sd: d.sd, p: d.p || undefined, f: d.f ? 1 : undefined, cb: d.cb ? 1 : undefined, rs: d.rs || undefined }; }).concat(KEEP) }; }
    /** 依存檔資料放回一個物件；先放進 KEEP，成功才移除（載入途中按「套用」也不會遺失） */
    function bring(d, done) {
      if (OLDSET[d.a]) { if (done) done(); return; }                   // 已下架的高面數植栽：不再放回
      KEEP.push(d); var A = BY_ID[d.a], fin = function (e) { if (e) console.warn("[layout] 素材載入失敗，保留原始資料", d.a, e); if (done) done(); };
      if (!A) return fin(new Error("沒有這個素材"));
      if (A.eco && d.v > A.eco.version) return fin(new Error("存檔版本較新"));
      ready(d.a).then(function () { return readyPot(d.p); }).then(function () { var k = KEEP.indexOf(d); if (k < 0) return; var q = A.eco && A.eco.upgrade && (d.v || 1) < A.eco.version ? A.eco.upgrade(d, d.v || 1) || d : d; place({ a: q.a, x: q.x, y: q.y, z: q.z, r: q.r || 0, s: q.s || 1, sd: q.sd, p: q.p, f: q.f, cb: q.cb, rs: q.rs }); if (A.mon) fightSoon(); KEEP.splice(KEEP.indexOf(d), 1); }).then(function () { fin(); }, fin);
    }
    var lastDraft = "";
    function draftSoon() { clearTimeout(draftT); draftT = setTimeout(function () {
      if (!dirty) return; var P = payload(), key = JSON.stringify([P.items, P.removed]); if (key === lastDraft) return;   // 內容沒變就不重寫（避免 ui → 草稿 → ui 一直循環）
      try { localStorage.setItem(DKEY, JSON.stringify(P)); lastDraft = key; draftAt = Date.now(); ui(); } catch (e) {}
    }, 800); }
    var draftAt = 0;
    function save() {
      clearTimeout(draftT); try { localStorage.removeItem(DKEY); } catch (e) {} draftAt = 0; lastDraft = "";
      try { var P0 = payload(); localStorage.setItem(KEY, JSON.stringify(P0)); upload(P0); dirty = false; toast("已套用 " + items.length + " 個物件（這台裝置）"); if (reloadNeed) { reloadNeed = false; toast("已套用，重新載入讓刪除的植栽消失…"); setTimeout(function () { location.reload(); }, 900); } }
      catch (e) { toast("儲存失敗：" + e.message); }
      ui();
    }
    function load() {
      syncPlantAssets();
      var raw = SAVED;
      var MV = raw && raw.mv ? raw.mv : 0, nMv = ((c.layoutMoves || []).length);   // mv：存檔時已套用過幾筆島位移（舊存檔＝0）
      if (raw && raw.items) raw.items.forEach(function (d) { var x = d.x, y = d.y, z = d.z;
        if (MV < nMv) { c.layoutMoves.slice(MV).forEach(function (m) { if (Math.hypot(x - m.x0, z - m.z0) < m.r) { x += m.dx; y += m.dy; z += m.dz; } }); dirty = true; }
        bring(Object.assign({}, d, { x: x, y: y, z: z }), ui); });
    }
    var dirty = false, reloadNeed = false, nsel = null, marks = [];
    function pendingDraft() {   // 有比正式存檔新、內容不同的草稿 → 回傳草稿
      var dr = null; try { dr = JSON.parse(localStorage.getItem(DKEY) || "null"); } catch (e) {}
      if (!dr || !dr.items) return null;
      var sv = SAVED || { items: [], removed: [] };
      if (sv.at && dr.at && dr.at <= sv.at) return null;
      if (JSON.stringify(dr.items) === JSON.stringify(sv.items || []) && JSON.stringify(dr.removed || []) === JSON.stringify(sv.removed || [])) return null;
      return dr;
    }
    function restoreDraft(dr) {
      items.slice().forEach(function (it) { remove(it); }); KEEP.length = 0;
      marks.forEach(function (k) { scene.remove(k.m); }); marks = [];
      var was = Array.from(REMOVED); REMOVED.clear();
      (dr.removed || []).forEach(function (id) { REMOVED.add(id); var o = NATIVE.filter(function (u) { return u.id === id; })[0]; if (o && !o.live) marks.push({ o: o, m: markOf(o) }); });
      liveSync(); var old = function (L) { return JSON.stringify(L.filter(function (id) { return !LIVEID.test(id); }).sort()); }; if (old(was) !== old(dr.removed || [])) reloadNeed = true;
      var left = dr.items.length; hist.length = 0;
      dr.items.forEach(function (d) { bring(d, function () { if (--left <= 0) { dirty = true; ui(); } }); });
      if (!dr.items.length) { dirty = true; ui(); }
      toast("已恢復草稿（" + dr.items.length + " 個物件），按「✓ 套用」才會正式存檔");
    }

    /* ---------- 選取框 ---------- */
    var ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 48), new THREE.MeshBasicMaterial({ color: 0x5fe3ff, transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.renderOrder = 999; ring.visible = false; scene.add(ring);
    function outline() {
      if (!sel) { ring.visible = false; return; }
      var b, r;
      if (sel.plant) r = Math.max(1, sel.plant.pr * (sel.d.s || 1));
      else { b = new THREE.Box3().setFromObject(sel.g); r = Math.max(0.6, Math.max(b.max.x - b.min.x, b.max.z - b.min.z) * 0.5); if (sel.d.f) r = Math.max(0.12, Math.max(b.max.x - b.min.x, b.max.z - b.min.z) * 0.5); }
      ring.position.set(sel.d.x, sel.d.y + 0.08, sel.d.z); ring.scale.setScalar(r); ring.visible = open;
    }
    function select(it) { sel = it; if (it && nsel) { nsel = null; nring.visible = false; } mode = null; outline(); ui(); }


    /* ---------- 原有植栽：選取、刪除（標記紅圈，儲存後重新載入才會消失） ---------- */
    var pa = new THREE.Vector3(), pb = new THREE.Vector3();
    function scr(v, r) { v.project(camera); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height, z: v.z }; }
    function pickNative(hit, e) {   // e（點擊位置）有給：用畫面上的距離挑（遠處、小叢也點得到）；沒給：用地面點（舊方式，測試用）
      var best = null, bd = 1e9, crown = null, cd = 1e9;
      if (e) {
        var R = cv.getBoundingClientRect(), fy = R.height / 2 / Math.tan(camera.fov * Math.PI / 360), cam = camera.position;
        NATIVE.forEach(function (o) {
          if (REMOVED.has(o.id) || o.gone || o.live && !alive(o)) return;
          if (o.room) { var dy = o.y - W.player.controller.pos.y; if (dy < -2 || dy > 6) return; }   // 室內：隔著樓板的不選
          var dist = Math.hypot(o.x - cam.x, o.y - cam.y, o.z - cam.z); if (dist > (o.room ? 40 : 180)) return;
          var A = scr(pa.set(o.x, o.y, o.z), R), B = scr(pb.set(o.x, o.y + (o.h || 1), o.z), R); if (A.z > 1 || B.z > 1) return;
          var vx = B.x - A.x, vy = B.y - A.y, L2 = vx * vx + vy * vy, t = L2 ? Math.max(0, Math.min(1, ((e.clientX - A.x) * vx + (e.clientY - A.y) * vy) / L2)) : 0;
          var d = Math.hypot(e.clientX - (A.x + vx * t), e.clientY - (A.y + vy * t)), tol = Math.max(14, o.pick * fy / Math.max(1, dist));   // 物件在畫面上的寬度，至少 14 px
          var sc = d + dist * 0.05; if (d < tol && sc < bd) { bd = sc; best = o; }   // 以點擊位置在畫面上的距離為主，近的物件稍微優先
          else if (o.solid && o.ring > 2 && t > 0.3 && d < o.ring * 0.8 * fy / Math.max(1, dist) && dist < cd) { cd = dist; crown = o; }   // 點在樹冠上：選最前面那棵
        });
        if (!best) best = crown;
      } else NATIVE.forEach(function (o) { if (Math.abs(o.y - hit.y) > 4) return; var d = Math.hypot(o.x - hit.x, o.z - hit.z); if (d < o.pick && d < bd) { bd = d; best = o; } });
      if (best && best.kind === "understory") { var t = NATIVE.filter(function (o) { return o !== best && o.kind !== "understory" && Math.hypot(o.x - best.x, o.z - best.z) < 0.2; })[0]; if (t) best = t; }
      return best;
    }
    var nring = ring.clone(); nring.material = ring.material.clone(); nring.material.color.set(0xffc94a); scene.add(nring); nring.visible = false;
    function nselect(o) { nsel = o; if (o) { sel = null; ring.visible = false; nring.position.set(o.x, o.y + 0.08, o.z); nring.scale.setScalar(Math.max(0.6, o.ring)); } nring.visible = open && !!o; mode = null; ui(); }
    var greyMat = new THREE.MeshBasicMaterial({ color: 0x5a6070, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide });
    function markOf(o) {   // 刪除預覽：紅圈＋灰色半透明柱罩住原有物件（原有物件合併在大網格裡，要儲存並重新載入才真的消失）
      var g = new THREE.Group(), R = Math.max(0.6, o.ring), H = Math.max(0.6, o.h || 3);
      var m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40), new THREE.MeshBasicMaterial({ color: 0xff4a4a, transparent: true, opacity: 0.85, depthTest: false, side: THREE.DoubleSide }));
      m.rotation.x = -Math.PI / 2; m.renderOrder = 998; m.position.y = 0.1; m.scale.setScalar(R); g.add(m);
      var cyl = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.92, R * 0.92, H, 24, 1, false), greyMat); cyl.position.y = H / 2; cyl.renderOrder = 997; g.add(cyl);
      g.position.set(o.x, o.y, o.z); g.visible = open; scene.add(g); return g;
    }
    function removeNative(o) {
      if (o.live) {                                                        // 立刻消失；按「✓ 套用」後同步給所有玩家
        o.rid = o.id; REMOVED.add(o.id); liveSet(o, true); dirty = true; nselect(null);
        rec("刪除原有 " + o.name, function () { REMOVED.delete(o.rid || o.id); liveSync(); }); ui(); return;
      }
      var group = [o].concat(o.kind === "clump" ? NATIVE.filter(function (u) { return u !== o && u.kind === "clump" && !REMOVED.has(u.id) && Math.abs(u.y - o.y) < 1 && Math.hypot(u.x - o.x, u.z - o.z) < Math.max(0.6, (u.ring + o.ring) * 0.7); })   // 一片花叢常是好幾叢疊在一起：重疊的一起刪
      : o.kind === "understory" ? [] : NATIVE.filter(function (u) { return u.kind === "understory" && Math.hypot(u.x - o.x, u.z - o.z) < 0.2; }));   // 樹下植被跟著樹一起刪
      var added = [];
      group.forEach(function (u) { if (!REMOVED.has(u.id)) { REMOVED.add(u.id); var mk = { o: u, m: markOf(u) }; marks.push(mk); added.push(mk); } });
      rec("刪除原有 " + o.name, function () { added.forEach(function (mk) { REMOVED.delete(mk.o.id); scene.remove(mk.m); var i = marks.indexOf(mk); if (i >= 0) marks.splice(i, 1); }); });
      reloadNeed = true; dirty = true; nselect(null);
    }
    function restoreAll() {
      var cnt = REMOVED.size, old = Array.from(REMOVED).some(function (id) { return !LIVEID.test(id); }); REMOVED.clear(); liveSync(); marks.forEach(function (k) { scene.remove(k.m); }); marks = []; if (old) reloadNeed = true; dirty = true; ui();
      toast("已復原 " + cnt + " 個原有物件" + (old ? "（套用後重新載入）" : "，按「✓ 套用」存檔"));
    }

    /* ---------- 點地面：沿著鏡頭射線往前走，碰到可走的地面就停（用碰撞地形，不用逐面射線，比較省） ---------- */
    var rc = new THREE.Raycaster(), nd = new THREE.Vector2();
    function rayAt(e) { var r = cv.getBoundingClientRect(); nd.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); rc.setFromCamera(nd, camera); return rc.ray; }
    function groundHit(ray, water) {
      var p = ray.origin.clone(), d = ray.direction, prev = null;
      for (var t = 0; t < 220; t += 0.35) {
        p.copy(ray.origin).addScaledVector(d, t);
        if (water && c.waterAt) { var wy = c.waterAt(p.x, p.z, p.y); if (wy != null && p.y <= wy + 0.05 && p.y > wy - 1.2) return { x: p.x, z: p.z, y: wy, water: true }; }
        var g = ph.groundAt(p.x, p.z, p.y + 0.2);
        if (g != null && p.y <= g + 0.02) return { x: p.x, z: p.z, y: g };
      }
      return null;
    }
    /* 桌面、書架：碰撞資料只有可走的地面，所以改看畫面。用同一個鏡頭把滑鼠周圍 5×5 像素畫一次，讀深度換成位置；是水平面就可以放。不需要模型的頂點（手機上傳後已釋放） */
    var SP = null;
    function surfAt(e) {
      var R = W.renderer, r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, N = 5; if (x < 0 || y < 0 || x > r.width || y > r.height) return null;
      if (!SP) {
        if (!R.capabilities.isWebGL2 && !R.extensions.get("WEBGL_depth_texture")) return null;
        var rt = new THREE.WebGLRenderTarget(N, N, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), out = new THREE.WebGLRenderTarget(N, N, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); rt.depthTexture = new THREE.DepthTexture(N, N, THREE.UnsignedIntType); rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.NearestFilter;
        var mt = new THREE.ShaderMaterial({ uniforms: { t: { value: rt.depthTexture } }, depthTest: false, depthWrite: false, vertexShader: "varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: "#include <packing>\nuniform highp sampler2D t; varying vec2 v; void main(){ gl_FragColor = packDepthToRGBA(texture2D(t, v).r); }" }), sc = new THREE.Scene(); sc.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mt)); sc.children[0].frustumCulled = false;
        SP = { rt: rt, out: out, sc: sc, cam: new THREE.Camera(), c: new THREE.PerspectiveCamera(), px: new Uint8Array(N * N * 4) };
      }
      var C = SP.c, hid = [root, ring, nring, handle, W.player.object].filter(function (o) { return o && o.visible; }), o0 = R.getRenderTarget(), sh = R.shadowMap.autoUpdate, nu = R.shadowMap.needsUpdate, k = r.width / r.height;
      C.copy(camera, false); C.aspect = k; C.setViewOffset(r.width, r.height, x - N / 2, y - N / 2, N, N); camera.updateMatrixWorld(); C.matrixAutoUpdate = false; C.matrix.copy(camera.matrixWorld); C.matrixWorld.copy(camera.matrixWorld); C.matrixWorldInverse.copy(camera.matrixWorld).invert();
      hid.forEach(function (o) { o.visible = false; }); R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = false;
      try { R.setRenderTarget(SP.rt); R.clear(); R.render(scene, C); R.setRenderTarget(SP.out); R.render(SP.sc, SP.cam); R.readRenderTargetPixels(SP.out, 0, 0, N, N, SP.px); }
      finally { R.setRenderTarget(o0); R.shadowMap.autoUpdate = sh; R.shadowMap.needsUpdate = nu; hid.forEach(function (o) { o.visible = true; }); }
      var P = function (i, j) { var q = (j * N + i) * 4, a = SP.px, d = (a[q] / 16777216 + a[q + 1] / 65536 + a[q + 2] / 256 + a[q + 3]) / 255 * (255 / 256) ; return new THREE.Vector3((i + 0.5) / N * 2 - 1, (j + 0.5) / N * 2 - 1, d * 2 - 1).unproject(C); };
      var m = P(2, 2), n1 = P(4, 2).sub(m).cross(P(2, 4).sub(m)).normalize(), n2 = P(0, 2).sub(m).cross(P(2, 0).sub(m)).normalize();
      return { x: m.x, y: m.y, z: m.z, ny: Math.min(n1.y, n2.y), flat: n1.dot(n2) > 0.97 };
    }
    /** 放置點：可走的地面優先；點在桌面、層架、窗台這類水平面上就放在上面（surf） */
    function hitAt(e, id) {
      var g = groundHit(rayAt(e), wet(id)), A = BY_ID[id]; if (!A || A.plant || A.mon || A.water) return g;
      var s = surfAt(e), cp = camera.position; if (!s) return g;
      if (g && indoor(s) && Math.hypot(s.x - cp.x, s.y - cp.y, s.z - cp.z) + 0.6 < Math.hypot(g.x - cp.x, g.y - cp.y, g.z - cp.z) && !(s.flat && s.ny >= 0.9)) return null;      // 點到牆、櫃子側板：不要穿過去放到後面的地板
      if (!s.flat || s.ny < 0.9) return g; var gy = ph.groundAt(s.x, s.z, s.y + 0.3), py = W.player.controller.pos.y;
      if (gy == null ? s.y - py < -0.5 || s.y - py > 4 || !indoor(s) : s.y - gy < 0.2 || s.y - gy > 4.5) return g;
      return { x: s.x, y: s.y, z: s.z, surf: true };
    }
    var HT = 0, HV = null;
    function hitSoon(e, id) { var t = performance.now(); if (t - HT < 70) return HV; HV = hitAt(e, id); HT = performance.now(); return HV; }      // 拖曳預覽：一秒最多算十幾次
    function wet(id) { return !!(id && BY_ID[id] && BY_ID[id].water); }
    function pickItem(ray) {
      rc.ray.copy(ray); var h = rc.intersectObjects(root.children, true)[0]; if (!h) return null;
      for (var o = h.object; o; o = o.parent) if (o.userData.layoutItem) return o.userData.layoutItem;
      return null;
    }
    var d0 = null, drag = null;   // drag：按住已放的物件拖曳移動 { it, before, x, y, moved }
    cv.addEventListener("pointerdown", function (e) {
      if (!open) return;
      if (preDown(e)) { e.stopPropagation(); e.preventDefault(); return; }
      d0 = { x: e.clientX, y: e.clientY, t: performance.now() };
      if (armed || mode === "move" || e.button > 0) return;
      var it = pickItem(rayAt(e)); if (!it) return;
      drag = { it: it, before: snap(it.d), x: e.clientX, y: e.clientY, moved: false, pid: e.pointerId };
      nselect(null); if (sel !== it) select(it);
      e.stopPropagation(); e.preventDefault();   // 不讓鏡頭跟著轉
    }, true);
    addEventListener("pointermove", function (e) {
      if (drag) {
        if (drag.pid != null && e.pointerId !== drag.pid) return;
        if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
        drag.moved = true; var hh = hitSoon(e, drag.it.d.a); if (!hh) return;
        var dd = drag.it.d; dd.x = hh.x; dd.z = hh.z; dd.y = hh.y; dd.f = hh.surf ? 1 : undefined;
        if (drag.it.plant) ring.position.set(hh.x, hh.y + 0.08, hh.z); else sync(drag.it);
        e.stopPropagation(); return;
      }
      if (!open || !(armed || mode === "move") || e.target !== cv) return;
      var hit = hitSoon(e, armed || sel && sel.d.a); if (!hit) return;
      if (armed && ghost && !touchUI) showGhostAt(hit);
      if (mode === "move" && sel) { if (!moveBefore) moveBefore = snap(sel.d); sel.d.x = hit.x; sel.d.z = hit.z; sel.d.y = hit.y; sel.d.f = hit.surf ? 1 : undefined; if (sel.plant) { ring.position.set(hit.x, hit.y + 0.08, hit.z); } else sync(sel); }
    }, true);
    addEventListener("pointerup", function (e) {   // 放在 window：搖桿／鏡頭拖曳可能會攔截 canvas 的 pointerup
      if (endPointer(e)) return;
      var st = d0; d0 = null;
      if (drag && (drag.pid == null || e.pointerId === drag.pid)) {
        var dg = drag; drag = null;
        if (dg.moved) { if (dg.it.plant) sync(dg.it); recEdit(dg.it, dg.before, "移動 " + BY_ID[dg.it.d.a].name); dirty = true; ui(); }
        e.stopPropagation(); return;
      }
      if (!open || !st || Math.hypot(e.clientX - st.x, e.clientY - st.y) > 8 || performance.now() - st.t > 600) return;
      var ray = rayAt(e);
      if (mode === "move" && sel) { mode = null; dirty = true; if (sel.plant) sync(sel); if (moveBefore) recEdit(sel, moveBefore, "移動 " + BY_ID[sel.d.a].name); moveBefore = null; ui(); e.stopPropagation(); return; }
      if (armed) { putAt(armed, hitAt(e, armed)); e.stopPropagation(); return; }
      var p = pickItem(ray); if (p) { nselect(null); select(p); e.stopPropagation(); return; }
      var nv = pickNative(null, e); select(null); nselect(nv); if (nv) e.stopPropagation();
    }, true);

    /* ---------- 放置：檢查能不能放、預覽變色、放下（拖曳放置、連續放置、手機準星共用） ---------- */
    var moveBefore = null, touchUI = !!(w.matchMedia && matchMedia("(pointer: coarse)").matches), ghostOk = null;
    function why(id, hit) {   // 不能放的原因；可以放回傳 null
      if (!hit) return "這裡不是可以放東西的地面";
      if (items.length + KEEP.length >= MAX) return "已達上限 " + MAX + " 個物件（手機效能）";
      var A = BY_ID[id], ob = overBudget(addCost(A), assetCalls(A)); if (ob) return ob;
      if (A.plant && plantOver()) return "植栽已超過預算";
      if (A.water && !hit.water) return "荷花要放在池塘或河面上";
      if (!A.plant && !hit.water && !hit.surf && ph.blocked(hit.x, hit.z, hit.y + 0.5)) return "和其他物件重疊";
      return null;
    }
    function tintGhost(ok) {
      if (!ghost || ghostOk === ok) return; ghostOk = ok;
      var col = ok ? 0x2fd36b : 0xff3b3b;
      ghost.traverse(function (o) {
        if (!o.isMesh || !o.material) return; var m = o.material;
        if (m.emissive) { m.emissive.setHex(col); m.emissiveIntensity = 0.55; } else if (m.color) m.color.setHex(ok ? 0x7be3a6 : 0xff6a6a);
      });
    }
    function ghostFit(hit) {                                              // 預覽同步顯示自動縮放與花盆
      var A = BY_ID[armed]; if (!A || !A.eco) return; var s = fitS(A, hit), p = pickPot(A, hit); ghost.children[0].scale.setScalar(s); ghost.children[0].position.y = liftAt(A, p, s);
      for (var i = 1; i < ghost.children.length; i++) { var m = ghost.children[i]; m.visible = m.userData.pot === p; if (m.visible) m.scale.setScalar(potR(A) * s); }
    }
    function showGhostAt(hit) {
      if (!ghost) return;
      if (!hit) { ghost.visible = false; return; }
      ghost.position.set(hit.x, hit.y, hit.z); ghostFit(hit); ghost.visible = true; tintGhost(!why(armed, hit));
    }
    function putAt(id, hit) {   // 放一個；成功回傳物件
      var bad = why(id, hit); if (bad) { toast(bad); return null; }
      var A0 = BY_ID[id], it = place({ a: id, x: hit.x, y: hit.y, z: hit.z, r: Math.round(Math.random() * 12) * 30, s: fitS(A0, hit), p: pickPot(A0, hit), f: hit.surf ? 1 : undefined });
      rec("放置 " + BY_ID[id].name, function () { remove(it); }); dirty = true; select(it); return it;
    }
    function centerHit() { var r = cv.getBoundingClientRect(); return hitAt({ clientX: r.left + r.width / 2, clientY: r.top + r.height * 0.55 }, armed); }
    (function tick() {   // 手機：預覽固定在準星位置
      if (open && armed && touchUI && !cardDrag) showGhostAt(centerHit());
      setTimeout(tick, 120);
    })();

    /* ---------- 下方素材列：分類頁籤＋素材卡；拖到場景放下、拖回素材列取消；點一下＝連續放置 ---------- */
    var curCat = null, cardDrag = null;
    var bar = document.createElement("div"); bar.className = "gmb"; bar.hidden = true; bar.setAttribute("data-mfc-pass", "");
    var bn = document.createElement("div"); bn.className = "gmbn"; bn.hidden = true; bn.setAttribute("data-mfc-pass", "");
    var xh = document.createElement("div"); xh.className = "gmx"; xh.hidden = true; xh.innerHTML = "<i></i>";
    document.body.appendChild(bar); document.body.appendChild(bn); document.body.appendChild(xh);
    ["pointerdown", "pointerup", "touchstart", "wheel"].forEach(function (ev) { bn.addEventListener(ev, function (e) { e.stopPropagation(); }, { passive: true }); });
    function potName(k) { return k === "auto" ? "自動" : k === "none" ? "無花盆" : POTS[k] ? POTS[k].name : "無花盆"; }
    function strip() {
      var cats = []; ASSETS.forEach(function (a) { if (cats.indexOf(a.cat) < 0) cats.push(a.cat); });
      if (cats.indexOf("怪獸") < 0) cats.push("怪獸"); if (cats.indexOf("家具") < 0) cats.push("家具");
      if (!curCat || cats.indexOf(curCat) < 0) curCat = cats[0];
      var h = '<div class="tabs">' + cats.map(function (k) { return '<button data-cat="' + k + '"' + (k === curCat ? ' class="on"' : "") + ">" + k + "</button>"; }).join("")
        + '<span class="sp"></span>' + (Object.keys(POTS).length && (potMode || sel && potable(BY_ID[sel.d.a]) || ASSETS.some(function (a) { return a.cat === curCat && potable(a); })) ? '<button data-k="pot"' + (potMode ? ' class="on"' : "") + ' title="選花盆款式">🪴 花盆：' + potName(sel && potable(BY_ID[sel.d.a]) ? sel.d.p || "none" : curPot) + "</button>" : "") + '<button data-k="exit" title="離開佈置模式（Esc）">✕ 離開</button><button data-k="undo"' + (hist.length ? "" : ' class="dim"') + '>↶ 還原' + (hist.length ? "（" + hist.length + "）" : "") + '</button><button data-k="top" title="俯視編輯視角"' + (topView ? ' class="on"' : "") + '>🗺 俯視</button><button data-k="save" class="' + (dirty ? "sv d" : "sv") + '" title="正式存檔（草稿會自動保存）">✓ ' + (reloadNeed ? "套用並重新載入" : "套用") + "</button></div>"
        + (dirty ? '<div class="dr">' + (draftAt ? "草稿已自動保存（" + new Date(draftAt).toLocaleTimeString("zh-TW", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) + "）・" : "") + "有尚未套用的修改</div>" : "")
        + (draftAsk ? '<div class="dr ask">有上次沒套用的草稿（' + new Date(draftAsk.at).toLocaleString("zh-TW", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) + "，" + draftAsk.items.length + ' 個物件）<button data-k="drok">恢復草稿</button><button data-k="drno">捨棄</button></div>' : "");
      var list = ASSETS.filter(function (a) { return a.cat === curCat; });
      if (curCat === "怪獸" && MON) { var MB = mobs(), fn = MB.filter(function (it) { return it.d.cb; }).length; h += '<div class="mo"><span>已放 ' + MB.length + " 隻，可戰鬥 " + fn + ' 隻</span><button data-k="cball"' + (MB.length && fn === MB.length ? ' class="on"' : "") + '>⚔️ 全部可戰鬥</button><button data-k="cbnone">🛡 全部改擺設</button>' + rsSel(0, true) + "<small>離開佈置模式後才會開始戰鬥</small></div>"; }
      h += '<div class="cards">' + (list.length ? list.map(function (a) { var tt = assetTris(a);
        return '<div class="card' + (armed === a.id ? " on" : "") + '" data-a="' + a.id + '" title="' + a.name + '">' + (a.mon ? '<i class="th mon" style="background-position:' + -a.mth * 64 + 'px 0"></i>' : a.eco ? '<i class="th" style="background-position:' + -(a.th % 10) * 64 + "px " + -Math.floor(a.th / 10) * 64 + 'px"></i>' : "<b>" + a.icon + "</b>") + "<span>" + a.name + "</span><small>" + (tt == null ? "面數待量測" : fmtN(tt) + (a.plant ? " 面/株" : " 面")) + "</small></div>"; }).join("")
        : '<div class="none">下一步開放</div>') + "</div>";
      if (potMode) {                                                       // 花盆選單：取代素材卡，不加高面板。有選取盆栽＝直接換它的盆；沒有＝之後放的都用這款
        var tgt = sel && potable(BY_ID[sel.d.a]) ? sel : null, now = tgt ? tgt.d.p || "none" : curPot, base = h.slice(0, h.lastIndexOf('<div class="cards">'));
        h = base + '<div class="cards">' + (tgt ? [] : ["auto"]).concat(["none"], Object.keys(POTS)).map(function (k) { return '<div class="card' + (k === now ? " on" : "") + '" data-pot="' + k + '">' + (POTS[k] ? '<i class="th pot" style="background-position:' + -POTS[k].th * 64 + 'px 0"></i>' : '<b class="pi">' + (k === "auto" ? "✨" : "🌱") + "</b>") + "<span>" + potName(k) + "</span><small>" + (k === "auto" ? "室內、桌面才配" : k === "none" ? "直接種" : fmtN(ECO.defs[POTS[k].id].triangleCount) + " 面") + "</small></div>"; }).join("") + "</div>";
      }
      var oc = bar.querySelector(".cards"), ox = oc && bar._cat === curCat + potMode ? oc.scrollLeft : 0;
      bar.innerHTML = h; bar._cat = curCat + potMode; if (ox) bar.querySelector(".cards").scrollLeft = ox;   // 重畫後停在原本捲到的位置
      if (armed) {
        bn.innerHTML = "<span>放置中：" + BY_ID[armed].icon + " " + BY_ID[armed].name + "（" + (touchUI ? "準星對準地面後按「放在這裡」，或直接點地面" : "點地面放下，可以連續放") + "）</span>" + (touchUI ? '<button data-k="here">✓ 放在這裡</button>' : "") + '<button data-k="end">✕ 結束</button>';
        bn.hidden = !open;
      } else bn.hidden = true;
      xh.hidden = !(open && armed && touchUI && !cardDrag);
    }
    function readyPots() { return Promise.all(Object.keys(POTS).map(readyPot)); }
    function arm(id) {
      if (armed === id || id == null) { armed = null; setGhost(); ui(); return; }
      if ((BY_ID[id].glb || BY_ID[id].mon) && !proto[id]) toast("載入素材中…");
      ready(id).then(function () { return potable(BY_ID[id]) ? readyPots() : 0; }).then(function () { armed = id; mode = null; setGhost(); ui(); }, function () { toast("素材載入失敗"); });
    }
    bn.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      if (b.dataset.k === "end") arm(null);
      if (b.dataset.k === "here" && armed) { putAt(armed, centerHit()); ui(); }
    });
    bar.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      if (b.dataset.cat) { curCat = b.dataset.cat; potMode = false; ui(); return; }
      if (b.dataset.k === "pot") { potMode = !potMode; ui(); return; }
      if (b.dataset.k === "undo") return undo();
      if (b.dataset.k === "save") return save();
      if (b.dataset.k === "exit") return toggle(false);
      if (b.dataset.k === "top") return setTop(!topView);
      if (b.dataset.k === "cball") return setMob(mobs(), { cb: 1 }, "全部可戰鬥");
      if (b.dataset.k === "cbnone") return setMob(mobs(), { cb: 0 }, "全部改擺設");
      if (b.dataset.k === "drok") { var dr = draftAsk; draftAsk = null; restoreDraft(dr); return; }
      if (b.dataset.k === "drno") { draftAsk = null; try { localStorage.removeItem(DKEY); } catch (e) {} ui(); toast("已捨棄草稿"); return; }
    });
    bar.addEventListener("change", function (e) { if (e.target.dataset.k === "rsall" && +e.target.value) { var t = e.target.selectedOptions[0].textContent; setMob(mobs(), { rs: +e.target.value }, "全部重生時間"); toast("全部怪獸的重生時間改成 " + t); } });
    /* ---------- 俯視編輯視角：鏡頭拉高到接近正上方、拉遠；再按一次回到原本視角 ---------- */
    var topView = false, camBefore = null, draftAsk = null;
    function setTop(v) {
      var C = W.cam; if (!C) return;
      if (v && !topView) { camBefore = { pitch: C.pitch, pitch0: C.pitch0, dist: C.dist }; C.pitch = C.pitch0 = 1.32; C.dist = Math.min(C.max || 70, 34); }
      if (!v && topView && camBefore) { C.pitch = camBefore.pitch; C.pitch0 = camBefore.pitch0; C.dist = camBefore.dist; }
      topView = v; ui();
    }
    bar.addEventListener("pointerdown", function (e) {
      e.stopPropagation();
      var cd = e.target.closest(".card"); if (!cd) return;
      e.preventDefault(); try { cd.setPointerCapture(e.pointerId); } catch (er) {}
      if (cd.dataset.pot) { cardDrag = { pot: cd.dataset.pot, x: e.clientX, y: e.clientY, moved: false, ok: false, el: cd }; return; }
      var id = cd.dataset.a; cardDrag = { id: id, x: e.clientX, y: e.clientY, moved: false, ok: false, el: cd };
      ready(id).then(function () { return potable(BY_ID[id]) ? readyPots() : 0; }).then(function () { if (cardDrag && cardDrag.id === id) cardDrag.ok = true; }, function () { toast("素材載入失敗"); cardDrag = null; });
      if ((BY_ID[id].glb || BY_ID[id].mon) && !proto[id]) toast("載入素材中…");
    });
    bar.addEventListener("wheel", function (e) { var q = bar.querySelector(".cards"); if (q) { q.scrollLeft += e.deltaY || e.deltaX; e.preventDefault(); e.stopPropagation(); } }, { passive: false });
    function overBar(e) { var r = bar.getBoundingClientRect(); return e.clientY >= r.top - 4; }
    bar.addEventListener("pointermove", function (e) {
      if (!cardDrag) return;
      if (cardDrag.scr) { cardDrag.box.scrollLeft = cardDrag.scr - (e.clientX - cardDrag.x); return; }
      var mx = Math.abs(e.clientX - cardDrag.x), my = Math.abs(e.clientY - cardDrag.y);
      if (!cardDrag.moved && mx >= 8 && mx > my * 1.2 && overBar(e)) { cardDrag.box = cardDrag.el.parentNode; cardDrag.scr = cardDrag.box.scrollLeft + 1e-6; return; }   // 左右滑＝捲動素材列；往上拖＝拿出來放
      if (!cardDrag.moved && Math.hypot(e.clientX - cardDrag.x, e.clientY - cardDrag.y) < 8) return;
      if (!cardDrag.ok) return;
      if (!cardDrag.moved) { cardDrag.moved = true; armed = cardDrag.id; mode = null; setGhost(); document.body.classList.add("gm-dragging"); }
      if (overBar(e)) { if (ghost) ghost.visible = false; bar.classList.add("drop-cancel"); return; }
      bar.classList.remove("drop-cancel"); showGhostAt(hitSoon(e, armed));
    });
    function endCard(e, cancel) {
      var cd = cardDrag; cardDrag = null; if (!cd) return;
      document.body.classList.remove("gm-dragging"); bar.classList.remove("drop-cancel"); if (cd.scr) return;
      if (cd.pot) { if (cancel) return; if (sel && potable(BY_ID[sel.d.a])) setPot(sel, cd.pot === "none" ? "" : cd.pot); else { curPot = cd.pot; toast("之後放的植物：" + potName(curPot)); ui(); } return; }
      if (!cd.moved) { arm(cd.id); return; }   // 點一下：連續放置
      var keep = null;
      if (!cancel && !overBar(e)) keep = putAt(cd.id, hitAt(e, cd.id));
      else toast("已取消放置");
      armed = null; setGhost(); ui();
    }
    bar.addEventListener("pointerup", function (e) { endCard(e, false); });
    bar.addEventListener("pointercancel", function (e) { endCard(e, true); });

    /* ---------- 右上預算小標籤（點開＝預算與佈置清單）＋選取物件旁的浮動工具列 ---------- */
    var details = false;
    var chip = document.createElement("button"); chip.className = "gmc"; chip.hidden = true; chip.setAttribute("data-mfc-pass", "");
    chip.onclick = function () { details = !details; ui(); };
    var tb = document.createElement("div"); tb.className = "gmt"; tb.hidden = true; tb.setAttribute("data-mfc-pass", "");
    document.body.appendChild(chip); document.body.appendChild(tb);
    [chip, tb].forEach(function (el) { ["pointerdown", "pointerup", "touchstart", "wheel"].forEach(function (ev) { el.addEventListener(ev, function (e) { e.stopPropagation(); }, { passive: true }); }); });
    tb.addEventListener("click", function (e) { var b = e.target.closest("button"); if (b && b.dataset.k) act(b.dataset.k); });
    tb.addEventListener("change", function (e) { if (e.target.dataset.k === "rs" && sel) setMob([sel], { rs: +e.target.value }, "重生時間"); });
    // 工具列放在物件底部（地面）下方，不會被樹冠、光暈撐得離物件太遠
    function tools() {
      if (!open || !(sel || nsel) || armed) { tb.hidden = true; return; }
      var h;
      if (sel) {
        var A = BY_ID[sel.d.a], st = itemTris(sel), pl = !!sel.plant;
        h = '<div class="t">' + A.icon + " " + A.name + "<small>" + (st == null ? "面數待量測" : fmtN(st) + " 面") + (pl ? "・半徑 " + (A.pr * sel.d.s).toFixed(1) + " m" : "・" + Math.round(sel.d.r) + "°") + "・" + sel.d.s.toFixed(2) + " 倍</small></div><div class=\"r\">"
          + (pl ? "" : '<button data-k="rl" title="左轉 15°（,）">⟲</button><button data-k="rr" title="右轉 15°（.）">⟳</button>')
          + (potable(A) ? '<button data-k="pot" title="換花盆">🪴</button>' : "")
          + '<button data-k="sd" title="縮小（[）">－</button><button data-k="su" title="放大（]）">＋</button><button data-k="cp" title="複製（Ctrl＋D）">⧉</button><button data-k="del" class="del" title="刪除（Delete）">🗑</button><button data-k="undo" title="還原（Ctrl＋Z）">↶</button><button data-k="desel" title="取消選取（Esc）">✕</button></div>'
          + (A.mon ? '<div class="r mo"><button data-k="cb"' + (sel.d.cb ? ' class="on"' : "") + ">" + (sel.d.cb ? "⚔️ 可戰鬥" : "🛡 擺設（不攻擊）") + "</button>" + rsSel(rsOf(sel.d)) + "</div>" : "");
      } else {
        h = '<div class="t">原有：' + nsel.name + '<small>' + (nsel.live ? "刪除後立刻消失，可以還原" : "刪除後先蓋灰色預覽，按「套用並重新載入」才真的消失") + '</small></div><div class="r"><button data-k="ndel" class="del">🗑 刪除這個</button><button data-k="undo">↶</button><button data-k="desel">✕</button></div>';
      }
      tb.innerHTML = h; tb.hidden = false; placeTools();
    }
    var pv = new THREE.Vector3();
    function placeTools() {
      if (tb.hidden) return; var o = sel ? sel.d : nsel; if (!o) return;
      pv.set(o.x, o.y, o.z).project(camera);
      var r = cv.getBoundingClientRect(), x = r.left + (pv.x + 1) / 2 * r.width, y = r.top + (1 - pv.y) / 2 * r.height;
      if (pv.z > 1) { tb.style.visibility = "hidden"; return; }
      tb.style.visibility = ""; var w2 = tb.offsetWidth, h2 = tb.offsetHeight;
      tb.style.left = Math.max(8, Math.min(innerWidth - w2 - 8, x - w2 / 2)) + "px"; tb.style.top = Math.max(56, Math.min((!bar.hidden && bar.offsetHeight ? bar.getBoundingClientRect().top : innerHeight) - h2 - 6, y + 22)) + "px";
    }
    (function follow() { if (open) { placeTools(); placeHandle(); } requestAnimationFrame(follow); })();

    /* 旋轉把手：選取框外圈的黃點，拖著繞一圈就是轉向（Shift 每 15° 對齊） */
    var handle = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffc94a, depthTest: false }));
    handle.renderOrder = 1000; handle.visible = false; scene.add(handle);
    var rotDrag = null, plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), pp = new THREE.Vector3();
    function placeHandle() {
      if (!sel || sel.plant || armed || !open) { handle.visible = false; return; }
      var tiny = sel.d.f || ring.scale.x < 0.4, R = ring.scale.x + (tiny ? 0.1 : 0.35), a = sel.d.r * Math.PI / 180;
      handle.position.set(sel.d.x + Math.sin(a) * R, sel.d.y + (tiny ? 0.04 : 0.25), sel.d.z + Math.cos(a) * R);
      handle.scale.setScalar(Math.max(tiny ? 0.2 : 1, camera.position.distanceTo(handle.position) / (tiny ? 50 : 20))); handle.visible = true;
    }

    /* 兩指手勢（手機）：一指按住物件，另一指旋轉＝轉向、捏合＝縮放 */
    var pts = {}, gest = null;
    function gAng() { var a = pts[gest.a], b = pts[gest.b]; return Math.atan2(b.y - a.y, b.x - a.x); }
    function gDist() { var a = pts[gest.a], b = pts[gest.b]; return Math.hypot(b.x - a.x, b.y - a.y); }
    function preDown(e) {   // 在拖曳物件之前先判斷：旋轉把手、第二根手指（兩指手勢）；處理了回傳 true
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (gest || rotDrag) return true;
      if (drag && drag.pid != null && drag.pid !== e.pointerId && pts[drag.pid]) {
        if (drag.moved) Object.assign(drag.it.d, drag.before);   // 第二指按下：先回到原位，改成轉向／縮放
        gest = { a: drag.pid, b: e.pointerId, it: drag.it, before: drag.before, r0: drag.before.r, s0: drag.before.s };
        gest.a0 = gAng(); gest.d0 = Math.max(20, gDist()); drag = null; if (!gest.it.plant) sync(gest.it); return true;
      }
      if (handle.visible && !armed) { rc.ray.copy(rayAt(e)); if (rc.intersectObject(handle).length) { rotDrag = { it: sel, before: snap(sel.d) }; return true; } }
      return false;
    }
    addEventListener("pointermove", function (e) {
      if (pts[e.pointerId]) { pts[e.pointerId].x = e.clientX; pts[e.pointerId].y = e.clientY; }
      if (rotDrag) {
        var d = rotDrag.it.d; plane.constant = -d.y; rc.ray.copy(rayAt(e)); if (!rc.ray.intersectPlane(plane, pp)) return;
        var deg = Math.atan2(pp.x - d.x, pp.z - d.z) * 180 / Math.PI; if (e.shiftKey) deg = Math.round(deg / 15) * 15;
        d.r = (deg + 360) % 360; sync(rotDrag.it); e.stopPropagation(); return;
      }
      if (gest && (e.pointerId === gest.a || e.pointerId === gest.b)) {
        var it = gest.it, da = (gAng() - gest.a0) * 180 / Math.PI;
        if (!it.plant) it.d.r = ((gest.r0 - da) % 360 + 360) % 360;
        it.d.s = Math.min(3, Math.max(it.eco ? 0.05 : 0.3, gest.s0 * gDist() / gest.d0));
        if (it.plant) { ring.scale.setScalar(Math.max(1, it.plant.pr * it.d.s)); } else sync(it);
        e.stopPropagation();
      }
    }, true);
    function endPointer(e) {
      delete pts[e.pointerId];
      if (rotDrag) { var rd = rotDrag; rotDrag = null; recEdit(rd.it, rd.before, "旋轉 " + BY_ID[rd.it.d.a].name); dirty = true; ui(); e.stopPropagation(); return true; }
      if (gest && (e.pointerId === gest.a || e.pointerId === gest.b)) { var g = gest; gest = null; if (g.it.plant) sync(g.it); recEdit(g.it, g.before, "轉向／縮放 " + BY_ID[g.it.d.a].name); dirty = true; ui(); d0 = null; e.stopPropagation(); return true; }
      return false;
    }
    addEventListener("pointercancel", function (e) { delete pts[e.pointerId]; }, true);

    /* ---------- 面板 ---------- */
    var css = document.createElement("style");
    css.textContent = ".gml{position:fixed;left:10px;top:64px;z-index:60;width:228px;max-height:calc(100% - 90px);overflow:auto;background:rgba(14,20,34,.9);color:#eef4ff;border:1px solid rgba(120,200,255,.45);border-radius:12px;padding:10px;font:13px/1.4 system-ui,'Noto Sans TC',sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.4)}" +
      ".gml h4{margin:0 0 6px;font-size:14px;display:flex;justify-content:space-between;align-items:center}.gml h5{margin:8px 0 4px;font-size:12px;color:#9fc8ff;font-weight:600}" +
      ".gml .grid{display:grid;grid-template-columns:1fr 1fr;gap:5px}.gml button{background:rgba(255,255,255,.08);color:inherit;border:1px solid rgba(255,255,255,.18);border-radius:8px;padding:6px 4px;font:inherit;cursor:pointer}" +
      ".gml button:hover{background:rgba(120,200,255,.2)}.gml button.on{background:#2a7fd4;border-color:#7fd0ff}.gml button[disabled]{opacity:.35;cursor:default}.gml .row{display:flex;gap:5px;margin-top:5px}.gml .row button{flex:1}" +
      ".gml .info{font-size:12px;color:#c9d6ea;margin-top:6px}.gml .x{padding:2px 8px}.gml .sv{width:100%;margin-top:8px;background:#2f9e5b;border-color:#7be3a6}.gml .sv.d{background:#d08a1c;border-color:#ffd27a}";
    css.textContent += ".gmb{position:fixed;left:50%;transform:translateX(-50%);bottom:10px;z-index:61;width:min(760px,calc(100% - 20px));background:rgba(14,20,34,.92);color:#eef4ff;border:1px solid rgba(120,200,255,.45);border-radius:12px;padding:6px 8px 8px;font:13px/1.35 system-ui,'Noto Sans TC',sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.4);user-select:none;-webkit-user-select:none;touch-action:none}" +
      ".gmb .tabs{display:flex;flex-wrap:wrap;gap:4px;align-items:center;margin-bottom:6px}.gmb .sp{flex:1}.gmb button{background:rgba(255,255,255,.08);color:inherit;border:1px solid rgba(255,255,255,.18);border-radius:8px;padding:4px 10px;font:inherit;cursor:pointer}.gmb button.on{background:#2a7fd4;border-color:#7fd0ff}.gmb button.dim{opacity:.45}.gmb button.sv{background:#2f9e5b;border-color:#7be3a6}.gmb button.sv.d{background:#d08a1c;border-color:#ffd27a}" +
      ".gmb .cards{display:flex;gap:6px;overflow-x:auto;padding-bottom:2px}.gmb .card{flex:0 0 92px;display:flex;flex-direction:column;align-items:center;gap:1px;padding:6px 4px;border:1px solid rgba(255,255,255,.18);border-radius:10px;background:rgba(255,255,255,.06);cursor:grab;touch-action:none}" +
      ".gmb .card .th{width:64px;height:64px;border-radius:8px;background:url(models/plants/eco-thumbs.webp?v=10) 0 0/640px auto no-repeat}.gmb .card .th.pot{background:url(models/plants/pot-thumbs.webp?v=1) 0 0/auto 64px no-repeat}.gmb .card .pi{height:64px;display:flex;align-items:center;font-size:30px}.gmb .card .th.mon{background-image:url(models/monster-thumbs.webp?v=1)}.gmb .card span{text-align:center}.gmb .card b{font-size:22px;line-height:1.2}.gmb .card small{opacity:.7;font-size:11px}.gmb .card.on{border-color:#7fd0ff;background:rgba(42,127,212,.45)}.gmb .none{opacity:.7;padding:10px}.gmb.drop-cancel{border-color:#ff8a8a;background:rgba(80,20,20,.92)}" +
      ".gmbn{position:fixed;left:50%;transform:translateX(-50%);top:12px;z-index:62;display:flex;gap:8px;align-items:center;background:rgba(42,127,212,.95);color:#fff;border-radius:10px;padding:6px 8px 6px 12px;font:13px/1.35 system-ui,'Noto Sans TC',sans-serif;max-width:calc(100% - 180px)}.gmbn button{background:rgba(255,255,255,.18);color:#fff;border:1px solid rgba(255,255,255,.5);border-radius:8px;padding:4px 10px;font:inherit;cursor:pointer;white-space:nowrap}" +
      ".gmx{position:fixed;left:50%;top:55%;z-index:59;width:34px;height:34px;margin:-17px 0 0 -17px;pointer-events:none}.gmx:before,.gmx:after{content:'';position:absolute;background:#fff;box-shadow:0 0 3px #000}.gmx:before{left:16px;top:0;width:2px;height:34px}.gmx:after{top:16px;left:0;height:2px;width:34px}" +
      ".gml{left:auto;right:12px;top:96px;width:260px}.gmb .dr{font-size:12px;color:#ffd27a;margin:-2px 0 6px}.gmb .dr.ask{color:#fff;background:rgba(208,138,28,.35);border:1px solid #ffd27a;border-radius:8px;padding:4px 6px;display:flex;gap:6px;align-items:center;flex-wrap:wrap}.gmb .dr button{padding:2px 8px}" +
      ".gmc{position:fixed;right:12px;top:58px;z-index:61;background:rgba(14,20,34,.9);color:#eef4ff;border:1px solid #5fd48a;border-radius:10px;padding:5px 10px;font:13px/1.3 system-ui,'Noto Sans TC',sans-serif;cursor:pointer}.gmc.warn{border-color:#ffc94a;color:#ffe29a}.gmc.bad{border-color:#ff6a6a;color:#ffb0b0}" +
      ".gmt{position:fixed;z-index:62;background:rgba(14,20,34,.94);color:#eef4ff;border:1px solid rgba(120,200,255,.55);border-radius:10px;padding:5px 6px;font:13px/1.3 system-ui,'Noto Sans TC',sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.4);white-space:nowrap}" +
      ".gmt .t{padding:0 4px 4px;font-size:12px}.gmt .t small{opacity:.7;margin-left:6px}.gmt .r{display:flex;gap:4px}.gmt button{min-width:34px;height:32px;background:rgba(255,255,255,.08);color:inherit;border:1px solid rgba(255,255,255,.2);border-radius:8px;font:inherit;font-size:15px;cursor:pointer;padding:0 8px}.gmt button:hover{background:rgba(120,200,255,.22)}.gmt button.del{color:#ffb0b0}.gmt .mo{margin-top:4px;align-items:center;font-size:13px}.gmt .mo button{font-size:13px}.gmt button.on,.gmb .mo button.on{background:#b3361f;border-color:#ffb08a}.gmt select,.gmb select{height:32px;background:#1c2740;color:#eef4ff;border:1px solid rgba(255,255,255,.25);border-radius:8px;font:inherit;padding:0 4px}.gmb .mo{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:6px}.gmb .mo select{height:28px}.gmb .mo small{opacity:.7}" +
      "body.gm-dragging,body.gm-dragging *{cursor:grabbing!important}body.gm-layout-open .mfs-root{display:none!important}";   // 佈置模式開著時收起技能列（素材列在同一個位置）
    document.head.appendChild(css);
    var pan = document.createElement("div"); pan.className = "gml"; pan.hidden = true; pan.setAttribute("data-mfc-pass", ""); pan.setAttribute("data-mfc-scroll", "");
    document.body.appendChild(pan);
    ["pointerdown", "pointerup", "touchstart", "wheel"].forEach(function (ev) { pan.addEventListener(ev, function (e) { e.stopPropagation(); }, { passive: true }); });
    function ui() {
      syncPlantAssets(); if (dirty) draftSoon();
      var cats = {}; ASSETS.forEach(function (a) { (cats[a.cat] = cats[a.cat] || []).push(a); });
      var inv = inventory(), sb = (open && w.MFWorld.siteBudget(true)) || { total: 1, used: 0, calls: 0, callsMax: 1 }, pct = Math.round(sb.used / sb.total * 100), pc = Math.round(sb.calls / sb.callsMax * 100), pm = sb.mem ? Math.round(sb.mem.used / sb.mem.max * 100) : 0;
      function col(p) { return p >= 100 ? "#ff6a6a" : p >= 80 ? "#ffc94a" : "#5fd48a"; }
      function bar(p) { return '<div style="height:6px;border-radius:3px;background:rgba(255,255,255,.15);margin:2px 0 5px"><div style="height:6px;border-radius:3px;width:' + Math.min(100, p) + '%;background:' + col(p) + '"></div></div>'; }
      var h = '<h4>📊 預算與佈置清單 <button class="x" data-k="close">✕</button></h4>';
      h += '<div class="info" style="margin:0 0 6px"><b>這裡的總預算</b>（含建築、地形、草皮；換場地會重算）'
        + '<br>三角面　已用 ' + fmtN(sb.used) + '／' + fmtN(sb.total) + '（' + pct + '%）' + bar(pct)
        + 'Draw call　已用 ' + sb.calls + '／' + sb.callsMax + '（' + pc + '%）' + bar(pc)
        + (sb.mem ? '記憶體　已用 ' + sb.mem.used + '／' + sb.mem.max + ' MB（' + pm + '%）' + bar(pm) : "")
        + (pct >= 100 || pc >= 100 || pm >= 100 ? '<span style="color:#ff8a8a">這裡已達上限，不能再放或複製</span><br>' : "")
        + "手機約 +" + inv.ms + " ms／幀（粗估）"
        + (inv.unknown ? "　另有 " + inv.unknown + " 個面數待量測" : "") + "</div>";
      h += '<div class="row"><button data-k="meas">📊 量測全部素材面數</button></div>';
      h += '<div class="info">已刪除原有植栽／燈柱 ' + REMOVED.size + ' 個' + (REMOVED.size ? '　<button data-k="nres" style="padding:2px 6px">復原全部</button>' : "") + "</div>";
      h += '<div class="info">物件 ' + items.length + " / " + MAX + "</div>";
      if (inv.rows.length) {
        h += "<h5>佈置清單（三角面）</h5>" + inv.rows.map(function (r) {
          var per = r.n ? r.t / r.n : 0;
          return '<div class="info" style="margin-top:2px">' + r.a.icon + " " + r.a.name + " ×" + r.n + (r.a.plant ? "（共 " + r.inst + " 株）" : "") + "　" + (r.t || !r.a.plant && assetTris(r.a) != null ? fmtN(r.t) + " 面" : "面數待量測") + (r.n > 1 && r.t ? "（每" + (r.a.plant ? "片" : "個") + "約 " + fmtN(per) + "）" : "") + "・" + r.calls + " 次 call</div>";
        }).join("") + '<div class="info" style="margin-top:4px"><b>佈置合計 ' + fmtN(inv.total) + ' 面</b>' + (inv.unknown ? "（另有 " + inv.unknown + " 個待量測）" : "") + "</div>";
      }
      var pr = plantRep();
      if (pr && pr.total.instances) h += '<div class="info" style="color:' + (pr.over.length ? "#ff8a8a" : "#c9d6ea") + '">🌿 植栽 ' + pr.total.instances + ' 株・' + Math.round(pr.total.tris / 1000) + 'k 三角面（預算 ' + Math.round(pr.budget.tris / 1000) + 'k）・手機約 +' + pr.roughMs + ' ms' + (pr.over.length ? "<br>⚠ " + pr.over.join("；") : "") + "</div>";
      h += '<div class="info">操作：素材卡拖進場景放下（拖回素材列取消）、點一下素材卡連續放；按住物件拖曳移動、拖黃色把手旋轉（Shift 每 15° 對齊）；手機可一指按住物件、另一指旋轉或捏合縮放。快捷鍵：, . 旋轉（R 是技能鍵，不能用）、[ ] 縮放、Ctrl＋D 複製、Delete 刪除、Ctrl＋Z 還原、Esc 取消選取。原有植栽點樹幹附近、水晶燈柱點柱子。</div>';
      h += '<button class="sv' + (dirty ? " d" : "") + '" data-k="save">✓ 套用' + (reloadNeed ? "並重新載入" : dirty ? "（有尚未套用的修改）" : "") + "</button>";
      pan.innerHTML = h; pan.hidden = !(open && details);
      var worst = Math.max(pct, pc, pm);
      chip.className = "gmc" + (worst >= 100 ? " bad" : worst >= 80 ? " warn" : "");
      chip.innerHTML = "📊 這裡已用 " + worst + "% " + (details ? "▴" : "▾");
      chip.hidden = !open;
      strip(); tools();
    }
    pan.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b || b.disabled) return;
      if (b.dataset.a) {
        var id = b.dataset.a; if (armed === id) { armed = null; setGhost(); ui(); return; }
        if ((BY_ID[id].glb || BY_ID[id].mon) && !proto[id]) toast("載入素材中…");
        ready(id).then(function () { armed = id; mode = null; setGhost(); ui(); }, function () { toast("素材載入失敗"); });
        return;
      }
      var k = b.dataset.k;
      if (k === "close") { details = false; ui(); return; }
      if (k === "save") return save();
      if (k === "meas") {
        toast("量測中…（模型素材要先下載）"); var todo = ASSETS.filter(function (a) { return !a.plant && !a.eco && !a.mon && !proto[a.id]; }), left = todo.length;
        if (!left) { toast("全部素材都已量測"); return; }
        todo.forEach(function (a) {   // 每一種各自完成就更新面板，某一個載入失敗不影響其他
          ready(a.id).then(function () { if (!proto[a.id]) proto[a.id] = capture(a); }, function () { }).then(function () { ui(); if (--left === 0) toast("量測完成"); });
        });
        return;
      }
      if (k === "nres") return restoreAll();
      act(k);
    });
    function act(k, shift) {   // 選取物件的操作（浮動工具列、快捷鍵共用）
      if (k === "ndel" && nsel) { removeNative(nsel); return; }
      if (k === "desel") { select(null); nselect(null); return; }
      if (k === "undo") return undo();
      if (!sel) return;
      if (k === "pot") { potMode = true; ui(); return; }
      if ((k === "rl" || k === "rr") && sel.plant) { toast("植栽不能旋轉"); return; }
      if (k === "rl" || k === "rr") { recEdit(sel, snap(sel.d), "旋轉"); sel.d.r = (sel.d.r + (k === "rr" ? -15 : 15) + 360) % 360; sync(sel); }
      if (k === "sd" || k === "su") { recEdit(sel, snap(sel.d), "縮放"); sel.d.s = Math.min(3, Math.max(sel.eco ? 0.05 : 0.3, sel.d.s * (k === "su" ? 1.1 : 1 / 1.1))); sync(sel); }
      if (k === "mv") { if (mode === "move" && moveBefore) { Object.assign(sel.d, moveBefore); sync(sel); } moveBefore = null; mode = mode === "move" ? null : "move"; armed = null; setGhost(); }
      if (k === "cp") { if (items.length >= MAX) return toast("已達上限 " + MAX + " 個物件"); var ob2 = overBudget(itemTris(sel), itemCalls(sel)); if (ob2) return toast(ob2 + "，不能再複製"); var d = sel.d, n = place({ a: d.a, x: d.x + (d.p ? 0.8 : 2), y: d.y, z: d.z + (d.p ? 0.8 : 2), r: d.r, s: d.s, sd: d.sd != null ? d.sd + 1 : null, p: d.p, f: d.f, cb: d.cb, rs: d.rs }); if (d.f) { n.d.x = d.x + 0.35; n.d.z = d.z; } n.d.y = d.f || wet(d.a) || ground(n.d.x, n.d.z, d.y) == null ? d.y : ground(n.d.x, n.d.z, d.y); sync(n); rec("複製", function () { remove(n); }); select(n); }
      if (k === "cb") return setMob([sel], { cb: sel.d.cb ? 0 : 1 }, sel.d.cb ? "改成擺設" : "改成可戰鬥");
      if (k === "del") { var gone = sel; remove(gone); rec("刪除 " + BY_ID[gone.d.a].name, function () { restore(gone); }); }
      dirty = true; ui();
    }
    function setGhost() {
      ghostOk = null;
      if (ghost) { root.remove(ghost); ghost = null; }
      if (!armed) return;
      if (BY_ID[armed].plant) {   // 植栽：預覽用半透明綠圈（半徑＝一片的範圍）
        ghost = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 48), new THREE.MeshBasicMaterial({ color: 0x7be3a6, transparent: true, opacity: 0.8, depthTest: false, side: THREE.DoubleSide }));
        ghost.rotation.x = -Math.PI / 2; ghost.scale.setScalar(BY_ID[armed].pr); ghost.renderOrder = 997; ghost.visible = false; root.add(ghost); return;
      }
      if (BY_ID[armed].eco) { var gs = FE.geometryOf(armed, 0); ghost = new THREE.Group(); ghost.add(new THREE.Mesh(gs.geo, gs.mat)); if (potable(BY_ID[armed])) Object.keys(POTS).forEach(function (k) { var g0 = FE.geometryOf(POTS[k].id, 0); if (!g0) return; var m = new THREE.Mesh(g0.geo, g0.mat); m.visible = false; m.userData.pot = k; ghost.add(m); }); }
      else ghost = instance(armed).group;
      ghost.visible = false;
      ghost.traverse(function (o) { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.45; o.material.depthWrite = false; o.castShadow = false; } });
      root.add(ghost);
    }
    /* ---------- 面數統計：每種素材每個多少面、佈置清單與合計（讓 GM 控制資源與數量） ---------- */
    function fmtN(n) { return n >= 10000 ? (n / 1000).toFixed(1) + "k" : String(Math.round(n)); }
    function trisOf(g) {
      var t = 0; g.traverse(function (o) { if (!o.isMesh || !o.geometry) return; var gg = o.geometry, n = (gg.index ? gg.index.count : gg.attributes.position.count) / 3; t += o.isInstancedMesh ? n * o.count : n; });
      return Math.round(t);
    }
    function plantPer(a) {   // 植栽每株面數：用登記的幾何體量（共用快取，不重複建）
      var q = w.MFWorld.plants.defs[a.plant]; if (!q) return null;
      c._plantGeo = c._plantGeo || {}; var g = c._plantGeo[a.plant] || (c._plantGeo[a.plant] = q.geometry(THREE, c));
      return Math.round((g.index ? g.index.count : g.attributes.position.count) / 3);
    }
    function assetTris(a) {   // 單一個素材的面數（一棵樹、一叢花…）；還沒建過的素材回傳 null
      if (a.plant) return plantPer(a);
      if (a.eco) return a.eco.triangleCount;
      if (a.mon) return a.tris;
      return proto[a.id] ? (a.tris != null ? a.tris : (a.tris = trisOf(proto[a.id].group))) : null;
    }
    function itemTris(it) {   // 已放的一個物件：植栽＝這一片所有株的面數
      if (it.plant) { var t = 0; it.g.children.forEach(function (m) { if (m.isInstancedMesh) t += m.count * (m.userData.triPer || 0); }); return Math.round(t); }
      return assetTris(BY_ID[it.d.a]);
    }
    function meshCount(g) { var n = 0; g.traverse(function (o) { if (o.isMesh) n++; }); return n; }
    function ecoN(id) { var n = 0; items.forEach(function (i) { if (i.d.a === id) n++; }); return n; }
    function itemCalls(it) { return it.eco ? (ecoN(it.d.a) < 3 ? 1 : 0) : meshCount(it.g); }   // 輕量植栽：同一種最多 3 次（近、中、遠三階），跟株數無關   // 一個物件的 draw call（每個網格一次；陰影 pass 另計，這裡不算）
    function assetCalls(a, sc) {   // 再放一個這種素材會增加幾次 draw call；還沒量測回傳 null
      if (a.plant) { var q = w.MFWorld.plants.defs[a.plant], k = Math.max(1, Math.ceil(2 * a.pr * (sc || 1) / q.cell)); return Math.min(q.maxPatches, k * k) * 1; }
      if (a.eco) return ecoN(a.id) < 3 ? 1 : 0;
      if (a.mon) return 1;
      return proto[a.id] ? meshCount(proto[a.id].group) : null;
    }
    function inventory() {
      var rows = {}, tot = 0, unk = 0, calls = 0, pt = 0;
      items.forEach(function (it) {
        var a = BY_ID[it.d.a], t = itemTris(it), r = rows[a.id] || (rows[a.id] = { a: a, n: 0, t: 0, inst: 0 });
        r.n++; if (t == null) unk++; else { r.t += t; tot += t; if (it.plant) pt += t; }
        var cl = it.eco ? (r.n <= 3 ? 1 : 0) : itemCalls(it); r.calls = (r.calls || 0) + cl; calls += cl;
        if (it.plant) it.g.children.forEach(function (m) { if (m.isInstancedMesh) r.inst += m.count; });
      });
      return { rows: Object.keys(rows).map(function (k) { return rows[k]; }).sort(function (x, y) { return y.t - x.t; }), total: tot, unknown: unk, calls: calls, plantTris: pt, ms: +(((tot - pt) * 0.3 + pt * 1.2) / 100000 + calls / 100).toFixed(1) };
    }
    function addCost(a, sc) {   // 再放一個這種素材會增加多少面（植栽＝一片的株數×每株面數，含畫質密度）；還沒量測回傳 null
      var t = assetTris(a); if (t == null) return null;
      if (!a.plant) return t;
      sc = sc || 1; return Math.round(a.n * sc * sc * w.MFWorld.plants.densityOf(a.plant, c.q)) * t;
    }
    function overBudget(addTris, addCalls) {   // 回傳超標原因（字串）或 null
      if (addTris == null) return null;
      var q = w.MFWorld.siteBudget(); if (!q) return null;
      if (addTris > q.left) return "這裡的三角面預算不夠（還剩 " + fmtN(Math.max(0, q.left)) + " 面）";
      if (addCalls !== 0 && (addCalls || 0) > q.callsLeft) return "這裡的繪製次數不夠（還剩 " + Math.max(0, q.callsLeft) + " 次）";
      if (q.mem && q.mem.left <= 0) return "記憶體已到安全上限，再放可能會閃退";
      return null;
    }
    function plantRep() { return w.MFWorld && w.MFWorld.plants ? w.MFWorld.plants.report(scene) : null; }
    function plantOver() { var r = plantRep(); return !!(r && r.over.length); }
    function toast(t) { var el = document.getElementById("wToast"); if (!el) return; el.textContent = t; el.classList.add("on"); clearTimeout(toast.k); toast.k = setTimeout(function () { el.classList.remove("on"); }, 2200); }
    function toggle(v) {
      open = v == null ? !open : v; bar.hidden = !open; if (!open) { tb.hidden = true; handle.visible = false; details = false; if (topView) setTop(false); }
      if (open && !draftAsk && !dirty) draftAsk = pendingDraft(); document.body.classList.toggle("gm-layout-open", open); if (!open) { if (mode === "move" && moveBefore && sel) { Object.assign(sel.d, moveBefore); sync(sel); } moveBefore = null; armed = null; mode = null; setGhost(); }
      outline(); nring.visible = open && !!nsel; marks.forEach(function (k) { k.m.visible = open; }); ui(); fight(!open);
    }
    addEventListener("keydown", function (e) {
      if (!open) return;
      if ((e.ctrlKey || e.metaKey) && e.code === "KeyZ") { undo(); e.preventDefault(); e.stopPropagation(); return; }
      var typing = /INPUT|TEXTAREA/.test((e.target || {}).tagName || "");
      if (!typing && sel && (e.ctrlKey || e.metaKey) && e.code === "KeyD") { act("cp"); e.preventDefault(); e.stopPropagation(); return; }
      if (!typing && sel && !e.ctrlKey && !e.metaKey && !e.altKey) {
        var kk = e.code === "Comma" ? "rl" : e.code === "Period" ? "rr" : e.code === "BracketLeft" ? "sd" : e.code === "BracketRight" ? "su" : null;
        if (kk) { act(kk); e.preventDefault(); e.stopPropagation(); return; }
      }
      if (e.code === "Escape") {
        if (drag) { Object.assign(drag.it.d, drag.before); sync(drag.it); drag = null; toast("已取消移動"); ui(); }
        else if (mode === "move" && sel) { if (moveBefore) { Object.assign(sel.d, moveBefore); sync(sel); } moveBefore = null; mode = null; toast("已取消移動"); ui(); }
        else if (armed) { armed = null; setGhost(); ui(); }
        else if (sel || nsel) { select(null); nselect(null); }
        else toggle(false);
        e.stopPropagation();
      }
      if ((e.code === "Delete" || e.code === "Backspace") && nsel && !/INPUT|TEXTAREA/.test((e.target || {}).tagName || "")) { removeNative(nsel); e.stopPropagation(); return; }
      if ((e.code === "Delete" || e.code === "Backspace") && sel && !/INPUT|TEXTAREA/.test((e.target || {}).tagName || "")) { var gone = sel; remove(gone); rec("刪除 " + BY_ID[gone.d.a].name, function () { restore(gone); }); dirty = true; ui(); e.stopPropagation(); }
    }, true);
    if (GM) {   // 設定選單裡加按鈕
      var list = document.getElementById("wMenuGm");
      if (list) { var mb = document.createElement("button"); mb.className = "wbtn"; mb.setAttribute("data-mfc-pass", ""); mb.setAttribute("data-close", ""); mb.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h16M6 20v-9l6-5 6 5v9M10 20v-5h4v5"/></svg><span>佈置模式</span>'; mb.onclick = function () { toggle(true); var m = document.getElementById("wMenu"); if (m) m.hidden = true; }; list.insertBefore(mb, list.firstChild); }
    }
    /* ---------- GM 地圖傳送：設定選單「🧭 地圖傳送（GM）」→ 地圖清單，點一下就傳送過去（加速場景確認） ---------- */
    if (GM) {
      var wl = document.getElementById("wMenuGm"), wp = null;
      var openWarp = function () {
        var m = document.getElementById("wMenu"); if (m) m.hidden = true;
        if (wp) { wp.hidden = !wp.hidden; return; }
        wp = document.createElement("div"); wp.id = "gmWarp"; wp.setAttribute("data-mfc-pass", "");
        wp.style.cssText = "position:fixed;right:12px;top:58px;z-index:60;max-height:calc(100vh - 80px);overflow:auto;background:rgba(14,22,40,.92);border:1px solid rgba(160,200,255,.35);border-radius:12px;padding:8px;color:#e8f1ff;font:14px/1.3 system-ui,sans-serif;min-width:220px;box-shadow:0 6px 24px rgba(0,0,0,.4)";
        var hd = document.createElement("div"); hd.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;padding:2px 4px 8px"; hd.innerHTML = "<b>🧭 地圖傳送（GM）</b>";
        var x = document.createElement("button"); x.textContent = "✕"; x.style.cssText = "background:none;border:0;color:#cfe0ff;font-size:16px;cursor:pointer"; x.onclick = function () { wp.hidden = true; }; hd.appendChild(x); wp.appendChild(hd);
        (c.gmWarps || []).forEach(function (q) {
          var b = document.createElement("button"); b.style.cssText = "display:flex;gap:8px;width:100%;text-align:left;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.08);border-radius:8px;color:inherit;padding:7px 9px;margin:3px 0;cursor:pointer;font:inherit";
          b.innerHTML = "<span style='opacity:.6;min-width:52px'>" + q.id.replace("map_", "#") + "</span><span>" + q.name + "</span>";
          b.onclick = function () { var ok = W.warp && W.warp(q.x, q.z, q.yaw, q.y); toast(ok ? "已傳送到 " + q.name : "這裡沒有地面，傳送失敗：" + q.name); };
          wp.appendChild(b);
        });
        document.body.appendChild(wp);
      };
      if (wl) { var wb = document.createElement("button"); wb.className = "wbtn"; wb.setAttribute("data-mfc-pass", ""); wb.setAttribute("data-close", ""); wb.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s7-6.2 7-11.500a7 7 0 0 0-14 0C5 14.800 12 21 12 21zM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z"/></svg><span>地圖傳送</span>'; wb.onclick = openWarp; wl.insertBefore(wb, wl.firstChild); }
      w.__gmWarp = { open: openWarp, list: function () { return c.gmWarps || []; } };
    }


    load(); ui();
    w.__layout = { count: function () { return { n: items.length + KEEP.length, max: MAX }; }, eco: FE, keep: KEEP, assets: ASSETS, items: items, native: NATIVE, removed: REMOVED, pickNative: function (h, e) { return pickNative(h, e); }, nselect: function (o) { nselect(o); }, removeNative: function (o) { removeNative(o); }, toggle: toggle, place: place, pot: setPot, setPotDefault: function (k) { curPot = k; }, save: save, undo: undo, hist: hist, arm: arm, act: act, handle: handle, setTop: setTop, pendingDraft: pendingDraft, DKEY: DKEY, get topView() { return topView; }, get details() { return details; }, putAt: putAt, why: why, select: select, remove: remove, groundHit: groundHit, get open() { return open; }, KEY: KEY };
  }

  (function wait() { var W = w.__world; if (W && W.ready && W.ctx && W.phys) start(W); else setTimeout(wait, 400); })();
})(window);
