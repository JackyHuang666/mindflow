/*!
 * 技能設定檔（CharacterSkillSystem 讀取）：名稱、元素、顏色、動作、特效、冷卻、威力都在這裡改，不寫死在角色控制器。
 *
 * 元素：EARTH 地、WATER 水、FIRE 火、WIND 風、LIGHT 光
 * 技能類型（type）：basic 基礎、charge 蓄力、defense 防禦、attack 攻擊、ultimate 終極
 *
 * 動作（anim）填動作庫 character/anims/library.js 的 id（Mixamo 骨架動畫）：
 *   charge：蓄力時循環播放；cast：放開後播一次，releaseAt＝動作進行到幾成時發射
 *   目前動作庫沒有專用的「蓄力」「防禦」動作：蓄力暫用「雙手施咒」循環；防禦尚無對應動作（待補 Mixamo 動作）。
 *
 * 狀態：ready＝已完成可施放；planned＝架構已預留，尚未實作。
 */
(function (w) {
  "use strict";
  w.MFCHAR_SKILLS = {
    version: 1,
    elements: {
      earth: { zh: "地", color: 0x6fc98a, glow: 0xb8f5a0 },
      water: { zh: "水", color: 0x5fb2ff, glow: 0xbfe6ff },
      fire:  { zh: "火", color: 0xff7a2a, glow: 0xffd36b },
      wind:  { zh: "風", color: 0xb49bff, glow: 0xe6dcff },
      light: { zh: "光", color: 0xffe08a, glow: 0xfffbe6 }
    },
    skills: [
      {
        id: "fire_charge_ball", element: "fire", type: "charge", ready: true,
        label: "火焰蓄力・火球", short: "火球", icon: "🔥", key: "KeyF",
        anim: { charge: "castSpell2H", cast: "magicAttack1", releaseAt: 0.42, speed: 1 },
        charge: { min: 0.2, full: 1.4, autoRelease: 4 },          // 秒：短於 min＝點擊施展（最小火球）；full＝蓄滿；按住超過 autoRelease 自動發射
        cooldown: 3,                                              // 秒（發射後開始計算）
        aimAssist: { cone: 70, dragCone: 45, range: 14, homing: 4 },   // 輔助瞄準：鏡頭前方 ±70°、拖曳方向 ±45°、14 公尺內自動鎖定；火球每秒最多轉 4 弧度追蹤
        power: { min: 10, max: 30 },                              // 依蓄力比例
        projectile: { speed: [7, 11], radius: [0.09, 0.2], range: 14, height: 1.05, splash: [0.6, 1.3] },
        vfx: {
          core: 0xffa21a, glow: 0xe8340a,                         // 火球：橘色核心＋紅色光暈（中心會自動加上亮黃熱點）
          charge: { color: [0xffa020, 0xe83008], rate: 26 },      // 蓄力：每秒聚集的粒子數
          trail: { color: [0xff9a18, 0xb82206], rate: 70, size: [0.17, 0.03] },
          explode: { color: [0xffb01a, 0xd02408], count: 80, ring: 0xff6a14, flash: 0xff8a14 },
          fizzle: { color: [0xffb060, 0x401005], count: 14 }
        }
      },
      // ---- 以下為預留架構（第一階段只完成火球）----
      { id: "fire_basic",      element: "fire",  type: "basic",    planned: true, label: "火焰彈" },
      { id: "fire_defense",    element: "fire",  type: "defense",  planned: true, label: "火焰護盾" },
      { id: "fire_attack",     element: "fire",  type: "attack",   planned: true, label: "烈焰斬" },
      { id: "fire_ultimate",   element: "fire",  type: "ultimate", planned: true, label: "火鳳燎原" },
      { id: "earth_charge",    element: "earth", type: "charge",   planned: true, label: "岩石蓄力" },
      { id: "water_charge",    element: "water", type: "charge",   planned: true, label: "水流蓄力" },
      { id: "wind_charge",     element: "wind",  type: "charge",   planned: true, label: "風旋蓄力" },
      { id: "light_charge",    element: "light", type: "charge",   planned: true, label: "光束蓄力" }
    ]
  };
})(window);
