/*!
 * world-water-trial.js — 智慧村（水學院）河西草地的兩個水掌機關（水元素特殊技能 5「柔水化勁」）
 *   水車閘門：水掌推動水車 → 閘門下降 25 秒 → 裡面的水之結晶（每天一次）
 *   炭火石燈陣：燃燒的走道擋住路；化勁期間走過去可以蓄勁珠，水掌澆熄 8 秒 → 盡頭的水之結晶（每天一次）
 *   沒有化勁時走進火裡不扣血，會被熱氣推回來。玩家走到 80 公尺內才建立模型與碰撞，40 公尺外不更新。
 * 用法：var t = MFWorld.waterTrial({ THREE, scene, phys, player, toast, vfx, low, fx(), base }); 每幀 t.update(dt)；技能的 washables 回傳 t.list()
 */
(function (w) {
  "use strict";
  var MW = w.MFWorld = w.MFWorld || {}, PI = Math.PI, Y = -6, OPEN = 25;
  var A = { x: -143.5, z: 12.5 }, B = { x: -145.5, z: 37, w: 3.3, d: 4.4 };                  // 水車閘門（門朝西，面向廣場）、石燈陣（入口在北側）
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function es(x) { x = c01(x); return x * x * (3 - 2 * x); }
  var FV = "attribute vec3 aP; uniform float uT, uK; varying vec2 vU; varying float vS; void main(){ vU = uv; vS = aP.x * 3.1 + aP.z * 1.7; vec3 r = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0])); vec3 p = aP + r * position.x * 0.62 * (0.4 + 0.6 * uK) + vec3(0.0, uv.y * 0.95 * uK, 0.0); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }";
  var FF = "uniform float uT, uK; varying vec2 vU; varying float vS; void main(){ vec2 p = vec2(vU.x * 2.0 - 1.0, vU.y); float n = fbm(vec2(p.x * 2.2 + vS, p.y * 2.6 - uT * 2.6)), n2 = fbm(vec2(p.x * 5.0 - vS, p.y * 5.0 - uT * 4.4)); float x = p.x + (n - 0.5) * 0.9 * p.y; float wd = 0.62 * pow(1.0 - p.y, 0.7) * smoothstep(-0.05, 0.22, p.y + 0.04); float v = 1.0 - abs(x) / max(wd, 0.01) - (n2 - 0.35) * (0.5 + p.y); if (v <= 0.0 || uK < 0.02) discard; float a = smoothstep(0.0, 0.25, v) * uK; vec3 c = mix(vec3(0.85, 0.10, 0.01), vec3(1.0, 0.45, 0.05), smoothstep(0.0, 0.45, v)); c = mix(c, vec3(1.0, 0.88, 0.45), smoothstep(0.4, 0.95, v)); gl_FragColor = vec4(c * a, a * 0.75); }";

  MW.waterTrial = function (o) {
    var T = o.THREE, C = o.player.controller, NS = w.MFChar, ready = false, tm = { value: 0 }, G = new T.Group(), H = null, M = null, wheel, gate, gems = [], flame, gateSolid, st = { spin: 0, left: 0, k: 0 }, said = {}, moss;
    G.name = "WaterTrial"; o.scene.add(G);
    function lin(h) { return new T.Color(h).convertSRGBToLinear(); }
    /** 同材質合成一個網格：減少繪製次數 */
    function merge(L, mat, par) {
      var P = [], N = [], U = []; L.forEach(function (g) { g = g.index ? g.toNonIndexed() : g; P.push(g.attributes.position.array); N.push(g.attributes.normal.array); U.push(g.attributes.uv.array); });
      function cat(a) { var n = a.reduce(function (s, q) { return s + q.length; }, 0), r = new Float32Array(n), k = 0; a.forEach(function (q) { r.set(q, k); k += q.length; }); return r; }
      var g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(cat(P), 3)); g.setAttribute("normal", new T.BufferAttribute(cat(N), 3)); g.setAttribute("uv", new T.BufferAttribute(cat(U), 2)); L.length = 0;
      var m = new T.Mesh(g, mat); m.castShadow = m.receiveShadow = true; par.add(m); return m;
    }
    function put(g, x, y, z, rx, ry, rz) { if (rx || ry || rz) g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0))); return g.translate(x, y, z); }
    /** 方塊；貼圖依實際尺寸鋪（每公尺 0.6 次），邊角微微不整齊才像石頭 */
    function box(a, b, c, x, y, z, rx, ry, rz, rough) {
      var g = new T.BoxGeometry(a, b, c, rough ? 3 : 1, rough ? 3 : 1, rough ? 3 : 1), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, i, k = 0.6, s = x * 1.7 + z * 2.3; for (i = 0; i < p.count; i++) { var X = p.getX(i), Yy = p.getY(i), Z = p.getZ(i); if (Math.abs(n.getX(i)) > 0.5) u.setXY(i, Z * k + s, Yy * k + s); else if (Math.abs(n.getY(i)) > 0.5) u.setXY(i, X * k + s, Z * k + s); else u.setXY(i, X * k + s, Yy * k + s); if (rough) p.setXYZ(i, X + rough * Math.sin(Yy * 7 + Z * 9 + s), Yy + rough * 0.6 * Math.sin(X * 8 + Z * 5 + s), Z + rough * Math.sin(X * 6 + Yy * 8 + s)); } if (rough) g.computeVertexNormals(); return put(g, x, y, z, rx, ry, rz);
    }
    function mats() {
      var L = new T.TextureLoader(), t = function (f, srgb) { var x = L.load("tex/cc0/" + f); x.wrapS = x.wrapT = T.RepeatWrapping; if (srgb) x.encoding = T.sRGBEncoding; x.anisotropy = 4; return x; };
      return { stone: new T.MeshStandardMaterial({ map: t("rock030_diff_1k.jpg", 1), normalMap: t("rock030_nor_1k.jpg"), color: new T.Color(3.3, 3.5, 3.7), roughness: 0.92, envMapIntensity: 0.3 }), dark: new T.MeshStandardMaterial({ map: t("rock063_diff_1k.jpg", 1), color: new T.Color(1.15, 1.15, 1.2), roughness: 0.95, envMapIntensity: 0.2 }), wood: new T.MeshStandardMaterial({ map: t("wood052_diff_1k.jpg", 1), normalMap: t("wood052_nor_1k.jpg"), color: new T.Color(0.62, 0.92, 1.05), roughness: 0.8, envMapIntensity: 0.25 }), coal: new T.MeshStandardMaterial({ color: lin("#2b2624"), emissive: lin("#ff4a10"), emissiveIntensity: 0.35, roughness: 1, envMapIntensity: 0.1 }), iron: new T.MeshStandardMaterial({ color: lin("#4a555c"), metalness: 0.65, roughness: 0.42 }), rune: new T.MeshStandardMaterial({ color: lin("#bfeaff"), emissive: lin("#3fc4ff"), emissiveIntensity: 0.25, roughness: 0.3 }), gem: new T.MeshStandardMaterial({ color: lin("#7fe0ff"), emissive: lin("#1a8ad0"), emissiveIntensity: 0.9, roughness: 0.1 }) };
    }
    function glyph(kind) { var cv = document.createElement("canvas"), g = cv.getContext("2d"), t; cv.width = cv.height = 128; g.translate(64, 64); g.fillStyle = "#fff"; if (NS.MechLog) NS.MechLog.draw(g, kind, 0, 0, 40); g.lineWidth = 6; g.strokeStyle = "#fff"; g.beginPath(); g.arc(0, 0, 56, 0, 7); g.stroke(); t = new T.CanvasTexture(cv); return t; }
    function gem(x, z, par) { var g = new T.Mesh(new T.OctahedronGeometry(0.19, 0), M.gem); g.scale.set(0.8, 1.5, 0.8); g.position.set(x, 1.12, z); par.add(g); var q = { m: g, wait: 0 }; gems.push(q); return q; }

    function build() {
      ready = true; M = mats(); var S = [], D = [], W = [], I = [], i, a, ph = o.phys;
      var rune = new T.MeshBasicMaterial({ map: glyph("drop"), transparent: true, depthWrite: false, color: lin("#8fe4ff"), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); M.sign = rune;
      /* ---- 水車閘門（區域座標：門朝 +z，整組轉成面向西） ---- */
      var g = new T.Group(); g.position.set(A.x, Y, A.z); g.rotation.y = -PI / 2; G.add(g);
      [-1, 1].forEach(function (s) { S.push(box(0.56, 2.7, 0.66, s * 1.08, 1.35, 0, 0, 0, 0, 0.018), box(0.76, 0.24, 0.86, s * 1.08, 0.12, 0, 0, 0, 0, 0.015), box(0.40, 2.1, 2.2, s * 1.08, 1.05, -1.40, 0, 0, 0, 0.018), box(0.52, 0.16, 2.3, s * 1.08, 2.16, -1.40, 0, 0, 0, 0.012)); });
      S.push(box(3.1, 0.42, 0.86, 0, 2.88, 0, 0, 0, 0, 0.02), box(2.3, 0.26, 0.70, 0, 3.2, 0, 0, 0, 0, 0.02), box(2.56, 2.1, 0.40, 0, 1.05, -2.5, 0, 0, 0, 0.018), box(2.68, 0.16, 0.52, 0, 2.16, -2.5, 0, 0, 0, 0.012)); D.push(box(2.2, 0.10, 2.6, 0, 0.02, -1.2), box(1.9, 0.08, 0.9, 0, 0.02, 0.75));
      S.push(put(new T.CylinderGeometry(0.30, 0.40, 0.78, 8), 0, 0.42, -1.5));
      // 水車：面向玩家的大木輪，斜板接水；右側（南）
      var WX = 2.95, WY = 1.42, WZ = -0.15, R = 1.2; wheel = new T.Group(); wheel.position.set(WX, WY, WZ); g.add(wheel);
      [-0.17, 0.17].forEach(function (z) { W.push(put(new T.TorusGeometry(R, 0.055, 8, 40), 0, 0, z)); for (i = 0; i < 5; i++) W.push(box(2 * R, 0.085, 0.05, 0, 0, z, 0, 0, i * PI / 5)); });
      for (i = 0; i < 10; i++) { a = i * PI / 5 + 0.15; var bl = box(0.40, 0.035, 0.46, 0, 0, 0, 0.5, 0, 0); bl.applyMatrix4(new T.Matrix4().makeRotationZ(a)); W.push(bl.translate(Math.cos(a) * (R - 0.02), Math.sin(a) * (R - 0.02), 0)); }
      W.push(put(new T.CylinderGeometry(0.16, 0.16, 0.52, 14), 0, 0, 0, PI / 2)); merge(W, M.wood, wheel); I.push(put(new T.CylinderGeometry(0.075, 0.075, 1.5, 10), 0, 0, -0.25, PI / 2), put(new T.TorusGeometry(0.17, 0.025, 6, 20), 0, 0, 0.27)); merge(I, M.iron, wheel);
      // 支架、連到門楣的傳動橫木與鐵鍊、下方水槽
      [-1, 1].forEach(function (s) { W.push(box(0.13, 1.75, 0.15, WX + s * 0.34, 0.80, WZ - 0.62, 0, 0, s * 0.36)); }); W.push(box(1.0, 0.13, 0.15, WX, 0.62, WZ - 0.62), box(1.75, 0.15, 0.17, 1.95, 2.9, -0.62), box(0.14, 1.55, 0.14, 2.72, 2.14, -0.62)); merge(W, M.wood, g);
      for (i = 0; i < 9; i++) I.push(put(new T.TorusGeometry(0.05, 0.014, 5, 10), 1.95, 2.72 - i * 0.085, -0.60, 0, i % 2 ? PI / 2 : 0)); merge(I, M.iron, g);
      [-1, 1].forEach(function (s) { S.push(box(2.6, 0.34, 0.16, WX, 0.17, WZ + s * 0.46, 0, 0, 0, 0.012), box(0.16, 0.34, 1.06, WX + s * 1.3, 0.17, WZ, 0, 0, 0, 0.012)); });
      var wm = new T.Mesh(new T.PlaneGeometry(2.5, 0.8).rotateX(-PI / 2), new T.MeshStandardMaterial({ color: lin("#1c6f8c"), roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.88, envMapIntensity: 1.1 })); wm.position.set(WX, 0.25, WZ); g.add(wm);
      // 說明石碑
      S.push(box(0.62, 1.0, 0.20, -2.15, 0.5, 0.35, -0.10, 0.25, 0, 0.015)); merge(S, M.stone, g); merge(D, M.dark, g); sign(g, -2.12, 0.62, 0.475, -0.10, 0.25, 0.42);
      gate = new T.Group(); g.add(gate); S.push(box(1.62, 2.6, 0.22, 0, 1.3, 0.02, 0, 0, 0, 0.01)); merge(S, M.stone, gate); for (i = -1; i <= 1; i += 2) I.push(box(1.62, 0.10, 0.27, 0, 1.3 + i * 0.95, 0.02)); merge(I, M.iron, gate); sign(gate, 0, 1.32, 0.16, 0, 0, 0.8);
      gem(0, -1.5, g); st.wx = A.x - WZ; st.wz = A.z + WX;
      function wbox(x, z, a, b, top) { ph.addBoxObstacle(A.x - z, A.z + x, b, a, 0, Y - 0.5, Y + top); return ph.boxes[ph.boxes.length - 1]; }      // 區域 (x, z) → 世界：X＝A.x−z、Z＝A.z＋x
      [-1, 1].forEach(function (s) { wbox(s * 1.08, 0, 0.56, 0.66, 3.1); wbox(s * 1.08, -1.4, 0.4, 2.2, 2.2); }); wbox(0, -2.5, 2.56, 0.4, 2.2); wbox(WX, WZ, 2.76, 1.08, 2.6); wbox(-2.15, 0.35, 0.6, 0.3, 1); ph.addCircleObstacle(A.x + 1.5, A.z, 0.36, Y - 0.5, Y + 0.8); gateSolid = wbox(0, 0.02, 1.62, 0.24, 2.6);
      /* ---- 炭火石燈陣 ---- */
      var b = new T.Group(); b.position.set(B.x, Y, B.z); G.add(b); var X0 = B.w / 2 + 0.32, z1 = B.d / 2 + 3.4, F = [], K = [];
      D.push(box(B.w + 0.7, 0.10, B.d + 0.5, 0, 0.0, 0), box(B.w + 0.7, 0.08, 3.6, 0, 0.0, B.d / 2 + 1.7));
      [-1, 1].forEach(function (s) {
        S.push(box(0.36, 0.95, B.d + 3.6, s * X0, 0.47, 1.65, 0, 0, 0, 0.022), box(0.48, 0.14, B.d + 3.7, s * X0, 1.0, 1.65, 0, 0, 0, 0.014));
        [-1, 0, 1].forEach(function (k) { var z = k * (B.d / 2 - 0.25), x = s * X0; S.push(box(0.60, 1.12, 0.60, x, 0.56, z, 0, 0, 0, 0.015), put(new T.CylinderGeometry(0.40, 0.22, 0.30, 8), x, 1.27, z), put(new T.CylinderGeometry(0.44, 0.40, 0.08, 8), x, 1.45, z)); for (var ci = 0; ci < 7; ci++) K.push(put(new T.DodecahedronGeometry(0.12 + 0.03 * Math.sin(ci * 5 + k), 0), x + (ci ? Math.cos(ci * 1.05) * 0.21 : 0), ci ? 1.50 : 1.58, z + (ci ? Math.sin(ci * 1.05) * 0.21 : 0), ci, ci * 2, 0)); F.push(B.x + x, Y + 1.48, B.z + z); ph.addCircleObstacle(B.x + x, B.z + z, 0.42, Y - 0.5, Y + 1.6); });
        ph.addBoxObstacle(B.x + s * X0, B.z + 1.65, 0.4, B.d + 3.6, 0, Y - 0.5, Y + 1.1);
      });
      S.push(box(B.w + 1.0, 0.95, 0.36, 0, 0.47, z1, 0, 0, 0, 0.022), box(B.w + 1.1, 0.14, 0.48, 0, 1.0, z1, 0, 0, 0, 0.014), put(new T.CylinderGeometry(0.30, 0.40, 0.78, 8), 0, 0.42, z1 - 1.35), box(0.62, 1.0, 0.20, -X0 - 0.75, 0.5, -B.d / 2 - 0.5, 0.10, PI + 0.3, 0, 0.015)); ph.addBoxObstacle(B.x, B.z + z1, B.w + 1, 0.4, 0, Y - 0.5, Y + 1.1); ph.addCircleObstacle(B.x, B.z + z1 - 1.35, 0.36, Y - 0.5, Y + 0.8); ph.addCircleObstacle(B.x - X0 - 0.75, B.z - B.d / 2 - 0.5, 0.32, Y - 0.5, Y + 1);
      merge(S, M.stone, b); merge(D, M.dark, b); merge(K, M.coal, b); sign(b, -X0 - 0.72, 0.62, -B.d / 2 - 0.625, 0.10, PI + 0.3, 0.42); gem(0, z1 - 1.35, b); st.gz = B.z + z1 - 1.35;
      var E = NS.EarthCataclysm, pg = new T.PlaneGeometry(1, 1), fg = new T.InstancedBufferGeometry(); fg.index = pg.index; fg.setAttribute("position", pg.attributes.position); fg.setAttribute("uv", pg.attributes.uv); fg.setAttribute("aP", new T.InstancedBufferAttribute(new Float32Array(F), 3)); fg.instanceCount = F.length / 3; flame = new T.Mesh(fg, E.glowMaterial(T, FV, E.NOISE + FF, { uT: tm, uK: { value: 1 } })); flame.frustumCulled = false; flame.renderOrder = 6; flame.userData.mfFx = true; G.add(flame);
      H = new NS.EnvHazards({ THREE: T, parent: G, player: o.player, vfx: o.vfx, low: o.low, y: Y + 0.05 }); H.fire({ x: B.x, z: B.z, w: B.w, d: B.d, dps: 8 });
    }
    function sign(par, x, y, z, rx, ry, s) { var m = new T.Mesh(new T.PlaneGeometry(s, s), M.sign); m.position.set(x, y, z); m.rotation.set(rx, ry, 0, "YXZ"); par.add(m); return m; }
    function tell(k, t, gap) { var n = tm.value; if (said[k] && n - said[k] < gap) return; said[k] = n; o.toast(t); }
    function water() { var s = o.player.status; return !!(s && s.fluid) || !!(o.isWater && o.isWater()); }
    function rec(name, glyphK, x, y, z) { if (NS.MechLog) NS.MechLog.rec({ name: name, glyph: glyphK, pos: { x: x, y: y, z: z } }); }
    function take(q, ok, key, src) { if (q.wait > 0 || !ok) return; q.wait = 8; q.m.visible = false; var r = NS.dailyLoot ? NS.dailyLoot(key, "g_water", "水之結晶", src) : { ok: false, msg: "" }; o.toast("💧 " + src + "！" + r.msg); if (o.vfx) { var p = q.m.getWorldPosition(new T.Vector3()); o.vfx.burst({ pos: p, count: 22, speed: [0.8, 2], life: [0.5, 1], size: [0.12, 0.02], color: [0xffffff, 0x3fc8ff], up: 1.6, drag: 1.5 }); } }

    /** 給技能的 washables：水掌掃到水車、燃燒的走道 */
    var WH = { dirty: function () { return ready && !(st.left > 2) ? [{ x: st.wx, z: st.wz }] : []; }, wash: function (c, inFan, sec, cb) {
      if (!ready || st.left > OPEN - 1.5 || !inFan(st.wx, st.wz, 1.1)) return; st.spin = 9; st.left = OPEN; var f = o.fx && o.fx(); if (f) f.crown({ x: st.wx, y: Y + 0.25, z: st.wz }, 0.9, 0.8, { teal: 0.4, drops: 20 }); if (cb) cb("wheel", st.wx, st.wz); rec("水車閘門 開啟", "gate", A.x, Y + 1.4, A.z);
    } };
    var LP = { dirty: function () { return H ? H.dirty() : []; }, wash: function (c, inFan, sec, cb) { if (H) H.wash(c, inFan, sec, function (k, x, z) { cb(k, x, z); rec("炭火石燈 熄滅", "flame", B.x, Y + 1.4, B.z); }); } };
    var API = { ready: function () { return ready; }, state: st, get hazards() { return H; }, gems: gems, list: function () { return ready ? [WH, LP] : []; }, spots: { gate: A, lamps: B } };
    /** 真理光束照得出線索：閘門連到水車、結晶連到炭火走道（水滴圖案＝需要水元素） */
    API.truths = function () { if (!ready) return []; var a = []; if (!(st.left > 0)) a.push({ id: "gate", name: "水車閘門", x: A.x - 0.2, y: Y + 1.35, z: A.z, gy: Y, r: 0.6, links: [{ x: st.wx - 0.95, y: Y, z: st.wz, mark: "drop", h: 2.1, ry: 1.3, r: 0.7 }] }); if (!(H.zones[0].off > 0)) a.push({ id: "lamps", name: "炭火石燈陣", x: B.x, y: Y + 1.15, z: st.gz, gy: Y, r: 0.6, links: [{ x: B.x, y: Y, z: B.z, mark: "drop", h: 1.6 }] }); return a; };
    API.update = function (dt) {
      var P = C.pos, d = Math.hypot(P.x + 145, P.z - 22); if (!ready) { if (d < 80 && NS.EnvHazards && NS.EarthCataclysm) build(); return; } G.visible = d < 130; if (d > 40) { if (st.env) { st.env = false; C.envScale = 1; } return; } st.env = true; tm.value += dt;
      // 水車與閘門
      if (st.left > 0) { st.left -= dt; if (st.left <= 0) { var ax = P.x - A.x, az = P.z - A.z; if (ax > -0.55 && ax < 2.4 && Math.abs(az) < 0.95) st.left = 1; else rec("水車閘門 關閉", "gate", A.x, Y + 1.4, A.z); } }      // 有人在裡面就先不關
      var op = st.left > 0; st.spin += ((op ? 1.3 : 0) - st.spin) * Math.min(1, dt * 1.1); wheel.rotation.z -= st.spin * dt; st.k = c01(st.k + (op ? (OPEN - st.left > 0.5 || st.k > 0 ? dt / 1.3 : 0) : -dt / 1.0)); gate.position.y = -2.66 * es(st.k); gate.visible = st.k < 1; gateSolid.top = st.k > 0.75 ? Y - 50 : Y + 2.6; if (st.k <= 0.75) gateSolid.base = Y - 0.5;
      if (st.spin > 0.4 && o.vfx && Math.random() < dt * (o.low ? 8 : 20) * Math.min(1, st.spin)) { var a = Math.random() * 2 * PI; o.vfx.burst({ pos: new T.Vector3(st.wx - 0.1, Y + 1.42 + Math.sin(a) * 1.15, st.wz + Math.cos(a) * 1.15), count: 1, speed: [0.2, 0.8], life: [0.4, 0.8], size: [0.09, 0.03], color: [0xe8fbff, 0x5fc8f0], up: -0.4, drag: 0.6 }); }
      // 石燈陣
      var dps = H.update(dt), Z = H.zones[0], out = Z.off > 0; var fu = flame.material.uniforms.uK; fu.value += ((out ? 0 : 1) - fu.value) * Math.min(1, dt * (out ? 9 : 2)); flame.visible = fu.value > 0.03; M.coal.emissiveIntensity = 0.35 * fu.value;
      if (dps > 0) { var n = P.z < B.z + 0.6 ? -1 : 1; P.z += n * dt * 9; C.vel.z = n * 2; tell("hot", water() ? "🔥 太燙了！先施放柔水化勁再走過去，或用水掌澆熄" : "🔥 太燙了，過不去！水元素導師的「柔水化勁」可以澆熄", 4); }      // 沒有化勁：不扣血，被熱氣推回去
      // 結晶與提示
      gems.forEach(function (q) { q.m.rotation.y += dt * 1.6; if (q.wait > 0) { q.wait -= dt; q.m.visible = q.wait <= 0; } });
      if (Math.abs(P.y - Y) > 1) return; if (Math.hypot(P.x - (A.x + 1.5), P.z - A.z) < 0.95) take(gems[0], st.k > 0.7, "wheel", "推動水車閘門"); if (Math.hypot(P.x - B.x, P.z - st.gz) < 0.95) { if (!out && gems[1].wait <= 0) tell("lit", "結晶被炭火封住了：回頭用水掌把火澆熄，再過來拿", 5); take(gems[1], out, "lamps", "澆熄炭火石燈陣"); }
      if (!op && P.x < A.x + 0.5 && Math.hypot(P.x - A.x, P.z - A.z - 1) < 4.2) tell("wheel", water() ? "💧 水車卡住了：施放柔水化勁，再按一次把水掌推向水車" : "💧 水車卡住了：水元素導師的「柔水化勁」可以推動它", 40);
      if (!out && P.z < B.z && Math.hypot(P.x - B.x, P.z - (B.z - B.d / 2)) < 3.4) tell("lamps", water() ? "💧 炭火擋住了路：化勁期間走過去可以蓄勁珠，再推出水掌澆熄" : "💧 炭火擋住了路：水元素導師的「柔水化勁」可以澆熄", 40);
    };
    return API;
  };
})(window);
