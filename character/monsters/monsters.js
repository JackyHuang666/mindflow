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
      model: "tree_model.fbx?v=2", clips: { move: "tree_walk.fbx", attack: "tree_attack.fbx", death: "tree_death.fbx" },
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
      tex: { map: "tree_color.webp", normal: "tree_normal.webp", small: true },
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
      model: "vampire_model.fbx?v=2", clips: { move: "vampire_run.fbx", attack: "vampire_attack.fbx", death: "vampire_death.fbx", combo: "vampire_punch.fbx" },
      moveScale: 1, wanderScale: 0.45,
      // 攻擊連段：跳落重擊（起跳時以玩家位置為紅色範圍中心，跳向中心，落地時玩家在範圍內才算擊中）→ 落地蹲伏時接右手抓擊（前方扇形，抓中時吸取玩家能量的特效）
      seq: [{ act: "attack", speed: 1.2, hitAt: 0.44, end: 0.56, area: 1, leap: { from: 0.13, to: 0.43, max: 3 } },
            { act: "combo", speed: 1.0, hitAt: 0.29, fade: 0.22, range: 1.5, arc: 60, fx: "drain", hand: "RightHand", fx0: 0.12, fx1: 0.4 }],
      moves: [                                                 // 招式池（2026-12-24）
        { id: "ambush", name: "暗影背刺", min: 1.5, max: 7, cd: 9, chance: 0.6, cond: "hidden",
          seq: [{ blink: { warn: 0.7, behind: 1.2 } },
                { act: "combo", speed: 1.15, hitAt: 0.29, fade: 0.1, range: 1.7, arc: 75, fx: "drain", hand: "RightHand", fx0: 0.12, fx1: 0.4, dmg: 30 }] },
        { id: "hop", name: "後跳", min: 0, max: 2.6, cd: 6, chance: 0.7, cond: "hurt",
          seq: [{ hop: { dist: 3.2, dur: 0.45, h: 0.9 } }] }
      ],
      enrage: { at: 0.35, speed: 1.3, anim: 1.25, cd: 0.5 },
      strafe: true, cd: 1.0,
      tex: { map: "vampire_color.webp", normal: "vampire_normal.webp", emissive: "vampire_emit.webp", cut: true, small: true },
      stealth: { alpha: 0.25, reveal: 8 },                    // 隱形能力：平常半透明、打不到；水元素「靈泉聲納」波前碰到時現形，秒數＝聲納的標記時間（技能 sonar.mark，目前 8 秒；reveal 只在沒有傳秒數時備用）
      gm: [{ k: "stealth.alpha", label: "隱形時的透明度", unit: "", min: 0.05, max: 0.9, step: 0.05, note: "0＝完全看不見、1＝不透明" },
           { k: "seq.0.area", label: "跳落重擊範圍（紅圈半徑）", unit: "m", min: 0.3, max: 5, step: 0.1 },
           { k: "seq.0.leap.max", label: "最遠跳躍距離", unit: "m", min: 0.5, max: 8, step: 0.1 },
           { k: "seq.1.range", label: "抓擊範圍（前方距離）", unit: "m", min: 0.5, max: 5, step: 0.05 },
           { k: "seq.1.arc", label: "抓擊角度（左右各）", unit: "°", min: 10, max: 180, step: 5 },
           { k: "moves.0.seq.1.dmg", label: "暗影背刺傷害", unit: "", min: 0, max: 999, step: 1 },
           { k: "moves.0.cd", label: "暗影背刺冷卻", unit: "秒", min: 1, max: 60, step: 0.5 },
           { k: "moves.1.cd", label: "後跳冷卻", unit: "秒", min: 1, max: 60, step: 0.5 },
           { k: "enrage.at", label: "狂暴血量門檻", unit: "", min: 0, max: 1, step: 0.05, note: "血量低於這個比例時狂暴（0.35＝35%）" }] },
    { id: "giant", no: "003", name: "樹之巨人", hp: 250, damage: 30, detect: 4, lose: 9, reach: 1.4, height: 2.75, radius: 0.6,
      home: [19.7, 3.5], speed: 1.3, wander: 0.5, respawn: 30,
      model: "giant_model.fbx?v=2", clips: { move: "giant_walk.fbx", attack: "giant_kick.fbx", death: "giant_death.fbx", combo: "giant_slash.fbx" },
      moveScale: 1, wanderScale: 0.55, idleLoop: true, roar: false,          // 待機動作（Orc Idle）循環播放；沒有吼叫動作，發現玩家直接追擊
      // 攻擊連段：① 踢擊（前方扇形）→ ② 手部橫掃（前方扇形）；被踢中時第二下必定命中（chain）
      //   踢擊動作前段是 1.2 秒的預備，從 23% 開始播；腳踢到最前方約在 52%（2.7 s），收腳到 60% 時接手部橫掃（右手最前方約 0.8 s＝38%）
      seq: [{ act: "attack", speed: 1.2, start: 0.23, hitAt: 0.52, end: 0.6, range: 1.6, arc: 50 },
            { act: "combo", speed: 1.0, hitAt: 0.38, fade: 0.25, range: 1.9, arc: 75, chain: true }],
      moves: [                                                 // 招式池（2026-12-24）
        { id: "quake", name: "大地震擊", min: 0, max: 3.2, cd: 8, chance: 0.5,
          seq: [{ act: "attack", speed: 1.1, start: 0.23, hitAt: 0.52, end: 0.62, noHit: true, erupt: { n: 1, r: 3.5, warn: 0.9, at: "self", fx: "quake", color: 0xd8a64a, jump: 0.35 }, dmg: 35 }] },
        { id: "boulder", name: "巨岩投擲", min: 4, max: 11, cd: 8, chance: 0.5,
          seq: [{ act: "combo", speed: 0.85, hitAt: 0.38, end: 0.6, hand: "RightHand", hold: 0.05, throw: { speed: 10, max: 11, size: 1.9 }, dmg: 30, stun: 0.4 }] }
      ],
      enrage: { at: 0.35, speed: 1.3, anim: 1.2, cd: 0.5 },
      strafe: true, call: 10, cd: 1.2,
      tex: { map: "giant_color.webp", normal: "giant_normal.webp", small: true },
      gm: [{ k: "seq.0.range", label: "踢擊範圍（前方距離）", unit: "m", min: 0.5, max: 6, step: 0.05 },
           { k: "seq.0.arc", label: "踢擊角度（左右各）", unit: "°", min: 10, max: 180, step: 5 },
           { k: "seq.1.range", label: "手部攻擊範圍（前方距離）", unit: "m", min: 0.5, max: 6, step: 0.05 },
           { k: "seq.1.arc", label: "手部攻擊角度（左右各）", unit: "°", min: 10, max: 180, step: 5 },
           { k: "moves.0.seq.0.dmg", label: "大地震擊傷害", unit: "", min: 0, max: 999, step: 1 },
           { k: "moves.0.seq.0.erupt.r", label: "大地震擊範圍（半徑）", unit: "m", min: 1, max: 8, step: 0.1 },
           { k: "moves.0.cd", label: "大地震擊冷卻", unit: "秒", min: 1, max: 60, step: 0.5 },
           { k: "moves.1.seq.0.dmg", label: "巨岩投擲傷害", unit: "", min: 0, max: 999, step: 1 },
           { k: "moves.1.cd", label: "巨岩投擲冷卻", unit: "秒", min: 1, max: 60, step: 0.5 },
           { k: "enrage.at", label: "狂暴血量門檻", unit: "", min: 0, max: 1, step: 0.05 },
           { k: "call", label: "呼叫同伴範圍", unit: "m", min: 0, max: 30, step: 1, note: "0＝不呼叫" }] },
    { id: "crystal", no: "004", name: "地晶怪", hp: 150, damage: 50, detect: 5, lose: 12, reach: 6, height: 1.7, radius: 0.42,
      home: [15.6, -9], speed: 1.4, wander: 0.5, cd: 1.6, stun: 0.5, respawn: 30,
      model: "crystal_model.fbx?v=2", clips: { move: "crystal_walk.fbx", attack: "crystal_throw.fbx", death: "crystal_death.fbx" },
      moveScale: 1, wanderScale: 0.6, idleLoop: true, roar: false,
      // 遠距離攻擊：投擲石頭（Goalie Throw），出手時從右手丟向玩家胸口，最遠飛 10 m；打中扣 50，玩家暈眩 0.5 秒
      //   右手往後拉（1.4 s）→ 從頭上往前甩出（約 1.62 s＝42%）出手；之後收手到 65% 就結束，進入投擲間隔
      seq: [{ act: "attack", speed: 1.2, hitAt: 0.42, end: 0.65, hand: "RightHand", hold: 0.1, throw: { speed: 11, max: 10 } }],
      moves: [                                                 // 招式池（2026-12-24）
        { id: "scatter", name: "三連散射", min: 3, max: 10, cd: 6, chance: 0.5,
          seq: [{ act: "attack", speed: 1.1, hitAt: 0.42, end: 0.65, hand: "RightHand", hold: 0.1, throw: { speed: 11, max: 10, spread: 3, angle: 18 }, dmg: 30 }] }
      ],
      enrage: { at: 0.35, speed: 1.3, anim: 1.25, cd: 0.5 },
      kite: 3.5, call: 10,                                     // 玩家靠近到 3.5 m 內就往後退，保持投擲距離
      tex: { map: "crystal_color.webp", normal: "crystal_normal.webp", double: true, small: true },
      gm: [{ k: "seq.0.throw.max", label: "投擲距離（石頭最遠飛行）", unit: "m", min: 1, max: 30, step: 0.5 },
           { k: "seq.0.throw.speed", label: "石頭飛行速度", unit: "m/s", min: 2, max: 40, step: 0.5 },
           { k: "stun", label: "被擊中暈眩時間", unit: "秒", min: 0, max: 5, step: 0.1 },
           { k: "cd", label: "兩次投擲間隔", unit: "秒", min: 0, max: 10, step: 0.1 },
           { k: "moves.0.seq.0.dmg", label: "三連散射每顆傷害", unit: "", min: 0, max: 999, step: 1 },
           { k: "moves.0.seq.0.throw.angle", label: "三連散射散開角度", unit: "°", min: 0, max: 60, step: 1 },
           { k: "moves.0.cd", label: "三連散射冷卻", unit: "秒", min: 1, max: 60, step: 0.5 },
           { k: "kite", label: "保持距離（玩家靠近就後退）", unit: "m", min: 0, max: 8, step: 0.5, note: "0＝不後退" },
           { k: "enrage.at", label: "狂暴血量門檻", unit: "", min: 0, max: 1, step: 0.05 },
           { k: "call", label: "呼叫同伴範圍", unit: "m", min: 0, max: 30, step: 1, note: "0＝不呼叫" }] },
    { id: "guard", no: "005", name: "水晶守護獸", hp: 250, damage: 40, detect: 3, lose: 9, reach: 2.6, height: 2.5, radius: 0.55,
      home: [3.7, -17.6], speed: 2.5, wander: 0.5, cd: 1.5,
      patrol: 5, leash: 10, respawn: 30,                     // 在礦脈半徑 5 m 內巡邏；玩家靠近礦脈（5 m 內）就追擊；追擊範圍＝礦脈半徑 10 m；被打倒 30 秒後重生
      // 2026-12-25 移到「光｜水晶洞窟」：五隻沿半徑 18 m 的一圈平均分開（相鄰約 21 m），守護範圍不重疊；光在入口正前方
      // 五種顏色＝地、水、火、風、光元素導師法杖水晶的顏色（skills.js 的 crystalGlow）；各自守護一座同色的水晶礦脈（vein），參數共用
      variants: [{ key: "earth", zh: "地", map: "guard_color_earth.webp", color: 0x23d06a, home: [8.2, 16.0],
                   special: { id: "special", name: "裂地岩脊", min: 0, max: 8, cd: 9, chance: 0.7, first: true,
                     seq: [{ act: "attack", speed: 1.45, hitAt: 0.44, end: 0.68, noHit: true, skill: { type: "earth", r: 9.5, n: 3, rage: 5, arc: 56, width: 1.5, speed: 11, stun: 0.5, dmg: 45 } }] } },
                 { key: "water", zh: "水", map: "guard_color_water.webp", color: 0x4aa8ff, home: [-15.6, -9.0],
                   special: { id: "special", name: "深淵漩渦", min: 0, max: 7, cd: 12, chance: 0.7, first: true,
                     seq: [{ act: "attack", speed: 1.45, hitAt: 0.44, end: 0.68, noHit: true, skill: { type: "water", r: 7.5, pull: 2.6, dur: 3.2, burst: 2.8, rage: 1.3, dmg: 50 } }] } },
                 { key: "fire", zh: "火", map: "guard_color_fire.webp", color: 0xff4a2a, home: [17.9, -1.9],
                   // 專屬技能「焚天炎環」（GuardSkills.js）：雙拳砸地 → 火牆往外擴散（跳起來躲過）→ 留下燃燒地面；狂暴時連放兩圈
                   special: { id: "special", name: "焚天炎環", min: 0, max: 7, cd: 9, chance: 0.7, first: true,
                     seq: [{ act: "attack", speed: 1.45, hitAt: 0.44, end: 0.68, noHit: true, skill: { type: "fire", r: 8, speed: 6.5, core: 2, dmg: 45, n: 6, pr: 1.25, dps: 15, dur: 4.5, rings: 1, rage: 2, gap: 0.75 } }] } },
                 { key: "wind", zh: "風", map: "guard_color_wind.webp", color: 0x9fe8ff, home: [-10.6, 14.6],
                   special: { id: "special", name: "疾風連刃", min: 0, max: 9, cd: 8, chance: 0.7, first: true,
                     seq: [{ hop: { dist: 3, dur: 0.4, h: 0.8, dust: [0xdff8ff, 0x9fe8ff] } },
                           { act: "combo", speed: 0.75, hitAt: 0.28, end: 0.5, fade: 0.12, noHit: true, skill: { type: "wind", r: 13, n: 1, rage: 1, speed: 11, width: 1.7, dmg: 30 } },
                           { act: "hook", speed: 1.5, hitAt: 0.43, end: 0.6, fade: 0.12, noHit: true, skill: { type: "wind", r: 13, n: 3, rage: 5, arc: 50, speed: 11, width: 1.7, dmg: 30 } },
                           { act: "combo", speed: 0.75, hitAt: 0.28, end: 0.55, fade: 0.12, noHit: true, skill: { type: "wind", r: 13, n: 1, rage: 3, arc: 36, speed: 13, width: 1.7, dmg: 30 } }] } },
                 { key: "light", zh: "光", map: "guard_color_light.webp", color: 0xffe9a0, home: [3.7, -17.6],
                   special: { id: "special", name: "聖光橫掃", min: 0, max: 8, cd: 11, chance: 0.7, first: true,
                     seq: [{ act: "combo", speed: 0.32, hitAt: 0.28, end: 0.75, noHit: true, skill: { type: "light", r: 9, arc: 150, sweep: 1.35, rage: 2, shield: 80, shieldT: 7, dmg: 45 } }] } }],
      model: "guard_model.fbx?v=2", clips: { move: "guard_run.fbx", attack: "guard_jump.fbx", death: "guard_death.fbx", combo: "guard_jab.fbx", hook: "guard_hook.fbx" },
      moveScale: 1, wanderScale: 0.5, roar: false,           // 站立待機：出拳架式（Lead Jab 第一格）
      // 複合式攻擊：① 跳躍攻擊（紅色範圍）→ ② 左拳（Lead Jab）→ ③ 右拳（Hook）；每一下各自判定、各扣 40，玩家中途可以閃開
      //   骨架分析：跳躍攻擊 4.77 s — 0.64 s 起跳、1.27 s 最高、約 2.1 s 雙拳砸地（44%），之後蹲伏到 3.0 s；
      //            左拳 1.17 s — 左手約 0.33 s 打到最前方（28%）；右拳 2.4 s — 右手約 1.0–1.08 s 橫掃到前方（43%）
      seq: [{ act: "attack", speed: 1.2, hitAt: 0.44, end: 0.64, area: 1.2, leap: { from: 0.13, to: 0.43, max: 3.5 } },
            { act: "combo", speed: 1.1, hitAt: 0.28, end: 0.6, fade: 0.3, range: 2.5, arc: 60, hand: "LeftHand", punch: true },
            { act: "hook", speed: 1.1, hitAt: 0.43, end: 0.7, fade: 0.15, range: 2.5, arc: 70, hand: "RightHand", punch: true }],
      moves: [                                                 // 招式池（2026-12-24）
        { id: "rush", name: "水晶衝撞", min: 3.5, max: 9, cd: 8, chance: 0.5,
          seq: [{ dash: { warn: 0.7, dist: 5, speed: 9, width: 1.3, recover: 0.25 }, dmg: 40 },
                { act: "combo", speed: 1.2, hitAt: 0.28, end: 0.6, fade: 0.15, range: 2.5, arc: 60, hand: "LeftHand", punch: true },
                { act: "hook", speed: 1.2, hitAt: 0.43, end: 0.7, fade: 0.15, range: 2.5, arc: 70, hand: "RightHand", punch: true }] },
        { id: "spikes", name: "水晶突刺", min: 2, max: 8, cd: 9, chance: 0.45,
          seq: [{ act: "attack", speed: 1.2, hitAt: 0.44, end: 0.64, noHit: true, erupt: { n: 4, r: 0.9, warn: 0.7, line: 1.5, color: "vein", fx: "crystal" }, dmg: 35 }] }
      ],
      enrage: { at: 0.35, speed: 1.2, anim: 1.2, cd: 0.5,          // 狂暴後連段加長：跳躍攻擊 → 左拳 → 右拳 → 左拳 → 右拳
        seq: [{ act: "attack", speed: 1.2, hitAt: 0.44, end: 0.64, area: 1.2, leap: { from: 0.13, to: 0.43, max: 3.5 } },
              { act: "combo", speed: 1.1, hitAt: 0.28, end: 0.6, fade: 0.3, range: 2.5, arc: 60, hand: "LeftHand", punch: true },
              { act: "hook", speed: 1.1, hitAt: 0.43, end: 0.7, fade: 0.15, range: 2.5, arc: 70, hand: "RightHand", punch: true },
              { act: "combo", speed: 1.25, hitAt: 0.28, end: 0.6, fade: 0.15, range: 2.5, arc: 60, hand: "LeftHand", punch: true },
              { act: "hook", speed: 1.25, hitAt: 0.43, end: 0.7, fade: 0.15, range: 2.5, arc: 70, hand: "RightHand", punch: true }] },
      strafe: true,
      tex: { map: "guard_color_earth.webp", normal: "guard_normal.webp", small: true },
      gm: [{ k: "seq.0.area", label: "跳躍攻擊範圍（紅圈半徑）", unit: "m", min: 0.3, max: 5, step: 0.1 },
           { k: "seq.0.leap.max", label: "最遠跳躍距離", unit: "m", min: 0.5, max: 8, step: 0.1 },
           { k: "seq.1.range", label: "左拳範圍（前方距離）", unit: "m", min: 0.5, max: 5, step: 0.05 },
           { k: "seq.1.arc", label: "左拳角度（左右各）", unit: "°", min: 10, max: 180, step: 5 },
           { k: "seq.2.range", label: "右拳範圍（前方距離）", unit: "m", min: 0.5, max: 5, step: 0.05 },
           { k: "seq.2.arc", label: "右拳角度（左右各）", unit: "°", min: 10, max: 180, step: 5 },
           { k: "cd", label: "連段結束後的間隔", unit: "秒", min: 0, max: 10, step: 0.1 },
           { k: "patrol", label: "巡邏半徑（礦脈周圍）", unit: "m", min: 1, max: 15, step: 0.5, note: "玩家進入這個範圍也會被發現" },
           { k: "moves.0.seq.0.dmg", label: "水晶衝撞傷害", unit: "", min: 0, max: 999, step: 1 },
           { k: "moves.0.cd", label: "水晶衝撞冷卻", unit: "秒", min: 1, max: 60, step: 0.5 },
           { k: "moves.1.seq.0.dmg", label: "水晶突刺傷害", unit: "", min: 0, max: 999, step: 1 },
           { k: "moves.1.cd", label: "水晶突刺冷卻", unit: "秒", min: 1, max: 60, step: 0.5 },
           { k: "variants.2.special.seq.0.skill.dmg", label: "火・焚天炎環傷害", unit: "", min: 0, max: 999, step: 1 },
           { k: "variants.2.special.seq.0.skill.r", label: "火・焚天炎環半徑", unit: "m", min: 3, max: 14, step: 0.5 },
           { k: "variants.2.special.seq.0.skill.speed", label: "火・火牆擴散速度", unit: "m/s", min: 2, max: 15, step: 0.5 },
           { k: "variants.2.special.seq.0.skill.dps", label: "火・燃燒地面每秒傷害", unit: "", min: 0, max: 999, step: 1 },
           { k: "variants.2.special.cd", label: "火・焚天炎環冷卻", unit: "秒", min: 2, max: 60, step: 0.5 },
           { k: "variants.0.special.seq.0.skill.dmg", label: "地・裂地岩脊傷害", unit: "", min: 0, max: 999, step: 1 },
           { k: "variants.0.special.seq.0.skill.r", label: "地・裂縫長度", unit: "m", min: 3, max: 16, step: 0.5 },
           { k: "variants.0.special.seq.0.skill.stun", label: "地・暈眩時間", unit: "秒", min: 0, max: 3, step: 0.1 },
           { k: "variants.0.special.cd", label: "地・裂地岩脊冷卻", unit: "秒", min: 2, max: 60, step: 0.5 },
           { k: "variants.1.special.seq.0.skill.dmg", label: "水・漩渦爆開傷害", unit: "", min: 0, max: 999, step: 1 },
           { k: "variants.1.special.seq.0.skill.pull", label: "水・漩渦拉力", unit: "m/s", min: 0, max: 4.5, step: 0.1, note: "玩家跑步約 5 m/s 以上，拉力太大會跑不掉" },
           { k: "variants.1.special.seq.0.skill.r", label: "水・漩渦半徑", unit: "m", min: 3, max: 12, step: 0.5 },
           { k: "variants.1.special.cd", label: "水・深淵漩渦冷卻", unit: "秒", min: 5, max: 60, step: 0.5 },
           { k: "variants.3.special.seq.1.skill.dmg", label: "風・第一刀傷害", unit: "", min: 0, max: 999, step: 1 },
           { k: "variants.3.special.seq.2.skill.dmg", label: "風・第二刀（扇形）傷害", unit: "", min: 0, max: 999, step: 1 },
           { k: "variants.3.special.seq.3.skill.dmg", label: "風・第三刀傷害", unit: "", min: 0, max: 999, step: 1 },
           { k: "variants.3.special.cd", label: "風・疾風連刃冷卻", unit: "秒", min: 2, max: 60, step: 0.5 },
           { k: "variants.4.special.seq.0.skill.dmg", label: "光・聖光橫掃傷害", unit: "", min: 0, max: 999, step: 1 },
           { k: "variants.4.special.seq.0.skill.r", label: "光・光束長度", unit: "m", min: 3, max: 14, step: 0.5 },
           { k: "variants.4.special.seq.0.skill.shield", label: "光・聖光護盾", unit: "", min: 0, max: 999, step: 5 },
           { k: "variants.4.special.cd", label: "光・聖光橫掃冷卻", unit: "秒", min: 2, max: 60, step: 0.5 },
           { k: "enrage.at", label: "狂暴血量門檻", unit: "", min: 0, max: 1, step: 0.05 },
           { k: "leash", label: "追擊範圍（礦脈半徑）", unit: "m", min: 2, max: 30, step: 0.5, note: "玩家離礦脈超過這個距離，守護獸回去守護（受的傷不回補）" }] },
    // BOSS：模型只有骨架，動作與狀態在 character/js/DragonBoss.js；seq 只是讓共用程式讀得到（不使用）
    { id: "dragon", no: "101", name: "噴火龍", boss: "dragon", hp: 2000, damage: 40, detect: 14, lose: 34, reach: 8, height: 4.2, radius: 1.5,
      home: [24, -19], speed: 2.4, wander: 1.2, respawn: 1800, model: "dragon.glb?v=2", clips: {}, seq: [{}], tex: {},
      fly: { height: 6, speed: 8, patrol: 16 },                                                  // 飛行高度、速度、閒置時的空中巡邏秒數
      breath: { warn: 1.1, dur: 2.6, range: 10, arc: 40, dps: 45, cd: 2.2, times: 2 },           // 烈焰吐息：扇形；噴 times 次後起飛
      strafe: { warn: 1.3, len: 24, width: 6, speed: 11, dmg: 50 },                              // 天火燎原：空中俯衝，長條火海
      land: { warn: 1.3, r: 4.5, dmg: 40, rest: 1.6 },                                           // 隕落震擊：降落重擊；rest＝落地後的空檔
      burn: { dps: 15, dur: 4 },                                                                 // 燃燒地面
      enrage: { at: 0.35, speed: 1.25, cd: 0.6, dmg: 1.2, runs: 2 },                             // 狂暴：變快、傷害 ×1.2、俯衝連續 2 次
      gm: [{ k: "fly.height", label: "飛行高度", unit: "m", min: 3, max: 12, step: 0.5 },
           { k: "fly.speed", label: "飛行速度", unit: "m/s", min: 3, max: 16, step: 0.5 },
           { k: "breath.range", label: "烈焰吐息距離", unit: "m", min: 4, max: 20, step: 0.5 },
           { k: "breath.arc", label: "烈焰吐息角度（左右各）", unit: "°", min: 20, max: 80, step: 5 },
           { k: "breath.dps", label: "烈焰吐息每秒傷害", unit: "", min: 0, max: 999, step: 1 },
           { k: "breath.cd", label: "烈焰吐息冷卻", unit: "秒", min: 0.5, max: 30, step: 0.1 },
           { k: "breath.times", label: "噴幾次吐息後起飛", unit: "次", min: 1, max: 10, step: 1 },
           { k: "strafe.len", label: "天火燎原長度", unit: "m", min: 8, max: 40, step: 1 },
           { k: "strafe.width", label: "天火燎原寬度", unit: "m", min: 2, max: 12, step: 0.5 },
           { k: "strafe.dmg", label: "天火燎原傷害", unit: "", min: 0, max: 999, step: 1 },
           { k: "land.r", label: "降落震擊範圍（半徑）", unit: "m", min: 1, max: 10, step: 0.5 },
           { k: "land.dmg", label: "降落震擊傷害", unit: "", min: 0, max: 999, step: 1 },
           { k: "burn.dps", label: "燃燒地面每秒傷害", unit: "", min: 0, max: 999, step: 1 },
           { k: "burn.dur", label: "燃燒地面持續時間", unit: "秒", min: 1, max: 20, step: 0.5 },
           { k: "enrage.at", label: "狂暴血量門檻", unit: "", min: 0, max: 1, step: 0.05, note: "血量低於這個比例時狂暴（0.35＝35%）" }] }
  ];

  var COMMON = [
    { k: "height", label: "身高", unit: "m", min: 0.5, max: 10, step: 0.05 },
    { k: "hp", label: "生命值", unit: "", min: 1, max: 99999, step: 1 },
    { k: "speed", label: "移動速度（追擊）", unit: "m/s", min: 0.1, max: 8, step: 0.1 },
    { k: "wander", label: "移動速度（閒晃）", unit: "m/s", min: 0.1, max: 4, step: 0.05 },
    { k: "detect", label: "主動追擊距離", unit: "m", min: 0.5, max: 30, step: 0.5, note: "玩家進入這個距離內，怪獸會吼叫並追擊" },
    { k: "lose", label: "放棄追擊距離", unit: "m", min: 1, max: 50, step: 0.5, note: "玩家離開這個距離，怪獸回出生點（受的傷不回補）" },
    { k: "reach", label: "開始攻擊距離", unit: "m", min: 0.3, max: 10, step: 0.05, note: "追到這個距離內就發動攻擊" },
    { k: "damage", label: "每一下攻擊傷害", unit: "", min: 0, max: 9999, step: 1 },
    { k: "respawn", label: "重生時間", unit: "秒", min: 1, max: 3600, step: 1, note: "被打倒後幾秒在出生點重生一隻新的（滿血），預設 30 秒（BOSS 噴火龍 1800 秒＝30 分鐘）；水晶守護獸重生後礦脈恢復" }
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
  /** 招式池說明（所有怪獸共用）：額外招式、狂暴、走位、保持距離、呼叫同伴 */
  function moveText(d, mv) {
    var p = mv.seq[0], t = "";
    if (p.blink) t = "隱形時瞬移到玩家背後（背後地面先出現紫色圈 " + n(p.blink.warn) + " 秒），現身後立刻抓擊，扣 " + n(mv.seq[1] && mv.seq[1].dmg != null ? mv.seq[1].dmg : d.damage);
    else if (p.hop) t = "剛被打到時往後跳開 " + n(p.hop.dist) + " m，拉開距離";
    else if (p.dash) t = "地上先出現 " + n(p.dash.dist) + " m 長的衝刺路線（預警 " + n(p.dash.warn) + " 秒，最後 0.2 秒鎖定方向），然後直線衝過去，撞到扣 " + n(p.dmg != null ? p.dmg : d.damage) + (mv.seq.length > 1 ? "，衝到面前再接連段" : "") + "；衝完喘口氣 " + n(p.dash.recover || 0.6) + " 秒";
    else if (p.erupt) {
      var E = p.erupt;
      if (E.at === "self") t = "以自己為中心標出半徑 " + n(E.r) + " m 的震波圈，" + n(E.warn) + " 秒後震波擴散，圈內扣 " + n(p.dmg) + "（跳起來可以躲過）";
      else if (E.line) t = "砸地後朝玩家方向一路標出 " + n(E.n) + " 個圈，依序冒出水晶突刺，圈內扣 " + n(p.dmg);
      else t = "砸地後在玩家腳下和預測位置標出 " + n(E.n) + " 個圈，" + n(E.warn) + " 秒後噴發，圈內扣 " + n(p.dmg);
    } else if (p.throw) t = (p.throw.spread > 1 ? "一次丟出 " + n(p.throw.spread) + " 顆石頭（左右散開 " + n(p.throw.angle || 18) + "°），每顆扣 " : "抓起大岩石投向玩家（最遠 " + n(p.throw.max) + " m），扣 ") + n(p.dmg != null ? p.dmg : d.damage) + (p.stun ? "、暈眩 " + n(p.stun) + " 秒" : "");
    return mv.name + "（玩家在 " + n(mv.min || 0) + "～" + n(mv.max) + " m）：" + t + "；冷卻 " + n(mv.cd) + " 秒。";
  }
  function extras(d) {
    var t = "", mv = d.moves || [];
    if (mv.length) t += "招式池（依距離挑招、各自冷卻，出招時頭上顯示招式名稱）：" + mv.map(function (m, i) { return "①②③④⑤"[i] + " " + moveText(d, m); }).join("");
    (d.variants || []).forEach(function (v) {
      if (!v.special) return; var S = v.special, k = (S.seq[0].skill || S.seq[1].skill), H = "【" + v.zh + "守護獸專屬】" + S.name + "（玩家在 " + n(S.max) + " m 內）：", E2 = "；冷卻 " + n(S.cd) + " 秒。";
      if (k.type === "earth") t += H + "砸地後 " + n(k.n) + " 道裂縫朝玩家散開，岩刺一路竄到 " + n(k.r) + " m，被刺中扣 " + n(k.dmg) + "、暈眩 " + n(k.stun) + " 秒；站在裂縫之間或跳起來可以躲過。狂暴時 " + n(k.rage) + " 道" + E2;
      if (k.type === "water") t += H + "腳下出現半徑 " + n(k.r) + " m 的漩渦，每秒把玩家往中心拉 " + n(k.pull) + " m，" + n(k.dur) + " 秒後在中心 " + n(k.burst) + " m 內爆開，扣 " + n(k.dmg) + "；用跑的可以離開，不動明王陣（霸體）不會被拉動。狂暴時拉力 ×" + n(k.rage) + E2;
      if (k.type === "wind") t += H + "先後跳拉開距離，再連射三次風刃（單發、扇形 " + n(S.seq[2].skill.n) + " 道、單發），每次出手最多扣 " + n(k.dmg) + "；往左右閃開。狂暴時扇形 " + n(S.seq[2].skill.rage) + " 道、最後一刀 " + n(S.seq[3].skill.rage) + " 道" + E2;
      if (k.type === "light") t += H + "先替自己加 " + n(k.shield) + " 點護盾（最多 " + n(k.shieldT) + " 秒），再用長 " + n(k.r) + " m 的光束橫掃 " + n(k.arc) + "°，掃到扣 " + n(k.dmg) + "；跳起來或退到範圍外可以躲過。狂暴時來回掃 " + n(k.rage) + " 次" + E2;
      if (k.type === "fire") t += "【" + v.zh + "守護獸專屬】" + v.special.name + "（玩家在 " + n(v.special.max) + " m 內）：地上標出半徑 " + n(k.r) + " m 的預警圈，雙拳砸地後火牆往外擴散，掃到扣 " + n(k.dmg) + "，跳起來可以躲過；近身 " + n(k.core) + " m 內會被爆炸打中。沿路留下 " + n(k.n) + " 塊燃燒地面 " + n(k.dur) + " 秒，踩到每秒扣 " + n(k.dps) + "。狂暴時連放 " + n(k.rage) + " 圈；冷卻 " + n(v.special.cd) + " 秒。";
    });
    if (d.enrage) t += "血量低於 " + n(d.enrage.at * 100) + "% 時狂暴：身體泛紅、冒火星，移動 ×" + n(d.enrage.speed) + "、出招 ×" + n(d.enrage.anim) + "、冷卻 ×" + n(d.enrage.cd) + (d.enrage.seq ? "，連段加長為 " + d.enrage.seq.length + " 段" : "") + "。";
    if (d.strafe) t += "冷卻中會繞著玩家走位。";
    if (d.kite) t += "冷卻中玩家靠近到 " + n(d.kite) + " m 內會往後退，保持距離。";
    if (d.call) t += "發現玩家時會呼叫 " + n(d.call) + " m 內的同伴一起追擊。";
    return t;
  }
  function describe(d) {
    if (d.boss === "dragon") {
      var b = d.breath, f = d.strafe, l = d.land, e = d.enrage;
      return { attack: "BOSS，位在練習場「熔岩裂谷」東北側的岩台。平時在地面休息、散步，偶爾起飛盤旋巡邏。玩家進入 " + n(d.detect) + " m 內（或被技能打到）就吼叫開戰；離開 " + n(d.lose) + " m 外，飛回出生點（受的傷不會回補）。① 烈焰吐息：走近後向前方扇形噴火，由一側掃到另一側，被燒到每秒扣 " + n(b.dps) + "；每噴 " + n(b.times) + " 次就起飛。② 天火燎原：飛到空中瞄準，沿長條路線俯衝噴火，扣 " + n(f.dmg) + "。③ 隕落震擊：降落時砸地，扣 " + n(l.dmg) + "（跳起來可以躲過）；落地後有 " + n(l.rest) + " 秒空檔。燒過的地面會繼續燃燒 " + n(d.burn.dur) + " 秒以上，踩到每秒扣 " + n(d.burn.dps) + "。血量低於 " + n(e.at * 100) + "% 時狂暴：動作 ×" + n(e.speed) + "、傷害 ×" + n(e.dmg) + "，天火燎原連續 " + n(e.runs) + " 次。飛行中也能被技能打中。被打倒 " + n(d.respawn / 60) + " 分鐘後重生（用實際時間計算，離開場景或重新整理照樣倒數）。",
               range: "地上都會先出現紅色預警。① 烈焰吐息：前方 " + n(b.range) + " m、左右各 " + n(b.arc) + "°，預警 " + n(b.warn) + " 秒。② 天火燎原：長 " + n(f.len) + " m、寬 " + n(f.width) + " m，預警 " + n(f.warn) + " 秒。③ 隕落震擊：落點半徑 " + n(l.r) + " m，預警 " + n(l.warn) + " 秒。" };
    }
    var r = describe0(d); r.attack += extras(d); return r;
  }
  function describe0(d) {
    var head = "玩家進入 " + n(d.detect) + " m 內：怪獸" + (d.roar === false ? "立刻" : "吼叫，接著") + "以 " + n(d.speed) + " m/s 追擊（被技能打到也會追過來）；追到 " + n(d.reach) + " m 內發動攻擊。玩家離開 " + n(d.lose) + " m 外，怪獸回出生點（受的傷不會回補）。被打倒 " + n(d.respawn) + " 秒後，在出生點重生一隻新的（滿血）。";
    if (d.id === "vampire") {
      var a = d.seq[0], b = d.seq[1];
      return { attack: head + "隱形能力：平常是半透明的隱形狀態，玩家的技能鎖定不到、也打不到；水元素導師發動「靈泉聲納」，波紋碰到能量吸血鬼時解除隱形，現形時間和靈泉聲納的標記時間一樣（目前 " + sonarMark() + " 秒，這段時間可以攻擊），時間到再次隱形；被打倒重生後也是隱形的。隱形中仍會追擊、攻擊玩家。" + "攻擊連段：① 跳落重擊（扣 " + n(d.damage) + "）→ ② 落地後右手抓擊（扣 " + n(d.damage) + "）；抓中時吸取玩家的能量（一道道能量光從玩家胸口被吸進能量吸血鬼口中，只是特效，怪獸不回血）。每一下各算一次被擊中。",
               range: "① 跳落重擊：起跳時以玩家位置為中心，在地上顯示紅色圓圈（半徑 " + n(a.area) + " m），能量吸血鬼跳向圓心（最遠 " + n(a.leap.max) + " m），落地時玩家在圈內才被打中。② 抓擊：怪獸前方 " + n(b.range) + " m、左右各 " + n(b.arc) + "° 內才被打中。" };
    }
    if (d.id === "guard") {
      var j = d.seq[0], l = d.seq[1], h2 = d.seq[2];
      return { attack: "任務：守護地、水、火、風、光五種水晶礦脈，防止玩家採集；位在練習場「光｜水晶洞窟」，共五隻，各守護一座同色的水晶礦，水晶顏色分別對應五位元素導師法杖上的水晶（參數共用）。平時在礦脈半徑 " + n(d.patrol) + " m 內巡邏，玩家靠近礦脈（" + n(d.patrol) + " m 內）或進入 " + n(d.detect) + " m 內就追擊；玩家離礦脈超過 " + n(d.leash) + " m 就回去守護（受的傷不會回補）。被打倒 " + n(d.respawn) + " 秒後重生。採集：打倒礦脈的守護獸後，靠近礦脈按 E（抓取），法杖換成十字鎬，由上往下敲擊水晶 3 下，礦脈裂開後消失，獲得 3～8 顆同色水晶；地元素導師也可以用「大地脈衝」直接震碎礦脈，立刻獲得水晶。守護獸全部重生後礦脈恢復。" + "以 " + n(d.speed) + " m/s 追擊；追到 " + n(d.reach) + " m 內發動攻擊。複合式攻擊：① 跳躍攻擊 → ② 左拳 → ③ 右拳，每一下各扣 " + n(d.damage) + "、各自判定（不會因為前一下命中就必中），玩家中途可以閃開；連段結束後間隔 " + n(d.cd) + " 秒。每一下各算一次被擊中。",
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
    return { attack: head + "攻擊：雙手錘擊，每一下扣 " + n(d.damage) + "，算一次被擊中。",
             range: "錘擊：怪獸前方 " + n(s.range) + " m、左右各 " + n(s.arc) + "° 內才被打中。" };
  }
  function save(ov) { try { if (ov && Object.keys(ov).length) w.localStorage.setItem(KEY, JSON.stringify(ov)); else w.localStorage.removeItem(KEY); } catch (e) {} }
  function load() { try { return JSON.parse(w.localStorage.getItem(KEY) || "null") || {}; } catch (e) { return {}; } }

  w.MF_MONSTERS = { list: LIST, common: COMMON, fields: fields, get: get, merged: merged, describe: describe, save: save, load: load };
})(window);
