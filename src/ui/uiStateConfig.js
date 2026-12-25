/* ============================================================================
 * uiStateConfig.js — UI 殼層：介面狀態、狀態容器、單機 Mock 資料
 *   原生 JS（本專案沒有打包工具，不用 TS／React）；掛在 window.MFUI 底下。
 *   只讀現有的 window.MFCHAR_SKILLS（character/skills/skills.js）取技能名稱、圖示、冷卻，
 *   不修改任何現有遊戲邏輯。
 *
 *   四種介面狀態：
 *     EXPLORE         探索：完整 HUD、技能列、小地圖、右鍵移動
 *     MENTOR_INSPECT  導師檢視（C）：打開導師面板，技能鍵暫停
 *     MINIGAME        小遊戲：HUD 收起，只留右上角系統圖示，所有快捷鍵交給小遊戲
 *     ZEN_MODE        純淨模式（H）：隱藏全部 UI，只留右上角一顆還原鈕
 * ========================================================================== */
(function (w) {
  "use strict";
  var MFUI = w.MFUI = w.MFUI || {};

  var UI_STATE = Object.freeze({ EXPLORE: "EXPLORE", MENTOR_INSPECT: "MENTOR_INSPECT", MINIGAME: "MINIGAME", ZEN_MODE: "ZEN_MODE" });

  // 每種狀態下哪些區塊顯示、哪些指令有效
  var STATE_CONFIG = Object.freeze({
    EXPLORE:        { label: "探索",     hud: true,  minimap: true,  sysIcons: true, skills: true,  aux: true,  camera: true,  rightClickMove: true,  joystick: true,  team: true,  chat: true,  ping: true,  jump: true  },
    MENTOR_INSPECT: { label: "導師檢視", hud: true,  minimap: false, sysIcons: true, skills: false, aux: false, camera: false, rightClickMove: false, joystick: false, team: false, chat: false, ping: false, jump: false },
    MINIGAME:       { label: "小遊戲",   hud: false, minimap: false, sysIcons: true, skills: false, aux: false, camera: false, rightClickMove: false, joystick: false, team: false, chat: false, ping: false, jump: false },
    ZEN_MODE:       { label: "純淨模式", hud: false, minimap: false, sysIcons: false, skills: false, aux: false, camera: false, rightClickMove: true,  joystick: true,  team: false, chat: false, ping: false, jump: true  }
  });

  /* ---- 極簡狀態容器（取代 Context／Zustand）：get／set／subscribe ---- */
  function createStore(init) {
    var state = Object.assign({}, init), subs = [];
    return {
      get: function () { return state; },
      set: function (patch) {
        var prev = state; state = Object.assign({}, state, typeof patch === "function" ? patch(state) : patch);
        subs.slice().forEach(function (f) { try { f(state, prev); } catch (e) { console.error(e); } });
      },
      subscribe: function (f) { subs.push(f); return function () { subs = subs.filter(function (x) { return x !== f; }); }; }
    };
  }

  /* ---- 8 顆技能鈕＝技能欄 1～8（跟遊戲裡的技能欄位、七本技能書一致）----
   *   按鍵：Q W E R → 技能欄 1～4、A S D F → 技能欄 5～8；G＝抓取／進入（2026-12-19 起獨立，不佔技能欄）
   *   技能內容由 skills.js 的 pos（欄位）決定：共用技能（沒有 only）＋該導師元素專用的特殊技能 */
  var SLOT_KEY = { 1: "Q", 2: "W", 3: "E", 4: "R", 5: "A", 6: "S", 7: "D", 8: "F" };
  var SKILL_KEYS = ["Q", "W", "E", "R", "A", "S", "D", "F"];   // 技能列的排列順序＝技能欄 1～8
  var KEY_SLOT = {}; Object.keys(SLOT_KEY).forEach(function (n) { KEY_SLOT[SLOT_KEY[n]] = +n; });
  // fallback：該元素還沒有特殊技能時，技能欄 4～7 先顯示設定檔裡的原創技能名稱（未開放）
  var MENTORS = [
    { id: "earth", zh: "地", name: "地元素導師", char: "earth-boy" },
    { id: "water", zh: "水", name: "水元素導師", char: "water-boy" },
    { id: "fire",  zh: "火", name: "火元素導師", char: "fire-boy",  fallback: ["fire_basic", "fire_defense", "fire_attack", "fire_ultimate"] },
    { id: "wind",  zh: "風", name: "風元素導師", char: "wind-boy",  fallback: ["wind_charge"] },
    { id: "light", zh: "光", name: "光元素導師", char: "light-boy", fallback: ["light_charge"] }
  ];

  // 輔助功能（不佔技能欄）：B 回到世界樹（LoL 的回城鍵，只有鍵盤）
  var AUX = [
    { key: "B", id: "warp_tree", icon: "🌳", name: "回到世界樹", cooldown: 60 }
  ];

  // 右上角系統圖示
  var SYS = [
    { id: "mentor",   icon: "🧙", name: "導師（Tab）" },
    { id: "wardrobe", icon: "👘", name: "換裝" },
    { id: "settings", icon: "⚙️", name: "設定" },
    { id: "zen",      icon: "🍃", name: "純淨模式（H）" }
  ];

  /* ---- Mock：3D 學院地圖（取自 world/js/maps/academy-hub.js 的配置座標 x,z，單位＝配置單位）----
   *   「光之道路」目前用地圖上的發光步道（bridge）位置代替 */
  var MAP = {
    bounds: { x0: -48, x1: 48, z0: -52, z1: 40 },
    areas: [
      { id: "hall",  name: "智慧殿堂", x: 0,     z: -31,   color: "#9fe9ff" },
      { id: "water", name: "智慧村・水學院", x: -31, z: 6.5, color: "#9fe9ff" },
      { id: "earth", name: "養生村・地學院", x: -39.2, z: -26.2, color: "#c9ffb0" },
      { id: "wind",  name: "共創村・風學院", x: 30.2, z: 4, color: "#d9b8ff" },
      { id: "mentor", name: "導師村・知識殿堂", x: 35.4, z: -20, color: "#ffd58a" },
      { id: "tree",  name: "世界樹", x: 32, z: -45, color: "#ffe39a" },
      { id: "light", name: "圓滿村・光學院", x: 25.2, z: 26.4, color: "#ffd0e4" }
    ],
    lightRoads: [
      [[0, 29.4], [0, 11.6]], [[-10, 1.6], [-14.6, 3.6], [-19.4, 5.3]], [[-16, -24], [-20.6, -24.6], [-25.6, -25]],
      [[10, 1.6], [15, 3], [20.5, 3.8]], [[16, -22], [19.6, -21.5], [24, -21]], [[26.5, -26.2], [26.2, -31.5], [27.6, -37.8]],
      [[1.2, 22.4], [7, 24], [14.6, 25.6]]
    ],
    spawn: { x: 0, z: 30 }
  };

  // 從 skills.js 讀技能資料；沒有就給「未開放」
  function skillInfo(id) {
    var list = (w.MFCHAR_SKILLS && w.MFCHAR_SKILLS.skills) || [];
    var k = id ? list.filter(function (s) { return s.id === id; })[0] : null;
    if (!k) return { id: id, name: "未開放", icon: "🔒", cooldown: 0, ready: false, desc: "" };
    return { id: k.id, name: k.label || k.id, short: k.short || k.label, icon: k.icon || "✦", cooldown: +k.cooldown || 0, ready: !!k.ready, desc: k.desc || "" };
  }
  // 某位導師的 8 顆技能鈕：[{ key, slot, name, icon, cooldown, ready, desc }]，依 SKILL_KEYS 排序
  function mentorSkills(m) {
    var list = (w.MFCHAR_SKILLS && w.MFCHAR_SKILLS.skills) || [];
    return SKILL_KEYS.map(function (key) {
      var slot = KEY_SLOT[key], s;
      {
        var k = list.filter(function (x) { return x.ready && x.pos === slot && (!x.only || x.only === m.id); })[0];
        if (k) { s = skillInfo(k.id); s.pic = w.MFCHAR_SKILLS.picOf ? w.MFCHAR_SKILLS.picOf(k, m.id) : ""; }
        else s = skillInfo(m.fallback && slot >= 4 && slot <= 7 ? m.fallback[slot - 4] : null);
        if (k == null && s.id) s.ready = false;
      }
      s.key = key; s.slot = slot; return s;
    });
  }
  function elementColor(id) {
    var e = w.MFCHAR_SKILLS && w.MFCHAR_SKILLS.elements && w.MFCHAR_SKILLS.elements[id];
    return e ? "#" + ("000000" + e.color.toString(16)).slice(-6) : "#9fe9ff";
  }

  // 「LoL 操作模式」開關：預設關閉；記在本機（swt- 開頭＝不同步雲端）。展示頁一律開啟
  var LOL_KEY = "swt-ui-lol";
  var lolMode = {
    get: function () { try { return w.localStorage.getItem(LOL_KEY) === "1"; } catch (e) { return false; } },
    set: function (on) { try { w.localStorage.setItem(LOL_KEY, on ? "1" : "0"); } catch (e) {} }
  };

  MFUI.UI_STATE = UI_STATE;
  MFUI.STATE_CONFIG = STATE_CONFIG;
  MFUI.createStore = createStore;
  MFUI.MOCK = { MENTORS: MENTORS, AUX: AUX, SYS: SYS, MAP: MAP, SKILL_KEYS: SKILL_KEYS, SLOT_KEY: SLOT_KEY, KEY_SLOT: KEY_SLOT };
  MFUI.skillInfo = skillInfo;
  MFUI.mentorSkills = mentorSkills;
  MFUI.elementColor = elementColor;
  MFUI.lolMode = lolMode;
  // 七本技能書的名稱（有 character/skills/books.js 就用它的）
  MFUI.bookNames = function () { return (w.MFCHAR_BOOKS && w.MFCHAR_BOOKS.names) || ["日・生活技能", "月・情緒", "地元素", "水元素", "火元素", "風元素", "光元素"]; };
  MFUI.bookLocked = function (n) { var B = w.MFChar && w.MFChar.SkillBook; return !!(B && B.locked && B.locked(n)); };      // 其他元素的書：要換造型才能用
  MFUI.nextBook = function (n) { for (var i = 0; i < 7; i++) { n = n % 7 + 1; if (!MFUI.bookLocked(n)) break; } return n; };
  // 初始狀態
  MFUI.initialState = function () {
    return { ui: UI_STATE.EXPLORE, prevUi: UI_STATE.EXPLORE, mentor: 0, energy: 82, energyMax: 100, cooldowns: {}, camLock: false,
      player: { x: MAP.spawn.x, z: MAP.spawn.z }, moveTo: null, area: "", layout: "auto", inputMode: "", orient: "landscape",
      remotes: [], chat: [], pings: [], typing: false, book: 7, bookMenu: false };
  };
})(window);
