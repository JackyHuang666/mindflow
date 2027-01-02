/* 面板顏色（2026-12-26）：主畫面的面板、選單、按鈕可選七款配色。設定 → 效果設定 → 面板顏色。
   做法：原本的深藍樣式完全不動（＝星夜藍）。選其他款時，讀取頁面現有的樣式規則，依「用途（字／底／線／影）＋深淺＋色相」
   換成主題色，產生一份覆寫樣式 <style id="mf-theme">。所以之後新增的面板照原本深藍寫，六款會自動跟著換。
   加一款：在 T 加一筆（ink、soft、acc 對 s2 的對比要 4.5 以上）。個別修正寫在 extra()。
   不換色：村莊路牌、標題、序章、3D 畫面、技能書說明卡、關懷卡片（SKIP）。練習場、3D 學院在 iframe 內，不受影響。
   存在 mf-theme（跟 mf-font 一樣會隨學員雲端存檔）。用法：MFTheme.set("cream")、MFTheme.get()、MFTheme.LIST */
(function (w) {
  "use strict";
  var d = w.document, KEY = "mf-theme", DEF = "night", cur;
  /* 配色用色彩學的 OKLCH（人眼感受均勻的色彩空間）算出來：六款只換色相，明度、彩度的階梯相同，所以份量一致。
     每款同一色系（單色／鄰近色搭配），比例 60 底色（s1、s2、card）：30 次要（line、tint、b1、b2）：10 重點（c1、c2，只給「遊戲挑戰」）。
     ink 主要文字、soft 次要文字、acc 標題（對 s2 都在 4.5 以上）、bi 按鈕字、ic 圖示 */
  var T = {
    cream: { n: "奶油暖陽", s1: "#fff8ed", s2: "#f7e6c7", card: "#ffffff", ink: "#50331c", soft: "#745238", acc: "#8c4a02", line: "#ddc08c", tint: "#e79551", b1: "#fecd9f", b2: "#f1a457", bi: "#3e2005", ic: "#d77500", c1: "#ffb258", c2: "#ed8100" },
    peach: { n: "蜜桃粉橘", s1: "#fef7f5", s2: "#fee0d8", card: "#ffffff", ink: "#542f2a", soft: "#794e48", acc: "#9d352d", line: "#f0b3a4", tint: "#f2897c", b1: "#fec9c1", b2: "#ff9689", bi: "#421c18", ic: "#e86154", c1: "#feaba0", c2: "#f97163" },
    caramel: { n: "楓糖木屋", s1: "#fdeddb", s2: "#f2d4af", card: "#fef9f3", ink: "#51321e", soft: "#76513b", acc: "#914503", line: "#d4af81", tint: "#eb9259", b1: "#ffcbac", b2: "#f1975e", bi: "#3f1f09", ic: "#cc6301", c1: "#fda755", c2: "#ea7617" },
    matcha: { n: "抹茶嫩芽", s1: "#f6fbf0", s2: "#dfeece", card: "#ffffff", ink: "#2d4124", soft: "#4b6341", acc: "#326e0a", line: "#b6ce9a", tint: "#83be6a", b1: "#bce6ab", b2: "#8fcb76", bi: "#1a2f10", ic: "#5ba933", c1: "#98d97d", c2: "#6ab945" },
    lavender: { n: "薰衣草夢", s1: "#faf8ff", s2: "#ede2fe", card: "#ffffff", ink: "#3e3454", soft: "#5f5478", acc: "#6947a1", line: "#ceb9ed", tint: "#b598f2", b1: "#dccffe", b2: "#c1a5fe", bi: "#2d2242", ic: "#a077eb", c1: "#ccb6fe", c2: "#af86fc" },
    mint: { n: "晴空薄荷", s1: "#effcff", s2: "#c6f1f9", card: "#ffffff", ink: "#12414f", soft: "#306273", acc: "#036881", line: "#89d2e0", tint: "#25bce5", b1: "#9ae4fe", b2: "#3ac9f3", bi: "#022e3a", ic: "#0da2c6", c1: "#53d6fe", c2: "#0ab3db" }
  };
  var LIST = ["night", "cream", "peach", "caramel", "matcha", "lavender", "mint"];
  var SKIP = /plate|lb-bg|rk-b\b|em\.r[123]|#h-title|#h-slogan|#mf-intro|\.p3|#mfc-lab|wd-floor|\.wd-fig|pd-bkd|pd-bkl|mdk-c[cbtdsf]|\.lv-box|\.pl-ph|\.al-(?!top)|\.mfs-/;
  var RE = /rgba?\([^)]*\)|#[0-9a-f]{3,8}\b/gi, HAS = /rgba?\(|#[0-9a-f]{3,8}\b/i, ALPHA = 0.88;   // ALPHA：面板透明度

  function hex(x) { return [1, 3, 5].map(function (i) { return parseInt(x.substr(i, 2), 16); }); }
  function mix(a, b, t) { return a.map(function (v, i) { return Math.round(v * (1 - t) + b[i] * t); }); }
  function out(c, a) { return a >= 1 ? "rgb(" + c.join(",") + ")" : "rgba(" + c.join(",") + "," + +a.toFixed(3) + ")"; }
  function parse(s) {
    if (s.charAt(0) === "#") { var x = s.slice(1); if (x.length < 5) x = x.replace(/./g, "$&$&"); return [[0, 2, 4].map(function (i) { return parseInt(x.substr(i, 2), 16); }), x.length > 6 ? parseInt(x.substr(6, 2), 16) / 255 : 1]; }
    var m = (s.match(/[\d.]+/g) || [0, 0, 0]).map(Number); return [m.slice(0, 3), m[3] == null ? 1 : m[3]];
  }
  /** 色相、彩度差、亮度 */
  function info(c) { var r = c[0] / 255, g = c[1] / 255, b = c[2] / 255, M = Math.max(r, g, b), n = Math.min(r, g, b), k = M - n, h = 0; if (k) h = M === r ? ((g - b) / k + 6) % 6 : M === g ? (b - r) / k + 2 : (r - g) / k + 4; return { h: h * 60, d: k, l: 0.299 * r + 0.587 * g + 0.114 * b }; }
  function gold(q) { return q.d > 0.12 && q.h >= 28 && q.h <= 58 && q.l > 0.5; }
  function blue(q) { return q.d < 0.09 || (q.h >= 185 && q.h <= 275); }
  function role(p) { return /shadow/.test(p) ? "sh" : /^(color|fill|stroke|caret-color|-webkit-text-fill-color)$/.test(p) ? "tx" : /border|outline/.test(p) ? "ln" : /^background/.test(p) ? "bg" : ""; }
  function map(s, r, C, solid) {
    var z = parse(s), c = z[0], a = z[1], q = info(c);
    if (r === "tx") {
      if (q.l < 0.45) return q.d > 0.1 && q.h >= 15 && q.h <= 55 ? out(C.bi, a) : s;   // 深咖啡字＝金色按鈕上的字
      if (solid) return s;                                                              // 本來就是深色字
      if (gold(q)) return out(C.acc, a);
      if (blue(q) || q.d < 0.12) return out(q.l > 0.93 ? C.ink : C.soft, a < 1 ? Math.min(1, a + 0.3) : 1);
      return out(mix(c, [0, 0, 0], 0.5), a);
    }
    if (r === "ln") return gold(q) ? out(C.line, Math.min(1, a + 0.25)) : q.l > 0.85 ? out(C.line, Math.min(1, a + 0.3)) : blue(q) && q.l < 0.5 ? out(C.line, a) : s;
    if (r === "bg") {
      if (gold(q)) return a >= 0.8 ? out(q.l > 0.8 ? C.b1 : C.b2, a) : out(C.tint, Math.min(0.4, a + 0.08));
      if (q.l > 0.85) return a < 0.5 && a > 0 ? out(C.card, 0.42 + a) : q.l > 0.93 && a ? out(C.card, a) : s;
      if (blue(q) && q.l < 0.55 && a > 0) return out(mix(C.s1, C.s2, 0.9 * Math.max(0, 1 - q.l / 0.32)), a < 0.45 ? a + 0.25 : ALPHA);
      return s;
    }
    return q.l < 0.35 ? out(mix(C.ink, C.tint, 0.35), a * 0.35) : gold(q) ? out(C.tint, a * 0.8) : s;
  }
  function walk(rules, C, t) {
    var o = "", i, j, R, S, b, p, v, r, n, solid, veil;
    for (i = 0; i < rules.length; i++) {
      R = rules[i];
      if (R.cssRules && R.conditionText != null) { n = walk(R.cssRules, C, t); if (n) o += (R.type === 4 ? "@media " : R.type === 12 ? "@supports " : "@container ") + R.conditionText + "{" + n + "}\n"; continue; }
      if (!R.selectorText || !R.style || SKIP.test(R.selectorText)) continue;
      S = R.style; b = "";
      // 同一條規則自己有鮮豔或金色底＝實心按鈕，字色不動
      solid = ((S.getPropertyValue("background") + S.getPropertyValue("background-image") + S.getPropertyValue("background-color")).match(RE) || []).some(function (x) { var z = parse(x), q = info(z[0]); return z[1] > 0.6 && q.d > 0.25 && !(blue(q) && q.l < 0.55); });
      // 蓋住整個畫面的半透明遮罩（彈窗後面那層）保持原本的深色，不換成淺色，否則旁邊的遊戲畫面會像蓋了一層霧
      veil = /fixed|absolute/.test(S.position) && S.top === "0px" && S.right === "0px" && S.bottom === "0px" && S.left === "0px" && (n = S.backgroundColor && HAS.test(S.backgroundColor) && parse(S.backgroundColor)) && n[1] < 0.85 && info(n[0]).l < 0.3;
      for (j = 0; j < S.length; j++) {
        p = S[j]; v = S.getPropertyValue(p); if (veil && p === "background-color") continue;
        if (p.slice(0, 2) === "--") { n = { "--ink": t.ink, "--muted": t.soft, "--gold": t.acc, "--glass1": out(C.s1, ALPHA), "--glass2": out(C.s2, 0.92) }[p]; if (n) b += p + ":" + n + ";"; continue; }
        r = role(p); if (!r) continue;
        if (p === "color" && v === "white" && !solid) { b += "color:" + t.ink + ";"; continue; }
        if (!HAS.test(v)) continue;
        n = p === "text-shadow" ? "none" : v.replace(RE, function (x) { return map(x, r, C, solid); });
        if (p === "background-image") n = n.replace(/\binitial\b/g, "none");                        // 多層背景的簡寫會讀成 initial，直接寫回去無效
        if (n !== v) b += p + ":" + n + (S.getPropertyPriority(p) ? "!important" : "") + ";";
      }
      if (b) o += R.selectorText + "{" + b + "}\n";
    }
    return o;
  }
  /** 主畫面圖示：整套用同一個色調（ic 的漸層＋同色系深色外框），自己的漸層 mfTi，不動標題標誌的金色，不加光暈 */
  function icons(C) {
    var W = [255, 255, 255], hi = out(mix(C.ic, W, 0.4), 1), mid = out(mix(C.ic, W, 0.12), 1), lo = out(C.ic, 1), ed = out(mix(C.acc, C.ink, 0.35), 1), q = ":is(#h-actions,#h-nav) .ico ", g = d.getElementById("mf-ti");
    if (!g) { d.body.insertAdjacentHTML("beforeend", '<svg id="mf-ti" width="0" height="0" style="position:absolute;left:0;top:0;width:0;height:0;overflow:hidden;pointer-events:none" aria-hidden="true"><defs><linearGradient id="mfTi" x1="0" y1="0" x2="0" y2="1"><stop/><stop offset=".35"/><stop offset="1"/></linearGradient><linearGradient id="mfTiS" x1="0" y1="0" x2="0" y2="64" gradientUnits="userSpaceOnUse"><stop/><stop offset=".35"/><stop offset="1"/></linearGradient></defs></svg>'); g = d.getElementById("mf-ti"); }
    g.querySelectorAll("stop").forEach(function (x, i) { x.setAttribute("stop-color", [hi, mid, lo][i % 3]); });
    return q + '[fill^="url"]{fill:url(#mfTi)}' + q + '[stroke^="url"]{stroke:url(#mfTiS)}' +
      ":is(#h-actions,#h-nav) .ico{filter:none}" + q + ':is([stroke="#6e3f06"],[stroke="#7a4708"],[stroke="#5a3205"],[stroke="#7a1e10"]){stroke:' + ed + "}" + q + '[stroke="#6e3f06"]{stroke-width:2}' + q + ':is([fill="#7a4708"],[fill="#5a3205"]){fill:' + ed + "}" + q + '[fill="#d8432f"]{fill:' + out(C.s1, 1) + "}";
  }
  /** 角色大廳（橫式全螢幕角色檔案）的淺色款：背景跟主畫面同時段，所以卡片、選單都用接近實心的淺色，不透出後面的夜景 */
  function lobby(t, C) {
    var L = "#pdraw.pd-one", B = "#pdraw.pd-book.pd-one .pd-bkd", fill = out(mix(C.card, C.s1, 0.35), 0.96), card = "background:" + fill + ";border-color:" + out(C.card, 0.9) + ";box-shadow:0 5px 16px rgba(6,12,40,.22)";
    return "@media (orientation:landscape){" + L + "," + L + ".pd-lobby{background:" + t.s2 + "}#pdraw:not(.pd-lobby) #lb-bg::after{background:linear-gradient(180deg," + out(C.s1, 0.86) + "," + out(C.s2, 0.9) + ")}" +
      L + " .pd-top{background:none}" + L + " .pd-top h2," + L + " .pd-x,.lb-cur b{" + card + "}.lb-cur b{color:" + t.ink + "}" +
      L + " .pd-tabs," + L + ".pd-wd .pd-tabs{" + card + "}" + L + " .pd-tabs button{color:" + t.soft + "}" + L + " .pd-tabs button.on{color:" + t.bi + ";background:linear-gradient(180deg," + t.b1 + "," + t.b2 + ")}" +
      ".lb-r .pd-card,.lb-ft,.lb-id,.lb .wd-sbox,.lb .wd-arw,.lb-act .pd-btn:not(.gold),.lb .wd-slot.on .wd-sbox{" + card + "}.lb .wd-sl,.lb .wd-slot.on .wd-sl{color:" + t.ink + ";background:" + fill + "}.lb-n,.lb-st b,.lb-h>em{color:" + t.ink + "}" +
      ".lb-days li{background:" + t.s1 + ";border-color:" + t.line + "}.lb-days .ok{background:" + t.s2 + ";color:" + t.acc + "}.lb-days .miss{opacity:1;background:none;border-style:dashed;color:" + t.soft + "}.lb-days .td{border-color:" + t.c2 + "}.lb-days .td.ok{background:linear-gradient(180deg," + t.b1 + "," + t.b2 + ");color:" + t.bi + "}" +
      ".lb-bar{background:" + t.s2 + "}.lb-bar i{background:linear-gradient(90deg," + t.c1 + "," + t.c2 + ")}.lb-act .gold,.lb-ck .gold{background:linear-gradient(180deg," + t.c1 + "," + t.c2 + ");color:" + t.bi + "}.lb-ft,.mt-pv{color:" + t.soft + "}" +
      ".pt-r .pt-card,.pt-pick,.pt-l .pet-name,.pt-l .pt-sum,.pt-evo div,.pt-l .pet-exp,.mt-pv,.lb-r .rk-me{" + card + "}.pt-evo div.on{border-color:" + t.c2 + "}.rk-nm,.mt-nm{color:" + t.ink + ";background:" + fill + "}.rk-p.me .rk-nm,.mt-g.me .mt-nm{color:" + t.bi + ";background:" + t.b1 + "}.lb-r .rk-me{border-color:" + t.c2 + "}.rk-me>b{color:" + t.acc + "}.rk-me span small{color:" + t.soft + "}" +
      ".rk-seg button.on{color:" + t.bi + ";border-color:" + t.c2 + ";background:linear-gradient(180deg," + t.b1 + "," + t.b2 + ")}.lb-r .mt-in{border-color:" + t.c2 + "}.mt-fa{background:linear-gradient(180deg," + t.card + "," + t.tint + ")}" +
      "}" + B + "{" + card + ";color:" + t.ink + "}" + B + " picture{background:radial-gradient(ellipse at 50% 60%," + t.card + "," + t.s2 + ")}" + B + " :is(h4 small,h4 em,dt,.pd-bkl small){color:" + t.soft + "}" + B + " p.nx{color:" + t.acc + "}" + B + " kbd{border-color:" + t.line + ";background:" + t.s2 + ";color:" + t.ink + "}" + B + " dl div{background:" + t.s2 + "}" + B + " .pd-bkl i{background:" + t.s2 + "}" + B + " .pd-bkl i.on{background:" + t.c2 + "}" + B + " .pd-bka .pd-btn:not(.gold){color:" + t.ink + ";border-color:" + t.line + ";background:" + t.card + "}";;
  }
  /** 個別修正 */
  function extra(t, C) {
    return "#h-title,#h-slogan,#h-title *,#h-slogan *,#plates{--ink:#fff;--muted:#c9d6f2;--gold:#f4cf73}#h-title .en,#h-slogan p{color:#fff}#h-slogan p{text-shadow:0 1px 3px rgba(8,22,70,.85)}" +
      lobby(t, C) +
      "#album{background:linear-gradient(180deg," + out(C.s1, 0.86) + "," + out(C.s2, 0.9) + ")}.mdk-n{color:#fff}" +
      "html,body{color-scheme:light}#pdraw{color:" + t.ink + "}#shop{background:linear-gradient(180deg," + out(C.s1, 0.8) + "," + out(C.s2, 0.86) + ")}" +
      "#h-actions button>span.lab{color:" + t.ink + ";text-shadow:none}#h-actions .act-main span.lab{color:" + t.bi + "}" +
      // 主畫面按鈕：圓頂和名稱底用乾淨的單色漸層，不留陰影光暈；名稱底不透明，才不會透出後面圓頂的弧線
      "#h-actions .dome,#h-nav button,#h-nav button:hover{background:linear-gradient(180deg," + t.card + "," + t.s2 + ");border:2px solid " + t.line + ";box-shadow:inset 0 2px 0 rgba(255,255,255,.75)}#h-actions .dome::after{display:none}" +
      "#h-actions span.lab,#h-nav button>span{background:linear-gradient(180deg," + t.card + "," + t.s1 + ");box-shadow:0 0 0 1.5px " + t.line + "}#h-actions .act-main .dome{border-color:" + t.c2 + "}#h-actions .act-main span.lab{background:linear-gradient(180deg," + t.c1 + "," + t.c2 + ");box-shadow:0 0 0 1.5px " + t.c2 + ",inset 0 1px 0 rgba(255,255,255,.6)}" +
      "#h-nav button.nav-lock .ico{filter:none;opacity:.38}#h-nav button.nav-lock span{filter:none;color:" + t.soft + "}#h-nav .nav-lv{background:" + t.s2 + ";border-color:" + t.line + ";color:" + t.ink + ";box-shadow:none}" +
      icons(C) + "";
  }
  function build() {
    var e = d.getElementById("mf-theme"), t = T[cur], C = {}, css = "", i, S;
    if (!t) { if (e) e.remove(); d.documentElement.removeAttribute("data-theme"); return; }
    Object.keys(t).forEach(function (k) { if (k !== "n") C[k] = hex(t[k]); });
    for (i = 0; i < d.styleSheets.length; i++) { S = d.styleSheets[i]; if (S.ownerNode && S.ownerNode.id === "mf-theme") continue; try { css += walk(S.cssRules, C, t); } catch (x) {} }   // 跨網域的字型樣式表讀不到，略過
    if (!e) { e = d.createElement("style"); e.id = "mf-theme"; }
    e.textContent = css + extra(t, C); d.body.appendChild(e); d.documentElement.setAttribute("data-theme", cur);
  }
  function sync() {
    d.querySelectorAll("[data-theme-set]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.themeSet === cur)); });
    var s = d.getElementById("mi-theme-sub"); if (s) s.textContent = "目前：" + (T[cur] ? T[cur].n : "星夜藍");
  }
  function set(k, quiet) { if (LIST.indexOf(k) < 0) k = DEF; cur = k; if (!quiet) try { w.localStorage.setItem(KEY, k); } catch (e) {} build(); sync(); }
  function page() {
    var g = d.getElementById("g-theme"); if (!g) return;
    g.innerHTML = LIST.map(function (k) { var t = T[k] || { n: "星夜藍", s1: "#22387a", s2: "#0e183e", b2: "#f2b33d", ink: "#ffffff" };
      return '<button type="button" data-theme-set="' + k + '"><i style="background:linear-gradient(180deg,' + t.s1 + "," + t.s2 + ");border-color:" + t.b2 + '"><u style="background:' + t.ink + '"></u><u style="background:' + t.b2 + '"></u></i><span>' + t.n + "</span></button>"; }).join("");
    g.addEventListener("click", function (e) { var b = e.target.closest("[data-theme-set]"); if (b) set(b.dataset.themeSet); });
  }
  function load() { var k = null; try { k = w.localStorage.getItem(KEY); } catch (e) {} set(k || DEF, true); }
  page(); load();
  w.addEventListener("load", build);                                                         // 晚載入的樣式也要換
  try { new MutationObserver(function (ms) { if (ms.some(function (m) { return Array.prototype.some.call(m.addedNodes, function (n) { return n.tagName === "STYLE" || n.tagName === "LINK"; }); })) setTimeout(build, 60); }).observe(d.head, { childList: true }); } catch (e) {}
  w.MFTheme = { set: set, get: function () { return cur; }, LIST: LIST, reload: load };
})(window);
