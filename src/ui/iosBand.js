/* ============================================================================
 * iosBand.js — iPhone 主畫面 App 橫放時，上方多出一條空白（2026-12-27，BUG_LOG「上方黑色區域」）
 *   iOS 的錯誤（WebKit 336512）：橫放時開啟 App、或切到背景再回來，系統仍替看不到的狀態列留位置，
 *   頁面少了 43～59px 高並往下移。那一條在網頁外面，CSS 蓋不到；直橫轉一次系統才會重算。
 *   這裡偵測到就重設一次 viewport-fit，要求系統重算（最多 2 次）；還是沒有恢復才提示玩家轉一下手機。
 *   只在 iPhone 的主畫面 App、橫放、沒有在打字時動作；其他裝置與瀏覽器完全不執行。結果寫進裝置紀錄（kind：band）。
 * ========================================================================== */
(function (w) {
  "use strict";
  var d = w.document, TEST = w.__MF_BAND_TEST;
  if (!TEST && !(w.navigator.standalone === true && /iPhone|iPod/.test(w.navigator.userAgent))) return;
  var m = d.querySelector("meta[name=viewport]"); if (!m) return;
  var seen = 0, tries = 0, busy = false, told = false, was = 0, tip = null;
  function typing(doc) {
    var a = doc && doc.activeElement; if (!a) return false; if (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable) return true;
    if (a.tagName === "IFRAME") try { return typing(a.contentDocument); } catch (e) {} return false;
  }
  function gap() {     // 頁面比螢幕矮多少；0＝正常
    if (w.innerWidth <= w.innerHeight || typing(d)) return 0; var vv = w.visualViewport; if (vv && Math.abs((vv.scale || 1) - 1) > 0.02) return 0;
    var g = Math.min(w.screen.width, w.screen.height) - w.innerHeight; return g >= 15 && g <= 80 ? g : 0;
  }
  function note(t) { try { if (w.MFDiag) w.MFDiag.log("band", t); } catch (e) {} }
  function relayout() {
    busy = true; tries++; var c = m.getAttribute("content"); m.setAttribute("content", c.replace("viewport-fit=cover", "viewport-fit=auto"));
    w.setTimeout(function () { m.setAttribute("content", c); w.setTimeout(function () { busy = false; seen = 2; }, 500); }, 90);
  }
  function hint(on) {
    if (on && !tip) {
      tip = d.createElement("div"); tip.setAttribute("role", "status"); tip.textContent = "畫面沒有對齊：把手機轉直，再轉回橫向就會恢復";
      tip.style.cssText = "position:fixed;z-index:120;left:50%;top:10px;transform:translateX(-50%);max-width:80vw;padding:9px 16px;border-radius:12px;background:rgba(14,24,56,.92);color:#fff;font:600 14px/1.5 'Noto Sans TC',system-ui,sans-serif;pointer-events:none"; d.body.appendChild(tip);
      w.setTimeout(function () { if (tip) { tip.remove(); tip = null; } }, 7000);
    } else if (!on && tip) { tip.remove(); tip = null; }
  }
  function check() {
    if (busy || d.hidden) return; var g = gap();
    if (!g) { if (was) note("已恢復：少 " + was + "px，重算 " + tries + " 次" + (told ? "，提示後" : "")); seen = tries = was = 0; told = false; hint(false); return; }
    if (++seen < 3) return;                               // 連續三次（約 0.9 秒）都少一截才算，避開轉向動畫
    was = g; if (tries < 2) return relayout();
    if (!told) { told = true; note("重算無效：少 " + g + "px"); hint(true); }
  }
  w.setInterval(check, 300);
})(window);
