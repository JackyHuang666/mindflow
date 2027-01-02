# PROJECT_MAP — SWT MindFlow 身心智慧學院

> AI 開工前必讀順序：`PROJECT_MAP.md` → `ARCHITECTURE.md` → `BUG_LOG.md`（必要時再看 `CHANGELOG.md`）。
> 只讀與本次任務直接相關的檔案，不要掃描整個專案。

- 線上網址：https://jackyhuang666.github.io/mindflow/
- Repo：`JackyHuang666/mindflow`（public，GitHub Pages，`main` 分支直接發布，有 `.nojekyll`）
- 技術：純靜態網頁（HTML + 原生 JS，不需打包工具）＋ three.js r128（CDN）＋ Supabase（REST API，無 SDK）
- 開發紀錄（詳細歷史）：claude.ai Project「身心智慧學院」的 `claude/開發紀錄（…）.md`

## 一、根目錄

| 檔案 | 用途 |
|---|---|
| `index.html` | **學院主程式**（約 7,250 行、940 KB）：主畫面 2.5D/3D 全景、HUD、登入、商店、角色檔案、授權中心(GM)、設定、村莊與遊戲入口（iframe） |
| `cloud.js` | Supabase 雲端存檔（`localStorage` 中 `mf-` 開頭的資料 ↔ `saves` 表） |
| `diag.js` | 閃退紀錄 MFDiag（JS 錯誤、WebGL 回收、疑似閃退、省電保護分級）→ `crash_logs` 表 |
| `drvguide.js` | 顯示卡驅動更新指引（舊版 AMD 驅動／省電保護時跳出） |
| `update.js` + `version.json` | 自動更新：`index.html` 的 `<meta name="app-version">` 與 `version.json` 不同就重新載入 |
| `mindflow-sdk.js` | 外部遊戲成績回報 SDK（換經驗值、智慧幣） |
| `device-preview.html` | 裝置預覽工具 |
| `manifest.webmanifest`、`icons/`、`favicon.ico` | PWA／加入主畫面 |
| `EXPORT_NOTE.txt` | 從 artifact 匯出到 GitHub 的說明 |

## 二、子目錄（各遊戲與模組）

| 目錄 | 內容 | 入口 |
|---|---|---|
| `character/` | **共用 3D 角色系統 MFChar**（所有遊戲共用）：角色模型、Mixamo 動作庫、左手搖桿／右手技能、表情貼片、道具、斗篷 | `lab.html`（角色練習場）、`studio.html`、`test.html`、`cloak-test.html` |
| `character/js/` | 各模組原始碼（core、InputManager、MultiTouchManager、VirtualJoystick、MobileActionController、ControlSettings、SkillCaster、SkillKeyboard、EarthFX（地元素特殊技能共用特效零件）、EarthTerrain（地元素技能的可改變地形）、ClimbSystem（攀爬預設技能）、GravityLift（巨岩搬運）、EarthWard（不動明王陣）、EarthPulse（大地脈衝）、EarthBulwark（厚土庇護壁）、WaterScan（潮汐之眼）、WaterSonar（靈泉聲納）、MonsterSystem（練習場測試怪獸：樹妖、吸血鬼）、SkillSlots（右手技能鈕設定＋電腦版下方技能列，練習場與 3D 學院共用）、CharacterSkillSystem（技能 1 能量球、技能 3 範圍魔法；練習場與 3D 學院）、VFXManager（技能特效）、ElementalAoEManager（五元素範圍魔法特效）、ElementalSkillVFX（能量球／範圍魔法 Lv.1～5 等級特效與傷害計算）、EarthCataclysm（地元素地裂特效：範圍魔法與能量球命中 Lv.1～5）、EarthOrb（能量球飛行特效，各元素換外觀共用）、FireNova（火元素 Lv.1～5 特效與能量球外觀；爆發節奏可換主題共用）、TideSurge（水元素 Lv.1～5 特效與能量球外觀）、GaleBurst（風元素 Lv.1～5 特效與能量球外觀）、LightDescent（光元素 Lv.1～5 特效與能量球外觀）、BlinkFX（瞬移的五元素特效）、SkillLevelPanel（練習場技能等級測試台）、CharacterController、CharacterStateMachine、CharacterAnimationManager、AnimationLibrary、MixamoClip、ClayCharacterFactory、GLBCharacterLoader、FaceDecal、Props、Cloak、CharacterSystem、lab） | — |
| `character/js/DragonBoss.js`、`DragonFire.js` | BOSS 噴火龍：骨架動作與狀態、火焰特效（粒子、噴流、燃燒地面、地面預警）；模型 `character/monsters/dragon.glb`，數值在 `monsters.js` 的 `dragon` | |
| `character/js/DamageNumbers.js`、`character/fx/damage-numbers.webp` | 傷害數字特效（一般、暴擊、MISS、玩家受傷），所有角色共用；`lab.js` 的 `popNum` 把「-N」與「MISS」交給它。上限、樣式與 10 人壓力測試都在這個檔 | |
| `character/js/GuardSkills.js` | 水晶守護獸專屬技能（每屬性一招；地「裂地岩脊」、水「深淵漩渦」、火「焚天炎環」、風「疾風連刃」、光「聖光橫掃」）；數值在 `monsters.js` 的 `guard.variants[].special`，火焰共用 `DragonFire.js` | |
| `character/models/grip.json` | 元素導師的握姿手網格（左手握法杖 fist、右手按書 clasp），由 `character/js/Props.js` 掛在道具上 |
| `character/js/Hair.js`、`character/models/hair/`、`character/models/bald_*` | 元素導師換髮型：網址 `hair=<男>_<女>` 時改用光頭版模型並掛上髮型網格；選購介面在 `wardrobe/wardrobe.js` 的「導師髮型」（`p.wd.hs`）。Hair.js 要放在 models.js 後面 |
| `character/js/Glasses.js` | 元素導師眼飾（程式產生模型，網址 `eye=<款式>`）；選購介面在 `wardrobe/wardrobe.js` 的 `EYE`（`p.wd.ey`）。改款式要重拍 `wardrobe/img/r/g/`（每張＝一位導師一款髮型；每款眼鏡兩列、每列 6 格 300×80，順序同 `EYE`）與 `wardrobe/img/eye.webp` |
| `character/models/wiz_*`、`bald_wiz_*`、`prop_book_wiz_*` | 時裝「星空魔法師」的貼圖與書封（身體共用 `earth_boy`／`earth_girl`）。`models.js` 的 `anyBook: true`＝不分屬性，五本元素技能書都能用（規則在 `SkillSlots.js` 的 `castEl`） |
| `character/models/sage_*`、`bald_sage_*`、`prop_book_sage.jpg` | 時裝「古風學者」的貼圖與書封（身體共用 `earth_boy`／`earth_girl`）；鑰匙（`style.shape: "key"`）與側背包（`props` 的 `bag`）在 `Props.js` |
| `character/models/biz_*`、`bald_biz_*` | 時裝「職場菁英」：自己的身體模型（頭、手、骨架同導師，衣服與鞋是新的），貼圖寫在 `.gltf.json` 裡，`models.js` 不用 `tex`／`cloak`；`bald_` 是換髮型用。這類套裝要列進 `Hair.js` 的 `own` |
| `character/models/school_*`、`bald_school_*`、`strap_school.json` | 時裝「校園制服」：做法同職場菁英；`strap_school.json` 是站著握背帶的手（男女、左右共四隻，依站姿位置製作，改 `style.straps` 就要重做） |
| `character/models/teach_*`、`bald_teach_*` | 時裝「溫柔老師」：做法同職場菁英；指讀棒、課本由 `Props.js` 產生（`style.shape: "pointer"`、`bookShape: "text"`） |
| `character/models/sci_*`、`bald_sci_*`、`grip_hold.json` | 時裝「小小科學家」：做法同溫柔老師，長袍下襬跟大腿；燒瓶 `style.shape: "flask"`、書封原子圖案 `style.atom`、扣書手 `grip_hold.json`（`Props.js`） |
| `character/models/story_*`、`bald_story_*` | 時裝「冬日說書人」：做法同小小科學家；提燈 `style.shape: "lantern"`、故事書 `style.tale`（`Props.js`）；圍巾格紋在貼圖裡 |
| `character/models/ball_*`、`bald_ball_*` | 時裝「籃球健將」：做法同校園制服的短袖；籃球 `style.shape: "ball"`、插腰 `style.hip`（`Props.js`） |
| `character/models/yoga_*`、`bald_yoga_*` | 時裝「瑜伽運動」：做法同冬日說書人；水壺 `style.shape: "bottle"`（右手）、單手握背帶 `style.strap1`（`Props.js`） |
| `character/models/swim_*`、`bald_swim_*` | 時裝「夏日泳裝」：做法同籃球健將；椰子 `style.shape: "coconut"`（左手掌心朝上托）、前臂提籃 `style.basket`（`Props.js` 的 `makeBasket`） |
| `character/models/bp_*`、`bald_bp_*` | 背包客（`boy-ai`／`girl-ai`，`kind: "bp-boy"`）：羅盤 `style.shape: "compass"`、單手握背帶 `style.strap1`；`basic: true`＝沒有元素技能。舊模型 `boy.*`、`girl.*` 已不使用 |
| `character/js/Hats.js` | 元素導師頭飾（男生六款帽子、女生六款髮箍，程式產生模型，網址 `hat=<款式>.<顏色>`，頭髮掛好後才呼叫）；選購介面在 `wardrobe/wardrobe.js` 的 `HATM`／`HATF`（`p.wd.ht`）。改款式、顏色、髮型或法杖要重拍 `wardrobe/img/r/h/`（身體、頭部分層）、`img/r/g/*_hat.webp` 與 `img/hat.webp`。展示窗頭飾圖有兩組：`wardrobe/img/r/h/head_*`（元素導師站姿）、`head_s_*`（抬頭挺胸站姿，`wardrobe.js` 的 `STAND`） |
| `character/mindflow-character.js` | 上述模組的**合併版**（遊戲頁實際載入的檔案） | — |
| `character/models/` | Tripo 生成角色（`boy`／`girl`／`earth_boy`／`earth_girl` 的 `.gltf.json`＋臉部／斗篷資料）；`models.js` 為造型清單 | — |
| `character/skills/` | `skills.js` 技能設定檔（五元素、技能名稱、動作、特效、冷卻、威力） | — |
| `character/skills/books.js` | 七本技能書（1 日・生活技能、2 月・情緒、3 地、4 水、5 火、6 風、7 光）的名稱、封面、日與月的技能；元素書內容讀 `skills.js`；`emotions`＝八種情緒，`happy`＝慶祝用的開心 |
| `character/skills/emotion/` | 九張情緒技能貼圖，由 `character/tools/emotion_icons.html` 用 `FaceDecal` 的五官畫出；`<表情>_m／_f.webp`＝男、女背包客的動作預覽（技能樹用） |
| `character/js/Fishing.js` | 生活技能「釣魚」（椅子、坐下、甩竿、上鉤、收竿），數值在檔案開頭的 `CFG`、魚種在 `FISH`；水面高度由場景的 `waterAt` 提供；椅子模型 `character/models/props/fishing_chair.glb`，貼圖與預覽 `character/skills/life/` |
| `character/js/FishingBreath.js` | 靜心釣魚：呼吸節奏判定、水面光圈、光之蓮花、提示條（秒數與朵數在 `CFG`） |
| `character/js/FishingFinds.js` | 釣魚驚喜物（漂流瓶、星光碎片）的模型與小語卡片；機率、每日上限、小語內容在 `character/fishes.js` |
| `character/fishes.js` | 魚種資料表：名稱、稀有度、尺寸、出現地點與機率、收購價、外形（釣魚、背包、圖鑑、商店共用） |
| `character/js/FishModels.js` | 依資料產生 3D 魚模型；`character/fishes-special.js` 是星光魚 10 種、月光魚 12 種的資料與造型 |
| `character/chairs.js` | 椅子資料表（釣魚椅、辦公椅、之後的造型椅）：椅面、椅背、扶手尺寸與商店欄位 |
| `character/tools/skill_icons.py` → `character/skills/icons/` | 五元素技能圖示產生器與圖檔（`<元素>-<代號>.webp`，代號＝`skills.js` 的 `ico`） |
| `character/js/MechLog.js` | 機關紀錄器：機關、環境變化記一筆，水鏡回溯重現 |
| `character/js/WaterMirror.js` | 水元素特殊技能 3「水鏡回溯」特效與重播 |
| `character/js/SlowZones.js`、`StillField.js` | 減速區（共用）與水元素特殊技能 4「止水領域」特效 |
| `character/js/WaterSkin.js` | 水元素特殊技能 5「柔水化勁」水膜 |
| `character/js/WaterTaichi.js` | 柔水化勁的水袖、勁珠、水掌／雙龍水流／太極大浪 |
| `character/js/LightTruth.js` | 光元素特殊技能 1「真理光束」：光束、神聖幾何陣、七彩光譜、金色電路、順序牌 |
| `character/js/LightStars.js` | 光元素特殊技能 2「星盤投影」：八芒星標、星象連線、彩虹光帶、七彩殘影、光爆 |
| `character/js/LightRenew.js` | 光元素特殊技能 3「萬象歸光」：胸前稜鏡、白金光環、腳下錶盤光圈 |
| `character/js/LightBridge.js` | 光元素特殊技能 4「創世光橋」：光磚（可走的地面）、指尖雷射 |
| `character/js/LightSky.js` | 光元素特殊技能 5「天穹聖眼」：光翼、散開的雲層、金色光柱 |
| `character/js/Totems.js` | 圖騰（傳送點）：模型、走近解鎖、3D 學院的紀錄與獎勵在玩家存檔 `p.totem`（`bag.js` 的 `totem()`，單獨開頁時才存 `mf-totem-<地圖>`），練習場不記錄；清單在 `lab.js`、`world.js` 的 `TOTEMS` |
| `character/js/SkillRooms.js` | 練習場的技能練習場：`ROOMS` 清單、選單、任務面板；場地物件靠 `lab.js` 的區域標籤 `STN` 分區 |
| `character/js/SkillRooms-earth.js` | 地元素技能練習場 1～5 |
| `character/js/SkillRooms-water.js` | 水元素技能練習場 1～5 |
| `character/js/SkillRooms-fire.js` | 火元素技能練習場 1～5 |
| `character/js/SkillRooms-wind.js` | 風元素技能練習場 1～5 |
| `character/js/SkillRooms-light.js` | 光元素技能練習場 2～5；其他元素照這個格式一個元素一個檔案 |
| `character/js/LightCircuit.js` | 練習場機關「光之迴路」（稜鏡＋五個星盤） |
| `character/js/WaterFX.js` | 水元素特殊技能共用特效零件（水波、皇冠水花、水珠、施法水流、捲浪） |
| `character/js/FireDash.js` | 火元素特殊技能 1「瞬燃衝刺」特效 |
| `character/js/SunBrand.js` | 火元素特殊技能 2「炎陽鎖定」特效 |
| `character/js/FlameGuard.js` | 火元素特殊技能 3「烈焰反制」特效 |
| `character/js/PhoenixRise.js` | 火元素特殊技能 4「浴火涅槃」火鳳凰特效 |
| `character/js/MeteorSlam.js` | 火元素特殊技能 5「破陣火隕」特效 |
| `character/js/ViewMode.js` | 2.5D 視角的開關、俯角與固定方向（3D 學院、練習場共用）；任何 `[data-view25]` 按鈕自動變成開關 |
| `character/js/SoundSwitch.js` | 音效開關（設定選單「音效」），發聲前先問 `SoundSwitch.off()` |
| `character/js/WindFX.js` | 風元素特殊技能共用特效：聚風起手、陣風、落葉、風聲；草與斗篷的陣風力道 |
| `character/js/WindBeacon.js` | 風元素特殊技能 1「順風傳音」光蝶、光柱信標、方向標籤 |
| `character/js/WindChain.js` | 風元素特殊技能 2「氣流鎖鏈」特效與提示條 |
| `character/js/WindTunnel.js` | 風元素特殊技能 3「風脈傳送」風箭、風洞特效與通道資料 |
| `character/js/WindField.js` | 風元素特殊技能 4「領航風場」風紋陣、腳踝風翼與風場資料 |
| `character/js/WindColumn.js` | 風元素特殊技能 5「托舉旋風」風柱、滑翔用的大蒲公英 |
| `character/js/EnvHazards.js` | 泥沼、火徑、擺錘（練習場「化勁步道」使用，可放進其他地圖） |
| `character/js/MovingPlatforms.js` | 會載人的移動平台（練習場「止水試煉」使用） |
| `character/js/RunePuzzle.js` | 解謎機關「水紋密碼陣」（練習場使用，可放進其他地圖） |
| `character/js/WindStones.js` | 解謎機關「風語石陣」：用順風傳音的信標喚醒（練習場使用，可放進其他地圖） |
| `character/fishing-gear.js` | 釣竿、魚餌資料（價格、效果、外觀）；圖示在 `bag/rods/`、`bag/baits/` |
| `character/js/ChairModels.js` | 造型椅模型（蘑菇、荷葉、貝殼、月亮，程式建模）；商店圖示在 `bag/chairs/<id>.png` |
| `character/js/SitPose.js` | 共用坐姿：依腿長貼合椅子、衣服與背包不穿過椅子（釣魚、3D 學院 `c.requestSit` 共用） |
| `character/scenes/` | 練習場多場景：`SceneKit.js`（`MFSceneKit`：場景規範、登錄、`SceneManager` 切換、邊緣收斂／傳送區／散佈／釋放工具）；一個場景一個檔案（`earth-moss.js` 地｜青苔古林、`water-bamboo.js` 水｜竹林溪澗、`fire-lava.js` 火｜熔岩裂谷、`wind-islands.js` 風｜浮空群島、`light-crystal.js` 光｜水晶洞窟）；`SceneKit.Bloom` 練習場輝光（手機關閉、`?bloom=0` 關閉） | 練習場 設定 → 場景選擇，或 `lab.html?scene=earth-moss`（`water-bamboo`、`fire-lava`、`wind-islands`、`light-crystal`） |
| `character/monsters/` | 練習場測試怪獸的 Mixamo 模型與動作（`*_model.fbx` 含模型、其他只含動作）＋貼圖 `.webp`（`_color` 顏色、`_normal` 法線，`_s` 結尾＝手機用小尺寸；低面數重製流程：`character/tools/monster_weights.py` → `monster_bake.py` → `monster_textures.py`，噴火龍用 `monster_glb_simplify.py`）；`monsters.js` 怪獸資料（編號、參數、說明，練習場與 GM「👾 怪獸資訊」共用） | — |
| `character/anims/` | `library.js` 動作庫清單；`mixamo/` 82 個 Mixamo 動作 | — |
| `character/tools/` | Python 模型修補工具（`neckfix.py` 權重／貼圖補色、`face_export.py`、`fix_neck.py`、`gltfmesh.py`） | 離線使用 |
| `world/` | **3D 學院全景**（MFWorld，free-roam） | `world/index.html?map=academy-hub&char=…&embed=1&q=…`（`?perf=1` 效能面板） |
| `world/js/` | `world.js` 執行頁、`world-cut.js` 室內鏡頭的半透明窗（要在材質建立前載入）、`world-budget.js` 場地預算總量與記憶體計量（除錯資訊、佈置模式共用）、`world-batch.js` 即時合批（減少繪製次數，載入時合好，`?batch=0` 關閉）、`world-debug.js` 除錯資訊面板（選單 GM 分頁，點了才載入）、`world-kit.js` 地圖工具、`world-boulders.js` 可搬的石頭（`c.looseStone`，地元素巨岩搬運）、`world-combat.js` 怪獸戰鬥（GM 設成可戰鬥的怪獸；有才下載練習場的戰鬥程式，檔案版本寫在 `FILES`，要和 `character/lab.html` 一致）、`world-eco-monsters.js` 素材庫怪獸 10 款（擺設用，原地待機；縮圖 `world/models/monster-thumbs.webp`）、`world-eco-rocks.js` 素材庫石頭 60 種（含苔石 30 種造型；質感圖 `world/models/rocks/`、檢視頁 `tools/rocks/view.html`）、`world-plants.js` 植栽登記工具（帶 `gm` 欄位的種類會進 GM 素材庫；新植栽的密度／陰影／預算／成本報告，只放進地圖模組）、`world-eco.js`／`world-eco-plants.js`／`world-eco-trees.js`／`world-eco-codex.js`（圖鑑植物） 低面數植栽素材庫（面數硬上限、三階距離模型、批次渲染場；自動進 GM 素材庫）、`world-small.js` 手機小圖清單（由 `tools/small/make.py` 產生；新增或更換材質圖、角色貼圖後要重跑）、`world/preload.json`＋`src/ui/preload3d.js` 主畫面預先下載 3D 學院檔案、`world-warm.js` 手機材質背景編譯、`world-far.js` 手機遠近分級（遠處低面數模型、小貼圖，走近讀回完整版）、`world-zones.js` 區域按需載入（`ctx.zone({id,want,build})`：走進去才建、離開就釋放；世界樹 1F～7F 使用中；`?zone=0` 關閉；`ctx.farZone` 建築遠景版，樣本 `?far=1`）、`world-texfree.js` 手機貼圖上傳後釋放原稿（`?tf=0` 關閉）、`world-cull.js` 實例化分區塊實驗（預設關閉）、`world-stream.js` 地圖模組串流載入（依距離載入／卸載，`maps/demo-bridge-isle.js` 是示範模組）、`world-props.js` 大型景物、`world-real.js` 寫實景物、`world-tree-isle.js` 世界樹＋浮島（樓層、傳送門、光梯）、`world-hall-grove.js` 室內森林工具（大樹、藤葉、蕨類、發光蘑菇、水晶）、`world-tree-hall-s.js` 世界樹 1F 品質認證委員會、`world-tree-hall2.js` 世界樹 2F 營運市場中心、`world-board.js` 可編輯看板（內容預設值、繪製、GM 編輯面板；2F 數據看板 `market`、地圖牆 `world`、目標白板 `goals`、品牌展示桌 `brand`、3F 社群內容行事曆 `calendar`、4F 十階成長路徑 `path`、課程知識地圖 `kmap`、5F 研發流程圖 `rnd`、6F 品牌與世界觀展示牆 `bstrat`、7F 全球戰略藍圖巨幕 `hq`）、`world-tree-hall2-team.js` 2F 地圖牆、白板、書架、團隊工作站、品牌展示桌、`world-tree-hall3.js` 世界樹 3F 內容傳播中心（空間、巨樹流光、品牌牆、拱窗）、`world-tree-hall3-studio.js` 3F 家具（剪輯工作站、社群內容行事曆、Podcast 吧台、訪談沙發）、`world-tree-hall4.js` 世界樹 4F 課程研發中心（空間、樹冠天花、品牌牆、十階白板）、`world-tree-hall4-lab.js` 4F 家具（書牆、原型長桌、座艙、沙發、知識地圖螢幕）、`world-hall-room.js` 5F 起共用的室內工具（牆、鏤空窗、樹柱、發光看板、書架、椅子、光暈陰影）、`world-tree-hall5.js` 世界樹 5F 研發實驗室（空間、盤旋天花、品牌燈箱、白板、光柱）、`world-tree-hall5-lab.js` 5F 家具與實驗器材、`world-tree-hall6.js` 世界樹 6F 品牌總策劃（空間、蛇形燈帶、紫藤、品牌燈箱、展示牆、燈光情境）、`world-tree-hall6-lab.js` 6F 家具（會議桌、布椅、沙發、工作站、展示層架、畫架）、`world-tree-hall7.js` 世界樹 7F 晁海總院（中央世界樹、玻璃穹頂、主標牌、戰略巨幕）、`world-tree-hall7-lab.js` 7F 家具（環形會議桌、行政椅、願景使命立牌、矮櫃）、`world-tree-ground.js` 世界樹浮島島面（去石頭、草地、石板小路、池塘棧台；路線改 `ROUTES`）、`world-celestial.js` 太陽、月亮位置與月相（依時鐘與日期）、`world-ground-fx.js` 戶外草皮、石板鋪面、主廣場草坡、夜間石縫光帶（顏色 `NS.GLOW`）、`world-tree-night.js` 世界樹浮島夜間點光（入口矮燈、發光菇、螢火蟲、觀景台光圈）、`world-tree-bark.js` 世界樹共用樹皮（改 `COL` 就能改整棵樹的顏色）、`world-tree-crown.js` 世界樹樹冠（觀景台以上的主幹、枝、葉團、水晶；取代模型的樹冠）、`world-tree-deck.js` 頂層觀景台（玻璃地板、透明護欄、長椅）、`world-tree-facade.js` 世界樹外觀單向保護色玻璃（近看才有的窗框紋路）、`world-water.js` 寫實瀑布與河流（多層水幕、落水水花水霧、挖下去的河道與寫實水面、程式產生的水聲；形狀與流向 `carveField()`、整片無接縫水面 `realSheet()`、高度會變的河段 `realRiver()`、不規則池塘 `smoothPoly()`、瀑布口岩石 `fallRocks()`；水路：世界樹池塘 → 殿堂後方兩個池塘 → 西側養生村、智慧村，東側中央廣場、導師村、共創村、圓滿村）、`world-backhill.js` 各村後山（map_15 養生村後山梯田藥圃 `terraceHill()`）、`world-tree-hall.js` 世界樹 1F 品質認證委員會室內裝潢、`world-layout.js` GM 佈置模式（設定選單「🛠 佈置模式」，存 localStorage `swt-layout-<地圖>`；GLB 植栽素材放 `world/models/plants/`）、`world-fx.js` 畫面效果、`world-tex.js` 程式貼圖、`world-skills.js` 導師技能、`world-perf.js` 效能統計、`maps/academy-hub.js` 地圖 | —、`world-pcg.js` Vision PCG 資料佈置（養生村新土地、地形起伏、河谷 `riverValley()`、池塘用的小塊土地 `waterLand()`、紅楓／松樹／竹林） |
| `world/js/world-layout.js` 的 `MFWorld.liveNative` | **規則：素材庫的東西放進任何場景，都要能在佈置模式新增與刪除。**程式直接擺放的（室內盆栽、溫室植物、石頭）建好後用 `liveNative.add` 逐個登記 | `world-hall-plants.js`、`world-greenhouse.js`、`world-boulders.js` |
| `world/js/world-eco-pots.js` | 花盆 10 款（頂點色、共用植栽材質）；佈置資料 `p`＝款式、`f`＝放在桌面或書架。改造型後跑 `tools/pots/tris.js`，縮圖用 `tools/pots/view.html?thumb=1` | `world-layout.js`（花盆選單、`surfAt` 表面偵測） |
| `world/js/world-eco-conifer.js` | 寫實松柏：取代同名松柏的外觀，共用一個 PBR 材質與 `world/models/plants/conifer-a／b.webp`；貼圖 `tools/conifer/bake.py`、面數與尺寸登記 `tools/conifer/data.js`、新舊對照 `tools/conifer/view.html`；`?conifer=0` 停用 | `world/index.html`（在 `world-eco-trees.js` 之後） |
| `world/js/world-cliff.js` | 主要浮島的草緣與崖壁：一體草唇（`cliffLip`，全畫質）、苔蘚岩塊（`cliffRocks`，低畫質不建），兩者都有碰撞（`phys.rims`、岩塊圓柱）；大型樹根、垂藤只有世界樹才有 | `world.js` 載入的地圖 |
| `world/js/world-hall-plants.js` | 世界樹各樓層的室內植栽：用圖鑑植物，每層主題與品種在 `THEME` | `world-hall-grove.js`（fern、broad、pot） |
| `world/js/world-water-trial.js` | 智慧村的水掌機關：水車閘門、炭火石燈陣（位置在檔案開頭的 `A`、`B`） | `world.js` |
| `world/tex/` | 貼圖；`cc0/` 為 Poly Haven／ambientCG CC0（見 `CREDITS.md`；`rock030/063/064_*` 是主要浮島岩石的三向投影材質，`world-kit.js` 的 `triRock()`） | — |
| `world/js/world-portal.js` | 通用傳送門：主題（顏色、徽記、裝飾）、`c.warpGate`（直接傳送或開選單）、`c.villageGates`（村莊目的地選單）；新增目的地＝加一筆主題 |
| `world/js/world-mind-gate.js` | 智慧村大門的智慧水幕（所有玩家）：一個材質畫完水紋、神經網路、光環（使用者指定不放標誌）。智慧村標誌原始檔與說明在 `tools/mind/logo/` |
| `world/js/world-mind-inside.js` | 智慧村主殿室內（所有玩家，`mind=0` 可關；1F：入口大廳、前廳、身體覺察會館、情緒探索會館；共用函式 `dome` 天花、`niche` 角落外框、`flow` 流水、`mirror` 鏡面天花（倒影由 `world.js` 的 `shootMirror`／`castMirror` 畫，登記在 `c.mirrors`））；外牆門洞與窗洞由 `world-props.js` 的 `mindHall` 讀 `NS.mindInside` 留出。牆面字圖集 `world/tex/mind/signs.webp`，用 `tools/mind/signs.js` 重新產生 |
| `world/js/world-mind-2f.js` | 智慧村室內第 3 段：環廊、弧形樓梯、光梯井（`lobby2`，跟 1F 一起建）、2F 村長室（`office`，自己一區 `mind-2F`）、常駐地面與光梯（`mount2`）。字圖 `tex/mind/signs2.webp`（`node tools/mind/signs.js 2`）。村長公告是 `world-board.js` 的 `mind` |
| `world/js/world-mentor-inside.js` | 導師村主殿室內（GM；第 1 段：大門門廊、挑高大廳、榮譽長廊、表達訓練會館含兩角落，自己一區 `mentor-1F`）。外牆由 `world-props.js` 的 `mentorHall` 讀 `NS.mentorInside` 處理（拿掉建築內部互擋的牆、大門留洞、碰撞中空）；燈光用 `lamp()` 寫進頂點顏色，不加即時光源。字與火焰徽 `world/tex/mentor/signs.webp`（`node tools/mentor/signs.js`） |
| `world/js/world-mind-3f.js` | 智慧村室內第 4 段：3F 靜心冥想會館（`hall3`，自己一區 `mind-3F`）、常駐地面與鏡頭範圍（`mount3`）。鏡面蓮瓣登記在 `c.mirrors`（`noCast`＝不映玩家）。字圖 `tex/mind/signs3.webp`（`node tools/mind/signs.js 3`） |
| `world/js/world-mind-3s.js` | 智慧村室內第 5 段：3F 內在探索（`3I`）、正念覺察（`3M`）兩館（`side3`，各自一區）、常駐地面與鏡頭範圍（`mount3s`）；共用積木 `kit3` 在 `world-mind-3f.js`。鏡水池與圓鏡登記在 `c.mirrors`。字圖 `tex/mind/signs4.webp`（`node tools/mind/signs.js 4`） |
| `world/js/world-life-inside.js` | 圓滿村主殿室內（GM；大門通道、國際交流會館、商務洽談工坊、全球領袖沙龍）。積木與材質借用 `world-mind-inside.js` 的 `build`（登記在 `A.rooms`）；外牆門洞由 `world-props.js` 的 `lifeHall` 讀 `NS.lifeInside` 留出。字圖與世界地圖 `world/tex/life/`，用 `tools/life/signs.js` 重新產生 |
| `world/js/world-mind-live.js` | 智慧村 1F 課程投影布幕（`live`，跟 1F 一起建）：平台清單 `PROV`（公開連結 → 播放器；加新平台改這裡）、布幕挖空露出網頁播放器（`holo`，由 `world.js` 的 `c.holo` 每格呼叫）、選單 `menu`、放大觀看 `watch`。內容是 `world-board.js` 的看板 `live`；五間會館的教學投影在 `ROOM`（位置）與 `LVROOM`（看板 `live-body` 等） |
| `world/js/world-tvwall.js` | 互動電視牆：`KIND`＝功能清單、`WALLS`＝電視牆清單、`NS.TV.mount` 裝到室內；內容存在看板 `tv-…`，GM 編輯 |
| `world/js/world-tvwall-tech.js` | 共創村技術開發工坊電視牆的八個功能頁（`NS.TV.app`：`mini`＝牆上小儀表板、`page`＝點進去的畫面）；內容存在看板 `tv-tech-…` |
| `world/js/world-tvwall-cross.js` | 共創村跨界合作沙龍電視牆的八個功能頁（世界地圖為主畫面 `big`）；內容存在看板 `tv-cross-…`；共用 `NS.TV.ui` |
| `world/classes.sql` | 班級加入碼的雲端設定備份（已套用，不要重跑） | 不載入 |
| `src/vendor/qrcode.js` | QR code 產生器（qrcode-generator 2.0.4，MIT） | `index.html` 打開班級 QR code 時才載入 |
| `world/tutor_certs.sql` | 導師認證的雲端設定備份（已套用，不要重跑） | 不載入 |
| `world/rooms.sql` | 講師教室權限的雲端設定備份（`room_teachers`、`room_boards`、`room_assign`、`room_save`；已套用，不要重跑） | 不載入 |
| `world/js/world-cocreate-inside.js` | 共創村紫穹宮室內（GM；第 1 段：大門、平台共創會館中庭、技術開發工坊、跨界合作沙龍；自己一區 `cocreate-1F`）。積木借用 `world-mind-inside.js` 的 `build`（登記在 `mindInside.rooms[id] = { F, draw(kit) }`，其他村莊室內也可以這樣做）；`world-props.js` 的 `cocreateHall` 讀 `NS.cocreateInside` 挖空樓板與門洞。字圖 `world/tex/cocreate/signs.webp`（`node tools/cocreate/signs.js`） |
| `world/js/world-greenhouse.js`、`world-forest.js`、`world-garden.js` | 溫室殿室內佈置與種植格位置、森林高台步道與種植格位置（GM）；種植玩法的 3D 與面板。規則與養護卡在 `character/garden-data.js`，種植地點條件＝`envs`，獎勵＝`reward`；紀錄 `p.garden`，經主畫面 `__mfBag.garden` 讀寫 |
| `world/js/world-trail.js`、`world/scenes/backhill_trail.json` | 後山登山步道、山頂觀景台與涼亭（GM）；路線與支撐是離線量山的模型算好的資料。 |
| `world/tex/hall/` | 世界樹 1F 室內貼圖（主背牆板岩、窗景、洞穴、樹皮），由使用者參考效果圖延伸，說明見 `README.md` |
| `world/models/` | 3D 學院用的外部模型（使用者提供）：`far_island.glb` 遠景浮島（`world-kit.js` 的 `farIslands()`）、`backhill_terrace.glb` map_15 後山梯田藥圃的島頂（`world-backhill.js`）、`near_island.glb` 主要浮島的岩石底座（`island()` 透過 `nearRock()`）、`world_tree_isle.glb` 世界樹＋浮島（`world-tree-isle.js`，碰撞載入時由模型計算）、`world_tree.glb` 舊世界樹（只有 `?wt=old` 使用）＋`world_tree_grid.js` 一樓與頂層觀景台碰撞格、電梯通道、光門位置（`world-props.js` 的 `worldTreeGLB()`） | — |
| `world/scenes/pcg/` | 使用者提供的 Vision PCG「森林河谷」匯出資料精簡版 `forest_valley_lite.json`（地形高度、樹木灌木岩石位置、地標；由 world.js 載入、`world-pcg.js` 使用）與授權 `LICENSE-VisionPCG.txt`；不含 Vision PCG 程式 |
| `maze/` | **迷宮尋寶・角色冒險**（養生村第 1 款，2.5D，36 關） | `maze/index.html`（選單）→ `maze/play.html` |
| `memory/` | **記憶星球**（養生村第 2 款，9 星球 × 5 關，單檔） | `memory/index.html` |
| `weather/` | **情緒氣象站**（養生村第 3 款，2.5D，27 關、3 座空中島） | `weather/index.html` → `weather/play.html` |
| `q11/` | 學習地圖 11Q 雷達圖與計分引擎（`node q11/test.js` 自動測試） | 由 `index.html` 載入 |
| `wardrobe/` | 我的穿搭（360° 試衣間、六個欄位）；`img/` 時裝四視圖，`img/r/` 3D 角色拍的 12 角度圖（角色、髮型、道具改了要重拍） | 由 `index.html` 載入 |
| `bag/` | 背包 `bag.js/.css`（`window.MFBag`）：道具目錄、存檔 `p.bag`、主畫面背包面板、掉落 | 由 `index.html` 載入；遊戲頁用 `window.parent.__mfBag` |
| `chat/` | 主畫面左下角訊息列 `msgDock.js/.css`（`window.MFDock`）：增益小圖示＋系統消息（聊天第 1 步，不連雲端） | 由 `index.html` 載入 |
| `src/ui/drawerPage.css` | 角色檔案橫式全畫面、一頁式的共用外框（`#pdraw.pd-one`），以及角色、我的穿搭、技能樹、排行榜、夥伴的橫式版面；直式版面仍在 `index.html` | 要在 `petPage.css` 之後載入 |
| `src/ui/typeScale.css` | **文字層級規範**（全部面板共用）：主標 20、區塊主標 16、項目副標與按鈕 14、說明 13、輔助 12。新畫面的標題要加進這裡的清單；沒列到的由 `index.html` 的 `snapFont()` 自動歸級；設定選單的尺寸也在這裡 | 要最後載入；字級寫 px，不要用變數（「字體大小」選項要能放大） |
| `src/ui/lobby.css` | **角色大廳**：橫式角色檔案的全螢幕外框（左側選單、上方列、廣場背景、`--z` 等比例放大）與五個分頁的橫式版面；`drawerPage.css`、`petPage.css` 是較早的底稿，這支在後面覆寫。內容由 `index.html` 的 `renderDrawer()`、`renderMe()` 產生；人物與裝備格沿用 `wardrobe/wardrobe.js` |
| `src/ui/panelTheme.js` | **面板顏色**（7 款）：讀取頁面樣式、依用途換色後產生覆寫樣式，原本的深藍樣式不動。新面板照原本深藍寫就會自動換色；加配色、不換色的清單、個別修正都在這支。存 `mf-theme` |
| `src/ui/petPage.css` | 角色檔案「寵物」分頁的一頁式版面（`#pdraw.pd-pet`）；內容由 `index.html` 的 `renderPet()`、`skCard()`、`petHelp()` 產生 | 只影響寵物分頁 |
| `chat/academyChat.js` | 學院頻道（`window.MFAcad`）：40 句快捷語、雲端讀取與發言；真實夥伴、夥伴頻道、名字確認；雲端設定備份 `chat/academy_chat.sql`、`chat/friends.sql`、`chat/typing.sql`（都已套用，不要重跑）；求助辨識與關懷通知 `chat/care.sql`（已套用，不要重跑） | 在 `msgDock.js` 之前載入 |
| `chat/look.sql` | 夥伴造型同步：`chat_users.look` 與 `friend_sync(p_look)`（已套用，不要重跑） |
| `intro/` | 15 秒開場序章（`intro.js/.css`）；`src/` 為製作原始檔（不上線） | 由 `index.html` 載入 |
| `scenes/` | 主畫面與村莊底圖（白天／黃昏／夜晚）；`skilltree.jpg` 技能樹頁首圖、`books/*.webp` 七本技能書封面（日月地水火風光）| — |
| `audio/` | 背景音樂：主畫面（心晨曦／心孕育／心劃空）、3D 學院 `bgm_3d_*`（白天心內蘊；黃昏、夜晚心契機）；播放邏輯在 `index.html` 的 `BGM_SRC` | — |
| `plants/`、`figs/` | 植物圖鑑、套裝公仔圖 | — |
| `src/ui/` | **UI 殼層（LoL 風格 HUD，開發中）**：`uiStateConfig.js` 介面狀態＋Mock、`useLoLInput.js` 指令層、`GameHUD.js/.css` HUD、`uiAdaptation.js/.css` 觸控／桌機版面切換與安全邊距、`multiplayerHUD.js/.css` 隊友／信號／聊天、`PartyBar.js` 同行夥伴頭像列、`ChatBox.js` 聊天框、`sessionTypes.js` 多人資料格式（`mockMultiplayer.js` 假隊友）；`gameBridge.js/.css` 接到練習場與 3D 學院（電腦版，`character/lab.html`、`world/index.html` 載入）| `src/ui/hud-demo.html`（單機測試頁） |
| `src/ui/worldChat.js/.css` | 3D 學院的聊天列（接 `chat/` 的主畫面聊天，自己不連雲端） | `world/index.html` |
| `src/ui/partyHUD.js/.css` | 3D 學院左上「自己＋隊友血條」、頭頂名牌（練習場只用左上的自己）（多人連線的前置）；`window.__mfParty.setRemotes(list)`；網址加 `?mptest=1` 出現試看用假玩家 | `gameBridge.js` 之前載入，只有 `world/index.html` 使用 |
| `src/ui/fieldHUD.css/.js` | 3D 學院、練習場的畫面排版（右上地圖與圖示列、裝置倍率 `--fu`、提示位置）；`.js` 只在 3D 學院（小地圖地名、選單的慶祝） | 樣式最後載入；右下技能鈕位置在 `gameBridge.css` |
| `src/ui/worldMap.js/.css` | 3D 學院的小地圖、大地圖、探索進度；10 個區域定義在 `AREAS` | `world/map/academy-map.js` 之後載入；探索紀錄 `p.wmap`（主畫面 `window.__mfMap`） |
| `world/map/`、`tools/map/` | 空照圖與走得到的範圍／重拍工具（`capture.py`、`bake.py`） | 地圖外觀大改後重拍 |
| `src/ui/gameBag.js/.css` | 3D 學院右上「🎒 背包」（I 鍵）、回復藥水、3D 學院每日 6 個發光寶物撿取（`mf-bag-pick-v1`） | `gameBridge.js` 之後載入 |
| `src/ui/potion.js/.css` | 回復藥水鈕（目前只有練習場，用免費的練習藥水；之後 3D 學院改用背包） | `character/lab.html` |
| `src/ui/iosBand.js` | iPhone 主畫面 App 橫放時上方多一條空白的偵測與重算 | `index.html` |
| `tools/` | `stamp-version.py`（同時更新 `index.html` 版本號與 `version.json`）、`coin-source.html`（智慧幣圖示原檔） | — |

## 三、技術架構摘要（詳見 ARCHITECTURE.md）

- **主程式**：`index.html` 單頁；各遊戲以 **iframe** 全螢幕開啟，關閉時 iframe 換成 `about:blank` 釋放 WebGL。
- **3D**：three.js r128（cdnjs）＋ GLTFLoader（jsdelivr）；主畫面另有自寫 WebGL 著色器（輕量版 `LITE_F`）。
- **角色**：`window.MFChar`（Mixamo 52 骨命名），所有遊戲共用同一套操作（左手搖桿、右手技能）。
- **資料**：裝置端 `localStorage`（`mf-` 開頭會同步雲端），雲端 Supabase。
- **部署**：push 到 `main` 即上線；改版後執行 `python3 tools/stamp-version.py` 讓玩家自動更新。

## 四、常用測試網址

| 網址參數 | 作用 |
|---|---|
| `?x=nointro,nopet,nomusic,no3d,notod,still,smalltex` | 主畫面測試開關（可組合） |
| `?test=main｜lite｜pet｜intro｜video` | 只開一種 3D |
| `?safe=0`／`?safe=1` | 解除／強制安全模式 |
| `world/?perf=1&q=low｜mid｜high｜ultra&sh=N&idx=0` | 3D 學院效能面板與實驗開關（面板「分區成本」按鈕＝逐區三角面盤點，電腦用） |
| `world/?demo=1&vd=0.5&ish=0` | 植栽登記工具測試：`vd` 強制全部登記植栽密度、`ish=0` 全部不投射陰影；效能面板「植栽成本」複製報告 |
| `world/?demo=1`（`&stream=0` 關閉串流） | 串流載入示範模組（`world-stream.js`、`maps/demo-bridge-isle.js`）：靠近東邊約 700 m 外的示範橋島才載入 |

## 五、授權規則

第三方程式／素材僅限 MIT／BSD／Apache 2.0／CC0（可商用）；例外：Mixamo 動作（使用者已同意）。GPL／AGPL／NC／ND 或授權不明者須先取得使用者同意。

---

## 六、AI 開發工作規範

完整規範在根目錄 `CLAUDE.md`（Claude 開工時自動載入）。
