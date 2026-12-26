/*!
 * Fishing — 生活技能 1「釣魚」：放下釣魚椅 → 坐下 → 甩竿 → 等魚 → 上鉤 → 收竿（練習場、3D 學院共用）
 *
 *   var fs = new MFChar.Fishing({ THREE, scene, player, base, loadSrc, waterAt, toast, keyText });
 *   fs.use()        按技能鈕：還沒坐下＝開始釣魚；魚上鉤時＝進入拉鉤模式；拉鉤時＝在綠色區間按下就釣起；其他時候＝提醒。回傳 Promise<秒>（給 SkillCaster）
 *   fs.update(dt)   每格呼叫（在角色動作更新之後）
 *   fs.active       正在釣魚；移動、跳躍、受擊、改放別的技能就結束，椅子收起來
 *
 *   placeAt(x, z) → 地點代號（pool／brook／river／pond／tree，見 fishes.js），決定會釣到哪些魚
 *   night() → 現在是不是夜晚（月光魚），選填
 *   rim：深色水面（3D 學院）＝true，魚影外圍加水光
 *   cam() → 鏡頭物件（有 yaw），選填：坐下時轉到側後方，之後玩家可以自己轉
 *   waterAt(x, z) → 水面高度或 null。只有池塘和河流能釣，附近沒有水面就提示玩家走過去
 *   動作：動作庫「坐下」（下半身）＋「甩竿釣魚」（上半身，時間由程式控制，所以能停在持竿、也能倒著播當作拉竿）
 *   釣竿、釣線、浮標、魚都是程式建模；椅子資料在 chairs.js、坐姿在 SitPose.js
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, PI = Math.PI;
  // 數值集中在這裡調整（秒、公尺）
  var CFG = {
    chair: "fishing",                                    // 預設的椅子（character/chairs.js）；玩家在商店換的由 MFChar.chairOf() 決定；坐姿與防穿圖由 SitPose 計算
    sit: { from: 0.95, speed: 1.35 },                    // 「坐下」從第幾秒開始播（前面是站著等）
    cast: { from: 0.55, release: 2.75, hold: 4.3, speed: 1.35 },   // 「甩竿釣魚」：起手、放線、停住持竿的時間點
    wait: [4, 9], bite: 2.2, show: 2.8,                  // 等魚、上鉤後可按 Q、展示魚的時間
    // 拉鉤：游標左右來回，在綠色區間按下就釣起。sweep 單程秒數、wide 區間寬度（最好釣～最難釣，佔整條比例）、limit 幾秒內要按、lock 剛進入時不接受按鍵
    hook: { sweep: 1.4, wide: [0.34, 0.09], max: 0.5, limit: 8, lock: 0.25, show: 0.4 },
    // 水中魚影：len 影子長度（最小～最大的魚，公尺）、mates 旁邊陪游的普通魚影數量、dark 影子深淺
    shadow: { len: [0.3, 1.2], mates: [1, 2], dark: 0.68, near: 1.5 },
    reach: [1.7, 3.9], rod: 1.35
  };
  // 魚種、尺寸、出現地點與機率：character/fishes.js；外形：FishModels.js
  var SHN = 9;                                             // 魚影分成幾節
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function ease(x) { x = c01(x); return x * x * (3 - 2 * x); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function keys(K, t) { for (var i = 1; i < K.length; i++) if (t < K[i][0]) return lerp(K[i - 1][1], K[i][1], ease((t - K[i - 1][0]) / (K[i][0] - K[i - 1][0]))); return K[K.length - 1][1]; }
  // 甩竿時釣竿的仰角（度，90＝直立、超過 90＝往後）：對應「甩竿釣魚」的時間（秒）
  var PITCH = [[0.5, 52], [1.2, 80], [1.9, 128], [2.35, 118], [2.75, 38], [3.1, 24], [4.3, 34]];

  function Fishing(o) { this.o = o; this.active = false; this.state = ""; this.t = 0; this.g = null; }
  var P = Fishing.prototype;

  /* ---------- 拉鉤小遊戲（只算數字，畫面在 update） ---------- */
  function Hook(k, rnd, rod) { var R = rnd || Math.random, H = CFG.hook; this.w = Math.min(H.max, lerp(H.wide[0], H.wide[1], c01(k)) * (1 + (rod || 0)));   // rod：釣竿加寬的比例
    this.lo = 0.12 + R() * (0.76 - this.w); this.t = 0; this.x = 0; this.dir = 1; this.res = ""; this.after = 0; }
  /** 走一格，回傳 ""（繼續）、"win"、"miss"（按錯位置）、"late"（太久沒按）；結果會先停格一下再回傳 */
  Hook.prototype.step = function (dt) {
    if (this.res) { this.after += dt; return this.after >= CFG.hook.show ? this.res : ""; }
    this.t += dt; var u = this.t / CFG.hook.sweep, n = Math.floor(u); this.dir = n % 2 ? -1 : 1; this.x = n % 2 ? 1 - (u - n) : u - n;
    if (this.t >= CFG.hook.limit) this.res = "late"; return "";
  };
  Hook.prototype.hit = function () { if (this.res || this.t < CFG.hook.lock) return; this.res = this.x >= this.lo && this.x <= this.lo + this.w ? "win" : "miss"; };

  /* ---------- 拉鉤介面：游標、綠色區間、剩餘時間、收竿鈕 ---------- */
  var ui = null, held = {}, cur = null;                    // cur：正在等魚的釣魚系統（按住＝吸氣）
  function buildUI() {
    var d = w.document, st = d.createElement("style"); st.textContent =
      ".mffi{position:fixed;left:50%;bottom:calc(118px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:60;width:min(440px,56vw);padding:10px 16px 14px;border-radius:16px;background:rgba(8,20,44,.84);color:#fff;font:600 15px/1.4 system-ui,sans-serif;text-align:center;user-select:none;-webkit-user-select:none;touch-action:none;cursor:pointer}.mffi[hidden],.mffi-b[hidden]{display:none}" +
      ".mffi .h{min-height:21px;margin-bottom:10px}.mffi.win .h{color:#8df0b2}.mffi.lose .h{color:#ff9c8f}" +
      ".mffi .bar{position:relative;height:24px;border-radius:12px;background:#36557f}.mffi .ok{position:absolute;top:0;bottom:0;border-radius:4px;background:#43c777;box-shadow:0 0 0 2px rgba(255,255,255,.75)}" +
      ".mffi .pt{position:absolute;top:-6px;width:6px;height:36px;margin-left:-3px;border-radius:3px;background:#fff;box-shadow:0 0 0 2px #10203f,0 0 10px rgba(255,255,255,.8)}.mffi.win .pt{background:#ffd45e}.mffi.lose .pt{background:#ff6a55}" +
      ".mffi .tm{height:4px;margin-top:12px;border-radius:2px;background:rgba(255,255,255,.18)}.mffi .tm i{display:block;height:100%;border-radius:2px;background:#ffd45e}" +
      ".mffi-b{position:fixed;right:calc(26px + env(safe-area-inset-right,0px));bottom:calc(26px + env(safe-area-inset-bottom,0px));z-index:900;width:132px;height:132px;border-radius:50%;border:4px solid #ffe7a6;background:#e59a2b;color:#fff;font:700 26px/1.25 system-ui,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.4);touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}.mfc-lefty .mffi-b{right:auto;left:calc(26px + env(safe-area-inset-left,0px))}.mffi-b:active{transform:scale(.94)}" +
      "@media (max-height:480px){.mffi{bottom:calc(14px + env(safe-area-inset-bottom,0px));width:min(380px,44vw);padding:8px 14px 11px}}"; d.head.appendChild(st);
    var box = d.createElement("div"); box.className = "mffi"; box.hidden = true; box.setAttribute("data-mfc-pass", ""); box.innerHTML = '<div class="h" role="status"></div><div class="bar"><div class="ok"></div><div class="pt"></div></div><div class="tm"><i></i></div>';
    var btn = d.createElement("button"); btn.type = "button"; btn.className = "mffi-b"; btn.hidden = true; btn.setAttribute("data-mfc-pass", ""); btn.textContent = "收竿"; d.body.appendChild(box); d.body.appendChild(btn);
    var q = function (c) { return box.querySelector(c); }; ui = { box: box, btn: btn, h: q(".h"), ok: q(".ok"), pt: q(".pt"), tm: q(".tm i"), hook: null };
    var tap = function (id) { if (!box.hidden && ui.hook) ui.hook.hit(); else if (cur && cur.state === "bite") cur.press(); else if (cur && id != null) held["p" + id] = 1; };
    [box, btn].forEach(function (e) {                      // 按下的瞬間就判定（不等放開），時機才準
      e.addEventListener("pointerdown", function (v) { v.preventDefault(); v.stopPropagation(); tap(v.pointerId); }); e.addEventListener("contextmenu", function (v) { v.preventDefault(); });
      ["touchstart", "mousedown"].forEach(function (n) { e.addEventListener(n, function (v) { v.stopPropagation(); if (v.cancelable) v.preventDefault(); }, { passive: false }); });
    });
    // 技能欄 1 的按鍵（LoL 介面會把 Q 轉成 F 鍵送出）。一直按著不放只算一次，也不會把「第一次按 Q」算成第二次
    w.addEventListener("keydown", function (v) { if (v.code !== "KeyF" && v.code !== "KeyQ") return; var rep = held[v.code] || v.repeat; held[v.code] = 1; var br = cur && cur.state === "wait"; if (br) { if (!rep) held.key = v.code; } else if (box.hidden) return; v.preventDefault(); v.stopPropagation(); if (!rep && !br) tap(); }, true);
    ["pointerup", "pointercancel"].forEach(function (n) { w.addEventListener(n, function (v) { delete held["p" + v.pointerId]; }, true); });
    w.addEventListener("keyup", function (v) { delete held[v.code]; if (held.key === v.code) delete held.key; }, true); w.addEventListener("blur", function () { held = {}; });
  }

  /** 等魚時按住（從等魚開始後才按下的才算） */
  function breathing() { if (held.key) return true; for (var k in held) if (k.charAt(0) === "p" && held[k]) return true; return false; }

  /* ---------- 模型 ---------- */
  P.build = function () {
    if (this.g) return; if (!ui) buildUI();
    var T = this.o.THREE, self = this, G = this.g = new T.Group(); G.name = "Fishing"; G.visible = false; this.o.scene.add(G);
    var col = function (h) { return new T.Color(h).convertSRGBToLinear(); };
    var std = function (h, r) { return new T.MeshStandardMaterial({ color: col(h), roughness: r == null ? 0.75 : r }); };
    function add(m, sh) { m.castShadow = !!sh; m.frustumCulled = false; G.add(m); return m; }
    this.chair = add(new T.Group());
    // 釣竿：24 段彎管，每格依受力重算；顏色與吊飾由 setRod 決定
    var SEG = 24, SID = 6, pos = new Float32Array((SEG + 1) * SID * 3), cl = new Float32Array(pos.length), idx = [], i, j;
    for (i = 0; i < SEG; i++) for (j = 0; j < SID; j++) { var a = i * SID + j, b = i * SID + (j + 1) % SID; idx.push(a, a + SID, b, b, a + SID, b + SID); }
    var rg = new T.BufferGeometry(); rg.setAttribute("position", new T.BufferAttribute(pos, 3)); rg.setAttribute("color", new T.BufferAttribute(cl, 3)); rg.setAttribute("normal", new T.BufferAttribute(new Float32Array(pos.length), 3)); rg.setIndex(idx);
    this.rod = add(new T.Mesh(rg, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: T.DoubleSide })), true); this.rodN = [SEG, SID];
    this.reel = add(new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.035, 14).rotateZ(PI / 2), std(0x4a5560, 0.35)), true);
    this.charm = add(new T.Group());                         // 竿尖吊飾
    // 釣線：兩片交叉的細帶（各方向都看得到，手機的 1 px 線太細）
    var LN = 20, lg = new T.BufferGeometry(), li = []; lg.setAttribute("position", new T.BufferAttribute(new Float32Array(LN * 4 * 3), 3));
    for (i = 0; i < LN - 1; i++) [0, 2].forEach(function (q) { var a = i * 4 + q; li.push(a, a + 1, a + 4, a + 1, a + 5, a + 4); }); lg.setIndex(li);
    this.line = add(new T.Mesh(lg, new T.MeshBasicMaterial({ color: col(0xf4f7f5), side: T.DoubleSide })));
    // 浮標：上紅下白
    var bob = this.bob = add(new T.Group()), sp = new T.SphereGeometry(0.042, 14, 10);
    var top = new T.Mesh(new T.SphereGeometry(0.042, 14, 6, 0, PI * 2, 0, PI / 2), this.bobM = std(0xd8342b, 0.4)), low = new T.Mesh(new T.SphereGeometry(0.042, 14, 6, 0, PI * 2, PI / 2, PI / 2), std(0xfaf6ec, 0.4)), st = new T.Mesh(new T.CylinderGeometry(0.006, 0.006, 0.07, 6), std(0xd8342b)); st.position.y = 0.07; bob.add(top, low, st); sp.dispose();
    // 水波紋、水花
    var ring = new T.RingGeometry(0.86, 1, 40).rotateX(-PI / 2); this.rings = [0, 1, 2].map(function () { var m = add(new T.Mesh(ring, new T.MeshBasicMaterial({ color: col(0xf3fcff), transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))); m.renderOrder = 5; return m; });
    var dg = new T.SphereGeometry(0.016, 6, 5), dm = new T.MeshStandardMaterial({ color: col(0xdff4fb), roughness: 0.15, transparent: true, opacity: 0.9 }); this.drops = []; for (i = 0; i < 10; i++) { var dr = add(new T.Mesh(dg, dm)); dr.visible = false; this.drops.push({ m: dr, v: new T.Vector3(), t: 9 }); }
    this.fish = add(new T.Group()); this.fishM = {};         // 魚：第一次釣到才建模，之後重複使用
    // 水中魚影：柔邊的魚形貼圖貼在水面上，身體分節擺動；稀有魚多幾顆金色光點
    var sc = w.document.createElement("canvas"); sc.width = 64; sc.height = 128; var q2 = sc.getContext("2d");
    var rim = this.o.rim, fishPath = function (kx, ky, al, c) { q2.save(); q2.translate(32, 64); q2.scale(kx, ky); q2.globalAlpha = al; q2.fillStyle = c; q2.beginPath(); q2.moveTo(0, -60); q2.bezierCurveTo(25, -42, 22, 4, 5, 34); q2.lineTo(19, 60); q2.lineTo(0, 50); q2.lineTo(-19, 60); q2.lineTo(-5, 34); q2.bezierCurveTo(-22, 4, -25, -42, 0, -60); q2.fill(); q2.restore(); };
    if (rim) { for (i = 5; i >= 0; i--) fishPath(0.92 + i * 0.07, 0.9 + i * 0.02, 0.3, "#b8fff0"); q2.globalCompositeOperation = "destination-out"; fishPath(0.8, 0.86, 1, "#000"); q2.globalCompositeOperation = "source-over"; for (i = 3; i >= 0; i--) fishPath(0.72 + i * 0.05, 0.83 + i * 0.02, i ? 0.35 : 1, "#02100f"); }   // rim：深色、有波紋的水面（3D 學院），影子外圍加淡淡水光才看得到
    else for (i = 7; i >= 0; i--) fishPath(0.72 + i * 0.045, 0.86 + i * 0.02, i ? 0.16 : 0.75, "#06202c");
    var st2 = new T.CanvasTexture(sc); st2.encoding = T.sRGBEncoding; var gc = w.document.createElement("canvas"); gc.width = gc.height = 32; q2 = gc.getContext("2d"); var g3 = q2.createRadialGradient(16, 16, 1, 16, 16, 15); g3.addColorStop(0, "rgba(255,250,200,1)"); g3.addColorStop(0.3, "rgba(255,205,50,1)"); g3.addColorStop(0.6, "rgba(255,170,20,.55)"); g3.addColorStop(1, "rgba(255,160,0,0)"); q2.fillStyle = g3; q2.fillRect(0, 0, 32, 32); var gt = new T.CanvasTexture(gc);
    this.shadows = []; for (i = 0; i < 1 + CFG.shadow.mates[1] + (NS.FishingBreath ? 4 : 0); i++) {      // 多 4 條：靜心開花時陸續游來
      var fg = new T.BufferGeometry(), fp = new Float32Array(SHN * 2 * 3), fu = [], fi = []; for (j = 0; j < SHN; j++) { fu.push(0, j / (SHN - 1), 1, j / (SHN - 1)); if (j < SHN - 1) { var b0 = j * 2; fi.push(b0, b0 + 2, b0 + 1, b0 + 1, b0 + 2, b0 + 3); } }
      fg.setAttribute("position", new T.BufferAttribute(fp, 3)); fg.setAttribute("uv", new T.Float32BufferAttribute(fu, 2)); fg.setIndex(fi);
      var sm2 = add(new T.Mesh(fg, new T.MeshBasicMaterial({ map: st2, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }))); sm2.renderOrder = 4; sm2.visible = false; this.shadows.push({ m: sm2, a: 0, on: false });
    }
    this.sparks = []; for (i = 0; i < 6; i++) { var sk = add(new T.Sprite(new T.SpriteMaterial({ map: gt, transparent: true, depthWrite: false }))); sk.renderOrder = 6; sk.visible = false; this.sparks.push(sk); }
    if (NS.FishingBreath) this.br = new NS.FishingBreath(T, G, { rim: rim });      // 靜心釣魚：呼吸光圈與蓮花
    this.chairs = {}; this.sit = new NS.SitPose(T, this.o.player);
  };

  /** 換成玩家選的釣竿：重新上色、換捲線器顏色與竿尖吊飾 */
  P.setRod = function (id) {
    var G = w.MFGear, D = G.rods[id] || G.rods[G.rodDef]; if (this.rodDef === D) return; this.rodDef = D;
    var T = this.o.THREE, K = D.look, col = function (h) { return new T.Color(h).convertSRGBToLinear(); }, c = K.paint.map(col), x = new T.Color(), cl = this.rod.geometry.attributes.color, SEG = this.rodN[0], SID = this.rodN[1], i, j;
    for (i = 0; i <= SEG; i++) { if (i < 5) x.copy(c[0]); else x.copy(c[1]).lerp(c[3], (i - 5) / (SEG - 5)); if (i === 5 || i === 6 || i === 12 || i === 18) x.copy(c[2]); for (j = 0; j < SID; j++) cl.setXYZ(i * SID + j, x.r, x.g, x.b); } cl.needsUpdate = true;
    this.rod.material.emissive = K.glow ? c[1].clone() : new T.Color(0); this.rod.material.emissiveIntensity = K.glow || 0; this.reel.material.color.copy(col(K.reel));
    var ch = this.charm; while (ch.children.length) ch.remove(ch.children[0]); if (!K.charm) return;
    var put = function (g, h, r, e) { var m = new T.Mesh(g, new T.MeshStandardMaterial({ color: col(h), roughness: r, side: T.DoubleSide, emissive: col(h), emissiveIntensity: e || 0 })); m.frustumCulled = false; ch.add(m); return m; }, s = new T.Shape();
    if (K.charm === "pearl") { put(new T.SphereGeometry(0.03, 14, 10), 0xfff4f6, 0.15, 0.12); put(new T.SphereGeometry(0.016, 10, 8), 0x57c9c4, 0.3).position.y = -0.042; return; }
    var LF = [[0, 1], [0.13, 0.7], [0.27, 0.77], [0.24, 0.42], [0.48, 0.62], [0.55, 0.47], [0.86, 0.5], [0.74, 0.26], [0.97, 0.12], [0.55, -0.14], [0.6, -0.32], [0.1, -0.25]], O = [];      // 楓葉右半邊，左半邊對稱
    if (K.charm === "leaf") O = LF.concat(LF.slice(1).reverse().map(function (p) { return [-p[0], p[1]]; })).map(function (p) { return [p[0] * 0.062, p[1] * 0.062]; });
    else for (i = 0; i < 10; i++) { var a = PI / 2 + i * PI / 5, r = i % 2 ? 0.026 : 0.055; O.push([Math.cos(a) * r, Math.sin(a) * r]); }
    O.forEach(function (p, i) { i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1]); });
    var g = new T.ExtrudeGeometry(s, { depth: K.charm === "star" ? 0.014 : 0.004, bevelEnabled: true, bevelThickness: 0.004, bevelSize: K.charm === "star" ? 0.004 : 0.0015, bevelSegments: 1 }); g.translate(0, 0, -0.006); var m = put(g, K.charm === "star" ? 0xffd45e : 0xe0431f, 0.45, K.charm === "star" ? 0.7 : 0.1);
    if (K.charm === "leaf") { m.rotation.z = PI; put(new T.CylinderGeometry(0.003, 0.003, 0.05, 5), 0x7a3a1a, 0.8).position.y = 0.035; }
  };
  /** 換成玩家選的椅子（每張只建一次）；載入失敗或不認識的 id 用原木釣魚椅 */
  P.loadChair = function (id) {
    var self = this, T = this.o.THREE, D = NS.Chairs, def = D[id]; if (!def || !def.shop || def.build && !NS.ChairModels) { id = CFG.chair; def = D[id]; }
    var use = function (m) { while (self.chair.children.length) self.chair.remove(self.chair.children[0]); self.chair.add(m); self.chairDef = def; };
    var c = this.chairs[id] || (this.chairs[id] = def.build ? Promise.resolve(NS.ChairModels.build(T, id)) : new Promise(function (ok, no) { new T.GLTFLoader().load(self.o.base + def.glb, function (gl) { gl.scene.traverse(function (m) { if (m.isMesh) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; } }); gl.scene.rotation.y = def.rotY || 0; ok(gl.scene); }, null, no); }));
    return c.then(use, function (e) { delete self.chairs[id]; throw e; });
  };

  /* ---------- 流程 ---------- */
  P.say = function (t) { if (this.o.toast) this.o.toast(t); };
  P.key = function () { return this.o.keyText ? this.o.keyText() : "技能鈕"; };
  /** 角色前方找水面：先找正前方，再往左右各 60 度 */
  P.findWater = function () {
    var C = this.o.player.controller, y0 = C.pos.y, f = this.o.waterAt, D = [0, 0.26, -0.26, 0.52, -0.52, 0.8, -0.8, 1.05, -1.05], best = null;
    if (f) for (var i = 0; i < D.length && !best; i++) for (var r = CFG.reach[1]; r >= CFG.reach[0]; r -= 0.4) {
      var a = C.yaw + D[i], x = C.pos.x + Math.sin(a) * r, z = C.pos.z + Math.cos(a) * r, y = f(x, z); if (y == null || y > y0 + 0.65 || y < y0 - 2.5) continue;
      var x2 = C.pos.x + Math.sin(a) * (r + 0.4), z2 = C.pos.z + Math.cos(a) * (r + 0.4); if (f(x2, z2) == null) continue;      // 浮標離岸邊至少 0.4 m
      best = { x: x, y: y, z: z, yaw: a }; break;
    }
    return best;
  };
  P.use = function () {
    var self = this, pl = this.o.player;
    if (this.active) { this.press(); return Promise.resolve(0.2); }
    if (this.loading) return Promise.resolve(0.2);
    if (pl.sm.state !== "IDLE") { this.say("先停下來再釣魚"); return Promise.resolve(0.2); }
    var spot = this.findWater(); if (!spot) { this.say("這裡沒有水面。走到池塘或河邊、面向水，就能釣魚"); return Promise.resolve(0.2); }
    this.build(); this.loading = true; var rig = pl.rig;
    return Promise.all([this.o.loadClip("sit"), this.o.loadClip("fishCast"), this.loadChair(NS.chairOf ? NS.chairOf() : "")]).then(function (r) {
      self.loading = false; if (pl.rig !== rig || pl.sm.state !== "IDLE") return 0.2;
      self.begin(spot, r[0], r[1]); return 0.2;
    }, function (e) { self.loading = false; throw e; });
  };
  P.begin = function (spot, sit, cast) {
    var pl = this.o.player, C = pl.controller, L = pl.lib.clips, rig = pl.rig;
    var gear = this.gear(); this.setRod(gear.rod); this.ate = null;
    this.active = true; this.spot = spot; this.place = this.o.placeAt ? this.o.placeAt(spot.x, spot.z) : "pond"; this.rig = rig; this.yaw = spot.yaw; C.yaw = C.targetYaw = spot.yaw; C.vel.x = C.vel.z = 0;
    function own(n, c) { if (!L[n] || L[n].__of !== c) { delete pl.anim.actions[n]; L[n] = new pl.anim.THREE.AnimationClip(n, c.duration, c.tracks); L[n].__of = c; } }
    own("fish_sit", sit); own("fish_cast", cast);            // 用自己的名稱，動作播完不會被當成一般預覽而回到待機
    if (pl.anim.stopUpper) pl.anim.stopUpper(0.15);
    this.sit.begin(this.chairDef);                          // 要在換動作之前：記下站著時腳掌的方向
    var a = pl.anim.play("fish_sit", { fade: 0.25, once: true, restart: true, timeScale: CFG.sit.speed }); a.time = CFG.sit.from;
    var cm = this.o.cam && this.o.cam(); if (cm) { var to = this.yaw + PI + 0.75, dy = Math.atan2(Math.sin(to - cm.yaw), Math.cos(to - cm.yaw)); this.cam0 = cm.yaw; this.camD = dy; }   // 鏡頭轉到側後方：看得到角色、釣竿和浮標
    this.g.visible = true; var S = this.sit, hz = NS.SitPose.hipZ(this.chairDef, S.legs, S.s); this.chair.position.set(C.pos.x - Math.sin(this.yaw) * hz, C.pos.y, C.pos.z - Math.cos(this.yaw) * hz); this.chair.rotation.y = this.yaw; S.place(this.chair.position.x, C.pos.y, this.chair.position.z, this.yaw); this.popChair(0.001);
    this.sitDur = (sit.duration - CFG.sit.from) / CFG.sit.speed; this.out = 0; this.closing = false; this.ct = CFG.cast.from; this.bend = 0; this.fishK = null; this.setState("sit");
    var pn = w.MFFishes.places[this.place]; this.say("🎣 " + (pn ? "在" + pn : "坐下") + "釣魚" + (gear.bait ? "（" + gear.bait.name + " ×" + gear.left + "）" : "") + "；移動就會收起椅子");
  };
  P.popChair = function (k) { var s = this.sit.s; k = Math.max(0.001, k); this.chair.scale.set(s[0] * k, s[1] * k, s[2] * k); };
  P.rodNote = function () { var n = this.rodLeft; return n == null || n > 10 ? "" : n ? "・" + this.rodDef.name + "還能釣 " + n + " 次" : "・" + this.rodDef.name + "用到壞了，換回竹釣竿"; };
  /** 玩家選的釣竿、正在用的魚餌（沒有就是 null） */
  P.gear = function () { var g = NS.fishGear ? NS.fishGear() : null, b = g && w.MFGear.baits[g.bait]; return { rod: g ? g.rod : "", baitId: b ? g.bait : "", bait: b || null, left: g ? g.left : 0 }; };
  /** 這次等魚用哪種魚餌；浮標跟著換顏色 */
  P.hang = function () {
    var g = this.gear(), out = this.ate && !this.ate.left && !g.bait ? this.ate.name : ""; this.bait = g.bait; this.baitId = g.baitId; this.ate = null; this.setRod(g.rod);
    this.bobM.color.set(this.bait ? this.bait.bob : 0xd8342b).convertSRGBToLinear(); return out;
  };
  P.setState = function (s) {
    this.state = s; this.t = 0; var pl = this.o.player;
    if (s === "cast") { this.ct = CFG.cast.from; var a = pl.anim.playUpper("fish_cast", { fade: 0.35, once: true, time: this.ct }); if (a) a.timeScale = 0; }
    cur = s === "wait" || s === "bite" ? this : null; var touch = this.key() !== "Q"; if (s !== "wait") { delete held.key; if (this.br) this.br.hideBar(); }
    if (s === "wait") { var none = this.hang(); if (none) this.say(none + "用完了，可以到商店「釣魚」補充"); this.waitT = lerp(CFG.wait[0], CFG.wait[1], Math.random()) * (this.bait && this.bait.wait || 1); this.nib = 1.8 + Math.random() * 1.2; this.fishK = this.pick(this.br ? this.br.b.n : 0); this.spawnShadows(); if (this.fishK.spark) this.say("✨ " + (this.fishK.hint || "水裡有閃著金光的影子…")); if (this.br) { this.br.start(this.spot, this.wet.bind(this), touch ? "「呼吸」" : " Q "); if (touch) { ui.btn.textContent = "呼吸"; ui.btn.hidden = false; } } }
    if (s === "bite") { if (this.bait && !(this.fishK && this.fishK.find)) this.ate = { name: this.bait.name, left: NS.eatBait ? NS.eatBait(this.baitId) : 1 };      // 魚咬鉤才用掉魚餌；漂流瓶不吃餌
      this.splash(0.6); this.face("surprised", CFG.bite); this.say((this.fishK && this.fishK.find ? "❗ 勾到東西了！快按" : "❗ 魚上鉤了！快按") + (touch && this.br ? "「收竿」" : " " + this.key())); if (touch && this.br) { ui.btn.textContent = "收竿"; ui.btn.hidden = false; } if (w.navigator.vibrate) try { w.navigator.vibrate(60); } catch (e) {} }
    if (s === "hook") {
      this.rodLeft = this.rodDef.uses && NS.useRod ? NS.useRod() : null;      // 釣竿耐久度：每次拉鉤用掉 1 次
      if (!this.fishK) this.fishK = this.pick(); this.hook = ui.hook = new Hook(this.fishK.k, null, this.rodDef.wide); ui.box.className = "mffi"; ui.box.hidden = false; ui.btn.textContent = "收竿"; ui.btn.hidden = !touch; ui.ok.style.left = this.hook.lo * 100 + "%"; ui.ok.style.width = this.hook.w * 100 + "%"; ui.pt.style.left = "0%";
      ui.h.textContent = (this.fishK.k > 0.7 ? "大傢伙！" : "") + "游標到綠色區間時，按" + (ui.btn.hidden ? " Q " : "「收竿」"); this.fx = this.fz = null; this.splash(1);
    }
    if (s !== "hook") { this.hideHook(); if (touch && this.br && (s === "wait" || s === "bite")) ui.btn.hidden = false; }
    if (s === "pull") { if (!this.fishK) this.fishK = this.pick(); this.pullA = this.bob.position.clone(); this.splash(1); }
    if (s === "show") { if (this.br && !this.fishK.find) this.br.reset(); this.face("happy", CFG.show); if (this.fishK.find) return this.gotFind(this.fishK.find); var got = NS.onFish ? NS.onFish(this.fishK) : ""; this.say("🐟 釣到" + this.fishK.name + "，" + this.fishK.cm + " 公分！" + got + (this.ate && NS.eatBait ? (this.ate.left ? "・" + this.ate.name + "剩 " + this.ate.left : "・" + this.ate.name + "用完了") : "") + this.rodNote()); }
  };
  P.hideHook = function () { if (ui) { ui.box.hidden = ui.btn.hidden = true; ui.hook = null; } };
  P.shadowLen = function (cm) { var S = CFG.shadow; return lerp(S.len[0], S.len[1], Math.pow(c01((cm - 3) / 85), 0.6)) * (this.o.rim ? 1.5 : 1); };
  /** 等魚時：1 條真正會上鉤的魚影＋幾條陪游的；大小就是等一下釣到的魚 */
  P.spawnShadows = function () {
    var self = this, sp = this.spot, S = CFG.shadow, n = S.mates[0] + Math.floor(Math.random() * (S.mates[1] - S.mates[0] + 1)), L = function (cm) { return self.shadowLen(cm); };
    this.shadows.forEach(function (f, i) {
      f.on = i <= n; f.main = i === 0; f.flee = 0; f.len = L(i ? 8 + Math.random() * 22 : self.fishK.cm); f.find = i ? null : self.fishK.find; if (f.find) { f.len = 0.5; f.gold = f.find !== "bottle"; } f.gold = !i && self.fishK.spark; f.a = 0; f.v = 0.3; f.ph = Math.random() * 6; f.wt = 0;
      var a = Math.random() * 6.28, d = 0.9 + Math.random() * 0.6, k; for (k = 0; k < 8; k++, a += 0.8) { f.x = sp.x + Math.sin(a) * d; f.z = sp.z + Math.cos(a) * d; if (self.wet(f.x, f.z) != null) break; } if (k === 8) { f.x = sp.x; f.z = sp.z; } f.h = a + PI / 2;
    });
  };
  /** 靜心呼吸：魚群跟著靠近散開；開花時多來一條魚，並重新決定會上鉤的魚（只會更好，不會變差） */
  P.breathe = function (dt) {
    var e = this.br.update(dt, true, breathing()), b = this.br.b; if (e === "in" && this.waitT < 3) this.waitT = 3;
    if (e === "bloom") {
      this.ripT = 0; this.ripK = 0.9; this.face("happy", 1.4); if (w.navigator.vibrate) try { w.navigator.vibrate(25); } catch (x) {}
      var old = this.fishK, sp = this.spot; if (!old.find) { var nw = this.pick(b.n); if (nw.rar < old.rar || nw.rar === old.rar && nw.cm < old.cm) nw = old; this.fishK = nw; this.sizeFish(nw); var m = this.shadows[0]; m.len = this.shadowLen(nw.cm); m.gold = nw.spark; if (nw.spark && !old.spark) this.say("✨ " + (nw.hint || "水裡有閃著金光的影子…")); }
      var f = this.shadows.filter(function (q) { return !q.on; })[0]; if (f) { var a = Math.random() * 6.28, d = 1.7, y = null; for (; d > 0.4; d -= 0.2) { y = this.wet(sp.x + Math.sin(a) * d, sp.z + Math.cos(a) * d); if (y != null) break; } f.on = true; f.main = f.gold = false; f.find = null; f.flee = 0; f.a = 0; f.v = 0.3; f.wt = 0; f.ph = a; f.h = a + PI; f.len = this.shadowLen(10 + Math.random() * 20); f.x = sp.x + Math.sin(a) * d; f.z = sp.z + Math.cos(a) * d; }
    }
    if (e === "end" || e === "bloom" && b.done) { this.waitT = e === "end" ? CFG.shadow.near + 0.2 : 3.2; this.nib = 9; }
    return b.busy();
  };
  P.wet = function (x, z) { return this.o.waterAt ? this.o.waterAt(x, z) : this.spot.y; };
  P.fleeShadows = function () { this.shadows.forEach(function (f) { if (f.on && !f.flee) { f.flee = 0.001; f.h += (Math.random() - 0.5) * 1.5; } }); };
  P.moveShadows = function (dt, s) {
    var self = this, sp = this.spot, bob = this.bob.position, gold = null;
    this.shadows.forEach(function (f, i) {
      if (!f.on) { f.m.visible = false; return; }
      var tx, tz, v = 0.32, turn = 2.6, stop = 0, show = self.o.rim ? 0.92 : CFG.shadow.dark;
      if (s === "show" || s === "pull" || s === "cast") { if (f.main && s !== "cast") { f.on = false; f.m.visible = false; return; } if (!f.flee) f.flee = 0.001; }
      if (f.flee) { f.flee += dt; tx = f.x + Math.sin(f.h); tz = f.z + Math.cos(f.h); v = 1.5; show = 0; if (f.flee > 0.8) { f.on = false; f.m.visible = false; return; } }
      else if (f.main && !self.calm && (s === "bite" || s === "hook" || s === "wait" && (self.waitT < CFG.shadow.near || self.nib < 1.0 && self.waitT > 1.6))) { tx = bob.x; tz = bob.z; v = 1.0; turn = 7; stop = f.len * 0.46; }       // 靠近浮標：試探、咬鉤
      else if (self.calm) { var bv = self.br.b.v, ca = i * 2.399 + self.T * 0.55, cr = lerp(1.35, 0.55, c01(bv)) * (self.o.rim ? 1.35 : 1); tx = sp.x + Math.sin(ca) * cr; tz = sp.z + Math.cos(ca) * cr; v = 0.85; turn = 4.5; }      // 跟著呼吸：吸氣靠近、吐氣散開，繞著浮標游
      else { f.wt -= dt; if (f.wt <= 0 || f.tx == null) { f.wt = 1.4 + Math.random() * 1.6; var a = Math.random() * 6.28, d = (f.main ? 0.55 : 0.8) + Math.random() * 0.7; f.tx = sp.x + Math.sin(a) * d; f.tz = sp.z + Math.cos(a) * d; } tx = f.tx; tz = f.tz; }
      var dx = tx - f.x, dz = tz - f.z, ds = Math.hypot(dx, dz), want = Math.atan2(dx, dz), dh = Math.atan2(Math.sin(want - f.h), Math.cos(want - f.h)); if (ds > 0.03) f.h += Math.max(-turn * dt, Math.min(turn * dt, dh));
      if (stop) v *= c01((ds - stop) * 5) * (Math.abs(dh) > 1.2 ? 0.35 : 1); f.v += (v - f.v) * Math.min(1, dt * 6);
      if (stop && (s === "bite" || s === "hook")) { var kk = Math.min(1, dt * 9); f.x = lerp(f.x, bob.x - Math.sin(f.h) * stop, kk); f.z = lerp(f.z, bob.z - Math.cos(f.h) * stop, kk); f.v = 0.9; }   // 咬住了：跟著浮標拉扯
      else { var nx = f.x + Math.sin(f.h) * f.v * dt, nz = f.z + Math.cos(f.h) * f.v * dt; if (self.wet(nx + Math.sin(f.h) * f.len * 0.5, nz + Math.cos(f.h) * f.len * 0.5) != null) { f.x = nx; f.z = nz; } else { f.wt = 0; f.h += dt * 4; } }   // 不游到岸上
      f.a += (show - f.a) * Math.min(1, dt * (f.flee ? 5 : 2)); f.ph += dt * (4 + f.v * 11);
      var y = self.wet(f.x, f.z); if (y == null) y = sp.y; f.m.visible = true; f.m.position.set(f.x, y + 0.008, f.z); f.m.rotation.y = f.h; f.m.material.opacity = f.a;
      var p = f.m.geometry.attributes.position, w2 = f.len * 0.27; for (var j = 0; j < SHN; j++) { var u = j / (SHN - 1), off = Math.sin(f.ph - (1 - u) * 3.2) * f.len * 0.13 * Math.pow(1 - u, 1.4); p.setXYZ(j * 2, off - w2, 0, (u - 0.5) * f.len); p.setXYZ(j * 2 + 1, off + w2, 0, (u - 0.5) * f.len); } p.needsUpdate = true;
      if (f.find) {                                        // 驚喜物沒有魚影：漂流瓶橫躺在水面漂、星光碎片只看得到水裡的光
        f.m.visible = false; if (f.find === "bottle") { self.showFish("bottle"); var B = self.fish; B.visible = f.a > 0.05; B.position.set(f.x, y + 0.03 + Math.sin(self.T * 2.3) * 0.012, f.z); B.rotation.set(PI / 2 - 0.22 + Math.sin(self.T * 1.9) * 0.08, f.h * 0.35, 0); }
      }
      if (f.gold) gold = f;
    });
    this.sparks.forEach(function (k, i) { k.visible = !!gold; if (!gold) return; var t = self.T * 1.7 + i * 1.05, u = t % 1, a = i * 2.4 + Math.floor(t) * 1.7, r = gold.len * 0.42; k.position.set(gold.m.position.x + Math.sin(a) * r, gold.m.position.y + 0.02 + u * 0.12, gold.m.position.z + Math.cos(a) * r); k.scale.setScalar((self.o.rim ? 0.28 : 0.2) * Math.sin(u * PI)); });
  };
  P.face = function (n, sec) { var f = this.rig && this.rig.__face; if (f) f.play(n, sec); };
  /** 依地點決定下一條魚 */
  P.pick = function (calm) {                               // calm：靜心開了幾朵蓮花
    var fd = calm ? null : this.pickFind(); if (fd) return fd;
    var L = w.MFFishes.at(this.place || "pond", !!(this.o.night && this.o.night())), sum = 0, r, i = 0; if (calm) { if (calm >= 5) { var R = L.filter(function (q) { return q.f.rar >= 3; }); if (R.length) L = R; } L.forEach(function (q) { q.w *= q.f.rar >= 3 ? 1 + 0.6 * calm : q.f.rar === 1 ? 1 - 0.12 * calm : 1; }); } if (this.bait) this.lure(L); L.forEach(function (f) { sum += f.w; }); r = Math.random() * sum; while (i < L.length - 1 && r >= L[i].w) { r -= L[i].w; i++; }
    var f = L[i].f, cm = Math.max(f.cm[0], Math.round(lerp(f.cm[0], f.cm[1], Math.pow(Math.random(), 1.5))));
    this.sizeFish({ cm: cm });
    return { id: f.id, key: f.key, rar: f.rar, name: f.name, cm: cm, spark: !!f.spark, hint: f.hint, k: c01(0.55 * Math.pow(c01((cm - 5) / 80), 0.7) + [0, 0.1, 0.25, 0.7][f.rar - 1]) };   // k：越大、越稀有越難拉
  };
  /** 魚餌：稀有以上的機率變成 rare 倍（最高 rareMax），其中傳說魚的比重再乘 top */
  P.lure = function (L) {
    var b = this.bait, hi = 0, lo = 0, p, q; L.forEach(function (x) { if (x.f.rar >= 4) x.w *= b.top || 1; if (x.f.rar >= 3) hi += x.w; else lo += x.w; }); if (!hi || !lo) return;
    var h0 = 0; L.forEach(function (x) { if (x.f.rar >= 3) h0 += x.f.rar >= 4 ? x.w / (b.top || 1) : x.w; });
    p = h0 / (h0 + lo); q = Math.max(p, Math.min(w.MFGear.rareMax, p * b.rare)); L.forEach(function (x) { x.w *= x.f.rar >= 3 ? q / hi : (1 - q) / lo; });
  };
  /** 偶爾不是魚：漂流瓶、星光碎片（每天有上限，到了就不再出現） */
  P.pickFind = function () {
    var r = Math.random(), F = NS.FishingFinds && w.MFFishes.finds || []; for (var i = 0; i < F.length; i++) { if (r < F[i].p) { if (NS.findLeft && !NS.findLeft(F[i].key)) return null; this.fish.scale.setScalar(F[i].key === "bottle" ? 0.36 : 0.26); return { find: F[i].key, id: F[i].key, name: F[i].name, cm: 0, spark: true, hint: F[i].hint, k: 0.1 }; } r -= F[i].p; }
    return null;
  };
  /** 撈起驚喜物：放進背包；漂流瓶稍後打開小語卡片 */
  P.gotFind = function (key) {
    var r = NS.onFind ? NS.onFind(key) : null, W = w.MFFishes.words;
    if (key === "bottle") {
      this.say("🍾 撈到一個漂流瓶！裡面有一張紙條"); var i = Math.floor(Math.random() * W.length);
      this.note = r ? { title: "漂流瓶小語　" + r.no + "／" + r.total, text: r.text, note: r.gift ? "這句看過了，瓶子裡還附了 1 個星光碎片" : "已收進圖鑑（" + r.got + "／" + r.total + "）" } : { title: "漂流瓶小語　" + (i + 1) + "／" + W.length, text: W[i], note: NS.PRACTICE ? "練習模式，不計入圖鑑" : "從主畫面進入才能收進圖鑑" };
    } else this.say("✨ 撈到星光碎片" + (r ? " ×" + r.n + "！已放進背包" : NS.PRACTICE ? "（練習模式，不放進背包）" : "！從主畫面進入才能放進背包"));
  };
  P.openNote = function () { var n = this.note; this.note = null; if (n) NS.FishingFinds.card(n); };
  P.sizeFish = function (k) { this.fish.scale.setScalar(0.13 + 0.4 * Math.pow(c01(k.cm / 100), 0.7)); };
  P.showFish = function (id) {
    if (this.fishOn === id) return; var m = this.fishM[id], f = w.MFFishes.by(id), F = this.fish; if (!m) m = this.fishM[id] = f ? NS.FishModels.build(this.o.THREE, f.m) : { group: NS.FishingFinds.build(this.o.THREE, id), tail: null };
    while (F.children.length) F.remove(F.children[0]); F.add(m.group); this.tail = m.tail; this.fishOn = id;
  };
  /** 釣魚中按技能鈕 */
  P.press = function () {
    if (this.state === "bite") return this.setState("hook");
    if (this.state === "wait" && !this.br) this.say("浮標還沒動，等魚咬住再收竿");
  };
  P.splash = function (k) {
    var b = this.bob.position; this.ripT = 0; this.ripK = k;
    this.drops.forEach(function (d, i) { if (i > 10 * k) return; var a = i / 10 * 6.28 + Math.random(); d.t = 0; d.m.visible = true; d.m.position.copy(b); d.v.set(Math.cos(a) * 0.5 * k, 1.1 + Math.random() * 0.9 * k, Math.sin(a) * 0.5 * k); });
  };
  /** 結束：站起來、椅子收小消失 */
  P.end = function () {
    if (!this.active) return; if (this.note) this.openNote(); this.active = false; this.closing = true; cur = null; held = {}; if (this.br) this.br.hide(); this.calm = false; this.hideHook(); this.out = 0; this.camD = null; this.camP = 0;
    var pl = this.o.player, rig = this.rig; this.sit.end(0.28);
    if (pl.rig === rig) { if (pl.anim.upperName === "fish_cast") pl.anim.stopUpper(0.25); if (pl.anim.cur === "fish_sit" && pl.sm.state === "IDLE") pl.anim.play("idle", { fade: 0.35 }); var f = rig.__face; if (f && f.timed) f.set("normal"); }
    this.rod.visible = this.reel.visible = this.charm.visible = this.line.visible = this.bob.visible = this.fish.visible = false; this.shadows.concat().forEach(function (f) { f.on = false; f.m.visible = false; }); this.sparks.forEach(function (k) { k.visible = false; }); this.drops.forEach(function (d) { d.m.visible = false; }); this.rings.forEach(function (m) { m.material.opacity = 0; });
  };

  /* ---------- 每格 ---------- */
  P.update = function (dt) {
    if (!this.active && !this.closing) return;
    var pl = this.o.player, C = pl.controller, rig = this.rig, k;
    if (this.closing) {
      this.out += dt; k = c01(this.out / 0.28); this.popChair(1 - ease(k)); this.sit.update(dt);
      if (k >= 1) { this.closing = false; this.g.visible = false; } return;
    }
    if (pl.rig !== rig || pl.sm.state !== "IDLE" || pl.anim.cur !== "fish_sit") return this.end();      // 移動、跳躍、受擊、換角色、改放別的技能
    this.t += dt; this.T = (this.T || 0) + dt; C.yaw = C.targetYaw = this.yaw;
    var s = this.state, t = this.t, a = pl.anim.upperName === "fish_cast" ? pl.anim.upperAction : null, H = CFG.cast, pitch, want = 0.1, sp = this.spot, bob = this.bob;
    // 椅子、水池彈出來；身體跟著坐到椅面
    if (s === "sit") { if (this.o.cam && this.camD != null) { var ck = ease(t / 1.1), cp = this.camP || 0; this.o.cam().yaw += this.camD * (ck - cp); this.camP = ck >= 1 ? 0 : ck; if (ck >= 1) this.camD = null; }
      k = c01(t / 0.35); var pop = 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2); this.popChair(pop); this.sit.update(dt, ease((t / this.sitDur - 0.2) / 0.6)); if (t >= this.sitDur + 0.1) { this.setState("cast"); s = "cast"; t = 0; } }
    else this.sit.update(dt, 1);
    var show = s !== "sit" || t > this.sitDur * 0.75; this.rod.visible = this.reel.visible = this.charm.visible = show; this.line.visible = this.bob.visible = s !== "sit"; this.fish.visible = false;
    if (s === "cast") {
      this.ct = Math.min(H.hold, this.ct + dt * H.speed * (this.ct > 2.2 && this.ct < H.release ? 1.5 : 1)); pitch = keys(PITCH, this.ct); want = this.ct > 1.9 && this.ct < H.release ? -0.22 : 0.05;
      if (this.ct >= H.hold) { this.setState("wait"); s = "wait"; t = 0; }
    }
    if (s === "sit") pitch = 52;
    if (s === "wait") {
      pitch = 34 + Math.sin(this.T * 1.3) * 1.2; this.ct = H.hold + Math.sin(this.T * 0.9) * 0.06; this.calm = !!this.br && this.breathe(dt); if (!this.calm) { this.waitT -= dt; this.nib -= dt; }
      if (this.nib < 0 && this.waitT > 1) { this.nib = 1.6 + Math.random() * 2; this.ripT = 0; this.ripK = 0.35; this.nibT = 0.3; }          // 偶爾輕輕動一下（還沒咬住）
      if (this.waitT <= 0) { this.setState("bite"); s = "bite"; t = 0; }
    }
    if (s === "bite") { pitch = 27 + Math.sin(this.T * 22) * 2; want = 0.3; if (t > CFG.bite) { this.say(this.fishK && this.fishK.find ? "漂走了，再等一下" : "魚跑掉了，再等一下"); this.fishK = null; this.setState("wait"); s = "wait"; } }
    if (s === "hook") {
      var hk = this.hook, d0 = hk.dir, r0 = hk.res, res = hk.step(dt); pitch = 34 + hk.x * 10 + Math.sin(this.T * 24) * 1.4; want = 0.36 + 0.06 * Math.sin(this.T * 9); this.ct = H.hold - 0.2;
      ui.pt.style.left = hk.x * 100 + "%"; ui.tm.style.width = Math.max(0, 1 - hk.t / CFG.hook.limit) * 100 + "%"; if (hk.dir !== d0) this.splash(0.7);
      if (hk.res && !r0) { ui.box.classList.add(hk.res === "win" ? "win" : "lose"); ui.h.textContent = hk.res === "win" ? "拉得漂亮！" : hk.res === "miss" ? "差一點點！" : "太慢了！"; if (hk.res === "win" && w.navigator.vibrate) try { w.navigator.vibrate(50); } catch (e) {} }
      if (res === "win") { this.setState("pull"); s = "pull"; t = 0; }
      else if (res) { var fk = this.fishK; this.fishK = null; this.splash(1); this.fleeShadows(); this.say((fk && fk.find ? "漂走了" : "魚溜走了") + "。沒關係，再試一次"); this.setState("cast"); s = "cast"; t = 0; pitch = keys(PITCH, this.ct); }
    }
    if (s === "pull") { k = ease(t / 0.55); pitch = lerp(27, 74, k); this.ct = lerp(H.hold, 2.35, k); want = lerp(0.42, 0.2, k); if (t > 0.75) { this.setState("show"); s = "show"; t = 0; } }
    if (s === "show") { pitch = 74 + Math.sin(this.T * 2) * 1.5; this.ct = 2.35; want = 0.16; if (this.note && t > 1.1) this.openNote(); if (t > CFG.show && !(NS.FishingFinds && NS.FishingFinds.isOpen())) { this.fishK = null; this.setState("cast"); s = "cast"; a = pl.anim.upperAction; } }
    if (a) a.time = this.ct;
    this.bend += (want - this.bend) * Math.min(1, dt * 12);
    this.drawRod(pitch); var tip = this.tip;
    // 浮標位置：甩出去畫拋物線、浮在水上、上鉤往下沉、收竿飛回來
    var T = this.o.THREE, hang = this._h || (this._h = new T.Vector3()); hang.set(tip.x, tip.y - 0.32, tip.z);
    if (s === "cast" && this.ct < H.release) { bob.position.lerp(hang, t < 0.05 ? 1 : Math.min(1, dt * 14)); this.flyA = bob.position.clone(); this.landed = false; }
    else if (s === "cast") { k = c01((this.ct - H.release) / 0.9); bob.position.set(lerp(this.flyA.x, sp.x, k), lerp(this.flyA.y, sp.y, k * k) + Math.sin(k * PI) * 0.55 * (1 - k * 0.4), lerp(this.flyA.z, sp.z, k)); if (k >= 1 && !this.landed) { this.landed = true; this.splash(0.5); } }
    else if (s === "wait") { this.nibT = Math.max(0, (this.nibT || 0) - dt); bob.position.set(sp.x, sp.y + 0.012 * Math.sin(this.T * 2.1) - (this.nibT > 0 ? 0.025 * Math.sin(this.nibT / 0.3 * PI) : 0), sp.z); }
    else if (s === "bite") { bob.position.set(sp.x + Math.sin(this.T * 17) * 0.035, sp.y - 0.05 + Math.sin(this.T * 24) * 0.02, sp.z + Math.cos(this.T * 13) * 0.035); if ((this.ripT || 0) > 0.45) { this.ripT = 0; this.ripK = 0.8; } }
    else if (s === "hook") {   // 魚跟著游標左右衝（不會衝到岸上）
      var sy2 = Math.sin(this.yaw), cy2 = Math.cos(this.yaw), lat = (0.5 - this.hook.x) * 1.2, nx = sp.x - sy2 * 0.2 + cy2 * lat, nz = sp.z - cy2 * 0.2 - sy2 * lat;
      if (!this.o.waterAt || this.o.waterAt(nx, nz) != null) { this.fx = nx; this.fz = nz; } if (this.fx == null) { this.fx = sp.x; this.fz = sp.z; }
      bob.position.set(lerp(bob.position.x, this.fx, Math.min(1, dt * 10)), sp.y - 0.04 + Math.sin(this.T * 21) * 0.025, lerp(bob.position.z, this.fz, Math.min(1, dt * 10))); if ((this.ripT || 0) > 0.4) { this.ripT = 0; this.ripK = 0.7; }
    }
    else if (s === "pull" || s === "show") {
      k = s === "pull" ? ease(t / 0.75) : 1; var L = 0.36; hang.y = tip.y - L; if (s === "show") { hang.x += Math.sin(this.T * 3.1) * 0.05 * Math.exp(-t * 0.5); hang.z += Math.cos(this.T * 2.6) * 0.04 * Math.exp(-t * 0.5); }
      var pa = this.pullA || sp; bob.position.set(lerp(pa.x, hang.x, k), lerp(pa.y, hang.y, k) + Math.sin(k * PI) * 0.25, lerp(pa.z, hang.z, k));
      this.showFish(this.fishK.id); var F = this.fish, sc = F.scale.x; F.visible = true; F.position.copy(bob.position); F.position.y -= 0.05 + sc * 0.5; F.rotation.set(Math.sin(this.T * 14) * 0.12 * (s === "show" ? Math.exp(-t * 0.7) : 1), this.yaw - 0.82 + Math.sin(this.T * 2.2) * 0.35, Math.sin(this.T * 18) * 0.22 * (s === "show" ? Math.exp(-t * 0.6) : 1)); if (this.tail) this.tail.rotation.z = Math.sin(this.T * 16) * 0.35;
    }
    if (s !== "wait") { this.calm = false; if (this.br) this.br.update(dt, false, false); }
    this.moveShadows(dt, s);
    this.drawLine(tip, bob.position, s === "wait" ? 0.12 : s === "cast" && this.ct >= H.release ? 0.06 : 0);
    // 水波、水花
    this.ripT = (this.ripT == null ? 9 : this.ripT) + dt; for (var i = 0; i < 3; i++) { var q = (this.ripT - i * 0.18) / 1.3, m = this.rings[i]; if (q <= 0 || q >= 1) { m.material.opacity = 0; continue; } m.position.set(s === "hook" ? bob.position.x : sp.x, sp.y + 0.012, s === "hook" ? bob.position.z : sp.z); m.scale.setScalar(0.06 + q * (0.35 + 0.65 * this.ripK)); m.material.opacity = (1 - q) * 0.7 * (0.4 + 0.6 * this.ripK); }
    this.drops.forEach(function (d) { if (!d.m.visible) return; d.t += dt; d.v.y -= 6 * dt; d.m.position.addScaledVector(d.v, dt); if (d.t > 0.1 && d.m.position.y < sp.y) d.m.visible = false; });
  };

  /** 釣竿：從兩手之間伸出去，依 bend 往下（或往後）彎 */
  P.drawRod = function (pitch) {
    var T = this.o.THREE, B = this.rig.bones, V = this._v || (this._v = [0, 1, 2, 3, 4, 5].map(function () { return new T.Vector3(); })), r = V[0], l = V[1], d = V[2], n = V[3], sd = V[4], c = V[5];
    B.RightHand.updateWorldMatrix(true, false); B.LeftHand.updateWorldMatrix(true, false); r.setFromMatrixPosition(B.RightHand.matrixWorld); l.setFromMatrixPosition(B.LeftHand.matrixWorld);
    var p = pitch * PI / 180, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw); d.set(sy * Math.cos(p), Math.sin(p), cy * Math.cos(p)); n.set(-sy * Math.sin(p), Math.cos(p), -cy * Math.sin(p)); sd.set(cy, 0, -sy);
    r.lerp(l, 0.4).addScaledVector(d, -0.16); r.x += sy * 0.03; r.z += cy * 0.03;                                       // 握把尾端
    var SEG = this.rodN[0], SID = this.rodN[1], A = this.rod.geometry.attributes, L = CFG.rod, fat = this.rodDef.look.fat || 1;
    for (var i = 0; i <= SEG; i++) {
      var u = i / SEG, rad = lerp(0.017, 0.0045, Math.pow(u, 0.7)) * fat * (i === 5 || i === 12 || i === 18 ? 1.25 : 1); c.copy(r).addScaledVector(d, u * L * (1 - 0.18 * Math.abs(this.bend) * u)).addScaledVector(n, -this.bend * L * u * u * u);
      for (var j = 0; j < SID; j++) { var a = j / SID * PI * 2, x = Math.cos(a), y = Math.sin(a), q = i * SID + j; A.position.setXYZ(q, c.x + (sd.x * x + n.x * y) * rad, c.y + (sd.y * x + n.y * y) * rad, c.z + (sd.z * x + n.z * y) * rad); A.normal.setXYZ(q, sd.x * x + n.x * y, sd.y * x + n.y * y, sd.z * x + n.z * y); }
    }
    A.position.needsUpdate = A.normal.needsUpdate = true; this.tip = this.tip || new T.Vector3(); this.tip.copy(c);
    this.charm.position.set(c.x + (r.x - c.x) * 0.02, c.y - 0.05, c.z + (r.z - c.z) * 0.02); this.charm.rotation.set(0, this.yaw + PI / 2 + Math.sin((this.T || 0) * 1.1) * 0.5, Math.sin((this.T || 0) * 1.7) * 0.18);
    this.reel.position.copy(r).addScaledVector(d, 0.26).addScaledVector(n, -0.04); this.reel.rotation.y = this.yaw;
  };
  P.drawLine = function (a, b, sag) {
    var p = this.line.geometry.attributes.position, h = 0.0035, sx = Math.cos(this.yaw) * h, sz = -Math.sin(this.yaw) * h;
    for (var i = 0; i < 20; i++) { var u = i / 19, x = lerp(a.x, b.x, u), y = lerp(a.y, b.y + 0.07, u) - Math.sin(u * PI) * sag, z = lerp(a.z, b.z, u), q = i * 4; p.setXYZ(q, x, y - h, z); p.setXYZ(q + 1, x, y + h, z); p.setXYZ(q + 2, x - sx, y, z - sz); p.setXYZ(q + 3, x + sx, y, z + sz); }
    p.needsUpdate = true;
  };

  Fishing.Hook = Hook; Fishing.CFG = CFG;
  NS.Fishing = Fishing;
})(window);
