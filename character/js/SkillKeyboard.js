/*!
 * SkillKeyboard — 電腦版技能設定：鍵盤視窗＋技能庫清單
 *   上方：鍵盤（顯示 W A S D／方向鍵 移動、Shift 跑步、Space 跳躍、E 進入、C 慶祝 這些固定按鍵，以及每個技能鍵目前放的技能）
 *   下方：技能庫（動作庫的「技能姿態」），玩家自由新增、替換、移動
 *
 *   放技能的方法（三種都可以）：
 *     1. 把下方的技能拖到鍵盤上的按鍵（放到已有技能的鍵＝替換；從一個鍵拖到另一個鍵＝互換）
 *     2. 點一下技能，再點一下按鍵（或直接按實體鍵盤上的那個鍵）
 *     3. 先點按鍵，再點技能
 *   移除：按鍵右上角的 ✕，或在按鍵上按滑鼠右鍵
 *
 * 用法：var kb = MFChar.SkillKeyboard({ list, input, toast, get(code)→技能 id, set(code, id|null), assignable(code)→bool, reset(), fixed?: { KeyF: "火球" } }); kb.open();
 */
(function (w) {
  "use strict";
  var NS = w.MFChar, d = w.document;

  // 固定按鍵（不能放技能）
  var BASE_FIXED = { KeyW: "前進", KeyA: "左移", KeyS: "後退", KeyD: "右移", ShiftLeft: "跑步", Space: "跳躍", KeyE: "進入", KeyC: "慶祝",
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
    ".mfkb-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}" +
    ".mfs{display:flex;align-items:center;gap:8px;padding:9px 10px;border-radius:12px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);cursor:grab;user-select:none;-webkit-user-select:none}" +
    ".mfs:hover{background:rgba(255,255,255,.12)}.mfs.sel{border-color:#ffe08a;background:rgba(255,224,138,.16)}" +
    ".mfs .i{font-size:20px}.mfs .n{flex:1;font-size:13.5px}.mfs .k{display:flex;gap:3px}.mfs .k b{font:700 11px/1 system-ui;padding:3px 5px;border-radius:5px;background:#7ee0c3;color:#0d2a22}" +
    ".mfkb-ft{display:flex;justify-content:space-between;align-items:center;margin-top:14px;font-size:12px;color:#a9c3da;gap:10px;flex-wrap:wrap}";

  function SkillKeyboard(o) {
    var FIXED = Object.assign({}, BASE_FIXED, o.fixed || {});   // o.fixed：這個頁面另外佔用的鍵（例如練習場的 F＝火球）
    var self = { open: open, close: close }, el = null, selKey = null, selSkill = null;
    function byId(id) { return o.list.filter(function (e) { return e.id === id; })[0]; }
    function keysOf(id) { var r = []; ROWS.concat([["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]]).forEach(function (row) { row.forEach(function (c) { if (c && o.assignable(c) && o.get(c) === id) r.push(cap(c)); }); }); return r; }

    function keyHtml(code) {
      if (!code) return "<span></span>";
      var cls = "mfk" + (code === "ShiftLeft" ? " wide" : "") + (code === "Space" ? " space" : ""), inner = '<span class="c">' + cap(code) + "</span>";
      if (FIXED[code]) { cls += " fixed"; inner += '<span class="i">' + (code === "Space" ? "⤒" : code === "ShiftLeft" ? "»" : code === "KeyE" ? "🚪" : code === "KeyC" ? "🎉" : BASE_FIXED[code] ? "🕹️" : "🔥") + '</span><span class="n">' + FIXED[code] + "</span>"; }
      else if (!o.assignable(code)) cls += " na";
      else {
        var e = byId(o.get(code));
        if (e) { cls += " has"; inner += '<span class="i">' + icon(e) + '</span><span class="n">' + short(e) + '</span><span class="x" data-x title="移除">✕</span>'; }
        else inner += '<span class="n" style="color:#6f879c">＋</span>';
        if (code === selKey) cls += " sel";
      }
      return '<div class="' + cls + '" data-code="' + code + '"' + (o.assignable(code) && !FIXED[code] ? ' draggable="' + (!!o.get(code)) + '"' : "") + ' title="' + cap(code) + (FIXED[code] ? "：" + FIXED[code] + "（固定）" : "") + '">' + inner + "</div>";
    }
    function render() {
      var box = el.querySelector(".mfkb-box");
      box.innerHTML =
        '<div class="mfkb-hd"><h3>⌨️ 技能設定（鍵盤）</h3><button data-reset>↺ 恢復預設</button><button class="go" data-close>完成</button></div>' +
        '<div class="mfkb-tip">把下方的技能<b>拖到按鍵上</b>，或<b>先點技能、再點按鍵</b>（也可以直接按鍵盤上的那個鍵）。放到已有技能的鍵＝替換；從一個鍵拖到另一個鍵＝互換；滑到按鍵上按 ✕ 或右鍵＝移除。<br>' +
        '灰色是固定按鍵。1～6 和手機右下角的 6 顆技能鈕相同；其他鍵只在電腦上使用。</div>' +
        '<div class="mfkb-kbd"><div class="mfkb-main">' + ROWS.map(function (r) { return '<div class="mfkb-row">' + r.map(keyHtml).join("") + "</div>"; }).join("") + "</div>" +
        '<div class="mfkb-arr">' + ARROWS.map(function (r) { return r.map(keyHtml).join(""); }).join("") + "</div></div>" +
        '<div class="mfkb-lib"><h4>📚 技能庫<small>共 ' + o.list.length + " 招</small></h4><div class=\"mfkb-grid\">" +
        o.list.map(function (e) { var k = keysOf(e.id); return '<div class="mfs' + (e.id === selSkill ? " sel" : "") + '" draggable="true" data-skill="' + e.id + '"><span class="i">' + icon(e) + '</span><span class="n">' + e.label + '</span><span class="k">' + k.map(function (x) { return "<b>" + x + "</b>"; }).join("") + "</span></div>"; }).join("") +
        "</div></div>" +
        '<div class="mfkb-ft"><span>設定記在這台裝置。導師造型才能施放技能。</span><span>停下來時施放；冷卻時間依招式長短。</span></div>';
    }
    function assign(code, id) {
      if (!code || !o.assignable(code) || FIXED[code]) return;
      o.set(code, id || null);
      var e = byId(id);
      if (o.toast) o.toast(e ? "「" + cap(code) + "」鍵：" + e.label : "已移除「" + cap(code) + "」鍵的技能");
      selKey = selSkill = null; render();
    }
    function build() {
      if (!d.getElementById("mfkb-css")) { var st = d.createElement("style"); st.id = "mfkb-css"; st.textContent = CSS; d.head.appendChild(st); }
      el = d.createElement("div"); el.className = "mfkb"; el.hidden = true; el.setAttribute("data-mfc-pass", "");
      el.innerHTML = '<div class="mfkb-box" role="dialog" aria-label="技能設定（鍵盤）"></div>';
      d.body.appendChild(el);
      el.addEventListener("click", function (ev) {
        if (ev.target === el || ev.target.closest("[data-close]")) return close();
        if (ev.target.closest("[data-reset]")) { o.reset(); selKey = selSkill = null; render(); if (o.toast) o.toast("技能按鍵已恢復預設"); return; }
        var k = ev.target.closest(".mfk[data-code]"), s = ev.target.closest(".mfs[data-skill]");
        if (k) {
          var code = k.dataset.code;
          if (ev.target.closest("[data-x]")) return assign(code, null);
          if (FIXED[code] || !o.assignable(code)) return;
          if (selSkill) return assign(code, selSkill);
          selKey = selKey === code ? null : code; render();
        } else if (s) {
          if (selKey) return assign(selKey, s.dataset.skill);
          selSkill = selSkill === s.dataset.skill ? null : s.dataset.skill; render();
        }
      });
      el.addEventListener("contextmenu", function (ev) { var k = ev.target.closest(".mfk.has"); if (k) { ev.preventDefault(); assign(k.dataset.code, null); } });
      // 拖曳：技能庫 → 按鍵（新增／替換）；按鍵 → 按鍵（互換）
      var drag = null;
      el.addEventListener("dragstart", function (ev) {
        var s = ev.target.closest(".mfs[data-skill]"), k = ev.target.closest(".mfk.has");
        drag = s ? { skill: s.dataset.skill } : k ? { from: k.dataset.code, skill: o.get(k.dataset.code) } : null;
        if (drag && ev.dataTransfer) { ev.dataTransfer.effectAllowed = "move"; try { ev.dataTransfer.setData("text/plain", drag.skill); } catch (e) {} }
      });
      el.addEventListener("dragover", function (ev) {
        var k = ev.target.closest(".mfk[data-code]"); if (!drag || !k || FIXED[k.dataset.code] || !o.assignable(k.dataset.code)) return;
        ev.preventDefault(); el.querySelectorAll(".mfk.drop").forEach(function (x) { if (x !== k) x.classList.remove("drop"); }); k.classList.add("drop");
      });
      el.addEventListener("dragleave", function (ev) { var k = ev.target.closest(".mfk"); if (k && !k.contains(ev.relatedTarget)) k.classList.remove("drop"); });
      el.addEventListener("drop", function (ev) {
        var k = ev.target.closest(".mfk[data-code]"); if (!drag || !k) return; ev.preventDefault();
        var to = k.dataset.code;
        if (drag.from && drag.from !== to) { var old = o.get(to); o.set(drag.from, old || null); }   // 互換（對方是空的就等於移動）
        if (drag.from !== to) assign(to, drag.skill);
        drag = null;
      });
      el.addEventListener("dragend", function () { drag = null; el.querySelectorAll(".mfk.drop").forEach(function (x) { x.classList.remove("drop"); }); });
      // 選了技能後直接按實體鍵盤的鍵；Esc 關閉
      w.addEventListener("keydown", function (ev) {
        if (el.hidden) return;
        if (ev.code === "Escape") { ev.preventDefault(); return close(); }
        ev.preventDefault(); ev.stopPropagation();
        if (selSkill && o.assignable(ev.code) && !FIXED[ev.code]) assign(ev.code, selSkill);
        else if (o.assignable(ev.code) && !FIXED[ev.code]) { selKey = ev.code; render(); }
      }, true);
    }
    function open() { if (!el) build(); selKey = selSkill = null; render(); el.hidden = false; o.input.enabled = false; }
    function close() { if (el) el.hidden = true; o.input.enabled = true; }
    return self;
  }

  NS.SkillKeyboard = SkillKeyboard;
})(window);
