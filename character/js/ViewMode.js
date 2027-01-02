/*!
 * ViewMode — 2.5D 視角（2027-01-02）：固定方向斜上方俯視；3D 學院與練習場共用，記在這台裝置（localStorage["mf-view"]）
 *   方向固定、不會自己轉；左右拖曳超過一段距離才平順轉 45 度（建築擋住時換個方向看）；雙指、滾輪可以縮放，上下拖曳不作用。
 *   室內、搭光梯、打噴火龍時由各頁自己暫停，回到戶外或打完再恢復。
 *   頁面上任何 [data-view25] 按鈕都會自動變成開關。
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, d = w.document, v = false, to = 0, acc = 0, STEP = Math.PI / 4, DRAG = 70;
  try { v = w.localStorage.getItem("mf-view") === "25"; } catch (e) {}
  function paint() { [].forEach.call(d.querySelectorAll("[data-view25]"), function (b) { b.textContent = "視角：" + (v ? "2.5D" : "一般"); b.setAttribute("aria-pressed", v ? "true" : "false"); }); }
  var S = NS.ViewMode = {
    PITCH: 0.87, TILT: 0,   // 角色在畫面正中：固定方向時四面八方都要看得到
   
    on: function () { return v; },
    set: function (on) { v = !!on; try { w.localStorage.setItem("mf-view", v ? "25" : "0"); } catch (e) {} paint(); },
    /** 每格呼叫一次：yaw＝目前方向、drag＝這一格左右拖曳的像素；回傳新的方向 */
    yaw: function (yaw, drag, dt, snap) {
      if (drag) { acc += drag; if (Math.abs(acc) > DRAG) { to -= Math.sign(acc) * STEP; acc = 0; } } else acc *= Math.exp(-2 * dt);
      return snap ? to : NS.math.dampAngle(yaw, to, 7, dt);
    }
  };
  d.addEventListener("click", function (e) { var b = e.target && e.target.closest && e.target.closest("[data-view25]"); if (b) S.set(!v); });
  if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", paint); else paint();
})(window);
