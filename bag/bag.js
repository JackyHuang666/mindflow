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
  var d = w.document, H = {}, tab = "sup", pop = null;
  var XP_MULT = 1.5, XP_MIN = 30;
  function healText(n) { return "恢復 " + n + " 點生命值。3D 學院目前還沒有會受傷的地方，先收好，之後有怪獸時就能喝。練習場另外提供練習用藥水，不會用掉背包裡的。"; }
  // kind：use＝可使用的道具、loot＝戰利品；rar：稀有度 1～4；sell：賣出單價（0＝不能賣）
  var ITEMS = {
    xp2:     { ico: "🎫", name: "經驗加倍卷", kind: "use", rar: 3, sell: 15, desc: "使用後 " + XP_MIN + " 分鐘內，獲得的經驗值 ×" + XP_MULT + "。效果中再用一張，延長 " + XP_MIN + " 分鐘。" },
    // 回復藥水三種瓶子（heal：恢復的生命點數；玩家生命 300）。hp 是原本的「回復藥水」，存檔沿用同一個 id，不可改名
    hp_s:    { ico: "🧪", img: "bag/potion-s.svg?v=1", name: "回復藥水・小瓶", kind: "use", rar: 1, sell: 3, heal: 100, desc: healText(100) },
    hp:      { ico: "🧪", img: "bag/potion-m.svg?v=1", name: "回復藥水・中瓶", kind: "use", rar: 1, sell: 5, heal: 200, desc: healText(200) },
    hp_l:    { ico: "🧪", img: "bag/potion-l.svg?v=1", name: "回復藥水・大瓶", kind: "use", rar: 2, sell: 8, heal: 300, desc: healText(300) },
    coinbag: { ico: "💰", name: "智慧幣寶袋", kind: "use", rar: 2, sell: 0, desc: "打開後隨機獲得 20～80 智慧幣。" },
    shard:   { ico: "✨", name: "星光碎片", kind: "loot", rar: 1, sell: 5, desc: "閃閃發亮的小碎片，常在冒險途中撿到。" },
    page:    { ico: "📜", name: "古老書頁", kind: "loot", rar: 2, sell: 12, desc: "智慧殿堂遺失的書頁，寫著看不懂的符號。" },
    crystal: { ico: "💎", name: "元素結晶", kind: "loot", rar: 3, sell: 30, desc: "凝結了五元素力量的結晶。" },
    feather: { ico: "🪶", name: "金色羽毛", kind: "loot", rar: 4, sell: 180, desc: "傳說中神鳥留下的羽毛，非常稀有。" },
    // 2026-12-25 五元素戰利品：玩哪一個元素的遊戲，就比較容易掉那個元素的寶物（智慧殿堂遊戲、3D 學院撿到的隨機一個元素）
    e_earth: { ico: "🪨", name: "青苔石", kind: "loot", rar: 1, sell: 6, el: "earth", desc: "長滿青苔的小石頭。穩穩站著，也是一種力量。" },
    r_earth: { ico: "🌳", name: "大地之心", kind: "loot", rar: 3, sell: 40, el: "earth", desc: "大地深處的溫暖心跳。根扎得深，才長得高。" },
    e_water: { ico: "💧", name: "清晨露珠", kind: "loot", rar: 1, sell: 6, el: "water", desc: "葉尖上的一滴露水。柔軟的東西，也能滴穿石頭。" },
    r_water: { ico: "🦪", name: "潮汐珍珠", kind: "loot", rar: 3, sell: 40, el: "water", desc: "潮來潮往孕育出的珍珠。情緒像潮汐，來了也會退去。" },
    e_fire: { ico: "🔥", name: "溫暖餘燼", kind: "loot", rar: 1, sell: 6, el: "fire", desc: "還有餘溫的火星。一點點熱情，就能點亮一整天。" },
    r_fire: { ico: "🌋", name: "熔心火種", kind: "loot", rar: 3, sell: 40, el: "fire", desc: "火山深處永不熄滅的火種。勇氣不是不怕，是怕了還願意前進。" },
    e_wind: { ico: "🍃", name: "輕風葉片", kind: "loot", rar: 1, sell: 6, el: "wind", desc: "隨風飄來的葉子。放輕鬆，讓想法自由流動。" },
    r_wind: { ico: "🌪️", name: "風之漩渦", kind: "loot", rar: 3, sell: 40, el: "wind", desc: "被封在結晶裡的小旋風。改變的力量，常藏在轉念之間。" },
    e_light: { ico: "🌟", name: "螢火微光", kind: "loot", rar: 1, sell: 6, el: "light", desc: "夜裡閃爍的小光點。再小的光，也能讓人看見方向。" },
    r_light: { ico: "🌅", name: "曙光碎片", kind: "loot", rar: 3, sell: 40, el: "light", desc: "第一道晨光凝成的碎片。每一天，都是重新開始的機會。" },
    // 解謎機關的寶物：練習場「水紋密碼陣」與隱藏寶箱，每天各一次（daily）；不會隨機掉落
    g_water: { ico: "💧", img: "bag/water-crystal.svg?v=1", name: "水之結晶", kind: "loot", rar: 2, sell: 20, desc: "解開水之機關才能得到的結晶。水靜下來，就能照見剛才發生的事。" },
    g_light: { ico: "✨", img: "bag/light-crystal.svg?v=1", name: "光之結晶", kind: "loot", rar: 2, sell: 20, desc: "解鎖 3D 學院的圖騰才能得到的結晶。看清事情背後的連結，路就會自己亮起來。" },
    g_wind: { ico: "🍃", img: "bag/wind-crystal.svg?v=1", name: "風之結晶", kind: "loot", rar: 2, sell: 20, desc: "喚醒風語石陣才能得到的結晶。把心意交給風，遠方的人也聽得見。" },
    g_totem: { ico: "🪶", img: "bag/sky-feather.svg?v=1", name: "天穹之羽", kind: "loot", rar: 4, sell: 0, desc: "走遍 3D 學院九座圖騰的證明。從高處看見全貌，也記得每一步是怎麼走過來的。" },
    crown: { ico: "👑", name: "五元素之冠", kind: "loot", rar: 4, sell: 0, desc: "集齊五元素的力量才能合成的傳說之冠。不會掉落，只能合成。" }
  };
  // 魚獲：資料在 character/fishes.js（釣魚共用），圖示 bag/fish/<key>.png 是遊戲裡的 3D 魚；只能靠釣魚取得。free＝保育類，釣到就放生，不進背包
  var FL = w.MFFishes ? w.MFFishes.list : [];
  FL.forEach(function (f) { ITEMS[f.id] = { ico: f.rar > 2 ? "🐠" : "🐟", img: "bag/fish/" + f.key + ".png?v=2", name: f.name, kind: "loot", rar: f.rar, sell: f.sell, fish: 1, free: f.free, cm: f.cm, desc: f.desc }; });
  var FISH = Object.keys(ITEMS).filter(function (k) { return ITEMS[k].fish; }), FISH_DAY = 20;   // 每天最多 20 條放進背包，之後釣到的放回水裡（紀錄照算）
  // 魚餌：資料在 character/fishing-gear.js；「使用」是掛上／收起（p.bait），魚咬鉤時才少 1 個
  var BAIT = w.MFGear ? w.MFGear.baits : {}, BAITS = Object.keys(BAIT);
  BAITS.forEach(function (k) { var x = BAIT[k]; ITEMS[k] = { ico: "🪱", img: x.img + "?v=1", name: x.name, kind: "use", rar: x.rar, sell: 0, bait: 1, desc: "稀有魚機率 ×" + x.rare + "。" + x.desc + "掛上後，每次有魚咬鉤用掉 1 個。" }; });
  // 漂流瓶的正念小語：不進背包，只記進圖鑑（seen["w_編號"]）；內容在 character/fishes.js
  var WORDS = w.MFFishes && w.MFFishes.words || [], WORD_IDS = WORDS.map(function (t, i) { var id = "w_" + (i + 1); ITEMS[id] = { ico: "💌", name: "小語 " + (i + 1), kind: "word", rar: 1, sell: 0, desc: t }; return id; });
  var ELS = ["earth", "water", "fire", "wind", "light"], ELZH = { earth: "地", water: "水", fire: "火", wind: "風", light: "光" };
  var ORDER = ["xp2", "hp_s", "hp", "hp_l", "coinbag"].concat(BAITS, ["shard", "page", "crystal", "feather"], ELS.map(function (e) { return "e_" + e; }), ELS.map(function (e) { return "r_" + e; }), ["g_water", "g_wind", "g_light", "g_totem", "crown"], FISH.filter(function (id) { return !ITEMS[id].free; }));
  var DROP = [["shard", 30], ["page", 18], ["hp_s", 10], ["hp", 6], ["hp_l", 2], ["coinbag", 14], ["crystal", 10], ["xp2", 7], ["feather", 3]];   // 通用掉落權重
  var EL_COMMON = 0.45, EL_RARE = 0.08;   // 掉落時：45% 該元素普通、8% 該元素稀有、其餘照通用權重
  // 合成配方：need 材料 → out 成品
  var RECIPES = [
    { id: "c_crystal", need: [["shard", 10]], out: ["crystal", 1] },
    { id: "c_xp2", need: [["page", 3]], out: ["xp2", 1] },
    { id: "c_feather", need: [["crystal", 5]], out: ["feather", 1] }
  ].concat(ELS.map(function (e) { return { id: "c_" + e, need: [["e_" + e, 5]], out: ["r_" + e, 1] }; }),
    [{ id: "c_crown", need: ELS.map(function (e) { return ["r_" + e, 1]; }), out: ["crown", 1] }]);
  // 圖鑑：每一頁集滿可領一次獎勵
  var BOOK = [
    { id: "use", name: "道具", ids: ["xp2", "hp", "coinbag"], coin: 50 },
    { id: "gen", name: "通用戰利品", ids: ["shard", "page", "crystal", "feather"], coin: 120, item: "xp2" }
  ].concat(ELS.map(function (e) { return { id: e, name: ELZH[e] + "之寶物", ids: ["e_" + e, "r_" + e], coin: 80, item: "coinbag" }; }),
    [{ id: "crown", name: "傳說", ids: ["crown"], coin: 500, item: "xp2", n: 2 }, { id: "fish", name: "魚類圖鑑・到處都有", ids: fishAt("*"), coin: 100, item: "hp", n: 2 }], ["pool", "brook", "river", "pond"].map(function (k) { return { id: "fish_" + k, name: "魚類圖鑑・" + (w.MFFishes ? w.MFFishes.places[k] : ""), ids: fishAt(k), coin: 80, item: "coinbag" }; }), [["tree", "星光魚"], ["night", "月光魚"]].map(function (k) { return { id: "fish_" + k[0], name: "魚類圖鑑・" + k[1], ids: fishAt(k[0]), coin: 300, item: "coinbag", n: 3 }; })).filter(function (g) { return g.ids.length; });
  function fishAt(k) { return FL.filter(function (f) { return k === "*" ? f.at === "*" : f.at !== "*" && f.at.indexOf(k) >= 0; }).map(function (f) { return f.id; }); }
  BOOK.push({ id: "puzzle", name: "解謎寶物", ids: ["g_water"], coin: 50, item: "hp" });
  BOOK.push({ id: "totem", name: "圖騰巡禮", ids: ["g_totem"], coin: 50, item: "coinbag" });
  BOOK.push({ id: "puzzle_light", name: "解謎寶物・光", ids: ["g_light"], coin: 50, item: "hp" });
  BOOK.push({ id: "puzzle_wind", name: "解謎寶物・風", ids: ["g_wind"], coin: 50, item: "hp" });
  if (WORD_IDS.length) BOOK.push({ id: "words", name: "漂流瓶小語", ids: WORD_IDS, coin: 300, item: "xp2", n: 2 });
  var RAR = ["", "普通", "少見", "稀有", "傳說"];

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function bag(p) { if (!p.bag || typeof p.bag !== "object") p.bag = {}; if (!p.bag.n) p.bag.n = {};
    if (!p.bag.seen) { p.bag.seen = {}; Object.keys(p.bag.n).forEach(function (k) { p.bag.seen[k] = 1; }); }   // 圖鑑：拿到過的道具（舊存檔以目前擁有的補上）
    if (!p.bag.book) p.bag.book = {}; return p.bag; }
  function count(p, id) { return +bag(p).n[id] || 0; }
  function add(p, id, n) { if (!ITEMS[id]) return 0; n = Math.max(0, Math.round(+n || 0)); if (!n) return 0; var b = bag(p); b.n[id] = Math.min(9999, (+b.n[id] || 0) + n); b.nw = Math.min(999, (+b.nw || 0) + n); b.seen[id] = 1; return n; }   // nw：上次打開背包後新拿到的數量（主畫面背包鈕的紅色數字）
  function take(p, id, n) { var b = bag(p), c = +b.n[id] || 0; n = n || 1; if (c < n) return false; c -= n; if (c) b.n[id] = c; else delete b.n[id]; return true; }
  function roll(tag) {
    if (tag) {   // 元素寶物：tag＝遊戲的元素；智慧殿堂（hall）、3D 學院（world）、任務隨機一個元素
      var el = ELS.indexOf(tag) >= 0 ? tag : ELS[Math.floor(Math.random() * ELS.length)], q = Math.random();
      if (q < EL_RARE) return "r_" + el; if (q < EL_RARE + EL_COMMON) return "e_" + el;
    }
    return rollGen();
  }
  function rollGen() { var t = 0, r; DROP.forEach(function (x) { t += x[1]; }); r = Math.random() * t; for (var i = 0; i < DROP.length; i++) { r -= DROP[i][1]; if (r < 0) return DROP[i][0]; } return "shard"; }
  function label(id, n) { var it = ITEMS[id]; return it ? it.ico + " " + it.name + (n > 1 ? " ×" + n : "") : id; }
  function xpLeft(p) { var u = +bag(p).xpUntil || 0, left = u - Date.now(); return left > 0 ? Math.ceil(left / 60000) : 0; }
  function xpMult(p) { return xpLeft(p) > 0 ? XP_MULT : 1; }
  function changed() { if (H.save) H.save(); if (H.onChange) H.onChange(); if (el && !el.hidden) render(); }

  /** 以 chance（0～1）的機率掉落一個道具，放進背包；回傳道具 id 或 null。src＝紀錄文字 */
  function drop(p, chance, src, tag) {
    if (Math.random() >= (chance == null ? 1 : chance)) return null;
    var id = roll(tag); add(p, id, 1); if (H.log) H.log(p, (src || "獲得道具") + "：" + label(id)); changed(); return id;
  }

  function today() { var t = new Date(); return t.getFullYear() + "-" + (t.getMonth() + 1) + "-" + t.getDate(); }
  function fishToday(p) { var f = bag(p).fday; return f && f.d === today() ? +f.n || 0 : 0; }
  function fishBest(p, id) { var f = bag(p).fbig; return f && +f[id] || 0; }
  /** 釣到魚：放進背包、記錄最大尺寸。回傳 { kept, n, max, first, record }；kept＝false：今天滿了，放回水裡 */
  function catchFish(p, id, cm) {
    if (!ITEMS[id] || !ITEMS[id].fish) return null; cm = Math.round(+cm || 0);
    var b = bag(p), n = fishToday(p), old = fishBest(p, id), first = !b.seen[id], freed = !!ITEMS[id].free, kept = !freed && n < FISH_DAY; b.seen[id] = 1;
    if (cm > old) { if (!b.fbig) b.fbig = {}; b.fbig[id] = cm; }
    if (kept) { add(p, id, 1); b.fday = { d: today(), n: ++n }; }
    var xp = freed || kept ? H.fishXp ? H.fishXp(p, ITEMS[id], n) : 0 : 0;      // 經驗值（含釣魚椅加成）；魚簍滿了就沒有
    if (first && H.log) H.log(p, "第一次釣到「" + ITEMS[id].name + "」（" + cm + " 公分）"); changed();
    return { kept: kept, xp: xp, freed: freed, n: n, max: FISH_DAY, first: first, record: !first && cm > old };
  }

  /** 釣魚的驚喜物（漂流瓶、星光碎片）：今天還能拿幾次 */
  function findToday(p) { var f = bag(p).ffind; return f && f.d === today() ? f : { d: today() }; }
  function findLeft(p, key) { var f = (w.MFFishes && w.MFFishes.finds || []).filter(function (x) { return x.key === key; })[0]; return f ? Math.max(0, f.day - (+findToday(p)[key] || 0)) : 0; }
  /** 撈到驚喜物。漂流瓶 → { text, no, total, got, fresh, gift }：先給還沒看過的小語，全部看過後隨機一句並附 1 個星光碎片；星光碎片 → { n } */
  function catchFind(p, key) {
    if (!findLeft(p, key)) return null; var b = bag(p), f = findToday(p), r; f[key] = (+f[key] || 0) + 1; b.ffind = f;
    if (key === "bottle") {
      var left = WORD_IDS.filter(function (id) { return !b.seen[id]; }), pool = left.length ? left : WORD_IDS, id = pool[Math.floor(Math.random() * pool.length)], i = WORD_IDS.indexOf(id);
      b.seen[id] = 1; r = { text: WORDS[i], no: i + 1, total: WORDS.length, got: WORDS.length - Math.max(0, left.length - 1), fresh: left.length > 0, gift: left.length ? 0 : add(p, "shard", 1) };
    } else r = { n: add(p, key, 1 + Math.floor(Math.random() * 3)) };
    changed(); return r;
  }

  /** 每天限領一次的寶物：key 來源（例如 "rune"）、id 道具。領到回傳 { n: 擁有數量, first }，今天領過回傳 null */
  function daily(p, key, id, src) {
    if (!ITEMS[id]) return null; var b = bag(p), f = b.once && b.once.d === today() ? b.once : { d: today() }; if (f[key]) return null;
    var first = !b.seen[id]; f[key] = 1; b.once = f; add(p, id, 1); if (H.log) H.log(p, (src || "獲得") + "：" + label(id)); changed(); return { n: count(p, id), first: first };
  }

  /* 圖騰（天穹聖眼的傳送點）：解鎖紀錄存在玩家存檔 p.totem[地圖][圖騰 id]，跟著帳號同步雲端；每座只給一次獎勵，全部解鎖再給大獎（_all 標記，之後新增圖騰也不會重給） */
  var TOTEM = {      // 練習場的圖騰只供練習，不記錄、不給獎勵
    academy: { item: "g_light", all: { title: "天穹旅人", coin: 200, item: "g_totem" } } };
  function totems(p, map) { return Object.keys((p.totem && p.totem[map]) || {}).filter(function (k) { return k !== "_all"; }); }
  /** 解鎖一座；ids＝這張地圖全部圖騰的 id。已經解鎖過回傳 null，否則回傳 { item 獎勵文字, all 集滿時的文字 } */
  function totem(p, map, id, name, ids) {
    var C = TOTEM[map] || {}, m, out = { item: "", all: "" }; if (!id || id === "_all") return null; p.totem = p.totem && typeof p.totem === "object" ? p.totem : {}; m = p.totem[map] = p.totem[map] || {}; if (m[id]) return null; m[id] = today();
    if (C.item && ITEMS[C.item]) { add(p, C.item, 1); out.item = label(C.item, 1); if (H.log) H.log(p, "解鎖圖騰「" + name + "」：" + out.item); }
    if (C.all && !m._all && ids && ids.length && ids.every(function (k) { return m[k]; })) {
      m._all = today(); var a = C.all, w0 = []; if (a.title) { p.titlesGot = p.titlesGot || []; if (p.titlesGot.indexOf(a.title) < 0) p.titlesGot.push(a.title); w0.push("稱號「" + a.title + "」"); } if (a.item) { add(p, a.item, 1); w0.push(label(a.item, 1)); }
      if (H.save) H.save(); if (a.coin && H.grant) { H.grant(p, 0, a.coin, "解鎖全部圖騰，獲得" + w0.join("、")); w0.push(a.coin + " 智慧幣"); } out.all = w0.join("、");
    }
    changed(); return out;
  }

  /** 使用道具。ctx.heal(點數)：有生命值的遊戲提供，回傳 false＝生命已滿 */
  function use(p, id, ctx) {
    var it = ITEMS[id]; ctx = ctx || {};
    if (!it || it.kind !== "use") return { ok: false, msg: "這個東西不能使用。" };
    if (!count(p, id)) return { ok: false, msg: "背包裡沒有「" + it.name + "」。" };
    if (it.heal) {
      if (!ctx.heal) return { ok: false, msg: "這裡不會受傷，藥水先收好，之後有怪獸時就能喝。" };
      var r = ctx.heal(it.heal); if (r === false) return { ok: false, msg: "生命值是滿的，不用喝。" };
      take(p, id); changed(); return { ok: true, msg: "🧪 喝下「" + it.name + "」，恢復生命值！" };
    }
    if (it.bait) {
      var off = p.bait === id; p.bait = off ? "" : id; changed(); return { ok: true, msg: off ? "收起「" + it.name + "」。" : "🎣 掛上「" + it.name + "」，下次甩竿開始使用。" };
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
  /** 正在用的魚餌（沒有或用完是空字串）；eatBait：魚咬鉤時用掉 1 個，回傳剩下幾個 */
  function bait(p) { return BAIT[p.bait] && count(p, p.bait) ? p.bait : ""; }
  function eatBait(p, id) { if (!take(p, id, 1)) return 0; var n = count(p, id); if (!n && p.bait === id) p.bait = ""; changed(); return n; }
  function act(p, id) { return ITEMS[id].bait ? (bait(p) === id ? "收起" : "掛上") : ""; }
  function sell(p, id, n) {
    var it = ITEMS[id]; n = Math.max(1, Math.min(count(p, id), Math.round(+n || 1)));
    if (!it || !it.sell) return { ok: false, msg: "這個東西不能賣。" };
    if (!take(p, id, n)) return { ok: false, msg: "數量不足。" };
    if (H.save) H.save(); if (H.grant) H.grant(p, 0, it.sell * n, "賣出「" + it.name + "」×" + n); changed();
    return { ok: true, msg: "賣出「" + it.name + "」×" + n + "，獲得 " + it.sell * n + " 智慧幣。" };
  }
  function canCraft(p, r) { return r.need.reduce(function (m, x) { return Math.min(m, Math.floor(count(p, x[0]) / x[1])); }, 999); }
  /** 合成 times 次 */
  function craft(p, rid, times) {
    var r = RECIPES.filter(function (x) { return x.id === rid; })[0]; if (!r) return { ok: false, msg: "" };
    var k = Math.min(canCraft(p, r), Math.max(1, times || 1)); if (k < 1) return { ok: false, msg: "材料不夠喔。" };
    r.need.forEach(function (x) { take(p, x[0], x[1] * k); }); add(p, r.out[0], r.out[1] * k); bag(p).nw = Math.max(0, (+bag(p).nw || 0) - r.out[1] * k);
    if (H.log) H.log(p, "合成「" + ITEMS[r.out[0]].name + "」×" + r.out[1] * k); changed();
    return { ok: true, msg: "⚒️ 合成成功：" + label(r.out[0], r.out[1] * k) + "！" };
  }
  function bookDone(p, g) { var b = bag(p); return g.ids.every(function (id) { return b.seen[id]; }); }
  function bookClaim(p, gid) {
    var g = BOOK.filter(function (x) { return x.id === gid; })[0], b = bag(p); if (!g) return { ok: false, msg: "" };
    if (b.book[gid]) return { ok: false, msg: "這一頁的獎勵已經領過了。" }; if (!bookDone(p, g)) return { ok: false, msg: "還沒集滿這一頁。" };
    b.book[gid] = 1; if (g.item) add(p, g.item, g.n || 1); if (H.save) H.save();
    if (H.grant) H.grant(p, 0, g.coin, "圖鑑「" + g.name + "」集滿"); changed();
    return { ok: true, msg: "📖 圖鑑「" + g.name + "」集滿！獲得 " + g.coin + " 智慧幣" + (g.item ? "、" + label(g.item, g.n || 1) : "") + "。" };
  }
  function bookClaimable(p) { var b = bag(p); return BOOK.filter(function (g) { return !b.book[g.id] && bookDone(p, g); }).length; }
  // 分類（2026-12-27）：主畫面與 3D 學院的背包共用；新道具會自動歸類，特例寫在道具的 cat
  var CATS = [["sup", "補給", "🧪", "藥水、經驗卷、寶袋"], ["fish", "釣魚", "🎣", "魚餌與釣到的魚"], ["el", "元素", "🔮", "五元素寶物，可以合成"], ["gem", "珍寶", "💎", "冒險撿到的收藏，可以賣出"]];
  var CAT_NONE = { sup: "還沒有補給品。", fish: "還沒有魚餌或魚獲。商店「釣魚」可以買魚餌。", el: "還沒有元素寶物。", gem: "還沒有珍寶。" };
  function catOf(id) { var it = ITEMS[id]; return it.cat || (it.bait || it.fish ? "fish" : it.kind === "use" ? "sup" : it.el || /^g_(water|wind|light|earth|fire)$/.test(id) || id === "crown" || id === "crystal" ? "el" : "gem"); }
  function inCat(p, c) { return ORDER.filter(function (id) { return catOf(id) === c && count(p, id) > 0; }); }
  /** 給遊戲頁（iframe）的清單：[{ id, ico, name, kind, n, desc, sell }] */
  function list(p) { return ORDER.filter(function (id) { return count(p, id) > 0; }).map(function (id) { var it = ITEMS[id]; return { id: id, cat: catOf(id), ico: it.ico, name: it.name, kind: it.kind, rar: it.rar, n: count(p, id), desc: (bait(p) === id ? "【使用中】" : "") + it.desc + bigText(p, id), act: act(p, id), sell: it.sell, img: it.img ? new URL(it.img, d.baseURI).href : "" }; }); }
  function bigText(p, id) { var c = fishBest(p, id); return c ? "最大紀錄 " + c + " 公分。" : ""; }
  function icon(id) { var it = ITEMS[id]; return it.img ? '<img class="bg-img" src="' + it.img + '" alt="">' : it.ico; }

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
    var n = function (k) { return inCat(p, k).reduce(function (s, id) { return s + count(p, id); }, 0); };
    var fn = (H.foods ? H.foods(p) : []).reduce(function (s, f) { return s + f.n; }, 0);
    var nc = RECIPES.filter(function (r) { return canCraft(p, r) > 0; }).length, nb = bookClaimable(p);
    return CATS.map(function (c) { return [c[0], c[1], n(c[0])]; }).concat([["food", "寵物食物", fn], ["wear", "造型", null], ["craft", "合成", nc, nc > 0], ["book", "圖鑑", nb, nb > 0]]);
  }
  /** 目前分頁的物品：[{ key, ico(html), name, n, rar, tag, desc, acts }] */
  function entries(p) {
    if (CAT_NONE[tab]) return inCat(p, tab).map(function (id) {
      var it = ITEMS[id]; return { key: id, ico: icon(id), name: it.name, n: count(p, id), rar: it.rar, tag: RAR[it.rar] + (bait(p) === id ? "・使用中" : ""), on: bait(p) === id, desc: it.desc + bigText(p, id), item: it }; });
    if (tab === "food") return (H.foods ? H.foods(p) : []).filter(function (f) { return f.n > 0; }).map(function (f) {
      return { key: f.id, ico: f.ico, name: f.name, n: f.n, rar: 1, tag: (f.sp || "") + "的食物", desc: "給" + (f.sp || "") + "吃的食物。到「寵物」那裡點食物就能餵牠，增加親密度。", food: true }; });
    var WS = w.MFWardrobe && MFWardrobe.shop; if (!WS) return [];
    var g = WS.gender(p), cur = WS.current(p);
    return WS.list().filter(function (o) { return WS.owns(p, o.id); }).map(function (o) {
      return { key: o.id, ico: WS.thumb(o.id, g, 64, o.zh), big: WS.thumb(o.id, g, 120, o.zh), name: o.zh, rar: 2, tag: o.id === cur ? "穿著中" : (g === "f" ? "女生版" : "男生版"), desc: o.id === cur ? "目前穿著的造型。" : "點「換上」就能穿上這套造型。", wear: true, on: o.id === cur }; });
  }
  function render() {
    if (!el) return; var p = H.getP(), es = entries(p), sel = null;
    d.getElementById("bg-tabs").innerHTML = TABS(p).map(function (t) { return '<button role="tab" data-bgt="' + t[0] + '" aria-selected="' + (tab === t[0]) + '"' + (tab === t[0] ? ' class="on"' : "") + ">" + t[1] + (t[2] ? "<i" + (t[3] ? ' class="hot"' : "") + ">" + t[2] + "</i>" : "") + "</button>"; }).join("");
    var left = xpLeft(p);
    d.getElementById("bg-sum").innerHTML = (left ? '<span class="bg-buff">🎫 經驗 ×' + XP_MULT + "・剩 " + left + " 分</span>" : "") + '<span>🪙 ' + (+p.coins || 0).toLocaleString() + "</span>";
    var inv = el.querySelector(".bg-inv"); inv.classList.toggle("full", tab === "craft" || tab === "book");
    if (tab === "craft") return renderCraft(p);
    if (tab === "book") return renderBook(p);
    es.forEach(function (x) { if (x.key === pop) sel = x; }); if (!sel) pop = null;
    var nSlot = Math.max(SLOTS, Math.ceil(es.length / COLS) * COLS), h = '<div class="bg-slots">';
    for (var i = 0; i < nSlot; i++) {
      var x = es[i];
      h += x ? '<button type="button" class="bg-slot r' + x.rar + (x.key === pop ? " sel" : "") + (x.on ? " on" : "") + '" data-bgs="' + esc(x.key) + '" aria-label="' + esc(x.name) + (x.n != null ? " ×" + x.n : "") + '"><span class="bg-si">' + x.ico + "</span>" +
        (x.n != null && x.n > 1 ? '<em class="bg-sn">' + x.n + "</em>" : "") + (x.on ? '<i class="bg-son" aria-hidden="true">✓</i>' : "") + "</button>" : '<span class="bg-slot empty" aria-hidden="true"></span>';
    }
    d.getElementById("bg-main").innerHTML = h + "</div>";
    d.getElementById("bg-cap").innerHTML = "<span>欄位 " + es.length + " / " + nSlot + "</span><small>" + ({ food: "寵物食物", wear: "已擁有的造型" }[tab] || CATS.filter(function (c) { return c[0] === tab; })[0][3]) + "</small>";
    var dt = d.getElementById("bg-detail");
    if (!sel) {
      dt.className = "bg-detail none";
      dt.innerHTML = es.length ? "<p>點左邊的格子，查看物品說明與使用方式。</p>" :
        "<p>" + ({ food: "背包裡沒有寵物食物。每日簽到、商店都能拿到。", wear: "還沒有造型。" }[tab] || CAT_NONE[tab]) + (CAT_NONE[tab] ? "<br>玩遊戲挑戰過關、完成任務、在 3D 學院撿寶物、釣魚，都有機會拿到。" : "") + "</p>" +
        (tab === "food" && H.gotoShop ? '<div class="bg-row"><button class="bg-btn" data-bga="shopfood">🛒 買食物</button></div>' : tab === "wear" && H.gotoShop ? '<div class="bg-row"><button class="bg-btn" data-bga="shopwear">🛒 買更多造型</button></div>' : "");
      return;
    }
    var it = sel.item, acts = "";
    if (it) acts = (it.kind === "use" ? '<button class="bg-btn gold" data-bga="use">' + (act(p, sel.key) || "使用") + "</button>" : "") +
      (it.sell ? '<button class="bg-btn" data-bga="sell1">賣 1 個（+' + it.sell + "）</button>" + (sel.n > 1 ? '<button class="bg-btn" data-bga="sellall">全部賣出（+' + it.sell * sel.n + "）</button>" : "") : "");
    else if (sel.food) acts = '<button class="bg-btn gold" data-bga="pet">🐾 去餵寵物</button>' + (H.gotoShop ? '<button class="bg-btn" data-bga="shopfood">🛒 買食物</button>' : "");
    else if (sel.wear) acts = (sel.on ? '<button class="bg-btn" disabled>穿著中</button>' : '<button class="bg-btn gold" data-bga="wear">換上</button>') + (H.gotoShop ? '<button class="bg-btn" data-bga="shopwear">🛒 買更多造型</button>' : "");
    dt.className = "bg-detail r" + sel.rar;
    dt.innerHTML = '<div class="bg-dico">' + (sel.big || sel.ico) + "</div><h3>" + esc(sel.name) + '</h3><p class="bg-meta">' + esc(sel.tag || "") + (sel.n != null ? "・擁有 " + sel.n : "") + (it && it.sell ? "・賣出 " + it.sell + " 🪙／個" : "") + "</p>" +
      "<p>" + esc(sel.desc || "") + '</p><div class="bg-row">' + acts + "</div>";
  }
  function ic(id, n, have) {   // 材料／成品小方格
    var it = ITEMS[id]; return '<span class="bg-mini r' + it.rar + (have != null && have < n ? " short" : "") + '" title="' + esc(it.name) + '"><b>' + it.ico + "</b>" +
      '<em>' + (have != null ? have + "/" + n : "×" + n) + "</em><small>" + esc(it.name) + "</small></span>";
  }
  function renderCraft(p) {
    d.getElementById("bg-cap").innerHTML = "<span>合成</span><small>用戰利品合成更稀有的寶物；元素普通 ×5 → 元素稀有，五種元素稀有 → 傳說之冠</small>";
    d.getElementById("bg-main").innerHTML = '<div class="bg-craft">' + RECIPES.map(function (r) {
      var k = canCraft(p, r);
      return '<div class="bg-rc' + (k ? " ok" : "") + '"><div class="bg-need">' + r.need.map(function (x) { return ic(x[0], x[1], count(p, x[0])); }).join("") + '</div><span class="bg-arrow" aria-hidden="true">➜</span>' +
        ic(r.out[0], r.out[1]) + '<div class="bg-rcb"><button class="bg-btn' + (k ? " gold" : "") + '" data-bgc="' + r.id + '">合成</button>' + (k > 1 ? '<button class="bg-btn" data-bgc="' + r.id + '" data-all="1">全部（×' + k + "）</button>" : "") + "</div></div>"; }).join("") + "</div>";
    d.getElementById("bg-detail").innerHTML = "";
  }
  function renderBook(p) {
    var b = bag(p), all = 0, got = 0;
    var h = BOOK.map(function (g) {
      var n = g.ids.filter(function (id) { return b.seen[id]; }).length, done = n === g.ids.length; all += g.ids.length; got += n;
      return '<div class="bg-page' + (done ? " done" : "") + '"><div class="bg-ph"><b>' + esc(g.name) + "</b><small>" + n + " / " + g.ids.length + "</small>" +
        (b.book[g.id] ? '<span class="bg-claimed">✓ 已領取</span>' : done ? '<button class="bg-btn gold" data-bgb="' + g.id + '">領取獎勵</button>' : '<span class="bg-rw">集滿：' + g.coin + " 🪙" + (g.item ? "＋" + ITEMS[g.item].ico + (g.n > 1 ? "×" + g.n : "") : "") + "</span>") + "</div>" +
        '<div class="bg-pg">' + g.ids.map(function (id) { var it = ITEMS[id], s = b.seen[id];
          return '<div class="bg-bk r' + (s ? it.rar : 1) + (s ? "" : " unk") + '"><span>' + (s ? icon(id) : "?") + "</span><b>" + (s ? esc(it.name) : "？？？") + "</b>" + (s ? "<small>" + esc(it.desc + bigText(p, id)) + "</small>" : "<small>還沒拿到過</small>") + "</div>"; }).join("") + "</div></div>";
    }).join("");
    d.getElementById("bg-cap").innerHTML = "<span>圖鑑 " + got + " / " + all + "</span><small>拿到過的寶物會亮起來；每一頁集滿可以領一次獎勵</small>";
    d.getElementById("bg-main").innerHTML = '<div class="bg-book">' + h + "</div>";
    d.getElementById("bg-detail").innerHTML = "";
  }
  function onClick(e) {
    var t = e.target.closest("button"), p = H.getP(), r;
    if (!t) return;
    if (t.id === "bg-close") return close();
    if (t.dataset.bgt) { tab = t.dataset.bgt; pop = null; render(); return; }
    if (t.dataset.bgc) { r = craft(p, t.dataset.bgc, t.dataset.all ? 999 : 1); if (r.msg && H.toast) H.toast(r.msg); render(); return; }
    if (t.dataset.bgb) { r = bookClaim(p, t.dataset.bgb); if (r.msg && H.toast) H.toast(r.msg); render(); return; }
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
  function open(t) { ensure(); if (t) tab = { use: "sup", loot: "gem" }[t] || t; else if (CAT_NONE[tab] && !inCat(H.getP(), tab).length) tab = (CATS.filter(function (c) { return inCat(H.getP(), c[0]).length; })[0] || CATS[0])[0]; pop = null; el.hidden = false; d.body.classList.add("shop-open"); var p = H.getP(); if (newCount(p)) { bag(p).nw = 0; if (H.save) H.save(); if (H.onChange) H.onChange(); } render(); }
  function close() { if (!el) return; el.hidden = true; pop = null; d.body.classList.remove("shop-open"); if (H.onClose) H.onClose(); }
  d.addEventListener("keydown", function (e) { if (e.key === "Escape" && el && !el.hidden) { if (pop) { pop = null; render(); } else close(); } });

  function init(o) { for (var k in o) H[k] = o[k]; }
  w.MFBag = { version: "1.0.0", CATS: CATS, CAT_NONE: CAT_NONE, catOf: catOf, init: init, ITEMS: ITEMS, ORDER: ORDER, count: count, add: add, take: take, drop: drop, roll: roll, use: use, sell: sell, list: list, label: label, icon: icon, FISH: FISH, catchFish: catchFish, catchFind: catchFind, findLeft: findLeft, daily: daily, totems: totems, totem: totem, bait: bait, eatBait: eatBait, fishToday: fishToday, fishBest: fishBest, FISH_DAY: FISH_DAY,
    xpMult: xpMult, xpLeft: xpLeft, newCount: newCount, RECIPES: RECIPES, BOOK: BOOK, craft: craft, canCraft: canCraft, bookClaim: bookClaim, bookClaimable: bookClaimable, XP_MULT: XP_MULT, open: open, close: close, isOpen: function () { return !!el && !el.hidden; }, render: render };
})(window);
