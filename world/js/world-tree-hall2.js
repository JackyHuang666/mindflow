/*!
 * MFWorld Tree Hall 2F — 世界樹 2F「營運市場中心」，2026-12-25（第 1 步：整體空間＋中央巨樹與徽章；第 2 步：即時營運數據看板；第 3 步：地圖牆、白板、工作站）
 *   c.treeHall2({ x, z, y, rot })（公尺）：由 world-tree-isle.js 呼叫；共用 world-tree-hall.js 的 NS.hallKit。
 *   座標：以樹中心為原點，角度 φ 從 +Z 往 +X（光梯）量；主視角＝從光梯（90°）往中央看：左手邊 0°、右手邊 180°、正後方 270°。
 *     90° 光梯｜322～26° 數據看板牆（world-board.js）｜158～206° 世界地圖牆｜119～147° 今日目標白板、書架｜靠牆長桌與兩張中島桌（world-tree-hall2-team.js）｜214～314° 落地景觀窗｜光梯與巨樹之間：品牌展示桌（world-tree-hall2-team.js）
 *   人不在 2F 附近時整層不畫（keep）。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld; if (!NS || !NS.Ctx || !NS.hallKit || !NS.hallGrove) return;
  var P = NS.Ctx.prototype, K = NS.hallKit, rng = NS.util.rng, D = Math.PI / 180;
  var L = { wall: 14.45, floorR: 14.8, h: 8.85, lift: { r: 13.25, hole: 1.68 }, planter: 3.1, dash: [322, 386], map: [156, 208], board: [128, 150], win: [[214, 314], [32, 62]] };

  P.treeHall2 = function (o) {
    var THREE = this.THREE, self = this, low = this.low || this.phone, V3 = THREE.Vector3, dm = new THREE.Object3D(), r = rng(207), W = L.wall, i, k;
    var G = new THREE.Group(); G.name = "TreeHall2"; G.position.set(o.x, o.y, o.z); G.rotation.y = o.rot; this.live.add(G);
    var cr = Math.cos(o.rot), sr = Math.sin(o.rot), toW = function (deg, rr) { var x = Math.sin(deg * D) * rr, z = Math.cos(deg * D) * rr; return [o.x + x * cr + z * sr, o.z - x * sr + z * cr]; };
    var at = function (deg, rr, y) { return new V3(Math.sin(deg * D) * rr, y || 0, Math.cos(deg * D) * rr); };
    var add = function (m) {   // 材質帶 rep＝重複次數時直接乘進 UV，整層共用同一張貼圖（不複製，省顯示記憶體）
      var q = m.material.userData.rep, uv = q && m.geometry.attributes.uv; if (uv) for (var n = 0; n < uv.count; n++) uv.setXY(n, uv.getX(n) * q[0], uv.getY(n) * q[1]);
      m.castShadow = false; m.receiveShadow = true; G.add(m); return m; };
    var std = function (q) { return new THREE.MeshStandardMaterial(q); }, bas = function (q) { q.toneMapped = false; return new THREE.MeshBasicMaterial(q); };
    var cv = function (a, b) { var c = document.createElement("canvas"); c.width = a; c.height = b; return c; };
    var tex = function (c) { var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = self.aniso || 1; return t; }, flip = function (t) { t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1; return t; };
    var arc = function (rr, d0, d1, y0, h, mat) { var m = add(new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, h, Math.max(4, Math.round((d1 - d0) / 3)), 1, true, d0 * D, (d1 - d0) * D), mat)); m.position.y = y0 + h / 2; return m; };
    var inst = function (geo, mat, list, put) { var im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach(function (q, n) { dm.position.set(0, 0, 0); dm.rotation.set(0, 0, 0); dm.scale.set(1, 1, 1); put(q, n); dm.updateMatrix(); im.setMatrixAt(n, dm.matrix); }); im.receiveShadow = true; im.frustumCulled = false; G.add(im); return im; };
    var flat = function (geo, mat, y) { var m = add(new THREE.Mesh(geo, mat)); m.rotation.x = -Math.PI / 2; m.position.y = y; return m; };
    var RT = this.realTex ? function (n, c, u, v) { return self.realTex(n, c, u, v == null ? u : v); } : null;
    var glow = function (map, col, op, side) { return bas({ color: col, map: map, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, side: side == null ? THREE.DoubleSide : side }); };
    var off = function (q, n) { q.polygonOffset = true; q.polygonOffsetFactor = q.polygonOffsetUnits = -n; return q; };

    // ── 材質：溫潤木紋、米色石材、霧金、樹皮 ──
    var woodC = K.canvasTex(THREE, low ? 256 : 512, function (g, n) {   // 淺色橡木（橫紋）
      var q = rng(17); g.fillStyle = "#a8743f"; g.fillRect(0, 0, n, n);
      for (var a = 0; a < 190; a++) { var y = q() * n, wv = 1 + Math.floor(q() * 3); g.strokeStyle = "hsla(" + (27 + q() * 9) + ",50%," + (28 + q() * 30) + "%," + (0.12 + q() * 0.3) + ")"; g.lineWidth = 0.6 + q() * 2.6; g.beginPath(); for (var x = 0; x <= n; x += n / 16) g.lineTo(x, y + Math.sin(x / n * 6.2832 * wv + a) * 2.5); g.stroke(); }
    }, true); woodC.wrapS = woodC.wrapT = THREE.RepeatWrapping;
    var rep = function (m, u, v) { m.userData.rep = [u, v]; return m; };
    var woodM = function (u, v, q) { return rep(std(Object.assign({ map: woodC, roughness: 0.5, metalness: 0.02, emissiveMap: woodC, emissive: 0xffffff, emissiveIntensity: 0.12 }, q || {})), u, v); };
    var goldM = std({ color: 0xc99a4a, metalness: 0.85, roughness: 0.32, emissive: 0x4a3410, emissiveIntensity: 0.7 }), ledM = bas({ color: 0xffe2b0, side: THREE.DoubleSide }); ledM.color.multiplyScalar(1.25);
    var creamM = std({ color: 0xf3e9d8, roughness: 0.55, emissive: 0xffe9c8, emissiveIntensity: 0.5, side: THREE.DoubleSide });
    var barkM = std({ color: 0x5a3a20, roughness: 0.85 });   // 徽章背板（樹皮材質見 NS.hallBark）

    // ── 1. 地坪：米色碎拼石材＋弧形木紋拼花（從光梯流向兩側） ──
    var stT = K.canvasTex(THREE, low ? 512 : 1024, function (g, n) {   // 可平鋪的不規則石板
      var q = rng(41), C = 9, pt = []; g.fillStyle = "#b98f58"; g.fillRect(0, 0, n, n);
      for (var a = 0; a < C; a++) { pt.push([]); for (var b = 0; b < C; b++) pt[a].push([(b + 0.5 + (q() - 0.5) * 0.7) / C, (a + 0.5 + (q() - 0.5) * 0.7) / C, 70 + q() * 11, 30 + q() * 14, 33 + q() * 7]); }
      var S = low ? 256 : 512, im = g.createImageData(S, S), cc = pt.map(function (R) { return R.map(function (p) { var l = p[2] / 100, s = p[3] / 100, c1 = (1 - Math.abs(2 * l - 1)) * s, h = p[4] / 60, x = c1 * (1 - Math.abs(h % 2 - 1)), m = l - c1 / 2; return [(c1 + m) * 255, (x + m) * 255, m * 255]; }); }), nz = rng(8), gv = []; for (a = 0; a < 1024; a++) gv.push(nz());
      var vn = function (x, y) { var x0 = Math.floor(x), y0 = Math.floor(y), tx = x - x0, ty = y - y0, f = function (u, v) { return gv[((v & 31) << 5) | (u & 31)]; }; return (f(x0, y0) * (1 - tx) + f(x0 + 1, y0) * tx) * (1 - ty) + (f(x0, y0 + 1) * (1 - tx) + f(x0 + 1, y0 + 1) * tx) * ty; };
      for (var y = 0; y < S; y++) for (var x = 0; x < S; x++) { var u = x / S, v = y / S, d1 = 9, d2 = 9, bi = null, ca = Math.floor(v * C), cb = Math.floor(u * C);
        for (a = -1; a <= 1; a++) for (b = -1; b <= 1; b++) { var ra = (ca + a + C) % C, rb = (cb + b + C) % C, p = pt[ra][rb], dx = u - p[0] - Math.floor((cb + b) / C), dy = v - p[1] - Math.floor((ca + a) / C), d = Math.hypot(dx, dy); if (d < d1) { d2 = d1; d1 = d; bi = cc[ra][rb]; } else if (d < d2) d2 = d; }
        var e = Math.min(1, Math.max(0, (d2 - d1) * C * 11 - 0.12)), n1 = vn(u * 32, v * 32) * 0.6 + vn(u * 64 + 5, v * 64) * 0.4, ve = Math.pow(1 - Math.abs(2 * vn(u * 8 + n1, v * 8 + n1) - 1), 9) * 0.16, m2 = 0.93 + n1 * 0.11 - ve, Q = (y * S + x) * 4;
        im.data[Q] = (176 + (bi[0] * m2 - 176) * e); im.data[Q + 1] = (136 + (bi[1] * m2 - 136) * e); im.data[Q + 2] = (84 + (bi[2] * m2 - 84) * e); im.data[Q + 3] = 255; }
      var c2 = cv(S, S); c2.getContext("2d").putImageData(im, 0, 0); g.drawImage(c2, 0, 0, n, n);
    }, true); stT.wrapS = stT.wrapT = THREE.RepeatWrapping; stT.repeat.set(1 / 6.2, 1 / 6.2);
    var floorM = std({ color: 0xc4b294, map: stT, roughness: 0.28, metalness: 0.03, envMapIntensity: 0.35, emissiveMap: stT, emissive: 0xffdfb4, emissiveIntensity: 0.34 });
    var hole = function (s, x, rr) { var h = new THREE.Path(); h.absarc(x, 0, rr, 0, Math.PI * 2, true); s.holes.push(h); return s; }, disk = function (rr) { var s = new THREE.Shape(); s.absarc(0, 0, rr, 0, Math.PI * 2, false); return s; };
    flat(new THREE.ShapeGeometry(hole(disk(L.floorR), L.lift.r, 1.55), 48), floorM, 0.015);
    var inlayM = std(off({ color: 0xd8c4b0, map: woodC, roughness: 0.34, metalness: 0.02, envMapIntensity: 0.35, emissiveMap: woodC, emissive: 0xffe2bc, emissiveIntensity: 0.34 }, 2)), edgeM = bas(off({ color: 0xc99a4a, toneMapped: false }, 3));
    var ribbon = function (pts, w0, w1) {   // 弧形木紋帶（兩側細金線）
      var cu = new THREE.CatmullRomCurve3(pts.map(function (q) { return at(q[0], q[1]); })), Ln = cu.getLength(), n = Math.ceil(Ln / 0.35), mk = function (a, b, mat, y) { var ps = [], uv = [], ix = []; for (var j = 0; j <= n; j++) { var t = j / n, p = cu.getPointAt(t), T = cu.getTangentAt(t), hw = (w0 + (w1 - w0) * t) / 2; ps.push(p.x + T.z * (hw * a[0] + a[1]), y, p.z - T.x * (hw * a[0] + a[1]), p.x + T.z * (hw * b[0] + b[1]), y, p.z - T.x * (hw * b[0] + b[1])); uv.push(t * Ln / 2.4, 0, t * Ln / 2.4, hw); if (j < n) ix.push(j * 2, j * 2 + 1, j * 2 + 2, j * 2 + 1, j * 2 + 3, j * 2 + 2); } var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(ps, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); mat.side = THREE.DoubleSide; add(new THREE.Mesh(g, mat)); };
      mk([-1, 0], [1, 0], inlayM, 0.024); mk([-1, -0.03], [-1, 0.01], edgeM, 0.028); mk([1, -0.01], [1, 0.03], edgeM, 0.028);
    };
    ribbon([[84, 11.2], [70, 8.6], [42, 6.1], [10, 5.2], [-30, 5.6], [-62, 7.6], [-80, 10.8], [-88, 13.6]], 1.0, 1.5); ribbon([[96, 11.2], [111, 8.4], [140, 6.2], [172, 5.6], [208, 6.4], [232, 8.8], [243, 12.6]], 1.0, 1.4); ribbon([[118, 13.6], [126, 11.4], [146, 9.6], [172, 9.2], [196, 10.6], [206, 13.4]], 0.7, 1.0); ribbon([[62, 13.6], [50, 11], [28, 9.4], [2, 9.2], [-22, 10.8], [-32, 13.4]], 0.7, 1.0);
    flat(new THREE.RingGeometry(L.planter, L.planter + 0.55, 72, 1), inlayM, 0.026);

    // ── 2. 環形牆：直條木格柵牆＋上緣暖光；景觀窗、光梯口（81～99°）留空 ──
    var slT = K.canvasTex(THREE, low ? 256 : 512, function (g, n) { g.drawImage(woodC.image, 0, 0, n, n); g.save(); g.translate(n / 2, n / 2); g.rotate(Math.PI / 2); g.drawImage(woodC.image, -n / 2, -n / 2, n, n); g.restore(); for (var a = 0; a < 16; a++) { var x = a * n / 16, gr = g.createLinearGradient(x, 0, x + n / 16, 0); gr.addColorStop(0, "rgba(50,26,8,.75)"); gr.addColorStop(0.16, "rgba(50,26,8,.1)"); gr.addColorStop(0.5, "rgba(255,225,170,.12)"); gr.addColorStop(0.9, "rgba(50,26,8,.12)"); gr.addColorStop(1, "rgba(50,26,8,.6)"); g.fillStyle = gr; g.fillRect(x, 0, n / 16 + 1, n); } }, true); slT.wrapS = slT.wrapT = THREE.RepeatWrapping;
    var wallSeg = function (a, b) { arc(W, a, b, 0, L.h, rep(std({ map: slT, roughness: 0.55, side: THREE.BackSide, emissiveMap: slT, emissive: 0xffffff, emissiveIntensity: 0.12 }), Math.max(1, Math.round((b - a) * D * W / 2.2)), 2)); arc(W - 0.05, a, b, 0, 0.14, goldM); };
    [[96.6, 214], [314, 392], [62, 83.4]].forEach(function (q) { wallSeg(q[0], q[1]); });
    var washT = K.gradTex(THREE, "vert", [[0, "rgba(255,255,255,1)"], [0.3, "rgba(255,255,255,.4)"], [1, "rgba(255,255,255,0)"]]);
    [[96.6, 214], [314, 392], [62, 83.4]].forEach(function (q) { arc(W - 0.07, q[0], q[1], 4.7, 2.1, glow(washT, 0xffc070, 0.3, THREE.BackSide)); });

    var lw = add(new THREE.Mesh(new THREE.CylinderGeometry(1.66, 1.66, L.h, 20, 1, true, -5 * D, 190 * D), rep(std({ map: slT, roughness: 0.55, side: THREE.BackSide, emissiveMap: slT, emissive: 0xffffff, emissiveIntensity: 0.12 }), 3, 2))); lw.position.set(L.lift.r, L.h / 2, 0); var ljM = rep(std({ map: slT, roughness: 0.55, side: THREE.DoubleSide, emissiveMap: slT, emissive: 0xffffff, emissiveIntensity: 0.12 }), 1, 2); [-1, 1].forEach(function (z) { var m = add(new THREE.Mesh(new THREE.PlaneGeometry(1.6, L.h), ljM)); m.position.set(13.85, L.h / 2, z * 1.67); });   // 光梯井背後的木格柵（遮住樹殼）

    // ── 3. 落地景觀窗（鏤空，直接看到戶外的 3D 學院；擋住視線的樹幹由 world-tree-isle.js 的 VIEW 處理；細金屬框、上下木作） ──
    var mull = [], glassM = bas({ color: 0xcfe8ff, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.BackSide });   // 淡淡的玻璃
    L.win.forEach(function (q) { var span = q[1] - q[0]; arc(W - 0.02, q[0], q[1], 0.35, 6.3, glassM); var sl = add(new THREE.Mesh(K.sector(THREE, W - 0.12, 15.1, q[0], q[1], 0.05, 48), woodM(1, 1))); sl.position.y = 0.33;   // 窗台（蓋住樓板邊緣）
     
      for (var d = 0, c = Math.round(span / 8.4); d <= c; d++) mull.push(q[0] + span * d / c);
      arc(W - 0.04, q[0], q[1], 0, 0.36, woodM(span / 9, 0.3, { side: THREE.BackSide })); arc(W - 0.04, q[0], q[1], 6.62, L.h - 6.62, woodM(span / 9, 1, { side: THREE.BackSide })); arc(W - 0.09, q[0], q[1], 3.95, 0.09, creamM); arc(W - 0.09, q[0], q[1], 6.58, 0.07, ledM); arc(W - 0.09, q[0], q[1], 0.33, 0.05, goldM); });
    inst(new THREE.BoxGeometry(0.08, 6.3, 0.12), std({ color: 0xe9e3d6, roughness: 0.4, metalness: 0.3, emissive: 0x6a6458, emissiveIntensity: 0.4 }), mull, function (d) { dm.position.copy(at(d, W - 0.12, 3.5)); dm.rotation.y = d * D; });
    var sunM = glow(K.gradTex(THREE, "radial", [[0, "rgba(255,255,255,1)"], [1, "rgba(255,255,255,0)"]]), 0xfff0d0, 0.16); for (i = 0; i < 5; i++) { var sm = flat(new THREE.PlaneGeometry(3.2, 7), sunM, 0.035); sm.position.copy(at(228 + i * 18, 10.4, 0.035)); sm.rotation.z = (228 + i * 18) * D; }   // 窗光落在地板
    (this.todHooks || (this.todHooks = [])).push(function (T) { sunM.opacity = 0.16 * (1 - 0.9 * ((T && T.night) || 0)); });   // 夜晚沒有陽光

    // ── 4. 天花：三層退縮的弧形木作＋暖光槽、中央天窗；光梯井留洞 ──
    var ceilM = rep(std({ map: woodC, roughness: 0.55, side: THREE.DoubleSide, emissiveMap: woodC, emissive: 0xffffff, emissiveIntensity: 0.2 }), 0.22, 0.22);
    var LV = [[14.9, 11.3, 7.15], [11.7, 7.9, 7.95], [8.3, 5.0, 8.6]];
    LV.forEach(function (q, n) { var s = hole(disk(q[0]), 0, q[1]); if (!n) hole(s, L.lift.r, L.lift.hole); var m = add(new THREE.Mesh(new THREE.ShapeGeometry(s, 64), ceilM)); m.rotation.x = -Math.PI / 2; m.position.y = q[2];
      var band = function (a, b) { arc(q[1], a, b, q[2], 0.42, creamM); }; if (n) band(0, 360); else band(97, 443);                                          // 內緣白色弧形收邊（光梯處斷開）
      var led = add(new THREE.Mesh(new THREE.TorusGeometry(q[1] + 0.12, 0.045, 6, 96), ledM)); led.rotation.x = Math.PI / 2; led.position.y = q[2] + 0.46; });
    var coveM = bas({ color: 0xffd7a0, side: THREE.DoubleSide }); LV.slice(0, 2).forEach(function (q, n) { var y1 = LV[n + 1][2]; arc(LV[n + 1][0] - 0.1, 0, 360, q[2], y1 - q[2], coveM); flat(new THREE.RingGeometry(q[1], LV[n + 1][0] - 0.1, 96, 1), glow(null, 0xffc27a, 0.3), y1 - 0.01); });   // 光槽往上洗亮
    var sk = add(new THREE.Mesh(new THREE.CircleGeometry(5.0, 48), bas({ color: 0xbfe2f6 }))); sk.rotation.x = Math.PI / 2; sk.position.y = 8.84;
    inst(new THREE.BoxGeometry(0.09, 0.1, 5), creamM, [0, 45, 90, 135, 180, 225, 270, 315], function (d) { dm.position.copy(at(d, 2.5, 8.78)); dm.rotation.y = d * D; });
    var dl = []; for (i = 0; i < 24; i++) if (Math.abs(i * 15 - 90) > 8) dl.push([i * 15, 12.7, 7.13]); for (i = 0; i < 16; i++) dl.push([i * 22.5 + 11, 9.6, 7.93]); inst(new THREE.CircleGeometry(0.09, 12), bas({ color: 0xfff2d4, side: THREE.DoubleSide }), dl, function (q) { dm.position.copy(at(q[0], q[1], q[2])); dm.rotation.x = Math.PI / 2; });

    // ── 5. 中央巨樹：一股股扭轉的樹幹往上散成枝幹撐住天花，底部板根；藤葉、小燈 ──
    //   樹的做法和 1F 相同（world-hall-grove.js）：樹枝自然彎曲、末端沒入天花、相鄰的樹不相連
    var fairy = [], Tp = function (a) { return a.map(function (e) { return at(e[0], e[1], e[2]); }); }, gv = NS.hallGrove(this, { G: G, low: low, seed: 207, ceil: 8.84, plants: "h2" }), tops = [];
    for (i = 0; i < 9; i++) { var bd = i * 40 + 12 + (r() - 0.5) * 12, tw = (r() - 0.5) * 16; tops.push(Tp(i % 2 ? [[bd, 2.5, 6.1], [bd + tw * 0.3, 4.4, 7.25], [bd + tw * 0.6, 6.5, 7.72], [bd + tw * 0.8, 8.7, 7.84], [bd + tw, 10.7, 7.98]] : [[bd, 2.2, 6.4], [bd + tw * 0.4, 3.7, 7.6], [bd + tw * 0.7, 5.4, 8.3], [bd + tw, 7.4, 8.64]])); }   // 長枝：沒入第二、三層天花
    gv.tree(0, 0, { s: 1.95, up: 4.7, tw: 1, tops: tops, roots: low ? 8 : 14, rootLen: 0.85, thin: 1, leaf: 26, light: 30 });
    // 牆邊的 6 棵樹（分區的分界）：沿牆的枝往上彎進天花，不跨到隔壁
    var gw = NS.hallGrove(this, { G: G, low: low, seed: 58, ceil: 7.15 }); [[153, 13.75, 0.62, 1], [211, 13.7, 0.72, 1], [317, 13.7, 0.76, 0.85], [29, 13.7, 0.76, 0.85], [66, 13.85, 0.55, 0.65], [113, 13.85, 0.55, 0.65]].forEach(function (q, n) { var d = q[0], p = at(d, q[1]), side = function (s) { var e = s * q[3]; return Tp([[d + e * 1.6, 13.72, 5.6], [d + e * 5, 13.86, 6.35], [d + e * 9, 13.7, 6.85], [d + e * 12.5, 13.3, 7.19]]); };
      gw.tree(p.x, p.z, { s: q[2], up: 4.6, tw: n % 2 ? -1 : 1, tops: [side(1), side(-1), Tp([[d, 13, 5.8], [d + 2, 12.4, 6.6], [d + 4, 11.75, 7.19]])], crown: 2, roots: 6, rootLen: 0.7, thin: 1, leaf: 16, light: 12 }); var c = toW(d, q[1]); self.phys.addCircleObstacle(c[0], c[1], 0.55, o.y, o.y + 7); });
    // 垂藤（天花三層光槽的邊緣）
    for (i = 0; i < (low ? 9 : 24); i++) { var vd = r() * 360, vr = [5.05, 7.95, 11.35][i % 3], vy = [8.75, 8.05, 7.25][i % 3], vl = 0.7 + r() * 1.3; if (vr > 11 && Math.abs(((vd - 90 + 540) % 360) - 180) < 14) continue; var vp = at(vd, vr, vy); gv.vine([vp, new V3(vp.x + 0.05, vy - vl * 0.5, vp.z), new V3(vp.x - 0.04, vy - vl, vp.z + 0.05)], 0.014, { leaf: Math.round(vl * 15), end: 0.5 }); }
    var leafC = function (draw) { var c = cv(128, 128); draw(c.getContext("2d")); return tex(c); };
    var leafM = function (t, e) { return std({ map: t, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8, envMapIntensity: 0.35, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: e }); };
    var tint = function (im, a, b) { var c = new THREE.Color(), n = im.count; for (var j = 0; j < n; j++) { var s = a + r() * b; c.setRGB(s * (0.9 + r() * 0.25), s, s * (0.8 + r() * 0.2)); im.setColorAt(j, c); } };

    // ── 6. 圓形花台：木作矮緣、蕨類、闊葉 ──
    var PR = L.planter, soil = std({ color: 0x3a2a18, roughness: 1 }); add(new THREE.Mesh(K.sector(THREE, PR - 0.16, PR, 0, 360, 0.3, 72), woodM(0.5, 0.5))); flat(new THREE.CircleGeometry(PR - 0.1, 40), soil, 0.24);
    var ringL = add(new THREE.Mesh(new THREE.TorusGeometry(PR + 0.01, 0.018, 5, 72), ledM)); ringL.rotation.x = Math.PI / 2; ringL.position.y = 0.06; var pc = toW(0, 0); this.phys.addCircleObstacle(pc[0], pc[1], PR, o.y - 0.5, o.y + 8);
    var fernT = leafC(function (g) { g.strokeStyle = "#4f8a34"; g.lineWidth = 3; g.beginPath(); g.moveTo(64, 128); g.lineTo(64, 2); g.stroke(); for (var a = 0; a < 21; a++) { var y = 122 - a * 5.8, l = Math.sin(Math.min(1, (a + 3) / 9) * 1.57) * (1 - a / 23) * 58 + 3; [-1, 1].forEach(function (s) { var gr = g.createLinearGradient(64, 0, 64 + s * l, 0); gr.addColorStop(0, "#4c8a30"); gr.addColorStop(1, "#9ed05c"); g.fillStyle = gr; g.beginPath(); g.moveTo(64, y + 2.6); g.quadraticCurveTo(64 + s * l * 0.6, y + 1, 64 + s * l, y - 9); g.quadraticCurveTo(64 + s * l * 0.5, y - 6, 64, y - 2.4); g.fill(); }); } });
    var fg = new THREE.PlaneGeometry(0.36, 1, 1, 5), fp = fg.attributes.position; for (i = 0; i < fp.count; i++) { var ft = fp.getY(i) + 0.5; fp.setXYZ(i, fp.getX(i), Math.sin(ft * 1.75) * 0.62, ft * 0.35 + ft * ft * 0.42); } fg.computeVertexNormals();
    var fr = [], NP = NS.hallPlants, bed = function (cx, cz, yy, s, isPot) { if (NP && !isPot) gv.plant(Math.round(cx * 7 + cz * 5) % 3 ? "fern" : "broad", cx, yy, cz, s * 0.85); var n = low ? 6 : 10, a0 = r() * 6.28; for (var a = 0; a < n; a++) fr.push([cx, yy, cz, a0 + a / n * 6.283 + r() * 0.4, s * (0.75 + r() * 0.45), (r() - 0.5) * 0.35]); };
    for (i = 0; i < (low ? 14 : 30); i++) { var fd = i / (low ? 14 : 30) * 360 + r() * 9, fp2 = at(fd, 2.35 + r() * 0.45, 0); bed(fp2.x, fp2.z, 0.22, 0.75 + r() * 0.4); }
    [[320, 388], [214, 226], [300, 314]].forEach(function (q) { add(new THREE.Mesh(K.sector(THREE, W - 1.15, W - 0.1, q[0], q[1], 0.32), woodM(0.4, 0.4))); add(new THREE.Mesh(K.sector(THREE, W - 1.05, W - 0.12, q[0] + 0.4, q[1] - 0.4, 0.02), soil)).position.y = 0.31;   // 牆邊花槽
      for (var d = q[0] + 2; d < q[1] - 1; d += low ? 6 : 3.4) { var p = at(d, W - 0.7 + (r() - 0.5) * 0.3); bed(p.x, p.z, 0.32, 0.8 + r() * 0.35); } for (d = q[0]; d < q[1]; d += 6) { var e = Math.min(6, q[1] - d), bp = toW(d + e / 2, W - 0.62); self.phys.addBoxObstacle(bp[0], bp[1], 2 * W * Math.sin(e / 2 * D) + 0.05, 1.1, (d + e / 2) * D + o.rot, o.y, o.y + 1.4); } });
    // 第 3 區：世界地圖牆、今日目標白板、書架、團隊工作站（world-tree-hall2-team.js；盆栽共用這裡的蕨葉）
    if (this.treeHall2Team) this.treeHall2Team({ o: o, G: G, W: W, low: low, at: at, toW: toW, add: add, arc: arc, std: std, bas: bas, tex: tex, flip: flip, woodM: woodM, goldM: goldM, ledM: ledM, bed: bed, gv: gv });
    if (NP) { for (i = 0; i < fr.length * 3; i++) r(); } else tint(inst(fg, leafM(fernT, 0.18), fr, function (q) { dm.position.set(q[0], q[1], q[2]); dm.rotation.set(q[5], q[3], 0, "YXZ"); dm.scale.setScalar(q[4]); }), 0.7, 0.45);
    var broadT = leafC(function (g) { var gr = g.createLinearGradient(0, 0, 128, 0); gr.addColorStop(0, "#2f6b2c"); gr.addColorStop(0.5, "#6aa845"); gr.addColorStop(1, "#2f6b2c"); g.fillStyle = gr; g.beginPath(); g.moveTo(64, 2); g.quadraticCurveTo(116, 48, 88, 104); g.quadraticCurveTo(64, 130, 40, 104); g.quadraticCurveTo(12, 48, 64, 2); g.fill(); g.strokeStyle = "rgba(215,235,160,.8)"; g.lineWidth = 3; g.beginPath(); g.moveTo(64, 6); g.lineTo(64, 126); g.stroke(); g.lineWidth = 1.3; for (var a = 0; a < 7; a++) [-1, 1].forEach(function (s) { g.beginPath(); g.moveTo(64, 110 - a * 13); g.lineTo(64 + s * 26, 92 - a * 13); g.stroke(); }); });
    var bg = new THREE.PlaneGeometry(0.34, 0.6, 1, 3), bpp = bg.attributes.position; for (i = 0; i < bpp.count; i++) { var bt = bpp.getY(i) / 0.6 + 0.5; bpp.setXYZ(i, bpp.getX(i), bt * 0.5, bt * bt * 0.3 + bt * 0.08); } bg.computeVertexNormals(); var bl = []; for (i = 0; i < (low ? 26 : 90); i++) { var q9 = at(r() * 360, 2.0 + r() * 0.85, 0.24 + r() * 0.2); bl.push([q9.x, q9.y, q9.z, r() * 6.28, 0.7 + r() * 0.6]); }
    if (NP) { bl.forEach(function (q, n) { for (var k = 0; k < 4; k++) r(); if (n % 5 === 0) gv.plant("broad", q[0], 0.24, q[2], 0.62 + 0.25 * (q[4] - 0.7)); }); } else tint(inst(bg, leafM(broadT, 0.15), bl, function (q) { dm.position.set(q[0], q[1], q[2]); dm.rotation.set((r() - 0.5) * 0.4, q[3], 0, "YXZ"); dm.scale.setScalar(q[4]); }), 0.7, 0.4);

    // ── 7. 徽章「營運市場中心」：深木圓盤、霧金框、背光圈（面向光梯） ──
    var BR = 1.34, B = new THREE.Group(); B.position.copy(at(90, 2.08, 2.05)); B.rotation.y = Math.PI / 2; G.add(B); var bad = function (m) { m.castShadow = false; B.add(m); return m; };
    var cyl = function (rr, d, mat, z) { var m = bad(new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, d, 64), mat)); m.rotation.x = Math.PI / 2; m.position.z = z; return m; }, darkW = std({ color: 0x3a261a, roughness: 0.55, emissive: 0x1a0f08, emissiveIntensity: 0.8 }), bronze = std({ color: 0x8f7246, metalness: 0.8, roughness: 0.42, emissive: 0x2e2008, emissiveIntensity: 0.8 });
    cyl(BR + 0.3, 0.2, darkW, -0.08); cyl(BR + 0.28, 0.06, barkM, -0.2); var mt = function (rr, tb, mat, z) { var m = bad(new THREE.Mesh(new THREE.TorusGeometry(rr, tb, 10, 72), mat)); m.position.z = z; return m; }; mt(BR + 0.3, 0.05, bronze, 0.02); mt(BR + 0.1, 0.095, goldM, 0.05); mt(BR + 0.0, 0.028, ledM, 0.07);
    [0, 90, 180, 270].forEach(function (d) { var m = bad(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.2), bronze)); m.position.set(Math.sin(d * D) * (BR + 0.3), Math.cos(d * D) * (BR + 0.3), 0); m.rotation.z = -d * D; var s = bad(new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), goldM)); s.position.set(m.position.x, m.position.y, 0.12); });
    var fc = cv(low ? 512 : 1024, low ? 512 : 1024), fT = tex(fc), face = bad(new THREE.Mesh(new THREE.CircleGeometry(BR, 72), std({ map: fT, roughness: 0.6, emissiveMap: fT, emissive: 0xffffff, emissiveIntensity: 0.62 }))); face.position.z = 0.04;
    var paint = function (logo) {
      var g = fc.getContext("2d"), S = fc.width / 1024; g.setTransform(S, 0, 0, S, 0, 0); g.globalCompositeOperation = "source-over"; g.fillStyle = "#33221a"; g.fillRect(0, 0, 1024, 1024); var q = rng(5); for (var a = 0; a < 260; a++) { g.fillStyle = "rgba(" + (q() < 0.5 ? "90,62,42," : "18,10,6,") + (0.06 + q() * 0.16) + ")"; g.fillRect(q() * 1024, 0, 1 + q() * 5, 1024); }
      var gr = g.createRadialGradient(512, 512, 330, 512, 512, 512); gr.addColorStop(0, "rgba(255,180,90,0)"); gr.addColorStop(0.75, "rgba(255,176,84,.16)"); gr.addColorStop(1, "rgba(255,206,130,.85)"); g.fillStyle = gr; g.fillRect(0, 0, 1024, 1024);
      var gd = g.createLinearGradient(0, 100, 0, 800); gd.addColorStop(0, "#f7dc9a"); gd.addColorStop(1, "#d9a655"); if (logo) { var lc2 = cv(512, 512); K.emblem(lc2.getContext("2d"), 512); g.drawImage(lc2, 332, 66, 360, 360); }
      g.textAlign = "center"; g.fillStyle = gd; g.shadowColor = "rgba(0,0,0,.6)"; g.shadowBlur = 6; g.shadowOffsetY = 4; g.font = "900 138px " + K.SANS; g.fillText("營運市場中心", 512, 560, 780); g.shadowBlur = 0; g.shadowOffsetY = 0; g.font = "600 47px " + K.SANS; g.fillText("MARKET DEVELOPMENT CENTER", 512, 640, 760);
      g.fillRect(170, 688, 684, 3); g.save(); g.translate(512, 690); g.rotate(Math.PI / 4); g.fillRect(-8, -8, 16, 16); g.restore(); g.font = "700 50px " + K.SANS; g.fillText("創造價值 ・ 連結市場 ・ 擴大影響", 512, 776, 700); fT.needsUpdate = true;
    }; paint(false); K.onLogo(function () { paint(true); });
    var haloM = glow(K.gradTex(THREE, "radial", [[0, "rgba(255,255,255,1)"], [0.55, "rgba(255,255,255,.7)"], [1, "rgba(255,255,255,0)"]]), 0xffb060, 0.2, THREE.FrontSide), hl = bad(new THREE.Mesh(new THREE.PlaneGeometry(5.6, 5.6), haloM)); hl.position.z = -0.26;
    // 抱住徽章的樹根
    for (i = 0; i < 4; i++) { var wr = [], wp = i * 1.571, wn = low ? 22 : 40; for (k = 0; k <= wn; k++) { var wa = (-90 + 360 * k / wn) * D, wq = k / wn * 6.2832 * 5 + wp, wR = BR + 0.46 + Math.sin(wq) * 0.1; wr.push(new V3(2.04 + Math.cos(wq) * 0.1, 2.05 + Math.sin(wa) * wR, -Math.cos(wa) * wR)); } gv.vine(wr, 0.085 + (i % 2) * 0.02, { ridge: 0.8, prof: [[0, 1], [1, 1]], leaf: low ? 6 : 14, light: 10, rs: low ? 5 : 9 }); }   // 一圈纏繞的樹根（接縫在下方，被蕨類遮住）
    gv.flush(); gw.flush();
    var wb = function (n) { for (var j = 0; j < n; j++) { var a = r() * 6.283; if (Math.abs(Math.sin(a)) > 0.93) continue; fairy.push(2.28 + r() * 0.08, 2.05 + Math.sin(a) * (BR + 0.55 + r() * 0.15), Math.cos(a) * (BR + 0.55 + r() * 0.15)); } }; wb(26);
    var fG = new THREE.BufferGeometry(); fG.setAttribute("position", new THREE.Float32BufferAttribute(fairy, 3)); var flM = new THREE.PointsMaterial({ color: 0xffdc94, map: this.softDotTex ? this.softDotTex() : null, size: 0.11, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }); G.add(new THREE.Points(fG, flM));
    var ip = toW(90, 4.6), ep = null; (this.interacts || (this.interacts = [])).push(ep = { x: ip[0], z: ip[1], y: o.y, r: 1.7, name: "營運市場中心", sub: "創造價值・連結市場・擴大影響", btn: "🌿 查看", act: function () { self.viewer && self.viewer({ n: 1, i: 0, draw: function (c3) { c3.width = c3.height = 900; c3.getContext("2d").drawImage(fc, 0, 0, 900, 900); return "營運市場中心"; } }); } });

    // ── 第 2 區：即時營運數據看板（弧形 LED 牆；內容與 GM 編輯在 world-board.js） ──
    if (NS.Board) {
      var bs = NS.Board.size("market"), bw = 60, bH = bw * D * (W - 0.24) * bs[1] / bs[0], bc = cv(low ? 1024 : 2048, 1); bc.height = Math.round(bc.width * bs[1] / bs[0]); var bT = tex(bc), b0 = 354 - bw / 2, b1 = 354 + bw / 2, by = 0.9;
      NS.Board.draw("market", bc); NS.Board.onChange("market", function (d) { NS.Board.draw("market", bc, d); bT.needsUpdate = true; });
      arc(W - 0.2, b0 - 0.7, b1 + 0.7, by - 0.16, bH + 0.32, std({ color: 0x2a1c10, roughness: 0.5, side: THREE.BackSide, emissive: 0x140c06, emissiveIntensity: 1 })); arc(W - 0.24, b0, b1, by, bH, bas({ map: flip(bT), side: THREE.BackSide, color: 0xe8e8e8 }));
      [by - 0.1, by + bH + 0.05].forEach(function (y) { arc(W - 0.23, b0 - 0.4, b1 + 0.4, y, 0.05, ledM); }); [b0 - 0.3, b1 + 0.3].forEach(function (d) { var m = add(new THREE.Mesh(new THREE.BoxGeometry(0.05, bH + 0.2, 0.03), ledM)); m.position.copy(at(d, W - 0.24, by + bH / 2)); m.rotation.y = d * D; });
      var bp = toW(354, 10.6), bView = function () { self.viewer && self.viewer({ n: 1, i: 0, draw: function (c3) { c3.width = 1900; c3.height = Math.round(1900 * bs[1] / bs[0]); NS.Board.draw("market", c3); return NS.Board.get("market").head.title; } }); };
      this.interacts.push({ x: bp[0], z: bp[1], y: o.y, r: 3, name: "即時營運數據看板", sub: NS.Board.isGM ? "GM 可以直接修改內容" : "靠近看看板內容", btn: NS.Board.isGM ? "✏️ 編輯" : "📊 查看", act: function () { NS.Board.isGM ? NS.Board.edit("market") : bView(); } });
    }

    // ── 9. 只在人在 2F 附近時才畫；反射環境、呼吸燈 ──
    (this._realLod || (this._realLod = [])).push({ im: G, c: new V3(o.x, o.y + 4, o.z), r: 12, d: 30 });
    [floorM, goldM, bronze, inlayM].forEach(function (m) { if (m.onBeforeCompile && /lights/.test(m.onBeforeCompile)) return; m.onBeforeCompile = function (sh) { sh.fragmentShader = sh.fragmentShader.replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n reflectedLight.directSpecular *= 0.0;"); }; });   // 室內沒有直射陽光：地板、桌面不反白
    (this.indoorEnvs || (this.indoorEnvs = [])).push({ pos: new V3(o.x + 0, o.y + 4.4, o.z), mats: [floorM, goldM, bronze, inlayM], low: low });
    this.anims.push(function (t) { if (!G.visible) return; var fo = 0.82 + Math.sin(t * 2.6) * 0.15; flM.opacity = fo; if (gv.fairyM) gv.fairyM.opacity = gw.fairyM.opacity = fo; haloM.opacity = 0.2 + Math.sin(t * 1.2) * 0.05; });
    this.treeHall2G = { group: G, layout: L };
    return G;
  };
})(window);
