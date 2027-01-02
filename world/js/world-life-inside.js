/*!
 * world-life-inside — 圓滿村主殿室內（2027-01-02）大門通道、國際交流會館（含商務洽談工坊、全球領袖沙龍）
 *   只有 GM（網址 gm=1）看得到；life=0 關閉。world-props.js 的 lifeHall 看到 NS.lifeInside 就在大門後面留門洞、把整塊碰撞改成牆，並呼叫 mount(ctx, o)。
 *   外觀不變：主殿外牆只畫外側，所以從室內的拱窗直接看得到真實戶外，外牆不用挖窗洞。
 *   積木與材質借用 world-mind-inside.js 的 build，登記在 A.rooms（和共創村相同）；走近才建、離開就釋放（world-zones.js）。
 *   座標：主殿區域座標、單位公尺、大門在 +z、y＝0 是村莊地面、室內地面 F。角度 φ：0°＝+x、90°＝+z（大門方向）。
 *   主殿（比例 5）：前廳是圓心 (0, −3.5)、半徑 19 的半圓；後殿 x ±19.5、z −23.5～−3.5；樓板底 y＝15.5。
 *   字圖 tex/life/signs.webp、世界地圖 tex/life/land.webp 由 tools/life/signs.js 產生。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld, MI = NS && NS.mindInside, qs = new URLSearchParams(location.search); if (!MI || qs.get("gm") !== "1" || qs.get("life") === "0") return;
  var PI = Math.PI, R = PI / 180, C = Math.cos, S = Math.sin, F = 0.8, OC = -3.5, OR = 19;
  var Q = { x: 0, z: 3.5, r: 10.5 }, H = 9.4, TOP = F + H, DW = 2.35, DH = 5.4;                   // 國際交流會館；天花起點；大門通道半寬、高
  var AP = 180, AQ = 0, AW = 3.7, AD = 3.5, AH = 7.2, WH = 13.5;                                   // 左角落（商務洽談工坊）、右角落（全球領袖沙龍）的方向；凹室半寬、深、高；拱窗半角
  var WINS = [50, 130], DOORS = [226, 314], LAT = [248, 270, 292];                        // 看得到戶外的拱窗（對準外牆兩根列柱的中間）、兩扇籌備中的門、後方發光花窗
  var A = NS.lifeInside = { F: F, Q: Q, dh: 2.55 / OR, dy: 6.3 };
  var GO = "#e3b45a", GD = "#c08f42", IV = "#ffffff", CR = "#fffaf1", NV = "#1b2c50", CM = "#efe3cb", AM = "#9c7a4e", FL0 = "#fff1da";
  var tx = {}, tex = function (T, n) { if (!tx[n]) { var t = tx[n] = new T.TextureLoader().load((w.WORLD_TEX_BASE || "tex/") + "life/" + n + ".webp"); t.encoding = T.sRGBEncoding; t.anisotropy = 8; } return tx[n]; };
  var CELL = { main: [0, 0, 760, 256], biz: [0, 264, 560, 416], lead: [776, 0, 560, 416], heri: [1052, 432, 460, 196], cons: [576, 640, 460, 196], name: [1052, 640, 460, 196], ban: function (i) { return [i * 94, 700, 92, 300]; }, el: function (i) { return [576 + i * 124, 860, 120, 120]; } };
  /** 從會館中心往 φ 走到外牆的距離 */
  var out = function (phi) { var s = S(phi * R), d = Q.z - OC; return -d * s + Math.sqrt(d * d * s * s + OR * OR - d * d); };

  function hall(k) {
    var T = k.T, c = k.c, g = k.g, low = k.low, V3 = T.Vector3, V2 = T.Vector2, put = k.put, box = k.box, cyl = k.cyl, fr = k.fr, m4 = k.m4, mul = k.mul, sq = k.sq, sg = k.sg, hit = k.hit, post = k.post, shade = k.shade, pot = k.pot, j, m, a;
    A.group = g; k.M.lsign = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, map: tex(T, "signs") });
    var V = function (q) { return new V2(q[0], q[1]); }, O = m4(Q.x, F, Q.z), arcA = function (kd, col, a0, a1, y0, y1, rr) { k.arc(kd, col, Q, rr || Q.r, a0, a1, y0, y1); };
    var say = function (m, cell, x, y, z, wd) { var e = new T.PlaneGeometry(wd, wd * cell[3] / cell[2]), u = e.attributes.uv, j; for (j = 0; j < 4; j++) u.setXY(j, (cell[0] + u.getX(j) * cell[2]) / 1536, 1 - (cell[1] + (1 - u.getY(j)) * cell[3]) / 1024); put("lsign", e, mul(m, m4(x, y, z)), "#ffffff"); };
    var lathe = function (kd, col, m, L, n, t0, t1) { put(kd, new T.LatheGeometry(L.map(V), n || sg(96, 56), t0 || 0, t1 || 2 * PI), m, col); };
    var tube = function (kd, col, P, rd, close) { put(kd, new T.TubeGeometry(new T.CatmullRomCurve3(P, !!close), Math.max(4, P.length * (low ? 1 : 2)), rd, low ? 4 : 6, !!close), null, col); };
    var frame = function (m, x, y, wd, ht, t, z) { [-1, 1].forEach(function (s) { box("metal", GO, m, x + s * wd / 2, y, z || 0.03, t, ht + t, 0.05); box("metal", GO, m, x, y + s * ht / 2, z || 0.03, wd, t, 0.05); }); };
    var glowLine = function (m, x0, x1, y0, y1, z, col) { k.fade([x0, x1].map(function (x) { return new V3(x, y0, z).applyMatrix4(m); }), [x0, x1].map(function (x) { return new V3(x, y1, z).applyMatrix4(m); }), col || "#c98a48"); };

    // ══ 光的設計（匯光、照亮、圓融、圓滿）：穹頂的光落在中央，地面以日輪向外散開，蜂蜜色透光石自己發光 ══
    //   石材：03 雪白大理石＝牆、柱、地面；02 石灰華＝日輪、踢腳、柱礎；04 透光流線石＝光環、牆面光龕、地球儀基座、工坊主牆
    var M = k.M, uDay = { value: 1 }, t03 = c.realTex("marble004_diff_1k.jpg", 1), t02 = c.realTex("travertine001_diff_1k.jpg", 1);
    k.tone[0] = 1.1; k.tone[1] = 1.17; k.tone[2] = 1.4;
    k.TEXD.marble = 0.2; M.marble = k.std({ map: t03, roughness: low ? 0.7 : 0.28, envMapIntensity: 0.5 }, 1.4, 0.7); k.TEXD.trav = 0.3; M.trav = k.flow(k.std({ map: t02, roughness: low ? 0.6 : 0.3, envMapIntensity: 0.55 }, 1.6, 1), "lifeTrav", "diffuseColor.rgb=mix(vec3(.60,.40,.21)*vColor.rgb,diffuseColor.rgb*1.5,.34);");
    k.TEXD.floor = 0.17; M.floor = k.flow(k.std({ map: t03, roughness: low ? 0.5 : 0.16, envMapIntensity: 0.7 }, 1.35, 0.8), "lifeSlab", "{vec2 p=vQ/.17;float d=length(p);}");
    k.TEXD.onyx = 1; M.onyx = k.flow(new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: T.DoubleSide }), "lifeOnyx", "{vec2 p=vQ*vec2(1.,.62);float a=wn(p*.9+3.),b=wn(p*2.3+a*3.),e=wn(p*5.+b*3.),h=p.y*1.5+p.x*.7+a*2.6+b*.7;float v=.5+.5*sin(h*3.1416),ln=pow(1.-abs(fract(h*1.5+e*.25)*2.-1.),6.),l2=pow(1.-abs(fract(h*3.3+b*.6)*2.-1.),9.);vec3 o=mix(vec3(.80,.50,.21),vec3(1.,.80,.50),smoothstep(.1,.9,v*.55+e*.25+a*.3));o=mix(o,vec3(1.,.95,.82),ln*.5);o=mix(o,vec3(.60,.32,.12),l2*.35*smoothstep(.45,.8,b));o*=.95+.05*sin(uW*.5+p.y*1.5);diffuseColor.rgb*=o;}");
    k.flat("floor", FL0, Q, 0, Q.r + 0.3, F); [[9.35, 9.9], [5.75, 5.95]].forEach(function (e) { k.flat("trav", "#f3d3a0", Q, e[0], e[1], F + 0.012); }); k.flat("onyx", "#f2e2c8", Q, 5.22, 5.56, F + 0.014);
    [9.9, 9.35, 9.1, 5.95, 5.75, 5.6, 5.18, 4.95].forEach(function (e) { k.flat("metal", GO, Q, e - 0.02, e + 0.02, F + 0.02); });
    // 日輪：長短相間的光芒，石灰華鑲金邊
    for (j = 0; j < 32; j++) { var lg = j % 2 === 0, r0 = 6.05, r1 = lg ? 9.0 : 7.7, wd = lg ? 0.3 : 0.2, rm = r0 + (r1 - r0) * 0.3, kite = function (kd, col, e, y) { var sh = new T.Shape([[0, -(r0 + e)], [wd - e, -rm], [0, -(r1 - e * 2.5)], [-(wd - e), -rm]].map(function (q) { return V([q[0], -q[1]]); })); put(kd, new T.ShapeGeometry(sh).rotateX(-PI / 2), m4(Q.x, F + y, Q.z, j * PI / 16), col); }; kite("metal", GO, 0, 0.011); kite("trav", lg ? "#f6d29a" : "#fff0d6", 0.03, 0.018); }
    k.halo2 = function (r0, r1, col) { k.arcFade(Q, r0, r1, 0, 360, F + 0.03, F + 0.03, col); }; k.halo2(5.56, 6.3, "#6a4212"); k.halo2(5.22, 4.5, "#6a4212");
    (function () {      // 世界地圖：金色陸地鑲在地面（圓盤內）
      var mt = k.std({ vertexColors: false, color: new T.Color("#b57a1a").convertSRGBToLinear(), map: tex(T, "land"), transparent: true, alphaTest: 0.35, roughness: 0.45, metalness: 0.15, envMapIntensity: 0.4 }, 1.5), e = new T.PlaneGeometry(9.5, 4.9), u = e.attributes.uv, n; for (n = 0; n < 4; n++) u.setY(n, 0.17 + u.getY(n) * 0.8);
      var me = new T.Mesh(e, mt); me.rotation.x = -PI / 2; me.position.set(0, F + 0.016, Q.z + 0.55); me.receiveShadow = true; g.add(me);
      for (n = -2; n <= 2; n++) box("metal", "#e3c285", O, 0, 0.009, 0.55 + n * 1.2, 2 * Math.sqrt(4.9 * 4.9 - Math.pow(0.55 + n * 1.2, 2)), 0.006, 0.012);
    })();

    // ══ 牆面：下段護牆板、上段金框，柱子分隔 ══
    var plane = function (kd, col, m, x, y, z, wd, ht) { var e = new T.PlaneGeometry(wd, ht), u = e.attributes.uv, n; put(kd, e, mul(m, m4(x, y, z)), col); };
    var dh = Math.asin(DW / Q.r) / R, wa = Math.asin(AW / Q.r) / R, panel = function (a0, a1) {
      if (a1 - a0 < 0.4) return; arcA("marble", CR, a0, a1, F, TOP); k.band("trav", "#f0d2a4", Q, Q.r, a0, a1, F, F + 0.32, 0.09); k.band("metal", GO, Q, Q.r, a0, a1, F + 0.32, F + 0.37, 0.1); k.ringHit(Q, Q.r, a0, a1, H);
      var hw = Q.r * S((a1 - a0) / 2 * R) - 0.3, f = fr(Q, (a0 + a1) / 2, Q.r * C((a1 - a0) / 2 * R) - 0.02); if (hw > 0.35) { frame(f, 0, 1.3, hw * 2, 1.35, 0.04); frame(f, 0, 5.4, hw * 2, 6.2, 0.05); if (hw > 0.5) { var ow = Math.min(hw * 2 - 0.5, 1.1); plane("onyx", "#d9c6a8", f, 0, 5.4, 0.035, ow, 5.5); frame(f, 0, 5.4, ow + 0.05, 5.55, 0.06, 0.05); [-1, 1].forEach(function (sd) { k.fade([5.4 - 2.7, 5.4 + 2.7].map(function (y) { return new V3(sd * ow / 2, y, 0.045).applyMatrix4(f); }), [5.4 - 2.7, 5.4 + 2.7].map(function (y) { return new V3(sd * (ow / 2 + 0.55), y, 0.045).applyMatrix4(f); }), "#5a3a14"); }); } }
    };
    var cut = [[90 - dh, 90 + dh], [AP - wa, AP + wa], [360 - wa, 360 + wa]].concat(WINS.map(function (q) { return [q - WH, q + WH]; }), DOORS.map(function (q) { return [q - 8, q + 8]; }), LAT.map(function (q) { var h = q === 270 ? 13 : 8; return [q - h, q + h]; })).sort(function (p, q) { return p[0] - q[0]; });
    cut.forEach(function (q, n) { panel(q[1], n + 1 < cut.length ? cut[n + 1][0] : cut[0][0] + 360); });
    /** 拱形開口的平面牆（弦面）：回傳座標 f（z＝0 是牆面、往外是 −z）、開口輪廓 p */
    var archWall = function (ph, wh, hw, y0, y1) {
      var f = fr(Q, ph, Q.r * C(wh * R)), W = Q.r * S(wh * R), p = k.archPts(hw, y0, y1, hw - 0.01), sh = new T.Shape([[-W, 0], [W, 0], [W, H], [-W, H]].map(V)); sh.holes.push(new T.Path(p.map(V))); put("marble", new T.ShapeGeometry(sh), f.clone(), CR);
      tube("metal", GO, p.slice(1).concat([p[0]]).map(function (q) { return new V3(q[0], q[1], 0.02).applyMatrix4(f); }), 0.07); tube("marble", "#fff7e6", p.slice(1).concat([p[0]]).map(function (q) { var d = 0.17; return new V3(q[0] + (q[1] > y1 - hw ? q[0] / hw * d : Math.sign(q[0]) * d), q[1] + Math.max(0, (q[1] - y1 + hw) / hw) * d, 0.03).applyMatrix4(f); }), 0.1);
      put("metal", sq(0.34, 0.5, 0.2, 0.6, 10), mul(f, m4(0, y1 + 0.2, 0.08)), GO); k.ringHit(Q, Q.r, ph - wh, ph + wh, H); return { f: f, p: p };
    };
    /** 金色窗櫺：直條、橫條、拱頂放射與圓環 */
    var lattice = function (f, hw, y0, y1, z) { var yc = y1 - hw, B = function (x, y, wd, ht, rz) { box("metal", GO, f, x, y, z, wd, ht, 0.05, 0, 0, rz); }; B(0, (y0 + y1) / 2, 0.055, y1 - y0); [-0.5, 0.5].forEach(function (s) { B(s * hw, (y0 + yc) / 2, 0.035, yc - y0); }); for (var y = y0 + 1.25; y < yc - 0.3; y += 1.25) B(0, y, hw * 2, 0.035); B(0, yc, hw * 2, 0.06);
      [0.3, 0.62].forEach(function (e) { put("metal", new T.TorusGeometry(hw * e, 0.022, 4, sg(28, 16), PI), mul(f, m4(0, yc, z)), GO); }); for (var i = 1; i < 6; i++) { var t = i / 6 * PI; B(C(t) * hw * 0.65, yc + S(t) * hw * 0.65, hw * 0.7, 0.028, t); } };
    // 看得到戶外的拱窗：窗洞往外延伸到主殿外牆
    WINS.forEach(function (ph) {
      var hw = 1.95, y0 = 0.55, y1 = 7.9, q = archWall(ph, WH, hw, y0, y1), f = q.f, p = q.p, dp = Math.min(out(ph - 6), out(ph + 6)) - Q.r - 0.25, P = [], N = [], ix = [], n = p.length, i;
      for (i = 0; i < n; i++) { var a = p[i], b = p[(i + 1) % n], tx0 = b[0] - a[0], ty = b[1] - a[1], L = Math.hypot(tx0, ty) || 1, nx = -ty / L, ny = tx0 / L, o = P.length / 3; P.push(a[0], a[1], 0, b[0], b[1], 0, b[0], b[1], -dp, a[0], a[1], -dp); for (var u = 0; u < 4; u++) N.push(nx, ny, 0); ix.push(o, o + 1, o + 2, o, o + 2, o + 3); }
      var e = new T.BufferGeometry(); e.setAttribute("position", new T.Float32BufferAttribute(P, 3)); e.setAttribute("normal", new T.Float32BufferAttribute(N, 3)); e.setAttribute("uv", new T.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); e.setIndex(ix); put("paint", e, f.clone(), "#f3e3c4");
      put("glass", new T.ShapeGeometry(new T.Shape(p.map(V))), mul(f, m4(0, 0, -0.25)), "#eaf6ff"); lattice(f, hw, y0, y1, -0.2); box("marble", "#fff4df", f, 0, y0 - 0.06, 0.06, hw * 2 + 0.5, 0.14, 0.42); [-1.35, 1.35].forEach(function (x, n) { pot(f, x, y0, -0.75, 1.5, null, n ? "broad" : "fern"); });
    });
    // 後方發光花窗（窗後是之後的樓梯與兩館，所以用發光玻璃）
    var skyU = { value: new T.Color("#bcdcff") }, pane = new T.MeshBasicMaterial({ toneMapped: false, map: k.ctex(k.canvas("lfPane", 256, function (q, n) { var gr = q.createLinearGradient(0, 0, 0, n); gr.addColorStop(0, "#9fc4f2"); gr.addColorStop(0.55, "#e6f0fb"); gr.addColorStop(1, "#fff0d0"); q.fillStyle = gr; q.fillRect(0, 0, n, n); q.fillStyle = "rgba(255,255,255,.5)"; for (var i = 0; i < 26; i++) { q.beginPath(); q.ellipse((i * 97) % n, n * 0.25 + (i * 53) % (n * 0.45), 22 + i % 5 * 7, 8 + i % 3 * 3, 0, 0, 7); q.fill(); } }), 0) });
    LAT.forEach(function (ph) { var mid = ph === 270, hw = mid ? 1.85 : 1.05, y0 = 0.55, y1 = mid ? 7.0 : 6.9, q = archWall(ph, mid ? 13 : 8, hw, y0, y1), e = new T.ShapeGeometry(new T.Shape(q.p.map(V))), u = e.attributes.uv, i; for (i = 0; i < u.count; i++) u.setXY(i, (u.getX(i) + hw) / hw / 2, (u.getY(i) - y0) / (y1 - y0)); var me = new T.Mesh(e, pane); q.f.clone().multiply(m4(0, 0, -0.22)).decompose(me.position, me.quaternion, me.scale); g.add(me); lattice(q.f, hw, y0, y1, -0.14); box("marble", "#fff4df", q.f, 0, y0 - 0.06, 0.02, hw * 2 + 0.5, 0.14, 0.4); glowLine(q.f, -hw, hw, 0.45, -0.02, 0.24, "#8a6a40"); });
    // 兩扇籌備中的門
    DOORS.forEach(function (ph, n) { var q = archWall(ph, 8, 1.1, 0.02, 4.6), f = q.f; put("wood", new T.ShapeGeometry(new T.Shape(q.p.map(V))), mul(f, m4(0, 0, -0.14)), "#8a5a34"); box("metal", GO, f, 0, 2.2, -0.11, 0.04, 4.3, 0.04); [-1, 1].forEach(function (s) { frame(f, s * 0.54, 1.15, 0.72, 1.5, 0.03, -0.1); frame(f, s * 0.54, 2.75, 0.72, 1.3, 0.03, -0.1); put("metal", new T.SphereGeometry(0.055, 10, 8), mul(f, m4(s * 0.13, 1.5, -0.06)), GO); }); say(f, n ? CELL.cons : CELL.heri, 0, 5.75, 0.12, 2.5); });

    // ══ 柱子：大理石柱身、金色柱頭與柱礎 ══
    var column = function (ph, d) { var m = fr(Q, ph, d || Q.r - 0.36), h = H - 0.5; lathe("marble", IV, mul(m, m4(0, 0, 0)), [[0.37, 0.5], [0.365, h * 0.4], [0.33, h - 0.55]], sg(24, 14)); lathe("trav", "#f5dcb4", m, [[0.52, 0], [0.52, 0.2], [0.47, 0.24]], sg(24, 14)); lathe("metal", GO, m, [[0.47, 0.22], [0.49, 0.3], [0.44, 0.37], [0.42, 0.46], [0.37, 0.52]], sg(24, 14));
      lathe("metal", GO, m, [[0.33, h - 0.62], [0.375, h - 0.57], [0.335, h - 0.52], [0.36, h - 0.3], [0.5, h - 0.02], [0.44, h]], sg(24, 14)); for (var i = 0; i < 8; i++) { var t = i * PI / 4; put("metal", sq(0.17, 0.4, 0.1, 0.9, 8), mul(m, m4(S(t) * 0.42, h - 0.24, C(t) * 0.42, t, 0.28)), "#eac27a"); } box("marble", "#fff4de", m, 0, h + 0.07, 0, 1.06, 0.14, 1.06); post(m, 0, 0, 0.5, H); k.sconce(m, 0, 3.0, 0.33); };
    var CPH = [[90 - dh - 3.4], [90 + dh + 3.4], [33.8], [66.2], [113.8], [146.2], [AP - wa - 2.6], [AP + wa + 2.6], [360 - wa - 2.6], [wa + 2.6], [215], [325], [237], [303], [259 - 2.0], [281 + 2.0]].map(function (q) { return q[0]; }); CPH.forEach(function (q) { column(q); });

    // ══ 楣樑、天花、玻璃圓頂（外觀是石造圓頂，室內做成發光天頂，跟著時段變色） ══
    k.band("marble", "#fff3dc", Q, Q.r + 0.02, 0, 360, TOP - 0.5, TOP - 0.34, 0.62); k.arc("paint", NV, Q, Q.r - 0.5, 0, 360, TOP - 0.34, TOP + 0.2); k.band("metal", GO, Q, Q.r - 0.48, 0, 360, TOP - 0.36, TOP - 0.3, 0.07); k.band("metal", GO, Q, Q.r - 0.48, 0, 360, TOP + 0.18, TOP + 0.26, 0.1); for (j = 0; j < (low ? 36 : 72); j++) put("metal", new T.TorusGeometry(0.11, 0.014, 3, 10), mul(fr(Q, j * (low ? 10 : 5), Q.r - 0.515), m4(0, H - 0.07, 0)), GO);
    k.band("marble", "#fff6e4", Q, Q.r - 0.46, 0, 360, TOP + 0.26, TOP + 0.5, 0.45); k.flat("marble", "#fdf0d8", Q, 8.3, Q.r, TOP + 0.5, true); lathe("metal", GO, m4(Q.x, TOP + 0.5, Q.z), [[8.42, 0.02], [8.34, -0.08], [8.22, -0.06], [8.18, 0.06]]); k.arcFade(Q, 8.35, 9.6, 0, 360, TOP + 0.49, TOP + 0.49, "#b0702c"); k.arcFade(Q, Q.r - 0.52, Q.r - 0.52, 0, 360, TOP - 0.52, TOP - 2.4, "#7a4f20");
    for (j = 0; j < 24; j++) cyl("glow", "#fff0d0", fr(Q, j * 15, 9.15), 0, H + 0.49, 0, 0.07, 0.07, 0.02, 10);
    var DR = 8.2, DHt = 4.3, D0 = TOP + 0.52, dm = function (t) { return [DR * C(t), DHt * S(t)]; }, sky = new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, side: T.BackSide, map: k.ctex(k.canvas("lfSky", 512, function (q, n) { var i, l = q.createLinearGradient(0, 0, 0, n); l.addColorStop(0, "#153f9e"); l.addColorStop(0.45, "#2a68cc"); l.addColorStop(0.8, "#5fa2ec"); l.addColorStop(1, "#a9d2f6"); q.fillStyle = l; q.fillRect(0, 0, n, n); q.fillStyle = "rgba(255,255,255,.10)"; for (i = 0; i < 90; i++) { q.beginPath(); q.ellipse((i * 167) % n, n * 0.35 + (i * 71) % (n * 0.6), 20 + i % 7 * 9, 7 + i % 4 * 4, 0, 0, 7); q.fill(); } q.strokeStyle = "rgba(226,184,104,.95)"; q.lineWidth = 3; for (i = 0; i <= 4; i++) { q.beginPath(); q.moveTo(i * n / 4, 0); q.lineTo(i * n / 4, n); q.stroke(); } for (i = 1; i < 8; i++) { q.beginPath(); q.moveTo(0, i * n / 8); q.lineTo(n, i * n / 8); q.stroke(); } q.lineWidth = 2.5; [0.8125, 0.5625, 0.3125].forEach(function (v, w2) { for (i = 0; i < 4; i++) { var X = (i + 0.5) * n / 4, Y = n * v, rr = n / 18, a, z2; q.fillStyle = ["rgba(20,60,160,.5)", "rgba(255,214,120,.5)", "rgba(20,60,160,.55)"][w2]; q.beginPath(); q.arc(X, Y, rr, 0, 7); q.fill(); q.stroke(); for (z2 = 0; z2 < 8; z2++) { a = z2 * PI / 4; q.beginPath(); q.moveTo(X, Y); q.lineTo(X + C(a) * rr, Y + S(a) * rr); q.stroke(); } } }); })) });
    sky.map.repeat.set(12, 1); var dL = []; for (j = 0; j <= 14; j++) { var e0 = dm(j / 14 * PI / 2 * 0.94); dL.push(new V2(e0[0], e0[1])); } var dome = new T.Mesh(new T.LatheGeometry(dL, sg(72, 48)), sky); dome.position.set(Q.x, D0, Q.z); g.add(dome);
    for (j = 0; j < 12; j++) { a = j * 30 * R; var P = [], i; for (i = 0; i <= 8; i++) { var d = dm(i / 8 * PI / 2 * 0.95); P.push(new V3(Q.x + C(a) * (d[0] - 0.06), D0 + d[1] - 0.05, Q.z + S(a) * (d[0] - 0.06))); } tube("metal", GO, P, 0.085); } [0.36, 0.72].forEach(function (t) { var d = dm(t * PI / 2); lathe("metal", GO, m4(Q.x, D0 + d[1], Q.z), [[d[0], 0.05], [d[0] - 0.11, 0], [d[0], -0.05]]); }); lathe("metal", GO, m4(Q.x, D0 + DHt - 0.1, Q.z), [[0.95, 0.06], [0.9, -0.1], [0.5, -0.14], [0.14, -0.3], [0.001, -0.42]], 28);
    (c.todHooks || (c.todHooks = [])).push(function (q) { var h = (q && q.night) || 0, dk = q && q.haze > 0.3 ? 1 - h : 0; sky.color.setRGB(1.0 - 0.8 * h + 0.06 * dk, 0.98 - 0.72 * h - 0.26 * dk, 1.0 - 0.5 * h - 0.4 * dk); pane.color.setRGB(0.95 - 0.5 * h, 0.95 - 0.58 * h - 0.14 * dk, 0.95 - 0.45 * h - 0.3 * dk); });

    // ══ 匯光：穹頂正中落下的光束，落在世界地圖上（夜晚轉成淡淡月白） ══
    var add = function (geo, mt, mx, ro) { var e = new T.Mesh(geo, mt); e.applyMatrix4(mx); e.renderOrder = ro; g.add(e); return e; }, uT = { value: new T.Color("#ffdc9a") }, bm = function (code) { return new T.ShaderMaterial({ uniforms: { uW: k.uW, uT: uT }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, vertexShader: "varying vec2 vQ;varying vec3 vN;varying vec3 vE;void main(){vQ=uv;vec4 e=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vE=normalize(-e.xyz);gl_Position=projectionMatrix*e;}", fragmentShader: "uniform float uW;uniform vec3 uT;varying vec2 vQ;varying vec3 vN;varying vec3 vE;void main(){float f;" + code + "gl_FragColor=vec4(uT*f,1.);\n#include <encodings_fragment>\n}" }); };
    add(new T.CylinderGeometry(0.75, 3.9, H + DHt - 0.6, sg(48, 28), 1, true), bm("float e=abs(dot(normalize(vN.xz+1e-4),normalize(vE.xz)));f=pow(e,2.2)*(.45+.55*vQ.y)*smoothstep(0.,.25,vQ.y)*(.62+.38*sin(vQ.x*75.4+uW*.12)*sin(vQ.x*31.4-uW*.07))*.055;"), m4(Q.x, F + (H + DHt - 0.6) / 2, Q.z), 4); add(new T.CircleGeometry(5.0, sg(48, 32)), bm("float d=length(vQ-.5)*2.;f=pow(max(0.,1.-d),1.5)*" + (low ? ".07" : ".2") + ";"), m4(Q.x, F + 0.034, Q.z, 0, -PI / 2), 3);
    c.todHooks.push(function (q) { var h = (q && q.night) || 0; uT.value.setRGB(1 - 0.72 * h, 0.78 - 0.42 * h, 0.45 - 0.02 * h); M.onyx.color.setScalar(1 + 0.12 * h); });
    // 亮面地板倒影：進來時拍一次室內（和共創村同一套）；低畫質不做
    if (!low) (function () {
      var rt = new T.WebGLCubeRenderTarget(256, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), p = k.wp(Q.x, Q.z + 3.2), oy = k.o.y, q0 = k.wp(Q.x, Q.z); rt.texture.encoding = T.LinearEncoding;
      var U = { tC: { value: rt.texture }, uC: { value: new V3(p[0], oy + F + 2.2, p[1]) }, uO: { value: new V3(q0[0], oy, q0[1]) }, uK: { value: 0 } }, mt = new T.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, vertexShader: "varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}",
        fragmentShader: "uniform samplerCube tC;uniform vec3 uC,uO;uniform float uK;varying vec3 vW;vec3 tap(vec3 h){float b=.8+1.5*smoothstep(4.,13.,length(vW.xz-uC.xz)),k=.022+.03*(b-.8);vec3 s=vec3(1.,0.,-1.)*length(h)*k;return(textureCube(tC,h,b).rgb*2.+textureCube(tC,h+s.xyz,b).rgb+textureCube(tC,h+s.zyx,b).rgb+textureCube(tC,h+s.yxy,b).rgb+textureCube(tC,h+s.yzy,b).rgb)/6.;}void main(){vec3 v=normalize(vW-cameraPosition),r=vec3(v.x,-v.y,v.z);vec2 a=vW.xz-uO.xz;float A=dot(r.xz,r.xz)+1e-5,B=dot(a,r.xz),D=B*B-A*(dot(a,a)-" + (Q.r * Q.r).toFixed(1) + "),tw=(-B+sqrt(max(D,0.)))/A,tc=" + (H + 2.2).toFixed(1) + "/max(r.y,.001);vec3 col=tap(vW-uC+r*min(tw,tc));float f=pow(1.-clamp(-v.y,0.,1.),2.);gl_FragColor=vec4(col,(.1+.58*f)*uK);}" });
      var me = add(new T.CircleGeometry(Q.r - 0.15, 72), mt, m4(Q.x, F + 0.028, Q.z, 0, -PI / 2), 2); (c.mirrors || (c.mirrors = [])).push({ pos: U.uC.value, rt: rt, mesh: me, uK: U.uK, tP: { value: null }, uP: { value: 0 }, r: 0, top: oy + F, face: 0, noCast: true, low: true });
    })();
    // 明暗層次：牆腳、柱腳、楣樑下、天花外緣的暗部，合併成一次繪製
    M.gloom = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: T.MultiplyBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false });
    var gloom = function (q, r0, r1, v0, v1, ya, yb) { var n = q === Q ? sg(72, 44) : 18, P = [], N = [], U2 = [], CC = [], ix = [], u; for (u = 0; u <= n; u++) { var t = u / n * 2 * PI; [[r0, v0, ya], [r1, v1, yb == null ? ya : yb]].forEach(function (e) { P.push(q.x + C(t) * e[0], e[2], q.z + S(t) * e[0]); N.push(0, 1, 0); U2.push(0, 0); CC.push(e[1], e[1] * (0.94 + 0.06 * e[1]), e[1] * (0.85 + 0.15 * e[1])); }); if (u < n) ix.push(u * 2, u * 2 + 1, u * 2 + 2, u * 2 + 1, u * 2 + 3, u * 2 + 2); } var e = new T.BufferGeometry(); e.setAttribute("position", new T.Float32BufferAttribute(P, 3)); e.setAttribute("normal", new T.Float32BufferAttribute(N, 3)); e.setAttribute("uv", new T.Float32BufferAttribute(U2, 2)); e.setAttribute("color", new T.Float32BufferAttribute(CC, 3)); e.setIndex(ix); put("gloom", e, null, "#ffffff"); };
    gloom(Q, Q.r, 8.4, 0.5, 1, F + 0.036); gloom(Q, Q.r - 0.02, Q.r - 0.55, 0.45, 1, TOP - 0.52); gloom({ x: 0, z: Q.z - 4.1 }, 2.0, 2.9, 0.5, 1, F + 0.037); CPH.forEach(function (ph) { var t = ph * R; gloom({ x: Q.x + C(t) * (Q.r - 0.36), z: Q.z + S(t) * (Q.r - 0.36) }, 0.5, 1.15, 0.45, 1, F + 0.038); });

    // ══ 大門通道 ══
    (function () {
      var z0 = Q.z + Q.r * C(dh * R) - 0.02, z1 = 18.35, L = z1 - z0, zc = (z0 + z1) / 2, M0 = m4(0, F, zc), p = k.archPts(DW - 0.12, 0, DH, 1.9), f = fr(Q, 90, Q.r * C(dh * R)); box("marble", FL0, M0, 0, -0.02, 0, DW * 2 + 0.2, 0.04, L + 0.5); box("paint", AM, M0, 0, 0.006, 0, 0.7, 0.012, L); [-0.37, 0.37].forEach(function (x) { box("metal", GO, M0, x, 0.01, 0, 0.03, 0.014, L); });
      [-1, 1].forEach(function (s) { box("marble", CR, M0, s * (DW + 0.1), DH / 2 + 0.1, 0, 0.2, DH + 0.2, L); frame(mul(M0, m4(s * (DW - 0.01), 0, 0, -s * PI / 2)), 0, 2.6, L - 1.2, 3.8, 0.045); k.sconce(mul(M0, m4(s * (DW - 0.01), 0, 0, -s * PI / 2)), 0, 2.7, 0.02); hit(M0, s * (DW + 0.2), 0, 0.4, L + 0.4, 6); }); box("marble", "#fbeed6", M0, 0, DH + 0.12, 0, DW * 2 + 0.4, 0.16, L); box("glow", "#ffeecb", M0, 0, DH + 0.03, 0, 0.5, 0.02, L - 1);
      var sh = new T.Shape([[-DW, 0], [DW, 0], [DW, H], [-DW, H]].map(V)); sh.holes.push(new T.Path(p.map(V))); var e = new T.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: false }); put("marble", e, mul(f, m4(0, 0, -0.3)), CR); tube("metal", GO, p.slice(1).concat([p[0]]).map(function (q) { return new V3(q[0], q[1], 0.02).applyMatrix4(f); }), 0.08); say(f, CELL.name, 0, 6.75, 0.08, 3.2);
    })();

    // ══ 主牌匾：掛在中央花窗上方 ══
    m = fr(Q, 270, Q.r - 0.95); say(m, CELL.main, 0, 8.12, 0.06, 6.0); box("paint", "#101b33", m, 0, 7.89, 0.0, 5.75, 1.38, 0.08); [-2.3, 2.3].forEach(function (x) { cyl("metal", GO, m, x, 8.95, 0, 0.018, 0.018, 0.9, 6); });
    // 深藍直幅：掛在柱面前
    [[237, 0], [257, 1], [283, 4], [303, 5], [215, 2], [325, 3]].forEach(function (q) { m = fr(Q, q[0], Q.r - 0.86); say(m, CELL.ban(q[1]), 0, 5.5, 0.03, 0.86); box("metal", GO, m, 0, 6.93, 0.03, 1.02, 0.035, 0.035); [-0.51, 0.51].forEach(function (x) { put("metal", new T.SphereGeometry(0.04, 8, 6), mul(m, m4(x, 6.93, 0.03)), GO); }); });

    // ══ 旗列：五村五元素旗與學院旗 ══
    var FL = ["#2f8fd0", "#3f9a58", "#7a5cc0", "#d2552f", "#e9b93c", NV], flag = function (m, i) {
      cyl("metal", GO, m, 0, 1.55, 0, 0.022, 0.026, 3.1, 8); cyl("metal", GD, m, 0, 0.04, 0, 0.17, 0.2, 0.08, 18); put("metal", sq(0.1, 0.22, 0.1, 1, 8), mul(m, m4(0, 3.2, 0)), "#f0cf8a");
      var e = new T.PlaneGeometry(0.62, 1.5, low ? 5 : 9, low ? 4 : 8), p = e.attributes.position, n; for (n = 0; n < p.count; n++) { var u = p.getX(n) / 0.62 + 0.5, v = 0.5 - p.getY(n) / 1.5, wv = S(u * 11 + v * 1.5) * 0.05 * (0.3 + v); p.setXYZ(n, 0.03 + u * (0.5 - v * 0.08), 2.95 - v * 1.5 - u * (0.42 - 0.25 * v), wv); } e.computeVertexNormals(); put("paint", e, m.clone(), FL[i]); say(m, CELL.el(i), 0.25, 2.06, 0.1, 0.36); [-1].forEach(function () { say(mul(m, m4(0, 0, 0, PI)), CELL.el(i), -0.25, 2.06, 0.1, 0.36); });
    };
    [259.5, 280.5].forEach(function (b, s) { for (j = 0; j < 3; j++) { var ph = s ? b + 3 + j * 5.4 : b - 3 - j * 5.4, f = fr(Q, ph, 8.75); flag(mul(f, m4(-0.2, 0, 0)), s ? j + 3 : j); post(f, -0.2, 0, 0.22, 1); } });

    // ══ 家具積木 ══
    var gold = "#d7b069", cush = function (m, x, y, z, ry, col) { put("paint", sq(0.4, 0.38, 0.15, 0.5, 12), mul(m, m4(x, y, z, ry, -0.25)), col); };
    /** 弧形沙發：圓心在 m 原點、坐面朝圓心；rr＝坐面內緣半徑；a0～a1 是角度（0°＝+x、90°＝+z） */
    var sofa = function (m, rr, a0, a1, cols) {
      var t0 = (90 - a1) * R, tl = (a1 - a0) * R, n = Math.max(6, Math.ceil((a1 - a0) / (low ? 12 : 7))), A1 = function (kd, col, L) { lathe(kd, col, m.clone(), L, n, t0, tl); };
      A1("metal", gold, [[rr + 0.06, 0.1], [rr + 0.02, 0.1], [rr + 0.02, 0.17], [rr + 0.06, 0.17]]); A1("paint", CM, [[rr + 0.08, 0.06], [rr + 0.05, 0.17], [rr, 0.24], [rr, 0.38], [rr + 0.05, 0.45], [rr + 0.16, 0.475], [rr + 0.66, 0.46], [rr + 0.7, 0.6], [rr + 0.76, 0.83], [rr + 0.85, 0.89], [rr + 0.95, 0.87], [rr + 1.0, 0.78], [rr + 0.98, 0.06]]); A1("metal", gold, [[rr + 0.985, 0.17], [rr + 1.02, 0.17], [rr + 1.02, 0.1], [rr + 0.985, 0.1]]);
      [a0, a1].forEach(function (b, s) { var f = mul(m, m4(C(b * R) * (rr + 0.5), 0, S(b * R) * (rr + 0.5), -b * R)); put("paint", sq(1.06, 0.6, 0.24, 0.35, 14), mul(f, m4(0, 0.36, 0)), CM); box("metal", gold, f, 0, 0.1, 0, 1.0, 0.05, 0.2); });
      var ct = Math.round((a1 - a0) * R * rr / 0.62); for (var i = 0; i < ct; i++) { var b = a0 + (a1 - a0) * (i + 0.7) / (ct + 0.4), f = mul(m, m4(C(b * R) * (rr + 0.6), 0.66, S(b * R) * (rr + 0.6), -b * R - PI / 2)); put("paint", sq(0.42, 0.4, 0.15, 0.5, 12), mul(f, m4(0, 0, 0, 0, -0.28, (i % 2 ? 0.1 : -0.08))), (cols || [NV, "#c9973f", "#ead8b4"])[i % 3]); }
      for (i = a0 + 6; i < a1; i += 12) post(mul(m, m4(C(i * R) * (rr + 0.55), 0, S(i * R) * (rr + 0.55))), 0, 0, 0.5, 0.9);
    };
    var armchair = function (m) { put("paint", sq(0.84, 0.32, 0.8, 0.35, 14), mul(m, m4(0, 0.3, 0)), CM); put("paint", sq(0.66, 0.16, 0.66, 0.4, 14), mul(m, m4(0, 0.47, 0.06)), "#e8d4ae"); put("paint", sq(0.86, 0.74, 0.22, 0.4, 14), mul(m, m4(0, 0.66, -0.36, 0, -0.1)), CM); [-1, 1].forEach(function (s) { put("paint", sq(0.18, 0.4, 0.78, 0.4, 12), mul(m, m4(s * 0.4, 0.48, -0.02)), CM); box("metal", gold, m, s * 0.4, 0.15, 0, 0.19, 0.035, 0.76); [-0.3, 0.3].forEach(function (z) { cyl("metal", gold, m, s * 0.34, 0.07, z, 0.03, 0.018, 0.14, 8); }); }); cush(m, 0, 0.72, -0.18, 0.1, "#c9973f"); shade(m, 0, 0, 1.3, 1.3); post(m, 0, 0, 0.44, 0.9); };
    var table = function (m, rad, h) { cyl("marble", "#fff6e6", m, 0, h, 0, rad, rad, 0.05, 36); lathe("metal", gold, m, [[rad, h - 0.035], [rad + 0.02, h], [rad, h + 0.03]], sg(36, 22)); lathe("metal", gold, m, [[rad * 0.8, 0.02], [rad * 0.82, 0.06]], sg(36, 22)); var n = low ? 10 : 18; for (var i = 0; i < n; i++) { var t = i / n * 2 * PI; cyl("metal", gold, m, C(t) * rad * 0.8, h / 2, S(t) * rad * 0.8, 0.012, 0.012, h, 5); } shade(m, 0, 0, rad * 2.7, rad * 2.7); post(m, 0, 0, rad, h + 0.3); };
    var book = function (m, x, y, z, ry, col) { box("paint", col || NV, m, x, y + 0.025, z, 0.3, 0.05, 0.22, ry); box("metal", gold, m, x, y + 0.052, z, 0.1, 0.004, 0.1, ry + 0.78); };
    var lamp = function (m, x, y, z, e) { lathe("metal", gold, mul(m, m4(x, y, z)), [[0.1 * e, 0], [0.1 * e, 0.03 * e], [0.03 * e, 0.06 * e], [0.06 * e, 0.17 * e], [0.025 * e, 0.28 * e], [0.015 * e, 0.4 * e]], 14); lathe("glow", "#ffe9c2", mul(m, m4(x, y, z)), [[0.19 * e, 0.34 * e], [0.11 * e, 0.6 * e]], 20); k.glows.push([new V3(x, y + 0.46 * e, z).applyMatrix4(m), 1.3 * e, 0.3]); };
    var flowers = function (m, x, y, z, e) { lathe("metal", gold, mul(m, m4(x, y, z)), [[0.05 * e, 0], [0.09 * e, 0.08 * e], [0.05 * e, 0.16 * e], [0.07 * e, 0.2 * e]], 12); for (var i = 0; i < (low ? 9 : 16); i++) { var t = i * 2.4, q = Math.sqrt(i / 16) * 0.16 * e; put("paint", new T.IcosahedronGeometry(0.05 * e, low ? 0 : 1), mul(m, m4(x + C(t) * q, y + 0.3 * e - q * 0.5, z + S(t) * q)), i % 4 === 3 ? "#86a860" : i % 3 ? "#fffaf0" : "#f6e2b4"); } };

    // ══ 中央地球儀水池＋環形沙發 ══
    (function () {
      var G = m4(0, F, Q.z - 4.1), gy = 2.15, gr = 1.02; lathe("marble", "#fdf3e0", G, [[2.0, 0], [2.0, 0.34], [1.95, 0.4], [1.72, 0.4], [1.7, 0.2]], sg(72, 44)); lathe("metal", GO, G, [[2.0, 0.05], [2.03, 0.08], [2.0, 0.11]], sg(72, 44)); lathe("metal", GO, G, [[1.98, 0.36], [2.02, 0.39], [1.96, 0.42]], sg(72, 44)); k.arcFade({ x: 0, z: Q.z - 4.1 }, 2.03, 2.7, 0, 360, F + 0.03, F + 0.03, "#8a5a24");
      var wt = k.flow(k.std({ color: 0xffffff, vertexColors: false, roughness: 0.1, envMapIntensity: 0.7 }, 1), "life", "vec2 q=(vQ-.5)*9.;float d=length(q),n=wn(q+uW*vec2(.2,.3))*.6+wn(q*2.1-uW*vec2(.3,.1))*.4;diffuseColor.rgb=mix(vec3(.03,.16,.3),vec3(.12,.4,.55),n)+vec3(.3,.36,.3)*smoothstep(.55,.66,n)*.5+.08*sin(d*9.-uW*4.);"), me = new T.Mesh(new T.CircleGeometry(1.72, sg(48, 32)), wt); me.rotation.x = -PI / 2; me.position.set(0, F + 0.3, Q.z - 4.1); g.add(me);
      lathe("onyx", "#f5e6cc", G, [[0.95, 0.28], [0.95, 0.5], [0.86, 0.56]], 40); lathe("metal", GO, G, [[0.95, 0.48], [0.98, 0.52], [0.84, 0.58], [0.4, 0.62], [0.2, 0.72], [0.13, 0.9], [0.2, 1.0], [0.3, 1.04]], 32);
      // 地球：深藍海、金色陸地，慢慢自轉；外面兩道固定的金環
      var em = k.std({ vertexColors: false, color: 0xffffff, roughness: 0.28, metalness: 0.45, envMapIntensity: 1 }, 1.25), ob = em.onBeforeCompile, ld = { value: tex(T, "land") }; em.defines = { USE_UV: "" }; em.onBeforeCompile = function (s) { ob(s); s.uniforms.tL = ld; s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D tL;").replace("#include <color_fragment>", "#include <color_fragment>\nfloat Ld=texture2D(tL,vUv).a;vec2 gq=abs(fract(vUv*vec2(24.,12.))-.5);diffuseColor.rgb=mix(vec3(.02,.075,.24),vec3(.86,.5,.14),Ld)+vec3(.35,.22,.07)*(1.-Ld)*smoothstep(.485,.497,max(gq.x,gq.y));"); }; em.customProgramCacheKey = function () { return "lifeGlobe"; };
      var gl = new T.Mesh(new T.SphereGeometry(gr, sg(48, 32), sg(32, 20)), em); gl.position.set(0, F + gy, Q.z - 4.1); gl.rotation.z = 0.41; gl.castShadow = true; g.add(gl); c.anims.push(function (t) { gl.rotation.y = t * 0.12; });
      put("metal", new T.TorusGeometry(gr + 0.13, 0.035, 8, sg(72, 44)), mul(G, m4(0, gy, 0, 0, 0, 0.41)), GO); put("metal", new T.TorusGeometry(gr + 0.2, 0.028, 8, sg(72, 44)), mul(G, m4(0, gy, 0, 0, PI / 2 - 0.3)), GO); put("metal", new T.TorusGeometry(gr + 0.2, 0.02, 6, sg(72, 44)), mul(G, m4(0, gy, 0, PI / 2 + 0.4)), GO); k.glows.push([new V3(0, F + gy, Q.z - 4.1), 4.2, 0.16]); post(G, 0, 0, 2.05, 3);
      [0, 60, 120, 180, 240, 300].forEach(function (t, n) { pot(mul(G, m4(C(t * R) * 1.32, 0.3, S(t * R) * 1.32)), 0, 0, 0, 0.9, null, n % 2 ? "fern" : "broad"); });
      sofa(G, 2.95, 8, 64); sofa(G, 2.95, 116, 172);
    })();

    // ══ 兩側凹室：左＝商務洽談工坊、右＝全球領袖沙龍。同一套格局：透光石主牆、牌匾、互動電視牆（world-tvwall.js 的 WALLS）、書櫃、弧形沙發、單椅；右側另有深藍地毯、邊櫃旗座、皇冠擺件 ══
    [[AP, CELL.biz, "tv-life-biz", false], [AQ, CELL.lead, "tv-life-lead", true]].forEach(function (V0) {
      var lead = V0[3], f = fr(Q, V0[0], Q.r * C(wa * R)), W = AW, B = -AD; box("marble", CR, f, 0, (AH + H) / 2, -0.15, W * 2 + 0.04, H - AH, 0.3); frame(f, 0, (AH + H) / 2 + 0.02, W * 2 - 0.6, H - AH - 0.5, 0.05, 0.03);
      [-1, 1].forEach(function (s) { box("marble", CR, f, s * (W + 0.1), AH / 2, B / 2, 0.2, AH, AD + 0.1); frame(mul(f, m4(s * (W - 0.01), 0, B / 2, -s * PI / 2)), 0, 3.6, AD - 0.9, 5.8, 0.045); box("metal", GO, f, s * (W - 0.04), AH / 2, 0.02, 0.08, AH, 0.08); hit(f, s * (W + 0.25), B / 2, 0.5, AD + 0.2, 6); }); box("metal", GO, f, 0, AH - 0.04, 0.02, W * 2, 0.08, 0.08);
      box("marble", "#f3e4c8", f, 0, AH / 2, B - 0.05, W * 2 + 0.2, AH, 0.1); box("marble", "#fdf0d8", f, 0, AH + 0.05, B / 2, W * 2 + 0.2, 0.1, AD + 0.1); box("marble", FL0, f, 0, -0.018, B / 2 + 0.3, W * 2, 0.04, AD + 0.7); hit(f, 0, B - 0.25, W * 2 + 1, 0.6, 7); for (j = -2; j < 3; j++) cyl("glow", "#fff0d0", f, j * 1.45, AH - 0.01, -1.5, 0.08, 0.08, 0.02, 12); glowLine(f, -W + 0.1, W - 0.1, AH - 0.05, 4.4, B + 0.02, "#a8702f");
      // 透光石主牆、牌匾
      plane("onyx", "#cdb896", f, 0, 5.5, B + 0.012, W * 2 - 0.1, 3.3); frame(f, 0, 5.5, W * 2 - 0.25, 3.15, 0.07, B + 0.05); [-2.15, 2.15].forEach(function (x) { box("metal", GO, f, x, 5.5, B + 0.04, 0.05, 3.1, 0.05); });
      say(f, V0[1], 0, 5.3, B + 0.14, 3.9); box("paint", "#101b33", f, 0, 5.1, B + 0.06, 3.7, 2.25, 0.08);
      // 書櫃牆：中間螢幕、左右書架、下方矮櫃
      var z = B + 0.28, WD = "#7a4a2a", WL = "#8f5b36"; box("wood", WD, f, 0, 0.42, z + 0.06, 6.3, 0.84, 0.56); box("marble", "#fff2da", f, 0, 0.86, z + 0.06, 6.4, 0.05, 0.62); for (j = 0; j < 8; j++) { frame(f, -2.74 + j * 0.782, 0.42, 0.62, 0.56, 0.022, z + 0.35); put("metal", new T.SphereGeometry(0.025, 8, 6), mul(f, m4(-2.74 + j * 0.782, 0.42, z + 0.37)), GO); } box("wood", WD, f, 0, 3.7, z, 6.3, 0.16, 0.5); box("metal", GO, f, 0, 3.8, z + 0.02, 6.36, 0.05, 0.54); hit(f, 0, z + 0.05, 6.3, 0.66, 3);
      box("wood", WL, f, 0, 2.28, z - 0.1, 3.52, 2.76, 0.1); frame(f, 0, 2.28, 3.5, 2.5, 0.025, z - 0.04); frame(f, 0, 2.3, 3.44, 1.73, 0.05, z); if (NS.TV) NS.TV.mount(k, V0[2], mul(f, m4(0, 2.3, z - 0.02)), 3.34, 1.63, 3.7); k.glows.push([new V3(0, 2.3, z + 0.3).applyMatrix4(f), 3.4, 0.06]);
      [-1, 1].forEach(function (s) { var x0 = s * 2.45; box("wood", WD, f, x0, 2.28, z - 0.2, 1.3, 2.8, 0.05); [-0.67, 0.67].forEach(function (d) { box("wood", WD, f, x0 + d, 2.28, z, 0.07, 2.8, 0.44); }); for (var u = 0; u < 5; u++) { var y = 0.9 + u * 0.56; if (u) box("wood", WL, f, x0, y, z, 1.28, 0.04, 0.4); box("glow", "#ffe2ae", f, x0, y + 0.51, z - 0.14, 1.2, 0.014, 0.02); glowLine(f, x0 - 0.6, x0 + 0.6, y + 0.5, y + 0.08, z - 0.17, "#ffb860");
          var bk = function (xa, n) { for (var i = 0; i < n; i++) { var h = 0.27 + (i * 7 % 4) * 0.025; box("paint", ["#22385f", "#8c5a34", "#efe2c4", "#7b2f2a", "#c79f58"][(i * 3 + u) % 5], f, xa + i * 0.058, y + 0.02 + h / 2, z, 0.05, h, 0.22); } }, tro = function (x) { lathe("metal", "#e6bf6c", mul(f, m4(x, y + 0.02, z)), [[0.08, 0], [0.08, 0.05], [0.025, 0.08], [0.025, 0.14], [0.09, 0.22], [0.11, 0.33], [0.1, 0.33]], 14); };
          if ((u + (s > 0 ? 1 : 0)) % 3 === 0) { bk(x0 - 0.55, 9); tro(x0 + 0.35); } else if ((u + (s > 0 ? 1 : 0)) % 3 === 1) { pot(f, x0 - 0.35, y + 0.02, z, 0.95); bk(x0 - 0.02, 9); } else { bk(x0 - 0.55, 7); box("metal", GO, f, x0 + 0.2, y + 0.18, z + 0.02, 0.24, 0.3, 0.03); box("paint", "#dfe9ee", f, x0 + 0.2, y + 0.18, z + 0.04, 0.18, 0.24, 0.01); put("paint", new T.SphereGeometry(0.1, 14, 10), mul(f, m4(x0 + 0.47, y + 0.17, z)), "#2d5d8e"); cyl("metal", GO, f, x0 + 0.47, y + 0.045, z, 0.02, 0.06, 0.06, 10); } } });
      [-1.35, -0.8, 0.75, 1.3].forEach(function (x, n) { if (n % 3 === 0) flowers(f, x, 0.885, z + 0.12, 1.1); else { box("metal", GO, f, x, 1.03, z + 0.14, 0.24, 0.28, 0.025, 0, -0.12); box("paint", "#eef2ec", f, x, 1.03, z + 0.157, 0.19, 0.23, 0.01, 0, -0.12); } });
      // 沙發區：坐面朝會館中心
      var sf = mul(f, m4(0, 0, 0.55)); sofa(sf, 1.75, 205, 335); lathe("paint", lead ? "#22396a" : "#b8935a", sf, [[0.001, 0.016], [2.0, 0.016], [2.05, 0.005]], sg(56, 36)); lathe("metal", GO, sf, [[1.85, 0.019], [1.9, 0.019]], sg(56, 36)); table(mul(sf, m4(0, 0, 0)), 0.72, 0.46); flowers(sf, 0, 0.485, -0.1, 1.05); book(sf, -0.38, 0.485, 0.12, 0.3); book(sf, 0.38, 0.485, 0.14, -0.4, "#7b2f2a");
      [-1, 1].forEach(function (s) { armchair(mul(f, m4(s * 2.25, 0, 1.75, -s * 2.15))); var st = mul(f, m4(s * 3.1, 0, -1.55)); table(st, 0.3, 0.6); lamp(st, 0, 0.625, 0, 1.15); pot(f, s * 3.2, 0, -2.55, 2.7); post(f, s * 3.2, -2.55, 0.34, 1.2); });
      if (lead) { lathe("metal", GO, sf, [[1.2, 0.019], [1.23, 0.019]], sg(56, 36)); [-1, 1].forEach(function (s) { flag(mul(f, m4(s * 3.3 - 0.22, 0, -0.35)), s < 0 ? 4 : 5); post(f, s * 3.3 - 0.1, -0.35, 0.2, 1); });
        var cr = mul(f, m4(0, 0.89, z + 0.12)); lathe("metal", GO, cr, [[0.17, 0.02], [0.18, 0.1], [0.17, 0.12]], 20); for (j = 0; j < 8; j++) { var t = j * PI / 4; put("metal", new T.ConeGeometry(0.045, 0.17, 4), mul(cr, m4(S(t) * 0.175, 0.19, C(t) * 0.175)), GO); put("metal", new T.SphereGeometry(0.022, 6, 5), mul(cr, m4(S(t) * 0.175, 0.285, C(t) * 0.175)), "#fff0c8"); } box("paint", NV, f, 0, 0.9, z + 0.12, 0.5, 0.05, 0.42); }
    });

    [AP, AQ].forEach(function (ph) { glowLine(fr(Q, ph, Q.r * C(wa * R)), -AW, AW, H - 0.52, H - 2.0, 0.05, "#7a4f20"); }); WINS.forEach(function (ph) { glowLine(fr(Q, ph, Q.r * C(WH * R)), -Q.r * S(WH * R), Q.r * S(WH * R), H - 0.52, H - 1.5, 0.05, "#7a4f20"); });

    // ══ 前方兩側休憩椅、盆栽、落地燈籠 ══
    [50, 130].forEach(function (ph) { var f = fr(Q, ph, 7.5); sofa(f, 1.25, 205, 335); table(mul(f, m4(0, 0, 0.15)), 0.5, 0.46); flowers(f, 0, 0.485, 0.05, 1.0); book(f, 0.25, 0.485, 0.3, 0.4); [-1, 1].forEach(function (sd) { var st = mul(f, m4(sd * 2.0, 0, -1.55)); table(st, 0.26, 0.6); lamp(st, 0, 0.625, 0, 1.1); }); });
    [[71, 9.1, 3.0], [109, 9.1, 3.0], [207, 9.1, 2.8], [333, 9.1, 2.8], [26.5, 9.0, 2.6], [153.5, 9.0, 2.6]].forEach(function (q) { var f = fr(Q, q[0], q[1]); pot(f, 0, 0, 0, q[2]); post(f, 0, 0, 0.38, 1.2); }); [[219.5, 9.0], [320.5, 9.0]].forEach(function (q) { k.lantern(fr(Q, q[0], q[1]), 0, 0, 1.5); });
  }

  /** 常駐：外牆碰撞、室內地面、門前台階、鏡頭範圍；佈置走近才建 */
  A.mount = function (c, o) {
    var ph = c.phys, y = o.y, W = function (x, z) { return [o.x + x * C(o.rot) + z * S(o.rot), o.z - x * S(o.rot) + z * C(o.rot)]; }, bx = function (x, z, a, b, rt, y0, y1) { var p = W(x, z); ph.addBoxObstacle(p[0], p[1], a, b, o.rot + (rt || 0), y + y0, y + y1); }, i, n = 30, a, p;
    [-1, 1].forEach(function (s) { bx(s * 21.6, -8, 4.8, 29, 0, -1, 45); bx(s * 6.2, 16.5, 7.5, 4.5, 0, -1, 25); }); bx(0, -15.6, 48, 13.8, 0, -1, 45);      // 後殿左右、大門兩側、後殿（還沒開放的部分整塊實心）
    for (i = 0; i < n; i++) { a = (i + 0.5) / n * 180; if (Math.abs(a - 90) < 9) continue; bx(C(a * R) * 20, OC + S(a * R) * 20, 2.3, 1.9, PI / 2 - a * R, -1, 45); }      // 前廳外牆與列柱一圈
    ph.later(function () {
      p = W(Q.x, Q.z); ph.addCircle(p[0], p[1], Q.r + 0.1, y + F, "mindIn"); p = W(0, 16); ph.addRect(p[0], p[1], DW * 2 + 0.2, 5.2, o.rot, y + F, y + F, "mindIn", 0); [-1, 1].forEach(function (s) { p = W(s * (Q.r - 0.7 + AD / 2), Q.z); ph.addRect(p[0], p[1], AD + 1, AW * 2, o.rot, y + F, y + F, "mindIn", 0); });
      for (i = 0; i < 5; i++) { p = W(0, 18.95 + i * 0.7); ph.addRect(p[0], p[1], 12, 0.72, o.rot, y + 0.8 - i * 0.16, y + 0.8 - i * 0.16, "mindIn", 0); }      // 門前台階：和畫面同高
    });
    (c.indoors || (c.indoors = [])).push.apply(c.indoors, [[0, Q.z, Q.r - 0.3, H + 2.6, "G", "HA"], [0, 15.7, 2.3, DH - 0.3, "H", "G"], [-11.3, Q.z, 3.3, AH - 0.4, "A", "G"], [11.3, Q.z, 3.3, AH - 0.4, "B", "G"]].map(function (e) { p = W(e[0], e[1]); return { x: p[0], z: p[1], r: e[2], y0: y + F - 0.6, y1: y + 15, top: y + F + e[3], room: "life", label: "1F 國際交流會館", id: e[4], near: e[5], tight: e[4] !== "G", floors: [y + F] }; }));
    MI.rooms = MI.rooms || {}; MI.rooms.life1 = { F: F, draw: hall }; var build = function () { MI.build(c, o, "life1"); };
    A.at = o; A.W = W; if (!c.zone) { build(); return; }
    var z = c.zone({ id: "life-1F", name: "圓滿村", build: build, want: function (P) {
      var dx = P.x - o.x, dz = P.z - o.z, lx = dx * C(o.rot) - dz * S(o.rot), lz = dx * S(o.rot) + dz * C(o.rot), far = Math.abs(P.y - y) > 40, on = !!(z && z.rec); o.onLoad(on);
      return far ? 0 : P.y > y + 0.3 && (Math.hypot(lx - Q.x, lz - Q.z) < Q.r || (Math.abs(lx) < 3 && lz > 10 && lz < 18.4) || (Math.abs(lz - Q.z) < AW && Math.abs(lx) < 15)) ? 2 : Math.hypot(lx, lz - 4) < (on ? 60 : 44) ? 1 : 0; } });
    if (!z) o.onLoad(true);
  };
})(window);
