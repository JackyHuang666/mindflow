/* ============================================================================
 * useLoLInput.js — UI 殼層：LoL 風格指令層（桌機＋手機共用）
 *   原生 JS；MFUI.createLoLInput({ store, canvas, onCommand, onMove })
 *
 *   桌機鍵位（e.code，不受輸入法影響）：
 *     Q W E R  技能欄 4～7     A 技能欄 1（能量球）  D 技能欄 3  F 技能欄 8  G 技能欄 2（抓取／進入）
 *     B        回到世界樹
 *     Space    跳躍（攀爬）       Y    鏡頭置中鎖定角色（LoL 的 Y）
 *     C        導師檢視          H    純淨模式      Esc  回到探索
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
    KeyA: { type: "skill", key: "A" }, KeyD: { type: "skill", key: "D" }, KeyF: { type: "skill", key: "F" }, KeyG: { type: "skill", key: "G" },
    KeyB: { type: "aux", key: "B" },
    Space: { type: "jump" }, KeyY: { type: "camera" }, KeyC: { type: "mentor" }, KeyH: { type: "zen" }, Escape: { type: "back" }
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
        case "mentor":
          if (s.ui === S.MINIGAME || s.ui === S.ZEN_MODE) return report(out, true);
          setUi(s.ui === S.MENTOR_INSPECT ? S.EXPLORE : S.MENTOR_INSPECT); break;
        case "zen":
          if (s.ui === S.MINIGAME) return report(out, true);
          setUi(s.ui === S.ZEN_MODE ? S.EXPLORE : S.ZEN_MODE); break;
        case "minigame": setUi(s.ui === S.MINIGAME ? S.EXPLORE : S.MINIGAME); break;
        case "back": if (s.ui === S.EXPLORE) return report(out, true); setUi(S.EXPLORE); break;
      }
      return report(out, false);
    }
    function report(out, blocked) { out.blocked = blocked; onCommand(out); return out; }
    api.exec = exec;

    function typing(e) { var t = e.target; return t && (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable); }
    function onKey(e) {
      if (!api.enabled || e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing(e) || store.get().typing) return;   // 聊天輸入中暫停快捷鍵
      var m = KEYMAP[e.code]; if (!m) return;
      e.preventDefault();                                      // Space 不捲動頁面
      exec(m, "key");
    }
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
      w.addEventListener("keydown", onKey);
      if (canvas) canvas.addEventListener("contextmenu", onContext);
      return api;
    };
    api.detach = function () {
      w.removeEventListener("keydown", onKey);
      if (canvas) canvas.removeEventListener("contextmenu", onContext);
    };
    api.KEYMAP = KEYMAP;
    return api;
  }
  MFUI.createLoLInput = createLoLInput;
})(window);
