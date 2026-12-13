/*!
 * GravityLift — 地元素特殊技能 2「巨岩搬運」：隔空舉起巨石、機關方塊、重型資源箱，帶著移動，投擲到指定位置（機關壓板）
 *
 *   物體：{ id, kind, mesh, r（半徑）, h（高度）, x, z }，靜止時是角色的圓柱碰撞（obstacle：可以加進 inter.obstacles，位置會同步）
 *   壓板：{ id, x, z, r, mesh?, on }，有物體停在上面＝啟動（onPlate(plate, on)）
 *   特效：目標被碧綠色重力光環包住懸浮（兩道旋轉光環＋光殼＋環繞光點），角色法杖和物體之間連著數條碧綠色能量絲線
 *
 * 用法：
 *   var gl = new MFChar.GravityLift({ THREE, scene, vfx, objects: [...], plates: [...], groundAt, onPlate, low });
 *   gl.find(from, yaw, range, point?)   找目標（有 point＝電腦游標：離游標最近；沒有＝面前扇形內最近）
 *   gl.lift(obj)  gl.holding  gl.update(dt, tipPos, carryPos)  gl.aim(point|null)  gl.throwTo(point)  gl.drop(pos)
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {};
  var EM = 0x2fe39a, EM_L = 0x9fffd0, EM_D = 0x0e5a34, THREADS = 5, SEG = 18;

  function GravityLift(o) {
    var THREE = this.THREE = o.THREE;
    this.o = o; this.scene = o.scene; this.vfx = o.vfx;
    this.objects = o.objects || []; this.plates = o.plates || [];
    this.holding = null; this.flying = []; this.t = 0;
    var lin = function (c) { return new THREE.Color(c).convertSRGBToLinear(); };
    this.cEm = lin(EM);
    // 重力光環：兩道旋轉光環＋半透明光殼
    var aura = this.aura = new THREE.Group(); aura.visible = false; this.scene.add(aura);
    var ringMat = new THREE.MeshBasicMaterial({ color: lin(EM_L), transparent: true, opacity: 0.85, toneMapped: false, depthWrite: false });
    this.ring1 = new THREE.Mesh(new THREE.TorusGeometry(1, 0.022, 6, 64), ringMat); aura.add(this.ring1);
    this.ring2 = new THREE.Mesh(new THREE.TorusGeometry(1, 0.016, 6, 64), ringMat.clone()); aura.add(this.ring2);
    this.ring3 = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.01, 6, 64), ringMat.clone()); this.ring3.rotation.x = Math.PI / 2; aura.add(this.ring3);
    this.shell = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, side: THREE.FrontSide,
      uniforms: { uC: { value: lin(EM) }, uT: { value: 0 } },
      vertexShader: "varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }",
      fragmentShader: "uniform vec3 uC; uniform float uT; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 2.2); float band = 0.5 + 0.5 * sin(vN.y * 14.0 - uT * 4.0); gl_FragColor = vec4(uC * 1.3, f * (0.45 + 0.25 * band)); }"
    })); aura.add(this.shell);
    // 能量絲線
    this.threads = [];
    for (var i = 0; i < THREADS; i++) {
      var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(SEG * 3), 3));
      var ln = new THREE.Line(g, new THREE.LineBasicMaterial({ color: lin(i % 2 ? EM_L : EM), transparent: true, opacity: 0.85, toneMapped: false, depthWrite: false }));
      ln.frustumCulled = false; ln.visible = false; this.scene.add(ln); this.threads.push(ln);
    }
    // 投擲預覽：拋物線＋落點圈
    var ag = new THREE.BufferGeometry(); ag.setAttribute("position", new THREE.BufferAttribute(new Float32Array(32 * 3), 3));
    this.arc = new THREE.Line(ag, new THREE.LineDashedMaterial({ color: lin(EM_L), dashSize: 0.18, gapSize: 0.12, transparent: true, opacity: 0.9, toneMapped: false, depthTest: false }));
    this.arc.frustumCulled = false; this.arc.visible = false; this.arc.renderOrder = 19; this.scene.add(this.arc);
    this.land = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: lin(EM_L), transparent: true, opacity: 0.9, toneMapped: false, depthTest: false }));
    this.land.visible = false; this.land.renderOrder = 19; this.scene.add(this.land);
    // 目標提示圈（瞄準時）
    this.mark = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: lin(EM), transparent: true, opacity: 0.8, toneMapped: false, depthWrite: false }));
    this.mark.visible = false; this.scene.add(this.mark);
    this.objects.forEach(function (ob) { this.settle(ob); }, this);
  }
  var P = GravityLift.prototype;

  P.groundAt = function (x, z) { var g = this.o.groundAt ? this.o.groundAt(x, z) : 0; return g == null ? 0 : g; };
  /** 物體停在地上：同步位置、碰撞 */
  P.settle = function (ob) {
    ob.y = this.groundAt(ob.x, ob.z);
    ob.mesh.position.set(ob.x, ob.y, ob.z);
    if (ob.obstacle) { ob.obstacle.x = ob.x; ob.obstacle.z = ob.z; ob.obstacle.r = ob.r; ob.obstacle.h = ob.h; ob.obstacle.y = ob.y; }
    this.checkPlates();
  };
  /** 找目標：point（游標）＝離游標最近（1.5 m 內）；否則＝面前 70° 扇形內最近，再不然最近的 */
  P.find = function (from, yaw, range, point) {
    var best = null, bs = 1e9, near = null, nd = 1e9;
    for (var i = 0; i < this.objects.length; i++) {
      var ob = this.objects[i]; if (ob === this.holding || ob.flying) continue;
      var dx = ob.x - from.x, dz = ob.z - from.z, d = Math.hypot(dx, dz); if (d > range + ob.r) continue;
      if (point) { var pd = Math.hypot(ob.x - point.x, ob.z - point.z) - ob.r; if (pd < 1.5 && pd < bs) { bs = pd; best = ob; } continue; }
      var ang = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - yaw), Math.cos(Math.atan2(dx, dz) - yaw)));
      if (ang < 0.62 && d < bs) { bs = d; best = ob; }
      if (d < nd) { nd = d; near = ob; }
    }
    return best || (point ? null : near);
  };
  /** 範圍內可以選的物體：from 周圍 range 公尺內（扣掉舉著、飛行中的） */
  P.inRange = function (from, range) {
    var self = this; return this.objects.filter(function (ob) { return ob !== self.holding && !ob.flying && Math.hypot(ob.x - from.x, ob.z - from.z) <= range + ob.r; });
  };
  /** 選擇時：範圍內每個物體腳下都有淡淡的圈（可以選的），選中的那個是亮圈 */
  P.showCandidates = function (list) {
    var THREE = this.THREE; this.cands = this.cands || [];
    for (var i = 0; i < Math.max(this.cands.length, (list || []).length); i++) {
      var m = this.cands[i];
      if (!m) { m = new THREE.Mesh(new THREE.RingGeometry(0.85, 0.93, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: this.cEm, transparent: true, opacity: 0.35, toneMapped: false, depthWrite: false })); this.scene.add(m); this.cands.push(m); }
      var ob = list && list[i];
      m.visible = !!ob; if (ob) { var s = ob.r + 0.25; m.scale.set(s, 1, s); m.position.set(ob.x, ob.y + 0.025, ob.z); }
    }
  };
  P.showMark = function (ob) {
    if (!ob) { this.mark.visible = false; return; }
    this.mark.visible = true; var s = ob.r + 0.25; this.mark.scale.set(s, 1, s); this.mark.position.set(ob.x, ob.y + 0.03, ob.z);
  };
  P.lift = function (ob) {
    this.holding = ob; ob.held = true; ob.vy = 0; ob.liftT = 0; ob.spin = 0;
    if (ob.obstacle) ob.obstacle.r = 0;                              // 舉起來時不擋路
    this.aura.visible = true; this.threads.forEach(function (l) { l.visible = true; });
    var s = Math.max(ob.r, ob.h * 0.6) + 0.25; this.aura.scale.setScalar(s);
    if (this.vfx) this.vfx.shockwave({ pos: new this.THREE.Vector3(ob.x, ob.y + 0.05, ob.z), color: EM, r0: 0.3, r1: ob.r + 1.2, dur: 0.5, opacity: 0.8 });
    this.mark.visible = false;
    this.checkPlates();
  };
  /** 投擲預覽：point＝null 隱藏 */
  P.aim = function (point) {
    var ob = this.holding;
    if (!ob || !point) { this.arc.visible = this.land.visible = false; return; }
    var y1 = this.groundAt(point.x, point.z), path = this.path(ob.mesh.position, new this.THREE.Vector3(point.x, y1, point.z), ob);
    var pa = this.arc.geometry.attributes.position;
    for (var i = 0; i < 32; i++) { var p = path(i / 31); pa.setXYZ(i, p.x, p.y + ob.h * 0.5, p.z); }
    pa.needsUpdate = true; this.arc.computeLineDistances(); this.arc.visible = true;
    var plate = this.plateAt(point.x, point.z);
    this.land.visible = true; this.land.position.set(point.x, y1 + 0.04, point.z); var s = Math.max(1, (ob.r + 0.1) / 0.5); this.land.scale.set(s, 1, s);
    this.land.material.color.copy(plate ? (this.cGold || (this.cGold = new this.THREE.Color(0xffe08a).convertSRGBToLinear())) : (this.cEmL || (this.cEmL = new this.THREE.Color(EM_L).convertSRGBToLinear())));   // 落在壓板上＝金色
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
    this.flying.push(ob); this.release(); return true;
  };
  /** 放下（取消、跳躍、換造型）：輕輕放在 pos */
  P.drop = function (pos) {
    var ob = this.holding; if (!ob) return;
    if (pos) this.throwTo(pos); else { ob.held = false; this.release(); this.settle(ob); }
  };
  P.release = function () {
    this.holding = null; this.aura.visible = false; this.arc.visible = this.land.visible = false;
    this.threads.forEach(function (l) { l.visible = false; });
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
      this.ring1.rotation.set(this.t * 1.3, this.t * 0.7, 0.4); this.ring2.rotation.set(-this.t * 0.9, 0.6, this.t * 1.1); this.ring3.rotation.z = this.t * 0.5;
      this.shell.material.uniforms.uT.value = this.t;
      if (vfx && Math.random() < dt * (this.o.low ? 18 : 34)) {   // 環繞的碧綠光點
        var a = Math.random() * 6.28, rr = this.aura.scale.x * 1.05;
        vfx._spawn(c.x + Math.cos(a) * rr, c.y + (Math.random() - 0.5) * rr, c.z + Math.sin(a) * rr, -Math.sin(a) * 0.8, 0.3, Math.cos(a) * 0.8, 0.5 + Math.random() * 0.4, 0.09, 0.02, this.cEm, this.cDk || (this.cDk = new THREE.Color(EM_D)), 1, -0.2, 1);
      }
      // 能量絲線：法杖尖 → 物體表面，各自下垂、波動
      for (var i = 0; i < THREADS; i++) {
        var pa = this.threads[i].geometry.attributes.position, ph = i * 1.7, end = new THREE.Vector3(
          c.x + Math.cos(ph + this.t * 0.8) * this.aura.scale.x * 0.7, c.y + Math.sin(ph * 1.3) * this.aura.scale.x * 0.5, c.z + Math.sin(ph + this.t * 0.8) * this.aura.scale.x * 0.7);
        for (var s = 0; s < SEG; s++) {
          var u = s / (SEG - 1), sag = Math.sin(u * Math.PI) * (0.25 + 0.1 * Math.sin(this.t * 3 + ph));
          var wig = Math.sin(u * 9 + this.t * 7 + ph) * 0.05 * Math.sin(u * Math.PI);
          pa.setXYZ(s, tipPos.x + (end.x - tipPos.x) * u + wig, tipPos.y + (end.y - tipPos.y) * u - sag + wig, tipPos.z + (end.z - tipPos.z) * u - wig);
        }
        pa.needsUpdate = true; this.threads[i].material.opacity = 0.55 + 0.35 * Math.sin(this.t * 6 + ph);
      }
    }
    // 投擲中
    for (var n = this.flying.length - 1; n >= 0; n--) {
      var f = this.flying[n], fl = f.fly; fl.t += dt / fl.dur;
      var p = fl.path(Math.min(1, fl.t)); f.mesh.position.copy(p); f.mesh.rotation.x += dt * 4;
      if (fl.t >= 1) {                                                // 落地：震動、塵土、裂紋光環
        f.flying = false; f.fly = null; this.flying.splice(n, 1);
        f.x = fl.to.x; f.z = fl.to.z; f.mesh.rotation.x = 0; this.settle(f);
        if (vfx) {
          vfx.shockwave({ pos: new THREE.Vector3(f.x, f.y + 0.04, f.z), color: 0x8f7458, r0: 0.3, r1: f.r + 1.4, dur: 0.5, opacity: 0.8 });
          vfx.burst({ pos: new THREE.Vector3(f.x, f.y + 0.1, f.z), count: this.o.low ? 14 : 26, speed: [0.8, 2.4], life: [0.4, 0.8], size: [0.14, 0.05], color: [0xb49a78, 0x6a5440], up: 1.2, drag: 2, grav: -4 });
        }
        if (this.o.onLand) this.o.onLand(f);
      }
    }
  };
  P.dispose = function () {
    var sc = this.scene; [this.aura, this.arc, this.land, this.mark].concat(this.threads).forEach(function (m) { sc.remove(m); });
  };

  NS.GravityLift = GravityLift;
})(window);
