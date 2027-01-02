/* ============================================================================
 * fieldHUD.js — 3D 學院：小地圖下方的地名、選單裡的「背包」、右上角的「全螢幕」（排版在 fieldHUD.css）
 *   地名：在光梯樓層上＝樓層名；中央廣場範圍內＝中央廣場；其他＝最近的村莊
 * ========================================================================== */
(function (w) {
  "use strict";
  var d = w.document, el = d.getElementById("wPlace"), bg = d.getElementById("wBag"), PLAZA = 60, NEAR = 75;
  if (bg) bg.addEventListener("click", function () { var b = d.querySelector(".mfb-btn"); if (b) b.click(); });   // 和右上角的背包鈕開同一個面板（gameBag.js）
  /* 全螢幕：由主畫面執行（index.html 的 __mfFs），整個網頁一起放大；單獨開啟 3D 學院時沒有這顆 */
  (function () {
    var b = d.getElementById("wFs"), F = null, pd; try { F = w.parent !== w && w.parent.__mfFs; pd = w.parent.document; } catch (e) { F = null; }
    if (!b || !F) return;
    function sync() { var on = F.on(), t = on ? "離開全螢幕" : "全螢幕"; b.hidden = !F.ok(); b.setAttribute("aria-pressed", on ? "true" : "false"); b.setAttribute("aria-label", t); b.title = t; }
    var EV = ["fullscreenchange", "webkitfullscreenchange"]; EV.forEach(function (k) { pd.addEventListener(k, sync); });
    w.addEventListener("pagehide", function () { EV.forEach(function (k) { pd.removeEventListener(k, sync); }); });
    b.addEventListener("click", function () { F.toggle(); b.blur(); }); sync();      // blur：之後按空白鍵跳躍才不會又觸發按鈕
  })();
  if (!el) return;
  function place() {
    var W = w.__world, P = W.player.controller.pos, best = null, bd = NEAR;
    (W.ctx.indoors || []).forEach(function (Z) { if (!best && Z.label && P.y > Z.y0 && P.y < Z.y1 && Math.hypot(P.x - Z.x, P.z - Z.z) < Z.r) best = Z.label; });      // 室內房間自己的名稱
    (W.ctx.lifts || []).forEach(function (L) {
      if (!best && L.stops && L.names && Math.hypot(P.x - L.x, P.z - L.z) < 40 && P.y > L.stops[0] - 3) {
        for (var i = 1, k = 0; i < L.stops.length; i++) if (Math.abs(L.stops[i] - P.y) < Math.abs(L.stops[k] - P.y)) k = i;
        best = L.names[k];
      }
    });
    if (best) return best;
    if (w.MFWorldMap) { var a = w.MFWorldMap.areaAt(P.x, P.z); if (a) return a; }                 // 區域定義在 worldMap.js
    if (Math.hypot(P.x, P.z) < PLAZA) return "中央廣場";
    W.ctx.portals.forEach(function (p) { var q = Math.hypot(P.x - p.x, P.z - p.z); if (p.name && q < bd) { bd = q; best = p.name; } });
    return best || "身心智慧學院";
  }
  w.setInterval(function () { if (!w.__world || !w.__world.ready) return; var t = place(); if (el.textContent !== t) el.textContent = t; }, 500);
})(window);
