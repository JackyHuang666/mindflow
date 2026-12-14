/*!
 * EarthBulwark — 地元素特殊技能 5「厚土庇護壁」
 *
 *   實體屏障：角色周圍 2 m 升起一圈六邊形晶體岩壁（span 360＝整圈；也可設成弧形）、厚 0.5 m、高 1.2 m，持續 duration 秒後沉回地面
 *     ・角色撞得到、站得上去（臨時墊腳台；1.2 m 也能用攀爬上去），怪獸走不過去
 *     ・blocks(a, b)：線段 a→b 是否被岩壁擋住（敵方投射物、穿牆攻擊用）；solidAt(x, y, z)：這點是否在岩壁裡
 *     ・hit(pos)：岩壁受擊——六邊形網格泛起岩石褐色漣漪並釋放治癒光波
 *   溫潤庇護區：以施放點為中心半徑 heal.radius（3 m）的地面光環；站在裡面的成員每秒觸發一次回復（由外部 onTick 處理數值）
 *
 * 用法：
 *   var bw = new MFChar.EarthBulwark({ THREE, scene, vfx, low, groundAt });
 *   bw.deploy(center, yaw, { radius: 2, span: 150, height: 1.2, thick: 0.5, duration: 7, healRadius: 3 });
 *   bw.update(dt, members, onTick)   members＝[{ id, pos }]；每秒對區內成員呼叫 onTick(member)
 *   bw.groundAt(x, z, y, g)          站在岩壁頂端時回傳頂端高度，否則回傳 g
 *   bw.collide(P, v, r)              角色碰撞
 *   bw.pushOut(o, r)                 把怪獸（{x, z}）推出岩壁
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {};
  var STEP = 0.45;

  function EarthBulwark(o) {
    var THREE = this.THREE = o.THREE;
    this.o = o; this.scene = o.scene; this.vfx = o.vfx;
    this.active = false; this.t = 0; this.rise = 0; this.hitT = 9; this.tickT = 0;
    var lin = function (c) { return new THREE.Color(c).convertSRGBToLinear(); };
    this.cAmber = lin(0xe0a63a); this.cBrown = lin(0x8a6440); this.cEm = lin(0x4fe3a0); this.cGold = lin(0xffd77a);
    this.sprouts = [];
  }
  var P = EarthBulwark.prototype;

  /** 弧形岩壁幾何：環扇形擠出成高度 H（本地座標：施放點為原點、+Z 為正前方） */
  P.wallGeo = function (R, T, H, span) {
    var THREE = this.THREE, s = new THREE.Shape(), a0 = -span / 2, a1 = span / 2, ro = R + T / 2, ri = R - T / 2;
    // 平面 (sx, sy)＝(x, z)：角度 a 從正前方（+Z）量起
    function pt(r, a) { return [Math.sin(a) * r, Math.cos(a) * r]; }
    var n = 28, i, p;
    if (span >= Math.PI * 2 - 1e-3) {                              // 整圈：外圓＋內圓挖洞
      n = 64; p = pt(ro, 0); s.moveTo(p[0], p[1]);
      for (i = 1; i < n; i++) { p = pt(ro, Math.PI * 2 * i / n); s.lineTo(p[0], p[1]); }
      var hole = new THREE.Path(); p = pt(ri, 0); hole.moveTo(p[0], p[1]);
      for (i = n - 1; i > 0; i--) { p = pt(ri, Math.PI * 2 * i / n); hole.lineTo(p[0], p[1]); }
      s.holes.push(hole);
    } else {
    p = pt(ro, a0); s.moveTo(p[0], p[1]);
    for (i = 1; i <= n; i++) { p = pt(ro, a0 + (a1 - a0) * i / n); s.lineTo(p[0], p[1]); }
    for (i = n; i >= 0; i--) { p = pt(ri, a0 + (a1 - a0) * i / n); s.lineTo(p[0], p[1]); }
    }
    var g = new THREE.ExtrudeGeometry(s, { depth: H, bevelEnabled: false, curveSegments: 1 });
    g.rotateX(Math.PI / 2);          // 擠出方向 +Z → −Y；shape 的 y → z
    g.translate(0, H, 0);            // 底部在 y=0
    g.computeVertexNormals();
    return g;
  };

  P.wallMat = function (R, H) {
    var THREE = this.THREE;
    return new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      uniforms: { uAmber: { value: this.cAmber }, uBrown: { value: this.cBrown }, uEm: { value: this.cEm }, uGold: { value: this.cGold },
        uT: { value: 0 }, uRise: { value: 0 }, uH: { value: H }, uR: { value: R }, uHit: { value: new THREE.Vector3() }, uHitT: { value: 9 } },
      vertexShader: "varying vec3 vL; varying vec3 vN; varying vec3 vV; varying vec3 vW;" +
        "void main(){ vL = position; vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xyz; vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }",
      fragmentShader: "uniform vec3 uAmber; uniform vec3 uBrown; uniform vec3 uEm; uniform vec3 uGold; uniform float uT; uniform float uRise; uniform float uH; uniform float uR; uniform vec3 uHit; uniform float uHitT;" +
        "varying vec3 vL; varying vec3 vN; varying vec3 vV; varying vec3 vW;" +
        "float hexD(vec2 p){ p = abs(p); return max(dot(p, vec2(0.5, 0.866025)), p.x); }" +
        "vec2 hexCell(vec2 p){ vec2 s = vec2(1.0, 1.732); vec2 a = mod(p, s) - s * 0.5; vec2 b = mod(p - s * 0.5, s) - s * 0.5; return dot(a,a) < dot(b,b) ? a : b; }" +
        "void main(){" +
        " float ang = atan(vL.x, vL.z); vec2 uv = vec2(ang * uR, vL.y) * 2.6;" +
        " vec2 c = hexCell(uv); float e = 0.5 - hexD(c); float line = smoothstep(0.05, 0.0, e); float cell = smoothstep(0.5, 0.0, e);" +
        " float yk = vL.y / uH; if (yk > uRise) discard;" +
        " float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);" +
        " float top = smoothstep(uRise - 0.12, uRise, yk);" +
        " float pulse = 0.5 + 0.5 * sin(uT * 2.0 + vL.y * 3.0);" +
        " float hd = distance(vW, uHit); float ring = smoothstep(0.18, 0.0, abs(hd - uHitT * 2.4)) * (1.0 - smoothstep(0.0, 0.9, uHitT));" +
        " vec3 col = mix(uBrown, uAmber, 0.3 + 0.3 * yk + 0.15 * cell);" +
        " col = mix(col, uGold, line * 0.55); col += mix(uEm, uGold, pulse) * (fres * 0.45 + top * 0.6);" +
        " col = mix(col, uBrown * 1.4 + uGold * 0.4, ring);" +
        " float a = 0.26 + cell * 0.08 + line * 0.3 + fres * 0.22 + top * 0.3 + ring * 0.45;" +
        " gl_FragColor = vec4(col, clamp(a, 0.0, 0.92)); }"
    });
  };

  P.domeMat = function (R) {
    var THREE = this.THREE;
    return new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      uniforms: { uAmber: { value: this.cAmber }, uEm: { value: this.cEm }, uGold: { value: this.cGold }, uT: { value: 0 }, uA: { value: 0 }, uR: { value: R },
        uHit: { value: this.mat.uniforms.uHit.value }, uHitT: { value: 9 } },
      vertexShader: "varying vec3 vL; varying vec3 vN; varying vec3 vV; varying vec3 vW;" +
        "void main(){ vL = position; vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xyz; vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }",
      fragmentShader: "uniform vec3 uAmber; uniform vec3 uEm; uniform vec3 uGold; uniform float uT; uniform float uA; uniform float uR; uniform vec3 uHit; uniform float uHitT;" +
        "varying vec3 vL; varying vec3 vN; varying vec3 vV; varying vec3 vW;" +
        "float hexD(vec2 p){ p = abs(p); return max(dot(p, vec2(0.5, 0.866025)), p.x); }" +
        "vec2 hexCell(vec2 p){ vec2 s = vec2(1.0, 1.732); vec2 a = mod(p, s) - s * 0.5; vec2 b = mod(p - s * 0.5, s) - s * 0.5; return dot(a,a) < dot(b,b) ? a : b; }" +
        "void main(){ float el = asin(clamp(vL.y / uR, 0.0, 1.0)); float k = el / 1.5708;" +
        " if (k > uA * 1.05) discard;" +                                  // 穹頂從牆頂往上收合
        " vec2 uv = vec2(atan(vL.x, vL.z) * uR * cos(el), el * uR) * 2.6;" +
        " float e = 0.5 - hexD(hexCell(uv)); float line = smoothstep(0.05, 0.0, e);" +
        " float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);" +
        " float hd = distance(vW, uHit); float ring = smoothstep(0.2, 0.0, abs(hd - uHitT * 2.4)) * (1.0 - smoothstep(0.0, 0.9, uHitT));" +
        " vec3 col = mix(uAmber, uGold, line) + mix(uEm, uGold, 0.5 + 0.5 * sin(uT * 1.6)) * fres * 0.5;" +
        " float a = (0.07 + line * 0.22 + fres * 0.18 + ring * 0.45) * min(1.0, uA * 1.5);" +
        " gl_FragColor = vec4(col, a); }"
    });
  };
  P.zoneMat = function (R) {
    var THREE = this.THREE;
    return new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { uGold: { value: this.cGold }, uEm: { value: this.cEm }, uT: { value: 0 }, uA: { value: 0 }, uR: { value: R } },
      vertexShader: "varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: "uniform vec3 uGold; uniform vec3 uEm; uniform float uT; uniform float uA; uniform float uR; varying vec2 vP;" +
        "void main(){ float d = length(vP) / uR; if (d > 1.0) discard;" +
        " float rings = 0.0; for (int i = 0; i < 3; i++) { float f = fract(uT * 0.22 + float(i) / 3.0); rings += smoothstep(0.035, 0.0, abs(d - f)) * (1.0 - f); }" +
        " float edge = smoothstep(0.93, 0.99, d) * (1.0 - smoothstep(0.99, 1.0, d));" +
        " float fill = (1.0 - d) * 0.12;" +
        " vec3 col = mix(uGold, uEm, 0.5 + 0.5 * sin(uT * 1.3 + d * 6.0));" +
        " gl_FragColor = vec4(col * 1.3, (rings * 0.55 + edge * 0.7 + fill) * uA); }"
    });
  };

  P.deploy = function (c, yaw, p) {
    this.clear();
    var THREE = this.THREE, vfx = this.vfx;
    this.p = p = Object.assign({ radius: 2, span: 150, height: 1.2, thick: 0.5, duration: 7, healRadius: 3 }, p || {});
    this.c = { x: c.x, y: c.y, z: c.z }; this.yaw = yaw; this.span = p.span * Math.PI / 180;
    this.active = true; this.t = 0; this.rise = 0; this.tickT = 0; this.hitT = 9;
    var g = new THREE.Group(); g.position.set(c.x, c.y, c.z); g.rotation.y = yaw; this.group = g;
    this.mat = this.wallMat(p.radius, p.height);
    this.wall = new THREE.Mesh(this.wallGeo(p.radius, p.thick, p.height, this.span), this.mat); this.wall.renderOrder = 18; g.add(this.wall);
    // 地面裂紋（岩壁腳下的褐色裂開帶）
    var crack = new THREE.Mesh(new THREE.RingGeometry(p.radius - p.thick, p.radius + p.thick, 40, 1, Math.PI / 2 - this.span / 2, this.span).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x4a3420, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    crack.rotation.y = Math.PI; crack.position.y = 0.02; this.crack = crack; g.add(crack);
    // 整圈時加上半透明的六邊形穹頂：上方也受保護（怪獸跳不進來、從上方打不到）
    this.dome = null;
    if (this.full()) {
      this.dmat = this.domeMat(p.radius + p.thick / 2);
      this.dome = new THREE.Mesh(new THREE.SphereGeometry(p.radius + p.thick / 2, 48, 14, 0, Math.PI * 2, 0, Math.PI / 2), this.dmat);
      this.dome.scale.y = 0.5; this.dome.position.y = p.height; this.dome.renderOrder = 19; g.add(this.dome);
    }
    // 庇護區
    this.zmat = this.zoneMat(p.healRadius);
    this.zone = new THREE.Mesh(new THREE.CircleGeometry(p.healRadius, 64).rotateX(-Math.PI / 2), this.zmat);
    this.zone.position.set(c.x, c.y + 0.03, c.z); this.zone.renderOrder = 15;
    this.scene.add(g); this.scene.add(this.zone);
    // 地面裂開：沿岩壁噴出碎石與塵土
    if (vfx) {
      var n = this.o.low ? 5 : 9;
      for (var i = 0; i < n; i++) {
        var a = -this.span / 2 + this.span * i / (n - 1), wx = c.x + Math.sin(yaw + a) * p.radius, wz = c.z + Math.cos(yaw + a) * p.radius;
        vfx.burst({ pos: new THREE.Vector3(wx, c.y + 0.1, wz), count: this.o.low ? 4 : 7, speed: [0.6, 1.8], life: [0.35, 0.7], size: [0.12, 0.04], color: [0xb08a5c, 0x5a4030], up: 1.6, drag: 2 });
      }
      vfx.shockwave({ pos: new THREE.Vector3(c.x, c.y + 0.05, c.z), color: 0xe0a63a, r0: 0.4, r1: p.healRadius, dur: 0.6, opacity: 0.7 });
    }
  };

  P.clear = function () {
    if (this.group) { this.scene.remove(this.group); this.group.traverse(function (m) { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); }
    if (this.zone) { this.scene.remove(this.zone); this.zone.geometry.dispose(); this.zone.material.dispose(); }
    this.group = this.zone = null; this.active = false;
  };

  /** 是否有實體（升起一半以上、還沒沉下去） */
  P.solid = function () { return this.active && this.rise > 0.5; };
  P.top = function () { return this.c.y + this.p.height * this.rise; };
  /** 平面上的點是否在岩壁範圍內（pad＝外擴，例如角色半徑） */
  P.inWall = function (x, z, pad) {
    if (!this.solid()) return false;
    var dx = x - this.c.x, dz = z - this.c.z, d = Math.hypot(dx, dz), half = this.p.thick / 2 + (pad || 0);
    if (Math.abs(d - this.p.radius) > half) return false;
    var a = Math.atan2(dx, dz) - this.yaw; a = Math.atan2(Math.sin(a), Math.cos(a));
    return Math.abs(a) <= this.span / 2 + (pad || 0) / this.p.radius;
  };
  P.solidAt = function (x, y, z) { return this.inWall(x, z, 0) && y < this.top() && y > this.c.y - 0.2; };
  P.groundAt = function (x, z, y, g) {
    if (!this.inWall(x, z, 0)) return g;
    var t = this.top();
    if (y != null && y < t - STEP) return g;                    // 在牆腳下：交給碰撞擋住
    return g == null ? t : Math.max(g, t);
  };
  /** 角色碰撞：從內側或外側推開；站在頂端（比頂端高或差一個台階內）時不推 */
  P.collide = function (P2, v, r) {
    if (!this.solid() || P2.y >= this.top() - STEP || !this.inWall(P2.x, P2.z, r)) return;
    var dx = P2.x - this.c.x, dz = P2.z - this.c.z, d = Math.hypot(dx, dz) || 1e-6, R = this.p.radius, half = this.p.thick / 2 + r;
    var a = Math.atan2(dx, dz) - this.yaw; a = Math.atan2(Math.sin(a), Math.cos(a));
    var radial = half - Math.abs(d - R), side = this.full() ? Infinity : (this.span / 2 - Math.abs(a)) * d + r;   // 整圈沒有兩端   // 往內外推的距離、往兩端推的距離
    var nx, nz;
    if (side < radial) {                                         // 在岩壁兩端：沿弧往外推
      var s = a > 0 ? 1 : -1, ta = this.yaw + a; nx = Math.cos(ta) * s; nz = -Math.sin(ta) * s;
      P2.x += nx * side; P2.z += nz * side;
    } else {
      var out = d > R ? 1 : -1; nx = dx / d * out; nz = dz / d * out;
      var nd = R + out * half; P2.x = this.c.x + dx / d * nd; P2.z = this.c.z + dz / d * nd;
    }
    var vn = v.x * nx + v.z * nz; if (vn < 0) { v.x -= vn * nx; v.z -= vn * nz; }
  };
  P.full = function () { return this.span >= Math.PI * 2 - 1e-3; };
  /** 怪獸：整圈時一律推到牆外（圈內不會有怪獸） */
  P.pushOut = function (m, r) {
    if (!this.solid()) return;                                // 還沒施放／已消失：沒有岩壁（this.c 可能還沒設定）
    if (this.full()) {
      if (!this.solid()) return;
      var dx = m.x - this.c.x, dz = m.z - this.c.z, d = Math.hypot(dx, dz), lim = this.p.radius + this.p.thick / 2 + (r || 0.35);
      if (d < lim && m.from) { dx = m.from.x - this.c.x; dz = m.from.z - this.c.z; d = Math.hypot(dx, dz); if (d < 1e-6) d = 0; m.x = this.c.x; m.z = this.c.z; }   // 落點：改到怪獸那一側的牆外
      if (Math.hypot(m.x - this.c.x, m.z - this.c.z) < lim) { if (d < 1e-6) { dx = 1; dz = 0; d = 1; } m.x = this.c.x + dx / d * lim; m.z = this.c.z + dz / d * lim; }
      return;
    }
    var y = m.y != null ? m.y : this.c.y, v = { x: 0, z: 0 }, p = { x: m.x, y: y, z: m.z };
    this.collide(p, v, r || 0.35); m.x = p.x; m.z = p.z;
  };
  /** 線段 a→b（平面）是否穿過岩壁；回傳擋下的點或 null */
  P.blocks = function (a, b) {
    if (!this.solid()) return null;
    for (var i = 1; i < 16; i++) {
      var k = i / 16, x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k;
      if (this.inWall(x, z, 0.05)) return { x: x, y: this.c.y + this.p.height * 0.55, z: z };
    }
    return null;
  };
  /** 怪獸 m 的攻擊是否被擋：整圈時，怪獸在圈外、玩家在圈內或站在牆上就一律擋下；弧形時看攻擊線有沒有穿過岩壁 */
  P.blockAttack = function (m, target) {
    if (!this.solid()) return null;
    if (this.full()) {
      var R = this.p.radius, dm = Math.hypot(m.x - this.c.x, m.z - this.c.z), dp = Math.hypot(target.x - this.c.x, target.z - this.c.z);
      if (dm > R && dp <= R + this.p.thick / 2 + 0.05) {
        var dx = m.x - this.c.x, dz = m.z - this.c.z;
        return { x: this.c.x + dx / dm * R, y: this.c.y + this.p.height * 0.55, z: this.c.z + dz / dm * R };
      }
      return null;
    }
    return this.blocks({ x: m.x, z: m.z }, target);
  };
  /** 岩壁受擊：褐色漣漪＋治癒光波 */
  P.hit = function (pos) {
    if (!this.active) return;
    var THREE = this.THREE;
    this.mat.uniforms.uHit.value.set(pos.x, pos.y, pos.z); this.hitT = 0;
    if (this.vfx) {
      this.vfx.burst({ pos: new THREE.Vector3(pos.x, pos.y, pos.z), count: this.o.low ? 6 : 12, speed: [0.5, 1.6], life: [0.3, 0.6], size: [0.1, 0.03], color: [0xb08a5c, 0xffd77a], up: 0.6, drag: 2.5 });
      this.vfx.shockwave({ pos: new THREE.Vector3(this.c.x, this.c.y + 0.06, this.c.z), color: 0x9fffc8, r0: 0.3, r1: this.p.healRadius, dur: 0.5, opacity: 0.6 });
    }
  };
  P.inZone = function (pos) { return this.active && Math.hypot(pos.x - this.c.x, pos.z - this.c.z) <= this.p.healRadius && Math.abs(pos.y - this.c.y) < 2.5; };

  /** 補血回饋：生命光點＋嫩芽往上飄 */
  P.healFx = function (pos) {
    var THREE = this.THREE, vfx = this.vfx;
    if (vfx) {
      var n = this.o.low ? 8 : 16;
      for (var i = 0; i < n; i++) {
        var a = Math.random() * 6.28, r = 0.15 + Math.random() * 0.35, col = Math.random() < 0.5 ? this.cGold : this.cEm;
        vfx._spawn(pos.x + Math.cos(a) * r, pos.y + 0.1 + Math.random() * 0.6, pos.z + Math.sin(a) * r, 0, 0.8 + Math.random() * 0.7, 0, 0.9 + Math.random() * 0.5, 0.07, 0.01, col, col, 0.4, 0, 1);
      }
    }
    var k = this.o.low ? 2 : 4, g = this.sproutGeo || (this.sproutGeo = new THREE.ConeGeometry(0.035, 0.12, 4)), m = this.sproutMat || (this.sproutMat = new THREE.MeshBasicMaterial({ color: 0x8fe86a, transparent: true, toneMapped: false }));
    for (var j = 0; j < k; j++) {
      var s = new THREE.Mesh(g, m.clone()), aa = Math.random() * 6.28;
      s.position.set(pos.x + Math.cos(aa) * 0.3, pos.y + 0.05, pos.z + Math.sin(aa) * 0.3); s.scale.setScalar(0.01);
      this.scene.add(s); this.sprouts.push({ m: s, t: 0, vy: 0.5 + Math.random() * 0.4 });
    }
  };

  P.update = function (dt, members, onTick) {
    var p = this.p;
    for (var i = this.sprouts.length - 1; i >= 0; i--) {             // 嫩芽：長出來、往上飄、淡出
      var s = this.sprouts[i]; s.t += dt; s.m.position.y += s.vy * dt; s.m.rotation.y += dt * 3;
      s.m.scale.setScalar(Math.min(1, s.t / 0.25)); s.m.material.opacity = Math.max(0, 1 - s.t / 1.1);
      if (s.t > 1.1) { this.scene.remove(s.m); s.m.material.dispose(); this.sprouts.splice(i, 1); }
    }
    if (!this.active) return;
    this.t += dt; this.hitT += dt;
    var T = p.duration, rise = this.t < 0.45 ? 1 - Math.pow(1 - this.t / 0.45, 3) : this.t > T - 0.5 ? Math.max(0, (T - this.t) / 0.5) : 1;
    this.rise = rise;
    this.mat.uniforms.uT.value = this.t; this.mat.uniforms.uRise.value = Math.max(0.001, rise); this.mat.uniforms.uHitT.value = this.hitT;
    this.wall.position.y = (rise - 1) * 0.15;
    if (this.dome) {                                                 // 牆升起後穹頂收合；沉下時一起淡出
      var da = this.t < 0.45 ? 0 : this.t > T - 0.5 ? rise : Math.min(1, (this.t - 0.45) / 0.5);
      this.dmat.uniforms.uA.value = da; this.dmat.uniforms.uT.value = this.t; this.dmat.uniforms.uHitT.value = this.hitT;
      this.dome.position.y = p.height * rise;
    }                         // 升起時從地面頂上來
    this.crack.material.opacity = 0.55 * Math.min(1, this.t / 0.3) * Math.min(1, (T - this.t) / 0.5);
    this.zmat.uniforms.uT.value = this.t; this.zmat.uniforms.uA.value = Math.min(1, this.t / 0.5) * Math.min(1, Math.max(0, (T - this.t) / 0.6));
    this.tickT += dt;
    if (this.tickT >= 1) {                                            // 每秒一次：庇護區內的成員回復
      this.tickT -= 1;
      var self = this;
      (members || []).forEach(function (mb) { if (self.inZone(mb.pos)) { self.healFx(mb.pos); if (onTick) onTick(mb); } });
    }
    if (this.t >= T) this.clear();
  };

  NS.EarthBulwark = EarthBulwark;
})(window);
