/*!
 * CharacterStateMachine — 角色狀態管理系統（核心三）
 *
 * 三種狀態分開管理：
 *   角色移動狀態 → CharacterController（速度、地面、跳躍階段）
 *   物品持有狀態 → InteractionManager（held / busy / target）
 *   角色動畫狀態 → 本狀態機決定，交給 CharacterAnimationManager 平滑切換
 *
 * 狀態：IDLE WALK RUN JUMP GRAB CARRY RELEASE CELEBRATE
 * 每個狀態都有 enter / update / exit，以及明確的結束條件與下一個有效狀態。
 */
(function (w) {
  "use strict";
  var NS = w.MFChar, M = NS.math;

  var S = { IDLE: "IDLE", WALK: "WALK", RUN: "RUN", JUMP: "JUMP", GRAB: "GRAB", CARRY: "CARRY", RELEASE: "RELEASE", CELEBRATE: "CELEBRATE", CLIMB: "CLIMB", HURT: "HURT" };
  var LOCO = [S.IDLE, S.WALK, S.RUN, S.CARRY];

  // 動作優先權（數字大者可以中斷小者；同時只會有一個主要狀態，所以不會有互相衝突的動畫）
  var PRIORITY = { IDLE: 0, WALK: 0, RUN: 0, CARRY: 0, JUMP: 2, CELEBRATE: 3, GRAB: 4, RELEASE: 4, CLIMB: 4, HURT: 5 };

  function CharacterStateMachine(ctx, opts) {
    NS.Emitter.call(this);
    this.ctrl = ctx.controller;
    this.inter = ctx.interaction;
    this.anim = ctx.animation;          // { play(name, opts), setArms(on, fade), setTimeScale(s), duration(name), strideSpeed(name) }
    this.opt = Object.assign({ moveThreshold: 0.12, jumpBuffer: 0.22, grabContact: 0.42, releaseContact: 0.45 }, opts || {});
    this.state = null;
    this.t = 0;
    this.sub = null;                    // 狀態內的動畫子階段（例如跳躍的起跳／滯空／落地）
    this.buffer = null;                 // 輸入緩衝（落地瞬間按跳躍）
    this.queued = null;                 // 排隊中的下一個狀態（例如放到目標後慶祝）
    this.history = [];
    this.go(S.IDLE);
  }
  CharacterStateMachine.prototype = Object.create(NS.Emitter.prototype);
  CharacterStateMachine.STATES = S;
  CharacterStateMachine.PRIORITY = PRIORITY;

  /* ---------- 狀態定義 ---------- */
  var defs = {};

  defs.IDLE = {
    enter: function (sm) { sm.ctrl.moveScale = 1; sm.playLoco("idle", 0.25); },
    update: function (sm) {
      var n = sm.locomotion(); if (n !== S.IDLE) return n;
      // 原地轉身（轉身測試或停下時方向還沒轉完）：踏步補間，不瞬間切換
      var turning = sm.ctrl.turnError() > 0.3;
      sm.playLoco(turning ? "turn" : "idle", 0.22);
    }
  };
  defs.WALK = {
    enter: function (sm) { sm.ctrl.moveScale = 1; sm.playLoco("walk", 0.22); },
    update: function (sm) { var n = sm.locomotion(); if (n !== S.WALK) return n; sm.syncStride("walk"); }
  };
  defs.RUN = {
    enter: function (sm) { sm.ctrl.moveScale = 1; sm.playLoco("run", 0.2); },
    update: function (sm) { var n = sm.locomotion(); if (n !== S.RUN) return n; sm.syncStride("run"); }
  };
  defs.CARRY = {
    enter: function (sm) { sm.ctrl.moveScale = 1; sm.carryLoco(true); },
    update: function (sm) { var n = sm.locomotion(); if (n !== S.CARRY) return n; sm.carryLoco(false); }
  };
  defs.JUMP = {
    enter: function (sm) { sm.ctrl.moveScale = 1; sm.sub = "start"; sm.anim.play("jumpStart", { fade: 0.08, once: true }); },
    update: function (sm) {
      var c = sm.ctrl;
      if (c.jumpPhase === "air" && sm.sub === "start" && (c.vel.y < 1.2 || c.phaseT > 0.25)) { sm.sub = "air"; sm.anim.play("jumpAir", { fade: 0.18 }); }
      if (c.jumpPhase === "land" && sm.sub !== "land") { sm.sub = "land"; sm.anim.play("jumpLand", { fade: 0.06, once: true }); }
      if (c.jumpPhase === "none") return sm.locomotion();                     // 落地緩衝結束 → 回到移動狀態
    }
  };
  defs.GRAB = {
    enter: function (sm, d) {
      sm.ctrl.moveScale = 0;
      var it = d.item, P = sm.ctrl.pos;
      sm.ctrl.faceTo(Math.atan2(it.pos.x - P.x, it.pos.z - P.z));           // 轉向目標物品
      sm.dur = sm.anim.duration("grab") || 1;
      sm.anim.play("grab", { fade: 0.12, once: true });
    },
    update: function (sm) {
      if (sm.t >= sm.dur * sm.opt.grabContact) sm.inter.attachPending();      // 手掌接觸物品
      if (sm.t >= sm.dur) { sm.inter.finishGrab(); sm.ctrl.faceOverride = null; return S.CARRY; }   // 動作完成才更新持有狀態
    },
    exit: function (sm, next) { if (sm.inter.busy === "grab") sm.inter.cancelGrab(); }
  };
  defs.RELEASE = {
    enter: function (sm) {
      sm.ctrl.moveScale = 0;
      sm.dur = sm.anim.duration("release") || 0.9;
      sm.anim.setArms(false, 0.15);
      sm.anim.play("release", { fade: 0.15, once: true });
    },
    update: function (sm) {
      if (sm.t >= sm.dur * sm.opt.releaseContact) sm.inter.detachPending();   // 物品脫離手部
      if (sm.t >= sm.dur) {
        var r = sm.inter.finishRelease();
        if (r && sm.queued) { var q = sm.queued; sm.queued = null; return q; }
        return sm.locomotion();
      }
    }
  };
  defs.CELEBRATE = {
    enter: function (sm) { sm.ctrl.moveScale = 0; sm.dur = sm.anim.duration("celebrate") || 1.6; sm.anim.play("celebrate", { fade: 0.15, once: true }); },
    update: function (sm) { if (sm.t >= sm.dur) return sm.locomotion(); }
  };

  /* 攀爬（爬牆、爬下牆、爬梯子、爬繩）：由外部（ClimbSystem）給一串分段，每段一個動作＋一條位置路徑
   *   plan = { segs: [{ clip, loop, speed, start, dur, yaw, path: function (u, out) } 或 { ..., tick: function (dt, out, sm) → true＝這段結束 }],
   *            onJump: function () → "drop"（攀附中按跳躍＝放手落下）}
   *   path：u 從 0 到 1；tick：由玩家操作控制（攀附中按上下才移動），可以在結束前往 plan.segs 追加下一段 */
  defs.CLIMB = {
    enter: function (sm, plan) {
      var c = sm.ctrl; sm.plan = plan; sm.seg = -1;
      c.moveScale = 0; c.kinematic = true; c.vel.x = c.vel.y = c.vel.z = 0;
      if (sm.anim.stopUpper) sm.anim.stopUpper(0.1);
      sm.nextSeg();
    },
    update: function (sm) {
      var c = sm.ctrl, g = sm.plan.segs[sm.seg]; if (!g) return sm.locomotion();
      sm.segT += sm.dtLast;
      var done;
      if (g.tick) done = g.tick(sm.dtLast, c.pos, sm);
      else { var u = Math.min(1, sm.segT / g.dur); g.path(u, c.pos); done = u >= 1; }
      if (g.yaw != null) { c.yaw = M.dampAngle(c.yaw, g.yaw, 12, sm.dtLast); c.targetYaw = c.yaw; c.faceOverride = c.yaw; }
      if (done && !sm.nextSeg()) { sm.endClimb(); return sm.locomotion(); }
    },
    exit: function (sm) { sm.endClimb(); }
  };
  /* 受擊（由外部呼叫 sm.hurt(d)，例如怪獸攻擊）：播放受擊動作，期間不能移動
   *   d = { clip, dur, speed, face（面向攻擊者的角度）, knock: {x,z}（擊退初速 m/s）, hold（動作播完後停留秒數，例如倒地）, rise（起身漸變秒數） } */
  defs.HURT = {
    enter: function (sm, d) {
      var c = sm.ctrl; sm.hit = d; sm.rising = false;
      c.moveScale = 0;
      if (sm.anim.stopUpper) sm.anim.stopUpper(0.08);
      if (d.face != null) { c.yaw = d.face; c.targetYaw = d.face; c.faceOverride = d.face; }
      if (d.knock) { c.vel.x = d.knock.x; c.vel.z = d.knock.z; }
      sm.anim.play(d.clip, { fade: 0.08, once: true, restart: true, timeScale: d.speed || 1 });
    },
    update: function (sm) {
      var d = sm.hit, end = d.dur + (d.hold || 0);
      if (d.rise && !sm.rising && sm.t >= end) { sm.rising = true; sm.anim.play("idle", { fade: d.rise }); sm.locoClip = "idle"; }   // 倒地後慢慢起身
      if (sm.t >= end + (d.rise || 0)) return sm.locomotion();
    },
    exit: function (sm) { var c = sm.ctrl; c.moveScale = 1; c.faceOverride = null; c.targetYaw = c.yaw; sm.hit = null; }
  };
  /** 外部觸發受擊；抓取、放下、攀爬中不播放（避免物品狀態錯亂），回傳是否有播放 */
  CharacterStateMachine.prototype.hurt = function (d) {
    var st = this.state; if (st === S.GRAB || st === S.RELEASE || st === S.CLIMB) return false;
    this.go(S.HURT, d); return true;
  };
  CharacterStateMachine.prototype.nextSeg = function () {
    var g = this.plan.segs[++this.seg]; if (!g) return false;
    this.segT = 0;
    if (g.clip) {
      var a = this.anim.play(g.clip, { fade: g.fade == null ? 0.18 : g.fade, once: !g.loop, restart: true, timeScale: g.speed || 1 });
      if (a && g.start) a.time = a.getClip().duration * g.start;   // 從動作中段開始（例如從攀附姿勢直接接翻上去）
    }
    return true;
  };
  CharacterStateMachine.prototype.endClimb = function () {
    var c = this.ctrl; if (!c.kinematic) return;
    c.kinematic = false; c.grounded = true; this.anim.setTimeScale(1); c.jumpPhase = "none"; c.vel.x = c.vel.y = c.vel.z = 0; c.faceOverride = null; c.targetYaw = c.yaw;
    var plan = this.plan; this.plan = null;
    if (plan && plan.onEnd) plan.onEnd();
  };

  /* ---------- 核心流程 ---------- */
  CharacterStateMachine.prototype.go = function (next, data) {
    if (!defs[next]) throw new Error("Unknown state " + next);
    var prev = this.state;
    if (prev && defs[prev].exit) defs[prev].exit(this, next);
    this.state = next; this.t = 0; this.sub = null; this.locoClip = null;
    this.history.push(next); if (this.history.length > 40) this.history.shift();
    defs[next].enter(this, data || {});
    this.emit("state", { from: prev, to: next });
  };

  /** 依移動狀態與持有狀態決定下一個移動類狀態（所有動作結束後都回到這裡） */
  CharacterStateMachine.prototype.locomotion = function () {
    var c = this.ctrl;
    if (!c.grounded || c.jumpPhase === "windup" || c.jumpPhase === "air") return S.JUMP;
    if (this.inter.held) return S.CARRY;
    var moving = c.speed() > this.opt.moveThreshold || c.inputDir.mag > 0.05;
    if (!moving) return S.IDLE;
    if (c.sprinting && c.speed() > c.p.walkSpeed * 1.08) { this.runT = 0; return S.RUN; }
    // 已經在跑：速度還沒降到走路，或只是急轉、擦到牆的一瞬間（0.25 秒內），繼續跑步動作，不要跑→走→跑來回切
    if (this.state === S.RUN && (c.speed() > c.p.walkSpeed * 1.35 || c.sprinting && (this.runT = (this.runT || 0) + (this.dtLast || 0.016)) < 0.25)) return S.RUN;
    return S.WALK;
  };

  CharacterStateMachine.prototype.playLoco = function (clip, fade) {
    if (this.locoClip === clip) return;
    this.locoClip = clip;
    this.anim.play(clip, { fade: fade });
  };
  CharacterStateMachine.prototype.syncStride = function (clip) {
    // 腳步頻率與實際移動速度同步，避免腳底滑動
    var s = this.anim.strideSpeed ? this.anim.strideSpeed(clip) : 0;
    if (s) this.anim.setTimeScale(M.clamp(this.ctrl.speed() / s, 0.45, 2.2));
  };
  CharacterStateMachine.prototype.carryLoco = function (force) {
    var c = this.ctrl, moving = c.speed() > this.opt.moveThreshold || c.inputDir.mag > 0.05;
    var clip = !moving ? "idle" : c.sprinting && c.speed() > c.p.walkSpeed * 1.05 ? "run" : "walk";
    if (force) this.locoClip = null;
    this.playLoco(clip, 0.22);
    if (clip !== "idle") this.syncStride(clip);
  };

  /** 處理玩家動作請求。回傳 { ok, reason, message } */
  CharacterStateMachine.prototype.request = function (action) {
    var st = this.state, c = this.ctrl, it = this.inter;
    var free = LOCO.indexOf(st) >= 0, grounded = c.grounded && c.jumpPhase === "none";
    var r;
    if (action === "jump") {
      if (st === S.CLIMB) {                                                       // 攀附中按跳躍：放手（離地不高時才可以）
        var pj = this.plan && this.plan.onJump ? this.plan.onJump() : null;
        if (pj && pj.drop) {
          this.plan.dropped = true; this.endClimb();
          c.grounded = false; c.jumpPhase = "air"; c.phaseT = 0; c.vel.x = pj.vx || 0; c.vel.z = pj.vz || 0; c.vel.y = 0;
          this.go(S.JUMP); this.sub = "air"; this.anim.play("jumpAir", { fade: 0.15 });
          return { ok: true, drop: true };
        }
        return { ok: false, reason: "climbing", message: pj && pj.message || null };
      }
      if (free && grounded && !it.held && c.climbCheck) {                         // 面前有牆／高台邊緣／梯子／繩子：改成攀附
        var plan = c.climbCheck(c);
        if (plan && plan.blocked) return { ok: false, reason: "blocked", message: plan.blocked };   // 例如邊緣太高（超過 1.5 m）不能往下跳
        if (plan) { this.go(S.CLIMB, plan); return { ok: true, climb: true }; }
      }
      if (st === S.JUMP && c.requestAirJump && c.requestAirJump()) { this.sub = "start"; this.anim.play("jumpAir", { fade: 0.1, restart: true }); return { ok: true, air: true }; }      // 御風狀態：二段跳
      if (st === S.JUMP) { if (c.jumpPhase === "land") { this.buffer = { a: "jump", t: this.opt.jumpBuffer }; return { ok: false, reason: "buffered" }; } return { ok: false, reason: "airborne", message: null }; }
      if (!free) return { ok: false, reason: "locked", message: null };
      if (!c.requestJump()) return { ok: false, reason: "cannot" };
      this.go(S.JUMP); return { ok: true };
    }
    if (action === "action") action = it.held ? "release" : "grab";            // 同一顆鈕自動判斷
    if (action === "grab") {
      if (it.busy || st === S.GRAB) return { ok: false, reason: "busy" };
      if (it.held) return { ok: false, reason: "holding" };
      if (!free || !grounded) return { ok: false, reason: "locked", message: st === S.JUMP ? "落地後才能抓取" : null };
      r = it.beginGrab();
      if (!r.ok) return r;
      this.go(S.GRAB, { item: r.item }); return { ok: true, item: r.item };
    }
    if (action === "release") {
      if (it.busy || st === S.RELEASE) return { ok: false, reason: "busy" };
      if (!it.held) return { ok: false, reason: "empty" };
      if (!free || !grounded) return { ok: false, reason: "locked", message: st === S.JUMP ? "落地後才能放下" : null };
      r = it.beginRelease(c.pos, c.yaw);
      if (!r.ok) return r;
      if (r.place.kind === "goal") this.queued = S.CELEBRATE;                  // 放到目標上 → 自動慶祝
      this.go(S.RELEASE, r); return { ok: true, item: r.item };
    }
    if (action === "celebrate") {
      if (it.held) return { ok: false, reason: "holding", message: "先把物品放下再慶祝" };
      if (!free || !grounded) return { ok: false, reason: "locked" };
      this.go(S.CELEBRATE); return { ok: true };
    }
    return { ok: false, reason: "unknown" };
  };

  CharacterStateMachine.prototype.update = function (dt) {
    this.t += dt; this.dtLast = dt;
    var next = defs[this.state].update(this, dt);
    if (next && next !== this.state) this.go(next);
    if (this.buffer) {
      this.buffer.t -= dt;
      if (LOCO.indexOf(this.state) >= 0) { var b = this.buffer; this.buffer = null; this.request(b.a); }
      else if (this.buffer.t <= 0) this.buffer = null;
    }
    // 持有物品時（抓取／放下動畫以外）雙手維持抱持姿勢，與走路、跳躍上下半身分層
    var arms = !!this.inter.held && this.state !== S.GRAB && this.state !== S.RELEASE;
    this.anim.setArms(arms, 0.2);
  };

  /** 外部直接開始攀爬（例如走向梯子、繩子自動觸發）；只有站在地上、沒拿東西時才會開始 */
  CharacterStateMachine.prototype.climb = function (plan) {
    var c = this.ctrl;
    if (!plan || LOCO.indexOf(this.state) < 0 || !c.grounded || c.jumpPhase !== "none" || this.inter.held) return false;
    this.go(S.CLIMB, plan); return true;
  };

  CharacterStateMachine.prototype.isLocked = function () { return PRIORITY[this.state] >= 3; };

  NS.CharacterStateMachine = CharacterStateMachine;
})(window);
