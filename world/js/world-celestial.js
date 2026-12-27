/*!
 * MFWorld Celestial — 太陽、月亮的位置與月相，2026-12-27
 *   NS.celestial(name, date)：name＝"day"｜"dusk"｜"night"（目前時段），date＝Date。回傳：
 *     { sky：天上看到的方向, light：主光方向（影子用；太低時抬高，影子才不會無限長）, elev：高度角（度）, phase：月相 0～1（0 新月、0.25 上弦、0.5 滿月、0.75 下弦）, ill：月面亮的比例 }
 *   太陽 5:30 由東北升起 → 南方高處 → 18:30 西北落下；月亮 18:30 由東方升起 → 殿堂後方 → 5:30 西方落下（遊戲裡整晚都看得到，不照真實月出時間）。
 *   方向：+X 東、-Z 北。手動選的時段和現在時間不合時，用代表時間（REP）。測試：網址 ?hour=17.5、?moon=0.25（月相）。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld; if (!NS) return; var PI = Math.PI, RAD = PI / 180;
  var REP = { day: 10, dusk: 18, night: 23 }, QS = new URLSearchParams(w.location.search), qh = parseFloat(QS.get("hour")), qm = parseFloat(QS.get("moon"));
  var SYN = 29.530588853, NEW0 = Date.UTC(2000, 0, 6, 18, 14);   // 朔望月長度、基準新月
  NS.moonPhase = function (date) { if (qm === qm) return ((qm % 1) + 1) % 1; var a = ((date.getTime() - NEW0) / 864e5 / SYN) % 1; return a < 0 ? a + 1 : a; };
  NS.dayHour = function (date) { return qh === qh ? qh : date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600; };
  NS.timeOfDay = function (h) { return h >= 6.5 && h < 16.5 ? "day" : (h >= 16.5 && h < 18.5) || (h >= 5.5 && h < 6.5) ? "dusk" : "night"; };
  var dir = function (az, el) { return new w.THREE.Vector3(Math.cos(az * RAD) * Math.cos(el * RAD), Math.sin(el * RAD), Math.sin(az * RAD) * Math.cos(el * RAD)); };
  NS.celestial = function (name, date) {
    var h = NS.dayHour(date), t, az, el, ph = NS.moonPhase(date), ill = (1 - Math.cos(ph * 2 * PI)) / 2; if (NS.timeOfDay(h) !== name) h = REP[name];
    if (name === "night") { t = ((h - 18.5 + 24) % 24) / 11; az = -(15 + 150 * t); el = 6 + 21 * Math.pow(Math.max(0, Math.sin(PI * t)), 0.7); return { sky: dir(az, el), light: dir(az, el + 30), elev: el, phase: ph, ill: ill }; }
    t = Math.max(0, Math.min(1, (h - 5.5) / 13)); az = -45 + 270 * t; el = 56 * Math.pow(Math.max(0, Math.sin(PI * t)), 0.8);
    return { sky: dir(az, el), light: dir(az, Math.max(14, el)), elev: el, phase: ph, ill: ill };
  };
})(window);
