/*!
 * SkillRooms-wind — 風元素導師的技能練習場 1～5
 *   1 順風傳音：用信標喚醒三座風語石；2 氣流鎖鏈：連上練習夥伴，一起走到終點光圈；3 風脈傳送：架風洞到對岸拿水晶
 *   4 領航風場：御風後 25 秒內跑完六道風門（第 4 道在高處，要二段跳）；5 托舉旋風：被吹上高空，滑翔落在六公尺高台
 */
(function (w) {
  "use strict";
  var NS = w.MFChar, add = NS && NS.SkillRooms && NS.SkillRooms.add, PI = Math.PI; if (!add) return;
  var TEAL = 0x2aa58a, LIMIT = 25;
  function lin(T, h) { return new T.Color(h).convertSRGBToLinear(); }
  function std(T, h, r, em) { var m = new T.MeshStandardMaterial({ color: lin(T, h), roughness: r }); if (em) { m.emissive = lin(T, em); m.emissiveIntensity = 0.7; } return m; }
  function mesh(T, g, geo, m, x, y, z) { var q = new T.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; g.add(q); return q; }
  function ring(T, g, x, y, z, r, wd) { var m = new T.Mesh(new T.RingGeometry(r - (wd || 0.1), r, 64).rotateX(-PI / 2), new T.MeshBasicMaterial({ color: lin(T, TEAL), transparent: true, opacity: 0.5, depthWrite: false })); m.position.set(x, y, z); g.add(m); return m; }
  function crystal(T, g, x, y, z) { mesh(T, g, new T.CylinderGeometry(0.42, 0.52, 0.3, 8), std(T, 0xe6efe9, 0.6), x, y + 0.15, z); var m = mesh(T, g, new T.OctahedronGeometry(0.24, 0), std(T, 0x7fe8cc, 0.15, 0x1f9a7c), x, y + 0.95, z); m.scale.set(0.8, 1.4, 0.8); return m; }
  /** 用大地藍圖的地形堆高台：L＝[[x0, x1, z0, z1, 高]]（公尺，整數） */
  function cliffs(t, L) { L.forEach(function (b) { for (var i = b[0]; i < b[1]; i++) for (var j = b[2]; j < b[3]; j++) t.shape(i * 4, j * 4, b[4], false, true, true); }); t.rebuild(); }

  /* ---- 1 順風傳音 ---- */
  function lit(L) { return L.stones.stones.filter(function (s) { return s.on; }).length; }
  function open(L) { return L.stones.state === "open"; }
  add({ id: "wind1", el: "wind", n: 1, stn: ["stones"], c: [19.5, -4.5], r: 12, spawn: [19.5, 5.4, PI], goal: "喚醒三座風語石",
    reset: function (L) { L.stones.reset(); },
    steps: [["按住技能，瞄準風語石的光圈後放開", function (L) { return lit(L) >= 1 || open(L); }], ["冷卻好了，再喚醒第二座", function (L) { return lit(L) >= 2 || open(L); }], ["30 秒內喚醒三座，風之花打開", open]], done: open });

  /* ---- 2 氣流鎖鏈 ---- */
  add({ id: "wind2", el: "wind", n: 2, stn: ["partner"], c: [9, -11.5], r: 10.5, spawn: [9, -3.6, PI], goal: "帶夥伴走到終點",
    make: function (T, g, o) {
      var X = 9, Z = -19.4, R = ring(T, g, X, 0.03, Z, 1.7, 0.16), post = std(T, 0xe6efe9, 0.6), cap = std(T, TEAL, 0.4, 0x1f9a7c), M, obs = [];
      [-1.9, 1.9].forEach(function (x) { mesh(T, g, new T.CylinderGeometry(0.09, 0.13, 1.9, 10), post, X + x, 0.95, Z); mesh(T, g, new T.SphereGeometry(0.17, 14, 10), cap, X + x, 2.0, Z); obs.push({ x: X + x, z: Z, r: 0.16, h: 2 }); });
      return (M = { obs: obs, fly: false, ok: false, reset: function () { var P = o.lab().partner; P.unlink(); P.air = null; P.moveTo(5.6, -11.5, 0); M.fly = M.ok = false; },
        update: function (dt, S, C) { var L = o.lab(), P = L.partner; if (L.sks.cf || L.sks.chain && L.sks.chain.pull > 0) M.fly = true; R.material.opacity = M.ok ? 1 : 0.5; if (S.ok[1] && P.linked && Math.hypot(P.x - X, P.z - Z) < 1.75 && Math.hypot(C.x - X, C.z - Z) < 3.2) M.ok = true; } });
    },
    steps: [["面向夥伴按技能，連上鎖鏈", function (L) { return L.partner.linked; }], ["再按一次互相靠近，或按住拉過來", function (L, M) { return M.fly; }], ["10 秒內一起走進終點光圈", mok]], done: mok });
  function mok(L, M) { return M.ok; }

  /* ---- 3 風脈傳送 ---- */
  add({ id: "wind3", el: "wind", n: 3, stn: [], c: [0, 0], r: 12, spawn: [0, 8.6, PI], goal: "架風洞到對岸", pit: 1,      // pit：低於這個高度算斷崖，傳送不會落在崖底

    make: function (T, g, o) {
      cliffs(o.terrain, [[-3, 3, 6, 11, 2.4], [-3, 3, -11, -6, 2.4]]); var gem = crystal(T, g, 0, 2.4, -9.8), M, wait = 0;
      var pit = new T.Mesh(new T.PlaneGeometry(15, 12).rotateX(-PI / 2), std(T, 0x3d6a70, 0.95)); pit.position.set(0, 0.03, 0); pit.receiveShadow = true; g.add(pit);
      return (M = { rode: false, ok: false, reset: function () { M.rode = M.ok = false; gem.visible = true; }, update: function (dt, S, P) {
        var L = o.lab(); gem.rotation.y += dt * 1.5; if (L.sks.rd) M.rode = true; if (!M.ok && M.rode && P.y > 2 && Math.hypot(P.x, P.z + 9.8) < 1.1) { M.ok = true; gem.visible = false; }
        if (P.y < 0.6 && L.player.controller.grounded) { if ((wait += dt) > 0.5) { wait = 0; L.rooms.respawn(); o.toast("掉下去了，從起點再試一次"); } } else wait = 0;
      } });
    },
    steps: [["按技能，把風洞架到對面高台", function () { return !!(NS.WindTunnel && NS.WindTunnel.live.length); }], ["走進腳邊的洞口，乘風過去", function (L, M) { return M.rode; }], ["拿到對岸的水晶", mok]], done: mok });

  /* ---- 4 領航風場 ---- */
  var GATE = [[0, 5.4], [4.8, 2.7], [4.8, -2.7], [0, -5.4], [-4.8, -2.7], [-4.8, 2.7]], HI = 3;
  add({ id: "wind4", el: "wind", n: 4, stn: [], c: [0, 0], r: 10, spawn: [0, 0.6, 0], goal: "限時跑完風門",
    make: function (T, g, o) {
      var M, L = GATE.map(function (p, i) {
        var h = new T.Group(), a = Math.atan2(p[0], p[1]) + (i ? PI / 2 : 0), m = std(T, 0xbfd8d0, 0.4, 0x35dcb0), y = i === HI ? 2.35 : 1.05; h.position.set(p[0], 0, p[1]); h.rotation.y = a; g.add(h);
        var t = mesh(T, h, new T.TorusGeometry(0.95, 0.07, 10, 40), m, 0, y, 0); if (i === HI) [-1, 1].forEach(function (k) { mesh(T, h, new T.CylinderGeometry(0.05, 0.07, 1.5, 8), std(T, 0xe6efe9, 0.6), k * 0.85, 0.75, 0); });
        var c = w.document.createElement("canvas"), k = c.getContext("2d"), tx, s; c.width = c.height = 96; k.beginPath(); k.arc(48, 48, 42, 0, 7); k.fillStyle = "#12695a"; k.fill(); k.fillStyle = "#fff"; k.font = "800 54px system-ui"; k.textAlign = "center"; k.textBaseline = "middle"; k.fillText(i + 1, 48, 51); tx = new T.CanvasTexture(c); tx.encoding = T.sRGBEncoding;
        s = new T.Sprite(new T.SpriteMaterial({ map: tx, depthWrite: false })); s.scale.setScalar(0.55); s.position.set(p[0], y + 1.35, p[1]); g.add(s); return { x: p[0], z: p[1], m: m, t: t };
      });
      function clear() { M.i = 0; M.t = 0; }
      return (M = { i: 0, t: 0, ok: false, reset: function () { clear(); M.ok = false; }, update: function (dt, S, P) {
        var K = o.lab().sks, q = L[M.i]; L.forEach(function (e, n) { var on = n < M.i || M.ok, now = n === M.i && !M.ok; e.m.emissiveIntensity += ((on ? 1.3 : now ? 0.8 + 0.4 * Math.sin(w.performance.now() / 160) : 0.08) - e.m.emissiveIntensity) * Math.min(1, dt * 8); }); if (M.ok) return;
        if (M.i) K.wind = Math.max(K.wind, 0.5); else if (!(K.wind > 0) && K.state === "IDLE") K.cdEnd.wind_gale = 0;      // 起跑後御風維持到跑完或時間到；沒在跑、御風也結束了，冷卻直接補好（只限這間練習場）
        if (M.i && (M.t += dt) > LIMIT) { clear(); M.wait = 1; S.ok[1] = S.ok[2] = false; o.toast("時間到了，再施放一次，從第 1 道風門重跑"); return; }
        if (M.wait > 0 && (M.wait -= dt) > 0) return; if (q && Math.hypot(P.x - q.x, P.z - q.z) < (M.i === HI ? 1.4 : 0.95) && (M.i !== HI || P.y > 0.85)) { if (!M.i && !(K.wind > 0)) { if (!M.said || w.performance.now() - M.said > 4000) { M.said = w.performance.now(); o.toast("先在場地中間施放領航風場，御風後再起跑"); } return; } M.i++; if (o.vfx) o.vfx.burst({ pos: new T.Vector3(q.x, P.y + 1, q.z), count: 14, speed: [0.6, 2], life: [0.4, 0.9], size: [0.09, 0.02], color: [0xf2fff9, 0x35dcb0], up: 0.8, drag: 1.8 }); if (M.i === L.length) M.ok = true; }
      } });
    },
    steps: [["在中間施放，進入御風狀態", function (L) { return L.sks.wind > 0; }], ["依序穿過 1～3 道風門", function (L, M) { return M.i >= 3 || M.ok; }], ["第 4 道在高處：跳起後再跳一次", function (L, M) { return M.i >= 4 || M.ok; }], [LIMIT + " 秒內跑完六道", mok]], done: mok });

  /* ---- 5 托舉旋風 ---- */
  add({ id: "wind5", el: "wind", n: 5, stn: [], c: [0, 1], r: 17, spawn: [0, 13.5, PI], goal: "滑翔落在高台",
    make: function (T, g, o) {
      var H = 6, M, Z = -9; cliffs(o.terrain, [[-3, 3, -12, -6, H]]); var R = [ring(T, g, 0, H + 0.03, Z, 2.4, 0.18), ring(T, g, 0, H + 0.03, Z, 1.2, 0.12)], fl = mesh(T, g, new T.CylinderGeometry(0.05, 0.05, 2.6, 8), std(T, 0xe6efe9, 0.6), 2.5, H + 1.3, -11.5), fg = mesh(T, g, new T.PlaneGeometry(1.1, 0.6, 8, 1), new T.MeshStandardMaterial({ color: lin(T, TEAL), side: T.DoubleSide, roughness: 0.7 }), 1.93, H + 2.25, -11.5), tm = 0;
      return (M = { up: false, ok: false, reset: function () { M.up = M.ok = false; }, update: function (dt, S, P) {
        var L = o.lab(), C = L.player.controller; tm += dt; fg.rotation.y = 0.25 * Math.sin(tm * 2.4); if (L.sks.lf || C.glide) M.up = true; R.forEach(function (r) { r.material.opacity = M.ok ? 1 : 0.55 + 0.2 * Math.sin(tm * 3); });
        if (M.up && C.grounded && !L.sks.lf && P.y > H - 0.3 && Math.hypot(P.x, P.z - Z) < 2.5) M.ok = true;
      } });
    },
    steps: [["按技能，在前方召喚龍捲風", function () { return !!(NS.WindColumn && NS.WindColumn.live.length); }], ["走進風柱，被吹上高空", function (L, M) { return M.up; }], ["滑翔到高台上方，按跳躍落在光圈裡", mok]], done: mok });
})(window);
