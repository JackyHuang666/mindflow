/* ============================================================================
 * gameBridge.js — UI 殼層 → 練習場、3D 學院（電腦版）：LoL 操作介面取代舊的電腦操作介面
 *   練習場：在 character/lab.html 的 lab.js 之後載入，透過既有的 window.__lab 取得 player／input／cam／camera／sks／mons
 *   3D 學院：在 world/index.html 的 world.js 之後載入，透過 window.__world（player／input／cam／camera）
 *            與 window.__mfSkills（sks）取得；不修改遊戲邏輯。
 *
 *   電腦版（非觸控介面）時啟用；手機（觸控介面）沿用原本的技能鈕與搖桿（保留拖曳瞄準），
 *   只依技能欄編號改排成激鬥峽谷的弧形（html.mfs-lolm，見 gameBridge.css）。
 *   按鍵：先在 window 的 capture 階段攔下 LoL 鍵，換成遊戲原本的技能欄按鍵再送出：
 *     Q → 技能欄 1（KeyF）  W → 技能欄 2（Digit5）  E → 技能欄 3（KeyG）  G → 抓取／進入（KeyE）
 *     R A S D → 技能欄 4～7（Digit1～4）  F → 技能欄 8（KeyR）  Space → 跳躍
 *     C 技能書（短按下一本、長按跳出選單）  Y 鏡頭鎖定（跟在角色背後）  Tab 導師檢視  H 純淨模式  Esc 返回探索
 *     方向鍵、Shift 衝刺、數字鍵照舊；WASD 不再移動（W／A／D 是技能）
 *   右鍵點地面＝走過去（拖曳仍是轉鏡頭；大地藍圖、巨岩搬運進行中右鍵＝取消／放下）
 *   技能選擇／瞄準中：畫面下方出現「✖ 取消技能」，Esc 也能取消（不會關閉練習場）
 *   技能名稱、冷卻、能不能用：每 0.1 秒從遊戲的技能按鈕同步（和舊的下方技能列同一個來源）
 * ========================================================================== */
(function (w) {
  "use strict";
  var d = w.document, U = w.MFUI;
  if (!U || !U.mountGameHUD) return;
  var GAME_KEY = { Q: "KeyF", W: "Digit5", E: "KeyG", R: "Digit1", A: "Digit2", S: "Digit3", D: "Digit4", F: "KeyR", G: "KeyE" };   // HUD 鍵 → 遊戲原本的按鍵（W＝技能欄 2、G＝抓取／進入）
  var KEY_SLOT = { Q: 1, W: 2, E: 3, R: 4, A: 5, S: 6, D: 7, F: 8 };
  var MY_KEYS = { KeyQ: "Q", KeyW: "W", KeyE: "E", KeyR: "R", KeyA: "A", KeyS: "S", KeyD: "D", KeyF: "F", KeyG: "G" };
  var ELS = ["earth", "water", "fire", "wind", "light"];

  function start(tries) {
    var L = w.__lab || w.__world, WORLD = !w.__lab && !!w.__world;
    if (!L || !L.input || !L.player || !L.cam) { if ((tries || 0) < 150) w.setTimeout(function () { start((tries || 0) + 1); }, 200); return; }
    var NS = w.MFChar, input = L.input, player = L.player, cam = L.cam, camera = L.camera, THREE = L.THREE || w.THREE, mons = L.mons;
    var sks = L.sks || null;
    function skx() { return sks || (sks = w.__mfSkills && w.__mfSkills.sks) || null; }   // 3D 學院的技能系統比較晚建立
    var canvas = d.getElementById("cv") || (L.renderer && L.renderer.domElement);
    var html = d.documentElement;
    html.classList.add(WORLD ? "mfs-world" : "mfs-lab");

    // 小地圖：練習場＝場地範圍 ±45 m、畫怪獸；3D 學院沿用原本的地圖（右上），不顯示這個
    U.MOCK.MAP = { bounds: { x0: -45, x1: 45, z0: -45, z1: 45 }, areas: [], lightRoads: [], spawn: { x: 0, z: 0 }, name: WORLD ? "3D 學院" : "練習場" };
    var store = U.createStore(U.initialState());
    store.set({ layout: "desktop", inputMode: "pointer", mentor: mentorIdx() });
    var lol = U.createLoLInput({ store: store, canvas: null, onCommand: onCmd });   // 不 attach：按鍵由下方的 capture 監聽轉送
    var hud = U.mountGameHUD(d.body, { store: store, input: lol, extern: true, onRelease: function (k) { if (GAME_KEY[k]) synth(GAME_KEY[k], "keyup"); } });
    hud.root.classList.add("mfs-ingame", WORLD ? "mfs-inworld" : "mfs-inlab");
    w.__mfsHud = { store: store, hud: hud, lol: lol };          // 給自動化測試使用（同 window.__lab）

    function active() { return !input.touchUI; }
    // 技能設定（鍵盤視窗）與技能提示文字改顯示 LoL 的按鍵
    var OLD2LOL = {}; Object.keys(GAME_KEY).forEach(function (k) { if (!OLD2LOL[GAME_KEY[k]]) OLD2LOL[GAME_KEY[k]] = k; });
    NS.KeyLayout = {
      active: function () { return active(); },
      slots: { 1: "KeyQ", 2: "KeyW", 3: "KeyE", 4: "KeyR", 5: "KeyA", 6: "KeyS", 7: "KeyD", 8: "KeyF" },
      fixed: { KeyG: "抓取／進入", Space: "跳躍", KeyC: "技能書", KeyX: "慶祝", KeyY: "鏡頭鎖定", KeyH: "純淨模式", KeyB: "回世界樹", ShiftLeft: "跑步",
        Digit1: "停用", Digit2: "停用", Digit3: "停用", Digit4: "停用", Digit5: "停用", ArrowUp: "前進", ArrowDown: "後退", ArrowLeft: "左移", ArrowRight: "右移" },
      icons: { KeyG: "✋", KeyC: "📖", KeyX: "🎉", KeyY: "🎥", KeyH: "🍃", KeyB: "🌳", Digit1: "·", Digit2: "·", Digit3: "·", Digit4: "·", Digit5: "·" },
      tip: "LoL 操作介面：Q W E R＝技能欄 1～4、A S D F＝技能欄 5～8（和手機右下角的 1～8 號鈕相同），G＝抓取／進入（不佔技能欄），C 切換技能書（長按跳出選單），右鍵或方向鍵移動。<br>" +
        "在下方「技能設定」先選技能書，再選每一欄要放的技能。其他空白鍵（6～0、T、U…）也能另外放技能，只在電腦上使用。灰色是固定操作。",
      label: function (code) { return OLD2LOL[code] || String(code || "").replace(/^Key|^Digit/, ""); }
    };
    function syncActive() {
      var on = active();
      html.classList.toggle("mfs-lol", on);
      html.classList.toggle("mfs-lolm", !on);                   // 手機：沿用原本的技能鈕與搖桿（保留拖曳瞄準），外觀與位置改成展示頁的激鬥峽谷版（gameBridge.css）
      hud.root.classList.toggle("mfs-touchgame", !on);         // 手機：LoL 介面只顯示小地圖、頭像、生命值（按鈕用遊戲原本的）
      store.set({ layout: on ? "desktop" : "mobile", inputMode: on ? "pointer" : "touch" });
      if (input.joystick) input.joystick.fixed = !on;          // 手機：搖桿固定在左下，移動範圍固定（不跟著手指跑）
      if (!on) store.set({ moveTo: null, camLock: false });
    }
    input.on("ui", syncActive); syncActive();

    // 手機直式不提供移動、技能操作（2026-12-20）：統一用橫式；直式只顯示「請把手機橫放」
    var rot = d.createElement("div"); rot.className = "mfs-portlock"; rot.innerHTML = "<b>📱↻</b>請把手機橫放<small>移動與技能施放只在橫式畫面操作</small>"; d.body.appendChild(rot);
    function syncPort() {
      var p = !active() && w.innerHeight > w.innerWidth;
      if (p === html.classList.contains("mfs-port")) return;
      html.classList.toggle("mfs-port", p);
      if (input.joystick) { input.joystick.enabled = !p; if (p && input.joystick.value.active) input.joystick._end(true); }
      if (p && sks && sks.cancel) try { sks.cancel(); } catch (e) {}
    }
    w.addEventListener("resize", syncPort); w.addEventListener("orientationchange", function () { setTimeout(syncPort, 250); });
    input.on("ui", syncPort); syncPort();

    function mentorIdx() {
      var ce = NS.SkillBook && NS.SkillBook.castEl && NS.SkillBook.castEl(); if (ce) return Math.max(0, ELS.indexOf(ce));   // 不分屬性的套裝：跟著目前的元素技能書
      var id = ""; if (!WORLD) try { id = w.localStorage.getItem("mf-lab-char") || ""; } catch (e) {}
      if (!id) { var m = /[?&]char=([a-z-]+)/.exec(w.location.search); id = m ? m[1] : ""; }
      var i = ELS.indexOf(id.split("-")[0]); return i < 0 ? 0 : i;
    }
    player.on("character", function () { w.setTimeout(function () { store.set({ mentor: mentorIdx() }); }, 50); });

    /* ---------- 技能書：HUD（C 短按／長按選單）⇄ 遊戲的 SkillBook ---------- */
    if (NS.SkillBook) {
      store.set({ book: NS.SkillBook.get() });
      store.subscribe(function (s, prev) {
        if (s.book !== prev.book && s.book !== NS.SkillBook.get()) {
          if (NS.SkillBook.locked(s.book)) { toast("🔒 " + NS.SkillBook.lockText(s.book)); return; }   // 其他元素的書：下面的同步會換回原本那一本
          NS.SkillBook.set(s.book); toast("📖 " + (U.bookNames()[s.book - 1] || ""));
        }
      });
      w.setInterval(function () { var n = NS.SkillBook.get(); if (n !== store.get().book) store.set({ book: n }); var mi = mentorIdx(); if (mi !== store.get().mentor) store.set({ mentor: mi }); }, 300);   // 右上 📖 鈕切換時同步
    }

    /* ---------- 送出遊戲原本的按鍵 ---------- */
    var downs = {};   // 已送出 keydown 的遊戲按鍵：只對它們送 keyup
    function synth(code, type) {
      if (type === "keydown") downs[code] = 1; else { if (!downs[code]) return; delete downs[code]; }
      var ev = new KeyboardEvent(type, { code: code, key: code === "Space" ? " " : code.replace(/^(Key|Digit)/, "").toLowerCase(), bubbles: true, cancelable: true });
      ev.__mfs = 1; (d.body || d.documentElement).dispatchEvent(ev);
    }
    function typing(e) { var t = e.target; return t && (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable); }
    function cmdOf(e) {
      if (MY_KEYS[e.code]) return { type: "skill", key: MY_KEYS[e.code] };
      switch (e.code) {
        case "Space": return { type: "jump" };
        case "KeyY": return { type: "camera" };
        case "KeyC": return { type: "bookKey" };
        case "Tab": return { type: "mentor" };
        case "KeyH": return { type: "zen" };
        case "KeyB": return { type: "aux", key: "B" };
        case "Escape":
          if (store.get().bookMenu) return { type: "back" };                               // 先關技能書選單
          if (skillActive()) return { type: "cancelSkill" };                              // 技能選擇／瞄準中：Esc＝取消技能
          return store.get().ui !== U.UI_STATE.EXPLORE ? { type: "back" } : null;   // 探索中按 Esc：照舊關閉練習場
      }
      return null;
    }
    w.addEventListener("keydown", function (e) {
      if (e.__mfs || !active() || !input.enabled || typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;   // 技能鍵盤設定視窗開著（input.enabled=false）時不攔
      if (/^Digit[1-5]$/.test(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); return; }   // 舊的技能欄數字鍵停用（改用 W R A S D），6～0 照舊可自訂
      var c = cmdOf(e); if (!c) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.repeat) return;
      if (c.type === "skill" && c.key === "G") { if (U.STATE_CONFIG[store.get().ui].skills) synth("KeyE", "keydown"); return; }   // 抓取／進入
      if (c.type === "bookKey") lol.bookKey(true); else lol.exec(c, "key");
    }, true);
    w.addEventListener("keyup", function (e) {
      if (e.__mfs || !active()) return;
      var k = MY_KEYS[e.code];
      if (k) { e.preventDefault(); e.stopImmediatePropagation(); synth(GAME_KEY[k], "keyup"); return; }
      if (e.code === "Space") { e.preventDefault(); e.stopImmediatePropagation(); synth("Space", "keyup"); return; }
      if (e.code === "KeyC") { e.preventDefault(); e.stopImmediatePropagation(); lol.bookKey(false); return; }
      if (cmdOf(e)) { e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);

    function onCmd(c) {
      if (c.blocked) return;
      if (c.type === "skill") { synth(GAME_KEY[c.key], "keydown"); if (c.src === "click") { /* 放開由 onRelease 送 keyup */ } }
      else if (c.type === "jump") synth("Space", "keydown");

      else if (c.type === "aux") toast(WORLD ? "🌳 回到世界樹：之後開放" : "🌳 練習場沒有世界樹");
      else if (c.type === "cancelSkill") cancelSkill();
    }
    function toast(t) { var el = d.getElementById(WORLD ? "wToast" : "toast"); if (!el) return; el.textContent = t; el.classList.add("on"); w.clearTimeout(toast.t); toast.t = w.setTimeout(function () { el.classList.remove("on"); }, 1800); }

    /* ---------- 同步技能格、生命值、位置（每 0.1 秒） ---------- */
    var list = (w.MFCHAR_SKILLS && w.MFCHAR_SKILLS.skills) || [];
    function iconOf(name) { var k = list.filter(function (x) { return x.label === name || x.short === name; })[0]; return k && k.icon ? k.icon : name === "抓取" || /抓取|放下|進入/.test(name) ? "✋" : (name || "").slice(0, 1); }
    function findBtn(p) {
      var B = input.actions && input.actions.buttons; if (!B) return null; var ids = Object.keys(B);
      for (var i = 0; i < ids.length; i++) { var b = B[ids[i]]; if (b.num === String(p) && b.el.style.display !== "none") return b; }
      return null;
    }
    // 手機：把技能欄編號標在原本的按鈕上，CSS 依編號排位置（換技能書、換導師時跟著更新）
    function tagButtons() {
      var B = input.actions && input.actions.buttons, ch = false; if (!B) return;
      Object.keys(B).forEach(function (k) {
        var b = B[k], v = b.num != null ? String(b.num) : "";
        if ((b.el.dataset.mfsSlot || "") !== v) { ch = true; if (v) b.el.dataset.mfsSlot = v; else delete b.el.dataset.mfsSlot; }
        var ic = b.el.querySelector(".mfc-btn-ic"), lb = b.el.querySelector(".mfc-btn-lb");   // 圖示（取代編號＋文字）
        var icon = k === "jump" ? "⤒" : iconOf(lb ? lb.textContent : "");
        if (ic && ic.dataset.mfsIcon !== icon) ic.dataset.mfsIcon = icon;
      });
      if (ch && input.settings) input.settings.apply();        // 編號變了：玩家自訂的位置跟著技能欄走
    }
    w.setInterval(syncSlots, 100);
    w.addEventListener("mfc-teleport", function () { store.set({ moveTo: null }); });      // 天穹聖眼：傳送前取消滑鼠點地移動
    // 萬象歸光：冷卻被縮短時，技能列逐幀同步遮罩，並讓受影響的格子閃一下
    w.addEventListener("mfc-cdcut", function () {
      if (!active()) return; var end = w.performance.now() + 550;
      Object.keys(KEY_SLOT).forEach(function (k) { var b = findBtn(KEY_SLOT[k]); if (b && b.el.classList.contains("cdcut") && hud.pulse) hud.pulse(k); });
      (function run() { syncSlots(); if (w.performance.now() < end) w.requestAnimationFrame(run); })();
    });
    function syncSlots() {
      if (!active()) { tagButtons(); syncPos(); return; }
      Object.keys(KEY_SLOT).forEach(function (k) {
        var b = findBtn(KEY_SLOT[k]), lb = b && b.el.querySelector(".mfc-btn-lb"), name = lb ? lb.textContent : "";
        var cd = !!(b && b.el.classList.contains("cd")), t = cd && b.el.querySelector(".mfc-btn-cd");
        hud.setSlot(k, { name: name, icon: iconOf(name), img: b && b.el.dataset.emo || "", empty: !name, off: !!(b && b.el.classList.contains("unavail")),
          cd: cd, deg: cd ? b.el.style.getPropertyValue("--cd") || "0deg" : "0deg", text: t ? t.textContent : "", chg: b && b.el.querySelector(".sk-chgs") ? b.el.dataset.chg : null });
      });
      syncPos();
    }
    function syncPos() {
      var C = player.controller, s = store.get(), patch = {};
      if (Math.abs(s.player.x - C.pos.x) > 0.05 || Math.abs(s.player.z - C.pos.z) > 0.05) patch.player = { x: C.pos.x, z: C.pos.z };
      var H = playerHp(); if (s.energy !== H.hp || s.energyMax !== H.max) { patch.energy = H.hp; patch.energyMax = H.max; }
      if (Object.keys(patch).length) store.set(patch);
    }
    // 開心（預設情緒）：慶祝，不佔技能欄；技能列最右邊的貼圖，按鍵 X
    var HP = w.MFCHAR_BOOKS && w.MFCHAR_BOOKS.happy, axEl = hud.root.querySelector(".mfs-aux");
    if (HP && axEl) {
      var jb = d.createElement("button"); jb.type = "button"; jb.className = "mfs-auto mfs-happy"; jb.setAttribute("aria-label", "慶祝（開心）"); jb.title = "慶祝（開心）";
      jb.innerHTML = '<img src="' + HP.icon + '" alt=""><em class="mfs-key">X</em>'; axEl.appendChild(jb);
      jb.addEventListener("click", function () { jb.blur(); input.push("celebrate", "click"); });
    }
    hud.root.classList.add("mfs-hp");
    /* ---------- 玩家生命值：練習場讀怪獸系統；3D 學院還沒有會扣血的東西，固定顯示滿血（基礎生命 300） ---------- */
    function playerHp() { var mons = L.mons; return mons ? { hp: Math.max(0, Math.round(mons.hp)), max: mons.hpMax } : { hp: 300, max: 300 }; }
    // 3D 學院：上方血條列＋頭頂名牌（partyHUD.js，多人連線的前置）；練習場：頭頂血條
    if (WORLD && U.mountPartyHUD) {
      var ph = w.__mfParty = U.mountPartyHUD({ THREE: THREE, camera: camera, player: player, store: store, hud: hud, name: myName(), card: myCard(), playerHp: playerHp });
      if (/[?&]mptest=1(&|$)/.test(w.location.search)) (function wait() { if (!L.ready || L.intro) { w.setTimeout(wait, 300); return; } U.startPartyDemo({ THREE: THREE, scene: L.scene, player: player, ph: ph, groundAt: function (x, z, y) { return player.controller.groundAt(x, z, y); } }); })();
    } else {
      if (U.mountPartyHUD) U.mountPartyHUD({ THREE: THREE, camera: camera, player: player, store: store, hud: hud, name: myName(), card: myCard(), playerHp: playerHp, tags: false });
      hpBar();
    }
    function myCard() { try { var b = w.parent !== w && w.parent.MFAppBridge; return (b && b.playerCard && b.playerCard()) || {}; } catch (e) { return {}; } }   // 等級、頭像
    function myName() {   // 遊戲暱稱：由主畫面提供（同網站的上一層視窗）；直接開啟這一頁時顯示「玩家」
      try { var b = w.parent !== w && w.parent.MFAppBridge; return (b && b.playerName && b.playerName()) || "玩家"; } catch (e) { return "玩家"; }
    }
    function hpBar() {   // 練習場角色頭上的血條：每幀跟著角色頭頂
    var hb = d.createElement("div"); hb.className = "mfs-hpbar"; hb.innerHTML = "<i><u></u><b></b></i><span></span>"; hb.hidden = true; d.body.appendChild(hb);
    var hbLag = hb.querySelector("u"), hbFill = hb.querySelector("b"), hbTxt = hb.querySelector("span"), hbKey = "", hbV = new THREE.Vector3();
    (function hpLoop() {
      w.requestAnimationFrame(hpLoop);
      var o = player.object, on = !!o && o.visible !== false;
      if (on) {
        o.getWorldPosition(hbV); hbV.y += 1.12; hbV.project(camera);
        on = hbV.z > -1 && hbV.z < 1 && Math.abs(hbV.x) < 1.05 && Math.abs(hbV.y) < 1.05;
      }
      if (hb.hidden === on) hb.hidden = !on;
      if (!on) return;
      var H = playerHp(), key = H.hp + "/" + H.max, k = H.max ? H.hp / H.max : 0;
      if (key !== hbKey) { hbKey = key; hbFill.style.width = hbLag.style.width = (k * 100).toFixed(1) + "%"; hbTxt.textContent = H.hp + " / " + H.max; hb.classList.toggle("low", k <= 0.3); }
      hb.style.transform = "translate(" + ((hbV.x * 0.5 + 0.5) * w.innerWidth).toFixed(1) + "px," + ((-hbV.y * 0.5 + 0.5) * w.innerHeight).toFixed(1) + "px) translate(-50%,-100%)";
    })();
    }
    // 有順風傳音信標時，小地圖持續重畫（平常只在狀態改變時重畫）
    var bcN = 0; w.setInterval(function () { var n = (w.MFChar && w.MFChar.WindBeacon && w.MFChar.WindBeacon.live.length) || 0; if (n || bcN) hud.minimap.redraw(); bcN = n; }, 100);
    // 小地圖：怪獸紅點、面向
    hud.minimap.addLayer(function (g, toMM) {
      var mons = L.mons; if (mons && mons.targets) mons.targets().forEach(function (m) {
        if (m.down) return; var q = toMM(m.x, m.z); g.fillStyle = "#ff5a5a"; g.beginPath(); g.arc(q[0], q[1], 3.2, 0, Math.PI * 2); g.fill();
      });
      ((w.MFChar && w.MFChar.WindBeacon && w.MFChar.WindBeacon.live) || []).forEach(function (b) {      // 順風傳音的信標
        var q = toMM(b.x, b.z), k = (w.performance.now() / 1400) % 1; g.strokeStyle = "rgba(110,255,215," + (1 - k).toFixed(2) + ")"; g.lineWidth = 2; g.beginPath(); g.arc(q[0], q[1], 4 + k * 12, 0, Math.PI * 2); g.stroke(); g.fillStyle = "#3df0bd"; g.strokeStyle = "#fff"; g.lineWidth = 1.5; g.beginPath(); g.arc(q[0], q[1], 4.5, 0, Math.PI * 2); g.fill(); g.stroke();
      });
      var C = player.controller, p = toMM(C.pos.x, C.pos.z), fy = C.yaw;
      g.strokeStyle = "#fff"; g.lineWidth = 2; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[0] + Math.sin(fy) * 10, p[1] + Math.cos(fy) * 10); g.stroke();
    });

    /* ---------- 取消技能：✖ 按鈕、Esc、右鍵（巨岩搬運選擇中、大地藍圖、舉著物體） ---------- */
    function skillActive() { var sks = skx(); return !!(sks && ((sks.lSel && sks.state === "CHARGING") || (sks.lMode && sks.lMode()) || (sks.tMode && sks.tMode()))); }
    function cancelSkill() { if (!skillActive()) return; var sks = skx(); sks.cancel(sks.lMode && sks.lMode() ? "放下了" : "已取消"); downs = {}; }
    var cx = d.createElement("button"); cx.type = "button"; cx.className = "mfs-skcancel"; cx.hidden = true; cx.innerHTML = "✖ 取消技能<small>Esc／右鍵</small>";
    cx.addEventListener("pointerdown", function (e) { e.preventDefault(); e.stopPropagation(); cancelSkill(); });
    d.body.appendChild(cx);
    w.setInterval(function () { cx.hidden = !(active() && skillActive()); }, 100);

    /* ---------- 右鍵點地面移動 ---------- */
    var ray = THREE ? new THREE.Raycaster() : null, ndc = THREE ? new THREE.Vector2() : null;
    function busySkill() { return skillActive(); }   // 右鍵有其他用途的時候（大地藍圖、巨岩搬運）不移動；施法中仍可右鍵移動
    function groundPt(cx, cy) {
      if (!ray || !camera || !canvas) return null;
      var r = canvas.getBoundingClientRect(); ndc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      var C = player.controller, pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -C.pos.y), hit = new THREE.Vector3();
      return ray.ray.intersectPlane(pl, hit) ? { x: hit.x, z: hit.z } : null;
    }
    if (canvas) {
      canvas.addEventListener("pointerdown", function (e) {
        if (e.button !== 2 || e.pointerType !== "mouse" || !active()) return;
        var sk0 = skx(); if (sk0 && sk0.lSel && sk0.state === "CHARGING") { e.preventDefault(); e.stopPropagation(); cancelSkill(); return; }   // 巨岩搬運選擇中：右鍵＝取消（舉著時由技能系統自己處理＝放下）
        if (busySkill() || !U.STATE_CONFIG[store.get().ui].rightClickMove) return;
        var p = groundPt(e.clientX, e.clientY); if (!p) return;
        store.set({ moveTo: p }); prog = { d: 1e9, t: 0 };             // 按下就走（原本等放開才走，會慢 0.1～0.2 秒）
      }, true);
      canvas.addEventListener("contextmenu", function (e) { if (active()) e.preventDefault(); });
    }
    // 移動：把「走向目標」換成搖桿值（依鏡頭方向），交給原本的角色控制器
    var prog = { d: 1e9, t: 0 }, sample0 = input.sample;
    input.sample = function (dt) {
      var s = sample0.apply(input, arguments), t = store.get().moveTo;
      if (!t || !active()) return s;
      if (s.mag > 0.05) { store.set({ moveTo: null }); return s; }   // 方向鍵／搖桿優先
      var C = player.controller, dx = t.x - C.pos.x, dz = t.z - C.pos.z, Lh = Math.hypot(dx, dz);
      if (Lh < 0.35) { store.set({ moveTo: null }); return s; }
      prog.t += dt || 0.016; if (Lh < prog.d - 0.2) { prog.d = Lh; prog.t = 0; } else if (prog.t > 1.5) { store.set({ moveTo: null }); return s; }   // 卡住 1.5 秒就停
      dx /= Lh; dz /= Lh;
      var cy = cam.yaw, fx = -Math.sin(cy), fz = -Math.cos(cy), rx = -fz, rz = fx;
      s.moveX = dx * rx + dz * rz; s.moveY = dx * fx + dz * fz; s.mag = 1; s.clickMove = true;   // clickMove：點地移動時鏡頭不自動轉到背後
      return s;
    };
    // 目的地標記（畫面上的綠色圓圈）
    var mk = d.createElement("div"); mk.className = "mfs-moveto"; mk.hidden = true; d.body.appendChild(mk);
    var v3 = THREE ? new THREE.Vector3() : null, lastT = 0;
    (function loop(now) {
      w.requestAnimationFrame(loop);
      var dt = Math.min(0.05, (now - (lastT || now)) / 1000); lastT = now;
      var s = store.get(), C = player.controller;
      if (s.camLock && !cam.v25 && active() && NS.math) cam.yaw = NS.math.dampAngle(cam.yaw, C.yaw + Math.PI, 4, dt);   // Y：鏡頭跟在角色背後
      if (s.moveTo && v3 && camera && canvas) {
        v3.set(s.moveTo.x, C.pos.y, s.moveTo.z).project(camera);
        var r = canvas.getBoundingClientRect();
        mk.hidden = v3.z > 1; mk.style.transform = "translate(" + (r.left + (v3.x + 1) / 2 * r.width) + "px," + (r.top + (1 - v3.y) / 2 * r.height) + "px)";
      } else mk.hidden = true;
      html.classList.toggle("mfs-zen", s.ui === U.UI_STATE.ZEN_MODE && active());
    })(0);
  }
  if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", function () { start(0); }); else start(0);
})(window);
