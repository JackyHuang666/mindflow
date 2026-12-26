/*!
 * MFWorld Tree Bark — 世界樹共用的立體樹皮（樹幹、縫隙外牆、樹冠枝幹都用這一套，顏色才會一致），2026-12-26
 *   NS.treeBark(low) → { fn 放在 #include <common> 後面的函式, H(q, fw) 高低 0～1, C(p, h, up) 顏色, bump(h, w) 凹凸 }：都是 GLSL 字串產生器，不用貼圖。
 *     q＝樹皮座標（公尺；y 沿著木紋方向）、fw＝一個像素佔幾公尺（越遠越省，細紋自動淡掉不閃爍）、p＝樹心座標（決定青苔與深淺）、up＝朝上的程度。
 *     N(p, up, h) 夜晚的補光（加進自發光）：樹冠灑下的暖金光（離樹冠越遠越淡）＋淡月光藍；白天為 0。用的時候要設 sh.uniforms.uTN = NS.treeNight。
 *   要改整棵樹的樹皮顏色，只改下面 COL；夜晚太亮或太暗，改 NIGHT（moon＝月光、warm＝金光）。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld = w.MFWorld || {};
  var COL = { deep: "0.040, 0.024, 0.011", mid: "0.150, 0.087, 0.037", light: "0.262, 0.162, 0.070", moss: "0.094, 0.118, 0.026" };
  var NIGHT = { moon: "0.24, 0.40, 0.80", warm: "2.05, 1.22, 0.46" };
  NS.treeNight = NS.treeNight || { value: 0 };
  NS.treeBark = function (low) {
    var fn = "\nfloat tbS(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }" +
      "\nfloat tbN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(tbS(i), tbS(i + vec3(1, 0, 0)), f.x), mix(tbS(i + vec3(0, 1, 0)), tbS(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(tbS(i + vec3(0, 0, 1)), tbS(i + vec3(1, 0, 1)), f.x), mix(tbS(i + vec3(0, 1, 1)), tbS(i + vec3(1, 1, 1)), f.x), f.y), f.z); }" +
      "\nfloat tbR(vec3 p) { return 1.0 - abs(2.0 * tbN(p) - 1.0); }" +
      // 大脊（遠看的樹形）→ 中溝 → 細裂 → 纖維；一層比一層早淡出
      "\nfloat tbBk(vec3 q, float fw) { q += 60.0; float a = 1.0 - smoothstep(0.10, 0.42, fw), b = 1.0 - smoothstep(0.03, 0.14, fw), c = 1.0 - smoothstep(0.012, 0.05, fw);" +
      (low ? "" : " vec2 wp = vec2(tbN(vec3(q.x * 0.5, q.y * 0.30, q.z * 0.5)), tbN(vec3(q.x * 0.5 + 9.0, q.y * 0.30, q.z * 0.5 + 5.0))) - 0.5; q.xz += wp * 0.8;") +
      "\n float h = 0.92 - 0.42 * smoothstep(0.55, 0.98, tbR(vec3(q.x * 0.62, q.y * 0.055, q.z * 0.62)));" +
      "\n h -= a > 0.0 ? mix(0.12, 0.40 * smoothstep(0.62, 0.97, tbR(vec3(q.x * 2.0, q.y * 0.20, q.z * 2.0) + 3.0)), a) : 0.12;" +
      "\n h -= b > 0.0 ? mix(0.07, 0.22 * smoothstep(0.55, 1.0, tbR(vec3(q.x * 5.2, q.y * 0.62, q.z * 5.2) + 7.0)), b) : 0.07;" +
      (low ? "" : "\n h -= c > 0.0 ? mix(0.09, 0.18 * tbN(vec3(q.x * 13.0, q.y * 1.2, q.z * 13.0)), c) : 0.09;") + " return clamp(h + 0.08, 0.0, 1.0); }" +
      // 深溝→木色→脊上受光；大塊深淺；青苔：根部多、往上漸少，長在溝邊與朝上的面
      "\nvec3 tbCol(vec3 p, float h, float up) { float t = tbN(p * vec3(0.15, 0.07, 0.15) + 11.0), m = tbN(p * vec3(0.34, 0.12, 0.34) + 23.0) * 0.7 + tbN(p * vec3(1.3, 0.5, 1.3) + 41.0) * 0.3; vec3 k = mix(vec3(" + COL.deep + "), vec3(" + COL.mid + "), smoothstep(0.08, 0.55, h)); k = mix(k, vec3(" + COL.light + "), smoothstep(0.50, 0.98, h) * (0.55 + 0.45 * t)); k *= 0.84 + 0.34 * t;" +
      "\n float am = mix(0.80, 0.30, smoothstep(4.0, 40.0, p.y)) * mix(1.0, 0.45, smoothstep(70.0, 96.0, p.y)); m = smoothstep(0.62 - 0.22 * am - 0.22 * up, 0.80 - 0.12 * am, m) * am; return mix(k, vec3(" + COL.moss + ") * (0.42 + 0.95 * h), m); }" +
      "\nuniform float uTN;\nvec3 tbNt(vec3 p, float up, float h) { float r = length(p.xz), fall = exp(-max(0.0, 72.0 - p.y) / 15.0), pool = 0.09 * up * (1.0 - smoothstep(24.0, 78.0, r)) * step(-4.0, p.y); return uTN * (vec3(" + NIGHT.moon + ") * (0.70 + 0.55 * up) + vec3(" + NIGHT.warm + ") * max(fall * (0.45 + 0.55 * h), pool)); }";
    return { fn: fn,
      H: function (q, fw) { return "tbBk(" + q + ", " + fw + ")"; }, C: function (p, h, up) { return "tbCol(" + p + ", " + h + ", " + up + ")"; },
      N: function (p, up, h) { return "tbNt(" + p + ", " + up + ", " + h + ")"; },
      // 由高低差推法線（遠處淡出）
      bump: function (h, wt) { return "\nif (" + wt + " > 0.01) { vec3 tX = dFdx(-vViewPosition), tY = dFdy(-vViewPosition), t1 = cross(tY, normal), t2 = cross(normal, tX); float tD = dot(tX, t1), tk = 0.26 * " + wt + " * (1.0 - 0.75 * smoothstep(20.0, 120.0, length(vViewPosition))); vec2 tg = clamp(vec2(dFdx(" + h + "), dFdy(" + h + ")) * tk, -0.07, 0.07); normal = normalize(abs(tD) * normal - sign(tD) * (tg.x * t1 + tg.y * t2)); }"; } };
  };
})(window);
