/*!
 * MFDock — 主畫面左下角「訊息列」（2026-12-25）
 * 收合：上方增益小圖示（點了看說明）＋一行最新訊息與未讀數；點開：「學院」「夥伴」「系統」三個分頁。
 * 系統：玩家紀錄 p.log（由新到舊，plog 寫入），已讀位置 p.dockSeen（時間）。學院：chat/academyChat.js（MFAcad），已讀位置 p.chatSeen（訊息編號）。夥伴：同一個檔案的 mates()，已讀位置 p.mateSeen。
 * index.html：init({ getP, save, icon(l), openPet, toast, acadName(id), openMates, stats(p), log(p, 文字) })、buffs([{ico, short, text, pet}])、refresh()、place({left, bottom, width, portrait})
 */
(function (w) {
  "use strict";
  var d = w.document, H = {}, el = null, buffs = [], tip = -1, isOpen = false, lastK = null, lastP = null, MAX = 60;
  var tab = null, cat = "use", sel = null, cool = 0, drawn = "", mutes = null, blockAsk = false;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function q(s) { return el.querySelector(s); }
  function A() { return w.MFAcad || null; }
  function list(p) { return (p.log || []).slice(0, MAX); }
  function newest(p) { return p.log && p.log[0] ? p.log[0].t : ""; }
  function unSys(p) { var s = p.dockSeen || ""; return list(p).filter(function (l) { return l.t > s; }).length; }
  function st(t) { return A() ? (t === "fr" ? A().mates() : A().state()) : { msgs: [] }; }   // 頻道狀態：ac 學院、fr 夥伴
  var SEEN = { ac: "chatSeen", fr: "mateSeen" };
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
    d.addEventListener("pointerdown", function (e) { if (el.contains(e.target)) return; if (tip >= 0) { tip = -1; drawBuffs(); } if (isOpen) close(); }, true);
    d.addEventListener("keydown", function (e) { if (e.key === "Escape" && isOpen) close(true); });
    el.addEventListener("keydown", function (e) { e.stopPropagation(); if (e.key === "Escape") close(true); if (e.key === "Enter" && e.target.classList.contains("mdk-rn")) { e.preventDefault(); if (e.target.classList.contains("cf")) doConfirm(); else doMod("rename"); } });
    if (A()) A().init({ getP: H.getP, save: H.save, stats: H.stats, log: H.log, onChange: function () { refresh(); if (H.onSocial) H.onSocial(); }, isOpen: function (t) { return (isOpen && tab === t) || (t === "fr" && H.matesOpen && H.matesOpen()); },
      active: function () { return !d.body.classList.contains("mfc-lab-open") && w.getComputedStyle(el).visibility !== "hidden"; } });
    refresh();
  }
  function onClick(e) {
    e.stopPropagation(); var t = e.target.closest("button"); if (!t) return; var x = t.dataset;
    if (t.classList.contains("mdk-line")) return open();
    if (t.classList.contains("mdk-x")) return close(true);
    if (t.classList.contains("mdk-pet")) { tip = -1; drawBuffs(); if (H.openPet) H.openPet(); return; }
    if (x.b != null) { tip = tip === +x.b ? -1 : +x.b; drawBuffs(); return; }
    if (x.mt) return setTab(x.mt);
    if (x.mc) { cat = x.mc; sel = null; mutes = null; drawFoot(); if (drawn === "mutes") drawBody(H.getP(), true); return; }
    if (x.mp) return doSend(+x.mp);
    if (x.mm) { sel = sel === +x.mm ? null : +x.mm; blockAsk = false; drawBody(H.getP(), true); drawFoot(); return; }
    if (x.md) return doMod(x.md, +x.days || 0);
    if (t.classList.contains("mdk-cf")) return doConfirm();
    if (x.go === "mates") { close(); if (H.openMates) H.openMates(); return; }
    if (x.ma) return doMate(x.ma);
    if (x.ml != null) { sel = null; A().muted().then(function (r) { mutes = r || []; drawBody(H.getP(), true); }).catch(function (er) { say(er.message); }); return; }
    if (x.mu) { A().unmute(x.mu).then(function () { mutes = mutes.filter(function (m) { return m.g !== x.mu; }); say("已解除禁言。"); drawBody(H.getP(), true); }).catch(function (er) { say(er.message); }); return; }
  }
  function doConfirm() {
    var v = q(".mdk-rn.cf").value.trim(); if (!v) return say("請輸入名字");
    A().confirmName(v).then(function (n) { if (H.setName) H.setName(n); if (d.activeElement) d.activeElement.blur(); refresh(); say("好，同學會看到的名字是「" + n + "」。"); }).catch(function (e) { say(e.message); });
  }
  function doMate(a) {
    var m = st("ac").msgs.filter(function (y) { return y.id === sel; })[0]; if (!m) return;
    if (a === "block" && !blockAsk) { blockAsk = true; drawFoot(); return; }
    blockAsk = false; (a === "add" ? A().invite({ k: m.k }) : A().act(m.k, "block")).then(function () { sel = null; drawBody(H.getP(), true); drawFoot(); say(a === "add" ? "已送出夥伴邀請。" : "已封鎖「" + m.n + "」，可以到「夥伴」解除。"); }).catch(function (e) { say(e.message); });
  }
  function doSend(n) {
    if (Date.now() < cool) return say("慢慢來，5 秒後再說下一句");
    cool = Date.now() + 5200; drawFoot(); setTimeout(drawFoot, 5250); mutes = null;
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
    var l = list(p)[0], m = st("ac").msgs.concat(st("fr").msgs).sort(function (x, y) { return Date.parse(x.at) - Date.parse(y.at); }).pop(), n = unSys(p) + unCh(p, "ac") + unCh(p, "fr"), nw = q(".mdk-n"), line = q(".mdk-line"), key, txt;
    if (m && (!l || Date.parse(m.at) > Date.parse(l.t))) { key = "c" + m.id + m.at; txt = m.n + "：" + A().text(m.p); q(".mdk-last").innerHTML = '<b class="nm">' + esc(m.n) + "</b>" + esc(A().text(m.p)); }
    else { key = l ? "s" + l.t : ""; txt = l ? l.r : "還沒有消息，玩一場遊戲試試看！"; q(".mdk-last").textContent = txt; }
    nw.hidden = !n; nw.textContent = n > 99 ? "99+" : n;
    line.setAttribute("aria-label", "訊息" + (n ? "，" + n + " 則未讀" : "") + "，最新：" + txt);
    if (lastP === p && lastK !== null && key !== lastK && n) { line.classList.remove("pop"); void line.offsetWidth; line.classList.add("pop"); }
    lastP = p; lastK = key;
    if (isOpen) { drawTabs(p); drawBody(p); drawFoot(); }
  }
  function drawTabs(p) {
    var s = st("ac"), nm = s.on ? H.acadName(s.acad) : "學院";
    [["ac", "🏫 " + nm, unCh(p, "ac")], ["fr", "👥 夥伴", unCh(p, "fr") + (st("fr").inbox || []).length], ["sys", "🔔 系統", unSys(p)]].forEach(function (x) { var b = q('[data-mt="' + x[0] + '"]'); b.setAttribute("aria-selected", tab === x[0]); b.innerHTML = esc(x[1]) + (x[2] ? "<em>" + (x[2] > 99 ? "99+" : x[2]) + "</em>" : ""); });
  }
  function drawBody(p, force) {
    var box = q(".mdk-list"), note = q(".mdk-note"), end = box.scrollHeight - box.scrollTop - box.clientHeight < 40, h, h0 = "", nt = "";   // 新的在最下面，和聊天一樣
    if (tab === "sys") {
      var a = list(p).slice().reverse();
      h = a.length ? a.map(function (l) { return '<div class="mdk-m"><i aria-hidden="true">' + H.icon(l) + "</i><p>" + esc(l.r) + gain(l) + "</p><time>" + when(l.t) + "</time></div>"; }).join("") : '<p class="mdk-none">還沒有消息。玩遊戲、簽到、完成任務，都會記在這裡。</p>';
    } else {
      var C = A(), s = st(tab);
      if (!C || !C.signedIn()) h = '<p class="mdk-none">登入學員帳號後，就能和同學院的同學聊天。<br>到右上角「設定」→「遊戲登出/登入」。</p>';
      else if (mutes) h = '<div class="mdk-mh"><b>禁言名單</b><button type="button" class="mdk-sb" data-mc="use">返回頻道</button></div>' + (mutes.length ? mutes.map(function (m) { return '<div class="mdk-m"><p>' + esc(m.n) + "<small>到 " + when(m.until) + '</small></p><button type="button" class="mdk-sb" data-mu="' + esc(m.g) + '">解除</button></div>'; }).join("") : '<p class="mdk-none">目前沒有人被禁言。</p>');
      else if (!s.on) h = '<p class="mdk-none">' + esc(s.err || "正在連線…") + "</p>";
      else {
        nt = s.muted ? "你被禁言到 " + when(s.muted) + "，暫時只能看不能發言。" : s.err ? s.err : s.next ? "每 7 天只能換一次學院，" + when(s.next) + " 之後會換到" + H.acadName(p.academy) + "。" : "";
        if (tab === "fr" && s.inbox.length) h0 = '<div class="mdk-mh"><span>有 ' + s.inbox.length + ' 個夥伴邀請</span><button type="button" class="mdk-sb" data-go="mates">去看看</button></div>';
        if (tab === "fr" && !s.friends.length) h = h0 + '<p class="mdk-none">還沒有夥伴。用遊戲 ID 邀請同學，<br>或在學院頻道點訊息旁的 ⋯ 加夥伴。<br><button type="button" class="mdk-sb" data-go="mates">去加夥伴</button></p>';
        else h = h0 + (s.msgs.length ? s.msgs.map(function (m) { var gm = tab === "ac" && (s.gm || (!m.me && s.ok)) ? '<button type="button" class="mdk-dot" data-mm="' + m.id + '" aria-label="管理 ' + esc(m.n) + ' 的訊息" aria-expanded="' + (sel === m.id) + '">⋯</button>' : "";
          return '<div class="mdk-m' + (m.me ? " me" : "") + (sel === m.id ? " sel" : "") + '"><p><b class="nm">' + esc(m.n) + "</b>" + esc(C.text(m.p)) + "</p><time>" + when(m.at) + "</time>" + gm + "</div>"; }).join("") : '<p class="mdk-none">這裡還很安靜，跟' + (tab === "fr" ? "夥伴" : "同學") + '打聲招呼吧！</p>');
      }
    }
    note.hidden = !nt; note.textContent = nt;
    var k = tab + "|" + h; if (!force && k === drawn) return;
    var same = drawn.slice(0, 3) === k.slice(0, 3); drawn = mutes ? "mutes" : k; box.innerHTML = h;
    if (!mutes && (end || !same)) box.scrollTop = box.scrollHeight;
  }
  function drawFoot() {
    var f = q(".mdk-foot"), C = A(), s = st(tab === "fr" ? "fr" : "ac"), show = tab !== "sys" && C && C.signedIn() && s.on && !mutes && (tab === "ac" || s.friends.length > 0); f.hidden = !show; if (!show) return;
    var ae = d.activeElement; if (f.contains(ae) && ae.classList.contains("mdk-rn") && (sel != null || !s.ok)) return;   // 正在輸入名字，不要重畫
    var h, cur = sel != null && tab === "ac" ? s.msgs.filter(function (m) { return m.id === sel; })[0] : null;
    if (!s.ok) h = '<p class="mdk-cn">先確認別人會看到的名字。建議用暱稱，不要用真實姓名。</p><div class="mdk-ph"><input class="mdk-rn cf" maxlength="16" value="' + esc(s.name && s.name !== "同學" ? s.name : H.getP().name) + '" aria-label="別人會看到的名字"><button type="button" class="mdk-sb mdk-cf">確認</button></div>';
    else if (cur) h = '<div class="mdk-ph">' + (cur.me ? "" : (C.mates().friends.some(function (x) { return x.k === cur.k; }) ? "" : '<button type="button" data-ma="add">＋加夥伴</button>') + '<button type="button" data-ma="block">' + (blockAsk ? "再按一次確定封鎖" : "封鎖") + "</button>") +
      (s.gm ? '<button type="button" data-md="del">刪除訊息</button>' + (cur.me ? "" : '<button type="button" data-md="mute" data-days="1">禁言 1 天</button><button type="button" data-md="mute" data-days="7">禁言 7 天</button><button type="button" data-md="mute" data-days="3650">永久禁言</button>') : "") + "</div>" +
      (s.gm ? '<div class="mdk-ph"><input class="mdk-rn" maxlength="16" placeholder="改成新的名字" aria-label="新的名字"><button type="button" class="mdk-sb" data-md="rename">改名</button></div>' : "");
    else {
      var c = C.CATS.filter(function (x) { return x[0] === cat; })[0], ids = c[3] || C.common(H.getP()), off = s.muted || Date.now() < cool;
      h = '<div class="mdk-cat">' + C.CATS.map(function (x) { return '<button type="button" data-mc="' + x[0] + '" aria-pressed="' + (x[0] === cat) + '" aria-label="' + x[2] + '" title="' + x[2] + '">' + x[1] + "</button>"; }).join("") + (s.gm && tab === "ac" ? '<button type="button" data-ml aria-label="禁言名單" title="禁言名單">🛡️</button>' : "") + "</div>" +
        '<div class="mdk-ph' + (off ? " off" : "") + '">' + ids.map(function (n) { return '<button type="button" data-mp="' + n + '"' + (s.muted ? " disabled" : "") + ">" + esc(C.text(n)) + "</button>"; }).join("") + "</div>";
    }
    if (f.__h !== h) { var o = f.querySelector(".mdk-ph"), sl = o && f.__c === cat ? o.scrollLeft : 0; f.innerHTML = h; f.__h = h; f.__c = cat; if (sl) f.querySelector(".mdk-ph").scrollLeft = sl; }
  }
  function setTab(t) { var p = H.getP(); tab = t; sel = null; mutes = null; if (seen(p) && H.save) H.save(); refresh(); if (A()) { if (t === "ac") A().feed(); if (t === "fr") A().sync(); } }
  function open(t) {
    var p = H.getP(); isOpen = true; tip = -1; drawBuffs(); el.classList.add("open"); q(".mdk-panel").hidden = false; q(".mdk-line").setAttribute("aria-expanded", "true");
    var ac = A() && A().signedIn(); setTab(typeof t === "string" ? t : unCh(p, "fr") ? "fr" : unCh(p, "ac") ? "ac" : unSys(p) ? "sys" : tab || (ac ? "ac" : "sys")); q(".mdk-list").scrollTop = 1e6; q(".mdk-x").focus({ preventScroll: true });
  }
  function close(focus) { if (!isOpen) return; isOpen = false; sel = null; mutes = null; el.classList.remove("open"); q(".mdk-panel").hidden = true; q(".mdk-line").setAttribute("aria-expanded", "false"); if (H.save) H.save(); refresh(); if (focus) q(".mdk-line").focus({ preventScroll: true }); }
  function place(o) { if (!el) return; el.style.left = o.left + "px"; el.style.bottom = o.bottom + "px"; el.style.setProperty("--mdk-w", o.width + "px"); el.classList.toggle("off", !!o.portrait); }
  w.MFDock = { init: init, buffs: setBuffs, refresh: refresh, open: open, close: close, place: place, isOpen: function () { return isOpen; } };
})(window);
