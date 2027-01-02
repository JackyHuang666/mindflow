/*!
 * world-tvwall — 室內「互動電視牆」（2027-01-02）：牆上每一格都是一個按鈕，GM 自己決定格子的圖示、名稱、功能與目標
 *   和世界樹看板同一套：走近電視牆 → GM「✏️ 編輯」、玩家「查看」；內容存在看板（world-board.js），套用後同步雲端。
 *   玩家可以走近按「查看」開大面板，也可以直接點牆上的格子。
 *   ★ 加新功能：KIND 加一筆 { name, tag, hint, opts(選單；沒有＝自己輸入), ok(目標能不能用), run(目標, 名稱, 看板 id) }，編輯面板會自動出現。
 *   ★ 加新的功能頁（牆上是小儀表板、點進去是互動畫面）：NS.TV.app(…)，範例見 world-tvwall-tech.js。
 *   ★ 加新電視牆：NS.TV.wall(代號, { 名稱, 樓層, 預設內容 })，在那間的 build 呼叫 NS.TV.mount(k, 代號, 螢幕矩陣, 寬, 高)。一面牆 1 次繪製。
 *   要寫在 world-board.js、world-mind-live.js 後面載入。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld; if (!NS || !NS.Board) return;
  var PI = Math.PI, W = 1280, H = 625, SANS = "'Noto Sans TC','PingFang TC','Microsoft JhengHei',sans-serif", BL = "#5cc6ff", A = NS.mindInside || {};
  var ctx = function () { return w.__world && w.__world.ctx; }, media = function (s) { return A.liveMedia ? A.liveMedia(s) : null; }, GAME = [["1", "迷宮尋寶"], ["2", "記憶星球"], ["3", "情緒氣象台"]], has = function (L, v) { return L.some(function (q) { return q[0] === v; }); };
  function toast(t) { var e = document.getElementById("wToast"); if (!e) return; e.textContent = t; e.classList.add("on"); clearTimeout(toast.k); toast.k = setTimeout(function () { e.classList.remove("on"); }, 3200); }
  function ask(m) { if (!w.parent || w.parent === w) { toast("請從學院主畫面開啟 3D 學院，才能使用這個功能"); return; } w.parent.postMessage(m, location.origin === "null" ? "*" : location.origin); toast("開啟中…"); }

  // ── 功能清單 ────────────────────────────────────
  var LIVE = {}, APPS = {};      // 功能頁（儀表板）：world-tvwall-tech.js 等檔案用 NS.TV.app 登記
  var KIND = {
    app: { name: "功能頁", tag: "功能", opts: function () { return Object.keys(APPS).map(function (k) { return [k, APPS[k].name]; }); }, page: function (p, v, H) { return APPS[v].page(p, NS.Board.get(v), H); } },
    text: { name: "文字說明", tag: "說明", hint: "輸入說明文字（最多 200 字）", ok: function (v) { return !!v; }, page: function (p, v) { el("div", p, "white-space:pre-wrap;font-size:20px;line-height:1.8;max-width:760px;margin:auto", v); } },
    video: { name: "影片・直播", tag: "影片", hint: "貼上公開連結：YouTube、Vimeo、雲端硬碟、mp4", ok: function (v) { return !!media(v); }, run: function (v, n) { A.liveWatch(media(v), n); } },
    link: { name: "網頁・Zoom", tag: "連結", hint: "貼上 https 開頭的網址（另開分頁）", ok: function (v) { return !!media(v); }, run: function (v) { w.open(media(v).u, "_blank", "noopener"); } },
    img: { name: "圖片", tag: "圖片", hint: "貼上圖片網址（https，圖檔本身的連結）", ok: function (v) { return !!media(v); }, page: function (p, v) { var i = el("img", p, "display:block;max-width:100%;max-height:72vh;margin:auto;border-radius:10px"); i.alt = ""; i.onerror = function () { i.replaceWith(el("div", null, "text-align:center;padding:40px", "圖片讀取不到，請 GM 檢查網址")); }; i.src = media(v).u; } },
    board: { name: "其他看板", tag: "看板", opts: function () { return NS.Board.list().filter(function (b) { return !NS.Board.isTV(b.id); }).map(function (b) { return [b.id, b.name]; }); }, run: function (v) { NS.Board.view(v, ctx()); } },
    place: { name: "傳送到地點", tag: "傳送", opts: function () { return ((ctx() || {}).gmWarps || []).map(function (q) { return [q.id, q.name]; }); }, run: function (v) { var q = ctx().gmWarps.filter(function (g) { return g.id === v; })[0]; toast(w.__world.warp(q.x, q.z, q.yaw, q.y) ? "已傳送到 " + q.name : "這裡暫時不能傳送"); } },
    scene: { name: "村莊主畫面", tag: "村莊", opts: function () { return [["mind", "智慧村"], ["gate", "養生村"], ["chess", "共創村"], ["mentor", "導師村"], ["life", "圓滿村"], ["hallin", "智慧殿堂"]]; }, run: function (v) { ask({ type: "mf-world-enter", scene: v }); } },
    game: { name: "開啟遊戲", tag: "遊戲", opts: function () { return GAME; }, run: function (v) { ask({ type: "mf-world-game", game: +v }); } },
    soon: { name: "尚未開放", tag: "即將開放", hint: "不用填", ok: function () { return false; } }
  };
  var ready = function (r) { var K = KIND[r[2]]; return !!K && (K.opts ? has(K.opts(), r[3]) : K.ok(r[3])); };

  // ── 圖示（線條風格，和電視牆一致；手機沒有的表情符號也不會缺字） ─────────────
  var poly = function (q, x, y, P, shut) { q.beginPath(); P.forEach(function (p, i) { q[i ? "lineTo" : "moveTo"](x + p[0], y + p[1]); }); if (shut) q.closePath(); q.stroke(); }, dot = function (q, x, y, r, a, b) { q.beginPath(); q.arc(x, y, r, a || 0, b == null ? 7 : b); };
  var ICON = {
    "架構": function (q, x, y) { [[0, -48], [-64, 30], [0, 30], [64, 30]].forEach(function (p, e) { q.strokeRect(x + p[0] - 22, y + p[1] - 14, 44, 28); if (e) poly(q, x, y, [[0, -34], [0, -8], [p[0], -8], [p[0], 16]]); }); },
    "長條圖": function (q, x, y) { for (var i = 0, b; i < 7; i++) { b = 24 + (i * 41 % 78); q.globalAlpha = 0.55 + i * 0.06; q.fillRect(x - 92 + i * 27, y + 58 - b, 17, b); } },
    "積木": function (q, x, y) { for (var i = 0; i < 6; i++) { q.globalAlpha = i % 2 ? 0.5 : 0.95; q.fillRect(x - 75 + (i % 3) * 54, y - 42 + Math.floor(i / 3) * 54, 42, 42); } },
    "文件": function (q, x, y) { q.strokeRect(x - 42, y - 52, 84, 108); for (var i = 0; i < 4; i++) q.fillRect(x - 28, y - 34 + i * 18, 56 - i * 8, 6); dot(q, x + 30, y + 42, 18); q.fill(); },
    "立方體": function (q, x, y) { poly(q, x, y, [[0, -56], [58, -26], [58, 32], [0, 60], [-58, 32], [-58, -26]], 1); poly(q, x, y, [[-58, -26], [0, 4], [58, -26]]); poly(q, x, y, [[0, 4], [0, 60]]); },
    "趨勢": function (q, x, y) { q.beginPath(); for (var i = 0; i <= 8; i++) q[i ? "lineTo" : "moveTo"](x - 94 + i * 23, y + 48 - i * 10 - (i % 2) * 16); q.stroke(); q.globalAlpha = 0.35; for (i = 0; i < 4; i++) q.fillRect(x - 100, y - 48 + i * 34, 200, 2); },
    "人員": function (q, x, y) { [-52, 0, 52].forEach(function (d, e) { var u = e === 1 ? 14 : 0; dot(q, x + d, y - 18 - u, 17); q.fill(); dot(q, x + d, y + 44 - u, 27, PI, 0); q.fill(); }); },
    "燈泡": function (q, x, y) { dot(q, x, y - 10, 34, 2.5, 0.64); q.lineTo(x + 14, y + 38); q.lineTo(x - 14, y + 38); q.closePath(); q.stroke(); q.fillRect(x - 14, y + 46, 28, 7); for (var i = 0; i < 5; i++) { var b = PI + i * PI / 4, c = Math.cos(b), s = Math.sin(b); poly(q, x, y - 10, [[c * 46, s * 46], [c * 60, s * 60]]); } },
    "播放": function (q, x, y) { q.strokeRect(x - 74, y - 48, 148, 96); q.beginPath(); q.moveTo(x - 20, y - 27); q.lineTo(x + 28, y); q.lineTo(x - 20, y + 27); q.fill(); },
    "直播": function (q, x, y) { dot(q, x, y, 13); q.fill(); [32, 54].forEach(function (r) { dot(q, x, y, r, -0.8, 0.8); q.stroke(); dot(q, x, y, r, PI - 0.8, PI + 0.8); q.stroke(); }); },
    "連結": function (q, x, y) { dot(q, x, y, 54); q.stroke(); q.beginPath(); q.ellipse(x, y, 24, 54, 0, 0, 7); q.stroke(); poly(q, x, y, [[-54, 0], [54, 0]]); [-27, 27].forEach(function (d) { poly(q, x, y, [[-46, d], [46, d]]); }); },
    "圖片": function (q, x, y) { q.strokeRect(x - 70, y - 50, 140, 100); dot(q, x + 34, y - 20, 12); q.fill(); poly(q, x, y, [[-64, 42], [-22, -12], [10, 26], [30, 6], [64, 42]]); },
    "看板": function (q, x, y) { q.strokeRect(x - 74, y - 52, 148, 84); [[-54, 40], [-10, 64], [34, 24]].forEach(function (p) { q.fillRect(x + p[0], y + 20 - p[1], 24, p[1]); }); poly(q, x, y, [[0, 32], [0, 56]]); poly(q, x, y, [[-34, 56], [34, 56]]); },
    "傳送": function (q, x, y) { q.beginPath(); q.arc(x, y - 14, 38, 2.6, 0.54); q.lineTo(x, y + 58); q.closePath(); q.stroke(); dot(q, x, y - 14, 14); q.fill(); },
    "村莊": function (q, x, y) { poly(q, x, y, [[-64, -4], [0, -54], [64, -4]]); q.strokeRect(x - 46, y - 8, 92, 62); q.fillRect(x - 13, y + 16, 26, 38); },
    "遊戲": function (q, x, y) { q.beginPath(); q.moveTo(x - 46, y - 34); q.lineTo(x + 46, y - 34); q.quadraticCurveTo(x + 84, y - 30, x + 80, y + 30); q.quadraticCurveTo(x + 66, y + 52, x + 38, y + 20); q.lineTo(x - 38, y + 20); q.quadraticCurveTo(x - 66, y + 52, x - 80, y + 30); q.quadraticCurveTo(x - 84, y - 30, x - 46, y - 34); q.stroke(); q.fillRect(x - 56, y - 10, 34, 7); q.fillRect(x - 42.5, y - 23.5, 7, 34); dot(q, x + 32, y - 14, 7); q.fill(); dot(q, x + 48, y + 2, 7); q.fill(); },
    "公告": function (q, x, y) { poly(q, x, y, [[-60, -16], [-24, -16], [36, -48], [36, 44], [-24, 14], [-60, 14]], 1); poly(q, x, y, [[-40, 14], [-28, 52], [-10, 52], [-16, 18]]); [-26, 0, 26].forEach(function (d) { poly(q, x, y, [[52, d * 0.6], [74, d]]); }); },
    "課程": function (q, x, y) { poly(q, x, y, [[0, -34], [-26, -46], [-70, -42], [-70, 40], [-26, 36], [0, 48], [26, 36], [70, 40], [70, -42], [26, -46]], 1); poly(q, x, y, [[0, -34], [0, 48]]); }
  };
  function icon(q, n, x, y, s) { q.save(); q.translate(x, y); q.scale(s, s); q.strokeStyle = q.fillStyle = BL; q.lineWidth = 4; q.lineJoin = q.lineCap = "round"; (ICON[n] || ICON["文件"])(q, 0, 0); q.restore(); }

  // ── 畫面：格數自動排版（1～12 格） ────────────────────────
  function cells(R) { var n = R.length, big = -1; R.forEach(function (r, i) { if (big < 0 && r[2] === "app" && APPS[r[3]] && APPS[r[3]].big) big = i; });
    if (n === 8 && big >= 0) { var L = [[820, 16, 216, 189], [1048, 16, 216, 189], [820, 217, 216, 189], [1048, 217, 216, 189], [16, 418, 408, 191], [436, 418, 408, 191], [856, 418, 408, 191]]; L.splice(big, 0, [16, 16, 792, 390]); return L; }      // 有主畫面（例如世界地圖）：左上一大格，其他七格圍在旁邊
    var c = n <= 3 ? n : n === 4 ? 2 : n <= 6 ? 3 : 4, r = Math.ceil(n / c), g = 12, x0 = 16, a = (W - 2 * x0 + g) / c, b = (H - 2 * x0 + g) / r, o = []; for (var i = 0; i < n; i++) { var m = Math.floor(i / c), k = m === r - 1 ? n - m * c : c; o.push([x0 + (c - k) * a / 2 + (i % c) * a, x0 + m * b, a - g, b - g]); } return o; }
  function fit(q, s, x, y, mw, size, wt, col, al) { q.textAlign = al || "left"; q.fillStyle = col; do { q.font = wt + " " + size + "px " + SANS; } while (q.measureText(s).width > mw && --size > 10); if (q.measureText(s).width > mw) { s = String(s); while (s.length > 1 && q.measureText(s + "…").width > mw) s = s.slice(0, -1); s += "…"; } q.fillText(s, x, y); }
  function draw(cv, d) {
    var q = cv.getContext("2d"), S = cv.width / W, R = d.tile.rows; q.setTransform(S, 0, 0, S, 0, 0); q.textBaseline = "middle"; q.fillStyle = "#071731"; q.fillRect(0, 0, W, H);
    cells(R).forEach(function (c, i) { var r = R[i], K = KIND[r[2]] || KIND.soon, on = ready(r), f = Math.min(38, c[3] * 0.17, c[2] * 0.125), b = q.createLinearGradient(0, c[1], 0, c[1] + c[3]); b.addColorStop(0, "#11325f"); b.addColorStop(1, "#0a2246"); q.fillStyle = b; q.fillRect(c[0], c[1], c[2], c[3]); q.strokeStyle = on ? "rgba(92,198,255,.6)" : "rgba(92,198,255,.28)"; q.lineWidth = 2; q.strokeRect(c[0], c[1], c[2], c[3]);
      fit(q, r[1], c[0] + 18, c[1] + 12 + f * 0.7, c[2] - 36, f, "600", "#f3dca8"); var top = c[1] + 12 + f * 1.3, bot = c[1] + c[3] - 36; if (on && r[2] === "app") { q.save(); APPS[r[3]].mini(q, c[0] + 16, top + 2, c[2] - 32, c[1] + c[3] - 14 - top, NS.Board.get(r[3])); q.restore(); return; } icon(q, r[0], c[0] + c[2] / 2, (top + bot) / 2, Math.min(1.5, (bot - top) / 138));
      fit(q, (on ? "▸ " : "") + (on ? K.tag : "即將開放"), c[0] + c[2] - 16, c[1] + c[3] - 20, c[2] - 32, 22, "500", on ? "#9fe0ff" : "#7f9cc0", "right"); });
  }

  // ── 編輯欄位（沿用看板的編輯面板） ────────────────────────
  var FORM = [
    { k: "head", t: "標題", f: [["title", "面板標題"], ["note", "標題旁的小字（清空就不顯示）"]] },
    { k: "tile", t: "電視牆的格子", stack: 1, min: 1, max: 12, cols: [{ n: "圖示", opt: Object.keys(ICON), w: 86 }, { n: "名稱" }, { n: "功能", opt: function () { return Object.keys(KIND).map(function (k) { return [k, KIND[k].name]; }); }, w: 118, re: 3 }, { n: "目標", len: 200, opt: function (d, r) { var K = r && KIND[r[2]]; return K && K.opts ? [["", "請選擇目標…"]].concat(K.opts()) : null; }, hint: function (r) { return (KIND[r[2]] || KIND.soon).hint || ""; } }] }
  ];
  var WALLS = {
    "tv-cocreate-tech": { name: "技術開發工坊・電視牆", f: 201, def: { head: { title: "技術開發工坊", note: "示意內容" }, tile: { rows: [
      ["架構", "系統架構", "app", "tv-tech-arch"], ["長條圖", "數據整合", "app", "tv-tech-data"], ["積木", "工具導入", "app", "tv-tech-tool"], ["文件", "技術授權", "app", "tv-tech-lic"],
      ["立方體", "原型開發", "app", "tv-tech-proto"], ["趨勢", "效能優化", "app", "tv-tech-perf"], ["人員", "技術培訓", "app", "tv-tech-train"], ["燈泡", "創新研發", "app", "tv-tech-idea"]] } } },
    "tv-life-biz": { name: "商務洽談工坊・電視牆", f: 211, def: { head: { title: "商務洽談工坊", note: "示意內容" }, tile: { rows: [
      ["文件", "合約簽署", "text", "合約就是把雙方說好的事寫清楚：誰要做什麼、什麼時候完成、有問題怎麼處理。簽名之前，先逐條看懂，不清楚就問。"], ["連結", "資源對接", "text", "先說清楚「我有什麼」和「我需要什麼」，才能找到互相補足的夥伴。好的合作，是雙方都因此變得更好。"], ["趨勢", "市場開拓", "text", "走進新的地方之前，先認識那裡的人：他們在意什麼、遇到什麼困難？從真正的需要出發，再決定提供什麼。"],
      ["長條圖", "風險管理", "text", "先想一想：可能發生什麼事？機會多大？影響多大？最需要注意的先準備，留一個備用計畫，心裡就會安穩。"], ["看板", "法律諮詢", "text", "遇到權利、義務或合約的疑問，請找合格的律師或法律扶助單位。事前多問一句，勝過事後補救。"], ["積木", "財務規劃", "text", "把收入分成「現在要用」「以後要用」「分享給別人」三份，養成記錄的習慣，就能看見錢去了哪裡。"]] } } },
    "tv-life-lead": { name: "全球領袖沙龍・電視牆", f: 212, def: { head: { title: "全球領袖沙龍", note: "示意內容" }, tile: { rows: [
      ["人員", "國際禮儀", "text", "每個地方打招呼、用餐、送禮的方式都不一樣。先觀察、先詢問、保持微笑，尊重就是最好的禮貌。"], ["公告", "跨域溝通", "text", "用對方聽得懂的話說明自己的想法，少用專有名詞。說完之後問一句：「我這樣說清楚嗎？」"], ["架構", "戰略思維", "text", "先決定最想到達的地方，再倒推每一步。資源有限時，選擇「不做什麼」和選擇「做什麼」一樣重要。"],
      ["燈泡", "領袖魅力", "text", "讓人願意跟隨的，不是聲音大，而是說到做到、願意傾聽，並且把功勞分給夥伴。"], ["課程", "高階對話", "text", "重要的對話先聽後說。先把對方的意思說一遍，確認沒有誤會，再提出自己的看法。"], ["傳送", "影響力擴展", "text", "影響力從身邊開始：先幫助一個人，再影響一個團隊，最後讓好的改變自己傳下去。"]] } } }
  };
  var OLD = { "系統架構": "規劃平台的整體架構，讓每個功能都能順利接在一起。", "數據整合": "把分散的資料整理在一起，看見真正重要的變化。", "工具導入": "挑選合適的工具，讓團隊把時間留給更有價值的事。", "技術授權": "說明技術與教材的授權方式，讓合作清楚、安心。", "原型開發": "把想法快速做成看得到、試得到的原型。", "效能優化": "持續調整，讓系統更快、更穩、更省資源。", "技術培訓": "陪伴夥伴學會使用與維護，讓能力留在團隊裡。", "創新研發": "探索新的可能，把靈感變成下一個作品。" };      // 2027-01-02 第一版的示意文字：存檔裡還是這些字的格子，自動換成功能頁
  /** 登記一面電視牆：o＝{ name, f（樓層，201＝共創村 1F）, def: { head, tile } } */
  function wall(id, o) { WALLS[id] = o; NS.Board.add(id, { name: WALLS[id].name, def: WALLS[id].def, form: FORM, draw: draw, w: W, h: H, tv: true, fix: function (d) { d.tile.rows.forEach(function (r) { if (r[2] === "text") WALLS[id].def.tile.rows.forEach(function (o) { if (o[1] === r[1] && OLD[o[1]] === r[3]) { r[2] = o[2]; r[3] = o[3]; } }); }); } }, WALLS[id].f); }
  Object.keys(WALLS).forEach(function (id) { wall(id, WALLS[id]); });

  /** 登記功能頁：內容自己一塊看板（不列在 GM 的看板清單，從功能頁按「✏️ 編輯」進入） */
  function app(id, o) {
    APPS[id] = o; if (!o.def.head) { o.def.head = { title: o.name }; o.form = o.form.concat([{ k: "head", t: "標題", f: [["title", "標題"]] }]); } else o.def.head.title = o.def.head.title || o.name;
    NS.Board.add(id, { name: "電視牆・" + o.name, def: o.def, form: o.form, w: W, h: H, tv: true, sub: true, draw: function (cv, d) { var q = cv.getContext("2d"), S = cv.width / W; q.setTransform(S, 0, 0, S, 0, 0); q.textBaseline = "middle"; q.fillStyle = "#0a2246"; q.fillRect(0, 0, W, H); q.save(); q.translate(40, 30); q.scale(4, 4); fit(q, d.head.title, 0, 12, 290, 20, "600", "#f3dca8"); o.mini(q, 0, 28, 300, 110, d); q.restore(); } });
    NS.Board.onChange(id, function () { Object.keys(LIVE).forEach(function (k) { if (LIVE[k]) LIVE[k](NS.Board.get(k)); }); });
  }

  // ── 玩家面板 ─────────────────────────────────────
  function el(t, p, css, txt) { var e = document.createElement(t); if (css) e.style.cssText = css; if (txt != null) e.textContent = txt; if (p) p.appendChild(e); return e; }
  var BTN = "min-height:44px;padding:0 16px;border-radius:10px;border:1px solid rgba(140,200,255,.45);background:rgba(255,255,255,.08);color:#eaf5ff;font:600 16px/1.2 " + SANS + ";cursor:pointer";
  function open(id, at) {
    var S = A.liveSheet("background:rgba(4,12,28,.95);font-family:" + SANS + ";display:flex;flex-direction:column;gap:8px", function () { off(); }), d = NS.Board.get(id), stop = null, at0 = 0, off = function () { if (stop) stop(); stop = null; }, hd = el("div", S.box, "display:flex;gap:10px;align-items:center;flex-wrap:wrap"), back = el("button", hd, BTN, "‹ 返回"), tt = el("b", hd, "flex:1;min-width:120px;font-size:20px;color:#f6dfa8"), nt = el("small", hd, "opacity:.75"), x, body = el("div", S.box, "flex:1;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y");
    if (NS.Board.can(id)) el("button", hd, BTN + ";background:#e0b050;color:#2c1c00;border-color:#ffe2a0", "✏️ 編輯").onclick = function () { var r = at0 && d.tile.rows[at0 - 1], e = r && r[2] === "app" ? r[3] : id, n = at0; S.shut(); NS.Board.edit(e, function () { open(id, n); }); };
    x = el("button", hd, BTN, "✕"); x.setAttribute("aria-label", "關閉"); x.onclick = S.shut;
    function home() { off(); at0 = 0; back.style.display = "none"; tt.textContent = d.head.title; nt.textContent = d.head.note; body.textContent = ""; var g = el("div", body, "display:grid;gap:10px;height:100%;grid-auto-rows:minmax(0,1fr);grid-template-columns:repeat(" + (function (n, p) { return p ? (n > 4 ? 3 : 2) : n <= 3 ? n : n === 4 ? 2 : n <= 6 ? 3 : 4; })(d.tile.rows.length, w.innerWidth < w.innerHeight) + ",minmax(0,1fr));max-width:1100px;margin:auto");
      d.tile.rows.forEach(function (r, i) { var on = ready(r), K = KIND[r[2]] || KIND.soon, b = el("button", g, "display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-width:0;min-height:0;overflow:hidden;padding:6px;border-radius:12px;border:1px solid rgba(92,198,255," + (on ? ".6" : ".25") + ");background:linear-gradient(#11325f,#0a2246);color:#f3dca8;font:600 clamp(14px,3.4vh,20px)/1.25 " + SANS + ";cursor:pointer;opacity:" + (on ? 1 : 0.6)), c = el("canvas", b, "flex:0 1 110px;min-height:0;max-width:90%;object-fit:contain"); c.width = 260; c.height = 180; icon(c.getContext("2d"), r[0], 130, 90, 1.15); el("span", b, "", r[1]); el("small", b, "color:#9fe0ff;font-weight:500", on ? K.tag : "即將開放"); b.onclick = function () { go(r, i + 1); }; }); }
    function go(r, n) { var K = KIND[r[2]]; if (!ready(r)) { toast("「" + r[1] + "」即將開放"); return; } if (K.run) { S.shut(); K.run(r[3], r[1], id); return; } off(); at0 = n; back.style.display = ""; tt.textContent = r[1]; nt.textContent = ""; body.textContent = ""; stop = K.page(el("div", body, r[2] === "app" ? "height:100%" : "min-height:100%;display:flex;flex-direction:column;justify-content:center;box-sizing:border-box;padding:8px"), r[3], { close: S.shut }) || null; back.focus(); }
    back.onclick = home; home(); if (at && d.tile.rows[at - 1]) go(d.tile.rows[at - 1], at); else x.focus();
  }

  /** 把電視牆裝到室內：k＝室內積木（world-mind-inside.js 的 build），mx＝螢幕中心的矩陣（+Z 朝向觀看的人），sw、sh＝寬、高（公尺） */
  function mount(k, id, mx, sw, sh, fd) {      // fd＝操作位置離螢幕幾公尺（預設 2.1；前面有沙發時往外移）
    var T = k.T, c = k.c, e = document.createElement("canvas"); e.width = k.low ? 1024 : 1600; e.height = Math.round(e.width * H / W); draw(e, NS.Board.get(id)); var t = new T.CanvasTexture(e); t.encoding = T.sRGBEncoding; t.anisotropy = 8; t.generateMipmaps = true;
    var m = new T.Mesh(new T.PlaneGeometry(sw, sh), new T.MeshBasicMaterial({ map: t, toneMapped: false })); m.applyMatrix4(mx); k.g.add(m); m.name = id;
    if (!(id in LIVE)) NS.Board.onChange(id, function (d) { if (LIVE[id]) LIVE[id](d); }); LIVE[id] = function (d) { var p = m; while (p.parent) p = p.parent; if (!p.isScene) { LIVE[id] = null; return; } draw(e, d); t.needsUpdate = true; };      // 一面牆只登記一次，重新進入不會累積
    var V = new T.Vector3(0, 0, fd || 2.1).applyMatrix4(mx), q = k.wp(V.x, V.z), gm = NS.Board.isGM;
    (c.interacts || (c.interacts = [])).push({ x: q[0], z: q[1], y: k.o.y + k.F, r: 2.3, name: WALLS[id].name, sub: gm ? "GM 可以修改格子與串聯功能" : "點格子，或按查看", btn: "🖥️ 查看", act: function () { open(id); } });
    (c.clickables || (c.clickables = [])).push({ mesh: m, near: [q[0], q[1], 7], onClick: function (h) { var x = h.uv.x * W, y = (1 - h.uv.y) * H, n = -1; cells(NS.Board.get(id).tile.rows).forEach(function (b, i) { if (x >= b[0] && x <= b[0] + b[2] && y >= b[1] && y <= b[1] + b[3]) n = i; }); if (n < 0) return; var r = NS.Board.get(id).tile.rows[n], K = KIND[r[2]]; if (!ready(r)) toast("「" + r[1] + "」即將開放"); else if (K.run) K.run(r[3], r[1], id); else open(id, n + 1); } });
    return m;
  }
  NS.TV = { app: app, wall: wall, apps: APPS, ui: { el: el, fit: fit, BTN: BTN, SANS: SANS }, kinds: KIND, icons: ICON, walls: WALLS, mount: mount, open: open };
})(window);
