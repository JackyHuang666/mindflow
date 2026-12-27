/*!
 * EarthCataclysm — 地元素的地裂特效：範圍魔法 Lv.1～5、能量球命中 Lv.1～5 共用（規模由下方 PRESETS 決定）
 *
 *   var q = new MFChar.EarthCataclysm({ THREE, scene, vfx, low, shake: fn(幅度, 秒), dim: fn(0～1), hitStop: fn(秒) });
 *   q.warm()                                       瞄準時先編譯 shader，避免施放瞬間卡頓
 *   q.fire(中心, 半徑, { preset: "aoe1"～"aoe5"／"orb1"～"orb5", cast: 前搖秒數（0＝直接爆發）, avoid: 角色位置, onImpact })
 *   MFChar.EarthCataclysm.rockMaterial / glowMaterial / groundMesh / haloMesh：給能量球（EarthOrb）共用的材質
 *   q.update(dt)；q.dispose()
 *
 * 節奏：蓄力（法陣由內往外畫出、碎石浮起往內收）→ 停頓一瞬 → 爆發（閃光、地裂、岩峰由中心往外竄出、碎石與塵浪）→ 餘韻（裂縫冷卻、岩峰沉回、餘燼）
 * 配色：琥珀金為主、亮金核心、深褐暗部；翠綠只在餘韻點綴
 * 繪製：地面 1 片（法陣＋裂縫＋壓暗全部在同一個 shader 即時運算，放大不會鋸齒）、岩石 3 組、碎石 1 組 InstancedMesh、
 *       塵土／火花／光束由 GPU 依時間計算；全部只建立一次、重複使用，沒施放時隱藏
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {};
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function outCubic(k) { return 1 - Math.pow(1 - k, 3); }
  function outBack(k) { var c = 1.25; k -= 1; return 1 + (c + 1) * k * k * k + c * k * k; }
  function smooth(a, b, x) { x = c01((x - a) / (b - a)); return x * x * (3 - 2 * x); }
  var EXT = 1.4;                                                   // 地面片半徑＝技能半徑 × EXT
  /* 各等級規模：det 法陣細節（1 單圈～5 完整）、crack 裂縫長度、dark 地面壓暗、dim 環境光壓暗、shake 震動、hs 頓幀、spire 岩峰（0 無／1 中心／2 加內圈／3 加外圈與主峰）、
     deb 碎石、spk 火花、dust 塵土（佔最大數量的比例）、beam 光束數比例、imp 爆發秒數、after 餘韻秒數、halo 閃光大小、wave 第二波衝擊 */
  var PRESETS = {
    aoe1: { det: 1, crack: 0.42, dark: 0.50, dim: 0, shake: 0.04, hs: 0, spire: 0, deb: 0.25, spk: 0.25, dust: 0.35, beam: 0, imp: 0.6, after: 0.7, halo: 0.5, wave: 0 },
    aoe2: { det: 2, crack: 0.62, dark: 0.58, dim: 0, shake: 0.06, hs: 0, spire: 0, deb: 0.45, spk: 0.5, dust: 0.55, beam: 0.3, imp: 0.7, after: 0.9, halo: 0.65, wave: 0 },
    aoe3: { det: 3, crack: 0.78, dark: 0.66, dim: 0.12, shake: 0.09, hs: 0, spire: 1, deb: 0.6, spk: 0.65, dust: 0.7, beam: 0.45, imp: 0.8, after: 1.15, halo: 0.8, wave: 0 },
    aoe4: { det: 4, crack: 0.9, dark: 0.72, dim: 0.26, shake: 0.13, hs: 0.04, spire: 2, deb: 0.8, spk: 0.8, dust: 0.85, beam: 0.7, imp: 0.9, after: 1.4, halo: 0.9, wave: 1 },
    aoe5: { det: 5, crack: 1, dark: 0.78, dim: 0.36, shake: 0.2, hs: 0.07, spire: 3, deb: 1, spk: 1, dust: 1, beam: 1, imp: 0.9, after: 1.7, halo: 1, wave: 1 },
    orb1: { det: 0, crack: 0.45, dark: 0.35, dim: 0, shake: 0, hs: 0, spire: 0, deb: 0.12, spk: 0.2, dust: 0.2, beam: 0, imp: 0.4, after: 0.5, halo: 0.75, wave: 0 },
    orb2: { det: 0, crack: 0.6, dark: 0.45, dim: 0, shake: 0.02, hs: 0, spire: 0, deb: 0.2, spk: 0.35, dust: 0.3, beam: 0, imp: 0.45, after: 0.6, halo: 0.9, wave: 0 },
    orb3: { det: 0, crack: 0.8, dark: 0.55, dim: 0, shake: 0.04, hs: 0, spire: 0, deb: 0.35, spk: 0.5, dust: 0.4, beam: 0.2, imp: 0.5, after: 0.8, halo: 1, wave: 0 },
    orb4: { det: 0, crack: 0.9, dark: 0.62, dim: 0, shake: 0.07, hs: 0, spire: 1, deb: 0.5, spk: 0.7, dust: 0.55, beam: 0.4, imp: 0.55, after: 1, halo: 1.1, wave: 0, tall: 1.6 },
    orb5: { det: 2, crack: 1, dark: 0.7, dim: 0.15, shake: 0.11, hs: 0.04, spire: 2, deb: 0.75, spk: 1, dust: 0.75, beam: 0.7, imp: 0.7, after: 1.3, halo: 1.25, wave: 1, tall: 1.7 }
  };
  var GOLD = 2.39996;                                              // 黃金角：取前幾個也會平均分布

  var NOISE = "float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }" +
    "vec2 h22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return 0.12 + 0.76 * fract((q.xx + q.yz) * q.zy); }" +
    "float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.,0.)), f.x), mix(h21(i + vec2(0.,1.)), h21(i + vec2(1.,1.)), f.x), f.y); }" +
    "float fbm(vec2 p){ return vn(p) * 0.55 + vn(p * 2.1 + 3.7) * 0.29 + vn(p * 4.3 + 9.1) * 0.16; }";

  /** 給 vertex shader 用的地面高低差：16 個方向 × 3 圈；gh(離中心的 xz) */
  var GH = "uniform float uGH[48]; uniform float uGR; float ghA(float k, float i){ return k < 0.5 ? 0.0 : uGH[int((k - 1.0) * 16.0 + i + 0.5)]; }" +
    "float gh(vec2 p){ if (uGR <= 0.0) return 0.0; float r = clamp(length(p) / uGR, 0.0, 1.0) * 3.0, k = min(floor(r), 2.0), a = fract(atan(p.y, p.x) / 6.2831853) * 16.0, i = min(floor(a), 15.0), j = mod(i + 1.0, 16.0); return mix(mix(ghA(k, i), ghA(k, j), a - i), mix(ghA(k + 1.0, i), ghA(k + 1.0, j), a - i), r - k); }";

  /* ---------- 地面：壓暗＋法陣＋裂縫＋震波（輸出預乘 alpha：可同時遮蓋與發光） ---------- */
  var G_VS = "varying vec2 vP; void main(){ vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  var G_FS = NOISE +
    "uniform float uT, uDraw, uLine, uSqueeze, uDark, uFront, uHeat, uCrack, uShock, uShockA, uFlow, uSeed, uDet, uLen, uShock2, uShockB; varying vec2 vP;" +
    "const float PI = 3.14159265;" +
    "vec2 rot(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }" +
    "float poly(vec2 p, float n, float R){ float a = atan(p.x, p.y), k = 2.0 * PI / n; return cos(floor(0.5 + a / k) * k - a) * length(p) - R * cos(PI / n); }" +
    "vec2 stroke(float d, float w, float aa){ d = abs(d); return vec2(1.0 - smoothstep(w - aa, w + aa, d), exp(-max(d - w, 0.0) * 34.0)); }" +   // x＝線、y＝柔光
    "void add(inout vec2 acc, vec2 s, float k){ acc.x = max(acc.x, s.x * k); acc.y = max(acc.y, s.y * k); }" +
    "float vor(vec2 x){ vec2 n = floor(x), f = fract(x), mg, mr; float md = 8.0;" +
    " for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)), r = g + h22(n + g) - f; float d = dot(r, r); if (d < md) { md = d; mr = r; mg = g; } }" +
    " md = 8.0; for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) { vec2 g = mg + vec2(float(i), float(j)), r = g + h22(n + g) - f; if (dot(mr - r, mr - r) > 0.0001) md = min(md, dot(0.5 * (mr + r), normalize(r - mr))); } return md; }" +
    "void main(){ vec2 p = vP * " + EXT.toFixed(2) + "; float r = length(p); float edge = 1.0 - smoothstep(1.0, " + EXT.toFixed(2) + ", r); if (edge <= 0.0) discard;" +
    " float th = atan(p.y, p.x), n0 = fbm(p * 4.0 + uSeed);" +
    // 壓暗：不規則的焦土，讓亮線有對比
    " float dk = uDark * edge * (0.72 + 0.4 * n0) * smoothstep(" + EXT.toFixed(2) + ", 0.85, r + n0 * 0.25);" +
    " vec3 col = vec3(0.13, 0.075, 0.035) * dk; float al = dk;" +
    // 裂縫：主裂縫（放射）＋細裂縫（碎塊邊界）
    " if (uCrack > 0.001) { vec2 pw = p + (vec2(fbm(p * 6.0 + uSeed), fbm(p * 6.0 + 31.0 + uSeed)) - 0.5) * 0.16;" +
    "  float ta = atan(pw.y, pw.x) * 11.0 / (2.0 * PI), id = floor(ta + 0.5); id = mod(id, 11.0); float off = (h21(vec2(id, uSeed)) - 0.5) * 0.55, len = (0.72 + 0.5 * h21(vec2(id + 3.0, uSeed))) * uLen;" +
    "  float md = abs(fract(ta + 0.5) - 0.5 - off * smoothstep(0.0, 0.6, r)) * 2.0 * PI / 11.0 * r;" +
    "  float mw = 0.034 * (1.0 - smoothstep(0.1 * uLen, len, r)) + 0.0005 * step(r, len * 1.35);" +
    "  float vd = vor(p * 4.6 + uSeed + (n0 - 0.5) * 0.5) / 4.6, vw = 0.0125 * (1.0 - smoothstep(0.15, 0.95, r / uLen + (vn(p * 3.0 + uSeed) - 0.5) * 0.3)) + 0.0002 * step(0.95, uLen);" +
    "  float front = 1.0 - smoothstep(uFront - 0.08, uFront, r), aa = fwidth(r) * 0.9;" +
    "  float cr = max((1.0 - smoothstep(mw - aa, mw + aa, md)) * step(0.0002, mw), (1.0 - smoothstep(vw - aa, vw + aa, vd)) * step(0.0001, vw)) * front;" +
    "  float rim = max((1.0 - smoothstep(mw, mw * 2.6 + 0.012, md)) * step(0.0002, mw), (1.0 - smoothstep(vw, vw * 2.0 + 0.008, vd)) * step(0.001, vw)) * front;" +
    "  float ca = uCrack * edge; col = mix(col, vec3(0.05, 0.025, 0.012), rim * 0.8 * ca); al = mix(al, 1.0, rim * 0.8 * ca);" +
    "  float ht = clamp(uHeat * (1.25 - r * 0.55 / uLen) + (n0 - 0.5) * 0.35 * uHeat, 0.0, 1.0);" +
    "  vec3 lava = mix(vec3(0.10, 0.035, 0.015), vec3(0.78, 0.26, 0.03), smoothstep(0.0, 0.4, ht)); lava = mix(lava, vec3(1.0, 0.66, 0.16), smoothstep(0.35, 0.75, ht)); lava = mix(lava, vec3(1.0, 0.95, 0.72), smoothstep(0.86, 1.1, ht));" +
    "  col = mix(col, lava, cr * ca); al = mix(al, 1.0, cr * ca);" +
    "  float gl = max(exp(-max(md - mw, 0.0) * 22.0) * step(0.004, mw), exp(-max(vd - vw, 0.0) * 60.0) * 0.55 * smoothstep(0.0004, 0.006, vw)) * front * ht * ca; col += vec3(0.85, 0.36, 0.05) * gl * 0.6; }" +
    // 法陣：方形為地元素主題；線條分粗細，由內往外、繞圈畫出來
    " if (uLine > 0.001) { vec2 q = p / uSqueeze; float qr = length(q), aa = fwidth(qr) * 0.8, tk = fwidth(qr) * 0.5; vec2 s = vec2(0.0);" +
    "  add(s, stroke(qr - 0.985, 0.0085 + tk, aa), 1.0); add(s, stroke(qr - 0.945, 0.002 + tk, aa), 0.7 * step(1.5, uDet)); add(s, stroke(qr - 0.70, 0.004 + tk, aa), 0.85 * step(1.5, uDet)); add(s, stroke(qr - 0.30, 0.005 + tk, aa), 1.0); add(s, stroke(qr - 0.265, 0.0015 + tk, aa), 0.6 * step(2.5, uDet));" +
    "  float sq = poly(rot(q, uT * 0.22), 4.0, 0.945), sq2 = poly(rot(q, 0.7854 - uT * 0.22), 4.0, 0.945);" +
    "  add(s, stroke(sq, 0.0065 + tk, aa), 1.0); add(s, stroke(sq2, 0.0028 + tk, aa), 0.7 * step(1.5, uDet));" +
    "  add(s, stroke(poly(rot(q, -uT * 0.5), 6.0, 0.30), 0.003 + tk, aa), 0.8 * step(3.5, uDet));" +
    "  vec2 qr2 = rot(q, -uT * 0.12); float a8 = floor(atan(qr2.y, qr2.x) / (PI / 4.0) + 0.5) * PI / 4.0; vec2 g = rot(qr2, -a8) - vec2(0.80, 0.0); g = vec2(g.y, g.x);" +
    "  float tri = poly(g, 3.0, 0.058); add(s, stroke(tri, 0.0035 + tk, aa), step(2.5, uDet)); add(s, stroke(g.y + 0.002, 0.003 + tk, aa) * step(abs(g.x), 0.026), step(2.5, uDet));" +       // 大地符號
    "  float tkA = abs(fract((th / (2.0 * PI)) * 72.0 + 0.5) - 0.5) * 2.0 * PI / 72.0 * qr; add(s, stroke(tkA, 0.0015 + tk, aa) * step(0.905, qr) * step(qr, 0.94), 0.6 * step(3.5, uDet));" +
    "  float ang = fract(th / (2.0 * PI) + qr * 0.35), prog = uDraw * 1.75 - qr * 0.65, vis = smoothstep(ang - 0.02, ang + 0.02, prog), head = exp(-abs(prog - ang) * 26.0) * step(uDraw, 0.995);" +
    "  s *= vis * uLine; vec3 lc = mix(vec3(0.93, 0.50, 0.08), vec3(1.0, 0.90, 0.60), clamp(s.x * 0.45 + head + uFlow * 0.5, 0.0, 1.0));" +
    "  col = mix(col, lc, s.x); al = mix(al, 1.0, s.x); col += vec3(0.80, 0.36, 0.05) * s.y * (0.42 + head * 0.8 + uFlow * 0.4);" +
    "  float fl = fbm(vec2(th * 5.0 + qr * 6.0, qr * 5.0 + uT * 3.2)); fl = smoothstep(0.52, 0.8, fl) * smoothstep(1.0, 0.2, qr) * uFlow * uLine; col += vec3(0.85, 0.42, 0.08) * fl * 0.55; }" +       // 往中心流動的能量
    // 震波：前緣亮、後面拖塵
    " float sd = r - uShock - (n0 - 0.5) * 0.06; float sh = exp(-abs(sd) * (sd > 0.0 ? 60.0 : 13.0)) * uShockA * edge; float se = sd + uShock - uShock2; sh = max(sh, exp(-abs(se) * (se > 0.0 ? 60.0 : 18.0)) * uShockB * edge); col += vec3(1.0, 0.68, 0.28) * sh * 0.95; al = max(al, sh * 0.45);" +
    " gl_FragColor = vec4(col, clamp(al, 0.0, 1.0)); }";

  /* ---------- 面向鏡頭的柔光（核心、閃光） ---------- */
  var H_VS = "uniform float uS; varying vec2 vP; void main(){ vP = uv * 2.0 - 1.0; vec4 m = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); m.xy += position.xy * uS; gl_Position = projectionMatrix * m; }";
  var H_FS = "uniform float uA; uniform float uHot; uniform vec3 uK0, uK1; varying vec2 vP; void main(){ float r = length(vP); if (r > 1.0) discard; float g = pow(1.0 - r, 2.6), c = exp(-r * r * 38.0);" +
    " float st = exp(-abs(vP.y) * 46.0) * pow(1.0 - r, 3.0) * uHot; vec3 col = uK0 * g * 0.85 + uK1 * (c + st * 0.7); gl_FragColor = vec4(col * uA, g * 0.25 * uA); }";

  /* ---------- 光束：從裂縫透出來的柔邊光（只繞 Y 軸面向鏡頭） ---------- */
  var B_VS = GH + "attribute vec4 aB; uniform float uTI; varying vec2 vU; varying float vA; varying float vS; void main(){ vU = uv; vS = aB.w; float t = uTI - aB.w * 0.16; float up = clamp(t / 0.16, 0.0, 1.0); vA = up * (1.0 - smoothstep(0.25, 0.95, t)) * step(0.0, t);" +
    " vec4 c = modelMatrix * vec4(aB.x, gh(aB.xy), aB.y, 1.0); vec2 v = normalize(cameraPosition.xz - c.xz); vec3 side = vec3(v.y, 0.0, -v.x); vec3 wp = c.xyz + side * position.x * aB.z * (1.0 + 0.5 * uv.y) + vec3(0.0, uv.y * (1.4 + aB.z * 4.2) * (1.0 - pow(1.0 - up, 3.0)), 0.0); gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0); }";
  var B_FS = NOISE + "uniform float uTI; varying vec2 vU; varying float vA; varying float vS; void main(){ float x = abs(vU.x - 0.5) * 2.0; float e = pow(1.0 - x, 2.2); float f = pow(1.0 - vU.y, 1.5) * smoothstep(0.0, 0.03, vU.y);" +
    " float n = 0.55 + 0.75 * vn(vec2(vU.x * 7.0 + vS * 40.0, vU.y * 1.6 - uTI * 3.0)); float a = e * f * n * vA; vec3 col = mix(vec3(0.95, 0.46, 0.08), vec3(1.0, 0.92, 0.66), e * e * (1.0 - vU.y)); gl_FragColor = vec4(col * a * 0.85, a * 0.22); }";

  /* ---------- 塵浪：煙塵貼圖的點精靈，位置由時間算出 ---------- */
  var D_VS = GH + "attribute vec4 aD; attribute vec3 aE; uniform float uTI; uniform float uScale; uniform float uR; uniform float uZ; varying float vA; varying float vR; varying float vL; varying vec2 vH;" +
    "void main(){ float t = uTI - aE.x; float k = clamp(t / aE.y, 0.0, 1.0); float o = 1.0 - pow(1.0 - k, 3.0); vA = step(0.0, t) * smoothstep(0.0, 0.08, k) * pow(1.0 - k, 1.1); vR = aD.w * 6.28 + k * (aD.w - 0.5) * 2.5; vL = aD.w;" +
    " float d = uR * (aD.y + o * aD.z); vec3 p = vec3(cos(aD.x) * d, 0.18 + aE.z * o * uZ, sin(aD.x) * d); vec4 m = modelViewMatrix * vec4(p + vec3(0.0, gh(p.xz), 0.0), 1.0); float sz = min(520.0 / uScale * max(0.5, -m.z), (1.3 + 2.6 * o) * (0.7 + 0.6 * aD.w) * uZ); gl_PointSize = uScale * sz / max(0.5, -m.z); vH = vec2(p.y, sz); vA *= smoothstep(1.2, 3.0, -m.z); gl_Position = projectionMatrix * m; }";
  var D_FS = "uniform sampler2D uTex; uniform float uTI; uniform vec3 uC1, uC2, uC3; varying float vA; varying float vR; varying float vL; varying vec2 vH; void main(){ float hy = vH.x + (0.5 - gl_PointCoord.y) * vH.y; float sf = smoothstep(0.2 * vH.y / 3.0, 1.2 * vH.y / 3.0, hy); if (vA * sf < 0.004) discard; vec2 p = gl_PointCoord - 0.5; float c = cos(vR), s = sin(vR); vec2 q = vec2(c * p.x - s * p.y, s * p.x + c * p.y) + 0.5; vec4 t = texture2D(uTex, clamp(q, 0.0, 1.0));" +
    " vec3 col = mix(uC1, uC2, clamp(t.r * 0.8 + (0.5 - gl_PointCoord.y) * 0.7, 0.0, 1.0)); col += uC3 * exp(-uTI * 4.5) * 0.8; gl_FragColor = vec4(col, min(1.0, t.a * 1.35) * vA * sf * 0.7); }";

  /* ---------- 火花：沿速度方向拉長的亮條 ---------- */
  var S_VS = "attribute vec4 aV; attribute vec2 aO; uniform float uTI; uniform float uZ; varying vec2 vU; varying float vK; void main(){ vU = uv * 2.0 - 1.0; float t = max(0.0, uTI), k = t / aV.w; vK = k < 1.0 && uTI > 0.0 ? 1.0 - k : 0.0; float dr = (1.0 - exp(-1.6 * t)) / 1.6; vec3 p = vec3(aO.x, 0.2, aO.y) * uZ + aV.xyz * uZ * dr - vec3(0.0, 4.6 * t * t, 0.0); vec3 v = aV.xyz * uZ * exp(-1.6 * t) - vec3(0.0, 9.2 * t, 0.0);" +
    " p.y = max(p.y, 0.05); vec4 m = modelViewMatrix * vec4(p, 1.0); vec2 d = (modelViewMatrix * vec4(v, 0.0)).xy; float L = length(d); d = L > 0.001 ? d / L : vec2(0.0, 1.0); m.xy += d * position.y * (0.07 + L * 0.045) + vec2(d.y, -d.x) * position.x * 0.05 * (0.4 + 0.6 * uZ); gl_Position = projectionMatrix * m; }";
  var S_FS = "uniform vec3 uK0, uK1; varying vec2 vU; varying float vK; void main(){ if (vK <= 0.0) discard; float a = pow(max(0.0, 1.0 - abs(vU.x)), 1.6) * pow(max(0.0, 1.0 - abs(vU.y)), 0.8) * min(1.0, vK * 2.0); vec3 col = mix(uK0, uK1, vK); gl_FragColor = vec4(col * a * 1.3, a * 0.4); }";

  /* ---------- 共用材質與物件（能量球 EarthOrb 也用） ---------- */
  /* 色彩換算：練習場直接畫到螢幕（顏色＝看到的顏色）；3D 學院先畫到線性緩衝，後製最後才轉回螢幕色，
     不換算會整片過亮。LIN.value＝1 時在 shader 最後換成線性（pre＝預乘 alpha 的材質，遮擋程度也一起換算） */
  var LIN = { value: 0 };
  function out(mat, pre) {
    // pow 的底數不能是負的（結果是無效值，畫面出現黑點、黑線）：反鋸齒時邊緣像素的座標會略微超出 0～1，1.0 - x 就變成負數（B-75）
    var f = mat.fragmentShader.replace(/\bpow\(/g, "mfPow("), i; f = "float mfPow(float a, float b){ return pow(abs(a), b); }\nvec3 mfPow(vec3 a, vec3 b){ return pow(abs(a), b); }\n" + f; i = f.lastIndexOf("}");
    mat.uniforms.uMfLin = LIN;
    // 預乘材質：先還原成原色再換算，半透明的光才不會變灰；偏暗的部分（壓暗地面）連遮擋一起換算，才壓得下去
    mat.fragmentShader = "uniform float uMfLin;\n" + f.slice(0, i) + " if (uMfLin > 0.5) { vec4 mfC = max(gl_FragColor, 0.0); " + (pre ?
      "float mfA = clamp(mfC.a, 0.0, 1.0), mfM = max(max(mfC.r, max(mfC.g, mfC.b)), 0.0001), mfK = max(mfA, min(mfM, 1.0)); gl_FragColor = vec4(pow(min(mfC.rgb / mfK, vec3(1.6)), vec3(2.2)) * mfK, mix(1.0 - pow(1.0 - mfA, 2.2), mfA, clamp(mfM / max(mfA, 0.0001), 0.0, 1.0)));" :
      "gl_FragColor.rgb = pow(mfC.rgb, vec3(2.2));") + " } }";
    return mat;
  }
  /** 地面法陣順著地形起伏（坡道、台階、古林的土丘）：施放時由中心往外取樣一次高度；at＝null 時維持平面。
   *  相鄰取樣點落差太大（牆、懸崖）就沿用旁邊的高度，不貼到牆頂或崖下。回傳 dy(x, z)＝離中心 (x, z) 處的地面高低差，給火柱、岩石等使用 */
  function flat0() { return 0; }
  function drape(THREE, mesh, pos, S, at, low) {
    if (!at) return flat0;
    var n = low ? 20 : 28, m = n + 1, g = mesh.userData.drape, i, j, k, h, H = new Float32Array(m * m), seen = new Uint8Array(m * m), q = [(m * m - 1) / 2], flat = true, lim = 2 * S / n * 1.1 + 0.12;
    if (!g) { g = mesh.userData.drape = new THREE.PlaneGeometry(2, 2, n, n).rotateX(-Math.PI / 2); mesh.geometry.dispose(); mesh.geometry = g; mesh.frustumCulled = false; }
    var P = g.attributes.position; seen[q[0]] = 1;
    for (k = 0; k < q.length; k++) {
      i = q[k]; j = i % m;
      [j ? i - 1 : -1, j < n ? i + 1 : -1, i - m, i + m].forEach(function (t) {
        if (t < 0 || t >= m * m || seen[t]) return; seen[t] = 1; q.push(t);
        h = at(pos.x + P.getX(t) * S, pos.z + P.getZ(t) * S, pos.y + H[i] + 1.2); h = h == null || Math.abs(h - pos.y - H[i]) > lim ? H[i] : h - pos.y;
        H[t] = h; if (Math.abs(h) > 0.02) flat = false;
      });
    }
    for (i = 0; i < m * m; i++) {                                   // 取自己和上下左右最高的：台階邊緣才不會被蓋住
      j = i % m; h = H[i];
      if (!flat) { if (j) h = Math.max(h, H[i - 1]); if (j < n) h = Math.max(h, H[i + 1]); if (i >= m) h = Math.max(h, H[i - m]); if (i < m * n) h = Math.max(h, H[i + m]); }
      P.setY(i, h / S);
    }
    P.needsUpdate = true;
    if (flat) return flat0;
    return function (x, z) {
      var u = Math.max(0, Math.min(n - 0.001, (x / S * 0.5 + 0.5) * n)), v = Math.max(0, Math.min(n - 0.001, (z / S * 0.5 + 0.5) * n)), a = Math.floor(u), b = Math.floor(v), o = b * m + a; u -= a; v -= b;
      return (H[o] * (1 - u) + H[o + 1] * u) * (1 - v) + (H[o + m] * (1 - u) + H[o + m + 1] * u) * v;
    };
  }
  function ghNew() { return { uGH: { value: new Float32Array(48) }, uGR: { value: 0 } }; }
  function ghFill(g, dy, R) {
    g.uGR.value = dy === flat0 ? 0 : R; if (dy === flat0) return;
    for (var k = 0; k < 3; k++) for (var i = 0; i < 16; i++) { var a = i / 16 * 6.2831853, d = R * (k + 1) / 3; g.uGH.value[k * 16 + i] = dy(Math.cos(a) * d, Math.sin(a) * d); }
  }
  function glowMat(THREE, vs, fs, u) {                             // 預乘 alpha：顏色直接加上去，alpha 決定遮掉多少背景（淺色草地上才看得到亮度）
    return out(new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, extensions: { derivatives: true },
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), true);
  }
  function groundMesh(THREE) {
    var u = {}; ["uT", "uDraw", "uLine", "uDark", "uFront", "uHeat", "uCrack", "uShock", "uShockA", "uFlow", "uSeed", "uShock2", "uShockB"].forEach(function (k) { u[k] = { value: 0 }; });
    u.uSqueeze = { value: 1 }; u.uLen = { value: 1 }; u.uDet = { value: 5 };
    var m = glowMat(THREE, G_VS, G_FS, u); m.polygonOffset = true; m.polygonOffsetFactor = -4; m.polygonOffsetUnits = -4;
    var g = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), m); g.renderOrder = 14; g.position.y = 0.035; return g;
  }
  function haloMesh(THREE, quad, k) {                              // k：[光暈色, 核心色]，預設琥珀金
    var h = new THREE.Mesh(quad || new THREE.PlaneGeometry(2, 2), glowMat(THREE, H_VS, H_FS, { uS: { value: 1 }, uA: { value: 0 }, uHot: { value: 0 }, uK0: { value: new THREE.Color().fromArray(k ? k[0] : [1, 0.56, 0.14]) }, uK1: { value: new THREE.Color().fromArray(k ? k[1] : [1, 0.93, 0.72]) } })); h.renderOrder = 21; h.frustumCulled = false; return h;
  }
  /** 岩石材質：岩層＋發光裂紋（heat＝亮度 uniform；ball＝整顆都有裂紋，給能量球） */
  function rockMaterial(THREE, heat, ball, jade) {                 // jade＝裂紋透碧綠光（特殊技能用），預設是琥珀熔光
    var rm = new THREE.MeshStandardMaterial({ color: new THREE.Color(0x8b6a48).convertSRGBToLinear(), roughness: 0.82, metalness: 0.02, flatShading: true, side: THREE.DoubleSide });
    rm.onBeforeCompile = function (sh) {
      sh.uniforms.uHeat = heat;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vLp; varying float vId;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvLp = position; vId = 0.0;\n#ifdef USE_INSTANCING\nvId = fract(instanceMatrix[3].x * 3.17 + instanceMatrix[3].z * 5.31);\n#endif");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uHeat; varying vec3 vLp; varying float vId;\n" + NOISE)
        .replace("#include <color_fragment>", "#include <color_fragment>\nfloat la = atan(vLp.z, vLp.x); vec2 ruv = vec2(la * 1.3 + vId * 9.0, vLp.y * 5.0 + vId * 17.0); float rn = fbm(ruv * 2.2); float strata = smoothstep(0.35, 0.65, vn(vec2(vId * 9.0, vLp.y * 13.0 + rn * 2.0)));\ndiffuseColor.rgb *= mix(0.5, 1.15, rn) * mix(0.72, 1.08, strata) * " + (ball ? "0.95" : "mix(0.55, 1.12, smoothstep(0.0, 0.75, vLp.y))") + ";")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\nfloat vein = 1.0 - smoothstep(0.006, 0.026, abs(fbm(ruv * 0.8 + 4.0) - 0.5)); " + (ball ? "float rootGlow = 0.12;" : "vein *= 1.0 - smoothstep(0.35, 0.95, vLp.y + rn * 0.25); float rootGlow = exp(-max(vLp.y, 0.0) * 9.0);") + "\ntotalEmissiveRadiance += (" + (jade ? "vec3(0.05, 0.95, 0.48) * vein * 1.7 + vec3(0.02, 0.55, 0.26)" : "vec3(1.0, 0.34, 0.035) * vein * 1.9 + vec3(0.85, 0.24, 0.02)") + " * rootGlow * 0.75) * uHeat;");
    };
    rm.customProgramCacheKey = function () { return (ball ? "earthRockBall" : "earthRock") + (jade ? "Jade" : ""); };
    return rm;
  }

  /** 煙塵貼圖：許多柔邊圓疊出不規則的團塊（只畫一次） */
  function smokeTex(THREE) {
    var S = 128, c = w.document.createElement("canvas"); c.width = c.height = S; var g = c.getContext("2d");
    for (var i = 0; i < 70; i++) {
      var a = Math.random() * 6.283, d = Math.pow(Math.random(), 0.7) * 34, r = rnd(7, 21) * (1 - d / 70), x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, v = Math.round(rnd(90, 255) - y * 0.5 + 30);
      var q = g.createRadialGradient(x, y, 0, x, y, r); v = Math.max(40, Math.min(255, v));
      q.addColorStop(0, "rgba(" + v + "," + v + "," + v + ",0.3)"); q.addColorStop(1, "rgba(" + v + "," + v + "," + v + ",0)");
      g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    var t = new THREE.CanvasTexture(c); t.premultiplyAlpha = false; return t;
  }
  /** 岩峰：斜切的多角柱，稜線不規則、頂端歪斜（高 1、底部在原點；往下多伸 0.15 埋進地裡） */
  function spireGeo(THREE, seed) {
    var sides = 6, lv = [[-0.15, 1.12], [0.0, 1.0], [0.3, 0.88], [0.62, 0.66], [0.86, 0.34]], pos = [], ring = [], s = seed * 91.7;
    function r1() { s = (s * 16807 + 11) % 2147483647; return (s % 10000) / 10000; }
    var lean = [r1() - 0.5, r1() - 0.5], cut = r1() * 6.28;
    lv.forEach(function (L, j) {
      var a = [];
      for (var i = 0; i < sides; i++) { var t = i / sides * 6.283 + (r1() - 0.5) * 0.3, R = 0.2 * L[1] * (0.82 + r1() * 0.36); a.push([Math.cos(t) * R + lean[0] * 0.16 * L[0] * L[0], L[0] + (j > 1 ? Math.cos(t - cut) * 0.07 * j * 0.6 + (r1() - 0.5) * 0.05 : 0), Math.sin(t) * R + lean[1] * 0.16 * L[0] * L[0]]); }
      ring.push(a);
    });
    var tip = [lean[0] * 0.2 + Math.cos(cut) * 0.03, 1.02, lean[1] * 0.2 + Math.sin(cut) * 0.03];
    for (var j = 0; j < ring.length - 1; j++) for (var i = 0; i < sides; i++) { var n = (i + 1) % sides, a = ring[j][i], b = ring[j][n], c = ring[j + 1][i], d = ring[j + 1][n]; pos.push.apply(pos, a.concat(c, b, b, c, d)); }
    for (i = 0; i < sides; i++) pos.push.apply(pos, ring[ring.length - 1][i].concat(tip, ring[ring.length - 1][(i + 1) % sides]));
    var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3)); g.computeVertexNormals(); return g;
  }

  function EarthCataclysm(o) { this.o = o; this.THREE = o.THREE; this.low = !!o.low; this.on = false; this.built = false; }
  var P = EarthCataclysm.prototype;

  P.build = function () {
    if (this.built) return; this.built = true; this.colors(); this.gh = ghNew(); this.dy = flat0;
    var THREE = this.THREE, low = this.low, self = this, G = this.grp = new THREE.Group(); G.name = "EarthCataclysm"; G.userData.mfFx = true; G.visible = false;
    function pm(vs, fs, u) { return glowMat(THREE, vs, fs, u); }
    this.ground = groundMesh(THREE); var gu = this.gu = this.ground.material.uniforms; G.add(this.ground);

    var quad = this.quad = new THREE.PlaneGeometry(2, 2);
    this.halo = haloMesh(THREE, quad); this.hu = this.halo.material.uniforms; G.add(this.halo);

    // 岩峰
    this.ru = { uHeat: { value: 0 } };
    var rm = this.rockMat = rockMaterial(THREE, this.ru.uHeat, false);
    this.rocks = []; this.inst = [];
    var per = low ? 10 : 17;
    for (var v = 0; v < 3; v++) { var im = new THREE.InstancedMesh(spireGeo(THREE, v + 2), rm, per); im.castShadow = !low; im.receiveShadow = !low; im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); G.add(im); this.inst.push(im); for (var i = 0; i < per; i++) this.rocks.push({ v: v, i: i }); }
    // 碎石
    this.debN = low ? 34 : 80; this.deb = [];
    this.debMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0x7d5f42).convertSRGBToLinear(), roughness: 0.9, flatShading: true });
    var dm = this.debM = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), this.debMat, this.debN); dm.castShadow = !low; dm.frustumCulled = false; dm.instanceMatrix.setUsage(THREE.DynamicDrawUsage); G.add(dm);
    for (i = 0; i < this.debN; i++) this.deb.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3() });

    // GPU 粒子：塵浪、火花、光束（隨機值固定，時間推進）
    this.ti = { value: -1 };
    var scale = this.o.vfx && this.o.vfx.mat ? this.o.vfx.mat.uniforms.uScale : { value: 500 };
    var nD = low ? 20 : 46, aD = new Float32Array(nD * 4), aE = new Float32Array(nD * 3), pz = new Float32Array(nD * 3);
    for (i = 0; i < nD; i++) {
      var mid = i % 3 === 2;                                       // 三分之一在中心往上翻，其餘貼地往外推
      aD.set([mid ? rnd(0, 6.283) : i * GOLD + rnd(-0.12, 0.12), mid ? 0.02 : 0.12, mid ? rnd(0.08, 0.3) : rnd(0.7, 1.02), Math.random()], i * 4);
      aE.set([mid ? rnd(0, 0.12) : rnd(0, 0.06), rnd(1.1, 1.9), mid ? rnd(0.8, 2.4) : rnd(0.15, 0.6)], i * 3);
    }
    var dg = new THREE.BufferGeometry(); dg.setAttribute("position", new THREE.BufferAttribute(pz, 3)); dg.setAttribute("aD", new THREE.BufferAttribute(aD, 4)); dg.setAttribute("aE", new THREE.BufferAttribute(aE, 3));
    this.tex = smokeTex(THREE); this.uz = { value: 1 }; this.du = { uTex: { value: this.tex }, uTI: this.ti, uGH: this.gh.uGH, uGR: this.gh.uGR, uScale: scale, uR: { value: 5 }, uZ: this.uz, uC1: { value: new THREE.Color(0.42, 0.30, 0.19) }, uC2: { value: new THREE.Color(0.86, 0.72, 0.52) }, uC3: { value: new THREE.Color(0.75, 0.33, 0.05) } };
    this.dust = new THREE.Points(dg, out(new THREE.ShaderMaterial({ vertexShader: D_VS, fragmentShader: D_FS, uniforms: this.du, transparent: true, depthWrite: false }))); this.dust.frustumCulled = false; this.dust.renderOrder = 19; G.add(this.dust);

    function inst(n) { var g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute("position", quad.attributes.position); g.setAttribute("uv", quad.attributes.uv); g.instanceCount = n; return g; }
    var nS = low ? 28 : 70, aV = new Float32Array(nS * 4), aO = new Float32Array(nS * 2);
    for (i = 0; i < nS; i++) { var a = rnd(0, 6.283), sp = rnd(3, 11); aV.set([Math.cos(a) * sp, rnd(4, 12), Math.sin(a) * sp, rnd(0.45, 1.15)], i * 4); aO.set([Math.cos(a) * rnd(0, 0.8), Math.sin(a) * rnd(0, 0.8)], i * 2); }
    var sg = inst(nS); sg.setAttribute("aV", new THREE.InstancedBufferAttribute(aV, 4)); sg.setAttribute("aO", new THREE.InstancedBufferAttribute(aO, 2));
    this.nS = nS; this.nD = nD; this.sparks = new THREE.Mesh(sg, pm(S_VS, S_FS, { uTI: this.ti, uZ: this.uz, uK0: { value: new THREE.Color(0.95, 0.34, 0.05) }, uK1: { value: new THREE.Color(1, 0.90, 0.58) } })); this.sparks.frustumCulled = false; this.sparks.renderOrder = 20; G.add(this.sparks);
    var nB = this.nB = low ? 7 : 13; this.aB = new THREE.InstancedBufferAttribute(new Float32Array(nB * 4), 4);
    var bg = inst(nB); bg.setAttribute("aB", this.aB);
    this.beams = new THREE.Mesh(bg, pm(B_VS, B_FS, { uTI: this.ti, uGH: this.gh.uGH, uGR: this.gh.uGR })); this.beams.frustumCulled = false; this.beams.renderOrder = 18; G.add(this.beams);
    this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.Q2 = new THREE.Quaternion(); this.V = new THREE.Vector3(); this.SC = new THREE.Vector3(); this.UP = new THREE.Vector3(0, 1, 0); this.AX = new THREE.Vector3();
  };

  /** 瞄準時先把物件以「全透明、縮到 0」畫一次，讓 shader 先編譯好 */
  P.warm = function () {
    if (this.on || this.warmed) return; this.build(); this.warmed = true;
    this.L = PRESETS.aoe5; this.t = 0; this.cast = 1; this.layout({ x: 0, y: 0, z: 0 }, 5, null); this.o.scene.add(this.grp); this.grp.visible = true; this.zero(); this.drawRocks(-1); this.drawDebris(0); this.warmT = 0.15;
  };
  P.zero = function () { var u = this.gu; ["uDraw", "uLine", "uDark", "uFront", "uHeat", "uCrack", "uShockA", "uShockB", "uFlow"].forEach(function (k) { u[k].value = 0; }); this.hu.uA.value = 0; this.ti.value = -1; this.ru.uHeat.value = 0; };

  /** 安排岩峰、光束、碎石的位置（由中心往外；角色站的地方留空） */
  P.layout = function (c, R, avoid) {
    var list = [], low = this.low, i, j, a, self = this, L = this.L, sp = L.spire, af = L.after / 1.7, z = this.uz.value;
    function add(rr, ang, h, wd, tilt, delay) {
      var x = Math.cos(ang) * rr * R, z = Math.sin(ang) * rr * R;
      if (avoid && Math.hypot(c.x + x - avoid.x, c.z + z - avoid.z) < 1.25) return;
      list.push({ x: x, z: z, y: self.dy(x, z), ang: ang, h: h * (L.tall || 1), w: wd * Math.min(1, R / 4), tilt: tilt, yaw: rnd(0, 6.283), delay: delay, sink: (rnd(0, 0.45) + rr * 0.25) * af });
    }
    if (sp >= 3) add(0, 0, R * 0.46, 3.1, 0.04, 0);                // 主峰（只有 Lv.5）
    else if (sp) add(0, 0, R * (sp === 1 ? 0.27 : 0.36), sp === 1 ? 2.2 : 2.7, 0.06, 0);
    if (sp) for (i = 0; i < 3 + sp - 1; i++) add(rnd(0.1, 0.14), i / (2 + sp) * 6.283 + rnd(-0.2, 0.2), R * rnd(0.24, 0.38) * (0.55 + 0.15 * sp), rnd(2, 2.6), rnd(0.2, 0.36), 0.03 + i * 0.012);
    var r1 = sp >= 2 ? (low ? 4 : 6) : sp ? 3 : 0, r2 = sp >= 3 ? (low ? 6 : 9) : sp === 2 ? (low ? 3 : 5) : 0;
    for (i = 0; i < r1; i++) { a = i / r1 * 6.283 + rnd(-0.18, 0.18); for (j = 0; j < (low || sp < 2 ? 2 : 3); j++) add(0.46 + j * 0.055, a + (j ? (j === 1 ? 0.17 : -0.17) : 0), R * (j ? rnd(0.1, 0.17) : rnd(0.2, 0.28)), j ? rnd(1.1, 1.5) : rnd(1.6, 2), rnd(0.35, 0.55), 0.12 + j * 0.03); }
    for (i = 0; i < r2; i++) { a = (i + 0.5) / r2 * 6.283 + rnd(-0.12, 0.12); for (j = 0; j < (low ? 1 : 2); j++) add(0.86 + j * 0.05, a + j * 0.13, R * (j ? rnd(0.07, 0.11) : rnd(0.13, 0.19)), rnd(1, 1.5), rnd(0.5, 0.72), 0.24 + j * 0.03); }
    this.rocks.forEach(function (r) { r.d = null; });
    var slots = this.rocks.slice().sort(function (p, q) { return p.i - q.i; });   // 三種形狀輪流用
    list.slice(0, slots.length).forEach(function (d, k) { slots[k].d = d; });
    for (i = 0; i < this.nB; i++) { a = i * GOLD + rnd(-0.2, 0.2); var rr = i % 3 === 0 ? 0.2 : rnd(0.4, 0.95); this.aB.setXYZW(i, i ? Math.cos(a) * rr * R : 0, i ? Math.sin(a) * rr * R : 0, (i ? rnd(0.16, 0.38) : 1.05) * (0.45 + 0.55 * z), i ? rnd(0.2, 1) : 0); }
    this.aB.needsUpdate = true;
    this.deb.forEach(function (b, k) {
      b.a = rnd(0, 6.283); b.rr = rnd(0.25, 0.98) * R; b.top = rnd(0.35, 1.7); b.s = (Math.pow(Math.random(), 2.2) * 0.17 + 0.035) * (0.45 + 0.55 * z); b.use = k < self.debN * L.deb; b.sy = rnd(0.55, 1); b.ph = rnd(0, 0.45); b.live = false; b.p.set(Math.cos(b.a) * b.rr, -0.2, Math.sin(b.a) * b.rr);
      b.w.set(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)); b.r.set(rnd(0, 6), rnd(0, 6), 0); b.lift = k % 5 < 3;
    });
  };

  P.fire = function (pos, R, o) {
    if (this.on) this.stop(); this.build();
    var L = this.L = PRESETS[o.preset] || PRESETS.aoe5; this.R = R; this.cast = o.cast === 0 ? 0 : Math.max(0.35, o.cast || 1); this.uz.value = Math.max(0.3, Math.min(1, R / 5.5)); this.cb = o.onImpact; this.t = 0; this.hit = false; this.on = true; this.wave = 0; this.emb = 0; this.warmT = 0;
    this.pos = { x: pos.x, y: pos.y, z: pos.z };
    this.dy = drape(this.THREE, this.ground, pos, R * EXT, this.o.groundAt, this.low); ghFill(this.gh, this.dy, R * 1.15);
    this.layout(pos, R, o.avoid); this.zero(); this.gu.uDet.value = L.det; this.gu.uLen.value = L.crack;
    this.sparks.geometry.instanceCount = Math.round(this.nS * L.spk); this.beams.geometry.instanceCount = Math.round(this.nB * L.beam); this.beams.visible = L.beam > 0; this.dust.geometry.setDrawRange(0, Math.round(this.nD * L.dust));
    this.grp.position.set(pos.x, pos.y, pos.z); this.ground.scale.setScalar(R * EXT); this.du.uR.value = R; this.gu.uSeed.value = rnd(1, 40); this.gu.uSqueeze.value = 1;
    if (!this.grp.parent) this.o.scene.add(this.grp); this.grp.visible = true;
  };
  P.stop = function () { this.on = false; if (this.grp) { this.grp.visible = false; if (this.grp.parent) this.grp.parent.remove(this.grp); } if (this.o.dim) this.o.dim(0); };

  P.drawRocks = function (t) {                                      // t：爆發後秒數
    var self = this, M = this.M, af = this.L.after / 1.7, sinkAt = this.L.imp + 0.25 * af;
    this.rocks.forEach(function (r) {
      var d = r.d, im = self.inst[r.v];
      if (!d || t < d.delay) { M.makeScale(0.0001, 0.0001, 0.0001); im.setMatrixAt(r.i, M); return; }
      var k = c01((t - d.delay) / 0.2), g = outBack(k), sk = c01((t - sinkAt - d.sink) / (0.6 * af)), jit = sk > 0 && sk < 1 ? 0.025 : 0;   // 沉回前抖動
      self.AX.set(Math.sin(d.ang), 0, -Math.cos(d.ang)); self.Q.setFromAxisAngle(self.AX, -d.tilt); self.Q2.setFromAxisAngle(self.UP, d.yaw); self.Q.multiply(self.Q2);
      self.V.set(d.x + rnd(-jit, jit), d.y - d.h * 1.1 * (1 - g) - d.h * 1.15 * sk * sk, d.z + rnd(-jit, jit)); self.SC.set(d.w, d.h, d.w);
      M.compose(self.V, self.Q, self.SC); im.setMatrixAt(r.i, M);
    });
    this.inst.forEach(function (im) { im.instanceMatrix.needsUpdate = true; });
  };
  P.drawDebris = function (dt) {
    var self = this, t = this.t || 0, cast = this.cast, R = this.R || 5, M = this.M, ti = t - cast, L = this.L, z = this.uz.value, vz = 0.35 + 0.65 * z;
    this.deb.forEach(function (b, i) {
      var s = b.s;
      if (!b.use) s = 0.0001;
      else if (ti < 0) {                                                 // 蓄力：碎石離地浮起、慢慢繞圈，最後往中心收
        if (!b.lift) s = 0.0001;
        else { var k = c01((t / cast - b.ph) / (1 - b.ph)), pull = smooth(0.72, 1, t / cast), a = b.a + k * 0.9 + pull * 0.8, d = b.rr * (1 - 0.72 * pull); b.p.set(Math.cos(a) * d, self.dy(Math.cos(a) * d, Math.sin(a) * d) - 0.15 + (b.top + 0.15) * smooth(0, 0.8, k), Math.sin(a) * d); s *= c01(k * 5); b.r.x += b.w.x * dt * 0.25; b.r.y += b.w.y * dt * 0.25; }
      } else {
        if (!b.live) {                                              // 爆發：往外炸開
          b.live = true; b.land = false; if (!b.lift || !cast) { var a2 = b.a, d2 = rnd(0, 0.35) * R; b.p.set(Math.cos(a2) * d2, self.dy(Math.cos(a2) * d2, Math.sin(a2) * d2) + 0.1, Math.sin(a2) * d2); }
          var o = rnd(1.8, 6.5) * vz; b.v.set(Math.cos(b.a) * o, rnd(3.5, 9.5) * vz, Math.sin(b.a) * o);
        }
        if (!b.land) { b.v.y -= 15 * dt; b.p.addScaledVector(b.v, dt); b.r.x += b.w.x * dt; b.r.y += b.w.y * dt; b.r.z += b.w.z * dt; var gy = self.dy(b.p.x, b.p.z) + b.s * 0.5; if (b.p.y < gy && b.v.y < 0) { b.p.y = gy; if (b.v.y < -3) { b.v.y *= -0.28; b.v.x *= 0.45; b.v.z *= 0.45; } else b.land = true; } }
        s *= 1 - smooth(L.imp + 0.4 * L.after, L.imp + L.after * 0.95, ti);
      }
      self.Q.setFromEuler(b.r); self.SC.set(Math.max(0.0001, s), Math.max(0.0001, s * b.sy), Math.max(0.0001, s * 0.85)); M.compose(b.p, self.Q, self.SC); self.debM.setMatrixAt(i, M);
    });
    this.debM.instanceMatrix.needsUpdate = true;
  };

  P.update = function (dt) {
    if (!this.on) { if (this.warmT > 0) { this.warmT -= dt; if (this.warmT <= 0) this.stop(); } return; }
    this.t += dt;
    var t = this.t, cast = this.cast, u = this.gu, h = this.hu, v = this.o.vfx, p = this.pos, R = this.R, ti = t - cast, k = cast ? c01(t / cast) : 1, L = this.L, IMPACT = L.imp, AFTER = L.after, z = this.uz.value, qk = L.imp / 0.9;
    u.uT.value = t; this.ti.value = ti < 0 ? -1 : ti;
    if (ti < 0) {
      var hold = smooth(0.88, 1, k);                                // 爆發前一瞬：法陣收緊、變暗，製造停頓
      u.uDraw.value = smooth(0, 0.72, k); u.uLine.value = 1 - hold * 0.55; u.uSqueeze.value = 1 - 0.12 * hold; u.uFlow.value = smooth(0.35, 0.85, k);
      u.uDark.value = L.dark * smooth(0, 0.5, k);
      h.uA.value = smooth(0.2, 0.8, k) * 0.85; h.uS.value = (0.5 + 1.3 * smooth(0.2, 0.85, k)) * (1 - 0.65 * hold) * (0.5 + 0.5 * L.halo); h.uHot.value = 0; this.halo.position.y = 0.45 + 0.35 * k;
      if (this.o.dim && L.dim) this.o.dim(L.dim * smooth(0.1, 0.9, k));
    } else {
      if (!this.hit) {
        this.hit = true;
        if (this.o.shake && L.shake) this.o.shake(L.shake, 0.3 + L.shake); if (this.o.hitStop && L.hs) this.o.hitStop(L.hs);
        if (this.cb) this.cb();
      }
      if (this.wave < 1 && ti > 0.26) { this.wave = 1; if (this.o.shake && L.wave) this.o.shake(L.shake * 0.4, 0.35); }   // 外圈岩峰竄出的第二下震動
      var fade = smooth(IMPACT + 0.3 * AFTER, IMPACT + AFTER, ti);
      u.uDraw.value = 1; u.uSqueeze.value = 0.88 + 0.12 * outCubic(c01(ti / 0.12)); u.uLine.value = cast ? Math.max(0, 1 - ti / 0.55) : L.det ? Math.min(1, ti / 0.1) * (1 - smooth(IMPACT, IMPACT + AFTER * 0.8, ti)) : 0; u.uFlow.value = Math.max(0, 1 - ti / 0.2);
      u.uCrack.value = 1 - fade; u.uFront.value = 0.05 + 1.4 * outCubic(c01(ti / 0.34)); u.uHeat.value = ti < 0.35 * qk ? 1 : Math.pow(1 - c01((ti - 0.35 * qk) / (IMPACT + AFTER * 0.55)), 1.3);
      u.uShock.value = 0.05 + 1.3 * outCubic(c01(ti / 0.5)); u.uShockA.value = Math.pow(1 - c01(ti / 0.55), 1.2) * (0.6 + 0.4 * L.halo);
      if (L.wave) { var w2 = c01((ti - 0.24) / 0.5); u.uShock2.value = 0.05 + 1.3 * outCubic(w2); u.uShockB.value = ti > 0.24 ? Math.pow(1 - w2, 1.2) * 0.85 : 0; }
      u.uDark.value = L.dark * (1 - fade) * (cast ? 1 : c01(ti / 0.08)); this.ru.uHeat.value = u.uHeat.value;
      var fl = c01(ti / 0.3); h.uA.value = Math.pow(1 - fl, 1.6) * 1.15; h.uS.value = (1 + 4.6 * outCubic(fl)) * L.halo * (0.25 + 0.75 * z); h.uHot.value = 1 - fl; this.halo.position.y = 0.3 + 0.7 * z;
      if (this.o.dim && L.dim) this.o.dim(L.dim * (1 - smooth(0.15, IMPACT + 0.7, ti)));
      if (v && ti > 0.35 && ti < IMPACT + AFTER * 0.6) {            // 餘燼：從裂縫往上飄，少量翠綠點綴
        this.emb += dt * (this.low ? 16 : 34) * L.spk * (0.4 + 0.6 * z);
        while (this.emb >= 1) { this.emb -= 1; var a = rnd(0, 6.283), d = Math.sqrt(Math.random()) * R * 0.9, gr = Math.random() < 0.16; v._spawn(p.x + Math.cos(a) * d, p.y + 0.1, p.z + Math.sin(a) * d, rnd(-0.25, 0.25), rnd(0.5, 1.5), rnd(-0.25, 0.25), rnd(0.7, 1.4), rnd(0.05, 0.1), 0.015, gr ? this.cg : this.ca, gr ? this.cg2 : this.ca2, 0.5, 0, 1); }
      }
    }
    this.drawRocks(ti); this.drawDebris(dt);
    if (ti >= IMPACT + AFTER) this.stop();
  };
  P.colors = function () { var T = this.THREE; this.ca = new T.Color(0xffc45a); this.ca2 = new T.Color(0xb8480a); this.cg = new T.Color(0x7df0a8); this.cg2 = new T.Color(0x1f9e55); };
  P.dispose = function () {
    if (!this.built) return; this.stop();
    this.grp.traverse(function (m) { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); if (m.isInstancedMesh) m.dispose(); });
    this.tex.dispose(); this.built = false; this.warmed = false;
  };
  EarthCataclysm.PRESETS = PRESETS; EarthCataclysm.EXT = EXT; EarthCataclysm.NOISE = NOISE;
  EarthCataclysm.rockMaterial = rockMaterial; EarthCataclysm.glowMaterial = glowMat; EarthCataclysm.out = out; EarthCataclysm.drape = drape; EarthCataclysm.flat0 = flat0; EarthCataclysm.GH = GH; EarthCataclysm.ghNew = ghNew; EarthCataclysm.ghFill = ghFill; EarthCataclysm.spireGeo = spireGeo; EarthCataclysm.LIN = LIN; EarthCataclysm.groundMesh = groundMesh; EarthCataclysm.haloMesh = haloMesh; EarthCataclysm.smokeTex = smokeTex;
  EarthCataclysm.SH = { dustV: D_VS, dustF: D_FS, sparkV: S_VS, sparkF: S_FS };
  NS.EarthCataclysm = EarthCataclysm;
})(window);
