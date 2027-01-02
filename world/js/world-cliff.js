/*!
 * world-cliff.js — 主要浮島的崖壁裝飾（參考世界樹浮島）：草皮捲下去的一體草唇（cliffLip，全畫質）、草緣下一層層突出的苔蘚岩塊。只有岩石、草皮、青苔；大型樹根與垂藤只有世界樹才有（使用者 2026-12-27）
 *   由 world-kit.js 的 cliffGreen 呼叫；只有外觀，不影響碰撞。岩塊外緣不超過草緣，所以從島面往下看不會凸出來。
 *   this.cliffRocks({ x, z, R, sx, sz, h, owner, falls, gap, surf(角度, 高度) → 岩面離島心的距離 })
 *   崖壁往外加厚的區段登記在 this.cliffOver：[{ x, z, a0, a1（弧度）, add（公尺） }]
 *   草唇每座島一個網格；岩塊的外觀由 world-boulders.js 統一畫（近 80、中 48、遠 20 面），這裡只決定位置、大小與碰撞。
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
  /** 草緣的外形：ov 往外凸幾公尺、D 往下垂幾公尺；同一座島的草唇、岩塊共用，才會互相貼合。t＝沿島緣的參數角 */
  P.lipShape = function (x, z, R, sx, sz) {
    var per = Math.PI * R * (sx + sz), r = NS.util.rng(((x * 7 + z * 11) | 0) + 77), W = function (lam) { return [Math.max(2, Math.round(per / lam)), r() * 6.28]; }, a = W(23), b = W(9.5), c = W(4.3), d = W(31), e = W(12), f = W(5.2), n = function (q, t) { return Math.sin(t * q[0] + q[1]); };
    return { per: per, at: function (t) { var u = n(d, t) * 0.5 + n(e, t) * 0.8 + n(f, t) * 0.45; return { ov: 0.95 + 0.35 * n(a, t) + 0.3 * n(b, t) + 0.2 * n(c, t), D: 2.7 + 1.15 * u + 0.55 * Math.max(0, u) * n(c, t) }; } };
  };
  /** 草唇材質：上面和草皮同一套算法（接得上、沒有縫），往下依雜訊過渡成苔蘚，再到岩石 */
  P.lipMat = function () {
    if (this.mats.cliffLip) return this.mats.cliffLip; var THREE = this.THREE, t = this.triRock({ weights: true }), m = t.clone(), lowq = this.low || this.phone, gd = { value: this.realTex("grass_diff_1k.jpg", 1, 1, 1) }, TB = NS.treeBark(lowq); m.envMapIntensity = 0.35;
    m.onBeforeCompile = function (sh) {
      t.onBeforeCompile(sh); sh.uniforms.uGd = gd; sh.uniforms.uTN = NS.treeNight;
      sh.fragmentShader = "uniform sampler2D uGd; float lipG = 0.0;\n" + sh.fragmentShader.replace("#include <common>", "#include <common>\n" + TB.fn)
        .replace("diffuseColor.rgb *= pow(rc, vec3(2.2)) * 1.25;", "vec3 rk = pow(rc, vec3(2.2)) * 1.25 * mix(vec3(1.12, 0.96, 0.74), vec3(0.62, 0.90, 0.36), wM); float ga = tbN(vec3(vWP.xz * 0.045, 3.0)), gb = tbN(vec3(vWP.xz * 0.21, 9.0));" +
          " vec3 g1 = mix(pow(triC(uGd, vWP / 2.7, bw), vec3(2.2)), pow(texture2D(uGd, vWP.zx / 7.3 + 0.37).rgb * bw.y + texture2D(uGd, vWP.yz / 7.3 + 0.37).rgb * bw.x + texture2D(uGd, vWP.yx / 7.3 + 0.37).rgb * bw.z, vec3(2.2)), 0.35 + 0.3 * gb), gt = mix(vec3(0.085, 0.150, 0.030), vec3(0.170, 0.205, 0.050), ga); gt = mix(gt, vec3(0.110, 0.185, 0.045), gb * 0.6);" +
          " g1 = gt * (0.42 + 4.3 * dot(g1, vec3(0.3, 0.6, 0.1))) * vec3(0.92, 0.96, 1.0); lipG = smoothstep(0.36, 0.64, vColor.g + 0.62 * (tbN(vWP * 0.55) - 0.5) + 0.42 * (tbN(vWP * 2.1 + 7.0) - 0.5)); lipG = max(lipG, smoothstep(0.93, 0.99, vColor.g)); diffuseColor.rgb *= mix(rk, g1, lipG);")
        .replace("normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);", "normal = normalize(mix((viewMatrix * vec4(nW, 0.0)).xyz, normal, lipG * 0.9));")
        .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.directSpecular *= 0.2;").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance = mix(totalEmissiveRadiance, diffuseColor.rgb * uTN * vec3(0.10, 0.15, 0.26), lipG);");
    };
    m.customProgramCacheKey = function () { return "cliffLip" + (lowq ? "L" : ""); }; m.userData.noEnhance = true; return (this.mats.cliffLip = m);
  };
  /** 草唇：從草皮邊緣捲下去的一體邊緣。o = { x, z, h, R, sx, sz, edge（草皮邊緣在 R 的幾倍）, notch(a) 瀑布口 0～1, low(a) 收到地面下的量 } */
  P.cliffLip = function (o) {
    var S = this.S, lowq = this.low || this.phone, F = this.lipShape(o.x, o.z, o.R, o.sx, o.sz), n = Math.round(F.per / (lowq ? 2.4 : 1.15)), r = NS.util.rng(((o.x * 5 + o.z * 3) | 0) + 9), pos = [], col = [], ix = [], K = 10, i, k, yL = (o.edge < 1 ? -0.04 : -0.02), DM = [0, 0, 0, 0, 1, 3, 6, 11, 15, 18], GW = [1, 1, 1, 0.97, 0.84, 0.62, 0.42, 0.22, 0.05, 0];
    for (i = 0; i < n; i++) {
      var t = i / n * Math.PI * 2, q = F.at(t), nw = 0, nt = 0, dn = o.low(t) * S, ov = q.ov, D = q.D, c = Math.cos(t), s = Math.sin(t), ex = c * o.R * o.sx * o.edge, ez = s * o.R * o.sz * o.edge, L = Math.hypot(ex, ez), ux = ex / L, uz = ez / L;
      (o.vf || []).forEach(function (f) { var d = Math.abs(Math.atan2(Math.sin(t - f.a), Math.cos(t - f.a))) * o.R - f.w / 2 + 0.6, v = d < 0 ? 1 : Math.pow(Math.max(0, 1 - d / 2.4), 1.6); if (v > nt) { nt = v; nw = f.w > 9 ? 1.45 : 0.82; } });   // 瀑布口：跟河岸同一種坡度往下，和挖出河道的草皮接得上
      var prof = [[-1.1, yL - 0.16], [-0.12, yL - 0.022], [ov * 0.5, yL - 0.12], [ov * 0.86, yL - 0.42], [ov * 1.0, yL - 0.95], [ov * 0.98, -0.9 - D * 0.24], [ov * 0.8, -0.9 - D * 0.5], [ov * 0.45, -0.9 - D * 0.76], [-0.1, -0.9 - D], [-2.4, -1.1 - D]];
      for (k = 0; k < K; k++) { var p = prof[k], j = k > 3 && k < 9 ? 0.32 : 0, off = p[0] + (r() - 0.5) * j, y = p[1] + (r() - 0.5) * j * 1.4; if (nt > 0) { off = off * (1 - nt) - (0.12 + k * 0.03) * nt; y = y * (1 - nt) - (nw + 0.06 * k + (nt >= 1 ? 0.6 : 0)) * nt; } y += o.h - dn; pos.push(o.x + ex + ux * off, y, o.z + ez + uz * off); col.push(y + DM[k], GW[k] * (1 - nt * 0.8), 0); }
    }
    for (i = 0; i < n; i++) for (k = 0; k < K - 1; k++) { var A = i * K + k, B = ((i + 1) % n) * K + k; ix.push(A, B, A + 1, B, B + 1, A + 1); }
    // 碰撞：照草唇的實際外形，從下方草地走過來會被擋在外面（不是一圈正圓）
    (this.phys.rims || (this.phys.rims = [])).push({ x: o.x, z: o.z, h: o.h, rx: o.R * o.sx * o.edge, rz: o.R * o.sz * o.edge, at: F.at, open: function (t) { return o.low(t) > 0 || (o.vf || []).some(function (f) { return Math.abs(Math.atan2(Math.sin(t - f.a), Math.cos(t - f.a))) * o.R < f.w / 2; }); } });
    var m = mesh(this, pos, col, ix, this.lipMat(), "cliff-lip"), nn = m.geometry.attributes.normal; for (i = 0; i < n; i++) for (k = 0; k < 2; k++) nn.setXYZ(i * K + k, 0, 1, 0);   // 內側兩圈法線朝上：和草皮受光一致
  };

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
    return (this._cliffM = { rock: rock });
  };

  P.cliffRocks = function (o) {
    var self = this, THREE = this.THREE, M = this.cliffMats(), ph = this.phys, r = NS.util.rng(((o.x * 17 + o.z * 29) | 0) + 404), x0 = o.x, z0 = o.z, h = o.h, PI2 = Math.PI * 2, per = Math.PI * o.R * (o.sx + o.sz);
    var B = this._cliffB || (this._cliffB = [[0, 1, 2, 3].map(function (q) { return block(THREE, 2, 31 + q * 7); }), [0, 1, 2].map(function (q) { return block(THREE, 1, 71 + q * 7); })]);
    var dA = function (a, b) { return Math.abs(((a - b + Math.PI * 3) % PI2 + PI2) % PI2 - Math.PI); };
    var over = (this.cliffOver || []).filter(function (q) { return Math.hypot(q.x - x0, q.z - z0) < 1; });
    var F = this.lipShape(x0, z0, o.R, o.sx, o.sz), eg = o.edge || 1, at = function (t) {   // 沿島緣的參數角 → 世界角度、草緣距離、向外方向
      var ex = Math.cos(t) * o.R * o.sx, ez = Math.sin(t) * o.R * o.sz, a = Math.atan2(ez, ex), L = Math.hypot(ex, ez), add = 0; over.forEach(function (q) { if (a > q.a0 && a < q.a1) add = q.add; }); var q0 = F.at(t); return { ov: q0.ov, D: q0.D, a: a, L: L, c: Math.cos(a), s: Math.sin(a), add: add };
    };
    var wet = function (a, pad) { return NS.inArc(a, o.gap) || o.falls.some(function (f) { return dA(a, f.a) < f.w / 2 / o.R + pad; }); };
    // ── 1. 岩塊：四排交錯，越下面越小越疏 ──
    var stones = [], pos = [], col = [], ix = [], e = new THREE.Euler(), q4 = new THREE.Quaternion(), mt = new THREE.Matrix4(), v = new THREE.Vector3(), sc = new THREE.Vector3(), ct = new THREE.Vector3();
    [[3.0, 7.0, 4.4, 0.46, 0], [7.0, 11.5, 8.6, 0.98, 0], [13.0, 11.0, 8.2, 0.95, 0], [19.0, 10.0, 7.6, 0.78, 0], [24.6, 8.6, 6.8, 0.5, 1], [29.6, 7.4, 6.0, 0.26, 1]].forEach(function (R0, row) {
      var n = Math.round(per / R0[1]), t = r() * 0.1;
      for (var i = 0; i < n; i++) {
        var A = at((i + 0.5 * (row % 2)) / n * PI2 + t + (r() - 0.5) * 0.25 / n * PI2), wd = R0[1] * (0.92 + r() * 0.6), ht = R0[2] * (0.8 + r() * 0.5), top = row === 0, th = top ? 3.4 + r() * 1.6 : 7.1 + r() * 3.2 - row * 0.5, dy = R0[0] + (r() - 0.5) * (top ? 1.2 : 2.4), pick = B[R0[4]], G = pick[Math.floor(r() * pick.length)], tw = (r() - 0.5) * 0.35, k0 = r(), k1 = r(), sh = 0.82 + r() * 0.36;
        if (k0 > R0[3] || wet(A.a, 0.035 + wd * 0.3 / o.R)) continue;
        var sf = A.add ? A.L + A.add - 0.6 : o.surf(A.a, h - dy); if (row > 0 && row < 4 && (sf == null || A.L - sf > 9)) sf = A.L - 3.5;   /* 岩體有凹洞：照樣補上岩塊 */ if (sf == null) continue; if (top) { dy = Math.max(dy, ht * 0.5 + 0.95); sf = 1e9; }
        var d = Math.min(sf + th * 0.18, top ? A.L * eg + A.ov * 0.9 + A.add - th * 0.5 + k1 * 0.7 : A.L * 1.005 + A.add - th * 0.5 - (row - 1) * 0.5 - k1 * 1.2); if (A.L - d > 16) continue;   // 岩體在這裡縮進去很多：不放，免得懸空
        if (d + th * 0.5 > A.L * eg - 1.5) stones.push([x0 + A.c * d, z0 + A.s * d, A.c, A.s, th, wd, h - dy - ht * 0.42, h - dy + ht * 0.42]);
        q4.setFromEuler(e.set((k1 - 0.5) * 0.42, -A.a + tw, (r() - 0.5) * 0.36, "YXZ")); mt.compose(ct.set(x0 + A.c * d, h - dy, z0 + A.s * d), q4, sc.set(th / 2, ht / 2, wd / 2));
        if (self.cliffBlock && self.cliffBlock(ct.x, ct.y, ct.z, q4, th, top ? ht * 0.78 : ht, wd, pick.indexOf(G))) continue;   // 2027-01-02：改用低面數岩塊，依距離換模（world-boulders.js）；?oldstone=1 看回舊的
        var b0 = pos.length / 3; for (var j = 0; j < G.v.length; j += 3) { v.set(G.v[j], G.v[j + 1], G.v[j + 2]); var edge = Math.min(1, 0.42 + 0.75 * Math.max(0, v.x)); v.applyMatrix4(mt); pos.push(v.x, v.y, v.z); col.push(edge * sh, 0, 0); }   // 靠岩壁那側壓暗＝石縫的陰影
        for (j = 0; j < G.ix.length; j++) ix.push(b0 + G.ix[j]);
      }
    });
    if (ix.length) mesh(this, pos, col, ix, M.rock, "cliff-rock").castShadow = true;
    // 岩塊碰撞：只替「外側真的有地面、人走得到」的岩塊加，沿寬度排 3 個圓柱
    ph.later(function (p) { stones.forEach(function (q) {
      var k = q[4] * 0.52, near = [1.2, 2.6].some(function (u) { var g = p.groundAt(q[0] + q[2] * (q[4] / 2 + u), q[1] + q[3] * (q[4] / 2 + u), q[7]); return g != null && g < q[7] && g + 2 > q[6]; }); if (!near) return;
      [-1, 0, 1].forEach(function (s) { var o2 = s * Math.max(0, q[5] / 2 - k); p.addCircleObstacle(q[0] - q[3] * o2 + q[2] * (0.35 - Math.abs(s) * 0.5), q[1] + q[2] * o2 + q[3] * (0.35 - Math.abs(s) * 0.5), k, q[6] - 0.8, q[7]); });   // 底部多算 0.8 公尺：岩塊懸在頭部高度時也不能走進去（鏡頭才不會跑進岩石）
    }); });
  };
})(window);
