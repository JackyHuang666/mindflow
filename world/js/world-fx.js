/*!
 * MFWorld FX — 與學院主畫面相同的 6 種畫面效果＋時段特效＋電影感鏡頭（three.js r128）
 *
 *   效果（與主畫面「效果設定」同一組開關）：
 *     rays  陽光光束與柔光暈：天光光束、鏡頭光斑、螢幕光束（高畫質）、柔光暈強度
 *     life  飛鳥、櫻花、雲影、樹葉微動：飛鳥群、蝴蝶、飄落櫻花、雲影掃過地面、樹葉隨風擺動
 *     grade 電影調色與鏡頭質感：調色、暗角、底片顆粒、手繪濾鏡（高畫質）
 *     halo  光環流光與光門脈動：天空光環、大門光、水晶光暈的呼吸脈動
 *     water 瀑布與噴泉流動：瀑布、噴泉、水面波光
 *     spark 漂浮光點：金色光點、夜晚螢火蟲
 *   時段：黃昏光束更強更暖；夜晚飛鳥與蝴蝶回巢、螢火蟲出現、燈火與窗光亮起、星星閃爍。
 *
 *   var fx = MFWorld.createFX({ THREE, scene, camera, renderer, ctx, quality, phone });
 *   每幀：fx.update(t, dt, { fx: {...0..1}, dusk, night, sunDir, playerPos });
 *   畫完場景後：fx.renderOverlay()（鏡頭光斑）
 */
(function (w) {
  "use strict";
  var MW = w.MFWorld, rng = MW.util.rng;

  function canvasTex(THREE, wd, ht, draw) { var c = document.createElement("canvas"); c.width = wd; c.height = ht; draw(c.getContext("2d"), wd, ht); var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t; }

  function createFX(o) {
    var THREE = o.THREE, scene = o.scene, camera = o.camera, renderer = o.renderer, c = o.ctx, Q = o.quality, phone = o.phone, low = Q === "low", hi = Q === "high" || Q === "ultra";
    var L = function (h) { return new THREE.Color(h).convertSRGBToLinear(); }, R = rng(4242), S = c.S || 1, BS = S > 1 ? 2.5 : 1;   // BS：大地圖的鳥群尺寸
    var root = new THREE.Group(); root.name = "FX"; scene.add(root);
    if (!c.sharedU) c.enhance(new THREE.MeshBasicMaterial(), {});   // 建立共用 uniform
    var U = c.sharedU;
    var api = { U: U, systems: {} };

    /* ---------- 雲影、樹葉擺動（材質強化，見 world-kit.js 的 enhance） ---------- */
    ["grass", "pave", "road", "stone", "stoneDark", "earth", "rock", "rockDark", "winWarm", "winCyan", "winViolet", "goldRoof", "violetRoof", "blueRoof", "water"].forEach(function (k) { c.enhance(c.mats[k], { cloud: true }); });
    Object.keys(c.mats).forEach(function (k) { if (/^(road\d|bridgeDeck|winCyan@|winWarm@)/.test(k)) c.enhance(c.mats[k], { cloud: true }); });
    if (!low) ["leaf", "leaf2", "leafDark", "leafGold", "pink", "pink2", "leafCard", "leafCard2", "leafCardGold", "petalCard"].forEach(function (k) { c.enhance(c.mats[k], { sway: "leaf" }); });
    if (c.grassMat) c.enhance(c.grassMat, { sway: "grass", cloud: true });

    /* ---------- 飛鳥群（白天、黃昏；夜晚回巢） ---------- */
    var birds = (function () {
      var n = low ? 0 : phone ? 9 : 16; if (!n) return null;
      var pos = new Float32Array(n * 6 * 3), g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      var mat = new THREE.MeshBasicMaterial({ color: L("#2a3344"), side: THREE.DoubleSide, transparent: true, opacity: 0.9, fog: true });
      var mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; root.add(mesh);
      var B = []; for (var i = 0; i < n; i++) B.push({ ph: R() * 6.28, off: [(R() - 0.5) * 7 * BS, (R() - 0.5) * 2.5 * BS, (R() - 0.5) * 7 * BS], sp: 0.85 + R() * 0.3, fl: 7 + R() * 3 });
      return { mesh: mesh, mat: mat, update: function (t, vis, dusk) {
        mesh.visible = vis > 0.02; if (!mesh.visible) return; mat.opacity = 0.9 * vis; mat.color.copy(L("#2a3344")).lerp(L("#3a2430"), dusk);
        var cx = Math.cos(t * 0.05 / Math.sqrt(S)) * 38 * S * 0.5, cz = Math.sin(t * 0.05 / Math.sqrt(S)) * 30 * S * 0.5 - 10 * S, cy = 24 * (S > 1 ? 2.5 : 1) + Math.sin(t * 0.13) * 4, hd = t * 0.05 / Math.sqrt(S) + Math.PI / 2;
        var fx = Math.cos(hd), fz = Math.sin(hd), k = 0;
        B.forEach(function (b) {
          var px = cx + b.off[0] + Math.sin(t * 0.3 + b.ph) * 1.2 * BS, py = cy + b.off[1] + Math.sin(t * 0.5 + b.ph) * 0.6 * BS, pz = cz + b.off[2], fl = Math.sin(t * b.fl + b.ph) * 0.35 * BS, sp = 0.55 * BS;
          var sx = -fz, sz = fx;                                   // 翅膀方向（垂直飛行方向）
          [-1, 1].forEach(function (sd) {
            pos[k++] = px + fx * 0.25 * BS; pos[k++] = py; pos[k++] = pz + fz * 0.25 * BS;
            pos[k++] = px - fx * 0.15 * BS; pos[k++] = py; pos[k++] = pz - fz * 0.15 * BS;
            pos[k++] = px + sx * sp * sd; pos[k++] = py + fl; pos[k++] = pz + sz * sp * sd;
          });
        });
        g.attributes.position.needsUpdate = true;
      } };
    })();

    /* ---------- 蝴蝶（花叢附近，白天） ---------- */
    var flies = (function () {
      var spots = (c.flowers || []).concat(c.pinkTrees || []); if (low || !spots.length) return null;
      var n = phone ? 8 : 16, pos = new Float32Array(n * 6 * 3), col = new Float32Array(n * 6 * 3), g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
      var mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, fog: true });
      var mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; root.add(mesh);
      var palette = ["#ffd35a", "#8fd8ff", "#ffb3d9", "#ffffff", "#c9a8ff"], F = [];
      for (var i = 0; i < n; i++) { var s = spots[(R() * spots.length) | 0], cl = L(palette[i % palette.length]); F.push({ x: s[0], y: s[1] - (s[3] ? 1.6 : -0.6), z: s[2], ph: R() * 6.28, r: 0.8 + R() * 1.4 }); for (var v = 0; v < 6; v++) { col[(i * 6 + v) * 3] = cl.r; col[(i * 6 + v) * 3 + 1] = cl.g; col[(i * 6 + v) * 3 + 2] = cl.b; } }
      return { mesh: mesh, mat: mat, update: function (t, vis) {
        mesh.visible = vis > 0.02; if (!mesh.visible) return; mat.opacity = vis; var k = 0;
        F.forEach(function (f) {
          var a = t * 0.6 + f.ph, px = f.x + Math.cos(a) * f.r, pz = f.z + Math.sin(a * 1.3) * f.r, py = f.y + 0.6 + Math.sin(t * 1.7 + f.ph) * 0.35;
          var hd = a + Math.PI / 2, fx = Math.cos(hd) * 0.12, fz = Math.sin(a * 1.3) * 0.12, fl = Math.abs(Math.sin(t * 14 + f.ph)), sz = 0.22;
          [-1, 1].forEach(function (sd) {
            var wx = -fz / 0.12 * sz * sd * (0.3 + 0.7 * fl), wz = fx / 0.12 * sz * sd * (0.3 + 0.7 * fl), wy = (1 - fl) * sz * 0.9;
            pos[k++] = px + fx; pos[k++] = py; pos[k++] = pz + fz; pos[k++] = px - fx; pos[k++] = py; pos[k++] = pz - fz; pos[k++] = px + wx; pos[k++] = py + wy; pos[k++] = pz + wz;
          });
        });
        g.attributes.position.needsUpdate = true;
      } };
    })();

    /* ---------- 粒子：飄落櫻花、螢火蟲 ---------- */
    function particles(n, tex, color, size, additive) {
      var pos = new Float32Array(n * 3), g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      var m = new THREE.PointsMaterial({ map: tex, color: L(color), size: size, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, fog: true });
      var p = new THREE.Points(g, m); p.frustumCulled = false; root.add(p); return { p: p, pos: pos, g: g, m: m };
    }
    var petalTex = canvasTex(THREE, 64, 64, function (x) { x.translate(32, 32); x.rotate(0.6); x.fillStyle = "#ffd6e6"; x.beginPath(); x.ellipse(0, 0, 26, 14, 0, 0, 7); x.fill(); x.fillStyle = "#ff9fc4"; x.beginPath(); x.ellipse(-6, 0, 12, 6, 0, 0, 7); x.fill(); });
    var petals = o.petals !== true ? null : (function () {   // 空中飄落的花瓣：使用者要求移除天空中的彩色斑點（2026-11-29），預設關閉
      var src = c.pinkTrees || []; if (low || !src.length) return null;
      var n = phone ? 140 : 320, P = particles(n, petalTex, "#ffffff", 0.32, false), S = [];
      for (var i = 0; i < n; i++) { var s = src[i % src.length]; S.push({ s: s, t: R() * 8, ph: R() * 6.28 }); }
      return { update: function (t, dt, vis, night) {
        P.p.visible = vis > 0.02; if (!P.p.visible) return; P.m.opacity = vis; P.m.color.copy(L("#ffffff")).lerp(L("#b7a2c8"), night);
        S.forEach(function (q, i) {
          q.t += dt; var life = 7; if (q.t > life) { q.t = 0; q.ph = R() * 6.28; }
          var k = q.t / life, s = q.s, rad = (0.6 + q.ph % 1.5) * s[3];
          P.pos[i * 3] = s[0] + Math.cos(q.ph) * rad + Math.sin(t * 0.9 + q.ph) * 0.4 + k * 2.2;
          P.pos[i * 3 + 1] = s[1] + 0.6 - k * (s[1] - (s[1] - 2.3 * s[3]) + 0.6) - Math.max(0, k - 0.9) * 0;
          P.pos[i * 3 + 2] = s[2] + Math.sin(q.ph) * rad + Math.cos(t * 0.7 + q.ph) * 0.4 + k * 0.9;
        });
        P.g.attributes.position.needsUpdate = true;
      } };
    })();
    var fireflies = (function () {
      if (low) return null;
      var spots = (c.trees || []).concat(c.flowers || []), n = phone ? 80 : 180, P = particles(n, c.tex.glow(), "#d8ff8a", 0.55, true), S = [];
      for (var i = 0; i < n; i++) { var s = spots.length ? spots[(R() * spots.length) | 0] : [0, 1, 0]; S.push({ x: s[0] + (R() - 0.5) * 4, y: (s[3] && s[3] > 0.5 ? s[1] - 1.6 : s[1]) + 0.4 + R() * 1.6, z: s[2] + (R() - 0.5) * 4, ph: R() * 6.28 }); }
      return { update: function (t, vis) {
        P.p.visible = vis > 0.02; if (!P.p.visible) return; P.m.opacity = vis * (0.7 + 0.3 * Math.sin(t * 3.1));
        S.forEach(function (q, i) { P.pos[i * 3] = q.x + Math.sin(t * 0.5 + q.ph) * 0.8; P.pos[i * 3 + 1] = q.y + Math.sin(t * 0.9 + q.ph * 2) * 0.4; P.pos[i * 3 + 2] = q.z + Math.cos(t * 0.4 + q.ph) * 0.8; });
        P.g.attributes.position.needsUpdate = true;
      } };
    })();

    /* ---------- 瀑布水霧粒子：底部翻起的白霧、頂端濺起的水花 ---------- */
    var mist = (function () {
      var F = c.fallsList || []; if (low || !F.length) return null;
      var per = hi ? 14 : 7, n = F.length * per, P = particles(n, c.tex.glow(), "#ffffff", (hi ? 1.6 : 1.3) * (S > 1 ? S * 0.6 : 1), false), Q2 = [];
      F.forEach(function (f) { for (var i = 0; i < per; i++) Q2.push({ f: f, t: R() * 3, top: i < per * 0.25, ox: (R() - 0.5) * f.wd, sp: 0.6 + R() * 0.8 }); });
      P.m.opacity = 0.55;
      return { update: function (dt, k) {
        P.p.visible = k > 0.02; if (!P.p.visible) return;
        Q2.forEach(function (q, i) {
          q.t += dt * q.sp; if (q.t > 3) q.t -= 3; var u = q.t / 3, f = q.f, cs = Math.cos(f.ang), sn = Math.sin(f.ang), px = f.x + sn * q.ox, pz = f.z - cs * q.ox, k = Math.max(1, f.wd / 4);
          if (q.top) { P.pos[i * 3] = px + cs * (0.6 + u * 1.6) * k; P.pos[i * 3 + 1] = f.y + (Math.sin(u * Math.PI) * 0.8 - u * 1.2) * k; P.pos[i * 3 + 2] = pz + sn * (0.6 + u * 1.6) * k; }
          else { P.pos[i * 3] = px + cs * (1.2 + u * 3) * k; P.pos[i * 3 + 1] = f.y - f.len * 0.9 + u * 4 * k; P.pos[i * 3 + 2] = pz + sn * (1.2 + u * 3) * k; }
        });
        P.g.attributes.position.needsUpdate = true;
      } };
    })();

    /* ---------- 天光光束（從雲縫灑下的光，中畫質以上） ---------- */
    var shafts = (function () {
      if (low) return null;
      var tex = canvasTex(THREE, 64, 256, function (x, W, H) { var g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.25, "rgba(255,255,255,.9)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, W, H); var h = x.createLinearGradient(0, 0, W, 0); h.addColorStop(0, "rgba(0,0,0,1)"); h.addColorStop(0.5, "rgba(0,0,0,0)"); h.addColorStop(1, "rgba(0,0,0,1)"); x.globalCompositeOperation = "destination-out"; x.fillStyle = h; x.fillRect(0, 0, W, H); });
      var mat = new THREE.MeshBasicMaterial({ map: tex, color: L("#fff2c8"), transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
      var spots = [[0, -6, 9], [-12, 4, 6], [12, -2, 7], [-6, 22, 5], [8, 14, 6], [-30, 4, 6], [28, 4, 6], [0, -30, 10], [32, -42, 8]];
      var list = spots.map(function (s, i) {
        var K = S > 1 ? S * 0.6 : 1, m = new THREE.Mesh(new THREE.PlaneGeometry(s[2] * K, 46 * K), mat); m.position.set(s[0] * S, 14 * K, s[1] * S); m.userData.ph = i * 1.7; root.add(m); return m;
      });
      return { mat: mat, update: function (t, k, sunDir, dusk) {
        var on = k > 0.01; list.forEach(function (m) { m.visible = on; });
        if (!on) return;
        mat.opacity = k * (0.16 + 0.12 * dusk); mat.color.copy(L("#fff2c8")).lerp(L("#ffb070"), dusk);
        var tilt = Math.atan2(Math.hypot(sunDir.x, sunDir.z), Math.max(0.2, sunDir.y)) * 0.6, az = Math.atan2(sunDir.x, sunDir.z);
        list.forEach(function (m) { m.rotation.set(0, 0, 0); m.rotateY(az); m.rotateX(-tilt); m.lookAt(camera.position.x, m.position.y, camera.position.z); m.rotateZ(Math.sin(az) * tilt * 0.8); m.scale.x = 0.8 + 0.25 * Math.sin(t * 0.3 + m.userData.ph); m.visible = camera.position.y < 9 * (S > 1 ? 6 : 1) && Math.hypot(camera.position.x - m.position.x, camera.position.z - m.position.z) > 14 * (S > 1 ? S * 0.6 : 1); });   // 鏡頭太靠近時隱藏（避免看到光束平面的邊）
      } };
    })();

    /* ---------- 鏡頭光斑（太陽在畫面內、沒被擋住時出現） ---------- */
    var flare = (function () {
      if (low || o.flare !== true) return null;   // 鏡頭光斑（面向太陽時的彩色光圈）：使用者要求移除（2026-11-29），預設關閉
      var oScene = new THREE.Scene(), oCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
      var ring = canvasTex(THREE, 128, 128, function (x) { var g = x.createRadialGradient(64, 64, 30, 64, 64, 62); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.8, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
      var glow = c.tex.glow(), defs = [[0, 0.55, glow, "#fff4d8", 0.9], [0.35, 0.08, glow, "#9fe0ff", 0.5], [0.6, 0.14, ring, "#ffd08a", 0.35], [0.9, 0.05, glow, "#c6a8ff", 0.5], [1.25, 0.2, ring, "#9fe9ff", 0.25], [1.6, 0.09, glow, "#ffe2a0", 0.4]];
      var spr = defs.map(function (d) { var m = new THREE.SpriteMaterial({ map: d[2], color: L(d[3]), transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }); var s = new THREE.Sprite(m); s.userData = { t: d[0], size: d[1], op: d[4] }; oScene.add(s); return s; });
      var v = new THREE.Vector3(), vis = 0;
      return { scene: oScene, cam: oCam, update: function (dt, k, sunDir, occluded) {
        v.copy(camera.position).addScaledVector(sunDir, 500).project(camera);
        var on = v.z < 1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15 && !occluded && k > 0.01;
        vis += ((on ? 1 : 0) - vis) * Math.min(1, dt * 4);
        var asp = (renderer.domElement.clientWidth || 1) / (renderer.domElement.clientHeight || 1), edge = 1 - Math.min(1, Math.hypot(v.x, v.y) * 0.6);
        spr.forEach(function (s) { var u = s.userData; s.position.set(v.x * (1 - u.t), v.y * (1 - u.t), 0); s.scale.set(u.size / asp * 2, u.size * 2, 1); s.material.opacity = u.op * vis * k * (0.5 + 0.5 * edge); });
        return vis > 0.01;
      } };
    })();
    api.renderOverlay = function () {
      if (!flare || !flare.on) return;
      var ac = renderer.autoClear; renderer.autoClear = false; renderer.clearDepth(); renderer.render(flare.scene, flare.cam); renderer.autoClear = ac;
    };

    /* ---------- 每幀 ---------- */
    var fxNow = { rays: 1, life: 1, grade: 1, halo: 1, water: 1, spark: 1 };
    var dir = new THREE.Vector3(), probe = new THREE.Vector3();
    api.fxNow = fxNow;
    api.update = function (t, dt, st) {
      Object.keys(fxNow).forEach(function (k) { var tg = st.fx && st.fx[k] != null ? st.fx[k] : 1; fxNow[k] += (tg - fxNow[k]) * Math.min(1, dt * 3); });
      var dusk = st.dusk || 0, night = st.night || 0, day = Math.max(0, 1 - night);
      U.uTime.value = t; U.uSway.value = fxNow.life; U.uCloudT.value = t; U.uCloudK.value = 0.22 * fxNow.life * (1 - night) * (1 - 0.4 * dusk);
      c.waterSpeed = 0.15 + 0.85 * fxNow.water;
      c.haloK = fxNow.halo; c.sparkK = fxNow.spark;
      if (birds) birds.update(t, fxNow.life * day * (1 - 0.3 * dusk), dusk);
      if (flies) flies.update(t, fxNow.life * day * (1 - dusk));
      if (petals) petals.update(t, dt, fxNow.life, night);
      if (fireflies) fireflies.update(t, fxNow.spark * Math.max(night, dusk * 0.35));
      if (mist) mist.update(dt, fxNow.water);
      dir.copy(st.sunDir);
      if (shafts) shafts.update(t, fxNow.rays * day * (dir.y > 0.05 ? 1 : 0), dir, dusk);
      if (flare) {
        var occ = false;                                                            // 太陽方向被建築或浮島擋住就不顯示
        for (var i = 1; i <= 10 && !occ; i++) { probe.copy(camera.position).addScaledVector(dir, i * 6 * (S > 1 ? S * 0.6 : 1)); if (c.phys.solidAt(probe.x, probe.y, probe.z)) occ = true; }
        flare.on = flare.update(dt, fxNow.rays * fxNow.grade * day * (0.7 + 0.5 * dusk), dir, occ);
      }
    };

    /* ---------- 高畫質後製：螢幕光束、景深、手繪濾鏡、電影調色 ---------- */
    api.godRaysShader = {
      uniforms: { tDiffuse: { value: null }, sun: { value: new THREE.Vector2(0.5, 0.8) }, k: { value: 0 }, col: { value: new THREE.Color(1, 0.92, 0.75) } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform sampler2D tDiffuse; uniform vec2 sun; uniform float k; uniform vec3 col; varying vec2 vUv;" +
        "void main(){ vec4 base = texture2D(tDiffuse, vUv); if (k < 0.001) { gl_FragColor = base; return; } vec2 d = (vUv - sun) / 28.0; vec2 p = vUv; float acc = 0.0, wt = 1.0;" +
        " for (int i = 0; i < 28; i++) { p -= d; vec3 s = texture2D(tDiffuse, p).rgb; acc += max(dot(s, vec3(0.33)) - 0.8, 0.0) * wt; wt *= 0.94; }" +
        " gl_FragColor = vec4(base.rgb + col * acc * k * 0.1, 1.0); }"
    };
    // 手繪濾鏡（Kuwahara：在小範圍內取變化最小的區塊平均色，筆觸感、邊緣保留）
    api.paintShader = {
      uniforms: { tDiffuse: { value: null }, res: { value: new THREE.Vector2(1, 1) }, k: { value: 0.6 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform sampler2D tDiffuse; uniform vec2 res; uniform float k; varying vec2 vUv;" +
        "void main(){ vec3 src = texture2D(tDiffuse, vUv).rgb; if (k < 0.001) { gl_FragColor = vec4(src, 1.0); return; } vec2 px = 1.0 / res; vec3 m[4]; vec3 s[4];" +
        " for (int q = 0; q < 4; q++) { m[q] = vec3(0.0); s[q] = vec3(0.0); }" +
        " for (int j = 0; j <= 2; j++) for (int i = 0; i <= 2; i++) {" +
        "  vec3 a = texture2D(tDiffuse, vUv + vec2(-float(i), -float(j)) * px * 1.5).rgb; m[0] += a; s[0] += a * a;" +
        "  vec3 b = texture2D(tDiffuse, vUv + vec2(float(i), -float(j)) * px * 1.5).rgb; m[1] += b; s[1] += b * b;" +
        "  vec3 cc = texture2D(tDiffuse, vUv + vec2(-float(i), float(j)) * px * 1.5).rgb; m[2] += cc; s[2] += cc * cc;" +
        "  vec3 dd = texture2D(tDiffuse, vUv + vec2(float(i), float(j)) * px * 1.5).rgb; m[3] += dd; s[3] += dd * dd; }" +
        " float best = 1e9; vec3 outc = src; for (int q = 0; q < 4; q++) { vec3 mu = m[q] / 9.0; vec3 vv = abs(s[q] / 9.0 - mu * mu); float sg = vv.r + vv.g + vv.b; if (sg < best) { best = sg; outc = mu; } }" +
        " gl_FragColor = vec4(mix(src, outc, k), 1.0); }"
    };
    api.gradeShader = {
      uniforms: { tDiffuse: { value: null }, sat: { value: 1.12 }, tint: { value: new THREE.Color(1, 1, 1) }, vig: { value: 0.35 }, grain: { value: 0.03 }, time: { value: 0 }, lift: { value: new THREE.Color(0, 0, 0) } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform sampler2D tDiffuse; uniform float sat; uniform vec3 tint; uniform float vig; uniform float grain; uniform float time; uniform vec3 lift; varying vec2 vUv;" +
        "vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }" +
        "float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + time * 7.0) * 43758.5453); }" +
        "void main(){ vec3 c = clamp(texture2D(tDiffuse, vUv).rgb, 0.0, 1.0); float l = dot(c, vec3(0.2126, 0.7152, 0.0722));" +
        " c = clamp(mix(vec3(l), c, sat) * tint + lift * (1.0 - l), 0.0, 1.0); c = srgb(c);" +
        " c = mix(c, c * c * (3.0 - 2.0 * c), 0.1 + 0.6 * max(sat - 1.0, 0.0));" +                 // 輕微 S 曲線，接近主畫面的對比
        " vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * vig; c += (h(vUv * 1000.0) - 0.5) * grain; gl_FragColor = vec4(c, 1.0); }"
    };
    api.dispose = function () { root.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); };
    return api;
  }

  /* ---------- 進場空拍運鏡（可略過） ---------- */
  function Intro(THREE, camera, path, dur) {
    var P = new THREE.CatmullRomCurve3(path.map(function (p) { return new THREE.Vector3(p[0], p[1], p[2]); }), false, "centripetal");
    var T = new THREE.CatmullRomCurve3(path.map(function (p) { return new THREE.Vector3(p[3], p[4], p[5]); }), false, "centripetal");
    this.t = 0; this.dur = dur; this.done = false;
    this.update = function (dt) {
      if (this.done) return true; this.t += dt; var u = Math.min(1, this.t / this.dur), e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      camera.position.copy(P.getPoint(e)); camera.lookAt(T.getPoint(e));
      if (u >= 1) this.done = true; return this.done;
    };
    this.endPose = function () { return { pos: P.getPoint(1), look: T.getPoint(1) }; };
  }

  MW.createFX = createFX;
  MW.Intro = Intro;
})(window);
