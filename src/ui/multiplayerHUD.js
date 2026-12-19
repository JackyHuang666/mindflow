/* ============================================================================
 * multiplayerHUD.js — UI 殼層：多人 HUD（隊友、信號 Ping、聊天）原生 JS
 *   var mp = MFUI.mountMultiplayerHUD({ store, hud, self: { name, element },
 *              screenToWorld(cx, cy), worldToScreen(x, z),   // 場景座標換算（由遊戲提供）
 *              onPing(ping), onChat(msg) })                   // 送出時呼叫（之後接連線）
 *   mp.setRemotes(list) / mp.receivePing(ping) / mp.receiveChat(msg)  // 收到別人的資料
 *
 *   隊友：小地圖上顯示頭像（五元素外框色）；頭像列見 PartyBar.js（o.onFocusPlayer、o.maxVisible）
 *   信號：電腦 Alt＋左鍵（畫面或小地圖）；按住拖向方向選類型，直接點＝注意這裡
 *         手機 長按小地圖 0.45 秒出現輪盤，拖向方向放開
 *         上＝集合、右＝正在路上、左＝注意這裡、下＝慶祝；5 秒內最多 3 次
 *   聊天：ChatBox.js（電腦 Enter 開啟、Esc 收合；手機圖示鈕；打字時 store.typing＝true 暫停快捷鍵）
 * ========================================================================== */
(function (w) {
  "use strict";
  var MFUI = w.MFUI = w.MFUI || {}, d = w.document;

  // 資料格式（PingType、RemotePlayerHUD、ChatMessageHUD、PingHUD）見 sessionTypes.js
  var PING = {
    gather:    { icon: "🚩", zh: "集合",     color: "#7fd3ff", dir: "up" },
    onMyWay:   { icon: "🏃", zh: "正在路上", color: "#7dffb2", dir: "right" },
    lookHere:  { icon: "👁️", zh: "注意這裡", color: "#ffd36b", dir: "left" },
    celebrate: { icon: "🎉", zh: "慶祝",     color: "#ff9ad5", dir: "down" }
  };
  var PING_LIFE = 4000, PING_MAX = 3, PING_WIN = 5000;

  function el(tag, cls, html) { var e = d.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function uid() { return Math.random().toString(36).slice(2, 10); }

  function mountMultiplayerHUD(o) {
    var store = o.store, hud = o.hud, root = hud.root, CFG = MFUI.STATE_CONFIG, self = o.self || { name: "我" };
    function cfg() { return CFG[store.get().ui]; }
    var imgs = {};
    function img(url) { if (!url) return null; if (!imgs[url]) { imgs[url] = new Image(); imgs[url].onload = function () { hud.minimap.redraw(); }; imgs[url].src = url; } return imgs[url].complete && imgs[url].naturalWidth ? imgs[url] : null; }

    /* ---------- 同行夥伴頭像列（PartyBar.js） ---------- */
    var party = MFUI.mountPartyBar ? MFUI.mountPartyBar(root, { store: store, maxVisible: o.maxVisible || 4, onFocusPlayer: o.onFocusPlayer }) : null;

    /* ---------- 小地圖：隊友＋信號 ---------- */
    hud.minimap.addLayer(function (g, toMM, s) {
      var now = w.performance.now();
      s.remotes.forEach(function (r) {
        var q = toMM(r.position.x, r.position.z), R = 7, im = img(r.avatarUrl);
        g.save(); g.beginPath(); g.arc(q[0], q[1], R, 0, Math.PI * 2); g.closePath();
        g.fillStyle = "#0b1322"; g.fill();
        if (im) { g.clip(); g.drawImage(im, q[0] - R, q[1] - R, R * 2, R * 2); }
        else { g.fillStyle = "#fff"; g.font = "700 9px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(r.name.slice(0, 1), q[0], q[1] + 0.5); }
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

    /* ---------- 聊天（ChatBox.js） ---------- */
    function pushChat(m) { var c = store.get().chat.concat([m]); if (c.length > 50) c = c.slice(-50); store.set({ chat: c }); }
    function sysLine(t) { pushChat({ id: uid(), senderName: "", text: t, timestamp: Date.now() }); }
    function send(text) {
      text = String(text || "").trim(); if (!text) return;
      var m = { id: uid(), senderName: self.name, text: text.slice(0, 120), timestamp: Date.now() };
      pushChat(m); if (o.onChat) o.onChat(m);
    }
    var layout = function () { return root.dataset.layout === "mobile"; };
    var chatBox = MFUI.mountChatBox(root, {
      store: store, isTouch: layout, allowBackdropBlur: function () { return !layout(); },
      onSendMessage: send,
      onFocusChange: function (typing) { store.set({ typing: typing }); if (o.onFocusChange) o.onFocusChange(typing); }   // 打字時暫停快捷鍵
    });

    /* ---------- 依狀態顯示 ---------- */
    var last = {};
    store.subscribe(function (s, prev) {
      var c = CFG[s.ui];
      root.classList.toggle("mfs-noteam", !c.team);
      if (!c.ping) wheelEnd(true);
    });
    root.classList.toggle("mfs-noteam", !cfg().team);

    return {
      PING: PING,
      setRemotes: function (list) { store.set({ remotes: list.slice() }); },
      receivePing: function (p) {
        if (!PING[p.type]) return; p = Object.assign({ id: uid(), color: PING[p.type].color, t: w.performance.now() }, p);
        addPing(p); sysLine(p.by + "：" + PING[p.type].icon + " " + PING[p.type].zh);
      },
      receiveChat: function (m) { pushChat(Object.assign({ id: uid(), timestamp: Date.now() }, m)); },
      sendPing: sendPing, sendChat: send, openChat: chatBox.open, closeChat: chatBox.close
    };
  }
  MFUI.mountMultiplayerHUD = mountMultiplayerHUD;
})(window);
