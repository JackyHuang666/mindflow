/*!
 * world-trail — 養生村後山登山步道（2026-12-28，只有 GM）：雲嶺梯田第 8 層石階西側 → 繞山約一圈半 → 山頂觀景台與涼亭
 *   路線與支撐是離線量山的模型算好的（world/scenes/backhill_trail.json）：每 0.5 公尺一站
 *     rows：[x, z, 高, 外側方向 x, 外側方向 z, 外側寬, 基座外緣, 基座底, 內側底, 內側要不要欄杆]；braces：斜撐的頭與腳；top：山頂平台；rest：休息台站號
 *   靠近 150 公尺才建立外觀、180 公尺外釋放；碰撞是一張 0.4 公尺的格子（約 0.15 MB），GM 進地圖就有。座標：山中心為原點，高度從梯田第 1 層算起。
 */
(function (w) {
  "use strict";
  var MW = w.MFWorld, d = w.document; if (!MW || new URLSearchParams(location.search).get("gm") !== "1") return;
  var PI = Math.PI, C = Math.cos, S = Math.sin, IN = 1.15, W, T, q, D, R, n, G = null, A = MW.trail = {}, PAV = 2.75;
  var at = function (i, k, y) { return [R[i][0] + R[i][3] * k, y, R[i][1] + R[i][4] * k]; };

  /** 碰撞：步道與山頂平台的地面高度、外圍 0.8 公尺擋住；山坡原本的格子在步道底下讓開 */
  function physics() {
    var ph = W.phys, cell = 0.4, half = 36, m = Math.round(half * 2 / cell), hts = new Float32Array(m * m).fill(NaN), ring = new Uint8Array(m * m), bits = new Uint8Array(Math.ceil(m * m / 8)), i, a, b, k, P = D.top;
    var old = ph.grids.filter(function (g) { return g.tag === "backHill"; })[0], cap = {}, clr = {};
    var hill = function (x, z, y, off, wo) {      // 山坡格子：步道範圍不擋；比步道高的（格子較粗，會估得太高）壓到步道下面
      var j = ph.gridCell(old, q.x + x, q.z + z); if (j < 0) return; if (off < 0.95) clr[j] = 1; if (old.hts[j] > y + 0.05) cap[j] = Math.min(cap[j] == null ? 1e9 : cap[j], y - 0.6);
    };
    for (i = 0; i < n - 1; i++) for (a = 0; a < 10; a++) { var t = a / 10, r0 = R[i], r1 = R[i + 1], x = r0[0] + (r1[0] - r0[0]) * t, z = r0[1] + (r1[1] - r0[1]) * t, y = r0[2] + (r1[2] - r0[2]) * t, wo = r0[5] + (r1[5] - r0[5]) * t;
      for (k = -IN - 1.7; k <= wo + 1.7; k += 0.12) { var X = x + r0[3] * k, Z = z + r0[4] * k, j = Math.floor((Z + half) / cell) * m + Math.floor((X + half) / cell), off = Math.max(-IN - k, k - wo); if (off <= 0) hts[j] = y; hill(X, Z, y + q.y, off, wo); } }
    for (j = 0; j < m * m; j++) { X = (j % m + 0.5) * cell - half - P.x; Z = (Math.floor(j / m) + 0.5) * cell - half - P.z; var e = Math.hypot(X, Z); if (e < P.r) hts[j] = P.y; }
    var tx = R[4][0] - R[0][0], tz = R[4][1] - R[0][1]; for (j = 0; j < m * m; j++) if (hts[j] === hts[j]) for (a = -2; a <= 2; a++) for (k = -2; k <= 2; k++) { var c = j + a * m + k; if (hts[c] === hts[c]) continue; X = (c % m + 0.5) * cell - half - R[0][0]; Z = (Math.floor(c / m) + 0.5) * cell - half - R[0][1]; if (X * tx + Z * tz > 0 || Math.hypot(X, Z) > 6) ring[c] = 1; }      // 四周兩格擋住，只留起點的入口
    for (X = -P.r - 1.8; X <= P.r + 1.8; X += 0.3) for (Z = -P.r - 1.8; Z <= P.r + 1.8; Z += 0.3) { e = Math.hypot(X, Z); if (e < P.r + 1.7) hill(P.x + X, P.z + Z, P.y + q.y, e - P.r); }
    for (j = 0; j < m * m; j++) { if (hts[j] === hts[j]) hts[j] += q.y; else if (ring[j]) bits[j >> 3] |= 1 << (j & 7); }
    for (j in clr) old.bits[j >> 3] &= ~(1 << (j & 7)); for (j in cap) old.hts[j] = cap[j];
    ph.addGridObstacle({ x: q.x, z: q.z, rot: 0, n: m, cell: cell, half: half, bits: bits, hts: hts, floor: q.y, base: q.y, top: q.y + P.y + 3, tag: "trail", camFree: true, solidEdge: true });
    var H = D.hill, hb = Uint8Array.from(atob(H.b), function (c) { return c.charCodeAt(0); }); H.b = null;      // 鏡頭不鑽進岩壁：山的高度圖（0.5 公尺一格）；步道上方照常
    (ph.camWalls || (ph.camWalls = [])).push(function (x, y, z) { x -= q.x; z -= q.z; y -= q.y; var a = Math.floor((x + H.half) / H.cell), b = Math.floor((z + H.half) / H.cell); if (a < 0 || b < 0 || a >= H.n || b >= H.n || y < 2) return false; if (y > hb[b * H.n + a] * H.step - 0.1) return false; var j = Math.floor((z + half) / cell) * m + Math.floor((x + half) / cell), h = hts[j]; return !(h === h && y > h - q.y - 0.1); });
    for (i = 0; i < 6; i++) { a = i * PI / 3 + PI / 6; ph.addCircleObstacle(q.x + P.x + C(a) * PAV, q.z + P.z + S(a) * PAV, 0.28, q.y + P.y - 0.2, q.y + P.y + 3); }
  }

  /** 收集三角形：[位置, 貼圖座標]；最後一種材質合成一個 mesh */
  function bag() { return { p: [], u: [] }; }
  function quad(B, a, b, c, e, uv) { [a, b, c, a, c, e].forEach(function (v) { B.p.push(v[0], v[1], v[2]); }); [0, 1, 2, 0, 2, 3].forEach(function (i) { B.u.push(uv[i][0], uv[i][1]); }); }
  function geoIn(B, g, s) { var h = g.index ? g.toNonIndexed() : g, p = h.attributes.position, u = h.attributes.uv, i; for (i = 0; i < p.count; i++) { B.p.push(p.getX(i), p.getY(i), p.getZ(i)); B.u.push(u ? u.getX(i) * (s || 1) : 0, u ? u.getY(i) * (s || 1) : 0); } if (h !== g) h.dispose(); g.dispose(); }
  function bar(B, a, b, r, sq) {      // 兩點之間的木料：圓木或方木
    var A0 = new T.Vector3(a[0], a[1], a[2]), B0 = new T.Vector3(b[0], b[1], b[2]), L = A0.distanceTo(B0); if (L < 0.02) return; var g = sq ? new T.BoxGeometry(r * 2, L, r * 2) : new T.CylinderGeometry(r * 0.92, r, L, 8, 1, true);
    var u = g.attributes.uv, i; for (i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * r * 3, u.getY(i) * L * 0.5);
    g.applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), B0.clone().sub(A0).normalize()))); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); geoIn(B, g);
  }
  function mesh(B, m, cast) { var g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(B.p, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(B.u, 2)); g.computeVertexNormals(); g.computeBoundingSphere(); var o = new T.Mesh(g, m); o.castShadow = !!cast; o.receiveShadow = true; G.add(o); return o; }

  function build() {
    var M = W.ctx.mats, own = [], my = function (o) { var m = new T.MeshStandardMaterial(o); own.push(m); return m; }, lin = function (h) { return new T.Color(h).convertSRGBToLinear(); }, i, j, k, a, P = D.top;
    G = new T.Group(); G.name = "Trail"; G.position.set(q.x, q.y, q.z); W.scene.add(G);
    var pave = bag(), wall = bag(), cap = bag(), wood = bag(), roof = bag(), TH = 0.5, RS = 0.17;
    // ── 踏階：每升高 17 公分一階，平的地方是石板路 ──
    var br = []; for (i = 0; i < n - 1; i++) { var y0 = R[i][2], y1 = R[i + 1][2], cs = [0]; if (y1 - y0 > 0.02) for (k = Math.ceil(y0 / RS + 1e-6); k * RS < y1; k++) cs.push((k * RS - y0) / (y1 - y0)); for (j = 0; j < cs.length; j++) { var t0 = cs[j], t1 = j + 1 < cs.length ? cs[j + 1] : 1; if (t1 - t0 < 1e-3) continue; var ym = y0 + (y1 - y0) * (t0 + t1) / 2; br.push([i, t0, t1, y1 - y0 > 0.02 ? (Math.floor(ym / RS) + 0.5) * RS : y0]); } }
    var pt = function (i, t, side, y) { var a = R[i], b = R[i + 1], o = side ? a[5] + (b[5] - a[5]) * t : -IN, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, ux = a[3] + (b[3] - a[3]) * t, uz = a[4] + (b[4] - a[4]) * t; return [x + ux * o, y, z + uz * o]; };
    br.forEach(function (s, h) { if (s[0] < 5) s[3] = Math.max(s[3], 0.12 + s[0] * 0.002); }); br.forEach(function (s, h) { var y = s[3], A0 = pt(s[0], s[1], 0, y), B0 = pt(s[0], s[1], 1, y), A1 = pt(s[0], s[2], 0, y), B1 = pt(s[0], s[2], 1, y), l0 = (s[0] + s[1]) * 0.5 / 2.4, l1 = (s[0] + s[2]) * 0.5 / 2.4, wo = (IN + R[s[0]][5]) / 2.4, dn = function (v, e) { return [v[0], y - e, v[2]]; };
      quad(pave, A0, A1, B1, B0, [[0, l0], [0, l1], [wo, l1], [wo, l0]]);
      quad(cap, B0, dn(B0, TH), dn(B1, TH), B1, [[0, 0], [0, 1], [1, 1], [1, 0]]); quad(cap, A1, dn(A1, TH), dn(A0, TH), A0, [[0, 0], [0, 1], [1, 1], [1, 0]]); quad(cap, dn(A0, TH), dn(A1, TH), dn(B1, TH), dn(B0, TH), [[0, 0], [0, 1], [1, 1], [1, 0]]);
      var nx = br[h + 1]; if (nx && Math.abs(nx[3] - y) > 0.004) quad(cap, [A1[0], Math.max(nx[3], y), A1[2]], [A1[0], Math.min(nx[3], y) - TH, A1[2]], [B1[0], Math.min(nx[3], y) - TH, B1[2]], [B1[0], Math.max(nx[3], y), B1[2]], [[0, 0], [0, 1], [1, 1], [1, 0]]); if (!h) quad(cap, A0, dn(A0, y + 0.1), dn(B0, y + 0.1), B0, [[0, 0], [0, 1], [1, 1], [1, 0]]); });
    // ── 砌石基座：外面、裡面兩道，底都埋進岩石 0.5 公尺以上 ──
    for (i = 0; i < n - 1; i++) { var r = R[i], s = R[i + 1], l = i * 0.5 / 2.4, l2 = l + 0.5 / 2.4; [[6, 7, 1], [-1, 8, 0]].forEach(function (f) { var ka = f[0] < 0 ? -IN + 0.05 : r[f[0]] - 0.03, kb = f[0] < 0 ? -IN + 0.05 : s[f[0]] - 0.03, ya = r[2] - TH + 0.12, yb = s[2] - TH + 0.12, a0 = at(i, ka, ya), a1 = at(i, ka, Math.min(ya, r[f[1]])), b0 = at(i + 1, kb, yb), b1 = at(i + 1, kb, Math.min(yb, s[f[1]])); quad(wall, a0, a1, b1, b0, [[l, a0[1] / 2.4], [l, a1[1] / 2.4], [l2, b1[1] / 2.4], [l2, b0[1] / 2.4]]); }); }
    // ── 懸空的外側：橫梁＋斜撐，腳有石座，插進岩壁 ──
    D.braces.forEach(function (b) { var u = [b[3] - b[0], b[5] - b[2]], L = Math.hypot(u[0], u[1]) || 1; u[0] /= L; u[1] /= L; var st = 0, bd = 1e9; for (var i = 0; i < n; i++) { var e = Math.abs(R[i][2] - 0.5 - b[1]) + Math.hypot(R[i][0] - b[0], R[i][1] - b[2]); if (e < bd) { bd = e; st = i; } }
      bar(wood, at(st, R[st][5] - 0.02, b[1] - 0.08), at(st, Math.max(-IN + 0.1, R[st][6] - 0.5), b[1] - 0.08), 0.1, true); bar(wood, [b[0], b[1] - 0.05, b[2]], [b[3], b[4], b[5]], 0.1);
      var f = new T.BoxGeometry(0.42, 0.42, 0.42), len = Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]), k = Math.max(0, len - 0.3) / len; f.rotateY(Math.atan2(u[0], u[1])); f.translate(b[0] + (b[3] - b[0]) * k, b[1] + (b[4] - b[1]) * k, b[2] + (b[5] - b[2]) * k); geoIn(cap, f); });
    // ── 木欄杆：每 1.5 公尺一根柱子、上下兩根橫桿 ──
    var rail = function (pts) { pts.forEach(function (p, h) { bar(wood, [p[0], p[1] - 0.3, p[2]], [p[0], p[1] + 1.08, p[2]], 0.055, true); var e = pts[h + 1]; if (e) [1.0, 0.55].forEach(function (y, z) { bar(wood, [p[0], p[1] + y, p[2]], [e[0], e[1] + y, e[2]], z ? 0.032 : 0.045); }); }); };
    var line = function (i0, i1, f) { var L = []; for (var i = i0; i < i1; i += 3) L.push(f(i)); L.push(f(i1)); rail(L); };
    line(3, n - 1, function (i) { return at(i, R[i][5] - 0.1, R[i][2]); });
    for (i = 4; i < n; i++) if (R[i][9]) { for (j = i, k = i; j < n && j - k < 5; j++) if (R[j][9]) k = j; if (k - i >= 3) line(i, k, function (i) { return at(i, -IN + 0.1, R[i][2]); }); i = k; }
    // ── 山頂平台：石板、砌石圓座（底埋進岩石）、欄杆留步道出入口 ──
    var NA = 64, en = Math.atan2(R[n - 1][1] - P.z, R[n - 1][0] - P.x), cir = function (a, r, y) { return [P.x + C(a) * r, y, P.z + S(a) * r]; }, bt = function (a) { var f = ((a / (2 * PI)) % 1 + 1) % 1 * 32, i = Math.floor(f); return P.bot[i % 32] + (P.bot[(i + 1) % 32] - P.bot[i % 32]) * (f - i); };
    for (i = 0; i < NA; i++) { var a0 = i / NA * 2 * PI, a1 = (i + 1) / NA * 2 * PI, y = P.y, u4 = [[0, 0], [0, 1], [1, 1], [1, 0]], xz = function (v) { return [v[0] / 2.4, v[2] / 2.4]; };
      [[0, P.r - 0.45, pave], [P.r - 0.45, P.r, cap]].forEach(function (z) { var A0 = cir(a0, z[0], y), A1 = cir(a1, z[0], y), B0 = cir(a0, z[1], y), B1 = cir(a1, z[1], y); quad(z[2], A0, A1, B1, B0, [xz(A0), xz(A1), xz(B1), xz(B0)]); });
      quad(cap, cir(a0, P.r, y), cir(a1, P.r, y), cir(a1, P.r, y - TH), cir(a0, P.r, y - TH), u4); quad(cap, cir(a0, P.r, y - TH), cir(a1, P.r, y - TH), cir(a1, P.r - 0.3, y - TH), cir(a0, P.r - 0.3, y - TH), u4);
      var g0 = a0 * P.r / 2.4, g1 = a1 * P.r / 2.4; quad(wall, cir(a0, P.r - 0.2, y - TH + 0.1), cir(a1, P.r - 0.2, y - TH + 0.1), cir(a1, P.r - 0.2, bt(a1)), cir(a0, P.r - 0.2, bt(a0)), [[g0, y / 2.4], [g1, y / 2.4], [g1, bt(a1) / 2.4], [g0, bt(a0) / 2.4]]); }
    var RL = [], gap = 1.45 / P.r; for (i = 0; i <= 22; i++) RL.push(cir(en + gap + (2 * PI - 2 * gap) * i / 22, P.r - 0.15, P.y)); rail(RL);
    // ── 涼亭：六根柱子立在石座上，梁、斜撐接住屋頂 ──
    var y5 = P.y, col = function (i) { return i * PI / 3 + PI / 6; }; for (i = 0; i < 6; i++) { a = col(i); var b = col(i + 1), c0 = cir(a, PAV, 0), c1 = cir(b, PAV, 0), at2 = function (t, y) { return [c0[0] + (c1[0] - c0[0]) * t, y, c0[2] + (c1[2] - c0[2]) * t]; };
      var f = new T.CylinderGeometry(0.27, 0.33, 0.6, 8); f.translate(c0[0], y5 + 0.05, c0[2]); geoIn(cap, f); bar(wood, [c0[0], y5 + 0.3, c0[2]], [c0[0], y5 + 3.05, c0[2]], 0.15);
      bar(wood, at2(-0.09, y5 + 2.95), at2(1.09, y5 + 2.95), 0.1, true); bar(wood, at2(0, y5 + 2.55), at2(1, y5 + 2.55), 0.055, true); bar(wood, at2(0, y5 + 2.25), at2(0.2, y5 + 2.88), 0.05); bar(wood, at2(1, y5 + 2.25), at2(0.8, y5 + 2.88), 0.05);
      bar(wood, cir(a, 3.85, y5 + 2.93), cir(a, 2.0, y5 + 3.82), 0.075); bar(wood, cir(a, 2.0, y5 + 3.82), cir(a, 0.05, y5 + 5.15), 0.075); bar(wood, cir(a, PAV, y5 + 3.0), cir(a, PAV, y5 + 3.42), 0.12);
      [[3.95, 2.94, 2.0, 3.88], [2.0, 3.88, 0.02, 5.25]].forEach(function (z) { var o0 = cir(a, z[0], y5 + z[1]), o1 = cir(b, z[0], y5 + z[1]), i0 = cir(a, z[2], y5 + z[3]), i1 = cir(b, z[2], y5 + z[3]), rows = 5, h; for (h = 0; h < rows; h++) { var mix = function (p, q, t, y) { return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t + (y || 0), p[2] + (q[2] - p[2]) * t]; }, ta = h / rows, tb = (h + 1) / rows; quad(roof, mix(o0, i0, ta, 0.05), mix(o1, i1, ta, 0.05), mix(o1, i1, tb), mix(o0, i0, tb), u4); quad(roof, mix(o0, i0, ta, 0.05), mix(o0, i0, ta, -0.02), mix(o1, i1, ta, -0.02), mix(o1, i1, ta, 0.05), u4); } });
      var mid = (a + b) / 2, da = Math.abs(Math.atan2(S(mid - en), C(mid - en))); if (da > 0.6 && da < 2.6) { bar(wood, at2(0.12, y5 + 0.46), at2(0.88, y5 + 0.46), 0.05, true); [0.14, 0.24].forEach(function (o) { var k = 1 - o / PAV * 1.1, sc = function (p) { return [P.x + (p[0] - P.x) * k, p[1], P.z + (p[2] - P.z) * k]; }; bar(wood, sc(at2(0.12, y5 + 0.46)), sc(at2(0.88, y5 + 0.46)), 0.05, true); }); [0.22, 0.78].forEach(function (t) { bar(wood, at2(t, y5 - 0.02), at2(t, y5 + 0.44), 0.06, true); }); } }
    f = new T.SphereGeometry(0.2, 12, 8); f.translate(P.x, y5 + 5.4, P.z); geoIn(cap, f); f = new T.CylinderGeometry(0.1, 0.24, 0.25, 10); f.translate(P.x, y5 + 5.22, P.z); geoIn(cap, f);
    // ── 休息台的長椅（面向風景） ──
    D.rest.forEach(function (c) { var o = R[c][5] - 1.15, y = R[c][2]; [-0.2, -0.07, 0.06, 0.19].forEach(function (e) { bar(wood, at(c - 2, o + e, y + 0.45), at(c + 2, o + e, y + 0.45), 0.05, true); }); [-1.5, 1.5].forEach(function (e) { var i = c + Math.round(e); [-0.15, 0.15].forEach(function (z) { bar(wood, at(i, o + z, y - 0.05), at(i, o + z, y + 0.42), 0.05, true); }); }); });
    // ── 路牌：起點、山頂 ──
    var sign = function (t, p, ry, wd) { var cv = d.createElement("canvas"); cv.width = 384; cv.height = 112; var g = cv.getContext("2d"); g.fillStyle = "#7c5c3c"; g.fillRect(0, 0, 384, 112); g.strokeStyle = "#f3dfb4"; g.lineWidth = 5; g.strokeRect(7, 7, 370, 98); g.fillStyle = "#fff7e2"; g.font = "bold " + Math.min(58, 340 / t.length) + "px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(t, 192, 59); var x = new T.CanvasTexture(cv); x.encoding = T.sRGBEncoding; x.anisotropy = 4; var m = new T.Mesh(new T.PlaneGeometry(wd, wd * 0.29), new T.MeshLambertMaterial({ map: x, side: T.DoubleSide })); own.push(m.material); m.position.set(p[0], p[1], p[2]); m.rotation.y = ry; m.translateZ(0.05); G.add(m); };
    var s0 = at(0, R[0][5] + 0.55, R[0][2]), ry = Math.atan2(R[0][3], R[0][4]); [-0.6, 0.6].forEach(function (e) { bar(wood, [s0[0] + C(ry) * e, s0[1] - 0.2, s0[2] - S(ry) * e], [s0[0] + C(ry) * e, s0[1] + 1.55, s0[2] - S(ry) * e], 0.05, true); }); sign("登山步道・往山頂", [s0[0], s0[1] + 1.25, s0[2]], ry, 1.6);
    var ea = en + PI, sm = cir(en, PAV * 0.866 + 0.14, P.y + 2.52); sign("雲嶺山頂", sm, PI / 2 - en, 1.5);
    // ── 合成五個 mesh ──
    var wm = my({ map: W.ctx.realTex ? W.ctx.realTex("wood052_diff_1k.jpg", true, 1, 1) : null, color: new T.Color(0.4, 0.5, 0.62), roughness: 0.85, envMapIntensity: 0.8 }), dbl = function (m) { m.side = T.DoubleSide; return m; };
    mesh(pave, M.terrPave); mesh(wall, M.terrWall, true); mesh(cap, dbl(my({ color: lin("#b8aa92"), roughness: 0.92 })), true); mesh(wood, wm, true); mesh(roof, dbl(my({ color: lin("#3f726c"), roughness: 0.7, flatShading: true })), true);
    G.userData.own = own;
  }
  function free() { if (!G) return; W.scene.remove(G); var own = G.userData.own; G.traverse(function (m) { if (m.geometry) m.geometry.dispose(); }); own.forEach(function (m) { if (m.map && m.map.isCanvasTexture) m.map.dispose(); m.dispose(); }); G = null; }
  A.on = function () { return !!G; }; A.info = function () { return { rows: R, D: D, q: q, group: G }; };

  (function wait(k) {
    W = w.__world; if (!(W && W.ready && W.ctx.garden15 && W.ctx.mats.terrPave)) { if (k < 600) setTimeout(function () { wait(k + 1); }, 500); return; }
    T = W.THREE; q = W.ctx.garden15; fetch("scenes/backhill_trail.json?v=1").then(function (r) { return r.json(); }).then(function (j) { D = j; R = D.rows; n = R.length; physics(); setInterval(function () { var p = W.player.object.position, e = Math.hypot(p.x - q.x, p.z - q.z); if (!G && e < 150) build(); else if (G && e > 180) free(); }, 700); }).catch(function (e) { console.warn("登山步道載入失敗", e); });
  })(0);
})(window);
