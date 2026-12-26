/*!
 * SkillRooms-water — 水元素導師的技能練習場 1～5
 *   1 潮汐之眼：掃描四周，找出隱藏的道路、陷阱與寶箱（位置每次不同）；2 靈泉聲納：讓隱形的吸血鬼現形並擊倒
 *   3 水鏡回溯：重看符文亮起的順序，解開水紋密碼陣；4 止水領域：放慢移動平台走到終點；5 柔水化勁：走完泥沼、火徑、擺錘
 */
(function (w) {
  "use strict";
  var NS = w.MFChar, add = NS && NS.SkillRooms && NS.SkillRooms.add, PI = Math.PI; if (!add) return;
  function lin(T, h) { return new T.Color(h).convertSRGBToLinear(); }
  function std(T, h, r, mt) { return new T.MeshStandardMaterial({ color: lin(T, h), roughness: r, metalness: mt || 0 }); }
  function mok(L, M) { return M.ok; }

  /* ---- 1 潮汐之眼 ---- */
  add({ id: "water1", el: "water", n: 1, stn: [], c: [0, 0], r: 10.5, spawn: [0, 0, PI], goal: "找出隱藏的東西",
    make: function (T, g, o) {
      var M, G = null, L = [], HID = o.lists[4], gen = 0;
      function mesh(geo, m, x, y, z, p) { var q = new T.Mesh(geo, m); q.position.set(x, y, z); p.add(q); return q; }
      function put(kind, name, x, z, obj, ex) { obj.position.set(x, 0, z); G.add(obj); var h = Object.assign({ id: "room_" + kind + gen + "_" + L.length, kind: kind, name: name, x: x, z: z, obj: obj, room: 1 }, ex); L.push(h); return h; }
      function build() {
        var i, k, a0 = Math.random() * 6.28, a, r, q, S = o.lab().sks.scan; gen++; if (G) { g.remove(G); L.forEach(function (h) { h.gone = true; i = HID.indexOf(h); if (i >= 0) HID.splice(i, 1); }); } L = []; G = new T.Group(); g.add(G);
        // 隱形道路：五塊踏石，通往寶箱
        q = new T.Group(); var ca = a0, cx = Math.sin(ca) * 8, cz = Math.cos(ca) * 8; for (i = 0; i < 5; i++) { k = 3 + i * 0.95; a = ca + 0.12 * Math.sin(i * 1.7); mesh(new T.CylinderGeometry(0.34, 0.38, 0.05, 6), std(T, 0x9fdcf0, 0.4), Math.sin(a) * k, 0.04, Math.cos(a) * k, q); }
        put("path", "隱形道路", 0, 0, q, { x: Math.sin(ca) * 5, z: Math.cos(ca) * 5 }); q.position.set(0, 0, 0);
        // 隱藏寶箱
        q = new T.Group(); mesh(new T.BoxGeometry(0.7, 0.42, 0.48), std(T, 0x8a5a2e, 0.7), 0, 0.21, 0, q); var hg = new T.Group(); hg.position.set(0, 0.42, -0.24); q.add(hg); var lid = mesh(new T.CylinderGeometry(0.24, 0.24, 0.7, 12, 1, false, 0, PI), std(T, 0x9c6a36, 0.6), 0, 0, 0.24, hg); lid.rotation.z = PI / 2; mesh(new T.BoxGeometry(0.1, 0.5, 0.5), std(T, 0xe8c45a, 0.35, 0.6), 0, 0.3, 0, q);
        put("chest", "隱藏寶箱", cx, cz, q, { hinge: hg, touchR: 1.2, loot: "水之結晶" }); q.rotation.y = ca + PI;
        // 兩個隱藏陷阱：在另外兩個方向
        [2.1, 4.2].forEach(function (d) { a = a0 + d + (Math.random() - 0.5) * 0.7; r = 5 + Math.random() * 2.5; q = new T.Group(); mesh(new T.CylinderGeometry(0.5, 0.5, 0.05, 8), std(T, 0x5a5048, 0.8), 0, 0.04, 0, q); var sp = new T.Group(); q.add(sp); for (k = 0; k < 7; k++) mesh(new T.ConeGeometry(0.05, 0.22, 5), std(T, 0xb8b8c0, 0.35, 0.6), k ? Math.cos(k) * 0.28 : 0, 0.15, k ? Math.sin(k) * 0.28 : 0, sp); put("trap", "隱藏陷阱", Math.sin(a) * r, Math.cos(a) * r, q, { spikes: sp, touchR: 0.9 }); });
        L.forEach(function (h) { S.prepare(h); HID.push(h); });
      }
      return (M = { items: function () { return L; }, reset: build, n: function (k) { return L.filter(function (h) { return h.kind === k && h.unlocked; }).length; } });
    },
    any: true, steps: [["向四周掃描，讓隱藏的東西顯形", function (L, M) { return M.items().some(function (h) { return h.revealed; }); }], ["踩上隱形道路", function (L, M) { return M.n("path") > 0; }], ["靠近並解除兩個陷阱", function (L, M) { return M.n("trap") > 1; }], ["打開道路盡頭的寶箱", function (L, M) { return M.n("chest") > 0; }]],
    done: function (L, M) { return M.n("path") > 0 && M.n("trap") > 1 && M.n("chest") > 0; } });

  /* ---- 2 靈泉聲納 ---- */
  add({ id: "water2", el: "water", n: 2, stn: [], mon: "sonar", c: [0, 0], r: 11, spawn: [0, 0, PI], goal: "找出隱形的怪獸",
    make: function (T, g, o) {
      var q = o.mobs("sonar", "vampire", [[-6.5, -5], [6.8, 4]], { hp: 45, damage: 5, respawn: 4, detect: 2.4, lose: 6, moves: [], stealth: { alpha: 0.06, reveal: 8 } }), M;
      return (M = { obs: q.obs, hit: {}, n: 0, seen: false, reset: function () { M.hit = {}; M.n = 0; M.seen = false; q.list().forEach(function (m) { if (m.ready && !m.down) o.lab().mons.reset(m); }); },
        update: function () { q.list().forEach(function (m) { if (!m.ready) return; if (!m.hidden && !m.down) M.seen = true; if (m.down && M.seen && !M.hit[m.id]) { M.hit[m.id] = 1; M.n++; } }); } });
    },
    steps: [["放開聲納，讓兩隻吸血鬼現形", function (L, M) { return M.seen; }], ["8 秒內用能量球等技能擊倒一隻", function (L, M) { return M.n >= 1; }], ["再用聲納找出並擊倒另一隻", function (L, M) { return M.n >= 2; }]], done: function (L, M) { return M.n >= 2; } });

  /* ---- 3 水鏡回溯 ---- */
  add({ id: "water3", el: "water", n: 3, stn: ["puzzle"], c: [-11, -5.6], r: 7.6, spawn: [-11, -0.8, PI], goal: "解開水紋密碼陣",
    reset: function (L) { var z = L.puzzle; z.state = "idle"; z.t = 0; z.got = 0; z.err = 0; z.shownAt = -99; z.inside = null; z.runes.forEach(function (r) { r.ok = false; }); L.sks.mirOk = 0; },
    make: function (T, g, o) { return { used: false, reset: function () { this.used = false; }, update: function () { var L = o.lab(); if (L.puzzle.state === "input" && L.sks.sk && L.sks.sk.type === "mirror") this.used = true; } }; },
    steps: [["踩中央的提示石，看符文亮起", function (L) { return L.puzzle.state === "input" || L.puzzle.state === "solved"; }], ["10 秒內施放，用水鏡重看順序", function (L, M) { return M.used; }], ["照順序踩亮五塊踏板", function (L) { return L.puzzle.state === "solved"; }]], done: function (L, M) { return M.used && L.puzzle.state === "solved"; } });

  /* ---- 4 止水領域 ---- */
  add({ id: "water4", el: "water", n: 4, stn: ["trial"], c: [-8.2, 11], r: 7.6, spawn: [-1.9, 11, -PI / 2], goal: "走過移動平台",
    make: function (T, g, o) { var M; return (M = { ok: false, slow: false, on: false, reset: function () { M.ok = M.slow = M.on = false; }, update: function (dt, S, P) { var L = o.lab(), p = L.trial.mp.standing(L.player.controller), Z = NS.SlowZones; if (Z && Z.at(-10, 1.5, 11) < 1) M.slow = true; if (M.slow && p && p.move) M.on = true; if (M.on && P.y > 1.3 && Math.hypot(P.x + 13.05, P.z - 11) < 0.8) M.ok = true; } }); },
    steps: [["把水球丟到移動平台中間", function (L, M) { return M.slow; }], ["趁平台變慢，跳上去", function (L, M) { return M.on; }], ["走到對面高台，拿到水晶", mok]], done: mok });

  /* ---- 5 柔水化勁 ---- */
  add({ id: "water5", el: "water", n: 5, stn: ["walk"], c: [0, 18.4], r: 8.4, spawn: [0, 11, 0], goal: "走完化勁步道",
    make: function (T, g, o) { var M; return (M = { ok: false, sw: false, fi: false, reset: function () { M.ok = M.sw = M.fi = false; }, update: function (dt, S, P) { var L = o.lab(), H = L.walk.h, f = L.player.status && L.player.status.fluid; if (f && H.over.swamp) M.sw = true; if (f && H.over.fire && M.sw) M.fi = true; if (M.fi && P.y < 0.8 && Math.hypot(P.x, P.z - 24) < 0.75) M.ok = true; } }); },
    steps: [["在入口施放，全身包上水膜", function (L) { return !!(L.player.status && L.player.status.fluid); }], ["直接走過泥沼與火徑，化解傷害", function (L, M) { return M.fi; }], ["穿過擺錘，走到終點的水晶", mok]], done: mok });
})(window);
