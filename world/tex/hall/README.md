# 世界樹 1F 室內貼圖（使用者提供的 2K 參考效果圖延伸）

| 檔案 | 來源與處理 |
|---|---|
| `main_slate_diff.jpg`、`main_slate_emit.jpg`、`main_slate_nor.jpg` | 主背牆藍光板岩：依參考效果圖（主背牆）的岩面與金脈風格，用程式生成（皺褶岩面、斷續金脈、右下藍色側光）；emit＝發光遮罩、nor＝法線 |
| `window_view.jpg` | 窗景：取自參考效果圖（景觀窗）的山水瀑布，去掉窗框後接成一張，放大 2 倍並銳化；遊戲裡左右鏡像延伸 |
| `cave_view.jpg` | 洞穴造景：取自參考效果圖（洞穴拱門）的藍光洞穴，拱形以外由程式遮掉 |
| `bark_ref.jpg` | 樹藤樹皮：取自參考效果圖（洞穴拱門）右側樹幹的一段金色樹皮（含點點燈），轉成橫向；遊戲裡鏡像重複 |
| `tree_logo.webp` | 世界樹標誌（金色生命樹，使用者 2026-12-25 提供）：透明底，裁邊縮成 640×640；全世界樹統一用這張（`hallKit.emblem`／`onLogo`） |
| `cave_deep.jpg` | 1F 藍光洞穴背景（程式繪製、沒有樹，1536×720；樹木由 world-hall-grove.js 做成立體）。`cave_view.jpg` 只剩舊大廳使用 |
| `marble_amber.jpg` | 3F 琥珀色大理石地坪（程式生成、可平鋪，1024×1024） |
| `marble_cream.jpg` | 4F 奶油色大理石地坪（程式生成、可平鋪，1024×1024） |
| `brand_scenes.jpg` | 6F 展示牆用的學院實景（從 3D 學院直接拍攝，1536×864）：全景、世界樹、五村、廣場、兩座橋；切法見 `world-board.js` 的 `SCN` |
| `brand_chars.jpg` | 6F 角色設定圖（本專案 boy／girl／earth_boy／earth_girl 模型的正、側、背面，部分轉成鉛筆稿，840×960） |
