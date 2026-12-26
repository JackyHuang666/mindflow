/*!
 * SkillRooms-fire — 火元素導師的技能練習場 1～5
 *   1 瞬燃衝刺：兩次衝刺連續穿過四個標靶；2 炎陽鎖定：擊破熔核石門，趁開門拿水晶；3 烈焰反制：石像發射光彈時開護罩，用火浪擊倒標靶
 *   4 浴火涅槃：衝進火場拿水晶，引爆標靶後回到安全的地面；5 破陣火隕：蓄力擊碎赤晶與機關鎖
 */
(function (w) {
  "use strict";
  var NS = w.MFChar, add = NS && NS.SkillRooms && NS.SkillRooms.add, PI = Math.PI; if (!add) return;
  var RED = 0xd65a2c;
  function lin(T, h) { return new T.Color(h).convertSRGBToLinear(); }
  function std(T, h, r, em, k) { var m = new T.MeshStandardMaterial({ color: lin(T, h), roughness: r }); if (em) { m.emissive = lin(T, em); m.emissiveIntensity = k == null ? 0.7 : k; } return m; }
  function mesh(T, g, geo, m, x, y, z) { var q = new T.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; g.add(q); return q; }
  function ring(T, g, x, z, r) { var m = new T.Mesh(new T.RingGeometry(r - 0.1, r, 64).rotateX(-PI / 2), new T.MeshBasicMaterial({ color: lin(T, RED), transparent: true, opacity: 0.45, depthWrite: false })); m.position.set(x, 0.03, z); g.add(m); return m; }
  function crystal(T, g, x, z) { mesh(T, g, new T.CylinderGeometry(0.42, 0.52, 0.3, 8), std(T, 0xeee4da, 0.6), x, 0.15, z); var m = mesh(T, g, new T.OctahedronGeometry(0.24, 0), std(T, 0xffa05a, 0.15, 0xe0501a, 0.9), x, 0.95, z); m.scale.set(0.8, 1.4, 0.8); return m; }
  /** 一排石牆（不能繞過去）：從 a 到 b，附碰撞 */
  function wall(T, g, obs, a, b) {
    var dx = b[0] - a[0], dz = b[1] - a[1], d = Math.hypot(dx, dz), m = mesh(T, g, new T.BoxGeometry(d, 2, 0.45), std(T, 0x8a7a72, 0.9), (a[0] + b[0]) / 2, 1, (a[1] + b[1]) / 2), c = mesh(T, g, new T.BoxGeometry(d, 0.18, 0.6), std(T, 0x5c4c48, 0.85), (a[0] + b[0]) / 2, 2.08, (a[1] + b[1]) / 2), n = Math.ceil(d / 0.6), i;
    m.rotation.y = c.rotation.y = -Math.atan2(dz, dx); for (i = 0; i <= n; i++) obs.push({ x: a[0] + dx * i / n, z: a[1] + dz * i / n, r: 0.4, h: 2.2 });
  }
  function mok(L, M) { return M.ok; }

  /* ---- 1 瞬燃衝刺 ---- */
  add({ id: "fire1", el: "fire", n: 1, stn: [], c: [0, 0], r: 10.5, spawn: [0, 8, PI], goal: "連續穿過四個標靶",
    make: function (T, g, o) {
      var Z = [5, 2, -2, -5], L = Z.map(function (z, i) { return o.dummy([0, z], "room" + i, g, 30); }), M, last = null; Z.forEach(function (z) { ring(T, g, 0, z, 0.8); });
      function stand() { L.forEach(function (t) { t.down = false; t.hp = t.hpMax; }); M.hit = [0, 0, 0, 0]; M.t = 0; }
      return (M = { hit: [0, 0, 0, 0], n: 0, t: 0, ok: false, obs: Z.map(function (z, i) { return { id: "dummy_dash" + i, x: 0, z: z, r: 0.3 }; }), dummies: L, reset: function () { stand(); M.ok = false; M.n = 0; }, update: function (dt, S, P) {
        var D = o.lab().sks.ds, p0 = last || P; if (D && !D.done) L.forEach(function (t, i) { var a = Math.min(p0.z, P.z) - 0.3, b = Math.max(p0.z, P.z) + 0.3; if (!M.hit[i] && t.z > a && t.z < b && Math.abs(P.x - t.x) < 0.75) { M.hit[i] = 1; t.hit(99, P, new T.Vector3(0, 0, P.z < p0.z ? -1 : 1)); t.downT = 6; } });
        last = { x: P.x, z: P.z }; M.n = M.hit[0] + M.hit[1] + M.hit[2] + M.hit[3]; if (M.ok) return; if (M.n === 4) M.ok = true; else if (M.n && (M.t += dt) > 5) { stand(); S.ok.length = 0; o.toast("太慢了，標靶站起來了，再衝一次"); }
      } });
    },
    steps: [["站在標靶正前方，朝標靶衝刺", function (L, M) { return M.n >= 1; }], ["停下前再按一次，接第二段", function (L, M) { return M.n >= 3; }], ["5 秒內穿過四個標靶", mok]], done: mok });

  /* ---- 2 炎陽鎖定 ---- */
  add({ id: "fire2", el: "fire", n: 2, stn: ["core"], c: [6.5, 9.5], r: 8.5, spawn: [6.5, 3.6, 0], goal: "擊破熔核石門",
    make: function (T, g, o) {
      var obs = [], gem = crystal(T, g, 6.5, 15.6), M; wall(T, g, obs, [4.9, 12], [-1.6, 12]); wall(T, g, obs, [8.1, 12], [14.6, 12]);
      return (M = { obs: obs, ok: false, reset: function () { M.ok = false; gem.visible = true; o.lab().sks.brTg = null; }, update: function (dt, S, P) { gem.rotation.y += dt * 1.5; if (!M.ok && Math.hypot(P.x - 6.5, P.z - 15.6) < 1.1) { M.ok = true; gem.visible = false; } } });
    },
    steps: [["瞄準石門上的核心，按技能鎖定", function (L) { return !!(L.sks.brTg && L.sks.brTg.blast); }], ["等 5 秒倒數引爆，石門打開", function (L) { var c = L.sks.o.cores[0]; return !!(c && c.down); }], ["10 秒內穿過石門，拿到水晶", mok]], done: mok });

  /* ---- 3 烈焰反制 ---- */
  add({ id: "fire3", el: "fire", n: 3, stn: [], c: [0, 0], r: 9.5, spawn: [0, 0, 0], goal: "抓準時機反擊",
    make: function (T, g, o) {
      var A = [0.5, 2.6, 4.7], L = A.map(function (a, i) { return o.dummy([Math.sin(a) * 2.8, Math.cos(a) * 2.8], "room" + i, g, 38); }), obs = L.map(function (t) { return { x: t.x, z: t.z, r: 0.3 }; }), eye = std(T, 0x5a3a30, 0.4, 0xff6a20, 0.1), stone = std(T, 0x8a7a72, 0.85), M, H = [], shots = [], ORB = new T.SphereGeometry(0.2, 16, 12), om = new T.MeshBasicMaterial({ color: lin(T, 0xffb050) });
      [0, 1.571, PI, 4.712].forEach(function (a) { var x = Math.sin(a) * 7.4, z = Math.cos(a) * 7.4, h = new T.Group(); h.position.set(x, 0, z); h.rotation.y = a + PI; g.add(h); mesh(T, h, new T.CylinderGeometry(0.5, 0.62, 0.3, 8), stone, 0, 0.15, 0); mesh(T, h, new T.CylinderGeometry(0.3, 0.42, 1.0, 8), stone, 0, 0.8, 0); mesh(T, h, new T.DodecahedronGeometry(0.42, 0), stone, 0, 1.6, 0); [-0.15, 0.15].forEach(function (k) { mesh(T, h, new T.SphereGeometry(0.085, 10, 8), eye, k, 1.66, 0.36); }); obs.push({ x: x, z: z, r: 0.55, h: 1.9 }); H.push({ x: x, z: z }); });
      function clear() { shots.forEach(function (s) { g.remove(s.m); }); shots.length = 0; }
      return (M = { obs: obs, dummies: L, ok: false, n: 0, ph: "rest", t: 0, k: 0, reset: function () { clear(); M.ok = false; M.n = 0; M.ph = "rest"; M.t = 1.5; var m = o.lab().mons; if (m) { m.hp = m.hpMax; m.hits = []; m.drawHp(); } L.forEach(function (t) { t.down = false; t.hp = t.hpMax; }); }, update: function (dt, S, P) {
        var La = o.lab(), K = La.sks, mo = La.mons, i, s, d; if (K.status.guard) M.n = Math.max(M.n, K.guardN); L.forEach(function (t) { if (t.down && !M.ok) t.downT = Math.max(t.downT, 1); });      // 過關前倒下的標靶不會自己站起來
        if (L.every(function (t) { return t.down; }) && M.n >= 2) M.ok = true; M.t -= dt; eye.emissiveIntensity += ((M.ph === "warn" ? 2.6 : M.ph === "fire" ? 1.6 : 0.1) - eye.emissiveIntensity) * Math.min(1, dt * 6);
        if (M.ph === "rest") { if (M.t <= 0 && !M.ok && !(mo && mo.dead)) { M.ph = "warn"; M.t = 2; o.toast("石像的眼睛亮了，光彈要來了！"); } }
        else if (M.ph === "warn") { if (M.t <= 0) { M.ph = "fire"; M.k = 0; M.t = 0; } }
        else if (M.k < 4) { if (M.t <= 0) { i = H[M.k++]; s = mesh(T, g, ORB, om, i.x, 1.6, i.z); s.castShadow = false; shots.push({ m: s, from: i }); M.t = 1.05; } }
        else if (!shots.length) { M.ph = "rest"; M.t = 3; if (!M.ok) { K.cdEnd.fire_parry = 0; if (!K.status.guard) M.n = 0; } }      // 沒過關：冷卻直接補好，下一波可以再試
        for (i = shots.length - 1; i >= 0; i--) { s = shots[i]; d = Math.hypot(P.x - s.m.position.x, P.z - s.m.position.z); if (d < 0.45) { if (mo) mo.hurtPlayer({ name: "石像", x: s.from.x, z: s.from.z, def: { damage: 6 } }); g.remove(s.m); shots.splice(i, 1); continue; } var v = Math.min(d, 7 * dt); s.m.position.x += (P.x - s.m.position.x) / d * v; s.m.position.z += (P.z - s.m.position.z) / d * v; s.m.position.y += (P.y + 0.8 - s.m.position.y) * Math.min(1, dt * 3); if (o.vfx && Math.random() < dt * 30) o.vfx.burst({ pos: s.m.position.clone(), count: 1, speed: [0.1, 0.4], life: [0.2, 0.5], size: [0.14, 0.02], color: [0xffd070, 0xff5a1a], up: 0.3, drag: 1 }); }
      } });
    },
    steps: [["石像眼睛亮起後，光彈打到前施放", function (L) { return !!L.sks.status.guard; }], ["護罩期間反制至少 2 顆光彈", function (L, M) { return M.n >= 2; }], ["用反擊火浪擊倒四周標靶", mok]], done: mok });

  /* ---- 4 浴火涅槃 ---- */
  add({ id: "fire4", el: "fire", n: 4, stn: [], c: [0, 0], r: 10.5, spawn: [0, 7.6, PI], goal: "從火場重生",
    make: function (T, g, o) {
      var Z = -4.6, H = new NS.EnvHazards({ THREE: T, parent: g, player: o.lab().player, vfx: o.vfx }), gem, L, M; H.fire({ x: 0, z: -2.6, w: 13, d: 9, dps: 15 }); gem = crystal(T, g, 0, Z); L = [[-1.9, Z - 0.4], [1.9, Z - 0.4]].map(function (p, i) { return o.dummy(p, "room" + i, g, 45); });
      return (M = { obs: L.map(function (t) { return { x: t.x, z: t.z, r: 0.3 }; }), dummies: L, dps: 0, gem: false, boom: false, ok: false, unsafe: function (p) { return Math.abs(p.x) < 6.8 && p.z > -7.4 && p.z < 2.2; },
        reset: function () { M.gem = M.boom = M.ok = false; gem.visible = true; L.forEach(function (t) { t.down = false; t.hp = t.hpMax; }); var m = o.lab().mons; if (m) { m.hp = m.hpMax; m.drawHp(); } },
        update: function (dt, S, P) { var K = o.lab().sks; M.dps = H.update(dt); gem.rotation.y += dt * 1.5; if (!M.gem && Math.hypot(P.x, P.z - Z) < 1.1) { M.gem = true; gem.visible = false; o.toast("拿到水晶！現在施放浴火涅槃"); } L.forEach(function (t) { if (t.down && !M.ok) t.downT = Math.max(t.downT, 1); });
          if (M.gem && K.px && K.px.boom) M.boom = true; if (M.boom && !K.px && !M.unsafe(P)) M.ok = true; } });
    },
    steps: [["衝進火場，拿到中間的水晶", function (L, M) { return M.gem; }], ["站在標靶旁施放，引爆火焰", function (L, M) { return M.boom; }], ["化為鳳凰，回到 3 秒前的安全地面", mok]], done: mok });

  /* ---- 5 破陣火隕 ---- */
  add({ id: "fire5", el: "fire", n: 5, stn: ["break"], c: [-13, 2], r: 9, spawn: [-6, 2, -PI / 2], goal: "擊碎赤晶與機關鎖",
    make: function (T, g, o) {
      var obs = [], gem = crystal(T, g, -18.6, 2), M; wall(T, g, obs, [-15, 4.0], [-15, 11.4]); wall(T, g, obs, [-15, 0], [-15, -7.4]);
      return (M = { obs: obs, full: false, ok: false, reset: function () { M.full = M.ok = false; gem.visible = true; }, update: function (dt, S, P) { var K = o.lab().sks; gem.rotation.y += dt * 1.5; if (K.sk && K.sk.type === "meteor" && K.chg >= 0.95) M.full = true; if (!M.ok && Math.hypot(P.x + 18.6, P.z - 2) < 1.1) { M.ok = true; gem.visible = false; } } });
    },
    steps: [["走到赤晶前，按住技能蓄滿力", function (L, M) { return M.full; }], ["放開猛擊，擊碎赤晶與機關鎖", function (L) { return L.sks.o.breakables.every(function (t) { return t.down; }); }], ["12 秒內穿過石門，拿到水晶", mok]], done: mok });
})(window);
