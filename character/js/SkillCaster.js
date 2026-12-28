/*!
 * SkillCaster — 技能施放的手感（3D 學院、練習場共用）
 *
 *   點一下：放開時施放，面向目前方向。
 *   拖曳瞄準：從技能鈕往外拖，角色即時轉向拖曳方向，放開就朝那個方向施放；拖回按鈕上放開＝取消。
 *   移動中也能施放：上半身播技能動作，下半身繼續走／跑。
 *   輸入緩衝 150ms：角色還在落地、或上一招還沒放完時按下，150ms 內變成可以施放就自動施放。
 *   冷卻：按鈕上顯示順時針減少的扇形和秒數（技能資料的 cd 秒；沒填＝動作長度＋0.5 秒，至少 2 秒）。
 *   不能用時：按鈕變灰；按了會在按鈕上方說明原因，並輕微搖晃。
 *   回饋：施放時按鈕上方顯示技能名稱；Android 震動；沒有震動的裝置（iPhone）改用很輕的音效。
 *   電腦：數字鍵 1～N 直接施放（面向目前方向）。
 *
 * 用法：
 *   var sc = MFChar.SkillCaster({
 *     input, player, n: 6,
 *     camYaw: function () { return cam.yaw; },
 *     entry: function (i) { return { id, label, cd?, busy? } 或 null },   // 第 i 格（0 起算）目前的技能
 *     enabled: function () { return 有技能的造型; },
 *     play: function (entry, i) { return Promise<動作秒數> }          // 真正播放動作
 *   });
 */
(function (w) {
  "use strict";
  var NS = w.MFChar;
  var BUFFER = 0.15, CD_MIN = 2;

  // 很輕的音效（WebAudio 合成，不需要音檔）
  var AC = null;
  function beep(kind) {
    if (NS.SoundSwitch && NS.SoundSwitch.off()) return; 
    try {
      AC = AC || new (w.AudioContext || w.webkitAudioContext)();
      if (AC.state === "suspended") AC.resume();
      var t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
      o.type = kind === "no" ? "triangle" : "sine";
      o.frequency.setValueAtTime(kind === "no" ? 220 : 880, t);
      o.frequency.exponentialRampToValueAtTime(kind === "no" ? 160 : 1320, t + 0.09);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(kind === "no" ? 0.05 : 0.04, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      o.connect(g); g.connect(NS.SoundSwitch ? NS.SoundSwitch.out(AC) : AC.destination); o.start(t); o.stop(t + 0.16);
    } catch (e) {}
  }

  function SkillCaster(o) {
    var input = o.input, act = input.actions, player = o.player, N = o.n || 6;
    var cdEnd = {}, cdLen = {}, cutQ = null, busyEnd = 0, pending = null, loading = false;
    var hasVib = !!w.navigator.vibrate;
    function now() { return w.performance.now() / 1000; }
    function id(i) { return "skill" + (i + 1); }
    function feedback(i, text, kind) {
      act.bubble(id(i), text, kind);
      if (kind === "no") { act.shake(id(i)); if (hasVib) act.vibrate([12, 40, 12]); else if (o.sound !== false) beep("no"); }
      else { if (hasVib) act.vibrate(18); else if (o.sound !== false) beep("ok"); }
    }

    /** 一定要先處理才能施放的原因（等也沒用） */
    function hardReason(i) {
      var e = o.entry(i);
      if (!e) return "這格還沒設定技能";
      var left = (cdEnd[e.id] || 0) - now();
      if (left > 0) return "冷卻中，還要 " + Math.ceil(left) + " 秒";
      var it = player.interaction;
      if (it && (it.held || it.pending)) return "先放下手上的物品";
      if (loading) return "技能載入中…";
      return null;
    }
    /** 稍等一下就能施放的原因（輸入緩衝會等它） */
    function softReason() {
      if (now() < busyEnd) return "上一招還沒結束";
      var st = player.sm && player.sm.state;
      if (st === "JUMP") return "落地後才能施放";
      if (st === "CLIMB") return "攀爬中不能施放";          // 走、跑中都可以施放（上半身施法）
      return null;
    }
    function aimYaw(aim) {   // 螢幕上的拖曳方向 → 世界方向（和搖桿同一套換算）
      var cy = o.camYaw ? o.camYaw() : 0, fx = -Math.sin(cy), fz = -Math.cos(cy), rx = -fz, rz = fx;
      var mx = aim.dx, my = -aim.dy;
      return Math.atan2(rx * mx + fx * my, rz * mx + fz * my);
    }

    function cast(i, aim) {
      var e = o.entry(i);
      if (aim) player.controller.faceTo(aimYaw(aim));
      loading = true;
      var p;
      try { p = Promise.resolve(o.play(e, i)); } catch (err) { p = Promise.reject(err); }
      p.then(function (dur) {
        loading = false;
        dur = +dur || 1;
        var t = now(), cd = e.cd != null ? e.cd : Math.max(CD_MIN, dur + 0.5);
        busyEnd = t + (e.busy != null ? e.busy : dur); cdEnd[e.id] = t + cd; cdLen[e.id] = cd;
        feedback(i, e.label, "ok");
      }, function (err) { loading = false; if (err) console.error(err); feedback(i, "「" + e.label + "」載入失敗", "no"); });
    }

    function request(i, aim) {
      if (!o.enabled()) return;
      var h = hardReason(i);
      if (h) { feedback(i, h, "no"); return; }
      if (!softReason()) { pending = null; cast(i, aim); return; }
      pending = { i: i, aim: aim, t: now() };          // 輸入緩衝
    }

    act.on("release", function (r) {
      var m = /^skill(\d+)$/.exec(r.id); if (!m) return;
      var i = +m[1] - 1;
      if (r.cancelled) return;
      if (r.aimCancel) { act.bubble(r.id, "已取消", "no"); return; }
      request(i, r.aim);
    });
    act.on("aim", function (r) {   // 瞄準中：角色即時轉向
      if (!o.enabled() || !r.aim || softReason()) return;
      player.controller.faceTo(aimYaw(r.aim));
    });
    w.addEventListener("keydown", function (e) {
      if (e.repeat || /INPUT|SELECT|TEXTAREA/.test((e.target && e.target.tagName) || "")) return;
      var i;
      if (o.keyIndex) i = o.keyIndex(e.code);               // 自訂按鍵（電腦版鍵盤設定）
      else { var m = /^Digit(\d)$/.exec(e.code); i = m ? +m[1] - 1 : -1; if (i >= N) i = -1; }
      if (i == null || i < 0 || !o.enabled()) return;
      e.preventDefault(); request(i, null);
    });

    // 每幀：緩衝、冷卻遮罩、變灰
    var lastSoft = null;
    function tick() {
      w.requestAnimationFrame(tick);
      if (!o.enabled()) return;
      var t = now(), soft = softReason();
      if (pending) {
        if (!soft) { var pd = pending; pending = null; if (!hardReason(pd.i)) cast(pd.i, pd.aim); }
        else if (t - pending.t > BUFFER) { feedback(pending.i, soft, "no"); pending = null; }
      }
      var held = player.interaction && (player.interaction.held || player.interaction.pending);
      for (var i = 0; i < N; i++) {
        var e = o.entry(i), k = id(i);
        var left = e ? (cdEnd[e.id] || 0) - t : 0;
        if (cutQ && e && cutQ.ex[e.id]) { var ck = NS.cutEase ? NS.cutEase(t - cutQ.at) : 1; if (ck >= 1) cutQ = null; else left = Math.max(0, left) + cutQ.ex[e.id] * (1 - ck); }      // 冷卻剛被縮短：遮罩快速收到新的位置
        act.setCooldown(k, left > 0 ? left / (cdLen[e.id] || 1) : 0, left > 0 ? Math.ceil(left) : 0);
        act.setUnavailable(k, !e || !!held || (!!soft && soft !== "上一招還沒結束"));
      }
      lastSoft = soft;
    }
    w.requestAnimationFrame(tick);

    /** 萬象歸光：冷卻中的技能剩餘時間縮短 ratio；回傳受影響、目前在技能格上的按鈕 id */
    function cut(ratio) {
      var t = now(), ex = {}, ids = [], i, e; Object.keys(cdEnd).forEach(function (k) { var left = cdEnd[k] - t; if (left > 0) { cdEnd[k] = t + left * (1 - ratio); ex[k] = left * ratio; } });
      cutQ = { at: t, ex: ex }; if (o.enabled()) for (i = 0; i < N; i++) { e = o.entry(i); if (e && ex[e.id]) ids.push(id(i)); } return ids;
    }
    var API = { request: request, cut: cut, cooldownLeft: function (i) { var e = o.entry(i); return e ? Math.max(0, (cdEnd[e.id] || 0) - now()) : 0; }, reset: function () { cdEnd = {}; busyEnd = 0; pending = null; } }; (NS.SkillCaster.live = NS.SkillCaster.live || []).push(API); return API;
  }

  NS.SkillCaster = SkillCaster;
})(window);
