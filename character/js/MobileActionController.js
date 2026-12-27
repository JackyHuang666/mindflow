/*!
 * MobileActionController — 右手技能按鈕
 * 預設按鈕：跳躍（右下角主按鈕）、抓取／放下（同一顆，依持有狀態自動切換）。
 *   衝刺改成「搖桿推到底自動跑步」，預設不再顯示衝刺鈕（opts.sprintButton = true 可加回）。
 * 另外保留技能欄位（slot），之後新增技能只要 addButton() 即可，例如測試場中的「慶祝」。
 *
 * 排列：主按鈕在右下角，其他「目前看得到的」按鈕依 slot 順序沿大拇指的弧線排開（橫式從左邊水平往上到正上方，
 *       直式角度收窄、避開左手搖桿）；超過 3 顆時內圈放互動鈕、外圈放技能鈕。半徑自動計算，按鈕之間至少留 12px。
 *       按鈕的感應範圍比外觀大 8px，手指稍微偏一點也按得到，不會變成轉鏡頭。
 *
 * 每顆按鈕都透過 MultiTouchManager 獨立認領手指，所以可以：左手推搖桿＋右手按住衝刺＋再用另一指點跳躍。
 */
(function (w) {
  "use strict";
  var NS = w.MFChar;

  // slot 0 為主按鈕（右下角）；其他 slot 只決定弧線上的排列順序（數字小的在左邊、靠近大拇指）
  // 1 衝刺（預設不顯示）、2 抓取/放下、3 慶祝或技能 1、4～6 技能 2～4
  var SLOTS = [{ main: true }, {}, {}, {}, {}, {}, {}];
  // 弧線角度（度，0＝右、90＝上、180＝左）。按鈕超過 3 顆時改成內外兩圈：
  //   內圈＝互動鈕（抓取／放下、衝刺），緊貼主按鈕；外圈＝技能鈕（slot 3 以後），沿弧線排開
  var ARC = { land: [182, 88], port: [158, 84] };
  var GAP = 12, STEP_MAX = 48;

  function MobileActionController(mt, parent, opts) {
    NS.Emitter.call(this);
    opts = opts || {};
    this.mt = mt;
    this.buttons = {};
    this.held = {};
    var el = this.el = w.document.createElement("div");
    el.className = "mfc-actions mfc-ui";
    parent.appendChild(el);
    this.addButton({ id: "jump", label: "跳躍", icon: "⤒", mode: "tap", slot: 0 });
    if (opts.sprintButton) this.addButton({ id: "sprint", label: "衝刺", icon: "»", mode: "hold", slot: 1 });
    this.addButton({ id: "action", label: "抓取", icon: "✋", mode: "tap", slot: 2 });
    this.setActionMode({ mode: "grab", hasTarget: false });
    var self = this, q = 0;
    this.relayout = this.relayout.bind(this);
    var later = function () { if (!q) q = w.requestAnimationFrame(function () { q = 0; self.relayout(); }); };
    w.addEventListener("resize", later);
    w.addEventListener("orientationchange", function () { setTimeout(later, 250); });
    // 遊戲用 style.display 顯示／隱藏按鈕（例如換成導師造型才出現 4 顆技能）時自動重新排列
    if (w.MutationObserver) new w.MutationObserver(later).observe(el, { attributes: true, subtree: true, attributeFilter: ["style", "hidden"] });
    later();
  }
  MobileActionController.prototype = Object.create(NS.Emitter.prototype);

  /** 新增技能按鈕。def = { id, label, icon, mode: 'tap'|'hold', slot, ring?: 'inner', order? }
   *  ring: 'inner' 放在內圈（緊貼主按鈕）；order 決定內圈排列順序（小的在左），預設＝slot */
  MobileActionController.prototype.addButton = function (def) {
    var self = this, s = SLOTS[def.slot] || SLOTS[3];
    var b = w.document.createElement("button");
    b.type = "button";
    b.className = "mfc-btn" + (s.main ? " main" : "") + " id-" + def.id;
    b.setAttribute("aria-label", def.label);
    b.innerHTML = '<span class="mfc-btn-ic">' + def.icon + '</span><span class="mfc-btn-lb">' + def.label + "</span>";
    b.dataset.slot = def.slot;
    this.el.appendChild(b);
    var aimEl = null, AIM_MIN = 26;                         // 拖曳超過 26px 才算「瞄準」
    var h = {
      name: def.id, el: b, priority: 10,
      onDown: function (p) {
        if (b.disabled || b.classList.contains("locked")) { self.emit("blocked", def.id); self.shake(def.id); return; }
        b.classList.add("pressed");
        self.held[def.id] = true;
        h.aim = null; h.aimed = false;
        if (def.mode === "aim") { var r = b.getBoundingClientRect(); h.cx = r.left + r.width / 2; h.cy = r.top + r.height / 2; h.rad = r.width / 2; }
        self.vibrate(8);
        self.emit("press", def.id);
      },
      onMove: function (p) {
        if (def.mode !== "aim" || !self.held[def.id]) return;
        var dx = p.x - h.cx, dy = p.y - h.cy, d = Math.hypot(dx, dy);
        if (!h.aimed && d > AIM_MIN) h.aimed = true;
        if (!h.aimed) return;
        var back = d < h.rad + 4;                               // 拖回按鈕上＝取消
        h.aim = back ? null : { dx: dx / d, dy: dy / d, dist: d };
        b.classList.toggle("aiming", !back); b.classList.toggle("aim-cancel", back);
        if (!aimEl) { aimEl = w.document.createElement("i"); aimEl.className = "mfc-aim"; self.el.appendChild(aimEl); }
        var L = Math.min(d, h.rad * 2.6);
        aimEl.style.display = back ? "none" : "";
        var bs = w.getComputedStyle(b); aimEl.style.setProperty("--px", bs.getPropertyValue("--px") || "0px"); aimEl.style.setProperty("--py", bs.getPropertyValue("--py") || "0px");   // 位置可能由樣式表指定
        aimEl.style.width = L + "px"; aimEl.style.setProperty("--rot", Math.atan2(dy, dx).toFixed(3) + "rad");
        self.emit("aim", { id: def.id, aim: h.aim, cancel: back });
      },
      onUp: function (p, cancelled) {
        b.classList.remove("pressed", "aiming", "aim-cancel");
        if (aimEl) aimEl.style.display = "none";
        if (!self.held[def.id]) return;
        self.held[def.id] = false;
        self.emit("release", { id: def.id, cancelled: cancelled, aim: h.aim, aimCancel: h.aimed && !h.aim });
      }
    };
    this.buttons[def.id] = { def: def, el: b, handler: h, unregister: this.mt.register(h) };
    if (this.relayout) this.relayout();
    return b;
  };

  /** 自訂位移的名稱：有技能欄編號的在橫式用 s1～s8（換技能書、換技能時位置不變），其他用按鈕 id */
  MobileActionController.prototype.offKey = function (b) { var n = w.innerWidth > w.innerHeight && b.el.dataset.mfsSlot; return n ? "s" + n : b.def.id; };

  /** 依目前看得到的按鈕重新排列（px）。按鈕數、螢幕方向改變時自動呼叫。 */
  MobileActionController.prototype.relayout = function () {
    var self = this, W = w.innerWidth, H = w.innerHeight, port = H > W;
    var list = Object.keys(this.buttons).map(function (k) { return self.buttons[k]; })
      .filter(function (b) { return !(SLOTS[b.def.slot] || {}).main && b.el.style.display !== "none" && !b.el.hidden; })
      .sort(function (a, b) { return (a.def.slot - b.def.slot) || 0; });
    var main = this.el.offsetWidth, btn = list.length ? list[0].el.offsetWidth : 0;
    var off = this.btnOff || {}, sx = this.lefty ? -1 : 1;        // 自訂位置（右手座標）；左右手對調時整個水平鏡像
    var key = [W, H, main, btn, list.map(function (b) { return b.def.id + (b.el.dataset.mfsSlot || ""); }).join(), sx, JSON.stringify(off)].join("|");
    if (key === this._layKey) return;
    this._layKey = key;
    if (!main || !btn) { this._layKey = ""; return; }          // 還沒顯示（電腦模式），之後再排
    Object.keys(this.buttons).forEach(function (k) {              // 橫式三圈排法（src/ui/gameBridge.css）的位置由樣式決定，這裡只給玩家拖曳的位移
      var o = off[self.offKey(self.buttons[k])] || [0, 0], st = self.buttons[k].el.style; st.setProperty("--ox", (sx * o[0]).toFixed(1) + "px"); st.setProperty("--oy", o[1].toFixed(1) + "px");
    });
    var n = list.length, R1 = main / 2 + btn / 2 + GAP;
    function ring(items, arc, rMin) {                            // 一圈：平均分配角度，半徑至少讓相鄰按鈕不重疊
      var k = items.length, step = k > 1 ? Math.min(STEP_MAX, (arc[0] - arc[1]) / (k - 1)) : 0;
      var a0 = k > 1 ? (arc[0] + arc[1]) / 2 + step * (k - 1) / 2 : 135;
      var R = Math.max(rMin, k > 1 ? (btn + GAP) / (2 * Math.sin(step * Math.PI / 360)) : 0);
      return { R: R, ang: function (i) { return (a0 - step * i) * Math.PI / 180; }, k: k,
        setR: function (r) { R = Math.max(R, r); this.R = R; },
        place: function () { items.forEach(function (bt, i) {
        var rad = (a0 - step * i) * Math.PI / 180;
        var o = off[self.offKey(bt)] || [0, 0];
        bt.el.style.setProperty("--px", (sx * (Math.cos(rad) * R + o[0])).toFixed(1) + "px");
        bt.el.style.setProperty("--py", (-Math.sin(rad) * R + o[1]).toFixed(1) + "px");
      }); } };
    }
    var one = ring(list, port ? ARC.port : ARC.land, R1), R = one.R;
    function isIn(bt) { return bt.def.slot <= 2 || bt.def.ring === "inner"; }
    function ord(bt) { return bt.def.order != null ? bt.def.order : bt.def.slot; }
    var inL = list.filter(isIn).sort(function (a, b) { return ord(a) - ord(b); }), outL = list.filter(function (bt) { return !isIn(bt); });
    if (n > 3 && inL.length > 0 && outL.length > 0) {
      var full = inL.length >= 3;                                 // 內圈 3 顆：左、左上、上，和外圈兩端同角度，外圈要多推出一整顆
      var inner = ring(inL, full ? [182, 88] : [160, 110], R1);
      // 外圈：在不碰到內圈按鈕（至少留 8px）的前提下盡量靠近內圈（2026-12-12：使用者要 4～8 和 1～3 的距離拉近）
      //   試不同的起訖角度，挑「半徑最小、又不出畫面」的排法；直式若碰到搖桿，操作設定會自動把搖桿往上移
      var need = btn + 8, cs = w.getComputedStyle(this.el);
      var roomR = (parseFloat(this.lefty ? cs.left : cs.right) || 16) + main / 2 - btn / 2 - 4;   // 往右最多可超出跳躍中心多少
      var roomB = (parseFloat(cs.bottom) || 16) + main / 2 - btn / 2 - 4;                          // 往下
      function clearOf(angs, r) {
        for (var p = 0; p < angs.length; p++) for (var q = 0; q < inner.k; q++) {
          var t2 = inner.ang(q);
          if (Math.hypot(Math.cos(angs[p]) * r - Math.cos(t2) * inner.R, Math.sin(angs[p]) * r - Math.sin(t2) * inner.R) < need) return false;
        }
        return true;
      }
      var best = null, k2 = outL.length, A0 = port ? [150, 180] : [176, 196], A1 = [66, 92];
      for (var s0 = A0[0]; s0 <= A0[1]; s0 += 2) for (var s1 = A1[0]; s1 <= A1[1]; s1 += 2) {
        var st = k2 > 1 ? (s0 - s1) / (k2 - 1) : 0, angs = [];
        for (var q2 = 0; q2 < k2; q2++) angs.push((s0 - st * q2) * Math.PI / 180);
        var r = Math.max(inner.R + btn * 0.55, k2 > 1 ? (btn + 8) / (2 * Math.sin(st * Math.PI / 360)) : 0);
        while (!clearOf(angs, r) && r < inner.R + (btn + GAP) * 1.6) r += 1;
        var okB = -Math.sin(angs[0]) * r <= roomB, okR = Math.cos(angs[k2 - 1]) * r <= roomR;
        if (okB && okR && (!best || r < best.r - 0.5)) best = { r: r, angs: angs };
      }
      var outer;
      if (best) {
        outer = { R: best.r, place: function () { outL.forEach(function (bt, i) {
          var t = best.angs[i], o = off[bt.def.id] || [0, 0];
          bt.el.style.setProperty("--px", (sx * (Math.cos(t) * best.r + o[0])).toFixed(1) + "px");
          bt.el.style.setProperty("--py", (-Math.sin(t) * best.r + o[1]).toFixed(1) + "px");
        }); } };
      } else outer = ring(outL, port ? ARC.port : ARC.land, inner.R + (btn + GAP) * (full ? 1 : 0.92));
      inner.place(); outer.place(); R = outer.R;
    } else one.place();
    this.radiusPx = R;
  };

  MobileActionController.prototype.vibrate = function (pat) { if (w.navigator.vibrate && this.haptics !== false) try { w.navigator.vibrate(pat); } catch (e) {} };
  MobileActionController.prototype.shake = function (id) { var b = this.buttons[id]; if (!b) return; b.el.classList.remove("shake"); void b.el.offsetWidth; b.el.classList.add("shake"); setTimeout(function () { b.el.classList.remove("shake"); }, 320); };

  /** 冷卻遮罩：frac 1→0（剩餘比例），secs 顯示的秒數（0 或空＝不顯示） */
  MobileActionController.prototype.setCooldown = function (id, frac, secs) {
    var b = this.buttons[id]; if (!b) return;
    var on = frac > 0.001, el = b.el;
    if (!on && !el.classList.contains("cd")) return;
    el.classList.toggle("cd", on);
    el.style.setProperty("--cd", on ? (frac * 360).toFixed(1) + "deg" : "0deg");
    var t = el.querySelector(".mfc-btn-cd");
    if (!t) { t = w.document.createElement("span"); t.className = "mfc-btn-cd"; el.appendChild(t); }
    t.textContent = on && secs ? String(secs) : "";
  };

  /** 暫時不能用（變灰，但仍可按：按了會說明原因） */
  MobileActionController.prototype.setUnavailable = function (id, on) { var b = this.buttons[id]; if (b) b.el.classList.toggle("unavail", !!on); };

  /** 在按鈕上方顯示一下文字（技能名稱、不能施放的原因）。kind: 'ok' | 'no' */
  MobileActionController.prototype.bubble = function (id, text, kind) {
    var b = this.buttons[id], r = b && b.el.getBoundingClientRect(), W = w.innerWidth, H = w.innerHeight;
    if (!r || !r.width) {                                   // 沒有這顆按鈕或沒顯示（電腦版、自訂按鍵）：顯示在畫面下方中間
      b = this._gb || (this._gb = {}); r = { left: W / 2, width: 0, top: H - 96, bottom: H - 96 };
    }
    var e = b.bubble;
    if (!e) { e = b.bubble = w.document.createElement("div"); e.className = "mfc-bubble"; w.document.body.appendChild(e); }
    e.textContent = text; e.className = "mfc-bubble " + (kind || "ok");
    e.style.left = "0px"; e.style.top = "0px"; e.style.display = "block";
    var bw = e.offsetWidth, bh = e.offsetHeight;
    var x = Math.max(8, Math.min(W - bw - 8, r.left + r.width / 2 - bw / 2)), y = r.top - bh - 8;
    if (y < 8) y = r.bottom + 8;
    e.style.left = x + "px"; e.style.top = y + "px";
    e.classList.remove("show"); void e.offsetWidth; e.classList.add("show");
    clearTimeout(b.bubbleT); b.bubbleT = setTimeout(function () { e.classList.remove("show"); }, kind === "no" ? 1600 : 1100);
  };

  MobileActionController.prototype.isHeld = function (id) { return !!this.held[id]; };

  /**
   * 核心二的介面：依物品持有狀態切換「抓取／放下」。
   * st = { mode: 'grab'|'release'|'busy', hasTarget, itemIcon, itemName }
   */
  MobileActionController.prototype.setActionMode = function (st) {
    var b = this.buttons.action; if (!b) return;
    var key = st.mode + "|" + !!st.hasTarget + "|" + (st.itemIcon || "") + "|" + !!st.disabled;
    if (key === this._actKey) return;
    this._actKey = key;
    var el = b.el, ic = el.querySelector(".mfc-btn-ic"), lb = el.querySelector(".mfc-btn-lb");
    el.classList.toggle("mode-release", st.mode === "release");
    el.classList.toggle("mode-grab", st.mode === "grab");
    el.classList.toggle("locked", st.mode === "busy" || !!st.disabled);
    el.classList.toggle("ready", st.mode === "grab" && !!st.hasTarget);
    el.classList.toggle("dim", st.mode === "grab" && !st.hasTarget);
    if (st.mode === "release") { ic.textContent = st.itemIcon || "📦"; lb.textContent = "放下"; el.setAttribute("aria-label", "放下" + (st.itemName || "")); }
    else if (st.mode === "grab") { ic.textContent = "✋"; lb.textContent = "抓取"; el.setAttribute("aria-label", "抓取"); }
    else { lb.textContent = st.label || "…"; }
    if (b.num != null) ic.textContent = b.num;              // 用位置編號取代圖示（setNumber）
  };

  /** 按鈕不用圖示，改顯示位置編號（1～8）。n＝null 恢復圖示 */
  MobileActionController.prototype.setNumber = function (id, n) {
    var b = this.buttons[id]; if (!b) return;
    b.num = n == null ? null : String(n);
    var ic = b.el.querySelector(".mfc-btn-ic"); if (ic && b.num != null) ic.textContent = b.num;
    b.el.classList.toggle("num", b.num != null);
  };

  MobileActionController.prototype.setLocked = function (id, on) { var b = this.buttons[id]; if (b) b.el.classList.toggle("locked", !!on); };

  MobileActionController.prototype.setVisible = function (on) {
    this.el.style.display = on ? "" : "none";
    var self = this;
    Object.keys(this.buttons).forEach(function (k) { var b = self.buttons[k]; b.handler.enabled = on; if (!on) self.mt.releaseOwner(b.handler); });
    if (on) { this._layKey = ""; this.relayout(); }
  };

  NS.MobileActionController = MobileActionController;
})(window);
