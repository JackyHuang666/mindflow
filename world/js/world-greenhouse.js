/*!
 * world-greenhouse — 養生村溫室殿的室內養護環境（2026-12-27：大門入口、育苗工作區、雨林潮濕區、乾燥多肉區、蘭花與空氣鳳梨牆、明亮散射光區、中央陽光圓頂；12 個種植格的位置在 plots）
 *   只有 GM（網址 gm=1）會打開：world-props.js 的 wellnessHall 看到 NS.greenhouse 就在正面留門洞、樓板改成環形，並呼叫 NS.greenhouse.build(ctx, o)。
 *   座標：殿中心為原點、單位公尺、大門在 +z、y＝0 是室內地面；整組放進 ctx.live（不併入靜態批次，之後要能換佈置）。
 *   靜態造型依材質合併；植物沿用圖鑑植物（E.generators.pl_*），同種一個 InstancedMesh。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld; if (!NS || new URLSearchParams(location.search).get("gm") !== "1") return;
  var C = Math.cos, S = Math.sin, PI = Math.PI, R = 21.6, WALL = 21.8, GAP = 0.13;      // R＝室內牆半徑；GAP＝門洞的半角（弧度，約 2.8 公尺）
  function rnd(s) { return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

  function build(c, o) {
    var T = c.THREE, g = new T.Group(), L = {}, r = rnd(77), A0 = PI / 2, low = c.low || c.phone, ay; A.plants = 0; A.ready = false; g.name = "Greenhouse"; g.position.set(o.x, o.y + 0.18, o.z); g.rotation.y = o.rot; c.live.add(g);
    var W = function (x, z) { return [o.x + x * C(o.rot) + z * S(o.rot), o.z - x * S(o.rot) + z * C(o.rot)]; };
    var lin = function (h) { return new T.Color(h).convertSRGBToLinear(); };
    // ── 材質：頂點色一支、玻璃、發光、鋪面、水、霧 ──
    var tex = function (n, s) { return c.realTex(n, s, 1, 1); };
    // 淺橡木色板材（共用的 wood052 偏紅，溫室要淺色）
    var woodTex = function () { var cv = document.createElement("canvas"); cv.width = cv.height = 256; var q = cv.getContext("2d"), k, x1; q.fillStyle = "#b8966a"; q.fillRect(0, 0, 256, 256); for (k = 0; k < 150; k++) { x1 = r() * 256; q.strokeStyle = r() > 0.5 ? "rgba(92,64,34," + (0.06 + r() * 0.16) + ")" : "rgba(226,196,150," + (0.06 + r() * 0.16) + ")"; q.lineWidth = 0.6 + r() * 2.4; q.beginPath(); q.moveTo(0, x1); q.bezierCurveTo(80, x1 + r() * 8 - 4, 170, x1 + r() * 8 - 4, 256, x1); q.stroke(); } var t = new T.CanvasTexture(cv); t.encoding = T.sRGBEncoding; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t; };
    var sandTex = function () { var cv = document.createElement("canvas"); cv.width = cv.height = 256; var q = cv.getContext("2d"), k; q.fillStyle = "#e6c48a"; q.fillRect(0, 0, 256, 256); for (k = 0; k < 5200; k++) { q.fillStyle = ["rgba(255,236,190,.55)", "rgba(176,124,66,.4)", "rgba(214,164,98,.5)", "rgba(120,84,48,.28)"][k % 4]; q.fillRect(r() * 256, r() * 256, 1 + r() * 2.2, 1 + r() * 1.6); } for (k = 0; k < 9; k++) { q.strokeStyle = k % 2 ? "rgba(255,240,205,.25)" : "rgba(160,112,60,.16)"; q.lineWidth = 7; q.beginPath(); q.moveTo(0, k * 30); q.bezierCurveTo(80, k * 30 + 14, 170, k * 30 - 14, 256, k * 30); q.stroke(); } var t = new T.CanvasTexture(cv); t.encoding = T.sRGBEncoding; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t; };
    var M = {
      sand: new T.MeshStandardMaterial({ vertexColors: true, map: sandTex(), roughness: 1, envMapIntensity: 0.25, emissive: lin("#8a5a24"), emissiveIntensity: 0.12 }),
      paint: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, envMapIntensity: 0.5 }),
      metal: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.5, envMapIntensity: 0.8 }),
      wood: new T.MeshStandardMaterial({ vertexColors: true, map: woodTex(), normalMap: tex("wood052_nor_1k.jpg"), roughness: 0.75, envMapIntensity: 0.4 }),
      rock: new T.MeshStandardMaterial({ vertexColors: true, map: tex("rock064_diff_1k.jpg", 1), normalMap: tex("rock064_nor_1k.jpg"), roughness: 0.95, envMapIntensity: 0.4 }),
      soil: new T.MeshStandardMaterial({ vertexColors: true, map: tex("moss_ground_diff_512.jpg", 1), roughness: 1, envMapIntensity: 0.2 }),
      floor: new T.MeshStandardMaterial({ vertexColors: true, map: tex("travertine001_diff_1k.jpg", 1), roughness: 0.62, envMapIntensity: 0.6, emissive: 0xffffff, emissiveIntensity: 0 }),
      glass: new T.MeshStandardMaterial({ color: lin("#dff4ea"), transparent: true, opacity: 0.16, roughness: 0.08, metalness: 0.2, side: T.DoubleSide, depthWrite: false }),
      glow: new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
    }, sailM = new T.MeshStandardMaterial({ color: lin("#fff8e8"), transparent: true, opacity: 0.72, roughness: 0.9, side: T.DoubleSide, emissive: lin("#fff3d6"), emissiveIntensity: 0.12, depthWrite: false });
    var put = function (k, q, col, x, y, z, ry, rx, rz) {
      if (rz) q.rotateZ(rz); if (rx) q.rotateX(rx); if (ry) q.rotateY(ry); q.translate(x || 0, y || 0, z || 0); q.userData.c = lin(col); (L[k] || (L[k] = [])).push(q); return q;
    };
    var box = function (k, col, x, y, z, a, b, d, ry, rx, rz) { return put(k, new T.BoxGeometry(a, b, d), col, x, y, z, ry, rx, rz); };
    var cyl = function (k, col, x, y, z, a, b, h, n, ry, rx, rz) { return put(k, new T.CylinderGeometry(a, b, h, n || 12), col, x, y, z, ry, rx, rz); };
    var WD = ["#f3e6cc", "#fff4dc", "#e6d6b8", "#fdf0d2"], wd = function () { return WD[(r() * 4) | 0]; };
    // ── 1. 地面：石板；中央環路與放射步道較亮 ──
    var flat = function (k, geo, col, y) { geo.rotateX(-PI / 2); return put(k, geo, col, 0, y, 0); };
    flat("floor", new T.CircleGeometry(R + 0.3, 72), "#e6decb", 0); box("floor", "#e8dfcb", 0, -0.02, R + 4.2, 6.0, 0.06, 8.8);
    flat("floor", new T.RingGeometry(8.2, 11.2, 72, 1), "#f3ead6", 0.012);
    [PI / 2, -PI / 2, 0, PI].forEach(function (a) { var q = new T.PlaneGeometry(3.4, R - 10.8); q.rotateX(-PI / 2); q.rotateY(-a + PI / 2); put("floor", q, "#f3ead6", C(a) * (R + 10.8) / 2, 0.014, S(a) * (R + 10.8) / 2); });
    for (var jq = 0; jq < 36; jq++) { var ja = jq / 36 * 2 * PI; box("floor", "#8f8468", C(ja) * 9.7, 0.014, S(ja) * 9.7, 3.0, 0.004, 0.035, -ja); } [14.2, 17.4].forEach(function (k) { flat("floor", new T.RingGeometry(k, k + 0.05, 80, 1), "#8f8468", 0.006); });
    [8.2, 11.2].forEach(function (k) { put("metal", new T.TorusGeometry(k, 0.035, 5, 96), "#c9a24e", 0, 0.015, 0, 0, PI / 2); });
    // ── 2. 玻璃牆：矮石牆、白色立柱、窗櫺、拱窗；上方環形廊緣 ──
    var N = 24, st = 2 * PI / N;
    for (var i = 0; i < N; i++) {
      var a = A0 + (i + 0.5) * st, x = C(a) * R, z = S(a) * R, ry = -a + PI / 2; if (i !== 0 && i !== N - 1 || true) { cyl("paint", "#f4f1e8", x, 5.6, z, 0.2, 0.24, 11.2, 10); box("paint", "#e9e4d6", x, 0.5, z, 0.7, 1.0, 0.7, ry); box("paint", "#f4f1e8", x, 9.0, z, 0.62, 0.26, 0.62, ry); }
      var b = A0 + i * st, bx = C(b) * R, bz = S(b) * R, by = -b + PI / 2, wl = 2 * R * Math.tan(st / 2) - 0.3; if (i) {      // i＝0 是門洞
        box("paint", "#ded7c6", bx, 0.42, bz, wl, 0.84, 0.36, by); box("paint", "#f7f4ec", bx, 0.88, bz, wl, 0.09, 0.5, by);
        [2.9, 5.0, 7.1].forEach(function (yy) { box("paint", "#f4f1e8", bx, yy, bz, wl, 0.07, 0.09, by); }); [-1, 0, 1].forEach(function (k) { box("paint", "#f4f1e8", bx - S(b) * k * wl / 3.4 * -1, 4.9, bz + C(b) * k * wl / 3.4 * -1, 0.07, 8.0, 0.09, by); });
      }
      var ar = new T.TorusGeometry(wl / 2, 0.11, 6, 20, PI); put("paint", ar, "#f4f1e8", bx, 8.3, bz, by);
    }
    var sh = new T.CylinderGeometry(R - 0.05, R - 0.05, 10.2, 72, 1, true, GAP, 2 * PI - GAP * 2); sh.translate(0, 6, 0); var gl = new T.Mesh(sh, M.glass); gl.renderOrder = 3; g.add(gl);      // CylinderGeometry 的 0 度就是 +z（大門方向）
    put("paint", new T.CylinderGeometry(19.9, 19.9, 1.5, 72, 1, true), "#f1ecdf", 0, 12, 0); put("metal", new T.TorusGeometry(19.8, 0.09, 6, 96), "#d4a848", 0, 11.35, 0, 0, PI / 2); put("metal", new T.TorusGeometry(19.8, 0.07, 6, 96), "#d4a848", 0, 12.7, 0, 0, PI / 2);
    for (i = 0; i < 24; i++) { a = i * st; box("paint", "#f4f1e8", C(a) * 19.6, 16.9, S(a) * 19.6, 0.3, 8.4, 0.3, -a); }
    // 門框：兩根石柱＋拱＋金邊
    [-1, 1].forEach(function (s) { box("paint", "#e9e4d6", s * 2.7, 2.1, R + 0.1, 0.6, 4.2, 0.7); box("metal", "#d4a848", s * 2.7, 4.25, R + 0.1, 0.7, 0.1, 0.8); }); put("paint", new T.TorusGeometry(2.7, 0.24, 8, 24, PI), "#f1ecdf", 0, 4.3, R + 0.1); put("metal", new T.TorusGeometry(2.43, 0.05, 6, 24, PI), "#d4a848", 0, 4.3, R - 0.14);

    // ── 植物清單：P(種類, x, y, z, 大小, 轉向) ──
    var PL = {}, P = function (id, x, y, z, k, rot, tilt) { (PL[id] || (PL[id] = [])).push([x, y, z, k || 1, rot == null ? r() * 6.28 : rot, tilt || 0]); };
    var pot = function (x, y, z, k, col) { cyl("paint", col || ["#c9744c", "#d98a5e", "#e8e2d4", "#8fae9b", "#5f8f8a"][(r() * 5) | 0], x, y + 0.13 * k, z, 0.17 * k, 0.12 * k, 0.26 * k, 14); put("paint", new T.TorusGeometry(0.17 * k, 0.02 * k, 6, 16), "#efe6d6", x, y + 0.26 * k, z, 0, PI / 2); cyl("paint", "#4a3322", x, y + 0.245 * k, z, 0.155 * k, 0.155 * k, 0.02, 14); return y + 0.25 * k; };
    var potted = function (id, x, y, z, k, pk) { P(id, x, pot(x, y, z, pk || 1), z, k); PL[id][PL[id].length - 1].fix = true; };
    var board = function (x, y, z, ry2, wd2, name, sub) {
      var cv = document.createElement("canvas"); cv.width = 512; cv.height = 192; var q = cv.getContext("2d"); q.fillStyle = "#3f5b45"; q.fillRect(0, 0, 512, 192); q.strokeStyle = "#e2c27a"; q.lineWidth = 7; q.strokeRect(12, 12, 488, 168); q.textAlign = "center"; q.fillStyle = "#fff8e4"; q.font = "bold 70px 'Noto Sans TC',sans-serif"; q.fillText(name, 256, 96); q.fillStyle = "#dbe8c8"; q.font = "34px 'Noto Sans TC',sans-serif"; q.fillText(sub, 256, 150);
      var t = new T.CanvasTexture(cv); t.encoding = T.sRGBEncoding; t.anisotropy = 4; var m = new T.Mesh(new T.PlaneGeometry(wd2, wd2 * 0.375), new T.MeshStandardMaterial({ map: t, roughness: 0.8, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.12 })); m.position.set(x, y, z); m.rotation.y = ry2; g.add(m);
      box("wood", "#ead8b6", x - S(ry2) * 0.05, y, z - C(ry2) * 0.05, wd2 + 0.14, wd2 * 0.375 + 0.14, 0.08, ry2);
    };
    var hang = function (x, y, z, id, k) { cyl("metal", "#6b6a62", x, (y + 11.4) / 2, z, 0.012, 0.012, 11.4 - y, 4); pot(x, y - 0.25, z, 1.15, "#d8c7a2"); P(id, x, y + 0.02, z, k); };
    var lantern = function (x, y, z, top) { cyl("metal", "#8c7340", x, (y + top) / 2, z, 0.015, 0.015, top - y, 4); cyl("metal", "#c9a24e", x, y + 0.24, z, 0.06, 0.24, 0.14, 8); put("glow", new T.SphereGeometry(0.19, 14, 10), "#ffe3a8", x, y, z); c.glowSprite && sprites.push([x, y, z, 1.8]); }, sprites = [];
    var solid = [];      // 碰撞：[x, z, r] 或 [x, z, 寬, 深, 轉向, 高]

    // ── 3. 大門入口：迎賓花台、歡迎招牌、溫濕度計、吊籃 ──
    [-1, 1].forEach(function (s) {
      box("paint", "#ded7c6", s * 3.0, 0.3, 17.2, 1.5, 0.6, 4.4); box("paint", "#f7f4ec", s * 3.0, 0.62, 17.2, 1.66, 0.08, 4.56); box("soil", "#6a5a3c", s * 3.0, 0.64, 17.2, 1.3, 0.08, 4.2); solid.push([s * 3.0, 17.2, 1.6, 4.5, 0, 0.7]);
      ["strelitzia", "whitestar", "strelitzia", "fittonia", "maranta", "violet", "fittonia", "perle"].forEach(function (id, j) { P(id, s * (3.0 + (j % 2 ? 0.3 : -0.25)), 0.68, 15.5 + j * 0.5, id === "strelitzia" ? 1.35 : 1.15); });
      hang(s * 3.3, 3.5, 18.9, "asparagus", 1.2); hang(s * 3.3, 3.8, 15.2, "burro", 1.35); lantern(s * 1.9, 5.2, 19.4, 11.4); lantern(s * 1.9, 5.2, 13.4, 11.4);
    });
    [-1, 1].forEach(function (s) { cyl("wood", "#ead8b6", s * 2.5, 1.7, 13.9, 0.08, 0.1, 3.4, 8); }); box("wood", "#ead8b6", 0, 3.35, 13.9, 5.5, 0.14, 0.18); board(0, 2.86, 13.95, 0, 2.5, "養生溫室", "慢慢照顧，慢慢長大"); board(0, 2.86, 13.85, PI, 2.5, "養生溫室", "今天也辛苦了");
    [-1.05, 1.05].forEach(function (u) { cyl("metal", "#c9a24e", u, 3.3, 13.9, 0.015, 0.015, 0.2, 5); });

    // ── 4. 育苗工作區（進門右手邊：角度 18°～66°）──
    var pol = function (deg, rr) { var q = deg * PI / 180; return [C(q) * rr, S(q) * rr, -q + PI / 2]; };
    /** 育苗台：木檯面、下層層架、金屬腳；lamp＝上方補光燈架 */
    var bench = function (deg, rr, len, lamp, fill) {
      var q = pol(deg, rr), ry2 = q[2], ux = C(ry2), uz = -S(ry2), vx = S(ry2), vz = C(ry2), at = function (u, v) { return [q[0] + ux * u + vx * v, q[1] + uz * u + vz * v]; }, e, k, p2;
      for (k = 0; k < 5; k++) { p2 = at(0, -0.44 + k * 0.22); box("wood", wd(), p2[0], 0.86, p2[1], len, 0.05, 0.205, ry2); p2 = at(0, -0.4 + k * 0.2); box("wood", wd(), p2[0], 0.26, p2[1], len - 0.16, 0.035, 0.17, ry2); }
      [-1, 1].forEach(function (u) { [-1, 1].forEach(function (v) { e = at(u * (len / 2 - 0.12), v * 0.42); box("metal", "#5d6b62", e[0], 0.42, e[1], 0.06, 0.84, 0.06, ry2); }); });
      if (lamp) { [-1, 1].forEach(function (u) { e = at(u * (len / 2 - 0.05), 0); box("metal", "#e7e9e4", e[0], 1.47, e[1], 0.045, 1.2, 0.045, ry2); }); e = at(0, 0); box("metal", "#e7e9e4", e[0], 2.07, e[1], len, 0.05, 0.05, ry2); [-0.24, 0.24].forEach(function (v) { e = at(0, v); box("metal", "#f3f4f0", e[0], 1.98, e[1], len - 0.2, 0.05, 0.16, ry2); box("glow", "#ffc9f2", e[0], 1.95, e[1], len - 0.3, 0.025, 0.09, ry2); }); e = at(0, 0); sprites.push([e[0], 1.75, e[1], 1.7, "#ff9fe6"]); }
      fill(at, ry2, len); solid.push([q[0], q[1], len, 1.05, ry2, 1.0]);
    };
    var tray = function (at, ry2, u, v, n) { var e = at(u, v), i2, j2, f; box("paint", "#3c4541", e[0], 0.92, e[1], 0.62, 0.07, 0.4, ry2); box("soil", "#5a4630", e[0], 0.945, e[1], 0.58, 0.04, 0.36, ry2); for (i2 = 0; i2 < 5; i2++) for (j2 = 0; j2 < 3; j2++) { f = at(u - 0.23 + i2 * 0.115, v - 0.11 + j2 * 0.11); sprout.push([f[0], 0.965, f[1], 0.5 + n * 0.28 + r() * 0.15, r() * 6.3]); } }, sprout = [];
    var plots = [], PLOT_RAIN = [126, 154].map(function (d) { return pol(d, 14.75); });      // 種植格：1、2＝育苗台，3、4＝雨林木棧道旁（world-garden.js 會放上土與植物）
    [41, 57].forEach(function (d) { bench(d, 13.4, 3.0, false, function () { var q = pol(d, 13.4); plots.push({ at: "nursery", x: q[0], z: q[1], y: 0.885, yaw: q[2] + PI }); }); });
    PLOT_RAIN.forEach(function (q) { plots.push({ at: "rain", x: q[0], z: q[1], y: 0, yaw: q[2] + PI }); });
    bench(25, 13.4, 3.0, false, function (at, ry2) {      // 換盆工作台：盆器、介質、工具、澆水壺
      var e = at(-0.95, 0.05), k; for (k = 0; k < 4; k++) cyl("paint", "#c9744c", e[0], 0.99 + k * 0.07, e[1], 0.17, 0.12, 0.22, 14); e = at(-0.5, -0.22); for (k = 0; k < 3; k++) cyl("paint", "#d98a5e", e[0], 0.96 + k * 0.06, e[1], 0.12, 0.09, 0.16, 12);
      e = at(0.15, 0); box("wood", "#ead8b6", e[0], 0.95, e[1], 0.8, 0.12, 0.55, ry2); box("soil", "#4a3322", e[0], 0.99, e[1], 0.72, 0.08, 0.47, ry2); e = at(0.2, 0.05); cyl("metal", "#9aa39c", e[0], 1.08, e[1], 0.05, 0.02, 0.2, 8, ry2, 0, 1.2); cyl("wood", "#ead8b6", e[0] + 0.14, 1.12, e[1], 0.022, 0.022, 0.16, 8, ry2, 0, 1.2);
      e = at(0.95, 0); cyl("metal", "#5fa79b", e[0], 1.05, e[1], 0.15, 0.18, 0.3, 16); cyl("metal", "#5fa79b", e[0] + 0.26, 1.13, e[1], 0.025, 0.035, 0.36, 8, 0, 0, -0.95); put("metal", new T.TorusGeometry(0.13, 0.018, 6, 16, 3.6), "#5fa79b", e[0] - 0.12, 1.12, e[1], 0, 0, 0.9);
    });
    // 靠牆層架：三層，放整排盆栽
    [[60, 3.6], [44, 3.6], [28, 3.6]].forEach(function (d, si) { var q = pol(d[0], 19.7), ry2 = q[2], at = function (u, v) { return [q[0] + C(ry2) * u + S(ry2) * v, q[1] - S(ry2) * u + C(ry2) * v]; }, e, k, j;
      [-1, 1].forEach(function (u) { [-0.28, 0.28].forEach(function (v) { e = at(u * d[1] / 2, v); box("metal", "#4f6358", e[0], 1.15, e[1], 0.055, 2.3, 0.055, ry2); }); });
      for (k = 0; k < 3; k++) { [-0.18, 0, 0.18].forEach(function (v) { e = at(0, v); box("wood", wd(), e[0], 0.5 + k * 0.8, e[1], d[1], 0.045, 0.17, ry2); }); for (j = 0; j < 6; j++) { e = at(-1.5 + j * 0.6, -0.02); potted(["snake", "zz", "brasil", "marble", "schefflera", "polly", "cebu", "parlour", "hearts", "scindapsus", "cylindrica", "nanouk"][(j * 5 + k * 3 + si * 4) % 12], e[0], 0.52 + k * 0.8, e[1], k === 2 ? 0.85 : 0.55, 1); } }
      solid.push([q[0], q[1], d[1], 0.7, ry2, 2.4]); });
    // 介質土袋、手推車、工具架
    [[14.3, 6.6, 0.3, "#b9a071"], [14.9, 7.0, 0.9, "#8fae7a"], [14.5, 6.8, 0.5, "#d2bd8d"]].forEach(function (k, j) { var q = new T.SphereGeometry(0.5, 14, 8); q.scale(1, 0.34, 0.66); put("paint", q, k[3], k[0], j === 2 ? 0.44 : 0.16, k[1], k[2]); }); solid.push([14.6, 6.8, 0.8]);
    (function () { var bx = 9.9, bz = 14.6, q = new T.BoxGeometry(1.0, 0.36, 0.66), p = q.attributes.position, j; for (j = 0; j < p.count; j++) if (p.getY(j) < 0) { p.setX(j, p.getX(j) * 0.62); p.setZ(j, p.getZ(j) * 0.6); } q.computeVertexNormals(); put("metal", q, "#5f9a72", bx, 0.62, bz, 0.5); var s2 = new T.SphereGeometry(0.46, 14, 6, 0, 6.3, 0, 1.2); s2.scale(1, 0.4, 0.62); put("soil", s2, "#5a4630", bx, 0.72, bz, 0.5); put("paint", new T.TorusGeometry(0.17, 0.06, 8, 18), "#33383a", bx + 0.62, 0.22, bz - 0.34, 0.5); [-0.26, 0.26].forEach(function (v) { var ox = S(0.5) * v, oz = C(0.5) * v; cyl("wood", "#ead8b6", bx - 0.35 + ox, 0.55, bz + 0.19 + oz, 0.025, 0.025, 1.7, 8, 0.5, 0, 1.45); box("metal", "#4f6358", bx - 0.3 + ox, 0.24, bz + 0.16 + oz, 0.04, 0.48, 0.04, 0.5); }); solid.push([bx, bz, 0.7]); })();
    var s1 = pol(66, 11.7); cyl("wood", "#ead8b6", s1[0], 0.75, s1[1], 0.045, 0.055, 1.5, 8); board(s1[0], 1.6, s1[1] - 0.06, PI + 0.25, 1.35, "育苗工作區", "播種・換盆・補光");

    // ── 5. 雨林潮濕區（進門左手邊：角度 114°～166°）：土丘、岩壁小瀑布、溪流水潭、木棧道、大葉植物、霧 ──
    var nearPlot = function (x2, z2) { return Math.min(Math.hypot(x2 - PLOT_RAIN[0][0], z2 - PLOT_RAIN[0][1]), Math.hypot(x2 - PLOT_RAIN[1][0], z2 - PLOT_RAIN[1][1])); };
    var hgt = function (x2, z2) { if (nearPlot(x2, z2) < 1.75) return 0.06; var d = Math.hypot(x2, z2), q = Math.atan2(z2, x2) * 180 / PI; if (d < 13.35 && q > 118 && q < 160) return 0.02; var e = Math.min((d - 11.9) / 1.2, (21.0 - d) / 1.0, (q - 112) / 5, (170 - q) / 5); if (e <= 0) return -0.3; e = Math.min(1, e); e = e * e * (3 - 2 * e); var back = Math.max(0, Math.min(1, (d - 14.5) / 5)); return e * (0.38 + back * back * 1.5 * (0.6 + 0.4 * S(q * 0.12 + 1)) + 0.12 * S(x2 * 1.7) * C(z2 * 1.4)) - 0.02; };
    var FALL = pol(140, 18.6), POOL = pol(140, 15.4);
    var inPool = function (x2, z2) { return Math.hypot((x2 - POOL[0]), (z2 - POOL[1])) - 1.75 - 0.2 * S(Math.atan2(z2 - POOL[1], x2 - POOL[0]) * 3); };
    (function () {      // 土丘
      var nr = 26, na = 64, v = [], uv = [], cl2 = [], ix = [], a2, b2; for (a2 = 0; a2 <= na; a2++) for (b2 = 0; b2 <= nr; b2++) { var q = pol(111 + 60 * a2 / na, 11.6 + 9.7 * b2 / nr), h = hgt(q[0], q[1]), ip = inPool(q[0], q[1]); if (ip < 0.35) h = Math.min(h, 0.42 + Math.min(0, ip) * 0.7); v.push(q[0], h, q[1]); uv.push(q[0] * 0.35, q[1] * 0.35); var k = 0.75 + 0.35 * S(q[0] * 2.3 + q[1]) * C(q[1] * 1.9); cl2.push(0.62 * k, 0.8 * k, 0.42 * k); }
      for (a2 = 0; a2 < na; a2++) for (b2 = 0; b2 < nr; b2++) { var i0 = a2 * (nr + 1) + b2; ix.push(i0, i0 + nr + 1, i0 + 1, i0 + 1, i0 + nr + 1, i0 + nr + 2); }
      var q2 = new T.BufferGeometry(); q2.setAttribute("position", new T.Float32BufferAttribute(v, 3)); q2.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); q2.setAttribute("color", new T.Float32BufferAttribute(cl2, 3)); q2.setIndex(ix); q2.computeVertexNormals(); if (q2.attributes.normal.getY(400) < 0) { for (a2 = 0; a2 < ix.length; a2 += 3) { var t2 = ix[a2]; ix[a2] = ix[a2 + 1]; ix[a2 + 1] = t2; } q2.setIndex(ix); q2.computeVertexNormals(); } var m = new T.Mesh(q2, M.soil); m.receiveShadow = true; g.add(m);
    })();
    var stone = function (x2, y2, z2, a2, b2, d2, col) { var q = new T.IcosahedronGeometry(1, 2), p = q.attributes.position, n = {}, j, s0 = r() * 9; for (j = 0; j < p.count; j++) { var X = p.getX(j), Y = p.getY(j), Z = p.getZ(j), f = 1 + 0.16 * S(X * 3.1 + s0) * C(Y * 2.7 + s0) + 0.1 * S(Z * 5.3 + X * 4 + s0); p.setXYZ(j, X * f * a2, Y * f * b2, Z * f * d2); } q.computeVertexNormals(); put("rock", q, col || ["#c9ced0", "#b4bcba", "#dadfdc"][(r() * 3) | 0], x2, y2, z2, r() * 6.3); };
    // 花床邊緣石、岩壁、水潭石
    for (i = 0; i <= 34; i++) { var q0 = pol(113 + 56 * i / 34, 12.05 + (i % 2) * 0.1); if (Math.abs(113 + 56 * i / 34 - 140) < 7 || Math.abs(113 + 56 * i / 34 - 126) < 5.6 || Math.abs(113 + 56 * i / 34 - 154) < 5.6) continue; if (113 + 56 * i / 34 > 118 && 113 + 56 * i / 34 < 160) q0 = pol(113 + 56 * i / 34, 13.5); stone(q0[0], 0.14, q0[1], 0.32 + r() * 0.16, 0.28 + r() * 0.12, 0.3 + r() * 0.1); }
    [[0, 0.7, 1.5, 1.5], [-6, 0.6, 1.3, 1.2], [6, 0.7, 1.4, 1.35], [-3, 1.9, 1.2, 1.0], [3.4, 2.0, 1.1, 1.0], [0, 2.7, 1.3, 0.85], [-9.5, 0.7, 1.0, 0.9], [10, 0.6, 1.0, 1.0]].forEach(function (k) { var q = pol(140 + k[0], 19.3 + (Math.abs(k[0]) > 5 ? 0.2 : 0)); stone(q[0], k[1], q[1], k[2], k[3], k[2] * 0.75); });
    for (i = 0; i < 15; i++) { a = i / 15 * 2 * PI; if (Math.abs(a - 2.44) < 0.35) continue; stone(POOL[0] + C(a) * 2.0, 0.42, POOL[1] + S(a) * 2.0, 0.34 + r() * 0.2, 0.22 + r() * 0.1, 0.32); }
    // 水面與瀑布（同一支簡單流水材質）
    var uW = { value: 0 }, water = function (fall) { var m = new T.MeshStandardMaterial({ color: lin(fall ? "#dff6f4" : "#4fa79c"), transparent: true, opacity: fall ? 0.72 : 0.8, roughness: 0.08, metalness: 0.1, side: T.DoubleSide, depthWrite: false }); m.onBeforeCompile = function (s) { s.uniforms.uW = uW; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vQ;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvQ=uv;"); s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vQ;uniform float uW;float wh(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}float wn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(wh(i),wh(i+vec2(1,0)),f.x),mix(wh(i+vec2(0,1)),wh(i+vec2(1,1)),f.x),f.y);}").replace("#include <color_fragment>", fall ? "#include <color_fragment>\nfloat q=wn(vec2(vQ.x*14.,vQ.y*3.+uW*2.6))*.6+wn(vec2(vQ.x*30.,vQ.y*6.+uW*4.))*.4;diffuseColor.rgb=mix(vec3(.18,.45,.42),vec3(.95),smoothstep(.35,.7,q));diffuseColor.a*=smoothstep(0.,.15,vQ.x)*smoothstep(1.,.85,vQ.x)*(.55+.45*q);" : "#include <color_fragment>\nvec2 d=vQ-vec2(.5,.95);float q=wn(vQ*9.+vec2(uW*.3,-uW*.4)),rp=sin(length(d)*60.-uW*4.)*exp(-length(d)*4.);diffuseColor.rgb=mix(diffuseColor.rgb*.7,vec3(.75,.95,.9),smoothstep(.62,.9,q+rp*.35)*.55);"); }; m.customProgramCacheKey = function () { return "gh-w" + (fall ? 1 : 0); }; return m; };
    var pw = new T.Mesh(new T.CircleGeometry(2.0, 40), water(false)); pw.rotation.x = -PI / 2; pw.rotation.z = 0; pw.position.set(POOL[0], 0.36, POOL[1]); pw.renderOrder = 2; g.add(pw);
    (function () { var q = new T.PlaneGeometry(1.15, 1, 6, 14), p = q.attributes.position, j, ax = pol(140, 1), px = -ax[1], pz = ax[0]; for (j = 0; j < p.count; j++) { var u = p.getX(j), v = 0.5 - p.getY(j), rr = 18.75 - v * 1.75 + 0.2 * S(v * 9), y2 = 3.3 - 2.95 * Math.pow(v, 1.5) - 0.12 * Math.abs(u); p.setXYZ(j, ax[0] * rr + px * u * (1 + v * 0.35), y2, ax[1] * rr + pz * u * (1 + v * 0.35)); } q.computeVertexNormals(); var m = new T.Mesh(q, water(true)); m.renderOrder = 3; g.add(m); })();
    // 木棧道：從環路切進雨林，繞過水潭前方
    var walk = []; for (i = 0; i <= 38; i++) { var u1 = i / 38, dg = 122 + 34 * u1, rr1 = 11.6 + 4.6 * Math.pow(S(PI * u1), 0.5) * 0 + (S(PI * u1) * 0.55); walk.push(pol(dg, rr1 + 0.35)); }
    walk.forEach(function (q, j) { box("wood", wd(), q[0], 0.07, q[1], 0.235, 0.05, 1.3, q[2] + (r() - 0.5) * 0.04); }); [-0.6, 0.6].forEach(function (v) { for (i = 0; i < 38; i += 2) { var q = pol(122 + 34 * i / 38 + 0.45, 11.95 + S(PI * i / 38) * 0.55 + v); box("wood", "#c9b490", q[0], 0.05, q[1], 0.5, 0.09, 0.07, q[2]); } });
    // 植栽：前低後高；避開水潭、棧道、瀑布
    var big = ["monstera", "adansonii", "strelitzia", "monsterafruit", "schefflera", "fiddle", "cuprea"], mid = ["orbifolia", "zebrina", "ornata", "clarinervium", "polly", "silverdragon", "freddie", "maculata", "angelwing", "peru"], lo = ["maidenhair", "rabbitfoot", "fittonia", "moonvalley", "rosso", "maranta", "ctenanthe", "whitestar", "triostar", "rattlesnake"];
    var nB = low ? 26 : 44, nM = low ? 46 : 90, nL = low ? 60 : 130, seat = [], tryP = function (list, n, r0, r1, k0, k1, gap, seed) { for (var t = 0, c0 = 0; t < n * 14 && c0 < n; t++) { var dg2 = 114.5 + r() * 53, rr = r0 + r() * (r1 - r0), q = pol(dg2, rr); if (inPool(q[0], q[1]) < 0.45 || nearPlot(q[0], q[1]) < 1.75 + gap * 0.75 || (Math.abs(dg2 - 140) < 7 && rr > 16.2) || (rr < 13.55 && dg2 > 119 && dg2 < 159)) continue; if (seat.some(function (s0) { return Math.hypot(s0[0] - q[0], s0[1] - q[1]) < (gap + s0[2]) * 0.5; })) continue; seat.push([q[0], q[1], gap]); P(list[(c0 + ((r() * 3) | 0)) % list.length], q[0], hgt(q[0], q[1]) - 0.03, q[1], k0 + r() * (k1 - k0)); c0++; } };
    tryP(big, nB, 16.4, 20.6, 2.0, 3.0, 1.15); tryP(mid, nM, 13.7, 20, 1.25, 1.75, 0.62); tryP(lo, nL, 12.3, 19, 1.1, 1.6, 0.38);
    // 岩壁上、水潭邊的蕨類與附生植物
    for (i = 0; i < 16; i++) { var qf = pol(131 + r() * 18, 18.3 + r() * 0.6); if (Math.abs(Math.atan2(qf[1], qf[0]) * 180 / PI - 140) < 2.4) continue; P(["maidenhair", "rabbitfoot", "tillandsia", "phalaenopsis"][i % 4], qf[0], 1.1 + r() * 2.0, qf[1], 1.3 + r() * 0.5, null, 0.25); }
    hang(-9.4, 4.3, 15.2, "pearls", 1.6); hang(-12.8, 4.9, 12.3, "burro", 1.6); hang(-15.4, 4.4, 8.6, "asparagus", 1.7); hang(-7.6, 5.0, 17.6, "hoyacompacta", 1.6);
    lantern(-10.6, 3.9, 12.6, 11.4); lantern(-15.2, 3.9, 6.4, 11.4); lantern(10.6, 3.9, 12.0, 11.4); lantern(14.8, 3.9, 7.4, 11.4);
    var s2 = pol(113.5, 11.7); cyl("wood", "#ead8b6", s2[0], 0.75, s2[1], 0.045, 0.055, 1.5, 8); board(s2[0], 1.6, s2[1] - 0.06, PI - 0.25, 1.35, "雨林潮濕區", "溫暖・潮濕・散射光");
    solid.push([POOL[0], POOL[1], 2.1], [FALL[0], FALL[1], 2.0]); for (i = 0; i < 9; i++) { var qs = pol(117 + i * 6, 15.6); if (Math.abs(117 + i * 6 - 141) > 6) solid.push([qs[0], qs[1], 1.75]); } for (i = 0; i < 12; i++) { qs = pol(115 + i * 4.6, 18.6); solid.push([qs[0], qs[1], 1.7]); }
    // 噴霧管線與霧
    [15.4, 18.2].forEach(function (rr) { for (var k = 0; k < 9; k++) { var q = pol(117 + k * 5.8, rr); box("metal", "#8fa7a0", q[0], 5.6, q[1], 1.75, 0.05, 0.05, q[2]); cyl("metal", "#c9a24e", q[0], 5.52, q[1], 0.02, 0.05, 0.12, 6); if (k % 4 === 0) cyl("metal", "#8fa7a0", q[0], 8.5, q[1], 0.012, 0.012, 5.8, 4); } });
    var fogT = (function () { var cv = document.createElement("canvas"); cv.width = cv.height = 128; var q = cv.getContext("2d"), k, gr; for (k = 0; k < 9; k++) { var X = 64 + C(k * 2.4) * k * 3.6, Y = 64 + S(k * 2.4) * k * 2.6, rr = 44 - k * 2; gr = q.createRadialGradient(X, Y, 0, X, Y, rr); gr.addColorStop(0, "rgba(255,255,255,.17)"); gr.addColorStop(1, "rgba(255,255,255,0)"); q.fillStyle = gr; q.fillRect(0, 0, 128, 128); } return new T.CanvasTexture(cv); })(), fogs = [];
    for (i = 0; i < (low ? 6 : 13); i++) { var fq = pol(117 + r() * 48, 14 + r() * 3.4), fm = new T.Sprite(new T.SpriteMaterial({ map: fogT, transparent: true, opacity: 0.3, depthWrite: false, color: 0xf0fff8 })); fm.position.set(fq[0], 1.0 + r() * 2.6, fq[1]); fm.scale.set(5.5, 2.6, 1); fm.userData.s = [fq[0], fq[1], r() * 6]; g.add(fm); fogs.push(fm); }

    // ── 6. 中央陽光圓頂（先放樹形感受比例）與後方預留區 ──
    put("paint", new T.CylinderGeometry(6.6, 6.7, 0.55, 64, 1, true), "#e4dccb", 0, 0.27, 0); put("paint", new T.RingGeometry(6.2, 6.75, 64, 1), "#f7f4ec", 0, 0.56, 0, 0, -PI / 2); put("soil", new T.CircleGeometry(6.3, 48), "#8a8a52", 0, 0.46, 0, 0, -PI / 2); put("metal", new T.TorusGeometry(6.72, 0.04, 6, 80), "#d4a848", 0, 0.5, 0, 0, PI / 2); solid.push([0, 0, 6.8]);
    var DOME = [[-2.6, 4.3], [2.6, 4.3], [5.02, 0], [2.6, -4.3], [-2.6, -4.3], [-5.02, 0]], farD = function (x2, z2, m) { return DOME.every(function (q) { return Math.hypot(x2 - q[0], z2 - q[1]) > m; }); };      // 11、12 號格正對大門；13～16 號格繞花圃一圈（六個樹穴，2027-01-02）
    [["coconut", 0.95, -0.5, 2.1], ["date", -0.95, 0.5, 1.75], ["strelitzia", 0.2, 1.7, 1.5], ["strelitzia", -1.5, -1.1, 1.4], ["orbifolia", 1.9, 0.7, 1.3], ["orbifolia", -2.0, 0.4, 1.2], ["maranta", 0.3, -1.9, 1.3], ["whitestar", -0.6, 2.3, 1.2]].forEach(function (k) { P(k[0], k[1], 0.44, k[2], k[3]); });
    for (i = 0; i < 40; i++) { a = i / 40 * 2 * PI; if (farD(C(a) * 5.4, S(a) * 5.4, 1.55)) P(["whitestar", "maranta", "fittonia", "strelitzia", "perle"][i % 5], C(a) * (5.6 - (i % 3) * 0.35), 0.45, S(a) * (5.6 - (i % 3) * 0.35), 1.15); }
    DOME.forEach(function (q) { plots.push({ at: "dome", x: q[0], z: q[1], y: 0.44, yaw: Math.atan2(q[0], q[1]) }); });
    /** 扇形地面：a0～a1 度、r0～r1 公尺，h(角度比例, 半徑比例, x, z)＝高度 */
    var bed = function (k, col, a0, a1, r0, r1, h) { var na = 40, nr = 14, v = [], uv = [], ix = [], x2, y2; for (x2 = 0; x2 <= na; x2++) for (y2 = 0; y2 <= nr; y2++) { var q = pol(a0 + (a1 - a0) * x2 / na, r0 + (r1 - r0) * y2 / nr), e = Math.min(1, x2 / 3, (na - x2) / 3, y2 / 2, (nr - y2) / 2); v.push(q[0], e <= 0 ? 0 : 0.03 + e * h(x2 / na, y2 / nr, q[0], q[1]), q[1]); uv.push(0, 0); } for (x2 = 0; x2 < na; x2++) for (y2 = 0; y2 < nr; y2++) { var i0 = x2 * (nr + 1) + y2; ix.push(i0, i0 + 1, i0 + nr + 1, i0 + 1, i0 + nr + 2, i0 + nr + 1); } var q2 = new T.BufferGeometry(); q2.setAttribute("position", new T.Float32BufferAttribute(v, 3)); q2.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); q2.setIndex(ix); q2.computeVertexNormals(); if (q2.attributes.normal.getY(na * 7) < 0) { for (x2 = 0; x2 < ix.length; x2 += 3) { y2 = ix[x2]; ix[x2] = ix[x2 + 1]; ix[x2 + 1] = y2; } q2.setIndex(ix); q2.computeVertexNormals(); } put(k, q2, col); };
    var zone = function (deg, name, sub2) { var q = pol(deg, 11.75); cyl("wood", "#ead8b6", q[0], 0.75, q[1], 0.045, 0.055, 1.5, 8); board(q[0] - q[0] * 0.005, 1.6, q[1] - q[1] * 0.005, Math.atan2(-q[0], -q[1]), 1.35, name, sub2); };

    // ── 7. 乾燥多肉區（左後方，角度 184°～228°）：砂丘、岩塊、柱狀與球形仙人掌、多肉群 ──
    var dry = function (u, v2, x2, z2) { return 0.16 + v2 * v2 * 0.75 + 0.07 * S(x2 * 1.3) * C(z2 * 1.1); }, dryH = function (deg, rr) { var q = pol(deg, rr); return 0.03 + dry(0, (rr - 12.4) / 8, q[0], q[1]); };
    bed("sand", "#ffffff", 184, 228, 12.4, 20.4, dry); zone(181.5, "乾燥多肉區", "乾爽・明亮・排水快");
    var cactus = function (x2, y2, z2, h, rad, col) { var pts = [], k, q, p; for (k = 0; k <= 5; k++) pts.push(new T.Vector2(rad * (0.86 + 0.14 * S(k / 5 * PI)), (h - rad) * k / 5)); for (k = 1; k <= 5; k++) pts.push(new T.Vector2(rad * 0.86 * C(k / 5 * PI / 2) + 0.001, h - rad + rad * S(k / 5 * PI / 2))); q = new T.LatheGeometry(pts, 40); p = q.attributes.position; for (k = 0; k < p.count; k++) { var an = Math.atan2(p.getZ(k), p.getX(k)), f = 1 + 0.13 * C(an * 10); p.setX(k, p.getX(k) * f); p.setZ(k, p.getZ(k) * f); } q.computeVertexNormals(); return put("paint", q, col || "#5d9159", x2, y2, z2, r() * 6); };
    var bloom = function (x2, y2, z2, col) { for (var k = 0; k < 7; k++) { var q = new T.CircleGeometry(0.05, 6); q.scale(0.6, 1.3, 1); q.translate(0, 0.055, 0); q.rotateX(-0.9); put("paint", q, col, x2, y2, z2, k * 0.898); } };
    [[190, 18.6, 3.1, 0.26], [193.5, 17.6, 1.9, 0.2], [204, 19.2, 3.9, 0.3], [208, 18.2, 2.3, 0.22], [218, 18.8, 3.3, 0.27], [222, 17.6, 1.6, 0.19], [199, 17.4, 1.3, 0.17]].forEach(function (k, j) { var q = pol(k[0], k[1]), y0 = dryH(k[0], k[1]) - 0.08; cactus(q[0], y0, q[1], k[2], k[3], j % 2 ? "#6da065" : "#548a54"); bloom(q[0], y0 + k[2] - 0.02, q[1], j % 2 ? "#ffd25a" : "#ff8fb0");
      if (k[2] > 2.9) [-1, 1].forEach(function (sd) { var t = k[2] * (sd > 0 ? 0.42 : 0.54), ax = C(j * 1.3) * sd, az = S(j * 1.3) * sd, el = new T.TorusGeometry(0.34, k[3] * 0.62, 8, 10, PI / 2); el.rotateZ(PI); el.translate(0.34 + k[3] * 0.7, 0.34, 0); put("paint", el, "#5d9159", q[0], y0 + t, q[1], Math.atan2(-az, ax) + PI * 0 ); cactus(q[0] + ax * k[3] * 0.7, y0 + t + 0.3, q[1] + az * k[3] * 0.7, k[2] * 0.36, k[3] * 0.62, "#5d9159"); }); });
    for (i = 0; i < 15; i++) { var dg3 = 188 + r() * 36, rr3 = 15.6 + r() * 3.6, q5 = pol(dg3, rr3), rb = 0.17 + r() * 0.17; cactus(q5[0], dryH(dg3, rr3) - 0.05, q5[1], rb * 1.75, rb, ["#7aa764", "#8fae5a", "#649a6a"][i % 3]); if (i % 2) bloom(q5[0], dryH(dg3, rr3) + rb * 1.68 - 0.05, q5[1], ["#ffb347", "#ff7fa8", "#ffe27a"][i % 3]); }
    for (i = 0; i < 22; i++) { dg3 = 186 + r() * 40; rr3 = 15.2 + r() * 4.8; q5 = pol(dg3, rr3); stone(q5[0], dryH(dg3, rr3), q5[1], 0.22 + r() * 0.5, 0.16 + r() * 0.34, 0.2 + r() * 0.4, ["#d9b98c", "#c9a477", "#e3cba0"][i % 3]); }
    var DP = ["snake", "cylindrica", "lithops", "zz", "burro", "pearls", "xmascactus", "kerrii"]; for (i = 0; i < (low ? 26 : 46); i++) { dg3 = 186.5 + r() * 39; rr3 = 15.1 + r() * 4.6; q5 = pol(dg3, rr3); P(DP[i % 8], q5[0], dryH(dg3, rr3) - 0.02, q5[1], [1.6, 1.4, 1.5, 1.2, 1.2, 1.1, 1.2, 1.3][i % 8] * (0.85 + r() * 0.3)); }
    [197, 214].forEach(function (deg) { var q = pol(deg, 13.9); plots.push({ at: "dry", x: q[0], z: q[1], y: 0.02, yaw: q[2] + PI }); solid.push([q[0], q[1], 1.15]); }); for (i = 0; i < 8; i++) { qs = pol(188 + i * 5.2, 16.9); solid.push([qs[0], qs[1], 1.9]); }

    // ── 8. 蘭花與空氣鳳梨牆（最裡面，角度 250°～290°）：木格柵、樹皮板、附生植物；牆後是大葉植物 ──
    bed("soil", "#8d9a62", 248, 292, 17.4, 20.8, function () { return 0.3; }); zone(247, "蘭花與空氣鳳梨牆", "不用泥土的附生植物");
    var WR = 16.7; for (i = 0; i <= 10; i++) { var qw = pol(250 + i * 4, WR); box("wood", "#d9c49c", qw[0], 1.9, qw[1], 0.13, 3.8, 0.13, qw[2]); if (i < 10) { var qm = pol(252 + i * 4, WR - 0.02), w4 = 2 * WR * S(2 * PI / 180) + 0.04; for (var kk = 0; kk < 11; kk++) box("wood", wd(), qm[0], 0.5 + kk * 0.31, qm[1], w4, 0.09, 0.05, qm[2]); box("wood", "#d9c49c", qm[0], 3.84, qm[1], w4 + 0.1, 0.1, 0.24, qm[2]); if (i % 2 === 0) { var bk = pol(252 + i * 4 + (r() - 0.5) * 1.6, WR - 0.09); box("rock", "#8a6a4a", bk[0], 1.9 + r() * 0.8, bk[1], 0.62, 1.1, 0.09, bk[2] + 0.02, 0, (r() - 0.5) * 0.2); } } }
    var WP = ["phalaenopsis", "tillandsia", "phalaenopsis", "xmascactus", "phalaenopsis", "tillandsia", "hoyacompacta", "phalaenopsis", "pearls"]; for (i = 0; i < (low ? 26 : 44); i++) { var dw = 251.5 + ((i * 0.618) % 1) * 37, hw = 0.85 + ((i * 7) % 11) / 11 * 2.75; if (Math.min(Math.abs(dw - 260.5), Math.abs(dw - 279.5)) < 4.6 && hw < 2.25) hw += 1.5; qw = pol(dw, WR - 0.2); P(WP[i % 9], qw[0], hw, qw[1], [1.15, 1.35, 1.1, 1.15, 1.25, 1.3, 1.2, 1.1, 1.3][i % 9], (r() - 0.5) * 1.6, 0.62); var ms = new T.IcosahedronGeometry(0.13 + r() * 0.05, 1); ms.scale(1.2, 0.8, 0.8); put("soil", ms, "#a8c070", qw[0], hw - 0.02, qw[1], r() * 6); }
    for (i = 0; i < 16; i++) { qw = pol(250.5 + i * 2.6, 18.4 + r() * 1.7); P(["strelitzia", "monstera", "schefflera", "parlour"][i % 4], qw[0], 0.28, qw[1], [2.4, 2.5, 2.2, 2.6][i % 4]); }
    [260.5, 279.5].forEach(function (deg) { var q = pol(deg, WR - 0.42); plots.push({ at: "wall", x: q[0], z: q[1], y: 0.92, yaw: q[2] + PI }); [-0.7, 0.7].forEach(function (u) { box("wood", "#d9c49c", q[0] + C(q[2]) * u, 0.86, q[1] - S(q[2]) * u, 0.08, 0.1, 0.62, q[2]); }); });
    for (i = 0; i < 14; i++) { qs = pol(250 + i * 3.1, 17.2); solid.push([qs[0], qs[1], 0.85]); } lantern(-3.4, 3.9, -14.2, 11.4); lantern(3.4, 3.9, -14.2, 11.4);

    // ── 9. 明亮散射光區（右後方，角度 312°～356°）：木平台、遮光布帆、大盆觀葉、長椅 ──
    for (i = 0; i < 44; i++) { var q6 = pol(312.5 + i, 16.3); box("wood", wd(), q6[0], 0.05, q6[1], 0.278, 0.07, 8.0, q6[2]); } zone(358.5, "明亮散射光區", "很亮，但不直曬");
    [[318, 330], [331, 343], [344, 355]].forEach(function (k, j) { var A3 = pol(k[0], 12.9), B3 = pol(k[1], 12.9), C3 = pol(k[1], 20), D3 = pol(k[0], 20), hs = [5.0 + j % 2 * 0.5, 5.6 - j % 2 * 0.5, 6.6, 6.2], q = new T.PlaneGeometry(1, 1, 10, 10), p = q.attributes.position, m; for (m = 0; m < p.count; m++) { var u = p.getX(m) + 0.5, v3 = p.getY(m) + 0.5, sag = -0.55 * S(u * PI) * S(v3 * PI), f = function (n2) { return (1 - v3) * ((1 - u) * A3[n2] + u * B3[n2]) + v3 * ((1 - u) * D3[n2] + u * C3[n2]); }; p.setXYZ(m, f(0), (1 - v3) * ((1 - u) * hs[0] + u * hs[1]) + v3 * ((1 - u) * hs[3] + u * hs[2]) + sag, f(1)); } q.computeVertexNormals(); var sm = new T.Mesh(q, sailM); sm.castShadow = false; sm.renderOrder = 3; g.add(sm); [[A3, hs[0]], [B3, hs[1]], [C3, hs[2]], [D3, hs[3]]].forEach(function (e) { cyl("metal", "#c9a24e", e[0][0], (e[1] + 11.4) / 2, e[0][1], 0.012, 0.012, 11.4 - e[1], 4); }); });
    var BP = [["fiddle", 1.9, 3.2], ["schefflera", 1.9, 3], ["strelitzia", 1.9, 3.1], ["monstera", 1.9, 3], ["fiddle", 2.2, 3.4], ["parlour", 1.9, 2.6], ["marble", 1.6, 2.4], ["cebu", 1.8, 2.7], ["schefflera", 2.1, 3.2], ["bambino", 1.8, 2.6]]; for (i = 0; i < 19; i++) { var e6 = BP[i % 10], back = i < 11, q7 = pol(back ? 314.5 + i * 4 : 316 + (i - 11) * 5.3, back ? 19.3 : 17.5 + (i % 2) * 0.35); potted(e6[0], q7[0], 0.08, q7[1], e6[1] * (back ? 1 : 0.72), e6[2] * (back ? 1 : 0.72)); solid.push([q7[0], q7[1], back ? 0.6 : 0.45]); }
    (function () { var q = pol(331, 16.0), k; for (k = 0; k < 4; k++) { var o4 = (k - 1.5) * 0.12; box("wood", "#fff0d2", q[0] + S(q[2]) * o4, 0.52, q[1] + C(q[2]) * o4, 2.1, 0.05, 0.105, q[2]); } [-0.8, 0.8].forEach(function (u) { box("metal", "#5d6b62", q[0] + C(q[2]) * u, 0.28, q[1] - S(q[2]) * u, 0.07, 0.44, 0.42, q[2]); }); solid.push([q[0], q[1], 2.1, 0.5, q[2], 0.6]); })();
    [321, 342].forEach(function (deg) { var q = pol(deg, 14.0); plots.push({ at: "pot", x: q[0], z: q[1], y: 0.09, yaw: q[2] + PI }); solid.push([q[0], q[1], 0.82]); });
    lantern(12.4, 3.9, -7.6, 11.4); hang(11.2, 4.4, -9.6, "asparagus", 1.6); hang(14.6, 4.7, -4.4, "burro", 1.6);

    // ── 合併、植物、光暈 ──
    Object.keys(L).forEach(function (k) {
      var n = 0, o2 = 0, G; L[k] = L[k].map(function (q) { var c9 = q.userData.c; q = q.index ? q.toNonIndexed() : q; q.userData.c = c9; n += q.attributes.position.count; return q; });
      var p = new Float32Array(n * 3), nn = new Float32Array(n * 3), uv = new Float32Array(n * 2), cc = new Float32Array(n * 3), world = k === "floor" || k === "soil" || k === "sand", src = L[k];
      src.forEach(function (q) { var ct = q.attributes.position.count, P0 = q.attributes.position.array, N0 = q.attributes.normal.array, U0 = q.attributes.uv.array, cl = q.userData.c, j; if (k !== "floor" && k !== "glow") for (j = 0; j < ct; j++) { var hx = P0[j * 3], hz = P0[j * 3 + 2], hr = Math.hypot(hx, hz); if (hr > WALL && P0[j * 3 + 1] < 11 && !(hz > 20 && Math.abs(hx) < 3.7)) { P0[j * 3] *= WALL / hr; P0[j * 3 + 2] *= WALL / hr; } } p.set(P0, o2 * 3); nn.set(N0, o2 * 3); for (j = 0; j < ct; j++) { cc[(o2 + j) * 3] = cl.r; cc[(o2 + j) * 3 + 1] = cl.g; cc[(o2 + j) * 3 + 2] = cl.b; uv[(o2 + j) * 2] = world ? P0[j * 3] * 0.24 : U0[j * 2] * (k === "wood" ? 0.5 : 1.5); uv[(o2 + j) * 2 + 1] = world ? P0[j * 3 + 2] * 0.24 : U0[j * 2 + 1] * (k === "wood" ? 0.5 : 1.5); } o2 += ct; });
      G = new T.BufferGeometry(); G.setAttribute("position", new T.BufferAttribute(p, 3)); G.setAttribute("normal", new T.BufferAttribute(nn, 3)); G.setAttribute("uv", new T.BufferAttribute(uv, 2)); G.setAttribute("color", new T.BufferAttribute(cc, 3));
      var m = new T.Mesh(G, M[k]); m.receiveShadow = k !== "glow"; m.castShadow = k !== "glow" && k !== "floor" && k !== "soil" && k !== "sand"; g.add(m);
    });
    /** 靠牆的植物：葉尖不能超過外牆。先往內移（最多 1.5 公尺，盆栽不移），還是超過才縮小 */
    var fit = function (q, pa) {
      var far = function () { var m = 0, cy = C(q[4]), sy = S(q[4]), ct = C(q[5]), st2 = S(q[5]), j; for (j = 0; j < pa.length; j += 3) { var X = pa[j], Y = pa[j + 1] * ct - pa[j + 2] * st2, Z = pa[j + 1] * st2 + pa[j + 2] * ct, X2 = X * cy + Z * sy, Z2 = -X * sy + Z * cy; m = Math.max(m, Math.hypot(q[0] + X2 * q[3], q[2] + Z2 * q[3])); } return m; };
      if (Math.hypot(q[0], q[2]) + q[3] * 1.6 < WALL - 0.3) return; var r0 = Math.hypot(q[0], q[2]), e = far() - (WALL - 0.25), t, k; if (e <= 0) return;
      if (!q.fix && q[1] < 3) { t = Math.min(1.5, e) / r0; var dg = Math.atan2(q[2], q[0]) * 180 / PI, wet = dg > 111 && dg < 171, h0 = wet ? hgt(q[0], q[2]) : 0; q[0] *= 1 - t; q[2] *= 1 - t; if (wet) q[1] += hgt(q[0], q[2]) - h0; }
      for (k = 0; k < 12 && far() > WALL - 0.2; k++) q[3] *= 0.92;
    };
    var addPlants = function () {
      if (!g.parent) return; var E = NS.eco, WH = new T.Color(1, 1, 1), W0 = w.__world,      // WH：材質和玩家種的植物共用，兩邊都要有 instanceColor，否則 r128 會讀到空的屬性
         F = A.F || (A.F = E.createField({ THREE: T, scene: W0.scene, renderer: W0.renderer, quality: W0.quality, maxItems: 1 })), m4 = new T.Matrix4(), qt = new T.Quaternion(), ev = new T.Euler(), ids = Object.keys(PL), first = "eco_pl_" + ids[0];
      return ids.reduce(function (pr, id) { return pr.then(function () { return g.parent && F.preload("eco_pl_" + id); }).then(function () { if (!g.parent) return;      // 還沒種完人就離開了
       
        var mt = F.geometryOf("eco_pl_" + id, 0).mat, im = new T.InstancedMesh(E.generators["pl_" + id](T, 0, E.defs["eco_pl_" + id].seed), mt, PL[id].length); if (mt.customDepth) im.customDepthMaterial = mt.customDepth;
        PL[id].forEach(function (q, j) { fit(q, im.geometry.attributes.position.array); ev.set(q[5], q[4], 0); m4.compose(new T.Vector3(q[0], q[1], q[2]), qt.setFromEuler(ev), new T.Vector3(q[3], q[3], q[3])); im.setMatrixAt(j, m4); im.setColorAt(j, WH); }); im.frustumCulled = false; im.castShadow = PL[id][0][3] > 1; im.receiveShadow = true; g.add(im); A.plants += PL[id].length;
        if (NS.liveNative) { g.updateWorldMatrix(true, false); PL[id].forEach(function (q, j) {                                                     // 每一株都能在佈置模式刪除：藏起那一個實例
          var mj = new T.Matrix4(), v = new T.Vector3(q[0], q[1], q[2]).applyMatrix4(g.matrixWorld), b = im.geometry.boundingBox; im.getMatrixAt(j, mj);
          NS.liveNative.add({ kind: "gh:" + id, name: E.defs["eco_pl_" + id].name, id: "gh:" + id + "@" + q[0].toFixed(2) + "," + q[1].toFixed(2) + "," + q[2].toFixed(2), x: v.x, y: v.y, z: v.z, pick: 0.25 * q[3], ring: Math.max(0.3, 0.45 * q[3]), h: Math.max(0.3, b.max.y * q[3]), root: g, room: true,
            set: function (k) { im.setMatrixAt(j, k ? new T.Matrix4().makeScale(0, 0, 0) : mj); im.instanceMatrix.needsUpdate = true; } }, c.phys); }); }
      }); }, Promise.resolve(first)).then(function () { if (!g.parent) return; A.ready = true; });
    };
    (function () {      // 育苗盤的小苗：兩片子葉
      var v = [], n = [], k; [0, PI].forEach(function (t) { var x1 = C(t), z1 = S(t); v.push(0, 0.05, 0, x1 * 0.03 - z1 * 0.016, 0.07, z1 * 0.03 + x1 * 0.016, x1 * 0.062, 0.078, z1 * 0.062, 0, 0.05, 0, x1 * 0.062, 0.078, z1 * 0.062, x1 * 0.03 + z1 * 0.016, 0.07, z1 * 0.03 - x1 * 0.016); }); v.push(-0.004, 0, 0, 0.004, 0, 0, 0, 0.055, 0); for (k = 0; k < v.length / 3; k++) n.push(0, 1, 0);
      var q = new T.BufferGeometry(); q.setAttribute("position", new T.Float32BufferAttribute(v, 3)); q.setAttribute("normal", new T.Float32BufferAttribute(n, 3)); var im = new T.InstancedMesh(q, new T.MeshStandardMaterial({ color: lin("#7cc24a"), roughness: 0.8, side: T.DoubleSide }), sprout.length), m4 = new T.Matrix4(), qt = new T.Quaternion(), up = new T.Vector3(0, 1, 0); sprout.forEach(function (s, j) { m4.compose(new T.Vector3(s[0], s[1], s[2]), qt.setFromAxisAngle(up, s[4]), new T.Vector3(s[3], s[3], s[3])); im.setMatrixAt(j, m4); }); im.frustumCulled = false; if (sprout.length) g.add(im);
    })();
    sprites.forEach(function (s) { var q = W(s[0], s[2]); c.glowSprite(q[0], g.position.y + s[1], q[1], s[3], s[4] || "#ffe2a0", s[4] ? 0.28 : 0.5); });
    c.anims.push(function (t) { uW.value = t; fogs.forEach(function (f) { var s = f.userData.s; f.position.x = s[0] + S(t * 0.12 + s[2]) * 1.2; f.position.z = s[1] + C(t * 0.1 + s[2]) * 0.9; f.material.opacity = 0.2 + 0.1 * S(t * 0.4 + s[2] * 2); }); });
    // 夜晚：吊燈的暖光（不加真的燈，用自發光）
    var warm = lin("#ffb566"), nt = -1; (c.todHooks || (c.todHooks = [])).push(function (T1) { var h = (T1 && T1.night) || 0; if (h === nt) return; nt = h; [["floor", 0.2], ["wood", 0.16], ["soil", 0.12], ["rock", 0.07], ["paint", 0.1]].forEach(function (k) { M[k[0]].emissive.copy(warm); if (M[k[0]].map && !M[k[0]].emissiveMap) { M[k[0]].emissiveMap = M[k[0]].map; M[k[0]].needsUpdate = true; } M[k[0]].emissiveIntensity = k[1] * h; }); });
    // ── 碰撞：牆（留門洞）、家具、花床；地面高度 ──
    var ph = c.phys, y = o.y;      // 外牆的碰撞在 mount（常駐）
    solid.forEach(function (s) { var q = W(s[0], s[1]); if (s.length === 3) ph.addCircleObstacle(q[0], q[1], s[2], y - 1, y + 1.1); else ph.addBoxObstacle(q[0], q[1], s[2], s[3], o.rot + s[4], y - 1, y + s[5]); });
    (c.indoors || (c.indoors = [])).push({ x: o.x, z: o.z, r: 21.5, y0: y - 1, y1: y + 42 });
    (function wait(n3) { if (w.__world && w.__world.ready) addPlants(); else if (n3 < 1200) setTimeout(wait, 250, n3 + 1); })(0);
    A.group = g; A.W = W; A.at = o; var ORD = ["nursery", "rain", "dry", "wall", "pot", "dome"]; plots = plots.map(function (p, i) { p.i = i; return p; }).sort(function (a, b) { return ORD.indexOf(a.at) - ORD.indexOf(b.at) || a.i - b.i; });      // 編號順序＝world-garden.js 的 SPOT
    A.plots = plots.map(function (p) { var q = W(p.x, p.z); return { at: p.at, x: q[0], z: q[1], y: g.position.y + p.y, yaw: o.rot + p.yaw }; });
  }
  /** 外牆碰撞常駐；室內（約 360 株植物與佈置）走近 55 公尺才建、離開 75 公尺就釋放（使用者原則：沒靠近的地點不佔記憶體） */
  function mount(c, o) {
    var A0 = PI / 2, a, i, W = function (x, z) { return [o.x + x * C(o.rot) + z * S(o.rot), o.z - x * S(o.rot) + z * C(o.rot)]; };
    var ph = c.phys, y = o.y, n2 = 48; for (i = 0; i < n2; i++) { a = A0 + (i + 0.5) / n2 * 2 * PI; if (i === 0 || i === n2 - 1) continue; var p3 = W(C(a) * 21.55, S(a) * 21.55); ph.addBoxObstacle(p3[0], p3[1], 2.95, 1.4, o.rot - a + PI / 2, y - 1, y + 45); }      // 牆厚 1.4 公尺（20.85～22.25）：外面的柱廊走道留給玩家
    A.at = o; A.W = W; if (!c.zone) return build(c, o);
    var z = c.zone({ id: "greenhouse", name: "養生溫室", build: function () { build(c, o); }, want: function (P) { var e = Math.hypot(P.x - o.x, P.z - o.z); return Math.abs(P.y - o.y) > 60 ? 0 : e < 22 ? 2 : e < (z && z.rec ? 75 : 55) ? 1 : 0; } });
  }
  /** 室內是不是還在（離開後 world-zones.js 會把整組移走） */
  function alive() { if (A.group && !A.group.parent) { A.group = null; A.plots = null; A.ready = false; A.plants = 0; } return !!A.group; }
  var A = NS.greenhouse = { mount: mount, alive: alive, build: build, gap: GAP, plants: 0, ready: false };
})(window);
