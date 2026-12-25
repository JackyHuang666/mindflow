/*!
 * 七本技能書（技能樹、練習場、3D 學院共用）：1 日・生活技能、2 月・情緒、3 地、4 水、5 火、6 風、7 光，每本 8 個技能。
 *   日、月：所有造型都能用；books[書號][技能欄編號] = 動作庫技能 id（character/anims/library.js），沒填＝空白。
 *   地～光（2026-12-25，取代原本第 7 本「使命傳承」）：該元素導師專用，內容讀 character/skills/skills.js——
 *     1 能量球、2 瞬移、3 範圍魔法、4～8＝元素導師特殊技能 1～5（special）。els 是書號 → 元素。
 *   月的八種情緒表情內容在下面的 emotions。
 */
(function (w) {
var dir = ((document.currentScript && document.currentScript.src) || "").replace(/books\.js.*$/, ""), base = dir + "emotion/", root = dir + "../../", V = ".png?v=1";
function emo(face, name, brief) { return { face: face, name: name, brief: brief, icon: base + face + V }; }
w.MFCHAR_BOOKS = {
  names: ["日・生活技能", "月・情緒", "地元素", "水元素", "火元素", "風元素", "光元素"],
  tabs: ["日", "月", "地", "水", "火", "風", "光"],
  els: { 3: "earth", 4: "water", 5: "fire", 6: "wind", 7: "light" },
  covers: ["sun", "moon", "earth", "water", "fire", "wind", "light"].map(function (n) { return root + "scenes/books/" + n + ".webp?v=1"; }),
  defaultBook: 7,     // 元素書：實際顯示的是目前造型的元素（背包客顯示月・情緒），見 SkillSlots.js 的 SkillBook
  books: {
    1: { 1: "fishing" },   // 日・生活技能：內容在下面的 life（2～8 待規劃）
    2: { 1: "angry", 2: "sad", 3: "excited", 4: "defeated", 5: "scared", 6: "surprised", 7: "wipeSweat", 8: "thinking" }   // 月・情緒：八種情緒表情
  },
  // 生活技能：代號 → 名稱、說明、貼圖。act＝施放時由哪個系統處理（fishing＝character/js/Fishing.js）。所有造型都能用
  life: {
    fishing: { act: "fishing", name: "釣魚", brief: "到池塘或河邊坐下甩竿。等魚時按住吸氣、放開吐氣，讓蓮花開在水面，稀有的魚更容易來。浮標下沉時按一次，再抓準時機收竿。", icon: dir + "life/fishing.png?v=2" }
  },
  // 情緒表情：動作庫 id → 表情代號（FaceDecal）、名稱、說明、貼圖（character/tools/emotion_icons.html 產生）。所有造型（含背包客）都能用
  emotions: {
    angry:     emo("angry", "生氣", "皺起眉頭、伸手一指，讓別人知道界線被踩到了。"),
    sad:       emo("sad", "難過", "眼眶含淚、低下頭，允許自己難過一下。"),
    excited:   emo("excited", "興奮", "眼睛發亮、開心得跳起來，和大家分享好消息。"),
    defeated:  emo("defeated", "失落", "垂下肩膀嘆口氣，承認這次沒有做到。"),
    scared:    emo("scared", "害怕", "睜大眼睛往後縮，說出讓自己不安的事。"),
    surprised: emo("surprised", "驚訝", "張大嘴巴嚇一跳，遇到意想不到的事。"),
    wipeSweat: emo("tired", "累了", "擦擦汗、眼皮沉重，提醒自己該休息了。"),
    thinking:  emo("thinking", "思考", "摸著下巴、挑起眉毛，停下來想一想。")
  },
  // 預設情緒：不佔技能欄，慶祝動作時自動出現
  happy: emo("happy", "開心", "預設的情緒，不佔技能格。慶祝時角色會自動露出開心的笑臉。")
};
})(window);
