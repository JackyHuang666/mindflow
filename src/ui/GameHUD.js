/* ============================================================================
 * GameHUD.js — UI 殼層：LoL 風格 HUD（原生 JS，不用 React）
 *   var hud = MFUI.mountGameHUD(document.body, { store, input, onSys, onMinimap })
 *
 *   桌機（參考 LoL）：底部正中央精簡技能列（頭像＋Q W E R＋A S D F＝技能欄 1～8＋能量條）、技能書選單（C 長按）、
 *                     左上角方形半透明小地圖、右上角系統圖示（導師／換裝／設定／純淨模式）
 *   手機橫式（參考激鬥峽谷）：左下搖桿、右下弧形技能鈕（角落大鈕＝Q 技能欄 1）、
 *                     左上頭像＋能量條、小地圖、右上系統圖示
 *   版面切換、安全邊距、毛玻璃降級：uiAdaptation.js／uiAdaptation.css
 *   外層 .mfs-root 是 pointer-events:none；只有按鈕、搖桿、小地圖可以點（.mfs-auto）。
 *   所有元素用 mfs- 前綴，不碰既有的 class／id。
 * ========================================================================== */
(function (w) {
  "use strict";
  var MFUI = w.MFUI = w.MFUI || {}, d = w.document;

  function el(tag, cls, html) { var e = d.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function isTouch() { try { return w.matchMedia("(pointer: coarse)").matches; } catch (e) { return false; } }

  function mountGameHUD(parent, o) {
    var store = o.store, input = o.input, M = MFUI.MOCK, CFG = MFUI.STATE_CONFIG;
    var root = el("div", "mfs-root"); root.setAttribute("data-mfs", "");
    parent.appendChild(root);

    /* ---------- 右上角：系統圖示 ---------- */
    var sys = el("div", "mfs-sys");
    M.SYS.forEach(function (s) {
      var b = el("button", "mfs-auto mfs-sysbtn", '<span aria-hidden="true">' + s.icon + "</span>");
      b.type = "button"; b.title = s.name; b.setAttribute("aria-label", s.name); b.dataset.sys = s.id; sys.appendChild(b);
    });
    var zenBack = el("button", "mfs-auto mfs-zenback", "🍃 <b>H</b>"); zenBack.type = "button"; zenBack.title = "離開純淨模式（H）";
    root.appendChild(sys); root.appendChild(zenBack);
    sys.addEventListener("click", function (e) {
      var b = e.target.closest("[data-sys]"); if (!b) return;
      if (b.dataset.sys === "mentor") input.exec({ type: "mentor" }, "click");
      else if (b.dataset.sys === "zen") input.exec({ type: "zen" }, "click");
      else if (b.dataset.sys === "warp") input.exec({ type: "aux", key: "B" }, "click");
      else if (o.onSys) o.onSys(b.dataset.sys);
    });
    zenBack.onclick = function () { input.exec({ type: "zen" }, "click"); };

    /* ---------- 底部：技能列（桌機）／左上頭像＋右下弧形技能（手機共用同一批按鈕） ---------- */
    var bar = el("div", "mfs-bar");
    var av = el("button", "mfs-auto mfs-av"); av.type = "button"; av.title = "導師檢視（C）";
    av.onclick = function () { input.exec({ type: "mentor" }, "click"); };
    var en = el("div", "mfs-en", '<i></i><b></b>');
    var who = el("div", "mfs-who"); who.appendChild(av); who.appendChild(en);
    var skills = el("div", "mfs-skills"), aux = el("div", "mfs-aux");
    var btns = {};
    function mkBtn(key, big) {
      var b = el("button", "mfs-auto mfs-sk" + (big ? " mfs-sk-big" : ""), '<span class="mfs-ic"></span><em class="mfs-key">' + key + '</em><i class="mfs-cd"></i><b class="mfs-cdn"></b><span class="mfs-tip"></span>');
      b.type = "button"; b.dataset.key = key; btns[key] = b; return b;
    }
    // 8 顆技能鈕＝技能欄 1～8：Q W E R（技能欄 1～4）＋ A S D F（技能欄 5～8）
    M.SKILL_KEYS.forEach(function (k, i) { (i < 4 ? skills : aux).appendChild(mkBtn(k, k === "Q")); });
    var camBtn = el("button", "mfs-auto mfs-cam", "⦿"); camBtn.type = "button"; camBtn.title = "鏡頭置中鎖定（Y）"; camBtn.setAttribute("aria-label", "鏡頭置中鎖定");
    camBtn.onclick = function () { input.exec({ type: "camera" }, "touch"); };
    var jumpBtn = el("button", "mfs-auto mfs-jump", "⤒"); jumpBtn.type = "button"; jumpBtn.title = "跳躍（Space）"; jumpBtn.setAttribute("aria-label", "跳躍");
    jumpBtn.addEventListener("pointerdown", function (e) { e.preventDefault(); input.exec({ type: "jump" }, "touch"); });
    bar.appendChild(who); bar.appendChild(skills); bar.appendChild(aux); bar.appendChild(camBtn); bar.appendChild(jumpBtn);
    root.appendChild(bar);
    function press(key) { input.exec({ type: "skill", key: key }, root.dataset.layout === "mobile" ? "touch" : "click"); }
    var held = null;   // 正按著的技能鈕：放開時不論滑鼠／手指在哪裡都要送「放開」（例如按住巨岩搬運、移到石頭上才放開）
    bar.addEventListener("pointerdown", function (e) {
      var b = e.target.closest(".mfs-sk"); if (!b) return; e.preventDefault();
      if (held) releaseHeld();
      b.classList.add("mfs-down"); held = { key: b.dataset.key, id: e.pointerId }; press(b.dataset.key);
    });
    function releaseHeld() { var h = held; held = null; if (!h) return; btns[h.key].classList.remove("mfs-down"); if (o.onRelease) o.onRelease(h.key); }
    function onUpAny(e) { if (held && (e.pointerId === held.id || e.type === "blur")) releaseHeld(); }
    w.addEventListener("pointerup", onUpAny, true); w.addEventListener("pointercancel", onUpAny, true); w.addEventListener("blur", onUpAny);

    /* ---------- 手機：左下搖桿 ---------- */
    var joy = el("div", "mfs-auto mfs-joy", "<i></i>"), knob = joy.firstChild, jid = null, jc = null;
    root.appendChild(joy);
    joy.addEventListener("pointerdown", function (e) {
      jid = e.pointerId; var r = joy.getBoundingClientRect(); jc = { x: r.left + r.width / 2, y: r.top + r.height / 2, R: r.width / 2 };
      try { joy.setPointerCapture(jid); } catch (x) {} moveJoy(e);
    });
    joy.addEventListener("pointermove", function (e) { if (e.pointerId === jid) moveJoy(e); });
    function endJoy(e) { if (e.pointerId !== jid) return; jid = null; knob.style.transform = ""; input.exec({ type: "joystick", x: 0, y: 0 }, "touch"); }
    joy.addEventListener("pointerup", endJoy); joy.addEventListener("pointercancel", endJoy);
    function moveJoy(e) {
      var dx = e.clientX - jc.x, dy = e.clientY - jc.y, L = Math.hypot(dx, dy), m = Math.min(1, L / jc.R);
      var nx = L ? dx / L * m : 0, ny = L ? dy / L * m : 0;
      knob.style.transform = "translate(" + nx * jc.R * 0.6 + "px," + ny * jc.R * 0.6 + "px)";
      input.exec({ type: "joystick", x: +nx.toFixed(2), y: +(-ny).toFixed(2) }, "touch");
    }

    /* ---------- 小地圖（桌機右下、手機左上） ---------- */
    var mm = el("div", "mfs-auto mfs-mm", '<canvas width="200" height="200"></canvas><b class="mfs-area"></b>');
    var mmc = mm.firstChild, mmx = mmc.getContext("2d"), B = M.MAP.bounds;
    root.appendChild(mm);
    function toMM(x, z) { return [(x - B.x0) / (B.x1 - B.x0) * mmc.width, (z - B.z0) / (B.z1 - B.z0) * mmc.height]; }
    function fromMM(px, py) { return { x: B.x0 + px / mmc.width * (B.x1 - B.x0), z: B.z0 + py / mmc.height * (B.z1 - B.z0) }; }
    function clientToWorld(cx, cy) { var r = mmc.getBoundingClientRect(); return fromMM((cx - r.left) / r.width * mmc.width, (cy - r.top) / r.height * mmc.height); }
    mmc.addEventListener("click", function (e) {
      if (e.altKey || mm.__noClick) { mm.__noClick = false; return; }   // Alt＋點擊、長按＝信號（multiplayerHUD.js）
      if (o.onMinimap) o.onMinimap(clientToWorld(e.clientX, e.clientY));
    });
    var mmLayers = [];   // 其他模組加畫在小地圖上（例如隊友、信號）：fn(g, toMM, state)
    function drawMM(s) {
      var g = mmx, W = mmc.width, H = mmc.height; g.clearRect(0, 0, W, H);
      g.lineCap = "round"; g.lineJoin = "round";
      M.MAP.lightRoads.forEach(function (rd) {   // 光之道路：外層光暈＋內層亮線
        [[7, "rgba(255,236,160,.22)"], [2.4, "rgba(255,246,205,.95)"]].forEach(function (st) {
          g.lineWidth = st[0]; g.strokeStyle = st[1]; g.beginPath();
          rd.forEach(function (pt, i) { var q = toMM(pt[0], pt[1]); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.stroke();
        });
      });
      M.MAP.areas.forEach(function (a) {
        var q = toMM(a.x, a.z), on = s.area === a.id;
        g.fillStyle = a.color; g.globalAlpha = on ? 1 : 0.7; g.beginPath(); g.arc(q[0], q[1], on ? 7 : 5, 0, Math.PI * 2); g.fill();
        if (on) { g.strokeStyle = "#fff"; g.lineWidth = 2; g.stroke(); } g.globalAlpha = 1;
      });
      if (s.moveTo) { var t = toMM(s.moveTo.x, s.moveTo.z); g.strokeStyle = "#7dffb2"; g.lineWidth = 1.5; g.beginPath(); g.arc(t[0], t[1], 4, 0, Math.PI * 2); g.stroke(); }
      mmLayers.forEach(function (fn) { try { fn(g, toMM, s); } catch (e) { console.error(e); } });
      var p = toMM(s.player.x, s.player.z);
      g.fillStyle = "#fff"; g.strokeStyle = MFUI.elementColor(M.MENTORS[s.mentor].id); g.lineWidth = 3;
      g.beginPath(); g.arc(p[0], p[1], 4.5, 0, Math.PI * 2); g.fill(); g.stroke();
    }

    root.appendChild(el("div", "mfs-rotate", "📱↻ 請把手機橫放"));

    /* ---------- 技能書選單（C 長按；滑鼠點選） ---------- */
    var bm = el("div", "mfs-auto mfs-bookmenu"); bm.hidden = true; root.appendChild(bm);
    bm.addEventListener("click", function (e) {
      var b = e.target.closest("[data-book]"); if (!b) return;
      store.set({ book: +b.dataset.book, bookMenu: false });
    });
    w.addEventListener("pointerdown", function (e) { if (store.get().bookMenu && !bm.contains(e.target)) store.set({ bookMenu: false }); }, true);
    function renderBooks(s) {
      var names = MFUI.bookNames ? MFUI.bookNames() : [], cv = (w.MFCHAR_BOOKS && w.MFCHAR_BOOKS.covers) || [];
      bm.innerHTML = '<div class="mfs-bmh">📖 技能書<small>C 短按＝下一本</small></div>' + names.map(function (n, i) {
        return '<button type="button" data-book="' + (i + 1) + '" class="' + (s.book === i + 1 ? "on" : MFUI.bookLocked(i + 1) ? "lock" : "") + '">' + (cv[i] ? '<img src="' + cv[i] + '" alt="">' : "<em>" + (i + 1) + "</em>") + esc(n) + (MFUI.bookLocked(i + 1) ? "<i>🔒</i>" : "") + "</button>";
      }).join("");
    }

    /* ---------- 導師檢視面板（C） ---------- */
    var mp = el("div", "mfs-auto mfs-mentor");
    root.appendChild(mp);
    mp.addEventListener("click", function (e) {
      var b = e.target.closest("[data-mentor]"); if (b) { store.set({ mentor: +b.dataset.mentor, cooldowns: {} }); return; }
      if (e.target.closest("[data-close]")) input.exec({ type: "back" }, "click");
    });
    function renderMentor(s) {
      var m = M.MENTORS[s.mentor], list = MFUI.mentorSkills(m);
      mp.innerHTML = '<div class="mfs-mh"><b>' + esc(m.name) + '</b><button type="button" data-close aria-label="關閉（Esc）">✕</button></div>' +
        '<div class="mfs-mlist">' + M.MENTORS.map(function (x, i) {
          return '<button type="button" data-mentor="' + i + '" class="' + (i === s.mentor ? "on" : "") + '" style="--c:' + MFUI.elementColor(x.id) + '">' + esc(x.zh) + "</button>";
        }).join("") + "</div>" +
        list.map(function (k) {
          return '<div class="mfs-mrow' + (k.ready ? "" : " off") + '"><em>' + k.key + "<small>" + k.slot + '</small></em><span>' + (k.pic ? '<img src="' + k.pic + '" alt="" width="26" height="26">' : k.icon) + '</span><div><b>' + esc(k.name) + "</b>" +
            (k.ready ? "<small>冷卻 " + k.cooldown + " 秒</small>" : "<small>尚未開放</small>") + (k.desc ? "<p>" + esc(k.desc) + "</p>" : "") + "</div></div>";
        }).join("");
    }

    /* ---------- 依狀態重畫 ---------- */
    // 版面：手動指定 > uiAdaptation 偵測到的輸入模式（touch／pointer）> (pointer: coarse)
    function layoutOf(s) {
      if (s.layout && s.layout !== "auto") return s.layout;
      if (s.inputMode) return s.inputMode === "touch" ? "mobile" : "desktop";
      return isTouch() ? "mobile" : "desktop";
    }
    var lastMentor = -1;
    function render(s, prev) {
      var c = CFG[s.ui];
      root.dataset.state = s.ui; root.dataset.layout = layoutOf(s); root.dataset.orient = s.orient || "landscape";
      root.classList.toggle("mfs-nohud", !c.hud); root.classList.toggle("mfs-nomm", !c.minimap);
      root.classList.toggle("mfs-nosys", !c.sysIcons); root.classList.toggle("mfs-nojoy", !c.joystick);
      root.classList.toggle("mfs-camlock", !!s.camLock);
      var m = M.MENTORS[s.mentor];
      if (s.mentor !== lastMentor) {
        lastMentor = s.mentor; var col = MFUI.elementColor(m.id); root.style.setProperty("--mfs-el", col);
        av.innerHTML = '<span>' + esc(m.zh) + "</span>";
        MFUI.mentorSkills(m).forEach(function (k) {
          var b = btns[k.key]; b.__sig = null; b.classList.toggle("mfs-lock", !k.ready);
          b.querySelector(".mfs-ic").textContent = k.icon;
          b.querySelector(".mfs-tip").innerHTML = "技能欄 " + k.slot + "　<b>" + esc(k.name) + "</b>" + (k.ready ? (k.cooldown ? "　" + k.cooldown + "s" : "") : "　未開放");
          b.setAttribute("aria-label", k.key + " 技能欄 " + k.slot + " " + k.name);
        });
      }
      en.firstChild.style.width = Math.max(0, Math.min(100, s.energy / s.energyMax * 100)) + "%";
      en.lastChild.textContent = Math.round(s.energy) + " / " + s.energyMax;
      var ar = M.MAP.areas.filter(function (a) { return a.id === s.area; })[0];
      mm.lastChild.textContent = ar ? ar.name : M.MAP.name || "學院空域";
      mp.hidden = s.ui !== MFUI.UI_STATE.MENTOR_INSPECT;
      bm.hidden = !s.bookMenu || !c.skills;
      if (!bm.hidden && (!prev || !prev.bookMenu || prev.book !== s.book)) renderBooks(s);
      if (!mp.hidden && (!prev || prev.mentor !== s.mentor || prev.ui !== s.ui)) renderMentor(s);
      drawMM(s);
    }
    var unsub = store.subscribe(render);
    render(store.get(), null);

    // 冷卻遮罩：每幀依 store.cooldowns[key] = { end, dur }（毫秒）更新
    var raf = 0;
    (function tick() {
      raf = w.requestAnimationFrame(tick);
      if (o.extern) return;                                    // 遊戲裡由 setSlot() 直接同步冷卻（gameBridge.js）
      var cds = store.get().cooldowns || {}, now = w.performance.now();
      Object.keys(btns).forEach(function (k) {
        var c = cds[k], b = btns[k], left = c ? c.end - now : 0;
        if (left > 0) { b.classList.add("mfs-cooling"); b.style.setProperty("--cd", (left / c.dur * 360).toFixed(1) + "deg"); b.querySelector(".mfs-cdn").textContent = Math.ceil(left / 1000); }
        else if (b.classList.contains("mfs-cooling")) { b.classList.remove("mfs-cooling"); b.querySelector(".mfs-cdn").textContent = ""; }
      });
    })();

    return {
      root: root, render: function () { render(store.get(), null); },
      minimap: { el: mm, canvas: mmc, toWorld: clientToWorld, addLayer: function (fn) { mmLayers.push(fn); drawMM(store.get()); }, redraw: function () { drawMM(store.get()); } },
      // 遊戲裡同步技能格：{ name, icon, cd, deg, text, off, empty }（名稱、冷卻來自遊戲的技能按鈕）
      setSlot: function (key, st) {
        var b = btns[key]; if (!b) return;
        if (w.MFChar && w.MFChar.chargeBadge && (st.chg || b.__chg)) { var q = (st.chg || "").split("|"); b.__chg = st.chg; w.MFChar.chargeBadge(b, st.chg ? +q[0] : null, +q[1] || 0); }      // 充能型技能：剩幾次
        var sig = [st.name, st.icon, st.cd, st.deg, st.text, st.off, st.empty, st.img].join("|"); if (b.__sig === sig) return; b.__sig = sig;
        var ic = b.querySelector(".mfs-ic"); ic.textContent = st.empty || st.img ? "" : st.icon || ""; b.classList.toggle("mfs-pic", !!st.img); ic.style.backgroundImage = st.img ? 'url("' + st.img + '")' : "";   // 情緒技能：貼圖
        b.querySelector(".mfs-tip").innerHTML = st.empty ? "（空白）" : "<b>" + esc(st.name) + "</b>";
        b.setAttribute("aria-label", key + " " + (st.empty ? "空白" : st.name));
        b.classList.toggle("mfs-lock", !!(st.off || st.empty));
        b.classList.toggle("mfs-cooling", !!st.cd);
        b.style.setProperty("--cd", st.deg || "0deg");
        b.querySelector(".mfs-cdn").textContent = st.cd ? st.text || "" : "";
      },
      pulse: function (key) { var b = btns[key]; if (!b) return; b.classList.remove("mfs-cut"); void b.offsetWidth; b.classList.add("mfs-cut"); w.setTimeout(function () { b.classList.remove("mfs-cut"); }, 600); },      // 冷卻被縮短
      flash: function (key) { var b = btns[key]; if (!b) return; b.classList.remove("mfs-flash"); void b.offsetWidth; b.classList.add("mfs-flash"); },
      destroy: function () { w.cancelAnimationFrame(raf); unsub(); root.remove(); }
    };
  }
  MFUI.mountGameHUD = mountGameHUD;
})(window);
