/*!
 * EarthOrb — 地元素能量球 Lv.1～5 的飛行特效（命中用 EarthCataclysm 的 orb1～orb5）
 *
 *   var o = new MFChar.EarthOrb({ THREE, scene, vfx, low, burst: fn(位置, 半徑, 等級) });
 *   var h = o.attach(火球, 等級, 等級資料) → h.update(火球, dt)／h.hit(位置, 爆炸半徑)／h.release()
 *   o.circle(位置, 等級)    Lv.4／5 起手法陣；o.update(dt)；o.dispose()
 *   MFChar.EarthOrb.VX      蓄力與尾跡的琥珀配色（取代法杖的翠綠；想改回綠色只要改這裡）
 *
 * 樣子：熔岩裂紋的岩球＋背後柔光＋流動、尾端碎散的能量拖尾；Lv.3 起有碎岩環繞，Lv.4 起兩顆伴隨岩彈與符文環，Lv.5 雙層符文環、雙股拖尾
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {};
  var N = 26;                                                      // 拖尾節點數
  var LV = {                                                       // len 拖尾長度（公尺）、wid 拖尾寬、halo 柔光大小、shards 環繞碎岩、side 伴隨岩彈、chip 環繞物放大倍率（可省略）、rings 符文環、tails 拖尾股數、circle 起手法陣半徑
    1: { size: 0.9, len: 0.9, wid: 1.0, halo: 3.0, shards: 0, side: 0, rings: 0, tails: 1, circle: 0, det: 0 },
    2: { size: 1.05, len: 1.7, wid: 1.25, halo: 3.5, shards: 0, side: 0, rings: 0, tails: 1, circle: 0, det: 0 },
    3: { size: 1.15, len: 2.1, wid: 1.35, halo: 3.8, shards: 4, side: 0, rings: 0, tails: 1, circle: 0, det: 0 },
    4: { size: 1.25, len: 2.5, wid: 1.45, halo: 4.2, shards: 5, side: 2, rings: 1, tails: 1, circle: 0.95, det: 2 },
    5: { size: 1.4, len: 3.2, wid: 1.6, halo: 4.8, shards: 7, side: 2, rings: 2, tails: 3, circle: 1.5, det: 5 }
  };
  var T_VS = "attribute vec2 aU; varying vec2 vU; void main(){ vU = aU; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }";
  function tFS(noise) {
    return noise + "uniform float uT, uO, uL; uniform vec3 uK0, uK1, uK2; varying vec2 vU; void main(){ float u = vU.x, v = abs(vU.y); float n = fbm(vec2(u * uL * 2.2 - uT * 5.5, vU.y * 1.5 + 5.0)), n2 = fbm(vec2(u * uL * 5.0 - uT * 9.0, vU.y * 3.0 + 11.0));" +
      " float body = (1.0 - smoothstep(0.35, 1.0, v + (n - 0.5) * 0.7 + u * 0.25)); float tear = smoothstep(0.0, 0.22, n * 0.75 + n2 * 0.35 - u * 0.78);" +   // 尾端被雜訊咬碎，不是整齊的三角形
      " float a = body * tear * smoothstep(0.0, 0.04, u) * uO; float core = (1.0 - smoothstep(0.0, 0.42, v)) * (1.0 - smoothstep(0.1, 0.75, u + (n2 - 0.5) * 0.3));" +
      " vec3 col = mix(uK0, uK1, clamp(tear * 1.2 - u * 0.7, 0.0, 1.0)); col = mix(col, uK2, core); gl_FragColor = vec4(col * a, a * mix(0.85, 0.5, core)); }";
  }
  var R_FS = "uniform float uT, uA; varying vec2 vP; void main(){ float r = length(vP), aa = fwidth(r) * 0.9, th = atan(vP.y, vP.x); if (r > 1.0) discard;" +
    " float l = 1.0 - smoothstep(0.012, 0.012 + aa * 1.5, abs(r - 0.9)); l = max(l, (1.0 - smoothstep(0.006, 0.006 + aa * 1.5, abs(r - 0.76))) * 0.7);" +
    " float k = fract(th * 8.0 / 6.28318 + uT * 0.25); l = max(l, step(0.79, r) * step(r, 0.87) * step(0.3, k) * step(k, 0.55)); float g = exp(-abs(r - 0.88) * 18.0) * 0.45;" +
    " float sw = 0.55 + 0.45 * sin(th - uT * 7.0); vec3 col = mix(vec3(0.95, 0.50, 0.08), vec3(1.0, 0.92, 0.66), l * sw); float a = l * (0.45 + 0.55 * sw); gl_FragColor = vec4((col * a + vec3(0.8, 0.36, 0.05) * g * sw) * uA, a * 0.7 * uA); }";
  var R_VS = "varying vec2 vP; void main(){ vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }

  /* 外觀（skin）：其他元素用同一套飛行邏輯、換掉球體／碎片材質、拖尾顏色、等級表、法陣即可（見 FireOrb） */
  var SKIN = {
    LV: LV, tail: [[0.50, 0.17, 0.03], [0.98, 0.55, 0.10], [1.0, 0.92, 0.64]], ember: [0xffc45a, 0xb8480a], ringFS: R_FS,
    make: function (THREE, E, rock) { var heat = { value: 1.15 }; return { rock: rock, chip: new THREE.DodecahedronGeometry(1, 0), mat: E.rockMaterial(THREE, heat, true), chipMat: E.rockMaterial(THREE, { value: 0.45 }, true) }; },
    ground: function (THREE) { return NS.EarthCataclysm.groundMesh(THREE); }
  };
  function EarthOrb(o) { this.skin = o.skin || SKIN; this.o = o; this.THREE = o.THREE; this.units = []; this.t = 0; }
  var P = EarthOrb.prototype;

  P.shared = function () {
    if (this.sh) return this.sh;
    var THREE = this.THREE, E = NS.EarthCataclysm, g = new THREE.IcosahedronGeometry(1, 1), a = g.attributes.position, i, m = {};
    for (i = 0; i < a.count; i++) {                                // 岩球：頂點內外推，做出不規則的塊面（同位置的頂點推一樣多才不會裂開）
      var key = [a.getX(i).toFixed(2), a.getY(i).toFixed(2), a.getZ(i).toFixed(2)].join(), f = m[key] || (m[key] = 0.8 + Math.random() * 0.34);
      a.setXYZ(i, a.getX(i) * f, a.getY(i) * f, a.getZ(i) * f);
    }
    g.computeVertexNormals();
    this.sh = this.skin.make(THREE, E, g); this.sh.quad = new THREE.PlaneGeometry(2, 2); return this.sh;
  };
  P.unit = function () {
    var u = this.units.filter(function (x) { return !x.used; })[0];
    if (!u) {
      var THREE = this.THREE, S = this.shared(), E = NS.EarthCataclysm, K = this.skin.tail, G = new THREE.Group(), i; u = { grp: G, tails: [], rings: [] }; G.userData.mfFx = true;
      u.rock = new THREE.Mesh(S.rock, S.mat); u.rock.castShadow = !this.o.low; G.add(u.rock);
      u.chips = new THREE.InstancedMesh(S.chip, S.chipMat, 9); u.chips.frustumCulled = false; u.chips.instanceMatrix.setUsage(THREE.DynamicDrawUsage); G.add(u.chips);
      u.halo = E.haloMesh(THREE, S.quad, this.skin.halo); u.halo.renderOrder = 17; G.add(u.halo);
      for (i = 0; i < 3; i++) {
        var g = new THREE.BufferGeometry(), uv = new Float32Array(N * 4), idx = [];
        for (var j = 0; j < N; j++) { uv.set([j / (N - 1), -1, j / (N - 1), 1], j * 4); if (j < N - 1) idx.push(j * 2, j * 2 + 1, j * 2 + 2, j * 2 + 1, j * 2 + 3, j * 2 + 2); }
        g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 6), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute("aU", new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
        var t = new THREE.Mesh(g, E.glowMaterial(THREE, T_VS, tFS(E.NOISE), { uT: { value: 0 }, uO: { value: 1 }, uL: { value: 2 }, uK0: { value: new THREE.Color().fromArray(K[0]) }, uK1: { value: new THREE.Color().fromArray(K[1]) }, uK2: { value: new THREE.Color().fromArray(K[2]) } })); t.frustumCulled = false; t.renderOrder = 16; G.add(t); u.tails.push({ m: t, h: new Float32Array(N * 3), n: 0 });
      }
      for (i = 0; i < 2; i++) { var r = new THREE.Mesh(S.quad, E.glowMaterial(THREE, R_VS, this.skin.ringFS, { uT: { value: 0 }, uA: { value: 1 } })); r.renderOrder = 18; G.add(r); u.rings.push(r); }
      this.units.push(u);
    }
    u.used = true; this.o.scene.add(u.grp); return u;
  };
  P.free = function (u) { if (!u.used) return; u.used = false; if (u.grp.parent) u.grp.parent.remove(u.grp); };

  P.attach = function (p, lv) {
    var self = this, L = this.skin.LV[lv] || LV[1], u = this.unit(), h = { t: 0, on: true };
    u.tails.forEach(function (t, i) { t.m.visible = i < L.tails; t.n = 0; t.m.material.uniforms.uL.value = L.len; t.m.material.uniforms.uO.value = i ? 0.75 : 1; }); u.rings.forEach(function (r, i) { r.visible = i < L.rings; });
    h.update = function (pp, dt) { if (h.on) { h.t += dt; self.step(u, L, pp, h.t, dt); } };
    h.hit = function (pos, splash) { if (self.o.burst) self.o.burst(pos, Math.max(1.1, splash * 1.55), lv); };
    h.release = function () { if (h.on) { h.on = false; self.fade(u); } };
    h.update(p, 0.001); return h;
  };
  /** 命中後岩球立刻消失，拖尾再留 0.25 秒淡出 */
  P.fade = function (u) { u.rock.visible = u.chips.visible = u.halo.visible = false; u.rings.forEach(function (r) { r.visible = false; }); u.out = 0.25; };

  P.step = function (u, L, p, T, dt) {
    var THREE = this.THREE, pos = p.pos, dir = p.dir, r = p.r * L.size, cam = this.o.vfx && this.o.vfx.cam, grow = c01(T / 0.12);
    var V = this.V || (this.V = { a: new THREE.Vector3(), b: new THREE.Vector3(), s: new THREE.Vector3(), M: new THREE.Matrix4(), Q: new THREE.Quaternion(), E: new THREE.Euler(), S: new THREE.Vector3() });
    u.out = 0; u.rock.visible = u.halo.visible = true; u.chips.visible = L.shards + L.side > 0;
    u.rock.position.copy(pos); u.rock.scale.setScalar(r * grow); u.rock.rotation.set(T * 7 * dir.z, T * 1.5, -T * 7 * dir.x);
    var hu = u.halo.material.uniforms; u.halo.position.copy(pos); hu.uS.value = r * L.halo * (1 + 0.06 * Math.sin(T * 23)); hu.uA.value = 0.95; hu.uHot.value = 0.25;
    var px = -dir.z, pz = dir.x, i, a, R;                       // 飛行方向的左右
    for (i = 0; i < 9; i++) {
      var sd = i >= 7, on = sd ? i - 7 < L.side : i < L.shards, sc = 0.0001;
      if (on) {
        a = sd ? (i - 7) * Math.PI + T * 9 : i / L.shards * 6.283 + T * (3.2 + (i % 3) * 0.5); R = r * (sd ? 2.7 : 1.75 + 0.35 * (i % 3)); var back = sd ? -r * 0.8 : Math.sin(a * 2 + i) * r * 0.5;
        V.a.set(pos.x + Math.cos(a) * px * R + dir.x * back, pos.y + Math.sin(a) * R, pos.z + Math.cos(a) * pz * R + dir.z * back); sc = r * (sd ? 0.42 : 0.17 + 0.05 * (i % 3)) * grow;
        if (sd && this.o.vfx && Math.random() < dt * 45) this.o.vfx._spawn(V.a.x, V.a.y, V.a.z, 0, 0.1, 0, 0.3, r * 0.45, 0.01, this.c1 || (this.c1 = new THREE.Color(this.skin.ember[0])), this.c2 || (this.c2 = new THREE.Color(this.skin.ember[1])), 2, 0, 0.9);
      }
      if (on && !sd) sc *= L.chip || 1;                              // 有些元素的環繞物要大一點才看得清楚
      V.Q.setFromEuler(V.E.set(T * 5 + i, T * 4 + i * 2, 0)); u.chips.setMatrixAt(i, V.M.compose(V.a, V.Q, V.S.setScalar(sc)));
    }
    u.chips.instanceMatrix.needsUpdate = true;
    u.rings.forEach(function (g, k) { if (k >= L.rings) return; g.position.set(pos.x - dir.x * r * (k ? 1.5 : 0.1), pos.y, pos.z - dir.z * r * (k ? 1.5 : 0.1)); g.lookAt(V.b.copy(g.position).add(dir)); g.rotateZ(T * (k ? -2.6 : 2)); g.scale.setScalar(r * (k ? 1.9 : 2.7) * grow); g.material.uniforms.uT.value = T; });
    for (i = 0; i < L.tails; i++) {                                // 拖尾：Lv.5 外側兩股繞著主拖尾旋轉
      var t = u.tails[i], off = i ? r * 0.95 : 0; a = T * 10 + i * Math.PI;
      V.a.set(pos.x + Math.cos(a) * px * off, pos.y + Math.sin(a) * off, pos.z + Math.cos(a) * pz * off);
      this.trail(t, V.a, L.len, r * L.wid * (i ? 0.42 : 1), cam, T);
    }
  };
  /** 依「距離」取樣，長度不受幀率影響；每段面向鏡頭 */
  P.trail = function (t, head, len, wid, cam, T) {
    var H = t.h, i, seg = len / (N - 1), V = this.V;
    if (!t.n) { for (i = 0; i < N; i++) H.set([head.x, head.y, head.z], i * 3); t.n = 1; }
    var d = Math.hypot(H[3] - head.x, H[4] - head.y, H[5] - head.z), steps = Math.min(N - 2, Math.floor(d / seg)), ox = H[3], oy = H[4], oz = H[5];
    for (var s = 1; s <= steps; s++) { H.copyWithin(6, 3, (N - 1) * 3); var q = s * seg / d; H[3] = ox + (head.x - ox) * q; H[4] = oy + (head.y - oy) * q; H[5] = oz + (head.z - oz) * q; }
    H[0] = head.x; H[1] = head.y; H[2] = head.z;
    var A = t.m.geometry.attributes.position.array;
    for (i = 0; i < N; i++) {
      var k = i * 3, n = Math.min(N - 1, i + 1) * 3, b = Math.max(0, i - 1) * 3; V.b.set(H[b] - H[n], H[b + 1] - H[n + 1], H[b + 2] - H[n + 2]);
      if (cam) V.s.set(cam.position.x - H[k], cam.position.y - H[k + 1], cam.position.z - H[k + 2]); else V.s.set(0, 1, 0);
      V.b.cross(V.s); var L2 = V.b.length(); if (L2 > 1e-5) V.b.multiplyScalar(wid * (1 - 0.35 * i / N) / L2); else V.b.set(0, 0, 0);
      A[i * 6] = H[k] + V.b.x; A[i * 6 + 1] = H[k + 1] + V.b.y; A[i * 6 + 2] = H[k + 2] + V.b.z; A[i * 6 + 3] = H[k] - V.b.x; A[i * 6 + 4] = H[k + 1] - V.b.y; A[i * 6 + 5] = H[k + 2] - V.b.z;
    }
    t.m.geometry.attributes.position.needsUpdate = true; t.m.material.uniforms.uT.value = T;
  };

  /** 起手法陣（和範圍魔法同一套線條） */
  P.circle = function (pos, lv) {
    var L = this.skin.LV[lv]; if (!L || !L.circle) return;
    if (!this.gnd) this.gnd = this.skin.ground(this.THREE);
    var g = this.gnd, u = g.material.uniforms; g.position.set(pos.x, pos.y + 0.04, pos.z); g.scale.setScalar(L.circle * NS.EarthCataclysm.EXT); NS.EarthCataclysm.drape(this.THREE, g, pos, L.circle * NS.EarthCataclysm.EXT, this.o.groundAt, this.low); u.uDet.value = L.det; u.uSqueeze.value = 1; u.uSeed.value = Math.random() * 30; this.ct = 0; this.o.scene.add(g);
  };
  P.update = function (dt) {
    var self = this;
    this.t += dt; if (this.sh && this.sh.time) this.sh.time.value = this.t;
    this.units.forEach(function (u) { if (u.used && u.out > 0) { u.out -= dt; u.tails.forEach(function (t, i) { t.m.material.uniforms.uO.value = Math.max(0, u.out / 0.25) * (i ? 0.75 : 1); t.m.material.uniforms.uT.value += dt; }); if (u.out <= 0) self.free(u); } });
    if (this.gnd && this.gnd.parent) {
      this.ct += dt; var k = this.ct / 1.05, u = this.gnd.material.uniforms, a = k < 0.6 ? 1 : 1 - c01((k - 0.6) / 0.4);
      u.uT.value = this.ct * 2; u.uDraw.value = c01(k / 0.35); u.uLine.value = a; u.uFlow.value = c01(k / 0.4) * a; u.uDark.value = 0.6 * c01(k / 0.2) * a;
      if (k >= 1) this.o.scene.remove(this.gnd);
    }
  };
  P.dispose = function () {
    var self = this; this.units.forEach(function (u) { u.used = true; self.free(u); u.tails.forEach(function (t) { t.m.geometry.dispose(); t.m.material.dispose(); }); u.rings.forEach(function (r) { r.material.dispose(); }); u.halo.material.dispose(); u.chips.dispose(); }); this.units = [];
    if (this.gnd) { if (this.gnd.parent) this.gnd.parent.remove(this.gnd); this.gnd.geometry.dispose(); this.gnd.material.dispose(); this.gnd = null; }
    if (this.sh) { ["rock", "chip", "quad", "mat", "chipMat"].forEach(function (k) { self.sh[k].dispose(); }); this.sh = null; }
  };
  EarthOrb.LV = LV; EarthOrb.SKIN = SKIN;
  EarthOrb.VX = { core: 0xf09a24, glow: 0xb85a10, hot: 0xfff0c0, charge: { color: [0xffc45a, 0xb8480a], rate: 30 }, trail: { color: [0xffb040, 0x8a3a08], rate: 34, size: [0.09, 0.02] },
    explode: { color: [0xffc45a, 0xb8480a], count: 0, ring: 0xf09a24, flash: 0xffc45a }, fizzle: { color: [0xffc45a, 0x5a2a0a], count: 14 }, smoke: [0xc8a070, 0x7a6048] };
  NS.EarthOrb = EarthOrb;
})(window);
