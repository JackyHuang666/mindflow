/*!
 * ClimbSystem — 預設技能：攀爬（不需要技能欄位，依場景自動觸發）
 *
 *   爬牆   ：面前 0.9～1.7 m 高的牆，按「跳躍」→ 攀爬上去（動作庫「攀爬」）
 *   爬下牆 ：站在 0.6～1.7 m 的高台／凹陷邊緣、面向下方，按「跳躍」→ 轉身爬下去（動作庫「爬下牆」）
 *   爬梯子 ：走向梯子（或在梯子前按跳躍）自動爬上去；在梯子頂端按跳躍＝爬下來（動作庫「爬梯子」→ 爬升循環 → 「攀爬」上平台）
 *   爬繩   ：走向繩子（或在繩子前按跳躍）自動爬上去；在繩子頂端按跳躍＝爬下來（動作庫「爬繩」）
 *   拿著東西時不會攀爬（照常跳躍）。
 *
 * 用法：
 *   var cs = MFChar.ClimbSystem({ THREE, player, heightAt: function (x, z) { return 地面高度; },
 *                                 climbables: [{ type: "ladder"|"rope", x, z, yaw, bottom, top, exit: { x, z } }], loadFBX });
 *   每幀：cs.update(dt)（自動觸發梯子、繩子）
 *   x, z＝站在梯子／繩子前的位置；yaw＝爬的時候面向（朝梯子／牆）；exit＝爬上去後站的位置（平台上）
 */
(function (w) {
  "use strict";
  var NS = w.MFChar, M = NS.math;
  var CLIPS = { climb: "climb", climbDown: "climbDown", ladder: "ladder", rope: "climbRope" };   // 動作庫 id
  var UP = [0.9, 1.7], DOWN = [0.6, 1.7], STEP = 0.45;

  function sm(a, b, u) { var k = M.clamp((u - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }
  function lerp(a, b, k) { return a + (b - a) * k; }

  function ClimbSystem(o) {
    this.o = o; this.THREE = o.THREE; this.player = o.player;
    this.climbables = o.climbables || [];
    this.cool = 0;
    var self = this, pl = this.player;
    pl.controller.climbCheck = function (c) { return self.check(c); };
    pl.on("character", function () { self.bake(); });
    this.bake();
  }
  var P = ClimbSystem.prototype;

  /** 載入並轉換四個攀爬動作（垂直、水平位移都拿掉，改由程式移動角色） */
  P.bake = function () {
    var self = this, rig = this.player.rig;
    if (!rig || !rig.bones || !NS.MixamoClip) return;
    var lib = w.MFCHAR_ANIMS || [];
    Object.keys(CLIPS).forEach(function (k) {
      var e = lib.filter(function (x) { return x.id === CLIPS[k] && x.file; })[0]; if (!e) return;
      self.o.loadFBX(e).then(function (src) {
        if (self.player.rig !== rig) return;
        rig.__climb = rig.__climb || {};
        if (!rig.__climb[k]) rig.__climb[k] = NS.MixamoClip.bake(rig, src, { name: "climb_" + k, stripY: true, ground: false, mirror: e.mirror });
        var r = rig.__climb[k]; self.player.lib.clips["climb_" + k] = r.clip;
        (rig.__climbInfo = rig.__climbInfo || {})[k] = { name: "climb_" + k, dur: r.info.duration };
      }, function (err) { console.error(err); });
    });
  };
  P.clip = function (k) { var rig = this.player.rig, c = rig && rig.__climbInfo; return c && c[k]; };
  P.ready = function () { return !!(this.clip("climb") && this.clip("climbDown") && this.clip("ladder") && this.clip("rope")); };
  P.h = function (x, z) { var v = this.o.heightAt(x, z); return v == null ? 0 : v; };

  /** 按跳躍時：面前有可以爬的東西就回傳攀爬計畫 */
  P.check = function (c) {
    if (!this.ready() || this.cool > 0) return null;
    var cb = this.nearClimbable(c, false); if (cb) return this.planClimbable(cb, c);
    var top = this.nearTop(c); if (top) return this.planDownClimbable(top, c);
    return this.planWall(c) || this.planEdge(c);
  };
  /** 正前方的牆：往前取樣，第一個比腳下高出一個台階的點＝牆面 */
  P.probe = function (c, test) {
    var fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), y0 = c.pos.y, prev = 0;
    for (var d = 0.1; d <= 0.85; d += 0.05) {
      var h = this.h(c.pos.x + fx * d, c.pos.z + fz * d);
      if (test(h - y0)) {
        var a = prev, b = d;                                     // 二分法找出牆面確切位置
        for (var i = 0; i < 6; i++) { var m = (a + b) / 2; if (test(this.h(c.pos.x + fx * m, c.pos.z + fz * m) - y0)) b = m; else a = m; }
        return { d: b, h: h, fx: fx, fz: fz };
      }
      prev = d;
    }
    return null;
  };
  P.planWall = function (c) {
    var r = c.p.radius, w0 = this.probe(c, function (dh) { return dh > STEP; });
    if (!w0) return null;
    var y0 = c.pos.y, top = w0.h, H = top - y0;
    if (H < UP[0] || H > UP[1]) return null;
    var ex = c.pos.x + w0.fx * (w0.d + 0.45), ez = c.pos.z + w0.fz * (w0.d + 0.45);
    if (Math.abs(this.h(ex, ez) - top) > 0.12) return null;     // 牆頂要站得上去
    var sx = c.pos.x + w0.fx * (w0.d - r - 0.04), sz = c.pos.z + w0.fz * (w0.d - r - 0.04), yaw = c.yaw;
    return { kind: "wall", segs: [this.climbSeg(sx, sz, y0, ex, ez, top, yaw, 0)] };
  };
  /** 「攀爬」動作：先往上（手搭牆頂），最後往前站上去 */
  P.climbSeg = function (sx, sz, y0, ex, ez, top, yaw, pre) {
    var cl = this.clip("climb"), spd = 1.6, x0 = null, z0 = null;
    return { clip: cl.name, speed: spd, dur: cl.dur / spd, yaw: yaw, path: function (u, out) {
      if (x0 == null) { x0 = out.x; z0 = out.z; }
      var a = sm(0, 0.12, u), k = sm(0.55, 0.95, u);             // 前 12%：貼到牆前；55%～95%：往前站上牆頂
      out.x = lerp(lerp(x0, sx, a), ex, k); out.z = lerp(lerp(z0, sz, a), ez, k);
      out.y = lerp(y0, top, sm(pre ? 0 : 0.1, 0.7, u));
    } };
  };
  /** 高台／凹陷邊緣：正前方地面低 0.6～1.7 m → 轉身爬下去 */
  P.planEdge = function (c) {
    var r = c.p.radius, e = this.probe(c, function (dh) { return dh < -STEP; });
    if (!e) return null;
    var y0 = c.pos.y, D = y0 - e.h;
    if (D < DOWN[0] || D > DOWN[1]) return null;
    var bx = c.pos.x + e.fx * (e.d + 0.6), bz = c.pos.z + e.fz * (e.d + 0.6);
    if (Math.abs(this.h(bx, bz) - e.h) > 0.12) return null;     // 下面要是平地
    var ex = c.pos.x + e.fx * e.d, ez = c.pos.z + e.fz * e.d;   // 邊緣
    return { kind: "edge", segs: this.downSegs(ex, ez, e.fx, e.fz, y0, e.h, c.yaw + Math.PI, r) };
  };
  /** 爬下：轉身面向牆，從邊緣慢慢往下，最後離牆一小步 */
  P.downSegs = function (ex, ez, fx, fz, y0, y1, yaw, r) {
    var cd = this.clip("climbDown"), spd = 1.6, D = y0 - y1, hx = ex + fx * (r + 0.04), hz = ez + fz * (r + 0.04), x0, z0;
    return [
      { clip: cd.name, loop: true, speed: spd, dur: 0.35, yaw: yaw, path: function (u, out) {   // 轉身、移到邊緣外，身體掛在牆上
        if (x0 == null) { x0 = out.x; z0 = out.z; }
        out.x = lerp(x0, hx, sm(0, 1, u)); out.z = lerp(z0, hz, sm(0, 1, u)); out.y = y0 - 0.25 * sm(0.3, 1, u);
      } },
      { loop: true, dur: Math.max(0.8, (D - 0.25) / 0.5), yaw: yaw, path: function (u, out) { out.x = hx; out.z = hz; out.y = lerp(y0 - 0.25, y1, u); } }
    ];
  };

  /* ---------- 梯子、繩子 ---------- */
  /** 站在梯子／繩子前（水平 0.6 m 內、高度在底部附近）；move＝true 時還要正在往梯子走 */
  P.nearClimbable = function (c, move) {
    for (var i = 0; i < this.climbables.length; i++) {
      var cb = this.climbables[i], dx = cb.x - c.pos.x, dz = cb.z - c.pos.z;
      if (Math.hypot(dx, dz) > 0.6 || Math.abs(c.pos.y - (cb.bottom || 0)) > 0.3) continue;
      if (move) {
        if (c.inputDir.mag < 0.3) continue;
        var want = cb.yaw, mv = Math.atan2(c.inputDir.x, c.inputDir.z);
        if (Math.abs(M.angleDiff(mv, want)) > 0.9) continue;   // 搖桿往梯子的方向推
      }
      return cb;
    }
    return null;
  };
  /** 站在梯子／繩子頂端（平台上的出口附近） */
  P.nearTop = function (c) {
    for (var i = 0; i < this.climbables.length; i++) {
      var cb = this.climbables[i];
      if (Math.hypot(cb.exit.x - c.pos.x, cb.exit.z - c.pos.z) < 0.55 && Math.abs(c.pos.y - cb.top) < 0.3) return cb;
    }
    return null;
  };
  P.planClimbable = function (cb, c) {
    var y0 = c.pos.y, top = cb.top, H = top - y0, yaw = cb.yaw, segs = [], x0, z0, lift = Math.max(y0, top - 0.9);
    if (cb.type === "ladder") {
      var ld = this.clip("ladder");
      segs.push({ clip: ld.name, speed: 1.2, dur: ld.dur / 1.2 * 0.55, yaw: yaw, path: function (u, out) {   // 踏上梯子
        if (x0 == null) { x0 = out.x; z0 = out.z; }
        out.x = lerp(x0, cb.x, sm(0, 0.4, u)); out.z = lerp(z0, cb.z, sm(0, 0.4, u)); out.y = lerp(y0, y0 + 0.3, sm(0.3, 1, u));
      } });
      y0 += 0.3;
    } else {
      segs.push({ clip: this.clip("rope").name, loop: true, speed: 1.3, dur: 0.3, yaw: yaw, path: function (u, out) {   // 抓住繩子
        if (x0 == null) { x0 = out.x; z0 = out.z; }
        out.x = lerp(x0, cb.x, sm(0, 1, u)); out.z = lerp(z0, cb.z, sm(0, 1, u)); out.y = y0 + 0.1 * u;
      } });
      y0 += 0.1;
    }
    var ya = y0;
    if (lift > ya + 0.05) segs.push({ clip: this.clip("rope").name, loop: true, speed: cb.type === "ladder" ? 1.5 : 1.3, fade: 0.25, dur: (lift - ya) / (cb.type === "ladder" ? 0.75 : 0.6), yaw: yaw,
      path: function (u, out) { out.x = cb.x; out.z = cb.z; out.y = lerp(ya, lift, u); } });                         // 一路往上爬
    segs.push(this.climbSeg(cb.x, cb.z, Math.max(lift, ya), cb.exit.x, cb.exit.z, top, yaw, 1));                      // 最後翻上平台
    return { kind: cb.type, segs: segs };
  };
  P.planDownClimbable = function (cb, c) {
    var y0 = c.pos.y, x0, z0, segs = [{ clip: this.clip("climbDown").name, loop: true, speed: 1.6, dur: 0.45, yaw: cb.yaw, path: function (u, out) {   // 轉身、移到梯子／繩子上
      if (x0 == null) { x0 = out.x; z0 = out.z; }
      out.x = lerp(x0, cb.x, sm(0, 1, u)); out.z = lerp(z0, cb.z, sm(0, 1, u)); out.y = y0 - 0.3 * sm(0.4, 1, u);
    } }];
    var ya = y0 - 0.3, yb = cb.bottom || 0;
    segs.push({ clip: cb.type === "rope" ? this.clip("rope").name : null, loop: true, speed: 1.3, dur: Math.max(0.6, (ya - yb) / 0.8), yaw: cb.yaw,
      path: function (u, out) { out.x = cb.x; out.z = cb.z; out.y = lerp(ya, yb, u); } });
    return { kind: cb.type + "Down", segs: segs };
  };

  /** 每幀：走向梯子、繩子時自動開始攀爬 */
  P.update = function (dt) {
    if (this.cool > 0) this.cool -= dt;
    var pl = this.player, c = pl.controller;
    if (pl.sm.state === "CLIMB") { this.cool = 0.4; return; }
    if (!this.ready() || this.cool > 0) return;
    var cb = this.nearClimbable(c, true);
    if (cb && pl.sm.climb(this.planClimbable(cb, c))) this.cool = 0.4;
  };

  NS.ClimbSystem = function (o) { return new ClimbSystem(o); };
})(window);
