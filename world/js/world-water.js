/*!
 * MFWorld Water — 寫實瀑布、河流與池塘（2026-12-20；2026-12-25 改成依流向流動、整片無接縫的水面）
 *   瀑布：多層水幕（外層薄水幕、中間水芯、後層暗水、兩側細水柱），各層速度不同；越往下越白越碎（起泡）；
 *         落到地面的瀑布剛好打進水面（不放雲海用的大霧片）；後方岩壁一條濕潤的深色水痕。
 *   落水處：水面一圈圈擴散的白色泡沫與漣漪、往上噴的細水花、慢慢翻湧的柔和水霧（越接近水面越淡，不會出現硬邊）。
 *   河道與池塘：carveField（形狀＋流向）→ 草地往下挖 → realSheet 把同一高度的河、池塘畫成一整片水面；水紋依每一點的流向流動，
 *         淺處透出河床、岸邊與急流有白沫。高度會變的河段用 realRiver（同一種材質，交界處水紋自動對上）。
 *   瀑布口：水面接著翻下去，兩側與落水處有岩石（fallRocks）。
 *   水聲：用程式產生的流水聲（沒有音檔），靠近瀑布、河流越大聲；第一次點畫面後才開始（瀏覽器規定）。
 *   畫質：手機／低畫質只留水芯＋外層水幕、粒子大幅減少、不算水面法線的第二層。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld, P = NS.Ctx.prototype, rng = NS.util.rng;
  var LOWQ = function (c) { return c.low || c.phone; };

  // ── 貼圖（全部程式產生） ─────────────────────────────────────
  /** 水面法線貼圖：幾組整數波數的正弦波＋可平鋪的雜訊（無縫） */
  P.waterNormTex = function () {
    if (this._wNorm) return this._wNorm;
    var THREE = this.THREE, N = LOWQ(this) ? 128 : 256, r = rng(77), H = new Float32Array(N * N), waves = [];
    for (var i = 0; i < 9; i++) waves.push([Math.round(1 + r() * 6) * (r() < 0.5 ? -1 : 1), Math.round(1 + r() * 6), r() * 6.28, 0.4 + r() * 0.6]);
    var G = 16, gv = []; for (i = 0; i < G * G; i++) gv.push(r());
    var vn = function (x, y) { var x0 = Math.floor(x), y0 = Math.floor(y), tx = x - x0, ty = y - y0, a = function (i2, j2) { return gv[((j2 % G) + G) % G * G + ((i2 % G) + G) % G]; }; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty); return (a(x0, y0) * (1 - tx) + a(x0 + 1, y0) * tx) * (1 - ty) + (a(x0, y0 + 1) * (1 - tx) + a(x0 + 1, y0 + 1) * tx) * ty; };
    for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) { var u = x / N, v = y / N, h = 0;
      for (i = 0; i < waves.length; i++) h += Math.sin((waves[i][0] * u + waves[i][1] * v) * 6.2832 + waves[i][2]) * waves[i][3];
      h += (vn(u * G, v * G) - 0.5) * 2.2 + (vn(u * G * 2 + 3, v * G * 2 + 7) - 0.5) * 0.9; H[y * N + x] = h; }
    var c = document.createElement("canvas"); c.width = c.height = N; var g = c.getContext("2d"), im = g.createImageData(N, N), S = 2.2;
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) { var hx = H[y * N + (x + 1) % N] - H[y * N + (x + N - 1) % N], hy = H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x], nx = -hx * S / 2, ny = -hy * S / 2, l = Math.hypot(nx, ny, 1), q = (y * N + x) * 4;
      im.data[q] = (nx / l * 0.5 + 0.5) * 255; im.data[q + 1] = (ny / l * 0.5 + 0.5) * 255; im.data[q + 2] = (1 / l * 0.5 + 0.5) * 255; im.data[q + 3] = 255; }
    g.putImageData(im, 0, 0);
    var t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.LinearEncoding; t.anisotropy = 4;
    return (this._wNorm = t);
  };
  /** 瀑布水紋：縱向拉長的水流條紋＋一團團的起泡水塊（上下無縫） */
  P.fallStreakTex = function () {
    if (this._wStreak) return this._wStreak;
    var THREE = this.THREE, c = document.createElement("canvas"); c.width = 128; c.height = 512; var x = c.getContext("2d"), r = rng(91);
    x.fillStyle = "#000"; x.fillRect(0, 0, 128, 512); x.globalCompositeOperation = "lighter";
    for (var i = 0; i < 120; i++) { var sx = r() * 128, wd = 1 + r() * 5, L = 40 + r() * 280, sy = r() * 512, a = 0.08 + r() * 0.35;
      for (var wy = -1; wy <= 1; wy++) for (var wx = -1; wx <= 1; wx++) { var gr = x.createLinearGradient(0, sy - L + wy * 512, 0, sy + wy * 512); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.6, "rgba(255,255,255," + a + ")"); gr.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = gr; x.fillRect(sx + wx * 128, sy - L + wy * 512, wd, L); } }
    for (i = 0; i < 70; i++) { var bx = r() * 128, by = r() * 512, br = 4 + r() * 14, a2 = 0.1 + r() * 0.25;
      for (wy = -1; wy <= 1; wy++) for (wx = -1; wx <= 1; wx++) { var rg = x.createRadialGradient(bx + wx * 128, by + wy * 512, 0, bx + wx * 128, by + wy * 512, br); rg.addColorStop(0, "rgba(255,255,255," + a2 + ")"); rg.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = rg; x.save(); x.translate(bx + wx * 128, by + wy * 512); x.scale(0.6, 2.2); x.translate(-(bx + wx * 128), -(by + wy * 512)); x.beginPath(); x.arc(bx + wx * 128, by + wy * 512, br, 0, 6.29); x.fill(); x.restore(); } }
    var t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.LinearEncoding;
    return (this._wStreak = t);
  };
  /** 柔和圓點（水花、水霧粒子）與泡沫環 */
  P.softDotTex = function () {
    if (this._wDot) return this._wDot;
    var THREE = this.THREE, c = document.createElement("canvas"); c.width = c.height = 64; var x = c.getContext("2d"), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.4, "rgba(255,255,255,0.55)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    var t = new THREE.CanvasTexture(c); return (this._wDot = t);
  };
  P.foamTex = function () {
    if (this._wFoam) return this._wFoam;
    var THREE = this.THREE, N = 256, c = document.createElement("canvas"); c.width = c.height = N; var x = c.getContext("2d"), r = rng(13);
    x.fillStyle = "#000"; x.fillRect(0, 0, N, N); x.globalCompositeOperation = "lighter";
    for (var i = 0; i < 420; i++) { var px = r() * N, py = r() * N, rr = 1 + r() * 7, a = 0.15 + r() * 0.5;
      for (var wy = -1; wy <= 1; wy++) for (var wx = -1; wx <= 1; wx++) { var g = x.createRadialGradient(px + wx * N, py + wy * N, 0, px + wx * N, py + wy * N, rr); g.addColorStop(0, "rgba(255,255,255," + a + ")"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(px + wx * N - rr, py + wy * N - rr, rr * 2, rr * 2); } }
    var t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return (this._wFoam = t);
  };
  P.waterClock = function () {   // 所有寫實水共用一個時間（水流速度跟著效果設定的水流開關）
    if (this._wT) return this._wT;
    var U = { value: 0 }, self = this; this._wT = U;
    this.anims.push(function (t, dt) { var sp = self.waterSpeed == null ? 1 : self.waterSpeed; U.value += (dt || 0.016) * sp; });
    return U;
  };

  // ── 瀑布 ─────────────────────────────────────────────────
  /** 一層水幕的材質：L＝{ alpha, speed, scale, foam, dark }；land＝落到地面（最後 7% 才淡出，打進水面） */
  P.realFallMat = function (L, land) {
    var key = "rFall" + [L.alpha, L.speed, L.scale, L.foam, L.dark || 0, land ? 1 : 0].join("_"); if (this.mats[key]) return this.mats[key];
    var THREE = this.THREE, uT = this.waterClock(), tex = this.fallStreakTex();
    var U = { uL: { value: new THREE.Vector4(L.alpha, L.speed, L.scale, L.foam) }, uD: { value: L.dark || 0 }, uLand: { value: land ? 1 : 0 } };
    var m = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.32, metalness: 0, envMapIntensity: 0.55, emissive: this.lin("#2c3f48"), emissiveIntensity: 1 });
    m.defines = { USE_UV: "" };
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uT = uT; sh.uniforms.uTex = { value: tex }; sh.uniforms.uL = U.uL; sh.uniforms.uD = U.uD; sh.uniforms.uLand = U.uLand;
      sh.vertexShader = "attribute vec3 aF;\nvarying vec3 vF;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvF = aF;");
      sh.fragmentShader = "uniform float uT, uD, uLand;\nuniform vec4 uL;\nuniform sampler2D uTex;\nvarying vec3 vF;\n" + sh.fragmentShader.replace("#include <map_fragment>", [
        "float k = vF.y, u = vF.x, dm = vF.z, sp = uL.y * 0.55; vec2 q = vUv * vec2(uL.z, 1.0);",
        "float wob = sin(k * 9.0 - uT * 2.1 + u * 5.0) * 0.014 + sin(k * 21.0 - uT * 3.3) * 0.005;",
        "float A = texture2D(uTex, vec2(q.x + wob, q.y + uT * sp)).r;",
        "float B = texture2D(uTex, vec2(q.x * 0.47 + 0.31 - wob, q.y * 0.52 + uT * sp * 0.63)).r;",
        "float C = texture2D(uTex, vec2(q.x * 1.9 + 0.7, q.y * 1.6 + uT * sp * 1.45)).r;",
        "float d = A * 0.6 + B * 0.45 + C * 0.3;",
        "float ew = smoothstep(0.0, 0.3, k), edge = smoothstep(0.0, 0.03 + (0.07 + 0.15 * B) * ew, u) * smoothstep(1.0, 0.97 - (0.07 + 0.15 * A) * ew, u);",   // 瀑布口和河道同寬，往下才慢慢碎開
        "float aer = clamp(d * 1.25 - 0.3 + k * 0.5 + uL.w, 0.0, 1.0);",                                 // 越往下越白（起泡）
        "vec3 wat = vec3(0.36, 0.50, 0.55) * (1.0 - uD * 0.45);",
        "vec3 col = mix(wat, vec3(0.97, 0.99, 1.0), aer);",
        "col = mix(vec3(0.055, 0.15, 0.15) + d * 0.12, col, smoothstep(-0.1, 1.7, dm + (d - 0.4) * 1.3));", "float lip = smoothstep(-0.3, 0.1, dm) * (1.0 - smoothstep(0.3, 1.3, dm)) * smoothstep(0.3, 0.7, d);",   // 口上還是河水的顏色，翻下去才變白
                                                         // 島緣的白色水舌
        "col = mix(col, vec3(1.0), lip * 0.55);",
        "float top = smoothstep(-1.0, -0.25, dm), bot = uLand > 0.5 ? 1.0 - smoothstep(0.93, 1.0, k) : 1.0 - smoothstep(0.35, 0.97, k + (0.55 - d) * 0.22);",
        "float al = clamp((0.3 + 0.7 * smoothstep(0.12, 0.7, d) + max(k, 0.0) * 0.25 + 0.55 * (1.0 - smoothstep(0.0, 1.6, dm))) * edge * top * bot * uL.x + lip * edge * 0.3, 0.0, 1.0);",
        "diffuseColor.rgb *= col; diffuseColor.a = al;"].join("\n"))
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= (0.35 + 0.65 * diffuseColor.rgb);");
    };
    m.customProgramCacheKey = function () { return "mfRealFall3"; };
    return (this.mats[key] = m);
  };
  /** 多層水幕：由 waterfall(..., { real: true }) 呼叫。zOut＝每一列往外的距離（垂直落下的形狀）；land＝水面高度（落到地面時） */
  P.realFallLayers = function (x, y, z, ang, wd, len, zOut, N, land, hug, splashK) {   // splashK：落水處水花的規模（選填）
    var THREE = this.THREE, self = this, W4 = Math.max(1, wd / 4), lq = LOWQ(this);
    var LAY = [
      { w: 1.0, c: 0, dz: 0, Lk: 1, sp: 0.14, L: { alpha: 1.0, speed: 1.0, scale: 1.0, foam: 0 } },          // 水芯
      { w: 1.14, c: 0, dz: 0.5, Lk: 0.995, sp: 0.2, L: { alpha: 0.42, speed: 1.35, scale: 0.7, foam: 0.12 } }, // 外層薄水幕
      { w: 0.82, c: 0, dz: -0.4, Lk: 1, sp: 0.1, L: { alpha: 0.55, speed: 0.8, scale: 1.3, foam: -0.22, dark: 1 } },   // 後層暗水
      { w: 0.1, c: -0.56, dz: 0.2, Lk: 0.86, sp: 0.35, L: { alpha: 0.8, speed: 1.15, scale: 0.5, foam: 0.1 } },  // 兩側細水柱
      { w: 0.08, c: 0.6, dz: 0.1, Lk: 0.72, sp: 0.4, L: { alpha: 0.75, speed: 1.25, scale: 0.5, foam: 0.1 } }
    ];
    if (lq) LAY = LAY.slice(0, 2);
    LAY.forEach(function (ly, li) {
      var sw = wd * ly.w, sL = len * ly.Lk, NC = lq ? 3 : 6, NR = N + 3, g = new THREE.PlaneGeometry(sw, sL, NC, NR), p = g.attributes.position, uvA = g.attributes.uv, aF = new Float32Array(p.count * 3), ku = Math.max(1, sw / 6), kv = Math.max(1, sL / 24), LD = 1.5, D1 = Math.min(1.8, len / N);
      for (var i = 0; i < p.count; i++) {   // 前 3 列是平的（蓋在河面上），之後才翻下去：河水和瀑布連成一片
        var row = Math.floor(i / (NC + 1)), u = p.getX(i) / sw + 0.5, lead = row < 3, k = lead ? 0 : Math.pow((row - 2) / (NR - 2), len > 40 ? 2 : 1.45), kn = k * N * sL / len, k0 = Math.min(N - 1, Math.floor(kn)), kf = kn - k0;
        var zr = lead ? -LD * (1 - row / 3) : zOut ? (k0 === 0 ? zOut[1] * Math.sqrt(Math.min(1, k * sL / D1)) : zOut[k0] + (zOut[k0 + 1] - zOut[k0]) * kf) : Math.pow(k, 2.2) * 1.8 * W4, dn = Math.min(1, k * 6);
        p.setX(i, p.getX(i) * (1 + ly.sp * k) + ly.c * wd); p.setY(i, lead ? 0.02 + li * 0.004 : -k * sL);
        p.setZ(i, zr + ly.dz * dn + (Math.sin(u * 5.1 + k * 4 + li) + Math.sin(u * 11.7 - k * 7 + li * 2)) * 0.09 * W4 * dn);
        uvA.setXY(i, u * ku + li * 0.37, (1 - k + 0.42 * k * k) * kv + (lead ? (3 - row) * 0.02 * kv : 0)); aF[i * 3] = u; aF[i * 3 + 1] = Math.max(0, k); aF[i * 3 + 2] = lead ? -(1 - row / 3) : k * sL;
      }
      g.setAttribute("aF", new THREE.BufferAttribute(aF, 3)); g.computeVertexNormals();
      var m = new THREE.Mesh(g, self.realFallMat(ly.L, land != null)); m.position.set(x, y, z); m.rotation.y = Math.PI / 2 - ang; m.renderOrder = 2 + (li === 1 ? 1 : 0); self.live.add(m);
    });
    // 後方岩壁的濕潤水痕（深色、反光）
    if (hug && zOut) {
      var R0 = Math.hypot(x - hug.cx, z - hug.cz), ww = wd * 1.3, rows = [], g2 = new THREE.PlaneGeometry(ww, len, 1, N), p2 = g2.attributes.position;
      for (var j = 0; j <= N; j++) { var rv = hug.f(y - len * j / N); rows.push(rv == null ? null : rv - R0 + 0.1); }
      var lastR = 0; rows.forEach(function (v, i9) { if (v != null) lastR = i9; }); var wl = lastR / N;   // 只畫到還有岩壁的高度
      for (var i2 = 0; i2 < p2.count; i2++) { var k2 = Math.min(1, 1.8 / len) + (1 - (p2.getY(i2) / len + 0.5)) * Math.max(0, wl - 1.8 / len), row = Math.round(k2 * N), zz = rows[row]; if (zz == null) zz = (rows.filter(function (v) { return v != null; })[0] || 0);
        p2.setY(i2, -k2 * len); p2.setX(i2, p2.getX(i2) * (1 + 0.1 * k2)); p2.setZ(i2, Math.min(zz, zOut[row] - 0.3)); }
      g2.computeVertexNormals();
      var wet = this.mats.wetRock || (this.mats.wetRock = (function () {
        var c = document.createElement("canvas"); c.width = 64; c.height = 256; var x2 = c.getContext("2d"), r = rng(3);
        for (var yy = 0; yy < 256; yy++) for (var xx = 0; xx < 64; xx++) { var e = Math.min(xx, 63 - xx) / 32, a = Math.max(0, Math.min(1, e * 2.2 - 0.25 + (r() - 0.5) * 0.4)) * (yy < 6 ? yy / 6 : 1) * Math.min(1, (255 - yy) / 90); x2.fillStyle = "rgba(255,255,255," + a.toFixed(3) + ")"; x2.fillRect(xx, yy, 1, 1); }
        var am = new THREE.CanvasTexture(c);
        return new THREE.MeshStandardMaterial({ color: self.lin("#1d2a22"), roughness: 0.12, metalness: 0, envMapIntensity: 1.1, transparent: true, opacity: 0.72, alphaMap: am, depthWrite: false, side: THREE.DoubleSide });
      })());
      var wm = new THREE.Mesh(g2, wet); wm.position.set(x, y, z); wm.rotation.y = Math.PI / 2 - ang; wm.renderOrder = 1; this.live.add(wm);
    }
    if (len > 1.5 && this.fallRocks) this.fallRocks(x, y, z, ang, wd, len, land, zOut, hug);
    if (land != null && zOut) this.fallSplash(x + Math.cos(ang) * zOut[N], land, z + Math.sin(ang) * zOut[N], ang, wd, splashK);
  };

  /** 圓滑一點的石塊（三種形狀） */
  P.boulders = function () {
    var THREE = this.THREE, self = this;
    return [0, 1, 2].map(function (q) { return self.geo("boulder" + q, function () {
      var g = new THREE.IcosahedronGeometry(1, 1), h = {}, rr = rng(q * 17 + 3), p; if (g.index) g = g.toNonIndexed(); p = g.attributes.position;
      for (var i = 0; i < p.count; i++) { var key = p.getX(i).toFixed(2) + "," + p.getY(i).toFixed(2) + "," + p.getZ(i).toFixed(2), s = h[key] || (h[key] = 0.78 + rr() * 0.4); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s); }
      g.computeVertexNormals(); return g; }); });
  };
  /** 瀑布旁的岩石：口上兩側把水夾住、岩壁上沿著水流兩側凸出、落水處圍一圈（水從石縫間流出來，不會像貼在岩壁上的一片布） */
  P.fallRocks = function (x, y, z, ang, wd, len, land, zOut, hug) {
    var THREE = this.THREE, self = this, r = rng(((x * 13 + z * 7) | 0) + 71), lq = LOWQ(this), ca = Math.cos(ang), sa = Math.sin(ang), K = Math.max(0.75, Math.min(1.5, wd / 6)), N = zOut ? zOut.length - 1 : 0, mat = this.triRock ? this.triRock({ moss: 0.35 }) : "rockDark";
    var geo = this.boulders();
    var put = function (out, side, yy, s, fl) { s *= 0.72 + r() * 0.6; self.rockPut(geo[Math.floor(r() * 3)], mat, x + ca * out - sa * side, yy, z + sa * out + ca * side, r() * 6.28, s * (0.9 + r() * 0.5), s * (fl || 0.8), s * (0.85 + r() * 0.35), { cast: false }, (r() - 0.5) * 0.9, (r() - 0.5) * 0.9); };
    [-1, 1].forEach(function (sd) {
      put(-0.1, sd * (wd / 2 + 0.75 * K), y - 0.25, 1.15 * K); put(-1.7, sd * (wd / 2 + 1.0 * K), y - 0.15, 0.8 * K, 0.65); put(0.55, sd * (wd / 2 + 0.35 * K), y - 1.25 * K, 1.0 * K, 1);
      if (lq) return; put(0.12, sd * wd * (0.2 + r() * 0.12), y - 0.42, 0.42 * K, 0.7);
      if (hug) { var R0 = Math.hypot(x - hug.cx, z - hug.cz), step = 2.6 * K; for (var dn = 2.6; dn < Math.min(len - 1, 26); dn += step * (0.8 + r() * 0.5)) { var rv = hug.f(y - dn); if (rv == null) break; put(rv - R0 + 0.1, sd * (wd / 2 * (1 + 0.1 * dn / len) + 0.35 + r() * 0.7), y - dn, (0.9 + r() * 0.7) * K, 1.1); } }
      else for (var d2 = 1.4; d2 < len; d2 += 1.7) put(0.5 + d2 / len * 1.4, sd * (wd / 2 + 0.3 + r() * 0.5), y - d2, (0.75 + r() * 0.45) * K, 0.9);
    });
    if (land != null) { var z1 = zOut ? zOut[N] : 1.5; for (var q = 0; q < (lq ? 4 : 9); q++) { var sd2 = q % 2 ? 1 : -1; put(z1 - 1.8 + r() * 2.6, sd2 * (wd / 2 + 0.5 + r() * 1.3), land + 0.05, (0.55 + r() * 0.6) * K, 0.7); } if (!lq) for (q = 0; q < 3; q++) put(z1 - 1.6, (r() - 0.5) * wd * 0.8, land - 0.05, (0.45 + r() * 0.35) * K, 0.7); }
  };

  // ── 落水處：泡沫環、漣漪、水花、水霧 ─────────────────────────────
  P.fallSplash = function (x, y, z, ang, wd, k) {   // k：規模（選填，小瀑布用 0.2～0.4；預設 1）
    k = k || 1;
    var THREE = this.THREE, self = this, uT = this.waterClock(), lq = LOWQ(this), dot = this.softDotTex(), foam = this.foamTex();
    // 全部瀑布的泡沫斑共用一種材質；泡沫環、水花、水霧收集起來，建圖最後各合成一次繪製（原本每座瀑布 5 次）
    if (!this._foamM) {
      var fm = this._foamM = new THREE.MeshBasicMaterial({ map: foam, color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, fog: true });
      fm.onBeforeCompile = function (sh) { sh.uniforms.uT = uT; sh.fragmentShader = "uniform float uT;\n" + sh.fragmentShader.replace("#include <map_fragment>", [
        "vec2 cq = vUv - 0.5; float rr = length(cq * vec2(1.0, 1.6)) * 2.0;",
        "float f1 = texture2D(map, vUv * 3.0 + vec2(uT * 0.05, uT * 0.11)).r, f2 = texture2D(map, vUv * 5.0 - vec2(uT * 0.08, uT * 0.03)).r;",
        "float fo = clamp((f1 + f2) * 0.9 - rr * 0.9, 0.0, 1.0);",
        "diffuseColor = vec4(vec3(0.95), fo * opacity);"].join("\n")); };
    }
    var patch = new THREE.Mesh(new THREE.PlaneGeometry(wd * 1.7, wd * 1.7), this._foamM); patch.rotation.x = -Math.PI / 2; patch.rotation.z = -ang; patch.position.set(x, y + 0.05, z); patch.renderOrder = 3; this.live.add(patch);
    var Q = this._falls; if (!Q) { Q = this._falls = []; if (!this.stats) (this.lateJobs || (this.lateJobs = [])).push(function () { self.fallPool(); }); }
    Q.push({ x: x, y: y, z: z, ang: ang, wd: wd, k: k }); if (this.stats) this.fallPool();      // stats 有值＝已經建完圖
    this.waterSound({ x: x, y: y, z: z, r: Math.min(55, wd * 2.5 + 22) * Math.sqrt(k), vol: 0.9 * Math.sqrt(k), hi: 1 });
  };

  /** 把收集到的瀑布水花做成：泡沫環 2～3 個、水花 1 個、水霧 1 個（不管有幾座瀑布） */
  P.fallPool = function () {
    var THREE = this.THREE, self = this, F = this._falls, uT = this.waterClock(), lq = LOWQ(this), dot = this.softDotTex(), foam = this.foamTex(), NR = lq ? 2 : 3, rings = [], i; this._falls = null; if (!F || !F.length) return;
    var join = function (list, n) { var a = new Float32Array(list.length * n); list.forEach(function (v, q) { a.set(v, q * n); }); return new THREE.BufferAttribute(a, n); };
    for (i = 0; i < NR; i++) (function (i) {
      var src = new THREE.RingGeometry(0.82, 1, 48), sp = src.attributes.position, su = src.attributes.uv, P0 = [], C0 = [], U = [], N = [], ix = [], uK = { value: 1 };
      F.forEach(function (f) { var b = P0.length; for (var q = 0; q < sp.count; q++) { P0.push([sp.getX(q) * f.wd, 0, -sp.getY(q) * f.wd]); C0.push([f.x, f.y + 0.04 + i * 0.005, f.z]); U.push([su.getX(q), su.getY(q)]); N.push([0, 1, 0]); } for (q = 0; q < src.index.count; q++) ix.push(src.index.getX(q) + b); });
      var g = new THREE.BufferGeometry(); g.setAttribute("position", join(P0, 3)); g.setAttribute("aC", join(C0, 3)); g.setAttribute("uv", join(U, 2)); g.setAttribute("normal", join(N, 3)); g.setIndex(ix);
      var m = new THREE.MeshBasicMaterial({ alphaMap: foam, color: 0xffffff, transparent: true, depthWrite: false, fog: true });
      m.onBeforeCompile = function (sh) { sh.uniforms.uK = uK; sh.vertexShader = "uniform float uK; attribute vec3 aC;\n" + sh.vertexShader.replace("#include <begin_vertex>", "vec3 transformed = aC + position * uK;"); };
      var o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 3; o.raycast = function () {}; self.live.add(o); rings.push({ m: m, k: uK });
    })(i);
    // 水花（往上噴、受重力落下）與水霧（慢慢翻湧上升）：粒子在顯示卡上算位置。aO＝落水處與方向、aS＝規模
    var mk = function (kind) {
      var pos = [], sd = [], O = [], sc = [];
      F.forEach(function (f) {
        var n = kind === 0 ? Math.max(12, Math.round((lq ? 60 : 480) * f.k)) : Math.max(3, Math.round((lq ? 8 : 30) * f.k)), r = rng(kind === 0 ? 5 : 9);
        for (var q = 0; q < n; q++) { pos.push([(r() - 0.5) * f.wd, 0, (r() - 0.5) * f.wd * 0.35]); sd.push([r(), r(), r(), r()]); O.push([f.x, f.y, f.z, Math.PI / 2 - f.ang]); sc.push([Math.max(1, f.wd / 6) * f.k]); }
      });
      var g = new THREE.BufferGeometry(); g.setAttribute("position", join(pos, 3)); g.setAttribute("aSd", join(sd, 4)); g.setAttribute("aO", join(O, 4)); g.setAttribute("aS", join(sc, 1));
      var m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true,
        uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uT: { value: 0 }, uTex: { value: dot }, uPx: { value: 1 } }]),
        vertexShader: ["uniform float uT, uPx; attribute vec4 aSd, aO; attribute float aS; varying float vA;", "#include <fog_pars_vertex>", "void main(){",
          kind === 0 ? "float life = fract(uT * (0.55 + aSd.x * 0.5) + aSd.y); vec3 p = position; p.x += (aSd.z - 0.5) * 3.0 * life * aS; p.z += (0.6 + aSd.w * 1.6) * life * aS; p.y += (4.5 + aSd.w * 4.0) * life * aS - 9.0 * life * life * aS; vA = (1.0 - life) * smoothstep(0.0, 0.08, life) * 0.38; float sz = (0.06 + aSd.x * 0.16) * aS;"
                     : "float life = fract(uT * (0.07 + aSd.x * 0.05) + aSd.y); vec3 p = position; p.x += (aSd.z - 0.5) * 6.0 * life * aS; p.z += (1.0 + aSd.w * 3.0) * life * aS; p.y += (0.6 + life * (3.5 + aSd.w * 3.5)) * aS; vA = sin(3.1416 * life) * 0.2 * smoothstep(0.0, 1.0 * aS, p.y); float sz = (2.8 + aSd.x * 3.6 + life * 3.5) * aS;",
          "float cy = cos(aO.w), sy = sin(aO.w); p = vec3(p.x * cy + p.z * sy, p.y, p.z * cy - p.x * sy) + aO.xyz;",
          "vec4 mvPosition = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition; gl_PointSize = sz * uPx / max(1.0, -mvPosition.z);", "#include <fog_vertex>", "}"].join("\n"),
        fragmentShader: ["uniform sampler2D uTex; varying float vA;", "#include <fog_pars_fragment>", "void main(){ float a = texture2D(uTex, gl_PointCoord).a; gl_FragColor = vec4(vec3(0.96, 0.98, 1.0), a * vA);", "#include <fog_fragment>", "}"].join("\n") });
      m.extensions = {}; var pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 4; pts.raycast = function () {}; self.live.add(pts); return m;
    };
    var spray = mk(0), mist = mk(1);
    this.anims.push(function () {
      var t = uT.value, px = (self.renderer ? self.renderer.getPixelRatio() : 1) * (self.vh || innerHeight) * 0.8;
      spray.uniforms.uT.value = t; mist.uniforms.uT.value = t; spray.uniforms.uPx.value = px; mist.uniforms.uPx.value = px;
      rings.forEach(function (r, q) { var f = (t * 0.32 + q / rings.length) % 1; r.k.value = 0.45 + f * 1.25; r.m.opacity = (1 - f) * 0.55 * Math.min(1, f * 6); });
    });
  };

  // ── 河道：草地往下挖、寫實水面 ───────────────────────────────────
  /** 河道形狀：carve＝[{ pts:[[x,z],…]（公尺，用 splineLine 取樣過）, w0, w1（水面寬，起點→終點）, d（水深）, lip（終點是瀑布口）, taper0, taper1 }, { pond:[x, z, r], d }, { poly, d }]
   *  回傳 field(x,z)＝{ e：到水邊的距離（負＝在水裡）, d：水深 }；不同河段、池塘之間平滑相接（河口自然張開，不會有尖角）。
   *  field.flow(x,z)＝{ fx, fz：流速（公尺／秒）, foam }；池塘的水由入水口往出水口流。inflow＝瀑布落進池塘的位置 */
  P.carveField = function (carve, inflow) {
    var R = [], B = [], MK = 3;                                                      // R：河段；B：池塘（圓形、不規則）
    carve.forEach(function (cv) {
      if (cv.poly || cv.pond) { var q = cv.poly ? { p: cv.poly, d: cv.d } : { c: cv.pond, d: cv.d }, bb = cv.poly ? [1e9, 1e9, -1e9, -1e9] : [cv.pond[0] - cv.pond[2], cv.pond[1] - cv.pond[2], cv.pond[0] + cv.pond[2], cv.pond[1] + cv.pond[2]];
        if (cv.poly) cv.poly.forEach(function (p) { bb[0] = Math.min(bb[0], p[0]); bb[1] = Math.min(bb[1], p[1]); bb[2] = Math.max(bb[2], p[0]); bb[3] = Math.max(bb[3], p[1]); }); q.b = bb; q.io = []; B.push(q); return; }
      var L = 0, acc = [0], b2 = [1e9, 1e9, -1e9, -1e9]; cv.pts.forEach(function (p, i) { if (i) { L += Math.hypot(p[0] - cv.pts[i - 1][0], p[1] - cv.pts[i - 1][1]); acc.push(L); } b2[0] = Math.min(b2[0], p[0]); b2[1] = Math.min(b2[1], p[1]); b2[2] = Math.max(b2[2], p[0]); b2[3] = Math.max(b2[3], p[1]); });
      R.push({ p: cv.pts, acc: acc, L: L, w0: cv.w0 == null ? cv.w : cv.w0, w1: cv.w1 == null ? (cv.w0 == null ? cv.w : cv.w0) : cv.w1, d: cv.d, tp0: cv.taper0 || 0, tp1: cv.taper1 || 0, lip: !!cv.lip || cv.lip === 0, la: typeof cv.lip === "number" ? cv.lip : null, b: b2 });
    });
    var far = function (b, x, z) { return x < b[0] - 16 || z < b[1] - 16 || x > b[2] + 16 || z > b[3] + 16; };
    var eB = function (q, x, z) { return q.p ? polyE(q.p, x, z) : Math.hypot(x - q.c[0], z - q.c[1]) - q.c[2]; };
    var eR = function (s, x, z) {                                                    // 到一條河的距離、位置比例、流向
      var be = 1e9, bt = 0, bi = 0; for (var i = 0; i < s.p.length - 1; i++) { var ax = s.p[i][0], az = s.p[i][1], bx = s.p[i + 1][0] - ax, bz = s.p[i + 1][1] - az, L2 = bx * bx + bz * bz, t = L2 ? Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / L2)) : 0, tt = (s.acc[i] + (s.acc[i + 1] - s.acc[i]) * t) / s.L, dd = Math.hypot(x - ax - bx * t, z - az - bz * t) - (s.w0 + (s.w1 - s.w0) * tt) / 2; if (dd < be) { be = dd; bt = tt; bi = i; } }
      return { e: be, t: bt, i: bi };
    };
    // 池塘的入水口（＋）與出水口（－）
    B.forEach(function (q) {
      R.forEach(function (s) { var a = s.p[0], b = s.p[s.p.length - 1]; if (eB(q, a[0], a[1]) < 3) q.io.push([a[0], a[1], -s.w0]); if (!s.lip && eB(q, b[0], b[1]) < 3) q.io.push([b[0], b[1], s.w1]); });
      (inflow || []).forEach(function (p) { if (eB(q, p[0], p[1]) < 4) q.io.push([p[0], p[1], 6]); }); if (q.c && !q.io.some(function (v) { return v[2] > 0; })) q.io.push([q.c[0], q.c[1], 5]);
    });
    var field = function (x, z) {
      var e = 1e9, d = 0, mix = function (ei, di) { if (e > 1e8) { e = ei; d = di; return; } var t = Math.max(0, Math.min(1, 0.5 + 0.5 * (ei - e) / MK)); var td = Math.max(0, Math.min(1, 0.5 + 0.5 * (ei - e) / 9)); d = di + (d - di) * td; e = ei + (e - ei) * t - MK * t * (1 - t); };
      R.forEach(function (s) { if (far(s.b, x, z)) return; var q = eR(s, x, z), k = 1; if (s.tp0 && q.t < s.tp0) k = q.t / s.tp0; if (s.tp1 && q.t > 1 - s.tp1) k = Math.min(k, (1 - q.t) / s.tp1); mix(q.e, s.d * k * k * (3 - 2 * k)); });
      B.forEach(function (q) { if (!far(q.b, x, z)) mix(eB(q, x, z), q.d); });
      return { e: e, d: d };
    };
    field.flow = function (x, z) {
      var L = [], em = 1e9, fx = 0, fz = 0, fo = 0, W = 0;
      R.forEach(function (s) { if (far(s.b, x, z)) return; var q = eR(s, x, z), a = s.p[Math.max(0, q.i - 1)], b = s.p[Math.min(s.p.length - 1, q.i + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, k = s.lip ? Math.max(0, 1 - (1 - q.t) * s.L / 7) : 0, v = 1.15 * (1 + k * 1.3); L.push([q.e, (b[0] - a[0]) / l * v, (b[1] - a[1]) / l * v, k * 0.55]); em = Math.min(em, q.e); });
      B.forEach(function (q) { if (far(q.b, x, z)) return; var e = eB(q, x, z), vx = 0, vz = 0; q.io.forEach(function (p) { var dx = x - p[0], dz = z - p[1], g = p[2] * 0.75 / (dx * dx + dz * dz + 20); vx += dx * g; vz += dz * g; });
        var sp = Math.hypot(vx, vz), kk = sp > 0.9 ? 0.9 / sp : 1; vx = vx * kk + 0.05; vz = vz * kk + 0.03;
        if (e > -5) { var gx = eB(q, x + 0.4, z) - e, gz = eB(q, x, z + 0.4) - e, gl = Math.hypot(gx, gz) || 1, nd = (vx * gx + vz * gz) / gl * Math.max(0, Math.min(1, 1 + e / 5)); vx -= gx / gl * nd; vz -= gz / gl * nd; }   // 靠岸時沿著岸流
        L.push([e, vx, vz, 0]); em = Math.min(em, e); });
      L.forEach(function (v) { var w = Math.max(0, 1 - (v[0] - em) / 4); w *= w; fx += v[1] * w; fz += v[2] * w; fo += v[3] * w; W += w; });
      return W ? { fx: fx / W, fz: fz / W, foam: fo / W } : { fx: 0, fz: 0, foam: 0 };
    };
    field.lips = R.filter(function (s) { return s.lip; }).map(function (s) { var n = s.p.length, a = s.p[Math.max(0, n - 3)], b = s.p[n - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; if (s.la != null) return { x: b[0], z: b[1], tx: Math.cos(s.la), tz: Math.sin(s.la), w: s.w1 }; return { x: b[0], z: b[1], tx: (b[0] - a[0]) / l, tz: (b[1] - a[1]) / l, w: s.w1 }; });
    field.box = R.concat(B).reduce(function (m, q) { var g = q.p && q.acc ? Math.max(q.w0, q.w1) / 2 : 0; return [Math.min(m[0], q.b[0] - g), Math.min(m[1], q.b[1] - g), Math.max(m[2], q.b[2] + g), Math.max(m[3], q.b[3] + g)]; }, [1e9, 1e9, -1e9, -1e9]);
    return field;
  };
  /** 控制點 → 平滑曲線上等距的點（草地挖的河道、水面、阻擋都用同一條線，才不會錯開） */
  P.splineLine = function (pts, step) {
    var THREE = this.THREE, cv = new THREE.CatmullRomCurve3(pts.map(function (q) { return new THREE.Vector3(q[0], 0, q[1]); }), false, "centripetal"), n = Math.max(4, Math.ceil(cv.getLength() / (step || 3)));
    return cv.getSpacedPoints(n).map(function (v) { return [v.x, v.z]; });
  };
  /** 到多邊形邊緣的距離（負＝在裡面） */
  function polyE(p, x, z) {
    var m = 1e9, ins = false;
    for (var i = 0, j = p.length - 1; i < p.length; j = i++) {
      var ax = p[j][0], az = p[j][1], bx = p[i][0] - ax, bz = p[i][1] - az, L2 = bx * bx + bz * bz, t = L2 ? Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / L2)) : 0;
      m = Math.min(m, Math.hypot(x - ax - bx * t, z - az - bz * t));
      if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) ins = !ins;
    }
    return ins ? -m : m;
  }
  P.polyEdge = polyE;
  /** 不規則湖形：控制點 → 平滑的封閉曲線（約每 3 公尺一點） */
  P.smoothPoly = function (pts) {
    var THREE = this.THREE, cv = new THREE.CatmullRomCurve3(pts.map(function (q) { return new THREE.Vector3(q[0], 0, q[1]); }), true, "centripetal"), n = Math.max(12, Math.round(cv.getLength() / 3)), out = cv.getSpacedPoints(n);
    out.pop(); return out.map(function (v) { return [v.x, v.z]; });
  };
  /** 同一高度的河道＋池塘畫成「一整片」水面（沒有接縫），每一點記錄水深、流向、流速。
   *  field＝carveField 的結果；y＝水面高度（數字或 function(x,z)）；depth(x,z)＝水深（公尺，負＝岸上） */
  P.realSheet = function (field, y, depth) {
    var THREE = this.THREE, cs = LOWQ(this) ? 2.2 : 1.4, b = field.box, x0 = b[0] - 4, z0 = b[1] - 4, nx = Math.ceil((b[2] + 4 - x0) / cs) + 1, nz = Math.ceil((b[3] + 4 - z0) / cs) + 1, id = new Int32Array(nx * nz).fill(-1), pos = [], aq = [], idx = [], i, j;
    for (j = 0; j < nz; j++) for (i = 0; i < nx; i++) {
      var x = x0 + i * cs, z = z0 + j * cs, e = field(x, z).e, out = false; if (e > 1.5 + cs * 1.5) continue;
      field.lips.forEach(function (l) { var p = (x - l.x) * l.tx + (z - l.z) * l.tz, u = Math.abs(-(x - l.x) * l.tz + (z - l.z) * l.tx); if (p <= 0 || p > l.w + 6 || u > l.w / 2 + 5) return; if (p < cs * 1.5) { x -= l.tx * p; z -= l.tz * p; } else out = true; });   // 瀑布口：水面剛好切在口上
      if (out) continue; var f = field.flow(x, z); id[j * nx + i] = pos.length / 3; pos.push(x, typeof y === "function" ? y(x, z) : y, z); aq.push(depth(x, z), f.fx, f.fz, f.foam);
    }
    for (j = 0; j < nz - 1; j++) for (i = 0; i < nx - 1; i++) { var A = id[j * nx + i], C = id[j * nx + i + 1], D = id[(j + 1) * nx + i], E = id[(j + 1) * nx + i + 1]; if (A < 0 || C < 0 || D < 0 || E < 0) continue; if (Math.max(aq[A * 4], aq[C * 4], aq[D * 4], aq[E * 4]) > -0.02) idx.push(A, D, C, C, D, E); }
    return this.waterMesh(pos, aq, idx);
  };
  /** 不規則池塘：不能走進水裡（從上方跨過的橋不擋） */
  P.lakeBlock = function (poly, base, top) {
    var cs = 2, b = [1e9, 1e9, -1e9, -1e9]; poly.forEach(function (p) { b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); });
    var x0 = b[0] - 4, z0 = b[1] - 4, n = Math.ceil(Math.max(b[2] + 4 - x0, b[3] + 4 - z0) / cs) + 1, half = n * cs / 2, bits = new Uint8Array(Math.ceil(n * n / 8));
    for (var j = 0; j < n; j++) for (var i = 0; i < n; i++) if (polyE(poly, x0 + (i + 0.5) * cs, z0 + (j + 0.5) * cs) < 1.0) { var q = j * n + i; bits[q >> 3] |= 1 << (q & 7); }
    this.phys.addGridObstacle({ x: x0 + half, z: z0 + half, rot: 0, n: n, cell: cs, half: half, bits: bits, base: base, top: top, tag: "lake" });
  };
  P.waterMesh = function (pos, aq, idx) {
    var THREE = this.THREE, g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aQ", new THREE.Float32BufferAttribute(aq, 4)); g.setIndex(idx); g.computeVertexNormals();
    var m = new THREE.Mesh(g, this.realWaterMat()); m.renderOrder = 1; this.live.add(m); return m;
  };
  /** 河道兩岸的地面下降量（公尺，負值）與濕度：岸寬 2.2 m，水邊下降約 0.85×水深，水裡再往下到河床 */
  P.carveDepthFn = function (field) {
    var BW = 2.2;
    return function (x, z) { var f = field(x, z); if (f.d <= 0.01 || f.e >= BW) return { y: 0, wet: 0, e: f.e };
      if (f.e >= 0) { var q = 1 - f.e / BW; return { y: -f.d * 0.85 * Math.pow(q, 1.6), wet: Math.pow(q, 1.3), e: f.e }; }
      return { y: -f.d * 0.85 - Math.min(1, -f.e / 1.5) * f.d * 0.6, wet: 1, e: f.e }; };
  };
  /** 挖了河道的草地：方格網（大小約 1.2 m，手機 1.8 m），河道兩岸往下斜、靠水的地方變成濕泥土色 */
  P.carvedLawn = function (X, Z, R, h, field, mat) {
    var THREE = this.THREE, cs = LOWQ(this) ? 1.8 : 1.2, n = Math.ceil(R * 2 / cs) + 1, half = n * cs / 2, BW = 2.2;
    var pos = [], col = [], uv = [], idx = [], vid = new Int32Array((n + 1) * (n + 1)).fill(-1);
    var depthAt = this.carveDepthFn(field);
    for (var j = 0; j <= n; j++) for (var i = 0; i <= n; i++) {
      var lx = -half + i * cs, lz = -half + j * cs, rr = Math.hypot(lx, lz); if (rr > R + cs * 1.5) continue;
      if (rr > R) { lx *= R / rr; lz *= R / rr; }
      var D = depthAt(X + lx, Z + lz); vid[j * (n + 1) + i] = pos.length / 3;
      pos.push(lx, D.y, lz); var g = 1 - D.wet * 0.62; col.push(g, g * (1 - D.wet * 0.12), g * (1 - D.wet * 0.25)); uv.push((lx / R + 1) / 2, (-lz / R + 1) / 2);
    }
    for (j = 0; j < n; j++) for (i = 0; i < n; i++) { var a = vid[j * (n + 1) + i], b = vid[j * (n + 1) + i + 1], c = vid[(j + 1) * (n + 1) + i], d = vid[(j + 1) * (n + 1) + i + 1]; if (a < 0 || b < 0 || c < 0 || d < 0) continue; idx.push(a, c, b, b, c, d); }
    var gg = new THREE.BufferGeometry(); gg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); gg.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); gg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); gg.setIndex(idx); gg.computeVertexNormals();
    var m = mat.userData.noEnhance ? mat : this.mats.carvedLawn || (this.mats.carvedLawn = (function () { var mm = mat.clone(); mm.vertexColors = true; return mm; })());
    var mesh = new THREE.Mesh(gg, m); mesh.position.set(X, h - 0.02, Z); mesh.receiveShadow = true; this.live.add(mesh);
    return depthAt;
  };
  /** 寫實水面材質：aQ＝(水深, 流速 x, 流速 z, 泡沫量)。
   *  流動：水紋沿每一點的流向推送，兩組交替淡入淡出（流向會轉彎也不會拉扯變形）；貼圖用世界座標，不同段的水紋在交界處自動對上。
   *  淺處透出河床、深處偏暗；岸邊有細碎的白沫；流得快的地方泡沫拉成長條 */
  P.realWaterMat = function () {
    if (this.mats.rWaterF) return this.mats.rWaterF;
    var THREE = this.THREE, uT = this.waterClock(), lq = LOWQ(this), foam = this.foamTex(), nm = this.waterNormTex();
    var m = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.09, metalness: 0, envMapIntensity: 2.0 });
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uT = uT; sh.uniforms.uFoam = { value: foam }; sh.uniforms.uNm = { value: nm };
      sh.vertexShader = "attribute vec4 aQ;\nvarying vec4 vQ;\nvarying vec3 vWq;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvQ = aQ; vWq = (modelMatrix * vec4(position, 1.0)).xyz;");
      sh.fragmentShader = [(lq ? "#define MF_LQ" : ""), "uniform float uT;", "uniform sampler2D uFoam, uNm;", "varying vec4 vQ;", "varying vec3 vWq;", "vec2 wNn;", "float wSt;",
        "vec2 nAt(vec2 p) { return texture2D(uNm, p).xy * 2.0 - 1.0; }",
        "float fAt(vec2 p, vec2 d) {", "#ifdef MF_LQ", " return texture2D(uFoam, p * 0.17).r * 1.3;", "#else", " return (texture2D(uFoam, p * 0.17).r + texture2D(uFoam, (p + d * 0.28) * 0.17).r + texture2D(uFoam, (p - d * 0.28) * 0.17).r) * 0.5 + texture2D(uFoam, (p + d * 0.1) * 0.43).r * 0.35;", "#endif", "}"].join("\n") + "\n" + sh.fragmentShader
        .replace("#include <map_fragment>", [
          "vec2 P = vWq.xz, F = vQ.yz; float sp = length(F), dep = max(0.0, vQ.x), T = 2.4;",
          "float dist = length(cameraPosition - vWq), jt = 0.22 * sin(P.x * 0.09 + 1.5 * sin(P.y * 0.07));",
          "float a0 = fract(uT / T + jt), a1 = fract(uT / T + jt + 0.5), wb = abs(1.0 - 2.0 * a0);",
          "vec2 D0 = F * (a0 - 0.5) * T, D1 = F * (a1 - 0.5) * T + vec2(3.7, 1.9);",
          "vec2 dr = vec2(uT * 0.035, uT * 0.022);",
          "vec2 n0 = nAt((P - D0) * 0.19) + nAt((P - D0 * 1.15) * 0.47 + dr) * 0.75, n1 = nAt((P - D1) * 0.19) + nAt((P - D1 * 1.15) * 0.47 + dr) * 0.75;",
          "wNn = mix(n0, n1, wb); wSt = (0.18 + 0.22 * min(sp, 2.0)) / (1.0 + dist * 0.012);",
          "vec2 dir = F * min(1.0, 1.6 / max(sp, 0.01));",
          "float fn = mix(fAt(P - D0, dir), fAt(P - D1, dir), wb);",
          // 顏色：淺處帶一點河床的土色，深處墨綠
          "vec3 wc = mix(vec3(0.19, 0.25, 0.16), vec3(0.055, 0.175, 0.155), smoothstep(0.05, 0.7, dep));",
          "wc = mix(wc, vec3(0.022, 0.105, 0.110), smoothstep(0.7, 2.1, dep));",
          "wc *= 1.0 + (wNn.x + wNn.y) * 0.3 / (1.0 + dist * 0.004);",
          "float shore = (1.0 - smoothstep(0.03, 0.26, dep)) * (0.55 + 0.25 * sin(uT * 0.9 + P.x * 0.6 + P.y * 0.45));",
          "float am = vQ.w + shore * 0.42 + smoothstep(0.5, 2.2, sp) * 0.42 + 0.07;",
          "float fo = smoothstep(0.92 - am, 1.45 - am, fn + 0.12) * 0.9;",
          "diffuseColor.rgb = mix(wc, vec3(0.80, 0.86, 0.86), fo);",
          "float fr = pow(1.0 - abs(normalize(cameraPosition - vWq).y), 4.0);",
          "diffuseColor.a = smoothstep(0.0, 0.09, vQ.x) * max(max(mix(0.42, 0.95, smoothstep(0.0, 0.75, dep)), fo), fr * 0.9);"].join("\n"))
        .replace("#include <normal_fragment_maps>", "normal = normalize((viewMatrix * vec4(normalize(vec3(-wNn.x * wSt, 1.0, -wNn.y * wSt)), 0.0)).xyz);")
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.75, fo) + min(0.12, dist * 0.0006);");
    };
    m.customProgramCacheKey = function () { return "mfWaterFlow1" + (lq ? "L" : ""); };
    return (this.mats.rWaterF = m);
  };
  /** 高度會變的河段（河谷每一層、岩台）：pts（公尺），y(t)＝水面高度，foam(t)＝急流泡沫量；d＝河道深度（和 carveDepthFn 同一種斷面） */
  P.realRiver = function (pts, w0, w1, yAt, foamAt, d) {
    var L = 0, i; for (i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    var Pp = this.splineLine(pts, 1.5), n = Pp.length - 1, dfn = this.carveDepthFn(function (e) { return { e: e, d: d || 0.95 }; }), pos = [], aq = [], idx = [], C = [-1, -0.82, -0.6, -0.3, 0, 0.3, 0.6, 0.82, 1], K = C.length;
    for (var j = 0; j <= n; j++) { var t = j / n, a0 = Pp[Math.max(0, j - 1)], b0 = Pp[Math.min(n, j + 1)], dx = b0[0] - a0[0], dz = b0[1] - a0[1], l = Math.hypot(dx, dz) || 1, hw = (w0 + (w1 - w0) * t) / 2, wj = hw + 0.95, y = yAt(t), f = foamAt ? foamAt(t) : 0, v = 1.2 + f * 1.1; dx /= l; dz /= l;
      C.forEach(function (s) { pos.push(Pp[j][0] + dz * wj * s, y, Pp[j][1] - dx * wj * s); aq.push(-0.45 - dfn(Math.abs(s) * wj - hw, 0).y, dx * v, dz * v, f * 0.6); });
      if (j < n) for (var c = 0; c < K - 1; c++) { var A = j * K + c, B = A + K; idx.push(A, B, A + 1, A + 1, B, B + 1); } }
    this.waterMesh(pos, aq, idx);
    this.waterSound({ seg: Pp.map(function (q, j) { return [q[0], yAt(j / n), q[1]]; }), r: 30, vol: 0.3 });   // 整條河段一個聲源：依到河道的距離算音量（沿著河走不會忽大忽小）
    return Pp;
  };

  // 音量：總音量 0.16（背景音，w.__mfWaterVol 可覆寫）、瀑布最遠 55 公尺聽得到
  // ── 水聲（程式產生，不需要音檔） ─────────────────────────────────
  P.waterSound = function (src) {
    if (this.low && this.phone) return; (this._wSrc || (this._wSrc = [])).push(src);
    if (this._wSnd) return; this._wSnd = true;
    var self = this, Ctx = w.AudioContext || w.webkitAudioContext; if (!Ctx) return;
    var ac = null, gHi = null, gLo = null, QS = new URLSearchParams(location.search); if (QS.get("mute") === "1") return;
    /** 一段可以無縫循環的粉紅雜訊：頭尾 0.6 秒交叉淡化，循環點聽不出來 */
    var loopBuf = function (sec, seed) {
      var sr = ac.sampleRate, fade = Math.floor(sr * 0.6), len = Math.floor(sr * sec) + fade, buf = ac.createBuffer(1, len - fade, sr), d = new Float32Array(len), o = buf.getChannelData(0), b0 = 0, b1 = 0, b2 = 0, r = rng(seed);
      for (var i = 0; i < len; i++) { var wn = r() * 2 - 1; b0 = 0.99765 * b0 + wn * 0.099; b1 = 0.963 * b1 + wn * 0.2965; b2 = 0.57 * b2 + wn * 1.0526; d[i] = (b0 + b1 + b2 + wn * 0.1848) * 0.11; }
      for (i = 0; i < len - fade; i++) o[i] = d[i];
      for (i = 0; i < fade; i++) { var k = i / fade, kk = Math.sin(k * Math.PI / 2); o[i] = d[i] * kk + d[len - fade + i] * Math.cos(k * Math.PI / 2); }   // 等功率交叉淡化
      return buf;
    };
    var start = function () {
      if (ac) return; try { ac = new Ctx(); } catch (e) { return; }
      var mk = function (buf, type, f, q) { var s = ac.createBufferSource(); s.buffer = buf; s.loop = true; var fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; var g = ac.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(w.MFChar && w.MFChar.SoundSwitch ? w.MFChar.SoundSwitch.out(ac) : ac.destination); s.start(0); return g; };
      gHi = mk(loopBuf(6.7, 11), "bandpass", 1400, 0.5); gLo = mk(loopBuf(9.1, 23), "lowpass", 520, 0.7);   // 高頻＝水花沙沙聲、低頻＝瀑布轟隆聲；兩段長度不同，聽不出重複節奏
      removeEventListener("pointerdown", start, true); removeEventListener("keydown", start, true);
    };
    addEventListener("pointerdown", start, true); addEventListener("keydown", start, true);
    var segD = function (pts, x, y, z) { var best = 1e9; for (var i = 0; i < pts.length - 1; i++) { var a = pts[i], b = pts[i + 1], bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], L2 = bx * bx + by * by + bz * bz, t = L2 ? Math.max(0, Math.min(1, ((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / L2)) : 0; best = Math.min(best, Math.hypot(x - a[0] - bx * t, (y - a[1] - by * t) * 0.6, z - a[2] - bz * t)); } return best; };
    var tick = 0;
    this.anims.push(function () {
      if (!ac || ++tick % 3) return;                                                  // 每 3 幀算一次就夠
      var W = w.__world, pp = W && W.player && W.player.object ? W.player.object.position : self._camPos; if (!pp) return;   // 依「角色」位置（鏡頭繞著角色轉時音量不會跟著變）
      var qHi = 1, qLo = 1;
      self._wSrc.forEach(function (s) { var dd = s.seg ? segD(s.seg, pp.x, pp.y, pp.z) : Math.hypot(pp.x - s.x, (pp.y - s.y) * 0.6, pp.z - s.z), t = Math.max(0, Math.min(1, (dd - s.r * 0.12) / (s.r * 0.88))), k = 1 - t * t * (3 - 2 * t); k *= k;   // 平方：走遠一點就明顯變小
        qHi *= 1 - k * s.vol; qLo *= 1 - k * s.vol * (s.hi ? 0.9 : 0.35); });          // 音源平順疊加（不是取最大值，交界不會有轉折）
      var SW = w.MFChar && w.MFChar.SoundSwitch, vol = SW && SW.off() ? 0 : w.__mfWaterVol == null ? 0.16 : w.__mfWaterVol, tn = ac.currentTime;
      self._wGain = [1 - qHi, 1 - qLo];
      gHi.gain.setTargetAtTime((1 - qHi) * vol, tn, 0.6); gLo.gain.setTargetAtTime((1 - qLo) * vol * 0.9, tn, 0.6);
    });
  };

})(window);
