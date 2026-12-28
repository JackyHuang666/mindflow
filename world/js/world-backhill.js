/*!
 * MFWorld Back Hill — 各村後山（50 地圖總藍圖的「後山」浮島）
 *   c.terraceHill(o)：map_15 養生村・後山梯田藥圃。
 *     島頂＝使用者提供的 models/backhill_terrace.glb（中央岩峰＋草坡＋步道），島底＝主要浮島共用的浮島近景岩石底座。
 *     地面高度：載入時把模型的三角形逐一畫進 1.2 m 的高度格（取最高點），玩家照著模型地形走；太陡（岩峰）與島緣自動擋住。
 *     梯田：岩峰前方一個扇形區，分成數層同心弧形台地（每層高 0.6 m），砌石擋土牆＋壓頂石＋石階，每層前半是石板走道、後半是整理好的田土（2026-12-27 整理：原本的藥草已移除，留給種植用）。
 *   o（公尺）：{ x, z, y（地面中位數高度）, r（島半徑）, rot, terr:{ a0, a1, rIn, rOut, tiers, stairA } }
 *   回傳 { ground(x, z)（公尺，沒有地面＝null）, top, base }。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld, P = NS.Ctx.prototype, rng = NS.util.rng;

  P.terraceHill = function (o) {
    var THREE = this.THREE, self = this, src = this.art && this.art.backHill; if (!src) return null;
    var mesh = null; src.updateMatrixWorld(true); src.traverse(function (m) { if (m.isMesh && !mesh) mesh = m; }); if (!mesh) return null;
    // ── 模型正規化：中心對齊、底部 y＝0、水平半徑＝o.r ──
    var g = mesh.geometry.clone(); g.applyMatrix4(mesh.matrixWorld);
    if (g.attributes.uv2) g.setAttribute("uv", g.attributes.uv2);                    // Tripo 的貼圖用第二組 UV（three r128 的顏色貼圖只讀第一組）
    g.computeBoundingBox(); var bb = g.boundingBox, P0 = g.attributes.position, cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2, Rm = 0;
    for (var i = 0; i < P0.count; i++) Rm = Math.max(Rm, Math.hypot(P0.getX(i) - cx, P0.getZ(i) - cz));
    var k = o.r / Rm; g.translate(-cx, -bb.min.y, -cz); g.scale(k, k, k); if (o.rot) g.rotateY(o.rot); g.computeVertexNormals(); g.computeBoundingSphere();
    (function () {      // 貼圖接縫兩側的頂點法線不同，草坡會出現生硬的三角形亮面：同一位置、方向相近的法線取平均
      var p = g.attributes.position, nm = g.attributes.normal, M = {}, key = [], j, a, b; for (j = 0; j < p.count; j++) { key[j] = Math.round(p.getX(j) * 50) + "," + Math.round(p.getY(j) * 50) + "," + Math.round(p.getZ(j) * 50); (M[key[j]] || (M[key[j]] = [])).push(j); }
      var out = new Float32Array(nm.count * 3); for (j = 0; j < p.count; j++) { var L = M[key[j]], x = 0, y = 0, z = 0; for (a = 0; a < L.length; a++) { b = L[a]; if (nm.getX(b) * nm.getX(j) + nm.getY(b) * nm.getY(j) + nm.getZ(b) * nm.getZ(j) > 0.2) { x += nm.getX(b); y += nm.getY(b); z += nm.getZ(b); } } var l = Math.hypot(x, y, z) || 1; out[j * 3] = x / l; out[j * 3 + 1] = y / l; out[j * 3 + 2] = z / l; }
      nm.array.set(out); nm.needsUpdate = true; })();
    // ── 高度格：把三角形畫進格子（每格取最高點） ──
    var cell = 1.2, n = Math.ceil(o.r * 2 / cell) + 2, half = n * cell / 2, hts = new Float32Array(n * n); hts.fill(NaN);
    var pos = g.attributes.position, idx = g.index ? g.index.array : null, nt = idx ? idx.length / 3 : pos.count / 3;
    var vx = function (q) { return pos.getX(q); }, vy = function (q) { return pos.getY(q); }, vz = function (q) { return pos.getZ(q); };
    for (var t = 0; t < nt; t++) {
      var A = idx ? idx[t * 3] : t * 3, B = idx ? idx[t * 3 + 1] : t * 3 + 1, C = idx ? idx[t * 3 + 2] : t * 3 + 2;
      var ax = vx(A), az = vz(A), bx = vx(B), bz = vz(B), qx = vx(C), qz = vz(C), d = (bz - qz) * (ax - qx) + (qx - bx) * (az - qz); if (Math.abs(d) < 1e-9) continue;
      var i0 = Math.max(0, Math.floor((Math.min(ax, bx, qx) + half) / cell)), i1 = Math.min(n - 1, Math.floor((Math.max(ax, bx, qx) + half) / cell));
      var j0 = Math.max(0, Math.floor((Math.min(az, bz, qz) + half) / cell)), j1 = Math.min(n - 1, Math.floor((Math.max(az, bz, qz) + half) / cell));
      for (var jj = j0; jj <= j1; jj++) for (var ii = i0; ii <= i1; ii++) {
        var px = -half + (ii + 0.5) * cell, pz = -half + (jj + 0.5) * cell, l1 = ((bz - qz) * (px - qx) + (qx - bx) * (pz - qz)) / d, l2 = ((qz - az) * (px - qx) + (ax - qx) * (pz - qz)) / d, l3 = 1 - l1 - l2;
        if (l1 < -1e-4 || l2 < -1e-4 || l3 < -1e-4) continue;
        var hy = l1 * vy(A) + l2 * vy(B) + l3 * vy(C), q = jj * n + ii; if (!(hts[q] >= hy)) hts[q] = hy;
      }
    }
    var at = function (lx, lz) { var ii2 = Math.floor((lx + half) / cell), jj2 = Math.floor((lz + half) / cell); if (ii2 < 0 || jj2 < 0 || ii2 >= n || jj2 >= n) return NaN; return hts[jj2 * n + ii2]; };
    // 地面高度的中位數（島中央 70% 範圍）＝ o.y
    var sample = []; for (i = 0; i < n * n; i++) { var lxs = -half + (i % n + 0.5) * cell, lzs = -half + (Math.floor(i / n) + 0.5) * cell; if (hts[i] === hts[i] && Math.hypot(lxs, lzs) < o.r * 0.7) sample.push(hts[i]); }
    sample.sort(function (a, b) { return a - b; }); var med = sample.length ? sample[sample.length >> 1] : 0, base = o.y - med;
    /** 直接量模型表面（最高點），不受高度格粗細與梯田改過的高度影響：pts＝[[lx, lz]…] → 高度陣列（沒有地面＝null） */
    var tops = function (pts) {
      var out = pts.map(function () { return null; });
      for (var t = 0; t < nt; t++) {
        var A = idx ? idx[t * 3] : t * 3, B = idx ? idx[t * 3 + 1] : t * 3 + 1, C = idx ? idx[t * 3 + 2] : t * 3 + 2, ax = vx(A), az = vz(A), bx = vx(B), bz = vz(B), qx = vx(C), qz = vz(C), d = (bz - qz) * (ax - qx) + (qx - bx) * (az - qz); if (Math.abs(d) < 1e-9) continue;
        var x0 = Math.min(ax, bx, qx), x1 = Math.max(ax, bx, qx), z0 = Math.min(az, bz, qz), z1 = Math.max(az, bz, qz);
        for (var m = 0; m < pts.length; m++) { var px = pts[m][0], pz = pts[m][1]; if (px < x0 || px > x1 || pz < z0 || pz > z1) continue; var l1 = ((bz - qz) * (px - qx) + (qx - bx) * (pz - qz)) / d, l2 = ((qz - az) * (px - qx) + (ax - qx) * (pz - qz)) / d, l3 = 1 - l1 - l2; if (l1 < -1e-4 || l2 < -1e-4 || l3 < -1e-4) continue; var y = l1 * vy(A) + l2 * vy(B) + l3 * vy(C); if (out[m] == null || y > out[m]) out[m] = y; }
      } return out;
    };
    // ── 梯田：扇形區內改成同心弧形台地 ──
    var T = o.terr, tierH = [], bnd = [], ang = function (lx, lz) { return Math.atan2(lz, lx); };
    var inSector = function (a) { var d0 = ((a - T.a0) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2), span = ((T.a1 - T.a0) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2); return d0 <= span; };
    var wB = (T.rOut - T.rIn) / T.tiers;
    for (var kt = 0; kt <= T.tiers; kt++) bnd.push(T.rOut - kt * wB);                // bnd[0]＝最外緣，bnd[tiers]＝最內緣
    for (kt = 0; kt < T.tiers; kt++) {   // 每層高度＝這一圈模型地面的 60% 分位數＋0.1；每層比外面那層高 0.6～0.9（靠岩峰那圈不會變成一面高牆）
      var band = []; for (i = 0; i < n * n; i++) { var lx2 = -half + (i % n + 0.5) * cell, lz2 = -half + (Math.floor(i / n) + 0.5) * cell, rr2 = Math.hypot(lx2, lz2); if (hts[i] === hts[i] && rr2 <= bnd[kt] && rr2 > bnd[kt + 1] && inSector(ang(lx2, lz2))) band.push(hts[i]); }
      band.sort(function (a, b) { return a - b; }); var mx = band.length ? band[Math.floor(band.length * 0.6)] + 0.1 : (kt ? tierH[kt - 1] + 0.6 : med);
      tierH.push(kt ? Math.min(tierH[kt - 1] + 0.9, Math.max(tierH[kt - 1] + 0.6, mx)) : mx);
    }
    var SX = 3.6, outerG = function (a) { var lx3 = Math.cos(a) * (T.rOut + SX), lz3 = Math.sin(a) * (T.rOut + SX), v = at(lx3, lz3); return v === v ? v : med; };   // SX：石階伸出梯田外緣的長度
    var sA = T.stairA, sW = 3.2, sx0 = Math.cos(sA), sz0 = Math.sin(sA);
    var stairProf = (function () {   // 石階沿半徑的高度（外緣地面 → 第 1 層 → … → 最內層），每段 0.8～1.6 m 爬升 0.6 m
      var pts = [[T.rOut + SX, outerG(sA)], [T.rOut - 0.2, tierH[0]]];
      for (var q2 = 1; q2 < T.tiers; q2++) { pts.push([bnd[q2] + 0.5, tierH[q2 - 1]]); pts.push([bnd[q2] - 0.5, tierH[q2]]); }
      return pts;
    })();
    var stairH = function (r) { var p = stairProf; if (r >= p[0][0]) return null; for (var q3 = 0; q3 < p.length - 1; q3++) if (r <= p[q3][0] && r >= p[q3 + 1][0]) { var tt = (p[q3][0] - r) / (p[q3][0] - p[q3 + 1][0]); return p[q3][1] + (p[q3 + 1][1] - p[q3][1]) * tt; } return p[p.length - 1][1]; };
    var bits = new Uint8Array(Math.ceil(n * n / 8)), setBit = function (q) { bits[q >> 3] |= 1 << (q & 7); };
    for (i = 0; i < n * n; i++) {
      var ci = i % n, cj = Math.floor(i / n), lx4 = -half + (ci + 0.5) * cell, lz4 = -half + (cj + 0.5) * cell, r4 = Math.hypot(lx4, lz4), a4 = ang(lx4, lz4);
      if (hts[i] !== hts[i]) continue;
      var onStair = Math.abs(-lx4 * sz0 + lz4 * sx0) < sW / 2 && (lx4 * sx0 + lz4 * sz0) > 0 && r4 > T.rIn, sh = onStair ? stairH(r4) : null;
      if (inSector(a4) && r4 <= T.rOut && r4 > T.rIn) {
        for (kt = 0; kt < T.tiers; kt++) if (r4 <= bnd[kt] && r4 > bnd[kt + 1]) { hts[i] = sh != null ? sh : tierH[kt];
          if (!onStair && (Math.abs(r4 - bnd[kt]) < cell * 0.6)) setBit(i); }   // 每層外緣（擋土牆）擋住，只能走石階
        // 扇形兩側的擋土牆
        var ed = Math.min(Math.abs(((a4 - T.a0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI), Math.abs(((a4 - T.a1 + Math.PI * 3) % (Math.PI * 2)) - Math.PI)) * r4;
        if (ed < cell * 0.7) setBit(i);
      if (r4 < T.rIn + cell * 0.7) setBit(i);      // 最上層後面的矮牆
      } else if (sh != null && r4 <= T.rOut + SX) hts[i] = sh;
      else if (r4 <= T.rIn && inSector(a4)) { setBit(i); if (r4 > T.rIn - cell * 2.5) hts[i] = tierH[T.tiers - 1]; }      // 緊鄰矮牆的岩體也算成平地高度：高度會和鄰格內插，不改的話牆邊是一段斜坡，連跳就能爬上岩壁
      // 矮牆後面是山體，不能走進去（以前石階的通道一直通到山中心）
      else if (r4 > T.rIn - cell * 2 && r4 <= T.rOut) {      // 兩側外面比梯田高的岩坡同理：貼牆一格算成那一層的高度，再外一格只擋住（山坡上的人不會陷進去）
        var ev = Math.min.apply(null, [T.a0, T.a1].map(function (e) { return Math.abs(Math.atan2(Math.sin(a4 - e), Math.cos(a4 - e))); })) * r4, tl = tierH[Math.min(T.tiers - 1, Math.floor((T.rOut - r4) / wB))];
        if (ev < cell * 2.2 && hts[i] > tl + 0.4) { setBit(i); if (ev < cell * 1.1) hts[i] = tl; }
      }
    }
    // 太陡的地方（岩峰）、島緣擋住
    var hsl = new Float32Array(hts);
    for (i = 0; i < n * n; i++) {
      if (hsl[i] !== hsl[i]) continue; ci = i % n; cj = Math.floor(i / n); lx4 = -half + (ci + 0.5) * cell; lz4 = -half + (cj + 0.5) * cell;
      if (Math.hypot(lx4, lz4) > o.r * 0.92) { setBit(i); continue; }
      var mxd = 0; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (dv) { var c2 = ci + dv[0], c3 = cj + dv[1]; if (c2 < 0 || c3 < 0 || c2 >= n || c3 >= n) return; var v2 = hsl[c3 * n + c2]; if (v2 === v2) mxd = Math.max(mxd, Math.abs(v2 - hsl[i])); });
      if (mxd > cell * 0.75 && !(inSector(ang(lx4, lz4)) && Math.hypot(lx4, lz4) > T.rIn && Math.hypot(lx4, lz4) <= T.rOut + SX + 1.3)) setBit(i);   // 坡度約 37° 以上
    }
    var W = new Float32Array(n * n); for (i = 0; i < n * n; i++) W[i] = hts[i] === hts[i] ? hts[i] + base : NaN;
    var grid = this.phys.addGridObstacle({ x: o.x, z: o.z, rot: 0, n: n, cell: cell, half: half, bits: bits, hts: W, floor: base, base: base - 1, top: base + 200, tag: "backHill", camFree: true });
    // ── 模型（島頂） ──
    var m0 = mesh.material, mat = m0.clone(); if (mat.map) { mat.map.encoding = THREE.sRGBEncoding; mat.map.anisotropy = 4; }
    mat.roughness = 0.95; mat.metalness = 0; mat.envMapIntensity = 0.55; if (mat.normalScale) mat.normalScale.set(0.8, 0.8);
    mat.side = THREE.DoubleSide; mat.userData.noEnhance = true;      // 岩峰有鏤空的薄片，單面會看穿
    var span0 = ((T.a1 - T.a0) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2), hU = { hG: { value: this.realTex("grass_diff_1k.jpg", 1, 1, 1) }, hR: { value: this.realTex("rock063_diff_1k.jpg", false, 1, 1) }, hC: { value: new THREE.Vector4(o.x, o.z, T.rIn, T.rOut) }, hA: { value: new THREE.Vector2(T.a0 + span0 / 2, span0 / 2) } };
    mat.onBeforeCompile = function (sh) {      // 梯田範圍不畫山坡（由下面的田土與擋土牆取代）；緩坡鋪草、陡坡加岩石細節，不再是一片模糊的暗色
      Object.assign(sh.uniforms, hU); sh.vertexShader = "varying vec3 vHP; varying vec3 vHN;\n" + sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\nvHP = (modelMatrix * vec4(transformed, 1.0)).xyz; vHN = normalize(mat3(modelMatrix) * objectNormal);");
      sh.fragmentShader = "varying vec3 vHP; varying vec3 vHN; uniform sampler2D hG, hR; uniform vec4 hC; uniform vec2 hA;\n" + sh.fragmentShader.replace("#include <map_fragment>", ["#include <map_fragment>",
        "{ vec2 d = vHP.xz - hC.xy; float R = length(d), an = atan(d.y, d.x) - hA.x; an = abs(mod(an + 3.14159265, 6.2831853) - 3.14159265); if (R > hC.z && R < hC.w && an < hA.y) discard;",
        "vec3 n = abs(normalize(vHN)), w = pow(n, vec3(4.0)); w /= w.x + w.y + w.z; vec3 P = vHP / 9.0, P2 = vHP / 2.6;",
        "vec3 rk = texture2D(hR, P.zy).rgb * w.x + texture2D(hR, P.xz).rgb * w.y + texture2D(hR, P.xy).rgb * w.z; rk = pow(rk, vec3(2.2)); rk = mix(rk, vec3(dot(rk, vec3(0.3, 0.6, 0.1))) * vec3(1.05, 1.0, 0.92), 0.72); float l = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));",
        "vec3 rock = rk * 2.4 * (0.65 + clamp(l * 2.2, 0.0, 0.7));",
        "vec3 g1 = pow(texture2D(hG, P2.xz).rgb, vec3(2.2)), g2 = pow(texture2D(hG, P2.zx / 2.7 + 0.37).rgb, vec3(2.2)); float gl = dot(mix(g1, g2, 0.45), vec3(0.3, 0.6, 0.1)), v = 0.5 + 0.5 * sin(vHP.x * 0.09 + sin(vHP.z * 0.07) * 2.0);",
        "vec3 grass = mix(vec3(0.085, 0.150, 0.030), vec3(0.150, 0.200, 0.048), v) * (0.55 + gl * 5.0);",
        "diffuseColor.rgb = mix(rock, grass, smoothstep(0.66, 0.82, normalize(vHN).y * (gl_FrontFacing ? 1.0 : -1.0) + (gl - 0.08) * 0.8) * (1.0 - smoothstep(27.0, 32.0, vHP.y))); }"].join("\n"));
    }; mat.customProgramCacheKey = function () { return "backHill2"; };
    var top = new THREE.Mesh(g, mat); top.position.set(o.x, base, o.z); top.receiveShadow = true; top.castShadow = false;      /* 岩峰很高，會把梯田上半部整片蓋黑（田土是全日照）；手機本來就不投影 */ this.live.add(top);
    // ── 島底：浮島近景岩石底座 ──
    var NR = this.nearRock && this.nearRock();
    if (NR) { var gI = NR.g.clone(), cI = new Float32Array(gI.attributes.position.count * 3), tY = base + 0.4; for (i = 0; i < cI.length; i += 3) cI[i] = tY + 6;
      gI.setAttribute("color", new THREE.BufferAttribute(cI, 3)); this.put(gI, NR.m, o.x, base + 0.4, o.z, 1.7, o.r * 0.97, (o.depth || 70), o.r * 0.97, { cast: false }); }
    this.phys.solids.push({ x: o.x, z: o.z, rx: o.r, rz: o.r, top: base + 0.4, bottom: base - (o.depth || 70) });   // 鏡頭碰撞：只到岩石頂（島頂地形起伏大，用平均高度會把鏡頭擠到角色身上）
    // ── 梯田的外觀 ──
    var r = rng(1515), tx = function (n, c) { return self.realTex(n, c, 1, 1); }, mk = function (k, f) { return self.mats[k] || (self.mats[k] = f()); };
    var wallM = mk("terrWall", function () { return new THREE.MeshStandardMaterial({ map: tx("pave_ashlar_diff_1k.jpg", 1), color: new THREE.Color(1.55, 1.52, 1.5), roughness: 0.95, envMapIntensity: 0.9, side: THREE.DoubleSide }); }),
        paveM = mk("terrPave", function () { return new THREE.MeshStandardMaterial({ map: tx("pave_ashlar_diff_1k.jpg", 1), color: new THREE.Color(1.95, 1.93, 1.9), roughness: 0.92, envMapIntensity: 0.95 }); }),
        capM = mk("terrCap", function () { return new THREE.MeshStandardMaterial({ color: self.lin("#c3b69f"), roughness: 0.9, envMapIntensity: 0.4 }); }), capD = mk("terrCap2", function () { return new THREE.MeshStandardMaterial({ color: self.lin("#ab9d86"), roughness: 0.92, envMapIntensity: 0.4 }); }),
        soilM = mk("terrSoil", function () { 
          var cv = document.createElement("canvas"), q = cv.getContext("2d"), e, c = ["rgba(52,34,22,.5)", "rgba(142,104,74,.45)", "rgba(96,66,44,.5)", "rgba(168,134,100,.3)"]; cv.width = cv.height = 256; q.fillStyle = "#7e6450"; q.fillRect(0, 0, 256, 256); for (e = 0; e < 2600; e++) { q.fillStyle = c[e % 4]; q.beginPath(); q.arc(r() * 256, r() * 256, 0.6 + r() * r() * 4, 0, 7); q.fill(); }
          var t0 = new THREE.CanvasTexture(cv); t0.encoding = THREE.sRGBEncoding; t0.wrapS = t0.wrapT = THREE.RepeatWrapping; t0.anisotropy = 4; return new THREE.MeshStandardMaterial({ map: t0, roughness: 1, envMapIntensity: 0.9 }); });
    [wallM, paveM, capM, capD, soilM].forEach(function (m) { m.userData.noEnhance = true; });
    var span = span0, NA = Math.max(12, Math.round(span * T.rOut / 1.2)), stepG = this.geo("box", function () { return new THREE.BoxGeometry(1, 1, 1); });
    var stairHalfA = function (rad) { return (sW / 2 + 0.25) / rad; }, dA = function (a) { return Math.abs(((a - sA + Math.PI * 3) % (Math.PI * 2)) - Math.PI); };
    var emit = function (vs, uv, ix, m) { var gg = new THREE.BufferGeometry(); gg.setAttribute("position", new THREE.Float32BufferAttribute(vs, 3)); gg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); gg.setIndex(ix); gg.computeVertexNormals(); self.put(gg, m, o.x, base, o.z, 0, 1, 1, 1, { cast: false }); };
    /** 沿弧線的面：rows＝[[半徑, 高度]…]（由外往內）；skip(a) 為真的地方留缺口 */
    var ribbon = function (rows, m, scale, skip, wall) { var vs = [], uv = [], ix = [], q = rows.length; for (var a = 0; a <= NA; a++) { var an = T.a0 + span * a / NA, len = 0; rows.forEach(function (p, k) { if (k) len += Math.hypot(p[0] - rows[k - 1][0], p[1] - rows[k - 1][1]); var y = typeof p[1] === "function" ? p[1](an) : p[1]; vs.push(Math.cos(an) * p[0], y, Math.sin(an) * p[0]); uv.push((an - T.a0) * T.rOut / scale, (typeof p[1] === "function" ? y : len) / scale); }); if (a < NA && !(skip && skip(an + span / NA / 2))) for (var k = 0; k < q - 1; k++) { var b = a * q + k; if (wall) ix.push(b, b + q, b + 1, b + 1, b + q, b + q + 1); else ix.push(b, b + 1, b + q, b + 1, b + q + 1, b + q); } } emit(vs, uv, ix, m); };
    /** 壓頂石：一塊接一塊的長石條 */
    var caps = function (rad, y, skip) { var L = 1.15, nc = Math.round(span * rad / L); for (var c = 0; c < nc; c++) { var an = T.a0 + span * (c + 0.5) / nc; if (skip && skip(an)) continue; self.put(stepG, (c * 7 + Math.round(rad)) % 3 ? capM : capD, o.x + Math.cos(an) * rad, base + y, o.z + Math.sin(an) * rad, Math.PI / 2 - an, span * rad / nc - 0.03, 0.2, 0.5, { cast: false }); } };
    var gd = function (a, rad, d0) { var v = at(Math.cos(a) * rad, Math.sin(a) * rad); return v === v ? v : d0; }, PATH = 1.7;
    for (kt = 0; kt < T.tiers; kt++) {
      var rO = bnd[kt], rI = bnd[kt + 1], hT = tierH[kt], hB = kt ? tierH[kt - 1] : null, gap = (function (rr) { return function (a) { return dA(a) < stairHalfA(rr); }; })(rO);
      ribbon([[rO - 0.1, hT + 0.03], [rO - PATH, hT + 0.03]], paveM, 2.4);                                        // 前半：石板走道
      var rows = [[rO - PATH, hT + 0.03], [rO - PATH - 0.02, hT + 0.02]], nr = 6, d1 = (rO - PATH - rI) / nr; for (var f = 0; f < nr; f++) { rows.push([rO - PATH - d1 * (f + 0.5), hT + 0.09]); rows.push([rO - PATH - d1 * (f + 1), hT + 0.02]); }
      ribbon(rows, soilM, 1.6);                                                                                 // 後半：一畦一畦的田土
      (function (hTk, hBk) { ribbon([[rO, function () { return hTk + 0.1; }], [rO, function (a) { return (hBk != null ? hBk : Math.min(hTk - 0.4, gd(a, rO + 1, med))) - 0.5; }]], wallM, 2.4, gap, true); })(hT, hB);   // 砌石擋土牆
      caps(rO, hT + 0.12, gap);
      if (kt < T.tiers - 1 || true) { var w0 = sW / 2, pl = [[-w0, rO - PATH + 0.1], [w0, rO - PATH + 0.1], [-w0, rI + (kt < T.tiers - 1 ? 0.4 : 0)], [w0, rI + (kt < T.tiers - 1 ? 0.4 : 0)]], vs2 = [], uv2 = []; pl.forEach(function (p) { vs2.push(sx0 * p[1] - sz0 * p[0], hT + 0.13, sz0 * p[1] + sx0 * p[0]); uv2.push(p[0] / 2.4, p[1] / 2.4); }); emit(vs2, uv2, [0, 2, 1, 1, 2, 3], paveM); }      // 石階到上一層之間的石板路
    }
    // 兩側的收邊牆：從裡外較低的地面以下，蓋到比兩邊都高；山坡更高的地方，上面接岩壁補滿切口
    var rockM = mk("terrRock", function () {      // 和山坡同一套岩石畫法（世界座標三向投影），接縫看不出來
      var m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0, envMapIntensity: 0.55, side: THREE.DoubleSide });
      m.onBeforeCompile = function (sh) { sh.uniforms.hR = hU.hR; sh.vertexShader = "varying vec3 vHP; varying vec3 vHN;\n" + sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\nvHP = (modelMatrix * vec4(transformed, 1.0)).xyz; vHN = normalize(mat3(modelMatrix) * objectNormal);");
        sh.fragmentShader = "varying vec3 vHP; varying vec3 vHN; uniform sampler2D hR;\n" + sh.fragmentShader.replace("#include <map_fragment>", "{ vec3 n = abs(normalize(vHN)), w = pow(n, vec3(4.0)); w /= w.x + w.y + w.z; vec3 P = vHP / 9.0, rk = texture2D(hR, P.zy).rgb * w.x + texture2D(hR, P.xz).rgb * w.y + texture2D(hR, P.xy).rgb * w.z; rk = pow(rk, vec3(2.2)); diffuseColor.rgb = mix(rk, vec3(dot(rk, vec3(0.3, 0.6, 0.1))) * vec3(1.05, 1.0, 0.92), 0.72) * 2.5; }"); };
      m.customProgramCacheKey = function () { return "terrRock1"; }; return m; }); rockM.userData.noEnhance = true;
    [[T.a0, -1], [T.a1, 1]].forEach(function (E) {
      var ae = E[0], out = ae + E[1] * 0.012, ST = 0.5, m = Math.ceil((T.rOut - T.rIn) / ST), P = [], Q = [], j; for (j = 0; j <= m; j++) { var rj = T.rOut - (T.rOut - T.rIn) * j / m; P.push([Math.cos(ae) * rj, Math.sin(ae) * rj]); Q.push([Math.cos(out) * (rj + 0.01), Math.sin(out) * (rj + 0.01)]); }
      var h0 = tops(P), h1 = tops(Q), vs = [], uv = [], ix = [], rv = [], ru = [], ri = [], ca = Math.cos(ae), sa = Math.sin(ae);
      for (j = 0; j < m; j++) {      // 一段一段：每段的牆頂是平的，跟著那一層的高度走
        var ra = T.rOut - (T.rOut - T.rIn) * j / m, rb = T.rOut - (T.rOut - T.rIn) * (j + 1) / m, k0 = Math.min(T.tiers - 1, Math.floor((T.rOut - (ra + rb) / 2) / wB)), hT = tierH[k0], hs = [h0[j], h1[j], h0[j + 1], h1[j + 1]].filter(function (v) { return v != null; }), hi = hs.length ? Math.max.apply(null, hs) : hT, lo = Math.min(hs.length ? Math.min.apply(null, hs) : hT, hT, k0 ? tierH[k0 - 1] : hT) - 1.6, tp = hT + 0.15 + (hi > hT - 0.1 ? Math.min(1.1, Math.ceil((hi - hT + 0.25) / 0.55) * 0.55) : 0);
        var n0 = vs.length / 3; [[ra, tp], [ra, lo], [rb, tp], [rb, lo]].forEach(function (v) { vs.push(ca * v[0], v[1], sa * v[0]); uv.push(v[0] / 2.4, v[1] / 2.4); }); ix.push(n0, n0 + 1, n0 + 2, n0 + 1, n0 + 3, n0 + 2);
        self.put(stepG, (j >> 1) % 3 ? capM : capD, o.x + ca * (ra + rb) / 2, base + tp + 0.05, o.z + sa * (ra + rb) / 2, -ae, ra - rb + (j % 2 ? -0.02 : 0.01), 0.2, 0.5, { cast: false });
        var ya = Math.max(h0[j] || -99, h1[j] || -99), yb = Math.max(h0[j + 1] || -99, h1[j + 1] || -99); if (Math.max(ya, yb) > tp) { n0 = rv.length / 3; [[ra, Math.max(ya, tp) + 0.05], [ra, tp - 0.3], [rb, Math.max(yb, tp) + 0.05], [rb, tp - 0.3]].forEach(function (v) { rv.push(ca * v[0], v[1], sa * v[0]); ru.push(v[0] / 7, v[1] / 7); }); ri.push(n0, n0 + 1, n0 + 2, n0 + 1, n0 + 3, n0 + 2); }
      } emit(vs, uv, ix, wallM); if (ri.length) emit(rv, ru, ri, rockM);
    });
    // 島緣：草皮邊緣和島底岩石之間補一片岩石底板與一圈內壁，縫裡看不到天空
    (function () { var m = 72, vs = [0, 0.3, 0], uv = [0, 0], ix = [], P = [], j, a, R = o.r * 0.918; for (j = 0; j <= m; j++) { a = j / m * Math.PI * 2; vs.push(Math.cos(a) * R, 0.3 + (j % 2) * 0.05, Math.sin(a) * R); uv.push(Math.cos(a), Math.sin(a)); if (j < m) ix.push(0, j + 2, j + 1); P.push([Math.cos(a) * o.r * 0.86, Math.sin(a) * o.r * 0.86]); } emit(vs, uv, ix, rockM);
      var H = tops(P); vs = []; uv = []; ix = []; for (j = 0; j <= m; j++) { var y = H[j] == null ? 0.4 : Math.max(0.4, H[j] - 0.7); vs.push(P[j][0], y, P[j][1], P[j][0], 0.1, P[j][1]); uv.push(j, 1, j, 0); if (j < m) ix.push(j * 2, j * 2 + 2, j * 2 + 1, j * 2 + 1, j * 2 + 2, j * 2 + 3); } emit(vs, uv, ix, rockM);
      if (!NR) return; var q = NR.g.attributes.position, B = [], sc = o.r * 0.97, dp = o.depth || 70, n2 = m / 2; for (j = 0; j < n2; j++) B.push([R, 0.3]);      // 底座岩石上緣有缺口：底板往外斜斜接到每個方向最外側的岩石
      for (j = 0; j < q.count; j++) { var X = q.getX(j) * sc, Z = q.getZ(j) * sc, Y = q.getY(j) * dp + 0.4, h = Math.hypot(X, Z), c = (Math.round((Math.atan2(Z * Math.cos(1.7) - X * Math.sin(1.7), X * Math.cos(1.7) + Z * Math.sin(1.7))) / (Math.PI * 2) * n2) % n2 + n2) % n2; if (Y > -14 && h > B[c][0]) B[c] = [h, Y]; }
      vs = []; uv = []; ix = []; for (j = 0; j <= m; j++) { a = j / m * Math.PI * 2; var b0 = B[(j >> 1) % n2], b1 = B[((j + 1) >> 1) % n2], rr = Math.max(b0[0], b1[0]), yy = Math.min(b0[1], b1[1], 0.2) - 1.5; vs.push(Math.cos(a) * R * 0.99, 0.28, Math.sin(a) * R * 0.99, Math.cos(a) * Math.max(R, rr), yy, Math.sin(a) * Math.max(R, rr)); uv.push(j, 1, j, 0); if (j < m) ix.push(j * 2, j * 2 + 2, j * 2 + 1, j * 2 + 1, j * 2 + 2, j * 2 + 3); } emit(vs, uv, ix, rockM); })();
    // 最上層後面的岩壁：補滿山腳被梯田切開的斷面（底部略往前、表面有起伏，頂端貼著山的切口）
    (function () {
      var m = Math.ceil(span * T.rIn / 0.6), L = 7, P = [], j, k, vs = [], uv = [], ix = [], lo = tierH[T.tiers - 1] - 0.6; for (j = 0; j <= m; j++) { var an = T.a0 + span * j / m; P.push([Math.cos(an) * (T.rIn - 0.02), Math.sin(an) * (T.rIn - 0.02)]); }
      var H = tops(P); for (j = 0; j <= m; j++) { an = T.a0 + span * j / m; var hh = Math.max(lo + 0.7, H[j] == null ? lo : H[j]) + 0.08, edge = Math.min(1, Math.min(j, m - j) / 4); for (k = 0; k <= L; k++) { var f = k / L, y = lo + (hh - lo) * f, bump = (Math.sin(an * 31 + y * 0.9) * 0.5 + Math.sin(an * 67 - y * 1.7) * 0.3 + 0.5) * 0.34 * Math.sin(Math.min(1, f * 1.02) * Math.PI) * edge * Math.min(1, (hh - lo) / 4), rr = T.rIn - 0.02 + bump; vs.push(Math.cos(an) * rr, y, Math.sin(an) * rr); uv.push((an - T.a0) * T.rIn / 7, y / 7); if (j < m && k < L) { var q = j * (L + 1) + k; ix.push(q, q + 1, q + L + 1, q + 1, q + L + 2, q + L + 1); } } }
      emit(vs, uv, ix, rockM);
      (self.phys.camWalls || (self.phys.camWalls = [])).push(function (x, y, z) { var X = x - o.x, Z = z - o.z, R = Math.hypot(X, Z); if (R > T.rIn + 0.5) return false; var a = Math.atan2(Z, X); return a > T.a0 && a < T.a1 && y < base + (H[Math.round((a - T.a0) / span * m)] || 0) + 0.3; });      // 鏡頭不鑽進岩壁
    })();
    // 最上層後方：擋住山坡的矮牆
    (function () { var hT = tierH[T.tiers - 1], top2 = function () { return hT + 1.25; }; ribbon([[T.rIn + 0.45, top2], [T.rIn + 0.45, function () { return hT - 0.5; }]], wallM, 2.4, null, true); caps(T.rIn + 0.4, tierH[T.tiers - 1] + 1.3); })();
    // 石階：石塊踏步，兩側有收邊石
    for (var sp = 0; sp < stairProf.length - 1; sp++) { var pA = stairProf[sp], pB = stairProf[sp + 1], rise = pB[1] - pA[1]; if (Math.abs(rise) < 0.05) continue;
      var ns = Math.max(1, Math.round(Math.abs(rise) / 0.2)); for (var st = 0; st < ns; st++) { var rr4 = pA[0] + (pB[0] - pA[0]) * (st + 0.5) / ns, hh = pA[1] + rise * (st + 1) / ns, lw = Math.min(pA[1], pB[1]);
        self.put(stepG, st % 2 ? capD : capM, o.x + sx0 * rr4, base + (hh + lw) / 2 - 0.13, o.z + sz0 * rr4, Math.PI / 2 - sA, sW, hh - lw + 0.34, Math.abs(pB[0] - pA[0]) / ns + 0.02, { cast: false }); }
      if (!sp) [-1, 1].forEach(function (u) { var off = u * (sW / 2 + 0.2); self.put(stepG, capD, o.x + sx0 * T.rOut - sz0 * off, base + pB[1] - 0.15, o.z + sz0 * T.rOut + sx0 * off, Math.PI / 2 - sA, 0.5, 0.9, 0.6, { cast: false }); });
      if (sp) [-1, 1].forEach(function (u) { var rc = (pA[0] + pB[0]) / 2, off = u * (sW / 2 + 0.2); self.put(stepG, capD, o.x + sx0 * rc - sz0 * off, base + pB[1] - rise / 2 + 0.05, o.z + sz0 * rc + sx0 * off, Math.PI / 2 - sA, 0.36, Math.abs(rise) + 0.5, Math.abs(pB[0] - pA[0]) + 0.3, { cast: false }); }); }
    var ground = function (x, z) { var lx5 = x - o.x, lz5 = z - o.z, v5 = at(lx5, lz5); return v5 === v5 ? v5 + base : null; };
    return { ground: ground, base: base, med: med + base, tiers: tierH.map(function (v) { return v + base; }), grid: grid };
  };
})(window);
