/*!
 * SoundSwitch — 音效開關（設定選單的「音效」），記在這台裝置（localStorage["mf-sfx"]）；練習場與 3D 學院共用
 *   發聲前先問 MFChar.SoundSwitch.off()；網址 ?mute=1 一律靜音
 *   頁面上任何 [data-sfx] 按鈕都會自動變成開關
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, d = w.document, MUTE = /[?&]mute=1/.test(w.location.search), v = false;
  try { v = w.localStorage.getItem("mf-sfx") === "0"; } catch (e) {}
  function paint() { [].forEach.call(d.querySelectorAll("[data-sfx]"), function (b) { b.textContent = "音效：" + (v ? "關" : "開"); b.setAttribute("aria-pressed", v ? "false" : "true"); }); }
  var S = NS.SoundSwitch = { off: function () { return MUTE || v; }, set: function (on) { v = !on; try { w.localStorage.setItem("mf-sfx", on ? "1" : "0"); } catch (e) {} paint(); } };
  d.addEventListener("click", function (e) { var b = e.target && e.target.closest && e.target.closest("[data-sfx]"); if (b) S.set(v); });
  if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", paint); else paint();
})(window);
