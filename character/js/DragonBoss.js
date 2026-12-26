/*!
 * DragonBoss：BOSS 噴火龍（熔岩裂谷）。由 MonsterSystem 在 def.boss === "dragon" 時建立；血量、被技能打中、護盾、玩家復活都共用 MonsterSystem。
 *
 *   m.ctl = NS.DragonBoss(sys, m, def)   sys＝MonsterSystem、m＝怪獸物件、def＝monsters.js 的 dragon
 *   m.ctl.update(dt, C, dp, alive) / hurt(dmg) / reset() / sleep()（換場景時收起）
 *
 * 模型只有骨架、沒有動作檔：走路、起飛、飛行、降落、噴火、倒地都由 pose() 驅動骨頭（姿勢參數平滑過渡，腳用兩段式 IK 踩地）。
 * 狀態：IDLE 休息／散步 → PATROL 空中巡邏；發現玩家 ROAR → HUNT 走近 → BREATH 地面扇形噴火；
 *       TAKEOFF 起飛 → FLYTO 就位 → AIM 空中瞄準 → STRAFE 俯衝噴火（長條火海）→ LAND 降落重擊；玩家跑遠或倒下 → HOME 飛回出生點；DEAD。
 * 飛行中 m.y＝地面高度、m.h＝離地高度＋身高：技能從地面打得到空中的龍。
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, PI = Math.PI;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function sm(v) { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); }
  function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  function DragonBoss(sys, m, def) {
    var THREE = sys.THREE, o = sys.o, parent = sys.parentFor(m.site), vfx = o.vfx, low = !!(vfx && vfx.low), V = function (x, y, z) { return new THREE.Vector3(x, y, z); };
    var at = function (x, z) { return o.groundAt ? o.groundAt(x, z) : 0; };
    var hz = function (x, z) { var f = o.hazardFor && o.hazardFor(m.site); return !!(f && f(x, z)); };
    var obs = sys.obsFor(m.site) || [], bound = (o.boundsFor ? o.boundsFor(m.site) : 40) - 3, home = { x: def.home[0], z: def.home[1] };
    var fx = new NS.DragonFire({ THREE: THREE, parent: parent, groundAt: at, low: low }), warn = fx.warn(), ring = fx.warn();
    var B = {}, wrapG = new THREE.Group(), S = 1, T = 0, st = "IDLE", t = 0, wait = 3, want = null;
    var lift = 0, vx = 0, vz = 0, gy = 0, pitch = 0, roll = 0, bank = 0, phase = 0, flapT = 0, spd = 0;
    var cd = 0, breaths = 0, runs = 0, after = "", spot = null, lane = null, aim = null, jetOn = 0, hitDone = false, blockT = 0, blocked = false, lastScorch = 0, idles = 0, puffAcc = 0;
    // 姿勢參數（目標值 G、目前值 Q；每幀平滑靠近）
    var K = ["air", "flap", "walk", "inhale", "fire", "roar", "crouch", "dead", "hy", "hp", "glide"], Q = {}, G = {}, RATE = { hy: 6, hp: 6, fire: 9, inhale: 5, dead: 3, crouch: 8, air: 4, flap: 5, walk: 7, roar: 6, glide: 3 };
    K.forEach(function (k) { Q[k] = G[k] = 0; });
    var X = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, "YXZ"), q1 = new THREE.Quaternion(), mouth = V(0, 0, 0), mdir = V(0, 0, 1);

    /* ---------------- BOSS 血條（畫面上方）---------------- */
    var bar = w.document.createElement("div"); bar.className = "mfm-boss"; bar.style.display = "none";
    bar.innerHTML = '<span><em>BOSS</em><b class="n"></b><small></small></span><i><u></u></i>'; (o.root || w.document.body).appendChild(bar); bar.querySelector(".n").textContent = m.name;
    var barK = "";
    function drawBar(dp) {
      var on = !m.down && m.ready && (m.aggro || dp < def.detect + 8); bar.style.display = on ? "" : "none"; if (!on) return;
      var k = m.hp + "/" + def.hp + (m.enraged ? "!" : ""); if (k === barK) return; barK = k;
      bar.querySelector("small").textContent = Math.ceil(m.hp) + " / " + def.hp + (m.enraged ? "　狂暴" : ""); bar.querySelector("u").style.width = clamp(m.hp / def.hp * 100, 0, 100).toFixed(1) + "%"; bar.classList.toggle("rage", !!m.enraged);
    }

    /* ---------------- 載入模型、記住每根骨頭的原始方向 ---------------- */
    var LEG = {}, oral = null, teeth = null;
    /** 模型修正（只改記憶體，不動檔案）：① 口鼻整塊綁在 bone_26 → 上顎改綁頭骨，下顎才能單獨張開；沿嘴線切開上下唇，補上口腔、牙齒、舌頭
     *  ② 後腳踝有幾個頂點綁到身體，走路時會被拉成尖角 → 改綁小腿 */
    function fixModel(mesh) {
      var g0 = mesh.geometry, P0 = g0.attributes.position, N0 = g0.attributes.normal, U0 = g0.attributes.uv, J0 = g0.attributes.skinIndex, W0 = g0.attributes.skinWeight;
      var bn = mesh.skeleton.bones.map(function (q) { return q.name.replace(/^tripo:*_?/, ""); }), id = function (n) { return bn.indexOf(n); }, jaw = id("bone_26"), head = id("Head_1"), n = P0.count, i, k;
      var one = W0.normalized ? { Uint8Array: 255, Uint16Array: 65535 }[W0.array.constructor.name] || 1 : 1, pos = [], nor = [], uv = [], ji = [], jw = [], sd = [], sn = [];
      for (i = 0; i < n; i++) {
        var x = P0.getX(i), y = P0.getY(i), z = P0.getZ(i), J = [J0.getX(i), J0.getY(i), J0.getZ(i), J0.getW(i)], W = [W0.getX(i) / one, W0.getY(i) / one, W0.getZ(i) / one, W0.getW(i) / one];
        sd[i] = y - 0.342 + (0.31 - z) * 0.12; sn[i] = false;    // sd＞0＝嘴線以上
        for (k = 0; k < 4; k++) if (J[k] === jaw && W[k] > 0.02) { if (W[k] > 0.5 && z > 0.235) sn[i] = true; if (sd[i] >= 0) J[k] = head; }
        var to = x > 0.1 && x < 0.145 && y > 0.1 && y < 0.122 && z < -0.155 && z > -0.18 ? "bone_12" : Math.hypot(x + 0.006, y - 0.118, z + 0.2) < 0.004 ? "bone_16" : null;
        if (to) { J = [id(to), 0, 0, 0]; W = [1, 0, 0, 0]; }
        pos.push(x, y, z); nor.push(N0.getX(i), N0.getY(i), N0.getZ(i)); uv.push(U0.getX(i), U0.getY(i)); ji.push(J[0], J[1], J[2], J[3]); jw.push(W[0], W[1], W[2], W[3]);
      }
      /* 切開跨過嘴線的三角形：嘴線上的點各做兩份，上唇跟著頭、下唇跟著下顎 */
      var I = g0.index.array, idx = [], cut = {}, segs = [];
      function onLine(a, c) {                                    // 邊 a（上）–c（下）與嘴線的交點 → [上唇頂點, 下唇頂點]
        var key = a + "_" + c; if (cut[key]) return cut[key]; var f = sd[a] / (sd[a] - sd[c]), r = [];
        [a, c].forEach(function (src) {
          var v = pos.length / 3, q; for (q = 0; q < 3; q++) { pos.push(pos[a * 3 + q] + (pos[c * 3 + q] - pos[a * 3 + q]) * f); nor.push(nor[a * 3 + q] + (nor[c * 3 + q] - nor[a * 3 + q]) * f); }
          for (q = 0; q < 2; q++) uv.push(uv[a * 2 + q] + (uv[c * 2 + q] - uv[a * 2 + q]) * f); for (q = 0; q < 4; q++) { ji.push(ji[src * 4 + q]); jw.push(jw[src * 4 + q]); } r.push(v);
        });
        return (cut[key] = r);
      }
      for (i = 0; i < I.length; i += 3) {
        var t3 = [I[i], I[i + 1], I[i + 2]], up = t3.filter(function (v) { return sd[v] >= 0; }).length;
        if (!up || up === 3 || !(sn[t3[0]] && sn[t3[1]] && sn[t3[2]])) { idx.push(t3[0], t3[1], t3[2]); continue; }
        var lone = up === 1 ? 1 : 0; while ((sd[t3[0]] >= 0 ? 1 : 0) !== lone) t3.push(t3.shift());   // 轉到單獨一側的頂點在前，保持面的方向
        var A = t3[0], B1 = t3[1], C1 = t3[2], e1 = lone ? onLine(A, B1) : onLine(B1, A), e2 = lone ? onLine(A, C1) : onLine(C1, A), o1 = lone ? 0 : 1, o2 = 1 - o1;
        idx.push(A, e1[o1], e2[o1], e1[o2], B1, C1, e1[o2], C1, e2[o2]); segs.push([e1, e2]);
      }
      function geo(P1, N1, U1, J1, W1, X1, C) {
        var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P1, 3)); if (N1) g.setAttribute("normal", new THREE.Float32BufferAttribute(N1, 3)); if (U1) g.setAttribute("uv", new THREE.Float32BufferAttribute(U1, 2));
        g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(J1, 4)); g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(W1, 4)); if (C) g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.setIndex(X1); return g;
      }
      function skin(g, mt) { var q = new THREE.SkinnedMesh(g, mt); q.frustumCulled = false; mesh.parent.add(q); q.position.copy(mesh.position); q.quaternion.copy(mesh.quaternion); q.scale.copy(mesh.scale); q.updateMatrixWorld(true); q.bind(mesh.skeleton, mesh.bindMatrix); return q; }
      mesh.geometry = geo(pos, nor, uv, ji, jw, idx);

      /* 口腔：唇線往內收 → 深處；上（跟頭）下（跟下顎）兩片在下顎轉軸處相接，所以張開時內部是封閉的 */
      var oP = [], oC = [], oJ = [], oW = [], oX = [], CX = 0.01, LIP = [0.09, 0.01, 0.007], MID = [0.13, 0.013, 0.008], BACK = [0.16, 0.016, 0.008], DEEP = [0.7, 0.13, 0.018];
      function add(p, c, j, w4) { oP.push(p[0], p[1], p[2]); oC.push(c[0], c[1], c[2]); if (w4) { oJ.push(j[0], j[1], j[2], j[3]); oW.push(w4[0], w4[1], w4[2], w4[3]); } else { oJ.push(j, 0, 0, 0); oW.push(1, 0, 0, 0); } return oP.length / 3 - 1; }
      var line = function (z) { return 0.342 - (0.31 - z) * 0.12; }, cnt = {}, lips = {}, kp = function (v) { return Math.round(pos[v * 3] * 2e4) + "," + Math.round(pos[v * 3 + 1] * 2e4) + "," + Math.round(pos[v * 3 + 2] * 2e4); };
      segs.forEach(function (s) { s.forEach(function (e) { var q = kp(e[0]); cnt[q] = (cnt[q] || 0) + 1; lips[q] = e; }); });
      [0, 1].forEach(function (u) {                              // u：0 上顎、1 下顎
        var b1 = u ? jaw : head, dy = u ? -0.013 : 0.017, C = add([CX, line(0.25) + dy, 0.25], [0.3, 0.035, 0.01], b1), T0 = add([CX, line(0.222) + dy * 0.6, 0.222], DEEP, b1), ring = {};
        function pair(e) {
          var q = kp(e[0]); if (ring[q]) return ring[q]; var v = e[u] * 3, p = [pos[v], pos[v + 1], pos[v + 2]], w = e[u] * 4, js = ji.slice(w, w + 4), ws = jw.slice(w, w + 4);
          return (ring[q] = [add(p, LIP, js, ws), add([p[0] + (CX - p[0]) * 0.3, p[1] + dy * 0.75, p[2] + (0.25 - p[2]) * 0.3], MID, js, ws)]);
        }
        segs.forEach(function (s) { var a1 = pair(s[0]), b2 = pair(s[1]); oX.push(a1[0], b2[0], a1[1], b2[0], b2[1], a1[1], a1[1], b2[1], C); });
        Object.keys(cnt).filter(function (q) { return cnt[q] === 1; }).forEach(function (q) {   // 嘴角 → 轉軸
          var e = pair(lips[q]), sx = pos[lips[q][0] * 3] > CX ? 1 : -1, hb = add([CX + sx * 0.03, 0.34, 0.212], BACK, b1); oX.push(e[0], hb, e[1], e[1], hb, T0, e[1], T0, C);
        });
        var hL = add([CX - 0.03, 0.34, 0.212], BACK, b1), hR = add([CX + 0.03, 0.34, 0.212], BACK, b1); oX.push(hL, hR, T0);
      });
      oral = skin(geo(oP, null, null, oJ, oW, oX, oC), new THREE.MeshBasicMaterial({ vertexColors: true, skinning: true, side: THREE.DoubleSide })); m.mats.push(oral.material);

      /* 牙齒（沿唇線內側）與舌頭 */
      var tP = [], tN = [], tC = [], tJ = [], tW = [], tX = [];
      function solid(g, j, col, sk) { var o0 = tP.length / 3, q, pa = g.attributes.position, na = g.attributes.normal; for (q = 0; q < pa.count; q++) { tP.push(pa.getX(q), pa.getY(q), pa.getZ(q)); tN.push(na.getX(q), na.getY(q), na.getZ(q)); tC.push(col[0], col[1], col[2]); if (sk) { tJ.push(ji[sk * 4], ji[sk * 4 + 1], ji[sk * 4 + 2], ji[sk * 4 + 3]); tW.push(jw[sk * 4], jw[sk * 4 + 1], jw[sk * 4 + 2], jw[sk * 4 + 3]); } else { tJ.push(j, 0, 0, 0); tW.push(1, 0, 0, 0); } } for (q = 0; q < g.index.count; q++) tX.push(o0 + g.index.getX(q)); }
      var ls = Object.keys(lips).map(function (q) { var v = lips[q][0] * 3; return { e: lips[q], x: pos[v], y: pos[v + 1], z: pos[v + 2], a: Math.atan2(pos[v] - CX, pos[v + 2] - 0.25) }; }).sort(function (a, c) { return a.a - c.a; });
      [0, 1].forEach(function (u) {
        var N = u ? 9 : 11, a0 = ls[0].a, a1 = ls[ls.length - 1].a;
        for (var q = 0; q < N; q++) {
          var ta = a0 + (a1 - a0) * (q + 0.5) / N, L1 = ls.reduce(function (a, c) { return Math.abs(c.a - ta) < Math.abs(a.a - ta) ? c : a; }), big = Math.abs(Math.abs(q - (N - 1) / 2) - 2) < 0.6 ? 1.6 : 1, h = 0.0125 * big * (u ? 0.85 : 1), g = new THREE.ConeGeometry(0.0036 * (0.6 + big * 0.4), h, 6);
          if (!u) g.rotateX(PI); g.translate(L1.x + (CX - L1.x) * 0.13, L1.y + (u ? 1 : -1) * (h / 2 - 0.003), L1.z + (0.25 - L1.z) * 0.13); solid(g, 0, [1, 0.86, 0.6], L1.e[u]);   // 牙齒跟著所在的嘴唇動，不會穿出下巴
        }
      });
      var tg = new THREE.SphereGeometry(1, 12, 8); tg.scale(0.017, 0.0045, 0.034); tg.rotateX(-0.1); tg.translate(CX, line(0.262) - 0.007, 0.262); solid(tg, jaw, [0.3, 0.025, 0.022]);
      teeth = skin(geo(tP, tN, null, tJ, tW, tX, tC), new THREE.MeshStandardMaterial({ vertexColors: true, skinning: true, roughness: 0.5 })); m.mats.push(teeth.material);
    }
    new THREE.GLTFLoader().load(sys.base + def.model, function (gl) {
      var g = gl.scene; g.updateMatrixWorld(true); m.mats = [];
      g.traverse(function (c) {
        if (c.isBone) { var n = c.name.replace(/^tripo:*_?/, ""); B[n] = { b: c, q0: c.quaternion.clone(), p0: c.position.clone(), P: c.parent.getWorldQuaternion(new THREE.Quaternion()), W: c.getWorldQuaternion(new THREE.Quaternion()), w0: c.getWorldPosition(V(0, 0, 0)) }; B[n].Pi = B[n].P.clone().invert(); B[n].Wi = B[n].W.clone().invert(); }
        if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; c.frustumCulled = false; var mp = c.material.map; c.material = new THREE.MeshStandardMaterial({ map: mp, roughness: 0.78, metalness: 0, skinning: true, emissive: 0xffffff, emissiveMap: mp, emissiveIntensity: 0.12 }); m.mats.push(c.material); }
      });
      var body = null; g.traverse(function (c) { if (c.isSkinnedMesh) body = c; }); if (body) fixModel(body);
      // 腳：[大腿, 小腿, 腳掌, 要保持水平的關節, 走路相位]
      [["fl", 27, 28, 29, 0], ["fr", 38, 39, 40, 0.5], ["hl", 11, 12, 14, 0.62], ["hr", 15, 16, 18, 0.12]].forEach(function (L) {
        var a = B["bone_" + L[1]].w0, b = B["bone_" + L[2]].w0, c = B["bone_" + L[3]].w0, l = LEG[L[0]] = { n: L, H: a, F: c, l1: Math.hypot(b.y - a.y, b.z - a.z), l2: Math.hypot(c.y - b.y, c.z - b.z), a1: ang(b.z - a.z, b.y - a.y), a2: ang(c.z - b.z, c.y - b.y) };
        l.s = Math.sign(wrap(l.a1 - ang(c.z - a.z, c.y - a.y))) || 1;
      });
      S = def.height / 0.537; g.scale.setScalar(S); wrapG.add(g); wrapG.rotation.order = "YXZ"; parent.add(wrapG); m.obj = wrapG; m.ready = true; var lf = left(); api.reset(lf > 0);
      if (lf > 0) { m.down = true; m.obstacle.r = 0; m.fade = 1; go("DEAD"); t = 99; Q.dead = G.dead = 1; if (o.toast) o.toast("🐉 " + m.name + "已被擊倒，" + span(lf) + "後重生"); }
    }, undefined, function (e) { console.error(e); if (o.toast) o.toast(def.name + " 載入失敗：" + (e && e.message || e)); });

    /* ---------------- 姿勢 ---------------- */
    function ang(z, y) { return Math.atan2(z, -y); }             // 腿的角度：0＝垂直往下，往前為正
    /** 以模型座標軸（X 左、Y 上、Z 前）疊加旋轉：rx 正＝低頭／腿往後；ry 正＝左轉；rz 正＝左翼抬起 */
    function rot(n, rx, ry, rz) { var k = B[n]; if (!k) return; q1.setFromEuler(E.set(rx, ry, rz)); k.b.quaternion.copy(k.Pi).multiply(q1).multiply(k.P).multiply(k.q0); }
    function leg(id, dy, fz, fy, toe) {                          // dy＝身體上下位移；fz、fy＝腳掌相對站姿的位移（模型單位）
      var L = LEG[id], hy0 = L.H.y + dy, tz = L.F.z + fz, ty = L.F.y + fy, dz = tz - L.H.z, dd = ty - hy0, d = clamp(Math.hypot(dz, dd), Math.abs(L.l1 - L.l2) + 0.004, L.l1 + L.l2 - 0.002);
      var base = ang(dz, dd), a1 = base + L.s * Math.acos(clamp((L.l1 * L.l1 + d * d - L.l2 * L.l2) / (2 * L.l1 * d), -1, 1)), kz = L.l1 * Math.sin(a1), ky = -L.l1 * Math.cos(a1), k = Math.hypot(dz, dd) > d ? d / Math.hypot(dz, dd) : 1, a2 = ang(dz * k - kz, dd * k - ky);
      var r1 = L.a1 - a1, r2 = L.a2 - a2; rot("bone_" + L.n[1], r1, 0, 0); rot("bone_" + L.n[2], r2 - r1, 0, 0); rot("bone_" + L.n[3], -r2 + (toe || 0), 0, 0);
    }
    function pose(dt) {
      K.forEach(function (k) { Q[k] += (G[k] - Q[k]) * (1 - Math.exp(-RATE[k] * dt)); });
      var air = Q.air, gr = 1 - air, br = Math.sin(T * 1.7), i, D = Q.dead;
      flapT += dt * (5.2 + 4 * Q.flap - 2.4 * Q.glide) * (0.3 + 0.7 * Math.max(air, Q.flap));
      var amp = Math.max(Q.flap, air * 0.55) * (1 - 0.7 * Q.glide), F = Math.sin(flapT), F2 = Math.sin(flapT - 0.7), F3 = Math.sin(flapT - 1.35), open = Math.max(air, Q.roar, Q.flap) * (1 - D);
      // 身體：呼吸、蹲下、拍翅時上下浮
      var dy = gr * (br * 0.002 - Q.crouch * 0.045) + Math.abs(Math.sin(phase * PI * 2)) * 0.006 * Q.walk - D * 0.085 - air * F * 0.018 * (0.4 + amp), R = B.Root;
      R.b.position.set(R.p0.x, R.p0.y + dy, R.p0.z);
      rot("Spine_1", -0.10 * Q.roar + 0.05 * Q.crouch, 0.05 * Math.sin(phase * PI * 2) * Q.walk, 0); rot("bone_1", 0, -0.05 * Math.sin(phase * PI * 2) * Q.walk, 0);
      // 脖子與頭：吸氣時後仰、噴火時前伸，轉向玩家
      var hy = Q.hy / 3, hp = Q.hp / 3, sway = (1 - Q.fire) * (1 - Q.inhale) * (1 - D) * 0.05, ro = Q.roar, sh = (Q.fire * 0.035 + ro * 0.03) * Math.sin(T * 41);
      rot("Spine_3", -0.30 * Q.inhale + 0.26 * Q.fire - 0.12 * ro + hp + 0.03 * br + 0.35 * D + 0.18 * air + 0.35 * D, hy + sway * Math.sin(T * 0.6), 0);
      rot("Head_0", -0.28 * Q.inhale + 0.16 * Q.fire - 0.18 * ro + hp + 0.6 * D + 0.1 * air, hy + sway * Math.sin(T * 0.6 - 0.5), 0.5 * D);
      rot("Head_1", 0.38 * Q.inhale - 0.34 * Q.fire - 0.12 * ro + hp - 0.03 * br - 0.25 * air + sh, hy + sway * Math.sin(T * 0.6 - 1), 0.4 * D);
      rot("bone_26", 0.14 * Q.inhale + 0.62 * Math.max(Q.fire, ro) + 0.25 * D + Q.fire * 0.05 * Math.sin(T * 29), 0, 0);
      // 尾巴：平常慢慢擺；飛行時伸直在身後、跟著轉彎
      for (i = 0; i < 8; i++) rot("Tail_" + i, (-0.03 + 0.05 * Math.sin(T * 1.1 - i * 0.6)) * (1 - D) + air * (0.05 * Math.sin(flapT - i * 0.55) - 0.02), (0.05 + 0.15 * air) * (1 - D) + (0.07 + 0.05 * Q.walk) * Math.sin(T * 1.4 - i * 0.55) * (1 - D) - bank * 0.12, 0);
      // 翅膀：左 32～37、右 43～46；地面上往後收，張開時拍動（外側慢半拍）
      wing(1, [32, 33, 34, 35, 36, 37]); wing(-1, [43, 44, 45, 46]);
      function wing(s, n) {
        var fold = 1 - open, up = open * (0.10 + 0.12 * ro) + amp * (0.62 * F + 0.08);
        rot("bone_" + n[0], -0.12 * amp * Math.cos(flapT), s * (0.5 * fold - 0.05 * open + 0.03 * br * fold), s * (up - 0.05 * fold - 1.0 * D));
        rot("bone_" + n[1], 0, s * 0.25 * fold, s * (amp * 0.30 * F2 + 0.16 * fold - 0.1 * open));
        rot("bone_" + n[2], 0, s * 0.35 * fold, s * (amp * 0.34 * F2 + 0.14 * open - 0.18 * fold));
        rot("bone_" + n[3], 0, s * 0.2 * fold, s * (amp * 0.36 * F3 + 0.16 * open - 0.1 * fold));
        if (n[4]) rot("bone_" + n[4], 0, 0, s * (amp * 0.25 * F3 + 0.12 * open));
      }
      // 腳：走路（支撐 62%、抬腳前擺 38%）；空中收腿；倒地時癱開
      ["fl", "fr", "hl", "hr"].forEach(function (id) {
        var L = LEG[id], hind = id.charAt(0) === "h", u = (phase + L.n[4]) % 1, z, y, st0 = 0.075;
        if (u < 0.62) { z = st0 * (1 - 2 * u / 0.62); y = 0; } else { var v = (u - 0.62) / 0.38; z = st0 * (-1 + 2 * sm(v)); y = 0.045 * Math.sin(v * PI); }
        var fz = z * Q.walk * gr + air * (hind ? -0.10 : -0.045) + D * (hind ? -0.03 : 0.015), fy = y * Q.walk * gr + air * ((hind ? 0.035 : 0.05) + dy);
        leg(id, dy, fz, fy, air * (hind ? 0.9 : 0.7));
      });
      wrapG.position.set(m.x, gy + lift, m.z); wrapG.rotation.set(pitch + air * (0.06 + 0.1 * Q.glide) - Q.flap * 0.12 * air, m.yaw, roll * gr + bank * air - 1.05 * D * (m.side || 1) * 0.35);
      wrapG.updateMatrixWorld(true);
      var h = B.Head_1; h.b.getWorldQuaternion(q1).multiply(h.Wi); mdir.set(0, -0.12, 1).normalize().applyQuaternion(q1);
      B.bone_26.b.getWorldPosition(mouth); mouth.add(X.copy(mdir).multiplyScalar(0.058 * S)); mouth.y -= 0.012 * S * Math.max(Q.fire, Q.roar);   // 火從張開的嘴裡噴出
    }

    /* ---------------- 移動 ---------------- */
    function turn(yaw, rate, dt) { var d = wrap(yaw - m.yaw), s = clamp(d, -rate * dt, rate * dt); m.yaw = wrap(m.yaw + s); return Math.abs(d); }
    function yawTo(p) { return Math.atan2(p.x - m.x, p.z - m.z); }
    function clearAt(x, z, r) {                                  // 站得下：不是熔岩、沒有石柱、不太斜、在場內
      if (Math.hypot(x, z) > bound || Math.hypot(x, z) < 9) return false; var a, y0 = at(x, z);
      for (a = 0; a < 6.28; a += 0.785) { var px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (hz(px, pz) || Math.abs(at(px, pz) - y0) > 1.3) return false; }
      return !obs.some(function (q) { return q !== m.obstacle && q.r > 0 && !/^mon_/.test(q.id || "") && Math.hypot(q.x - x, q.z - z) < q.r + r + 0.4; }) && !(o.interaction ? o.interaction.obstacles : []).some(function (q) { return q !== m.obstacle && q.r > 0 && !/^(mon_|me)/.test(q.id || "") && Math.hypot(q.x - x, q.z - z) < q.r + r + 0.4; });
    }
    function landSpot(p, d0) {                                   // p 附近 d0 公尺找平坦的降落點，找不到就回出生點
      var a0 = Math.atan2(m.x - p.x, m.z - p.z), d, i; for (d = d0; d <= d0 + 9; d += 2) for (i = 0; i < 12; i++) { var a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.52, x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d; if (clearAt(x, z, 2.6)) return { x: x, z: z }; }
      return { x: home.x, z: home.z };
    }
    function walkTo(p, v, dt, stop) {                            // 走路：前方站不下就停（回傳 false＝被擋住）
      var d = Math.hypot(p.x - m.x, p.z - m.z); spd = 0; if (d <= stop) { G.walk = 0; return true; }
      var off = turn(yawTo(p), 1.7, dt), k = clamp(1.3 - off, 0, 1), s = v * k * dt, nx = m.x + Math.sin(m.yaw) * s, nz = m.z + Math.cos(m.yaw) * s;
      if (k > 0 && !clearAt(m.x + Math.sin(m.yaw) * 1.6, m.z + Math.cos(m.yaw) * 1.6, 1.7)) { G.walk = 0; return false; }
      m.x = nx; m.z = nz; spd = v * k; G.walk = clamp(0.35 + k, 0, 1); phase = (phase + (spd + off * 0.4) * dt / 1.9) % 1; return true;
    }
    function flyTo(p, v, dt, face) {                             // 飛行：速度漸變、機身朝飛行方向、轉彎時傾斜
      var dx = p.x - m.x, dz = p.z - m.z, d = Math.hypot(dx, dz) || 0.001, s = Math.min(v, d * 1.6), k = 1 - Math.exp(-2.4 * dt);
      vx += (dx / d * s - vx) * k; vz += (dz / d * s - vz) * k; m.x += vx * dt; m.z += vz * dt;
      var y0 = m.yaw, sp = Math.hypot(vx, vz); turn(face != null ? face : sp > 0.6 ? Math.atan2(vx, vz) : m.yaw, 2.6, dt);
      bank += (clamp(-wrap(m.yaw - y0) / Math.max(dt, 0.001) * 0.28, -0.55, 0.55) - bank) * (1 - Math.exp(-4 * dt)); return d;
    }
    function dust(n, r) { if (!vfx) return; for (var i = 0; i < 3; i++) { var a = rnd(0, 6.28); vfx.burst({ pos: V(m.x + Math.cos(a) * r, gy + 0.2, m.z + Math.sin(a) * r), count: Math.round(n / 3), speed: [1.5, 4], life: [0.4, 0.9], size: [0.35, 0.7], color: [0x7a6458, 0x3a2c26], up: 0.6, drag: 1.6, alpha: 0.5 }); } }
    function shake(a, d) { var P0 = o.player.controller.pos, k = clamp(1.3 - Math.hypot(P0.x - m.x, P0.z - m.z) / 24, 0, 1); if (o.shake && k > 0) o.shake(a * k, d); }
    function say(s) { if (o.popNum) o.popNum(V(m.x, m.y + m.h + 0.4, m.z), s, false); }
    function go(s) { st = m.state = s; t = 0; hitDone = false; G.inhale = G.fire = G.roar = G.crouch = 0; G.walk = 0; G.hy = G.hp = 0; jetOn = 0; warn.hide(); if (s !== "LAND") ring.hide(); }

    /* ---------------- 噴火 ---------------- */
    /** 從嘴巴往 to 噴火（k＝強度），沿路產生火焰粒子 */
    function spit(to, k, dt) {
      jetOn = 1; fx.jet(mouth, to, k); X.copy(to).sub(mouth); var L = X.length(); X.divideScalar(L); var v = 21;
      puffAcc += dt * (low ? 75 : 170) * k;
      while (puffAcc > 1) { puffAcc--; var s = 0.13; fx.puff(mouth.x + X.x * 0.3, mouth.y + X.y * 0.3, mouth.z + X.z * 0.3, (X.x + rnd(-s, s)) * v + vx * 0.8, (X.y + rnd(-s, s) * 0.7) * v, (X.z + rnd(-s, s)) * v + vz * 0.8, rnd(0.42, 0.7) * Math.max(0.7, L / 9), 0.16, rnd(0.8, 1.35), true); }
    }
    function charge(dt) { if (vfx && Math.random() < dt * 26) vfx.converge({ to: mouth, count: 3, radius: 1.3, life: [0.25, 0.45], size: [0.16, 0.03], color: [0xffe08a, 0xff4a10] }); if (Math.random() < dt * 14) fx.puff(mouth.x, mouth.y, mouth.z, rnd(-0.4, 0.4), 0.8, rnd(-0.4, 0.4), 0.35, 0.1, 0.32, false); fx.glow(mouth, 0.9); }
    /** 噴流有沒有被厚土庇護壁擋住（半秒檢查一次，不會每幀扣岩壁） */
    function shielded() { if (blockT <= 0) { blockT = 0.5; blocked = !!(o.blockHit && o.blockHit(m)); } return blocked; }
    function dmg(k) { return m.enraged ? k * (def.enrage.dmg || 1) : k; }

    /* ---------------- 每幀：狀態 ---------------- */
    function think(dt, C, dp, alive) {
      var P0 = C.pos, en = m.enraged ? def.enrage : null, fast = en ? en.speed : 1, fdps = 0, u, d, a;
      t += dt; cd = Math.max(0, cd - dt); blockT -= dt;
      var lost = m.aggro && (!alive || dp > def.lose); if (lost && !/^(HOME|LAND|TAKEOFF|IDLE|PATROL)$/.test(st)) { m.aggro = false; after = "HOME"; go(lift > 1 ? "HOME" : "TAKEOFF"); }
      if (!alive) m.aggro = false;
      switch (st) {
        case "IDLE":                                             // 出生點附近：休息、散步，偶爾起飛巡邏
          G.air = G.flap = G.glide = 0;
          if (alive && dp <= def.detect) { notice(); break; }
          if ((wait -= dt) > 0) { G.walk = 0; G.hy = 0.5 * Math.sin(T * 0.45); break; }
          if (!want) { if (++idles % 3 === 0) { after = "PATROL"; go("TAKEOFF"); break; } a = rnd(0, 6.28); d = rnd(2.5, 5); want = { x: home.x + Math.cos(a) * d, z: home.z + Math.sin(a) * d }; }
          if (!walkTo(want, def.wander, dt, 0.5) || Math.hypot(want.x - m.x, want.z - m.z) <= 0.5 || t > 14) { want = null; wait = rnd(2, 4); t = 0; }
          break;
        case "ROAR":
          turn(yawTo(P0), 2.4, dt); G.roar = t > 0.25 && t < 1.7 ? 1 : 0;
          if (t > 0.35 && !hitDone) { hitDone = true; shake(0.07, 0.9); if (vfx) for (u = 0; u < 2; u++) vfx.shockwave({ pos: mouth.clone(), color: 0xffb060, r0: 0.3, r1: 2.2 + u * 1.2, dur: 0.5 + u * 0.15, opacity: 0.3, flat: false, faceCam: true }); }
          if (t > 0.4 && t < 1.5 && Math.random() < dt * 40) fx.puff(mouth.x, mouth.y, mouth.z, mdir.x * 3 + rnd(-1, 1), mdir.y * 3 + rnd(0, 1), mdir.z * 3 + rnd(-1, 1), 0.5, 0.15, 0.6, false);
          if (t > 2) go("HUNT"); break;
        case "HUNT":                                             // 地面追擊：走近 → 扇形噴火；噴兩次或走不過去就起飛
          a = Math.abs(wrap(yawTo(P0) - m.yaw)); G.hy = clamp(wrap(yawTo(P0) - m.yaw), -0.9, 0.9);
          if (cd <= 0 && (breaths >= def.breath.times || dp > def.breath.range + 7)) { after = "RUN"; go("TAKEOFF"); break; }
          if (dp <= def.reach) { if (a > 0.2) { turn(yawTo(P0), 1.8 * fast, dt); G.walk = 0.5; phase = (phase + dt * 0.35) % 1; } else G.walk = 0; if (cd <= 0 && a < 0.35) { breaths++; aim = m.yaw; say("烈焰吐息"); go("BREATH"); } }
          else if (!walkTo(P0, def.speed * fast, dt, def.reach - 0.5) && t > 0.8 && cd <= 0) { after = "RUN"; go("TAKEOFF"); }
          break;
        case "BREATH": {                                         // 地面扇形噴火：預警 → 由一側掃到另一側
          var W = def.breath.warn / fast, D = def.breath.dur, R = def.breath.range, A = def.breath.arc * PI / 180, J = 0.27, bx, bz;
          if (t < W) {
            if (t < W - 0.35) { turn(yawTo(P0), 1.5, dt); aim = m.yaw; } G.inhale = 1; bx = m.x + Math.sin(aim) * 1.6; bz = m.z + Math.cos(aim) * 1.6;
            warn.cone(m.x, m.z, aim, R + 1.6, A, 2.2); warn.show(t / W, Math.min(1, t * 5)); charge(dt); break;
          }
          G.inhale = 0; u = (t - W) / D;
          if (u >= 1) { warn.hide(); G.fire = 0; if (t > W + D + 0.7) { cd = (def.breath.cd) * (en ? en.cd : 1); go("HUNT"); } break; }
          G.fire = 1; warn.show(1, 0.35 * (1 - u));
          var side = breaths % 2 ? 1 : -1, off = side * (A - J) * Math.cos(clamp((u - 0.08) / 0.84, 0, 1) * PI), jy = aim + off, r = R * Math.min(1, u * D * 2.2 + 0.25); G.hy = off * 1.15; G.hp = 0.1;
          var to = V(m.x + Math.sin(jy) * (r + 1.6), 0, m.z + Math.cos(jy) * (r + 1.6)); to.y = at(to.x, to.z) + 0.5; spit(to, 1, dt); shake(0.012, 0.1);
          a = wrap(Math.atan2(P0.x - m.x, P0.z - m.z) - jy); if (alive && dp < r + 1.9 && Math.abs(a) < J && !shielded()) fdps = dmg(def.breath.dps);
          if (t - lastScorch > 0.32 || t < lastScorch) { lastScorch = t; d = rnd(0.55, 1) * r + 1; fx.scorch(m.x + Math.sin(jy) * d, m.z + Math.cos(jy) * d, 1.7, def.burn.dur); }
          break; }
        case "TAKEOFF":                                          // 起飛：蹲下蓄力 → 猛拍翅膀離地
          G.crouch = t < 0.45 ? 1 : 0; m.obstacle.r = t < 0.5 ? m.r * 0.85 : 0; if (t > 0.3) { G.flap = 1; }
          if (t > 0.45) { G.air = 1; if (!hitDone) { hitDone = true; dust(24, 1.4); if (vfx) vfx.shockwave({ pos: V(m.x, gy + 0.1, m.z), color: 0xc9a58a, r0: 0.6, r1: 5, dur: 0.6, opacity: 0.6 }); shake(0.03, 0.3); } lift = def.fly.height * sm((t - 0.45) / 1.6); }
          if (m.aggro) turn(yawTo(P0), 1, dt);
          if (t > 2.05) { lift = def.fly.height; runs = 0; vx = vz = 0; if (after === "RUN") prepRun(P0); else { want = null; go(after); } } break;
        case "PATROL":                                           // 空中巡邏：繞著出生點盤旋
          G.air = 1; if (alive && dp <= def.detect + 2) { notice(); break; }
          a = Math.atan2(m.x - home.x, m.z - home.z) + 0.55; flyTo({ x: home.x + Math.sin(a) * 9, z: home.z + Math.cos(a) * 9 }, def.fly.speed * 0.75, dt); cruise(t);
          if (t > def.fly.patrol) { spot = { x: home.x, z: home.z }; go("LAND"); } break;
        case "HOME": G.air = 1; cruise(t); if (alive && dp <= def.detect) { notice(); break; }
          if (flyTo(home, def.fly.speed, dt) < 1.5) { spot = { x: home.x, z: home.z }; go("LAND"); } break;
        case "FLYTO":                                            // 飛到俯衝起點
          G.air = 1; cruise(t); if (flyTo(lane.s, def.fly.speed * fast, dt) < 1.2 || t > 5) { say("天火燎原"); lane.lock = false; go("AIM"); } break;
        case "AIM": {                                            // 停在空中瞄準：地上出現長條預警
          var W2 = def.strafe.warn / fast; G.air = 1; G.flap = 0.8; G.inhale = 1; G.hp = 0.25; charge(dt);
          if (t < W2 - 0.4 || !lane.lock) { lane.yaw = yawTo(P0); lane.lock = true; setLane(P0); }
          flyTo({ x: m.x, z: m.z }, 0, dt, lane.yaw); warn.show(t / W2, Math.min(1, t * 5)); if (t > W2) { lane.hit = false; go("STRAFE"); warn.show(1, 0.6); } break; }
        case "STRAFE": {                                         // 俯衝噴火：沿路線飛過，火焰一路燒過去
          var v = def.strafe.speed * fast, lead = 4.2, dist = v * Math.max(0, t - 0.25); G.air = 1; G.glide = 0.7; G.hp = 0.75;
          vx += (Math.sin(lane.yaw) * v - vx) * (1 - Math.exp(-7 * dt)); vz += (Math.cos(lane.yaw) * v - vz) * (1 - Math.exp(-7 * dt)); m.x += vx * dt; m.z += vz * dt; turn(lane.yaw, 4, dt); bank *= 0.9;
          d = Math.hypot(m.x, m.z); if (d > bound + 2) { m.x *= (bound + 2) / d; m.z *= (bound + 2) / d; }
          lift += (def.fly.height * 0.72 - lift) * (1 - Math.exp(-2 * dt));
          var pr = (m.x - lane.x) * Math.sin(lane.yaw) + (m.z - lane.z) * Math.cos(lane.yaw) + lead; warn.show(clamp(pr / lane.len, 0, 1), 0.5 * (1 - clamp(pr / lane.len, 0, 1)));
          if (pr > 0 && pr < lane.len) {
            G.fire = 1; var ix = lane.x + Math.sin(lane.yaw) * pr, iz = lane.z + Math.cos(lane.yaw) * pr; spit(V(ix, at(ix, iz) + 0.3, iz), 1.25, dt); shake(0.02, 0.1);
            if (lane.next == null || pr > lane.next) { lane.next = (lane.next || 0) + 1.9; fx.scorch(ix + rnd(-0.3, 0.3), iz + rnd(-0.3, 0.3), def.strafe.width * 0.5, def.burn.dur + 1.5); for (u = 0; u < (low ? 5 : 11); u++) fx.puff(ix, at(ix, iz) + 0.4, iz, rnd(-4, 4), rnd(1, 4.5), rnd(-4, 4), rnd(0.5, 0.9), 0.5, 1.5, false); }
            if (alive && !lane.hit && Math.hypot(P0.x - ix, P0.z - iz) < def.strafe.width * 0.5 + 0.2 && P0.y < at(P0.x, P0.z) + 2.5) { lane.hit = true; sys.hurtPlayer(m, { dmg: Math.round(dmg(def.strafe.dmg)) }); }
          } else G.fire = 0;
          if (pr > lane.len + 3 || t > 6) { runs++; G.glide = 0; warn.hide(); if (alive && m.aggro && runs < (en ? en.runs : 1)) prepRun(P0); else { spot = m.aggro ? landSpot(P0, 6.5) : { x: home.x, z: home.z }; go("LAND"); } } break; }
        case "LAND": {                                           // 降落：先飛到落點上空 → 紅圈 → 收翅落地（追擊中＝震波重擊）
          G.air = 1; if (!hitDone) { cruise(0.5); lift += (def.fly.height - lift) * (1 - Math.exp(-2 * dt)); if (flyTo(spot, def.fly.speed * fast, dt, m.aggro && Math.hypot(spot.x - m.x, spot.z - m.z) < 3 ? yawTo(P0) : null) < 0.7 || t > 7) { hitDone = true; t = 0; if (m.aggro) { say("隕落震擊"); ring.circle(spot.x, spot.z, def.land.r); } } break; }
          var W3 = m.aggro ? def.land.warn : 1.7; u = t / W3; flyTo(spot, 4, dt, m.aggro ? yawTo(P0) : m.yaw); G.flap = u < 0.75 ? 0.9 : 0.4; if (m.aggro) { ring.show(u, 1); lift = def.fly.height * (u < 0.55 ? 1 : 1 - Math.pow((u - 0.55) / 0.45, 2)); } else lift = def.fly.height * (1 - sm(u));
          if (u >= 1) {
            lift = 0; G.air = G.flap = 0; m.x = spot.x; m.z = spot.z; vx = vz = 0; bank = 0; ring.hide(); m.obstacle.r = m.r * 0.85; gy = at(m.x, m.z); dust(m.aggro ? 40 : 16, 1.5); shake(m.aggro ? 0.12 : 0.03, 0.45);
            if (m.aggro) {
              if (vfx) { vfx.shockwave({ pos: V(m.x, gy + 0.1, m.z), color: 0xff7a2a, r0: 0.8, r1: def.land.r * 1.15, dur: 0.5, opacity: 0.95 }); }
              for (u = 0; u < (low ? 14 : 30); u++) { a = u / (low ? 14 : 30) * 6.283; fx.puff(m.x + Math.sin(a) * 1.5, gy + 0.3, m.z + Math.cos(a) * 1.5, Math.sin(a) * 7, 1, Math.cos(a) * 7, 0.6, 0.35, 1, false); }
              if (alive && Math.hypot(P0.x - m.x, P0.z - m.z) <= def.land.r + 0.15 && P0.y < at(P0.x, P0.z) + 0.5) sys.hurtPlayer(m, { dmg: Math.round(dmg(def.land.dmg)) });
            }
            breaths = 0; cd = 1.6; go("REST");
          } break; }
        case "REST": G.air = G.flap = 0; G.crouch = t < 0.35 ? 1 : 0; if (t > (m.aggro ? def.land.rest : 0.8)) { wait = 2.5; go(m.aggro ? "HUNT" : "IDLE"); } break;   // 落地後的空檔：玩家反擊的機會
        case "DEAD":
          G.dead = 1; G.air = G.flap = 0; if (lift > 0) { m.vy = (m.vy || 0) + 14 * dt; lift = Math.max(0, lift - m.vy * dt); if (!lift) { shake(0.1, 0.5); dust(40, 1.6); } }
          m.fade = t > 5 ? Math.min(1, t - 5) : 0; if (t > 6 && left() <= 0) api.reset(); break;
      }
      // 腳下的燃燒地面、噴流：交給 MonsterSystem.burn 扣血（踩進去立刻一次，之後每秒一次；護盾先吸收）
      if (st !== "DEAD" && alive && !fdps && fx.burning(P0.x, P0.z) && P0.y < at(P0.x, P0.z) + 0.8) fdps = def.burn.dps;
      sys.fire = fdps; sys.fireBy = m.name;
    }
    function cruise(tt) { G.glide = Math.sin(tt * 0.9) > 0.35 ? 1 : 0; G.flap = 0.35; }
    function notice() {
      m.aggro = true; breaths = 0; cd = 0.6; want = null;
      if (lift > 1) { after = "RUN"; runs = 0; prepRun(o.player.controller.pos); } else go("ROAR");
    }
    function prepRun(P0) {                                       // 俯衝起點：玩家外側 13 公尺（場地內）
      var a = Math.atan2(m.x - P0.x, m.z - P0.z), i, x, z; if (runs) a += rnd(1.1, 1.9);
      for (i = 0; i < 12; i++) { x = P0.x + Math.sin(a + i * 0.5) * 13; z = P0.z + Math.cos(a + i * 0.5) * 13; if (Math.hypot(x, z) < bound) break; }
      lane = { s: { x: x, z: z }, yaw: 0, len: def.strafe.len }; go("FLYTO");
    }
    function setLane(P0) { var d = Math.max(3.5, Math.hypot(P0.x - m.x, P0.z - m.z) - lane.len * 0.42); lane.x = m.x + Math.sin(lane.yaw) * d; lane.z = m.z + Math.cos(lane.yaw) * d; warn.lane(lane.x, lane.z, lane.yaw, lane.len, def.strafe.width); }

    /* 重生用實際時間計算，記在本機：離開場景、重新整理都照樣倒數 */
    var DK = "mf-boss-" + def.id, REC = !(w.MFChar && w.MFChar.PRACTICE), diedAt = 0; try { if (REC) diedAt = +w.localStorage.getItem(DK) || 0; } catch (e) {}      // 練習場不記錄
    function left() { return diedAt ? Math.max(0, def.respawn - (Date.now() - diedAt) / 1000) : 0; }
    function mark(v) { diedAt = v; if (w.MFChar && w.MFChar.PRACTICE) return; try { if (v) w.localStorage.setItem(DK, String(v)); else w.localStorage.removeItem(DK); } catch (e) {} }
    function span(s) { return s >= 60 ? Math.ceil(s / 60) + " 分鐘" : Math.ceil(s) + " 秒"; }

    var api = {
      get state() { return st; }, get lift() { return lift; }, get flying() { return lift > 1; }, fx: fx, go: go, mouth: mouth, debug: function () { return { st: st, t: t, lift: lift, Q: Q, lane: lane, spot: spot }; },
      force: function (s) { var P0 = o.player.controller.pos; m.aggro = true; if (s === "RUN") { after = "RUN"; if (lift > 1) prepRun(P0); else go("TAKEOFF"); } else if (s === "BREATH") { aim = m.yaw; breaths++; go("BREATH"); } else if (s === "PATROL") { m.aggro = false; after = "PATROL"; go("TAKEOFF"); } else if (s === "LAND") { spot = landSpot(P0, 6.5); go("LAND"); } else go(s); },
      reset: function (keep) {
        if (!keep) mark(0);
        m.x = home.x; m.z = home.z; m.hp = def.hp; m.down = false; m.aggro = false; m.yaw = Math.atan2(-home.x, -home.z); m.fade = 1; m.vy = 0; m.enraged = false; m.hidden = false; m.obstacle.r = m.r * 0.85;
        m.mats.forEach(function (x) { if (!x.emissiveMap) return; x.emissive.setRGB(1, 1, 1); x.emissiveIntensity = 0.12; }); lift = 0; vx = vz = 0; bank = 0; gy = at(m.x, m.z); breaths = 0; cd = 0; wait = 3; want = null; K.forEach(function (k) { G[k] = Q[k] = 0; }); go("IDLE");
      },
      douse: function (inFan) { return fx.douse(inFan); },
      chase: function () { if (!m.aggro && alive0()) notice(); },
      die: function () { m.down = true; m.aggro = false; m.obstacle.r = 0; m.vy = 0; m.side = Math.random() < 0.5 ? 1 : -1; sys.fire = 0; fx.stop(); bar.style.display = "none"; mark(Date.now()); go("DEAD"); if (o.toast) o.toast("🐉 " + m.name + "被擊倒了！" + span(def.respawn) + "後重生"); },
      enrage: function () {
        var e = def.enrage; if (m.enraged || !e || m.hp > def.hp * e.at) return; m.enraged = true; m.mats.forEach(function (x) { if (!x.emissiveMap) return; x.emissive.setRGB(1, 0.55, 0.4); x.emissiveIntensity = 0.42; });
        say("狂暴！"); if (/^(HUNT|REST)$/.test(st)) go("ROAR");
      },
      sleep: function () { bar.style.display = "none"; sys.fire = 0; warn.hide(); ring.hide(); if (st !== "DEAD" && st !== "IDLE" && m.ready) { m.aggro = false; api.reset(); } },
      update: function (dt, C, dp, alive) {
        T += dt; think(dt, C, dp, alive);
        if (m.state === "RETURN" && !m.down) m.state = st;       // MonsterSystem 在玩家倒地時會把所有怪獸設成 RETURN；龍自己處理（上面的 lost）
        // 高度：地面上貼著地形並跟著坡度傾斜；空中平滑跟隨
        var s = Math.sin(m.yaw), c = Math.cos(m.yaw), f = at(m.x + s * 1.2, m.z + c * 1.2), b = at(m.x - s * 1.2, m.z - c * 1.2), l = at(m.x + c * 0.8, m.z - s * 0.8), r = at(m.x - c * 0.8, m.z + s * 0.8), g = lift > 0.5 ? at(m.x, m.z) : (f + b + l + r) / 4, k = 1 - Math.exp(-(lift > 0.5 ? 2.2 : 14) * dt), ga = 1 - sm(lift / 1.5);
        gy += (g - gy) * k; pitch += (clamp(Math.atan2(b - f, 2.4), -0.4, 0.4) * ga - pitch) * (1 - Math.exp(-6 * dt)); roll += (clamp(Math.atan2(l - r, 1.6), -0.35, 0.35) * ga - roll) * (1 - Math.exp(-6 * dt)); if (lift <= 1) bank *= Math.exp(-5 * dt);
        m.y = lift > 0.5 ? at(m.x, m.z) : gy; m.h = def.height * 0.85 + lift; m.obstacle.x = m.x; m.obstacle.z = m.z;
        pose(dt); if (st !== "DEAD") tail(dt); fx.update(dt, o.camera, o.renderer); drawBar(dp);
        if (st !== "DEAD") m.fade = Math.max(0, m.fade - dt * 1.5);
        var op = 1 - m.fade; wrapG.visible = op > 0.02; if (m.flash > 0 || m._op !== op) { m.flash = Math.max(0, m.flash - dt * 4); var q = m.flash; m.mats.forEach(function (x) { x.color.setRGB(1 + q * 1.2, 1 + q * 0.5, 1 + q * 0.3); x.transparent = op < 1; x.opacity = op; }); m._op = op; }
        if (oral) { var gk = 0.45 + 0.15 * Q.inhale * (1 + Math.sin(T * 23)) + Q.fire * (0.62 + 0.12 * Math.sin(T * 31)); oral.visible = teeth.visible = 0.14 * Q.inhale + 0.62 * Math.max(Q.fire, Q.roar) + 0.25 * Q.dead > 0.03; oral.material.color.setRGB(gk * (1 + Q.fire * 0.4), gk, gk); }   // 口腔：平常暗紅，吸氣、噴火時喉嚨透出火光
      }
    };
    function alive0() { return !sys.dead; }
    function tail(dt) { if (Math.random() < dt * (low ? 6 : 14)) { B.Tail_7.b.getWorldPosition(X); fx.puff(X.x + rnd(-0.15, 0.15), X.y + rnd(0, 0.3), X.z + rnd(-0.15, 0.15), 0, 1.2, 0, rnd(0.4, 0.7), 0.3, 0.12, false); } }   // 尾巴末端的火焰
    return api;
  }
  NS.DragonBoss = DragonBoss;
})(window);
