/* ============================================================================
 * uiAdaptation.js — UI 殼層：輸入模式偵測與版面切換（原生 JS）
 *   var ad = MFUI.createAdaptation({ store })
 *
 *   inputMode："touch"（觸控橫式版面）或 "pointer"（桌機版面）
 *     · 一開始看 (pointer: coarse)
 *     · 之後依「最後一次使用的輸入」即時切換：手指／觸控筆按下 → touch；
 *       滑鼠按下或按了 LoL 快捷鍵 → pointer（例如平板接上鍵盤滑鼠）
 *   orient："landscape"／"portrait"（觸控直式時 HUD 顯示「請橫放」提示）
 *   結果寫進 store（inputMode、orient），GameHUD 依此設定 data-layout／data-orient。
 *   樣式在 uiAdaptation.css；只在 window 上被動監聽，不攔截任何事件。
 * ========================================================================== */
(function (w) {
  "use strict";
  var MFUI = w.MFUI = w.MFUI || {};
  var KEYS = /^(Key[QWERASDFGBCHY]|Space|Tab)$/;

  function mq(q) { try { return w.matchMedia(q); } catch (e) { return null; } }

  function createAdaptation(o) {
    var store = o.store, coarse = mq("(pointer: coarse)"), portrait = mq("(orientation: portrait)");
    function orient() { return portrait ? (portrait.matches ? "portrait" : "landscape") : (w.innerHeight > w.innerWidth ? "portrait" : "landscape"); }
    function set(mode) {
      var s = store.get(), o2 = orient(), patch = {};
      if (mode && s.inputMode !== mode) patch.inputMode = mode;
      if (s.orient !== o2) patch.orient = o2;
      if (Object.keys(patch).length) store.set(patch);
    }
    function onPointer(e) {
      if (e.pointerType === "touch" || e.pointerType === "pen") set("touch");
      else if (e.pointerType === "mouse") set("pointer");
    }
    function onKey(e) { if (!e.repeat && KEYS.test(e.code)) set("pointer"); }
    function onCoarse() { set(coarse.matches ? "touch" : "pointer"); }
    function onResize() { set(null); }

    w.addEventListener("pointerdown", onPointer, { capture: true, passive: true });
    w.addEventListener("keydown", onKey, { capture: true, passive: true });
    w.addEventListener("resize", onResize, { passive: true });
    if (coarse && coarse.addEventListener) coarse.addEventListener("change", onCoarse);
    if (portrait && portrait.addEventListener) portrait.addEventListener("change", onResize);
    set(coarse && coarse.matches ? "touch" : "pointer");

    return {
      get: function () { var s = store.get(); return { inputMode: s.inputMode, orient: s.orient }; },
      set: function (mode) { set(mode); },
      destroy: function () {
        w.removeEventListener("pointerdown", onPointer, { capture: true });
        w.removeEventListener("keydown", onKey, { capture: true });
        w.removeEventListener("resize", onResize);
        if (coarse && coarse.removeEventListener) coarse.removeEventListener("change", onCoarse);
        if (portrait && portrait.removeEventListener) portrait.removeEventListener("change", onResize);
      }
    };
  }
  MFUI.createAdaptation = createAdaptation;
})(window);
