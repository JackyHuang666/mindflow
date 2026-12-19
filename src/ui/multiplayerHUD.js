/* ============================================================================
 * multiplayerHUD.js — UI 殼層：多人 HUD（隊友、信號 Ping、聊天）原生 JS
 *   var mp = MFUI.mountMultiplayerHUD({ store, hud, self: { name, element },
 *              screenToWorld(cx, cy), worldToScreen(x, z),   // 場景座標換算（由遊戲提供）
 *              onPing(ping), onChat(msg) })                   // 送出時呼叫（之後接連線）
 *   mp.setRemotes(list) / mp.receivePing(ping) / mp.receiveChat(msg)  // 收到別人的資料
 *
 *   隊友：小地圖上顯示頭像（五元素外框色），畫面左側列出頭像、名字、狀態、所在區域
 *   信號：電腦 Alt＋左鍵（畫面或小地圖）；按住拖向方向選類型，直接點＝注意這裡
 *         手機 長按小地圖 0.45 秒出現輪盤，拖向方向放開
 *         上＝集合、右＝正在路上、左＝注意這裡、下＝慶祝；5 秒內最多 3 次
 *   聊天：電腦 Enter 開啟輸入、Enter 送出、Esc 取消；手機 💬 鈕（快捷短句＋輸入）
 * ========================================================================== */
(function (w) {
  "use strict";
  var MFUI = w.MFUI = w.MFUI || {}, d = w.document;

  /**
   * @typedef {"gather"|"onMyWay"|"lookHere"|"celebrate"} PingType
   * @typedef {{ id: string, name: string, avatarUrl: string, elementColor: string, regionId: string,
   *             position: { x: number, z: number }, mode: "EXPLORE"|"MENTOR_INSPECT"|"MINIGAME"|"ZEN_MODE" }} RemotePlayerHUD
   * @typedef {{ id: string, senderName: string, text: string, timestamp: number }} ChatMessageHUD
   * @typedef {{ id: string, type: PingType, x: number, z: number, by: string, color: string, t: number }} PingHUD
   */
  var PING = {
    gather:    { icon: "🚩", zh: "集合",     color: "#7fd3ff", dir: "up" },
    onMyWay:   { icon: "🏃", zh: "正在路上", color: "#7dffb2", dir: "right" },
    lookHere:  { icon: "👁️", zh: "注意這裡", color: "#ffd36b", dir: "left" },
    celebrate: { icon: "🎉", zh: "慶祝",     color: "#ff9ad5", dir: "down" }
  };
  var MODE = { EXPLORE: ["🧭", "探索"], MENTOR_INSPECT: ["🧙", "導師檢視"], MINIGAME: ["🎮", "小遊戲"], ZEN_MODE: ["🍃", "純淨模式"] };
  var QUICK = ["集合！", "我在路上", "好的", "謝謝！", "一起去世界樹", "等我一下"];
  var PING_LIFE = 4000, PING_MAX = 3, PING_WIN = 5000, CHAT_FADE = 8000;

  function el(tag, cls, html) { var e = d.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function uid() { return Math.random().toString(36).slice(2, 10); }
  function areaName(id) { var a = MFUI.MOCK.MAP.areas.filter(function (x) { return x.id === id; })[0]; return a ? a.name : "學院空域"; }

  function mountMultiplayerHUD(o) {
    var store = o.store, hud = o.hud, root = hud.root, CFG = MFUI.STATE_CONFIG, self = o.self || { name: "我" };
    function cfg() { return CFG[store.get().ui]; }
    var imgs = {};
    function img(url) { if (!url) return null; if (!imgs[url]) { imgs[url] = new Image(); imgs[url].onload = function () { hud.minimap.redraw(); }; imgs[url].src = url; } return imgs[url].complete && imgs[url].naturalWidth ? imgs[url] : null; }

    /* ---------- 隊友頭像列 ---------- */
    var team = el("div", "mfs-team"); root.appendChild(team);
    var chatBtn = el("button", "mfs-auto mfs-chatbtn", "💬"); chatBtn.type = "button"; chatBtn.title = "聊天（Enter）";
    function renderTeam(s) {
      var html = s.remotes.map(function (r) {
        var m = MODE[r.mode] || MODE.EXPLORE, face = r.avatarUrl ? '<img src="' + esc(r.avatarUrl) + '" alt="">' : "<span>" + esc(r.name.slice(-1)) + "</span>";
        return '<div class="mfs-auto mfs-mate" title="' + esc(r.name + "・" + m[1] + "・" + areaName(r.regionId)) + '" style="--c:' + esc(r.elementColor) + '">' +
          '<i class="mfs-mface">' + face + '<em class="mfs-mmode">' + m[0] + "</em></i>" +
          '<div class="mfs-minfo"><b>' + esc(r.name) + "</b><small>" + m[1] + "・" + esc(areaName(r.regionId)) + "</small></div></div>";
      }).join("");
      team.innerHTML = html; team.appendChild(chatBtn);
    }

    /* ---------- 小地圖：隊友＋信號 ---------- */
    hud.minimap.addLayer(function (g, toMM, s) {
      var now = w.performance.now();
      s.remotes.forEach(function (r) {
        var q = toMM(r.position.x, r.position.z), R = 7, im = img(r.avatarUrl);
        g.save(); g.beginPath(); g.arc(q[0], q[1], R, 0, Math.PI * 2); g.closePath();
        g.fillStyle = "#0b1322"; g.fill();
        if (im) { g.clip(); g.drawImage(im, q[0] - R, q[1] - R, R * 2, R * 2); }
        else { g.fillStyle = "#fff"; g.font = "700 9px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(r.name.slice(-1), q[0], q[1] + 0.5); }
        g.restore();
        g.strokeStyle = r.elementColor; g.lineWidth = 2.2; g.beginPath(); g.arc(q[0], q[1], R, 0, Math.PI * 2); g.stroke();
        if (r.mode === "MINIGAME") { g.globalAlpha = 0.6; g.fillStyle = "#000"; g.beginPath(); g.arc(q[0], q[1], R, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; }
      });
      s.pings.forEach(function (p) {
        var q = toMM(p.x, p.z), k = (now - p.t) / PING_LIFE; if (k > 1) return;
        var pulse = (now - p.t) % 900 / 900;
        g.strokeStyle = p.color; g.globalAlpha = (1 - pulse) * (1 - k * 0.5); g.lineWidth = 2;
        g.beginPath(); g.arc(q[0], q[1], 5 + pulse * 12, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
        g.font = "13px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(PING[p.type].icon, q[0], q[1]);
      });
    });

    /* ---------- 信號：畫面上的標記 ---------- */
    var marks = el("div", "mfs-pmarks"); root.insertBefore(marks, root.firstChild);   // 放最底層：標記不蓋住 HUD
    var markEls = {}, pingRaf = 0, sent = [];
    function pingLoop() {
      var s = store.get(), now = w.performance.now(), alive = s.pings.filter(function (p) { return now - p.t < PING_LIFE; });
      if (alive.length !== s.pings.length) store.set({ pings: alive });
      Object.keys(markEls).forEach(function (id) { if (!alive.some(function (p) { return p.id === id; })) { markEls[id].remove(); delete markEls[id]; } });
      alive.forEach(function (p) {
        var m = markEls[p.id];
        if (!m) { m = markEls[p.id] = el("div", "mfs-pmark", "<i>" + PING[p.type].icon + "</i><b>" + esc(p.by) + "・" + PING[p.type].zh + "</b>"); m.style.setProperty("--c", p.color); marks.appendChild(m); }
        var sp = o.worldToScreen ? o.worldToScreen(p.x, p.z) : null;
        if (sp) { m.style.transform = "translate(" + sp[0] + "px," + sp[1] + "px)"; m.style.opacity = String(Math.min(1, (PING_LIFE - (now - p.t)) / 600)); }
        else m.style.display = "none";
      });
      hud.minimap.redraw();
      pingRaf = alive.length ? w.requestAnimationFrame(pingLoop) : 0;
    }
    function addPing(p) {
      store.set({ pings: store.get().pings.concat([p]) });
      if (!pingRaf) pingRaf = w.requestAnimationFrame(pingLoop);
    }
    function sendPing(type, x, z) {
      if (!cfg().ping) return false;
      var now = w.performance.now(); sent = sent.filter(function (t) { return now - t < PING_WIN; });
      if (sent.length >= PING_MAX) { sysLine("信號太頻繁，請稍等一下"); return false; }
      sent.push(now);
      var p = { id: uid(), type: type, x: x, z: z, by: self.name, color: PING[type].color, t: now };
      addPing(p); sysLine(self.name + "：" + PING[type].icon + " " + PING[type].zh);
      if (o.onPing) o.onPing(p);
      return true;
    }

    /* ---------- 信號輪盤 ---------- */
    var wheel = el("div", "mfs-pwheel", Object.keys(PING).map(function (k) {
      return '<span data-dir="' + PING[k].dir + '" data-type="' + k + '" style="--c:' + PING[k].color + '"><i>' + PING[k].icon + "</i><b>" + PING[k].zh + "</b></span>";
    }).join("") + "<em></em>");
    wheel.hidden = true; root.appendChild(wheel);
    var wh = null;   // { x0, y0, wx, wz, type, pid }
    function wheelOpen(cx, cy, wpos, pid) { wh = { x0: cx, y0: cy, wx: wpos.x, wz: wpos.z, type: "lookHere", moved: false, pid: pid }; wheel.style.left = cx + "px"; wheel.style.top = cy + "px"; wheel.hidden = false; wheelSel(); }
    function wheelMove(cx, cy) {
      if (!wh) return; var dx = cx - wh.x0, dy = cy - wh.y0;
      if (Math.hypot(dx, dy) < 24) { wh.type = "lookHere"; wh.moved = false; }
      else { wh.moved = true; wh.type = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "onMyWay" : "lookHere") : (dy < 0 ? "gather" : "celebrate"); }
      wheelSel();
    }
    function wheelSel() { wheel.querySelectorAll("span").forEach(function (s) { s.classList.toggle("on", s.dataset.type === wh.type); }); }
    function wheelEnd(cancel) { if (!wh) return; var t = wh; wh = null; wheel.hidden = true; if (!cancel) sendPing(t.type, t.wx, t.wz); }

    // 電腦：Alt＋左鍵（畫面或小地圖）
    function onDown(e) {
      if (!cfg().ping || e.button !== 0) return;
      var onMM = hud.minimap.canvas === e.target, onScene = e.target.tagName === "CANVAS" && !onMM && !root.contains(e.target);
      if (e.altKey && (onMM || onScene) && e.pointerType === "mouse") {
        var wp = onMM ? hud.minimap.toWorld(e.clientX, e.clientY) : o.screenToWorld ? o.screenToWorld(e.clientX, e.clientY) : null;
        if (!wp) return; e.preventDefault(); e.stopPropagation(); wheelOpen(e.clientX, e.clientY, wp, e.pointerId);
        return;
      }
      // 手機：長按小地圖
      if (onMM && e.pointerType !== "mouse") {
        var x = e.clientX, y = e.clientY, id = e.pointerId;
        lp = { id: id, x: x, y: y, timer: w.setTimeout(function () { hud.minimap.el.__noClick = true; wheelOpen(x, y, hud.minimap.toWorld(x, y), id); }, 450) };
      }
    }
    var lp = null;
    function onMove(e) {
      if (lp && e.pointerId === lp.id && !wh && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 10) { w.clearTimeout(lp.timer); lp = null; }
      if (wh && e.pointerId === wh.pid) { e.preventDefault(); wheelMove(e.clientX, e.clientY); }
    }
    function onUp(e) {
      if (lp && e.pointerId === lp.id) { w.clearTimeout(lp.timer); lp = null; }
      if (wh && e.pointerId === wh.pid) { e.preventDefault(); wheelEnd(false); }
    }
    w.addEventListener("pointerdown", onDown, true);
    w.addEventListener("pointermove", onMove, true);
    w.addEventListener("pointerup", onUp, true);
    w.addEventListener("pointercancel", function () { if (lp) { w.clearTimeout(lp.timer); lp = null; } wheelEnd(true); }, true);
    hud.minimap.canvas.addEventListener("contextmenu", function (e) { e.preventDefault(); });

    /* ---------- 聊天 ---------- */
    var chat = el("div", "mfs-chat", '<div class="mfs-clog"></div><form class="mfs-auto mfs-cform" hidden><div class="mfs-cquick"></div>' +
      '<input type="text" maxlength="80" enterkeyhint="send" placeholder="輸入訊息，Enter 送出" aria-label="聊天訊息"><button type="submit">送出</button><button type="button" class="mfs-cclose" aria-label="關閉聊天（Esc）">✕</button></form>');
    root.appendChild(chat);
    var clog = chat.firstChild, form = chat.querySelector("form"), inp = form.querySelector("input"), quick = form.querySelector(".mfs-cquick"), fadeT = 0;
    quick.innerHTML = QUICK.map(function (q) { return '<button type="button">' + esc(q) + "</button>"; }).join("");
    function renderChat(s) {
      clog.innerHTML = s.chat.slice(-6).map(function (m) {
        var sys = m.senderName === "";
        return '<p class="' + (sys ? "mfs-csys" : "") + '">' + (sys ? "" : "<b>" + esc(m.senderName) + "：</b>") + esc(m.text) + "</p>";
      }).join("");
      chat.classList.remove("mfs-cfade"); w.clearTimeout(fadeT);
      fadeT = w.setTimeout(function () { if (form.hidden) chat.classList.add("mfs-cfade"); }, CHAT_FADE);
    }
    function pushChat(m) { var c = store.get().chat.concat([m]); if (c.length > 50) c = c.slice(-50); store.set({ chat: c }); }
    function sysLine(t) { pushChat({ id: uid(), senderName: "", text: t, timestamp: Date.now() }); }
    function openChat() { if (!cfg().chat) return; form.hidden = false; chat.classList.add("mfs-copen"); chat.classList.remove("mfs-cfade"); w.setTimeout(function () { inp.focus(); }, 0); }
    function closeChat() { form.hidden = true; inp.value = ""; inp.blur(); chat.classList.remove("mfs-copen"); renderChat(store.get()); }
    function send(text) {
      text = String(text || "").trim(); if (!text) return closeChat();
      var m = { id: uid(), senderName: self.name, text: text.slice(0, 80), timestamp: Date.now() };
      pushChat(m); if (o.onChat) o.onChat(m); closeChat();
    }
    form.addEventListener("submit", function (e) { e.preventDefault(); send(inp.value); });
    quick.addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) send(b.textContent); });
    form.querySelector(".mfs-cclose").onclick = closeChat;
    // 點聊天框以外的地方就收起（手機上鍵盤收起後比較好關）
    w.addEventListener("pointerdown", function (e) { if (!form.hidden && !chat.contains(e.target) && e.target !== chatBtn) closeChat(); }, true);
    inp.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeChat(); } });
    chatBtn.onclick = function () { if (form.hidden) openChat(); else closeChat(); };
    w.addEventListener("keydown", function (e) {
      if (e.key !== "Enter" || e.repeat || !form.hidden) return;
      var t = e.target; if (t && (/INPUT|TEXTAREA|SELECT|BUTTON/.test(t.tagName) || t.isContentEditable)) return;
      e.preventDefault(); openChat();
    });

    /* ---------- 依狀態顯示 ---------- */
    var last = {};
    store.subscribe(function (s, prev) {
      var c = CFG[s.ui];
      root.classList.toggle("mfs-noteam", !c.team); root.classList.toggle("mfs-nochat", !c.chat);
      if (!c.chat && !form.hidden) closeChat();
      if (!c.ping) wheelEnd(true);
      var sig = s.remotes.map(function (r) { return r.id + r.name + r.mode + r.regionId + r.avatarUrl + r.elementColor; }).join("|");
      if (sig !== last.sig) renderTeam(s);   // 只有位置改變時不重畫頭像列
      if (s.chat !== last.chat) renderChat(s);
      last = { sig: sig, chat: s.chat };
    });
    renderTeam(store.get()); renderChat(store.get());
    root.classList.toggle("mfs-noteam", !cfg().team); root.classList.toggle("mfs-nochat", !cfg().chat);

    return {
      PING: PING,
      setRemotes: function (list) { store.set({ remotes: list.slice() }); },
      receivePing: function (p) {
        if (!PING[p.type]) return; p = Object.assign({ id: uid(), color: PING[p.type].color, t: w.performance.now() }, p);
        addPing(p); sysLine(p.by + "：" + PING[p.type].icon + " " + PING[p.type].zh);
      },
      receiveChat: function (m) { pushChat(Object.assign({ id: uid(), timestamp: Date.now() }, m)); },
      sendPing: sendPing, sendChat: send, openChat: openChat, closeChat: closeChat
    };
  }
  MFUI.mountMultiplayerHUD = mountMultiplayerHUD;
})(window);
