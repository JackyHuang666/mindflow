/*!
 * LightBridge — 光元素特殊技能 4「創世光橋」：光磚（可以走的地面）＋特效；光筆模式與操作在 CharacterSkillSystem 的 type: "bridge"
 *
 *   var br = new MFChar.LightBridge({ THREE, scene, vfx, low });
 *   br.add({ x, z, h 磚面高度, h0 前一塊的高度, yaw 走向 }, 秒)   先畫出網格輪廓，SOLID 秒後凝聚成可以走的光磚
 *   br.heightAt(x, z, 最高, 外擴)   → 這一點可以踩的磚面高度，沒有＝null（最高：只算不高於這個高度的磚）
 *   br.laser(起點, 終點 或 null)     指尖到筆尖的金色雷射；br.update(dt)；br.count()；br.clear()；br.dispose()
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, E = NS.EarthCataclysm, MAX = 160, L = 0.25, W = 1.4, H = 0.16, SOLID = 0.35, FADE = 0.6; if (!E) return;
  var COL = E.NOISE + "const vec3 WHT = vec3(1.0, 0.97, 0.88); const vec3 GLD = vec3(1.0, 0.62, 0.10); const vec3 DGD = vec3(0.45, 0.20, 0.01); ";
  /* 光磚：aB＝(出現多久, 剩幾秒, 亂數, 長度)。先由雷射掃出輪廓與網格線，再凝聚成半透明白金方塊；快消失時閃爍，最後化成光點 */
  var BV = "attribute vec4 aB; attribute vec3 aS; varying float vS; varying vec3 vP, vN, vV; varying vec4 vB; varying vec3 vW; void main(){ vP = position; vB = aB; vec3 p = position; vS = aS.z; p.x *= aB.w; p.y *= " + H + "; p.z *= " + W + "; p.x += p.z * (position.x > 0.0 ? aS.y : aS.x); vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0); vW = wp.xyz; vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }";
  var BF = COL + "uniform float uT; varying vec3 vP, vN, vV; varying vec4 vB; varying vec3 vW; varying float vS; void main(){ float age = vB.x, left = vB.y; float sw = age / 0.16, x = vP.x + 0.5; if (x > sw) discard; vec3 sz = vec3(vB.w, " + H + ", " + W + "), q = (0.5 - abs(vP)) * sz, an = abs(vP) * 2.0; float top = step(0.98, an.y), ed; bool e0 = mod(vS, 2.0) > 0.5, e1 = vS > 1.5; if (vP.x < 0.0 ? !e0 : !e1) q.x = 9.0; if (an.y > 0.98) ed = min(q.x, q.z); else if (an.x > 0.98) ed = min(q.y, q.z); else ed = min(q.x, q.y);" +
    " float aa = fwidth(ed) * 1.2 + 0.001, line = 1.0 - smoothstep(0.018, 0.018 + aa, ed), gx = abs(fract(vP.z * " + W + " / 0.28) - 0.5) * 0.28, grid = (1.0 - smoothstep(0.004, 0.004 + aa, abs(gx - 0.14))) * top;" +
    " float k = smoothstep(0.16, " + SOLID + ", age), out_ = clamp(left / " + FADE + ", 0.0, 1.0), n = fbm(vW.xz * 2.6 + vec2(vB.z, uT * 0.25)), fr = pow(1.0 - abs(dot(vN, vV)), 2.5); float ds = smoothstep(0.0, 0.25, k * 1.25 - n * 0.6) * smoothstep(0.0, 0.3, out_ * 1.3 - n * 0.5); float warn = left < 3.0 ? 0.62 + 0.38 * cos((3.0 - left) * (5.0 + (3.0 - left) * 3.0)) : 1.0;" +
    " float flash = exp(-pow((age - " + SOLID + ") * 7.0, 2.0)) * 0.75, sh = pow(0.5 + 0.5 * sin((vW.x + vW.z) * 1.7 - uT * 2.2), 10.0) * 0.35 * top; float body = (0.50 + 0.16 * n + 0.22 * fr + 0.12 * (1.0 - top)) * ds * warn; float ln = max(line, grid * 0.60 * (1.0 - 0.35 * k)) * (0.35 + 0.65 * out_); float tip = exp(-pow((x - sw) * 9.0, 2.0)) * step(age, 0.2);" +
    " float a = clamp(max(max(body, ln * (0.75 + 0.25 * warn)), max(tip, flash * ds)), 0.0, 0.96); if (a < 0.008) discard; vec3 c = mix(vec3(1.0, 0.88, 0.62), WHT, clamp(0.45 + 0.4 * n + fr * 0.4 + sh, 0.0, 1.0)) * (0.80 + 0.20 * top); c = mix(c, mix(GLD, vec3(1.0, 0.80, 0.30), 0.4 * k), ln * 0.92); c = mix(c, WHT, clamp(tip + flash + sh * 0.6, 0.0, 1.0)); gl_FragColor = vec4(c * a, a * 0.92); }";
  /* 雷射：aQ＝(沿線 0～1, 寬度 ±1) */
  var LV = "attribute vec2 aQ; uniform vec3 uP, uQ; varying vec2 vQ; void main(){ vQ = aQ; vec3 p = mix(uP, uQ, aQ.x), d = normalize(uQ - uP + vec3(0.00001)), s = normalize(cross(d, cameraPosition - p) + vec3(0.0, 0.00001, 0.0)); gl_Position = projectionMatrix * viewMatrix * vec4(p + s * aQ.y * mix(0.035, 0.075, aQ.x), 1.0); }";
  var LF = COL + "uniform float uA, uT, uL; varying vec2 vQ; void main(){ float v = abs(vQ.y), m = vQ.x * uL, core = 1.0 - smoothstep(0.16, 0.34, v), gl = exp(-v * v * 5.0), n = fbm(vec2(m * 2.0 - uT * 16.0, vQ.y * 2.0)); float a = clamp(max(core, gl * (0.45 + 0.5 * n)), 0.0, 0.97) * uA * (1.0 - smoothstep(0.85, 1.0, v)); if (a < 0.006) discard; gl_FragColor = vec4(mix(GLD, WHT, core * (0.65 + 0.35 * n)) * a, a * 0.9); }";
  /* 筆尖：四芒星光點 */
  var SV = "varying vec2 vQ; void main(){ vQ = position.xy; vec4 m = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); m.xy += position.xy * 0.34; m.z += 0.1; gl_Position = projectionMatrix * m; }";
  var SF = COL + "uniform float uA, uT; varying vec2 vQ; void main(){ float r = length(vQ); if (r > 1.0) discard; float a = atan(vQ.y, vQ.x) + uT, ry = pow(abs(cos(a * 2.0)), 18.0) * pow(1.0 - r, 1.6), g = exp(-r * r * 22.0); float al = clamp(max(g, ry), 0.0, 0.97) * uA * (0.85 + 0.15 * sin(uT * 40.0)); if (al < 0.006) discard; gl_FragColor = vec4(mix(GLD, WHT, clamp(g * 1.5 + ry * 0.4, 0.0, 1.0)) * al, al * 0.9); }";

  function LightBridge(o) {
    var T = o.THREE, i, q = [], p = [], ix = [], g; this.o = o; this.list = []; this.tm = { value: 0 }; this.g = new T.Group(); this.g.name = "LightBridge"; this.g.userData.mfFx = true; o.scene.add(this.g);
    g = new T.BoxGeometry(1, 1, 1); this.at = new T.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.at.setUsage(T.DynamicDrawUsage); g.setAttribute("aB", this.at); this.as = new T.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); this.as.setUsage(T.DynamicDrawUsage); g.setAttribute("aS", this.as); var mt = E.glowMaterial(T, BV, BF, { uT: this.tm }); mt.side = T.FrontSide; this.im = new T.InstancedMesh(g, mt, MAX); this.im.instanceMatrix.setUsage(T.DynamicDrawUsage); this.im.frustumCulled = false; this.im.renderOrder = 10; this.im.count = 0; this.im.visible = false; this.g.add(this.im);
    for (i = 0; i <= 12; i++) { p.push(0, 0, 0, 0, 0, 0); q.push(i / 12, -1, i / 12, 1); if (i < 12) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); } g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); g.setAttribute("aQ", new T.Float32BufferAttribute(q, 2)); g.setIndex(ix);
    this.lu = { uT: this.tm, uA: { value: 0 }, uL: { value: 1 }, uP: { value: new T.Vector3() }, uQ: { value: new T.Vector3() } }; this.lm = new T.Mesh(g, E.glowMaterial(T, LV, LF, this.lu)); this.su = { uT: this.tm, uA: { value: 0 } }; this.sm = new T.Mesh(new T.PlaneGeometry(2, 2), E.glowMaterial(T, SV, SF, this.su)); [this.lm, this.sm].forEach(function (m) { m.frustumCulled = false; m.renderOrder = 21; m.visible = false; this.g.add(m); }, this);
    this.M = new T.Matrix4(); this.V = new T.Vector3(); this.pt = 0;
  }
  var P = LightBridge.prototype; LightBridge.STEP = L; LightBridge.MAX = MAX;
  P.count = function () { return this.list.length; };
  P.add = function (b, life) {
    if (this.list.length >= MAX) this.list.shift(); b.t = 0; b.life = life; b.c = Math.cos(b.yaw); b.s = Math.sin(b.yaw); b.len = L; b.k0 = b.k1 = 0; b.fl = Math.abs(b.h - b.h0) > 0.02 ? 3 : b.n % 2 ? 2 : 3; b.rnd = b.prev ? b.prev.rnd : Math.random() * 20;
    if (b.prev) {      // 和前一塊共用斜切的接縫：彎道沒有缺口
      var p = b.prev, mx = p.s + b.s, mz = p.c + b.c, ml = Math.hypot(mx, mz); p.end = false; if (p.fl === 2 || (p.fl === 3 && Math.abs(p.h - p.h0) <= 0.02)) p.fl = p.n % 2 ? 0 : 1; b.fl = b.fl === 2 ? 2 : 3; if (ml > 0.6) { mx /= ml; mz /= ml; p.k1 = cut(mx, mz, p); b.k0 = cut(mx, mz, b); } b.prev = null; } b.end = true; this.list.push(b); return b;
  };
  function cut(mx, mz, b) { var x = mx * b.s + mz * b.c, z = -mx * b.c + mz * b.s; return Math.max(-0.9, Math.min(0.9, -z / Math.max(0.2, x))); }
  /** 離 (x, z) 最近的橋身中線：{ x, z, d 距離, r 可以走到多靠邊, end 在橋的兩端外面 }；沒有同高的光磚＝null */
  P.nearest = function (x, z, y) {
    var best = null, i, b, dx, dz, u, px, pz, d; for (i = 0; i < this.list.length; i++) { b = this.list[i]; if (b.t < SOLID || b.t > b.life || b.h > y + 0.6 || b.h < y - 3) continue; dx = b.x1 - b.x0; dz = b.z1 - b.z0; u = ((x - b.x0) * dx + (z - b.z0) * dz) / (dx * dx + dz * dz); px = b.x0 + dx * Math.max(0, Math.min(1, u)); pz = b.z0 + dz * Math.max(0, Math.min(1, u)); d = Math.hypot(x - px, z - pz); if (!best || d < best.d - 1e-6) best = { x: px, z: pz, d: d, r: W / 2 - 0.10, end: (u > 1 && b.end) || (u < 0 && b.n === 0) }; } return best;
  };
  /** 上樓梯的磚：前段很快升到磚面，走起來順、看起來仍是一階一階 */
  P.heightAt = function (x, z, lim, pad, skip) {      // skip：不算這一筆畫的磚（畫線時不會疊到自己上面）
    var best = null, i, b, dx, dz, u, v, h; pad = pad || 0;
    for (i = 0; i < this.list.length; i++) {
      b = this.list[i]; if (b.t < SOLID || b.t > b.life || b.h > lim + 0.3 || (skip && b.st === skip)) continue; dx = x - b.x; dz = z - b.z; u = dx * b.s + dz * b.c; v = dx * b.c - dz * b.s; if (Math.abs(v) > W / 2 + pad || u < -b.len / 2 - v * b.k0 - pad - 0.02 || u > b.len / 2 - v * b.k1 + pad + 0.02) continue;
      h = b.h; if (Math.abs(b.h - b.h0) > 0.02) h = b.h0 + (b.h - b.h0) * Math.max(0, Math.min(1, (u + b.len / 2) / b.len / 0.5)); if (h <= lim && (best == null || h > best)) best = h;
    } return best;
  };
  P.laser = function (a, b) { this.on = !!b; if (!b) return; this.lu.uP.value.copy(a); this.lu.uQ.value.copy(b); this.lu.uL.value = a.distanceTo(b); this.sm.position.copy(b); };
  P.update = function (dt) {
    var A = this.at.array, D = this.as.array, i, b, n = 0, e = this.M.elements, v = this.o.vfx, T = this.o.THREE; this.tm.value += dt;
    for (i = this.list.length - 1; i >= 0; i--) {
      b = this.list[i]; var t0 = b.t; b.t += dt;
      if (v && t0 < SOLID && b.t >= SOLID && i % (this.o.low ? 6 : 2) === 0) v.burst({ pos: new T.Vector3(b.x, b.h, b.z), count: this.o.low ? 2 : 5, speed: [0.3, 1.3], life: [0.4, 0.8], size: [0.07, 0.015], color: [0xffffff, 0xffcf5a], up: 0.7, drag: 2 });
      if (v && t0 < b.life && b.t >= b.life && i % (this.o.low ? 4 : 2) === 0) v.burst({ pos: new T.Vector3(b.x, b.h, b.z), count: this.o.low ? 3 : 7, speed: [0.2, 0.9], life: [0.7, 1.4], size: [0.09, 0.015], color: [0xffffff, 0xffcf5a], up: 1.1, drag: 1.2 });
      if (b.t > b.life + FADE) this.list.splice(i, 1);
    }
    for (i = 0; i < this.list.length; i++, n++) { b = this.list[i]; e[0] = b.s; e[1] = 0; e[2] = b.c; e[3] = 0; e[4] = 0; e[5] = 1; e[6] = 0; e[7] = 0; e[8] = -b.c; e[9] = 0; e[10] = b.s; e[11] = 0; e[12] = b.x; e[13] = b.h - H / 2; e[14] = b.z; e[15] = 1; this.M.toArray(this.im.instanceMatrix.array, n * 16); A[n * 4] = b.t; A[n * 4 + 1] = b.life + FADE - b.t; A[n * 4 + 2] = b.rnd; A[n * 4 + 3] = b.len; D[n * 3] = b.k0; D[n * 3 + 1] = b.k1; D[n * 3 + 2] = b.fl; }
    this.im.count = n; this.im.visible = n > 0 || this.wN > 0; if (n) { this.im.instanceMatrix.needsUpdate = true; this.at.needsUpdate = this.as.needsUpdate = true; }
    var a = this.lu.uA.value; a += ((this.on ? 1 : 0) - a) * Math.min(1, dt * 14); if (!this.on && a < 0.02) a = 0; this.lu.uA.value = this.su.uA.value = a; this.lm.visible = this.sm.visible = a > 0 || this.wN > 0;
    if (this.on && v && (this.pt -= dt) <= 0) { this.pt = this.o.low ? 0.12 : 0.04; v.burst({ pos: this.lu.uQ.value.clone(), count: 1, speed: [0.4, 1.6], life: [0.3, 0.7], size: [0.08, 0.015], color: [0xffffff, 0xffc83a], up: 0.4, drag: 1.6 }); }
    if (this.wN > 0) this.wN--;
  };
  P.warm = function () { if (this.warmed) return; this.warmed = true; this.wN = 3; };
  P.clear = function () { this.list.length = 0; this.on = false; this.lu.uA.value = 0; this.im.count = 0; this.im.visible = this.lm.visible = this.sm.visible = false; };
  P.dispose = function () { this.clear(); this.o.scene.remove(this.g); this.g.children.forEach(function (m) { m.geometry.dispose(); m.material.dispose(); }); };
  NS.LightBridge = LightBridge;
})(window);
