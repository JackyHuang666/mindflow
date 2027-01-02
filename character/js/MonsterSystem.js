/*!
 * MonsterSystem：練習場的測試怪獸（技能測試對象）
 *
 *   var ms = MFChar.MonsterSystem({ THREE, scene, player, base: "monsters/", defs: MFChar.MonsterSystem.DEFS,
 *              groundAt(x,z), obstacles: inter.obstacles, popNum(pos, text, big, cls), toast(text), camera, dom });
 *   ms.targets()          → 給 CharacterSkillSystem 的目標（{ x, z, y, r, h, hp, down, hit(dmg, pos, dir) }）
 *   ms.update(dt)         → 每幀（AI、動畫、頭上血條）
 *
 * 攻擊：seq 依序播放（例如能量吸血鬼：跳躍重擊 → 抓擊），每段各自判定一次傷害；fx: "claw" 會沿手部軌跡畫出三道爪痕、打中時在玩家身上留下抓傷；fx: "drain" 打中時吸取玩家能量的特效（能量吸血鬼）。
 * 行為：平時在出生點附近閒晃；玩家進入偵測範圍（3 m）→ 吼叫 → 追向玩家 → 進入攻擊距離就攻擊（傷害 10／20）；
 *       被技能打到也會追過來；玩家跑遠（8 m）就回出生點（受的傷不會回補）；只有血量歸零死亡後，才會在出生點重生一隻新的（滿血）。
 * 玩家：生命 300（左上方生命條）；有護盾時先扣護盾。每次被打播「正面受擊」；10 秒內被打 3 次播「被擊飛倒地」（有護盾或霸體時不會被擊飛）；
 *       生命歸零也播「被擊飛倒地」，2 秒後在起點復活。受擊動作由 o.loadClip(動作代號) 載入（練習場的動作庫）。
 * 模型與動作：Mixamo .fbx（以 character/tools/monster_strip.py 去掉內嵌貼圖與動作檔裡的模型，貼圖另存 .jpg）。
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {};

  // 怪獸資料在 character/monsters/monsters.js（和 GM「👾 怪獸資訊」共用）；GM 調整值由主程式存在本機 swt-mon，開啟練習場時套用
  var DEFS = w.MF_MONSTERS ? w.MF_MONSTERS.merged(w.MF_MONSTERS.load()) : [];

  var CSS = ".mfm-bar{position:absolute;left:0;top:0;z-index:19;pointer-events:none;transform-origin:50% 100%;text-align:center;font:700 12px/1.2 system-ui,sans-serif;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.7);white-space:nowrap;will-change:transform}" +
    ".mfm-bar i{display:block;width:64px;height:6px;margin:3px auto 0;border-radius:4px;background:rgba(0,0,0,.45);overflow:hidden;border:1px solid rgba(255,255,255,.5)}.mfm-bar i b{display:block;height:100%;background:linear-gradient(90deg,#ff7a6b,#e8352b)}" +
    ".mfm-bar.aggro span{color:#ffd36b}" +
    ".mfm-php{position:fixed;left:calc(12px + env(safe-area-inset-left));top:calc(56px + env(safe-area-inset-top));display:flex;align-items:center;gap:8px;padding:4px 12px;border-radius:999px;background:rgba(40,16,16,.66);color:#fff;font:700 13px/1.2 system-ui,sans-serif;z-index:30;pointer-events:none}" +
    ".mfm-php i{display:inline-block;width:110px;height:8px;border-radius:4px;background:rgba(255,255,255,.2);overflow:hidden}.mfm-php i b{display:block;height:100%;background:linear-gradient(90deg,#ffb0a0,#e8352b);transition:width .2s}" +
    ".mfm-hurt{position:fixed;inset:0;pointer-events:none;z-index:18;opacity:0;box-shadow:inset 0 0 120px 30px rgba(220,30,20,.75)}" +
    ".mfm-boss{position:absolute;left:50%;top:calc(58px + env(safe-area-inset-top));transform:translateX(-50%);width:min(420px,44vw);z-index:19;pointer-events:none;color:#fff;font:700 14px/1.2 system-ui,sans-serif;text-shadow:0 1px 3px rgba(0,0,0,.8)}" +
    ".mfm-boss span{display:flex;align-items:baseline;gap:8px}.mfm-boss em{font-style:normal;font-size:11px;padding:2px 6px;border-radius:4px;background:#b3261a;letter-spacing:1px;text-shadow:none}.mfm-boss small{margin-left:auto;font-size:12px;font-variant-numeric:tabular-nums}" +
    ".mfm-boss i{display:block;height:11px;margin-top:4px;border-radius:4px;background:rgba(20,8,6,.72);border:1px solid rgba(255,205,150,.55);overflow:hidden}.mfm-boss u{display:block;height:100%;background:linear-gradient(180deg,#ff9a4a,#d3331a);transition:width .25s}.mfm-boss.rage u{background:linear-gradient(180deg,#ffd35a,#ff4a12)}" +
    "@media (max-height:460px){.mfm-boss{top:calc(50px + env(safe-area-inset-top));width:min(300px,36vw);font-size:12px}.mfm-boss i{height:8px}}" +
    ".fx-num.hurt{color:#ffd0c8;-webkit-text-stroke:1px #8a0000}";

  function MonsterSystem(o) {
    if (!(this instanceof MonsterSystem)) return new MonsterSystem(o);
    this.o = o; this.THREE = o.THREE; this.list = []; this.base = o.base || "monsters/";
    var d = w.document;
    if (!d.getElementById("mfm-css")) { var st = d.createElement("style"); st.id = "mfm-css"; st.textContent = CSS; d.head.appendChild(st); }
    var P0 = o.player.controller; this.home = o.home || { x: P0.pos.x, y: P0.pos.y, z: P0.pos.z, yaw: P0.yaw };   // 復活點＝玩家進場的原始位置
    this.hp = this.hpMax = o.playerHp || 300; this.dead = 0; this.hits = []; this.clips = {}; this.clock = 0;
    this.preload();
    this.php = d.createElement("div"); this.php.className = "mfm-php"; d.body.appendChild(this.php);
    this.hurt = d.createElement("div"); this.hurt.className = "mfm-hurt"; d.body.appendChild(this.hurt); this.hurtT = 0;
    this.drawHp();
    this.site = "field"; this.texCache = {};                      // 多場景：怪獸屬於哪個場地（site），只有目前場地的怪獸會動、能被打
    this.addDefs(o.defs || DEFS, "field");
  }
  var P = MonsterSystem.prototype;

  /** 加入一批怪獸到某個場地（練習場「青苔古林」第一次進入時加入） */
  P.addDefs = function (defs, site) {
    var self = this;
    defs.forEach(function (def0) {
      var def = def0; if ((def.site || "field") !== site) { def = Object.assign({}, def0); def.site = site; }
      if (!def.variants) { self.spawn(def); return; }
      def.variants.forEach(function (v) {                    // 同一種怪獸的不同顏色（水晶守護獸：地水火風光），參數共用、各自一隻
        var d = JSON.parse(JSON.stringify(def)); delete d.variants;
        d.id = def.id + "_" + v.key; d.name = def.name + "（" + v.zh + "）"; d.home = v.home.slice(); d.tex = Object.assign({}, def.tex, { map: v.map }); d.vein = v.color; d.veinKey = v.key; d.veinZh = v.zh;
        if (v.special) { d.moves = [v.special].concat(d.moves || []); if (NS.GuardSkills) { self.gskill = self.gskill || new NS.GuardSkills(self); self.gskill.prepare(site); } }   // 該屬性的專屬技能：放在招式池最前面
        self.spawn(d);
      });
    });
  };
  P.setSite = function (s) { if (s !== this.site && this.gskill) this.gskill.clear(); this.site = s; };
  P.parentFor = function (site) { return this.o.parentFor ? this.o.parentFor(site || "field") : this.o.scene; };
  P.obsFor = function (site) { return this.o.obstaclesFor ? this.o.obstaclesFor(site || "field") : this.o.obstacles; };
  P.siteVeins = function () { var s = this.site; return (this.veins || []).filter(function (v) { return v.site === s; }); };

  /** 複製含骨架的模型（同一個 FBX 給多隻怪獸用，例如五色水晶守護獸）：骨頭重新對應到複製出來的骨頭 */
  /** 一隻怪獸所有招式的段落（基本連段 seq＋額外招式 moves[].seq） */
  function allPhases(def) { var a = def.seq.slice(); (def.moves || []).forEach(function (mv) { a = a.concat(mv.seq); }); if (def.enrage && def.enrage.seq) a = a.concat(def.enrage.seq); return a; }
  /** 合併同材質的段落：FBX 匯出時同一種材質常被切成很多段，每段都要畫一次（能量吸血鬼 205 段 → 2 段）。只重排三角面的順序，面數與外觀不變 */
  function mergeGroups(root, THREE) {
    root.traverse(function (c) {
      if (!c.isMesh || !Array.isArray(c.material)) return; var g = c.geometry, G = g.groups, i; if (g.userData.merged || G.length < 2) return; g.userData.merged = true;
      var by = {}, keys = [], n = 0; G.forEach(function (q) { if (!by[q.materialIndex]) { by[q.materialIndex] = []; keys.push(q.materialIndex); } by[q.materialIndex].push(q); n += q.count; });
      if (keys.length === G.length) return;                  // 每種材質本來就只有一段
      var src = g.index, ix = new (g.attributes.position.count > 65535 ? Uint32Array : Uint16Array)(n), at = 0; keys.sort(function (a, b) { return a - b; }); g.clearGroups();
      keys.forEach(function (k) { var st = at; by[k].forEach(function (q) { for (i = q.start; i < q.start + q.count; i++) ix[at++] = src ? src.getX(i) : i; }); g.addGroup(st, at - st, k); });
      g.setIndex(new THREE.BufferAttribute(ix, 1));
    });
  }
  /** 貼圖透明處鏤空（tex.cut）：只看貼圖自己的透明度，不受隱形、消失時的整體半透明影響；半透明時不畫內側面，避免疊加變暗 */
  function cutHole(sh) { sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\n\tif (texelColor.a < 0.5 || (opacity < 0.97 && !gl_FrontFacing)) discard;"); }
  function cloneSkinned(src) {
    var map = new Map(), back = new Map(), dst = src.clone(true);
    (function walk(a, b) { map.set(a, b); back.set(b, a); for (var i = 0; i < a.children.length; i++) walk(a.children[i], b.children[i]); })(src, dst);
    dst.traverse(function (n) {
      if (!n.isSkinnedMesh) return;
      var sm = back.get(n), sk = sm.skeleton.clone();
      sk.bones = sm.skeleton.bones.map(function (b) { return map.get(b); });
      n.bind(sk, sm.bindMatrix.clone());
    });
    return dst;
  }

  /** 受擊動作（動作庫：hitReact 正面受擊、flyBackDeath 被擊飛倒地）；換角色後要重新載入（每個角色骨架各自轉換） */
  P.preload = function () {
    var self = this, o = this.o; if (!o.loadClip) return;
    this.clips = {};
    ["hitReact", "flyBackDeath", "idle"].forEach(function (id) {   // idle：採集水晶的底層動作（敲擊姿勢由程式疊上去）
      o.loadClip(id).then(function (c) { self.clips[id] = c; }, function (e) { console.warn("受擊動作載入失敗", id, e); });
    });
  };
  /** 播放玩家受擊動作；kind：hit 正面受擊、down 被擊飛倒地（dead＝倒地後等待復活） */
  P.react = function (m, kind, dead, ex) {
    var pl = this.o.player, C = pl.controller, c = this.clips[kind === "down" ? "flyBackDeath" : "hitReact"];
    if (!c || !pl.sm || !pl.sm.hurt) return;
    if (pl.sm.state === "HURT" && pl.sm.hit && pl.sm.hit.knock && !(kind === "down" && dead)) return;   // 倒地中再被打：不重播（死亡除外）
    var face = Math.atan2(m.x - C.pos.x, m.z - C.pos.z);                // 轉向攻擊者（正面受擊）
    var d = { clip: c.name, dur: c.duration, face: face };
    if (kind === "down") {
      var k = 6; d.knock = { x: -Math.sin(face) * k, z: -Math.cos(face) * k };   // 往後擊飛約 1.3 m
      d.hold = dead ? 9 : 0.8; d.rise = 0.6;
    } else { d.speed = 1.3; if (ex && ex.stun) d.dur = ex.stun; }   // 暈眩：只在這段時間內不能移動
    pl.sm.hurt(d);
  };
  /** 付出目前生命的 frac 當代價（浴火涅槃），至少留 1；回傳扣了多少 */
  P.payHp = function (frac) { var a = Math.min(this.hp - 1, Math.floor(this.hp * frac)); if (this.dead || a <= 0) return 0; this.hp -= a; this.drawHp(); var C = this.o.player.controller; if (this.o.popNum) this.o.popNum(new this.THREE.Vector3(C.pos.x, C.pos.y + 1.35, C.pos.z), "-" + a, false, "hurt"); return a; };
  /** 解除玩家身上的負面狀態：暈眩、受擊硬直、連續受擊累計（擊飛）、灼燒計時 */
  P.cleanse = function () { this.hits = []; this.burnT = 0; this.hurtT = 0; if (this.hurt) this.hurt.style.opacity = 0; if (this.dizzy) this.dizzy.g.visible = false; };
  P.drawHp = function () {
    var k = Math.max(0, Math.round(this.hp));
    this.php.innerHTML = "❤ 生命 " + k + " / " + this.hpMax + '<i><b style="width:' + Math.round(k / this.hpMax * 100) + '%"></b></i>';
  };

  P.spawn = function (def) {
    var THREE = this.THREE, self = this, base = this.base;
    var m = { site: def.site || "field", def: def, id: "mon_" + def.id, name: def.name, x: def.home[0], z: def.home[1], y: def.home[2] || 0, r: def.radius, h: def.height,
      hp: def.hp, down: true, ready: false, state: "LOAD", yaw: Math.PI, t: 0, flash: 0, aggro: false, roared: 0, cd: 0, hitDone: false,
      wx: def.home[0], wz: def.home[1], wait: 1 + Math.random() * 2, fade: 1 };
    m.hit = function (dmg, pos, dir, r) { self.onHit(m, dmg, pos, dir, r); };
    m.reveal = function (dur) { self.reveal(m, dur); };                 // 靈泉聲納波前碰到時呼叫（CharacterSkillSystem.sonarItems）
    m.obstacle = { id: "mon_" + def.id, x: m.x, z: m.z, r: 0 };            // 玩家碰撞（死亡時 r=0）
    var obl = this.obsFor(m.site); if (obl) obl.push(m.obstacle);
    if (def.vein != null) { m.vein = this.makeVein(def); m.vein.guards.push(m); }   // 守護的水晶礦脈（出生點後方，靠場地外側）
    m.bar = w.document.createElement("div"); m.bar.className = "mfm-bar"; m.bar.style.display = "none"; (this.o.root || w.document.body).appendChild(m.bar);
    this.list.push(m);
    if (def.boss === "dragon") { m.ctl = NS.DragonBoss(this, m, def); return; }   // BOSS 噴火龍：自己的模型、動作與狀態（DragonBoss.js）

    var ML = NS.MixamoClip, tl = new THREE.TextureLoader(), small = !!(this.o.vfx && this.o.vfx.low);   // small：手機載入小尺寸貼圖（檔名 _s）
    function tex(f, srgb) {                                    // 同一張貼圖多隻怪獸共用（青苔古林每種 10 隻）
      if (!f) return null; if (small && def.tex.small) f = f.replace(/\.webp$/, "_s.webp"); var key = base + f + (srgb ? "|s" : ""), TC = self.texCache;
      if (TC[key]) return TC[key];
      var t = tl.load(base + f); if (srgb) t.encoding = THREE.sRGBEncoding; t.anisotropy = small ? 2 : 4; return (TC[key] = t);
    }
    function clip(f) { return ML.load(THREE, base + f).then(function (r) { return self.cleanClip(r.clip); }); }
    var extra = Object.keys(def.clips).filter(function (k) { return !/^(move|attack|death|combo)$/.test(k); });   // 連段第三段以後的動作（例如水晶守護獸的右拳）
    Promise.all([ML.load(THREE, base + def.model), clip(def.clips.move), clip(def.clips.attack), clip(def.clips.death), def.clips.combo ? clip(def.clips.combo) : null,
      Promise.all(extra.map(function (k) { return clip(def.clips[k]); }))]).then(function (r) {
      mergeGroups(r[0].root, THREE);
      var g = cloneSkinned(r[0].root), map = tex(def.tex.map, true), alpha = tex(def.tex.alpha), emi = tex(def.tex.emissive, true), nrm = tex(def.tex.normal), cutAll = !!def.tex.cut, maps = {};
      function matMap(nm) {                                  // 多材質模型（例如地晶怪 6 個部位）：依材質名稱裡的編號找各自的貼圖
        if (!def.tex.maps) return map;
        var k = (new RegExp(def.tex.mat).exec(nm || "") || [])[1];
        if (k == null || !def.tex.maps[k]) return map;
        return maps[k] || (maps[k] = tex(def.tex.maps[k], true));
      }
      g.traverse(function (c) {
        if (!c.isMesh) return;
        c.castShadow = true; c.receiveShadow = true; c.frustumCulled = false;
        var mats = (Array.isArray(c.material) ? c.material : [c.material]).map(function (old) {
          var cut = alpha && /transparent/i.test(old.name || "");
          var mt = new THREE.MeshStandardMaterial({ map: matMap(old.name), roughness: 0.85, metalness: 0, skinning: !!c.isSkinnedMesh,
            alphaMap: cut ? alpha : null, alphaTest: cut ? 0.5 : 0, side: cut || cutAll || def.tex.double ? THREE.DoubleSide : THREE.FrontSide, normalMap: nrm,
            emissive: emi ? new THREE.Color(1, 1, 1) : new THREE.Color(0, 0, 0), emissiveMap: emi });
          if (cutAll) mt.onBeforeCompile = cutHole;
          mt.name = old.name; return mt;                    // 原始材質留在快取的模型上（同一模型可能複製給多隻怪獸）
        });
        c.material = Array.isArray(c.material) ? mats : mats[0];
      });
      m.mixer = new THREE.AnimationMixer(g);
      m.act = {
        idle: m.mixer.clipAction(self.cleanClip(r[0].clip)), move: m.mixer.clipAction(r[1]),
        attack: m.mixer.clipAction(r[2]), death: m.mixer.clipAction(r[3])
      };
      if (r[4]) m.act.combo = m.mixer.clipAction(r[4]);
      extra.forEach(function (k, i) { m.act[k] = m.mixer.clipAction(r[5][i]); });
      // 依「站立姿勢實際蒙皮後的頂點」量身高與腳底（綁定姿勢的外框不可靠），縮放到設定的身高
      m.act.idle.play(); m.mixer.update(0); g.updateMatrixWorld(true);
      var box = new THREE.Box3(), vv = new THREE.Vector3();
      g.traverse(function (c) {
        if (!c.isSkinnedMesh) return;
        var pa = c.geometry.attributes.position, step = Math.max(1, Math.floor(pa.count / 1500));
        for (var i = 0; i < pa.count; i += step) { vv.fromBufferAttribute(pa, i); c.boneTransform(i, vv); vv.applyMatrix4(c.matrixWorld); box.expandByPoint(vv); }
      });
      if (box.isEmpty()) box.setFromObject(g);
      m.act.idle.stop();
      var k = def.height / Math.max(0.01, box.max.y - box.min.y);
      var wrap = new THREE.Group(); g.scale.multiplyScalar(k); g.position.set(-(box.min.x + box.max.x) / 2 * k, -box.min.y * k, -(box.min.z + box.max.z) / 2 * k);
      wrap.add(g); self.parentFor(m.site).add(wrap);
      m.obj = wrap; m.mats = [];
      g.traverse(function (c) { if (c.isMesh) m.mats = m.mats.concat(c.material); });
      Object.keys(m.act).forEach(function (k) { var a = m.act[k]; if (k === "move" || (k === "idle" && def.idleLoop)) return; a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; });
      allPhases(def).forEach(function (ph) { if (ph.hand) g.traverse(function (b) { if (!ph.bone && b.isBone && new RegExp(ph.hand + "$").test(b.name)) ph.bone = b; }); });
      if (allPhases(def).some(function (ph) { return ph.fx === "claw"; })) m.claw = self.makeClaw();
      if (allPhases(def).some(function (ph) { return ph.throw; })) { m.handRock = self.makeRock(); m.handRock.visible = false; self.parentFor(m.site).add(m.handRock); }
      m.ready = true; self.reset(m);
    }).catch(function (e) { console.error(e); if (self.o.toast) self.o.toast(def.name + " 載入失敗：" + (e && e.message || e)); });
  };

  /** 去掉根骨骼（Hips）的水平位移：怪獸的移動由程式控制 */
  P.cleanClip = function (clip) {
    if (clip.__mfm) return clip;
    clip.tracks.forEach(function (t) {
      if (!/hips\.position$/i.test(t.name)) return;
      var v = t.values, x0 = v[0], z0 = v[2];
      for (var i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; }
    });
    clip.__mfm = true; return clip;
  };

  P.play = function (m, k, speed, fade) {
    var sa = this._startAt; this._startAt = null;
    var a = m.act[k]; if (!a) return;
    if (m.cur === k && k === "move") { a.timeScale = speed; return; }
    var prev = m.cur && m.act[m.cur];
    a.reset(); a.timeScale = speed; a.enabled = true; a.setEffectiveWeight(1); a.play();
    if (sa && sa.a === a) a.time = sa.t;                       // 從指定的時間點開始
    if (prev && prev !== a) prev.crossFadeTo(a, fade == null ? 0.2 : fade, false);
    m.cur = k;
  };
  P.pose = function (m) {                                    // 站立待機：吼叫動作的第一格停住（idleLoop：循環播放待機動作）
    var a = m.act.idle;
    if (m.def.idleLoop) { if (m.cur !== "pose") { var pv = m.cur && m.act[m.cur]; a.reset(); a.play(); if (pv && pv !== a) pv.crossFadeTo(a, 0.3, false); m.cur = "pose"; } return; }
    if (m.cur !== "pose") { var prev = m.cur && m.act[m.cur]; a.reset(); a.play(); a.paused = true; a.time = 0; if (prev && prev !== a) prev.crossFadeTo(a, 0.25, false); m.cur = "pose"; }
  };

  P.reset = function (m) {
    if (m.ctl) { m.ctl.reset(); return; }
    m.x = m.wx = m.def.home[0]; m.z = m.wz = m.def.home[1]; m.hp = m.def.hp; m.down = false; m.aggro = false; m.state = "IDLE";
    m.yaw = m.def.yaw != null ? m.def.yaw : Math.PI; m.wait = 1 + Math.random() * 2; m.fade = 1; m.cd = 0; if (m.def.home[2] != null) m.y = m.def.home[2];
    m.obstacle.r = m.r * 0.85;
    m.hidden = !!m.def.stealth; m.stK = m.hidden ? 1 : 0; m.revealT = 0;   // 隱形能力（吸血鬼）：重生時是隱形的
    m.lift = 0; m.hurtT2 = 0; m.seq = m.def.seq; m.mcd = {}; m.think = 0.4; m.sd = Math.random() < 0.5 ? 1 : -1; m.sdT = 1.5;   // 招式池：目前連段、各招式冷卻、下一次挑招的時間、繞圈方向
    if (m.enraged) { m.enraged = false; m.mats.forEach(function (mt) { if (mt.emissive && !mt.emissiveMap) mt.emissive.setRGB(0, 0, 0); }); }
    this.pose(m);
  };

  /* ---------- 隱形（def.stealth：{ alpha 隱形時的透明度, reveal 被聲納現形的秒數 }）----------
   * 隱形中：半透明、不在 targets() 裡（技能鎖定不到、打不到），名稱後面加「（隱形）」。仍然會追擊、攻擊玩家。
   * 水元素「靈泉聲納」的波前碰到它時 reveal(標記秒數)：現形的時間和聲納標記一樣（目前 8 秒，可以被攻擊），時間到再隱形。 */
  P.reveal = function (m, dur) {
    var st = m.def.stealth; if (!st || m.down || !m.ready) return;
    var was = m.hidden; m.hidden = false; m.revealT = Math.max(m.revealT || 0, dur || st.reveal || 8);   // 現形秒數＝靈泉聲納的標記時間（技能 sonar.mark）
    if (!was) return;
    var THREE = this.THREE, at = new THREE.Vector3(m.x, m.y + m.h * 0.55, m.z), vfx = this.o.vfx;
    if (vfx) {
      vfx.burst({ pos: at, count: vfx.low ? 10 : 20, speed: [0.8, 2.2], life: [0.3, 0.7], size: [0.09, 0.02], color: [0xd8fbff, 0x5fe6ff], up: 0.6, drag: 2, alpha: 1 });
      if (vfx.shockwave) vfx.shockwave({ pos: new THREE.Vector3(m.x, m.y + 0.05, m.z), color: 0x5fe6ff, r0: 0.3, r1: 1.6, dur: 0.5, opacity: 0.8 });
    }
    m.flash = 0.6;
    if (this.o.popNum) this.o.popNum(new THREE.Vector3(m.x, m.y + m.h + 0.35, m.z), "現形！", false);
  };
  P.updateStealth = function (m, dt) {
    var st = m.def.stealth; if (!st) return;
    if (!m.hidden && !m.down && (m.revealT -= dt) <= 0) {        // 現形時間到：再次隱形
      m.hidden = true;
      if (this.o.vfx) this.o.vfx.burst({ pos: new this.THREE.Vector3(m.x, m.y + m.h * 0.55, m.z), count: 10, speed: [0.4, 1.2], life: [0.3, 0.6], size: [0.08, 0.02], color: [0x9a7bd8, 0x2a1c40], up: 0.4, drag: 2, alpha: 0.8 });
    }
    var want = m.hidden && !m.down ? 1 : 0;
    m.stK += Math.max(-dt * 3, Math.min(dt * 3, want - m.stK));
  };

  /** 頭上跳 MISS（怪獸閃過攻擊） */
  P.miss = function (m) { if (this.o.popNum) this.o.popNum(new this.THREE.Vector3(m.x, m.y + m.h + 0.35, m.z), "MISS", false); };
  /** 範圍攻擊掃到隱形中的怪獸：不扣血，跳 MISS 提示要先讓牠現形 */
  P.missHidden = function (c, R) { var self = this, s = this.site; this.list.forEach(function (m) { if (m.ready && m.hidden && !m.down && m.site === s && Math.hypot(m.x - c.x, m.z - c.z) < R + m.r && Math.abs(m.y - c.y) < 3) self.miss(m); }); };

  P.onHit = function (m, dmg, pos, dir, r) {
    if (m.down || !m.ready) return;
    if (m.hidden) return;                                        // 隱形中打不到
    if (m.hopS && m.lift > 0.1 && !this.oneHit) { this.miss(m); return; }      // 後跳離地的瞬間：閃過攻擊
    if (this.oneHit) dmg = Math.max(dmg, Math.ceil(m.hp));   // GM 測試：一擊斃殺（練習場除錯資訊開關）
    if (m.gsh > 0 && this.gskill && !this.oneHit) { dmg = this.gskill.absorb(m, dmg); if (dmg <= 0) { if (!m.aggro && !this.dead) this.startChase(m, true); return; } }   // 光守護獸的聖光護盾先吸收
    m.hp = Math.max(0, m.hp - dmg); m.flash = 1;
    var THREE = this.THREE;
    if (this.o.popNum) this.o.popNum(new THREE.Vector3(m.x, m.y + m.h + 0.35, m.z), "-" + dmg, m.hp <= 0, r && r.crit ? "crit" : "");
    if (m.hp <= 0) { this.die(m); return; }
    if (m.ctl) { m.ctl.enrage(); m.ctl.chase(); return; }
    this.checkEnrage(m); m.hurtT2 = 1.2;                         // 剛被打到（1.2 秒內）：後跳等反應招式可用
    if (!m.aggro && !this.dead) this.startChase(m, true);  // 被打到：轉身追過來
  };
  P.die = function (m) {
    if (m.ctl) { m.ctl.die(); return; }
    m.down = true; m.state = "DEAD"; m.t = 0; m.aggro = false; m.obstacle.r = 0;
    this.play(m, "death", 1, 0.15);
  };
  P.startChase = function (m, roar, called) {
    m.aggro = true;
    var cr = m.def.call;
    if (cr && !called) {                                       // 呼叫同伴：附近同種、還在閒晃的怪獸一起追過來
      var self = this, kindOf = function (d) { return d.kind || String(d.id).split("_")[0]; }, kind = kindOf(m.def);   // 場景複製的怪獸 id 是「tree_fire-lava_3」：取第一段當種類
      this.list.forEach(function (k) {
        if (k === m || k.down || !k.ready || k.aggro || k.site !== m.site || kindOf(k.def) !== kind) return;
        if (Math.hypot(k.x - m.x, k.z - m.z) <= cr) { self.startChase(k, false, true); if (self.o.popNum) self.o.popNum(new self.THREE.Vector3(k.x, k.y + k.h + 0.35, k.z), "！", false); }
      });
    }
    var now = performance.now() / 1000;
    if (roar && m.def.roar !== false && now - m.roared > 8) { m.roared = now; m.state = "ROAR"; m.t = 0; this.faceTo(m, this.o.player.controller.pos, 99); this.play(m, "idle", 1.6, 0.15); }
    else { m.state = "CHASE"; }
  };
  /** 被水浪推開（柔水化勁）：0.4 秒內往 (ux, uz) 滑開 dist 公尺，不受傷、不中斷招式；熔岩、屏障、場地邊界會擋住。噴火龍推不動 */
  P.shove = function (m, ux, uz, dist, quiet) {                // quiet：不跳「推開」（同時有傷害數字）
    var ok = !m.ctl && !m.down && m.ready; if (!quiet && this.o.popNum) this.o.popNum(new this.THREE.Vector3(m.x, (m.y || 0) + (m.h || 1.4) + 0.3, m.z), ok ? "推開" : "推不動", false, "heal"); if (!ok) return false;
    if (m.r > 0.7) dist *= 0.6; m.shv = { x: ux, z: uz, d: dist, t: 0, k: 0 }; return true;      // 體型大的怪獸推得比較近
  };
  P.shoveStep = function (m, dt) {
    var S = m.shv, k, s, x, z, hz = this.o.hazardFor && this.o.hazardFor(m.site), R = (this.o.boundsFor ? this.o.boundsFor(m.site) : this.o.bounds || 13.5) - 0.3; S.t += dt; k = 1 - Math.pow(1 - Math.min(1, S.t / 0.4), 2.2); s = (k - S.k) * S.d; S.k = k; x = m.x + S.x * s; z = m.z + S.z * s;
    if ((hz && hz(x + S.x * 0.5, z + S.z * 0.5)) || Math.hypot(x, z) > R) { m.shv = null; return; } m.x = x; m.z = z; if (this.o.pushOut) this.o.pushOut(m); if (S.t >= 0.4) m.shv = null;
  };
  P.faceTo = function (m, p, rate, dt) {
    var want = Math.atan2(p.x - m.x, p.z - m.z), df = Math.atan2(Math.sin(want - m.yaw), Math.cos(want - m.yaw));
    var mx = rate * (dt || 1); m.yaw += Math.max(-mx, Math.min(mx, df));
    return Math.abs(df);
  };
  P.stepTo = function (m, x, z, speed, dt, stop) {
    var dx = x - m.x, dz = z - m.z, d = Math.hypot(dx, dz);
    if (d <= (stop || 0.05)) return d;
    var s = Math.min(speed * dt, d - (stop || 0)), ux = dx / d, uz = dz / d;
    var hz = this.o.hazardFor && this.o.hazardFor(m.site);
    if (hz && !hz(m.x, m.z)) {                                 // 危險地形（熔岩溝）：往前 0.8 m 是熔岩就轉向繞過去，左右都不行就停在岸邊
      var ok = false, A = [0, 0.45, -0.45, 0.9, -0.9, 1.35, -1.35, 1.8, -1.8];
      for (var i = 0; i < A.length && !ok; i++) {
        var c = Math.cos(A[i]), sn = Math.sin(A[i]), vx = ux * c - uz * sn, vz = ux * sn + uz * c;
        if (!hz(m.x + vx * (s + 0.8), m.z + vz * (s + 0.8)) && !hz(m.x + vx * s, m.z + vz * s)) { ux = vx; uz = vz; ok = true; if (i) s *= 0.85; }
      }
      if (!ok) return d;
    }
    m.x += ux * s; m.z += uz * s;
    if (this.o.pushOut) this.o.pushOut(m);                    // 場上的實體屏障（例如厚土庇護壁）擋路
    var R = (this.o.boundsFor ? this.o.boundsFor(m.site) : this.o.bounds || 13.5) - 0.3, rr = Math.hypot(m.x, m.z); if (rr > R) { m.x *= R / rr; m.z *= R / rr; }   // 場地半徑
    return d;
  };

  /** 環境傷害（熔岩灼燒）：lab 每幀呼叫，dps＞0＝玩家正站在熔岩裡。踩進去立刻扣一次，之後每秒扣 dps。
   *  不播受擊動作（持續傷害）；護盾先吸收；生命歸零照常倒地、2 秒後復活。 */
  P.burn = function (dt, dps) {
    var byFire = this.fire > (dps || 0); if (byFire) dps = this.fire;   // 噴火龍的火焰、燃燒地面：和熔岩灼燒同一個每秒扣血
    if (!dps || this.dead) { this.burnT = 0; return; }
    if (this.o.player.status && this.o.player.status.immune) return;   // 瞬移的瞬間免疫傷害
    if (this.o.player.parry && this.o.player.parry("burn")) { this.burnT = 0; return; }      // 烈焰反制：灼燒無效並反擊
    if (this.o.player.absorb && this.o.player.absorb("burn")) { this.burnT = 0; return; }      // 柔水化勁：灼燒無效
    var THREE = this.THREE, C = this.o.player.controller, vfx = this.o.vfx;
    if (vfx && Math.random() < dt * 14) vfx.burst({ pos: new THREE.Vector3(C.pos.x, C.pos.y + 0.15, C.pos.z), count: 2, speed: [0.3, 1], life: [0.3, 0.6], size: [0.09, 0.02], color: [0xffd27a, 0xff4a1a], up: 2.2, drag: 1.5, alpha: 1 });   // 腳下火焰
    this.burnT = (this.burnT || 0) - dt; if (this.burnT > 0) return;
    this.burnT = 1;
    var dmg = Math.round(dps), st = this.o.player.status;
    if (st && st.shield > 0) { var a = Math.min(Math.round(st.shield), dmg); st.shield = Math.max(0, st.shield - a); if (st.shield < 0.5) st.shield = 0; dmg -= a; }
    this.hp = Math.max(0, this.hp - dmg); this.drawHp(); this.hurtT = 0.7;
    if (this.o.popNum) this.o.popNum(new THREE.Vector3(C.pos.x, C.pos.y + 1.35, C.pos.z), dmg > 0 ? "🔥-" + dmg : "護盾抵擋", false, "hurt");
    if (this.hp <= 0) {
      var pl = this.o.player, c = this.clips.flyBackDeath;
      if (c && pl.sm && pl.sm.hurt) pl.sm.hurt({ clip: c.name, dur: c.duration, hold: 9, rise: 0.6 });
      this.dead = 2; this.hits = []; this.burnT = 0;
      if (this.o.toast) this.o.toast(byFire ? "你被" + (this.fireBy || "火焰") + "的火焰燒倒了！" + (this.o.reviveText || "2 秒後復活") : "你被熔岩燒傷倒下了！2 秒後復活");
      this.list.forEach(function (k) { if (!k.down) { k.aggro = false; k.state = "RETURN"; } });
    }
  };

  P.hurtPlayer = function (m, ex) {                          // ex.stun：暈眩秒數（地晶怪的石頭）
    if (this.dead) return;
    if (this.o.blockHit && this.o.blockHit(m)) return;       // 攻擊被屏障擋下（例如厚土庇護壁）
    var dmg = ex && ex.dmg != null ? ex.dmg : m.def.damage, st = this.o.player.status, C = this.o.player.controller, THREE = this.THREE;
    if (st && st.immune) { if (this.o.popNum) this.o.popNum(new THREE.Vector3(C.pos.x, C.pos.y + 1.35, C.pos.z), "MISS", false); return; }   // 瞬移的瞬間免疫傷害
    if (this.o.player.parry && this.o.player.parry("hit", m)) { if (this.o.popNum) this.o.popNum(new THREE.Vector3(C.pos.x, C.pos.y + 1.35, C.pos.z), "反制", false, "crit"); return; }      // 烈焰反制：完全免疫
    var fluid = !!(this.o.player.absorb && this.o.player.absorb(ex && ex.stun ? "stun" : "hit", m));      // 柔水化勁：擊退、暈眩無效（怪獸攻擊的傷害照算）
    if (fluid && ex && ex.knock) { if (this.o.popNum) this.o.popNum(new THREE.Vector3(C.pos.x, C.pos.y + 1.35, C.pos.z), "化解", false, "heal"); return; }      // 環境機關（擺錘）：完全無效
    var guarded = !!(st && (st.shield > 0.5 || st.armor)) || fluid;               // 護盾保護中（或霸體）：不會被擊飛
    if (st && st.shield > 0) {                               // 護盾先吸收：以畫面上顯示的整數計算（護盾結束時逐漸衰減成小數，不能拿小數去扣）
      var a = Math.min(Math.round(st.shield), dmg);
      st.shield = Math.max(0, st.shield - a); if (st.shield < 0.5) st.shield = 0;
      dmg -= a;
    }
    var armor = !!(st && st.armor) || fluid;                 // 霸體（不動明王陣）：免疫擊退、吹飛與打斷 → 不播受擊動作、不暈眩、不累計擊飛次數（只扣護盾／生命）
    var now = this.clock;                                    // 遊戲時間（和動作同一個時鐘）
    this.hits = this.hits.filter(function (t) { return now - t < 10; }); if (!armor) this.hits.push(now);   // 10 秒內被攻擊次數
    this.hp = Math.max(0, this.hp - dmg); this.drawHp(); this.hurtT = 1;
    if (this.o.popNum) this.o.popNum(new THREE.Vector3(C.pos.x, C.pos.y + 1.35, C.pos.z), dmg > 0 ? "-" + dmg : "護盾抵擋", false, "hurt");
    var down = this.hp <= 0 || ((this.hits.length >= 3 || ex && ex.knock) && !guarded);      // knock：機關（擺錘）一次就擊飛
    if (down) this.hits = [];
    if (dmg > 0 && this.o.onHurt) this.o.onHurt(dmg);
    if (!armor || this.hp <= 0) this.react(m, down ? "down" : "hit", this.hp <= 0, ex);
    if (ex && ex.stun && !down && !armor) this.stunFx(ex.stun);
    if (this.hp <= 0) {
      this.dead = 2;                                         // 2 秒後在起點復活
      if (this.o.toast) this.o.toast("你被" + m.name + "擊倒了！" + (this.o.reviveText || "2 秒後在起點復活"));
      this.list.forEach(function (k) { if (!k.down) { k.aggro = false; k.state = "RETURN"; } });
    }
  };

  P.update = function (dt) {
    var self = this, C = this.o.player.controller, THREE = this.THREE;
    this.clock += dt;
    if (this.dead) {
      this.dead = Math.max(0, this.dead - dt);
      if (!this.dead) {   // 復活：回到原始點、滿血（controller.pos 是一般物件，不是 Vector3）
        var H = this.home; C.pos.x = H.x; C.pos.y = H.y; C.pos.z = H.z; C.yaw = C.targetYaw = H.yaw; C.faceOverride = null; C.grounded = true; C.jumpPhase = "none";
        if (C.vel) { C.vel.x = C.vel.y = C.vel.z = 0; } this.hp = this.hpMax; this.hits = [];
        var pl = this.o.player; if (pl.sm && pl.sm.state === "HURT") pl.sm.go(pl.sm.locomotion()); this.drawHp(); if (this.o.toast) this.o.toast("已復活"); }
    }
    this.updateMarks(dt); this.updateErupts(dt); if (this.gskill) this.gskill.update(dt); this.updateDrains(dt); this.updateRocks(dt); this.updateDizzy(dt); this.updateMining(dt); this.updateVeins(dt); this.veinHint();
    if (this.hurtT > 0) { this.hurtT = Math.max(0, this.hurtT - dt * 2.2); this.hurt.style.opacity = this.hurtT.toFixed(2); }
    var cam = this.o.camera, cv = this.o.dom, W = cv ? cv.clientWidth : 0, H = cv ? cv.clientHeight : 0, v = new THREE.Vector3();
    var dt0 = dt, SZ = NS.SlowZones && NS.SlowZones.any() ? NS.SlowZones : null;
    this.list.forEach(function (m) {
      if (!m.ready) return;
      self.cur = m; var x0 = m.x, z0 = m.z;      // cur：正在更新的怪獸（3D 學院的多層地形用牠的高度找地面）
      var dt = SZ ? dt0 * SZ.at(m.x, (m.y || 0) + 0.8, m.z) : dt0;      // 止水領域內：整隻怪獸（移動、動作、招式時間）一起變慢
      if (m.site !== self.site) { m.bar.style.display = "none"; if (m.ctl && !m.slept) { m.slept = true; m.ctl.sleep(); } return; }   // 其他場地的怪獸：不動
      if (m.ctl) { m.slept = false; m.ctl.update(dt, C, Math.hypot(C.pos.x - m.x, C.pos.z - m.z), !self.dead && !(self.o.ignore && self.o.ignore(m))); return; }
      var def = m.def, dp = Math.hypot(C.pos.x - m.x, C.pos.z - m.z), alive = !self.dead && !(self.o.ignore && self.o.ignore(m));      // ignore（選用）：這隻怪獸現在不理玩家
      if (def.sleep && dp > def.sleep && m.state === "IDLE" && !(def.far && m.fade > 0)) { m.obj.visible = !!def.far && dp < def.far; m.bar.style.display = "none"; return; }   // 離玩家很遠又沒在追：休眠（不畫、不播動作，手機省效能）
      if (m.shv && !(m.state === "ATTACK" && m.seq && m.seq[m.ph] && m.seq[m.ph].leap)) self.shoveStep(m, dt0);      // 跳躍重擊在空中：落地後才推開
      m.t += dt; m.cd = Math.max(0, m.cd - dt);
      if (m.mcd) for (var mk in m.mcd) if (m.mcd[mk] > 0) m.mcd[mk] -= dt;   // 各招式自己的冷卻
      if (m.hurtT2 > 0) m.hurtT2 -= dt;
      switch (m.state) {
        case "IDLE":                                         // 出生點附近閒晃（守護獸：在礦脈周圍巡邏）
          if (alive && (dp <= def.detect || self.nearVein(m, C, def.patrol))) { self.startChase(m, true); break; }
          if (m.wait > 0) { m.wait -= dt; self.pose(m); break; }
          self.play(m, "move", def.wanderScale);
          self.faceTo(m, { x: m.wx, z: m.wz }, 4, dt);
          if (self.stepTo(m, m.wx, m.wz, def.wander, dt) <= 0.1) {
            var a = Math.random() * Math.PI * 2, rr = 0.6 + Math.random() * 1.4, cx = def.home[0], cz = def.home[1];
            if (m.vein && def.patrol) { cx = m.vein.x; cz = m.vein.z; rr = 1.6 + Math.random() * (def.patrol - 1.6); }   // 礦脈半徑 patrol 公尺內巡邏
            m.wx = cx + Math.cos(a) * rr; m.wz = cz + Math.sin(a) * rr; m.wait = m.vein ? 0.8 + Math.random() * 1.5 : 1.5 + Math.random() * 2.5;
          }
          break;
        case "ROAR":                                         // 吼叫（發現玩家）
          self.faceTo(m, C.pos, 8, dt);
          if (m.t > m.act.idle.getClip().duration / 1.6 - 0.1) m.state = "CHASE";
          break;
        case "CHASE":
          if (!alive || (m.vein && def.leash ? Math.hypot(C.pos.x - m.vein.x, C.pos.z - m.vein.z) > def.leash : dp > def.lose)) { m.aggro = false; m.state = "RETURN"; break; }   // 守護獸：玩家離礦脈 leash 公尺外就回去守護
          self.faceTo(m, C.pos, 7, dt);
          var en = m.enraged && def.enrage, spd = def.speed * (en ? en.speed || 1 : 1);
          if (def.moves && m.cd <= 0 && (m.think -= dt) <= 0) {   // 招式池：依距離、冷卻挑一招特殊招式
            m.think = 0.5;
            var mv = self.pickMove(m, dp);
            if (mv) { self.startSeq(m, mv.seq, mv); break; }
          }
          if (def.kite && dp < def.kite && m.cd > 0) { self.kite(m, C, dt, spd); break; }   // 遠距離型：冷卻中玩家太近就往後退，保持距離
          if (dp <= def.reach) {
            if (m.cd <= 0) {
              var sp = (def.moves || []).filter(function (x) { return x.first && !(m.mcd[x.id] > 0) && dp <= (x.max || 99); })[0];   // 專屬技能（first）：冷卻好了就優先放，不會一直重複基本連段
              if (sp) self.startSeq(m, sp.seq, sp); else self.startSeq(m, m.enraged && def.enrage && def.enrage.seq ? def.enrage.seq : def.seq, null); break;
            }   // 狂暴後連段加長
            if (def.strafe) { self.strafe(m, C, dt, spd); break; }   // 冷卻中：繞著玩家走位，不站著挨打
            self.pose(m); break;
          }
          if (def.strafe && m.cd > 0 && dp <= def.reach + 1.6) { self.strafe(m, C, dt, spd); break; }
          self.play(m, "move", (def.moveScale || 1) * (en ? en.speed || 1 : 1));
          self.stepTo(m, C.pos.x, C.pos.z, spd, dt, def.reach * 0.85);
          break;
        case "ATTACK":
          var ph = m.seq[m.ph];
          if (ph.dash) { if (self.updateDash(m, ph, dt, alive)) self.nextPhase(m, alive); break; }   // 衝撞：不靠動作時間軸
          if (ph.hop) { if (self.updateHop(m, ph, dt)) self.nextPhase(m, alive); break; }        // 後跳拉開距離
          if (ph.blink) { if (self.updateBlink(m, ph, dt)) self.nextPhase(m, alive); break; }    // 瞬移到玩家背後
          var dur = m.act[ph.act].getClip().duration / (ph.speed * self.animK(m)), u = (ph.start || 0) + m.t / dur;   // start：從動作的幾 % 開始播（跳過預備動作）
          if (ph.leap && m.aim) {                            // 跳躍重擊：面向落點，空中飛過去
            self.faceTo(m, m.aim, 8, dt);   // 面向範圍中心（玩家起跳時的位置）
            var lp = ph.leap, k = Math.max(0, Math.min(1, (u - lp.from) / (lp.to - lp.from))), e = k * k * (3 - 2 * k);
            if (u >= lp.from) { m.x = m.aim.sx + (m.aim.lx - m.aim.sx) * e; m.z = m.aim.sz + (m.aim.lz - m.aim.sz) * e; if (self.o.pushOut) self.o.pushOut(m); }   // 空中也被屏障擋住（不能跳進厚土庇護壁）
          } else if (!m.lockYaw) self.faceTo(m, C.pos, ph.range ? 10 : 5, dt);   // 抓擊：落地後快速轉向玩家
          if (ph.punch && alive && !m.hitDone) {               // 拳擊：出拳前往前踏步，讓拳頭真的打到玩家身上（玩家在攻擊範圍內才踏）
            var pdx = C.pos.x - m.x, pdz = C.pos.z - m.z, pd = Math.hypot(pdx, pdz), close = ph.close || 1.05;
            if (pd > close && pd <= (ph.range || def.reach) + 0.6) self.stepTo(m, C.pos.x - pdx / pd * close, C.pos.z - pdz / pd * close, ph.step || 4, dt);
          }
          if (ph.fx === "claw" && m.claw) self.clawTrail(m, ph, u >= ph.fx0 && u <= ph.fx1);   // 沿手部軌跡畫爪痕
          if (ph.fx === "drain" && ph.bone && u >= ph.fx0 && u <= ph.fx1) self.drainHand(m, ph, dt);   // 能量吸血鬼：抓擊時手上聚集暗紅能量
          if (ph.throw && m.handRock) self.holdRock(m, ph, !m.hitDone && u >= (ph.hold || 0));   // 出手前石頭拿在手上
          if (ph.throw) { if (!m.hitDone && u >= ph.hitAt) { m.hitDone = true; if (alive) self.throwRock(m, ph); } }   // 遠距離：出手瞬間丟出石頭，命中由石頭判定
          else if (!m.hitDone && u >= ph.hitAt) {
            m.hitDone = true;
            var chained = ph.chain && m.phHit;                    // 上一段命中 → 這一段必定命中（樹之巨人：被踢中必定吃到手部攻擊）
            m.phHit = false;
            if (ph.skill && alive && self.gskill) self.gskill.cast(m, ph);   // 水晶守護獸專屬技能（GuardSkills.js）
            if (ph.erupt && alive) self.erupt(m, ph);               // 地裂火柱：砸地的瞬間，事先標好的火圈開始倒數
            if (alive && !ph.noHit && (chained || self.inHit(m, ph))) { m.phHit = true; self.hurtPlayer(m, ph.dmg ? { dmg: ph.dmg } : null); if (ph.fx === "claw") self.clawMark(); if (ph.fx === "drain") self.drainFx(m); if (ph.punch) self.punchFx(m, ph); }
            if (ph.area && m.aim) self.impact(m);
          }
          if (u >= (ph.end || 1)) self.nextPhase(m, alive);
          break;
        case "RETURN":                                       // 回出生點（不回血）
          self.play(m, "move", def.wanderScale);
          self.faceTo(m, { x: def.home[0], z: def.home[1] }, 4, dt);
          if (alive && (dp <= def.detect || self.nearVein(m, C, def.patrol))) { self.startChase(m, false); break; }
          if (self.stepTo(m, def.home[0], def.home[1], def.wander * (m.vein ? 3 : 1.6), dt) <= 0.15) { m.state = "IDLE"; m.wait = 1; }   // 回到出生點：受的傷不回補，只有死亡重生才是新的一隻
          break;
        case "DEAD":                                         // respawn：重生秒數（守護獸較久，留時間採集）
          var rs = def.respawn || 5;
          if (m.t > 4) m.fade = Math.min(1, (m.t - 4) / 1);   // 倒地 4 秒後淡出，重生時再淡入
          if (m.t > rs) { self.reset(m); if (m.vein && m.vein.depleted && !m.vein.brk && m.vein.guards.every(function (k) { return !k.down; })) self.setDepleted(m.vein, false); }
          break;
      }
      // 不和其他怪獸重疊
      self.list.forEach(function (k) {
        if (k === m || k.down || m.down || k.site !== m.site || (k.ctl && k.ctl.flying)) return;   // 飛在空中的龍不會推開地面的怪獸
        var dx = m.x - k.x, dz = m.z - k.z, dd = Math.hypot(dx, dz), mn = m.r + k.r;
        if (dd > 0.001 && dd < mn) { m.x += dx / dd * (mn - dd) * 0.5; m.z += dz / dd * (mn - dd) * 0.5; }
      });
      if (self.o.settle && m.state !== "DEAD") self.o.settle(m, x0, z0, dt);      // settle（選用）：地形碰撞、活動範圍
      if (m.state !== "DEAD" && m.fade > 0) m.fade = Math.max(0, m.fade - dt * 2);   // 重生淡入
      m.y = (self.o.groundAt ? self.o.groundAt(m.x, m.z) : 0) + (m.lift || 0);   // lift：後跳時離地
      m.obj.position.set(m.x, m.y, m.z); m.obj.rotation.y = m.yaw;
      m.obstacle.x = m.x; m.obstacle.z = m.z;
      self.updateStealth(m, dt);
      var op = (1 - m.fade) * (def.stealth ? 1 - m.stK * (1 - (def.stealth.alpha != null ? def.stealth.alpha : 0.25)) : 1);   // 隱形：半透明
      m.obj.visible = op > 0.02;
      if (m.flash > 0 || m._op !== op) {
        m.flash = Math.max(0, m.flash - dt * 4);
        var f = m.flash;
        m.mats.forEach(function (mt) { mt.color.setRGB(1 + f * 1.6, 1 + f * 0.5, 1 + f * 0.3); mt.transparent = op < 1; mt.opacity = op; mt.depthWrite = op > 0.97; });
        m._op = op;
      }
      m.mixer.update(dt);
      if (m.state === "ATTACK" && m.seq[m.ph].punch) self.punchAim(m, m.seq[m.ph]);   // 出拳的手臂對準玩家胸口
      if (m.claw && (m.state !== "ATTACK" || m.seq[m.ph].fx !== "claw")) self.clawTrail(m, null, false);
      if (m.lane) self.updateLane(m, dt);
      if (m.enraged && self.o.vfx && Math.random() < dt * 8) self.o.vfx.burst({ pos: new THREE.Vector3(m.x + (Math.random() - 0.5) * m.r * 2, m.y + m.h * (0.3 + Math.random() * 0.6), m.z + (Math.random() - 0.5) * m.r * 2), count: 1, speed: [0.2, 0.6], life: [0.4, 0.8], size: [0.07, 0.02], color: [0xffb040, 0xff4a10], up: 1.4, drag: 1.5, alpha: 1 });   // 狂暴：身上冒火星
      if (m.zone) self.updateZone(m, dt);
      if (m.handRock && m.state !== "ATTACK") m.handRock.visible = false;
      // 頭上名稱＋血條
      if (cam && cv && !m.down) {
        v.set(m.x, m.y + m.h + 0.15, m.z); v.project(cam);
        var on = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 && dp < 16;
        m.bar.style.display = on ? "" : "none";
        if (on) {
          var key = m.hp + ":" + (m.aggro ? 1 : 0) + (m.hidden ? "h" : "");
          if (m._bk !== key) { m._bk = key; m.bar.className = "mfm-bar" + (m.aggro ? " aggro" : ""); m.bar.style.opacity = m.hidden ? 0.45 : ""; m.bar.innerHTML = "<span>" + m.name + (m.hidden ? "（隱形）" : "") + "</span><i><b style=\"width:" + (m.hp / def.hp * 100).toFixed(1) + "%\"></b></i>"; }
          m.bar.style.transform = "translate(" + ((v.x * 0.5 + 0.5) * W).toFixed(1) + "px," + ((-v.y * 0.5 + 0.5) * H).toFixed(1) + "px) translate(-50%,-100%)";
        }
      } else m.bar.style.display = "none";
    });
    this.cur = null;
  };

  /** 水晶礦脈：岩座＋6 根同色六角水晶（發光），玩家不能穿過 */
  P.makeVein = function (def) {
    var THREE = this.THREE, g = new THREE.Group(), h = def.home, d = Math.hypot(h[0], h[1]) || 1, x = h[0] + h[0] / d * 1.4, z = h[1] + h[1] / d * 1.4;
    var col = new THREE.Color(def.vein).convertSRGBToLinear();   // 轉成線性色彩：礦脈顏色才飽和、不泛白，看得出屬性
    var rockM = new THREE.MeshStandardMaterial({ color: 0x4f4b55, roughness: 0.95, flatShading: true });
    var cryM = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.3, roughness: 0.3, metalness: 0, flatShading: true, transparent: true, opacity: 1 });
    var base = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7, 0), rockM); base.scale.set(1.25, 0.45, 1.05); base.position.y = 0.18; base.castShadow = base.receiveShadow = true; g.add(base);
    [[0, 0, 1.25, 0.2, 0], [0.32, 0.12, 0.85, 0.15, -0.35], [-0.34, 0.05, 0.95, 0.16, 0.4], [0.12, -0.36, 0.7, 0.13, 0.3], [-0.16, 0.38, 0.6, 0.12, -0.3], [0.45, -0.2, 0.5, 0.11, -0.55]].forEach(function (c) {
      var k = new THREE.Mesh(new THREE.CylinderGeometry(0, c[3], c[2], 6), cryM);   // 尖頭六角柱
      k.position.set(c[0], 0.25 + c[2] / 2, c[1]); k.rotation.set(c[1] * 0.9, c[0], c[4]); k.castShadow = true; g.add(k);
    });
    g.position.set(x, this.o.groundAt ? this.o.groundAt(x, z) : 0, z); g.rotation.y = Math.atan2(h[0], h[1]);
    this.parentFor(def.site).add(g);
    var ob = { id: "vein_" + def.id, x: x, z: z, r: 0.75, h: 0.9 };
    var obl = this.obsFor(def.site); if (obl) obl.push(ob);
    g.children.forEach(function (k) { k.userData.p0 = k.position.clone(); k.userData.r0 = k.rotation.clone(); });
    var vein = { site: def.site || "field", key: def.veinKey, zh: def.veinZh, color: def.vein, x: x, z: z, g: g, mat: cryM, ob: ob, guards: [], depleted: false, hinted: false };
    (this.veins = this.veins || []).push(vein);
    return vein;
  };
  /** 礦脈恢復（on＝false）：守護獸全部重生後，礦脈從地面長回來；on＝true 只標記已採（碎裂動畫由 breakVein 處理） */
  P.setDepleted = function (v, on) {
    v.depleted = on; if (on) return;
    v.brk = null; v.g.visible = true; v.grow = 0; v.ob.r = 0.75; v.ob.h = 0.9; v.mat.emissiveIntensity = 0.3;
    v.g.children.forEach(function (k) { k.position.copy(k.userData.p0); k.rotation.copy(k.userData.r0); });
    v.g.scale.setScalar(0.01);
  };

  /** 玩家是否靠近這隻守護獸的礦脈（半徑 r 公尺內） */
  P.nearVein = function (m, C, r) { return !!(m.vein && r && Math.hypot(C.pos.x - m.vein.x, C.pos.z - m.vein.z) <= r); };

  /* ---------- 礦脈碎裂（採集第三下、大地脈衝共用）----------
   * 水晶裂開（往外撐開、發亮、震動）→ 0.45 秒後整座礦脈碎掉消失（碎石＋同色晶屑噴出）→ 噴出 n 顆同色水晶，化成光飛進角色體內 → 全部吸收後 o.onReward。
   * 和地元素「大地脈衝」震碎礦石的效果一樣（碎石噴出、資源掉落物自動吸到角色身上）。礦脈消失期間可以穿過，守護獸全部重生後長回來。 */
  P.breakVein = function (v, delay, n) {
    v.depleted = true; v.hinted = false;
    v.brk = { t: -(delay || 0), n: n, shards: [], got: 0, crack: false, broke: false };
  };
  P.updateVeins = function (dt) {
    var self = this, THREE = this.THREE, vfx = this.o.vfx, C = this.o.player.controller;
    this.siteVeins().forEach(function (v) {
      if (v.grow != null) { v.grow = Math.min(1, v.grow + dt / 0.6); v.g.scale.setScalar(Math.max(0.01, 1 - Math.pow(1 - v.grow, 3))); if (v.grow >= 1) v.grow = null; }
      var b = v.brk; if (!b) return;
      var gy = self.o.groundAt ? self.o.groundAt(v.x, v.z) : 0;
      b.t += dt;
      if (b.t < 0) return;
      if (!b.crack) {                                         // 裂開的瞬間：裂縫光、細碎晶屑
        b.crack = true;
        if (vfx) vfx.burst({ pos: new THREE.Vector3(v.x, gy + 0.75, v.z), count: 10, speed: [0.6, 1.6], life: [0.2, 0.45], size: [0.06, 0.02], color: [0xffffff, v.color], up: 0.8, drag: 2, alpha: 1 });
      }
      if (!b.broke) {
        var k = Math.min(1, b.t / 0.45), e = k * k;
        v.mat.emissiveIntensity = 0.3 + e * 1.6 + Math.sin(b.t * 70) * 0.25 * k;
        v.g.children.forEach(function (c, i) {                // 水晶往外撐開、傾斜，岩座跟著抖
          if (!i) { c.position.x = c.userData.p0.x + Math.sin(b.t * 80) * 0.025 * k; return; }
          var p0 = c.userData.p0, L = Math.hypot(p0.x, p0.z) || 1, ox = i === 1 ? 0.6 : p0.x / L, oz = i === 1 ? 0.4 : p0.z / L;
          c.position.set(p0.x + ox * 0.12 * e, p0.y + 0.04 * e, p0.z + oz * 0.12 * e);
          c.rotation.set(c.userData.r0.x + oz * 0.45 * e, c.userData.r0.y, c.userData.r0.z - ox * 0.45 * e);
        });
        v.g.position.x = v.x + Math.sin(b.t * 63) * 0.03 * k; v.g.position.z = v.z + Math.cos(b.t * 57) * 0.03 * k;
        if (b.t >= 0.45) {                                    // 碎掉、消失
          b.broke = true; v.g.visible = false; v.g.position.x = v.x; v.g.position.z = v.z; v.ob.r = 0; v.ob.h = 0;
          var at = new THREE.Vector3(v.x, gy + 0.4, v.z);
          if (vfx) {
            vfx.burst({ pos: at, count: vfx.low ? 14 : 26, speed: [1.2, 3.2], life: [0.4, 0.9], size: [0.15, 0.04], color: [0x8a8590, 0x4f4b55], up: 1.6, drag: 1.6 });
            vfx.burst({ pos: at.clone().setY(gy + 0.7), count: vfx.low ? 12 : 22, speed: [1, 3], life: [0.35, 0.8], size: [0.1, 0.03], color: [0xffffff, v.color], up: 1.8, drag: 1.6, alpha: 1 });
            if (vfx.shockwave) vfx.shockwave({ pos: new THREE.Vector3(v.x, gy + 0.05, v.z), color: v.color, r0: 0.3, r1: 1.8, dur: 0.45, opacity: 0.85 });
          }
          var geo = self._shardG || (self._shardG = new THREE.OctahedronGeometry(0.09, 0)), col = new THREE.Color(v.color);
          var mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.6, roughness: 0.3, flatShading: true });
          for (var i = 0; i < b.n; i++) {                      // 噴出同色水晶（數量＝獲得的水晶數）
            var m = new THREE.Mesh(geo, mat), a = i / b.n * 6.283 + Math.random() * 0.6, sp = 1 + Math.random() * 1.3;
            m.position.set(v.x, gy + 0.6, v.z); self.o.scene.add(m);
            b.shards.push({ m: m, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: 3 + Math.random() * 1.5, t: 0, pull: 0.55 + i * 0.07, fly: false });
          }
          b.mat = mat;
        }
        return;
      }
      var tg = { x: C.pos.x, y: C.pos.y + 0.6, z: C.pos.z };
      for (var j = b.shards.length - 1; j >= 0; j--) {        // 晶塊噴出 → 化成光飛進角色體內
        var d = b.shards[j], m2 = d.m; d.t += dt;
        if (!d.fly) {
          d.vy -= 12 * dt; m2.position.x += d.vx * dt; m2.position.z += d.vz * dt; m2.position.y = Math.max(gy + 0.09, m2.position.y + d.vy * dt); m2.rotation.x += dt * 6;
          if (d.t >= d.pull) { d.fly = true; d.t = 0; }
        } else {
          var dx = tg.x - m2.position.x, dy = tg.y - m2.position.y, dz = tg.z - m2.position.z, L2 = Math.hypot(dx, dy, dz) || 1e-6;
          var s2 = Math.min(14, 3 + d.t * 16), st = Math.min(L2, s2 * dt), arc = Math.max(0, 1 - d.t * 2) * 1.6;
          m2.position.x += dx / L2 * st; m2.position.y += dy / L2 * st + arc * dt; m2.position.z += dz / L2 * st; m2.rotation.y += dt * 10;
          if (vfx && Math.random() < dt * 40) vfx.burst({ pos: m2.position.clone(), count: 1, speed: [0, 0.2], life: [0.25, 0.35], size: [0.07, 0.01], color: [0xffffff, v.color], up: 0.2, drag: 2, alpha: 1 });
          if (L2 < 0.25) {
            self.o.scene.remove(m2); b.shards.splice(j, 1); b.got++;
            if (vfx) vfx.burst({ pos: new THREE.Vector3(tg.x, tg.y, tg.z), count: 5, speed: [0.3, 0.9], life: [0.2, 0.4], size: [0.08, 0.02], color: [0xffffff, v.color], up: 0.4, drag: 3, alpha: 1 });
          }
        }
      }
      if (!b.shards.length) {                                 // 全部吸收 → 獲得水晶
        if (b.mat) b.mat.dispose();
        v.brk = null; if (self.o.onReward) self.o.onReward(v.key, v.zh, b.n, v.color);
        if (v.guards.every(function (g) { return !g.down; })) self.setDepleted(v, false);   // 碎裂期間守護獸已經重生：礦脈直接長回來
      }
    });
  };
  /** 地元素「大地脈衝」：波紋到達時，範圍內守護獸已全部打倒的礦脈直接碎裂（不用慢慢採集）；回傳碎裂幾座 */
  P.pulseHit = function (c, R) {
    var self = this, n = 0, guarded = [];
    this.siteVeins().forEach(function (v) {
      var d = Math.hypot(v.x - c.x, v.z - c.z);
      if (d > R + 0.75 || v.depleted) return;
      if (v.guards.some(function (g) { return !g.down; })) { guarded.push(v.zh); return; }
      if (self.mining && self.mining.v === v) return;
      self.breakVein(v, Math.min(1, d / R) / 1.35 * 0.75, 3 + Math.floor(Math.random() * 6)); n++;
    });
    if (guarded.length && this.o.toast) this.o.toast(guarded.join("、") + "水晶礦還有守護獸守護，先打倒守護獸");
    return n;
  };

  /* ---------- 採集水晶 ----------
   * 守護這座礦脈的守護獸全部被打倒後，靠近礦脈按 E（抓取）：法杖換成十字鎬，由上往下敲擊水晶 3 下（約 3.5 秒）→ 礦脈裂開、碎掉消失 → 獲得 3～8 顆同色水晶（o.onReward）。
   * 守護獸重生後礦脈恢復。被打斷（受擊）就失敗。敲擊動作是程式姿勢：在待機動作上把握杖的手臂舉過頭再往前下劈（動作庫沒有由上往下敲的動作）。 */
  var MINE_T0 = 0.15, MINE_CYC = 1.2, MINE_UP = 0.8, MINE_DN = 0.15, MINE_END = 4.1, MINE_STAND = 1.0;
  P.veinNear = function () {
    var C = this.o.player.controller, best = null, bd = 1e9;
    this.siteVeins().forEach(function (v) { var d = Math.hypot(C.pos.x - v.x, C.pos.z - v.z); if (d < bd) { bd = d; best = v; } });
    return best && bd <= 1.9 ? best : null;
  };
  /** 按 E 時先呼叫：靠近礦脈就處理採集並回傳 true（不做一般的抓取） */
  P.tryMine = function () {
    var v = this.veinNear(), pl = this.o.player, sm = pl.sm, toast = this.o.toast || function () {};
    if (!v || this.dead) return false;
    if (this.o.interaction && (this.o.interaction.held || this.o.interaction.busy)) return false;
    if (this.mining) return true;
    if (v.brk) return true;                                   // 正在碎裂
    var left = v.guards.filter(function (g) { return !g.down; }).length;
    if (left) { toast("先打倒守護這座" + v.zh + "水晶礦的守護獸（還有 " + left + " 隻）"); return true; }
    if (v.depleted) { toast(v.zh + "水晶礦已經採過了，等守護獸重生後再來"); return true; }
    var clip = this.clips.idle;
    if (!clip || !sm || ["IDLE", "WALK", "RUN"].indexOf(sm.state) < 0) return true;
    var C = pl.controller, d = { clip: clip.name, dur: MINE_END, face: Math.atan2(v.x - C.pos.x, v.z - C.pos.z) };
    if (!sm.hurt(d)) return true;
    var dd = Math.hypot(C.pos.x - v.x, C.pos.z - v.z) || 1;
    this.mining = { v: v, d: d, t: 0, hits: 0, from: { x: C.pos.x, z: C.pos.z }, to: { x: v.x + (C.pos.x - v.x) / dd * MINE_STAND, z: v.z + (C.pos.z - v.z) / dd * MINE_STAND } };
    this.tool(true);
    return true;
  };
  /** 敲擊姿勢參數：p＝1 舉過頭（法杖往後倒）、0＝往前下劈到底；w＝姿勢權重（開頭、結尾漸變） */
  function minePose(t) {
    var w = Math.min(1, t / 0.3) * (1 - Math.max(0, Math.min(1, (t - 3.55) / 0.45))), u = t - MINE_T0, p = 0;
    if (u > 0) {
      var c = Math.min(2, Math.floor(u / MINE_CYC)), x = u - c * MINE_CYC;
      if (c < 3 && u < 3 * MINE_CYC) {
        if (x < MINE_UP) { var k = x / MINE_UP; p = k * k * (3 - 2 * k); }
        else if (x < MINE_UP + MINE_DN) { var k2 = (x - MINE_UP) / MINE_DN; p = 1 - k2 * k2; }
      }
    }
    return { w: w, p: p };
  }
  /** 在動作之上套用敲擊姿勢（每幀在角色動作更新之後呼叫） */
  P.applyMinePose = function (t) {
    var THREE = this.THREE, rig = this.o.player.rig, B = rig && rig.bones, st = rig && rig.props && rig.props.staff;
    if (!B || !B.LeftArm || !B.LeftForeArm || !B.LeftHand) return;
    var P2 = minePose(t), w2 = P2.w, p = P2.p; if (w2 <= 0) return;
    var V = this._mv || (this._mv = { a: new THREE.Vector3(), b: new THREE.Vector3(), f: new THREE.Vector3(), u: new THREE.Vector3(0, 1, 0), r: new THREE.Vector3(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), q3: new THREE.Quaternion(), o: new THREE.Quaternion() });
    var obj = this.o.player.object; obj.updateMatrixWorld(true);
    obj.getWorldQuaternion(V.q3); V.f.set(0, 0, 1).applyQuaternion(V.q3); V.f.y = 0; V.f.normalize();
    V.r.crossVectors(V.u, V.f).normalize();                      // 角色左側（握杖的手那一側）
    var lerp = function (a, b, k) { return a + (b - a) * k; }, D2R = Math.PI / 180;
    function dir(phi, out) { return out.copy(V.u).multiplyScalar(-Math.cos(phi)).addScaledVector(V.f, Math.sin(phi)); }   // phi：0＝朝下、90°＝朝前、180°＝朝上
    function rotW(bone, q) {                                    // 世界座標旋轉 q 套到骨頭上（依權重）
      bone.parent.getWorldQuaternion(V.q2); bone.getWorldQuaternion(V.o);
      var target = V.q.copy(q).multiply(V.o); target.premultiply(V.q2.invert());
      bone.quaternion.slerp(target, w2); bone.updateMatrixWorld(true);
    }
    function aim(bone, child, want) {                             // 讓骨頭指向 want
      bone.getWorldPosition(V.a); child.getWorldPosition(V.b); V.b.sub(V.a).normalize();
      rotW(bone, new THREE.Quaternion().setFromUnitVectors(V.b, want));
    }
    var sp = B.Spine1 || B.Spine;
    if (sp) rotW(sp, new THREE.Quaternion().setFromAxisAngle(V.r, lerp(0.22, -0.1, p)));   // 下劈時身體前傾、舉起時微微後仰
    var wa = dir(lerp(75, 165, p) * D2R, new THREE.Vector3()).addScaledVector(V.r, -0.12).normalize();
    aim(B.LeftArm, B.LeftForeArm, wa);
    aim(B.LeftForeArm, B.LeftHand, dir(lerp(88, 195, p) * D2R, new THREE.Vector3()).addScaledVector(V.r, -0.18).normalize());
    if (st) {                                                     // 十字鎬（法杖節點）：下劈到底時朝前下方，舉起時往後倒
      st.updateMatrixWorld(true); st.getWorldQuaternion(V.o); V.a.set(0, 1, 0).applyQuaternion(V.o);
      rotW(B.LeftHand, new THREE.Quaternion().setFromUnitVectors(V.a, dir(lerp(112, 250, p) * D2R, new THREE.Vector3()).addScaledVector(V.r, -0.1).normalize()));
    }
  };
  P.updateMining = function (dt) {
    var k = this.mining; if (!k) return;
    var pl = this.o.player, sm = pl.sm, v = k.v, THREE = this.THREE, C = pl.controller;
    if (this.dead || sm.state !== "HURT" || sm.hit !== k.d) {   // 被攻擊或其他動作打斷
      this.tool(false); this.mining = null; if (this.o.toast) this.o.toast("採集被打斷了"); return;
    }
    k.t += dt;
    if (k.t < 0.3) { var e = Math.min(1, k.t / 0.3); C.pos.x = k.from.x + (k.to.x - k.from.x) * e; C.pos.z = k.from.z + (k.to.z - k.from.z) * e; }   // 走到敲得到的位置
    while (k.hits < 3 && k.t >= MINE_T0 + k.hits * MINE_CYC + MINE_UP + MINE_DN) {   // 敲到水晶的瞬間
      k.hits++;
      var at = new THREE.Vector3(v.x, (this.o.groundAt ? this.o.groundAt(v.x, v.z) : 0) + 0.7, v.z);
      var tip = this.tipPos(); if (tip) at.copy(tip);
      if (this.o.vfx) {
        this.o.vfx.burst({ pos: at, count: 14, speed: [1, 2.8], life: [0.25, 0.6], size: [0.07, 0.02], color: [v.color, 0xffffff], up: 1, drag: 1.5, alpha: 1 });
        this.o.vfx.burst({ pos: at, count: 6, speed: [0.6, 1.6], life: [0.3, 0.6], size: [0.05, 0.02], color: [0xffe9a0, 0xffffff], up: 0.6, drag: 2, alpha: 1 });
      }
      v.shake = 0.25;
      if (this.o.popNum) this.o.popNum(at.clone().add(new THREE.Vector3(0, 0.6, 0)), "敲擊 " + k.hits + "／3", false);
      if (k.hits === 3) { v.shake = 0; v.g.position.x = v.x; v.g.position.z = v.z; this.breakVein(v, 0, 3 + Math.floor(Math.random() * 6)); }   // 第三下：礦脈裂開、碎掉，水晶飛進角色體內
    }
    if (v.shake > 0) { v.shake = Math.max(0, v.shake - dt); var a = v.shake * 0.25; v.g.position.x = v.x + Math.sin(k.t * 60) * a; v.g.position.z = v.z + Math.cos(k.t * 55) * a; if (!v.shake) { v.g.position.x = v.x; v.g.position.z = v.z; } }
    this.applyMinePose(k.t);
    if (k.t >= MINE_END - 0.05) { this.tool(false); this.mining = null; }
  };
  /** 十字鎬鎬頭在世界座標的位置 */
  P.tipPos = function () {
    var p = this._pick; if (!p || !p.parent) return null;
    p.updateMatrixWorld(true); return p.getWorldPosition(new this.THREE.Vector3());
  };
  /** 法杖 ↔ 十字鎬：整支法杖隱藏，換成十字鎬（掛在法杖節點上，跟著手） */
  P.tool = function (on) {
    var THREE = this.THREE, rig = this.o.player.rig, st = rig && rig.props && rig.props.staff; if (!st) return;
    if (!this._tool) {                                         // 十字鎬：木柄＋兩端尖、微微下彎的鐵鎬頭（大小對齊法杖：握把在 0 附近）
      var t = new THREE.Group(); t.name = "Prop_pickaxe";
      var wood = new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.8 }), dark = new THREE.MeshStandardMaterial({ color: 0x5b3a20, roughness: 0.9 });
      var iron = new THREE.MeshStandardMaterial({ color: 0x6f757c, roughness: 0.45, metalness: 0.75 }), edge = new THREE.MeshStandardMaterial({ color: 0xc9d0d6, roughness: 0.25, metalness: 0.9 });
      var handle = new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.0085, 0.38, 10), wood); handle.position.y = 0.07; t.add(handle);
      for (var k = 0; k < 6; k++) { var r = new THREE.Mesh(new THREE.TorusGeometry(0.0098, 0.0022, 6, 12), dark); r.rotation.x = Math.PI / 2; r.position.y = -0.02 + k * 0.012; t.add(r); }   // 握把纏繩
      var knob = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.011, 0.014, 10), dark); knob.position.y = -0.118; t.add(knob);
      var g = new THREE.Group(); g.position.y = 0.252; g.scale.setScalar(1.3); g.name = "Prop_pick"; t.add(g);
      var eye = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.034, 0.028), iron); g.add(eye);                       // 套在柄上的鐵套
      var wedge = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.008, 8), wood); wedge.position.y = 0.021; g.add(wedge);
      [-1, 1].forEach(function (sd) {                          // 兩支鎬尖：根部粗、往外變尖，並微微往下彎
        var seg = [[0.018, 0.016, 0.06, 0.0, 0.006], [0.072, 0.011, 0.055, -0.009, 0.0035], [0.118, 0.006, 0.045, -0.024, 0.001]];
        seg.forEach(function (q, i) {
          var m = new THREE.Mesh(new THREE.CylinderGeometry(q[4], q[1], q[2], 6), i === 2 ? edge : iron);
          m.rotation.z = -sd * (Math.PI / 2 + 0.18 * i); m.position.set(sd * q[0] + sd * q[2] / 2 - sd * 0.006, q[3], 0); g.add(m);
        });
      });
      this._tool = t; this._pick = g;
    }
    if (on) {
      st.userData.mineHidden = st.children.filter(function (c) { return c.visible; });   // 整支法杖收起來，換成十字鎬
      st.userData.mineHidden.forEach(function (c) { c.visible = false; });
      st.add(this._tool); st.userData.mineUp = st.userData.upright; st.userData.upright = 0;   // 十字鎬跟著手轉（法杖平常會自動保持直立）
    } else {
      if (st.userData.mineUp != null) { st.userData.upright = st.userData.mineUp; st.userData.mineUp = null; }
      (st.userData.mineHidden || []).forEach(function (c) { c.visible = true; }); st.userData.mineHidden = null;
      if (this._tool.parent) this._tool.parent.remove(this._tool);
    }
  };
  /** 走近可以採集的礦脈時提示一次 */
  P.veinHint = function () {
    var v = this.veinNear(); if (!v || this.mining) return;
    var ok = !v.depleted && v.guards.every(function (g) { return g.down; });
    if (ok && !v.hinted) { v.hinted = true; if (this.o.toast) this.o.toast("💎 按 E（抓取）採集" + v.zh + "水晶"); }
    if (!ok) v.hinted = false;
  };

  /* ---------- 招式池（def.moves）、狂暴（def.enrage）、走位（def.strafe）、呼叫同伴（def.call）----------
   * moves：[{ id, name, min, max（玩家距離幾公尺時可用）, cd（這招自己的冷卻）, chance（每 0.5 秒挑中的機率）, seq：段落 }]
   *   段落新增：dash（衝撞）{ warn 預警秒數, dist 衝刺距離, speed, width 判定寬度 }；erupt（地裂火柱）{ n 個數, r 半徑, warn 預警秒數, spread 散佈 }；dmg（這段傷害）
   * enrage：{ at 血量比例, speed 移動倍率, anim 動作倍率, cd 冷卻倍率 }：血量低於 at 時狂暴一次（吼叫、身上冒火、變快），重生後恢復。 */
  P.animK = function (m) { return m.enraged && m.def.enrage ? m.def.enrage.anim || 1 : 1; };
  P.pickMove = function (m, dp) {
    var c = (m.def.moves || []).filter(function (mv) {
      if (mv.cond === "hidden" && !m.hidden) return false;    // 只在隱形中使用（能量吸血鬼背刺）
      if (mv.cond === "hurt" && !(m.hurtT2 > 0)) return false; // 剛被打到才用（後跳拉開距離）
      if (mv.cond === "enraged" && !m.enraged) return false;
      return !(m.mcd[mv.id] > 0) && dp >= (mv.min || 0) && dp <= (mv.max || 99);
    });
    for (var i = 0; i < c.length; i++) if (Math.random() < (c[i].chance == null ? 0.5 : c[i].chance)) return c[i];
    return null;
  };
  P.startSeq = function (m, seq, mv) {
    m.seq = seq; m.mv = mv; m.dashS = null; m.hopS = null; m.blinkS = null; m.state = "ATTACK"; m.t = 0; m.ph = 0; m.hitDone = false; m.phHit = false;
    if (mv && this.o.popNum) this.o.popNum(new this.THREE.Vector3(m.x, m.y + m.h + 0.55, m.z), mv.name, false);   // 頭上顯示招式名稱（提示玩家準備閃避）
    this.beginPhase(m, seq[0]);
    if (seq[0].act) this.play(m, seq[0].act, seq[0].speed * this.animK(m), 0.12);
  };
  P.nextPhase = function (m, alive) {
    var def = m.def, en = m.enraged && def.enrage ? def.enrage.cd || 1 : 1;
    if (m.seq[m.ph + 1] && alive) { m.ph++; m.t = 0; m.hitDone = false; var nx = m.seq[m.ph]; this.beginPhase(m, nx); if (nx.act) this.play(m, nx.act, nx.speed * this.animK(m), nx.fade); return; }   // 接下一段（例如落地後接抓擊）
    if (m.mv) m.mcd[m.mv.id] = (m.mv.cd || 6) * en;
    m.cd = (def.cd != null ? def.cd : 0.7) * en; m.state = alive ? "CHASE" : "RETURN"; m.mv = null; m.think = 0.6; this.pose(m);
    if (m.lane) m.lane.on = false;
    m.lift = 0; m.hopS = null; m.blinkS = null; if (m.bzone) m.bzone.on = false;
  };
  P.checkEnrage = function (m) {
    var en = m.def.enrage; if (!en || m.enraged || m.hp > m.def.hp * en.at) return;
    m.enraged = true;
    m.mats.forEach(function (mt) { if (mt.emissive && !mt.emissiveMap) mt.emissive.setRGB(0.55, 0.14, 0.02); });   // 身體泛出熔岩紅光
    var THREE = this.THREE, vfx = this.o.vfx;
    if (vfx) {
      vfx.burst({ pos: new THREE.Vector3(m.x, m.y + m.h * 0.5, m.z), count: vfx.low ? 14 : 28, speed: [1.5, 3.5], life: [0.4, 0.9], size: [0.12, 0.03], color: [0xffd27a, 0xff3a10], up: 1.5, drag: 1.6, alpha: 1 });
      if (vfx.shockwave) vfx.shockwave({ pos: new THREE.Vector3(m.x, m.y + 0.05, m.z), color: 0xff5a1a, r0: 0.3, r1: 3, dur: 0.6, opacity: 0.85 });
    }
    if (this.o.popNum) this.o.popNum(new THREE.Vector3(m.x, m.y + m.h + 0.55, m.z), "狂暴！", true);
    if (m.state !== "ATTACK") { m.state = "ROAR"; m.t = 0; this.play(m, "idle", 1.6, 0.15); }
  };
  P.strafe = function (m, C, dt, spd) {                        // 冷卻中繞著玩家橫移（方向不定時改變）
    if ((m.sdT -= dt) <= 0) { m.sdT = 1.2 + Math.random() * 1.2; m.sd = -m.sd; }
    var dx = m.x - C.pos.x, dz = m.z - C.pos.z, d = Math.hypot(dx, dz) || 1, want = Math.max(m.def.reach * 0.9, 1);
    var tx = C.pos.x + (dx / d) * want + (-dz / d) * m.sd * 1.2, tz = C.pos.z + (dz / d) * want + (dx / d) * m.sd * 1.2;
    this.play(m, "move", (m.def.moveScale || 1) * 0.9);
    this.stepTo(m, tx, tz, spd * 0.7, dt);
    this.faceTo(m, C.pos, 9, dt);
  };
  P.kite = function (m, C, dt, spd) {                          // 往後退（背對玩家的方向），臉朝玩家
    var dx = m.x - C.pos.x, dz = m.z - C.pos.z, d = Math.hypot(dx, dz) || 1;
    this.play(m, "move", (m.def.moveScale || 1) * 0.8);
    this.stepTo(m, m.x + dx / d * 2, m.z + dz / d * 2, spd * 0.8, dt);
    this.faceTo(m, C.pos, 9, dt);
  };
  /** 後跳：往玩家反方向跳開 dist 公尺（dur 秒，最高 h 公尺），落地後接下一段 */
  P.updateHop = function (m, ph, dt) {
    var H = ph.hop, C = this.o.player.controller;
    if (!m.hopS) {
      var dx = m.x - C.pos.x, dz = m.z - C.pos.z, d = Math.hypot(dx, dz) || 1;
      m.hopS = { sx: m.x, sz: m.z, ux: dx / d, uz: dz / d, go: 0 }; this.pose(m);
      if (this.o.vfx) this.o.vfx.burst({ pos: new this.THREE.Vector3(m.x, m.y + 0.1, m.z), count: 8, speed: [0.6, 1.6], life: [0.3, 0.6], size: [0.14, 0.04], color: H.dust || [0x7a6a5a, 0x3a2e28], up: 0.4, drag: 2, alpha: 0.6 });
    }
    var S = m.hopS, k = Math.min(1, m.t / H.dur), want = H.dist * (1 - (1 - k) * (1 - k)), step = want - S.go;
    if (step > 0) { var ox = m.x, oz = m.z; this.stepTo(m, m.x + S.ux * step * 20, m.z + S.uz * step * 20, step / Math.max(dt, 1e-4), dt); S.go += Math.hypot(m.x - ox, m.z - oz); if (Math.hypot(m.x - ox, m.z - oz) < step * 0.3) S.go = want; }
    m.lift = Math.sin(k * Math.PI) * (H.h || 0.7);
    this.faceTo(m, C.pos, 10, dt);
    if (k >= 1) { m.lift = 0; m.hopS = null; return true; }
    return false;
  };
  /** 瞬移到玩家背後：背後地面出現紫黑色圈（warn 秒），怪獸化成黑霧消失、在圈內現身，接下一段（抓擊） */
  P.updateBlink = function (m, ph, dt) {
    var B = ph.blink, C = this.o.player.controller, THREE = this.THREE, vfx = this.o.vfx;
    if (!m.blinkS) {
      var fx = Math.sin(C.yaw || 0), fz = Math.cos(C.yaw || 0), tx = C.pos.x - fx * B.behind, tz = C.pos.z - fz * B.behind;
      var hz = this.o.hazardFor && this.o.hazardFor(m.site); if (hz && hz(tx, tz)) { tx = C.pos.x + (m.x - C.pos.x) * 0.3; tz = C.pos.z + (m.z - C.pos.z) * 0.3; }
      m.blinkS = { tx: tx, tz: tz, gone: false };
      if (!m.bzone) m.bzone = this.makeZone(0x9a3cff);
      var z = m.bzone; z.on = true; z.fade = 1; z.x = tx; z.z = tz; z.r = 0.9; z.g.visible = true;
      this.pose(m);
    }
    var S = m.blinkS, z2 = m.bzone, u = Math.min(1, m.t / B.warn), gy = this.o.groundAt ? this.o.groundAt(S.tx, S.tz) : 0;
    z2.g.position.set(S.tx, gy + 0.035, S.tz); z2.g.scale.setScalar(z2.r); z2.fill.scale.setScalar(Math.max(0.02, u)); this.drapeZone(z2);
    z2.fill.material.opacity = 0.2 + 0.35 * u; z2.ring.material.opacity = 0.65 + 0.35 * Math.sin(m.t * 18); z2.base.material.opacity = 0.16;
    if (vfx && Math.random() < dt * 25) vfx.burst({ pos: new THREE.Vector3(m.x, m.y + m.h * Math.random(), m.z), count: 1, speed: [0.2, 0.7], life: [0.3, 0.6], size: [0.12, 0.03], color: [0x5a1a7a, 0x120818], up: 0.6, drag: 1.5, alpha: 0.8 });   // 黑霧
    m.fade = Math.max(m.fade, u * 0.9);                            // 漸漸消失
    if (u >= 1 && !S.gone) {
      S.gone = true; m.x = S.tx; m.z = S.tz; m.fade = 0; m.yaw = Math.atan2(C.pos.x - m.x, C.pos.z - m.z);
      if (vfx) vfx.burst({ pos: new THREE.Vector3(m.x, gy + m.h * 0.5, m.z), count: vfx.low ? 10 : 20, speed: [0.8, 2], life: [0.3, 0.6], size: [0.14, 0.03], color: [0x9a3cff, 0x1a0828], up: 0.5, drag: 2, alpha: 0.9 });
      z2.on = false; z2.g.visible = false;
      return true;
    }
    return false;
  };
  /** 衝撞：預警（地上出現衝刺路線、身體發紅抖動，方向在最後 0.2 秒鎖定）→ 沿直線高速衝刺，路線上碰到玩家就命中一次 */
  P.updateDash = function (m, ph, dt, alive) {
    var C = this.o.player.controller, D = ph.dash, THREE = this.THREE;
    if (!m.dashS) {
      m.dashS = { k: "warn", go: 0, hit: false };
      if (!m.lane) m.lane = this.makeLane();
      this.pose(m);
    }
    var S = m.dashS;
    if (S.k === "warn") {
      if (m.t < D.warn - 0.2) this.faceTo(m, C.pos, 6, dt);    // 預警前段追著玩家轉向，最後 0.2 秒鎖定（閃避時機）
      var L = m.lane; L.on = true; L.x = m.x; L.z = m.z; L.yaw = m.yaw; L.len = D.dist; L.w = D.width; L.k = Math.min(1, m.t / D.warn);
      m.x += (Math.random() - 0.5) * 0.03; m.z += (Math.random() - 0.5) * 0.03;   // 蓄力顫動
      if (m.t >= D.warn) { S.k = "dash"; S.dx = Math.sin(m.yaw); S.dz = Math.cos(m.yaw); this.play(m, "move", 2.6, 0.08); if (this.o.vfx) this.o.vfx.burst({ pos: new THREE.Vector3(m.x, m.y + 0.2, m.z), count: 10, speed: [1, 2.5], life: [0.3, 0.6], size: [0.14, 0.04], color: [0x7a6a5a, 0x3a2e28], up: 0.6, drag: 2, alpha: 0.7 }); }
      return false;
    }
    if (S.k === "dash") {
      var st = Math.min(D.speed * dt, D.dist - S.go), ox = m.x, oz = m.z;
      this.stepTo(m, m.x + S.dx * (st + 0.001) * 50, m.z + S.dz * (st + 0.001) * 50, D.speed, dt);
      var moved = Math.hypot(m.x - ox, m.z - oz); S.go += moved;
      if (this.o.vfx && Math.random() < dt * 30) this.o.vfx.burst({ pos: new THREE.Vector3(m.x, m.y + 0.15, m.z), count: 2, speed: [0.3, 1], life: [0.3, 0.6], size: [0.1, 0.02], color: [0xffb040, 0xff4010], up: 0.8, drag: 2, alpha: 1 });   // 腳下熔岩火花
      if (!S.hit && alive) {                                  // 路線上碰到玩家（身體前後 0.9 m、左右 width/2）
        var px = C.pos.x - m.x, pz = C.pos.z - m.z, along = px * S.dx + pz * S.dz, side = Math.abs(px * S.dz - pz * S.dx);
        if (along > -0.6 && along < 0.9 && side < D.width / 2 + 0.25) { S.hit = true; this.hurtPlayer(m, { dmg: ph.dmg }); }
      }
      if (S.go >= D.dist - 0.05 || moved < D.speed * dt * 0.2) { S.k = "end"; S.t1 = m.t; this.pose(m); if (m.lane) m.lane.on = false; }   // 衝完或撞到東西停下
      return false;
    }
    if (m.t - S.t1 >= (D.recover || 0.6)) { m.dashS = null; return true; }   // 衝完喘口氣（反擊時機）
    return false;
  };
  P.makeLane = function () {                                   // 衝刺路線（地上的長條預警）
    var THREE = this.THREE, g = new THREE.Group();
    var mk = function (op) { var mt = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.35, 0.08), transparent: true, opacity: op, depthWrite: false, depthTest: false, side: THREE.DoubleSide, fog: false, toneMapped: false }); var me = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 2, 16).rotateX(-Math.PI / 2), mt); me.renderOrder = 8; me.frustumCulled = false; g.add(me); return me; };   // 順著地形起伏＋不被地形蓋住
    var base = mk(0.18), fill = mk(0.4);
    g.visible = false; this.o.scene.add(g);
    return { g: g, base: base, fill: fill, on: false, fade: 0, k: 0, x: 0, z: 0, yaw: 0, len: 1, w: 1 };
  };
  P.updateLane = function (m, dt) {
    var L = m.lane; L.fade = L.on && m.state === "ATTACK" ? 1 : Math.max(0, L.fade - dt * 4);
    if (!(m.state === "ATTACK")) L.on = false;
    L.g.visible = L.fade > 0; if (!L.g.visible) return;
    L.g.position.set(L.x, m.y, L.z); L.g.rotation.y = L.yaw;
    L.base.scale.set(L.w, 1, L.len); L.base.position.set(0, 0, L.len / 2);
    L.fill.scale.set(L.w, 1, Math.max(0.02, L.len * L.k)); L.fill.position.set(0, 0, L.len * L.k / 2);   // 由近到遠填滿＝開始衝刺
    this.drape(L.base, 0.07); this.drape(L.fill, 0.08);
    L.base.material.opacity = 0.2 * L.fade; L.fill.material.opacity = (0.3 + 0.25 * Math.sin(this.clock * 20)) * L.fade;
  };
  /** 地裂火柱：砸地時在玩家腳下（和預測的移動方向）標出 n 個火圈，warn 秒後噴出火柱，圈內的玩家受傷一次 */
  P.erupt = function (m, ph) {
    var C = this.o.player.controller, E = ph.erupt, list = this.erupts || (this.erupts = []), id = (this._eid = (this._eid || 0) + 1);
    var vx = C.vel ? C.vel.x : 0, vz = C.vel ? C.vel.z : 0, col = E.color === "vein" ? m.def.vein || 0x9fe8ff : E.color != null ? E.color : 0xff4a08;
    var lx = C.pos.x - m.x, lz = C.pos.z - m.z, ll = Math.hypot(lx, lz) || 1;
    for (var i = 0; i < E.n; i++) {
      var x = C.pos.x, z = C.pos.z, dly = -i * 0.15;
      if (E.at === "self") { x = m.x; z = m.z; }                                        // 以自己為中心（樹之巨人踩地震波）
      else if (E.line) { var dd = 1.2 + i * E.line; x = m.x + lx / ll * dd; z = m.z + lz / ll * dd; dly = -i * 0.12; }   // 一路往玩家方向延伸（水晶突刺）
      else {
        if (i === 1) { x += vx * 0.8; z += vz * 0.8; }                                 // 預測玩家往哪裡走
        if (i >= 1) { var a = Math.random() * 6.283, rr = E.spread * (0.6 + Math.random() * 0.4); x += Math.cos(a) * rr; z += Math.sin(a) * rr; }
      }
      var zn = this.makeZone(col); zn.on = true; zn.x = x; zn.z = z; zn.r = E.r; zn.fade = 1; zn.g.visible = true;
      list.push({ m: m, id: id, x: x, z: z, r: E.r, t: dly, warn: E.warn, dmg: ph.dmg, z0: zn, fx: E.fx || "fire", col: col, jump: E.jump != null ? E.jump : 1.6 });
    }
  };
  P.updateErupts = function (dt) {
    var L = this.erupts; if (!L || !L.length) return;
    var THREE = this.THREE, C = this.o.player.controller, vfx = this.o.vfx, hitIds = this._ehit || (this._ehit = {});
    for (var i = L.length - 1; i >= 0; i--) {
      var e = L[i], zn = e.z0; e.t += dt;
      var y = (this.o.groundAt ? this.o.groundAt(e.x, e.z) : 0) + 0.035;
      zn.g.position.set(e.x, y, e.z); zn.g.scale.setScalar(e.r);
      if (e.t < e.warn) {
        var u = Math.max(0, e.t / e.warn); zn.fill.scale.setScalar(Math.max(0.02, u)); this.drapeZone(zn); zn.fill.material.opacity = 0.2 + 0.35 * u;
        zn.ring.material.opacity = 0.65 + 0.35 * Math.sin(e.t * 18); zn.base.material.opacity = 0.16;
        if (vfx && Math.random() < dt * 6) vfx.burst({ pos: new THREE.Vector3(e.x + (Math.random() - 0.5) * e.r, y + 0.05, e.z + (Math.random() - 0.5) * e.r), count: 1, speed: [0.2, 0.5], life: [0.3, 0.5], size: [0.08, 0.02], color: [0xffb040, 0xff4010], up: 1, drag: 2, alpha: 1 });
        continue;
      }
      if (!e.done) {                                          // 噴發
        e.done = true; e.t1 = e.t;
        if (vfx && e.fx === "quake") {                         // 震波：塵土往外推＋大震波圈
          var aq = new THREE.Vector3(e.x, y, e.z);
          vfx.burst({ pos: aq.clone().setY(y + 0.15), count: vfx.low ? 18 : 36, speed: [2, 4.5], life: [0.4, 0.9], size: [0.25, 0.5], color: [0x8a7a62, 0x4a3e30], up: 0.8, drag: 1.4, alpha: 0.55 });
          if (vfx.shockwave) vfx.shockwave({ pos: aq.clone().setY(y + 0.04), color: 0xc9a46a, r0: 0.4, r1: e.r * 1.15, dur: 0.45, opacity: 0.9 });
        } else if (vfx && e.fx === "crystal") {                // 水晶突刺：同色晶屑往上噴
          var ac = new THREE.Vector3(e.x, y, e.z);
          vfx.burst({ pos: ac.clone().setY(y + 0.2), count: vfx.low ? 12 : 24, speed: [2, 5], life: [0.3, 0.7], size: [0.14, 0.03], color: [0xffffff, e.col], up: 5, drag: 1.3, alpha: 1 });
          if (vfx.shockwave) vfx.shockwave({ pos: ac.clone().setY(y + 0.03), color: e.col, r0: 0.2, r1: e.r * 1.2, dur: 0.3, opacity: 0.9 });
        } else if (vfx) {
          var at = new THREE.Vector3(e.x, y, e.z);
          vfx.burst({ pos: at.clone().setY(y + 0.2), count: vfx.low ? 14 : 30, speed: [2.5, 6], life: [0.35, 0.8], size: [0.2, 0.04], color: [0xffe08a, 0xff3a0a], up: 6, drag: 1.2, alpha: 1 });
          vfx.burst({ pos: at.clone().setY(y + 0.1), count: 8, speed: [0.8, 2], life: [0.5, 0.9], size: [0.22, 0.4], color: [0x5a4a44, 0x2a201c], up: 1.2, drag: 1.5, alpha: 0.5 });
          if (vfx.shockwave) vfx.shockwave({ pos: at.clone().setY(y + 0.03), color: 0xff6a1a, r0: 0.2, r1: e.r * 1.25, dur: 0.35, opacity: 0.9 });
        }
        if (!this.dead && !hitIds[e.id] && Math.hypot(C.pos.x - e.x, C.pos.z - e.z) <= e.r + 0.15 && C.pos.y < (this.o.groundAt ? this.o.groundAt(C.pos.x, C.pos.z) : y) + e.jump) {   // 以玩家腳下的地面比較（坡地上中心點和玩家高度不同）   // 跳起來太高就躲得過（震波：跳起來 0.35 m 就躲得過）
          hitIds[e.id] = true; if (!e.m.down) this.hurtPlayer(e.m, { dmg: e.dmg });
        }
      }
      var f = Math.max(0, 1 - (e.t - e.t1) / 0.35);
      zn.ring.material.opacity = 0.9 * f; zn.fill.material.opacity = 0.5 * f; zn.base.material.opacity = 0.16 * f;
      if (f <= 0) { this.o.scene.remove(zn.g); zn.g.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); L.splice(i, 1); }
    }
  };

  /* ---------- 攻擊判定 ---------- */
  /** 每段攻擊開始：有 leap＋area 的段落鎖定落點（玩家目前位置，最遠 leap.max），顯示紅色範圍 */
  P.beginPhase = function (m, ph) {
    var C = this.o.player.controller;
    m.aim = null; if (ph.skill && this.gskill) this.gskill.begin(m, ph);
    if (ph.start) { var ac = m.act[ph.act]; this._startAt = { a: ac, t: ph.start * ac.getClip().duration }; }
    if (!ph.area) return;
    var dx = C.pos.x - m.x, dz = C.pos.z - m.z, d = Math.hypot(dx, dz), mx = ph.leap ? ph.leap.max : 0, k = d > mx ? mx / d : 1;
    var ax = m.x + dx * k, az = m.z + dz * k;
    if (this.o.pushOut) { var lp0 = { x: ax, z: az, from: { x: m.x, z: m.z } }; this.o.pushOut(lp0); ax = lp0.x; az = lp0.z; }   // 落點在屏障裡面（厚土庇護壁圈內）：改落在牆外
    m.aim = { x: ax, z: az, lx: ax, lz: az, sx: m.x, sz: m.z, r: ph.area };   // 跳向紅色範圍的中心
    if (!m.zone) m.zone = this.makeZone();
    m.zone.t = 0; m.zone.on = true; m.zone.x = m.aim.x; m.zone.z = m.aim.z; m.zone.r = ph.area;
  };
  /* ---------- 拳擊（水晶守護獸左拳、右拳）----------
   * 動作本身的拳頭在 1.9 m 高（打在比較矮的角色頭上），所以出拳時把上臂轉向玩家胸口：出拳前 0.18 漸強、打到的瞬間完全對準、之後 0.14 內放開。
   * 打中時在拳頭碰到的位置：白光閃一下＋同色晶屑與火花噴出＋面向鏡頭的衝擊圈。 */
  P.chest = function () { var C = this.o.player.controller; return new this.THREE.Vector3(C.pos.x, C.pos.y + (this.o.chestY || 0.72), C.pos.z); };
  P.punchAim = function (m, ph) {
    var hand = ph.bone, arm = hand && hand.parent && hand.parent.parent; if (!arm || !arm.parent) return;
    var u = (ph.start || 0) + m.t / (m.act[ph.act].getClip().duration / ph.speed), h = ph.hitAt;
    var w = u < h - 0.18 ? 0 : u < h ? (u - h + 0.18) / 0.18 : u < h + 0.06 ? 1 : Math.max(0, 1 - (u - h - 0.06) / 0.14);
    if (w <= 0 || m.down) return;
    w = w * w * (3 - 2 * w);
    var THREE = this.THREE, V = this._pa || (this._pa = { s: new THREE.Vector3(), f: new THREE.Vector3(), q: new THREE.Quaternion(), pq: new THREE.Quaternion(), wq: new THREE.Quaternion() });
    m.obj.updateMatrixWorld(true);
    if (m.spine === undefined) { m.spine = null; m.obj.traverse(function (o) { if (!m.spine && o.isBone && /Spine$/.test(o.name)) m.spine = o; }); }
    if (m.spine) {                                             // 上身往前彎：怪獸比玩家高很多，手臂才搆得到玩家胸口
      var ch0 = this.chest(); arm.getWorldPosition(V.s);
      var armLen = V.f.copy(hand.getWorldPosition(V.f)).distanceTo(V.s), need = V.s.distanceTo(ch0) - armLen * 0.92;
      if (need > 0) {
        var sp = m.spine, sw = new THREE.Vector3(); sp.getWorldPosition(sw);
        var ax = new THREE.Vector3(Math.cos(m.yaw), 0, -Math.sin(m.yaw));   // 怪獸右側方向（繞這個軸往前彎）
        var lean = Math.min(0.75, need / Math.max(0.5, V.s.distanceTo(sw)));
        V.q.setFromAxisAngle(ax, lean * w);
        sp.parent.getWorldQuaternion(V.pq); sp.getWorldQuaternion(V.wq);
        sp.quaternion.copy(V.q.multiply(V.wq).premultiply(V.pq.invert())); sp.updateMatrixWorld(true);
      }
    }
    arm.getWorldPosition(V.s); hand.getWorldPosition(V.f);
    var cur = V.f.sub(V.s).normalize(), want = this.chest().sub(V.s).normalize();
    V.q.setFromUnitVectors(cur, want);
    arm.parent.getWorldQuaternion(V.pq); arm.getWorldQuaternion(V.wq);
    var target = V.q.multiply(V.wq).premultiply(V.pq.invert());
    arm.quaternion.slerp(target, w); arm.updateMatrixWorld(true);
  };
  P.punchFx = function (m, ph) {
    var vfx = this.o.vfx; if (!vfx) return;
    var THREE = this.THREE, at = new THREE.Vector3(), ch = this.chest(), col = m.def.vein || 0xffffff;
    if (ph.bone) ph.bone.getWorldPosition(at); else at.copy(ch);
    if (at.distanceTo(ch) > 0.45) at.lerp(ch, 0.6);           // 拳頭和胸口之間：特效貼在玩家身上
    vfx.flash({ pos: at, color: 0xffffff, glow: col, r0: 0.12, r1: 0.6, dur: 0.22 });
    vfx.burst({ pos: at, count: vfx.low ? 10 : 18, speed: [1.6, 4], life: [0.15, 0.4], size: [0.07, 0.015], color: [0xffffff, 0xfff1c0], up: 0.4, drag: 2.5, alpha: 1 });
    vfx.burst({ pos: at, count: vfx.low ? 6 : 12, speed: [1, 2.6], life: [0.3, 0.6], size: [0.09, 0.03], color: [col, 0xffffff], up: 0.8, drag: 1.6, alpha: 1 });
    if (vfx.shockwave) vfx.shockwave({ pos: at, color: col, r0: 0.1, r1: 0.9, dur: 0.3, opacity: 0.9, flat: false, faceCam: true });
  };
  /** 玩家是否在這一段的攻擊範圍內：area＝落點圓形範圍；range＋arc＝怪獸前方扇形 */
  P.inHit = function (m, ph) {
    var C = this.o.player.controller;
    if (Math.abs(C.pos.y - m.y) > 1.2) return false;
    if (ph.area) return !!m.aim && Math.hypot(C.pos.x - m.aim.x, C.pos.z - m.aim.z) <= ph.area;
    var dx = C.pos.x - m.x, dz = C.pos.z - m.z, d = Math.hypot(dx, dz), R = ph.range || m.def.reach + 0.45;
    if (d > R) return false;
    if (d < 0.3) return true;                                 // 貼身
    var ang = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - m.yaw), Math.cos(Math.atan2(dx, dz) - m.yaw)));
    return ang <= (ph.arc || 70) * Math.PI / 180;              // arc：左右各幾度
  };
  /** 紅色範圍：外圈＋由內往外填滿（填滿＝落地） */
  P.makeZone = function (hex) {
    var THREE = this.THREE, g = new THREE.Group();
    var mk = function (geo, op) { var mt = new THREE.MeshBasicMaterial({ color: hex != null ? new THREE.Color(hex) : new THREE.Color(1, 0.12, 0.1), transparent: true, opacity: op, depthWrite: false, depthTest: false, side: THREE.DoubleSide, fog: false, toneMapped: false }); var me = new THREE.Mesh(geo.rotateX(-Math.PI / 2), mt); me.renderOrder = 8; me.frustumCulled = false; g.add(me); return me; };   // 順著地形起伏（drape）＋不做深度測試：不會被土丘、草叢蓋住
    var ring = mk(new THREE.RingGeometry(0.93, 1, 48, 1), 0.95), base = mk(new THREE.RingGeometry(0, 1, 48, 4), 0.16), fill = mk(new THREE.RingGeometry(0, 1, 48, 4), 0.35);
    g.visible = false; this.o.scene.add(g);
    return { g: g, ring: ring, base: base, fill: fill, t: 0, on: false, fade: 0 };
  };
  P.updateZone = function (m, dt) {
    var z = m.zone, ph = m.state === "ATTACK" && m.seq[m.ph];
    if (z.on && (!ph || !ph.area)) z.on = false;              // 這一段結束、怪獸死亡或中斷
    if (z.on) {
      var dur = m.act[ph.act].getClip().duration / (ph.speed * this.animK(m)), u = Math.min(1, m.t / (dur * ph.hitAt));
      z.fade = 1; z.fill.scale.setScalar(Math.max(0.02, u)); z.fill.material.opacity = 0.2 + 0.3 * u;
      z.ring.material.opacity = 0.65 + 0.35 * Math.sin(m.t * 18) * (1 - u);
    } else z.fade = Math.max(0, z.fade - dt * 4);
    z.g.visible = z.fade > 0;
    if (!z.g.visible) return;
    var y = (this.o.groundAt ? this.o.groundAt(z.x, z.z) : 0) + 0.035;
    z.g.position.set(z.x, y, z.z); z.g.scale.setScalar(z.r); this.drapeZone(z);
    z.base.material.opacity = 0.16 * z.fade; if (!z.on) { z.ring.material.opacity = 0.9 * z.fade; z.fill.material.opacity = 0.5 * z.fade; }
  };
  /** 地面預警圖形順著地形起伏：每個頂點取自己位置的地面高度（加一點高度），網格事先轉成水平面（geometry.rotateX），只繞 y 軸旋轉 */
  P.drape = function (mesh, lift) {
    var at = this.o.groundAt; if (!at || !mesh.parent) return;
    var P2 = mesh.geometry.attributes.position, U = mesh.userData.u, v = this._dv || (this._dv = new this.THREE.Vector3()), i;
    if (!U) { U = mesh.userData.u = new Float32Array(P2.count * 2); for (i = 0; i < P2.count; i++) { U[i * 2] = P2.getX(i); U[i * 2 + 1] = P2.getZ(i); } }
    mesh.updateWorldMatrix(true, false);                       // 連同上層一起更新（群組剛移動過）
    var sy = new this.THREE.Vector3().setFromMatrixScale(mesh.matrixWorld).y || 1;
    for (i = 0; i < P2.count; i++) {
      v.set(U[i * 2], 0, U[i * 2 + 1]).applyMatrix4(mesh.matrixWorld);
      P2.setY(i, (at(v.x, v.z) + lift - v.y) / sy);
    }
    P2.needsUpdate = true;
  };
  P.drapeZone = function (z) { this.drape(z.base, 0.05); this.drape(z.fill, 0.06); this.drape(z.ring, 0.07); };
  /** 落地衝擊：紅色震波＋塵土 */
  P.impact = function (m) {
    var THREE = this.THREE, v = this.o.vfx, a = m.aim; if (!v) return;
    var y = (this.o.groundAt ? this.o.groundAt(a.x, a.z) : 0) + 0.05;
    v.shockwave({ pos: new THREE.Vector3(a.x, y, a.z), color: 0xff3326, r0: 0.2, r1: a.r * 1.15, dur: 0.4, opacity: 0.9 });
    v.burst({ pos: new THREE.Vector3(a.x, y + 0.05, a.z), count: 18, speed: [0.6, 1.8], life: [0.4, 0.8], size: [0.18, 0.32], color: [0x9a7a68, 0x5a4a44], up: 0.6, drag: 2, alpha: 0.55 });
  };

  /* ---------- 爪痕特效 ---------- */
  var TRAIL_N = 16;                                          // 軌跡最多 16 個點（約 0.25 秒）
  P.makeClaw = function () {
    var THREE = this.THREE, n = TRAIL_N * 3 * 2, geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    var idx = [];
    for (var k = 0; k < 3; k++) for (var i = 0; i < TRAIL_N - 1; i++) { var a = (k * TRAIL_N + i) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    var mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    var mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 5; this.o.scene.add(mesh);
    return { mesh: mesh, pts: [], fade: 0 };
  };
  /** 每幀：on＝揮爪中（記錄手的位置），否則淡出 */
  P.clawTrail = function (m, ph, on) {
    var c = m.claw, THREE = this.THREE;
    if (on && ph && ph.bone) {
      var v = new THREE.Vector3(); ph.bone.getWorldPosition(v);
      c.pts.push(v); if (c.pts.length > TRAIL_N) c.pts.shift(); c.fade = 1;
    } else if (c.fade > 0) { c.fade = Math.max(0, c.fade - this._dt * 4); if (c.fade <= 0) c.pts.length = 0; }
    var n = c.pts.length; c.mesh.visible = n > 1 && c.fade > 0; if (!c.mesh.visible) return;
    var pos = c.mesh.geometry.attributes.position.array, col = c.mesh.geometry.attributes.color.array, up = new THREE.Vector3(), dir = new THREE.Vector3(), side = new THREE.Vector3();
    for (var k = 0; k < 3; k++) {                            // 三道爪痕：上下錯開、中間那道最長
      for (var i = 0; i < TRAIL_N; i++) {
        var j = Math.min(n - 1, Math.max(0, i - (TRAIL_N - n))), p = c.pts[j], q = c.pts[Math.max(0, j - 1)], q2 = c.pts[Math.min(n - 1, j + 1)];
        dir.subVectors(q2, q); if (dir.lengthSq() < 1e-6) dir.set(1, 0, 0); dir.normalize();
        side.set(0, 1, 0).sub(dir.clone().multiplyScalar(dir.y)).normalize();   // 垂直於揮動方向的「上」
        var age = (n - 1 - j) / Math.max(1, n - 1), tail = k === 1 ? 1 : 0.75, live = Math.max(0, 1 - age / tail);
        var w = 0.03 * live * (0.4 + 0.6 * Math.sin(Math.min(1, live) * Math.PI * 0.9 + 0.2)), off = (k - 1) * 0.085;
        var b = ((k * TRAIL_N + i) * 2) * 3;
        up.copy(side).multiplyScalar(off + w); pos[b] = p.x + up.x; pos[b + 1] = p.y + up.y; pos[b + 2] = p.z + up.z;
        up.copy(side).multiplyScalar(off - w); pos[b + 3] = p.x + up.x; pos[b + 4] = p.y + up.y; pos[b + 5] = p.z + up.z;
        var br = live * c.fade;                               // 前端白熱、尾端暗紅
        col[b] = col[b + 3] = Math.min(1, 1.2 * br); col[b + 1] = col[b + 4] = 0.35 * br * br; col[b + 2] = col[b + 5] = 0.3 * br * br;
      }
    }
    c.mesh.geometry.attributes.position.needsUpdate = true; c.mesh.geometry.attributes.color.needsUpdate = true;
    c.mesh.geometry.computeBoundingSphere();
  };
  /** 打中時：玩家身上出現三道斜向抓傷（面向鏡頭、由上往下劃開後淡出）＋血紅火花 */
  P.clawMark = function () {
    var THREE = this.THREE, C = this.o.player.controller, g = new THREE.Group(), mats = [];
    if (!this._markGeo) { this._markGeo = new THREE.PlaneGeometry(0.045, 0.46); this._markGeo.translate(0, -0.23, 0); }
    for (var k = 0; k < 3; k++) {
      var mt = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.22, 0.25), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
      var s = new THREE.Mesh(this._markGeo, mt); s.position.set((k - 1) * 0.11, 0.23 - Math.abs(k - 1) * 0.04, 0); s.renderOrder = 9; g.add(s); mats.push(mt);
    }
    g.rotation.z = -0.55;
    var pv = new THREE.Group(); pv.add(g); pv.position.set(C.pos.x, C.pos.y + 0.62, C.pos.z); this.o.scene.add(pv);
    (this.marks = this.marks || []).push({ obj: pv, slash: g, mats: mats, t: 0 });
    if (this.o.vfx) this.o.vfx.burst({ pos: new THREE.Vector3(C.pos.x, C.pos.y + 0.62, C.pos.z), count: 16, speed: [1, 2.6], life: [0.25, 0.5], size: [0.09, 0.02], color: [0xff3344, 0x7a0010], up: 0.5, drag: 2, alpha: 0.9 });
  };
  P.updateMarks = function (dt) {
    this._dt = dt;
    var cam = this.o.camera, list = this.marks; if (!list || !list.length) return;
    for (var i = list.length - 1; i >= 0; i--) {
      var k = list[i]; k.t += dt;
      if (cam) k.obj.quaternion.copy(cam.quaternion);
      var grow = Math.min(1, k.t / 0.09);                     // 0.09 秒劃開
      k.slash.children.forEach(function (s, j) { s.scale.y = Math.max(0.01, Math.min(1, grow * 1.25 - j * 0.12)); });
      var a = k.t < 0.15 ? 1 : Math.max(0, 1 - (k.t - 0.15) / 0.4);
      k.mats.forEach(function (mt) { mt.opacity = a; mt.color.setRGB(1, 0.22 + 0.6 * Math.max(0, 1 - k.t / 0.12), 0.25 + 0.6 * Math.max(0, 1 - k.t / 0.12)); });
      if (k.t > 0.6) { this.o.scene.remove(k.obj); k.mats.forEach(function (mt) { mt.dispose(); }); list.splice(i, 1); }
    }
  };

  /* ---------- 吸取能量特效（能量吸血鬼，fx: "drain"）----------
   * 只是特效：怪獸不回血（使用者規則：受的傷不回補）。
   * 揮爪時手上聚集暗紅能量；抓中時玩家胸口浮出青白色能量光，一顆顆沿弧線被吸進能量吸血鬼的頭部（口中），途中由青白轉成血紅，吸到時怪獸身上紅光一閃。 */
  P.drainHand = function (m, ph, dt) {
    var vfx = this.o.vfx; if (!vfx || Math.random() > dt * 30) return;
    var p = new this.THREE.Vector3(); ph.bone.getWorldPosition(p);
    vfx.converge({ to: p, count: 2, radius: 0.35, life: [0.2, 0.35], size: [0.07, 0.02], color: [0xff3355, 0x5a0a2a], alpha: 0.9 });
  };
  P.headPos = function (m) {
    if (m.headB === undefined) { m.headB = null; m.obj.traverse(function (o) { if (!m.headB && o.isBone && /Head$/.test(o.name)) m.headB = o; }); }
    var p = new this.THREE.Vector3();
    if (m.headB) { m.headB.getWorldPosition(p); p.y -= 0.06; } else p.set(m.x, m.y + m.h * 0.88, m.z);
    return p;
  };
  P.drainFx = function (m) {
    var THREE = this.THREE, vfx = this.o.vfx, ch = this.chest(); if (!vfx) return;
    vfx.burst({ pos: ch, count: vfx.low ? 8 : 16, speed: [0.6, 1.8], life: [0.25, 0.5], size: [0.08, 0.02], color: [0xd8fbff, 0x5fe6ff], up: 0.3, drag: 2.5, alpha: 1 });
    if (vfx.shockwave) vfx.shockwave({ pos: ch, color: 0x7ff3ff, r0: 0.8, r1: 0.08, dur: 0.45, opacity: 0.8, flat: false, faceCam: true });   // 往內縮的光圈：能量被抽走
    var n = vfx.low ? 6 : 10, list = [];
    for (var i = 0; i < n; i++) {
      var a = Math.random() * 6.283;
      list.push({ t: -i * 0.07, dur: 0.5 + Math.random() * 0.15, o: null,
        p0: ch.clone().add(new THREE.Vector3(Math.cos(a) * 0.12, (Math.random() - 0.5) * 0.18, Math.sin(a) * 0.12)),
        bend: new THREE.Vector3((Math.random() - 0.5) * 0.9, 0.35 + Math.random() * 0.45, (Math.random() - 0.5) * 0.9) });
    }
    (this.drains = this.drains || []).push({ m: m, list: list });
  };
  P.updateDrains = function (dt) {
    var THREE = this.THREE, vfx = this.o.vfx, ds = this.drains; if (!ds || !ds.length || !vfx) return;
    var cA = new THREE.Color(0xbff8ff), cB = new THREE.Color(0xff2a4a);
    for (var i = ds.length - 1; i >= 0; i--) {
      var d = ds[i], m = d.m, head = this.headPos(m), left = 0;
      d.list.forEach(function (b) {
        if (b.done) return; left++;
        b.t += dt; if (b.t < 0) return;
        if (!b.o) b.o = vfx.orb({ color: 0xffffff, glow: 0x5fe6ff, optional: true });
        var k = Math.min(1, b.t / b.dur), e = k * k * (3 - 2 * k);
        var mid = b.p0.clone().lerp(head, 0.5).add(b.bend);       // 二次貝茲曲線：從胸口繞一個弧線吸進頭部
        var p = b.p0.clone().multiplyScalar((1 - e) * (1 - e)).addScaledVector(mid, 2 * (1 - e) * e).addScaledVector(head, e * e);
        if (b.o) b.o.set(p, 0.05 + 0.03 * Math.sin(k * Math.PI), 1 - k * 0.3);
        if (Math.random() < dt * 45) vfx.burst({ pos: p, count: 1, speed: [0, 0.15], life: [0.2, 0.35], size: [0.06, 0.01], color: ["#" + cA.clone().lerp(cB, k).getHexString(), 0xff2a4a], up: 0, drag: 3, alpha: 0.9 });
        if (k >= 1) {
          b.done = true; if (b.o) b.o.release();
          vfx.burst({ pos: head, count: 4, speed: [0.3, 0.9], life: [0.2, 0.4], size: [0.08, 0.02], color: [0xff4466, 0x7a0010], up: 0.2, drag: 3, alpha: 1 });
          m.flash = Math.max(m.flash, 0.35);                    // 吸到能量：紅光一閃（不回血）
        }
      });
      if (!left) ds.splice(i, 1);
    }
  };

  /* ---------- 投擲石頭（地晶怪） ---------- */
  P.makeRock = function () {
    var THREE = this.THREE, g = new THREE.Group();
    if (!this._rockGeo) {
      this._rockGeo = new THREE.IcosahedronGeometry(0.2, 0);
      this._rockMat = new THREE.MeshStandardMaterial({ color: 0x7a6250, roughness: 0.95, flatShading: true });
      this._gemGeo = new THREE.OctahedronGeometry(0.09, 0);
      this._gemMat = new THREE.MeshStandardMaterial({ color: 0xffb347, emissive: 0xd07a10, emissiveIntensity: 0.9, roughness: 0.3, flatShading: true });
    }
    var a = new THREE.Mesh(this._rockGeo, this._rockMat); a.scale.set(1, 0.85, 1.1); a.castShadow = true; g.add(a);
    var b = new THREE.Mesh(this._gemGeo, this._gemMat); b.position.set(0.07, 0.08, 0.02); b.rotation.set(0.4, 0.3, 0.2); g.add(b);   // 嵌在石頭上的地晶
    var c = new THREE.Mesh(this._gemGeo, this._gemMat); c.scale.setScalar(0.7); c.position.set(-0.08, 0.02, -0.06); g.add(c);
    return g;
  };
  P.holdRock = function (m, ph, on) {
    var hr = m.handRock; hr.visible = on && !!ph.bone; if (!hr.visible) return;
    ph.bone.getWorldPosition(hr.position); hr.rotation.y += 0.05;
  };
  /** 出手：從右手丟向玩家胸口（拋物線，最遠 throw.max 公尺） */
  P.throwRock = function (m, ph) {
    var THREE = this.THREE, C = this.o.player.controller, t = ph.throw, p0 = new THREE.Vector3();
    if (ph.bone) ph.bone.getWorldPosition(p0); else p0.set(m.x, m.y + m.h * 0.8, m.z);
    if (m.handRock) m.handRock.visible = false;
    var tgt = new THREE.Vector3(C.pos.x, C.pos.y + 0.55, C.pos.z), dir = tgt.clone().sub(p0), dist = dir.length();
    if (dist < 0.01) return;
    var T = Math.min(dist, t.max) / t.speed, G = 9.8;
    var v = dir.multiplyScalar(1 / dist * t.speed); v.y += G * T / 2;       // 補償重力：剛好飛到玩家胸口
    var n = t.spread || 1, ang = (t.angle || 18) * Math.PI / 180, self = this;
    for (var i = 0; i < n; i++) {                              // spread：一次丟 n 顆，左右散開 angle 度（地晶怪三連散射）
      var a = n > 1 ? (i - (n - 1) / 2) * ang : 0, c = Math.cos(a), s2 = Math.sin(a), vv = v.clone();
      vv.x = v.x * c + v.z * s2; vv.z = -v.x * s2 + v.z * c;
      var mesh = self.makeRock(); mesh.position.copy(p0); if (t.size) mesh.scale.setScalar(t.size); self.o.scene.add(mesh);
      (self.rocks = self.rocks || []).push({ m: m, mesh: mesh, v: vv, g: G, flown: 0, max: t.max, dmg: ph.dmg, stun: ph.stun, r: 0.5 * (t.size || 1), spin: new THREE.Vector3(Math.random() * 9, Math.random() * 9, 0) });
    }
  };
  P.updateRocks = function (dt0) {
    var SZ = NS.SlowZones && NS.SlowZones.any() ? NS.SlowZones : null;
    var list = this.rocks; if (!list || !list.length) return;
    var C = this.o.player.controller, THREE = this.THREE;
    for (var i = list.length - 1; i >= 0; i--) {
      var k = list[i], p = k.mesh.position; var dt = SZ ? dt0 * SZ.at(p.x, p.y, p.z) : dt0, step = k.v.length() * dt;      // 飛進止水領域的石頭也變慢
      k.v.y -= k.g * dt; p.addScaledVector(k.v, dt); k.flown += step;
      k.mesh.rotation.x += k.spin.x * dt; k.mesh.rotation.y += k.spin.y * dt;
      var hit = !this.dead && Math.hypot(p.x - C.pos.x, p.z - C.pos.z) < (k.r || 0.5) && p.y > C.pos.y - 0.1 && p.y < C.pos.y + 1.2;
      var gy = this.o.groundAt ? this.o.groundAt(p.x, p.z) : 0;
      if (hit) this.hurtPlayer(k.m, { stun: k.stun != null ? k.stun : k.m.def.stun, dmg: k.dmg });
      if (hit || p.y <= gy + 0.08 || k.flown >= k.max + 2) {   // 打中玩家、落地或飛太遠 → 碎裂
        if (this.o.vfx) {
          var at = new THREE.Vector3(p.x, Math.max(p.y, gy + 0.08), p.z);
          this.o.vfx.burst({ pos: at, count: 14, speed: [0.8, 2.4], life: [0.3, 0.7], size: [0.08, 0.02], color: [0x8a6f5a, 0x4e3e33], up: 0.8, drag: 1.5, alpha: 0.9 });
          this.o.vfx.burst({ pos: at, count: 6, speed: [1, 2.6], life: [0.3, 0.6], size: [0.06, 0.02], color: [0xffc15a, 0xd07a10], up: 1, drag: 1.5, alpha: 1 });
        }
        this.o.scene.remove(k.mesh); list.splice(i, 1);
      }
    }
  };
  /** 暈眩：頭上三顆星星繞圈 */
  P.stunFx = function (sec) {
    var THREE = this.THREE;
    if (!this.dizzy) {
      var g = new THREE.Group(), geo = new THREE.OctahedronGeometry(0.06, 0), mt = new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, depthWrite: false, fog: false });
      for (var i = 0; i < 3; i++) { var s = new THREE.Mesh(geo, mt); s.scale.set(1, 1, 0.4); g.add(s); }
      g.visible = false; this.o.scene.add(g); this.dizzy = { g: g, mt: mt, t: 0, dur: 0 };
    }
    this.dizzy.t = 0; this.dizzy.dur = sec; this.dizzy.g.visible = true;
  };
  P.updateDizzy = function (dt) {
    var z = this.dizzy; if (!z || !z.g.visible) return;
    z.t += dt; var C = this.o.player.controller;
    if (z.t >= z.dur || this.dead) { z.g.visible = false; return; }
    z.g.position.set(C.pos.x, C.pos.y + 1.12, C.pos.z);
    z.g.children.forEach(function (s, i) { var a = z.t * 9 + i * Math.PI * 2 / 3; s.position.set(Math.cos(a) * 0.26, Math.sin(z.t * 14 + i) * 0.03, Math.sin(a) * 0.26); s.rotation.y = a; });
    z.mt.opacity = Math.min(1, (z.dur - z.t) / 0.15);
  };

  P.targets = function () { var s = this.site; return this.list.filter(function (m) { return m.ready && !m.hidden && m.site === s; }); };   // 技能可以攻擊的（隱形中的不算）
  P.sensed = function () { var s = this.site; return this.list.filter(function (m) { return m.ready && m.site === s; }); };   // 靈泉聲納、厚土庇護壁「附近有怪獸」：包含隱形中的
  P.status = function () { return this.list.map(function (m) { return m.name + " " + m.state + " " + m.hp + "/" + m.def.hp; }).join("  ") + "  玩家 " + this.hp; };

  MonsterSystem.DEFS = DEFS;
  NS.MonsterSystem = MonsterSystem;
})(window);
