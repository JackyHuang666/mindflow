/*!
 * MFWorld Water — 寫實瀑布與河流（最小示意：養生村落到智慧村的瀑布＋水潭＋下游一小段河道，2026-12-20）
 *   瀑布：多層水幕（外層薄水幕、中間水芯、後層暗水、兩側細水柱），各層速度不同；越往下越白越碎（起泡）；
 *         落到地面的瀑布剛好打進水面（不放雲海用的大霧片）；後方岩壁一條濕潤的深色水痕。
 *   落水處：水面一圈圈擴散的白色泡沫與漣漪、往上噴的細水花、慢慢翻湧的柔和水霧（越接近水面越淡，不會出現硬邊）。
 *   河道：草地往下挖出河道（兩岸斜坡、濕泥土），水面低於草地；靠岸淺、中間深；兩層水波紋順流流動、反射天空；
 *         沿岸與急流處有白色泡沫；河道淺的地方（接到還沒改的河段）做成小急流。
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
      sh.vertexShader = "attribute vec2 aF;\nvarying vec2 vF;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvF = aF;");
      sh.fragmentShader = "uniform float uT, uD, uLand;\nuniform vec4 uL;\nuniform sampler2D uTex;\nvarying vec2 vF;\n" + sh.fragmentShader.replace("#include <map_fragment>", [
        "float k = vF.y, u = vF.x, sp = uL.y * 0.55; vec2 q = vUv * vec2(uL.z, 1.0);",
        "float wob = sin(k * 9.0 - uT * 2.1 + u * 5.0) * 0.014 + sin(k * 21.0 - uT * 3.3) * 0.005;",
        "float A = texture2D(uTex, vec2(q.x + wob, q.y + uT * sp)).r;",
        "float B = texture2D(uTex, vec2(q.x * 0.47 + 0.31 - wob, q.y * 0.52 + uT * sp * 0.63)).r;",
        "float C = texture2D(uTex, vec2(q.x * 1.9 + 0.7, q.y * 1.6 + uT * sp * 1.45)).r;",
        "float d = A * 0.6 + B * 0.45 + C * 0.3;",
        "float edge = smoothstep(0.0, 0.1 + 0.14 * B, u) * smoothstep(1.0, 0.9 - 0.14 * A, u);",
        "float aer = clamp(d * 1.25 - 0.3 + k * 0.5 + uL.w, 0.0, 1.0);",                                 // 越往下越白（起泡）
        "vec3 wat = vec3(0.36, 0.50, 0.55) * (1.0 - uD * 0.45);",
        "vec3 col = mix(wat, vec3(0.97, 0.99, 1.0), aer);",
        "float lip = 1.0 - smoothstep(0.0, 0.05, k);",                                                  // 島緣的白色水舌
        "col = mix(col, vec3(1.0), lip * 0.55);",
        "float top = smoothstep(0.0, 0.02, k), bot = uLand > 0.5 ? 1.0 - smoothstep(0.93, 1.0, k) : 1.0 - smoothstep(0.6, 1.0, k);",
        "float al = clamp((0.26 + 0.74 * smoothstep(0.15, 0.75, d) + k * 0.25) * edge * top * bot * uL.x + lip * edge * 0.3, 0.0, 1.0);",
        "diffuseColor.rgb *= col; diffuseColor.a = al;"].join("\n"))
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= (0.35 + 0.65 * diffuseColor.rgb);");
    };
    m.customProgramCacheKey = function () { return "mfRealFall1"; };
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
      var sw = wd * ly.w, sL = len * ly.Lk, g = new THREE.PlaneGeometry(sw, sL, 1, N), p = g.attributes.position, uvA = g.attributes.uv, aF = new Float32Array(p.count * 2), ku = Math.max(1, sw / 6), kv = Math.max(1, sL / 24);
      for (var i = 0; i < p.count; i++) {
        var u = p.getX(i) / sw + 0.5, k = 1 - (p.getY(i) / sL + 0.5);
        p.setX(i, p.getX(i) * (1 + ly.sp * k) + ly.c * wd); p.setY(i, -k * sL);
        var zr = zOut ? zOut[Math.min(N, Math.round(k * N * sL / len))] : Math.pow(k, 2.2) * 1.8 * W4;
        p.setZ(i, zr + ly.dz + Math.sin(u * 3.1 + k * 4 + li) * 0.06 * W4);
        uvA.setXY(i, u * ku + li * 0.37, (1 - k + 0.42 * k * k) * kv); aF[i * 2] = u; aF[i * 2 + 1] = k;
      }
      g.setAttribute("aF", new THREE.BufferAttribute(aF, 2)); g.computeVertexNormals();
      var m = new THREE.Mesh(g, self.realFallMat(ly.L, land != null)); m.position.set(x, y, z); m.rotation.y = Math.PI / 2 - ang; m.renderOrder = 2 + (li === 1 ? 1 : 0); self.live.add(m);
    });
    // 後方岩壁的濕潤水痕（深色、反光）
    if (hug && zOut) {
      var R0 = Math.hypot(x - hug.cx, z - hug.cz), ww = wd * 1.3, rows = [], g2 = new THREE.PlaneGeometry(ww, len, 1, N), p2 = g2.attributes.position;
      for (var j = 0; j <= N; j++) { var rv = hug.f(y - len * j / N); rows.push(rv == null ? null : rv - R0 + 0.1); }
      for (var i2 = 0; i2 < p2.count; i2++) { var k2 = 1 - (p2.getY(i2) / len + 0.5), row = Math.round(k2 * N), zz = rows[row]; if (zz == null) zz = (rows.filter(function (v) { return v != null; })[0] || 0);
        p2.setY(i2, -k2 * len); p2.setX(i2, p2.getX(i2) * (1 + 0.1 * k2)); p2.setZ(i2, Math.min(zz, zOut[row] - 0.3)); }
      g2.computeVertexNormals();
      var wet = this.mats.wetRock || (this.mats.wetRock = (function () {
        var c = document.createElement("canvas"); c.width = 64; c.height = 256; var x2 = c.getContext("2d"), r = rng(3);
        for (var yy = 0; yy < 256; yy++) for (var xx = 0; xx < 64; xx++) { var e = Math.min(xx, 63 - xx) / 32, a = Math.max(0, Math.min(1, e * 2.2 - 0.25 + (r() - 0.5) * 0.4)) * (yy < 6 ? yy / 6 : 1); x2.fillStyle = "rgba(255,255,255," + a.toFixed(3) + ")"; x2.fillRect(xx, yy, 1, 1); }
        var am = new THREE.CanvasTexture(c);
        return new THREE.MeshStandardMaterial({ color: self.lin("#1d2a22"), roughness: 0.12, metalness: 0, envMapIntensity: 1.1, transparent: true, opacity: 0.72, alphaMap: am, depthWrite: false, side: THREE.DoubleSide });
      })());
      var wm = new THREE.Mesh(g2, wet); wm.position.set(x, y, z); wm.rotation.y = Math.PI / 2 - ang; wm.renderOrder = 1; this.live.add(wm);
    }
    if (land != null && zOut) this.fallSplash(x + Math.cos(ang) * zOut[N], land, z + Math.sin(ang) * zOut[N], ang, wd, splashK);
  };

  // ── 落水處：泡沫環、漣漪、水花、水霧 ─────────────────────────────
  P.fallSplash = function (x, y, z, ang, wd, k) {   // k：規模（選填，小瀑布用 0.2～0.4；預設 1）
    k = k || 1;
    var THREE = this.THREE, self = this, uT = this.waterClock(), lq = LOWQ(this), dot = this.softDotTex(), foam = this.foamTex();
    // 泡沫斑（落水處）＋三圈擴散的泡沫環
    var fm = new THREE.MeshBasicMaterial({ map: foam, color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, fog: true });
    fm.onBeforeCompile = function (sh) { sh.uniforms.uT = uT; sh.fragmentShader = "uniform float uT;\n" + sh.fragmentShader.replace("#include <map_fragment>", [
      "vec2 cq = vUv - 0.5; float rr = length(cq * vec2(1.0, 1.6)) * 2.0;",
      "float f1 = texture2D(map, vUv * 3.0 + vec2(uT * 0.05, uT * 0.11)).r, f2 = texture2D(map, vUv * 5.0 - vec2(uT * 0.08, uT * 0.03)).r;",
      "float fo = clamp((f1 + f2) * 0.9 - rr * 0.9, 0.0, 1.0);",
      "diffuseColor = vec4(vec3(0.95), fo * opacity);"].join("\n")); };
    var patch = new THREE.Mesh(new THREE.PlaneGeometry(wd * 1.7, wd * 1.7), fm); patch.rotation.x = -Math.PI / 2; patch.rotation.z = -ang; patch.position.set(x, y + 0.05, z); patch.renderOrder = 3; this.live.add(patch);
    var rings = [];
    var rm = new THREE.MeshBasicMaterial({ map: foam, color: 0xffffff, transparent: true, depthWrite: false, fog: true });
    for (var i = 0; i < (lq ? 2 : 3); i++) {
      var rg = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 48), rm.clone()); rg.rotation.x = -Math.PI / 2; rg.position.set(x, y + 0.04 + i * 0.005, z); rg.renderOrder = 3; this.live.add(rg); rings.push(rg);
    }
    // 水花（往上噴、受重力落下）與水霧（慢慢翻湧上升）：粒子在顯示卡上算位置
    var mkPts = function (n, kind) {
      var g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), sd = new Float32Array(n * 4), r = rng(kind === 0 ? 5 : 9);
      for (var q = 0; q < n; q++) { pos[q * 3] = (r() - 0.5) * wd; pos[q * 3 + 1] = 0; pos[q * 3 + 2] = (r() - 0.5) * wd * 0.35; sd[q * 4] = r(); sd[q * 4 + 1] = r(); sd[q * 4 + 2] = r(); sd[q * 4 + 3] = r(); }
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aSd", new THREE.BufferAttribute(sd, 4));
      var S = Math.max(1, wd / 6) * k, m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true,
        uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uT: { value: 0 }, uTex: { value: dot }, uS: { value: S }, uPx: { value: 1 } }]),
        vertexShader: ["uniform float uT, uS, uPx; attribute vec4 aSd; varying float vA;", "#include <fog_pars_vertex>", "void main(){",
          kind === 0 ? "float life = fract(uT * (0.55 + aSd.x * 0.5) + aSd.y); vec3 p = position; p.x += (aSd.z - 0.5) * 3.0 * life * uS; p.z += (0.6 + aSd.w * 1.6) * life * uS; p.y += (4.5 + aSd.w * 4.0) * life * uS - 9.0 * life * life * uS; vA = (1.0 - life) * smoothstep(0.0, 0.08, life) * 0.38; float sz = (0.06 + aSd.x * 0.16) * uS;"
                     : "float life = fract(uT * (0.07 + aSd.x * 0.05) + aSd.y); vec3 p = position; p.x += (aSd.z - 0.5) * 6.0 * life * uS; p.z += (1.0 + aSd.w * 3.0) * life * uS; p.y += (0.6 + life * (3.5 + aSd.w * 3.5)) * uS; vA = sin(3.1416 * life) * 0.34 * smoothstep(0.0, 1.0 * uS, p.y); float sz = (2.8 + aSd.x * 3.6 + life * 3.5) * uS;",
          "vec4 mvPosition = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition; gl_PointSize = sz * uPx / max(1.0, -mvPosition.z);", "#include <fog_vertex>", "}"].join("\n"),
        fragmentShader: ["uniform sampler2D uTex; varying float vA;", "#include <fog_pars_fragment>", "void main(){ float a = texture2D(uTex, gl_PointCoord).a; gl_FragColor = vec4(vec3(0.96, 0.98, 1.0), a * vA);", "#include <fog_fragment>", "}"].join("\n") });
      m.extensions = {}; var pts = new THREE.Points(g, m); pts.position.set(x, y, z); pts.rotation.y = Math.PI / 2 - ang; pts.frustumCulled = false; pts.renderOrder = 4; self.live.add(pts); return m;
    };
    var spray = mkPts(Math.max(12, Math.round((lq ? 60 : 480) * k)), 0), mist = mkPts(Math.max(3, Math.round((lq ? 8 : 30) * k)), 1);
    this.anims.push(function (t) {
      var T = uT.value, px = (self.renderer ? self.renderer.getPixelRatio() : 1) * (self.vh || innerHeight) * 0.8;
      spray.uniforms.uT.value = T; mist.uniforms.uT.value = T; spray.uniforms.uPx.value = px; mist.uniforms.uPx.value = px;
      rings.forEach(function (rg, i) { var f = (T * 0.32 + i / rings.length) % 1, s = wd * (0.45 + f * 1.25); rg.scale.set(s, s, 1); rg.material.opacity = (1 - f) * 0.55 * Math.min(1, f * 6); });
    });
    this.waterSound({ x: x, y: y, z: z, r: (wd * 9 + 40) * Math.sqrt(k), vol: 0.9 * Math.sqrt(k), hi: 1 });
  };

  // ── 河道：草地往下挖、寫實水面 ───────────────────────────────────
  /** 河道形狀：carve＝[{ pts:[[x,z],…]（公尺）, w（水面寬）, d（水深）, taper0, taper1（兩端漸淺的比例）}, { pond:[x, z, r], d }] */
  P.carveField = function (carve) {
    var segs = [], pools = [], lakes = [];
    carve.forEach(function (cv) {
      if (cv.poly) { var bb = [1e9, 1e9, -1e9, -1e9]; cv.poly.forEach(function (p) { bb[0] = Math.min(bb[0], p[0]); bb[1] = Math.min(bb[1], p[1]); bb[2] = Math.max(bb[2], p[0]); bb[3] = Math.max(bb[3], p[1]); }); lakes.push({ p: cv.poly, d: cv.d, b: bb }); return; }
      if (cv.pond) { pools.push({ x: cv.pond[0], z: cv.pond[1], r: cv.pond[2], d: cv.d }); return; }
      var L = 0, acc = [0]; for (var i = 1; i < cv.pts.length; i++) { L += Math.hypot(cv.pts[i][0] - cv.pts[i - 1][0], cv.pts[i][1] - cv.pts[i - 1][1]); acc.push(L); }
      for (i = 0; i < cv.pts.length - 1; i++) segs.push({ a: cv.pts[i], b: cv.pts[i + 1], t0: acc[i] / L, t1: acc[i + 1] / L, w: cv.w, d: cv.d, tp0: cv.taper0 || 0, tp1: cv.taper1 || 0 });
    });
    /** 回傳 { e：到水邊的距離（負＝在水裡）, d：這裡的水深（兩端漸淺） } */
    return function (x, z) {
      var best = { e: 1e9, d: 0 };
      segs.forEach(function (s) { var ax = s.a[0], az = s.a[1], bx = s.b[0] - ax, bz = s.b[1] - az, L2 = bx * bx + bz * bz, t = L2 ? Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / L2)) : 0, dd = Math.hypot(x - ax - bx * t, z - az - bz * t) - s.w / 2;
        var tt = s.t0 + (s.t1 - s.t0) * t, k = 1; if (s.tp0 && tt < s.tp0) k = tt / s.tp0; if (s.tp1 && tt > 1 - s.tp1) k = Math.min(k, (1 - tt) / s.tp1); k = k * k * (3 - 2 * k);
        if (dd < best.e) best = { e: dd, d: s.d * k }; });
      pools.forEach(function (p) { var dd = Math.hypot(x - p.x, z - p.z) - p.r; if (dd < best.e) best = { e: dd, d: p.d }; });
      lakes.forEach(function (q) { if (x < q.b[0] - 12 || z < q.b[1] - 12 || x > q.b[2] + 12 || z > q.b[3] + 12) return; var dd = polyE(q.p, x, z); if (dd < best.e) best = { e: dd, d: q.d }; });
      return best;
    };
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
  /** 不規則形狀的池塘水面：poly＝湖岸線（公尺）。水面往岸下多鋪一點，由草地的斜坡蓋住，岸線才會自然 */
  P.realLake = function (poly, y, block) {
    var THREE = this.THREE, cs = 2, x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; poly.forEach(function (p) { x0 = Math.min(x0, p[0]); z0 = Math.min(z0, p[1]); x1 = Math.max(x1, p[0]); z1 = Math.max(z1, p[1]); });
    x0 -= 4; z0 -= 4; var nx = Math.ceil((x1 + 4 - x0) / cs) + 1, nz = Math.ceil((z1 + 4 - z0) / cs) + 1, E = [], pos = [], aw = [], uv = [], idx = [], i, j;
    for (j = 0; j < nz; j++) for (i = 0; i < nx; i++) { var x = x0 + i * cs, z = z0 + j * cs, e = polyE(poly, x, z); E.push(e); pos.push(x, y, z); uv.push(x / 8, z / 8); aw.push(Math.max(0, Math.min(1, 1 + e / 7)), 0); }
    for (j = 0; j < nz - 1; j++) for (i = 0; i < nx - 1; i++) { var a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; if (Math.min(E[a], E[b], E[c], E[d]) < 0.7) idx.push(a, c, b, b, c, d); }
    var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("aW", new THREE.Float32BufferAttribute(aw, 2)); g.setIndex(idx); g.computeVertexNormals();
    var m = new THREE.Mesh(g, this.realWaterMat(true)); m.renderOrder = 1; this.live.add(m);
    if (block) {   // 不能走進水裡（從上方跨過的橋不擋）
      var n = Math.max(nx, nz), half = n * cs / 2, bits = new Uint8Array(Math.ceil(n * n / 8)); for (j = 0; j < n; j++) for (i = 0; i < n; i++) if (polyE(poly, x0 + (i + 0.5) * cs, z0 + (j + 0.5) * cs) < 1.0) { var q = j * n + i; bits[q >> 3] |= 1 << (q & 7); }
      this.phys.addGridObstacle({ x: x0 + half, z: z0 + half, rot: 0, n: n, cell: cs, half: half, bits: bits, base: block[0], top: block[1], tag: "lake" });
    }
    return m;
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
    var m = this.mats.carvedLawn || (this.mats.carvedLawn = (function () { var mm = mat.clone(); mm.vertexColors = true; return mm; })());
    var mesh = new THREE.Mesh(gg, m); mesh.position.set(X, h - 0.02, Z); mesh.receiveShadow = true; this.live.add(mesh);
    return depthAt;
  };
  /** 寫實水面材質：aW＝(橫向 0～1 或池塘半徑比, 泡沫量)；radial＝池塘（中心深） */
  P.realWaterMat = function (radial) {
    var key = "rWater" + (radial ? "P" : "R"); if (this.mats[key]) return this.mats[key];
    var THREE = this.THREE, uT = this.waterClock(), lq = LOWQ(this), foam = this.foamTex();
    var m = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.06, metalness: 0, envMapIntensity: 1.15, normalMap: this.waterNormTex(), normalScale: new THREE.Vector2(0.45, 0.45) });
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uT = uT; sh.uniforms.uFoam = { value: foam };
      sh.vertexShader = "attribute vec2 aW;\nvarying vec2 vW;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvW = aW;");
      sh.fragmentShader = "uniform float uT;\nuniform sampler2D uFoam;\nvarying vec2 vW;\n" + sh.fragmentShader
        .replace("#include <map_fragment>", [
          radial ? "float e = clamp(vW.x, 0.0, 1.0);" : "float e = abs(vW.x * 2.0 - 1.0);",
          "vec3 deep = vec3(0.035, 0.13, 0.15), shal = vec3(0.20, 0.36, 0.31);",
          "vec3 wc = mix(deep, shal, smoothstep(0.3, 1.0, e));",
          "float fn = texture2D(uFoam, vUv * vec2(1.6, 0.8) + vec2(0.0, -uT * 0.35)).r + texture2D(uFoam, vUv * 2.7 + vec2(0.31, -uT * 0.55)).r * 0.7;",
          "float fo = clamp((vW.y + smoothstep(0.78, 1.0, e) * 0.55) * fn * 1.5 - 0.25, 0.0, 1.0);",
          "diffuseColor.rgb = mix(wc, vec3(0.93, 0.96, 0.97), fo);",
          "diffuseColor.a = max(mix(0.93, 0.62, smoothstep(0.55, 1.0, e)), fo);"].join("\n"))
        .replace("vec3 mapN = texture2D( normalMap, vUv ).xyz * 2.0 - 1.0;", lq
          ? "vec3 mapN = texture2D( normalMap, vUv + vec2(0.0, -uT * 0.18) ).xyz * 2.0 - 1.0;"
          : "vec3 mapN = normalize((texture2D( normalMap, vUv + vec2(0.0, -uT * 0.18) ).xyz * 2.0 - 1.0) + (texture2D( normalMap, vUv * 1.7 + vec2(0.37, -uT * 0.31) ).xyz * 2.0 - 1.0) * 0.8);");
    };
    m.customProgramCacheKey = function () { return key + (lq ? "L" : ""); };
    return (this.mats[key] = m);
  };
  /** 寫實河段：pts（公尺），y(t)＝水面高度，foam(t)＝急流泡沫量 */
  P.realRiver = function (pts, w0, w1, yAt, foamAt, lakes) {   // lakes：不規則池塘的岸線；伸進池塘裡的河面不畫（兩層水重疊會有方形接縫）
    var THREE = this.THREE, curve = new THREE.CatmullRomCurve3(pts.map(function (q) { return new THREE.Vector3(q[0], 0, q[1]); }), false, "centripetal"), L = curve.getLength(), n = Math.max(8, Math.ceil(L / 1.5)), Pp = curve.getSpacedPoints(n);
    var pos = [], uv = [], aw = [], idx = [];
    for (var j = 0; j <= n; j++) { var t = j / n, a0 = Pp[Math.max(0, j - 1)], b0 = Pp[Math.min(n, j + 1)], dx = b0.x - a0.x, dz = b0.z - a0.z, l = Math.hypot(dx, dz) || 1, wj = (w0 + (w1 - w0) * t) / 2 + 0.6, y = yAt(t), f = foamAt ? foamAt(t) : 0;
      for (var s = -1; s <= 1; s += 0.5) { pos.push(Pp[j].x + dz / l * wj * s, lakes ? y + 0.015 : y, Pp[j].z - dx / l * wj * s); uv.push((s + 1) / 2 * wj * 2 / 8, t * L / 8); aw.push((s + 1) / 2, f); }
      if (j < n && lakes && lakes.some(function (q) { return polyE(q, (Pp[j].x + Pp[j + 1].x) / 2, (Pp[j].z + Pp[j + 1].z) / 2) < -Math.max(0.4, ((w0 + (w1 - w0) * t) - 10) * 0.5); })) continue;   // 寬河道多疊一點，彎角才不會露出缺口
      if (j < n) for (var c = 0; c < 4; c++) { var A = j * 5 + c, B = A + 5; idx.push(A, B, A + 1, A + 1, B, B + 1); } }
    var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("aW", new THREE.Float32BufferAttribute(aw, 2)); g.setIndex(idx); g.computeVertexNormals();
    var m = new THREE.Mesh(g, this.realWaterMat(false)); m.renderOrder = 1; this.live.add(m);
    this.waterSound({ seg: Pp.map(function (q, j) { return [q.x, yAt(j / n), q.z]; }), r: 30, vol: 0.3 });   // 整條河段一個聲源：依到河道的距離算音量（沿著河走不會忽大忽小）
    return Pp;
  };
  P.realPond = function (x, z, r, y, foamDir) {
    var THREE = this.THREE, NP = 48, pos = [x, y, z], aw = [0, 0], uv = [0, 0], idx = [];
    for (var i = 0; i <= NP; i++) { var a = i / NP * Math.PI * 2, rd = r * (1 + 0.08 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 5 + 2)) + 0.8; pos.push(x + Math.cos(a) * rd, y, z + Math.sin(a) * rd); aw.push(1, 0); uv.push(Math.cos(a) * rd / 8, Math.sin(a) * rd / 8); if (i < NP) idx.push(0, i + 2, i + 1); }
    var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("aW", new THREE.Float32BufferAttribute(aw, 2)); g.setIndex(idx); g.computeVertexNormals();
    var m = new THREE.Mesh(g, this.realWaterMat(true)); m.renderOrder = 1; this.live.add(m);
  };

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
      var mk = function (buf, type, f, q) { var s = ac.createBufferSource(); s.buffer = buf; s.loop = true; var fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; var g = ac.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(ac.destination); s.start(0); return g; };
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
      self._wSrc.forEach(function (s) { var dd = s.seg ? segD(s.seg, pp.x, pp.y, pp.z) : Math.hypot(pp.x - s.x, (pp.y - s.y) * 0.6, pp.z - s.z), t = Math.max(0, Math.min(1, (dd - s.r * 0.12) / (s.r * 0.88))), k = 1 - t * t * (3 - 2 * t);
        qHi *= 1 - k * s.vol; qLo *= 1 - k * s.vol * (s.hi ? 0.9 : 0.35); });          // 音源平順疊加（不是取最大值，交界不會有轉折）
      var vol = w.__mfWaterVol == null ? 0.5 : w.__mfWaterVol, tn = ac.currentTime;
      self._wGain = [1 - qHi, 1 - qLo];
      gHi.gain.setTargetAtTime((1 - qHi) * vol, tn, 0.6); gLo.gain.setTargetAtTime((1 - qLo) * vol * 1.3, tn, 0.6);
    });
  };

})(window);
