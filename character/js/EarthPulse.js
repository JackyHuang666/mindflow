/*!
 * EarthPulse — 地元素特殊技能 4「大地脈衝」：向四周發出震地波，震碎周圍的礦石與採集物，並把半徑內的資源掉落物吸到角色身上
 *
 *   採集點 nodes：{ id, kind: "ore"|"herb", name, x, z, mesh }，震碎後一段時間（respawn 秒）長回來
 *   掉落物 drops：震碎時噴出（每個採集點 2～3 個），或場景本來就有的（addDrop）；脈衝範圍內的掉落物化成碧綠光飛進角色體內
 *   特效：六邊形石板隨兩道地震波一圈圈掀起再落下，裂縫透碧綠光＋碎岩；飛行的資源拖著碧綠光尾
 *
 * 用法：
 *   var ep = new MFChar.EarthPulse({ THREE, scene, vfx, fx（EarthFX）, nodes, groundAt, target: function () { return 角色胸口位置; }, onCollect: function (kind, n) {}, low });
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
    this.nodes = o.nodes || []; this.drops = []; this.t = 0; this.wv = null;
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

  /** 地震波：六邊形石板一圈圈掀起再落下（兩道波），地面裂縫透碧綠光；波前到達的時間＝採集點碎裂的時間 */
  var CELL = 0.66, LIFE = 1.5;
  P.build = function (R) {
    if (this.wv) { this.scene.remove(this.wv.g); this.wv.g.traverse(function (m) { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); }
    var THREE = this.THREE, E = NS.EarthCataclysm, F = NS.EarthFX, low = this.o.low, cell = low ? 0.86 : CELL, ext = 1.12, g = new THREE.Group(), slabs = [], i, j, k;
    g.userData.mfFx = true; g.visible = false; this.scene.add(g);
    for (i = -14; i <= 14; i++) for (j = -20; j <= 20; j++) for (k = 0; k < 2; k++) { var x = (i * 1.7320508 + (k ? 0.8660254 : 0)) * cell, z = (j + (k ? 0.5 : 0)) * cell, d = Math.hypot(x, z); if (d > 0.75 && d < R * 0.99) { var q = Math.sin(i * 91.7 + j * 37.3 + k * 11.1) * 43758.5; q -= Math.floor(q); slabs.push({ x: x, z: z, d: d, q: q, a: Math.atan2(z, x) }); } }
    var u = { uF: { value: 0 }, uF2: { value: 0 }, uA: { value: 0 }, uS: { value: R * ext / cell } };
    var gm = E.glowMaterial(THREE, F.FLAT_VS, E.NOISE + F.HEX + "uniform float uF, uF2, uA, uS; varying vec2 vP; float crest(float d){ return d > 0.0 ? exp(-d * 26.0) : exp(d * 5.5); }" +
      "void main(){ vec2 p = vP; float r = length(p) * " + ext.toFixed(2) + "; if (r > " + ext.toFixed(2) + ") discard; float n = fbm(p * 9.0), n2 = fbm(p * 26.0); float d1 = r - uF, d2 = r - uF2; float w = max(crest(d1), crest(d2) * 0.7 * step(0.001, uF2)); float lim = 1.0 - smoothstep(0.93 + 0.06 * n, 1.04, r); vec4 h = hexGrid(p * uS); float e = hexE(h.xy), id = h21(h.zw); float seam = 1.0 - smoothstep(0.02, 0.075, e);" +
      " float past = step(r, uF); vec3 jd = vec3(0.05, 0.66, 0.38), br = vec3(0.74, 1.0, 0.88); vec3 soil = mix(vec3(0.13, 0.10, 0.065), vec3(0.28, 0.215, 0.14), n2) * (0.75 + 0.5 * n); float dk = clamp(w * 1.25, 0.0, 1.0) * past; float a = dk * 0.94; vec3 c = soil; float sg = seam * past * clamp(w * 1.3 + 0.10, 0.0, 1.0); c = mix(c, mix(jd, br, clamp(w * 1.3 - 0.35, 0.0, 1.0)), sg); a = max(a, sg);" +
      " float ln = max(exp(-abs(d1) * 85.0), exp(-abs(d2) * 95.0) * 0.55 * step(0.001, uF2)); c = mix(c, br, ln); a = max(a, ln * 0.95); a *= uA * lim; c = c * a + jd * (exp(-abs(d1) * 14.0) * 0.45 + exp(-abs(d2) * 16.0) * 0.22 * step(0.001, uF2)) * uA * lim; if (a < 0.004) discard; gl_FragColor = vec4(c, a); }", u);
    gm.polygonOffset = true; gm.polygonOffsetFactor = -3; gm.polygonOffsetUnits = -3;
    var ground = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), gm); ground.renderOrder = 14; ground.scale.setScalar(R * ext); ground.position.y = 0.025; g.add(ground);
    var heat = { value: 1 }, rad = cell / 1.7320508, geo = new THREE.CylinderGeometry(rad * 0.86, rad * 0.97, 1, 6, 1).toNonIndexed().rotateY(Math.PI / 6).translate(0, 0.5, 0); geo.computeVertexNormals();
    var im = new THREE.InstancedMesh(geo, this.o.fx.rockMat(heat, false), slabs.length); im.castShadow = !low; im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.add(im);
    // 石板頂面的光邊
    var ga = new THREE.InstancedBufferAttribute(new Float32Array(slabs.length), 1); ga.setUsage(THREE.DynamicDrawUsage);
    var cg = new THREE.CircleGeometry(rad * 0.86, 6).rotateX(-Math.PI / 2).rotateY(0); cg.setAttribute("aG", ga);
    var cap = new THREE.InstancedMesh(cg, E.glowMaterial(THREE, "attribute float aG; varying float vG; varying vec2 vQ; void main(){ vG = aG; vQ = position.xz / " + (rad * 0.86).toFixed(4) + "; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position + vec3(0.0, 1.012, 0.0), 1.0); }",
      "varying float vG; varying vec2 vQ; void main(){ vec2 q = abs(vQ); float h = max(q.x * 0.8660254 + q.y * 0.5, q.y) / 0.8660254; float L = max(smoothstep(0.84, 0.90, h), (1.0 - smoothstep(0.04, 0.09, abs(h - 0.52))) * 0.8); vec3 c = mix(vec3(0.05, 0.62, 0.36), vec3(0.78, 1.0, 0.90), L * vG); float a = (L * 0.95 + 0.20 * (1.0 - h)) * vG; gl_FragColor = vec4(c * a, a); }", {}), slabs.length);
    cap.instanceMatrix = im.instanceMatrix; cap.frustumCulled = false; cap.renderOrder = 15; g.add(cap);
    this.wv = { g: g, u: u, ground: ground, im: im, ga: ga, heat: heat, slabs: slabs, R: R, t: 0, on: false, D: new THREE.Object3D(), ax: new THREE.Vector3() };
  };
  P.wave = function (c, R) {
    if (!this.wv || this.wv.R !== R) this.build(R);
    var W = this.wv, dy, at = this.o.fx.o.groundAt; W.on = true; W.t = 0; W.g.visible = true; W.g.position.set(c.x, c.y, c.z);
    dy = NS.EarthCataclysm.drape(this.THREE, W.ground, c, R * 1.12, at, true);
    W.slabs.forEach(function (s) { s.y = dy(s.x, s.z); }); this.poseWave();
  };
  function bump(x) { return x <= 0 || x >= 1 ? 0 : Math.sin(Math.PI * Math.pow(x, 0.62)); }                     // 快速掀起、慢慢落下
  P.poseWave = function () {
    var W = this.wv, t = W.t, R = W.R, v = R * 1.8, D = W.D, n, s, h, x, e, a1;
    W.u.uF.value = t * v / R; W.u.uF2.value = t > 0.26 ? (t - 0.26) * v / R : 0; W.u.uA.value = 1 - NS.EarthFX.smooth(0.75, LIFE, t); W.heat.value = 1.5 * Math.max(0.2, 1 - t * 0.8);
    for (n = 0; n < W.slabs.length; n++) {
      s = W.slabs[n]; x = (t - s.d / v) / (0.40 + s.q * 0.08); e = (t - 0.26 - s.d / v) / 0.34; a1 = 0.50 * (1 - 0.42 * s.d / R) * (0.72 + 0.5 * s.q); h = Math.max(bump(x), bump(e) * 0.42) * a1;
      if (h < 0.012) { D.position.set(s.x, s.y - 2, s.z); D.quaternion.set(0, 0, 0, 1); D.scale.setScalar(0.0001); W.ga.array[n] = 0; }
      else { D.position.set(s.x, s.y - 0.46 + h, s.z); W.ax.set(Math.sin(s.a), 0, -Math.cos(s.a)); D.quaternion.setFromAxisAngle(W.ax, (x < 1 ? (0.5 - x) : (0.5 - e) * 0.5) * 0.42 * (0.6 + s.q)); D.scale.set(1, 0.5, 1); W.ga.array[n] = Math.min(1, h / a1 * 1.2); }
      D.updateMatrix(); W.im.setMatrixAt(n, D.matrix);
    }
    W.im.instanceMatrix.needsUpdate = true; W.ga.needsUpdate = true;
  };

  /** 發出脈衝：範圍內的採集點震碎、掉落物吸過來 */
  P.fire = function (c, R) {
    var THREE = this.THREE, vfx = this.vfx, self = this, broke = 0, pulled = 0;
    this.wave(c, R);
    if (vfx) {
      vfx.burst({ pos: new THREE.Vector3(c.x, c.y + 0.1, c.z), count: this.o.low ? 10 : 18, speed: [1.2, 2.6], life: [0.4, 0.8], size: [0.16, 0.32], color: [0xb49a78, 0x7a6248], up: 0.4, drag: 3 });
    }
    this.o.fx.chunks(c, 14, { r0: 0.5, r1: 0.9, speed: [1.0, 2.6], up: [1.6, 3.4], size: [0.04, 0.11] });
    this.shakeT = 0.34;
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
    if (n.kind !== "herb") this.o.fx.chunks({ x: n.x, y: y, z: n.z }, 8, { r0: 0.1, r1: 0.3, h: 0.3, speed: [0.6, 1.8], up: [1.4, 3.0], size: [0.04, 0.09] });
    var k = n.kind === "herb" ? 2 : 3;
    for (var i = 0; i < k; i++) { var d = this.addDrop(n.kind, n.x, n.z, true); d.autoPull = 0.55 + i * 0.08; }   // 噴出來後立刻被吸走
  };

  P.update = function (dt) {
    this.t += dt;
    var THREE = this.THREE, vfx = this.vfx, self = this, tg = this.o.target ? this.o.target() : null;
    if (this.shakeT > 0) this.shakeT -= dt;
    if (this.wv && this.wv.on) { this.wv.t += dt; if (this.wv.t >= LIFE) { this.wv.on = false; this.wv.g.visible = false; } else this.poseWave(); }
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
    var k = this.shakeT / 0.34 * 0.075; camera.position.x += (Math.random() - 0.5) * k; camera.position.y += (Math.random() - 0.5) * k;
  };

  NS.EarthPulse = EarthPulse;
})(window);
