/* ============================================================================
 * mockMultiplayer.js — UI 殼層：單機假隊友（之後換成真正的連線即可整檔拿掉）
 *   MFUI.startMockMultiplayer({ store, mp })
 *   4 位示範同學（名字沿用學院的示範同學）在各區域之間走動、偶爾切換狀態、
 *   說話、回應你的信號與聊天。資料格式＝RemotePlayerHUD／ChatMessageHUD／PingHUD。
 * ========================================================================== */
(function (w) {
  "use strict";
  var MFUI = w.MFUI = w.MFUI || {};
  var LINES = ["大家好！", "智慧殿堂這邊好漂亮", "我先去練一下技能", "有人要一起去世界樹嗎？", "剛剛小遊戲拿到三星了", "我在光之道路上"];

  function startMockMultiplayer(o) {
    var store = o.store, mp = o.mp, A = MFUI.MOCK.MAP.areas, rnd = Math.random;
    function pick(a) { return a[Math.floor(rnd() * a.length)]; }
    var bots = [
      { id: "d-an",  name: "小安", el: "earth", home: "earth" },
      { id: "d-yu",  name: "宇恩", el: "water", home: "water" },
      { id: "d-si",  name: "思妤", el: "fire",  home: "mentor" },
      { id: "d-pin", name: "品妍", el: "wind",  home: "wind" }
    ].map(function (b) {
      var h = A.filter(function (a) { return a.id === b.home; })[0];
      return { id: b.id, name: b.name, avatarUrl: "", elementColor: MFUI.elementColor(b.el), regionId: h.id,
        position: { x: h.x + (rnd() - 0.5) * 6, z: h.z + (rnd() - 0.5) * 6 }, mode: "EXPLORE", goal: null, wait: 2 + rnd() * 4, busy: 0 };
    });
    function out() {
      return bots.map(function (b) { return { id: b.id, name: b.name, avatarUrl: b.avatarUrl, elementColor: b.elementColor, regionId: b.regionId, position: { x: b.position.x, z: b.position.z }, mode: b.mode }; });
    }
    function regionOf(x, z) { var r = ""; A.forEach(function (a) { if (Math.hypot(a.x - x, a.z - z) < 9) r = a.id; }); return r; }

    var last = w.performance.now(), talkT = 6;
    var timer = w.setInterval(function () {
      var now = w.performance.now(), dt = Math.min(0.3, (now - last) / 1000); last = now;
      bots.forEach(function (b) {
        if (b.busy > 0) { b.busy -= dt; if (b.busy <= 0) b.mode = "EXPLORE"; return; }   // 小遊戲／導師檢視中不動
        if (!b.goal) { b.wait -= dt; if (b.wait <= 0) { var a = pick(A); b.goal = { x: a.x + (rnd() - 0.5) * 8, z: a.z + (rnd() - 0.5) * 8 }; } return; }
        var dx = b.goal.x - b.position.x, dz = b.goal.z - b.position.z, L = Math.hypot(dx, dz), st = 6 * dt;
        if (L <= st) {
          b.goal = null; b.wait = 3 + rnd() * 6;
          if (rnd() < 0.3) { b.mode = rnd() < 0.6 ? "MINIGAME" : "MENTOR_INSPECT"; b.busy = 8 + rnd() * 10; }
        } else { b.position.x += dx / L * st; b.position.z += dz / L * st; }
        b.regionId = regionOf(b.position.x, b.position.z) || b.regionId;
      });
      talkT -= dt;
      if (talkT <= 0) {
        talkT = 14 + rnd() * 12; var b = pick(bots.filter(function (x) { return x.mode === "EXPLORE"; }).concat(bots[0]));
        if (rnd() < 0.7) mp.receiveChat({ senderName: b.name, text: pick(LINES) });
        else mp.receivePing({ type: pick(["lookHere", "celebrate"]), x: b.position.x, z: b.position.z, by: b.name });
      }
      mp.setRemotes(out());
    }, 100);

    // 回應：你下「集合」→ 一位隊友回「正在路上」並走過去；聊天提到集合 → 有人回好
    function onPing(p) {
      if (p.type !== "gather" && p.type !== "lookHere") return;
      var b = pick(bots.filter(function (x) { return x.mode === "EXPLORE"; })); if (!b) return;
      w.setTimeout(function () {
        if (p.type === "gather") { b.goal = { x: p.x + (rnd() - 0.5) * 3, z: p.z + (rnd() - 0.5) * 3 }; mp.receivePing({ type: "onMyWay", x: b.position.x, z: b.position.z, by: b.name }); }
        else mp.receiveChat({ senderName: b.name, text: "看到了！" });
      }, 900 + rnd() * 900);
    }
    function onChat(m) {
      if (!/集合|一起|世界樹/.test(m.text)) return;
      w.setTimeout(function () { mp.receiveChat({ senderName: pick(bots).name, text: pick(["好啊！", "等我一下，馬上到", "走吧～"]) }); }, 1200);
    }
    mp.setRemotes(out());
    return { onPing: onPing, onChat: onChat, stop: function () { w.clearInterval(timer); } };
  }
  MFUI.startMockMultiplayer = startMockMultiplayer;
})(window);
