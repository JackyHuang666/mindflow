/*!
 * MFWorld Tree Hall 3F — 世界樹 3F「內容傳播中心」，2026-12-25
 *   c.treeHall3({ x, z, y, rot })（公尺）：由 world-tree-isle.js 呼叫；共用 NS.hallKit（world-tree-hall.js）與 NS.hallGrove（world-hall-grove.js）。
 *   座標：以樹中心為原點，角度 φ 從 +Z 往 +X（光梯）量；從光梯（90°）往中央看：左手邊 0°、右手邊 180°、正後方 270°。
 *     5～46° 品牌主視覺牆｜54～80° 曲木拱門｜90° 光梯｜99～131° 木格柵牆與 Podcast 吧台｜140～186° 社群內容行事曆（world-board.js：calendar）與矮書櫃
 *     197～274°、296～356° 拱窗（鏤空，直接看到戶外的 3D 學院）｜277～293° 展示書架｜中央發光巨樹｜家具：world-tree-hall3-studio.js
 *   流線光帶（青藍＝內容、暖金＝影響力）：樹幹 → 地板 → 各區、品牌牆、拱門、天花都用 band()，同一個著色器、一次繪製。
 *   人不在 3F 附近時整層不畫（_realLod）。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld; if (!NS || !NS.Ctx || !NS.hallKit || !NS.hallGrove) return;
  var P = NS.Ctx.prototype, K = NS.hallKit, rng = NS.util.rng, D = Math.PI / 180;
  var L = { wall: 14.45, floorR: 14.8, h: 8.85, lift: { r: 13.25, hole: 1.68 }, mound: 3.1, brand: [5, 46], arch: [54, 80], slat: [99, 131], cal: [141, 185, 1.55], shelf: [277, 293], win: [[197, 274, 3], [296, 356, 2]] };

  P.treeHall3 = function (o) {
    var THREE = this.THREE, self = this, low = this.low || this.phone, V3 = THREE.Vector3, r = rng(311), W = L.wall, i, k;
    var G = new THREE.Group(); G.name = "TreeHall3"; G.position.set(o.x, o.y, o.z); G.rotation.y = o.rot; this.live.add(G);
    var cr = Math.cos(o.rot), sr = Math.sin(o.rot), toW = function (deg, rr) { var x = Math.sin(deg * D) * rr, z = Math.cos(deg * D) * rr; return [o.x + x * cr + z * sr, o.z - x * sr + z * cr]; };
    var at = function (deg, rr, y) { return new V3(Math.sin(deg * D) * rr, y || 0, Math.cos(deg * D) * rr); };
    var add = function (m) { var q = m.material.userData.rep, uv = q && m.geometry.attributes.uv; if (uv) for (var n = 0; n < uv.count; n++) uv.setXY(n, uv.getX(n) * q[0], uv.getY(n) * q[1]); m.castShadow = false; m.receiveShadow = true; G.add(m); return m; };
    var std = function (q) { return new THREE.MeshStandardMaterial(q); }, bas = function (q) { q.toneMapped = false; return new THREE.MeshBasicMaterial(q); }, rep = function (m, u, v) { m.userData.rep = [u, v]; return m; };
    var cv = function (a, b) { var c = document.createElement("canvas"); c.width = a; c.height = b; return c; };
    var tex = function (c) { var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = self.aniso || 1; return t; }, flip = function (t) { t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1; return t; };
    var arc = function (rr, d0, d1, y0, h, mat) { var m = add(new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, h, Math.max(4, Math.round((d1 - d0) / 3)), 1, true, d0 * D, (d1 - d0) * D), mat)); m.position.y = y0 + h / 2; return m; };
    var flat = function (geo, mat, y) { var m = add(new THREE.Mesh(geo, mat)); m.rotation.x = -Math.PI / 2; m.position.y = y; return m; };
    var RT = this.realTex ? function (n) { return self.realTex(n, 1, 1, 1); } : null, off = function (q, n) { q.polygonOffset = true; q.polygonOffsetFactor = q.polygonOffsetUnits = -n; return q; };
    var glow = function (map, col, op, side) { return bas({ color: col, map: map, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, side: side == null ? THREE.DoubleSide : side }); };
    var gw = NS.hallGrove(this, { G: G, low: low, seed: 93, ceil: 7.15, plants: "h3" }), gv = NS.hallGrove(this, { G: G, low: low, seed: 312, ceil: 8.84, plants: "h3" }), put = gw.put, T = gw.T, mul = gw.mul;   // gw＝牆邊的樹與合併家具、gv＝中央巨樹

    // ── 材質：橡木（天花）、胡桃木（牆、桌）、暖金與青藍燈帶、流光 ──
    var grain = function (base, h0, l0, l1, seed) { var t = K.canvasTex(THREE, low ? 256 : 512, function (g, n) { var q = rng(seed); g.fillStyle = base; g.fillRect(0, 0, n, n); for (var a = 0; a < 230; a++) { var y = q() * n, wv = 1 + Math.floor(q() * 3); g.strokeStyle = "hsla(" + (h0 + q() * 9) + ",50%," + (l0 + q() * l1) + "%," + (0.12 + q() * 0.3) + ")"; g.lineWidth = 0.6 + q() * 2.6; g.beginPath(); for (var x = 0; x <= n; x += n / 16) g.lineTo(x, y + Math.sin(x / n * 6.2832 * wv + a) * (2 + n / 160)); g.stroke(); } }, true); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
    var oakT = grain("#a8743f", 27, 28, 30, 17), walT = grain("#5e3a1a", 24, 9, 30, 23), wood = function (t, e, side) { return std({ map: t, roughness: 0.48, metalness: 0.02, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: e, side: side || THREE.FrontSide, envMapIntensity: 0.5 }); };
    var ledM = bas({ color: 0xffb050, side: THREE.DoubleSide }), cyM = bas({ color: 0x4ff0e4, side: THREE.DoubleSide }); ledM.color.multiplyScalar(1.15); var creamM = std({ color: 0xf3e9d8, roughness: 0.55, emissive: 0xffe9c8, emissiveIntensity: 0.5, side: THREE.DoubleSide });
    var goldM = std({ color: 0xc99a4a, metalness: 0.85, roughness: 0.32, emissive: 0x4a3410, emissiveIntensity: 0.7 });
    // 流線光帶：一條帶子裡有多股細光線（青藍＋暖金），會匯流、散開、收尖、交織並往前流動；線條在著色器裡算，近看不糊、遠看不閃，全部合成一次繪製
    //   band(中心線, 法線(p), 半寬(t), { mode: 0 細線｜1 中間有半透明青綠流體, tone: 0 青金各半～1 全金, seed, ends: [頭, 尾] 淡出長度 })
    var FX = { p: [], n: [], u: [], k: [], c: [], ix: [] }, fxU = { value: 0 };
    var band = function (pts, nrm, wd, q) { q = q || {}; var cu = new THREE.CatmullRomCurve3(pts, false, "centripetal"), Ln = cu.getLength(), n = Math.max(6, Math.ceil(Ln / (low ? 0.3 : 0.12))), sd = new V3(), e = q.ends || [0.12, 0.12]; cu.arcLengthDivisions = n * 2; cu.updateArcLengths(); for (var j = 0; j <= n; j++) { var t = j / n, p = cu.getPointAt(t), N = nrm(p, t), hw = wd(t), b = FX.p.length / 3; sd.crossVectors(cu.getTangentAt(t), N).normalize(); [-1, 1].forEach(function (g) { FX.p.push(p.x + sd.x * g * hw, p.y + sd.y * g * hw, p.z + sd.z * g * hw); FX.n.push(N.x, N.y, N.z); FX.u.push(t * Ln, g); FX.k.push(t, hw, q.mode || 0, q.seed || 0); FX.c.push(q.tone || 0, e[0], e[1]); }); if (j < n) FX.ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } };
    var fxM = new THREE.ShaderMaterial({ uniforms: { uT: fxU }, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, extensions: { derivatives: true }, defines: { NS: low ? 5 : 9 },
      vertexShader: "attribute vec4 aK; attribute vec3 aC; varying vec2 vU; varying vec4 vK; varying vec3 vC; void main(){ vU = uv; vK = aK; vC = aC; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: ["uniform float uT; varying vec2 vU; varying vec4 vK; varying vec3 vC;",
        "void main(){ float x = vU.x, v = vU.y, t = vK.x, hw = vK.y, sd = vK.w * 1.7, px = fwidth(v) * hw * 0.75 + 0.0006;",
        "  float ends = smoothstep(0.0, vC.y, t) * smoothstep(0.0, vC.z, 1.0 - t), open = 0.34 + 0.66 * pow(sin(3.1416 * clamp(t, 0.0, 1.0)), 0.8);",   // 兩端收攏、中段散開
        "  vec3 col = vec3(0.0); float al = 0.0;",
        "  vec3 cyD = vec3(0.0, 0.24, 0.27), cy = vec3(0.02, 0.78, 0.72), go = vec3(1.0, 0.43, 0.06);",
        "  if (vK.z > 0.5) { float e = (v + 0.12) / (0.66 * open), m = 1.0 - smoothstep(0.55, 1.0, abs(e)); float a = sin(x * 1.9 - uT * 0.9 + sd + sin(v * 3.2 + x * 0.8) * 1.6), b = sin(x * 3.1 - uT * 1.5 + v * 5.0 + sin(x * 1.3 + sd) * 2.0); float f = pow(0.5 + 0.5 * a, 3.0) * 0.6 + pow(0.5 + 0.5 * b, 7.0) * 0.7; col = mix(cyD, cy, clamp(f, 0.0, 1.0)); al = m * (0.42 + 0.4 * f); }",
        "  else { float g = pow(max(0.0, 1.0 - v * v), 2.0); col = mix(cy, go, smoothstep(-0.35, 0.35, v + vC.x * 1.02)); al = g * 0.2 * (0.75 + 0.25 * sin(x * 0.9 - uT * 0.8 + sd)); }",   // 光線映在表面上的柔光
        "  for (int i = 0; i < NS; i++) { float fi = float(i), u = fi / float(NS - 1), h = fract(sin(fi * 12.99 + vK.w * 3.1) * 437.58);",
        "    float o = mix(-0.8, 0.8, u) * open + 0.13 * sin(x * (0.34 + 0.22 * h) + fi * 1.9 + sd) * open;",
        "    float big = (i == 1 || i == NS - 2) ? 1.0 : 0.0, w = (mix(0.004, 0.008, h) + big * 0.013) * (0.45 + 0.55 * open), d = abs(v - o) * hw;",
        "    float pul = pow(0.5 + 0.5 * sin(x * (0.7 + h * 0.5) - uT * (1.1 + h) + h * 40.0), 5.0), aw = max(w, px), core = (1.0 - smoothstep(aw * 0.6, aw + px, d)) * min(1.0, w / px * 0.8 + 0.12);",
        "    float halo = exp(-d / (0.02 + big * 0.045)) * (0.22 + big * 0.26), s = (0.55 + big * 0.4 + pul * 0.45);",
        "    vec3 c = mix(cy, go, step(0.5 - vC.x * 0.51, u)); vec3 lc = mix(c, vec3(1.0, 0.93, 0.78), core * (0.1 + 0.42 * pul + 0.16 * big)); float la = clamp(max(core, halo) * s, 0.0, 1.0); col = mix(col, lc, la / max(la + al * (1.0 - la), 0.001)); al = la + al * (1.0 - la); }",
        "  al *= ends * (1.0 - smoothstep(0.9, 1.0, abs(v))); if (al < 0.004) discard; gl_FragColor = vec4(col, al);",
        "  #include <encodings_fragment>", "}"].join("\n") }); fxM.toneMapped = false;
    var tube = function (kind, pts, R, closed) { var cu = new THREE.CatmullRomCurve3(pts, !!closed); put(kind, new THREE.TubeGeometry(cu, Math.ceil(cu.getLength() / (low ? 0.5 : 0.25)), R, low ? 4 : 6, !!closed)); };

    // ── 1. 地坪：琥珀色大理石＋從樹根流向各區的光帶 ──
    var hole = function (s, x, rr) { var h = new THREE.Path(); h.absarc(x, 0, rr, 0, Math.PI * 2, true); s.holes.push(h); return s; }, disk = function (rr) { var s = new THREE.Shape(); s.absarc(0, 0, rr, 0, Math.PI * 2, false); return s; };
    var mbT = RT ? RT("../hall/marble_amber.jpg") : walT, floorM = rep(std({ color: 0x8c6c40, map: mbT, roughness: low ? 1 : 0.24, metalness: 0.03, envMapIntensity: 0.2, emissiveMap: mbT, emissive: 0xffc47c, emissiveIntensity: 0.5 }), 1 / 6.5, 1 / 6.5);
    flat(new THREE.ShapeGeometry(hole(disk(L.floorR), L.lift.r, 1.55), 48), floorM, 0.015);
    var UPV = new V3(0, 1, 0), upN = function () { return UPV; };
    // 六條流線：從樹幹流下（ARM[0]＝離開樹根的角度）→ 同方向旋出 → 流向 光梯、行事曆、靠窗長桌、展示書架、拱窗、品牌牆
    var ARM = [[42, 90, 11.3], [103, 161, 12.4], [158, 214, 11.6], [226, 284, 13.4], [268, 323, 12.6], [336, 394, 13.2]], R0 = 3.3;
    ARM.forEach(function (q, n) { var pts = []; for (var j = 0; j <= 14; j++) { var t = j / 14; pts.push(at(q[1] - (q[1] - q[0]) * Math.pow(1 - t, 2.1) + Math.sin(t * 6.2832) * (n % 2 ? 7.5 : 9.5), R0 + (q[2] - R0) * Math.pow(t, 0.92), 0.03)); } band(pts, upN, function (t) { return 0.72 - 0.2 * t + 0.16 * Math.sin(t * 6 + n); }, { seed: n + 1, ends: [0.05, 0.16] }); });
    [[10, 250, 3.45], [190, 425, 3.75]].forEach(function (q, n) { var pts = []; for (var d = q[0]; d <= q[1]; d += 12) pts.push(at(d, q[2] + 0.18 * Math.sin(d * D * 3 + n), 0.029)); band(pts, upN, function () { return 0.3; }, { seed: 11 + n, ends: [0.25, 0.25] }); });   // 繞著樹根的迴流

    // ── 2. 牆：胡桃木直板；各區另外貼上面板 ──
    var walM = wood(walT, 0.2, THREE.BackSide), walls = [[131, 197], [274, 296], [356, 443.4], [96.6, 131]], washT = K.gradTex(THREE, "vert", [[0, "rgba(255,255,255,1)"], [0.3, "rgba(255,255,255,.4)"], [1, "rgba(255,255,255,0)"]]);
    var pnT = K.canvasTex(THREE, low ? 256 : 512, function (g, n) { g.save(); g.translate(n / 2, n / 2); g.rotate(Math.PI / 2); g.drawImage(walT.image, -n / 2, -n / 2, n, n); g.restore(); for (var a = 0; a < 4; a++) { var x = a * n / 4, gr = g.createLinearGradient(x, 0, x + n / 4, 0); gr.addColorStop(0, "rgba(10,4,0,.8)"); gr.addColorStop(0.04, "rgba(255,210,150,.12)"); gr.addColorStop(0.1, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(10,4,0,.18)"); g.fillStyle = gr; g.fillRect(x, 0, n / 4, n); } }, true); pnT.wrapS = pnT.wrapT = THREE.RepeatWrapping;
    var pnM = function (u, v) { return rep(wood(pnT, 0.24, THREE.BackSide), u, v); };
    walls.forEach(function (q) { arc(W, q[0], q[1], 0, L.h, pnM(Math.max(1, Math.round((q[1] - q[0]) * D * W / 2.6)), 2)); arc(W - 0.05, q[0], q[1], 0, 0.14, goldM); arc(W - 0.07, q[0], q[1], 4.7, 2.1, glow(washT, 0xffc070, 0.22, THREE.BackSide)); });
    var lw = add(new THREE.Mesh(new THREE.CylinderGeometry(1.66, 1.66, L.h, 20, 1, true, -5 * D, 190 * D), pnM(2, 2))); lw.position.set(L.lift.r, L.h / 2, 0); var ljM = rep(wood(pnT, 0.24, THREE.DoubleSide), 0.5, 2); [-1, 1].forEach(function (z) { var m = add(new THREE.Mesh(new THREE.PlaneGeometry(1.6, L.h), ljM)); m.position.set(13.85, L.h / 2, z * 1.67); });   // 光梯井背後

    // ── 3. 拱窗：鏤空看戶外；擋住視線的樹幹由 world-tree-isle.js 的 VIEW 處理 ──
    var glassM = bas({ color: 0xcfe8ff, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.BackSide });
    var WY0 = 0.35, WY1 = 6.62, WR = 2.1;
    L.win.forEach(function (q) {
      arc(W - 0.02, q[0], q[1], WY0, WY1 - WY0, glassM); put("oak", K.sector(THREE, W - 0.12, 15.1, q[0], q[1], 0.05, 48), T(0, WY0 - 0.02, 0));   // 窗台（蓋住樓板邊緣）
     
      arc(W - 0.04, q[0], q[1], 0, WY0, rep(wood(walT, 0.2, THREE.BackSide), 5, 0.3)); arc(W - 0.04, q[0], q[1], WY1, L.h - WY1, rep(wood(oakT, 0.2, THREE.BackSide), 5, 1));
      var bw = (q[1] - q[0]) / q[2]; for (var b = 0; b < q[2]; b++) { var a0 = q[0] + b * bw, a1 = a0 + bw, da = WR / (W - 0.06) / D;
        gw.sweep("oak", a0 - 0.05, a1 + 0.05, 0.2, WY1, WR, 0.32, 0.34, W, true); gw.sweep("led", a0 + 1.45, a1 - 1.45, 0.4, WY1 - 0.38, WR - 0.36, 0.035, 0.3, W, true);
        [[a0, 1], [a1, -1]].forEach(function (c) { var ps = [], ns = [], us = [], ix = [], N = low ? 6 : 12; for (var j = 0; j <= N; j++) { var t = j / N * 90 * D, x = WR * (1 - Math.sin(t)), y = WY1 - WR * (1 - Math.cos(t)); [[x, y], [x, WY1 + 0.05]].forEach(function (e) { var p = at(c[0] + c[1] * (e[0] / WR * da - 0.1), W - 0.06, e[1]); ps.push(p.x, p.y, p.z); ns.push(-p.x / W, 0, -p.z / W); us.push(e[0] * 0.4, e[1] * 0.4); }); if (j < N) { var J = j * 2; if (c[1] > 0) ix.push(J, J + 2, J + 1, J + 1, J + 2, J + 3); else ix.push(J, J + 1, J + 2, J + 1, J + 3, J + 2); } } var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(ps, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(ns, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(us, 2)); g.setIndex(ix); put("oak", g); });   // 拱角
        for (var v = 1; v < 4; v++) { var md = a0 + bw * v / 4; put("mull", new THREE.BoxGeometry(0.05, 6.2, 0.08), T(at(md, W - 0.1).x, 3.45, at(md, W - 0.1).z, md * D), "#d9d2c4"); } }
      put("mull", K.sector(THREE, W - 0.13, W - 0.06, q[0] + 1, q[1] - 1, 0.05), T(0, 4.4, 0), "#d9d2c4"); put("mull", K.sector(THREE, W - 0.13, W - 0.06, q[0] + 1, q[1] - 1, 0.05), T(0, 1.5, 0), "#d9d2c4"); });
    var sunM = glow(K.gradTex(THREE, "radial", [[0, "rgba(255,255,255,1)"], [1, "rgba(255,255,255,0)"]]), 0xffeecb, 0.14); [208, 230, 252, 311, 340].forEach(function (d) { var m = flat(new THREE.PlaneGeometry(3.4, 6.5), sunM, 0.035); m.position.copy(at(d, 10.8, 0.035)); m.rotation.z = d * D; });
    (this.todHooks || (this.todHooks = [])).push(function (T) { sunM.opacity = 0.14 * (1 - 0.9 * ((T && T.night) || 0)); });   // 夜晚沒有陽光

    // ── 4. 天花：三層波浪形木作、暖光槽、中央天窗、流動燈線 ──
    var RI = [function (a) { return 11.05 + 0.32 * Math.sin(3 * a + 1.7) + 0.1 * Math.sin(5 * a); }, function (a) { return 7.7 + 0.5 * Math.sin(2 * a + 0.8) + 0.2 * Math.sin(3 * a); }, function (a) { return 4.7 + 0.4 * Math.sin(2 * a + 2.4) + 0.18 * Math.sin(5 * a + 1); }], CY = [7.15, 7.95, 8.6], NS2 = low ? 60 : 120;
    var ring = function (f, dd) { var a = []; for (var j = 0; j < NS2; j++) { var t = j / NS2 * 6.2832, R = f(t) + (dd || 0); a.push([Math.sin(t) * R, Math.cos(t) * R]); } return a; }, ceilM = rep(wood(oakT, 0.24, THREE.DoubleSide), 0.22, 0.22), coveM = bas({ color: 0xffd7a0, side: THREE.DoubleSide });
    var wallOn = function (kind, pts, y0, y1) { var ps = [], us = [], ns = [], ix = []; for (var j = 0; j <= NS2; j++) { var p = pts[j % NS2], l = Math.hypot(p[0], p[1]); ps.push(p[0], y0, p[1], p[0], y1, p[1]); ns.push(-p[0] / l, 0, -p[1] / l, -p[0] / l, 0, -p[1] / l); us.push(j / 6, 0, j / 6, 1); if (j < NS2) ix.push(j * 2, j * 2 + 1, j * 2 + 2, j * 2 + 1, j * 2 + 3, j * 2 + 2); } var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(ps, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(ns, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(us, 2)); g.setIndex(ix); put(kind, g); };
    var shp = function (pts) { return pts.map(function (p) { return new THREE.Vector2(p[0], -p[1]); }); };
    RI.forEach(function (f, n) { var inn = ring(f), s = n ? new THREE.Shape(shp(ring(RI[n - 1], 0.36))) : disk(14.9), h = new THREE.Path(shp(inn).reverse()); s.holes.push(h); if (!n) hole(s, L.lift.r, L.lift.hole); flat(new THREE.ShapeGeometry(s, 48), ceilM, CY[n]);
      wallOn("cream", inn, CY[n] - 0.05, CY[n] + 0.34); tube("led", ring(f, 0.1).filter(function (p, j) { return j % 2 === 0; }).map(function (p) { return new V3(p[0], CY[n] + 0.4, p[1]); }), 0.045, true); if (n < 2) wallOn("cove", ring(f, 0.35), CY[n], CY[n + 1]); });
    var dnN = function () { return new V3(0, -1, 0); };   // 天花上的流線：貼著波浪木作同方向旋出
    [[352, 74, 13.7, 11.75, 7.125, 0.42], [104, 190, 13.6, 11.8, 7.125, 0.42], [200, 292, 13.7, 11.75, 7.125, 0.42], [286, 352, 13.4, 11.9, 7.125, 0.34], [20, 150, 10.4, 8.6, 7.925, 0.34], [190, 330, 10.4, 8.6, 7.925, 0.34]].forEach(function (q, n) { var d1 = q[1] < q[0] ? q[1] + 360 : q[1], pts = []; for (var j = 0; j <= 16; j++) { var t = j / 16; pts.push(at(q[0] + (d1 - q[0]) * t, q[2] + (q[3] - q[2]) * t * t * (3 - 2 * t) + 0.22 * Math.sin(t * 9.4 + n), q[4])); } band(pts, dnN, function (t) { return q[5] * (0.7 + 0.3 * Math.sin(t * 3.14)); }, { seed: 21 + n, tone: 0.55, ends: [0.2, 0.2] }); });
    var sk = add(new THREE.Mesh(new THREE.CircleGeometry(5.6, 40), bas({ color: 0xbfe2f6 }))); sk.rotation.x = Math.PI / 2; sk.position.y = 8.84;
    var dl = new THREE.CircleGeometry(0.09, 10); for (i = 0; i < 24; i++) if (Math.abs(i * 15 - 90) > 8) { var dp = at(i * 15 + 4, 12.55, 7.128); put("led", dl, T(dp.x, dp.y, dp.z, 0, Math.PI / 2)); }

    // ── 5. 中央巨樹：枝幹撐住天花；流光沿樹幹流到地板；苔土、岩石、蕨類 ──
    var Tp = function (a) { return a.map(function (e) { return at(e[0], e[1], e[2]); }); }, tops = [];
    for (i = 0; i < 9; i++) { var bd = i * 40 + 12 + (r() - 0.5) * 12, tw = (r() - 0.5) * 16; tops.push(Tp(i % 2 ? [[bd, 2.5, 6.1], [bd + tw * 0.3, 4.4, 7.25], [bd + tw * 0.6, 6.5, 7.72], [bd + tw * 0.8, 8.7, 7.84], [bd + tw, 10.4, 7.98]] : [[bd, 2.2, 6.4], [bd + tw * 0.4, 3.7, 7.6], [bd + tw * 0.7, 5.3, 8.3], [bd + tw, 6.7, 8.64]])); }
    gv.tree(0, 0, { s: 1.95, up: 4.7, tw: 1, tops: tops, roots: low ? 8 : 14, rootLen: 0.85, thin: 1, leaf: 78, light: 34 });
    var tR = function (y) { return 1.95 * (0.42 + 0.3 * Math.pow(Math.max(0, 1 - y / 1.5), 2) + 0.22 * Math.pow(Math.max(0, y / 4.7 - 0.72) / 0.28, 2)) + 0.5 + 0.3 * Math.max(0, 1 - y / 1.4); }, radN = function (p) { return new V3(p.x, 0, p.z).normalize(); };
    ARM.forEach(function (q, n) { var pts = [at(q[0] + 1, R0 + 0.12, 0.05), at(q[0] - 2, 2.75, 0.3), at(q[0] - 5, 2.35, 0.62)]; for (var y = 1.05; y < 6.5; y += 0.45) { var t = y / 6.5; pts.push(at(q[0] - 5 - 44 * t + Math.sin(y * 1.05 + n * 1.3) * 7, tR(Math.min(y, 4.7)) + 0.04 + Math.max(0, y - 4.7) * 0.42, y)); }
      band(pts, function (p) { var l = Math.hypot(p.x, p.z), up = Math.max(0, 1 - p.y / 1.1); return new V3(p.x / l, up * 1.6, p.z / l).normalize(); }, function (t) { return 0.24 + 0.2 * Math.pow(Math.sin(t * 3.1), 2) + 0.05 * Math.sin(t * 9 + n); }, { mode: 1, seed: 31 + n, ends: [0.05, 0.14] }); });
    var mg = new THREE.LatheGeometry([[L.mound + 0.05, -0.02], [2.95, 0.07], [2.6, 0.16], [2.0, 0.27], [1.2, 0.36], [0.01, 0.42]].map(function (q) { return new THREE.Vector2(q[0], q[1]); }), low ? 28 : 56), mp = mg.attributes.position; for (i = 0; i < mp.count; i++) { var ma = Math.atan2(mp.getX(i), mp.getZ(i)), ms = 1 + 0.035 * Math.sin(ma * 5) + 0.025 * Math.sin(ma * 9 + 1); mp.setX(i, mp.getX(i) * ms); mp.setZ(i, mp.getZ(i) * ms); } mg.computeVertexNormals(); mg.computeVertexNormals(); var mossT = K.canvasTex(THREE, 256, function (g, n) { var q = rng(71); g.fillStyle = "#1b1d0b"; g.fillRect(0, 0, n, n); for (var a = 0; a < 5200; a++) { g.fillStyle = "hsla(" + (62 + q() * 34) + "," + (34 + q() * 26) + "%," + (7 + q() * 20) + "%,.7)"; g.beginPath(); g.arc(q() * n, q() * n, 0.8 + q() * 2.6, 0, 6.2832); g.fill(); } }, true); mossT.wrapS = mossT.wrapT = THREE.RepeatWrapping;
    add(new THREE.Mesh(mg, rep(std({ map: mossT, color: 0xb0b0a0, roughness: 1, envMapIntensity: 0.1, emissiveMap: mossT, emissive: 0xffe0a0, emissiveIntensity: 0.25 }), 9, 3)));
    var pc = toW(0, 0); this.phys.addCircleObstacle(pc[0], pc[1], L.mound, o.y - 0.5, o.y + 8);
    var nm = low ? 46 : 92; for (i = 0; i < nm; i++) { var mr = 1.7 + r() * 1.35, q9 = at(i * 137.5 + r() * 8, mr), my = 0.4 - Math.pow(mr / 3.1, 2) * 0.36; if (i % 5 === 0) gv.rock(q9.x, my - 0.06, q9.z, 0.22 + r() * 0.36); else if (i % 5 < 4) gv.fern(q9.x, my, q9.z, 0.34 + r() * 0.36); else gv.broad(q9.x, my, q9.z, 0.3 + r() * 0.3); }
    for (i = 0; i < (low ? 10 : 34); i++) { var vd = r() * 360, vn = i % 3, vr = RI[vn](vd * D) - 0.03, vy = CY[vn] + 0.1, vl = 0.6 + r() * 1.2; if (!vn && Math.abs(vd - 90) < 14) continue; var vp = at(vd, vr, vy); gv.vine([vp, new V3(vp.x + 0.05, vy - vl * 0.5, vp.z), new V3(vp.x - 0.04, vy - vl, vp.z + 0.05)], 0.014, { leaf: Math.round(vl * 26), end: 0.5 }); }   // 光槽邊的垂藤

    // ── 6. 牆邊的樹（分區界線；相鄰的樹不相連） ──
    [[0, 13.7, 0.8, 0.72], [50.5, 13.7, 0.78, 0.5], [135.8, 13.8, 0.62, 0.62], [190.8, 13.8, 0.66, 0.62], [275.4, 13.95, 0.42, 0.42], [294.6, 13.95, 0.42, 0.42]].forEach(function (q, n) { var d = q[0], p = at(d, q[1]), side = function (s) { var e = s * q[3]; return Tp([[d + e * 1.6, 13.72, 5.6], [d + e * 5, 13.86, 6.35], [d + e * 9, 13.7, 6.85], [d + e * 12.5, 13.3, 7.19]]); };
      gw.tree(p.x, p.z, { s: q[2], up: 4.6, tw: n % 2 ? -1 : 1, tops: [side(1), side(-1), Tp([[d, 13, 5.8], [d + 2, 12.4, 6.6], [d + 3.5, 11.75, 7.19]])], crown: 2, roots: 6, rootLen: 0.7, thin: 1, leaf: 58, light: 12 }); var c = toW(d, q[1]); self.phys.addCircleObstacle(c[0], c[1], q[2] * 0.75, o.y, o.y + 7); });

    // ── 7. 品牌主視覺牆：胡桃木面、金字、金色樹徽、兩側流光 ──
    var b0 = L.brand[0], b1 = L.brand[1], BW = (b1 - b0) * D * (W - 0.2), BH = 6.6, bc = cv(low ? 1024 : 2048, 1); bc.height = Math.round(bc.width * BH / BW); var bTx = tex(bc);
    (function () { var g = bc.getContext("2d"), S = bc.width / 2048, H = bc.height / S; g.scale(S, S); g.save(); g.translate(1024, H / 2); g.rotate(Math.PI / 2); for (var a = 0; a < 2; a++) for (var b = 0; b < 3; b++) g.drawImage(walT.image, -H / 2 + a * H / 2, -1024 + b * 683, H / 2 + 1, 684); g.restore(); for (b = 0; b < 9; b++) { g.fillStyle = "rgba(8,3,0,.55)"; g.fillRect(b * 256 - 2, 0, 4, H); g.fillStyle = "rgba(255,210,150,.10)"; g.fillRect(b * 256 + 2, 0, 3, H); }
      var v = g.createRadialGradient(1024, H * 0.42, 120, 1024, H * 0.45, 1150); v.addColorStop(0, "rgba(255,190,110,.30)"); v.addColorStop(0.45, "rgba(60,28,8,.05)"); v.addColorStop(1, "rgba(8,3,0,.72)"); g.fillStyle = v; g.fillRect(0, 0, 2048, H);
      var gd = g.createLinearGradient(0, H * 0.5, 0, H * 0.8); gd.addColorStop(0, "#fff0c4"); gd.addColorStop(1, "#e9b65f"); g.textAlign = "center"; var ln = function (t, y, sz, wt, mx) { g.font = wt + " " + sz + "px " + K.SANS; g.shadowColor = "rgba(255,150,40,.55)"; g.shadowBlur = 30 * S; g.fillStyle = gd; g.fillText(t, 1024, y, mx); g.shadowColor = "rgba(0,0,0,.7)"; g.shadowBlur = 5 * S; g.shadowOffsetY = 5 * S; g.fillText(t, 1024, y, mx); g.shadowBlur = g.shadowOffsetY = 0; };
      ln("晁海內容傳播中心", H * 0.59, 150, "900", 1240); ln("CHAOHAI CONTENT COMMUNICATION CENTER", H * 0.65, 56, "700", 1200); g.fillStyle = "#e9b65f"; g.fillRect(500, H * 0.68, 1048, 3); ln("內容 ・ 創意 ・ 傳播 ・ 影響力", H * 0.745, 76, "700", 1100); })();
    arc(W - 0.18, b0, b1, 0.35, BH, bas({ map: flip(bTx), side: THREE.BackSide, color: 0xe2ddd6 }));
    var seatM = function (deg, rr, turn) { var p = at(deg, rr); return T(p.x, 0, p.z, deg * D + (turn || 0)); }, bm = (b0 + b1) / 2, eY = 0.35 + BH * 0.72, em = function (m, z) { m.applyMatrix4(mul(seatM(bm, W - 0.2 - z, Math.PI), T(0, eY, 0))); return add(m); };
    var ec = cv(512, 512), eT = tex(ec), ep = function (logo) { var g = ec.getContext("2d"), gr = g.createRadialGradient(256, 256, 20, 256, 256, 256); gr.addColorStop(0, "#7a4413"); gr.addColorStop(0.8, "#3a1d0a"); gr.addColorStop(1, "#1c0d05"); g.fillStyle = gr; g.fillRect(0, 0, 512, 512); if (logo) { var c = cv(512, 512); K.emblem(c.getContext("2d"), 512); g.shadowColor = "rgba(255,190,90,.8)"; g.shadowBlur = 24; g.drawImage(c, 46, 46, 420, 420); g.shadowBlur = 0; } eT.needsUpdate = true; }; ep(false); K.onLogo(function () { ep(true); });
    em(new THREE.Mesh(new THREE.CircleGeometry(1.12, 56), bas({ map: eT })), 0.24); em(new THREE.Mesh(new THREE.TorusGeometry(1.14, 0.045, 8, 64), ledM), 0.24); em(new THREE.Mesh(new THREE.TorusGeometry(1.26, 0.03, 8, 64), cyM), 0.2); em(new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.2, 56).rotateX(Math.PI / 2), goldM), 0.12);
    var eG = em(new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), glow(K.gradTex(THREE, "radial", [[0, "rgba(255,255,255,1)"], [0.5, "rgba(255,255,255,.4)"], [1, "rgba(255,255,255,0)"]]), 0xffa850, 0.2, THREE.FrontSide)), 0.14);
    var inN = function (p) { return new V3(-p.x, 0, -p.z).normalize(); };
    // 兩側流線：上下散開、腰身收攏的曲線族（k＝離中心的位置，-1 靠字～1 靠牆邊）；木作曲條、青綠流體、金線沿同一組曲線
    var CV = function (side, k, y0, y1, dr) { var a = [], c = side > 0 ? b1 - 4.1 : b0 + 4.1; for (var y = y0; y <= y1 + 0.01; y += (y1 - y0) / 14) { var w2 = Math.pow((y - 3.1) / 3.4, 2), sp = 0.55 + 1.25 * w2; a.push(at(c + side * (k * 2.1 * sp + 1.25 * Math.sin(y * 0.92 - 0.5) - 1.1 * w2), W - dr, y)); } return a; };
    [1, -1].forEach(function (sd, n) {
      band(CV(sd, 0.05, 0.3, 7.05, 0.33), inN, function (t) { return 0.3 + 0.34 * Math.pow(Math.abs(t - 0.45) * 2, 1.4); }, { mode: 1, seed: 41 + n, ends: [0.02, 0.02] });
      band(CV(sd, -0.95, 0.3, 7.05, 0.31), inN, function (t) { return 0.2 + 0.16 * Math.abs(t - 0.45) * 2; }, { tone: 0.6, seed: 43 + n, ends: [0.04, 0.04] }); band(CV(sd, 1.15, 0.3, 7.05, 0.31), inN, function (t) { return 0.2 + 0.2 * Math.abs(t - 0.45) * 2; }, { tone: 1, seed: 45 + n, ends: [0.04, 0.04] });
      [[-1.45, 0.07, 0], [-0.5, 0.06, 0], [0.62, 0.075, 0], [1.6, 0.13, 40]].forEach(function (e) { gw.vine(CV(sd, e[0], 0.25, 7.1, 0.27), e[1], { ridge: 0.5, prof: [[0, 1.7], [0.45, 0.8], [1, 1.5]], leaf: e[2], light: e[2] ? 8 : 0, rs: 8 }); }); });
    // 曲木拱門
    gw.sweep("wal", 56, 78, 0, 5.6, 2.4, 0.34, 0.3, W, true); gw.sweep("led", 57.5, 76.5, 0, 5.2, 2.2, 0.04, 0.26, W, true);  gw.sweep("wal", 60.5, 73.5, 0, 4.3, 1.55, 0.2, 0.16, W, true); gw.sweep("led", 61.4, 72.6, 0, 4.05, 1.4, 0.025, 0.14, W, true);
    [[8.35, 2.75, 1, 51, 0.24], [10.6, 3.3, 0.5, 52, 0.26]].forEach(function (q, n) { var a = [], hw = q[0] * D * W; for (var j = 0; j <= 30; j++) { var u = j / 30, x, y; if (u < 0.28) { x = -1; y = u / 0.28 * q[1]; } else if (u > 0.72) { x = 1; y = (1 - u) / 0.28 * q[1]; } else { var g = (u - 0.28) / 0.44 * Math.PI; x = -Math.cos(g); y = q[1] + Math.sin(g) * hw; } a.push(at(67 + x * q[0] + Math.sin(y * 1.4 + n) * 0.35, W - (n ? 0.42 : 0.24), y)); } band(a, inN, function (t) { return q[4] * (0.75 + 0.35 * Math.sin(t * 6.28 + n)); }, { mode: n ? 0 : 1, tone: n ? 0.5 : 0, seed: q[3], ends: [0.02, 0.02] }); });   // 沿拱的流線

    // ── 8. 樹幹上的水滴銘牌：藤編圓框 ──
    var BR = 1.1, PY = 2.15, B = new THREE.Group(); B.position.copy(at(90, 2.0, PY)); B.rotation.y = Math.PI / 2; G.add(B); var fc = cv(low ? 512 : 1024, low ? 512 : 1024);
    (function () { var g = fc.getContext("2d"), S = fc.width / 1024; g.scale(S, S); var b = g.createRadialGradient(512, 420, 60, 512, 512, 540); b.addColorStop(0, "#1c2b3a"); b.addColorStop(1, "#080d14"); g.fillStyle = b; g.fillRect(0, 0, 1024, 1024);
      var d = g.createLinearGradient(430, 150, 600, 420); d.addColorStop(0, "#b8fff4"); d.addColorStop(0.5, "#2fc9c4"); d.addColorStop(1, "#0b7f92"); g.shadowColor = "rgba(60,240,225,.8)"; g.shadowBlur = 46 * S; g.fillStyle = d; g.beginPath(); g.moveTo(512, 140); g.bezierCurveTo(560, 250, 618, 300, 618, 360); g.arc(512, 360, 106, 0, Math.PI); g.bezierCurveTo(406, 300, 464, 250, 512, 140); g.fill(); g.shadowBlur = 0; g.fillStyle = "rgba(255,255,255,.55)"; g.beginPath(); g.ellipse(470, 350, 20, 44, 0.35, 0, 6.2832); g.fill();
      g.textAlign = "center"; g.fillStyle = "#ffdc92"; g.shadowColor = "rgba(255,170,60,.5)"; g.shadowBlur = 14 * S; g.font = "800 104px " + K.SANS; g.fillText("讓每一份內容", 512, 620, 760); g.font = "800 88px " + K.SANS; g.fillText("流動・連結・影響世界", 512, 760, 860); g.shadowBlur = 0; })();
    var fT = tex(fc), face = new THREE.Mesh(new THREE.CircleGeometry(BR, 64), bas({ map: fT, color: 0xf0f0f0 })); face.position.z = 0.06; B.add(face); var bk = new THREE.Mesh(new THREE.CylinderGeometry(BR + 0.18, BR + 0.18, 0.3, 48), std({ map: walT, color: 0x6a5a4a, roughness: 0.85, envMapIntensity: 0.1 })); bk.rotation.x = Math.PI / 2; bk.position.z = -0.12; B.add(bk);
    for (i = 0; i < 5; i++) { var wr = [], wn = low ? 22 : 40; for (k = 0; k <= wn; k++) { var wa = (-90 + 360 * k / wn) * D, wq = k / wn * 6.2832 * 6 + i * 1.257, wR = BR + 0.1 + Math.sin(wq) * 0.09; wr.push(new V3(2.06 + Math.cos(wq) * 0.09, PY + Math.sin(wa) * wR, -Math.cos(wa) * wR)); } gv.vine(wr, 0.055 + (i % 2) * 0.02, { ridge: 0.8, prof: [[0, 1], [1, 1]], leaf: low ? 3 : 7, light: i % 2 ? 5 : 0, rs: low ? 5 : 8 }); }
    var ip = toW(90, 4.6); (this.interacts || (this.interacts = [])).push({ x: ip[0], z: ip[1], y: o.y, r: 1.6, name: "內容傳播中心", sub: "讓每一份內容，流動・連結・影響世界", btn: "🌿 查看", act: function () { self.viewer && self.viewer({ n: 1, i: 0, draw: function (c3) { c3.width = c3.height = 900; c3.getContext("2d").drawImage(fc, 0, 0, 900, 900); return "晁海內容傳播中心"; } }); } });

    // ── 9. 社群內容行事曆、家具（world-tree-hall3-studio.js） ──
    var H = { o: o, G: G, W: W, L: L, low: low, at: at, toW: toW, add: add, arc: arc, std: std, bas: bas, tex: tex, flip: flip, cv: cv, glow: glow, gw: gw, gv: gv, seatM: seatM, tube: tube, box: function (a, b, c) { return new THREE.BoxGeometry(a, b, c); } };
    if (this.treeHall3Studio) this.treeHall3Studio(H);

    // ── 10. 合併輸出；只在人在 3F 附近時才畫；反射、流光動畫 ──
    var solid = std({ vertexColors: true, roughness: 0.55, metalness: 0.05, envMapIntensity: 0.6, side: THREE.DoubleSide }); solid.onBeforeCompile = function (sh) { sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor * vec3(0.32, 0.25, 0.17);"); };   // 自己帶一點亮，夜晚不會死黑
    var walF = wood(walT, 0.22, THREE.DoubleSide), walT2 = std({ map: oakT, color: 0x98683a, roughness: low ? 1 : 0.3, envMapIntensity: 0.32, emissiveMap: oakT, emissive: 0xb07c48, emissiveIntensity: 0.3, side: THREE.DoubleSide });
    var kinds = { oak: wood(oakT, 0.26, THREE.DoubleSide), wal: walF, top: walT2, led: ledM, cy: cyM, cream: creamM, cove: coveM, mull: solid, solid: solid, scr: H.scrM, print: H.prtM };
    Object.keys(kinds).forEach(function (n) { var g = gw.take(n); if (!g || !kinds[n]) return; var m = new THREE.Mesh(g, kinds[n]); m.name = "h3-" + n; m.receiveShadow = true; G.add(m); });
    var fg = new THREE.BufferGeometry(); [["position", FX.p, 3], ["normal", FX.n, 3], ["uv", FX.u, 2], ["aK", FX.k, 4], ["aC", FX.c, 3]].forEach(function (q) { fg.setAttribute(q[0], new THREE.Float32BufferAttribute(q[1], q[2])); }); fg.setIndex(FX.ix); var fm = new THREE.Mesh(fg, fxM); fm.name = "h3-flow"; fm.renderOrder = 2; G.add(fm);
    gv.flush(); gw.flush();
    (this._realLod || (this._realLod = [])).push({ im: G, c: new V3(o.x, o.y + 4, o.z), r: 12, d: 30 });
    [floorM, walT2].forEach(function (m) { if (m.onBeforeCompile && /lights/.test(m.onBeforeCompile)) return; m.onBeforeCompile = function (sh) { sh.fragmentShader = sh.fragmentShader.replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n reflectedLight.directSpecular *= 0.0;"); }; });   // 室內沒有直射陽光：地板、桌面不反白
    (this.indoorEnvs || (this.indoorEnvs = [])).push({ pos: new V3(o.x, o.y + 4.4, o.z), mats: [floorM, goldM, walT2, solid], low: low });
    this.anims.push(function (t) { if (!G.visible) return; fxU.value = t % 3600; var f = 0.82 + Math.sin(t * 2.6) * 0.15; if (gv.fairyM) gv.fairyM.opacity = gw.fairyM.opacity = f; eG.material.opacity = 0.2 + Math.sin(t * 1.2) * 0.05; });
    this.treeHall3G = { group: G, layout: L };
    return G;
  };
})(window);
