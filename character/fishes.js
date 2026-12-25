/*!
 * fishes.js — 魚種資料表（釣魚、背包、圖鑑、商店收購共用；模型外形由 js/FishModels.js 產生）
 *   id 道具 id、rar 稀有度 1～4、cm [最小, 最大]、w 出現權重（同一地點一起比）、sell 收購價
 *   at 出現地點：pool 練習場釣魚池、brook 竹林溪澗、river 3D 學院河流、pond 3D 學院池塘；tree 世界樹池塘、night 夜晚；"*" 到處都有
 *   free：保育類，釣到就放生（只記圖鑑與最大尺寸）
 *   新增魚種：加一筆資料，再用 tools 產生 bag/fish/<key>.png 圖示
 */
(function (w) {
  "use strict";
  var DF = function (a, h, l) { return [[a, h * 0.8], [a - l * 0.25, h + 0.075], [a - l * 0.9, h + 0.02], [a - l, h * 0.75]]; };            // 一般背鰭
  var AF = function (a, h, l) { return [[a, -h * 0.8], [a - l * 0.35, -h - 0.075], [a - l, -h - 0.03], [a - l, -h * 0.6]]; };           // 一般臀鰭
  var PC = [[0, 0], [-0.03, 0.08], [-0.13, 0.12], [-0.1, 0.03]];                                                                       // 一般胸鰭
  var L = [
    { key: "crucian", id: "f_crucian", name: "鯽魚", rar: 1, cm: [12, 24], w: 26, sell: 3, at: "*", desc: "安靜的小魚。耐心等待，牠就會來。",
      m: { body: { h: 0.17, b: 0.15, w: 0.085, pk: 0.6, nose: 0.16, ped: 0.27 }, col: [0x6f7d68, 0x9fab93, 0xe9e5cf], pat: [["scale", 0x5f6d5a, 62, 0.35]], fin: [0x7b8871, 0xa9b39b], tail: ["fork", 0.2, 0.17], fins: [DF(0.2, 0.15, 0.34), AF(-0.1, 0.1, 0.13)], pair: [{ at: [0.26, -0.05], p: PC }, { at: [0.08, -0.12], p: PC, tilt: 1.1 }] } },
    { key: "trout", id: "f_trout", name: "鱒魚", rar: 2, cm: [20, 42], w: 18, sell: 5, at: "*", desc: "喜歡清涼的溪水，總是逆著水流往前游。",
      m: { body: { h: 0.115, b: 0.11, w: 0.075, pk: 0.58, nose: 0.2, ped: 0.36 }, col: [0x5b7a66, 0xa8b49a, 0xf2e6d2], pat: [["line", 0xe58f86, 0, 0.2], ["spots", 0x2f4038, 46, 0.014, -0.1]], fin: [0x7d9382, 0xd8a98c], tail: ["cut", 0.17, 0.13], fins: [DF(0.12, 0.105, 0.17), [[-0.19, 0.04], [-0.22, 0.1], [-0.27, 0.09], [-0.24, 0.035]], AF(-0.12, 0.07, 0.11)], pair: [{ at: [0.28, -0.05], p: PC }, { at: [0.0, -0.095], p: PC, tilt: 1.1 }] } },
    { key: "koi", id: "f_koi", name: "錦鯉", rar: 3, cm: [25, 55], w: 12, sell: 8, at: "*", desc: "橘白相間的花紋，每一條都不一樣，就像每一個人。",
      m: { body: { h: 0.14, b: 0.13, w: 0.1, pk: 0.62, nose: 0.2, ped: 0.3 }, col: [0xfffaf0, 0xfff6ea, 0xffffff], pat: [["patch", 0xf0662c, 9, 0.05, 0.4]], fin: [0xfff1e2, 0xffd2b0], tail: ["fork", 0.21, 0.16], fins: [DF(0.18, 0.13, 0.3), AF(-0.1, 0.09, 0.12)], pair: [{ at: [0.28, -0.07], p: PC }, { at: [0.05, -0.11], p: PC, tilt: 1.1 }], ex: [["barbel", 1, 0.09, 0xf0a878]] } },
    { key: "gold", id: "f_gold", name: "黃金魚", rar: 4, cm: [15, 30], w: 7, sell: 20, at: "*", spark: 1, desc: "閃著金光的稀有小魚，遇見牠的人會有好心情。",
      m: { body: { h: 0.16, b: 0.15, w: 0.09, pk: 0.6, nose: 0.18, ped: 0.28 }, col: [0xf0a818, 0xffcf3f, 0xfff0a8], pat: [["scale", 0xd98a10, 58, 0.4]], fin: [0xf3b02a, 0xffe69a], metal: 0.35, rough: 0.28, glow: [0xffb520, 0.18], tail: ["lyre", 0.22, 0.17], fins: [DF(0.2, 0.14, 0.32), AF(-0.1, 0.1, 0.14)], pair: [{ at: [0.27, -0.06], p: PC }, { at: [0.07, -0.12], p: PC, tilt: 1.1 }] } },
    // 練習場釣魚池
    { key: "loach", id: "f_loach", name: "泥鰍", rar: 1, cm: [8, 20], w: 24, sell: 3, at: ["pool"], desc: "滑溜溜的，喜歡躲在泥巴裡。看不見的時候，也在慢慢長大。",
      m: { body: { h: 0.062, b: 0.055, w: 0.05, pk: 0.72, nose: 0.4, ped: 0.6, wave: [0.045, 6.5] }, col: [0x6a5233, 0xa98a58, 0xe6d3a6], pat: [["spots", 0x4b3820, 40, 0.017, -0.3]], fin: [0x93764a, 0xc9ab77], tail: ["round", 0.12, 0.07], fins: [[[0.0, 0.05], [-0.04, 0.11], [-0.1, 0.09], [-0.09, 0.045]], [[-0.16, -0.04], [-0.19, -0.09], [-0.24, -0.08], [-0.23, -0.035]]], pair: [{ at: [0.32, -0.03], p: [[0, 0], [-0.02, 0.05], [-0.08, 0.07], [-0.06, 0.02]] }], eye: [0.42, 0.028, 0.014], ex: [["barbel", 3, 0.08, 0xa98a58]] } },
    { key: "tilapia", id: "f_tilapia", name: "吳郭魚", rar: 1, cm: [15, 35], w: 22, sell: 4, at: ["pool"], desc: "適應力很強，到哪裡都能好好生活。",
      m: { body: { h: 0.2, b: 0.165, w: 0.08, pk: 0.64, nose: 0.2, ped: 0.27 }, col: [0x55606a, 0x8c979c, 0xd7d6cc], pat: [["bars", 0x46525c, 7, 0.35, 0, 0, 0.55], ["head", 0x6f7d84, 0.82]], fin: [0x5a6670, 0xc98a7a], tail: ["cut", 0.17, 0.14], fins: [{ s: 1 }, AF(-0.06, 0.13, 0.18)], pair: [{ at: [0.24, -0.05], p: PC }, { at: [0.12, -0.15], p: PC, tilt: 1.1 }] } },
    // 竹林溪澗
    { key: "minnow", id: "f_minnow", name: "溪哥", rar: 1, cm: [8, 16], w: 24, sell: 3, at: ["brook"], desc: "成群在溪裡穿梭，有同伴就不害怕。",
      m: { body: { h: 0.105, b: 0.1, w: 0.06, pk: 0.6, nose: 0.14, ped: 0.32 }, col: [0x4c7f8c, 0x9fd0cf, 0xf4f4ea], pat: [["bars", 0x3f9aa8, 8, 0.45, 0, 0, 0.7], ["line", 0xf29a7c, -0.25, 0.14]], fin: [0xe9a07f, 0xffd9b8], tail: ["fork", 0.19, 0.14], fins: [DF(0.06, 0.1, 0.14), [[-0.08, -0.07], [-0.13, -0.19], [-0.24, -0.15], [-0.22, -0.05]]], pair: [{ at: [0.27, -0.04], p: PC }] } },
    { key: "ayu", id: "f_ayu", name: "香魚", rar: 2, cm: [15, 28], w: 16, sell: 6, at: ["brook"], desc: "身上有淡淡的瓜果香，只住在乾淨的溪水裡。",
      m: { body: { h: 0.095, b: 0.09, w: 0.058, pk: 0.58, nose: 0.16, ped: 0.34 }, col: [0x6d7d44, 0xc3c78a, 0xf7f3dc], pat: [["spots", 0xf2c12e, 1, 0.05, 0.1, 7]], fin: [0xc6b45c, 0xf3dc86], tail: ["fork", 0.18, 0.13], fins: [[[0.1, 0.075], [0.06, 0.2], [-0.02, 0.17], [-0.04, 0.075]], [[-0.2, 0.035], [-0.22, 0.085], [-0.27, 0.075], [-0.25, 0.03]], AF(-0.08, 0.065, 0.16)], pair: [{ at: [0.27, -0.04], p: PC }] } },
    { key: "kuhua", id: "f_kuhua", name: "苦花", rar: 2, cm: [18, 40], w: 13, sell: 7, at: ["brook"], desc: "喜歡急流，翻身時銀光一閃。越是湍急，越是堅定。",
      m: { body: { h: 0.12, b: 0.115, w: 0.08, pk: 0.6, nose: 0.24, ped: 0.34 }, col: [0x47564f, 0xc3ccc8, 0xf8f8f2], metal: 0.4, rough: 0.25, pat: [["scale", 0x8e9c98, 56, 0.45]], fin: [0x6f7c76, 0xb9c2bb], tail: ["fork", 0.21, 0.16], fins: [DF(0.12, 0.11, 0.18), AF(-0.12, 0.075, 0.1)], pair: [{ at: [0.27, -0.05], p: PC }, { at: [0.03, -0.1], p: PC, tilt: 1.1 }] } },
    { key: "masu", id: "f_masu", name: "櫻花鉤吻鮭", rar: 4, cm: [20, 35], w: 3, sell: 0, free: 1, spark: 1, at: ["brook"], desc: "台灣的國寶魚，住在高山冰涼乾淨的溪流裡，數量很少，要好好保護。",
      m: { body: { h: 0.12, b: 0.115, w: 0.072, pk: 0.58, nose: 0.2, ped: 0.35 }, col: [0x5d6f63, 0xd9cdb2, 0xfdf6ea], pat: [["ovals", 0x5a6b70, 9], ["spots", 0x2d3732, 26, 0.013, 0.35], ["line", 0xf2a7a0, -0.35, 0.16, 0, 0, 0.6]], fin: [0xb59c7c, 0xf0b9a0], tail: ["cut", 0.17, 0.135], fins: [DF(0.12, 0.11, 0.17), [[-0.19, 0.045], [-0.22, 0.105], [-0.27, 0.09], [-0.24, 0.035]], AF(-0.12, 0.075, 0.11)], pair: [{ at: [0.28, -0.05], p: PC }, { at: [0.0, -0.1], p: PC, tilt: 1.1 }] } },
    // 3D 學院河流
    { key: "carp", id: "f_carp", name: "鯉魚", rar: 1, cm: [30, 65], w: 22, sell: 5, at: ["river"], desc: "力氣很大，傳說躍過龍門就會變成龍。",
      m: { body: { h: 0.165, b: 0.13, w: 0.1, pk: 0.62, nose: 0.2, ped: 0.28 }, col: [0x6b5126, 0xb08a48, 0xeed9a0], pat: [["scale", 0x5b4218, 54, 0.6]], fin: [0x8a5f2e, 0xc9814a], tail: ["fork", 0.21, 0.17], fins: [DF(0.18, 0.15, 0.36), AF(-0.12, 0.09, 0.11)], pair: [{ at: [0.28, -0.07], p: PC }, { at: [0.05, -0.11], p: PC, tilt: 1.1 }], ex: [["barbel", 2, 0.09, 0xb08a48]] } },
    { key: "catfish", id: "f_catfish", name: "鯰魚", rar: 2, cm: [30, 80], w: 14, sell: 8, at: ["river"], desc: "靠長長的鬍鬚在黑暗中找路。眼睛看不清楚時，就用心感覺。",
      m: { body: { h: 0.095, b: 0.12, w: 0.125, pk: 0.8, nose: 0.55, ped: 0.22, sharp: 1.3 }, col: [0x3f4038, 0x6b6a58, 0xe5dfc6], rough: 0.25, pat: [["patch", 0x4a4a3d, 14, 0.25, 1]], fin: [0x4e4e42, 0x77755f], tail: ["round", 0.14, 0.085], fins: [[[0.12, 0.08], [0.1, 0.16], [0.05, 0.15], [0.05, 0.075]], [[0.02, -0.09], [-0.1, -0.17], [-0.3, -0.11], [-0.35, -0.03]]], pair: [{ at: [0.27, -0.06], p: PC, tilt: 0.3 }], eye: [0.4, 0.05, 0.016], ex: [["barbel", 1, 0.34, 0x3f4038], ["barbel", 2, 0.15, 0x6b6a58]] } },
    { key: "grass", id: "f_grass", name: "草魚", rar: 2, cm: [45, 100], w: 12, sell: 9, at: ["river"], desc: "愛吃水草的大個子，溫和又有力量。",
      m: { body: { h: 0.112, b: 0.108, w: 0.09, pk: 0.62, nose: 0.3, ped: 0.38 }, col: [0x5f7748, 0xa9b98a, 0xf0efd8], pat: [["scale", 0x5a6f46, 50, 0.6]], fin: [0x7c8d64, 0xb0bb96], tail: ["fork", 0.2, 0.15], fins: [DF(0.06, 0.1, 0.13), AF(-0.17, 0.07, 0.09)], pair: [{ at: [0.28, -0.06], p: PC }, { at: [0.02, -0.1], p: PC, tilt: 1.1 }] } },
    // 3D 學院池塘
    { key: "goldfish", id: "f_goldfish", name: "小金魚", rar: 1, cm: [6, 15], w: 22, sell: 4, at: ["pond"], desc: "圓滾滾的身體、輕飄飄的尾巴，慢慢游也很美。",
      m: { body: { h: 0.2, b: 0.21, w: 0.15, pk: 0.55, nose: 0.2, ped: 0.2 }, col: [0xe84a1c, 0xff7a2e, 0xffd9a0], pat: [["scale", 0xd23c10, 50, 0.3]], fin: [0xff7a34, 0xffe0c4], tail: ["veil", 0.3, 0.2, null, null, 2], fins: [[[0.16, 0.16], [0.12, 0.34], [-0.02, 0.3], [-0.14, 0.2], [-0.12, 0.12]], AF(-0.12, 0.14, 0.1)], pair: [{ at: [0.24, -0.08], p: PC }, { at: [0.08, -0.18], p: PC, tilt: 1.1 }], eye: [0.36, 0.05, 0.042] } },
    { key: "guppy", id: "f_guppy", name: "大肚魚", rar: 1, cm: [3, 6], w: 24, sell: 2, at: ["pond"], desc: "小小一隻，圓圓的肚子，會幫忙吃掉蚊子的幼蟲。",
      m: { body: { h: 0.115, b: 0.18, w: 0.1, pk: 0.52, nose: 0.14, ped: 0.24 }, col: [0x7c8468, 0xbfc4a4, 0xf6f1da], fin: [0xb8bd9f, 0xe2e4cf], tail: ["round", 0.17, 0.11], fins: [[[-0.02, 0.1], [-0.05, 0.17], [-0.12, 0.15], [-0.11, 0.075]], [[-0.1, -0.11], [-0.14, -0.18], [-0.2, -0.14], [-0.18, -0.07]]], pair: [{ at: [0.24, -0.03], p: PC }], eye: [0.37, 0.035, 0.045] } },
    { key: "lotus", id: "f_lotus", name: "蓮花魚", rar: 3, cm: [15, 32], w: 9, sell: 12, at: ["pond"], desc: "鰭像盛開的蓮花。從泥裡來，也能開得乾淨又美麗。",
      m: { body: { h: 0.14, b: 0.13, w: 0.09, pk: 0.62, nose: 0.18, ped: 0.26 }, col: [0xf28db0, 0xffc6d6, 0xfff5ee], pat: [["rear", 0xf06f9e, 0.35]], fin: [0xffe3ea, 0xf0709f], tail: ["veil", 0.26, 0.19, 0xffe3ea, 0xf0709f], petals: 1, fins: [], pair: [{ at: [0.25, -0.05], p: [[0, 0], [-0.02, 0.12], [-0.12, 0.21], [-0.15, 0.1], [-0.08, 0.02]], tilt: 0.4 }, { at: [0.06, -0.1], p: [[0, 0], [-0.02, 0.1], [-0.1, 0.17], [-0.12, 0.08], [-0.06, 0.01]], tilt: 1.0 }] } },
    { key: "paradise", id: "f_paradise", name: "蓋斑鬥魚", rar: 3, cm: [5, 10], w: 9, sell: 10, at: ["pond"], desc: "紅藍相間的條紋，飄逸的長鰭。個子小，勇氣很大。",
      m: { body: { h: 0.13, b: 0.125, w: 0.07, pk: 0.6, nose: 0.14, ped: 0.45 }, col: [0x3a6d8c, 0x2f8fc0, 0x8fc4d8], pat: [["bars", 0xd8432c, 8, 0.0, 0, 0.8]], fin: [0x2f7fb4, 0xe2533a], tail: ["lyre", 0.27, 0.19, 0xd8432c, 0xf08a5a], fins: [[[0.16, 0.115], [0.0, 0.2], [-0.2, 0.24], [-0.42, 0.21], [-0.3, 0.1], [-0.28, 0.055]], [[0.12, -0.115], [-0.05, -0.2], [-0.22, -0.24], [-0.42, -0.2], [-0.3, -0.1], [-0.28, -0.05]]], pair: [{ at: [0.24, -0.03], p: PC }, { at: [0.16, -0.12], p: [[0, 0], [-0.04, 0.06], [-0.2, 0.16], [-0.06, 0.02]], tilt: 1.2 }] } }
  ];
  L.forEach(function (f) {                                 // 需要計算的鰭
    var i, z;
    if (f.key === "tilapia") { z = [[0.22, 0.17]]; for (i = 0; i < 9; i++) { z.push([0.2 - i * 0.045, 0.275 - i * 0.004]); z.push([0.18 - i * 0.045, 0.235 - i * 0.005]); } z.push([-0.27, 0.22], [-0.25, 0.06]); z.sharp = true; f.m.fins[0] = z; }
    if (f.m.petals) { for (i = 0; i < 5; i++) { var a = 0.2 - i * 0.1, t = 1.9 + i * 0.16; f.m.fins.push([[a, 0.1], [a + Math.cos(t - 0.35) * 0.12, 0.09 + Math.sin(t - 0.35) * 0.12], [a + Math.cos(t) * 0.24, 0.09 + Math.sin(t) * 0.2], [a + Math.cos(t + 0.4) * 0.12, 0.08 + Math.sin(t + 0.4) * 0.11]]); } f.m.fins.push([[-0.05, -0.1], [-0.1, -0.22], [-0.22, -0.24], [-0.2, -0.07]]); }
  });
  var PLACE = { pool: "釣魚池", brook: "竹林溪澗", river: "學院河流", pond: "學院池塘", tree: "世界樹池塘", night: "夜晚的水域" };
  w.MFFishes = { list: L, places: PLACE, by: function (id) { return L.filter(function (f) { return f.id === id; })[0]; }, 
    /** 某地點會釣到的魚；night＝夜晚（月光魚），當月的月光魚機率 ×5 */
    at: function (p, night) { var mo = new Date().getMonth() + 1; return L.filter(function (f) { return f.at === "*" || f.at.indexOf(p) >= 0 || night && f.at.indexOf("night") >= 0; }).map(function (f) { return { f: f, w: f.month === mo ? f.w * 5 : f.w }; }); } };
})(window);
