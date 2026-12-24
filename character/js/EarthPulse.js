/*!
 * EarthPulse — 地元素特殊技能 4「大地脈衝」：向四周發出震地波，震碎周圍的礦石與採集物，並把半徑內的資源掉落物吸到角色身上
 *
 *   採集點 nodes：{ id, kind: "ore"|"herb", name, x, z, mesh }，震碎後一段時間（respawn 秒）長回來
 *   掉落物 drops：震碎時噴出（每個採集點 2～3 個），或場景本來就有的（addDrop）；脈衝範圍內的掉落物化成碧綠光飛進角色體內
 *   特效：地面由中心往外震碎成不規則的碎塊，崩開、彈起、歪斜，縫隙透碧綠光＋碎岩塵土；最後沉回去合起來；飛行的資源拖著碧綠光尾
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

  /** 震碎地面：以角色為中心，地面裂成不規則的碎塊（越靠中心越碎），震波經過時崩開、彈起、歪斜落下，縫隙透碧綠光；最後沉回去合起來。
   *  波前到達的時間＝採集點碎裂的時間（速度 R × 1.8／秒） */
  var LIFE = 2.7, HEAL = 1.85, EXT = 1.16;
  /** 碎塊的形狀：Voronoi 分割，回傳 [{ x, z, r（大小）, pts: [[x, z]…] }] */
  function fracture(R, k0) {
    var P0 = [], out = [], r = 0, n, i, j, a, sz;
    P0.push([0.03, 0.05]);
    for (r = 0.36 * k0; r < R * 1.22; r += sz * 0.92) { sz = (0.34 + 0.10 * r) * k0; n = Math.max(5, Math.round(6.283 * r / sz)); var off = Math.random() * 6.28; for (i = 0; i < n; i++) { a = off + (i + (Math.random() - 0.5) * 0.75) / n * 6.283; var q = r + (Math.random() - 0.5) * sz * 0.8; P0.push([Math.cos(a) * q, Math.sin(a) * q]); } }
    for (i = 0; i < P0.length; i++) {
      var c = P0[i], d = Math.hypot(c[0], c[1]); if (d > R * 0.97) continue;
      var poly = [[c[0] - 2, c[1] - 2], [c[0] + 2, c[1] - 2], [c[0] + 2, c[1] + 2], [c[0] - 2, c[1] + 2]];
      for (j = 0; j < P0.length && poly.length; j++) {               // 用中垂線一刀刀切
        if (j === i) continue; var o = P0[j], nx = o[0] - c[0], nz = o[1] - c[1]; if (Math.abs(nx) > 3 || Math.abs(nz) > 3) continue;
        var m = (nx * (o[0] + c[0]) + nz * (o[1] + c[1])) / 2, np = [], e;
        for (e = 0; e < poly.length; e++) { var A = poly[e], B = poly[(e + 1) % poly.length], da = nx * A[0] + nz * A[1] - m, db = nx * B[0] + nz * B[1] - m; if (da <= 0) np.push(A); if (da * db < 0) { var t = da / (da - db); np.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]); } }
        poly = np;
      }
      if (poly.length < 3) continue;
      var mr = 0; poly.forEach(function (v) { mr = Math.max(mr, Math.hypot(v[0] - c[0], v[1] - c[1])); });
      out.push({ x: c[0], z: c[1], r: mr, pts: poly });
    }
    return out;
  }
  /* 碎塊的動作（shader）：aC＝中心與兩個亂數、aQ＝(這塊的大小, 到邊緣 0～1, 是否頂面)、aY＝這一點的地面高低差 */
  var SH_V = "attribute vec4 aC; attribute vec3 aQ; attribute float aY; uniform float uT, uV, uR; varying vec3 vPw; varying vec4 vK;\n";
  var SH_P = "float sd = length(aC.xy), tt = uT - sd / uV; float k = clamp(tt / (0.34 + 0.16 * aC.z), 0.0, 1.0); float nr = smoothstep(0.25, 1.1, sd), fr = 1.0 - 0.45 * sd / uR;\n" +
    "float hl = smoothstep(" + HEAL.toFixed(2) + ", " + (LIFE - 0.12).toFixed(2) + ", uT + (aC.w - 0.5) * 0.35); float hop = sin(3.14159 * pow(k, 0.7)) * (0.10 + 0.40 * aC.z * aC.z) * nr * fr;\n" +
    "float rest = smoothstep(0.0, 0.7, k) * (1.0 - hl); float ang = ((aC.w - 0.5) * 2.0 * 0.17 * rest / aQ.x * (1.0 + 2.2 * smoothstep(0.80, 0.84, aC.z)) + sin(3.14159 * k) * (aC.z - 0.35) * 0.85) * nr; float ax = aC.w * 41.0 + aC.z * 17.0; vec3 kx = vec3(cos(ax), 0.0, sin(ax));\n" +
    "vec3 q = position - vec3(aC.x, 0.0, aC.y); q = q * cos(ang) + cross(kx, q) * sin(ang) + kx * dot(kx, q) * (1.0 - cos(ang));\n" +
    "vec3 transformed = q + vec3(aC.x, 0.0, aC.y); transformed.xz *= 1.0 + 0.035 * rest * nr; transformed.y += aY + 0.060 + hop + (0.02 + 0.085 * aC.z + 0.13 * smoothstep(0.80, 0.84, aC.z)) * rest * nr - hl * 0.42; if (tt <= 0.0 || uT > " + (LIFE - 0.05).toFixed(2) + ") transformed.y -= 50.0; vPw = position; vK = vec4(aQ.y, aQ.z, aC.z, exp(-max(tt, 0.0) * 1.35));\n";
  P.build = function (R) {
    if (this.wv) { this.scene.remove(this.wv.g); this.wv.g.traverse(function (m) { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); }
    var THREE = this.THREE, E = NS.EarthCataclysm, F = NS.EarthFX, low = this.o.low, g = new THREE.Group(), pos = [], aC = [], aQ = [];
    g.userData.mfFx = true; g.visible = false; this.scene.add(g);
    // 碎塊：頂面往內縮一點（留出裂縫）、側面往下收窄
    fracture(R, low ? 1.3 : 1).forEach(function (c) {
      var a = Math.random(), b = Math.random(), n = c.pts.length, gap = Math.min(0.045, c.r * 0.12), T = [], B = [], th = 0.22 + 0.16 * a;
      c.pts.forEach(function (v) { var dx = v[0] - c.x, dz = v[1] - c.z, L = Math.hypot(dx, dz) || 1, k = (L - gap) / L; T.push([c.x + dx * k, 0, c.z + dz * k]); B.push([c.x + dx * k * 0.72, -th, c.z + dz * k * 0.72]); });
      function v3(p, e, t) { pos.push(p[0], p[1], p[2]); aC.push(c.x, c.z, a, b); aQ.push(Math.max(0.22, c.r), e, t); }
      for (var i = 0; i < n; i++) { var j = (i + 1) % n; v3([c.x, 0.012, c.z], 0, 1); v3(T[j], 1, 1); v3(T[i], 1, 1); v3(T[i], 1, 0); v3(T[j], 1, 0); v3(B[i], 0, 0); v3(B[i], 0, 0); v3(T[j], 1, 0); v3(B[j], 0, 0); }
    });
    var geo = new THREE.BufferGeometry(), ay = new THREE.BufferAttribute(new Float32Array(pos.length / 3), 1); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("aC", new THREE.Float32BufferAttribute(aC, 4)); geo.setAttribute("aQ", new THREE.Float32BufferAttribute(aQ, 3)); geo.setAttribute("aY", ay); geo.computeVertexNormals();
    var u = { uT: { value: 0 }, uV: { value: R * 1.8 }, uR: { value: R } };
    var mt = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, flatShading: true, side: THREE.DoubleSide, extensions: { derivatives: true } });
    mt.onBeforeCompile = function (sh) {
      Object.keys(u).forEach(function (k) { sh.uniforms[k] = u[k]; });
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\n" + SH_V).replace("#include <begin_vertex>", SH_P);
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vPw; varying vec4 vK;\n" + E.NOISE)
        .replace("#include <color_fragment>", "#include <color_fragment>\nfloat n1 = fbm(vPw.xz * 3.1 + vK.z * 9.0), n2 = fbm(vPw.xz * 11.0 + vK.z * 5.0); float top = step(0.5, vK.y); vec3 cT = mix(vec3(0.070, 0.042, 0.021), vec3(0.235, 0.150, 0.080), n1 * 0.75 + vK.z * 0.25) * (0.62 + 0.65 * n2); cT = mix(cT, vec3(0.36, 0.255, 0.150), smoothstep(0.86, 0.97, vK.x + (n2 - 0.5) * 0.12) * 0.55); float hair = 1.0 - smoothstep(0.004, 0.020, abs(fbm(vPw.xz * 2.4 + vK.z * 30.0) - 0.5)); cT *= 1.0 - 0.7 * hair;\nvec3 cS = mix(vec3(0.028, 0.016, 0.008), vec3(0.135, 0.082, 0.042), vK.x) * (0.6 + 0.8 * fbm(vec2(vPw.x + vPw.z, vPw.y * 3.0) * 6.0)); diffuseColor.rgb = mix(cS, cT, top);")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(0.03, 0.80, 0.38) * vK.w * mix((1.0 - vK.x) * 1.1 + 0.12, hair * 0.95, top);");
    };
    mt.customProgramCacheKey = function () { return "mfShatter"; };
    var shards = new THREE.Mesh(geo, mt); shards.frustumCulled = false; shards.receiveShadow = !low; g.add(shards);
    // 碎塊底下：翻開的深色泥土、裂縫的光、往外竄的主裂縫、參差的震波
    var gu = { uF: { value: 0 }, uA: { value: 0 }, uHot: { value: 0 }, uS: { value: 1 } };
    var gm = E.glowMaterial(THREE, F.FLAT_VS, E.NOISE + "uniform float uF, uA, uHot, uS; varying vec2 vP; const float N = 13.0; void main(){ vec2 p = vP * " + EXT.toFixed(2) + "; float r = length(p), th = atan(p.y, p.x); if (r > " + EXT.toFixed(2) + ") discard; float n = fbm(p * 6.0 + uS), n2 = fbm(p * 24.0 + uS); vec3 jd = vec3(0.05, 0.64, 0.37), br = vec3(0.74, 1.0, 0.88); float rj = r + (n - 0.5) * 0.13; float past = smoothstep(uF, uF - 0.03, rj);" +
      " float lim = 1.0 - smoothstep(0.90, 0.99, r + (n - 0.5) * 0.22); float age = clamp((uF - r) * 0.9, 0.0, 1.0); float a = lim * past * 0.95; vec3 c = mix(vec3(0.075, 0.052, 0.032), vec3(0.20, 0.145, 0.09), n2) * (0.7 + 0.6 * n); float ht = clamp(uHot * (1.15 - age * 0.55) * (0.55 + 0.9 * n), 0.0, 1.0); c = mix(c, mix(jd, br, ht), ht * 0.88);" +
      " float k = th * N / 6.2831853 + (fbm(p * 5.0 + uS + 11.0) - 0.5) * 2.6 * r; float id = mod(floor(k + 0.5), N), hh = h21(vec2(id + 1.0, uS)); float len = 0.92 + 0.22 * hh; float d = abs(fract(k + 0.5) - 0.5) * 6.2831853 / N * r; float w = 0.017 * (0.6 + 0.8 * hh) * (1.0 - smoothstep(0.55, len, r)); float aa = fwidth(r) * 0.8; float ck = (1.0 - smoothstep(w - aa, w + aa, d)) * step(0.0008, w) * past; c = mix(c, mix(vec3(0.02, 0.035, 0.025), mix(jd, br, ht), clamp(uHot * 1.1, 0.0, 1.0)), ck); a = max(a, ck * 0.96);" +
      " float sd = rj - uF; float sh = exp(-abs(sd) * (sd > 0.0 ? 60.0 : 15.0)) * (1.0 - smoothstep(0.80, 1.05, r)) * step(uF, 1.3); a *= uA; c = c * a + mix(jd, br, 0.55) * sh * 0.85; a = max(a, sh * 0.55); if (a < 0.004) discard; gl_FragColor = vec4(c, a); }", gu);
    gm.polygonOffset = true; gm.polygonOffsetFactor = -1; gm.polygonOffsetUnits = -1;
    var ground = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), gm); ground.renderOrder = 14; ground.scale.setScalar(R * EXT); ground.position.y = 0.042; g.add(ground);
    this.wv = { g: g, u: u, gu: gu, ground: ground, ay: ay, pos: pos, R: R, t: 0, on: false };
  };
  P.wave = function (c, R) {
    if (!this.wv || this.wv.R !== R) this.build(R);
    var W = this.wv, i, q = 2 * R * EXT / 20, dy = NS.EarthCataclysm.drape(this.THREE, W.ground, c, R * EXT, this.o.fx.o.groundAt, true);
    W.on = true; W.t = 0; W.ring = 0; W.c = { x: c.x, y: c.y, z: c.z }; W.dy = dy; W.g.visible = true; W.g.position.set(c.x, c.y, c.z); W.gu.uS.value = Math.floor(Math.random() * 40) + 1;
    for (i = 0; i < W.ay.array.length; i++) { var px = W.pos[i * 3], pz = W.pos[i * 3 + 2]; W.ay.array[i] = Math.max(dy(px, pz), dy(px - q, pz), dy(px + q, pz), dy(px, pz - q), dy(px, pz + q)); }   // 碎塊貼合起伏的地面（和 drape 一樣取附近最高，才不會被泥土蓋住）
    W.ay.needsUpdate = true; this.poseWave();
  };
  P.poseWave = function () {
    var W = this.wv, t = W.t, S = NS.EarthFX.smooth, V = this.THREE.Vector3, low = this.o.low, i, a, r;
    W.u.uT.value = t; W.gu.uF.value = t * 1.8; W.gu.uHot.value = Math.pow(Math.max(0, 1 - t / 2.3), 1.1); W.gu.uA.value = 1 - S(HEAL - 0.25, HEAL + 0.40, t);   // 泥土先合起來，碎塊再沉回去
    while (W.ring < 5 && t * 1.8 > 0.16 + W.ring * 0.19) {          // 波前一路炸出碎岩與塵土
      r = W.R * (0.16 + W.ring * 0.19); W.ring++;
      for (i = 0; i < (low ? 4 : 7); i++) {
        a = (i + Math.random()) / (low ? 4 : 7) * 6.283; var x = Math.cos(a) * r, z = Math.sin(a) * r, p = { x: W.c.x + x, y: W.c.y + W.dy(x, z), z: W.c.z + z };
        this.o.fx.chunks(p, low ? 2 : 1 + (i % 2), { r0: 0.05, r1: 0.25, speed: [0.3, 1.1], up: [2.0, 4.4], size: [0.045, 0.13], dir: { x: Math.cos(a) * 0.8, z: Math.sin(a) * 0.8 } });
        if (this.vfx && i % 2 === 0) this.vfx.burst({ pos: new V(p.x, p.y + 0.08, p.z), count: 3, speed: [0.4, 1.2], life: [0.45, 0.95], size: [0.18, 0.36], color: [0xb49a78, 0x7a6248], up: 0.6, drag: 3 });
      }
    }
  };

  /** 發出脈衝：範圍內的採集點震碎、掉落物吸過來 */
  P.fire = function (c, R) {
    var THREE = this.THREE, vfx = this.vfx, self = this, broke = 0, pulled = 0;
    this.wave(c, R);
    if (vfx) {
      vfx.burst({ pos: new THREE.Vector3(c.x, c.y + 0.1, c.z), count: this.o.low ? 10 : 18, speed: [1.2, 2.6], life: [0.4, 0.8], size: [0.16, 0.32], color: [0xb49a78, 0x7a6248], up: 0.4, drag: 3 });
    }
    this.o.fx.chunks(c, 10, { r0: 0.5, r1: 0.9, speed: [1.0, 2.6], up: [1.6, 3.4], size: [0.04, 0.11] });
    this.shakeT = 0.5;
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
    var k = this.shakeT / 0.5 * 0.10; camera.position.x += (Math.random() - 0.5) * k; camera.position.y += (Math.random() - 0.5) * k;
  };

  NS.EarthPulse = EarthPulse;
})(window);
