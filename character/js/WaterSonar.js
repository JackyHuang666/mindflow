/*!
 * WaterSonar — 水元素特殊技能 2「靈泉聲納」：以自身為中心發出全向水波聲納
 *
 *   三圈細膩的深藍色音波環往外擴散到 radius（10 m）；波前碰到目標時，在目標上空折射出一個發光水滴標記，
 *   角色身邊同時出現指向該目標的 3D 方向指標（小水晶箭頭，跟著角色與目標移動），持續 mark 秒後淡出
 *
 *   目標 items：[{ key, type: "enemy"|"trap"|"goal", pos: function () { return {x, y, z}; }, h, onHit? }]
 *     水滴標記一律水藍色，方向指標依類型上色：enemy＝敵人（珊瑚紅）、trap＝陷阱（琥珀）、goal＝任務目標（金色）；onHit 在波前碰到時呼叫（例如讓隱藏物件顯形）
 *
 * 用法：
 *   var so = new MFChar.WaterSonar({ THREE, scene, vfx, low });
 *   so.charge(center, on)            蓄力中：腳下聚攏的水波
 *   so.fire(center, radius, items, { mark: 8 }) → 範圍內目標數
 *   so.update(dt, playerPos)
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {};
  var TINT = { enemy: 0xff7a6a, trap: 0xffb84a, goal: 0xffe27a };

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
    if (!on) { if (this.chg) this.chg.visible = false; return; }
    if (!this.chg) { this.chg = new THREE.Mesh(this.gRing, this.ringMat()); this.chg.renderOrder = 16; this.scene.add(this.chg); this.chgT = 0; }
    this.chg.visible = true; this.chg.position.set(c.x, c.y + 0.05, c.z);
  };

  P.fire = function (c, R, items, p) {
    p = Object.assign({ mark: 8 }, p || {});
    var THREE = this.THREE, self = this, rings = [], n = 0;
    for (var i = 0; i < 3; i++) {                                     // 三圈音波：一圈在腳邊、一圈在胸口、一圈在頭頂上方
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
    if (this.vfx) this.vfx.burst({ pos: new THREE.Vector3(c.x, c.y + 1, c.z), count: this.o.low ? 8 : 16, speed: [0.6, 1.6], life: [0.3, 0.6], size: [0.08, 0.02], color: [0xd8fbff, 0x2f7ad8], up: 0.2, drag: 2.5 });
    return n;
  };

  /** 波前碰到目標：空中折射出水滴標記＋角色身邊的方向指標 */
  P.mark = function (it, dur) {
    var THREE = this.THREE;
    if (it.noMark) { if (it.onHit) it.onHit(it); return; }           // 只要顯形、不放標記（例如隱形道路）
    var old = this.marks.filter(function (k) { return k.key === it.key; })[0];
    if (old) { old.until = this.t + dur; return; }                    // 已經標記：延長時間
    var tint = new THREE.Color(TINT[it.type] || TINT.goal).convertSRGBToLinear();
    var drop = new THREE.Mesh(this.gDrop, new THREE.MeshBasicMaterial({ color: this.cDrop, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));   // 水滴一律水藍色（類型看方向指標的顏色）
    var halo = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.35, 32), new THREE.MeshBasicMaterial({ color: this.cCyan, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    var arrow = new THREE.Mesh(this.gArrow, new THREE.MeshBasicMaterial({ color: tint, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    drop.renderOrder = halo.renderOrder = arrow.renderOrder = 20;
    this.scene.add(drop); this.scene.add(halo); this.scene.add(arrow);
    var q = it.pos();
    if (this.vfx) this.vfx.burst({ pos: new THREE.Vector3(q.x, (q.y || 0) + (it.h || 1.4) + 0.5, q.z), count: this.o.low ? 5 : 10, speed: [0.4, 1.1], life: [0.3, 0.6], size: [0.08, 0.02], color: [0xd8fbff, 0x5fe6ff], up: 0.2, drag: 2.5 });
    this.marks.push({ key: it.key, it: it, drop: drop, halo: halo, arrow: arrow, t: 0, until: this.t + dur, a: 0 });
    if (it.onHit) it.onHit(it);
  };

  P.clearMark = function (k) {
    var self = this;
    [k.drop, k.halo, k.arrow].forEach(function (m) { self.scene.remove(m); m.material.dispose(); if (m === k.halo) m.geometry.dispose(); });
  };

  P.update = function (dt, me) {
    var THREE = this.THREE, self = this;
    this.t += dt;
    if (this.chg && this.chg.visible) {                               // 蓄力：水波從外往內收
      this.chgT = (this.chgT + dt) % 0.8; var k = 1 - this.chgT / 0.8;
      this.chg.scale.setScalar(0.3 + k * 1.6); this.chg.material.uniforms.uA.value = 1 - k * 0.7; this.chg.material.uniforms.uT.value = this.t;
    }
    for (var i = this.waves.length - 1; i >= 0; i--) {
      var W = this.waves[i]; W.t += dt;
      W.rings.forEach(function (r) {
        var k = Math.max(0, Math.min(1, (W.t - r.delay) / W.dur)), e = 1 - Math.pow(1 - k, 2);
        r.m.scale.setScalar(Math.max(0.2, e * W.R)); r.m.material.uniforms.uA.value = k <= 0 ? 0 : (1 - k * k) * 0.9; r.m.material.uniforms.uT.value = self.t;
      });
      var front = (1 - Math.pow(1 - Math.min(1, W.t / W.dur), 2)) * W.R;
      W.items.forEach(function (x) { if (!x.done && front >= x.d) { x.done = true; self.mark(x.it, W.mark); } });
      if (W.t > W.dur + 0.4) { W.rings.forEach(function (r) { self.scene.remove(r.m); r.m.material.dispose(); }); this.waves.splice(i, 1); }
    }
    for (var j = this.marks.length - 1; j >= 0; j--) {
      var K = this.marks[j], q = K.it.pos(); K.t += dt;
      var want = q && this.t < K.until ? 1 : 0;
      K.a = want ? Math.min(1, K.a + dt / 0.25) : Math.max(0, K.a - dt / 0.6);
      if (!q || K.a <= 0 && !want) { this.clearMark(K); this.marks.splice(j, 1); continue; }
      var y = (q.y || 0) + (K.it.h || 1.4) + 0.55 + Math.sin(K.t * 2.4) * 0.06, pop = Math.min(1, K.t / 0.3);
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
