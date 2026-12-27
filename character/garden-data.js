/*!
 * MFGarden — 生活技能 2「種植」的資料與生長規則（2026-12-27，小示意：後山梯田 3 格）
 *   plants：植物的需求與照顧知識；goods：園藝用品；Sim：生長計算（純邏輯，可單獨測試：node character/garden-test.js）
 *   照顧知識依大學推廣單位資料整理（出處見專案文件「開發規劃（生活技能2 種植）」）；天數、用量是遊戲縮短版，卡片另列真實時間。
 * 數值：水分、養分都是 0～100；時間以「小時」計。
 */
(function (w) {
  "use strict";
  var NUT = { N: { name: "氮", role: "長葉子、長莖" }, P: { name: "磷", role: "長根、開花" }, K: { name: "鉀", role: "結果、強壯耐旱" }, M: { name: "鈣鎂鐵", role: "細胞壁與葉綠素" } };
  /* stages：每一階段需要幾小時（種籽從 0 開始，幼苗從第 2 階段開始；由 DAYS 依 diff 計算）；need：各階段養分的最低需求；eat：每小時消耗
   * wet：[缺水線, 太濕線]；dry：每小時少多少水分；site：在這塊地的適合度（光照、水分、溫度，1＝適合） */
  var plants = {
    snake: { name: "虎尾蘭", cat: "leaf", diff: 1, price: 80, scale: 1.15, n: 3, spread: 0.62, stage: ["種籽", "發芽", "幼苗", "成株", "茂盛"], wet: [12, 62], dry: 0.55,
      need: [{ N: 10 }, { N: 15 }, { N: 20, K: 10 }, { N: 20, K: 15 }, { N: 15 }], eat: { N: 0.35, P: 0.15, K: 0.25, M: 0.12 }, sun: "shade", goal: "長成", crop: { name: "虎尾蘭盆栽", ico: "🪴" },
      care: {"env": [["⛰️ 海拔", "熱帶低海拔植物，高山太冷。遊戲裡最適合溫室。"], ["🏠 室內外", "適合室內盆栽。戶外要遮陰、避開寒流。"], ["☀️ 光照", "明亮散射光最好，也耐陰。避免中午直曬。"], ["🕒 日照長短", "觀葉植物，對日照長短沒有特別要求。"], ["🌡️ 溫度", "18～27°C 最舒服，不要低於 13°C。"], ["🪨 土壤與濕度", "多肉用土，排水要好。一般室內濕度就夠。"]], "do": [["💧 澆水頻率", "土乾透再澆。生長季約 3～4 週一次，冬天更少。"], ["🧪 肥料", "通用肥，濃度減半。需要的肥很少。"], ["📅 施肥頻率", "春夏每月一次，冬天停肥。"], ["✂️ 修剪換盆", "爛掉的葉子從土面剪掉。幾年換一次盆就好。"], ["⏳ 成長時間", "葉插約 3 個月長根發新芽，長得慢。"], ["🪴 收成", "沒有果實可採；長滿後分株，變成新的一盆。"]], "more": [["🌱 繁殖", "分株最容易，也能葉插。"], ["🩺 看懂訊號", "葉子變軟、倒下，多半是水太多、根爛了。"], ["🐛 病蟲害", "很少。偶爾有介殼蟲、葉蟎，用園藝皂液處理。"], ["⚠️ 安全", "全株含皂素，貓狗和幼兒誤食會不舒服，放高處。"], ["🔎 小發現", "葉子厚，能存水，所以耐旱。"], ["🎮 遊戲差異", "真實世界很少從種籽種起，遊戲把時間縮短了。"]]} },
    sunflower: { name: "向日葵", cat: "flower", diff: 3, price: 300, scale: 1.55, n: 3, spread: 0.62, stage: ["種籽", "發芽", "幼苗", "花苞", "開花"], wet: [38, 88], dry: 1.6,
      need: [{ N: 15 }, { N: 25 }, { N: 40, P: 20 }, { P: 45, K: 35 }, { K: 20 }], eat: { N: 0.8, P: 0.7, K: 0.6, M: 0.2 }, sun: "full", maxN: 88, goal: "開花", crop: { name: "向日葵花束", ico: "🌻" },
      care: {"env": [["⛰️ 海拔", "平地到涼爽高地的夏天都能種。梯田下層較暖，最適合。"], ["🏠 室內外", "戶外最好。矮生種可以用大盆放陽台。"], ["☀️ 光照", "全日照，每天至少 6 小時直射。"], ["🕒 日照長短", "看品種：多數在短日照下較早開花，也有不受影響的。"], ["🌡️ 溫度", "土溫 16°C 以上再播種，喜歡溫暖。"], ["🪨 土壤與濕度", "不積水就好，pH 6.0～6.8。要通風，才不易長霉。"]], "do": [["💧 澆水頻率", "約每週一次澆透；開花前後 20 天不能忘。"], ["🧪 肥料", "先用均衡肥。氮太多會晚開花，開花前改重磷鉀。"], ["📅 施肥頻率", "種下時一半，生長中期再給另一半。"], ["✂️ 支撐", "高的品種要立支柱，花頭很重。"], ["⏳ 成長時間", "7～10 天發芽，70～120 天開花。"], ["🌻 收成", "花瓣剛展開的清晨剪花；要種籽就等花盤乾。"]], "more": [["🐝 授粉", "花盤吸引蜜蜂，由牠們幫忙結籽。"], ["🩺 看懂訊號", "老葉先黃＝缺氮；葉子發紫、長得慢＝缺磷。"], ["🐛 病蟲害", "留意蚜蟲與霜霉病，保持通風。"], ["🌱 繁殖", "直接播種，深約 2.5 公分。不喜歡移植。"], ["🔎 小發現", "一朵向日葵，其實是幾百朵小花組成的。"], ["🎮 遊戲差異", "真實要兩三個月，遊戲縮成幾天。開完花就結束。"]]} },
    strawberry: { name: "草莓", cat: "fruit", diff: 4, price: 300, scale: 1.25, n: 4, spread: 0.6, stage: ["種籽", "發芽", "幼苗", "開花", "結果"], wet: [42, 86], dry: 1.35, again: 3,
      need: [{ N: 15 }, { N: 20 }, { N: 35, P: 20 }, { P: 40, K: 35, M: 25 }, { K: 45, M: 25 }], eat: { N: 0.6, P: 0.55, K: 0.85, M: 0.45 }, sun: "full", goal: "結果", crop: { name: "草莓", ico: "🍓" },
      care: {"env": [["⛰️ 海拔", "喜歡冷涼。台灣平地種秋末到春天，夏天育苗多選 400 公尺以上。"], ["🏠 室內外", "戶外或通風溫室，也適合盆栽、高架。"], ["☀️ 光照", "全日照，每天 6～8 小時。"], ["🕒 日照長短", "圖鑑的「Albion」是日中性；一般品種要短日照才開花。"], ["🌡️ 溫度", "18～25°C 最好，超過 30°C 長不好。"], ["🪨 土壤與濕度", "微酸 pH 5.5～6.5、排水好。葉子保持乾爽。"]], "do": [["💧 澆水頻率", "每週約 2.5 公分水量，根淺，乾了就補。澆根部。"], ["🧪 肥料", "均衡肥打底；開花結果重磷、鉀，也要鈣。"], ["📅 施肥頻率", "日中性品種在結果期每週少量給一次。"], ["✂️ 修剪", "種下 4～6 週內先摘花；平時剪掉走莖，果實較多。"], ["⏳ 成長時間", "定植後約 10～14 週開始結果；開花到採收約 30 天。"], ["🍓 收成", "全紅才採，早上涼的時候採，1～3 天採一次。"]], "more": [["🐝 授粉", "蜜蜂幫忙授粉，果形才會飽滿。"], ["🩺 看懂訊號", "新葉捲曲＝缺鈣；老葉邊緣焦＝缺鉀。"], ["🐛 病蟲害", "葉蟎、灰黴病、炭疽病。通風、不淋葉子最重要。"], ["🌱 繁殖", "用走莖長出的小苗，種時芽心和土面齊平。"], ["🔎 小發現", "表面的「籽」才是果實，紅色是膨大的花托。"], ["🎮 遊戲差異", "真實多用幼苗種，遊戲也能從種籽開始。"]]} },
    monstera: { name: "龜背芋", cat: "leaf", diff: 2, price: 100, scale: 1.25, n: 2, spread: 0.95, stage: ["種籽", "發芽", "幼苗", "成株", "茂盛"], wet: [26, 74], dry: 1.0, hum: 1,
      need: [{ N: 10 }, { N: 18 }, { N: 32, K: 12 }, { N: 32, K: 18, M: 12 }, { N: 18 }], eat: { N: 0.6, P: 0.2, K: 0.4, M: 0.2 }, sun: "shade", goal: "長成", crop: { name: "龜背芋盆栽", ico: "🪴" },
      care: {"env": [["⛰️ 海拔", "中美洲熱帶雨林植物，怕冷。適合溫暖平地或溫室。"], ["🏠 室內外", "室內、溫室最好。戶外要有樹蔭或遮陰。"], ["☀️ 光照", "明亮散射光，不要直曬。太暗會徒長。"], ["🕒 日照長短", "觀葉植物，對日照長短沒有特別要求。"], ["🌡️ 溫度", "16～29°C，避開冷風。"], ["🪨 土壤與濕度", "排水好、有機質多，pH 6～8。濕度最好 50% 以上。"]], "do": [["💧 澆水頻率", "表土乾了 2～5 公分再澆透。太濕會爛根。"], ["🧪 肥料", "均衡的觀葉植物肥。"], ["📅 施肥頻率", "生長季每兩週一次，冬天每月一次。"], ["✂️ 支撐", "會攀爬，立一根水苔柱讓氣根抓住。"], ["⏳ 成長時間", "長得快，但葉子要長大、成熟才會開裂。"], ["🪴 收成", "觀葉用；剪下帶節的莖，就能種成新的一盆。"]], "more": [["🌱 繁殖", "用帶節的莖扦插，或高壓繁殖。"], ["🩺 看懂訊號", "莖拉長、葉子稀疏＝光線不夠。"], ["🐛 病蟲害", "介殼蟲、粉介殼蟲、葉蟎、薊馬。太濕會有蕈蚋。"], ["⚠️ 安全", "全株含草酸鈣，人和寵物都不能吃；修剪要戴手套。"], ["🔎 小發現", "葉子的洞，科學家推測能讓風穿過去。"], ["🎮 遊戲差異", "真實多用扦插，遊戲也能從種籽開始。"]]} },
    orbifolia: { name: "圓葉竹芋", cat: "leaf", diff: 4, price: 110, scale: 1.45, n: 3, spread: 0.7, stage: ["種籽", "發芽", "幼苗", "成株", "茂盛"], wet: [42, 84], dry: 1.15, hum: 2,
      need: [{ N: 10 }, { N: 18 }, { N: 28, K: 10 }, { N: 28, K: 14, M: 14 }, { N: 16 }], eat: { N: 0.5, P: 0.18, K: 0.32, M: 0.25 }, sun: "shade", goal: "長成", crop: { name: "圓葉竹芋盆栽", ico: "🪴" },
      care: {"env": [["⛰️ 海拔", "熱帶植物，怕冷。適合溫暖平地或溫室。"], ["🏠 室內外", "室內、溫室。浴室這種潮濕的地方也適合。"], ["☀️ 光照", "明亮但不直曬。溫室栽培常遮掉八成以上的光。"], ["🕒 日照長短", "觀葉植物，對日照長短沒有特別要求。"], ["🌡️ 溫度", "室內 16～21°C 就能養，低於 13°C 會凍傷。"], ["🪨 土壤與濕度", "保濕又排水，pH 約 6。喜歡潮濕的空氣。"]], "do": [["💧 澆水頻率", "春夏保持微濕；秋冬等表土乾再澆，但不能全乾。"], ["🧪 肥料", "均衡的觀葉植物液肥。"], ["📅 施肥頻率", "4～9 月每月一次，秋冬不施肥。"], ["✂️ 換盆", "長滿盆再換，約幾年一次，春夏進行。"], ["⏳ 成長時間", "葉叢慢慢變大，要好幾年才需要換盆。"], ["🪴 收成", "觀葉用；長滿後分株，變成新的一盆。"]], "more": [["🌱 繁殖", "春天分株，每一份要留幾片葉子。"], ["🩺 看懂訊號", "葉尖、葉緣焦褐，多半是空氣太乾。"], ["🐛 病蟲害", "葉蟎、粉介殼蟲、介殼蟲、蕈蚋。"], ["💧 水質", "雨水最好。自來水含氟，葉緣可能出現枯斑。"], ["🔎 小發現", "很多竹芋晚上會把葉子合起來，像在祈禱。"], ["🎮 遊戲差異", "真實多用分株或組織培養苗，遊戲可以從種籽開始。"]]} },
    burro: { name: "玉綴", cat: "leaf", diff: 2, price: 100, scale: 1.3, n: 3, spread: 0.62, stage: ["種籽", "發芽", "幼苗", "成株", "茂盛"], wet: [10, 56], dry: 0.5, hum: -1,
      need: [{ N: 8 }, { N: 12 }, { N: 18, K: 10 }, { N: 18, K: 14 }, { N: 12 }], eat: { N: 0.25, P: 0.12, K: 0.22, M: 0.1 }, sun: "bright", goal: "長成", crop: { name: "玉綴盆栽", ico: "🪴" },
      care: {"env": [["⛰️ 海拔", "原產墨西哥南部與宏都拉斯，怕霜凍。適合溫暖的地方。"], ["🏠 室內外", "室內亮處，或淋不到雨的陽台。吊盆最好看。"], ["☀️ 光照", "明亮到全日照都可以。太暗時莖會拉長、葉子變疏。"], ["🕒 日照長短", "重點是光線夠亮，日照長短沒有特別要求。"], ["🌡️ 溫度", "夜間低於 4°C 就要搬進室內。"], ["🪨 土壤與濕度", "多肉用土加珍珠石，排水要快。不喜歡悶濕。"]], "do": [["💧 澆水頻率", "土快乾了再澆。在室內有時一個月一次就夠。"], ["🧪 肥料", "稀釋的液肥，需要很少。"], ["📅 施肥頻率", "生長季施一兩次就好。"], ["✂️ 換盆", "喜歡擠一點。長滿盆才在春天換，換完一週再澆水。"], ["⏳ 成長時間", "扦插要幾個月才長好根。莖最長約 120 公分。"], ["🪴 收成", "觀葉用；剪一段莖就能種成新的一盆。"]], "more": [["🌱 繁殖", "莖插最快，掉下來的葉子也能長出小苗。"], ["🩺 看懂訊號", "葉子變軟、枯萎，多半是水太多。"], ["🐛 病蟲害", "很少，偶爾有粉介殼蟲。"], ["✋ 小心搬動", "葉子一碰就掉，放在不會撞到的地方。"], ["🔎 小發現", "室內很少開花。開花時是粉紅到紅色的小星星。"], ["🎮 遊戲差異", "真實多用扦插，遊戲也能從種籽開始。"]]} },
    phalaenopsis: { name: "蝴蝶蘭", cat: "flower", kind: "epi", diff: 4, price: 400, scale: 1.15, n: 2, spread: 0.72, stage: ["種籽", "發芽", "幼苗", "花梗", "開花"], wet: [36, 80], dry: 1.0, hum: 1,
      need: [{ N: 10 }, { N: 18 }, { N: 32, K: 14 }, { N: 22, P: 36, K: 22 }, { K: 20 }], eat: { N: 0.5, P: 0.45, K: 0.4, M: 0.15 }, sun: "shade", goal: "開花", crop: { name: "蝴蝶蘭", ico: "🌸" },
      care: {"env": [["⛰️ 海拔", "熱帶附生蘭，怕冷。適合平地遮陰處或溫室。"], ["🏠 室內外", "室內東向窗邊很好，不要直曬。"], ["☀️ 光照", "明亮散射光。葉子變得很深綠，表示光線太少。"], ["🕒 日照長短", "開花的關鍵是秋天較涼的夜晚，不是日照長短。"], ["🌡️ 溫度", "夜間 18°C 以上，白天再高 5～8°C。"], ["🪨 介質與濕度", "不用泥土，用樹皮或水苔。濕度 40～60%。"]], "do": [["💧 澆水頻率", "約每週一次，介質快乾時澆透。葉心不要積水。"], ["🧪 肥料", "蘭花專用的水溶性肥。"], ["📅 施肥頻率", "生長期每月一次，或每週給很稀的肥。"], ["✂️ 換盆", "樹皮大約兩年就會腐爛，要換新的。"], ["⏳ 成長時間", "從小苗到開花，可能要五年。"], ["🌸 收成", "花能維持數個月。花謝後少澆一點水。"]], "more": [["🌙 催花", "秋天連續幾週夜溫約 13°C，會長出花梗。"], ["🩺 看懂訊號", "一直不開花，常是光或肥料不夠。"], ["🐛 病蟲害", "粉介殼蟲、葉蟎、介殼蟲、薊馬。"], ["🌳 原生環境", "野外長在樹幹上，用氣根抓住樹皮。"], ["🔎 小發現", "它沒有儲水的假球莖，所以不能完全乾掉。"], ["🎮 遊戲差異", "真實多買開花株，遊戲可以從種籽開始。"]]} },
    tillandsia: { name: "空氣鳳梨", cat: "leaf", kind: "epi", diff: 3, price: 280, scale: 1.2, n: 3, spread: 0.55, stage: ["種籽", "發芽", "幼苗", "成株", "茂盛"], wet: [30, 74], dry: 1.3, hum: 1,
      need: [{ N: 6 }, { N: 10 }, { N: 18, K: 10 }, { N: 20, K: 16 }, { N: 10 }], eat: { N: 0.28, P: 0.12, K: 0.24, M: 0.1 }, sun: "shade", goal: "長成", crop: { name: "空氣鳳梨", ico: "🌿" },
      care: {"env": [["⛰️ 海拔", "原產美洲，約 660 種，從雨林到乾燥岩壁都有。"], ["🏠 室內外", "室內亮處，或戶外的樹蔭下。"], ["☀️ 光照", "明亮散射光，直曬會灼傷。"], ["🕒 日照長短", "沒有特別要求。想看它開花，光線要足夠。"], ["🌡️ 溫度", "夜間 13°C 以上，白天 18～32°C。"], ["🪨 介質與濕度", "不用土。要通風，避開冷氣與暖氣出風口。"]], "do": [["💧 澆水頻率", "每週泡水 20 分鐘到 1 小時，再倒過來瀝乾。"], ["🧪 肥料", "鳳梨科或蘭花用肥，稀釋到四分之一。"], ["📅 施肥頻率", "每月一次，加在泡的水裡。"], ["🪵 固定", "吊掛或放在木頭上，葉心朝下才不積水。"], ["⏳ 成長時間", "長得慢，可能好幾年才開花。"], ["🌿 收成", "小株長到母株三分之一大，就能分開種。"]], "more": [["🌱 繁殖", "開花後，基部會長出小株。"], ["🩺 看懂訊號", "葉緣往內捲，表示太乾了。"], ["🐛 病蟲害", "偶爾有介殼蟲。積水太久會腐爛。"], ["🌺 開花", "每一株一生只開一次花。"], ["🔎 小發現", "它靠葉子上的鱗片吸收水分和養分。"], ["🎮 遊戲差異", "真實多用小株分株，遊戲可以從種籽開始。"]]} },
    fiddle: { name: "琴葉榕", cat: "leaf", diff: 4, price: 120, scale: 1.5, n: 1, spread: 0.9, stage: ["種籽", "發芽", "幼苗", "成株", "茂盛"], wet: [34, 72], dry: 1.0, hum: 1,
      need: [{ N: 10 }, { N: 20 }, { N: 34, K: 16 }, { N: 36, K: 20, M: 18 }, { N: 20 }], eat: { N: 0.62, P: 0.2, K: 0.4, M: 0.3 }, sun: "shade", goal: "長成", crop: { name: "琴葉榕盆栽", ico: "🪴" },
      care: {"env": [["⛰️ 海拔", "原產西非熱帶，怕冷。適合溫暖平地或溫室。"], ["🏠 室內外", "放在室內最亮的房間。"], ["☀️ 光照", "很亮但不直曬，窗邊加一層薄紗簾最好。"], ["🕒 日照長短", "觀葉植物，對日照長短沒有特別要求。"], ["🌡️ 溫度", "18～24°C，溫度要穩定，避開冷風。"], ["🪨 土壤與濕度", "一般盆土加珍珠石。濕度 40% 以上。"]], "do": [["💧 澆水頻率", "表土乾 5 公分再澆透，水盤的水要倒掉。冬天少澆。"], ["🧪 肥料", "均衡肥，濃度減半。"], ["📅 施肥頻率", "春夏每兩週一次，秋冬停肥。"], ["✂️ 修剪換盆", "春天修剪。根長滿盆，才換大一號的盆。"], ["⏳ 成長時間", "可以在同一個盆裡住好幾年。"], ["🪴 收成", "觀葉用；長高後就是客廳的大型盆栽。"]], "more": [["🔄 小技巧", "每次澆水轉四分之一圈，才不會長歪。"], ["🩺 看懂訊號", "突然掉葉＝換位置、吹冷風或澆水不規律。"], ["🐛 病蟲害", "常擦掉葉面灰塵，可以減少葉蟎。"], ["⚠️ 安全", "對人和寵物有毒，放在碰不到的地方。"], ["🔎 小發現", "葉子的形狀像小提琴，名字就是這樣來的。"], ["🎮 遊戲差異", "真實要養好幾年，遊戲縮成幾天。"]]} },
    schefflera: { name: "斑葉鵝掌藤", cat: "leaf", diff: 1, price: 90, scale: 1.45, n: 1, spread: 0.9, stage: ["種籽", "發芽", "幼苗", "成株", "茂盛"], wet: [26, 76], dry: 0.9, hum: 1,
      need: [{ N: 10 }, { N: 16 }, { N: 26, K: 12 }, { N: 26, K: 14 }, { N: 15 }], eat: { N: 0.45, P: 0.18, K: 0.3, M: 0.12 }, sun: "shade", goal: "長成", crop: { name: "鵝掌藤盆栽", ico: "🪴" },
      care: {"env": [["⛰️ 海拔", "原產台灣與海南島。低於 10°C 葉子會受傷。"], ["🏠 室內外", "室內盆栽；溫暖的地方也能種成綠籬。"], ["☀️ 光照", "中等到明亮。太暗會發黃、莖變細弱。"], ["🕒 日照長短", "觀葉植物，對日照長短沒有特別要求。"], ["🌡️ 溫度", "白天 18～24°C，夜間 16°C 以上。"], ["🪨 土壤與濕度", "一般盆土就好，排水要快。空氣太乾會掉葉。"]], "do": [["💧 澆水頻率", "土面乾約 1 公分再澆透，水盤不要積水。"], ["🧪 肥料", "均衡的觀葉植物肥。"], ["📅 施肥頻率", "生長季每月一次，光線暗就少給一點。"], ["✂️ 修剪", "在葉子上方剪斷，可以維持矮壯。"], ["⏳ 成長時間", "室內能長到超過 2 公尺。"], ["🪴 收成", "觀葉用；剪下的枝條可以扦插。"]], "more": [["🌱 繁殖", "播種、扦插、高壓都可以。"], ["🩺 看懂訊號", "掉葉＝水太多、空氣太乾或受寒。"], ["🐛 病蟲害", "粉介殼蟲、介殼蟲、葉蟎。"], ["⚠️ 安全", "對貓和狗有毒，不要讓牠們啃。"], ["🔎 小發現", "小葉排成一圈，像撐開的小雨傘。"], ["🎮 遊戲差異", "真實多用扦插，遊戲也能從種籽開始。"]]} },
    mango: { name: "芒果", cat: "fruit", kind: "tree", diff: 4, price: 320, scale: 0.72, n: 1, spread: 1, stage: ["種籽", "發芽", "幼苗", "開花", "結果"], wet: [26, 76], dry: 1.1, again: 3,
      need: [{ N: 14 }, { N: 22 }, { N: 38, P: 18 }, { P: 36, K: 36 }, { K: 46, M: 26 }], eat: { N: 0.6, P: 0.4, K: 0.75, M: 0.35 }, sun: "full", goal: "結果", crop: { name: "芒果", ico: "🥭" },
      care: {"env": [["⛰️ 海拔", "熱帶與亞熱帶的低地果樹，高山太冷。"], ["🏠 室內外", "戶外為主。溫室要有很高的圓頂。"], ["☀️ 光照", "全日照，結果才會好。"], ["🕒 季節", "開花前後天氣乾燥最好，下雨容易生病。"], ["🌡️ 溫度", "花遇到 4°C 以下會受傷，幼樹零下就可能凍死。"], ["🪨 土壤與濕度", "排水要好。砂質、石灰質土都能長。"]], "do": [["💧 澆水頻率", "新種的樹前兩個月每週 1～2 次；大樹久旱才澆。"], ["🧪 肥料", "小樹均衡肥；大樹減少氮、增加鉀。"], ["📅 施肥頻率", "第一年每 2～3 個月，之後一年 2～3 次。"], ["✂️ 修剪", "採收後修剪，讓樹保持矮一點。"], ["⏳ 成長時間", "嫁接苗 3～5 年結果。開花到成熟 100～150 天。"], ["🥭 收成", "果肩飽滿、顏色微變就能採，室溫放 3～8 天熟成。"]], "more": [["🪰 授粉", "主要靠薊馬和蠅類幫忙。"], ["🩺 看懂訊號", "種子旁的果肉由白轉黃，就是成熟了。"], ["🐛 病蟲害", "炭疽病和白粉病最常見。"], ["⚠️ 安全", "有人對樹液、花粉或果實過敏。"], ["🔎 小發現", "一串花可以有 550～4000 朵，大多是雄花。"], ["🎮 遊戲差異", "真實要等好幾年，遊戲幾天就結果，而且能一直收成。"]]} },
    coconut: { name: "椰子", cat: "fruit", kind: "tree", diff: 3, price: 200, scale: 0.66, n: 1, spread: 1, stage: ["種籽", "發芽", "幼苗", "開花", "結果"], wet: [32, 86], dry: 1.2, again: 3,
      need: [{ N: 10 }, { N: 18 }, { N: 30, K: 24 }, { P: 20, K: 40, M: 22 }, { K: 48, M: 24 }], eat: { N: 0.5, P: 0.2, K: 0.85, M: 0.4 }, sun: "full", goal: "結果", crop: { name: "椰子", ico: "🥥" },
      care: {"env": [["⛰️ 海拔", "熱帶海邊的低地植物，高山太冷。"], ["🏠 室內外", "戶外為主。溫室要有很高的圓頂。"], ["☀️ 光照", "全日照。"], ["🕒 季節", "長成後全年都能結果，沒有固定季節。"], ["🌡️ 溫度", "平均 22°C 以上。低於 0°C 可能凍死。"], ["🪨 土壤與濕度", "pH 5～8，排水要好。也耐鹽。"]], "do": [["💧 澆水頻率", "每週約 2.5 公分水量，種下第一年最重要。"], ["🧪 肥料", "棕櫚專用肥：鉀最多，還要有鎂。"], ["📅 施肥頻率", "每 2～3 個月一次。"], ["✂️ 修剪", "老葉變黃先別急著剪，樹會回收裡面的鉀。"], ["⏳ 成長時間", "發芽後 6～10 年開始結果。"], ["🥥 收成", "喝椰子水約 7 個月採；完全成熟約 12 個月。"]], "more": [["🌱 繁殖", "把帶外殼的椰子側放、埋一半，要好幾個月發芽。"], ["🩺 看懂訊號", "老葉出現黃橙色斑點＝缺鉀，最常見。"], ["🐛 病蟲害", "介殼蟲、椰子蟎；致死性黃化病最嚴重。"], ["🌴 保護樹幹", "樹幹受傷會感染，不要穿釘鞋爬樹。"], ["🔎 小發現", "鹽霧、含鹽的土都受得了，所以能長在海邊。"], ["🎮 遊戲差異", "真實要等 6～10 年，遊戲幾天就結果。"]]} },
    hydrangea: { name: "繡球花", cat: "flower", diff: 3, price: 220, scale: 1.7, n: 3, spread: 0.72, cool: 1, stage: ["種籽", "發芽", "幼苗", "花苞", "開花"], wet: [40, 88], dry: 1.45,
      need: [{ N: 12 }, { N: 20 }, { N: 32, P: 16 }, { P: 36, K: 26 }, { K: 20 }], eat: { N: 0.6, P: 0.5, K: 0.45, M: 0.2 }, sun: "shade", goal: "開花", crop: { name: "繡球花束", ico: "💠" },
      care: {"env": [["⛰️ 海拔", "溫和的平地到丘陵。冬天太冷，花芽會凍傷。"], ["🏠 室內外", "戶外樹蔭下最好，也能種大盆。"], ["☀️ 光照", "早上有陽光、下午有遮陰最理想。"], ["🕒 季節", "夏天開花，花芽在前一年就長好了。"], ["🌡️ 溫度", "喜歡溫和，避開又熱又乾的地方。"], ["🪨 土壤與濕度", "濕潤又排水，要多加有機質。"]], "do": [["💧 澆水頻率", "每週澆透一次；天熱乾燥時要更多次。"], ["🧪 肥料", "均衡肥。磷太多，不容易開藍花。"], ["📅 施肥頻率", "3 月、5 月、7 月各少量一次。"], ["✂️ 修剪", "花謝後就剪。太晚剪，會剪掉明年的花芽。"], ["⏳ 成長時間", "從小苗到開滿花，通常要幾年。"], ["💠 收成", "花球長開後，可以剪下插瓶或做乾燥花。"]], "more": [["🌱 繁殖", "把枝條壓進土裡生根，或用扦插。"], ["🩺 看懂訊號", "中午葉子垂下、傍晚恢復，多半是太熱。"], ["🐛 病蟲害", "蚜蟲、葉斑病、白粉病。"], ["⚠️ 安全", "有毒，不能吃。貓狗也要避開。"], ["🔎 小發現", "酸性土加上鋁，花會變藍；偏鹼的土開粉紅花。"], ["🎮 遊戲差異", "真實多用扦插苗，遊戲從種籽開始，幾天就開花。"]]} },
    lilyvalley: { name: "鈴蘭", cat: "flower", diff: 3, price: 320, scale: 1.5, n: 5, spread: 0.42, cool: 1, stage: ["種籽", "發芽", "幼苗", "花苞", "開花"], wet: [38, 86], dry: 1.2,
      need: [{ N: 10 }, { N: 16 }, { N: 26, P: 14 }, { P: 32, K: 20 }, { K: 16 }], eat: { N: 0.45, P: 0.42, K: 0.35, M: 0.15 }, sun: "shade", goal: "開花", crop: { name: "鈴蘭花束", ico: "🤍" },
      care: {"env": [["⛰️ 海拔", "北方溫帶森林的植物，喜歡涼爽。"], ["🏠 室內外", "戶外樹蔭下，當地被植物。"], ["☀️ 光照", "半日陰到全陰，很適合種在樹下。"], ["🕒 季節", "春天開花，冬天地上的葉子會枯掉休眠。"], ["🌡️ 溫度", "非常耐寒，怕又熱又乾。"], ["🪨 土壤與濕度", "肥沃、濕潤、腐葉多的土。"]], "do": [["💧 澆水頻率", "土要保持微濕，乾了就補。"], ["🧪 肥料", "腐葉土最好，不需要很多肥。"], ["📅 施肥頻率", "秋天在土面鋪一層腐葉土。"], ["✂️ 分株", "長太擠時，秋天挖起來分株。"], ["⏳ 成長時間", "約 2～5 年才會長到最大。"], ["🤍 收成", "花串開一半時剪下，香味最好。"]], "more": [["🌱 繁殖", "靠地下莖往外長，也可以分株。"], ["🩺 看懂訊號", "葉緣焦褐，多半是太曬或太乾。"], ["🐛 病蟲害", "問題不多，太濕悶時葉子會長斑。"], ["⚠️ 安全", "全株有毒，會影響心臟。不能吃，摸完要洗手。"], ["🔎 小發現", "在合適的地方會長得太快，擠掉別的植物。"], ["🎮 遊戲差異", "真實多買帶芽的根來種，遊戲用種籽開始。"]]} },
    foxglove: { name: "毛地黃", cat: "flower", diff: 3, price: 180, scale: 1.45, n: 4, spread: 0.52, cool: 1, stage: ["種籽", "發芽", "蓮座葉", "抽花穗", "開花"], wet: [34, 80], dry: 1.15,
      need: [{ N: 10 }, { N: 18 }, { N: 28, P: 16 }, { P: 36, K: 24 }, { K: 18 }], eat: { N: 0.5, P: 0.5, K: 0.4, M: 0.15 }, sun: "shade", goal: "開花", crop: { name: "毛地黃花穗", ico: "🌷" },
      care: {"env": [["⛰️ 海拔", "涼爽的丘陵與林地。高溫時容易垂軟。"], ["🏠 室內外", "戶外，林邊或花圃後排。"], ["☀️ 光照", "樹蔭間的散射光；下午要有遮陰。"], ["🕒 季節", "春末到夏天開花。"], ["🌡️ 溫度", "喜歡涼爽，耐寒。"], ["🪨 土壤與濕度", "鬆軟、有機質多，不要太乾或太濕。"]], "do": [["💧 澆水頻率", "保持微濕，但不能積水。"], ["🧪 肥料", "有機質就夠；需要時給一點均衡肥。"], ["📅 施肥頻率", "春天一次就好。"], ["✂️ 支撐修剪", "高的品種要立支柱；花謝後剪掉花穗。"], ["⏳ 成長時間", "第一年只長葉子，第二年才開花。"], ["🌷 收成", "花由下往上開。一定要戴手套剪。"]], "more": [["🌱 播種", "種籽發芽需要光，撒在土面就好，不要蓋土。"], ["🩺 看懂訊號", "只有一圈葉子不是生病，是第一年的樣子。"], ["🐛 病蟲害", "問題少，偶爾有蚜蟲和白粉病。"], ["⚠️ 安全", "全株劇毒，不能吃。碰過要洗手。"], ["🔎 小發現", "花裡的斑點像路標，帶熊蜂爬進去找花蜜。"], ["🎮 遊戲差異", "真實要兩年才開花，遊戲幾天就看得到。"]]} },
    navel: { name: "臍橙", cat: "fruit", kind: "tree", diff: 3, price: 90, scale: 0.72, n: 1, spread: 1, stage: ["種籽", "發芽", "幼苗", "開花", "結果"], wet: [30, 76], dry: 1.05, again: 3,
      need: [{ N: 14 }, { N: 24 }, { N: 40, P: 14 }, { N: 34, P: 28, K: 26 }, { N: 26, K: 38, M: 22 }], eat: { N: 0.75, P: 0.3, K: 0.55, M: 0.3 }, sun: "full", goal: "結果", crop: { name: "臍橙", ico: "🍊" },
      care: {"env": [["⛰️ 海拔", "溫暖的平地與淺山，怕霜凍。"], ["🏠 室內外", "戶外；冷的地方種大盆，冬天搬進室內。"], ["☀️ 光照", "全日照，並避開強風。"], ["🕒 季節", "春天開花，冬天到隔年春天採收。"], ["🌡️ 溫度", "21～32°C 長得最好，低於 −4°C 樹會受傷。"], ["🪨 土壤與濕度", "排水要好，微酸到中性，pH 6～7。"]], "do": [["💧 澆水頻率", "小樹根團要保持濕潤；大樹夏天 7～10 天一次。"], ["🧪 肥料", "最需要氮，也要補鋅、鐵等微量元素。"], ["📅 施肥頻率", "開花前一次，5 月再一次；入秋就停。"], ["✂️ 修剪", "不太需要修，剪掉枯枝就好。"], ["⏳ 成長時間", "嫁接苗要種幾年才會穩定結果。"], ["🍊 收成", "用剪刀剪下。摘下後不會再變甜。"]], "more": [["🪰 授粉", "不用授粉也能結果，所以沒有籽。"], ["🩺 看懂訊號", "皮變橙色是因為天冷，不代表已經甜了。"], ["🐛 病蟲害", "潛葉蛾、介殼蟲、蚜蟲、黃龍病。"], ["⚠️ 安全", "果肉可以吃。有些枝條有刺，採收小心。"], ["🔎 小發現", "「肚臍」是長在大果實裡的小果實。"], ["🎮 遊戲差異", "臍橙沒有籽，真實都靠嫁接；遊戲用種籽代表樹苗。"]]} },
    fuyu: { name: "甜柿", cat: "fruit", kind: "tree", diff: 4, price: 300, scale: 0.72, n: 1, spread: 1, cool: 1, stage: ["種籽", "發芽", "幼苗", "開花", "結果"], wet: [28, 76], dry: 1.05, again: 3, maxN: 86,
      need: [{ N: 12 }, { N: 18 }, { N: 28, P: 16 }, { P: 32, K: 30 }, { K: 42, M: 24 }], eat: { N: 0.45, P: 0.35, K: 0.7, M: 0.3 }, sun: "full", goal: "結果", crop: { name: "甜柿", ico: "🟠" },
      care: {"env": [["⛰️ 海拔", "冬天溫和、夏天涼爽的山區。台灣多種在中部山區。"], ["🏠 室內外", "戶外，樹形開展，要留空間。"], ["☀️ 光照", "全日照，果實才會大又甜。"], ["🕒 季節", "秋天採收，冬天落葉休眠。"], ["🌡️ 溫度", "冬天只要約 100 小時的低溫。怕晚霜。"], ["🪨 土壤與濕度", "排水好，pH 5～6.5。"]], "do": [["💧 澆水頻率", "耐短期乾旱；規律澆透，果實較大。"], ["🧪 肥料", "肥料少一點。氮太多會落果。"], ["📅 施肥頻率", "冬末早春一次；葉色深綠就不用。"], ["✂️ 修剪疏果", "留強壯的骨架，果太多要疏掉，免得壓斷枝。"], ["⏳ 成長時間", "嫁接苗約 2～4 年開始結果。"], ["🟠 收成", "整顆轉成橙紅色，連著蒂頭一起剪下。"]], "more": [["🪰 授粉", "不授粉也能結果，但無籽果比較容易掉。"], ["🩺 看懂訊號", "小果掉落很常見，太熱、太乾、太濕都會。"], ["🐛 病蟲害", "問題很少，偶爾有葉斑病。"], ["⚠️ 安全", "果肉可以吃。空腹別一次吃太多。"], ["🔎 小發現", "甜柿硬硬的就能吃；澀柿要放軟才不澀。"], ["🎮 遊戲差異", "真實要等好幾年，遊戲幾天就結果，能一直收成。"]]} },
    concord: { name: "康科德葡萄", cat: "fruit", kind: "vine", diff: 4, price: 100, scale: 1, n: 1, spread: 1, cool: 1, stage: ["種籽", "發芽", "上架", "開花", "結果"], wet: [28, 74], dry: 1.05, again: 3, maxN: 88,
      need: [{ N: 12 }, { N: 20 }, { N: 32, P: 16 }, { P: 34, K: 34 }, { K: 48, M: 24 }], eat: { N: 0.5, P: 0.38, K: 0.85, M: 0.32 }, sun: "full", goal: "結果", crop: { name: "康科德葡萄", ico: "🍇" },
      care: {"env": [["⛰️ 海拔", "溫帶的平地到丘陵，很耐寒。"], ["🏠 室內外", "戶外，一定要有棚架讓藤爬。"], ["☀️ 光照", "全日照，每天 7～8 小時，果實才會甜。"], ["🕒 季節", "無霜期要 155 天以上，秋天成熟。"], ["🌡️ 溫度", "冬天要休眠，夏天要夠溫暖。"], ["🪨 土壤與濕度", "排水要好，微酸，pH 5.5～6.5。"]], "do": [["💧 澆水頻率", "第一年要顧好水分，之後比較耐旱。"], ["🧪 肥料", "均衡肥，葡萄特別需要鉀。"], ["📅 施肥頻率", "每年一次，在春天發芽前約 30 天。"], ["✂️ 修剪", "冬末休眠時重剪，長枝條只留約 5 個芽。"], ["⏳ 成長時間", "第 3 年有一點果，第 4～5 年才豐收。"], ["🍇 收成", "先嚐一顆，夠甜再剪。摘下後不會再成熟。"]], "more": [["🪰 授粉", "自己就能授粉，種一株也會結果。"], ["🩺 看懂訊號", "葉子太密，果串曬不到，容易生病。"], ["🐛 病蟲害", "黑腐病、露菌病、白粉病。"], ["⚠️ 安全", "人可以吃；葡萄對狗有毒，不能餵。"], ["🔎 小發現", "很多葡萄口味的糖果，就是模仿它的香味。"], ["🎮 遊戲差異", "真實多用扦插苗，要等好幾年；遊戲能一直收成。"]]} }
  };
  /* 長成要幾天（使用者 2026-12-27：實際體驗約 3～10 天，依養護難度）：從種籽開始 4／5／6.5／8.5／10 天，從幼苗開始是它的 75%（3～7.5 天）；每天看一次就夠。
   * 四個階段（種籽→發芽→幼苗→成株或開花→長成）各佔 10%、15%、35%、40%；可以重複收成的（草莓、果樹）之後每 3 天收一次 */
  var DAYS = [null, 4, 5, 6.5, 8.5, 10], PART = [0.1, 0.15, 0.35, 0.4], AGAIN = 72;
  Object.keys(plants).forEach(function (id) { var P = plants[id]; P.stages = PART.map(function (k) { return DAYS[P.diff] * 24 * k; }); });
  /** 舊存檔（天數調整前種下的）換算成同樣的階段與完成比例 */
  var OLD = { snake: [10, 14, 24, 24], sunflower: [8, 16, 24, 24], strawberry: [10, 14, 24, 24], monstera: [10, 14, 24, 24], orbifolia: [10, 14, 24, 24] };
  function upgrade(s) { if (!s || s.v === 2) return s; var o = OLD[s.id], P = plants[s.id], g = s.g, i = 0, a = 0; s.v = 2; if (!o) return s; while (i < 4 && g >= a + o[i] - 1e-6) { a += o[i]; i++; } s.g = i > 3 ? total(P) : at(P, i) + (g - a) / o[i] * P.stages[i]; return s; }
  /* 種植的地方：air 空氣濕度（0 乾、1 普通、2 潮濕）、light（full 全日照、bright 明亮、dim 室內光、shade 散射光）、only 只能種這一類（epi 附生、tree 果樹、vine 攀藤）、drain 排水快、temp（cool 涼、mild 溫和、warm 暖）、out 戶外的樹蔭（沒有電，不能用補光燈）、dry 水分蒸發倍率
   * nursery 育苗台：發芽比較快，但只養到幼苗，之後要移植 */
  var envs = {
    terrace: { name: "後山梯田", ico: "⛰️", tip: "海拔較高、涼爽、日照強。", air: 0, light: "full", temp: "cool", dry: 1 },
    nursery: { name: "溫室・育苗台", ico: "🌱", tip: "溫暖，發芽快 1.5 倍。養到幼苗就要移植到別的格子。", air: 1, light: "dim", temp: "warm", dry: 1, fast: 1.5, nursery: true },
    rain: { name: "溫室・雨林濕地床", ico: "🌴", tip: "溫暖、潮濕、散射光。觀葉植物最喜歡這裡。", air: 2, light: "shade", temp: "warm", dry: 0.7 },
    dry: { name: "溫室・多肉砂床", ico: "🏜️", tip: "乾爽、明亮、排水快。多肉最喜歡這裡。", air: 0, light: "bright", temp: "warm", dry: 1, drain: true },
    wall: { name: "溫室・蘭花牆", ico: "🌺", tip: "用樹皮和水苔，不用泥土，只能種附生植物。", air: 2, light: "shade", temp: "warm", dry: 1, only: "epi" },
    pot: { name: "溫室・大花盆", ico: "🪴", tip: "明亮散射光、通風。適合大型觀葉植物。", air: 1, light: "bright", temp: "warm", dry: 1 },
    dome: { name: "溫室・圓頂樹穴", ico: "🌳", tip: "全日照、終年溫暖。只種熱帶果樹，長成後能一直收成。", air: 1, light: "full", temp: "warm", dry: 1, only: "tree" },
    grove: { name: "高台・林緣果園", ico: "🌲", tip: "日照充足、溫和、土層深。只種果樹，長成後能一直收成。", air: 0, light: "full", temp: "mild", dry: 1, only: "tree" },
    vine: { name: "高台・葡萄棚架", ico: "🍇", tip: "日照充足，有棚架可以爬。只種攀藤的果樹。", air: 0, light: "full", temp: "mild", dry: 1, only: "vine" },
    glade: { name: "高台・樹蔭花圃", ico: "🌳", tip: "大樹下的散射光，涼爽、濕潤。適合林地的花。", air: 1, light: "shade", temp: "mild", dry: 0.8, out: true }
  };
  /* 種植地點（2026-12-27 使用者：後山梯田海拔較高，植物適合種在哪裡要規劃）：188 種各有一個最適合的地點；terrace 下層較暖種夏季花、上層較涼種高冷果樹；green、warm 都在溫室殿，還沒建 */
  var sites = {
    terrace: { name: "後山梯田", ico: "⛰️", desc: "海拔較高、涼爽、日照強", list: "bonsai flytrap crocus sweetpea freesia gladiolus daffodil aster delphinium chrysanth sweetwilliam snapdragon rose lavender peony tulip dahlia iris poppy geranium lupin larkspur coreopsis gaillardia echinacea rudbeckia yarrow salvia penstemon agastache spanishlav scabiosa verbascum hollyhock eryngium knautia strawberry raspberry blueberry blackberry apple pear peach plum cherry apricot nectarine cranberry marigold gerbera sunflower zinnia petunia cosmos cleome gaura verbena" },
    forest: { name: "森林高台", ico: "🌲", desc: "溫和、半日照、土層深", list: "oxalis lilyvalley bleeding anemone clematis hydrangea lily fuchsia foxglove columbine campanula acanthus veronicastrum thalictrum monarda stachys sanguisorba persicaria cranesbill astrantia rustyfox navel lemon meiwa pomelo grapefruit clementine tangerine buntan kumquat loquat fig celeste pomegranate eversweet feijoa hachiya fuyu jujube mulberry concord redglobe kiwi goldkiwi" },
    green: { name: "溫室", ico: "🏡", desc: "溫暖、潮濕、散射光", list: "monstera fiddle orbifolia zz snake pilea pearls violet tillandsia xmascactus schefflera parlour maidenhair silverdragon whitestar hoyacompacta triostar clarinervium raven hearts rattlesnake moonvalley tineke micans ornata perle fittonia brasil kerrii maranta polly peperomia adansonii lithops hypoestes ctenanthe marble maculata zebrina asparagus scindapsus freddie obovata cylindrica nanouk crystalhope cebu drimiopsis rosso cuprea peru bambino ghost angelwing rabbitfoot burro phalaenopsis monsterafruit" },
    warm: { name: "溫室陽光圓頂", ico: "🌴", desc: "溫室殿中央，全日照、終年溫暖", list: "strelitzia dragonfruit starfruit guava coconut durian mangosteen lychee longan soursop breadfruit jackfruit cempedak santol blackplum tamarind mamey canistel blacksapote passionfruit mango date papaya watermelon cantaloupe honeydew lime avocado chayote" }
  }, SITE = {};
  Object.keys(sites).forEach(function (k) { sites[k].list.split(" ").forEach(function (id) { SITE[id] = k; }); });
  /* 園藝用品：add＝施肥增加的養分；place＝用在哪裡（terrace 梯田、green 溫室）；ready:false＝這次示意還不能用，先列出規劃 */
  var goods = {
    all:   { name: "通用肥", ico: "🟢", kind: "肥料", price: 10, add: { N: 25, P: 25, K: 25, M: 12 }, desc: "氮磷鉀都有，不確定缺什麼時用它。" },
    n:     { name: "氮肥", ico: "🍃", kind: "肥料", price: 12, add: { N: 45 }, desc: "長葉、長莖。老葉變黃時補。" },
    p:     { name: "磷肥", ico: "🌸", kind: "肥料", price: 12, add: { P: 45 }, desc: "長根、開花。葉子發紫時補。" },
    k:     { name: "鉀肥", ico: "🍎", kind: "肥料", price: 12, add: { K: 45 }, desc: "結果更好。老葉邊緣焦褐時補。" },
    m:     { name: "鈣鎂鐵肥", ico: "🦴", kind: "肥料", price: 15, add: { M: 45 }, desc: "新葉捲曲、葉脈間變黃時補。" },
    shade: { name: "遮陽網", ico: "⛱️", kind: "環境", price: 60, at: "terrace", desc: "梯田用。幫怕曬的植物擋掉強光。" },
    lamp:  { name: "植物補光燈", ico: "💡", kind: "環境", price: 120, at: "nursery rain dry wall pot", desc: "溫室用。喜歡全日照的植物需要。" },
    mist:  { name: "加濕噴霧器", ico: "🌫️", kind: "環境", price: 100, desc: "空氣太乾時用。竹芋、龜背芋需要。" },
    soap:  { name: "園藝皂液", ico: "🫧", kind: "照顧", price: 8, desc: "噴在蚜蟲、葉蟎上，不用農藥。" },
    soil:  { name: "排水介質土", ico: "🪨", kind: "照顧", price: 20, desc: "種多肉、虎尾蘭用，比較不會積水。", ready: false },
    straw: { name: "稻草覆蓋", ico: "🌾", kind: "照顧", price: 15, desc: "鋪在土上，水分乾得比較慢。", ready: false },
    drip:  { name: "自動滴灌", ico: "🚿", kind: "照顧", price: 200, desc: "出門時幫忙澆水一次，用完要補水。", ready: false }
  };
  var SEED = 0.3, SPROUT = 0.6;      // 種籽＝現價 3 成、幼苗＝6 成（使用者決定）
  /** 遊戲內的節奏：長成要幾天（種籽／幼苗，照顧得好時）、大約幾小時澆一次水 */
  function pace(id) { var P = plants[id], T = P.stages.reduce(function (a, b) { return a + b; }, 0); return { seed: +(T / 24).toFixed(1), sprout: +((T - P.stages[0] - P.stages[1]) / 24).toFixed(1), water: Math.round((P.wet[1] - 3 - P.wet[0]) / P.dry / THIRST) }; }
  function price(id, kind) { return Math.round(plants[id].price * (kind === "sprout" ? SPROUT : SEED)); }

  /* ───── 生長規則 ───── */
  var THIRST = 0.68;      // 水分消耗倍率：約 2～3 天澆一次
  var GRACE = 24, LOSE = 0.6, BACK = 0.3, QMIN = 20;      // 有需求沒處理超過 24 小時，品質每小時 −0.6（不會枯死，最低 20）；照顧好會慢慢恢復
  function total(P) { return P.stages.reduce(function (a, b) { return a + b; }, 0); }
  function at(P, i) { var s = 0; for (var k = 0; k < i; k++) s += P.stages[k]; return s; }
  function plant(id, kind, where) { var P = plants[id]; return { v: 2, id: id, kind: kind, at: where || "terrace", g: kind === "sprout" ? at(P, 2) : 0, cost: 0, w: P.wet[1] - 6, n: { N: 60, P: 60, K: 60, M: 60 }, q: 80, bad: 0, bug: 0, age: 0, shade: 0, lamp: 0, mist: 0, crops: 0 }; }
  function stage(s) { var P = plants[s.id], i = 0; while (i < 4 && s.g >= at(P, i + 1) - 1e-6) i++; return i; }
  function env(s) { return envs[s.at || "terrace"]; }
  /** 這個地方能不能種：附生植物只能上蘭花牆；果樹只能種樹穴（可以先在育苗台育苗） */
  function can(id, a) { var k = plants[id].kind, E = envs[a]; return E.only ? k === E.only : k === "epi" ? false : k === "tree" || k === "vine" ? !!E.nursery : true; }
  /** 溫度合不合：0 適合、1 稍涼、2 太冷；溫室是暖的 */
  function cold(id, a) { var k = SITE[id], t = envs[a || "terrace"].temp; return t === "warm" ? 0 : k === "green" ? (t === "cool" ? 2 : 1) : k === "warm" ? 1 : 0; }
  /** 光線：sun 太曬、dark 太暗、"" 剛好；dryAir 空氣太乾；heat 偏熱（草莓和 cool:1 的植物喜歡涼爽） */
  function light(s) { var P = plants[s.id], L = env(s).light; return P.sun === "shade" ? (L === "full" && !s.shade ? "sun" : "") : s.lamp || L === "full" || P.sun === "bright" && L === "bright" ? "" : "dark"; }
  function dryAir(s) { return (plants[s.id].hum || 0) > env(s).air && !s.mist; }
  function damp(s) { return plants[s.id].hum < 0 && env(s).air > 1; }      // 不喜歡悶濕（多肉）
  function heat(s) { return env(s).temp === "warm" && (s.id === "strawberry" || !!plants[s.id].cool); }
  /** 適合度：三顆愛心（最少 1 顆）；溫度、光線、空氣不合各少 1 顆，用用品改善後會加回來 */
  function fit(s) { return Math.max(1, 3 - (cold(s.id, s.at) || heat(s) || damp(s) ? 1 : 0) - (light(s) ? 1 : 0) - (dryAir(s) ? 1 : 0)); }
  /** 目前缺什麼（依急迫程度排序）；每一項：key、名稱、看到的症狀、原因、該做什麼 */
  function needs(s) {
    var P = plants[s.id], st = stage(s), nd = P.need[st], out = [];
    if (s.w < P.wet[0]) out.push({ key: "water", ico: "💧", name: s.w <= 5 ? "嚴重缺水" : "缺水", sign: "土乾了、葉子垂下來", why: "根吸不到水，養分也送不上去。", act: "water" });
    else if (s.w < P.wet[0] + P.dry * env(s).dry * THIRST * 22 && s.w < P.wet[1] - 12) out.push({ key: "soon", ico: "💧", name: "快乾了", sign: "土的表面開始變乾", why: "一天內會缺水，現在澆最剛好。", act: "water", soft: true });      // 提前一天提醒，還不會變慢
    if (s.w > P.wet[1]) out.push({ key: "wet", ico: "🌊", name: "水太多", sign: "土一直濕、葉色變黃", why: "根缺氧容易爛掉。先不要澆水，讓土乾一點。", act: "" });
    ["N", "P", "K", "M"].forEach(function (k) { var lo = nd[k] && s.n[k] < nd[k], near = nd[k] && !lo && st > 0 && st < 4 && s.n[k] < nd[k] + (P.eat[k] || 0) * 10; if (near) out.push({ key: "soon", ico: { N: "🍃", P: "🌸", K: "🍎", M: "🦴" }[k], name: NUT[k].name + "快不夠", sign: "葉色還正常", why: "一天內會缺" + NUT[k].name + "，可以先補一點。", act: { N: "n", P: "p", K: "k", M: "m" }[k], soft: true }); if (lo) out.push({ key: k, ico: { N: "🍃", P: "🌸", K: "🍎", M: "🦴" }[k], name: "缺" + NUT[k].name, sign: { N: "下面的老葉先變黃", P: "葉子發紫、長得慢", K: "老葉邊緣焦褐", M: "新葉捲曲、葉脈間變黃" }[k], why: NUT[k].name + "負責" + NUT[k].role + "，「" + P.stage[st] + "」時特別需要。", act: { N: "n", P: "p", K: "k", M: "m" }[k] }); });
    if (P.maxN && st >= 2 && st < 4 && s.n.N > P.maxN) out.push({ key: "maxN", ico: "🍃", name: "氮太多", sign: "只長葉子、不開花", why: "先別再給氮肥，植物會慢慢用掉。", act: "" });
    if (s.bug) out.push({ key: "bug", ico: "🐛", name: "有蚜蟲", sign: "嫩葉上有小蟲、葉子捲起", why: "蚜蟲會吸走汁液。", act: "soap" });
    if (light(s) === "sun") out.push({ key: "sun", ico: "☀️", name: "太曬了", sign: "葉色變淡", why: "梯田是全日照，它喜歡散射光。", act: "shade", soft: true });
    if (light(s) === "dark") out.push({ key: "dark", ico: "💡", name: "光線不夠", sign: "莖拉得細長、葉色淡", why: env(s).out ? "樹蔭下太暗，它最適合種在" + sites[SITE[s.id]].name + "。" : "它喜歡更多光，溫室裡要補光。", act: env(s).out ? "" : "lamp", soft: true });
    if (dryAir(s)) out.push({ key: "air", ico: "🌫️", name: "空氣太乾", sign: "葉尖、葉緣焦褐", why: "它來自潮濕的雨林，濕度要高一點。", act: "mist", soft: true });
    if (damp(s)) out.push({ key: "cold", ico: "🌫️", name: "這裡太潮濕", sign: "容易悶爛", why: "它喜歡乾爽通風，最適合溫室的多肉砂床。", act: "", soft: true, lv: 1 });
    if (heat(s)) out.push({ key: "cold", ico: "🌡️", name: "這裡偏熱", sign: "長得比較慢", why: "它喜歡冷涼，最適合種在" + sites[SITE[s.id]].name + "。", act: "", soft: true, lv: 1 });
    if (cold(s.id, s.at)) out.push({ key: "cold", ico: "🌡️", name: cold(s.id, s.at) > 1 ? "這裡太涼" : "夜裡偏涼", sign: "長得比較慢", why: (env(s).temp === "cool" ? "梯田海拔較高" : "高台夜裡比溫室涼") + "，它最適合種在" + sites[SITE[s.id]].name + "。", act: "", soft: true, lv: cold(s.id, s.at) });
    return out;
  }
  /** 生長速度：0～1 */
  function rate(s) { var L = needs(s), r = 1; if (s.w <= 5) return 0; var rs = L.filter(function (x) { return x.key !== "soon"; }).map(function (x) { return x.key === "water" ? 0.4 : x.key === "wet" ? 0.5 : x.key === "sun" || x.key === "air" ? 0.85 : x.key === "dark" ? 0.7 : x.key === "cold" ? (x.lv > 1 ? 0.7 : 0.9) : x.key === "bug" ? 0.6 : 0.65; }).sort(function (a, b) { return a - b; }); rs.forEach(function (v, i) { r *= i ? 0.94 : v; });      // 以最嚴重的一項為準，其他每項再慢一點（2026-12-27 放寬：原本全部相乘，太難）
    return Math.max(0.2, r) * (stage(s) < 2 && env(s).fast || 1); }
  function clamp(v) { return Math.max(0, Math.min(100, v)); }
  /** 前進 h 小時（一次最多算 60 天）；bugs＝是否會長蟲 */
  function step(s, h, bugs) {
    h = Math.min(h, 1440); upgrade(s); var P = plants[s.id], E = env(s), T = E.nursery ? at(P, 3) - 0.01 : total(P);
    while (h > 1e-6) {
      var d = Math.min(1, h); h -= d; var hard = needs(s).filter(function (x) { return !x.soft; }).length, r = rate(s), st = stage(s), k;
      s.g = Math.min(T, s.g + r * d); s.age += d; s.w = clamp(s.w - P.dry * E.dry * THIRST * d * (s.shade ? 0.8 : 1) * (st < 2 ? 0.7 : 1) - (E.drain && s.w > 50 ? 1.6 * d : 0));
      if (st > 0) for (k in P.eat) s.n[k] = clamp(s.n[k] - P.eat[k] * d * (st < 2 ? 0.2 : 0.42));
      s.bad = hard ? s.bad + d : 0; s.q = hard ? (s.bad > GRACE ? Math.max(QMIN, s.q - LOSE * d) : s.q) : Math.min(100, s.q + BACK * d);
      if (bugs && !s.bug && st >= 2 && Math.floor(s.age / 96) > Math.floor((s.age - d) / 96)) s.bug = 1;      // 每 4 天來一次蚜蟲
    }
    return s;
  }
  function stars(s) { return s.q >= 75 ? 3 : s.q >= 45 ? 2 : 1; }
  /** 育苗台的幼苗長好了，可以移植 */
  function ready(s) { return !!env(s).nursery && s.g >= at(plants[s.id], 3) - 0.02; }
  /** 移植到別的地方；向日葵不喜歡移植，品質少一點 */
  function move(s, where) { s.at = where; s.shade = s.lamp = s.mist = 0; if (s.id === "sunflower") { s.q = Math.max(QMIN, s.q - 5); return "移植好了。向日葵不喜歡移植，根受了一點傷，過幾天會恢復。"; } return "移植好了，記得把水澆透，讓根和新的土貼在一起。"; }
  function done(s) { return s.g >= total(plants[s.id]) - 1e-6; }
  /** 進度：目前階段、這一階段完成幾成、整體幾成、還要幾小時（依目前速度估計，停止生長時是 Infinity） */
  function progress(s) { var P = plants[s.id], st = stage(s), a = at(P, st), len = P.stages[st] || 1, r = rate(s), T = total(P); return { st: st, name: P.stage[st], part: st > 3 ? 1 : (s.g - a) / len, all: s.g / T, next: st > 3 ? "" : P.stage[st + 1], toNext: st > 3 ? 0 : r ? (a + len - s.g) / r : Infinity, toDone: r ? (T - s.g) / r : Infinity, rate: r }; }
  /** 照顧：回傳 { ok, msg }；force＝土還濕、養分還夠時，提醒過仍要做 */
  function care(s, what, force) {
    var P = plants[s.id];
    if (what === "water") { if (s.w > P.wet[1] - 12 && !force) return { ask: true, msg: "土還是濕的，現在不用澆。" + (P.sun === "shade" ? "它最怕水太多。" : "") }; s.w = force ? clamp(s.w + 45) : Math.max(s.w, P.wet[1] - 3); return { ok: true, msg: s.w > P.wet[1] ? "水有點多了，下次等土乾一點再澆。" : "澆好了，土變濕潤。" }; }
    if (what === "soap") { if (!s.bug) return { ok: false, msg: "沒有看到蟲，先不用噴。" }; s.bug = 0; return { ok: true, msg: "蚜蟲清掉了，嫩葉可以好好長。" }; }
    if (what === "shade") { s.shade = s.shade ? 0 : 1; return { ok: true, msg: s.shade ? "架好遮陽網，光線變柔和了。" : "收起遮陽網。" }; }
    if (what === "lamp") { s.lamp = s.lamp ? 0 : 1; return { ok: true, msg: s.lamp ? "補光燈打開了，光線夠了。" : "關掉補光燈。" }; }
    if (what === "mist") { s.mist = s.mist ? 0 : 1; return { ok: true, msg: s.mist ? "噴霧器打開了，空氣變潮濕。" : "關掉噴霧器。" }; }
    var g = goods[what]; if (!g || !g.add) return { ok: false, msg: "" };
    var nd = P.need[stage(s)], use = Object.keys(g.add).some(function (k) { return nd[k] && s.n[k] < nd[k] + 25; });
    if (!use && !force) return { ask: true, msg: "現在不缺這種養分，給太多會肥傷。" };
    var over = false, k; for (k in g.add) { if (s.n[k] + g.add[k] > 100) over = true; s.n[k] = clamp(s.n[k] + g.add[k]); }
    if (over) { s.q = Math.max(QMIN, s.q - 8); return { ok: true, msg: "肥料太多，葉尖有點焦，品質下降。" }; }
    return { ok: true, msg: "施了" + g.name + "，接下來" + (g.add.N && !g.add.P ? "葉子會變綠。" : g.add.P && !g.add.N ? "會更容易開花。" : "會長得更穩。") };
  }
  /* 收成獎勵（使用者 2026-12-27：要像投資，花的錢和時間都要有回報）
   *   收成智慧幣＝本金全數退回（種籽或幼苗＋肥料、皂液，記在 s.cost）＋利潤。照顧得再差也不會賠錢，只是賺得少。
   *   利潤＝PROFIT[難度] × 從幼苗開始 0.7（時間較短）× 品質（1／2／3 顆星 0.4／0.75／1）× 熟練度（同一種每種成一次 +5%，最多 +25%）；同一株第 2 次以後的收成 ×0.35（每 3 天就能收一次，平均每天的利潤和重新種一株差不多）
   *   第一次種成功：利潤再加 50%，並點亮植物圖鑑。補光燈、噴霧器、遮陽網買一次永久擁有，不算在本金裡。
   *   基準（使用者 2026-12-27：不要跟釣魚差太多）：釣魚一天全賣約 130；花園同時最多照顧 MAX 株，種滿、三星，平均每天利潤約 130～170。調數字時用 garden-test.js 最後一段核對。 */
  var PROFIT = [null, 25, 40, 60, 90, 125], XP = [null, 20, 30, 45, 60, 80], STAR = [0, 0.4, 0.75, 1], SKILL = 5, MAX = 15;      // MAX：格子變多時總收益不變，每天要照顧的量也不變
  /** 估算：q＝{ id, kind, cost, crops }，star 品質，m 這一種已經種成幾次 → { cost, profit, first, coin, xp } */
  function reward(q, star, m) {
    m = m || 0; var D = plants[q.id].diff, k = STAR[star || 3] * (1 + 0.05 * Math.min(SKILL, m)) * (q.crops > 0 ? 0.35 : 1), p = Math.round(PROFIT[D] * k * (q.kind === "sprout" ? 0.7 : 1)), c = Math.round(q.cost || 0), f = m || q.crops > 0 ? 0 : Math.round(p * 0.5);
    return { cost: c, profit: p, first: f, coin: c + p + f, xp: Math.round(XP[D] * k) };
  }
  /** 收成：草莓可以收 4 次，果樹一直留著，其他收完空出位置。m＝這一種已經種成幾次 */
  function harvest(s, m) { var P = plants[s.id], n = stars(s), rw = reward(s, n, m), keep = !!P.again && (P.kind === "tree" || s.crops < 3); s.crops++; s.cost = 0; if (keep) s.g = Math.max(at(P, P.again), total(P) - AGAIN); rw.n = n; rw.keep = keep; rw.crop = P.crop; return rw; }

  w.MFGarden = { MAX: MAX, SKILL: SKILL, upgrade: upgrade, can: can, reward: reward, envs: envs, ready: ready, move: move, pace: pace, sites: sites, SITE: SITE, plants: plants, goods: goods, NUT: NUT, price: price, plant: plant, stage: stage, needs: needs, rate: rate, step: step, stars: stars, done: done, progress: progress, care: care, harvest: harvest, fit: fit, total: total };
})(typeof window !== "undefined" ? window : global);
