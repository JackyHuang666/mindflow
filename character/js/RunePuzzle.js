/*!
 * RunePuzzle — 解謎機關「水紋密碼陣」：踩中央提示石，五座符文石柱很快地依序亮一次；照同樣順序踩石柱前的踏板就能解開
 *   每次亮起都會記進 MechLog，水元素導師可以用「水鏡回溯」重看。不是水元素導師也能靠記憶解開，20 秒後可以重新看新的密碼
 *   new MFChar.RunePuzzle({ THREE, parent, x, z, vfx, toast, obstacles, onSolved })；update(dt, 角色位置)
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, PI = Math.PI;
  var RUNES = [["水之石", "drop", 0x4ec3ff], ["月之石", "moon", 0xc9b6ff], ["星之石", "star", 0xffd45e], ["葉之石", "leaf", 0x7fdc7a], ["火之石", "flame", 0xff8a4c]];
  var ON = 0.42, GAP = 0.16, AGAIN = 20;
  function RunePuzzle(o) {
    var T = o.THREE, self = this; this.o = o; this.state = "idle"; this.t = 0; this.code = []; this.got = 0; this.inside = null; this.shownAt = -99; this.T = 0;
    var lin = function (h) { return new T.Color(h).convertSRGBToLinear(); }, std = function (h, r) { return new T.MeshStandardMaterial({ color: lin(h), roughness: r == null ? 0.85 : r }); };
    var g = this.g = new T.Group(); g.position.set(o.x, 0, o.z); o.parent.add(g);
    function glyphTex(k) { var c = w.document.createElement("canvas"); c.width = c.height = 128; var x = c.getContext("2d"); x.fillStyle = "#fff"; NS.MechLog.draw(x, k, 64, 64, 44); var t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t; }
    function mesh(geo, m, x, y, z, p) { var q = new T.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; (p || g).add(q); return q; }
    var stone = std(0x8d99a6), dark = std(0x65717f), padG = new T.CylinderGeometry(0.5, 0.56, 0.08, 6), topG = new T.CylinderGeometry(0.42, 0.42, 0.05, 6), pillarG = new T.CylinderGeometry(0.24, 0.34, 1.05, 6), capG = new T.ConeGeometry(0.27, 0.22, 6), plane = new T.PlaneGeometry(0.42, 0.42), flat = new T.PlaneGeometry(0.5, 0.5).rotateX(-PI / 2);
    this.runes = RUNES.map(function (R, i) {
      var a = (i - 2) * 0.54, r = 3.1, s = new T.Group(); s.position.set(Math.sin(a) * r, 0, -Math.cos(a) * r); s.rotation.y = -a; g.add(s);
      var tex = glyphTex(R[1]), gm = new T.MeshBasicMaterial({ map: tex, transparent: true, color: lin(R[2]), depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), body = new T.MeshStandardMaterial({ color: lin(0x8d99a6), roughness: 0.8, emissive: lin(R[2]), emissiveIntensity: 0 }), tm = body.clone();
      mesh(pillarG, body, 0, 0.525, -0.78, s); mesh(capG, body, 0, 1.16, -0.78, s); var f = mesh(plane, gm, 0, 0.72, -0.78 + 0.3, s); f.rotation.x = -0.085; f.castShadow = false; mesh(padG, dark, 0, 0.04, 0, s); var top = mesh(topG, tm, 0, 0.09, 0, s), fl = mesh(flat, gm, 0, 0.122, 0, s); fl.castShadow = false; fl.receiveShadow = false;
      var wx = o.x + Math.sin(a) * (r + 0.78), wz = o.z - Math.cos(a) * (r + 0.78); if (o.obstacles) o.obstacles.push({ x: wx, z: wz, r: 0.34, h: 1.25 });
      return { s: s, name: R[0], glyph: R[1], col: lin(R[2]), hex: R[2], body: body, top: tm, topM: top, fl: fl, gm: gm, k: 0, want: 0, ok: false, x: o.x + Math.sin(a) * r, z: o.z - Math.cos(a) * r };
    });
    mesh(new T.CylinderGeometry(0.62, 0.7, 0.1, 24), stone, 0, 0.05, 0); this.hub = mesh(new T.CylinderGeometry(0.5, 0.5, 0.06, 24), new T.MeshStandardMaterial({ color: lin(0x3f7fb8), roughness: 0.4, emissive: lin(0x2fa8ff), emissiveIntensity: 0.35 }), 0, 0.12, 0);
    var hc = mesh(new T.RingGeometry(0.26, 0.32, 32).rotateX(-PI / 2), new T.MeshBasicMaterial({ color: lin(0xd8fbff), transparent: true, opacity: 0.9, depthWrite: false }), 0, 0.155, 0); hc.castShadow = false; this.hubRing = hc;
  }
  var P = RunePuzzle.prototype;
  P.say = function (t) { if (this.o.toast) this.o.toast(t); };
  P.light = function (r) { r.k = 1; NS.MechLog.rec({ name: r.name, glyph: r.glyph, obj: r.s, h: 1.3 }); if (this.o.vfx) this.o.vfx.burst({ pos: new this.o.THREE.Vector3(r.x, 0.3, r.z), count: 6, speed: [0.3, 0.9], life: [0.3, 0.6], size: [0.08, 0.02], color: [0xffffff, r.hex], up: 1, drag: 2 }); };
  P.start = function () { var c = [0, 1, 2, 3, 4], i, j, t; for (i = 4; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); t = c[i]; c[i] = c[j]; c[j] = t; } this.code = c; this.got = 0; this.state = "show"; this.t = -0.7; this.idx = -1; this.runes.forEach(function (r) { r.ok = false; }); this.say("👁️ 看仔細：符文石會依序亮一次"); };
  P.step = function (i) {
    var r = this.runes[i], self = this; if (r.ok) return;
    if (this.code[this.got] === i) {
      r.ok = true; this.got++;
      if (this.got === 5) { this.state = "solved"; this.t = 0; if (!this.o.onSolved) this.say("🌊 密碼解開了！"); if (this.o.vfx) this.o.vfx.shockwave({ pos: new this.o.THREE.Vector3(this.o.x, 0.15, this.o.z), color: 0x5fe0ff, r0: 0.4, r1: 4, dur: 0.9, opacity: 0.9 }); if (this.o.onSolved) this.o.onSolved(this); }
    } else { this.got = 0; this.err = 0.7; this.runes.forEach(function (q) { q.ok = false; }); this.say("順序不對，從第一個重新開始"); }
  };
  P.update = function (dt, pos) {
    var self = this, o = this.o, red = this._red || (this._red = new o.THREE.Color(1, 0.08, 0.04)); if (NS.SlowZones) dt *= NS.SlowZones.at(o.x, 0.5, o.z);      // 止水領域：符文亮得比較慢，更容易看清楚
    this.T += dt; this.t += dt; if (this.err > 0) this.err -= dt;
    // 角色踩在哪一塊：0～4 踏板、"hub" 提示石（跳過去也算離開再踩）
    var at = null; if (pos.y < 0.45) { if (Math.hypot(pos.x - o.x, pos.z - o.z) < 0.5) at = "hub"; this.runes.forEach(function (r, i) { if (Math.hypot(pos.x - r.x, pos.z - r.z) < 0.46) at = i; }); }
    if (at !== this.inside) {
      this.inside = at;
      if (at === "hub") {
        if (this.state === "idle") this.start();
        else if (this.state === "input") { var left = Math.ceil(AGAIN - (this.T - this.shownAt)); if (left > 0) this.say("密碼只亮一次。水元素導師可以用「水鏡回溯」重看過去 10 秒；" + left + " 秒後可以換新的密碼"); else this.start(); }
      } else if (at != null) { if (this.state === "input") this.step(at); else if (this.state === "idle") this.say("先踩中央的提示石，看符文亮起的順序"); }
    }
    if (this.state === "show" && this.t >= 0) { var i = Math.floor(this.t / (ON + GAP)); if (i !== this.idx && i < 5) { this.idx = i; this.light(this.runes[this.code[i]]); } if (i >= 5) { this.state = "input"; this.shownAt = this.T; this.say("照剛才的順序踩踏板"); } }
    if (this.state === "solved" && this.t > 6) { this.state = "idle"; this.runes.forEach(function (r) { r.ok = false; }); }
    this.runes.forEach(function (r, i) {
      var on = self.state === "show" && self.t >= 0 && self.code[self.idx] === i && self.t % (ON + GAP) < ON, want = on ? 1 : r.ok ? 0.75 : 0; r.k += (want - r.k) * Math.min(1, dt * (want > r.k ? 22 : 9)); var er = self.err > 0 ? 0.5 + 0.5 * Math.sin(self.err * 26) : 0;
      r.body.emissive.copy(er ? red : r.col); r.top.emissive.copy(r.body.emissive); r.body.emissiveIntensity = Math.max(r.k * 0.9, er * 0.5); r.top.emissiveIntensity = Math.max(r.k * 1.2, er * 0.7); r.gm.opacity = 0.55 + 0.45 * Math.max(r.k, er);
      var dn = self.inside === i ? 0.035 : 0; r.topM.position.y += (0.09 - dn - r.topM.position.y) * Math.min(1, dt * 14); r.fl.position.y = r.topM.position.y + 0.032;
    });
    this.hub.material.emissiveIntensity = this.state === "idle" ? 0.45 + 0.35 * Math.sin(this.T * 2.4) : 0.12; this.hubRing.scale.setScalar(this.state === "idle" ? 1 + 0.12 * Math.sin(this.T * 2.4) : 1);
  };
  NS.RunePuzzle = RunePuzzle;
})(window);
