'use strict';
/* 情緒氣象站（養生村第 3 款）：資料設定。27 關、天氣、身體部位、精靈成長。
   新增關卡時只要在 LEVELS 補設定；玩法程式在 wx-play.js。 */
(function (root) {
  const EMO = [
    { id: 'sunny',   name: '晴天', icon: '☀️', color: '#ffd166', feel: '明亮、有力、期待', body: '胸口舒展、腳步變輕',
      fb: '晴天的你像有光在身上。把這份明亮記下來，陰天時可以回來看看。',
      sky: '#8fd0f5', fog: '#d4efff', sun: ['#fff1c9', 1.55], hemi: 0.95, fx: 'sun' },
    { id: 'cloudy',  name: '陰天', icon: '☁️', color: '#a7b6c9', feel: '悶悶的、提不起勁、說不清楚', body: '頭有點重、肩膀往下沉',
      fb: '陰天也是一種天氣，不需要立刻放晴。先看見它，就是在照顧自己。',
      sky: '#a9b7c7', fog: '#c6cfd9', sun: ['#eef2f6', 0.7], hemi: 0.95, fx: 'none' },
    { id: 'rainy',   name: '雨天', icon: '🌧️', color: '#62b6ee', feel: '低落、失落、想哭', body: '喉嚨緊、眼眶熱、全身沒力',
      fb: '雨會讓土地吸飽水。允許自己此刻濕濕的，不用急著撐傘。',
      sky: '#7189a6', fog: '#8fa2b7', sun: ['#d8e4f0', 0.45], hemi: 0.85, fx: 'rain' },
    { id: 'storm',   name: '雷雨', icon: '⛈️', color: '#a999f2', feel: '生氣、煩躁、很緊繃', body: '心跳變快、拳頭握緊、臉發熱',
      fb: '雷雨代表能量很強，它想被聽見。先讓腳踩穩地面，慢慢呼吸。',
      sky: '#4d5079', fog: '#62668c', sun: ['#c9c6ff', 0.32], hemi: 0.75, fx: 'storm' },
    { id: 'fog',     name: '霧',   icon: '🌫️', color: '#c3cbd9', feel: '迷惘、混亂、不知所措', body: '頭昏昏的、注意力飄走',
      fb: '霧裡看不遠沒關係，只要看清腳下這一步就夠了。',
      sky: '#cbd1da', fog: '#cfd5de', sun: ['#f2f2f2', 0.5], hemi: 1.0, fx: 'fog' },
    { id: 'rainbow', name: '彩虹', icon: '🌈', color: '#ff9ec7', feel: '感動、釋懷、雨後的希望', body: '鼻酸又溫暖、呼吸變深',
      fb: '彩虹常在雨後出現。你正在經過一些事，也正在看見一些光。',
      sky: '#9fd8f2', fog: '#e4f3ff', sun: ['#fff6e0', 1.25], hemi: 1.0, fx: 'rainbow' }
  ];
  const START_SKY = { sky: '#b8dcf2', fog: '#e3f1fb', sun: ['#fff4dc', 1.2], hemi: 0.95, fx: 'none' };

  const BODY = [
    { id: 'head', name: '頭部' }, { id: 'throat', name: '喉嚨' }, { id: 'shoulder', name: '肩頸' },
    { id: 'chest', name: '胸口' }, { id: 'stomach', name: '胃部' }, { id: 'belly', name: '下腹' },
    { id: 'hands', name: '雙手' }, { id: 'legs', name: '雙腿' }, { id: 'feet', name: '雙腳' }
  ];
  const NEEDS = ['休息', '被理解', '安靜獨處', '有人陪伴', '動一動', '說出來', '被肯定', '多一點界線'];
  const CARES = ['深呼吸三次', '喝一杯水', '到窗邊看天空', '伸展肩頸', '聽一首歌', '傳訊息給信任的人', '早點睡'];

  /* 三種體驗模式：不倒數。只改變引導與反思深淺；三種模式都能拿到 3 顆星 */
  const MODES = [
    { id: 'quick', name: '快速', time: '約 2 分鐘', secondary: false, intensity: false, extra: false },
    { id: 'std',   name: '標準', time: '約 3 分鐘', secondary: true,  intensity: false, extra: false },
    { id: 'deep',  name: '深入', time: '約 4 分鐘', secondary: true,  intensity: true,  extra: true }
  ];

  /* 精靈：以使用者提供的「地之精靈」五階段設定圖為模板。成長值＝新拿到的星星＋每天第一筆紀錄 1 點 */
  const SPIRITS = {
    earth: { name: '地之精靈', nick: '小芽', img: 'img/earth-', ext: '.webp',
      need: [0, 3, 12, 30, 60], px: [232, 226, 268, 386, 462], h: [0.36, 0.52, 0.68, 0.84, 1.0],
      form: ['種子', '新芽', '葉披', '花冠', '藤蔓守護者'] }
  };

  const CHAPTERS = [
    { id: 'A', name: '認識我的情緒天氣', from: 1, to: 9, area: '晨光小鎮' },
    { id: 'B', name: '聽見身體的氣象訊號', from: 10, to: 18, area: '森林溫泉' },
    { id: 'C', name: '探索情緒背後的訊息', from: 19, to: 27, area: '天空之城' }
  ];
  const TITLES = ['今天的天氣如何？', '起床後的第一道天氣', '訊息已讀不回', '塞車中的情緒雲', '工作壓力氣象台', '意外的小確幸', '情緒變天了', '陰晴不定的我', '我的情緒天氣圖',
    '身體哪裡下雨了？', '胸口的雷陣雨', '肩膀上的烏雲', '心跳氣象站', '電量剩下多少？', '情緒溫度計', '看不見的混合氣候', '我的能量消耗地圖', '身心氣候總整理',
    '烏雲想告訴我什麼？', '生氣的另一面', '悲傷需要什麼？', '焦慮的未來預報', '我真正想要的是什麼？', '情緒轉晴練習', '人際天氣預報', '給自己的晴天處方', '我的生命氣象報告'];
  const LEVELS = TITLES.map((t, i) => ({ id: i + 1, title: t, chapter: i < 9 ? 'A' : i < 18 ? 'B' : 'C', ready: false }));

  Object.assign(LEVELS[0], {
    ready: true, type: 'skyWatch', spirit: 'earth',
    story: '清晨，心晴氣象島上飄來了六朵不一樣的雲。每一朵雲，都像是一種心情。',
    goal: '走到雲朵下方觀測它們，再到氣象塔的望遠鏡，選出今天心裡的天氣。',
    question: '如果把今天的天氣預報給朋友聽，你會怎麼說？',
    extraQ: '這種天氣最近常出現嗎？通常在什麼時候？',
    star2: '觀測全部 6 種雲', task: 'clouds', need: 6,
    hello: '島上飄來了六朵雲，每朵都是一種心情，一起去看看吧！',
    clouds: { sunny: [1.7, 2.1], cloudy: [-1.9, 1.7], rainy: [-3.9, -0.3], storm: [0.3, -0.9], fog: [-0.9, -3.5], rainbow: [3.7, -0.1] }
  });


  /* ── 篇章 A：02–09（每關不同的探索互動；最後都到氣象塔的望遠鏡選今天的天氣） ── */
  const E6 = 'emo6';
  Object.assign(LEVELS[1], { ready: true, type: 'pick', task: 'pick', need: 5, spirit: 'earth',
    start: { sky: '#f7cfae', fog: '#fbe6d4', sun: ['#ffd9b0', 1.0], hemi: 0.9, fx: 'none' },
    story: '鬧鐘響了。還沒完全醒來，心裡已經先有了今天的第一道天氣。',
    goal: '調查起床時遇到的 5 樣東西，看看每一樣讓心裡飄出什麼天氣。',
    star2: '調查起床時的 5 樣東西', hello: '早安！起床的時候，每樣東西都會帶來一點天氣，一起去看看吧。',
    question: '今天醒來的第一個念頭是什麼？它帶來了什麼天氣？', extraQ: '如果明天想換一種起床天氣，你可以先改變哪一件小事？',
    spots: [
      { id: 'clock', kind: 'item', icon: '⏰', x: 1.7, z: 2.1, prompt: '鬧鐘響起的那一刻，心裡飄出哪種天氣？', opts: E6 },
      { id: 'curtain', kind: 'item', icon: '🪟', x: -1.9, z: 1.7, prompt: '拉開窗簾看到外面，心裡是什麼天氣？', opts: E6 },
      { id: 'phone', kind: 'item', icon: '📱', x: -3.8, z: -0.3, prompt: '打開手機看到一堆訊息，心裡是什麼天氣？', opts: E6 },
      { id: 'bread', kind: 'item', icon: '🍞', x: 3.7, z: -0.1, prompt: '吃早餐的時候，心裡是什麼天氣？', opts: E6 },
      { id: 'mirror', kind: 'item', icon: '🪞', x: -0.9, z: -3.5, prompt: '照鏡子看著自己，心裡是什麼天氣？', opts: E6 }
    ] });
  Object.assign(LEVELS[2], { ready: true, type: 'pick', task: 'pick', need: 4, spirit: 'earth', live: true,
    story: '你傳了訊息，畫面上顯示「已讀」，卻遲遲沒有回覆。手機安靜得讓人心裡起風。',
    goal: '走到 4 個訊息泡泡旁，看看自己心裡的第一個反應，天空會跟著變。',
    star2: '讀完並回應 4 則訊息', hello: '島上飄著幾個訊息泡泡，看看它們讓你的天空怎麼變。',
    question: '等不到回覆的時候，你最常對自己說什麼？', extraQ: '如果是你的好朋友遇到同樣的事，你會怎麼安慰他？',
    spots: [
      { id: 'm1', kind: 'bubble', icon: '💬', x: 1.7, z: 2.1, prompt: '「今晚有空嗎？」——已讀，兩個小時沒回。', opts: [{ t: '應該在忙吧，晚點再看', e: 'cloudy' }, { t: '是不是我說錯什麼了…', e: 'rainy' }, { t: '已讀不回很不尊重人！', e: 'storm' }] },
      { id: 'm2', kind: 'bubble', icon: '👥', x: -1.9, z: 1.7, prompt: '群組裡大家都回了，只有你的訊息沒人理。', opts: [{ t: '有點失落', e: 'rainy' }, { t: '算了，不重要', e: 'cloudy' }, { t: '好想知道他們怎麼想', e: 'fog' }] },
      { id: 'm3', kind: 'bubble', icon: '😶', x: -0.9, z: -3.5, prompt: '終於回了，只有一個字：「嗯」。', opts: [{ t: '他是不是不開心？', e: 'fog' }, { t: '好吧，至少有回', e: 'cloudy' }, { t: '有點火大', e: 'storm' }] },
      { id: 'm4', kind: 'bubble', icon: '🔋', x: 3.7, z: -0.1, prompt: '隔天他說：「抱歉！昨天手機沒電了。」', opts: [{ t: '鬆了一口氣', e: 'rainbow' }, { t: '原來是這樣，沒事', e: 'sunny' }, { t: '還是有點悶悶的', e: 'cloudy' }] }
    ] });
  Object.assign(LEVELS[3], { ready: true, type: 'pick', task: 'pick', need: 6, spirit: 'earth',
    start: { sky: '#b4bfcc', fog: '#d3d9e1', sun: ['#f2f2ee', 0.9], hemi: 0.95, fx: 'none' },
    story: '車子一動也不動，前面一片紅色尾燈。腦袋裡的念頭像雲一樣，一朵接一朵飄過來。',
    goal: '追上島上慢慢飄的 6 朵念頭雲，替每一朵念頭標上天氣。',
    star2: '接住 6 朵塞車念頭雲', hello: '那些飄來飄去的，是塞車時冒出來的念頭。慢慢追，不用急。',
    question: '這些念頭裡，哪一個最常陪你塞車？', extraQ: '下次塞車時，你想試著給自己什麼樣的念頭？',
    spots: [
      { id: 't1', kind: 'drift', icon: '⏱️', x: 3.0, z: 0, speed: 0.10, prompt: '「又要遲到了！」', opts: E6 },
      { id: 't2', kind: 'drift', icon: '🚗', x: -1.5, z: 2.6, speed: 0.10, prompt: '「前面那台車到底在幹嘛？」', opts: E6 },
      { id: 't3', kind: 'drift', icon: '🎵', x: -1.5, z: -2.6, speed: 0.10, prompt: '「剛好可以聽完一首喜歡的歌。」', opts: E6 },
      { id: 't4', kind: 'drift', icon: '😮‍💨', x: 2.0, z: 3.5, speed: -0.08, prompt: '「早知道就早點出門…」', opts: E6 },
      { id: 't5', kind: 'drift', icon: '📢', x: -4.0, z: 0, speed: -0.08, prompt: '「旁邊一直有人按喇叭。」', opts: E6 },
      { id: 't6', kind: 'drift', icon: '🌤️', x: 2.0, z: -3.5, speed: -0.08, prompt: '「算了，反正急也沒用，慢慢來。」', opts: E6 }
    ] });
  Object.assign(LEVELS[4], { ready: true, type: 'stack', task: 'stack', need: 1, spirit: 'earth',
    story: '辦公桌上的事情一件一件疊上來。你注意到頭頂的天空，也跟著慢慢變了。',
    goal: '到辦公桌疊上工作，找到「開始覺得太多」的那一刻，再試著讓天空鬆一點。',
    star2: '找到壓力臨界點，並做 2 次放鬆', hello: '辦公桌在那邊。疊工作的時候，記得看看頭上的雲。',
    question: '壓力快滿的時候，身體最先給你什麼訊號？', extraQ: '工作中有哪一個小空檔，可以留給自己喘口氣？',
    spots: [{ id: 'desk', kind: 'desk', icon: '🗂️', x: -1.3, z: 0.4 }] });
  Object.assign(LEVELS[5], { ready: true, type: 'find', task: 'find', need: 5, spirit: 'earth',
    start: { sky: '#a6dcf6', fog: '#e2f4ff', sun: ['#fff3d6', 1.35], hemi: 1.0, fx: 'none' },
    story: '今天沒有什麼特別的事。可是如果仔細看，有些小小的光藏在角落裡。',
    goal: '在島上找出藏起來的小確幸光點。靠近時它們才會亮起來。',
    star2: '找到 5 個藏起來的小確幸', hello: '小確幸很害羞，要靠近才看得到。樹後面、屋子旁邊都找找看！',
    question: '今天有哪一個小小的瞬間，讓你心裡亮了一下？', extraQ: '你可以怎麼把這種小確幸，留給明天的自己？',
    spots: [
      { id: 'j1', kind: 'hidden', x: 3.5, z: 3.3, text: '陌生人幫你按住了電梯門。' },
      { id: 'j2', kind: 'hidden', x: -3.9, z: 3.0, text: '便當裡多了一顆滷蛋。' },
      { id: 'j3', kind: 'hidden', x: 0.9, z: -4.2, text: '下班時剛好看到一片夕陽。' },
      { id: 'j4', kind: 'hidden', x: -1.6, z: -1.3, text: '朋友突然傳來一張可愛的貼圖。' },
      { id: 'j5', kind: 'hidden', x: 4.1, z: -1.0, text: '路邊的貓咪對你眨了眨眼。' }
    ] });
  Object.assign(LEVELS[6], { ready: true, type: 'pick', task: 'pick', need: 4, spirit: 'earth', live: true,
    story: '早上出門還好好的，到了晚上卻覺得好累。一天之中，心裡的天氣其實變了好幾次。',
    goal: '走過島上的 4 根時段標柱，替今天的早上、中午、傍晚、晚上標上天氣。',
    star2: '為一天的 4 個時段標上天氣', hello: '每根標柱是一天中的一個時段。走過去，天空就會變成那時候的樣子。',
    question: '今天心裡的天氣，是在什麼時候、因為什麼改變的？', extraQ: '天氣轉變之前，你有注意到什麼小訊號嗎？',
    spots: [
      { id: 'morning', kind: 'post', icon: '🌅', x: 1.7, z: 2.1, prompt: '今天早上，心裡是什麼天氣？', opts: E6 },
      { id: 'noon', kind: 'post', icon: '🕛', x: -2.6, z: 1.2, prompt: '今天中午，心裡是什麼天氣？', opts: E6 },
      { id: 'dusk', kind: 'post', icon: '🌇', x: -0.9, z: -3.4, prompt: '今天傍晚，心裡是什麼天氣？', opts: E6 },
      { id: 'night', kind: 'post', icon: '🌙', x: 3.8, z: 0.2, prompt: '今天晚上（或現在），心裡是什麼天氣？', opts: E6 }
    ] });
  Object.assign(LEVELS[7], { ready: true, type: 'jar', task: 'jar', need: 2, spirit: 'earth',
    story: '有時候開心裡帶著一點擔心，生氣裡藏著一點難過。心裡的天氣，常常不只一種。',
    goal: '把最多 3 種天氣雲裝進氣象瓶，再到氣象塔調出今天的混合天氣。',
    star2: '調出包含 2 種以上天氣的混合天氣', hello: '走到雲朵下面，按 🔭 就能把它裝進氣象瓶。最多可以裝 3 種。',
    question: '今天這幾種天氣同時存在時，你最想先照顧哪一種？', extraQ: '這些天氣之間，有沒有哪一種是另一種的原因？',
    clouds: { sunny: [1.7, 2.1], cloudy: [-1.9, 1.7], rainy: [-3.9, -0.3], storm: [0.3, -0.9], fog: [-0.9, -3.5], rainbow: [3.7, -0.1] } });
  Object.assign(LEVELS[8], { ready: true, type: 'memory', task: 'memory', need: 8, spirit: 'earth', chapterEnd: 'A',
    story: '走了這麼多天，島上留下了一顆顆記憶石。每一顆，都記著某一天的天氣。',
    goal: '收集 8 顆記憶石，再到氣象塔打開「我的情緒天氣圖」。',
    star2: '收集 8 顆記憶石', hello: '這些石頭記得你前面每一關的天氣。一起把它們找回來吧！',
    question: '看著這張天氣圖，你最常出現的是哪一種天氣？你想對它說什麼？', extraQ: '這段時間，你發現自己的天氣有什麼規律？',
    spots: [[0, 3.0], [2.3, 2.0], [3.3, 0], [1.6, -1.1], [0.1, -2.4], [-1.3, -3.7], [-3.4, 0.2], [-2.2, 2.3]].map((p, i) => ({ id: 'st' + (i + 1), kind: 'stone', x: p[0], z: p[1], level: i + 1, label: String(i + 1).padStart(2, '0') })) });

  /* ── 篇章 B：10–18 聽見身體的氣象訊號（森林溫泉） ── */
  const BSKY = { sky: '#b7d8c9', fog: '#dcefe4', sun: ['#fff6e2', 1.15], hemi: 1.0, fx: 'none' };
  /* 森林溫泉島的空地（避開溫泉、涼亭、燈籠與森林） */
  const P8 = [[2.0, 3.3], [-1.9, 2.6], [-2.4, -0.8], [2.5, -0.9], [-2.2, -3.7], [2.2, -3.7], [-3.6, 3.0], [3.6, 3.0]];
  const B = (n, o) => Object.assign(LEVELS[n - 1], { ready: true, spirit: 'earth', start: BSKY }, o);
  B(10, { task: 'game', game: 'scan', need: 1, stationName: '身體掃描石',
    story: '下班的捷運上，你忽然發現肩膀抬得好高，手也握得好緊。身體早就先一步下雨了。',
    goal: '到溫泉池前的身體掃描石，讓光從頭頂慢慢掃到腳底，在有感覺的地方停一下。',
    star2: '完成一次全身掃描', hello: '歡迎來到森林溫泉！身體會說話，只是聲音很小。我們去掃描石那裡聽聽看。',
    question: '剛才掃描時，哪個地方的感覺最明顯？它像哪一種天氣？', extraQ: '這個地方平常什麼時候最容易有感覺？',
    spots: [{ id: 'scan', kind: 'station', icon: '🧘', x: 0, z: -0.15 }] });
  B(11, { task: 'game', game: 'breath', need: 1, stationName: '呼吸石',
    start: { sky: '#7f86a8', fog: '#9aa1bf', sun: ['#d8d4f0', 0.55], hemi: 0.85, fx: 'none' },
    story: '會議上突然被點名的那一刻，胸口像是有一團雷雲，悶悶的、緊緊的。',
    goal: '到溫泉池前的呼吸石，按住吸氣、放開吐氣，陪胸口的雷雨慢慢變小。',
    star2: '完成 5 次深呼吸', hello: '胸口有雷雨的時候，呼吸就是最近的避雨處。去呼吸石那裡試試看。',
    question: '呼吸完之後，胸口的天氣有什麼變化？', extraQ: '下一次胸口又打雷時，你想在哪裡、怎麼做這個呼吸？',
    spots: [{ id: 'breath', kind: 'station', icon: '🌬️', x: 0, z: -0.15 }] });
  B(12, { task: 'find', need: 5,
    start: { sky: '#a3afbf', fog: '#c3cdd8', sun: ['#eef0f2', 0.75], hemi: 0.95, fx: 'none' },
    story: '整天低頭打電腦，肩膀上好像壓了好幾朵烏雲，越來越沉。',
    goal: '找到島上 5 朵低低的烏雲。每走近一朵，就跟著做一個小伸展，把它輕輕拂走。',
    star2: '拂走 5 朵肩上的烏雲', hello: '看到那些低低的灰色雲了嗎？每一朵都是肩膀累積的疲勞。',
    question: '做完伸展之後，肩膀的天氣變得怎麼樣？', extraQ: '一天之中，什麼時候最適合提醒自己動一動肩膀？',
    spots: [
      { id: 'p1', kind: 'puff', x: P8[0][0], z: P8[0][1], text: '慢慢把肩膀聳到耳朵旁邊，停 3 秒，再「呼」一聲放下來。' },
      { id: 'p2', kind: 'puff', x: P8[1][0], z: P8[1][1], text: '頭輕輕往右倒，感覺左邊脖子被拉開，停 3 個呼吸。' },
      { id: 'p3', kind: 'puff', x: P8[2][0], z: P8[2][1], text: '頭輕輕往左倒，感覺右邊脖子被拉開，停 3 個呼吸。' },
      { id: 'p4', kind: 'puff', x: P8[3][0], z: P8[3][1], text: '雙手在背後交握，胸口往前打開，抬頭看看天空。' },
      { id: 'p5', kind: 'puff', x: P8[4][0], z: P8[4][1], text: '肩膀往後慢慢畫 5 個大圓圈。' }
    ] });
  B(13, { task: 'game', game: 'beat', need: 1, stationName: '心跳石',
    story: '爬完樓梯，或是緊張的時候，心跳像打鼓一樣，咚咚咚停不下來。',
    goal: '到溫泉池前的心跳石，跟著心跳點擊，陪它從很快慢慢變慢。',
    star2: '陪心跳從快變慢', hello: '心跳是身體的鼓聲。去心跳石那裡，跟它一起打拍子吧。',
    question: '現在，你的心跳是快、是慢，還是剛剛好？', extraQ: '什麼樣的時刻，你的心跳會突然變快？',
    spots: [{ id: 'beat', kind: 'station', icon: '💓', x: 0, z: -0.15 }] });
  const EN = [{ t: '幫我充電', ic: '🔋', e: 'sunny', en: 12 }, { t: '差不多，沒什麼影響', ic: '➖', e: 'cloudy', en: 0 }, { t: '讓我耗電', ic: '🪫', e: 'rainy', en: -12 }];
  B(14, { kicker: '🔋 電量判斷', sub: '這件事對你的電量是？', task: 'pick', quest: '走到日常小事旁，判斷它是充電還是耗電', need: 6, battery: true,
    story: '下午三點，你覺得電量快沒了，卻說不出到底是哪裡在耗電。',
    goal: '走到島上的日常小事旁，判斷它是在幫你充電，還是在耗電。',
    star2: '判斷 6 件事是充電還是耗電', hello: '電量是從哪裡流走的呢？每件小事都去問問看。',
    question: '今天最耗電的是什麼？最能幫你充電的又是什麼？', extraQ: '明天可以多安排一件什麼充電的小事？',
    spots: [['☕', '早上的一杯咖啡'], ['📱', '睡前一直滑手機'], ['😴', '午休小睡十分鐘'], ['🏃', '下班後去運動'], ['💼', '臨時被叫去加班'], ['🍱', '好好坐下來吃午餐'], ['🗣️', '和家人吵了一架'], ['🌳', '出門散步一下']]
      .map((a, i) => ({ id: 'b' + i, kind: 'item', icon: a[0], x: P8[i][0], z: P8[i][1], prompt: a[0] + ' ' + a[1] + '——對你來說，這件事是？', opts: EN, noVote: true })) });
  B(15, { task: 'pick', quest: '走到溫度計旁，量一量情緒溫度', need: 5,
    story: '同樣是不舒服，有時候只是溫溫的，有時候卻快要沸騰了。',
    goal: '走到 5 支溫度計旁，替每個情境量一量情緒溫度，找出自己的沸點。',
    star2: '量完 5 個情境的溫度', hello: '每支溫度計都是一個情境。量一量，看看哪一個最容易讓你沸騰。',
    question: '你的沸點是哪一個情境？溫度快升高時，身體會先給你什麼訊號？', extraQ: '在快沸騰之前，你可以做什麼讓自己降溫？',
    spots: ['排隊時有人直接插隊', '被誤會了，卻來不及解釋', '重要的事被一再拖延', '有人批評你在乎的人', '累了一天回家，家裡一團亂']
      .map((t, i) => ({ id: 'tm' + i, kind: 'post', icon: '🌡️', x: P8[i][0], z: P8[i][1], prompt: t, thermo: true })) });
  B(16, { task: 'pick', quest: '走進霧裡，看看底下藏著什麼天氣', need: 4,
    start: { sky: '#c4ccd6', fog: '#cdd4dc', sun: ['#f0f0f0', 0.6], hemi: 1.0, fx: 'fog' },
    story: '大家看到的是你在生氣，卻沒有人看見底下的委屈。有些天氣，藏在霧的後面。',
    goal: '走進 4 團霧，看看表面的天氣底下，還藏著什麼樣的天氣。',
    star2: '找出 4 團霧底下的天氣', hello: '霧裡藏著看不見的天氣。慢慢走進去，看看底下是什麼。',
    question: '最近有沒有一種情緒，底下其實還藏著另一種？', extraQ: '如果把底下那種情緒說出來，你會想說給誰聽？',
    spots: [
      { id: 'f1', kind: 'item', icon: '🌫️', x: P8[0][0], z: P8[0][1], prompt: '表面是「雷雨」——在生氣。霧的底下，可能還藏著什麼天氣？', opts: E6 },
      { id: 'f2', kind: 'item', icon: '🌫️', x: P8[1][0], z: P8[1][1], prompt: '表面是「晴天」——笑著說沒事。霧的底下，可能還藏著什麼天氣？', opts: E6 },
      { id: 'f3', kind: 'item', icon: '🌫️', x: P8[3][0], z: P8[3][1], prompt: '表面是「陰天」——懶得說話。霧的底下，可能還藏著什麼天氣？', opts: E6 },
      { id: 'f4', kind: 'item', icon: '🌫️', x: P8[4][0], z: P8[4][1], prompt: '表面是「霧」——不知道自己怎麼了。再往裡面看，可能藏著什麼天氣？', opts: E6 }
    ] });
  const WK = [{ t: '幾乎沒電了', ic: '🪫', e: 'rainy', lv: 10 }, { t: '有點累', ic: '🔋', e: 'cloudy', lv: 35 }, { t: '還算有電', ic: '🔋', e: 'sunny', lv: 65 }, { t: '充滿電', ic: '⚡', e: 'rainbow', lv: 95 }];
  B(17, { kicker: '📅 一週電量', sub: '回想一下那天的感覺。', task: 'pick', quest: '走過星期標柱，替每一天標上電量', need: 7, battery: true,
    story: '一整個星期過去了。有些日子特別累，有些日子卻比較有電。',
    goal: '走過 7 根星期標柱，替這一週的每一天標上電量，畫出自己的能量消耗地圖。',
    star2: '標完一週 7 天的電量', hello: '每根標柱是這週的一天。回想一下，那天的電量大概剩多少？',
    question: '這一週，哪一天最耗電？那天發生了什麼？', extraQ: '下週你想怎麼安排，讓最累的那天不要那麼累？',
    spots: ['一', '二', '三', '四', '五', '六', '日'].map((d, i) => ({ id: 'd' + i, kind: 'post', icon: ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣'][i], x: P8[i][0], z: P8[i][1], prompt: '這週星期' + d + '，你的電量大概是？', opts: WK, noVote: true })) });
  B(18, { task: 'memory', need: 8, chapterEnd: 'B',
    story: '森林溫泉的霧散開了，地上浮出一顆顆記憶石，記著身體這段日子說過的話。',
    goal: '收集 8 顆記憶石，再到觀星台打開「身心氣候總整理」，看看自己的身體星座。',
    star2: '收集 8 顆記憶石', hello: '這些石頭記得你在篇章 B 每一關的天氣和身體感受，把它們找回來吧！',
    question: '看著身體星座，你最想先照顧身體的哪個地方？', extraQ: '這段時間，你的身體最常用什麼方式提醒你？',
    spots: P8.map((p, i) => ({ id: 'sb' + (i + 1), kind: 'stone', x: p[0], z: p[1], level: 10 + i, label: String(10 + i) })) });

  /* ── 篇章 C：19–27 探索情緒背後的訊息（天空之城） ── */
  const CSKY = { sky: '#5a64a3', fog: '#8d8fc6', sun: ['#dcd8ff', 0.8], hemi: 0.9, fx: 'none' };
  const Q8 = [[1.9, 2.8], [-1.9, 2.8], [-3.2, 0.6], [3.2, 0.6], [-2.4, -1.2], [2.4, -1.2], [-3.4, 3.2], [3.4, 3.2]];
  const CS = { x: 0, z: 0.7 };
  const Cc = (n, o) => Object.assign(LEVELS[n - 1], { ready: true, spirit: 'earth', start: CSKY }, o);
  const LT = (ic, e, list) => list.map(t => ({ t, e, ic }));
  Cc(19, { kicker: '✉️ 信雲', sub: '選出最有共鳴的那一句。', task: 'pick', need: 4, quest: '打開信雲，聽聽每一朵雲想說什麼',
    story: '天空之城的上空，飄著幾朵帶著信封的雲。每一種情緒，都是來送訊息的信差。',
    goal: '打開 4 朵信雲，在每封信裡選出最有共鳴的那一句話。',
    star2: '讀完 4 朵信雲的信', hello: '歡迎來到天空之城！在這裡，情緒會寄信給你。我們一封一封打開來看。',
    question: '如果你最近的情緒寫了一封信給你，它最想說的是什麼？', extraQ: '收到這封信之後，你想怎麼回信給它？',
    spots: [
      { id: 'l1', kind: 'bubble', icon: '✉️', x: Q8[0][0], z: Q8[0][1], prompt: '「雨天」雲寄來一封信，上面寫著…', opts: LT('💌', 'rainy', ['我需要被理解', '我失去了一些重要的東西', '我需要一個擁抱']) },
      { id: 'l2', kind: 'bubble', icon: '✉️', x: Q8[1][0], z: Q8[1][1], prompt: '「雷雨」雲寄來一封信，上面寫著…', opts: LT('💌', 'storm', ['我的界線被踩到了', '我需要被聽見', '我需要先離開現場，冷靜一下']) },
      { id: 'l3', kind: 'bubble', icon: '✉️', x: Q8[4][0], z: Q8[4][1], prompt: '「霧」雲寄來一封信，上面寫著…', opts: LT('💌', 'fog', ['我需要更多資訊', '我不想一次決定所有事', '我需要有人陪我一起看']) },
      { id: 'l4', kind: 'bubble', icon: '✉️', x: Q8[5][0], z: Q8[5][1], prompt: '「陰天」雲寄來一封信，上面寫著…', opts: LT('💌', 'cloudy', ['我需要慢下來', '我還沒想清楚', '我有點累了，想休息'])
    }] });
  Cc(20, { kicker: '🃏 生氣卡', sub: '翻過來看看，哪一個最接近？', task: 'pick', need: 4, quest: '翻開生氣卡，看看背面藏著什麼',
    start: { sky: '#6a5a92', fog: '#9488bf', sun: ['#e6d0ff', 0.7], hemi: 0.85, fx: 'none' },
    story: '生氣常常像一張卡片的正面，又大又紅。可是翻到背面，常常寫著別的心情。',
    goal: '找到城裡的 4 張生氣卡，翻過來看看，生氣的背面可能藏著什麼。',
    star2: '翻開 4 張生氣卡', hello: '生氣不是壞東西，它常常在保護更柔軟的心情。我們去翻翻看。',
    question: '最近一次生氣時，背面藏著的是什麼心情？', extraQ: '如果把背面的心情說出來，對方會聽見什麼不一樣的東西？',
    spots: [
      { id: 'c1', kind: 'item', icon: '🃏', x: Q8[0][0], z: Q8[0][1], prompt: '「你怎麼又遲到了！」——生氣的背面，可能是？', opts: [{ t: '擔心你路上出事', e: 'fog', ic: '😟' }, { t: '覺得自己不被重視', e: 'rainy', ic: '💧' }, { t: '累了，沒力氣再等', e: 'cloudy', ic: '😮‍💨' }] },
      { id: 'c2', kind: 'item', icon: '🃏', x: Q8[1][0], z: Q8[1][1], prompt: '孩子又把房間弄得一團亂——生氣的背面，可能是？', opts: [{ t: '累壞了，需要休息', e: 'cloudy', ic: '😮‍💨' }, { t: '擔心他學不會負責', e: 'fog', ic: '😟' }, { t: '覺得自己的努力都白費了', e: 'rainy', ic: '💧' }] },
      { id: 'c3', kind: 'item', icon: '🃏', x: Q8[2][0], z: Q8[2][1], prompt: '同事搶走了你的功勞——生氣的背面，可能是？', opts: [{ t: '覺得不公平、很委屈', e: 'rainy', ic: '💧' }, { t: '擔心被主管看輕', e: 'fog', ic: '😟' }, { t: '希望自己的努力被看見', e: 'cloudy', ic: '🙋' }] },
      { id: 'c4', kind: 'item', icon: '🃏', x: Q8[3][0], z: Q8[3][1], prompt: '家人沒問你一聲就做了決定——生氣的背面，可能是？', opts: [{ t: '覺得自己被忽略', e: 'rainy', ic: '💧' }, { t: '希望被尊重、被問問看', e: 'cloudy', ic: '🙋' }, { t: '擔心結果會不好', e: 'fog', ic: '😟' }] }
    ] });
  Cc(21, { task: 'game', game: 'comfort', need: 1, stationName: '雨精靈的家',
    start: { sky: '#5f6f94', fog: '#8796b4', sun: ['#d8e4f0', 0.5], hemi: 0.85, fx: 'rain' },
    story: '城裡有一隻雨精靈，最近一直在下雨。它不需要被修好，只是需要有人陪。',
    goal: '到雨精靈的家，試試看幾種陪伴的方式，找到它最喜歡的那一種。',
    star2: '試 3 種陪伴，找到它最喜歡的', hello: '悲傷的時候，比起被叫「不要哭」，更需要有人在旁邊。我們去陪陪雨精靈。',
    question: '你難過的時候，最希望別人怎麼陪你？', extraQ: '你可以把這種陪伴，先送給自己嗎？要怎麼做？',
    spots: [{ id: 'rain', kind: 'station', icon: '🌧️', x: CS.x, z: CS.z }] });
  const WORRY = [{ t: '我可以做點什麼', ic: '🛠️', e: 'sunny' }, { t: '我控制不了，先放下', ic: '🍃', e: 'cloudy' }, { t: '還不確定，先觀察看看', ic: '🔭', e: 'fog' }];
  Cc(22, { kicker: '❓ 擔心雲', sub: '這個擔心，你覺得是哪一種？', task: 'pick', need: 6, quest: '把擔心雲分類：能做點什麼，還是控制不了',
    start: { sky: '#7d84a8', fog: '#a3a8c4', sun: ['#eeeeff', 0.65], hemi: 0.9, fx: 'none' },
    story: '焦慮像一張還沒發生的天氣預報，一直說「明天可能會下大雨」。',
    goal: '找到 6 朵擔心雲，把每一個擔心分類：我能做點什麼？還是控制不了？',
    star2: '分類 6 個擔心', hello: '擔心的雲很多，不用一次全部處理。先分清楚哪些是你能做點什麼的。',
    question: '在你分類的擔心裡，有哪一件事是你今天就能做一小步的？', extraQ: '對那些控制不了的擔心，你想對自己說什麼？',
    spots: ['明天的報告會不會被罵？', '家人的身體健康', '下個月的帳單', '別人會怎麼看我', '週末會不會下雨', '考試或面試的結果']
      .map((t, i) => ({ id: 'w' + i, kind: 'item', icon: '❓', x: Q8[i][0], z: Q8[i][1], prompt: '擔心：「' + t + '」', opts: WORRY, noVote: true })) });
  Cc(23, { task: 'game', game: 'compass', need: 1, stationName: '需要羅盤',
    story: '在天空之城的中央，有一座需要羅盤。它的指針，會指向你心裡真正想要的東西。',
    goal: '到需要羅盤前，轉動指針，找到此刻你最需要的是什麼。',
    star2: '用羅盤找到自己的需要', hello: '情緒背後，常常藏著一個需要。去羅盤那裡找找看。',
    question: '羅盤指向的這個需要，你最近有照顧到它嗎？', extraQ: '誰或什麼，可以幫你滿足這個需要？',
    spots: [{ id: 'compass', kind: 'station', icon: '🧭', x: CS.x, z: CS.z }] });
  Cc(24, { task: 'game', game: 'skills', need: 1, stationName: '轉晴練習台',
    start: { sky: '#4d5079', fog: '#62668c', sun: ['#c9c6ff', 0.35], hemi: 0.75, fx: 'storm' },
    story: '天空又打雷了。這一次，你手上有幾張照顧自己的技能卡。',
    goal: '到轉晴練習台，選 3 張技能卡實際做一做，看看天氣怎麼變。',
    star2: '做完 3 張技能卡', hello: '轉晴不是把烏雲趕走，而是找到陪自己度過的方法。去練習台試試看。',
    question: '哪一張技能卡最適合你？什麼時候你會想用它？', extraQ: '還有什麼是你自己發明、很有用的「轉晴技能」？',
    spots: [{ id: 'skills', kind: 'station', icon: '🌤️', x: CS.x, z: CS.z }] });
  Cc(25, { task: 'pick', need: 3, quest: '走到每個人旁邊，預報他和你的天氣',
    story: '每個人頭上都有自己的天氣。有時候，我們會把別人的雷雨，當成是自己做錯了什麼。',
    goal: '走到同事、家人、朋友的身邊，猜猜他們今天的天氣，也看看和他們在一起時自己的天氣。',
    star2: '完成 3 個人的天氣預報', hello: '別人的天氣，不一定是因為你。我們來練習分清楚。',
    question: '有沒有一個人的天氣，常常影響你的天氣？', extraQ: '下次他是雷雨時，你可以怎麼照顧自己的天氣？',
    spots: [['👔', '同事'], ['👨‍👩‍👧', '家人'], ['🧑‍🤝‍🧑', '朋友']].map((a, i) => ({ id: 'pp' + i, kind: 'post', icon: a[0], x: Q8[[0, 1, 4][i]][0], z: Q8[[0, 1, 4][i]][1], prompt: a[1], pair: true })) });
  Cc(26, { task: 'game', game: 'rx', need: 1, stationName: '晴天藥草櫃',
    start: { sky: '#8fb5e0', fog: '#c6d8f0', sun: ['#fff3d6', 1.1], hemi: 1.0, fx: 'none' },
    story: '天空之城的藥草櫃裡，收著很多照顧自己的小方法。今天，要替自己開一張處方。',
    goal: '到晴天藥草櫃，從抽屜裡挑 3 個照顧自己的方法，開出你的晴天處方籤。',
    star2: '開出一張晴天處方籤', hello: '每個人的晴天處方都不一樣。挑你真的做得到的就好。',
    question: '這張處方裡，你最想先試哪一個？打算什麼時候做？', extraQ: '如果有人陪你一起做，你會想找誰？',
    spots: [{ id: 'rx', kind: 'station', icon: '🌿', x: CS.x, z: CS.z }] });
  Cc(27, { task: 'memory', need: 8, chapterEnd: 'C',
    story: '旅程走到了最後。訊息塔的頂端亮起光，記憶石從城裡各處浮了出來。',
    goal: '收集 8 顆記憶石，再到訊息塔打開「我的生命氣象報告」，播報你這段旅程的天氣。',
    star2: '收集 8 顆記憶石', hello: '這是最後一關了！把篇章 C 的記憶石找回來，我們一起看看整段旅程。',
    question: '回頭看這整段旅程，你最想對自己說什麼？', extraQ: '接下來的日子，你想怎麼繼續照顧自己的天氣？',
    spots: Q8.map((p, i) => ({ id: 'sc' + (i + 1), kind: 'stone', x: p[0], z: p[1], level: 19 + i, label: String(19 + i) })) });
  root.WXD_READY = true;

  root.WXD = { EMO, START_SKY, BODY, NEEDS, CARES, MODES, SPIRITS, CHAPTERS, LEVELS, emo: id => EMO.find(e => e.id === id), body: id => BODY.find(b => b.id === id) };
})(window);
