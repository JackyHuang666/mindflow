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
| `character/js/` | 各模組原始碼（core、InputManager、MultiTouchManager、VirtualJoystick、MobileActionController、ControlSettings、SkillCaster、SkillKeyboard、CharacterController、CharacterStateMachine、CharacterAnimationManager、AnimationLibrary、MixamoClip、ClayCharacterFactory、GLBCharacterLoader、FaceDecal、Props、Cloak、CharacterSystem、lab） | — |
| `character/mindflow-character.js` | 上述模組的**合併版**（遊戲頁實際載入的檔案） | — |
| `character/models/` | Tripo 生成角色（`boy`／`girl`／`earth_boy`／`earth_girl` 的 `.gltf.json`＋臉部／斗篷資料）；`models.js` 為造型清單 | — |
| `character/anims/` | `library.js` 動作庫清單；`mixamo/` 82 個 Mixamo 動作 | — |
| `character/tools/` | Python 模型修補工具（`neckfix.py` 權重／貼圖補色、`face_export.py`、`fix_neck.py`、`gltfmesh.py`） | 離線使用 |
| `world/` | **3D 學院全景**（MFWorld，free-roam） | `world/index.html?map=academy-hub&char=…&embed=1&q=…`（`?perf=1` 效能面板） |
| `world/js/` | `world.js` 執行頁、`world-kit.js` 地圖工具、`world-props.js` 大型景物、`world-real.js` 寫實景物、`world-fx.js` 畫面效果、`world-tex.js` 程式貼圖、`world-skills.js` 導師技能、`world-perf.js` 效能統計、`maps/academy-hub.js` 地圖 | — |
| `world/tex/` | 貼圖；`cc0/` 為 Poly Haven CC0（見 `CREDITS.md`） | — |
| `maze/` | **迷宮尋寶・角色冒險**（養生村第 1 款，2.5D，36 關） | `maze/index.html`（選單）→ `maze/play.html` |
| `memory/` | **記憶星球**（養生村第 2 款，9 星球 × 5 關，單檔） | `memory/index.html` |
| `weather/` | **情緒氣象站**（養生村第 3 款，2.5D，27 關、3 座空中島） | `weather/index.html` → `weather/play.html` |
| `q11/` | 學習地圖 11Q 雷達圖與計分引擎（`node q11/test.js` 自動測試） | 由 `index.html` 載入 |
| `wardrobe/` | 我的穿搭（360° 試衣間、調色盤）；`img/` 時裝四視圖 | 由 `index.html` 載入 |
| `intro/` | 15 秒開場序章（`intro.js/.css`）；`src/` 為製作原始檔（不上線） | 由 `index.html` 載入 |
| `scenes/` | 主畫面與村莊底圖（白天／黃昏／夜晚） | — |
| `audio/` | 背景音樂（心晨曦／心孕育／心劃空） | — |
| `plants/`、`figs/` | 植物圖鑑、套裝公仔圖 | — |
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
| `world/?perf=1&q=low｜mid｜high｜ultra&sh=N&idx=0` | 3D 學院效能面板與實驗開關 |

## 五、授權規則

第三方程式／素材僅限 MIT／BSD／Apache 2.0／CC0（可商用）；例外：Mixamo 動作（使用者已同意）。GPL／AGPL／NC／ND 或授權不明者須先取得使用者同意。

---

## 六、身心智慧學院｜AI 開發工作規範

你是本專案的資深 Three.js 技術工程師。

### 一、TOKEN 節省原則
1. 開始工作前，先閱讀 PROJECT_MAP.md、ARCHITECTURE.md、BUG_LOG.md。
2. 只讀取本次任務直接相關的檔案，不得無目的掃描整個專案。
3. 不得重複檢查已經確認正常的項目。
4. 優先使用既有程式、模組及開源工具，不重複開發。
5. 能用簡單程式檢查完成的工作，不使用大量 AI 推理。
6. 不得在沒有新證據的情況下，重複相同除錯步驟。

### 二、除錯規則
1. 先取得錯誤訊息及重現步驟。
2. 建立可能原因清單，依證據排序。
3. 每個原因只執行一次有效檢查。
4. 記錄檢查結果、排除項目及剩餘問題。
5. 沒有新證據，不得重新檢查已排除的原因。
6. 若兩輪修復仍無法解決，停止修改，回報證據與下一步建議。

### 三、程式修改規則
1. 修改前先確認檔案位置及相依關係。
2. 僅修改必要檔案。
3. 不得擅自重構、刪除或覆蓋既有功能。
4. 修改前確認 Git 狀態，保留可回復版本。
5. 修改後執行相關測試及建置。
6. 若測試失敗，先分析原因，不得盲目反覆修改。

### 四、工作回報
每次任務結束只回報：修改檔案、修改內容、測試結果、尚未解決問題、是否影響其他功能、BUG_LOG.md 與 CHANGELOG.md 更新狀態。

### 五、停止條件
完成指定目標並通過相關測試後立即停止。禁止額外優化、延伸開發或重複驗證。

**最高原則：精準修改、最小讀取、一次解決、保留原有功能。**
