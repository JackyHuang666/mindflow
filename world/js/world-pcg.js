/* world-pcg.js — 用 Vision PCG「森林河谷」匯出的資料（world/scenes/pcg/forest_valley_lite.json）佈置村莊島頂
 * 只用資料（地形高度、樹木／灌木／岩石的位置與大小、古樹與小瀑布地標），外觀全部用學院自己的寫實素材重畫；
 * 不使用 Vision PCG 的程式檔（授權不允許拆解與單獨散布）。
 * 由 realVillage(o) 在 o.pcg 存在時呼叫：o.pcg = { data, river: [[x,z],...]（公尺）, riverW: [w0,w1], rot, amp, maxH, trees, rocks, bushes, seed }
 * 需要：world-kit.js、world-real.js、world-water.js（寫實水）。 */
(function (w) {
  "use strict";
  var NS = w.MFWorld; if (!NS || !NS.Ctx) return; var P = NS.Ctx.prototype, rng = NS.util.rng;
  function sstep(a, b, v) { var t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); }
  function segD(px, pz, ax, az, bx, bz) { var dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz, t = L2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L2)) : 0; return Math.hypot(px - ax - dx * t, pz - az - dz * t); }

  P.pcgValley = function (o, lawn) {
    var THREE = this.THREE, self = this, C = o.pcg, D = C.data, ph = this.phys, X = o.x, Z = o.z, h = o.h, R = o.R, r = rng(C.seed || 99);
    var N0 = D.size + 1, Hs = D.heights, srt = Hs.slice().sort(function (a, b) { return a - b; }), Hmed = srt[Math.floor(srt.length / 2)];
    var K = R / (D.size / 2) * (C.zoom || 1), ca = Math.cos(C.rot || 0), sa = Math.sin(C.rot || 0);
    // PCG 座標（0..128 公尺）→ 世界座標；反過來取樣高度
    var toW = function (px, pz) { var u = (px - D.size / 2) * K, v = (pz - D.size / 2) * K; return [X + u * ca - v * sa, Z + u * sa + v * ca]; };
    var Hat = function (x, z) {
      var u = x - X, v = z - Z, pu = (u * ca + v * sa) / K + D.size / 2, pv = (-u * sa + v * ca) / K + D.size / 2;
      pu = Math.max(0, Math.min(D.size - 0.001, pu)); pv = Math.max(0, Math.min(D.size - 0.001, pv));
      var i = Math.floor(pu), j = Math.floor(pv), tx = pu - i, tz = pv - j, A = function (ii, jj) { return Hs[jj * N0 + ii]; };
      return (A(i, j) * (1 - tx) + A(i + 1, j) * tx) * (1 - tz) + (A(i, j + 1) * (1 - tx) + A(i + 1, j + 1) * tx) * tz;
    };
    var field = o.carve && o.carve.field, keep = o.keep || [], PW = o.pathW || 6;
    var keepD = function (x, z) { var m = 1e9; for (var i = 0; i < keep.length; i++) m = Math.min(m, segD(x, z, keep[i][0], keep[i][1], keep[i][2], keep[i][3])); return m; };
    var otherReg = function (x, z, pad) { for (var i = 0; i < ph.regions.length; i++) { var g = ph.regions[i]; if (g !== o.reg && g.tag !== "pcgHills" && ph.heightIn(g, x, z, -pad) != null) return true; } return false; };
    // ── 地形起伏：只取高於中位數的部分（往上隆起的小丘），在鋪面、步道、河岸、建築、島緣附近漸平 ──
    var cell = this.low || this.phone ? 1.8 : 1.2, n = Math.ceil(R * 2 / cell) + 1, half = n * cell / 2, amp = C.amp || 0.4, maxH = C.maxH || 4.5;
    var B = new Float32Array(n * n), i, j, x, z;
    for (j = 0; j < n; j++) for (i = 0; i < n; i++) {
      x = X - half + i * cell; z = Z - half + j * cell; var rr = Math.hypot(x - X, z - Z), q = j * n + i;
      var w = sstep(o.pave + 2.5, o.pave + 9, rr) * (1 - sstep(o.r - 8, o.r - 2, rr));
      if (w > 0) w *= sstep(PW / 2 + 1.5, PW / 2 + 10, keepD(x, z));
      if (w > 0 && field) w *= sstep(1.5, 8, field(x, z).e);
      if (w > 0 && (ph.blocked(x, z, h, 4) || otherReg(x, z, 4))) w = 0;
      B[q] = w > 0 ? Math.min(maxH, Math.max(0, Hat(x, z) - Hmed) * amp) * w : 0;
    }
    // 兩次 3×3 平滑（遮罩邊緣不會出現硬坎）
    for (var pass = 0; pass < 2; pass++) { var T = new Float32Array(B); for (j = 1; j < n - 1; j++) for (i = 1; i < n - 1; i++) { var s = 0; for (var dj = -1; dj <= 1; dj++) for (var di = -1; di <= 1; di++) s += T[(j + dj) * n + i + di]; B[j * n + i] = s / 9; } }
    var bump = function (x, z) {
      var fx = (x - X + half) / cell, fz = (z - Z + half) / cell, i0 = Math.floor(fx), j0 = Math.floor(fz); if (i0 < 0 || j0 < 0 || i0 >= n - 1 || j0 >= n - 1) return 0;
      var tx = fx - i0, tz = fz - j0, A = function (a, b) { return B[b * n + a]; };
      return (A(i0, j0) * (1 - tx) + A(i0 + 1, j0) * tx) * (1 - tz) + (A(i0, j0 + 1) * (1 - tx) + A(i0 + 1, j0 + 1) * tx) * tz;
    };
    var yAt = function (x, z) { return h + bump(x, z); };
    o.pcgY = yAt; this.pcgY = yAt;
    // 可走的地面：格子高度（雙線性內插）；沒有起伏的地方＝NaN，交給原本的島面
    var hts = new Float32Array(n * n), bits = new Uint8Array(Math.ceil(n * n / 8));
    for (i = 0; i < n * n; i++) hts[i] = B[i] > 0.04 ? h + B[i] : NaN;
    // 物理格子以格子中心取樣；格點 i 在 X - half + i*cell，格子中心要再往前半格
    ph.addGridObstacle({ x: X - cell / 2, z: Z - cell / 2, rot: 0, n: n, cell: cell, half: half, bits: bits, hts: hts, floor: h, base: h - 1, top: h + 60, tag: "pcgHills" });
    // 外觀：草地網格（和島面同一張寫實草皮，UV 用同一套圓盤座標，接縫處往下沉 5 公分藏在島面下）
    var pos = [], col = [], uv = [], idx = [], vid = new Int32Array(n * n).fill(-1);
    for (j = 0; j < n - 1; j++) for (i = 0; i < n - 1; i++) {
      var qa = j * n + i, qs = [qa, qa + 1, qa + n, qa + n + 1];
      if (B[qs[0]] < 0.02 && B[qs[1]] < 0.02 && B[qs[2]] < 0.02 && B[qs[3]] < 0.02) continue;
      var ids = qs.map(function (qq) {
        if (vid[qq] >= 0) return vid[qq];
        var ii = qq % n, jj = Math.floor(qq / n), vx = -half + ii * cell, vz = -half + jj * cell, b = B[qq];
        vid[qq] = pos.length / 3; pos.push(vx, b - 0.05, vz);
        var g = 0.9 + Math.min(0.12, b * 0.04); col.push(g, g, g * 0.97);
        uv.push((vx / R + 1) / 2, (-vz / R + 1) / 2); return vid[qq];
      });
      idx.push(ids[0], ids[2], ids[1], ids[1], ids[2], ids[3]);
    }
    if (idx.length) {
      var gg = new THREE.BufferGeometry(); gg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); gg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      if (lawn.vertexColors) gg.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
      gg.setIndex(idx); gg.computeVertexNormals();
      var hm = new THREE.Mesh(gg, lawn); hm.position.set(X, h, Z); hm.receiveShadow = true; this.live.add(hm);
    }
    // ── 河流上的地標（小瀑布：一道岩石門檻＋短水幕＋落水泡沫），古樹（在河邊，PCG 原本的相對位置） ──
    var RP = C.river || [], RL = [0], k2; for (k2 = 1; k2 < RP.length; k2++) RL.push(RL[k2 - 1] + Math.hypot(RP[k2][0] - RP[k2 - 1][0], RP[k2][1] - RP[k2 - 1][1]));
    var along = function (t) {   // 河道中心線上比例 t 的位置與流向
      var L = RL[RL.length - 1] * t; for (var k = 1; k < RP.length; k++) if (RL[k] >= L || k === RP.length - 1) { var f = (L - RL[k - 1]) / (RL[k] - RL[k - 1] || 1), a = RP[k - 1], b = RP[k]; return { x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, ang: Math.atan2(b[1] - a[1], b[0] - a[0]) }; }
      return { x: X, z: Z, ang: 0 };
    };
    var lm = D.landmarks || [], stones = this.geo("pebble", function () { return new THREE.IcosahedronGeometry(1, 0); }), rockM = this.triRock ? this.triRock({}) : "rockDark";
    var RW = C.riverW || [6, 10], rwAt = function (t) { return RW[0] + (RW[1] - RW[0]) * t; };
    this.railJobs.unshift(function () {
      if (RP.length > 1 && !C.noLandmarks) lm.forEach(function (L, li) {
        var t = Math.min(0.85, Math.max(0.12, L.z / D.size)), A = along(t), nx = -Math.sin(A.ang), nz = Math.cos(A.ang);
        if (L.kind === "cascade" && self.realFallLayers) {
          var wd = rwAt(t) * 0.95, wy = h - 0.45, drop = 0.75;
          for (var s2 = -3; s2 <= 3; s2++) { var ps = 0.75 + r() * 0.5; self.put(stones, rockM, A.x + nx * s2 * wd / 6.5 - Math.cos(A.ang) * 0.5, wy + drop * 0.35, A.z + nz * s2 * wd / 6.5 - Math.sin(A.ang) * 0.5, r() * 6, ps, ps * 0.6, ps, { cast: false }, r() * 3, r() * 3); }
          self.realFallLayers(A.x, wy + drop, A.z, A.ang, wd * 0.8, drop + 0.1, [0, 0.06, 0.16, 0.3, 0.48], 4, wy, null, 0.22);   // 內含落水處的小水花
          self.pcgCascade = [A.x, A.z];
        } else if (L.kind === "ancient") {
          // 古樹樹冠約 7 公尺寬：河邊太窄（一側是主殿、一側是島緣），改放在島上較空的草坡（北側、東南側），一棵一處
          var cand = C.ancientAt || [1.62, 0.3, 1.45, 1.8, 0.2], rA = (o.pave + o.r) / 2 + 2, tx = null, tz = null;
          for (var ci = 0; ci < cand.length; ci++) { var ax = X + Math.cos(cand[ci] * Math.PI) * rA, az = Z + Math.sin(cand[ci] * Math.PI) * rA;
            if (keepD(ax, az) < PW / 2 + 7 || ph.blocked(ax, az, yAt(ax, az), 7) || otherReg(ax, az, 6) || (field && field(ax, az).e < 8)) continue; tx = ax; tz = az; break; }
          if (tx == null) return;
          var ty = yAt(tx, tz);
          self.realTree({ x: tx, y: ty, z: tz, kind: "zelkova", seed: 7300 + li * 13, scale: 1.45 });
          for (var q3 = 0; q3 < 9; q3++) { var a3 = q3 / 9 * 6.283 + r() * 0.3, d3 = 2.6 + r() * 0.9, s3 = 0.45 + r() * 0.5; self.put(stones, rockM, tx + Math.cos(a3) * d3, yAt(tx + Math.cos(a3) * d3, tz + Math.sin(a3) * d3) + s3 * 0.15, tz + Math.sin(a3) * d3, r() * 6, s3, s3 * 0.55, s3, { cast: false }, r() * 3, r() * 3); }
          (self.pcgAncient || (self.pcgAncient = [])).push([tx, tz]);
        }
      });
      // ── 樹木、灌木、岩石：照 PCG 的位置與大小，換成寫實素材；避開鋪面、步道、河道、建築、島緣 ──
      var okAt = function (x, z, need, inner) {
        var rr = Math.hypot(x - X, z - Z); if (rr > o.r - need - 1 || rr < o.pave + (inner || 2) + need) return false;
        if (keepD(x, z) < PW / 2 + need + 1) return false;
        if (field && field(x, z).e < need + 1.5) return false;
        if (ph.blocked(x, z, yAt(x, z), need)) return false;
        return !otherReg(x, z, need);
      };
      var TK = ["zelkova", "cherry", "cypress", "zelkova", "cherry", "cypress", "zelkova", "zelkova"];
      var tr = D.trees.slice().sort(function (a, b) { return b[3] - a[3]; }), nT = 0, maxT = C.trees || 14;
      for (var k = 0; k < tr.length && nT < maxT; k++) {
        var p = toW(tr[k][0], tr[k][2]), kind = TK[tr[k][5] % TK.length];
        if (!okAt(p[0], p[1], kind === "cypress" ? 2.5 : 4.5, 4)) continue;
        var y = yAt(p[0], p[1]);
        if (kind === "cypress") self.realCypress(p[0], y, p[1], 11 + tr[k][3] * 4, 1.7 + r() * 0.4, 8100 + k);
        else self.realTree({ x: p[0], y: y, z: p[1], kind: kind, seed: 8100 + k, scale: Math.min(1, 0.72 + tr[k][3] * 0.2), lite: true });
        nT++;
      }
      var rk = D.rocks, nR = 0, maxR = C.rocks || 40;
      for (k = 0; k < rk.length && nR < maxR; k++) {
        p = toW(rk[k][0], rk[k][2]); var sc = (0.5 + rk[k][3] * 0.9) * 1.4;
        if (!okAt(p[0], p[1], sc * 0.8, 1)) continue;
        y = yAt(p[0], p[1]); self.put(stones, rockM, p[0], y + sc * 0.12, p[1], rk[k][4], sc, sc * (0.45 + r() * 0.25), sc * (0.8 + r() * 0.4), { cast: !self.low }, r() * 3, r() * 3);
        if (sc > 1.1) ph.addCircleObstacle(p[0], p[1], sc * 0.8, y - 0.5, y + sc * 0.5);
        nR++;
      }
      var bu = D.bushes, clumps = [], maxB = C.bushes || 46;
      for (k = 0; k < bu.length && clumps.length < maxB; k++) { p = toW(bu[k][0], bu[k][2]); var br = 0.6 + bu[k][3] * 0.5; if (okAt(p[0], p[1], br, 1)) clumps.push([p[0], p[1], br, yAt(p[0], p[1])]); }
      if (clumps.length) {
        var Q = self.realQ(); self.realBush(clumps, h, Math.round(clumps.length * 80 * Q), r, 1.1);
        [[0xffffff, 14, 0.055, 14], [0xf6c26b, 5, 0.05, 10], [0xd987ff, 5, 0.045, 8]].forEach(function (F) { self.realFlowers(clumps, h, Math.round(clumps.length * F[3] * Q), F[0], F[1], F[2], r, true); });
      }
      self.pcgStats = { trees: nT, rocks: nR, bushes: clumps.length, cells: idx.length / 6 };
    });
  };

  /* ===================== 不規則的新土地（多層高低落差） =====================
   * o = { outline: [[x,z],...]（整片土地外框，公尺）, plateau: [[x,z],...]（高台範圍）, h0（中層高度）, h1（高台高度）,
   *       ramp: [ax, az, bx, bz, 寬]（中層 → 高台的坡道）, core: { x, z, R }（原本的圓形村莊，不重畫）,
   *       fields: [carve.field,...]（河道，草地往下挖）, falls: [{ x, z, y, a, w, land }]（高台邊緣的瀑布）,
   *       river: [[x,z],...]（中層河道中心線，放小瀑布）, gaps: [[x, z, r],...]（護欄留缺口：橋頭）, data（PCG）, trees, rocks, bushes, seed } */
  function inPoly(P, x, z) { var c = false; for (var i = 0, j = P.length - 1; i < P.length; j = i++) { var a = P[i], b = P[j]; if (((a[1] > z) !== (b[1] > z)) && (x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0])) c = !c; } return c; }
  function polyNear(P, x, z) { var bd = 1e9, bx = 0, bz = 0; for (var i = 0; i < P.length; i++) { var a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz, t = L2 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2)) : 0, px = a[0] + dx * t, pz = a[1] + dz * t, d = Math.hypot(x - px, z - pz); if (d < bd) { bd = d; bx = px; bz = pz; } } return [bd, bx, bz]; }
  function sdPoly(P, x, z) { var d = polyNear(P, x, z)[0]; return inPoly(P, x, z) ? d : -d; }

  P.pcgLand = function (o) {
    var THREE = this.THREE, self = this, M = this.realMats(), ph = this.phys, D = o.data, r = rng(o.seed || 77), lowq = this.low || this.phone;
    var O = o.outline, PL = o.plateau, h0 = o.h0, h1 = o.h1, RP = o.ramp, CX = o.core.x, CZ = o.core.z, CR = o.core.R, fields = o.fields || [];
    var minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9; O.forEach(function (p) { minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]); minz = Math.min(minz, p[1]); maxz = Math.max(maxz, p[1]); });
    var cell = lowq ? 2.0 : 1.5, x0 = minx - 4, z0 = minz - 4, SZ = Math.max(maxx - minx, maxz - minz) + 8, n = Math.ceil(SZ / cell) + 1, half = n * cell / 2;
    // PCG 高度（整片 128 公尺的河谷對到土地的外接正方形）＋局部起伏（減掉 20 公尺範圍的平均 → 小丘）
    var N0 = D.size + 1, Hs = D.heights, Hb = new Float32Array(N0 * N0), RB = 10, i, j;
    (function () { var T = new Float32Array(N0 * N0); for (j = 0; j < N0; j++) { var acc = 0, c = 0; for (i = -RB; i < N0 + RB; i++) { var ii = Math.min(N0 - 1, Math.max(0, i)); acc += Hs[j * N0 + ii]; c++; if (c > 2 * RB + 1) { acc -= Hs[j * N0 + Math.min(N0 - 1, Math.max(0, i - 2 * RB - 1))]; c--; } if (i - RB >= 0 && i - RB < N0) T[j * N0 + i - RB] = acc / c; } }
      for (i = 0; i < N0; i++) { var acc2 = 0, c2 = 0; for (j = -RB; j < N0 + RB; j++) { var jj = Math.min(N0 - 1, Math.max(0, j)); acc2 += T[jj * N0 + i]; c2++; if (c2 > 2 * RB + 1) { acc2 -= T[Math.min(N0 - 1, Math.max(0, j - 2 * RB - 1)) * N0 + i]; c2--; } if (j - RB >= 0 && j - RB < N0) Hb[(j - RB) * N0 + i] = acc2 / c2; } } })();
    var KP = SZ / D.size, sample = function (A, x, z) { var pu = Math.max(0, Math.min(D.size - 0.001, (x - x0) / KP)), pv = Math.max(0, Math.min(D.size - 0.001, (z - z0) / KP)), ii = Math.floor(pu), jj = Math.floor(pv), tx = pu - ii, tz = pv - jj;
      return (A[jj * N0 + ii] * (1 - tx) + A[jj * N0 + ii + 1] * tx) * (1 - tz) + (A[(jj + 1) * N0 + ii] * (1 - tx) + A[(jj + 1) * N0 + ii + 1] * tx) * tz; };
    var toW = function (px, pz) { return [x0 + px * KP, z0 + pz * KP]; };
    var rampT = function (x, z) { var dx = RP[2] - RP[0], dz = RP[3] - RP[1], L2 = dx * dx + dz * dz, t = ((x - RP[0]) * dx + (z - RP[1]) * dz) / L2, tc = Math.max(0, Math.min(1, t)); return [t, Math.hypot(x - RP[0] - dx * tc, z - RP[1] - dz * tc)]; };
    var baseAt = function (x, z) {   // 地形骨架：中層 h0、高台 h1；高台邊緣是 3 公尺寬的岩壁，坡道處改成緩坡
      var fz = 1e9; (o.falls || []).forEach(function (f) { fz = Math.min(fz, Math.hypot(x - f.x, z - f.z)); });
      var nz = (Math.sin(x * 0.11 + Math.sin(z * 0.07) * 2) + Math.sin(z * 0.13 + x * 0.05) * 0.6) * 1.6 * sstep(8, 18, fz);   // 岩壁線不要太直（瀑布附近保持原樣）
      var s = sstep(-1.6, 1.6, sdPoly(PL, x, z) + nz), rt = rampT(x, z), wR = rt[0] > -0.15 && rt[0] < 1.15 ? 1 - sstep(RP[4] / 2, RP[4] / 2 + 5, rt[1]) : 0;
      if (wR > 0) s = s * (1 - wR) + sstep(0, 1, rt[0]) * wR;
      return { y: h0 + (h1 - h0) * s, wR: wR };
    };
    var carveAt = function (x, z) { var y = 0, wet = 0, e = 1e9; for (var k = 0; k < fields.length; k++) { var f = self.carveDepthFn(fields[k]), d = f(x, z); y = Math.min(y, d.y); wet = Math.max(wet, d.wet); e = Math.min(e, d.e); } return { y: y, wet: wet, e: e }; };
    if (fields.length) { var dfs = fields.map(function (f) { return self.carveDepthFn(f); }); carveAt = function (x, z) { var y = 0, wet = 0, e = 1e9; for (var k = 0; k < dfs.length; k++) { var d = dfs[k](x, z); y = Math.min(y, d.y); wet = Math.max(wet, d.wet); e = Math.min(e, d.e); } return { y: y, wet: wet, e: e }; }; }
    var gapD = function (x, z) { var m = 1e9; (o.gaps || []).forEach(function (g) { m = Math.min(m, Math.hypot(x - g[0], z - g[1]) - g[2]); }); return m; };
    // ── 每個格點：高度、是否在土地內、潮濕度 ──
    var NN = n * n, VX = new Float32Array(NN), VZ = new Float32Array(NN), VY = new Float32Array(NN), WET = new Float32Array(NN), SD = new Float32Array(NN), DC = new Float32Array(NN), BUMP = new Float32Array(NN), amp = o.amp || 0.8, maxB = o.maxB || 5;
    for (j = 0; j < n; j++) for (i = 0; i < n; i++) {
      var q = j * n + i, x = x0 + i * cell, z = z0 + j * cell, sd = sdPoly(O, x, z); SD[q] = sd; DC[q] = Math.hypot(x - CX, z - CZ);
      if (sd < 0) { var nr = polyNear(O, x, z); if (-sd < cell * 1.5) { x = nr[1]; z = nr[2]; } }   // 外框外一圈的格點收到外框上（邊緣乾淨）
      VX[q] = x; VZ[q] = z;
      var B = baseAt(x, z), y = B.y;
      if (sd > 0) {
        var mk = sstep(3, 14, sd) * (1 - B.wR) * sstep(2.5, 9, Math.abs(sdPoly(PL, x, z))) * sstep(CR + 1, CR + 12, DC[q]) * sstep(2, 10, gapD(x, z));
        var cv = fields.length ? carveAt(x, z) : { y: 0, wet: 0, e: 1e9 }; mk *= sstep(1.5, 8, cv.e);
        var b = mk > 0 ? Math.min(maxB, Math.max(0, sample(Hs, x, z) - sample(Hb, x, z)) * amp + Math.max(0, sample(Hs, x, z) - 6) * 0.12) * mk : 0;
        BUMP[q] = b; y += b + cv.y; WET[q] = cv.wet;
      } else if (fields.length && SD[q] > -cell * 1.6) { var cv2 = carveAt(VX[q], VZ[q]); y += cv2.y; WET[q] = cv2.wet; }   // 河道從土地邊緣流出去：邊緣也要挖下去
      VY[q] = y;
    }
    // 兩次平滑起伏（保留岩壁與河道：只平滑起伏量）
    for (var ps = 0; ps < 2; ps++) { var Tb = new Float32Array(BUMP); for (j = 1; j < n - 1; j++) for (i = 1; i < n - 1; i++) { var q2 = j * n + i; if (SD[q2] <= 0) continue; var sm = 0; for (var dj = -1; dj <= 1; dj++) for (var di = -1; di <= 1; di++) sm += Tb[q2 + dj * n + di]; var nb = sm / 9; VY[q2] += nb - BUMP[q2]; BUMP[q2] = nb; } }
    var landY = function (x, z) {   // 地面高度（內插）
      var fx = (x - x0) / cell, fz = (z - z0) / cell, a = Math.floor(fx), b = Math.floor(fz); if (a < 0 || b < 0 || a >= n - 1 || b >= n - 1) return h0;
      var tx = fx - a, tz = fz - b, A = function (u, v) { return VY[v * n + u]; };
      return (A(a, b) * (1 - tx) + A(a + 1, b) * tx) * (1 - tz) + (A(a, b + 1) * (1 - tx) + A(a + 1, b + 1) * tx) * tz;
    };
    this.pcgLandY = landY;
    // ── 物理：可走地面（格子）＋陡坡／岩壁擋住；外框外一圈填鄰近高度但擋住（邊緣不會突然往下陷） ──
    var hts = new Float32Array(NN).fill(NaN), bits = new Uint8Array(Math.ceil(NN / 8)), setBit = function (qq) { bits[qq >> 3] |= 1 << (qq & 7); };
    for (q = 0; q < NN; q++) if (SD[q] > 0 && DC[q] > CR - 10) hts[q] = VY[q];
    for (j = 1; j < n - 1; j++) for (i = 1; i < n - 1; i++) { q = j * n + i; if (hts[q] !== hts[q]) continue; var mx = 0; [1, -1, n, -n].forEach(function (dq) { var v2 = hts[q + dq]; if (v2 === v2) mx = Math.max(mx, Math.abs(v2 - hts[q])); }); if (mx > cell * 0.8) setBit(q); }
    var fill = []; for (j = 1; j < n - 1; j++) for (i = 1; i < n - 1; i++) { q = j * n + i; if (hts[q] === hts[q] || SD[q] > 0) continue; var nv = null; [1, -1, n, -n].forEach(function (dq) { var v3 = hts[q + dq]; if (v3 === v3 && SD[q + dq] > 0) nv = nv == null ? v3 : Math.max(nv, v3); }); if (nv != null) fill.push([q, nv]); }
    fill.forEach(function (f) { var fi = f[0] % n, fj = Math.floor(f[0] / n); if (gapD(x0 + fi * cell, z0 + fj * cell) < 0) return; hts[f[0]] = f[1]; setBit(f[0]); });   // 橋頭、河谷入口不擋
    // 原本圓形村莊裡的格子不要（交給村莊自己的地面）
    for (q = 0; q < NN; q++) if (DC[q] <= CR - 10) hts[q] = NaN;
    ph.addGridObstacle({ x: x0 - cell / 2 + half, z: z0 - cell / 2 + half, rot: 0, n: n, cell: cell, half: half, bits: bits, hts: hts, floor: h0, base: h0 - 1, top: h1 + 60, tag: "pcgLand" });
    // ── 外觀：草地（緩坡）與岩面（陡坡、岩壁）分成兩張網格 ──
    var LR = SZ / 5.04, lawn = this.mats.pcgLandLawn || (this.mats.pcgLandLawn = (function () { var m = M.lawn.clone(); m.map = self.realTex("grass_diff_1k.jpg", 1, LR, LR); m.normalMap = self.realTex("grass_nor_1k.jpg", 0, LR, LR); m.vertexColors = true; return m; })());
    var rockM = this.triRock ? this.triRock({ weights: true }) : this.mat("rockDark"), rockC = this.triRock ? this.triRock({}) : rockM;
    var GL = { pos: [], col: [], uv: [], idx: [], map: {} }, GR = { pos: [], col: [], uv: [], idx: [], map: {} };
    var vtx = function (G, qq, rock) {
      if (G.map[qq] != null) return G.map[qq];
      var yy = VY[qq] - (rock ? 0 : 0.06 * (1 - sstep(CR - 1, CR + 1.5, DC[qq])));
      G.map[qq] = G.pos.length / 3; G.pos.push(VX[qq], yy, VZ[qq]);
      if (rock) G.col.push(VY[qq] + 3, 0, 0); else { var g = 1 - WET[qq] * 0.62; G.col.push(g * (0.94 + Math.min(0.1, BUMP[qq] * 0.03)), g * (1 - WET[qq] * 0.12), g * (1 - WET[qq] * 0.25)); }
      G.uv.push((VX[qq] - x0) / SZ, (VZ[qq] - z0) / SZ); return G.map[qq];
    };
    for (j = 0; j < n - 1; j++) for (i = 0; i < n - 1; i++) {
      var qa = j * n + i, Q4 = [qa, qa + 1, qa + n, qa + n + 1];
      if (SD[Q4[0]] <= 0 && SD[Q4[1]] <= 0 && SD[Q4[2]] <= 0 && SD[Q4[3]] <= 0) continue;
      if (DC[Q4[0]] < CR - 2.5 && DC[Q4[1]] < CR - 2.5 && DC[Q4[2]] < CR - 2.5 && DC[Q4[3]] < CR - 2.5) continue;
      [[Q4[0], Q4[2], Q4[1]], [Q4[1], Q4[2], Q4[3]]].forEach(function (T) {
        var dy = Math.max(Math.abs(VY[T[0]] - VY[T[1]]), Math.abs(VY[T[1]] - VY[T[2]]), Math.abs(VY[T[0]] - VY[T[2]])), rock = dy > cell * 0.9, G = rock ? GR : GL;
        G.idx.push(vtx(G, T[0], rock), vtx(G, T[1], rock), vtx(G, T[2], rock));
      });
    }
    var mkMesh = function (G, mat, cast) { if (!G.idx.length) return; var gg = new THREE.BufferGeometry(); gg.setAttribute("position", new THREE.Float32BufferAttribute(G.pos, 3)); gg.setAttribute("color", new THREE.Float32BufferAttribute(G.col, 3)); gg.setAttribute("uv", new THREE.Float32BufferAttribute(G.uv, 2)); gg.setIndex(G.idx); gg.computeVertexNormals(); var m = new THREE.Mesh(gg, mat); m.receiveShadow = true; m.castShadow = !!cast; self.live.add(m); return m; };
    mkMesh(GL, lawn, false); mkMesh(GR, rockC, !lowq);
    // ── 島緣岩壁＋往下收的島底（外框一圈；和原本圓形村莊重疊的地方不做） ──
    var ring = [], perim = 0, k;
    for (k = 0; k < O.length; k++) { var a0 = O[k], b0 = O[(k + 1) % O.length], L0 = Math.hypot(b0[0] - a0[0], b0[1] - a0[1]), ns = Math.max(1, Math.round(L0 / 3)); for (var t = 0; t < ns; t++) { var f0 = t / ns; ring.push([a0[0] + (b0[0] - a0[0]) * f0, a0[1] + (b0[1] - a0[1]) * f0]); } }
    var cxm = 0, czm = 0; ring.forEach(function (p) { cxm += p[0]; czm += p[1]; }); cxm /= ring.length; czm /= ring.length;
    var LAY = [[0.05, -0.35], [1.2, 0.4], [5, 2.2], [12, 6], [22, 11], [34, 17], [46, 24]], NLY = LAY.length;
    var sp = [], sc = [], si = [], cols = [];
    ring.forEach(function (p, idx) {
      var pa = ring[(idx + ring.length - 1) % ring.length], pb = ring[(idx + 1) % ring.length], tx = pb[0] - pa[0], tz = pb[1] - pa[1], tl = Math.hypot(tx, tz) || 1, nx = tz / tl, nz = -tx / tl;
      if (inPoly(O, p[0] + nx * 2, p[1] + nz * 2)) { nx = -nx; nz = -nz; }   // 往外的法線
      var top = baseAt(p[0], p[1]).y + (fields.length ? Math.min(carveAt(p[0], p[1]).y, carveAt(p[0] + tx / tl * 1.6, p[1] + tz / tl * 1.6).y, carveAt(p[0] - tx / tl * 1.6, p[1] - tz / tl * 1.6).y) : 0), col = [];
      for (var l = 0; l < NLY; l++) { var jit = l ? (r() - 0.5) * 2.4 : 0, dd = LAY[l][0] * (l > 2 ? 1 + (r() - 0.5) * 0.25 : 1); col.push(sp.length / 3); sp.push(p[0] - nx * (LAY[l][1] + jit), top - dd, p[1] - nz * (LAY[l][1] + jit)); sc.push(top + 2.5, 0, 0); }
      cols.push({ v: col, skip: Math.hypot(p[0] - CX, p[1] - CZ) < CR + 1 });
    });
    for (k = 0; k < cols.length; k++) { var A1 = cols[k], B1 = cols[(k + 1) % cols.length]; if (A1.skip || B1.skip) continue; for (var l2 = 0; l2 < NLY - 1; l2++) si.push(A1.v[l2], A1.v[l2 + 1], B1.v[l2], B1.v[l2], A1.v[l2 + 1], B1.v[l2 + 1]); }
    var bc = sp.length / 3; sp.push(cxm, h0 - 62, czm); sc.push(0, 0, 0);
    for (k = 0; k < cols.length; k++) { var A2 = cols[k], B2 = cols[(k + 1) % cols.length]; if (A2.skip || B2.skip) continue; si.push(A2.v[NLY - 1], bc, B2.v[NLY - 1]); }
    var sk = new THREE.BufferGeometry(); sk.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3)); sk.setAttribute("color", new THREE.Float32BufferAttribute(sc, 3)); sk.setIndex(si); sk.computeVertexNormals();
    var skm = new THREE.Mesh(sk, rockM); skm.castShadow = false; skm.receiveShadow = true; this.live.add(skm);
    this.phys.solids.push({ x: (minx + maxx) / 2, z: (minz + maxz) / 2, rx: (maxx - minx) / 2, rz: (maxz - minz) / 2, top: h0 - 1, bottom: h0 - 60 });   // 鏡頭碰撞：只到中層地面下方
    // ── 護欄：沿外框內縮 1 公尺；和村莊重疊處、橋頭留缺口 ──
    this.railJobs.push(function () {
      var run = [], flush = function () { if (run.length > 1) self.realRail(run, null, h0, 14, function () { return true; }); run = []; };
      for (var k3 = 0; k3 <= ring.length; k3++) {
        var p3 = ring[k3 % ring.length], pa3 = ring[(k3 + ring.length - 1) % ring.length], pb3 = ring[(k3 + 1) % ring.length], tx3 = pb3[0] - pa3[0], tz3 = pb3[1] - pa3[1], tl3 = Math.hypot(tx3, tz3) || 1, nx3 = tz3 / tl3, nz3 = -tx3 / tl3;
        if (!inPoly(O, p3[0] + nx3 * 2, p3[1] + nz3 * 2)) { nx3 = -nx3; nz3 = -nz3; }   // 往內
        var rx = p3[0] + nx3 * 1.0, rz = p3[1] + nz3 * 1.0;
        if (Math.hypot(rx - CX, rz - CZ) < CR + 1.5 || gapD(rx, rz) < 0) { flush(); continue; }
        run.push([rx, rz, landY(rx, rz)]);
      }
      flush();
    });
    // ── 高台邊緣的瀑布（落進下方池塘） ──
    (o.falls || []).forEach(function (f) {   // 岩壁形狀（給水流留間隙）：fall 點往後 100 公尺當圓心，岩面距離＝100＋往外的偏移
      var cx = f.x - Math.cos(f.a) * 100, cz = f.z - Math.sin(f.a) * 100;
      self.waterfall(f.x, f.y, f.z, f.a, f.w, 10, { real: true, vert: true, land: f.land, hug: { cx: cx, cz: cz, f: function (yy) { if (yy < h0 - 0.2) return null; var t = Math.max(0, Math.min(1, (yy - h0) / (h1 - h0))); return 100 + 0.6 + (1 - t) * 3.4; } } });
    });
    // ── 岩壁腳下的落石 ──
    var stones = this.geo("pebble", function () { return new THREE.IcosahedronGeometry(1, 0); }), rockS = this.triRock ? this.triRock({}) : "rockDark";
    for (k = 0; k < PL.length; k++) { var a4 = PL[k], b4 = PL[(k + 1) % PL.length], L4 = Math.hypot(b4[0] - a4[0], b4[1] - a4[1]), n4 = Math.floor(L4 / 9);
      for (var t4 = 0; t4 < n4; t4++) { var f4 = (t4 + r()) / n4, px4 = a4[0] + (b4[0] - a4[0]) * f4, pz4 = a4[1] + (b4[1] - a4[1]) * f4, mx4 = (b4[1] - a4[1]) / L4, mz4 = -(b4[0] - a4[0]) / L4;
        if (inPoly(PL, px4 + mx4 * 3, pz4 + mz4 * 3)) { mx4 = -mx4; mz4 = -mz4; }
        var qx = px4 + mx4 * (2.2 + r() * 2), qz = pz4 + mz4 * (2.2 + r() * 2); if (sdPoly(O, qx, qz) < 3 || rampT(qx, qz)[1] < RP[4] / 2 + 4 || (fields.length && carveAt(qx, qz).e < 2)) continue;
        var ss = 0.9 + r() * 1.6, yy4 = landY(qx, qz); self.put(stones, rockS, qx, yy4 + ss * 0.15, qz, r() * 6, ss, ss * (0.5 + r() * 0.3), ss * (0.8 + r() * 0.4), { cast: !lowq }, r() * 3, r() * 3); } }
    // ── 森林（等建築與橋都好了才放）：PCG 的樹木、灌木、岩石位置，換成寫實樹種 ──
    this.railJobs.unshift(function () {
      var okAt = function (x, z, need) {
        if (sdPoly(O, x, z) < need + 2.5 || Math.hypot(x - CX, z - CZ) < CR + need + 1) return false;
        if (Math.abs(sdPoly(PL, x, z)) < need + 3 || rampT(x, z)[1] < RP[4] / 2 + need + 1 || gapD(x, z) < need + 3) return false;
        if (fields.length && carveAt(x, z).e < need + 1.5) return false;
        var yy = landY(x, z); if (Math.abs(landY(x + 1.5, z) - yy) > 1.1 || Math.abs(landY(x, z + 1.5) - yy) > 1.1) return false;
        return !ph.blocked(x, z, yy, need);
      };
      var st = { trees: 0, kinds: {}, rocks: 0, bushes: 0, bamboo: 0 }, add = function (k4) { st.kinds[k4] = (st.kinds[k4] || 0) + 1; st.trees++; };
      // 河上的小瀑布（PCG 地標的位置比例）
      var RV = o.river || [], lm = D.landmarks || [];
      if (RV.length > 1) {
        var RL = [0]; for (var k5 = 1; k5 < RV.length; k5++) RL.push(RL[k5 - 1] + Math.hypot(RV[k5][0] - RV[k5 - 1][0], RV[k5][1] - RV[k5 - 1][1]));
        var along = function (tt) { var Lq = RL[RL.length - 1] * tt; for (var k6 = 1; k6 < RV.length; k6++) if (RL[k6] >= Lq || k6 === RV.length - 1) { var ff = (Lq - RL[k6 - 1]) / (RL[k6] - RL[k6 - 1] || 1), aa = RV[k6 - 1], bb = RV[k6]; return { x: aa[0] + (bb[0] - aa[0]) * ff, z: aa[1] + (bb[1] - aa[1]) * ff, ang: Math.atan2(bb[1] - aa[1], bb[0] - aa[0]) }; } };
        var cas = lm.filter(function (L) { return L.kind === "cascade"; })[0];
        if (cas && self.realFallLayers) {
          var A = along(Math.min(0.8, Math.max(0.3, cas.z / D.size * 2))), nx5 = -Math.sin(A.ang), nz5 = Math.cos(A.ang), wd = o.riverW || 6, wy = h0 - 0.45, drop = 0.75;
          for (var s2 = -3; s2 <= 3; s2++) { var pss = 0.75 + r() * 0.5; self.put(stones, rockS, A.x + nx5 * s2 * wd / 6.5 - Math.cos(A.ang) * 0.5, wy + drop * 0.35, A.z + nz5 * s2 * wd / 6.5 - Math.sin(A.ang) * 0.5, r() * 6, pss, pss * 0.6, pss, { cast: false }, r() * 3, r() * 3); }
          self.realFallLayers(A.x, wy + drop, A.z, A.ang, wd * 0.8, drop + 0.1, [0, 0.06, 0.16, 0.3, 0.48], 4, wy, null, 0.22);
          self.pcgCascade = [A.x, A.z];
        }
      }
      // 古樹：PCG 的兩個古樹位置，放不下就在附近找
      lm.filter(function (L) { return L.kind === "ancient"; }).forEach(function (L, li) {
        var p0 = toW(L.x, L.z), got = null;
        for (var tr2 = 0; tr2 < 90 && !got; tr2++) { var aa = tr2 * 2.4, dd = tr2 * 1.6, px = p0[0] + Math.cos(aa) * dd, pz = p0[1] + Math.sin(aa) * dd; if (okAt(px, pz, 7)) got = [px, pz]; }
        if (!got) return; var ty = landY(got[0], got[1]);
        self.realTree({ x: got[0], y: ty, z: got[1], kind: "zelkova", seed: 7300 + li * 13, scale: 1.5 });
        for (var q3 = 0; q3 < 9; q3++) { var a3 = q3 / 9 * 6.283 + r() * 0.3, d3 = 2.6 + r() * 0.9, s3 = 0.45 + r() * 0.5, sx3 = got[0] + Math.cos(a3) * d3, sz3 = got[1] + Math.sin(a3) * d3; self.put(stones, rockS, sx3, landY(sx3, sz3) + s3 * 0.15, sz3, r() * 6, s3, s3 * 0.55, s3, { cast: false }, r() * 3, r() * 3); }
        (self.pcgAncient || (self.pcgAncient = [])).push(got); add("古樹");
      });
      // 樹木：PCG 的 8 種模型 → 學院的寫實樹種（櫸木、紅楓、松樹、櫻花、柏樹）
      var KIND = ["zelkova", "maple", "zelkova", "cherry", "pine", "cypress", "maple", "pine"], NAME = { zelkova: "櫸木", maple: "紅楓", pine: "松樹", cherry: "櫻花", cypress: "柏樹" };
      var tr = D.trees.slice().sort(function (a, b) { return (a[0] * 7 + a[2] * 13) % 17 - (b[0] * 7 + b[2] * 13) % 17; }), maxT = o.trees || 36;
      for (var k7 = 0; k7 < tr.length && st.trees < maxT; k7++) {
        var p = toW(tr[k7][0], tr[k7][2]), kind = KIND[tr[k7][5] % KIND.length], need = kind === "cypress" ? 2.5 : kind === "pine" ? 3.5 : 4.5;
        if (!okAt(p[0], p[1], need)) continue;
        var y = landY(p[0], p[1]), scl = Math.min(1, 0.75 + tr[k7][3] * 0.2);
        if (kind === "cypress") self.realCypress(p[0], y, p[1], 11 + tr[k7][3] * 4, 1.7 + r() * 0.4, 8100 + k7);
        else if (kind === "pine") self.realPine(p[0], y, p[1], 12 + tr[k7][3] * 5, 3.2 + r() * 0.8, 8100 + k7);
        else if (kind === "maple") self.realTree({ x: p[0], y: y, z: p[1], kind: "zelkova", seed: 8100 + k7, scale: scl * 0.9, lite: true, leafMat: self.mapleLeafMat() });
        else self.realTree({ x: p[0], y: y, z: p[1], kind: kind, seed: 8100 + k7, scale: scl, lite: true });
        add(NAME[kind]);
      }
      // 竹林：挑 3 處灌木叢的位置
      var nG = 0;
      for (var k8 = 0; k8 < D.bushes.length && nG < (o.bamboo || 3); k8 += 7) { var pb = toW(D.bushes[k8][0], D.bushes[k8][2]); if (!okAt(pb[0], pb[1], 5)) continue; self.realBamboo(pb[0], landY(pb[0], pb[1]), pb[1], 4.2, 9000 + k8); nG++; }
      st.bamboo = nG;
      // 岩石、灌木與花
      var rk = D.rocks, maxR = o.rocks || 50;
      for (var k9 = 0; k9 < rk.length && st.rocks < maxR; k9++) { var pr = toW(rk[k9][0], rk[k9][2]), sz = (0.5 + rk[k9][3] * 0.9) * 1.6; if (!okAt(pr[0], pr[1], sz * 0.8)) continue; var yr = landY(pr[0], pr[1]);
        self.put(stones, rockS, pr[0], yr + sz * 0.12, pr[1], rk[k9][4], sz, sz * (0.45 + r() * 0.25), sz * (0.8 + r() * 0.4), { cast: !lowq }, r() * 3, r() * 3); if (sz > 1.1) ph.addCircleObstacle(pr[0], pr[1], sz * 0.8, yr - 0.5, yr + sz * 0.5); st.rocks++; }
      var clumps = [];
      for (var k10 = 0; k10 < D.bushes.length && clumps.length < (o.bushes || 70); k10++) { var pq = toW(D.bushes[k10][0], D.bushes[k10][2]), br = 0.7 + D.bushes[k10][3] * 0.6; if (okAt(pq[0], pq[1], br)) clumps.push([pq[0], pq[1], br, landY(pq[0], pq[1])]); }
      if (clumps.length) { var Q = self.realQ(); self.realBush(clumps, h0, Math.round(clumps.length * 80 * Q), r, 1.15);
        [[0xffffff, 14, 0.055, 14], [0xf6c26b, 5, 0.05, 10], [0xd987ff, 5, 0.045, 8], [0xff8fb8, 5, 0.05, 6]].forEach(function (F) { self.realFlowers(clumps, h0, Math.round(clumps.length * F[3] * Q), F[0], F[1], F[2], r, true); }); }
      st.bushes = clumps.length;
      // 草葉（跟著地形高低）
      var cxL = (minx + maxx) / 2, czL = (minz + maxz) / 2, RLd = Math.hypot(maxx - minx, maxz - minz) / 2;
      self.realBlades(cxL, czL, RLd, h0, function (x, z) { var sd2 = sdPoly(O, x, z); if (sd2 < 1.2 || Math.hypot(x - CX, z - CZ) < CR) return 0; if (Math.abs(sdPoly(PL, x, z)) < 2.2) return 0; if (fields.length && carveAt(x, z).e < 2.6) return 0; return 0.5; }, lowq ? 7000 : 20000, landY);
      self.pcgLandStats = st;
    });
    return { y: landY };
  };

  /** 紅楓葉：同一張葉片貼圖，顏色改成紅橙（依葉片明暗分出朱紅、橙、金黃） */
  P.mapleLeafMat = function () {
    if (this.mats.realMaple) return this.mats.realMaple;
    var M = this.realMats(), m = M.leaves.clone(), base = M.leaves.onBeforeCompile;
    m.onBeforeCompile = function (sh) {
      base(sh);
      sh.fragmentShader = sh.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n{ float L = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); float v = fract(sin(dot(floor(vUv * 9.0), vec2(12.9898, 78.233))) * 43758.5453);\n diffuseColor.rgb = mix(vec3(0.62, 0.07, 0.03), vec3(0.95, 0.42, 0.06), v) * (0.55 + L * 2.2); }");
    };
    m.customProgramCacheKey = function () { return "realmaple"; };
    return (this.mats.realMaple = m);
  };

  /** 松樹：筆直樹幹＋一層層往下垂的針葉層（下寬上窄），深藍綠色 */
  P.realPine = function (x, y, z, H, R, seed) {
    var THREE = this.THREE, M = this.realMats(), r = rng(seed || 71), Q = this.realQ(), lowq = this.low || this.phone;
    var tg = this.geo("realPineTrunk", function () { var g = new THREE.CylinderGeometry(0.12, 0.42, 1, 8, 1); g.translate(0, 0.5, 0); return g; });
    this.put(tg, M.zelkova, x, y - 0.2, z, r() * 6, 1, H * 0.92, 1);
    var core = this.geo("realPineCore", function () { var g = new THREE.ConeGeometry(1, 1, 9, 1, true); g.translate(0, 0.5, 0); return g; });
    var cm = this.mats.realPineCore || (this.mats.realPineCore = new THREE.MeshStandardMaterial({ color: 0x15241a, roughness: 0.95, side: THREE.DoubleSide }));
    var T = 6, bot = H * 0.22;
    for (var t = 0; t < T; t++) { var f = t / T, ty = bot + f * (H - bot) * 0.92, tr = R * (1 - f * 0.8); this.put(core, cm, x, y + ty, z, r() * 6, tr * 0.72, (H - bot) / T * 1.25, tr * 0.72); }
    var card = new THREE.PlaneGeometry(1, 1), n = Math.round((lowq ? 1100 : 2400) * Q), offs = new Float32Array(n * 2), OF = [[0.03, 0.47], [0.03, 0.1], [0.27, 0.62], [0.26, 0.25], [0.02, 0.72]];
    var lv = new THREE.InstancedMesh(card, M.leaves, n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), mt = new THREE.Matrix4(), v = new THREE.Vector3(), out = new THREE.Vector3(), s3 = new THREE.Vector3(), col = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);
    for (var i = 0; i < n; i++) {
      var tl = Math.floor(r() * T), f2 = tl / T, rr0 = R * (1 - f2 * 0.8), a = r() * 6.283, rr = rr0 * Math.pow(r(), 0.45), droop = (rr / rr0) * 0.9;
      var pos = new THREE.Vector3(Math.cos(a) * rr, bot + f2 * (H - bot) * 0.92 + (H - bot) / T * (0.85 - droop) + (r() - 0.5) * 0.3, Math.sin(a) * rr);
      out.set(Math.cos(a), 0.35, Math.sin(a)).normalize(); mt.lookAt(pos, pos.clone().add(out), UP); q.setFromRotationMatrix(mt); q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 1.2, (r() - 0.5) * 1.2, r() * 6.28)));
      var sz = 0.45 + r() * 0.25; m4.compose(pos.add(v.set(x, y, z)), q, s3.set(sz * 0.8, sz * 1.5, sz)); lv.setMatrixAt(i, m4);
      var lit = 0.32 + 0.42 * (rr / rr0) + 0.1 * f2; col.setRGB(lit * 0.42, lit * 0.62, lit * 0.5); lv.setColorAt(i, col);
      var oo = OF[Math.floor(r() * OF.length)]; offs[i * 2] = oo[0]; offs[i * 2 + 1] = oo[1];
    }
    card.setAttribute("uvOff", new THREE.InstancedBufferAttribute(offs, 2)); lv.castShadow = !this.low; lv.receiveShadow = true;
    lv.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaMap: M.leafA, alphaTest: 0.42 }); this.realAdd(lv);
    this.phys.addCircleObstacle(x, z, 0.7, y - 0.5, y + H);
  };

  /** 竹林：一叢細長竹竿（有竹節）＋頂端的竹葉 */
  P.realBamboo = function (x, y, z, R, seed) {
    var THREE = this.THREE, M = this.realMats(), r = rng(seed || 81), Q = this.realQ(), lowq = this.low || this.phone, NC = lowq ? 12 : 22;
    var cg = this.geo("realBambooCulm", function () { var g = new THREE.CylinderGeometry(0.07, 0.09, 1, 6, 8); g.translate(0, 0.5, 0); var p = g.attributes.position, c = []; for (var i = 0; i < p.count; i++) { var yy = p.getY(i), nd = Math.abs((yy * 8) % 1 - 0.5) > 0.46 ? 0.72 : 1; c.push(0.52 * nd, 0.66 * nd, 0.28 * nd); } g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); return g; });
    var bm = this.mats.realBamboo || (this.mats.realBamboo = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.55 }));
    var culms = new THREE.InstancedMesh(cg, bm, NC), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s3 = new THREE.Vector3(), tops = [];
    for (var i = 0; i < NC; i++) { var a = r() * 6.283, rr = Math.sqrt(r()) * R, H = 8 + r() * 5, lx = (r() - 0.5) * 0.12, lz = (r() - 0.5) * 0.12, w = 0.8 + r() * 0.6;
      e.set(lx, 0, lz); q.setFromEuler(e); m4.compose(v.set(x + Math.cos(a) * rr, y - 0.1, z + Math.sin(a) * rr), q, s3.set(w, H, w)); culms.setMatrixAt(i, m4);
      tops.push([x + Math.cos(a) * rr + Math.sin(lz) * H * -1, y + H, z + Math.sin(a) * rr + Math.sin(lx) * H, H]); }
    culms.castShadow = !this.low; culms.receiveShadow = true; this.realAdd(culms);
    var card = new THREE.PlaneGeometry(1, 1), n = Math.round((lowq ? 700 : 1600) * Q), offs = new Float32Array(n * 2), OF = [[0.03, 0.47], [0.03, 0.1], [0.27, 0.62]];
    var lv = new THREE.InstancedMesh(card, M.leaves, n), col = new THREE.Color();
    for (i = 0; i < n; i++) { var t = tops[i % tops.length], hh = t[3] * (0.45 + Math.pow(r(), 0.6) * 0.55), a2 = r() * 6.283, rr2 = 0.4 + r() * 1.6 * (hh / t[3]);
      e.set((r() - 0.5) * 1.4, r() * 6.28, (r() - 0.5) * 1.4, "YXZ"); q.setFromEuler(e); var sz = 0.32 + r() * 0.18;
      m4.compose(v.set(t[0] + Math.cos(a2) * rr2, (t[1] - t[3]) + hh, t[2] + Math.sin(a2) * rr2), q, s3.set(sz * 0.45, sz * 1.6, sz)); lv.setMatrixAt(i, m4);
      var lit = 0.55 + r() * 0.35; col.setRGB(lit * 0.75, lit * 0.95, lit * 0.45); lv.setColorAt(i, col); var oo = OF[Math.floor(r() * OF.length)]; offs[i * 2] = oo[0]; offs[i * 2 + 1] = oo[1]; }
    card.setAttribute("uvOff", new THREE.InstancedBufferAttribute(offs, 2)); lv.castShadow = !this.low; lv.receiveShadow = true;
    lv.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaMap: M.leafA, alphaTest: 0.42 }); this.realAdd(lv);
    this.phys.addCircleObstacle(x, z, R * 0.85, y - 0.5, y + 12);
  };

  /* ===================== 河谷（夾在島與島之間的長條土地，河水一層層往下） =====================
   * o = { pts: [[x,z],...]（河道中心線，公尺）, hw（土地半寬）, ww（水面寬）, levels: [[t, 高度],...]（t＝沿河比例，從這裡開始換成這一層）,
   *       end: { land（落點水面高度；沒有＝落進雲海）}, seed } — 起點接在別的土地上（不做起點岩壁） */
  P.riverValley = function (o) {
    var THREE = this.THREE, self = this, M = this.realMats(), ph = this.phys, r = rng(o.seed || 91), lowq = this.low || this.phone;
    var curve = new THREE.CatmullRomCurve3(o.pts.map(function (q) { return new THREE.Vector3(q[0], 0, q[1]); }), false, "centripetal"), L = curve.getLength(), NS = Math.max(8, Math.ceil(L / 2)), Pp = curve.getSpacedPoints(NS);
    var lv = o.levels;
    if (o.auto) {   // 河面要低於兩側平地：每個斷面量兩側地面（取低的一側）往下 margin，沿河只降不升，分成幾層（每層之間一道瀑布）
      var A = o.auto, gs = [], kk0;
      for (kk0 = 0; kk0 <= NS; kk0++) {
        var a0 = Pp[Math.max(0, kk0 - 1)], b0 = Pp[Math.min(NS, kk0 + 1)], dx0 = b0.x - a0.x, dz0 = b0.z - a0.z, l0 = Math.hypot(dx0, dz0) || 1, gm = null;
        [o.hw + 3, o.hw + 6, -o.hw - 3, -o.hw - 6].forEach(function (sOff) { var g = ph.groundAt(Pp[kk0].x - dz0 / l0 * sOff, Pp[kk0].z + dx0 / l0 * sOff, 400); if (g != null) gm = gm == null ? g : Math.min(gm, g); });
        gs.push(gm);
      }
      for (kk0 = 1; kk0 <= NS; kk0++) if (gs[kk0] == null) gs[kk0] = gs[kk0 - 1]; for (kk0 = NS - 1; kk0 >= 0; kk0--) if (gs[kk0] == null) gs[kk0] = gs[kk0 + 1];
      var floorH = o.end && o.end.land != null ? o.end.land + 3 : -1e9, cur = Math.max(floorH, Math.min(A.start - 3, (gs[0] == null ? A.start : gs[0]) - A.margin)), run = cur;
      lv = [[0, A.start], [2 / NS, cur]];
      var kH = 2;
      if (A.hold) {   // hold：{ to:[x,z], h }＝到這個位置以前保持固定高度（分流點：要和旁邊村莊的河面同高）
        var bH = 1e9; Pp.forEach(function (q, k) { var d = Math.hypot(q.x - A.hold.to[0], q.z - A.hold.to[1]); if (d < bH) { bH = d; kH = k; } }); cur = run = A.hold.h; lv[1][1] = cur;
      }
      for (kk0 = kH + 1; kk0 <= NS; kk0++) { var tg = Math.max(floorH, (gs[kk0] == null ? cur : gs[kk0]) - A.margin); run = Math.min(run, tg); if (run < cur - 0.01 && kk0 < NS - 2) { cur = Math.max(floorH, run - (A.step || 2.5)); if (kk0 / NS - lv[lv.length - 1][0] < 4 / NS) lv[lv.length - 1][1] = cur; else lv.push([kk0 / NS, cur]); run = cur; } }   // 太近的兩次下降合成一道瀑布
      this.valleyLevels = (this.valleyLevels || []).concat([lv.map(function (q) { return [+q[0].toFixed(2), +q[1].toFixed(1)]; })]);
    }
    var lvAt = function (t) { var h = lv[0][1]; for (var k = 0; k < lv.length; k++) if (t >= lv[k][0] - 1e-6) h = lv[k][1]; return h; };
    var WW = o.ww, HW = o.hw, D0 = 0.95, J = 20, U = []; for (var j = 0; j <= J; j++) { var f = j / J * 2 - 1; U.push(Math.sign(f) * Math.pow(Math.abs(f), 1.35)); }   // 橫向取樣（中間密）
    var S = [];   // 每個斷面：中心、法線、半寬、層高
    for (var k = 0; k <= NS; k++) {
      var a = Pp[Math.max(0, k - 1)], b = Pp[Math.min(NS, k + 1)], tx = b.x - a.x, tz = b.z - a.z, tl = Math.hypot(tx, tz) || 1, t = k / NS, sd = t * L;
      var hw = HW * (1 + 0.1 * Math.sin(sd * 0.09 + 1.3) * sstep(0, 12, sd)), base = lvAt(t);
      S.push({ x: Pp[k].x, z: Pp[k].z, tx: tx / tl, tz: tz / tl, nx: -tz / tl, nz: tx / tl, hw: hw, h: base, t: t, s: sd });
    }
    var prof = function (sc, u) {   // 斷面高度：河道（往下挖）＋河岸緩坡＋外側微微隆起
      var au = Math.abs(u), y = sc.h;
      if (au < WW / 2) y -= D0 * 0.85 + Math.min(1, (WW / 2 - au) / 1.5) * D0 * 0.6; else if (au < WW / 2 + 2.2) y -= D0 * 0.85 * Math.pow(1 - (au - WW / 2) / 2.2, 1.6);   // 和 carveDepthFn 同一種斷面：河谷和池塘的岸線才接得上
      return y + 0.7 * sstep(WW / 2 + 3, sc.hw, au) * sstep(0, 14, sc.s);
    };
    var cutF = o.cut ? this.carveDepthFn(o.cut) : null, topAt = function (c, u) { var y = prof(c, u); if (cutF) { var D = cutF(c.x + c.nx * u, c.z + c.nz * u); if (D.y < -0.02) y = Math.min(y, c.h + D.y); } return y; };   // cut：支流的河道從河岸切出去
    var GL = { pos: [], col: [], uv: [], idx: [] }, GR = { pos: [], col: [], uv: [], idx: [] }, V = [];
    for (k = 0; k <= NS; k++) { V.push([]); for (j = 0; j <= J; j++) { var sc = S[k], u = U[j] * sc.hw; V[k].push([sc.x + sc.nx * u, topAt(sc, u), sc.z + sc.nz * u, Math.abs(u) < WW / 2 + 1.5 ? 1 - sstep(WW / 2, WW / 2 + 1.5, Math.abs(u)) : 0]); } }
    var push = function (G, p, rock) { var id = G.pos.length / 3; G.pos.push(p[0], p[1], p[2]); if (rock) G.col.push(p[1] + 3, 0, 0); else { var g = 1 - p[3] * 0.62; G.col.push(g * 0.95, g * (1 - p[3] * 0.12), g * (1 - p[3] * 0.25)); } G.uv.push(p[0] / 5.04, p[2] / 5.04); return id; };
    for (k = 0; k < NS; k++) for (j = 0; j < J; j++) {
      var q = [V[k][j], V[k + 1][j], V[k][j + 1], V[k + 1][j + 1]], dy = Math.max(Math.abs(q[0][1] - q[1][1]), Math.abs(q[2][1] - q[3][1])), rock = dy > 1.6, G = rock ? GR : GL;
      var i0 = push(G, q[0], rock), i1 = push(G, q[1], rock), i2 = push(G, q[2], rock), i3 = push(G, q[3], rock); G.idx.push(i0, i2, i1, i1, i2, i3);
    }
    var lawn = this.mats.valleyLawn || (this.mats.valleyLawn = (function () { var m = M.lawn.clone(); m.map = self.realTex("grass_diff_1k.jpg", 1, 1, 1); m.normalMap = self.realTex("grass_nor_1k.jpg", 0, 1, 1); m.vertexColors = true; return m; })());
    var rockW = this.triRock ? this.triRock({ weights: true }) : this.mat("rockDark"), rockC = this.triRock ? this.triRock({}) : rockW;
    var mk = function (G, mat) { if (!G.idx.length) return; var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(G.pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(G.col, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(G.uv, 2)); g.setIndex(G.idx); g.computeVertexNormals(); var m = new THREE.Mesh(g, mat); m.receiveShadow = true; self.live.add(m); };
    mk(GL, lawn); mk(GR, rockC);
    // ── 兩側岩壁＋島底（深度不超過下方別的地面，懸在其他島上方時不會插進去） ──
    var sp = [], sc2 = [], si = [], LAY = [[0.05, -0.3], [1.5, 0.5], [6, 2], [13, 4.5], [22, 7]], NL = LAY.length;
    var below = function (x, z, y) { var g = ph.groundAt(x, z, y - 1.5); return g == null ? -1e9 : g; };
    var cols = [];
    for (k = 0; k <= NS; k++) { var row = []; [-1, 1].forEach(function (sd) {
        var c = S[k], ex = c.x + c.nx * c.hw * sd, ez = c.z + c.nz * c.hw * sd, top = topAt(c, c.hw * sd), lim = top - below(ex, ez, top) - 0.6, ids = [];
        var kD = Math.max(0.05, Math.min(LAY[NL - 1][0], lim)) / LAY[NL - 1][0];   // 下方有別的地面時整體壓淺
        for (var l = 0; l < NL; l++) { var dd = Math.max(0.05, LAY[l][0] * kD * (l > 1 ? 1 + (r() - 0.5) * 0.3 : 1)), ii = LAY[l][1] * Math.min(1, kD * 1.5) + (l ? (r() - 0.5) * 1.6 * kD : 0);
          ids.push(sp.length / 3); sp.push(ex - c.nx * sd * ii, top - dd, ez - c.nz * sd * ii); sc2.push(top + 2.5, 0, 0); }
        row.push(ids); }); cols.push(row); }
    for (k = 0; k < NS; k++) for (var sd2 = 0; sd2 < 2; sd2++) for (var l2 = 0; l2 < NL - 1; l2++) { var A = cols[k][sd2], B = cols[k + 1][sd2]; si.push(A[l2], A[l2 + 1], B[l2], B[l2], A[l2 + 1], B[l2 + 1]); }
    for (k = 0; k < NS; k++) { var a1 = cols[k][0][NL - 1], b1 = cols[k][1][NL - 1], a2 = cols[k + 1][0][NL - 1], b2 = cols[k + 1][1][NL - 1]; si.push(a1, a2, b1, b1, a2, b2); }
    // 終點的岩壁（瀑布後面）
    var cE = S[NS], eb = sp.length / 3; for (j = 0; j <= J; j++) { var pE = V[NS][j]; sp.push(pE[0], pE[1] - 0.05, pE[2]); sc2.push(pE[1] + 2.5, 0, 0); }
    var limE = cE.h - below(cE.x, cE.z, cE.h) - 0.6, ebot = sp.length / 3; sp.push(cE.x - cE.tx * 4, cE.h - Math.min(24, Math.max(1, limE)), cE.z - cE.tz * 4); sc2.push(cE.h + 2.5, 0, 0);
    for (j = 0; j < J; j++) si.push(eb + j, ebot, eb + j + 1);
    var sk = new THREE.BufferGeometry(); sk.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3)); sk.setAttribute("color", new THREE.Float32BufferAttribute(sc2, 3)); sk.setIndex(si); sk.computeVertexNormals();
    var skm = new THREE.Mesh(sk, rockW); skm.receiveShadow = true; this.live.add(skm);
    // ── 物理：格子地面（河道與陡坎擋住） ──
    var minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9; S.forEach(function (c) { minx = Math.min(minx, c.x - c.hw); maxx = Math.max(maxx, c.x + c.hw); minz = Math.min(minz, c.z - c.hw); maxz = Math.max(maxz, c.z + c.hw); });
    var cell = 1.5, SZ = Math.max(maxx - minx, maxz - minz) + 4, n = Math.ceil(SZ / cell) + 1, half = n * cell / 2, gx = (minx + maxx) / 2, gz = (minz + maxz) / 2, x0 = gx - half, z0 = gz - half;
    var hts = new Float32Array(n * n).fill(NaN), wet = new Uint8Array(n * n), bits = new Uint8Array(Math.ceil(n * n / 8)), setBit = function (qq) { bits[qq >> 3] |= 1 << (qq & 7); };
    var locate = function (x, z) { var bk = -1, bd = 1e9; for (var kk = 0; kk <= NS; kk += 1) { var d = (x - S[kk].x) * (x - S[kk].x) + (z - S[kk].z) * (z - S[kk].z); if (d < bd) { bd = d; bk = kk; } } var c = S[bk], u = (x - c.x) * c.nx + (z - c.z) * c.nz, w = (x - c.x) * c.tx + (z - c.z) * c.tz; if ((bk === 0 && w < -2.2) || (bk === NS && w > 0.2) || Math.abs(w) > 2.5 || Math.abs(u) > c.hw - 0.2) return null; return { c: c, u: u }; };
    this.valleyY = this.valleyY || []; var yAtV = function (x, z) { var Lc = locate(x, z); return Lc ? prof(Lc.c, Lc.u) : null; }; this.valleyY.push(yAtV);
    for (j = 0; j < n; j++) for (var i = 0; i < n; i++) { var cxp = x0 + (i + 0.5) * cell, czp = z0 + (j + 0.5) * cell, Lc = locate(cxp, czp); if (!Lc) continue; var qq = j * n + i; hts[qq] = Lc.c.h; if (Math.abs(Lc.u) < WW / 2 + 0.6 || (cutF && o.cut(cxp, czp).e < 0.6)) { setBit(qq); wet[qq] = 1; } }
    for (j = 1; j < n - 1; j++) for (i = 1; i < n - 1; i++) { var q2 = j * n + i; if (hts[q2] !== hts[q2]) continue; [1, -1, n, -n].forEach(function (dq) { var v2 = hts[q2 + dq]; if (v2 === v2 && Math.abs(v2 - hts[q2]) > 1.2) setBit(q2); }); }
    ph.addGridObstacle({ x: gx, z: gz, rot: 0, n: n, cell: cell, half: half, bits: bits, hts: hts, floor: lv[lv.length - 1][1], base: Math.min.apply(null, lv.map(function (q) { return q[1]; })) - 1, top: lv[0][1] + 40, clear: 2.2, tag: "valley" });   // clear：從河谷上方跨過的橋不能被擋住（B-31）
    // ── 水：每一層一段寫實河面；層與層之間一道小瀑布；終點一道大瀑布 ──
    var segs = []; for (var li = 0; li < lv.length; li++) { var t0 = lv[li][0], t1 = li + 1 < lv.length ? lv[li + 1][0] : 1; segs.push([t0, t1, lv[li][1]]); }
    segs.forEach(function (sg, si2) {
      var k0 = Math.max(0, Math.round(sg[0] * NS) - 1), last = si2 + 1 >= segs.length, k1 = Math.round(sg[1] * NS) - (last ? 0 : 1), pts = []; /* 瀑布口在岩坎的上緣，下一層的水從岩坎底下開始 */ for (var kk = k0; kk <= k1; kk += 2) pts.push([S[kk].x, S[kk].z]); if (pts.length < 2 || (pts[pts.length - 1][0] !== S[k1].x)) pts.push([S[k1].x, S[k1].z]);
      if (pts.length < 2 && !(o.sheet > si2)) return; var wy = sg[2] - 0.45;
      if (!(o.sheet > si2)) self.realRiver(pts, WW, WW, function () { return wy; }, function (t) { return 0.1 + (si2 > 0 ? Math.max(0, 1 - t / 0.15) * 0.9 : 0) + Math.max(0, (t - 0.85) / 0.15) * 0.5; });
      if (si2 + 1 < segs.length) { var c = S[k1], drop = sg[2] - segs[si2 + 1][2], zO = []; for (var v0 = 0; v0 <= 6; v0++) zO.push(Math.sqrt(v0 / 6) * Math.max(2.5, Math.min(3.2, drop * 0.3)));
        self.realFallLayers(c.x, wy, c.z, Math.atan2(c.tz, c.tx), WW + 1.1, drop + 0.15, zO, 6, segs[si2 + 1][2] - 0.45, null, Math.min(0.7, 0.2 + drop * 0.06)); }
      for (var kk2 = k0 + 1; kk2 < k1; kk2 += 3) [-1, 1].forEach(function (sd3) { if (r() < 0.45 || lowq) return; var c3 = S[kk2], ps = 0.4 + r() * 0.7, off = WW / 2 + 0.4 + r() * 1.2; if (cutF && o.cut(c3.x + c3.nx * off * sd3, c3.z + c3.nz * off * sd3).e < 0.5) return; self.put(self.geo("pebble", function () { return new THREE.IcosahedronGeometry(1, 0); }), rockC, c3.x + c3.nx * off * sd3, sg[2] - 0.35 + ps * 0.12, c3.z + c3.nz * off * sd3, r() * 6, ps, ps * 0.55, ps, { cast: false }, r() * 3, r() * 3); });
    });
    var cl = S[NS], ang = Math.atan2(cl.tz, cl.tx), wyE = lv[lv.length - 1][1] - 0.45, cxh = cl.x - Math.cos(ang) * 100, czh = cl.z - Math.sin(ang) * 100;
    self.waterfall(cl.x, wyE, cl.z, ang, WW + 1.1, o.end && o.end.land != null ? 10 : 34, { real: true, vert: true, land: o.end && o.end.land != null ? o.end.land : null, hug: { cx: cxh, cz: czh, f: function (yy) { return yy < wyE - 12 ? null : 100 - 0.5; } } });
    // ── 護欄（兩側，遇到層高變化就斷開）＋河岸灌木與幾棵樹 ──
    this.railJobs.push(function () {
      [-1, 1].forEach(function (sd) { var run = [], hNow = null, flush = function () { if (run.length > 1) self.realRail(run, null, run[0][2], 12, function () { return true; }); run = []; };
        for (var kk = 1; kk <= NS; kk++) { var c = S[kk]; if (hNow != null && c.h !== hNow) flush(); hNow = c.h; var u = (c.hw - 0.9) * sd, x = c.x + c.nx * u, z = c.z + c.nz * u; if (kk < 4) continue; if (cutF && o.cut(x, z).e < 0.6) { flush(); continue; }
          if (o.auto && ph.groundAt(c.x + c.nx * (c.hw + 3) * sd, c.z + c.nz * (c.hw + 3) * sd, 400) != null) { flush(); continue; }   // 旁邊是別的島（岩壁比河谷高）：不用護欄
          run.push([x, z, prof(c, u)]); }
        flush(); });
      var clumps = [], Q = self.realQ();
      for (var kk3 = 3; kk3 < NS - 2; kk3 += 2) [-1, 1].forEach(function (sd) { var c = S[kk3], u = (WW / 2 + 3 + r() * Math.max(0.5, c.hw - WW / 2 - 6)) * sd, x = c.x + c.nx * u, z = c.z + c.nz * u; if (r() < 0.35) return;
        if (cutF && o.cut(x, z).e < 2.5) return;
        var over = ph.groundAt(x, z, 400), roof = over != null && over > c.h + 2;   // 上方有橋或別的平台：不種（樹會穿過橋面）；亂數照樣用掉，其他植栽位置不變
        if (r() < 0.12 && !ph.blocked(x, z, c.h, 3)) { var cyp = r() < 0.5, th = cyp ? 9 + r() * 4 : 0, tw = cyp ? 1.5 + r() * 0.3 : 0, ph2 = cyp ? 0 : 10 + r() * 4; if (roof) return; if (cyp) self.realCypress(x, prof(c, u), z, th, tw, 9500 + kk3); else self.realPine(x, prof(c, u), z, ph2, 2.6, 9500 + kk3); }
        else clumps.push([x, z, 0.6 + r() * 0.5, prof(c, u)]); });
      if (clumps.length) { self.realBush(clumps, lv[0][1], Math.round(clumps.length * 70 * Q), r, 1.1); [[0xffffff, 14, 0.055, 10], [0xd987ff, 5, 0.045, 6]].forEach(function (F) { self.realFlowers(clumps, lv[0][1], Math.round(clumps.length * F[3] * Q), F[0], F[1], F[2], r, true); }); }
    });
    return { start: S[0], end: S[NS] };
  };

  /* ===================== 池塘／河道用的小塊土地（補在島與島、島與河谷之間） =====================
   * o = { outline: [[x,z],...]（公尺）, h（地面高度）, field（河道形狀，草地往下挖）, core: { x, z, R }（已經有草地的圓形村莊，不重畫）, depth, seed }
   * 只有外觀：可走範圍仍由村莊與河谷決定。 */
  P.waterLand = function (o) {
    var THREE = this.THREE, self = this, M = this.realMats(), ph = this.phys, r = rng(o.seed || 55), O = o.outline, h = o.h, C = o.core, dfn = this.carveDepthFn(o.field), cs = this.low || this.phone ? 2 : 1.5;
    var x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; O.forEach(function (p) { x0 = Math.min(x0, p[0]); z0 = Math.min(z0, p[1]); x1 = Math.max(x1, p[0]); z1 = Math.max(z1, p[1]); });
    x0 -= cs; z0 -= cs; var nx = Math.ceil((x1 - x0) / cs) + 2, nz = Math.ceil((z1 - z0) / cs) + 2, pos = [], col = [], uv = [], idx = [], In = [], i, j;
    for (j = 0; j < nz; j++) for (i = 0; i < nx; i++) {
      var x = x0 + i * cs, z = z0 + j * cs, sd = sdPoly(O, x, z), nr; if (sd < 0 && -sd < cs * 1.5) { nr = polyNear(O, x, z); x = nr[1]; z = nr[2]; }
      var D = dfn(x, z), g = 1 - D.wet * 0.62; In.push(sd > 0 && (!C || Math.hypot(x - C.x, z - C.z) > C.R - 0.3) ? 1 : 0);
      pos.push(x, h - 0.07 + D.y, z); col.push(g * 0.95, g * (1 - D.wet * 0.12), g * (1 - D.wet * 0.25)); uv.push(x / 5.04, z / 5.04);
    }
    for (j = 0; j < nz - 1; j++) for (i = 0; i < nx - 1; i++) { var a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; if (In[a] || In[b] || In[c] || In[d]) idx.push(a, c, b, b, c, d); }
    var lawn = this.mats.valleyLawn || (this.mats.valleyLawn = (function () { var m = M.lawn.clone(); m.map = self.realTex("grass_diff_1k.jpg", 1, 1, 1); m.normalMap = self.realTex("grass_nor_1k.jpg", 0, 1, 1); m.vertexColors = true; return m; })());
    var mk = function (p, c2, u, ix, mat) { var g2 = new THREE.BufferGeometry(); g2.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g2.setAttribute("color", new THREE.Float32BufferAttribute(c2, 3)); if (u) g2.setAttribute("uv", new THREE.Float32BufferAttribute(u, 2)); g2.setIndex(ix); g2.computeVertexNormals(); var m = new THREE.Mesh(g2, mat); m.receiveShadow = true; self.live.add(m); };
    mk(pos, col, uv, idx, lawn);
    // 島緣岩壁＋往下收的島底
    var ring = [], cx = 0, cz = 0; for (i = 0; i < O.length; i++) { var p = O[i], q = O[(i + 1) % O.length], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 3)); for (j = 0; j < n; j++) ring.push([p[0] + (q[0] - p[0]) * j / n, p[1] + (q[1] - p[1]) * j / n]); }
    ring.forEach(function (v) { cx += v[0] / ring.length; cz += v[1] / ring.length; });
    var dep = o.depth || 26, LAY = [[0.08, -0.02], [0.05, 0.02], [0.2, 0.1], [0.5, 0.3], [1, 0.75]], sp = [], sc = [], si = [], K = LAY.length;
    ring.forEach(function (v) { var t0 = h + dfn(v[0], v[1]).y; LAY.forEach(function (L, l) { var f = 1 - L[1] + (l > 1 ? (r() - 0.5) * 0.06 : 0); sp.push(cx + (v[0] - cx) * f, t0 - (l ? dep * L[0] * (0.9 + r() * 0.2) : 0.08), cz + (v[1] - cz) * f); sc.push(h + 2.5, 0, 0); }); });
    for (i = 0; i < ring.length; i++) for (var l = 0; l < K - 1; l++) { var A = i * K + l, B = ((i + 1) % ring.length) * K + l; si.push(A, A + 1, B, B, A + 1, B + 1); }
    var bc = sp.length / 3; sp.push(cx, h - dep * 1.15, cz); sc.push(0, 0, 0); for (i = 0; i < ring.length; i++) si.push(i * K + K - 1, bc, ((i + 1) % ring.length) * K + K - 1);
    var rk = this.triRock ? this.triRock({ weights: true }) : this.mat("rockDark"), rk2 = this.mats.waterLandRock || (this.mats.waterLandRock = (function () { var m = rk.clone(); m.onBeforeCompile = rk.onBeforeCompile; m.customProgramCacheKey = rk.customProgramCacheKey; m.side = THREE.DoubleSide; return m; })());
    mk(sp, sc, null, si, rk2);
    // 岸邊的灌木與花
    this.railJobs.push(function () {
      var cl = [], Q = self.realQ(); for (var t = 0; t < 90 && cl.length < (o.bushes || 14); t++) { var x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0); if (sdPoly(O, x, z) < 1.2 || dfn(x, z).e < 1.8 || (C && Math.hypot(x - C.x, z - C.z) < C.R) || ph.groundAt(x, z, 400) != null) continue; cl.push([x, z, 0.6 + r() * 0.5, h - 0.05]); }
      if (cl.length) { self.realBush(cl, h, Math.round(cl.length * 70 * Q), r, 1.1); self.realFlowers(cl, h, Math.round(cl.length * 10 * Q), 0xffffff, 14, 0.055, r, true); }
    });
  };
})(window);
