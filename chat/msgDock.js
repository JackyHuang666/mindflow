/*!
 * MFDock — 主畫面左下角「訊息列」（2026-12-25）
 * 收合：上方增益小圖示（點了看說明）＋一行最新訊息與未讀數；點開：「學院」「夥伴」「系統」三個分頁。
 * 系統：玩家紀錄 p.log（由新到舊，plog 寫入），已讀位置 p.dockSeen（時間）。學院：chat/academyChat.js（MFAcad），已讀位置 p.chatSeen（訊息編號）。夥伴：同一個檔案的 mates()，已讀位置 p.mateSeen。
 * 3D 學院（2026-12-27）：src/ui/worldChat.js 透過 MFDock.link() 接上同一份訊息、已讀與安全規則，這裡仍負責更新與存檔；遊戲頁關閉時 unlink()。
 * index.html：init({ getP, save, icon(l), openPet, toast, acadName(id), openMates, stats(p), log(p, 文字) })、buffs([{ico, short, text, pet}])、refresh()、place({left, bottom, width, portrait})
 */
(function (w) {
  "use strict";
  var d = w.document, H = {}, el = null, buffs = [], tip = -1, isOpen = false, lastK = null, lastP = null, MAX = 60;
  var tab = null, cat = "use", sel = null, cool = 0, drawn = "", adm = null, ask = "", spot = null, TXT = 60, game = null;   // game：開著的 3D 學院 { isOpen(t), change() }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function q(s) { return el.querySelector(s); }
  function A() { return w.MFAcad || null; }
  function list(p) { return (p.log || []).slice(0, MAX); }
  function newest(p) { return p.log && p.log[0] ? p.log[0].t : ""; }
  function unSys(p) { var s = p.dockSeen || ""; return list(p).filter(function (l) { return l.t > s; }).length; }
  function st(t) { return A() ? (t === "fr" ? A().mates() : A().state()) : { msgs: [] }; }   // 頻道狀態：ac 學院、fr 夥伴
  var SEEN = { ac: "chatSeen", fr: "mateSeen" };
  function T(m) { return m.x != null ? m.x : A().text(m.p); }   // 打字的內容或快捷語
  function lastId(t) { var m = st(t).msgs; return m.length ? m[m.length - 1].id : 0; }
  function unCh(p, t) { var s = p[SEEN[t]] || 0; return st(t).msgs.filter(function (m) { return !m.me && m.id > s; }).length; }
  function two(n) { return ("0" + n).slice(-2); }
  function when(t) { var a = new Date(t), n = new Date(), hm = two(a.getHours()) + ":" + two(a.getMinutes()); return a.toDateString() === n.toDateString() ? hm : (a.getMonth() + 1) + "/" + a.getDate() + " " + hm; }
  function gain(l) { return (l.xp ? '<b class="x">+' + l.xp + " XP</b>" : "") + (l.coin ? '<b class="c">' + (l.coin > 0 ? "+" : "") + l.coin + " 🪙</b>" : ""); }
  function say(m) { if (H.toast) H.toast(m); }

  function init(o) {
    H = o; el = d.createElement("div"); el.id = "msg-dock"; el.className = "mdk";
    el.innerHTML = '<div class="mdk-tip" role="status" hidden></div><div class="mdk-buffs"></div>' +
      '<button type="button" class="mdk-line" aria-expanded="false" aria-controls="mdk-panel"><i aria-hidden="true">💬</i><span class="mdk-last"></span><em class="mdk-n" hidden></em></button>' +
      '<section class="mdk-panel" id="mdk-panel" role="dialog" aria-label="訊息" hidden><header><div class="mdk-tabs" role="tablist"><button type="button" role="tab" data-mt="ac"></button><button type="button" role="tab" data-mt="fr"></button><button type="button" role="tab" data-mt="sys"></button></div><button type="button" class="mdk-x" aria-label="收起">▾</button></header>' +
      '<div class="mdk-note" hidden></div><div class="mdk-list" tabindex="0"></div><div class="mdk-foot" hidden></div></section>';
    d.body.appendChild(el);
    ["pointerdown", "mousedown", "touchstart", "wheel"].forEach(function (n) { el.addEventListener(n, function (e) { e.stopPropagation(); }, { passive: true }); });   // 不要拖到後面的場景
    el.addEventListener("click", onClick);
    d.addEventListener("pointerdown", function (e) { if (el.contains(e.target) || e.target.closest && e.target.closest(".mdk-care")) return; if (tip >= 0) { tip = -1; drawBuffs(); } if (isOpen) close(); }, true);
    d.addEventListener("keydown", function (e) { if (e.key === "Escape" && isOpen) close(true); });
    el.addEventListener("keydown", function (e) { e.stopPropagation(); if (e.key === "Escape") close(true); if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229 && e.target.classList.contains("mdk-rn")) {   // 注音、拼音選字時的 Enter 不送出
        e.preventDefault(); var c = e.target.classList; if (c.contains("cf")) doConfirm(); else if (c.contains("ty")) doSay(); else if (c.contains("aw")) doAdm("word", q(".aw").value, true); else if (c.contains("ah")) doAdm("care", q(".ah").value, true); else if (c.contains("at")) doAdm("type", q(".at").value, true); else doMod("rename"); } });
    if (w.visualViewport) { w.visualViewport.addEventListener("resize", lift); w.visualViewport.addEventListener("scroll", lift); }
    el.addEventListener("focusin", lift); el.addEventListener("focusout", function () { setTimeout(lift, 120); });
    if (A()) A().init({ getP: H.getP, save: H.save, stats: H.stats, log: H.log, onChange: function () { refresh(); if (H.onSocial) H.onSocial(); if (game) game.change(); }, fast: function () { return !!game; }, isOpen: function (t) { return (game && game.isOpen(t)) || (isOpen && tab === t) || (t === "fr" && H.matesOpen && H.matesOpen()); },
      active: function () { return !!game || !d.body.classList.contains("mfc-lab-open") && w.getComputedStyle(el).visibility !== "hidden"; } });
    refresh();
  }
  function onClick(e) {
    e.stopPropagation(); var t = e.target.closest("button"); if (!t) return; var x = t.dataset;
    if (t.classList.contains("mdk-line")) return open();
    if (t.classList.contains("mdk-x")) return close(true);
    if (t.classList.contains("mdk-pet")) { tip = -1; drawBuffs(); if (H.openPet) H.openPet(); return; }
    if (x.b != null) { tip = tip === +x.b ? -1 : +x.b; drawBuffs(); return; }
    if (x.mt) return setTab(x.mt);
    if (x.mc) { cat = x.mc; sel = null; var was = adm; adm = null; if (was) drawBody(H.getP(), true); drawFoot(); if (cat === "type" && q(".mdk-rn.ty")) q(".mdk-rn.ty").focus({ preventScroll: true }); return; }
    if (t.classList.contains("mdk-ts")) return doSay();
    if (x.rule != null) { H.getP().chatRule = 1; if (H.save) H.save(); drawFoot(); if (q(".mdk-rn.ty")) q(".mdk-rn.ty").focus({ preventScroll: true }); return; }
    if (x.av) return openAdm(x.av);
    if (x.as) return doAdm(x.as, x.val || (x.as === "word" ? q(".aw") : x.as === "care" ? q(".ah") : q(".at") || {}).value, x.on === "1");
    if (x.jd) return doJudge(x);
    if (x.ca) { A().careAct(+x.id, x.ca).then(function () { say(x.ca === "done" ? "已記錄為已聯絡。" : x.ca === "false" ? "已標記為誤判。" : "已改回未處理。"); openAdm("care"); }).catch(fail); return; }
    if (x.mp) return doSend(+x.mp);
    if (x.mm) { sel = sel === +x.mm ? null : +x.mm; ask = ""; drawBody(H.getP(), true); drawFoot(); return; }
    if (x.md) return doMod(x.md, +x.days || 0);
    if (t.classList.contains("mdk-cf")) return doConfirm();
    if (x.go === "mates") { close(); if (H.openMates) H.openMates(); return; }
    if (x.ma) return doMate(x.ma);
    if (x.ml != null) { sel = null; return openAdm(st("ac").care ? "care" : "rep"); }
    if (x.mu) { A().unmute(x.mu).then(function () { say("已解除禁言。"); openAdm("mute"); }).catch(fail); return; }
  }
  function fail(e) { say(/fetch|network|HTTP/i.test(e.message) ? "沒有成功，請檢查網路後再試一次。" : e.message); }
  // 管理面板：關懷、檢舉（GM、學院管理者）、禁言／打字／詞庫（GM）
  function openAdm(v) {
    var g = v === "care" ? A().cares() : v === "rep" ? A().reports() : v === "mute" ? A().muted() : A().admin();
    g.then(function (r) { adm = { v: v, d: r }; ask = ""; drawBody(H.getP(), true); drawFoot(); }).catch(fail);
  }
  function doAdm(a, v, on) {
    if ((a === "word" || a === "care" || a === "type") && !String(v || "").trim()) return say(a !== "type" ? "請輸入詞語" : "請輸入遊戲 ID");
    A().admin(a, v == null ? null : String(v).trim(), on).then(function (r) { if (adm) { adm.d = r; if (d.activeElement && el.contains(d.activeElement)) d.activeElement.blur(); drawBody(H.getP(), true); } say(a === "word" || a === "care" ? (on ? "已加入詞庫。" : "已移除。") : a === "type" ? (on ? "已開放打字。" : "已關閉打字。") : "設定好了。"); sel = null; A().feed(); drawFoot(); }).catch(fail);
  }
  function doJudge(x) {
    var k = x.jd + x.days + x.ch + x.id; if (x.jd !== "keep" && ask !== k) { ask = k; drawBody(H.getP(), true); return; }
    A().judge(x.ch, +x.id, x.jd, +x.days || 0).then(function () { say(x.jd === "keep" ? "已恢復顯示。" : x.jd === "del" ? "已刪除訊息。" : "已禁言，訊息還在，請再選擇刪除或保留。"); openAdm("rep"); }).catch(fail);
  }
  function admHtml() {
    var s = st("ac"), r = adm.d, h = '<div class="mdk-mh"><b>頻道管理</b><button type="button" class="mdk-sb" data-mc="use">返回頻道</button></div>';
    h += '<div class="mdk-av">' + [["care", "關懷" + (s.care ? " " + s.care : "")], ["rep", "檢舉"]].concat(s.gm ? [["mute", "禁言"], ["type", "打字"], ["word", "詞庫"]] : []).map(function (x) { return '<button type="button" data-av="' + x[0] + '" aria-pressed="' + (adm.v === x[0]) + '">' + x[1] + "</button>"; }).join("") + "</div>";
    if (adm.v === "care") return h + '<p class="mdk-cn">先私下關心他現在是否安全，不要責備；再聯絡家長或學校輔導老師。有立即危險，請打 119 或 110。</p>' + (r.length ? r.map(function (m) {
      var b = function (a, t) { return '<button type="button" class="mdk-sb" data-ca="' + a + '" data-id="' + m.id + '">' + t + "</button>"; };
      return '<div class="mdk-rc' + (m.s === "new" ? " urgent" : " old") + '"><div class="mdk-rh">' + esc(H.acadName(m.acad)) + "・" + (m.ch === "fr" ? "夥伴頻道" : "學院頻道") + "・" + when(m.at) + '</div><p class="mdk-cx"><b class="nm">' + esc(m.n) + "</b>" + esc(m.x) + '</p><div class="mdk-ci">遊戲 ID ' + esc(m.g || "無") + (m.mail ? "・" + esc(m.mail) : "") + "</div>" +
        '<div class="mdk-rb">' + (m.s === "new" ? b("done", "已聯絡") + b("false", "誤判") : "<span>" + (m.s === "done" ? "已聯絡" : "誤判") + "・" + esc(m.by || "管理者") + "・" + when(m.done) + "</span>" + b("new", "改回未處理")) + "</div></div>"; }).join("") : '<p class="mdk-none">目前沒有關懷通知。</p>');
    if (adm.v === "rep") return h + (r.length ? r.map(function (m) {
      var b = function (a, t, days) { var k = a + (days || 0) + m.ch + m.id; return '<button type="button" class="mdk-sb" data-jd="' + a + '" data-ch="' + m.ch + '" data-id="' + m.id + '" data-days="' + (days || 0) + '">' + (ask === k ? "確定？" : t) + "</button>"; };
      return '<div class="mdk-rc"><div class="mdk-rh">' + (m.ch === "fr" ? "夥伴頻道" : esc(H.acadName(m.acad))) + "・" + m.c + " 人檢舉" + (m.hid ? "・已隱藏" : "") + (m.muted ? "・禁言到 " + when(m.muted) : "") + "</div>" +
        (m.ctx || []).map(function (c) { return '<div class="mdk-m' + (c.cur ? " sel" : " dim") + '"><p><b class="nm">' + esc(c.n) + "</b>" + esc(T(c)) + "</p><time>" + when(c.at) + "</time></div>"; }).join("") +
        '<div class="mdk-rb">' + b("keep", "沒問題") + b("del", "刪除") + b("mute", "禁言 1 天", 1) + b("mute", "禁言 7 天", 7) + "</div></div>"; }).join("") : '<p class="mdk-none">目前沒有待處理的檢舉。</p>');
    if (adm.v === "mute") return h + (r.length ? r.map(function (m) { return '<div class="mdk-m"><p>' + esc(m.n) + "<small>到 " + when(m.until) + '</small></p><button type="button" class="mdk-sb" data-mu="' + esc(m.g) + '">解除</button></div>'; }).join("") : '<p class="mdk-none">目前沒有人被禁言。</p>');
    if (adm.v === "word") return h + '<div class="mdk-ph"><input class="mdk-rn aw" maxlength="20" placeholder="新增要擋下的詞語" aria-label="新增要擋下的詞語"><button type="button" class="mdk-sb" data-as="word" data-on="1">加入</button></div><div class="mdk-ws">' + r.words.map(function (x) { return '<button type="button" class="mdk-sb" data-as="word" data-on="0" data-val="' + esc(x) + '" aria-label="移除 ' + esc(x) + '">' + esc(x) + " ×</button>"; }).join("") + "</div>" +
      '<div class="mdk-mh"><b>求助用語</b></div><p class="mdk-cn">常見說法系統已會辨識，這裡可以補充。有人打出來時，會顯示關懷卡片並通知管理者。</p><div class="mdk-ph"><input class="mdk-rn ah" maxlength="20" placeholder="新增要辨識的求助用語" aria-label="新增要辨識的求助用語"><button type="button" class="mdk-sb" data-as="care" data-on="1">加入</button></div><div class="mdk-ws">' + (r.cares || []).map(function (x) { return '<button type="button" class="mdk-sb" data-as="care" data-on="0" data-val="' + esc(x) + '" aria-label="移除 ' + esc(x) + '">' + esc(x) + " ×</button>"; }).join("") + "</div>";
    var sw = function (a, t) { return '<div class="mdk-m"><p>' + t + '</p><button type="button" class="mdk-sb" data-as="' + a + '" data-val="-" data-on="' + (r[a] ? 0 : 1) + '">' + (r[a] ? "開啟中，點此暫停" : "已暫停，點此開啟") + "</button></div>"; };
    return h + sw("type_ac", "學院頻道打字") + sw("type_fr", "夥伴頻道打字") + '<div class="mdk-mh"><b>可以打字的玩家（' + r.typers.length + '）</b></div><div class="mdk-ph"><input class="mdk-rn at" inputmode="numeric" maxlength="8" placeholder="玩家的 8 位數遊戲 ID" aria-label="玩家的 8 位數遊戲 ID"><button type="button" class="mdk-sb" data-as="type" data-on="1">開放</button></div>' +
      r.typers.map(function (x) { return '<div class="mdk-m"><p>' + esc(x.n) + "<small>" + esc(H.acadName(x.acad)) + '</small></p><button type="button" class="mdk-sb" data-as="type" data-on="0" data-val="' + esc(x.k) + '">關閉</button></div>'; }).join("");
  }
  function doSay() {
    var i = q(".mdk-rn.ty"), v = i.value.trim(), b = q(".mdk-ts"); if (!v || b.disabled) return; b.disabled = true;
    A().say(tab, v).then(function (care) { i.value = ""; if (care) return careCard(); var x = q(".mdk-list"); x.scrollTop = x.scrollHeight; }).catch(fail).then(function () { b.disabled = false; });
  }
  function careCard(D, done) {   // 辨識到求助訊號：只給本人看的關懷卡片（D：顯示在哪一頁，3D 學院傳自己的 document）
    var d = D || w.document, o = d.querySelector(".mdk-care"); if (o) o.remove(); if (d.activeElement) d.activeElement.blur();
    o = d.createElement("div"); o.className = "mdk-care"; o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true"); o.setAttribute("aria-labelledby", "mdk-ct");
    o.innerHTML = '<div class="mdk-cc"><div class="mdk-cb"><h2 id="mdk-ct" tabindex="-1">謝謝你願意說出來</h2><p>你現在可能很難受，這些感覺很重要，你不需要一個人撐著。</p><p>可以的話，現在就找一位你信任的大人，例如家人、老師或輔導老師，告訴他你的感受。</p>' +
      '<div class="mdk-ct"><a href="tel:1925"><b>1925</b>安心專線<small>24 小時、免費</small></a><a href="tel:1995"><b>1995</b>生命線<small>24 小時</small></a><a href="tel:113"><b>113</b>保護專線<small>有人傷害你時，24 小時</small></a></div>' +
      '<p class="mdk-cd">如果你現在有危險，請馬上打 <a href="tel:119">119</a> 或 <a href="tel:110">110</a>。</p><p class="mdk-cs">這句話沒有發到頻道。學院的管理者會收到通知，但不一定能馬上看到，所以請先打電話或找身邊的人。</p></div><div class="mdk-cf2"><a class="call" href="tel:1925">打 1925</a><button type="button">我知道了</button></div></div>';
    var end = function () { o.remove(); if (done) done(); else if (isOpen) q(".mdk-x").focus({ preventScroll: true }); };
    ["pointerdown", "mousedown", "touchstart", "wheel", "keyup"].forEach(function (n) { o.addEventListener(n, function (e) { e.stopPropagation(); }, { passive: true }); });
    o.addEventListener("keydown", function (e) {
      e.stopPropagation(); if (e.key === "Escape") return end(); if (e.key !== "Tab") return;
      var f = o.querySelectorAll("a,button"), a = d.activeElement; if (e.shiftKey ? a === f[0] || a.id === "mdk-ct" : a === f[f.length - 1]) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
    });
    o.querySelector("button").addEventListener("click", end); d.body.appendChild(o); o.querySelector("h2").focus({ preventScroll: true });
  }
  function lift() {   // 手機鍵盤打開時，把面板移到鍵盤上方，只留訊息和輸入框
    if (!el) return; var vv = w.visualViewport, a = d.activeElement, on = !!(vv && isOpen && a && el.contains(a) && a.tagName === "INPUT" && w.innerHeight - vv.height > 80);
    el.classList.toggle("kb", on);
    if (on) { el.style.bottom = Math.max(0, Math.round(w.innerHeight - vv.offsetTop - vv.height + 4)) + "px"; el.style.setProperty("--mdk-kb", Math.round(vv.height - 8) + "px"); } else if (spot) el.style.bottom = spot.bottom + "px";
  }
  function doConfirm() {
    var v = q(".mdk-rn.cf").value.trim(); if (!v) return say("請輸入名字");
    A().confirmName(v).then(function (n) { if (H.setName) H.setName(n); if (d.activeElement) d.activeElement.blur(); refresh(); say("好，同學會看到的名字是「" + n + "」。"); }).catch(function (e) { say(e.message); });
  }
  function doMate(a) {   // a：add 加夥伴、rep 檢舉、block 封鎖（後兩個要按兩次）
    var ch = tab, m = st(ch).msgs.filter(function (y) { return y.id === sel; })[0]; if (!m) return;
    if (a !== "add" && ask !== a) { ask = a; drawFoot(); return; }
    ask = ""; (a === "add" ? A().invite({ k: m.k }) : a === "rep" ? A().report(ch, m.id) : A().act(m.k, "block")).then(function () { sel = null; drawBody(H.getP(), true); drawFoot(); say(a === "add" ? "已送出夥伴邀請。" : a === "rep" ? "已檢舉，管理人員會查看。" : "已封鎖「" + m.n + "」，可以到「夥伴」解除。"); }).catch(fail);
  }
  function doSend(n) {
    if (Date.now() < cool) return say("慢慢來，5 秒後再說下一句");
    cool = Date.now() + 5200; drawFoot(); setTimeout(drawFoot, 5250);
    (tab === "fr" ? A().fsend(n) : A().send(n)).then(function () { if (H.save) H.save(); var b = q(".mdk-list"); b.scrollTop = b.scrollHeight; }).catch(function (e) { cool = 0; drawFoot(); say(/fetch|network|HTTP/i.test(e.message) ? "沒有送出，請檢查網路後再試一次。" : e.message); });
  }
  function doMod(act, days) {
    var nm = act === "rename" ? q(".mdk-rn").value.trim() : null; if (act === "rename" && !nm) return say("請輸入新的名字");
    var id = sel; if (id == null) return;
    A().mod(id, act, days, nm).then(function () { sel = null; drawBody(H.getP(), true); drawFoot(); say(act === "del" ? "已刪除這則訊息。" : act === "mute" ? "已禁言。" : "已改名。"); }).catch(function (e) { say(e.message); });
  }
  function setBuffs(a) { buffs = a || []; if (tip >= buffs.length) tip = -1; if (el) drawBuffs(); }
  function drawBuffs() {
    q(".mdk-buffs").innerHTML = buffs.map(function (b, i) { return '<button type="button" data-b="' + i + '" aria-expanded="' + (i === tip) + '" aria-label="增益：' + esc(b.text) + '"><i aria-hidden="true">' + b.ico + "</i>" + esc(b.short) + "</button>"; }).join("");
    var t = q(".mdk-tip"), b = buffs[tip]; t.hidden = !b;
    t.innerHTML = b ? esc(b.text) + (b.pet ? '<button type="button" class="mdk-pet">查看寵物技能</button>' : "") : "";
  }
  function seen(p) {   // 正在看的分頁算已讀；有變動才回傳 true
    var ch = false;
    if (tab === "sys" && newest(p) > (p.dockSeen || "")) { p.dockSeen = newest(p); ch = true; }
    if (SEEN[tab] && lastId(tab) > (p[SEEN[tab]] || 0)) { p[SEEN[tab]] = lastId(tab); ch = true; }
    return ch;
  }
  function refresh() {
    if (!el || !H.getP) return; var p = H.getP(); if (!p) return;
    if (p.dockSeen == null) p.dockSeen = newest(p);   // 第一次使用：舊紀錄都算已讀
    ["ac", "fr"].forEach(function (t) { if (p[SEEN[t]] == null && st(t).on) p[SEEN[t]] = lastId(t); });
    if (isOpen) seen(p);
    var l = list(p)[0], m = st("ac").msgs.concat(st("fr").msgs).sort(function (x, y) { return Date.parse(x.at) - Date.parse(y.at); }).pop(), n = unSys(p) + unCh(p, "ac") + unCh(p, "fr") + (st("ac").rep || 0) + (st("ac").care || 0), nw = q(".mdk-n"), line = q(".mdk-line"), key, txt;
    var cn = st("ac").care || 0; line.classList.toggle("alert", cn > 0);
    if (cn) { key = "h" + cn; txt = "有 " + cn + " 則關懷通知，請優先處理"; q(".mdk-last").textContent = txt; }
    else if (m && (!l || Date.parse(m.at) > Date.parse(l.t))) { key = "c" + m.id + m.at; txt = m.n + "：" + T(m); q(".mdk-last").innerHTML = '<b class="nm">' + esc(m.n) + "</b>" + esc(T(m)); }
    else { key = l ? "s" + l.t : ""; txt = l ? l.r : "還沒有消息，玩一場遊戲試試看！"; q(".mdk-last").textContent = txt; }
    nw.hidden = !n; nw.textContent = n > 99 ? "99+" : n;
    line.setAttribute("aria-label", "訊息" + (n ? "，" + n + " 則未讀" : "") + "，最新：" + txt);
    if (lastP === p && lastK !== null && key !== lastK && n) { line.classList.remove("pop"); void line.offsetWidth; line.classList.add("pop"); }
    lastP = p; lastK = key;
    if (isOpen) { drawTabs(p); drawBody(p); drawFoot(); }
  }
  function drawTabs(p) {
    var s = st("ac"), nm = s.on ? H.acadName(s.acad) : "學院";
    [["ac", "🏫 " + nm, unCh(p, "ac") + (s.rep || 0) + (s.care || 0)], ["fr", "👥 夥伴", unCh(p, "fr") + (st("fr").inbox || []).length], ["sys", "🔔 系統", unSys(p)]].forEach(function (x) { var b = q('[data-mt="' + x[0] + '"]'); b.setAttribute("aria-selected", tab === x[0]); b.innerHTML = esc(x[1]) + (x[2] ? "<em>" + (x[2] > 99 ? "99+" : x[2]) + "</em>" : ""); });
  }
  function drawBody(p, force) {
    var box = q(".mdk-list"), note = q(".mdk-note"), end = box.scrollHeight - box.scrollTop - box.clientHeight < 40, h, h0 = "", nt = "";   // 新的在最下面，和聊天一樣
    if (tab === "sys") {
      var a = list(p).slice().reverse();
      h = a.length ? a.map(function (l) { return '<div class="mdk-m"><i aria-hidden="true">' + H.icon(l) + "</i><p>" + esc(l.r) + gain(l) + "</p><time>" + when(l.t) + "</time></div>"; }).join("") : '<p class="mdk-none">還沒有消息。玩遊戲、簽到、完成任務，都會記在這裡。</p>';
    } else {
      var C = A(), s = st(tab);
      if (!C || !C.signedIn()) h = '<p class="mdk-none">登入學員帳號後，就能和同學院的同學聊天。<br>到右上角「設定」→「遊戲登出/登入」。</p>';
      else if (adm) h = admHtml();
      else if (!s.on) h = '<p class="mdk-none">' + esc(s.err || "正在連線…") + "</p>";
      else {
        nt = s.muted ? "你被禁言到 " + when(s.muted) + "，暫時只能看不能發言。" : s.err ? s.err : s.next ? "每 7 天只能換一次學院，" + when(s.next) + " 之後會換到" + H.acadName(p.academy) + "。" : "";
        if (tab === "fr" && s.inbox.length) h0 = '<div class="mdk-mh"><span>有 ' + s.inbox.length + ' 個夥伴邀請</span><button type="button" class="mdk-sb" data-go="mates">去看看</button></div>';
        if (tab === "ac" && s.care) h0 = '<div class="mdk-mh urgent"><span>有 ' + s.care + ' 則關懷通知，請優先處理</span><button type="button" class="mdk-sb" data-ml>查看</button></div>';
        if (tab === "fr" && !s.friends.length) h = h0 + '<p class="mdk-none">還沒有夥伴。用遊戲 ID 邀請同學，<br>或在學院頻道點訊息旁的 ⋯ 加夥伴。<br><button type="button" class="mdk-sb" data-go="mates">去加夥伴</button></p>';
        else h = h0 + (s.msgs.length ? s.msgs.map(function (m) { var gm = (tab === "ac" && s.gm) || (!m.me && s.ok) ? '<button type="button" class="mdk-dot" data-mm="' + m.id + '" aria-label="管理 ' + esc(m.n) + ' 的訊息" aria-expanded="' + (sel === m.id) + '">⋯</button>' : "";
          return '<div class="mdk-m' + (m.me ? " me" : "") + (sel === m.id ? " sel" : "") + '"><p><b class="nm">' + esc(m.n) + "</b>" + esc(T(m)) + "</p><time>" + when(m.at) + "</time>" + gm + "</div>"; }).join("") : '<p class="mdk-none">這裡還很安靜，跟' + (tab === "fr" ? "夥伴" : "同學") + '打聲招呼吧！</p>');
      }
    }
    note.hidden = !nt; note.textContent = nt;
    var k = tab + "|" + h; if (!force && (k === drawn || adm)) return;   // 管理面板只在操作後重畫
    var same = drawn.slice(0, 3) === k.slice(0, 3); drawn = k; box.innerHTML = h;
    if (!adm && (end || !same)) box.scrollTop = box.scrollHeight;
  }
  function drawFoot() {
    var f = q(".mdk-foot"), C = A(), s = st(tab === "fr" ? "fr" : "ac"), show = tab !== "sys" && C && C.signedIn() && s.on && !adm && (tab === "ac" || s.friends.length > 0); f.hidden = !show; if (!show) return;
    var ae = d.activeElement; if (f.contains(ae) && ae.classList.contains("mdk-rn") && (sel != null || !s.ok || (cat === "type" && s.type && !s.muted))) return;   // 正在輸入名字，不要重畫
    var h, cur = sel != null ? s.msgs.filter(function (m) { return m.id === sel; })[0] : null;
    if (!s.ok) h = '<p class="mdk-cn">先確認別人會看到的名字。建議用暱稱，不要用真實姓名。</p><div class="mdk-ph"><input class="mdk-rn cf" maxlength="16" value="' + esc(s.name && s.name !== "同學" ? s.name : H.getP().name) + '" aria-label="別人會看到的名字"><button type="button" class="mdk-sb mdk-cf">確認</button></div>';
    else if (cur) h = '<div class="mdk-ph">' + (cur.me ? "" : (C.mates().friends.some(function (x) { return x.k === cur.k; }) ? "" : '<button type="button" data-ma="add">＋加夥伴</button>') + '<button type="button" data-ma="rep">' + (ask === "rep" ? "再按一次確定檢舉" : "檢舉") + '</button><button type="button" data-ma="block">' + (ask === "block" ? "再按一次確定封鎖" : "封鎖") + "</button>") +
      (s.gm ? '<button type="button" data-md="del">刪除訊息</button>' + (cur.me ? "" : '<button type="button" data-md="mute" data-days="1">禁言 1 天</button><button type="button" data-md="mute" data-days="7">禁言 7 天</button><button type="button" data-md="mute" data-days="3650">永久禁言</button><button type="button" data-as="type" data-val="' + cur.k + '" data-on="' + (cur.t ? 0 : 1) + '">' + (cur.t ? "關閉打字" : "開放打字") + "</button>") : "") + "</div>" +
      (s.gm ? '<div class="mdk-ph"><input class="mdk-rn" maxlength="16" placeholder="改成新的名字" aria-label="新的名字"><button type="button" class="mdk-sb" data-md="rename">改名</button></div>' : "");
    else {
      if (cat === "type" && !s.type) cat = "use";
      var c = cat === "type" ? [0, 0, 0, []] : C.CATS.filter(function (x) { return x[0] === cat; })[0], ids = c[3] || C.common(H.getP()), off = s.muted || Date.now() < cool;
      h = '<div class="mdk-cat">' + (s.type ? [["type", "⌨️", "打字"]] : []).concat(C.CATS).map(function (x) { return '<button type="button" data-mc="' + x[0] + '" aria-pressed="' + (x[0] === cat) + '" aria-label="' + x[2] + '" title="' + x[2] + '">' + x[1] + "</button>"; }).join("") + (s.mgr && tab === "ac" ? '<button type="button" data-ml aria-label="頻道管理' + (s.care ? "，" + s.care + " 則關懷通知" : "") + (s.rep ? "，" + s.rep + " 件檢舉待處理" : "") + '" title="頻道管理">🛡️' + (s.rep || s.care ? "<em>" + ((s.rep || 0) + (s.care || 0)) + "</em>" : "") + "</button>" : "") + "</div>" +
        (cat === "type" ? (s.muted ? "" : H.getP().chatRule ? '<div class="mdk-ph"><input class="mdk-rn ty" maxlength="' + TXT + '" enterkeyhint="send" autocomplete="off" placeholder="說點什麼（最多 60 字）" aria-label="輸入訊息"><button type="button" class="mdk-sb mdk-cf mdk-ts">送出</button></div>' :
          '<p class="mdk-cn">聊天公約：友善說話；不留電話、帳號等聯絡方式；被檢舉的訊息，管理人員會查看；看到求助的話，系統會通知管理人員來關心你。</p><div class="mdk-ph"><button type="button" class="mdk-cf" data-rule>我知道了，開始打字</button></div>') :
        '<div class="mdk-ph' + (off ? " off" : "") + '">' + ids.map(function (n) { return '<button type="button" data-mp="' + n + '"' + (s.muted ? " disabled" : "") + ">" + esc(C.text(n)) + "</button>"; }).join("") + "</div>");
    }
    if (f.__h !== h) { var o = f.querySelector(".mdk-ph"), sl = o && f.__c === cat ? o.scrollLeft : 0; f.innerHTML = h; f.__h = h; f.__c = cat; if (sl) f.querySelector(".mdk-ph").scrollLeft = sl; }
  }
  function setTab(t) { var p = H.getP(); tab = t; sel = null; adm = null; if (seen(p) && H.save) H.save(); refresh(); if (A()) { if (t === "ac") A().feed(); if (t === "fr") A().sync(); } }
  function open(t) {
    var p = H.getP(); isOpen = true; tip = -1; drawBuffs(); el.classList.add("open"); q(".mdk-panel").hidden = false; q(".mdk-line").setAttribute("aria-expanded", "true");
    if (typeof t !== "string" && st("ac").care) { setTab("ac"); openAdm("care"); q(".mdk-x").focus({ preventScroll: true }); return; }
    var ac = A() && A().signedIn(); setTab(typeof t === "string" ? t : unCh(p, "fr") ? "fr" : unCh(p, "ac") ? "ac" : unSys(p) ? "sys" : tab || (ac ? "ac" : "sys")); q(".mdk-list").scrollTop = 1e6; q(".mdk-x").focus({ preventScroll: true });
  }
  function close(focus) { if (!isOpen) return; isOpen = false; sel = null; adm = null; lift(); el.classList.remove("open"); q(".mdk-panel").hidden = true; q(".mdk-line").setAttribute("aria-expanded", "false"); if (H.save) H.save(); refresh(); if (focus) q(".mdk-line").focus({ preventScroll: true }); }
  function place(o) { if (!el) return; spot = o; el.style.left = o.left + "px"; if (!el.classList.contains("kb")) el.style.bottom = o.bottom + "px"; el.style.setProperty("--mdk-w", o.width + "px"); el.classList.toggle("off", !!o.portrait); }
  // ---- 3D 學院的聊天列（src/ui/worldChat.js）共用的資料與動作 ----
  function snap() {
    var p = H.getP(), C = A(), on = !!(C && C.signedIn()); if (!p) return null;
    ["ac", "fr"].forEach(function (t) { if (p[SEEN[t]] == null && st(t).on) p[SEEN[t]] = lastId(t); });
    return { on: on, ac: st("ac"), fr: st("fr"), un: { ac: on ? unCh(p, "ac") : 0, fr: on ? unCh(p, "fr") : 0 }, seen: { ac: p.chatSeen || 0, fr: p.mateSeen || 0 }, name: p.name || "", acad: on && st("ac").on ? H.acadName(st("ac").acad) : "學院", rule: !!p.chatRule };
  }
  function link(o) { game = o; if (A()) { A().sync(); A().feed(); } }
  function unlink(o) { if (game === o) { game = null; refresh(); } }
  function mark(t) { var p = H.getP(), id = lastId(t); if (id > (p[SEEN[t]] || 0)) { p[SEEN[t]] = id; if (H.save) H.save(); refresh(); } }
  function keep() { if (H.save) H.save(); }
  w.MFDock = { link: link, unlink: unlink, snap: snap, mark: mark, when: when, text: T, care: careCard,
    ids: function (c) { var x = A().CATS.filter(function (y) { return y[0] === c; })[0]; return x && x[3] || A().common(H.getP()); },
    phrase: function (t, n) { return (t === "fr" ? A().fsend(n) : A().send(n)).then(keep); },
    agree: function () { H.getP().chatRule = 1; keep(); },
    confirm: function (v) { return A().confirmName(v).then(function (n) { if (H.setName) H.setName(n); return n; }); },
    init: init, buffs: setBuffs, refresh: refresh, open: open, close: close, place: place, isOpen: function () { return isOpen; } };
})(window);
