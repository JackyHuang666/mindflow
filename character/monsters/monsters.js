/*!
 * 怪獸資料（練習場測試怪獸）— MonsterSystem 與 GM「遊戲授權中心 → 👾 怪獸資訊」共用
 *
 *   MF_MONSTERS.list            預設資料（編號、名稱、身高、生命值、速度、攻擊方式…）
 *   MF_MONSTERS.fields(def)     GM 可以調整的欄位 [{ k: 欄位路徑, label, unit, min, max, step, note }]
 *   MF_MONSTERS.get(def, k)     讀欄位（k 可以是 "seq.1.range" 這種路徑）
 *   MF_MONSTERS.merged(ov)      預設資料＋GM 調整值（ov＝{ tree: { hp: 120, "seq.0.range": 1.8 } }）→ 新的清單
 *   MF_MONSTERS.describe(def)   說明文字 { attack: 攻擊方式, range: 攻擊範圍 }
 *   MF_MONSTERS.save(ov)／load()  主程式把 GM 調整值寫進本機（swt-mon），練習場開啟時讀取
 * 角度欄位（arc）以「度」為單位，代表怪獸正前方左右各幾度。
 */
(function (w) {
  "use strict";
  var KEY = "swt-mon";

  var LIST = [
    { id: "tree", no: "001", name: "熔岩樹妖", hp: 100, damage: 10, detect: 3, lose: 8, reach: 1.1, height: 1.5, radius: 0.42,
      home: [0, 17], speed: 1.0, wander: 0.55, respawn: 30,
      model: "tree_model.fbx", clips: { move: "tree_walk.fbx", attack: "tree_attack.fbx", death: "tree_death.fbx" },
      moveScale: 1, wanderScale: 0.7,
      seq: [{ act: "attack", speed: 1.1, hitAt: 0.5, range: 1.55, arc: 70 }],          // 雙手錘擊：前方扇形
      moves: [                                                 // 招式池（2026-12-24 示意）：依距離挑招，各自冷卻
        { id: "charge", name: "熔岩衝撞", min: 3, max: 7, cd: 7, chance: 0.6,
          seq: [{ dash: { warn: 0.75, dist: 6, speed: 8, width: 1.0, recover: 0.7 }, dmg: 20 }] },
        { id: "erupt", name: "地裂火柱", min: 1.5, max: 8, cd: 9, chance: 0.45,
          seq: [{ act: "attack", speed: 0.9, hitAt: 0.5, noHit: true, erupt: { n: 3, r: 1.1, warn: 1.0, spread: 2.2 }, dmg: 15 }] }
      ],
      enrage: { at: 0.35, speed: 1.35, anim: 1.25, cd: 0.5 },   // 血量 35% 以下狂暴：移動、出招變快，冷卻減半
      strafe: true, call: 8, cd: 1.0,                           // 冷卻中繞著玩家走位；發現玩家時呼叫 8 m 內的同伴
      tex: { map: "tree_color.jpg" },
      gm: [{ k: "seq.0.range", label: "錘擊範圍（前方距離）", unit: "m", min: 0.5, max: 5, step: 0.05 },
           { k: "seq.0.arc", label: "錘擊角度（左右各）", unit: "°", min: 10, max: 180, step: 5 },
           { k: "moves.0.seq.0.dmg", label: "熔岩衝撞傷害", unit: "", min: 0, max: 999, step: 1 },
           { k: "moves.0.cd", label: "熔岩衝撞冷卻", unit: "秒", min: 1, max: 60, step: 0.5 },
           { k: "moves.1.seq.0.dmg", label: "地裂火柱傷害", unit: "", min: 0, max: 999, step: 1 },
           { k: "moves.1.cd", label: "地裂火柱冷卻", unit: "秒", min: 1, max: 60, step: 0.5 },
           { k: "enrage.at", label: "狂暴血量門檻", unit: "", min: 0, max: 1, step: 0.05, note: "血量低於這個比例時狂暴（0.35＝35%）" },
           { k: "call", label: "呼叫同伴範圍", unit: "m", min: 0, max: 30, step: 1, note: "發現玩家時，這個範圍內的同種怪獸一起追過來；0＝不呼叫" }] },
    { id: "vampire", no: "002", name: "能量吸血鬼", hp: 200, damage: 20, detect: 3, lose: 8, reach: 2.2, height: 1.7, radius: 0.38,
      home: [12.9, 15.3], speed: 2.2, wander: 0.6, respawn: 30,
      model: "vampire_model.fbx", clips: { move: "vampire_run.fbx", attack: "vampire_attack.fbx", death: "vampire_death.fbx", combo: "vampire_punch.fbx" },
      moveScale: 1, wanderScale: 0.45,
      // 攻擊連段：跳落重擊（起跳時以玩家位置為紅色範圍中心，跳向中心，落地時玩家在範圍內才算擊中）→ 落地蹲伏時接右手抓擊（前方扇形，抓中時吸取玩家能量的特效）
      seq: [{ act: "attack", speed: 1.2, hitAt: 0.44, end: 0.56, area: 1, leap: { from: 0.13, to: 0.43, max: 3 } },
            { act: "combo", speed: 1.0, hitAt: 0.29, fade: 0.22, range: 1.5, arc: 60, fx: "drain", hand: "RightHand", fx0: 0.12, fx1: 0.4 }],
      tex: { map: "vampire_color.jpg", alpha: "vampire_alpha.jpg", emissive: "vampire_emit.jpg" },
      stealth: { alpha: 0.25, reveal: 8 },                    // 隱形能力：平常半透明、打不到；水元素「靈泉聲納」波前碰到時現形，秒數＝聲納的標記時間（技能 sonar.mark，目前 8 秒；reveal 只在沒有傳秒數時備用）
      gm: [{ k: "stealth.alpha", label: "隱形時的透明度", unit: "", min: 0.05, max: 0.9, step: 0.05, note: "0＝完全看不見、1＝不透明" },
           { k: "seq.0.area", label: "跳落重擊範圍（紅圈半徑）", unit: "m", min: 0.3, max: 5, step: 0.1 },
           { k: "seq.0.leap.max", label: "最遠跳躍距離", unit: "m", min: 0.5, max: 8, step: 0.1 },
           { k: "seq.1.range", label: "抓擊範圍（前方距離）", unit: "m", min: 0.5, max: 5, step: 0.05 },
           { k: "seq.1.arc", label: "抓擊角度（左右各）", unit: "°", min: 10, max: 180, step: 5 }] },
    { id: "giant", no: "003", name: "樹之巨人", hp: 250, damage: 30, detect: 4, lose: 9, reach: 1.4, height: 2.75, radius: 0.6,
      home: [19.7, 3.5], speed: 1.3, wander: 0.5, respawn: 30,
      model: "giant_model.fbx", clips: { move: "giant_walk.fbx", attack: "giant_kick.fbx", death: "giant_death.fbx", combo: "giant_slash.fbx" },
      moveScale: 1, wanderScale: 0.55, idleLoop: true, roar: false,          // 待機動作（Orc Idle）循環播放；沒有吼叫動作，發現玩家直接追擊
      // 攻擊連段：① 踢擊（前方扇形）→ ② 手部橫掃（前方扇形）；被踢中時第二下必定命中（chain）
      //   踢擊動作前段是 1.2 秒的預備，從 23% 開始播；腳踢到最前方約在 52%（2.7 s），收腳到 60% 時接手部橫掃（右手最前方約 0.8 s＝38%）
      seq: [{ act: "attack", speed: 1.2, start: 0.23, hitAt: 0.52, end: 0.6, range: 1.6, arc: 50 },
            { act: "combo", speed: 1.0, hitAt: 0.38, fade: 0.25, range: 1.9, arc: 75, chain: true }],
      tex: { map: "giant_color.jpg" },
      gm: [{ k: "seq.0.range", label: "踢擊範圍（前方距離）", unit: "m", min: 0.5, max: 6, step: 0.05 },
           { k: "seq.0.arc", label: "踢擊角度（左右各）", unit: "°", min: 10, max: 180, step: 5 },
           { k: "seq.1.range", label: "手部攻擊範圍（前方距離）", unit: "m", min: 0.5, max: 6, step: 0.05 },
           { k: "seq.1.arc", label: "手部攻擊角度（左右各）", unit: "°", min: 10, max: 180, step: 5 }] },
    { id: "crystal", no: "004", name: "地晶怪", hp: 150, damage: 50, detect: 5, lose: 12, reach: 6, height: 1.7, radius: 0.42,
      home: [15.6, -9], speed: 1.4, wander: 0.5, cd: 1.6, stun: 0.5, respawn: 30,
      model: "crystal_model.fbx", clips: { move: "crystal_walk.fbx", attack: "crystal_throw.fbx", death: "crystal_death.fbx" },
      moveScale: 1, wanderScale: 0.6, idleLoop: true, roar: false,
      // 遠距離攻擊：投擲石頭（Goalie Throw），出手時從右手丟向玩家胸口，最遠飛 10 m；打中扣 50，玩家暈眩 0.5 秒
      //   右手往後拉（1.4 s）→ 從頭上往前甩出（約 1.62 s＝42%）出手；之後收手到 65% 就結束，進入投擲間隔
      seq: [{ act: "attack", speed: 1.2, hitAt: 0.42, end: 0.65, hand: "RightHand", hold: 0.1, throw: { speed: 11, max: 10 } }],
      tex: { mat: "part_(\\d+)_", maps: { "1": "crystal_p1.jpg", "2": "crystal_p2.jpg", "4": "crystal_p4.jpg", "5": "crystal_p5.jpg", "6": "crystal_p6.jpg", "11": "crystal_p11.jpg" } },
      gm: [{ k: "seq.0.throw.max", label: "投擲距離（石頭最遠飛行）", unit: "m", min: 1, max: 30, step: 0.5 },
           { k: "seq.0.throw.speed", label: "石頭飛行速度", unit: "m/s", min: 2, max: 40, step: 0.5 },
           { k: "stun", label: "被擊中暈眩時間", unit: "秒", min: 0, max: 5, step: 0.1 },
           { k: "cd", label: "兩次投擲間隔", unit: "秒", min: 0, max: 10, step: 0.1 }] },
    { id: "guard", no: "005", name: "水晶守護獸", hp: 250, damage: 40, detect: 3, lose: 9, reach: 2.6, height: 2.5, radius: 0.55,
      home: [7.2, -19.7], speed: 2.5, wander: 0.5, cd: 1.5,
      patrol: 5, leash: 10, respawn: 30,                     // 在礦脈半徑 5 m 內巡邏；玩家靠近礦脈（5 m 內）就追擊；追擊範圍＝礦脈半徑 10 m；被打倒 30 秒後重生
      // 練習場擴大成半徑 30 m 後，九隻怪獸沿半徑約 17～21 m 的外圈分開放（相鄰約 13 m），守護範圍不重疊
      // 五種顏色＝地、水、火、風、光元素導師法杖水晶的顏色（skills.js 的 crystalGlow）；各自守護一座同色的水晶礦脈（vein），參數共用
      variants: [{ key: "earth", zh: "地", map: "guard_color_earth.jpg", color: 0x23d06a, home: [7.2, -19.7] },
                 { key: "water", zh: "水", map: "guard_color_water.jpg", color: 0x4aa8ff, home: [-7.2, -19.7] },
                 { key: "fire", zh: "火", map: "guard_color_fire.jpg", color: 0xff4a2a, home: [-18.2, -10.5] },
                 { key: "wind", zh: "風", map: "guard_color_wind.jpg", color: 0x9fe8ff, home: [-20.7, 3.6] },
                 { key: "light", zh: "光", map: "guard_color_light.jpg", color: 0xffe9a0, home: [-13.5, 16.1] }],
      model: "guard_model.fbx", clips: { move: "guard_run.fbx", attack: "guard_jump.fbx", death: "guard_death.fbx", combo: "guard_jab.fbx", hook: "guard_hook.fbx" },
      moveScale: 1, wanderScale: 0.5, roar: false,           // 站立待機：出拳架式（Lead Jab 第一格）
      // 複合式攻擊：① 跳躍攻擊（紅色範圍）→ ② 左拳（Lead Jab）→ ③ 右拳（Hook）；每一下各自判定、各扣 40，玩家中途可以閃開
      //   骨架分析：跳躍攻擊 4.77 s — 0.64 s 起跳、1.27 s 最高、約 2.1 s 雙拳砸地（44%），之後蹲伏到 3.0 s；
      //            左拳 1.17 s — 左手約 0.33 s 打到最前方（28%）；右拳 2.4 s — 右手約 1.0–1.08 s 橫掃到前方（43%）
      seq: [{ act: "attack", speed: 1.2, hitAt: 0.44, end: 0.64, area: 1.2, leap: { from: 0.13, to: 0.43, max: 3.5 } },
            { act: "combo", speed: 1.1, hitAt: 0.28, end: 0.6, fade: 0.3, range: 2.5, arc: 60, hand: "LeftHand", punch: true },
            { act: "hook", speed: 1.1, hitAt: 0.43, end: 0.7, fade: 0.15, range: 2.5, arc: 70, hand: "RightHand", punch: true }],
      tex: { map: "guard_color_earth.jpg" },
      gm: [{ k: "seq.0.area", label: "跳躍攻擊範圍（紅圈半徑）", unit: "m", min: 0.3, max: 5, step: 0.1 },
           { k: "seq.0.leap.max", label: "最遠跳躍距離", unit: "m", min: 0.5, max: 8, step: 0.1 },
           { k: "seq.1.range", label: "左拳範圍（前方距離）", unit: "m", min: 0.5, max: 5, step: 0.05 },
           { k: "seq.1.arc", label: "左拳角度（左右各）", unit: "°", min: 10, max: 180, step: 5 },
           { k: "seq.2.range", label: "右拳範圍（前方距離）", unit: "m", min: 0.5, max: 5, step: 0.05 },
           { k: "seq.2.arc", label: "右拳角度（左右各）", unit: "°", min: 10, max: 180, step: 5 },
           { k: "cd", label: "連段結束後的間隔", unit: "秒", min: 0, max: 10, step: 0.1 },
           { k: "patrol", label: "巡邏半徑（礦脈周圍）", unit: "m", min: 1, max: 15, step: 0.5, note: "玩家進入這個範圍也會被發現" },
           { k: "leash", label: "追擊範圍（礦脈半徑）", unit: "m", min: 2, max: 30, step: 0.5, note: "玩家離礦脈超過這個距離，守護獸回去守護（受的傷不回補）" }] }
  ];

  var COMMON = [
    { k: "height", label: "身高", unit: "m", min: 0.5, max: 4, step: 0.05 },
    { k: "hp", label: "生命值", unit: "", min: 1, max: 99999, step: 1 },
    { k: "speed", label: "移動速度（追擊）", unit: "m/s", min: 0.1, max: 8, step: 0.1 },
    { k: "wander", label: "移動速度（閒晃）", unit: "m/s", min: 0.1, max: 4, step: 0.05 },
    { k: "detect", label: "主動追擊距離", unit: "m", min: 0.5, max: 30, step: 0.5, note: "玩家進入這個距離內，怪獸會吼叫並追擊" },
    { k: "lose", label: "放棄追擊距離", unit: "m", min: 1, max: 50, step: 0.5, note: "玩家離開這個距離，怪獸回出生點（受的傷不回補）" },
    { k: "reach", label: "開始攻擊距離", unit: "m", min: 0.3, max: 10, step: 0.05, note: "追到這個距離內就發動攻擊" },
    { k: "damage", label: "每一下攻擊傷害", unit: "", min: 0, max: 9999, step: 1 },
    { k: "respawn", label: "重生時間", unit: "秒", min: 1, max: 3600, step: 1, note: "被打倒後幾秒在出生點重生一隻新的（滿血），預設 30 秒；水晶守護獸重生後礦脈恢復" }
  ];

  function get(o, k) { return String(k).split(".").reduce(function (a, p) { return a == null ? a : a[p]; }, o); }
  function set(o, k, v) { var ps = String(k).split("."), last = ps.pop(), t = ps.reduce(function (a, p) { return a[p]; }, o); if (t && last in t) t[last] = v; }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function fields(def) { return COMMON.concat(def.gm || []); }
  function merged(ov) {
    return LIST.map(function (d) {
      var c = clone(d), o = (ov && ov[d.id]) || {};
      fields(d).forEach(function (f) { var v = +o[f.k]; if (o[f.k] != null && isFinite(v)) set(c, f.k, Math.max(f.min, Math.min(f.max, v))); });
      return c;
    });
  }
  function n(x) { return String(+(+x).toFixed(2)); }
  /** 靈泉聲納的標記秒數（讀技能設定檔 character/skills/skills.js；沒有載入時用 8） */
  function sonarMark() {
    try { var L = w.MFCHAR_SKILLS, arr = [].concat(L.list || L.skills || []); for (var k in L) if (Array.isArray(L[k])) arr = arr.concat(L[k]);
      for (var i = 0; i < arr.length; i++) if (arr[i] && arr[i].type === "sonar" && arr[i].sonar) return n(arr[i].sonar.mark); } catch (e) {}
    return "8";
  }
  function describe(d) {
    var head = "玩家進入 " + n(d.detect) + " m 內：怪獸" + (d.roar === false ? "立刻" : "吼叫，接著") + "以 " + n(d.speed) + " m/s 追擊（被技能打到也會追過來）；追到 " + n(d.reach) + " m 內發動攻擊。玩家離開 " + n(d.lose) + " m 外，怪獸回出生點（受的傷不會回補）。被打倒 " + n(d.respawn) + " 秒後，在出生點重生一隻新的（滿血）。";
    if (d.id === "vampire") {
      var a = d.seq[0], b = d.seq[1];
      return { attack: head + "隱形能力：平常是半透明的隱形狀態，玩家的技能鎖定不到、也打不到；水元素導師發動「靈泉聲納」，波紋碰到能量吸血鬼時解除隱形，現形時間和靈泉聲納的標記時間一樣（目前 " + sonarMark() + " 秒，這段時間可以攻擊），時間到再次隱形；被打倒重生後也是隱形的。隱形中仍會追擊、攻擊玩家。" + "攻擊連段：① 跳落重擊（扣 " + n(d.damage) + "）→ ② 落地後右手抓擊（扣 " + n(d.damage) + "）；抓中時吸取玩家的能量（一道道能量光從玩家胸口被吸進能量吸血鬼口中，只是特效，怪獸不回血）。每一下各算一次被擊中。",
               range: "① 跳落重擊：起跳時以玩家位置為中心，在地上顯示紅色圓圈（半徑 " + n(a.area) + " m），能量吸血鬼跳向圓心（最遠 " + n(a.leap.max) + " m），落地時玩家在圈內才被打中。② 抓擊：怪獸前方 " + n(b.range) + " m、左右各 " + n(b.arc) + "° 內才被打中。" };
    }
    if (d.id === "guard") {
      var j = d.seq[0], l = d.seq[1], h2 = d.seq[2];
      return { attack: "任務：守護地、水、火、風、光五種水晶礦脈，防止玩家採集；共五隻，水晶顏色分別對應五位元素導師法杖上的水晶（參數共用）。平時在礦脈半徑 " + n(d.patrol) + " m 內巡邏，玩家靠近礦脈（" + n(d.patrol) + " m 內）或進入 " + n(d.detect) + " m 內就追擊；玩家離礦脈超過 " + n(d.leash) + " m 就回去守護（受的傷不會回補）。被打倒 " + n(d.respawn) + " 秒後重生。採集：打倒礦脈的守護獸後，靠近礦脈按 E（抓取），法杖換成十字鎬，由上往下敲擊水晶 3 下，礦脈裂開後消失，獲得 3～8 顆同色水晶；地元素導師也可以用「大地脈衝」直接震碎礦脈，立刻獲得水晶。守護獸全部重生後礦脈恢復。" + "以 " + n(d.speed) + " m/s 追擊；追到 " + n(d.reach) + " m 內發動攻擊。複合式攻擊：① 跳躍攻擊 → ② 左拳 → ③ 右拳，每一下各扣 " + n(d.damage) + "、各自判定（不會因為前一下命中就必中），玩家中途可以閃開；連段結束後間隔 " + n(d.cd) + " 秒。每一下各算一次被擊中。",
               range: "① 跳躍攻擊：起跳時以玩家位置為中心顯示紅色圓圈（半徑 " + n(j.area) + " m），跳向圓心（最遠 " + n(j.leap.max) + " m），落地時在圈內才被打中。② 左拳：前方 " + n(l.range) + " m、左右各 " + n(l.arc) + "°。③ 右拳：前方 " + n(h2.range) + " m、左右各 " + n(h2.arc) + "°。" };
    }
    if (d.id === "crystal") {
      var t = d.seq[0].throw;
      return { attack: head + "攻擊：從右手投擲石頭（遠距離），打中扣 " + n(d.damage) + "，玩家暈眩 " + n(d.stun) + " 秒（不能移動）；每次投擲間隔 " + n(d.cd) + " 秒。算一次被擊中。",
               range: "石頭在出手瞬間瞄準玩家胸口，以 " + n(t.speed) + " m/s 飛行，最遠 " + n(t.max) + " m；飛行途中碰到玩家才算擊中，玩家橫向移動可以閃開，落地或撞到地面就碎裂。" };
    }
    if (d.id === "giant") {
      var k = d.seq[0], h = d.seq[1];
      return { attack: head + "攻擊連段：① 踢擊（扣 " + n(d.damage) + "）→ ② 手部橫掃（扣 " + n(d.damage) + "）。被踢中時，第二下手部攻擊必定命中。每一下各算一次被擊中。",
               range: "① 踢擊：怪獸前方 " + n(k.range) + " m、左右各 " + n(k.arc) + "° 內才被踢中。② 手部攻擊：被踢中就必定命中；沒被踢中時，怪獸前方 " + n(h.range) + " m、左右各 " + n(h.arc) + "° 內才被打中。" };
    }
    var s = d.seq[0];
    var mv = d.moves || [], cg = mv[0], er = mv[1], extra = "";
    if (cg && er) extra = "招式池：依距離挑招，各自冷卻，出招時頭上顯示招式名稱。" +
      "① 熔岩衝撞（玩家在 " + n(cg.min) + "～" + n(cg.max) + " m）：地上先出現 " + n(cg.seq[0].dash.dist) + " m 長的橘紅衝刺路線（預警 " + n(cg.seq[0].dash.warn) + " 秒，最後 0.2 秒鎖定方向），然後直線衝過去，撞到扣 " + n(cg.seq[0].dmg) + "，冷卻 " + n(cg.cd) + " 秒；衝完會喘口氣 " + n(cg.seq[0].dash.recover) + " 秒。" +
      "② 地裂火柱（玩家在 " + n(er.min) + "～" + n(er.max) + " m）：砸地後在玩家腳下和預測位置標出 " + n(er.seq[0].erupt.n) + " 個火圈，" + n(er.seq[0].erupt.warn) + " 秒後噴出火柱，圈內扣 " + n(er.seq[0].dmg) + "，冷卻 " + n(er.cd) + " 秒。" +
      (d.enrage ? "血量低於 " + n(d.enrage.at * 100) + "% 時狂暴：身上冒熔岩火光，移動 ×" + n(d.enrage.speed) + "、出招 ×" + n(d.enrage.anim) + "、冷卻減半。" : "") +
      (d.strafe ? "冷卻中會繞著玩家走位。" : "") + (d.call ? "發現玩家時會呼叫 " + n(d.call) + " m 內的同伴一起追擊。" : "");
    return { attack: head + "攻擊：雙手錘擊，每一下扣 " + n(d.damage) + "，算一次被擊中。" + extra,
             range: "錘擊：怪獸前方 " + n(s.range) + " m、左右各 " + n(s.arc) + "° 內才被打中。" };
  }
  function save(ov) { try { if (ov && Object.keys(ov).length) w.localStorage.setItem(KEY, JSON.stringify(ov)); else w.localStorage.removeItem(KEY); } catch (e) {} }
  function load() { try { return JSON.parse(w.localStorage.getItem(KEY) || "null") || {}; } catch (e) { return {}; } }

  w.MF_MONSTERS = { list: LIST, common: COMMON, fields: fields, get: get, merged: merged, describe: describe, save: save, load: load };
})(window);
