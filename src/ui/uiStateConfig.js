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
    EXPLORE:        { label: "探索",     hud: true,  minimap: true,  sysIcons: true, skills: true,  aux: true,  camera: true,  rightClickMove: true,  joystick: true  },
    MENTOR_INSPECT: { label: "導師檢視", hud: true,  minimap: false, sysIcons: true, skills: false, aux: false, camera: false, rightClickMove: false, joystick: false },
    MINIGAME:       { label: "小遊戲",   hud: false, minimap: false, sysIcons: true, skills: false, aux: false, camera: false, rightClickMove: false, joystick: false },
    ZEN_MODE:       { label: "純淨模式", hud: false, minimap: false, sysIcons: false, skills: false, aux: false, camera: false, rightClickMove: true,  joystick: true  }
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

  /* ---- Mock：五元素導師的 Q／W／E／R（技能 id 取自 skills.js，名稱、圖示、冷卻由該檔讀取）----
   *   地、水：特殊技能 1～4（使命傳承）；不足的格子補共用技能（能量球、範圍魔法）
   *   火：沿用設定檔裡的火焰彈／火焰護盾／烈焰斬／火鳳燎原（尚未開發 → 顯示「未開放」）
   *   風、光：只有蓄力技能，其餘未開放 */
  var MENTORS = [
    { id: "earth", zh: "地", name: "地元素導師", char: "earth-boy",  skills: ["earth_terra_blueprint", "earth_boulder_carry", "earth_immovable_ward", "earth_pulse"], extra: ["earth_bulwark"] },
    { id: "water", zh: "水", name: "水元素導師", char: "water-boy",  skills: ["water_tidal_eye", "water_spring_sonar", "fire_charge_ball", "aoe_area_magic"] },
    { id: "fire",  zh: "火", name: "火元素導師", char: "fire-boy",   skills: ["fire_basic", "fire_defense", "fire_attack", "fire_ultimate"] },
    { id: "wind",  zh: "風", name: "風元素導師", char: "wind-boy",   skills: ["wind_charge", "fire_charge_ball", "aoe_area_magic", null] },
    { id: "light", zh: "光", name: "光元素導師", char: "light-boy",  skills: ["light_charge", "fire_charge_ball", "aoe_area_magic", null] }
  ];
  var SKILL_KEYS = ["Q", "W", "E", "R"];

  // D／F 輔助功能（功能文字為暫定，之後接到 3D 學院時再對應實際功能）
  var AUX = [
    { key: "D", id: "warp_tree", icon: "🌳", name: "回到世界樹", cooldown: 60 },
    { key: "F", id: "sand_art",  icon: "⏳", name: "開啟沙畫",   cooldown: 5 }
  ];

  // 右上角系統圖示
  var SYS = [
    { id: "mentor",   icon: "🧙", name: "導師（C）" },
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
  function mentorSkills(m) {
    return SKILL_KEYS.map(function (key, i) { var s = skillInfo(m.skills[i]); s.key = key; return s; });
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
  MFUI.MOCK = { MENTORS: MENTORS, AUX: AUX, SYS: SYS, MAP: MAP, SKILL_KEYS: SKILL_KEYS };
  MFUI.skillInfo = skillInfo;
  MFUI.mentorSkills = mentorSkills;
  MFUI.elementColor = elementColor;
  MFUI.lolMode = lolMode;
  // 初始狀態
  MFUI.initialState = function () {
    return { ui: UI_STATE.EXPLORE, prevUi: UI_STATE.EXPLORE, mentor: 0, energy: 82, energyMax: 100, cooldowns: {}, camLock: false,
      player: { x: MAP.spawn.x, z: MAP.spawn.z }, moveTo: null, area: "", layout: "auto", inputMode: "", orient: "landscape" };
  };
})(window);
