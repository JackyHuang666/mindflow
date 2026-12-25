/*!
 * SkillKeyboard — 電腦版技能設定：鍵盤視窗＋技能設定（2026-12-13 改版）
 *   上方：鍵盤。技能欄 1～8 的按鍵固定（1＝F、2＝E、3＝G、4～7＝數字 1～4、8＝R，和手機右下角的 1～8 號鈕對應），
 *         按鍵上顯示「技能欄N」；W A S D／方向鍵、Shift、Space、C 是固定操作。
 *         其他空白鍵（5～0、Q、T、Y…）可以另外放技能，只在電腦上使用：點一下按鍵（或直接按實體鍵），下方出現選單。
 *         LoL 操作介面開著時（MFChar.KeyLayout.active()）改顯示 Q W E R A S D F＝技能欄 1～8 與 LoL 的固定鍵。
 *   下方：技能設定。技能欄 1～8 各選一個技能；被特殊技能佔用的欄位（能量球、範圍魔法、地元素特殊技能）和技能欄 2（抓取／進入）顯示「固定」。
 *
 * 用法：var kb = MFChar.SkillKeyboard({ list, input, toast, slots: [{ pos, code }], slotInfo(pos)→{ fixed, id, free }, setSlot(pos, id),
 *                                      extraKeys: [code], getExtra(code), setExtra(code, id), reset() }); kb.open();
 */
(function (w) {
  "use strict";
  var NS = w.MFChar, d = w.document;

  // 固定按鍵（不能放技能）
  var BASE_FIXED = { KeyW: "前進", KeyA: "左移", KeyS: "後退", KeyD: "右移", ShiftLeft: "跑步", Space: "跳躍", KeyC: "慶祝", KeyX: "慶祝",
    ArrowUp: "前進", ArrowDown: "後退", ArrowLeft: "左移", ArrowRight: "右移" };
  var ROWS = [
    ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Digit0"],
    ["KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyU", "KeyI", "KeyO", "KeyP"],
    ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL"],
    ["ShiftLeft", "KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM"],
    ["Space"]
  ];
  var ARROWS = [[null, "ArrowUp", null], ["ArrowLeft", "ArrowDown", "ArrowRight"]];
  function cap(code) {
    if (/^Digit/.test(code)) return code.slice(5);
    if (/^Key/.test(code)) return code.slice(3);
    return { ShiftLeft: "Shift", Space: "Space", ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→" }[code] || code;
  }
  /** 技能圖示（依名稱） */
  function icon(e) {
    var id = e ? e.id : "";
    return /heal/i.test(id) ? "💚" : /area/i.test(id) ? "🌀" : /cast/i.test(id) ? "✨" : /2H$/.test(id) ? "🔥" : /magicAttack3/.test(id) ? "⚡" : /magicAttack/.test(id) ? "🔮" :
      /cast/i.test(id) ? "✨" : /roll/i.test(id) ? "🤸" : /flip/i.test(id) ? "🌪️" : /climb/i.test(id) ? "🧗" : /throw/i.test(id) ? "🎯" :
      /club|sword/i.test(id) ? "⚔️" : /hit|death/i.test(id) ? "💥" : /victory/i.test(id) ? "🏆" : "✨";
  }
  function short(e) { return e ? e.label.replace(/\s+/g, "").replace(/^單手魔法攻擊/, "魔攻").replace(/^雙手魔法攻擊/, "雙手魔攻") : ""; }

  var CSS = "" +
    ".mfkb{position:fixed;inset:0;z-index:85;display:grid;place-items:center;background:rgba(6,14,24,.5);font-family:'Noto Sans TC',system-ui,sans-serif;color:#fff}" +
    ".mfkb[hidden]{display:none}" +
    ".mfkb-box{width:min(900px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:auto;box-sizing:border-box;background:rgba(18,30,42,.97);border:1px solid rgba(255,255,255,.18);border-radius:18px;padding:16px 18px 18px;box-shadow:0 18px 50px rgba(0,0,0,.45)}" +
    ".mfkb-hd{display:flex;align-items:center;gap:10px;margin-bottom:4px}.mfkb-hd h3{margin:0;font-size:18px;flex:1}" +
    ".mfkb-hd button,.mfkb-ft button{font:700 13px/1 inherit;font-family:inherit;color:#fff;border:1px solid rgba(255,255,255,.35);border-radius:10px;padding:9px 12px;background:rgba(255,255,255,.08);cursor:pointer}" +
    ".mfkb-hd button.go{background:linear-gradient(180deg,#f6d27a,#e0a940);color:#3a2600;border-color:#fff2c4}" +
    ".mfkb-tip{font-size:12.5px;color:#a9c3da;margin:2px 0 12px;line-height:1.6}" +
    ".mfkb-kbd{display:flex;gap:16px;align-items:flex-end;justify-content:safe center;overflow-x:auto;padding:12px;border-radius:14px;background:rgba(0,0,0,.25)}" +
    ".mfkb-main{display:flex;flex-direction:column;gap:5px;flex:0 0 auto}.mfkb-row{display:flex;gap:5px}" +
    ".mfkb-row:nth-child(2){padding-left:26px}.mfkb-row:nth-child(3){padding-left:40px}.mfkb-row:nth-child(5){justify-content:center;padding-left:60px}" +
    ".mfkb-arr{display:grid;grid-template-columns:repeat(3,54px);gap:5px;flex:0 0 auto}" +
    ".mfk{position:relative;flex:0 0 auto;width:54px;height:56px;box-sizing:border-box;border-radius:10px;border:1px solid rgba(255,255,255,.28);background:linear-gradient(180deg,#34495c,#25384a);box-shadow:0 3px 0 #142330;" +
    "display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;user-select:none;-webkit-user-select:none;transition:transform .08s,box-shadow .12s,border-color .12s}" +
    ".mfk .c{position:absolute;left:6px;top:4px;font:700 12px/1 system-ui,sans-serif;color:#d6e6f5}" +
    ".mfk .i{font-size:20px;line-height:1;margin-top:9px}.mfk .n{font-size:10px;line-height:1.15;max-width:50px;text-align:center;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;margin-top:3px;color:#fff2cf}" +
    ".mfk .x{position:absolute;right:-6px;top:-6px;width:20px;height:20px;border-radius:50%;background:#e65b4f;color:#fff;font:800 12px/20px system-ui;text-align:center;display:none}" +
    ".mfk.has:hover .x{display:block}" +
    ".mfk.fixed{background:linear-gradient(180deg,#2a3440,#1e2731);cursor:default;opacity:.85}.mfk.fixed .n{color:#9fb6cc}" +
    ".mfk.na{opacity:.35;cursor:default}" +
    ".mfk.has{background:linear-gradient(180deg,#3d6a5e,#2a4d44);border-color:#7ee0c3}" +
    ".mfk.sel,.mfk.drop{border-color:#ffe08a;box-shadow:0 0 0 3px rgba(255,224,138,.45),0 3px 0 #142330;transform:translateY(-2px)}" +
    ".mfk.wide{width:84px}.mfk.space{width:260px}" +
    ".mfkb-lib h4{margin:16px 0 8px;font-size:15px}.mfkb-lib h4 small{font-weight:400;color:#a9c3da;margin-left:6px}" +
    ".mfk.slot{background:linear-gradient(180deg,#3a5570,#2a4058);border-color:#9cc6ea}.mfk.slot .n{color:#fff;font-weight:700}.mfk.slot .s{font-size:9.5px;line-height:1.1;max-width:50px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;color:#cfe6d8;margin-top:2px}" +
    ".mfk.slot.empty .s{color:#7f95a8}" +
    ".mfkb-set{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:8px}" +
    ".mfkb-row2{display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:12px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05)}" +
    ".mfkb-lib h4{display:flex;align-items:center;flex-wrap:wrap;gap:8px}.mfkb-books{display:flex;flex-wrap:wrap;gap:5px;font-weight:400}" +
    ".mfkb-books button{font:600 12.5px/1 inherit;font-family:inherit;color:#d6e6f5;border:1px solid rgba(255,255,255,.25);border-radius:999px;padding:6px 10px 6px 6px;background:rgba(255,255,255,.06);cursor:pointer;display:inline-flex;align-items:center;gap:5px}" +
    ".mfkb-books button b{display:inline-block;width:18px;height:18px;border-radius:50%;background:rgba(255,255,255,.18);color:#fff;font:700 11px/18px system-ui;text-align:center}" +
    ".mfkb-books button.on{background:linear-gradient(180deg,#f6d27a,#e0a940);color:#3a2600;border-color:#fff2c4}.mfkb-books button.lock{opacity:.45}.mfkb-books button.on b{background:#3a2600;color:#ffe9a8}" +
    ".mfkb-row2.hl{border-color:#ffe08a;background:rgba(255,224,138,.12)}" +
    ".mfkb-row2 b{min-width:62px;font-size:13.5px}.mfkb-row2 kbd{font:700 11px/1 system-ui;padding:3px 6px;border-radius:5px;background:#9cc6ea;color:#0d2233}" +
    ".mfkb-row2 select{flex:1;min-width:0;font:inherit;font-size:13px;font-family:inherit;padding:6px 8px;border-radius:9px;border:0;color:#1d2a33;background:#fff}" +
    ".mfkb-row2 .fx{flex:1;font-size:13px;color:#a9c3da}.mfkb-row2 button{font:700 12px/1 inherit;font-family:inherit;color:#fff;border:1px solid rgba(255,255,255,.3);border-radius:8px;padding:6px 8px;background:rgba(255,255,255,.08);cursor:pointer}" +
    ".mfkb-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}" +
    ".mfs{display:flex;align-items:center;gap:8px;padding:9px 10px;border-radius:12px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);cursor:grab;user-select:none;-webkit-user-select:none}" +
    ".mfs:hover{background:rgba(255,255,255,.12)}.mfs.sel{border-color:#ffe08a;background:rgba(255,224,138,.16)}" +
    ".mfs .i{font-size:20px}.mfs .n{flex:1;font-size:13.5px}.mfs .k{display:flex;gap:3px}.mfs .k b{font:700 11px/1 system-ui;padding:3px 5px;border-radius:5px;background:#7ee0c3;color:#0d2a22}" +
    ".mfkb-ft{display:flex;justify-content:space-between;align-items:center;margin-top:14px;font-size:12px;color:#a9c3da;gap:10px;flex-wrap:wrap}";

  function SkillKeyboard(o) {
    var FIXED = Object.assign({}, BASE_FIXED);
    var self = { open: open, close: close }, el = null, selKey = null, hlPos = null;
    var SLOT = {}, LAY = null;                                     // 按鍵 → 技能欄
    // 按鍵配置：一般＝上面的固定鍵；LoL 操作介面（src/ui/gameBridge.js 設定 MFChar.KeyLayout）＝Q W E R A S D F
    function applyLayout() {
      LAY = NS.KeyLayout && NS.KeyLayout.active() ? NS.KeyLayout : null;
      SLOT = {};
      if (LAY) Object.keys(LAY.slots).forEach(function (p) { SLOT[LAY.slots[p]] = +p; });
      else (o.slots || []).forEach(function (x) { SLOT[x.code] = x.pos; });
      FIXED = Object.assign({}, LAY ? LAY.fixed : BASE_FIXED);
    }
    applyLayout();
    function keyOfPos(p) { var r = null; Object.keys(SLOT).forEach(function (c) { if (SLOT[c] === p) r = c; }); return r; }
    function byId(id) { return o.list.filter(function (e) { return e.id === id; })[0]; }
    function isExtra(code) { return (o.extraKeys || []).indexOf(code) >= 0; }
    function opts(cur) { return '<option value=""' + (cur ? "" : " selected") + ">（空白）</option>" + o.list.map(function (e) { return '<option value="' + e.id + '"' + (e.id === cur ? " selected" : "") + ">" + e.label + "</option>"; }).join(""); }

    function keyHtml(code) {
      if (!code) return "<span></span>";
      var cls = "mfk" + (code === "ShiftLeft" ? " wide" : "") + (code === "Space" ? " space" : ""), inner = '<span class="c">' + cap(code) + "</span>", tip = cap(code);
      if (SLOT[code]) {                                   // 技能欄按鍵：顯示「技能欄N」＋目前的技能
        var p = SLOT[code], inf = o.slotInfo(p) || {}, e = byId(inf.id), nm = inf.fixed || (e ? short(e) : "空白");
        cls += " slot" + (inf.fixed || e ? "" : " empty") + (p === hlPos ? " sel" : "");
        inner += '<span class="n" style="margin-top:12px">技能欄' + p + '</span><span class="s">' + nm + "</span>"; tip += "：技能欄" + p + "（" + nm + "）";
      } else if (FIXED[code]) { cls += " fixed"; inner += '<span class="i">' + (LAY && LAY.icons && LAY.icons[code] ? LAY.icons[code] : code === "Space" ? "⤒" : code === "ShiftLeft" ? "»" : code === "KeyC" || code === "KeyX" ? "🎉" : "🕹️") + '</span><span class="n">' + FIXED[code] + "</span>"; tip += "：" + FIXED[code] + "（固定）"; }
      else if (!isExtra(code)) cls += " na";
      else {                                              // 其他鍵：可另外放技能（只在電腦）
        var e2 = byId(o.getExtra(code));
        if (e2) { cls += " has"; inner += '<span class="i">' + icon(e2) + '</span><span class="n">' + short(e2) + '</span><span class="x" data-x title="移除">✕</span>'; tip += "：" + e2.label; }
        else inner += '<span class="n" style="color:#6f879c">＋</span>';
        if (code === selKey) cls += " sel";
      }
      return '<div class="' + cls + '" data-code="' + code + '" title="' + tip + '">' + inner + "</div>";
    }
    function setRows() {
      var h = "";
      for (var p = 1; p <= 8; p++) {
        var inf = o.slotInfo(p) || {}, k = keyOfPos(p);
        h += '<label class="mfkb-row2' + (p === hlPos ? " hl" : "") + '" data-pos="' + p + '"><b>技能欄' + p + "</b>" + (k ? "<kbd>" + cap(k) + "</kbd>" : "") +
          (inf.fixed || !inf.free ? '<span class="fx">' + (inf.fixed || "—") + "（固定）</span>" : '<select data-slot="' + p + '">' + opts(inf.id) + "</select>") + "</label>";
      }
      if (selKey && isExtra(selKey)) {
        h += '<label class="mfkb-row2 hl"><b>' + cap(selKey) + " 鍵</b><kbd>只在電腦</kbd><select data-extra=\"" + selKey + '">' + opts(o.getExtra(selKey)) + "</select>" +
          (o.getExtra(selKey) ? '<button type="button" data-xk="' + selKey + '">移除</button>' : "") + "</label>";
      }
      return h;
    }
    // 七本技能書分頁：點一本＝切換到那本書並編輯它的技能欄 1～8（地水火風光：技能固定，該元素導師專用）
    function bookTabs() {
      if (!o.books) return "<small>選擇技能欄 1～8 要放的技能</small>";
      var n = o.books.get(), names = o.books.names();
      return '<span class="mfkb-books">' + [1, 2, 3, 4, 5, 6, 7].map(function (i) {
        return '<button type="button" data-book="' + i + '"' + (i === n ? ' class="on"' : o.books.locked && o.books.locked(i) ? ' class="lock"' : "") + ' title="' + (names[i - 1] || "") + '"><b>' + ((o.books.tabs && o.books.tabs()[i - 1]) || i) + "</b>" + (names[i - 1] || "第 " + i + " 本") + "</button>";
      }).join("") + "</span>";
    }
    function render() {
      applyLayout();
      var box = el.querySelector(".mfkb-box");
      box.innerHTML =
        '<div class="mfkb-hd"><h3>⌨️ 技能設定（鍵盤）</h3><button data-reset>↺ 恢復預設</button><button class="go" data-close>完成</button></div>' +
        '<div class="mfkb-tip">' + (LAY && LAY.tip ? LAY.tip :
        '技能欄 1～8 和手機右下角的 1～8 號鈕相同，按鍵固定：1＝F、2＝E、3＝G、4～7＝數字 1～4、8＝R。在下方「技能設定」先選技能書（手機用技能圈上方的 📖 切換），再選每一欄要放的技能。<br>' +
        '其他空白鍵（5～0、Q、T…）也能另外放技能，只在電腦上使用：點一下那個鍵（或直接按鍵盤），下方會出現選單。灰色是固定操作。') + '</div>' +
        '<div class="mfkb-kbd"><div class="mfkb-main">' + ROWS.map(function (r) { return '<div class="mfkb-row">' + r.map(keyHtml).join("") + "</div>"; }).join("") + "</div>" +
        '<div class="mfkb-arr">' + ARROWS.map(function (r) { return r.map(keyHtml).join(""); }).join("") + "</div></div>" +
        '<div class="mfkb-lib"><h4>技能設定' + bookTabs() + '</h4><div class="mfkb-set">' + setRows() + "</div></div>" +
        '<div class="mfkb-ft"><span>設定記在這台裝置，練習場與 3D 學院共用。導師造型才能施放技能；「月・情緒」的八種情緒所有造型都能用。</span></div>';
    }
    function build() {
      if (!d.getElementById("mfkb-css")) { var st = d.createElement("style"); st.id = "mfkb-css"; st.textContent = CSS; d.head.appendChild(st); }
      el = d.createElement("div"); el.className = "mfkb"; el.hidden = true; el.setAttribute("data-mfc-pass", "");
      el.innerHTML = '<div class="mfkb-box" role="dialog" aria-label="技能設定（鍵盤）"></div>';
      d.body.appendChild(el);
      el.addEventListener("click", function (ev) {
        if (ev.target === el || ev.target.closest("[data-close]")) return close();
        if (ev.target.closest("[data-reset]")) { o.reset(); selKey = hlPos = null; render(); if (o.toast) o.toast("技能設定已恢復預設"); return; }
        var bt = ev.target.closest("[data-book]"); if (bt && o.books) { var lk = o.books.locked && o.books.locked(+bt.dataset.book); if (lk) { if (o.toast) o.toast(lk); return; } o.books.set(+bt.dataset.book); hlPos = null; render(); if (o.toast) o.toast("技能書：" + (o.books.names()[+bt.dataset.book - 1] || "")); return; }
        var xk = ev.target.closest("[data-xk]"); if (xk) { o.setExtra(xk.dataset.xk, null); if (o.toast) o.toast("已移除「" + cap(xk.dataset.xk) + "」鍵的技能"); render(); return; }
        var k = ev.target.closest(".mfk[data-code]"); if (!k) return;
        var code = k.dataset.code;
        if (ev.target.closest("[data-x]")) { o.setExtra(code, null); if (o.toast) o.toast("已移除「" + cap(code) + "」鍵的技能"); selKey = null; render(); return; }
        if (SLOT[code]) { hlPos = SLOT[code]; selKey = null; render(); var r = el.querySelector('[data-pos="' + hlPos + '"]'); if (r) { r.scrollIntoView({ block: "nearest" }); var sl = r.querySelector("select"); if (sl) sl.focus(); } return; }
        if (isExtra(code)) { selKey = code; hlPos = null; render(); var se = el.querySelector("[data-extra]"); if (se) { se.scrollIntoView({ block: "nearest" }); se.focus(); } }
      });
      el.addEventListener("change", function (ev) {
        var s1 = ev.target.closest("select[data-slot]"), s2 = ev.target.closest("select[data-extra]");
        if (s1) { var p = +s1.dataset.slot, e = byId(s1.value); o.setSlot(p, s1.value || null); if (o.toast) o.toast("技能欄" + p + (e ? "：" + e.label : " 改成空白")); hlPos = p; render(); }
        if (s2) { var c = s2.dataset.extra, e2 = byId(s2.value); o.setExtra(c, s2.value || null); if (o.toast) o.toast(e2 ? "「" + cap(c) + "」鍵：" + e2.label : "已移除「" + cap(c) + "」鍵的技能"); render(); }
      });
      el.addEventListener("contextmenu", function (ev) { var k = ev.target.closest(".mfk.has"); if (k) { ev.preventDefault(); o.setExtra(k.dataset.code, null); render(); } });
      // 視窗開著時：按實體鍵＝選那個鍵；Esc 關閉
      w.addEventListener("keydown", function (ev) {
        if (el.hidden) return;
        if (/SELECT|INPUT/.test((ev.target && ev.target.tagName) || "")) { if (ev.code === "Escape") { ev.preventDefault(); close(); } return; }
        if (ev.code === "Escape") { ev.preventDefault(); return close(); }
        ev.preventDefault(); ev.stopPropagation();
        if (SLOT[ev.code]) { hlPos = SLOT[ev.code]; selKey = null; render(); }
        else if (isExtra(ev.code)) { selKey = ev.code; hlPos = null; render(); }
      }, true);
    }
    function open() { if (!el) build(); selKey = hlPos = null; render(); el.hidden = false; o.input.enabled = false; }
    function close() { if (el) el.hidden = true; o.input.enabled = true; }
    return self;
  }

  NS.SkillKeyboard = SkillKeyboard;
})(window);
