/*!
 * Fishing — 生活技能 1「釣魚」：放下釣魚椅 → 坐下 → 甩竿 → 等魚 → 上鉤 → 收竿（練習場、3D 學院共用）
 *
 *   var fs = new MFChar.Fishing({ THREE, scene, player, base, loadSrc, waterAt, groundAt, practice, toast, keyText });
 *   fs.use()        按技能鈕：還沒坐下＝開始釣魚；魚上鉤時＝開始拉扯（之後按住＝收線、放開＝鬆線）；其他時候＝提醒。回傳 Promise<秒>（給 SkillCaster）
 *   fs.update(dt)   每格呼叫（在角色動作更新之後）
 *   fs.active       正在釣魚；移動、跳躍、受擊、改放別的技能就結束，椅子收起來
 *
 *   cam() → 鏡頭物件（有 yaw），選填：坐下時轉到側後方，之後玩家可以自己轉
 *   waterAt(x, z) → 水面高度或 null。practice＝true：附近沒有水時，在前方出現一個練習用小水池
 *   動作：動作庫「坐下」（下半身）＋「甩竿釣魚」（上半身，時間由程式控制，所以能停在持竿、也能倒著播當作拉竿）
 *   釣竿、釣線、浮標、魚都是程式建模；椅子資料在 chairs.js、坐姿在 SitPose.js
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, PI = Math.PI;
  // 數值集中在這裡調整（秒、公尺）
  var CFG = {
    chair: "fishing",                                    // 用哪張椅子（character/chairs.js）；坐姿與防穿圖由 SitPose 計算
    sit: { from: 0.95, speed: 1.35 },                    // 「坐下」從第幾秒開始播（前面是站著等）
    cast: { from: 0.55, release: 2.75, hold: 4.3, speed: 1.35 },   // 「甩竿釣魚」：起手、放線、停住持竿的時間點
    wait: [4, 9], bite: 2.2, show: 2.8,                  // 等魚、上鉤後可收竿、展示魚的時間
    // 拉扯：線的張力 0～1，留在綠色區才會把魚拉近；魚越大（k 0～1）綠色區越窄、掙扎越用力
    fight: { hold: 0.55, loose: 0.55, lo: 0.3, wide: [0.46, 0.34], surge: [0.3, 0.62], surgeT: [0.6, 1.2], rest: [1.5, 2.6], time: [4.2, 6.6], back: 0.06, snap: 0.6, slip: 2.2, grace: 0.9 },
    reach: [1.7, 4.6], rod: 1.35, pond: 1.05
  };
  // 會釣到的魚：[名稱, 身體色, 肚子色, 最小公分, 最大公分, 機率, 背包道具 id（bag/bag.js）]
  var FISH = [["鯽魚", 0x8d9a86, 0xe6e2c8, 12, 24, 40, "f_crucian"], ["鱒魚", 0x6f8f7a, 0xf0c9b0, 20, 42, 28, "f_trout"], ["錦鯉", 0xf07a35, 0xfff4e6, 25, 55, 22, "f_koi"], ["黃金魚", 0xf3bf32, 0xfff2b8, 15, 30, 10, "f_gold"]];
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function ease(x) { x = c01(x); return x * x * (3 - 2 * x); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function keys(K, t) { for (var i = 1; i < K.length; i++) if (t < K[i][0]) return lerp(K[i - 1][1], K[i][1], ease((t - K[i - 1][0]) / (K[i][0] - K[i - 1][0]))); return K[K.length - 1][1]; }
  // 甩竿時釣竿的仰角（度，90＝直立、超過 90＝往後）：對應「甩竿釣魚」的時間（秒）
  var PITCH = [[0.5, 52], [1.2, 80], [1.9, 128], [2.35, 118], [2.75, 38], [3.1, 24], [4.3, 34]];

  function Fishing(o) { this.o = o; this.active = false; this.state = ""; this.t = 0; this.g = null; }
  var P = Fishing.prototype;

  /* ---------- 拉扯小遊戲（只算數字，畫面在 update） ---------- */
  function Fight(k, rnd) { this.k = c01(k); this.r = rnd || Math.random; this.x = 0.45; this.p = 0.1; this.t = 0; this.hi = CFG.fight.lo + lerp(CFG.fight.wide[0], CFG.fight.wide[1], this.k); this.on = false; this.left = 1.2; this.over = this.under = 0; this.side = 1; }
  /** 走一格；hold＝按住收線。回傳 ""（繼續）、"win"、"snap"（線斷）、"slip"（脫鉤） */
  Fight.prototype.step = function (dt, hold) {
    var F = CFG.fight, R = this.r; this.t += dt; this.left -= dt;
    if (this.left <= 0) { this.on = !this.on; this.left = this.on ? lerp(F.surgeT[0], F.surgeT[1], R()) : lerp(F.rest[0], F.rest[1], R()); if (this.on) this.side = R() < 0.5 ? -1 : 1; }
    this.x = c01(this.x + ((hold ? F.hold : -F.loose) + (this.on ? lerp(F.surge[0], F.surge[1], this.k) : 0)) * dt);
    this.zone = this.x < F.lo ? -1 : this.x > this.hi ? 1 : 0;
    this.p = c01(this.p + (this.zone === 0 ? 1 / lerp(F.time[0], F.time[1], this.k) : this.zone > 0 ? 0.03 : -F.back) * dt);
    var safe = this.t < F.grace; this.over = this.x >= 0.995 && !safe ? this.over + dt : 0; this.under = this.x <= 0.005 && !safe ? this.under + dt : 0;
    return this.p >= 1 ? "win" : this.over > F.snap ? "snap" : this.under > F.slip ? "slip" : "";
  };

  /* ---------- 拉扯介面：張力條、進度、收線鈕 ---------- */
  var ui = null, held = {};
  function holding() { for (var k in held) if (held[k]) return true; return false; }
  function buildUI() {
    var d = w.document, st = d.createElement("style"); st.textContent =
      ".mffi{position:fixed;left:50%;bottom:calc(118px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:60;width:min(420px,56vw);padding:10px 14px 12px;border-radius:16px;background:rgba(8,20,44,.82);color:#fff;font:600 14px/1.4 system-ui,sans-serif;text-align:center;user-select:none;-webkit-user-select:none;touch-action:none;cursor:pointer}.mffi[hidden],.mffi-b[hidden]{display:none}" +
      ".mffi .h{min-height:20px;margin-bottom:8px}.mffi.warn .h{color:#ffd45e}.mffi.red .h{color:#ff9c8f}" +
      ".mffi .bar{position:relative;height:20px;border-radius:10px;background:linear-gradient(90deg,#3f6f9e,#3f6f9e 30%,#b8543f 76%,#e2382a)}.mffi .ok{position:absolute;top:0;bottom:0;background:#43c777;box-shadow:0 0 0 2px rgba(255,255,255,.55)}" +
      ".mffi .pt{position:absolute;top:-5px;width:8px;height:30px;margin-left:-4px;border-radius:4px;background:#fff;box-shadow:0 0 0 2px #10203f,0 0 10px rgba(255,255,255,.8)}.mffi .ends{display:flex;justify-content:space-between;margin-top:5px;font-size:12px;font-weight:500;color:#cfe0f5}" +
      ".mffi .pr{position:relative;height:8px;margin-top:12px;border-radius:4px;background:rgba(255,255,255,.2)}.mffi .pr i{position:absolute;left:0;top:0;bottom:0;border-radius:4px;background:#ffd45e}.mffi .pr b{position:absolute;top:-9px;margin-left:-12px;font-size:20px;line-height:26px}" +
      ".mffi-b{position:fixed;right:calc(26px + env(safe-area-inset-right,0px));bottom:calc(26px + env(safe-area-inset-bottom,0px));z-index:61;width:132px;height:132px;border-radius:50%;border:4px solid #ffe7a6;background:#e59a2b;color:#fff;font:700 21px/1.25 system-ui,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.4);touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}.mfc-lefty .mffi-b{right:auto;left:calc(26px + env(safe-area-inset-left,0px))}.mffi-b.on{background:#43a866;transform:scale(.94)}" +
      "@media (max-height:480px){.mffi{bottom:calc(14px + env(safe-area-inset-bottom,0px));width:min(380px,44vw);padding:7px 12px 9px}.mffi .h{margin-bottom:6px}}"; d.head.appendChild(st);
    var box = d.createElement("div"); box.className = "mffi"; box.hidden = true; box.setAttribute("data-mfc-pass", ""); box.innerHTML = '<div class="h" role="status"></div><div class="bar"><div class="ok"></div><div class="pt"></div></div><div class="ends"><span>太鬆</span><span>太緊</span></div><div class="pr"><i></i><b>🐟</b></div>';
    var btn = d.createElement("button"); btn.type = "button"; btn.className = "mffi-b"; btn.hidden = true; btn.setAttribute("data-mfc-pass", ""); btn.innerHTML = "按住<br>收線"; d.body.appendChild(box); d.body.appendChild(btn);
    [box, btn].forEach(function (e) {
      e.addEventListener("pointerdown", function (v) { v.preventDefault(); v.stopPropagation(); held["p" + v.pointerId] = 1; }); e.addEventListener("contextmenu", function (v) { v.preventDefault(); });
      ["touchstart", "mousedown"].forEach(function (n) { e.addEventListener(n, function (v) { v.stopPropagation(); if (v.cancelable) v.preventDefault(); }, { passive: false }); });
    });
    ["pointerup", "pointercancel"].forEach(function (n) { w.addEventListener(n, function (v) { delete held["p" + v.pointerId]; }, true); });
    // 按鍵：技能欄 1～8 的按鍵都可以當收線鍵（LoL 介面會把 Q 轉成技能欄 1 的 F 鍵送出）
    var K = { KeyF: 1, KeyQ: 1, KeyG: 1, KeyR: 1, Digit1: 1, Digit2: 1, Digit3: 1, Digit4: 1, Digit5: 1 };
    w.addEventListener("keydown", function (v) { if (!ui || ui.box.hidden || !K[v.code]) return; held[v.code] = 1; v.preventDefault(); v.stopPropagation(); }, true);
    w.addEventListener("keyup", function (v) { delete held[v.code]; }, true); w.addEventListener("blur", function () { held = {}; });
    var q = function (c) { return box.querySelector(c); }; ui = { box: box, btn: btn, h: q(".h"), ok: q(".ok"), pt: q(".pt"), bar: q(".pr i"), fish: q(".pr b") };
  }

  /* ---------- 模型 ---------- */
  P.build = function () {
    if (this.g) return;
    var T = this.o.THREE, self = this, G = this.g = new T.Group(); G.name = "Fishing"; G.visible = false; this.o.scene.add(G);
    var col = function (h) { return new T.Color(h).convertSRGBToLinear(); };
    var std = function (h, r) { return new T.MeshStandardMaterial({ color: col(h), roughness: r == null ? 0.75 : r }); };
    function add(m, sh) { m.castShadow = !!sh; m.frustumCulled = false; G.add(m); return m; }
    this.chair = add(new T.Group());
    // 釣竿：12 段彎管，每格依受力重算；握把另外一截
    var SEG = 12, SID = 6, pos = new Float32Array((SEG + 1) * SID * 3), cl = new Float32Array(pos.length), idx = [], i, j, cA = col(0x5a3520), cB = col(0xd9a45c), cc = new T.Color();
    for (i = 0; i <= SEG; i++) for (j = 0; j < SID; j++) { cc.copy(i < 3 ? cA : cB); if (i === 3 || i === 7) cc.copy(col(0xb23a2e)); cc.toArray(cl, (i * SID + j) * 3); if (i < SEG) { var a = i * SID + j, b = i * SID + (j + 1) % SID; idx.push(a, a + SID, b, b, a + SID, b + SID); } }
    var rg = new T.BufferGeometry(); rg.setAttribute("position", new T.BufferAttribute(pos, 3)); rg.setAttribute("color", new T.BufferAttribute(cl, 3)); rg.setAttribute("normal", new T.BufferAttribute(new Float32Array(pos.length), 3)); rg.setIndex(idx);
    this.rod = add(new T.Mesh(rg, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: T.DoubleSide })), true); this.rodN = [SEG, SID];
    this.reel = add(new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.035, 14).rotateZ(PI / 2), std(0x4a5560, 0.35)), true);
    // 釣線：兩片交叉的細帶（各方向都看得到，手機的 1 px 線太細）
    var LN = 20, lg = new T.BufferGeometry(), li = []; lg.setAttribute("position", new T.BufferAttribute(new Float32Array(LN * 4 * 3), 3));
    for (i = 0; i < LN - 1; i++) [0, 2].forEach(function (q) { var a = i * 4 + q; li.push(a, a + 1, a + 4, a + 1, a + 5, a + 4); }); lg.setIndex(li);
    this.line = add(new T.Mesh(lg, new T.MeshBasicMaterial({ color: col(0xf4f7f5), side: T.DoubleSide })));
    this.lineCol = this.line.material.color.clone(); this.lineRed = col(0xff3b24);
    // 浮標：上紅下白
    var bob = this.bob = add(new T.Group()), sp = new T.SphereGeometry(0.042, 14, 10);
    var top = new T.Mesh(new T.SphereGeometry(0.042, 14, 6, 0, PI * 2, 0, PI / 2), std(0xd8342b, 0.4)), low = new T.Mesh(new T.SphereGeometry(0.042, 14, 6, 0, PI * 2, PI / 2, PI / 2), std(0xfaf6ec, 0.4)), st = new T.Mesh(new T.CylinderGeometry(0.006, 0.006, 0.07, 6), std(0xd8342b)); st.position.y = 0.07; bob.add(top, low, st); sp.dispose();
    // 水波紋、水花
    var ring = new T.RingGeometry(0.86, 1, 40).rotateX(-PI / 2); this.rings = [0, 1, 2].map(function () { var m = add(new T.Mesh(ring, new T.MeshBasicMaterial({ color: col(0xf3fcff), transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))); m.renderOrder = 5; return m; });
    var dg = new T.SphereGeometry(0.016, 6, 5), dm = new T.MeshStandardMaterial({ color: col(0xdff4fb), roughness: 0.15, transparent: true, opacity: 0.9 }); this.drops = []; for (i = 0; i < 10; i++) { var dr = add(new T.Mesh(dg, dm)); dr.visible = false; this.drops.push({ m: dr, v: new T.Vector3(), t: 9 }); }
    // 魚：身體（肚子淺色）＋尾巴＋背鰭＋眼睛；長度 1，頭朝 +Y（掛在釣線上）
    var F = this.fish = add(new T.Group()), bg = new T.SphereGeometry(0.5, 18, 12), bp = bg.attributes.position, fc = new Float32Array(bp.count * 3); bg.setAttribute("color", new T.BufferAttribute(fc, 3));
    for (i = 0; i < bp.count; i++) { var y = bp.getY(i), k = 1 - 0.35 * c01(-y * 1.6); bp.setX(i, bp.getX(i) * 0.4 * k); bp.setZ(i, bp.getZ(i) * 0.62 * k); } bg.computeVertexNormals();
    this.fishMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 }); this.finMat = new T.MeshStandardMaterial({ roughness: 0.5, side: T.DoubleSide });
    F.add(new T.Mesh(bg, this.fishMat)); this.fishGeo = bg;
    var tail = new T.BufferGeometry(); tail.setAttribute("position", new T.Float32BufferAttribute([0, -0.42, 0, 0, -0.82, 0.3, 0, -0.68, 0, 0, -0.82, -0.3, 0, 0.12, -0.28, 0, -0.22, -0.46, 0, -0.26, -0.2, 0, 0.02, 0.27, 0, -0.2, 0.4, 0, -0.16, 0.22], 3)); tail.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 7, 8, 9]); tail.computeVertexNormals();
    this.tail = new T.Mesh(tail, this.finMat); F.add(this.tail);
    [-1, 1].forEach(function (s) { var e = new T.Mesh(new T.SphereGeometry(0.045, 8, 8), std(0x1d2226, 0.2)); e.position.set(s * 0.145, 0.27, 0.05); F.add(e); }); F.traverse(function (m) { m.castShadow = true; m.frustumCulled = false; });
    // 練習用小水池：水面＋一圈石頭
    var pond = this.pond = add(new T.Group()), R = CFG.pond, cv = w.document.createElement("canvas"); cv.width = cv.height = 256; var g = cv.getContext("2d"), gr = g.createRadialGradient(128, 128, 10, 128, 128, 128); gr.addColorStop(0, "#1d6f86"); gr.addColorStop(0.6, "#2f93a3"); gr.addColorStop(1, "#7cc9c4"); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); g.strokeStyle = "rgba(255,255,255,.16)"; g.lineWidth = 3;
    for (i = 0; i < 16; i++) { g.beginPath(); g.arc((i * 83) % 256, (i * 57 + 30) % 256, 14 + (i * 7) % 22, i, i + 1.5); g.stroke(); }
    var tx = new T.CanvasTexture(cv); tx.encoding = T.sRGBEncoding; var wt = new T.Mesh(new T.CircleGeometry(R, 40).rotateX(-PI / 2), new T.MeshStandardMaterial({ map: tx, roughness: 0.12, metalness: 0.05 })); wt.receiveShadow = true; pond.add(wt);
    var sg = new T.IcosahedronGeometry(1, 1), sm = [std(0x9a9a90, 0.95), std(0x838a86, 0.95), std(0xb0a894, 0.95)];
    for (i = 0; i < 17; i++) { var an = i / 17 * PI * 2, s = 0.1 + ((i * 37) % 10) * 0.008, sn = new T.Mesh(sg, sm[i % 3]); sn.position.set(Math.cos(an) * (R + 0.03), s * 0.2, Math.sin(an) * (R + 0.03)); sn.scale.set(s * 1.25, s * 0.75, s); sn.rotation.y = i * 1.7; sn.castShadow = sn.receiveShadow = true; pond.add(sn); }
    // 椅子（只下載一次）
    this.chairDef = NS.Chairs[CFG.chair]; this.sit = new NS.SitPose(T, this.o.player);
    this.chairReady = new Promise(function (ok, no) { new T.GLTFLoader().load(self.o.base + self.chairDef.glb, function (gl) { gl.scene.traverse(function (m) { if (m.isMesh) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; } }); gl.scene.rotation.y = self.chairDef.rotY || 0; self.chair.add(gl.scene); ok(); }, null, no); });
  };

  /* ---------- 流程 ---------- */
  P.say = function (t) { if (this.o.toast) this.o.toast(t); };
  P.key = function () { return this.o.keyText ? this.o.keyText() : "技能鈕"; };
  /** 角色前方找水面：先找正前方，再往左右各 60 度 */
  P.findWater = function () {
    var C = this.o.player.controller, y0 = C.pos.y, f = this.o.waterAt, D = [0, 0.26, -0.26, 0.52, -0.52, 0.8, -0.8, 1.05, -1.05], best = null;
    if (f) for (var i = 0; i < D.length && !best; i++) for (var r = CFG.reach[1]; r >= CFG.reach[0]; r -= 0.4) {
      var a = C.yaw + D[i], x = C.pos.x + Math.sin(a) * r, z = C.pos.z + Math.cos(a) * r, y = f(x, z); if (y == null || y > y0 + 0.3 || y < y0 - 2.5) continue;
      var x2 = C.pos.x + Math.sin(a) * (r + 0.4), z2 = C.pos.z + Math.cos(a) * (r + 0.4); if (f(x2, z2) == null) continue;      // 浮標離岸邊至少 0.4 m
      best = { x: x, y: y, z: z, yaw: a }; break;
    }
    if (best || !this.o.practice || !this.o.practice()) return best;
    var q = C.yaw, px = C.pos.x + Math.sin(q) * 2.35, pz = C.pos.z + Math.cos(q) * 2.35, g = this.o.groundAt ? this.o.groundAt(px, pz) : y0; if (g == null || Math.abs(g - y0) > 0.6) return null;
    return { x: px, y: g + 0.02, z: pz, yaw: q, pond: true };
  };
  P.use = function () {
    var self = this, pl = this.o.player;
    if (this.active) { this.press(); return Promise.resolve(0.2); }
    if (this.loading) return Promise.resolve(0.2);
    if (pl.sm.state !== "IDLE") { this.say("先停下來再釣魚"); return Promise.resolve(0.2); }
    var spot = this.findWater(); if (!spot) { this.say("附近沒有水面，走到池塘或溪流邊、面向水再釣魚"); return Promise.resolve(0.2); }
    this.build(); this.loading = true; var rig = pl.rig;
    return Promise.all([this.o.loadClip("sit"), this.o.loadClip("fishCast"), this.chairReady]).then(function (r) {
      self.loading = false; if (pl.rig !== rig || pl.sm.state !== "IDLE") return 0.2;
      self.begin(spot, r[0], r[1]); return 0.2;
    }, function (e) { self.loading = false; throw e; });
  };
  P.begin = function (spot, sit, cast) {
    var pl = this.o.player, C = pl.controller, L = pl.lib.clips, rig = pl.rig;
    this.active = true; this.spot = spot; this.rig = rig; this.yaw = spot.yaw; C.yaw = C.targetYaw = spot.yaw; C.vel.x = C.vel.z = 0;
    function own(n, c) { if (!L[n] || L[n].__of !== c) { delete pl.anim.actions[n]; L[n] = new pl.anim.THREE.AnimationClip(n, c.duration, c.tracks); L[n].__of = c; } }
    own("fish_sit", sit); own("fish_cast", cast);            // 用自己的名稱，動作播完不會被當成一般預覽而回到待機
    if (pl.anim.stopUpper) pl.anim.stopUpper(0.15);
    this.sit.begin(this.chairDef);                          // 要在換動作之前：記下站著時腳掌的方向
    var a = pl.anim.play("fish_sit", { fade: 0.25, once: true, restart: true, timeScale: CFG.sit.speed }); a.time = CFG.sit.from;
    var cm = this.o.cam && this.o.cam(); if (cm) { var to = this.yaw + PI + 0.75, dy = Math.atan2(Math.sin(to - cm.yaw), Math.cos(to - cm.yaw)); this.cam0 = cm.yaw; this.camD = dy; }   // 鏡頭轉到側後方：看得到角色、釣竿和浮標
    this.g.visible = true; var S = this.sit, hz = NS.SitPose.hipZ(this.chairDef, S.legs, S.s); this.chair.position.set(C.pos.x - Math.sin(this.yaw) * hz, C.pos.y, C.pos.z - Math.cos(this.yaw) * hz); this.chair.rotation.y = this.yaw; S.place(this.chair.position.x, C.pos.y, this.chair.position.z, this.yaw); this.popChair(0.001);
    this.pond.visible = !!spot.pond; this.pond.position.set(spot.x, spot.y, spot.z);
    this.sitDur = (sit.duration - CFG.sit.from) / CFG.sit.speed; this.out = 0; this.closing = false; this.ct = CFG.cast.from; this.bend = 0; this.fishK = null; this.setState("sit");
    this.say("🎣 坐下釣魚；移動就會收起椅子");
  };
  P.popChair = function (k) { var s = this.sit.s; k = Math.max(0.001, k); this.chair.scale.set(s[0] * k, s[1] * k, s[2] * k); };
  P.setState = function (s) {
    this.state = s; this.t = 0; var pl = this.o.player;
    if (s === "cast") { this.ct = CFG.cast.from; var a = pl.anim.playUpper("fish_cast", { fade: 0.35, once: true, time: this.ct }); if (a) a.timeScale = 0; }
    if (s === "wait") { this.waitT = lerp(CFG.wait[0], CFG.wait[1], Math.random()); this.nib = 1.2 + Math.random() * 1.5; }
    if (s === "bite") { this.splash(0.6); this.face("surprised", CFG.bite); this.say("❗ 魚上鉤了！快按 " + this.key() + ""); if (w.navigator.vibrate) try { w.navigator.vibrate(60); } catch (e) {} }
    if (s === "fight") {
      this.fishK = this.pick(); this.fight = new Fight(this.fishK.k); held = {}; if (!ui) buildUI(); ui.touch = this.key() !== "Q"; ui.box.hidden = false; ui.btn.hidden = !ui.touch; ui.ok.style.left = CFG.fight.lo * 100 + "%"; ui.ok.style.width = (this.fight.hi - CFG.fight.lo) * 100 + "%"; this.lat = 0; this.fx = this.fz = null; this.splash(1);
    }
    if (s !== "fight") this.hideFight();
    if (s === "pull") { if (!this.fishK) this.fishK = this.pick(); this.pullA = this.bob.position.clone(); this.splash(1); }
    if (s === "show") { this.face("happy", CFG.show); var got = NS.onFish ? NS.onFish(this.fishK) : ""; this.say("🐟 釣到" + this.fishK.name + "，" + this.fishK.cm + " 公分！" + got); }
  };
  P.hideFight = function () { if (ui) { ui.box.hidden = ui.btn.hidden = true; } held = {}; this.line.material.color.copy(this.lineCol); };
  P.face = function (n, sec) { var f = this.rig && this.rig.__face; if (f) f.play(n, sec); };
  P.pick = function () {
    var r = Math.random() * 100, i = 0, T = this.o.THREE; while (i < FISH.length - 1 && r >= FISH[i][5]) { r -= FISH[i][5]; i++; }
    var f = FISH[i], cm = Math.round(lerp(f[3], f[4], Math.pow(Math.random(), 1.5))), A = new T.Color(f[1]).convertSRGBToLinear(), B = new T.Color(f[2]).convertSRGBToLinear(), c = new T.Color(), p = this.fishGeo.attributes.position, q = this.fishGeo.attributes.color;
    for (var k = 0; k < p.count; k++) { c.copy(A).lerp(B, ease(p.getZ(k) * 4 + 0.35)); if (i === 2 && Math.sin(p.getY(k) * 13 + 1) * Math.cos(p.getX(k) * 9) > 0.35) c.copy(B); q.setXYZ(k, c.r, c.g, c.b); } q.needsUpdate = true; this.finMat.color.copy(A).multiplyScalar(0.8);
    this.fish.scale.setScalar(0.14 + cm / 55 * 0.2); return { id: f[6], name: f[0], cm: cm, k: c01((cm - 12) / 43 * 0.8 + (f[6] === "f_gold" ? 0.45 : 0)) };
  };
  /** 釣魚中按技能鈕 */
  P.press = function () {
    if (this.state === "bite") return this.setState("fight");
    if (this.state === "wait") this.say("浮標還沒動，等魚咬住再收竿");
  };
  P.splash = function (k) {
    var b = this.bob.position; this.ripT = 0; this.ripK = k;
    this.drops.forEach(function (d, i) { if (i > 10 * k) return; var a = i / 10 * 6.28 + Math.random(); d.t = 0; d.m.visible = true; d.m.position.copy(b); d.v.set(Math.cos(a) * 0.5 * k, 1.1 + Math.random() * 0.9 * k, Math.sin(a) * 0.5 * k); });
  };
  /** 結束：站起來、椅子收小消失 */
  P.end = function () {
    if (!this.active) return; this.active = false; this.closing = true; this.hideFight(); this.out = 0; this.camD = null; this.camP = 0;
    var pl = this.o.player, rig = this.rig; this.sit.end(0.28);
    if (pl.rig === rig) { if (pl.anim.upperName === "fish_cast") pl.anim.stopUpper(0.25); if (pl.anim.cur === "fish_sit" && pl.sm.state === "IDLE") pl.anim.play("idle", { fade: 0.35 }); var f = rig.__face; if (f && f.timed) f.set("normal"); }
    this.rod.visible = this.reel.visible = this.line.visible = this.bob.visible = this.fish.visible = false; this.drops.forEach(function (d) { d.m.visible = false; }); this.rings.forEach(function (m) { m.material.opacity = 0; });
  };

  /* ---------- 每格 ---------- */
  P.update = function (dt) {
    if (!this.active && !this.closing) return;
    var pl = this.o.player, C = pl.controller, rig = this.rig, k;
    if (this.closing) {
      this.out += dt; k = c01(this.out / 0.28); this.popChair(1 - ease(k)); this.sit.update(dt); this.pond.scale.setScalar(Math.max(0.001, 1 - ease(k)));
      if (k >= 1) { this.closing = false; this.g.visible = false; } return;
    }
    if (pl.rig !== rig || pl.sm.state !== "IDLE" || pl.anim.cur !== "fish_sit") return this.end();      // 移動、跳躍、受擊、換角色、改放別的技能
    this.t += dt; this.T = (this.T || 0) + dt; C.yaw = C.targetYaw = this.yaw;
    var s = this.state, t = this.t, a = pl.anim.upperName === "fish_cast" ? pl.anim.upperAction : null, H = CFG.cast, pitch, want = 0.1, sp = this.spot, bob = this.bob;
    // 椅子、水池彈出來；身體跟著坐到椅面
    if (s === "sit") { if (this.o.cam && this.camD != null) { var ck = ease(t / 1.1), cp = this.camP || 0; this.o.cam().yaw += this.camD * (ck - cp); this.camP = ck >= 1 ? 0 : ck; if (ck >= 1) this.camD = null; }
      k = c01(t / 0.35); var pop = 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2); this.popChair(pop); this.pond.scale.setScalar(Math.max(0.001, ease(t / 0.5))); this.sit.update(dt, ease((t / this.sitDur - 0.2) / 0.6)); if (t >= this.sitDur + 0.1) { this.setState("cast"); s = "cast"; t = 0; } }
    else this.sit.update(dt, 1);
    var show = s !== "sit" || t > this.sitDur * 0.75; this.rod.visible = this.reel.visible = show; this.line.visible = this.bob.visible = s !== "sit"; this.fish.visible = false;
    if (s === "cast") {
      this.ct = Math.min(H.hold, this.ct + dt * H.speed * (this.ct > 2.2 && this.ct < H.release ? 1.5 : 1)); pitch = keys(PITCH, this.ct); want = this.ct > 1.9 && this.ct < H.release ? -0.22 : 0.05;
      if (this.ct >= H.hold) { this.setState("wait"); s = "wait"; t = 0; }
    }
    if (s === "sit") pitch = 52;
    if (s === "wait") {
      pitch = 34 + Math.sin(this.T * 1.3) * 1.2; this.ct = H.hold + Math.sin(this.T * 0.9) * 0.06; this.waitT -= dt; this.nib -= dt;
      if (this.nib < 0 && this.waitT > 1) { this.nib = 1.6 + Math.random() * 2; this.ripT = 0; this.ripK = 0.35; this.nibT = 0.3; }          // 偶爾輕輕動一下（還沒咬住）
      if (this.waitT <= 0) { this.setState("bite"); s = "bite"; t = 0; }
    }
    if (s === "bite") { pitch = 27 + Math.sin(this.T * 22) * 2; want = 0.3; if (t > CFG.bite) { this.say("魚跑掉了，再等一下"); this.setState("wait"); s = "wait"; } }
    if (s === "fight") {
      var ft = this.fight, was = ft.on, hd = holding(), res = ft.step(dt, hd); pitch = lerp(26, 52, ft.x) + (ft.on ? Math.sin(this.T * 26) * 1.6 : 0); want = 0.08 + ft.x * 0.42; this.ct = H.hold - 0.45 * ft.x;
      if (ft.on && !was) { this.splash(0.9); if (w.navigator.vibrate) try { w.navigator.vibrate(40); } catch (e) {} }
      ui.pt.style.left = ft.x * 100 + "%"; ui.bar.style.width = ui.fish.style.left = ft.p * 100 + "%"; ui.btn.classList.toggle("on", hd); ui.box.classList.toggle("warn", ft.on); ui.box.classList.toggle("red", !ft.on && ft.zone > 0);
      var tip2 = ft.zone > 0 ? "線太緊了，放開！" : ft.on ? "魚在掙扎，先放開" : ft.zone < 0 ? "線太鬆了，按住收線" : hd ? "很好，正在收線" : "把白線留在綠色區"; if (t < 1.6 && !ft.on && ft.zone === 0) tip2 = "按住" + (ui.touch ? "收線鈕" : " Q ") + "收線，放開鬆線"; if (ui.h.textContent !== tip2) ui.h.textContent = tip2;
      this.line.material.color.copy(this.lineCol).lerp(this.lineRed, c01((ft.x - ft.hi) / 0.2));
      if (res === "win") { this.setState("pull"); s = "pull"; t = 0; }
      else if (res) { this.fishK = null; this.splash(1); this.say(res === "snap" ? "線繃太緊，魚溜走了。沒關係，再試一次" : "線太鬆，魚脫鉤了。沒關係，再試一次"); this.setState("cast"); s = "cast"; t = 0; pitch = keys(PITCH, this.ct); }
    }
    if (s === "pull") { k = ease(t / 0.55); pitch = lerp(27, 74, k); this.ct = lerp(H.hold, 2.35, k); want = lerp(0.42, 0.2, k); if (t > 0.75) { this.setState("show"); s = "show"; t = 0; } }
    if (s === "show") { pitch = 74 + Math.sin(this.T * 2) * 1.5; this.ct = 2.35; want = 0.16; if (t > CFG.show) { this.fishK = null; this.setState("cast"); s = "cast"; a = pl.anim.upperAction; } }
    if (a) a.time = this.ct;
    this.bend += (want - this.bend) * Math.min(1, dt * 12);
    this.drawRod(pitch); var tip = this.tip;
    // 浮標位置：甩出去畫拋物線、浮在水上、上鉤往下沉、收竿飛回來
    var T = this.o.THREE, hang = this._h || (this._h = new T.Vector3()); hang.set(tip.x, tip.y - 0.32, tip.z);
    if (s === "cast" && this.ct < H.release) { bob.position.lerp(hang, t < 0.05 ? 1 : Math.min(1, dt * 14)); this.flyA = bob.position.clone(); this.landed = false; }
    else if (s === "cast") { k = c01((this.ct - H.release) / 0.9); bob.position.set(lerp(this.flyA.x, sp.x, k), lerp(this.flyA.y, sp.y, k * k) + Math.sin(k * PI) * 0.55 * (1 - k * 0.4), lerp(this.flyA.z, sp.z, k)); if (k >= 1 && !this.landed) { this.landed = true; this.splash(0.5); } }
    else if (s === "wait") { this.nibT = Math.max(0, (this.nibT || 0) - dt); bob.position.set(sp.x, sp.y + 0.012 * Math.sin(this.T * 2.1) - (this.nibT > 0 ? 0.025 * Math.sin(this.nibT / 0.3 * PI) : 0), sp.z); }
    else if (s === "bite") { bob.position.set(sp.x + Math.sin(this.T * 17) * 0.035, sp.y - 0.05 + Math.sin(this.T * 24) * 0.02, sp.z + Math.cos(this.T * 13) * 0.035); if ((this.ripT || 0) > 0.45) { this.ripT = 0; this.ripK = 0.8; } }
    else if (s === "fight") {   // 魚左右衝、越拉越近（不會被拉到岸上）
      var fg = this.fight, sy2 = Math.sin(this.yaw), cy2 = Math.cos(this.yaw), amp = sp.pond ? 0.38 : 0.6; this.lat += ((fg.on ? fg.side : 0.35 * Math.sin(this.T * 1.7)) * amp - this.lat) * Math.min(1, dt * 3.2);
      var nx = sp.x - sy2 * fg.p * (sp.pond ? 0.5 : 0.8) + cy2 * this.lat, nz = sp.z - cy2 * fg.p * (sp.pond ? 0.5 : 0.8) - sy2 * this.lat; if (sp.pond || !this.o.waterAt || this.o.waterAt(nx, nz) != null) { this.fx = nx; this.fz = nz; }
      bob.position.set(this.fx == null ? sp.x : this.fx, sp.y - 0.04 + Math.sin(this.T * 21) * 0.02 * (fg.on ? 1.6 : 0.6), this.fz == null ? sp.z : this.fz); if ((this.ripT || 0) > (fg.on ? 0.28 : 0.6)) { this.ripT = 0; this.ripK = fg.on ? 1 : 0.5; }
    }
    else if (s === "pull" || s === "show") {
      k = s === "pull" ? ease(t / 0.75) : 1; var L = 0.36; hang.y = tip.y - L; if (s === "show") { hang.x += Math.sin(this.T * 3.1) * 0.05 * Math.exp(-t * 0.5); hang.z += Math.cos(this.T * 2.6) * 0.04 * Math.exp(-t * 0.5); }
      var pa = this.pullA || sp; bob.position.set(lerp(pa.x, hang.x, k), lerp(pa.y, hang.y, k) + Math.sin(k * PI) * 0.25, lerp(pa.z, hang.z, k));
      var F = this.fish, sc = F.scale.x; F.visible = true; F.position.copy(bob.position); F.position.y -= 0.05 + sc * 0.5; F.rotation.set(Math.sin(this.T * 14) * 0.12 * (s === "show" ? Math.exp(-t * 0.7) : 1), this.yaw + PI * 0.25 + Math.sin(this.T * 2.2) * 0.5, Math.sin(this.T * 18) * 0.22 * (s === "show" ? Math.exp(-t * 0.6) : 1)); this.tail.rotation.y = Math.sin(this.T * 16) * 0.35;
    }
    this.drawLine(tip, bob.position, s === "wait" ? 0.12 : s === "cast" && this.ct >= H.release ? 0.06 : 0);
    // 水波、水花
    this.ripT = (this.ripT == null ? 9 : this.ripT) + dt; for (var i = 0; i < 3; i++) { var q = (this.ripT - i * 0.18) / 1.3, m = this.rings[i]; if (q <= 0 || q >= 1) { m.material.opacity = 0; continue; } m.position.set(s === "fight" ? bob.position.x : sp.x, sp.y + 0.012, s === "fight" ? bob.position.z : sp.z); m.scale.setScalar(0.06 + q * (sp.pond ? 0.75 : 1) * (0.35 + 0.65 * this.ripK)); m.material.opacity = (1 - q) * 0.7 * (0.4 + 0.6 * this.ripK); }
    this.drops.forEach(function (d) { if (!d.m.visible) return; d.t += dt; d.v.y -= 6 * dt; d.m.position.addScaledVector(d.v, dt); if (d.t > 0.1 && d.m.position.y < sp.y) d.m.visible = false; });
  };

  /** 釣竿：從兩手之間伸出去，依 bend 往下（或往後）彎 */
  P.drawRod = function (pitch) {
    var T = this.o.THREE, B = this.rig.bones, V = this._v || (this._v = [0, 1, 2, 3, 4, 5].map(function () { return new T.Vector3(); })), r = V[0], l = V[1], d = V[2], n = V[3], sd = V[4], c = V[5];
    B.RightHand.updateWorldMatrix(true, false); B.LeftHand.updateWorldMatrix(true, false); r.setFromMatrixPosition(B.RightHand.matrixWorld); l.setFromMatrixPosition(B.LeftHand.matrixWorld);
    var p = pitch * PI / 180, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw); d.set(sy * Math.cos(p), Math.sin(p), cy * Math.cos(p)); n.set(-sy * Math.sin(p), Math.cos(p), -cy * Math.sin(p)); sd.set(cy, 0, -sy);
    r.lerp(l, 0.4).addScaledVector(d, -0.16); r.x += sy * 0.03; r.z += cy * 0.03;                                       // 握把尾端
    var SEG = this.rodN[0], SID = this.rodN[1], A = this.rod.geometry.attributes, L = CFG.rod;
    for (var i = 0; i <= SEG; i++) {
      var u = i / SEG, rad = lerp(0.017, 0.0045, Math.pow(u, 0.7)); c.copy(r).addScaledVector(d, u * L * (1 - 0.18 * Math.abs(this.bend) * u)).addScaledVector(n, -this.bend * L * u * u * u);
      for (var j = 0; j < SID; j++) { var a = j / SID * PI * 2, x = Math.cos(a), y = Math.sin(a), q = i * SID + j; A.position.setXYZ(q, c.x + (sd.x * x + n.x * y) * rad, c.y + (sd.y * x + n.y * y) * rad, c.z + (sd.z * x + n.z * y) * rad); A.normal.setXYZ(q, sd.x * x + n.x * y, sd.y * x + n.y * y, sd.z * x + n.z * y); }
    }
    A.position.needsUpdate = A.normal.needsUpdate = true; this.tip = this.tip || new T.Vector3(); this.tip.copy(c);
    this.reel.position.copy(r).addScaledVector(d, 0.26).addScaledVector(n, -0.04); this.reel.rotation.y = this.yaw;
  };
  P.drawLine = function (a, b, sag) {
    var p = this.line.geometry.attributes.position, h = 0.0035, sx = Math.cos(this.yaw) * h, sz = -Math.sin(this.yaw) * h;
    for (var i = 0; i < 20; i++) { var u = i / 19, x = lerp(a.x, b.x, u), y = lerp(a.y, b.y + 0.07, u) - Math.sin(u * PI) * sag, z = lerp(a.z, b.z, u), q = i * 4; p.setXYZ(q, x, y - h, z); p.setXYZ(q + 1, x, y + h, z); p.setXYZ(q + 2, x - sx, y, z - sz); p.setXYZ(q + 3, x + sx, y, z + sz); }
    p.needsUpdate = true;
  };

  Fishing.Fight = Fight; Fishing.CFG = CFG; Fishing.FISH = FISH;
  NS.Fishing = Fishing;
})(window);
