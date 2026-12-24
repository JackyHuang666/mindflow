/*!
 * LightDescent — 光元素的等級特效：範圍魔法「天啟聖裁」與能量球命中Lv.1～5
 *   節奏與介面共用 FireNova，這裡只換主題：星芒法陣、天降光柱、光幕、周圍光束，另加空中法陣、落下的光線、光羽、十字星光
 *   MFChar.LightOrb.SKIN  光元素能量球的外觀（飛行邏輯共用 EarthOrb）
 * 配色：白金為主、淡金外緣；四周壓成深夜藍讓光更亮，也和地元素的琥珀棕區隔
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, E = NS.EarthCataclysm, F = NS.FireNova; if (!E || !F) return;
  var EXT = E.EXT, NOISE = E.NOISE, GOLD = 2.39996;
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function smooth(a, b, x) { x = c01((x - a) / (b - a)); return x * x * (3 - 2 * x); }
  /* 欄位同 FireNova.PRESETS：pil／pw 光柱（高度固定通天，pw 粗細）、wall 光幕高度、gey 周圍光束；另加 sky 空中法陣大小（×半徑）、fea 光羽比例、gli 十字星光比例 */
  var PRESETS = {
    aoe1: { det: 1, dark: 0.6, dim: 0, shake: 0.03, hs: 0, pil: 0, pw: 0, wall: 0, gey: 1, res: 0, ring: 0, spk: 0.2, smk: 0.1, burn: 0.5, imp: 0.7, after: 0.7, halo: 0.55, sky: 0, fea: 0, gli: 0.2 },
    aoe2: { det: 2, dark: 0.68, dim: 0, shake: 0.05, hs: 0, pil: 0, pw: 0, wall: 0.6, gey: 5, res: 0, ring: 0, spk: 0.35, smk: 0.18, burn: 0.65, imp: 0.8, after: 0.9, halo: 0.7, sky: 0, fea: 0, gli: 0.4 },
    aoe3: { det: 3, dark: 0.74, dim: 0.12, shake: 0.08, hs: 0, pil: 1, pw: 0.13, wall: 0.8, gey: 0, res: 0, ring: 0, spk: 0.5, smk: 0.26, burn: 0.8, imp: 0.95, after: 1.2, halo: 0.85, sky: 0, fea: 0.3, gli: 0.6 },
    aoe4: { det: 4, dark: 0.82, dim: 0.26, shake: 0.11, hs: 0.05, pil: 1, pw: 0.19, wall: 1.1, gey: 6, res: 0, ring: 0, spk: 0.7, smk: 0.35, burn: 0.92, imp: 1.1, after: 1.5, halo: 1.0, sky: 0.45, fea: 0.6, gli: 0.8 },
    orb1: { det: 0, dark: 0.42, dim: 0, shake: 0, hs: 0, pil: 0, pw: 0, wall: 0, gey: 1, res: 0, ring: 0, spk: 0.15, smk: 0.08, burn: 0.55, imp: 0.45, after: 0.5, halo: 0.7, sky: 0, fea: 0, gli: 0.15 },
    orb2: { det: 0, dark: 0.5, dim: 0, shake: 0.02, hs: 0, pil: 0, pw: 0, wall: 0.35, gey: 3, res: 0, ring: 0, spk: 0.28, smk: 0.12, burn: 0.7, imp: 0.5, after: 0.6, halo: 0.8, sky: 0, fea: 0, gli: 0.25 },
    orb3: { det: 1, dark: 0.6, dim: 0, shake: 0.03, hs: 0, pil: 0, pw: 0, wall: 0.5, gey: 5, res: 0, ring: 0, spk: 0.42, smk: 0.18, burn: 0.85, imp: 0.6, after: 0.8, halo: 0.92, sky: 0, fea: 0.12, gli: 0.4 },
    orb4: { det: 2, dark: 0.7, dim: 0.08, shake: 0.06, hs: 0, pil: 1, pw: 0.17, wall: 0.65, gey: 2, res: 0, ring: 0, spk: 0.55, smk: 0.24, burn: 0.95, imp: 0.7, after: 1.0, halo: 1.05, sky: 0, fea: 0.25, gli: 0.5 },
    aoe5: { det: 5, dark: 0.88, dim: 0.42, shake: 0.15, hs: 0.08, pil: 1, pw: 0.25, wall: 1.5, gey: 10, res: 0, ring: 0, spk: 0.9, smk: 0.45, burn: 1, imp: 1.2, after: 1.9, halo: 1.15, sky: 0.62, fea: 1, gli: 1 },
    orb5: { det: 2, dark: 0.8, dim: 0.16, shake: 0.09, hs: 0.04, pil: 1, pw: 0.24, wall: 0.8, gey: 5, res: 0, ring: 0, spk: 0.7, smk: 0.3, burn: 1, imp: 0.8, after: 1.2, halo: 1.2, sky: 0, fea: 0.4, gli: 0.6 }
  };

  /* ---------- 星芒法陣（地面與空中共用的線條） ---------- */
  var LIB = "const float PI = 3.14159265; vec2 rot(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }" +
    "float poly(vec2 p, float n, float R){ float a = atan(p.x, p.y), k = 2.0 * PI / n; return cos(floor(0.5 + a / k) * k - a) * length(p) - R * cos(PI / n); }" +
    "vec2 stroke(float d, float w, float aa){ d = abs(d); return vec2(1.0 - smoothstep(w - aa, w + aa, d), exp(-max(d - w, 0.0) * 30.0)); }" +
    "void add(inout vec2 acc, vec2 s, float k){ acc.x = max(acc.x, s.x * k); acc.y = max(acc.y, s.y * k); }" +
    // n 角星：每個尖角都是細長的菱形光芒，中線最亮
    "float ray(vec2 p, float n, float R, float w){ float a = atan(p.y, p.x), k = 2.0 * PI / n; a = mod(a + k * 0.5, k) - k * 0.5; vec2 q = vec2(cos(a), abs(sin(a))) * length(p); return w * (1.0 - q.x / R) - q.y; }" +
    "vec2 star(vec2 q, float t, float det, float aa, float tk){ float r = length(q); vec2 s = vec2(0.0);" +
    " add(s, stroke(r - 0.985, 0.007 + tk, aa), 1.0); add(s, stroke(r - 0.945, 0.0018 + tk, aa), 0.7 * step(1.5, det)); add(s, stroke(r - 0.70, 0.0028 + tk, aa), 0.8); add(s, stroke(r - 0.33, 0.004 + tk, aa), 1.0);" +
    " vec2 q1 = rot(q, t * 0.18), q2 = rot(q, -t * 0.26);" +
    " add(s, stroke(poly(q1, 4.0, 0.945), 0.0032 + tk, aa), 0.8 * step(1.5, det)); add(s, stroke(poly(rot(q1, PI / 6.0), 4.0, 0.945), 0.0032 + tk, aa), 0.8 * step(1.5, det)); add(s, stroke(poly(rot(q1, PI / 3.0), 4.0, 0.945), 0.0032 + tk, aa), 0.8 * step(1.5, det));" +   // 三個方形相疊＝十二芒星
    " float e = ray(q2, 8.0, 0.69, 0.085); add(s, stroke(e, 0.0036 + tk, aa) * step(0.10, r), 1.0); add(s, vec2(smoothstep(0.0, 0.06, e) * 0.55, 0.0), 1.0);" +
    " float e2 = ray(rot(q2, PI / 8.0), 8.0, 0.50, 0.05); add(s, stroke(e2, 0.002 + tk, aa) * step(0.10, r), 0.7 * step(2.5, det));" +
    " vec2 g = rot(q, -(floor(atan(q.y, q.x) / (PI / 6.0) + 0.5) * PI / 6.0)) - vec2(0.825, 0.0); add(s, stroke(abs(g.x) * 1.0 + abs(g.y) * 1.9 - 0.052, 0.003 + tk, aa), step(2.5, det)); add(s, stroke(length(g), 0.010 + tk, aa), 0.9 * step(3.5, det));" +
    " return s; }";
  var G_VS = "varying vec2 vP; void main(){ vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  var G_FS = NOISE + LIB + "uniform float uT, uDraw, uLine, uSqueeze, uDark, uFront, uHeat, uBurn, uFlow, uSeed, uDet, uShock, uShockA; varying vec2 vP;" +
    "void main(){ vec2 p = vP * " + EXT.toFixed(2) + "; float r = length(p); float edge = 1.0 - smoothstep(1.0, " + EXT.toFixed(2) + ", r); if (edge <= 0.0) discard;" +
    " float th = atan(p.y, p.x), n0 = fbm(p * 4.0 + uSeed); float dk = uDark * edge * (0.85 + 0.2 * n0) * smoothstep(" + EXT.toFixed(2) + ", 0.88, r + n0 * 0.16); vec3 col = vec3(0.055, 0.055, 0.15) * dk; float al = dk;" +
    " float rays = fbm(vec2(cos(th) * 5.0 + uT * 0.35, sin(th) * 5.0 - uT * 0.25)); float rays2 = fbm(vec2(cos(th) * 13.0 - uT * 0.6, sin(th) * 13.0 + 7.0)); float ry = smoothstep(0.42, 0.75, rays * 0.65 + rays2 * 0.42);" +   // 放射光芒
    // 聖光照過的地面：中心最亮、放射光芒、星芒刻痕慢慢暗去、細碎星點
    " if (uBurn > 0.001) { float inb = 1.0 - smoothstep(uFront - 0.10, uFront + 0.04, r); float ba = uBurn * edge * inb; float lum = uHeat * (0.95 * exp(-r * r * 3.2) + ry * 0.55 * (1.0 - r * 0.6) + 0.12); col = mix(col, vec3(0.10, 0.09, 0.19), ba * 0.5); al = max(al, ba * 0.75);" +
    "  vec3 lc = mix(vec3(0.95, 0.66, 0.26), vec3(1.0, 0.95, 0.78), smoothstep(0.15, 0.8, lum)); col = mix(col, lc, clamp(lum, 0.0, 1.0) * ba); al = mix(al, 1.0, clamp(lum, 0.0, 1.0) * ba * 0.9);" +
    "  float aa1 = fwidth(r) * 0.8; vec2 st = star(p, 3.0, uDet, aa1, aa1 * 0.6); float em = pow(uHeat, 0.55) * ba; col = mix(col, vec3(1.0, 0.93, 0.70), st.x * em); al = mix(al, 1.0, st.x * em); col += vec3(0.85, 0.58, 0.20) * st.y * em * 0.45;" +
    "  vec2 gc = floor(p * 13.0), gf = fract(p * 13.0) - 0.5; float hr = h21(gc + uSeed); vec2 o = gf - (vec2(hr, fract(hr * 9.7)) - 0.5) * 0.6; float tw = pow(max(0.0, sin(uT * 4.0 + hr * 40.0)), 6.0) * step(0.72, hr); float gl = max(0.0, 1.0 - (abs(o.x) + abs(o.y)) * 5.0) + exp(-dot(o, o) * 160.0); col += vec3(1.0, 0.92, 0.66) * gl * tw * uBurn * edge * inb; }" +
    " if (uLine > 0.001) { vec2 q = p / uSqueeze; float qr = length(q), aa = fwidth(qr) * 0.8, tk = fwidth(qr) * 0.5; vec2 s = star(q, uT, uDet, aa, tk);" +
    "  float ang = abs(fract(th / (2.0 * PI) * 4.0) * 2.0 - 1.0), prog = uDraw * 2.1 - qr * 1.0, vis = smoothstep(ang * 0.9 - 0.06, ang * 0.9 + 0.06, prog), head = exp(-abs(prog - ang * 0.9) * 11.0) * step(uDraw, 0.995);" +   // 四個方位同時對稱展開
    "  s *= vis * uLine; vec3 lc = mix(vec3(1.0, 0.78, 0.36), vec3(1.0, 0.99, 0.93), clamp(s.x * 0.5 + head + uFlow * 0.4, 0.0, 1.0)); col = mix(col, lc, s.x); al = mix(al, 1.0, s.x); col += vec3(0.90, 0.60, 0.20) * s.y * (0.38 + head * 0.9 + uFlow * 0.35);" +
    "  float st = ry * exp(-qr * 1.8) * uFlow * uLine; col += vec3(1.0, 0.84, 0.50) * st * 0.85; al = max(al, st * 0.5); }" +
    " float sd = r - uShock; float sh = exp(-abs(sd) * (sd > 0.0 ? 75.0 : 11.0)) * uShockA * edge; col += vec3(1.0, 0.92, 0.70) * sh * 0.95; al = max(al, sh * 0.5); gl_FragColor = vec4(col, clamp(al, 0.0, 1.0)); }";
  function groundMesh(THREE) { var g = F.groundMesh(THREE), u = g.material.uniforms; g.material.dispose(); var m = E.glowMaterial(THREE, G_VS, G_FS, u); m.polygonOffset = true; m.polygonOffsetFactor = -4; m.polygonOffsetUnits = -4; g.material = m; return g; }

  /* ---------- 天降光柱（uWall=0，通天、邊緣柔）與往外擴散的光幕（uWall=1，頂端是參差的光芒） ---------- */
  var C_VS = E.GH + "uniform float uT, uH, uR0, uTw, uWall; varying vec3 vD; varying float vY; varying float vF; void main(){ float y = position.y; vY = y; vD = vec3(position.x, y, position.z); float rr = uWall > 0.5 ? uR0 * (1.0 + 0.05 * y) : uR0 * (0.92 + 0.30 * y + 0.5 * pow(1.0 - y, 14.0)) * (uTw < 0.0 ? 1.0 : 1.15); float hh = uWall > 0.5 ? uH : uR0 * 11.0;" +
    " vec3 q = vec3(position.x * rr, y * hh, position.z * rr); q.y += uWall * gh(q.xz); vec4 m = modelViewMatrix * vec4(q, 1.0); vec3 nv = normalize(normalMatrix * vec3(position.x, 0.0, position.z)); vF = abs(dot(nv, normalize(m.xyz))); gl_Position = projectionMatrix * m; }";
  var C_FS = NOISE + "uniform float uT, uA, uWall, uTw, uF; varying vec3 vD; varying float vY; varying float vF; void main(){ float y = vY; vec2 d = vD.xz; float a; vec3 c;" +
    " if (uWall > 0.5) { float n = fbm(d * uF * 2.6 + vec2(uT * 0.5, -uT * 0.4)), n2 = fbm(d * uF * 7.0 - uT * 0.3); float h = 0.18 + 1.0 * smoothstep(0.28, 0.72, n * 0.6 + n2 * 0.45); float k = 1.0 - y / h; if (k <= 0.0) discard; a = pow(k, 1.15) * uA * (0.55 + 0.55 * n2); float base = exp(-y * 16.0); c = mix(vec3(1.0, 0.74, 0.32), vec3(1.0, 0.98, 0.88), clamp(k * 0.75 + base, 0.0, 1.0)); a = clamp(a + base * 0.6 * uA, 0.0, 1.0); gl_FragColor = vec4(c * a, a * 0.62); }" +
    " else { float sh = uTw < 0.0 ? -1.0 : 1.0; float an = uT * 0.6 * sh, cs = cos(an), sn = sin(an); vec2 e = vec2(cs * d.x - sn * d.y, sn * d.x + cs * d.y); float st = fbm(e * 4.5 + vec2(0.0, y * 0.6 + uT * 0.5)), st2 = fbm(e * 11.0 + vec2(y * 1.2 + uT * 1.4, 3.0)); float inn = step(uTw, 0.0); float body = pow(vF, mix(0.8, 1.6, inn)); float sk = smoothstep(0.40, 0.66, st * 0.55 + st2 * 0.5); a = body * mix(0.10 + 0.34 * sk, 0.16 + 0.46 * sk, inn) + (1.0 - inn) * 0.22 * smoothstep(0.55, 0.15, vF) * smoothstep(0.0, 0.12, vF); a *= (1.0 - smoothstep(0.35, 1.0, y)) * uA; if (a < 0.004) discard; float hot = clamp(body * 0.55 * (0.5 + 0.5 * inn) + (sk - 0.35) * 0.65 + exp(-y * 16.0) * 0.4, 0.0, 1.0); c = mix(vec3(0.98, 0.68, 0.26), vec3(1.0, 0.99, 0.92), hot); gl_FragColor = vec4(c * a, a * 0.92); } }";
  /* ---------- 周圍光束（面向鏡頭，從天落下，底部有星芒） ---------- */
  var J_VS = "attribute vec4 aF; attribute vec3 aS; varying vec2 vU; varying float vSeed; varying float vA; void main(){ vU = vec2(uv.x * 2.0 - 1.0, uv.y); vSeed = aF.w; vA = aS.z; vec4 c = modelMatrix * vec4(aF.x, aF.z, aF.y, 1.0); vec2 v = normalize(cameraPosition.xz - c.xz + 0.0001); vec3 side = vec3(v.y, 0.0, -v.x); vec3 wp = c.xyz + side * position.x * aS.x * 0.85 + vec3(0.0, uv.y * aS.y * 2.6, 0.0); gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0); }";
  var J_FS = NOISE + "uniform float uT; varying vec2 vU; varying float vSeed; varying float vA; void main(){ if (vA < 0.01) discard; float x = abs(vU.x), y = vU.y; float n = fbm(vec2(vU.x * 5.0 + vSeed * 30.0, y * 1.6 + uT * 1.2)); float core = exp(-x * x * 90.0), glow = pow(max(0.0, 1.0 - x), 2.6) * (0.45 + 0.7 * n); float fall = 1.0 - smoothstep(0.35, 1.0, y); float fl = exp(-y * 26.0) * pow(max(0.0, 1.0 - x), 1.5);" +
    " float a = clamp((core * 0.95 + glow * 0.6) * fall * smoothstep(0.0, 0.015, y) + fl * 0.8, 0.0, 1.0) * vA; vec3 c = mix(vec3(1.0, 0.74, 0.32), vec3(1.0, 0.99, 0.94), clamp(core + fl * 0.6 + glow * 0.3, 0.0, 1.0)); gl_FragColor = vec4(c * a * 1.05, a * 0.7); }";

  /* ---------- 額外物件：空中法陣、落下的光線、光羽、十字星光 ---------- */
  var S_FS = NOISE + LIB + "uniform float uT, uA, uDraw; varying vec2 vP; void main(){ float r = length(vP); if (r > 1.0) discard; float aa = fwidth(r) * 0.8; vec2 s = star(vP * 1.01, -uT * 1.6, 3.0, aa, aa * 0.6); float vis = smoothstep(r - 0.08, r, uDraw * 1.1); s *= vis; float g = exp(-r * r * 7.0) * uDraw; vec3 c = mix(vec3(1.0, 0.80, 0.40), vec3(1.0, 0.99, 0.94), s.x); float a = (s.x * 0.95 + g * 0.35) * uA; gl_FragColor = vec4(c * a + vec3(0.9, 0.62, 0.22) * s.y * 0.45 * uA, a * 0.65 + s.y * 0.18 * uA); }";
  var P_VS = E.GH + "attribute vec4 aL; attribute vec3 aM; uniform float uTI, uT, uR, uZ, uN, uTop, uDur; varying vec2 vU; varying float vA; varying float vL; void main(){ vU = uv * 2.0 - 1.0; float t = uTI - aM.x, k = clamp(t / (uDur * (0.72 + 0.28 * aL.w)), 0.0, 1.0); vA = t > 0.0 && k < 1.0 && aM.z < uN ? smoothstep(0.0, 0.10, k) * (1.0 - smoothstep(0.82, 1.0, k)) : 0.0;" +
    " float a = aL.x + 0.5 * sin(uT * 0.9 + aL.w * 9.0), r = uR * aL.y + sin(uT * 1.6 + aL.x * 3.0) * 0.22; vec3 c = vec3(cos(a) * r, mix(uTop * (0.75 + 0.55 * aL.z), 0.08, k), sin(a) * r); c.y += gh(c.xz) * k; float sw = sin(uT * 1.9 + aL.w * 20.0), ph = aL.x * 5.0 + uT * 0.5; vec3 ax = normalize(vec3(cos(ph), 0.35 * sw, sin(ph))), ay = normalize(cross(ax, normalize(vec3(-sin(ph) * 0.5, 1.0, cos(ph) * 0.5 + 0.35 * sw)))); vL = 0.95 + 0.05 * sw; float sz = (0.19 + 0.12 * aL.w) * (0.45 + 0.55 * uZ); gl_Position = projectionMatrix * modelViewMatrix * vec4(c + ax * position.x * sz * 1.7 + ay * position.y * sz * 0.75, 1.0); }";
  var P_FS = "varying vec2 vU; varying float vA; varying float vL; void main(){ if (vA < 0.01) discard; float x = vU.x, y = vU.y - 0.22 * (1.0 - x * x) + 0.1; float w_ = 0.62 * pow(max(0.0, 1.0 - x * x), 0.55) * (0.72 + 0.28 * x); float v = abs(y); float barb = sin((x * 9.0 - v * 9.0) * 3.0); float edge_ = w_ * (0.90 + 0.10 * barb); float shaft = 1.0 - smoothstep(0.02, 0.05, v); if (v > edge_ && !(x < -0.55 && shaft > 0.0)) discard;" +   // 羽毛：羽軸＋斜向羽枝
    " float s = v / max(edge_, 0.02); vec3 c = mix(vec3(1.0, 0.995, 0.96), vec3(1.0, 0.84, 0.50), smoothstep(0.35, 1.0, s)); c = mix(c, vec3(0.93, 0.72, 0.36), shaft * 0.7); c *= vL * (0.95 + 0.05 * barb); gl_FragColor = vec4(c * vA, vA); }";
  var X_VS = "attribute vec4 aL; attribute vec3 aM; uniform float uT, uR, uZ, uN, uA, uTop; varying vec2 vU; varying float vA; void main(){ vU = uv * 2.0 - 1.0; float tw = pow(max(0.0, sin(uT * (2.2 + aM.y * 2.0) + aL.w * 40.0)), 3.0); vA = aM.z < uN ? tw * uA : 0.0; float a = aL.x + uT * 0.25, r = uR * aL.y; vec4 m = modelViewMatrix * vec4(cos(a) * r, 0.25 + uTop * 0.62 * aL.z * aL.z, sin(a) * r, 1.0); m.xy += position.xy * (0.16 + 0.24 * aL.w) * (0.4 + 0.6 * uZ) * (0.6 + 0.4 * tw); gl_Position = projectionMatrix * m; }";
  var X_FS = "varying vec2 vU; varying float vA; void main(){ if (vA < 0.01) discard; vec2 a = abs(vU); float s = max(0.0, 1.0 - a.x) * exp(-a.y * 26.0) + max(0.0, 1.0 - a.y) * exp(-a.x * 26.0) + exp(-dot(vU, vU) * 22.0) * 0.8; s = clamp(s, 0.0, 1.0) * vA; gl_FragColor = vec4(mix(vec3(1.0, 0.76, 0.34), vec3(1.0, 0.99, 0.95), s) * s, s * 0.6); }";
  var D_VS = "uniform float uX, uTop; varying vec2 vU; void main(){ vU = vec2(uv.x * 2.0 - 1.0, uv.y); vec4 c = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); vec2 v = normalize(cameraPosition.xz - c.xz + 0.0001); vec3 wp = c.xyz + vec3(v.y, 0.0, -v.x) * position.x * 0.22 + vec3(0.0, mix(uTop, uTop * (1.0 - uX), 1.0 - uv.y), 0.0); gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0); }";
  var D_FS = "uniform float uX; varying vec2 vU; void main(){ float x = vU.x; float a = (exp(-x * x * 70.0) + pow(max(0.0, 1.0 - abs(x)), 3.0) * 0.5) * step(0.001, uX) * (1.0 - vU.y * 0.35); a = clamp(a, 0.0, 1.0); gl_FragColor = vec4(mix(vec3(1.0, 0.80, 0.40), vec3(1.0), exp(-x * x * 50.0)) * a, a * 0.7); }";
  function extra(nv, G) {
    var THREE = nv.THREE, low = nv.low, quad = nv.quad, i, nP = low ? 14 : 34, nX = low ? 14 : 34;
    function inst(n, L, M) { var g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute("position", quad.attributes.position); g.setAttribute("uv", quad.attributes.uv); g.instanceCount = n; g.setAttribute("aL", new THREE.InstancedBufferAttribute(L, 4)); g.setAttribute("aM", new THREE.InstancedBufferAttribute(M, 3)); return g; }
    function gen(n, f) { var L = new Float32Array(n * 4), M = new Float32Array(n * 3); for (i = 0; i < n; i++) { var x = f(i, n); L.set(x[0], i * 4); M.set(x[1], i * 3); } return inst(n, L, M); }
    var top = { value: 5 }, R0 = { value: 5 };
    var pu = { uGH: nv.gh.uGH, uGR: nv.gh.uGR, uTI: nv.ti, uT: nv.tm, uR: R0, uZ: nv.uz, uN: { value: 1 }, uTop: top, uDur: { value: 2.4 } }, xu = { uT: nv.tm, uR: R0, uZ: nv.uz, uN: { value: 1 }, uA: { value: 0 }, uTop: top }, su = { uT: nv.tm, uA: { value: 0 }, uDraw: { value: 0 } }, du = { uX: { value: 0 }, uTop: top };
    var fea = new THREE.Mesh(gen(nP, function (k, n) { return [[k * GOLD, Math.sqrt(rnd(0.02, 0.95)), Math.random(), Math.random()], [rnd(0.12, 0.8), 0, k / n]]; }), E.glowMaterial(THREE, P_VS, P_FS, pu));
    var gli = new THREE.Mesh(gen(nX, function (k, n) { return [[k * GOLD, Math.sqrt(rnd(0.04, 1.05)), Math.random(), Math.random()], [0, Math.random(), k / n]]; }), E.glowMaterial(THREE, X_VS, X_FS, xu));
    var sky = new THREE.Mesh(quad, E.glowMaterial(THREE, G_VS, S_FS, su)); sky.rotation.x = -Math.PI / 2;
    var drop = new THREE.Mesh(quad, E.glowMaterial(THREE, D_VS, D_FS, du));
    [[fea, 21], [gli, 22], [sky, 19], [drop, 20]].forEach(function (x) { x[0].renderOrder = x[1]; x[0].frustumCulled = false; G.add(x[0]); });
    var L0 = PRESETS.aoe5, Rr = 5;
    return {
      start: function (R, L) { L0 = L; Rr = R; R0.value = R; top.value = R * (L.sky ? 0.60 : 1.5); pu.uN.value = L.fea; xu.uN.value = L.gli; pu.uDur.value = L.imp + L.after - 0.75; sky.visible = L.sky > 0; sky.position.y = top.value; su.uA.value = su.uDraw.value = xu.uA.value = du.uX.value = 0; drop.visible = false; },
      update: function (ti, t, k) {
        if (ti < 0) {
          var hold = smooth(0.86, 1, k); su.uDraw.value = smooth(0.15, 0.78, k); su.uA.value = 1; sky.scale.setScalar(Rr * L0.sky * (1 - 0.22 * hold)); xu.uA.value = smooth(0.2, 0.7, k) * (1 - hold);
          du.uX.value = L0.sky ? smooth(0.88, 1, k) : 0; drop.visible = du.uX.value > 0.001;               // 停頓的瞬間，一道細光先落下
        } else {
          su.uA.value = 1 - smooth(0.35, 0.95, ti); sky.scale.setScalar(Math.max(0.01, Rr * L0.sky * (0.78 + 0.55 * (1 - Math.pow(1 - c01(ti / 0.5), 3))))); sky.visible = L0.sky > 0 && su.uA.value > 0.01; drop.visible = false;
          xu.uA.value = Math.min(1, ti / 0.15) * (1 - smooth(L0.imp + L0.after * 0.5, L0.imp + L0.after * 0.95, ti));
        }
      }
    };
  }

  var THEME = {
    PRESETS: PRESETS, ground: groundMesh, colV: C_VS, colF: C_FS, tongueV: J_VS, tongueF: J_FS, collapse: 0, rain: false, solid: false, extra: extra,
    ember: [0xfffbe6, 0xf0c64a, 0xffffff, 0xffe08a], smoke: [[0.86, 0.80, 0.68], [1.0, 0.98, 0.92], [0.12, 0.09, 0.03]], spark: [[1.0, 0.76, 0.34], [1.0, 0.99, 0.93]], halo: [[1.0, 0.84, 0.48], [1.0, 1.0, 0.96]]
  };
  NS.LightDescent = function (o) { o.theme = THEME; return new F(o); };
  NS.LightDescent.SH = { lib: LIB, beamF: J_FS };
  NS.LightDescent.PRESETS = PRESETS;

  /* ======================= 光元素能量球外觀 ======================= */
  var O_VS = "uniform float uT; varying vec3 vL; varying vec3 vN; varying vec3 vV; void main(){ vec3 n = normalize(position); vL = position; vec4 q = vec4(position, 1.0);\n#ifdef USE_INSTANCING\n q = instanceMatrix * q; vN = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * normal);\n#else\n vN = normalize(normalMatrix * n);\n#endif\n vec4 m = modelViewMatrix * q; vV = normalize(-m.xyz); gl_Position = projectionMatrix * m; }";
  var O_FS = NOISE + "uniform float uT; varying vec3 vL; varying vec3 vN; varying vec3 vV; void main(){ float f = max(0.0, dot(normalize(vN), normalize(vV))); float n = (fbm(vL.xy * 2.2 + uT * 0.9) + fbm(vL.yz * 2.2 - uT * 0.8) + fbm(vL.zx * 2.2 + uT * 0.5)) / 3.0; float web = 1.0 - smoothstep(0.0, 0.06, abs(n - 0.5)); float h = clamp(pow(f, 1.3) * 0.95 + web * 0.45 - 0.05, 0.0, 1.0); vec3 c = mix(vec3(0.93, 0.62, 0.20), vec3(1.0, 0.88, 0.52), smoothstep(0.0, 0.4, h)); c = mix(c, vec3(1.0, 0.995, 0.95), smoothstep(0.35, 0.8, h)); gl_FragColor = vec4(c, 1.0); }";
  var K_FS = "uniform float uT; varying vec3 vL; varying vec3 vN; varying vec3 vV; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); vec3 c = mix(vec3(1.0, 0.88, 0.55), vec3(1.0, 0.99, 0.93), smoothstep(0.05, 0.55, f)); gl_FragColor = vec4(c, 1.0); }";
  var RING_FS = "uniform float uT, uA; varying vec2 vP; void main(){ float r = length(vP), th = atan(vP.y, vP.x), aa = fwidth(r); if (r > 1.0) discard; float l = 1.0 - smoothstep(0.014, 0.014 + aa * 1.5, abs(r - 0.80)); l = max(l, (1.0 - smoothstep(0.005, 0.005 + aa * 1.5, abs(r - 0.70))) * 0.7); float k = abs(fract(th * 12.0 / 6.28318 + uT * 0.2) - 0.5); float sp = (0.17 * (1.0 - k * 2.6) - (r - 0.81)) * step(0.80, r); l = max(l, smoothstep(0.0, 0.02, sp) * 0.9 * step(k, 0.38)); float g = exp(-abs(r - 0.80) * 16.0) * 0.4; float a = clamp(l + g, 0.0, 1.0) * uA; gl_FragColor = vec4(mix(vec3(1.0, 0.78, 0.36), vec3(1.0, 0.99, 0.92), l) * a, a * 0.7); }";   // 太陽光環：外圈一圈小尖芒
  NS.LightOrb = {
    VX: { core: 0xffe9a0, glow: 0xf0c64a, hot: 0xffffff, charge: { color: [0xfffbe6, 0xf0c040], rate: 32 }, trail: { color: [0xfffbe6, 0xe8b83a], rate: 30, size: [0.09, 0.02] }, explode: { color: [0xfffbe6, 0xf0c040], count: 0, ring: 0xffe08a, flash: 0xfff0b0 }, fizzle: { color: [0xfffbe6, 0x8a6a20], count: 14 }, smoke: [0xfff4c8, 0xd8c8a0] },
    SKIN: {
      LV: {
        1: { size: 0.95, len: 1.1, wid: 1.0, halo: 3.0, shards: 0, side: 0, rings: 0, tails: 1, circle: 0, det: 0 },
        2: { size: 1.08, len: 2.1, wid: 1.25, halo: 3.6, shards: 0, side: 0, rings: 0, tails: 1, circle: 0, det: 0 },
        3: { size: 1.16, len: 2.6, wid: 1.35, halo: 4.1, shards: 4, chip: 2.3, side: 0, rings: 0, tails: 1, circle: 0, det: 0 },
        4: { size: 1.25, len: 3.1, wid: 1.45, halo: 4.6, shards: 4, chip: 2.0, side: 2, rings: 1, tails: 1, circle: 0.95, det: 2 },
        5: { size: 1.35, len: 3.6, wid: 1.6, halo: 5.2, shards: 6, chip: 1.9, side: 2, rings: 2, tails: 3, circle: 1.5, det: 5 } },
      tail: [[0.72, 0.42, 0.08], [1.0, 0.80, 0.34], [1.0, 1.0, 0.95]], ember: [0xfffbe6, 0xf0c64a], halo: [[1.0, 0.78, 0.36], [1.0, 1.0, 0.95]], ringFS: RING_FS,
      make: function (THREE, E2, rock) {
        rock.dispose(); var time = { value: 0 }, chip = new THREE.OctahedronGeometry(1, 0); chip.scale(0.7, 1.7, 0.7);                     // 伴隨物＝細長星晶
        return { rock: new THREE.IcosahedronGeometry(1, 4), chip: chip, time: time, mat: E.out(new THREE.ShaderMaterial({ vertexShader: O_VS, fragmentShader: O_FS, uniforms: { uT: time } })), chipMat: E.out(new THREE.ShaderMaterial({ vertexShader: O_VS, fragmentShader: K_FS, uniforms: { uT: time } })) };
      },
      ground: groundMesh
    }
  };
})(window);
