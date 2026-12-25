/*!
 * 七本技能書的技能欄範本（練習場、3D 學院共用）
 *   玩家在手機右手技能圈旁的「📖」按鈕切換技能書，技能欄 1～8 會換成那本書的技能。
 *   books[書號][技能欄編號] = 動作庫技能 id（character/anims/library.js 的 cat:"skill"），沒填＝空白。
 *     技能欄 2 固定是抓取／進入；技能欄 1 目前只能放能量球等特殊技能（第 7 本）。
 *   第 7 本「使命傳承」＝目前的配置：玩家自己的技能設定＋能量球、範圍魔法、元素導師特殊技能。
 *   第 2 本「情緒平衡」（2026-12-25）：八種情緒表情，內容在下面的 emotions（技能樹、練習場、3D 學院共用）。
 *   2026-12-13：先建立架構，第 1～6 本範本空白，等規劃好再填；之後再開放玩家自己調整。
 */
(function (w) {
var base = ((document.currentScript && document.currentScript.src) || "").replace(/books\.js.*$/, "") + "emotion/", V = ".png?v=1";
function emo(face, name, brief) { return { face: face, name: name, brief: brief, icon: base + face + V }; }
w.MFCHAR_BOOKS = {
  names: ["身體根基", "情緒平衡", "認知成長", "心靈覺悟", "關係連結", "生活實踐", "使命傳承"],
  defaultBook: 7,
  books: {
    1: {},   // 身體根基
    2: { 1: "angry", 2: "sad", 3: "excited", 4: "defeated", 5: "scared", 6: "surprised", 7: "wipeSweat", 8: "thinking" },   // 情緒平衡：八種情緒表情
    3: {},   // 認知成長
    4: {},   // 心靈覺悟
    5: {},   // 關係連結
    6: {}    // 生活實踐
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
