/*!
 * MFWorld 串流載入管理員（P1 最小版）：地圖模組依玩家距離載入／卸載，卸載時釋放幾何並從碰撞、動畫、傳送入口等清單移除。
 *
 * 模組定義（放在 js/maps/<名稱>.js，登錄到 MFWorld.modules）：
 *   MFWorld.modules["demo-bridge-isle"] = {
 *     id: "demo-bridge-isle", name: "示範橋島",
 *     bounds: { x: 700, z: 0, r: 60 },        // 公尺（引擎座標）：模組佔用的圓形範圍，距離都從這個圓的邊緣算起
 *     seed: 5,
 *     build: function (c) { c.island({...}); c.bridge({...}); }   // c 是模組自己的 ctx，API 跟主地圖相同（座標用配置單位，乘上主地圖比例）
 *   };
 *
 * 規則：
 *   - 到模組邊緣 < LOAD 公尺才建立；> UNLOAD 公尺就卸載（兩個門檻有差距，避免在邊界來回載入）。預設 450／520，跟 50 地圖藍圖相同。
 *   - 同時載入的模組上限 max（手機 3、中畫質 4、高畫質 5）；超過就卸載最遠的。
 *   - 每次 update 最多載入 1 個模組（避免同一幀蓋兩張地圖）。
 *   - 模組共用主 ctx 的貼圖、材質、幾何快取（opt.shareFrom），只有自己的碰撞、合併網格、根群組是獨立的。
 *   - 這一版是同步建構（會有一次停頓）；之後再改成分段非同步。模組內不要用小草（grass）：小草由主地圖 grassAround 管理。
 * 開關：網址 ?stream=0 完全不啟用（預設啟用，但沒有登錄任何模組時什麼都不做）。
 */
(function (w) {
  "use strict";
  var MW = w.MFWorld = w.MFWorld || {};
  MW.modules = MW.modules || {};
  var LISTS = ["anims", "labels", "portals", "lights", "glowables", "glowSprites", "lifts", "clickables", "interacts", "warps"];
  var PHYS = ["regions", "circles", "boxes", "solids", "grids"];

  function Streamer(THREE, scene, main, opt) {
    opt = opt || {};
    this.THREE = THREE; this.scene = scene; this.main = main;
    this.LOAD = opt.load || 450; this.UNLOAD = opt.unload || 520;
    this.max = opt.max || (main.phone ? 3 : main.q === "high" || main.q === "ultra" ? 5 : 4);
    this.defs = {}; this.loaded = {}; this.log = [];
    this.onLoad = opt.onLoad || null; this.onUnload = opt.onUnload || null;
  }
  var P = Streamer.prototype;
  P.register = function (def) { if (def && def.id && def.build && def.bounds) this.defs[def.id] = def; return this; };
  P.dist = function (id, x, z) { var b = this.defs[id].bounds; return Math.max(0, Math.hypot(x - b.x, z - b.z) - b.r); };
  P.isLoaded = function (id) { return !!this.loaded[id]; };

  P.load = function (id) {
    var def = this.defs[id], main = this.main; if (!def || this.loaded[id]) return null;
    var t0 = performance.now();
    var sub = MW.createContext(this.THREE, this.scene, { quality: main.q, phone: main.phone, art: main.art, scale: main.S, seed: def.seed || 1234, shareFrom: main });
    sub.root.name = "Module:" + id; sub.live.name = "ModuleLive:" + id;
    def.build(sub);
    sub.finish();
    var rec = { id: id, ctx: sub, phys: {}, lists: {}, buildMs: 0 };
    PHYS.forEach(function (k) {                                       // 碰撞資料併進主 physics（記下來，卸載時照物件移除）
      var a = sub.phys[k]; if (!a || !a.length) return;
      var dst = main.phys[k] || (main.phys[k] = []); rec.phys[k] = a.slice(); a.forEach(function (x) { dst.push(x); });
    });
    LISTS.forEach(function (k) {                                      // 動畫、地名牌、傳送入口、光暈…併進主清單
      var a = sub[k]; if (!a || !a.length) return;
      var dst = main[k] || (main[k] = []); rec.lists[k] = a.slice(); a.forEach(function (x) { dst.push(x); });
    });
    rec.buildMs = Math.round(performance.now() - t0);
    this.loaded[id] = rec; this.log.push("load " + id + " " + rec.buildMs + "ms");
    if (this.onLoad) this.onLoad(id, rec);
    return rec;
  };

  function removeAll(dst, items) { if (!dst) return; items.forEach(function (x) { var i = dst.indexOf(x); if (i >= 0) dst.splice(i, 1); }); }
  P.unload = function (id) {
    var rec = this.loaded[id], main = this.main; if (!rec) return false;
    Object.keys(rec.phys).forEach(function (k) { removeAll(main.phys[k], rec.phys[k]); });
    Object.keys(rec.lists).forEach(function (k) { removeAll(main[k], rec.lists[k]); });
    rec.ctx.dispose();                                                // 釋放這個模組自己的幾何，並把 root／live 從場景移除
    delete this.loaded[id]; this.log.push("unload " + id);
    if (this.onUnload) this.onUnload(id);
    return true;
  };

  /** 每幀（或每 0.25 秒）呼叫：依玩家位置決定載入／卸載。回傳這次載入或卸載的 id（沒有則 null）。 */
  P.update = function (x, z) {
    var self = this, ids = Object.keys(this.defs), acted = null;
    ids.forEach(function (id) { if (self.loaded[id] && self.dist(id, x, z) > self.UNLOAD) { self.unload(id); acted = "-" + id; } });
    var want = ids.filter(function (id) { return !self.loaded[id] && self.dist(id, x, z) < self.LOAD; }).sort(function (a, b) { return self.dist(a, x, z) - self.dist(b, x, z); });
    if (want.length) {
      var loadedIds = Object.keys(this.loaded);
      while (loadedIds.length >= this.max) {                          // 超過上限：卸載最遠的
        loadedIds.sort(function (a, b) { return self.dist(b, x, z) - self.dist(a, x, z); });
        var far = loadedIds.shift(); if (self.dist(far, x, z) <= self.dist(want[0], x, z)) return acted; self.unload(far);
      }
      if (this.load(want[0])) acted = "+" + want[0];
    }
    return acted;
  };
  P.stats = function () { var o = { loaded: Object.keys(this.loaded), max: this.max, load: this.LOAD, unload: this.UNLOAD, log: this.log.slice(-10) }; return o; };

  MW.createStreamer = function (THREE, scene, main, opt) { return new Streamer(THREE, scene, main, opt); };
})(window);
