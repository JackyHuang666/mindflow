/*!
 * MFBag — 背包（2026-12-24）
 * 位置：主畫面下方操作列「背包」；3D 學院、練習場右上「🎒 背包」（src/ui/gameBag.js 透過 window.parent.__mfBag 使用同一份資料）。
 * 存檔：玩家存檔 p.bag = { n: { 道具 id: 數量 }, xpUntil: 經驗加倍卷到期時間（毫秒）}，跟著玩家存檔一起存（含雲端）。
 * 分類：道具（可使用）、戰利品（收藏或賣成智慧幣）、寵物食物（p.food，沿用原本的資料）、造型服裝（我的穿搭 p.wd，沿用原本的資料）。
 * 取得：遊戲挑戰過關掉落、任務獎勵、GM 禮物／活動（x.item）、3D 學院地圖上撿取。
 * 主畫面提供的掛鉤（init）：getP、save、grant(p, xp, coin, text)、toast、foods(p)、gotoPet()、onChange()
 */
(function (w) {
  "use strict";
  var d = w.document, H = {}, tab = "use", pop = null;
  var XP_MULT = 1.5, XP_MIN = 30;
  // kind：use＝可使用的道具、loot＝戰利品；rar：稀有度 1～4；sell：賣出單價（0＝不能賣）
  var ITEMS = {
    xp2:     { ico: "🎫", name: "經驗加倍卷", kind: "use", rar: 3, sell: 15, desc: "使用後 " + XP_MIN + " 分鐘內，獲得的經驗值 ×" + XP_MULT + "。效果中再用一張，延長 " + XP_MIN + " 分鐘。" },
    hp:      { ico: "🧪", name: "回復藥水", kind: "use", rar: 1, sell: 5, desc: "在練習場（有生命值的地方）使用，回復一半的生命值。" },
    coinbag: { ico: "💰", name: "智慧幣寶袋", kind: "use", rar: 2, sell: 0, desc: "打開後隨機獲得 20～80 智慧幣。" },
    shard:   { ico: "✨", name: "星光碎片", kind: "loot", rar: 1, sell: 5, desc: "閃閃發亮的小碎片，常在冒險途中撿到。" },
    page:    { ico: "📜", name: "古老書頁", kind: "loot", rar: 2, sell: 12, desc: "智慧殿堂遺失的書頁，寫著看不懂的符號。" },
    crystal: { ico: "💎", name: "元素結晶", kind: "loot", rar: 3, sell: 30, desc: "凝結了五元素力量的結晶。" },
    feather: { ico: "🪶", name: "金色羽毛", kind: "loot", rar: 4, sell: 60, desc: "傳說中神鳥留下的羽毛，非常稀有。" }
  };
  var ORDER = ["xp2", "hp", "coinbag", "shard", "page", "crystal", "feather"];
  var DROP = [["shard", 30], ["page", 18], ["hp", 18], ["coinbag", 14], ["crystal", 10], ["xp2", 7], ["feather", 3]];   // 掉落權重
  var RAR = ["", "普通", "少見", "稀有", "傳說"];

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function bag(p) { if (!p.bag || typeof p.bag !== "object") p.bag = {}; if (!p.bag.n) p.bag.n = {}; return p.bag; }
  function count(p, id) { return +bag(p).n[id] || 0; }
  function add(p, id, n) { if (!ITEMS[id]) return 0; n = Math.max(0, Math.round(+n || 0)); if (!n) return 0; var b = bag(p); b.n[id] = Math.min(9999, (+b.n[id] || 0) + n); b.nw = Math.min(999, (+b.nw || 0) + n); return n; }   // nw：上次打開背包後新拿到的數量（主畫面背包鈕的紅色數字）
  function take(p, id, n) { var b = bag(p), c = +b.n[id] || 0; n = n || 1; if (c < n) return false; c -= n; if (c) b.n[id] = c; else delete b.n[id]; return true; }
  function roll() { var t = 0, r; DROP.forEach(function (x) { t += x[1]; }); r = Math.random() * t; for (var i = 0; i < DROP.length; i++) { r -= DROP[i][1]; if (r < 0) return DROP[i][0]; } return "shard"; }
  function label(id, n) { var it = ITEMS[id]; return it ? it.ico + " " + it.name + (n > 1 ? " ×" + n : "") : id; }
  function xpLeft(p) { var u = +bag(p).xpUntil || 0, left = u - Date.now(); return left > 0 ? Math.ceil(left / 60000) : 0; }
  function xpMult(p) { return xpLeft(p) > 0 ? XP_MULT : 1; }
  function changed() { if (H.save) H.save(); if (H.onChange) H.onChange(); if (el && !el.hidden) render(); }

  /** 以 chance（0～1）的機率掉落一個道具，放進背包；回傳道具 id 或 null。src＝紀錄文字 */
  function drop(p, chance, src) {
    if (Math.random() >= (chance == null ? 1 : chance)) return null;
    var id = roll(); add(p, id, 1); if (H.log) H.log(p, (src || "獲得道具") + "：" + label(id)); changed(); return id;
  }

  /** 使用道具。ctx.heal(比例)：遊戲裡提供回復生命值（練習場） */
  function use(p, id, ctx) {
    var it = ITEMS[id]; ctx = ctx || {};
    if (!it || it.kind !== "use") return { ok: false, msg: "這個東西不能使用。" };
    if (!count(p, id)) return { ok: false, msg: "背包裡沒有「" + it.name + "」。" };
    if (id === "hp") {
      if (!ctx.heal) return { ok: false, msg: "回復藥水要在練習場（有生命值的地方）使用。" };
      var r = ctx.heal(0.5); if (r === false) return { ok: false, msg: "生命值是滿的，不用喝。" };
      take(p, id); changed(); return { ok: true, msg: "🧪 喝下回復藥水，生命值回復了！" };
    }
    if (id === "xp2") {
      var b = bag(p), now = Date.now(); b.xpUntil = Math.max(now, +b.xpUntil || 0) + XP_MIN * 60000; take(p, id); changed();
      return { ok: true, msg: "🎫 經驗加倍卷生效：接下來 " + xpLeft(p) + " 分鐘，經驗值 ×" + XP_MULT + "！" };
    }
    if (id === "coinbag") {
      var c = 20 + Math.floor(Math.random() * 61); take(p, id); if (H.save) H.save();
      if (H.grant) H.grant(p, 0, c, "打開智慧幣寶袋"); changed();
      return { ok: true, msg: "💰 打開智慧幣寶袋，獲得 " + c + " 智慧幣！" };
    }
    return { ok: false, msg: "" };
  }
  function sell(p, id, n) {
    var it = ITEMS[id]; n = Math.max(1, Math.min(count(p, id), Math.round(+n || 1)));
    if (!it || !it.sell) return { ok: false, msg: "這個東西不能賣。" };
    if (!take(p, id, n)) return { ok: false, msg: "數量不足。" };
    if (H.save) H.save(); if (H.grant) H.grant(p, 0, it.sell * n, "賣出「" + it.name + "」×" + n); changed();
    return { ok: true, msg: "賣出「" + it.name + "」×" + n + "，獲得 " + it.sell * n + " 智慧幣。" };
  }
  /** 給遊戲頁（iframe）的清單：[{ id, ico, name, kind, n, desc, sell }] */
  function list(p) { return ORDER.filter(function (id) { return count(p, id) > 0; }).map(function (id) { var it = ITEMS[id]; return { id: id, ico: it.ico, name: it.name, kind: it.kind, rar: it.rar, n: count(p, id), desc: it.desc, sell: it.sell }; }); }

  // ---------------------------------------------------------------- 主畫面背包介面
  var el = null;
  function ensure() {
    if (el) return el;
    el = d.createElement("section"); el.id = "bag"; el.hidden = true; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "背包");
    el.innerHTML = '<div class="sh-top"><h2>🎒 背包</h2><div class="bg-sum" id="bg-sum"></div><button class="sh-x" id="bg-close" aria-label="關閉背包">×</button></div>' +
      '<div class="sh-body"><div class="bg-wrap"><div class="bg-tabs" role="tablist" id="bg-tabs"></div><div class="bg-inv"><div class="bg-left"><div class="bg-cap" id="bg-cap"></div><div id="bg-main"></div></div><aside class="bg-detail" id="bg-detail" aria-live="polite"></aside></div></div></div>';
    d.body.appendChild(el);
    el.addEventListener("click", onClick);
    return el;
  }
  // 2026-12-24 改成遊戲常見的欄位格：固定方格（空格也顯示）、右下角數量、邊框顏色＝稀有度，點格子在右側（手機在下方）看詳細
  var SLOTS = 30, COLS = 6;
  function TABS(p) {
    var n = function (k) { return ORDER.filter(function (id) { return ITEMS[id].kind === k; }).reduce(function (s, id) { return s + count(p, id); }, 0); };
    var fn = (H.foods ? H.foods(p) : []).reduce(function (s, f) { return s + f.n; }, 0);
    return [["use", "道具", n("use")], ["loot", "戰利品", n("loot")], ["food", "寵物食物", fn], ["wear", "造型服裝", null]];
  }
  /** 目前分頁的物品：[{ key, ico(html), name, n, rar, tag, desc, acts }] */
  function entries(p) {
    if (tab === "use" || tab === "loot") return ORDER.filter(function (id) { return ITEMS[id].kind === tab && count(p, id) > 0; }).map(function (id) {
      var it = ITEMS[id]; return { key: id, ico: it.ico, name: it.name, n: count(p, id), rar: it.rar, tag: RAR[it.rar], desc: it.desc, item: it }; });
    if (tab === "food") return (H.foods ? H.foods(p) : []).filter(function (f) { return f.n > 0; }).map(function (f) {
      return { key: f.id, ico: f.ico, name: f.name, n: f.n, rar: 1, tag: (f.sp || "") + "的食物", desc: "給" + (f.sp || "") + "吃的食物。到「寵物」那裡點食物就能餵牠，增加親密度。", food: true }; });
    var WS = w.MFWardrobe && MFWardrobe.shop; if (!WS) return [];
    var g = WS.gender(p), cur = WS.current(p);
    return WS.list().filter(function (o) { return WS.owns(p, o.id); }).map(function (o) {
      return { key: o.id, ico: WS.thumb(o.id, g, 64, o.zh), big: WS.thumb(o.id, g, 120, o.zh), name: o.zh, rar: 2, tag: o.id === cur ? "穿著中" : (g === "f" ? "女生版" : "男生版"), desc: o.id === cur ? "目前穿著的造型。" : "點「換上」就能穿上這套造型。", wear: true, on: o.id === cur }; });
  }
  function render() {
    if (!el) return; var p = H.getP(), es = entries(p), sel = null;
    d.getElementById("bg-tabs").innerHTML = TABS(p).map(function (t) { return '<button role="tab" data-bgt="' + t[0] + '" aria-selected="' + (tab === t[0]) + '"' + (tab === t[0] ? ' class="on"' : "") + ">" + t[1] + (t[2] ? "<i>" + t[2] + "</i>" : "") + "</button>"; }).join("");
    var left = xpLeft(p);
    d.getElementById("bg-sum").innerHTML = (left ? '<span class="bg-buff">🎫 經驗 ×' + XP_MULT + "・剩 " + left + " 分</span>" : "") + '<span>🪙 ' + (+p.coins || 0).toLocaleString() + "</span>";
    es.forEach(function (x) { if (x.key === pop) sel = x; }); if (!sel) pop = null;
    var nSlot = Math.max(SLOTS, Math.ceil(es.length / COLS) * COLS), h = '<div class="bg-slots">';
    for (var i = 0; i < nSlot; i++) {
      var x = es[i];
      h += x ? '<button type="button" class="bg-slot r' + x.rar + (x.key === pop ? " sel" : "") + (x.on ? " on" : "") + '" data-bgs="' + esc(x.key) + '" aria-label="' + esc(x.name) + (x.n != null ? " ×" + x.n : "") + '"><span class="bg-si">' + x.ico + "</span>" +
        (x.n != null && x.n > 1 ? '<em class="bg-sn">' + x.n + "</em>" : "") + (x.on ? '<i class="bg-son" aria-hidden="true">✓</i>' : "") + "</button>" : '<span class="bg-slot empty" aria-hidden="true"></span>';
    }
    d.getElementById("bg-main").innerHTML = h + "</div>";
    d.getElementById("bg-cap").innerHTML = "<span>欄位 " + es.length + " / " + nSlot + "</span><small>" + { use: "可使用的道具", loot: "戰利品可收藏或賣出", food: "寵物食物", wear: "已擁有的造型" }[tab] + "</small>";
    var dt = d.getElementById("bg-detail");
    if (!sel) {
      dt.className = "bg-detail none";
      dt.innerHTML = es.length ? "<p>點左邊的格子，查看物品說明與使用方式。</p>" :
        "<p>" + { use: "還沒有道具。", loot: "還沒有戰利品。", food: "背包裡沒有寵物食物。每日簽到、商店都能拿到。", wear: "還沒有造型。" }[tab] + (tab === "use" || tab === "loot" ? "<br>玩遊戲挑戰過關、完成任務、在 3D 學院撿寶物，都有機會拿到。" : "") + "</p>" +
        (tab === "food" && H.gotoShop ? '<div class="bg-row"><button class="bg-btn" data-bga="shopfood">🛒 買食物</button></div>' : tab === "wear" && H.gotoShop ? '<div class="bg-row"><button class="bg-btn" data-bga="shopwear">🛒 買更多造型</button></div>' : "");
      return;
    }
    var it = sel.item, acts = "";
    if (it) acts = (it.kind === "use" ? '<button class="bg-btn gold" data-bga="use">使用</button>' : "") +
      (it.sell ? '<button class="bg-btn" data-bga="sell1">賣 1 個（+' + it.sell + "）</button>" + (sel.n > 1 ? '<button class="bg-btn" data-bga="sellall">全部賣出（+' + it.sell * sel.n + "）</button>" : "") : "");
    else if (sel.food) acts = '<button class="bg-btn gold" data-bga="pet">🐾 去餵寵物</button>' + (H.gotoShop ? '<button class="bg-btn" data-bga="shopfood">🛒 買食物</button>' : "");
    else if (sel.wear) acts = (sel.on ? '<button class="bg-btn" disabled>穿著中</button>' : '<button class="bg-btn gold" data-bga="wear">換上</button>') + (H.gotoShop ? '<button class="bg-btn" data-bga="shopwear">🛒 買更多造型</button>' : "");
    dt.className = "bg-detail r" + sel.rar;
    dt.innerHTML = '<div class="bg-dico">' + (sel.big || sel.ico) + "</div><h3>" + esc(sel.name) + '</h3><p class="bg-meta">' + esc(sel.tag || "") + (sel.n != null ? "・擁有 " + sel.n : "") + (it && it.sell ? "・賣出 " + it.sell + " 🪙／個" : "") + "</p>" +
      "<p>" + esc(sel.desc || "") + '</p><div class="bg-row">' + acts + "</div>";
  }
  function onClick(e) {
    var t = e.target.closest("button"), p = H.getP(), r;
    if (!t) return;
    if (t.id === "bg-close") return close();
    if (t.dataset.bgt) { tab = t.dataset.bgt; pop = null; render(); return; }
    if (t.dataset.bgs) { pop = pop === t.dataset.bgs ? null : t.dataset.bgs; render(); return; }
    var a = t.dataset.bga;
    if (a === "pet") { close(); if (H.gotoPet) H.gotoPet(); return; }
    if (a === "shopfood" || a === "shopwear") { close(); if (H.gotoShop) H.gotoShop(a === "shopfood" ? "food" : "wear"); return; }
    if (a === "wear") { var WS = w.MFWardrobe && MFWardrobe.shop; if (WS && WS.wear(p, pop)) { if (H.toast) H.toast("已換上新造型 👕"); if (H.onChange) H.onChange(); render(); } return; }
    if (a === "use") r = use(p, pop);
    else if (a === "sell1") r = sell(p, pop, 1);
    else if (a === "sellall") r = sell(p, pop, count(p, pop));
    if (r) { if (r.msg && H.toast) H.toast(r.msg); render(); }
  }
  function newCount(p) { return +bag(p).nw || 0; }
  function open(t) { ensure(); if (t) tab = t; pop = null; el.hidden = false; d.body.classList.add("shop-open"); var p = H.getP(); if (newCount(p)) { bag(p).nw = 0; if (H.save) H.save(); if (H.onChange) H.onChange(); } render(); }
  function close() { if (!el) return; el.hidden = true; pop = null; d.body.classList.remove("shop-open"); if (H.onClose) H.onClose(); }
  d.addEventListener("keydown", function (e) { if (e.key === "Escape" && el && !el.hidden) { if (pop) { pop = null; render(); } else close(); } });

  function init(o) { for (var k in o) H[k] = o[k]; }
  w.MFBag = { version: "1.0.0", init: init, ITEMS: ITEMS, ORDER: ORDER, count: count, add: add, take: take, drop: drop, roll: roll, use: use, sell: sell, list: list, label: label,
    xpMult: xpMult, xpLeft: xpLeft, newCount: newCount, XP_MULT: XP_MULT, open: open, close: close, isOpen: function () { return !!el && !el.hidden; }, render: render };
})(window);
