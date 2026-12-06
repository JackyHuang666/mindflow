/*!
 * SWT MindFlow 動作庫（Mixamo）
 *
 * 每一筆動作：
 *   id      動作代號（程式用）
 *   label   顯示名稱
 *   cat     類別（見 MFCHAR_ANIM_CATS）
 *   search  在 Mixamo 搜尋用的關鍵字（挑看起來最自然的一個即可）
 *   inPlace Mixamo 下載時要勾「In Place」（會往前移動的動作）
 *   loop    重複播放（待機、走路類）；沒有寫＝播一次
 *   slot    取代哪一個基本動作（idle / walk / run / grab / release / celebrate…）
 *   file    動作檔位置（相對 character/）；還沒有檔案＝「待下載」
 * 下載設定：Format FBX Binary、Skin Without Skin、30 fps、Keyframe Reduction none。
 * 新增動作：把 .fbx 放進 anims/mixamo/，在這裡填上 file 即可，測試場的「🎬 動作庫」會自動出現。
 */
window.MFCHAR_ANIM_CATS = [
  { id: "basic", label: "基本移動" },
  { id: "interact", label: "互動表情" },
  { id: "emotion", label: "情緒" },
  { id: "explore", label: "探索與功能" },
  { id: "relax", label: "休閒與靜心" },
  { id: "skill", label: "技能姿態" }
];

window.MFCHAR_ANIMS = [
  /* ---- 基本移動（可取代程式動作） ---- */
  { id: "idle", label: "待機", cat: "basic", search: "Breathing Idle", loop: true, slot: "idle" },
  { id: "walk", label: "走路", cat: "basic", search: "Walking", inPlace: true, loop: true, slot: "walk", file: "anims/mixamo/Walking.fbx" },
  { id: "run", label: "跑步", cat: "basic", search: "Running", inPlace: true, loop: true, slot: "run" },
  { id: "jump", label: "跳躍", cat: "basic", search: "Jumping", inPlace: true },
  { id: "pickup", label: "撿起", cat: "basic", search: "Picking Up", slot: "grab" },
  { id: "putdown", label: "放下", cat: "basic", search: "Put Down／Placing", slot: "release" },
  { id: "cheer", label: "歡呼", cat: "basic", search: "Cheering", slot: "celebrate" },

  /* ---- 互動表情 ---- */
  { id: "wave", label: "揮手", cat: "interact", search: "Waving" },
  { id: "nod", label: "點頭", cat: "interact", search: "Head Nod Yes" },
  { id: "shakeHead", label: "搖頭", cat: "interact", search: "Shaking Head No" },
  { id: "clap", label: "拍手", cat: "interact", search: "Clapping" },
  { id: "bow", label: "鞠躬", cat: "interact", search: "Bow" },
  { id: "point", label: "指向", cat: "interact", search: "Pointing" },
  { id: "thumbsUp", label: "比讚", cat: "interact", search: "Thumbs Up" },
  { id: "talk", label: "說話", cat: "interact", search: "Talking", loop: true },

  /* ---- 情緒（肢體表現） ---- */
  { id: "happy", label: "開心", cat: "emotion", search: "Happy Idle", loop: true },
  { id: "excited", label: "興奮", cat: "emotion", search: "Excited" },
  { id: "sad", label: "難過", cat: "emotion", search: "Sad Idle", loop: true },
  { id: "defeated", label: "失落", cat: "emotion", search: "Defeated" },
  { id: "surprised", label: "驚訝", cat: "emotion", search: "Surprised" },
  { id: "angry", label: "生氣", cat: "emotion", search: "Angry" },
  { id: "scared", label: "害怕", cat: "emotion", search: "Terrified" },
  { id: "thinking", label: "思考", cat: "emotion", search: "Thinking" },

  /* ---- 探索與功能 ---- */
  { id: "lookAround", label: "四處張望", cat: "explore", search: "Looking Around" },
  { id: "inspect", label: "蹲下查看", cat: "explore", search: "Kneeling" },
  { id: "crouchWalk", label: "蹲著走", cat: "explore", search: "Crouched Walking", inPlace: true, loop: true },
  { id: "push", label: "推東西", cat: "explore", search: "Pushing", inPlace: true, loop: true },
  { id: "open", label: "開門／開箱", cat: "explore", search: "Opening" },
  { id: "climb", label: "攀爬", cat: "explore", search: "Climbing", inPlace: true, loop: true },
  { id: "drink", label: "喝水", cat: "explore", search: "Drinking" },

  /* ---- 休閒與靜心 ---- */
  { id: "sit", label: "坐著", cat: "relax", search: "Sitting Idle", loop: true },
  { id: "meditate", label: "打坐冥想", cat: "relax", search: "Meditation／Praying", loop: true },
  { id: "stretch", label: "伸展", cat: "relax", search: "Stretching" },
  { id: "yoga", label: "瑜伽", cat: "relax", search: "Yoga" },
  { id: "lie", label: "躺著休息", cat: "relax", search: "Laying Idle", loop: true },
  { id: "dance", label: "跳舞", cat: "relax", search: "Dancing", loop: true },

  /* ---- 技能姿態 ---- */
  { id: "cast", label: "施法", cat: "skill", search: "Magic Spell／Spell Casting" },
  { id: "powerUp", label: "蓄力", cat: "skill", search: "Power Up" },
  { id: "throw", label: "投擲", cat: "skill", search: "Throw" },
  { id: "swing", label: "揮棒", cat: "skill", search: "Baseball Hit" },
  { id: "roll", label: "翻滾閃避", cat: "skill", search: "Sprinting Forward Roll", inPlace: true },
  { id: "victory", label: "勝利姿勢", cat: "skill", search: "Victory" }
];
