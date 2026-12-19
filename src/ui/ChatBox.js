/* ============================================================================
 * ChatBox.js — UI 殼層：聊天框（照 ChatBox.tsx 規格，原生 JS）
 *   var cb = MFUI.mountChatBox(parent, { store, isTouch(), allowBackdropBlur(), onSendMessage(text), onFocusChange(isTyping) })
 *
 *   · 單機（沒有同行夥伴）或不是 EXPLORE 狀態時完全隱藏、不占位
 *   · 收到新訊息：浮現 5 秒後淡出（未展開時沒有底色，只靠文字陰影）；最多顯示最近 5 則
 *   · 電腦：Enter 展開並聚焦輸入框、Enter 送出、Esc 收合；手機橫式：收合時只有一顆圖示鈕
 *   · 展開時呼叫 onFocusChange(true)：外層暫停 QWER／Space／H 等快捷鍵
 *   · allowBackdropBlur：電腦 true（毛玻璃）、觸控 false（高不透明度底色）
 *   訊息來源：store.chat（ChatMessageHUD[]，senderName 空字串＝系統訊息）
 * ========================================================================== */
(function (w) {
  "use strict";
  var MFUI = w.MFUI = w.MFUI || {}, d = w.document;
  var FADE_OUT_MS = 5000;
  // 圖示（自繪 SVG：對話泡泡、送出、關閉）
  var SVG = {
    chat: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.2A8 8 0 1 1 20 12z"/></svg>',
    send: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 3 10 14"/><path d="M21 3l-7 18-4-7-7-4z"/></svg>',
    x: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'
  };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  function mountChatBox(parent, o) {
    var store = o.store, isOpen = false, showRecent = false, fadeT = 0, lastLen = 0;
    var isTouch = o.isTouch || function () { return false; };
    var allowBlur = o.allowBackdropBlur || function () { return true; };

    var box = d.createElement("div"); box.className = "mfs-cb";
    box.innerHTML = '<button type="button" class="mfs-auto mfs-cbbtn" aria-label="開啟聊天">' + SVG.chat + "</button>" +
      '<div class="mfs-cbpanel"><div class="mfs-cblist"></div>' +
      '<form class="mfs-auto mfs-cbform"><input type="text" maxlength="120" enterkeyhint="send" aria-label="聊天訊息">' +
      '<button type="submit" class="mfs-cbsend" aria-label="送出">' + SVG.send + '</button><button type="button" class="mfs-cbclose" aria-label="關閉">' + SVG.x + "</button></form></div>";
    parent.appendChild(box);
    var btn = box.querySelector(".mfs-cbbtn"), list = box.querySelector(".mfs-cblist"), form = box.querySelector("form"), inp = form.querySelector("input");

    function isMulti(s) { return (s.remotes || []).length > 0; }
    function visible(s) { return isMulti(s) && s.ui === MFUI.UI_STATE.EXPLORE; }
    function setOpen(v) {
      if (isOpen === v) return; isOpen = v;
      if (!v) { inp.value = ""; inp.blur(); }
      if (o.onFocusChange) o.onFocusChange(v);
      render();
      if (v) w.requestAnimationFrame(function () { inp.focus(); });
    }
    function render() {
      var s = store.get(), touch = isTouch();
      if (!visible(s)) { box.hidden = true; if (isOpen) setOpen(false); return; }
      box.hidden = false;
      box.classList.toggle("mfs-cb-touch", touch);
      box.classList.toggle("mfs-cb-open", isOpen);
      box.classList.toggle("mfs-cb-recent", !isOpen && showRecent);
      box.classList.toggle("mfs-cb-blur", !!allowBlur());
      inp.placeholder = touch ? "輸入訊息…" : "輸入訊息，Enter 送出";
      var recent = (s.chat || []).slice(-5);
      list.innerHTML = recent.length === 0 && isOpen ? '<span class="mfs-cbempty">輸入訊息與同行夥伴交流…</span>' :
        recent.map(function (m) {
          return '<div class="mfs-cbmsg' + (m.senderName ? "" : " sys") + '">' + (m.senderName ? '<b>' + esc(m.senderName) + "：</b>" : "") + "<span>" + esc(m.text) + "</span></div>";
        }).join("");
      if (isOpen) list.scrollTop = list.scrollHeight;
    }

    // 收到新訊息：浮現 5 秒後淡出
    store.subscribe(function (s, prev) {
      var len = (s.chat || []).length;
      if (len !== lastLen && isMulti(s)) {
        lastLen = len; showRecent = true; w.clearTimeout(fadeT);
        fadeT = w.setTimeout(function () { showRecent = false; render(); }, FADE_OUT_MS);
      }
      if (s.chat !== prev.chat || s.ui !== prev.ui || s.layout !== prev.layout || s.inputMode !== prev.inputMode || (s.remotes || []).length !== (prev.remotes || []).length) render();
    });

    // 電腦：Enter 展開、Esc 收合（只在探索狀態、非觸控）
    w.addEventListener("keydown", function (e) {
      var s = store.get(); if (!visible(s) || isTouch()) return;
      if (e.key === "Enter" && !isOpen && !e.repeat) {
        var t = e.target && e.target.tagName; if (t === "INPUT" || t === "TEXTAREA") return;
        e.preventDefault(); setOpen(true);
      } else if (e.key === "Escape" && isOpen) { e.preventDefault(); e.stopPropagation(); setOpen(false); }
    }, true);
    inp.addEventListener("keydown", function (e) { if (e.key === "Escape" && isOpen) { e.preventDefault(); e.stopPropagation(); setOpen(false); } });
    form.addEventListener("submit", function (e) {
      e.preventDefault(); var t = inp.value.trim();
      if (t && o.onSendMessage) o.onSendMessage(t);
      setOpen(false);
    });
    box.querySelector(".mfs-cbclose").onclick = function () { setOpen(false); };
    btn.onclick = function () { setOpen(true); };
    render();
    return { el: box, open: function () { setOpen(true); }, close: function () { setOpen(false); }, isOpen: function () { return isOpen; } };
  }
  MFUI.mountChatBox = mountChatBox;
})(window);
