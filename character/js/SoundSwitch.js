/*!
 * SoundSwitch — 音效開關與音量（設定選單的「音效」），記在這台裝置（localStorage["mf-sfx"]、["mf-sfx-vol"]）；練習場與 3D 學院共用
 *   發聲前先問 MFChar.SoundSwitch.off()；聲音一律接到 MFChar.SoundSwitch.out(AudioContext)，不要直接接 destination，音量才會生效
 *   音量 0～100，60＝各音效原本設計的大小；網址 ?mute=1 一律靜音
 *   頁面上任何 [data-sfx] 按鈕都會自動變成開關
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, d = w.document, MUTE = /[?&]mute=1/.test(w.location.search), v = false, vol = 60, outs = [];
  try { v = w.localStorage.getItem("mf-sfx") === "0"; var s0 = w.localStorage.getItem("mf-sfx-vol"); if (s0 != null && isFinite(+s0)) vol = Math.max(0, Math.min(100, Math.round(+s0))); } catch (e) {}
  function gain() { return MUTE || v ? 0 : Math.pow(vol / 60, 2); }                 // 平方：小聲區比較好調（和背景音樂相同）
  function apply() { outs.forEach(function (o) { o.g.gain.setTargetAtTime(gain(), o.ac.currentTime, 0.03); }); }
  function paint() { [].forEach.call(d.querySelectorAll("[data-sfx]"), function (b) { b.textContent = "音效：" + (v ? "關" : "開"); b.setAttribute("aria-pressed", v ? "false" : "true"); }); }
  var S = NS.SoundSwitch = { off: function () { return MUTE || v || !vol; }, set: function (on) { v = !on; try { w.localStorage.setItem("mf-sfx", on ? "1" : "0"); } catch (e) {} apply(); paint(); },
    get: function () { return { on: !v, vol: vol }; },
    setVol: function (n) { vol = Math.max(0, Math.min(100, Math.round(+n) || 0)); try { w.localStorage.setItem("mf-sfx-vol", vol); } catch (e) {} apply(); },
    out: function (ac) { for (var i = 0; i < outs.length; i++) if (outs[i].ac === ac) return outs[i].g; var g = ac.createGain(); g.gain.value = gain(); g.connect(ac.destination); outs.push({ ac: ac, g: g }); return g; },
    /** 放開滑桿時叮一聲，讓玩家聽到現在的大小 */
    test: function () { if (S.off()) return; try { S.ac = S.ac || new (w.AudioContext || w.webkitAudioContext)(); if (S.ac.state === "suspended") S.ac.resume(); var A = S.ac, t = A.currentTime, o = A.createOscillator(), g = A.createGain(); o.frequency.value = 784; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0004, t + 0.5); o.connect(g); g.connect(S.out(A)); o.start(t); o.stop(t + 0.55); } catch (e) {} } };
  d.addEventListener("click", function (e) { var b = e.target && e.target.closest && e.target.closest("[data-sfx]"); if (b) S.set(v); });
  if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", paint); else paint();
})(window);
