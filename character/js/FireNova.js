/*!
 * FireNova — 火元素的等級特效：範圍魔法「焚天」與能量球命中（Lv.1～5，規模由 PRESETS 決定）
 *   介面和 EarthCataclysm 相同：warm()／fire(中心, 半徑, { preset: "aoe5"｜"orb5", cast, avoid, onImpact })／update(dt)／stop()／dispose()
 *   MFChar.FireOrb.SKIN  火元素能量球的外觀（飛行邏輯共用 EarthOrb）
 *
 * 節奏：蓄力（火焰法陣畫出、外圈燃起小火、火星往中心捲）→ 停頓（火被吸乾、變暗）→ 爆發（白熱閃光、火漩渦沖天、火浪往外推、周圍火柱接連噴發）→ 餘韻（焦土、餘火、黑煙與灰燼）
 * 配色：橙為主、白黃核心、深紅外緣與暗部；和地元素的琥珀金岩石區隔
 * 繪製：地面 1 片、火漩渦 2 層、火浪 1 圈、火焰片（同一批實例）、黑煙、火星；全部只建立一次重複使用
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, E = NS.EarthCataclysm; if (!E) return;
  var EXT = E.EXT, NOISE = E.NOISE, GOLD = 2.39996;
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function outCubic(k) { return 1 - Math.pow(1 - k, 3); }
  function smooth(a, b, x) { x = c01((x - a) / (b - a)); return x * x * (3 - 2 * x); }
  /* det 法陣細節、dark 焦土、dim 環境壓暗、shake 震動、hs 頓幀、pil 火漩渦高度（×半徑）、pw 火漩渦粗細（×半徑）、wall 火浪高度（公尺）、gey 周圍火柱數、res 餘火數、spk 火星、smk 黑煙、imp／after 秒數、halo 閃光 */
  /* burn 焦土範圍（×半徑）；pil＝0 沒有火漩渦時，第一根火柱放在正中央 */
  var PRESETS = {
    aoe1: { det: 1, dark: 0.5, dim: 0, shake: 0.04, hs: 0, pil: 0, pw: 0, wall: 0, gey: 1, res: 3, ring: 0, spk: 0.2, smk: 0.2, burn: 0.4, imp: 0.65, after: 0.7, halo: 0.5 },
    aoe2: { det: 2, dark: 0.6, dim: 0, shake: 0.06, hs: 0, pil: 0, pw: 0, wall: 0.5, gey: 5, res: 6, ring: 7, spk: 0.4, smk: 0.35, burn: 0.62, imp: 0.75, after: 0.95, halo: 0.65 },
    aoe3: { det: 3, dark: 0.68, dim: 0.12, shake: 0.09, hs: 0, pil: 0.6, pw: 0.12, wall: 0.7, gey: 3, res: 9, ring: 10, spk: 0.6, smk: 0.55, burn: 0.78, imp: 0.85, after: 1.2, halo: 0.8 },
    aoe4: { det: 4, dark: 0.75, dim: 0.26, shake: 0.13, hs: 0.04, pil: 0.82, pw: 0.16, wall: 1, gey: 6, res: 12, ring: 14, spk: 0.8, smk: 0.8, burn: 0.9, imp: 0.95, after: 1.45, halo: 0.95 },
    orb1: { det: 0, dark: 0.35, dim: 0, shake: 0, hs: 0, pil: 0, pw: 0, wall: 0, gey: 1, res: 1, ring: 0, spk: 0.15, smk: 0.15, burn: 0.5, imp: 0.45, after: 0.5, halo: 0.75 },
    orb2: { det: 0, dark: 0.45, dim: 0, shake: 0.02, hs: 0, pil: 0, pw: 0, wall: 0, gey: 4, res: 2, ring: 0, spk: 0.3, smk: 0.25, burn: 0.65, imp: 0.5, after: 0.65, halo: 0.9 },
    orb3: { det: 0, dark: 0.55, dim: 0, shake: 0.04, hs: 0, pil: 0, pw: 0, wall: 0.45, gey: 6, res: 4, ring: 0, spk: 0.45, smk: 0.35, burn: 0.8, imp: 0.55, after: 0.85, halo: 1 },
    orb4: { det: 0, dark: 0.65, dim: 0, shake: 0.07, hs: 0, pil: 0.9, pw: 0.19, wall: 0.55, gey: 4, res: 5, ring: 0, spk: 0.6, smk: 0.45, burn: 0.9, imp: 0.65, after: 1, halo: 1.1 },
    aoe5: { det: 5, dark: 0.82, dim: 0.4, shake: 0.18, hs: 0.07, pil: 1.05, pw: 0.2, wall: 1.25, gey: 9, res: 16, ring: 16, spk: 1, burn: 1, smk: 1, imp: 1.05, after: 1.7, halo: 1.1 },
    orb5: { det: 2, dark: 0.75, dim: 0.15, shake: 0.11, hs: 0.04, pil: 1.25, pw: 0.24, wall: 0.7, gey: 5, res: 7, ring: 0, spk: 0.8, burn: 1, smk: 0.6, imp: 0.75, after: 1.2, halo: 1.25 }
  };

  /* ---------- 地面：焦土＋火焰法陣＋燒灼前緣＋餘燼 ---------- */
  var G_VS = "varying vec2 vP; void main(){ vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  var G_FS = NOISE + "uniform float uT, uDraw, uLine, uSqueeze, uDark, uFront, uHeat, uBurn, uFlow, uSeed, uDet, uShock, uShockA; varying vec2 vP; const float PI = 3.14159265;" +
    "vec2 rot(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }" +
    "float poly(vec2 p, float n, float R){ float a = atan(p.x, p.y), k = 2.0 * PI / n; return cos(floor(0.5 + a / k) * k - a) * length(p) - R * cos(PI / n); }" +
    "vec2 stroke(float d, float w, float aa){ d = abs(d); return vec2(1.0 - smoothstep(w - aa, w + aa, d), exp(-max(d - w, 0.0) * 30.0)); }" +
    "void add(inout vec2 acc, vec2 s, float k){ acc.x = max(acc.x, s.x * k); acc.y = max(acc.y, s.y * k); }" +
    "void main(){ vec2 p = vP * " + EXT.toFixed(2) + "; float r = length(p); float edge = 1.0 - smoothstep(1.0, " + EXT.toFixed(2) + ", r); if (edge <= 0.0) discard;" +
    " float th = atan(p.y, p.x), n0 = fbm(p * 4.0 + uSeed), n1 = fbm(p * 11.0 + uSeed * 1.7);" +
    " float dk = uDark * edge * (0.7 + 0.45 * n0) * smoothstep(" + EXT.toFixed(2) + ", 0.85, r + n0 * 0.25); vec3 col = vec3(0.12, 0.045, 0.03) * dk; float al = dk;" +
    // 燒過的地面：炭黑、縫隙透出餘燼，前緣是一圈亮火線
    " if (uBurn > 0.001) { float bf = uFront + (n0 - 0.5) * 0.28 + (n1 - 0.5) * 0.08; float inb = 1.0 - smoothstep(bf - 0.03, bf, r); float ba = uBurn * edge * inb;" +
    "  col = mix(col, vec3(0.055, 0.03, 0.028) + 0.05 * n1, ba * 0.9); al = mix(al, 1.0, ba * 0.9);" +
    "  float ht = clamp(uHeat * (1.35 - r * 0.7) + 0.18 * sin(uT * 5.0 + n0 * 30.0) * uHeat, 0.0, 1.0); float n3 = fbm(p * 17.0 - uSeed + n0 * 2.0); float cw = mix(0.012, 0.075, ht * ht); float coal = max(1.0 - smoothstep(cw * 0.35, cw, abs(n1 - 0.5 + (n0 - 0.5) * 0.35)), (1.0 - smoothstep(cw * 0.15, cw * 0.55, abs(n3 - 0.5))) * 0.7);" +
    "  vec3 cc = mix(vec3(0.35, 0.03, 0.01), vec3(0.95, 0.25, 0.03), smoothstep(0.0, 0.45, ht)); cc = mix(cc, vec3(1.0, 0.68, 0.18), smoothstep(0.45, 0.85, ht)); col = mix(col, cc, coal * ba * smoothstep(0.0, 0.12, ht)); col += vec3(0.8, 0.16, 0.02) * ht * ba * (0.18 + 0.35 * coal);" +
    "  float mol = smoothstep(0.42, 0.0, r) * smoothstep(0.55, 1.0, uHeat); col = mix(col, vec3(1.0, 0.80, 0.32), mol * ba); " +
    "  float bl = exp(-abs(r - bf) * 26.0) * uBurn * edge * smoothstep(0.15, 0.5, uHeat); col += vec3(1.0, 0.45, 0.08) * bl; al = max(al, bl * 0.6); }" +
    // 法陣：三角形是火的主題；線條微微抖動像在燃燒，外圈長出火舌
    " if (uLine > 0.001) { vec2 q = p / uSqueeze; float hz = (fbm(vec2(th * 6.0, r * 8.0 - uT * 2.0) + 3.0) - 0.5) * 0.012; float qr = length(q) + hz, aa = fwidth(qr) * 0.8, tk = fwidth(qr) * 0.5; vec2 s = vec2(0.0);" +
    "  add(s, stroke(qr - 0.93, 0.0085 + tk, aa), 1.0); add(s, stroke(qr - 0.89, 0.002 + tk, aa), 0.7 * step(1.5, uDet));" +
    "  float tg = fbm(vec2(th * 9.0 + uT * 0.4, uT * 1.6 + 7.0)); float fh = 0.10 * smoothstep(0.35, 0.75, tg); float tong = smoothstep(0.93, 0.945, qr) * (1.0 - smoothstep(0.93 + fh * 0.6, 0.93 + fh + 0.01, qr)); add(s, vec2(tong * 0.8, tong * 0.6), 1.0);" +   // 火舌
    "  add(s, stroke(poly(rot(q, uT * 0.3) , 3.0, 0.89), 0.0075 + tk, aa), 1.0); add(s, stroke(poly(rot(q, PI + uT * 0.3), 3.0, 0.89), 0.003 + tk, aa), 0.75 * step(1.5, uDet));" +
    "  add(s, stroke(poly(rot(q, -uT * 0.55), 3.0, 0.445), 0.005 + tk, aa), 1.0 * step(1.5, uDet)); add(s, stroke(qr - 0.445, 0.003 + tk, aa), 0.8); add(s, stroke(qr - 0.20, 0.005 + tk, aa), 1.0);" +
    "  vec2 q2 = rot(q, uT * 0.3 + PI / 6.0); float a6 = floor(atan(q2.y, q2.x) / (PI / 3.0) + 0.5) * PI / 3.0; vec2 g = rot(q2, -a6) - vec2(0.68, 0.0); g = vec2(g.y, g.x); add(s, stroke(length(g) - 0.075, 0.0025 + tk, aa), 0.8 * step(2.5, uDet)); add(s, stroke(poly(g, 3.0, 0.058), 0.0035 + tk, aa), step(2.5, uDet));" +
    "  float ang = fract(th / (2.0 * PI) + qr * 0.5), prog = uDraw * 1.8 - qr * 0.7, vis = smoothstep(ang - 0.03, ang + 0.03, prog), head = exp(-abs(prog - ang) * 20.0) * step(uDraw, 0.995);" +
    "  s *= vis * uLine; vec3 lc = mix(vec3(0.93, 0.26, 0.03), vec3(1.0, 0.86, 0.48), clamp(s.x * 0.35 + head + uFlow * 0.45 + (tg - 0.5) * 0.5, 0.0, 1.0));" +
    "  col = mix(col, lc, s.x); al = mix(al, 1.0, s.x); col += vec3(0.85, 0.20, 0.02) * s.y * (0.45 + head * 0.9 + uFlow * 0.45);" +
    "  float sp = fbm(vec2((th + log(qr + 0.05) * 1.6) * 3.0 / PI * 2.0 + uT * 1.4, qr * 3.0 + uT * 2.6)); sp = smoothstep(0.5, 0.78, sp) * smoothstep(0.95, 0.15, qr) * uFlow * uLine; col += vec3(0.95, 0.30, 0.04) * sp * 0.7; al = max(al, sp * 0.4); }" +
    " float sd = r - uShock - (n0 - 0.5) * 0.08; float sh = exp(-abs(sd) * (sd > 0.0 ? 55.0 : 12.0)) * uShockA * edge; col += vec3(1.0, 0.50, 0.14) * sh; al = max(al, sh * 0.5);" +
    " gl_FragColor = vec4(col, clamp(al, 0.0, 1.0)); }";

  var RAMP = "vec3 fire(float h){ vec3 c = mix(vec3(0.42, 0.03, 0.01), vec3(0.93, 0.20, 0.02), smoothstep(0.0, 0.3, h)); c = mix(c, vec3(1.0, 0.56, 0.08), smoothstep(0.25, 0.58, h)); return mix(c, vec3(1.0, 0.93, 0.62), smoothstep(0.6, 0.95, h)); }";
  /* ---------- 火焰片：繞 Y 軸面向鏡頭，雜訊往上流並咬碎邊緣 ---------- */
  var F_VS = "attribute vec4 aF; attribute vec3 aS; varying vec2 vU; varying float vSeed; varying float vA; void main(){ vU = vec2(uv.x * 2.0 - 1.0, uv.y); vSeed = aF.w; vA = aS.z; vec4 c = modelMatrix * vec4(aF.x, aF.z, aF.y, 1.0); vec2 v = normalize(cameraPosition.xz - c.xz + 0.0001); vec3 side = vec3(v.y, 0.0, -v.x);" +
    " vec3 wp = c.xyz + side * position.x * aS.x + vec3(0.0, (uv.y - 0.04) * aS.y, 0.0); gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0); }";
  var F_FS = NOISE + RAMP + "uniform float uT; varying vec2 vU; varying float vSeed; varying float vA; void main(){ if (vA < 0.01) discard; float y = vU.y, sd = vSeed * 37.0; float n = fbm(vec2(vU.x * 1.1 + sd, y * 1.7 - uT * 2.1 + sd)), n2 = fbm(vec2(vU.x * 2.8 - sd, y * 3.4 - uT * 3.6));" +
    " float x = vU.x + (n - 0.5) * 1.9 * y + sin(uT * 4.0 + sd + y * 5.0) * 0.14 * y; float wd = pow(1.0 - y, 0.75) * smoothstep(-0.05, 0.26, y) * 0.8; float v = 1.0 - abs(x) / max(wd, 0.02) - (n2 - 0.35) * (0.5 + y * 1.6) - (1.0 - vA) * 1.1; if (v <= 0.0) discard;" +
    " float a = smoothstep(0.0, 0.16, v) * smoothstep(0.01, 0.17 + 0.1 * abs(vU.x) + (n2 - 0.5) * 0.12, y); float h = clamp(v * 1.1 - y * 0.3 + 0.02 - (0.5 - n2) * 0.5, 0.0, 1.0); vec3 col = fire(h); gl_FragColor = vec4(col * a * 1.05, a * mix(0.9, 0.6, h)); }";
  /* ---------- 火漩渦：上寬下窄的旋轉火柱；火浪：往外推的一圈火牆（同一個 shader） ---------- */
  var C_VS = E.GH + "uniform float uT, uH, uR0, uTw, uWall; varying vec3 vD; varying float vY; void main(){ float y = position.y; vY = y; vD = vec3(position.x, y, position.z); float a = uTw * (1.0 - uWall); float sw = (1.0 - uWall) * 0.16 * uR0 * y; vec3 q; float rr = uR0 * mix(0.55 + 0.75 * pow(1.0 - y, 5.0) + 0.75 * y * y, 1.0 + 0.0 * y, uWall);" +
    " q.x = position.x * rr + sin(uT * 7.0 + y * 6.0) * sw; q.z = position.z * rr + cos(uT * 6.0 + y * 5.0) * sw; q.y = y * uH + a * 0.0 + uWall * gh(q.xz); gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.0); }";
  var C_FS = NOISE + RAMP + "uniform float uT, uA, uWall, uTw, uF; varying vec3 vD; varying float vY; void main(){ float y = vY; float an = uTw * (uT * 5.0 - y * 4.5) * (1.0 - uWall); float c = cos(an), s = sin(an); vec2 d = vec2(c * vD.x - s * vD.z, s * vD.x + c * vD.z);" +   // 用方向向量取雜訊，接縫處才不會斷
    " float sc = mix(1.7, uF, uWall), up = uT * mix(3.2, 2.4, uWall); float n = fbm(vec2(d.x * sc + d.y * 0.6 * sc + 9.0, y * mix(3.2, 1.2, uWall) - up + d.y * sc)), n2 = fbm(vec2(d.y * sc * 2.0 - d.x * sc + 3.0, y * mix(6.5, 2.4, uWall) - up * 1.7 + d.x * sc * 1.4));" +
    " float cut = mix(0.12 + 0.55 * pow(y, 2.2), 0.06 + 0.95 * y, uWall) + (1.0 - uA) * 0.75; float v = n * 0.75 + n2 * 0.45 - cut + mix(0.0, -0.05, uWall); if (v <= 0.0) discard;" +
    " float a = smoothstep(0.0, 0.13, v) * smoothstep(0.0, 0.03, y + 0.01) * min(1.0, uA * 1.6); float h = clamp(v * 1.25 + (1.0 - y) * 0.10 - 0.06 - (0.5 - n2) * 0.7, 0.0, 1.0); vec3 col = fire(h); gl_FragColor = vec4(col * a, a * mix(0.88, 0.55, h)); }";

  function groundMesh(THREE) {
    var u = {}; ["uT", "uDraw", "uLine", "uDark", "uFront", "uHeat", "uBurn", "uFlow", "uSeed", "uShock", "uShockA"].forEach(function (k) { u[k] = { value: 0 }; }); u.uSqueeze = { value: 1 }; u.uDet = { value: 5 };
    var m = E.glowMaterial(THREE, G_VS, G_FS, u); m.polygonOffset = true; m.polygonOffsetFactor = -4; m.polygonOffsetUnits = -4;
    var g = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), m); g.renderOrder = 14; g.position.y = 0.035; return g;
  }

  /* 主題：其他元素（例如水 TideSurge）換掉法陣、shader、顏色、等級表就能共用同一套節奏；rain＝餘韻粒子改成從上方落下，collapse＝中央柱體結束時往下塌的比例，solid＝柱體與浪牆會遮住自己的背面（水），
     extra(nova, 群組)＝元素自己的額外物件（例如風刃、落葉），回傳 { start(R, L), update(ti, t, k, dt) } */
  var THEME = {
    PRESETS: PRESETS, ground: groundMesh, colV: C_VS, colF: C_FS, tongueV: F_VS, tongueF: F_FS, collapse: 0, rain: false, solid: false,
    ember: [0xffb040, 0xc02806, 0x6a5a54, 0x3a3230], smoke: [[0.13, 0.10, 0.10], [0.42, 0.36, 0.34], [0.75, 0.33, 0.05]], spark: [[0.95, 0.34, 0.05], [1, 0.90, 0.58]], halo: null
  };
  function FireNova(o) { this.T = o.theme || THEME; this.o = o; this.THREE = o.THREE; this.low = !!o.low; this.on = false; this.built = false; }
  var P = FireNova.prototype;
  P.build = function () {
    if (this.built) return; this.built = true;
    var THREE = this.THREE, low = this.low, i, G = this.grp = new THREE.Group(); G.name = "FireNova"; G.userData.mfFx = true;
    var TH = this.T, C3 = function (a) { return new THREE.Color().fromArray(a); };
    this.e1 = new THREE.Color(TH.ember[0]); this.e2 = new THREE.Color(TH.ember[1]); this.a1 = new THREE.Color(TH.ember[2]); this.a2 = new THREE.Color(TH.ember[3]);
    this.gh = E.ghNew(); this.dy = E.flat0;                     // 地面高低差（地形起伏的場景）
    this.ground = TH.ground(THREE); this.gu = this.ground.material.uniforms; G.add(this.ground);
    var quad = this.quad = new THREE.PlaneGeometry(2, 2); this.halo = E.haloMesh(THREE, quad, TH.halo); this.hu = this.halo.material.uniforms; G.add(this.halo);
    this.tm = { value: 0 };
    var cg = this.cyl = new THREE.CylinderGeometry(1, 1, 1, low ? 28 : 48, low ? 10 : 18, true); cg.translate(0, 0.5, 0);
    var self = this;
    function cyl(wall, order) { var m = new THREE.Mesh(cg, E.glowMaterial(THREE, TH.colV, TH.colF, { uT: self.tm, uH: { value: 1 }, uR0: { value: 1 }, uTw: { value: 1 }, uWall: { value: wall }, uA: { value: 0 }, uF: { value: 5 }, uGH: self.gh.uGH, uGR: self.gh.uGR })); m.renderOrder = order; m.frustumCulled = false; m.material.depthWrite = !!TH.solid; G.add(m); return m; }
    this.pil = [cyl(0, 18), cyl(0, 19)]; this.pil[1].material.uniforms.uTw.value = -0.8; this.wall = cyl(1, 17);
    // 火焰片
    var nF = this.nF = low ? 26 : 44; this.fl = []; for (i = 0; i < nF; i++) this.fl.push({});
    function inst(n) { var g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute("position", quad.attributes.position); g.setAttribute("uv", quad.attributes.uv); g.instanceCount = n; return g; }
    var fg = inst(nF); this.aF = new THREE.InstancedBufferAttribute(new Float32Array(nF * 4), 4); this.aS = new THREE.InstancedBufferAttribute(new Float32Array(nF * 3), 3); this.aS.setUsage(THREE.DynamicDrawUsage); fg.setAttribute("aF", this.aF); fg.setAttribute("aS", this.aS);
    this.flames = new THREE.Mesh(fg, E.glowMaterial(THREE, TH.tongueV, TH.tongueF, { uT: this.tm })); this.flames.frustumCulled = false; this.flames.renderOrder = 18; G.add(this.flames);
    // 黑煙、火星（和地元素共用 shader）
    this.ti = { value: -1 }; this.uz = { value: 1 }; this.tex = E.smokeTex(THREE);
    var nD = this.nD = low ? 14 : 30, aD = new Float32Array(nD * 4), aE = new Float32Array(nD * 3);
    for (i = 0; i < nD; i++) { var mid = i % 2 === 0; aD.set([i * GOLD, mid ? 0.05 : 0.25, mid ? rnd(0.05, 0.25) : rnd(0.3, 0.65), Math.random()], i * 4); aE.set([mid ? rnd(0.35, 0.9) : rnd(0.25, 0.7), rnd(1.3, 2.1), mid ? rnd(2.5, 5) : rnd(1, 2.4)], i * 3); }
    var dg = new THREE.BufferGeometry(); dg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(nD * 3), 3)); dg.setAttribute("aD", new THREE.BufferAttribute(aD, 4)); dg.setAttribute("aE", new THREE.BufferAttribute(aE, 3));
    this.du = { uTex: { value: this.tex }, uTI: this.ti, uGH: this.gh.uGH, uGR: this.gh.uGR, uScale: this.o.vfx && this.o.vfx.mat ? this.o.vfx.mat.uniforms.uScale : { value: 500 }, uR: { value: 5 }, uZ: this.uz, uC1: { value: C3(TH.smoke[0]) }, uC2: { value: C3(TH.smoke[1]) }, uC3: { value: C3(TH.smoke[2]) } };
    this.smoke = new THREE.Points(dg, E.out(new THREE.ShaderMaterial({ vertexShader: E.SH.dustV, fragmentShader: E.SH.dustF, uniforms: this.du, transparent: true, depthWrite: false }))); this.smoke.frustumCulled = false; this.smoke.renderOrder = 16; G.add(this.smoke);
    var nS = this.nS = low ? 40 : 110, aV = new Float32Array(nS * 4), aO = new Float32Array(nS * 2);
    for (i = 0; i < nS; i++) { var a = rnd(0, 6.283), sp = rnd(2, 10); aV.set([Math.cos(a) * sp, rnd(5, 15), Math.sin(a) * sp, rnd(0.6, 1.5)], i * 4); aO.set([Math.cos(a) * rnd(0, 0.8), Math.sin(a) * rnd(0, 0.8)], i * 2); }
    var sg = inst(nS); sg.setAttribute("aV", new THREE.InstancedBufferAttribute(aV, 4)); sg.setAttribute("aO", new THREE.InstancedBufferAttribute(aO, 2));
    this.sparks = new THREE.Mesh(sg, E.glowMaterial(THREE, E.SH.sparkV, E.SH.sparkF, { uTI: this.ti, uZ: this.uz, uK0: { value: C3(TH.spark[0]) }, uK1: { value: C3(TH.spark[1]) } })); this.sparks.frustumCulled = false; this.sparks.renderOrder = 20; G.add(this.sparks);
    this.ex = TH.extra ? TH.extra(this, G) : null;
  };
  P.zero = function () { var u = this.gu; ["uDraw", "uLine", "uDark", "uFront", "uHeat", "uBurn", "uFlow", "uShockA"].forEach(function (k) { u[k].value = 0; }); this.hu.uA.value = 0; this.ti.value = -1; this.pil.concat(this.wall).forEach(function (m) { m.material.uniforms.uA.value = 0; }); };
  P.warm = function () { if (this.on || this.warmed) return; this.build(); this.warmed = true; this.L = this.T.PRESETS.aoe5; this.R = 5; this.t = 0; this.cast = 1; this.layout({ x: 0, y: 0, z: 0 }, 5, null); if (this.ex) this.ex.start(5, this.L); this.zero(); this.drawFlames(0, 1); this.o.scene.add(this.grp); this.warmT = 0.15; };

  /** 火焰片：外圈小火（蓄力）、周圍火柱（爆發，依序噴發）、餘火（餘韻） */
  P.layout = function (c, R, avoid) {
    var L = this.L, low = this.low, nr = low ? Math.ceil(L.ring * 0.55) : L.ring, ng = low ? Math.ceil(L.gey * 0.7) : L.gey, off = rnd(0, 6.283), z = this.uz.value, self = this;
    this.fl.forEach(function (f, i) {
      var a, d; f.k = i < nr ? 0 : i < nr + ng ? 1 : i < nr + ng + L.res ? 2 : 3; f.seed = Math.random();
      if (f.k === 0) { a = i / nr * 6.283 + off; d = 0.93; f.h = rnd(0.5, 0.95); f.w = rnd(0.24, 0.36); f.dl = i / nr; }
      else if (f.k === 1) { var j = i - nr; a = j / ng * 6.283 + off + rnd(-0.12, 0.12); d = (j % 2 ? 0.8 : 0.5) * L.burn; f.h = rnd(0.36, 0.56) * R * (d < 0.6 ? 1.05 : 0.8) * (0.55 + 0.45 * L.burn); if (!L.pil && !j) { d = 0; f.h = R * (0.3 + 0.35 * L.burn); } f.w = f.h * 0.3; f.dl = !L.pil && !j ? 0 : 0.12 + j * 0.05 * Math.min(2, 9 / ng) * 0.8; }
      else { a = i * GOLD + off; d = Math.sqrt(rnd(0.03, 0.85)) * L.burn; f.h = rnd(0.45, 1.15) * (0.35 + 0.65 * z); f.w = f.h * rnd(0.38, 0.5); f.dl = rnd(0.15, 0.5); f.end = rnd(0.35, 0.95); }
      f.x = Math.cos(a) * d * R; f.z = Math.sin(a) * d * R;
      if (avoid && f.k && Math.hypot(c.x + f.x - avoid.x, c.z + f.z - avoid.z) < 1.3) f.k = 3;   // 角色站的地方不燒
      self.aF.setXYZW(i, f.x, f.z, self.dy(f.x, f.z), f.seed);
    });
    this.aF.needsUpdate = true;
  };
  P.drawFlames = function (t, cast) {
    var L = this.L, ti = t - cast, A = this.aS, k = cast ? c01(t / cast) : 1;
    this.fl.forEach(function (f, i) {
      var a = 0, h = f.h, wd = f.w;
      if (f.k === 0 && ti < 0.12) { a = smooth(0.12 + f.dl * 0.35, 0.3 + f.dl * 0.35, k) * (1 - 0.75 * smooth(0.86, 1, k)) * (ti > 0 ? 1 - ti / 0.12 : 1); h *= 0.4 + 0.6 * a; }
      else if (f.k === 1 && ti > f.dl) { var s = ti - f.dl; a = Math.min(1, s / 0.07) * (1 - smooth(0.34, 0.85, s)); h *= 0.35 + 0.65 * outCubic(c01(s / 0.16)) + 0.15 * c01(s); wd *= 1 + 0.35 * s; }
      else if (f.k === 2 && ti > f.dl) { var e = L.imp + L.after * f.end; a = smooth(f.dl, f.dl + 0.25, ti) * (1 - smooth(e - 0.55, e, ti)); h *= 0.5 + 0.5 * a; }
      A.setXYZ(i, wd, h, a);
    });
    A.needsUpdate = true;
  };

  P.fire = function (pos, R, o) {
    if (this.on) this.stop(); this.build();
    var L = this.L = this.T.PRESETS[o.preset] || this.T.PRESETS.aoe5; this.R = R; this.cast = o.cast === 0 ? 0 : Math.max(0.35, o.cast || 1); this.cb = o.onImpact; this.t = 0; this.hit = this.w2 = false; this.on = true; this.warmT = 0; this.emb = 0; this.pos = { x: pos.x, y: pos.y, z: pos.z };
    this.dy = E.drape(this.THREE, this.ground, pos, R * EXT, this.o.groundAt, this.low); E.ghFill(this.gh, this.dy, R * 1.15);
    this.uz.value = Math.max(0.3, Math.min(1, R / 5.5)); this.layout(pos, R, o.avoid); this.zero();
    this.grp.position.set(pos.x, pos.y, pos.z); this.ground.scale.setScalar(R * EXT); this.du.uR.value = R; this.gu.uSeed.value = rnd(1, 40); this.gu.uSqueeze.value = 1; this.gu.uDet.value = L.det;
    this.sparks.geometry.instanceCount = Math.round(this.nS * L.spk); this.smoke.geometry.setDrawRange(0, Math.round(this.nD * L.smk));
    if (this.ex) this.ex.start(R, L, o.avoid && { x: o.avoid.x - pos.x, z: o.avoid.z - pos.z });
    this.o.scene.add(this.grp);
  };
  P.stop = function () { this.on = false; if (this.grp && this.grp.parent) this.grp.parent.remove(this.grp); if (this.o.dim) this.o.dim(0); };

  P.update = function (dt) {
    if (!this.on) { if (this.warmT > 0) { this.warmT -= dt; if (this.warmT <= 0) this.stop(); } return; }
    this.t += dt; this.tm.value += dt;
    var t = this.t, cast = this.cast, ti = t - cast, k = cast ? c01(t / cast) : 1, L = this.L, R = this.R, z = this.uz.value, u = this.gu, h = this.hu, v = this.o.vfx, p = this.pos, I = L.imp, AF = L.after, a, d;
    u.uT.value = t; this.ti.value = ti < 0 ? -1 : ti;
    if (ti < 0) {
      var hold = smooth(0.86, 1, k);
      u.uDraw.value = smooth(0, 0.7, k); u.uLine.value = 1 - 0.6 * hold; u.uSqueeze.value = 1 - 0.14 * hold; u.uFlow.value = smooth(0.3, 0.8, k) * (1 - 0.5 * hold); u.uDark.value = L.dark * smooth(0, 0.5, k);
      this.halo.position.y = 0.5 + 0.6 * k; h.uA.value = smooth(0.2, 0.8, k) * 0.9; h.uS.value = (0.6 + 1.6 * smooth(0.2, 0.85, k)) * (1 - 0.75 * hold); h.uHot.value = 0;
      if (this.o.dim && L.dim) this.o.dim(L.dim * smooth(0.1, 0.9, k));
      if (v && k > 0.12 && k < 0.92) {                              // 火星繞著中心往內捲
        this.emb += dt * (this.low ? 45 : 110);
        while (this.emb >= 1) { this.emb -= 1; a = rnd(0, 6.283); d = R * rnd(0.5, 1); v._spawn(p.x + Math.cos(a) * d, p.y + this.dy(Math.cos(a) * d, Math.sin(a) * d) + rnd(0.05, 0.5), p.z + Math.sin(a) * d, (-Math.cos(a) * 1.5 - Math.sin(a) * 1.3) * d, rnd(0.4, 1.8), (-Math.sin(a) * 1.5 + Math.cos(a) * 1.3) * d, 0.55, 0.09, 0.02, this.e1, this.e2, 0, 0, 1); }
      }
    } else {
      if (!this.hit) { this.hit = true; if (this.o.shake && L.shake) this.o.shake(L.shake, 0.35 + L.shake); if (this.o.hitStop && L.hs) this.o.hitStop(L.hs); if (this.cb) this.cb(); }
      if (!this.w2 && ti > 0.3) { this.w2 = true; if (this.o.shake) this.o.shake(L.shake * 0.45, 0.4); }
      var fade = smooth(I + 0.35 * AF, I + AF, ti), fl = c01(ti / 0.3), wk = c01(ti / 0.62);
      u.uSqueeze.value = 0.86 + 0.14 * outCubic(c01(ti / 0.1)); u.uDraw.value = 1; u.uLine.value = cast ? Math.max(0, 1 - ti / 0.4) : L.det > 1 ? Math.min(1, ti / 0.08) * (1 - smooth(I * 0.6, I + AF * 0.5, ti)) : 0; u.uFlow.value = 0;
      u.uDark.value = L.dark * (1 - fade) * (cast ? 1 : c01(ti / 0.08)); u.uBurn.value = 1 - fade; u.uFront.value = 0.1 + (1.05 * L.burn - 0.1) * outCubic(c01(ti / 0.55)); u.uHeat.value = ti < 0.5 ? 1 : Math.pow(1 - c01((ti - 0.5) / (I + AF * 0.6)), 1.2);
      u.uShock.value = 0.05 + 1.32 * outCubic(c01(ti / 0.45)); u.uShockA.value = Math.pow(1 - c01(ti / 0.5), 1.2);
      h.uA.value = Math.pow(1 - fl, 1.5) * 1.15; h.uS.value = (1.2 + 5 * outCubic(fl)) * L.halo * (0.25 + 0.75 * z); h.uHot.value = 1 - fl; this.halo.position.y = 0.4 + 0.9 * z;
      var pa = Math.min(1, ti / 0.06) * (1 - smooth(I * 0.62, I * 1.15, ti)), ph = R * L.pil * (0.15 + 0.85 * outCubic(c01(ti / 0.24)) + 0.12 * ti) * (1 - this.T.collapse * smooth(I * 0.6, I * 1.15, ti));   // 火漩渦：沖天後由上往下散掉
      this.pil.forEach(function (m, i) { var c = m.material.uniforms; c.uA.value = pa; c.uH.value = ph * (i ? 0.72 : 1); c.uR0.value = R * L.pw * (i ? 0.62 : 1) * (0.75 + 0.35 * outCubic(c01(ti / 0.3)) + 0.25 * smooth(I * 0.6, I * 1.1, ti)); m.visible = L.pil > 0 && pa > 0.01; });
      var wu = this.wall.material.uniforms; wu.uR0.value = R * (0.4 + 0.6 * L.burn) * (0.08 + 1.05 * (1 - Math.pow(1 - wk, 2.2))); wu.uH.value = L.wall * (0.6 + 0.6 * Math.sin(Math.min(1, wk * 1.2) * Math.PI * 0.6)); wu.uF.value = 2 + 5 * wk; wu.uA.value = 1 - smooth(0.55, 1, wk); this.wall.visible = L.wall > 0 && wk < 1;
      if (this.o.dim && L.dim) this.o.dim(L.dim * (1 - smooth(0.2, I + 0.8, ti)));
      if (v && ti > 0.2 && ti < I + AF * 0.7) {                     // 餘燼往上飄，夾雜灰燼
        this.emb += dt * (this.low ? 22 : 50) * L.spk * (0.4 + 0.6 * z);
        while (this.emb >= 1) { this.emb -= 1; var ash = Math.random() < 0.25; a = rnd(0, 6.283); d = Math.sqrt(Math.random()) * R * 0.95 * L.burn;
          if (this.T.rain) { v._spawn(p.x + Math.cos(a) * d, p.y + rnd(2.5, 5) * (0.4 + 0.6 * z), p.z + Math.sin(a) * d, 0, -rnd(3, 5), 0, 0.75, rnd(0.05, 0.09), 0.04, ash ? this.a1 : this.e1, ash ? this.a2 : this.e2, 0, 5, 1); continue; }
          v._spawn(p.x + Math.cos(a) * d, p.y + this.dy(Math.cos(a) * d, Math.sin(a) * d) + 0.15, p.z + Math.sin(a) * d, rnd(-0.4, 0.4), rnd(0.8, 2.4), rnd(-0.4, 0.4), rnd(0.8, 1.7), rnd(0.05, 0.11), 0.015, ash ? this.a1 : this.e1, ash ? this.a2 : this.e2, 0.4, 0, 1); }
      }
    }
    if (ti < 0) { this.pil[0].visible = this.pil[1].visible = this.wall.visible = false; }
    this.drawFlames(t, cast); if (this.ex) this.ex.update(ti, t, k, dt);
    if (ti >= I + AF) this.stop();
  };
  P.dispose = function () {
    if (!this.built) return; this.stop(); this.grp.traverse(function (m) { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); this.tex.dispose(); this.built = this.warmed = false;
  };
  FireNova.PRESETS = PRESETS; FireNova.THEME = THEME; FireNova.SH = { ramp: RAMP, tongueF: F_FS }; FireNova.groundMesh = groundMesh;
  NS.FireNova = FireNova;

  /* ======================= 火元素能量球外觀 ======================= */
  var O_VS = "uniform float uT; varying vec3 vL; varying vec3 vN; varying vec3 vV;" + NOISE + "void main(){ vec3 n = normalize(position); float d = vn(n.xy * 2.2 + uT * 1.7) + vn(n.yz * 2.2 - uT * 1.9); vec4 q = vec4(n * (0.86 + 0.16 * d), 1.0); vL = n;\n#ifdef USE_INSTANCING\n q = instanceMatrix * q; vN = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * n);\n#else\n vN = normalize(normalMatrix * n);\n#endif\n vec4 m = modelViewMatrix * q; vV = normalize(-m.xyz); gl_Position = projectionMatrix * m; }";
  var O_FS = NOISE + RAMP + "uniform float uT; varying vec3 vL; varying vec3 vN; varying vec3 vV; void main(){ float n = (fbm(vL.xy * 2.6 + uT * vec2(0.8, 1.6)) + fbm(vL.yz * 2.6 - uT * vec2(1.5, 0.7)) + fbm(vL.zx * 2.6 + 5.0)) / 3.0; float f = max(0.0, dot(normalize(vN), normalize(vV))); float h = smoothstep(0.38, 0.66, n) * 0.72 + pow(f, 2.0) * 0.26; gl_FragColor = vec4(fire(clamp(h, 0.12, 1.0)), 1.0); }";
  var RING_FS = NOISE + RAMP + "uniform float uT, uA; varying vec2 vP; void main(){ float r = length(vP), th = atan(vP.y, vP.x); if (r > 1.0) discard; vec2 d = vP / max(r, 0.01); float n = fbm(d * 2.4 + vec2(uT * 1.8, -uT * 1.3)); float sw = 0.5 + 0.5 * sin(th * 2.0 - uT * 11.0);" +
    " float w = 0.03 + 0.20 * n * sw; float v = 1.0 - abs(r - 0.74 - (n - 0.5) * 0.22) / w; if (v <= 0.0) discard; float a = smoothstep(0.0, 0.35, v) * (0.35 + 0.65 * sw) * uA; gl_FragColor = vec4(fire(clamp(v * 0.95, 0.0, 1.0)) * a, a * 0.7); }";
  NS.FireOrb = {
    VX: { core: 0xff8a1a, glow: 0xd82c06, hot: 0xfff2c0, charge: { color: [0xffb040, 0xd02408], rate: 34 }, trail: { color: [0xffa030, 0xa01a04], rate: 34, size: [0.10, 0.02] }, explode: { color: [0xffb040, 0xd02408], count: 0, ring: 0xff6a14, flash: 0xffa030 }, fizzle: { color: [0xffb060, 0x401005], count: 14 }, smoke: [0xff8a3a, 0x6a5a54] },
    SKIN: {
      LV: {
        1: { size: 0.95, len: 1.0, wid: 1.2, halo: 3.0, shards: 0, side: 0, rings: 0, tails: 1, circle: 0, det: 0 },
        2: { size: 1.1, len: 1.9, wid: 1.6, halo: 3.6, shards: 0, side: 0, rings: 0, tails: 1, circle: 0, det: 0 },
        3: { size: 1.2, len: 2.4, wid: 1.7, halo: 4.0, shards: 4, side: 0, rings: 0, tails: 1, circle: 0, det: 0 },
        4: { size: 1.3, len: 2.9, wid: 1.9, halo: 4.4, shards: 3, side: 2, rings: 1, tails: 1, circle: 0.95, det: 2 },
        5: { size: 1.45, len: 3.6, wid: 2.1, halo: 5.0, shards: 0, side: 2, rings: 2, tails: 3, circle: 1.5, det: 5 }
      },
      tail: [[0.55, 0.05, 0.01], [0.98, 0.34, 0.03], [1.0, 0.90, 0.55]], ember: [0xffb040, 0xc02806], ringFS: RING_FS,
      make: function (THREE, E2, rock) {
        rock.dispose(); var time = { value: 0 }, mk = function () { return E.out(new THREE.ShaderMaterial({ vertexShader: O_VS, fragmentShader: O_FS, uniforms: { uT: time } })); };
        return { rock: new THREE.IcosahedronGeometry(1, 3), chip: new THREE.IcosahedronGeometry(1, 2), mat: mk(), chipMat: mk(), time: time };
      },
      ground: groundMesh
    }
  };
})(window);
