/*!
 * MFAcad — 學院頻道（聊天第 2 步，2026-12-25）：同學院的學員用快捷語聊天，不能自由打字
 * 雲端（Supabase）：chat_msgs、chat_users 兩張表不開放前端，只能用 RPC：chat_feed、chat_send、chat_mod、chat_muted、chat_unmute（SQL 見 chat/academy_chat.sql）
 * 雲端只存「第幾句」：⚠ 快捷語編號＝陣列順序＋1，已上線的句子不可刪除、改意思或調順序，新句子一律加在最後並放進 CATS（最多 200 句）
 * 更新頻率：展開學院頻道時 10 秒、其他時候 60 秒；切到背景、開著遊戲、訊息列隱藏時停止。
 */
(function (w) {
  "use strict";
  var P = [
    "大家好！", "早安 ☀️", "午安 🌤️", "晚安 🌙", "好久不見！", "歡迎新同學 🎊", "我先離開囉", "明天見 👋",
    "一起加油！", "你好棒 👏", "恭喜你 🎉", "謝謝你 💛", "你做得到！💪", "辛苦了 🍵", "我支持你", "為你開心 🥰",
    "深呼吸一下 🌿", "今天心情很好 😊", "今天有點累 😌", "慢慢來沒關係", "我剛做完冥想 🧘", "休息一下再繼續", "謝謝今天的自己", "記得喝水 💧",
    "我剛過關了！", "我撿到寶物了 ✨", "一起去 3D 學院吧", "這關好難 😵", "我拿到 3 顆星 ⭐", "我升級了 ⬆️", "再挑戰一次！", "我合成成功了 ⚒️",
    "好啊！", "沒問題 👌", "等我一下", "我也是！", "哈哈 😄", "真的嗎？😮", "不好意思 🙏", "下次一起玩"
  ];
  function seq(a) { var o = []; for (var i = 0; i < 8; i++) o.push(a + i); return o; }
  var CATS = [["use", "⭐", "常用", null], ["hi", "👋", "打招呼", seq(1)], ["go", "💛", "鼓勵", seq(9)], ["mind", "🌿", "覺察", seq(17)], ["game", "🎮", "遊戲", seq(25)], ["re", "🙌", "回應", seq(33)]];
  var DEF = [1, 9, 10, 12, 17, 25, 33, 36];
  var H = {}, S = { on: false, acad: null, msgs: [], gm: false, muted: null, next: null, err: "" }, busy = false, lastTry = 0, gen = 0, uid = null;
  function cloud() { return w.MFCloud && MFCloud.rpc && MFCloud.user && MFCloud.user() ? MFCloud : null; }
  function text(n) { return P[n - 1] || "（新的快捷語，重新整理後就看得到）"; }
  function common(p) {
    var u = p.chatUse || {}, a = Object.keys(u).map(Number).filter(function (k) { return P[k - 1]; }).sort(function (x, y) { return u[y] - u[x] || x - y; });
    DEF.forEach(function (k) { if (a.length < 8 && a.indexOf(k) < 0) a.push(k); }); return a.slice(0, 8);
  }
  function feed() {
    var c = cloud(), p = H.getP(); lastTry = Date.now();
    if (!c) { if (S.on) { S = { on: false, acad: null, msgs: [], gm: false, muted: null, next: null, err: "" }; H.onChange(); } return Promise.resolve(); }
    if (busy) return Promise.resolve();
    if (uid !== c.user().id) { uid = c.user().id; S.msgs = []; S.on = false; }
    busy = true; var g = ++gen, who = uid;
    return c.rpc("chat_feed", { p_acad: p.academy || "earth", p_name: p.name || "", p_limit: H.isOpen() ? 50 : 30 }).then(function (r) {
      busy = false; if (g !== gen || !cloud() || cloud().user().id !== who) return;
      S = { on: true, acad: r.acad, msgs: r.msgs || [], gm: !!r.gm, muted: r.muted, next: r.next, err: "" }; H.onChange();
    }).catch(function (e) { busy = false; S.err = "目前連不上學院頻道，稍後會自動再試。"; console.warn("[MFAcad]", e); H.onChange(); });
  }
  function send(n) {
    var c = cloud(); if (!c) return Promise.reject(new Error("請先登入學員帳號"));
    return c.rpc("chat_send", { p_phrase: n }).then(function () { var p = H.getP(); p.chatUse = p.chatUse || {}; p.chatUse[n] = (p.chatUse[n] || 0) + 1; gen++; busy = false; return feed(); });
  }
  function mod(id, act, days, name) { return cloud().rpc("chat_mod", { p_id: id, p_act: act, p_days: days || null, p_name: name || null }).then(function () { gen++; busy = false; return feed(); }); }
  function init(o) {
    H = o;
    setInterval(function () { if (document.hidden || !H.active()) return; if (Date.now() - lastTry >= (H.isOpen() && !S.err ? 10000 : 60000)) feed(); }, 2000);
    document.addEventListener("visibilitychange", function () { if (!document.hidden && H.active() && Date.now() - lastTry > 10000) feed(); });
    setTimeout(feed, 3000);
  }
  w.MFAcad = { init: init, feed: feed, send: send, mod: mod, text: text, common: common, CATS: CATS, PHRASES: P, state: function () { return S; }, signedIn: function () { return !!cloud(); },
    muted: function () { return cloud().rpc("chat_muted", {}); }, unmute: function (g) { return cloud().rpc("chat_unmute", { p_game_id: g }); } };
})(window);
