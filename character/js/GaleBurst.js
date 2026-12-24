/*!
 * GaleBurst — 風元素的等級特效：範圍魔法「天穹風暴」與能量球命中（Lv.1～5，規模由 PRESETS 決定）
 *   節奏與介面共用 FireNova，這裡只換主題：風紋法陣、龍捲風、氣流環、小旋風，另加弧形風刃與飛旋落葉
 *   MFChar.WindOrb.SKIN  風元素能量球的外觀（飛行邏輯共用 EarthOrb）
 * 配色：跟法杖水晶一致的淡青色（0xbff0ff）＋白色刃光，暗部灰藍青；落葉維持綠色。風是半透明的細帶，看得到後面的東西
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, E = NS.EarthCataclysm, F = NS.FireNova; if (!E || !F) return;
  var EXT = E.EXT, NOISE = E.NOISE, GOLD = 2.39996;
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function smooth(a, b, x) { x = c01((x - a) / (b - a)); return x * x * (3 - 2 * x); }
  /* 欄位同 FireNova.PRESETS：pil 龍捲風高度、wall 氣流環高度、gey 周圍小旋風；另加 blade 風刃數、leaf 落葉比例 */
  var PRESETS = {
    aoe1: { det: 1, dark: 0.55, dim: 0, shake: 0.03, hs: 0, pil: 0, pw: 0, wall: 0, gey: 1, res: 0, ring: 0, spk: 0.2, smk: 0.2, burn: 0.45, imp: 0.7, after: 0.7, halo: 0.45, blade: 0, leaf: 0.2 },
    aoe2: { det: 2, dark: 0.62, dim: 0, shake: 0.05, hs: 0, pil: 0, pw: 0, wall: 0.45, gey: 4, res: 0, ring: 0, spk: 0.35, smk: 0.35, burn: 0.6, imp: 0.8, after: 0.9, halo: 0.55, blade: 0, leaf: 0.35 },
    aoe3: { det: 3, dark: 0.68, dim: 0.1, shake: 0.08, hs: 0, pil: 0.62, pw: 0.13, wall: 0.55, gey: 0, res: 0, ring: 0, spk: 0.5, smk: 0.5, burn: 0.76, imp: 0.95, after: 1.15, halo: 0.65, blade: 0.18, leaf: 0.6 },
    aoe4: { det: 4, dark: 0.75, dim: 0.2, shake: 0.11, hs: 0.04, pil: 0.96, pw: 0.22, wall: 0.85, gey: 5, res: 0, ring: 0, spk: 0.65, smk: 0.65, burn: 0.9, imp: 1.1, after: 1.35, halo: 0.72, blade: 0.8, leaf: 0.8 },
    orb1: { det: 0, dark: 0.38, dim: 0, shake: 0, hs: 0, pil: 0, pw: 0, wall: 0, gey: 1, res: 0, ring: 0, spk: 0.15, smk: 0.15, burn: 0.55, imp: 0.45, after: 0.5, halo: 0.6, blade: 0, leaf: 0.08 },
    orb2: { det: 0, dark: 0.46, dim: 0, shake: 0.02, hs: 0, pil: 0, pw: 0, wall: 0.25, gey: 3, res: 0, ring: 0, spk: 0.28, smk: 0.25, burn: 0.7, imp: 0.5, after: 0.6, halo: 0.68, blade: 0.13, leaf: 0.15 },
    orb3: { det: 0, dark: 0.54, dim: 0, shake: 0.03, hs: 0, pil: 0, pw: 0, wall: 0.4, gey: 4, res: 0, ring: 0, spk: 0.4, smk: 0.3, burn: 0.85, imp: 0.6, after: 0.75, halo: 0.75, blade: 0.38, leaf: 0.25 },
    orb4: { det: 0, dark: 0.64, dim: 0, shake: 0.06, hs: 0, pil: 1.0, pw: 0.24, wall: 0.5, gey: 2, res: 0, ring: 0, spk: 0.5, smk: 0.4, burn: 0.95, imp: 0.72, after: 0.85, halo: 0.82, blade: 0.5, leaf: 0.38 },
    aoe5: { det: 5, dark: 0.8, dim: 0.32, shake: 0.15, hs: 0.06, pil: 1.2, pw: 0.27, wall: 1.0, gey: 6, res: 0, ring: 0, spk: 0.8, smk: 0.8, burn: 1, imp: 1.25, after: 1.6, halo: 0.8, blade: 1, leaf: 1 },
    orb5: { det: 2, dark: 0.72, dim: 0.1, shake: 0.09, hs: 0.04, pil: 1.35, pw: 0.3, wall: 0.6, gey: 3, res: 0, ring: 0, spk: 0.6, smk: 0.5, burn: 1, imp: 0.85, after: 1.0, halo: 0.9, blade: 0.6, leaf: 0.5 }
  };

  /* ---------- 地面：風紋法陣＋被風掃過的渦紋＋斬痕 ---------- */
  var G_VS = "varying vec2 vP; void main(){ vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  var G_FS = NOISE + "uniform float uT, uDraw, uLine, uSqueeze, uDark, uFront, uHeat, uBurn, uFlow, uSeed, uDet, uShock, uShockA; varying vec2 vP; const float PI = 3.14159265;" +
    "vec2 rot(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }" +
    "vec2 stroke(float d, float w, float aa){ d = abs(d); return vec2(1.0 - smoothstep(w - aa, w + aa, d), exp(-max(d - w, 0.0) * 32.0)); }" +
    "void add(inout vec2 acc, vec2 s, float k){ acc.x = max(acc.x, s.x * k); acc.y = max(acc.y, s.y * k); }" +
    // 弧形筆劃：中段粗、兩端尖（風的主題）
    "vec2 arc(vec2 p, float R, float half_, float w, float aa){ float a = abs(atan(p.y, p.x)); float k = clamp(1.0 - a / half_, 0.0, 1.0); return stroke(length(p) - R, w * sqrt(k) , aa) * step(0.001, k) * smoothstep(0.0, 0.12, k); }" +
    "float wisps(vec2 p, float r, float t){ float a = atan(p.y, p.x); float sp = a + log(r + 0.06) * 2.6 + t; float n = fbm(vec2(cos(sp) * 1.6 + r * 7.0, sin(sp) * 1.6 - r * 5.0)); float n2 = fbm(vec2(cos(sp) * 3.0 - r * 17.0, sin(sp) * 3.0 + r * 15.0)); return smoothstep(0.52, 0.72, n * 0.55 + n2 * 0.5); }" +
    "void main(){ vec2 p = vP * " + EXT.toFixed(2) + "; float r = length(p); float edge = 1.0 - smoothstep(1.0, " + EXT.toFixed(2) + ", r); if (edge <= 0.0) discard;" +
    " float th = atan(p.y, p.x), n0 = fbm(p * 4.0 + uSeed); float wi = wisps(p, r, -uT * 3.4);" +
    " float dk = uDark * edge * (0.72 + 0.4 * n0) * smoothstep(" + EXT.toFixed(2) + ", 0.85, r + n0 * 0.2); vec3 col = vec3(0.038, 0.093, 0.123) * dk; float al = dk;" +
    // 風掃過的地面：渦紋氣流＋斬痕（亮白 → 翠綠 → 暗去）
    " if (uBurn > 0.001) { float inb = 1.0 - smoothstep(uFront - 0.12, uFront + 0.05, r + (n0 - 0.5) * 0.2); float ba = uBurn * edge * inb; col = mix(col, vec3(0.052, 0.128, 0.168), ba * 0.45); al = max(al, ba * 0.62);" +
    "  float ws = wi * ba * (0.35 + 0.65 * uHeat); col = mix(col, vec3(0.73, 0.93, 1.00), ws * 0.75); al = mix(al, 1.0, ws * 0.55);" +
    "  float cut = 0.0, cg = 0.0; for (int i = 0; i < 9; i++) { float fi = float(i), h1 = h21(vec2(fi, uSeed)), h2 = h21(vec2(fi + 9.0, uSeed)); float a = fi * 2.39996 + h1; float rr = 0.28 + 0.62 * h2; vec2 c = vec2(cos(a), sin(a)) * rr; vec2 q = rot(p - c, -(a + 1.5708 + (h1 - 0.5) * 0.9)); q.y += q.x * q.x * 0.9; float L = 0.16 + 0.14 * h1; float k = clamp(1.0 - abs(q.x) / L, 0.0, 1.0); float w_ = 0.016 * k * step(rr, uFront); float dd = abs(q.y + (fbm(q * 30.0 + fi) - 0.5) * 0.006); cut = max(cut, (1.0 - smoothstep(w_ * 0.6, w_ + 0.002, dd)) * step(0.0005, w_)); cg = max(cg, exp(-dd * 42.0) * k * step(rr, uFront)); }" +
    "  vec3 cc = mix(vec3(0.021, 0.051, 0.067), vec3(0.38, 0.67, 0.76), smoothstep(0.0, 0.5, uHeat)); cc = mix(cc, vec3(0.74, 0.95, 1.00), smoothstep(0.5, 0.95, uHeat)); col = mix(col, cc, cut * uBurn * edge); al = mix(al, 1.0, cut * uBurn * edge); col += vec3(0.29, 0.57, 0.66) * cg * uHeat * uBurn * edge * 0.6; }" +
    // 法陣：旋臂、弧形葉片、雙環
    " if (uLine > 0.001) { vec2 q = p / uSqueeze; float qr = length(q), aa = fwidth(qr) * 0.8, tk = fwidth(qr) * 0.5; vec2 s = vec2(0.0);" +
    "  add(s, stroke(qr - 0.985, 0.0065 + tk, aa), 1.0); add(s, stroke(qr - 0.95, 0.0018 + tk, aa), 0.7 * step(1.5, uDet));" +
    "  for (int i = 0; i < 8; i++) { float a = float(i) * PI / 4.0 + uT * 0.9; add(s, arc(rot(q, -a), 0.865, 0.30, 0.020 + tk, aa), 0.95 * step(1.5, uDet)); }" +                     // 外圈順時針弧刃
    "  for (int i = 0; i < 3; i++) { float a = float(i) * 2.0944 - uT * 0.7; vec2 g = rot(q, -a); add(s, arc(g - vec2(0.30, 0.0), 0.40, 2.2, 0.014 + tk, aa), 1.0); add(s, arc(rot(g, 0.5) - vec2(0.30, 0.0), 0.33, 1.7, 0.005 + tk, aa), 0.7 * step(2.5, uDet)); }" +      // 三道旋臂
    "  float sa = atan(q.y, q.x) - log(qr + 0.02) * 1.9 + uT * 1.5; add(s, stroke(sin(sa * 2.0) * 0.12 * qr, 0.0035 + tk, aa), 0.85 * (1.0 - smoothstep(0.26, 0.34, qr)) * smoothstep(0.02, 0.06, qr)); add(s, stroke(qr - 0.60, 0.0022 + tk, aa), 0.7 * step(1.5, uDet));" +
    "  for (int i = 0; i < 6; i++) { float a = float(i) * PI / 3.0 + 0.3 - uT * 0.25; vec2 g = rot(q, -a) - vec2(0.725, 0.0); add(s, arc(rot(g, 0.8), 0.038, 2.3, 0.0065 + tk, aa), step(2.5, uDet)); add(s, arc(rot(g, 0.8 + PI), 0.038, 2.3, 0.0065 + tk, aa) * 0.0 + stroke(length(g) - 0.075, 0.0016 + tk, aa), 0.6 * step(3.5, uDet)); }" +
    "  float ang = fract(th / (2.0 * PI) + qr * 0.8), prog = uDraw * 2.0 - qr * 0.8, vis = smoothstep(ang - 0.08, ang + 0.08, prog), head = exp(-abs(prog - ang) * 12.0) * step(uDraw, 0.995);" +
    "  s *= vis * uLine; vec3 lc = mix(vec3(0.46, 0.74, 0.83), vec3(0.74, 0.95, 1.00), clamp(s.x * 0.45 + head + uFlow * 0.4, 0.0, 1.0)); col = mix(col, lc, s.x); al = mix(al, 1.0, s.x); col += vec3(0.23, 0.50, 0.59) * s.y * (0.45 + head * 0.9 + uFlow * 0.4);" +
    "  float st = wi * min(1.0, 0.15 + 0.17 * uDet) * smoothstep(1.0, 0.7, qr) * uFlow * uLine; col += vec3(0.63, 0.81, 0.88) * st * 0.5; al = max(al, st * 0.4); }" +
    " float sd = r - uShock - (n0 - 0.5) * 0.03; float sh = exp(-abs(sd) * (sd > 0.0 ? 70.0 : 12.0)) * uShockA * edge; col += vec3(0.74, 0.95, 1.00) * sh * 0.7; al = max(al, sh * 0.5);" +
    " gl_FragColor = vec4(col, clamp(al, 0.0, 1.0)); }";
  function groundMesh(THREE) { var g = F.groundMesh(THREE), u = g.material.uniforms; g.material.dispose(); var m = E.glowMaterial(THREE, G_VS, G_FS, u); m.polygonOffset = true; m.polygonOffsetFactor = -4; m.polygonOffsetUnits = -4; g.material = m; return g; }

  var AIR = "vec3 air(float h){ vec3 c = mix(vec3(0.08, 0.27, 0.33), vec3(0.40, 0.68, 0.78), smoothstep(0.0, 0.4, h)); c = mix(c, vec3(0.71, 0.91, 1.00), smoothstep(0.35, 0.7, h)); return mix(c, vec3(0.95, 1.0, 0.98), smoothstep(0.7, 1.0, h)); }";
  /* ---------- 龍捲風（uWall=0，下窄上寬）與往外推的氣流環（uWall=1） ---------- */
  var C_VS = E.GH + "uniform float uT, uH, uR0, uTw, uWall; varying vec3 vD; varying float vY; varying float vRim; void main(){ float y = position.y; vY = y; vD = vec3(position.x, y, position.z); float rr = uWall > 0.5 ? uR0 * (1.0 + 0.10 * y) : uR0 * (0.30 + 1.45 * pow(y, 1.35) + 0.30 * pow(1.0 - y, 7.0)); float sw = (1.0 - uWall) * 0.38 * uR0 * y * (1.3 - y);" +
    " vec3 q = vec3(position.x * rr + sin(uT * 4.2 + y * 4.0) * sw, y * uH, position.z * rr + cos(uT * 3.6 + y * 3.6) * sw); vec3 nv = normalize(normalMatrix * vec3(position.x, 0.0, position.z)); vRim = 1.0 - abs(nv.z); q.y += uWall * gh(q.xz); gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.0); }";
  var C_FS = NOISE + AIR + "uniform float uT, uA, uWall, uTw, uF; varying vec3 vD; varying float vY; varying float vRim; void main(){ float y = vY; float sg = uTw < 0.0 ? -1.0 : 1.0; float an = mix(uT * 9.0 * sg - y * 3.5 * sg, uT * 3.0, uWall); float c = cos(an), s = sin(an); vec2 d = vec2(c * vD.x - s * vD.z, s * vD.x + c * vD.z);" +
    " float sl = (d.x * 0.55 + d.y * 0.35) * sg;" +                                                                       // 斜度：氣流帶繞著螺旋往上
    " float yy = mix(y * 5.5, y * 3.0, uWall); float n = fbm(vec2(d.x * 0.9 + 7.0, yy * 1.6 + sl * 1.8 - uT * 1.6 + d.y * 0.7)), n2 = fbm(vec2(d.y * 1.6 + 2.0, yy * 4.6 + sl * 5.0 - uT * 2.6 + d.x));" +
    " float v = n * 0.62 + n2 * 0.52; float cut = mix(0.535 + 0.14 * smoothstep(0.75, 1.0, y) - 0.05 * smoothstep(0.35, 0.0, y), 0.44 + 0.5 * y, uWall) + (1.0 - uA) * 0.5; float b = v - cut; if (b <= 0.0) discard;" +
    " float a = smoothstep(0.0, 0.10, b) * (0.62 + 0.38 * vRim) * smoothstep(0.0, 0.05, y) * (1.0 - smoothstep(0.90, 1.0, y) * (1.0 - uWall)) * min(1.0, uA * 1.6); float h = clamp(b * 2.6 + vRim * 0.20 + (n2 - 0.56) * 1.5, 0.0, 1.0); gl_FragColor = vec4(air(h) * a, a * 0.82); }";
  /* ---------- 小旋風（面向鏡頭） ---------- */
  var J_FS = NOISE + AIR + "uniform float uT; varying vec2 vU; varying float vSeed; varying float vA; void main(){ if (vA < 0.01) discard; float y = vU.y, sd = vSeed * 37.0; float bend = sin(uT * 6.0 + y * 5.0 + sd) * 0.13 * y; float wd = 0.12 + 0.66 * pow(y, 1.3) + 0.16 * pow(1.0 - y, 8.0); float x = (vU.x + bend) / wd; if (abs(x) > 1.0) discard;" +
    " float cv = sqrt(1.0 - x * x); float n = fbm(vec2(asin(x) * 0.9 - uT * 6.0 + sd, y * 8.0 + cv * 0.9 - uT * 1.2)), n2 = fbm(vec2(asin(x) * 1.8 - uT * 9.0, y * 17.0 + cv * 1.8 + sd)); float b = n * 0.6 + n2 * 0.5 - 0.46 - (1.0 - vA) * 0.5 - 0.25 * smoothstep(0.7, 1.0, y); if (b <= 0.0) discard;" +
    " float a = smoothstep(0.0, 0.10, b) * smoothstep(0.0, 0.08, y) * (0.6 + 0.4 * abs(x)); gl_FragColor = vec4(air(clamp(b * 3.2 + abs(x) * 0.25, 0.0, 1.0)) * a, a * 0.8); }";

  /* ---------- 額外物件：弧形風刃（往外橫掃）、落葉（跟著氣流飛旋） ---------- */
  var B_VS = E.GH + "attribute vec4 aB; attribute vec3 aC; uniform float uTI, uR, uZ, uN; varying vec2 vU; varying float vK; void main(){ vU = uv * 2.0 - 1.0; float t = uTI - aC.x, k = clamp(t / 0.75, 0.0, 1.0); vK = t > 0.0 && k < 1.0 && aB.w < uN ? 1.0 - k : 0.0; float o = 1.0 - pow(1.0 - k, 2.0); float r = uR * (0.14 + aB.y * o), a = aB.x + o * 1.5;" +
    " vec3 e = vec3(cos(a), 0.0, sin(a)), tg = vec3(-e.z, 0.0, e.x); vec3 up = normalize(e * cos(aC.y) + vec3(0.0, sin(aC.y), 0.0)); float sz = aC.z * uZ * (0.55 + 0.75 * o); vec3 p = e * r + vec3(0.0, aB.z * uZ + 0.25, 0.0) + tg * position.x * sz + up * position.y * sz * 0.62; p.y += gh(e.xz * r); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }";
  var B_FS = NOISE + "varying vec2 vU; varying float vK; void main(){ if (vK <= 0.0) discard; float x = vU.x, y = vU.y; float e = y - (0.72 - 0.95 * x * x); float w_ = 0.62 * (1.0 - x * x); if (e > 0.0 || e < -w_) discard; float q = 1.0 + e / max(w_, 0.01); float n = vn(vec2(x * 5.0, y * 16.0)); float a = pow(q, 1.7) * (0.65 + 0.5 * n) * smoothstep(0.0, 0.03, -e) * min(1.0, vK * 2.2); float hot = smoothstep(0.80, 0.97, q);" +
    " vec3 c = mix(vec3(0.21, 0.47, 0.56), vec3(0.71, 0.91, 1.00), q); c = mix(c, vec3(1.0), hot); gl_FragColor = vec4(c * a * 1.15, a * 0.8); }";
  var L_VS = E.GH + "attribute vec4 aL; attribute vec3 aM; uniform float uT, uR, uH, uLift, uIn, uA, uN, uZ; varying vec2 vU; varying float vS; varying float vL; void main(){ vU = uv * 2.0 - 1.0; vS = aL.w; float on = aM.z < uN ? uA : 0.0; float hf = aL.z; float a = aL.x + uT * (2.0 + 3.2 * (1.0 - aL.y * 0.5) * (0.35 + 0.65 * uLift) + aL.w); float ro = mix(aL.y, 0.22, uIn), rt = 0.10 + 0.46 * pow(hf, 1.3) + 0.10 * aL.w; float r = uR * mix(ro, rt, uLift);" +
    " float h = mix(0.12 + 0.55 * aL.w + 0.12 * sin(uT * 3.0 + aL.x * 5.0), 0.3 + hf * uH, uLift); vec3 c = vec3(cos(a) * r, h, sin(a) * r); c.y += gh(c.xz); float u = uT * aM.x + aL.x * 7.0, v = uT * aM.y + aL.w * 9.0; vec3 ax = vec3(cos(u), sin(u) * 0.6, sin(u) * 0.8), ay = vec3(-sin(u) * cos(v), cos(u) * 0.8, sin(v)); vL = 0.65 + 0.35 * abs(normalize(cross(ax, ay)).y); float sz = (0.055 + 0.05 * aL.w) * on * (0.35 + 0.65 * uZ);" +
    " gl_Position = projectionMatrix * modelViewMatrix * vec4(c + ax * position.x * sz * 1.7 + ay * position.y * sz * 0.8, 1.0); }";
  var L_FS = "varying vec2 vU; varying float vS; varying float vL; void main(){ float e = abs(vU.y) - (1.0 - vU.x * vU.x) * 0.95; if (e > 0.0) discard; float v = smoothstep(0.03, 0.10, abs(vU.y)); vec3 c = mix(vec3(0.16, 0.50, 0.20), vec3(0.60, 0.82, 0.34), vS); c = mix(vec3(0.85, 0.96, 0.66), c, v) * vL; gl_FragColor = vec4(c, 1.0); }";
  function extra(nv, G) {
    var THREE = nv.THREE, low = nv.low, i, quad = nv.quad, nB = low ? 8 : 16, nL = low ? 22 : 54;
    function inst(n) { var g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute("position", quad.attributes.position); g.setAttribute("uv", quad.attributes.uv); g.instanceCount = n; return g; }
    var aB = new Float32Array(nB * 4), aC = new Float32Array(nB * 3), aL = new Float32Array(nL * 4), aM = new Float32Array(nL * 3);
    for (i = 0; i < nB; i++) { aB.set([i * GOLD, rnd(0.62, 0.95), rnd(0.1, 1.1), i / nB], i * 4); aC.set([i < 6 ? i * 0.012 : 0.18 + (i - 6) * 0.07, rnd(-0.15, 0.6), rnd(1.7, 2.6)], i * 3); }   // 第一輪齊發，之後接連補刀
    for (i = 0; i < nL; i++) { aL.set([i * GOLD, rnd(0.3, 0.98), Math.random(), Math.random()], i * 4); aM.set([rnd(3, 8), rnd(2, 6), i / nL], i * 3); }
    var bu = { uGH: nv.gh.uGH, uGR: nv.gh.uGR, uTI: nv.ti, uR: { value: 5 }, uZ: nv.uz, uN: { value: 1 } }, bg = inst(nB); bg.setAttribute("aB", new THREE.InstancedBufferAttribute(aB, 4)); bg.setAttribute("aC", new THREE.InstancedBufferAttribute(aC, 3));
    var blades = new THREE.Mesh(bg, E.glowMaterial(THREE, B_VS, B_FS, bu)); blades.frustumCulled = false; blades.renderOrder = 20; G.add(blades);
    var lu = { uGH: nv.gh.uGH, uGR: nv.gh.uGR, uT: nv.tm, uR: { value: 5 }, uH: { value: 5 }, uLift: { value: 0 }, uIn: { value: 0 }, uA: { value: 0 }, uN: { value: 1 }, uZ: nv.uz }, lg = inst(nL); lg.setAttribute("aL", new THREE.InstancedBufferAttribute(aL, 4)); lg.setAttribute("aM", new THREE.InstancedBufferAttribute(aM, 3));
    var leaves = new THREE.Mesh(lg, E.out(new THREE.ShaderMaterial({ vertexShader: L_VS, fragmentShader: L_FS, uniforms: lu, side: THREE.DoubleSide }))); leaves.frustumCulled = false; G.add(leaves);
    var L0 = PRESETS.aoe5;
    return {
      start: function (R, L) { L0 = L; bu.uR.value = lu.uR.value = R; bu.uN.value = L.blade; lu.uN.value = L.leaf; lu.uH.value = R * (L.pil || 0.35 + 0.2 * L.burn) * 0.85; lu.uLift.value = lu.uIn.value = lu.uA.value = 0; },
      update: function (ti, t, k) {
        if (ti < 0) { lu.uA.value = smooth(0.08, 0.35, k); lu.uIn.value = smooth(0.55, 1, k); lu.uLift.value = 0; }
        else { lu.uA.value = Math.min(1, ti / 0.1) * (1 - smooth(L0.imp + L0.after * 0.55, L0.imp + L0.after * 0.98, ti)); lu.uIn.value = 1 - smooth(0.2, 0.8, ti); lu.uLift.value = smooth(0, 0.35, ti) * (1 - smooth(L0.imp * 0.7, L0.imp + L0.after * 0.75, ti)); }   // 先捲上天，風停後慢慢飄落
      }
    };
  }

  var THEME = {
    PRESETS: PRESETS, ground: groundMesh, colV: C_VS, colF: C_FS, tongueV: F.THEME.tongueV, tongueF: J_FS, collapse: 0, rain: false, solid: false, extra: extra,
    ember: [0xe4f9ff, 0x6fcfea, 0xf6fdff, 0xbff0ff], smoke: [[0.55, 0.66, 0.70], [0.90, 0.96, 0.98], [0.03, 0.08, 0.10]], spark: [[0.40, 0.80, 0.94], [0.95, 1.0, 1.0]], halo: [[0.55, 0.88, 1.0], [0.95, 1.0, 1.0]]
  };
  NS.GaleBurst = function (o) { o.theme = THEME; return new F(o); };
  NS.GaleBurst.PRESETS = PRESETS;
  NS.GaleBurst.SH = { air: AIR };      // 給瞬移「乘風步」（BlinkFX）共用

  /* ======================= 風元素能量球外觀 ======================= */
  var O_VS = "uniform float uT; varying vec3 vL; varying vec3 vN; varying vec3 vV; void main(){ vec3 n = normalize(position); vec4 q = vec4(n * (0.95 + 0.05 * sin(n.y * 9.0 + atan(n.z, n.x) * 3.0 - uT * 16.0)), 1.0); vL = n;\n#ifdef USE_INSTANCING\n q = instanceMatrix * vec4(position, 1.0); vN = vec3(0.0, 0.0, 1.0);\n#else\n vN = normalize(normalMatrix * n);\n#endif\n vec4 m = modelViewMatrix * q; vV = normalize(-m.xyz); gl_Position = projectionMatrix * m; }";
  var O_FS = NOISE + AIR + "uniform float uT; varying vec3 vL; varying vec3 vN; varying vec3 vV; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float an = uT * 13.0 + vL.y * 4.5, c = cos(an), s = sin(an); vec2 d = vec2(c * vL.x - s * vL.z, s * vL.x + c * vL.z); float n = fbm(vec2(d.x * 1.3 + 4.0, vL.y * 5.0 + d.y * 1.8)), n2 = fbm(vec2(d.y * 2.4, vL.y * 11.0 + d.x * 3.4)); float h = smoothstep(0.34, 0.68, n * 0.6 + n2 * 0.45) * 0.72 + pow(1.0 - f, 2.0) * 0.5; gl_FragColor = vec4(air(clamp(h, 0.10, 1.0)), 1.0); }";
  var K_FS = "varying vec3 vL; void main(){ gl_FragColor = vec4(mix(vec3(0.57, 0.84, 0.93), vec3(0.97, 1.0, 0.99), smoothstep(0.35, 0.8, abs(vL.x))), 1.0); }";
  var RING_FS = NOISE + AIR + "uniform float uT, uA; varying vec2 vP; void main(){ float r = length(vP), th = atan(vP.y, vP.x); if (r > 1.0) discard; float a = 0.0; for (int i = 0; i < 3; i++) { float fi = float(i); float k = fract((th - uT * (13.0 - fi * 2.0)) / 6.28318 + fi * 0.37); float w_ = 0.035 * k * k + 0.001; a = max(a, (1.0 - smoothstep(w_ * 0.5, w_, abs(r - 0.92 + fi * 0.13 + 0.05 * k))) * k); } if (a < 0.02) discard; a *= uA; gl_FragColor = vec4(air(0.35 + a * 0.65) * a, a * 0.8); }";
  NS.WindOrb = {
    VX: { core: 0x9fe8ff, glow: 0x5ab8d8, hot: 0xf6fdff, charge: { color: [0xd8f8ff, 0x6fcfea], rate: 32 }, trail: { color: [0xd8f8ff, 0x6fcfea], rate: 26, size: [0.08, 0.02] }, explode: { color: [0xd8f8ff, 0x6fcfea], count: 0, ring: 0x9fe8ff, flash: 0xd8f8ff }, fizzle: { color: [0xd8f8ff, 0x4a8aa0], count: 14 }, smoke: [0xe8fbff, 0xa8c8d0] },
    SKIN: {
      LV: {
        1: { size: 0.95, len: 1.1, wid: 1.0, halo: 2.4, shards: 0, side: 0, rings: 0, tails: 1, circle: 0, det: 0 },
        2: { size: 1.08, len: 2.1, wid: 1.25, halo: 2.8, shards: 0, side: 0, rings: 0, tails: 1, circle: 0, det: 0 },
        3: { size: 1.18, len: 2.6, wid: 1.35, halo: 3.0, shards: 4, side: 0, rings: 0, tails: 1, circle: 0, det: 0 },
        4: { size: 1.28, len: 3.1, wid: 1.45, halo: 3.3, shards: 3, side: 2, rings: 1, tails: 1, circle: 0.95, det: 2 },
        5: { size: 1.4, len: 3.8, wid: 1.6, halo: 3.6, shards: 5, side: 2, rings: 2, tails: 3, circle: 1.5, det: 5 }
      },
      tail: [[0.14, 0.42, 0.54], [0.50, 0.84, 0.95], [0.95, 1.0, 1.0]], ember: [0xd8f8ff, 0x6fcfea], halo: [[0.45, 0.82, 0.96], [0.92, 1.0, 1.0]], ringFS: RING_FS,
      make: function (THREE, E2, rock) {
        rock.dispose(); var time = { value: 0 }, chip = new THREE.RingGeometry(0.72, 1.25, 20, 1, 0.2, 2.6), a = chip.attributes.position, i;   // 伴隨物＝弧形風刃片：兩端收尖
        for (i = 0; i < a.count; i++) { var th = Math.atan2(a.getY(i), a.getX(i)), r = Math.hypot(a.getX(i), a.getY(i)), k = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(th - 1.5) / 1.32, 2)), 0.8), nr = 1.25 - (1.25 - r) * k; a.setXYZ(i, Math.cos(th) * nr * 1.5, (Math.sin(th) * nr - 0.6) * 1.5, 0); }
        return { rock: new THREE.IcosahedronGeometry(1, 4), chip: chip, time: time, mat: E.out(new THREE.ShaderMaterial({ vertexShader: O_VS, fragmentShader: O_FS, uniforms: { uT: time } })), chipMat: new THREE.ShaderMaterial({ vertexShader: O_VS, fragmentShader: K_FS, uniforms: { uT: time }, side: THREE.DoubleSide }) };
      },
      ground: groundMesh
    }
  };
})(window);
