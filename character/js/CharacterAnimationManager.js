/*!
 * CharacterAnimationManager — 角色動畫管理（角色動畫狀態的執行端）
 * AnimationMixer + AnimationAction + CrossFade：
 *   - 主層：一次只播放一個主要動作（idle / walk / run / jump… ），切換一律 crossFadeTo 平滑過渡
 *   - 上半身層：持有物品時淡入 carryArms，主層同時換成「不含手臂」的版本 → 抱著東西也能走、跑、跳
 *   - 技能上半身層：移動中施放技能時，上半身（胸、頸、頭、雙手）播技能動作，下半身繼續走／跑（playUpper）
 *   - 眨眼層：永遠播放，不受其他動作影響
 * 狀態機只呼叫 play() / setArms() / setTimeScale()，不直接碰 Three.js。
 */
(function (w) {
  "use strict";
  var NS = w.MFChar;

  function CharacterAnimationManager(rig, lib) {
    NS.Emitter.call(this);
    var THREE = this.THREE = rig.THREE;
    this.rig = rig; this.lib = lib;
    this.mixer = new THREE.AnimationMixer(rig.root);
    this.actions = {};
    this.cur = null; this.curAction = null; this.curOpts = {};
    this.armsOn = false;
    this.upperOn = false; this.upperName = null; this.upperAction = null;
    this.blink = this.action("blink"); this.blink.play();
    this.arms = this.action("carryArms"); this.arms.setEffectiveWeight(0);
    var self = this;
    this.mixer.addEventListener("finished", function (e) {
      if (e.action === self.upperAction) { self.stopUpper(0.3); return; }     // 上半身技能放完：交回移動動作
      self.emit("finished", e.action.getClip().name.replace("_noArms", "").replace("_noUpper", ""));
    });
  }
  CharacterAnimationManager.prototype = Object.create(NS.Emitter.prototype);

  CharacterAnimationManager.prototype.action = function (clipName) {
    if (!this.actions[clipName]) {
      var clip = this.lib.clips[clipName];
      if (!clip) throw new Error("Missing clip " + clipName);
      this.actions[clipName] = this.mixer.clipAction(clip);
    }
    return this.actions[clipName];
  };

  CharacterAnimationManager.prototype.variant = function (name, armsOn) {
    if (this.upperOn && this._derived(name, "_noUpper")) return name + "_noUpper";
    return armsOn && this.lib.clips[name + "_noArms"] ? name + "_noArms" : name;
  };

  /* ---------- 技能上半身層 ---------- */
  var UPPER = { spine1: 1, spine2: 1, neck: 1, head: 1, leftshoulder: 1, leftarm: 1, leftforearm: 1, lefthand: 1, rightshoulder: 1, rightarm: 1, rightforearm: 1, righthand: 1 };
  function boneKey(trackName) {
    var n = trackName.slice(0, trackName.lastIndexOf("."));
    return n.replace(/^mixamorig[:_]?/i, "").replace(/^.*[:|]/, "").replace(/[\s_.-]/g, "").toLowerCase();
  }
  /** 由原動作產生「只有上半身」(_upper) 或「不含上半身」(_noUpper) 的版本；原動作被換掉（換造型、換成 Mixamo）時自動重做 */
  CharacterAnimationManager.prototype._derived = function (name, suf) {
    var src = this.lib.clips[name], key = name + suf, d = this.lib.clips[key];
    if (!src) return null;
    if (d && d.__src === src) return d;
    var up = suf === "_upper";
    var tracks = src.tracks.filter(function (t) {
      var inUpper = !!UPPER[boneKey(t.name)];
      return up ? inUpper && /\.quaternion$/.test(t.name) : !inUpper;
    });
    d = new this.THREE.AnimationClip(key, src.duration, tracks); d.__src = src;
    var old = this.actions[key];
    if (old) { old.stop(); delete this.actions[key]; }
    this.lib.clips[key] = d;
    return d;
  };
  /** 主層換成對應版本（保留播放進度，避免動作跳動） */
  CharacterAnimationManager.prototype._resync = function (fade) {
    if (!this.cur) return;
    var target = this.action(this.variant(this.cur, this.armsOn)), prev = this.curAction;
    if (target === prev) return;
    var t = prev.time, ts = prev.timeScale;
    target.stop(); this._setup(target, this.curOpts); target.time = t; target.timeScale = ts; target.play();
    prev.crossFadeTo(target, fade, false);
    this.curAction = target;
  };
  /** 上半身播放技能動作（下半身維持目前的走／跑／待機）。opts = { fade, once, timeScale, time } */
  CharacterAnimationManager.prototype.playUpper = function (name, opts) {
    var o = Object.assign({ fade: 0.2 }, opts || {});
    if (!this._derived(name, "_upper")) return null;
    if (this.armsOn) { this.arms.fadeOut(o.fade); this.armsOn = false; }
    var a = this.action(name + "_upper"), prev = this.upperAction;
    a.stop(); this._setup(a, o); if (o.time) a.time = Math.min(o.time, a.getClip().duration - 0.01); a.play();
    if (prev && prev !== a) prev.crossFadeTo(a, o.fade, false); else if (!prev || !this.upperOn) a.fadeIn(o.fade);
    this.upperOn = true; this.upperName = name; this.upperAction = a;
    this._resync(o.fade);
    return a;
  };
  CharacterAnimationManager.prototype.stopUpper = function (fade) {
    if (!this.upperOn) return;
    fade = fade || 0.25;
    this.upperOn = false; this.upperName = null;
    if (this.upperAction) this.upperAction.fadeOut(fade);
    this.upperAction = null;
    this._resync(fade);
  };
  /** 這個動作目前在主層或上半身層播放中 */
  CharacterAnimationManager.prototype.isPlaying = function (name) {
    return !!name && (this.cur === name || (this.upperOn && this.upperName === name));
  };

  CharacterAnimationManager.prototype._setup = function (a, o) {
    var THREE = this.THREE;
    a.enabled = true;
    a.setLoop(o.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    a.clampWhenFinished = !!o.once;
    a.timeScale = o.timeScale || 1;
    a.setEffectiveWeight(1);
  };

  /** 播放主要動作。opts = { fade, once, timeScale, restart } */
  CharacterAnimationManager.prototype.play = function (name, opts) {
    var o = Object.assign({ fade: 0.2 }, opts || {});
    // 全身技能動作播放中被移動動作取代（開始走、跑、跳）：技能改由上半身接著播完，不會被打斷
    var po = this.curOpts, pa = this.curAction, pn = this.cur;
    //   只有「移動類動作」接手時才轉（下一個技能動作、回到待機都不轉，否則上一招會一直留在上半身循環扭動）
    if (po && po.upperOnMove && !o.upperOnMove && name !== "idle" && pn && pn !== name && pa && pa.isRunning() && !this.upperOn)
      this.playUpper(pn, { fade: o.fade, once: po.once, timeScale: pa.timeScale, time: pa.time });
    var a = this.action(this.variant(name, this.armsOn));
    if (a === this.curAction && !o.restart && !o.once) { this.cur = name; return a; }
    var prev = this.curAction;
    a.stop(); this._setup(a, o); a.play();
    if (prev && prev !== a) prev.crossFadeTo(a, o.fade, false);
    else if (!prev) a.fadeIn(o.fade);
    this.cur = name; this.curAction = a; this.curOpts = o;
    this.emit("play", name);
    return a;
  };

  /** 上半身抱持層的開關；主層換成對應版本並保留播放進度，避免動作跳動 */
  CharacterAnimationManager.prototype.setArms = function (on, fade) {
    on = !!on; if (on === this.armsOn) return;
    if (on && this.upperOn) this.stopUpper(fade);                 // 拿起東西：技能上半身層讓位
    this.armsOn = on; fade = fade || 0.2;
    if (on) { this.arms.stop(); this.arms.enabled = true; this.arms.setEffectiveWeight(1); this.arms.play(); this.arms.fadeIn(fade); }
    else this.arms.fadeOut(fade);
    this._resync(fade);
  };

  CharacterAnimationManager.prototype.setTimeScale = function (s) { if (this.curAction) this.curAction.timeScale = s; };
  CharacterAnimationManager.prototype.duration = function (name) { var c = this.lib.clips[name]; return c ? c.duration : 0; };
  CharacterAnimationManager.prototype.strideSpeed = function (name) { return this.lib.stride[name] || 0; };
  CharacterAnimationManager.prototype.update = function (dt) { this.mixer.update(dt); };
  CharacterAnimationManager.prototype.dispose = function () { this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.rig.root); };

  NS.CharacterAnimationManager = CharacterAnimationManager;
})(window);
