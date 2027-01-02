/*!
 * gameBag — 3D 學院的背包（2026-12-24）
 * - 右上「⚙️ 設定」左邊加「🎒 背包」；電腦按 I 開關（I 改成固定操作，不能再放技能）。
 * - 資料在主畫面（window.parent.__mfBag，bag/bag.js）：遊戲是主畫面開的同網域頁面，直接共用同一份玩家存檔。
 *   單獨開啟遊戲頁（沒有主畫面）時背包不能用，按鈕會提示從主畫面進入。
 * - 只顯示道具與戰利品；回復藥水在有生命值的地方可以喝。寵物食物、造型服裝在主畫面的背包。
 * - 3D 學院：出生點附近每天出現 6 個發光寶物，走過去自動撿起（每天換一批，存在這台裝置 mf-bag-pick-v1）。
 * 載入順序：gameBridge.js 之後。
 */
(function (w) {
  "use strict";
  var d = w.document;
  var WORLD = /\/world\//.test(location.pathname) || !!w.__world;
  /* 練習場（character/lab.html）是練習模式（2026-12-26）：不讀寫背包、圖鑑、經驗值、釣竿耐久、魚餌、圖騰等任何玩家資料，也沒有背包按鈕；只有真實遊戲（3D 學院、各遊戲）才算。
   * 只讀取外觀類設定：釣魚坐的椅子、釣竿款式（GEAR()）。 */
  var LAB = !WORLD, LABMSG = "練習模式，不計入背包與紀錄";
  function GEAR() { try { return w.parent !== w && w.parent.__mfBag ? w.parent.__mfBag : null; } catch (e) { return null; } }
  function GL() { return w.__lab || w.__world || null; }
  function B() { return LAB ? null : GEAR(); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function mons() { var lab = w.__lab || w.__world; return lab && lab.mons ? lab.mons : null; }

  // ---- 提示 ----
  var tEl = d.createElement("div"); tEl.className = "mfb-toast"; d.body.appendChild(tEl);
  function toast(t) { tEl.textContent = t; tEl.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(function () { tEl.classList.remove("on"); }, 2600); }

  function pic(x) { return x.img ? '<img class="mfb-img" src="' + esc(x.img) + '" alt="">' : x.ico; }

  // ---- 釣魚：釣到的魚放進背包（3D 學院、練習場共用；Fishing.js 呼叫），回傳接在提示後面的文字 ----
  (w.MFChar = w.MFChar || {}).PRACTICE = LAB;
  w.MFChar.onFish = function (f) {
    if (LAB) return "（" + LABMSG + "）";
    var b = B(); if (!b || !b.fish) return "從主畫面進入才能放進背包。";
    var r = b.fish(f.id, f.cm); if (!r) return ""; if (!pan.hidden) render();
    return (r.first ? "✨ 新發現！" : r.record ? "🏆 刷新最大紀錄！" : "") + (r.freed ? "牠是保育類，已經放回水裡，記進圖鑑了" : r.kept ? "已放進背包（今天 " + r.n + "／" + r.max + "）" : "今天的魚簍滿了，放回水裡") + (r.xp ? "・經驗值 +" + r.xp : "");
  };

  /** 解謎機關的寶物，每天每個來源限領一次；回傳提示文字（id、名稱見 bag/bag.js） */
  w.MFChar.dailyLoot = function (key, id, name, src) {
    if (LAB) return { ok: false, msg: "（" + LABMSG + "）" };
    var b = B(); if (!b || !b.daily) return { ok: false, msg: "從主畫面進入，才能把「" + name + "」放進背包" };
    var r = b.daily(key, id, src); if (r && !pan.hidden) render();
    return r ? { ok: true, msg: "獲得「" + name + "」×1，已放進背包（共 " + r.n + "）" + (r.first ? "・✨ 新發現！" : "") } : { ok: false, msg: "今天已經領過「" + name + "」了，明天再來" };
  };

  // 圖騰（Totems.js）：解鎖紀錄在主畫面的玩家存檔（同步雲端）；單獨開啟遊戲頁時 ready() 是 false，改存這台裝置、沒有獎勵
  w.MFChar.totemStore = { ready: function () { var b = B(); return !!(b && b.totem); }, list: function (map) { return B().totems(map); }, claim: function (map, id, name, ids) { var r = B().totem(map, id, name, ids); if (r && !pan.hidden) render(); return r; } };

  // 釣魚坐的椅子：玩家在商店「釣魚」換上的那張（id 對應 character/chairs.js）；單獨開啟時用 ?chair= 測試
  w.MFChar.chairOf = function () { var b = GEAR(), m = /[?&]chair=(\w+)/.exec(location.search); return b && b.chair ? b.chair() : m ? m[1] : ""; };

  // 釣竿與魚餌（資料在 character/fishing-gear.js）；單獨開啟時用 ?rod=、?bait= 測試
  w.MFChar.fishGear = function () { var b = GEAR(), q = function (k) { var m = new RegExp("[?&]" + k + "=(\\w+)").exec(location.search); return m ? m[1] : ""; }; if (LAB && b && b.gear) { var lg = b.gear(); return { rod: lg.rod, bait: "", left: 0 }; } return b && b.gear ? b.gear() : { rod: q("rod"), bait: q("bait"), left: 5 }; };
  w.MFChar.useRod = function () { var b = B(); return b && b.useRod ? b.useRod() : null; };
  w.MFChar.eatBait = function (id) { if (LAB) return 5; var b = B(), n = b && b.eatBait ? b.eatBait(id) : 5; if (!pan.hidden) render(); return n; };

  // 驚喜物（漂流瓶、星光碎片）：今天還有沒有、放進背包
  w.MFChar.findLeft = function (key) { var b = B(); return b && b.findLeft ? b.findLeft(key) : 1; };
  w.MFChar.onFind = function (key) { var b = B(), r = b && b.find ? b.find(key) : null; if (r && !pan.hidden) render(); return r; };

  if (LAB) return;      // 練習場沒有背包按鈕、面板與 I 鍵

  // ---- 右上按鈕 ----
  var ref = d.querySelector(".wmenu-wrap") || d.querySelector(".hud-menu");
  var btn = d.createElement("button"); btn.type = "button"; btn.setAttribute("data-mfc-pass", ""); btn.className = "mfb-btn " + (WORLD ? "wbtn" : "hud-mbtn");
  btn.innerHTML = '<i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 7V5.8a3.5 3.5 0 0 1 7 0V7M5.5 11a4 4 0 0 1 4-4h5a4 4 0 0 1 4 4v8a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19zM8.5 20.5V15h7v5.5M10.5 11h3"/></svg></i><span>背包</span><span class="mfb-k">I</span>'; btn.setAttribute("aria-label", "背包（I）");
  if (ref && ref.parentNode) ref.parentNode.insertBefore(btn, ref); else { btn.classList.add("mfb-float"); d.body.appendChild(btn); }

  // ---- 背包面板 ----
  var pan = d.createElement("div"); pan.className = "mfb-pan"; pan.hidden = true; pan.setAttribute("data-mfc-pass", ""); pan.setAttribute("data-mfc-scroll", ""); pan.setAttribute("role", "dialog"); pan.setAttribute("aria-label", "背包");
  d.body.appendChild(pan);
  var sel = null, wasEnabled = true, tab = "";
  function meta() { try { var M = w.parent.MFBag; if (M && M.CATS) return M; } catch (e) {} return null; }   // 分類名稱和主畫面背包（bag/bag.js）共用一份
  function render() {
    var b = B();
    if (!b) { pan.innerHTML = '<div class="mfb-box"><div class="mfb-hd"><b>🎒 背包</b><button class="mfb-x" data-bx aria-label="關閉">×</button></div><p class="mfb-empty">請從主畫面進入 3D 學院或練習場，才能使用背包。</p></div>'; return; }
    var items = b.list(), left = b.xpLeft ? b.xpLeft() : 0, it = null;
    var M = meta(), all = items, tabs = "";
    if (M) {
      var has = function (c) { return all.filter(function (x) { return x.cat === c; }); };
      if (!tab) tab = (M.CATS.filter(function (c) { return has(c[0]).length; })[0] || M.CATS[0])[0];
      tabs = '<div class="mfb-tabs" role="tablist">' + M.CATS.map(function (c) { var n = has(c[0]).reduce(function (s, x) { return s + x.n; }, 0); return '<button type="button" role="tab" data-bt="' + c[0] + '" aria-selected="' + (c[0] === tab) + '">' + c[2] + " " + c[1] + (n ? "<i>" + n + "</i>" : "") + "</button>"; }).join("") + "</div>";
      items = has(tab);
    }
    items.forEach(function (x) { if (x.id === sel) it = x; }); if (!it) sel = null;
    // 2026-12-24 欄位格：道具在前、戰利品在後，固定 20 格（滿了自動加一排），空格也顯示
    var cols = w.matchMedia && w.matchMedia("(orientation: landscape) and (max-height: 430px)").matches ? 7 : 5;   // 手機橫放 7 欄×3 排，其他 5 欄×4 排
    var nSlot = Math.max(cols === 7 ? 21 : 20, Math.ceil(items.length / cols) * cols), g = "";
    for (var i = 0; i < nSlot; i++) { var x = items[i];
      g += x ? '<button type="button" class="mfb-slot r' + x.rar + (x.id === sel ? " sel" : "") + '" data-bi="' + x.id + '" aria-label="' + esc(x.name) + " ×" + x.n + '"><span>' + pic(x) + "</span>" + (x.n > 1 ? "<em>" + x.n + "</em>" : "") + "</button>" : '<i class="mfb-slot empty" aria-hidden="true"></i>'; }
    var h = '<div class="mfb-box"><div class="mfb-hd"><b>🎒 背包</b><small class="mfb-cap">欄位 ' + items.length + " / " + nSlot + "</small>" + (left ? '<span class="mfb-buff">🎫 經驗 ×1.5・剩 ' + left + " 分</span>" : "") + '<button class="mfb-x" data-bx aria-label="關閉">×</button></div>' +
      tabs + '<div class="mfb-slots">' + g + "</div>";
    if (it) h += '<div class="mfb-info r' + it.rar + '"><b>' + pic(it) + " " + esc(it.name) + '</b><small>' + (M ? M.CATS.filter(function (c) { return c[0] === it.cat; })[0][1] : it.kind === "use" ? "道具" : "戰利品") + "・擁有 " + it.n + (it.sell ? "・賣 " + it.sell + " 🪙" : "") + "</small><p>" + esc(it.desc) + '</p><div class="mfb-row">' +
      (it.kind === "use" ? '<button class="mfb-act gold" data-ba="use">' + (it.act || "使用") + "</button>" : "") + (it.sell ? '<button class="mfb-act" data-ba="sell">賣 1 個（+' + it.sell + " 🪙）</button>" : "") + "</div></div>";
    else if (M && !items.length) h += '<p class="mfb-tip">' + M.CAT_NONE[tab] + "玩遊戲挑戰、完成任務、撿發光寶物都有機會拿到。</p>";
    else h += '<p class="mfb-tip">點格子查看說明。玩遊戲挑戰、完成任務' + (WORLD ? "、在這裡撿發光寶物" : "") + "都能拿到道具；寵物食物、造型服裝在主畫面的背包。</p>";
    pan.innerHTML = h + "</div>";
  }
  function open() {
    pan.hidden = false; render();
    var L = GL(); if (L && L.input) { wasEnabled = L.input.enabled !== false; L.input.enabled = false; }
  }
  function close() { pan.hidden = true; sel = null; var L = GL(); if (L && L.input) L.input.enabled = wasEnabled; }
  function toggle() { if (pan.hidden) open(); else close(); }
  btn.addEventListener("click", function (e) { e.preventDefault(); toggle(); });
  pan.addEventListener("click", function (e) {
    var t = e.target.closest("button"), b = B();
    if (!t) { if (e.target === pan) close(); return; }
    if (t.hasAttribute("data-bx")) return close();
    if (t.dataset.bt) { tab = t.dataset.bt; sel = null; return render(); }
    if (t.dataset.bi) { sel = sel === t.dataset.bi ? null : t.dataset.bi; return render(); }
    if (!b || !sel) return;
    var r;
    if (t.dataset.ba === "use") {
      var m = mons(), ctx = {};
      if (m) ctx.heal = function (k) { if (m.hp >= m.hpMax || m.dead) return false; m.hp = Math.min(m.hpMax, m.hp + k); if (m.drawHp) m.drawHp(); return true; };
      r = b.use(sel, ctx);
    } else if (t.dataset.ba === "sell") r = b.sell(sel, 1);
    if (r && r.msg) toast(r.msg); render();
  });
  w.addEventListener("keydown", function (e) {
    var a = d.activeElement; if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return;
    if (e.code === "KeyI" && !e.repeat) { e.preventDefault(); e.stopImmediatePropagation(); toggle(); return; }
    if (e.code === "Escape" && !pan.hidden) { e.preventDefault(); e.stopImmediatePropagation(); close(); }
  }, true);
  w.addEventListener("keyup", function (e) { if (e.code === "KeyI") { e.stopImmediatePropagation(); } }, true);
  (function fixKey(n) {   // 技能鍵盤設定：I 標成固定操作「背包」（KeyLayout 由 gameBridge 稍後建立）
    var K = w.MFChar && w.MFChar.KeyLayout; if (K && K.fixed) { K.fixed.KeyI = "背包"; if (K.icons) K.icons.KeyI = "🎒"; return; }
    if (n < 150) setTimeout(function () { fixKey(n + 1); }, 200);
  })(0);

  var orbs = [];
  w.__mfGameBag = { open: open, close: close, isOpen: function () { return !pan.hidden; }, orbs: function () { return orbs; } };

  // ---- 3D 學院：撿寶物 ----
  if (!WORLD) return;
  var PK = "mf-bag-pick-v1", N = 6;
  function today() { var t = new Date(); return t.getFullYear() + "-" + (t.getMonth() + 1) + "-" + t.getDate(); }
  function picked() { var o; try { o = JSON.parse(localStorage.getItem(PK) || "null"); } catch (e) { o = null; } if (!o || o.d !== today()) o = { d: today(), got: [] }; return o; }
  var T = null;
  function spawn() {
    var W = w.__world, THREE = W.THREE, C = W.player && W.player.controller, pos = C && C.pos; if (!THREE || !pos || !W.phys) return false;
    var got = picked().got, seed = 0, ds = today(); for (var i = 0; i < ds.length; i++) seed = (seed * 31 + ds.charCodeAt(i)) % 9973;
    var gm = new THREE.SphereGeometry(0.28, 16, 12), rg = new THREE.TorusGeometry(0.46, 0.04, 8, 32);
    for (var k = 0; k < N; k++) {
      if (got.indexOf(k) >= 0) continue;
      var ang = (k / N) * Math.PI * 2 + seed * 0.01, rad = 7 + ((k * 5 + seed) % 3) * 4;
      var x = pos.x + Math.cos(ang) * rad, z = pos.z + Math.sin(ang) * rad, y = W.phys.groundAt(x, z);
      if (!isFinite(y) || Math.abs(y - pos.y) > 4) continue;
      var g = new THREE.Group(); g.position.set(x, y + 0.9, z);
      var core = new THREE.Mesh(gm, new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.95 }));
      var ring = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xfff4c6, transparent: true, opacity: 0.7 })); ring.rotation.x = Math.PI / 2;
      var halo = new THREE.Mesh(gm, new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.25, depthWrite: false })); halo.scale.setScalar(2.1);
      g.add(core); g.add(ring); g.add(halo); W.scene.add(g); orbs.push({ k: k, g: g, y: y + 0.9, ring: ring });
    }
    return true;
  }
  function tick() {
    var W = w.__world, C = W.player && W.player.controller, pos = C && C.pos, t = performance.now() / 1000;
    if (pos) for (var i = orbs.length - 1; i >= 0; i--) {
      var o = orbs[i]; o.g.position.y = o.y + Math.sin(t * 2 + o.k) * 0.15; o.ring.rotation.z = t * 1.5 + o.k;
      var dx = pos.x - o.g.position.x, dz = pos.z - o.g.position.z;
      if (dx * dx + dz * dz < 1.6 && Math.abs(pos.y + 0.9 - o.y) < 2.2) {
        var b = B(); if (!b) { if (!tick.warn) { tick.warn = 1; toast("從主畫面進入 3D 學院，才能把寶物放進背包。"); } continue; }
        var r = b.pickup("在 3D 學院撿到寶物"); W.scene.remove(o.g); orbs.splice(i, 1);
        var pk = picked(); pk.got.push(o.k); try { localStorage.setItem(PK, JSON.stringify(pk)); } catch (e) {}
        toast(r ? "✨ 撿到「" + r.label + "」，已放進背包！" : "撿到寶物！");
        if (!pan.hidden) render();
      }
    }
    T = w.requestAnimationFrame(tick);
  }
  (function wait(n) { var W = w.__world; if (W && W.ready && spawn()) { tick(); return; } if (n < 600) setTimeout(function () { wait(n + 1); }, 250); })(0);
})(window);
