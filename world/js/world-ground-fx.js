/*!
 * MFWorld Ground FX — 戶外草皮與鋪面（主廣場示意，使用者確認後推到五個村莊），2026-12-26
 *   c.fxLawn()：寫實草皮材質。世界座標、兩種比例與方向混合、大塊深淺變化，不會出現一條一條的重複紋；同世界樹浮島的草色。
 *   c.fxPave({ x, z, R, dark:[半徑…] })：圓形廣場鋪面。石材用學院戶外鋪路的石灰華，一圈一圈放射排列，每塊取石材不同位置與深淺，有磚縫與倒角。
 *   c.plazaGround({ x, z, R 廣場半徑, isle:{ x, z, rx, rz, y }, slope 坡長 })：廣場四周的草地。從廣場邊緣緩緩降到島面，可以走下去；台階、平台、步道底下補碰撞，不會走進結構裡。
 *   樹皮模組的雜訊函式 NS.treeBark 只借用 tbN（不貼圖）。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld; if (!NS || !NS.Ctx || !NS.treeBark) return; var P = NS.Ctx.prototype;
  var ss = function (a, b, x) { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  var LIN = "\nvec3 fxT(sampler2D t, vec2 u) { return pow(texture2D(t, u).rgb, vec3(2.2)); }\nvec2 fxH(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }";

  P.fxLawn = function () {
    if (this.mats.fxLawn) return this.mats.fxLawn; var c = this, THREE = this.THREE, TB = NS.treeBark(this.low || this.phone);
    var m = new THREE.MeshStandardMaterial({ normalMap: this.realTex("grass_nor_1k.jpg", 0, 1, 1), normalScale: new THREE.Vector2(0.5, 0.5), roughness: 1, envMapIntensity: 0.35 }), gd = { value: this.realTex("grass_diff_1k.jpg", 1, 1, 1) };
    m.onBeforeCompile = function (sh) { sh.uniforms.uGd = gd; sh.uniforms.uTN = NS.treeNight; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vFx;").replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvFx = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vFx; uniform sampler2D uGd;" + TB.fn + LIN).replace("#include <color_fragment>", "#include <color_fragment>\nvec2 q = vFx.xz; float a = tbN(vec3(q * 0.045, 3.0)), b = tbN(vec3(q * 0.21, 9.0)); vec3 g = mix(fxT(uGd, q / 2.7), fxT(uGd, q.yx / 7.3 + 0.37), 0.35 + 0.3 * b); float l = dot(g, vec3(0.3, 0.6, 0.1)); vec3 t = mix(vec3(0.085, 0.150, 0.030), vec3(0.170, 0.205, 0.050), a); t = mix(t, vec3(0.110, 0.185, 0.045), b * 0.6); diffuseColor.rgb = t * (0.42 + 4.3 * l) * vec3(0.92, 0.96, 1.0);")
        .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.directSpecular *= 0.15;").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uTN * vec3(0.10, 0.15, 0.26);"); };
    m.customProgramCacheKey = function () { return "fxLawn"; }; m.userData.noEnhance = true; return (this.mats.fxLawn = m);
  };

  P.fxPave = function (o) {
    var THREE = this.THREE, TB = NS.treeBark(this.low || this.phone), tv = { value: this.realTex("travertine001_diff_1k.jpg", 1, 1, 1) }, dk = (o.dark || []).concat([-9, -9, -9]).slice(0, 3), cen = { value: new THREE.Vector2(o.x, o.z) };
    var m = new THREE.MeshStandardMaterial({ roughness: 0.55, envMapIntensity: 0.45 });
    m.onBeforeCompile = function (sh) { sh.uniforms.uTv = tv; sh.uniforms.uCen = cen; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vFx;").replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvFx = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vFx; uniform sampler2D uTv; uniform vec2 uCen; float fxE;" + TB.fn + LIN).replace("#include <color_fragment>", "#include <color_fragment>\nvec2 q = vFx.xz - uCen; float r = length(q), rw = 1.6, ri = floor(r / rw), fr = (r / rw - ri) * rw, rc = (ri + 0.5) * rw;" +
        " float n = max(6.0, floor(6.2832 * rc / 2.3 + 0.5)), an = (atan(q.y, q.x) / 6.2832 + 0.5) * n + fxH(vec2(ri, 3.0)).x, ai = floor(an), fa = (an - ai) * 6.2832 * r / n, wd = 6.2832 * r / n;" +
        " float e = min(min(fr, rw - fr), min(fa, wd - fa)), px = max(fwidth(q.x), fwidth(q.y)); vec2 id = vec2(ri, mod(ai, n)), h = fxH(id);" +
        " vec2 uv = vec2(fa, fr) / 3.2; if (h.x > 0.5) uv = -uv; uv += h * 7.0; vec3 st = fxT(uTv, uv); float lm = dot(st, vec3(0.3, 0.6, 0.1)); st = mix(st, vec3(lm) * vec3(1.10, 1.0, 0.84), 0.45);" +
        " st *= 0.90 + 0.26 * h.y; float dk = 0.0; " + dk.map(function (d) { return "dk = max(dk, step(abs(rc - " + d.toFixed(1) + "), 0.81));"; }).join(" ") + " st = mix(st, st * vec3(0.52, 0.44, 0.36), dk);" +
        " float wear = tbN(vec3(vFx.xz * 0.12, 2.0)) * 0.6 + tbN(vec3(vFx.xz * 0.7, 7.0)) * 0.4; st *= 0.88 + 0.22 * wear;" +
        " float gt = 1.0 - smoothstep(0.012, 0.030 + px, e); gt *= 1.0 - smoothstep(0.10, 0.45, px); fxE = smoothstep(0.02, 0.10, e); st *= mix(0.86, 1.0, mix(fxE, 1.0, smoothstep(0.02, 0.10, px)));" +
        " diffuseColor.rgb = mix(st, vec3(0.115, 0.095, 0.070) * (0.8 + 0.4 * wear), gt * 0.85);")
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(0.62, 0.42, wear) + 0.3 * gt;"); };
    m.customProgramCacheKey = function () { return "fxPave" + dk.join("_"); }; m.userData.noEnhance = true; return m;
  };

  P.plazaGround = function (o) {
    var c = this, THREE = this.THREE, S = this.S, ph = this.phys, low = this.low || this.phone, I = o.isle, r = NS.util.rng(717), i, j;
    var Y = function (x, z) { return o.y0 + (I.y - o.y0) * ss(0, o.slope, Math.hypot(x - o.x, z - o.z) - o.R); }, E = function (x, z) { return Math.hypot((x - I.x) / I.rx, (z - I.z) / I.rz); };
    // ── 1. 草坡網格：貼著廣場外緣一圈一圈往外，到島緣沉進原本的草唇底下 ──
    var na = low ? 72 : 120, rs = [0, 1.5, 3.2, 5.2, 7.4, 9.8, 12.5, 17, 23, 30, 38, 47, 57, 68, 80, 95, 112, 132, 155, 182], ps = [], uv = [], ix = [], id = [];
    for (j = 0; j < rs.length; j++) for (i = 0; i <= na; i++) { var a = i / na * 6.28318, d = o.R + rs[j], x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d, e = E(x, z); if (e > 1) { var lo = 0, hi = 1; for (var t = 0; t < 14; t++) { var md = (lo + hi) / 2, xx = o.x + Math.cos(a) * (o.R + (d - o.R) * md), zz = o.z + Math.sin(a) * (o.R + (d - o.R) * md); if (E(xx, zz) > 1) hi = md; else lo = md; } x = o.x + Math.cos(a) * (o.R + (d - o.R) * lo); z = o.z + Math.sin(a) * (o.R + (d - o.R) * lo); } ps.push(x, Y(x, z), z); uv.push(x / 2.7, z / 2.7); id.push(e > 1 && j && E(o.x + Math.cos(a) * (o.R + rs[j - 1]), o.z + Math.sin(a) * (o.R + rs[j - 1])) > 1 ? 1 : 0); }
    for (j = 0; j < rs.length - 1; j++) for (i = 0; i < na; i++) { var A = j * (na + 1) + i, B = A + na + 1; if (id[B] && id[B + 1] && id[A] && id[A + 1]) continue; ix.push(A, A + 1, B, A + 1, B + 1, B); }
    var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(ps, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); var lawn = new THREE.Mesh(g, this.fxLawn()); lawn.receiveShadow = true; lawn.name = "plaza-lawn"; this.live.add(lawn);
    // ── 2. 可走範圍與碰撞（最後才加，不影響植栽避讓） ──
    ph.later(function (p) {
      var cell = 1, half = Math.ceil(Math.max(I.rx, I.rz)) + 2, N = half * 2, bits = new Uint8Array(Math.ceil(N * N / 8)), hts = new Float32Array(N * N);
      for (var k = 0; k < N * N; k++) { var x = I.x - half + (k % N + 0.5) * cell, z = I.z - half + (Math.floor(k / N) + 0.5) * cell, ok = E(x, z) < 0.97 && z > o.zMin && Math.hypot(x - o.x, z - o.z) > o.R - 3; hts[k] = ok ? Y(x, z) : NaN; }
      p.addGridObstacle({ x: I.x, z: I.z, rot: 0, n: N, cell: cell, half: half, bits: bits, hts: hts, base: I.y - 1, top: I.y - 0.9, tag: "plazaLawn" }); (p.drops || (p.drops = [])).push(p.regions[p.regions.length - 1]);
      // 架在草地上的平台：從旁邊走不進去，頂面以上照常走（橋由 Physics.fillBridges 處理）
      var box = function (x, z, wd, dp, rot, top) { p.addBoxObstacle(x, z, wd, dp, rot, I.y - 1, top); };
      p.regions.slice().forEach(function (q) {
        if (q.type === "rect" && /^(landing|terrace)/.test(q.tag || "")) box(q.x, q.z, q.hw * 2 + 0.3, q.hd * 2 + 0.3, q.rot, q.h0 - 0.5);
        if (q.type === "path" && /^(road|plazaStair)$/.test(q.tag || "")) for (var s = 0; s < q.pts.length - 1; s++) { var a = q.pts[s], b = q.pts[s + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 3)); for (var m = 0; m < n; m++) { var t = (m + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, hy = a[2] + (b[2] - a[2]) * t; if (E(x, z) < 1.05 && z > o.zMin && Math.hypot(x - o.x, z - o.z) > o.R - 1 && hy - Y(x, z) > 0.55) box(x, z, q.hw * 2 + 0.2, L / n + 0.1, Math.atan2(b[0] - a[0], b[1] - a[1]), hy - 0.5); } }
      });
    });
    // ── 3. 草叢與小花：廣場外緣、步道旁較密 ──
    var tp = [], tn = [], tc = [], ti = []; for (i = 0; i < 9; i++) { var an = i * 2.4 + r(), rd = 0.03 + r() * 0.13, ln = 0.24 + r() * 0.2, wd = 0.022 + r() * 0.012, cx = Math.cos(an), sx = Math.sin(an), bx = cx * rd, bz = sx * rd, tx = cx * (rd + ln * 0.45), tz = sx * (rd + ln * 0.45), v0 = tp.length / 3; [[bx - sx * wd, 0, bz + cx * wd, 0], [bx + sx * wd, 0, bz - cx * wd, 0], [(bx + tx) / 2 - sx * wd * 0.8, ln * 0.62, (bz + tz) / 2 + cx * wd * 0.8, 0.6], [(bx + tx) / 2 + sx * wd * 0.8, ln * 0.62, (bz + tz) / 2 - cx * wd * 0.8, 0.6], [tx, ln, tz, 1]].forEach(function (q) { tp.push(q[0], q[1], q[2]); tn.push(0, 1, 0); tc.push(0.42 + 0.75 * q[3], 0.42 + 0.75 * q[3], 0.42 + 0.5 * q[3]); }); ti.push(v0, v0 + 1, v0 + 2, v0 + 2, v0 + 1, v0 + 3, v0 + 2, v0 + 3, v0 + 4); }
    var tg = new THREE.BufferGeometry(); tg.setAttribute("position", new THREE.Float32BufferAttribute(tp, 3)); tg.setAttribute("normal", new THREE.Float32BufferAttribute(tn, 3)); tg.setAttribute("color", new THREE.Float32BufferAttribute(tc, 3)); tg.setIndex(ti);
    var uT = { value: 0 }, tm = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.3 }); tm.userData.noEnhance = true;
    tm.onBeforeCompile = function (sh) { sh.uniforms.uT = uT; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvec3 iw = vec3(instanceMatrix[3]); transformed.xz += vec2(sin(uT * 1.6 + iw.x * 0.35 + iw.z * 0.2), cos(uT * 1.3 + iw.z * 0.4)) * 0.10 * position.y; transformed *= 1.0 - smoothstep(45.0, 60.0, length(iw - cameraPosition));"); sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal);"); };
    this.lateJobs = this.lateJobs || []; this.lateJobs.push(function () {
      var L = [], want = low ? 900 : 4200, tries = 0; while (L.length < want && tries++ < want * 16) { var a = r() * 6.2832, d = o.R + 0.4 + Math.pow(r(), 1.6) * 40, x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d; if (E(x, z) > 0.95 || z < o.zMin + 2) continue; var y = Y(x, z), up = ph.groundAt(x, z, 1e3); if (up == null || up > y + 0.02 || ph.blocked(x, z, y + 0.1, 0.3)) continue; if (r() > 0.18 + 0.82 * Math.exp(-(d - o.R) / 6)) continue; L.push([x, y - 0.01, z, 0.7 + r() * 0.85, r() * 6.28]); }
      if (!L.length) return; var im = new THREE.InstancedMesh(tg, tm, L.length), dm = new THREE.Object3D(), q = new THREE.Color(); L.forEach(function (e, k) { var v = e[4] % 1; dm.position.set(e[0], e[1], e[2]); dm.rotation.y = e[4]; dm.scale.set(e[3], e[3] * (0.8 + v * 0.5), e[3]); dm.updateMatrix(); im.setMatrixAt(k, dm.matrix); im.setColorAt(k, q.setRGB(0.095 + v * 0.065, 0.175 + v * 0.045, 0.036)); }); im.frustumCulled = false; im.receiveShadow = true; im.name = "plaza-tufts"; c.live.add(im);
    });
    this.anims.push(function (t) { uT.value = t; });
  };
})(window);
