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
 *   src     原始 Mixamo 檔名
 *   note    使用注意事項
 *   headFix 手碰頭的動作：手放到 Q 版大頭的表面外（forehead 額頭定位、height 高度、margin 離臉距離、palm:"down" 掌心朝下、stretch 手臂伸長倍率、maxBend 低頭角度）
 *   limit   限制關節轉動角度（度，例如 { neck: 15, head: 20 }，避免頭仰太多下巴的皮被拉開）
 *   face    播放時換的表情（FaceDecal 的表情名稱，例如 "sad"）
 *   speed   播放速度倍率（例如撿起、放下原本太慢）
 * 沒勾 In Place 的動作，水平位移會自動拉回原地（角色移動交給程式控制）。
 * 下載設定：Format FBX Binary、Skin Without Skin、30 fps、Keyframe Reduction none。
 * 新增動作：把 .fbx 以動作代號命名放進 anims/mixamo/，在這裡填上 file 即可，測試場的「🎬 動作庫」會自動出現。
 */
window.MFCHAR_ANIM_CATS = [
  { id: "basic", label: "基本移動" },
  { id: "interact", label: "互動表情" },
  { id: "emotion", label: "情緒" },
  { id: "explore", label: "探索與功能" },
  { id: "water", label: "水上活動" },
  { id: "relax", label: "休閒與跳舞" },
  { id: "skill", label: "技能姿態" }
];

window.MFCHAR_ANIMS = [
  /* ---- 基本移動 ---- */
  { id: "idle", label: "待機", cat: "basic", search: "Breathing Idle", loop: true, slot: "idle", src: "Breathing Idle", file: "anims/mixamo/idle.fbx" },
  { id: "walk", label: "走路", cat: "basic", search: "Walking", inPlace: true, loop: true, slot: "walk", src: "Walking", file: "anims/mixamo/walk.fbx" },
  { id: "run", label: "跑步", cat: "basic", search: "Running", inPlace: true, loop: true, slot: "run", src: "Running", file: "anims/mixamo/run.fbx" },
  { id: "jump", label: "跳躍", cat: "basic", search: "Jumping", inPlace: true, src: "Jumping", file: "anims/mixamo/jump.fbx" },
  { id: "jumpDown", label: "往下跳", cat: "basic", search: "Jumping Down", src: "Jumping Down", file: "anims/mixamo/jumpDown.fbx", note: "結尾位置變低（正式使用要搭配角色位移）" },
  { id: "turnLeft", label: "左轉", cat: "basic", search: "Left Turn", src: "Left Turn", file: "anims/mixamo/turnLeft.fbx" },
  { id: "turnRight", label: "右轉", cat: "basic", search: "Right Turn", src: "Right Turn ", file: "anims/mixamo/turnRight.fbx" },
  { id: "runTurn", label: "跑步迴轉", cat: "basic", search: "Running Turn 180", src: "Running Turn 180", file: "anims/mixamo/runTurn.fbx" },
  { id: "crouchStand", label: "蹲下起身", cat: "basic", search: "Crouched To Standing", src: "Crouched To Standing", file: "anims/mixamo/crouchStand.fbx", note: "從蹲姿開始（正式使用要搭配角色位移）" },
  { id: "pickup", label: "撿起", cat: "basic", search: "Picking Up", slot: "grab", src: "Picking Up", file: "anims/mixamo/pickup.fbx", speed: 1.6 },
  { id: "putdown", label: "放下", cat: "basic", search: "Put Down／Placing", slot: "release", src: "Putting Down", file: "anims/mixamo/putdown.fbx", speed: 1.6 },
  { id: "cheer", label: "歡呼", cat: "basic", search: "Cheering", slot: "celebrate", src: "Cheering", file: "anims/mixamo/cheer.fbx" },
  /* ---- 互動表情 ---- */
  { id: "wave", label: "揮手", cat: "interact", search: "Waving", src: "Waving", file: "anims/mixamo/wave.fbx" },
  { id: "pat", label: "拍拍", cat: "interact", search: "Patting", src: "Patting", file: "anims/mixamo/pat.fbx" },
  { id: "pet", label: "摸摸寵物", cat: "interact", search: "Petting", src: "Petting", file: "anims/mixamo/pet.fbx" },
  { id: "nod", label: "點頭", cat: "interact", search: "Head Nod Yes", src: "Head Nod Yes", file: "anims/mixamo/nod.fbx" },
  { id: "shakeHead", label: "搖頭", cat: "interact", search: "Shaking Head No", src: "Annoyed Head Shake", file: "anims/mixamo/shakeHead.fbx" },
  { id: "clap", label: "拍手", cat: "interact", search: "Clapping", src: "Clapping", file: "anims/mixamo/clap.fbx?v=2" },
  { id: "bow", label: "鞠躬", cat: "interact", search: "Bow", src: "Quick Formal Bow", file: "anims/mixamo/bow.fbx" },
  { id: "point", label: "指向", cat: "interact", search: "Pointing", src: "Pointing", file: "anims/mixamo/point.fbx" },
  { id: "thumbsUp", label: "比讚", cat: "interact", search: "Thumbs Up", src: "Standing Thumbs Up", file: "anims/mixamo/thumbsUp.fbx" },
  { id: "talk", label: "說話", cat: "interact", search: "Talking", loop: true, src: "Talking", file: "anims/mixamo/talk.fbx" },
  /* ---- 情緒 ---- */
  { id: "wipeSweat", label: "擦汗（累了）", cat: "emotion", search: "Wiping Sweat", src: "Wiping Sweat", file: "anims/mixamo/wipeSweat.fbx?v=2", face: "tired" },
  { id: "happy", label: "開心", cat: "emotion", search: "Happy Idle", loop: true, src: "happy", file: "anims/mixamo/happy.fbx", face: "happy" },
  { id: "excited", label: "興奮", cat: "emotion", search: "Excited", src: "excited", file: "anims/mixamo/excited.fbx", face: "excited" },
  { id: "sad", label: "難過", cat: "emotion", search: "Sad Idle", loop: true, src: "Sad Idle", file: "anims/mixamo/sad.fbx", face: "sad" },
  { id: "defeated", label: "失落", cat: "emotion", search: "Defeated", src: "Defeated", file: "anims/mixamo/defeated.fbx", face: "defeated" },
  { id: "surprised", label: "驚訝", cat: "emotion", search: "Surprised", src: "Surprised", file: "anims/mixamo/surprised.fbx", face: "surprised" },
  { id: "angry", label: "生氣", cat: "emotion", search: "Angry", src: "Angry Point", file: "anims/mixamo/angry.fbx", face: "angry" },
  { id: "scared", label: "害怕", cat: "emotion", search: "Terrified", src: "Terrified", file: "anims/mixamo/scared.fbx", face: "scared" },
  { id: "thinking", label: "思考", cat: "emotion", search: "Thinking", src: "Thinking", file: "anims/mixamo/thinking.fbx", face: "thinking" },
  /* ---- 探索與功能 ---- */
  { id: "lookAround", label: "四處張望", cat: "explore", search: "Look Around", src: "Look Around", file: "anims/mixamo/lookAround.fbx" },
  { id: "looking", label: "遠望", cat: "explore", search: "Looking", src: "Looking (1)", file: "anims/mixamo/looking.fbx?v=3", headFix: { forehead: true, height: 0.3, sideBias: 0.7, sweep: 0, margin: 0.05, maxBend: 12, shrug: 15, stretch: 1.5, slack: 0.95, pole: "in", palm: "down", fingerIn: 0.8 } },
  { id: "lookBack", label: "回頭看", cat: "explore", search: "Looking Behind", src: "Looking Behind", file: "anims/mixamo/lookBack.fbx" },
  { id: "kneel", label: "跪下查看", cat: "explore", search: "Kneeling Down", src: "Kneeling Down", file: "anims/mixamo/kneel.fbx", note: "結尾是跪姿（正式使用要搭配角色位移）" },
  { id: "crouchCover", label: "蹲姿移動", cat: "explore", search: "Crouch Cover To Cover", src: "Crouch Cover To Cover", file: "anims/mixamo/crouchCover.fbx" },
  { id: "push", label: "推東西", cat: "explore", search: "Pushing", loop: true, src: "Pushing", file: "anims/mixamo/push.fbx" },
  { id: "pull", label: "拉重物", cat: "explore", search: "Pull Heavy Object", loop: true, src: "Pull Heavy Object", file: "anims/mixamo/pull.fbx" },
  { id: "lift", label: "抬起重物", cat: "explore", search: "Lifting Object", src: "Lifting Object", file: "anims/mixamo/lift.fbx" },
  { id: "moveObject", label: "搬移物品", cat: "explore", search: "Moving Object", src: "Moving Object", file: "anims/mixamo/moveObject.fbx" },
  { id: "ladder", label: "爬梯子", cat: "explore", search: "Start Climbing Ladder", src: "Start Climbing Ladder", file: "anims/mixamo/ladder.fbx", preset: "climb", note: "預設技能：走向梯子自動爬上（ClimbSystem）" },
  { id: "climb", label: "攀爬", cat: "explore", search: "Climbing", src: "Climbing", file: "anims/mixamo/climb.fbx", preset: "climb", note: "預設技能：面前 0.9～1.7 m 的牆按跳躍爬上（ClimbSystem）" },
  { id: "climbRope", label: "爬繩", cat: "explore", search: "Climbing A Rope", loop: true, src: "Climbing A Rope", file: "anims/mixamo/climbRope.fbx", preset: "climb", note: "預設技能：走向繩子自動爬上（ClimbSystem）" },
  { id: "climbDown", label: "爬下牆", cat: "explore", search: "Climbing Down Wall", src: "Climbing Down Wall", file: "anims/mixamo/climbDown.fbx", preset: "climb", note: "預設技能：高台／凹陷邊緣按跳躍爬下（ClimbSystem）" },
  { id: "open", label: "開門", cat: "explore", search: "Opening", src: "Open Door Outwards", file: "anims/mixamo/open.fbx" },
  /* ---- 水上活動 ---- */
  { id: "swim", label: "游泳", cat: "water", search: "Swimming", loop: true, src: "Swimming", file: "anims/mixamo/swim.fbx" },
  { id: "tread", label: "水中踩水", cat: "water", search: "Treading Water", loop: true, src: "Treading Water", file: "anims/mixamo/tread.fbx" },
  { id: "paddle", label: "划船", cat: "water", search: "Paddling", loop: true, src: "Paddling", file: "anims/mixamo/paddle.fbx" },
  { id: "fishCast", label: "甩竿釣魚", cat: "water", search: "Fishing Cast", src: "Fishing Cast", file: "anims/mixamo/fishCast.fbx" },
  /* ---- 休閒與跳舞 ---- */
  { id: "sit", label: "坐下", cat: "relax", search: "Sitting Idle", src: "Sitting", file: "anims/mixamo/sit.fbx", note: "從站姿坐下，結尾是坐姿（正式使用要搭配椅子位置）" },
  { id: "stretch", label: "手臂伸展", cat: "relax", search: "Arm Stretching", src: "Arm Stretching", file: "anims/mixamo/stretch.fbx" },
  { id: "neckStretch", label: "頸部伸展", cat: "relax", search: "Neck Stretching", src: "Neck Stretching", file: "anims/mixamo/neckStretch.fbx" },
  { id: "lie", label: "躺著休息", cat: "relax", search: "Laying Idle", src: "Laying Idle", file: "anims/mixamo/lie.fbx", loop: true },
  { id: "dance", label: "跳舞", cat: "relax", search: "Dancing", src: "Dancing", file: "anims/mixamo/dance.fbx", loop: true },
  { id: "hipHop", label: "嘻哈舞", cat: "relax", search: "Hip Hop Dancing", src: "Hip Hop Dancing", file: "anims/mixamo/hipHop.fbx", loop: true },
  { id: "hipHop1", label: "嘻哈舞 1", cat: "relax", search: "Hip Hop Dancing", src: "Hip Hop Dancing (1)", file: "anims/mixamo/hipHop1.fbx", loop: true },
  { id: "hipHop2", label: "嘻哈舞 2", cat: "relax", search: "Hip Hop Dancing", src: "Hip Hop Dancing (2)", file: "anims/mixamo/hipHop2.fbx", loop: true },
  { id: "hipHop3", label: "嘻哈舞 3", cat: "relax", search: "Hip Hop Dancing", src: "Hip Hop Dancing (3)", file: "anims/mixamo/hipHop3.fbx", loop: true },
  { id: "hipHop4", label: "嘻哈舞 4", cat: "relax", search: "Hip Hop Dancing", src: "Hip Hop Dancing (4)", file: "anims/mixamo/hipHop4.fbx", loop: true },
  { id: "bellyDance", label: "肚皮舞", cat: "relax", search: "Belly Dance", src: "Belly Dance", file: "anims/mixamo/bellyDance.fbx", loop: true },
  { id: "uprock", label: "霹靂舞 站姿步", cat: "relax", search: "Breakdance Uprock", src: "Breakdance Uprock", file: "anims/mixamo/uprock.fbx", loop: true },
  { id: "swipes", label: "霹靂舞 旋轉", cat: "relax", search: "Breakdance Swipes", src: "Breakdance Swipes", file: "anims/mixamo/swipes.fbx", loop: true },
  { id: "footworkFreeze", label: "霹靂舞 地板步定格", cat: "relax", search: "Breakdance Footwork To Freeze", src: "Breakdance Footwork To Freeze", file: "anims/mixamo/footworkFreeze.fbx" },
  { id: "freeze", label: "霹靂舞 定格", cat: "relax", search: "Breakdance Freeze Var 4", src: "Breakdance Freeze Var 4", file: "anims/mixamo/freeze.fbx" },
  /* ---- 技能姿態 ---- */
  { id: "roll", label: "翻滾閃避", cat: "skill", search: "Sprinting Forward Roll", src: "Sprinting Forward Roll", file: "anims/mixamo/roll.fbx", mirror: true },
  { id: "fallRoll", label: "落地翻滾", cat: "skill", search: "Falling To Roll", src: "Falling To Roll", file: "anims/mixamo/fallRoll.fbx", mirror: true },
  { id: "runFlip", label: "跑跳空翻", cat: "skill", search: "Run To Flip", src: "Run To Flip", file: "anims/mixamo/runFlip.fbx", mirror: true },
  { id: "wallClimb", label: "衝刺翻牆", cat: "skill", search: "Sprint To Wall Climb", src: "Sprint To Wall Climb", file: "anims/mixamo/wallClimb.fbx", note: "結尾位置變高（正式使用要搭配角色位移）", mirror: true },
  { id: "throw", label: "投擲", cat: "skill", search: "Goalkeeper Overhand Throw", src: "Goalkeeper Overhand Throw", file: "anims/mixamo/throw.fbx", mirror: true },
  { id: "magicAttack1", label: "單手魔法攻擊 1", cat: "skill", search: "Standing 1H Magic Attack 01", src: "Standing 1H Magic Attack 01", file: "anims/mixamo/magicAttack1.fbx", mirror: true, cast: true },
  { id: "magicAttack2", label: "單手魔法攻擊 2", cat: "skill", search: "Standing 1H Magic Attack 02", src: "Standing 1H Magic Attack 02", file: "anims/mixamo/magicAttack2.fbx", mirror: true, cast: true },
  { id: "magicAttack3", label: "單手魔法攻擊 3", cat: "skill", search: "Standing 1H Magic Attack 03", src: "Standing 1H Magic Attack 03", file: "anims/mixamo/magicAttack3.fbx", mirror: true, cast: true },
  { id: "magicAttack2H", label: "雙手魔法攻擊", cat: "skill", search: "Standing 2H Magic Attack 01", src: "Standing 2H Magic Attack 01", file: "anims/mixamo/magicAttack2H.fbx", mirror: true, cast: true },
  { id: "castSpell2H", label: "雙手施咒", cat: "skill", search: "Standing 2H Cast Spell 01", src: "Standing 2H Cast Spell 01", file: "anims/mixamo/castSpell2H.fbx", mirror: true, cast: true },
  { id: "areaAttack1", label: "範圍魔法 1", cat: "skill", search: "Standing 2H Magic Area Attack 01", src: "Standing 2H Magic Area Attack 01", file: "anims/mixamo/areaAttack1.fbx", mirror: true, cast: true },
  { id: "areaAttack2", label: "範圍魔法 2", cat: "skill", search: "Standing 2H Magic Area Attack 02", src: "Standing 2H Magic Area Attack 02", file: "anims/mixamo/areaAttack2.fbx", mirror: true, cast: true },
  { id: "magicHeal", label: "治癒魔法", cat: "skill", search: "Magic Heal", src: "Magic Heal", file: "anims/mixamo/magicHeal.fbx", mirror: true, cast: true },
  { id: "clubCombo", label: "單手棍連擊", cat: "skill", search: "One Hand Club Combo", src: "One Hand Club Combo", file: "anims/mixamo/clubCombo.fbx", mirror: true },
  { id: "swordCombo", label: "單手劍連擊", cat: "skill", search: "One Hand Sword Combo", src: "One Hand Sword Combo", file: "anims/mixamo/swordCombo.fbx", mirror: true },
  { id: "hitReact", label: "正面受擊", cat: "skill", search: "Standing React Large From Front", src: "Standing React Large From Front", file: "anims/mixamo/hitReact.fbx", mirror: true },
  { id: "flyBackDeath", label: "被擊飛倒地", cat: "skill", search: "Flying Back Death", src: "Flying Back Death", file: "anims/mixamo/flyBackDeath.fbx", mirror: true },
  { id: "victory", label: "勝利姿勢", cat: "skill", search: "Victory", src: "Victory", file: "anims/mixamo/victory.fbx", mirror: true }
];
