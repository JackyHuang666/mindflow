/*!
 * SkillSlots — 右手技能鈕的共用設定（練習場、3D 學院同一份程式、同一份設定）
 *   位置編號（按鈕上顯示數字，不用圖示）：
 *     1＝跳躍左邊（技能 1「能量球」）、2＝抓取／進入、3＝跳躍上方（技能 3「範圍魔法」）、4～8＝外圈由左下到右上
 *   6 個技能格 skill1～6 對應的位置：skill1～4＝4～7、skill5＝8、skill6＝3
 *   尚未指定的格子保持空白（只顯示編號）
 *   設定存在這台裝置：mfc.skillSlots.v2（6 格）、mfc.skillKeys.v1（電腦版額外按鍵）
 *
 * 用法：
 *   var ss = MFChar.SkillSlots({ input, list: 技能清單, toast, fixed: { KeyF: "能量球" } });
 *   ss.entry(i)、ss.keyIndex(code) → 給 SkillCaster
 *   ss.refresh(on)          顯示／隱藏技能鈕、更新按鈕上的技能名稱
 *   ss.panelHTML(fireball)  技能設定選單（觸控版）的內容；ss.bindPanel(el) 綁定選擇
 *   ss.keyboard.open()      電腦版鍵盤視窗
 *   ss.place(btnId, 1, 名稱) 把另一顆技能鈕放到某個位置編號（1＝能量球、3＝範圍魔法、4～8＝元素導師特殊技能 1～5）；被佔用的位置原本的技能格會隱藏
 *   ss.unplace(4)           位置還給原本的技能格
 */
(function (w) {
  "use strict";
  var NS = w.MFChar;
  var N = 6, KEY = "mfc.skillSlots.v2", KEYS2 = "mfc.skillKeys.v1";
  var DEF = [null, null, null, null, null, null];
  var POS = [4, 5, 6, 7, 8, 3];
  var EXTRA = ["Digit7", "Digit8", "Digit9", "Digit0", "KeyQ", "KeyR", "KeyT", "KeyY", "KeyU", "KeyI", "KeyO", "KeyP", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL", "KeyZ", "KeyX", "KeyV", "KeyB", "KeyN", "KeyM"];

  function load(k, def) { try { var v = JSON.parse(w.localStorage.getItem(k)); return v == null ? def : v; } catch (e) { return def; } }
  function save(k, v) { try { w.localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  function SkillSlots(o) {
    var input = o.input, list = o.list || [], fixed = o.fixed || {}, subs = [], lastOn = false;
    var extraKeys = EXTRA.filter(function (c) { return !fixed[c]; });   // 頁面佔用的鍵（例如 F＝能量球）不能放技能
    var slots = readSlots(), extra = load(KEYS2, {}) || {}, taken = {};   // taken：被固定技能佔用的位置編號 → 名稱
    function readSlots() { var v = load(KEY, null); return v && v.length ? v.slice(0, N).concat(DEF.slice(v.length)).slice(0, N) : DEF.slice(); }
    function byId(id) { return list.filter(function (e) { return e.id === id; })[0]; }
    function changed() { refresh(lastOn); subs.forEach(function (f) { f(); }); }
    function saveAll() { save(KEY, slots); save(KEYS2, extra); changed(); }

    // 6 顆技能鈕＋位置編號
    for (var i = 0; i < N; i++) {
      var d = { id: "skill" + (i + 1), label: "", icon: "", mode: "aim", slot: 3 + i };
      if (i === 5) { d.ring = "inner"; d.order = 3; }        // 3 號：跳躍上方（內圈）
      input.actions.addButton(d); input.actions.setNumber(d.id, POS[i]);
    }
    input.actions.setNumber("action", 2);

    function entry(i) { return i < N ? byId(slots[i]) : byId(extra[EXTRA[i - N]]); }
    function keyIndex(code) { var m = /^Digit([1-6])$/.exec(code); if (m) return taken[POS[+m[1] - 1]] ? -1 : +m[1] - 1; var k = EXTRA.indexOf(code); return k >= 0 && extraKeys.indexOf(code) >= 0 && extra[code] ? N + k : -1; }
    function short(e) { return e ? e.label.replace(/\s+/g, "").replace(/^單手魔法攻擊/, "魔攻").replace(/^雙手/, "") : ""; }
    function refresh(on) {
      lastOn = !!on;
      var cb = input.actions.buttons.celebrate; if (cb) cb.el.style.display = on ? "none" : "";
      for (var i = 0; i < N; i++) {
        var b = input.actions.buttons["skill" + (i + 1)]; if (!b) continue;
        var vis = on && !taken[POS[i]];                         // 位置被固定技能佔用就隱藏
        b.el.style.display = vis ? "" : "none"; b.handler.enabled = !!vis;
        b.el.querySelector(".mfc-btn-lb").textContent = short(entry(i));   // 空白格只顯示編號
      }
    }
    function place(id, pos, label) {   // 1 號（跳躍左邊）、3 號（跳躍上方）在內圈；4～8 號在外圈（佔用該位置的技能格）
      var b = input.actions.buttons[id]; if (!b) return;
      if (pos === 1 || pos === 3) { b.def.ring = "inner"; b.def.order = pos; }
      else { var pi = POS.indexOf(pos); if (pi >= 0) { b.def.slot = 3 + pi; delete b.def.ring; delete b.def.order; } }
      if (taken[pos] !== (label || id)) { taken[pos] = label || id; refresh(lastOn); }
      input.actions.setNumber(id, pos); input.actions._layKey = ""; input.actions.relayout();
    }
    function unplace(pos) {            // 位置還給原本的技能格（例如換成別的元素導師，地元素特殊技能不顯示）
      if (!taken[pos]) return;
      delete taken[pos]; refresh(lastOn); input.actions._layKey = ""; input.actions.relayout();
    }
    function panelHTML(fireball) {   // 依位置編號列出，沒有圖示；被固定技能佔用的位置（1 能量球、3 範圍魔法）顯示「固定」
      var fx = Object.assign({}, taken); if (fireball && !fx[1]) fx[1] = "能量球";
      var rows = Object.keys(fx).map(function (p) { return { p: +p, fixed: fx[p] }; });
      for (var i = 0; i < N; i++) if (!fx[POS[i]]) rows.push({ p: POS[i], i: i });
      rows.sort(function (a, b) { return a.p - b.p; });
      return rows.map(function (r) {
        if (r.fixed) return '<label class="ssrow"><span>' + r.p + '</span><b>' + r.fixed + '（固定）</b></label>';
        var i = r.i;
        return '<label class="ssrow"><span>' + POS[i] + '</span><select data-ss="' + i + '"><option value=""' + (slots[i] ? "" : " selected") + ">（空白）</option>" +
          list.map(function (e) { return '<option value="' + e.id + '"' + (e.id === slots[i] ? " selected" : "") + ">" + e.label + "</option>"; }).join("") + "</select></label>";
      }).join("");
    }
    function bindPanel(el) {
      el.addEventListener("change", function (ev) {
        var s = ev.target.closest("select[data-ss]"); if (!s) return;
        var i = +s.dataset.ss; slots[i] = s.value || null; saveAll();
        var en = entry(i); if (o.toast) o.toast(POS[i] + " 號鈕" + (en ? "換成「" + en.label + "」" : "改成空白"));
      });
    }
    // 電腦版：鍵盤視窗＋技能庫
    var keyboard = NS.SkillKeyboard ? NS.SkillKeyboard({ list: list, input: input, toast: o.toast, fixed: fixed,
      get: function (code) { var m = /^Digit([1-6])$/.exec(code); return m ? slots[+m[1] - 1] : extra[code]; },
      set: function (code, id) {
        var m = /^Digit([1-6])$/.exec(code);
        if (m) slots[+m[1] - 1] = id || null;
        else if (extraKeys.indexOf(code) >= 0) { if (id) extra[code] = id; else delete extra[code]; }
        saveAll();
      },
      assignable: function (code) { var m = /^Digit([1-6])$/.exec(code); if (m) return !taken[POS[+m[1] - 1]]; return extraKeys.indexOf(code) >= 0; },
      reset: function () { slots = DEF.slice(); extra = {}; saveAll(); } }) : null;
    // 另一個頁面（或分頁）改了設定時同步
    w.addEventListener("storage", function (e) { if (e.key === KEY || e.key === KEYS2) { slots = readSlots(); extra = load(KEYS2, {}) || {}; changed(); } });

    return { N: N, POS: POS, entry: entry, keyIndex: keyIndex, refresh: refresh, place: place, unplace: unplace, panelHTML: panelHTML, bindPanel: bindPanel, keyboard: keyboard,
      onChange: function (f) { subs.push(f); }, slots: function () { return slots; } };
  }

  NS.SkillSlots = SkillSlots;
})(window);
