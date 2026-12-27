/*!
 * 技能等級配置（五元素 × 雙招式 × Lv.1～5）— 純資料，程式在 character/js/ElementalSkillVFX.js
 *
 *   elements[元素]：主色、發光色、粒子運動、幾何形態、元素傷害倍率、暴擊率、附加效果；fx: true＝全部等級已做好；[5]＝只有 Lv.5 做好；false＝維持原本特效
 *   orb[等級]：能量球（技能 1）；aoe[等級]：範圍魔法（技能 3）
 *     mult＝傷害倍率（乘在原本的基礎傷害上：能量球 10～30 依蓄力、範圍魔法 25）；critAdd＝暴擊率加成
 *   等級來源：技能樹的元素技能書用技能點升級，存在玩家資料（index.html 的 p.sklv，會同步雲端）；開啟練習場、3D 學院時由主程式寫進 localStorage（storageKey）給遊戲頁讀
 *   points.perLevel＝角色每升 1 級得到的技能點；points.cost[等級]＝升到這一級要花的點數
 *   testKey＝GM 在練習場「技能等級」試看用的等級（sessionStorage，關掉分頁就恢復，不動玩家資料）
 *
 * 最終傷害＝基礎傷害 × 等級倍率 × 元素倍率；暴擊時再 × crit.mult
 */
(function (w) {
  "use strict";
  w.MFCHAR_SKILL_LEVELS = {
    maxLevel: 5,
    storageKey: "mfc.skillLv.v2", testKey: "mfc.skillLv.test",
    points: { perLevel: 1, cost: { 2: 1, 3: 1, 4: 1, 5: 1 } },
    skills: { orb: "fire_charge_ball", aoe: "aoe_area_magic" },     // 招式 ↔ 技能設定檔的 id
    crit: { mult: 1.5 },
    special: { 1: 1, 2: 1.15, 3: 1.35, 4: 1.65, 5: 2 },             // 元素導師特殊技能的傷害倍率：取該元素能量球、範圍魔法兩招等級的平均

    /* 各元素自己的等級名稱與說明（沒列的用下面 orb／aoe 的通用名稱＝地元素） */
    names: {
      light: {
        orb: {
          1: ["光點", "溫潤的白金小光球＋短光尾，命中時落下一道細光"], 2: ["流光", "光球變大、更快，光尾更長，命中綻開一圈光幕"],
          3: ["星輝", "四顆星晶繞著光球轉，命中時地面印出星芒，數道光束落下"], 4: ["聖環星", "星芒法陣起手；太陽光環＋伴隨星晶，命中降下光柱、輕微震動"],
          5: ["曜日聖星", "星芒法陣起手；白金光核拖著三道光流，光環與星晶環繞；命中降下光柱、星光四散"] },
        aoe: {
          1: ["聖印", "單層星芒法陣點亮，中央落下一道聖光"], 2: ["光環", "半徑 +15%，十二芒星法陣，光幕往外擴散、數道光束落下"],
          3: ["聖柱", "雙層星芒亮起，中央降下聖光柱，光羽初現"], 4: ["天光領域", "環境壓暗，空中法陣出現，光柱更粗、周圍光束接連落下"],
          5: ["天啟聖裁", "地面與空中的星芒法陣同時點亮；停頓一瞬後聖光從天而降，光幕往外擴散、周圍光柱接連落下，最後光羽緩緩飄落"] }
      },
      wind: {
        orb: {
          1: ["風團", "旋轉的小風球＋短氣流尾，命中時捲起一道小旋風"], 2: ["疾風", "風球變大、更快，氣流尾更長，命中推開一圈氣流"],
          3: ["刃風", "小風刃繞著風球轉，命中時多道風刃橫掃"], 4: ["雙刃旋風", "風紋法陣起手；風環＋兩片伴隨風刃，命中捲起小龍捲、輕微震動"],
          5: ["裂空風核", "風紋法陣起手；高速旋轉的風核拖著三股氣流、兩片伴隨風刃；命中捲起小龍捲，風刃向外飛散"] },
        aoe: {
          1: ["旋風", "單圈風陣點亮，中央捲起一道小旋風"], 2: ["風環", "半徑 +15%，外圈弧刃法陣，多道旋風接連捲起"],
          3: ["龍捲", "旋風符號亮起，中央拔起龍捲風，落葉被捲上天，風刃初現"], 4: ["狂風領域", "環境壓暗，龍捲風更高，風刃連續橫掃、地面斬痕"],
          5: ["天穹風暴", "風紋法陣點亮、落葉往中心飛旋；停頓一瞬後龍捲風拔地而起，弧形風刃往外橫掃、地面留下斬痕，最後落葉緩緩飄落"] }
      },
      water: {
        orb: {
          1: ["水珠", "晶亮的小水球＋短水尾，命中時濺起一道水花"], 2: ["湧流", "水球變大、更快，水尾更長，命中推開小浪圈"],
          3: ["環珠", "小水珠繞著水球轉，命中時多道水花與浪圈"], 4: ["雙生潮彈", "水紋法陣起手；水環＋兩顆伴隨水珠，命中沖起水柱、輕微震動"],
          5: ["深海潮彈", "水紋法陣起手；流動的水球拖著三股水流、兩顆伴隨水珠；命中水柱沖起、浪圈推開，留下漩渦水面"] },
        aoe: {
          1: ["湧泉", "水圈點亮，中央噴起一道湧泉"], 2: ["漣漪浪", "半徑 +15%，波浪線法陣，中央與周圍噴泉接連噴起，推開低浪"],
          3: ["潮旋", "水之符號亮起，中央捲起水柱，留下漩渦水面"], 4: ["怒潮", "環境壓暗，水柱更高、捲浪更強，周圍 6 道噴泉"],
          5: ["滄海狂瀾", "水紋法陣點亮、水珠往中心捲；停頓一瞬後龍捲水柱沖天，捲浪往外推、周圍水柱接連噴起，最後落雨、水面漩渦退去"] }
      },
      fire: {
        orb: {
          1: ["火種", "翻騰的小火球＋短焰尾，命中時竄起一簇火"], 2: ["流焰", "火球變大、更快，焰尾更長，命中時多簇火焰"],
          3: ["環火", "小火星繞著火球轉，命中時推開一圈火浪"], 4: ["雙子炎彈", "火焰法陣起手；火環＋兩顆伴隨火彈，命中捲起小火漩渦、輕微震動"],
          5: ["炎隕", "火焰法陣起手；翻騰的火球拖著三股烈焰、兩顆伴隨火彈；命中火漩渦沖天、火浪推開，地面留下焦土與餘火"] },
        aoe: {
          1: ["燃地", "單層火圈點亮，中央竄起一道火柱"], 2: ["火環爆", "半徑 +15%，雙三角火陣，中央與周圍火柱接連噴發，推開低矮火浪"],
          3: ["火旋", "火焰符號亮起，中央捲起火漩渦"], 4: ["烈焰風暴", "環境壓暗，火漩渦更高、火浪更強，周圍 6 道火柱"],
          5: ["焚天", "三角火陣點亮、火星往中心捲；停頓一瞬後火漩渦沖天，火浪往外推、周圍火柱接連噴發，留下焦土、餘火與黑煙"] }
      }
    },

    elements: {
      earth: { zh: "地", fx: true, primary: 0xc27a12, emissive: 0xffcf6a, deep: 0x7a4410, rock: 0x8a6a48,
        motion: "下墜", form: "低面數多面體岩石、尖刺", dmg: 1.0, crit: 0.05, effect: "沉重震波（命中時鏡頭震動較明顯）" },
      water: { zh: "水", fx: true, primary: 0x2f8fe0, emissive: 0x7fe8ff, deep: 0x0d3d7a,
        motion: "螺旋上升", form: "流體波紋、水柱、半透明水珠", dmg: 1.0, crit: 0.05, effect: "柔和折射擴散" },
      fire: { zh: "火", fx: true, primary: 0xe8340a, emissive: 0xffa21a, deep: 0x7a1a04,
        motion: "快速竄升", form: "火柱、火星餘燼", dmg: 1.1, crit: 0.08, effect: "爆裂閃光" },
      wind: { zh: "風", fx: true, primary: 0x3fd08a, emissive: 0xd8fff0, deep: 0x1a6a4a,
        motion: "高速旋轉", form: "螺旋氣流帶、弧形風刃", dmg: 0.95, crit: 0.12, effect: "切割軌跡" },
      light: { zh: "光", fx: true, primary: 0xf0c64a, emissive: 0xfffbe6, deep: 0x8a6a20,
        motion: "垂直降臨", form: "幾何星芒、光柱、光羽", dmg: 1.0, crit: 0.1, effect: "高純度光暈" }
    },

    orb: {
      1: { mult: 1.0, size: 0.85, glow: 0.75, trail: 0.6, ribbon: 0, shards: 0, rings: 0, circle: 0, side: 0, hitWave: 0, shake: 0, after: 0, critAdd: 0,
        name: "岩核", desc: "帶熔岩裂紋的小岩球＋短拖尾，命中時地面小裂" },
      2: { mult: 1.3, size: 1.0, glow: 1.0, trail: 1.1, ribbon: 1, shards: 0, rings: 0, circle: 0, side: 0, hitWave: 0, shake: 0, after: 0, critAdd: 0,
        name: "流火拖尾", desc: "岩球變大、更快，能量拖尾更長更亮", speed: 1.1 },
      3: { mult: 1.7, size: 1.1, glow: 1.1, trail: 1.3, ribbon: 1, shards: 3, rings: 0, circle: 0, side: 0, hitWave: 1, shake: 0, after: 0, critAdd: 0,
        name: "環繞碎岩", desc: "碎岩繞著岩球旋轉，命中時地面放射裂開", speed: 1.15 },
      4: { mult: 2.2, size: 1.2, glow: 1.2, trail: 1.5, ribbon: 1, shards: 3, rings: 1, circle: 1, side: 2, hitWave: 1, shake: 0.05, after: 0, critAdd: 0.03, splash: 1.3,
        name: "伴隨岩彈", desc: "起手法陣；符文環＋兩側螺旋岩彈；命中竄出岩刺、輕微震動", speed: 1.2 },
      5: { mult: 3.0, size: 1.35, glow: 1.35, trail: 2.0, ribbon: 2, shards: 5, rings: 2, circle: 2, side: 2, hitWave: 2, shake: 0.09, after: 1, critAdd: 0.1, splash: 1.5,
        name: "隕核", desc: "完整起手法陣、雙層符文環、三股拖尾；命中岩峰成群竄出＋第二波衝擊，地上留下法陣與裂縫", speed: 1.25 }
    },

    aoe: {
      1: { mult: 1.0, radius: 1.0, layers: 1, summon: 0, dim: 0, waves: 1, glowEdge: 0, domain: 0, shake: 0.04, hitStop: 0, critAdd: 0,
        name: "地裂", desc: "單圈法陣點亮，中心裂開噴出碎石" },
      2: { mult: 1.35, radius: 1.15, layers: 2, summon: 0, dim: 0, waves: 1, glowEdge: 0, domain: 0, shake: 0.06, hitStop: 0, critAdd: 0,
        name: "雙陣地裂", desc: "半徑 +15%，兩個方陣逆向旋轉，裂縫更長、碎石更多" },
      3: { mult: 1.8, radius: 1.15, layers: 2, summon: 1, dim: 0, waves: 1, glowEdge: 0, domain: 0, shake: 0.09, hitStop: 0, critAdd: 0,
        name: "岩刺", desc: "大地符號亮起，中心竄出岩刺" },
      4: { mult: 2.35, radius: 1.15, layers: 2, summon: 2, dim: 0.35, waves: 2, glowEdge: 1, domain: 0, shake: 0.12, hitStop: 0, critAdd: 0.03,
        name: "岩林", desc: "完整法陣、環境壓暗，岩刺擴到外圈，連續 2 波衝擊" },
      5: { mult: 3.2, radius: 1.15, layers: 3, summon: 2, dim: 0.45, waves: 3, glowEdge: 1, domain: 1, shake: 0.18, hitStop: 0.12, critAdd: 0.08,
        name: "山崩地裂", desc: "法陣由內往外點亮、碎石浮空收束；停頓一瞬後大地裂開、岩峰成群竄出，塵浪與餘燼慢慢散去（專屬特效 EarthCataclysm.js）" }
    }
  };
})(window);
