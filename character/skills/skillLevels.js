/*!
 * 技能等級配置（五元素 × 雙招式 × Lv.1～5）— 純資料，程式在 character/js/ElementalSkillVFX.js
 *
 *   elements[元素]：主色、發光色、粒子運動、幾何形態、元素傷害倍率、暴擊率、附加效果；fx: true＝已經做好等級特效（其他元素先維持原本特效）
 *   orb[等級]：能量球（技能 1）；aoe[等級]：範圍魔法（技能 3）
 *     mult＝傷害倍率（乘在原本的基礎傷害上：能量球 10～30 依蓄力、範圍魔法 25）；critAdd＝暴擊率加成
 *   等級來源：之後由技能樹「技能點」升級，存在玩家資料；目前練習場測試台寫在 localStorage（storageKey）
 *
 * 最終傷害＝基礎傷害 × 等級倍率 × 元素倍率；暴擊時再 × crit.mult
 */
(function (w) {
  "use strict";
  w.MFCHAR_SKILL_LEVELS = {
    maxLevel: 5,
    storageKey: "mfc.skillLv.v1",
    skills: { orb: "fire_charge_ball", aoe: "aoe_area_magic" },     // 招式 ↔ 技能設定檔的 id
    crit: { mult: 1.5 },

    elements: {
      earth: { zh: "地", fx: true, primary: 0xc27a12, emissive: 0xffcf6a, deep: 0x7a4410, rock: 0x8a6a48,
        motion: "下墜", form: "低面數多面體岩石、尖刺", dmg: 1.0, crit: 0.05, effect: "沉重震波（命中時鏡頭震動較明顯）" },
      water: { zh: "水", fx: false, primary: 0x2f8fe0, emissive: 0x7fe8ff, deep: 0x0d3d7a,
        motion: "螺旋上升", form: "流體波紋、水柱、半透明水珠", dmg: 1.0, crit: 0.05, effect: "柔和折射擴散" },
      fire: { zh: "火", fx: false, primary: 0xe8340a, emissive: 0xffa21a, deep: 0x7a1a04,
        motion: "快速竄升", form: "火柱、火星餘燼", dmg: 1.1, crit: 0.08, effect: "爆裂閃光" },
      wind: { zh: "風", fx: false, primary: 0x3fd08a, emissive: 0xd8fff0, deep: 0x1a6a4a,
        motion: "高速旋轉", form: "螺旋氣流帶、弧形風刃", dmg: 0.95, crit: 0.12, effect: "切割軌跡" },
      light: { zh: "光", fx: false, primary: 0xf0c64a, emissive: 0xfffbe6, deep: 0x8a6a20,
        motion: "垂直降臨", form: "幾何星芒、光柱、光羽", dmg: 1.0, crit: 0.1, effect: "高純度光暈" }
    },

    orb: {
      1: { mult: 1.0, size: 0.85, glow: 0.75, trail: 0.6, ribbon: 0, shards: 0, rings: 0, circle: 0, side: 0, hitWave: 0, shake: 0, after: 0, critAdd: 0,
        name: "基礎凝聚", desc: "單顆元素球＋少量尾跡粒子" },
      2: { mult: 1.3, size: 1.0, glow: 1.0, trail: 1.1, ribbon: 1, shards: 0, rings: 0, circle: 0, side: 0, hitWave: 0, shake: 0, after: 0, critAdd: 0,
        name: "速度與拖尾強化", desc: "球體變大、核心更亮，加上明顯的絲帶拖尾", speed: 1.1 },
      3: { mult: 1.7, size: 1.1, glow: 1.1, trail: 1.3, ribbon: 1, shards: 3, rings: 0, circle: 0, side: 0, hitWave: 1, shake: 0, after: 0, critAdd: 0,
        name: "環繞碎岩", desc: "3 顆小岩塊繞著球旋轉，命中時擴散波紋", speed: 1.15 },
      4: { mult: 2.2, size: 1.2, glow: 1.2, trail: 1.5, ribbon: 1, shards: 3, rings: 1, circle: 1, side: 2, hitWave: 1, shake: 0.05, after: 0, critAdd: 0.03, splash: 1.3,
        name: "伴隨齊射", desc: "起手小法陣；主球＋兩側螺旋小光彈；爆炸範圍變大、輕微鏡頭震動", speed: 1.2 },
      5: { mult: 3.0, size: 1.35, glow: 1.35, trail: 2.0, ribbon: 2, shards: 5, rings: 2, circle: 2, side: 2, hitWave: 2, shake: 0.09, after: 1, critAdd: 0.1, splash: 1.5,
        name: "終極奧義", desc: "完整起手法陣、雙層旋轉光環、高密度粒子流；命中主爆發＋二次衝擊波＋殘留場域", speed: 1.25 }
    },

    aoe: {
      1: { mult: 1.0, radius: 1.0, layers: 1, summon: 0, dim: 0, waves: 1, glowEdge: 0, domain: 0, shake: 0.04, hitStop: 0, critAdd: 0,
        name: "單層法陣", desc: "地面單層光圈，短暫延遲後基礎爆發" },
      2: { mult: 1.35, radius: 1.15, layers: 2, summon: 0, dim: 0, waves: 1, glowEdge: 0, domain: 0, shake: 0.06, hitStop: 0, critAdd: 0,
        name: "雙層逆轉", desc: "半徑 +15%，內外雙層法陣逆向旋轉，爆發更高、粒子更多" },
      3: { mult: 1.8, radius: 1.15, layers: 2, summon: 1, dim: 0, waves: 1, glowEdge: 0, domain: 0, shake: 0.09, hitStop: 0, critAdd: 0,
        name: "岩刺召喚", desc: "範圍內竄出尖銳岩刺" },
      4: { mult: 2.35, radius: 1.15, layers: 2, summon: 2, dim: 0.35, waves: 2, glowEdge: 1, domain: 0, shake: 0.12, hitStop: 0, critAdd: 0.03,
        name: "壓暗與雙波衝擊", desc: "施放瞬間環境光壓暗，連續 2 波衝擊波，岩刺變多並帶發光邊緣" },
      5: { mult: 3.2, radius: 1.15, layers: 3, summon: 2, dim: 0.45, waves: 3, glowEdge: 1, domain: 1, shake: 0.18, hitStop: 0.12, critAdd: 0.08,
        name: "山崩地裂", desc: "法陣由內往外點亮、碎石浮空收束；停頓一瞬後大地裂開、岩峰成群竄出，塵浪與餘燼慢慢散去（專屬特效 EarthCataclysm.js）" }
    }
  };
})(window);
