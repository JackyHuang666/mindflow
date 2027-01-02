/*!
 * 3D 學院：造型角色（地元素導師…）的道具、表情與右手 6 顆技能鈕
 *   world.js 載入角色後呼叫 WS.attach(rig, model)；換角色時呼叫 WS.refresh(model)
 *   技能＝動作庫「技能姿態」的 Mixamo 招式（character/anims/library.js），只有拿道具的造型才有
 *   ✨ 技能 選單：6 格各選一招，記在這台裝置（和練習場共用同一份設定）
 */
(function (w) {
  "use strict";
  var NS = w.MFChar;
  // 右手技能鈕（位置編號、空白格、電腦鍵盤設定）和練習場共用同一份程式與設定：character/js/SkillSlots.js
  function init(o) {
    var THREE = o.THREE, player = o.player, input = o.input, toast = o.toast, BASE = o.base;
    var LIST = NS.slotSkills();                              // 技能姿態＋月・情緒的八種情緒
    var cur = null, src = {}, loadClip = null;
    function mons() { return o.mons ? o.mons() : null; }
    // 技能 1「能量球」（和練習場相同的 CharacterSkillSystem＋VFXManager；火元素導師＝火球，其他元素＝法杖水晶色的能量球）
    var vfx = NS.VFXManager && o.scene ? new NS.VFXManager({ THREE: THREE, scene: o.scene, low: !!o.low }) : null;
    var sks = NS.CharacterSkillSystem && vfx && w.MFCHAR_SKILLS ? new NS.CharacterSkillSystem({
      THREE: THREE, scene: o.scene, player: player, input: input, vfx: vfx, config: w.MFCHAR_SKILLS, skills: "ready",   // 技能設定檔裡所有已完成的技能（和技能樹、練習場同步）
      terrainBase: o.groundAt ? function (x, z) { return o.groundAt(x, z); } : null, terrainNoDig: true, terrainLifetime: 120,   // 大地藍圖：疊在學院原本的地面上；原本的地面不能往下挖；改變的地形 2 分鐘後自動恢復（多人共用的地圖不會被改壞）
      onAvail: function () { placeAll(); },
      loadClip: loadClip = function (id) {
        var e = (w.MFCHAR_ANIMS || []).filter(function (x) { return x.id === id && x.file; })[0], rig = player.rig;
        if (!e || !rig) return Promise.reject(new Error("動作庫沒有 " + id));
        if (!src[e.id]) src[e.id] = NS.MixamoClip.load(THREE, BASE + e.file);
        return src[e.id].then(function (s) {
          rig.__mfAnims = rig.__mfAnims || {};
          if (!rig.__mfAnims[e.id]) rig.__mfAnims[e.id] = NS.MixamoClip.bake(rig, s, { name: "mx_" + e.id, speed: e.speed, headFix: e.headFix, limit: e.limit, mirror: e.mirror, cast: e.cast });
          var nm = "mx_" + e.id; player.lib.clips[nm] = rig.__mfAnims[e.id].clip; return { name: nm, duration: rig.__mfAnims[e.id].clip.duration };
        });
      },
      enabled: function () { return !!(cur && cur.props && !cur.basic) && NS.SkillBook.isMain(); }, camYaw: o.camYaw, topView: o.topView, slot: 9, camera: o.camera, dom: o.dom,
      blinkNoGap: true, blinkBlock: o.blinkBlock, blinkLand: o.blinkLand, solidAt: o.solidAt,               // 瞬移：不能穿過欄杆、越過浮島邊緣；坐著時不能用
      drape: true, levels: true,                                             // 能量球、範圍魔法 Lv.1～5：等級和練習場共用同一份（character/skills/skillLevels.js 的 storageKey）
      truths: o.truths || null,                                              // 真理光束可以照的機關
      totems: o.totems || null, skyBlock: o.skyBlock || null, faceCam: o.faceCam || null,      // 天穹聖眼：可以傳送的圖騰、不能施放的地方
      bridgeCollide: o.bridgeCollide || null,                                // 創世光橋：走在光磚上時只被建築擋住
      liftObjects: o.liftStones || null, liftGround: o.liftGround || null, liftOk: o.liftOk || null,      // 巨岩搬運：岸邊、草地上的石頭（world-boulders.js）
      washables: o.washables || null,                                        // 柔水化勁的水掌可以影響的機關（world-water-trial.js）
      onArea: function (p, R) { var M = mons(); if (M) M.missHidden(p, R); }, shove: function (m, ux, uz, d, q) { var M = mons(); return M ? M.shove(m, ux, uz, d, q) : false; },      // 3D 學院的怪獸（world-combat.js）
      payHp: function (k) { var M = mons(); return M ? M.payHp(k) : 0; }, cleanse: function () { var M = mons(); if (M) M.cleanse(); }, downed: function () { var M = mons(); return !!(M && M.dead); },
      heal: function (mb, frac) { var M = mons(); if (mb.id !== "me" || !M || M.dead) return; var a = Math.min(M.hpMax - M.hp, Math.round(M.hpMax * frac)); if (a > 0) { M.hp += a; M.drawHp(); } },
      monsters: function () { var M = mons(); return M ? M.sensed() : []; }, targets: function () { var M = mons(); return M ? M.targets() : []; }, obstacles: [], bounds: 1e6
    }) : null;
    var SS = NS.SkillSlots({ input: input, list: LIST, toast: toast, fixed: sks ? NS.CharacterSkillSystem.fixedKeys(w.MFCHAR_SKILLS) : {} }), N = SS.N, entry = SS.entry;
    function placeAll() { if (sks) sks.placeSlots(SS); }        // 有位置編號的技能（能量球 1、範圍魔法 3、元素導師特殊技能 4～8）
    if (sks) { sks.refresh(); placeAll(); }
    SS.onChange(function () { if (!pop.hidden) render(); });

    // HUD：✨ 技能 按鈕＋選單
    var hud = w.document.querySelector(".whud"), btn = w.document.createElement("button");
    btn.className = "wbtn"; btn.id = "wSkill"; btn.setAttribute("data-mfc-pass", ""); btn.setAttribute("data-close", ""); btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.6 5.8 6.2.7-4.6 4.2 1.3 6.2-5.500-3.200-5.500 3.200 1.300-6.200L3.200 9.500l6.200-.7z"/></svg><span>技能設定</span>'; btn.hidden = true;
    var ref = w.document.getElementById("wSkillSlot") || w.document.getElementById("wTime"); if (ref && ref.parentNode) ref.parentNode.insertBefore(btn, ref); else if (hud) hud.appendChild(btn);   // 放進右上「⚙️ 設定」選單
    var pop = w.document.createElement("div"); pop.className = "wskpop"; pop.setAttribute("data-mfc-pass", ""); pop.setAttribute("data-mfc-scroll", ""); pop.hidden = true;
    w.document.body.appendChild(pop);
    var css = w.document.createElement("style");
    css.textContent = ".wskpop{position:fixed;z-index:60;right:calc(12px + env(safe-area-inset-right));top:calc(60px + env(safe-area-inset-top));background:rgba(20,32,36,.88);color:#fff;border-radius:16px;padding:12px 14px;font:13px/1.4 inherit;font-family:inherit;max-width:min(330px,calc(100vw - 24px));box-shadow:0 10px 30px rgba(0,0,0,.3);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}" +
      ".wskpop b{display:block;margin-bottom:6px}.wskpop label{display:flex;align-items:center;gap:8px;margin:7px 0}.wskpop label span{min-width:20px;font-weight:700;text-align:center}.wskpop select{flex:1;font:inherit;font-family:inherit;padding:6px 8px;border-radius:10px;border:0;color:#1d2a33;background:#fff}.wskpop small{opacity:.75}";
    w.document.head.appendChild(css);
    btn.onclick = function () {
      if (!input.touchUI && SS.keyboard) { SS.keyboard.open(); return; }   // 電腦版：鍵盤視窗
      if (pop.hidden) render(); pop.hidden = !pop.hidden;
    };
    w.document.addEventListener("pointerdown", function (e) { if (!pop.hidden && !e.target.closest(".wskpop") && e.target !== btn) pop.hidden = true; }, true);   // 點其他地方收起
    function render() { pop.innerHTML = "<b>技能設定</b>" + SS.panelHTML(!!sks); }
    SS.bindPanel(pop);
    function on() { return !!(cur && (cur.props && !cur.basic || NS.SkillBook.get() <= 2 && cur.face)); }   // 日・生活、月・情緒：有表情貼片的造型都能用（含背包客）
    function refresh(m) {
      cur = m || null; if (cur) NS.SkillBook.setChar(cur);        // 地水火風光技能書跟著造型的元素
      var v = on();
      btn.hidden = !v; if (!v) pop.hidden = true;
      SS.refresh(v, !!(cur && cur.face));
      if (sks) { sks.refresh(); placeAll(); }                  // 技能鈕跟著造型（元素）顯示／隱藏
    }
    NS.SkillBook.on(function () { refresh(cur); });   // 換技能書：特殊技能只在元素書顯示，技能欄換成那本書的內容
    // 播放技能動作，回傳 Promise<動作秒數>（手感：緩衝、冷卻、瞄準、提示由 SkillCaster 處理）
    var playN = 0;
    // 生活技能「釣魚」：要在池塘、溪流邊
    var fishing = NS.Fishing ? new NS.Fishing({ THREE: THREE, scene: o.scene, player: player, base: BASE, toast: toast, waterAt: o.waterAt, placeAt: o.placeAt, night: o.night, rim: true, cam: o.cam, loadClip: function (id) { return bakeClip(id); }, keyText: function () { return input.touchUI ? "釣魚鈕" : "Q"; } }) : null;
    function bakeClip(id) {
      var e = (w.MFCHAR_ANIMS || []).filter(function (x) { return x.id === id && x.file; })[0], rig = player.rig; if (!src[id]) src[id] = NS.MixamoClip.load(THREE, BASE + e.file);
      return src[id].then(function (s) { rig.__mfAnims = rig.__mfAnims || {}; if (!rig.__mfAnims[id]) rig.__mfAnims[id] = NS.MixamoClip.bake(rig, s, { name: "mx_" + id, speed: e.speed, headFix: e.headFix, limit: e.limit, mirror: e.mirror, cast: e.cast }); return rig.__mfAnims[id].clip; });
    }
    function play(e) {
      var rig = player.rig; if (!rig) return Promise.reject(null);
      if (e.act === "fishing") { var why = o.blinkBlock && o.blinkBlock(); if (why) { toast("先站起來再釣魚"); return Promise.resolve(0.2); } return fishing ? fishing.use() : Promise.reject(null); }
      if (e.act === "garden") { var GD = w.MFWorld && w.MFWorld.garden; return GD ? GD.use() : Promise.reject(null); }      // 生活技能「種植」
      if (!src[e.id]) src[e.id] = NS.MixamoClip.load(THREE, BASE + e.file);
      return src[e.id].then(function (s) {
        rig.__mfAnims = rig.__mfAnims || {};
        if (!rig.__mfAnims[e.id]) rig.__mfAnims[e.id] = NS.MixamoClip.bake(rig, s, { name: "mx_" + e.id, speed: e.speed, headFix: e.headFix, limit: e.limit, mirror: e.mirror, cast: e.cast });
        var nm = "mx_" + e.id; player.lib.clips[nm] = rig.__mfAnims[e.id].clip;
        if (player.rig !== rig || (player.sm.state === "JUMP" || player.sm.state === "CLIMB")) return 0;
        if (player.sm.state !== "IDLE" && player.anim.playUpper) player.anim.playUpper(nm, { fade: 0.2, once: true });   // 移動中：上半身施法，下半身繼續走／跑
        else if (player.sm.state !== "IDLE") return 0;
        else { if (e.emo && player.anim.stopUpper) player.anim.stopUpper(0.2); player.anim.play(nm, { fade: 0.2, once: true, restart: true, upperOnMove: true }); }   // 站著：全身動作；途中開始移動改由上半身接著播
        var dur = player.lib.clips[nm].duration;   // 招式放完回到待機（不要停在最後一格；換角色時 anim 會換新，所以用計時而不是事件）
        var pn = ++playN; setTimeout(function () { if (pn === playN && player.rig === rig && player.anim.cur === nm && player.sm.state === "IDLE") player.anim.play("idle", { fade: 0.35 }); }, dur * 1000 + 150);
        if (e.face && rig.__face) rig.__face.play(e.face, dur);      // 情緒：換臉到動作結束
        else if (rig.props && rig.props.glow) { rig.props.glow(2); setTimeout(function () { if (rig.props) rig.props.glow(1); }, 1600); }
        return dur;
      });
    }
    var caster = NS.SkillCaster({ input: input, player: player, n: N, camYaw: o.camYaw, entry: entry, enabled: on, play: play, keyIndex: SS.keyIndex });
    function cast(i) { caster.request(i, null); }

    /** 角色模型載入後：表情貼片、手持道具（待機／走跑跳時拿道具的手勢） */
    function attach(rig, m) {
      rig.__locoLimit = m.locoLimit;
      if (m.face && NS.FaceDecal) NS.FaceDecal.load(THREE, rig, BASE + m.face).catch(function (e) { console.error(e); });
      if (m.cloak && NS.Cloak) NS.Cloak.attach(THREE, rig, BASE + m.cloak, function () { var n = rig === player.rig && player.anim && player.anim.cur || ""; return /^run/.test(n) ? 1 : /^walk/.test(n) ? 0.35 : 0; }, { color: m.cloakColor, mine: function () { return rig === player.rig; } }).catch(function (e) { console.error(e); });   // 斗篷飄動
      if (NS.Glasses) NS.Glasses.wear(THREE, rig, m);                 // 眼飾（我的穿搭）
      (NS.Hair ? NS.Hair.attach(THREE, rig, m, BASE + "models/") : Promise.resolve()).then(function () { if (NS.Hats) NS.Hats.wear(THREE, rig, m); });   // 換髮型、頭飾（我的穿搭）：頭髮掛好才戴
      if (m.props && NS.Props) {
        var pr = NS.Props.attach(THREE, rig, m.props, { base: BASE + "models/", style: m.style });
        pr.idleFn = function () { return /^(idle|turn)/.test(player.anim && player.anim.cur || ""); };          // 站著不動（挺拔站姿用）
        pr.holdFn = function () { return rig === player.rig && /^(idle|walk|run|turn|jump)/.test(player.anim && player.anim.cur || "") && !player.anim.upperOn && !(player.interaction && player.interaction.held); };
      }
    }
    /* ---- 基本移動一律用 Mixamo（待機、走路、跑步、撿起、放下、歡呼）；跳躍、轉身沿用原本的動作 ---- */
    var BASEL = (w.MFCHAR_ANIMS || []).filter(function (e) { return e.slot && e.file; });
    function swapClip(name, clip, clipNoArms, stride) {
      var lib = player.lib, anim = player.anim;
      lib.__proc = lib.__proc || {};
      if (!lib.__proc[name]) lib.__proc[name] = { c: lib.clips[name], n: lib.clips[name + "_noArms"], s: lib.stride[name] };
      var pp = lib.__proc[name], c = clip || pp.c, n = clip ? clipNoArms : pp.n, st = clip ? (stride || pp.s) : pp.s;
      if (lib.clips[name] === c) return;
      lib.clips[name] = c;
      if (n) lib.clips[name + "_noArms"] = n; else delete lib.clips[name + "_noArms"];
      if (st) lib.stride[name] = st; else delete lib.stride[name];
      var playing = anim.cur === name;
      [name, name + "_noArms"].forEach(function (k) { var a = anim.actions[k]; if (!a) return; if (a !== anim.curAction) a.stop(); delete anim.actions[k]; });
      if (player.sm) player.sm.locoClip = null;
      if (playing && anim.curOpts && !anim.curOpts.once) anim.play(name, { fade: 0.15 });
    }
    function applyBase() {
      var rig = player.rig; if (!rig || !rig.bones) return;
      BASEL.forEach(function (e) {
        if (!src[e.id]) src[e.id] = NS.MixamoClip.load(THREE, BASE + e.file);
        src[e.id].then(function (s) {
          if (player.rig !== rig) return;
          try {
            rig.__mfAnims = rig.__mfAnims || {};
            if (!rig.__mfAnims[e.id]) rig.__mfAnims[e.id] = NS.MixamoClip.bake(rig, s, { name: "mx_" + e.id, speed: e.speed, headFix: e.headFix, mirror: e.mirror, cast: e.cast,
              limit: rig.__locoLimit && (e.slot === "walk" || e.slot === "run") ? Object.assign({}, e.limit || {}, rig.__locoLimit) : e.limit });   // 長斗篷造型：限制膝蓋彎曲，腳跟不穿過披風
            var r = rig.__mfAnims[e.id];
            swapClip(e.slot, r.clip, r.clipNoArms, e.loop && e.inPlace ? r.stride : 0);
            var op = player.sm.opt;                              // 撿起／放下：手碰到物品的時間點＝動作中手最低的時候
            if (e.slot === "grab") op.grabContact = Math.min(0.85, Math.max(0.2, r.info.handLow));
            if (e.slot === "release") op.releaseContact = Math.min(0.85, Math.max(0.2, r.info.handLow));
          } catch (err) { console.error(err); }
        }, function (err) { console.error(err); });
      });
    }
    if (NS.FaceDecal) NS.FaceDecal.bindCelebrate(player);      // 慶祝＝開心（預設情緒）
    player.on("character", applyBase);
    applyBase();
    refresh(null);
    w.__mfSkills = { player: player, fishing: fishing, cast: cast, slots: SS.slots, sks: sks };   // 除錯用
    function update(dt, camera, renderer) { if (sks) sks.update(dt); if (vfx) vfx.update(dt, camera, renderer); if (fishing) fishing.update(dt); }
    /** Lv.4／5 範圍魔法命中瞬間的頓幀 */
    function timeScale(dt) { return sks && sks.lvfx ? sks.lvfx.timeScale(dt) : dt; }
    /** 後製（線性緩衝）開啟時，等級特效的顏色要換算，畫面才會和練習場一致 */
    function setLinear(on) { var E = NS.EarthCataclysm; if (E && E.LIN) E.LIN.value = on ? 1 : 0; }
    function preRender(camera) { if (sks) sks.preRender(camera); }   // 範圍魔法的鏡頭震動：鏡頭位置算好之後、繪製之前
    return { attach: attach, refresh: refresh, update: update, preRender: preRender, timeScale: timeScale, setLinear: setLinear, vfx: vfx, sks: sks, loadClip: loadClip, fishing: fishing, element: function () { return sks && cur && cur.props && !cur.basic ? sks.elementNow() : ""; }, terrain: sks && sks.terrain };
  }
  w.MFWorldSkills = { init: init };
})(window);
