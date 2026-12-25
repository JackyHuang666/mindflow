/*!
 * FishModels — 魚的 3D 模型（全部由程式建模，依資料產生；釣魚展示、背包圖示共用）
 *   MFChar.FishModels.build(THREE, spec) → { group, tail }
 * 座標：頭朝 +Y、背朝 −Z、左右 ±X，全長約 1（釣起時頭上尾下掛著）。spec 用「側面圖」的座標：[前後, 上下]，前＝＋、上＝＋。
 *   body：h 背高、b 腹高、w 半寬、pk 最高處（0 尾～1 頭）、nose 嘴的圓鈍、ped 尾柄粗細；bend 讓脊椎彎曲（弧度，正＝頭尾往上翹）、wave 蛇形
 *   col：[背, 側, 腹]；pat：花紋；tail／fins／pair：鰭；ex：燈籠、星環、觸鬚等配件；glow：自發光
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, PI = Math.PI;
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function es(x) { x = c01(x); return x * x * (3 - 2 * x); }
  function rnd(n) { var s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); }

  /* ---- 尾鰭、背鰭等外形：[前後, 上下]，以接點為 0 ---- */
  var TAIL = {
    fork: function (L, S) { return [[0.02, 0.03], [-L * 0.4, S * 0.55], [-L, S], [-L * 0.72, S * 0.35], [-L * 0.55, 0], [-L * 0.72, -S * 0.35], [-L, -S], [-L * 0.4, -S * 0.55], [0.02, -0.03]]; },
    round: function (L, S) { return [[0.02, 0.03], [-L * 0.45, S * 0.85], [-L * 0.85, S * 0.75], [-L, 0], [-L * 0.85, -S * 0.75], [-L * 0.45, -S * 0.85], [0.02, -0.03]]; },
    cut: function (L, S) { return [[0.02, 0.03], [-L * 0.5, S * 0.7], [-L, S], [-L * 0.88, 0], [-L, -S], [-L * 0.5, -S * 0.7], [0.02, -0.03]]; },
    lyre: function (L, S) { return [[0.02, 0.03], [-L * 0.35, S * 0.6], [-L * 1.25, S * 1.15], [-L * 0.62, S * 0.42], [-L * 0.45, 0], [-L * 0.62, -S * 0.42], [-L * 1.25, -S * 1.15], [-L * 0.35, -S * 0.6], [0.02, -0.03]]; },
    moon: function (L, S) { return [[0.02, 0.03], [-L * 0.3, S * 0.35], [-L * 0.95, S * 1.1], [-L * 0.62, S * 0.5], [-L * 0.5, 0], [-L * 0.62, -S * 0.5], [-L * 0.95, -S * 1.1], [-L * 0.3, -S * 0.35], [0.02, -0.03]]; },
    veil: function (L, S) { return [[0.02, 0.04], [-L * 0.25, S * 0.8], [-L * 0.7, S * 1.05], [-L * 1.05, S * 0.72], [-L * 0.92, S * 0.38], [-L * 1.15, S * 0.05], [-L * 0.95, -S * 0.35], [-L * 1.1, -S * 0.75], [-L * 0.7, -S * 1.1], [-L * 0.25, -S * 0.8], [0.02, -0.04]]; }
  };
  /* 楓葉外形：o 葉柄位置、R 大小、rot 朝向（弧度） */
  function maple(o, R, rot) {
    var K = [[-172, 0.16], [-140, 0.62], [-126, 0.3], [-112, 0.42], [-78, 0.98], [-66, 0.6], [-52, 0.74], [-36, 0.48], [-14, 0.8], [0, 1.18], [14, 0.8], [36, 0.48], [52, 0.74], [66, 0.6], [78, 0.98], [112, 0.42], [126, 0.3], [140, 0.62], [172, 0.16]], c = [o[0] + Math.cos(rot) * R * 0.3, o[1] + Math.sin(rot) * R * 0.3];
    var z = K.map(function (k) { var a = k[0] * PI / 180 + rot; return [c[0] + Math.cos(a) * k[1] * R * 0.8, c[1] + Math.sin(a) * k[1] * R * 0.8]; }); z.sharp = true; z.o = o; return z;
  }
  function star(n, R, r, rot) { var o = []; for (var i = 0; i < n * 2; i++) { var a = (rot || 0) + i * PI / n, q = i % 2 ? r : R; o.push([Math.cos(a) * q, Math.sin(a) * q]); } return o; }

  function build(T, S) {
    var B = S.body, G = new T.Group(), tail = new T.Group(), col = function (h) { return new T.Color(h).convertSRGBToLinear(); }, tmp = new T.Color(), A0 = -0.36, A1 = 0.5;
    var mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: S.rough == null ? 0.38 : S.rough, metalness: S.metal || 0.05, side: T.DoubleSide });
    if (S.glow) { mat.emissive = col(S.glow[0]); mat.emissiveIntensity = S.glow[1]; }
    /* 脊椎：前後座標 a → 位置與方向 */
    function spine(a) {
      var u = (a - A0) / (A1 - A0), x = a, y = 0, g = 0;
      if (B.bend) { var R = (A1 - A0) / B.bend, t = (u - 0.5) * B.bend; x = 0.07 + Math.sin(t) * R; y = R - Math.cos(t) * R; g = t; if (B.bend > 5) y -= R; }
      if (B.wave) { y += Math.sin(u * B.wave[1]) * B.wave[0]; g += Math.atan(Math.cos(u * B.wave[1]) * B.wave[0] * B.wave[1] / (A1 - A0)); }
      return [x, y, g];
    }
    function P(a, up, s) { var q = spine(a); return [s || 0, q[0] - Math.sin(q[2]) * up, -(q[1] + Math.cos(q[2]) * up)]; }
    /* 身體輪廓 */
    function gk(u) { var pk = B.pk == null ? 0.58 : B.pk, ped = B.ped == null ? 0.25 : B.ped, ns = B.nose == null ? 0.1 : B.nose; return u < pk ? ped + (1 - ped) * Math.pow(es(u / pk), B.sharp || 0.9) : ns + (1 - ns) * Math.sqrt(Math.max(0, 1 - Math.pow((u - pk) / (1 - pk), 2))); }
    var pats = S.pat || [], cb = col(S.col[0]), cs = col(S.col[1]), cl = col(S.col[2]); pats.forEach(function (p) { p.c = col(p[1]); });
    function paint(u, v, sd) {                             // u 尾→頭、v 腹 −1→背 1
      tmp.copy(cs); if (v > 0) tmp.lerp(cb, es((v - 0.15) / 0.6)); else tmp.lerp(cl, es((-v - 0.05) / 0.55));
      pats.forEach(function (p) {
        var k = 0, n, i;
        if (p[0] === "bars") { n = p[2]; k = es((Math.cos(u * n * PI * 2 + (p[4] || 0) + v * (p[5] || 0)) - (p[3] || 0.3)) * 4) * (u > 0.08 && u < 0.84 ? 1 : 0); }
        else if (p[0] === "line") k = es(1 - Math.abs(v - (p[2] || 0)) / (p[3] || 0.12)) * (u < 0.92 ? 1 : 0);
        else if (p[0] === "ovals") { n = p[2]; var f = (u * n) % 1 - 0.5; k = u > 0.06 && u < 0.86 ? es((1 - (f * f / 0.09 + (v - 0.02) * (v - 0.02) / 0.09)) * 3) : 0; }
        else if (p[0] === "spots") { n = p[2]; for (i = 0; i < n; i++) { var du = (u - (0.06 + 0.84 * rnd(i + (p[5] || 0)))) * 1.0, dv = (v - (p[4] == null ? -0.8 : p[4]) - (1 - (p[4] == null ? -0.8 : p[4])) * rnd(i + 50 + (p[5] || 0))) * (B.h + B.b) * 0.75, q = (p[3] || 0.03) * (0.6 + 0.8 * rnd(i + 90)); k = Math.max(k, es((1 - Math.hypot(du, dv + (sd > 0 ? 0 : 0.02)) / q) * 2.4)); } }
        else if (p[0] === "patch") k = es((Math.sin(u * p[2] + 1) * Math.cos(v * 2.2 + u * 5 + (p[4] || 0)) - (p[3] || 0.1)) * 6);
        else if (p[0] === "head") k = es((u - (p[2] || 0.75)) * 12);
        else if (p[0] === "rear") k = es(((p[2] || 0.4) - u) * 4);
        else if (p[0] === "scale") k = (0.5 + 0.5 * Math.sin(u * (p[2] || 60)) * Math.sin(v * 9 + (Math.floor(u * (p[2] || 60) / PI) % 2) * PI / 2)) * (p[3] || 0.25) * (u < 0.78 ? 1 : 0);
        if (k > 0) tmp.lerp(p.c, c01(k) * (p[6] || 1));
      }); return tmp;
    }
    function mesh(pos, cl2, idx, parent, m) { var g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new T.Float32BufferAttribute(cl2, 3)); g.setIndex(idx); g.computeVertexNormals(); var o = new T.Mesh(g, m || mat); (parent || G).add(o); return o; }
    function wid(a, up) { var u = (a - A0) / (A1 - A0), g = gk(c01(u)), H = (up > 0 ? B.h : B.b) * g; return B.w * gw(c01(u)) * Math.sqrt(Math.max(0, 1 - Math.pow(up / Math.max(1e-3, H), 2))); }
    function gw(u) { var g = gk(u); return B.ped && u < 0.3 ? g * (0.55 + 0.45 * es(u / 0.3)) : g; }
    if (S.kind !== "star") {
      var fine = pats.some(function (p) { return p[0] === "spots" || p[0] === "patch"; }), NU = fine ? 110 : 64, NV = fine ? 64 : 36, p1 = [], c1 = [], i1 = [], i, j;
      for (i = 0; i <= NU; i++) { var u = i / NU, a = A0 + (A1 - A0) * u, g = gk(u), gx = gw(u); for (j = 0; j <= NV; j++) { var t = j / NV * PI * 2, cv = Math.cos(t), sv = Math.sin(t), q = P(a, (cv > 0 ? B.h : B.b) * g * cv, B.w * gx * sv); p1.push(q[0], q[1], q[2]); paint(u, cv, sv).toArray(c1, c1.length); if (i < NU && j < NV) { var k = i * (NV + 1) + j; i1.push(k, k + NV + 1, k + 1, k + 1, k + NV + 1, k + NV + 2); } } }
      [0, NU].forEach(function (e) { var a = e ? A1 : A0, n = p1.length / 3, q = P(a + (e ? 0.012 : -0.005), 0, 0); p1.push(q[0], q[1], q[2]); paint(e ? 1 : 0, 0, 0).toArray(c1, c1.length); for (var j = 0; j < NV; j++) { var b = e * (NV + 1) + j; e ? i1.push(b, n, b + 1) : i1.push(b, b + 1, n); } });
      mesh(p1, c1, i1);
    } else {                                               // 星形身體：鼓起來的星星
      var pts = [], R0 = B.h, N2 = 90, p2 = [], c2 = [], i2 = [], RR = 7; for (i = 0; i < N2; i++) { var an = i / N2 * PI * 2, m5 = Math.abs(((an / (PI * 2 / 5)) % 1) - 0.5) * 2; pts.push([an + PI / 2, R0 * (0.5 + 0.5 * Math.pow(m5, 1.6))]); }
      [-1, 1].forEach(function (sd) { var b0 = p2.length / 3; p2.push(sd * B.w, 0.05, 0); cs.toArray(c2, c2.length); for (var r = 1; r <= RR; r++) for (var i = 0; i < N2; i++) { var f = r / RR, rr = pts[i][1] * f, th = pts[i][0]; p2.push(sd * B.w * Math.pow(1 - f * f, 0.6), 0.05 + Math.cos(th) * rr, -Math.sin(th) * rr); tmp.copy(cs).lerp(cb, es(f * f)); tmp.toArray(c2, c2.length); var n = (i + 1) % N2; if (r === 1) i2.push(b0, b0 + 1 + i, b0 + 1 + n); if (r < RR) { var x = b0 + 1 + (r - 1) * N2; i2.push(x + i, x + N2 + i, x + n, x + n, x + N2 + i, x + N2 + n); } } });
      mesh(p2, c2, i2);
    }
    /* 鰭：側面圖上的外形；sharp＝不修圓 */
    function outline(pts, sharp) { if (sharp) return pts; var cv = new T.CatmullRomCurve3(pts.map(function (q) { return new T.Vector3(q[0], q[1], 0); }), true, "catmullrom", 0.45); return cv.getPoints(pts.length * 5).slice(0, -1).map(function (q) { return [q.x, q.y]; }); }
    function sheet(pts, map, c0, c1x, parent, sharp, org) {
      var o = outline(pts, sharp), v2 = o.map(function (q) { return new T.Vector2(q[0], q[1]); }), tri = T.ShapeUtils.triangulateShape(v2, []), pos = [], cc = [], idx = [], mx = 0, C0 = col(c0), C1 = col(c1x == null ? c0 : c1x), or = org || [0, 0]; o.forEach(function (q) { mx = Math.max(mx, Math.hypot(q[0] - or[0], q[1] - or[1])); });
      // 細分一次讓漸層平滑
      tri.forEach(function (t) { var V = t.map(function (i) { return o[i]; }), M = [[0, 1], [1, 2], [2, 0]].map(function (e) { return [(V[e[0]][0] + V[e[1]][0]) / 2, (V[e[0]][1] + V[e[1]][1]) / 2]; }); [[V[0], M[0], M[2]], [M[0], V[1], M[1]], [M[2], M[1], V[2]], [M[0], M[1], M[2]]].forEach(function (f) { f.forEach(function (q) { var d = map(q[0], q[1]); pos.push(d[0], d[1], d[2]); var dd = Math.hypot(q[0] - or[0], q[1] - or[1]) / mx, rib = 0.94 + 0.06 * Math.sin(Math.atan2(q[1] - or[1], q[0] - or[0]) * 26); tmp.copy(C0).lerp(C1, es(dd * 1.1)).multiplyScalar(rib); tmp.toArray(cc, cc.length); idx.push(idx.length); }); }); });
      return mesh(pos, cc, idx, parent);
    }
    var fc = S.fin || [S.col[0], S.col[1]];
    {                                                      // 尾鰭 [類型, 長, 高, 根色, 尖色]；沒填＝只放配件（楓葉、雪花）
      var ta = spine(A0 + 0.015), tg = tail; tg.position.set(0, ta[0] + (S.tailAt || 0), -ta[1]); tg.rotation.x = -ta[2]; G.add(tg); var tw = S.tail ? S.tail[5] || 1 : 0;
      for (var k0 = 0; k0 < tw; k0++) (function (k0) { sheet(TAIL[S.tail[0]](S.tail[1], S.tail[2]), function (x, y) { return tw > 1 ? [(k0 ? -1 : 1) * Math.abs(x) * 0.42, x, -y] : [Math.sin(-x * 9) * 0.012, x, -y]; }, S.tail[3] == null ? fc[0] : S.tail[3], S.tail[4] == null ? fc[1] : S.tail[4], tg); })(k0);
    }
    (S.fins || []).forEach(function (f) { var o = f[0]; sheet(f, function (a, up) { return P(a, up, 0); }, f.c ? f.c[0] : fc[0], f.c ? f.c[1] : fc[1], G, f.sharp, f.o || [o[0], o[1]]); });
    (S.pair || []).forEach(function (f) { [-1, 1].forEach(function (sd) { var A = f.at, th = f.tilt == null ? 0.7 : f.tilt, w0 = wid(A[0], A[1]) * 0.9; sheet(f.p, function (da, d) { return P(A[0] + da, A[1] - d * Math.sin(th), sd * (w0 + d * Math.cos(th))); }, f.c ? f.c[0] : fc[0], f.c ? f.c[1] : fc[1], G, f.sharp); }); });
    /* 眼睛 */
    var ey = S.eye || [0.36, 0.035, 0.03], em = function (h, r) { return new T.MeshStandardMaterial({ color: col(h), roughness: r }); }, white = em(S.iris || 0xfdf6e0, 0.35), black = em(0x14181d, 0.12), hi = new T.MeshBasicMaterial({ color: 0xffffff });
    [-1, 1].forEach(function (sd) { var x = S.kind === "star" ? B.w * 0.8 : wid(ey[0], ey[1]), q = P(ey[0], ey[1], sd * x), r = ey[2], e = new T.Group(); e.position.set(q[0], q[1], q[2]); var a = new T.Mesh(new T.SphereGeometry(r, 16, 12), white), b = new T.Mesh(new T.SphereGeometry(r * 0.72, 14, 10), black), c = new T.Mesh(new T.SphereGeometry(r * 0.22, 8, 6), hi); a.scale.x = 0.55; b.position.x = sd * r * 0.3; b.scale.x = 0.55; c.position.set(sd * r * 0.68, r * 0.24, -r * 0.3); e.add(a, b, c); G.add(e); });
    /* 配件 */
    function tube(pts, r0, r1, c, parent) { var cv = new T.CatmullRomCurve3(pts.map(function (q) { return new T.Vector3(q[0], q[1], q[2]); })), g = new T.TubeGeometry(cv, 18, 1, 6, false), p = g.attributes.position, n = 7, v = new T.Vector3(); for (var i = 0; i <= 18; i++) { var o = cv.getPointAt(i / 18), rr = r0 + (r1 - r0) * i / 18; for (var j = 0; j < n; j++) { var k = i * n + j; v.fromBufferAttribute(p, k).sub(o).multiplyScalar(rr).add(o); p.setXYZ(k, v.x, v.y, v.z); } } g.computeVertexNormals(); var m = new T.Mesh(g, em(c, 0.4)); (parent || G).add(m); return m; }
    function glowM(c, k) { var m = new T.MeshStandardMaterial({ color: col(c), roughness: 0.3, emissive: col(c), emissiveIntensity: (k == null ? 0.8 : k) * 0.45 }); m.side = T.DoubleSide; return m; }
    function starMesh(R, c, k) { var sh = new T.Shape(star(5, R, R * 0.45, PI / 2).map(function (q) { return new T.Vector2(q[0], q[1]); })), g = new T.ExtrudeGeometry(sh, { depth: R * 0.22, bevelEnabled: true, bevelThickness: R * 0.12, bevelSize: R * 0.1, bevelSegments: 2 }); g.translate(0, 0, -R * 0.11); g.rotateY(PI / 2); g.rotateX(-PI / 2); return new T.Mesh(g, glowM(c, k)); }
    (S.ex || []).forEach(function (e) {
      var q, m, sd;
      if (e[0] === "barbel") [-1, 1].forEach(function (s) { for (var n = 0; n < e[1]; n++) { var L = e[2] * (1 - n * 0.3), a = 0.47 - n * 0.03, w0 = wid(a, -0.01); tube([P(a, -0.015, s * w0), P(a + L * 0.3, -0.03 - n * 0.02, s * (w0 + L * 0.35)), P(a + L * 0.1, -0.09 - n * 0.02, s * (w0 + L * 0.7))], 0.007, 0.002, e[3]); } });
      if (e[0] === "lure") { tube([P(0.3, B.h * 0.75, 0), P(0.38, B.h + 0.16, 0), P(0.56, B.h + 0.17, 0), P(0.63, B.h + 0.06, 0)], 0.009, 0.005, e[2]); m = starMesh(e[1], e[3], 1); q = P(0.63, B.h + 0.03, 0); m.position.set(q[0], q[1], q[2]); G.add(m); }
      if (e[0] === "ring") { m = new T.Mesh(new T.RingGeometry(e[1], e[2], 64), new T.MeshStandardMaterial({ color: col(e[3]), side: T.DoubleSide, roughness: 0.4, transparent: true, opacity: 0.9, emissive: col(e[3]), emissiveIntensity: 0.35 })); m.position.y = 0.09; m.rotation.set(0.32, 0.1, 0); m.scale.set(1, 1, 1); G.add(m); m.rotation.order = "YXZ"; }
      if (e[0] === "star") { m = starMesh(e[3], e[4], e[5]); q = P(e[1], e[2], e[6] || 0); m.position.set(q[0], q[1], q[2]); G.add(m); if (e[6]) { m = m.clone(); m.position.x *= -1; G.add(m); } }
      if (e[0] === "tailstar") { m = starMesh(e[2], e[3], 0.9); m.position.set(0, e[1], 0); tail.add(m); }
      if (e[0] === "maple") sheet(maple([0.03, 0], e[1], PI), function (x, y) { return [Math.sin(-x * 9) * 0.012, x, -y]; }, e[2], e[3], tail, true, [0.03, 0]);
      if (e[0] === "ribbon") [-1, 1].forEach(function (s) {                                  // 彩帶：左右各一條，往後飄
        var pp = [], pc = [], pi = [], N = 40, c0 = col(s < 0 ? e[2] : e[3]), c1 = col(e[4]); for (var i = 0; i <= N; i++) { var t = i / N, a = e[1][0] - t * e[1][1], up = e[1][2] + Math.sin(t * 7 + (s > 0 ? 0.9 : 0)) * 0.09 * (0.4 + t) + Math.sin(t * PI) * 0.08, sx = s * (0.05 + t * 0.12 + Math.sin(t * 5) * 0.03), wd = 0.028 * (1 - t * 0.55); for (var k = -1; k < 2; k += 2) { var q = P(a, up + k * wd, sx + k * 0.012); pp.push(q[0], q[1], q[2]); tmp.copy(c0).lerp(c1, es(t)).toArray(pc, pc.length); } if (i < N) { var b = i * 2; pi.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); } } mesh(pp, pc, pi); });
      if (e[0] === "snow") { var sg = new T.Group(), R = e[3], bar = function (L, x, y, r) { var o = new T.Mesh(new T.BoxGeometry(R * 0.12, L, R * 0.1), sm); o.position.set(0, x, y); o.rotation.x = r; sg.add(o); }, sm = glowM(e[4], 0.5); for (n = 0; n < 6; n++) { var th2 = n * PI / 3, d = [Math.cos(th2), Math.sin(th2)]; bar(R, d[0] * R / 2, d[1] * R / 2, th2); [0.55, 0.8].forEach(function (f) { [-1, 1].forEach(function (k) { var t3 = th2 + k * PI / 3, l = R * (f > 0.6 ? 0.24 : 0.36); bar(l, d[0] * R * f + Math.cos(t3) * l / 2, d[1] * R * f + Math.sin(t3) * l / 2, t3); }); }); } sg.position.set(0, e[1], -e[2]); (e[5] ? tail : G).add(sg); }
      if (e[0] === "whip") tube([[0, 0.02, 0], [0, -e[1] * 0.4, e[1] * 0.08], [0, -e[1] * 0.7, -e[1] * 0.06], [0, -e[1], 0.02]], e[2], 0.004, e[3], tail);
      if (e[0] === "ear") [-1, 1].forEach(function (s) { sheet([[0, -0.03], [-0.04, 0.12], [-0.13, 0.27], [-0.09, 0.3], [0.0, 0.2], [0.05, 0.02]], function (a, d) { return P(0.3 + a, B.h * 0.8 + d, s * (0.05 + d * 0.28)); }, e[1], e[2], G); });
      if (e[0] === "puff") { m = new T.Mesh(new T.IcosahedronGeometry(e[1], 2), em(e[2], 0.95)); m.position.y = -e[1] * 0.6; tail.add(m); }
      if (e[0] === "ribs") for (var n = 0; n < e[1]; n++) { var a = -0.2 + n * 0.56 / (e[1] - 1), u = (a - A0) / (A1 - A0), gg = gk(u); m = new T.Mesh(new T.TorusGeometry(1, 0.012 / Math.max(0.05, B.h * gg), 6, 40), glowM(e[2], 0.25)); m.rotation.x = PI / 2; m.scale.set(B.w * gw(u) * 1.01, B.h * gg * 1.01, B.h * gg); q = P(a, 0, 0); m.position.set(q[0], q[1], q[2]); G.add(m); }
      if (e[0] === "tassel") for (n = 0; n < e[1]; n++) { sd = (n / (e[1] - 1) - 0.5) * 0.16; tube([[sd * 0.5, 0, sd], [sd, -e[2] * 0.5, sd * 1.4 + Math.sin(n) * 0.02], [sd * 1.2, -e[2] * (0.8 + 0.2 * rnd(n)), sd * 1.7]], 0.009, 0.004, e[3], tail); }
      if (e[0] === "spikes") for (n = 0; n < e[1]; n++) { var th = rnd(n) * PI * 2, uu = 0.12 + 0.66 * ((n * 0.618) % 1), aa = A0 + (A1 - A0) * uu, g9 = gk(uu), up = Math.cos(th), sx = Math.sin(th), H9 = (up > 0 ? B.h : B.b) * g9; if (Math.abs(up) > 0.999) continue; m = new T.Mesh(new T.ConeGeometry(0.013, e[2], 6), glowM(e[3], 0.5)); q = P(aa, H9 * up, B.w * gw(uu) * sx); m.position.set(q[0], q[1], q[2]); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(sx, 0, -up).normalize()); m.translateY(e[2] * 0.4); G.add(m); }
      if (e[0] === "sword") { m = new T.Mesh(new T.ConeGeometry(e[2], e[1], 10), glowM(e[3], 0.4)); q = P(A1, 0.0, 0); m.position.set(0, q[1] + e[1] * 0.46, q[2]); m.scale.x = 0.55; G.add(m); }
      if (e[0] === "gem") { m = new T.Mesh(new T.OctahedronGeometry(e[3], 0), glowM(e[4], 0.7)); q = P(e[1], e[2], 0); m.position.set(q[0], q[1], q[2]); m.scale.y = 1.5; G.add(m); }
    });
    G.traverse(function (m) { if (m.isMesh) { m.castShadow = true; m.frustumCulled = false; } });
    return { group: G, tail: tail };
  }
  NS.FishModels = { build: build, star: star, maple: maple };
})(window);
