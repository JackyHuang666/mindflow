/*!
 * MFGear — 釣竿與魚餌的資料（商店、背包、釣魚共用）
 * 分工（使用者 2026-12-25 決定）：魚餌＝提升稀有魚機率、釣竿＝耐久度（消耗品，可以釣幾次）、釣魚椅＝提升釣魚經驗值（數值在 character/chairs.js 的 xp）
 *   rods：uses＝一支可以釣幾次（每次拉鉤算 1 次；免費的竹釣竿不會壞）、wide＝綠色區間加寬的比例、shop.price 智慧幣、
 *         look＝外觀（paint 握把/竿身/飾環/竿尖、reel 捲線器、charm 竿尖吊飾；畫法在 js/Fishing.js 的 setRod）
 *   baits：放在背包（bag/bag.js 的 ITEMS），魚咬鉤時用掉 1 個。rare＝稀有以上的機率變成幾倍（最高 90%）、top＝稀有以上之中，傳說魚的比重倍率、bob＝浮標顏色；pack 一次買幾個、price 整包價格
 *   fishXp：釣到一條魚的經驗值，依稀有度（普通、少見、稀有、傳說）；每天前 20 條有
 */
(function (w) {
  "use strict";
  w.MFGear = {
    rodDef: "bamboo",
    fishXp: [4, 6, 10, 16], rareMax: 0.9,
    rods: {
      bamboo: { name: "竹釣竿", desc: "每個人都有的第一支釣竿，不會壞。", wide: 0, shop: { free: true }, look: { paint: [0x5a3520, 0xd9a45c, 0xb23a2e, 0xd9a45c], reel: 0x4a5560 } },
      maple: { name: "楓葉釣竿", desc: "秋天的楓木做成，握起來暖暖的。", uses: 60, wide: 0.15, shop: { price: 60 }, look: { paint: [0x6b2f1c, 0xc8622d, 0xffc24a, 0xf08a3c], reel: 0xb8752e, charm: "leaf" } },
      coral: { name: "珊瑚釣竿", desc: "海裡撿來的珊瑚，帶著淡淡的珍珠光。", uses: 180, wide: 0.3, shop: { price: 150 }, look: { paint: [0xfff1ea, 0xff8f86, 0x57c9c4, 0xffc9bd], reel: 0x57c9c4, charm: "pearl", fat: 1.12 } },
      star: { name: "星光釣竿", desc: "夜空的顏色，竿尖掛著一顆會發亮的星星。", uses: 450, wide: 0.45, shop: { price: 300 }, look: { paint: [0x26306e, 0x5a6fe0, 0xffd45e, 0xc9b8ff], reel: 0xffd45e, charm: "star", glow: 0.35, fat: 1.12 } }
    },
    baits: {
      // 代號沿用第一版（香香餌、星星餌），改了會讓玩家已經買的魚餌不見
      b_blood: { name: "紅蟲", rar: 1, desc: "細細小小的紅色幼蟲，小魚大魚都會來嚐一口。", rare: 1.25, top: 1.1, bob: 0xe0303c, pack: 5, price: 5, img: "bag/baits/bloodworm.svg" },
      b_scent: { name: "蚯蚓", rar: 1, desc: "扭來扭去，各種魚都愛吃。", rare: 1.5, top: 1.2, bob: 0xd9776b, pack: 5, price: 10, img: "bag/baits/worm.svg" },
      b_cricket: { name: "蟋蟀", rar: 2, desc: "水邊草叢裡的蟲子，掉進水裡魚就搶著吃。", rare: 2, top: 1.5, bob: 0x9a6233, pack: 5, price: 20, img: "bag/baits/cricket.svg" },
      b_star: { name: "小河蝦", rar: 3, desc: "新鮮的河蝦，稀有的魚最喜歡。", rare: 3, top: 2, bob: 0xffa24a, pack: 5, price: 40, img: "bag/baits/shrimp.svg" },
      b_minnow: { name: "小魚", rar: 4, desc: "銀光閃閃的小魚，深水裡的大魚和傳說中的魚都會被吸引。", rare: 4, top: 2.5, bob: 0x8fbdd6, pack: 5, price: 60, img: "bag/baits/minnow.svg" }
    }
  };
})(window);
