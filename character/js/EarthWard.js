/*!
 * EarthWard — 地元素特殊技能 3「不動明王陣」：原地部署的防禦法陣（持續 5 秒）
 *
 *   陣內（半徑由技能設定，目前 2 m）所有隊友：「霸體」（免疫擊退、吹飛與打斷：status.armor＝true）＋護盾持續回復（status.shield）
 *   特效：地面三層反向旋轉的碧綠色六邊形符文陣；法陣邊緣升起半透明的岩石褐色沙塵防護牆；邊緣沙塵往上飄
 *
 * 用法：
 *   var ward = new MFChar.EarthWard({ THREE, scene, vfx, low });
 *   ward.deploy(pos, { radius: 10, duration: 5 })
 *   ward.update(dt, members)   members＝[{ id, pos: {x,y,z}, status }]：在陣內的成員 status.armor＝true、status.shield 回復
 *   ward.active  ward.inside(pos)
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {};
  var EM = 0x2fe39a, DUST = 0x9a7a58;

  /* 程式繪製的六邊形符文陣貼圖（白色，顏色由材質決定） */
  function runeCanvas(rings, runes) {
    var S = 512, c = document.createElement("canvas"); c.width = c.height = S; var g = c.getContext("2d"), C = S / 2;
    g.strokeStyle = "#fff"; g.fillStyle = "#fff"; g.lineJoin = "round";
    function hex(r, lw, rot) { g.lineWidth = lw; g.beginPath(); for (var i = 0; i <= 6; i++) { var a = rot + i * Math.PI / 3; g[i ? "lineTo" : "moveTo"](C + Math.cos(a) * r, C + Math.sin(a) * r); } g.stroke(); }
    hex(C * 0.97, 7, 0); hex(C * 0.9, 3, 0);
    for (var k = 0; k < rings; k++) hex(C * (0.78 - k * 0.2), 3, k % 2 ? Math.PI / 6 : 0);
    // 符文：外圈兩層六邊形之間一圈刻紋
    for (var j = 0; j < runes; j++) {
      var a = j / runes * Math.PI * 2, r = C * 0.835, x = C + Math.cos(a) * r, y = C + Math.sin(a) * r;
      g.save(); g.translate(x, y); g.rotate(a + Math.PI / 2); g.lineWidth = 3;
      var t = j % 4; g.beginPath();
      if (t === 0) { g.moveTo(-8, -9); g.lineTo(0, 9); g.lineTo(8, -9); }
      else if (t === 1) { g.moveTo(-8, 0); g.lineTo(8, 0); g.moveTo(0, -9); g.lineTo(0, 9); }
      else if (t === 2) { g.arc(0, 0, 7, 0, Math.PI * 2); g.moveTo(0, -9); g.lineTo(0, 9); }
      else { g.moveTo(-8, 9); g.lineTo(-8, -9); g.lineTo(8, -9); g.lineTo(8, 9); }
      g.stroke(); g.restore();
    }
    // 六個頂點的小六邊形
    for (var v = 0; v < 6; v++) { var b = v * Math.PI / 3, px = C + Math.cos(b) * C * 0.9, py = C + Math.sin(b) * C * 0.9; g.save(); g.translate(px, py); g.lineWidth = 3; g.beginPath(); for (var q = 0; q <= 6; q++) { var e = q * Math.PI / 3; g[q ? "lineTo" : "moveTo"](Math.cos(e) * 16, Math.sin(e) * 16); } g.stroke(); g.restore(); }
    return c;
  }

  function EarthWard(o) {
    var THREE = this.THREE = o.THREE;
    this.o = o; this.scene = o.scene; this.vfx = o.vfx; this.active = false; this.t = 0; this.dur = 5; this.R = 10;
    var lin = function (c) { return new THREE.Color(c).convertSRGBToLinear(); };
    this.cEm = lin(EM); this.cDust = lin(DUST);
    var g = this.group = new THREE.Group(); g.visible = false; this.scene.add(g);
    // 三層符文陣（大、中、小），反向旋轉
    this.layers = [[1, 3, 36, 0.35], [0.66, 2, 24, -0.55], [0.36, 1, 12, 0.9]].map(function (L, i) {
      var tex = new THREE.CanvasTexture(runeCanvas(L[1], L[2]));
      var m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, color: lin(i === 1 ? 0x9fffd0 : EM), transparent: true, opacity: 0, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 - i, polygonOffsetUnits: -2 - i }));
      m.position.y = 0.03 + i * 0.012; m.renderOrder = 16 + i; m.userData = { s: L[0], spin: L[3] }; g.add(m); return m;
    });
    // 邊緣的沙塵防護牆：開口圓柱，往上捲動的沙塵（越高越淡）
    this.wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 64, 1, true).translate(0, 0.5, 0), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      uniforms: { uC: { value: this.cDust }, uE: { value: this.cEm }, uT: { value: 0 }, uA: { value: 0 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: "uniform vec3 uC; uniform vec3 uE; uniform float uT; uniform float uA; varying vec2 vUv;" +
        "float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }" +
        "float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1,0)), f.x), mix(h(i + vec2(0,1)), h(i + vec2(1,1)), f.x), f.y); }" +
        "void main(){ vec2 p = vec2(vUv.x * 48.0, vUv.y * 3.0 - uT * 0.9);" +
        " float d = n(p) * 0.6 + n(p * 2.3 + 7.0) * 0.4;" +
        " float fade = pow(1.0 - vUv.y, 1.6) * smoothstep(0.0, 0.08, vUv.y + 0.02);" +
        " float a = (0.25 + 0.55 * d) * fade * uA;" +
        " vec3 col = mix(uC, uE, smoothstep(0.08, 0.0, vUv.y) * 0.8);" +       // 底部一圈碧綠光
        " gl_FragColor = vec4(col * (0.85 + 0.4 * d), a); }"
    }));
    this.wall.renderOrder = 15; g.add(this.wall);
  }
  var P = EarthWard.prototype;

  P.deploy = function (pos, opt) {
    opt = opt || {};
    this.R = opt.radius || 10; this.dur = opt.duration || 5; this.t = 0; this.active = true;
    this.center = { x: pos.x, y: pos.y, z: pos.z };
    var g = this.group; g.visible = true; g.position.set(pos.x, pos.y, pos.z);
    this.layers.forEach(function (m) { var s = this.R * m.userData.s; m.scale.set(s, 1, s); m.rotation.y = Math.random() * 6.28; }, this);
    this.wall.scale.set(this.R, 0.01, this.R);
    var vfx = this.vfx, THREE = this.THREE;
    if (vfx) {                                                    // 猛踏地面：震波、碎石
      vfx.shockwave({ pos: new THREE.Vector3(pos.x, pos.y + 0.05, pos.z), color: EM, r0: 0.4, r1: this.R, dur: 0.7, opacity: 0.85 });
      vfx.shockwave({ pos: new THREE.Vector3(pos.x, pos.y + 0.05, pos.z), color: DUST, r0: 0.3, r1: 3, dur: 0.5, opacity: 0.8 });
      vfx.burst({ pos: new THREE.Vector3(pos.x, pos.y + 0.1, pos.z), count: this.o.low ? 16 : 30, speed: [1, 3], life: [0.4, 0.8], size: [0.14, 0.05], color: [0xb49a78, 0x6a5440], up: 1.6, drag: 2 });
    }
    this.shakeT = 0.35;
  };
  P.inside = function (p) { return this.active && Math.hypot(p.x - this.center.x, p.z - this.center.z) <= this.R && Math.abs((p.y || 0) - this.center.y) < 3; };
  /** 鏡頭震動（猛踏地面） */
  P.applyShake = function (camera) {
    if (!(this.shakeT > 0) || !camera) return;
    var k = this.shakeT / 0.35 * 0.06; camera.position.x += (Math.random() - 0.5) * k; camera.position.y += (Math.random() - 0.5) * k;
  };
  P.update = function (dt, members) {
    if (this.shakeT > 0) this.shakeT -= dt;
    if (!this.active) return;
    this.t += dt;
    var t = this.t, D = this.dur, fin = Math.min(1, t / 0.4), fout = Math.min(1, Math.max(0, (D - t) / 0.6)), a = fin * fout;
    this.layers.forEach(function (m, i) {
      m.rotation.y += m.userData.spin * dt;
      m.material.opacity = a * (i === 0 ? 0.85 : 0.75) * (0.85 + 0.15 * Math.sin(t * 5 + i));
    });
    var rise = Math.min(1, t / 0.6); rise = 1 - Math.pow(1 - rise, 3);   // 沙塵牆從地面升起
    this.wall.scale.y = Math.min(2.4, Math.max(0.8, this.R * 0.55)) * rise * (0.6 + 0.4 * fout);   // 沙塵牆高度跟著半徑（小陣不擋視線）
    this.wall.material.uniforms.uT.value = t; this.wall.material.uniforms.uA.value = a * (this.R < 4 ? 0.6 : 0.9);
    var vfx = this.vfx, c = this.center;
    if (vfx && Math.random() < dt * (this.o.low ? 30 : 60) * a) {   // 邊緣往上飄的沙塵、陣內的碧綠光點
      var ang = Math.random() * 6.28;
      vfx._spawn(c.x + Math.cos(ang) * this.R, c.y + 0.1, c.z + Math.sin(ang) * this.R, Math.cos(ang) * 0.2, 1.2 + Math.random(), Math.sin(ang) * 0.2, 0.8 + Math.random() * 0.5, 0.22, 0.08, this.cDust, this.cDust, 1.2, -0.3, 0.7);
      var rr = Math.sqrt(Math.random()) * this.R * 0.9, a2 = Math.random() * 6.28;
      vfx._spawn(c.x + Math.cos(a2) * rr, c.y + 0.05, c.z + Math.sin(a2) * rr, 0, 0.8 + Math.random() * 0.6, 0, 0.7, 0.08, 0.02, this.cEm, this.cEm, 1, -0.2, 1);
    }
    var self = this;
    (members || []).forEach(function (mb) {                       // 陣內：霸體＋護盾回復
      var st = mb.status || (mb.status = {});
      if (self.inside(mb.pos)) { st.armor = true; st.shieldMax = st.shieldMax || 100; st.shield = Math.min(st.shieldMax, (st.shield || 0) + (self.o.regen || 12) * dt); }
      else st.armor = false;
    });
    if (t >= D) {
      this.active = false; this.group.visible = false;
      (members || []).forEach(function (mb) { if (mb.status) mb.status.armor = false; });
    }
  };
  P.dispose = function () { this.scene.remove(this.group); };

  NS.EarthWard = EarthWard;
})(window);
