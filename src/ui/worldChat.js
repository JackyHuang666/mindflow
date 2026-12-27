/* ============================================================================
 * worldChat.js — 3D 學院的聊天列（2026-12-27，聊天功能接進 3D 學院第 1 步）
 *   · 訊息、已讀、快捷語、打字權限、檢舉、求助關懷都用主畫面那一套（window.parent.MFDock，chat/msgDock.js、academyChat.js），這裡只有外觀，不另外連雲端。
 *   · 平常只有搖桿旁的小圖示；夥伴傳來新訊息時展開一行，5 秒後收回；學院頻道只算未讀數。管理者有關懷通知時持續顯示。
 *   · 位置：觸控＝搖桿和技能鈕之間的底邊（量實際位置，跟著操作設定的大小、左右手）；電腦＝左下角。
 *   · 打開時角色照樣能走動、放技能。電腦：Enter 打開、Esc 收起、1～8 選快捷語（打開時才攔）。
 *   · 頻道管理（處理檢舉、關懷、開放打字）留在主畫面。練習場不載入。
 * 載入順序：gameBridge.js 之後；樣式 worldChat.css，關懷卡片用 chat/msgDock.css。
 * ========================================================================== */
(function (w) {
  "use strict";
  var d = w.document, html = d.documentElement, D = null, AC = null;
  try { if (w.parent !== w && w.parent.MFDock && w.parent.MFDock.link) { D = w.parent.MFDock; AC = w.parent.MFAcad; } } catch (e) {}
  if (!D || !AC) return;                                       // 單獨開啟這一頁：沒有聊天
  var open = false, tab = "fr", cat = "use", pick = false, hist = false, sel = null, ask = "", note = "", noteT = 0, showT = 0, cool = 0, last = {}, S = null, busy = false, draft = "", newN = 0;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function pc() { return !html.classList.contains("mfs-lolm"); }
  var el = d.createElement("div"); el.className = "wch off"; el.setAttribute("data-mfc-pass", "");
  el.innerHTML = '<button type="button" class="wch-line" aria-expanded="false" aria-label="聊天"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.1A8 8 0 1 1 20 12z"/></svg><span class="wch-t" aria-live="polite"></span><em hidden></em></button>' +
    '<section class="wch-pan" role="dialog" aria-label="聊天" hidden><div class="wch-list" data-mfc-scroll hidden></div><div class="wch-top"></div><div class="wch-foot"></div></section>';
  d.body.appendChild(el);
  function q(s) { return el.querySelector(s); }
  function put(e, h) { if (e.__h !== h) { e.innerHTML = h; e.__h = h; return true; } }
  function typingNow() { var a = d.activeElement; return a && a.tagName === "INPUT" && el.contains(a); }

  /* ---------- 位置 ---------- */
  function place() {
    var st = el.style, W = w.innerWidth, H = w.innerHeight, fu = parseFloat(w.getComputedStyle(html).getPropertyValue("--fu")) || 1, L, R, rt = false, p = pc();
    el.classList.toggle("pc", p); if (typingNow() && lift()) return;
    if (p) { L = 10; R = L + 350 * fu; }
    else {
      var j = d.querySelector(".mfc-joy"), jr = j && j.getBoundingClientRect(), bl = 1e9, br = -1e9; if (!jr || !jr.width) return;
      rt = html.classList.contains("mfc-lefty");
      d.querySelectorAll(".mfc-actions .mfc-btn").forEach(function (b) { var r = b.getBoundingClientRect(); if (r.width && r.bottom > H - 84 * fu) { bl = Math.min(bl, r.left); br = Math.max(br, r.right); } });
      L = rt ? (br > 0 ? br + 8 : W * .4) : jr.right + 10; R = rt ? jr.left - 10 : (bl < 1e9 ? bl - 8 : W * .6);
      if (R - L < 236) { if (rt) L = Math.max(6, R - 236); else R = Math.min(W - 6, L + 236); }          // 按鈕放得很大時至少留這麼寬
      if (R - L > 480 * fu) { if (rt) L = R - 480 * fu; else R = L + 480 * fu; }
    }
    st.left = Math.round(L) + "px"; st.width = Math.round(R - L) + "px"; st.bottom = "6px"; el.classList.toggle("rt", rt);
    var ov = d.querySelector(".mfs-bar"); if (p && ov) { var o = ov.getBoundingClientRect(); if (o.width && R > o.left - 8 && o.bottom > H - 60) st.bottom = Math.round(H - o.top + 6) + "px"; }   // 視窗太窄：排到技能列上面
  }
  function lift() {                                            // 手機鍵盤打開：移到鍵盤上方（內嵌頁讀不到鍵盤高度，用主畫面的）
    var vv = w.parent.visualViewport, k = vv ? w.parent.innerHeight - vv.height - vv.offsetTop : 0; if (k < 80) return false;
    el.style.bottom = Math.round(k + 4) + "px"; return true;
  }

  /* ---------- 畫面 ---------- */
  function row(m, t) { return '<b class="' + (m.me ? "me" : t) + '">' + esc(m.n) + "</b>" + esc(D.text(m)); }
  function say(t) { note = t; w.clearTimeout(noteT); noteT = w.setTimeout(function () { note = ""; draw(); }, 3200); draw(); }
  function show(h, care) {
    var l = q(".wch-line"); put(q(".wch-t"), h); l.classList.add("on"); l.classList.toggle("care", !!care); w.clearTimeout(showT);
    if (!care) showT = w.setTimeout(function () { l.classList.remove("on"); }, 5000);
  }
  function change() {
    try { S = D.snap(); } catch (e) { return; } if (!S) return;
    ["fr", "ac"].forEach(function (t) {
      var m = S[t].msgs || [], x = m[m.length - 1], id = x ? x.id : 0;
      if (!S[t].on) return; if (last[t] == null) { last[t] = id; return; }
      if (id > last[t]) { if (open && tab === t && !x.me && !seenAll()) newN++; if (t === "fr" && !x.me && !(open && tab === "fr")) show('<b class="fr">夥伴 ' + esc(x.n) + "</b>" + esc(D.text(x))); last[t] = id; }
    });
    var l = q(".wch-line"), c = S.on && S.ac.care || 0;
    if (c) show("有 " + c + " 則關懷通知，請回主畫面處理", true); else if (l.classList.contains("care")) l.classList.remove("care", "on");
    if (open) D.mark(tab); draw();
  }
  function seenAll() { return !q(".wch-list").hidden; }
  function draw() {
    if (!S) return; var n = S.on ? S.un.fr + S.un.ac : 0, e = q(".wch-line em"); e.hidden = !n; e.textContent = n > 99 ? "99+" : n;
    q(".wch-line").setAttribute("aria-label", "聊天" + (n ? "，" + n + " 則未讀" : ""));
    if (!open) return;
    var s = S[tab], ms = s.msgs || [], m = ms[ms.length - 1], full = hist || pc(), nof = tab === "fr" && s.on && !s.friends.length, h,
      empty = !S.on ? "登入學員帳號後就能聊天" : !s.on ? s.err || "正在連線…" : nof ? "還沒有夥伴，到主畫面「夥伴」邀請" : "跟大家打聲招呼吧！";
    var ln = note ? esc(note) : full ? "" : m && S.on && !nof ? row(m, tab) : esc(empty);
    put(q(".wch-top"), [["fr", "夥伴"], ["ac", "學院"]].map(function (x) { var u = x[0] === tab ? 0 : S.un[x[0]]; return '<button type="button" data-t="' + x[0] + '" aria-selected="' + (tab === x[0]) + '">' + x[1] + (u ? "<em>" + (u > 99 ? "99+" : u) + "</em>" : "") + "</button>"; }).join("") +
      '<button type="button" class="wch-m" data-h aria-label="' + (full ? "目前的訊息" : "看前面的訊息") + '">' + ln + "</button>" + (pc() || !ms.length || nof ? "" : '<button type="button" data-h aria-label="' + (hist ? "收起訊息" : "看前面的訊息") + '">' + (hist ? "▾" : "▴") + (!hist && newN > 1 ? "<em>" + (newN > 99 ? "99+" : newN) + "</em>" : "") + "</button>") + '<button type="button" data-x aria-label="收起">✕</button>');
    var box = q(".wch-list"), end = box.hidden || box.scrollHeight - box.scrollTop - box.clientHeight < 30; box.hidden = !full;
    if (full) {
      h = S.on && ms.length && !nof ? ms.map(function (x) { return '<div class="wch-r' + (sel === x.id ? " sel" : "") + '"><p>' + row(x, tab) + "</p><time>" + D.when(x.at) + "</time>" + (!x.me && s.ok ? '<button type="button" data-m="' + x.id + '" aria-label="' + esc(x.n) + ' 的訊息選項" aria-expanded="' + (sel === x.id) + '">⋯</button>' : "") + "</div>"; }).join("") : '<p class="wch-no">' + esc(empty) + "</p>";
      if ((put(box, h) && end) || end) box.scrollTop = 1e6;
    }
    foot(s, nof);
    place();
  }
  function foot(s, nof) {
    var f = q(".wch-foot"), h = ""; f.hidden = !S.on || !s.on || nof; if (f.hidden) return; if (typingNow() && f.__k === (s.ok ? "ty" + tab : "cf")) return;   // 正在輸入，不要重畫
    var cur = sel != null && (s.msgs || []).filter(function (x) { return x.id === sel; })[0], B = function (a, t, c) { return '<button type="button" ' + a + (c ? ' class="' + c + '"' : "") + ">" + t + "</button>"; }; f.__k = "";
    if (!s.ok) { f.__k = "cf"; h = '<p class="wch-c">先確認別人會看到的名字，建議用暱稱，不要用真實姓名。</p><div class="wch-q"><input class="cf" maxlength="16" aria-label="別人會看到的名字" value="' + esc(s.name && s.name !== "同學" ? s.name : S.name) + '">' + B("data-cf", "確認", "go") + "</div>"; }
    else if (cur) h = '<div class="wch-q"><div class="wch-ph" data-mfc-scroll>' + (S.fr.friends.some(function (x) { return x.k === cur.k; }) ? "" : B('data-a="add"', "＋加夥伴")) + B('data-a="rep"', ask === "rep" ? "再按一次確定檢舉" : "檢舉") + B('data-a="block"', ask === "block" ? "再按一次確定封鎖" : "封鎖") + B("data-m=\"" + cur.id + '"', "返回") + "</div></div>";
    else if (s.muted) h = '<p class="wch-c">你被禁言到 ' + D.when(s.muted) + "，暫時只能看不能發言。</p>";
    else {
      if (cat === "type" && !s.type) cat = "use";
      var cs = AC.CATS, ty = cat === "type", ic = ty ? "⌨️" : cs.filter(function (x) { return x[0] === cat; })[0][1];
      h = '<div class="wch-q' + (Date.now() < cool && !pick && !ty ? " cool" : "") + '">' + B('data-k aria-label="換一類快捷語" aria-expanded="' + pick + '"', ic + " " + (pick ? "▴" : "▾"));
      if (pick) h += '<div class="wch-ph" data-mfc-scroll>' + (s.type ? [["type", "⌨️", "打字"]] : []).concat(cs).map(function (x) { return B('data-c="' + x[0] + '" aria-pressed="' + (x[0] === cat) + '"', x[1] + " " + x[2]); }).join("") + "</div>";
      else if (ty && !S.rule) h = '<p class="wch-c">聊天公約：友善說話；不留電話、帳號等聯絡方式；被檢舉的訊息，管理人員會查看；看到求助的話，系統會通知管理人員來關心你。</p><div class="wch-q">' + B("data-k", ic + " ▾") + B("data-rule", "我知道了，開始打字", "go");
      else if (ty) { f.__k = "ty" + tab; h += '<input class="ty" maxlength="60" enterkeyhint="send" autocomplete="off" placeholder="說點什麼（最多 60 字）" aria-label="輸入訊息">' + B("data-ts", "送出", "go"); }
      else h += '<div class="wch-ph" data-mfc-scroll>' + D.ids(cat).map(function (n, i) { return B('data-p="' + n + '"', (pc() ? (i + 1) + ". " : "") + esc(AC.text(n))); }).join("") + "</div>";
      h += "</div>";
    }
    if (put(f, h) && f.__k.slice(0, 2) === "ty" && draft) q(".ty").value = draft;
  }

  /* ---------- 動作 ---------- */
  function toggle(v) {
    if (v === open) return; if (v && el.offsetParent === null && w.getComputedStyle(el).display === "none") return; open = v; sel = null; pick = hist = false; ask = "";
    if (typingNow()) d.activeElement.blur();
    q(".wch-line").hidden = v; q(".wch-pan").hidden = !v; q(".wch-line").setAttribute("aria-expanded", v);
    if (v) { S = D.snap(); if (S) go(S.un.fr ? "fr" : S.un.ac ? "ac" : S.on && S.fr.on && !S.fr.friends.length ? "ac" : tab); } else { q(".wch-line").classList.contains("care") || q(".wch-line").classList.remove("on"); draw(); place(); w.focus(); }
  }
  function go(t) { tab = t; sel = null; ask = ""; newN = S.un[t]; D.mark(t); if (S.on) (t === "fr" ? AC.sync : AC.feed)(); S = D.snap(); q(".wch-list").hidden = true; draw(); }
  function fail(e) { say(/fetch|network|HTTP/i.test(e.message) ? "沒有成功，請檢查網路後再試一次" : e.message); }
  function phrase(n) {
    if (Date.now() < cool) return say("慢慢來，5 秒後再說下一句"); cool = Date.now() + 5200; w.setTimeout(draw, 5250); draw();
    D.phrase(tab, n).then(function () { newN = 0; }).catch(function (e) { cool = 0; fail(e); });
  }
  function send() {
    var i = q(".ty"), v = i && i.value.trim(); if (!i) return; if (busy) return say("上一句還在送出，請稍等一下再按"); if (!v) return pc() ? toggle(false) : null; busy = true;
    AC.say(tab, v).then(function (care) { var j = q(".ty"); if (draft.trim() === v) { draft = ""; if (j) j.value = ""; } if (care) { toggle(false); D.care(d, function () { w.focus(); }); } }).catch(fail).then(function () { busy = false; });
  }
  function focusTy() { var i = q(".ty"); if (i) { i.focus({ preventScroll: true }); w.setTimeout(place, 60); } }
  function confirm() { var v = q(".cf").value.trim(); if (!v) return say("請輸入名字"); D.confirm(v).then(function (n) { if (d.activeElement) d.activeElement.blur(); q(".wch-foot").__k = ""; change(); say("好，別人會看到的名字是「" + n + "」"); }).catch(fail); }
  function mate(a) {
    var ch = tab, m = S[ch].msgs.filter(function (x) { return x.id === sel; })[0]; if (!m) return; if (a !== "add" && ask !== a) { ask = a; return draw(); }
    ask = ""; (a === "add" ? AC.invite({ k: m.k }) : a === "rep" ? AC.report(ch, m.id) : AC.act(m.k, "block")).then(function () { sel = null; change(); say(a === "add" ? "已送出邀請" : a === "rep" ? "已送出檢舉，管理者會查看" : "已封鎖，不會再看到他的訊息"); }).catch(fail);
  }
  el.addEventListener("click", function (e) {
    var b = e.target.closest("button"), x = b && b.dataset; if (!b) return; e.stopPropagation();
    if (b.classList.contains("wch-line")) return toggle(true);
    if (x.x != null) return toggle(false);
    if (x.t) return go(x.t);
    if (x.h != null) { if (pc() || nomsg()) return; hist = !hist; newN = 0; sel = null; return draw(); }
    if (x.k != null) { pick = !pick; if (typingNow()) d.activeElement.blur(); return draw(); }
    if (x.c) { cat = x.c; pick = false; draw(); if (cat === "type") focusTy(); return; }
    if (x.rule != null) { D.agree(); S = D.snap(); draw(); return focusTy(); }
    if (x.p) return phrase(+x.p);
    if (x.ts != null) return send();
    if (x.cf != null) return confirm();
    if (x.m) { sel = sel === +x.m ? null : +x.m; ask = ""; return draw(); }
    if (x.a) return mate(x.a);
  });
  function nomsg() { return !S || !(S[tab].msgs || []).length; }
  el.addEventListener("mousedown", function (e) { if (e.target.tagName !== "INPUT") e.preventDefault(); });          // 按鈕不搶焦點，按完空白鍵仍是跳躍
  ["pointerdown", "wheel", "touchstart"].forEach(function (n) { el.addEventListener(n, function (e) { e.stopPropagation(); }, { passive: true }); });
  el.addEventListener("input", function (e) { if (e.target.classList.contains("ty")) draft = e.target.value; });
  el.addEventListener("focusin", function () { w.setTimeout(place, 60); w.setTimeout(place, 400); }); el.addEventListener("focusout", function () { w.setTimeout(place, 120); });
  w.addEventListener("keydown", function (e) {
    var a = d.activeElement, inp = a && /INPUT|TEXTAREA|SELECT/.test(a.tagName), mine = inp && el.contains(a), W = w.__world, k = e.key;
    if (e.__mfs || !e.isTrusted) return;                                                                             // gameBridge 把 QWER、ASDF 轉送成數字鍵，不是玩家按的數字
    if (e.isComposing || e.keyCode === 229) { if (mine) e.stopImmediatePropagation(); return; }                        // 注音選字中
    if (mine) { e.stopImmediatePropagation(); if (k === "Enter") { e.preventDefault(); if (a.classList.contains("cf")) confirm(); else send(); } else if (k === "Escape") { e.preventDefault(); toggle(false); } return; }
    if (inp || e.ctrlKey || e.metaKey || e.altKey || d.querySelector(".mdk-care") || !W || !W.ready || pc() === false) return;
    if (k === "Enter" && !e.repeat && (open || W.input.enabled !== false)) { if (a && a !== d.body && /BUTTON|A/.test(a.tagName) && !el.contains(a)) a.blur(); e.preventDefault(); e.stopImmediatePropagation(); toggle(!open); if (open && cat === "type") focusTy(); return; }
    if (!open || W.input.enabled === false) return;
    if (k === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); return toggle(false); }
    var m = /^(?:Digit|Numpad)([1-8])$/.exec(e.code), b = m && el.querySelectorAll("[data-p]")[m[1] - 1]; if (m) { e.preventDefault(); e.stopImmediatePropagation(); if (b && !e.repeat) phrase(+b.dataset.p); }
  }, true);

  /* ---------- 接上主畫面 ---------- */
  var me = { isOpen: function (t) { return open && tab === t; }, change: function () { try { change(); } catch (e) { w.console.warn("[worldChat]", e); } } };
  D.link(me); w.addEventListener("pagehide", function () { D.unlink(me); });
  var vv = w.parent.visualViewport; function vp() { if (typingNow()) place(); } if (vv) { vv.addEventListener("resize", vp); w.addEventListener("pagehide", function () { vv.removeEventListener("resize", vp); }); }
  var sig = ""; w.setInterval(function () {                    // 版面改變（轉向、操作設定、換技能書）時重新定位；背包等視窗打開時收起
    var W = w.__world, off = !W || !W.ready || (W.input.enabled === false && !open); el.classList.toggle("off", off); if (off) return;
    var j = d.querySelector(".mfc-joy"), a = d.querySelector(".mfc-actions"), r = j && j.getBoundingClientRect(), s = a && a.getBoundingClientRect(), k = [w.innerWidth, w.innerHeight, html.className, r && r.left + r.width, s && s.left + s.width].join();
    if (k !== sig) { sig = k; place(); if (open) draw(); }
  }, 400);
  change();
  w.MFWorldChat = { open: function () { toggle(true); }, close: function () { toggle(false); }, isOpen: function () { return open; } };
})(window);
