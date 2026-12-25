/*!
 * MFGear — 釣竿與魚餌的資料（商店、背包、釣魚共用）
 *   rods：wide＝綠色區間加寬的比例、look＝外觀（paint 握把/竿身/飾環/竿尖、reel 捲線器、charm 竿尖吊飾；畫法在 js/Fishing.js 的 setRod）、shop.price 智慧幣
 *   baits：放在背包（bag/bag.js 的 ITEMS），魚咬鉤時用掉 1 個。wait＝等待時間倍率、rare＝稀有魚機率倍率、top＝傳說魚機率倍率、bob＝浮標顏色；pack 一次買幾個、price 整包價格
 */
(function (w) {
  "use strict";
  w.MFGear = {
    rodDef: "bamboo",
    rods: {
      bamboo: { name: "竹釣竿", desc: "每個人都有的第一支釣竿。", wide: 0, shop: { free: true }, look: { paint: [0x5a3520, 0xd9a45c, 0xb23a2e, 0xd9a45c], reel: 0x4a5560 } },
      maple: { name: "楓葉釣竿", desc: "秋天的楓木做成，握起來暖暖的。", wide: 0.15, shop: { price: 400 }, look: { paint: [0x6b2f1c, 0xc8622d, 0xffc24a, 0xf08a3c], reel: 0xb8752e, charm: "leaf" } },
      coral: { name: "珊瑚釣竿", desc: "海裡撿來的珊瑚，帶著淡淡的珍珠光。", wide: 0.3, shop: { price: 900 }, look: { paint: [0xfff1ea, 0xff8f86, 0x57c9c4, 0xffc9bd], reel: 0x57c9c4, charm: "pearl", fat: 1.12 } },
      star: { name: "星光釣竿", desc: "夜空的顏色，竿尖掛著一顆會發亮的星星。", wide: 0.45, shop: { price: 1800 }, look: { paint: [0x26306e, 0x5a6fe0, 0xffd45e, 0xc9b8ff], reel: 0xffd45e, charm: "star", glow: 0.35, fat: 1.12 } }
    },
    baits: {
      b_scent: { name: "香香餌", rar: 1, desc: "香香甜甜，魚很快就會靠過來，等待時間大約減半。", wait: 0.45, bob: 0xff7fb0, pack: 5, price: 10, img: "bag/baits/scent.svg" },
      b_star: { name: "星星餌", rar: 3, desc: "閃閃發亮，稀有的魚更容易出現。", rare: 2.5, top: 4, bob: 0xffc93c, pack: 5, price: 30, img: "bag/baits/star.svg" }
    }
  };
})(window);
