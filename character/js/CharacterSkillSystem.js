/*!
 * CharacterSkillSystem — 角色技能動作＋特效（技能 1「能量球」：蓄力 → 發射 → 碰撞爆炸 → 特效消失；
 *   火元素導師＝火球，地／水／風／光元素導師＝能量球換成法杖水晶的顏色）
 *
 *   var sks = new MFChar.CharacterSkillSystem({
 *     THREE, scene, player, input, vfx,                    // vfx = new MFChar.VFXManager(...)
 *     config: window.MFCHAR_SKILLS, skills: ["fire_charge_ball"],
 *     loadClip: function (animId) { return Promise<{ name, duration }> },   // 由遊戲提供（動作庫 Mixamo → 本角色 rig）
 *     enabled: function () { return 這個造型可以用技能; },
 *     camYaw: function () { return 鏡頭 yaw; },
 *     targets: function () { return [{ x, z, r, h, hit(dmg, pos, dir) }] },  // 可被擊中的目標
 *     obstacles: [...],                                     // 和角色共用的障礙物（{x,z,r,h?}），火球撞到會爆炸
 *     bounds: 13.5, slot: 7
 *   });
 *   每幀（遊戲原本的主迴圈）：sks.update(dt)   ← 不另外開 requestAnimationFrame
 *
 * 角色動作狀態：IDLE 待機 → CHARGING 蓄力 → CASTING 施展 → RECOVERY 動作恢復 → IDLE
 * 技能效果狀態：ACTIVE 生效（火球飛行中）→ COOLDOWN 冷卻 → 可再施放
 *
 * 和移動動畫不衝突的規則：站著、走路、跑步都能施放（跳躍中、拿著東西不行）。站著＝全身施法動作；移動中＝上半身施法、
 *   下半身繼續走／跑（player.anim.playUpper）；施法途中開始移動，動作自動改由上半身接著播完，不會中斷。
 *   蓄力中跳躍、拿東西或被別的動作取代才會取消（光球消散）。動畫一律走角色既有的 AnimationMixer。
 *
 * 操作：手機＝獨立的技能鈕（點一下＝小火球；長按蓄力、放開發射；拖回按鈕上＝取消）。
 *       輔助瞄準：自動鎖定鏡頭前方最接近的目標（腳下橘色光圈），角色自動轉向、火球會追蹤；蓄力中往某個方向拖＝改鎖定那個方向的目標。
 *       電腦＝按住設定檔的 key（預設 F）蓄力，放開發射；蓄力時滑鼠指向哪個目標就鎖定哪個，指著地面就打向游標下的地點。
 */
(function (w) {
  "use strict";
  var NS = w.MFChar;
  var S = { IDLE: "IDLE", CHARGING: "CHARGING", CASTING: "CASTING", RECOVERY: "RECOVERY" };

  var CSS = ".mfc-btn.sk-chg{box-shadow:0 0 0 3px rgba(255,150,60,.95),0 0 calc(6px + 22px*var(--chg,0)) rgba(255,110,30,.95)!important}" +
    ".mfc-btn.sk-full{animation:skFull .5s ease-in-out infinite alternate}" +
    ".mfc-btn.cdcut{animation:cdCut .55s cubic-bezier(.2,.9,.3,1)}@keyframes cdCut{0%{box-shadow:0 0 0 0 rgba(255,236,170,.95);filter:brightness(1)}30%{box-shadow:0 0 0 6px rgba(255,214,90,.9),0 0 18px 8px rgba(255,240,190,.9);filter:brightness(1.7)}100%{box-shadow:0 0 0 12px rgba(255,214,90,0);filter:brightness(1)}}" +
    "@keyframes skFull{from{filter:brightness(1)}to{filter:brightness(1.35)}}" +
    ".mfc-skbar{position:fixed;left:50%;bottom:calc(150px + env(safe-area-inset-bottom));transform:translateX(-50%);width:min(220px,50vw);height:10px;border-radius:6px;background:rgba(20,20,30,.45);" +
    "box-shadow:0 0 0 2px rgba(255,255,255,.6);pointer-events:none;z-index:30;display:none}.mfc-skbar i{display:block;height:100%;width:0;border-radius:6px;background:linear-gradient(90deg,#ffd36b,#ff5a1a)}" +
    ".mfc-status{position:fixed;left:50%;top:calc(58px + env(safe-area-inset-top));transform:translateX(-50%);display:none;align-items:center;gap:8px;padding:5px 12px;border-radius:999px;background:rgba(16,40,30,.7);color:#fff;font:700 13px/1.2 system-ui,sans-serif;z-index:30;pointer-events:none}" +
    ".mfc-status em{font-style:normal;padding:2px 8px;border-radius:999px;background:#2fe39a;color:#0b3322}.mfc-status i{display:inline-block;width:80px;height:7px;border-radius:4px;background:rgba(255,255,255,.2);overflow:hidden}.mfc-status i b{display:block;height:100%;background:linear-gradient(90deg,#9fffd0,#2fe39a)}" +
    ".mfc-skbar.terra i{background:linear-gradient(90deg,#8fffc8,#14a868)}" +
    ".mfc-skbar b{position:absolute;left:50%;transform:translateX(-50%);top:-22px;white-space:nowrap;text-align:center;font:700 13px/1 system-ui,sans-serif;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.6)}";

  function lerp(a, b, k) { return a + (b - a) * k; }
  function now() { return w.performance.now() / 1000; }

  function CharacterSkillSystem(o) {
    var self0 = this;
    var THREE = this.THREE = o.THREE;
    this.o = o; this.player = o.player; this.vfx = o.vfx; this.act = o.input.actions;
    this.cfg = o.config || w.MFCHAR_SKILLS || { skills: [], elements: {} };
    var ids = o.skills || [];                                   // "ready"＝技能設定檔裡所有已完成的技能（技能樹上的技能練習場、3D 學院自動同步）
    this.list = this.cfg.skills.filter(function (s) { return (s.ready === true || (s.ready === "lab" && o.labSkills)) && (ids === "ready" || ids.indexOf(s.id) >= 0); });
    this.state = S.IDLE; this.sk = null; this.t = 0; this.chg = 0;
    this.cdEnd = {}; this.projectiles = [];
    this.tip = new THREE.Vector3(); this.tmp = new THREE.Vector3(); this.tmp2 = new THREE.Vector3();
    this.lock = null; this.dragYaw = null;                    // 自動鎖定的目標、拖曳指定的方向
    var mk = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.46, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff7a1a).convertSRGBToLinear(), transparent: true, opacity: 0.9, depthWrite: false, depthTest: false, toneMapped: false, side: THREE.DoubleSide }));   // depthTest 關掉：不會被草叢、土丘擋住
    mk.rotation.x = -Math.PI / 2; mk.visible = false; mk.renderOrder = 16; o.scene.add(mk); this.mark = mk;
    // 範圍技（type: "aoe"）：按住時地上顯示範圍圈；特效由 ElementalAoEManager 播放
    var ar = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 64), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, depthWrite: false, depthTest: false, toneMapped: false, side: THREE.DoubleSide }));
    var af = new THREE.Mesh(new THREE.RingGeometry(0.02, 0.93, 48, 4), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.14, depthWrite: false, depthTest: false, toneMapped: false, side: THREE.DoubleSide }));
    ar.add(af); ar.rotation.x = -Math.PI / 2; ar.visible = false; ar.renderOrder = 16; o.scene.add(ar); this.area = ar;
    this.aoe = NS.ElementalAoEManager && this.list.some(function (s) { return s.type === "aoe"; }) ? new NS.ElementalAoEManager({ THREE: THREE, scene: o.scene, vfx: o.vfx, low: o.vfx && o.vfx.low }) : null;
    // 技能等級 Lv.1～5（能量球、範圍魔法）：o.levels＝true 才啟用（練習場、3D 學院），設定檔 character/skills/skillLevels.js；命中時 o.onSkillHit(結果, 目標)
    this.lvfx = o.levels && NS.ElementalSkillVFX && w.MFCHAR_SKILL_LEVELS ? new NS.ElementalSkillVFX({ THREE: THREE, scene: o.scene, vfx: o.vfx, low: o.vfx && o.vfx.low, aoe: this.aoe, drape: !!o.drape }) : null;
    if (this.lvfx) this.lvfx.groundAt = function (x, z, y) { var C = self0.player.controller; return C.groundAt ? C.groundAt(x, z, y) : 0; };
    // 地形技（type: "terrain"，地元素特殊技能 1「大地藍圖」）：1 公尺方格高度圖，由 EarthTerrain 處理（外部可用 o.terrain 共用同一份）
    // 地元素特殊技能共用的特效零件（裂地、碎岩、流光、準星）
    this.efx = NS.EarthFX && this.list.some(function (s) { return /^(terrain|lift|pulse|bulwark)$/.test(s.type); }) ? new NS.EarthFX({ THREE: THREE, scene: o.scene, low: o.vfx && o.vfx.low, shake: function (a, d) { if (self0.aoe) self0.aoe.shake(a, d); },
      groundAt: o.drape ? function (x, z, y) { var C = self0.player.controller; return C.groundAt ? C.groundAt(x, z, y) : null; } : null }) : null;
    this.terrain = o.terrain || (NS.EarthTerrain && this.list.some(function (s) { return s.type === "terrain"; }) ? new NS.EarthTerrain({ size: this.list.filter(function (s) { return s.type === "terrain"; })[0].terrain.size, THREE: THREE, scene: o.scene, vfx: o.vfx, fx: this.efx, ground: o.ground, base: o.terrainBase, noDig: o.terrainNoDig, lifetime: o.terrainLifetime }) : null);
    // 瞬移（type: "blink"，基礎技能 2）：規則在這裡，特效在 BlinkFX
    this.blinkFx = NS.BlinkFX && this.list.some(function (s) { return s.type === "blink"; }) ? new NS.BlinkFX({ THREE: THREE, scene: o.scene, vfx: o.vfx, low: o.vfx && o.vfx.low, shake: function (a, d) { if (self0.aoe) self0.aoe.shake(a, d); }, groundAt: function (x, z, y) { var C = self0.player.controller; return C.groundAt ? C.groundAt(x, z, y) : 0; } }) : null;
    // 瞬燃衝刺（type: "dash"，火元素特殊技能 1）：規則在這裡，特效在 FireDash
    this.dashFx = NS.FireDash && this.list.some(function (s) { return s.type === "dash"; }) ? new NS.FireDash({ THREE: THREE, scene: o.scene, vfx: o.vfx, player: o.player, low: o.vfx && o.vfx.low, shake: function (a, d) { if (self0.aoe) self0.aoe.shake(a, d); }, groundAt: function (x, z, y) { var C = self0.player.controller; return C.groundAt ? C.groundAt(x, z, y) : 0; } }) : null;
    // 炎陽鎖定（type: "brand"，火元素特殊技能 2）：標記單一目標或機關核心（o.cores），倒數後引爆；特效在 SunBrand
    this.brand = NS.SunBrand && this.list.some(function (s) { return s.type === "brand"; }) ? new NS.SunBrand({ THREE: THREE, scene: o.scene, vfx: o.vfx, low: o.vfx && o.vfx.low, shake: function (a, d) { if (self0.aoe) self0.aoe.shake(a, d); }, hitStop: function (t) { if (self0.lvfx) self0.lvfx.hs = t; }, groundAt: o.drape ? function (x, z, y) { var C = self0.player.controller; return C.groundAt ? C.groundAt(x, z, y) : null; } : null }) : null;
    // 烈焰反制（type: "parry"，火元素特殊技能 3）：任何攻擊、陷阱發生前先問 player.parry(種類, 來源)，回傳 true＝完全免疫並反擊；特效在 FlameGuard
    this.guard = NS.FlameGuard && this.list.some(function (s) { return s.type === "parry"; }) ? new NS.FlameGuard({ THREE: THREE, scene: o.scene, vfx: o.vfx, low: o.vfx && o.vfx.low, shake: function (a, d) { if (self0.aoe) self0.aoe.shake(a, d); }, heat: function (p, R, dur, a) { if (self0.brand) { self0.brand.build(); self0.brand.heat(p, R, dur, a); } }, groundAt: o.drape ? function (x, z, y) { var C = self0.player.controller; return C.groundAt ? C.groundAt(x, z, y) : null; } : null }) : null;
    this.waveHits = []; if (this.guard) o.player.parry = function (kind, from) { return self0.parry(kind, from); };
    // 浴火涅槃（type: "phoenix"，火元素特殊技能 4）：代價（o.payHp）、解除負面（o.cleanse）、3 秒前的安全立足點；特效在 PhoenixRise
    this.phx = NS.PhoenixRise && this.list.some(function (s) { return s.type === "phoenix"; }) ? new NS.PhoenixRise({ THREE: THREE, scene: o.scene, vfx: o.vfx, player: o.player, low: o.vfx && o.vfx.low, shake: function (a, d) { if (self0.aoe) self0.aoe.shake(a, d); }, blast: function (p, R) { if (self0.guard) self0.guard.counter(p, null, R, true); }, groundAt: o.drape ? function (x, z, y) { var C = self0.player.controller; return C.groundAt ? C.groundAt(x, z, y) : null; } : null }) : null;
    // 破陣火隕（type: "meteor"，火元素特殊技能 5）：躍起猛擊，擊碎 o.breakables（赤紅結晶、大型機關鎖）；特效在 MeteorSlam
    this.meteor = NS.MeteorSlam && this.list.some(function (s) { return s.type === "meteor"; }) ? new NS.MeteorSlam({ THREE: THREE, scene: o.scene, vfx: o.vfx, player: o.player, low: o.vfx && o.vfx.low, shake: function (a, d) { if (self0.aoe) self0.aoe.shake(a, d); }, hitStop: function (t) { if (self0.lvfx) self0.lvfx.hs = t; }, wave: function (p, R) { if (self0.guard) self0.guard.counter(p, null, R, true); }, groundAt: o.drape ? function (x, z, y) { var C = self0.player.controller; return C.groundAt ? C.groundAt(x, z, y) : null; } : null }) : null;
    // 順風傳音（type: "beacon"，風元素特殊技能 1）：光蝶飛到落點展開光柱信標；o.onBeacon(信標)＝之後連線送給隊友、給解謎機關用，隊友的信標用 beacon.receive()
    this.beacon = NS.WindBeacon && this.list.some(function (s) { return s.type === "beacon"; }) ? new NS.WindBeacon({ THREE: THREE, scene: o.scene, vfx: o.vfx, camera: o.camera, low: o.vfx && o.vfx.low, center: function () { return o.player.controller.pos; }, onOpen: function (q) { if (q.owner === "me" && o.onBeacon) o.onBeacon(q); }, groundAt: o.drape ? function (x, z, y) { var C = self0.player.controller; return C.groundAt ? C.groundAt(x, z, y) : null; } : null }) : null;
    // 氣流鎖鏈（type: "chain"，風元素特殊技能 2）：連線對象＝o.linkables()（隊友、練習夥伴）＋o.liftObjects（可移動機關）；特效在 WindChain
    this.chain = NS.WindChain && this.list.some(function (s) { return s.type === "chain"; }) ? new NS.WindChain({ THREE: THREE, scene: o.scene, vfx: o.vfx, low: o.vfx && o.vfx.low }) : null;
    // 風脈傳送（type: "tunnel"，風元素特殊技能 3）：風箭射到遠處平台，生成雙向風洞；所有人的風洞都在 WindTunnel.live，走進洞口就會乘風過去
    this.tunnel = NS.WindTunnel && this.list.some(function (s) { return s.type === "tunnel"; }) ? new NS.WindTunnel({ THREE: THREE, scene: o.scene, vfx: o.vfx, low: o.vfx && o.vfx.low, groundAt: o.drape ? function (x, z, y) { var C = self0.player.controller; return C.groundAt ? C.groundAt(x, z, y) : null; } : null }) : null;
    // 領航風場（type: "gale"，風元素特殊技能 4）：風場裡的成員得到御風狀態（加速、二段跳）；所有人的風場都在 WindField.live
    this.gale = NS.WindField && this.list.some(function (s) { return s.type === "gale"; }) ? new NS.WindField({ THREE: THREE, scene: o.scene, vfx: o.vfx, low: o.vfx && o.vfx.low, groundAt: o.drape ? function (x, z, y) { var C = self0.player.controller; return C.groundAt ? C.groundAt(x, z, y) : null; } : null }) : null;
    this.wind = 0; if (this.gale) o.player.controller.airJump = function (C) { var B = self0.galeSk().gale; return self0.wind > 0 ? C.p.jumpHeight * B.jump : 0; };
    if (this.gale && o.player.controller.on) o.player.controller.on("airJump", function () { self0.gale.leap(o.player.controller.pos); self0.note("AIRJUMP"); });
    // 托舉旋風（type: "updraft"，風元素特殊技能 5）：走進風柱被吹到高空，接著抓著大蒲公英滑翔；所有人的風柱都在 WindColumn.live
    this.col = NS.WindColumn && this.list.some(function (s) { return s.type === "updraft"; }) ? new NS.WindColumn({ THREE: THREE, scene: o.scene, vfx: o.vfx, camera: o.camera, low: o.vfx && o.vfx.low, groundAt: o.drape ? function (x, z, y) { var C = self0.player.controller; return C.groundAt ? C.groundAt(x, z, y) : null; } : null }) : null;
    // 風元素特殊技能共用的特效零件（聚風起手、陣風、落葉、風聲）
    this.wdfx = NS.WindFX && this.list.some(function (s) { return /^(beacon|chain|tunnel|gale|updraft)$/.test(s.type); }) ? new NS.WindFX({ THREE: THREE, scene: o.scene, camera: o.camera, player: o.player, renderer: o.renderer, vfx: o.vfx, low: o.vfx && o.vfx.low, tip: function (v) { return self0.tipPos(v); }, center: function () { return o.player.controller.pos; } }) : null;
    if (this.col) this.col.fx = this.wdfx; if (this.beacon) this.beacon.fx = this.wdfx; if (this.tunnel) this.tunnel.fx = this.wdfx; if (this.chain) this.chain.fx = this.wdfx; if (this.gale) this.gale.fx = this.wdfx;
    this.safe = []; this.safeT = 0; this.clk = 0;
    this.chgs = {};                                              // 充能型技能：{ 技能 id: { n 目前次數, next 下一次補滿的時間 } }
    this.tz = 0; this.availKey = "";
    // 搬運技（type: "lift"，地元素特殊技能 2「巨岩搬運」）：場景裡可以舉起的物體與機關壓板由外部提供（o.liftObjects、o.plates）
    this.lift = NS.GravityLift && this.list.some(function (s) { return s.type === "lift"; }) ? new NS.GravityLift({ THREE: THREE, scene: o.scene, vfx: o.vfx, fx: this.efx, objects: o.liftObjects || [], plates: o.plates || [],
      groundAt: o.liftGround || (this.terrain ? function (x, z) { return self0.terrain.groundAt(x, z); } : null), onPlate: o.onPlate, onLand: o.onLand, low: o.vfx && o.vfx.low }) : null;
    if (this.terrain || this.lift) this.initTerrainUI();
    // 防禦法陣（type: "ward"，地元素特殊技能 3「不動明王陣」）＋角色狀態（霸體、護盾；隊友之後由 o.allies() 提供）
    var wsk = this.list.filter(function (s) { return s.type === "ward"; })[0];
    this.ward = NS.EarthWard && wsk ? new NS.EarthWard({ THREE: THREE, scene: o.scene, vfx: o.vfx, low: o.vfx && o.vfx.low, regen: wsk.ward.regen, groundAt: o.drape ? function (x, z, y) { var C = self0.player.controller; return C.groundAt ? C.groundAt(x, z, y) : null; } : null }) : null;
    this.status = this.player.status = this.player.status || { armor: false, shield: 0, shieldMax: 100 };   // armor＝霸體（免疫擊退、吹飛與打斷）
    // 震地脈衝（type: "pulse"，地元素特殊技能 4「大地脈衝」）：採集點與資源掉落物由外部提供（o.resourceNodes、o.resourceDrops），吸到的資源交給 o.onCollect
    // 庇護岩壁（type: "bulwark"，地元素特殊技能 5「厚土庇護壁」）：回復生命交給 o.heal(member, 比例)（沒有生命值系統的頁面只有特效）
    this.bulwark = NS.EarthBulwark && this.list.some(function (s) { return s.type === "bulwark"; }) ? new NS.EarthBulwark({ THREE: THREE, scene: o.scene, vfx: o.vfx, fx: this.efx, low: o.vfx && o.vfx.low }) : null;
    // 水元素特殊技能共用的特效零件（水波、水花、水珠、施法水流、捲浪）；沒載入時各技能用原本的外觀
    this.wfx = NS.WaterFX && NS.TideSurge && this.list.some(function (s) { return /^(scan|sonar|mirror|still|fluid)$/.test(s.type); }) ? new NS.WaterFX({ THREE: THREE, scene: o.scene, low: o.vfx && o.vfx.low, groundAt: function (x, z, y) { return self0.groundY(x, z, y == null ? null : y - 1); }, tip: function (v) { return self0.tipPos(v); }, center: function () { return o.player.controller.pos; } }) : null;
    // 水波掃描（type: "scan"，水元素特殊技能 1「潮汐之眼」）：隱藏物件由外部提供（o.hiddenObjects），顯形時呼叫 o.onReveal
    this.scan = NS.WaterScan && this.list.some(function (s) { return s.type === "scan"; }) ? new NS.WaterScan({ THREE: THREE, scene: o.scene, vfx: o.vfx, fx: this.wfx, low: o.vfx && o.vfx.low, hidden: o.hiddenObjects || [], onReveal: o.onReveal, onUnlock: o.onUnlock }) : null;
    // 水波聲納（type: "sonar"，水元素特殊技能 2「靈泉聲納」）：敵人＝o.monsters()、任務目標＝o.targets() 裡不是怪獸的（練習靶）、陷阱與隱藏物件＝o.hiddenObjects（同潮汐之眼）
    // 水鏡回溯（type: "mirror"，水元素特殊技能 3）：重現 MechLog 紀錄的機關變化
    this.mirror = NS.WaterMirror && NS.MechLog && this.list.some(function (s) { return s.type === "mirror"; }) ? new NS.WaterMirror({ THREE: THREE, scene: o.scene, vfx: o.vfx, fx: this.wfx, low: o.vfx && o.vfx.low }) : null;
    // 止水領域（type: "still"，水元素特殊技能 4）：減速範圍登記在 SlowZones，機關、平台、怪獸更新時自己查
    this.still = NS.StillField && this.list.some(function (s) { return s.type === "still"; }) ? new NS.StillField({ THREE: THREE, scene: o.scene, vfx: o.vfx, fx: this.wfx, low: o.vfx && o.vfx.low }) : null;
    // 真理光束（type: "truth"，光元素特殊技能 1）：可以照的機關由頁面的 o.truths() 提供
    this.truth = NS.LightTruth && this.list.some(function (s) { return s.type === "truth"; }) ? new NS.LightTruth({ THREE: THREE, scene: o.scene, vfx: o.vfx, camera: o.camera, low: o.vfx && o.vfx.low, groundAt: function (x, z, y) { return self0.groundY(x, z, y == null ? null : y - 0.6); }, onReveal: function (t) { self0.say(self0.sk, "照出「" + t.name + "」的隱藏電路", "ok"); self0.note("TRUTH " + t.id); if (self0.o.onTruth) self0.o.onTruth(t); } }) : null;
    // 星盤投影（type: "astral"，光元素特殊技能 2）：規則在這裡（this.ss 已放的星標、this.sf 瞬移中），特效在 LightStars
    this.stars = NS.LightStars && this.list.some(function (s) { return s.type === "astral"; }) ? new NS.LightStars({ THREE: THREE, scene: o.scene, vfx: o.vfx, camera: o.camera, low: o.vfx && o.vfx.low, rig: function () { return self0.player.rig; }, root: function () { var C = self0.player.controller, ob = self0.player.object, p = ob ? ob.position : C.pos; return { x: p.x, y: p.y, z: p.z, yaw: ob ? ob.rotation.y : C.yaw }; }, groundAt: function (x, z, y) { var C = self0.player.controller; return C.groundAt ? C.groundAt(x, z, y) : 0; } }) : null; this.ss = null; this.sf = null;
    // 萬象歸光（type: "renew"，光元素特殊技能 3）：冷卻規則在這裡，特效在 LightRenew；隊友＝o.linkables()，光環碰到時呼叫隊友的 cut(比例)
    this.renew = NS.LightRenew && this.list.some(function (s) { return s.type === "renew"; }) ? new NS.LightRenew({ THREE: THREE, scene: o.scene, vfx: o.vfx, low: o.vfx && o.vfx.low, groundAt: o.drape ? function (x, z, y) { var C = self0.player.controller; return C.groundAt ? C.groundAt(x, z, y) : null; } : null }) : null; this.rnQ = []; this.cdCut = null;
    // 創世光橋（type: "bridge"，光元素特殊技能 4）：光筆模式在 this.pen、畫線中的筆畫在 this.pen.st；光磚與特效在 LightBridge
    this.bridge = NS.LightBridge && this.list.some(function (s) { return s.type === "bridge"; }) ? new NS.LightBridge({ THREE: THREE, scene: o.scene, vfx: o.vfx, low: o.vfx && o.vfx.low }) : null; this.pen = null; if (this.bridge) this.initPen();
    // 天穹聖眼（type: "sky"，光元素特殊技能 5）：流程與鏡頭在這裡（this.sky），特效在 LightSky；圖騰由頁面的 o.totems() 提供（Totems.js）
    this.skyFx = NS.LightSky && this.list.some(function (s) { return s.type === "sky"; }) ? new NS.LightSky({ THREE: THREE, scene: o.scene, vfx: o.vfx, low: o.vfx && o.vfx.low, root: function () { var C = self0.player.controller, ob = self0.player.object, p = ob ? ob.position : C.pos; return { x: p.x, y: p.y, z: p.z, yaw: ob ? ob.rotation.y : C.yaw }; } }) : null; this.sky = null; if (this.skyFx) this.initSky();
    // 柔水化勁（type: "fluid"，水元素特殊技能 5）：擊退、暈眩、灼燒、泥沼、墜落發生前都先問 player.absorb(種類, 來源)，回傳 true＝化解掉了
    this.skin = NS.WaterSkin && this.list.some(function (s) { return s.type === "fluid"; }) ? new NS.WaterSkin({ THREE: THREE, scene: o.scene, vfx: o.vfx, fx: this.wfx, player: o.player, low: o.vfx && o.vfx.low }) : null;
    this.tai = this.skin && this.wfx && NS.WaterTaichi ? new NS.WaterTaichi({ THREE: THREE, scene: o.scene, vfx: o.vfx, fx: this.wfx, low: o.vfx && o.vfx.low, camera: o.camera, player: o.player, max: 3 }) : null;      // 接、蓄、還：水袖、勁珠、水掌
    if (this.tai) this.skin.o.tai = this.tai;
    if (this.skin) { var me = this; o.player.absorb = function (kind, from) { return me.absorb(kind, from); }; }
    this.sonar = NS.WaterSonar && this.list.some(function (s) { return s.type === "sonar"; }) ? new NS.WaterSonar({ THREE: THREE, scene: o.scene, vfx: o.vfx, fx: this.wfx, low: o.vfx && o.vfx.low }) : null;
    this.pulse = NS.EarthPulse && this.list.some(function (s) { return s.type === "pulse"; }) ? new NS.EarthPulse({ THREE: THREE, scene: o.scene, vfx: o.vfx, fx: this.efx, low: o.vfx && o.vfx.low,
      nodes: o.resourceNodes || [], drops: o.resourceDrops || [], onCollect: o.onCollect, onPulse: o.onPulse, groundAt: o.liftGround || (this.terrain ? function (x, z) { return self0.terrain.groundAt(x, z); } : null),
      target: function () { var P0 = self0.player.controller.pos; return { x: P0.x, y: P0.y + 0.6, z: P0.z }; } }) : null;
    this.bubble = this.ward && NS.ShieldBubble ? new NS.ShieldBubble({ THREE: THREE, scene: o.scene }) : null;   // 有護盾時圍在角色身上的六邊形晶體護盾
    this.stChip = w.document.createElement("div"); this.stChip.className = "mfc-status"; w.document.body.appendChild(this.stChip);         // ✖ 按鈕、電腦左右鍵（大地藍圖、巨岩搬運共用）
    this.aoeC = new THREE.Vector3(); this.aoeDrag = null; this.hitMarks = [];   // aoeDrag：手機拖曳決定的方向與距離；hitMarks：會被打到的目標腳下標記
    this.log = [];                                            // 最近的事件（測試、除錯用）
    var self = this;
    if (!w.document.getElementById("mfc-sk-css")) { var st = w.document.createElement("style"); st.id = "mfc-sk-css"; st.textContent = CSS; w.document.head.appendChild(st); }
    this.bar = w.document.createElement("div"); this.bar.className = "mfc-skbar"; this.bar.innerHTML = "<b></b><i></i>"; w.document.body.appendChild(this.bar);
    // 獨立技能鈕（不取代原本的搖桿、跳躍、抓取與技能 1～6）
    this.list.forEach(function (sk, k) {
      self.act.addButton({ id: "sk_" + sk.id, label: sk.short || sk.label, icon: sk.icon || "✨", mode: "aim", slot: (o.slot || 7) + k });
    });
    this.act.on("press", function (id) {
      var sk = self.byBtn(id); if (!sk) return;
      if (sk.type === "lift" && self.lMode()) { if (self.mouseMode()) self.throwLift(self.mousePt()); else self.lThrow = { drag: null }; return; }   // 舉著物體再按 5 號鈕＝投擲（手機：拖曳指向落點，放開投擲）
      if (sk.type === "terrain" && self.sk === sk && self.state === S.CHARGING) {
        if (!self.mouseMode() && self.tLock) { self.tZtouch = { z0: self.tz }; return; }   // 手機第二次按住 4 號鈕：上下拖＝高低（Z），放開施放
        self.cancel("已收起大地藍圖"); return;                   // 電腦：大地藍圖＝切換開關，再按一次收起
      }
      self.begin(sk);
    });
    this.act.on("aim", function (r) {
      if (!self.byBtn(r.id)) return;
      if (r.aim && self.state === S.CHARGING && !self.mouseMode()) {
        if (self.sk && self.sk.type === "lift") { if (self.lSel) self.lSelectTo(r.aim); else if (self.lThrow) self.lThrow.drag = self.lDragPt(r.aim); }
        else if (self.sk && self.sk.type === "terrain") { if (self.tZtouch) self.tZtouchTo(r.aim); else self.tDragTo(r.aim); }   // 地形技：第一次拖曳＝指向 XY 位置；第二次上下拖＝Z
        else if (self.sk && (self.sk.type === "aoe" || self.sk.type === "still" || self.sk.type === "beacon" || self.sk.type === "tunnel" || self.sk.type === "updraft" || self.sk.type === "astral")) self.aoeDragTo(r.aim);   // 範圍技：拖曳＝自由移動範圍（不鎖定目標）
        else if (self.sk && (self.sk.type === "scan" || self.sk.type === "blink" || self.sk.type === "dash" || self.sk.type === "truth")) self.aimTo = self.aimYaw(r.aim);   // 瞬移、 潮汐之眼：拖曳＝轉向照射方向
        else if (self.sk && self.sk.type === "sonar") { /* 全向聲納：不需要方向 */ }
        else { self.dragYaw = self.aimYaw(r.aim); self.retarget(); }
      }
      if (self.mouseMode()) { var ae = self.act.el.querySelector(".mfc-aim"); if (ae) ae.style.display = "none"; }   // 滑鼠是指向目標，不顯示拖曳箭頭
      // 共用的 SkillCaster 也會收到這顆鈕的瞄準事件並直接轉身（會觸發原地轉身動作、打斷蓄力）：方向改由技能系統平滑控制
      if (self.state !== S.IDLE) { var C = self.player.controller; C.faceOverride = C.yaw; C.targetYaw = C.yaw; }
    });
    this.act.on("release", function (r) {
      var sk = self.byBtn(r.id); if (sk && sk.type === "chain" && self.chHold) { self.chainUp(); return; } if (!sk || self.sk !== sk) return;
      if ((sk.type === "blink" || sk.type === "dash" || sk.type === "astral") && self.state !== S.CHARGING) return;   // 已經瞬移出去了
      if (sk.type === "lift") {                                  // 選擇時的放開＝舉起；投擲時的放開＝投到拖曳指向的地方（直接點一下＝自動選落點）
        if (self.lSel && self.state === S.CHARGING) {
          if (r.cancelled) { self.cancel("已取消"); return; }
          if (r.aim && !self.mouseMode()) self.lSelectTo(r.aim);
          self.lift.showMark(null); self.lift.showCandidates(null); self.startHold(self.lSel.ob); return;
        }
        if (!self.lThrow || self.mouseMode()) return;
        var lt = self.lThrow; self.lThrow = null;
        if (r.cancelled) return;
        self.throwLift(r.aim ? self.lDragPt(r.aim) : lt.drag || self.lDefaultPt()); return;
      }
      if (sk.type === "terrain") {
        if (self.state !== S.CHARGING || self.mouseMode()) return;
        if (self.tZtouch) { self.tZtouchTo(r.aim); self.tZtouch = null; if (r.cancelled) self.cancel("已取消"); else self.release(); return; }   // 第二次放開＝施放
        if (r.aim) self.tDragTo(r.aim);
        self.tCell = self.terrainCell(); self.tLock = true; return;   // 第一次放開＝鎖定位置（直接點一下＝正前方）
      }
      if (r.cancelled || (r.aimCancel && !self.mouseMode())) { self.cancel("已取消"); return; }   // 滑鼠移回按鈕上不算取消（滑鼠是指向目標）
      if (r.aim && !self.mouseMode()) { if (sk.type === "aoe" || sk.type === "still" || sk.type === "beacon" || sk.type === "tunnel" || sk.type === "updraft" || sk.type === "astral") self.aoeDragTo(r.aim); else if (sk.type === "scan" || sk.type === "blink" || sk.type === "dash" || sk.type === "truth") self.aimTo = self.aimYaw(r.aim); else if (sk.type === "sonar") {} else { self.dragYaw = self.aimYaw(r.aim); self.retarget(); } }
      self.release();
    });
    this.keyDown = function (e) {
      if (e.repeat || /INPUT|SELECT|TEXTAREA/.test((e.target && e.target.tagName) || "")) return;
      var sk = self.list.filter(function (s) { return s.key === e.code && self.avail(s); })[0]; if (!sk) return;   // 別的元素的專屬技能：這個鍵交回技能格
      e.preventDefault();
      if (sk.type === "terrain" && self.sk === sk && self.state === S.CHARGING) { self.cancel("已收起大地藍圖"); return; }
      if (sk.type === "lift" && self.lMode()) { self.throwLift(self.mouseMode() ? self.mousePt() : self.lDefaultPt()); return; }   // 再按一次＝投擲到游標位置
      self.begin(sk);
    };
    this.keyUp = function (e) { var sk = self.list.filter(function (s) { return s.key === e.code && self.avail(s); })[0];
      if (sk && sk.type === "chain" && self.chHold) { self.chainUp(); return; }
      if (sk && self.sk === sk && (sk.type === "scan" || sk.type === "sonar") && self.state === S.CHARGING) { self.release(); return; }   // 潮汐之眼、靈泉聲納：放開按鍵＝施放
      if (sk && self.sk === sk && sk.type === "lift" && self.lSel && self.state === S.CHARGING) { self.lift.showMark(null); self.lift.showCandidates(null); self.startHold(self.lSel.ob); return; }   // 巨岩搬運：放開按鍵＝舉起選中的物體
      if (sk && self.sk === sk && sk.type !== "terrain" && sk.type !== "lift") self.release(); };
    w.addEventListener("keydown", this.keyDown); w.addEventListener("keyup", this.keyUp);
    // 電腦：蓄力時用滑鼠指向目標（游標靠近哪個目標就鎖定哪個；指著地面就打向游標下的地點）
    this.mouse = null; this.aimPt = null; this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2();
    this.ptrType = "";
    this.onMouse = function (e) {
      self.ptrType = e.pointerType || "mouse";                 // 最後一次操作是滑鼠還是手指
      if (self.ptrType !== "mouse") return;
      var el = self.o.dom; if (!el) return;
      var ui = e.target && e.target.closest && !!e.target.closest("button,select,[data-mfc-pass],.mfc-btn");   // 游標在按鈕上（瞬移就不用游標當方向）
      var r = el.getBoundingClientRect(); self.mouse = { ui: ui, x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height };
    };
    this.onWheel = function (e) { if (self.tMode()) self.tz += e.deltaY < 0 ? 0.25 : -0.25; };   // 電腦：大地藍圖中滾輪也能調 Z
    w.addEventListener("wheel", this.onWheel, { passive: true });
    w.addEventListener("pointermove", this.onMouse, { passive: true });
    w.addEventListener("pointerdown", this.onMouse, { passive: true, capture: true });
    this.refresh();
  }
  var P = CharacterSkillSystem.prototype;
  /** 提示文字裡的按鍵名稱（LoL 操作介面開著時顯示 LoL 的鍵，例如巨岩搬運＝A） */
  function keyLab(code) {
    var L = NS.KeyLayout; if (L && L.active() && L.label) return L.label(code);
    return String(code || "").replace(/^Key/, "").replace(/^Digit/, "");
  }
  /** 設定檔裡已完成技能佔用的鍵盤按鍵（KeyF 能量球、KeyG 範圍魔法…；數字鍵是技能欄位，不算） */
  CharacterSkillSystem.fixedKeys = function (cfg) { var f = {}; ((cfg && cfg.skills) || []).forEach(function (k) { if (k.ready === true && k.key && !/^Digit/.test(k.key)) f[k.key] = k.label; }); return f; };
  P.S = S;
  P.byBtn = function (id) { var m = /^sk_(.+)$/.exec(id || ""); return m ? this.list.filter(function (s) { return s.id === m[1]; })[0] : null; };
  P.btn = function (sk) { return this.act.buttons["sk_" + sk.id]; };
  P.note = function (t) { this.log.push({ t: +now().toFixed(2), e: t }); if (this.log.length > 40) this.log.shift(); };
  P.aimYaw = function (aim) {   // 和 SkillCaster 同一套換算：螢幕拖曳方向 → 世界方向
    var cy = this.o.camYaw ? this.o.camYaw() : 0, fx = -Math.sin(cy), fz = -Math.cos(cy), rx = -fz, rz = fx, mx = aim.dx, my = -aim.dy;
    return Math.atan2(rx * mx + fx * my, rz * mx + fz * my);
  };
  /** 換角色時呼叫：沒有技能的造型隱藏按鈕 */
  P.refresh = function () {
    var on = !this.o.enabled || this.o.enabled(), self = this;
    if (!on && this.state !== S.IDLE) this.cancel();
    if (this.ch && (!on || !this.avail(this.ch.sk))) this.endChain();
    this.tipObj = null; this._elStaff = undefined;
    this.list.forEach(function (sk) { var b = self.btn(sk), v = on && self.avail(sk); if (b) { b.el.style.display = v ? "" : "none"; b.handler.enabled = v; } });
    this.availKey = this.availList().join();
  };
  /** 把有固定位置（sk.pos：1＝能量球、3＝範圍魔法、4～8＝元素導師特殊技能 1～5）的技能鈕放到技能欄位；目前不能用的（別的元素）位置還給技能格 */
  P.placeSlots = function (SS) {
    var MS = w.MFCHAR_SKILLS, el = this.elementNow();
    if (MS && MS.picOf && el) this.list.forEach(function (k) {      // 圖示：依目前角色的元素換成專屬貼圖（和情緒技能同一套 .emo 樣式）
      var b = this.btn(k), pic = MS.picOf(k, el); if (!b || b.el.dataset.emo === pic) return;
      b.el.classList.toggle("emo", !!pic); b.el.dataset.emo = pic; if (pic) b.el.style.setProperty("--emo", 'url("' + pic + '")');
    }, this);
    var self = this, on = !this.o.enabled || this.o.enabled();
    // 元素技能書：同一個位置可以有不同元素的特殊技能（例：位置 4＝地「大地藍圖」／水「潮汐之眼」），依目前角色的元素放對應的那一個
    var used = {};
    this.list.forEach(function (k) { if (k.pos && on && self.avail(k)) { SS.place("sk_" + k.id, k.pos, k.label); used[k.pos] = 1; } });
    this.list.forEach(function (k) { if (k.pos && !used[k.pos] && SS.unplace) { SS.unplace(k.pos); used[k.pos] = 1; } });
  };
  /** 技能鈕佔用的鍵盤按鍵（給 SkillSlots 的 fixed：這些鍵不能再指定給技能格） */
  P.fixedKeys = function () { var f = {}; this.list.forEach(function (k) { if (k.key && !/^Digit/.test(k.key)) f[k.key] = k.label; }); return f; };
  /** 只限某元素的技能（sk.only，例如地元素特殊技能）：目前法杖水晶是那個元素才顯示 */
  P.avail = function (sk) { var e = sk.only || sk.els ? this.elementNow() : null; return (!sk.only || e === sk.only) && (!sk.els || sk.els.indexOf(e) >= 0); };   // els＝已做好的元素（瞬移）
  P.availList = function () { var self = this, on = !this.o.enabled || this.o.enabled(); return this.list.filter(function (sk) { return on && self.avail(sk); }).map(function (sk) { return sk.id; }); };
  P.say = function (sk, text, kind) {
    this.act.bubble("sk_" + sk.id, text, kind);
    if (kind === "no") { this.act.shake("sk_" + sk.id); this.act.vibrate([12, 40, 12]); }
  };

  /* ---------- 施放流程 ---------- */
  P.reason = function (sk) {
    var pl = this.player, it = pl.interaction;
    if (this.o.enabled && !this.o.enabled()) return "這個造型沒有技能";
    if (!this.avail(sk)) return "這是" + ((this.cfg.elements[sk.only] || {}).zh || "") + "元素導師的技能";
    if (this.state !== S.IDLE) return "上一招還沒結束";
    var left = (this.cdEnd[sk.id] || 0) - now(); if (left > 0) return "冷卻中，還要 " + Math.ceil(left) + " 秒";
    if (it && (it.held || it.pending)) return "先放下手上的物品";
    if (sk.type === "bulwark" && this.monsterNear(sk)) return sk.bulwark.radius + " 公尺內有怪獸，無法施放";   // 避免把自己和怪獸圍在一起
    var st = pl.sm && pl.sm.state; if (st === "JUMP" && sk.type !== "meteor") return "落地後才能施放"; if (st === "CLIMB") return "攀爬中不能施放"; if (st === "HURT") return "受擊中不能施放";   // 走、跑都可以施放（上半身施法、下半身繼續移動）
    return null;
  };
  function moving(pl) { var st = pl.sm && pl.sm.state; return !!st && st !== "IDLE"; }
  P.begin = function (sk) {
    if (this.sky) { if (sk.type === "sky") this.endSky(); return false; }      // 俯瞰中：再按一次＝提早回來，其他技能不能用
    if (sk.type === "chain" && this.ch) return this.chainDown();      // 已經連線：點一下＝自己飛過去、按住＝把對方拉過來
    if (sk.type === "tunnel" && this.rideNear(4)) return true;             // 站在風洞口附近再按一次＝直接乘風
    if (sk.type === "fluid" && this.tai && this.status.fluid) return this.beginPush(sk);      // 化勁期間再按一次＝把勁珠推出去
    if (sk.type === "blink") return this.beginBlink(sk);
    if (sk.type === "truth") return this.beginTruth(sk);
    if (sk.type === "astral") return this.beginStars(sk);
    if (sk.type === "bridge") return this.beginPen(sk);
    if (sk.type === "sky") return this.beginSky(sk);
    if (sk.type === "dash") return this.beginDash(sk);
    if (sk.type === "phoenix") return this.beginPhoenix(sk);
    var why = this.reason(sk);
    if (why) { this.say(sk, why, "no"); return false; }
    var self = this, el = this.cfg.elements[sk.element] || {};
    this.sk = sk; this.state = S.CHARGING; this.t = 0; this.chg = 0; this.clipName = null; this.castClip = null; this.aimTo = null;
    this.dragYaw = null; this.lock = null; this.aimPt = null; this.aoeDrag = null;
    var noTarget = sk.type === "ward" || sk.type === "lift" || sk.type === "pulse" || sk.type === "bulwark" || sk.type === "scan" || sk.type === "sonar" || sk.type === "mirror" || sk.type === "fluid" || sk.type === "parry" || sk.type === "meteor" || sk.type === "gale" || sk.type === "renew";     // 原地部署、搬運：不鎖定敵人目標
    if (sk.type === "aoe" || sk.type === "still" || sk.type === "beacon" || sk.type === "tunnel" || sk.type === "updraft") { var qw = this.lvOf(sk); if (qw) this.lvfx.warm(qw.el, qw.lv, "aoe"); if (this.mouseMode()) this.mouseAim(true); }   // 範圍技：不鎖定目標，範圍自由放置
    else if (noTarget) { /* 不需要瞄準 */ }
    else if (this.mouseMode()) this.mouseAim(); else this.retarget();
    if (this.o.dom && this.mouseMode() && sk.type !== "ward" && sk.type !== "pulse" && sk.type !== "bulwark" && sk.type !== "scan" && sk.type !== "sonar" && sk.type !== "mirror" && sk.type !== "fluid" && sk.type !== "parry" && sk.type !== "meteor" && sk.type !== "gale" && sk.type !== "renew") this.o.dom.style.cursor = "crosshair";
    this.holdYaw();                                            // 停止原地轉身：避免狀態機在轉身結束時把技能動作換回待機
    if (!moving(this.player)) this.player.sm.locoClip = "idle";
    this.elem = this.elementNow(); this.vx = this.vfxOf(sk); var qo = sk.type === "charge" ? this.lvOf(sk) : null; if (qo) { this.vx = this.lvfx.orbVx(qo.el) || this.vx; this.lvfx.warm(qo.el, qo.lv, "orb"); }   // 依目前法杖水晶的元素決定特效顏色（火＝火球，其他＝能量球換色）
    el = this.cfg.elements[this.elem] || el;
    if (sk.type === "brand") {                                 // 炎陽鎖定：電腦按下立刻鎖定游標附近的目標（沒有就選鏡頭前方最近的）；手機點一下自動選，按住拖曳可以指定
      this.bar.style.display = "none"; this.note("AIM brand");
      if (this.ptrType !== "touch" && !(this.o.input && this.o.input.touchUI)) { if (!this.lock) this.retarget(); this.castBrand(); }
      return this.state !== S.IDLE;
    }
    if (sk.type === "chain") {                                 // 氣流鎖鏈：選目標的方式和炎陽鎖定相同
      this.bar.style.display = "none"; this.note("AIM chain");
      if (this.ptrType !== "touch" && !(this.o.input && this.o.input.touchUI)) { if (!this.lock) this.retarget(); this.castChain(); }
      return this.state !== S.IDLE;
    }
    if (sk.type === "meteor") {                                // 破陣火隕：按住＝雙拳蓄力，放開躍起猛擊；點一下＝立刻猛擊
      if (this.player.sm.state !== "JUMP") this.anim(sk.anim.charge, false).then(function (c) { if (self.sk === sk && c && self.state === S.CHARGING) self.clipName = c.name; });
      this.o.loadClip(sk.anim.cast).then(function (c) { self.castClip = c; }, function () {}); this.note("CHARGE meteor");
      return true;
    }
    if (sk.type === "parry") {                                 // 烈焰反制：按下的瞬間護罩就生效，動作只是演出
      var spg = sk.anim.speed || 1, Cg = this.player.controller;
      this.state = S.RECOVERY; this.t = 0; this.orb = null; this.castDur = (sk.anim.dur || 1.6) / spg; this.impactAt = 0; this.guardCfg = sk; this.guardN = 0; this.status.guard = true; this.parryT = 0;
      this.guard.start(sk.parry.duration, Cg.pos, Cg.yaw); this.anim(sk.anim.cast, true, spg).then(function (c) { if (self.sk === sk && c && self.state !== S.IDLE) self.clipName = c.name; });
      this.cdEnd[sk.id] = now() + sk.cooldown; this.bar.style.display = "none"; this.say(sk, sk.label, "ok"); this.act.vibrate(12); this.note("GUARD on");
      return true;
    }
    if (sk.type === "sonar") {                                 // 靈泉聲納：按住＝蓄力（雙手施咒、腳下水波聚攏），放開＝發出聲納；點一下＝立刻發出
      this.anim(sk.anim.cast, false).then(function (c) { if (self.sk === sk && c) self.clipName = c.name; });
      this.bar.style.display = "none"; this.note("CHARGE sonar");
      return true;
    }
    if (sk.type === "scan") {                                  // 潮汐之眼：按住＝瞄準（手機拖曳／電腦滑鼠指向，地上顯示掃描扇形），放開＝施放；點一下＝朝角色面向
      this.aimTo = this.player.controller.yaw;
      this.bar.style.display = "none"; this.note("AIM scan");
      return true;
    }
    if (sk.type === "renew") {                                 // 萬象歸光：瞬發，胸前聚光後光環擴散
      var spn = sk.anim.speed || 1; this.state = S.CASTING; this.t = 0; this.castDur = (sk.anim.dur || 2) / spn; this.impactAt = this.castDur * sk.anim.releaseAt; this.deployed = false;
      this.anim(sk.anim.cast, true, spn).then(function (c) { if (self.sk === sk && c && self.state !== S.IDLE) self.clipName = c.name; });
      this.cdEnd[sk.id] = now() + sk.cooldown; this.bar.style.display = "none"; this.say(sk, sk.label, "ok"); this.act.vibrate(14); this.note("CASTING renew");
      this.renew.charge(function (v) { var C = self.player.controller; return v.set(C.pos.x + Math.sin(C.yaw) * 0.26, C.pos.y + 0.52, C.pos.z + Math.cos(C.yaw) * 0.26); }, this.impactAt); return true;
    }
    if (sk.type === "gale") {                                  // 領航風場：瞬發，雙手展開的瞬間風暴從腳下擴散
      var spg2 = sk.anim.speed || 1;
      this.state = S.CASTING; this.t = 0; this.orb = null; this.castDur = (sk.anim.dur || 2) / spg2; this.impactAt = this.castDur * sk.anim.releaseAt; this.deployed = false;
      this.anim(sk.anim.cast, true, spg2).then(function (c) { if (self.sk === sk && c && self.state !== S.IDLE) self.clipName = c.name; });
      this.cdEnd[sk.id] = now() + sk.cooldown; this.bar.style.display = "none"; this.say(sk, sk.label, "ok"); this.act.vibrate(14); this.note("CASTING gale"); if (this.wdfx) this.wdfx.cast(this.impactAt);
      return true;
    }
    if (sk.type === "fluid") {                                 // 柔水化勁：瞬發，抬手時水膜包覆全身
      var spf = sk.anim.speed || 1;
      this.state = S.CASTING; this.t = 0; this.orb = null; this.castDur = (sk.anim.dur || 2) / spf; this.impactAt = this.castDur * sk.anim.releaseAt; this.deployed = false;
      this.anim(sk.anim.cast, true, spf).then(function (c) { if (self.sk === sk && c && self.state !== S.IDLE) { self.clipName = c.name; self.castDur = c.duration / spf; } });
      this.cdEnd[sk.id] = now() + sk.cooldown; this.bar.style.display = "none"; this.say(sk, sk.label, "ok"); this.note("CASTING fluid");
      return true;
    }
    if (sk.type === "mirror") {                                // 水鏡回溯：定點召喚，雙手推出時水鏡在面前凝聚
      var spm = sk.anim.speed || 1;
      this.state = S.CASTING; this.t = 0; this.orb = null; this.mirEv = NS.MechLog.recent(sk.mirror.span);      // 按下的瞬間往前算 10 秒
      this.castDur = (sk.anim.dur || 2) / spm; this.impactAt = this.castDur * sk.anim.releaseAt; this.deployed = false;
      this.anim(sk.anim.cast, true, spm).then(function (c) { if (self.sk === sk && c && self.state !== S.IDLE) { self.clipName = c.name; self.castDur = c.duration / spm; if (!self.deployed) self.impactAt = Math.min(0.9, self.castDur * sk.anim.releaseAt); } });
      this.cdEnd[sk.id] = now() + (this.mirEv.length ? sk.cooldown : sk.mirror.calm);
      this.bar.style.display = "none"; this.say(sk, sk.label, "ok"); this.note("CASTING mirror");
      return true;
    }
    if (sk.type === "bulwark") {                               // 厚土庇護壁：瞬發，治癒魔法施放到一半時升起岩壁
      var spb = sk.anim.speed || 1;
      this.state = S.CASTING; this.t = 0; this.orb = null;
      this.castDur = (sk.anim.dur || 2) / spb; this.impactAt = this.castDur * sk.anim.releaseAt; this.deployed = false;
      this.anim(sk.anim.cast, true, spb).then(function (c) { if (self.sk === sk && c && self.state !== S.IDLE) { self.clipName = c.name; self.castDur = c.duration / spb; if (!self.deployed) self.impactAt = self.castDur * sk.anim.releaseAt; } });
      this.cdEnd[sk.id] = now() + sk.cooldown;
      this.bar.style.display = "none"; this.say(sk, sk.label, "ok"); this.note("CASTING bulwark");
      return true;
    }
    if (sk.type === "pulse") {                                 // 大地脈衝：瞬發，擊掌的瞬間向四周發出震地波
      var spp = sk.anim.speed || 1;
      this.state = S.CASTING; this.t = 0; this.orb = null;
      this.castDur = (sk.anim.dur || 2) / spp; this.impactAt = this.castDur * sk.anim.releaseAt; this.deployed = false;
      this.anim(sk.anim.cast, true, spp).then(function (c) { if (self.sk === sk && c && self.state !== S.IDLE) { self.clipName = c.name; self.castDur = c.duration / spp; if (!self.deployed) self.impactAt = self.castDur * sk.anim.releaseAt; } });
      this.cdEnd[sk.id] = now() + sk.cooldown;
      this.bar.style.display = "none"; this.say(sk, sk.label, "ok"); this.note("CASTING pulse");
      return true;
    }
    if (sk.type === "ward") {                                  // 不動明王陣：原地部署（瞬發），猛踏地面後在腳下展開法陣
      var spd = sk.anim.speed || 1;
      this.state = S.CASTING; this.t = 0; this.orb = null;
      this.castDur = (sk.anim.dur || 2) / spd; this.impactAt = this.castDur * sk.anim.releaseAt; this.deployed = false;
      this.anim(sk.anim.cast, true, spd).then(function (c) { if (self.sk === sk && c && self.state !== S.IDLE) { self.clipName = c.name; self.castDur = c.duration / spd; if (!self.deployed) self.impactAt = self.castDur * sk.anim.releaseAt; } });
      this.cdEnd[sk.id] = now() + sk.cooldown;
      this.bar.style.display = "none"; this.say(sk, sk.label, "ok"); this.note("CASTING ward");
      return true;
    }
    if (sk.type === "lift") {                                  // 巨岩搬運：指向目標，瞬間舉起（帶著移動），再按一次投擲
      var C0 = this.player.controller, cy = this.o.camYaw ? this.fwdYaw() : C0.yaw + Math.PI, fwd = Math.atan2(-Math.sin(cy), -Math.cos(cy));
      var pt = this.mouseMode() ? this.mousePt() : null, ob = this.lift && (this.lift.find(C0.pos, fwd, sk.lift.range, pt) || this.lift.find(C0.pos, fwd, sk.lift.range, null));   // 游標附近沒有物體：先選面前最近的，按住時再用滑鼠換
      if (!ob) { this.say(sk, sk.lift.range + " 公尺內沒有可以搬運的物體", "no"); this.state = S.IDLE; this.sk = null; return false; }
      this.lThrow = null; this.bar.style.display = "block"; this.bar.classList.add("terra"); this.bar.querySelector("i").style.width = "0%";
      // 按住時選擇要舉起的物體，放開才舉起：手機、平板＝拖曳指向；電腦＝滑鼠移到物體上（直接點一下／按一下＝目前指向或面前最近的）
      this.lSel = { ob: ob }; this.lift.showMark(ob); this.lift.showCandidates(this.lift.inRange(this.player.controller.pos, sk.lift.range)); this.note("SELECT " + (ob.id || ob.kind));
      this.bar.querySelector("b").textContent = "🪨 " + (ob.name || "巨石") + (this.mouseMode() ? "｜滑鼠移到要舉起的物體上，放開按鍵舉起" : "｜拖曳指向要舉起的物體，放開舉起");
      return true;
    }
    if (sk.type === "terrain") {                               // 大地藍圖：切換開關，進入藍圖模式（選 XY 位置 → 調 Z → 施放）
      this.tz = 0; this.tCell = null; this.tLock = false; this.tDrag = null; this.tZdrag = null; this.tHoldCell = false; this.tOk = true;
      if (this.mouseMode()) this.mouseAim(true);
      this.orb = null; this.note("AIMING terrain");
      this.o.loadClip(sk.anim.cast).then(function (c) { self.castClip = c; }, function () {});
      this.bar.style.display = "block"; this.bar.classList.add("terra"); this.bar.querySelector("i").style.width = "0%";
      this.tZtouch = null;
      if (!this.mouseMode()) { this.bar.classList.add("side"); this.tPanel.style.display = "block"; this.layoutTerrainUI(); }   // 手機、平板：提示和 ✖ 都放在 4 號鈕旁
      this.updateTerrain(0);
      return true;
    }
    if (sk.type === "aoe" || sk.type === "still" || sk.type === "beacon" || sk.type === "tunnel" || sk.type === "updraft") {           // 範圍技：不蓄力，按住＝瞄準（地上顯示範圍圈），放開＝施放
      var ec = this.aoe ? this.aoe.colorOf(this.elem || sk.element) : (el.crystalGlow != null ? el.crystalGlow : 0xffffff);   // 範圍圈＝該元素範圍魔法的主色
      this.area.material.color.set(ec).convertSRGBToLinear(); this.area.children[0].material.color.set(ec).convertSRGBToLinear();
      this.orb = null; this.note("AIMING");
      this.o.loadClip(sk.anim.cast).then(function (c) { self.castClip = c; }, function () {});
      this.bar.style.display = "none";
      return true;
    }
    this.orb = this.vfx.orb({ color: this.vx.core, glow: this.vx.glow, hot: this.vx.hot, r: 0.02 });
    this.note("CHARGING");
    this.anim(sk.anim.charge, false).then(function (c) { if (self.state === S.CHARGING && self.sk === sk) self.clipName = c && c.name; });
    this.o.loadClip(sk.anim.cast).then(function (c) { self.castClip = c; }, function () {});   // 預先載入施展動作
    var b = this.btn(sk); if (b) b.el.classList.add("sk-chg");
    this.bar.style.display = "block"; this.bar.querySelector("b").textContent = (el.zh || "") + "・蓄力中";
    return true;
  };
  P.anim = function (id, once, speed) {
    var pl = this.player, rig = pl.rig, self = this, sk0 = this.sk, st0 = this.state;
    return this.o.loadClip(id).then(function (c) {
      if (pl.rig !== rig || !c) return null;
      if (self.sk !== sk0 || self.state !== st0) return null;   // 動作載入完時技能已經進到下一階段（或結束）：不要補播，避免收招後又卡在蓄力／施法姿勢
      var op = { fade: 0.2, once: !!once, restart: true, timeScale: speed || 1, upperOnMove: true };   // speed：播放速度（範圍魔法 1 原本 3 秒，加速到約 2 秒）
      if (moving(pl) && pl.anim.playUpper) pl.anim.playUpper(c.name, op);   // 移動中：上半身施法，下半身繼續走／跑
      else { if (pl.anim.upperOn && pl.anim.stopUpper) pl.anim.stopUpper(0.15); pl.anim.play(c.name, op); }   // 站著：先收掉上一段留在上半身的動作（例如蓄力循環）                                        // 站著：全身動作；途中開始移動會自動改由上半身接著播
      return c;
    }, function (e) { console.error(e); return null; });
  };
  /** 這個技能目前的等級資料（能量球＝orb、範圍魔法＝aoe；元素沒有等級特效時回傳 null＝照原本的樣子） */
  P.lvOf = function (sk) {
    var C = w.MFCHAR_SKILL_LEVELS; if (!this.lvfx || !C || !sk) return null;
    var type = sk.id === C.skills.orb ? "orb" : sk.id === C.skills.aoe ? "aoe" : null, el = this.elementNow() || sk.element;
    if (!type) return null;
    var lv = NS.SkillLevels.get(type, el); if (!this.lvfx.enabled(el, lv)) return null;
    return { type: type, el: el, lv: lv, L: NS.SkillLevels.info(type, lv) };
  };
  P.aoeR = function (sk) { var q = this.lvOf(sk); return sk.area.radius * (q && q.L ? q.L.radius : 1); };   // 範圍魔法半徑（Lv.2 起 +15%）
  /** 元素導師特殊技能的傷害＝基礎 × 元素倍率 × 等級倍率（能量球、範圍魔法兩招等級的平均，skillLevels.js 的 special） */
  P.spDmg = function (sk, base) {
    var C = w.MFCHAR_SKILL_LEVELS, el = sk.element, K = 1; if (!C) return Math.round(base);
    if (this.lvfx && C.special) K = (C.special[NS.SkillLevels.get("orb", el)] + C.special[NS.SkillLevels.get("aoe", el)]) / 2;
    return Math.max(1, Math.round(base * ((C.elements[el] || {}).dmg || 1) * K));
  };
  /** 特殊技能的範圍傷害：圓心 c（y＝地面高度）半徑 R 內的目標都受傷；push＝推開幾公尺。回傳打中幾個 */
  P.spHit = function (sk, c, R, base, name, push) {
    var self = this, dmg = this.spDmg(sk, base), n = 0;
    (this.o.targets ? this.o.targets() : []).forEach(function (t) {
      var dx = t.x - c.x, dz = t.z - c.z, d = Math.hypot(dx, dz) || 1; if (t.down || Math.hypot(dx, dz) > R + (t.r || 0.3) || Math.abs(self.targetY(t) - c.y) > 2.5) return;
      n++; t.hit(dmg, c, new self.THREE.Vector3(dx / d, 0, dz / d), { damage: dmg, crit: false, level: 1, element: sk.element, skill: name, mult: 1, base: base });
      if (push && !t.down && self.o.shove) self.o.shove(t, dx / d, dz / d, push, true);
    });
    if (this.o.onArea) this.o.onArea(c, R); return n;
  };
  /** 依等級計算傷害並打到目標（沒有等級資料＝原本的傷害） */
  P.dealHit = function (t, sk, base, pos, dir, q) {
    var r = q ? NS.SkillLevels.calc(q.type, q.el, q.lv, base) : null, dmg = r ? r.damage : base;
    if (t.hit) t.hit(dmg, pos, dir, r);
    if (r && this.o.onSkillHit) this.o.onSkillHit(r, t);
    return dmg;
  };
  P.release = function () {
    if (this.state !== S.CHARGING) return;
    var sk = this.sk, self = this;
    if (sk.type === "aoe") return this.castAoe();
    if (sk.type === "still") return this.castStill();
    if (sk.type === "beacon") return this.castBeacon();
    if (sk.type === "tunnel") return this.castTunnel();
    if (sk.type === "updraft") return this.castUpdraft();
    if (sk.type === "terrain") return this.castTerrain();
    if (sk.type === "scan") return this.castScan();
    if (sk.type === "sonar") return this.castSonar();
    if (sk.type === "blink") return this.castBlink();
    if (sk.type === "truth") { this.trEnd = true; return; }      // 放開＝收光（點一下至少照 1 秒）
    if (sk.type === "dash") return this.castDash();
    if (sk.type === "astral") return this.placeStar();
    if (sk.type === "brand") return this.castBrand();
    if (sk.type === "chain") return this.castChain();
    if (sk.type === "meteor") return this.castMeteor();
    if (this.t < sk.charge.min) this.chg = 0;                   // 點一下＝最小火球
    var q0 = this.lvOf(sk); if (q0 && q0.L.circle) this.lvfx.castCircle(this.player.controller.pos, q0.el, q0.lv);   // Lv.4／5：起手法陣
    this.state = S.CASTING; this.t = 0; this.launched = false; this.note("CASTING chg=" + this.chg.toFixed(2));
    var b = this.btn(sk); if (b) b.el.classList.remove("sk-chg", "sk-full"), b.el.style.removeProperty("--chg");
    this.bar.style.display = "none";
    this.anim(sk.anim.cast, true).then(function (c) {
      if (self.state !== S.CASTING || self.sk !== sk) return;
      self.clipName = c && c.name; self.castDur = c ? c.duration : 0.9;
    });
    this.castDur = this.castClip ? this.castClip.duration : 0.9;
  };
  P.cancel = function (msg) {
    var sk = this.sk;
    if (this.bl) this.endBlink();
    if (this.ds) this.endDash(true);
    if (this.beacon) this.beacon.drop();
    if (this.tunnel) this.tunnel.preview(null);
    this.rel = null;
    if (sk && sk.type === "truth") this.offTruth();
    if (this.stars) this.stars.aim(null); if (this.sf) this.endStars(true);
    if (this.pen && this.pen.st) this.penUp(true);
    if (this.sky) this.stopSky();
    if (this.px) this.endPhoenix();
    if (this.meteor) { this.meteor.fists(0); this.meteor.fall(false); } if (this.mt) { this.mt.done = true; this.mt = null; this.status.immune = false; }
    if (this.orb) {
      var fz = (this.vx || (sk && sk.vfx) || {}).fizzle;
      if (sk && fz) this.vfx.burst({ pos: this.orb.obj.position, count: fz.count, speed: [0.4, 1.4], life: [0.25, 0.5], size: [0.1, 0.02], color: fz.color, up: 0.6, drag: 2 });
      this.orb.release(); this.orb = null;
    }
    if (sk) { var b = this.btn(sk); if (b) { b.el.classList.remove("sk-chg", "sk-full"); b.el.style.removeProperty("--chg"); } if (msg) this.say(sk, msg, "no"); }
    this.bar.style.display = "none";
    var pl = this.player;
    this.endClip(0.3);
    if (this.terrain) { this.terrain.preview(null); this.tPanel.style.display = "none"; this.tZdrag = null; this.tZtouch = null; }
    if (this.lift) { this.lift.showMark(null); this.lift.showCandidates(null); this.lSel = null; }
    if (this.lift && this.lift.holding) { var Cd = this.player.controller; this.lift.drop({ x: Cd.pos.x + Math.sin(Cd.yaw) * 1.6, z: Cd.pos.z + Math.cos(Cd.yaw) * 1.6 }); this.lThrow = null; }   // 取消＝輕輕放在面前
    this.bar.classList.remove("terra", "side"); this.bar.style.left = this.bar.style.right = this.bar.style.bottom = this.bar.style.top = "";
    this.lock = null; this.aimPt = null; this.aoeDrag = null; this.mark.visible = false; this.area.visible = false; this.showHitMarks(null); if (this.o.dom) this.o.dom.style.cursor = "";
    this.note("CANCEL " + (msg || ""));
    this.state = S.IDLE; this.sk = null; this.clipName = null;
  };
  /** 出手後多久回到待命：出手瞬間＋recover 秒（預設 0.35），不播完 Mixamo 動作後段的收招扭動 */
  P.recoverEnd = function () {
    var sk = this.sk, an = (sk && sk.anim) || {}, rel = sk && sk.type === "charge" ? this.castDur * an.releaseAt : (this.impactAt || 0);
    return Math.min(this.castDur, rel + (an.recover != null ? an.recover : 0.35));
  };
  /** 結束技能動作：上半身層淡出；全身動作且站著時回到待機 */
  P.endClip = function (fade) {
    var pl = this.player, n = this.clipName;
    if (pl.anim.upperOn && pl.anim.stopUpper && !(pl.sm && pl.sm.state === "CLIMB")) pl.anim.stopUpper(fade);   // 上半身層只給技能用：收招時一律收掉（含蓄力循環）
    if (!n) return;
    if (pl.anim.cur === n && pl.sm.state === "IDLE") { pl.anim.play("idle", { fade: fade }); pl.sm.locoClip = null; }
  };
  P.playing = function () { var a = this.player.anim; return a.isPlaying ? a.isPlaying(this.clipName) : a.cur === this.clipName; };
  P.finish = function () {
    var pl = this.player, C = pl.controller;
    this.endClip(0.3);
    if (C && !(pl.sm && pl.sm.state === "CLIMB")) { C.targetYaw = C.yaw; C.faceOverride = null; }   // 面向留在出手方向，不觸發原地轉身
    this.note("IDLE");
    this.state = S.IDLE; this.sk = null; this.clipName = null;
  };

  /** 「正前方」用的方向：一般＝鏡頭前方；2.5D 鏡頭方向固定，改用角色面向（回傳值和 camYaw 同一種算法） */
  P.fwdYaw = function () { return this.o.topView && this.o.topView() ? this.player.controller.yaw + Math.PI : this.o.camYaw(); };
  /** 輔助瞄準：沒拖曳時以「鏡頭正前方」為準（畫面上看得到的前方），拖曳時以拖曳方向為準，選角度最接近、距離最近的目標 */
  /** 可以瞄準的目標；炎陽鎖定另外包含機關核心 */
  P.aimList = function () { if (this.sk && this.sk.type === "chain") return this.linkList(); var a = this.o.targets ? this.o.targets() : [], b = this.sk && this.sk.type === "brand" && this.o.cores; return b ? a.concat(b) : a; };
  P.findTarget = function () {
    var aa = (this.sk && this.sk.aimAssist) || {}, C = this.player.controller, tg = this.aimList();
    var ref, cone;
    if (this.dragYaw != null) { ref = this.dragYaw; cone = (aa.dragCone || 45) * Math.PI / 180; }
    else { var cy = this.o.camYaw ? this.fwdYaw() : C.yaw + Math.PI; ref = Math.atan2(-Math.sin(cy), -Math.cos(cy)); cone = this.o.topView && this.o.topView() ? Math.PI : (aa.cone || 70) * Math.PI / 180; }   // 2.5D：四周都算，面向的優先
    var best = null, bs = 1e9, range = aa.range || (this.sk && this.sk.projectile.range) || 12;
    tg.forEach(function (t) {
      if (t.down) return;
      var dx = t.x - C.pos.x, dz = t.z - C.pos.z, d = Math.hypot(dx, dz); if (d > range || d < 0.3) return;
      var da = Math.abs(NS.math.angleDiff(ref, Math.atan2(dx, dz))); if (da > cone) return;
      var sc = da / cone * 1.4 + d / range;                    // 越靠正前方、越近越優先
      if (sc < bs) { bs = sc; best = t; }
    });
    return best;
  };
  /** 滑鼠瞄準：最後一次操作是滑鼠（不論是按 F，或用滑鼠按住畫面上的技能鈕），且有攝影機與畫布 */
  P.mouseMode = function () { return !!(this.o.camera && this.o.dom && this.mouse && this.ptrType === "mouse"); };
  P.mouseAim = function (groundOnly) {
    var cam = this.o.camera, m = this.mouse, C = this.player.controller, tg = groundOnly ? [] : this.aimList();
    var self = this, best = null, bd = Math.max(60, m.h * 0.12), v = this.tmp2, range = (this.sk.aimAssist && this.sk.aimAssist.range) || (this.sk.projectile && this.sk.projectile.range) || 12;
    tg.forEach(function (t) {                                  // 游標附近（螢幕距離）最近的目標
      if (t.down || Math.hypot(t.x - C.pos.x, t.z - C.pos.z) > range) return;
      v.set(t.x, self.targetY(t) + (t.h || 1.6) * 0.6, t.z).project(cam); if (v.z > 1) return;
      var d = Math.hypot((v.x * 0.5 + 0.5) * m.w - m.x, (-v.y * 0.5 + 0.5) * m.h - m.y);
      if (d < bd) { bd = d; best = t; }
    });
    this.lock = best; this.aimPt = null;
    if (best) { this.aimTo = Math.atan2(best.x - C.pos.x, best.z - C.pos.z); return; }
    this.ndc.set(m.x / m.w * 2 - 1, -(m.y / m.h) * 2 + 1);   // 沒有目標：打向游標下的地面
    this.ray.setFromCamera(this.ndc, cam);
    var rd = this.ray.ray, k = this.rayGround(rd);                 // 打向游標下的地面（順著地形起伏）
    if (k > 0) {
      var p = rd.origin.clone().addScaledVector(rd.direction, k);
      var far = Math.hypot(p.x - C.pos.x, p.z - C.pos.z) > 0.6; if (far || this.sk.type === "terrain") this.aimPt = p;      // 大地藍圖可以指到自己腳邊（站立處會自動扣除）
      if (far) this.aimTo = Math.atan2(p.x - C.pos.x, p.z - C.pos.z);
    }
  };
  /** 滑鼠射線打到地面的距離：沿射線前進，第一次低於地面時二分逼近；打不到就用和角色同高的平面 */
  P.rayGround = function (rd) {
    var C = this.player.controller, y0 = C.pos.y; if (rd.direction.y >= -0.001) return -1;
    var flat = (y0 - rd.origin.y) / rd.direction.y; if (!C.groundAt) return flat;
    function under(k) { var x = rd.origin.x + rd.direction.x * k, z = rd.origin.z + rd.direction.z * k, g = C.groundAt(x, z, y0 + 2.5); return g != null && Math.abs(g - y0) < 6 && rd.origin.y + rd.direction.y * k <= g; }
    var k0 = Math.max(0, (y0 + 6 - rd.origin.y) / rd.direction.y), end = Math.min(k0 + 60, (y0 - 6 - rd.origin.y) / rd.direction.y), st = 0.4, k, a, b, i;
    for (k = k0; k <= end; k += st) if (under(k)) { a = Math.max(0, k - st); b = k; for (i = 0; i < 6; i++) { k = (a + b) / 2; if (under(k)) b = k; else a = k; } return b; }
    return flat;
  };
  P.retarget = function () {
    var t = this.findTarget(), C = this.player.controller;
    this.lock = t;
    if (t) this.aimTo = Math.atan2(t.x - C.pos.x, t.z - C.pos.z);
    else if (this.dragYaw != null) this.aimTo = this.dragYaw;
  };
  /** 施放者的元素：目前法杖水晶的顏色最接近設定檔哪個元素的 crystal（快取到換法杖為止）。沒有法杖＝null */
  P.elementNow = function () {
    var any = NS.SkillBook && NS.SkillBook.castEl && NS.SkillBook.castEl(); if (any) return any;   // 不分屬性的套裝：依目前選的元素技能書
    var rig = this.player.rig, staff = rig && rig.props && rig.props.staff, cm = staff && staff.userData && staff.userData.crystal;
    if (!cm) return null;
    if (this._elStaff === staff) return this._elId;
    var THREE = this.THREE, c = cm.color.clone(); if (c.convertLinearToSRGB) c.convertLinearToSRGB();
    var best = null, bd = 1e9, els = this.cfg.elements;
    Object.keys(els).forEach(function (k) {
      if (els[k].crystal == null) return;
      var e = new THREE.Color(els[k].crystal), d = Math.pow(e.r - c.r, 2) + Math.pow(e.g - c.g, 2) + Math.pow(e.b - c.b, 2);
      if (d < bd) { bd = d; best = k; }
    });
    this._elStaff = staff; this._elId = best;
    return best;
  };
  /** 這個技能在目前元素的特效：有 variants[元素] 就用它，否則用技能本身的 vfx（能量球的火元素＝火球） */
  P.vfxOf = function (sk) {
    var el = this.elementNow(), v = el && sk.variants && sk.variants[el];
    return v || sk.vfx;
  };
  /** 技能進行中由技能系統自己轉向（平滑轉到瞄準方向），並讓控制器的目標方向＝目前方向，狀態機就不會插入轉身動作 */
  P.holdYaw = function (dt) {
    var C = this.player.controller;
    if (dt && this.aimTo != null) C.yaw = NS.math.dampAngle(C.yaw, this.aimTo, 14, dt);
    C.targetYaw = C.yaw; C.faceOverride = C.yaw;
  };
  /** 發射點：法杖頂端（導師造型）；沒有法杖就用右手，右手拿著東西（職場菁英的筆電）就用空著的左手 */
  P.tipPos = function (out) {
    var rig = this.player.rig, staff = rig && rig.props && rig.props.staff;
    if (staff && staff.visible !== false) {
      if (this.tipObj !== staff) {                               // 第一次：算出法杖最高點（法杖本地座標）
        var top = 0;
        staff.traverse(function (m) { if (!m.isMesh || !m.geometry) return; m.geometry.computeBoundingBox(); top = Math.max(top, m.position.y + m.geometry.boundingBox.max.y * m.scale.y); });
        this.tipObj = staff; this.tipY = top + 0.06;
      }
      return staff.localToWorld(out.set(0, this.tipY, 0));
    }
    var hand = rig && rig.bones && (rig.props && rig.props.book && rig.bones.LeftHand || rig.bones.RightHand);
    if (hand) return hand.getWorldPosition(out);
    var c = this.player.controller.pos; return out.set(c.x, c.y + 1.2, c.z);
  };

  P.launch = function () {
    var sk = this.sk, pr = sk.projectile, k = this.chg, C = this.player.controller, THREE = this.THREE;
    var start = this.tipPos(new THREE.Vector3()), yaw = C.yaw;
    var fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), lk = this.lock && !this.lock.down ? this.lock : null;
    // 有鎖定：直接朝目標；沒鎖定：朝「角色正前方 6 公尺」那一點（法杖在右側，這樣火球才會回到瞄準線上）
    var ap = !lk && this.aimPt ? this.aimPt : null;
    var dir = lk ? new THREE.Vector3(lk.x - start.x, 0, lk.z - start.z).normalize()
      : ap ? new THREE.Vector3(ap.x - start.x, 0, ap.z - start.z).normalize()
      : new THREE.Vector3(C.pos.x + fwd.x * 6 - start.x, 0, C.pos.z + fwd.z * 6 - start.z).normalize();
    start.addScaledVector(dir, 0.25);
    var p = { sk: sk, pos: start, dir: dir, speed: lerp(pr.speed[0], pr.speed[1], k), r: lerp(pr.radius[0], pr.radius[1], k),
      power: Math.round(lerp(sk.power.min, sk.power.max, k)), splash: lerp(pr.splash[0], pr.splash[1], k), dist: 0, k: k, t: 0, trailAcc: 0, target: lk };
    this.lock = null; this.aimPt = null; this.mark.visible = false; if (this.o.dom) this.o.dom.style.cursor = "";
    var q = this.lvOf(sk);
    if (q) {                                                  // 技能等級：球的大小、速度、爆炸範圍、拖尾密度＋等級特效（拖尾絲帶、環繞物、伴隨光彈）
      p.r *= q.L.size; p.speed *= q.L.speed || 1; p.splash *= q.L.splash || 1; p.trailMul = q.L.trail; p.q = q;
      p.lx = this.lvfx.orbAttach(p, q.el, q.lv);
    }
    p.vx = this.vx || sk.vfx;
    if (p.lx && p.lx.solo) { if (this.orb) this.orb.release(); p.solo = true; p.orb = { set: function () {}, release: function () {} }; }   // 地元素：換成岩核能量球
    else p.orb = this.orb || this.vfx.orb({ color: p.vx.core, glow: p.vx.glow, hot: p.vx.hot });
    this.orb = null;
    this.projectiles.push(p);
    this.cdEnd[sk.id] = now() + sk.cooldown; this.cdLen = sk.cooldown;
    this.say(sk, sk.short + (k >= 0.99 ? "（滿蓄力）" : k > 0.05 ? "（蓄力 " + Math.round(k * 100) + "%）" : ""), "ok");
    this.vfx.burst({ pos: start, count: 10, speed: [1, 2.5], life: [0.15, 0.3], size: [0.12, 0.02], color: p.vx.trail.color, dir: dir, spread: 0.6 });
    this.note("ACTIVE power=" + p.power);
  };
  P.explode = function (p, why, hitT) {
    var sk = p.sk, v = p.vx.explode, pos = p.pos, self = this, THREE = this.THREE;
    var scale = 0.7 + p.k * 0.6;
    if (!p.solo) {
    this.vfx.flash({ pos: pos, color: v.flash, r0: p.r, r1: p.r * 4.2 * scale, dur: 0.3 });
    this.vfx.burst({ pos: pos, count: Math.round(v.count * scale), speed: [1.2, 4.2 * scale], life: [0.35, 0.8], size: [0.22 * scale, 0.03], color: v.color, up: 1, drag: 2.4, gravity: 2.5, jitter: 0.05 });
    this.vfx.burst({ pos: pos, count: 12, speed: [0.3, 1], life: [0.6, 1.1], size: [0.3 * scale, 0.5 * scale], color: p.vx.smoke || [0xff8a3a, 0x6a5a54], up: 0.8, drag: 1.5, alpha: 0.45 });   // 熱氣＋煙（各元素不同）
    var g = pos.clone(), gy0 = this.groundY(pos.x, pos.z, pos.y); g.y = gy0 + 0.03;
    this.vfx.shockwave({ pos: g, color: v.ring, r0: 0.15, r1: p.splash * 1.6, dur: 0.45, opacity: 0.85 });
    if (pos.y - gy0 > 0.4) this.vfx.shockwave({ pos: pos.clone(), color: v.flash, r0: 0.1, r1: p.splash, dur: 0.3, opacity: 0.6, flat: false, faceCam: true });
    }
    // 範圍傷害：爆炸半徑內的目標都會被擊中（同一目標只算一次）
    var hits = 0, tg = this.o.targets ? this.o.targets() : [];
    tg.forEach(function (t) {
      var dx = t.x - pos.x, dz = t.z - pos.z, d = Math.hypot(dx, dz);
      if (t === hitT || (d < t.r + p.splash && pos.y < self.targetY(t) + (t.h || 2) + p.splash)) {
        var fall = t === hitT ? 1 : Math.max(0.4, 1 - d / (t.r + p.splash));
        var dir = d > 0.001 ? new THREE.Vector3(dx / d, 0, dz / d) : p.dir.clone();
        self.dealHit(t, sk, Math.max(1, Math.round(p.power * fall)), pos, dir, p.q);
        hits++;
      }
    });
    if (this.o.onArea) this.o.onArea(pos, p.splash);
    this.note("EXPLODE " + why + " hits=" + hits);
    if (p.lx) { p.lx.hit(pos, p.splash); p.lx.release(); p.lx = null; }
    p.orb.release(); p.dead = true;
    if (self.o.onExplode) self.o.onExplode(p, why, hits);
  };

  /* ---------- 每幀 ---------- */
  P.update = function (dt) {
    if (this.ss && this.ss.q && !this.sf && this.player.sm.state !== "CLIMB") this.goStars(this.ss.sk);      // 星盤投影：途中多按的那一下，落地後接著走（要在取用 this.sk 之前）
    var pl = this.player, sk = this.sk, i;
    if (this.state !== S.IDLE && !moving(pl)) this.holdYaw(dt);   // 移動中：面向交給移動方向（法術照樣飛向目標）
    if (this.aoe) this.aoe.update(dt);
    if (this.lvfx) this.lvfx.update(dt);
    if (this.efx) this.efx.update(dt);
    if (this.wfx) this.wfx.update(dt);
    if (this.wdfx) this.wdfx.update(dt);
    if (this.terrain) this.terrain.update(dt);
    if ((this._avT = (this._avT || 0) + dt) > 0.5) {           // 換法杖（元素）後：只限某元素的技能顯示／隱藏
      this._avT = 0; var ak = this.availList().join();
      if (this.dashFx && this.elementNow() === "fire" && this.state === S.IDLE) { this.dashFx.warm(); if (this.guard) this.guard.warm(); if (this.phx) this.phx.warm(); if (this.meteor) this.meteor.warm(); }
      if (this.beacon && this.state === S.IDLE && this.elementNow() === "wind") { this.beacon.warm(); if (this.wdfx) this.wdfx.warm(); if (this.chain) this.chain.warm(); if (this.tunnel) this.tunnel.warm(); if (this.gale) this.gale.warm(); if (this.col) this.col.warm(); }
      if (this.stars && this.state === S.IDLE && this.elementNow() === "light") { this.stars.warm(); if (this.renew) this.renew.warm(); if (this.bridge) this.bridge.warm(); if (this.skyFx) this.skyFx.warm(); }
      if (ak !== this.availKey) { this.refresh(); if (this.o.onAvail) this.o.onAvail(this.availList()); }
    }
    if (this.lift) this.updateLift(dt);
    if (this.ward) this.updateStatus(dt);
    if (this.pulse) this.pulse.update(dt);
    if (this.bulwark) this.updateBulwark(dt);
    if (this.sonar) this.sonar.update(dt, this.player.controller.pos);
    if (this.mirror) this.mirror.update(dt, this.o.camera);
    if (this.still) this.still.update(dt);
    if (this.skin && this.status.fluid && !this.skin.update(dt)) this.endFluid();
    else if (this.skin && this.skin.melt) this.skin.meltStep(dt);
    if (this.tai) this.tai.update(dt);
    if (this.scan) { if (!(sk && sk.type === "scan" && this.state === S.CHARGING)) this.scan.hideAim(); this.scan.update(dt); if (this.elementNow() === "water") this.scan.touch(this.player.controller.pos); }   // 只有水元素導師碰到顯形中的物件才會解除隱藏
    if (this.blinkFx) this.blinkFx.update(dt);
    if (this.dashFx) this.dashFx.update(dt); this.updateCharges();
    if (this.brand) this.brand.update(dt);
    if (this.guard) this.updateGuard(dt);
    if (this.phx) { this.recordSafe(dt); this.phx.update(dt); }
    if (this.meteor) this.meteor.update(dt);
    if (this.beacon) this.beacon.update(dt);
    if (this.truth) this.truth.update(dt);
    if (this.stars) this.updateStars(dt);
    if (this.renew) this.updateRenew(dt);
    if (this.bridge) this.updatePen(dt);
    if (this.skyFx) this.updateSky(dt);
    if (this.chain) this.updateChain(dt);
    if (this.tunnel) this.updateRide(dt);
    if (this.gale) this.updateGale(dt);
    if (this.col) this.updateUpdraft(dt);
    if (sk && sk.type === "blink") this.updateBlink(dt);
    else if (sk && sk.type === "brand") this.updateBrand(dt);
    else if (sk && sk.type === "chain") this.updateChainCast(dt);
    else if (sk && sk.type === "gale") this.updateGaleCast(dt);
    else if (sk && sk.type === "renew") this.updateRenewCast(dt);
    else if (sk && sk.type === "sky") { if (!this.sky) this.finish(); }
    else if (sk && sk.type === "bridge") { if (!this.pen || !this.pen.st) this.finish(); }
    else if (sk && sk.type === "meteor") this.updateMeteor(dt);
    else if (sk && sk.type === "phoenix") { this.t += dt; if (!this.px) this.finish(); }
    else if (sk && sk.type === "parry") { this.t += dt; if (this.t >= this.recoverEnd() || (this.clipName && !this.playing())) this.finish(); }
    else if (sk && sk.type === "dash") this.updateDash(dt);
    else if (sk && sk.type === "lift") { /* 搬運：在 updateLift 處理 */ }
    else if (sk && sk.type === "ward") this.updateWard(dt);
    else if (sk && sk.type === "pulse") this.updatePulse(dt);
    else if (sk && sk.type === "bulwark") this.updateBulwarkCast(dt);
    else if (sk && sk.type === "fluid") this.updateFluidCast(dt);
    else if (sk && sk.type === "mirror") this.updateMirrorCast(dt);
    else if (sk && sk.type === "sonar") this.updateSonarCast(dt);
    else if (sk && sk.type === "truth") this.updateTruth(dt);
    else if (sk && sk.type === "astral") this.updateStarCast(dt);
    else if (sk && sk.type === "scan") { if (this.state === S.CHARGING) this.updateScanAim(dt); else this.updateScanCast(dt); }
    else if (sk && sk.type === "terrain") this.updateTerrain(dt);
    else if (sk && (sk.type === "aoe" || sk.type === "still" || sk.type === "beacon" || sk.type === "tunnel" || sk.type === "updraft")) this.updateAoe(dt);
    // 蓄力
    else if (this.state === S.CHARGING) {
      this.t += dt;
      if (pl.interaction && (pl.interaction.held || pl.interaction.pending)) { this.cancel("拿取物品中斷了蓄力"); }
      else if ((pl.sm.state === "JUMP" || pl.sm.state === "CLIMB")) { this.cancel("跳躍中斷了蓄力"); }
      else if (this.clipName && !this.playing()) { this.cancel("被其他動作打斷"); }
      else {
        this.chg = Math.min(1, Math.max(0, (this.t - sk.charge.min * 0.5) / (sk.charge.full - sk.charge.min * 0.5)));
        var tp = this.tipPos(this.tip), k = this.chg, pulse = 1 + Math.sin(this.t * (k >= 1 ? 18 : 9)) * (k >= 1 ? 0.12 : 0.05);
        this.orb.set(tp, lerp(0.05, sk.projectile.radius[1], k) * pulse, 0.6 + 0.4 * k);
        this._acc = (this._acc || 0) + dt * this.vx.charge.rate * (0.5 + k);
        while (this._acc >= 1) { this._acc -= 1; this.vfx.converge({ to: tp, count: 1, radius: 0.5 + 0.3 * k, life: [0.3, 0.5], size: [0.09, 0.02], color: this.vx.charge.color }); }
        if (this.mouseMode()) this.mouseAim();                       // 電腦：跟著滑鼠游標
        else if (!this.lock || this.lock.down) this.retarget();      // 目標倒下或剛走進範圍：重新鎖定
        var b = this.btn(sk); if (b) { b.el.style.setProperty("--chg", k.toFixed(2)); b.el.classList.toggle("sk-full", k >= 1); }
        this.bar.querySelector("i").style.width = Math.round(k * 100) + "%";
        var ic = { earth: "🌿", water: "💧", fire: "🔥", wind: "🌪️", light: "✨" }[this.elem] || "🔮";
        this.bar.querySelector("b").textContent = (k >= 1 ? ic + " 蓄滿！放開發射" : ic + " 蓄力 " + Math.round(k * 100) + "%") + (this.lock ? "・🎯 已鎖定" : this.aimPt ? "・📍 指向地點" : "");
        if (this.t > sk.charge.autoRelease) this.release();
      }
    } else if (this.state === S.CASTING) {
      this.t += dt;
      if (!this.launched) {
        {
          this.orb.set(this.tipPos(this.tip), lerp(0.05, sk.projectile.radius[1], this.chg), 1);
          if (this.t >= this.castDur * sk.anim.releaseAt) { this.launch(); this.launched = true; this.state = S.RECOVERY; this.note("RECOVERY"); }
        }
      }
    } else if (this.state === S.RECOVERY) {
      this.t += dt;
      if (this.t >= this.recoverEnd() || (this.clipName && !this.playing())) this.finish();
    }
    // 鎖定標記：目標腳下的橘色光圈（蓄力、施展中顯示）
    var aiming = this.state === S.CHARGING || this.state === S.CASTING;
    var lk = aiming && this.lock && !this.lock.down ? this.lock : null, ap = aiming && !lk && !(this.sk && (this.sk.type === "aoe" || this.sk.type === "still" || this.sk.type === "beacon" || this.sk.type === "tunnel" || this.sk.type === "updraft" || this.sk.type === "terrain")) ? this.aimPt : null;   // 範圍技用範圍圈代替地點小圈
    this.mark.visible = !!(lk || ap);
    if (lk || ap) {
      var ps = 1 + Math.sin(now() * 8) * 0.08;
      this.layFlat(this.mark, lk ? lk.x : ap.x, lk ? this.targetY(lk) : this.groundY(ap.x, ap.z), lk ? lk.z : ap.z, (lk ? (lk.r + 0.2) / 0.4 : 0.55) * ps);
      this.mark.material.opacity = lk ? 0.9 : 0.6;
    }
    if (lk) { if (!this.lockArrow) this.lockArrow = this.mkArrow(0xff7a1a); this.putArrow(this.lockArrow, lk); } else if (this.lockArrow) this.lockArrow.visible = false;
    // 火球飛行（ACTIVE）：和角色動作分開，角色可以先動
    for (i = this.projectiles.length - 1; i >= 0; i--) {
      var p = this.projectiles[i]; if (p.dead) { this.projectiles.splice(i, 1); continue; }
      this.stepProjectile(p, dt);
      if (p.dead) this.projectiles.splice(i, 1);
    }
    // 冷卻遮罩
    var self = this, t = now(), cut = this.cdCut, ck = cut ? cutEase((t - cut.at) / CUT) : 0; if (ck >= 1) cut = this.cdCut = null;
    this.list.forEach(function (s) {
      var left = (self.ch && s.type === "chain") || (s.type === "fluid" && self.status && self.status.fluid && self.tai && self.tai.n) ? 0 : (self.cdEnd[s.id] || 0) - t;      // 連線中按鈕是「拉近」，先不顯示冷卻
      if (cut && cut.ex[s.id] && left > 0) left = left + cut.ex[s.id] * (1 - ck);      // 冷卻剛被縮短：遮罩快速收到新的位置
      self.act.setCooldown("sk_" + s.id, left > 0 ? left / s.cooldown : 0, left > 0 ? Math.ceil(left) : 0);
      var held = pl.interaction && (pl.interaction.held || pl.interaction.pending);
      self.act.setUnavailable("sk_" + s.id, self.state === S.IDLE && (!!held || (pl.sm.state === "JUMP" && s.type !== "dash" && s.type !== "phoenix" && s.type !== "meteor") || pl.sm.state === "CLIMB"));
    });
  };
  /* ---------- 範圍技（技能 3「範圍魔法」）---------- */
  /** 範圍中心：鎖定的目標 → 滑鼠指的地點（超過施放距離就拉回）→ 角色正前方 */
  P.aoeCenter = function (out) { this.aoeXZ(out); out.y = this.groundY(out.x, out.z); return out; };   // 高度＝那一點的地面
  P.aoeXZ = function (out) {
    var sk = this.sk, A = sk.area, C = this.player.controller;
    if (this.aoeDrag) return out.set(C.pos.x + Math.sin(this.aoeDrag.yaw) * this.aoeDrag.dist, C.pos.y, C.pos.z + Math.cos(this.aoeDrag.yaw) * this.aoeDrag.dist);
    if (this.aimPt) {
      var dx = this.aimPt.x - C.pos.x, dz = this.aimPt.z - C.pos.z, d = Math.hypot(dx, dz), m = d > A.range ? A.range / d : 1;
      return out.set(C.pos.x + dx * m, C.pos.y, C.pos.z + dz * m);
    }
    // 沒拖曳、沒滑鼠：放在「鏡頭看出去的正前方」（一定在畫面上），角色會轉過去
    var fy = this.o.camYaw ? Math.atan2(-Math.sin(this.fwdYaw()), -Math.cos(this.fwdYaw())) : C.yaw;
    return out.set(C.pos.x + Math.sin(fy) * A.dist, C.pos.y, C.pos.z + Math.cos(fy) * A.dist);
  };
  P.updateAoe = function (dt) {
    if (!this.sk) return;                                      // 這一格剛被風柱吹起來，施法已經結束
    var pl = this.player, sk = this.sk, A = sk.area;
    if (this.state === S.CHARGING) {                           // 瞄準中：範圍圈跟著目標／游標
      this.t += dt;
      if (pl.interaction && (pl.interaction.held || pl.interaction.pending)) { this.cancel("拿取物品中斷了施法"); return; }
      if ((pl.sm.state === "JUMP" || pl.sm.state === "CLIMB")) { this.cancel("跳躍中斷了施法"); return; }
      if (this.mouseMode()) this.mouseAim(true);              // 電腦：範圍跟著游標下的地面（不鎖定目標）
      this.lock = null;
      var c = sk.type === "tunnel" ? this.tunnelAim() : this.aoeCenter(this.aoeC), ps = 1 + Math.sin(now() * 6) * 0.03, C = this.player.controller;
      if (sk.type === "still" && this.wfx) { this.layFlat(this.wfx.aimMesh(), c.x, c.y, c.z, sk.area.radius); this.wfx.aimOn(sk.area.radius); }      // 止水領域：水波瞄準圈
      else { this.area.visible = true; this.layFlat(this.area, c.x, c.y, c.z, this.aoeR(sk) * ps); }
      if (Math.hypot(c.x - C.pos.x, c.z - C.pos.z) > 0.6) this.aimTo = Math.atan2(c.x - C.pos.x, c.z - C.pos.z);   // 角色面向範圍
      if (sk.type === "aoe") this.showHitMarks(c, this.aoeR(sk));
      if (this.t > sk.charge.autoRelease) this.release();
    } else if (this.state === S.CASTING) {                     // 施展：動作播放到出手瞬間＝特效爆發（傷害結算）
      this.t += dt;
      if (this.t >= this.impactAt) { this.showHitMarks(null); if (sk.type === "still") this.throwStill(); else if (sk.type === "beacon") this.sendBeacon(); else if (sk.type === "tunnel") this.shootTunnel(); else if (sk.type === "updraft") this.raiseUpdraft(); this.state = S.RECOVERY; this.note("RECOVERY"); }
    } else if (this.state === S.RECOVERY) {
      this.t += dt;
      if (this.t >= this.recoverEnd() || (this.clipName && !this.playing())) this.finish();
    }
  };
  /* ---------- 柔水化勁（水元素特殊技能 5）---------- */
  P.updateFluidCast = function (dt) {
    if (this.rel) return this.updatePush(dt);
    var sk = this.sk; this.t += dt; if (this.wfx && this.state === S.CASTING && this.t - dt <= 0) this.wfx.cast(this.impactAt);
    if (this.state === S.CASTING && !this.deployed && this.t >= this.impactAt) { this.deployed = true; this.fluidCfg = sk; this.status.fluid = true; this.status.boost = false; this.skin.start(sk.fluid.duration); this._abs = {}; if (this.tai) { this.tai.start(); var c0 = this.player.controller.pos; for (var i = 0; i < (sk.fluid.first || 0); i++) this.tai.add({ x: c0.x, y: c0.y + 0.1, z: c0.z }); } this.state = S.RECOVERY; this.note("FLUID on"); }
    else if (this.state === S.RECOVERY && (this.t >= this.recoverEnd() || (this.clipName && !this.playing()))) this.finish();
  };
  P.endFluid = function () { this.status.fluid = this.status.boost = false; this.syncBuff(); if (this.skin.on) this.skin.stop(); if (this.tai) this.tai.stop(); this.note("FLUID off"); };
  /** 還：朝滑鼠方向推出（手機：面前 60 度內最近的怪獸或火徑、泥沼，沒有就朝面向） */
  P.beginPush = function (sk) {
    var pl = this.player, C = pl.controller, st = pl.sm.state, it = pl.interaction, n = this.tai.n, why = this.state !== S.IDLE ? "上一招還沒結束" : n < 1 ? "沒有勁珠：先化解一次衝擊" : it && (it.held || it.pending) ? "先放下手上的物品" : st === "JUMP" ? "落地後才能推出" : st === "CLIMB" ? "攀爬中不能推出" : st === "HURT" ? "受擊中不能推出" : null; if (why) { this.say(sk, why, "no"); return false; }
    var self = this, A = sk.fluid.push, B = A.levels[n - 1], an = A.anim, sp = an.speed || 1, best = null, bd = B.range;
    this.sk = sk; this.t = 0; this.chg = 0; this.orb = null; this.clipName = null; this.lock = null; this.aimPt = null; this.aimTo = null; this.dragYaw = null; this.elem = this.elementNow();
    if (this.ptrType !== "touch" && !(this.o.input && this.o.input.touchUI) && this.mouseMode() && !this.mouse.ui) { this.mouseAim(true); if (this.aimPt) this.aimTo = Math.atan2(this.aimPt.x - C.pos.x, this.aimPt.z - C.pos.z); }
    else (this.o.monsters ? this.o.monsters() : []).filter(function (m) { return !m.down && !m.dead; }).concat(this.o.washables ? this.o.washables().reduce(function (a, h) { return a.concat(h.dirty()); }, []) : []).forEach(function (m) { var d = Math.hypot(m.x - C.pos.x, m.z - C.pos.z), a = Math.atan2(m.x - C.pos.x, m.z - C.pos.z) - C.yaw; if (d < bd && d > 0.05 && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 1.05) { bd = d; best = m; self.aimTo = Math.atan2(m.x - C.pos.x, m.z - C.pos.z); } });
    if (this.aimTo == null) this.aimTo = C.yaw; this.rel = { n: n, B: B, seen: [], hit: 0, wash: {} }; this.state = S.CASTING; this.deployed = false; this.castDur = (an.dur || 2) / sp; this.impactAt = this.castDur * an.releaseAt; this.holdYaw(); if (!moving(pl)) pl.sm.locoClip = "idle";
    this.anim(an.cast, true, sp).then(function (c) { if (self.sk === sk && self.rel && c && self.state !== S.IDLE) { self.clipName = c.name; self.castDur = c.duration / sp; if (!self.deployed) self.impactAt = Math.min(0.6, self.castDur * an.releaseAt); } });
    this.bar.style.display = "none"; this.note("PUSH n=" + n); return true;
  };
  P.updatePush = function (dt) {
    var R = this.rel, sk = this.sk, C = this.player.controller, self = this; this.t += dt; this.holdYaw(dt);
    if (this.state === S.CASTING && !this.deployed && this.t >= this.impactAt) {
      this.deployed = true; C.yaw = this.aimTo; this.holdYaw(); var B = R.B, yaw = this.aimTo, p = { x: C.pos.x, y: C.pos.y, z: C.pos.z }, half = B.fan * Math.PI / 360;
      this.tai.push({ n: R.n, pos: p, yaw: yaw, range: B.range, fan: B.fan, onFront: function (r) { self.pushFront(R, p, yaw, half, r, sk); } });
      this.act.vibrate(10 + R.n * 8); this.say(sk, B.name, "ok"); this.state = S.RECOVERY;
    } else if (this.state === S.RECOVERY && (this.t >= this.recoverEnd() || (this.clipName && !this.playing()))) { this.rel = null; this.finish(); }
  };
  /** 水浪前緣到達時：推開怪獸（不造成傷害）、澆熄火、沖散泥沼 */
  P.pushFront = function (R, p, yaw, half, r, sk) {
    var B = R.B, self = this; function inFan(x, z, pad) { var dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz) - yaw; return d - (pad || 0) <= r && (d < 0.6 || Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) <= half + Math.asin(Math.min(1, (pad || 0) / Math.max(d, 0.01)))); }
    (this.o.monsters ? this.o.monsters() : []).forEach(function (m) { if (m.down || m.dead || R.seen.indexOf(m) >= 0 || Math.abs((m.y || 0) - p.y) > 2 || !inFan(m.x, m.z, m.r || 0.4)) return; R.seen.push(m); var dx = m.x - p.x, dz = m.z - p.z, d = Math.hypot(dx, dz) || 1, ok = self.o.shove && self.o.shove(m, dx / d, dz / d, B.force); if (ok) R.hit++; self.wfx.crown({ x: m.x, y: m.y || 0, z: m.z }, 0.6 + (m.r || 0.4) * 0.5, 0.6, { teal: 0.8, drops: 8 }); });
    if (this.o.washables) this.o.washables().forEach(function (h) { h.wash(p, inFan, sk.fluid.push.wash, function (k, x, z) { self.wfx.ripple({ x: x, y: p.y, z: z }, 1.6, { dur: 1.1, teal: 0.5 }); self.note("WASH " + k); self.say(sk, k === "fire" ? "火徑澆熄了" : k === "wheel" ? "水車轉動了" : "泥沼沖散了", "ok"); }); });
  };
  var ABS = { hit: "擊退", stun: "暈眩", pull: "拉扯", swamp: "泥沼", fire: "灼燒", burn: "灼燒", fall: "墜落" };
  /** 化解一次衝擊；持續型（泥沼、灼燒、拉扯）每 0.6 秒泛一次波紋 */
  P.absorb = function (kind, from) {
    var st = this.status; if (!st.fluid || !this.skin) return false; var C = this.player.controller, t = now(), last = this._abs || (this._abs = {}), cont = kind === "swamp" || kind === "fire" || kind === "burn" || kind === "pull", fresh = !cont || t - (last[kind] || -9) > 1.6, got = false;      // 持續型：每次踏進去只算一次
    if (cont && t - (last[kind] || -9) < 0.6) return true; last[kind] = t;
    var p = { x: C.pos.x, y: C.pos.y + 0.1, z: C.pos.z }; if (from) { var dx = from.x - p.x, dz = from.z - p.z, d = Math.hypot(dx, dz) || 1; p.x += dx / d * 0.24; p.z += dz / d * 0.24; p.y = C.pos.y + 0.6; }
    this.skin.hit(p, cont ? 0.35 : 1, from); if (this.tai) { this.tai.hit(from, cont ? 0.35 : 1); this.tai.kind(kind, p); got = fresh && this.tai.add(p, kind); }
    if (!st.boost) { st.boost = true; this.skin.boost = 1; C.buffScale = this.fluidCfg.fluid.speed; this.say(this.fluidCfg, "化解" + (ABS[kind] || "衝擊") + "：移動速度 +" + Math.round((C.buffScale - 1) * 100) + "%", "ok"); }
    else if (got) this.say(this.fluidCfg, "化解" + (ABS[kind] || "衝擊") + "：勁珠 " + this.tai.n + "/" + this.tai.max, "ok");
    return true;
  };
  /* ---------- 水鏡回溯（水元素特殊技能 3）---------- */
  P.updateMirrorCast = function (dt) {
    var sk = this.sk, C = this.player.controller, m = sk.mirror;
    this.t += dt; if (this.wfx && this.state === S.CASTING && this.t - dt <= 0) this.wfx.cast(this.impactAt);
    if (this.state === S.CASTING && !this.deployed && this.t >= this.impactAt) {
      this.deployed = true; var ev = this.mirEv || [], y = C.yaw;
      var cy = this.o.camYaw ? this.o.camYaw() : y + Math.PI, sn = Math.sin(cy), cs = Math.cos(cy);      // 以畫面方向擺放：鏡頭怎麼轉都在角色左前方
      this.mirror.show({ x: C.pos.x - sn * m.ahead - cs * m.side, y: C.pos.y + m.height, z: C.pos.z - cs * m.ahead + sn * m.side, h: m.height }, cy, ev, ev.length ? m.duration : m.calm);
      this.say(sk, ev.length ? sk.label + "：重現 " + Math.min(8, ev.length) + " 個變化" : "過去 " + m.span + " 秒沒有機關變化", ev.length ? "ok" : "no");
      this.state = S.RECOVERY; this.note("MIRROR n=" + ev.length);
    } else if (this.state === S.RECOVERY && (this.t >= this.recoverEnd() || (this.clipName && !this.playing()))) this.finish();
  };
  /* ---------- 水波聲納（水元素特殊技能 2「靈泉聲納」）---------- */
  P.updateSonarCast = function (dt) {
    var C = this.player.controller;
    this.t += dt;
    if (this.state === S.CHARGING) this.sonar.charge(C.pos, true);
    else if (this.state === S.RECOVERY && this.t >= this.recoverEnd()) this.finish();
  };
  /** 聲納要找的目標：敵人、任務目標、陷阱與隱藏物件 */
  P.sonarItems = function (mark) {   // mark：標記秒數（隱身的怪獸現形同樣秒數）
    var self = this, items = [], mons = this.o.monsters ? this.o.monsters() : [], ids = {};
    mons.forEach(function (m, i) {
      var key = "m:" + (m.id || m.name || i); ids[key] = 1;
      items.push({ key: key, type: "enemy", h: m.h || 1.6, pos: function () { return m.ready === false || m.dead || m.down ? null : { x: m.x, y: m.y || 0, z: m.z }; },
        onHit: function () { if (m.reveal) m.reveal(mark); } });   // 隱身的怪獸（例如練習場的能量吸血鬼）：現形時間＝聲納標記時間
    });
    (this.o.targets ? this.o.targets() : []).forEach(function (t, i) {
      if (mons.indexOf(t) >= 0) return;
      items.push({ key: "t:" + (t.id || i), type: "goal", h: t.h || 1.5, pos: function () { return t.down ? null : { x: t.x, y: 0, z: t.z }; } });
    });
    var sc = this.scan;
    (this.o.hiddenObjects || []).forEach(function (h) {
      if (h.unlocked && h.kind === "path") return;
      items.push({ key: "h:" + h.id, type: h.kind === "trap" ? "trap" : "goal", noMark: h.kind === "path", h: h.kind === "chest" ? 0.6 : h.kind === "trap" ? 0.2 : 0.4,
        pos: function () { return h.gone ? null : { x: h.x, y: h.y0 || 0, z: h.z }; }, onHit: function () { if (sc && !h.unlocked) sc.reveal(h, 6); } });
    });
    return items;
  };
  P.castSonar = function () {
    var sk = this.sk, C = this.player.controller, self = this;
    this.sonar.charge(C.pos, false);
    var n = this.sonar.fire({ x: C.pos.x, y: C.pos.y, z: C.pos.z }, sk.sonar.radius, this.sonarItems(sk.sonar.mark), { mark: sk.sonar.mark });
    if (!this.clipName) this.anim(sk.anim.cast, true).then(function (c) { if (self.sk === sk && c) self.clipName = c.name; });   // 點一下：動作還沒開始就放開
    this.cdEnd[sk.id] = now() + sk.cooldown;
    this.say(sk, n ? sk.label + "：標記 " + n + " 個" : "附近 " + sk.sonar.radius + " 公尺內沒有目標", n ? "ok" : "no");
    this.state = S.RECOVERY; this.t = 0; this.impactAt = 0; this.castDur = 9; this.note("SONAR n=" + n);
  };
  /* ---------- 水波掃描（水元素特殊技能 1「潮汐之眼」）---------- */
  /** 瞄準中：角色轉向瞄準方向，地上顯示掃描扇形 */
  P.updateScanAim = function (dt) {
    var C = this.player.controller;
    this.t += dt;
    if (this.mouseMode()) this.mouseAim(true);                 // 電腦：滑鼠指向地面的方向
    this.holdYaw(dt);
    this.scan.showAim({ x: C.pos.x, y: C.pos.y, z: C.pos.z }, this.aimTo != null ? this.aimTo : C.yaw, this.sk.scan);
  };
  /** 放開：朝瞄準方向施放 */
  P.castScan = function () {
    var sk = this.sk, self = this, C = this.player.controller, sps = sk.anim.speed || 1;
    if (this.aimTo != null) { C.yaw = this.aimTo; C.targetYaw = C.yaw; C.faceOverride = C.yaw; }
    this.scan.hideAim();
    if (this.wfx) this.wfx.cast(0.62);
    this.state = S.CASTING; this.t = 0; this.orb = null;
    this.castDur = (sk.anim.dur || 1.6) / sps; this.impactAt = this.castDur * sk.anim.releaseAt; this.deployed = false;
    this.anim(sk.anim.cast, true, sps).then(function (c) { if (self.sk === sk && c && self.state !== S.IDLE) { self.clipName = c.name; self.castDur = c.duration / sps; if (!self.deployed) self.impactAt = self.castDur * sk.anim.releaseAt; } });
    this.cdEnd[sk.id] = now() + sk.cooldown;
    this.say(sk, sk.label, "ok"); this.note("CASTING scan");
  };
  P.updateScanCast = function (dt) {
    var sk = this.sk, C = this.player.controller;
    this.t += dt;
    if (this.state === S.CASTING && !this.deployed && this.t >= this.impactAt) {
      this.deployed = true;
      var n = this.scan.fire({ x: C.pos.x, y: C.pos.y, z: C.pos.z }, this.aimTo != null ? this.aimTo : C.yaw, sk.scan);
      this.holdYaw(0);
      if (!n) this.say(sk, "前方沒有隱藏的東西", "no");
      this.state = S.RECOVERY; this.note("SCAN found=" + n);
    } else if (this.state === S.RECOVERY && (this.t >= this.recoverEnd() || (this.clipName && !this.playing()))) this.finish();
  };
  /* ---------- 庇護岩壁（地元素特殊技能 5「厚土庇護壁」）---------- */
  P.updateBulwarkCast = function (dt) {
    var sk = this.sk, C = this.player.controller;
    this.t += dt;
    if (this.state === S.CASTING && !this.deployed && this.t >= this.impactAt) {
      this.deployed = true; this.wrapBulwark();
      var b = sk.bulwark;
      this.bulwark.deploy({ x: C.pos.x, y: C.pos.y, z: C.pos.z }, C.yaw, { radius: b.radius, span: b.span, height: b.height, thick: b.thick, duration: b.duration, healRadius: b.healRadius });
      this.state = S.RECOVERY; this.note("BULWARK deploy");
    } else if (this.state === S.RECOVERY && (this.t >= this.recoverEnd() || (this.clipName && !this.playing()))) this.finish();
  };
  /** 岩壁範圍內（含牆厚與怪獸身體）有沒有怪獸：o.monsters() 優先，沒有就用 o.targets()（排除稻草人） */
  P.monsterNear = function (sk) {
    var C = this.player.controller, b = sk.bulwark, lim = b.radius + b.thick / 2;
    var ms = this.o.monsters ? this.o.monsters() : (this.o.targets ? this.o.targets() : []).filter(function (t) { return !/^dummy/.test(t.id || ""); });
    return ms.some(function (m) { return !m.down && Math.hypot(m.x - C.pos.x, m.z - C.pos.z) < lim + (m.r || 0.4); });
  };
  /** 岩壁是實體：把它加進角色的地面高度與碰撞（第一次升起時才包一層，之後頁面的地形照常運作） */
  P.wrapBulwark = function () {
    var C = this.player.controller, bw = this.bulwark; if (C._bwWrap) return; C._bwWrap = true;
    var g0 = C.groundAt, c0 = C.collider;
    C.groundAt = function (x, z, y) { var g = g0 ? g0.call(C, x, z, y) : 0; return bw.groundAt(x, z, y == null ? C.pos.y : y, g); };
    C.collider = function (P2, v, r, c) { if (c0) c0.call(C, P2, v, r, c); bw.collide(P2, v, r); };
  };
  P.updateBulwark = function (dt) {
    var C = this.player.controller, self = this, sk = this.list.filter(function (s) { return s.type === "bulwark"; })[0];
    var members = [{ id: "me", pos: C.pos }].concat(this.o.allies ? this.o.allies() : []);
    this.bulwark.update(dt, members, function (mb) { if (self.o.heal) self.o.heal(mb, (sk && sk.bulwark.healPct || 5) / 100); });
  };
  /* ---------- 瞬移（基礎技能 2）----------
   *   電腦：按一下，往游標方向（游標在按鈕上時＝移動方向或面向）；手機、平板：點一下＝搖桿方向或面向，按住拖曳＝指定方向，放開施放
   *   路徑每 0.1 m 檢查一次：牆壁、比較高的地面擋住；坑洞可以越過，但落點要有地面、低不超過 drop；怪獸與矮物可以穿過，不能停在裡面 */
  P.beginBlink = function (sk) {
    var why = this.reason(sk) || (this.o.blinkBlock && this.o.blinkBlock()); if (why) { this.say(sk, why, "no"); return false; }   // blinkBlock：頁面自己的限制（例如坐在椅子上）
    var C = this.player.controller, I = C.inputDir;
    this.sk = sk; this.state = S.CHARGING; this.t = 0; this.chg = 0; this.clipName = null; this.lock = null; this.aimPt = null; this.dragYaw = null;
    this.elem = this.elementNow();
    this.aimTo = null; this.blYaw = I && I.mag > 0.15 ? Math.atan2(I.x, I.z) : C.yaw;
    this.note("AIM blink");
    var pc = this.ptrType !== "touch" && !(this.o.input && this.o.input.touchUI);
    if (pc) { if (this.mouseMode() && !this.mouse.ui) this.mouseAim(true); this.castBlink(); }   // 電腦：按下立刻瞬移
    return true;
  };
  /** 沿方向找落點：回傳 { x, y, z, d }，被擋住時 d 較短 */
  P.blinkPath = function (yaw, B) {
    var C = this.player.controller, dx = Math.sin(yaw), dz = Math.cos(yaw), st = 0.1, n = Math.round(B.dist / st), y0 = C.pos.y, y = y0, r = C.p.radius, best = { x: C.pos.x, y: y0, z: C.pos.z, d: 0 };
    for (var i = 1; i <= n; i++) {
      var d = i * st, x = C.pos.x + dx * d, z = C.pos.z + dz * d, g = C.groundAt ? C.groundAt(x, z, y) : 0, land = true, wall = false;
      if (Math.hypot(x, z) > C.p.bounds) break;
      if (g == null || g < y - B.drop) { if (this.o.blinkNoGap) break; continue; }   // 和前一步比：長下坡不算坑洞。   // 坑洞、沒有地面：可以越過，不能停；3D 學院（blinkNoGap）：欄杆、浮島邊緣一律擋住
      if (g > y + B.up) break;                                                // 牆、岩壁、高台
      for (var k = 0; k < C.obstacles.length; k++) {
        var o = C.obstacles[k]; if (o.h != null && g > o.h - 0.02) continue;
        if (Math.hypot(x - o.x, z - o.z) < r + o.r - 0.02) { if (/^dummy|^mon/.test(o.id || "") || (o.h != null && o.h - g < 0.7)) land = false; else { wall = true; break; } }
      }
      if (wall) break;
      if (C.collider) {
        var q = { x: x, y: g, z: z }; C.collider(q, { x: 0, y: 0, z: 0 }, r, null);
        var bx = q.x - x, bz = q.z - z; if (Math.hypot(bx, bz) > 0.04) { if (bx * dx + bz * dz < -0.02) break; land = false; }   // 往回推＝正面撞牆；往旁邊推＝擦過，不停在這裡
      }
      if (land && this.o.blinkLand && !this.o.blinkLand(x, g, z, r)) land = false;   // 頁面自己的落點檢查（3D 學院：要站得住）
      y = g; if (land) best = { x: x, y: g, z: z, d: d };
    }
    return best;
  };
  P.castBlink = function () {
    var sk = this.sk, B = sk.blink, C = this.player.controller, yaw = this.aimTo != null ? this.aimTo : this.blYaw, to = this.blinkPath(yaw, B), ob = this.player.object;
    if (to.d < B.min) { this.say(sk, "前面被擋住了", "no"); this.state = S.IDLE; this.sk = null; this.aimTo = null; this.note("BLINK blocked"); return; }   // 沒有移動：不進冷卻
    C.yaw = C.targetYaw = yaw; C.faceOverride = null; this.aimTo = yaw;
    this.bl = { from: { x: C.pos.x, y: C.pos.y, z: C.pos.z }, to: to, vis: ob ? ob.visible : true, landed: false };
    C.kinematic = true; if (this.status) this.status.immune = true;           // 起步到落地：免疫傷害
    this.state = S.CASTING; this.t = 0; this.cdEnd[sk.id] = now() + sk.cooldown;
    if (this.blinkFx) this.blinkFx.start(this.elem, this.bl.from, to, B);
    this.act.vibrate(10); this.note("BLINK " + to.d.toFixed(1) + "m");
  };
  P.updateBlink = function (dt) {
    if (this.state === S.CHARGING) { this.t += dt; if (this.player.sm.state === "JUMP" || this.player.sm.state === "CLIMB" || this.player.sm.state === "HURT") this.cancel(); return; }
    var b = this.bl, B = this.sk.blink, C = this.player.controller, ob = this.player.object, t = (this.t += dt), k, e;
    if (!b) return this.finish();
    if (b.last && Math.hypot(C.pos.x - b.last.x, C.pos.z - b.last.z) > 1) { b.to = { x: C.pos.x, y: C.pos.y, z: C.pos.z }; t = this.t = Math.max(t, B.out + B.go); }   // 途中被光門、傳送移到別處：以新位置為準，不拉回來
    if (t < B.out) { k = t / B.out; if (ob) { if (this.elem === "earth") ob.scale.set(1, 1 - 0.95 * k * k, 1); else ob.scale.set(1 - 0.6 * k * k, 1 + 0.25 * k, 1 - 0.6 * k * k); } return; }   // 身體收成一束（地：沉入地面）
    if (t < B.out + B.go) {
      k = (t - B.out) / B.go; e = k * k * (3 - 2 * k); if (ob) ob.visible = false;
      C.pos.x = b.from.x + (b.to.x - b.from.x) * e; C.pos.y = b.from.y + (b.to.y - b.from.y) * e; C.pos.z = b.from.z + (b.to.z - b.from.z) * e; b.last = { x: C.pos.x, z: C.pos.z }; return;
    }
    if (!b.landed) {
      b.landed = true; b.last = null; C.pos.x = b.to.x; C.pos.y = b.to.y; C.pos.z = b.to.z; C.kinematic = false; C.grounded = true;
      if (ob) ob.visible = b.vis; this.state = S.RECOVERY;
    }
    if (t > B.out + B.go + 0.04 && this.status) this.status.immune = false;
    k = Math.min(1, (t - B.out - B.go) / B.in); e = 1 - Math.pow(1 - k, 3); var ov = Math.sin(k * Math.PI) * 0.07;   // 由一束展開，略微回彈
    if (ob) { if (this.elem === "earth") ob.scale.set(1 - ov, 0.05 + 0.95 * e + ov * 1.6, 1 - ov); else ob.scale.set(0.4 + 0.6 * e + ov, 1.25 - 0.25 * e - ov, 0.4 + 0.6 * e + ov); }   // 地：從地裡鑽出來
    if (k >= 1) { this.endBlink(); this.aimTo = null; this.finish(); }
  };
  /** 結束或中斷：角色恢復原狀（中斷時停在落點，不會卡在牆裡） */
  P.endBlink = function () {
    var b = this.bl, C = this.player.controller, ob = this.player.object; if (!b) return; this.bl = null;
    if (!b.landed) { C.pos.x = b.to.x; C.pos.y = b.to.y; C.pos.z = b.to.z; C.kinematic = false; C.grounded = true; }
    if (ob) { ob.visible = b.vis; ob.scale.set(1, 1, 1); }
    if (this.status) this.status.immune = false;
  };
  /* ---------- 瞬燃衝刺（火元素特殊技能 1）----------
   *   操作同瞬移：電腦按一下往游標方向；手機點一下往搖桿方向或面向，按住拖曳指定方向。可在空中施放
   *   2 次充能，用掉後每 cooldown 秒補 1 次；衝刺全程無敵。前方是峽谷時保持高度飛越，還沒到對岸就從那裡落下 */
  P.charges = function (sk) { return this.chgs[sk.id] || (this.chgs[sk.id] = { n: chargeMax(sk), next: 0 }); };
  function chargeMax(sk) { return (sk.dash && sk.dash.charges) || (sk.terrain && sk.terrain.charges) || 0; }      // 充能型技能：瞬燃衝刺、大地藍圖
  P.updateCharges = function () {
    var self = this, t = now();
    this.list.forEach(function (sk) {
      var M = chargeMax(sk); if (!M) return; var c = self.charges(sk), b = self.btn(sk);
      while (c.n < M && t >= c.next) { c.n++; c.next = c.n < M ? c.next + sk.cooldown : 0; }
      if (b) NS.chargeBadge(b.el, c.n, c.n < M ? Math.floor((1 - (c.next - t) / sk.cooldown) * 24) / 24 : 1);
    });
  };
  /** 技能鈕右下角的充能徽章：數字＝剩幾次，外圈＝下一次充能的進度；n＝null 移除（電腦版技能列由 gameBridge.js 同步） */
  NS.chargeBadge = function (el, n, frac) {
    var g = el.querySelector(".sk-chgs"), key = n + "|" + frac; if (n == null) { if (g) { g.remove(); delete el.dataset.chg; } return; }
    if (!g) { g = w.document.createElement("span"); g.className = "sk-chgs"; g.innerHTML = "<b></b>"; g.style.cssText = "position:absolute;right:-5px;bottom:-5px;width:20px;height:20px;border-radius:50%;display:flex;align-items:center;justify-content:center;pointer-events:none;z-index:4;box-shadow:0 1px 3px rgba(0,0,0,.6)"; g.firstChild.style.cssText = "width:15px;height:15px;border-radius:50%;background:#1a1010;font:800 11px/15px system-ui,sans-serif;text-align:center;text-shadow:none"; el.appendChild(g); }
    if (el.dataset.chg === key && g.dataset.k === key) return; el.dataset.chg = g.dataset.k = key; var d = Math.round(frac * 360);
    g.style.background = "conic-gradient(#ffb52e " + d + "deg,#5a4038 0)"; g.firstChild.textContent = n; g.firstChild.style.color = n ? "#ffe9b0" : "#b98a7a";
  };
  P.beginDash = function (sk) {
    var pl = this.player, C = pl.controller, I = C.inputDir, st = pl.sm.state, it = pl.interaction, c = this.charges(sk), why = null;
    if (this.sk === sk && this.state === S.CASTING) { this.dashQ = true; return true; }      // 衝刺中再按一次：這一段結束馬上接第二段
    if (this.o.enabled && !this.o.enabled()) why = "這個造型沒有技能"; else if (!this.avail(sk)) why = "這是" + ((this.cfg.elements[sk.only] || {}).zh || "") + "元素導師的技能";
    else if (this.state !== S.IDLE && !(this.sk === sk && this.state === S.RECOVERY)) why = "上一招還沒結束"; else if (c.n < 1) why = "充能中，還要 " + Math.ceil(c.next - now()) + " 秒";
    else if (it && (it.held || it.pending)) why = "先放下手上的物品"; else if (st === "CLIMB") why = "攀爬中不能施放"; else if (st === "HURT") why = "受擊中不能施放";
    else if (this.o.blinkBlock && (why = this.o.blinkBlock())) why = why.replace("瞬移", "衝刺");
    if (why) { this.say(sk, why, "no"); return false; }
    if (this.status) this.status.immune = false;
    this.sk = sk; this.state = S.CHARGING; this.t = 0; this.chg = 0; this.clipName = null; this.lock = null; this.aimPt = null; this.dragYaw = null; this.dashQ = false; this.elem = this.elementNow();
    this.aimTo = null; this.blYaw = I && I.mag > 0.15 ? Math.atan2(I.x, I.z) : C.yaw; this.note("AIM dash");
    if (this.ptrType !== "touch" && !(this.o.input && this.o.input.touchUI)) { if (this.mouseMode() && !this.mouse.ui) this.mouseAim(true); this.castDash(); }
    return true;
  };
  /** 衝刺路徑：每 0.1 m 一步，回傳 { d 距離, h[] 每一步的腳底高度, land 終點是否踩在地上 }；牆、高台、障礙物擋住 */
  P.dashPath = function (yaw, B) {
    var C = this.player.controller, dx = Math.sin(yaw), dz = Math.cos(yaw), st = 0.1, n = Math.round(B.dist / st), h = C.pos.y, r = C.p.radius, hs = [h], best = 0, bestLand = C.grounded, fly = !C.grounded, noGap = this.o.blinkNoGap, vz = { x: 0, y: 0, z: 0 };
    var G = function (d, y) { return C.groundAt ? C.groundAt(C.pos.x + dx * d, C.pos.z + dz * d, y) : 0; };
    for (var i = 1; i <= n; i++) {
      var d = i * st, x = C.pos.x + dx * d, z = C.pos.z + dz * d, g = G(d, h), ok = true, wall = false, k;
      if (Math.hypot(x, z) > C.p.bounds) break;
      if (noGap && (g == null || g < h - B.drop)) break;                       // 3D 學院：欄杆、浮島邊緣一律擋住
      if (g != null && g > h + (fly ? B.airUp : B.up)) break;                    // 牆、岩壁、高台（在空中時邊緣多給一點，快到對岸不會撞在邊上）
      if (g == null) fly = true; else if (g >= h - 0.02) { h = g; fly = false; }
      else if (!fly) { var a = G(d + 0.8, h); if (a == null || a < h - 0.9 || g < h - 0.6) fly = true; else h = Math.max(g, h - 0.09); }      // 緩坡、樓梯貼著走；前面是深溝就保持高度飛過去
      for (k = 0; k < C.obstacles.length; k++) {
        var o = C.obstacles[k]; if (o.h != null && h > o.h - 0.02) continue;
        if (Math.hypot(x - o.x, z - o.z) < r + o.r - 0.02) { if (/^dummy|^mon/.test(o.id || "") || (o.h != null && o.h - h < 0.7)) ok = false; else { wall = true; break; } }      // 怪獸、矮物穿過去，但不停在裡面
      }
      if (wall) break;
      if (C.collider) { var q = { x: x, y: h, z: z }; C.collider(q, vz, r, null); var bx = q.x - x, bz = q.z - z; if (Math.hypot(bx, bz) > 0.04) { if (bx * dx + bz * dz < -0.02) break; ok = false; } }
      if (ok && this.o.blinkLand && !this.o.blinkLand(x, g, z, r)) ok = false;
      hs.push(h); if (ok) { best = i; bestLand = g != null && h - g <= 0.3; }
    }
    return { d: best * st, h: hs.slice(0, best + 1), land: bestLand };
  };
  P.castDash = function () {
    var self = this, sk = this.sk, B = sk.dash, pl = this.player, C = pl.controller, yaw = this.aimTo != null ? this.aimTo : this.blYaw, p = this.dashPath(yaw, B), c = this.charges(sk), i;
    if (p.d < B.min) { this.say(sk, "前面被擋住了", "no"); this.state = S.IDLE; this.sk = null; this.aimTo = null; this.note("DASH blocked"); return; }      // 沒有移動：不用掉充能
    if (c.n === B.charges) c.next = now() + sk.cooldown; c.n--; if (!c.n) this.cdEnd[sk.id] = c.next;
    C.yaw = C.targetYaw = yaw; C.faceOverride = null; this.aimTo = yaw; if (this.status) this.status.immune = true;
    var dx = Math.sin(yaw), dz = Math.cos(yaw), A = { x: C.pos.x, y: C.pos.y, z: C.pos.z }, E1 = { x: A.x + dx * p.d, y: p.h[p.h.length - 1], z: A.z + dz * p.d }, hs = [], H = function (s) { var k = s * (p.h.length - 1), j = Math.min(p.h.length - 2, Math.floor(k)); return p.h[j] + (p.h[j + 1] - p.h[j]) * (k - j); };
    for (i = 0; i < 9; i++) hs.push(H(i / 8));
    var D = this.ds = { go: p.d / B.speed, t: 0, yaw: yaw, done: false, land: p.land };
    this.state = S.CASTING; this.t = 0; if (this.dashFx) this.dashFx.start({ a: A, b: E1, hs: hs, yaw: yaw, ground: C.grounded }, D.go);
    // 位置交給狀態機的「程式控制位移」（和攀爬同一條路徑），結束後落地或轉成滯空
    pl.sm.go("CLIMB", { quiet: true, segs: [{ clip: "run", loop: true, speed: 1.7, fade: 0.05, yaw: yaw, tick: function (dt, pos) {
      if (D.done) return true;
      if (D.last && Math.hypot(pos.x - D.last.x, pos.z - D.last.z) > 1) { D.moved = true; return true; }      // 途中被光門、傳送移到別處：以新位置為準
      D.t += dt; var u = Math.min(1, D.t / D.go), e = 1 - Math.pow(1 - u, 1.35); pos.x = A.x + (E1.x - A.x) * e; pos.y = H(e); pos.z = A.z + (E1.z - A.z) * e; D.last = { x: pos.x, z: pos.z }; if (self.dashFx) self.dashFx.move(e); return u >= 1;
    } }], onEnd: function () {
      D.done = true; if (self.dashFx) self.dashFx.end(D.land);
      if (!D.land && !D.moved) { C.grounded = false; C.jumpPhase = "air"; C.phaseT = 0; C.vel.x = dx * 3.5; C.vel.z = dz * 3.5; C.vel.y = 0; }      // 還在空中：保留一點往前的速度再落下
      if (self.ds === D && self.state === S.CASTING) { self.state = S.RECOVERY; self.t = 0; }
    } });
    this.act.vibrate(14); this.note("DASH " + p.d.toFixed(1) + "m " + (p.land ? "land" : "air") + " left=" + c.n);
  };
  P.updateDash = function (dt) {
    if (this.state === S.CHARGING) { this.t += dt; var st = this.player.sm.state; if (st === "CLIMB" || st === "HURT") this.cancel(); return; }
    if (this.state !== S.RECOVERY) { if (!this.ds) this.finish(); return; }
    this.t += dt; if (this.dashQ) { var sk = this.sk; this.dashQ = false; if (this.beginDash(sk)) { if (this.state === S.CHARGING) this.castDash(); return; } }
    if (this.t >= this.sk.dash.after) { this.endDash(); this.aimTo = null; this.finish(); }
  };
  /** 結束或中斷；stop＝中斷：停在目前位置 */
  P.endDash = function (stop) { var D = this.ds; this.ds = null; this.dashQ = false; if (this.status) this.status.immune = false; if (stop && D && !D.done) { D.done = true; D.land = false; } };
  /* ---------- 破陣火隕（火元素特殊技能 5）---------- */
  P.updateMeteor = function (dt) {
    var sk = this.sk, B = sk.meteor, pl = this.player, st = pl.sm.state; this.t += dt;
    if (this.state === S.CHARGING) {
      if (st === "CLIMB" || st === "HURT") return this.cancel("蓄力被中斷"); if (pl.interaction && (pl.interaction.held || pl.interaction.pending)) return this.cancel("拿取物品中斷了蓄力");
      var k = this.chg = c01((this.t - 0.15) / B.charge); this.meteor.fists(0.45 + 0.55 * k); this.bar.style.display = this.t > 0.15 ? "block" : "none"; this.bar.querySelector("i").style.width = Math.round(k * 100) + "%"; this.bar.querySelector("b").textContent = k >= 1 ? "☄️ 蓄滿！放開猛擊" : "☄️ 蓄力 " + Math.round(k * 100) + "%";
      var b = this.btn(sk); if (b) { b.el.style.setProperty("--chg", k.toFixed(2)); b.el.classList.add("sk-chg"); b.el.classList.toggle("sk-full", k >= 1); } if (this.t > B.hold) this.release(); return;
    }
    if (!this.mt) this.finish();
  };
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  P.castMeteor = function () {
    var self = this, sk = this.sk, B = sk.meteor, pl = this.player, C = pl.controller, chg = this.chg, x = C.pos.x, z = C.pos.z, y0 = C.pos.y, g = C.groundAt ? C.groundAt(x, z, y0 + 0.3) : 0, b = this.btn(sk), M;
    if (b) { b.el.classList.remove("sk-chg", "sk-full"); b.el.style.removeProperty("--chg"); } this.bar.style.display = "none";
    if (g == null || y0 - g > 12) { this.cancel("腳下沒有地面"); return; }
    var top = Math.max(y0, g + B.jump), up = B.up * (top - y0) / B.jump, t1 = Math.max(0.10, up), t2 = t1 + B.hang, t3 = t2 + B.down + Math.max(0, top - g - B.jump) * 0.05, cl = this.castClip; M = this.mt = { t: 0, hit: false, done: false };
    this.state = S.CASTING; this.t = 0; this.clipName = null; this.cdEnd[sk.id] = now() + sk.cooldown; this.status.immune = true; this.meteor.fists(1); this.say(sk, sk.label, "ok"); this.note("METEOR chg=" + chg.toFixed(2));
    // 動作庫「範圍魔法 1」：雙手高舉對到最高點，跪地下砸對到落地
    var A = sk.anim, sp = (A.hitAt - A.from) / t3; if (pl.anim.stopUpper) pl.anim.stopUpper(0.05);
    pl.sm.go("CLIMB", { quiet: true, segs: [{ clip: cl ? cl.name : "jumpAir", loop: false, fade: 0.08, start: cl ? A.from / cl.duration : 0, speed: cl ? sp : 1, yaw: C.yaw, tick: function (dt, pos) {
      if (M.done) return true; M.t += dt; var t = M.t; pos.x = x; pos.z = z;
      if (t < t1) { var a = t / t1; pos.y = y0 + (top - y0) * (1 - (1 - a) * (1 - a)); } else if (t < t2) pos.y = top; else if (t < t3) { var k = (t - t2) / (t3 - t2); pos.y = top + (g - top) * k * k; self.meteor.fall(true); }
      else { pos.y = g; if (!M.hit) { M.hit = true; pl.anim.setTimeScale(0.45); self.meteor.fall(false); self.meteor.fists(0); self.meteorHit(sk, { x: x, y: g, z: z }, chg); } }
      return t >= t3 + B.after;
    } }], onEnd: function () { self.meteor.fall(false); self.meteor.fists(0); if (self.mt === M) { self.mt = null; self.status.immune = false; } } });
  };
  P.meteorHit = function (sk, c, chg) {
    var B = sk.meteor, base = B.power[0] + (B.power[1] - B.power[0]) * chg, dmg = this.spDmg(sk, base), n, br = [];
    this.meteor.impact(c, B.radius, chg); this.act.vibrate([30, 30, 60]);
    n = this.spHit(sk, c, B.radius, base, "meteor");
    (this.o.breakables || []).forEach(function (t) { if (!t.down && Math.hypot(t.x - c.x, t.z - c.z) <= B.radius + (t.r || 0.3) && Math.abs((t.y || 0) - c.y) < 2.5) { t.smash(); br.push(t.name); } });
    if (br.length) this.say(sk, "擊碎 " + br.length + " 個障礙", "ok"); this.note("METEOR HIT dmg=" + dmg + " hits=" + n + " broke=" + br.length);
  };
  /* ---------- 浴火涅槃（火元素特殊技能 4）---------- */
  /** 每 0.1 秒記一次安全立足點：站穩在地上、沒在受擊或位移中、腳下不是危險地形（o.unsafe）；換場景、傳送時清空 */
  P.recordSafe = function (dt) {
    var C = this.player.controller, p = C.pos, st = this.player.sm.state, L = this.safe, q = this.lastP; this.clk += dt;
    if (q && Math.hypot(p.x - q.x, p.z - q.z) > 6 && !this.px) L.length = 0; this.lastP = { x: p.x, z: p.z };
    if ((this.safeT -= dt) > 0) return; this.safeT = 0.1; while (L.length && this.clk - L[0].t > 12) L.shift();
    if (!C.grounded || C.jumpPhase !== "none" || C.kinematic || st === "HURT" || st === "CLIMB" || (this.o.unsafe && this.o.unsafe())) return; L.push({ t: this.clk, x: p.x, y: p.y, z: p.z });
  };
  /** back 秒前（或更早一點）的安全立足點；地形已經改變的跳過，都沒有就取最早的一個，再沒有＝原地 */
  P.safeSpot = function (back) {
    var C = this.player.controller, L = this.safe, i, q, g, self = this; function ok(a) { g = C.groundAt ? C.groundAt(a.x, a.z, a.y + 0.3) : 0; return g != null && Math.abs(g - a.y) < 0.35 && !(self.o.unsafe && self.o.unsafe(a)); }
    for (i = L.length - 1; i >= 0; i--) if (this.clk - L[i].t >= back && ok(L[i])) return L[i]; for (i = 0; i < L.length; i++) if (ok(q = L[i])) return q; return null;
  };
  P.beginPhoenix = function (sk) {
    var self = this, pl = this.player, C = pl.controller, B = sk.phoenix, st = pl.sm.state, it = pl.interaction, left = (this.cdEnd[sk.id] || 0) - now(), why = null;
    if (this.o.enabled && !this.o.enabled()) why = "這個造型沒有技能"; else if (!this.avail(sk)) why = "這是" + ((this.cfg.elements[sk.only] || {}).zh || "") + "元素導師的技能"; else if (left > 0) why = "冷卻中，還要 " + Math.ceil(left) + " 秒";
    else if (this.bl || this.ds || this.px || st === "CLIMB") why = "移動中不能施放"; else if (it && (it.held || it.pending)) why = "先放下手上的物品"; else if (this.o.blinkBlock && (why = this.o.blinkBlock())) why = why.replace("瞬移", "施放"); else if (this.o.downed && this.o.downed()) why = "已經倒下了";
    if (why) { this.say(sk, why, "no"); return false; }
    if (this.state !== S.IDLE) this.cancel();                    // 危機技能：受擊、暈眩、跳躍、施法中都能用，直接打斷
    var to = this.safeSpot(B.back) || { x: C.pos.x, y: C.pos.y, z: C.pos.z }, from = { x: C.pos.x, y: C.pos.y, z: C.pos.z }, yaw = C.yaw, X = this.px = { t: 0, done: false, boom: false, moved: false }, W = B.wrap, G = W + B.gone, R = G + B.rise;
    this.sk = sk; this.state = S.CASTING; this.t = 0; this.chg = 0; this.clipName = null; this.lock = null; this.aimPt = null; this.aimTo = null; this.elem = this.elementNow(); this.cdEnd[sk.id] = now() + sk.cooldown;
    var paid = this.o.payHp ? this.o.payHp(B.cost) : 0; if (this.o.cleanse) this.o.cleanse(); C.envScale = 1; this.status.immune = true;
    if (this.phx) this.phx.start(from, yaw, B); this.say(sk, sk.label, "ok"); this.act.vibrate([15, 40, 30]);
    pl.sm.go("CLIMB", { quiet: true, segs: [{ clip: "idle", loop: true, fade: 0.08, yaw: yaw, tick: function (dt, pos) {
      if (X.done) return true; X.t += dt;
      if (!X.boom && X.t >= W) { X.boom = true; if (self.phx) self.phx.boom(from, B.radius); self.phoenixHit(sk, from); }
      if (X.t < G) { pos.x = from.x; pos.y = from.y; pos.z = from.z; return false; }
      if (!X.moved) { X.moved = true; pos.x = to.x; pos.y = to.y; pos.z = to.z; if (self.phx) self.phx.land(to, yaw); } return X.t >= R;
    } }], onEnd: function () { if (!X.done) self.endPhoenix(); } });
    this.note("PHOENIX pay=" + paid + " back=" + Math.hypot(to.x - from.x, to.z - from.z).toFixed(1) + "m"); return true;
  };
  P.phoenixHit = function (sk, c) {
    var n = this.spHit(sk, c, sk.phoenix.radius, sk.phoenix.power, "phoenix");
    this.note("PHOENIX BOOM hits=" + n);
  };
  /** 現身完成或被中斷：無敵再留一下，讓玩家站穩 */
  P.endPhoenix = function () { var X = this.px, self = this; if (!X) return; this.px = null; X.done = true; this.lastP = null; this.safe.length = 0; setTimeout(function () { if (!self.px && !self.ds && !self.bl) self.status.immune = false; }, 350); };
  /* ---------- 烈焰反制（火元素特殊技能 3）---------- */
  /** 受到攻擊、陷阱、灼燒、拉扯之前呼叫；護罩期間一律免疫，並炸出反擊火浪（兩次火浪至少隔 gap 秒） */
  P.parry = function (kind, from) {
    if (!this.status.guard) return false; var G = this.guardCfg.parry; if (this.parryT > 0) return true; this.parryT = G.gap; this.guardN++;
    var C = this.player.controller, c = { x: C.pos.x, y: C.pos.y, z: C.pos.z }, self = this; this.guard.counter(c, from && from.x != null ? from : null, G.radius); if (this.lvfx) this.lvfx.hs = G.stop;      // 短暫頓幀
    (this.o.targets ? this.o.targets() : []).forEach(function (t) { var d = Math.hypot(t.x - c.x, t.z - c.z); if (!t.down && d < G.radius + (t.r || 0.3) && Math.abs(self.targetY(t) - c.y) < 2.5) self.waveHits.push({ t: t, c: c, at: d / G.radius * 0.3 }); });
    this.say(this.guardCfg, "反制成功！", "ok"); this.act.vibrate([20, 30, 40]); this.note("COUNTER " + kind); return true;
  };
  P.updateGuard = function (dt) {
    var C = this.player.controller, G = this.guard, i, h; this.parryT = Math.max(0, (this.parryT || 0) - dt); G.update(dt, C.pos, C.yaw);
    for (i = this.waveHits.length - 1; i >= 0; i--) { h = this.waveHits[i]; h.at -= dt; if (h.at > 0) continue; this.waveHits.splice(i, 1); if (!h.t.down) this.waveHit(h.t, h.c); }      // 火浪推到才受傷
    if (this.status.guard && G.t >= G.dur) this.endGuard();
  };
  P.waveHit = function (t, c) {
    var sk = this.guardCfg, dx = t.x - c.x, dz = t.z - c.z, d = Math.hypot(dx, dz) || 1, dmg = this.spDmg(sk, sk.parry.power);
    if (t.hit) t.hit(dmg, c, new this.THREE.Vector3(dx / d, 0, dz / d), { damage: dmg, crit: false, level: 1, element: sk.element, skill: "parry", mult: 1, base: sk.parry.power });
  };
  P.endGuard = function () { this.status.guard = false; this.guard.stop(this.player.controller.pos); this.note("GUARD off n=" + this.guardN); };
  /* ---------- 炎陽鎖定（火元素特殊技能 2）---------- */
  P.castBrand = function () {
    var self = this, sk = this.sk, B = sk.brand, C = this.player.controller, t = this.lock && !this.lock.down ? this.lock : this.findTarget(), spd = sk.anim.speed || 1;
    if (!t && !this.aimList().length) {                          // 這張地圖沒有任何目標（3D 學院）：標記在地上，只有特效
      var yaw = this.aimTo != null ? this.aimTo : C.yaw, d = this.aimPt ? Math.min(B.range, Math.hypot(this.aimPt.x - C.pos.x, this.aimPt.z - C.pos.z)) : 5; t = { ghost: true, x: C.pos.x + Math.sin(yaw) * d, z: C.pos.z + Math.cos(yaw) * d, h: 1.4, r: 0.3, hit: function () {} };
    }
    if (!t) { this.say(sk, B.range + " 公尺內沒有可以鎖定的目標", "no"); if (this.o.dom) this.o.dom.style.cursor = ""; this.state = S.IDLE; this.sk = null; this.aimTo = null; this.mark.visible = false; this.note("BRAND none"); return; }      // 不進冷卻
    if (this.o.dom) this.o.dom.style.cursor = ""; this.brTg = t; this.lock = null; this.aimPt = null; this.dragYaw = null; this.aimTo = Math.atan2(t.x - C.pos.x, t.z - C.pos.z);
    this.state = S.CASTING; this.t = 0; this.deployed = false; this.castDur = (sk.anim.dur || 1.6) / spd; this.impactAt = this.castDur * sk.anim.releaseAt;
    this.anim(sk.anim.cast, true, spd).then(function (c) { if (self.sk === sk && c && self.state !== S.IDLE) self.clipName = c.name; });
    this.cdEnd[sk.id] = now() + sk.cooldown; this.say(sk, "鎖定：" + (t.name || (t.ghost ? "地面" : "練習靶")), "ok"); this.note("CASTING brand");
  };
  P.updateBrand = function (dt) {
    var self = this, sk = this.sk, st = this.player.sm.state; this.t += dt;
    if (this.state === S.CHARGING) { if (st === "JUMP" || st === "CLIMB" || st === "HURT") return this.cancel("鎖定被中斷"); if (!this.lock || this.lock.down) this.retarget(); return; }
    if (this.state === S.CASTING && !this.deployed && this.t >= this.impactAt) {
      this.deployed = true; this.state = S.RECOVERY; var t = this.brTg, B = sk.brand; if (t.down) return;
      if (t.reveal) t.reveal(B.count + 0.5);                     // 會隱形的怪獸：標記期間藏不了
      this.brand.lock(t, this.tipPos(new this.THREE.Vector3()), B.count, function (q) { return self.targetY(q); }, function (q, pos) { self.brandBoom(sk, q, pos); }, function () { self.note("BRAND lost"); });
      this.note("BRAND lock " + (t.id || t.name || "spot"));
    } else if (this.state === S.RECOVERY && (this.t >= this.recoverEnd() || (this.clipName && !this.playing()))) this.finish();
  };
  /** 倒數結束：必定暴擊 */
  P.brandBoom = function (sk, t, pos) {
    var B = sk.brand, dmg = this.spDmg(sk, B.power * B.crit), C = this.player.controller, dx = t.x - C.pos.x, dz = t.z - C.pos.z, d = Math.hypot(dx, dz) || 1;
    this.note("BRAND BOOM " + dmg); if (t.ghost) return; if (t.blast) { t.blast(); return; }      // 機關核心：直接擊破
    var r = { damage: dmg, crit: true, level: 1, element: sk.element, skill: "brand", mult: B.crit, base: B.power }; if (t.hit) t.hit(dmg, pos, new this.THREE.Vector3(dx / d, 0, dz / d), r); if (this.o.onSkillHit) this.o.onSkillHit(r, t);
  };
  /* ---------- 震地脈衝（地元素特殊技能 4「大地脈衝」）---------- */
  P.updatePulse = function (dt) {
    var sk = this.sk, C = this.player.controller;
    this.t += dt;
    if (this.state === S.CASTING && !this.deployed && this.t >= this.impactAt) {   // 擊掌的瞬間：震地波
      this.deployed = true;
      var r = this.pulse.fire({ x: C.pos.x, y: C.pos.y, z: C.pos.z }, sk.pulse.radius), hn = this.spHit(sk, { x: C.pos.x, y: C.pos.y, z: C.pos.z }, sk.pulse.radius, sk.pulse.power, "pulse");
      if (!r.nodes && !r.drops && !hn) this.say(sk, "附近沒有礦石或資源", "no");
      this.state = S.RECOVERY; this.note("PULSE nodes=" + r.nodes + " drops=" + r.drops + " hits=" + hn);
    } else if (this.state === S.RECOVERY && (this.t >= this.recoverEnd() || (this.clipName && !this.playing()))) this.finish();
  };
  /* ---------- 防禦法陣（地元素特殊技能 3「不動明王陣」）---------- */
  P.updateWard = function (dt) {
    var sk = this.sk, C = this.player.controller;
    this.t += dt;
    if (this.state === S.CASTING && !this.deployed && this.t >= this.impactAt) {   // 猛踏地面的瞬間：在腳下展開法陣
      this.deployed = true;
      this.ward.deploy({ x: C.pos.x, y: C.pos.y, z: C.pos.z }, { radius: sk.ward.radius, duration: sk.ward.duration });
      this.state = S.RECOVERY; this.note("WARD deploy");
    } else if (this.state === S.RECOVERY && (this.t >= this.recoverEnd() || (this.clipName && !this.playing()))) this.finish();
  };
  /** 霸體與護盾：陣內的成員（自己＋隊友）霸體、護盾回復；法陣結束後護盾慢慢消退 */
  P.updateStatus = function (dt) {
    var C = this.player.controller, st = this.status, members = [{ id: "me", pos: C.pos, status: st }].concat(this.o.allies ? this.o.allies() : []);
    var was = this.ward.active;
    this.ward.update(dt, members);
    if (!this.ward.active && st.shield > 0) st.shield = Math.max(0, st.shield - (was ? 0 : 8 * dt));
    if (this.bubble) this.bubble.update(dt, C.pos, st);
    var gd = st.guard ? Math.max(1, Math.ceil(this.guard.dur - this.guard.t)) : 0, on = st.armor || st.fluid || gd || st.shield > 0.5, fl = st.fluid ? Math.ceil(this.skin.dur - this.skin.t) : 0;
    this.stChip.style.display = on ? "flex" : "none";
    if (on) {
      var k = Math.round(st.shield), key = (st.armor ? 1 : 0) + ":" + k + ":" + fl + (st.boost ? "b" : "") + ":" + gd + ":" + (fl && this.tai ? this.tai.n : "");
      if (key !== this._stKey) { this._stKey = key; this.stChip.innerHTML = (st.armor ? "<em>霸體</em>" : "") + (gd ? "🔥 反制 " + gd + " 秒　" : "") + (fl ? "💧 化勁 " + fl + " 秒" + (st.boost ? "・速度 +20%" : "") + (this.tai ? "・勁珠 " + "●●●".slice(0, this.tai.n) + "○○○".slice(0, this.tai.max - this.tai.n) + (this.tai.n ? "　再" + (this.o.input && this.o.input.touchUI ? "點 8" : "按 " + keyLab(this.fluidCfg.key)) + "推出" : "") : "") : "") + (!st.armor && st.shield <= 0.5 ? "" : (fl ? "　" : "") + "🛡 護盾 " + k + '<i><b style="width:' + Math.round(st.shield / (st.shieldMax || 100) * 100) + '%"></b></i>'); }
    }
  };
  /* ---------- 搬運技（地元素特殊技能 2「巨岩搬運」）----------
   *   電腦：按 2（或 5 號鈕）＝舉起游標指向的物體（沒指向就選面前最近的），舉著時游標＝落點，左鍵或再按一次＝投擲，右鍵＝放下
   *   手機、平板：點 5 號鈕＝舉起面前最近的物體；再按住 5 號鈕拖曳指向落點，放開投擲（直接點一下＝投到面前最近的機關壓板，沒有就投到前方 4 m）
   *   最遠 10 m；落點靠近機關壓板會自動對準壓板中心（落點圈變金色）；投擲後才開始冷卻 */
  P.lMode = function () { return !!(this.sk && this.sk.type === "lift" && this.state === S.CHARGING && this.lift && this.lift.holding); };
  P.mousePt = function () { this.mouseAim(true); return this.aimPt ? { x: this.aimPt.x, z: this.aimPt.z } : this.lDefaultPt(); };
  P.lClamp = function (pt) {                                  // 最遠距離＋壓板輔助對準
    var C = this.player.controller, R = this.sk.lift.range, dx = pt.x - C.pos.x, dz = pt.z - C.pos.z, d = Math.hypot(dx, dz);
    if (d > R) { pt = { x: C.pos.x + dx / d * R, z: C.pos.z + dz / d * R }; }
    var best = null, bd = this.sk.lift.snap || 1.3;
    (this.lift.plates || []).forEach(function (p) { var e = Math.hypot(p.x - pt.x, p.z - pt.z); if (e < bd && Math.hypot(p.x - C.pos.x, p.z - C.pos.z) <= R + 0.5) { bd = e; best = p; } });
    if (best) return { x: best.x, z: best.z, plate: best };
    if (this.o.liftOk && !this.o.liftOk(pt.x, pt.z)) {           // 3D 學院：落點在水裡、建築裡、島外 → 往自己這邊退到放得下的地方
      dx = pt.x - C.pos.x; dz = pt.z - C.pos.z; d = Math.hypot(dx, dz) || 1;
      for (var q = d - 0.4; q > 1.4; q -= 0.4) { var x = C.pos.x + dx / d * q, z = C.pos.z + dz / d * q; if (this.o.liftOk(x, z)) return { x: x, z: z }; }
      return { x: C.pos.x + dx / d * 1.4, z: C.pos.z + dz / d * 1.4 };
    }
    return pt;
  };
  P.lDragPt = function (aim) {                                // 手機拖曳：方向（依鏡頭）＋距離（拖越遠落點越遠）
    var C = this.player.controller, rad = 30, k = Math.max(0, Math.min(1, (aim.dist - rad) / (rad * 4))), yaw = this.aimYaw(aim), d = 1.5 + k * (this.sk.lift.range - 1.5);
    return this.lClamp({ x: C.pos.x + Math.sin(yaw) * d, z: C.pos.z + Math.cos(yaw) * d });
  };
  P.lDefaultPt = function () {                                // 點一下：面前最近的壓板，沒有就前方 4 m
    var C = this.player.controller, cy = this.o.camYaw ? this.fwdYaw() : C.yaw + Math.PI, fwd = Math.atan2(-Math.sin(cy), -Math.cos(cy)), R = this.sk.lift.range, best = null, bs = 1e9;
    (this.lift.plates || []).forEach(function (p) {
      var dx = p.x - C.pos.x, dz = p.z - C.pos.z, d = Math.hypot(dx, dz); if (d > R) return;
      var da = Math.abs(NS.math.angleDiff(fwd, Math.atan2(dx, dz))); if (da > 1.0) return;
      if (da + d * 0.05 < bs) { bs = da + d * 0.05; best = p; }
    });
    return best ? { x: best.x, z: best.z, plate: best } : { x: C.pos.x + Math.sin(fwd) * 4, z: C.pos.z + Math.cos(fwd) * 4 };
  };
  /** 舉起物體，開始搬運 */
  P.startHold = function (ob) {
    var sk = this.sk, self = this;
    this.lSel = null; this.lift.lift(ob); this.lThrow = null; this.note("LIFT " + (ob.id || ob.kind));
    this.lEnd = 0;
    this.anim(sk.anim.hold, true).then(function (c) { if (self.state === S.CHARGING && self.sk === sk && c) { self.clipName = c.name; self.lEnd = now() + c.duration; } });   // 雙手施咒只在舉起時做一次，之後回到平常的站姿／走路
    this.bar.style.display = "block"; this.bar.classList.add("terra");
    this.bar.querySelector("b").textContent = "🪨 " + (ob.name || "巨石") + (this.mouseMode() ? "｜左鍵或再按 " + keyLab(sk.key) + "＝投擲・右鍵放下" : "｜再按住 5 拖曳指向落點，放開投擲");
    this.say(sk, "舉起" + (ob.name || "巨石"), "ok");
  };
  /** 手機選擇目標：拖曳方向（依鏡頭）＋距離 → 地面上的點，選離這個點最近的物體；點附近沒有就選這個方向上最近的 */
  P.lSelectTo = function (aim) {
    if (!this.lSel) return;
    // 範圍內每個物體都可以選：拖曳方向最接近物體所在的方向就選它（同方向有好幾個時，拖越遠選越遠的）
    var C = this.player.controller, R = this.sk.lift.range, rad = 30, k = Math.max(0, Math.min(1, (aim.dist - rad) / (rad * 4))), yaw = this.aimYaw(aim), want = 1 + k * (R - 1);
    var ob = null, bs = 1e9;
    this.lift.inRange(C.pos, R).forEach(function (o) {
      var dx = o.x - C.pos.x, dz = o.z - C.pos.z, d = Math.hypot(dx, dz);
      var sc = Math.abs(NS.math.angleDiff(yaw, Math.atan2(dx, dz))) + Math.abs(d - want) / R * 0.5;
      if (sc < bs) { bs = sc; ob = o; }
    });
    if (ob && ob !== this.lSel.ob) { this.lSel.ob = ob; this.bar.querySelector("b").textContent = "🪨 " + (ob.name || "巨石") + "｜放開舉起"; }
    this.lift.showMark(this.lSel.ob);
  };
  /** 電腦選擇目標：範圍內離游標（地面上的點）最近的物體 */
  P.lSelectMouse = function () {
    if (!this.lSel) return;
    var C = this.player.controller, pt = this.mousePt(), ob = null, bs = 1e9;
    this.lift.inRange(C.pos, this.sk.lift.range).forEach(function (o) { var d = Math.hypot(o.x - pt.x, o.z - pt.z) - o.r; if (d < bs) { bs = d; ob = o; } });
    if (ob && ob !== this.lSel.ob) { this.lSel.ob = ob; this.bar.querySelector("b").textContent = "🪨 " + (ob.name || "巨石") + "｜放開按鍵舉起"; }
  };
  P.throwLift = function (pt) {
    if (!this.lMode()) return;
    var sk = this.sk, ob = this.lift.holding; pt = this.lClamp(pt || this.lDefaultPt());
    this.lift.throwTo(pt); this.lThrow = null;
    this.cdEnd[sk.id] = now() + sk.cooldown;
    this.say(sk, pt.plate ? "投向機關壓板！" : "投擲", "ok");
    this.note("THROW " + (ob.id || ob.kind) + " → " + pt.x.toFixed(1) + "," + pt.z.toFixed(1));
    this.bar.style.display = "none"; this.bar.classList.remove("terra");
    var C = this.player.controller; this.aimTo = Math.atan2(pt.x - C.pos.x, pt.z - C.pos.z);
    this.finish();
  };
  P.updateLift = function (dt) {
    var pl = this.player, C = pl.controller, L = this.lift, tip = this.tipPos(this.tip).clone();
    if (this.lSel && this.sk && this.state === S.CHARGING) {     // 手機選擇中：面向候選物體
      if (this.mouseMode()) this.lSelectMouse();               // 電腦：滑鼠指向範圍內最近的物體
      var so = this.lSel.ob; L.showMark(so); L.showCandidates(L.inRange(C.pos, this.sk.lift.range));
      if ((pl.sm.state === "JUMP" || pl.sm.state === "CLIMB")) this.cancel("已取消");
      else if (!moving(pl)) this.aimTo = Math.atan2(so.x - C.pos.x, so.z - C.pos.z);
    }
    if (L.holding && this.clipName && this.lEnd && now() >= this.lEnd) { this.endClip(0.3); this.clipName = null; this.lEnd = 0; }   // 舉起的動作做完：回到待命（物體繼續懸浮）
    if (L.holding) {
      if (!this.lMode()) { L.drop({ x: C.pos.x + Math.sin(C.yaw) * 1.6, z: C.pos.z + Math.cos(C.yaw) * 1.6 }); }   // 技能被別的動作中斷：放下
      else if (pl.sm.state === "JUMP" || pl.sm.state === "CLIMB" || (pl.interaction && (pl.interaction.held || pl.interaction.pending))) { this.cancel("放下了"); }
    }
    var ob = L.holding, carry = null;
    if (ob) {
      var fy = C.yaw, d = 1.3 + ob.r;
      carry = { x: C.pos.x + Math.sin(fy) * d, y: C.pos.y + 1.15 + ob.h * 0.15, z: C.pos.z + Math.cos(fy) * d };
      var pt = this.mouseMode() ? this.mousePt() : this.lThrow && this.lThrow.drag ? this.lThrow.drag : this.lDefaultPt();
      pt = this.lClamp(pt); L.aim(pt);
      if (!moving(pl)) this.aimTo = Math.atan2(pt.x - C.pos.x, pt.z - C.pos.z);
    } else L.aim(null);
    L.update(dt, tip, carry || C.pos);
  };
  /* ---------- 地形技（地元素特殊技能 1「大地藍圖」）----------
   *   XY＝地面上的方格位置，Z＝高度（往上增加、往下減少）：
   *     電腦：滑鼠移動選 XY；按住左鍵上下拖曳調 Z，放開左鍵施放；滾輪也能調 Z；右鍵取消
   *     手機、平板：① 按住 4 號鈕往外拖曳指向 XY，放開＝鎖定（直接點一下＝正前方）
   *                 ② 再按住 4 號鈕往上／下拖調 Z，放開＝施放（直接點一下＝整平）；旁邊的 ✖＝取消
   *   Z 每格 0.25 m，相對於這格目前的高度，沒有上下限（可以一直往上疊、往下挖，蓋樓梯）；角色、怪獸站著的方格不能施放
   *   Z＝0 施放＝整平（平地變成 8 cm 石板平台，已隆起／凹陷的格子維持高度、表面變成平台網格） */
  /** 手機：✖ 放在 4 號鈕外側、提示文字放在 4 號鈕上方（右手拇指附近，不擋畫面中央） */
  P.layoutTerrainUI = function () {
    var b = this.sk && this.btn(this.sk); if (!b || !b.el) return;
    var r = b.el.getBoundingClientRect(), W = w.innerWidth, H = w.innerHeight, lefty = !!this.act.lefty;
    var pn = this.tPanel.style, bar = this.bar.style;
    pn.right = bar.right = bar.left = pn.left = "auto"; bar.top = "auto";
    if (H > W) {                                                 // 直式：技能鈕群的上方、靠右手那一側
      var top = H, btns = this.act.buttons;
      Object.keys(btns).forEach(function (k) { var e = btns[k].el; if (e && e.offsetParent !== null && e.style.display !== "none") top = Math.min(top, e.getBoundingClientRect().top); });
      pn.top = Math.round(top - 48) + "px";
      bar.bottom = Math.round(H - top + 6) + "px";
      if (lefty) { pn.left = "12px"; bar.left = "58px"; } else { pn.left = Math.round(W - 50) + "px"; bar.right = "58px"; }
    } else {                                                     // 橫式：4 號鈕外側
      pn.top = Math.round(r.top + r.height / 2 - 19) + "px";
      pn.left = Math.round(lefty ? r.right + 6 : r.left - 44) + "px";
      bar.bottom = Math.round(H - r.top + 6) + "px";
      if (lefty) bar.left = Math.round(r.left) + "px"; else bar.right = Math.round(W - r.right) + "px";
    }
  };
  P.tMode = function () { return !!(this.sk && this.sk.type === "terrain" && this.state === S.CHARGING); };
  P.initTerrainUI = function () {
    var self = this, d = w.document;
    if (!d.getElementById("mfc-tz-css")) {
      var st = d.createElement("style"); st.id = "mfc-tz-css";
      st.textContent = ".mfc-skbar.terra.side{left:auto;right:auto;transform:none;width:auto;height:auto;background:none;box-shadow:none}.mfc-skbar.terra.side i{display:none}" +
        ".mfc-skbar.terra.side b{position:static;transform:none;display:block;max-width:190px;white-space:normal;text-align:left;font:700 12px/1.35 system-ui,sans-serif;background:rgba(16,40,30,.62);padding:5px 8px;border-radius:9px}" +
        ".mfc-tz{position:fixed;display:none;z-index:31}.mfc-tz button{width:38px;height:38px;border-radius:50%;border:2px solid rgba(255,255,255,.85);background:rgba(90,40,30,.78);color:#fff;font:700 16px/1 system-ui,sans-serif;touch-action:none;-webkit-user-select:none;user-select:none}.mfc-tz button:active{transform:scale(.92)}";
      d.head.appendChild(st);
    }
    var pn = d.createElement("div"); pn.className = "mfc-tz";                 // 手機、平板：只有一顆 ✖（取消），放在 4 號鈕旁邊
    pn.innerHTML = '<button data-tz="no" aria-label="取消大地藍圖">✖</button>';
    d.body.appendChild(pn); this.tPanel = pn;
    pn.addEventListener("pointerdown", function (e) { e.preventDefault(); e.stopPropagation(); if (self.tMode()) self.cancel("已取消"); });
    // 電腦：藍圖模式中，畫面上的左鍵＝調 Z（不轉動鏡頭）、右鍵＝取消
    this.onTPDown = function (e) {
      if (self.lMode() && e.pointerType === "mouse" && self.o.dom && e.target === self.o.dom) {   // 巨岩搬運：左鍵投擲、右鍵放下（不轉動鏡頭）
        e.stopPropagation(); e.preventDefault();
        if (e.button === 2) self.cancel("放下了"); else if (e.button === 0) self.throwLift(self.mousePt());
        return;
      }
      if (!self.tMode() || e.pointerType !== "mouse" || !self.o.dom || e.target !== self.o.dom) return;
      e.stopPropagation(); e.preventDefault();
      if (e.button === 2) { self.cancel("已取消"); return; }
      if (e.button === 0) self.tZdrag = { y0: e.clientY, z0: self.tz };
    };
    this.onTPMove = function (e) { if (self.tZdrag && e.pointerType === "mouse") self.tz = self.tZdrag.z0 + Math.round((self.tZdrag.y0 - e.clientY) / 28) * 0.25; };
    this.onTPUp = function (e) { if (self.tZdrag && e.pointerType === "mouse" && e.button === 0) { self.tZdrag = null; self.tHoldCell = true; if (self.tMode()) self.release(); } };
    this.onCtx = function (e) { if (self.tMode() || self.lMode() || self._ctxT > now()) { e.preventDefault(); self._ctxT = now() + 0.3; } };
    w.addEventListener("pointerdown", this.onTPDown, true);
    w.addEventListener("pointermove", this.onTPMove, { passive: true });
    w.addEventListener("pointerup", this.onTPUp, true);
    w.addEventListener("contextmenu", this.onCtx, true);
  };
  /** 手機第二次按住 4 號鈕：往上拖＝隆起、往下拖＝凹陷（按鈕外每 28 px＝0.25 m；拖回按鈕上＝0） */
  P.tZtouchTo = function (aim) {
    if (!this.tZtouch) return;
    var d = aim ? -aim.dy * Math.max(0, aim.dist - 26) : 0;
    this.tz = this.tZtouch.z0 + Math.round(d / 28) * 0.25;
  };
  /** 手機：從 4 號鈕拖曳 → 方向（依鏡頭換算）＋距離（拖越遠越遠，最遠＝施放距離） */
  P.tDragTo = function (aim) {
    var T = this.sk.terrain, rad = 30, k = Math.max(0, Math.min(1, (aim.dist - rad) / (rad * 3.5))), C = this.player.controller;
    var yaw = this.aimYaw(aim), dist = 1 + k * (T.range - 1.2);
    this.tDrag = { x: C.pos.x + Math.sin(yaw) * dist, z: C.pos.z + Math.cos(yaw) * dist };
  };
  /** 目前指向的方格（XY） */
  P.terrainCell = function () {
    var sk = this.sk, T = sk.terrain, C = this.player.controller, x, z;
    if (this.mouseMode() && (this.tZdrag || this.tHoldCell) && this.tCell) return this.tCell;   // 左鍵調 Z 時位置固定
    if (this.mouseMode() && (this.mouseAim(true), this.aimPt)) { x = this.aimPt.x; z = this.aimPt.z; }
    else if (!this.mouseMode() && this.tDrag) { x = this.tDrag.x; z = this.tDrag.z; }
    else { var fy = this.o.camYaw ? Math.atan2(-Math.sin(this.fwdYaw()), -Math.cos(this.fwdYaw())) : C.yaw; x = C.pos.x + Math.sin(fy) * T.dist; z = C.pos.z + Math.cos(fy) * T.dist; }
    if (this.mouseMode() || !this.tLock) {                       // 超過最遠距離就拉回（手機鎖定後不再跟著角色）
      var dx = x - C.pos.x, dz = z - C.pos.z, d = Math.hypot(dx, dz), lim = T.range - 0.5;
      if (d > lim) { x = C.pos.x + dx / d * lim; z = C.pos.z + dz / d * lim; }
    }
    return this.terrain.cellAt(x, z);
  };
  /** 會踩在地上的角色：自己、怪獸與標靶、其他玩家（大地藍圖避開他們站的地方） */
  P.terrainActors = function () {
    var C = this.player.controller; return [{ x: C.pos.x, z: C.pos.z, r: C.p.radius }].concat((this.o.targets ? this.o.targets() : []).filter(function (t) { return !t.down; }), this.o.occupants ? this.o.occupants() : []);
  };
  P.updateTerrain = function (dt) {
    var pl = this.player, sk = this.sk, T = sk.terrain, C = pl.controller;
    if (this.state === S.CHARGING) {
      this.t += dt;
      if (pl.interaction && (pl.interaction.held || pl.interaction.pending)) { this.cancel("拿取物品中斷了施法"); return; }
      if ((pl.sm.state === "JUMP" || pl.sm.state === "CLIMB")) { this.cancel("跳躍中斷了施法"); return; }
      if (!this.tLock || this.mouseMode()) this.tCell = this.terrainCell();
      var c = this.tCell, skip = this.terrain.skipOf(c.i, c.j, this.terrainActors()), full = !!skip && !skip.left, base = this.terrain.heightIJ(c.i, c.j, full ? null : skip), L = this.terrain.limits(c.i, c.j);
      this.tz = Math.max(L.min - base, Math.min(L.max - base, Math.round(this.tz * 4) / 4));
      var target = base + this.tz, dist = Math.hypot(c.x - C.pos.x, c.z - C.pos.z);
      // 站著角色、怪獸的地方自動扣除，其餘照常改變；整塊都不能改才擋下
      this.tWhy = dist > T.range + 0.3 ? "太遠了，靠近一點再施放" : full ? (skip.fixed ? "高台不能改變，往旁邊移一格" : "這裡都站了角色，換個位置") : "";
      this.tOk = !this.tWhy;
      this.tH = target; this.tBase = base;
      var gb = this.terrain.groundBase(c.i, c.j);
      this.terrain.preview(c, Math.abs(this.tz) < 0.01 && Math.abs(base - gb) < 0.01 ? gb + 0.08 : target, base, this.tOk, skip);
      if (dist > 0.6) this.aimTo = Math.atan2(c.x - C.pos.x, c.z - C.pos.z);
      var zt = Math.abs(this.tz) < 0.01 ? "整平" : (this.tz > 0 ? "Z +" : "Z −") + Math.abs(this.tz).toFixed(2) + " m";
      var hint = this.mouseMode() ? "｜左鍵上下拖＝Z・放開施放・右鍵取消" : this.tZtouch ? "｜放開＝施放" : this.tLock ? "｜再按住 4 往上／下拖＝高低，放開施放（點一下＝整平）" : "｜拖曳 4 號鈕指向位置，放開鎖定";
      if (!this.mouseMode() && (this._layT = (this._layT || 0) + dt) > 0.5) { this._layT = 0; this.layoutTerrainUI(); }
      this.bar.querySelector("b").textContent = (this.tOk ? "🟩 " : "⛔ " + this.tWhy + "｜") + zt + "（高度 " + target.toFixed(2) + " m）" + hint;
      this.bar.querySelector("i").style.width = Math.round(Math.min(1, Math.abs(this.tz) / 1.5) * 100) + "%";
    } else if (this.state === S.CASTING) {
      this.t += dt;
      if (this.t >= this.impactAt) {                           // 出手瞬間：測量光束射到方格，地形改變
        var tc = this.tCast, from = this.tipPos(this.tip).clone(), to = new this.THREE.Vector3(tc.x, Math.max(this.terrain.groundBase(tc.i, tc.j), this.terrain.heightIJ(tc.i, tc.j)) + 0.02, tc.z);
        this.terrain.beam(from, to);
        var sk2 = this.terrain.skipOf(tc.i, tc.j, this.terrainActors());        // 出手瞬間再算一次：有人走進來就避開他站的地方
        if (sk2 && !sk2.left) this.say(this.sk, "這裡都站了角色，地形沒有改變", "no");
        else this.terrain.shape(tc.i, tc.j, tc.h, tc.plate, false, false, sk2);
        this.state = S.RECOVERY; this.note("RECOVERY terrain " + (tc.plate ? "plate" : tc.h > tc.base ? "raise" : "lower") + " " + tc.h.toFixed(2));
      }
    } else if (this.state === S.RECOVERY) {
      this.t += dt;
      if (this.t >= this.recoverEnd() || (this.clipName && !this.playing())) this.finish();
    }
  };
  P.castTerrain = function () {
    var sk = this.sk, self = this, C = this.player.controller;
    this.updateTerrain(0);
    if (!this.tOk) { this.say(sk, this.tWhy || "不能施放", "no"); return; }
    var c = this.tCell;
    this.terrain.preview(null); this.tPanel.style.display = "none"; this.bar.style.display = "none"; this.bar.classList.remove("terra", "side"); this.bar.style.left = this.bar.style.right = this.bar.style.bottom = this.bar.style.top = ""; if (this.o.dom) this.o.dom.style.cursor = "";
    if (Math.hypot(c.x - C.pos.x, c.z - C.pos.z) > 0.4) this.aimTo = Math.atan2(c.x - C.pos.x, c.z - C.pos.z);
    var plate = Math.abs(this.tz) < 0.01;
    this.tCast = { i: c.i, j: c.j, x: c.x, z: c.z, h: this.tH, base: this.tBase, plate: plate };
    var spd = sk.anim.speed || 1;
    this.castDur = (this.castClip ? this.castClip.duration : (sk.anim.dur || 1.6)) / spd;
    this.impactAt = this.castDur * sk.anim.releaseAt;
    this.state = S.CASTING; this.t = 0; this.aimPt = null;
    this.anim(sk.anim.cast, true, spd).then(function (cl) { if (self.sk === sk && cl && self.state !== S.IDLE) self.clipName = cl.name; });
    var cq = this.charges(sk); if (cq.n === chargeMax(sk)) cq.next = now() + sk.cooldown; cq.n--; if (cq.n < 1) this.cdEnd[sk.id] = cq.next;      // 充能：用完才進冷卻
    this.say(sk, sk.label, "ok");
    this.note("CASTING terrain z=" + this.tz.toFixed(2) + " @" + c.i + "," + c.j);
  };
  P.castAoe = function () {
    var sk = this.sk, A = sk.area, self = this, el = this.elem || sk.element, c = this.aoeCenter(this.aoeC).clone(), C = this.player.controller;
    if (Math.hypot(c.x - C.pos.x, c.z - C.pos.z) > 0.4) this.aimTo = Math.atan2(c.x - C.pos.x, c.z - C.pos.z);
    this.area.visible = false; this.mark.visible = false; if (this.o.dom) this.o.dom.style.cursor = "";
    var q = this.lvOf(sk), R = this.aoeR(sk);
    this.showHitMarks(c, R);                                   // 命中標記留到爆發那一刻
    var spd = sk.anim.speed || 1;
    this.castDur = (this.castClip ? this.castClip.duration : (sk.anim.dur || 3)) / spd;
    this.impactAt = this.castDur * sk.anim.releaseAt;
    this.state = S.CASTING; this.t = 0; this.lock = null; this.aimPt = null; this.aoeDrag = null;
    this.anim(sk.anim.cast, true, spd).then(function (cl) { if (self.sk === sk && cl && self.state !== S.IDLE) self.clipName = cl.name; });
    this.cdEnd[sk.id] = now() + sk.cooldown;
    var nm = (sk.names && sk.names[el]) || sk.label;
    this.say(sk, nm, "ok");
    var sp = q && this.lvfx.special(q.el, q.lv);
    if (sp) sp.fire(c, R, { preset: "aoe" + q.lv, cast: this.impactAt, avoid: { x: C.pos.x, z: C.pos.z }, onImpact: function () { self.aoeHit(sk, c, R, q); } });   // 專屬特效（地元素）
    else if (this.aoe) {
      var ev = this.aoe.trigger(el, c, R, { cast: this.impactAt, lv: q ? q.lv : 0, onImpact: function () { self.aoeHit(sk, c, R, q); } });
      if (q) this.lvfx.aoeAttach(ev, q.el, q.lv);             // 技能等級：雙層法陣、多波衝擊、壓暗、結界光柱…
    }
    this.note("CASTING aoe " + el + " @" + c.x.toFixed(1) + "," + c.z.toFixed(1));
  };
  /** 手機拖曳 → 範圍位置：方向＝拖曳方向（依鏡頭換算），距離＝拖多遠（拖到按鈕約 3.5 倍半徑外＝最遠施放距離） */
  /* ---------- 止水領域（水元素特殊技能 4）：瞄準和範圍魔法相同，揮手瞬間丟出水球 ---------- */
  P.castStill = function () {
    var sk = this.sk, self = this, c = this.stillC = this.aoeCenter(this.aoeC).clone(), C = this.player.controller, spd = sk.anim.speed || 1;
    if (Math.hypot(c.x - C.pos.x, c.z - C.pos.z) > 0.4) this.aimTo = Math.atan2(c.x - C.pos.x, c.z - C.pos.z);
    this.area.visible = false; this.mark.visible = false; if (this.o.dom) this.o.dom.style.cursor = "";
    this.castDur = (sk.anim.dur || 1.6) / spd; this.impactAt = this.castDur * sk.anim.releaseAt; this.state = S.CASTING; this.t = 0; this.lock = null; this.aimPt = null; this.aoeDrag = null;
    this.anim(sk.anim.cast, true, spd).then(function (cl) { if (self.sk === sk && cl && self.state !== S.IDLE) self.clipName = cl.name; });
    this.cdEnd[sk.id] = now() + sk.cooldown; this.say(sk, sk.label, "ok"); this.note("CASTING still"); if (this.wfx) this.wfx.cast(this.impactAt);
  };
  P.throwStill = function () {
    var sk = this.sk, self = this, F = sk.still, R = sk.area.radius;
    this.still.throw(this.tipPos(new this.THREE.Vector3()), this.stillC, R, F.duration, F.speed, function (z) {
      self.spHit(sk, { x: z.x, y: z.y, z: z.z }, R, F.power, "still");      // 水球炸開的瞬間
      var n = (self.o.monsters ? self.o.monsters() : []).filter(function (m) { return m.ready !== false && !m.dead && !m.down && Math.hypot(m.x - z.x, m.z - z.z) < R; }).length + (self.o.slowables ? self.o.slowables(z) : 0);
      self.say(sk, sk.label + (n ? "：" + n + " 個目標變慢 " + Math.round((1 - F.speed) * 100) + "%" : ""), "ok");
    });
  };
  /* ---------- 順風傳音（風元素特殊技能 1）：瞄準和範圍魔法相同，光蝶在指尖成形，出手瞬間飛向落點 ---------- */
  P.beaconSpot = function (c) {                               // 落點下面沒有地面（懸崖外）或在場地外：往自己這邊收回到有地面的地方
    var C = this.player.controller, P0 = C.pos, n = 24, i, k, x, z, g, B = this.o.bounds || 1e6;
    for (i = 0; i < n; i++) { k = 1 - i / n; x = P0.x + (c.x - P0.x) * k; z = P0.z + (c.z - P0.z) * k; g = C.groundAt ? C.groundAt(x, z, P0.y + 2.5) : 0; if (g != null && Math.abs(g - P0.y) <= 6 && Math.hypot(x, z) <= B) return { x: x, y: g, z: z }; }
    return { x: P0.x, y: P0.y, z: P0.z };
  };
  P.castBeacon = function () {
    var sk = this.sk, self = this, C = this.player.controller, spd = sk.anim.speed || 1, c = this.bcAt = this.beaconSpot(this.aoeXZ(this.aoeC)), T = this.THREE;
    if (Math.hypot(c.x - C.pos.x, c.z - C.pos.z) > 0.4) this.aimTo = Math.atan2(c.x - C.pos.x, c.z - C.pos.z);
    this.area.visible = false; this.mark.visible = false; if (this.o.dom) this.o.dom.style.cursor = "";
    this.castDur = (sk.anim.dur || 1.6) / spd; this.impactAt = this.castDur * sk.anim.releaseAt; this.state = S.CASTING; this.t = 0; this.lock = null; this.aimPt = null; this.aoeDrag = null;
    this.anim(sk.anim.cast, true, spd).then(function (cl) { if (self.sk === sk && cl && self.state !== S.IDLE) self.clipName = cl.name; });
    var v = new T.Vector3(); this.beacon.hold(function (out) {      // 指尖：手腕往手指方向再出去一點
      var B = self.player.rig && self.player.rig.bones, h = B && B[sk.anim.hand || "RightHand"], f = B && B[(sk.anim.hand || "RightHand").replace("Hand", "ForeArm")]; if (!h) return self.tipPos(out); h.getWorldPosition(out); if (f) { f.getWorldPosition(v); v.subVectors(out, v).normalize(); out.addScaledVector(v, 0.10); } return out;
    });
    this.cdEnd[sk.id] = now() + sk.cooldown; this.say(sk, sk.label, "ok"); this.note("CASTING beacon"); if (this.wdfx) this.wdfx.cast(this.impactAt);
  };
  P.sendBeacon = function () { var sk = this.sk, self = this; this.beacon.send(this.bcAt, sk.beacon.duration, function (q) { if (self.wdfx) self.wdfx.gust(q, 2.2, 0.8); self.note("BEACON " + q.x.toFixed(1) + "," + q.z.toFixed(1)); }); };
  /* ---------- 真理光束（光元素特殊技能 1）----------
   *   按住＝持續照射（最長 5 秒），放開＝收光；光束結束才開始冷卻。照射中可以走動、隨時改變方向
   *   電腦：滑鼠指向；手機：拖曳方向，沒拖曳時自動對準面前的機關。靠近機關會自動吸附；牆和高台會擋住光 */
  P.beginTruth = function (sk) {
    var why = this.reason(sk); if (why) { this.say(sk, why, "no"); return false; } var self = this, an = sk.anim, sp = an.speed || 1;
    this.sk = sk; this.state = S.CHARGING; this.t = 0; this.chg = 0; this.clipName = null; this.lock = null; this.aimPt = null; this.aimTo = null; this.dragYaw = null; this.trEnd = false; this.trOn = false; this.trUsed = 0; this.trTg = null; this.elem = this.elementNow();
    this.castDur = (an.dur || 1.6) / sp; this.impactAt = this.castDur * an.releaseAt; this.holdYaw(); if (!moving(this.player)) this.player.sm.locoClip = "idle"; this.bar.style.display = "none"; if (this.o.dom && this.mouseMode()) this.o.dom.style.cursor = "crosshair";
    this.anim(an.cast, true, sp).then(function (c) { if (self.sk === sk && c && self.state !== S.IDLE) self.clipName = c.name; }); var b = this.btn(sk); if (b) { b.el.classList.add("sk-chg"); b.el.style.setProperty("--chg", 1); }
    this.say(sk, sk.label, "ok"); this.note("CASTING truth"); return true;
  };
  P.palm = function (out, hand) { var B = this.player.rig && this.player.rig.bones, h = B && B[hand], f = B && B[hand.replace("Hand", "ForeArm")], v = this.tmpP || (this.tmpP = new this.THREE.Vector3()); if (!h) return this.tipPos(out); h.getWorldPosition(out); if (f) { f.getWorldPosition(v); v.subVectors(out, v).normalize(); out.addScaledVector(v, 0.12); } return out; };
  /** 光從 a 往 b 走：碰到牆、高台、障礙物就停在前面；near＝離終點多近以內不檢查（機關本身就是障礙物） */
  P.rayStop = function (a, b, near) {
    var d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.floor((d - near) / 0.25), i, k, x, y, z, self = this, ob = this.o.obstacles || []; for (i = 2; i <= n; i++) { k = i * 0.25 / Math.max(d, 0.01); if (k > 1) break; x = a.x + (b.x - a.x) * k; y = a.y + (b.y - a.y) * k; z = a.z + (b.z - a.z) * k; var g = this.o.solidAt ? null : this.groundY(x, z);
      if (this.o.solidAt ? this.o.solidAt(x, y, z) : (g != null && g > y + 0.05) || ob.some(function (q) { return (q.h == null ? 1.2 : q.h) + (q.y || 0) > y && Math.hypot(q.x - x, q.z - z) < q.r + 0.08; })) { k = Math.max(0, k - 0.25 / Math.max(d, 0.01)); return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k }; } } return null;
  };
  P.updateTruth = function (dt) {
    var sk = this.sk, B = sk.truth, C = this.player.controller, st = this.player.sm.state, T = this.THREE, self = this; this.t += dt; if (st === "JUMP" || st === "CLIMB" || st === "HURT") return this.cancel("光束被中斷");
    var mouse = this.mouseMode() && !(this.mouse && this.mouse.ui), base = this.aimTo, best = null, bs = 1e9, v = this.tmp2; if (mouse) { this.mouseAim(true); base = this.aimTo; } var yaw0 = base != null ? base : C.yaw, list = this.o.truths ? this.o.truths() : [];
    list.forEach(function (t) { if (!t) return; var dx = t.x - C.pos.x, dz = t.z - C.pos.z, d = Math.hypot(dx, dz), a, s; if (d > B.range || d < 0.4 || Math.abs(t.y - C.pos.y) > 5) return; if (mouse) { v.set(t.x, t.y, t.z).project(self.o.camera); if (v.z > 1) return; s = Math.hypot((v.x * 0.5 + 0.5) * self.mouse.w - self.mouse.x, (-v.y * 0.5 + 0.5) * self.mouse.h - self.mouse.y); if (s > Math.max(54, self.mouse.h * 0.11)) return; } else { a = Math.atan2(dx, dz) - yaw0; a = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); if (a > (self.aimTo != null ? 0.35 : 0.75)) return; s = a * 6 + d * 0.15; } if (s < bs) { bs = s; best = t; } });
    var want = best ? Math.atan2(best.x - C.pos.x, best.z - C.pos.z) : yaw0; C.yaw = NS.math.dampAngle(C.yaw, want, 12, dt); C.targetYaw = C.faceOverride = C.yaw;
    if (this.t < this.impactAt) return;
    // 出手姿勢停住，像一直推著光
    var am = this.player.anim, n = this.clipName; if (n) { if (am.cur === n && am.curAction) am.curAction.timeScale = 0.03; if (am.upperOn && am.upperName === n && am.upperAction) am.upperAction.timeScale = 0.03; }
    this.trOn = true; this.trUsed += dt; var a = this.palm(this.trA || (this.trA = new T.Vector3()), sk.anim.hand || "RightHand"), b = this.trB || (this.trB = new T.Vector3()); if (best) b.set(best.x, best.y, best.z); else if (mouse && this.aimPt && Math.hypot(this.aimPt.x - C.pos.x, this.aimPt.z - C.pos.z) < B.range) b.set(this.aimPt.x, (this.aimPt.y != null ? this.aimPt.y : this.groundY(this.aimPt.x, this.aimPt.z)) + 0.05, this.aimPt.z); else b.set(C.pos.x + Math.sin(C.yaw) * B.range, a.y, C.pos.z + Math.cos(C.yaw) * B.range);
    var stop = this.rayStop(a, b, best ? (best.r || 0.5) + 0.35 : 0.1); if (stop) { b.set(stop.x, stop.y, stop.z); best = null; } this.trTg = best; this.truth.beam(a, b, best, dt);
    var bt = this.btn(sk); if (bt) bt.el.style.setProperty("--chg", Math.max(0, 1 - this.trUsed / B.duration)); if (this.trUsed >= B.duration || (this.trEnd && this.trUsed >= B.min)) { this.offTruth(); this.finish(); }
  };
  P.offTruth = function () { var sk = this.sk, b = this.btn(sk); this.truth.end(); if (b) { b.el.classList.remove("sk-chg"); b.el.style.removeProperty("--chg"); } if (this.o.dom) this.o.dom.style.cursor = ""; if (this.trOn) { this.cdEnd[sk.id] = now() + sk.cooldown; this.note("TRUTH off " + this.trUsed.toFixed(1)); } this.trOn = false; this.trTg = null; };
  /* ---------- 星盤投影（光元素特殊技能 2）----------
   *   點一下（或按住瞄準再放開）＝放一顆星標，最多 max 顆；放滿後每按一下＝瞬移到下一顆（X.i）。還沒放滿時，按住 hold 秒不拖曳＝提早出發；出發後不能再加放
   *   每顆星標的正下方都要站得住，從角色看過去不能被牆擋住。第一顆放下後 duration 秒內沒出發就消失；出發或消失時才開始冷卻 */
  P.beginStars = function (sk) {
    var B = sk.astral, X = this.ss, n = X ? X.list.length : 0, why, pl = this.player; if (this.sf) { if (X && X.at + 1 + X.q < n) X.q++; return false; } if (this.sk === sk && this.state === S.RECOVERY)      /* 瞬移途中再按：記住，落地後接著走下一顆 */ { this.aimTo = null; this.finish(); }      // 連點：不用等收招
    if (n >= B.max || (X && X.i > 0)) return this.goStars(sk);
    why = this.reason(sk) || (this.o.blinkBlock && this.o.blinkBlock()); if (why) { this.say(sk, String(why).replace("瞬移", "施放"), "no"); return false; }
    this.sk = sk; this.state = S.CHARGING; this.t = 0; this.chg = 0; this.clipName = null; this.lock = null; this.aimPt = null; this.aimTo = null; this.dragYaw = null; this.aoeDrag = null; this.orb = null; this.elem = this.elementNow(); this.bar.style.display = "none"; this.o.loadClip(sk.anim.cast).catch(function () {});
    if (this.o.dom && this.mouseMode()) this.o.dom.style.cursor = "crosshair"; this.note("AIM star " + (n + 1)); this.starQ = this.starAim(); return true;
  };
  /** 瞄準點：電腦＝游標下的地面；手機＝拖曳；直接點一下＝還沒標記的敵人，沒有敵人就在前方左、右、中交錯。站不住或被擋住就往回收 */
  P.starAim = function () {
    var sk = this.sk, B = sk.astral, A = sk.area, C = this.player.controller, P0 = C.pos, L = this.ss ? this.ss.list : [], cy = this.o.camYaw ? this.fwdYaw() : C.yaw + Math.PI, yaw = Math.atan2(-Math.sin(cy), -Math.cos(cy)), d = A.range, self = this, a, x, z, g, y, hit = false, tries = null;
    if (this.mouseMode() && !(this.mouse && this.mouse.ui)) { this.mouseAim(true); this.lock = null; if (this.aimPt) { yaw = Math.atan2(this.aimPt.x - P0.x, this.aimPt.z - P0.z); d = Math.min(d, Math.hypot(this.aimPt.x - P0.x, this.aimPt.z - P0.z)); } }
    else if (this.aoeDrag) { yaw = this.aoeDrag.yaw; d = this.aoeDrag.dist; }
    else {
      var bd = A.range, best = null; (this.o.targets ? this.o.targets() : []).forEach(function (t) { var dx = t.x - P0.x, dz = t.z - P0.z, q = Math.hypot(dx, dz), an = Math.atan2(dx, dz) - yaw; if (t.down || q > bd || q < 1.6 || Math.abs(Math.atan2(Math.sin(an), Math.cos(an))) > 1.1 || L.some(function (s) { return Math.hypot(s.x - t.x, s.z - t.z) < 2.2; })) return; bd = q; best = t; });
      if (best) { yaw = Math.atan2(best.x - P0.x, best.z - P0.z); d = bd; } else { yaw += [0.42, -0.42, 0][L.length] || 0; d = Math.min(A.range, A.dist + L.length * 2.6); }
      tries = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4];      // 直接點一下：這個方向放不下就往兩旁找
    }
    a = { x: P0.x, y: P0.y + 0.9, z: P0.z };
    var yaw0 = yaw, d0 = d, i; tries = tries || [0]; for (i = 0; i < tries.length; i++) for (yaw = yaw0 + tries[i], d = d0; d >= B.min; d -= 0.4) {
      x = P0.x + Math.sin(yaw) * d; z = P0.z + Math.cos(yaw) * d; g = this.farGround(x, z); if (g == null || !this.farStand(x, z, g, 0.08)) continue; y = g + B.lift; if (this.rayStop(a, { x: x, y: y, z: z }, 0.15)) { hit = true; continue; }
      if (L.some(function (s) { return Math.hypot(s.x - x, s.z - z) < 1.5 && Math.abs(s.g - g) < 2; })) continue; this.aimTo = yaw; return { x: x, y: y, z: z, g: g };
    }
    this.aimTo = yaw0; this.starWhy = hit ? "被牆擋住了，換個位置" : "這裡放不下星標，換個位置"; return null;
  };
  P.placeStar = function () {
    var self = this, sk = this.sk, B = sk.astral, an = sk.anim, sp = an.speed || 1, q = this.starAim(), X = this.ss, touch = !this.mouseMode() && this.o.input && this.o.input.touchUI, key = touch ? "點 " + sk.pos : "按 " + keyLab(sk.key); if (this.o.dom) this.o.dom.style.cursor = ""; this.aimPt = null; this.aoeDrag = null; this.stars.aim(null);
    if (!q) { this.say(sk, this.starWhy, "no"); this.state = S.IDLE; this.sk = null; this.aimTo = null; this.note("STAR blocked"); return; }
    if (!X) X = this.ss = { sk: sk, list: [], left: B.duration, i: 0, q: 0 }; X.list.push(q); this.stars.put(q, this.tipPos(new this.THREE.Vector3())); this.act.vibrate(10);
    this.state = S.RECOVERY; this.t = 0; this.castDur = (an.dur || 1.6) / sp; this.impactAt = this.castDur * an.releaseAt; if (!moving(this.player)) this.player.sm.locoClip = "idle"; this.anim(an.cast, true, sp).then(function (c) { if (self.sk === sk && c && self.state === S.RECOVERY) self.clipName = c.name; });
    this.say(sk, X.list.length >= B.max ? "星標 " + B.max + "/" + B.max + "：再" + key + " 前往第 1 顆" : "星標 " + X.list.length + "/" + B.max, "ok"); this.note("STAR " + X.list.length + " " + q.x.toFixed(1) + "," + q.z.toFixed(1));
  };
  P.updateStarCast = function (dt) {
    var st = this.player.sm.state, it = this.player.interaction, sk = this.sk, B = sk.astral; if (this.sf) return; this.t += dt;
    if (this.state === S.CHARGING) {
      if (st === "JUMP" || st === "CLIMB" || st === "HURT" || (it && (it.held || it.pending))) return this.cancel("放置被中斷");
      if (this.ss && this.t >= B.hold && !this.aoeDrag) return this.goStars(sk);      // 還沒放滿：按住＝提早出發
      if (this.t > 0.12) this.stars.aim(this.starQ = this.starAim()); return;
    }
    if (this.state === S.RECOVERY) { if (this.t >= this.recoverEnd() || (this.clipName && !this.playing())) { this.aimTo = null; this.finish(); } } else this.finish();
  };
  /** 每幀：倒數、鈕上的星標數量、特效 */
  P.updateStars = function (dt) {
    var X = this.ss, C = this.player.controller, b, f; if (X && !this.sf) {
      X.left -= dt; f = X.list[X.i]; if (Math.hypot(f.x - C.pos.x, f.z - C.pos.z) > 45 || !this.avail(X.sk)) X.left = 0;      // 傳送到別處、換了元素：星標收回
      if (X.left <= 0) { if (this.sk === X.sk && this.state === S.CHARGING) this.cancel(); this.say(X.sk, "星標消失了", "no"); this.dropStars(); }
      else { b = this.btn(X.sk); if (b) NS.chargeBadge(b.el, X.list.length - X.i, Math.min(1, Math.ceil(X.left / X.sk.astral.duration * 24) / 24)); }
    }
    this.stars.update(dt);
  };
  /** 星標用完或消失：開始冷卻 */
  P.dropStars = function () { var X = this.ss, b; if (!X) return; this.ss = null; this.stars.end(); this.cdEnd[X.sk.id] = now() + X.sk.cooldown; b = this.btn(X.sk); if (b) NS.chargeBadge(b.el, null); this.note("STAR end"); };
  P.goStars = function (sk) {
    var self = this, X = this.ss, B = sk.astral, pl = this.player, C = pl.controller, ob = pl.object, st = pl.sm.state, it = pl.interaction, why = st === "CLIMB" ? "攀爬中不能瞬移" : st === "HURT" ? "受擊中不能瞬移" : it && (it.held || it.pending) ? "先放下手上的物品" : this.state !== S.IDLE && this.sk !== sk ? "上一招還沒結束" : this.o.blinkBlock && this.o.blinkBlock(); if (why) { this.say(sk, why, "no"); if (this.sk === sk && this.state === S.CHARGING) this.cancel(); return false; }
    this.stars.aim(null); if (this.o.dom) this.o.dom.style.cursor = ""; this.endClip(0.05); this.sk = sk; this.state = S.CASTING; this.t = 0; this.clipName = null; this.lock = null; this.aimPt = null; this.aoeDrag = null; this.aimTo = null; this.elem = this.elementNow(); if (this.status) this.status.immune = true;
    X.q = Math.max(0, X.q - 1); var L = X.list, at = X.at = X.i, to = L[at], H = B.lift - 0.75, pts = [{ x: C.pos.x, y: C.pos.y, z: C.pos.z }, { x: to.x, y: to.g + H, z: to.z }], n = 1, one = B.fly + B.stay, F = this.sf = { t: 0, done: false, land: false, vis: ob ? ob.visible : true }, ev = [], end = to, T0 = n * one, i;
    function show(v) { if (ob) ob.visible = v && F.vis; } function mid(p) { return { x: p.x, y: p.y + 0.75, z: p.z }; }
    for (i = 0; i < n; i++) (function (i) {
      ev.push({ at: i * one, fn: function () { var dx = pts[i + 1].x - pts[i].x, dz = pts[i + 1].z - pts[i].z; self.stars.leg(mid(pts[i]), mid(pts[i + 1]), at); if (Math.hypot(dx, dz) > 0.2) C.yaw = C.targetYaw = C.faceOverride = Math.atan2(dx, dz); show(false); } });
      ev.push({ at: i * one + B.fly, fn: function () { show(true); X.i = at + 1; X.left = Math.max(X.left, B.next); self.stars.boom(at, sk.area.radius); self.act.vibrate(18); self.starHit(sk, to, at); } });
    })(i);
    this.act.vibrate(14); this.note("STAR go " + (at + 1) + "/" + L.length);
    pl.sm.go("CLIMB", { quiet: true, segs: [{ clip: "jumpAir", loop: true, speed: 1, fade: 0.05, tick: function (dt, pos) {
      if (F.done) return true; if (F.last && Math.hypot(pos.x - F.last.x, pos.z - F.last.z) > 1) { F.moved = true; return true; }      // 途中被傳送：以新位置為準
      F.t += dt; while (ev.length && F.t >= ev[0].at) ev.shift().fn(); var k = Math.floor(F.t / one), u, a, b;
      if (F.t < T0) { u = Math.min(1, (F.t - k * one) / B.fly); u = u * u * (3 - 2 * u); a = pts[k]; b = pts[k + 1]; pos.x = a.x + (b.x - a.x) * u; pos.y = a.y + (b.y - a.y) * u; pos.z = a.z + (b.z - a.z) * u; }
      else { u = Math.min(1, (F.t - T0) / B.drop); b = pts[n]; pos.x = b.x; pos.z = b.z; pos.y = b.y + (end.g - b.y) * u * u; if (u >= 1) { F.land = true; pos.y = end.g; } }
      F.last = { x: pos.x, z: pos.z }; return F.land;
    } }], onEnd: function () {
      F.done = true; var g = C.groundAt ? C.groundAt(C.pos.x, C.pos.z, C.pos.y + 0.3) : 0; if (!F.moved && (!F.land || g == null || C.pos.y - g > 0.3)) { C.grounded = false; C.jumpPhase = "air"; C.phaseT = 0; }      // 中斷，或落點的地面已經不見：自然落下
      if (self.sf === F) { self.endStars(); if (self.sk === sk) { self.aimTo = null; self.finish(); } if (F.moved) X.q = 0; if (self.ss === X && !X.q) self.say(sk, "還有 " + (L.length - X.i) + " 顆：再按一次前往下一顆", "ok"); }
    } }); return true;
  };
  P.endStars = function (stop) { var F = this.sf, ob = this.player.object; if (!F) return; this.sf = null; F.done = true; if (ob) ob.visible = F.vis; if (this.status) this.status.immune = false; if (this.ss && this.ss.i >= this.ss.list.length) this.dropStars(); this.note(stop ? "STAR stop" : "STAR land"); };
  /** 光爆：以星標正下方為圓心 */
  P.starHit = function (sk, c, i) {
    var q = { x: c.x, y: c.g, z: c.z }, n = this.spHit(sk, q, sk.area.radius, sk.astral.power, "astral");
    this.note("STAR BOOM " + (i + 1) + " hits=" + n);
  };
  /* ---------- 萬象歸光（光元素特殊技能 3）---------- */
  var CUT = 0.45; function cutEase(k) { k = c01(k); return 1 - Math.pow(1 - k, 3); } NS.cutEase = function (sec) { return cutEase(sec / CUT); };
  /** 冷卻中的技能，剩餘時間縮短 ratio（0.5＝減半），except 除外；包含充能型技能與技能格上的其他技能。回傳縮短了幾個技能 */
  P.cutCooldowns = function (ratio, except) {
    var self = this, t = now(), ex = {}, n = 0;
    this.list.forEach(function (s) {
      if (s.id === except) return; var c = self.chgs[s.id], hit = false, left = (self.cdEnd[s.id] || 0) - t;
      if (left > 0) { self.cdEnd[s.id] = t + left * (1 - ratio); ex[s.id] = left * ratio; hit = true; }
      if (c && c.next > t) { c.next = t + (c.next - t) * (1 - ratio); hit = true; }
      if (hit) { if (self.avail(s)) n++; var b = self.btn(s); if (b) self.pulseBtn(b.el); }
    });
    this.cdCut = { at: t, ex: ex }; (NS.SkillCaster && NS.SkillCaster.live || []).forEach(function (q) { q.cut(ratio).forEach(function (id) { n++; var b = self.act.buttons[id]; if (b) self.pulseBtn(b.el); }); });
    if (w.CustomEvent) w.dispatchEvent(new w.CustomEvent("mfc-cdcut")); return n;      // 電腦版技能列（gameBridge.js）收到後同步跳動
  };
  P.pulseBtn = function (el) { el.classList.remove("cdcut"); void el.offsetWidth; el.classList.add("cdcut"); setTimeout(function () { el.classList.remove("cdcut"); }, 600); };
  P.updateRenewCast = function (dt) {
    var self = this, sk = this.sk, B = sk.renew, C = this.player.controller; this.t += dt;
    if (this.state === S.CASTING && !this.deployed && this.t >= this.impactAt) {
      this.deployed = true; this.state = S.RECOVERY; var c = { x: C.pos.x, y: C.pos.y, z: C.pos.z }, mates = (this.o.linkables ? this.o.linkables() : []).filter(function (m) { return !m.kind && Math.hypot(m.x - c.x, m.z - c.z) <= B.radius && Math.abs((m.y || 0) - c.y) < 5; });
      this.renew.fire(c, B.radius); this.renew.foot(function (v) { return v.set(C.pos.x, C.pos.y, C.pos.z); }); var n = this.cutCooldowns(B.ratio, sk.id);
      mates.forEach(function (m) { self.rnQ.push({ m: m, at: self.renew.reach(Math.hypot(m.x - c.x, m.z - c.z)), ratio: B.ratio }); });
      this.say(sk, (n ? n + " 個技能冷卻減半" : "目前沒有冷卻中的技能") + (mates.length ? "・" + mates.length + " 名隊友受惠" : ""), "ok"); this.act.vibrate([12, 30, 18]); this.note("RENEW cut=" + n + " mates=" + mates.length);
    } else if (this.state === S.RECOVERY && (this.t >= this.recoverEnd() || (this.clipName && !this.playing()))) this.finish();
  };
  /** 每幀：光環走到隊友腳下時才生效 */
  P.updateRenew = function (dt) {
    for (var i = this.rnQ.length - 1; i >= 0; i--) { var q = this.rnQ[i]; if ((q.at -= dt) > 0) continue; this.rnQ.splice(i, 1); (function (m) { if (m.cut) m.cut(q.ratio); this.renew.foot(function (v) { return v.set(m.x, m.y || 0, m.z); }); this.note("RENEW mate " + (m.id || m.name)); }).call(this, q.m); }
    this.renew.update(dt);
  };
  /* ---------- 創世光橋（光元素特殊技能 4）----------
   *   按一下進入光筆模式（duration 秒），再按一次提早結束；模式中照常走路、跳躍。電腦：按住左鍵拖曳；手機：手指在搖桿以外的畫面上拖曳
   *   筆尖沿著游標前進，每 STEP 公尺凝結一塊光磚。坡度：平橋（遇到較高的平台自動接上去）、上梯、下梯
   *   光磚是真的地面：groundAt、collider 只在這裡包一層；踩在光磚上時不受「不能走出浮島」限制，但不會從側邊掉下去（防墜落：br.nearest 找橋身中線，超出橋寬就推回來） */
  P.beginPen = function (sk) {
    var why; if (this.pen) { this.endPen(); return true; } why = this.reason(sk) || (this.o.blinkBlock && this.o.blinkBlock()); if (why) { this.say(sk, String(why).replace("瞬移", "施放"), "no"); return false; }
    this.wrapGround(); var C = this.player.controller, B = sk.bridge; this.pen = { sk: sk, left: B.duration, ink: B.ink, mode: 0, st: null }; this.brSafe = { x: C.pos.x, y: C.pos.y, z: C.pos.z }; this.o.loadClip(sk.anim.cast).catch(function () {});
    if (this.o.dom && this.mouseMode()) this.o.dom.style.cursor = "crosshair"; var b = this.btn(sk); if (b) b.el.classList.add("sk-chg"); this.say(sk, "光筆模式", "ok"); this.act.vibrate(16); this.note("PEN on"); this.penUI(); return true;
  };
  P.endPen = function () {
    var X = this.pen, b; if (!X) return; if (X.st) this.penUp(); this.pen = null; this.bridge.laser(null, null); this.cdEnd[X.sk.id] = now() + X.sk.cooldown; b = this.btn(X.sk); if (b) { b.el.classList.remove("sk-chg"); b.el.style.removeProperty("--chg"); } if (this.o.dom) this.o.dom.style.cursor = ""; this.penUI(); this.note("PEN off");
  };
  var SLOPE = ["平橋", "↗ 上梯", "↘ 下梯"];
  P.penUI = function () {
    var self = this, X = this.pen, el = this.penEl, d = w.document; if (!X) { if (el) el.hidden = true; return; }
    if (!el) {
      if (!d.getElementById("mfc-pen-css")) { var st = d.createElement("style"); st.id = "mfc-pen-css"; st.textContent = ".mfc-pen{position:fixed;left:50%;bottom:calc(112px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:31;display:flex;align-items:center;gap:6px;padding:6px 8px 6px 14px;border-radius:999px;background:rgba(58,38,8,.86);color:#fff6da;font:700 13px/1.2 system-ui,'Noto Sans TC',sans-serif;white-space:nowrap;box-shadow:0 0 0 1.5px rgba(255,214,110,.85),0 4px 16px rgba(0,0,0,.3)}.mfc-pen.touch{bottom:calc(12px + env(safe-area-inset-bottom));padding-left:10px;font-size:12px}.mfc-pen.touch button{padding:0 9px}@media(orientation:portrait){.mfc-pen.touch{bottom:auto;top:calc(120px + env(safe-area-inset-top))}}.mfc-pen[hidden]{display:none}.mfc-pen i{width:54px;height:6px;border-radius:3px;background:rgba(255,255,255,.2);overflow:hidden}.mfc-pen i u{display:block;height:100%;background:linear-gradient(90deg,#ffc23a,#fff6cf)}.mfc-pen button{font:inherit;color:inherit;border:0;border-radius:999px;min-height:36px;padding:0 12px;background:rgba(255,255,255,.14);touch-action:manipulation;cursor:pointer}.mfc-pen button.on{background:#ffcf4d;color:#3b2604}"; d.head.appendChild(st); }
      el = this.penEl = d.createElement("div"); el.className = "mfc-pen"; el.hidden = true; el.setAttribute("data-mfc-pass", ""); el.innerHTML = "<span></span><i title='光墨'><u></u></i>" + SLOPE.map(function (n, i) { return '<button type="button" data-m="' + i + '">' + n + "</button>"; }).join("") + '<button type="button" data-m="x" aria-label="結束光筆模式">✖</button>'; d.body.appendChild(el);
      el.addEventListener("pointerdown", function (e) { e.stopPropagation(); }); el.addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b || !self.pen) return; b.blur(); if (b.dataset.m === "x") self.endPen(); else { self.pen.mode = +b.dataset.m; self.penUI(); } });
    }
    var key = Math.ceil(X.left) + "|" + X.mode + "|" + X.ink; if (el.hidden) { el.hidden = false; el.dataset.k = ""; el.classList.toggle("touch", !!(this.o.input && this.o.input.touchUI)); } if (el.dataset.k === key) return; el.dataset.k = key;
    el.firstChild.textContent = "光筆 " + Math.ceil(X.left) + " 秒"; el.querySelector("u").style.width = (X.ink / X.sk.bridge.ink * 100).toFixed(0) + "%"; el.querySelectorAll("button").forEach(function (b) { b.classList.toggle("on", b.dataset.m === String(X.mode)); });
  };
  P.initPen = function () {
    var self = this, pid = null, eat = 0; function pt(e) { var r = self.o.dom.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height }; }
    function free(e) { var J = self.o.input && self.o.input.joystick; if (e.pointerType === "mouse" || !(self.o.input && self.o.input.touchUI)) return true; var lefty = self.o.input.lefty, z = J && J.zone ? J.zone() : { w: w.innerWidth * 0.42, top: 0 }; return e.clientY < z.top || (lefty ? e.clientX < w.innerWidth - z.w : e.clientX > z.w); }      // 搖桿區留給走路
    var ev = {
      pointerdown: function (e) { if (!self.pen || !self.o.dom || e.target !== self.o.dom || pid != null || (e.pointerType === "mouse" && e.button !== 0) || !free(e)) return; e.stopPropagation(); if (e.cancelable) e.preventDefault(); pid = e.pointerId; self.penDown(pt(e)); },
      pointermove: function (e) { if (pid == null || e.pointerId !== pid) return; e.stopPropagation(); if (self.pen && self.pen.st) { var s = self.pen.st, a = e.getCoalescedEvents ? e.getCoalescedEvents() : []; (a.length ? a : [e]).forEach(function (q) { s.m = pt(q); var l = s.q[s.q.length - 1]; if ((!l || Math.hypot(l.x - s.m.x, l.y - s.m.y) > 5) && s.q.length < 400) s.q.push(s.m); }); } },
      pointerup: function (e) { if (pid == null || e.pointerId !== pid || (e.pointerType === "mouse" && e.button !== 0)) return; e.stopPropagation(); pid = null; eat = now() + 0.4; if (self.pen && self.pen.st) { self.pen.st.m = pt(e); self.penStep(true); self.penUp(); } },
      pointercancel: function (e) { if (e.pointerId === pid) { pid = null; if (self.pen && self.pen.st) self.penUp(); } },
      click: function (e) { if (eat > now() && e.target === self.o.dom) { e.stopPropagation(); e.preventDefault(); } eat = 0; },
      wheel: function (e) { if (!self.pen || (e.target !== self.o.dom && !(self.penEl && self.penEl.contains(e.target)))) return; e.stopPropagation(); e.preventDefault(); var t = now(); if (t - (self._pw || 0) < 0.12) return; self._pw = t; self.pen.mode = e.deltaY < 0 ? (self.pen.mode === 2 ? 0 : 1) : self.pen.mode === 1 ? 0 : 2; self.penUI(); }
    }; Object.keys(ev).forEach(function (k) { w.addEventListener(k, ev[k], { capture: true, passive: false }); }); this.penOff = function () { Object.keys(ev).forEach(function (k) { w.removeEventListener(k, ev[k], { capture: true }); }); };
  };
  /** 原本的地面（不含光磚）；沒有地面、雲海、熔岩＝null */
  P.baseG = function (x, z, y) { var g = this.brG ? this.brG(x, z, y) : 0; return g == null || (this.o.voidAt && this.o.voidAt(x, z, g)) ? null : g; };
  /** 游標射線：先碰到的地面或光磚，以及和筆尖同高的水平面 */
  P.penRay = function (m, h, skip) {
    this.ndc.set(m.x / m.w * 2 - 1, -(m.y / m.h) * 2 + 1); this.ray.setFromCamera(this.ndc, this.o.camera); var O = this.ray.ray.origin, D = this.ray.ray.direction, C = this.player.controller, R = (this.pen ? this.pen.sk : this.penSk()).bridge.range, py = O.y, k, x, y, z, g, b, out = { hit: null, plane: null, yaw: Math.atan2(D.x, D.z) };
    for (k = 0.4; k < 70; k += 0.3) { x = O.x + D.x * k; y = O.y + D.y * k; z = O.z + D.z * k; if (Math.hypot(x - C.pos.x, z - C.pos.z) > R + 12) break; g = this.baseG(x, z, py + 0.3); b = this.bridge.heightAt(x, z, py + 0.1, 0, skip); if (b != null && (g == null || b > g)) g = b; else b = null; if (g != null && y <= g && py >= g - 0.35) { out.hit = { x: x, z: z, g: b != null ? b - 0.06 : g, k: k }; break; } py = y; }
    if (h != null && D.y < -0.01) { k = (h - O.y) / D.y; if (k > 0) out.plane = { x: O.x + D.x * k, z: O.z + D.z * k, k: k }; } return out;
  };
  /** 上梯、下梯：游標射線和「從筆尖往前、每公尺升降 m 公尺」的斜面相交，畫出來的樓梯會停在游標的位置 */
  P.penSlope = function (s, m) {
    var O = this.ray.ray.origin, D = this.ray.ray.direction, a = s.yaw, k, i, x, z, den, res = null; for (i = 0; i < 4; i++) { x = Math.sin(a); z = Math.cos(a); den = D.y - m * (D.x * x + D.z * z); if (Math.abs(den) < 1e-4) return res; k = (s.h + m * ((O.x - s.x) * x + (O.z - s.z) * z) - O.y) / den; if (k <= 0 || k > 90) return res; res = { x: O.x + D.x * k, z: O.z + D.z * k }; if (Math.hypot(res.x - s.x, res.z - s.z) < 0.1) return res; a = Math.atan2(res.x - s.x, res.z - s.z); } return res;
  };
  P.penSk = function () { return this.list.filter(function (s) { return s.type === "bridge"; })[0]; };
  P.penDown = function (m) {
    var X = this.pen, C = this.player.controller, B = X.sk.bridge, r = this.penRay(m, null), H = r.hit, s, self = this, an = X.sk.anim; if (X.st) return; if (H && Math.hypot(H.x - C.pos.x, H.z - C.pos.z) > B.range) H = null;
    s = H ? { x: H.x, z: H.z, h: H.g + 0.06 } : { x: C.pos.x + Math.sin(r.yaw) * 0.4, z: C.pos.z + Math.cos(r.yaw) * 0.4, h: C.pos.y + 0.06 };      // 沒有指到地面：從角色腳邊開始
    X.st = { m: m, q: [], x: s.x, z: s.z, h: s.h, h0: s.h, n: 0, yaw: r.yaw }; this.note("PEN down " + s.x.toFixed(1) + "," + s.h.toFixed(1) + "," + s.z.toFixed(1));
    if (this.state === S.IDLE && !/CLIMB|HURT|JUMP/.test(this.player.sm.state)) { this.sk = X.sk; this.state = S.CASTING; this.t = 0; this.chg = 0; this.clipName = null; this.castClip = null; this.lock = null; this.aimPt = null; this.aimTo = null; this.elem = this.elementNow(); if (!moving(this.player)) this.player.sm.locoClip = "idle"; this.anim(an.cast, true, an.speed).then(function (c) { if (self.sk === X.sk && c) self.clipName = c.name; }); X.st.pose = true; }
  };
  P.penUp = function (quiet) { var X = this.pen, s = X && X.st; if (!s) return; X.st = null; this.bridge.laser(null, null); if (s.pose && !quiet && this.sk === X.sk) { this.aimTo = null; this.finish(); } this.note("PEN up n=" + s.n); };
  /** 筆尖依序走過手畫的每一個點（s.q），所以曲線、S 形、繞圈都照畫；轉彎限制最小半徑，線條才圓順。all＝放開時把剩下的一次畫完 */
  P.penStep = function (all) {
    var X = this.pen, s = X.st, B = X.sk.bridge, C = this.player.controller, L = NS.LightBridge.STEP, i, r, t, d, dx, dz, nx, nz, nh, want, g, m, a, df, lm;
    for (i = 0; i < (all ? 120 : 12); i++) {
      m = s.q[0] || s.m; r = this.penRay(m, s.h, s); want = s.h;
      if (X.mode === 0 && r.hit && (r.hit.g > s.h + 0.2 ? !r.plane || r.hit.k <= r.plane.k + 0.5 : Math.abs(r.hit.g - s.h) <= 0.6)) { t = r.hit; want = t.g + 0.06; }      // 平橋：指著較高的平台就往上接
      else if (X.mode) { t = this.penSlope(s, (X.mode === 1 ? 1 : -1) * B.rise / L); if (!t) { if (s.q.length) { s.q.shift(); continue; } break; } }
      else t = r.plane || { x: C.pos.x + Math.sin(r.yaw) * B.range, z: C.pos.z + Math.cos(r.yaw) * B.range };      // 看著天空：往那個方向一直畫
      dx = t.x - C.pos.x; dz = t.z - C.pos.z; d = Math.hypot(dx, dz); if (d > B.range) { t = { x: C.pos.x + dx / d * B.range, z: C.pos.z + dz / d * B.range }; }
      dx = t.x - s.x; dz = t.z - s.z; d = Math.hypot(dx, dz); if (d < (s.q.length > 1 ? 0.32 : L)) { if (s.q.length) { s.q.shift(); continue; } break; }
      a = Math.atan2(dx, dz); if (s.n) { df = NS.math.angleDiff(s.yaw, a); lm = d < 0.9 ? 1.3 : 0.6; if (Math.abs(df) < 2.3) a = s.yaw + Math.max(-lm, Math.min(lm, df)); } dx = Math.sin(a); dz = Math.cos(a); nx = s.x + dx * L; nz = s.z + dz * L;
      nh = s.h + (X.mode === 1 ? B.rise : X.mode === 2 ? -B.rise : Math.max(-B.rise, Math.min(B.rise, want - s.h))); if (nh > s.h0 + B.high) nh = s.h;
      g = this.baseG(nx, nz, s.h + 0.3); if (g != null && g > nh - 0.03) nh = g + 0.06;      // 地面隆起：貼著地面走
      if (nh - s.h > 0.45 || (this.o.solidAt ? this.o.solidAt(nx, nh + 0.5, nz) : this.rayStop({ x: s.x, y: s.h + 0.5, z: s.z }, { x: nx + dx * 0.05, y: nh + 0.5, z: nz + dz * 0.05 }, -0.3))) { if (!s.hit) { s.hit = true; this.say(X.sk, "這裡被擋住了", "no"); } s.q.length = 0; break; }
      s.hit = false; s.last = this.bridge.add({ st: s, x0: s.x, z0: s.z, x1: nx, z1: nz, prev: s.last, n: s.n, x: (s.x + nx) / 2, z: (s.z + nz) / 2, h: nh, h0: s.n ? s.h : nh, yaw: Math.atan2(dx, dz) }, B.life); s.x = nx; s.z = nz; s.h = nh; s.yaw = Math.atan2(dx, dz); s.n++; X.ink--;
      if (X.ink <= 0) { this.say(X.sk, "光墨用完了", "no"); this.endPen(); return; }
    }
  };
  P.updatePen = function (dt) {
    var X = this.pen, C = this.player.controller, st = this.player.sm.state, T = this.THREE, s, b, v, br = this.bridge;
    if (X) {
      X.left -= dt; if (X.left <= 0 || !this.avail(X.sk) || (this.o.enabled && !this.o.enabled())) { this.endPen(); X = null; }
      else {
        if (X.st && st === "HURT") this.penUp(); if (X.st) this.penStep(); if (this.pen && (s = X.st)) {
          v = this.penV || (this.penV = new T.Vector3()); v.set(s.x, s.h + 0.02, s.z); if (this.bridge) br.laser(this.palm(this.penA || (this.penA = new T.Vector3()), X.sk.anim.hand || "RightHand"), v);
          if (s.pose) { this.t += dt; if (!moving(this.player)) { C.yaw = NS.math.dampAngle(C.yaw, Math.atan2(s.x - C.pos.x, s.z - C.pos.z), 10, dt); C.targetYaw = C.faceOverride = C.yaw; } else C.faceOverride = null; var am = this.player.anim, n = this.clipName; if (n && this.t > X.sk.anim.hold) { if (am.cur === n && am.curAction) am.curAction.timeScale = 0.03; if (am.upperOn && am.upperName === n && am.upperAction) am.upperAction.timeScale = 0.03; } }
        }
        if (this.pen) { b = this.btn(X.sk); if (b) b.el.style.setProperty("--chg", X.left / X.sk.bridge.duration); this.penUI(); }
      }
    }
    br.update(dt); if (br.count() || this.brOn) this.bridgeFoot();      // 先更新光磚再檢查腳下：剛消失就接住，不會先被吸到底下的地面
  };
  /** 光磚消失時還站在上面：下面有地面就落下去，沒有地面（或太深）就送回最近站過的地面 */
  P.bridgeFoot = function () {
    var C = this.player.controller, P0 = C.pos, y = P0.y, on = this.bridge.heightAt(P0.x, P0.z, y + 0.45, 0.12), g; if (on != null && y - on < 0.6) { this.brOn = C.grounded && !C.kinematic ? true : this.brOn; return; }
    if (C.kinematic) return; g = this.baseG(P0.x, P0.z, y + 0.1); if (C.grounded && g != null && Math.abs(y - g) < 0.3 && !this.brOn) { this.brSafe = { x: P0.x, y: g, z: P0.z }; return; }
    if (!this.brOn) return; if (g != null && Math.abs(y - g) < 0.3) { this.brOn = false; return; }
    if (g == null || y - g > 6 || (this.o.solidAt && this.o.solidAt(P0.x, g + 0.5, P0.z))) { this.brOn = false; this.bridgeBack(); } else if (C.grounded) { this.brOn = false; C.grounded = false; C.jumpPhase = "air"; C.phaseT = 0; C.vel.y = 0; }
  };
  P.bridgeBack = function () {
    var self = this, pl = this.player, C = pl.controller, A = { x: C.pos.x, y: C.pos.y, z: C.pos.z }, s = this.brSafe || A, t = 0, d = Math.hypot(s.x - A.x, s.y - A.y, s.z - A.z), go = 0.55 + d / 26, up = Math.max(0, s.y - A.y) * 0.3 + 1.2, last = null; if (this.state !== S.IDLE) this.cancel(); if (this.status) this.status.immune = true; this.say(this.penSk(), "光把你送回地面", "ok"); this.note("BRIDGE back");
    pl.sm.go("CLIMB", { quiet: true, segs: [{ clip: "jumpAir", loop: true, fade: 0.12, yaw: Math.atan2(s.x - A.x, s.z - A.z), tick: function (dt, pos) { if (last && Math.hypot(pos.x - last.x, pos.y - last.y, pos.z - last.z) > 1.5) return true; t += dt; var u = Math.min(1, t / go), e = u * u * (3 - 2 * u); pos.x = A.x + (s.x - A.x) * e; pos.z = A.z + (s.z - A.z) * e; pos.y = A.y + (s.y - A.y) * e + Math.sin(Math.PI * u) * up; last = { x: pos.x, y: pos.y, z: pos.z }; return u >= 1; } }], onEnd: function () { if (self.status) self.status.immune = false; } });
  };
  /** 地面高度與碰撞包一層光磚（只包一次） */
  P.wrapGround = function () {
    if (this.brG) return; var self = this, C = this.player.controller, br = this.bridge, g0 = C.groundAt, c0 = C.collider, was = false; this.brG = function (x, z, y) { return g0 ? g0.call(C, x, z, y) : 0; };
    C.groundAt = function (x, z, y) { var g = g0 ? g0.call(C, x, z, y) : 0, b; if (!br.list.length) return g; b = br.heightAt(x, z, Math.min(y == null ? 1e9 : y, C.pos.y) + 0.45, 0.10); return b != null && (g == null || b > g) ? b : g; };      // 比腳高太多的光磚不算（從橋下走過、按跳躍不會誤判成牆）
    C.overObstacle = function (o) { if (!was || o.h != null) return false; var g = self.baseG(o.x, o.z, C.pos.y); return g == null || C.pos.y > g + 3; };      // 走在高處的光橋上：下面的練習靶、樹不會擋路
    C.collider = function (P2, v, r, c) {
      var real = !!c; if (!br.list.length) { was = false; if (c0) c0.call(C, P2, v, r, c); return; }
      function over(x, z) { var h = br.heightAt(x, z, P2.y + 0.45, 0.04); return h != null && P2.y - h < 3; }
      function base(x, z) { var g = self.baseG(x, z, P2.y); return g != null && (C.grounded ? g >= P2.y - 0.5 : P2.y - g < 6) && (!self.o.blinkLand || self.o.blinkLand(x, g, z, r)); }      // 走路：旁邊的地面落差半公尺內才算接得上；跳躍：底下有地面就可以跳下橋
      var q = real && (was || over(P2.x, P2.z)) ? br.nearest(P2.x, P2.z, P2.y) : null;
      if (q && q.d > q.r && !base(P2.x, P2.z) && (C.grounded || !q.end)) {      // 防墜落：碰到橋邊就沿著橋身滑，彎道也會順著轉，速度大致保留
        var k = q.r / q.d, nx = (P2.x - q.x) / q.d, nz = (P2.z - q.z) / q.d, vn = v.x * nx + v.z * nz, v0 = Math.hypot(v.x, v.z), v1; P2.x = q.x + (P2.x - q.x) * k; P2.z = q.z + (P2.z - q.z) * k;
        if (vn > 0) { v.x -= vn * nx; v.z -= vn * nz; v1 = Math.hypot(v.x, v.z); if (v1 > v0 * 0.25) { k = Math.min(v0 / v1, 1.6); v.x *= k; v.z *= k; } } if (self.o.bridgeCollide) self.o.bridgeCollide(P2, v, r); was = true;
      } else if (over(P2.x, P2.z)) { if (self.o.bridgeCollide) self.o.bridgeCollide(P2, v, r); if (real) was = true; }
      else { if (real) was = false; if (c0) c0.call(C, P2, v, r, c); }
    };
  };
  /* ---------- 天穹聖眼（光元素特殊技能 5）----------
   *   升空展翼 → 鏡頭穿過雲層拉到看得到全圖的高度（至少 100 公尺）→ duration 秒內點圖騰 → 光柱傳送；再按一次、✖ 或時間到＝回到原地
   *   鏡頭：頁面照常算跟隨鏡頭，preRender 時再和高空鏡頭混合（K.b：0＝跟隨、1＝高空），所以不用改頁面的鏡頭程式 */
  var SKY = { lift: 0.8, up0: 1.0, up: 1.7, beam: 0.55, dive: 1.5, down: 1.2, h: 2.2, pitch: 1.0 };
  P.totemList = function () { return (this.o.totems && this.o.totems()) || []; };
  P.beginSky = function (sk) {
    var self = this, pl = this.player, C = pl.controller, why = this.reason(sk) || (this.o.blinkBlock && this.o.blinkBlock()) || (this.o.skyBlock && this.o.skyBlock()); if (why) { this.say(sk, String(why).replace("瞬移", "施放"), "no"); return false; }
    var h = SKY.h, i; if (this.o.solidAt) for (i = 1; i <= 7; i++) if (this.o.solidAt(C.pos.x, C.pos.y + 0.8 + i * 0.4, C.pos.z)) { h = Math.max(0.3, i * 0.4 - 0.5); break; }      // 頭上有東西：升低一點
    this.sk = sk; this.state = S.CASTING; this.t = 0; this.chg = 0; this.clipName = null; this.lock = null; this.aimPt = null; this.aimTo = null; this.elem = this.elementNow(); this.bar.style.display = "none"; if (this.status) this.status.immune = true;
    var L = this.totemList(), K = this.sky = { sk: sk, ph: "rise", t: 0, b: 0, w: 0, left: sk.sky.duration, h: h, list: L, at: { x: C.pos.x, y: C.pos.y, z: C.pos.z }, yaw: C.yaw, done: false }, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, ys = 0;
    L.concat([K.at]).forEach(function (t) { x0 = Math.min(x0, t.x); x1 = Math.max(x1, t.x); z0 = Math.min(z0, t.z); z1 = Math.max(z1, t.z); ys += t.y; }); K.map = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, y: ys / (L.length + 1), rx: Math.max(24, (x1 - x0) / 2), rz: Math.max(24, (z1 - z0) / 2) };
    if (w.CustomEvent) w.dispatchEvent(new w.CustomEvent("mfc-teleport")); this.say(sk, sk.label, "ok"); this.act.vibrate([12, 40, 20]); this.note("SKY begin");
    pl.sm.go("CLIMB", { quiet: true, segs: [{ clip: "idle", loop: true, fade: 0.25, tick: function (dt, pos) {
      if (K.done) return true; if (K.last && Math.hypot(pos.x - K.last.x, pos.z - K.last.z) > 1) { K.moved = true; self.stopSky(); return true; }      // 被其他東西傳走：直接結束
      if (K.go) { K.at = K.go; K.go = null; pos.x = K.at.x; pos.z = K.at.z; C.yaw = C.targetYaw = K.yaw; } var y = K.at.y + K.h * es(K.w) + Math.sin(K.t * 1.9) * 0.06 * K.w; pos.x = K.at.x; pos.z = K.at.z; pos.y = K.land ? K.at.y : y; K.last = { x: pos.x, z: pos.z }; return !!K.land;
    } }], onEnd: function () { if (!K.done) self.stopSky(); } }); return true;
  };
  function es(x) { x = c01(x); return x * x * (3 - 2 * x); }
  /** 提早或時間到：回到原地 */
  P.endSky = function () { var K = this.sky; if (!K || (K.ph !== "rise" && K.ph !== "view")) return; K.ph = "down"; K.pt = 0; K.b0 = K.b; this.skyUI(); };
  P.pickTotem = function (t) {
    var K = this.sky; if (!K || K.ph !== "view") return; if (!t.on) { this.say(K.sk, "還沒解鎖：先走到「" + t.name + "」旁邊", "no"); return; }
    K.ph = "beam"; K.pt = 0; K.tg = t; this.act.vibrate([20, 30, 60]); this.skyUI(); this.note("SKY to " + t.id);
  };
  /** 收尾（正常落地或被中斷）：還原霧、鏡頭遠距，開始冷卻 */
  P.stopSky = function () {
    var K = this.sky; if (!K) return; this.sky = null; K.done = true; this.skyFx.clear(); this.skyView(null); if (this.status) this.status.immune = false; this.cdEnd[K.sk.id] = now() + K.sk.cooldown; this.skyUI(); this.note("SKY end"); if (this.sk === K.sk) { this.aimTo = null; this.finish(); }
    var C = this.player.controller; if (!K.land && !K.moved && C.pos.y > K.at.y + 0.1) { C.pos.y = K.at.y; }
  };
  P.updateSky = function (dt) {
    var K = this.sky, F = this.skyFx; if (K) {
      K.t += dt; K.pt = (K.pt || 0) + dt;
      if (K.ph === "rise") { K.w = c01(K.t / SKY.lift); K.b = es((K.t - SKY.up0) / SKY.up); if (K.t >= SKY.up0 + SKY.up) { K.ph = "view"; K.pt = 0; this.skyUI(); if (!K.list.length) this.say(K.sk, "這張地圖還沒有圖騰，只能俯瞰", "ok"); } }
      else if (K.ph === "view") { K.b = 1; K.left -= dt; if (K.left <= 0) this.endSky(); }
      else if (K.ph === "beam") { K.b = 1; if (K.pt >= SKY.beam) { var t = K.tg; K.go = { x: t.ax, y: t.ay != null ? t.ay : t.y, z: t.az }; K.yaw = t.yaw || 0; K.ph = "dive"; K.pt = 0; if (this.o.faceCam) this.o.faceCam(K.yaw + Math.PI); } }
      else if (K.ph === "dive") { K.b = 1 - es((K.pt - 0.1) / SKY.dive); K.w = 1 - c01((K.pt - SKY.dive + 0.1) / 0.5); if (K.pt >= SKY.dive + 0.45) { K.land = true; this.say(K.sk, "抵達：" + K.tg.name, "ok"); this.act.vibrate(25); this.stopSky2(); } }
      else if (K.ph === "down") { K.b = K.b0 * (1 - es(K.pt / SKY.down)); K.w = Math.min(K.w, 1 - c01((K.pt - SKY.down + 0.25) / 0.45)); if (K.pt >= SKY.down + 0.25) { K.land = true; this.stopSky2(); } }
      if (this.sky) { F.wing(K.w * (K.ph === "rise" ? c01((K.t - 0.2) / 0.7) : 1)); this.skyUI(); }
    } F.update(dt);
  };
  /** 落地：先讓狀態機把角色放回地面，再收尾 */
  P.stopSky2 = function () { var K = this.sky, C = this.player.controller; C.pos.x = K.at.x; C.pos.z = K.at.z; C.pos.y = K.at.y; K.last = { x: C.pos.x, z: C.pos.z }; this.stopSky(); };
  /** 高空鏡頭：從南往北看，依畫面比例拉到看得到全部圖騰，高度至少 100 公尺 */
  P.skyPose = function (cam) {
    var K = this.sky, m = K.map, f0 = this._sv0 ? this._sv0.fov : cam.fov, tv = Math.tan(f0 * Math.PI / 360), need = Math.max((m.rz * Math.sin(SKY.pitch) + 12) / 0.68, (m.rx + 9) / cam.aspect / 0.80), D = Math.max(need / tv, 100 / Math.sin(SKY.pitch)) + m.rz * Math.cos(SKY.pitch); K.D = D; K.fov = Math.min(f0, Math.atan(need / (D - m.rz * Math.cos(SKY.pitch))) * 360 / Math.PI);      // 小地圖：高度仍是 100 公尺，改用望遠把地圖放大
    K.dz = need * 0.07; return { x: m.x, y: m.y + Math.sin(SKY.pitch) * D, z: m.z + K.dz + Math.cos(SKY.pitch) * D };      // 往南移一點：下方留給技能列
  };
  P.skyCam = function (cam) {
    var K = this.sky, F = this.skyFx, T = this.THREE; if (!K) return; if (!K.q) { K.q = new T.Quaternion(); K.p = new T.Vector3(); K.m = new T.Matrix4(); K.c = new T.Vector3(); K.u = new T.Vector3(0, 1, 0); }
    var P0 = this.skyPose(cam), i, t, k, D = K.D, st; K.p.set(P0.x, P0.y, P0.z); K.c.set(K.map.x, K.map.y, K.map.z + K.dz); K.m.lookAt(K.p, K.c, K.u); K.q.setFromRotationMatrix(K.m); cam.position.lerp(K.p, K.b * K.b * (K.b < 1 ? 0.35 + 0.65 * K.b : 1)); cam.quaternion.slerp(K.q, Math.min(1, K.b * 1.25)); this.skyView(cam, K.b, D); cam.updateMatrixWorld();
    F.cloud(cam, c01((K.b - 0.22) / 0.78)); for (i = 0; i < K.list.length && i < NS.LightSky.MAX - 1; i++) { t = K.list[i]; st = K.ph === "rise" ? es((K.b - 0.55 - i * 0.025) / 0.35) : K.ph === "dive" || K.ph === "down" ? es((K.b - 0.35) / 0.4) : 1; F.pillar(i, t, D * (t.on ? 0.018 : 0.008), D * (t.on ? 0.5 : 0.18), st, t.on); } F.hide(K.list.length);
    k = NS.LightSky.MAX - 1; if (K.ph === "beam") F.pillar(k, K.at, D * 0.03 * (0.3 + 0.7 * es(K.pt / 0.3)), D * 1.2, 1, true); else if (K.ph === "dive") F.pillar(k, K.at, 0.95 * Math.max(1, D * 0.013 * K.b) * (1 - es((K.pt - SKY.dive) / 0.45)), 60 + D * K.b, 1, true);
    if (K.ph === "view") this.skyLabels(cam);
  };
  /** 高空時把霧和遠距拉開；cam＝null 還原 */
  P.skyView = function (cam, b, D) {
    var f = this.o.scene.fog, V = this._sv0; if (!cam) { if (V) { if (V.f) { if (V.f.density != null) V.f.density = V.d; else { V.f.near = V.n; V.f.far = V.r; } } V.c.far = V.cf; V.c.fov = V.fov; V.c.updateProjectionMatrix(); } this._sv0 = null; return; }
    if (!V) V = this._sv0 = { f: f, d: f && f.density, n: f && f.near, r: f && f.far, c: cam, cf: cam.far, fov: cam.fov }; if (f && f === V.f) { if (f.density != null) f.density = V.d * (1 - b) + Math.min(V.d, 0.32 / D) * b; else { f.near = V.n + (D * 1.2 - V.n) * b; f.far = V.r + (D * 3 - V.r) * b; } } var fr = Math.max(V.cf, D * 2.6); var fv = V.fov + (this.sky.fov - V.fov) * b * b; if (Math.abs(cam.far - fr) > 1 || Math.abs(cam.fov - fv) > 0.02) { cam.far = fr; cam.fov = fv; cam.updateProjectionMatrix(); }
  };
  P.skyUI = function () {
    var self = this, K = this.sky, el = this.skyEl, d = w.document, on = !!K && K.ph === "view"; d.documentElement.classList.toggle("mfc-skyon", on); if (!on) { if (el) el.hidden = true; return; }
    if (!el) {
      if (!d.getElementById("mfc-sky-css")) { var st = d.createElement("style"); st.id = "mfc-sky-css"; st.textContent = "html.mfc-skyon .mfs-root[data-layout=desktop]{visibility:hidden}.mfc-sky{position:fixed;inset:0;z-index:33;pointer-events:none;font:700 13px/1.2 system-ui,'Noto Sans TC',sans-serif}.mfc-sky[hidden]{display:none}.mfc-sky button{pointer-events:auto;font:inherit;cursor:pointer;touch-action:manipulation}.mfc-sky .tt{position:absolute;left:0;top:0;min-height:36px;padding:0 12px;border-radius:999px;border:1.5px solid rgba(255,220,120,.95);background:rgba(66,42,6,.86);color:#fff4cf;white-space:nowrap;box-shadow:0 2px 12px rgba(0,0,0,.35)}.mfc-sky .tt:hover,.mfc-sky .tt:focus-visible{background:#ffcf4d;color:#3b2604;outline:0}.mfc-sky .tt.no{border-color:rgba(190,200,215,.6);background:rgba(38,46,60,.82);color:#c9d2e0;font-weight:600}.mfc-sky .me{position:absolute;left:0;top:0;padding:4px 9px;border-radius:999px;background:#fff;color:#3b2604;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,.35)}.mfc-sky .bar{position:absolute;left:50%;bottom:calc(18px + env(safe-area-inset-bottom));transform:translateX(-50%);display:flex;align-items:center;gap:8px;padding:5px 6px 5px 14px;border-radius:999px;background:rgba(58,38,8,.9);color:#fff6da;white-space:nowrap;box-shadow:0 0 0 1.5px rgba(255,214,110,.85)}.mfc-sky.touch .bar{bottom:calc(12px + env(safe-area-inset-bottom));font-size:12px}.mfc-sky.touch .tt{font-size:12px;padding:0 9px}.mfc-sky .bar button{min-width:36px;height:36px;border:0;border-radius:50%;background:rgba(255,255,255,.16);color:inherit}"; d.head.appendChild(st); }
      el = this.skyEl = d.createElement("div"); el.className = "mfc-sky"; el.setAttribute("data-mfc-pass", ""); el.hidden = true; d.body.appendChild(el); el.addEventListener("click", function (e) { var b = e.target.closest("button"), K = self.sky; if (!b || !K) return; b.blur(); if (b.dataset.x) self.endSky(); else self.pickTotem(K.list[+b.dataset.i]); });
    }
    if (el.hidden) { el.innerHTML = '<div class="bar"><span></span><button type="button" data-x="1" aria-label="結束俯瞰">✖</button></div><div class="me">你在這裡</div>' + K.list.map(function (t, i) { return '<button type="button" class="tt' + (t.on ? "" : " no") + '" data-i="' + i + '"></button>'; }).join(""); el.querySelectorAll(".tt").forEach(function (b, i) { b.textContent = (K.list[i].on ? "✦ " : "🔒 ") + K.list[i].name; }); K.lab = null; el.hidden = false; el.classList.toggle("touch", !!(this.o.input && this.o.input.touchUI)); }
    var n = Math.ceil(K.left); if (el.dataset.n !== String(n)) { el.dataset.n = n; el.querySelector(".bar span").textContent = "天穹聖眼 " + n + " 秒" + (K.list.some(function (t) { return t.on; }) ? "・點選圖騰傳送" : ""); }
  };
  /** 標籤貼在圖騰上；重疊時找最近的空位 */
  var LAB = []; [0, -1, 1, -2, 2].forEach(function (y) { [0, -0.55, 0.55, -1.05, 1.05].forEach(function (x) { LAB.push([x, y]); }); });
  P.skyLabels = function (cam) {
    var K = this.sky, el = this.skyEl, dom = this.o.dom, v = this.tmp2, r, used = []; if (!el || el.hidden || !dom) return; r = dom.getBoundingClientRect(); if (!K.lab) K.lab = [].map.call(el.querySelectorAll(".tt"), function (b) { return { b: b, w: b.offsetWidth, h: b.offsetHeight }; });
    function at(p) { v.set(p.x, p.y, p.z).project(cam); return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height }; } var me = at(K.at), m = el.querySelector(".me"); m.style.transform = "translate(" + me.x.toFixed(0) + "px," + (me.y + 6).toFixed(0) + "px) translate(-50%,0)"; used.push({ x: me.x, y: me.y + 18, w: 76, h: 26 }); if (!K.bar) { var br = el.querySelector(".bar").getBoundingClientRect(); K.bar = { x: br.x + br.width / 2, y: br.y + br.height / 2, w: br.width, h: br.height }; } used.push(K.bar);
    K.scr = K.list.map(at); K.lab.map(function (q, i) { return { q: q, p: K.scr[i] }; }).sort(function (a, b) { return a.p.y - b.p.y; }).forEach(function (o) {
      var best = null, bc = 1e9; LAB.forEach(function (c) { var x = Math.max(r.left + o.q.w / 2 + 6, Math.min(r.right - o.q.w / 2 - 6, o.p.x + c[0] * o.q.w)), y = Math.max(r.top + 58 + o.q.h / 2, o.p.y - o.q.h * 0.5 - 6 + c[1] * (o.q.h + 3)), k = Math.hypot(x - o.p.x, (y - o.p.y) * 1.2); if (k < bc && !used.some(function (u) { return Math.abs(u.x - x) < (u.w + o.q.w) / 2 + 3 && Math.abs(u.y - y) < (u.h + o.q.h) / 2 + 2; })) { bc = k; best = [x, y]; } });
      best = best || [o.p.x, o.p.y]; used.push({ x: best[0], y: best[1], w: o.q.w, h: o.q.h }); o.q.b.style.transform = "translate(" + best[0].toFixed(0) + "px," + best[1].toFixed(0) + "px) translate(-50%,-50%)"; });
  };
  /** 俯瞰中，畫面上的點擊只用來選圖騰（不轉鏡頭、不走路） */
  P.initSky = function () {
    var self = this, ev = { pointerdown: function (e) { var K = self.sky; if (!K || e.target !== self.o.dom) return; e.stopPropagation(); if (e.cancelable) e.preventDefault(); if (K.ph !== "view" || !K.scr || (e.pointerType === "mouse" && e.button !== 0)) return; var bd = 46, bi = -1; K.scr.forEach(function (p, i) { var d = Math.hypot(p.x - e.clientX, Math.max(0, Math.abs(p.y - 40 - e.clientY) - 40)); if (d < bd) { bd = d; bi = i; } }); if (bi >= 0) self.pickTotem(K.list[bi]); },
      wheel: function (e) { if (self.sky && e.target === self.o.dom) { e.stopPropagation(); e.preventDefault(); } }, keydown: function (e) { if (self.sky && e.code === "Escape") { e.stopPropagation(); self.endSky(); } } };
    Object.keys(ev).forEach(function (k) { w.addEventListener(k, ev[k], { capture: true, passive: false }); }); this.skyOff = function () { Object.keys(ev).forEach(function (k) { w.removeEventListener(k, ev[k], { capture: true }); }); };
  };
  /* ---------- 氣流鎖鏈（風元素特殊技能 2）---------- */
  /** 可以連線的對象：隊友（o.linkables()，多人連線後由頁面提供真正的隊友）＋沒有被舉起的可移動機關 */
  P.linkList = function () { return (this.o.linkables ? this.o.linkables() : []).concat((this.o.liftObjects || []).filter(function (b) { return !b.held && !b.flying && !b.onState; })); };
  P.castChain = function () {
    var self = this, sk = this.sk, B = sk.chain, C = this.player.controller, L = this.linkList(), t = this.lock || this.findTarget(), spd = sk.anim.speed || 1, bd = 1e9;
    if (!t) L.forEach(function (q) { var d = Math.hypot(q.x - C.pos.x, q.z - C.pos.z); if (d < sk.aimAssist.range && d < bd) { bd = d; t = q; } });      // 正前方沒有：選範圍內最近的
    if (!t && !L.length) {                                      // 這張地圖還沒有隊友與可移動機關（3D 學院）：連到地上的風之錨點，可以把自己拉過去
      var yaw = this.aimTo != null ? this.aimTo : C.yaw, d0 = this.aimPt ? Math.min(sk.aimAssist.range, Math.hypot(this.aimPt.x - C.pos.x, this.aimPt.z - C.pos.z)) : 8, c = this.beaconSpot({ x: C.pos.x + Math.sin(yaw) * d0, z: C.pos.z + Math.cos(yaw) * d0 }); t = { ghost: true, name: "風之錨點", x: c.x, y: c.y, z: c.z, h: 1.2, r: 0.2 };
    }
    if (this.o.dom) this.o.dom.style.cursor = "";
    if (!t) { this.say(sk, sk.aimAssist.range + " 公尺內沒有隊友或可移動機關", "no"); this.state = S.IDLE; this.sk = null; this.aimTo = null; this.mark.visible = false; this.note("CHAIN none"); return; }      // 不進冷卻
    this.chTg = t; this.lock = null; this.aimPt = null; this.dragYaw = null; this.aimTo = Math.atan2(t.x - C.pos.x, t.z - C.pos.z);
    this.state = S.CASTING; this.t = 0; this.deployed = false; this.castDur = (sk.anim.dur || 1.6) / spd; this.impactAt = this.castDur * sk.anim.releaseAt;
    this.anim(sk.anim.cast, true, spd).then(function (q) { if (self.sk === sk && q && self.state !== S.IDLE) self.clipName = q.name; });
    this.cdEnd[sk.id] = now() + sk.cooldown; this.say(sk, "連線：" + (t.name || "可移動機關"), "ok"); this.note("CASTING chain"); if (this.wdfx) this.wdfx.cast(this.impactAt);
  };
  P.updateChainCast = function (dt) {
    var st = this.player.sm.state; this.t += dt;
    if (this.state === S.CHARGING) { if (st === "JUMP" || st === "CLIMB" || st === "HURT") return this.cancel("連線被中斷"); if (!this.lock || this.lock.down) this.retarget(); return; }
    if (this.state === S.CASTING && !this.deployed && this.t >= this.impactAt) { this.deployed = true; this.state = S.RECOVERY; this.startChain(this.sk, this.chTg); }
    else if (this.state === S.RECOVERY && (this.t >= this.recoverEnd() || (this.clipName && !this.playing()))) this.finish();
  };
  P.startChain = function (sk, t) {
    var self = this, C = this.player.controller, B = sk.chain; this.endChain(); this.ch = { sk: sk, tg: t, left: B.duration, v: 0, up: 0 }; this.syncBuff(); if (t.link) t.link(B.speed);
    this.chain.link(function (v) { return v.set(C.pos.x, C.pos.y + 0.55, C.pos.z); }, function (v) { return v.set(t.x, self.targetY(t) + (t.ghost ? 0.5 : (t.h || 1) * 0.55) + (self.ch ? self.ch.up : 0), t.z); }, t.r); this.note("CHAIN on " + (t.id || t.name)); if (this.wdfx) this.wdfx.gust({ x: t.x, y: this.targetY(t), z: t.z }, 1.2, 0.5);
  };
  P.endChain = function (msg) {
    var H = this.ch; if (!H) return; this.ch = null; this.chHold = null; this.syncBuff();
    if (H.tg.unlink) H.tg.unlink(); if (H.tg.kind && this.lift) this.lift.settle(H.tg); this.chain.unlink(); if (msg) this.say(H.sk, msg, "no"); this.note("CHAIN off");
  };
  P.chainDown = function () { this.chHold = { t: 0, on: false }; return true; };
  P.chainUp = function () { var h = this.chHold; this.chHold = null; if (h && this.ch && (!h.on || this.ch.tg.ghost)) this.chainFly(); };
  P.updateChain = function (dt) {
    var H = this.ch, C = this.player.controller; this.chain.update(dt); if (this.cf && this.player.sm.state !== "CLIMB") { this.cf.done = true; this.cf = null; } if (!H) return; var t = H.tg, B = H.sk.chain, dx = C.pos.x - t.x, dz = C.pos.z - t.z, d = Math.hypot(dx, dz), h = this.chHold, on = false, gap = (t.r || 0.4) + B.gap;
    H.left -= dt; if (H.left <= 0) return this.endChain(); if (t.down || t.gone || t.held || t.flying) return this.endChain("對方離開，鎖鏈斷開"); if (d > B.snap) return this.endChain("距離太遠，鎖鏈斷開");
    if (h) { h.t += dt; if (h.t > B.hold) h.on = true; }
    if (h && h.on && !t.ghost && d > gap + 0.05) { H.v = Math.min(B.pull, H.v + B.pull * dt * 3.5); var s = Math.min(H.v * dt, d - gap), x = t.x + dx / d * s, z = t.z + dz / d * s; on = this.chainMove(t, x, z) || this.chainMove(t, x, t.z) || this.chainMove(t, t.x, z); if (!on) H.v = 0; } else H.v = 0;
    if (t.kind && t.mesh) { H.up += ((on ? 0.14 : 0) - H.up) * Math.min(1, dt * 8); t.mesh.position.y = (t.y || 0) + H.up; if (on && this.vfx && Math.random() < dt * 22) this.vfx.burst({ pos: new this.THREE.Vector3(t.x, (t.y || 0) + 0.08, t.z), count: 1, speed: [0.4, 1.2], life: [0.3, 0.6], size: [0.10, 0.02], color: [0xf2fff9, 0x7fe8cc], up: 0.3, drag: 2 }); }
    if (this.wdfx && (on || (this.cf && !t.kind && !t.ghost))) this.wdfx.wake(t.id || "tg", t.kind ? t : { x: t.x, y: t.y || 0, z: t.z }, 0.9, true);
    this.chain.pull = on || this.cf ? 1 : 0; var touch = !this.mouseMode() && this.o.input && this.o.input.touchUI, k = touch ? "再點 5" : "再按 " + keyLab(H.sk.key);
    this.chain.text("🔗 " + (t.name || "可移動機關"), H.left / B.duration, k + (t.ghost ? "：飛過去" : t.kind ? "：飛過去｜按住：拉過來" : "：互相靠近｜按住：拉過來"));
  };
  /** 把對方移到 (x, z)；牆、高低差、其他障礙物擋住時回傳 false */
  P.chainMove = function (t, x, z) {
    if (Math.hypot(x - t.x, z - t.z) < 1e-5) return false; var C = this.player.controller, y0 = this.targetY(t), g = C.groundAt ? C.groundAt(x, z, y0 + 0.6) : 0, r = t.r || 0.3, i, o, own = t.obstacle;
    if (g == null || Math.abs(g - y0) > 0.4) return false;
    for (i = 0; i < C.obstacles.length; i++) { o = C.obstacles[i]; if (o === own || (o.h != null && y0 > o.h - 0.05)) continue; var a = Math.hypot(x - o.x, z - o.z), m = r + o.r - 0.04; if (a < m && a < Math.hypot(t.x - o.x, t.z - o.z)) return false; }
    if (t.moveTo) t.moveTo(x, z, g); else { t.x = x; t.z = z; if (this.lift) this.lift.settle(t); } return true;
  };
  /** 自己沿著鎖鏈飛過去（隊友：雙方各走一半）；途中遇到牆會停下，可以飛越溝谷 */
  P.chainFly = function () {
    var self = this, H = this.ch, t = H.tg, sk = H.sk, B = sk.chain, pl = this.player, C = pl.controller, st = pl.sm.state, dx = t.x - C.pos.x, dz = t.z - C.pos.z, d = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz), run = d - (t.r || 0.4) - B.gap, both = !t.kind && !t.ghost, why = null;
    if (this.cf) return; if (this.state !== S.IDLE) why = "上一招還沒結束"; else if (st === "CLIMB") why = "攀爬中不能拉近"; else if (st === "HURT") why = "受擊中不能拉近"; else if (pl.interaction && (pl.interaction.held || pl.interaction.pending)) why = "先放下手上的物品"; else if (run < 0.4) why = "已經在旁邊了"; else if (this.o.blinkBlock && (why = this.o.blinkBlock())) why = why.replace("瞬移", "拉近");
    if (why) { this.say(sk, why, "no"); return; }
    if (both) run /= 2; var p = this.dashPath(yaw, { dist: run, up: 0.45, airUp: 0.6, drop: 1.5 }); if (p.d < 0.3) { this.say(sk, "前面被擋住了", "no"); return; }
    var A = { x: C.pos.x, z: C.pos.z }, sn = Math.sin(yaw), cs = Math.cos(yaw), go = 0.12 + p.d / B.fly, F = this.cf = { t: 0 }, n = p.h.length, up = Math.min(0.5, p.d * 0.07), T0 = { x: t.x, z: t.z };
    pl.sm.go("CLIMB", { quiet: true, segs: [{ clip: "jumpAir", loop: true, fade: 0.08, yaw: yaw, tick: function (dt, pos) {
      if (F.done || (F.last && Math.hypot(pos.x - F.last.x, pos.z - F.last.z) > 1)) { F.moved = true; return true; }
      F.t += dt; var u = Math.min(1, F.t / go), e = u * u * (3 - 2 * u), k = e * (n - 1), j = Math.min(n - 2, Math.floor(k)); pos.x = A.x + sn * p.d * e; pos.z = A.z + cs * p.d * e; pos.y = p.h[j] + (p.h[j + 1] - p.h[j]) * (k - j) + Math.sin(Math.PI * u) * up; F.last = { x: pos.x, z: pos.z }; if (self.wdfx) { self.wdfx.wake("me", pos, 1, true); self.wdfx.ghost(); self.wdfx.rush(0.55 * Math.sin(Math.PI * Math.min(1, u * 1.15 + 0.05))); self.wdfx.blow(0.3); }
      if (both && self.ch) self.chainMove(t, T0.x - sn * run * e, T0.z - cs * run * e); return u >= 1;
    } }], onEnd: function () { self.cf = null; if (!p.land && !F.moved) { C.grounded = false; C.jumpPhase = "air"; C.phaseT = 0; C.vel.x = sn * 3; C.vel.z = cs * 3; C.vel.y = 0; } } });
    if (this.wdfx) { this.wdfx.gust(C.pos, 1.3, 0.4); this.wdfx.sound("lift", null, 0.7); } this.act.vibrate(12); this.note("CHAIN fly " + p.d.toFixed(1));
  };
  /* ---------- 風脈傳送（風元素特殊技能 3）---------- */
  /** 遠處的地面：回傳高度；和自己差超過 rise 公尺、沒有地面、不能站的地方回傳 null */
  P.farGround = function (x, z, y) { var C = this.player.controller, B = this.sk.tunnel || this.sk.astral, g = C.groundAt ? C.groundAt(x, z, y == null ? C.pos.y + B.rise : y) : 0; return g == null || Math.abs(g - C.pos.y) > B.rise || Math.hypot(x, z) > (this.o.bounds || 1e6) || (this.o.voidAt && this.o.voidAt(x, z, g)) ? null : g; };
  P.farStand = function (x, z, g, pad) { var C = this.player.controller, r = C.p.radius, i, o; if (this.o.blinkLand && !this.o.blinkLand(x, g, z, r)) return false; for (i = 0; i < C.obstacles.length; i++) { o = C.obstacles[i]; if ((o.h == null || g < (o.y || 0) + o.h - 0.05) && Math.hypot(x - o.x, z - o.z) < r + o.r + (pad == null ? 0.5 : pad)) return false; }
    for (i = 0; i < 4; i++) { o = this.farGround(x + [0.9, -0.9, 0, 0][i], z + [0, 0, 0.9, -0.9][i], g + 1); if (o == null || Math.abs(o - g) > 0.8) return false; } return true; };      // 四周也要有地面：不停在平台邊緣
  /** 瞄準點：電腦＝游標下的地面（可以指到其他浮島）；手機＝拖曳方向與遠近；直接點一下＝鏡頭前方對岸的平台，沒有對岸就是前方 16 公尺 */
  P.tunnelAim = function () {
    var C = this.player.controller, P0 = C.pos, A = this.sk.area, B = this.sk.tunnel, out = this.aoeC, i, k, g, d, x, z;
    if (this.mouseMode()) {
      var m = this.mouse; this.ndc.set(m.x / m.w * 2 - 1, -(m.y / m.h) * 2 + 1); this.ray.setFromCamera(this.ndc, this.o.camera); var O = this.ray.ray.origin, D = this.ray.ray.direction, py = O.y, near = null, nd = 2.5;
      for (k = 0.5; k < 90; k += 0.35) { x = O.x + D.x * k; z = O.z + D.z * k; var y = O.y + D.y * k; g = this.farGround(x, z, py + 0.3); if (g != null && y <= g && py >= g - 0.4) { d = Math.hypot(x - P0.x, z - P0.z); if (d <= A.range) return this.farStand(x, z, g) ? this.tnFix(out.set(x, g, z)) : this.tunnelBack(Math.atan2(x - P0.x, z - P0.z), d); break; }
        if (g != null && y - g < nd && y > g) { d = Math.hypot(x - P0.x, z - P0.z); if (d >= B.min && d <= A.range && this.farStand(x, z, g)) { nd = y - g; near = [x, g, z]; } } py = y; if (Math.hypot(x - P0.x, z - P0.z) > A.range + 25) break; }
      if (k < 90 && g != null) { d = Math.hypot(x - P0.x, z - P0.z); return this.tunnelBack(Math.atan2(x - P0.x, z - P0.z), Math.min(A.range, d)); }      // 太遠：拉回最遠距離以內
      if (near) return this.tnFix(out.set(near[0], near[1], near[2]));             // 低角度掃過平台上方：取最貼近游標的位置
      return this.tunnelBack(Math.atan2(D.x, D.z), A.range);                       // 指著天空：朝那個方向最遠的平台
    }
    if (this.aoeDrag) return this.tunnelBack(this.aoeDrag.yaw, this.aoeDrag.dist);
    var cy = this.o.camYaw ? this.fwdYaw() : C.yaw + Math.PI, yaw = Math.atan2(-Math.sin(cy), -Math.cos(cy)), gap = false, last = P0.y;
    for (d = 2; d <= A.range; d += 0.5) { x = P0.x + Math.sin(yaw) * d; z = P0.z + Math.cos(yaw) * d; g = this.farGround(x, z); if (g == null || Math.abs(g - last) > 2) gap = true; if (g != null) { last = g; if (gap && d >= B.min && this.farGround(x + Math.sin(yaw) * 1.8, z + Math.cos(yaw) * 1.8) != null) return this.tunnelBack(yaw, d + 1.8); } }
    return this.tunnelBack(yaw, A.dist);
  };
  /** 從最遠處往回找第一個站得住的地方 */
  P.tunnelBack = function (yaw, dist) { var P0 = this.player.controller.pos, d, x, z, g; for (d = dist; d > 1; d -= 0.4) { x = P0.x + Math.sin(yaw) * d; z = P0.z + Math.cos(yaw) * d; g = this.farGround(x, z); if (g != null && this.farStand(x, z, g)) return this.tnFix(this.aoeC.set(x, g, z)); } return this.tnFix(this.aoeC.copy(P0)); };
  /** 起點、拱高與能不能架設；順便更新瞄準弧線 */
  P.tnFix = function (c) {
    var C = this.player.controller, P0 = C.pos, B = this.sk.tunnel, W = NS.WindTunnel, dx = c.x - P0.x, dz = c.z - P0.z, d = Math.hypot(dx, dz), q = null, why = null, g, i, h, ok, p = {};
    if (d < B.min) why = "目標太近，至少要 " + B.min + " 公尺"; else if (!this.farStand(c.x, c.z, c.y)) why = "那裡站不住，換個位置";
    else {
      q = { a: { x: P0.x + dx / d, y: P0.y, z: P0.z + dz / d }, b: { x: c.x, y: c.y, z: c.z } }; g = this.farGround(q.a.x, q.a.z, P0.y + 0.6); if (g == null || Math.abs(g - P0.y) > 0.5) q.a = { x: P0.x, y: P0.y, z: P0.z }; else q.a.y = g;
      for (h = 1.6 + d * 0.14, ok = false; h < 22 && !ok; h += 2.5) { q.h = h; ok = true; for (i = 2; i <= 22 && ok; i++) { W.at(q, i / 24, p); g = C.groundAt ? C.groundAt(p.x, p.z, p.y + 3) : 0; if ((g != null && g > p.y - 0.35) || (this.o.solidAt && this.o.solidAt(p.x, p.y, p.z))) ok = false; } }
      if (!ok) { why = "中間被擋住了"; q = null; }
    }
    this.tnQ = why ? null : q; this.tnWhy = why; if (this.state === S.CHARGING) this.tunnel.preview(q && q.a, q && q.b, q && q.h); return c;
  };
  P.castTunnel = function () {
    var sk = this.sk, self = this, C = this.player.controller, spd = sk.anim.speed || 1, c = this.tunnelAim(); this.tunnel.preview(null); this.area.visible = false; this.mark.visible = false; if (this.o.dom) this.o.dom.style.cursor = "";
    if (!this.tnQ) { this.say(sk, this.tnWhy, "no"); this.state = S.IDLE; this.sk = null; this.aimTo = this.aimPt = this.aoeDrag = this.lock = null; this.note("TUNNEL none"); return; }      // 不進冷卻
    this.aimTo = Math.atan2(c.x - C.pos.x, c.z - C.pos.z); this.castDur = (sk.anim.dur || 1.6) / spd; this.impactAt = this.castDur * sk.anim.releaseAt; this.state = S.CASTING; this.t = 0; this.lock = this.aimPt = this.aoeDrag = null;
    this.anim(sk.anim.cast, true, spd).then(function (q) { if (self.sk === sk && q && self.state !== S.IDLE) self.clipName = q.name; });
    this.loadRide(); this.cdEnd[sk.id] = now() + sk.cooldown; this.say(sk, sk.label, "ok"); this.note("CASTING tunnel"); if (this.wdfx) this.wdfx.cast(this.impactAt);
  };
  P.shootTunnel = function () { var self = this, sk = this.sk, q = this.tnQ; q.owner = "me"; q.name = ""; q.left = sk.tunnel.duration; this.tnCfg = sk; this.tunnel.shoot(q, function (r) { if (self.wdfx) { self.wdfx.gust(r.b, 1.8, 0.7); self.wdfx.gust(r.a, 1.8, 0.8); } var m = self.mouth(); if (m && m.d < 0.95) self.tnOut = true; self.note("TUNNEL " + r.len.toFixed(0) + "m"); if (self.o.onTunnel) self.o.onTunnel(r); }); };
  /** 最近的洞口：{ q 通道, rev 是否從終點那邊進去, d 距離 } */
  P.mouth = function () { var P0 = this.player.controller.pos, best = null; NS.WindTunnel.live.forEach(function (q) { [q.a, q.b].forEach(function (p, i) { var d = Math.hypot(p.x - P0.x, p.z - P0.z) + Math.max(0, Math.abs(p.y - P0.y) - 1); if (!best || d < best.d) best = { q: q, rev: !!i, d: d }; }); }); return best; };
  P.canRide = function () { var st = this.player.sm.state, it = this.player.interaction; return !this.rd && !this.cf && this.state === S.IDLE && (st === "IDLE" || st === "WALK" || st === "RUN" || st === "JUMP") && !(it && (it.held || it.pending)) && !(this.o.blinkBlock && this.o.blinkBlock()); };
  P.rideNear = function (r) { var m = this.tunnel && NS.WindTunnel.live.length ? this.mouth() : null; if (m && (this.rd || (m.d <= r && now() < (this.tnLock || 0)))) return true; if (!m || m.d > r || !this.canRide()) return false; this.ride(m.q, m.rev); return true; };
  P.updateRide = function (dt) {
    this.tunnel.update(dt); if (this.rd && this.player.sm.state !== "CLIMB") { this.rd.done = true; this.rd = null; if (this.status) this.status.immune = false; }
    if (NS.WindTunnel.live.length) this.loadRide(); var m = NS.WindTunnel.live.length ? this.mouth() : null, tag = this.tnTag; if (!this.rd && (!m || m.d > 1.7)) this.tnOut = false;      // 飛行途中不解除：抵達後要先離開洞口，再走回去才會乘風
   
    if (m && m.d < 0.85 && !this.tnOut && this.canRide()) this.ride(m.q, m.rev);
    var sk = this.tnCfg || this.list.filter(function (s) { return s.type === "tunnel"; })[0], show = m && !this.rd && m.d < 12;
    if (show && !tag) { tag = this.tnTag = w.document.createElement("div"); tag.className = "mfc-chain tn"; tag.innerHTML = "<b></b><i><u></u></i><span></span>"; NS.WindChain.pill(tag); }
    if (tag) { tag.hidden = !show; if (show) { var c = tag.children, mine = this.avail(sk), touch = !this.mouseMode() && this.o.input && this.o.input.touchUI, tx = mine && m.d < 4 ? "走進洞口或" + (touch ? "點 6" : "按 " + keyLab(sk.key)) + "：乘風" : "走進洞口：乘風", nm = "🍃 " + (m.q.name ? m.q.name + "的" : "") + "風脈"; if (c[0].textContent !== nm) c[0].textContent = nm; if (c[2].textContent !== tx) c[2].textContent = tx; c[1].firstChild.style.width = Math.min(100, m.q.left / sk.tunnel.duration * 100).toFixed(1) + "%"; } }
  };
  /** 乘風姿勢：動作庫「游泳」放慢＝身體水平、雙臂往前撥風；還沒載入或換了角色就用滯空姿勢 */
  P.loadRide = function () { var self = this, rig = this.player.rig; if (this.rideRig === rig) return; this.rideRig = rig; this.rideClip = null; this.o.loadClip("swim").then(function (c) { if (self.player.rig === rig) self.rideClip = c.name; }, function () {}); };
  /** 乘風：沿風洞中心線高速飛到另一端，途中無敵；出口往前走一步，不會馬上被吸回去 */
  P.ride = function (q, rev) {
    var self = this, pl = this.player, C = pl.controller, W = NS.WindTunnel, B = (this.tnCfg || this.list.filter(function (s) { return s.type === "tunnel"; })[0]).tunnel, e0 = rev ? q.b : q.a, e1 = rev ? q.a : q.b, dx = e1.x - e0.x, dz = e1.z - e0.z, d = Math.hypot(dx, dz) || 1, yaw = Math.atan2(dx, dz), go = 0.25 + q.len / B.speed, A = { x: C.pos.x, y: C.pos.y, z: C.pos.z }, R = this.rd = { t: 0 }, E1 = { x: e1.x + dx / d, y: e1.y, z: e1.z + dz / d }, g = C.groundAt ? C.groundAt(E1.x, E1.z, e1.y + 0.6) : 0, p = {}; this.tnOut = true;
    if (g == null || Math.abs(g - e1.y) > 0.5 || (this.o.blinkLand && !this.o.blinkLand(E1.x, g, E1.z, C.p.radius))) E1 = { x: e1.x, y: e1.y, z: e1.z }; else E1.y = g;
    if (this.status) this.status.immune = true; this.act.vibrate(16); this.note("RIDE " + (rev ? "back" : "go")); if (this.wdfx) this.wdfx.sound("lift");
    pl.sm.go("CLIMB", { quiet: true, segs: [{ clip: this.rideClip || "jumpAir", loop: true, fade: 0.12, speed: 0.55, yaw: yaw, tick: function (dt, pos) {
      if (R.done || (R.last && Math.hypot(pos.x - R.last.x, pos.y - R.last.y, pos.z - R.last.z) > 1)) { R.moved = true; return true; }
      R.t += dt; var u = Math.min(1, R.t / go), e = u + (u * u * (3 - 2 * u) - u) * 0.7, a = c01(u * go / 0.18), b = c01((1 - u) * go / 0.16); a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); W.at(q, rev ? 1 - e : e, p); p.y -= 0.42;
      pos.x = A.x + (p.x - A.x) * a; pos.y = A.y + (p.y - A.y) * a; pos.z = A.z + (p.z - A.z) * a; pos.x = E1.x + (pos.x - E1.x) * b; pos.y = E1.y + (pos.y - E1.y) * b; pos.z = E1.z + (pos.z - E1.z) * b; R.last = { x: pos.x, y: pos.y, z: pos.z };
      if (self.wdfx) { var sp = Math.min(a, b); self.wdfx.blow(0.28); self.wdfx.rush(sp); self.wdfx.hum("ride", 0.15 * sp, 760); if ((R.lt = (R.lt || 0) - dt) <= 0) { R.lt = 0.07; self.wdfx.leaves({ x: pos.x, y: pos.y + 0.4, z: pos.z }, 1, { r0: 0.2, r1: 0.5, speed: [0.2, 0.8], up: [0.1, 0.8] }); } }
      if (self.vfx && Math.random() < dt * 40) self.vfx.burst({ pos: new self.THREE.Vector3(pos.x, pos.y + 0.5, pos.z), count: 1, speed: [0.2, 0.9], life: [0.35, 0.7], size: [0.09, 0.015], color: [0xf2fff9, 0x35dcb0], up: 0.1, drag: 1.5, jitter: 0.35 }); return u >= 1;
    } }], onEnd: function () { if (self.rd === R) self.rd = null; if (self.status) self.status.immune = false; if (!R.moved) { self.tnLock = now() + 0.8; if (self.wdfx) self.wdfx.gust(E1, 1.8, 0.5); self.note("RIDE end"); } } });
  };
  /* ---------- 領航風場（風元素特殊技能 4）---------- */
  /** 移動速度加成：同時有好幾種時取最高的，不疊加 */
  P.syncBuff = function () { var st = this.status, k = 1; if (st && st.boost && this.fluidCfg) k = Math.max(k, this.fluidCfg.fluid.speed); if (this.ch) k = Math.max(k, this.ch.sk.chain.speed); if (this.wind > 0) k = Math.max(k, this.galeSk().gale.speed); this.player.controller.buffScale = k; };
  P.galeSk = function () { return this._gl || (this._gl = this.list.filter(function (s) { return s.type === "gale"; })[0]); };
  P.updateGaleCast = function (dt) {
    var sk = this.sk, C = this.player.controller; this.t += dt;
    if (this.state === S.CASTING && !this.deployed && this.t >= this.impactAt) {
      this.deployed = true; this.state = S.RECOVERY; var q = { owner: "me", name: "", x: C.pos.x, y: C.groundAt ? this.groundY(C.pos.x, C.pos.z) : 0, z: C.pos.z, r: sk.gale.radius, left: sk.gale.duration }; this.gale.open(q); if (this.wdfx) this.wdfx.gust(q, sk.gale.radius, 1.1); if (this.aoe) this.aoe.shake(0.05, 0.35); if (this.o.onGale) this.o.onGale(q);
      var n = (this.o.linkables ? this.o.linkables() : []).filter(function (m) { return Math.hypot(m.x - q.x, m.z - q.z) < q.r; }).length; this.say(sk, n ? sk.label + "：" + n + " 名隊友御風" : sk.label, "ok"); this.note("GALE open mates=" + n);
    } else if (this.state === S.RECOVERY && (this.t >= this.recoverEnd() || (this.clipName && !this.playing()))) this.finish();
  };
  /** 御風狀態：在任何一座風場裡就有，離開後再維持一小段時間；隊友（o.linkables()）各自判斷 */
  P.updateGale = function (dt) {
    var self = this, sk = this.galeSk(), B = sk.gale, C = this.player.controller, F = NS.WindField, was = this.wind > 0, q = F.inside(C.pos), v = this._gv || (this._gv = new this.THREE.Vector3());
    if (q) this.wind = B.linger; else if (this.wind > 0) this.wind -= dt; var on = this.wind > 0; if (on !== was) { this.syncBuff(); this.note("WIND " + (on ? "on" : "off")); }
    var bones = this.player.rig && this.player.rig.bones; if (on && this.player.object.visible !== false) this.gale.wings("me", function (s, out) { var b = bones && bones[s ? "RightFoot" : "LeftFoot"]; if (b) { b.getWorldPosition(out); out.y -= 0.012; return out; } var y = C.yaw; return out.set(C.pos.x + Math.cos(y) * (s ? -0.08 : 0.08), C.pos.y + 0.09, C.pos.z - Math.sin(y) * (s ? -0.08 : 0.08)); }, 1);
    (this.o.linkables ? this.o.linkables() : []).forEach(function (m) { if (m.kind) return; if (F.inside({ x: m.x, y: m.y || 0, z: m.z })) m.windT = B.linger; else if (m.windT > 0) m.windT -= dt; var k = m.windT > 0; if (m.gale) m.gale(k ? B.speed : 1); if (k && self.wdfx && !self.cf) self.wdfx.wake(m.id, { x: m.x, y: m.y || 0, z: m.z }, 0.9); if (k) self.gale.wings(m.id, m.ankle || function (s, out) { return out.set(m.x + (s ? 0.08 : -0.08), (m.y || 0) + 0.09, m.z); }, 1); });
    if (on && this.wdfx && !this.cf && !this.rd) this.wdfx.wake("me", C.pos, 1);      // 御風中移動：身後短風痕
    this.gale.update(dt);
    var tag = this.glTag; if (on && !tag) { tag = this.glTag = w.document.createElement("div"); tag.className = "mfc-chain gl"; tag.innerHTML = "<b>🪽 御風</b><i><u></u></i><span></span>"; NS.WindChain.pill(tag); tag.children[2].textContent = "移動 +" + Math.round((B.speed - 1) * 100) + "%｜空中可再跳一次"; }
    if (tag) { tag.hidden = !on; if (on) tag.children[1].firstChild.style.width = (q ? Math.min(100, q.left / B.duration * 100) : 0).toFixed(1) + "%"; }
  };
  /* ---------- 托舉旋風（風元素特殊技能 5）---------- */
  P.upSk = function () { return this._us || (this._us = this.list.filter(function (s) { return s.type === "updraft"; })[0]); };
  /** 上方有多高的空間（天花板、樓板、上層平台）：最高 15 公尺 */
  P.headroom = function (c, H) { var C = this.player.controller, h, g; for (h = 1.5; h <= H + 1.5; h += 0.5) { g = C.groundAt ? C.groundAt(c.x, c.z, c.y + h) : null; if ((g != null && g > c.y + 1.2) || (this.o.solidAt && h > 2 && this.o.solidAt(c.x, c.y + h, c.z))) return Math.max(0, h - 2); } return H; };
  P.castUpdraft = function () {
    var sk = this.sk, self = this, C = this.player.controller, spd = sk.anim.speed || 1, c = this.beaconSpot(this.aoeXZ(this.aoeC)), h = this.headroom(c, sk.updraft.height); this.area.visible = false; this.mark.visible = false; if (this.o.dom) this.o.dom.style.cursor = "";
    if (h < 3) { this.say(sk, "上方空間不夠高", "no"); this.state = S.IDLE; this.sk = null; this.aimTo = this.aimPt = this.aoeDrag = this.lock = null; this.note("UPDRAFT low"); return; }      // 不進冷卻
    if (Math.hypot(c.x - C.pos.x, c.z - C.pos.z) > 0.4) this.aimTo = Math.atan2(c.x - C.pos.x, c.z - C.pos.z);
    this.upAt = { owner: "me", name: "", x: c.x, y: c.y, z: c.z, r: sk.updraft.radius, h: h, left: sk.updraft.duration }; this.castDur = (sk.anim.dur || 1.6) / spd; this.impactAt = this.castDur * sk.anim.releaseAt; this.state = S.CASTING; this.t = 0; this.lock = this.aimPt = this.aoeDrag = null;
    this.anim(sk.anim.cast, true, spd).then(function (q) { if (self.sk === sk && q && self.state !== S.IDLE) self.clipName = q.name; });
    this.loadGlide(); this.cdEnd[sk.id] = now() + sk.cooldown; this.say(sk, sk.label, "ok"); this.note("CASTING updraft"); if (this.wdfx) this.wdfx.cast(this.impactAt);
  };
  P.raiseUpdraft = function () { var us = this.upSk(), ub = us.updraft; this.col.raise(this.upAt); this.spHit(us, { x: this.upAt.x, y: this.upAt.y, z: this.upAt.z }, ub.hitR, ub.power, "updraft", ub.push); if (this.wdfx) this.wdfx.gust(this.upAt, 3, 1.1); if (this.o.onUpdraft) this.o.onUpdraft(this.upAt); this.note("UPDRAFT h=" + this.upAt.h.toFixed(0)); };
  /** 滑翔姿勢：動作庫「爬繩」幾乎停住＝雙手抓著頭上的蒲公英 */
  P.loadGlide = function () { var self = this, rig = this.player.rig; if (this.glRig === rig) return; this.glRig = rig; this.glClip = null; this.o.loadClip("climbRope").then(function (c) { if (self.player.rig === rig) self.glClip = c.name; }, function () {}); };
  /** 腳下是不是沒有可以落地的地方（浮島之間、雲海） */
  P.isVoid = function (x, z, y) { var C = this.player.controller, g = C.groundAt ? C.groundAt(x, z, y) : 0; return g == null || !!(this.o.voidAt && this.o.fallAt && this.o.fallAt(x, z, g)); };
  P.updateUpdraft = function (dt) {
    var self = this, C = this.player.controller, sm = this.player.sm, L = NS.WindColumn.live, B = this.upSk().updraft, i, q, d, inAny = false; if (L.length) this.loadGlide();
    if (this.lf && sm.state !== "CLIMB") { this.lf.done = true; this.lf = null; if (this.status) this.status.immune = false; }
    for (i = 0; i < L.length; i++) {
      q = L[i]; d = Math.hypot(C.pos.x - q.x, C.pos.z - q.z); if (d < q.r + 0.7 && C.pos.y > q.y - 1) inAny = true;
      if (d < q.r && C.pos.y > q.y - 1 && C.pos.y < q.y + q.h - 2 && !this.upOut && this.canLift()) { this.liftUp(q); break; }
      (this.o.linkables ? this.o.linkables() : []).forEach(function (m) { if (!m.kind && m.blow && Math.hypot(m.x - q.x, m.z - q.z) < q.r) m.blow(q); });      // 隊友也會被吹上去
    }
    if (!inAny) this.upOut = false; if (C.glide) this.updateGlide(dt, B);
    (this.o.linkables ? this.o.linkables() : []).forEach(function (m) { if (m.gliding) self.col.puff(m.id, m.hands, m.drift); });
    this.col.update(dt);
    var on = !!C.glide, tag = this.upTag; if (on && !tag) { tag = this.upTag = w.document.createElement("div"); tag.className = "mfc-chain"; tag.innerHTML = "<b>🌼 滑翔中</b><span></span>"; NS.WindChain.pill(tag); }
    if (tag) { tag.hidden = !on; if (on) { var tx = "移動鍵控制方向｜" + (!this.mouseMode() && this.o.input && this.o.input.touchUI ? "點跳躍" : "按空白鍵") + "：落下"; if (tag.children[1].textContent !== tx) tag.children[1].textContent = tx; } }
  };
  P.canLift = function () { var st = this.player.sm.state, it = this.player.interaction; return !this.lf && !this.rd && !this.cf && (st === "IDLE" || st === "WALK" || st === "RUN" || st === "JUMP") && (this.state === S.IDLE || this.state === S.RECOVERY) && !(it && (it.held || it.pending)) && !(this.o.blinkBlock && this.o.blinkBlock()); };
  /** 被吹上去：繞著風柱盤旋上升，到頂端張開蒲公英 */
  P.liftUp = function (q) {
    var self = this, pl = this.player, C = pl.controller, B = this.upSk().updraft, A = { x: C.pos.x, y: C.pos.y, z: C.pos.z }, a0 = Math.atan2(A.z - q.z, A.x - q.x), r0 = Math.hypot(A.x - q.x, A.z - q.z), top = q.y + q.h, go = 0.35 + (top - A.y) / B.rise, R = this.lf = { t: 0 }; if (this.state !== S.IDLE) this.finish(); this.upOut = true; C.glide = null;
    if (this.status) this.status.immune = true; this.act.vibrate(16); this.note("LIFT"); if (this.wdfx) this.wdfx.sound("lift");
    pl.sm.go("CLIMB", { quiet: true, segs: [{ clip: "jumpAir", loop: true, fade: 0.12, tick: function (dt, pos) {
      if (R.done || (R.last && Math.hypot(pos.x - R.last.x, pos.y - R.last.y, pos.z - R.last.z) > 1.2)) { R.moved = true; return true; }
      R.t += dt; if (self.wdfx) self.wdfx.blow(1); var u = Math.min(1, R.t / go), e = u < 0.25 ? u * u * 2 : u > 0.8 ? 1 - Math.pow(1 - u, 2) * 1.875 : 0.125 + (u - 0.25) * 1.4545, a = a0 + u * go * 4.2, r = r0 + (0.55 - r0) * Math.min(1, u * 5);
      pos.x = q.x + Math.cos(a) * r; pos.z = q.z + Math.sin(a) * r; pos.y = A.y + (top - A.y) * Math.min(1, e); C.yaw = -a; R.last = { x: pos.x, y: pos.y, z: pos.z }; return u >= 1;
    } }], onEnd: function () {
      if (self.lf === R) self.lf = null; if (self.status) self.status.immune = false; if (R.moved || R.t < go) return;
      var cy = self.o.camYaw ? self.fwdYaw() : C.yaw, f = Math.atan2(-Math.sin(cy), -Math.cos(cy)); C.grounded = false; C.jumpPhase = "air"; C.phaseT = 0; C.yaw = C.targetYaw = f; C.faceOverride = null; C.vel.x = Math.sin(f) * 2.5; C.vel.z = Math.cos(f) * 2.5; C.vel.y = 1.2; self.startGlide();
    } });
  };
  P.startGlide = function () {
    var self = this, C = this.player.controller, B = this.upSk().updraft; this.gd = { t: 0, vt: 0, st: 0, safe: null };
    C.glide = { fall: B.fall, speed: B.glide, drop: function () { return !self.isVoid(C.pos.x, C.pos.z, C.pos.y); }, land: function (x, z, y) { return !self.isVoid(x, z, y); } }; this.note("GLIDE on");
  };
  P.updateGlide = function (dt, B) {
    var self = this, pl = this.player, C = pl.controller, G = this.gd, P0 = C.pos, v = C.vel, g; if (pl.sm.state === "CLIMB" || !G) return; G.t += dt; if (this.wdfx) { this.wdfx.blow(0.35 + 0.45 * Math.min(1, Math.hypot(v.x, v.z) / B.glide)); this.wdfx.hum("glide", 0.035 + 0.045 * Math.min(1, Math.hypot(v.x, v.z) / B.glide), 520); }
    if (this.vfx && (G.sd = (G.sd || 0) - dt) <= 0) { G.sd = 0.11; this.vfx.burst({ pos: new this.THREE.Vector3(P0.x, P0.y + 1.7, P0.z), count: 1, speed: [0.1, 0.5], life: [1.4, 2.4], size: [0.075, 0.03], color: [0xffffff, 0xffe9a0], up: -0.35, drag: 0.8, jitter: 0.4 }); }      // 沿路飄落種子
    if (C.jumpPhase === "air" && pl.sm.state === "JUMP" && this.glClip && pl.anim.cur !== this.glClip) { pl.sm.sub = "air"; pl.anim.play(this.glClip, { fade: 0.22, timeScale: 0.05 }); }
    var bones = pl.rig && pl.rig.bones, a = this._ga || (this._ga = new this.THREE.Vector3()); this.col.puff("me", function (out) { var L = bones && bones.LeftHand, R = bones && bones.RightHand; if (L && R) { L.getWorldPosition(out); R.getWorldPosition(a); return out.add(a).multiplyScalar(0.5); } return out.set(P0.x, P0.y + 1.1, P0.z); }, { x: v.x / B.glide, z: v.z / B.glide });
    var hole = this.isVoid(P0.x, P0.z, P0.y); if (hole) G.vt += dt; else { G.vt = 0; if ((G.st -= dt) <= 0) { G.st = 0.12; g = C.groundAt ? C.groundAt(P0.x, P0.z, P0.y) : 0; if ((!this.o.blinkLand || this.o.blinkLand(P0.x, g, P0.z, C.p.radius)) && !(this.o.voidAt && this.o.voidAt(P0.x, P0.z, g))) G.safe = { x: P0.x, y: g, z: P0.z }; } }
    var fl = this.o.glideFloor ? this.o.glideFloor() : -1e6; if (hole && (G.vt > B.lost || P0.y < fl)) this.windBack(G.safe);
  };
  /** 底下一直沒有地面：風把人送回最後經過的安全平台 */
  P.windBack = function (s) {
    var self = this, pl = this.player, C = pl.controller, A = { x: C.pos.x, y: C.pos.y, z: C.pos.z }, t = 0, R = {}; C.glide = null; s = s || { x: this.upAt ? this.upAt.x : A.x, y: this.upAt ? this.upAt.y : A.y, z: this.upAt ? this.upAt.z : A.z }; var d = Math.hypot(s.x - A.x, s.y - A.y, s.z - A.z), go = 0.6 + d / 26, up = Math.max(0, s.y - A.y) * 0.3 + 2; if (this.status) this.status.immune = true;
    this.say(this.upSk(), "風把你送回平台", "ok"); this.note("GLIDE back"); pl.sm.go("CLIMB", { quiet: true, segs: [{ clip: "jumpAir", loop: true, fade: 0.12, yaw: Math.atan2(s.x - A.x, s.z - A.z), tick: function (dt, pos) { if (R.last && Math.hypot(pos.x - R.last.x, pos.y - R.last.y, pos.z - R.last.z) > 1.5) return true; t += dt; var u = Math.min(1, t / go), e = u * u * (3 - 2 * u); pos.x = A.x + (s.x - A.x) * e; pos.z = A.z + (s.z - A.z) * e; pos.y = A.y + (s.y - A.y) * e + Math.sin(Math.PI * u) * up; R.last = { x: pos.x, y: pos.y, z: pos.z }; return u >= 1; } }], onEnd: function () { if (self.status) self.status.immune = false; } });
  };
  P.aoeDragTo = function (aim) {
    var A = this.sk.area, rad = 30, k = Math.max(0, Math.min(1, (aim.dist - rad) / (rad * 3.5)));
    this.aoeDrag = { yaw: this.aimYaw(aim), dist: 1 + k * (A.range - 1) };
  };
  /* ---------- 地形起伏：地面高度、貼地的圈、頭頂箭頭 ---------- */
  /** (x, z) 的地面高度；沒有地面（浮島外）或高低差超過 6 m 時用角色腳下的高度 */
  P.groundY = function (x, z, y) { var C = this.player.controller, y0 = y == null ? C.pos.y : y, g = C.groundAt ? C.groundAt(x, z, y0 + 2.5) : 0; return g == null || Math.abs(g - y0) > 6 ? y0 : g; };
  P.targetY = function (t) { return t.y != null ? t.y : this.groundY(t.x, t.z); };
  /** 平放的圈（和子物件）順著地面起伏：平地直接放，不重算 */
  P.layFlat = function (m, x, y, z, s) {
    var self = this; m.position.set(x, y + 0.05, z); m.scale.setScalar(s);
    [m].concat(m.children).forEach(function (q) {
      if (!q.geometry || !q.geometry.attributes) return; var P0 = q.geometry.attributes.position, i, d, dirty = false;
      for (i = 0; i < P0.count; i++) { d = (self.groundY(x + P0.getX(i) * s, z - P0.getY(i) * s, y) - y) / s; if (Math.abs(d * s) > 2.5) d = 0; if (Math.abs(P0.getZ(i) - d) > 0.002) { P0.setZ(i, d); dirty = true; } }
      if (dirty) P0.needsUpdate = true;
    });
  };
  /** 目標頭頂的箭頭：看得出標記的是哪一隻（不會被草木擋住） */
  P.mkArrow = function (hex) {
    var THREE = this.THREE, g = new THREE.Group();
    [[0x3a0d00, 1.32, 29], [hex, 1, 30]].forEach(function (q) { var c = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.26, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(q[0]).convertSRGBToLinear(), transparent: true, depthTest: false, depthWrite: false, toneMapped: false })); c.rotation.x = Math.PI; c.scale.setScalar(q[1]); c.renderOrder = q[2]; g.add(c); });
    this.o.scene.add(g); return g;
  };
  P.putArrow = function (a, t) { a.visible = true; a.position.set(t.x, this.targetY(t) + (t.h || 1.6) + 0.62 + Math.sin(now() * 7) * 0.07, t.z); a.rotation.y = now() * 2.5; };
  /** 會被範圍打到的目標：腳下顯示紅橘色圈（c＝null 全部隱藏） */
  P.showHitMarks = function (c, R) {
    var THREE = this.THREE, tg = c && this.o.targets ? this.o.targets() : [], n = 0, self = this, t0 = now();
    tg.forEach(function (t) {
      if (t.down || Math.hypot(t.x - c.x, t.z - c.z) >= R + t.r) return;
      var m = self.hitMarks[n];
      if (!m) {
        m = new THREE.Mesh(new THREE.RingGeometry(0.72, 1, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff4a2a).convertSRGBToLinear(), transparent: true, opacity: 0.9, depthWrite: false, depthTest: false, toneMapped: false, side: THREE.DoubleSide }));
        var dot = new THREE.Mesh(new THREE.RingGeometry(0.02, 0.72, 24, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff6a3a).convertSRGBToLinear(), transparent: true, opacity: 0.28, depthWrite: false, depthTest: false, toneMapped: false, side: THREE.DoubleSide }));
        m.add(dot); m.rotation.x = -Math.PI / 2; m.renderOrder = 17; self.o.scene.add(m); self.hitMarks.push(m);
      }
      m.visible = true; self.layFlat(m, t.x, self.targetY(t), t.z, (t.r + 0.2) * (1 + Math.sin(t0 * 10) * 0.07)); if (!m.userData.arrow) m.userData.arrow = self.mkArrow(0xff4a2a); self.putArrow(m.userData.arrow, t);
      n++;
    });
    for (var i = n; i < this.hitMarks.length; i++) { this.hitMarks[i].visible = false; if (this.hitMarks[i].userData.arrow) this.hitMarks[i].userData.arrow.visible = false; }
    this.hitCount = n;
  };
  /** 範圍傷害：圓內的目標都受到傷害（同一次只算一次），方向由中心往外 */
  P.aoeHit = function (sk, c, R, q) {
    var THREE = this.THREE, hits = 0, tg = this.o.targets ? this.o.targets() : [], pw = sk.power.max, self = this;
    tg.forEach(function (t) {
      if (t.down) return;
      var dx = t.x - c.x, dz = t.z - c.z, d = Math.hypot(dx, dz);
      if (d < R + t.r) { self.dealHit(t, sk, pw, c, d > 0.001 ? new THREE.Vector3(dx / d, 0, dz / d) : new THREE.Vector3(0, 0, 1), q); hits++; }
    });
    if (this.o.onArea) this.o.onArea(c, R);                     // 範圍掃過（隱形怪獸跳 MISS）
    this.note("AOE IMPACT hits=" + hits);
  };
  /** 畫面繪製前呼叫（鏡頭位置算好之後）：範圍技的鏡頭震動 */
  P.preRender = function (camera) { if (this.skyFx) this.skyCam(camera || this.o.camera); if (this.aoe) this.aoe.applyShake(camera || this.o.camera); if (this.ward) this.ward.applyShake(camera || this.o.camera); if (this.pulse) this.pulse.applyShake(camera || this.o.camera); };

  P.stepProjectile = function (p, dt) {
    var sk = p.sk, pr = sk.projectile, step = p.speed * dt, sub = Math.max(1, Math.ceil(step / Math.max(0.08, p.r)));   // 分段檢查，快速移動也不會穿過目標
    var tg = this.o.targets ? this.o.targets() : [], obs = this.o.obstacles || [], bounds = this.o.bounds || 13.5;
    var tgt = p.target && !p.target.down ? p.target : null, hom = (sk.aimAssist && sk.aimAssist.homing) || 0;
    if (tgt && hom) {                                          // 追蹤：每秒最多轉 homing 弧度，往目標修正
      var want = Math.atan2(tgt.x - p.pos.x, tgt.z - p.pos.z), cur = Math.atan2(p.dir.x, p.dir.z), df = NS.math.angleDiff(cur, want);
      if (Math.abs(df) < 2.2) { var na = cur + Math.max(-hom * dt, Math.min(hom * dt, df)); p.dir.set(Math.sin(na), 0, Math.cos(na)); }
    }
    for (var s = 0; s < sub; s++) {
      var d = step / sub;
      p.pos.addScaledVector(p.dir, d); p.dist += d;
      // 高度跟著地形：以腳下地面為準；前面突然升高（牆、岩壁）＝撞上；懸崖、浮島外維持原本高度往前飛
      if (p.gy == null) p.gy = this.player.controller.pos.y;
      var gn = this.player.controller.groundAt ? this.player.controller.groundAt(p.pos.x, p.pos.z, p.pos.y + 0.4) : 0;
      if (gn != null && gn > p.gy + 0.6 && gn > p.pos.y) { this.explode(p, "obstacle"); return; }
      if (gn != null && gn > p.gy - 1.5) p.gy = gn;
      var hy = tgt ? this.targetY(tgt) + Math.min(pr.height, (tgt.h || 1.6) * 0.65) : p.gy + pr.height;
      p.pos.y = Math.max(p.pos.y + (hy - p.pos.y) * Math.min(1, dt / sub * 3), p.gy + p.r * 0.6 + 0.12);   // 慢慢對準高度，不會鑽進土裡
      for (var j = 0; j < tg.length; j++) {
        var t = tg[j]; if (t.down) continue;
        if (Math.hypot(t.x - p.pos.x, t.z - p.pos.z) < t.r + p.r && p.pos.y < this.targetY(t) + (t.h || 2) + p.r && p.pos.y > this.targetY(t) - 1) { this.explode(p, "target", t); return; }
      }
      for (var k = 0; k < obs.length; k++) {
        var ob = obs[k]; if (ob.skill === false) continue;
        if (Math.hypot(ob.x - p.pos.x, ob.z - p.pos.z) < ob.r + p.r * 0.7 && (ob.h == null || p.pos.y < ob.h + p.r)) { this.explode(p, "obstacle"); return; }
      }
      if (this.terrain && this.terrain.solidAt(p.pos.x, p.pos.y, p.pos.z)) { this.explode(p, "obstacle"); return; }   // 撞上隆起的岩塊
      if (p.dist > pr.range || Math.hypot(p.pos.x, p.pos.z) > bounds) { this.explode(p, "range"); return; }
    }
    p.t += dt;
    var wob = 1 + Math.sin(p.t * 30) * 0.08;
    p.orb.set(p.pos, p.r * wob, 1);
    p.trailAcc += dt * p.vx.trail.rate * (0.6 + p.k * 0.8) * (p.trailMul || 1);
    if (p.lx) p.lx.update(p, dt);
    var n = Math.floor(p.trailAcc); p.trailAcc -= n;
    if (n) this.vfx.burst({ pos: p.pos, count: n, speed: [0.2, 0.8], life: [0.25, 0.5], size: [p.vx.trail.size[0] * (0.8 + p.k), p.vx.trail.size[1]], color: p.vx.trail.color, up: 0.5, drag: 3, jitter: p.r * 0.6 });
  };
  /** 狀態文字（除錯面板） */
  P.status = function () {
    var t = now(), self = this, s = this.state + (this.state === S.CHARGING ? " " + Math.round(this.chg * 100) + "%" : "");
    if (this.projectiles.length) s += "｜ACTIVE ×" + this.projectiles.length;
    this.list.forEach(function (k) { var l = (self.cdEnd[k.id] || 0) - t; if (l > 0) s += "｜COOLDOWN " + l.toFixed(1) + "s"; });
    return s;
  };
  P.dispose = function () {
    this.cancel(); this.projectiles.forEach(function (p) { p.orb.release(); if (p.lx) p.lx.release(); }); this.projectiles = [];
    if (this.lvfx) this.lvfx.dispose();
    if (this.blinkFx) this.blinkFx.dispose();
    if (this.dashFx) this.dashFx.dispose();
    if (this.brand) this.brand.dispose();
    if (this.guard) this.guard.dispose();
    if (this.phx) this.phx.dispose();
    if (this.meteor) this.meteor.dispose();
    if (this.truth) this.truth.dispose();
    if (this.stars) this.stars.dispose();
    if (this.renew) this.renew.dispose();
    if (this.skyFx) { this.skyFx.dispose(); this.skyOff(); if (this.skyEl) this.skyEl.remove(); }
    if (this.bridge) { this.endPen(); this.bridge.dispose(); if (this.penEl) this.penEl.remove(); this.penOff(); }
    if (this.beacon) this.beacon.dispose();
    if (this.chain) { this.endChain(); this.chain.dispose(); }
    if (this.wdfx) this.wdfx.dispose();
    if (this.col) { this.player.controller.glide = null; this.col.dispose(); if (this.upTag) this.upTag.remove(); }
    if (this.gale) { this.gale.dispose(); this.player.controller.airJump = null; if (this.glTag) this.glTag.remove(); }
    if (this.tunnel) { this.tunnel.dispose(); if (this.tnTag) this.tnTag.remove(); }
    w.removeEventListener("keydown", this.keyDown); w.removeEventListener("keyup", this.keyUp); w.removeEventListener("pointermove", this.onMouse); w.removeEventListener("wheel", this.onWheel);
    if (this.onTPDown) { w.removeEventListener("pointerdown", this.onTPDown, true); w.removeEventListener("pointermove", this.onTPMove); w.removeEventListener("pointerup", this.onTPUp, true); w.removeEventListener("contextmenu", this.onCtx, true); if (this.tPanel.parentNode) this.tPanel.parentNode.removeChild(this.tPanel); } w.removeEventListener("pointerdown", this.onMouse, true);
    if (this.bar.parentNode) this.bar.parentNode.removeChild(this.bar);
    this.o.scene.remove(this.mark); this.mark.geometry.dispose(); this.mark.material.dispose();
    this.o.scene.remove(this.area); this.area.geometry.dispose(); this.area.material.dispose(); this.area.children[0].geometry.dispose(); this.area.children[0].material.dispose();
    if (this.aoe) this.aoe.dispose();
    if (this.terrain && !this.o.terrain) this.terrain.clear();
    this.hitMarks.forEach(function (m) { m.parent && m.parent.remove(m); m.geometry.dispose(); m.material.dispose(); m.children[0].geometry.dispose(); m.children[0].material.dispose(); });
  };

  NS.CharacterSkillSystem = CharacterSkillSystem;
})(window);
