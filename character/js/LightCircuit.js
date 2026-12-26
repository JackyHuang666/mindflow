/*!
 * LightCircuit — 解謎機關「光之迴路」：五座外觀相同的星座台，要依隱藏的順序踩亮；用真理光束照中央的稜鏡，才看得到電路與順序
 *   順序每次解開後重新洗牌；踩錯全部熄滅、從頭來。任何人都可以踩（一人照光、一人踩也可以）
 *   new MFChar.LightCircuit({ THREE, parent, x, z, nodes: [[x, z], …], vfx, toast, obstacles, onSolved })；update(dt, 角色位置)；truth()＝給技能的 truths
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, PI = Math.PI, OPEN = 10;
  function es(x) { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }
  function LightCircuit(o) {
    var T = o.THREE, self = this, lin = function (h) { return new T.Color(h).convertSRGBToLinear(); }; this.o = o; this.T = 0; this.step = 0; this.t = 0; this.state = "idle"; this.ver = 0; this.k = 0; var g = this.g = new T.Group(); g.position.set(o.x, 0, o.z); o.parent.add(g);
    function mesh(geo, m, x, y, z, p) { var q = new T.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; (p || g).add(q); return q; }
    var marble = new T.MeshStandardMaterial({ color: lin(0xf1ece0), roughness: 0.55 }), shade = new T.MeshStandardMaterial({ color: lin(0xcfc6b2), roughness: 0.7 }), gold = new T.MeshStandardMaterial({ color: lin(0xe0ae3c), metalness: 0.75, roughness: 0.28 }); this.gold = gold;
    // 中央稜鏡台：三層白石、金環、六角稜鏡
    mesh(new T.CylinderGeometry(1.0, 1.1, 0.16, 24), shade, 0, 0.08, 0); mesh(new T.CylinderGeometry(0.74, 0.82, 0.16, 24), marble, 0, 0.24, 0); mesh(new T.CylinderGeometry(0.26, 0.40, 0.62, 12), marble, 0, 0.62, 0); mesh(new T.CylinderGeometry(0.40, 0.28, 0.10, 12), gold, 0, 0.98, 0); mesh(new T.TorusGeometry(0.76, 0.028, 8, 40), gold, 0, 0.325, 0).rotation.x = PI / 2;
    this.pm = new T.MeshStandardMaterial({ color: lin(0xeaf4ff), roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.72, emissive: lin(0xfff0c0), emissiveIntensity: 0.12, flatShading: true }); var pr = this.prism = new T.Group(); pr.position.y = 1.48; g.add(pr); mesh(new T.CylinderGeometry(0.21, 0.21, 0.46, 6), this.pm, 0, 0, 0, pr); mesh(new T.ConeGeometry(0.21, 0.24, 6), this.pm, 0, 0.35, 0, pr); mesh(new T.ConeGeometry(0.21, 0.24, 6), this.pm, 0, -0.35, 0, pr).rotation.x = PI;
    this.ring = [0, 1].map(function (i) { var q = mesh(new T.TorusGeometry(0.42 + i * 0.09, 0.016, 8, 48), gold, 0, 1.48, 0); q.rotation.x = 0.5 + i * 0.9; return q; }); if (o.obstacles) o.obstacles.push({ x: o.x, z: o.z, r: 0.62, h: 1.5 });
    // 星座台
    var st = new T.Shape(), i, a, r; for (i = 0; i < 8; i++) { a = i * PI / 4; r = i % 2 ? 0.11 : 0.31; st[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); } var sg = new T.ExtrudeGeometry(st, { depth: 0.03, bevelEnabled: false }).rotateX(-PI / 2);
    this.nodes = o.nodes.map(function (p, n) { var s = new T.Group(); s.position.set(p[0] - o.x, 0, p[1] - o.z); g.add(s); mesh(new T.CylinderGeometry(0.62, 0.70, 0.10, 8), shade, 0, 0.05, 0, s); var top = new T.Group(); s.add(top); mesh(new T.CylinderGeometry(0.50, 0.54, 0.06, 8), marble, 0, 0.12, 0, top); mesh(new T.TorusGeometry(0.47, 0.018, 6, 32), gold, 0, 0.15, 0, top).rotation.x = PI / 2; var m = new T.MeshStandardMaterial({ color: lin(0x9c9482), roughness: 0.4, emissive: new T.Color(0, 0, 0), emissiveIntensity: 1 }); mesh(sg, m, 0, 0.145, 0, top); return { x: p[0], z: p[1], m: m, top: top, k: 0, on: false, inside: false, base: m.color.clone() }; });
    this.shuffle();
  }
  var P = LightCircuit.prototype;
  P.say = function (t) { if (this.o.toast) this.o.toast(t); };
  P.shuffle = function () { var n = this.nodes.length, a = this.nodes.map(function (q, i) { return i; }), i, j, t; for (i = n - 1; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); t = a[i]; a[i] = a[j]; a[j] = t; } this.order = a; this.ver++; };
  P.reset = function () { this.step = 0; this.nodes.forEach(function (q) { q.on = false; }); };
  /** 給真理光束：照稜鏡就依順序連出電路 */
  P.truth = function () { var self = this; if (this.state !== "idle") return null; return { id: "circuit" + this.o.x + "," + this.o.z, key: String(this.ver), name: "光之迴路", x: this.o.x, y: 1.48, z: this.o.z, gy: 0, r: 0.5, links: this.order.map(function (i) { var q = self.nodes[i]; return { x: q.x, y: 0, z: q.z, ry: 0.2, h: 1.35 }; }) }; };
  P.press = function (i) {
    var q = this.nodes[i], T = this.o.THREE, n = this.nodes.length, HUE = NS.LightTruth ? NS.LightTruth.HUE : null; if (this.state !== "idle" || q.on) return;
    if (this.order[this.step] !== i) { if (this.step) this.say("✨ 順序不對，全部熄滅了，從第 1 座重新開始"); else this.say("✨ 這不是第 1 座。用真理光束照中央的稜鏡，可以看到順序"); this.reset(); this.bad = 0.5; return; }
    q.on = true; q.c = HUE ? HUE[this.step] : [1, 0.7, 0.1]; this.step++; if (NS.MechLog) NS.MechLog.rec({ name: "星座台 " + this.step, glyph: "star", pos: { x: q.x, y: 0.6, z: q.z } }); if (this.o.vfx) this.o.vfx.burst({ pos: new T.Vector3(q.x, 0.3, q.z), count: 16, speed: [0.5, 1.6], life: [0.5, 1], size: [0.10, 0.02], color: [0xffffff, new T.Color(q.c[0], q.c[1], q.c[2]).convertLinearToSRGB().getHex()], up: 1.6, drag: 1.4 });
    if (this.step < n) this.say("✨ 星座台 " + this.step + "／" + n); else { this.state = "open"; this.t = 0; if (this.o.onSolved) this.o.onSolved(this); }
  };
  P.update = function (dt, pos) {
    var self = this, op; this.T += dt; this.t += dt; if (this.bad > 0) this.bad -= dt; if (this.state === "open" && this.t > OPEN) { this.state = "idle"; this.reset(); this.shuffle(); } op = this.state === "open"; this.k += ((op ? 1 : 0) - this.k) * Math.min(1, dt * 3);
    this.nodes.forEach(function (q, i) { var d = Math.hypot(pos.x - q.x, pos.z - q.z), ins = pos.y < 0.6 && d < 0.55; if (ins && !q.inside) self.press(i); if (ins || d > 0.8) q.inside = ins; q.k += ((q.on ? 1 : 0) - q.k) * Math.min(1, dt * 9); q.top.position.y = -0.045 * (ins ? 1 : q.k * 0.7); var c = q.c || [0, 0, 0], e = q.k * (0.85 + 0.15 * Math.sin(self.T * 4 + i)), b = self.bad > 0 ? 0.5 * Math.sin(self.bad * 20) * self.bad : 0; q.m.color.setRGB(q.base.r + (c[0] * 0.5 - q.base.r) * q.k, q.base.g + (c[1] * 0.5 - q.base.g) * q.k, q.base.b + (c[2] * 0.5 - q.base.b) * q.k); q.m.emissive.setRGB(c[0] * e * 0.8 + Math.max(0, b), c[1] * e * 0.8, c[2] * e * 0.8); });
    this.prism.rotation.y += dt * (0.4 + 3 * this.k); this.prism.position.y = 1.48 + 0.04 * Math.sin(this.T * 1.6) + 0.35 * es(this.k); this.pm.emissiveIntensity = 0.12 + 0.9 * this.k; this.ring[0].rotation.z += dt * 0.5; this.ring[1].rotation.y += dt * (0.4 + 2 * this.k); this.ring.forEach(function (r) { r.position.y = self.prism.position.y; });
    var d0 = Math.hypot(pos.x - this.o.x, pos.z - this.o.z); if (d0 < 6.5 && !this.near && !op) { this.near = true; this.say("✨ 光之迴路：五座星座台要依順序踩亮。真理光束照中央的稜鏡，會顯示隱藏的電路"); } else if (d0 > 11) this.near = false;
  };
  NS.LightCircuit = LightCircuit;
})(window);
