/*!
 * MFDock — 主畫面左下角「訊息列」（2026-12-25，聊天功能第 1 步：只有玩家自己的系統消息，不連雲端）
 * 收合：上方增益小圖示（點了看說明）＋一行最新消息與未讀數；點開：系統消息面板。
 * 資料：玩家紀錄 p.log（由新到舊，plog 寫入）；已讀位置存在 p.dockSeen（最後看過那一筆的時間）。
 * 之後加學院／夥伴頻道時，在 list() 換來源、在面板標題列加分頁。
 * index.html：init({ getP, save, icon(l), openPet })、buffs([{ico, short, text, pet}])、refresh()、place({left, bottom, width, portrait})
 */
(function (w) {
  "use strict";
  var d = w.document, H = {}, el = null, buffs = [], tip = -1, isOpen = false, lastT = null, lastP = null, MAX = 60;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function q(s) { return el.querySelector(s); }
  function list(p) { return (p.log || []).slice(0, MAX); }
  function newest(p) { return p.log && p.log[0] ? p.log[0].t : ""; }
  function unread(p) { var s = p.dockSeen || ""; return list(p).filter(function (l) { return l.t > s; }).length; }
  function two(n) { return ("0" + n).slice(-2); }
  function when(t) { var a = new Date(t), n = new Date(), hm = two(a.getHours()) + ":" + two(a.getMinutes()); return a.toDateString() === n.toDateString() ? hm : (a.getMonth() + 1) + "/" + a.getDate() + " " + hm; }
  function gain(l) { return (l.xp ? '<b class="x">+' + l.xp + " XP</b>" : "") + (l.coin ? '<b class="c">' + (l.coin > 0 ? "+" : "") + l.coin + " 🪙</b>" : ""); }

  function init(o) {
    H = o; el = d.createElement("div"); el.id = "msg-dock"; el.className = "mdk";
    el.innerHTML = '<div class="mdk-tip" role="status" hidden></div><div class="mdk-buffs"></div>' +
      '<button type="button" class="mdk-line" aria-expanded="false" aria-controls="mdk-panel"><i aria-hidden="true">💬</i><span class="mdk-last"></span><em class="mdk-n" hidden></em></button>' +
      '<section class="mdk-panel" id="mdk-panel" role="dialog" aria-label="系統消息" hidden><header><b>💬 系統消息</b><button type="button" class="mdk-x" aria-label="收起">▾</button></header><div class="mdk-list" tabindex="0"></div></section>';
    d.body.appendChild(el);
    ["pointerdown", "mousedown", "touchstart", "wheel"].forEach(function (n) { el.addEventListener(n, function (e) { e.stopPropagation(); }, { passive: true }); });   // 不要拖到後面的場景
    el.addEventListener("click", function (e) {
      e.stopPropagation(); var t = e.target.closest("button"); if (!t) return;
      if (t.classList.contains("mdk-line")) return open();
      if (t.classList.contains("mdk-x")) return close(true);
      if (t.classList.contains("mdk-pet")) { tip = -1; drawBuffs(); if (H.openPet) H.openPet(); return; }
      if (t.dataset.b != null) { tip = tip === +t.dataset.b ? -1 : +t.dataset.b; drawBuffs(); }
    });
    d.addEventListener("pointerdown", function (e) { if (el.contains(e.target)) return; if (tip >= 0) { tip = -1; drawBuffs(); } if (isOpen) close(); }, true);
    d.addEventListener("keydown", function (e) { if (e.key === "Escape" && isOpen) close(true); });
    refresh();
  }
  function setBuffs(a) { buffs = a || []; if (tip >= buffs.length) tip = -1; if (el) drawBuffs(); }
  function drawBuffs() {
    q(".mdk-buffs").innerHTML = buffs.map(function (b, i) { return '<button type="button" data-b="' + i + '" aria-expanded="' + (i === tip) + '" aria-label="增益：' + esc(b.text) + '"><i aria-hidden="true">' + b.ico + "</i>" + esc(b.short) + "</button>"; }).join("");
    var t = q(".mdk-tip"), b = buffs[tip]; t.hidden = !b;
    t.innerHTML = b ? esc(b.text) + (b.pet ? '<button type="button" class="mdk-pet">查看寵物技能</button>' : "") : "";
  }
  function refresh() {
    if (!el || !H.getP) return; var p = H.getP(); if (!p) return;
    if (p.dockSeen == null) p.dockSeen = newest(p);   // 第一次使用：舊紀錄都算已讀
    if (isOpen && newest(p) > p.dockSeen) p.dockSeen = newest(p);
    var l = list(p)[0], n = unread(p), nw = q(".mdk-n"), line = q(".mdk-line");
    q(".mdk-last").innerHTML = l ? esc(l.r) : "還沒有消息，玩一場遊戲試試看！";
    nw.hidden = !n; nw.textContent = n > 99 ? "99+" : n;
    line.setAttribute("aria-label", "系統消息" + (n ? "，" + n + " 則未讀" : "") + (l ? "，最新：" + l.r : ""));
    if (lastP === p && lastT !== null && l && l.t > lastT) { line.classList.remove("pop"); void line.offsetWidth; line.classList.add("pop"); }
    lastP = p; lastT = l ? l.t : ""; if (isOpen) drawList(p);
  }
  function drawList(p) {
    var a = list(p).slice().reverse(), box = q(".mdk-list"), end = box.scrollHeight - box.scrollTop - box.clientHeight < 40;   // 新的在最下面，和聊天一樣
    box.innerHTML = a.length ? a.map(function (l) { return '<div class="mdk-m"><i aria-hidden="true">' + H.icon(l) + "</i><p>" + esc(l.r) + gain(l) + "</p><time>" + when(l.t) + "</time></div>"; }).join("") : '<p class="mdk-none">還沒有消息。玩遊戲、簽到、完成任務，都會記在這裡。</p>';
    if (end) box.scrollTop = box.scrollHeight;
  }
  function open() {
    var p = H.getP(); isOpen = true; tip = -1; drawBuffs(); el.classList.add("open"); q(".mdk-panel").hidden = false; q(".mdk-line").setAttribute("aria-expanded", "true");
    var had = unread(p); p.dockSeen = newest(p); if (had && H.save) H.save();
    drawList(p); q(".mdk-list").scrollTop = 1e6; refresh(); q(".mdk-x").focus({ preventScroll: true });
  }
  function close(focus) { if (!isOpen) return; isOpen = false; el.classList.remove("open"); q(".mdk-panel").hidden = true; q(".mdk-line").setAttribute("aria-expanded", "false"); if (focus) q(".mdk-line").focus({ preventScroll: true }); }
  function place(o) { if (!el) return; el.style.left = o.left + "px"; el.style.bottom = o.bottom + "px"; el.style.setProperty("--mdk-w", o.width + "px"); el.classList.toggle("off", !!o.portrait); }
  w.MFDock = { init: init, buffs: setBuffs, refresh: refresh, open: open, close: close, place: place, isOpen: function () { return isOpen; } };
})(window);
