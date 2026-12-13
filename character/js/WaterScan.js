/*!
 * WaterScan — 水元素特殊技能 1「潮汐之眼」：向前推進的水波掃描扇面，讓路徑上的隱藏物件顯形
 *
 *   隱藏物件 hidden：{ id, kind: "path"|"chest"|"weak", name, x, z, obj（THREE.Object3D，平常看不見）, onReveal? }
 *     ・掃描波前經過時顯形：本體淡入成半透明全息，外圍加上青藍色水波紋輪廓光（往外撐的背面網格＋流動波紋 shader）
 *     ・顯形持續 reveal 秒（技能的持續時間），結束前淡出、恢復隱形
 *   掃描：扇形（角度 fan°）、最遠 range m、推進時間 sweep 秒；一道青藍色半透明水幕沿扇形往前推
 *
 * 用法：
 *   var ws = new MFChar.WaterScan({ THREE, scene, vfx, low, hidden, groundAt, onReveal(h) });
 *   ws.fire(center, yaw, { range: 12, fan: 90, sweep: 1.2, reveal: 6 }) → 預計顯形數
 *   ws.update(dt)
 *   ws.touch(pos)   水元素導師每格呼叫：顯形中的物件被角色碰到（踏石踩上去、寶箱與機關靠近）就永久解除隱藏，呼叫 o.onUnlock(h)
 *     物件可設 touchR（靠近距離，預設 1.1 m）；有多個部件（例如踏石）時任一部件在 0.6 m 內就算
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {};

  function WaterScan(o) {
    var THREE = this.THREE = o.THREE;
    this.o = o; this.scene = o.scene; this.vfx = o.vfx; this.hidden = o.hidden || []; this.t = 0; this.scans = [];
    var lin = function (c) { return new THREE.Color(c).convertSRGBToLinear(); };
    this.cDeep = lin(0x0d3d7a); this.cCyan = lin(0x3fe0ff); this.cTeal = lin(0x2fd6c0); this.cFoam = lin(0xd8fbff);
    var self = this;
    this.hidden.forEach(function (h) { self.prepare(h); });
  }
  var P = WaterScan.prototype;

  /** 把隱藏物件設成隱形：記住原本的材質透明度，建立輪廓光網格（平常不顯示） */
  P.prepare = function (h) {
    var THREE = this.THREE, self = this;
    h.mats = []; h.outlines = []; h.vis = 0; h.until = 0; h.revealed = false; h.unlocked = false;
    h.olMat = this.outlineMat();
    h.obj.traverse(function (m) {
      if (!m.isMesh || m.userData.wsOutline) return;
      var mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach(function (mt) { if (h.mats.indexOf(mt) < 0) { h.mats.push(mt); mt.userData.wsOpacity = mt.opacity; mt.transparent = true; mt.opacity = 0; mt.depthWrite = false; } });
      m.castShadow = false;
      var ol = new THREE.Mesh(m.geometry, h.olMat); ol.userData.wsOutline = true; ol.renderOrder = 17; ol.visible = false;
      m.add(ol); h.outlines.push(ol);
    });
    h.obj.visible = false;
  };

  P.outlineMat = function () {
    var THREE = this.THREE;
    return new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.BackSide, toneMapped: false,
      uniforms: { uC: { value: this.cCyan }, uF: { value: this.cFoam }, uT: { value: 0 }, uA: { value: 0 }, uW: { value: 0.05 } },
      vertexShader: "uniform float uW; varying vec3 vW;" +
        "void main(){ vec3 p = position + normal * uW; vec4 wp = modelMatrix * vec4(p,1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }",
      fragmentShader: "uniform vec3 uC; uniform vec3 uF; uniform float uT; uniform float uA; varying vec3 vW;" +
        "void main(){ float wv = 0.5 + 0.5 * sin(vW.y * 14.0 - uT * 5.0 + sin(vW.x * 3.0 + vW.z * 2.0) * 1.5);" +   // 往上流動的水波紋
        " vec3 col = mix(uC, uF, smoothstep(0.75, 1.0, wv)); gl_FragColor = vec4(col * 1.5, (0.55 + 0.45 * wv) * uA); }"
    });
  };

  /** 扇形水幕：圓柱面的一段，半徑隨時間往外推 */
  P.curtain = function (c, yaw, fan, H) {
    var THREE = this.THREE;
    var g = new THREE.CylinderGeometry(1, 1, H, 40, 1, true, -fan / 2, fan);   // 半徑 1，用 scale 推進
    g.translate(0, H / 2, 0);
    var m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      uniforms: { uDeep: { value: this.cDeep }, uC: { value: this.cCyan }, uTeal: { value: this.cTeal }, uF: { value: this.cFoam }, uT: { value: 0 }, uA: { value: 1 }, uH: { value: H }, uFan: { value: fan } },
      vertexShader: "varying vec3 vL; varying vec2 vU; void main(){ vL = position; vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: "uniform vec3 uDeep; uniform vec3 uC; uniform vec3 uTeal; uniform vec3 uF; uniform float uT; uniform float uA; uniform float uH; uniform float uFan; varying vec3 vL; varying vec2 vU;" +
        "void main(){ float y = vL.y / uH; float x = vU.x;" +
        " float rip = sin(x * 60.0 - uT * 6.0 + sin(y * 9.0 + uT * 3.0) * 1.2) * 0.5 + 0.5;" +            // 水幕上的漣漪
        " float band = smoothstep(0.0, 0.25, y) * (1.0 - smoothstep(0.55, 1.0, y));" +
        " float side = smoothstep(0.0, 0.08, x) * (1.0 - smoothstep(0.92, 1.0, x));" +
        " float crest = smoothstep(0.82, 0.98, y) * (1.0 - smoothstep(0.98, 1.0, y));" +                   // 水幕上緣的浪花
        " vec3 col = mix(uDeep, mix(uTeal, uC, rip), 0.4 + 0.6 * y) + uF * (crest * 0.8 + smoothstep(0.85, 1.0, rip) * 0.25);" +
        " float a = (band * (0.22 + rip * 0.18) + crest * 0.5) * side * uA;" +
        " gl_FragColor = vec4(col, a); }"
    }));
    m.position.set(c.x, c.y, c.z); m.rotation.y = yaw; m.renderOrder = 16; m.scale.set(0.3, 1, 0.3);
    this.scene.add(m);
    return m;
  };

  /** 地面上的扇形光帶（水幕走過的地方留下淡淡的流體光） */
  P.floor = function (c, yaw, fan, R) {
    var THREE = this.THREE;
    var g = new THREE.CircleGeometry(R, 48, Math.PI / 2 - fan / 2, fan).rotateX(-Math.PI / 2);
    var m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { uC: { value: this.cCyan }, uDeep: { value: this.cDeep }, uT: { value: 0 }, uFront: { value: 0 }, uA: { value: 1 }, uR: { value: R } },
      vertexShader: "varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: "uniform vec3 uC; uniform vec3 uDeep; uniform float uT; uniform float uFront; uniform float uA; uniform float uR; varying vec2 vP;" +
        "void main(){ float d = length(vP); if (d > uFront) discard;" +
        " float rings = 0.5 + 0.5 * sin(d * 5.0 - uT * 4.0); float edge = smoothstep(uFront - 0.6, uFront, d);" +
        " float a = (0.06 + rings * 0.06 + edge * 0.35) * (1.0 - smoothstep(uR * 0.85, uR, d)) * uA;" +
        " gl_FragColor = vec4(mix(uDeep, uC, 0.5 + edge * 0.5) * 1.3, a); }"
    }));
    m.position.set(c.x, c.y + 0.03, c.z); m.rotation.y = yaw + Math.PI; m.renderOrder = 15;   // CircleGeometry 的 0 度在 +X，旋轉後扇形朝向 yaw
    this.scene.add(m);
    return m;
  };

  P.fire = function (c, yaw, p) {
    p = Object.assign({ range: 12, fan: 90, sweep: 1.2, reveal: 6 }, p || {});
    var fan = p.fan * Math.PI / 180, self = this, n = 0;
    var S = { c: { x: c.x, y: c.y, z: c.z }, yaw: yaw, fan: fan, p: p, t: 0, wall: this.curtain(c, yaw, fan, 2.2), floor: this.floor(c, yaw, fan, p.range), hit: {} };
    this.scans.push(S);
    this.hidden.forEach(function (h) { if (self.inFan(S, h, p.range)) n++; });
    if (this.vfx) this.vfx.burst({ pos: new this.THREE.Vector3(c.x + Math.sin(yaw) * 0.6, c.y + 1.1, c.z + Math.cos(yaw) * 0.6), count: this.o.low ? 8 : 16, speed: [0.8, 2], life: [0.3, 0.6], size: [0.09, 0.02], color: [0xd8fbff, 0x3fe0ff], up: 0.3, drag: 2 });
    return n;
  };
  /** 物件是否在扇形內、距離 ≤ r */
  P.inFan = function (S, h, r) {
    var dx = h.x - S.c.x, dz = h.z - S.c.z, d = Math.hypot(dx, dz);
    if (d > r) return false;
    if (d < 0.8) return true;
    var a = Math.atan2(dx, dz) - S.yaw; a = Math.atan2(Math.sin(a), Math.cos(a));
    return Math.abs(a) <= S.fan / 2 + Math.min(0.3, 0.6 / d);   // 邊緣多給一點（物件有大小）
  };
  P.reveal = function (h, dur) {
    var THREE = this.THREE;
    h.until = this.t + dur; h.obj.visible = true;
    h.outlines.forEach(function (ol) { ol.visible = true; });
    if (!h.revealed) {
      h.revealed = true;
      if (this.vfx) this.vfx.burst({ pos: new THREE.Vector3(h.x, (h.y || 0) + 0.5, h.z), count: this.o.low ? 6 : 12, speed: [0.4, 1.2], life: [0.4, 0.8], size: [0.08, 0.02], color: [0xd8fbff, 0x3fe0ff], up: 0.8, drag: 2 });
      if (this.o.onReveal) this.o.onReveal(h);
      if (h.onReveal) h.onReveal(h);
    }
  };

  P.update = function (dt) {
    this.t += dt;
    var self = this;
    for (var i = this.scans.length - 1; i >= 0; i--) {
      var S = this.scans[i], p = S.p; S.t += dt;
      var k = Math.min(1, S.t / p.sweep), e = 1 - Math.pow(1 - k, 2), R = Math.max(0.3, e * p.range);
      S.wall.scale.set(R, 1, R);
      S.wall.material.uniforms.uT.value = S.t; S.wall.material.uniforms.uA.value = k < 1 ? 1 - k * k * 0.5 : Math.max(0, 0.5 - (S.t - p.sweep) * 2);
      S.floor.material.uniforms.uT.value = S.t; S.floor.material.uniforms.uFront.value = R;
      S.floor.material.uniforms.uA.value = Math.max(0, Math.min(1, (p.sweep + 1.6 - S.t) / 1.2));
      this.hidden.forEach(function (h) { if (!S.hit[h.id] && self.inFan(S, h, R)) { S.hit[h.id] = 1; self.reveal(h, p.reveal); } });
      if (S.t > p.sweep + 1.8) {
        [S.wall, S.floor].forEach(function (m) { self.scene.remove(m); m.geometry.dispose(); m.material.dispose(); });
        this.scans.splice(i, 1);
      }
    }
    this.hidden.forEach(function (h) {                                // 顯形淡入／淡出
      if (h.unlocked) {                                               // 已解除隱藏：本體恢復實心，輪廓光慢慢退掉
        if (h.ulk < 1) {
          h.ulk = Math.min(1, h.ulk + dt / 1.2);
          h.mats.forEach(function (mt) { mt.opacity = mt.userData.wsOpacity * (0.85 + 0.15 * h.ulk); if (h.ulk >= 1) { mt.transparent = mt.userData.wsOpacity < 1; mt.depthWrite = true; mt.needsUpdate = true; } });
          h.olMat.uniforms.uA.value = 1 - h.ulk; h.olMat.uniforms.uT.value = self.t;
          if (h.ulk >= 1) h.outlines.forEach(function (ol) { ol.visible = false; });
        }
        return;
      }
      var target = self.t < h.until ? 1 : 0;
      if (h.vis === target && (target === 1 || !h.obj.visible)) { if (target) h.olMat.uniforms.uT.value = self.t; return; }
      h.vis = target ? Math.min(1, h.vis + dt / 0.35) : Math.max(0, h.vis - dt / 0.8);
      h.mats.forEach(function (mt) { mt.opacity = mt.userData.wsOpacity * h.vis * 0.85; });
      h.olMat.uniforms.uA.value = h.vis; h.olMat.uniforms.uT.value = self.t;
      if (h.vis <= 0) { h.obj.visible = false; h.revealed = false; h.outlines.forEach(function (ol) { ol.visible = false; }); }
    });
  };

  /** 瞄準中：地上顯示掃描扇形（範圍、角度），跟著角色位置與瞄準方向 */
  P.showAim = function (c, yaw, p) {
    var THREE = this.THREE;
    p = Object.assign({ range: 12, fan: 90 }, p || {});
    if (!this.aim) {
      var fan = p.fan * Math.PI / 180, R = p.range;
      var g = new THREE.CircleGeometry(R, 48, Math.PI / 2 - fan / 2, fan).rotateX(-Math.PI / 2);
      this.aim = new THREE.Mesh(g, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
        uniforms: { uC: { value: this.cCyan }, uT: { value: 0 }, uR: { value: R }, uFan: { value: fan } },
        vertexShader: "varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
        fragmentShader: "uniform vec3 uC; uniform float uT; uniform float uR; uniform float uFan; varying vec2 vP;" +
          "void main(){ float d = length(vP); float a = abs(atan(vP.x, -vP.y));" +
          " float edge = smoothstep(uR - 0.25, uR - 0.05, d) * (1.0 - smoothstep(uR - 0.05, uR, d));" +
          " float side = smoothstep(uFan * 0.5 - 0.035, uFan * 0.5 - 0.005, a);" +
          " float flow = 0.5 + 0.5 * sin(d * 2.5 - uT * 5.0);" +              // 往前流動的光帶
          " float al = 0.07 + flow * 0.06 + (edge + side) * 0.55;" +
          " gl_FragColor = vec4(uC * 1.3, al); }"
      }));
      this.aim.renderOrder = 15; this.scene.add(this.aim);
    }
    this.aim.visible = true; this.aim.position.set(c.x, c.y + 0.04, c.z); this.aim.rotation.y = yaw + Math.PI;
    this.aim.material.uniforms.uT.value = this.t;
  };
  P.hideAim = function () { if (this.aim) this.aim.visible = false; };
  /** 水元素導師碰到顯形中的物件：永久解除隱藏 */
  P.touch = function (pos) {
    var THREE = this.THREE, self = this, v = new THREE.Vector3();
    this.hidden.forEach(function (h) {
      if (h.unlocked || h.vis < 0.5 || Math.abs(pos.y - (h.y0 || 0)) > 2) return;
      var hit = false, kids = h.kind === "path" ? h.obj.children.filter(function (c) { return c.isMesh; }) : null;
      if (kids && kids.length) hit = kids.some(function (c) { c.getWorldPosition(v); return Math.hypot(v.x - pos.x, v.z - pos.z) < 0.6; });
      else hit = Math.hypot(h.x - pos.x, h.z - pos.z) < (h.touchR || 1.1);
      if (!hit) return;
      h.unlocked = true; h.ulk = 0; h.obj.visible = true; h.vis = 1;
      if (self.vfx) self.vfx.burst({ pos: new THREE.Vector3(h.x, (h.y || 0) + 0.4, h.z), count: self.o.low ? 10 : 20, speed: [0.6, 1.8], life: [0.4, 0.9], size: [0.1, 0.02], color: [0xd8fbff, 0x2fd6c0], up: 1.2, drag: 2 });
      if (self.vfx) self.vfx.shockwave({ pos: new THREE.Vector3(h.x, 0.05, h.z), color: 0x3fe0ff, r0: 0.2, r1: 1.4, dur: 0.5, opacity: 0.8 });
      if (self.o.onUnlock) self.o.onUnlock(h);
    });
  };
  /** 物件目前是否顯形（給玩法判斷：例如顯形時才能開寶箱、打弱點） */
  P.isRevealed = function (id) { var h = this.hidden.filter(function (x) { return x.id === id; })[0]; return !!(h && (h.unlocked || h.vis > 0.5)); };

  NS.WaterScan = WaterScan;
})(window);
