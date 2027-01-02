/*!
 * world-combat.js — 3D 學院的怪獸戰鬥：GM 在佈置模式設成「可戰鬥」的怪獸，離開佈置模式後會偵測、追擊、攻擊玩家，也能被技能打倒，依設定的秒數重生
 *   招式、血量、傷害＝練習場同一套（character/js/MonsterSystem.js、monsters.js、GM「怪獸資訊」）；這裡只負責把學院的地形、碰撞、復活點接給它。
 *   地圖上有可戰鬥的怪獸才下載戰鬥程式。沒有多人連線：每位玩家各打各的。
 *   用法：world.js 建立 MW.combat({...})；world-layout.js 呼叫 start([{ key, mon, tex, x, y, z, r, s, rs }])／stop()。
 */
(function (w) {
  "use strict";
  var MW = w.MFWorld = w.MFWorld || {}, NS = w.MFChar, CH = "../character/";
  /* 和 character/lab.html 引用同一份檔案：改了這些檔案，兩邊的 ?v= 都要加 */
  var FILES = ["js/DamageNumbers.js?v=1", "js/DragonFire.js?v=2", "js/GuardSkills.js?v=5", "js/DragonBoss.js?v=4", "js/MonsterSystem.js?v=46"];
  var LEASH = 12, LEASH_BOSS = 30, FAR = 60, SLEEP = 34, CALM = 10, REGEN = 0.05;   // 活動半徑、BOSS 活動半徑、看得到的距離、休眠距離（公尺）；脫離戰鬥幾秒後每秒回復多少生命
  function loadAll() { return FILES.reduce(function (p, f) { return p.then(function () { return new Promise(function (ok, no) { var s = w.document.createElement("script"); s.src = CH + f; s.onload = ok; s.onerror = function () { no(new Error(f)); }; w.document.head.appendChild(s); }); }); }, Promise.resolve()); }

  MW.combat = function (o) {
    var THREE = o.THREE, player = o.player, C = player.controller, ph = o.phys, G = new THREE.Group(), obs = [], pool = [], sys = null, DN = null, wait = null, want = null, on = false, calm = 0, hp0 = 0, V0 = { x: 0, y: 0, z: 0 }, nums = [], maxOn = o.low ? 4 : 8, run = 0;
    G.name = "WorldMonsters"; G.visible = false; o.scene.add(G);

    /* ---------- 地形 ---------- */
    function refY() { return sys && sys.cur ? sys.cur.y - (sys.cur.lift || 0) : C.pos.y; }                       // 多層地形：用怪獸自己（或玩家）現在的高度找那一層
    function groundAt(x, z) { var y = refY(), g = ph.groundAt(x, z, y); return g == null || g < y - 4 ? y : g; }
    /** 走一步之後：建築、欄杆、懸崖、水面擋住；不離開活動範圍；卡住就換方向，回不去就直接回到原位 */
    function settle(m, x0, z0, dt) {
      var y = m.y - (m.lift || 0), h = m.def.home, L = m.def.leash2, pv = ph.prev, sx = pv.x, sz = pv.z, sd = ph.side, P = { x: m.x, y: y, z: m.z }, g, d;
      if (m.x !== x0 || m.z !== z0) {
        pv.x = x0; pv.z = z0; V0.x = V0.y = V0.z = 0; ph.collide(P, V0, Math.min(m.r, 0.5)); pv.x = sx; pv.z = sz; ph.side = sd;
        d = Math.hypot(P.x - h[0], P.z - h[1]); if (d > L && d > Math.hypot(x0 - h[0], z0 - h[1])) { P.x = h[0] + (P.x - h[0]) * L / d; P.z = h[1] + (P.z - h[1]) * L / d; }
        g = ph.groundAt(P.x, P.z, y); if (g == null || g < y - 1.5 || (!m.def.wet && o.waterAt && o.waterAt(P.x, P.z, y) != null)) { P.x = x0; P.z = z0; }
        m.x = P.x; m.z = P.z;
      }
      var walking = (m.state === "IDLE" && m.wait <= 0) || m.state === "RETURN", mv = Math.hypot(m.x - x0, m.z - z0);
      m.stuck = walking && mv < 0.2 * m.def.wander * dt ? (m.stuck || 0) + dt : 0;
      if (m.state === "IDLE" && m.stuck > 0.6) { m.wx = m.x; m.wz = m.z; m.stuck = 0; }
      m.back = m.state === "RETURN" ? (m.back || 0) + dt : 0;
      if (m.back > 15 || (m.state === "RETURN" && m.stuck > 2)) { m.x = h[0]; m.z = h[1]; m.y = h[2]; m.fade = 1; m.state = "IDLE"; m.wait = 1; m.back = m.stuck = 0; }
    }
    /** 這隻怪獸現在不理玩家：坐著、釣魚、開場動畫；玩家在別的樓層；玩家離開牠的活動範圍 */
    function ignore(m) { var h = m.def.home; return o.busy() || Math.abs(C.pos.y - (m.y - (m.lift || 0))) > 3 || Math.hypot(C.pos.x - h[0], C.pos.z - h[1]) > m.def.leash2 + 3; }
    /* 玩家不能穿過怪獸 */
    var col0 = C.collider; C.collider = function (P, v, r, c) {
      if (on && !(c && c.kinematic)) for (var i = 0; i < obs.length; i++) { var q = obs[i]; if (!(q.r > 0) || q.m.site !== sys.site || Math.abs(q.m.y - P.y) > 2) continue; var dx = P.x - q.x, dz = P.z - q.z, d = Math.hypot(dx, dz), n = r + q.r; if (d < n && d > 1e-5) { P.x = q.x + dx / d * n; P.z = q.z + dz / d * n; } }
      return col0.apply(this, arguments);
    };

    /* ---------- 傷害數字（和練習場同一套）與文字 ---------- */
    function popNum(pos, text, big, cls) {
      var q = DN && /^(🔥)?-(\d+)$/.exec(text); if (q) return DN.pop(pos, cls === "hurt" ? "hurt" : big || cls === "crit" ? "crit" : "hit", (cls === "hurt" ? "-" : "") + q[2]);
      if (DN && text === "MISS") return DN.pop(pos, "miss");
      var e = w.document.createElement("div"); e.className = "fx-num" + (big ? " big" : "") + (cls ? " " + cls : ""); e.textContent = text; w.document.body.appendChild(e); nums.push({ el: e, pos: pos.clone(), t: 0 });
    }
    var pv3 = new THREE.Vector3();
    function texts(dt) {
      for (var i = nums.length - 1; i >= 0; i--) { var n = nums[i], cv = o.dom; n.t += dt; if (n.t > 1.1) { n.el.remove(); nums.splice(i, 1); continue; }
        pv3.copy(n.pos); pv3.y += n.t * 0.8; pv3.project(o.camera); n.el.style.opacity = pv3.z > 1 ? 0 : Math.min(1, (1.1 - n.t) * 2.5);
        n.el.style.transform = "translate(" + ((pv3.x * 0.5 + 0.5) * cv.clientWidth).toFixed(1) + "px," + ((-pv3.y * 0.5 + 0.5) * cv.clientHeight).toFixed(1) + "px) translate(-50%,-50%)"; }
    }

    /* ---------- 建立 ---------- */
    function build() {
      if (sys) return Promise.resolve(sys);
      return wait || (wait = loadAll().then(function () {
        var st = w.document.createElement("style"); st.textContent = ".fx-num{position:fixed;left:0;top:0;z-index:20;pointer-events:none;font:800 22px/1 system-ui,sans-serif;color:#fff3c4;-webkit-text-stroke:1px #a33a00;white-space:nowrap}.fx-num.big{font-size:26px;color:#ffd36b}.fx-num.crit{color:#ffe14a;font-size:20px}.fx-num.heal{color:#d9ffb8;-webkit-text-stroke:1px #2f7a3a}.mfm-php{display:none!important}.mfm-bar{z-index:2!important}"; w.document.head.appendChild(st);
        DN = NS.DamageNumbers ? new NS.DamageNumbers({ THREE: THREE, base: CH + "fx/", low: o.low }) : null;
        sys = new NS.MonsterSystem({ THREE: THREE, scene: o.scene, defs: [], player: player, base: CH + "monsters/", parentFor: function () { return G; }, obstaclesFor: function () { return obs; }, boundsFor: function () { return 1e9; },
          groundAt: groundAt, settle: settle, ignore: ignore, reviveText: "2 秒後在最近的圖騰復活", camera: o.camera, dom: o.dom, popNum: popNum, toast: o.toast, loadClip: o.loadClip, playerHp: 300, vfx: o.vfx, renderer: o.renderer,
          onHurt: function () { if (DN) DN.flash(player.object); },
          pushOut: function (m) { var k = o.sks(); if (k && k.bulwark) k.bulwark.pushOut(m, 0.4); },
          blockHit: function (m) { var k = o.sks(), b = k && k.bulwark, q = b && b.blockAttack(m, C.pos); if (!q) return false; b.hit(q); popNum(new THREE.Vector3(q.x, q.y + 0.5, q.z), "岩壁擋下", false, "heal"); return true; },
          shake: function (a, t) { var k = o.sks(); if (k && k.lvfx) k.lvfx.shake(a, t); } });
        player.on("character", function () { sys.preload(); }); sys.setSite("edit"); hp0 = sys.hp; return sys;
      }).catch(function (e) { wait = null; console.error(e); o.toast("怪獸戰鬥程式載入失敗，請重新整理"); throw e; }));
    }
    function spawn(q) {
      var d = JSON.parse(JSON.stringify(q.def)), v = (d.variants || []).filter(function (k) { return k.key === q.variant; })[0], s = q.s; delete d.variants;
      if (v) { d.name = d.name + "（" + v.zh + "）"; d.tex = Object.assign({}, d.tex, { map: v.map }); if (v.special) { d.moves = [v.special].concat(d.moves || []); if (NS.GuardSkills) { sys.gskill = sys.gskill || new NS.GuardSkills(sys); sys.gskill.prepare("field"); } } }
      d.id = q.key; d.height *= s; d.reach += d.radius * (s - 1); d.radius *= s; d.site = "field"; place(d, q); sys.spawn(d);
      var m = sys.list[sys.list.length - 1]; m.kind = q.kind; m.obstacle.m = m; return m;
    }
    function place(d, q) { d.home = [q.x, q.z, q.y]; d.yaw = q.r * Math.PI / 180; d.respawn = q.rs || d.respawn; d.leash2 = d.boss ? LEASH_BOSS : LEASH; d.far = FAR; d.wet = !!(o.waterAt && o.waterAt(q.x, q.z, q.y) != null); }

    /** 開始戰鬥：list＝可戰鬥的怪獸。同一種、同大小的沿用上次建好的，不重新下載 */
    function start(list) {
      want = list; if (!list.length) { stop(); return Promise.resolve(); }
      return build().then(function () {
        if (want !== list) return; var D = w.MF_MONSTERS.merged(w.MF_MONSTERS.load()), free = pool.slice(); run++;
        list.forEach(function (q, i) {
          q.def = D.filter(function (d) { return d.id === q.mon; })[0]; if (!q.def) return; q.kind = [q.mon, q.variant || "", q.s.toFixed(2)].join("|") + (q.def.boss ? "|" + [q.x, q.y, q.z].map(function (n) { return n.toFixed(1); }).join() : ""); q.key = "lay_" + (q.def.boss ? q.kind.replace(/[^\w.-]/g, "_") : run + "_" + i);
          var k = free.findIndex(function (m) { return m.kind === q.kind; }), m = k >= 0 ? free.splice(k, 1)[0] : null;
          if (!m) { pool.push(spawn(q)); return; }
          place(m.def, q); m.site = "field"; if (m.ready && !m.ctl) { m.y = q.y; sys.reset(m); } else { m.x = m.wx = q.x; m.z = m.wz = q.z; m.y = q.y; }
        });
        free.forEach(function (m) { m.site = "gone"; if (m.obj) m.obj.visible = false; });
        on = true; G.visible = true; sys.setSite("field"); calm = 0;
      }, function () {});
    }
    /** 停止戰鬥（佈置模式）：怪獸收起來，地上的預告、投出的石頭一併隱藏 */
    function stop() { want = null; on = false; G.visible = false; if (sys) { sys.setSite("edit"); if (sys.hp > 0 && !sys.dead) { sys.hp = sys.hpMax; sys.drawHp(); } sys.hits = []; } }

    function update(dt) {
      if (!sys) return;
      if (on) {                                                  // 同時會動的數量上限：離玩家最近的幾隻，其餘停在原地（追擊中的不受限）
        var L = sys.list.filter(function (m) { return m.site === "field" && m.ready && !m.ctl; }); L.forEach(function (m) { m._d = Math.hypot(C.pos.x - m.x, C.pos.z - m.z); });
        L.sort(function (a, b) { return a._d - b._d; }).forEach(function (m, i) { m.def.sleep = i < maxOn ? SLEEP : 0.01; });
      }
      if (sys.dead) { var s = o.revive(C.pos); if (s) sys.home = s; }
      sys.update(dt); sys.burn(dt, 0); if (sys.gskill == null && !sys.list.some(function (m) { return m.ctl; })) sys.fire = 0;
      if (sys.hp < hp0) calm = 0; else calm += dt;              // 脫離戰鬥 10 秒後慢慢回復（練習場沒有這個規則）
      if (!sys.dead && calm > CALM && sys.hp < sys.hpMax) { sys.hp = Math.min(sys.hpMax, sys.hp + sys.hpMax * REGEN * dt); sys.drawHp(); } hp0 = sys.hp;
      if (DN) DN.update(dt); texts(dt);
    }
    function render() { if (DN && sys) DN.render(o.renderer, o.camera); }
    return { start: start, stop: stop, update: update, render: render, popNum: popNum, get sys() { return sys; }, get on() { return on; } };
  };
})(window);
