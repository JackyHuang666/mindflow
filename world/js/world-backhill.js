/*!
 * MFWorld Back Hill — 各村後山（50 地圖總藍圖的「後山」浮島）
 *   c.terraceHill(o)：map_15 養生村・後山梯田藥圃。
 *     島頂＝使用者提供的 models/backhill_terrace.glb（中央岩峰＋草坡＋步道），島底＝主要浮島共用的浮島近景岩石底座。
 *     地面高度：載入時把模型的三角形逐一畫進 1.2 m 的高度格（取最高點），玩家照著模型地形走；太陡（岩峰）與島緣自動擋住。
 *     梯田：岩峰前方一個扇形區，分成數層同心弧形台地（每層高 0.6 m），擋土石牆＋石階＋每層一種藥草。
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
      var onStair = Math.abs(-lx4 * sz0 + lz4 * sx0) < sW / 2 && (lx4 * sx0 + lz4 * sz0) > 0, sh = onStair ? stairH(r4) : null;
      if (inSector(a4) && r4 <= T.rOut && r4 > T.rIn) {
        for (kt = 0; kt < T.tiers; kt++) if (r4 <= bnd[kt] && r4 > bnd[kt + 1]) { hts[i] = sh != null ? sh : tierH[kt];
          if (!onStair && (Math.abs(r4 - bnd[kt]) < cell * 0.6)) setBit(i); }   // 每層外緣（擋土牆）擋住，只能走石階
        // 扇形兩側的擋土牆
        var ed = Math.min(Math.abs(((a4 - T.a0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI), Math.abs(((a4 - T.a1 + Math.PI * 3) % (Math.PI * 2)) - Math.PI)) * r4;
        if (ed < cell * 0.7) setBit(i);
      } else if (sh != null && r4 <= T.rOut + SX) hts[i] = sh;
    }
    // 太陡的地方（岩峰）、島緣擋住
    var hsl = new Float32Array(hts);
    for (i = 0; i < n * n; i++) {
      if (hsl[i] !== hsl[i]) continue; ci = i % n; cj = Math.floor(i / n); lx4 = -half + (ci + 0.5) * cell; lz4 = -half + (cj + 0.5) * cell;
      if (Math.hypot(lx4, lz4) > o.r * 0.92) { setBit(i); continue; }
      var mxd = 0; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (dv) { var c2 = ci + dv[0], c3 = cj + dv[1]; if (c2 < 0 || c3 < 0 || c2 >= n || c3 >= n) return; var v2 = hsl[c3 * n + c2]; if (v2 === v2) mxd = Math.max(mxd, Math.abs(v2 - hsl[i])); });
      if (mxd > cell * 0.75 && !(inSector(ang(lx4, lz4)) && Math.hypot(lx4, lz4) <= T.rOut + SX + 1.3)) setBit(i);   // 坡度約 37° 以上
    }
    var W = new Float32Array(n * n); for (i = 0; i < n * n; i++) W[i] = hts[i] === hts[i] ? hts[i] + base : NaN;
    var grid = this.phys.addGridObstacle({ x: o.x, z: o.z, rot: 0, n: n, cell: cell, half: half, bits: bits, hts: W, floor: base, base: base - 1, top: base + 200, tag: "backHill" });
    // ── 模型（島頂） ──
    var m0 = mesh.material, mat = m0.clone(); if (mat.map) { mat.map.encoding = THREE.sRGBEncoding; mat.map.anisotropy = 4; }
    mat.roughness = 0.95; mat.metalness = 0; mat.envMapIntensity = 0.4; if (mat.normalScale) mat.normalScale.set(0.8, 0.8);
    var top = new THREE.Mesh(g, mat); top.position.set(o.x, base, o.z); top.receiveShadow = true; top.castShadow = !this.phone; this.live.add(top);
    // ── 島底：浮島近景岩石底座 ──
    var NR = this.nearRock && this.nearRock();
    if (NR) { var gI = NR.g.clone(), cI = new Float32Array(gI.attributes.position.count * 3), tY = base + 0.4; for (i = 0; i < cI.length; i += 3) cI[i] = tY + 6;
      gI.setAttribute("color", new THREE.BufferAttribute(cI, 3)); this.put(gI, NR.m, o.x, base + 0.4, o.z, 1.7, o.r * 0.97, (o.depth || 70), o.r * 0.97, { cast: false }); }
    this.phys.solids.push({ x: o.x, z: o.z, rx: o.r, rz: o.r, top: base + 0.4, bottom: base - (o.depth || 70) });   // 鏡頭碰撞：只到岩石頂（島頂地形起伏大，用平均高度會把鏡頭擠到角色身上）
    // ── 梯田的外觀 ──
    var r = rng(1515), stoneM = this.triRock ? this.triRock({}) : "rockDark", soilM = this.mats.terrSoil || (this.mats.terrSoil = new THREE.MeshStandardMaterial({ color: this.lin("#5b4330"), roughness: 1 }));
    var span = ((T.a1 - T.a0) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2), NA = Math.max(12, Math.round(span * T.rOut / 1.2));
    var stairHalfA = function (rad) { return (sW / 2 + 0.25) / rad; };
    var dA = function (a) { return Math.abs(((a - sA + Math.PI * 3) % (Math.PI * 2)) - Math.PI); };
    var addMesh = function (verts, ix, m, uvS) { var gg = new THREE.BufferGeometry(); gg.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3)); var uv = []; for (var q4 = 0; q4 < verts.length; q4 += 3) uv.push(verts[q4] / (uvS || 4), verts[q4 + 2] / (uvS || 4) + verts[q4 + 1] / (uvS || 4)); gg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); gg.setIndex(ix); gg.computeVertexNormals(); self.put(gg, m, o.x, base, o.z, 0, 1, 1, 1, { cast: false }); };
    for (kt = 0; kt < T.tiers; kt++) {
      var rO = bnd[kt] - 0.25, rI = bnd[kt + 1] + (kt === T.tiers - 1 ? 0 : 0.05), hT = tierH[kt], hB = kt ? tierH[kt - 1] : null, vt = [], ix = [], wv = [], wi = [];
      for (var s2 = 0; s2 <= NA; s2++) { var a5 = T.a0 + span * s2 / NA, ca = Math.cos(a5), sa = Math.sin(a5); vt.push(ca * rO, hT + 0.02, sa * rO, ca * rI, hT + 0.02, sa * rI); if (s2 < NA) { var b0 = s2 * 2; ix.push(b0, b0 + 2, b0 + 1, b0 + 1, b0 + 2, b0 + 3); } }
      addMesh(vt, ix, soilM, 3);
      // 擋土牆：從這層頂部往下到外面那層（最外層到模型地面），石階處留缺口
      for (s2 = 0; s2 <= NA; s2++) { a5 = T.a0 + span * s2 / NA; ca = Math.cos(a5); sa = Math.sin(a5); var low = hB != null ? hB - 0.2 : Math.min(hT - 0.6, (function () { var v3 = at(ca * (bnd[0] + 1), sa * (bnd[0] + 1)); return v3 === v3 ? v3 : med; })()) - 0.4;
        wv.push(ca * bnd[kt], hT + 0.18, sa * bnd[kt], ca * bnd[kt], low, sa * bnd[kt]); if (s2 < NA && dA(a5 + span / NA / 2) > stairHalfA(bnd[kt])) { b0 = s2 * 2; wi.push(b0, b0 + 1, b0 + 2, b0 + 1, b0 + 3, b0 + 2); } }
      addMesh(wv, wi, stoneM, 3);
      // 牆頂壓石
      for (s2 = 0; s2 < NA; s2 += 1) { a5 = T.a0 + span * (s2 + 0.5) / NA; if (dA(a5) < stairHalfA(bnd[kt])) continue; var sz = 0.35 + r() * 0.25; self.put(self.geo("pebble", function () { return new THREE.IcosahedronGeometry(1, 0); }), stoneM, o.x + Math.cos(a5) * bnd[kt], base + hT + 0.1, o.z + Math.sin(a5) * bnd[kt], r() * 6, sz * 1.3, sz * 0.6, sz, { cast: false }); }
      // 扇形兩側的牆
      [T.a0, T.a1].forEach(function (ae) { var sv = [], si = []; for (var q5 = 0; q5 <= 6; q5++) { var rr3 = rO + 0.25 - (rO + 0.25 - rI) * q5 / 6, g3 = at(Math.cos(ae) * rr3, Math.sin(ae) * rr3); g3 = g3 === g3 ? Math.min(g3, hT) - 0.4 : hT - 1; sv.push(Math.cos(ae) * rr3, hT + 0.18, Math.sin(ae) * rr3, Math.cos(ae) * rr3, g3, Math.sin(ae) * rr3); if (q5 < 6) si.push(q5 * 2, q5 * 2 + 1, q5 * 2 + 2, q5 * 2 + 1, q5 * 2 + 3, q5 * 2 + 2); } addMesh(sv, si, stoneM, 3); });
    }
    // 石階
    var stepG = this.geo("box", function () { return new THREE.BoxGeometry(1, 1, 1); });
    for (var sp = 0; sp < stairProf.length - 1; sp++) { var pA = stairProf[sp], pB = stairProf[sp + 1], rise = pB[1] - pA[1]; if (Math.abs(rise) < 0.05) continue;
      var ns = Math.max(1, Math.round(Math.abs(rise) / 0.2)); for (var st = 0; st < ns; st++) { var rr4 = pA[0] + (pB[0] - pA[0]) * (st + 0.5) / ns, hh = pA[1] + rise * (st + 1) / ns;
        self.put(stepG, stoneM, o.x + sx0 * rr4, base + (hh + Math.min(pA[1], pB[1])) / 2 - 0.15, o.z + sz0 * rr4, Math.PI / 2 - sA, sW, hh - Math.min(pA[1], pB[1]) + 0.3, Math.abs(pB[0] - pA[0]) / ns + 0.05, { cast: false }); } }
    // 藥草：每層一種，沿弧線種兩排
    var herbG = this.geo("herbX", function () {   // 三片交叉的葉片卡
      var pv = [], uv = [], ix = []; for (var q7 = 0; q7 < 3; q7++) { var a7 = q7 * Math.PI / 3, c7 = Math.cos(a7) * 0.5, s7 = Math.sin(a7) * 0.5, b7 = q7 * 4;
        pv.push(-c7, 0, -s7, c7, 0, s7, c7, 1, s7, -c7, 1, -s7); uv.push(0, 0, 1, 0, 1, 1, 0, 1); ix.push(b7, b7 + 1, b7 + 2, b7, b7 + 2, b7 + 3); }
      var gg = new THREE.BufferGeometry(); gg.setAttribute("position", new THREE.Float32BufferAttribute(pv, 3)); gg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); gg.setIndex(ix); gg.computeVertexNormals(); return gg; });
    var HERB = [["#8fd18a", 0.55, "薄荷"], ["#b49be6", 0.75, "薰衣草"], ["#f0b04a", 0.6, "金盞花"], ["#d6e07a", 0.9, "艾草"]];
    var herbMat = function (c) { var key = "herb" + c; if (self.mats[key]) return self.mats[key]; var m = self.mat("leafCard").clone(); m.color = self.lin(c); m.side = THREE.DoubleSide; return (self.mats[key] = m); };
    for (kt = 0; kt < T.tiers; kt++) {
      var hb = HERB[kt % HERB.length], hm = herbMat(hb[0]), rows = [bnd[kt] - wB * 0.33, bnd[kt] - wB * 0.7];
      rows.forEach(function (rw) { var nh = Math.floor(span * rw / 0.9); for (var q6 = 0; q6 <= nh; q6++) { var a6 = T.a0 + span * q6 / nh + (r() - 0.5) * 0.01; if (dA(a6) < stairHalfA(rw) + 0.02 || q6 === 0 || q6 === nh || (T.clear && kt === 0 && a6 > T.clear[0] && a6 < T.clear[1])) continue; var hs = hb[1] * (0.8 + r() * 0.4);
        self.put(herbG, hm, o.x + Math.cos(a6) * rw, base + tierH[kt] + 0.02, o.z + Math.sin(a6) * rw, r() * 6, hs * 1.1, hs, hs * 1.1, { cast: false }); } });
    }
    var ground = function (x, z) { var lx5 = x - o.x, lz5 = z - o.z, v5 = at(lx5, lz5); return v5 === v5 ? v5 + base : null; };
    return { ground: ground, base: base, med: med + base, tiers: tierH.map(function (v) { return v + base; }), grid: grid };
  };
})(window);
