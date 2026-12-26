/*!
 * WindBeacon — 風元素特殊技能 1「順風傳音」的特效與信標；瞄準、冷卻在 CharacterSkillSystem 的 type: "beacon"
 *   指尖凝出一隻風之光蝶 → 拖著絲帶狀風軌飛向落點 → 展開垂直青色光柱、風環、風紋與蒲公英光點，光蝶繞著光柱飛
 *   全地圖可見：光柱離鏡頭再遠都有最小寬度、超過鏡頭可視距離也畫得到、隔著山丘建築有淡淡的透視影；
 *   畫面上另有方向與距離標籤（在畫面外時貼在邊緣），小地圖讀 WindBeacon.live 畫標記
 * 用法：
 *   var b = new MFChar.WindBeacon({ THREE, scene, vfx, low, camera, center(), groundAt });
 *   b.hold(取指尖位置(out))   b.send(落點 { x, y, z }, 秒數, onLand)   b.drop()＝取消手上的光蝶
 *   b.receive({ owner, name, x, y, z, left })   隊友的信標（多人連線後由網路層呼叫；同一位玩家只留最新一個）
 *   b.update(dt)   b.clear()   b.dispose()
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, E = NS.EarthCataclysm, PI = Math.PI; if (!E) return;
  var H = 60, NT = 26, OUT = 0.9;
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function es(x) { x = c01(x); return x * x * (3 - 2 * x); }
  function oc(x) { return 1 - Math.pow(1 - c01(x), 3); }
  var HD = E.NOISE + "const vec3 TEAL = vec3(0.10, 0.80, 0.44); const vec3 MIST = vec3(0.90, 1.0, 0.96); const vec3 DEEP = vec3(0.01, 0.32, 0.20);";
  /* 光柱：永遠面向鏡頭的直立光帶；遠處加寬（最小視角）、深度夾在可視範圍內 */
  var PV = "uniform vec3 uB; uniform float uW, uK; varying vec2 vU; void main(){ vec3 c = cameraPosition - uB; c.y = 0.0; float d = length(c); vec3 r = d > 0.001 ? vec3(c.z, 0.0, -c.x) / d : vec3(1.0, 0.0, 0.0); float W = max(uW, d * 0.013); float y = position.y * " + H.toFixed(1) + " * uK; vU = vec2(position.x, y); W *= 1.0 + 2.6 * smoothstep(0.35, 1.0, position.y); gl_Position = projectionMatrix * viewMatrix * vec4(uB + r * position.x * W + vec3(0.0, y, 0.0), 1.0); gl_Position.z = min(gl_Position.z, gl_Position.w * 0.9999); }";
  var PF = HD + "uniform float uT, uA, uGh; varying vec2 vU; void main(){ float x = clamp(vU.x, -1.0, 1.0), y = vU.y, k = y / " + H.toFixed(1) + ", u = asin(x) / 3.14159, ro = sqrt(max(0.0, 1.0 - x * x)); float fr = fbm(vec2(u * 6.0 + y * 0.42 - uT * 1.3, y * 0.24 - uT * 1.1)), bk = fbm(vec2(-u * 6.0 + y * 0.42 - uT * 1.3 + 9.0, y * 0.24 - uT * 1.1 + 4.0)), n = fbm(vec2(x * 1.6 + sin(y * 0.35 - uT * 0.8) * 0.4, y * 0.22 - uT * 0.7));" +
    " float s1 = smoothstep(0.46, 0.74, fr), s2 = smoothstep(0.48, 0.76, bk), core = exp(-x * x * 5.0) * (0.5 + 0.7 * n), soft = 1.0 - smoothstep(0.45, 1.0, abs(x)); float cl = smoothstep(0.30, 1.0, k), fade = (1.0 - smoothstep(0.55, 1.0, k)) * smoothstep(0.0, 0.25, y) * mix(1.0, smoothstep(0.30, 0.62, n + 0.10 * (1.0 - k)), cl);" +
    " float a = (ro * (0.13 + 0.22 * n) + core * 0.24 + s1 * 0.46 * ro + s2 * 0.20 * ro) * soft * fade * uA * mix(1.0, 0.34, uGh); a = min(a, 0.9); if (a < 0.004) discard; vec3 c = mix(mix(DEEP, TEAL, 0.60 + 0.5 * n), MIST, clamp(s1 * 0.62 + core * 0.42 + cl * 0.45, 0.0, 1.0)); gl_FragColor = vec4(c * a, a * 0.86); }";
  /* 風環：水平的氣流環，一圈圈沿光柱上升 */
  var RV = "uniform float uR, uHh; varying vec2 vU; void main(){ vU = uv; float s = 1.0 + 0.10 * (uv.y - 0.5); gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x * uR * s, (uv.y - 0.5) * uHh, position.z * uR * s, 1.0); }";
  var RF = HD + "uniform float uT, uA, uS; varying vec2 vU; void main(){ float a0 = vU.x * 6.2831853; vec2 q = vec2(cos(a0 + uT * 2.6), sin(a0 + uT * 2.6)); float n = fbm(q * 1.5 + vec2(uS, vU.y * 1.4)), n2 = fbm(q * 3.4 + vec2(uS + 4.0, vU.y * 6.0)); float v = 1.0 - abs(vU.y * 2.0 - 1.0); float s = smoothstep(0.34, 0.66, n) * smoothstep(0.0, 0.5, v - (1.0 - n2) * 0.45); float a = s * uA; if (a < 0.005) discard; vec3 c = mix(TEAL, MIST, smoothstep(0.35, 0.75, n2 * 0.7 + v * 0.35)); gl_FragColor = vec4(c * a, a * 0.8); }";
  /* 地面風紋：三道往內捲的弧線＋細圓；uK＝落地時往外推的氣流波 */
  var GV = "varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  var GF = HD + "uniform float uT, uA, uK, uR, uGr; varying vec2 vP; void main(){ vec2 p = vP * uR; float r = length(p); if (r > uR) discard; float a = atan(p.y, p.x), aa = fwidth(r) * 1.2; float R = 1.45 * uGr; float n = fbm(p * 1.7 + vec2(uT * 0.3, 0.0));" +
    " float sp = fract((a + log(r + 0.12) * 2.1 + uT * 1.1) * 3.0 / 6.2831853); float arm = (1.0 - smoothstep(0.03, 0.17, abs(sp - 0.5))) * smoothstep(0.12, 0.4, r) * (1.0 - smoothstep(R * 0.72, R, r)) * (0.55 + 0.8 * n); float li = (1.0 - smoothstep(0.018, 0.018 + aa, abs(r - R))) * 0.9 + (1.0 - smoothstep(0.007, 0.007 + aa, abs(r - R * 1.12))) * 0.6;" +
    " float bw = smoothstep(0.35, 0.7, fbm(vec2(cos(a), sin(a)) * 2.6 + r * 0.8 - uT)); float d = uK * uR - r; float wave = uK > 0.0 && uK < 1.0 ? exp(-pow(d * 3.4, 2.0)) * (0.45 + 0.8 * bw) * (1.0 - uK) + smoothstep(0.0, 0.2, d) * exp(-d * 1.1) * bw * 0.55 * (1.0 - uK) : 0.0;" +
    " float gl = exp(-r * r * 2.2) * 0.75 * uGr, dk = (1.0 - smoothstep(R * 0.4, R * 1.15, r)) * 0.32 * uGr; float v = clamp(max(max(arm, li) * uGr, wave) , 0.0, 1.0); float al = clamp(max(max(v, gl), dk), 0.0, 1.0) * uA; if (al < 0.004) discard; vec3 c = mix(DEEP, mix(TEAL, MIST, clamp(v * 0.75 + gl * 0.5, 0.0, 1.0)), clamp(max(v, gl) * 1.6, 0.0, 1.0)); gl_FragColor = vec4(c * al, al * 0.9); }";
  /* 絲帶：繞著光柱往上的兩道風軌（靜態管線，頂點著色器擺位置） */
  var SF = HD + "uniform float uT, uA; varying vec2 vU; void main(){ float x = vU.x, y = vU.y * 2.0 - 1.0; float n = fbm(vec2(x * 7.0 - uT * 1.4, y * 0.8)); float n2 = fbm(vec2(x * 22.0 - uT * 3.0, y * 2.4 + 5.0)); float a = (1.0 - smoothstep(0.25, 1.0, abs(y) + (n - 0.5) * 0.8)) * smoothstep(0.0, 0.16, x) * (1.0 - smoothstep(0.72, 1.0, x)) * (0.18 + 0.95 * smoothstep(0.36, 0.64, n2)); float ed = smoothstep(0.42, 0.66, n2); a = clamp(a, 0.0, 1.0) * uA; if (a < 0.005) discard; vec3 c = mix(TEAL, MIST, clamp(ed * 0.7 + n * 0.45, 0.0, 1.0)); gl_FragColor = vec4(c * a, a * 0.78); }";
  var SV = "uniform float uT, uP, uGr; varying vec2 vU; void main(){ vU = uv; float s = uv.x, h = s * 5.6 * uGr, a = s * 8.5 + uT * 1.5 + uP, r = 0.62 + 0.30 * sin(s * 5.0 + uT * 0.8 + uP) + s * 0.25; float wd = 0.17 * sin(3.14159 * clamp(s, 0.0, 1.0)) * (0.7 + 0.3 * sin(s * 11.0 + uT * 2.0)); gl_Position = projectionMatrix * modelViewMatrix * vec4(cos(a) * r, h + (uv.y - 0.5) * 2.0 * wd, sin(a) * r, 1.0); }";
  /* 飛行軌跡：位置由程式每幀更新 */
  var TV = "varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }";
  /* 蒲公英光點：冠毛是一圈細絲，越遠看越像光點 */
  var DV = "attribute vec4 aS; uniform float uT, uPx, uA, uGr; varying float vA; varying float vS; void main(){ float k = fract(uT * (0.055 + 0.05 * aS.x) + aS.y); float a = aS.z * 6.2831853 + k * 4.5 + uT * 0.25, r = 0.35 + 1.7 * pow(k, 0.6) * (0.35 + aS.w); vec4 e = modelViewMatrix * vec4(cos(a) * r, 0.15 + k * 6.2 * (0.6 + 0.6 * aS.x) + 0.12 * sin(uT * 1.7 + aS.z * 20.0), sin(a) * r, 1.0); gl_Position = projectionMatrix * e; gl_PointSize = clamp(uPx * (0.09 + 0.10 * aS.w) / max(-e.z, 0.1), 2.0, 64.0); vA = smoothstep(0.0, 0.12, k) * (1.0 - smoothstep(0.65, 1.0, k)) * uA * uGr; vS = aS.z * 6.28 + sin(uT + aS.x * 9.0) * 0.4; }";
  var DF = HD + "varying float vA; varying float vS; void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float c = cos(vS * 0.15), s = sin(vS * 0.15); p = vec2(c * p.x - s * p.y, s * p.x + c * p.y); float r = length(p); if (r > 1.0) discard; float a = atan(p.x, -p.y); float f = pow(0.5 + 0.5 * cos(a * 11.0), 6.0) * smoothstep(1.0, 0.75, r) * smoothstep(0.05, 0.25, r) * 0.75; float tip = f * smoothstep(0.55, 0.8, r); float g = exp(-r * r * 9.0), h = exp(-r * r * 2.6) * 0.28; float v = clamp(f + tip + g + h, 0.0, 1.0) * vA; if (v < 0.01) discard; gl_FragColor = vec4(mix(TEAL, MIST, clamp(f + g, 0.0, 1.0)) * v, v * 0.8); }";
  var WV = "varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  var WF = "uniform sampler2D uM; uniform float uA; varying vec2 vU; void main(){ vec4 t = texture2D(uM, vU); float a = t.a * uA; if (a < 0.01) discard; gl_FragColor = vec4(t.rgb * a * 1.08, a * 0.92); }";
  var BF = "uniform float uA; void main(){ gl_FragColor = vec4(vec3(0.03, 0.36, 0.34) * uA, uA); }";

  function wingTex(T) {                                           // 一側的翅膀：圓潤的前翅＋帶尾突的後翅，深色翅緣加白斑；根部在左邊中間，上方＝頭
    var c = w.document.createElement("canvas"), g; c.width = c.height = 256; g = c.getContext("2d"); g.lineJoin = g.lineCap = "round";
    function wing(p, q, cx, cy, R) {
      g.beginPath(); p(); g.closePath(); g.fillStyle = "#04505a"; g.fill(); g.strokeStyle = "#033f49"; g.lineWidth = 4; g.stroke();
      g.save(); g.clip(); g.save(); g.translate(cx, cy); g.scale(0.83, 0.80); g.translate(-cx, -cy); g.beginPath(); p(); g.closePath(); var r = g.createRadialGradient(6, 128, 6, 6, 128, R); r.addColorStop(0, "#ffffff"); r.addColorStop(0.35, "#b6ffe6"); r.addColorStop(0.75, "#3fe8b6"); r.addColorStop(1, "#14b895"); g.fillStyle = r; g.fill(); g.restore();
      g.strokeStyle = "rgba(4,80,90,.75)"; g.lineWidth = 3.2; q.forEach(function (v) { g.beginPath(); g.moveTo(8, 128); g.quadraticCurveTo(v[0], v[1], v[2], v[3]); g.stroke(); }); g.restore();
    }
    wing(function () { g.moveTo(6, 130); g.bezierCurveTo(50, 128, 120, 122, 158, 142); g.bezierCurveTo(186, 160, 180, 196, 154, 208); g.bezierCurveTo(146, 214, 146, 228, 142, 246); g.bezierCurveTo(132, 250, 126, 232, 118, 218); g.bezierCurveTo(76, 222, 34, 190, 6, 130); }, [[80, 134, 170, 160], [70, 150, 150, 206], [56, 160, 104, 216], [40, 160, 62, 200]], 84, 166, 190);
    wing(function () { g.moveTo(6, 128); g.bezierCurveTo(24, 70, 100, 8, 186, 10); g.bezierCurveTo(226, 14, 232, 52, 214, 82); g.bezierCurveTo(200, 104, 192, 122, 164, 136); g.bezierCurveTo(110, 148, 50, 142, 6, 128); }, [[70, 60, 188, 14], [90, 74, 220, 46], [90, 96, 208, 92], [80, 118, 180, 124]], 108, 84, 232);
    g.fillStyle = "#eafff6"; [[204, 30, 6], [215, 50, 6], [210, 72, 5.5], [197, 94, 5], [184, 113, 4.5], [168, 160, 5], [168, 180, 5], [156, 197, 4.5]].forEach(function (q) { g.beginPath(); g.arc(q[0], q[1], q[2], 0, 7); g.fill(); });
    var t = new T.CanvasTexture(c); t.anisotropy = 4; return t;
  }
  function feelTex(T) {                                           // 一對觸角，尖端有小圓點
    var c = w.document.createElement("canvas"), g; c.width = c.height = 128; g = c.getContext("2d"); g.lineCap = "round"; g.strokeStyle = g.fillStyle = "#04505a"; g.lineWidth = 6;
    [-1, 1].forEach(function (k) { g.beginPath(); g.moveTo(64 + k * 4, 126); g.quadraticCurveTo(64 + k * 12, 50, 64 + k * 46, 16); g.stroke(); g.beginPath(); g.arc(64 + k * 47, 15, 8, 0, 7); g.fill(); }); return new T.CanvasTexture(c);
  }

  function WindBeacon(o) {
    this.o = o; this.tm = { value: 0 }; this.px = { value: 600 }; this.on = []; this.pool = []; this.held = null; this.v = new o.THREE.Vector3(); this.g = new o.THREE.Group(); this.g.name = "WindBeacon"; this.g.userData.mfFx = true; o.scene.add(this.g);
  }
  WindBeacon.live = [];                                           // 目前所有信標（小地圖、解謎機關讀這份）：{ owner, name, x, y, z, left }
  var P = WindBeacon.prototype;

  /** 一組信標的物件（光蝶、軌跡、光柱…），用完放回 pool */
  P.make = function () {
    if (this.pool.length) return this.pool.pop();
    var T = this.o.THREE, self = this, low = !!this.o.low, B = { root: new T.Group(), base: new T.Group() }, i, V = function (x) { return { value: x }; };
    if (!this.geo) {
      this.tex = wingTex(T); this.ftex = feelTex(T); var q = new T.PlaneGeometry(1, 1, 90, 1), pl = new T.PlaneGeometry(2, 1, 1, 24); pl.translate(0, 0.5, 0);
      this.geo = { pl: pl, ri: new T.CylinderGeometry(1, 1, 1, low ? 40 : 64, 1, true), sk: q, wing: new T.PlaneGeometry(1, 1).translate(0.5, 0, 0).rotateX(-PI / 2), body: new T.SphereGeometry(1, 10, 8), feel: new T.PlaneGeometry(0.34, 0.34).translate(0, 0.17, 0).rotateX(-PI / 2) };
    }
    function mesh(geo, vs, fs, u, ord, par) { u.uT = self.tm; var m = new T.Mesh(geo, E.glowMaterial(T, vs, fs, u)); m.frustumCulled = false; m.renderOrder = ord; par.add(m); return m; }
    B.root.add(B.base); this.g.add(B.root);
    var pu = B.pu = { uB: V(new T.Vector3()), uW: V(0.8), uK: V(0), uA: V(0), uGh: V(0) }, gu = { uB: pu.uB, uW: pu.uW, uK: pu.uK, uA: pu.uA, uGh: V(1) };
    B.ghost = mesh(this.geo.pl, PV, PF, gu, 17, B.root); B.ghost.material.depthTest = false; B.pillar = mesh(this.geo.pl, PV, PF, pu, 18, B.root);
    B.gu = { uA: V(0), uK: V(0), uR: V(3.4), uGr: V(0) }; B.gr = mesh(new T.PlaneGeometry(2, 2).rotateX(-PI / 2), GV, GF, B.gu, 14, B.root); B.gr.material.polygonOffset = true; B.gr.material.polygonOffsetFactor = B.gr.material.polygonOffsetUnits = -4;
    B.rings = []; for (i = 0; i < 4; i++) B.rings.push(mesh(this.geo.ri, RV, RF, { uR: V(1), uHh: V(0.3), uA: V(0), uS: V(i * 7.3) }, 19, B.base));
    B.su = { uA: V(0), uGr: V(0) }; B.silk = [0, PI].map(function (p) { return mesh(self.geo.sk, SV, SF, { uA: B.su.uA, uGr: B.su.uGr, uP: V(p) }, 19, B.base); });
    var n = low ? 26 : 54, a = new Float32Array(n * 4); for (i = 0; i < a.length; i++) a[i] = Math.random(); var dg = new T.BufferGeometry(); dg.setAttribute("position", new T.BufferAttribute(new Float32Array(n * 3), 3)); dg.setAttribute("aS", new T.BufferAttribute(a, 4));
    B.seeds = new T.Points(dg, E.glowMaterial(T, DV, DF, { uT: this.tm, uPx: this.px, uA: B.su.uA, uGr: B.su.uGr })); B.seeds.frustumCulled = false; B.seeds.renderOrder = 20; B.base.add(B.seeds);
    B.seeds.onBeforeRender = function (r, s, cam) { var t = r.getRenderTarget(); self.px.value = (t ? t.height : r.domElement.height) * cam.projectionMatrix.elements[5] * 0.5; };
    // 光蝶
    var f = B.fly = new T.Group(); f.rotation.order = "YXZ"; this.g.add(f); B.wu = { uM: V(this.tex), uA: V(1) };
    B.wings = [1, -1].map(function (s) { var p = new T.Group(); p.scale.set(s, 1, -1); mesh(self.geo.wing, WV, WF, { uM: B.wu.uM, uA: B.wu.uA }, 23, p); f.add(p); return p; });
    var bv = "void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";      // 胸腹、頭、觸角（前方＝+z）
    [[0.040, 0.21, -0.03], [0.050, 0.055, 0.20]].forEach(function (q) { var m = mesh(self.geo.body, bv, BF, { uA: B.wu.uA }, 24, f); m.scale.set(q[0], q[0], q[1]); m.position.z = q[2]; });
    var an = mesh(this.geo.feel, WV, WF, { uM: V(this.ftex), uA: B.wu.uA }, 24, f); an.position.z = 0.23; an.rotation.set(0.35, PI, 0);
    B.halo = E.haloMesh(T, null, [[0.10, 0.80, 0.62], [0.85, 1.0, 0.95]]); B.halo.renderOrder = 22; this.g.add(B.halo);
    // 飛行軌跡：兩道絲帶互相纏繞
    B.tr = [0, 1].map(function () { var g = new T.BufferGeometry(), uv = new Float32Array(NT * 4), ix = [], k; for (k = 0; k < NT; k++) { uv[k * 4] = uv[k * 4 + 2] = 1 - k / (NT - 1); uv[k * 4 + 3] = 1; if (k < NT - 1) ix.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2); } g.setAttribute("position", new T.BufferAttribute(new Float32Array(NT * 6), 3)); g.setAttribute("uv", new T.BufferAttribute(uv, 2)); g.setIndex(ix); return mesh(g, TV, SF, { uA: V(0) }, 21, self.g); });
    // 小光蝶：光柱展開時往四周散開飛走
    B.ka = V(0); B.kids = []; for (i = 0; i < (low ? 3 : 7); i++) { var kd = new T.Group(); kd.rotation.order = "YXZ"; kd.visible = false; kd.userData.w = [1, -1].map(function (s) { var p = new T.Group(); p.scale.set(s, 1, -1); mesh(self.geo.wing, WV, WF, { uM: B.wu.uM, uA: B.ka }, 23, p); kd.add(p); return p; }); kd.userData.r = [Math.random(), Math.random(), Math.random()]; B.base.add(kd); B.kids.push(kd); }
    // 方向與距離標籤
    var d = B.tag = w.document.createElement("div"); d.className = "mfc-beacon"; d.innerHTML = "<i></i><b></b><span></span>"; d.hidden = true; w.document.body.appendChild(d);
    if (!w.document.getElementById("mfc-beacon-css")) { var st = w.document.createElement("style"); st.id = "mfc-beacon-css"; st.textContent = ".mfc-beacon{position:fixed;left:0;top:0;z-index:12;pointer-events:none;display:flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;background:rgba(6,62,66,.78);color:#eafff8;font:700 12px/1.2 system-ui,'Noto Sans TC',sans-serif;white-space:nowrap;box-shadow:0 0 0 1.5px rgba(140,255,222,.75)}.mfc-beacon[hidden]{display:none}.mfc-beacon span{color:#8dffdc;font-variant-numeric:tabular-nums}.mfc-beacon i{width:0;height:0;border:5px solid transparent;border-bottom:9px solid #8dffdc;border-top:0}"; w.document.head.appendChild(st); }
    B.show = function (fly, base) { B.root.visible = !!base; B.fly.visible = B.halo.visible = !!fly; }; B.show(false, false); B.tr.forEach(function (m) { m.visible = false; });
    return B;
  };
  P.free = function (B) { B.show(false, false); B.kids.forEach(function (m) { m.visible = false; }); B.tr.forEach(function (m) { m.visible = false; }); B.tag.hidden = true; B.hist = B.tx = null; this.pool.push(B); };
  P.warm = function () { if (this.geo) return; var B = this.make(); B.show(true, true); B.tr.forEach(function (m) { m.visible = true; }); B.wu.uA.value = 0; this.wB = B; this.wN = 3; };      // 先編譯著色器，第一次施放不卡

  P.hold = function (tip) { this.drop(); var B = this.make(); B.t = 0; B.st = "hold"; B.tip = tip; B.hist = null; B.q = null; this.held = B; };
  P.drop = function () { if (this.held) { this.free(this.held); this.held = null; } };
  P.send = function (c, dur, cb) {
    var B = this.held; if (!B) { this.hold(function (v) { return v.set(c.x, c.y + 1, c.z); }); B = this.held; B.fly.position.set(c.x, c.y + 1, c.z); } this.held = null; this.start(B, { owner: "me", name: "", x: c.x, y: c.y, z: c.z, left: dur }, cb);
  };
  P.receive = function (q) { var B = this.make(); B.t = 0; B.fly.position.set(q.x, q.y + 6, q.z); this.start(B, { owner: q.owner, name: q.name || "隊友", x: q.x, y: q.y, z: q.z, left: q.left == null ? 15 : q.left }); };
  P.start = function (B, q, cb) {
    var p = B.fly.position; B.q = q; B.cb = cb; B.dur = q.left; B.a = p.clone(); B.t = 0; B.st = "fly"; B.L = Math.hypot(q.x - p.x, q.z - p.z); B.F = 0.55 + B.L * 0.035; B.hist = []; this.on.push(B);
    if (this.o.vfx) this.o.vfx.burst({ pos: p.clone(), count: this.o.low ? 8 : 18, speed: [0.6, 2], life: [0.3, 0.7], size: [0.08, 0.015], color: [0xeafff6, 0x2fd6a8], up: 0.5, drag: 2.6 });
  };
  /** 落地展開：同一位玩家舊的信標立刻收起 */
  P.open = function (B) {
    var q = B.q, T = this.o.THREE, L = WindBeacon.live; this.on.forEach(function (X) { if (X !== B && X.q.owner === q.owner && X.st === "beam") X.q.left = Math.min(X.q.left, 0.5); });
    for (var i = L.length - 1; i >= 0; i--) if (L[i].owner === q.owner) L.splice(i, 1); L.push(q);
    B.st = "beam"; B.t = 0; B.root.visible = true; B.pu.uB.value.set(q.x, q.y, q.z); B.base.position.set(q.x, q.y, q.z); B.gr.position.set(q.x, q.y + 0.04, q.z); B.gr.scale.setScalar(B.gu.uR.value); E.drape(T, B.gr, B.gr.position, B.gu.uR.value, this.o.groundAt, !!this.o.low);
    if (this.o.vfx) { var c = new T.Vector3(q.x, q.y + 0.25, q.z); this.o.vfx.burst({ pos: c, count: this.o.low ? 16 : 40, speed: [1.2, 4], life: [0.6, 1.4], size: [0.10, 0.02], color: [0xf2fff9, 0x35dcb0], up: 2.2, drag: 2.2 }); }
    if (B.cb) B.cb(q); if (this.o.onOpen) this.o.onOpen(q);
  };
  P.end = function (B) { var i = this.on.indexOf(B); if (i >= 0) this.on.splice(i, 1); i = WindBeacon.live.indexOf(B.q); if (i >= 0) WindBeacon.live.splice(i, 1); this.free(B); };
  P.clear = function () { this.drop(); while (this.on.length) this.end(this.on[0]); };

  /** 光蝶姿勢：p 位置、dir 飛行方向、s 大小、fr 拍翅快慢 */
  P.pose = function (B, yaw, s, a, fr, pitch) {
    var f = B.fly, k = 0.52 + 0.68 * Math.sin(this.tm.value * fr); f.rotation.y = yaw; f.rotation.x = pitch; f.scale.setScalar(s); B.wings[0].rotation.z = k; B.wings[1].rotation.z = -k; B.wu.uA.value = a; B.halo.position.copy(f.position); B.halo.material.uniforms.uS.value = s * 1.7; B.halo.material.uniforms.uA.value = a * 0.34;
  };
  P.trail = function (B, a) {                                      // 兩道絲帶：沿飛過的路徑，左右交錯纏繞
    var h = B.hist, cam = this.o.camera, T = this.o.THREE, d = this._d || (this._d = new T.Vector3()), n = this._n || (this._n = new T.Vector3()), v = this.v, self = this;
    B.tr.forEach(function (m, j) {
      m.visible = a > 0.01 && h.length > 2; if (!m.visible) return; m.material.uniforms.uA.value = a; var A = m.geometry.attributes.position;
      for (var i = 0; i < NT; i++) { var k = Math.min(i, h.length - 1), p = h[k], q = h[Math.min(k + 1, h.length - 1)], o = h[Math.max(0, Math.min(k, h.length - 1) - 1)]; d.subVectors(o, q); if (d.lengthSq() < 1e-8) d.set(0, 1, 0); n.subVectors(cam.position, p).cross(d).normalize(); var s = k / (h.length - 1), w0 = Math.sin(k * 0.55 + j * PI + self.tm.value * 2) * 0.09 * Math.min(1, k * 0.2), wd = 0.045 * Math.sin(PI * (0.12 + 0.88 * (1 - s))) * (1 - s); v.copy(p).addScaledVector(n, w0); v.y += Math.cos(k * 0.55 + j * PI) * 0.03; A.setXYZ(i * 2, v.x - n.x * wd, v.y - n.y * wd, v.z - n.z * wd); A.setXYZ(i * 2 + 1, v.x + n.x * wd, v.y + n.y * wd, v.z + n.z * wd); }
      A.needsUpdate = true;
    });
  };
  P.flock = function (B, t) {
    var a = es(t / 0.25) * (1 - es((t - 1.9) / 1.0)), tm = this.tm.value; B.ka.value = a;
    B.kids.forEach(function (m, i) { m.visible = a > 0.01; if (!m.visible) return; var q = m.userData.r, k = oc(t / 2.6), w0 = i * 2.4 + t * (0.7 + 0.5 * q[0]), r = 0.25 + k * (1.5 + 1.3 * q[1]), f = 0.5 + 0.7 * Math.sin(tm * (19 + 6 * q[2]) + i); m.position.set(Math.cos(w0) * r, 0.5 + t * (0.75 + 0.55 * q[2]) + 0.12 * Math.sin(t * 5 + i), Math.sin(w0) * r); m.rotation.set(-0.45, -w0 - 0.7, 0); m.scale.setScalar(0.085 + 0.045 * q[0]); m.userData.w[0].rotation.z = f; m.userData.w[1].rotation.z = -f; });
  };
  P.push = function (B, dt) { B.ha = (B.ha || 0) + dt; if (!B.hist.length || B.ha > 0.018) { B.ha = 0; B.hist.unshift(B.fly.position.clone()); if (B.hist.length > NT) B.hist.pop(); } else B.hist[0].copy(B.fly.position); };

  P.update = function (dt) {
    this.tm.value += dt; if (this.wN && !--this.wN) { this.free(this.wB); this.wB = null; } var self = this, i, B, k;
    if ((B = this.held)) { B.t += dt; B.tip(B.fly.position); B.fly.position.y += 0.06 + 0.015 * Math.sin(B.t * 9); B.show(true, false); k = es(B.t / 0.35); this.pose(B, B.t * 2.5, 0.03 + 0.11 * k, k, 17, -0.6); }
    for (i = this.on.length - 1; i >= 0; i--) {
      B = this.on[i]; B.t += dt; var q = B.q, p = B.fly.position, t = B.t;
      if (B.st === "fly") {                                        // 弧線飛行：先輕輕揚起，左右飄一下，再落到目標點
        k = c01(t / B.F); var e = k * k * (3 - 2 * k) * 0.55 + k * 0.45, ux = B.L > 0.01 ? (q.x - B.a.x) / B.L : 0, uz = B.L > 0.01 ? (q.z - B.a.z) / B.L : 1, sd = Math.sin(e * PI * 3) * 0.35 * (1 - e) * Math.min(1, B.L * 0.3), px = p.x, pz = p.z;
        p.set(B.a.x + (q.x - B.a.x) * e - uz * sd, B.a.y + (q.y + 0.25 - B.a.y) * e + Math.sin(PI * Math.pow(e, 0.85)) * (0.7 + B.L * 0.10), B.a.z + (q.z - B.a.z) * e + ux * sd); B.show(true, false); this.push(B, dt); this.trail(B, 1);
        this.pose(B, Math.atan2(p.x - px, p.z - pz), 0.14 + 0.03 * es(t / 0.3), 1, 22, -0.5);
        if (this.o.vfx && Math.random() < dt * (this.o.low ? 20 : 46)) this.o.vfx.burst({ pos: p.clone(), count: 1, speed: [0.05, 0.4], life: [0.5, 1.0], size: [0.07, 0.015], color: [0xf4fffb, 0x35dcb0], up: 0.15, drag: 1.5, jitter: 0.12 });
        if (k >= 1) this.open(B); continue;
      }
      q.left -= dt; if (q.left <= 0) { this.end(B); continue; }
      var o = es(q.left / OUT), cp = this.o.camera && this.o.camera.position, so = cp ? 0.4 + 0.6 * es((Math.hypot(cp.x - q.x, cp.z - q.z) - 2.5) / 4) : 1, g = oc(t / 0.7);                   // 收起：光柱變細、淡出
      B.pu.uK.value = oc(t / 0.9); B.pu.uA.value = es(t / 0.25) * o * so;      // so：鏡頭貼近時調淡，不擋住角色
       B.pu.uW.value = 0.80 * (1 + 0.9 * Math.exp(-t * 5)) * (0.35 + 0.65 * o); B.gu.uA.value = o; B.gu.uGr.value = Math.max(0.01, g * (0.4 + 0.6 * o)); B.gu.uK.value = t < 1.1 ? oc(t / 1.1) : 0; B.su.uA.value = o * 0.95 * so; B.su.uGr.value = g;
      B.rings.forEach(function (m, n) { var c = (t * 0.30 + n / 4) % 1, u = m.material.uniforms; if (t < 0.9 && n === 0) c = t / 0.9 * 0.5; m.position.y = 0.15 + c * 4.6; m.rotation.set(0.10 * Math.sin(n * 2 + t), 0, 0.10 * Math.cos(n * 3 + t)); u.uR.value = 0.75 + 0.75 * Math.sin(PI * c); u.uHh.value = 0.34 * (1 - 0.4 * c); u.uA.value = Math.sin(PI * c) * es(t / 0.3) * o * so; });
      // 光蝶繞著光柱飛
      var w0 = t * 1.35, r = 0.95 + 0.18 * Math.sin(t * 0.9), tx = q.x + Math.cos(w0) * r, ty = q.y + 1.55 + 0.35 * Math.sin(t * 1.3), tz = q.z + Math.sin(w0) * r, m0 = Math.min(1, t * 0.9); p.x += (tx - p.x) * m0 * Math.min(1, dt * 9); p.y += (ty - p.y) * m0 * Math.min(1, dt * 5); p.z += (tz - p.z) * m0 * Math.min(1, dt * 9);
      this.push(B, dt); this.trail(B, o * 0.85); this.pose(B, -w0, 0.17, o, 13, -0.55); this.mark(B, o); if (t < 3.2) this.flock(B, t);
      if (this.fx) { var nr = this.fx.near(q); if (nr > 0.02) { this.fx.hum("beacon", 0.045 * nr * o, 900); if ((B.wt = (B.wt || 0) - dt) <= 0) { B.wt = 2.4; if (t > 1) this.fx.pulse(q, 3.4, 0.3, 1.6); } } }
    }
  };
  /** 標籤：光柱在畫面裡＝貼在光柱旁；在畫面外＝貼在畫面邊緣、箭頭指方向 */
  P.mark = function (B, o) {
    var self = this, cam = this.o.camera, d = B.tag, q = B.q; if (!cam || !this.o.center) return; var c = this.o.center(), m = Math.hypot(q.x - c.x, q.z - c.z), W = w.innerWidth, H0 = w.innerHeight, v = this.v.set(q.x, q.y + 2.5, q.z).applyMatrix4(cam.matrixWorldInverse), back = v.z > -0.05;
    v.applyMatrix4(cam.projectionMatrix); var x = v.x, y = v.y; if (back) { x = -x; y = -Math.abs(y); if (Math.abs(x) < 0.3) x = x < 0 ? -0.3 : 0.3; } var sx = (x * 0.5 + 0.5) * W, sy = (0.5 - y * 0.5) * H0, mx = Math.min(100, W * 0.14), mm = w.document.querySelector('.mfs-mm') || w.document.getElementById('wMap'), mr = mm && mm.getBoundingClientRect(), y0 = Math.min(120, H0 * 0.26), y1 = H0 - Math.min(170, H0 * 0.36), off = back || sx < mx || sx > W - mx || sy < y0 || sy > y1;
    if (back) sx = x < 0 ? mx : W - mx; var ty = back ? H0 * 0.5 : Math.max(y0, Math.min(y1, sy)), ml = mr && mr.width && mr.left < W * 0.3 && ty < mr.bottom + 16 && ty > mr.top - 16 ? Math.max(mx, mr.right + 78) : mx; if (sx < ml) off = true;      // 不要被左上角的小地圖蓋住
    var cx = Math.max(ml, Math.min(W - mx, sx)), cy = Math.max(y0, Math.min(y1, back ? H0 * 0.5 : sy)), side = off && (cx !== sx || back);
    d.hidden = m < 2 && !off; if (d.hidden) { B.tx = null; return; }
    this.on.forEach(function (X) { if (X.tx && self.on.indexOf(X) > self.on.indexOf(B) && Math.abs(X.tx[0] - cx) < 150 && Math.abs(X.tx[1] - cy) < 28) cy = X.tx[1] + 30; }); B.tx = [cx, cy];      // 標籤重疊：往下排
    d.style.opacity = o.toFixed(2); d.style.transform = "translate(" + cx.toFixed(1) + "px," + cy.toFixed(1) + "px) translate(-50%,-50%)";
    var i = d.children[0], a = side ? Math.atan2(back ? (x < 0 ? -1 : 1) : sx - cx, back ? 0 : cy - sy) : PI; i.style.transform = "rotate(" + a.toFixed(2) + "rad)";
    var n = q.name ? q.name + "的信標" : "順風信標", s = Math.round(m) + " m"; if (d.children[1].textContent !== n) d.children[1].textContent = n; if (d.children[2].textContent !== s) d.children[2].textContent = s;
  };
  P.dispose = function () {
    this.clear(); if (this.wB) { this.free(this.wB); this.wB = null; } this.pool.forEach(function (B) { B.tag.remove(); B.gr.geometry.dispose(); B.seeds.geometry.dispose(); B.tr.forEach(function (m) { m.geometry.dispose(); }); });
    this.o.scene.remove(this.g); this.g.traverse(function (m) { if (m.material) m.material.dispose(); }); if (this.geo) for (var k in this.geo) this.geo[k].dispose(); if (this.tex) { this.tex.dispose(); this.ftex.dispose(); } this.pool = []; this.geo = null;
  };
  NS.WindBeacon = WindBeacon;
})(window);
