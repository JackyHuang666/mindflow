/*!
 * ControlSettings — 觸控操作設定（所有遊戲共用，記在這台裝置）
 *   搖桿大小、按鈕大小、透明度、左右手對調、拖曳自訂位置（直式／橫式分開記）、恢復預設。
 *
 * InputManager 建立時自動產生（input.settings）。頁面只要放一顆按鈕：
 *   <button data-mfc-settings>🎮 操作</button>     ← 點了就打開設定（電腦模式自動隱藏）
 * 也可以呼叫 input.settings.open()。
 *
 * 位置一律用「右手配置」的座標記錄（x 往右為正），左右手對調時整個水平鏡像，所以兩種手都通用。
 *   joy：搖桿整組位移；act：右手按鈕整組位移（拖跳躍鈕）；btn[id]：單顆按鈕再額外位移（3D 學院、練習場橫式用技能欄 s1～s8，換技能書位置不變）
 */
(function (w) {
  "use strict";
  var NS = w.MFChar, d = w.document;
  var KEY = "mfc.controls.v1";
  var DEF = { v: 2, kj: 1, kb: 1, op: 1, lefty: false, pos: { land: {}, port: {} } };

  var CSS = "" +
    ".mfc-set{position:fixed;inset:0;z-index:80;display:grid;place-items:center;background:rgba(6,14,24,.45);font-family:'Noto Sans TC',system-ui,sans-serif}" +
    ".mfc-set[hidden]{display:none}" +
    ".mfc-set-box{width:min(380px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:auto;box-sizing:border-box;background:rgba(20,34,44,.96);color:#fff;border-radius:18px;padding:16px 18px;box-shadow:0 14px 40px rgba(0,0,0,.4);border:1px solid rgba(255,255,255,.18)}" +
    ".mfc-set-box h3{margin:0 0 4px;font-size:17px}.mfc-set-box small{display:block;opacity:.72;font-size:12px;line-height:1.5}" +
    ".mfc-set-row{display:grid;grid-template-columns:84px 1fr 46px;align-items:center;gap:8px;margin:12px 0;font-size:14px}" +
    ".mfc-set-row input[type=range]{width:100%;accent-color:#7ee0c3}.mfc-set-row b{text-align:right;font-size:13px}" +
    ".mfc-set-sw{display:flex;align-items:center;justify-content:space-between;margin:12px 0;font-size:14px}" +
    ".mfc-set-sw button{min-width:96px}" +
    ".mfc-set button.mb{font:700 14px/1 inherit;font-family:inherit;color:#fff;border:1px solid rgba(255,255,255,.35);border-radius:12px;padding:10px 12px;background:rgba(255,255,255,.1);cursor:pointer}" +
    ".mfc-set button.mb.on{background:#7ee0c3;color:#0d2a22;border-color:#c9fff0}" +
    ".mfc-set button.mb.go{background:linear-gradient(180deg,#f6d27a,#e0a940);color:#3a2600;border-color:#fff2c4}" +
    ".mfc-set-act{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}.mfc-set-act button{flex:1}" +
    /* 調整位置模式 */
    ".mfc-edit{position:absolute;inset:0;z-index:19;background:rgba(6,14,24,.42);touch-action:none}" +
    "html.mfc-editing .mfc-ui,html.mfc-editing .mfc-ui *{pointer-events:none!important}" +
    "html.mfc-editing .mfc-edit.mfc-edit,html.mfc-editing .mfc-ui .mfc-edit{pointer-events:auto!important}" +      // 接收拖曳的這一層也在 .mfc-ui 裡，不能跟著關掉觸控
    "html.mfc-editing .mfc-btn,html.mfc-editing .mfc-joy-base{outline:2px dashed #ffe08a;outline-offset:3px}" +
    "html.mfc-editing .mfc-btn.main{outline-color:#7ee0c3;outline-width:3px}" +
    "html.mfc-editing .mfc-joy-base{opacity:1}" +
    "html.mfc-editing .mfc-btn,html.mfc-still .mfc-btn{transition:none!important}" +        // 量位置時不要量到動畫中途
    ".mfc-edit-bar{position:fixed;z-index:81;left:50%;top:calc(10px + env(safe-area-inset-top));transform:translateX(-50%);display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:8px;" +
    "max-width:calc(100vw - 24px);background:rgba(20,34,44,.94);color:#fff;border-radius:16px;padding:8px 10px;font:600 13px/1.4 'Noto Sans TC',system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.35)}" +
    ".mfc-edit-bar[hidden]{display:none}.mfc-edit-bar span{padding:0 4px}" +
    ".mfc-edit-bar button{font:700 13px/1 inherit;font-family:inherit;color:#fff;border:1px solid rgba(255,255,255,.35);border-radius:10px;padding:9px 11px;background:rgba(255,255,255,.1)}" +
    ".mfc-edit-bar button.go{background:linear-gradient(180deg,#f6d27a,#e0a940);color:#3a2600;border-color:#fff2c4}";

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function ControlSettings(input) {
    var self = this;
    this.input = input;
    this.cfg = this.load();
    if (!d.getElementById("mfc-set-css")) { var st = d.createElement("style"); st.id = "mfc-set-css"; st.textContent = CSS; d.head.appendChild(st); }
    d.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest("[data-mfc-settings]"); if (b) { e.preventDefault(); self.open(); } });
    var q = 0;
    w.addEventListener("resize", function () { if (!q) q = w.requestAnimationFrame(function () { q = 0; self.apply(); }); });
    this.apply();
  }

  ControlSettings.prototype.load = function () {
    var c = clone(DEF);
    try { var v = JSON.parse(w.localStorage.getItem(KEY)); if (v) { ["kj", "kb", "op", "lefty"].forEach(function (k) { if (v[k] != null) c[k] = v[k]; }); if (v.pos) { c.pos.land = v.pos.land || {}; c.pos.port = v.pos.port || {}; } if (v.v !== 2) delete c.pos.land.btn;   /* 2026-12-27：12/19～12/27 橫式單顆拖曳沒有作用，當時留下的位移不是玩家看著排的，清掉一次 */ c.v = 2; } } catch (e) {}
    return c;
  };
  ControlSettings.prototype.save = function () { try { w.localStorage.setItem(KEY, JSON.stringify(this.cfg)); } catch (e) {} };
  ControlSettings.prototype.orient = function () { return w.innerHeight > w.innerWidth ? "port" : "land"; };
  ControlSettings.prototype.pos = function () { var o = this.orient(), p = this.cfg.pos; return p[o] || (p[o] = {}); };

  /** 套用目前設定到畫面 */
  ControlSettings.prototype.apply = function () {
    var root0 = d.documentElement; root0.classList.add("mfc-still"); this._apply(); void root0.offsetWidth; root0.classList.remove("mfc-still");
  };
  ControlSettings.prototype._apply = function () {
    var c = this.cfg, inp = this.input, root = d.documentElement, P = this.pos(), sx = c.lefty ? -1 : 1;
    root.style.setProperty("--mfc-kj", c.kj); root.style.setProperty("--mfc-kb", c.kb); root.style.setProperty("--mfc-op", c.op);
    root.classList.toggle("mfc-lefty", !!c.lefty);
    inp.lefty = inp.joystick.lefty = inp.actions.lefty = !!c.lefty;
    var j = P.joy || [0, 0], a = P.act || [0, 0];
    inp.joystick.el.style.translate = (sx * j[0]) + "px " + j[1] + "px";
    inp.actions.el.style.translate = (sx * a[0]) + "px " + a[1] + "px";
    inp.actions.btnOff = P.btn || {};
    inp.actions._layKey = ""; inp.actions.relayout();
    // 放大或換裝置後整組超出畫面：顯示時往內移（不存檔）；拖曳中由 _clamp() 處理
    if (!this.drag) {
      var L = 1e9, R = -1e9, T = 1e9, B = -1e9; Object.keys(inp.actions.buttons).forEach(function (k) {
        var e = inp.actions.buttons[k].el; if (e.style.display === "none" || e.hidden) return; var r = e.getBoundingClientRect(); if (!r.width) return;
        L = Math.min(L, r.left); R = Math.max(R, r.right); T = Math.min(T, r.top); B = Math.max(B, r.bottom);
      });
      if (R > 0) { var mx = L < 4 ? 4 - L : R > w.innerWidth - 4 ? w.innerWidth - 4 - R : 0, my = T < 4 ? 4 - T : B > w.innerHeight - 4 ? w.innerHeight - 4 - B : 0;
        if (mx || my) inp.actions.el.style.translate = (sx * a[0] + mx) + "px " + (a[1] + my) + "px"; }
    }
    // 按鈕放大或直式畫面時，技能弧線可能壓到搖桿：自動把搖桿往上移到不重疊（不存檔）
    var jr = inp.joystick.el.getBoundingClientRect(), up = 0;
    if (jr.width) Object.keys(inp.actions.buttons).forEach(function (k) {
      var el = inp.actions.buttons[k].el; if (el.style.display === "none" || el.hidden) return;
      var r = el.getBoundingClientRect(), gap = 8;
      if (r.right + gap > jr.left && r.left - gap < jr.right && r.bottom + gap > jr.top && r.top - gap < jr.bottom) up = Math.max(up, jr.bottom - (r.top - gap));
    });
    if (up > 0) { up = Math.min(up, jr.top - 8); inp.joystick.el.style.translate = (sx * j[0]) + "px " + (j[1] - up) + "px"; }
  };

  /* ---------------- 設定面板 ---------------- */
  ControlSettings.prototype.open = function () {
    var self = this, c = this.cfg;
    if (!this.panel) {
      var el = this.panel = d.createElement("div");
      el.className = "mfc-set"; el.setAttribute("data-mfc-pass", ""); el.hidden = true;
      el.innerHTML = '<div class="mfc-set-box" role="dialog" aria-label="操作設定"><h3>🎮 操作設定</h3>' +
        '<small>記在這台裝置，所有遊戲共用。直式、橫式的位置分開記。</small>' +
        '<label class="mfc-set-row"><span>搖桿大小</span><input type="range" min="70" max="140" step="5" data-k="kj"><b></b></label>' +
        '<label class="mfc-set-row"><span>按鈕大小</span><input type="range" min="70" max="140" step="5" data-k="kb"><b></b></label>' +
        '<label class="mfc-set-row"><span>透明度</span><input type="range" min="30" max="100" step="5" data-k="op"><b></b></label>' +
        '<div class="mfc-set-sw"><span>左右手對調<small>搖桿在右、按鈕在左（適合慣用左手）</small></span><button type="button" class="mb" data-c="lefty"></button></div>' +
        '<div class="mfc-set-act"><button type="button" class="mb" data-c="edit">✋ 調整位置</button><button type="button" class="mb" data-c="reset">↺ 全部恢復預設</button></div>' +
        '<div class="mfc-set-act"><button type="button" class="mb go" data-c="close">完成</button></div></div>';
      d.body.appendChild(el);
      el.addEventListener("input", function (e) {
        var k = e.target.dataset && e.target.dataset.k; if (!k) return;
        c[k] = +e.target.value / 100; self.apply(); self.save(); self.sync();
      });
      el.addEventListener("click", function (e) {
        if (e.target === el) return self.close();
        var b = e.target.closest("[data-c]"); if (!b) return;
        var cmd = b.dataset.c;
        if (cmd === "close") self.close();
        else if (cmd === "lefty") { c.lefty = !c.lefty; self.apply(); self.save(); self.sync(); }
        else if (cmd === "edit") { self.close(); self.edit(true); }
        else if (cmd === "reset") { self.cfg = c = clone(DEF); self.apply(); self.save(); self.sync(); }
      });
    }
    this.sync();
    this.panel.hidden = false;
    this.input.enabled = false;
  };
  ControlSettings.prototype.sync = function () {
    var el = this.panel, c = this.cfg; if (!el) return;
    el.querySelectorAll("input[data-k]").forEach(function (r) { var v = Math.round(c[r.dataset.k] * 100); r.value = v; r.parentNode.querySelector("b").textContent = v + "%"; });
    var lb = el.querySelector('[data-c="lefty"]'); lb.textContent = c.lefty ? "已對調" : "一般"; lb.classList.toggle("on", !!c.lefty);
  };
  ControlSettings.prototype.close = function () { if (this.panel) this.panel.hidden = true; if (!this.editing) this.input.enabled = true; };

  /* ---------------- 調整位置（拖曳） ---------------- */
  ControlSettings.prototype.edit = function (on) {
    var self = this, inp = this.input;
    if (on && !this.ov) {
      var ov = this.ov = d.createElement("div"); ov.className = "mfc-edit"; ov.hidden = true;
      inp.uiParent.appendChild(ov);
      var bar = this.bar = d.createElement("div"); bar.className = "mfc-edit-bar"; bar.setAttribute("data-mfc-pass", ""); bar.hidden = true;
      bar.innerHTML = '<span>拖曳按鈕調整位置｜拖<b>跳躍</b>＝整組移動</span><button type="button" data-c="def">↺ 恢復預設位置</button><button type="button" class="go" data-c="done">完成</button>';
      d.body.appendChild(bar);
      bar.addEventListener("click", function (e) {
        var b = e.target.closest("[data-c]"); if (!b) return;
        if (b.dataset.c === "done") self.edit(false);
        else { var o = self.orient(); self.cfg.pos[o] = {}; self.apply(); self.save(); }
      });
      this.editH = { name: "ctl-edit", el: ov, priority: 100, enabled: false,
        onDown: function (p) { self._grab(p); }, onMove: function (p) { self._drag(p); }, onUp: function () { if (self.drag) { self.drag = null; self.save(); } } };
      inp.mt.register(this.editH);
    }
    if (!this.ov) return;
    this.editing = !!on;
    this.ov.hidden = this.bar.hidden = !on;
    this.editH.enabled = !!on;
    d.documentElement.classList.toggle("mfc-editing", !!on);
    inp.enabled = !on;
    inp.actions._layKey = ""; inp.actions.relayout();
  };

  ControlSettings.prototype._grab = function (p) {
    var inp = this.input, acts = inp.actions, P = this.pos(), best = null, bd = 1e9;
    Object.keys(acts.buttons).forEach(function (k) {
      var b = acts.buttons[k], el = b.el; if (el.style.display === "none" || el.hidden) return;
      var r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, dd = Math.hypot(p.x - cx, p.y - cy);
      if (dd < r.width / 2 + 10 && dd < bd) { bd = dd; best = b; }
    });
    var what = null;
    if (best) what = best.def.slot === 0 ? { kind: "act" } : { kind: "btn", id: acts.offKey(best) };
    else { var jr = inp.joystick.el.getBoundingClientRect(); if (p.x > jr.left - 16 && p.x < jr.right + 16 && p.y > jr.top - 16 && p.y < jr.bottom + 16) what = { kind: "joy" }; }
    if (!what) return;
    var cur = what.kind === "btn" ? ((P.btn || {})[what.id] || [0, 0]) : (P[what.kind] || [0, 0]);
    what.start = cur.slice(); this.drag = what;
  };
  ControlSettings.prototype._drag = function (p) {
    var g = this.drag; if (!g) return;
    var P = this.pos(), sx = this.cfg.lefty ? -1 : 1, v = [g.start[0] + sx * p.dx, g.start[1] + p.dy];
    if (g.kind === "btn") { P.btn = P.btn || {}; P.btn[g.id] = v; } else P[g.kind] = v;
    this.apply();
    this._clamp(g);
  };
  /** 不讓按鈕拖出畫面 */
  ControlSettings.prototype._clamp = function (g) {
    var inp = this.input, P = this.pos(), sx = this.cfg.lefty ? -1 : 1, W = w.innerWidth, H = w.innerHeight, m = 6;
    var rects = [];
    if (g.kind === "joy") rects.push(inp.joystick.el.getBoundingClientRect());
    else Object.keys(inp.actions.buttons).forEach(function (k) {
      var b = inp.actions.buttons[k]; if (b.el.style.display === "none" || b.el.hidden) return;
      if (g.kind === "act" || inp.actions.offKey(b) === g.id) rects.push(b.el.getBoundingClientRect());
    });
    if (!rects.length) return;
    var L = Math.min.apply(null, rects.map(function (r) { return r.left; })), R = Math.max.apply(null, rects.map(function (r) { return r.right; }));
    var T = Math.min.apply(null, rects.map(function (r) { return r.top; })), B = Math.max.apply(null, rects.map(function (r) { return r.bottom; }));
    var dx = L < m ? m - L : R > W - m ? W - m - R : 0, dy = T < m ? m - T : B > H - m ? H - m - B : 0;
    if (!dx && !dy) return;
    var v = g.kind === "btn" ? P.btn[g.id] : P[g.kind];
    v[0] += sx * dx; v[1] += dy;
    this.apply();
  };

  NS.ControlSettings = ControlSettings;
})(window);
