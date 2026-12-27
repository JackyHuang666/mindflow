/*!
 * MFAcad — 學院頻道（聊天第 2 步，2026-12-25）：同學院的學員用快捷語聊天；GM 開放的玩家可以打字
 * 雲端（Supabase）：chat_msgs、chat_users 兩張表不開放前端，只能用 RPC：chat_feed、chat_send、chat_mod、chat_muted、chat_unmute（SQL 見 chat/academy_chat.sql）
 * 雲端只存「第幾句」：⚠ 快捷語編號＝陣列順序＋1，已上線的句子不可刪除、改意思或調順序，新句子一律加在最後並放進 CATS（最多 200 句）
 * 夥伴（第 3 步，SQL 見 chat/friends.sql）：friends、friend_blocks、friend_msgs 三張表同樣不開放前端，只能用 RPC：chat_confirm（確認顯示名字）、friend_sync、friend_invite、friend_act、friend_send。
 *   玩家之間只用代號 k（chat_users.pub）指稱，不會拿到對方的帳號、Email 或遊戲 ID。
 * 自由打字與檢舉（第 4 步，SQL 見 chat/typing.sql）：預設只能用快捷語，GM 逐一開放；過濾、詞庫、總開關都在雲端檢查。檢舉由各學院管理者（ACADEMY_ADMIN）處理自己學院頻道的，夥伴頻道的只有 GM。
 *   RPC：chat_say、chat_report、chat_report_list、chat_judge、chat_admin。
 * 求助關懷（第 5 步，SQL 見 chat/care.sql）：chat_say 回傳 -1＝辨識到求助訊號，不發到頻道，say() 會得到 true，由 msgDock 顯示關懷卡片；管理者用 chat_care_list、chat_care_act 處理。
 * 更新頻率：展開頻道時 10 秒、其他時候 60 秒（在 3D 學院裡，夥伴頻道 20 秒）；切到背景、開著遊戲、訊息列隱藏時停止。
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
  function blankF() { return { on: false, ok: false, name: "", friends: [], inbox: [], blocks: [], msgs: [], muted: null, err: "" }; }
  var F = blankF(), fbusy = false, lastF = 0, fgen = 0, fuid = null;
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
    return c.rpc("chat_feed", { p_acad: p.academy || "earth", p_name: p.name || "", p_limit: H.isOpen("ac") ? 50 : 30 }).then(function (r) {
      busy = false; if (g !== gen || !cloud() || cloud().user().id !== who) return;
      S = { on: true, acad: r.acad, msgs: r.msgs || [], gm: !!r.gm, muted: r.muted, next: r.next, ok: !!r.ok, name: r.name, type: !!r.type, mgr: !!r.mgr, rep: r.rep || 0, care: r.mgr && S.care || 0, err: "" }; H.onChange();
      if (S.mgr) c.rpc("chat_care_list", {}).then(function (a) { if (g === gen) { S.care = (a || []).filter(function (x) { return x.s === "new"; }).length; H.onChange(); } }).catch(function (e) { console.warn("[MFAcad] 關懷通知", e); });
    }).catch(function (e) { busy = false; S.err = "目前連不上學院頻道，稍後會自動再試。"; console.warn("[MFAcad]", e); H.onChange(); });
  }
  function send(n) {
    var c = cloud(); if (!c) return Promise.reject(new Error("請先登入學員帳號"));
    return c.rpc("chat_send", { p_phrase: n }).then(function () { use(n); gen++; busy = false; return feed(); });
  }
  /** 夥伴清單、邀請、夥伴頻道 */
  function sync() {
    var c = cloud(), p = H.getP(); lastF = Date.now();
    if (!c) { if (F.on) { F = blankF(); H.onChange(); } return Promise.resolve(); }
    if (fbusy) return Promise.resolve();
    if (fuid !== c.user().id) { fuid = c.user().id; F = blankF(); }
    fbusy = true; var g = ++fgen, who = fuid, st = H.stats(p);
    return c.rpc("friend_sync", { p_lv: st.lv, p_week: st.week, p_streak: st.streak, p_share: st.share, p_limit: H.isOpen("fr") ? 50 : 30, p_look: st.look || null }).then(function (r) {
      fbusy = false; if (g !== fgen || !cloud() || cloud().user().id !== who) return;
      F = { on: true, ok: !!r.ok, name: r.name, friends: r.friends || [], inbox: r.inbox || [], blocks: r.blocks || [], msgs: r.msgs || [], muted: r.muted, type: !!r.type, err: "" };
      news(p); H.onChange();
    }).catch(function (e) { fbusy = false; F.err = "目前連不上夥伴資料，稍後會自動再試。"; console.warn("[MFAcad]", e); H.onChange(); });
  }
  function news(p) {   // 新夥伴、收到加油：各記一筆系統消息（每則只記一次）
    var known = p.mateKnown || (p.mateKnown = {}), got = p.cheerGot || (p.cheerGot = {}), now = {}, ch = false;
    F.friends.forEach(function (f) {
      now[f.k] = 1; if (!known[f.k]) { known[f.k] = 1; ch = true; H.log(p, "你和「" + f.n + "」成為夥伴了！"); }
      if (f.got && (!got[f.k] || Date.parse(f.got) > Date.parse(got[f.k]))) { got[f.k] = f.got; ch = true; H.log(p, "「" + f.n + "」為你加油！"); }
    });
    Object.keys(known).forEach(function (k) { if (!now[k]) { delete known[k]; ch = true; } });
    if (ch) H.save();
  }
  function after(q) { return q.then(function (r) { fgen++; fbusy = false; return sync().then(function () { return r; }); }); }
  function need() { var c = cloud(); return c ? null : Promise.reject(new Error("請先登入學員帳號")); }
  function invite(o) { return need() || after(cloud().rpc("friend_invite", o.k ? { p_k: o.k } : { p_game_id: o.id })); }
  function act(k, a) { return need() || after(cloud().rpc("friend_act", { p_k: k, p_act: a })).then(function () { if (a === "block" || a === "unblock") { gen++; busy = false; return feed(); } }); }
  /** 一次為多位夥伴加油：一個一個送，全部送完再同步一次 */
  function cheerAll(ks) {
    var n = 0; return need() || after(ks.reduce(function (q, k) { return q.then(function () { return cloud().rpc("friend_act", { p_k: k, p_act: "cheer" }).then(function () { n++; }); }); }, Promise.resolve()).then(function () { return n; }, function (e) { if (n) return n; throw e; }));
  }
  function fsend(n) { return need() || after(cloud().rpc("friend_send", { p_phrase: n }).then(function () { use(n); })); }
  function again(ch) { if (ch === "fr") { fgen++; fbusy = false; return sync(); } gen++; busy = false; return feed(); }
  function sayText(ch, t) { return need() || cloud().rpc("chat_say", { p_ch: ch, p_text: t }).then(function (r) { if (+r === -1) return true; return again(ch).then(function () { return false; }); }); }
  function report(ch, id) { return need() || cloud().rpc("chat_report", { p_ch: ch, p_id: id }).then(function () { return again(ch); }); }
  function judge(ch, id, a, days) { return cloud().rpc("chat_judge", { p_ch: ch, p_id: id, p_act: a, p_days: days || null }).then(function () { return again("ac"); }); }
  function careAct(id, a) { return cloud().rpc("chat_care_act", { p_id: id, p_act: a }).then(function () { return again("ac"); }); }
  function admin(a, v, on) { return cloud().rpc("chat_admin", { p_act: a || "get", p_val: v == null ? null : String(v), p_on: on == null ? null : on }); }
  function confirmName(n) { return need() || cloud().rpc("chat_confirm", { p_name: n }).then(function (r) { S.ok = F.ok = true; S.name = F.name = r; gen++; fgen++; busy = fbusy = false; H.onChange(); feed(); sync(); return r; }); }
  function use(n) { var p = H.getP(); p.chatUse = p.chatUse || {}; p.chatUse[n] = (p.chatUse[n] || 0) + 1; }
  function mod(id, act, days, name) { return cloud().rpc("chat_mod", { p_id: id, p_act: act, p_days: days || null, p_name: name || null }).then(function () { gen++; busy = false; return feed(); }); }
  function init(o) {
    H = o;
    setInterval(function () { if (document.hidden || !H.active()) return; if (Date.now() - lastTry >= (H.isOpen("ac") && !S.err ? 10000 : 60000)) feed(); if (Date.now() - lastF >= (H.isOpen("fr") && !F.err ? 10000 : H.fast && H.fast() && !F.err ? 20000 : 60000)) sync(); }, 2000);
    document.addEventListener("visibilitychange", function () { if (!document.hidden && H.active() && Date.now() - lastTry > 10000) { feed(); sync(); } });
    setTimeout(function () { feed(); sync(); }, 3000);
  }
  w.MFAcad = { init: init, sync: sync, mates: function () { return F; }, invite: invite, act: act, cheerAll: cheerAll, fsend: fsend, say: sayText, report: report, reports: function () { return cloud().rpc("chat_report_list", {}); }, judge: judge, cares: function () { return cloud().rpc("chat_care_list", {}); }, careAct: careAct, admin: admin, confirmName: confirmName, feed: feed, send: send, mod: mod, text: text, common: common, CATS: CATS, PHRASES: P, state: function () { return S; }, signedIn: function () { return !!cloud(); },
    muted: function () { return cloud().rpc("chat_muted", {}); }, unmute: function (g) { return cloud().rpc("chat_unmute", { p_game_id: g }); } };
})(window);
