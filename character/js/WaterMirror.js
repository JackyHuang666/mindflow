/*!
 * WaterMirror — 水元素特殊技能 3「水鏡回溯」：空中凝聚一面圓形水波鏡，依順序重現過去 10 秒的機關變化
 *   鏡面：半透明藍色全息殘影（圖案、名稱、第幾個、整串順序）；同時從鏡子投出光束，在機關原本的位置浮現藍色殘影與編號
 *   紀錄來自 MechLog；沒有紀錄時鏡面平靜，很快散去
 * 用法：
 *   var m = new MFChar.WaterMirror({ THREE, scene, vfx, low });
 *   m.show({x,y,z}（鏡子中心）, yaw, events, 秒數)   m.update(dt, camera)   m.clear()
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, PI = Math.PI, S = 512;
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function es(x) { x = c01(x); return x * x * (3 - 2 * x); }
  var FONT = "'Noto Sans TC','PingFang TC','Microsoft JhengHei',system-ui,sans-serif";
  var TAIL = "#include <encodings_fragment>\n}";
  var VERT = "varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }";
  // 水波鏡面：同心水紋＋流動水光，內容（uM）隨水紋扭曲，左右再各疊一層殘影
  var FACE = "uniform float uT; uniform float uK; uniform float uP; uniform float uA; uniform sampler2D uM; varying vec2 vU;\n" +
    "void main(){ vec2 p = vU * 2.0 - 1.0; float r = length(p), a = atan(p.y, p.x); vec2 d = p / max(r, 0.001);\n" +
    " float edge = uK * (1.0 + 0.025 * sin(a * 7.0 + uT * 2.6) * (1.2 - uK)); if (r > edge) discard;\n" +
    " float h = 0.5 * sin(r * 24.0 - uT * 3.0) * (0.35 + 0.65 * r) + 0.3 * sin(p.x * 8.0 + p.y * 3.0 + uT * 1.4) + 0.3 * sin(p.y * 10.0 - p.x * 4.0 - uT * 1.7);\n" +
    " float ring = exp(-pow((r - uP * 1.5) * 8.0, 2.0)) * (1.0 - uP);\n" +
    " vec2 q = vU + d * (h * 0.004 + ring * 0.022);\n" +
    " float m = texture2D(uM, q).a, g = texture2D(uM, q + vec2(0.016, 0.0)).a + texture2D(uM, q - vec2(0.016, 0.0)).a;\n" +
    " float cau = pow(0.5 + 0.5 * sin(p.x * 13.0 + 2.2 * sin(p.y * 7.0 + uT) + uT * 0.8), 6.0) * 0.16;\n" +
    " vec3 c = mix(vec3(0.004, 0.035, 0.14), vec3(0.015, 0.17, 0.42), 0.5 + 0.45 * h) + vec3(0.10, 0.45, 0.62) * (cau + ring * 0.9);\n" +
    " float scan = 0.82 + 0.18 * sin(vU.y * 230.0 - uT * 9.0);\n" +
    " c += vec3(0.03, 0.26, 0.75) * g * 0.5 * (1.0 - m) + vec3(0.42, 0.93, 1.0) * m * scan * 1.05;\n" +
    " float rim = smoothstep(0.84, 1.0, r / edge); c += vec3(0.20, 0.70, 0.95) * rim * rim;\n" +
    " gl_FragColor = vec4(c, uA * clamp(0.82 + 0.10 * h + m * 0.3 + rim * 0.3, 0.0, 1.0));\n" + TAIL;
  // 全息殘影：邊緣亮、水平掃描線、輕微閃爍
  var HV = "varying vec3 vN; varying vec3 vV; varying vec3 vW; void main(){ vec4 q = modelMatrix * vec4(position,1.0); vW = q.xyz; vec4 e = viewMatrix * q; vV = -e.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * e; }";
  var HF = "uniform float uT; uniform float uA; varying vec3 vN; varying vec3 vV; varying vec3 vW;\n" +
    "void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); float s = 0.72 + 0.28 * sin(vW.y * 90.0 - uT * 12.0);\n" +
    " vec3 c = mix(vec3(0.02, 0.24, 0.72), vec3(0.45, 0.95, 1.0), f * f + 0.18); gl_FragColor = vec4(c * (0.85 + 0.3 * s), uA * s * (0.5 + 0.5 * f));\n" + TAIL;
  var BF = "uniform float uT; uniform float uA; varying vec2 vU; void main(){ float f = 0.45 + 0.55 * sin(vU.y * 40.0 - uT * 16.0); gl_FragColor = vec4(0.25, 0.82, 1.0, uA * f * (0.35 + 0.65 * vU.y));\n" + TAIL;

  function WaterMirror(o) {
    var T = this.THREE = o.THREE; this.o = o; this.cur = null; this.t = 0;
    var R = this.R = 0.72, self = this, g = this.g = new T.Group(); g.name = "WaterMirror"; g.visible = false; o.scene.add(g);
    var cv = this.cv = w.document.createElement("canvas"); cv.width = cv.height = S; this.cx = cv.getContext("2d");
    this.tex = new T.CanvasTexture(cv); this.tex.generateMipmaps = false; this.tex.minFilter = T.LinearFilter;
    this.face = new T.Mesh(new T.CircleGeometry(R * 1.03, 72), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false, uniforms: { uT: { value: 0 }, uK: { value: 0 }, uP: { value: 1 }, uA: { value: 1 }, uM: { value: this.tex } }, vertexShader: VERT, fragmentShader: FACE }));
    // 鏡框：一圈流動的水
    var rim = this.rim = new T.Mesh(new T.TorusGeometry(R, 0.04, 12, 90), new T.ShaderMaterial({ transparent: true, toneMapped: false, uniforms: { uT: { value: 0 }, uA: { value: 1 } },
      vertexShader: "uniform float uT; varying vec3 vN; varying vec3 vV; varying float vA; void main(){ float a = atan(position.y, position.x); vA = a; vec3 p = position + normal * (0.017 * sin(a * 5.0 - uT * 2.4) + 0.010 * sin(a * 11.0 + uT * 3.3)); vec4 e = modelViewMatrix * vec4(p,1.0); vV = -e.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * e; }",
      fragmentShader: "uniform float uT; uniform float uA; varying vec3 vN; varying vec3 vV; varying float vA; void main(){ vec3 n = normalize(vN); float f = 1.0 - abs(dot(n, normalize(vV))); float s = 0.5 + 0.5 * sin(vA * 9.0 - uT * 3.0); vec3 c = mix(vec3(0.02, 0.22, 0.62), vec3(0.16, 0.70, 0.95), s) + vec3(0.7, 0.95, 1.0) * (pow(f, 3.0) * 0.6 + pow(max(n.y * 0.7 + n.z * 0.7, 0.0), 14.0) * 0.8); gl_FragColor = vec4(c, uA * 0.92);\n" + TAIL }));
    this.face.renderOrder = 18; rim.renderOrder = 19; g.add(this.face); g.add(rim);
    var dm = new T.MeshStandardMaterial({ color: new T.Color(0x7fe0ff).convertSRGBToLinear(), emissive: new T.Color(0x1a7fd0).convertSRGBToLinear(), emissiveIntensity: 0.6, roughness: 0.1, transparent: true, opacity: 0.9 }), dg = new T.SphereGeometry(1, 10, 8);
    this.drops = []; for (var i = 0; i < (o.low ? 6 : 11); i++) { var d = new T.Mesh(dg, dm); d.renderOrder = 19; g.add(d); this.drops.push({ m: d, a: i * 2.4, r: 1.1 + (i % 3) * 0.07, s: 0.016 + (i % 4) * 0.008, v: 0.5 + (i % 3) * 0.18 }); }
    this.foot = new T.Mesh(new T.RingGeometry(0.93, 1, 64).rotateX(-PI / 2), new T.MeshBasicMaterial({ color: new T.Color(0x5fe0ff).convertSRGBToLinear(), transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); this.foot.renderOrder = 15; this.foot.visible = false; o.scene.add(this.foot);
    this.beam = new T.Mesh(new T.CylinderGeometry(0.05, 0.012, 1, 8, 1, true).translate(0, 0.5, 0), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false, uniforms: { uT: { value: 0 }, uA: { value: 0 } }, vertexShader: VERT, fragmentShader: BF })); this.beam.visible = false; this.beam.frustumCulled = false; this.beam.renderOrder = 17; o.scene.add(this.beam);
    this.ghosts = [];
  }
  var P = WaterMirror.prototype;

  /** 機關的藍色全息殘影（複製外形，換成全息材質）與編號 */
  P.ghost = function (e, i, up) {
    var T = this.THREE, G = { e: e, mats: [], a: 0, up: up }, root = new T.Group(); this.o.scene.add(root); G.root = root;
    if (e.obj) {
      var c = e.obj.clone(true), mt = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false, uniforms: { uT: { value: 0 }, uA: { value: 0 } }, vertexShader: HV, fragmentShader: HF });
      e.obj.updateWorldMatrix(true, false); c.matrixAutoUpdate = true; e.obj.matrixWorld.decompose(c.position, c.quaternion, c.scale); c.position.x -= e.pos.x; c.position.y -= e.pos.y; c.position.z -= e.pos.z; c.visible = true;
      c.traverse(function (m) { if (m.isMesh && m.material && m.material.transparent) m.visible = false; else if (m.isMesh) { m.material = mt; m.castShadow = m.receiveShadow = false; m.renderOrder = 14; m.frustumCulled = false; } else if (m.isSprite || m.isPoints || m.isLine || m.isLight) m.visible = false; });
      root.add(c); G.mat = mt;
    }
    if (e.pos) {
      root.position.set(e.pos.x, e.pos.y || 0, e.pos.z);
      var v = w.document.createElement("canvas"); v.width = v.height = 128; var x = v.getContext("2d");
      x.fillStyle = "rgba(6,40,96,.86)"; x.beginPath(); x.arc(64, 64, 56, 0, PI * 2); x.fill(); x.lineWidth = 6; x.strokeStyle = "#8fefff"; x.stroke();
      x.fillStyle = "#e8fdff"; x.font = "800 72px " + FONT; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(String(i + 1), 64, 69);
      var tx = new T.CanvasTexture(v); tx.encoding = T.sRGBEncoding; G.lab = new T.Sprite(new T.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, depthTest: false, toneMapped: false })); G.lab.renderOrder = 21; root.add(G.lab);
    }
    root.visible = false; return G;
  };

  P.show = function (pos, yaw, events, dur) {
    this.clear(); var T = this.THREE, n = events.length, seen = [];
    if (n > 8) { events = events.slice(-8); n = 8; }
    var C = this.cur = { t: 0, ev: events, dur: dur, n: n, idx: -1, drawT: 0, base: { x: pos.x, y: pos.y, z: pos.z } };
    // 5 個以內重播兩遍，6～8 個放慢播一遍（最後 0.6 秒散去）
    C.step = n ? Math.min(1, n <= 5 ? ((dur - 1.4) / 2 - 0.4) / n : (dur - 1.6) / n) : 1; C.loop = n * C.step + 0.4;
    this.g.position.set(pos.x, pos.y, pos.z); this.g.rotation.set(0, yaw, 0); this.g.visible = true; this.foot.visible = true; this.foot.position.set(pos.x, pos.y - (pos.h || 1), pos.z);
    this.face.material.uniforms.uP.value = 1; var self = this;
    this.ghosts = events.map(function (e, i) { var k = seen.filter(function (o) { return o === (e.obj || e.name); }).length; seen.push(e.obj || e.name); return self.ghost(e, i, k); });
    this.draw(-1, 0);
    var fx = this.o.fx; this.fT = 0.9; this.fEnd = false; if (fx) { var ft = this.foot.position; this.foot.visible = false; fx.rise(ft, pos, this.R, { x: Math.cos(yaw), z: -Math.sin(yaw) }, 0.62); fx.crown(ft, 0.42, 0.85); fx.ripple(ft, 1.7, { dur: 1.3 }); }      // 水從地面湧起，沿兩側繞成鏡框
    else if (this.o.vfx) { var to = new T.Vector3(pos.x, pos.y, pos.z); for (var i = 0; i < 3; i++) this.o.vfx.converge({ to: to, count: this.o.low ? 6 : 12, radius: 1.1 + i * 0.35, life: [0.35, 0.6], size: [0.1, 0.03], color: [0xd8fbff, 0x2f8ae8] }); }
    return n;
  };
  P.clear = function () {
    this.g.visible = this.beam.visible = this.foot.visible = false; this.cur = null; var self = this;
    this.ghosts.forEach(function (G) { self.o.scene.remove(G.root); if (G.mat) G.mat.dispose(); if (G.lab) { G.lab.material.map.dispose(); G.lab.material.dispose(); } }); this.ghosts = [];
  };

  /** 鏡面內容（白色，顏色由著色器決定）：i＝第幾個（-1＝還沒開始）、k＝這一步的進度 0～1 */
  P.draw = function (i, k) {
    var c = this.cx, C = this.cur, D = NS.MechLog.draw, ev = C.ev, n = C.n; c.clearRect(0, 0, S, S); c.fillStyle = c.strokeStyle = "#fff"; c.textAlign = "center"; c.textBaseline = "middle"; c.lineCap = "round";
    if (!n) {
      c.globalAlpha = 0.9; c.font = "700 46px " + FONT; c.fillText("水面平靜", 256, 232); c.globalAlpha = 0.75; c.font = "500 25px " + FONT; c.fillText("過去 10 秒沒有機關變化", 256, 288);
      c.globalAlpha = 1; this.tex.needsUpdate = true; return;
    }
    // 外圈：時間倒轉的進度環
    c.lineWidth = 5; c.globalAlpha = 0.22; c.beginPath(); c.arc(256, 256, 226, 0, PI * 2); c.stroke(); var pr = i < 0 ? 0 : (i + k) / n; c.globalAlpha = 0.95; c.lineWidth = 7; c.beginPath(); c.arc(256, 256, 226, -PI / 2, -PI / 2 + PI * 2 * pr); c.stroke();
    if (i >= 0) {
      var e = ev[i], a = es(k * 4), z = 1.35 - 0.35 * a;
      if (i > 0 && k < 0.45) { c.globalAlpha = 0.35 * (1 - k / 0.45); D(c, ev[i - 1].glyph, 256 - 150 * es(k * 2.2), 205, 78 * (1 - 0.4 * k)); }      // 上一個圖案的殘影往左退
      c.globalAlpha = a; D(c, e.glyph, 256, 205, 84 * z); c.font = "700 32px " + FONT; c.fillText("第 " + (i + 1) + " 個", 256, 84); c.font = "700 38px " + FONT; c.fillText(e.name, 256, 336);
    } else { c.globalAlpha = 0.9; c.font = "700 44px " + FONT; c.fillText("回溯", 256, 214); c.font = "500 28px " + FONT; c.fillText("過去 10 秒", 256, 266); }
    var gap = Math.min(46, 290 / n), x0 = 256 - gap * (n - 1) / 2;
    ev.forEach(function (e, j) { c.globalAlpha = j === i ? 1 : j < i ? 0.75 : 0.3; D(c, e.glyph, x0 + j * gap, 404, j === i ? 19 : 14); });
    c.globalAlpha = 1; this.tex.needsUpdate = true;
  };

  P.update = function (dt, cam) {
    var C = this.cur; if (!C) return; var T = this.THREE, self = this, IN = 0.55, OUT = 0.6;
    C.t += dt; this.t += dt; if (C.t >= C.dur) return this.clear();
    var fx = this.o.fx, k = es((C.t - (fx ? 0.22 : 0)) / IN), o = c01((C.dur - C.t) / OUT), g = this.g, u = this.face.material.uniforms;
    if (cam) { var want = Math.atan2(cam.position.x - g.position.x, cam.position.z - g.position.z), dy = Math.atan2(Math.sin(want - g.rotation.y), Math.cos(want - g.rotation.y)); g.rotation.y += dy * Math.min(1, dt * 5); }      // 鏡面緩緩轉向觀看的人
    g.position.y = C.base.y + Math.sin(this.t * 1.5) * 0.035; u.uT.value = this.rim.material.uniforms.uT.value = this.beam.material.uniforms.uT.value = this.t;
    u.uK.value = 1.03 * k; u.uA.value = o; this.rim.material.uniforms.uA.value = k * o; this.rim.scale.setScalar(Math.max(0.01, k) * (1 + 0.12 * (1 - o)));
    if (u.uP.value < 1) u.uP.value = Math.min(1, u.uP.value + dt * 1.6);
    this.drops.forEach(function (d) { var a = d.a + self.t * d.v, r = self.R * d.r * (k + (1 - k) * 1.8) * (1 + 0.5 * (1 - o)); d.m.position.set(Math.cos(a) * r, Math.sin(a) * r, Math.sin(self.t * 2 + d.a) * 0.07); d.m.scale.setScalar(d.s * k * o + 1e-4); });
    if (fx) {                                                   // 腳下水波；結束時整面鏡子化成水落下
      var ft = this.foot.position; this.fT -= dt; if (this.fT <= 0 && o >= 1) { this.fT = 1.5; fx.ripple(ft, 1.1, { dur: 1.5, a: 0.75 }); }
      if (o < 1 && !this.fEnd) { this.fEnd = true; fx.drops({ x: g.position.x, y: g.position.y - this.R * 0.7, z: g.position.z }, 46, { r0: 0, r1: this.R * 0.55, h: this.R * 1.4, speed: [0.05, 0.5], up: [-0.3, 0.9], size: [0.022, 0.06], floor: ft.y }); }
      if (o < 0.45 && this.fEnd === true) { this.fEnd = 2; fx.crown(ft, 0.55, 0.6); fx.ripple(ft, 1.9, { dur: 1.3 }); }
    }
    var fr = (this.t * 0.5) % 1; this.foot.scale.setScalar(0.35 + fr * 0.75); this.foot.material.opacity = 0.5 * (1 - fr) * k * o;
    // 重播
    var i = -1, q = 0, pt = C.t - 0.75; if (C.n && pt >= 0 && C.t < C.dur - OUT) { var lt = pt % C.loop; i = Math.floor(lt / C.step); q = (lt - i * C.step) / C.step; if (i >= C.n) { i = C.n - 1; q = 1; } }
    if (i !== C.idx) { C.idx = i; if (i >= 0) { u.uP.value = 0; } C.drawT = 0; }
    C.drawT -= dt; if (C.drawT <= 0 && C.n) { C.drawT = 0.05; this.draw(i, q); }
    this.beam.visible = false;
    this.ghosts.forEach(function (G, j) {
      var on = j === i, tgt = o < 1 ? 0 : on ? 1 : j < i ? 0.34 : 0; G.a += (tgt - G.a) * Math.min(1, dt * (on ? 10 : 6)); G.root.visible = G.a > 0.02; if (!G.root.visible) return;
      var rise = on ? 0.16 * Math.sin(Math.min(1, q * 1.4) * PI) : 0; G.root.position.y = (G.e.pos ? G.e.pos.y || 0 : 0) + 0.02 + rise; G.root.scale.setScalar(1.03 + (on ? 0.05 * Math.sin(Math.min(1, q * 1.4) * PI) : 0));
      if (G.mat) { G.mat.uniforms.uT.value = self.t; G.mat.uniforms.uA.value = G.a * 0.95; }
      if (G.lab) { G.lab.position.y = (G.e.h || 0.9) + 0.35 + G.up * 0.46; G.lab.material.opacity = Math.min(1, G.a * 1.5); G.lab.scale.setScalar(on ? 0.5 : 0.36); }
      if (on && G.e.pos && q < 0.85) {                                                // 從鏡子投到機關的光束
        var A = g.position, B = self._b || (self._b = new T.Vector3()), D = self._d || (self._d = new T.Vector3()), up = self._u || (self._u = new T.Vector3(0, 1, 0)); B.set(G.e.pos.x, (G.e.pos.y || 0) + (G.e.h || 0.9) * 0.6, G.e.pos.z); D.copy(B).sub(A); var len = D.length(), grow = es(q * 5);
        if (len > 0.6) { D.divideScalar(len); self.beam.visible = true; self.beam.position.copy(A); self.beam.quaternion.setFromUnitVectors(up, D); self.beam.scale.set(1, len * grow, 1); self.beam.material.uniforms.uA.value = 0.75 * c01((0.85 - q) * 4); }
      }
    });
  };
  NS.WaterMirror = WaterMirror;
})(window);
