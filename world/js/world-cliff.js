/*!
 * world-cliff.js — 主要浮島的崖壁裝飾（參考世界樹浮島）：草緣下一層層突出的苔蘚岩塊、從草緣垂下的枯黃苔穗、少量盤繞的立體樹根
 *   由 world-kit.js 的 cliffGreen 呼叫；只有外觀，不影響碰撞。岩塊外緣不超過草緣，所以從島面往下看不會凸出來。
 *   this.cliffRocks({ x, z, R, sx, sz, h, owner, falls, gap, surf(角度, 高度) → 岩面離島心的距離 })
 *   崖壁往外加厚的區段登記在 this.cliffOver：[{ x, z, a0, a1（弧度）, add（公尺） }]
 *   每座島各合成一個網格（岩塊、苔穗、樹根共三個），鏡頭外的島會自動略過。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld, P = NS.Kit && NS.Kit.prototype || NS.Ctx && NS.Ctx.prototype; if (!P) return;

  /** 圓角方石：20 面體推成接近方形，再加低頻起伏；同位置頂點共用 */
  function block(THREE, det, seed) {
    var g = new THREE.IcosahedronGeometry(1, det), p = g.attributes.position, map = {}, V = [], ix = [], r = NS.util.rng(seed), a = r() * 6, b = r() * 6, c = r() * 6;
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = x.toFixed(3) + "," + y.toFixed(3) + "," + z.toFixed(3);
      if (map[k] == null) {
        var n = Math.pow(Math.pow(Math.abs(x), 5) + Math.pow(Math.abs(y), 5) + Math.pow(Math.abs(z), 5), -0.2) * (0.86 + 0.12 * Math.sin(x * 2.6 + a + y * 1.7) + 0.12 * Math.sin(z * 3.1 + b - y * 2.2) + 0.09 * Math.sin(y * 4.3 + c + z * 2.6) + (r() - 0.5) * 0.13);
        map[k] = V.length / 3; V.push(x * n, y * n, z * n);
      }
      ix.push(map[k]);
    }
    return { v: V, ix: ix };
  }
  function mesh(c, pos, col, ix, mat, name, nor) {
    var THREE = c.THREE, g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix);
    if (nor) g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals(); g.computeBoundingSphere();
    var m = new THREE.Mesh(g, mat); m.name = name; m.receiveShadow = true; c.live.add(m); return m;
  }
  /** 岩塊材質：沿用 triRock（三向投影、朝上長苔），稜面銳利一點、底面與石縫壓暗，看得出一塊一塊 */
  P.cliffMats = function () {
    if (this._cliffM) return this._cliffM; var THREE = this.THREE, t = this.triRock({}), rock = t.clone(), self = this;
    rock.color = new THREE.Color(1.30, 1.06, 0.76); rock.side = THREE.FrontSide; rock.vertexColors = false;
    rock.onBeforeCompile = function (sh) {
      t.onBeforeCompile(sh); sh.vertexShader = "attribute vec3 color; varying float vAO;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvAO = color.r;");
      sh.fragmentShader = "varying float vAO;\n" + sh.fragmentShader.replace("vec3 WN = normalize(vWN)", "vec3 fN = normalize(cross(dFdx(vWP), dFdy(vWP))); fN *= sign(dot(fN, vWN) + 1e-5); vec3 WN = normalize(mix(normalize(vWN), fN, 0.8))")
        .replace("diffuseColor.rgb *= pow(rc, vec3(2.2)) * 1.25;", "diffuseColor.rgb *= pow(rc, vec3(2.2)) * 1.25 * vAO * mix(0.30, 1.0, smoothstep(-0.75, 0.15, WN.y));");
    };
    rock.customProgramCacheKey = function () { return "cliffRock" + (self.low || self.phone ? "L" : ""); };
    var hang = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.3 });
    var root = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.3 });
    return (this._cliffM = { rock: rock, hang: hang, root: root });
  };

  P.cliffRocks = function (o) {
    var THREE = this.THREE, M = this.cliffMats(), ph = this.phys, r = NS.util.rng(((o.x * 17 + o.z * 29) | 0) + 404), x0 = o.x, z0 = o.z, h = o.h, PI2 = Math.PI * 2, per = Math.PI * o.R * (o.sx + o.sz);
    var B = this._cliffB || (this._cliffB = [[0, 1, 2, 3].map(function (q) { return block(THREE, 2, 31 + q * 7); }), [0, 1, 2].map(function (q) { return block(THREE, 1, 71 + q * 7); })]);
    var dA = function (a, b) { return Math.abs(((a - b + Math.PI * 3) % PI2 + PI2) % PI2 - Math.PI); };
    var over = (this.cliffOver || []).filter(function (q) { return Math.hypot(q.x - x0, q.z - z0) < 1; });
    var at = function (t) {   // 沿島緣的參數角 → 世界角度、草緣距離、向外方向
      var ex = Math.cos(t) * o.R * o.sx, ez = Math.sin(t) * o.R * o.sz, a = Math.atan2(ez, ex), L = Math.hypot(ex, ez), add = 0; over.forEach(function (q) { if (a > q.a0 && a < q.a1) add = q.add; }); return { a: a, L: L, c: Math.cos(a), s: Math.sin(a), add: add };
    };
    var wet = function (a, pad) { return NS.inArc(a, o.gap) || o.falls.some(function (f) { return dA(a, f.a) < f.w / 2 / o.R + pad; }); };
    // ── 1. 岩塊：四排交錯，越下面越小越疏 ──
    var pos = [], col = [], ix = [], e = new THREE.Euler(), q4 = new THREE.Quaternion(), mt = new THREE.Matrix4(), v = new THREE.Vector3(), sc = new THREE.Vector3(), ct = new THREE.Vector3();
    [[7.0, 11.5, 8.6, 0.98, 0], [13.0, 11.0, 8.2, 0.95, 0], [19.0, 10.0, 7.6, 0.78, 0], [24.6, 8.6, 6.8, 0.5, 1], [29.6, 7.4, 6.0, 0.26, 1]].forEach(function (R0, row) {
      var n = Math.round(per / R0[1]), t = r() * 0.1;
      for (var i = 0; i < n; i++) {
        var A = at((i + 0.5 * (row % 2)) / n * PI2 + t + (r() - 0.5) * 0.25 / n * PI2), wd = R0[1] * (0.92 + r() * 0.6), ht = R0[2] * (0.8 + r() * 0.5), th = 6.6 + r() * 3.2 - row * 0.5, dy = R0[0] + (r() - 0.5) * 2.4, pick = B[R0[4]], G = pick[Math.floor(r() * pick.length)], tw = (r() - 0.5) * 0.35, k0 = r(), k1 = r(), sh = 0.82 + r() * 0.36;
        if (k0 > R0[3] || wet(A.a, 0.035 + wd * 0.3 / o.R)) continue;
        var sf = A.add ? A.L + A.add - 0.6 : o.surf(A.a, h - dy); if (sf == null) continue;
        var d = Math.min(sf + th * 0.18, A.L * 1.005 + A.add - th * 0.5 - row * 0.5 - k1 * 1.2); if (A.L - d > 16) continue;   // 岩體在這裡縮進去很多：不放，免得懸空
        q4.setFromEuler(e.set((k1 - 0.5) * 0.42, -A.a + tw, (r() - 0.5) * 0.36, "YXZ")); mt.compose(ct.set(x0 + A.c * d, h - dy, z0 + A.s * d), q4, sc.set(th / 2, ht / 2, wd / 2));
        var b0 = pos.length / 3; for (var j = 0; j < G.v.length; j += 3) { v.set(G.v[j], G.v[j + 1], G.v[j + 2]); var edge = Math.min(1, 0.42 + 0.75 * Math.max(0, v.x)); v.applyMatrix4(mt); pos.push(v.x, v.y, v.z); col.push(edge * sh, 0, 0); }   // 靠岩壁那側壓暗＝石縫的陰影
        for (j = 0; j < G.ix.length; j++) ix.push(b0 + G.ix[j]);
      }
    });
    if (ix.length) mesh(this, pos, col, ix, M.rock, "cliff-rock").castShadow = true;
    // ── 2. 苔穗：草緣垂下的一束束枯草，上綠下黃，長短不一 ──
    pos = []; col = []; ix = []; var nor = [];
    var strand = function (px, py, pz, A, L, W, lean, out) {
      var tx = -A.s, tz = A.c, b = pos.length / 3, K = 4, sh = 0.75 + r() * 0.5, wv = r() * 6, tn = r() - 0.4;
      for (var k = 0; k <= K; k++) { var f = k / K, hw = W * [0.55, 1.0, 0.86, 0.5, 0.03][k] * (0.85 + 0.3 * Math.sin(k * 2.1 + wv)), cx = px + tx * lean * f * L + A.c * (out * Math.sin(f * 2.4) - f * f * 0.5), cz = pz + tz * lean * f * L + A.s * (out * Math.sin(f * 2.4) - f * f * 0.5), cy = py - f * L, bow = A.c * hw * 0.5, bz = A.s * hw * 0.5;
        var dry = Math.min(1, f * 0.9 + tn * 0.5), R1 = (0.105 + 0.215 * dry) * sh, G1 = (0.165 + 0.085 * dry) * sh, B1 = (0.028 + 0.052 * dry) * sh;
        pos.push(cx - tx * hw, cy, cz - tz * hw, cx + bow, cy, cz + bz, cx + tx * hw, cy, cz + tz * hw); col.push(R1 * 0.7, G1 * 0.7, B1 * 0.7, R1 * 1.15, G1 * 1.15, B1 * 1.15, R1 * 0.7, G1 * 0.7, B1 * 0.7);
        nor.push(A.c - tx * 0.7, 0.35, A.s - tz * 0.7, A.c, 0.45, A.s, A.c + tx * 0.7, 0.35, A.s + tz * 0.7);
        if (k) for (var s = 0; s < 2; s++) { var q = b + (k - 1) * 3 + s; ix.push(q, q + 3, q + 1, q + 1, q + 3, q + 4); } }
    };
    var nT = Math.round(per / 4.6); for (var i = 0; i < nT; i++) {
      var A = at((i + r() * 0.9) / nT * PI2), big = r(), D = A.L * 1.006, px = x0 + A.c * D, pz = z0 + A.s * D; if (wet(A.a, 0.03) || ph.covered(px, pz, o.owner, 1.2)) continue;
      if (big < 0.34) continue; var m = 7 + Math.round(big * 9), span = 1.4 + big * 2.6;
      for (var j = 0; j < m; j++) { var u = (j + r() * 0.8) / m * 2 - 1, L = (2.4 + big * big * 6.4) * (1 - u * u * 0.6) * (0.5 + r() * 0.8), up = r(); strand(px - A.s * u * span - A.c * up * 0.9, h - 2.3 - up * 1.6, pz + A.c * u * span - A.s * up * 0.9, A, L + 1.6, 0.3 + r() * 0.42, (r() - 0.5) * 0.3, 0.2 + r() * 0.45); }
    }
    if (ix.length) mesh(this, pos, col, ix, M.hang, "cliff-hang", nor);
    // ── 3. 樹根：兩三條一組，沿岩塊外側彎著往下，末端變細 ──
    pos = []; col = []; ix = []; var nR = Math.round(per / 38), SG = 9, RS = 6;
    for (i = 0; i < nR; i++) {
      var A2 = at((i + r() * 0.8) / nR * PI2), g2 = 2 + Math.floor(r() * 2), L0 = 8 + r() * 8; if (wet(A2.a, 0.07) || ph.covered(x0 + A2.c * A2.L, z0 + A2.s * A2.L, o.owner, 1.2)) { continue; }
      for (var g3 = 0; g3 < g2; g3++) {
        var L2 = L0 * (0.6 + r() * 0.5), ra = 0.30 + r() * 0.22, w1 = r() * 6, off = (g3 - (g2 - 1) / 2) * 1.1, am = 0.5 + r() * 0.7, pts = [], tone = 0.8 + r() * 0.4;
        for (var k2 = 0; k2 <= SG; k2++) { var f2 = k2 / SG, tt = off * (1 - f2 * 0.5) + Math.sin(f2 * 5.5 + w1) * am * (0.3 + f2), dd = A2.L * 1.0 + A2.add * Math.min(1, f2 * 3) - 0.1 + Math.sin(f2 * 4 + w1 * 1.7) * 0.4 - f2 * f2 * 2.4; pts.push(new THREE.Vector3(x0 + A2.c * dd - A2.s * tt, h - 3.2 - f2 * L2, z0 + A2.s * dd + A2.c * tt)); }
        var b2 = pos.length / 3; pts.forEach(function (p, k) { var f = k / SG, rr = ra * (1 - f * 0.86) * (1 + 0.15 * Math.sin(k * 2.3 + w1)); for (var s = 0; s < RS; s++) { var an = s / RS * PI2 + f * 2, cx = Math.cos(an) * rr, cy = Math.sin(an) * rr, lt = (s % 2 ? 0.72 : 1.1) * tone; pos.push(p.x - A2.s * cx + A2.c * cy, p.y, p.z + A2.c * cx + A2.s * cy); col.push(0.165 * lt, 0.108 * lt, 0.052 * lt); } });
        for (k2 = 0; k2 < SG; k2++) for (var s2 = 0; s2 < RS; s2++) { var a0 = b2 + k2 * RS + s2, a1 = b2 + k2 * RS + (s2 + 1) % RS; ix.push(a0, a1, a0 + RS, a1, a1 + RS, a0 + RS); }
      }
    }
    if (ix.length) { var rm = mesh(this, pos, col, ix, M.root, "cliff-root"); rm.material.side = THREE.DoubleSide; }
  };
})(window);
