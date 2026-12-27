/* ============================================================================
 * potion.js — 回復藥水鈕（2026-12-27）
 *   · 小瓶 100、中瓶 200、大瓶 300 點生命。按一下＝自動選「剛好補得滿」的瓶子；按住不放＝自己選哪一瓶。電腦按 V 或點按鈕（按住也能選）。
 *   · 手機、平板：受傷而且還有藥水時才出現，在技能欄 5 的左邊（使用者指定，跟著它的位置走）；電腦：下方技能列右邊，一直看得到，滿血時變淡。
 *   · 喝一次冷卻 15 秒（三種瓶子共用）；倒地、滿血不能喝。
 *   · 練習場：每次進場、換場景免費補成 小 3・中 2・大 1，不讀寫背包。單一技能練習場（SkillRooms，含回復生命、危急重生的任務）不顯示。
 *   3D 學院之後有會受傷的地方時：載入這個檔案，把 src 換成背包，worldChat.js 的 place() 也要讓出這顆鈕的寬度（window.parent.__mfBag 的 hp_s／hp／hp_l）。
 * 載入順序：gameBridge.js 之後。
 * ========================================================================== */
(function (w) {
  "use strict";
  var d = w.document, html = d.documentElement, L = w.__lab; if (!L || !L.mons) return;
  var KIND = [{ id: "hp_s", n: 100, name: "小瓶", img: "../bag/potion-s.svg?v=1" }, { id: "hp", n: 200, name: "中瓶", img: "../bag/potion-m.svg?v=1" }, { id: "hp_l", n: 300, name: "大瓶", img: "../bag/potion-l.svg?v=1" }];
  var CD = 15, HOLD = 350, LOW = 0.3, KIT = { hp_s: 3, hp: 2, hp_l: 1 }, stock = {}, cdEnd = 0, holdT = 0, held = false, menuT = 0, sig = "";
  var src = { count: function (id) { return stock[id] || 0; }, take: function (id) { stock[id]--; }, refill: function () { Object.keys(KIT).forEach(function (k) { stock[k] = KIT[k]; }); } };   // 藥水來源：練習用
  src.refill();
  var el = d.createElement("div"); el.className = "ptn"; el.hidden = true; el.setAttribute("data-mfc-pass", "");
  el.innerHTML = '<button type="button"><img alt=""><b></b><em></em><i></i><span class="k">V</span></button><div class="ptn-m" role="menu" aria-label="選擇藥水" hidden></div>';
  d.body.appendChild(el);
  var btn = el.firstChild, menu = el.lastChild, im = btn.querySelector("img"), bn = btn.querySelector("b"), en = btn.querySelector("em"), cdv = btn.querySelector("i");
  function M() { return L.mons; }
  function left() { return Math.max(0, cdEnd - w.performance.now()) / 1000; }
  function total() { return KIND.reduce(function (s, k) { return s + src.count(k.id); }, 0); }
  function best() {   // 補得滿的最小瓶；都補不滿就用手上最大瓶
    var m = M(), need = m.hpMax - m.hp, a = KIND.filter(function (k) { return src.count(k.id) > 0; }); return a.filter(function (k) { return k.n >= need; })[0] || a[a.length - 1] || null;
  }
  function toast(t) { var e = d.getElementById("toast"); if (!e) return; e.textContent = t; e.classList.add("on"); w.clearTimeout(toast.t); toast.t = w.setTimeout(function () { e.classList.remove("on"); }, 1800); }
  function drink(k) {
    var m = M(), c = left(); shut(); if (!shown() || m.dead) return;
    if (!total() || !k || !src.count(k.id)) return toast(k && total() ? k.name + "喝完了" : "藥水喝完了，重新進場會補充");
    if (m.hp >= m.hpMax) return toast("生命值是滿的，不用喝");
    if (c > 0) return toast("再等 " + Math.ceil(c) + " 秒才能喝下一瓶");
    var a = Math.min(m.hpMax - m.hp, k.n), o = L.player.object, C = L.player.controller; src.take(k.id); m.hp += a; m.drawHp(); cdEnd = w.performance.now() + CD * 1000;
    if (L.popNum) L.popNum(new L.THREE.Vector3(C.pos.x, C.pos.y + 1.4, C.pos.z), "+" + Math.round(a), false, "heal");
    if (w.navigator.vibrate) try { w.navigator.vibrate(15); } catch (e) {} draw();
  }
  function shown() { return !(L.rooms && L.rooms.cur()) && L.input.enabled !== false; }
  function shut() { menu.hidden = true; w.clearTimeout(menuT); }
  function pick() {
    menu.innerHTML = KIND.map(function (k, i) { var n = src.count(k.id); return '<button type="button" role="menuitem" data-i="' + i + '" class="' + (n ? "" : "none") + '" aria-label="' + k.name + "，恢復 " + k.n + "，剩 " + n + ' 瓶"><img src="' + k.img + '" alt=""><b>' + k.n + "</b><em>" + n + "</em></button>"; }).join("");
    menu.hidden = false; w.clearTimeout(menuT); menuT = w.setTimeout(shut, 4000);
  }
  function place(pc) {
    var fu = parseFloat(w.getComputedStyle(html).getPropertyValue("--fu")) || 1, st = el.style, r, rt = false;
    if (pc) { r = d.querySelector(".mfs-bar"); r = r && r.getBoundingClientRect(); if (!r || !r.width) return false; st.left = Math.round(r.right + 8 * fu) + "px"; st.top = Math.round(r.top + (r.height - 30 * fu) / 2) + "px"; }
    else {
      rt = !html.classList.contains("mfc-lefty");               // 選單往畫面中間展開，不蓋到技能鈕
      r = d.querySelector('.mfc-actions .mfc-btn[data-mfs-slot="5"]'); r = r && r.getBoundingClientRect();
      if (!r || !r.width) { r = null; d.querySelectorAll(".mfc-actions .mfc-btn").forEach(function (b) { var q = b.getBoundingClientRect(); if (q.width && q.bottom > w.innerHeight - 84 * fu && (!r || (rt ? q.left < r.left : q.right > r.right))) r = q; }); if (!r) return false; }   // 沒有技能欄 5：貼在最外側的按鈕旁
      st.left = Math.round(rt ? r.left - 48 * fu : r.right + 8 * fu) + "px"; st.top = Math.round(Math.min(w.innerHeight - 50 * fu, r.top + r.height / 2 - 20 * fu)) + "px";
    }
    el.classList.toggle("rt", rt); el.classList.toggle("pc", pc); return true;
  }
  function draw() {
    var m = M(), pc = !html.classList.contains("mfs-lolm"), full = m.hp >= m.hpMax, on = shown() && !m.dead && (pc || (!full && total() > 0)); if (on) on = place(pc);
    if (el.hidden === on) { el.hidden = !on; if (!on) shut(); } if (!on) return;
    var k = best() || KIND[0], c = left(), n = src.count(k.id), t = c > 0 ? String(Math.ceil(c)) : "", s = [k.id, n, t, full, m.hp <= m.hpMax * LOW].join();
    btn.style.setProperty("--cd", (c / CD * 360).toFixed(0) + "deg"); if (s === sig) return; sig = s;
    if (im.getAttribute("src") !== k.img) im.src = k.img; bn.textContent = k.n; en.textContent = n; cdv.textContent = t; btn.classList.toggle("none", !n);
    el.classList.toggle("low", !full && !t && n > 0 && m.hp <= m.hpMax * LOW); el.classList.toggle("full", full || !n);
    btn.setAttribute("aria-label", "喝" + k.name + "回復藥水，恢復 " + k.n + " 點，剩 " + n + " 瓶。按住可以選瓶子"); btn.title = "回復藥水（V）・按住選瓶子";
  }
  btn.addEventListener("pointerdown", function (e) { if (e.button) return; e.preventDefault(); held = false; w.clearTimeout(holdT); holdT = w.setTimeout(function () { held = true; pick(); }, HOLD); try { btn.setPointerCapture(e.pointerId); } catch (x) {} });
  btn.addEventListener("pointerup", function (e) {
    w.clearTimeout(holdT); if (!held) { if (!menu.hidden) shut(); else drink(best()); return; }
    var t = d.elementFromPoint(e.clientX, e.clientY), b = t && t.closest && t.closest(".ptn-m button"); if (b) drink(KIND[+b.dataset.i]);   // 按住後滑到瓶子上放開也可以
  });
  btn.addEventListener("pointercancel", function () { w.clearTimeout(holdT); });
  btn.addEventListener("click", function (e) { if (e.detail === 0) drink(best()); });      // 鍵盤操作按鈕
  menu.addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) drink(KIND[+b.dataset.i]); });
  el.addEventListener("contextmenu", function (e) { e.preventDefault(); }); el.addEventListener("mousedown", function (e) { e.preventDefault(); });
  d.addEventListener("pointerdown", function (e) { if (!menu.hidden && !el.contains(e.target)) shut(); }, true);
  w.addEventListener("keydown", function (e) {
    if (e.code !== "KeyV" || !e.isTrusted || e.ctrlKey || e.metaKey || e.altKey || !shown() || /INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || "")) return;
    e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) drink(best());
  }, true);
  (function fixKey(n) { var K = w.MFChar && w.MFChar.KeyLayout; if (K && K.fixed) { K.fixed.KeyV = "回復藥水"; if (K.icons) K.icons.KeyV = "🧪"; return; } if (n < 150) w.setTimeout(function () { fixKey(n + 1); }, 200); })(0);   // 技能鍵盤設定：V 標成固定操作
  var where = ""; w.setInterval(function () {
    var h = L.scenes && L.scenes(), a = h && h.cur && (h.cur.id || h.cur) || "", q = a + "|" + ((L.rooms && L.rooms.cur() && L.rooms.cur().id) || ""); if (q !== where) { where = q; src.refill(); cdEnd = 0; } draw();   // 換場景、離開單一技能練習場：補滿
  }, 120);
  w.MFPotion = { drink: function (i) { drink(i == null ? best() : KIND[i]); }, stock: stock, KIND: KIND };
})(window);
