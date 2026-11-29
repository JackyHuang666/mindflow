/* SWT MindFlow 身心智慧學院 — 顯示卡驅動更新指引（v135）
 * 什麼時候出現：主畫面改用輕量 3D（舊版 AMD 驅動，或一打開 3D 就當機的省電保護第 3 級）或靜態畫面（第 4 級）時，
 *   等序章和登入畫面關掉後跳出一次。「不再提醒」之後這台裝置不再自動跳出（存在 swt-drv-hide，不同步雲端）。
 * 隨時可以從「設定 → 畫質與色彩」的省電保護說明，或靜態畫面上方的提示，按「更新驅動教學」打開。
 * 依顯示卡廠牌（window.MF_GPU）顯示 AMD／Intel／NVIDIA 的官方免費下載頁；看不出廠牌時三家都列出。
 */
(function () {
  "use strict";
  var HIDE_KEY = "swt-drv-hide";
  var LINKS = {
    amd: ["AMD", "https://www.amd.com/zh-tw/support/download/drivers.html", "選「自動偵測並安裝」小工具，或輸入處理器／顯示卡型號，下載標示 WHQL（Recommended）的 Adrenalin 最新版。"],
    intel: ["Intel", "https://www.intel.com.tw/content/www/tw/zh/support/detect.html", "下載「Intel® 驅動程式與支援助理」，它會自動找出需要更新的顯示卡驅動。"],
    nvidia: ["NVIDIA", "https://www.nvidia.com/zh-tw/drivers/", "選擇你的顯示卡型號，下載最新的驅動程式（也可以安裝 NVIDIA App 自動更新）。"]
  };
  function vendor() {
    var g = String(window.MF_GPU || "");
    if (/AMD|Radeon|ATI/i.test(g)) return "amd";
    if (/Intel/i.test(g)) return "intel";
    if (/NVIDIA|GeForce|RTX|GTX|Quadro/i.test(g)) return "nvidia";
    return "";
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function css() {
    if (document.getElementById("drvg-css")) return;
    var st = document.createElement("style"); st.id = "drvg-css";
    st.textContent =
      "#drvg{position:fixed;inset:0;z-index:2147482000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(8,14,32,.62);font-family:'Noto Sans TC','PingFang TC','Microsoft JhengHei',system-ui,sans-serif}" +
      "#drvg .drvg-card{width:min(520px,100%);max-height:calc(100% - 8px);overflow:auto;-webkit-overflow-scrolling:touch;border-radius:20px;background:linear-gradient(180deg,#1d2b55,#15204a);color:#fff;border:1.5px solid rgba(244,207,115,.7);box-shadow:0 18px 50px rgba(0,0,0,.45);padding:20px 22px 18px;line-height:1.65;font-size:14px}" +
      "#drvg h3{margin:0 0 4px;font-size:19px;color:#ffe2a0}" +
      "#drvg .why{margin:0 0 12px;color:#dfe6ff}" +
      "#drvg ol{margin:0 0 12px;padding-left:22px}#drvg li{margin:4px 0}" +
      "#drvg .links{display:flex;flex-direction:column;gap:8px;margin:6px 0 12px}" +
      "#drvg .lk{display:block;padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.18);color:#fff;text-decoration:none}" +
      "#drvg .lk b{color:#ffd36b}#drvg .lk small{display:block;color:#c9d3f5}" +
      "#drvg .tip{margin:0 0 14px;padding:8px 10px;border-radius:10px;background:rgba(95,211,138,.12);border:1px solid rgba(95,211,138,.4);font-size:12.5px;color:#d9f7e4}" +
      "#drvg .btns{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end}" +
      "#drvg button{font:inherit;font-size:13px;padding:8px 14px;border-radius:999px;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.08);color:#fff;cursor:pointer}" +
      "#drvg button.pri{background:linear-gradient(90deg,#ffb84d,#ffd36b);border-color:transparent;color:#1b2236;font-weight:700}";
    document.head.appendChild(st);
  }
  function open() {
    if (document.getElementById("drvg")) return;
    css();
    var v = vendor(), list = v ? [v] : ["amd", "intel", "nvidia"];
    var safe = window.MF_SAFE || 0, lite = !!window.MF_LITE;
    var mode = safe >= 4 ? "靜態畫面（沒有 3D）" : "輕量 3D（少了雲霧、光暈等特效）";
    var why = window.MF_LITE_REASON === "amd-old"
      ? "這台電腦的顯示卡驅動版本比較舊，完整的 3D 特效可能會讓電腦當機，所以先用" + mode + "。"
      : "這台電腦之前開啟 3D 時停止回應，所以先用" + mode + "。";
    var box = document.createElement("div"); box.id = "drvg"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "更新顯示卡驅動");
    box.innerHTML = '<div class="drvg-card"><h3>🛠️ 更新顯示卡驅動，就能玩完整 3D</h3>' +
      '<p class="why">' + esc(why) + "大多數情況，<b>免費更新顯示卡驅動</b>就能解決，不用換電腦。</p>" +
      "<ol><li>先存好手上的工作，筆電接上電源。</li>" +
      "<li>打開下方的<b>官方免費下載頁</b>，下載並執行安裝程式（安裝時螢幕閃黑是正常的）。</li>" +
      "<li>安裝完成後<b>重新開機</b>，再打開身心智慧學院。</li></ol>" +
      '<div class="links">' + list.map(function (k) { var L = LINKS[k]; return '<a class="lk" href="' + L[1] + '" target="_blank" rel="noopener noreferrer"><b>' + L[0] + " 官方驅動下載（免費）↗</b><small>" + esc(L[2]) + "</small></a>"; }).join("") + "</div>" +
      '<p class="tip">💡 筆電也可以到電腦品牌（ASUS、Acer、Lenovo、HP、Dell 等）的官方支援網站或 App（例如 MyASUS）下載驅動；或到 Windows「設定 → Windows Update → 進階選項 → 選用的更新」查看有沒有顯示卡驅動更新。</p>' +
      '<div class="btns"><button type="button" data-d="hide">不再提醒</button><button type="button" data-d="later">稍後再說</button>' +
      '<button type="button" class="pri" data-d="retry">我已更新，重新嘗試完整 3D</button></div></div>';
    document.body.appendChild(box);
    box.addEventListener("click", function (e) {
      var b = e.target.closest("[data-d]"); if (!b && e.target !== box) return;
      var d = b ? b.getAttribute("data-d") : "later";
      if (d === "hide") { try { localStorage.setItem(HIDE_KEY, String(window.MF_GPU || "1")); } catch (x) {} }
      if (d === "retry") { try { if (window.MFDiag) MFDiag.setSafe(0); } catch (x) {} location.replace(location.pathname); return; }
      box.remove();
    });
    if (window.MFDiag) MFDiag.crumb("顯示驅動更新指引");
  }
  function hidden() { try { return !!localStorage.getItem(HIDE_KEY); } catch (e) { return false; } }
  function needed() { return !!window.MF_LITE || (window.MF_SAFE || 0) >= 3; }
  // 自動跳出一次：等序章、登入畫面都關掉，而且這次使用還沒跳過
  function autoShow() {
    if (!needed() || hidden()) return;
    try { if (sessionStorage.getItem("swt-drv-shown")) return; } catch (e) {}
    var tries = 0;
    (function wait() {
      if (document.getElementById("mf-intro") || document.querySelector(".mf-gate")) { if (++tries < 300) setTimeout(wait, 2000); return; }
      setTimeout(function () { try { sessionStorage.setItem("swt-drv-shown", "1"); } catch (e) {} open(); }, 1500);
    })();
  }
  if (document.readyState === "complete") setTimeout(autoShow, 2500); else window.addEventListener("load", function () { setTimeout(autoShow, 2500); });
  window.MFDriverGuide = { open: open, needed: needed };
})();
