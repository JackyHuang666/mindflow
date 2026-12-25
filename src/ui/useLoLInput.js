/* ============================================================================
 * useLoLInput.js — UI 殼層：LoL 風格指令層（桌機＋手機共用）
 *   原生 JS；MFUI.createLoLInput({ store, canvas, onCommand, onMove })
 *
 *   桌機鍵位（e.code，不受輸入法影響）：
 *     Q W E R  技能欄 1～4     A S D F  技能欄 5～8     G 抓取／進入（不佔技能欄）
 *     C        技能書：短按＝下一本、長按 0.4 秒＝跳出七本書的選單（滑鼠點選）
 *     B        回到世界樹
 *     Space    跳躍（攀爬）       Y    鏡頭置中鎖定角色（LoL 的 Y）
 *     Tab      導師檢視（也可以點頭像）  H 純淨模式  Esc 回到探索／關閉選單
 *     右鍵     EXPLORE（與純淨模式）時點擊地面移動：攔截 canvas 的 contextmenu，
 *              把座標交給 onMove（單機版先印在 Console）
 *   手機：HUD 的按鈕與搖桿呼叫 input.exec(指令, "touch")，和鍵盤走同一條路。
 *
 *   所有指令都先看 STATE_CONFIG：不允許的狀態直接忽略並回報 { blocked: true }。
 *   只在這個殼層自己的 canvas／視窗上監聽，不攔截現有遊戲的事件。
 * ========================================================================== */
(function (w) {
  "use strict";
  var MFUI = w.MFUI = w.MFUI || {};
  var KEYMAP = {
    KeyQ: { type: "skill", key: "Q" }, KeyW: { type: "skill", key: "W" }, KeyE: { type: "skill", key: "E" }, KeyR: { type: "skill", key: "R" },
    KeyA: { type: "skill", key: "A" }, KeyS: { type: "skill", key: "S" }, KeyD: { type: "skill", key: "D" }, KeyF: { type: "skill", key: "F" },
    KeyG: { type: "grab" },                                   // G＝抓取／進入（不佔技能欄）
    KeyB: { type: "aux", key: "B" },
    KeyC: { type: "bookKey" },                                // 短按／長按在 bookKey() 判斷
    Space: { type: "jump" }, KeyY: { type: "camera" }, Tab: { type: "mentor" }, KeyH: { type: "zen" }, Escape: { type: "back" }
  };

  function createLoLInput(o) {
    var S = MFUI.UI_STATE, CFG = MFUI.STATE_CONFIG, store = o.store, canvas = o.canvas;
    var onCommand = o.onCommand || function (c) { console.log("[LoLInput]", c); };
    var onMove = o.onMove || function (p) { console.log("[LoLInput] 右鍵移動", p); };
    var api = { enabled: true };

    function cfg() { return CFG[store.get().ui]; }
    function setUi(next) { var s = store.get(); if (s.ui !== next) store.set({ prevUi: s.ui, ui: next }); }

    // 統一的指令入口（鍵盤、滑鼠、觸控按鈕都走這裡）
    function exec(cmd, src) {
      if (!api.enabled) return { blocked: true };
      var c = cfg(), s = store.get(), out = Object.assign({ src: src || "key", state: s.ui }, cmd);
      switch (cmd.type) {
        case "skill": if (!c.skills) return report(out, true); break;
        case "aux":   if (!c.aux) return report(out, true); break;
        case "camera": if (!c.camera) return report(out, true); store.set({ camLock: !s.camLock }); out.lock = !s.camLock; break;
        case "joystick": if (!c.joystick) return report(out, true); break;
        case "jump": if (!c.jump) return report(out, true); break;
        case "grab": if (!c.skills) return report(out, true); break;
        case "mentor":
          if (s.ui === S.MINIGAME || s.ui === S.ZEN_MODE) return report(out, true);
          setUi(s.ui === S.MENTOR_INSPECT ? S.EXPLORE : S.MENTOR_INSPECT); break;
        case "zen":
          if (s.ui === S.MINIGAME) return report(out, true);
          setUi(s.ui === S.ZEN_MODE ? S.EXPLORE : S.ZEN_MODE); break;
        case "minigame": setUi(s.ui === S.MINIGAME ? S.EXPLORE : S.MINIGAME); break;
        case "back":
          if (s.bookMenu) { store.set({ bookMenu: false }); break; }   // 先關技能書選單
          if (s.ui === S.EXPLORE) return report(out, true); setUi(S.EXPLORE); break;
        case "book": if (!c.skills) return report(out, true); out.book = w.MFUI.nextBook(s.book); store.set({ book: out.book, bookMenu: false }); break;
        case "bookMenu": if (!c.skills) return report(out, true); store.set({ bookMenu: !s.bookMenu }); break;
      }
      return report(out, false);
    }
    function report(out, blocked) { out.blocked = blocked; onCommand(out); return out; }
    api.exec = exec;

    // C：短按＝下一本技能書，長按 0.4 秒＝跳出選單（鍵盤與遊戲橋接共用）
    var bookT = 0, bookT0 = 0, LONG = 400;
    api.bookKey = function (down) {
      if (down) { if (bookT) return; bookT0 = w.performance.now(); bookT = w.setTimeout(function () { bookT = 0; exec({ type: "bookMenu" }, "key"); }, LONG); }
      else if (bookT) {                                        // 計時器還沒跑（畫面忙時可能延遲）：用按住的時間判斷
        w.clearTimeout(bookT); bookT = 0;
        exec({ type: w.performance.now() - bookT0 >= LONG ? "bookMenu" : "book" }, "key");
      }
    };
    function typing(e) { var t = e.target; return t && (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable); }
    function onKey(e) {
      if (!api.enabled || e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing(e) || store.get().typing) return;   // 聊天輸入中暫停快捷鍵
      var m = KEYMAP[e.code]; if (!m) return;
      e.preventDefault();                                      // Space 不捲動頁面、Tab 不切換焦點
      if (m.type === "bookKey") return api.bookKey(true);
      exec(m, "key");
    }
    function onKeyUp(e) { if (e.code === "KeyC") api.bookKey(false); }
    // 右鍵移動：只在允許的狀態下攔截，其他狀態保留瀏覽器原本的行為
    function onContext(e) {
      if (!api.enabled || !cfg().rightClickMove) return;
      e.preventDefault();
      var r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      var p = { x: x, y: y, nx: r.width ? x / r.width : 0, ny: r.height ? y / r.height : 0, state: store.get().ui };
      onMove(p);
      onCommand(Object.assign({ type: "move", src: "mouse", blocked: false }, p));
    }
    api.attach = function () {
      w.addEventListener("keydown", onKey); w.addEventListener("keyup", onKeyUp);
      if (canvas) canvas.addEventListener("contextmenu", onContext);
      return api;
    };
    api.detach = function () {
      w.removeEventListener("keydown", onKey); w.removeEventListener("keyup", onKeyUp);
      if (canvas) canvas.removeEventListener("contextmenu", onContext);
    };
    api.KEYMAP = KEYMAP;
    return api;
  }
  MFUI.createLoLInput = createLoLInput;
})(window);
