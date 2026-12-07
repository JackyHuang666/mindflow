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
    var h = {
      name: def.id, el: b, priority: 10,
      onDown: function () {
        if (b.disabled || b.classList.contains("locked")) { self.emit("blocked", def.id); b.classList.add("shake"); setTimeout(function () { b.classList.remove("shake"); }, 300); return; }
        b.classList.add("pressed");
        self.held[def.id] = true;
        if (w.navigator.vibrate && self.haptics !== false) try { w.navigator.vibrate(8); } catch (e) {}
        self.emit("press", def.id);
      },
      onUp: function (p, cancelled) {
        b.classList.remove("pressed");
        if (!self.held[def.id]) return;
        self.held[def.id] = false;
        self.emit("release", { id: def.id, cancelled: cancelled });
      }
    };
    this.buttons[def.id] = { def: def, el: b, handler: h, unregister: this.mt.register(h) };
    if (this.relayout) this.relayout();
    return b;
  };

  /** 依目前看得到的按鈕重新排列（px）。按鈕數、螢幕方向改變時自動呼叫。 */
  MobileActionController.prototype.relayout = function () {
    var self = this, W = w.innerWidth, H = w.innerHeight, port = H > W;
    var list = Object.keys(this.buttons).map(function (k) { return self.buttons[k]; })
      .filter(function (b) { return !(SLOTS[b.def.slot] || {}).main && b.el.style.display !== "none" && !b.el.hidden; })
      .sort(function (a, b) { return (a.def.slot - b.def.slot) || 0; });
    var main = this.el.offsetWidth, btn = list.length ? list[0].el.offsetWidth : 0;
    var key = [W, H, main, btn, list.map(function (b) { return b.def.id; }).join()].join("|");
    if (key === this._layKey) return;
    this._layKey = key;
    if (!main || !btn) { this._layKey = ""; return; }          // 還沒顯示（電腦模式），之後再排
    var n = list.length, R1 = main / 2 + btn / 2 + GAP;
    function ring(items, arc, rMin) {                            // 一圈：平均分配角度，半徑至少讓相鄰按鈕不重疊
      var k = items.length, step = k > 1 ? Math.min(STEP_MAX, (arc[0] - arc[1]) / (k - 1)) : 0;
      var a0 = k > 1 ? (arc[0] + arc[1]) / 2 + step * (k - 1) / 2 : 135;
      var R = Math.max(rMin, k > 1 ? (btn + GAP) / (2 * Math.sin(step * Math.PI / 360)) : 0);
      return { R: R, place: function () { items.forEach(function (bt, i) {
        var rad = (a0 - step * i) * Math.PI / 180;
        bt.el.style.setProperty("--px", (Math.cos(rad) * R).toFixed(1) + "px");
        bt.el.style.setProperty("--py", (-Math.sin(rad) * R).toFixed(1) + "px");
      }); } };
    }
    var one = ring(list, port ? ARC.port : ARC.land, R1), R = one.R;
    function isIn(bt) { return bt.def.slot <= 2 || bt.def.ring === "inner"; }
    function ord(bt) { return bt.def.order != null ? bt.def.order : bt.def.slot; }
    var inL = list.filter(isIn).sort(function (a, b) { return ord(a) - ord(b); }), outL = list.filter(function (bt) { return !isIn(bt); });
    if (n > 3 && inL.length > 0 && outL.length > 0) {
      var full = inL.length >= 3;                                 // 內圈 3 顆：左、左上、上，和外圈兩端同角度，外圈要多推出一整顆
      var inner = ring(inL, full ? [182, 88] : [160, 110], R1);
      var outer = ring(outL, port ? ARC.port : ARC.land, inner.R + (btn + GAP) * (full ? 1 : 0.92));
      inner.place(); outer.place(); R = outer.R;
    } else one.place();
    this.radiusPx = R;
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
