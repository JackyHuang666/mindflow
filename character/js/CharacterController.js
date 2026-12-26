/*!
 * CharacterController — 人物移動控制（角色移動狀態）
 * 只負責物理：位置、速度、加減速、轉向、重力、跳躍階段、碰撞。不碰動畫，也不碰物品。
 * 全部以 deltaTime 計算，30 FPS 與 60 FPS 的移動距離、跳躍高度一致。
 * 座標：Y 軸向上，地面在 XZ 平面；yaw = 0 時角色面向 +Z。
 */
(function (w) {
  "use strict";
  var NS = w.MFChar, M = NS.math;

  var DEFAULTS = {
    walkSpeed: 1.25,        // m/s（角色身高約 1m 的 Q 版比例）
    runSpeed: 3.1,
    carrySpeedScale: 0.82,  // 持有物品時的速度倍率（再乘上物品重量影響）
    accel: 9,               // 加速度 m/s²
    decel: 14,              // 減速度 m/s²
    airControl: 0.6,        // 空中可控程度
    turnRate: 13,           // 轉向平滑度
    turnMax: 10,            // 轉向最快角速度（弧度／秒）
    turnRamp: 130,          // 轉向的角加速度（弧度／秒²）：轉彎有起頭和收尾，不會一格一格跳
    refSpeed: 3.1,          // accel、decel 是以這個速度調的；跑得更快時等比例加強，起跑、煞車、轉彎的手感才一致
    gravity: 24,
    jumpHeight: 0.75,       // 跳躍高度（m），可調整
    jumpWindup: 0.1,        // 起跳前下蹲時間（s）
    landRecover: 0.16,      // 落地緩衝（s），期間不能再跳
    radius: 0.24,           // 碰撞半徑
    bounds: 14,             // 場地半徑
    stepUp: 0.45            // 有地形高度（groundAt）時：一步最多可以跨上的高度（台階）
  };

  function CharacterController(opts) {
    NS.Emitter.call(this);
    this.p = Object.assign({}, DEFAULTS, opts || {});
    this.pos = { x: 0, y: 0, z: 0 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = 0;
    this.targetYaw = 0;
    this.turnV = 0;            // 目前的轉向角速度
    this.hitT = 0;             // 剛碰到牆或邊緣：這段時間內沿著牆滑，不做弧線轉彎
    this.grounded = true;
    this.jumpPhase = "none";   // none | windup | air | land
    this.phaseT = 0;
    this.moveScale = 1;        // 由狀態機設定（例如抓取時 0）
    this.speedScale = 1;       // 物品重量等外部倍率
    this.envScale = 1;         // 環境（泥沼）
    this.buffScale = 1;        // 技能加成（柔水化勁）
    this.sprinting = false;
    this.inputDir = { x: 0, z: 0, mag: 0 };
    this.faceOverride = null;  // 轉身測試用：指定面向
    this.airJump = null;       // 選用：function (controller) → 空中可以再跳的高度（公尺），0＝不行；每次離地限一次（領航風場的御風狀態）
    this.airUsed = false;
    this.glide = null;         // 選用：滑翔中 { fall 最快下降（公尺／秒）, speed 水平速度, drop: function → true＝可以收起, land(x, z, g) → false＝那裡不能落地 }；落地自動結束（托舉旋風）
    this.kinematic = false;    // true＝位置由外部直接控制（攀爬），不做速度、重力、碰撞
    this.climbCheck = null;    // 選用：function (controller) → 攀爬計畫或 null（按跳躍時先問，例如面前有牆就改成爬牆）
    this.obstacles = [];       // [{x, z, r}]
    this.groundAt = null;      // 選用：function (x, z, y) → 該點地面高度（null＝不能走）。沒設定時地面固定在 y = 0（舊遊戲不受影響）
  }
  CharacterController.prototype = Object.create(NS.Emitter.prototype);

  CharacterController.prototype.speed = function () { return M.len2(this.vel.x, this.vel.z); };

  /** 設定本幀移動意圖（世界座標方向，mag 0..1） */
  CharacterController.prototype.setMoveInput = function (dx, dz, mag, sprint) {
    var l = M.len2(dx, dz);
    this.inputDir.x = l ? dx / l : 0; this.inputDir.z = l ? dz / l : 0;
    this.inputDir.mag = l ? M.clamp(mag, 0, 1) : 0;
    this.sprinting = !!sprint && this.inputDir.mag > 0;
    if (this.inputDir.mag > 0 && this.moveScale > 0) this.faceOverride = null;
  };

  CharacterController.prototype.canJump = function () { return this.grounded && this.jumpPhase === "none"; };

  /** 請求跳躍：只有在地面且不在跳躍流程中才會成功（不可無限連跳） */
  CharacterController.prototype.requestJump = function () {
    if (!this.canJump()) return false;
    this.jumpPhase = "windup"; this.phaseT = 0;
    this.emit("jumpWindup");
    return true;
  };

  /** 二段跳：離地後、還沒用過時，由 airJump 決定高度 */
  CharacterController.prototype.requestAirJump = function () {
    if (this.glide) { if (this.grounded || !this.glide.drop || !this.glide.drop()) return false; this.glide = null; this.airUsed = true; return true; }      // 滑翔中按跳躍：收起，直接落下
    if (this.grounded || this.jumpPhase !== "air" || this.airUsed || !this.airJump) return false; var h = this.airJump(this); if (!(h > 0)) return false;
    this.airUsed = true; this.vel.y = Math.sqrt(2 * this.p.gravity * h); this.phaseT = 0; this.emit("airJump"); return true;
  };

  CharacterController.prototype.faceTo = function (yaw) { this.faceOverride = yaw; };

  CharacterController.prototype.maxSpeed = function () {
    var p = this.p; if (this.glide && !this.grounded) return this.glide.speed * this.buffScale * this.inputDir.mag;
    var base = this.sprinting ? p.runSpeed : p.walkSpeed;
    return base * this.speedScale * this.envScale * this.buffScale * this.inputDir.mag;
  };

  CharacterController.prototype.update = function (dt) {
    var p = this.p, v = this.vel;
    if (this.kinematic) { v.x = v.y = v.z = 0; return; }        // 攀爬中：位置交給狀態機
    this.phaseT += dt; if (this.grounded) { this.airUsed = false; this.glide = null; }

    /* --- 水平速度：加速／減速 --- */
    var air = !this.grounded || this.jumpPhase === "windup" ? (this.jumpPhase === "windup" ? 0.35 : p.airControl) : 1;
    var top = this.maxSpeed() * this.moveScale;
    var tx = this.inputDir.x * top, tz = this.inputDir.z * top;
    var fast = this.moveScale > 0 ? Math.max(1, Math.max(top, this.speed()) / p.refSpeed) : 1;   // 被擊退（moveScale 0）時照原本的減速
    var sp0 = this.speed(), dvx = tx - v.x, dvz = tz - v.z, dl = M.len2(dvx, dvz);
    this.hitT = Math.max(0, this.hitT - dt);
    if (this.grounded && air === 1 && top > 0 && sp0 > 0.8 && this.hitT <= 0) {
      /* 跑動中轉彎：速度的「方向」跟著身體一起轉，速度大小只在急轉時稍微放慢（沿弧線跑過去，不會側滑，也不會停下來重新起跑） */
      var ha = Math.atan2(v.x, v.z), ga = Math.atan2(tx, tz), err = Math.abs(M.angleDiff(ha, ga));
      var e01 = M.clamp((err - 0.9) / (Math.PI - 0.9), 0, 1), want = top * (1 - 0.6 * e01 * e01 * (3 - 2 * e01));
      var sp = sp0 < want ? Math.min(want, sp0 + p.accel * fast * dt) : Math.max(want, sp0 - p.decel * fast * dt);
      var hw = this._turn(this.headV || 0, M.angleDiff(ha, ga), dt); this.headV = hw; ha += hw * dt;
      v.x = Math.sin(ha) * sp; v.z = Math.cos(ha) * sp;
    } else if (dl > 1e-5) {
      this.headV = this.turnV;
      var speeding = M.len2(tx, tz) >= this.speed() - 1e-3 && top > 0;
      var rate = (speeding ? p.accel : p.decel) * fast * air * dt;
      var k = Math.min(1, rate / dl);
      v.x += dvx * k; v.z += dvz * k;
    }

    /* --- 跳躍流程：下蹲 → 起跳 → 滯空 → 落地緩衝 --- */
    if (this.jumpPhase === "windup" && this.phaseT >= p.jumpWindup) {
      v.y = Math.sqrt(2 * p.gravity * p.jumpHeight);
      this.grounded = false; this.jumpPhase = "air"; this.phaseT = 0;
      this.emit("takeoff");
    }
    if (!this.grounded) {
      this.pos.y += v.y * dt - 0.5 * p.gravity * dt * dt;          // 等加速度解析積分：任何幀率跳躍高度都一樣
      v.y -= p.gravity * dt; if (this.glide && v.y < -this.glide.fall) v.y = -this.glide.fall;
      var gy = this.ground(), air0 = this.glide && this.glide.land && !this.glide.land(this.pos.x, this.pos.z, this.pos.y);
      if (!air0 && this.pos.y <= gy && v.y <= 0) {
        this.pos.y = gy; v.y = 0; this.grounded = true;
        this.jumpPhase = "land"; this.phaseT = 0;
        this.emit("land");
      }
    } else if (this.jumpPhase === "land" && this.phaseT >= p.landRecover) {
      this.jumpPhase = "none"; this.phaseT = 0;
      this.emit("recovered");
    }

    /* --- 位置與碰撞 --- */
    this.pos.x += v.x * dt; this.pos.z += v.z * dt;
    var bx = v.x, bz = v.z;
    this.resolveCollisions();
    if (Math.abs(v.x - bx) + Math.abs(v.z - bz) > 0.02) this.hitT = 0.12;
    if (this.groundAt && this.grounded) this.pos.y = this.ground();   // 腳貼地：走樓梯、坡道時跟著地面高度

    /* --- 面向：人物朝向與移動方向一致，平滑轉身（不瞬間切換） --- */
    if (this.faceOverride != null) this.targetYaw = this.faceOverride;
    else if (this.inputDir.mag > 0.05 && this.moveScale > 0) this.targetYaw = Math.atan2(this.inputDir.x, this.inputDir.z);
    var rate2 = this.grounded ? p.turnRate : p.turnRate * 0.6;
    if (this.faceOverride != null) rate2 = 5.5;                      // 原地轉身慢一點，方便觀察
    if (this.faceOverride != null || !this.grounded || this.speed() < 0.8) { this.yaw = M.dampAngle(this.yaw, this.targetYaw, rate2, dt); this.turnV = 0; }
    else { this.turnV = this._turn(this.turnV, M.angleDiff(this.yaw, this.targetYaw), dt); this.yaw += this.turnV * dt; }
  };

  /** 轉向角速度：離目標越近越慢，並限制最快角速度與角加速度 */
  CharacterController.prototype._turn = function (w0, diff, dt) {
    var p = this.p, w1 = M.clamp(diff * (1 - Math.exp(-p.turnRate * dt)) / Math.max(dt, 1e-4), -p.turnMax, p.turnMax), d = p.turnRamp * dt;
    return Math.abs(w1) < Math.abs(w0) && w1 * w0 >= 0 ? w1 : w0 + M.clamp(w1 - w0, -d, d);      // 收尾時直接跟著目標放慢，不會轉過頭
  };

  /** 目前位置的地面高度（沒有 groundAt 時固定 0） */
  CharacterController.prototype.ground = function () {
    if (!this.groundAt) return 0;
    var g = this.groundAt(this.pos.x, this.pos.z, this.pos.y);
    return g == null ? this.pos.y : g;
  };

  CharacterController.prototype.turnError = function () { return Math.abs(M.angleDiff(this.yaw, this.targetYaw)); };

  CharacterController.prototype.resolveCollisions = function () {
    var r = this.p.radius, P = this.pos, v = this.vel;
    for (var i = 0; i < this.obstacles.length; i++) {
      var o = this.obstacles[i];
      if (o.h != null && P.y > o.h) continue;                       // 跳得比障礙物高就能越過
      if (this.overObstacle && this.overObstacle(o)) continue;       // 選用：走在創世光橋上，從障礙物上方經過
      var dx = P.x - o.x, dz = P.z - o.z, d = M.len2(dx, dz), min = r + o.r;
      if (d < min && d > 1e-6) {
        var nx = dx / d, nz = dz / d;
        P.x = o.x + nx * min; P.z = o.z + nz * min;
        var vn = v.x * nx + v.z * nz;                               // 去掉撞牆方向的速度，沿著障礙物滑開
        if (vn < 0) { v.x -= vn * nx; v.z -= vn * nz; }
      }
    }
    if (this.collider) this.collider(P, v, r, this);                       // 外部碰撞（例如迷宮的格狀牆壁）
    var b = this.p.bounds, dd = M.len2(P.x, P.z);
    if (dd > b) { P.x *= b / dd; P.z *= b / dd; }
  };

  NS.CharacterController = CharacterController;
})(window);
