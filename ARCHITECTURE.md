# ARCHITECTURE — 系統架構

角色、動畫、場景、資料庫如何連接。檔案位置見 `PROJECT_MAP.md`。

```
                         ┌──────────────── index.html（學院主程式）────────────────┐
 intro/intro.js ──序章──▶│ 登入（Email／Google／訪客）→ 主畫面 2.5D/3D 全景 + HUD   │
 update.js ←version.json │ 商店・角色檔案(wardrobe/)・學習地圖(q11/)・授權中心(GM) │
 diag.js / drvguide.js   │ 村莊 → launchGame() ──▶ <iframe> 全螢幕遊戲頁            │
 cloud.js ◀──▶ Supabase  └──────────────────────────┬──────────────────────────────┘
                                                    │ iframe（?embed=1&char=…）
        ┌───────────────┬──────────────┬────────────┼───────────────┐
   world/index.html  maze/play.html weather/play.html memory/index.html character/lab.html
   (3D 學院全景)     (迷宮尋寶)     (情緒氣象站)      (記憶星球)       (角色練習場)
        └───────────────┴──────────────┴──── 共用 character/（MFChar）＋ gl-guard.js
```

## 1. 主程式（index.html）

- 單一 HTML，內含 CSS、主畫面 WebGL、HUD、所有面板。外部模組：`cloud.js`、`diag.js`、`drvguide.js`、`intro/`、`q11/`、`wardrobe/`、`bag/`、`update.js`。
- **主畫面**：自寫 WebGL 著色器把 `scenes/` 底圖貼在 3D 網格上（鏡頭旋轉縮放、霧、光暈、後製、時段色調）。
  - 輕量 3D（`window.MF_LITE`，舊 AMD 驅動或省電保護第 3 級）只編譯 `LITE_F`。
  - 安全模式（第 4 級／無 WebGL）：靜態底圖＋「村莊與關卡」清單。
- **時段底圖**（`loadTod`/`todSync`）：手機或省電保護時，同時最多 2 張大貼圖（見 BUG_LOG B-01）。
- **全域旗標**：`MF_TIER`（phone/tablet/desktop）、`MF_Q`（畫質）、`MF_GPU`、`MF_LITE`、`MF_SAFE`、`MF_TEST`、`MF_X`（`?x=` 測試開關）、`MF_AU`（背景音樂）。
- **遊戲開啟**：`launchGame()` 建立全螢幕 iframe，網址帶 `embed=1`、角色、畫質、玩家進度與網站版本號（避免快取舊版）；關閉時換成 `about:blank`。

## 2. 角色系統（character/ → `window.MFChar`）

所有遊戲以一般 `<script>` 載入 `character/mindflow-character.js`（合併版），**不需打包**。

| 層 | 模組 | 職責 |
|---|---|---|
| 輸入 | `InputManager` | 鍵盤滑鼠＋觸控整合為同一份輸入狀態 |
|  | `MultiTouchManager` | 每根手指認領一個控制元件，左右手互不干擾 |
|  | `VirtualJoystick` | 左手搖桿（跟隨手指、推到底自動跑） |
|  | `MobileActionController` | 右手按鈕：跳躍、抓取／放下、技能 1～6 |
|  | `ControlSettings` | 按鈕大小、透明度、左右手對調、自訂位置（存本機） |
|  | `SkillCaster` / `SkillKeyboard` | 技能施放手感（拖曳瞄準、緩衝、冷卻）／電腦版技能鍵設定 |
|  | `SkillSlots` | 右手技能鈕設定（位置編號 1～8、空白格、技能設定選單、鍵盤視窗、儲存），練習場與 3D 學院共用同一份程式與設定 |
| 物理 | `CharacterController` | 位置、速度、重力、跳躍、碰撞（以 dt 計算） |
| 狀態 | `CharacterStateMachine` | 移動狀態＋持有狀態＋動畫狀態；`HURT` 受擊狀態由外部 `sm.hurt({ clip, dur, face, knock, hold, rise })` 觸發（練習場怪獸攻擊） |
| 互動 | `InteractionManager` | 抓取／放下自動切換 |
| 動畫 | `CharacterAnimationManager` | AnimationMixer：主層 crossFade、上半身持物層、技能上半身層（移動中施法）、眨眼層 |
|  | `MixamoClip` | Mixamo `.fbx` → 本系統 rig 的 AnimationClip（含 `clipNoArms`、步幅） |
|  | `AnimationLibrary` / `anims/library.js` | 程式關鍵影格動作／Mixamo 動作庫清單（基本移動一律用 Mixamo） |
| 外觀 | `GLBCharacterLoader` | 讀 Tripo `.gltf.json` 轉成統一 rig（Mixamo 52 骨命名 `mixamorig*`） |
|  | `ClayCharacterFactory` | 程式建模黏土角色（備援） |
|  | `FaceDecal` | 表情貼片（程式畫五官） |
|  | `Props` / `Cloak` | 法杖、魔法書／斗篷飄動（頂點著色器） |
| 技能 | `CharacterSkillSystem` / `skills/skills.js` | 技能狀態（IDLE→CHARGING→CASTING→RECOVERY；ACTIVE→COOLDOWN）、按鈕（點擊／長按蓄力／拖曳瞄準）、投射物碰撞；設定檔管理名稱、動作、冷卻、威力（目前只在練習場） |
| 技能等級 | `ElementalSkillVFX`＋`character/skills/skillLevels.js` | 能量球、範圍魔法 Lv.1～5（練習場、3D 學院都開 `levels: true`，等級來自玩家檔案 `p.sklv`（技能樹技能點升級，`index.html` 的 `slv*` 函式），`openCharLab` 開啟時由 `slvSync` 寫進 localStorage `mfc.skillLv.v2` 給遊戲頁讀；GM 試看存 sessionStorage `mfc.skillLv.test`；3D 學院另開 `drape: true` 讓法陣貼合地形，並由 `WSK.setLinear` 切換後製色彩換算——新的特效 shader 要用 `glowMaterial` 或包 `EarthCataclysm.out()`）。`MFChar.SkillLevels.get/set/calc`：最終傷害＝基礎×等級倍率×元素倍率，依暴擊率判斷暴擊（×1.5）；命中時 `o.onSkillHit(結果, 目標)`、`t.hit(傷害, 位置, 方向, 結果)`。能量球：大小、速度、拖尾密度＋絲帶拖尾、環繞碎岩、旋轉光環、兩側螺旋光彈、起手法陣、二次衝擊波＋殘留場域；範圍魔法：半徑 +15%、雙／三層法陣、岩刺（Lv.3 起；`ElementalAoEManager` 事件帶 `lv`）、環境壓暗、多波衝擊、結界光柱、碎石雨、頓幀（`timeScale(dt)`）。物件池共用，`dispose()` 釋放 |
| 風元素等級特效 | `GaleBurst`、`WindOrb.SKIN` | 共用 `FireNova` 的節奏，另用主題的 `extra` 接口加入風刃與落葉（`PRESETS` 多 `blade`、`leaf`）；Lv.1～5 |
| 光元素等級特效 | `LightDescent`、`LightOrb.SKIN` | 共用 `FireNova` 的節奏，用 `extra` 加入空中法陣、光羽與十字星光（`PRESETS` 多 `sky`、`fea`、`gli`）；Lv.1～5 |
| 瞬移（基礎技能 2） | `CharacterSkillSystem` 的 `type: "blink"`＋`BlinkFX` | 規則共用（`blinkPath` 每 0.1 m 找落點、`kinematic` 移動、`player.status.immune` 免疫傷害由 `MonsterSystem` 判斷），特效依元素放在 `BlinkFX.THEMES`；`skills.js` 的 `els`＝已做好的元素；3D 學院另給 `blinkNoGap`（不越過沒有地面處）、`blinkLand`（落點要站得住）、`blinkBlock`（坐著不能用） |
| 技能的地形起伏 | `CharacterSkillSystem`＋`EarthCataclysm.drape／GH` | 高度一律用 `groundY(x, z)`、目標用 `targetY(t)`，不要寫死 0；貼地的圈用 `layFlat`；特效地面用 `drape()`（回傳 `dy(x, z)`），shader 用 `gh(xz)`（uniform 由 `ghNew／ghFill` 提供），瞬移路徑用 `ph(s)` |
| 水元素等級特效 | `TideSurge`、`WaterOrb.SKIN` | 共用 `FireNova` 的節奏，只換主題（法陣、水柱／捲浪／噴泉 shader、顏色、`PRESETS`）；Lv.1～5 |
| 火元素等級特效 | `FireNova`、`FireOrb.SKIN` | 介面同 `EarthCataclysm`；Lv.1～5（`PRESETS`：aoe1～5、orb1～5）。新增元素：寫一個同介面的 nova＋能量球 skin，在 `ElementalSkillVFX` 的 `pack()` 登記，`skillLevels.js` 設 `fx`（`[5]`＝只開 Lv.5） |
| 地元素等級特效 | `EarthCataclysm`、`EarthOrb` | `ElementalSkillVFX.own(元素, aoe／hit／orb)` 有專屬特效時由它接手（不走 `ElementalAoEManager` 與原本的光球爆炸）；規模由 `PRESETS`（aoe1～5、orb1～5）與 `EarthOrb.LV` 決定，能量球配色在 `EarthOrb.VX`。`EarthCataclysm`：`warm()` 瞄準時預先編譯、`fire(中心, 半徑, {cast, avoid, onImpact})`、`update(dt)`；物件只建立一次重複使用，低特效模式減量 |
| 範圍魔法 | `ElementalAoEManager` | 五元素範圍魔法特效：`trigger(元素, 位置, 半徑, {cast, onImpact})`；前搖 → 爆發 → 淡出，物件池；`applyShake(camera)` 在繪製前呼叫 |
| 地形改造 | `EarthTerrain` | 地元素特殊技能用的高度圖：0.25 m 細格，`shape(i,j,h,plate)` 一次改變一個土塊（大地藍圖 2m×2m＝`skills.js` 的 `terrain.size`，場景固定地形 1m×1m；`skipOf` 算出角色站著、要扣除的細格；位置對齊 0.25 m，可錯開疊高、下挖），依高度圖重建頂面／側牆／網格／輪廓；`groundAt`、`collide`（給角色控制器）、`solidAt`（給投射物）；凹陷用 stencil 挖空地面。練習場與 3D 學院都有：3D 學院給 `base`（原本地面高度）、`noDig`（原本地面不能下挖）、`lifetime: 60`（改變的地形 1 分鐘後自動恢復，多人共用地圖不會被改壞） |
| 隔空搬運 | `GravityLift` | 地元素特殊技能 2「巨岩搬運」：可舉起的物體（巨石、機關方塊、重型資源箱，靜止時是 `inter.obstacles` 圓柱碰撞）與機關壓板（`onPlate`）；重力光環、能量絲線、投擲拋物線與落點圈；由 `CharacterSkillSystem`（type `lift`）控制。練習場有搬運練習區；3D 學院由 `MAP.liftables`／`MAP.plates` 提供（目前地圖還沒有） |
| 水波聲納 | `WaterSonar` | 水元素特殊技能 2「靈泉聲納」（type `sonar`）：按住＝雙手施咒蓄力（腳下水波聚攏），放開或點一下＝發出；三圈深藍音波環擴散到 10 m，波前碰到目標時在上空折射出發光水滴標記（敵人珊瑚紅、陷阱琥珀、任務目標金色），角色身邊出現指向目標的 3D 方向箭頭，標記跟著目標移動、8 秒後淡出。目標來源：`o.monsters()`（敵人）、`o.targets()` 中不是怪獸的（練習靶＝任務目標）、`o.hiddenObjects`（陷阱、寶箱、弱點；隱藏的會用 `WaterScan.reveal` 顯形 6 秒，隱形道路只顯形不標記）；怪獸有 `hidden`＋`reveal()` 時會被現形 |
| 水波掃描 | `WaterScan` | 水元素特殊技能 1「潮汐之眼」（type `scan`）：向前推出 90°、12 m 的青藍色水幕扇面（1.2 秒推完），波前經過的隱藏物件（`o.hiddenObjects`：`{id, kind: path/chest/weak, name, x, z, obj}`，平常隱形）淡入成半透明，外圍加流動水波紋輪廓光（背面外撐網格 shader），6 秒後淡出；顯形時呼叫 `o.onReveal`，`isRevealed(id)` 給之後的玩法判斷。顯形期間水元素導師碰到物件（`touch(pos)`：踏石踩上、寶箱與機關靠近 `touchR`）就永久解除隱藏並呼叫 `o.onUnlock`：練習場寶箱開蓋給「水之結晶」、機關弱點讓石柱沉下並出現隱藏關卡入口「水之門」。練習場右前方（x 8～11.5，z −1.6～−7.6）有隱形踏石道路、隱藏寶箱、石柱上的機關弱點 |
| 庇護岩壁 | `EarthBulwark` | 地元素特殊技能 5「厚土庇護壁」（type `bulwark`）：周圍 2 m 升起一整圈（span 360，也可設弧形）六邊形晶體岩壁，高 1.2 m、厚 0.5 m，持續 7 秒。第一次升起時 `CharacterSkillSystem.wrapBulwark()` 把岩壁包進角色的 `groundAt`／`collider`（擋路、可站上去、攀爬系統也看得到）；整圈時加半透明六邊形穹頂（上方也受保護）；怪獸由 `MonsterSystem` 的 `o.pushOut`（整圈時一律推到牆外；跳躍攻擊的落點與空中路徑也套用，跳不進圈內）、`o.blockHit`→`blockAttack`（怪獸在圈外、玩家在圈內或牆上就一律擋下，岩壁泛起漣漪）處理；岩壁範圍內有怪獸時不能施放（`o.monsters()`）；`blocks(a,b)`／`solidAt` 留給之後的敵方投射物。施放點半徑 3 m 為庇護區，每秒對區內成員呼叫 `o.heal(member, 0.05)`（練習場的生命值在 MonsterSystem；3D 學院目前沒有生命值，只有特效） |
| 震地脈衝 | `EarthPulse` | 地元素特殊技能 4「大地脈衝」（type `pulse`）：擊掌瞬間發出碧綠色地震波紋，半徑 5 m 內的採集點（`o.resourceNodes`，礦石／藥草）依波紋到達順序震碎、噴出掉落物，範圍內掉落物化成碧綠光飛進角色體內，交給 `o.onCollect(kind, n)`；採集點 15 秒後長回來。練習場左側（x −11～−8）有採集練習區，3D 學院目前沒有採集點（只有特效） |
| 防禦法陣 | `EarthWard` | 地元素特殊技能 3「不動明王陣」：原地部署 5 秒，半徑 2 m，陣內成員 `status.armor`（霸體）＋護盾回復；特效為震開的六邊形石板、六根岩柱、晶體護牆（貼合地形，`groundAt`）。角色狀態 `player.status`（armor、shield）由 `CharacterSkillSystem` 管理並顯示在畫面上方，隊友之後由 `o.allies()` 提供 |
| 地元素共用特效 | `EarthFX` | 裂地 `mark`、碎岩 `chunks`、流光絲帶 `ribbon`、六邊形準星 `reticle`；由 `CharacterSkillSystem` 建立一份（`this.efx`），以 `fx` 傳給 EarthTerrain、GravityLift、EarthPulse、EarthBulwark（必須比這四個先載入） |
| 水元素共用特效 | `WaterFX` | 水波 `ripple`、皇冠水花 `crown`、水珠 `drops`、施法水流 `cast`、捲浪 `wave`／`ring`、半球水膜 `shell`、湧水成環 `rise`、水波瞄準圈 `aimMesh`；由 `CharacterSkillSystem` 建立一份（`this.wfx`），水色取自 `TideSurge.SH` |
| 衝刺與充能 | `CharacterSkillSystem`（`type: "dash"`）、`FireDash` | `dashPath` 算路徑；位移借用狀態機 `CLIMB` 的 `tick`（`plan.quiet`＝不顯示攀爬提示）；充能在 `this.chgs`（`dash.charges` 或 `terrain.charges`，大地藍圖也用），徽章 `MFChar.chargeBadge` |
| 炎陽鎖定 | `CharacterSkillSystem`（`type: "brand"`）、`SunBrand` | 目標＝`aimList()`（`o.targets`＋機關核心 `o.cores`）；核心物件 `{ id, name, x, z, y, h, r, down, blast() }`，引爆時呼叫 `blast()`；熱浪折射只在直接畫到畫布時使用（`onBeforeRender` 複製畫面） |
| 烈焰反制 | `CharacterSkillSystem`（`type: "parry"`）、`FlameGuard` | `player.parry(種類, 來源)` 在 `hurtPlayer`、`burn`、黑洞拉扯之前呼叫，回傳 true＝完全免疫並反擊；順序在 `immune` 之後、`absorb`（柔水化勁）之前 |
| 柔水化勁「還」 | `WaterTaichi`、`CharacterSkillSystem.beginPush／pushFront` | 設定在 `skills.js` 的 `fluid.push`；頁面提供 `shove(怪獸, ux, uz, 公尺)` 與 `washables()`（回傳有 `dirty()`、`wash(中心, inFan, 秒數, 回呼)` 的物件，例如 `EnvHazards`），新地圖或新機關照樣接上就能被水掌影響 |
| 智慧村水掌機關 | `MFWorld.waterTrial` | `world.js` 建立並每幀更新，`list()` 接到技能的 `washables`；80 公尺內才建立、40 公尺外不更新；`EnvHazards` 用 `y` 指定地面高度 |
| 真理光束 | `CharacterSkillSystem`（`type: "truth"`）、`LightTruth` | 設定在 `skills.js` 的 `truth`；頁面提供 `truths()`，回傳可被照射的機關（照射點、電路節點與順序，格式見 `LightCircuit.truth()`；3D 學院在 `MFWorld.waterTrial` 的 `truths()`）；新機關只要加進這個清單就能被照出線索 |
| 星盤投影 | `CharacterSkillSystem`（`type: "astral"`）、`LightStars` | 已放的星標在 `this.ss`（`i`＝下一顆、`q`＝途中多按的次數）、瞬移中在 `this.sf`；位移借用狀態機 `CLIMB` 的 `tick`；殘影＝同一份蒙皮模型配上凍結的骨架矩陣；徽章 `MFChar.chargeBadge` |
| 萬象歸光 | `CharacterSkillSystem.cutCooldowns(比例, 除外的技能 id)`、`SkillCaster.live[].cut`、`LightRenew` | 縮短自己的冷卻後送出 `mfc-cdcut` 事件，`gameBridge.js` 收到後逐幀同步技能列；隊友取自 `linkables()`，光環碰到時呼叫隊友的 `cut(比例)`，多人連線時由對方的頁面執行 `cutCooldowns` |
| 創世光橋 | `CharacterSkillSystem`（`type: "bridge"`）、`LightBridge` | 光筆模式在 `this.pen`，不佔用技能狀態，所以可以邊走邊畫；第一次施放時 `wrapGround()` 把光磚包進 `groundAt`、`collider`（只包一次）；手畫的點依序存在 `pen.st.q`；防墜落用 `LightBridge.nearest()` 找橋身中線，超出橋寬就推回；頁面提供 `bridgeCollide(P, v, r)`＝走在光磚上時只檢查建築的碰撞 |
| 天穹聖眼 | `CharacterSkillSystem`（`type: "sky"`）、`LightSky`、`Totems` | 流程在 `this.sky`；頁面照常算跟隨鏡頭，`preRender` 的 `skyCam` 再和高空鏡頭混合；頁面提供 `totems()`、`skyBlock()`、`faceCam(yaw)`；新增圖騰只要在頁面的 `TOTEMS` 清單加一筆 |
| 浴火涅槃 | `CharacterSkillSystem`（`type: "phoenix"`）、`PhoenixRise` | 安全立足點 `recordSafe`／`safeSpot(秒)`；頁面提供 `payHp`、`cleanse`、`unsafe(點)`、`downed`；新的危險地形要加進 `unsafe`，新的負面狀態要加進 `MonsterSystem.cleanse` |
| 破陣火隕 | `CharacterSkillSystem`（`type: "meteor"`）、`MeteorSlam` | 可擊碎的東西由頁面放進 `breakables`：`{ id, name, x, z, y, r, down, smash() }`，範圍內直接呼叫 `smash()` |
| 順風傳音 | `CharacterSkillSystem`（`type: "beacon"`）、`WindBeacon` | 所有信標在 `MFChar.WindBeacon.live`（小地圖、解謎機關讀這份）；自己的信標落地呼叫 `o.onBeacon(信標)`，隊友的用 `sks.beacon.receive({ owner, name, x, y, z, left })` |
| 氣流鎖鏈 | `CharacterSkillSystem`（`type: "chain"`）、`WindChain` | 對象＝頁面的 `linkables()`（隊友：`{ id, name, x, y, z, r, h, moveTo(x, z, y), link(倍率), unlink() }`，範例見 `lab.js` 的 `PARTNER`）＋ `liftObjects`（可移動機關） |
| 風脈傳送 | `CharacterSkillSystem`（`type: "tunnel"`）、`WindTunnel` | 可搭乘的風洞在 `WindTunnel.live`；自己架好時呼叫 `o.onTunnel(q)`，隊友的用 `sks.tunnel.shoot({ owner, name, a, b, h, left })`。頁面提供 `voidAt(x, z, y)`（不能當落點）、`solidAt(x, y, z)`（風洞不能穿過） |
| 領航風場 | `CharacterSkillSystem`（`type: "gale"`）、`WindField`、`CharacterController.airJump` | 風場在 `WindField.live`；自己展開時呼叫 `o.onGale(q)`，隊友的用 `sks.gale.open({ owner, name, x, y, z, r, left })`。`linkables()` 的隊友可提供 `gale(倍率)`、`ankle(side, out)`。移動加速統一由 `syncBuff()` 取最高 |
| 托舉旋風 | `CharacterSkillSystem`（`type: "updraft"`）、`WindColumn`、`CharacterController.glide` | 風柱在 `WindColumn.live`；自己升起時呼叫 `o.onUpdraft(q)`，隊友的用 `sks.col.raise({ owner, name, x, y, z, r, h, left })`。頁面提供 `fallAt(x, z, y)`（會掉下去的地方）、`glideFloor()`（最低高度）；3D 學院滑翔時 `phys.collide(…, free)` 只擋建築與岩體 |
| 風元素共用特效 | `WindFX` | `sks.wdfx`；草的著色器讀 `WindFX.G` 與 `WindFX.BEND`（新場景的草照 `wind-islands.js` 接上），斗篷讀 `WindFX.cloak`；`rush(k)`＝速度線＋拉寬視野，每幀呼叫。`wake(id, pos, k, 大)`＝移動風痕、`ghost()`＝身後殘影（用 `FireDash.layer` 的蒙皮外層，沿 `wake("me")` 的路徑），都是每幀呼叫、停止就淡出。所有新音效發聲前先問 `MFChar.SoundSwitch.off()`（設定選單「音效」、網址 `mute=1`、`localStorage["mf-sfx"]="0"`） |
| 風語石陣 | `WindStones` | 讀 `WindBeacon.live` 判定；石頭位置、光圈半徑、時限由頁面傳入（見 `lab.js` 的 `STONES`） |
| 技能同步 | `skills.js`＋`CharacterSkillSystem({ skills: "ready" })` | 技能設定檔裡 ready 的技能自動出現在技能樹（`index.html` 的 `spSkill`：element＋special）、練習場、3D 學院；`pos` 決定技能欄位，`placeSlots(SS)` 擺放，`fixedKeys` 決定佔用的按鍵 |
| 攀爬（預設技能） | `ClimbSystem` | 不佔技能欄位：按跳躍時先問 `controller.climbCheck`，面前有梯子、繩子、0.9～1.5 m 的岩壁、0.6～1.5 m 的邊緣就攀附（狀態機 `CLIMB`，`controller.kinematic`），之後依 `controller.rawMove.y` 上下移動，到頂翻上去、到底站好；超過 1.5 m 的邊緣回傳 `blocked`（不能往下跳）。所有怪獸回出生點都不回血，只有死亡後依 `respawn` 秒數在出生點重生（滿血）。目前只接在練習場 |
| 測試怪獸 | `MonsterSystem` | **場地（site）**：每隻怪獸屬於一個場地（`field`＝原練習場；`earth-moss`＝青苔古林；`fire-lava`＝熔岩裂谷；`light-crystal`＝水晶洞窟，五色水晶守護獸），`setSite()` 切換後只有該場地的怪獸會動、在 `targets()`／`sensed()` 裡；`addDefs(defs, site)` 加入一批；`parentFor`／`obstaclesFor`／`boundsFor` 由練習場提供；`def.sleep`：離玩家這麼遠又在閒晃就休眠；貼圖依檔名共用。原練習場：002 能量吸血鬼、005 五色水晶守護獸；青苔古林：003 樹之巨人、004 地晶怪各 10 隻；熔岩裂谷：001 熔岩樹妖 30 隻（避開熔岩，`SITES[id].weight`）；都在第一次進入時生成。練習場的技能測試對象（資料在 `character/monsters/monsters.js`：001 樹妖 HP 100／傷害 10、002 能量吸血鬼 HP 200／傷害 20、003 樹之巨人 HP 250／踢擊＋手部各 30，被踢中第二下必中；004 地晶怪 HP 150／投石 50（最遠 10 m，暈眩 0.5 秒）；005 水晶守護獸（地水火風光五色 `variants`，各守護一座同色水晶礦脈：礦脈 5 m 內巡邏、10 m 追擊範圍、30 秒重生；守護獸全倒後按 E 採集 → `tryMine` 由上往下敲 3 下（`applyMinePose` 在待機動作上疊程式姿勢）→ `breakVein` 礦脈裂開碎掉消失、晶塊飛進角色 → `onReward` 3～8 顆同色水晶；地元素「大地脈衝」經 `EarthPulse` 的 `o.onPulse` → `pulseHit` 直接震碎守護獸已打倒的礦脈，lab 的 `player.act` 攔截 E）HP 250／跳躍攻擊＋左拳＋右拳各 40（各自判定）；玩家生命 300，被打播「正面受擊」，10 秒內 3 次播「被擊飛倒地」，有護盾／霸體不擊飛）：閒晃 → 3 m 內發現玩家吼叫 → 追擊 → 攻擊；被打中也會追；8 m 外回出生點（不回血）；死亡後依 `respawn`（預設 30 秒）在出生點重生。怪獸加進 `CharacterSkillSystem` 的 `targets()`（隱形中的不算；`sensed()` 含隱形怪獸，給靈泉聲納與厚土庇護壁用；`def.stealth` 隱形 → 聲納波前呼叫 `m.reveal()` 現形 `stealth.reveal` 秒）；護盾先吸收傷害。模型與動作為 `character/monsters/` 的 Mixamo FBX（`MixamoClip.load` 讀取，去掉 Hips 水平位移）。目前只接在練習場 |
| 3D 學院怪獸戰鬥 | `world/js/world-combat.js` | 佈置資料 `cb: 1`＝可戰鬥、`rs`＝重生秒數。`world-layout.js` 的 `fight()`：佈置模式開著→`stop()`、擺設顯示；關閉→可戰鬥的擺設收起來、`start(清單)`。接給 `MonsterSystem` 的選用參數：`settle`（地形碰撞、活動範圍）、`ignore`（不理玩家）、`reviveText`、`def.home[2]`（高度）、`def.yaw`、`def.far`（休眠時仍顯示的距離）；沒傳＝練習場原本行為 |
| 3D 學院合批（第二版） | `world/js/world-batch.js` | `c.mergeLive()` 在載入畫面期間執行一次（`world.js` 的 `merge()`）：試跑動畫找出不動的零件，用原本的材質接成一個網格；整組一起轉的接在會轉的群組底下；同一張圖的 Sprite 用實例繪製。原物件留在場景，用假的 `layers` 擋掉自己的繪製，`o.__mfb` 有值＝已合併。`tick()` 每格檢查，有變動的自動退出。**規則：不產生新著色器、進場後不建立、穩定後不重傳；驗收看每格時間與上傳次數，不只看繪製次數（B-BT1）。** 不想合併設 `userData.nobatch = true`；`?batch=0` 關閉 |
| BOSS | `DragonBoss`＋`DragonFire` | `def.boss: "dragon"` 時由 `MonsterSystem.spawn` 建立 `m.ctl`，之後 update／reset／die／enrage 都交給它；血量、技能命中、`hurtPlayer`、`burn`（`sys.fire`＝這一幀的火焰每秒傷害）共用。飛行中 `m.y`＝地面、`m.h`＝離地高度＋身高，所以地面技能打得到。lab 的 `SITES[場景].boss` 指定哪個場景有 BOSS |
| 特效 | `VFXManager` | 1 個粒子 Points＋光球／圓環物件池（有上限）；每幀 `update(dt, camera, renderer)` 由遊戲主迴圈呼叫 |
| 組裝 | `CharacterSystem` | `MFChar.createPlayer({...})`，每幀 `player.update(dt, cameraYaw)` |

- **LoL 風格操作介面（電腦版練習場、3D 學院）**：`src/ui/gameBridge.js` 在 `lab.js`／`world.js` 之後載入，透過 `window.__lab`（或 `__world`＋`__mfSkills`）接上；設定 `MFChar.KeyLayout` 讓技能設定視窗與提示文字顯示 LoL 按鍵：LoL 鍵在 window capture 階段換成原本的技能欄按鍵再送出（Q→KeyF、W→Digit5（技能欄 2）、E→KeyG、R A S D→Digit1～4、F→KeyR、G→KeyE 抓取／進入；C 技能書短按／長按選單、Tab 導師檢視；技能欄 2 自 2026-12-19 起是一般技能欄），右鍵移動包在 `input.sample()` 外（換成搖桿值），技能格從 `input.actions.buttons` 同步；觸控介面時整個停用。HUD 本體在 `src/ui/`（`uiStateConfig`、`useLoLInput`、`GameHUD`）。
- **獎勵結算卡（2026-12-25）**：`index.html` 的 `rwCard(o)`；`starResult`、`acceptResult` 過關後呼叫，資料來自 `rewardResult` 的回傳（`grant()` 回傳 `extra` 加成明細、`lv` 升級；`opt.card` 時升級畫面放到 `rwCard.after`，收下卡片後才播）。
- **玩家名牌與隊友列（2026-12-25）**：3D 學院由 `src/ui/partyHUD.js` 顯示；練習場仍用 `gameBridge.js` 的頭頂血條。其他玩家的資料格式是 `sessionTypes.js` 的 `RemotePlayerHUD`（`party`、`hp`、`hpMax`、`combat`），連線後由網路層呼叫 `__mfParty.setRemotes(list)`，介面不用改。暱稱來自主畫面 `MFAppBridge.playerName()`，只傳暱稱、不傳遊戲 ID。目前沒有任何連線。
- **遊戲內排版（2026-12-27）**：左上＝自己與隊友、右上＝地圖＋功能圖示、左下＝搖桿、右下＝戰鬥；手機、平板、電腦位置相同，尺寸一律乘 `--fu`（`src/ui/fieldHUD.css`）。**操作與顯示一律盡量貼近畫面角落、邊線，中間的視野留給場景（使用者多次要求，新增或調整任何遊戲內介面前先檢查）**；**練習場與 3D 學院的技能鈕、跳躍、抓取、搖桿、技能書、選單位置必須完全相同**（技能書、抓取、跳躍都在右下角技能圈，使用者指定；共用 `gameBridge.css`、`fieldHUD.css`，不要在 `lab.css` 或 `world.css` 另外寫位置），玩家不用重新習慣；不常用的功能放進選單，不再往畫面上加按鈕。左右手對調用 `--sx` 鏡像。
- **地圖探索（2026-12-27）**：`p.wmap = { v, m: 80×80 位元圖（base64，每格 12 公尺）, t: 到過的區域（位元）, pin }`；每 20 秒或收起地圖時寫入。改 `AREAS` 的順序會影響 `t`、`pin`，新區域加在最後面。
- **背包（2026-12-24）**：資料與主畫面面板在 `bag/bag.js`（`window.MFBag`，存在玩家存檔 `p.bag = { n: {道具: 數量}, xpUntil }`）。`index.html` 用 `MFBag.init` 接上 `grant`、`saveP`、寵物食物、商店；經驗加倍卷在 `grant()` 套用（`noPet` 的固定獎勵不加成）；掉落來源：`rewardResult`（依星數機率）、`dqClaim`（每個任務 1 個）、禮物／活動 `x.item`（GM 授權中心可填數量）。遊戲頁（同網域 iframe）用 `window.parent.__mfBag`（list／use／sell／pickup），由 `src/ui/gameBag.js` 顯示；回復藥水只在有 `__lab.mons` 生命值的練習場有效。
- **回復藥水（2026-12-27）**：`bag/bag.js` 的 `hp_s`／`hp`／`hp_l`（恢復點數在 `heal`；`hp` 是舊存檔的 id，不可改名）。`use()` 呼叫 `ctx.heal(點數)`。藥水鈕 `src/ui/potion.js` 的來源 `src`（count／take／refill）目前是練習用庫存，3D 學院有會受傷的地方時換成背包。
- **3D 學院選單（2026-12-27）**：`world/js/world.js` 的選單區塊；玩家項目放 `#wMenuList`、GM 專用放 `#wMenuGm`（圖示＋`<span>` 名稱，不要再加「（GM）」），可調整的設定加進 `SUB.set`＋`SET`。新增看板時，`world-board.js` 的 `FLOOR` 要補樓層。
- **戰利品合成與圖鑑（2026-12-25）**：都在 `bag/bag.js`：`RECIPES`（配方）、`BOOK`（圖鑑分頁與獎勵）、`roll(tag)`（tag＝遊戲元素，或 hall／world 隨機元素）；存檔 `p.bag.seen`（拿到過）、`p.bag.book`（已領獎）。新增戰利品時：`ITEMS`、`ORDER` 加一筆，並放進 `BOOK` 的一頁。
- **化解負面效果（2026-12-25）**：擊退、暈眩、拉扯、緩速、灼燒、墜落等效果發生前先問 `player.absorb && player.absorb(種類, {x, z})`，true 就不作用（水元素「柔水化勁」）。環境改變移動速度用 `controller.envScale`，技能加成用 `controller.buffScale`。
- **減速區（2026-12-25）**：新的機關、平台、敵人更新時一律 `dt *= MFChar.SlowZones.at(x, y, z)`，水元素「止水領域」才會讓它變慢；玩家不套用。
- **機關紀錄（2026-12-25）**：新關卡的機關亮起、開關、變化時呼叫 `MFChar.MechLog.rec({ name, glyph, obj, h })`（`obj` 機關的 Object3D、`h` 編號高度；沒有位置的環境變化可省略 `obj`），水元素的「水鏡回溯」就能重現過去 10 秒。換場景時要 `MechLog.clear()`。
- **練習場＝練習模式（2026-12-26）**：`gameBag.js` 在非 `/world/` 頁面設 `MFChar.PRACTICE = true`，`dailyLoot`、`onFish`、`onFind`、`useRod`、`eatBait`、`totemStore` 都不碰玩家資料；只讀釣竿、椅子款式。新功能若會寫入玩家資料，一律經過這些函式或先檢查 `PRACTICE`。
- **圖騰獎勵（2026-12-26）**：`bag.js` 的 `TOTEM` 設定各地圖獎勵；`Totems.sync()` 進場對帳，`unlock()` → `MFChar.totemStore.claim()` → `__mfBag.totem()`。
- **釣竿與魚餌（2026-12-25）**：資料在 `character/fishing-gear.js`（`window.MFGear`，三個頁面都要在 `bag.js`、`Fishing.js` 之前載入）。`Fishing.js` 用 `MFChar.fishGear()`、`MFChar.eatBait(id)`（`gameBag.js`）→ 主畫面 `__mfBag.gear()`、`eatBait()`、`useRod()`；經驗值由 `catchFish` 呼叫主畫面的 `fishXp`。釣竿剩餘次數存在 `p.rodUse`。單獨開遊戲頁可用 `?rod=star&bait=b_star` 測試。
- **造型椅（2026-12-25）**：`character/chairs.js` 有 `shop` 的會出現在商店「釣魚」分頁；存檔 `p.chairs`、`p.chair`。釣魚時 `MFChar.chairOf()`（`gameBag.js`）→ 主畫面 `__mfBag.chair()`（商店程式 `GEAR`、`gearHTML`）→ `Fishing.loadChair(id)`（`build` 用 `ChairModels.js`，否則載 `glb`）。單獨開遊戲頁可用 `?chair=moon` 測試。
- **魚獲（2026-12-25）**：`Fishing.js` 釣到魚呼叫 `MFChar.onFish({id,cm})`（在 `gameBag.js`）→ 主畫面 `__mfBag.fish` → `MFBag.catchFish`。存檔 `p.bag.fday`（今天入袋數）、`p.bag.fbig`（最大公分）。魚種資料只在 `character/fishes.js`（釣魚、背包、商店共用），外形由 `FishModels.js` 依資料建模；新增魚種＝加一筆＋圖示 `bag/fish/<key>.png`。地點由 `placeAt` 決定（3D 學院看各水面函式的 `kind`）。商店收購在 `index.html` 的 `renderSell()`。
- **左下角訊息列（2026-12-25）**：`chat/msgDock.js`（`window.MFDock`）。消息來源是玩家紀錄 `p.log`（`plog()` 寫入），已讀位置 `p.dockSeen`；`renderBuffs()` 整理增益後呼叫 `MFDock.buffs()`、`refresh()`；位置與寬度由 `layoutHud()` 以 `MFDock.place()` 設定（實際像素，不跟著 HUD 縮放）。聊天規劃：2 學院頻道（快捷語）→ 3 真實夥伴 → 4 自由打字（需先有過濾、檢舉、禁言）。
- **學院頻道（2026-12-25）**：`chat/academyChat.js`（`window.MFAcad`）＋`msgDock.js` 的「學院」分頁；雲端呼叫走 `MFCloud.rpc()`。快捷語編號＝`PHRASES` 順序＋1，已上線的句子不可刪除、改意思或調順序，新句子加在最後並放進 `CATS`。限制都在雲端檢查：5 秒 1 則、每天 200 則、7 天換一次學院（第一次與 GM 不限；有加入碼的成員以 `members.academy` 為準）、訊息保留 30 天。展開時 10 秒更新一次，其他 60 秒，背景或開遊戲時停止。存檔：`p.chatSeen`、`p.chatUse`、`p.acadAt`。
- **真實夥伴（2026-12-25）**：同在 `chat/academyChat.js`（`MFAcad.mates()`、`invite`、`act`、`fsend`、`confirmName`、`sync`）；夥伴頁 `renderMates()`／`mateAct()` 在 `index.html`。玩家之間只用代號 `k`（`chat_users.pub`）指稱，不傳帳號、Email、遊戲 ID；邀請一律回覆成功，不透露對方是否存在或封鎖。聊天、加夥伴前必須先確認顯示名稱（`chat_users.name_ok`），避免 Google 帳號的真實姓名外流；名字只在 `chat_confirm` 時更新。等級、本週經驗值、連續天數由玩家端上報（`p.privacy.partnersSee` 關閉時不上報）。存檔：`p.mateSeen`、`p.mateKnown`、`p.cheerGot`；舊的 `p.partners` 示範資料不再使用。
- **3D 學院聊天列（2026-12-27）**：`src/ui/worldChat.js/.css`，只有外觀。經 `window.parent.MFDock.link({ isOpen(t), change() })` 接上主畫面的訊息、已讀、打字權限、檢舉與關懷卡片，不另外連雲端；連著時主畫面會繼續更新（打開的頻道 10 秒、夥伴 20 秒、學院 60 秒），關閉遊戲頁時 `unlink()`。頻道管理只在主畫面。練習場不載入。位置每次依搖桿與技能鈕的實際位置計算。
- **自由打字與檢舉（2026-12-25）**：玩家有未成年人，預設只能用快捷語，GM 逐一開放（`chat_users.can_type`）。不做世界頻道。過濾（聯絡方式、詞庫、重複、60 字）全部在雲端 `chat_say`。3 位不同玩家檢舉先隱藏；學院頻道由該學院的 `ACADEMY_ADMIN` 處理（刪除、恢復、禁言最多 7 天），夥伴頻道只有 GM 看得到；不顯示檢舉人。訊息欄位：`p` 快捷語編號、`x` 打字內容，二擇一。
- **求助關懷（2026-12-25）**：`chat_say` 在所有限制之前先用 `chat_care_hit` 辨識求助訊號（先整理空格、標點、全形，排除「笑死」等口語）；符合就**不發到頻道**、寫入 `chat_care`、回傳 -1，前端顯示關懷卡片，不禁言不扣分。GM 看全部，`ACADEMY_ADMIN` 看自己學院的（含夥伴頻道）。內建說法在 `chat_care_hit`，GM 可另加自訂用語（`chat_words.kind = care`）。已處理的紀錄保留 180 天。規則辨識一定有漏抓與誤判，不能取代真人關心。
- **造型**：`character/models/models.js` 一行一造型。背包客 `bp_boy`/`bp_girl`（id 仍是 `boy-ai`/`girl-ai`）；元素導師（地／水／火／風／光）共用 `earth_boy`/`earth_girl` 模型，以參考圖投影貼圖區分；道具與技能只給導師造型。
- **模型修補**：權重與貼圖問題在模型源頭用 `character/tools/neckfix.py` 修（先 `pack_weights` 再補色），不以限制動作角度代替。
- **3D 防護**：`character/gl-guard.js` — `MFGLGuard.watch(renderer)`：WebGL 被回收時提示、`pagehide` 立即 dispose＋forceContextLoss，錯誤轉傳主程式 diag。

## 3. 場景

| 場景 | 檔案 | 說明 |
|---|---|---|
| 主畫面 | `index.html` + `scenes/` | 2.5D 底圖＋WebGL 特效，三時段＋音樂 |
| 技能練習場 | `SkillRooms`（`lab.js` 的 `ROOMS`） | `field.add`、`inter.obstacles.push` 會替物件蓋上目前的區域標籤 `STN`；`ROOMS.set(id)` 把不在 `stn` 裡的物件從場景拿下、從清單移走，離開時還原。每格更新用 `at("區域")` 判斷要不要跑。新增一間＝`ROOMS` 加一筆；要專用物件用 `make`。測試網址 `?room=light1`、`?room=life` |
| 風語石陣（3D 學院） | `WindStones`（`world.js` 的 `windStones()`） | 位置在 `WSTN`（共創村北側）；90 公尺內才建立、60 公尺外不更新；獎勵走 `dailyLoot("windstone")`，每天一次 |
| 練習場多場景 | `character/scenes/` | `SceneKit.SceneManager` 管理：原練習場（`lab.js` 的 `field` 群組＋怪獸，不卸載，切走時隱藏＋場地清單收起）↔ 元素場景（`create(ctx)` → `{root, groundAt, obstacles, update}`，離開時 `disposeTree` 全部釋放）。場景規範：原點在中心、X／Z ±50、Y 0～100、邊緣 40～50 m 收斂、中央傳送區半徑 7 m 不擺東西、全域光影寫在 `env`（`background／fog／hemi／sun／fill／exposure／far／bloom`，只有練習場套用；`bloom` 已預留，練習場尚無後處理）。新場景的地面交給 `EarthTerrain.baseFn`（大地藍圖土塊疊在起伏地形上、不能下挖），障礙物加進 `inter.obstacles` 與技能系統的 `o.obstacles`。共用工具：`landingPad()` 中央安全區石台＋符文環、`fogShader()` 自訂著色器套場景霧。場景內只允許少量局部點光源（熔岩裂谷：跟著角色的熔岩暖光＋中央火盆光，手機 1 盞），不放全域燈光。熔岩裂谷預留 `hazardAt(x,z,y)` 給之後的灼燒傷害。**Bloom**：`SceneKit.Bloom`，SceneManager 套用 env 時呼叫 `bloom.set(env.bloom)`，第一次需要時載入 three r128 後處理腳本（EffectComposer、RenderPass、UnrealBloomPass、GammaCorrection，半浮點暫存），lab 主迴圈改用 `SCN.bloom.render()`；手機與 `?bloom=0` 不開。**多層地面**（浮空群島）：handle 有 `layered`／`collide`／`fallY` 時，lab 在 `C.groundAt`、`C.collider`、`C.climbCheck` 外包一層（只包一次）：最上層高出腳邊 0.6 m 以上改問 `h.groundAt(x,z,y)`；站著時 `collide` 不讓角色走出島緣；多層場景取消「邊緣太高不能往下跳」；`SCN.checkFall` 掉到 `fallY` 以下回傳送台。`def.walkRadius` 設定可走半徑（水晶洞窟 39） |
| 3D 學院全景 | `world/` | `world.js` 載地圖 `maps/academy-hub.js`，新增植栽走 `world-plants.js`（登記種類→在地圖模組 build 裡 scatter：片區 InstancedMesh、畫質密度、陰影政策、面數與實例預算、成本報告）；用 `world-kit.js`（地形、建築、碰撞、靜態合併 Batcher＋索引幾何）、`world-props.js`、`world-real.js`（CC0 貼圖）、`world-tree-isle.js`（世界樹＋浮島：由模型三角形算出島面高度與各樓層碰撞、1F 傳送門、螺旋光梯；傳送門清單 `c.warps`、GM 地圖傳送清單 `c.gmWarps`，兩者不可混用）、`world-tree-hall-s.js`（新 1F 裝潢 `c.treeHallS`，貼圖工具共用 `NS.hallKit`）、`world-tree-hall.js`（`hallKit` 來源；舊大廳只有 `?wt=old`；世界樹 1F「晁海品質認證委員會」室內：`c.treeHall1F()` 由 `worldTreeGLB()` 呼叫，座標跟著世界樹旋轉、+Z＝大門；畫布貼圖生成，遠處自動隱藏；室內互動走 `world.js` 的 `c.interacts`／`c.clickables`／`c.viewer`／`c.requestSit`）、`world-fx.js`（6 種效果，與主畫面設定同步）、`world-skills.js`（導師 6 技能）；外部模型在 `world/models/`（遠景浮島、世界樹），世界樹一樓碰撞用 `Physics.addGridObstacle()` 格狀障礙；光梯（升降平台）`c.lift()`：落差太大做不出階梯的地方用，目前在導師村 → 世界樹；世界樹中央電梯通道是 `c.spiralLift()`（螺旋光帶＋樓層光環＋粒子，Y 60 ↔ 樹冠頂層 Y 157.4，8 站每層都停：`lift` 的 `stops`／`names`，站上平台時 `world.js` 顯示樓層面板 `#wLift`；搭乘時鏡頭限制在通道內，行進中平台 `region.lock` 優先），頂層樹幹裡的電梯廳用 `c.warpGate()` 光門和外側觀景台互傳（`c.updateWarps()` 每幀檢查） | 新增地圖模組：`world-stream.js` 的 `MFWorld.createStreamer` 依玩家距離載入／卸載模組（模組自己的 ctx，`opt.shareFrom` 共用主 ctx 的貼圖、材質；碰撞與清單併入主 ctx，卸載時移除並釋放幾何），學院本體仍是啟動時一次建完。
| 3D 學院記憶體原則 | `world/js/world-zones.js`、`world-far.js` | **穩定優先，不為不必要的動作增加記憶體；玩家沒有靠近的地點不佔記憶體**（使用者 2026-12-27 定）。新的室內、村莊或地圖用 `ctx.zone({ id, name, want(P), build })` 登記，不要在 `MAP.build` 直接建好；`want` 回傳 2＝人已在裡面（先蓋過場）、1＝快到了先準備、0＝不需要。遠處看得到的外觀：用 `c.put`／`c.batch` 加入的靜態零件，`world-far.js` 會自動做低面數版與貼圖縮小，不用另外處理；地圖 `build` 是產生器，新增村莊時在前面加一行 `yield;`（只能放最外層）；直接加進 `ctx.live` 的只有貼圖會自動縮小，幾何不會 |
| 3D 學院看板內容 | `world/js/world-board.js` | GM 在 3D 內編輯 → `postMessage mf-board-save` → `index.html` 檢查 GM 身分後存 `DB.rw.brd[id]`（隨雲端同步）→ `brdApply()` 寫進各裝置 `swt-board-<id>` → 下次進 3D 學院讀取；目前有 `market`、`world`、`goals`、`brand`、`calendar`、`path`、`kmap`、`rnd`、`bstrat`、`hq`（單一欄位最多 48 列）；新增看板在 `BOARDS` 加一筆。**教室教學投影（`live-*`）例外**：存 `room_boards`，講師由網址 `rooms=` 得到編輯鈕（`Board.can(id)`），權限由雲端檢查；新增教室時 `index.html` 的 `TROOMS` 與 `world-board.js` 的 `LVROOM` 都要加 |
| 世界樹窗景（2F～7F 規則：看得到真實戶外） | `world/js/world-tree-isle.js` 的 `VIEW` | 鏡頭在 `VIEW` 列出的樓層裡時，窗外的樹幹不畫、顯示 `treeGroundFill` 補地；新樓層裝潢時：牆面封住窗戶以外的地方、窗洞只放淡玻璃與窗台，再把樓層序號（4F＝3）加進 `VIEW` |
| 迷宮尋寶 | `maze/` | `game.js` 規則（伺服器／瀏覽器共用）、`adventure*.js` 2.5D 美術、`maze-levels.js` 36 關 |
| 情緒氣象站 | `weather/` | `wx-island.js` 空中島、`wx-play.js` 關卡、`wx-spots.js` 互動點、`wx-data.js` 27 關資料、`wx-records.js` 紀錄 |
| 記憶星球 | `memory/index.html` | 單檔遊戲 |

- 畫質：`low｜mid｜high｜ultra`，預設依裝置（全部預設「中」）；手機自動減量（陰影隔幀、植被減量）。

## 4. 資料與資料庫

### 裝置端（localStorage）
- `mf-*`：學院進度（等級、經驗、能量、智慧幣、智慧星星、穿搭、各遊戲進度如 `mf-wx-v1`）→ **會同步雲端**。
- `swt-*`（如 `swt-diag-log`、`swt-drv-hide`）：只存本機，不同步。

### 雲端 Supabase（REST，`cloud.js`／`index.html`／`diag.js`）
| 資料表／RPC | 用途 |
|---|---|
| `saves(user_id, data, updated_at)` | 雲端存檔，RLS 每人只讀寫自己；登入時雲端有存檔以雲端為準，沒有則上傳本機 |
| `members`、`rpc/ensure_player`、`rpc/claim_member` | 學員資料、8 位數遊戲 ID |
| `grants`、`org`、`game_status`、`rpc/set_status` | 遊戲授權中心（GM）：授權、組織、遊戲開放狀態 |
| `logs`、`comments` | 紀錄、留言 |
| `room_teachers`、`rpc/room_assign` | 哪位講師（`members.id`）負責哪些教室；講師只讀得到自己的，只有 GM 能指派 |
| `classes`、`class_members`、`rpc/class_*` | 班級加入碼：`class_save`／`class_code`／`class_drop`／`class_delete` 只有 GM；`class_data` GM 看全部、講師看自己的班；`class_peek` 查班級狀態；`class_join` 加入（鎖班級列，不會超過上限）。**不開放前端直接讀寫**。整班授權寫進 `grants`，`granted_by = class:<id>`，個別授權優先。自動建立的學員 id 以 `s-` 開頭。設定備份 `world/classes.sql`（已套用，不要重跑） |
| `tutor_certs`、`rpc/cert_request`、`cert_decide`、`tutor_rooms` | 導師認證（Lv.51–60）：玩家送申請（附等級摘要）、GM 審核；審核時可一起指派教室，`tutor_rooms` 會替已認證玩家建立講師身分。玩家只讀得到自己的，GM 讀得到全部；前端不能直接寫表。玩家端由 `certSync()` 套用結果。設定備份 `world/tutor_certs.sql`（已套用，不要重跑） |
| `room_boards`、`rpc/room_save` | 每間教室的教學投影內容（id `live-*`）；所有人可讀，只有 GM 與被指派的講師能存。不放 `org.rw`，避免被 GM 整包存檔蓋掉。設定備份 `world/rooms.sql`（已套用，不要重跑） |
| `chat_msgs`、`chat_users` | 學院頻道的訊息（只存第幾句快捷語）、聊天玩家（學院、顯示名稱、禁言到期）；**不開放前端直接讀寫**，只能用 `rpc/chat_feed`、`chat_send`、`chat_mod`、`chat_muted`、`chat_unmute`（後三個限 GM） |
| `friends`、`friend_blocks`、`friend_msgs` | 夥伴關係（一對一列，`wait`／`ok`／`no`）、封鎖名單、夥伴頻道訊息；**不開放前端直接讀寫**，只能用 `rpc/friend_sync`、`friend_invite`、`friend_act`、`friend_send`、`chat_confirm` |
| `chat_words`、`chat_reports`、`chat_conf` | 詞庫、檢舉、打字總開關；**不開放前端直接讀寫**，只能用 `rpc/chat_say`、`chat_report`、`chat_report_list`、`chat_judge`、`chat_admin` |
| `chat_care` | 求助關懷通知；**不開放前端直接讀寫**，只能用 `rpc/chat_care_list`、`chat_care_act` |
| `org` 的 `rw.mon` | GM「👾 怪獸資訊」調整的怪獸參數（只存和預設不同的）；主程式寫進本機 `swt-mon`，練習場的 `MonsterSystem` 讀取 |
| `org` 的 `rw.lay` | GM 在 3D 學院「🛠 佈置模式」按「✓ 套用」的佈置，依地圖 id 存（`rw.lay["academy-hub"]` = `{ at, by, items, removed, mv }`）；3D 學院用 postMessage `mf-layout-save` 交給主程式（只收 GM），主程式寫進 DB.rw 並同步雲端；每台裝置 `layApply()` 寫進本機 `swt-layout-<地圖>` 給 `world-layout.js` 讀取（下次進入 3D 學院生效；這台有比雲端新、還沒上傳成功的佈置時先保留） |
| `crash_logs` | 閃退紀錄（diag.js 上傳；授權中心「🩺 閃退紀錄」查看） |

- 帳號：訪客（不連雲端）／學員（Email 或 Google 登入，Email 免驗證）。權限 L1 = GM。
- 外部遊戲成績：`mindflow-sdk.js` 回報 → 經驗值、智慧幣。

## 5. 部署與版本

1. 修改 → `git push` 到 `main`（GitHub Pages 自動上線）。
2. 需要玩家強制更新時：`python3 tools/stamp-version.py`（同時改 `index.html` 的 `app-version` 與 `version.json`），另外 commit「更新版本號」。
3. 被引用的 JS／CSS 以 `?v=N` 控制快取，改檔時同步加號。
- **3D 學院柵欄規則（2026-12-25）**：水晶柵欄只放在橋、階梯與殿堂平台；浮島邊緣不放。島緣由物理控制：`Physics.openEdges()` 把可走範圍延伸到離島緣 0.8 公尺，`overEdge()` 擋住會掉到下方的一步。

### 世界樹外觀窗與觀景台（2026-12-25）
- **外觀規則（使用者）**：世界樹從外面看永遠是一棵完整的樹。不在樹幹上開洞、不加突出的窗框；窗戶是「單向保護色玻璃」：室內清楚看到戶外，戶外遠看是樹皮、近看才有淡淡的窗框紋路。
- 紋路由 `world-tree-facade.js` 的 `WINS`（各樓層窗戶角度）畫成貼圖，再用 `patch()` 加進樹幹材質；室內窗戶角度改了，`WINS` 要一起改。`NEAR`／`FAR` 是紋路最清楚與完全消失的距離。
- `world-tree-isle.js` 的狀態：`uSee`＝1 人在 2F～6F（樹幹不畫）、2 人在 7F（連樹冠與觀景台外圈也不畫）；`uDeck`＝1 人在觀景台（7F 與觀景台之間的樹幹不畫，樹幹內側改樹皮質感）。
- **地面與碰撞的加入時機（2026-12-26）**：植栽避讓會讀地面與障礙，太早加會讓樹的位置整批跑掉；台基、門階、欄杆、岸石這類一律用 `phys.later(fn)`，在 `openEdges()` 最後才加。建築用 `grp().addM` 放的 `stone`／`stoneDark` 矮石塊（離地 0.06～0.75 公尺）會自動變成可以踩的高度。位在高台下方的草地要登記到 `phys.drops`，才不會從高台直接走下去。
- 島面（`world-tree-ground.js`，2026-12-26）：模型的石頭、樹根、島面是同一塊網格，載入時用高度分辨，連著樹幹的凸起是樹根、其餘壓平；離島緣 7 公尺內仍是模型網格，其他由新草地網格蓋住。行走高度直接用新地面高度 `GS.B`，畫面與碰撞才會一致。路線、夜燈都讀 `ROUTES`。
- 樹皮、夜間補光共用 `world-tree-bark.js`（`COL`、`NIGHT`）；樹冠 `world-tree-crown.js`；夜間點光 `world-tree-night.js`。
- **護欄規則（使用者）**：觀景台護欄不可以擋住視野，視線高度不放橫桿。
