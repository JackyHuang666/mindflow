/*!
 * ClimbSystem — 預設技能：攀爬（不需要技能欄位，依場景按「跳躍」觸發）
 *
 *   按「跳躍」先攀附，之後由玩家操作上下才移動（搖桿／方向鍵：上＝往上爬、下＝往下爬、不動＝停在原地）：
 *     牆（岩石）：面前 0.9～1.5 m 高的牆 → 攀附在牆上；爬到頂端自動翻上去，往下爬到底＝回到地面
 *     高台／坑的邊緣：前方低 0.6～1.5 m → 轉身攀附在邊緣；往下爬到底＝下到低處，往上＝翻回上面
 *     梯子、繩子：站在前面（或在頂端）按跳躍 → 攀附；爬到頂端翻上平台、爬到底回到地面
 *   攀附中按跳躍：離地 1.5 m 以內＝放手落下；更高的地方不能放手。
 *   前方低超過 1.5 m 的邊緣：不能往下跳（避免高處墜落）。拿著東西時不攀爬（照常跳躍）。
 *
 * 用法：
 *   var cs = MFChar.ClimbSystem({ THREE, player, heightAt: function (x, z) { return 地面高度; },
 *                                 climbables: [{ type: "ladder"|"rope", x, z, yaw, bottom, top, exit: { x, z } }], loadFBX, hint });
 *   每幀：cs.update(dt)（靠近可攀爬的地方時提示「按跳躍」）
 *   x, z＝攀附位置；yaw＝攀爬時的面向（朝梯子／牆）；exit＝爬上去後站的位置（平台上）
 */
(function (w) {
  "use strict";
  var NS = w.MFChar, M = NS.math;
  var CLIPS = { climb: "climb", climbDown: "climbDown", ladder: "ladder", rope: "climbRope" };   // 動作庫 id
  var UP = [0.9, 1.55], DOWN = [0.6, 1.5], STEP = 0.45, SAFE = 1.5, REACH = 0.9;   // REACH：攀附時手到腳的高度（爬到「頂端－REACH」就翻上去）

  function sm(a, b, u) { var k = M.clamp((u - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }
  function lerp(a, b, k) { return a + (b - a) * k; }

  function ClimbSystem(o) {
    this.o = o; this.THREE = o.THREE; this.player = o.player;
    this.climbables = o.climbables || [];
    this.hintKey = "";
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
  P.ready = function () { return !!(this.clip("climb") && this.clip("climbDown") && this.clip("rope")); };
  P.h = function (x, z) { var v = this.o.heightAt(x, z); return v == null ? (this.o.nullAs != null ? this.o.nullAs : 0) : v; };   // nullAs：沒有地面（例如浮島外）當成很深

  /** 按跳躍時：面前有可以攀附的東西就回傳攀爬計畫；太高的邊緣回傳 { blocked } */
  P.check = function (c) {
    if (!this.ready()) return null;
    var cb = this.nearClimbable(c); if (cb) return this.planClimbable(cb, c);
    var top = this.nearTop(c); if (top) return this.planDownClimbable(top, c);
    return this.planWall(c) || this.planEdge(c);
  };
  /** 正前方取樣：第一個符合 test(高低差) 的點 */
  P.probe = function (c, test, maxD) {
    var fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), y0 = c.pos.y, prev = 0;
    for (var d = 0.1; d <= (maxD || 0.85); d += 0.05) {
      var h = this.h(c.pos.x + fx * d, c.pos.z + fz * d);
      if (test(h - y0)) {
        var a = prev, b = d;                                     // 二分法找出牆面／邊緣確切位置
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
    var hx = c.pos.x + w0.fx * (w0.d - r - 0.04), hz = c.pos.z + w0.fz * (w0.d - r - 0.04);
    return this.hangPlan({ kind: "wall", x: hx, z: hz, yaw: c.yaw, bottom: y0, top: top, exit: { x: ex, z: ez }, down: { x: hx - w0.fx * 0.25, z: hz - w0.fz * 0.25 },
      upClip: "rope", downClip: "climbDown", from: y0, to: y0 + 0.2 });
  };
  /** 高台／坑的邊緣：正前方地面低 0.6～1.5 m → 轉身攀附；超過 1.5 m＝不能往下跳 */
  P.planEdge = function (c) {
    var r = c.p.radius, sp = Math.hypot(c.vel.x, c.vel.z);
    var e = this.probe(c, function (dh) { return dh < -STEP; }, 0.85 + Math.min(0.6, sp * 0.35));   // 跑步時看遠一點（跳出去會落到更遠）
    if (!e) return null;
    var y0 = c.pos.y, D = y0 - e.h;
    if (D > DOWN[1] + 0.01) return { blocked: "太高了，不能往下跳" };
    if (D < DOWN[0] || e.d > 0.85) return null;
    var bx = c.pos.x + e.fx * (e.d + 0.6), bz = c.pos.z + e.fz * (e.d + 0.6);
    if (Math.abs(this.h(bx, bz) - e.h) > 0.12) return null;     // 下面要是平地
    var ex = c.pos.x + e.fx * e.d, ez = c.pos.z + e.fz * e.d;   // 邊緣
    var hx = ex + e.fx * (r + 0.04), hz = ez + e.fz * (r + 0.04);
    return this.hangPlan({ kind: "edge", x: hx, z: hz, yaw: c.yaw + Math.PI, bottom: e.h, top: y0,
      exit: { x: ex - e.fx * 0.45, z: ez - e.fz * 0.45 }, down: { x: hx + e.fx * 0.25, z: hz + e.fz * 0.25 },
      upClip: "rope", downClip: "climbDown", from: y0, to: y0 - REACH, fromTop: true });
  };

  /* ---------- 梯子、繩子 ---------- */
  P.nearClimbable = function (c) {
    for (var i = 0; i < this.climbables.length; i++) {
      var cb = this.climbables[i], dx = cb.x - c.pos.x, dz = cb.z - c.pos.z;
      if (Math.hypot(dx, dz) > 0.7 || Math.abs(c.pos.y - (cb.bottom || 0)) > 0.3) continue;
      if (Math.abs(M.angleDiff(c.yaw, cb.yaw)) > 1.8) continue;   // 大致面向梯子／繩子
      return cb;
    }
    return null;
  };
  P.nearTop = function (c) {
    for (var i = 0; i < this.climbables.length; i++) {
      var cb = this.climbables[i];
      if (Math.hypot(cb.exit.x - c.pos.x, cb.exit.z - c.pos.z) < 0.6 && Math.abs(c.pos.y - cb.top) < 0.3) return cb;
    }
    return null;
  };
  P.planClimbable = function (cb, c) {
    var fx = Math.sin(cb.yaw), fz = Math.cos(cb.yaw);
    return this.hangPlan({ kind: cb.type, x: cb.x, z: cb.z, yaw: cb.yaw, bottom: cb.bottom || 0, top: cb.top, exit: cb.exit,
      down: { x: cb.x - fx * 0.3, z: cb.z - fz * 0.3 }, upClip: "rope", downClip: cb.type === "rope" ? "ropeDown" : "climbDown",
      from: c.pos.y, to: c.pos.y + (cb.type === "rope" ? 0.25 : 0.3), startClip: cb.type === "ladder" && this.clip("ladder") ? "ladder" : null });
  };
  P.planDownClimbable = function (cb, c) {
    var fx = Math.sin(cb.yaw), fz = Math.cos(cb.yaw);
    return this.hangPlan({ kind: cb.type + "Top", x: cb.x, z: cb.z, yaw: cb.yaw, bottom: cb.bottom || 0, top: cb.top, exit: cb.exit,
      down: { x: cb.x - fx * 0.3, z: cb.z - fz * 0.3 }, upClip: "rope", downClip: cb.type === "rope" ? "ropeDown" : "climbDown",
      from: c.pos.y, to: cb.top - REACH, fromTop: true });
  };

  /**
   * 攀附計畫：攀附（移到攀附點）→ 停在牆／梯子／繩子上，玩家操作上下 →
   *   爬到「頂端－REACH」再往上＝翻上去（「攀爬」動作的後半段）；爬到底再往下＝回到地面
   * s = { x, z, yaw, bottom, top, exit, down, upClip, downClip, from, to, fromTop, startClip }
   */
  P.hangPlan = function (s) {
    var self = this, pl = this.player, yMin = s.bottom, yMax = Math.max(s.bottom + 0.05, s.top - REACH), x0, z0;
    var plan = { kind: s.kind, segs: [] };
    var attachClip = s.fromTop ? this.clip("climbDown") : this.clip(s.startClip || "rope");
    plan.segs.push({ clip: attachClip.name, loop: !s.startClip, speed: s.fromTop ? 1.6 : 1.2, dur: s.fromTop ? 0.55 : 0.4, yaw: s.yaw, fade: 0.2,
      path: function (u, out) {                                   // 攀附：轉身、貼到牆／梯子／繩子上
        if (x0 == null) { x0 = out.x; z0 = out.z; }
        var k = sm(0, 0.8, u); out.x = lerp(x0, s.x, k); out.z = lerp(z0, s.z, k); out.y = lerp(s.from, s.to, sm(s.fromTop ? 0.3 : 0.2, 1, u));
      } });
    var y = s.to, mode = "";
    plan.segs.push({ yaw: s.yaw, tick: function (dt, out, smc) {   // 攀附中：玩家按上下才移動
      var c = pl.controller, v = c.rawMove ? c.rawMove.y : 0, a = smc.anim;
      out.x = s.x; out.z = s.z;
      var want = v > 0.3 ? "up" : v < -0.3 ? "down" : "hold";
      if (want === "up") {
        if (y >= yMax - 1e-3) { plan.segs.push(self.mantleSeg(s, y)); return true; }   // 到頂：翻上去
        y = Math.min(yMax, y + 0.75 * Math.min(1, Math.abs(v)) * dt);
      } else if (want === "down") {
        if (y <= yMin + 1e-3) {                                 // 到底：放開，退一小步站好
          plan.segs.push({ clip: "idle", loop: true, dur: 0.3, yaw: s.yaw, fade: 0.25, path: function (u, o2) { o2.x = lerp(s.x, s.down.x, sm(0, 1, u)); o2.z = lerp(s.z, s.down.z, sm(0, 1, u)); o2.y = yMin; } });
          return true;
        }
        y = Math.max(yMin, y - 0.75 * Math.min(1, Math.abs(v)) * dt);
      }
      // 動作：往上＝攀爬循環、往下＝爬下循環（繩子用倒播），停著＝定格在攀附姿勢
      var clip = want === "down" ? s.downClip : s.upClip;
      if (want !== "hold" && mode !== clip) {
        var info = self.clip(clip === "ropeDown" ? "rope" : clip);
        var act = a.play(info.name, { fade: 0.2, restart: mode === "", timeScale: 1 });
        mode = clip;
        if (act) act.paused = false;
      }
      if (a.curAction) a.curAction.timeScale = want === "hold" ? 0 : (mode === "ropeDown" ? -1.25 : mode === "climbDown" ? 1.6 : 1.25);
      out.y = y;
      return false;
    } });
    plan.onJump = function () {                                   // 放手：離地 1.5 m 以內才可以
      if (y - yMin > SAFE) return { message: "太高了，不能放手" };
      var fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
      return { drop: true, vx: -fx * 1.2, vz: -fz * 1.2 };
    };
    return plan;
  };
  /** 翻上去：接「攀爬」動作的後半段（手搭頂端 → 撐上去 → 站起來） */
  P.mantleSeg = function (s, y0) {
    var cl = this.clip("climb"), spd = 1.5, start = 0.42;
    return { clip: cl.name, speed: spd, start: start, dur: cl.dur * (1 - start) / spd, yaw: s.yaw, fade: 0.2, path: function (u, out) {
      out.x = lerp(s.x, s.exit.x, sm(0.35, 0.9, u)); out.z = lerp(s.z, s.exit.z, sm(0.35, 0.9, u));
      out.y = lerp(y0, s.top, sm(0, 0.6, u));
    } };
  };

  /** 每幀：靠近可攀爬的地方時提示「按跳躍」 */
  P.update = function () {
    var pl = this.player, c = pl.controller, key = "";
    if (this.ready() && pl.sm.state !== "CLIMB" && c.grounded && !(pl.interaction && pl.interaction.held)) {
      var cb = this.nearClimbable(c), tp = !cb && this.nearTop(c);
      if (cb) key = cb.type === "ladder" ? "按跳躍：攀上梯子" : "按跳躍：抓住繩子";
      else if (tp) key = tp.type === "ladder" ? "按跳躍：從梯子爬下" : "按跳躍：從繩子爬下";
      else { var pw = this.planWall(c); if (pw) key = "按跳躍：攀上岩壁"; else { var pe = this.planEdge(c); if (pe && !pe.blocked) key = "按跳躍：攀著邊緣爬下"; } }
    }
    if (pl.sm.state === "CLIMB") key = pl.sm.plan && pl.sm.plan.quiet ? this.hintKey : "climbing";      // quiet：借用同一狀態的技能位移（瞬燃衝刺），不提示攀爬
    if (key !== this.hintKey) {
      this.hintKey = key;
      if (key && key !== "climbing" && this.o.hint) this.o.hint(key);
      if (key === "climbing" && this.o.hint) this.o.hint("上／下：攀爬　跳躍：放手");
    }
  };

  NS.ClimbSystem = function (o) { return new ClimbSystem(o); };
})(window);
