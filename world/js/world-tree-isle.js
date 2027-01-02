/*!
 * MFWorld Tree Isle — 世界樹＋浮島（使用者提供的「世界樹與浮島.glb」，2026-12-24 替換舊世界樹與舊浮島）
 *   c.worldTreeIsle({ x, z, y, rot, from:[x, z] })（公尺；y＝模型 0 的世界高度；from＝橋從哪裡接過來）。模型是實際公尺比例，不縮放。
 *   模型：models/world_tree_isle.glb＝樹＋浮島一體的網格「世界樹」、一樓～七樓圓形樓板（半徑 15）、觀景台平台（半徑 22.5）、柵欄、光條。
 *     1F 在島面以下（地下大廳）；島面和 1F 之間用傳送門進出；電梯（模型 x 13.25）從 1F 直達觀景台。
 *   碰撞：載入時把樹的三角形畫進直向剖面（每格記錄所有上下表面），由此算出島面高度、陡坡、各樓層樹幹擋住的地方，不需要另外的碰撞檔。
 *   回傳 { W(mx, mz)（模型 → 世界）, ground(mx, mz)（世界高度）, land:{ x, z, y }（橋的落點）, lift, stats }
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld; if (!NS || !NS.Ctx) return; var P = NS.Ctx.prototype;
  var FL = [["1F 品質認證委員會", 0.889], ["2F 營運市場中心", 10.988], ["3F 內容傳播中心", 21.239], ["4F 課程研發中心", 31.307], ["5F 研發實驗室", 41.364], ["6F 品牌總策劃", 51.485], ["7F 晁海總院", 61.694]], DECK = 71.572, RF = 15, RD = 22.5;
  var SH = { x: 13.25, z: 0, r: 1.5 };                 // 電梯（取代模型裡的實心電梯方塊）
  // 水源（世界座標，公尺）：樹旁的池塘 → 沿模型原本的溪溝流到西側島緣 → 瀑布落到岩台 → 再落進下方的土地
  var SRC = { lv: 48.8, pond: [[127, -333], [140, -339], [150, -343], [159, -338], [163, -328], [162, -311], [158, -298], [151, -289.5], [142, -286], [131, -288], [122.5, -293.5], [117.5, -302], [118.5, -314], [121, -326]],
    river: [[121, -302], [115, -299.5], [109, -296.8], [102.5, -293], [96, -289], [89.6, -284.7]], ry: [48.8, 48.75, 48.3, 47, 45.7, 44.7], w: 5.5, ang: Math.atan2(0.52, -0.854) };
  var LAND = { a: 60.37 * Math.PI / 180, r: 113.75 };          // 橋的落點（模型角度、距離）
  // 傳送門（模型 [x, z]）：島面樹幹正前方 ↔ 1F 地下大廳
  var GATE = { out: [10.6, 57], outTo: [10.9, 61], in: [0, 11.5], inTo: [0, 7] };

  P.worldTreeIsle = function (o) {
    var THREE = this.THREE, self = this, ph = this.phys, g = this.art && this.art.worldIsle; if (!g) return null;
    var rot = o.rot || 0, oy = o.y, c = Math.cos(rot), s = Math.sin(rot), W = function (mx, mz) { return [o.x + mx * c + mz * s, o.z - mx * s + mz * c]; };
    var tree = null, slabs = []; g.updateMatrixWorld(true);
    g.traverse(function (m) { if (!m.isMesh) return; if (m.name === "世界樹") tree = m; else slabs.push(m); });
    if (!tree) return null;
    // ── 0. 水源：把模型裡畫上去的水潭、溪溝往下壓成真的河床（後面的碰撞也用壓過的形狀） ──
    var water = !!(o.water && this.realSheet && this.smoothPoly), srcE = null, lake = null;
    if (water) {
      lake = this.smoothPoly(SRC.pond); var RV = SRC.river, pe = this.polyEdge, at = tree.geometry.attributes.position, vw = new THREE.Vector3();
      srcE = function (x, z) {   // 到水邊的距離、這裡的水面高度
        var e = pe(lake, x, z), y = SRC.lv; for (var k = 0; k < RV.length - 1; k++) { var ax = RV[k][0], az = RV[k][1], bx = RV[k + 1][0] - ax, bz = RV[k + 1][1] - az, u = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz))), d = Math.hypot(x - ax - bx * u, z - az - bz * u) - SRC.w / 2; if (d < e) { e = d; y = SRC.ry[k] + (SRC.ry[k + 1] - SRC.ry[k]) * u; } } return { e: e, y: y };
      };
      if (!g._srcCut) { g._srcCut = true; var ox = o.x, oz = o.z;
        for (var q0 = 0; q0 < at.count; q0++) { vw.fromBufferAttribute(at, q0).applyMatrix4(tree.matrixWorld); var wy = vw.y + oy; if (wy < 41 || wy > 64) continue; var wp = [ox + vw.x * c + vw.z * s, oz - vw.x * s + vw.z * c], E0 = srcE(wp[0], wp[1]); if (E0.e > 5) continue;
          var bed = E0.y - 1.2, kb = Math.max(0, Math.min(1, (E0.e - 1.2) / 3.8)); kb = kb * kb * (3 - 2 * kb); if (wy > bed) at.setY(q0, at.getY(q0) - (wy - bed) * (1 - kb)); }
        at.needsUpdate = true; }
    }
    // ── 1. 直向剖面：每格（1 公尺）記錄樹與浮島網格的所有表面 [高度, 朝上 1／朝下 -1] ──
    var C = 1, N = 262, H = N * C / 2, cols = new Array(N * N), p = tree.geometry.attributes.position, ix = tree.geometry.index, nt = (ix ? ix.count : p.count) / 3, V = new Float32Array(p.count * 3), v3 = new THREE.Vector3(), i, j, q, t;
    var M0 = tree.matrixWorld.clone(); for (i = 0; i < p.count; i++) { v3.fromBufferAttribute(p, i).applyMatrix4(M0); V[i * 3] = v3.x; V[i * 3 + 1] = v3.y; V[i * 3 + 2] = v3.z; }
    // half：格子邊長；樓層要細一點，所以寫成函式（範圍 h、格長 cc）
    var raster = function (cc, n, h) {
      var out = new Array(n * n);
      for (t = 0; t < nt; t++) {
        var A = (ix ? ix.getX(t * 3) : t * 3) * 3, B = (ix ? ix.getX(t * 3 + 1) : t * 3 + 1) * 3, D = (ix ? ix.getX(t * 3 + 2) : t * 3 + 2) * 3;
        var ax = V[A], az = V[A + 2], bx = V[B], bz = V[B + 2], dx = V[D], dz = V[D + 2], det = (bz - dz) * (ax - dx) + (dx - bx) * (az - dz); if (Math.abs(det) < 1e-9) continue;
        var up = det > 0 ? -1 : 1;                       // 投影面積的正負＝三角形朝下或朝上（下面會用中心柱自動校正）
        var i0 = Math.max(0, Math.ceil((Math.min(ax, bx, dx) + h) / cc - 0.5)), i1 = Math.min(n - 1, Math.floor((Math.max(ax, bx, dx) + h) / cc - 0.5)), j0 = Math.max(0, Math.ceil((Math.min(az, bz, dz) + h) / cc - 0.5)), j1 = Math.min(n - 1, Math.floor((Math.max(az, bz, dz) + h) / cc - 0.5));
        for (var jj = j0; jj <= j1; jj++) for (var ii = i0; ii <= i1; ii++) {
          var X = -h + (ii + 0.5) * cc, Z = -h + (jj + 0.5) * cc, l1 = ((bz - dz) * (X - dx) + (dx - bx) * (Z - dz)) / det, l2 = ((dz - az) * (X - dx) + (ax - dx) * (Z - dz)) / det, l3 = 1 - l1 - l2; if (l1 < 0 || l2 < 0 || l3 < 0) continue;
          var k = jj * n + ii; (out[k] || (out[k] = [])).push([l1 * V[A + 1] + l2 * V[B + 1] + l3 * V[D + 1], up]);
        }
      }
      for (var z2 = 0; z2 < out.length; z2++) if (out[z2]) out[z2].sort(function (a, b) { return a[0] - b[0]; });
      return out;
    };
    cols = raster(C, N, H);
    var mid = cols[(N >> 1) * N + (N >> 1)], sg = mid && mid[0][1] === -1 ? 1 : -1;   // 最底下那一面一定朝下
    var solid = function (col, y) { if (!col) return false; for (var a = 0; a < col.length; a++) if (col[a][0] > y) return col[a][1] * sg === 1; return false; };   // 往上第一個面朝上＝在實心裡
    // ── 2. 島面：最高的「朝上、上方有 2.2 公尺淨空、低於 30」的面；樹幹範圍內（r < 15）交給各樓層 ──
    var G = new Float32Array(N * N).fill(NaN), rr = new Float32Array(N * N);
    for (q = 0; q < N * N; q++) { var mx = -H + (q % N + 0.5) * C, mz = -H + (Math.floor(q / N) + 0.5) * C, col = cols[q]; rr[q] = Math.hypot(mx, mz); if (!col) continue;
      for (i = col.length - 1; i >= 0; i--) if (col[i][1] * sg === 1 && col[i][0] < 30 && col[i][0] > -30 && (i === col.length - 1 || col[i + 1][0] - col[i][0] > 2.2)) { G[q] = col[i][0]; break; } }
    // ── 2a. 島面整理（world-tree-ground.js）：石頭壓平、樹根保留；被新草地蓋住的模型三角形拿掉。只算一次，重進地圖沿用 ──
    var GS = null; if (NS.isleShape && this.realTex) {
      var toL = function (a, b) { var p2 = W(a, b), e2 = srcE(p2[0], p2[1]); return { e: e2.e, y: e2.y - oy }; }, inv = M0.clone().invert(), at2 = tree.geometry.attributes.position, first = !g._isle; GS = g._isle || (g._isle = NS.isleShape(THREE, G, N, C, H, water ? toL : null));
      if (first) {
        var hid = new Uint8Array(p.count); for (i = 0; i < p.count; i++) { var kx = Math.floor((V[i * 3] + H) / C), kz = Math.floor((V[i * 3 + 2] + H) / C), kq = kz * N + kx; if (kx < 1 || kz < 1 || kx > N - 2 || kz > N - 2 || !GS.land[kq] || GS.root[kq] || Math.hypot(V[i * 3], V[i * 3 + 2]) < 22) continue; var yb = GS.B[kq], rm = GS.rim[kq], yv = V[i * 3 + 1]; if (yv > 40) continue;
          if (yv > yb + 0.3 || (rm >= 6 && yv > yb - 2.5)) { V[i * 3 + 1] = Math.min(yv, yb - (rm >= 5 ? 0.3 : 0.05)); v3.set(V[i * 3], V[i * 3 + 1], V[i * 3 + 2]).applyMatrix4(inv); at2.setXYZ(i, v3.x, v3.y, v3.z); if (rm >= 7) hid[i] = 1; } }
        at2.needsUpdate = true; var ks2 = []; for (i = 0; i < nt; i++) { var a3 = ix.getX(i * 3), b3 = ix.getX(i * 3 + 1), c3 = ix.getX(i * 3 + 2); if (!(hid[a3] && hid[b3] && hid[c3])) ks2.push(a3, b3, c3); } tree.geometry.setIndex(ks2); ix = tree.geometry.index; nt = ks2.length / 3;
        cols = raster(C, N, H); for (q = 0; q < N * N; q++) { G[q] = NaN; col = cols[q]; if (!col) continue; for (i = col.length - 1; i >= 0; i--) if (col[i][1] * sg === 1 && col[i][0] < 30 && col[i][0] > -30 && (i === col.length - 1 || col[i + 1][0] - col[i][0] > 2.2)) { G[q] = col[i][0]; break; } }
      }
      for (q = 0; q < N * N; q++) if (GS.land[q] && GS.rim[q] >= 4 && rr[q] > 15.5 && (!GS.root[q] || G[q] < GS.B[q])) G[q] = GS.B[q] + 0.05;
      var PR = GS.pier, onP = function (k, m) { if (!PR) return false; var ex = -H + (k % N + 0.5) * C - PR.a, ez = -H + (Math.floor(k / N) + 0.5) * C - PR.b, u = ex * PR.dx + ez * PR.dz, v = Math.abs(ex * PR.dz - ez * PR.dx); return u > -1.4 && u < PR.len - 0.7 - m && v < PR.w / 2 - m; };
      if (PR) for (q = 0; q < N * N; q++) if (onP(q, 0)) G[q] = PR.y;
    }
    var F2 = FL[1][1];
    for (q = 0; q < N * N; q++) if (rr[q] < 14.6) G[q] = NaN;
    // 島緣的橋頭：橋面下方的地形不擋人。回傳 (x, z) 在通道裡時的橋面高度，不在＝null
    var LN = [], line = function (a, b, hw) { LN.push([a, b, hw]); }, lane = function (x, z) { for (var k = 0; k < LN.length; k++) { var a = LN[k][0], b = LN[k][1], ex = b[0] - a[0], ez = b[1] - a[1], u = ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez); if (u < 0 || u > 1) continue; if (Math.hypot(x - a[0] - ex * u, z - a[1] - ez * u) < LN[k][2]) return a[2] + (b[2] - a[2]) * u; } return null; };
    var bad = new Uint8Array(N * N), NB = [1, -1, N, -N];
    for (q = 0; q < N * N; q++) { if (G[q] !== G[q]) continue; var m1 = 0, edge = false;
      for (i = 0; i < 4; i++) { var g2 = G[q + NB[i]]; if (g2 !== g2) edge = true; else m1 = Math.max(m1, Math.abs(g2 - G[q])); }
      if (edge || m1 > C * 0.85) bad[q] = 1; var px = -H + (q % N + 0.5) * C, pz = -H + (Math.floor(q / N) + 0.5) * C; if (water ? srcE(W(px, pz)[0], W(px, pz)[1]).e < 1.2 : Math.hypot(px + 50, pz - 30) < 24) bad[q] = 1; }
    if (GS) for (q = 0; q < N * N; q++) if (onP(q, 0.35) || (GS.dist[q] < 1.8 && !GS.root[q] && !(water && GS.shoreE[q] < 0.6))) bad[q] = 0;   // 小路與木棧台一定走得通
    // 從橋的落點往外走：走不到的地方（石頭頂、樹根頂）一律擋住
    var cellOf = function (x, z) { return Math.floor((z + H) / C) * N + Math.floor((x + H) / C); }, L0 = [Math.cos(LAND.a) * LAND.r, Math.sin(LAND.a) * LAND.r], seen = new Uint8Array(N * N), st = [cellOf(L0[0], L0[1])]; seen[st[0]] = 1;
    while (st.length) { q = st.pop(); for (i = 0; i < 4; i++) { var nq = q + NB[i]; if (nq < 0 || nq >= N * N || seen[nq] || bad[nq] || G[nq] !== G[nq] || Math.abs(G[nq] - G[q]) > C * 0.9) continue; seen[nq] = 1; st.push(nq); } }
    var ly = G[cellOf(L0[0], L0[1])];
    if (o.from) { var fx = o.from[0] - o.x, fz = o.from[1] - o.z, fm = [fx * c - fz * s, fx * s + fz * c], fl = Math.hypot(L0[0] - fm[0], L0[1] - fm[1]); line([fm[0] - (L0[0] - fm[0]) / fl * 8, fm[1] - (L0[1] - fm[1]) / fl * 8, ly], [L0[0] + (L0[0] - fm[0]) / fl * 2, L0[1] + (L0[1] - fm[1]) / fl * 2, ly], 4.6); }
    var bits = new Uint8Array(Math.ceil(N * N / 8)), hts = new Float32Array(N * N).fill(NaN), set = function (B2, k) { B2[k >> 3] |= 1 << (k & 7); }, walk = 0;
    for (q = 0; q < N * N; q++) { if (G[q] === G[q]) hts[q] = G[q] + oy; if (rr[q] >= 14.6 && !seen[q] && cols[q]) {   /* 島外的空中不算障礙（光梯、橋、鏡頭都會用到；那裡沒有地面，本來就走不過去） */ var dk = lane(-H + (q % N + 0.5) * C, -H + (Math.floor(q / N) + 0.5) * C); if (dk == null) set(bits, q); else hts[q] = NaN;   /* 橋的通道裡只用橋面高度：島緣岩石的高點不當地面，也不當成頭頂的障礙 */ } if (seen[q] && rr[q] >= 15) walk++; }
    ph.addGridObstacle({ x: o.x, z: o.z, rot: rot, n: N, cell: C, half: H, bits: bits, hts: hts, floor: oy + F2, base: oy - 30, top: oy + 19, solidEdge: true, tag: "treeIsle" });   // solidEdge：島緣內插時維持自己的高度（原本會往 2F 樓板高度翹起來）
    // ── 3. 各樓層：樓板範圍內，樹幹實心的地方與樓板邊緣擋住；電梯洞口沒有地面 ──
    var fine = raster(0.5, 96, 24), area = [], floorGrid = function (y, R, tag) {
      var n = 96, cc = 0.5, h = 24, b = new Uint8Array(n * n / 8), ht = new Float32Array(n * n).fill(NaN), free = new Uint8Array(n * n), a = 0;
      for (var k = 0; k < n * n; k++) { var X = -h + (k % n + 0.5) * cc, Z = -h + (Math.floor(k / n) + 0.5) * cc, r = Math.hypot(X, Z), dS = Math.hypot(X - SH.x, Z - SH.z);
        if (r > R + 0.6) continue;
        var bl = solid(fine[k], y + 0.5) || solid(fine[k], y + 1.0) || solid(fine[k], y + 1.7) || (r > R - 0.6 && dS > SH.r + 0.4);
        if (r <= R && dS > SH.r - 0.35) ht[k] = y + oy;
        if (bl) set(b, k); else free[k] = 1; }
      // 從電梯口走得到的範圍（統計用；觀景台被樹幹隔開的地方不算）
      var s0 = Math.floor((SH.z + h) / cc) * n + Math.floor((SH.x + h) / cc), sn = new Uint8Array(n * n), sk = [s0]; sn[s0] = 1;
      while (sk.length) { var e = sk.pop(); a++; [1, -1, n, -n].forEach(function (d) { var f = e + d; if (!sn[f] && free[f]) { sn[f] = 1; sk.push(f); } }); }
      area.push(Math.round(a * cc * cc));
      ph.addGridObstacle({ x: o.x, z: o.z, rot: rot, n: n, cell: cc, half: h, bits: b, hts: ht, floor: oy + y, base: oy + y, top: oy + y + 2.4, tag: tag });
    };
    FL.forEach(function (f, k) { floorGrid(f[1], RF, "treeFloor" + (k + 1)); });
    floorGrid(DECK, RD, "treeDeck");
    // ── 4. 外觀：樓板與樹在電梯井的位置開圓洞；手機貼圖縮小 ──
    var sp = W(SH.x, SH.z), cut = function (m) {
      if (m._shaft) return; m._shaft = true;
      m.onBeforeCompile = function (sh) {
        sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vShW;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvShW = (modelMatrix * vec4(position, 1.0)).xyz;");
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vShW;").replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\nif (vShW.y > " + (oy + 1.2).toFixed(2) + " && vShW.y < " + (oy + DECK + 0.3).toFixed(2) + " && distance(vShW.xz, vec2(" + sp[0].toFixed(3) + ", " + sp[1].toFixed(3) + ")) < " + (SH.r + 0.1).toFixed(2) + ") discard;");
      };
      m.customProgramCacheKey = function () { return "treeshaft"; };
    };
    // 窗外真實景觀（使用者規則：2～7F 的窗戶都要看得到真實的 3D 學院）：鏡頭在有裝潢的樓層裡時，半徑 48 公尺內、島面以上的樹幹與樹根不畫，樹皮背面也不畫，
    //   窗洞就直接看到戶外；鏡頭在外面時樹幹照常。新樓層裝潢好後，把樓層序號加進 VIEW（該層牆面要自己封住窗戶以外的地方）。
    //   樹幹佔掉的地面用周圍走得到的島面高度補滿（gh），高過它的樹幹、樹根才不畫，往下看才不會破洞。
    var RS = 64, RC = 54, gh = new Float32Array(N * N).fill(NaN), todo = [], cap = function (k) { return 3.5 + Math.max(0, rr[k] - 16) * 0.24; }, wet = new Uint8Array(N * N), shoreE = new Float32Array(N * N).fill(99), shoreY = new Float32Array(N * N);   // cap：越靠近樹心越低，不會高過 2F 地板
    for (q = 0; q < N * N; q++) { if (water && rr[q] < RS + 6 && (function () { var p = W(-H + (q % N + 0.5) * C, -H + (Math.floor(q / N) + 0.5) * C); var E = srcE(p[0], p[1]); shoreE[q] = E.e; shoreY[q] = E.y - oy; return E.e < 0.5; })()) { wet[q] = 1; gh[q] = 20; continue; } if (rr[q] > RS + 4) { gh[q] = G[q] === G[q] ? G[q] : 0; continue; } if (seen[q] && G[q] < cap(q)) gh[q] = G[q]; else todo.push(q); }
    for (var left = todo; left.length;) { var nx = [], put = []; left.forEach(function (k) { var a = 0, n = 0; [1, -1, N, -N, N + 1, N - 1, -N + 1, -N - 1].forEach(function (d) { var h = gh[k + d]; if (h === h && !wet[k + d] && rr[k + d] <= RS + 4) { a += h; n++; } }); if (n) put.push([k, a / n]); else nx.push(k); }); if (!put.length) break; put.forEach(function (e) { gh[e[0]] = e[1]; }); left = nx; }
    for (i = 0; i < 40; i++) todo.forEach(function (k) { var a = 0, n = 0; NB.forEach(function (d) { var h = gh[k + d]; if (h === h && !wet[k + d] && rr[k + d] <= RS + 4) { a += h; n++; } }); if (n) gh[k] = Math.min(cap(k), a / n); });   // 補的地方抹平
    for (q = 0; q < N * N; q++) if (shoreE[q] < 9 && !wet[q] && gh[q] === gh[q]) { var sk0 = Math.max(0, Math.min(1, (shoreE[q] + 0.5) / 9)); sk0 = sk0 * sk0 * (3 - 2 * sk0); gh[q] = shoreY[q] - 0.5 + (gh[q] - shoreY[q] + 0.5) * sk0; }   // 岸邊：順著坡度平滑沒入水面
    var ghT = new THREE.DataTexture(new Uint8Array(gh.map(function (v) { return Math.max(0, Math.min(255, ((v === v ? v : 0) + 14) * 10.2)); })), N, N, THREE.LuminanceFormat, THREE.UnsignedByteType); ghT.magFilter = ghT.minFilter = THREE.LinearFilter; ghT.unpackAlignment = 1;   // −14～11 公尺
    ghT.needsUpdate = true;
    var fillM = (function () {
      var ps = [], uv = [], id = [], mp = {}, ix2 = [], vt = function (a, b) { var k = b * N + a; if (mp[k] == null) { mp[k] = ps.length / 3; ps.push(-H + (a + 0.5) * C, wet[k] ? shoreY[k] - 0.9 : gh[k] - (rr[k] > RC - 2 ? 0.35 : 0.06), -H + (b + 0.5) * C); uv.push(a / 7, b / 7); } return mp[k]; };
      for (var b = 1; b < N - 1; b++) for (var a = 1; a < N - 1; a++) { var k = b * N + a; if (rr[k] > RS || rr[k] < 12 || (wet[k] && wet[k + 1] && wet[k + N] && wet[k + N + 1])) continue; ix2.push(vt(a, b), vt(a, b + 1), vt(a + 1, b), vt(a + 1, b), vt(a, b + 1), vt(a + 1, b + 1)); }
      var ge = new THREE.BufferGeometry(); ge.setAttribute("position", new THREE.Float32BufferAttribute(ps, 3)); ge.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); ge.setIndex(ix2); ge.computeVertexNormals();
      var cv = document.createElement("canvas"), n = cv.width = cv.height = 256, x = cv.getContext("2d"), sd = 7, rnd = function () { sd = sd * 16807 % 2147483647; return sd / 2147483647; }; x.fillStyle = "#5d6a2a"; x.fillRect(0, 0, n, n); for (var u = 0; u < 5200; u++) { x.fillStyle = "hsla(" + (60 + rnd() * 26) + "," + (34 + rnd() * 20) + "%," + (18 + rnd() * 24) + "%,.5)"; x.beginPath(); x.arc(rnd() * n, rnd() * n, 0.8 + rnd() * 3.4, 0, 6.2832); x.fill(); }
      var tx = new THREE.CanvasTexture(cv); tx.encoding = THREE.sRGBEncoding; tx.wrapS = tx.wrapT = THREE.RepeatWrapping; var m = new THREE.Mesh(ge, new THREE.MeshStandardMaterial({ map: tx, roughness: 1, envMapIntensity: 0.4 })); m.name = "treeGroundFill"; m.material.emissive.set(0xffffff); m.material.emissiveMap = tx; (self.todHooks || (self.todHooks = [])).push(function (T) { m.material.emissiveIntensity = 0.26 * (1 - 0.55 * ((T && T.night) || 0)); }); m.position.set(o.x, oy, o.z); m.rotation.y = rot; m.visible = false; m.receiveShadow = true; self.live.add(m); return m;
    })();
    var dsT = function () { if (g._dsT) return g._dsT; var d = new Uint8Array(N * N * 3); for (var k = 0; k < N * N; k++) { d[k * 3] = Math.max(0, 1 - GS.dist[k] / 6) * 255; d[k * 3 + 1] = Math.max(0, Math.min(1, GS.shoreE[k] / 12)) * 255; } var t = new THREE.DataTexture(d, N, N, THREE.RGBFormat, THREE.UnsignedByteType); t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return g._dsT = t; };   // R＝離小路、G＝離水邊
    // 樹幹的樹皮：整棵樹共用 world-tree-bark.js（不貼圖、不重複、轉角接得起來）。dkW＝套用程度：離地 0.5～2.2 公尺漸變，根部外圍與島面維持模型原貼圖；
    //   朝上的根面改用「由樹心往外」的木紋方向；dkH＝高低，順便做凹凸
    var TB = NS.treeBark(this.low || this.phone), DKF = TB.fn + "\nvarying vec3 vTbN;" + (GS ? NS.isleGrass(this, dsT()).fn : ""),
      DKM = "float dkW = 0.0, dkH = 0.0; { float tR = length(vShL.xz), tG = texture2D(uGh, vShL.xz / " + (2 * H).toFixed(1) + " + 0.5).r * 25.0 - 14.0; if (tR < 66.0 && vShL.y > -3.0) dkW = smoothstep(0.5, 2.2 + 1.2 * smoothstep(40.0, 60.0, tR), vShL.y - tG + 1.4 * (tbN(vShL * 0.45) - 0.5)) * (1.0 - smoothstep(52.0, 64.0, tR + 5.0 * (tbN(vShL * 0.3 + 5.0) - 0.5)));\n " + (GS ? "if (dkW < 1.0) { float gu = smoothstep(0.42, 0.72, normalize(vTbN).y) * smoothstep(-22.0, -17.0, vShL.y); if (tR < 66.0 && vShL.y > -3.0) gu = max(gu, smoothstep(60.0, 50.0, tR)); if (gu > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, igCol(vShL), gu); }\n " : "") + "if (dkW > 0.0) { vec3 tw = fwidth(vShL), tn = normalize(vTbN); float tf = max(tw.x, max(tw.y, tw.z)) * 0.7, tu = smoothstep(0.50, 0.82, abs(tn.y)); vec2 tc = vShL.xz / max(tR, 0.01); if (tu < 1.0) dkH = " + TB.H("vShL", "tf") + " * (1.0 - tu); if (tu > 0.0) dkH += " + TB.H("vec3(tc.x * 16.0, tR, tc.y * 16.0 + vShL.y * 0.5)", "tf") + " * tu; diffuseColor.rgb = mix(diffuseColor.rgb, " + TB.C("vShL", "dkH", "clamp(tn.y, 0.0, 1.0)") + ", dkW); } }";
    var VIEW = [1, 2, 3, 4, 5, 6], deckS = slabs.filter(function (m) { return /觀景台/.test(m.name); }), uSee = { value: 0 }, uDeck = { value: 0 }, deckG = null, crown = this.treeCrown ? this.treeCrown({ x: o.x, z: o.z, y: oy, rot: rot, deck: DECK }) : null, fac = this.treeFacade ? this.treeFacade({ x: o.x, z: o.z, y: oy, rot: rot, floors: FL.slice(1).map(function (f) { return f[1]; }), top: DECK - 0.36 }) : null, see = function (m) {
      var f0 = m.onBeforeCompile; m.onBeforeCompile = function (sh) { f0(sh); sh.uniforms.uSee = uSee; sh.uniforms.uDeck = uDeck; sh.uniforms.uTN = NS.treeNight; if (GS) Object.assign(sh.uniforms, NS.isleGrass(self, dsT()).U); sh.uniforms.uGh = { value: ghT }; sh.vertexShader = sh.vertexShader.replace("varying vec3 vShW;", "varying vec3 vShW;\nvarying vec3 vShL;\nvarying vec3 vTbN;").replace("vShW = (modelMatrix * vec4(position, 1.0)).xyz;", "vShW = (modelMatrix * vec4(position, 1.0)).xyz; { vec2 e = vShW.xz - vec2(" + o.x.toFixed(3) + ", " + o.z.toFixed(3) + "); vShL = vec3(e.x * (" + c.toFixed(6) + ") - e.y * (" + s.toFixed(6) + "), vShW.y - (" + oy.toFixed(3) + "), e.x * (" + s.toFixed(6) + ") + e.y * (" + c.toFixed(6) + ")); vec3 tq = normalize(mat3(modelMatrix) * normal); vTbN = vec3(tq.x * (" + c.toFixed(6) + ") - tq.z * (" + s.toFixed(6) + "), tq.y, tq.x * (" + s.toFixed(6) + ") + tq.z * (" + c.toFixed(6) + ")); }");
        sh.fragmentShader = sh.fragmentShader.replace("varying vec3 vShW;", "varying vec3 vShW;\nvarying vec3 vShL;\nuniform float uSee;\nuniform float uDeck;" + DKF + "\nuniform sampler2D uGh;").replace("#include <map_fragment>", "#include <map_fragment>\n" + DKM + "").replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = normalize(mix(normal, normalize(vNormal), dkW));" + TB.bump("dkH", "dkW")).replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.directSpecular *= 1.0 - 0.9 * dkW; reflectedLight.directDiffuse *= 1.0 - 0.14 * dkW;").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance = mix(totalEmissiveRadiance, emissive * diffuseColor.rgb * 1.9, dkW);\ntotalEmissiveRadiance += diffuseColor.rgb * " + TB.N("vShL", "clamp(normalize(vTbN).y, 0.0, 1.0)", "mix(0.8, dkH, dkW)") + " * mix(0.34, 1.0, dkW);").replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>" + (crown ? "\nif (vShL.y > " + crown.cut.toFixed(1) + ") discard;" : "") + "\nif (uSee > 1.5 && vShL.y > 40.0) discard;\nif (uDeck > 0.5 && vShL.y < " + (DECK - 0.05).toFixed(2) + " && vShL.y > " + (FL[6][1] - 0.5).toFixed(2) + " && length(vShL.xz) < 14.9) discard;\nif (uSee > 0.5 && ((!gl_FrontFacing && length(vShL.xz) < " + (RC - 0.5).toFixed(1) + ") || (length(vShL.xz) < " + (RC - 0.5).toFixed(1) + " && vShL.y > texture2D(uGh, vShL.xz / " + (2 * H).toFixed(1) + " + 0.5).r * 25.0 - 13.8 + pow(max(0.0, length(vShL.xz) - " + (RC - 9).toFixed(1) + "), 2.0) * 0.3))) discard;"); if (fac) fac.patch(sh, "vShL"); };
      m.customProgramCacheKey = function () { return "treeshaft-see"; };
    };
    this.anims.push(function () { var p = self._camPos || (w.__world && w.__world.camera && w.__world.camera.position), a = 0; if (p && Math.hypot(p.x - o.x, p.z - o.z) < 15.2) VIEW.forEach(function (k) { var y = oy + FL[k][1]; if (p.y > y - 0.2 && p.y < y + 9.4) a = 1; }); uSee.value = a; fillM.visible = !!a; if (fac) fac.group.visible = !a; var in7 = !!a && p.y > oy + FL[6][1] - 0.2; if (in7) uSee.value = 2; uDeck.value = p && p.y > oy + DECK - 0.5 && p.y < oy + DECK + 22 && Math.hypot(p.x - o.x, p.z - o.z) < 34 ? 1 : 0; if (deckG) { deckS.forEach(function (m) { m.visible = false; }); deckG.shell.visible = deckG.deco.visible = !in7; } if (crown) crown.group.visible = !in7; if (!deckG) deckS.forEach(function (m) { m.visible = !in7; }); });   // 人在 7F：上方觀景台的樓板與整個樹冠不畫（uSee＝2），玻璃穹頂直接看到真實天空
    var small = function (tx, max) { var im = tx && tx.image; if (!im || !im.width || im.width <= max) return; var cv = document.createElement("canvas"); cv.width = cv.height = max; cv.getContext("2d").drawImage(im, 0, 0, max, max); tx.image = cv; tx.needsUpdate = true; };
    var lite = this.phone || this.low;
    [tree].concat(slabs).forEach(function (m) {
      var mt = m.material; cut(mt); if (m === tree) see(mt); m.castShadow = true; m.receiveShadow = true; mt.envMapIntensity = 0.5;
      ["map", "normalMap", "roughnessMap", "metalnessMap"].forEach(function (k) { if (!mt[k]) return; mt[k].anisotropy = self.aniso || 4; if (lite) small(mt[k], m === tree && k === "map" ? 1024 : 512); });
    });
    tree.material.metalness = 0; tree.material.metalnessMap = null;
    // 樹幹裡沒有陽光、島底背光：用底色貼圖給一點自發光當補光（不新增點光源），夜晚調暗；樓板同樣處理
    var fill = [tree].concat(slabs).filter(function (m) { return m.material.map; }).map(function (m) { m.material.emissive = new THREE.Color(0xffffff); m.material.emissiveMap = m.material.map; return [m.material, m === tree ? 0.3 : 0.16]; });
    var fillTod = function (T) { var night = (T && T.night) || 0; NS.treeNight.value = night; fill.forEach(function (f) { f[0].emissiveIntensity = f[1] * (1 - (f[0] === tree.material ? 0.55 : 0.55) * night); }); }; fillTod(null); (this.todHooks || (this.todHooks = [])).push(fillTod);
    g.position.set(o.x, oy, o.z); g.rotation.y = rot; g.name = "WorldTreeIsle"; this.live.add(g);
    ph.solids.push({ x: o.x, z: o.z, rx: 98, rz: 98, top: oy - 13, bottom: oy - 120 });   // 鏡頭碰撞：只到島面最低處
    // 樓板厚度的地方套一圈深色金屬井壁（不然從樓下往上看會從樓板的切口看到天空）
    var slv = new THREE.MeshStandardMaterial({ color: 0x2a3348, metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide, emissive: 0x16243a, emissiveIntensity: 0.6 });
    FL.slice(1).map(function (f) { return f[1]; }).concat([DECK]).forEach(function (y) { var m = new THREE.Mesh(new THREE.CylinderGeometry(SH.r + 0.12, SH.r + 0.12, 1.42, 32, 1, true), slv); m.position.set(sp[0], oy + y - 0.7, sp[1]); self.live.add(m); });
    // ── 水面、溪流、兩段瀑布 ──
    if (water) {
      var ca = Math.cos(SRC.ang), sa = Math.sin(SRC.ang), lipX = RV[RV.length - 1][0], lipZ = RV[RV.length - 1][1], hug = function (x, z, f) { return { cx: x - ca * 100, cz: z - sa * 100, f: f }; };
      var sf = this.carveField([{ poly: lake, d: 1.8 }, { pts: this.splineLine(RV, 2.5), w0: SRC.w, w1: SRC.w, d: 1, lip: true }], [[150, -332]]);   // 池塘＋溪流＝一整片水面，順著溪溝往下斜
      this.realSheet(sf, function (x, z) { return srcE(x, z).y; }, function (x, z) { var e = sf(x, z).e; return e > 1.3 ? -0.1 : Math.min(1.9, (1.3 - e) * 0.32); });
      var tw = function (x, z) { return sf(x, z).e < -0.3 ? srcE(x, z).y : null; }; tw.kind = function () { return "tree"; }; (this.waters = this.waters || []).push(tw);   // 釣魚用：世界樹旁的池塘與溪流
      this.waterSound({ seg: RV.map(function (q, i) { return [q[0], SRC.ry[i], q[1]]; }), r: 30, vol: 0.3 });
      this.waterfall(lipX, SRC.ry[RV.length - 1], lipZ, SRC.ang, SRC.w + 1.2, 10, { real: true, vert: true, land: oy - 31.9, hug: hug(lipX, lipZ, function (yy) { return 100 + Math.max(0, Math.min(1, (oy - 15 - yy) / 17)) * 3.4; }) });
      var l1 = [lipX + ca * 3.2, lipZ + sa * 3.2], l2 = [lipX + ca * 9.2, lipZ + sa * 9.2];   // 島緣下方的岩台（高約 27～28 公尺）
      this.realRiver([l1, [(l1[0] + l2[0]) / 2, (l1[1] + l2[1]) / 2], l2], SRC.w * 0.95, SRC.w * 1.05, function () { return oy - 31.9; }, function () { return 0.8; });
      this.waterfall(l2[0], oy - 31.9, l2[1], SRC.ang, SRC.w + 1.6, 10, { real: true, vert: true, land: o.water.land, hug: hug(l2[0], l2[1], function () { return 100.4; }) });
      this.srcFall = l2;
    }
    // ── 5. 電梯：螺旋光梯，每層都停 ──
    var lift = this.spiralLift({ x: sp[0], z: sp[1], y0: oy + FL[0][1], y1: oy + DECK, r: SH.r, stops: FL.slice(1).map(function (f) { return oy + f[1]; }), names: FL.map(function (f) { return f[0]; }).concat(["頂層 觀景台"]) });
    var lp = W(L0[0], L0[1]), dW = W(GATE.outTo[0], GATE.outTo[1]);
    (this.indoors || (this.indoors = [])).push({ x: o.x, z: o.z, r: 14.8, y0: oy - 1, y1: oy + 70.5, room: "tree", floors: lift.stops, h: 6.9 });   // 鏡頭在樹裡：外面的地名牌隱藏
    // 各樓層室內：走進去才建立、離開就釋放（world-zones.js）。從外面看不到室內（單向玻璃），所以沒建也不影響外觀；光梯出發時先建目的樓層；觀景台的玻璃地板看得到 7F
    //   1F world-tree-hall-s.js、2F～7F world-tree-hall2.js～7.js
    ["treeHallS", "treeHall2", "treeHall3", "treeHall4", "treeHall5", "treeHall6", "treeHall7"].forEach(function (fn, k) {
      if (!self[fn]) return; var y = oy + FL[k][1], build = function () { self[fn]({ x: o.x, z: o.z, y: y, rot: rot }); }; if (!self.zone) return build();
      self.zone({ id: "tree-" + (k + 1) + "F", name: FL[k][0], build: build, want: function (P) {
        if (Math.hypot(P.x - o.x, P.z - o.z) > RD + 1) return 0;
        if (k === 6 && P.y > oy + DECK - 1.5) return 1;
        if (Math.hypot(P.x - o.x, P.z - o.z) > RF + 0.5) return 0;
        if (lift && lift.rider) return Math.abs(lift.to - y) < 1 ? 1 : 0;
        return P.y > y - 1 && P.y < y + 9 ? 2 : 0; } });
    });
    if (crown && ix) {   // 模型樹冠的三角形整批拿掉（省面數，也不再投影）；跨過觀景台地板的三角形由著色器切齊
      var ks = [], cy0 = crown.cut; for (i = 0; i < nt; i++) { var ia = ix.getX(i * 3), ib = ix.getX(i * 3 + 1), ic = ix.getX(i * 3 + 2); if (Math.min(V[ia * 3 + 1], V[ib * 3 + 1], V[ic * 3 + 1]) < cy0) ks.push(ia, ib, ic); } tree.geometry.setIndex(ks);
    }
    // 樹幹、樹根的稜面修圓：同一位置的頂點共用平均法線（只動著色，外形與碰撞不變）；島面維持原樣
    if (ix && tree.geometry.attributes.normal) (function () {
      var ky = function (k) { return Math.round(V[k * 3] * 20) + "," + Math.round(V[k * 3 + 1] * 20) + "," + Math.round(V[k * 3 + 2] * 20); }, mp = {}, gi = tree.geometry.index, na = tree.geometry.attributes.normal.clone(), nw = new THREE.Matrix3().getNormalMatrix(M0.clone().invert()), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), k, a;
      for (k = 0; k < gi.count; k += 3) { var T3 = [gi.getX(k), gi.getX(k + 1), gi.getX(k + 2)], g0 = T3[0] * 3; e1.set(V[T3[1] * 3] - V[g0], V[T3[1] * 3 + 1] - V[g0 + 1], V[T3[1] * 3 + 2] - V[g0 + 2]); e2.set(V[T3[2] * 3] - V[g0], V[T3[2] * 3 + 1] - V[g0 + 1], V[T3[2] * 3 + 2] - V[g0 + 2]); e1.cross(e2); for (a = 0; a < 3; a++) { var q3 = ky(T3[a]), z = mp[q3] || (mp[q3] = [0, 0, 0]); z[0] += e1.x; z[1] += e1.y; z[2] += e1.z; } }
      for (k = 0; k < na.count; k++) { var m3 = mp[ky(k)], yL = V[k * 3 + 1]; if (!m3 || yL < 1 || Math.hypot(V[k * 3], V[k * 3 + 2]) > 66) continue; e1.set(m3[0], m3[1], m3[2]); if (e1.lengthSq() < 1e-8) continue; e1.normalize().applyMatrix3(nw).normalize(); na.setXYZ(k, e1.x, e1.y, e1.z); }
      tree.geometry.setAttribute("normal", na);
    })();
    if (fac) (this.todHooks || (this.todHooks = [])).push(function (T) { fac.group.material.emissiveIntensity = tree.material.emissiveIntensity; });   // 縫隙外牆的明暗跟著樹幹
    if (this.treeDeck) deckG = this.treeDeck({ x: o.x, z: o.z, y: oy + DECK, rot: rot, cut: cut });   // 頂層觀景台（world-tree-deck.js）
    // ── 6. 傳送門：島面 ↔ 1F ──
    var gA = W(GATE.out[0], GATE.out[1]), gB = W(GATE.in[0], GATE.in[1]), tA = W(GATE.outTo[0], GATE.outTo[1]), tB = W(GATE.inTo[0], GATE.inTo[1]), gy = function (q3) { return G[cellOf(q3[0], q3[1])] + oy; }, y1 = oy + FL[0][1];
    this.warpGate({ x: gA[0], z: gA[1], y: gy(GATE.out), to: [tB[0], y1, tB[1]], yaw: rot + Math.PI, face: rot, theme: "tree", name: "世界樹 1F", sub: "晁海總院", msg: "傳送門：進入世界樹 1F 晁海品質認證委員會" });
    this.warpGate({ x: gB[0], z: gB[1], y: y1, to: [tA[0], gy(GATE.outTo), tA[1]], yaw: rot, face: rot + Math.PI, theme: "tree", name: "世界樹浮島", sub: "回到地面", msg: "傳送門：回到世界樹浮島" });
    this.isleGate = [tA[0], tA[1], rot, gy(GATE.outTo)];      // 村莊傳送門前往「世界樹」時的落點：島面傳送門前
    // ── 7. 夜間點光（world-tree-night.js）：路線＝GS.routes（world-tree-ground.js 的小路）；樹根位置＝走得到、又緊鄰擋住的格子 ──
    if (this.treeNight) (function () {
      var okc = function (k) { return seen[k] && rr[k] >= 15; }, cl = new Uint8Array(N * N), f0 = [], k, d, q4, e, u; for (k = N; k < N * N - N; k++) { if (!okc(k)) f0.push(k); else cl[k] = 255; } for (u = 1; u < 14 && f0.length; u++) { e = []; f0.forEach(function (k) { NB.forEach(function (d) { if (cl[k + d] === 255) { cl[k + d] = u; e.push(k + d); } }); }); f0 = e; }
      var routes = GS ? GS.routes : [], sp = [].concat.apply([], routes);
      var rd = NS.util.rng(61), roots = [], cand = []; for (k = 0; k < N * N; k++) if (okc(k) && cl[k] >= 1 && cl[k] <= 2 && rr[k] > 17 && rr[k] < 56 && !(GS && GS.shoreE[k] < 5)) cand.push(k);
      for (var tr = 0; tr < 2600 && roots.length < 52 && cand.length; tr++) { k = cand[Math.floor(rd() * cand.length)]; var p = [-H + (k % N + 0.5) * C, -H + (Math.floor(k / N) + 0.5) * C]; if (roots.every(function (t) { return Math.hypot(t[0] - p[0], t[1] - p[1]) > 5.5; }) && sp.every(function (t) { return Math.hypot(t[0] - p[0], t[1] - p[1]) > 2.6; })) roots.push(p); }
      if (GS) self.isleGround({ x: o.x, z: o.z, y: oy, rot: rot, N: N, C: C, H: H, shape: GS });
      self.treeNight({ x: o.x, z: o.z, y: oy, rot: rot, gnd: function (a, b) { var k = cellOf(a, b), v = G[k]; if (!seen[k] || v !== v) return null; var fx = (a + H) / C - 0.5, fz = (b + H) / C - 0.5, ix = Math.floor(fx), iz = Math.floor(fz), g = function (m) { return G[m] === G[m] && Math.abs(G[m] - v) < 1.2 ? G[m] : v; }, k0 = iz * N + ix; fx -= ix; fz -= iz; return (g(k0) * (1 - fx) + g(k0 + 1) * fx) * (1 - fz) + (g(k0 + N) * (1 - fx) + g(k0 + N + 1) * fx) * fz; }, clear: function (a, b) { return !!okc(cellOf(a, b)); }, paths: routes, pier: GS && GS.pier, roots: roots, gate: GATE.out, shell: deckG && deckG.shell, deck: DECK });
    })();
    return { W: W, ground: function (a, b) { var v = G[cellOf(a, b)]; return v === v ? v + oy : null; }, land: { x: lp[0], z: lp[1], y: ly + oy }, door: dW, hall: tB.concat([y1]), lift: lift, stats: { walk: walk, floors: area } };
  };
})(window);
