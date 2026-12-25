/*!
 * MFWorld Tree Hall（小廳版）— 新世界樹 1F「晁海品質認證委員會」，2026-12-24
 *   c.treeHallS({ x, z, y, rot })（公尺）：由 world-tree-isle.js 呼叫；畫布貼圖與證書資料共用 world-tree-hall.js 的 NS.hallKit。
 *   新 1F 半徑約 14.5 m、淨高 8.9 m（舊大廳半徑 46 m、高 15 m）：家具維持真人尺寸，整體重新排版，不是等比縮小。
 *   座標：以樹中心為原點，角度 φ 從 +Z（傳送門）往 +X（光梯）量：
 *     0° 傳送門｜34° 承諾牆｜60° 藍光洞穴｜90° 光梯｜107～138° 景觀窗｜142～218° 主背牆｜234～306° 證書獎座牆｜312～342° 景觀窗；中央 C 形會議桌（開口朝傳送門）。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld; if (!NS || !NS.Ctx || !NS.hallKit) return;
  var P = NS.Ctx.prototype, K = NS.hallKit, rng = NS.util.rng, D = Math.PI / 180;
  var L = {
    wall: 14.45, h: 8.75, floorR: 14.8, lift: { deg: 90, r: 13.25, hole: 1.68 },
    rings: [[4.05, 0.1, 0xe8c36a], [8.3, 0.12, 0xe8c36a], [10.7, 0.08, 0x7fe9ff], [13.0, 0.12, 0xe8c36a]],
    medal: 3.8, table: { r0: 4.7, r1: 5.9, h: 0.76, gap: 34 }, chairR: 6.75, chairStep: 13.5, chairN: 10,
    main: { r: 13.5, h: 6.6, a0: 143, a1: 217 }, cert: { deg: 270, span: 70, n: 9, step: 6.1, fw: 1.36, fh: 0.98, y: [3.62, 2.36] },
    win: [[108, 137], [312, 342]], promise: { deg: 34, w: 3.3, h: 4.62 }, cave: { deg: 60, w: 3.7, h: 3.7 }, dome: 6.6
  };

  P.treeHallS = function (o) {
    var THREE = this.THREE, self = this, low = this.low || this.phone, N = low ? 512 : 1024, T = L.table, W = L.wall, dm = new THREE.Object3D(), r = rng(63);
    var G = new THREE.Group(); G.name = "TreeHallS"; G.position.set(o.x, o.y, o.z); G.rotation.y = o.rot; this.live.add(G);
    var cr = Math.cos(o.rot), sr = Math.sin(o.rot), toW = function (deg, rr) { var x = Math.sin(deg * D) * rr, z = Math.cos(deg * D) * rr; return [o.x + x * cr + z * sr, o.z - x * sr + z * cr]; };
    var at = function (deg, rr, y) { return new THREE.Vector3(Math.sin(deg * D) * rr, y || 0, Math.cos(deg * D) * rr); };
    var add = function (m, sh) { m.castShadow = !!sh && !low; m.receiveShadow = true; G.add(m); return m; }, gadd = function (m) { m.castShadow = m.receiveShadow = false; G.add(m); return m; };
    var std = function (q) { return new THREE.MeshStandardMaterial(q); }, bas = function (q) { q.toneMapped = false; return new THREE.MeshBasicMaterial(q); };
    var cv = function (a, b) { var c = document.createElement("canvas"); c.width = a; c.height = b; return c; };
    var tex = function (c) { var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = self.aniso || 1; return t; }, flip = function (t) { t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1; return t; };
    var arc = function (rr, d0, d1, y0, h, mat, seg) { var m = gadd(new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, h, seg || Math.max(6, Math.round((d1 - d0) / 3)), 1, true, d0 * D, (d1 - d0) * D), mat)); m.position.y = y0 + h / 2; return m; };   // 弧面（內側看）
    var inst = function (geo, mat, list, put, sh) { var im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach(function (q, i) { dm.position.set(0, 0, 0); dm.rotation.set(0, 0, 0); dm.scale.set(1, 1, 1); put(q, i); dm.updateMatrix(); im.setMatrixAt(i, dm.matrix); }); im.castShadow = !!sh && !low; im.receiveShadow = true; G.add(im); return im; };
    var box = function (deg, rr, wd, dp, h) { var p = toW(deg, rr); self.phys.addBoxObstacle(p[0], p[1], wd, dp, deg * D + o.rot, o.y, o.y + h); };
    var boxArc = function (d0, d1, rr, dp, h) { var st = 6; for (var d = d0; d < d1 - 0.01; d += st) { var e = Math.min(d1, d + st); box((d + e) / 2, rr, 2 * (rr + dp / 2) * Math.sin((e - d) / 2 * D) + 0.05, dp, h); } };
    var RT = this.realTex ? function (n, c, u, v) { return self.realTex(n, c, u, v == null ? u : v); } : null, pbr = function (m, n, u, col, nrm) { if (!RT) return m; m.map = RT(n + "_diff_1k.jpg", 1, u); m.normalMap = RT(n + "_nor_1k.jpg", 0, u); m.normalScale = new THREE.Vector2(nrm, nrm); m.roughnessMap = RT(n + "_rough_1k.jpg", 0, u); m.color = new THREE.Color(col); return m; };
    var additive = function (map, col, op, side) { return bas({ color: col, alphaMap: map, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, side: side == null ? THREE.DoubleSide : side }); };
    var inter = this.interacts || (this.interacts = []), clk = this.clickables || (this.clickables = []);

    // ── 材質（沿用原本：Onyx011 地坪、Wood052 圓桌、Leather023 椅面、藍光板岩主背牆） ──
    var goldM = std({ color: 0xd8b25e, metalness: 0.9, roughness: 0.25, emissive: 0x3a2a08, emissiveIntensity: 0.6 }), navyM = std({ color: 0x1c2d44, roughness: 0.5, metalness: 0.2 }), chrome = std({ color: 0xc9ccd2, roughness: 0.25, metalness: 0.9 });
    var ledM = bas({ color: 0xffb040, side: THREE.DoubleSide }); ledM.color.multiplyScalar(1.35);
    var floorM = pbr(std({ color: 0x1b2736, roughness: 0.55, metalness: 0.08, envMapIntensity: 1.1 }), "onyx011", 3.2, 0x8c97a6, 0.6);
    var topM = pbr(std({ color: 0x7a4e2c, roughness: 0.75, metalness: 0.02, envMapIntensity: 0.8 }), "wood052", 0.6, 0xe6c8b0, 0.5), bodyM = pbr(std({ color: 0x3a2416, roughness: 0.85 }), "wood052", 0.6, 0x9a6a4c, 0.5);
    var leather = pbr(std({ color: 0x141519, roughness: 0.9, metalness: 0.05, envMapIntensity: 0.35 }), "leather023", 1, 0xffffff, 0.8);

    // ── 1. 地坪：石材、金色同心圓、生命樹拼花、中央徽章 ──
    var flat = function (geo, mat, y) { var m = gadd(new THREE.Mesh(geo, mat)); m.rotation.x = -Math.PI / 2; m.position.y = y; return m; };
    var fs = new THREE.Shape(); fs.absarc(0, 0, L.floorR, 0, Math.PI * 2, false); var fh = new THREE.Path(); fh.absarc(L.lift.r, 0, 1.55, 0, Math.PI * 2, true); fs.holes.push(fh);   // 光梯井留洞（ShapeGeometry 的 y 轉平後是 −Z；光梯在 z＝0）
    var fg = new THREE.ShapeGeometry(fs, 48), fu = fg.attributes.uv; for (var i = 0; i < fu.count; i++) fu.setXY(i, fu.getX(i) / (L.floorR * 2) + 0.5, fu.getY(i) / (L.floorR * 2) + 0.5);
    flat(fg, floorM, 0.015).receiveShadow = true;
    var off = function (q, k) { q.polygonOffset = true; q.polygonOffsetFactor = q.polygonOffsetUnits = -k; return q; }, ringMs = [];
    L.rings.forEach(function (q) { var m = bas(off({ color: q[2] === 0x7fe9ff ? 0x38c8ff : 0xffb040, transparent: true, opacity: 0.9, depthWrite: false }, 3)); m.color.multiplyScalar(1.3); ringMs.push(m);
      var gap = q[0] > 11 ? 9.5 : 0; flat(new THREE.RingGeometry(q[0] - q[1] / 2, q[0] + q[1] / 2, 96, 1, gap * D, (360 - gap * 2) * D), m, 0.03); });   // 外圈在光梯口斷開
    // 世界樹標誌（統一標誌）：地坪是透明底的整幅拼花，牆上徽章是深色圓底；圖載入後才畫
    var mc = cv(N, N), medT = tex(mc), ec = cv(N, N), emT = tex(ec); K.onLogo(function () { K.emblem(mc.getContext("2d"), N); K.emblem(ec.getContext("2d"), N, true); medT.needsUpdate = emT.needsUpdate = true; });
    flat(new THREE.CircleGeometry(L.medal, 72), std(off({ map: medT, emissiveMap: medT, emissive: 0xffffff, emissiveIntensity: 0.3, metalness: 0.45, roughness: 0.35, transparent: true, depthWrite: false }, 2)), 0.025).receiveShadow = true;
    var guideM = bas({ color: 0xe8c36a, transparent: true, opacity: 0.55, depthWrite: false }); [-0.9, 0.9].forEach(function (sx) { var m = flat(new THREE.PlaneGeometry(0.06, 6.2), guideM, 0.03); m.position.x = sx; m.position.z = 7.4; });   // 傳送門 → 中央
    [-1.2, 1.2].forEach(function (sz) { var m = flat(new THREE.PlaneGeometry(2.9, 0.06), guideM, 0.03); m.position.x = 9.9; m.position.z = sz; });   // 光梯口

    // ── 2. C 形會議桌、委員椅（1 主委＋左右各 9）、桌上平板、名牌、資料夾、水杯 ──
    var a0 = T.gap, a1 = 360 - T.gap, arcUV = function (geo) { var p = geo.attributes.position, nm = geo.attributes.normal, uv = geo.attributes.uv; for (var k = 0; k < p.count; k++) { var x = p.getX(k), z = p.getZ(k), f = Math.atan2(x, z); if (f < 0) f += Math.PI * 2; uv.setXY(k, f * (T.r0 + T.r1) / 2, Math.abs(nm.getY(k)) > 0.5 ? Math.hypot(x, z) : p.getY(k)); } return geo; };
    add(new THREE.Mesh(arcUV(K.sector(THREE, T.r0, T.r1, a0, a1, 0.07)), topM), true).position.y = T.h - 0.07;
    add(new THREE.Mesh(arcUV(K.sector(THREE, T.r0 + 0.22, T.r1 - 0.2, a0 + 1.2, a1 - 1.2, T.h - 0.07)), bodyM), true);
    add(new THREE.Mesh(K.sector(THREE, T.r1 - 0.03, T.r1 + 0.02, a0, a1, 0.05), goldM)).position.y = T.h - 0.1;
    var glowM = bas({ color: 0x5fd8ff, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }); gadd(new THREE.Mesh(K.sector(THREE, T.r0 + 0.05, T.r1, a0, a1, 0.01), glowM)).position.y = 0.02;
    boxArc(a0, a1, (T.r0 + T.r1) / 2, T.r1 - T.r0 + 0.1, T.h + 0.05);
    var seats = []; for (i = -L.chairN + 1; i <= L.chairN - 1; i++) seats.push(180 + i * L.chairStep);
    [[new THREE.BoxGeometry(0.56, 0.09, 0.52), leather, 0, 0.48, 0.02, 0], [new THREE.BoxGeometry(0.54, 0.66, 0.08), leather, 0, 0.86, -0.25, -0.12], [new THREE.BoxGeometry(0.05, 0.05, 0.42), chrome, -0.3, 0.66, 0.02, 0], [new THREE.BoxGeometry(0.05, 0.05, 0.42), chrome, 0.3, 0.66, 0.02, 0], [new THREE.CylinderGeometry(0.03, 0.03, 0.4, 8), chrome, 0, 0.25, 0, 0], [new THREE.CylinderGeometry(0.32, 0.32, 0.04, 12), chrome, 0, 0.05, 0, 0]].forEach(function (q) {
      q[0].rotateX(q[5]); q[0].translate(q[2], q[3], q[4]);
      inst(q[0], q[1], seats, function (deg) { dm.position.copy(at(deg, L.chairR)); dm.rotation.set(0, deg * D + Math.PI, 0); if (deg === 180) dm.scale.set(1.18, 1.25, 1.18); }, true);
    });
    var onT = function (geo, mat, rr, y, dd, rx) { inst(geo, mat, seats, function (deg) { dm.position.copy(at(deg + (dd || 0), rr, T.h + y)); dm.rotation.set(rx || 0, deg * D + Math.PI, 0, "YXZ"); }); };
    onT(new THREE.BoxGeometry(0.34, 0.015, 0.24), std({ color: 0x1b1f27, roughness: 0.3, metalness: 0.4 }), T.r1 - 0.42, 0.01); onT(new THREE.PlaneGeometry(0.3, 0.2), bas({ color: 0x6fd9ff }), T.r1 - 0.49, 0.1, 0, -1.2);
    onT(new THREE.BoxGeometry(0.34, 0.09, 0.03), std({ color: 0x1b1b20, metalness: 0.5, roughness: 0.3 }), T.r0 + 0.18, 0.045); onT(new THREE.BoxGeometry(0.36, 0.015, 0.035), goldM, T.r0 + 0.18, 0.095);
    onT(new THREE.BoxGeometry(0.3, 0.012, 0.23), std({ color: 0xf4eee0, roughness: 0.7 }), T.r1 - 0.42, 0.008, 3.9); onT(new THREE.CylinderGeometry(0.035, 0.03, 0.12, 10), std({ color: 0xdff2ff, transparent: true, opacity: 0.35, roughness: 0.05 }), T.r1 - 0.5, 0.06, -3.4);
    seats.forEach(function (deg) {   // 坐下（世界座標與方向同原本做法）
      var sp = toW(deg, L.chairR + 0.03), boss = deg === 180, k = Math.round((deg - 180) / L.chairStep), it = { x: sp[0], z: sp[1], y: o.y, r: 0.8, name: boss ? "主任委員席" : "審議委員席　" + (k < 0 ? "左 " + -k : "右 " + k), sub: "晁海品質認證委員會", btn: "🪑 坐下" };
      it.act = function () { self.requestSit && self.requestSit({ x: sp[0], z: sp[1], y: o.y, yaw: deg * D + Math.PI + o.rot, top: boss ? 0.62 : 0.53, it: it }); }; inter.push(it);
    });

    // ── 3. 環形牆：鑲金框木飾板、金色燈帶、深藍立柱；光梯口（81～99°）留空 ──
    var pan = K.canvasTex(THREE, low ? 256 : 512, function (g, n) {
      K.wood(g, n, 13, true); g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(0, n * 0.72, n, n * 0.28); g.fillStyle = "rgba(240,205,120,.95)"; g.fillRect(0, n * 0.715, n, n * 0.01); g.fillRect(0, n * 0.25, n, n * 0.008);
      g.strokeStyle = "rgba(240,205,120,.85)"; g.lineWidth = n * 0.008; g.strokeRect(n * 0.1, n * 0.29, n * 0.8, n * 0.39); g.strokeRect(n * 0.1, n * 0.05, n * 0.8, n * 0.16); g.lineWidth = n * 0.006; g.strokeRect(n * 0.12, n * 0.76, n * 0.76, n * 0.18);
      g.fillStyle = "rgba(0,0,0,.5)"; g.fillRect(0, 0, n * 0.012, n); g.fillRect(n * 0.988, 0, n * 0.012, n);
    }, true); pan.wrapS = pan.wrapT = THREE.RepeatWrapping; pan.repeat.set(26, 1);
    var wallM = std({ map: pan, roughness: 0.45, metalness: 0.08, side: THREE.BackSide, emissiveMap: pan, emissive: 0xffffff, emissiveIntensity: 0.12 }), WA = [99, 441];
    arc(W, WA[0], WA[1], 0, L.h, wallM, 114).receiveShadow = true;
    [0.1, 6.55].forEach(function (y) { arc(W - 0.05, WA[0], WA[1], y, 0.09, ledM, 114); });
    var pil = [100.5, 139.6, 220.4, 231.5, 308.5, 346, 14, 48, 79.5]; inst(new THREE.BoxGeometry(0.5, 6.5, 0.5), navyM, pil, function (d) { dm.position.copy(at(d, W - 0.25, 3.25)); dm.rotation.y = d * D; }); inst(new THREE.BoxGeometry(0.6, 0.16, 0.6), goldM, pil, function (d) { dm.position.copy(at(d, W - 0.25, 6.55)); dm.rotation.y = d * D; });
    var washT = K.gradTex(THREE, "vert", [[0, "rgba(255,255,255,1)"], [0.25, "rgba(255,255,255,.45)"], [1, "rgba(255,255,255,0)"]]), upT = K.gradTex(THREE, "vert", [[0, "rgba(255,255,255,0)"], [0.7, "rgba(255,255,255,.35)"], [1, "rgba(255,255,255,1)"]]);
    arc(W - 0.07, WA[0], WA[1], 4.9, 1.65, additive(washT, 0xffc878, 0.32, THREE.BackSide), 114); arc(W - 0.07, WA[0], WA[1], 0.1, 0.8, additive(upT, 0xffc878, 0.22, THREE.BackSide), 114);

    // ── 4. 主背牆：藍光板岩、生命樹徽章、委員會字樣、樹藤拱柱、藍蘑菇與水晶 ──
    var M = L.main, blueM = std({ color: 0x14243a, emissive: 0x2a5a9a, emissiveIntensity: 0.35, roughness: 0.42, metalness: 0.2, side: THREE.DoubleSide });
    if (RT) { blueM.map = RT("../hall/main_slate_diff.jpg", 1, 1); blueM.emissiveMap = RT("../hall/main_slate_emit.jpg", 1, 1); blueM.normalMap = RT("../hall/main_slate_nor.jpg", 0, 1); blueM.normalScale = new THREE.Vector2(1.2, 1.2); blueM.emissive = new THREE.Color(0xffffff); blueM.emissiveIntensity = 1.25; blueM.color = new THREE.Color(0xffffff); }
    arc(M.r, M.a0, M.a1, 0, M.h, blueM, 40).receiveShadow = true; arc(M.r - 0.05, M.a0, M.a1, 0.08, 0.08, ledM, 40); arc(M.r - 0.05, M.a0, M.a1, M.h - 0.08, 0.08, ledM, 40); boxArc(M.a0, M.a1, M.r, 0.6, M.h);
    var emG = new THREE.Group(); emG.position.copy(at(180, M.r - 0.22, 5.2)); G.add(emG);   // 朝 +Z（面向大廳）
    var emF = new THREE.Mesh(new THREE.CircleGeometry(1.05, 56), std({ map: emT, emissiveMap: emT, emissive: 0xffffff, emissiveIntensity: 0.6, metalness: 0.3, roughness: 0.35 })); emF.position.z = 0.08; emG.add(emF);
    var rim = new THREE.Mesh(new THREE.TorusGeometry(1.09, 0.06, 8, 56), goldM); rim.position.z = 0.05; emG.add(rim);
    var halo = new THREE.Mesh(new THREE.RingGeometry(1.14, 1.7, 56), bas({ color: 0xffd27a, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending })); emG.add(halo);
    var tc = cv(low ? 1024 : 2048, low ? 320 : 640), g = tc.getContext("2d"); g.scale(tc.width / 2048, tc.width / 2048); g.textAlign = "center"; g.shadowColor = "rgba(255,200,90,.65)"; g.shadowBlur = 18; g.fillStyle = K.GOLD; K.fit(g, "晁海品質認證委員會", 1900, 230, K.FONT, "900"); g.fillText("晁海品質認證委員會", 1024, 250);
    g.shadowBlur = 8; g.fillStyle = "#f6e3b0"; g.font = "600 70px " + K.SANS; g.fillText("CHAOHAI QUALITY CERTIFICATION COMMITTEE", 1024, 360); g.strokeStyle = K.GOLD2; g.lineWidth = 4; g.beginPath(); g.moveTo(230, 410); g.lineTo(1818, 410); g.stroke();
    g.fillStyle = K.GOLD; g.font = "800 110px " + K.FONT; g.fillText("— 嚴謹 ・ 公正 ・ 專業 ・ 榮譽 —", 1024, 530); g.fillStyle = "#e8d3a0"; g.font = "600 52px " + K.SANS; g.fillText("RIGOR · JUSTICE · PROFESSIONAL · HONOR", 1024, 610);
    var sg = function (c) { return bas({ map: flip(tex(c)), transparent: true, depthWrite: false, side: THREE.BackSide }); }, tw = 8.6 / M.r / D / 2; arc(M.r - 0.2, 180 - tw, 180 + tw, 1.25, 2.69, sg(tc), 30);
    var bark = std({ color: 0x8a6238, roughness: 0.7, metalness: 0.05, emissive: 0x2a1a08, emissiveIntensity: 0.5 }); if (RT) { var bk = RT("../hall/bark_ref.jpg", 1, 5, 1); bk.wrapS = THREE.MirroredRepeatWrapping; bark.map = bk; bark.color = new THREE.Color(0xffffff); bark.emissiveMap = bk; bark.emissive = new THREE.Color(0x6a4a24); }
    var vines = [], V3 = THREE.Vector3; [M.a0 - 1, M.a1 + 1].forEach(function (deg, sd) { var b = at(deg, M.r - 0.1), sn = sd ? -1 : 1;
      for (var k = 0; k < 4; k++) { var pts = []; for (var y = 0; y <= 8.4; y += 0.6) { var t = k / 4 * 6.283 + y * 0.6 * sn, s = (0.24 + (k % 2) * 0.14) * (1 + Math.max(0, y - 6) * 0.25 + (y < 0.8 ? 0.8 - y : 0)); pts.push(new V3(b.x + Math.cos(t) * s, y, b.z + Math.sin(t) * s)); } vines.push([new THREE.CatmullRomCurve3(pts), 0.15 - (k % 2) * 0.04]); }
      for (k = 0; k < 2; k++) { var tg = sd ? 180 + 9 + k * 9 : 180 - 9 - k * 9; vines.push([new THREE.CatmullRomCurve3([at(deg, M.r - 0.1, 6.3 + k * 0.4), at((deg + tg) / 2, M.r - 0.5, 7.6 + k * 0.25), at(tg, M.r - 0.15, 6.8 - k * 0.2)]), 0.11 - k * 0.02]); }
      var p = toW(deg, M.r - 0.1); self.phys.addCircleObstacle(p[0], p[1], 0.75, o.y, o.y + 8); });
    // ── 5. 天花：深色木紋、星空藍石穹頂、三道光圈、樹枝；光梯井留洞 ──
    var wd = K.canvasTex(THREE, low ? 256 : 512, function (g2, n) { K.wood(g2, n, 9, true); }, true); wd.wrapS = wd.wrapT = THREE.RepeatWrapping; wd.repeat.set(0.25, 0.25);
    var cs = new THREE.Shape(); cs.absarc(0, 0, 14.95, 0, Math.PI * 2, false); [[0, L.dome], [L.lift.r, L.lift.hole]].forEach(function (q) { var h = new THREE.Path(); h.absarc(q[0], 0, q[1], 0, Math.PI * 2, true); cs.holes.push(h); });
    var ceil = gadd(new THREE.Mesh(new THREE.ShapeGeometry(cs, 48), std({ map: wd, color: 0x8a7663, roughness: 0.7, side: THREE.DoubleSide, emissiveMap: wd, emissive: 0xffffff, emissiveIntensity: 0.1 }))); ceil.rotation.x = -Math.PI / 2; ceil.position.y = L.h;
    var dc = cv(N, N), dg = dc.getContext("2d"), rs = rng(5); K.darkStone(dg, N, 101, "#0c1a33"); for (i = 0; i < 260; i++) { dg.fillStyle = "rgba(255,240,200," + (0.4 + rs() * 0.6) + ")"; dg.beginPath(); dg.arc(rs() * N, rs() * N, rs() * 2.4 * N / 1024 + 0.4, 0, 6.2832); dg.fill(); }
    var dome = gadd(new THREE.Mesh(new THREE.CircleGeometry(L.dome, 64), bas({ map: tex(dc), color: 0xbfd2ff }))); dome.rotation.x = Math.PI / 2; dome.position.y = L.h + 0.03;
    var ringL = bas({ color: 0xffd98a }); [[L.dome - 0.03, 0.1], [4.6, 0.05], [8.6, 0.06]].forEach(function (q) { var m = gadd(new THREE.Mesh(new THREE.TorusGeometry(q[0], q[1], 6, 96), ringL)); m.rotation.x = Math.PI / 2; m.position.y = L.h - 0.06; });
    for (i = 0; i < 8; i++) { var bd = i * 45 + 22.5, sw = i % 2 ? 7 : -7; vines.push([new THREE.CatmullRomCurve3([at(bd, L.dome, L.h - 0.1), at(bd + sw, 10.6, L.h - 0.55), at(bd - sw * 0.5, W - 0.4, 6.7)]), 0.14]); }
    var fl = []; vines.forEach(function (q, k) { add(new THREE.Mesh(new THREE.TubeGeometry(q[0], low ? 16 : 32, q[1], low ? 5 : 7, false), bark)); for (var j = 0; j < 12; j++) { var p = q[0].getPointAt((j + 0.5) / 12); fl.push(p.x + (rs() - 0.5) * 0.3, p.y - rs() * 0.15, p.z + (rs() - 0.5) * 0.3); } });
    var fG = new THREE.BufferGeometry(); fG.setAttribute("position", new THREE.Float32BufferAttribute(fl, 3)); var flM = new THREE.PointsMaterial({ color: 0xffd98a, size: 0.1, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }); G.add(new THREE.Points(fG, flM));
    // 吊燈：會議桌上方 7 盞金色光環＋光錐
    var lamps = [60, 100, 140, 180, 220, 260, 300].map(function (d, k) { return [d, 4.9 + (k % 2) * 0.5]; }), lampM = std({ color: 0xd8b25e, metalness: 0.9, roughness: 0.25, emissive: 0xffc860, emissiveIntensity: 1.2 }), LR = 5.3;
    inst(new THREE.TorusGeometry(0.62, 0.055, 6, 36), lampM, lamps, function (q) { dm.position.copy(at(q[0], LR, q[1])); dm.rotation.x = Math.PI / 2; }); inst(new THREE.CircleGeometry(0.58, 28), bas({ color: 0xfff0c8, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }), lamps, function (q) { dm.position.copy(at(q[0], LR, q[1] - 0.01)); dm.rotation.x = Math.PI / 2; });
    var rods = []; lamps.forEach(function (q) { for (var k = 0; k < 3; k++) rods.push([q, k * 2.0944]); }); inst(new THREE.CylinderGeometry(0.012, 0.012, 1, 4), goldM, rods, function (q) { var p = at(q[0][0], LR), h = L.h - q[0][1]; dm.position.set(p.x + Math.cos(q[1]) * 0.55, q[0][1] + h / 2, p.z + Math.sin(q[1]) * 0.55); dm.scale.y = h; });
    var coneT = K.gradTex(THREE, "vert", [[0, "rgba(255,255,255,.9)"], [0.4, "rgba(255,255,255,.35)"], [1, "rgba(255,255,255,0)"]]), coneM = additive(coneT, 0xffc070, 0.05); lamps.forEach(function (q) { var h = q[1] - T.h, m = gadd(new THREE.Mesh(new THREE.CylinderGeometry(0.56, 1.25, h, 20, 1, true), coneM)); m.position.copy(at(q[0], LR, T.h + h / 2)); });

    // ── 6. 左側：18 件證書獎章（2 排 × 9）、標語、典藏櫃與獎座 ──
    var C = L.cert, IT = K.ITEMS, AW = low ? 1024 : 2048, cw = AW / 4, ch = Math.round(cw * 0.72), atl = cv(AW, ch * Math.ceil(IT.length / 4)), ag = atl.getContext("2d"), tmp = cv(1, 1), slots = [], ps = [], uv = [], ix = [];
    IT.forEach(function (it, q) { K.drawCert(tmp, cw, ch, it); ag.drawImage(tmp, (q % 4) * cw, Math.floor(q / 4) * ch);
      var deg = C.deg + (q % C.n - (C.n - 1) / 2) * C.step, y = C.y[Math.floor(q / C.n)], c0 = at(deg, W - 0.16, y), rx = -Math.cos(deg * D), rz = Math.sin(deg * D), b0 = ps.length / 3;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (e) { ps.push(c0.x + rx * e[0] * C.fw / 2, y + e[1] * C.fh / 2, c0.z + rz * e[0] * C.fw / 2); });
      var u0 = (q % 4) / 4, v1 = 1 - Math.floor(q / 4) * ch / atl.height, v0 = v1 - ch / atl.height; uv.push(u0, v0, u0 + 0.25, v0, u0 + 0.25, v1, u0, v1); ix.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3); slots.push([deg, y]); });
    var cG = new THREE.BufferGeometry(); cG.setAttribute("position", new THREE.Float32BufferAttribute(ps, 3)); cG.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); cG.setIndex(ix); cG.computeVertexNormals(); var atT = tex(atl); K.onLogo(function () { IT.forEach(function (it, q) { K.drawCert(tmp, cw, ch, it); ag.drawImage(tmp, (q % 4) * cw, Math.floor(q / 4) * ch); }); atT.needsUpdate = true; });
    var faces = add(new THREE.Mesh(cG, std({ map: atT, roughness: 0.6, emissiveMap: atT, emissive: 0xffffff, emissiveIntensity: 0.3 })));
    inst(new THREE.BoxGeometry(C.fw + 0.12, C.fh + 0.12, 0.06), goldM, slots, function (q) { dm.position.copy(at(q[0], W - 0.11, q[1])); dm.rotation.y = q[0] * D; });
    inst(new THREE.BoxGeometry(0.7, 0.05, 0.09), goldM, slots, function (q) { dm.position.copy(at(q[0], W - 0.28, q[1] + 0.62)); dm.rotation.y = q[0] * D; });
    inst(new THREE.PlaneGeometry(1.5, 1.2), additive(coneT, 0xffd9a0, 0.18), slots, function (q) { dm.position.copy(at(q[0], W - 0.2, q[1])); dm.rotation.y = q[0] * D + Math.PI; }).receiveShadow = false;
    var s2 = cv(low ? 1024 : 2048, low ? 128 : 256), g3 = s2.getContext("2d"); g3.scale(s2.width / 2048, s2.width / 2048); g3.textAlign = "center"; g3.shadowColor = "rgba(255,200,90,.6)"; g3.shadowBlur = 12; g3.fillStyle = K.GOLD; g3.font = "900 120px " + K.FONT; g3.fillText("認證 ・ 標準 ・ 榮譽 ・ 信賴", 1024, 130); g3.shadowBlur = 4; g3.fillStyle = "#e8d3a0"; g3.font = "600 56px " + K.SANS; g3.fillText("CERTIFICATION · STANDARDS · HONOR · TRUST", 1024, 215);
    arc(W - 0.1, C.deg - 18, C.deg + 18, 4.75, 1.13, sg(s2), 24);
    var bc = cv(1024, 256), bg = bc.getContext("2d"), rb = rng(19), hue = [20, 30, 200, 350, 110, 45]; bg.fillStyle = "#24160c"; bg.fillRect(0, 0, 1024, 256);
    for (var sh = 0; sh < 2; sh++) { var y0 = 14 + sh * 120; bg.fillStyle = "rgba(255,190,100,.18)"; bg.fillRect(0, y0, 1024, 100); for (var x = 6; x < 1010;) { var bw = 10 + rb() * 16, bh = 60 + rb() * 34; bg.fillStyle = "hsl(" + hue[Math.floor(rb() * 6)] + "," + (30 + rb() * 40) + "%," + (22 + rb() * 22) + "%)"; bg.fillRect(x, y0 + 100 - bh, bw, bh); bg.fillStyle = "rgba(240,205,120,.6)"; bg.fillRect(x + 2, y0 + 108 - bh, bw - 4, 3); x += bw + 1 + (rb() < 0.1 ? 18 : 0); } bg.fillStyle = "#3b2414"; bg.fillRect(0, y0 + 100, 1024, 6); }
    var bT = tex(bc); bT.wrapS = THREE.RepeatWrapping; bT.repeat.x = -3; var c1 = C.deg - C.span / 2, c2 = C.deg + C.span / 2, cR = W - 0.72; arc(cR, c1, c2, 0.04, 0.94, std({ map: bT, side: THREE.BackSide, roughness: 0.8, emissiveMap: bT, emissive: 0xffffff, emissiveIntensity: 0.25 }), 30);
    add(new THREE.Mesh(arcUV(K.sector(THREE, cR - 0.08, W - 0.06, c1, c2, 0.06)), topM)).position.y = 0.98; arc(cR - 0.09, c1, c2, 0.94, 0.04, ledM, 30); boxArc(c1, c2, W - 0.4, 0.9, 1.1);
    var tro = [[], [], []], all = []; for (var td = c1 + 2, n = 0; td < c2 - 1; td += 3.4, n++) { tro[n % 5 === 2 ? 2 : n % 2].push(td); all.push(td); }
    [[new THREE.OctahedronGeometry(0.12, 0), std({ color: 0x9fdcff, emissive: 0x3aa8ff, emissiveIntensity: 0.6, roughness: 0.05, transparent: true, opacity: 0.8 }), 2.4, 0.38], [new THREE.CylinderGeometry(0.11, 0.06, 0.26, 12), goldM, 1, 0.22], [new THREE.IcosahedronGeometry(0.2, 1), std({ color: 0x3f8a3a, roughness: 0.8 }), 1.1, 0.26]].forEach(function (q, k) { inst(q[0], q[1], tro[k], function (d) { dm.position.copy(at(d, W - 0.4, 1.06 + q[3])); dm.rotation.y = d * D; dm.scale.y = q[2]; }); });
    inst(new THREE.BoxGeometry(0.22, 0.08, 0.22), navyM, all, function (d) { dm.position.copy(at(d, W - 0.4, 1.08)); dm.rotation.y = d * D; });
    var view = function (k) { self.viewer && self.viewer({ n: IT.length, i: k, draw: function (c3, m) { return K.drawCert(c3, 1000, 720, IT[m]); } }); }, cp = toW(C.deg, W), ip = toW(C.deg, W - 2.2);
    clk.push({ mesh: faces, near: [cp[0], cp[1], 14], onClick: function (h) { view(Math.floor(h.faceIndex / 2)); } }); inter.push({ x: ip[0], z: ip[1], y: o.y, r: 2.6, name: "證書與獎座展示牆", sub: "點牆上的證書也可以直接查看", btn: "📜 查看證書", act: function () { view(0); } });

    // ── 7. 右側：我們的承諾（立牌＋兩側核心價值立柱）、藍光洞穴 ──
    var pr = L.promise, pc = cv(low ? 700 : 1000, low ? 980 : 1400); K.promisePanel(pc, pc.width, pc.height); var pT = tex(pc), pR = W - 0.45;
    var pn = add(new THREE.Mesh(new THREE.PlaneGeometry(pr.w, pr.h), std({ map: pT, emissiveMap: pT, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.55 }))); pn.position.copy(at(pr.deg, pR, pr.h / 2 + 0.05)); pn.rotation.y = pr.deg * D + Math.PI;
    var pb = add(new THREE.Mesh(new THREE.BoxGeometry(pr.w + 0.3, pr.h + 0.25, 0.2), navyM)); pb.position.copy(at(pr.deg, pR + 0.13, pr.h / 2 + 0.05)); pb.rotation.y = pr.deg * D;
    var ap = [], aR = pr.w / 2 + 0.24; ap.push(new V3(aR, 0, 0)); for (i = 0; i <= 24; i++) ap.push(new V3(Math.cos(Math.PI * i / 24) * aR, pr.h - aR + 0.55 + Math.sin(Math.PI * i / 24) * aR, 0)); ap.push(new V3(-aR, 0, 0));
    var am = gadd(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ap), 60, 0.05, 6, false), bas({ color: 0xffcf7a }))); am.position.copy(at(pr.deg, pR - 0.06, 0)); am.rotation.y = pr.deg * D; box(pr.deg, pR, pr.w + 0.6, 0.7, pr.h);
    var vp = function () { self.viewer && self.viewer({ n: 1, i: 0, draw: function (c3) { K.promisePanel(c3, 700, 980); return "我們的承諾"; } }); }, pp = toW(pr.deg, pR - 1.9);
    inter.push({ x: pp[0], z: pp[1], y: o.y, r: 2, name: "我們的承諾", sub: "品質把關・專業評估・公正客觀・榮譽傳承", btn: "✨ 查看", act: vp }); clk.push({ mesh: pn, near: [pp[0], pp[1], 14], onClick: vp });
    var pms = K.PROMISES.map(function (q) { var c3 = cv(512, 1536); K.pillarSide(c3, q); var c4 = cv(256, 768); c4.getContext("2d").drawImage(c3, 0, 0, 256, 768); var t = tex(c4); return std({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.5 }); });
    var kp = [138.5, 221.5]; kp.forEach(function (deg, k) { var q = k * 2, m = add(new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.9, 0.85), [pms[q], pms[q + 1], goldM, goldM, pms[q + 1], pms[q]]), true), rr = 10.9; m.position.copy(at(deg, rr, 1.55)); m.rotation.y = deg * D + Math.PI; [[0.1, navyM], [3.05, goldM]].forEach(function (e) { var b = add(new THREE.Mesh(new THREE.BoxGeometry(1, 0.16, 1), e[1])); b.position.copy(at(deg, rr, e[0])); b.rotation.y = m.rotation.y; }); box(deg, rr, 1.1, 1.1, 3.1); var kw = toW(deg, rr); clk.push({ mesh: m, near: [kw[0], kw[1], 12], onClick: vp }); });
    var cq = L.cave, al = cv(256, 256), a2 = al.getContext("2d"); a2.fillStyle = "#fff"; a2.beginPath(); a2.moveTo(0, 256); a2.lineTo(0, 115); a2.ellipse(128, 115, 128, 115, 0, Math.PI, 0); a2.lineTo(256, 256); a2.fill(); var ca = cq.w / W / D / 2;
    if (RT) { var cT = RT("../hall/cave_view.jpg", 1, 1); flip(cT); arc(W - 0.12, cq.deg - ca, cq.deg + ca, 0.02, cq.h, bas({ map: cT, alphaMap: new THREE.CanvasTexture(al), side: THREE.BackSide, transparent: true, alphaTest: 0.5 }), 12); }
    var aG = new THREE.Group(); aG.position.copy(at(cq.deg, W - 0.35, 0)); aG.rotation.y = cq.deg * D; G.add(aG);
    for (i = 0; i < 4; i++) { var pt = [], of = (i - 1.5) * 0.12; for (var t = 0; t <= 18; t++) { var a = Math.PI * t / 18; pt.push(new V3(Math.cos(a) * (cq.w / 2 + 0.1 + of) + (r() - 0.5) * 0.14, t === 0 || t === 18 ? 0 : cq.h * 0.45 + Math.sin(a) * (cq.h * 0.55 + of), (r() - 0.5) * 0.16)); } aG.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pt), low ? 24 : 44, 0.1 + (i % 3) * 0.03, 6, false), bark)); }
    box(cq.deg, W - 0.75, cq.w, 1.5, 1);

    // ── 8. 景觀窗（山水瀑布＋流動水幕）與窗下植栽槽、蘑菇、水晶 ──
    var LW = low ? 512 : 1024, lc = cv(LW, LW / 2); K.landscape(lc.getContext("2d"), LW, LW / 2, 5); var lT = flip(RT ? RT("../hall/window_view.jpg", 1, 1) : tex(lc)), winM = bas({ map: lT, side: THREE.BackSide, color: 0xe8eef5 }), mull = [], plants = [], rocks = [], mush = [];
    var fc = cv(64, 256), fx = fc.getContext("2d"); for (i = 0; i < 90; i++) { fx.fillStyle = "rgba(255,255,255," + (0.05 + r() * 0.3) + ")"; fx.fillRect(r() * 64, r() * 256, 1 + r() * 2, 20 + r() * 70); } var fT = new THREE.CanvasTexture(fc); fT.wrapS = fT.wrapT = THREE.RepeatWrapping; fT.repeat.set(1, 2);
    var stone = std({ color: 0x4b5560, roughness: 0.8 }), soil = std({ color: 0x2b2416, roughness: 1 });
    L.win.forEach(function (q) {
      arc(W - 0.1, q[0], q[1], 0.75, 4.4, winM, 14); var md = (q[0] + q[1]) / 2; arc(W - 0.13, md - 1.4, md + 1.4, 1.2, 2.9, bas({ map: fT, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending }), 2);
      for (var d = q[0]; d <= q[1] + 0.1; d += (q[1] - q[0]) / 5) mull.push(d);
      [0.72, 5.13].forEach(function (y) { arc(W - 0.16, q[0], q[1], y, 0.07, ledM, 14); });
      var r0 = W - 1.15, r1 = W - 0.12; add(new THREE.Mesh(K.sector(THREE, r0, r1, q[0], q[1], 0.5), stone)); add(new THREE.Mesh(K.sector(THREE, r0 + 0.08, r1 - 0.05, q[0] + 0.5, q[1] - 0.5, 0.02), soil)).position.y = 0.49; add(new THREE.Mesh(K.sector(THREE, r0 - 0.02, r0 + 0.04, q[0], q[1], 0.03), goldM)).position.y = 0.5; boxArc(q[0], q[1], (r0 + r1) / 2, r1 - r0, 0.55);
      for (d = q[0] + 1.5; d < q[1] - 1; d += low ? 2.6 : 1.5) { plants.push([d, r0 + 0.3 + r() * 0.5, 0.35 + r() * 0.5]); if (r() < 0.35) rocks.push([d + 0.8, r0 + 0.25, 0.2 + r() * 0.2, 0.5]); if (r() < 0.4) mush.push([d + 0.6, r0 + 0.25, 0.2 + r() * 0.25, 0.5]); }
    });
    inst(new THREE.BoxGeometry(0.09, 4.4, 0.1), navyM, mull, function (d) { dm.position.copy(at(d, W - 0.16, 2.95)); dm.rotation.y = d * D; });
    for (i = 0; i < (low ? 8 : 16); i++) mush.push([cq.deg + (r() - 0.5) * 13, W - 0.5 - r() * 0.9, 0.18 + r() * 0.4, 0]);
    for (i = 0; i < (low ? 14 : 28); i++) mush.push([i % 2 ? M.a0 + r() * 9 : M.a1 - r() * 9, M.r - 0.5 - r() * 0.7, 0.16 + r() * 0.34, 0]);
    inst(new THREE.IcosahedronGeometry(0.5, 1), std({ color: 0x2f6d33, roughness: 0.8, flatShading: true }), plants, function (q) { dm.position.copy(at(q[0], q[1], 0.5 + q[2] * 0.4)); dm.rotation.set(q[1], q[0] * 7, 0); dm.scale.set(q[2] * 1.1, q[2] * 0.85, q[2] * 1.1); }); inst(new THREE.DodecahedronGeometry(0.5, 0), std({ color: 0x4f9a43, roughness: 0.8, flatShading: true }), plants, function (q) { dm.position.copy(at(q[0] + 0.5, q[1] - 0.1, 0.5 + q[2] * 0.25)); dm.scale.set(q[2] * 0.7, q[2] * 0.5, q[2] * 0.7); });
    if (rocks.length) inst(new THREE.DodecahedronGeometry(0.5, 0), std({ color: 0x5f6f58, roughness: 0.9, flatShading: true }), rocks, function (q) { dm.position.copy(at(q[0], q[1], q[3] + q[2] * 0.3)); dm.rotation.set(q[0], q[1], 0); dm.scale.set(q[2] * 1.3, q[2] * 0.8, q[2]); });
    var capM = bas({ color: 0x46b8ff, transparent: true, opacity: 0.92 }); inst(new THREE.CylinderGeometry(0.04, 0.06, 1, 6), bas({ color: 0x9fe8ff }), mush, function (q) { dm.position.copy(at(q[0], q[1], q[3] + q[2] / 2)); dm.scale.set(q[2], q[2], q[2]); }); inst(new THREE.SphereGeometry(0.5, 10, 5, 0, 6.2832, 0, Math.PI / 2), capM, mush, function (q) { dm.position.copy(at(q[0], q[1], q[3] + q[2] * 0.95)); dm.scale.set(q[2] * 0.6, q[2] * 0.4, q[2] * 0.6); });
    var cl = []; for (i = 0; i < (low ? 14 : 30); i++) cl.push([154 + r() * 52, M.r - 0.45 - r() * 0.35, 0.2 + r() * 0.35, r()]); var crM = bas({ color: 0x7fd6ff, transparent: true, opacity: 0.9 }); crM.color.multiplyScalar(1.4); inst(new THREE.OctahedronGeometry(0.22, 0), crM, cl, function (q) { dm.position.copy(at(q[0], q[1], q[2] * 0.5)); dm.rotation.set((q[3] - 0.5) * 0.6, q[3] * 6, (q[3] - 0.5) * 0.5); dm.scale.set(q[2], q[2] * 2.4, q[2]); });

    // ── 9. 接觸陰影、藍色光霧、反射環境、呼吸燈 ──
    var csT = K.gradTex(THREE, "radial", [[0, "rgba(255,255,255,1)"], [0.55, "rgba(255,255,255,.6)"], [1, "rgba(255,255,255,0)"]]); inst(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial(off({ color: 0, alphaMap: csT, transparent: true, opacity: 0.45, depthWrite: false }, 4)), seats, function (d) { dm.position.copy(at(d, L.chairR, 0.04)); dm.rotation.x = -Math.PI / 2; }).receiveShadow = false;
    var fogM = new THREE.SpriteMaterial({ map: K.gradTex(THREE, "radial", [[0, "rgba(255,255,255,1)"], [1, "rgba(255,255,255,0)"]]), color: 0x4aa8ff, transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }); for (i = 0; i < 5; i++) { var sp = new THREE.Sprite(fogM); sp.position.copy(at(156 + i * 12, M.r - 0.9, 0.8)); sp.scale.set(3.6, 1.8, 1); G.add(sp); }
    (this._realLod || (this._realLod = [])).push({ im: G, c: new V3(o.x, o.y + 4, o.z), r: 15, d: 45 });
    (this.indoorEnvs || (this.indoorEnvs = [])).push({ pos: new V3(o.x, o.y + 3, o.z), mats: [floorM, topM, goldM, chrome, blueM, navyM, bodyM], low: low });
    this.anims.push(function (t, dt) { if (!G.visible) return; var b = 0.78 + Math.sin(t * 1.6) * 0.12; ringMs.forEach(function (m) { m.opacity = b; }); glowM.opacity = 0.32 + Math.sin(t * 2.2) * 0.08; halo.material.opacity = 0.16 + Math.sin(t * 1.3) * 0.07; flM.opacity = 0.75 + Math.sin(t * 3.1) * 0.2; capM.opacity = 0.8 + Math.sin(t * 2) * 0.12; fogM.opacity = 0.12 + Math.sin(t * 0.8) * 0.04; fT.offset.y = (fT.offset.y + (dt || 0.016) * 0.9) % 1; });
    this.treeHall = { group: G, layout: L, seats: seats };
    return G;
  };
})(window);
