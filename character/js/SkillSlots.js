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
 *   電腦版技能列（畫面下方）：自動列出位置 1～8 的鍵盤按鍵、技能名稱、冷卻秒數，直接讀右手技能鈕的狀態（練習場、3D 學院共用）
 */
(function (w) {
  "use strict";
  var NS = w.MFChar;
  // 2026-12-13：加第 7 格＝技能欄 1（跳躍左邊）。第 7 本技能書時它被能量球佔用；切到第 1～6 本時顯示範本的技能
  // 2026-12-19：加第 8 格＝技能欄 2（原本固定是抓取／進入；抓取改成獨立的按鈕，不佔技能欄）
  var N = 8, KEY = "mfc.skillSlots.v2", KEYS2 = "mfc.skillKeys.v1";
  var DEF = [null, null, null, null, null, null, null, null];
  var POS = [4, 5, 6, 7, 8, 3, 1, 2];
  // 電腦版：技能欄（位置編號）→ 按鍵（2026-12-13，和手機 1～8 號鈕對應）
  //   技能欄 2 的內部按鍵＝數字 5（LoL 介面的 W 轉送到這裡；E 仍是抓取／進入）
  var SLOTKEY = { 1: "KeyF", 2: "Digit5", 3: "KeyG", 4: "Digit1", 5: "Digit2", 6: "Digit3", 7: "Digit4", 8: "KeyR" };
  // 其他可另外放技能的鍵（只在電腦）；X＝慶祝（開心），2026-12-25 起固定
  var EXTRA = ["Digit6", "Digit7", "Digit8", "Digit9", "Digit0", "KeyQ", "KeyT", "KeyY", "KeyU", "KeyI", "KeyO", "KeyP", "KeyH", "KeyJ", "KeyK", "KeyL", "KeyZ", "KeyV", "KeyB", "KeyN", "KeyM"];
  function posOfKey(code) { for (var p in SLOTKEY) if (SLOTKEY[p] === code) return +p; return 0; }

  function load(k, def) { try { var v = JSON.parse(w.localStorage.getItem(k)); return v == null ? def : v; } catch (e) { return def; } }
  function save(k, v) { try { w.localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  /* ===== 技能書（七本）：目前使用哪一本，練習場與 3D 學院共用（localStorage mfc.skillBook） ===== */
  var BOOKKEY = "mfc.skillBook", bookSubs = [], myEl, ANY = "*", lastEl = null;           // myEl＝ANY：不分屬性的套裝（模型設定 anyBook），五本元素書都能用； myEl：目前造型的元素（undefined＝還沒載入角色、null＝背包客）
  function BD() { return w.MFCHAR_BOOKS || { names: [], books: {}, defaultBook: 7 }; }
  NS.SkillBook = {
    // 地水火風光（3～7）是該元素導師專用：選了元素書就顯示目前造型那一本；背包客顯示月・情緒（2026-12-25）
    get: function () {
      var n = +load(BOOKKEY, 0); if (!(n >= 1 && n <= 7)) n = BD().defaultBook || 7;
      return this.elOf(n) && myEl !== undefined && myEl !== ANY ? (myEl ? this.bookOf(myEl) : 2) : n;
    },
    elOf: function (n) { return (BD().els || {})[n] || null; },
    bookOf: function (el) { for (var n in BD().els || {}) if (BD().els[n] === el) return +n; return 2; },
    /** 目前造型的元素（由角色代號判斷，例：earth-girl）；練習場、3D 學院換角色時呼叫 */
    setChar: function (c) { var id = String((c && c.id) || ""), el = id.split("-")[0], m = c && (c.glb || c); myEl = m && m.anyBook ? ANY : c && (c.props || c.glb && c.glb.props) && this.bookOf(el) > 2 ? el : null; },
    locked: function (n) { var el = this.elOf(n); return !!el && myEl !== undefined && myEl !== ANY && el !== myEl; },
    /** 不分屬性的套裝目前施放的元素＝選的那本元素書（選日・生活、月・情緒時沿用上一本）；其他造型回傳 null，由法杖水晶判斷 */
    castEl: function () { if (myEl !== ANY) return null; var el = this.elOf(this.get()); if (el) lastEl = el; else if (!lastEl) lastEl = this.elOf(7) || "light"; return lastEl; },
    lockText: function (n) { return "「" + this.name(n) + "」要穿上" + this.name(n) + "導師造型才能使用"; },
    set: function (n) { n = +n; if (!(n >= 1 && n <= 7) || this.locked(n) || n === this.get()) return; save(BOOKKEY, n); bookSubs.forEach(function (f) { try { f(n); } catch (e) { console.error(e); } }); },
    on: function (f) { bookSubs.push(f); },
    name: function (n) { return BD().names[(n || this.get()) - 1] || ""; },
    isMain: function () { return !!this.elOf(this.get()); },     // 元素書（地水火風光）＝能量球、瞬移、範圍魔法＋元素導師特殊技能
    template: function (n) { return (BD().books || {})[n] || {}; }
  };
  w.addEventListener("storage", function (e) { if (e.key === BOOKKEY) bookSubs.forEach(function (f) { try { f(NS.SkillBook.get()); } catch (er) {} }); });

  /** 可以放進技能欄的動作：技能姿態＋日・生活技能＋月・情緒的八種情緒（練習場、3D 學院共用） */
  NS.slotSkills = function () {
    var EM = BD().emotions || {}, LF = BD().life || {};
    var life = Object.keys(LF).map(function (id) { var m = LF[id]; return { id: id, label: m.name, emo: m, act: m.act, cd: 0.3, busy: 0.1 }; });   // 生活技能（釣魚…）：由專用系統處理，不是單一動作
    return life.concat((w.MFCHAR_ANIMS || []).filter(function (e) { return e.file && (e.cat === "skill" || EM[e.id]); }).map(function (e) {
      var m = EM[e.id]; return m ? Object.assign({}, e, { label: m.name, emo: m, face: m.face, cd: 2, busy: 0.5 }) : e;   // 情緒：冷卻 2 秒，動作還沒做完也能換下一種
    }));
  };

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
      if (i === 6) { d.ring = "inner"; d.order = 1; }        // 1 號：跳躍左邊（內圈）
      if (i === 7) { d.ring = "inner"; d.order = 2; }        // 2 號（2026-12-19 起是技能欄）
      input.actions.addButton(d); input.actions.setNumber(d.id, POS[i]);
    }
    input.actions.setNumber("action", null);                // 抓取／進入：獨立按鈕，不佔技能欄（2026-12-19）

    // 日、月：玩家自己改過的（mfc.skillBooks.v1，"" ＝刻意留空）優先，沒改過用範本
    var BKEY2 = "mfc.skillBooks.v1", bookOv = load(BKEY2, {}) || {};
    function bookPos(p) { var b = NS.SkillBook.get(), ov = bookOv[b] || {}; return ov[p] !== undefined ? (ov[p] || null) : (NS.SkillBook.template(b)[p] || null); }
    function cur(i) { return NS.SkillBook.isMain() ? slots[i] : bookPos(POS[i]); }
    function entry(i) { return i < N ? byId(cur(i)) : byId(extra[EXTRA[i - N]]); }
    function keyIndex(code) {
      var p = posOfKey(code); if (p) { var i = POS.indexOf(p); return i >= 0 && !(taken[p] && NS.SkillBook.isMain()) ? i : -1; }   // 技能欄的鍵（被特殊技能佔用時交給特殊技能）
      var k = EXTRA.indexOf(code); return k >= 0 && extraKeys.indexOf(code) >= 0 && extra[code] ? N + k : -1;
    }
    function short(e) { return e ? e.label.replace(/\s+/g, "").replace(/^單手魔法攻擊/, "魔攻").replace(/^雙手/, "") : ""; }
    var lastBook = false;
    function refresh(on, bookOn) {   // bookOn：沒有技能的造型（背包客）也能切換技能書，使用月・情緒
      if (bookOn !== undefined) lastBook = !!bookOn;
      lastOn = !!on;
      var cb = input.actions.buttons.celebrate; if (cb) cb.el.style.display = on ? "none" : "";
      for (var i = 0; i < N; i++) {
        var b = input.actions.buttons["skill" + (i + 1)]; if (!b) continue;
        var vis = on && !(taken[POS[i]] && NS.SkillBook.isMain());   // 位置被固定技能佔用就隱藏（只有元素書有特殊技能）
        b.el.style.display = vis ? "" : "none"; b.handler.enabled = !!vis;
        var en = entry(i); b.el.querySelector(".mfc-btn-lb").textContent = short(en);   // 空白格只顯示編號
        var pic = en && en.emo ? en.emo.icon : ""; b.el.classList.toggle("emo", !!pic); b.el.dataset.emo = pic;   // 情緒：整顆按鈕換成貼圖
        if (pic) b.el.style.setProperty("--emo", 'url("' + pic + '")');
      }
      bookUI(on || lastBook); joyBtn.hidden = !on;
    }
    // 開心（預設情緒）：慶祝。手機在 📖 旁邊一顆小貼圖鈕；電腦按 X 或點技能列的貼圖
    var joyBtn = w.document.createElement("button"); joyBtn.type = "button"; joyBtn.className = "mfc-book mfc-happy"; joyBtn.hidden = true; joyBtn.setAttribute("data-mfc-pass", ""); joyBtn.setAttribute("aria-label", "慶祝（開心）");
    if (BD().happy) joyBtn.style.setProperty("--emo", 'url("' + BD().happy.icon + '")');
    var cbt = input.actions.buttons.celebrate; if (cbt && BD().happy) { cbt.el.classList.add("emo"); cbt.el.style.setProperty("--emo", 'url("' + BD().happy.icon + '")'); }   // 沒有技能鈕時的慶祝鈕也用同一張貼圖
    input.actions.el.appendChild(joyBtn); joyBtn.addEventListener("click", function (e) { e.stopPropagation(); input.push("celebrate", "touch"); });
    /* ----- 📖 技能書切換鈕（手機：右手技能圈上方；點一下展開 7 本書） ----- */
    var bk = null, bkMenu = null, bq = 0;
    function bookUI(on) {
      if (!bk) {
        if (!w.document.getElementById("mfc-book-css")) { var st = w.document.createElement("style"); st.id = "mfc-book-css"; st.textContent =
          ".mfc-book{position:absolute;left:50%;top:50%;width:calc(var(--mfc-btn) * var(--mfc-kb,1) * .78);height:calc(var(--mfc-btn) * var(--mfc-kb,1) * .78);margin:0;padding:0;border-radius:50%;" +
          "transform:translate(-50%,-50%) translate(var(--bx,0px),var(--by,0px));border:1.5px solid rgba(255,255,255,.75);background:rgba(30,46,62,.55);color:#fff;font:700 12px/1 system-ui,sans-serif;" +
          "display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;box-shadow:0 3px 10px rgba(0,0,0,.25);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);pointer-events:auto;touch-action:manipulation;opacity:var(--mfc-op,1)}" +
          ".mfc-book i{font-style:normal;font-size:16px;line-height:1}.mfc-book[hidden],.mfc-topbook[hidden]{display:none!important}" +
          ".mfc-actions .mfc-book.mfc-happy.mfc-happy{background:var(--emo) center/100% 100% no-repeat!important;border:0!important}" +
          "html .mfc-actions .mfc-btn.emo.emo{background:var(--emo) center/100% 100% no-repeat!important}.mfc-btn.emo .mfc-btn-ic{display:none!important}.mfc-btn.emo .mfc-btn-lb{position:absolute;left:50%;bottom:-3px;transform:translateX(-50%);padding:1px 6px;border-radius:999px;background:rgba(20,32,44,.78);white-space:nowrap}" +
          ".mfc-bkmenu{position:fixed;z-index:75;min-width:150px;padding:6px;border-radius:14px;background:rgba(14,30,52,.94);border:1px solid rgba(255,255,255,.25);box-shadow:0 10px 26px rgba(0,0,0,.35);font-family:'Noto Sans TC',system-ui,sans-serif}" +
          ".mfc-bkmenu[hidden]{display:none}.mfc-bkmenu b{display:block;color:#fff2cf;font-size:13px;padding:4px 8px 6px}" +
          ".mfc-bkmenu button{display:flex;align-items:center;gap:8px;width:100%;padding:9px 10px;border:0;border-radius:9px;background:transparent;color:#fff;font:600 14px/1.2 inherit;font-family:inherit;text-align:left}" +
          ".mfc-bkmenu button span{min-width:18px;color:#9fc0de;font-weight:700}.mfc-bkmenu button.on{color:#7ee0c3}.mfc-bkmenu button.on::after{content:'✓';margin-left:auto}" +
          ".mfc-bkmenu img{width:20px;height:28px;display:block}.mfc-bkmenu button{padding-top:5px!important;padding-bottom:5px!important}.mfc-bkmenu button.lock{opacity:.5}.mfc-bkmenu em{font-style:normal;margin-left:auto}";
          w.document.head.appendChild(st); }
        bk = w.document.createElement("button"); bk.type = "button"; bk.className = "mfc-book"; bk.setAttribute("data-mfc-pass", ""); bk.setAttribute("aria-label", "切換技能書");
        input.actions.el.appendChild(bk);
        bkMenu = w.document.createElement("div"); bkMenu.className = "mfc-bkmenu"; bkMenu.hidden = true; bkMenu.setAttribute("data-mfc-pass", ""); w.document.body.appendChild(bkMenu);
        bk.addEventListener("click", function (e) { e.stopPropagation(); bkMenu.hidden ? openMenu(bk, false) : (bkMenu.hidden = true); });
        bkMenu.addEventListener("click", function (e) {
          var b = e.target.closest("button[data-book]"); if (!b) return;
          bkMenu.hidden = true; var bn = +b.dataset.book;
          if (NS.SkillBook.locked(bn)) { if (o.toast) o.toast(NS.SkillBook.lockText(bn)); return; }
          NS.SkillBook.set(bn); if (o.toast) o.toast("技能書：" + NS.SkillBook.name(bn));
        });
        w.document.addEventListener("pointerdown", function (e) { if (!bkMenu.hidden && !bkMenu.contains(e.target) && !bk.contains(e.target) && !(tb && tb.contains(e.target))) bkMenu.hidden = true; }, true);
        w.addEventListener("resize", function () { if (!bq) bq = w.requestAnimationFrame(function () { bq = 0; placeBook(); }); });
      }
      bk.hidden = !on; if (!on) bkMenu.hidden = true;
      var n = NS.SkillBook.get(); bk.innerHTML = "<i>📖</i>" + ((BD().tabs || [])[n - 1] || n);
      placeBook();
      topBook(on, n);
    }
    // 電腦模式：右上「⚙️ 設定」左邊的技能書按鈕（遊戲中快速切換）
    var tb = null;
    function topBook(on, n) {
      if (!tb) {
        var anchor = w.document.getElementById("hud-menu-btn") || w.document.getElementById("wMenuBtn"); if (!anchor) return;
        tb = w.document.createElement("button"); tb.type = "button"; tb.className = anchor.className + " mfc-topbook";
        tb.setAttribute("data-mfc-pass", ""); tb.setAttribute("aria-label", "切換技能書"); tb.style.marginRight = "8px";
        anchor.parentNode.insertBefore(tb, anchor);
        tb.addEventListener("click", function (e) { e.stopPropagation(); bkMenu.hidden ? openMenu(tb, true) : (bkMenu.hidden = true); });
      }
      tb.hidden = !on || input.touchUI;                          // 手機、平板用右下角技能圈旁的 📖
      tb.innerHTML = '<i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.5C10.3 5.3 7.9 4.7 4 4.7v13.6c3.9 0 6.3.6 8 1.8 1.7-1.2 4.1-1.8 8-1.8V4.7c-3.9 0-6.3.6-8 1.8zM12 6.5v13.6"/></svg></i><span>技能書</span><em>' + ((BD().tabs || [])[n - 1] || n) + "</em>";
      tb.title = NS.SkillBook.name(n) + "（點一下切換技能書）";
    }
    function placeBook() {   // 放在技能圈最上方的再上面一點（跳躍鈕正上方）
      if (!bk || bk.hidden) return;
      setTimeout(function () {
        var R = input.actions.radiusPx || 150, s = (input.actions.buttons.jump && input.actions.buttons.jump.el.offsetWidth) || 60;
        bk.style.setProperty("--by", (-(R + s * 0.95)).toFixed(0) + "px"); bk.style.setProperty("--bx", "0px");
        joyBtn.style.setProperty("--by", (-(R + s * 0.95)).toFixed(0) + "px"); joyBtn.style.setProperty("--bx", (-s * 0.95).toFixed(0) + "px");
      }, 0);
    }
    function openMenu(anchor, below) {   // below：電腦版上方按鈕，選單往下開
      var n = NS.SkillBook.get(), names = BD().names || [];
      bkMenu.innerHTML = "<b>切換技能書</b>" + [1, 2, 3, 4, 5, 6, 7].map(function (i) { return '<button type="button" data-book="' + i + '"' + (i === n ? ' class="on"' : NS.SkillBook.locked(i) ? ' class="lock"' : "") + ">" + ((BD().covers || [])[i - 1] ? '<img src="' + BD().covers[i - 1] + '" alt="">' : "<span>" + i + "</span>") + (names[i - 1] || "第 " + i + " 本") + (NS.SkillBook.locked(i) ? "<em>🔒</em>" : "") + "</button>"; }).join("");
      bkMenu.hidden = false;
      var r = (anchor || bk).getBoundingClientRect(), mw = bkMenu.offsetWidth, mh = bkMenu.offsetHeight;
      if (!below && r.top - mh - 8 < 8) {                       // 上方放不下（手機、平板在右下角）：從按鈕旁邊展開，不蓋住按鈕
        bkMenu.style.left = Math.max(8, r.left > w.innerWidth / 2 ? r.left - mw - 8 : Math.min(w.innerWidth - mw - 8, r.right + 8)) + "px";
        bkMenu.style.top = Math.max(6, Math.min(w.innerHeight - mh - 6, r.top + r.height / 2 - mh / 2)) + "px"; return;
      }
      bkMenu.style.left = Math.max(8, Math.min(w.innerWidth - mw - 8, r.right - mw)) + "px";
      bkMenu.style.top = Math.max(8, Math.min(w.innerHeight - mh - 8, below ? r.bottom + 8 : r.top - mh - 8)) + "px";
    }
    NS.SkillBook.on(function () { changed(); });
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
    // 電腦版：鍵盤視窗＋技能設定（技能欄 1～8 的按鍵固定，玩家選每一欄放的技能；其他空白鍵可另外放技能）
    var keyboard = NS.SkillKeyboard ? NS.SkillKeyboard({ list: list, input: input, toast: o.toast,
      slots: Object.keys(SLOTKEY).map(function (p) { return { pos: +p, code: SLOTKEY[p] }; }),
      slotInfo: function (p) {
        if (!NS.SkillBook.isMain()) return POS.indexOf(p) >= 0 ? { id: bookPos(p), free: true } : { fixed: null };   // 日、月：每一欄都能自己選
        if (taken[p]) return { fixed: taken[p] };
        var i = POS.indexOf(p); return i >= 0 ? { id: slots[i], free: true } : { fixed: null };
      },
      setSlot: function (p, id) {
        var i = POS.indexOf(p); if (i < 0) return;
        if (!NS.SkillBook.isMain()) { var b = NS.SkillBook.get(); (bookOv[b] = bookOv[b] || {})[p] = id || ""; save(BKEY2, bookOv); changed(); return; }
        if (!taken[p]) { slots[i] = id || null; saveAll(); }
      },
      books: { names: function () { return BD().names || []; }, get: function () { return NS.SkillBook.get(); }, set: function (n) { NS.SkillBook.set(n); }, locked: function (n) { return NS.SkillBook.locked(n) ? NS.SkillBook.lockText(n) : ""; }, tabs: function () { return BD().tabs || []; } },
      extraKeys: extraKeys,
      getExtra: function (code) { return extra[code]; },
      setExtra: function (code, id) { if (extraKeys.indexOf(code) < 0) return; if (id) extra[code] = id; else delete extra[code]; saveAll(); },
      reset: function () { slots = DEF.slice(); extra = {}; bookOv = {}; save(BKEY2, bookOv); saveAll(); } }) : null;
    // 另一個頁面（或分頁）改了設定時同步
    w.addEventListener("storage", function (e) { if (e.key === KEY || e.key === KEYS2 || e.key === BKEY2) { slots = readSlots(); extra = load(KEYS2, {}) || {}; bookOv = load(BKEY2, {}) || {}; changed(); } });

    // 電腦版技能列：位置 1～8，顯示按鍵、技能名稱、冷卻（觸控裝置不顯示）
    var hotbar = buildHotbar(input, function (id) {
      if (id === "action") return "KeyE";
      var m = /^skill(\d)$/.exec(id); if (m) return SLOTKEY[POS[+m[1] - 1]];
      if (/^sk_/.test(id)) { var k = ((w.MFCHAR_SKILLS && w.MFCHAR_SKILLS.skills) || []).filter(function (x) { return "sk_" + x.id === id; })[0]; return k && k.key; }
      return null;
    }, function (p) { return SLOTKEY[p] || null; },
    function (id) { return /^sk_/.test(id) && ((w.MFCHAR_SKILLS && w.MFCHAR_SKILLS.skills) || []).filter(function (x) { return "sk_" + x.id === id; })[0] || null; });

    return { N: N, POS: POS, hotbar: hotbar, entry: entry, keyIndex: keyIndex, refresh: refresh, place: place, unplace: unplace, panelHTML: panelHTML, bindPanel: bindPanel, keyboard: keyboard,
      onChange: function (f) { subs.push(f); }, slots: function () { return slots; } };
  }

  function keyCap(code) { return !code ? "" : code.replace(/^Key/, "").replace(/^Digit/, ""); }
  function buildHotbar(input, keyOf, emptyKey, infoOf) {
    var doc = w.document; if (!doc || !doc.body) return null;
    if (!doc.getElementById("mfhb-css")) {
      var st = doc.createElement("style"); st.id = "mfhb-css";
      st.textContent =
        ".mfhb{position:absolute;z-index:26;left:50%;bottom:calc(42px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);display:flex;gap:6px;pointer-events:none;font-family:inherit}" +
        "html.mfc-touch .mfhb,html.intro .mfhb{display:none!important}" +
        ".mfhb-s{position:relative;width:74px;height:56px;border-radius:10px;background:rgba(255,255,255,.78);box-shadow:0 2px 6px rgba(0,0,0,.12);overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#2c4148}" +
        ".mfhb-s.empty{background:rgba(255,255,255,.4);color:#8a9aa0}" +
        ".mfhb-k{position:absolute;left:4px;top:4px;min-width:16px;height:16px;padding:0 3px;border-radius:4px;background:#2c4148;color:#fff;font:700 11px/16px system-ui,sans-serif;text-align:center}" +
        ".mfhb-s.empty .mfhb-k{background:#a9b6ba}" +
        ".mfhb-n{position:absolute;right:5px;top:3px;font-size:10px;opacity:.55}" +
        ".mfhb-t{font-size:10px;opacity:.6;margin-top:1px}.mfhb-s.empty .mfhb-t{display:none}" +
        ".mfhb-l{margin-top:10px;font-size:12px;font-weight:700;max-width:68px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
        ".mfhb-cd{position:absolute;inset:0;background:conic-gradient(rgba(30,45,50,.55) var(--cd,0deg),transparent 0);display:none;align-items:center;justify-content:center;color:#fff;font:800 18px system-ui,sans-serif;text-shadow:0 1px 2px rgba(0,0,0,.5)}" +
        ".mfhb-s.cd .mfhb-cd{display:flex}" +
        ".mfhb-s.off{opacity:.45}" +
        /* 跟下方操作提示合成一排：單行小格「按鍵 名稱 冷卻」 */
        ".mfhb-host{display:flex;align-items:center;gap:10px}" +
        ".mfhb.inline{position:static;transform:none;gap:4px;order:-1}" +
        ".mfhb.inline .mfhb-s{width:auto;height:24px;flex-direction:row;padding:0 7px 0 3px;gap:5px;border-radius:6px;box-shadow:none;background:rgba(255,255,255,.85)}" +
        ".mfhb.inline .mfhb-s.empty{background:rgba(255,255,255,.45)}" +
        ".mfhb.inline .mfhb-k{position:static}.mfhb.inline .mfhb-n{display:none}" +
        ".mfhb.inline .mfhb-l{margin:0;max-width:none;font-size:12px}.mfhb.inline .mfhb-t{margin:0;font-size:11px}" +
        ".mfhb.inline .mfhb-cd{font-size:13px}" +
        ".mfhb.inline .mfhb-s{pointer-events:auto;cursor:default}.mfhb.inline .mfhb-t{display:none}" +
        /* 滑鼠移到技能格上才顯示的操作說明 */
        ".mfhb-tip{position:fixed;z-index:60;max-width:260px;padding:8px 11px;border-radius:9px;background:rgba(28,42,47,.94);color:#eef6f4;font:12px/1.55 system-ui,sans-serif;white-space:normal;pointer-events:none;box-shadow:0 4px 14px rgba(0,0,0,.25);transform:translate(-50%,-100%)}" +
        ".mfhb-tip b{font-size:13px;color:#fff}.mfhb-tip .k{display:inline-block;min-width:15px;padding:0 4px;margin-right:5px;border-radius:4px;background:#eef6f4;color:#1c2a2f;font-weight:800;text-align:center}" +
        ".mfhb-tip .d{margin-top:3px;opacity:.9}.mfhb-tip .r{opacity:.75}" +
        "@media (max-width:1400px){.mfhb-host{font-size:11px!important;padding:5px 8px!important;gap:6px}.mfhb.inline{gap:3px}.mfhb.inline .mfhb-s{padding:0 5px 0 2px;gap:3px}.mfhb.inline .mfhb-l{font-size:11px}.mfhb.inline .mfhb-t{font-size:10px}}";
      doc.head.appendChild(st);
    }
    var el = doc.createElement("div"); el.className = "mfhb desk-only";
    var host = doc.querySelector(".keyhint, .wkeys");          // 有下方操作提示就併進同一排
    if (host) { host.classList.add("mfhb-host"); el.classList.add("inline"); host.insertBefore(el, host.firstChild); } else doc.body.appendChild(el);
    var cells = [];
    var tip = null, tipP = 0;
    function esc(t) { return String(t == null ? "" : t).replace(/[&<>]/g, function (m) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;" }[m]; }); }
    function tipHTML(p) {
      var f = find(p), key = keyCap(f ? keyOf(f.id) : emptyKey(p));
      var lb = f && f.b.el.querySelector(".mfc-btn-lb"), name = lb ? lb.textContent : "";
      if (!name) return '<span class="k">' + key + "</span><b>" + p + " 號（空白）</b>";
      var sk = infoOf(f.id), t = sk && sk.tree, h = '<span class="k">' + esc(key) + "</span><b>" + esc(sk ? sk.label : name) + "</b>";
      if (sk) {
        h += '<div class="d">' + esc(t && t.brief || sk.desc || "") + "</div>";
        if (t && t.pc) h += '<div class="r">操作：' + esc(t.pc) + "</div>";
        if (t && t.rows) t.rows.forEach(function (r) { h += '<div class="r">' + esc(r[0]) + "：" + esc(r[1]) + "</div>"; });
        if (sk.cooldown) h += '<div class="r">冷卻：' + sk.cooldown + " 秒</div>";
      } else if (f.id === "action") h += '<div class="d">靠近物品按 ' + esc(key) + " 抓取／放下或進入</div>";
      else h += '<div class="d">按 ' + esc(key) + " 施放</div>";
      return h;
    }
    function showTip(p, c) {
      if (!tip) { tip = doc.createElement("div"); tip.className = "mfhb-tip"; doc.body.appendChild(tip); }
      tipP = p; tip.innerHTML = tipHTML(p); tip.hidden = false;
      var r = c.getBoundingClientRect(), tw = tip.offsetWidth / 2;
      tip.style.left = Math.max(tw + 6, Math.min(w.innerWidth - tw - 6, r.left + r.width / 2)) + "px"; tip.style.top = (r.top - 8) + "px";
    }
    function hideTip() { if (tip) tip.hidden = true; tipP = 0; }
    for (var p = 1; p <= 8; p++) {
      var c = doc.createElement("div"); c.className = "mfhb-s empty";
      (function (p, c) { c.addEventListener("mouseenter", function () { showTip(p, c); }); c.addEventListener("mouseleave", hideTip); })(p, c);
      c.innerHTML = '<span class="mfhb-k"></span><span class="mfhb-n">' + p + '</span><span class="mfhb-l"></span><span class="mfhb-t"></span><span class="mfhb-cd"></span>';
      el.appendChild(c); cells.push({ el: c, k: c.querySelector(".mfhb-k"), l: c.querySelector(".mfhb-l"), cd: c.querySelector(".mfhb-cd"), t: c.querySelector(".mfhb-t"), last: "" });
    }
    function find(p) {   // 這個位置編號上目前顯示的按鈕
      var B = input.actions.buttons, ids = Object.keys(B);
      for (var i = 0; i < ids.length; i++) { var b = B[ids[i]]; if (b.num === String(p) && b.el.style.display !== "none") return { id: ids[i], b: b }; }
      return null;
    }
    function tick() {
      for (var p = 1; p <= 8; p++) {
        var c = cells[p - 1], f = find(p), lb = f && f.b.el.querySelector(".mfc-btn-lb"), name = lb ? lb.textContent : "";
        var key = keyCap(f ? keyOf(f.id) : emptyKey(p)), cdOn = !!(f && f.b.el.classList.contains("cd")), cdt = "", deg = "0deg";
        if (cdOn) { var t = f.b.el.querySelector(".mfc-btn-cd"); cdt = t ? t.textContent : ""; deg = f.b.el.style.getPropertyValue("--cd") || "0deg"; }
        var off = !!(f && f.b.el.classList.contains("unavail"));
        var sig = key + "|" + name + "|" + cdOn + "|" + cdt + "|" + deg + "|" + off;
        if (sig === c.last) continue; c.last = sig;
        c.k.textContent = key; c.l.textContent = name || "—";
        if (tipP === p) showTip(p, c.el);                         // 換了技能時說明跟著更新
        c.el.classList.toggle("empty", !name); c.el.classList.toggle("cd", cdOn); c.el.classList.toggle("off", off);
        c.cd.textContent = cdt; c.el.style.setProperty("--cd", deg);
      }
    }
    setInterval(tick, 100); tick();
    return { el: el, tick: tick };
  }

  NS.SkillSlots = SkillSlots;
})(window);
