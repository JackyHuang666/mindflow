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
    goal: '走到雲朵下方觀測它們，再到觀星台的望遠鏡，選出今天心裡的天氣。',
    question: '如果把今天的天氣預報給朋友聽，你會怎麼說？',
    extraQ: '這種天氣最近常出現嗎？通常在什麼時候？',
    star2: '觀測全部 6 種雲',
    clouds: { sunny: [1.7, 2.1], cloudy: [-1.9, 1.7], rainy: [-3.9, -0.3], storm: [0.3, -0.9], fog: [-0.9, -3.5], rainbow: [3.7, -0.1] }
  });

  root.WXD = { EMO, START_SKY, BODY, NEEDS, CARES, MODES, SPIRITS, CHAPTERS, LEVELS, emo: id => EMO.find(e => e.id === id), body: id => BODY.find(b => b.id === id) };
})(window);
