/*!
 * FlameGuard — 火元素特殊技能 3「烈焰反制」的特效；免疫、反擊傷害、冷卻在 CharacterSkillSystem 的 type: "parry"
 *   展開：身前閃現白金色火焰星芒，周身一層火焰護罩（六角焰紋、邊緣白金）與腳下火環；
 *   反制成功：撞擊點再閃一次星芒、護罩爆亮，環形衝擊波＋火浪往四周推到 R 公尺；結束：護罩化成火星散開
 * 用法：
 *   var f = new MFChar.FlameGuard({ THREE, scene, vfx, low, shake, heat(pos, R, dur, a), groundAt });
 *   f.start(秒數)   f.counter(腳底位置, 攻擊來源 {x,z}|null, R)   f.stop()   f.warm()   f.update(dt, 腳底位置, 面向)
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, E = NS.EarthCataclysm, F = NS.FireNova, PI = Math.PI; if (!E || !F) return;
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function es(x) { x = c01(x); return x * x * (3 - 2 * x); }
  var HD = E.NOISE + F.SH.ramp + "vec3 gold(float h){ vec3 c = mix(vec3(0.95, 0.30, 0.03), vec3(1.0, 0.70, 0.22), smoothstep(0.0, 0.45, h)); return mix(c, vec3(1.0, 0.97, 0.86), smoothstep(0.4, 0.85, h)); } ";
  /* 星芒：面向鏡頭；八道尖芒＋橫向長光＋火焰碎邊 */
  var BV = "uniform float uSz; varying vec2 vP; void main(){ vP = position.xy; vec4 e = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); e.xy += position.xy * uSz; gl_Position = projectionMatrix * e; }";
  var SF = HD + "uniform float uT, uK, uA; varying vec2 vP; float ray(vec2 p, float a, float L, float w){ float c = cos(a), s = sin(a); vec2 q = abs(vec2(c * p.x + s * p.y, c * p.y - s * p.x)); return clamp(1.0 - q.x / L, 0.0, 1.0) * clamp(1.0 - q.y / (w * pow(clamp(1.0 - q.x / L, 0.0, 1.0), 1.4) + 0.0015), 0.0, 1.0); }" +
    " void main(){ float r = length(vP); if (r > 1.0) discard; float g = 0.35 + 0.65 * uK, tw = uK * 0.5; float n = fbm(vP * 5.0 + vec2(0.0, -uT * 3.0)), n2 = fbm(vP * 13.0 - uT * 4.0); float s = 0.0; s = max(s, ray(vP, tw * 0.3, 0.98 * g, 0.075)); s = max(s, ray(vP, tw * 0.3 + 1.5708, 0.80 * g, 0.085)); s = max(s, ray(vP, 0.7854 - tw, 0.50 * g, 0.075)); s = max(s, ray(vP, -0.7854 - tw, 0.50 * g, 0.075)); s = max(s, ray(vP, 0.39 + tw, 0.34 * g, 0.05) * 0.8); s = max(s, ray(vP, -0.39 + tw, 0.34 * g, 0.05) * 0.8); s = max(s, ray(vP, 1.18 + tw, 0.34 * g, 0.05) * 0.8); s = max(s, ray(vP, -1.18 + tw, 0.34 * g, 0.05) * 0.8);" +
    " float core = 1.0 - smoothstep(0.03, 0.17 * g, r); float fl = clamp(1.0 - r / (0.36 * g) + (n - 0.5) * 1.5 - (1.0 - uA) * 0.6, 0.0, 1.0); float gl = exp(-r * 5.5) * 0.65; float cr = exp(-pow((r - 0.42 * uK) * 22.0, 2.0)) * (1.0 - uK); s *= 0.75 + 0.6 * n2;" +
    " float v = clamp(max(max(s * 1.7, core * 1.2), max(fl * 0.8, cr * 0.8)), 0.0, 1.0); float a = clamp(v + gl, 0.0, 1.0) * uA; vec3 c = gold(clamp(v * 0.95 + core * 0.4, 0.0, 1.0)) * v + vec3(1.0, 0.62, 0.20) * gl * (1.0 - v); if (a < 0.004) discard; gl_FragColor = vec4(c * uA, clamp(v * 0.9 + gl * 0.35, 0.0, 1.0) * uA); }";
  /* 護罩：整顆球；邊緣白金、六角焰紋、往上流的火；uH＝撞擊方向、uHt＝撞擊後經過的秒數 */
  var GV = "varying vec3 vL; varying vec3 vN; varying vec3 vE; void main(){ vL = position; vN = normalMatrix * normal; vec4 m = modelViewMatrix * vec4(position, 1.0); vE = -m.xyz; gl_Position = projectionMatrix * m; }";
  var GF = HD + "uniform float uT, uA, uO, uHt; uniform vec3 uH; varying vec3 vL; varying vec3 vN; varying vec3 vE; float hexE(vec2 p){ vec2 s = vec2(1.0, 1.7320508); vec4 c = floor(vec4(p, p - vec2(0.5, 0.866)) / s.xyxy) + 0.5; vec4 h = vec4(p - c.xy * s, p - (c.zw + 0.5) * s + vec2(0.0, 0.0)); vec2 q = dot(h.xy, h.xy) < dot(h.zw, h.zw) ? h.xy : h.zw; q = abs(q); return 0.5 - max(q.x, dot(q, s * 0.5)); }" +
    " void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vE))); float y = vL.y, th = atan(vL.z, vL.x); vec2 d = normalize(vL.xz + 0.0001); float n = fbm(vec2(d.x * 2.6 + y * 0.8, y * 2.2 - uT * 1.5 + d.y * 2.6)), n2 = fbm(vec2(d.y * 6.0 - d.x * 3.0, y * 5.0 - uT * 2.6)); float hx = hexE(vec2(th * 3.8197, asin(clamp(y, -1.0, 1.0)) * 4.6)); float ln = (1.0 - smoothstep(0.02, 0.07, hx)) * (0.30 + 0.7 * smoothstep(0.42, 0.62, n)) * smoothstep(0.98, 0.7, abs(y));" +
    " float top = smoothstep(uO * 2.3 - 1.25, uO * 2.3 - 1.5, y); float ed = exp(-abs(y - (uO * 2.3 - 1.3)) * 9.0) * step(uO, 0.995); float hd = acos(clamp(dot(normalize(vL), uH), -1.0, 1.0)); float rp = uHt < 0.7 ? exp(-pow((hd - uHt * 5.0) * 4.5, 2.0)) * (1.0 - uHt / 0.7) : 0.0; float fla = uHt < 0.35 ? 1.0 - uHt / 0.35 : 0.0;" +
    " float fire1 = smoothstep(0.44, 0.66, n * 0.6 + n2 * 0.45) * (0.30 + 0.70 * f) * (0.55 + 0.45 * smoothstep(0.7, -0.6, y)); float rim = pow(f, 2.8); float v = clamp(rim * 1.05 + ln * (0.16 + 0.5 * f + fla * 0.5) + fire1 * 0.62 + rp * 0.9 + fla * 0.25 + ed, 0.0, 1.0); float a = v * uA * max(top, ed); if (a < 0.004) discard; vec3 c = gold(clamp(rim * 0.80 + ln * 0.30 + rp * 0.7 + fla * 0.4 + ed * 0.6 + n2 * 0.10 - fire1 * 0.12, 0.0, 1.0)); gl_FragColor = vec4(c * a, a * 0.78); }";
  /* 地面：護罩腳下的火環（uM＝0）、反擊的環形衝擊波（uM＝1） */
  var PV = "varying vec2 vP; void main(){ vP = vec2(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  var PF = HD + "uniform float uT, uK, uA, uM; varying vec2 vP; void main(){ float r = length(vP); if (r > 1.0) discard; vec2 d = vP / max(r, 0.01); float th = atan(vP.y, vP.x); if (uM < 0.5) { float n = fbm(d * 3.0 + uT * vec2(0.8, -0.6)); float R = 0.70; float l = 1.0 - smoothstep(0.010, 0.030, abs(r - R)); float t = 1.0 - smoothstep(0.0, 0.16 * n + 0.02, r - R); t *= step(R, r); float tk = (1.0 - smoothstep(0.010, 0.024, abs(r - 0.56))) * step(0.35, fract(th * 1.9099 - uT * 0.7)); float v = max(max(l, t * 0.8), tk * 0.8); float bs = (1.0 - smoothstep(0.2, 0.72, r)) * 0.10; float a = clamp(v + bs, 0.0, 1.0) * uA; if (a < 0.004) discard; gl_FragColor = vec4(gold(l * 0.75 + tk * 0.5 + t * 0.2) * a, a * 0.85); return; }" +
    " float n = fbm(vP * 5.0 + 3.0), n2 = fbm(d * 5.0 + uT * 1.6), n3 = fbm(vP * 17.0); float R = 0.06 + 0.88 * uK, o = r - R - (n2 - 0.5) * 0.06; float fr = exp(-abs(o) * (o > 0.0 ? 46.0 : 15.0)), fr2 = exp(-abs(o + 0.13) * 34.0) * 0.6; float ins = 1.0 - smoothstep(R - 0.10, R, r + (n - 0.5) * 0.12); float ht = pow(1.0 - uK, 0.8); float ck = (1.0 - smoothstep(0.015, 0.06, abs(n3 - 0.5))) * ins * ht; float st = smoothstep(0.55, 0.8, fbm(vec2(th * 6.0, r * 3.0 - uT * 5.0))) * ins * ht * 0.6;" +
    " float h = clamp(max(fr * 1.1, fr2), 0.0, 1.0); vec3 c = mix(vec3(0.06, 0.03, 0.025), fire(clamp(ck * 0.8 + st * 0.6, 0.0, 1.0)), clamp(ck + st, 0.0, 1.0)); c = mix(c, gold(h * (1.0 - uK * 0.35)), smoothstep(0.08, 0.45, h)); float a = max(ins * (0.12 + 0.62 * smoothstep(0.35, 0.65, n)) * ht * (0.35 + 0.65 * smoothstep(0.0, R, r)) , max(smoothstep(0.05, 0.4, h), (ck + st) * 0.9)) * uA * (1.0 - smoothstep(0.92, 1.0, r)); if (a < 0.004) discard; gl_FragColor = vec4(c * a, a * 0.9); }";

  function FlameGuard(o) { this.o = o; this.tm = { value: 0 }; this.on = false; this.g = new o.THREE.Group(); this.g.name = "FlameGuard"; this.g.userData.mfFx = true; o.scene.add(this.g); this.stars = []; this.wv = []; }
  var P = FlameGuard.prototype;
  P.build = function () {
    if (this.shell) return; var T = this.o.THREE, self = this, low = this.o.low, V = function (x) { return { value: x }; };
    function add(geo, vs, fs, u, ord) { u.uT = self.tm; var m = new T.Mesh(geo, E.glowMaterial(T, vs, fs, u)); m.frustumCulled = false; m.renderOrder = ord; m.visible = false; self.g.add(m); return m; }
    var q = new T.PlaneGeometry(2, 2), fl = new T.PlaneGeometry(2, 2).rotateX(-PI / 2), i;
    this.su = { uA: V(0), uO: V(0), uHt: V(9), uH: V(new T.Vector3(0, 0, 1)) }; this.shell = add(new T.SphereGeometry(1, low ? 32 : 48, low ? 20 : 32), GV, GF, this.su, 19); this.shell.material.side = T.FrontSide;
    this.fu = { uK: V(0), uA: V(0), uM: V(0) }; this.foot = add(fl, PV, PF, this.fu, 14); this.foot.material.polygonOffset = true; this.foot.material.polygonOffsetFactor = -4; this.foot.material.polygonOffsetUnits = -4;
    for (i = 0; i < 2; i++) { var u = { uSz: V(1), uK: V(0), uA: V(0) }, m = add(q, BV, SF, u, 23); m.material.depthTest = false; this.stars.push({ m: m, u: u, on: false }); }
    var cg = new T.CylinderGeometry(1, 1, 1, low ? 36 : 64, low ? 8 : 14, true); cg.translate(0, 0.5, 0);
    for (i = 0; i < 2; i++) {
      var gu = { uK: V(0), uA: V(0), uM: V(1) }, gm = add(new T.PlaneGeometry(2, 2).rotateX(-PI / 2), PV, PF, gu, 14), gh = E.ghNew(), wu = { uH: V(1), uR0: V(1), uTw: V(1), uWall: V(1), uA: V(0), uF: V(5), uGH: gh.uGH, uGR: gh.uGR }, wm = add(cg, F.THEME.colV, F.THEME.colF, wu, 17); gm.material.polygonOffset = true; gm.material.polygonOffsetFactor = -5; gm.material.polygonOffsetUnits = -5; this.wv.push({ gm: gm, gu: gu, wm: wm, wu: wu, gh: gh, on: false });
    }
  };
  /** 先編譯材質：第一次按下才不會卡頓 */
  P.warm = function () { if (this.warmed) return; this.warmed = true; this.build(); this.wN = 3; [this.shell, this.foot].concat(this.stars.map(function (s) { return s.m; }), this.wv.map(function (q) { return q.gm; }), this.wv.map(function (q) { return q.wm; })).forEach(function (m) { m.visible = true; }); };
  P.star = function (x, y, z, sz, dur) { var s = this.stars.filter(function (q) { return !q.on; })[0] || this.stars[0]; s.on = true; s.t = 0; s.dur = dur; s.sz = sz; s.m.position.set(x, y, z); s.m.visible = true; };
  P.start = function (dur, pos, yaw) {
    this.build(); this.on = true; this.t = 0; this.dur = dur; this.su.uHt.value = 9; var sx = Math.sin(yaw), sz = Math.cos(yaw); this.star(pos.x + sx * 0.55, pos.y + 0.62, pos.z + sz * 0.55, 1.25, 0.55); this.follow = { x: sx * 0.55, z: sz * 0.55, s: this.stars.filter(function (q) { return q.on && !q.t; })[0] };
    if (this.o.vfx) this.o.vfx.burst({ pos: new this.o.THREE.Vector3(pos.x + sx * 0.5, pos.y + 0.6, pos.z + sz * 0.5), count: this.o.low ? 9 : 20, speed: [1, 3], life: [0.25, 0.5], size: [0.08, 0.012], color: [0xfffbe8, 0xffa030], up: 0.5, drag: 2.6 });
  };
  P.stop = function (pos) {
    if (!this.on) return; this.on = false; this.shell.visible = this.foot.visible = false;
    if (this.o.vfx && pos) this.o.vfx.burst({ pos: new this.o.THREE.Vector3(pos.x, pos.y + 0.6, pos.z), count: this.o.low ? 10 : 24, speed: [0.6, 1.8], life: [0.35, 0.8], size: [0.07, 0.012], color: [0xffe9b0, 0xff6a1a], up: 1.2, drag: 1.8 });
  };
  /** 反擊火浪；center＝true：從中心炸開（浴火涅槃），和護罩無關 */
  P.counter = function (pos, from, R, center) {
    this.build(); var T = this.o.THREE, dx = from ? from.x - pos.x : 0, dz = from ? from.z - pos.z : 1, d = Math.hypot(dx, dz) || 1, W = this.wv.filter(function (q) { return !q.on; })[0] || this.wv[0], p = { x: pos.x, y: pos.y, z: pos.z }; dx /= d; dz /= d;
    this.follow = null; if (center) this.star(p.x, p.y + 0.7, p.z, 1.25, 0.26); else { this.su.uH.value.set(dx, 0.15, dz).normalize(); this.su.uHt.value = 0; this.star(p.x + dx * 0.7, p.y + 0.68, p.z + dz * 0.7, 1.9, 0.5); }
    W.on = true; W.t = 0; W.R = R; W.gm.position.set(p.x, p.y + 0.035, p.z); W.wm.position.set(p.x, p.y, p.z); W.gm.scale.setScalar(R); var dy = E.drape(T, W.gm, p, R, this.o.groundAt, true); E.ghFill(W.gh, dy, R * 1.1);
    if (this.o.shake) this.o.shake(0.1, 0.35); if (this.o.heat) this.o.heat(new T.Vector3(p.x, p.y + 0.7, p.z), R * 0.95, 0.6, 1);
    if (this.o.vfx) { var c = new T.Vector3(p.x, p.y + 0.6, p.z); this.o.vfx.burst({ pos: c, count: this.o.low ? 20 : 48, speed: [4, 9.5], life: [0.25, 0.6], size: [0.12, 0.015], color: [0xfffbe8, 0xff7a1e], up: 0.7, drag: 2.6 }); }
  };
  P.update = function (dt, pos, yaw) {
    this.tm.value += dt; if (!this.shell) return; var self = this, k;
    if (this.wN && !--this.wN) this.g.children.forEach(function (m) { m.visible = false; });
    this.stars.forEach(function (s) { if (!s.on) return; s.t += dt; k = s.t / s.dur; if (k >= 1) { s.on = s.m.visible = false; return; } if (self.follow && self.follow.s === s) { s.m.position.x = pos.x + self.follow.x; s.m.position.y = pos.y + 0.62; s.m.position.z = pos.z + self.follow.z; } s.u.uK.value = 1 - Math.pow(1 - k, 3); s.u.uSz.value = s.sz; s.u.uA.value = Math.min(1, k * 14) * (1 - es((k - 0.3) / 0.7)); });
    this.wv.forEach(function (W) {
      if (!W.on) return; W.t += dt; var t = W.t, a = c01(t / 0.95), b = c01(t / 0.6); if (a >= 1) { W.on = W.gm.visible = W.wm.visible = false; return; }
      W.gm.visible = true; W.gu.uK.value = 1 - Math.pow(1 - c01(t / 0.5), 2.2); W.gu.uA.value = 1 - es((a - 0.45) / 0.55); W.wm.visible = b < 1;
      W.wu.uR0.value = W.R * (0.1 + 0.84 * (1 - Math.pow(1 - c01(t / 0.5), 2.2))); W.wu.uH.value = 1.05 * (0.45 + 0.75 * Math.sin(Math.min(1, b * 1.25) * PI * 0.6)); W.wu.uF.value = 2.5 + 5 * b; W.wu.uA.value = 1 - es((b - 0.5) / 0.5);
    });
    if (!this.on) return; this.t += dt; this.su.uHt.value += dt; var left = this.dur - this.t, o = c01(this.t / 0.22), wn = left < 1 ? 0.7 + 0.3 * Math.sin(this.t * 24) : 1, r = 0.80 * (1 + 0.10 * Math.exp(-this.su.uHt.value * 9)) * (0.82 + 0.18 * es(o));
    this.shell.visible = this.foot.visible = true; this.shell.position.set(pos.x, pos.y + 0.60, pos.z); this.shell.scale.set(r, r * 1.02, r); this.su.uO.value = 1 - Math.pow(1 - o, 2); this.su.uA.value = 0.92 * wn * c01(left / 0.25);
    this.foot.position.set(pos.x, pos.y + 0.03, pos.z); this.foot.scale.setScalar(1.15); this.fu.uA.value = es(o) * wn * c01(left / 0.25);
  };
  P.dispose = function () { this.o.scene.remove(this.g); this.g.traverse(function (m) { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); };
  NS.FlameGuard = FlameGuard;
})(window);
