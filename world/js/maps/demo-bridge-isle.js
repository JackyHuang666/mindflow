/*!
 * 串流載入示範模組（P1）：一座小島＋一座橋，放在主地圖東邊約 700 m 外。只在網址帶 ?demo=1 時登錄。
 * 目的：驗證模組的載入／卸載、碰撞併入與移除、記憶體回到原值。不是正式地圖。
 */
(function (w) {
  "use strict";
  var MW = w.MFWorld = w.MFWorld || {}; MW.modules = MW.modules || {};
  if (!/[?&]demo=1(&|$)/.test(location.search)) return;
  MW.modules["demo-bridge-isle"] = {
    id: "demo-bridge-isle", name: "示範橋島", seed: 5,
    bounds: { x: 700, z: 0, r: 70 },                     // 公尺（引擎座標）
    build: function (c) {                                // 座標是配置單位（× 主地圖比例 5 才是公尺）
      var isl = c.island({ x: 140, z: 0, r: 8, h: 0, pave: 5, depth: 12, seed: 5, lamps: 4, grass: false, rail: true });
      c.bridge({ pts: [[132, 0, 0], [116, 0, 0]], w: 3, lampEvery: 6, tag: "demo-bridge" });
      c.portal({ id: null, name: "示範橋島", x: 140 * c.S, z: 0, r: 3.4 });
    }
  };
})(window);
