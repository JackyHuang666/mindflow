/*!
 * 技能設定檔（CharacterSkillSystem 讀取）：名稱、元素、顏色、動作、特效、冷卻、威力都在這裡改，不寫死在角色控制器。
 *
 * 元素：EARTH 地、WATER 水、FIRE 火、WIND 風、LIGHT 光
 * 技能類型（type）：basic 基礎、charge 蓄力、defense 防禦、attack 攻擊、ultimate 終極
 *
 * 動作（anim）填動作庫 character/anims/library.js 的 id（Mixamo 骨架動畫）：
 *   charge：蓄力時循環播放；cast：放開後播一次，releaseAt＝動作進行到幾成時發射
 *   目前動作庫沒有專用的「蓄力」「防禦」動作：蓄力暫用「雙手施咒」循環；防禦尚無對應動作（待補 Mixamo 動作）。
 *
 * 狀態：ready＝已完成可施放；ready: "lab"＝試做中，只在練習場出現（確認後改成 true）；planned＝架構已預留，尚未實作。
 * 同步：ready 的技能會自動出現在技能樹（角色檔案 → 技能樹）、練習場、3D 學院（三處都讀這個檔案）。
 *   pos＝技能欄位位置編號（1 能量球、2 瞬移、3 範圍魔法、4～8＝元素導師特殊技能 1～5）；special＋element＝技能樹該元素技能書的第幾個特殊技能。
 * 圖示：ico＝圖示代號，圖檔是 character/skills/icons/<元素>-<代號>.webp（tools/skill_icons.py 產生）；同一招在每個元素各有一張。icon 是沒有圖檔時的備用符號。
 */
(function (w) {
  "use strict";
  var dir = ((w.document && w.document.currentScript && w.document.currentScript.src) || "").replace(/skills\.js.*$/, "");
  w.MFCHAR_SKILLS = {
    /** 技能在某個元素的圖示網址；沒有就回傳空字串 */
    picOf: function (sk, el) { return sk && sk.ico && (el || sk.element) ? dir + "icons/" + (el || sk.element) + "-" + sk.ico + ".webp?v=1" : ""; },
    version: 1,
    // crystal／glow＝各元素導師法杖水晶的顏色（和 character/models/models.js 的 style 一致）。
    // 技能系統用「目前法杖水晶的顏色最接近哪個元素」判斷施放者的元素，新造型不用另外接線。
    elements: {
      earth: { zh: "地", color: 0x6fc98a, glow: 0xb8f5a0, crystal: 0x1f9e55, crystalGlow: 0x23d06a },
      water: { zh: "水", color: 0x5fb2ff, glow: 0xbfe6ff, crystal: 0x2f6fe0, crystalGlow: 0x4aa8ff },
      fire:  { zh: "火", color: 0xff7a2a, glow: 0xffd36b, crystal: 0xd8202a, crystalGlow: 0xff4a2a },
      wind:  { zh: "風", color: 0xb49bff, glow: 0xe6dcff, crystal: 0xbff0ff, crystalGlow: 0x9fe8ff },
      light: { zh: "光", color: 0xffe08a, glow: 0xfffbe6, crystal: 0xfff4c8, crystalGlow: 0xffe9a0 }
    },
    skills: [
      {
        // 技能 1「能量球」（id 沿用 fire_charge_ball，已儲存的按鍵與位置設定不受影響）
        // 特效依施放者元素：火元素導師＝火球（下面 vfx）；地、水、風、光＝同樣的能量球換成法杖水晶的顏色（variants）
        id: "fire_charge_ball", element: "fire", type: "charge", ready: true,
        tree: {                                                   // 技能樹說明（簡短）
          brief: "發射會追蹤目標的能量球，蓄力越久越強。",
          rows: [["傷害", "10～30"], ["距離", "14 m，爆炸半徑 0.6～1.3 m"]],
          pc: "按住 Q 蓄力，放開發射", mobile: "按住 1 蓄力，放開發射"
        },
        label: "能量球", short: "能量球", icon: "🔮", ico: "energy", key: "KeyF", pos: 1,   // pos：技能欄位位置編號
        anim: { charge: "castSpell2H", cast: "magicAttack1", releaseAt: 0.42, speed: 1 },
        charge: { min: 0.2, full: 1.4, autoRelease: 4 },          // 秒：短於 min＝點擊施展（最小火球）；full＝蓄滿；按住超過 autoRelease 自動發射
        cooldown: 3,                                              // 秒（發射後開始計算）
        aimAssist: { cone: 70, dragCone: 45, range: 14, homing: 4 },   // 輔助瞄準：鏡頭前方 ±70°、拖曳方向 ±45°、14 公尺內自動鎖定；火球每秒最多轉 4 弧度追蹤
        power: { min: 10, max: 30 },                              // 依蓄力比例
        projectile: { speed: [7, 11], radius: [0.09, 0.2], range: 14, height: 1.05, splash: [0.6, 1.3] },
        vfx: {                                                    // 火元素：火球
          core: 0xffa21a, glow: 0xe8340a,                         // 火球：橘色核心＋紅色光暈（中心會自動加上亮黃熱點）
          charge: { color: [0xffa020, 0xe83008], rate: 26 },      // 蓄力：每秒聚集的粒子數
          trail: { color: [0xff9a18, 0xb82206], rate: 70, size: [0.17, 0.03] },
          explode: { color: [0xffb01a, 0xd02408], count: 80, ring: 0xff6a14, flash: 0xff8a14 },
          fizzle: { color: [0xffb060, 0x401005], count: 14 },
          smoke: [0xff8a3a, 0x6a5a54]                             // 爆炸後的熱氣＋煙
        },
        // 其他元素：能量球換成法杖水晶的顏色（core＝水晶發光色、glow＝水晶色、hot＝中心亮點）。
        // 風、光的水晶很淡，外圈光暈稍微加深一點，白天場景才看得清楚。
        variants: {
          earth: { core: 0x23d06a, glow: 0x1f9e55, hot: 0xdcffe4,
            charge: { color: [0x7be89a, 0x1f9e55], rate: 26 }, trail: { color: [0x5fe08a, 0x14703c], rate: 70, size: [0.17, 0.03] },
            explode: { color: [0x9af0b0, 0x1f9e55], count: 80, ring: 0x23d06a, flash: 0x6fe89a },
            fizzle: { color: [0x9af0b0, 0x0e3a20], count: 14 }, smoke: [0x8fd8a0, 0x7a8a72] },
          water: { core: 0x4aa8ff, glow: 0x2f6fe0, hot: 0xe4f4ff,
            charge: { color: [0x8fd0ff, 0x2f6fe0], rate: 26 }, trail: { color: [0x6abaff, 0x1d4aa8], rate: 70, size: [0.17, 0.03] },
            explode: { color: [0xb0e0ff, 0x2f6fe0], count: 80, ring: 0x4aa8ff, flash: 0x8fd0ff },
            fizzle: { color: [0xb0e0ff, 0x10284a], count: 14 }, smoke: [0xa8d8ff, 0x8aa8c8] },
          wind: { core: 0x9fe8ff, glow: 0x6fcfea, hot: 0xffffff,
            charge: { color: [0xd8f8ff, 0x6fcfea], rate: 26 }, trail: { color: [0xc8f4ff, 0x5ab8d8], rate: 70, size: [0.17, 0.03] },
            explode: { color: [0xe8fbff, 0x6fcfea], count: 80, ring: 0x9fe8ff, flash: 0xc8f4ff },
            fizzle: { color: [0xe8fbff, 0x4a8aa0], count: 14 }, smoke: [0xe8fbff, 0xa8c8d0] },
          light: { core: 0xffe9a0, glow: 0xf0c64a, hot: 0xffffff,
            charge: { color: [0xfff8dc, 0xf0c040], rate: 26 }, trail: { color: [0xfff0b0, 0xd8a830], rate: 70, size: [0.17, 0.03] },
            explode: { color: [0xfffbe6, 0xf0c040], count: 80, ring: 0xffe08a, flash: 0xfff0b0 },
            fizzle: { color: [0xfffbe6, 0x8a6a20], count: 14 }, smoke: [0xfff4c8, 0xd8c8a0] }
        }
      },
      {
        // 技能 3「範圍魔法」：五元素導師各自的範圍攻擊（特效在 character/js/ElementalAoEManager.js）
        // 按住＝瞄準（地上出現範圍圈；手機拖曳移動範圍、電腦跟著滑鼠，不鎖定目標；範圍內的目標腳下出現紅圈），放開＝施放；動作播到 releaseAt 那一刻爆發並結算傷害
        id: "aoe_area_magic", type: "aoe", ready: true,
        treeNo: 3,                                                // 技能樹「基礎技能」顯示的編號（和技能欄位相同）
        tree: {
          brief: "在選定範圍降下元素魔法，範圍內的目標都會受傷。",
          rows: [["傷害", "25"], ["範圍", "半徑 5 m，最遠 10 m"]],
          pc: "按住 E 用滑鼠選範圍，放開施放", mobile: "按住 3 拖曳選範圍，放開施放"
        },
        label: "範圍魔法", short: "範圍魔法", icon: "💥", ico: "area", key: "KeyG", pos: 3,
        anim: { cast: "areaAttack1", releaseAt: 0.5, speed: 1.4, dur: 3 },   // 動作庫「範圍魔法 1」（原長約 3 秒，1.4 倍速 → 出手約 1.06 秒，整段特效約 2.5 秒）
        charge: { autoRelease: 5 },                              // 按住瞄準超過 5 秒自動施放
        cooldown: 6,
        power: { min: 25, max: 25 },
        area: { radius: 5, range: 10, dist: 5 },                  // 半徑 5 公尺、最遠施放距離、沒拖曳時施放在鏡頭正前方幾公尺
        aimAssist: { cone: 70, dragCone: 45, range: 10 },
        names: { earth: "大地脈動", water: "潮汐漩渦", fire: "烈焰新星", wind: "疾風領域", light: "聖光審判" }
      },
      // ---- 以下為預留架構 ----
      {
        // 基礎技能 2「瞬移」（技能欄位 2）：五元素導師共用規則，特效依元素（character/js/BlinkFX.js）；els＝已做好特效的元素
        id: "blink_step", type: "blink", ready: true, els: ["earth", "water", "fire", "wind", "light"],
        label: "瞬移", short: "瞬移", icon: "💨", ico: "blink", key: "Digit5", pos: 2, treeNo: 2,   // 技能欄 2 的按鍵（電腦的 LoL 操作介面＝W）
        names: { earth: "遁地行", water: "流影步", fire: "焰閃", wind: "乘風步", light: "光躍" },
        cooldown: 2,
        blink: { dist: 6, min: 0.4, up: 0.45, drop: 1.5, out: 0.08, go: 0.1, in: 0.18 },   // 公尺：距離、最短、可上的高度、可下的高度；秒：起步、移動、現身（起步＋移動期間免疫傷害）
        tree: {
          brief: "瞬間移動一小段距離，移動的瞬間不會受到傷害。",
          rows: [["距離", "6 m"], ["免疫", "移動的瞬間"]],
          pc: "按 W，往滑鼠方向瞬移", mobile: "點 2 往搖桿方向瞬移；按住拖曳可指定方向"
        },
        desc: "往指定方向瞬間移動 6 公尺，移動的瞬間免疫傷害；不能穿過牆壁，路徑不會造成傷害。"
      },
      {
        // 地元素特殊技能 1（技能欄位 4）：技能欄位 4～8＝元素導師特殊技能 1～5
        id: "earth_terra_blueprint", element: "earth", only: "earth", type: "terrain", special: 1, ready: true,
        tree: {
          brief: "改變 2m×2m 的地形：整平、隆起或凹陷，可以一路疊高做成樓梯。",
          rows: [["大小", "2 m × 2 m"], ["距離", "8 m"], ["充能", "3 次，每 4 秒補 1 次"], ["高度", "每格 0.25 m，不限高低"], ["限制", "自動避開角色站的地方；3D 學院 2 分鐘後恢復"]],
          pc: "按 R 進入，滑鼠選位置；按住左鍵上下拖調高度，放開施放；右鍵取消",
          mobile: "按住 4 拖曳選位置，放開；再按住 4 上下拖調高度，放開施放"
        },
        label: "大地藍圖", short: "大地藍圖", icon: "🟩", ico: "blueprint", key: "Digit1", pos: 4,
        anim: { cast: "magicAttack2", releaseAt: 0.42, speed: 1.2, dur: 1.6 },   // 動作庫「單手魔法攻擊 2」
        charge: { autoRelease: 6 },                               // 按住瞄準超過 6 秒自動施放
        cooldown: 4,                                             // 充能：每幾秒補 1 次
        aimAssist: { range: 8 },                                  // 電腦：游標指向的地面（最遠 8 公尺）
        terrain: { size: 2, charges: 3, range: 8, dist: 2.5 },                         // size：土塊邊長（公尺）；range：最遠施放距離（公尺）；dist：手機直接點一下時放在鏡頭正前方幾公尺
        desc: "切換開關：按一下進入藍圖模式。XY＝選地面方格（電腦：滑鼠；手機：按住 4 號鈕往外拖曳，放開鎖定），Z＝高度（電腦：按住左鍵上下拖、滾輪；手機：再按住 4 號鈕往上／下拖，放開施放），每格 0.25 m，沒有上下限；土塊 2m×2m、位置對齊 0.25 m 網格，和其他土塊有 0.25×0.25 的面重疊就能往上疊、往下挖（可錯開做樓梯）。Z＝0 施放＝整平為可建造平台。只能改變環境：角色、怪獸站著的地方會自動扣除，其餘照常改變。電腦右鍵、手機 4 號鈕旁的 ✖＝取消。最遠 8 公尺，可以連續施放 3 次，每 4 秒補 1 次。"
      },
      {
        // 地元素特殊技能 2（技能欄位 5）
        id: "earth_boulder_carry", element: "earth", only: "earth", type: "lift", special: 2, ready: true,
        tree: {
          brief: "隔空舉起巨石、機關方塊或資源箱，帶著移動，再投擲到機關壓板。",
          rows: [["距離", "10 m"]],
          pc: "按住 A 用滑鼠選物體，放開舉起；左鍵投擲，右鍵放下",
          mobile: "按住 5 拖曳選物體，放開舉起；再按住 5 拖曳選落點，放開投擲"
        },
        label: "巨岩搬運", short: "巨岩搬運", icon: "🪨", ico: "boulder", key: "Digit2", pos: 5,
        anim: { hold: "castSpell2H" },                             // 動作庫「雙手施咒」：舉起時做一次（移動中＝上半身），之後不再重複
        cooldown: 8,                                              // 投擲後開始冷卻
        aimAssist: { range: 10 },
        lift: { range: 10, snap: 1.3 },                           // range：最遠施放／投擲距離；snap：落點離機關壓板多近就自動對準壓板
        desc: "指向目標、瞬發：隔空舉起 10 公尺內的巨石、機關方塊或重型資源箱，可以帶著移動，再投擲到指定位置（例如機關壓板）。電腦：按 2 舉起游標指向的物體，左鍵或再按 2 投擲到游標位置，右鍵放下。手機：點 5 號鈕舉起面前的物體，再按住 5 號鈕拖曳指向落點、放開投擲（直接點一下＝投到面前的壓板）。投擲後冷卻 8 秒。"
      },
      {
        // 地元素特殊技能 3（技能欄位 6）
        id: "earth_immovable_ward", element: "earth", only: "earth", type: "ward", special: 3, ready: true,
        label: "不動明王陣", short: "不動明王陣", icon: "🏵️", ico: "array", key: "Digit3", pos: 6,
        anim: { cast: "areaAttack2", releaseAt: 0.45, speed: 1.3, dur: 2.4, recover: 0.4 },   // 動作庫「範圍魔法 2」：猛踏地面的瞬間展開法陣
        cooldown: 18,
        ward: { radius: 3, duration: 5, regen: 20 },             // 半徑（公尺）、持續（秒）、護盾每秒回復
        tree: {
          brief: "猛踏地面，在腳下展開防禦法陣；陣內隊友獲得霸體，護盾持續回復。",
          rows: [["範圍", "半徑 3 m"], ["持續", "5 秒"], ["效果", "霸體（免疫擊退、吹飛、打斷）；護盾每秒 +20，上限 100（5 秒補滿）"]],
          pc: "按 S 施放", mobile: "點 6 施放"
        },
        desc: "原地部署、持續 5 秒：猛踏地面在腳下展開防禦法陣，半徑 3 公尺內所有隊友獲得霸體，並持續回復護盾。"
      },
      {
        // 地元素特殊技能 4（技能欄位 7）
        id: "earth_pulse", element: "earth", only: "earth", type: "pulse", special: 4, ready: true,
        label: "大地脈衝", short: "大地脈衝", icon: "💠", ico: "pulse", key: "Digit4", pos: 7,
        anim: { cast: "magicAttack2H", releaseAt: 0.45, speed: 1.2, dur: 2, recover: 0.4 },   // 動作庫「雙手魔法攻擊」：擊掌的瞬間發出震地波
        cooldown: 12,
        pulse: { radius: 5, power: 60 },
        tree: {
          brief: "向四周發出震地波，震碎礦石與採集物，並把範圍內的資源吸到身上；範圍內的怪獸會受傷。",
          rows: [["範圍", "半徑 5 m"], ["傷害", "60"]],
          pc: "按 D 施放", mobile: "點 7 施放"
        },
        desc: "範圍釋放、瞬發：向四周發出震地波，震碎周圍礦石與採集物，並將半徑 5 公尺內的資源掉落物吸到角色身上；範圍內的怪獸會受到傷害。"
      },
      {
        // 地元素特殊技能 5（技能欄位 8）
        id: "earth_bulwark", element: "earth", only: "earth", type: "bulwark", special: 5, ready: true,
        label: "厚土庇護壁", short: "庇護壁", icon: "🛡️", ico: "wall", key: "KeyR", pos: 8,
        anim: { cast: "magicHeal", releaseAt: 0.4, speed: 1.2, dur: 2.4, recover: 0.4 },   // 動作庫「治癒魔法」
        cooldown: 30,
        bulwark: { radius: 2, span: 360, height: 1.2, thick: 0.5, duration: 7, healRadius: 3, healPct: 5 },
        tree: {
          brief: "在身邊升起一圈晶體岩壁，圈內不受怪獸攻擊、牆可當墊腳台；並形成庇護區持續補血。",
          rows: [["岩壁", "周圍 2 m 一整圈，高 1.2 m"], ["持續", "7 秒"], ["補血", "半徑 3 m 內，每秒回復最大生命 5%"], ["限制", "2 m 內有怪獸時不能施放"]],
          pc: "按 F 施放", mobile: "點 8 施放"
        },
        desc: "範圍釋放、持續 7 秒：角色周圍 2 公尺升起一圈晶體岩壁，圈內不受怪獸攻擊，牆可作為墊腳台；2 公尺內有怪獸時不能施放；施放點半徑 3 公尺內為庇護區，每秒回復最大生命值 5%。"
      },
      {
        // 水元素特殊技能 1（技能欄位 4；水元素技能書）
        id: "water_tidal_eye", element: "water", only: "water", type: "scan", special: 1, ready: true,
        label: "潮汐之眼", short: "潮汐之眼", icon: "👁️", ico: "eye", key: "Digit1", pos: 4,
        anim: { cast: "magicAttack2", releaseAt: 0.42, speed: 1.2, dur: 1.6, recover: 0.35 },   // 動作庫「單手魔法攻擊 2」：出手的瞬間推出水波
        cooldown: 12,
        scan: { range: 12, fan: 90, sweep: 1.2, reveal: 6 },
        tree: {
          brief: "向前推出水波掃描，讓隱形道路、隱藏寶箱與機關弱點顯形。",
          rows: [["範圍", "前方 90°、12 m"], ["顯形", "6 秒"]],
          pc: "按住 R 用滑鼠指方向，放開施放", mobile: "按住 4 拖曳轉向，放開施放；點一下＝朝前方"
        },
        desc: "脈衝掃描、持續 6 秒：向前推出一道水波掃描扇面，路徑上的隱形道路、隱藏寶箱與機關弱點顯形。"
      },
      {
        // 水元素特殊技能 2（技能欄位 5）
        id: "water_spring_sonar", element: "water", only: "water", type: "sonar", special: 2, ready: true,
        label: "靈泉聲納", short: "靈泉聲納", icon: "🔊", ico: "sonar", key: "Digit2", pos: 5,
        anim: { cast: "castSpell2H", recover: 0.6 },              // 動作庫「雙手施咒」：按住時持續施咒，放開發出聲納
        cooldown: 10,
        sonar: { radius: 10, mark: 8 },
        tree: {
          brief: "向四周發出水波聲納，在空中標記敵人、陷阱與任務目標的方向，並讓隱藏的東西顯形。",
          rows: [["範圍", "周圍 10 m"], ["標記", "8 秒"]],
          pc: "按住 A 蓄力，放開發出（點一下＝立刻發出）", mobile: "按住 5 蓄力，放開發出（點一下＝立刻發出）"
        },
        desc: "蓄力釋放／瞬發：以自身為中心發出全向水波聲納，標記周圍 10 公尺內敵人、陷阱與任務目標的 3D 方向，並讓隱藏的怪物或物件顯形。"
      },
      {
        // 水元素特殊技能 3（技能欄位 6）
        id: "water_mirror", element: "water", only: "water", type: "mirror", special: 3, ready: true,
        label: "水鏡回溯", short: "水鏡回溯", icon: "🪞", ico: "mirror", key: "Digit3", pos: 6,
        anim: { cast: "castSpell2H", releaseAt: 0.32, speed: 1.25, dur: 2.4, recover: 0.4 },   // 動作庫「雙手施咒」：雙手推出時水鏡凝聚
        cooldown: 16,
        mirror: { span: 10, duration: 8, ahead: 0.7, side: 1.4, height: 1.03, calm: 3 },      // span 回溯幾秒；鏡子浮在畫面上角色的左前方（ahead 往前、side 往左幾公尺，height 中心高度），不擋住角色和前方的機關；calm：沒有紀錄時鏡子停留與冷卻的秒數
        tree: {
          brief: "在面前召喚一面水波鏡，依順序重現過去 10 秒內機關與環境的變化，例如密碼亮起的順序。",
          rows: [["回溯", "過去 10 秒"], ["持續", "8 秒"]],
          pc: "按 S 施放", mobile: "點 6 施放"
        },
        desc: "定點召喚、持續 8 秒：空中凝聚一面水波鏡，依順序重現過去 10 秒內的機關順序或環境變化；機關原本的位置同時浮現藍色殘影與編號。過去 10 秒沒有變化時，鏡子很快散去，冷卻只要 3 秒。"
      },
      {
        // 水元素特殊技能 4（技能欄位 7）
        id: "water_still", element: "water", only: "water", type: "still", special: 4, ready: true,
        label: "止水領域", short: "止水領域", icon: "🫧", ico: "still", key: "Digit4", pos: 7,
        anim: { cast: "magicAttack2", releaseAt: 0.42, speed: 1.2, dur: 1.6, recover: 0.35 },   // 動作庫「單手魔法攻擊 2」：揮出的瞬間丟出水球
        charge: { autoRelease: 5 },
        cooldown: 20,
        area: { radius: 4, range: 10, dist: 5 },                 // 半徑 4 公尺（直徑 8）、最遠投擲距離、沒拖曳時丟在鏡頭正前方幾公尺
        still: { duration: 8, speed: 0.5, power: 80 },           // speed：結界內機關、平台、敵人的動作速度倍率（0.5＝減緩 50%）；power 水球炸開的基礎傷害
        tree: {
          brief: "丟出水球，在目標點展開水球結界；結界內的機關、平台與敵人動作變慢，自己不受影響。",
          rows: [["範圍", "直徑 8 m，最遠 10 m"], ["傷害", "80（水球炸開時）"], ["減速", "50%"], ["持續", "8 秒"]],
          pc: "按住 D 用滑鼠選位置，放開丟出", mobile: "按住 7 拖曳選位置，放開丟出"
        },
        desc: "範圍投擲、持續 8 秒：丟出一顆水球，在目標點炸開形成直徑 8 公尺的球形結界，結界內所有機關、平台與敵人的動作速度減緩 50%，玩家不受影響；水球炸開的瞬間對範圍內的怪獸造成傷害。"
      },
      {
        // 水元素特殊技能 5（技能欄位 8）
        id: "water_fluid", element: "water", only: "water", type: "fluid", special: 5, ready: true,
        label: "柔水化勁", short: "柔水化勁", icon: "☯️", ico: "fluid", key: "KeyR", pos: 8,
        anim: { cast: "magicHeal", releaseAt: 0.2, speed: 1.5, dur: 2.4, recover: 0.25 },   // 動作庫「治癒魔法」
        cooldown: 30,
        // speed：化解過衝擊之後的移動速度倍率（到技能結束，不疊加）；first：施放時先送幾顆勁珠
        // push：再按一次把勁珠推出去（不造成傷害）。levels 依勁珠顆數：range 公尺、fan 角度、force 推開幾公尺；wash：火徑、泥沼失效幾秒
        fluid: { duration: 7, speed: 1.2, first: 1, push: { anim: { cast: "magicAttack2H", releaseAt: 0.42, speed: 1.9, dur: 1.8 }, wash: 8,
          levels: [{ name: "水掌", range: 4, fan: 70, force: 2.5 }, { name: "雙龍水流", range: 6, fan: 80, force: 3.5 }, { name: "太極大浪", range: 8, fan: 140, force: 5 }] } },
        tree: {
          brief: "身體如水，化解擊退、暈眩、墜落、泥沼與灼燒；每化解一次多一顆勁珠，再按一次把力道推出去。",
          rows: [["持續", "7 秒"], ["化解後", "移動速度 +20%，勁珠 +1（最多 3 顆，施放時先送 1 顆）"], ["推出", "1 顆 4 m／2 顆 6 m／3 顆 8 m，推開怪獸、澆熄火徑、沖散泥沼"], ["限制", "推出不造成傷害；怪獸攻擊的傷害仍會受到"]],
          pc: "按 F 施放，再按 F 朝滑鼠方向推出", mobile: "點 8 施放，再點 8 推出"
        },
        desc: "狀態防禦、持續 7 秒：周身包覆水膜，受到的擊退、暈眩、墜落與環境負面效果（泥沼緩速、火焰灼燒）完全無效；化解任何一次衝擊後，移動速度增加 20%，直到技能結束，並得到一顆勁珠（最多 3 顆）；再按一次把勁珠全部推出去，推開怪獸、澆熄火徑、沖散泥沼。怪獸攻擊本身的傷害仍會受到。"
      },
      {
        // 火元素特殊技能 1（技能欄位 4；火元素技能書）
        id: "fire_dash", element: "fire", only: "fire", type: "dash", special: 1, ready: true,
        label: "瞬燃衝刺", short: "瞬燃衝刺", icon: "☄️", ico: "dash", key: "Digit1", pos: 4,
        cooldown: 6,                                             // 每 6 秒補 1 次充能
        dash: { charges: 2, dist: 8, speed: 34, min: 0.6, up: 0.45, airUp: 0.6, drop: 1.5, after: 0.08 },   // 公尺：距離、最短、可上的高度（地面／空中）；speed 公尺／秒；after：衝刺結束後無敵再留幾秒
        tree: {
          brief: "化為赤紅流光往前衝刺，全程無敵，可以穿過怪獸，也可以在空中施放飛越峽谷。",
          rows: [["距離", "8 m"], ["充能", "2 次，每 6 秒補 1 次"], ["無敵", "衝刺全程（約 0.3 秒）"]],
          pc: "按 R 往游標方向衝刺，跳躍中也能用", mobile: "點 4 往面向衝刺，按住拖曳可指定方向"
        },
        desc: "方向瞬發、2 次充能：向準星方向極速火焰衝刺 8 公尺，衝刺全程無敵，可在空中施放以跨越寬闊的峽谷。原地爆開一圈火焰環，路徑上留下燃燒的火羽。"
      },
      {
        // 火元素特殊技能 2（技能欄位 5）
        id: "fire_sun_brand", element: "fire", only: "fire", type: "brand", special: 2, ready: true,
        label: "炎陽鎖定", short: "炎陽鎖定", icon: "🎯", ico: "brand", key: "Digit2", pos: 5,
        anim: { cast: "magicAttack1", releaseAt: 0.3, speed: 1.7, dur: 1.6, recover: 0.35 },   // 動作庫「單手魔法攻擊 1」：法杖指向目標
        cooldown: 14,
        aimAssist: { cone: 75, dragCone: 45, range: 14 },
        brand: { range: 14, count: 5, power: 35, crit: 2 },      // count 倒數秒數；power 基礎傷害；crit 暴擊倍率（必定暴擊，一般技能是 1.5 倍）
        tree: {
          brief: "鎖定一個目標或機關核心，5 秒倒數結束時引爆，必定暴擊。",
          rows: [["距離", "14 m"], ["倒數", "5 秒"], ["傷害", "約 77（必定暴擊）"]],
          pc: "游標指向目標按 A", mobile: "點 5 鎖定前方目標，按住拖曳可指定"
        },
        desc: "指向瞬發、倒數 5 秒：在單一目標或機關核心身上烙下炎陽準星，倒數結束時引爆，造成必定暴擊的高額傷害，並能擊破機關核心。目標在倒數中先倒下時，準星會消散。"
      },
      {
        // 火元素特殊技能 3（技能欄位 6）
        id: "fire_parry", element: "fire", only: "fire", type: "parry", special: 3, ready: true,
        label: "烈焰反制", short: "烈焰反制", icon: "🛡️", ico: "parry", key: "Digit3", pos: 6,
        anim: { cast: "magicAttack2H", releaseAt: 0.3, speed: 2, dur: 1.8, recover: 0.4 },   // 動作庫「雙手魔法攻擊」：法杖往前架開
        cooldown: 20,
        parry: { duration: 5, radius: 4, power: 20, gap: 1, stop: 0.1 },   // 秒、火浪半徑（公尺）、火浪基礎傷害、兩次火浪最短間隔秒數、頓幀秒數
        tree: {
          brief: "展開火焰護罩，期間免疫所有攻擊與陷阱，每次被打中都會向四周炸出反擊火浪。",
          rows: [["持續", "5 秒"], ["火浪", "半徑 4 m，傷害約 22"], ["限制", "火浪最快每秒 1 次"]],
          pc: "按 S 施放", mobile: "點 6 施放"
        },
        desc: "舉盾瞬發、持續 5 秒：展開火焰護罩，受到任何攻擊或陷阱撞擊都完全免疫，並向四周 4 公尺炸出反擊火浪。火浪最快每秒 1 次。"
      },
      {
        // 火元素特殊技能 4（技能欄位 7）
        id: "fire_phoenix", element: "fire", only: "fire", type: "phoenix", special: 4, ready: true,
        label: "浴火涅槃", short: "浴火涅槃", icon: "🪽", ico: "phoenix", key: "Digit4", pos: 7,
        cooldown: 30,
        phoenix: { cost: 0, back: 3, radius: 3, power: 25, wrap: 0.34, gone: 0.26, rise: 0.42 },   // cost 施放代價＝目前生命的比例（0＝不扣，GM 決定只靠冷卻限制）；back 回到幾秒前；radius、power 引爆的半徑與基礎傷害；秒：羽翼包裹、化灰、重新凝聚
        tree: {
          brief: "引爆周身火焰、解除負面狀態，化為火鳳凰回到 3 秒前的安全立足點。",
          rows: [["引爆", "半徑 3 m，傷害約 28"], ["無敵", "施放到現身"]],
          pc: "按 D 施放，暈眩、受擊、墜落中也能用", mobile: "點 7 施放，暈眩、受擊、墜落中也能用"
        },
        desc: "主動引爆、瞬發：引爆周身火焰，立刻解除所有負面狀態，化為灰燼後在 3 秒前的安全立足點浴火重生。施放到現身期間無敵，暈眩、受擊、墜落中也能使用。"
      },
      {
        // 火元素特殊技能 5（技能欄位 8）
        id: "fire_meteor", element: "fire", only: "fire", type: "meteor", special: 5, ready: true,
        label: "破陣火隕", short: "破陣火隕", icon: "👊", ico: "meteor", key: "KeyR", pos: 8,
        anim: { charge: "castSpell2H", cast: "areaAttack1", from: 0.74, hitAt: 1.36 },   // 動作庫「範圍魔法 1」：from 開始播放的秒數、hitAt 雙手砸到地面的秒數
        cooldown: 30,
        meteor: { radius: 5, power: [30, 60], charge: 1, hold: 3, jump: 1.5, up: 0.30, hang: 0.05, down: 0.13, after: 0.42 },   // power 點一下～蓄滿；charge 蓄滿秒數；hold 按住超過幾秒自動猛擊；jump 躍起高度；秒：上升、滯空、下砸、起身
        tree: {
          brief: "躍起猛擊地面，炸開大範圍岩漿，並擊碎赤紅結晶與大型機關鎖。",
          rows: [["範圍", "半徑 5 m"], ["傷害", "約 33～66，蓄力 1 秒最強"], ["破壞", "赤紅結晶、大型機關鎖"]],
          pc: "按 F 立刻猛擊，按住蓄力後放開", mobile: "點 8 立刻猛擊，按住蓄力後放開"
        },
        desc: "蓄力猛擊／瞬發：雙拳纏繞電漿火焰躍起，猛擊地面產生半徑 5 公尺的火焰震爆，可直接擊碎赤紅結晶障礙物與大型機關鎖。躍起到落地期間無敵，跳躍中也能使用。"
      },
      {
        // 風元素特殊技能 1（技能欄位 4；風元素技能書）。共同風格：輕盈飄逸、三維位移、牽引與團隊連鎖；翠綠青、雲霧白、氣流漩渦、蒲公英光點、絲帶狀風軌
        id: "wind_beacon", element: "wind", only: "wind", type: "beacon", special: 1, ready: true,
        label: "順風傳音", short: "順風傳音", icon: "🦋", ico: "beacon", key: "Digit1", pos: 4,
        anim: { cast: "magicAttack1", releaseAt: 0.42, speed: 1.4, dur: 1.6, recover: 0.35, hand: "RightHand" },
        charge: { autoRelease: 8 },
        cooldown: 8,
        area: { radius: 1.2, range: 20, dist: 8 },               // 瞄準圈半徑、最遠距離、沒拖曳時在鏡頭正前方幾公尺
        beacon: { duration: 15 },
        tree: {
          brief: "放出風之光蝶，在目標位置升起全地圖都看得到的光柱信標，指引方向。",
          rows: [["距離", "最遠 20 m"], ["持續", "15 秒"], ["數量", "一人 1 座，新的取代舊的"]],
          pc: "按住 R 用滑鼠選位置，放開施放", mobile: "按住 4 拖曳選位置，放開施放"
        },
        desc: "指向發射、持續 15 秒：指尖飛出一隻風之光蝶，在目標位置展開全地圖可見的青色光柱信標，隔著地形也看得到，並標示方向與距離，用來引導集結或解謎。"
      },
      {
        // 風元素特殊技能 2（技能欄位 5）
        id: "wind_chain", element: "wind", only: "wind", type: "chain", special: 2, ready: true,
        label: "氣流鎖鏈", short: "氣流鎖鏈", icon: "🔗", ico: "chain", key: "Digit2", pos: 5,
        anim: { cast: "magicAttack3", releaseAt: 0.4, speed: 1.6, dur: 1.6, recover: 0.3 },
        cooldown: 14,
        aimAssist: { cone: 75, dragCone: 45, range: 14 },
        chain: { duration: 10, speed: 1.3, snap: 20, hold: 0.2, pull: 5, fly: 15, gap: 0.7 },   // speed 雙方移動速度倍率；snap 超過幾公尺斷開；hold 按住幾秒算「拉過來」；pull 拉動、fly 自己飛過去的速度（公尺／秒）；gap 停在多近
        tree: {
          brief: "和隊友或可移動機關連上風之鎖鏈，雙方移動加速，還能互相拉近。",
          rows: [["距離", "14 m，超過 20 m 斷開"], ["持續", "10 秒"], ["加速", "移動速度 +30%"]],
          pc: "游標指向目標按 A 連線，再按 A 飛過去，按住 A 拉過來", mobile: "點 5 連線，再點飛過去，按住拉過來"
        },
        desc: "指向連線、持續 10 秒：與一名隊友或可移動機關建立風之鎖鏈，雙方移動速度提升 30%。再按一次沿鎖鏈飛向對方（隊友則互相靠近），按住可以把對方拉過來。"
      },
      {
        // 風元素特殊技能 3（技能欄位 6）
        id: "wind_tunnel", element: "wind", only: "wind", type: "tunnel", special: 3, ready: true,
        label: "風脈傳送", short: "風脈傳送", icon: "🌀", ico: "tunnel", key: "Digit3", pos: 6,
        anim: { cast: "magicAttack2H", releaseAt: 0.42, speed: 1.6, dur: 1.8, recover: 0.4 },   // 動作庫「雙手魔法攻擊」：雙手推出時射出風箭
        charge: { autoRelease: 12 },
        cooldown: 18,
        area: { radius: 1.1, range: 35, dist: 16 },              // 瞄準圈半徑、最遠距離、前方沒有對岸平台時的預設距離
        tunnel: { duration: 20, min: 4, rise: 16, speed: 24 },   // min 最短距離；rise 兩端最多高低差；speed 乘風速度（公尺／秒）
        tree: {
          brief: "射出風箭，在腳邊和遠處平台之間架起雙向風洞，走進洞口就能高速穿梭。",
          rows: [["距離", "4～35 m，高低差 16 m 內"], ["持續", "20 秒，可來回搭乘"], ["對象", "所有玩家，乘風途中無敵"]],
          pc: "按住 S 用滑鼠指向平台，放開架設；洞口旁再按 S 乘風", mobile: "點 6 連到前方平台，按住拖曳可指定；洞口旁再點 6 乘風"
        },
        desc: "兩點架設、持續 20 秒：從腳邊射出風箭連接遠處平台，生成一條雙向的高速氣流通道，所有玩家走進洞口就能乘風穿梭，乘風途中無敵。"
      },
      {
        // 風元素特殊技能 4（技能欄位 7）
        id: "wind_gale", element: "wind", only: "wind", type: "gale", special: 4, ready: true,
        label: "領航風場", short: "領航風場", icon: "🪽", ico: "gale", key: "Digit4", pos: 7,
        anim: { cast: "areaAttack2", releaseAt: 0.36, speed: 1.7, dur: 2.4, recover: 0.35 },   // 動作庫「範圍魔法 2」
        cooldown: 20,
        gale: { radius: 6, duration: 10, speed: 1.3, jump: 2, linger: 1.5 },   // speed 移動速度倍率；jump 二段跳高度＝平常跳躍的幾倍；linger 離開風場後御風再維持幾秒
        tree: {
          brief: "腳下展開風紋陣，陣內的自己與隊友御風而行：跑得更快，空中還能再跳一次。",
          rows: [["範圍", "直徑 12 m"], ["持續", "10 秒，離開後再維持 1.5 秒"], ["御風", "移動 +30%，二段跳高度 2 倍"]],
          pc: "按 D 施放；跳起後再按一次空白鍵二段跳", mobile: "點 7 施放；跳起後再點一次跳躍二段跳"
        },
        desc: "範圍開啟、持續 10 秒：腳下釋放擴散風暴，展開直徑 12 公尺的風紋陣，陣內所有隊友得到「御風狀態」：移動速度提升 30%，並能在空中二段跳，高度是平常跳躍的兩倍。"
      },
      {
        // 風元素特殊技能 5（技能欄位 8）
        id: "wind_updraft", element: "wind", only: "wind", type: "updraft", special: 5, ready: true,
        label: "托舉旋風", short: "托舉旋風", icon: "🌪️", ico: "updraft", key: "KeyR", pos: 8,
        anim: { cast: "castSpell2H", releaseAt: 0.30, speed: 1.8, dur: 2.2, recover: 0.35 },   // 動作庫「雙手施咒」：雙手往上托
        charge: { autoRelease: 8 },
        cooldown: 12,
        area: { radius: 1.5, range: 20, dist: 4 },               // 瞄準圈半徑、最遠距離、直接點一下時在前方幾公尺
        updraft: { duration: 6, radius: 1.5, height: 15, rise: 11, fall: 1.7, glide: 6.5, lost: 6, power: 68, hitR: 3, push: 2.5 },   // height 吹升高度；rise 上升速度；fall 滑翔下降、glide 滑翔水平速度（公尺／秒）；lost 底下沒有地面超過幾秒就送回平台
        tree: {
          brief: "在地面召喚垂直龍捲風，走進風柱會被吹上高空，再抓著大蒲公英滑翔。",
          rows: [["傷害", "約 65，並推開怪獸（半徑 3 m，升起時）"], ["高度", "15 m（室內依天花板）"], ["持續", "6 秒，最遠 20 m"], ["滑翔", "約 9 秒，最遠約 55 m"]],
          pc: "按住 F 用滑鼠選位置，放開施放；滑翔中按空白鍵落下", mobile: "按住 8 拖曳選位置，放開施放；滑翔中點跳躍落下"
        },
        desc: "指定地面、持續 6 秒：在準星指向的地面召喚一道垂直龍捲風，任何走進風柱的角色都會被吹升到 15 公尺高空並進入滑翔，可以飛越浮島之間的空隙。龍捲風升起的瞬間，會傷害並推開半徑 3 公尺內的怪獸。"
      },
      { id: "fire_basic",      element: "fire",  type: "basic",    planned: true, label: "火焰彈" },
      { id: "fire_defense",    element: "fire",  type: "defense",  planned: true, label: "火焰護盾" },
      { id: "fire_attack",     element: "fire",  type: "attack",   planned: true, label: "烈焰斬" },
      { id: "fire_ultimate",   element: "fire",  type: "ultimate", planned: true, label: "火鳳燎原" },
      { id: "earth_charge",    element: "earth", type: "charge",   planned: true, label: "岩石蓄力" },
      { id: "water_charge",    element: "water", type: "charge",   planned: true, label: "水流蓄力" },
      { id: "wind_charge",     element: "wind",  type: "charge",   planned: true, label: "風旋蓄力" },
      {
        // 光元素特殊技能 1（技能欄位 4；光元素技能書）。共同風格：神聖精準、光線折射、空間創造、跨元素組合；純淨白、聖潔金、彩虹稜鏡、神聖幾何陣、星塵粒子
        id: "light_truth", element: "light", only: "light", type: "truth", special: 1, ready: true,
        label: "真理光束", short: "真理光束", icon: "🔆", ico: "truth", key: "Digit1", pos: 4,
        anim: { cast: "magicAttack1", releaseAt: 0.42, speed: 1.6, dur: 1.6, recover: 0.3, hand: "RightHand" },
        cooldown: 10,                                            // 光束結束才開始算
        truth: { duration: 5, min: 1, range: 14 },               // 最長照幾秒、點一下至少照幾秒、最遠幾公尺
        tree: {
          brief: "從掌心持續射出光束；照到機關時折射出七彩光譜，顯示隱藏的金色電路與開關順序。",
          rows: [["持續", "按住，最長 5 秒"], ["距離", "最遠 14 m"], ["顯示", "光束離開後，電路再停留 10 秒"], ["限制", "不造成傷害；牆會擋住光"]],
          pc: "按住 R，用滑鼠指向機關", mobile: "按住 4，拖曳轉向；會自動對準面前的機關"
        },
        desc: "持續引導、最長 5 秒：掌心射出純白金色的高能光束，照到機關時自動折射出七彩稜鏡光譜，點亮機關背後隱形的金色能量管線，並標出每個開關的順序。照射中可以走動，光束結束後才開始冷卻。"
      },
      {
        // 光元素特殊技能 2（技能欄位 5）
        id: "light_astral", element: "light", only: "light", type: "astral", special: 2, ready: true,
        label: "星盤投影", short: "星盤投影", icon: "✴️", ico: "astral", key: "Digit2", pos: 5,
        anim: { cast: "magicAttack1", releaseAt: 0.42, speed: 2.6, dur: 1.6, recover: 0.16 },
        cooldown: 18,                                            // 走完最後一顆、或星標消失才開始算
        area: { radius: 3, range: 12, dist: 4.5 },               // 光爆半徑、最遠距離、直接點一下時第一顆在前方幾公尺
        astral: { max: 3, duration: 10, hold: 0.45, next: 5, min: 1.6, rise: 4, lift: 1.6, power: 25, fly: 0.12, stay: 0.17, drop: 0.2 },   // max 星標數；next 每走一顆後至少再留幾秒走下一顆；hold 沒放滿時按住幾秒＝提早出發；rise 最多高低差；lift 星標離地；power 每次光爆的基礎傷害；fly／stay／drop 每段瞬移、停留、落地秒數
        tree: {
          brief: "在空中放下最多 3 顆星標，之後每按一下就瞬移到下一顆，並引爆光芒。",
          rows: [["星標", "最多 3 顆，存在 10 秒"], ["距離", "每顆最遠 12 m"], ["光爆", "半徑 3 m，每顆傷害 25"], ["瞬移中", "免疫傷害"], ["限制", "不能放在牆後或站不住的地方"]],
          pc: "按 A 在游標處放星標，放滿 3 顆後，每按一下 A 前往下一顆；沒放滿時按住 A 提早出發", mobile: "點 5 或按住拖曳放星標，放滿 3 顆後，每點一下 5 前往下一顆；沒放滿時按住不動提早出發"
        },
        desc: "戰術部署、星標存在 10 秒：在空中放下最多 3 顆金色八芒星，之後每按一下就化為光，瞬移到下一顆並釋放光爆，沿途留下星象連線與七彩殘影。走完最後一顆才開始冷卻 18 秒。"
      },
      {
        // 光元素特殊技能 3（技能欄位 6）
        id: "light_renew", element: "light", only: "light", type: "renew", special: 3, ready: true,
        label: "萬象歸光", short: "萬象歸光", icon: "💫", ico: "renew", key: "Digit3", pos: 6,
        anim: { cast: "areaAttack2", releaseAt: 0.30, speed: 2.6, dur: 2.4, recover: 0.35 },
        cooldown: 14,
        renew: { radius: 10, ratio: 0.5 },                       // 光環半徑（公尺）、剩餘冷卻縮短的比例
        tree: {
          brief: "胸前綻放白金光環，讓範圍內所有人冷卻中的技能，剩餘時間立刻減半。",
          rows: [["範圍", "半徑 10 m"], ["效果", "剩餘冷卻 −50%"], ["對象", "自己與隊友"], ["限制", "不影響萬象歸光本身"]],
          pc: "按 S 施放，建議在其他技能剛用完時使用", mobile: "點 6 施放，建議在其他技能剛用完時使用"
        },
        desc: "自身範圍光環、瞬發：胸前亮起白金稜鏡光環，向外擴散 10 公尺。範圍內的自己與隊友，所有冷卻中的技能剩餘時間立刻減少 50%（萬象歸光本身除外）。"
      },
      {
        // 光元素特殊技能 4（技能欄位 7）
        id: "light_bridge", element: "light", only: "light", type: "bridge", special: 4, ready: true,
        label: "創世光橋", short: "創世光橋", icon: "🌉", ico: "bridge", key: "Digit4", pos: 7,
        anim: { cast: "magicAttack1", speed: 1.8, hold: 0.37, hand: "RightHand" },   // hold：播到第幾秒停在「指向前方」的姿勢
        cooldown: 20,                                            // 光筆模式結束才開始算
        bridge: { duration: 12, life: 12, ink: 48, range: 10, rise: 0.125, high: 3 },   // duration 光筆模式秒數；life 每塊光磚存在秒數；ink 最多幾塊（每塊 0.25 公尺）；range 最遠；rise 樓梯每塊升降；high 比起點最多高幾公尺
        tree: {
          brief: "進入光筆模式，隨手畫出可以走的光橋與階梯，彎曲、繞圈都可以。",
          rows: [["光筆模式", "12 秒"], ["光磚", "每塊存在 12 秒"], ["長度", "一次最多 12 m，最高 3 m"], ["距離", "10 m"], ["樓梯", "可以切換平橋、上梯、下梯"], ["防墜落", "在橋上跑步不會從側邊掉下去"]],
          pc: "按 D 開始，按住滑鼠左鍵拖曳畫橋，滾輪切換坡度，再按 D 結束", mobile: "點 7 開始，用手指在畫面上拖曳畫橋，上方按鈕切換坡度"
        },
        desc: "自由繪製、持續 12 秒：進入光筆模式，從指尖射出金色雷射，畫直線、曲線、繞圈都會照著軌跡凝聚成半透明的白金光磚。橋面兩側有防墜落保護，跑步轉彎會沿著橋身走。每一塊都能踩上去，可以跨越斷崖或搭樓梯登高；光磚 12 秒後消失，擋不住人。"
      },
      {
        // 光元素特殊技能 5（技能欄位 8）
        id: "light_sky", element: "light", only: "light", type: "sky", special: 5, ready: true,
        label: "天穹聖眼", short: "天穹聖眼", icon: "👁️", ico: "sky", key: "KeyR", pos: 8,
        anim: {},
        cooldown: 20,                                            // 回到地面才開始算
        sky: { duration: 8 },                                    // 俯瞰幾秒（從鏡頭到頂開始算）
        tree: {
          brief: "展開光翼升空，從百米高空俯瞰全圖，點選已解鎖的圖騰直接傳送。",
          rows: [["俯瞰", "8 秒"], ["傳送", "已解鎖的圖騰"], ["解鎖", "走到圖騰旁邊 3 m 內"], ["限制", "室內不能施放"]],
          pc: "按 F 升空，用滑鼠點圖騰傳送；再按 F 提早回來", mobile: "點 8 升空，點圖騰傳送；✖ 提早回來"
        },
        desc: "切換視角、持續 8 秒：展開背後的光翼升空，鏡頭穿過雲層拉到百米高空俯瞰全圖，每座圖騰升起直衝天際的金色光柱。點選已解鎖的圖騰，就會化為光柱傳送過去。"
      }
    ]
  };
})(window);
