/*!
 * SkillRooms — 練習場的「技能練習場」：一個技能一個乾淨的場地，只留下這個技能要用的機關
 *   場地物件與障礙物在建立時由 lab.js 蓋上區域標籤（stn），進入練習場時把其他區域整組收起來（從場景拿下，不是隱藏，所以機關自己的顯示狀態不受影響），離開時還原
 *   ROOMS 一筆＝一個練習場：el 元素、n 第幾種特殊技能、stn 要留下的區域、c 圓心、r 半徑、spawn [x, z, 面向]、goal 目標、steps [[說明, 完成條件(lab)]]、done(lab) 過關條件、reset(lab)
 *   tabs（選填）：同一個場地的分頁，例如生活技能的「釣魚／情緒」。book 技能書號、spawn、cam 鏡頭方向、steps 或 list（自由練習的清單，做過就打勾）；切換分頁時換到對應的技能書，離開時換回玩家原本的書
 *     新增生活技能：在 life 這一間的 tabs 加一筆，需要機關就在 make 裡建立
 *   pit（選填）：低於這個高度的地面算斷崖，傳送類技能不會落在那裡
 *   make(T, g, o)（選填）：這一間專用的場地物件（加到 g），回傳 { obs 障礙物, dummies 練習靶, mates 隊友, dps 目前每秒扣血, unsafe(p) 是不是危險地形, reset(), update(dt, S, 角色位置) }；steps、done 的函式會收到 (lab, 這份回傳值, 進度)
 *   只供練習：不寫入任何玩家資料
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, d = w.document;
  var ELS = [["earth", "地", "#7f9a3c", 0xb8a57c, 0xe6dcc4], ["water", "水", "#2f86c9", 0x8fbfd4, 0xd6ecf5], ["fire", "火", "#d65a2c", 0xb98a78, 0xf3d9cb], ["wind", "風", "#2aa58a", 0x9cc9b0, 0xdcf3ea], ["light", "光", "#c8922a", 0xe3d6b4, 0xfaf1d8], ["life", "生活技能", "#c0627a", 0xbfd69c, 0xe9f3d6]];
  var KEYS = ["R", "A", "S", "D", "F"];
  var ROOMS = [
    { id: "light1", el: "light", n: 1, stn: ["circuit"], c: [-11, -18.5], r: 8.6, spawn: [-11, -11.2, Math.PI], goal: "點亮光之迴路",
      steps: [["按住技能，照中央的稜鏡", function (L) { return Object.keys(L.sks.truth.shown).length > 0; }], ["記住光譜連線的 1～5 順序", function (L) { return L.circuit.step > 0; }], ["依序踩亮五座星座台", function (L) { return L.circuit.state === "open"; }]],
      done: function (L) { return L.circuit.state === "open"; }, reset: function (L) { var z = L.circuit; z.state = "idle"; z.reset(); z.shuffle(); } }
    ,{ id: "life", el: "life", stn: ["pond"], c: [2.6, -10], r: 9, spawn: [-1, -6.4, Math.PI], goal: "釣魚、情緒", make: emotionStage, tabs: [
      { name: "釣魚", book: 1, title: "釣魚", key: "Q", spawn: [-1, -6.4, Math.PI], steps: [["面向水池按技能，坐下甩竿", function (L) { return L.fishing.active; }], ["浮標下沉時按一次", function (L) { return L.fishing.state === "hook"; }], ["游標到綠色區間時再按", function (L) { return L.fishing.state === "show"; }]], tip: "等魚時按住吸氣、放開吐氣，稀有的魚更容易來。", done: function (L) { return L.fishing.state === "show"; } },
      { name: "情緒", book: 2, title: "情緒表達", spawn: [7, -9.7, 0], cam: 0, list: emotions, now: function (L) { var f = L.player.rig && L.player.rig.__face; return f && f.name !== "normal" ? f.name : ""; } }
    ], reset: function () {} }
  ];
  /** 情緒清單：八種情緒＋預設的開心（慶祝）；內容讀 skills/books.js */
  function emotions() {
    var B = w.MFCHAR_BOOKS || {}, K = ["Q", "W", "E", "R", "A", "S", "D", "F"], b = (B.books || {})[2] || {}, out = B.happy ? [{ id: B.happy.face, name: B.happy.name, icon: B.happy.icon, key: "X" }] : [];
    for (var i = 1; i <= 8; i++) { var e = (B.emotions || {})[b[i]]; if (e) out.push({ id: e.face, name: e.name, icon: e.icon, key: K[i - 1] }); } return out;
  }
  /** 情緒舞台：圓形木台，後面一排情緒立牌，做過的情緒立牌會亮 */
  function emotionStage(T, g, o) {
    var lin = function (h) { return new T.Color(h).convertSRGBToLinear(); }, X = 7, Z = -10, wood = new T.MeshStandardMaterial({ color: lin(0xb98550), roughness: 0.8 }), dark = new T.MeshStandardMaterial({ color: lin(0x7d5532), roughness: 0.85 }), obs = [], L = emotions(), bs = [];
    function mesh(geo, m, x, y, z, p) { var q = new T.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; (p || g).add(q); return q; }
    mesh(new T.CylinderGeometry(1.7, 1.75, 0.05, 48), dark, X, 0.025, Z); mesh(new T.CylinderGeometry(1.55, 1.55, 0.02, 48), wood, X, 0.05, Z);
    L.forEach(function (e, i) {
      var a = (i - (L.length - 1) / 2) * 0.31, b = new T.Group(), x = X + Math.sin(a) * 3, z = Z - Math.cos(a) * 3; b.position.set(x, 0, z); b.rotation.y = -a; g.add(b);
      var c = d.createElement("canvas"), k = c.getContext("2d"), tx = new T.CanvasTexture(c); c.width = 256; c.height = 320; tx.encoding = T.sRGBEncoding; tx.anisotropy = 4;
      function draw(img) { k.fillStyle = "#fffaf0"; k.fillRect(0, 0, 256, 320); if (img) k.drawImage(img, 28, 16, 200, 200); k.fillStyle = "#4a3324"; k.font = "700 58px 'Noto Sans TC',sans-serif"; k.textAlign = "center"; k.fillText(e.name, 128, 284); tx.needsUpdate = true; }
      draw(); var im = new Image(); im.onload = function () { draw(im); }; im.src = e.icon;
      var fm = new T.MeshStandardMaterial({ color: lin(0xb98550), roughness: 0.6, emissive: lin(0xffb84a), emissiveIntensity: 0 }), bm = new T.MeshStandardMaterial({ map: tx, roughness: 0.8 });
      mesh(new T.BoxGeometry(0.82, 1.0, 0.06), fm, 0, 0.98, 0, b); mesh(new T.PlaneGeometry(0.7, 0.875), bm, 0, 0.98, 0.035, b).castShadow = false; [-0.28, 0.28].forEach(function (q) { mesh(new T.CylinderGeometry(0.035, 0.045, 0.5, 8), dark, q, 0.25, 0, b); });
      obs.push({ x: x, z: z, r: 0.36, h: 1.5 }); bs.push({ e: e, m: fm, k: 0, b: b });
    });
    return { obs: obs, update: function (dt, S) { bs.forEach(function (q) { var on = S.did && S.did[q.e.id] ? 1 : 0, now = S.nowId === q.e.id ? 1 : 0; q.k += (on + now * 0.8 - q.k) * Math.min(1, dt * 6); q.m.emissiveIntensity = q.k * 0.9; q.b.position.y = now ? Math.min(0.12, q.b.position.y + dt * 0.6) : Math.max(0, q.b.position.y - dt * 0.6); }); } };
  }
  function skillOf(el, n) { return ((w.MFCHAR_SKILLS || {}).skills || []).filter(function (s) { return s.element === el && s.special === n; })[0]; }
  function elOf(id) { return ELS.filter(function (e) { return e[0] === id; })[0]; }

  /** o：{ THREE, field, ground, scene, lists（要依標籤過濾的清單）, terrain, calm()（清掉進行中的技能）, place(x,z,yaw), useChar(元素)→是否已是該元素導師, monsters(on), stage, toast, onChange } */
  var RM = NS.SkillRooms = function (o) {
    var T = o.THREE, cur = null, held = null, S = null, api, floor = null, tab = null, made = null, book0 = 0;
    var lin = function (h) { return new T.Color(h).convertSRGBToLinear(); };
    // ---- 介面 ----
    var css = d.createElement("style"); css.textContent =
      ".skr-panel{position:fixed;left:calc(12px + var(--sa-l,0px));top:calc(64px + var(--sa-t,0px));z-index:29;width:232px;padding:12px 14px;border-radius:14px;background:rgba(24,32,38,.86);color:#f5f1e6;font:14px/1.55 system-ui,'Noto Sans TC',sans-serif;border-top:4px solid var(--c)}" +
      ".skr-panel b{display:block;font-size:17px}.skr-panel small{opacity:.8}.skr-panel ol{list-style:none;margin:8px 0;padding:0}.skr-panel li{display:flex;gap:8px;padding:3px 0}.skr-panel li i{flex:none;width:20px;height:20px;border-radius:50%;border:1.5px solid rgba(255,255,255,.5);font:700 12px/18px system-ui;text-align:center;margin-top:1px}.skr-panel li.ok{color:#ffe08a}.skr-panel li.ok i{background:#e0ae3c;border-color:#e0ae3c;color:#2a1f08}" +
      ".skr-row{display:flex;gap:8px}.skr-row button,.skr-x{flex:1;min-height:38px;border:0;border-radius:10px;background:rgba(255,255,255,.14);color:inherit;font:600 14px system-ui,'Noto Sans TC',sans-serif;cursor:pointer}.skr-note{margin:0 0 8px;color:#ffd59a;font-size:13px}.skr-on .mfs-mm{display:none!important}" +
      ".skr-pick{position:fixed;inset:0;z-index:80;background:rgba(12,18,22,.62);display:flex;align-items:center;justify-content:center;padding:14px}.skr-pick[hidden]{display:none}.skr-box{width:min(860px,100%);max-height:100%;overflow:auto;background:#f8f4ea;color:#2b2a26;border-radius:18px;padding:16px 18px;font:14px/1.45 system-ui,'Noto Sans TC',sans-serif}" +
      ".skr-hd{display:flex;align-items:center;gap:12px;margin-bottom:10px}.skr-hd b{font-size:19px;flex:1}.skr-x{flex:none;padding:0 14px;background:#e6dfcf}.skr-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:10px}.skr-col h4{margin:0 0 6px;font-size:15px;color:var(--c)}.skr-col button{display:block;width:100%;min-height:44px;margin:0 0 6px;padding:6px 8px;border:1.5px solid var(--c);border-radius:10px;background:#fff;color:inherit;font:600 14px/1.3 system-ui,'Noto Sans TC',sans-serif;text-align:left;cursor:pointer}.skr-col button.on{background:var(--c);color:#fff}.skr-col button:disabled{border-color:#d8d2c4;color:#756f63;background:transparent;cursor:default}.skr-col button small{display:block;font-weight:400}" +
      ".skr-life{display:flex;align-items:center;gap:12px;width:100%;min-height:52px;margin-top:4px;padding:8px 14px;border:1.5px solid var(--c);border-radius:10px;background:#fff;color:inherit;font:600 15px system-ui,'Noto Sans TC',sans-serif;text-align:left;cursor:pointer}.skr-life.on{background:var(--c);color:#fff}.skr-life small{font-weight:400}.skr-tabs{display:flex;gap:6px;margin:6px 0 8px}.skr-tabs button{flex:1;min-height:36px;border:0;border-radius:9px;background:rgba(255,255,255,.12);color:inherit;font:600 14px system-ui,'Noto Sans TC',sans-serif;cursor:pointer}.skr-tabs button.on{background:var(--c)}.skr-emo{display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px;margin:8px 0}.skr-emo span{padding:4px 0;border-radius:8px;background:rgba(255,255,255,.08);text-align:center;font-size:13px}.skr-emo span.ok{background:#e0ae3c;color:#2a1f08;font-weight:700}.skr-emo i{font-style:normal;opacity:.7;margin-left:3px;font-size:11px}.skr-all{width:100%;min-height:44px;margin-top:6px;border:0;border-radius:10px;background:#2f3f46;color:#fff;font:600 15px system-ui,'Noto Sans TC',sans-serif;cursor:pointer}@media (max-width:620px){.skr-grid{grid-template-columns:1fr 1fr}}@media (max-height:430px){.skr-box{display:flex;flex-direction:column}.skr-hd{order:0;margin-bottom:6px}.skr-life{order:1;min-height:44px;margin:0 0 8px;flex:none}.skr-grid{order:2}.skr-all{order:3;flex:none}.skr-panel{width:200px;padding:6px 10px 8px;font-size:13px;top:calc(88px + var(--sa-t,0px))}.skr-panel ol{margin:2px 0 4px}.skr-panel>small,.skr-panel li:not(.now){display:none}.skr-panel b{font-size:15px}.skr-panel .skr-tip,.skr-emo{display:none}.skr-tabs{margin:2px 0 4px}}";
    d.head.appendChild(css);
    var pan = d.createElement("div"); pan.className = "skr-panel"; pan.hidden = true; pan.setAttribute("data-mfc-pass", ""); d.body.appendChild(pan);
    var pick = d.createElement("div"); pick.className = "skr-pick"; pick.hidden = true; pick.setAttribute("data-mfc-pass", ""); pick.setAttribute("data-mfc-scroll", ""); d.body.appendChild(pick);
    function drawPick() {
      pick.innerHTML = '<div class="skr-box" role="dialog" aria-label="選擇練習場"><div class="skr-hd"><b>選擇練習場</b><span>練習模式，不計入背包與紀錄</span><button class="skr-x" data-skx>關閉</button></div><div class="skr-grid">' + ELS.slice(0, 5).map(function (e) {
        var h = '<div class="skr-col" style="--c:' + e[2] + '"><h4>' + e[1] + "元素</h4>"; for (var n = 1; n <= 5; n++) { var s = skillOf(e[0], n), r = ROOMS.filter(function (q) { return q.el === e[0] && q.n === n; })[0]; if (s) h += "<button" + (r ? ' data-skr="' + r.id + '"' + (cur === r ? ' class="on"' : "") : " disabled") + ">" + s.label + "<small>" + (r ? r.goal : "製作中") + "</small></button>"; } return h + "</div>";
      }).join("") + '</div><button class="skr-life' + (cur && cur.id === "life" ? " on" : "") + '" style="--c:' + elOf("life")[2] + '" data-skr="life">生活技能<small>釣魚、情緒表達</small></button><button class="skr-all" data-skr="">綜合練習場（全部機關）</button></div>';
    }
    pick.addEventListener("click", function (e) { var b = e.target.closest("button"); if (e.target === pick || (b && b.hasAttribute("data-skx"))) { pick.hidden = true; return; } if (b && b.dataset.skr != null) { pick.hidden = true; o.go(b.dataset.skr); } });
    pan.addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b) return; if (b.dataset.tab) { setTab(+b.dataset.tab); restart(); } else if (b.dataset.k === "face") o.faceCam(); else if (b.dataset.k === "pick") api.pick(); else if (b.dataset.k === "again") { if (cur.reset) cur.reset(o.lab()); restart(); } });
    function steps() { return (tab || cur).steps || []; }
    function setTab(i) { tab = cur.tabs ? cur.tabs[i] : null; if (tab && tab.book) o.book.set(tab.book); }
    function draw() {
      if (!cur) return; var s = tab ? { label: tab.title } : skillOf(cur.el, cur.n), e = elOf(cur.el), key = tab ? tab.key : KEYS[cur.n - 1], touch = o.touch(), h; pan.style.setProperty("--c", e[2]);
      h = cur.tabs ? '<div class="skr-tabs">' + cur.tabs.map(function (t, i) { return '<button data-tab="' + i + '"' + (t === tab ? ' class="on"' : "") + ">" + t.name + "</button>"; }).join("") + "</div>" : "<small>" + e[1] + "元素・第 " + cur.n + " 種</small>";
      h += "<b>" + s.label + (touch || !key ? "" : "（按 " + key + "）") + "</b>" + (S.warn ? '<p class="skr-note">' + S.warn + "</p>" : "");
      if (tab && tab.list) { var L = tab.list(), n = L.filter(function (q) { return S.did[q.id]; }).length; h += "<span>" + (n === L.length ? "九種情緒都練習過了！" : "已練習 " + n + "／" + L.length) + '</span><div class="skr-emo">' + L.map(function (q) { return '<span class="' + (S.did[q.id] ? "ok" : "") + '">' + q.name + (touch ? "" : "<i>" + q.key + "</i>") + "</span>"; }).join("") + "</div>"; }
      else h += "<ol>" + steps().map(function (q, i) { var now = !S.ok[i] && (!i || S.ok[i - 1]); return '<li class="' + (S.ok[i] ? "ok" : now ? "now" : "") + '"><i>' + (S.ok[i] ? "✓" : i + 1) + "</i><span>" + q[0] + "</span></li>"; }).join("") + "</ol>" + (S.end ? '<p class="skr-note">完成！用時 ' + S.t.toFixed(1) + " 秒</p>" : "") + (tab && tab.tip ? '<p class="skr-tip">' + tab.tip + "</p>" : "");
      pan.innerHTML = h + '<div class="skr-row">' + (tab && tab.list ? '<button data-k="face">看表情</button>' : '<button data-k="again">重來</button>') + '<button data-k="pick">換技能</button></div>';
    }
    function restart() { var q = (tab || cur).spawn, K = o.lab().sks; if (K.state !== "IDLE") K.cancel(); o.calm(); Object.keys(K.cdEnd).forEach(function (k) { K.cdEnd[k] = 0; }); K.chgs = {}; var hm = o.lab().mons; if (hm && !hm.dead) { hm.hp = hm.hpMax; hm.hits = []; hm.drawHp(); } if (made && made.reset) made.reset();      /* 重來：冷卻也歸零 */ S = { ok: [], t: 0, end: false, warn: S && S.warn || "", did: S && S.did || {}, nowId: "" }; o.place(q[0], q[1], q[2], tab ? tab.cam : null); draw(); }
    // ---- 場地 ----
    function keep(x) { return !!x.stn && cur.stn.indexOf(x.stn) >= 0; }
    function tex(e) {   // 地板：同心圓石板＋元素色外環
      var c = d.createElement("canvas"), k, i; c.width = c.height = 1024; k = c.getContext("2d"); k.fillStyle = "#" + ("00000" + e[4].toString(16)).slice(-6); k.fillRect(0, 0, 1024, 1024); k.translate(512, 512);
      k.strokeStyle = "rgba(90,74,40,.16)"; k.lineWidth = 3; [130, 250, 370].forEach(function (r, j) { k.beginPath(); k.arc(0, 0, r, 0, 7); k.stroke(); for (i = 0; i < 8 * (j + 1); i++) { var a = i / (8 * (j + 1)) * Math.PI * 2 + j * 0.2; k.beginPath(); k.moveTo(Math.cos(a) * r, Math.sin(a) * r); k.lineTo(Math.cos(a) * (r + 120), Math.sin(a) * (r + 120)); k.stroke(); } });
      k.strokeStyle = e[2]; k.lineWidth = 14; k.beginPath(); k.arc(0, 0, 496, 0, 7); k.stroke(); k.lineWidth = 3; k.beginPath(); k.arc(0, 0, 474, 0, 7); k.stroke(); var t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t;
    }
    function build() {
      var e = elOf(cur.el), g = floor = new T.Group(), R = cur.r + 0.7, m = new T.Mesh(new T.CircleGeometry(R, 72).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: tex(e), roughness: 0.85 })); m.position.y = 0.012; m.receiveShadow = true; g.add(m);
      var rail = new T.MeshStandardMaterial({ color: lin(0xf3ecdc), roughness: 0.6 }), cap = new T.MeshStandardMaterial({ color: new T.Color(e[2]).convertSRGBToLinear(), roughness: 0.4 }), pg = new T.CylinderGeometry(0.13, 0.17, 0.5, 10), cg = new T.SphereGeometry(0.13, 12, 8), N = 28, a, i, p, q, M = new T.Matrix4();      // 外圈矮柱：場地邊界
      p = new T.InstancedMesh(pg, rail, N); q = new T.InstancedMesh(cg, cap, N); made = cur.make ? cur.make(T, (function () { var q = new T.Group(); q.position.set(-cur.c[0], 0, -cur.c[1]); g.add(q); return q; })(), o) : null; if (made && made.obs) made.obs.forEach(function (x) { x.room = 1; o.lists[0].push(x); o.lists[1].push(x); }); if (made && made.dummies) made.dummies.forEach(function (x) { x.room = 1; o.lists[3].push(x); });
      var back = Math.atan2(cur.spawn[1] - cur.c[1], cur.spawn[0] - cur.c[0]); for (i = 0; i < N; i++) { a = i / N * Math.PI * 2; if (Math.cos(a - back) > 0.86) { p.setMatrixAt(i, M.makeScale(0, 0, 0)); q.setMatrixAt(i, M); continue; } /* 出生點背後不立柱，才不會擋到鏡頭 */ p.setMatrixAt(i, M.makeTranslation(Math.cos(a) * R, 0.25, Math.sin(a) * R)); q.setMatrixAt(i, M.makeTranslation(Math.cos(a) * R, 0.58, Math.sin(a) * R)); } p.castShadow = q.castShadow = true; p.frustumCulled = q.frustumCulled = false; g.add(p, q);
      g.position.set(cur.c[0], 0, cur.c[1]); o.scene.add(g);
    }
    function enter(r) {
      cur = r; o.calm(); held = { kids: o.field.children.filter(function (x) { return x !== o.ground && !(x.userData.stn && r.stn.indexOf(x.userData.stn) >= 0); }), lists: o.lists.map(function (a) { var out = a.filter(function (x) { return !keep(x); }), inn = a.filter(keep); a.length = 0; Array.prototype.push.apply(a, inn); return out; }) };
      held.kids.forEach(function (x) { o.field.remove(x); }); var e = elOf(r.el), sc = o.scene, t = o.terrain;
      held.look = { bg: sc.background, fog: sc.fog.color.clone(), col: o.ground.material.color.clone(), vc: o.ground.material.vertexColors }; sc.background = lin(e[4]); sc.background = new T.Color(e[4]); sc.fog.color.set(e[4]); o.ground.material.color.copy(lin(e[3])); o.ground.material.vertexColors = false; o.ground.material.needsUpdate = true;
      if (t && r.stn.indexOf("climb") < 0) { held.ter = { cells: t.cells, ops: t.ops, has: t.has }; t.cells = {}; t.ops = []; t.has = false; t.baseCache = {}; t.rebuild(); }
      var pu = o.lab().sks.pulse; if (pu && r.stn.indexOf("nodes") < 0) { held.drops = pu.drops.splice(0); held.drops.forEach(function (x) { sc.remove(x.mesh); }); }      // 地上散落的採集物也收起來
      o.monsters(r.mon || false); build(); S = { ok: [], t: 0, end: false, did: {}, warn: r.tabs ? "" : o.useChar(r.el) ? "" : "需要換上" + e[1] + "元素導師造型才能施放" }; if (r.reset) r.reset(o.lab()); book0 = book0 || o.book.get(); if (r.tabs) setTab(0); else o.book.set(o.book.bookOf(r.el)); restart(); pan.hidden = false; d.body.classList.add("skr-on"); if (o.onChange) o.onChange(r);
    }
    function leave() {
      if (!cur) return; var h = held, sc = o.scene, t = o.terrain; if (cur.reset) cur.reset(o.lab()); o.calm(); o.lists.forEach(function (a) { for (var i = a.length - 1; i >= 0; i--) if (a[i].room) a.splice(i, 1); }); made = null; tab = null; cur = null; held = null; if (book0) { o.book.set(book0); book0 = 0; } h.kids.forEach(function (x) { o.field.add(x); }); o.lists.forEach(function (a, i) { Array.prototype.push.apply(a, h.lists[i]); });
      sc.background = h.look.bg; sc.fog.color.copy(h.look.fog); o.ground.material.color.copy(h.look.col); o.ground.material.vertexColors = h.look.vc; o.ground.material.needsUpdate = true;
      if (t) t.keepFixed = false;
      if (h.ter) { t.cells = h.ter.cells; t.ops = h.ter.ops; t.has = h.ter.has; t.baseCache = {}; t.rebuild(); }
      if (h.drops) h.drops.forEach(function (x) { sc.add(x.mesh); o.lab().sks.pulse.drops.push(x); });
      sc.remove(floor); floor.traverse(function (m) { if (m.geometry) m.geometry.dispose(); if (m.material) { if (m.material.map) m.material.map.dispose(); m.material.dispose(); } }); floor = null; o.monsters(true); pan.hidden = true; d.body.classList.remove("skr-on"); if (o.onChange) o.onChange(null);
    }
    w.addEventListener("pagehide", function () { if (book0) o.book.set(book0); });      // 直接關掉練習場：也換回玩家原本的技能書
    api = { ROOMS: ROOMS, cur: function () { return cur; }, state: function () { return S; }, pick: function () { drawPick(); pick.hidden = false; }, leave: leave,
      set: function (id) { var r = ROOMS.filter(function (q) { return q.id === id; })[0] || null; if (r === cur) { if (r) restart(); return; } leave(); if (r) enter(r); },
      unsafe: function (p) { return !!(made && made.unsafe && made.unsafe(p)); }, dps: function () { return made && made.dps || 0; },      // 場地自己的危險地形
      mates: function () { return made && made.mates || []; }, respawn: function () { var q = (tab || cur).spawn; o.place(q[0], q[1], q[2], tab ? tab.cam : null); },
      on: function (stn) { return !cur || cur.stn.indexOf(stn) >= 0; },
      update: function (dt, P) {
        if (!cur) return; var x = P.x - cur.c[0], z = P.z - cur.c[1], q = Math.hypot(x, z), L = o.lab(), ch = false; if (q > cur.r && !L.sks.sky) { P.x = cur.c[0] + x / q * cur.r; P.z = cur.c[1] + z / q * cur.r; }      // 不會走出場地
        if (made && made.update) made.update(dt, S, P); if (tab && tab.list) { var id = tab.now(L); S.nowId = id; if (id && !S.did[id]) { S.did[id] = 1; draw(); } return; }
        if (S.end) return; if (S.ok.some(Boolean)) S.t += dt; steps().forEach(function (st, i) { if (!S.ok[i] && (!i || S.ok[i - 1] || cur.any) && st[1](L, made, S)) { S.ok[i] = true; ch = true; } }); if ((tab || cur).done(L, made, S)) { S.end = true; ch = true; steps().forEach(function (st, i) { S.ok[i] = true; }); } if (ch) draw();
      }, redraw: function (el) { if (cur) { S.warn = el === cur.el ? "" : S.warn; draw(); } } };
    return api;
  };
  /** 其他檔案登記練習場（例：SkillRooms-light.js） */
  RM.add = function (r) { ROOMS.push(r); };
})(window);
