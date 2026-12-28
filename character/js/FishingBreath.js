/*!
 * FishingBreath — 靜心釣魚：等魚時「按住＝吸氣、放開＝吐氣」，呼吸讓水面的光圈擴大縮小、魚群靠近散開；
 *   每完成一次舒服的呼吸，水上開一朵光之蓮花（最多 5 朵）。蓮花越多，稀有魚越容易來；5 朵全開一定是稀有以上。
 *   沒有失敗：太快、太慢只是不開花。不想玩就照原本的方式等魚。
 *   MFChar.FishingBreath.Breath：只算節奏（可單獨測試）；new MFChar.FishingBreath(THREE, group, o)：水面上的光圈、蓮花、提示條（Fishing.js 使用）
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, PI = Math.PI;
  // 秒：full 光圈吸到滿、in 吸氣算舒服的範圍、out 至少吐多久、fade 光圈縮回去、rest 多久沒再吸氣就當作準備好了
  var CFG = { full: 4, in: [2.4, 7], out: 3, fade: 4.5, rest: 7, max: 5, tap: 0.45 };
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function es(x) { x = c01(x); return x * x * (3 - 2 * x); }

  function Breath() { this.n = 0; this.begin(); }
  /** 開始等下一條魚：蓮花保留，節奏歸零 */
  Breath.prototype.begin = function () { this.ph = "idle"; this.t = 0; this.v = 0; this.ok = false; this.done = this.n >= CFG.max; };
  /** 走一格；hold＝正在按住。回傳事件："in" 開始吸、"tap" 按太短、"short"、"long"（這口氣不開花）、"out" 好的吸氣、"early" 還沒吐完又吸、"bloom" 開花、"end" 停下來了 */
  Breath.prototype.step = function (dt, hold) {
    this.t += dt; var e = "";
    if (this.done) { this.v = Math.max(0, this.v - dt / CFG.fade); return ""; }
    if (this.ph === "idle") { if (hold) { this.ph = "in"; this.t = 0; e = "in"; } }
    else if (this.ph === "in") {
      this.v = Math.min(1.25, this.v0 + (this.t / CFG.full) * (1 - Math.min(0.8, this.v0)));
      if (!hold) { this.ok = this.t >= CFG.in[0] && this.t <= CFG.in[1]; e = this.t < CFG.tap ? "tap" : this.ok ? "out" : this.t < CFG.in[0] ? "short" : "long"; this.ph = "out"; this.t = 0; this.v0 = this.v; this.vf = this.v; }
    } else {
      this.v = this.vf * (1 - es(this.t / CFG.fade));
      if (hold) { e = this.ok && this.t < CFG.out ? "early" : "in"; this.ph = "in"; this.t = 0; this.v0 = this.v; this.ok = false; return e; }
      if (this.ok && this.t >= CFG.out) { this.ok = false; this.n++; e = "bloom"; if (this.n >= CFG.max) this.done = true; }
      else if (this.t >= CFG.rest) { this.done = true; e = "end"; }
    }
    return e;
  };
  Breath.prototype.v0 = 0;
  /** 正在呼吸：這時魚不會咬鉤 */
  Breath.prototype.busy = function () { return !this.done && this.ph !== "idle"; };

  /* ---------- 光之蓮花 ---------- */
  function lotusGeo(T) {
    var pos = [], cl = [], idx = [], c0 = new T.Color(0xfff6c8).convertSRGBToLinear(), c1 = new T.Color(0xffa6cf).convertSRGBToLinear(), c = new T.Color();
    [[9, 0.5, 0.42, 0], [8, 0.42, 0.85, 0.35], [6, 0.3, 1.2, 0.1]].forEach(function (L) {
      for (var p = 0; p < L[0]; p++) {
        var a = p / L[0] * PI * 2 + L[3], b = pos.length / 3; for (var i = 0; i <= 6; i++) for (var j = -1; j <= 1; j++) {
          var u = i / 6, r = 0.03 + L[1] * u, wd = L[1] * 0.3 * Math.sin(PI * Math.pow(u, 0.72)) * j, up = L[1] * (Math.sin(L[2]) * u * (0.55 + 0.45 * u) + Math.abs(j) * 0.07 * Math.sin(PI * u)), rr = r * (0.35 + 0.65 * Math.cos(L[2] * 0.8));
          pos.push(Math.cos(a) * rr - Math.sin(a) * wd, 0.02 + up, Math.sin(a) * rr + Math.cos(a) * wd); c.copy(c0).lerp(c1, es(u)); cl.push(c.r, c.g, c.b);
          if (i < 6 && j < 1) { var k = b + i * 3 + j + 1; idx.push(k, k + 1, k + 3, k + 1, k + 4, k + 3); } } }
    });
    var g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new T.Float32BufferAttribute(cl, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  function glowTex(T) { var c = w.document.createElement("canvas"); c.width = c.height = 128; var k = c.getContext("2d"), g = k.createRadialGradient(64, 64, 2, 64, 64, 63); g.addColorStop(0, "rgba(255,255,255,.75)"); g.addColorStop(0.55, "rgba(255,255,255,.3)"); g.addColorStop(1, "rgba(255,255,255,0)"); k.fillStyle = g; k.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); }

  /* ---------- 提示條 ---------- */
  var bar = null, LOTUS = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 4c2.4 2.6 3.4 5 3.4 7.3 1.3-1.5 3-2.5 5.1-2.9.3 5.300-2.800 9.600-8.500 9.600S3.200 13.700 3.500 8.400c2.100.4 3.800 1.400 5.100 2.900C8.600 9 9.600 6.600 12 4z"/></svg>';
  function buildBar() {
    var d = w.document, s = d.createElement("style"); s.textContent =
      ".mffb{position:fixed;left:50%;bottom:calc(118px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:59;box-sizing:border-box;max-width:min(460px,60vw);padding:8px 18px 9px;border-radius:18px;background:rgba(8,20,44,.78);color:#fff;font:600 15px/1.45 system-ui,'Noto Sans TC',sans-serif;text-align:center;pointer-events:none;text-wrap:balance}.mffb[hidden]{display:none}" +
      ".mffb .f{display:flex;justify-content:center;gap:6px;margin-top:4px}.mffb svg{fill:rgba(255,255,255,.22);transition:fill .5s}.mffb svg.on{fill:#ffb3d6}.mffb.full svg.on{fill:#ffd45e}" +
      "@media (max-height:480px){.mffb{bottom:calc(12px + env(safe-area-inset-bottom,0px));max-width:44vw;padding:6px 14px 7px;font-size:14px}}"; d.head.appendChild(s);
    bar = d.createElement("div"); bar.className = "mffb"; bar.hidden = true; bar.innerHTML = '<div class="h" role="status"></div><div class="f">' + new Array(CFG.max + 1).join(LOTUS) + "</div>"; d.body.appendChild(bar);
  }

  /* ---------- 開花的聲音：五聲音階，一朵一個音，五朵連成一小段旋律 ---------- */
  var AC = null, NOTE = [523.25, 587.33, 659.25, 783.99, 880];
  function chime(i) {
    if (w.MFChar.SoundSwitch && w.MFChar.SoundSwitch.off()) return;
    try { AC = AC || new (w.AudioContext || w.webkitAudioContext)(); if (AC.state === "suspended") AC.resume(); var t = AC.currentTime; [1, 2].forEach(function (m) { var o = AC.createOscillator(), g = AC.createGain(); o.type = "sine"; o.frequency.value = NOTE[i % 5] * m; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(m === 1 ? 0.07 : 0.018, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0004, t + 1.8); o.connect(g); g.connect(w.MFChar.SoundSwitch ? w.MFChar.SoundSwitch.out(AC) : AC.destination); o.start(t); o.stop(t + 1.9); }); } catch (e) {}
  }

  function View(T, G, o) {
    this.o = o; this.b = new Breath(); this.k = o.rim ? 1.3 : 1; if (!bar) buildBar(); var self = this, tex = glowTex(T), col = function (h) { return new T.Color(h).convertSRGBToLinear(); };
    function flat(geo, c, map, order) { var m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: col(c), map: map || null, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.renderOrder = order; m.frustumCulled = false; m.visible = false; G.add(m); return m; }
    var plane = new T.PlaneGeometry(2, 2).rotateX(-PI / 2), ring = new T.RingGeometry(0.955, 1, 72).rotateX(-PI / 2);
    this.disc = flat(plane, 0xbff6ff, tex, 5); this.ring = flat(ring, 0xe6fcff, null, 6); this.goal = flat(ring, 0xffd45e, null, 6);
    var geo = lotusGeo(T), mat = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.5, emissive: col(0xff8fc0), emissiveIntensity: 0.35 }), core = new T.SphereGeometry(0.075, 12, 8), cm = new T.MeshStandardMaterial({ color: col(0xffd84a), emissive: col(0xffc020), emissiveIntensity: 0.7 });
    this.lotus = []; for (var i = 0; i < CFG.max; i++) { var g = new T.Group(), m = new T.Mesh(geo, mat), c = new T.Mesh(core, cm); c.position.y = 0.1; m.frustumCulled = c.frustumCulled = false; g.add(m, c); g.visible = false; G.add(g); self.lotus.push({ g: g, a: 0, glow: flat(plane, 0xffc2e0, tex, 5) }); }
  }
  var P = View.prototype;
  /** 甩好竿開始等：sp 浮標落點、wet(x, z) 水面高度 */
  P.start = function (sp, wet, key) {
    var k = this.k; this.sp = sp; this.key = key; this.b.begin(); this.T = 0; this.msg = 0; this.on = true;
    this.lotus.forEach(function (l, i) { var a = i / CFG.max * PI * 2 + 0.6, r = 1.02 * k, y = null; for (; r > 0.3; r -= 0.12) { y = wet(sp.x + Math.sin(a) * r, sp.z + Math.cos(a) * r); if (y != null) break; } l.g.position.set(sp.x + Math.sin(a) * r, (y == null ? sp.y : y) + 0.01, sp.z + Math.cos(a) * r); l.g.rotation.y = a * 1.7; l.glow.position.copy(l.g.position); });
    bar.hidden = false; this.tell(this.b.done ? "蓮花都還在，靜靜等魚來" : "按住" + key + "吸氣、放開吐氣，讓蓮花開在水面上"); this.dots();
  };
  P.tell = function (t) { var h = bar.querySelector(".h"); if (h.textContent !== t) h.textContent = t; };
  P.dots = function () { var n = this.b.n; [].forEach.call(bar.querySelectorAll("svg"), function (s, i) { s.classList.toggle("on", i < n); }); bar.classList.toggle("full", n >= CFG.max); };
  P.hideBar = function () { if (bar) bar.hidden = true; this.on = false; };
  /** 魚釣起來了：蓮花謝幕，下一條重新開始 */
  P.reset = function () { this.b.n = 0; this.b.begin(); this.dots(); };
  P.hide = function () { this.hideBar(); this.b.n = 0; this.b.begin(); this.lotus.forEach(function (l) { l.a = 0; l.g.visible = l.glow.visible = false; }); this.disc.visible = this.ring.visible = this.goal.visible = false; };
  /** 每格；wait＝正在等魚、hold＝按住。回傳 Breath 的事件 */
  P.update = function (dt, wait, hold) {
    var b = this.b, e = "", key = this.key, k = this.k, sp = this.sp, self = this; if (!sp) return ""; this.T += dt;
    if (wait) {
      e = b.step(dt, hold);
      if (e === "in") this.tell("吸氣…　光圈碰到金色圈就放開"); else if (e === "out") this.tell("慢慢吐氣…"); else if (e === "tap") this.tell("按住" + key + "久一點，慢慢吸一口氣"); else if (e === "short") this.tell("沒關係，下一口氣再慢一點"); else if (e === "long") this.tell("不用憋氣，舒服就好。慢慢吐氣…"); else if (e === "early") this.tell("先把氣慢慢吐完，再吸下一口");
      else if (e === "bloom") { this.dots(); chime(b.n - 1); this.tell(b.done ? "心像湖水一樣平靜，稀有的魚來了" : ["開了第一朵蓮花，魚兒游過來了", "兩朵了。想繼續就再吸一口氣", "三朵了，水面越來越安靜", "四朵了，再一次深呼吸"][b.n - 1]); }
      else if (e === "end") this.tell(b.n ? "靜靜等，魚就要來了" : "靜靜等魚來");
    } else if (b.v > 0) b.v = Math.max(0, b.v - dt / 0.6);
    var y = sp.y + 0.014, r = (0.16 + 0.84 * b.v) * k, br = wait && b.busy(), a1 = Math.min(1, dt * 5);
    this.va = (this.va || 0) + ((br ? 1 : 0) - (this.va || 0)) * a1;
    [[this.disc, r * 1.12, 0.6], [this.ring, r, 0.95], [this.goal, k, b.ph === "in" ? 0.6 + 0.35 * c01(1 - Math.abs(b.v - 1) * 6) : 0.22]].forEach(function (q) { var m = q[0]; m.visible = self.va > 0.02; m.position.set(sp.x, y, sp.z); m.scale.setScalar(q[1]); m.material.opacity = self.va * q[2]; });
    this.lotus.forEach(function (l, i) {
      var on = i < b.n; l.a += ((on ? 1 : 0) - l.a) * Math.min(1, dt * (on ? 1.8 : 4)); l.g.visible = l.glow.visible = l.a > 0.02; if (!l.g.visible) return;
      var s = es(l.a) * (1 + 0.05 * Math.sin(self.T * 1.6 + i) + 0.1 * b.v) * 0.5 * k; l.g.scale.set(s, s * (0.5 + 0.5 * l.a), s); l.g.position.y = sp.y + 0.012 + 0.008 * Math.sin(self.T * 1.9 + i * 1.3); l.glow.scale.setScalar(s * 1.25); l.glow.material.opacity = l.a * (b.n >= CFG.max ? 0.8 : 0.5);
    });
    return e;
  };
  View.Breath = Breath; View.CFG = CFG; NS.FishingBreath = View;
})(window);
