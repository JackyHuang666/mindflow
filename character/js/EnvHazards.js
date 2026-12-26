/*!
 * EnvHazards — 環境負面效果與機關（可放進任何地圖）：泥沼（移動變慢）、火徑（每秒灼燒）、擺錘（撞到會被擊飛並受傷）
 *   效果發生前先問 player.absorb(種類)：水元素「柔水化勁」期間會化解掉
 *   var h = new MFChar.EnvHazards({ THREE, parent, player, vfx, low, onStrike: function ({ name, x, z, dmg }) {} });
 *   地面高度不是 0 的地圖傳 y（腳下的地面高度），泥沼、火徑就畫在那個高度
 *   h.swamp({ x, z, w, d, slow })   h.fire({ x, z, w, d, dps })   h.pendulum({ x, z, len, amp, period, dmg })
 *   h.wash(中心, inFan(x, z, 半徑), 秒數, 回呼)  被水沖到的火徑熄滅、泥沼變清水，時間到恢復（柔水化勁的水掌）；h.dirty()＝還沒被沖洗的區域；h.over＝腳下是哪種區域（沖洗過也算）
 *   h.update(dt) → 這一格每秒灼燒多少（0＝沒有，交給生命值系統扣血）；h.inside.swamp / fire
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, PI = Math.PI;
  var V = "varying vec2 vU; varying vec3 vW; void main(){ vU = uv; vec4 q = modelMatrix * vec4(position,1.0); vW = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }";
  var NOISE = "float h2(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); } float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); } float edge(vec2 u){ vec2 d = min(u, 1.0 - u); return smoothstep(0.0, 0.1, min(d.x, d.y) + (ns(u * 14.0) - 0.5) * 0.06); }";
  var MUD = "uniform float uT; varying vec2 vU; varying vec3 vW;" + NOISE + "void main(){ vec2 p = vW.xz; float n = ns(p * 1.6 + vec2(uT * 0.06, uT * 0.04)), m = ns(p * 4.5 - vec2(uT * 0.05, 0.0)); vec3 c = mix(vec3(0.045, 0.035, 0.015), vec3(0.13, 0.12, 0.045), n * 0.7 + m * 0.3); c += vec3(0.16, 0.18, 0.10) * smoothstep(0.62, 0.7, n) * (1.0 - smoothstep(0.7, 0.78, n)); float e = edge(vU); if (e < 0.02) discard; gl_FragColor = vec4(c, e * 0.96);\n#include <encodings_fragment>\n}";
  var EMB = "uniform float uT; varying vec2 vU; varying vec3 vW;" + NOISE + "void main(){ vec2 p = vW.xz; float n = ns(p * 2.4) * 0.6 + ns(p * 6.0) * 0.4, k = 1.0 - smoothstep(0.0, 0.10, abs(n - 0.5)); float g = 0.65 + 0.35 * sin(uT * 2.4 + n * 12.0); vec3 c = vec3(0.035, 0.018, 0.014) + vec3(1.0, 0.24, 0.03) * k * g * 1.1 + vec3(0.9, 0.55, 0.12) * pow(k, 5.0) * g * 0.7; float e = edge(vU); if (e < 0.02) discard; gl_FragColor = vec4(c, e);\n#include <encodings_fragment>\n}";
  // uW：被水沖洗的程度。泥沼 → 清淺的水；火徑 → 熄滅的濕炭
  var WU = "uniform float uW; ", WM = " vec3 wc = vec3(0.03, 0.20, 0.27) + vec3(0.25, 0.50, 0.50) * pow(1.0 - abs(ns(p * 3.2 + vec2(uT * 0.5, -uT * 0.35)) - ns(p * 3.2 - vec2(uT * 0.4, uT * 0.5))), 14.0); c = mix(c, wc, uW);", WE = " c = mix(c, vec3(0.022, 0.024, 0.028) + 0.035 * n, uW);";
  MUD = WU + MUD.replace("float e = edge(vU);", WM + " float e = edge(vU);").replace("e * 0.96", "e * mix(0.96, 0.62, uW)"); EMB = WU + EMB.replace("float e = edge(vU);", WE + " float e = edge(vU);");
  function EnvHazards(o) { this.over = {}; this.Y = o.y || 0; this.o = o; this.zones = []; this.pens = []; this.T = 0; this.inside = {}; }
  var P = EnvHazards.prototype;
  P.pad = function (q, fs, y) { var T = this.o.THREE, m = new T.Mesh(new T.PlaneGeometry(q.w, q.d).rotateX(-PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uT: { value: Math.random() * 9 }, uW: { value: 0 } }, vertexShader: V, fragmentShader: fs })); m.position.set(q.x, y + this.Y, q.z); m.renderOrder = 2; this.o.parent.add(m); return m; };
  P.swamp = function (q) {
    var T = this.o.THREE, m = this.pad(q, MUD, 0.025), bm = new T.MeshStandardMaterial({ color: new T.Color(0x6a6234).convertSRGBToLinear(), roughness: 0.25 }), g = new T.SphereGeometry(1, 12, 8, 0, PI * 2, 0, PI / 2), bub = [];
    for (var i = 0; i < 6; i++) { var b = new T.Mesh(g, bm); this.o.parent.add(b); bub.push({ m: b, t: Math.random() * 2, x: 0, z: 0 }); }
    this.zones.push({ k: "swamp", q: q, m: m, bub: bub }); return this;
  };
  P.fire = function (q) { this.zones.push({ k: "fire", q: q, m: this.pad(q, EMB, 0.03) }); return this; };
  P.pendulum = function (q) {
    var T = this.o.THREE, col = function (h) { return new T.Color(h).convertSRGBToLinear(); }, wood = new T.MeshStandardMaterial({ color: col(0x7a5a3a), roughness: 0.85 }), st = new T.MeshStandardMaterial({ color: col(0x77818c), roughness: 0.75 }), iron = new T.MeshStandardMaterial({ color: col(0x4a4f58), roughness: 0.4, metalness: 0.5 }), g = new T.Group(), H = q.len + 0.65, S = q.span || 2.3;
    var add = function (geo, m, x, y, z, p) { var a = new T.Mesh(geo, m); a.position.set(x, y, z); a.castShadow = a.receiveShadow = true; (p || g).add(a); return a; };
    [-S, S].forEach(function (x) { add(new T.CylinderGeometry(0.11, 0.15, H, 8), wood, x, H / 2, 0); }); add(new T.CylinderGeometry(0.1, 0.1, S * 2 + 0.4, 8).rotateZ(PI / 2), wood, 0, H, 0);
    var arm = new T.Group(); arm.position.y = H; g.add(arm); add(new T.CylinderGeometry(0.035, 0.035, q.len, 6), iron, 0, -q.len / 2, 0, arm); add(new T.DodecahedronGeometry(0.42, 1), st, 0, -q.len, 0, arm); add(new T.TorusGeometry(0.4, 0.05, 8, 24), iron, 0, -q.len, 0, arm);
    g.position.set(q.x, 0, q.z); this.o.parent.add(g); this.pens.push({ q: q, arm: arm, H: H, t: 0, cd: 0, x: q.x, y: 0, z: q.z }); return this;
  };
  P.dirty = function () { return this.zones.filter(function (Z) { return !(Z.off > 0); }).map(function (Z) { return { x: Z.q.x, z: Z.q.z }; }); };
  P.wash = function (c, inFan, sec, cb) {
    var o = this.o, YY = this.Y; this.zones.forEach(function (Z) {
      if (Z.off > sec - 1.5) return; var q = Z.q, x = Math.max(q.x - q.w / 2, Math.min(q.x + q.w / 2, c.x)), z = Math.max(q.z - q.d / 2, Math.min(q.z + q.d / 2, c.z)); if (!inFan(x, z, 0) && !inFan(q.x, q.z, 0)) return; Z.off = sec; if (cb) cb(Z.k, q.x, q.z);
      if (Z.k === "fire" && o.vfx) for (var i = 0; i < (o.low ? 8 : 18); i++) o.vfx.burst({ pos: new o.THREE.Vector3(q.x + (Math.random() - 0.5) * q.w, YY + 0.15, q.z + (Math.random() - 0.5) * q.d), count: 1, speed: [0.1, 0.5], life: [0.8, 1.6], size: [0.45, 0.9], color: [0xf4fbff, 0xb8c8d0], up: 0.9, drag: 0.8, alpha: 0.5 });      // 蒸氣
    });
  };
  P.update = function (dt) {
    var self = this, o = this.o, YY = this.Y, pl = o.player, C = pl.controller, p = C.pos, SZ = NS.SlowZones, dps = 0, slow = 1; this.T += dt; this.inside.swamp = this.inside.fire = this.over.swamp = this.over.fire = false;
    this.zones.forEach(function (Z) {
      var q = Z.q, k = SZ ? SZ.at(q.x, YY + 0.2, q.z) : 1, d2 = dt * k; Z.m.material.uniforms.uT.value += d2; if (Z.off > 0) Z.off -= dt; var UW = Z.m.material.uniforms.uW, cl = Z.off > 0; UW.value += ((cl ? 1 : 0) - UW.value) * Math.min(1, dt * (cl ? 7 : 2.5));
      if (Z.bub) Z.bub.forEach(function (b) { b.t += d2; if (b.t > 1.6) { b.t = -Math.random() * 1.5; b.x = q.x + (Math.random() - 0.5) * q.w * 0.75; b.z = q.z + (Math.random() - 0.5) * q.d * 0.75; b.r = 0.06 + Math.random() * 0.09; } var s = b.t > 0 && b.t < 1.4 ? b.r * Math.sqrt(b.t / 1.4) : 0; b.m.visible = s > 0.005 && !cl; b.m.position.set(b.x, YY + 0.02, b.z); b.m.scale.set(s, s * 0.8, s); });
      if (Z.k === "fire" && !cl && o.vfx && Math.random() < d2 * (o.low ? 12 : 26)) o.vfx.burst({ pos: new o.THREE.Vector3(q.x + (Math.random() - 0.5) * q.w * 0.85, YY + 0.08, q.z + (Math.random() - 0.5) * q.d * 0.85), count: 1, speed: [0.05, 0.3], life: [0.45, 0.9], size: [0.2, 0.03], color: [0xffd27a, 0xff4a10], up: 1.5, drag: 0.8 });
      if (Math.abs(p.x - q.x) > q.w / 2 - 0.1 || Math.abs(p.z - q.z) > q.d / 2 - 0.1 || p.y > YY + 0.25 || p.y < YY - 1) return;
      self.over[Z.k] = true; if (cl) return; self.inside[Z.k] = true; if (pl.absorb && pl.absorb(Z.k)) return; if (Z.k === "swamp") slow = Math.min(slow, q.slow || 0.5); else dps = Math.max(dps, q.dps || 8);
    });
    C.envScale = slow;
    this.pens.forEach(function (E) {
      var q = E.q; E.t += dt * (SZ ? SZ.at(q.x, 1, q.z) : 1); if (E.cd > 0) E.cd -= dt; var a = (q.amp || 0.95) * Math.sin(E.t / q.period * PI * 2); E.arm.rotation.z = a; E.x = q.x + Math.sin(a) * q.len; E.y = E.H - Math.cos(a) * q.len; E.z = q.z;
      if (E.cd <= 0 && Math.hypot(p.x - E.x, p.z - E.z) < 0.68 && p.y < E.y + 0.45 && p.y + 1 > E.y - 0.45) { E.cd = 1.1; self.struck = true; if (o.onStrike) o.onStrike({ name: "擺錘", x: E.x, z: E.z, dmg: q.dmg || 10 }); }
    });
    return dps;
  };
  NS.EnvHazards = EnvHazards;
})(window);
