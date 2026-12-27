/*!
 * SWT MindFlow 我的穿搭（360° 試衣間）MFWardrobe v1.0
 * 位置：角色檔案 →「角色」分頁，頭像卡片下方。
 *
 * 時裝 = 整套造型（每套有男生版與女生版，各 4 個角度的設定圖）：wardrobe/img/<套裝>_m.webp、_f.webp
 *   每張圖是 4 格橫排（正面、斜側、背面、側面），每格 410×575。360° 用 6 個角度：正面、右前、右側、背面、左側、左前（斜側／側面視需要左右翻轉）。
 * 配件（髮型、帽子、外套、鞋子、手持物…）來自各套裝，標示「男生／女生／男女共用」。
 *   切換男生／女生後，只會看到該性別能穿的時裝（含男女共用）。目前點配件 = 換上它所屬的整套（設定圖是整套畫的）。
 *
 * 玩家資料：p.wd = { g: "m"|"f", cur: 套裝 id, own: { 套裝 id: 1 }, pt: { 套裝 id: { 裝備格 id: 1 } } }，隨 mf-player-v1 同步雲端。
 *   own：整套擁有（預設背包客、舊版整套兌換）；pt：分部位購買的紀錄，目前性別需要的部位都買齊＝擁有。
 * 髮型（只有元素導師的 3D 角色能換）：p.wd.hs = { m: 款式, f: 款式, own: { 款式: 1 } }，空＝原本髮型；買一次，同性別的五套導師共用。
 * 兌換：用智慧星星 p.stars（測試模式免費）。兌換一次，男生版與女生版都會收進衣櫥。
 *
 * 版面（2026-12-25）：人物固定在上方，左右六個欄位（頭飾、眼飾、髮型、主武器、副武器、套裝）；點欄位，下方橫排換成該類選項，最下面是操作按鈕。
 *
 * 用法（index.html）：
 *   MFWardrobe.init({ getP, save, testMode, toast, log, onChange });
 *   renderMe 裡放 MFWardrobe.html()，pdBody.innerHTML 之後呼叫 MFWardrobe.mount(pdBody)。
 */
(function (global) {
  "use strict";
  var VER = "17";
  var BASE = (function () { var s = document.currentScript && document.currentScript.src; return s ? s.replace(/[^/]*$/, "") : "wardrobe/"; })();

  // 套裝：id、名稱、分類、價格（智慧星星）、g：MF＝分男女版、U＝男女共用；d：男／女的［斜側、側面］臉朝右＝1、朝左＝-1
  var OUT = [
    { id: "bp", zh: "背包客", cat: "冒險", price: 0, g: "MF", d: [[1, -1], [1, -1]], c3d: { m: "boy-ai", f: "girl-ai" } },
    { id: "yoga", zh: "瑜伽運動", cat: "運動", price: 90, g: "MF", d: [[-1, 1], [-1, 1]], c3d: { m: "yoga-boy", f: "yoga-girl" }, any: 1, noEye: 1 },
    { id: "ball", zh: "籃球健將", cat: "運動", price: 100, g: "MF", d: [[1, -1], [-1, 1]], c3d: { m: "ball-boy", f: "ball-girl" }, any: 1 },
    { id: "story", zh: "冬日說書人", cat: "休閒", price: 120, g: "MF", d: [[-1, 1], [1, -1]], c3d: { m: "story-boy", f: "story-girl" }, any: 1 },
    { id: "swim", zh: "夏日泳裝", cat: "休閒", price: 110, g: "MF", d: [[-1, 1], [-1, 1]], c3d: { m: "swim-boy", f: "swim-girl" }, any: 1, bagHand: 1 },
    { id: "school", zh: "校園制服", cat: "學院", price: 60, g: "MF", d: [[-1, -1], [-1, -1]], c3d: { m: "school-boy", f: "school-girl" }, any: 1 },
    { id: "sci", zh: "小小科學家", cat: "學院", price: 120, g: "U", d: [[1, -1], [-1, -1]], c3d: { m: "sci-boy", f: "sci-girl" }, any: 1 },
    { id: "sage", zh: "古風學者", cat: "學院", price: 140, g: "U", d: [[-1, 1], [-1, 1]], c3d: { m: "sage-boy", f: "sage-girl" }, any: 1 },
    { id: "teach", zh: "溫柔老師", cat: "職業", price: 120, g: "MF", d: [[-1, 1], [1, -1]], c3d: { m: "teach-boy", f: "teach-girl" }, any: 1 },
    { id: "biz", zh: "職場菁英", cat: "職業", price: 130, g: "MF", d: [[1, -1], [-1, 1]], c3d: { m: "biz-boy", f: "biz-girl" }, any: 1 },
    { id: "wiz", zh: "星空魔法師", cat: "奇幻", price: 180, g: "MF", d: [[-1, 1], [1, -1]], c3d: { m: "wiz-boy", f: "wiz-girl" }, any: 1 },
    { id: "earth", zh: "地元素導師", cat: "奇幻", price: 300, g: "MF", d: [[1, 1], [1, -1]], c3d: { m: "earth-boy", f: "earth-girl" } },   // c3d：買了之後練習場、3D 學院可以換成的 3D 角色
    { id: "water", zh: "水元素導師", cat: "奇幻", price: 300, g: "MF", d: [[1, 1], [1, -1]], c3d: { m: "water-boy", f: "water-girl" } },
    { id: "fire", zh: "火元素導師", cat: "奇幻", price: 300, g: "MF", d: [[1, 1], [1, -1]], c3d: { m: "fire-boy", f: "fire-girl" } },
    { id: "wind", zh: "風元素導師", cat: "奇幻", price: 300, g: "MF", d: [[1, 1], [1, -1]], c3d: { m: "wind-boy", f: "wind-girl" } },
    { id: "light", zh: "光元素導師", cat: "奇幻", price: 300, g: "MF", d: [[1, 1], [1, -1]], c3d: { m: "light-boy", f: "light-girl" } }
  ];
  var CATS = ["全部", "冒險", "運動", "休閒", "學院", "職業", "奇幻"];
  // 縮圖範圍（以單格 820×1150 為準）
  var RG = { hair: [200, 40, 420, 440], hat: [90, 30, 640, 380], glasses: [250, 240, 320, 180], top: [210, 440, 400, 340], coat: [140, 420, 540, 500], bottom: [230, 740, 360, 380], shoes: [190, 1000, 440, 150], scarf: [210, 390, 400, 300], back: [150, 380, 520, 540], L: [0, 340, 430, 560], R: [390, 340, 430, 560], Rlow: [400, 620, 420, 380], whole: [60, 30, 700, 1120], face: [250, 70, 320, 320] };
  // [名稱, 子分類, 適用 U/M/F, 角度, 範圍]
  var PARTS = {
    bp: [["俐落短髮", "hair", "M", 0, "hair"], ["自然長髮", "hair", "F", 0, "hair"], ["背包客外套", "coat", "M", 0, "coat"], ["背包客連帽外套", "coat", "F", 0, "coat"], ["咖啡工作褲", "bottom", "U", 0, "bottom"], ["登山背包", "bag", "U", 2, "back"], ["登山靴", "shoes", "U", 0, "shoes"], ["黃金指南針", "held", "U", 3, "L"]],
    yoga: [["運動連帽外套", "coat", "U", 0, "coat"], ["灰色 T 恤", "top", "M", 0, "top"], ["灰色運動背心", "top", "F", 0, "top"], ["黑色運動長褲", "bottom", "U", 0, "bottom"], ["灰色休閒鞋", "shoes", "U", 0, "shoes"], ["瑜伽墊", "bag", "U", 0, "Rlow"], ["運動水壺", "held", "U", 0, "L"], ["圓框眼鏡", "glasses", "U", 0, "glasses"]],
    ball: [["藍色運動 T 恤", "top", "M", 0, "top"], ["藍白拉克蘭上衣", "top", "F", 0, "top"], ["黑色運動短褲", "bottom", "M", 0, "bottom"], ["深藍運動短褲", "bottom", "F", 0, "bottom"], ["藍色籃球鞋", "shoes", "U", 0, "shoes"], ["籃球", "held", "U", 0, "R"], ["運動手錶", "watch", "U", 0, "R"], ["活力馬尾", "hair", "F", 1, "hair"]],
    story: [["格紋圍巾", "scarf", "U", 0, "scarf"], ["米白針織外套", "coat", "U", 0, "coat"], ["淺藍襯衫", "top", "U", 0, "top"], ["咖啡西裝褲", "bottom", "M", 0, "bottom"], ["咖啡長裙", "bottom", "F", 0, "bottom"], ["綁帶皮鞋", "shoes", "M", 0, "shoes"], ["咖啡娃娃鞋", "shoes", "F", 0, "shoes"], ["帆布郵差包", "bag", "U", 2, "back"], ["復古提燈", "held", "U", 0, "R"], ["心形繪本", "book", "U", 0, "L"]],
    swim: [["草帽＋太陽眼鏡", "hat", "U", 0, "hat"], ["夏威夷襯衫", "top", "M", 0, "coat"], ["條紋泳褲", "bottom", "M", 0, "bottom"], ["條紋連身泳裝", "top", "F", 0, "top"], ["白色紗裙", "bottom", "F", 0, "bottom"], ["沙灘拖鞋", "shoes", "U", 0, "shoes"], ["草編提籃", "bag", "U", 0, "Rlow"], ["椰子飲料", "held", "U", 0, "L"]],
    school: [["校徽短袖襯衫", "top", "M", 0, "top"], ["紅領結白襯衫", "top", "F", 0, "top"], ["深藍短褲", "bottom", "M", 0, "bottom"], ["深藍百褶裙", "bottom", "F", 0, "bottom"], ["深藍書包", "bag", "U", 2, "back"], ["白色帆布鞋", "shoes", "M", 0, "shoes"], ["咖啡皮鞋＋白襪", "shoes", "F", 0, "shoes"]],
    sci: [["白色實驗袍", "coat", "U", 0, "coat"], ["卡其長褲", "bottom", "U", 0, "bottom"], ["白色球鞋", "shoes", "U", 0, "shoes"], ["錐形燒瓶", "held", "U", 0, "L"], ["原子科學書", "book", "U", 0, "R"]],
    sage: [["古風學者長袍", "coat", "U", 0, "coat"], ["古風長褲", "bottom", "U", 0, "bottom"], ["古風布鞋", "shoes", "U", 0, "shoes"], ["皮革書包", "bag", "U", 0, "Rlow"], ["古董鑰匙", "held", "U", 0, "L"], ["古籍", "book", "U", 0, "R"]],
    teach: [["卡其西裝外套", "coat", "M", 0, "coat"], ["卡其針織外套", "coat", "F", 0, "coat"], ["白色上衣", "top", "U", 0, "top"], ["咖啡九分褲", "bottom", "M", 0, "bottom"], ["咖啡百褶裙", "bottom", "F", 0, "bottom"], ["咖啡樂福鞋", "shoes", "M", 0, "shoes"], ["圓頭平底鞋", "shoes", "F", 0, "shoes"], ["指讀棒", "held", "U", 0, "R"], ["綠色課本", "book", "U", 0, "L"]],
    biz: [["深藍西裝外套", "coat", "U", 0, "coat"], ["白襯衫", "top", "U", 0, "top"], ["藍色斜紋領帶", "scarf", "M", 0, "scarf"], ["西裝長褲", "bottom", "U", 0, "bottom"], ["咖啡皮鞋", "shoes", "M", 0, "shoes"], ["黑色低跟鞋", "shoes", "F", 0, "shoes"], ["銀色筆電", "held", "U", 0, "L"]],
    wiz: [["星空法袍", "coat", "M", 0, "whole"], ["星空法袍（長裙版）", "coat", "F", 0, "whole"], ["星芒水晶杖", "held", "M", 0, "R"], ["星星法杖", "held", "F", 0, "R"], ["魔法書", "book", "U", 0, "L"], ["黑色長靴", "shoes", "M", 0, "shoes"], ["咖啡平底鞋", "shoes", "F", 0, "shoes"], ["圓框眼鏡", "glasses", "M", 0, "glasses"]],
    earth: [["地元素絨布斗篷", "coat", "M", 0, "whole"], ["地元素斗篷（長裙版）", "coat", "F", 0, "whole"], ["大地水晶杖", "held", "U", 0, "R"], ["大地魔法書", "book", "U", 0, "L"], ["黑色長靴", "shoes", "M", 0, "shoes"], ["咖啡平底鞋", "shoes", "F", 0, "shoes"]],
    water: [["水元素絨布斗篷", "coat", "M", 0, "whole"], ["水元素斗篷（長裙版）", "coat", "F", 0, "whole"], ["水滴水晶杖", "held", "U", 0, "R"], ["水之魔法書", "book", "U", 0, "L"], ["藍綠長靴", "shoes", "M", 0, "shoes"], ["咖啡平底鞋", "shoes", "F", 0, "shoes"]],
    fire: [["火元素絨布斗篷", "coat", "M", 0, "whole"], ["火元素斗篷（長裙版）", "coat", "F", 0, "whole"], ["烈焰星芒杖", "held", "U", 0, "R"], ["火焰魔法書", "book", "U", 0, "L"], ["黑色長靴", "shoes", "M", 0, "shoes"], ["咖啡平底鞋", "shoes", "F", 0, "shoes"]],
    wind: [["風元素絨布斗篷", "coat", "M", 0, "whole"], ["風元素斗篷（長裙版）", "coat", "F", 0, "whole"], ["風翼水晶杖", "held", "U", 0, "R"], ["風之魔法書", "book", "U", 0, "L"], ["灰色長靴", "shoes", "M", 0, "shoes"], ["咖啡平底鞋", "shoes", "F", 0, "shoes"]],
    light: [["光元素絨布斗篷", "coat", "M", 0, "whole"], ["光元素絨布斗篷（女版）", "coat", "F", 0, "whole"], ["光明水晶杖", "held", "U", 0, "R"], ["光之魔法書", "book", "U", 0, "L"], ["咖啡長靴", "shoes", "U", 0, "shoes"]]
  };
  var GROUPS = [
    { id: "head", zh: "頭部裝備", side: "L", subs: [["髮型", "hair"], ["帽子", "hat"], ["眼鏡", "glasses"]] },
    { id: "body", zh: "身體服裝", side: "L", subs: [["外套", "coat"], ["上衣", "top"], ["褲子・裙子", "bottom"]] },
    { id: "acc", zh: "隨身配件", side: "L", subs: [["背包", "bag"], ["圍巾・領帶", "scarf"], ["披風", "cape"], ["翅膀", "wings"]] },
    { id: "limb", zh: "手腳裝備", side: "R", subs: [["鞋子", "shoes"], ["手錶", "watch"], ["手套", "gloves"]] },
    { id: "hand", zh: "手飾", side: "R", subs: [["手持道具", "held"], ["書本", "book"]] }
  ];
  var ANG = [["正面", 0], ["右前方", 60], ["右側", 120], ["背面", 180], ["左側", 240], ["左前方", 300]];

  var H = { openShop: null, getP: null, save: function () {}, testMode: function () { return false; }, toast: function (m) { try { alert(m); } catch (e) {} }, log: function () {}, onChange: function () {} };
  var S = { slot: "set", hp: null, ep: null, frame: 0, auto: true, try: null, msg: "", timer: 0, last: 0, root: null };

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function outOf(id) { for (var i = 0; i < OUT.length; i++) if (OUT[i].id === id) return OUT[i]; return OUT[0]; }
  function wd(p) {
    if (!p.wd || typeof p.wd !== "object") p.wd = {};
    if (p.wd.g !== "m" && p.wd.g !== "f") p.wd.g = "m";
    if (!p.wd.own || typeof p.wd.own !== "object") p.wd.own = {};
    p.wd.own.bp = 1;
    if ("col" in p.wd) { delete p.wd.col; S.dirty = true; }   // 調色盤功能已移除：清掉舊的配色設定（存檔後雲端也會一起移除）
    if ("hair" in p.wd) { delete p.wd.hair; S.dirty = true; }   // 換髮型功能已移除：清掉舊的髮型設定
    if (!PARTS[p.wd.cur]) p.wd.cur = "bp";
    return p.wd;
  }
  // 擁有＝整套兌換過（預設背包客、舊版整套兌換），或是目前性別需要的部位都買齊了
  function owns(p, id, g) { var w = wd(p), gs = needG(id, g || w.g); return !!w.own[id] || (gs.length > 0 && gs.every(function (G) { return hasPart(p, id, G.id); })); }
  // ---- 分部位購買：每套依裝備格（頭部裝備、身體服裝、隨身配件、手腳裝備、手飾）分開購買，買齊才解鎖 360° 轉動
  function partsFor(id, g) { return PARTS[id].map(function (x, k) { return x.concat([k]); }).filter(function (x) { return fits(x[2], g) && !((x[1] === "hair" || x[1] === "hat") && outOf(id).c3d) && !(x[1] === "glasses" && outOf(id).noEye); }); }   // 有 3D 角色的套裝髮型、帽子另外選；noEye＝3D 角色沒有含眼鏡（眼飾另外選），都不當部位賣
  function needG(id, g) {   // 這套在這個性別有裝備的格子
    var ps = partsFor(id, g);
    return GROUPS.filter(function (G) { var keys = G.subs.map(function (q) { return q[1]; }); return ps.some(function (x) { return keys.indexOf(x[1]) >= 0; }); });
  }
  function partPrice(id, g, gid) {   // 整套價格平均分到各部位，餘數加在前面幾個部位，合計等於整套價格
    var gs = needG(id, g), n = gs.length, pr = outOf(id).price; if (!n) return 0;
    var i = 0; for (; i < n; i++) if (gs[i].id === gid) break;
    return Math.floor(pr / n) + (i < pr % n ? 1 : 0);
  }
  function hasPart(p, id, gid) { var w = wd(p); return !!w.own[id] || !!(w.pt && w.pt[id] && w.pt[id][gid]); }
  function progress(p, id, g) { var gs = needG(id, g); return [gs.filter(function (G) { return hasPart(p, id, G.id); }).length, gs.length]; }
  function src(id, g) { return BASE + "img/" + id + "_" + g + ".webp?v=" + VER; }
  function fits(pg, g) { return pg === "U" || (pg === "M" && g === "m") || (pg === "F" && g === "f"); }
  // 縮圖：預先裁好的縮圖集 img/thumbs_<m|f>.webp（每格 152×152、每列 10 格），順序＝每套［全身、臉、該性別可穿的配件…］
  //   只載入一張小圖，不必為了縮圖把 11 張四視角大圖都解碼（手機記憶體不足會造成網頁閃退）
  var TS = 152, TCOLS = 10, ATL = { m: {}, f: {} }, AROWS = { m: 0, f: 0 };
  ["m", "f"].forEach(function (g) {
    var i = 0;
    OUT.forEach(function (o) {
      ATL[g][o.id + "|whole"] = i++; ATL[g][o.id + "|face"] = i++;
      PARTS[o.id].forEach(function (pt, k) { if (fits(pt[2], g)) ATL[g][o.id + "|" + k] = i++; });
    });
    AROWS[g] = Math.ceil(i / TCOLS);
  });
  function thumb(id, g, key, size, alt) {
    var i = ATL[g][id + "|" + key]; if (i == null) i = ATL[g][id + "|whole"];
    var k = size / TS, st = "width:" + (TS * TCOLS * k).toFixed(1) + "px;height:" + (TS * AROWS[g] * k).toFixed(1) + "px;left:-" + ((i % TCOLS) * size) + "px;top:-" + (Math.floor(i / TCOLS) * size) + "px";
    return '<span class="wd-th" style="width:' + size + "px;height:" + size + 'px"><img src="' + BASE + "img/thumbs_" + g + ".webp?v=" + VER + '" alt="' + esc(alt || "") + '" style="' + st + '" decoding="async" draggable="false"></span>';
  }
  function shown(p) { return S.try || wd(p).cur; }   // 舞台上顯示的套裝（試穿優先）
  // 舞台圖用 CSS 背景只顯示四格中的一格：背景不會畫到框外，iOS Safari 也不會露出相鄰角度的殘影
  function bgx(i) { return (i * 100 / 3).toFixed(4) + "%"; }
  function seq(o, g) {
    var d = o.d[g === "m" ? 0 : 1];
    return [[0, 0], [1, d[0] !== 1], [3, d[1] !== 1], [2, 0], [3, d[1] !== -1], [1, d[0] !== -1]];
  }

  // ---- 預先拍好的 3D 角色圖（img/r/<套裝>_<m|f>_<base|髮型>.webp，6×2 格＝12 個角度，每格 300×584）：試衣間看到的就是遊戲裡的樣子
  //   有拍的才列在 SHOT；沒列到的套裝照舊用四視角設定圖。重拍：角色、髮型、道具有改時要一起重做
  var SHOT = {}, SVER = "5";
  ["earth", "water", "fire", "wind", "light", "wiz", "sage", "biz", "school", "teach", "sci", "story", "ball", "yoga", "swim", "bp"].forEach(function (k) { SHOT[k + "_m"] = SHOT[k + "_f"] = 1; });
  var ANG12 = ["正面", "右前方", "右前方", "右側", "右後方", "右後方", "背面", "左後方", "左後方", "左側", "左前方", "左前方"].map(function (n, i) { return [n, i * 30]; });
  // 抬頭挺胸站姿的套裝（models.js 的 style.stance）：頭比導師高、也比較正，頭飾用另一組 head_s_…，眼鏡與頭飾的疊圖位置往上移（wardrobe.css 的 .s）。新套裝用這個站姿時要加進來
  var STAND = { biz: 1, school: 1, teach: 1, sci: 1, story: 1, ball: 1, yoga: 1, swim: 1, bp: 1 };
  function isShot(id, g) { return !!SHOT[id + "_" + g]; }
  function shotSrc(id, g, hair) { return BASE + "img/r/" + id + "_" + g + "_" + (hair || "base") + ".webp?v=" + SVER; }
  /** 小圖：有拍 3D 圖的套裝用 img/r/…_thumb.webp（三格：全身、主武器、副武器），其他用縮圖集 */
  function pic(id, g, key, size, slotId) {
    var k = { set: 0, main: 1, side: 2 }[slotId];
    if (k == null || !isShot(id, g)) return thumb(id, g, key, size, "");
    return '<i class="wd-th" aria-hidden="true" style="width:' + size + "px;height:" + size + "px;background:url('" + BASE + "img/r/" + id + "_" + g + "_thumb.webp?v=" + SVER + "') " + k * 50 + '% 0/300% 100%"></i>';
  }
  function angs(id, g) { return isShot(id, g) ? ANG12 : ANG; }
  /** 舞台上要顯示的圖與格子 */
  function view(p) {
    var g = wd(p).g, id = shown(p), A = angs(id, g), n = A.length, f = (S.frame % n + n) % n;
    if (isShot(id, g)) { var hr = S.hp != null && canHair(p) ? S.hp : hairCur(p, g), en = canHair(p) ? eyeNow(p) : "", ht = hatNow(p, g), er = (eyeIdx(en) - 1) * 2 + (f / 6 | 0), rows = (EYE.length - 1) * 2;
      return { eye: en ? eyeSrc(id, g, hr, ht) : "", epos: (f % 6) * 20 + "% " + er * 100 / (rows - 1) + "%", hpos: (f % 6) * 20 + "% " + (f / 6 | 0) * 100 + "%", src: ht ? hatSrc(id, hr, ht, hatCol(p, ht), g) : shotSrc(id, g, hr), set: id + "_" + g, n: n, a: A[f], size: "600% 200%", pos: (f % 6) * 20 + "% " + (f / 6 | 0) * 100 + "%", flip: false, shot: true }; }
    var q = seq(outOf(id), g)[f]; return { src: src(id, g), n: n, a: A[f], size: "400% 100%", pos: bgx(q[0]) + " 0", flip: !!q[1], shot: false };
  }
  var IMG = {};   // 載好的圖才換上，換髮型時人物不會閃一下消失
  function need1(u, cb) {
    var m = IMG[u]; if (m && m.ok) return cb && cb(true);
    if (!m) { m = IMG[u] = { cb: [], im: new Image() }; m.im.onload = function () { m.ok = true; done(true); }; m.im.onerror = function () { done(false); delete IMG[u]; }; m.im.src = u; }
    if (cb) m.cb.push(cb);
    function done(ok) { var c = m.cb; m.cb = []; c.forEach(function (f) { f(ok); }); }
  }
  /** 一張或疊在一起的多張圖（用 | 隔開，前面的在上層）：全部載好才回報 */
  function needAll(u, cb) { var a = u.split("|"), n = a.length, good = true; a.forEach(function (x) { need1(x, function (ok) { good = good && ok; if (!--n && cb) cb(good); }); }); }
  function ready(u) { return u.split("|").every(function (x) { return IMG[x] && IMG[x].ok; }); }
  function lay(sp, hd, u) { var a = u.split("|"); sp.style.backgroundImage = "url('" + a[0] + "')"; hd.className = "wd-hd" + (/\/head_(s_)?f_/.test(u) ? " f" : "") + (/\/head_s_/.test(u) ? " s" : ""); hd.style.backgroundImage = a[1] ? "url('" + a[1] + "')" : "none"; }   // 身體在上、戴頭飾的頭在下
  /** 只留最近用到的幾張圖，其他放掉（小記憶體手機連續試戴、換色才不會累積） */
  function trim(u) { u.split("|").forEach(function (x) { var m = IMG[x]; if (m) { delete IMG[x]; IMG[x] = m; } }); Object.keys(IMG).slice(0, -6).forEach(function (k) { if (IMG[k].ok) delete IMG[k]; }); }
  function paint() {
    var el = S.root && S.root.querySelector("#wd-card .wd-fig"), p = H.getP && H.getP(); if (!el || !p) return;
    var v = view(p), fr = el.firstChild, hd = fr.firstChild, sp = hd.nextSibling;
    el.classList.toggle("shot", v.shot); fr.classList.toggle("flip", v.flip);
    sp.style.backgroundSize = v.size; sp.style.backgroundPosition = v.pos; hd.style.backgroundPosition = v.hpos || "0 0";
    el.setAttribute("aria-label", figLab(p, v));
    var gl = fr.lastChild; gl.style.backgroundPosition = v.epos || "0 0";
    if (!v.eye) { gl.style.backgroundImage = "none"; gl.dataset.u = ""; }
    else if (gl.dataset.u !== v.eye) {   // 角色圖和眼鏡疊圖都載好才顯示，避免眼鏡浮在舊髮型上
      gl.style.backgroundImage = "none"; gl.dataset.u = "";
      need1(v.eye, function (ok) { if (!ok) { gl.dataset.u = ""; return; } needAll(v.src, function () { var q = H.getP(), n = S.root && S.root.querySelector("#wd-card .wd-gl"); if (n !== gl || !q || view(q).eye !== v.eye) return; gl.dataset.u = v.eye; gl.className = "wd-gl" + (/\/g\/(\w+?)_/.test(v.eye) && STAND[RegExp.$1] ? " s" : ""); gl.style.backgroundImage = "url('" + v.eye + "')"; }); });
    }
    if (sp.dataset.u === v.src) return;
    var put = function () { sp.dataset.u = v.src; lay(sp, hd, v.src); trim(v.src + (v.eye ? "|" + v.eye : "")); el.classList.remove("load"); S.lastSrc = v.src; S.lastSet = v.set; };
    if (ready(v.src)) return put();
    // 同一套換髮型：先留著原本的圖；換成別套：先空著，避免舊圖用錯格子
    if (S.lastSrc && v.shot && S.lastSet === v.set) lay(sp, hd, S.lastSrc); else sp.style.backgroundImage = hd.style.backgroundImage = "none";
    el.classList.add("load");
    needAll(v.src, function (ok) { var now = S.root && S.root.querySelector("#wd-card .wd-sp"), q = H.getP(); if (now !== sp || view(q).src !== v.src) return; if (ok) put(); else { el.classList.remove("load"); S.msg = "圖片載入失敗，請檢查網路後再點一次"; var t = S.root.querySelector("#wd-card .wd-tip"); if (t) t.textContent = S.msg; } });
  }
  /** 造型代號「套裝_性別|髮型|眼飾|頭飾|頭飾顏色」：同步給夥伴看（chat/look.sql），不含試穿中的東西 */
  function lookCode(p) {
    var w = wd(p), g = w.g, t = isShot(w.cur, g) && !!outOf(w.cur).c3d && hasTutor(p, g), ht = t ? hatCur(p) : "";
    return w.cur + "_" + g + (t ? "|" + hairCur(p, g) + "|" + eyeCur(p) + "|" + ht + "|" + (ht ? hatColOf(p, ht) : "") : "");
  }
  function readLook(c) {   // 看不懂的代號（例如對方的版本比較新）回傳 null
    var a = String(c || "").split("|"), m = /^([a-z]+)_([mf])$/.exec(a[0]); if (!m || !OUT.some(function (o) { return o.id === m[1]; })) return null;
    var L = { id: m[1], g: m[2], hair: "", eye: "", hat: "", col: 0 }, d; if (!isShot(L.id, L.g)) return L;
    if (a[1] && hairDef(L.g, a[1])) L.hair = a[1];
    if (a[2] && eyeDef(a[2])) L.eye = a[2];
    if (a[3] && hatIdx(a[3], L.g)) { d = hatDef(a[3]); L.hat = a[3]; L.col = d[3] && d[3][+a[4]] ? +a[4] : 0; }
    return L;
  }
  /** 靜態的正面全身圖（排行榜頒獎台、夥伴合照）：傳玩家存檔或造型代號；看不懂的代號回傳空字串。版面由使用的地方決定 */
  function figure(p) {
    function im(c, u, pos, size) { return '<i class="' + c + '" style="background-image:url(\'' + u + "');background-position:" + pos + (size ? ";background-size:" + size : "") + '"></i>'; }
    var L = readLook(typeof p === "string" ? p : lookCode(p)); if (!L) return "";
    if (!isShot(L.id, L.g)) { var q = seq(outOf(L.id), L.g)[0]; return '<span class="wd-fig"><span class="wd-fr' + (q[1] ? " flip" : "") + '">' + im("wd-sp", src(L.id, L.g), bgx(q[0]) + " 0") + "</span></span>"; }
    var a = (L.hat ? hatSrc(L.id, L.hair, L.hat, L.col, L.g) : shotSrc(L.id, L.g, L.hair)).split("|"), st = STAND[L.id] ? " s" : "";
    return '<span class="wd-fig shot"><span class="wd-fr">' + (a[1] ? im("wd-hd" + (L.g === "f" ? " f" : "") + st, a[1], "0% 0%") : "") + im("wd-sp", a[0], "0% 0%", "600% 200%") +
      (L.eye && eyeIdx(L.eye) ? im("wd-gl" + st, eyeSrc(L.id, L.g, L.hair, L.hat), "0% " + (eyeIdx(L.eye) - 1) * 200 / ((EYE.length - 1) * 2 - 1) + "%") : "") + "</span></span>";
  }
  /** 小頭像（夥伴名單）：用縮圖，名單很長也不會載入大圖 */
  function face(c) { var L = readLook(c); return L ? pic(L.id, L.g, "whole", 100, "set") : ""; }
  function figLab(p, v) { return outOf(shown(p)).zh + "，" + v.a[0]; }

  // ---- 髮型（元素導師的 3D 角色專用，character/js/Hair.js）：擁有任一套該性別的導師就能換；每人免費一款，其他每款 50 智慧星星
  var HPRICE = 50, HAIR = {
    m: [["", "原本髮型"], ["neat", "俐落短髮", 1], ["pomp", "側分油頭"], ["spiky", "尖刺短髮"], ["wavy", "波浪中長髮"]],
    f: [["", "原本髮型"], ["bob", "瀏海鮑伯", 1], ["pony", "馬尾"], ["buns2", "雙丸子"], ["bunslow", "側邊低丸子"]]
  };
  function hsOf(p) { var w = wd(p); if (!w.hs || typeof w.hs !== "object") w.hs = {}; if (!w.hs.own || typeof w.hs.own !== "object") w.hs.own = {}; return w.hs; }
  function hairDef(g, id) { return HAIR[g].filter(function (x) { return x[0] === id; })[0]; }
  function hasTutor(p, g) { return H.testMode() || OUT.some(function (o) { return o.c3d && owns(p, o.id, g); }); }
  function ownsHair(p, g, id) { var d = hairDef(g, id); return !!d && (!id || !!d[2] || !!hsOf(p).own[id]); }
  function hairCur(p, g) { var id = hsOf(p)[g] || ""; return id && ownsHair(p, g, id) && hasTutor(p, g) ? id : ""; }
  function hairQS(p) { if (!p) return ""; var m = hairCur(p, "m"), f = hairCur(p, "f"); return m || f ? (m || "0") + "_" + (f || "0") : ""; }
  // ---- 眼飾（元素導師專用，character/js/Glasses.js）：男女、五套導師共用同一副；圓框免費，其他每款 50 智慧星星。存檔 p.wd.ey = { on, own }
  var EPRICE = 50, EYE = [["", "透明眼鏡", 1], ["round", "圓框眼鏡", 1], ["brow", "復古眉框"], ["aviator", "飛行員墨鏡"], ["tortoise", "玳瑁大圓框"], ["sport", "運動墨鏡"], ["rimless", "無框眼鏡"], ["cat", "貓眼墨鏡"]];
  function eyOf(p) { var w = wd(p); if (!w.ey || typeof w.ey !== "object") w.ey = {}; if (!w.ey.own || typeof w.ey.own !== "object") w.ey.own = {}; return w.ey; }
  function eyeIdx(id) { for (var i = 0; i < EYE.length; i++) if (EYE[i][0] === id) return i; return 0; }
  function eyeDef(id) { return EYE.filter(function (x) { return x[0] === id; })[0]; }
  function ownsEye(p, id) { var d = eyeDef(id); return !!d && (!!d[2] || !!eyOf(p).own[id]); }
  function eyeCur(p) { var id = eyOf(p).on || ""; return id && ownsEye(p, id) ? id : ""; }
  function eyeQS(p) { return p ? eyeCur(p) : ""; }
  function eyeNow(p) { return S.ep != null ? S.ep : eyeCur(p); }   // 舞台上要顯示的（含試戴）
  function wearEye(p, id) {
    var d = eyeDef(id); if (!d || !canHair(p)) return;
    if (!ownsEye(p, id)) { S.ep = id; S.msg = "試戴「" + d[1] + "」中"; return; }
    S.ep = null; eyOf(p).on = id; S.msg = id ? "已戴上「" + d[1] + "」" : "已換回透明眼鏡"; H.save();
  }
  function buyEye(p) {
    var id = S.ep, d = id && eyeDef(id); if (!d || ownsEye(p, id) || !canHair(p)) return;
    var cost = H.testMode() ? 0 : EPRICE;
    if (typeof p.stars !== "number") p.stars = 0;
    if (p.stars < cost) { S.msg = "智慧星星不夠：需要 ⭐ " + cost + "，目前有 ⭐ " + p.stars; return; }
    p.stars -= cost; eyOf(p).own[id] = 1;
    try { H.log(p, "購買眼飾「" + d[1] + "」" + (cost ? "（⭐ −" + cost + "）" : "（測試模式）")); } catch (e) {}
    H.toast("👓 已購買「" + d[1] + "」"); wearEye(p, id);
  }
  function eyeCell(i) { return '<i class="wd-ei" aria-hidden="true" style="background-image:url(\'' + BASE + "img/eye.webp?v=1');background-position:" + (i * 100 / (EYE.length - 1)).toFixed(3) + '% 0"></i>'; }
  /** 眼鏡疊圖：img/r/g/<元素>_<m|f>_<髮型>.webp，每款兩列、每列 6 格（300×80），疊在角色圖每格的 148～228 像素高度（STAND 的套裝是 124～204） */
  function eyeSrc(id, g, hair, hat) { return BASE + "img/r/g/" + id + "_" + g + "_" + (hair || "base") + (hat ? "_hat" : "") + ".webp?v=" + SVER; }
  // ---- 頭飾（元素導師男生六款、女生六款，character/js/Hats.js）：五套導師共用同一頂，每款 50 智慧星星。存檔 p.wd.ht = { on 男生戴的, onf 女生戴的, own, c: { 款式: 顏色編號 } }
  //   預覽圖分層：img/r/h/<元素>_<髮型>.webp（身體，頭的位置挖空）疊在 img/r/h/head_<髮型>_<頭飾>_<顏色>.webp 上（每格 300×206，對應角色圖 54～260 像素高度）；戴頭飾時法杖握得較低，眼鏡疊圖用 …_hat.webp
  //   女生的頭飾不改變頭髮，所以反過來：整個人 <元素>_f_<髮型>.webp 在下，頭飾 head_f_<髮型>_<頭飾>_<顏色>.webp 疊在上面
  var TPRICE = 50, HATM = [["", "不戴頭飾", 1],   // 第四欄：四種顏色 [名稱, 色票]（買一頂四色都能換），順序和 Hats.js 的 alt 一致
    ["fedora", "紳士帽", 0, [["原色", "#8a6a56"], ["炭灰", "#45474d"], ["藏青", "#3d5078"], ["酒紅", "#7d373c"]]],
    ["cap", "山形棒球帽", 0, [["原色", "#2f6a50"], ["藏青", "#344c7c"], ["紅", "#c04345"], ["黑", "#2b2c30"]]],
    ["beanie", "羅紋毛線帽", 0, [["原色", "#6b6a70"], ["芥末黃", "#cf9c38"], ["藏青", "#3d5580"], ["磚紅", "#a04645"]]],
    ["straw", "草編紳士帽", 0, [["原色", "#e0c38f,#3a2f29"], ["藍帶", "#e0c38f,#2f467a"], ["紅帶", "#e0c38f,#a8383a"], ["米白綠帶", "#f1e9d8,#2f6a50"]]],
    ["beret", "貝雷帽", 0, [["原色", "#2a3764"], ["酒紅", "#9c363c"], ["黑", "#2b2c30"], ["橄欖綠", "#5a6b45"]]],
    ["headband", "運動頭帶", 0, [["原色", "#333130"], ["紅", "#c04345"], ["藍", "#365a9a"], ["白", "#ece8e0"]]]];
  var HATF = [["", "不戴頭飾", 1],
    ["scarf", "扭結髮帶", 0, [["湖水綠", "#5f9a9a"], ["珊瑚紅", "#cf7681"], ["藏青", "#46557f"], ["芥末黃", "#d9ab4c"]]],
    ["wreath", "花環", 0, [["粉白", "#f0a9b4,#f6ecd8"], ["淡紫", "#9d8fd6,#cdb8ea"], ["白藍", "#ffffff,#9cc4e6"], ["橘黃", "#e5744f,#f6c15a"]]],
    ["pearl", "珍珠髮箍", 0, [["象牙白", "#faf3ea"], ["粉", "#f3b9c5"], ["霧藍", "#a9bfe0"], ["黑珍珠", "#46424e"]]],
    ["ribbon", "蝴蝶結髮箍", 0, [["莓紅", "#d9576b"], ["粉", "#f3a9bd"], ["藏青", "#3e5590"], ["米白", "#f0e8da"]]],
    ["catear", "貓耳髮箍", 0, [["黑灰", "#4a4450,#f2b3bd"], ["奶油白", "#f3ece2,#f5bfc6"], ["橘棕", "#d08a4e,#f8dcc0"], ["銀灰", "#9a97a3,#e9c6d2"]]],
    ["tiara", "星月寶石冠", 0, [["金藍", "#e5bd62,#3f7fd0"], ["銀紫", "#dfe3ea,#8b5fd0"], ["玫瑰金", "#e6ab94,#e0567d"], ["金綠", "#e5bd62,#2f9e6b"]]]];
  function hats(g) { return g === "f" ? HATF : HATM; }
  function htOf(p) { var w = wd(p); if (!w.ht || typeof w.ht !== "object") w.ht = {}; if (!w.ht.own || typeof w.ht.own !== "object") w.ht.own = {}; return w.ht; }
  function hatIdx(id, g) { var L = hats(g); for (var i = 0; i < L.length; i++) if (L[i][0] === id) return i; return 0; }
  function hatDef(id) { return HATM.concat(HATF).filter(function (x) { return x[0] === id; })[0]; }
  function ownsHat(p, id) { var d = hatDef(id); return !!d && (!!d[2] || !!htOf(p).own[id]); }
  function hatKey(p) { return wd(p).g === "f" ? "onf" : "on"; }
  function hatCur(p) { var id = htOf(p)[hatKey(p)] || ""; return id && ownsHat(p, id) ? id : ""; }
  function hatColOf(p, id) { var d = hatDef(id), c = htOf(p).c, n = c && c[id] | 0; return d && d[3] && d[3][n] ? n : 0; }
  function hatCol(p, id) { return S.tp === id && S.tc != null ? S.tc : hatColOf(p, id); }                       // 舞台上的顏色（含試色）
  function hatQS(p) { var id = p ? hatCur(p) : "", n = id ? hatColOf(p, id) : 0; return id + (n ? "." + n : ""); }
  function saveCol(p, id, n) { var t = htOf(p); if (!t.c || typeof t.c !== "object") t.c = {}; if (n) t.c[id] = n; else delete t.c[id]; }
  function pickCol(p, n) {
    var id = hatNow(p, wd(p).g), d = hatDef(id); if (!canHat(p) || !id || !d[3][n]) return;
    if (S.tp != null) { S.tc = n; S.msg = "試戴「" + d[1] + "・" + d[3][n][0] + "」中"; return; }
    saveCol(p, id, n); S.msg = "已換成" + d[3][n][0]; H.save();
  }
  function canHat(p) { return canHair(p); }
  function hatNow(p, g) { return canHair(p) ? (S.tp != null ? S.tp : hatCur(p)) : ""; }   // 舞台上要顯示的（含試戴）
  function hatHead(hair, hat, n, g, st) { return BASE + "img/r/h/head_" + (st ? "s_" : "") + (g === "f" ? "f_" : "") + (hair || "base") + "_" + hat + "_" + n + ".webp?v=" + SVER; }
  function hatSrc(id, hair, hat, n, g) { return BASE + "img/r/h/" + id + (g === "f" ? "_f_" : "_") + (hair || "base") + ".webp?v=" + SVER + "|" + hatHead(hair, hat, n, g, STAND[id]); }
  function hatCell(i, n, g) { return '<i class="wd-ei wd-ti" aria-hidden="true" style="background-image:url(\'' + BASE + "img/hat" + (g === "f" ? "_f" : "") + ".webp?v=1');background-position:" + (i * 100 / (HATM.length - 1)).toFixed(3) + '% ' + (n * 100 / 3).toFixed(3) + '%"></i>'; }
  function wearHat(p, id) {
    var d = hatDef(id); if (!d || !canHat(p)) return;
    if (!ownsHat(p, id)) { if (S.tp !== id) S.tc = null; S.tp = id; S.msg = "試戴「" + d[1] + "」中"; return; }
    S.tp = S.tc = null; htOf(p)[hatKey(p)] = id; S.msg = id ? "已戴上「" + d[1] + "」" : "已拿下頭飾"; H.save();
  }
  function buyHat(p) {
    var id = S.tp, d = id && hatDef(id); if (!d || ownsHat(p, id) || !canHat(p)) return;
    var cost = H.testMode() ? 0 : TPRICE;
    if (typeof p.stars !== "number") p.stars = 0;
    if (p.stars < cost) { S.msg = "智慧星星不夠：需要 ⭐ " + cost + "，目前有 ⭐ " + p.stars; return; }
    p.stars -= cost; htOf(p).own[id] = 1; saveCol(p, id, hatCol(p, id));
    try { H.log(p, "購買頭飾「" + d[1] + "」" + (cost ? "（⭐ −" + cost + "）" : "（測試模式）")); } catch (e) {}
    H.toast("🎩 已購買「" + d[1] + "」"); wearHat(p, id);
  }
  /** 頭飾、髮型、眼飾：拉近頭部、停在正面、先載好圖 */
  function near() { return S.slot === "hair" || S.slot === "eye" || S.slot === "hat"; }

  /** 目前舞台上的角色能不能換髮型（元素導師，而且玩家擁有任一套導師） */
  function canHair(p) { return !!outOf(shown(p)).c3d && hasTutor(p, wd(p).g); }
  function wearHair(p, id) {
    var g = wd(p).g, d = hairDef(g, id); if (!d || !canHair(p)) return;
    if (!ownsHair(p, g, id)) { S.hp = id; S.msg = "試戴「" + d[1] + "」中"; return; }
    S.hp = null; hsOf(p)[g] = id; S.msg = "已換上「" + d[1] + "」"; H.save();
  }
  function buyHair(p) {
    var g = wd(p).g, id = S.hp, d = id && hairDef(g, id); if (!d || ownsHair(p, g, id) || !hasTutor(p, g)) return;
    var cost = H.testMode() ? 0 : HPRICE;
    if (typeof p.stars !== "number") p.stars = 0;
    if (p.stars < cost) { S.msg = "智慧星星不夠：需要 ⭐ " + cost + "，目前有 ⭐ " + p.stars; return; }
    p.stars -= cost; hsOf(p).own[id] = 1;
    try { H.log(p, "購買髮型「" + d[1] + "」" + (cost ? "（⭐ −" + cost + "）" : "（測試模式）")); } catch (e) {}
    H.toast("💇 已購買「" + d[1] + "」"); wearHair(p, id);
  }

  // ---- 人物周圍的六個欄位（2026-12-25）：點欄位，下方橫排就換成該類的選項。
  //   只是顯示分類；商店分部位購買與存檔 p.wd.pt 仍用上面的 GROUPS，不能混用
  var SLOTS = [
    { id: "hat", zh: "頭飾", side: "l", sub: "hat" }, { id: "eye", zh: "眼飾", side: "l", sub: "glasses" }, { id: "hair", zh: "髮型", side: "l", sub: "hair" },
    { id: "main", zh: "主武器", side: "r", sub: "held" }, { id: "side", zh: "副武器", side: "r", sub: "book" }, { id: "set", zh: "套裝", side: "r" }
  ];
  function inSlot(x, s, id) { return x[1] === s.sub || s.id === "side" && x[1] === "bag" && !!outOf(id).bagHand; }   // bagHand：提包拿在手上（夏日泳裝的提籃），穿搭畫面放在副武器；商店仍算隨身配件
  var ICO = {
    hat: '<path d="M4 17h16M6 17l-1.500-9 4.500 3.500L12 6l3 5.500L19.500 8 18 17"/>',
    eye: '<circle cx="7" cy="13" r="3.500"/><circle cx="17" cy="13" r="3.500"/><path d="M10.500 12.500q1.500-1.200 3 0M3.500 12l1-4M20.500 12l-1-4"/>',
    hair: '<path d="M5 14c-1-7 3-10 7-10s8 3 7 10M5 14c2-1 3-3 3.500-5 2 2 6 3 10.500 5"/>',
    main: '<path d="M5 20L16 9M16 4l1.200 2.800L20 8l-2.800 1.200L16 12l-1.200-2.800L12 8l2.800-1.200z"/>',
    side: '<path d="M5 5.500A2.500 2.500 0 0 1 7.500 3H19v15H7.500A2.500 2.500 0 0 0 5 20.500zM5 20.500A2.500 2.500 0 0 0 7.500 21H19M9 7.500h6"/>',
    set: '<path d="M8 4l4 2 4-2 5 4-2.500 3.500L17 10.500V20H7v-9.500l-1.500 1L3 8z"/>'
  };
  function ico(id) { return '<svg class="wd-ic" viewBox="0 0 24 24" aria-hidden="true">' + ICO[id] + "</svg>"; }
  function hairCell(g, i) { return '<i class="wd-hi" aria-hidden="true" style="background-image:url(\'' + BASE + "img/hair_" + g + ".webp?v=2');background-position:" + i * 25 + '% 0"></i>'; }
  function hairIdx(g, id) { for (var i = 0; i < HAIR[g].length; i++) if (HAIR[g][i][0] === id) return i; return 0; }

  function html() { return '<div class="wd-card" id="wd-card" aria-label="我的穿搭"></div>'; }

  /** 一張選項卡。st：on＝使用中、pick＝試戴／待購買 */
  function card(act, val, im, name, tag, st) {
    return '<button type="button" class="wd-it' + (st ? " " + st : "") + '" data-wd="' + act + '" data-v="' + val + '" aria-pressed="' + (st === "on" || st === "pick") + '">' + im + "<b>" + esc(name) + "</b><small>" + tag + "</small></button>";
  }
  /** 下方橫排：回傳 { tip 說明, items 選項, act 主要按鈕 } */
  function tray(p, c) {
    var g = c.g, cid = c.cid, o = c.o, r = { tip: "", items: "", act: "" }, free = H.testMode();
    if (c.slot.id === "set") {
      if (!c.full) {   // 試穿中：分部位購買，買齊才能存成造型
        var pg = progress(p, cid, g);
        r.tip = "試穿「" + o.zh + "」：已購 " + pg[0] + "/" + pg[1] + " 個部位，買齊就能換上並轉動";
        r.items = needG(cid, g).map(function (G) {
          var keys = G.subs.map(function (q) { return q[1]; }), ps = c.parts.filter(function (x) { return keys.indexOf(x[1]) >= 0; }), got = hasPart(p, cid, G.id);
          return card(got ? "none" : "pick", G.id, thumb(cid, g, ps[0][5], 60, ""), G.zh, got ? "✓ 已購買" : free ? "免費" : "⭐ " + partPrice(cid, g, G.id), got ? "got" : S.pick === G.id ? "pick" : "");
        }).join("");
        var P = GROUPS.filter(function (G) { return G.id === S.pick; })[0];
        r.act = (P ? '<button type="button" class="wd-buy" data-wd="buy">' + (free ? "免費取得" : "購買　⭐ " + partPrice(cid, g, S.pick)) + "　" + P.zh + "</button>" : "") + '<button type="button" class="wd-cancel" data-wd="untry">取消試穿</button>';
        return r;
      }
      var n = 0;
      OUT.forEach(function (x) {
        var pr = progress(p, x.id, g), ow = owns(p, x.id, g); if (ow) n++;
        if (!ow && !pr[0]) return;   // 只陳列已擁有或已購買部位的套裝；其他到商店「時裝」選購
        var on = x.id === cid, it = card("wear", x.id, pic(x.id, g, "whole", 60, "set"), x.zh, on ? "穿戴中" : ow ? "已擁有" : "已購 " + pr[0] + "/" + pr[1], on ? "on" : "");
        r.items += it;
      });
      r.items += card("shop", "", '<span class="wd-more2" aria-hidden="true">🛍️</span>', "更多套裝", "到商店選購", "add");
      r.tip = "已擁有 " + n + " / " + OUT.length + " 套，點一下就換上";
      return r;
    }
    if (c.slot.id === "hair" && canHair(p)) {
      var cur = hairCur(p, g), sel = S.hp != null ? S.hp : cur;
      r.items = HAIR[g].map(function (x, i) {
        var ow = ownsHair(p, g, x[0]), on = cur === x[0];
        return card("hair", x[0], hairCell(g, i), x[1], on ? "使用中" : ow ? (x[2] ? "免費" : "已擁有") : free ? "免費" : "⭐ " + HPRICE, sel !== x[0] ? "" : on ? "on" : "pick");
      }).join("");
      r.tip = isShot(cid, g) ? "點一下就換上；還沒買的可以先試戴，有 3D 角色的套裝共用" : "這套造型的即時預覽還在製作，換好後進練習場就看得到";
      if (S.hp != null) r.act = '<button type="button" class="wd-buy" data-wd="hbuy">' + (free ? "免費取得" : "購買　⭐ " + HPRICE) + "　" + hairDef(g, S.hp)[1] + '</button><button type="button" class="wd-cancel" data-wd="unhair">取消試戴</button>';
      return r;
    }
    if (c.slot.id === "eye" && canHair(p)) {
      var ec = eyeCur(p), es = eyeNow(p);
      r.items = EYE.map(function (x, i) {
        var ow = ownsEye(p, x[0]), on = ec === x[0];
        return card("eye", x[0], eyeCell(i), x[1], on ? "使用中" : !x[0] ? "不戴眼鏡" : ow ? (x[2] ? "免費" : "已擁有") : free ? "免費" : "⭐ " + EPRICE, es !== x[0] ? "" : on ? "on" : "pick");
      }).join("");
      r.tip = "點一下就戴上；還沒買的可以先試戴，男女、有 3D 角色的套裝共用";
      if (S.ep != null) r.act = '<button type="button" class="wd-buy" data-wd="ebuy">' + (free ? "免費取得" : "購買　⭐ " + EPRICE) + "　" + eyeDef(S.ep)[1] + '</button><button type="button" class="wd-cancel" data-wd="uneye">取消試戴</button>';
      return r;
    }
    if (c.slot.id === "hat" && canHat(p)) {
      var tc = hatCur(p), ts = hatNow(p, g);
      r.items = hats(g).map(function (x, i) {
        var ow = ownsHat(p, x[0]), on = tc === x[0];
        return card("hat", x[0], hatCell(i, x[0] ? hatCol(p, x[0]) : 0, g), x[1], on ? "使用中" : !x[0] ? "拿下頭飾" : ow ? "已擁有" : free ? "免費" : "⭐ " + TPRICE, ts !== x[0] ? "" : on ? "on" : "pick");
      }).join("");
      r.tip = ts ? "買一次，四種顏色都能換" : "點一下就戴上；還沒買的可以先試戴，有 3D 角色的套裝，" + (g === "f" ? "女生" : "男生") + "版共用";
      if (ts) r.cols = '<div class="wd-cols" role="group" aria-label="頭飾顏色">' + hatDef(ts)[3].map(function (q, n) { var u = q[1].split(","); return '<button type="button" data-wd="hcol" data-v="' + n + '" aria-label="' + q[0] + '" title="' + q[0] + '" aria-pressed="' + (n === hatCol(p, ts)) + '"><i style="background:' + (u[1] ? "linear-gradient(" + u[0] + " 50%," + u[1] + " 50%)" : u[0]) + '"></i></button>'; }).join("") + "</div>";
      if (S.tp != null) r.act = '<button type="button" class="wd-buy" data-wd="tbuy">' + (free ? "免費取得" : "購買　⭐ " + TPRICE) + "　" + hatDef(S.tp)[1] + '</button><button type="button" class="wd-cancel" data-wd="unhat">取消試戴</button>';
      return r;
    }
    // 頭飾、眼飾、主副武器（以及非導師的髮型）：目前跟著套裝，之後可以單獨更換
    var ps = c.parts.filter(function (x) { return inSlot(x, c.slot, cid); }), k = c.slot.id;
    r.items = ps.map(function (x) { return card("none", "", pic(cid, g, x[5], 60, k), x[0], "跟著套裝", "on"); }).join("");
    if (k === "hair" || k === "eye" || k === "hat") {
      var t = OUT.filter(function (x) { return x.c3d && owns(p, x.id, g); })[0];
      r.tip = t ? "換上有 3D 角色的套裝（例如元素導師）才能更換" : "擁有任一套 3D 角色套裝（例如元素導師），就能更換" + c.slot.zh;
      r.items += t ? card("wear", t.id, pic(t.id, g, "whole", 60, "set"), t.zh, "換上後挑" + c.slot.zh, "add") : card("shop", "", '<span class="wd-more2" aria-hidden="true">🛍️</span>', "元素導師", "到商店看看", "add");
    } else {
      r.items += '<div class="wd-soon">' + ico(k) + "<b>更多" + c.slot.zh + "</b><small>即將推出</small></div>";
      r.tip = ps.length ? "目前跟著套裝搭配" : "「" + o.zh + "」沒有" + c.slot.zh;
    }
    return r;
  }

  function render() {
    var el = S.root && S.root.querySelector("#wd-card"); if (!el || !H.getP) return;
    var p = H.getP(), w = wd(p), g = w.g, cid = shown(p), o = outOf(cid), full = owns(p, cid, g), need = needG(cid, g);
    if (!full && (!S.pick || !need.some(function (G) { return G.id === S.pick && !hasPart(p, cid, G.id); }))) {
      var nx = need.filter(function (G) { return !hasPart(p, cid, G.id); })[0]; S.pick = nx ? nx.id : null;
    }
    if (!full) { S.frame = 0; S.auto = false; S.slot = "set"; }
    if (!canHair(p)) S.hp = S.ep = S.tp = S.tc = null;
    var c = { g: g, cid: cid, o: o, full: full, parts: partsFor(cid, g), slot: SLOTS.filter(function (s) { return s.id === S.slot; })[0] || SLOTS[5] };
    var T = tray(p, c), bdg = o.g === "U" ? ["男女共用", "u"] : g === "m" ? ["男生版", "m"] : ["女生版", "f"], A = angs(cid, g), a = A[(S.frame % A.length + A.length) % A.length];
    function slot(s) {
      var ps = s.sub ? c.parts.filter(function (x) { return inSlot(x, s, cid); }) : [], tut = s.id === "hair" && canHair(p), eyt = s.id === "eye" && canHair(p), htt = s.id === "hat" && canHat(p), hid = tut ? (S.hp != null ? S.hp : hairCur(p, g)) : "";
      var im = s.id === "set" ? pic(cid, g, "whole", 50, "set") : tut ? hairCell(g, hairIdx(g, hid)) : eyt ? eyeCell(eyeIdx(eyeNow(p))) : htt && hatNow(p, g) ? hatCell(hatIdx(hatNow(p, g), g), hatCol(p, hatNow(p, g)), g) : ps.length ? pic(cid, g, ps[0][5], 50, s.id) : ico(s.id);
      var nm = s.id === "set" ? o.zh : tut ? hairDef(g, hid)[1] : eyt ? eyeDef(eyeNow(p))[1] : htt ? hatDef(hatNow(p, g))[1] : ps.length ? ps.map(function (x) { return x[0]; }).join("、") : "未裝備";
      var empty = s.id !== "set" && !tut && !eyt && !(htt && hatNow(p, g)) && !ps.length;
      return '<button type="button" class="wd-slot' + (c.slot === s ? " on" : "") + (empty ? " empty" : "") + '" data-wd="slot" data-v="' + s.id + '" aria-pressed="' + (c.slot === s) + '" aria-label="' + esc(s.zh + "：" + nm) + '"><span class="wd-sbox">' + im + '</span><span class="wd-sl">' + s.zh + "</span></button>";
    }
    function col(k) { return '<div class="wd-col ' + k + '">' + SLOTS.filter(function (s) { return s.side === k; }).map(slot).join("") + "</div>"; }
    var c3 = full && o.c3d && o.c3d[g], dis = full ? "" : " disabled";
    var act = T.act || '<span class="wd-using">✓ 使用中</span>';
    if (S.hp == null && S.ep == null && S.tp == null && c3) act += '<button type="button" class="wd-go" data-pa="lab-' + c3 + '">進練習場看看</button>';
    // 記住橫排捲動位置與鍵盤焦點，重畫後放回去
    var old = el.querySelector(".wd-row"), sl = old && S.rowOf === S.slot ? old.scrollLeft : null, st = old && S.rowOf === S.slot ? old.scrollTop : null, fo = el.contains(document.activeElement) && document.activeElement.dataset, fk = fo && fo.wd ? [fo.wd, fo.v || ""] : null;
    el.innerHTML = '<div class="wd-head"><button type="button" class="wd-back" data-psub="" aria-label="返回角色">‹</button><h3>我的穿搭</h3>' +
      '<div class="wd-seg" role="group" aria-label="角色性別"><button type="button" data-wd="g" data-v="m"' + (g === "m" ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + '>男生</button><button type="button" data-wd="g" data-v="f"' + (g === "f" ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + ">女生</button></div></div>" +
      '<div class="wd-stage' + (full ? "" : " locked") + (near() && canHair(p) && isShot(cid, g) ? " wd-near" : "") + '"' + (full ? " data-wd-stage" : "") + '><div class="wd-floor" aria-hidden="true"></div>' +
      '<div class="wd-fig" role="img"><div class="wd-fr on"><i class="wd-hd"></i><i class="wd-sp"></i><i class="wd-gl"></i></div></div>' +
      '<div class="wd-name"><span class="wd-b ' + bdg[1] + '">' + bdg[0] + "</span>" + esc(o.zh) + "</div>" + col("l") + col("r") +
      '<div class="wd-nav' + (full ? "" : " off") + '"><button type="button" class="wd-arw" data-wd="turn" data-v="-1" aria-label="往左轉"' + dis + '><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></button>' +
      '<b class="wd-ang">' + (full ? a[0] + "・" + a[1] + "°" : "🔒 買齊後可轉動") + "</b>" +
      '<button type="button" class="wd-arw" data-wd="turn" data-v="1" aria-label="往右轉"' + dis + '><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>' +
      '<button type="button" class="wd-arw wd-auto' + (S.auto ? " on" : "") + '" data-wd="auto" aria-label="自動旋轉" title="自動旋轉" aria-pressed="' + S.auto + '"' + dis + '><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/></svg></button></div></div>' +
      '<div class="wd-tray"><div class="wd-info"><p class="wd-tip" role="status"><b>' + c.slot.zh + "</b>" + esc(S.msg || T.tip) + "</p>" + (T.cols || "") + '</div><div class="wd-row">' + T.items + '</div><div class="wd-act">' + act + "</div></div>";
    var row = el.querySelector(".wd-row"), cur1 = row.querySelector(".on,.pick");
    if (sl != null) row.scrollLeft = sl;
    if (st != null) row.scrollTop = st; else if (cur1) row.scrollTop = cur1.offsetTop - row.clientHeight / 2 + cur1.offsetHeight / 2;   // 橫式全畫面：選項換行排列，上下滑
    if (cur1 && (sl == null || cur1.offsetLeft < row.scrollLeft || cur1.offsetLeft + cur1.offsetWidth > row.scrollLeft + row.clientWidth)) row.scrollLeft = cur1.offsetLeft - row.clientWidth / 2 + cur1.offsetWidth / 2;
    S.rowOf = S.slot;
    if (fk) { var fe = [].filter.call(el.querySelectorAll("[data-wd]"), function (b) { return b.dataset.wd === fk[0] && (b.dataset.v || "") === fk[1]; })[0]; if (fe) fe.focus({ preventScroll: true }); }
    paint();
    if (S.slot === "hair" && canHair(p) && isShot(cid, g)) { if (!hatNow(p, g)) HAIR[g].forEach(function (x) { need1(shotSrc(cid, g, x[0])); }); }   // 打開髮型就先載好其他款，點了立刻換
    if (S.dirty) { S.dirty = false; H.save(); }
  }

  function setFrame(i) {
    var el = S.root && S.root.querySelector("#wd-card"), p = H.getP && H.getP(); if (!el || !p) return;
    var A = angs(shown(p), wd(p).g), n = A.length; S.frame = (i % n + n) % n; paint();
    var b = el.querySelector(".wd-ang"); if (b) b.textContent = A[S.frame][0] + "・" + A[S.frame][1] + "°";
  }
  function syncAuto() { var b = S.root && S.root.querySelector("#wd-card .wd-auto"); if (b) { b.classList.toggle("on", S.auto); b.setAttribute("aria-pressed", String(S.auto)); } }
  function visible() { var el = S.root && S.root.querySelector("#wd-card"); if (!el || !el.isConnected) return false; var d = el.closest("#pdraw"); return !d || (!d.hidden && d.classList.contains("show")); }
  function tick() {
    var el = S.root && S.root.querySelector("#wd-card");
    if (!el) { clearInterval(S.timer); S.timer = 0; return; }
    // 抽屜關閉或切到背景時清空卡片、釋放圖片記憶體；回來時再畫
    var vis = visible() && !document.hidden;
    if (!vis) { if (!S.cleared && el.firstChild) { el.innerHTML = ""; S.cleared = true; S.hp = S.ep = S.tp = S.tc = null; S.msg = ""; IMG = {}; } return; }   // 離開時取消試戴
    if (S.cleared) { S.cleared = false; render(); return; }
    var pp = H.getP && H.getP(); if (pp && !owns(pp, shown(pp))) return;
    if (S.auto && !S.lb && !S.drag && !document.hidden && visible() && Date.now() - S.last > (isShot(shown(pp), wd(pp).g) ? 1000 : 2500)) setFrame(S.frame + 1);
  }

  function wear(p, id) {
    var w = wd(p), o = outOf(id); S.pick = null;
    if (owns(p, id)) { w.cur = id; S.try = null; S.msg = "已換上「" + o.zh + "」"; H.save(); }
    else { S.try = id; S.msg = ""; }
    S.frame = 0;
  }
  // ---- 給商店「時裝」分頁用：一次購買一個或多個部位（星星不夠就整筆不買）
  function buyParts(p, id, gids) {
    var w = wd(p), g = w.g, o = outOf(id), need = needG(id, g);
    if (owns(p, id, g)) return { ok: false, msg: "已經擁有「" + o.zh + "」" };
    var list = need.filter(function (G) { return gids.indexOf(G.id) >= 0 && !hasPart(p, id, G.id); });
    if (!list.length) return { ok: false, msg: "" };
    var free = H.testMode(), cost = free ? 0 : list.reduce(function (t, G) { return t + partPrice(id, g, G.id); }, 0);
    if (typeof p.stars !== "number") p.stars = 0;
    if (p.stars < cost) return { ok: false, msg: "智慧星星不夠：需要 ⭐ " + cost + "，目前有 ⭐ " + p.stars + "。完成迷宮尋寶、記憶星球的關卡可以獲得星星。" };
    p.stars -= cost;
    if (!w.pt || typeof w.pt !== "object") w.pt = {};
    if (!w.pt[id]) w.pt[id] = {};
    list.forEach(function (G) { w.pt[id][G.id] = 1; });
    var names = list.map(function (G) { return G.zh; }).join("、");
    try { H.log(p, "在商店購買時裝「" + o.zh + "」的" + names + (free ? "（測試模式）" : "（⭐ −" + cost + "）")); } catch (e) {}
    var pg = progress(p, id, g), done = owns(p, id, g);
    if (done) { w.cur = id; if (S.try === id) S.try = null; }
    H.save();
    return { ok: true, done: done, cost: cost, msg: done ? "🎉「" + o.zh + "」" + pg[1] + " 個部位都買齊了！已換上，可以到我的穿搭 360° 轉動" : "👕 已購買「" + o.zh + "」的" + names + "（" + pg[0] + "/" + pg[1] + "）" };
  }
  var shopApi = {
    list: function () { return OUT; }, cats: function () { return CATS; },
    gender: function (p) { return wd(p).g; },
    setGender: function (p, g) { wd(p).g = g === "f" ? "f" : "m"; H.save(); },
    current: function (p) { return wd(p).cur; },
    owns: function (p, id) { return owns(p, id); },
    progress: function (p, id) { return progress(p, id, wd(p).g); },
    parts: function (p, id) {   // 這套在目前性別要買的部位：[{ id, zh, items, price, got }]
      var g = wd(p).g, ps = partsFor(id, g);
      return needG(id, g).map(function (G) { var keys = G.subs.map(function (q) { return q[1]; });
        return { id: G.id, zh: G.zh, items: ps.filter(function (x) { return keys.indexOf(x[1]) >= 0; }).map(function (x) { return x[0]; }), price: partPrice(id, g, G.id), got: hasPart(p, id, G.id) }; });
    },
    buy: buyParts,
    wear: function (p, id) { if (!owns(p, id)) return false; wd(p).cur = id; S.try = null; H.save(); return true; },
    img: function (id, g) { return src(id, g); },
    thumb: function (id, g, size, alt) { return thumb(id, g, "whole", size, alt); }
  };
  function buy(p) {
    var w = wd(p), g = w.g, id = shown(p), gid = S.pick; if (!gid || owns(p, id)) return;
    var G = GROUPS.filter(function (q) { return q.id === gid; })[0], o = outOf(id);
    if (!G || hasPart(p, id, gid) || !needG(id, g).some(function (q) { return q.id === gid; })) return;
    var pr = partPrice(id, g, gid), free = H.testMode();
    if (!free) {
      if (typeof p.stars !== "number") p.stars = 0;
      if (p.stars < pr) { S.msg = "智慧星星不夠：「" + G.zh + "」需要 ⭐ " + pr + "，目前有 ⭐ " + p.stars + "。完成迷宮尋寶、記憶星球的關卡可以獲得星星。"; return; }
      p.stars -= pr;
    }
    if (!w.pt || typeof w.pt !== "object") w.pt = {};
    if (!w.pt[id]) w.pt[id] = {};
    w.pt[id][gid] = 1;
    try { H.log(p, "購買時裝「" + o.zh + "」的" + G.zh + (free ? "（測試模式）" : "（⭐ −" + pr + "）")); } catch (e) {}
    var pg = progress(p, id, g); S.pick = null;
    if (owns(p, id)) {
      w.cur = id; S.try = null; S.auto = true; S.last = 0;
      S.msg = "「" + o.zh + "」" + pg[1] + " 個部位都買齊了！已解鎖 360° 轉動，並換上這套造型";
      H.toast("🎉 解鎖「" + o.zh + "」360° 轉動");
    } else {
      S.try = id;
      S.msg = "已購買「" + o.zh + "」的" + G.zh + "（" + pg[0] + "/" + pg[1] + "），再買 " + (pg[1] - pg[0]) + " 個部位就能解鎖 360° 轉動";
      H.toast("👕 已購買" + G.zh + "（" + pg[0] + "/" + pg[1] + "）");
    }
    H.save(); H.onChange();
  }

  function onClick(e) {
    var b = e.target.closest("[data-wd]"); if (!b || !S.root.contains(b)) return;
    e.stopPropagation();
    var p = H.getP(), a = b.dataset.wd, v = b.dataset.v;
    var lockd = !owns(p, shown(p));
    if ((a === "turn" || a === "auto") && lockd) { S.msg = "買齊所有部位才能 360° 轉動"; return render(); }
    if (a === "turn") { S.auto = false; S.last = Date.now(); syncAuto(); return setFrame(S.frame + (+v)); }
    if (a === "none") return;
    if (a === "auto") { S.auto = !S.auto; S.last = 0; syncAuto(); return; }
    S.msg = "";
    if (a === "g") { wd(p).g = v === "f" ? "f" : "m"; H.save(); S.hp = S.ep = S.tp = S.tc = null; S.frame = 0; }
    else if (a === "hair") wearHair(p, v || "");
    else if (a === "hbuy") buyHair(p);
    else if (a === "unhair") S.hp = null;
    else if (a === "eye") wearEye(p, v || "");
    else if (a === "ebuy") buyEye(p);
    else if (a === "uneye") S.ep = null;
    else if (a === "hat") wearHat(p, v || "");
    else if (a === "tbuy") buyHat(p);
    else if (a === "unhat") S.tp = S.tc = null;
    else if (a === "hcol") pickCol(p, v | 0);
    else if (a === "slot") {
      if (lockd && v !== "set") S.msg = "買齊「" + outOf(shown(p)).zh + "」或取消試穿後，才能看其他欄位";
      else {
        var was = near(), hold = S.slot; S.slot = v;
        if (near() && !was) { S.autoWas = S.auto; S.auto = false; S.frame = 0; }   // 挑髮型、眼飾時停在正面，方便比較
        if (!near() && was) { S.auto = !!S.autoWas; S.last = Date.now(); }
        if (hold !== v) S.hp = S.ep = S.tp = S.tc = null;
      }
    }
    else if (a === "shop") { if (H.openShop) H.openShop(); return; }
    else if (a === "wear") { wear(p, v); S.hp = S.ep = S.tp = S.tc = null; }
    else if (a === "untry") { S.try = null; S.frame = 0; }
    else if (a === "buy") { buy(p); }
    else if (a === "pick") { S.pick = v; if (!S.try && !owns(p, shown(p))) S.try = shown(p); }
    render();
  }
  // 拖曳轉動：水平拖曳才轉，垂直仍可捲動
  var drag = null;
  function onDown(e) {
    var st = e.target.closest("[data-wd-stage]"); if (!st || e.target.closest("button")) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, f: S.frame, l: S.frame, h: e.pointerType === "mouse" ? true : null, el: st };
    if (drag.h) { S.drag = true; try { st.setPointerCapture(e.pointerId); } catch (er) {} }
  }
  function onMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (drag.h === null) { if (Math.abs(dx) + Math.abs(dy) < 8) return; drag.h = Math.abs(dx) > Math.abs(dy); if (!drag.h) { drag = null; return; } S.drag = true; try { drag.el.setPointerCapture(e.pointerId); } catch (er) {} }
    if (S.auto) { S.auto = false; syncAuto(); } S.last = Date.now();
    var f = drag.f + Math.round(-dx / 36); if (f !== drag.l) { drag.l = f; setFrame(f); }
    e.preventDefault();
  }
  function onUp(e) { if (drag && e.pointerId === drag.id) { drag = null; S.drag = false; S.last = Date.now(); } }

  function mount(root) {
    if (!root) return;
    if (S.root !== root) {
      S.root = root;
      root.addEventListener("click", onClick);
      root.addEventListener("pointerdown", onDown);
      root.addEventListener("pointermove", onMove, { passive: false });
      root.addEventListener("pointerup", onUp); root.addEventListener("pointercancel", onUp);
    }
    if (!root.querySelector("#wd-card")) { S.lb = false; return; }
    var lb = !!root.querySelector(".lb #wd-card"); if (lb && !S.lb) S.frame = 1; S.lb = lb;   // 角色大廳：進來時面向玩家，不自動旋轉
    S.cleared = false; render();
    if (!S.timer) S.timer = setInterval(tick, 1100);
  }
  function init(o) {
    for (var k in o) if (o[k]) H[k] = o[k];
    // 開站時就清掉目前玩家存檔裡舊的調色盤設定
    setTimeout(function () { try { var p = H.getP && H.getP(); if (p && p.wd && "col" in p.wd) { delete p.wd.col; H.save(); } } catch (e) {} }, 1500);
  }
  /** 目前穿著的套裝與性別（給其他功能用，例如之後換頭像或遊戲角色） */
  // 已擁有的 3D 造型角色（練習場、3D 學院用）：[{ id: "earth-boy", outfit: "earth", g: "m" }, …]；測試模式全部可用
  function chars3d(p) {
    var out = [];
    OUT.forEach(function (o) { if (!o.c3d) return; ["m", "f"].forEach(function (g) { if (o.c3d[g] && (H.testMode() || (p && owns(p, o.id, g)))) out.push({ id: o.c3d[g], outfit: o.id, g: g, name: o.zh, any: !!o.any }); }); });   // any＝不分屬性：五本元素技能書都能用
    return out;
  }
  function current(p) { var w = wd(p); return { id: w.cur, g: w.g, name: outOf(w.cur).zh, img: src(w.cur, w.g) }; }

  global.MFWardrobe = { version: "1.0.0", init: init, html: html, mount: mount, current: current, figure: figure, face: face, lookCode: lookCode, owns: function (p, id, g) { return owns(p, id, g); }, chars3d: chars3d, hairQS: hairQS, eyeQS: eyeQS, hatQS: hatQS, OUTFITS: OUT, PARTS: PARTS, GROUPS: GROUPS, shop: shopApi };
})(window);
