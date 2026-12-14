/*!
 * EarthPulse — 地元素特殊技能 4「大地脈衝」：向四周發出震地波，震碎周圍的礦石與採集物，並把半徑內的資源掉落物吸到角色身上
 *
 *   採集點 nodes：{ id, kind: "ore"|"herb", name, x, z, mesh }，震碎後一段時間（respawn 秒）長回來
 *   掉落物 drops：震碎時噴出（每個採集點 2～3 個），或場景本來就有的（addDrop）；脈衝範圍內的掉落物化成碧綠光飛進角色體內
 *   特效：地面擴散的碧綠色地震波紋（同心圓 shader）＋震波＋碎石；飛行的資源拖著碧綠光尾
 *
 * 用法：
 *   var ep = new MFChar.EarthPulse({ THREE, scene, vfx, nodes, groundAt, target: function () { return 角色胸口位置; }, onCollect: function (kind, n) {}, low });
 *   ep.fire(center, radius) → { nodes: 震碎數, drops: 吸取數 }；o.onPulse(center, radius) → 外部震碎數（例如水晶礦脈，波紋到達時由外部自己處理碎裂）
 *   ep.update(dt)
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {};
  var EM = 0x2fe39a, EM_L = 0x9fffd0;

  function EarthPulse(o) {
    var THREE = this.THREE = o.THREE;
    this.o = o; this.scene = o.scene; this.vfx = o.vfx;
    this.nodes = o.nodes || []; this.drops = []; this.t = 0; this.waves = [];
    var lin = function (c) { return new THREE.Color(c).convertSRGBToLinear(); };
    this.cEm = lin(EM); this.cEmL = lin(EM_L);
    this.gOre = new THREE.OctahedronGeometry(0.11, 0); this.gHerb = new THREE.ConeGeometry(0.07, 0.18, 5);
    this.mOre = new THREE.MeshStandardMaterial({ color: lin(0x7fd8b0), roughness: 0.35, metalness: 0.1, emissive: lin(0x0e5a34), emissiveIntensity: 0.4 });
    this.mHerb = new THREE.MeshStandardMaterial({ color: lin(0x6fbf4a), roughness: 0.8 });
    this.mGlow = new THREE.MeshBasicMaterial({ color: lin(EM_L), toneMapped: false });
    var self = this;
    this.nodes.forEach(function (n) { n.alive = true; n.respawnT = 0; n.base = n.mesh.scale.clone(); });
    (o.drops || []).forEach(function (d) { self.addDrop(d.kind, d.x, d.z); });
  }
  var P = EarthPulse.prototype;
  P.groundAt = function (x, z) { var g = this.o.groundAt ? this.o.groundAt(x, z) : 0; return g == null ? 0 : g; };

  /** 地上加一個資源掉落物 */
  P.addDrop = function (kind, x, z, pop) {
    var THREE = this.THREE, m = new THREE.Mesh(kind === "herb" ? this.gHerb : this.gOre, kind === "herb" ? this.mHerb : this.mOre);
    m.castShadow = true; var y = this.groundAt(x, z);
    m.position.set(x, y + 0.1, z); this.scene.add(m);
    var d = { kind: kind, mesh: m, x: x, z: z, state: "ground", t: 0 };
    if (pop) { var a = Math.random() * 6.28, sp = 1 + Math.random() * 1.4; d.state = "pop"; d.vx = Math.cos(a) * sp; d.vz = Math.sin(a) * sp; d.vy = 3 + Math.random() * 1.5; }
    this.drops.push(d); return d;
  };

  /** 地震波紋：同心圓從中心往外擴散 */
  P.wave = function (c, R) {
    var THREE = this.THREE, m = new THREE.Mesh(new THREE.CircleGeometry(R + 0.4, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      uniforms: { uC: { value: this.cEm }, uT: { value: 0 }, uR: { value: R + 0.4 } },
      vertexShader: "varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: "uniform vec3 uC; uniform float uT; uniform float uR; varying vec2 vP;" +
        "void main(){ float d = length(vP) / uR; float front = uT * 1.35;" +
        " float ring = 0.0; for (int i = 0; i < 3; i++) { float f = front - float(i) * 0.12; ring += smoothstep(0.022, 0.0, abs(d - f)) * step(0.0, f) * (1.0 - float(i) * 0.3); }" +
        " float trail = smoothstep(front - 0.45, front, d) * step(d, front) * 0.07;" +
        " float fade = 1.0 - smoothstep(0.75, 1.0, uT); float edge = 1.0 - smoothstep(0.9, 1.0, d);" +
        " gl_FragColor = vec4(uC * 1.4, (ring * 0.9 + trail) * fade * edge); }"
    }));
    m.position.set(c.x, c.y + 0.03, c.z); m.renderOrder = 16; this.scene.add(m);
    this.waves.push({ mesh: m, t: 0 });
  };

  /** 發出脈衝：範圍內的採集點震碎、掉落物吸過來 */
  P.fire = function (c, R) {
    var THREE = this.THREE, vfx = this.vfx, self = this, broke = 0, pulled = 0;
    this.wave(c, R);
    if (vfx) {
      vfx.shockwave({ pos: new THREE.Vector3(c.x, c.y + 0.05, c.z), color: EM, r0: 0.3, r1: R, dur: 0.6, opacity: 0.9 });
      vfx.shockwave({ pos: new THREE.Vector3(c.x, c.y + 0.05, c.z), color: 0x9a7a58, r0: 0.2, r1: 2.2, dur: 0.45, opacity: 0.8 });
      vfx.burst({ pos: new THREE.Vector3(c.x, c.y + 0.1, c.z), count: this.o.low ? 12 : 22, speed: [0.8, 2.2], life: [0.3, 0.6], size: [0.12, 0.04], color: [0xb49a78, 0x6a5440], up: 1.2, drag: 2 });
    }
    this.shakeT = 0.3;
    this.nodes.forEach(function (n) {
      if (!n.alive || Math.hypot(n.x - c.x, n.z - c.z) > R) return;
      var delay = Math.hypot(n.x - c.x, n.z - c.z) / (R * 1.35) * 0.75;   // 波紋到達時才碎
      n.breakAt = self.t + delay; n.alive = false; broke++;
    });
    this.drops.forEach(function (d) {
      if (d.state !== "ground" || Math.hypot(d.x - c.x, d.z - c.z) > R) return;
      d.state = "wait"; d.t = -Math.hypot(d.x - c.x, d.z - c.z) / (R * 1.35) * 0.75; pulled++;
    });
    if (this.o.onPulse) broke += this.o.onPulse(c, R) || 0;     // 外部的可震碎物（例如練習場的水晶礦脈）
    this.lastR = R; this.lastC = c;
    return { nodes: broke, drops: pulled };
  };

  P.shatter = function (n) {
    var THREE = this.THREE, vfx = this.vfx, y = this.groundAt(n.x, n.z);
    n.mesh.visible = false; n.respawnT = this.o.respawn || 15;
    if (vfx) vfx.burst({ pos: new THREE.Vector3(n.x, y + 0.3, n.z), count: this.o.low ? 10 : 18, speed: [1, 2.6], life: [0.4, 0.8], size: [0.13, 0.04],
      color: n.kind === "herb" ? [0x8fd06a, 0x3f7a2a] : [0xb9b3a6, 0x2fe39a], up: 1.5, drag: 1.8 });
    var k = n.kind === "herb" ? 2 : 3;
    for (var i = 0; i < k; i++) { var d = this.addDrop(n.kind, n.x, n.z, true); d.autoPull = 0.55 + i * 0.08; }   // 噴出來後立刻被吸走
  };

  P.update = function (dt) {
    this.t += dt;
    var THREE = this.THREE, vfx = this.vfx, self = this, tg = this.o.target ? this.o.target() : null;
    if (this.shakeT > 0) this.shakeT -= dt;
    for (var wv = this.waves.length - 1; wv >= 0; wv--) {
      var W = this.waves[wv]; W.t += dt / 0.9; W.mesh.material.uniforms.uT.value = W.t;
      if (W.t >= 1) { this.scene.remove(W.mesh); W.mesh.geometry.dispose(); W.mesh.material.dispose(); this.waves.splice(wv, 1); }
    }
    this.nodes.forEach(function (n) {
      if (n.breakAt != null && self.t >= n.breakAt) { n.breakAt = null; self.shatter(n); }
      if (!n.alive && n.breakAt == null && n.respawnT > 0) {      // 長回來
        n.respawnT -= dt;
        if (n.respawnT <= 0) { n.alive = true; n.mesh.visible = true; n.grow = 0; }
      }
      if (n.grow != null) { n.grow = Math.min(1, n.grow + dt / 0.6); var k = 1 - Math.pow(1 - n.grow, 3); n.mesh.scale.copy(n.base).multiplyScalar(Math.max(0.01, k)); if (n.grow >= 1) n.grow = null; }
    });
    var collected = {};
    for (var i = this.drops.length - 1; i >= 0; i--) {
      var d = this.drops[i], m = d.mesh;
      d.t += dt;
      if (d.state === "pop") {                                    // 噴出：拋物線落地
        d.vy -= 12 * dt; m.position.x += d.vx * dt; m.position.z += d.vz * dt; m.position.y += d.vy * dt; m.rotation.x += dt * 6;
        var gy = this.groundAt(m.position.x, m.position.z) + 0.1;
        if (m.position.y <= gy && d.vy < 0) { m.position.y = gy; d.state = "ground"; d.x = m.position.x; d.z = m.position.z; }
        if (d.autoPull != null && d.t >= d.autoPull) { d.state = "fly"; d.t = 0; }
      } else if (d.state === "ground") {
        m.rotation.y += dt * 0.8;
        if (d.autoPull != null && d.t >= d.autoPull) { d.state = "fly"; d.t = 0; }
      } else if (d.state === "wait") { if (d.t >= 0) { d.state = "fly"; d.t = 0; } }
      else if (d.state === "fly" && tg) {                        // 化成碧綠光飛進角色體內
        if (m.material !== this.mGlow) { m.material = this.mGlow; m.scale.setScalar(0.8); }
        var dx = tg.x - m.position.x, dy = tg.y - m.position.y, dz = tg.z - m.position.z, L = Math.hypot(dx, dy, dz);
        var sp = Math.min(14, 3 + d.t * 16), step = Math.min(L, sp * dt), arc = Math.max(0, 1 - d.t * 2) * 1.6;
        m.position.x += dx / L * step; m.position.y += dy / L * step + arc * dt; m.position.z += dz / L * step;
        m.rotation.y += dt * 10;
        if (vfx && Math.random() < dt * 40) vfx._spawn(m.position.x, m.position.y, m.position.z, 0, 0.2, 0, 0.35, 0.09, 0.01, this.cEmL, this.cEm, 2, 0, 1);
        if (L < 0.25) {                                           // 吸收
          collected[d.kind] = (collected[d.kind] || 0) + 1;
          this.scene.remove(m); this.drops.splice(i, 1);
          if (vfx) vfx.burst({ pos: new THREE.Vector3(tg.x, tg.y, tg.z), count: 5, speed: [0.3, 0.9], life: [0.2, 0.4], size: [0.08, 0.02], color: [EM_L, EM], up: 0.4, drag: 3 });
        }
      }
    }
    if (this.o.onCollect) Object.keys(collected).forEach(function (k) { self.o.onCollect(k, collected[k]); });
  };
  P.applyShake = function (camera) {
    if (!(this.shakeT > 0) || !camera) return;
    var k = this.shakeT / 0.3 * 0.05; camera.position.x += (Math.random() - 0.5) * k; camera.position.y += (Math.random() - 0.5) * k;
  };

  NS.EarthPulse = EarthPulse;
})(window);
