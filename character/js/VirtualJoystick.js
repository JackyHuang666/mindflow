/*!
 * VirtualJoystick — 左手虛擬方向搖桿
 * - 平常停在螢幕左下角（半透明底座，玩家知道手指放哪裡）；手指按在「左下觸發區」任何位置，搖桿會移到手指下方。
 *   觸發區：橫式＝左邊 42% 寬 × 下方 65% 高；直式＝左邊 50% 寬 × 下方 55% 高（上方的玩家卡、地圖不會誤觸）。
 * - 手指拖出搖桿外圈時，底座會跟著手指走（大拇指慢慢偏移也不會「推不動」）。
 * - fixed＝true（LoL 手機介面）：底座固定在左下原位，移動範圍就是這一圈；按在觸發區其他地方也以原位為中心。
 *   固定時，靠螢幕邊的方向會提早變成跑步（_reach()），拇指不用推到螢幕外。
 * - 360 度自由方向、類比力道、中央死區 14%；推到 90% 以上自動變成跑步（value.run），不用另外按衝刺。
 * - 放開後數值立刻歸零（角色停止），搖桿頭以彈簧動畫回彈到中心。
 * 輸出 value = { x: -1..1（右為正）, y: -1..1（上＝向前為正）, mag: 0..1, run: bool, active: bool }
 */
(function (w) {
  "use strict";
  var NS = w.MFChar, M = NS.math;

  function VirtualJoystick(mt, parent, opts) {
    NS.Emitter.call(this);
    opts = opts || {};
    this.mt = mt;
    this.deadZone = opts.deadZone != null ? opts.deadZone : 0.14;
    this.zoneW = opts.zoneW || [0.42, 0.5];      // 觸發區寬度比例 [橫式, 直式]
    this.zoneH = opts.zoneH || [0.65, 0.55];     // 觸發區高度比例（從底部往上算）[橫式, 直式]
    this.runAt = opts.runAt != null ? opts.runAt : 0.9;   // 推到外圈 90% 以上＝跑步（設 2 可關閉）
    this.runOff = opts.runOff != null ? opts.runOff : Math.min(this.runAt, 0.7);   // 跑起來以後，退到 70% 以下才變回走路（手指小幅移動不會忽快忽慢）
    this.follow = opts.follow !== false;         // 拖出外圈時底座跟著手指走
    this.fixed = !!opts.fixed;                   // 固定位置（2026-12-19，LoL 手機介面）：底座永遠在左下原位，不移到手指下、也不跟著手指走
    this.value = { x: 0, y: 0, mag: 0, run: false, active: false };
    this.pointerId = null;
    this.knob = { x: 0, y: 0, vx: 0, vy: 0 };   // 搖桿頭位移（px），放開後做彈簧回彈

    var el = this.el = w.document.createElement("div");
    el.className = "mfc-joy mfc-ui";
    el.innerHTML = '<div class="mfc-joy-base"><i class="mfc-joy-arrow u"></i><i class="mfc-joy-arrow r"></i><i class="mfc-joy-arrow d"></i><i class="mfc-joy-arrow l"></i><div class="mfc-joy-knob"></div></div>';
    parent.appendChild(el);
    this.base = el.firstChild;
    this.knobEl = el.querySelector(".mfc-joy-knob");

    var self = this;
    this.handler = {
      name: "joystick", priority: 1,
      zone: function (x, y) {
        if (self.enabled === false) return false;
        var z = self.zone(), c = self.restCenter(), R = self.radius() * 1.3;
        if (Math.hypot(x - c.x, y - c.y) < R) return true;      // 玩家自訂位置把搖桿移出觸發區時，搖桿本身仍可按
        return (self.lefty ? x > w.innerWidth - z.w : x < z.w) && y > z.top;
      },
      onDown: function (p) { self._start(p); },
      onMove: function (p) { self._drag(p); },
      onUp: function (p, cancelled) { self._end(cancelled); }
    };
    this.unregister = mt.register(this.handler);
  }
  VirtualJoystick.prototype = Object.create(NS.Emitter.prototype);

  /** 觸發區（px）：w＝右邊界、top＝上邊界 */
  VirtualJoystick.prototype.zone = function () {
    var W = w.innerWidth, H = w.innerHeight, i = H > W ? 1 : 0;
    return { w: W * this.zoneW[i], top: H * (1 - this.zoneH[i]) };
  };

  VirtualJoystick.prototype.radius = function () { return this.base.offsetWidth * 0.5 || 60; };

  /** 搖桿平常停放的中心（依 CSS 排版決定，含 Safe Area） */
  VirtualJoystick.prototype.restCenter = function () {
    var r = this.el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };

  VirtualJoystick.prototype._start = function (p) {
    var rest = this.restCenter(), R = this.radius();
    // 手指落點離預設位置太遠時，把搖桿底座移到手指下（不超出畫面）
    var zw = this.zone().w, W = w.innerWidth;
    var cx = this.lefty ? M.clamp(p.x, Math.min(W - R - 8, W - zw + R * 0.3), W - R - 8)   // 左右手對調：搖桿在右下
                        : M.clamp(p.x, R + 8, Math.max(R + 8, zw - R * 0.3));
    var cy = M.clamp(p.y, R + 8, w.innerHeight - R - 8);
    var near = this.fixed || Math.hypot(p.x - rest.x, p.y - rest.y) < R * 1.1;
    this.center = near ? rest : { x: cx, y: cy };
    this.base.style.transform = near ? "" : "translate(" + (this.center.x - rest.x) + "px," + (this.center.y - rest.y) + "px)";
    this.el.classList.add("on");
    this.pointerId = p.id;
    this.value.active = true;
    this._drag(p);
    this.emit("start", this.value);
  };

  VirtualJoystick.prototype._drag = function (p) {
    var R = this.radius();
    var dx = p.x - this.center.x, dy = p.y - this.center.y;
    var d = Math.hypot(dx, dy);
    if (d > R && this.follow && !this.fixed) {    // 底座跟著手指走，手指永遠在外圈上
      var k = (d - R) / d, rest = this.restCenter();
      this.center = { x: M.clamp(this.center.x + dx * k, R + 4, w.innerWidth - R - 4), y: M.clamp(this.center.y + dy * k, R + 4, w.innerHeight - R - 4) };
      this.base.style.transform = "translate(" + (this.center.x - rest.x).toFixed(1) + "px," + (this.center.y - rest.y).toFixed(1) + "px)";
      dx = p.x - this.center.x; dy = p.y - this.center.y; d = Math.hypot(dx, dy);
    }
    if (d > R) { dx *= R / d; dy *= R / d; d = R; }
    this.knob.x = dx; this.knob.y = dy; this.knob.vx = this.knob.vy = 0;
    var n = d / R, mag = n < this.deadZone ? 0 : (n - this.deadZone) / (1 - this.deadZone);
    var on = this.fixed ? Math.min(this.runAt, this._reach(dx, dy, R)) : this.runAt;
    this.value.run = n >= (this.value.run ? Math.min(this.runOff, on - 0.15) : on);
    if (this.value.run) mag = 1;                  // 跑步時固定全速
    this.value.mag = mag;
    this.value.x = d ? dx / d * mag : 0;
    this.value.y = d ? -dy / d * mag : 0;        // 螢幕往上 = 向前
    this._render();
    this.emit("move", this.value);
  };

  /** 固定搖桿：這個方向到螢幕邊還推得到多遠（外圈的比例）。拇指按不到最邊緣 EDGE px，靠邊的方向提早變成跑步，最少仍要推 60% */
  var EDGE = 30;
  VirtualJoystick.prototype._reach = function (dx, dy, R) {
    var d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, c = this.center, W = w.innerWidth, H = w.innerHeight;
    var x = ux < 0 ? (c.x - EDGE) / -ux : ux > 0 ? (W - EDGE - c.x) / ux : 1e9, y = uy < 0 ? (c.y - EDGE) / -uy : uy > 0 ? (H - EDGE - c.y) / uy : 1e9;
    return Math.max(0.6, Math.min(x, y) / R);
  };

  VirtualJoystick.prototype._end = function (cancelled) {
    this.pointerId = null;
    this.value.x = this.value.y = this.value.mag = 0;   // 放開立刻停止
    this.value.active = this.value.run = false;
    this.el.classList.remove("on", "run");
    this.base.style.transform = "";
    this.emit("end", { cancelled: cancelled });
  };

  /** 每幀呼叫：放開後搖桿頭的彈簧回彈（與幀率無關） */
  VirtualJoystick.prototype.update = function (dt) {
    if (this.value.active) return;
    var k = this.knob;
    if (Math.abs(k.x) < 0.2 && Math.abs(k.y) < 0.2 && Math.abs(k.vx) < 1 && Math.abs(k.vy) < 1) {
      if (k.x || k.y) { k.x = k.y = k.vx = k.vy = 0; this._render(); }
      return;
    }
    var stiff = 520, damp = 22, steps = Math.ceil(dt / 0.008), h = dt / steps;
    for (var i = 0; i < steps; i++) {
      k.vx += (-stiff * k.x - damp * k.vx) * h; k.vy += (-stiff * k.y - damp * k.vy) * h;
      k.x += k.vx * h; k.y += k.vy * h;
    }
    this._render();
  };

  VirtualJoystick.prototype._render = function () {
    this.knobEl.style.transform = "translate(-50%,-50%) translate(" + this.knob.x.toFixed(1) + "px," + this.knob.y.toFixed(1) + "px)";
    var v = this.value, arrows = this.el.querySelectorAll(".mfc-joy-arrow");
    arrows[0].classList.toggle("lit", v.y > 0.35); arrows[1].classList.toggle("lit", v.x > 0.35);
    arrows[2].classList.toggle("lit", v.y < -0.35); arrows[3].classList.toggle("lit", v.x < -0.35);
    this.el.classList.toggle("run", !!v.run);
  };

  VirtualJoystick.prototype.setVisible = function (on) { this.el.style.display = on ? "" : "none"; this.enabled = on; if (!on) this.mt.releaseOwner(this.handler); };

  NS.VirtualJoystick = VirtualJoystick;
})(window);
