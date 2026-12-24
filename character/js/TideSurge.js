/*!
 * TideSurge — 水元素的等級特效：範圍魔法「滄海狂瀾」與能量球命中（Lv.1～5，規模由 PRESETS 決定）
 *   節奏與介面共用 FireNova，這裡只換主題：水紋法陣與漩渦水面、龍捲水柱、捲浪、噴泉、水霧、落雨
 *   MFChar.WaterOrb.SKIN  水元素能量球的外觀（飛行邏輯共用 EarthOrb）
 * 配色：深海藍為底、青碧色水體、白色浪花；水的亮度來自浪花與水面光紋，不是發光
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, E = NS.EarthCataclysm, F = NS.FireNova; if (!E || !F) return;
  var EXT = E.EXT, NOISE = E.NOISE;
  /* 欄位同 FireNova.PRESETS：pil 水柱高度、wall 捲浪高度（公尺）、gey 周圍噴泉、ring 蓄力時外圈小水花、smk 水霧、burn 水面範圍 */
  var PRESETS = {
    aoe1: { det: 1, dark: 0.5, dim: 0, shake: 0.03, hs: 0, pil: 0, pw: 0, wall: 0, gey: 1, res: 0, ring: 0, spk: 0.25, smk: 0.15, burn: 0.42, imp: 0.65, after: 0.8, halo: 0.45 },
    aoe2: { det: 2, dark: 0.58, dim: 0, shake: 0.05, hs: 0, pil: 0, pw: 0, wall: 0.55, gey: 5, res: 0, ring: 6, spk: 0.45, smk: 0.3, burn: 0.64, imp: 0.8, after: 1, halo: 0.55 },
    aoe3: { det: 3, dark: 0.66, dim: 0.1, shake: 0.08, hs: 0, pil: 0.58, pw: 0.13, wall: 0.8, gey: 3, res: 0, ring: 9, spk: 0.65, smk: 0.45, burn: 0.8, imp: 0.9, after: 1.25, halo: 0.65 },
    aoe4: { det: 4, dark: 0.74, dim: 0.22, shake: 0.12, hs: 0.04, pil: 0.8, pw: 0.17, wall: 1.1, gey: 6, res: 0, ring: 12, spk: 0.8, smk: 0.65, burn: 0.9, imp: 1, after: 1.5, halo: 0.75 },
    orb1: { det: 0, dark: 0.35, dim: 0, shake: 0, hs: 0, pil: 0, pw: 0, wall: 0, gey: 1, res: 0, ring: 0, spk: 0.2, smk: 0.1, burn: 0.5, imp: 0.45, after: 0.55, halo: 0.6 },
    orb2: { det: 0, dark: 0.42, dim: 0, shake: 0.02, hs: 0, pil: 0, pw: 0, wall: 0.3, gey: 3, res: 0, ring: 0, spk: 0.35, smk: 0.2, burn: 0.65, imp: 0.5, after: 0.7, halo: 0.7 },
    orb3: { det: 0, dark: 0.5, dim: 0, shake: 0.03, hs: 0, pil: 0, pw: 0, wall: 0.6, gey: 6, res: 0, ring: 0, spk: 0.5, smk: 0.3, burn: 0.8, imp: 0.6, after: 0.85, halo: 0.75 },
    orb4: { det: 0, dark: 0.6, dim: 0, shake: 0.06, hs: 0, pil: 0.9, pw: 0.2, wall: 0.75, gey: 4, res: 0, ring: 0, spk: 0.65, smk: 0.4, burn: 0.9, imp: 0.7, after: 1, halo: 0.85 },
    aoe5: { det: 5, dark: 0.8, dim: 0.34, shake: 0.17, hs: 0.07, pil: 1.0, pw: 0.21, wall: 1.45, gey: 9, res: 0, ring: 14, spk: 1, smk: 0.8, burn: 1, imp: 1.1, after: 1.8, halo: 0.85 },
    orb5: { det: 2, dark: 0.7, dim: 0.12, shake: 0.1, hs: 0.04, pil: 1.2, pw: 0.25, wall: 0.95, gey: 5, res: 0, ring: 0, spk: 0.8, smk: 0.5, burn: 1, imp: 0.8, after: 1.2, halo: 0.95 }
  };

  /* ---------- 地面：深藍底＋水紋法陣＋漩渦水面（光紋、浪花、雨滴漣漪） ---------- */
  var VOR = "vec2 h22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return 0.12 + 0.76 * fract((q.xx + q.yz) * q.zy); }" +
    "float caus(vec2 x, float t){ vec2 n = floor(x), f = fract(x); float a = 8.0, b = 8.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)); vec2 o = h22(n + g + 40.0); o = 0.5 + 0.38 * sin(t + 6.2831 * o); float d = length(g + o - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return b - a; }";
  if (NOISE.indexOf("h22") >= 0) VOR = VOR.slice(VOR.indexOf("float caus"));   // 共用雜訊已經有 h22
  var G_VS = "varying vec2 vP; void main(){ vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  var G_FS = NOISE + VOR + "uniform float uT, uDraw, uLine, uSqueeze, uDark, uFront, uHeat, uBurn, uFlow, uSeed, uDet, uShock, uShockA; varying vec2 vP; const float PI = 3.14159265;" +
    "vec2 rot(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }" +
    "float poly(vec2 p, float n, float R){ float a = atan(p.x, p.y), k = 2.0 * PI / n; return cos(floor(0.5 + a / k) * k - a) * length(p) - R * cos(PI / n); }" +
    "vec2 stroke(float d, float w, float aa){ d = abs(d); return vec2(1.0 - smoothstep(w - aa, w + aa, d), exp(-max(d - w, 0.0) * 32.0)); }" +
    "void add(inout vec2 acc, vec2 s, float k){ acc.x = max(acc.x, s.x * k); acc.y = max(acc.y, s.y * k); }" +
    "void main(){ vec2 p = vP * " + EXT.toFixed(2) + "; float r = length(p); float edge = 1.0 - smoothstep(1.0, " + EXT.toFixed(2) + ", r); if (edge <= 0.0) discard;" +
    " float th = atan(p.y, p.x), n0 = fbm(p * 4.0 + uSeed);" +
    " float dk = uDark * edge * (0.75 + 0.35 * n0) * smoothstep(" + EXT.toFixed(2) + ", 0.85, r + n0 * 0.2); vec3 col = vec3(0.02, 0.09, 0.20) * dk; float al = dk;" +
    " vec2 q0 = rot(p, pow(max(0.0, 1.15 - r), 2.0) * 3.2 + uT * 0.55);" +                                                   // 漩渦：越靠中心轉越多
    " float ca = caus(q0 * 5.0 + uSeed, uT * 2.4), ca2 = caus(q0 * 9.0 - uSeed, uT * 3.0); float web = (1.0 - smoothstep(0.0, 0.10, ca)) * 0.8 + (1.0 - smoothstep(0.0, 0.09, ca2)) * 0.35;" +
    // 水面：深淺變化、光紋、螺旋浪花、雨滴漣漪、外緣白浪
    " if (uBurn > 0.001) { float bf = uFront + (n0 - 0.5) * 0.10 + 0.012 * sin(th * 9.0 + uT * 5.0); float inb = 1.0 - smoothstep(bf - 0.012, bf, r); float ba = uBurn * edge * inb;" +
    "  float dp = fbm(q0 * 2.6 + 3.0); vec3 wt = mix(vec3(0.015, 0.13, 0.32), vec3(0.04, 0.47, 0.66), smoothstep(0.25, 0.75, dp + (r - 0.5) * 0.35)); wt += vec3(0.30, 0.72, 0.80) * web * (0.35 + 0.35 * uHeat);" +
    "  float sp = sin((atan(q0.y, q0.x) * 3.0 + log(r + 0.04) * 5.0 + fbm(q0 * 7.0) * 3.0)); float fo = smoothstep(0.72, 0.98, sp) * smoothstep(0.03, 0.25, r) * (0.35 + 0.65 * uHeat) * smoothstep(0.32, 0.6, fbm(q0 * 13.0)); wt = mix(wt, vec3(0.90, 0.98, 1.0), fo * 0.85);" +
    "  vec2 gc = floor(p * 5.0), gf = fract(p * 5.0) - 0.5; float hr = h21(gc + uSeed), pt = fract(uT * 0.9 + hr), rr = length(gf - (vec2(hr, fract(hr * 7.3)) - 0.5) * 0.3); float rp = (1.0 - smoothstep(0.0, 0.03, abs(rr - pt * 0.34))) * (1.0 - pt) * step(hr, 0.65) * (1.0 - smoothstep(0.55, 1.0, uHeat)); wt += vec3(0.6, 0.85, 0.92) * rp * 0.7;" +
    "  col = mix(col, wt, ba * 0.92); al = mix(al, 1.0, ba * 0.92); float rim = smoothstep(bf - 0.075, bf - 0.01, r + (fbm(p * 15.0 + uT) - 0.5) * 0.07) * inb; col = mix(col, vec3(0.93, 0.99, 1.0), rim * uBurn * edge * 0.9); al = max(al, rim * uBurn * edge * 0.9); }" +
    // 法陣：圓與波浪線、三個相扣的圓、倒三角（水）符號
    " if (uLine > 0.001) { vec2 q = p / uSqueeze; float qr = length(q), aa = fwidth(qr) * 0.8, tk = fwidth(qr) * 0.5; vec2 s = vec2(0.0);" +
    "  add(s, stroke(qr - 0.985, 0.0075 + tk, aa), 1.0); add(s, stroke(qr - 0.915 - 0.020 * sin(th * 28.0 + uT * 4.0), 0.0035 + tk, aa), 0.9 * step(1.5, uDet)); add(s, stroke(qr - 0.915 + 0.020 * sin(th * 28.0 - uT * 3.0), 0.0015 + tk, aa), 0.55 * step(1.5, uDet)); add(s, stroke(qr - 0.845, 0.0025 + tk, aa), 0.8);" +
    "  for (int i = 0; i < 3; i++) { float a = uT * 0.35 + float(i) * 2.0944; vec2 c = vec2(cos(a), sin(a)) * 0.30; add(s, stroke(length(q - c) - 0.36, 0.0055 + tk, aa), 1.0); add(s, stroke(length(q - c * 1.75) - 0.115, 0.0028 + tk, aa), 0.8 * step(2.5, uDet)); vec2 g = rot(q - c * 1.75, -a); g = vec2(g.y, -g.x); add(s, stroke(poly(g, 3.0, 0.07), 0.0032 + tk, aa), step(2.5, uDet)); }" +
    "  add(s, stroke(qr - 0.17 - 0.010 * sin(th * 9.0 - uT * 5.0), 0.004 + tk, aa), 1.0);" +
    "  float ang = fract(th / (2.0 * PI) + qr * 0.6), prog = uDraw * 1.85 - qr * 0.75, vis = smoothstep(ang - 0.05, ang + 0.05, prog), head = exp(-abs(prog - ang) * 16.0) * step(uDraw, 0.995);" +
    "  s *= vis * uLine; vec3 lc = mix(vec3(0.16, 0.66, 0.92), vec3(0.88, 1.0, 1.0), clamp(s.x * 0.4 + head + uFlow * 0.45, 0.0, 1.0)); col += vec3(0.10, 0.42, 0.55) * web * uFlow * uLine * smoothstep(1.0, 0.7, qr) * 0.75;" +
    "  col = mix(col, lc, s.x); al = mix(al, 1.0, s.x); col += vec3(0.06, 0.45, 0.72) * s.y * (0.45 + head * 0.9 + uFlow * 0.4);" +
    "  float st = fbm(vec2((th + log(qr + 0.05) * 1.8) * 6.0 / PI + uT * 1.2, qr * 3.0 + uT * 2.4)); st = smoothstep(0.52, 0.76, st) * smoothstep(0.95, 0.12, qr) * uFlow * uLine; col += vec3(0.35, 0.78, 0.90) * st * 0.6; al = max(al, st * 0.45); }" +
    " float sd = r - uShock - (n0 - 0.5) * 0.04; float sh = exp(-abs(sd) * (sd > 0.0 ? 60.0 : 14.0)) * uShockA * edge; col += vec3(0.55, 0.90, 1.0) * sh * 0.8; al = max(al, sh * 0.55);" +
    " gl_FragColor = vec4(col, clamp(al, 0.0, 1.0)); }";
  function groundMesh(THREE) { var g = F.groundMesh(THREE), u = g.material.uniforms; g.material.dispose(); var m = E.glowMaterial(THREE, G_VS, G_FS, u); m.polygonOffset = true; m.polygonOffsetFactor = -4; m.polygonOffsetUnits = -4; g.material = m; return g; }

  var WATER = "vec3 water(float d, float foam, float rim){ vec3 c = mix(vec3(0.015, 0.14, 0.34), vec3(0.04, 0.45, 0.68), smoothstep(0.15, 0.6, d)); c = mix(c, vec3(0.32, 0.82, 0.90), smoothstep(0.55, 0.95, d)); c += vec3(0.10, 0.34, 0.40) * rim; return mix(c, vec3(0.94, 0.99, 1.0), foam); }";
  /* ---------- 水柱（uWall=0）與捲浪（uWall=1）：捲浪的剖面在頂端往外捲 ---------- */
  var C_VS = E.GH + "uniform float uT, uH, uR0, uTw, uWall; varying vec3 vD; varying float vY; varying float vRim; void main(){ float y = position.y; vY = y; vD = vec3(position.x, y, position.z); vec3 q;" +
    " if (uWall > 0.5) { float th = atan(position.z, position.x); float hh = uH * (0.82 + 0.18 * sin(th * 7.0 + uT * 3.0) * sin(th * 3.0 - uT)); float off, h; if (y < 0.7) { float k = y / 0.7; off = mix(-1.25, 0.02, k); h = pow(k, 1.7) * 0.98; } else { float a = (y - 0.7) / 0.3 * 2.5; off = 0.02 + 0.30 * sin(a); h = 0.70 + 0.28 * cos(a); }" +
    "  float rr = max(0.02, uR0 + off * hh); q = vec3(position.x * rr, h * hh, position.z * rr); vRim = 0.0; }" +
    " else { float rr = uR0 * (0.62 + 0.6 * pow(1.0 - y, 4.0) + 0.95 * pow(y, 3.5)); float sw = 0.13 * uR0 * y; q = vec3(position.x * rr + sin(uT * 5.0 + y * 6.0) * sw, y * uH, position.z * rr + cos(uT * 4.4 + y * 5.0) * sw); vec3 nv = normalize(normalMatrix * vec3(position.x, 0.0, position.z)); vRim = pow(1.0 - abs(nv.z), 1.6); }" +
    " q.y += uWall * gh(q.xz); gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.0); }";
  var C_FS = NOISE + WATER + "uniform float uT, uA, uWall, uTw, uF; varying vec3 vD; varying float vY; varying float vRim; void main(){ float y = vY; float an = uTw * (uT * 5.0 - y * 3.2) * (1.0 - uWall); float c = cos(an), s = sin(an); vec2 d = vec2(c * vD.x - s * vD.z, s * vD.x + c * vD.z);" +
    " float sc = mix(2.0, uF, uWall), up = uT * mix(3.0, 1.6, uWall); float n = fbm(vec2(d.x * sc + d.y * 0.6 * sc + 9.0, y * mix(1.6, 1.8, uWall) - up + d.y * sc)), n2 = fbm(vec2(d.y * sc * 2.0 - d.x * sc + 3.0 + n * 1.2, y * mix(2.6, 4.0, uWall) - up * 1.5 + d.x * sc * 1.5 + n * 1.4));" +
    " float foam, body, a; if (uWall > 0.5) { float cr = smoothstep(0.52, 0.86, y + (n2 - 0.5) * 0.6); foam = clamp(cr + smoothstep(0.54, 0.74, n2) * smoothstep(0.1, 0.5, y) * 0.55, 0.0, 1.0); body = 0.12 + y * 0.75 + (n - 0.5) * 0.7; a = smoothstep(0.0, 0.12, y) * 0.93; a *= smoothstep(0.0, 0.08, 1.02 - y - (n2 - 0.35) * 0.32); a *= smoothstep(0.0, 0.12, n * 0.6 + n2 * 0.5 + uA * 1.2 - 0.72); }" +
    " else { float st = smoothstep(0.52, 0.74, n2); foam = clamp(st * 0.6 + smoothstep(0.72, 1.0, y + (n - 0.5) * 0.5) * 0.9 + (1.0 - smoothstep(0.0, 0.10, y + (n2 - 0.5) * 0.16)) * 0.75, 0.0, 1.0); body = 0.28 + (n - 0.5) * 1.5 + 0.2 * y; a = 0.86 + 0.14 * vRim; float cut = 0.10 + 0.52 * pow(y, 3.0) + (1.0 - uA) * 0.85; a *= smoothstep(0.0, 0.07, n * 0.7 + n2 * 0.5 - cut); a *= min(1.0, uA * 2.0) * smoothstep(0.0, 0.07, y + (n2 - 0.45) * 0.14); }" +
    " if (a < 0.01) discard; gl_FragColor = vec4(water(body, foam, vRim) * a, a * 0.96); }";
  /* ---------- 噴泉：往上衝、頂端散開的水花（面向鏡頭） ---------- */
  var J_FS = NOISE + WATER + "uniform float uT; varying vec2 vU; varying float vSeed; varying float vA; void main(){ if (vA < 0.01) discard; float y = vU.y, sd = vSeed * 37.0; float n = fbm(vec2(vU.x * 2.0 + sd, y * 2.2 - uT * 3.0 + sd)), n2 = fbm(vec2(vU.x * 5.0 - sd, y * 5.0 - uT * 4.6));" +
    " float x = abs(vU.x + (n - 0.5) * 0.35 * y); float wd = 0.17 + 0.62 * pow(y, 2.6) + 0.30 * pow(1.0 - y, 7.0); float v = 1.0 - x / wd - (n2 - 0.32) * (0.5 + 1.9 * y * y) - smoothstep(0.80, 1.0, y) * 0.7 - (1.0 - vA) * 1.1; if (v <= 0.0) discard;" +
    " float a = smoothstep(0.0, 0.12, v) * smoothstep(0.0, 0.07 + 0.05 * n2, y) * 0.95; float foam = clamp(smoothstep(0.50, 0.72, n2) * 0.55 + smoothstep(0.5, 0.95, y) * 0.75 + (1.0 - smoothstep(0.02, 0.16, y)) * 0.7 + (1.0 - smoothstep(0.0, 0.22, v)) * 0.5, 0.0, 1.0); gl_FragColor = vec4(water(0.25 + v * 0.6 + (n - 0.5) * 0.6, foam, 0.2) * a, a * 0.95); }";

  var THEME = {
    PRESETS: PRESETS, ground: groundMesh, colV: C_VS, colF: C_FS, tongueV: F.THEME.tongueV, tongueF: J_FS, collapse: 0.75, rain: true, solid: true,
    ember: [0x8fe6ff, 0x1f6fd0, 0xf2fdff, 0x7fd8f0], smoke: [[0.55, 0.74, 0.84], [0.93, 0.98, 1.0], [0.05, 0.12, 0.15]], spark: [[0.18, 0.58, 0.90], [0.90, 0.99, 1.0]], halo: [[0.30, 0.78, 1.0], [0.92, 1.0, 1.0]]
  };
  NS.TideSurge = function (o) { o.theme = THEME; return new F(o); };
  NS.TideSurge.SH = { water: WATER, vor: VOR, jetF: J_FS };
  NS.TideSurge.PRESETS = PRESETS;

  /* ======================= 水元素能量球外觀 ======================= */
  var O_VS = "uniform float uT; varying vec3 vL; varying vec3 vN; varying vec3 vV;" + NOISE + "void main(){ vec3 n = normalize(position); float d = sin(n.x * 5.0 + uT * 9.0) * 0.045 + sin(n.y * 6.0 - uT * 7.5) * 0.045 + sin(n.z * 4.0 + uT * 6.0) * 0.04; vec4 q = vec4(n * (0.96 + d), 1.0); vL = n;\n#ifdef USE_INSTANCING\n q = instanceMatrix * q; vN = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * n);\n#else\n vN = normalize(normalMatrix * n);\n#endif\n vec4 m = modelViewMatrix * q; vV = normalize(-m.xyz); gl_Position = projectionMatrix * m; }";
  var O_FS = NOISE + "uniform float uT; varying vec3 vL; varying vec3 vN; varying vec3 vV; void main(){ vec3 N = normalize(vN), V = normalize(vV); float f = max(0.0, dot(N, V)); float n = (fbm(vL.xy * 2.4 + uT * vec2(0.6, 1.1)) + fbm(vL.yz * 2.4 - uT * vec2(1.0, 0.5)) + fbm(vL.zx * 2.4 + uT * 0.4)) / 3.0;" +
    " float web = 1.0 - smoothstep(0.0, 0.05, abs(n - 0.5)); vec3 c = mix(vec3(0.02, 0.18, 0.44), vec3(0.05, 0.52, 0.78), smoothstep(0.35, 0.62, n)); c = mix(c, vec3(0.42, 0.90, 1.0), pow(1.0 - f, 2.2) * 0.9); c += vec3(0.35, 0.70, 0.75) * web * 0.55 * f;" +
    " vec3 H = normalize(V + normalize(vec3(-0.45, 0.8, 0.4))); float sp = pow(max(0.0, dot(N, H)), 48.0); c = mix(c, vec3(1.0), clamp(sp * 1.4, 0.0, 1.0)); c += vec3(0.25, 0.55, 0.60) * pow(max(0.0, dot(N, normalize(vec3(0.5, -0.7, 0.4)))), 3.0) * 0.5; gl_FragColor = vec4(c, 1.0); }";   // 高光＋下緣透光，看起來像透明水球
  var RING_FS = NOISE + WATER + "uniform float uT, uA; varying vec2 vP; void main(){ float r = length(vP), th = atan(vP.y, vP.x); if (r > 1.0) discard; vec2 d = vP / max(r, 0.01); float n = fbm(d * 3.0 + vec2(uT * 1.5, -uT)); float sw = 0.5 + 0.5 * sin(th * 2.0 - uT * 9.0); float wd = 0.02 + 0.13 * n * (0.35 + 0.65 * sw); float v = 1.0 - abs(r - 0.78 - 0.03 * sin(th * 6.0 + uT * 8.0)) / wd; if (v <= 0.0) discard;" +
    " float a = smoothstep(0.0, 0.3, v) * (0.45 + 0.55 * sw) * uA; gl_FragColor = vec4(water(0.45 + v * 0.4, smoothstep(0.55, 0.95, v) * 0.8, 0.4) * a, a * 0.85); }";
  NS.WaterOrb = {
    VX: { core: 0x3aa8f0, glow: 0x1a5cc0, hot: 0xeafcff, charge: { color: [0x9fe8ff, 0x1f6fd0], rate: 32 }, trail: { color: [0xa8ecff, 0x1f6fd0], rate: 30, size: [0.09, 0.02] }, explode: { color: [0xb0e8ff, 0x2f6fe0], count: 0, ring: 0x4ab8ff, flash: 0x9fe0ff }, fizzle: { color: [0xb0e8ff, 0x10284a], count: 14 }, smoke: [0xa8d8ff, 0x8aa8c8] },
    SKIN: {
      LV: {
        1: { size: 0.95, len: 0.9, wid: 1.1, halo: 2.4, shards: 0, side: 0, rings: 0, tails: 1, circle: 0, det: 0 },
        2: { size: 1.1, len: 1.7, wid: 1.4, halo: 2.8, shards: 0, side: 0, rings: 0, tails: 1, circle: 0, det: 0 },
        3: { size: 1.2, len: 2.2, wid: 1.5, halo: 3.0, shards: 4, side: 0, rings: 0, tails: 1, circle: 0, det: 0 },
        4: { size: 1.3, len: 2.7, wid: 1.6, halo: 3.3, shards: 4, side: 2, rings: 1, tails: 1, circle: 0.95, det: 2 },
        5: { size: 1.45, len: 3.4, wid: 1.8, halo: 3.6, shards: 6, side: 2, rings: 2, tails: 3, circle: 1.5, det: 5 }
      },
      tail: [[0.03, 0.22, 0.52], [0.08, 0.60, 0.86], [0.88, 0.99, 1.0]], ember: [0xa8ecff, 0x1f6fd0], halo: [[0.18, 0.62, 0.95], [0.80, 0.97, 1.0]], ringFS: RING_FS,
      make: function (THREE, E2, rock) {
        rock.dispose(); var time = { value: 0 }, mk = function () { return E.out(new THREE.ShaderMaterial({ vertexShader: O_VS, fragmentShader: O_FS, uniforms: { uT: time } })); };
        return { rock: new THREE.IcosahedronGeometry(1, 4), chip: new THREE.IcosahedronGeometry(1, 2), mat: mk(), chipMat: mk(), time: time };
      },
      ground: groundMesh
    }
  };
})(window);
