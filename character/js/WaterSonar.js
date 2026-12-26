/*!
 * WaterSonar — 水元素特殊技能 2「靈泉聲納」：以自身為中心發出全向水波聲納
 *
 *   三圈細膩的深藍色音波環往外擴散到 radius（10 m）；波前碰到目標時，在目標上空折射出一個發光水滴標記，
 *   角色身邊同時出現指向該目標的 3D 方向指標（小水晶箭頭，跟著角色與目標移動），持續 mark 秒後淡出
 *
 *   目標 items：[{ key, type: "enemy"|"trap"|"goal", pos: function () { return {x, y, z}; }, h, onHit? }]
 *     水滴標記與方向指標一律水藍色；type：enemy＝敵人、trap＝陷阱、goal＝任務目標；onHit 在波前碰到時呼叫（例如讓隱藏物件顯形）
 *
 * 外觀（2026-12-25 優化）：有 o.fx（WaterFX）時，三圈改成貼地翻滾的立體水浪＋一層半球水膜；標記是透亮的立體水滴、下方有水波；
 *   方向指標是三顆往目標流過去的水滴。沒有 o.fx 時用舊外觀
 * 用法：
 *   var so = new MFChar.WaterSonar({ THREE, scene, vfx, low });
 *   so.charge(center, on)            蓄力中：腳下聚攏的水波
 *   so.fire(center, radius, items, { mark: 8 }) → 範圍內目標數
 *   so.update(dt, playerPos)
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {};

  function WaterSonar(o) {
    var THREE = this.THREE = o.THREE;
    this.o = o; this.scene = o.scene; this.vfx = o.vfx; this.t = 0; this.waves = []; this.marks = [];
    var lin = function (c) { return new THREE.Color(c).convertSRGBToLinear(); };
    this.cDeep = lin(0x1446a8); this.cCyan = lin(0x5fe6ff); this.cFoam = lin(0xd8fbff);
    this.cDrop = lin(0x38c6ff);                                // 標記水滴：水藍色
    // 水滴形：LatheGeometry（下圓上尖）
    var pts = [];
    for (var i = 0; i <= 12; i++) { var a = i / 12 * Math.PI; pts.push(new THREE.Vector2(Math.sin(a) * 0.13 * (1 - 0.65 * Math.pow(i / 12, 2.2)), -Math.cos(a) * 0.13 + (i > 6 ? (i - 6) / 6 * 0.16 : 0))); }
    pts.push(new THREE.Vector2(0, 0.3));
    this.gDrop = new THREE.LatheGeometry(pts, 16);
    this.gArrow = new THREE.ConeGeometry(0.06, 0.2, 4).rotateX(Math.PI / 2);   // 尖端朝 +Z
    this.gRing = new THREE.RingGeometry(0.97, 1, 96).rotateX(-Math.PI / 2);
  }
  var P = WaterSonar.prototype;

  P.ringMat = function () {
    var THREE = this.THREE;
    return new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      uniforms: { uC: { value: this.cDeep }, uF: { value: this.cCyan }, uA: { value: 1 }, uT: { value: 0 } },
      vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: "uniform vec3 uC; uniform vec3 uF; uniform float uA; uniform float uT; varying vec3 vP;" +
        "void main(){ float a = atan(vP.z, vP.x); float w = 0.6 + 0.4 * sin(a * 18.0 + uT * 6.0);" +   // 細細的波動
        " gl_FragColor = vec4(mix(uC * 1.6, uF, 0.35 * w), uA * (0.55 + 0.45 * w)); }"
    });
  };

  /** 蓄力中：腳下往內聚攏的水波（on=false 收起） */
  P.charge = function (c, on) {
    var THREE = this.THREE;
    if (this.o.fx) {                                                  // 蓄力：水從四周往腳下收、水流繞身
      if (!on) { this.gT = 0; this.gc = null; if (this.gR) { this.gR.on = this.gR.m.visible = false; this.gR = null; } return; }
      this.gc = c; return;
    }
    if (!on) { if (this.chg) this.chg.visible = false; return; }
    if (!this.chg) { this.chg = new THREE.Mesh(this.gRing, this.ringMat()); this.chg.renderOrder = 16; this.scene.add(this.chg); this.chgT = 0; }
    this.chg.visible = true; this.chg.position.set(c.x, c.y + 0.05, c.z);
  };

  P.fire = function (c, R, items, p) {
    p = Object.assign({ mark: 8 }, p || {});
    var THREE = this.THREE, self = this, rings = [], n = 0;
    var fx = this.o.fx; for (var i = 0; i < 3; i++) {                  // 三圈音波：一圈在腳邊、一圈在胸口、一圈在頭頂上方
      if (fx) { rings.push({ w: fx.ring(c, 0.4), h: [0.62, 0.42, 0.28][i], delay: i * 0.12 }); rings[i].w.set(0.1, 0); continue; }
      var m = new THREE.Mesh(this.gRing, this.ringMat());
      m.position.set(c.x, c.y + [0.1, 0.9, 1.7][i], c.z); m.scale.setScalar(0.2); m.renderOrder = 16;
      this.scene.add(m); rings.push({ m: m, delay: i * 0.12 });
    }
    var W = { c: { x: c.x, y: c.y, z: c.z }, R: R, t: 0, dur: 1.1, rings: rings, items: [], mark: p.mark };
    (items || []).forEach(function (it) {
      var q = it.pos(); if (!q) return;
      var d = Math.hypot(q.x - c.x, q.z - c.z);
      if (d > R) return;
      n++; W.items.push({ it: it, d: d, done: false });
    });
    this.waves.push(W);
    if (this.chg) this.chg.visible = false;
    if (fx) { fx.shell(c, R * 0.62, { dur: 0.95, sy: 0.7 }); fx.ripple(c, R, { dur: 2, a: 0.8 }); fx.crown(c, 0.6, 0.8, { drops: 20 }); }
    else if (this.vfx) this.vfx.burst({ pos: new THREE.Vector3(c.x, c.y + 1, c.z), count: this.o.low ? 8 : 16, speed: [0.6, 1.6], life: [0.3, 0.6], size: [0.08, 0.02], color: [0xd8fbff, 0x2f7ad8], up: 0.2, drag: 2.5 });
    return n;
  };

  /** 波前碰到目標：空中折射出水滴標記＋角色身邊的方向指標 */
  P.mark = function (it, dur) {
    var THREE = this.THREE; if (!it.pos()) return;      // 聲納波還沒到，目標就倒下或消失了（B-55）
    if (it.noMark) { if (it.onHit) it.onHit(it); return; }           // 只要顯形、不放標記（例如隱形道路）
    var old = this.marks.filter(function (k) { return k.key === it.key; })[0];
    if (old) { old.until = this.t + dur; return; }                    // 已經標記：延長時間
    if (this.o.fx) { this.markFx(it, dur); if (it.onHit) it.onHit(it); return; }
    var drop = new THREE.Mesh(this.gDrop, new THREE.MeshBasicMaterial({ color: this.cDrop, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));   // 水滴、方向指標一律水藍色
    var halo = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.35, 32), new THREE.MeshBasicMaterial({ color: this.cCyan, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    var arrow = new THREE.Mesh(this.gArrow, new THREE.MeshBasicMaterial({ color: this.cDrop, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    drop.renderOrder = halo.renderOrder = arrow.renderOrder = 20;
    this.scene.add(drop); this.scene.add(halo); this.scene.add(arrow);
    var q = it.pos();
    if (this.vfx) this.vfx.burst({ pos: new THREE.Vector3(q.x, (q.y || 0) + (it.h || 1.4) + 0.5, q.z), count: this.o.low ? 5 : 10, speed: [0.4, 1.1], life: [0.3, 0.6], size: [0.08, 0.02], color: [0xd8fbff, 0x5fe6ff], up: 0.2, drag: 2.5 });
    this.marks.push({ key: it.key, it: it, drop: drop, halo: halo, arrow: arrow, t: 0, until: this.t + dur, a: 0 });
    if (it.onHit) it.onHit(it);
  };

  /* ---------- 新版標記：立體水滴＋水波＋流向目標的水滴 ---------- */
  var HAF = "uniform float uT, uA; varying vec2 vP; void main(){ float r = length(vP); if (r > 1.0) discard; float k = fract(uT * 0.7), k2 = fract(uT * 0.7 + 0.5); float n = 0.7 + 0.6 * vn(vP * 5.0 + uT); float a = exp(-pow((r - k) * 13.0, 2.0)) * (1.0 - k) + exp(-pow((r - k2) * 13.0, 2.0)) * (1.0 - k2); a = clamp(a * 1.3 * n, 0.0, 1.0) + (1.0 - smoothstep(0.0, 0.8, r)) * 0.22; a *= uA; gl_FragColor = vec4(water(0.5, clamp(a, 0.0, 1.0) * 0.8, 0.3) * a, a * 0.9); }";
  P.markFx = function (it, dur) {
    var T = this.THREE, fx = this.o.fx, self = this, mk = function (m, o) { m.renderOrder = o; m.frustumCulled = false; self.scene.add(m); return m; }, q = it.pos(), y = (q.y || 0) + (it.h || 1.4) + 0.5;
    if (!this.gHalo) this.gHalo = new T.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2);
    var M = { fx: true, key: it.key, it: it, t: 0, until: this.t + dur, a: 0, drop: mk(new T.Mesh(this.gDrop, fx.dropMat()), 20), halo: mk(new T.Mesh(this.gHalo, fx.mat("varying vec2 vP; void main(){ vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", HAF, { uA: { value: 0 } })), 19), flow: [] };
    var fm = fx.dropMat(); fm.uniforms.uA.value = 0; for (var i = 0; i < 3; i++) M.flow.push(mk(new T.Mesh(this.gDrop, fm), 20));
    this.marks.push(M); fx.drops({ x: q.x, y: y, z: q.z }, 12, { speed: [0.5, 1.4], up: [0.6, 1.8], floor: q.y || 0 }); fx.ripple({ x: q.x, y: q.y || 0, z: q.z }, 1.5, { dur: 1.1 });
  };
  P.poseFx = function (K, q, y, pop, me) {
    var s = 1.7 * (0.5 + 0.5 * pop + Math.sin(pop * Math.PI) * 0.35), w = Math.sin(K.t * 5) * 0.05, i, dx, dz, d;
    K.drop.position.set(q.x, y, q.z); K.drop.scale.set(s * (1 + w), s * (1 - w), s * (1 + w)); K.drop.material.uniforms.uA.value = K.a;
    K.halo.position.set(q.x, y - 0.26, q.z); K.halo.material.uniforms.uA.value = K.a; if (!me) return;
    dx = q.x - me.x; dz = q.z - me.z; d = Math.hypot(dx, dz) || 1; var dy = ((q.y || 0) + (K.it.h || 1.4) * 0.5) - (me.y + 0.9), up = Math.max(-0.3, Math.min(0.3, dy / d * 0.6)), ax = this._u || (this._u = new this.THREE.Vector3(0, 1, 0)), D = this._v || (this._v = new this.THREE.Vector3()); D.set(dx / d, up, dz / d).normalize();
    for (i = 0; i < 3; i++) { var k = (K.t * 0.85 + i / 3) % 1, r = 0.6 + 0.62 * k, z = Math.sin(Math.min(1, k * 1.25) * Math.PI * 0.5) * (k > 0.82 ? (1 - k) / 0.18 : 1), m = K.flow[i]; m.position.set(me.x + D.x * r, me.y + 0.9 + D.y * r + Math.sin(K.t * 4 + i * 2) * 0.02, me.z + D.z * r); m.quaternion.setFromUnitVectors(ax, D); m.scale.set(0.62 * z + 1e-3, 0.95 * z + 1e-3, 0.62 * z + 1e-3); }   // 尖端朝目標、一顆接一顆流過去
    K.flow[0].material.uniforms.uA.value = K.a * (d < 1.2 ? d / 1.2 : 1);
  };

  P.clearMark = function (k) {
    var self = this;
    if (k.fx) { [k.drop, k.halo].concat(k.flow).forEach(function (m) { self.scene.remove(m); m.material.dispose(); }); return; }
    [k.drop, k.halo, k.arrow].forEach(function (m) { self.scene.remove(m); m.material.dispose(); if (m === k.halo) m.geometry.dispose(); });
  };

  P.update = function (dt, me) {
    var THREE = this.THREE, self = this;
    this.t += dt;
    if (!this.gc && this.gR) { this.gR.on = this.gR.m.visible = false; this.gR = null; this.gT = 0; }      // 放開或被打斷：收掉蓄力水圈
    if (this.gc) {                                                    // 蓄力（新版）
      var fx = this.o.fx; if (!(this.gT > 0)) { this.gT = 0.75; fx.cast(0.7); this.gR = fx.ripple(this.gc, 2, { dur: 99 }); }
      this.gT -= dt; var gk = Math.max(0, this.gT / 0.75); if (this.gR) { this.gR.hold = { k: 0.15 + 0.9 * gk, a: Math.min(1, (1 - gk) * 5) * (0.35 + 0.65 * gk) }; this.gR.m.position.set(this.gc.x, this.gc.y + 0.03, this.gc.z); } this.gc = null; if (this.gT <= 0 && this.gR) { this.gR.on = this.gR.m.visible = false; this.gR = null; }
    }
    if (this.chg && this.chg.visible) {                               // 蓄力：水波從外往內收
      this.chgT = (this.chgT + dt) % 0.8; var k = 1 - this.chgT / 0.8;
      this.chg.scale.setScalar(0.3 + k * 1.6); this.chg.material.uniforms.uA.value = 1 - k * 0.7; this.chg.material.uniforms.uT.value = this.t;
    }
    for (var i = this.waves.length - 1; i >= 0; i--) {
      var W = this.waves[i]; W.t += dt;
      W.rings.forEach(function (r) {
        var k = Math.max(0, Math.min(1, (W.t - r.delay) / W.dur)), e = 1 - Math.pow(1 - k, 2);
        if (r.w) { r.w.set(Math.max(0.15, e * W.R), k <= 0 ? 0 : Math.min(1, k * 10) * (1 - k * k * k), r.h * Math.min(1, 0.3 + k * 4) * (1 - 0.45 * k)); return; }
        r.m.scale.setScalar(Math.max(0.2, e * W.R)); r.m.material.uniforms.uA.value = k <= 0 ? 0 : (1 - k * k) * 0.9; r.m.material.uniforms.uT.value = self.t;
      });
      var front = (1 - Math.pow(1 - Math.min(1, W.t / W.dur), 2)) * W.R;
      W.items.forEach(function (x) { if (!x.done && front >= x.d) { x.done = true; self.mark(x.it, W.mark); } });
      if (W.t > W.dur + 0.4) { W.rings.forEach(function (r) { if (r.w) { r.w.end(); return; } self.scene.remove(r.m); r.m.material.dispose(); }); this.waves.splice(i, 1); }
    }
    for (var j = this.marks.length - 1; j >= 0; j--) {
      var K = this.marks[j], q = K.it.pos(); K.t += dt;
      var want = q && this.t < K.until ? 1 : 0;
      K.a = want ? Math.min(1, K.a + dt / 0.25) : Math.max(0, K.a - dt / 0.6);
      if (!q || K.a <= 0 && !want) { this.clearMark(K); this.marks.splice(j, 1); continue; }
      var y = (q.y || 0) + (K.it.h || 1.4) + 0.55 + Math.sin(K.t * 2.4) * 0.06, pop = Math.min(1, K.t / 0.3);
      if (K.fx) { this.poseFx(K, q, y, pop, me); continue; }
      K.drop.position.set(q.x, y, q.z); K.drop.rotation.y += dt * 1.6; K.drop.scale.setScalar(1.4 * (0.6 + 0.4 * pop + (1 - pop) * 0.6));
      K.drop.material.opacity = 0.95 * K.a;
      K.halo.position.set(q.x, y - 0.02, q.z); K.halo.rotation.x = -Math.PI / 2;    // 水滴下方的光環，慢慢擴散
      var hk = (K.t % 1.4) / 1.4; K.halo.scale.setScalar(1 + hk * 1.6); K.halo.material.opacity = (1 - hk) * 0.7 * K.a;
      if (me) {                                                         // 方向指標：角色身邊 1 m、胸口高度，指向目標
        var dx = q.x - me.x, dz = q.z - me.z, d = Math.hypot(dx, dz) || 1, yaw = Math.atan2(dx, dz), dy = ((q.y || 0) + (K.it.h || 1.4) * 0.5) - (me.y + 1);
        K.arrow.position.set(me.x + dx / d * 1.0, me.y + 1.0 + Math.max(-0.3, Math.min(0.3, dy / d * 0.6)), me.z + dz / d * 1.0);
        K.arrow.rotation.set(-Math.atan2(dy, d), yaw, 0, "YXZ");
        K.arrow.material.opacity = 0.9 * K.a * (d < 1.2 ? d / 1.2 : 1);   // 目標就在身邊時淡掉
      }
    }
  };
  /** 目前標記中的目標數（測試、提示用） */
  P.count = function () { return this.marks.length; };

  NS.WaterSonar = WaterSonar;
})(window);
