/* ============================================================================
 * partyHUD.js — 3D 學院的玩家介面：左上「自己＋隊友血條」、頭頂名牌（多人連線的前置）
 *   var ph = MFUI.mountPartyHUD({ THREE, camera, player, store, hud, name, playerHp() })
 *   ph.setRemotes(list)   // 連線後由網路層呼叫；list＝RemotePlayerHUD（sessionTypes.js）
 *
 *   上方列：自己（頭像、暱稱、等級、血量數字；o.card＝{lv, av}）＋隊友（排在下面，最多 4 位，其餘「+N」；手機 3 位）
 *   頭頂：平常只有暱稱；戰鬥中（combat＝true，或 5 秒內扣過血）才在名字下方加細血條
 *         名字顏色：自己綠、隊友藍、其他玩家白；其他玩家 15 m 外漸淡、30 m 外隱藏，隊友不隱藏
 *         同時最多 20 個名牌：隊友優先，其次離自己近的
 *   隱私：只顯示遊戲暱稱，不顯示遊戲 ID。名字一律用 textContent 寫入。
 * ========================================================================== */
(function (w) {
  "use strict";
  var MFUI = w.MFUI = w.MFUI || {}, d = w.document;
  var HEAD = 1.12, FADE = 15, HIDE = 30, MAX_TAGS = 20, COMBAT_MS = 5000, LOW = 0.3, NAME_MAX = 10;
  var EL_ZH = ["地", "水", "火", "風", "光"], ELS = ["earth", "water", "fire", "wind", "light"];
  function el(tag, cls, html) { var e = d.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }
  function short(n) { var a = Array.from(String(n || "玩家")); return a.length > NAME_MAX ? a.slice(0, NAME_MAX - 1).join("") + "…" : a.join(""); }
  function ratio(hp, max) { return max > 0 ? Math.max(0, Math.min(1, hp / max)) : 0; }

  MFUI.mountPartyHUD = function (o) {
    var THREE = o.THREE, camera = o.camera, player = o.player, store = o.store, v = new THREE.Vector3();
    var remotes = [], myName = short(o.name);

    /* ---------- 上方列 ---------- */
    var strip = el("div", "mfp-strip"); strip.setAttribute("aria-label", "自己與隊友的生命值");
    var me = el("div", "mfp-me", '<b class="mfp-av"></b><span class="mfp-hd"><span class="mfp-nm"></span><small class="mfp-lv" hidden></small></span><i><u></u><em></em></i>');
    var mates = el("div", "mfp-mates");
    strip.appendChild(me); strip.appendChild(mates); d.body.appendChild(strip);
    me.querySelector(".mfp-nm").textContent = myName;
    var card = o.card || {}, lv = me.querySelector(".mfp-lv"); if (card.lv) { lv.textContent = "Lv." + card.lv; lv.hidden = false; }
    var meAv = me.querySelector(".mfp-av"), meTxt = me.querySelector("em"), meBar = me.querySelector("u"), meKey = "";
    meAv.title = "導師資料（C）";
    meAv.addEventListener("click", function () { var a = d.querySelector(".mfs-ingame .mfs-av"); if (a) a.click(); });   // 原本在底部的頭像按鈕（電腦版）
    var cards = {}, more = el("div", "mfp-more"); more.hidden = true; mates.appendChild(more);
    function drawMe() {
      var H = o.playerHp(), m = store.get().mentor | 0, key = H.hp + "/" + H.max + "/" + m; if (key === meKey) return; meKey = key;
      var k = ratio(H.hp, H.max);
      meTxt.textContent = H.hp + " / " + H.max; meBar.style.width = (k * 100).toFixed(1) + "%"; me.classList.toggle("low", k <= LOW);
      meAv.textContent = EL_ZH[m] || "地";
      if (card.av) { var im = new Image(); im.alt = ""; im.onload = function () { meAv.appendChild(im); }; im.src = card.av; }   // 有頭像就蓋在元素字上；載入失敗時仍看得到元素字
      me.style.setProperty("--c", MFUI.elementColor(ELS[m] || "earth"));
    }
    function drawMates() {
      var party = remotes.filter(function (r) { return r.party; }), max = w.innerHeight < 460 ? 3 : 4, on = {};
      party.slice(0, max).forEach(function (r) {
        on[r.id] = 1; var c = cards[r.id];
        if (!c) { c = cards[r.id] = el("div", "mfp-mate", '<b class="mfp-av"></b><span class="mfp-nm"></span><i><u></u></i>'); mates.insertBefore(c, more); }
        var k = ratio(r.hp, r.hpMax), key = [r.name, r.elementColor, k.toFixed(3), r.mode].join("|"); if (c.__k === key) return; c.__k = key;
        c.querySelector(".mfp-nm").textContent = short(r.name); c.querySelector(".mfp-av").textContent = Array.from(r.name || "?")[0];
        c.style.setProperty("--c", r.elementColor); c.querySelector("u").style.width = (k * 100).toFixed(1) + "%";
        c.classList.toggle("low", k <= LOW); c.classList.toggle("busy", !!r.mode && r.mode !== "EXPLORE");
      });
      Object.keys(cards).forEach(function (id) { if (!on[id]) { cards[id].remove(); delete cards[id]; } });
      more.hidden = party.length <= max; more.textContent = "+" + (party.length - max);
    }

    /* ---------- 頭頂名牌 ---------- */
    if (o.tags === false) { w.setInterval(drawMe, 100); drawMe(); return { setRemotes: function () {}, remotes: function () { return []; } }; }   // 練習場：頭上另有血條，不用名牌
    var layer = el("div", "mfp-tags"); d.body.appendChild(layer);
    var tags = {}, seen = {};                                     // seen：上一次的血量與最後扣血時間
    function hurtAt(id, hp) { var s = seen[id] || (seen[id] = { hp: hp, t: -1e9 }); if (hp < s.hp) s.t = w.performance.now(); s.hp = hp; return s.t; }
    function tag(id, kind) {
      var t = tags[id]; if (t) return t;
      t = tags[id] = { e: el("div", "mfp-tag " + kind, "<span></span><i><u></u></i>") };
      t.n = t.e.querySelector("span"); t.b = t.e.querySelector("u"); layer.appendChild(t.e); return t;
    }
    function put(id, kind, name, x, y, z, hp, max, combat, alpha, now) {
      v.set(x, y, z).project(camera);
      var on = v.z > -1 && v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 && alpha > 0.02;
      if (!on) { if (tags[id]) tags[id].e.style.display = "none"; return; }
      var t = tag(id, kind), k = ratio(hp, max), fight = !!combat || now - hurtAt(id, hp) < COMBAT_MS;
      if (t.kind !== kind) { t.kind = kind; t.e.className = "mfp-tag " + kind; t.fight = t.low = null; }
      if (t.name !== name) { t.name = name; t.n.textContent = short(name); }
      if (t.k !== k) { t.k = k; t.b.style.width = (k * 100).toFixed(1) + "%"; }
      if (t.fight !== fight) { t.fight = fight; t.e.classList.toggle("fight", fight); }
      if (t.low !== k <= LOW) { t.low = k <= LOW; t.e.classList.toggle("low", t.low); }
      t.e.style.display = ""; t.e.style.opacity = alpha.toFixed(2);
      t.e.style.transform = "translate(" + ((v.x * 0.5 + 0.5) * w.innerWidth).toFixed(1) + "px," + ((-v.y * 0.5 + 0.5) * w.innerHeight).toFixed(1) + "px) translate(-50%,-100%)";
    }
    var ids = {};
    (function loop() {
      w.requestAnimationFrame(loop);
      var ob = player.object; if (!ob) return;
      var now = w.performance.now(), H = o.playerHp(), P = player.controller.pos;
      if (ob.visible !== false) { ob.getWorldPosition(v); put("me", "me", myName, v.x, v.y + HEAD, v.z, H.hp, H.max, false, 1, now); }
      else if (tags.me) tags.me.e.style.display = "none";
      if (!remotes.length && !Object.keys(ids).length) return;
      var show = remotes.map(function (r) { return { r: r, d: Math.hypot(r.position.x - P.x, r.position.z - P.z) }; })
        .filter(function (q) { return q.r.party || q.d < HIDE; })
        .sort(function (a, b) { return (b.r.party ? 1 : 0) - (a.r.party ? 1 : 0) || a.d - b.d; }).slice(0, MAX_TAGS - 1), cur = {};
      show.forEach(function (q) {
        var r = q.r, a = r.party || q.d <= FADE ? 1 : 1 - (q.d - FADE) / (HIDE - FADE); cur[r.id] = 1;
        put(r.id, r.party ? "mate" : "other", r.name, r.position.x, (r.position.y || 0) + HEAD, r.position.z, r.hp, r.hpMax, r.combat, a, now);
      });
      Object.keys(ids).forEach(function (id) { if (!cur[id] && tags[id]) { tags[id].e.remove(); delete tags[id]; } });
      ids = cur;
    })();
    w.setInterval(drawMe, 100); drawMe(); w.addEventListener("resize", drawMates);
    return {
      setRemotes: function (list) {
        remotes = list.slice(); var live = {}; remotes.forEach(function (r) { live[r.id] = 1; });
        Object.keys(seen).forEach(function (id) { if (id !== "me" && !live[id]) delete seen[id]; });
        drawMates();
      },
      remotes: function () { return remotes; }
    };
  };

  /* ---------- 試看用假玩家：網址加 ?mptest=1 才會啟動（一般玩家看不到、不連網） ---------- */
  MFUI.startPartyDemo = function (o) {
    var THREE = o.THREE, C0 = o.player.controller.pos, cx = C0.x, cz = C0.z, defs = [
      ["宇恩", "water", 1, 3.2, 0.4], ["思妤", "fire", 1, 4.2, 1.7], ["品妍", "wind", 1, 5, 2.9], ["小安", "earth", 1, 6, 4.1], ["子晴", "light", 1, 7, 5.2],
      ["旅人阿哲", "light", 0, 4.6, 3.5], ["雲朵", "water", 0, 9, 0.9], ["遠方的同學", "earth", 0, 21, 2.2]
    ];
    var bots = defs.map(function (b, i) {
      var g = new THREE.Group(), col = new THREE.Color(MFUI.elementColor(b[1]));
      var body = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.22, 0.6, 12), new THREE.MeshStandardMaterial({ color: col, roughness: 0.8 })); body.position.y = 0.3;
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 12), new THREE.MeshStandardMaterial({ color: 0xf1cfb4, roughness: 0.8 })); head.position.y = 0.78;
      g.add(body); g.add(head); o.scene.add(g);
      return { g: g, id: "demo-" + i, name: b[0], el: b[1], party: !!b[2], rad: b[3], a: b[4], hp: 300, y: C0.y };
    }), t0 = w.performance.now(), last = 0;
    w.setInterval(function () {
      var t = (w.performance.now() - t0) / 1000;
      if (t - last > 2) {                                         // 每 2 秒：思妤持續挨打、快倒時補滿；宇恩偶爾扣血
        last = t; var s = bots[1]; s.hp = s.hp <= 40 ? 300 : s.hp - 40;
        if (Math.floor(t / 2) % 8 === 0) bots[0].hp = bots[0].hp < 150 ? 300 : bots[0].hp - 50;
      }
      o.ph.setRemotes(bots.map(function (b) {
        var a = b.a + t * 0.12 * (3 / b.rad), x = cx + Math.cos(a) * b.rad, z = cz + Math.sin(a) * b.rad, gy = o.groundAt(x, z, b.y + 1); if (gy != null) b.y = gy;
        b.g.position.set(x, b.y, z);
        return { id: b.id, name: b.name, avatarUrl: "", elementColor: MFUI.elementColor(b.el), regionId: "", position: { x: x, y: b.y, z: z }, mode: "EXPLORE", party: b.party, hp: b.hp, hpMax: 300, combat: false };
      }));
    }, 50);
  };
})(window);
