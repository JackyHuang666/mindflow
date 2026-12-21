/*!
 * 串流載入示範模組（P1）：一座小島＋一座橋，放在主地圖東邊約 700 m 外。只在網址帶 ?demo=1 時登錄。
 * 目的：驗證模組的載入／卸載、碰撞併入與移除、記憶體回到原值。不是正式地圖。
 */
(function (w) {
  "use strict";
  var MW = w.MFWorld = w.MFWorld || {}; MW.modules = MW.modules || {};
  if (!/[?&]demo=1(&|$)/.test(location.search)) return;

  // 植栽登記要放在模組載入時（不是 build 裡），GM 素材庫才看得到；gm 欄位＝出現在素材庫、一次放一片
  if (MW.plants) {
    MW.plants.define({ id: "demo-fern", name: "示範蕨叢", matKey: "leaf", maxTris: 16, maxInstances: 8000, cell: 40, gm: { icon: "🌿", cat: "花卉植栽", n: 400, r: 6 }, geometry: function (T) { var g = new T.ConeGeometry(0.35, 0.9, 5); g.translate(0, 0.45, 0); return g; } });
    MW.plants.define({ id: "demo-grassTuft", name: "示範草叢", matKey: "leafDark", maxTris: 8, maxInstances: 20000, cell: 40, density: { low: 0.3, mid: 0.5, high: 1 }, gm: { icon: "🌱", cat: "花卉植栽", n: 800, r: 6 }, geometry: function (T) { var g = new T.PlaneGeometry(0.5, 0.6, 1, 1); g.translate(0, 0.3, 0); return g; } });
    MW.plants.define({ id: "demo-tree", name: "示範小樹", matKey: "leaf", castShadow: true, maxTris: 80, maxInstances: 300, cell: 60, gm: { icon: "🌳", cat: "花卉植栽", n: 12, r: 8 }, geometry: function (T) { var g = new T.IcosahedronGeometry(1.1, 1); g.translate(0, 2.2, 0); return g; } });
  }
  MW.modules["demo-bridge-isle"] = {
    id: "demo-bridge-isle", name: "示範橋島", seed: 5,
    bounds: { x: 700, z: 0, r: 70 },                     // 公尺（引擎座標）
    build: function (c) {                                // 座標是配置單位（× 主地圖比例 5 才是公尺）
      var isl = c.island({ x: 140, z: 0, r: 8, h: 0, pave: 5, depth: 12, seed: 5, lamps: 4, grass: false, rail: true });
      c.bridge({ pts: [[132, 0, 0], [116, 0, 0]], w: 3, lampEvery: 6, tag: "demo-bridge" });
      c.portal({ id: null, name: "示範橋島", x: 140 * c.S, z: 0, r: 3.4 });
      // 植栽登記工具示範（world-plants.js）：三種低面數植栽，實例數故意放大，用來看成本報告與密度倍率
      var P = MW.plants;
      if (P) {
        var cx = 700, cz = 0;
        P.scatter(c, "demo-fern", { x: cx, z: cz, r: 36, n: 1200, seed: 11 });
        P.scatter(c, "demo-grassTuft", { x: cx, z: cz, r: 36, n: 3000, seed: 12 });
        P.scatter(c, "demo-tree", { x: cx, z: cz, r: 34, n: 60, seed: 13, scale: [0.8, 1.5] });
      }
    }
  };
})(window);
