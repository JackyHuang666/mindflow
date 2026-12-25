/*!
 * SlowZones — 減速區（水元素特殊技能 4「止水領域」）：球形範圍內的機關、平台、敵人時間變慢；玩家不受影響
 *   任何會動的東西更新時，把經過的時間乘上 at() 就會變慢：
 *     dt *= MFChar.SlowZones.at(x, y, z)     // 不在範圍內＝1，在止水領域裡＝0.7
 *   add({ x, y, z, r, k }) → 區域物件；remove(區域)；重疊時取最慢的，不疊加
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, L = [];
  NS.SlowZones = {
    add: function (q) { L.push(q); return q; },
    remove: function (q) { var i = L.indexOf(q); if (i >= 0) L.splice(i, 1); },
    at: function (x, y, z) { for (var i = 0, k = 1; i < L.length; i++) { var q = L[i], a = x - q.x, b = (y || 0) - q.y, c = z - q.z; if (a * a + b * b + c * c < q.r * q.r) k = Math.min(k, q.k); } return k; },
    any: function () { return L.length > 0; }, clear: function () { L.length = 0; }
  };
})(window);
