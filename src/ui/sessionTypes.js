/* ============================================================================
 * sessionTypes.js — UI 殼層：多人連線的資料格式（JSDoc，對應 sessionTypes.ts）
 *   只有型別說明與常數，不含邏輯；multiplayerHUD.js、PartyBar.js、mockMultiplayer.js 都用這些格式。
 * ========================================================================== */
/**
 * @typedef {"gather"|"onMyWay"|"lookHere"|"celebrate"} PingType
 *
 * @typedef {"EXPLORE"|"MENTOR_INSPECT"|"MINIGAME"|"ZEN_MODE"} UIMode
 *
 * @typedef {Object} RemotePlayerHUD
 * @property {string} id
 * @property {string} name
 * @property {string} avatarUrl      頭像圖片網址（空字串＝顯示名字第一個字）
 * @property {string} elementColor   五元素外框色票
 * @property {string} regionId       所在區域（供小地圖定位）
 * @property {{ x: number, z: number }} position
 * @property {UIMode} mode
 * @property {boolean} [party]        是不是隊友（3D 學院 partyHUD.js：隊友藍、其他玩家白）
 * @property {number} [hp]
 * @property {number} [hpMax]
 * @property {boolean} [combat]       戰鬥中：頭頂名字下方顯示血條（扣血後 5 秒內也會自動顯示）
 *
 * @typedef {Object} ChatMessageHUD
 * @property {string} id
 * @property {string} senderName     空字串＝系統訊息
 * @property {string} text
 * @property {number} timestamp
 *
 * @typedef {Object} PingHUD          信號（畫面與小地圖顯示 4 秒）
 * @property {string} id
 * @property {PingType} type
 * @property {number} x
 * @property {number} z
 * @property {string} by             發出者名字
 * @property {string} color
 * @property {number} t              performance.now() 時間
 */
(function (w) {
  "use strict";
  var MFUI = w.MFUI = w.MFUI || {};
  MFUI.PING_TYPES = Object.freeze(["gather", "onMyWay", "lookHere", "celebrate"]);
  MFUI.UI_MODES = Object.freeze(["EXPLORE", "MENTOR_INSPECT", "MINIGAME", "ZEN_MODE"]);
})(window);
