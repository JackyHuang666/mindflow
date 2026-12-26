/*!
 * SkillRooms-light — 光元素導師的技能練習場 2～5（1 真理光束在 SkillRooms.js）
 *   2 星盤投影：三個標靶各放一顆星標，依序瞬移引爆；3 萬象歸光：站到三位夥伴中間，一次縮短大家的冷卻
 *   4 創世光橋：畫一座橋繞過石柱，走到對面高台；5 天穹聖眼：升空俯瞰，用光柱傳送到指定圖騰
 */
(function (w) {
  "use strict";
  var NS = w.MFChar, add = NS && NS.SkillRooms && NS.SkillRooms.add, d = w.document, PI = Math.PI; if (!add) return;
  function lin(T, h) { return new T.Color(h).convertSRGBToLinear(); }
  function ring(T, g, x, z, r, y) { var m = new T.Mesh(new T.RingGeometry(r - 0.09, r, 64).rotateX(-PI / 2), new T.MeshBasicMaterial({ color: lin(T, 0xc8922a), transparent: true, opacity: 0.35, depthWrite: false })); m.position.set(x, y || 0.03, z); g.add(m); return m; }

  /* ---- 2 星盤投影 ---- */
  add({ id: "light2", el: "light", n: 2, stn: [], c: [0, 0], r: 10, spawn: [0, 7, PI], goal: "三顆星標擊破標靶",
    make: function (T, g, o) {
      var at = [[-5, -0.5], [5, -0.5], [0, -4]], L = at.map(function (p, i) { return o.dummy(p, "room" + i, g, 30); }), R = at.map(function (p) { return ring(T, g, p[0], p[1], 3); }), M;
      return (M = { obs: at.map(function (p) { return { x: p[0], z: p[1], r: 0.3 }; }), dummies: L, hit: [], reset: function () { M.hit = []; L.forEach(function (t) { t.down = false; t.hp = t.hpMax; t.downT = 0; }); },
        update: function (dt) { L.forEach(function (t, i) { if (t.down) M.hit[i] = 1; R[i].material.opacity += ((M.hit[i] ? 1 : 0.35) - R[i].material.opacity) * Math.min(1, dt * 6); }); } });
    },
    steps: [["在三個標靶旁各放一顆星標", function (L) { return !!L.sks.ss && L.sks.ss.list.length >= 3; }], ["再按一下，瞬移到第一顆", function (L) { return !!L.sks.ss && L.sks.ss.i > 0; }], ["每按一下走一顆，擊倒三個標靶", all]], done: all });
  function all(L, M) { return !!(M.hit[0] && M.hit[1] && M.hit[2]); }

  /* ---- 3 萬象歸光 ---- */
  add({ id: "light3", el: "light", n: 3, stn: [], c: [0, 0], r: 11, spawn: [0, 9.4, PI], goal: "為夥伴縮短冷卻",
    make: function (T, g, o) {
      var R = 8.2, mates = [0, 1, 2].map(function (i) {
        var a = PI + (i - 1) * 2.1, x = Math.sin(a) * R, z = Math.cos(a) * R, f = o.figure(), c = d.createElement("canvas"), k = c.getContext("2d"), tx, sp, m; c.width = c.height = 128; tx = new T.CanvasTexture(c); tx.encoding = T.sRGBEncoding;
        f.position.set(x, 0, z); f.rotation.y = Math.atan2(-x, -z); g.add(f); sp = new T.Sprite(new T.SpriteMaterial({ map: tx, depthWrite: false })); sp.scale.setScalar(0.85); sp.position.set(x, 1.85, z); g.add(sp);
        m = { id: "mate" + i, name: "練習夥伴", x: x, y: 0, z: z, r: 0.26, h: 1, max: 24, left: 24 - i * 3, got: 0, pop: 0, old: -1, ring: ring(T, g, x, z, 0.7) };
        m.cut = function (q) { m.left *= 1 - q; m.got = 4; m.pop = 1; o.popNum(new T.Vector3(x, 2.5, z), "冷卻 −50%", false, "heal"); };
        m.draw = function () { var s = Math.ceil(m.left), q = m.left / m.max, key = Math.round(q * 60) + (m.got > 0 ? 100 : 0); if (key === m.old) return; m.old = key; k.clearRect(0, 0, 128, 128); k.beginPath(); k.arc(64, 64, 56, 0, 7); k.fillStyle = m.got > 0 ? "#a87414" : "#24343a"; k.fill(); k.beginPath(); k.arc(64, 64, 52, -PI / 2, -PI / 2 + 2 * PI * q); k.strokeStyle = "#ffe08a"; k.lineWidth = 9; k.stroke(); k.fillStyle = "#fff"; k.font = "800 54px system-ui"; k.textAlign = "center"; k.textBaseline = "middle"; k.fillText(s, 64, 68); tx.needsUpdate = true; };
        m.update = function (dt) { m.left -= dt; if (m.left <= 0) m.left = m.max; if (m.got > 0) m.got -= dt; m.pop = Math.max(0, m.pop - dt * 2.5); sp.scale.setScalar(0.85 * (1 + 0.35 * Math.sin(m.pop * PI))); m.ring.material.opacity = m.got > 0 ? 1 : m.near ? 0.8 : 0.3; m.draw(); }; return m;
      }), M;
      return (M = { mates: mates, obs: mates.map(function (m) { return { x: m.x, z: m.z, r: 0.26, h: 1.05 }; }), near: 0, reset: function () { mates.forEach(function (m, i) { m.left = 24 - i * 3; m.got = 0; }); M.near = 0; },
        update: function (dt, S, P) { M.near = 0; mates.forEach(function (m) { m.near = Math.hypot(P.x - m.x, P.z - m.z) <= 10; if (m.near) M.near++; m.update(dt); }); } });
    },
    steps: [["先用一個其他技能，讓自己也進入冷卻", function (L) { var K = L.sks, t = performance.now() / 1000; return Object.keys(K.cdEnd).some(function (k) { return k !== "light_renew" && K.cdEnd[k] > t; }) || Object.keys(K.chgs || {}).some(function (k) { return K.chgs[k] && K.chgs[k].next > t; }); }], ["走到三位夥伴中間（都在 10 公尺內）", function (L, M) { return M.near === 3; }], ["施放，三人的冷卻一起減半", three]], done: three });
  function three(L, M) { return M.mates.every(function (m) { return m.got > 0; }); }

  /* ---- 4 創世光橋 ---- */
  add({ id: "light4", el: "light", n: 4, stn: [], c: [0, 1.5], r: 9, spawn: [0, 6.4, PI], goal: "畫橋越過斷崖",
    make: function (T, g, o) {
      var t = o.terrain, i, j, H = 2.4, M, obs = [], marble = new T.MeshStandardMaterial({ color: lin(T, 0xf1ece0), roughness: 0.6 }), gold = new T.MeshStandardMaterial({ color: lin(T, 0xe0ae3c), metalness: 0.7, roughness: 0.3 }), wait = 0;
      function mesh(geo, m, x, y, z) { var q = new T.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; g.add(q); return q; }
      for (i = -3; i <= 2; i++) { for (j = 4; j <= 7; j++) t.shape(i * 4, j * 4, H, false, true, true); for (j = -5; j <= -2; j++) t.shape(i * 4, j * 4, H, false, true, true); } t.rebuild();
      var pit = new T.Mesh(new T.PlaneGeometry(14, 5).rotateX(-PI / 2), new T.MeshStandardMaterial({ color: lin(T, 0x3d5870), roughness: 0.95 })); pit.position.set(0, 0.03, 1.5); pit.receiveShadow = true; g.add(pit);      // 斷崖底
      mesh(new T.CylinderGeometry(0.5, 0.62, 4.4, 8), marble, 0, 2.2, 1.5); mesh(new T.CylinderGeometry(0.68, 0.6, 0.22, 8), gold, 0, 4.45, 1.5); obs.push({ x: 0, z: 1.5, r: 0.62, h: 4.4 });      // 擋在正中間的石柱：橋要畫彎
      mesh(new T.CylinderGeometry(0.42, 0.52, 0.3, 8), marble, 0, H + 0.15, -3.4); var gem = mesh(new T.OctahedronGeometry(0.24, 0), new T.MeshStandardMaterial({ color: lin(T, 0xffd46a), emissive: lin(T, 0xe09a1a), emissiveIntensity: 0.8, roughness: 0.15 }), 0, H + 0.95, -3.4); gem.scale.set(0.8, 1.4, 0.8);
      return (M = { obs: obs, got: false, reset: function () { M.got = false; gem.visible = true; }, update: function (dt, S, P) {
        gem.rotation.y += dt * 1.5; if (!M.got && S.ok[1] && P.y > 2 && Math.hypot(P.x, P.z + 3.4) < 1.1) { M.got = true; gem.visible = false; }
        if (P.y < 0.6 && o.lab().player.controller.grounded) { if ((wait += dt) > 0.5) { wait = 0; o.lab().rooms.respawn(); o.toast("掉下去了，從起點再畫一次"); } } else wait = 0;
      } });
    },
    steps: [["按技能，進入光筆模式", function (L) { return !!L.sks.pen; }], ["按住拖曳，畫橋繞過中間的石柱", function (L) { return L.sks.bridge.count() >= 18; }], ["走過光橋，拿到對面的水晶", got]], done: got });
  function got(L, M) { return M.got; }

  /* ---- 5 天穹聖眼 ---- */
  add({ id: "light5", el: "light", n: 5, stn: ["totem"], c: [4, -4], r: 21, spawn: [0, 5.2, PI], goal: "傳送到指定圖騰",
    make: function (T, g, o) {
      var tg = o.lab().totems.list.filter(function (t) { return t.id === "wind"; })[0], beam = new T.Mesh(new T.CylinderGeometry(0.5, 0.5, 9, 20, 1, true), new T.MeshBasicMaterial({ color: lin(T, 0xffd46a), transparent: true, opacity: 0.22, side: T.DoubleSide, depthWrite: false })); beam.position.set(tg.x, 4.5, tg.z); g.add(beam); ring(T, g, tg.x, tg.z, 1.2);
      return { tg: tg, reset: function () { o.lab().totems.only(["start", "wind"]); this.via = false; }, via: false, update: function () { var K = o.lab().sks.sky; if (K && K.tg === tg) this.via = true; } };
    },
    steps: [["按技能，升空俯瞰全圖", function (L) { return !!L.sks.sky && L.sks.sky.ph === "view"; }], ["點「風語石陣」的金色光柱", function (L, M) { return M.via; }], ["落在圖騰旁邊", land]], done: land });
  function land(L, M) { var P = L.player.controller.pos; return M.via && !L.sks.sky && Math.hypot(P.x - M.tg.x, P.z - M.tg.z) < 4; }
})(window);
