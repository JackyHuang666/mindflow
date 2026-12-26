/*!
 * WindStones — 解謎機關「風語石陣」：把順風傳音的信標落在風語石的光圈裡，石頭就會被喚醒；時限內三座都亮起，中央的風之花打開
 *   判定讀 MFChar.WindBeacon.live，任何玩家的信標都算（多人連線後可以一起解）
 *   new MFChar.WindStones({ THREE, parent, x, z, stones: [[x, z], …], y（地面高度，預設 0）, radius, keep, vfx, toast, obstacles, onSolved })；update(dt, 角色位置)
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, E = NS.EarthCataclysm, PI = Math.PI; if (!E) return;
  var OPEN = 10, HD = E.NOISE + "const vec3 TEAL = vec3(0.08, 0.74, 0.58); const vec3 MIST = vec3(0.90, 1.0, 0.96); const vec3 DEEP = vec3(0.01, 0.30, 0.32);";
  function es(x) { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }
  var FV = "varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  /* 光圈：uK 亮起程度、uL 剩餘時間（外圈弧線）；沒亮時是淡淡的虛線圈，標出信標要落在哪裡 */
  var FF = HD + "uniform float uT, uK, uL; varying vec2 vP; void main(){ float r = length(vP), a = fract(atan(vP.x, -vP.y) / 6.2831853 + 1.0), aa = fwidth(r) * 1.3; if (r > 1.0) discard; float ln = 1.0 - smoothstep(0.012, 0.012 + aa, abs(r - 0.95)); float dash = smoothstep(0.40, 0.46, abs(fract(a * 24.0 + uT * 0.12) - 0.5) + 0.2); float arc = (1.0 - smoothstep(0.026, 0.026 + aa, abs(r - 0.95))) * step(a, uL);" +
    " float sp = fract((atan(vP.y, vP.x) + log(r + 0.08) * 2.0 + uT * (0.35 + uK)) * 3.0 / 6.2831853); float arm = (1.0 - smoothstep(0.02, 0.15, abs(sp - 0.5))) * smoothstep(0.18, 0.4, r) * (1.0 - smoothstep(0.7, 0.92, r)); float idle = ln * dash * (0.55 + 0.2 * sin(uT * 2.0)) + arm * 0.16; float v = mix(idle, max(arc, arm * 0.75) + ln * 0.25, uK); float dk = (1.0 - smoothstep(0.80, 1.0, r)) * mix(0.07, 0.26, uK);" +
    " float al = clamp(max(v, dk), 0.0, 1.0); if (al < 0.004) discard; vec3 c = mix(DEEP, mix(TEAL, MIST, uK * 0.55), clamp(v * 1.8, 0.0, 1.0)); gl_FragColor = vec4(c * al, al * 0.92); }";
  /* 風線：從亮起的石頭流向中央 */
  var LV = "varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  var LF = HD + "uniform float uT, uK; varying vec2 vU; void main(){ float x = vU.x, n = fbm(vec2(x * 16.0 - uT * 3.0, vU.y * 3.0)); float hd = smoothstep(uK, uK - 0.08, x); float a = hd * (0.30 + 0.7 * smoothstep(0.35, 0.62, n)) * smoothstep(0.0, 0.05, x) * smoothstep(0.0, 0.2, uK); if (a < 0.01) discard; gl_FragColor = vec4(mix(TEAL, MIST, n) * a, a * 0.8); }";

  function WindStones(o) {
    var T = o.THREE, self = this; this.o = o; this.T = 0; this.tm = { value: 0 }; this.state = "idle"; this.t = 0; this.flower = 0; this.near = false; this.keep = o.keep || 30; this.R = o.radius || 2; this.Y = o.y || 0;
    var lin = function (h) { return new T.Color(h).convertSRGBToLinear(); }, std = function (h, r) { return new T.MeshStandardMaterial({ color: lin(h), roughness: r == null ? 0.85 : r, flatShading: true }); };
    var g = this.g = new T.Group(); g.position.set(o.x, this.Y, o.z); o.parent.add(g);
    function mesh(geo, m, x, y, z, p, sh) { var q = new T.Mesh(geo, m); q.position.set(x, y, z); if (sh !== false) q.castShadow = q.receiveShadow = true; (p || g).add(q); return q; }
    function floor(p, R) { var u = { uT: self.tm, uK: { value: 0 }, uL: { value: 1 } }, m = new T.Mesh(new T.PlaneGeometry(2, 2).rotateX(-PI / 2), E.glowMaterial(T, FV, FF, u)); m.material.polygonOffset = true; m.material.polygonOffsetFactor = m.material.polygonOffsetUnits = -4; m.position.y = 0.03; m.scale.setScalar(R); m.renderOrder = 13; m.userData.mfFx = true; p.add(m); return u; }
    var stone = std(0x9aa7a8), dark = std(0x62757a), wood = std(0x3fbfa0, 0.6), col = lin(0x1fd6a4);
    // 風的符號：三道捲線
    var cv = w.document.createElement("canvas"), c = cv.getContext("2d"); cv.width = cv.height = 128; c.strokeStyle = "#fff"; c.lineWidth = 11; c.lineCap = "round"; [[40, 84, 20, -1], [64, 100, 17, 1], [88, 70, 15, 1]].forEach(function (q) { c.beginPath(); c.moveTo(18, q[0]); c.lineTo(q[1], q[0]); c.arc(q[1], q[0] + q[2] * q[3], q[2], -PI / 2 * q[3], PI * 0.85 * q[3], q[3] < 0); c.stroke(); });
    var tex = new T.CanvasTexture(cv); tex.encoding = T.sRGBEncoding;
    var bodyG = new T.CylinderGeometry(0.24, 0.42, 1.5, 7), baseG = new T.CylinderGeometry(0.6, 0.7, 0.16, 7), glyG = new T.PlaneGeometry(0.42, 0.42), poleG = new T.CylinderGeometry(0.03, 0.03, 0.42, 8), hubG = new T.SphereGeometry(0.055, 12, 8);
    var vs = new T.Shape(); vs.moveTo(0, 0.03); vs.quadraticCurveTo(0.12, 0.26, 0.40, 0.20); vs.quadraticCurveTo(0.44, 0.02, 0.30, -0.03); vs.quadraticCurveTo(0.14, -0.05, 0, 0.03); var vaneG = new T.ExtrudeGeometry(vs, { depth: 0.022, bevelEnabled: false });
    this.stones = o.stones.map(function (p, i) {
      var s = new T.Group(), a = Math.atan2(o.x - p[0], o.z - p[1]); s.position.set(p[0] - o.x, 0, p[1] - o.z); g.add(s); var h = new T.Group(); h.rotation.y = a; s.add(h);
      var m = new T.MeshStandardMaterial({ color: lin(0x9aa7a8), roughness: 0.8, flatShading: true, emissive: col.clone(), emissiveIntensity: 0 }), gm = new T.MeshBasicMaterial({ map: tex, transparent: true, color: lin(0x2f8f80), depthWrite: false, side: T.DoubleSide }), vm = wood.clone(); vm.emissive = col.clone(); vm.emissiveIntensity = 0;
      mesh(baseG, dark, 0, 0.08, 0, h); mesh(bodyG, m, 0, 0.88, 0, h).rotation.y = PI / 7; [1, -1].forEach(function (k) { var f = mesh(glyG, gm, 0, 0.98, 0.345 * k, h, false); f.rotation.set(-0.12 * k, k < 0 ? PI : 0, 0); if (k < 0) f.rotation.x = 0.12; f.renderOrder = 2; });
      mesh(poleG, dark, 0, 1.8, 0, h); var r = new T.Group(); r.position.set(0, 1.98, 0.07); h.add(r); mesh(hubG, dark, 0, 0, 0.02, r); for (var k = 0; k < 4; k++) mesh(vaneG, vm, 0, 0, 0, r).rotation.z = k * PI / 2;      // 頂端的風車
      if (o.obstacles) o.obstacles.push({ x: p[0], z: p[1], r: 0.55, h: 1.6 });
      // 風線
      var A = new T.Vector3(p[0] - o.x, 1.95, p[1] - o.z), B = new T.Vector3(0, 1.0, 0), M = A.clone().add(B).multiplyScalar(0.5); M.y = 3.2; var lu = { uT: self.tm, uK: { value: 0 } }, ln = new T.Mesh(new T.TubeGeometry(new T.QuadraticBezierCurve3(A, M, B), 48, 0.045, 6), E.glowMaterial(T, LV, LF, lu)); ln.renderOrder = 19; ln.visible = false; ln.userData.mfFx = true; g.add(ln);
      return { x: p[0], z: p[1], s: s, m: m, gm: gm, vm: vm, rot: r, sp: 0.5, k: 0, left: 0, fl: floor(s, self.R), ln: ln, lu: lu, name: "風語石 " + (i + 1) };
    });
    // 中央：風之花（六片花瓣包著風之結晶）＋三顆指示石
    mesh(new T.CylinderGeometry(1.15, 1.3, 0.16, 6), stone, 0, 0.08, 0); mesh(new T.CylinderGeometry(0.72, 0.85, 0.2, 6), dark, 0, 0.26, 0); if (o.obstacles) o.obstacles.push({ x: o.x, z: o.z, r: 0.8, h: 1.2 });
    this.pips = this.stones.map(function (q) { var a = Math.atan2(q.x - o.x, q.z - o.z), m = new T.MeshStandardMaterial({ color: lin(0x2c5a58), roughness: 0.3, emissive: col.clone(), emissiveIntensity: 0 }); mesh(new T.SphereGeometry(0.11, 14, 10), m, Math.sin(a) * 0.98, 0.18, Math.cos(a) * 0.98); return m; });
    var ps = new T.Shape(); ps.moveTo(-0.10, 0); ps.bezierCurveTo(-0.36, 0.30, -0.24, 0.72, 0, 0.98); ps.bezierCurveTo(0.24, 0.72, 0.36, 0.30, 0.10, 0); var pg = new T.ShapeGeometry(ps, 14), pp = pg.attributes.position, i; for (i = 0; i < pp.count; i++) { var px = pp.getX(i), py = pp.getY(i); pp.setZ(i, 0.30 * Math.sin(PI * Math.min(1, py / 0.98)) - px * px * 1.6); } pg.computeVertexNormals();
    var pm = this.pm = new T.MeshStandardMaterial({ color: lin(0x6fdcb8), roughness: 0.45, side: T.DoubleSide, emissive: col.clone(), emissiveIntensity: 0.05 }); this.petals = [0, 1, 2, 3, 4, 5].map(function (n) { var h = new T.Group(); h.rotation.y = n * PI / 3; h.position.y = 0.34; g.add(h); var q = mesh(pg, pm, 0, 0, 0.12, h); return q; });
    this.gem = mesh(new T.OctahedronGeometry(0.24, 0), new T.MeshStandardMaterial({ color: lin(0x2fd8a6), emissive: lin(0x0fae84), emissiveIntensity: 0.6, roughness: 0.15, flatShading: true }), 0, 0.7, 0); this.gem.scale.set(0.8, 1.4, 0.8); this.gem.visible = false;
  }
  var P = WindStones.prototype;
  P.say = function (t) { if (this.o.toast) this.o.toast(t); };
  P.light = function (s) {
    var n, T = this.o.THREE; s.left = this.keep; if (s.on) return; s.on = true; n = this.stones.filter(function (q) { return q.on; }).length;
    if (NS.MechLog) NS.MechLog.rec({ name: s.name, glyph: "leaf", obj: s.s, h: 2.2 }); if (this.o.vfx) this.o.vfx.burst({ pos: new T.Vector3(s.x, this.Y + 1.9, s.z), count: 24, speed: [0.6, 2.2], life: [0.6, 1.2], size: [0.09, 0.02], color: [0xf2fff9, 0x35dcb0], up: 1, drag: 1.8 });
    if (n < this.stones.length) this.say("🍃 風語石醒了 " + n + "／" + this.stones.length + "，" + this.keep + " 秒內喚醒全部"); else { this.state = "open"; this.t = 0; }
  };
  /** 花關上：seen 保留，還沒消失的信標不會再喚醒一次 */
  P.reset = function () { this.state = "idle"; this.solved = false; this.stones.forEach(function (s) { s.on = false; s.left = 0; }); };
  P.update = function (dt, pos) {
    var self = this, o = this.o, live = (NS.WindBeacon && NS.WindBeacon.live) || []; this.T += dt; this.tm.value += dt; this.t += dt;
    if (this.state === "idle") {
      var nr = Math.abs((pos.y || 0) - this.Y) < 3 && (Math.hypot(pos.x - o.x, pos.z - o.z) < 3.2 || this.stones.some(function (s) { return Math.hypot(pos.x - s.x, pos.z - s.z) < 2.2; })); if (nr && !this.near && !this.stones.some(function (s) { return s.on; })) this.say("🍃 風元素導師：把「順風傳音」的信標落在風語石的光圈裡"); this.near = nr;
      this.stones.forEach(function (s) {
        live.forEach(function (b) { if (s.seen !== b && Math.abs((b.y || 0) - self.Y) < 4 && Math.hypot(b.x - s.x, b.z - s.z) < self.R) { s.seen = b; self.light(s); } });       // 同一座信標只算一次
        if (s.on && self.state === "idle" && (s.left -= dt) <= 0) { s.on = false; self.say("🍃 " + s.name + " 又睡著了，再試一次"); }
      });
    } else if (this.state === "open") {
      if (!this.solved && this.t > 0.9) { this.solved = true; if (o.vfx) { o.vfx.shockwave({ pos: new o.THREE.Vector3(o.x, this.Y + 0.2, o.z), color: 0x4df0c0, r0: 0.5, r1: 4.5, dur: 0.9, opacity: 0.85 }); o.vfx.burst({ pos: new o.THREE.Vector3(o.x, this.Y + 1, o.z), count: 44, speed: [1, 3.4], life: [0.8, 1.6], size: [0.11, 0.02], color: [0xf2fff9, 0x35dcb0], up: 2.4, drag: 1.5 }); } if (NS.MechLog) NS.MechLog.rec({ name: "風之花 打開", glyph: "gem", obj: this.g, h: 1.4 }); if (o.onSolved) o.onSolved(this); }
      if (this.t > OPEN) this.reset();
    }
    this.stones.forEach(function (s, i) {
      s.k += ((s.on ? 1 : 0) - s.k) * Math.min(1, dt * 5); s.sp += ((s.on ? 9 : 0.5) - s.sp) * Math.min(1, dt * 2.2); s.rot.rotation.z -= s.sp * dt; s.m.emissiveIntensity = s.k * 0.22; s.vm.emissiveIntensity = s.k * 0.45; s.gm.color.setRGB(0.02, 0.20 + 0.42 * s.k, 0.16 + 0.26 * s.k);
      s.fl.uK.value = s.k; s.fl.uL.value = self.state === "open" ? 1 : s.on ? s.left / self.keep : 0; s.lk = s.on ? Math.min(1.1, (s.lk || 0) + dt * 1.3) : Math.max(0, (s.lk || 0) - dt * 2); s.lu.uK.value = s.lk; s.ln.visible = s.lk > 0.01; self.pips[i].emissiveIntensity = s.k * 1.3;
    });
    var op = this.state === "open" && this.t > 0.7 && this.t < OPEN - 1 ? 1 : 0; this.flower += (op - this.flower) * Math.min(1, dt * 3.2); var f = es(this.flower), br = 0.02 * Math.sin(this.T * 1.6);
    this.petals.forEach(function (q, n) { q.rotation.x = 0.03 + br + f * (1.12 + (n % 2) * 0.12); }); this.pm.emissiveIntensity = 0.05 + f * 0.28; this.gem.visible = f > 0.05; this.gem.position.y = 0.72 + f * 0.5 + 0.05 * Math.sin(this.T * 2.2); this.gem.rotation.y = this.T * 1.4; this.gem.scale.set(0.8 * f + 0.001, 1.4 * f + 0.001, 0.8 * f + 0.001);
  };
  NS.WindStones = WindStones;
})(window);
