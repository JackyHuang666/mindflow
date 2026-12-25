/*!
 * chairs.js — 椅子資料表（釣魚椅、世界樹辦公椅；之後商店賣的造型椅也加在這裡）
 *
 * 新增一張椅子＝加一筆資料，坐姿、腿的位置、防穿圖都由 js/SitPose.js 依這些尺寸自動計算：
 *   name   顯示名稱
 *   glb    模型（相對 character/），rotY 轉到「正面朝 +Z」要轉多少；場景內建的椅子不用填
 *   seat   椅面：front 前緣 z、top 前緣高度、slope 往後每公尺升高多少（躺椅往後是低的就填負值）
 *   back   椅背正面：在高度 y 的地方 z 是多少，slope 每升高 1 公尺 z 改變多少（往後倒＝負值）
 *   side   兩側扶手（或骨架）內側到中線的距離；arm 扶手高度
 *   fit    隨身椅專用：[最小, 最大] 縮放，依角色小腿長度自動選，讓腳踩得到地；wide 寬度再乘多少
 *   shop   商店用：price 價格、free＝免費內建（商店功能完成後使用）
 * 單位公尺、原點在椅子正中央的地面、+Z 是坐著面對的方向。
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {};
  NS.Chairs = {
    fishing: {
      name: "原木釣魚椅", desc: "每個人都有的第一張釣魚椅。", glb: "models/props/fishing_chair.glb?v=1", rotY: -Math.PI / 2,
      seat: { front: 0.48, top: 0.365, slope: 0.12 }, back: { y: 0.5, z: -0.15, slope: -0.62 }, side: 0.235, arm: 0.5,
      fit: [0.58, 0.72], wide: 1.25, shop: { free: true }
    },
    // 商店的造型椅（釣魚用）：build＝模型由 js/ChairModels.js 產生；xp＝釣魚經驗值加成的比例、price 智慧幣
    mushroom: { name: "蘑菇椅", build: 1, desc: "軟軟的紅傘，坐下來像走進童話森林。", seat: { front: 0.4, top: 0.37, slope: 0 }, back: { y: 0.6, z: -0.23, slope: -0.2 }, side: 0.4, arm: 0.3, fit: [0.58, 0.74], wide: 1.1, xp: 0.2, shop: { price: 300 } },
    lotus: { name: "荷葉椅", build: 1, desc: "一片捲起來的大荷葉，涼涼的，適合慢慢呼吸。", seat: { front: 0.4, top: 0.365, slope: 0 }, back: { y: 0.6, z: -0.22, slope: -0.3 }, side: 0.4, arm: 0.3, fit: [0.58, 0.74], wide: 1.1, xp: 0.35, shop: { price: 450 } },
    shell: { name: "貝殼椅", build: 1, desc: "珍珠坐墊和粉紅大貝殼，聽得見海的聲音。", seat: { front: 0.38, top: 0.37, slope: 0 }, back: { y: 0.5, z: -0.19, slope: -0.2 }, side: 0.4, arm: 0.3, fit: [0.58, 0.74], wide: 1.1, xp: 0.5, shop: { price: 600 } },
    moon: { name: "月亮椅", build: 1, desc: "坐在彎彎的月亮上，把今天的心事交給夜空。", seat: { front: 0.4, top: 0.385, slope: -0.02 }, back: { y: 0.5, z: -0.24, slope: -0.25 }, side: 0.4, arm: 0.3, fit: [0.56, 0.72], wide: 1.1, xp: 0.8, shop: { price: 900 } },
    // 世界樹的辦公椅（模型在 world-tree-hall*.js，尺寸改了要一起改）
    office_leather: { name: "委員皮椅", seat: { front: 0.27, top: 0.52, slope: 0 }, back: { y: 0.52, z: -0.17, slope: -0.13 }, side: 0.235, arm: 0.67 },
    office_mesh: { name: "網背辦公椅", seat: { front: 0.24, top: 0.51, slope: 0 }, back: { y: 0.6, z: -0.2, slope: -0.14 }, side: 0.24, arm: 0.66 },
    office_box: { name: "會議椅", seat: { front: 0.28, top: 0.525, slope: 0 }, back: { y: 0.86, z: -0.205, slope: -0.12 }, side: 0.27, arm: 0.63 },
    lounge: { name: "訪談單人沙發", seat: { front: 0.37, top: 0.485, slope: 0 }, back: { y: 0.6, z: -0.2, slope: -0.12 }, side: 0.33, arm: 0.6 },
    cocreate: { name: "共創椅", seat: { front: 0.26, top: 0.505, slope: 0 }, back: { y: 0.6, z: -0.215, slope: -0.16 }, side: 0.29, arm: 0.6 },
    pod: { name: "討論座艙", seat: { front: 0.36, top: 0.47, slope: 0 }, back: { y: 0.6, z: -0.22, slope: 0 }, side: 0.4, arm: 0.3 },
    sofa: { name: "弧形沙發", seat: { front: 0.32, top: 0.46, slope: 0 }, back: { y: 0.6, z: -0.26, slope: -0.1 }, side: 0.4, arm: 0.3 }
  };
})(window);
