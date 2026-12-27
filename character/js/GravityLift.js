/*!
 * GravityLift — 地元素特殊技能 2「巨岩搬運」：隔空舉起巨石、機關方塊、重型資源箱，帶著移動，投擲到指定位置（機關壓板）
 *
 *   物體：{ id, kind, mesh, r（半徑）, h（高度）, x, z }，靜止時是角色的圓柱碰撞（obstacle：可以加進 inter.obstacles，位置會同步）
 *   壓板：{ id, x, z, r, mesh?, on }，有物體停在上面＝啟動（onPlate(plate, on)）
 *   特效：從地裡拔起（裂地），被六邊形晶體光殼與兩道符文光環包住，碎岩繞著轉；法杖和物體之間連著五道流光；砸地時地面裂開、碎岩四濺
 *
 * 用法：
 *   var gl = new MFChar.GravityLift({ THREE, scene, vfx, objects: [...], plates: [...], groundAt, onPlate, low });
 *   gl.find(from, yaw, range, point?)   找目標（有 point＝電腦游標：離游標最近；沒有＝面前扇形內最近）
 *   gl.lift(obj)  gl.holding  gl.update(dt, tipPos, carryPos)  gl.aim(point|null)  gl.throwTo(point)  gl.drop(pos)
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {};
  var EM = 0x2fe39a, EM_L = 0x9fffd0, EM_D = 0x0e5a34, THREADS = 5;

  function GravityLift(o) {
    var THREE = this.THREE = o.THREE;
    this.o = o; this.scene = o.scene; this.vfx = o.vfx;
    this.objects = o.objects || []; this.plates = o.plates || [];
    this.holding = null; this.flying = []; this.t = 0;
    var lin = function (c) { return new THREE.Color(c).convertSRGBToLinear(); };
    this.cEm = lin(EM);
    var fx = this.fx = o.fx, E = NS.EarthCataclysm;
    // 重力光環：六邊形晶體光殼＋兩道刻著符文的光環＋被帶起來的碎岩
    var aura = this.aura = new THREE.Group(); aura.visible = false; aura.userData.mfFx = true; this.scene.add(aura);
    this.su = { uT: fx.tm, uA: { value: 0.8 }, uArmor: { value: 0 }, uHit: { value: 0 }, uForm: { value: 0 } };
    this.shell = new THREE.Mesh(NS.EarthWard.crystalGeo(THREE), NS.EarthWard.crystalMat(THREE, this.su)); this.shell.renderOrder = 18; aura.add(this.shell);
    this.ringM = E.glowMaterial(THREE, "varying vec2 vQ; void main(){ vQ = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      E.NOISE + "uniform float uT, uA; varying vec2 vQ; float ln(float d, float w, float aa){ return 1.0 - smoothstep(w - aa, w + aa, abs(d)); } void main(){ float r = length(vQ), th = atan(vQ.y, vQ.x) / 6.2831853, aa = fwidth(r) * 0.8 + 0.001; float L = max(ln(r - 1.20, 0.012, aa), ln(r - 1.06, 0.008, aa)); float k = fract(th * 24.0), id = floor(fract(th) * 24.0); float g = h21(vec2(id, 3.0)); float y = (r - 1.13) / 0.05; float gl = max(ln(k - 0.35 - g * 0.3, 0.07, 0.04) * step(abs(y), 0.8), ln(y - (g - 0.5) * 1.2, 0.2, 0.12) * step(abs(k - 0.5), 0.28)); L = max(L, gl * 0.9);" +
      " float hd = pow(fract(th - uT * 0.35), 5.0); float band = smoothstep(1.05, 1.06, r) * smoothstep(1.21, 1.20, r); float a = max(L * (0.55 + 0.45 * hd), band * (0.42 + 0.40 * hd)); vec3 c = mix(vec3(0.03, 0.42, 0.26), vec3(0.84, 1.0, 0.93), clamp(L * 0.62 + hd * 0.6, 0.0, 1.0)); a *= uA; gl_FragColor = vec4(c * a, a * 0.9); }", { uT: fx.tm, uA: { value: 0 } });
    var rg = new THREE.RingGeometry(1.04, 1.22, 72);
    this.ring1 = new THREE.Mesh(rg, this.ringM); this.ring2 = new THREE.Mesh(rg, this.ringM); this.ring2.scale.setScalar(1.17); [this.ring1, this.ring2].forEach(function (m) { m.renderOrder = 19; aura.add(m); });
    var NR = this.NR = o.low ? 8 : 15; this.orbM = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), fx.stoneMat(0.16), NR); this.orbM.castShadow = !o.low; this.orbM.frustumCulled = false; this.orbM.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.orbM.visible = false; this.orbM.userData.mfFx = true; this.scene.add(this.orbM);
    this.orb = []; for (var i = 0; i < NR; i++) this.orb.push({ a: i * 2.39996, r: 1.18 + (i * 0.37 % 1) * 0.42, y: ((i * 0.618) % 1 - 0.5) * 1.1, s: 0.045 + (i * 0.29 % 1) * 0.075, w: 0.7 + (i * 0.53 % 1) * 0.7 });
    this.D = new THREE.Object3D();
    // 能量流光：法杖尖 → 巨石
    this.threads = fx.ribbon(THREADS, { w: 0.085, sag: 0.28, wig: 0.05 });
    // 投擲預覽：流動的拋物線＋六邊形落點
    this.arc = fx.ribbon(1, { w: 0.075, dash: 1.6, top: true });
    this.land = fx.reticle({ on: 1, top: true });
    // 目標提示框（瞄準時）
    this.mark = fx.reticle({ on: 1 });
    this.objects.forEach(function (ob) { this.settle(ob); }, this);
  }
  var P = GravityLift.prototype;

  P.groundAt = function (x, z) { var g = this.o.groundAt ? this.o.groundAt(x, z) : 0; return g == null ? 0 : g; };
  /** 物體停在地上：同步位置、碰撞 */
  P.settle = function (ob) {
    if (ob.asleep) return;                                         // 3D 學院的石頭：還在原位，沒有自己的網格（world-boulders.js）
    ob.y = this.groundAt(ob.x, ob.z);
    ob.mesh.position.set(ob.x, ob.y, ob.z);
    if (ob.obstacle) { ob.obstacle.x = ob.x; ob.obstacle.z = ob.z; ob.obstacle.r = ob.r; ob.obstacle.h = ob.h; ob.obstacle.y = ob.y; }
    if (ob.onState) ob.onState("down");
    this.checkPlates();
  };
  /** 找目標：point（游標）＝離游標最近（1.5 m 內）；否則＝面前 70° 扇形內最近，再不然最近的 */
  P.find = function (from, yaw, range, point) {
    var best = null, bs = 1e9, near = null, nd = 1e9;
    for (var i = 0; i < this.objects.length; i++) {
      var ob = this.objects[i]; if (ob === this.holding || ob.flying) continue;
      var dx = ob.x - from.x, dz = ob.z - from.z, d = Math.hypot(dx, dz); if (d > range + ob.r || Math.abs((ob.y || 0) - (from.y || 0)) > 5) continue;
      if (point) { var pd = Math.hypot(ob.x - point.x, ob.z - point.z) - ob.r; if (pd < 1.5 && pd < bs) { bs = pd; best = ob; } continue; }
      var ang = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - yaw), Math.cos(Math.atan2(dx, dz) - yaw)));
      if (ang < 0.62 && d < bs) { bs = d; best = ob; }
      if (d < nd) { nd = d; near = ob; }
    }
    return best || (point ? null : near);
  };
  /** 範圍內可以選的物體：from 周圍 range 公尺內（扣掉舉著、飛行中的） */
  P.inRange = function (from, range) {
    var self = this; return this.objects.filter(function (ob) { return ob !== self.holding && !ob.flying && Math.hypot(ob.x - from.x, ob.z - from.z) <= range + ob.r && !(Math.abs((ob.y || 0) - (from.y || 0)) > 5); });      // 高低差超過 5 公尺（橋下、上層島）不算
  };
  /** 選擇時：範圍內每個物體腳下都有淡淡的圈（可以選的），選中的那個是亮圈 */
  P.showCandidates = function (list) {
    this.cands = this.cands || [];
    for (var i = 0; i < Math.max(this.cands.length, (list || []).length); i++) {
      var m = this.cands[i];
      if (!m) { m = this.fx.reticle({ on: 0, a: 0.75 }); this.cands.push(m); }
      var ob = list && list[i];
      m.visible = !!ob; if (ob) { var s = ob.r + 0.25; m.scale.set(s, 1, s); m.position.set(ob.x, ob.y + 0.025, ob.z); }
    }
  };
  P.showMark = function (ob) {
    if (!ob) { this.mark.visible = false; return; }
    this.mark.visible = true; var s = ob.r + 0.32; this.mark.scale.set(s, 1, s); this.mark.position.set(ob.x, ob.y + 0.03, ob.z);
  };
  P.lift = function (ob) {
    if (ob.wake) ob.wake(); if (ob.onState) ob.onState("up");
    this.holding = ob; ob.held = true; ob.vy = 0; ob.liftT = 0; ob.spin = 0;
    if (ob.obstacle) ob.obstacle.r = 0;                              // 舉起來時不擋路
    this.aura.visible = this.threads.visible = this.orbM.visible = true; this.liftY = ob.y;
    var s = Math.max(ob.r, ob.h * 0.6) + 0.25; this.aura.scale.setScalar(s);
    this.fx.mark({ x: ob.x, y: ob.y, z: ob.z }, ob.r + 0.95, { dur: 2.2, hot: 1.3 }); this.fx.chunks({ x: ob.x, y: ob.y, z: ob.z }, 8, { r0: ob.r * 0.8, r1: ob.r + 0.2, speed: [0.2, 0.8], up: [1.6, 3.0], size: [0.04, 0.09] });   // 從地裡拔起來
    this.mark.visible = false;
    this.checkPlates();
  };
  /** 投擲預覽：point＝null 隱藏 */
  P.aim = function (point) {
    var ob = this.holding;
    if (!ob || !point) { this.arc.visible = this.land.visible = false; return; }
    var y1 = this.groundAt(point.x, point.z), a = ob.mesh.position, u = this.arc.u, d = Math.hypot(point.x - a.x, point.z - a.z);
    u.uA.value.set(a.x, a.y + ob.h * 0.5, a.z); u.uB.value.set(point.x, y1 + 0.05, point.z); u.uPar.value = 0.9 + d * 0.12 + ob.h * 0.25; u.uLen.value = d + 1; this.arc.visible = true;   // 和 path() 同一條拋物線（畫在物體中心）
    var plate = this.plateAt(point.x, point.z);
    this.land.visible = true; this.land.position.set(point.x, y1 + 0.04, point.z); var s = Math.max(0.62, ob.r + 0.25); this.land.scale.set(s, 1, s);
    if (plate) this.land.u.uK.value.set(1.0, 0.78, 0.30); else this.land.u.uK.value.set(0.10, 0.82, 0.50);   // 落在壓板上＝金色
  };
  /** 拋物線：從 a 到 b，頂點高出 1.2～2.5 m */
  P.path = function (a, b) {
    var d = Math.hypot(b.x - a.x, b.z - a.z), H = 0.9 + d * 0.12, out = new this.THREE.Vector3();
    return function (u) { out.set(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u + 4 * H * u * (1 - u), a.z + (b.z - a.z) * u); return out; };
  };
  P.throwTo = function (point) {
    var ob = this.holding; if (!ob) return false;
    var THREE = this.THREE, y1 = this.groundAt(point.x, point.z), a = ob.mesh.position.clone(), b = new THREE.Vector3(point.x, y1, point.z);
    var d = Math.hypot(b.x - a.x, b.z - a.z);
    ob.fly = { path: this.path(a, b, ob), t: 0, dur: 0.45 + d * 0.06, to: b }; ob.flying = true; ob.held = false;
    this.flying.push(ob);
    var c = { x: a.x, y: a.y + ob.h * 0.3, z: a.z }, sp = d / ob.fly.dur * 0.55;                                     // 環繞的碎岩跟著甩出去
    this.fx.chunks(c, 9, { r0: ob.r * 0.6, r1: ob.r + 0.3, h: ob.h * 0.6, speed: [0.2, 0.9], up: [0.8, 2.6], size: [0.045, 0.1], dir: { x: (b.x - a.x) / (d || 1) * sp, z: (b.z - a.z) / (d || 1) * sp }, floor: this.groundAt(a.x, a.z) });
    this.release(); return true;
  };
  /** 放下（取消、跳躍、換造型）：輕輕放在 pos */
  P.drop = function (pos) {
    var ob = this.holding; if (!ob) return;
    if (pos) this.throwTo(pos); else { ob.held = false; this.release(); this.settle(ob); }
  };
  P.release = function () {
    this.holding = null; this.aura.visible = false; this.arc.visible = this.land.visible = false;
    this.threads.visible = this.orbM.visible = false;
  };
  P.plateAt = function (x, z) { for (var i = 0; i < this.plates.length; i++) { var p = this.plates[i]; if (Math.hypot(p.x - x, p.z - z) < p.r) return p; } return null; };
  /** 壓板：有物體（不是舉在空中的）停在上面＝啟動 */
  P.checkPlates = function () {
    for (var i = 0; i < this.plates.length; i++) {
      var pl = this.plates[i], on = false;
      for (var k = 0; k < this.objects.length; k++) { var ob = this.objects[k]; if (!ob.held && !ob.flying && Math.hypot(ob.x - pl.x, ob.z - pl.z) < pl.r) { on = true; break; } }
      if (on !== !!pl.on) { pl.on = on; if (this.o.onPlate) this.o.onPlate(pl, on); }
    }
  };

  /** 每幀：carryPos＝舉著時物體要飄到的位置（角色前上方）；tipPos＝能量絲線起點（法杖尖） */
  P.update = function (dt, tipPos, carryPos) {
    this.t += dt;
    var THREE = this.THREE, ob = this.holding, vfx = this.vfx;
    if (ob) {
      ob.liftT = Math.min(1, ob.liftT + dt / 0.5);
      var m = ob.mesh.position, k = 1 - Math.exp(-(ob.liftT < 1 ? 5 : 8) * dt);
      var bob = Math.sin(this.t * 2.4) * 0.08;
      m.x += (carryPos.x - m.x) * k; m.z += (carryPos.z - m.z) * k; m.y += (carryPos.y + bob - m.y) * k;
      ob.x = m.x; ob.z = m.z; ob.y = m.y;
      ob.mesh.rotation.y += dt * 0.6; ob.mesh.rotation.z = Math.sin(this.t * 1.7) * 0.08;
      // 光環
      var c = new THREE.Vector3(m.x, m.y + ob.h * 0.5, m.z);
      this.aura.position.copy(c);
      var T = this.t, sc = this.aura.scale.x, lt = ob.liftT, D = this.D, k2 = 1 - Math.pow(1 - lt, 3), gy = this.liftY - c.y;
      this.ring1.rotation.set(1.25 + Math.sin(T * 0.7) * 0.12, 0.35, T * 0.5); this.ring2.rotation.set(1.75, -0.45 + Math.sin(T * 0.6) * 0.1, -T * 0.4);
      this.ringM.uniforms.uA.value = lt; this.su.uForm.value = Math.min(1, this.su.uForm.value + dt / 0.6); if (lt < 0.1) this.su.uForm.value = 0; this.su.uHit.value = Math.max(0, 1 - lt * 1.4); this.shell.rotation.y = T * 0.25;
      for (var i = 0; i < this.NR; i++) {                            // 碎岩：從地面被吸起來，繞著巨石轉
        var q = this.orb[i], an = q.a + T * q.w, kk = Math.max(0, Math.min(1, lt * 1.5 - (i % 5) * 0.1)), rr = q.r * sc * (0.75 + 0.25 * kk), yy = q.y * sc + Math.sin(T * 1.6 + q.a) * 0.05;
        D.position.set(c.x + Math.cos(an) * rr, c.y + yy * kk + (1 - kk) * Math.min(0, gy) * (1 - k2), c.z + Math.sin(an) * rr); D.rotation.set(T * q.w * 1.6 + i, T * q.w + i, 0); D.scale.set(q.s * 1.15, q.s * 0.85, q.s).multiplyScalar(Math.max(0.001, kk)); D.updateMatrix(); this.orbM.setMatrixAt(i, D.matrix);
      }
      this.orbM.instanceMatrix.needsUpdate = true;
      if (vfx && Math.random() < dt * (this.o.low ? 8 : 18)) {       // 往上飄的碧綠光點
        var a = Math.random() * 6.28, r1 = sc * Math.random();
        vfx._spawn(c.x + Math.cos(a) * r1, c.y - sc * 0.8, c.z + Math.sin(a) * r1, -Math.sin(a) * 0.4, 0.7, Math.cos(a) * 0.4, 0.6 + Math.random() * 0.4, 0.06, 0.01, this.cEm, this.cDk || (this.cDk = new THREE.Color(EM_D)), 1, -0.2, 1);
      }
      // 流光：法杖尖 → 光殼表面的五個點（慢慢繞）
      var tu = this.threads.u; tu.uA.value.copy(tipPos); tu.uB.value.copy(c); tu.uLen.value = Math.max(1.2, c.distanceTo(tipPos)); tu.uAl.value = lt; tu.uSag.value = 0.12 + tu.uLen.value * 0.07;
      for (i = 0; i < THREADS; i++) { var ph = i * 1.257 + T * 0.7; tu.uOff.value[i].set(Math.cos(ph) * sc * 0.72, Math.sin(ph * 1.3 + i) * sc * 0.5, Math.sin(ph) * sc * 0.72); }
    }
    // 投擲中
    for (var n = this.flying.length - 1; n >= 0; n--) {
      var f = this.flying[n], fl = f.fly; fl.t += dt / fl.dur;
      var p = fl.path(Math.min(1, fl.t)); f.mesh.position.copy(p); f.mesh.rotation.x += dt * 4;
      if (fl.t >= 1) {                                                // 落地：震動、塵土、裂紋光環
        f.flying = false; f.fly = null; this.flying.splice(n, 1);
        f.x = fl.to.x; f.z = fl.to.z; f.mesh.rotation.x = 0; this.settle(f);
        if (vfx) {
          var fp = { x: f.x, y: f.y, z: f.z };                       // 砸地：地面裂開、碎岩往外噴、塵土貼地推開
          this.fx.mark(fp, f.r + 1.55, { dur: 2.8, hot: 1.0, shock: 1.2 }); this.fx.chunks(fp, 20, { r0: f.r * 0.7, r1: f.r + 0.15, speed: [1.2, 3.2], up: [1.6, 4.2], size: [0.05, 0.14] }); this.fx.shake(0.09, 0.32);
          vfx.burst({ pos: new THREE.Vector3(f.x, f.y + 0.1, f.z), count: this.o.low ? 12 : 24, speed: [1.6, 3.2], life: [0.45, 0.95], size: [0.20, 0.42], color: [0xb49a78, 0x7a6248], up: 0.35, drag: 3.2 });
        }
        if (this.o.onLand) this.o.onLand(f);
      }
    }
  };
  P.dispose = function () {
    var sc = this.scene; [this.aura, this.orbM].forEach(function (m) { sc.remove(m); });
  };

  NS.GravityLift = GravityLift;
})(window);
