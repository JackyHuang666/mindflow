/* ============================================================================
 * PartyBar.js — UI 殼層：同行夥伴頭像列（照 PartyBar.tsx 規格，原生 JS）
 *   var bar = MFUI.mountPartyBar(parent, { store, maxVisible: 4, onFocusPlayer(player) })
 *
 *   · 單機（沒有夥伴）或不是 EXPLORE 狀態（導師檢視、小遊戲、純淨模式）時完全不顯示
 *   · 最多顯示 maxVisible 位，其餘收合成「+N」
 *   · 頭像：圓形、五元素外框色；沒有頭像圖時顯示名字第一個字（元素色）
 *   · 右下狀態微光點：小遊戲／純淨模式＝琥珀色（專注中），其他＝綠色；不放文字與數值
 *   · 電腦：小地圖下方直排，滑鼠移上去才顯示名字；手機橫式：小地圖右側橫排（點擊熱區 48 px）
 *   · 點頭像 → onFocusPlayer(player)（例如鏡頭看過去）
 *   根元素 pointer-events:none，只有頭像按鈕可以點。
 * ========================================================================== */
(function (w) {
  "use strict";
  var MFUI = w.MFUI = w.MFUI || {}, d = w.document;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  function mountPartyBar(parent, o) {
    var store = o.store, max = o.maxVisible || 4, list = [];
    var bar = d.createElement("div"); bar.className = "mfs-party"; bar.setAttribute("aria-label", "同行夥伴");
    parent.appendChild(bar);
    bar.addEventListener("click", function (e) {
      var b = e.target.closest("[data-pid]"); if (!b) return;
      var p = list.filter(function (x) { return x.id === b.dataset.pid; })[0];
      if (p && o.onFocusPlayer) o.onFocusPlayer(p);
    });
    var lastSig = null;
    function render(s) {
      var players = s.remotes || [], show = players.length > 0 && s.ui === MFUI.UI_STATE.EXPLORE;
      var sig = show ? players.map(function (p) { return [p.id, p.name, p.avatarUrl, p.elementColor, p.mode].join(","); }).join("|") : "";
      if (sig === lastSig) { list = players; return; }   // 只有位置改變時不重畫
      lastSig = sig; list = players;
      if (!show) { bar.innerHTML = ""; bar.hidden = true; return; }
      bar.hidden = false;
      var vis = players.slice(0, max), more = players.length - max;
      bar.innerHTML = vis.map(function (p) {
        var busy = p.mode === "MINIGAME" || p.mode === "ZEN_MODE";
        var face = p.avatarUrl ? '<img src="' + esc(p.avatarUrl) + '" alt="' + esc(p.name) + '">'
          : '<span style="color:' + esc(p.elementColor) + '">' + esc(p.name.slice(0, 1)) + "</span>";
        return '<button type="button" class="mfs-auto mfs-pb" data-pid="' + esc(p.id) + '" title="' + esc(p.name + (busy ? "（專注中）" : "")) + '" aria-label="' + esc(p.name + (busy ? "（專注中）" : "")) + '"' +
          ' style="--c:' + esc(p.elementColor) + '">' + face + '<i class="mfs-pbdot' + (busy ? " busy" : "") + '"></i><em class="mfs-pbname">' + esc(p.name) + "</em></button>";
      }).join("") + (more > 0 ? '<div class="mfs-pbmore">+' + more + "</div>" : "");
    }
    var unsub = store.subscribe(function (s) { render(s); });
    render(store.get());
    return { el: bar, destroy: function () { unsub(); bar.remove(); } };
  }
  MFUI.mountPartyBar = mountPartyBar;
})(window);
