/*!
 * SkillRooms-earth — 地元素導師的技能練習場 1～5
 *   1 大地藍圖：堆出台階登上高台；2 巨岩搬運：用重物壓住兩塊壓板；3 不動明王陣：被吸血鬼圍攻時在陣內守滿時間
 *   4 大地脈衝：一次震碎六個採集點；5 厚土庇護壁：擋下石像光彈，並把生命補回來
 */
(function (w) {
  "use strict";
  var NS = w.MFChar, add = NS && NS.SkillRooms && NS.SkillRooms.add, PI = Math.PI; if (!add) return;
  function lin(T, h) { return new T.Color(h).convertSRGBToLinear(); }
  function std(T, h, r, em, k) { var m = new T.MeshStandardMaterial({ color: lin(T, h), roughness: r }); if (em) { m.emissive = lin(T, em); m.emissiveIntensity = k == null ? 0.7 : k; } return m; }
  function mesh(T, g, geo, m, x, y, z) { var q = new T.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; g.add(q); return q; }
  function crystal(T, g, x, y, z) { mesh(T, g, new T.CylinderGeometry(0.42, 0.52, 0.3, 8), std(T, 0xe9e4d6, 0.6), x, y + 0.15, z); var m = mesh(T, g, new T.OctahedronGeometry(0.24, 0), std(T, 0x7fe0a8, 0.15, 0x1f8a54), x, y + 0.95, z); m.scale.set(0.8, 1.4, 0.8); return m; }
  function mok(L, M) { return M.ok; }

  /* ---- 1 大地藍圖 ---- */
  add({ id: "earth1", el: "earth", n: 1, stn: [], c: [0, 0], r: 9.5, spawn: [0, 3, PI], goal: "堆台階登上高台",
    make: function (T, g, o) {
      var t = o.terrain, H = 2.4, gem = crystal(T, g, 0, H, -5.6), M, fr = new T.Mesh(new T.RingGeometry(1.3, 1.4, 4, 1, PI / 4).rotateX(-PI / 2), new T.MeshBasicMaterial({ color: lin(T, 0x2fa86a), transparent: true, opacity: 0.8, depthWrite: false })); fr.position.set(0, 0.03, -1.97); g.add(fr);      // 地上的方框：建議的台階位置
      function build() { var i, j; t.cells = {}; t.ops = []; t.has = false; t.baseCache = {}; for (i = -2; i < 2; i++) for (j = -7; j < -3; j++) t.shape(i * 4, j * 4, H, false, true, true); t.keepFixed = true; t.rebuild(); }
      return (M = { ok: false, step: false, reset: function () { build(); M.ok = M.step = false; gem.visible = true; }, made: function () { return Object.keys(t.cells).some(function (k) { var c = t.cells[k]; return !c.fixed && c.h > 0.4; }); },
        update: function (dt, S, P) { var C = o.lab().player.controller; gem.rotation.y += dt * 1.5; if (C.grounded && P.y > 0.4 && P.y < H - 0.2 && M.made()) M.step = true; if (!M.ok && M.step && P.y > H - 0.2 && Math.hypot(P.x, P.z + 5.6) < 1.1) { M.ok = true; gem.visible = false; } } });
    },
    steps: [["在綠色方框升起台階（約 1 公尺高）", function (L, M) { return M.made(); }], ["跳上台階", function (L, M) { return M.step; }], ["面向高台按跳躍爬上去，拿到水晶", mok]], done: mok });

  /* ---- 2 巨岩搬運 ---- */
  function plates(L) { return L.sks.o.plates.filter(function (p) { return p.on; }).length; }
  add({ id: "earth2", el: "earth", n: 2, stn: ["lift"], c: [6.7, 5.4], r: 7.6, spawn: [-0.4, 6.2, PI / 2], goal: "壓住兩塊壓板",
    make: function (T, g, o) {
      var at = o.lab().sks.o.liftObjects.map(function (b) { return { b: b, x: b.x0 != null ? b.x0 : (b.x0 = b.x), z: b.z0 != null ? b.z0 : (b.z0 = b.z) }; });
      return { reset: function () { var F = o.lab().sks.lift; if (F.holding) F.drop(); at.forEach(function (q) { q.b.held = false; q.b.x = q.x; q.b.z = q.z; F.settle(q.b); }); } };
    },
    steps: [["面向重物按技能，隔空舉起", function (L) { return !!L.sks.lift.holding; }], ["瞄準發光的壓板，投擲過去", function (L) { return plates(L) >= 1; }], ["再搬一個，壓住第二塊壓板", function (L) { return plates(L) >= 2; }]], done: function (L) { return plates(L) >= 2; } });

  /* ---- 3 不動明王陣 ---- */
  add({ id: "earth3", el: "earth", n: 3, stn: [], mon: "siege", c: [0, 0], r: 10.5, spawn: [0, 0, PI], goal: "在圍攻中守住",
    make: function (T, g, o) {
      var q = o.mobs("siege", "vampire", [[-7.5, -4], [7.5, -4], [0, 8.4]], { hp: 160, damage: 8, respawn: 5, detect: 14, lose: 40, moves: [], stealth: null }), M;
      return (M = { obs: q.obs, near: 0, t: 0, ok: false, reset: function () { M.t = 0; M.ok = false; q.list().forEach(function (m) { if (m.ready) o.lab().mons.reset(m); }); }, update: function (dt, S, P) {
        var L = o.lab(), W = L.sks.ward; M.near = q.list().filter(function (m) { return m.ready && !m.down && Math.hypot(m.x - P.x, m.z - P.z) < 3.5; }).length; if (M.ok) return;
        if (W.active && W.inside(P) && (M.near || M.t > 0)) { M.t += dt; if (M.t >= 4.4) M.ok = true; } else M.t = 0;
      } });
    },
    steps: [["等兩隻以上的吸血鬼靠近", function (L, M) { return M.near >= 2; }], ["施放，得到霸體與護盾", function (L) { return !!(L.player.status && L.player.status.armor); }], ["待在法陣裡，守到法陣結束", mok]], done: mok });

  /* ---- 4 大地脈衝 ---- */
  add({ id: "earth4", el: "earth", n: 4, stn: ["nodes"], c: [-9.9, 1.2], r: 7.4, spawn: [-9.9, 7.4, PI], goal: "一次震碎六個採集點",
    make: function (T, g, o) {
      var N = function () { return o.lab().sks.pulse.nodes; }, last = 6, M;
      return (M = { best: 0, reset: function () { N().forEach(function (n) { n.alive = true; n.breakAt = null; n.respawnT = 0; n.grow = null; n.mesh.visible = true; if (n.base) n.mesh.scale.copy(n.base); }); last = N().length; M.best = 0; var U = o.lab().sks.pulse; U.drops.splice(0).forEach(function (d) { o.scene.remove(d.mesh); }); o.lab().sks.o.resourceDrops.forEach(function (d) { U.addDrop(d.kind, d.x, d.z); }); }, update: function () { var a = N().filter(function (n) { return n.alive; }).length; if (last - a > M.best) M.best = last - a; last = a; } });
    },
    steps: [["走到礦石和藥草的正中間", function (L, M) { var P = L.player.controller.pos; return M.best > 0 || Math.hypot(P.x + 9.9, P.z - 1.2) < 1.8; }], ["施放震地波", function (L, M) { return M.best > 0; }], ["一次震碎六個，資源吸到身上", function (L, M) { return M.best >= 6; }]], done: function (L, M) { return M.best >= 6; } });

  /* ---- 5 厚土庇護壁 ---- */
  add({ id: "earth5", el: "earth", n: 5, stn: [], c: [0, 0], r: 9.5, spawn: [0, 0, 0], goal: "擋下攻擊並補血",
    make: function (T, g, o) {
      var eye = std(T, 0x3a4a3a, 0.4, 0x50ff9a, 0.1), stone = std(T, 0x8f8878, 0.85), obs = [], H = [], shots = [], orb = new T.DodecahedronGeometry(0.22, 0), om = std(T, 0x8f7a5a, 0.8, 0x4a3a20, 0.4), M;
      [0, 1.571, PI, 4.712].forEach(function (a) { var x = Math.sin(a) * 7.4, z = Math.cos(a) * 7.4, h = new T.Group(); h.position.set(x, 0, z); h.rotation.y = a + PI; g.add(h); mesh(T, h, new T.CylinderGeometry(0.5, 0.62, 0.3, 6), stone, 0, 0.15, 0); mesh(T, h, new T.CylinderGeometry(0.32, 0.44, 1, 6), stone, 0, 0.8, 0); mesh(T, h, new T.BoxGeometry(0.72, 0.62, 0.62), stone, 0, 1.6, 0); [-0.17, 0.17].forEach(function (k) { mesh(T, h, new T.SphereGeometry(0.085, 10, 8), eye, k, 1.66, 0.3); }); obs.push({ x: x, z: z, r: 0.55, h: 1.9 }); H.push({ x: x, z: z }); });
      return (M = { obs: obs, n: 0, ok: false, ph: "rest", t: 2, k: 0, low: 0.4, reset: function () { var m = o.lab().mons; shots.forEach(function (s) { g.remove(s.m); }); shots.length = 0; M.n = 0; M.ok = false; M.ph = "rest"; M.t = 2.5; if (m && !m.dead) { m.hp = Math.round(m.hpMax * M.low); m.drawHp(); } }, update: function (dt, S, P) {
        var L = o.lab(), K = L.sks, mo = L.mons, bw = K.bulwark, i, s, d; if (!mo) return; if (M.n >= 3 && mo.hp >= mo.hpMax * 0.6) M.ok = true; M.t -= dt; eye.emissiveIntensity += ((M.ph === "warn" ? 2.4 : M.ph === "fire" ? 1.4 : 0.1) - eye.emissiveIntensity) * Math.min(1, dt * 6);
        if (M.ph === "rest") { if (M.t <= 0 && !M.ok && !mo.dead) { M.ph = "warn"; M.t = 2.4; o.toast("石像的眼睛亮了，岩彈要來了！"); } }
        else if (M.ph === "warn") { if (M.t <= 0) { M.ph = "fire"; M.k = 0; M.t = 0; } }
        else if (M.k < 5) { if (M.t <= 0) { i = H[M.k++ % 4]; s = mesh(T, g, orb, om, i.x, 1.6, i.z); shots.push({ m: s, from: i }); M.t = 0.8; } }
        else if (!shots.length) { M.ph = "rest"; M.t = 4; if (!M.ok && !bw.active) { K.cdEnd.earth_bulwark = 0; M.n = 0; } }      // 沒過關：冷卻直接補好，下一波可以再試
        for (i = shots.length - 1; i >= 0; i--) { s = shots[i]; var q = s.m.position; d = Math.hypot(P.x - q.x, P.z - q.z); var hit = d < 0.45, wall = bw && bw.solid() && Math.hypot(q.x - bw.c.x, q.z - bw.c.z) < bw.p.radius + 0.35 ? bw.blockAttack(s.from, P) : null;
          if (wall) { bw.hit(wall); M.n++; o.popNum(new T.Vector3(wall.x, wall.y + 0.5, wall.z), "岩壁擋下", false, "heal"); } else if (hit) mo.hurtPlayer({ name: "石像", x: s.from.x, z: s.from.z, def: { damage: 6 } });
          if (wall || hit) { g.remove(s.m); shots.splice(i, 1); continue; } var v = Math.min(d, 7 * dt); q.x += (P.x - q.x) / d * v; q.z += (P.z - q.z) / d * v; q.y += (P.y + 0.7 - q.y) * Math.min(1, dt * 3); s.m.rotation.x += dt * 7; s.m.rotation.y += dt * 5; }
      } });
    },
    steps: [["石像眼睛亮起時施放，升起岩壁", function (L) { return !!(L.sks.bulwark && L.sks.bulwark.active); }], ["躲在圈內，擋下 3 顆岩彈", function (L, M) { return M.n >= 3; }], ["待在圈內，把生命補到六成", mok]], done: mok });
})(window);
