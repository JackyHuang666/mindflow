/*!
 * 角色控制測試場：示範如何在遊戲中使用 MFChar，並提供逐項驗收清單。
 * 任務：把 3 件物品搬進發光圓圈（放進去會自動慶祝）。木樁上方也可以放東西。
 */
(function (w) {
  "use strict";
  var NS = w.MFChar, M = NS.math, d = w.document;
  var $ = function (s) { return d.querySelector(s); };
  var boot = $("#boot");
  // 嵌入在主平台「角色檔案 → 角色」時：顯示返回鈕，關閉時通知主畫面
  var QS = {}; try { QS = Object.fromEntries(new URLSearchParams(w.location.search)); } catch (e) {}
  var EMBED = QS.embed === "1" && w.parent !== w;
  function closeEmbed() { try { w.parent.postMessage({ type: "mfc-lab-close" }, "*"); } catch (e) {} }
  if (EMBED) {
    d.documentElement.classList.add("embed");
    d.addEventListener("click", function (e) { if (e.target.closest && e.target.closest('[data-cmd="close"]')) closeEmbed(); });
    w.addEventListener("keydown", function (e) { if (e.key === "Escape") closeEmbed(); });
  }
  // 在「裝置預覽」裡：模擬瀏海與底部橫條的安全區域
  var PREVIEW = QS.preview === "1";
  if (PREVIEW) {
    d.documentElement.classList.add("in-preview");
    if (QS.safe) { var sa = QS.safe.split(",").map(function (v) { return (+v || 0) + "px"; }); ["t", "r", "b", "l"].forEach(function (k, i) { d.documentElement.style.setProperty("--sa-" + k, sa[i] || "0px"); }); }
  }
  if (!w.THREE) { boot.innerHTML = "3D 引擎載入失敗，請確認網路連線後重新整理。" + (EMBED ? '<br><br><button data-cmd="close" style="font:inherit;padding:10px 18px;border-radius:12px;border:0;background:#24343a;color:#fff">返回角色檔案</button>' : ""); return; }
  var THREE = w.THREE;
  var stage = $("#stage"), canvas = $("#cv");
  NS.lockBrowserGestures(stage);

  /* ================= 輸入 ================= */
  var input = new NS.InputManager({ root: stage, uiParent: stage, actionKeys: { KeyC: "celebrate", KeyX: "celebrate" } });
  input.actions.addButton({ id: "celebrate", label: "慶祝", icon: "🎉", mode: "tap", slot: 3 });   // 示範：新增技能只要一行
  // 導師技能：右手技能鈕（位置編號 1～8、空白格、電腦鍵盤設定）和 3D 學院共用同一份程式與設定：character/js/SkillSlots.js
  var SS = NS.SkillSlots({ input: input, list: NS.slotSkills(), toast: function (t) { toast(t); }, fixed: NS.CharacterSkillSystem && w.MFCHAR_SKILLS ? NS.CharacterSkillSystem.fixedKeys(w.MFCHAR_SKILLS) : {} });

  /* ================= 場景 ================= */
  var device = input.device;
  var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(w.devicePixelRatio || 1, device.kind === "phone" ? 1.5 : 2));   // 手機上限 1.5 倍（v112 防閃退）
  if (w.MFGLGuard) w.MFGLGuard.watch(renderer);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  var scene = new THREE.Scene();
  scene.background = new THREE.Color(0xcfe6d6);
  scene.fog = new THREE.Fog(0xcfe6d6, 14, 46);                   // 場地擴大成半徑 30 m（外圈放怪獸），霧拉遠
  var camera = new THREE.PerspectiveCamera(40, 1, 0.05, 80);
  var field = new THREE.Group(); field.name = "field"; scene.add(field);
  // 區域標籤：之後建立的場地物件、障礙物都記下屬於哪一區（STN），技能練習場（SkillRooms）只留需要的區域
  var STN = "base", ROOMS = null, fieldAdd = field.add; field.add = function () { for (var i = 0; i < arguments.length; i++) if (!arguments[i].userData.stn) arguments[i].userData.stn = STN; return fieldAdd.apply(field, arguments); };
  function tagAll(a, k) { a.forEach(function (x) { if (!x.stn) x.stn = k; }); return a; }   // 原練習場的場地物件（切到其他場景時整組隱藏，見下方「多場景」）

  var hemi = new THREE.HemisphereLight(0xfff6e6, 0x7d9a76, 0.7); scene.add(hemi);
  var sun = new THREE.DirectionalLight(0xfff0d8, 1.25);
  sun.position.set(3, 6, 4); sun.castShadow = true;
  sun.shadow.mapSize.set(device.kind === "phone" ? 1024 : 2048, device.kind === "phone" ? 1024 : 2048);
  var sc = sun.shadow.camera; sc.left = sc.bottom = -4; sc.right = sc.top = 4; sc.near = 0.5; sc.far = 16; sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.02;
  scene.add(sun); scene.add(sun.target);
  var fill = new THREE.DirectionalLight(0xdbe9ff, 0.35); fill.position.set(-4, 3, -3); scene.add(fill);

  // 顏色以 sRGB 指定，轉成線性空間，畫面才會和設計稿的顏色一致（不會泛白）
  function lin(hex) { return new THREE.Color(hex).convertSRGBToLinear(); }
  function clay(hex, o) { return new THREE.MeshStandardMaterial(Object.assign({ color: lin(hex), roughness: 0.9, metalness: 0 }, o || {})); }
  function add(geo, m, x, y, z, s) { var o = new THREE.Mesh(geo, m); o.position.set(x, y, z); if (s) o.scale.set(s[0], s[1], s[2]); o.castShadow = o.receiveShadow = true; field.add(o); return o; }

  // 地面：黏土草地（頂點色做出深淺）
  var FIELD = 30;                                                // 場地半徑（原本 15／可走 13.5；擴大讓怪獸彼此拉開距離）
  var gGeo = new THREE.CircleGeometry(FIELD + 2, 96); gGeo.rotateX(-Math.PI / 2);
  var col = [], pa = gGeo.attributes.position, c = new THREE.Color();
  for (var i = 0; i < pa.count; i++) { var x = pa.getX(i), z = pa.getZ(i), n = Math.sin(x * 1.3) * Math.cos(z * 1.1) * 0.5 + Math.sin(x * 0.4 + z * 0.7) * 0.5; c.setHSL(0.27 + n * 0.02, 0.32, 0.6 + n * 0.04).convertSRGBToLinear(); col.push(c.r, c.g, c.b); }
  gGeo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  var ground = new THREE.Mesh(gGeo, clay(0xffffff, { vertexColors: true })); ground.receiveShadow = true; field.add(ground);
  var path = new THREE.Mesh(new THREE.RingGeometry(3.2, 3.9, 64), clay(0xe6d3a8)); path.rotation.x = -Math.PI / 2; path.position.y = 0.004; path.receiveShadow = true; field.add(path);

  var inter = new NS.InteractionManager();
  inter.bounds = FIELD - 0.5;
  inter.obstacles.push = function (x) { if (!x.stn) x.stn = STN; return Array.prototype.push.apply(this, arguments); };

  // 障礙物：樹、石頭、木樁（木樁上方可以放東西）
  function tree(x, z, s) {
    add(new THREE.CylinderGeometry(0.09 * s, 0.12 * s, 0.6 * s, 10), clay(0x9a6a45), x, 0.3 * s, z);
    add(new THREE.SphereGeometry(0.5 * s, 18, 14), clay(0x7fae6e), x, 0.9 * s, z, [1, 0.9, 1]);
    add(new THREE.SphereGeometry(0.34 * s, 16, 12), clay(0x8dbb78), x + 0.2 * s, 1.25 * s, z + 0.1 * s);
    inter.obstacles.push({ x: x, z: z, r: 0.16 * s + 0.04 });
  }
  function rock(x, z, s) { add(new THREE.DodecahedronGeometry(0.3 * s, 1), clay(0xb9b3a6), x, 0.16 * s, z, [1.2, 0.7, 1]); inter.obstacles.push({ x: x, z: z, r: 0.33 * s, h: 0.24 * s }); }
  [[-3.4, -2.6, 1.2], [4.2, -3.6, 1.4], [-5.5, 3.2, 1.3], [5.6, 2.8, 1.1], [0.5, -6, 1.5], [-2, 6.5, 1.2], [7.5, -0.5, 1.3], [-7.6, -1.2, 1.4]].forEach(function (t) { tree(t[0], t[1], t[2]); });
  [[2.2, -1.6, 1], [-1.8, 2.6, 0.8], [3.6, 3.8, 1.1]].forEach(function (t) { rock(t[0], t[1], t[2]); });
  var stump = { id: "stump", x: -2.6, z: -0.6, r: 0.34, h: 0.24, kind: "stump" };
  add(new THREE.CylinderGeometry(0.34, 0.38, 0.24, 20), clay(0xa8774f), stump.x, 0.12, stump.z);
  add(new THREE.CylinderGeometry(0.3, 0.3, 0.01, 20), clay(0xd9b383), stump.x, 0.245, stump.z);
  inter.surfaces.push(stump);
  inter.obstacles.push({ x: stump.x, z: stump.z, r: stump.r, h: stump.h, surfaceId: "stump" });

  STN = "pond";
  // 固定的釣魚池（2026-12-25）：進場鏡頭的正前方，走到岸邊、面向水就能釣；POND.at 給釣魚技能查水面
  var POND = (function () {
    var PX = -1, PZ = -11.2, R = 3, WY = 0.03, g = new THREE.Group(); g.position.set(PX, 0, PZ); g.name = "PracticePond"; field.add(g);
    var edge = function (a) { return R * (1 + 0.05 * Math.sin(a * 3 + 0.6) + 0.04 * Math.sin(a * 5 + 2)); };
    var put = function (geo, m, x, y, z, sx, sy, sz, ry) { var o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.y = ry || 0; o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    // 水面：岸邊淺、中間深（頂點顏色），上面一層慢慢飄的波紋貼圖
    var NA = 48, NR = 5, P = [0, 0, 0], U = [0, 0], CL = [], I = [], deep = clay(0x1f7a94).color, shal = clay(0x7fd0c8).color, c = new THREE.Color(), i, j; deep.toArray(CL, 0);
    for (j = 1; j <= NR; j++) for (i = 0; i < NA; i++) { var an = i / NA * Math.PI * 2, rr = edge(an) * j / NR, x = Math.cos(an) * rr, z = Math.sin(an) * rr; P.push(x, 0, z); U.push(x / 2.4, z / 2.4); c.copy(deep).lerp(shal, Math.pow(j / NR, 2)); CL.push(c.r, c.g, c.b); }
    for (i = 0; i < NA; i++) { var n = (i + 1) % NA; I.push(0, 1 + n, 1 + i); for (j = 0; j < NR - 1; j++) { var q = 1 + j * NA; I.push(q + i, q + n, q + NA + i, q + n, q + NA + n, q + NA + i); } }
    var wg = new THREE.BufferGeometry(); wg.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); wg.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); wg.setAttribute("color", new THREE.Float32BufferAttribute(CL, 3)); wg.setIndex(I); wg.computeVertexNormals();
    var cv = document.createElement("canvas"); cv.width = cv.height = 256; var k = cv.getContext("2d"); k.fillStyle = "#e4eeee"; k.fillRect(0, 0, 256, 256); k.lineCap = "round";
    for (i = 0; i < 26; i++) { var wx = (i * 97) % 256, wy = (i * 61 + 20) % 256, wl = 18 + (i * 13) % 34; k.strokeStyle = i % 3 ? "rgba(255,255,255,.9)" : "rgba(190,214,220,.9)"; k.lineWidth = 2 + i % 3; for (var ox = -256; ox <= 256; ox += 256) for (var oy = -256; oy <= 256; oy += 256) { k.beginPath(); k.moveTo(wx + ox, wy + oy); k.quadraticCurveTo(wx + ox + wl / 2, wy + oy - 7, wx + ox + wl, wy + oy); k.stroke(); } }
    var tx = new THREE.CanvasTexture(cv); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.encoding = THREE.sRGBEncoding;
    var wm = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ map: tx, vertexColors: true, roughness: 0.14, metalness: 0.05 })); wm.position.y = WY; wm.receiveShadow = true; g.add(wm);
    // 岸邊石頭：兩種大小交錯，留一段矮石當釣魚位置
    var sg = new THREE.DodecahedronGeometry(1, 1), sm = [clay(0xb9b3a6), clay(0xa39f95), clay(0xc8bfae)];
    for (i = 0; i < 40; i++) { var a = i / 40 * Math.PI * 2, s = 0.2 + ((i * 37) % 11) * 0.013, low = Math.cos(a - Math.atan2(1.5 - PZ, -PX)) > 0.88 ? 0.5 : 1; put(sg, sm[i % 3], Math.cos(a) * (edge(a) + 0.06), s * 0.2 * low, Math.sin(a) * (edge(a) + 0.06), s * 1.25, s * 0.72 * low, s, i * 1.7); }
    // 蘆葦與香蒲：靠遠的那一側
    var rg = new THREE.CylinderGeometry(0.008, 0.018, 1, 5), cg = new THREE.CylinderGeometry(0.03, 0.03, 0.16, 8), gm = clay(0x6fae57), gm2 = clay(0x8cc26b), bm = clay(0x7a4e2c);
    [-2.15, -1.4, -0.55].forEach(function (ca, t) { for (var e = 0; e < 9; e++) { var a = ca + (e - 4) * 0.055, d = edge(a) - 0.22 - (e % 3) * 0.13, h = 0.62 + ((e * 5 + t) % 5) * 0.1, o = put(rg, e % 2 ? gm : gm2, Math.cos(a) * d, h / 2, Math.sin(a) * d, 1, h, 1); o.rotation.z = (e % 3 - 1) * 0.09; if (e % 3 === 0) { var t2 = put(cg, bm, Math.cos(a) * d - Math.sin(o.rotation.z) * h / 2, h - 0.02, Math.sin(a) * d, 1, 1, 1); t2.rotation.z = o.rotation.z; } } });
    // 荷葉與荷花（避開中間的釣魚水域）
    var lg = new THREE.CircleGeometry(1, 22, 0.3, Math.PI * 2 - 0.55); lg.rotateX(-Math.PI / 2); var pm = clay(0xf4a9bd), pg = new THREE.SphereGeometry(0.05, 8, 6);
    [[-1.9, -1.1, 0.3], [-2.2, -0.45, 0.22], [-1.45, -1.75, 0.24], [1.0, -2.1, 0.28], [1.6, -1.75, 0.2]].forEach(function (l, t) { var o = put(lg, t % 2 ? gm : gm2, l[0], WY + 0.012, l[1], l[2], 1, l[2], t * 2.1); o.castShadow = false; if (t === 0 || t === 3) for (var e = 0; e < 6; e++) { var a = e / 6 * 6.28; put(pg, pm, l[0] + Math.cos(a) * 0.05, WY + 0.06, l[1] + Math.sin(a) * 0.05, 0.75, 1.3, 0.75); } });
    // 告示牌
    var sc = document.createElement("canvas"); sc.width = 256; sc.height = 128; k = sc.getContext("2d"); k.fillStyle = "#c98f55"; k.fillRect(0, 0, 256, 128); k.strokeStyle = "#8a5a2e"; k.lineWidth = 10; k.strokeRect(5, 5, 246, 118); k.fillStyle = "#4a2c12"; k.font = "700 54px sans-serif"; k.textAlign = "center"; k.textBaseline = "middle"; k.fillText("釣魚池", 128, 68);
    var st = new THREE.CanvasTexture(sc); st.encoding = THREE.sRGBEncoding; var wood = clay(0xa9713f), sx = 2.75, sz = 2.35, board = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.4, 0.05), [wood, wood, wood, wood, new THREE.MeshStandardMaterial({ map: st, roughness: 0.8 }), wood]);
    var sign = new THREE.Group(), post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.95, 0.08), wood); post.position.set(0, 0.47, -0.05); board.position.y = 0.8; sign.add(post, board); sign.traverse(function (m) { m.castShadow = true; }); sign.position.set(sx, 0, sz); sign.rotation.y = Math.atan2(-PX - sx, 1.5 - PZ - sz); g.add(sign);
    inter.obstacles.push({ x: PX, z: PZ, r: R - 0.05 }); inter.obstacles.push({ x: PX + sx, z: PZ + sz, r: 0.12 });      // 水裡走不進去；告示牌擋路
    return { x: PX, z: PZ, at: function (x, z) { var dx = x - PX, dz = z - PZ; return Math.hypot(dx, dz) < edge(Math.atan2(dz, dx)) - 0.2 ? WY : null; }, update: function (dt) { tx.offset.x += dt * 0.012; tx.offset.y += dt * 0.007; } };
  })();

  STN = "items";
  // 目標：發光圓圈
  var goal = { id: "goal", x: 1.8, z: 1.6, r: 0.75, h: 0, kind: "goal" };
  var ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.75, 48), new THREE.MeshBasicMaterial({ color: lin(0xffe08a), transparent: true, opacity: 0.85 }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(goal.x, 0.006, goal.z); field.add(ring);
  var disc = new THREE.Mesh(new THREE.CircleGeometry(0.62, 48), new THREE.MeshBasicMaterial({ color: lin(0xfff3c4), transparent: true, opacity: 0.35 }));
  disc.rotation.x = -Math.PI / 2; disc.position.set(goal.x, 0.005, goal.z); field.add(disc);
  inter.surfaces.push(goal);

  // 互動物品（不同大小、形狀、重量）
  function makeItem(def) {
    var g = new THREE.Group();
    def.build(g);
    g.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.position.set(def.x, 0, def.z); g.rotation.y = def.ry || 0;
    field.add(g);
    return inter.addItem({ id: def.id, name: def.name, icon: def.icon, radius: def.radius, height: def.height, weight: def.weight, obj: g, pos: { x: def.x, y: 0, z: def.z } });
  }
  var ITEMS = [
    { id: "crate", name: "木箱", icon: "📦", radius: 0.15, height: 0.24, weight: 2, x: -1.2, z: -1.4, build: function (g) {
      var m = clay(0xc8955f), m2 = clay(0x9c6a3e);
      var b = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), m); b.position.y = 0.12; g.add(b);
      [-1, 1].forEach(function (k) { var s = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.04, 0.25), m2); s.position.y = 0.12 + k * 0.08; g.add(s); });
    } },
    { id: "pot", name: "陶罐", icon: "🏺", radius: 0.13, height: 0.26, weight: 1.5, x: 0.9, z: -2.6, build: function (g) {
      var pts = [[0.01, 0], [0.09, 0.01], [0.13, 0.08], [0.12, 0.17], [0.07, 0.23], [0.08, 0.26], [0.06, 0.26]].map(function (p) { return new THREE.Vector2(p[0], p[1]); });
      g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 24), clay(0xd98e62)));
      var band = new THREE.Mesh(new THREE.TorusGeometry(0.124, 0.012, 8, 28), clay(0xf2d3a2)); band.rotation.x = Math.PI / 2; band.position.y = 0.13; g.add(band);
    } },
    { id: "compass", name: "羅盤", icon: "🧭", radius: 0.1, height: 0.07, weight: 1, x: -0.4, z: 1.2, build: function (g) {
      var gold = new THREE.MeshStandardMaterial({ color: lin(0xd9b24a), metalness: 0.55, roughness: 0.35 });
      var b = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.04, 28), gold); b.position.y = 0.02; g.add(b);
      var face = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.005, 28), clay(0xfff4dc)); face.position.y = 0.042; g.add(face);
      var nd = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.12, 4), clay(0xc0392b)); nd.rotation.x = Math.PI / 2; nd.position.y = 0.05; g.add(nd);
      var lid = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.012, 28), gold); lid.position.set(0, 0.1, -0.09); lid.rotation.x = -1.2; g.add(lid);
    } },
    { id: "ball", name: "毛線球", icon: "🧶", radius: 0.12, height: 0.24, weight: 1, x: 3.2, z: 0.2, build: function (g) {
      var s = new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 18), clay(0xe7a6b8)); s.position.y = 0.12; g.add(s);
      for (var k = 0; k < 3; k++) { var t = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.008, 6, 30), clay(0xd28aa0)); t.position.y = 0.12; t.rotation.set(k * 1.05, k * 0.6, 0); g.add(t); }
    } }
  ];
  ITEMS.forEach(makeItem);

  STN = "base";
  // 目標高亮：腳下光圈
  var hi = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.25, 32), new THREE.MeshBasicMaterial({ color: lin(0x7ee0c3), transparent: true, opacity: 0.9, depthWrite: false }));
  hi.rotation.x = -Math.PI / 2; hi.visible = false; field.add(hi);

  /* ================= 玩家 ================= */
  // 角色清單：程式建模角色＋AI 生成的 .glb 模型（放在 character/models/）
  // 有 AI 模型時只列 AI 模型；沒有模型檔時才退回程式建模角色
  // 從學院開啟（embed）時，造型角色只列出玩家已購買的（網址 own=earth-boy,earth-girl）；直接開測試場則全部顯示
  var OWN = EMBED ? String(QS.own || "").split(",").filter(Boolean) : null;
  var TRY = /^(earth|water|fire|wind|light)-(boy|girl)$/;      // 五種元素導師：還沒購買也能在練習場試用（只限練習場）
  var AI = (w.MFCHAR_MODELS || []).concat((w.MFCHAR_LAB_MODELS || []).filter(function (m) { return !OWN || OWN.indexOf(m.id) >= 0 || TRY.test(m.id); })).map(function (m) { return { id: m.id, label: m.label + (OWN && OWN.indexOf(m.id) < 0 && TRY.test(m.id) ? "・試用" : ""), glb: m }; });
  var CHARS = AI.length ? AI : [{ id: "boy", label: "👦 男生" }, { id: "girl", label: "👧 女生" }];
  var charIdx = Math.max(0, CHARS.findIndex(function (c) { return c.id === QS.char; }));
  var OUTFIT_KEYS = Object.keys(NS.ClayCharacterFactory.OUTFITS), outfitIdx = 0, glbCache = {};
  function charSpec() { var c = CHARS[charIdx]; if (c.glb) return { id: c.id }; return Object.assign({}, NS.ClayCharacterFactory.PRESETS[c.id], NS.ClayCharacterFactory.OUTFITS[OUTFIT_KEYS[outfitIdx]]); }
  function applyChar(done) {
    var c = CHARS[charIdx], btn = d.querySelector('[data-cmd="char"]');
    if (btn) btn.textContent = c.label;
    if (EMBED) try { w.localStorage.setItem("mf-lab-char", c.id); } catch (e) {}   // 下次「進入練習場」沿用這個角色
    if (LIB && $("#anim-cats")) renderAnims();               // 換角色：技能姿態分類跟著顯示／隱藏
    if (LIB) refreshSkillUI();                                // 換角色：導師才有右手技能鈕
    if (!c.glb) { player.setCharacter(charSpec()); if (done) done(); return; }
    if (glbCache[c.id]) { player.setCharacter({ rig: glbCache[c.id] }); if (done) done(); return; }
    toast("載入 3D 模型中…");
    NS.GLBCharacterLoader.load(THREE, c.glb.url, Object.assign({ height: 1 }, c.glb, { name: c.label })).then(function (rig) {
      rig.keep = true; glbCache[c.id] = rig; rig.__locoLimit = c.glb.locoLimit;
      if (c.glb.face && NS.FaceDecal) NS.FaceDecal.load(THREE, rig, c.glb.face).catch(function (e) { console.error(e); });   // 表情貼片
      if (c.glb.cloak && NS.Cloak) NS.Cloak.attach(THREE, rig, c.glb.cloak, function () { var n = rig === player.rig && player.anim && player.anim.cur || ""; return /^run/.test(n) ? 1 : /^walk/.test(n) ? 0.35 : 0; }, { color: c.glb.cloakColor, mine: function () { return rig === player.rig; } }).catch(function (e) { console.error(e); });   // 斗篷飄動
      if (NS.Glasses) NS.Glasses.wear(THREE, rig, c.glb);                                                                // 眼飾（我的穿搭）
      (NS.Hair ? NS.Hair.attach(THREE, rig, c.glb, "models/") : Promise.resolve()).then(function () { if (NS.Hats) NS.Hats.wear(THREE, rig, c.glb); });   // 換髮型、頭飾（我的穿搭）：頭髮掛好才戴
      if (c.glb.props && NS.Props) {                                                                                   // 手持道具＋拿道具的手勢
        var pr = NS.Props.attach(THREE, rig, c.glb.props, { base: "models/", style: c.glb.style });
        pr.idleFn = function () { return /^(idle|turn)/.test(player.anim && player.anim.cur || ""); };          // 站著不動（挺拔站姿用）
        pr.holdFn = function () { return rig === player.rig && /^(idle|walk|run|turn|jump)/.test(player.anim && player.anim.cur || "") && !player.anim.upperOn && !(player.interaction && player.interaction.held); };
      }
      if (CHARS[charIdx] === c) player.setCharacter({ rig: rig });
      toast(c.label + " 已載入"); if (done) done();
    }, function (err) { console.error(err); toast("模型載入失敗：" + (err && err.message || err)); });
  }
  var player = NS.createPlayer({ THREE: THREE, scene: scene, input: input, interaction: inter, character: CHARS[charIdx].glb ? "boy" : charSpec(),
    controller: { walkSpeed: 1.5, runSpeed: 5 } });   // 移動速度和 3D 學院一樣（world/js/world.js：走路 1.5、跑步 5 m/s）
  player.controller.p.bounds = FIELD;                            // 可以走到場地外圈
  if (CHARS[charIdx].glb) { player.object.visible = false; applyChar(function () { player.object.visible = true; }); }
  if (AI.length) { var ob = d.querySelector('[data-cmd="outfit"]'); if (ob) ob.hidden = true; }   // AI 模型的換裝＝換一套模型，用「角色」鈕切換
  player.controller.pos.z = 1.5; player.controller.yaw = player.controller.targetYaw = 0;

  /* ================= 動作庫（Mixamo）：預覽、基本動作改用 Mixamo（測試用） ================= */
  var LIB = { list: w.MFCHAR_ANIMS || [], cats: w.MFCHAR_ANIM_CATS || [], cat: "basic", on: true, src: {}, info: "" };
  function srcOf(e) { if (!LIB.src[e.id]) LIB.src[e.id] = NS.MixamoClip.load(THREE, e.file); return LIB.src[e.id]; }
  // 長斗篷造型（地元素導師）走路／跑步時限制膝蓋彎曲角度，腳跟踢到後面時不會穿過披風
  function locoLimit(rig, e) { return rig.__locoLimit && (e.slot === "walk" || e.slot === "run") ? Object.assign({}, e.limit || {}, rig.__locoLimit) : e.limit; }
  function baked(e, src) {
    var rig = player.rig; rig.__mfAnims = rig.__mfAnims || {};
    if (!rig.__mfAnims[e.id]) rig.__mfAnims[e.id] = NS.MixamoClip.bake(rig, src, { name: "mx_" + e.id, speed: e.speed, headFix: e.headFix, limit: locoLimit(rig, e), mirror: e.mirror, cast: e.cast });
    return rig.__mfAnims[e.id];
  }
  /** 把基本動作 name 換成 Mixamo 版本（clip 為 null＝換回程式動作） */
  function swapClip(name, clip, clipNoArms, stride) {
    var lib = player.lib, anim = player.anim;
    lib.__proc = lib.__proc || {};
    if (!lib.__proc[name]) lib.__proc[name] = { c: lib.clips[name], n: lib.clips[name + "_noArms"], s: lib.stride[name] };
    var p = lib.__proc[name], c = clip || p.c, n = clip ? clipNoArms : p.n, s = clip ? (stride || p.s) : p.s;
    if (lib.clips[name] === c) return;
    lib.clips[name] = c;
    if (n) lib.clips[name + "_noArms"] = n; else delete lib.clips[name + "_noArms"];
    if (s) lib.stride[name] = s; else delete lib.stride[name];
    var playing = anim.cur === name;
    [name, name + "_noArms"].forEach(function (k) {
      var a = anim.actions[k]; if (!a) return;
      if (a !== anim.curAction) a.stop();                         // 不呼叫 uncacheAction（r128 在淡出中解除快取會出錯）
      delete anim.actions[k];
    });
    if (player.sm) player.sm.locoClip = null;                     // 讓狀態機下一次重新播放（換成新的動作）
    if (playing && anim.curOpts && !anim.curOpts.once) anim.play(name, { fade: 0.15 });
  }
  function applyBase() {
    var n = 0;
    LIB.list.forEach(function (e) {
      if (!e.slot || !e.file) return;
      if (!LIB.on) {
        swapClip(e.slot, null);
        var op0 = player.sm.opt; if (op0.__def) { op0.grabContact = op0.__def.grabContact; op0.releaseContact = op0.__def.releaseContact; }
        return;
      }
      n++;
      var rig = player.rig;
      srcOf(e).then(function (src) {
        if (!LIB.on || player.rig !== rig) return;
        try {
          var r = baked(e, src); swapClip(e.slot, r.clip, r.clipNoArms, e.loop && e.inPlace ? r.stride : 0);
          // 撿起／放下：手碰到物品的時間點＝動作中手最低的時候
          var op = player.sm.opt; op.__def = op.__def || { grabContact: op.grabContact, releaseContact: op.releaseContact };
          if (e.slot === "grab") op.grabContact = Math.min(0.85, Math.max(0.2, r.info.handLow));
          if (e.slot === "release") op.releaseContact = Math.min(0.85, Math.max(0.2, r.info.handLow));
        }
        catch (err) { console.error(err); toast("「" + e.label + "」換算失敗：" + err.message); }
      }, function (err) { console.error(err); toast("「" + e.label + "」載入失敗"); });
    });
    LIB.info = LIB.on ? "基本動作   Mixamo（" + n + " 個已下載，其餘仍用程式動作）" : "";
  }
  function preview(e, quiet) {
    if (!e.file) { toast("「" + e.label + "」還沒下載｜Mixamo 搜尋：" + e.search + (e.inPlace ? "（勾 In Place）" : "")); return; }
    if (player.sm.state !== "IDLE" && !quiet) { toast("先停下來，再預覽動作"); return; }   // 技能鈕施放（quiet）：移動中也可以
    if (!quiet) toast("載入「" + e.label + "」…");
    return srcOf(e).then(function (src) {
      var r = baked(e, src), nm = "mx_" + e.id;
      player.lib.clips[nm] = r.clip;
      if (quiet && player.sm.state !== "IDLE") { if ((player.sm.state === "JUMP" || player.sm.state === "CLIMB") || !player.anim.playUpper) return 0; player.anim.playUpper(nm, { fade: 0.2, once: true }); emoFace(e, r); return r.info.duration; }   // 移動中：上半身施法
      if (player.sm.state !== "IDLE") return 0;
      if (quiet && e.emo && player.anim.stopUpper) player.anim.stopUpper(0.2);      // 換情緒：剛才邊走邊做的上半身動作讓位
      player.anim.play(nm, { fade: 0.25, once: quiet || !e.loop, restart: true, upperOnMove: !!quiet });
      if (quiet) emoFace(e, r); else setFace(e.face);
      if (!quiet) toast("▶ " + e.label + "（" + r.info.duration.toFixed(1) + " 秒）" + (e.loop ? "｜移動就會停止" : "") + (e.note ? "｜" + e.note : ""));
      return r.info.duration;
    }, function (err) { console.error(err); if (!quiet) toast("「" + e.label + "」載入失敗：" + (err && err.message || err)); throw err; });
  }
  // 技能姿態只給有法杖／書的導師造型（背包客沒有）
  function catOk(id) { var c = CHARS[charIdx]; return id !== "skill" || !!(c && c.glb && c.glb.props && !c.glb.basic); }
  function renderAnims() {
    if (!catOk(LIB.cat)) LIB.cat = "basic";
    var vis = LIB.list.filter(function (e) { return catOk(e.cat); });
    var have = vis.filter(function (e) { return e.file; }).length;
    $("#anim-count").textContent = "已收錄 " + have + " / " + vis.length;
    $("#anim-cats").innerHTML = LIB.cats.filter(function (c) { return catOk(c.id); }).map(function (c) {
      var k = LIB.list.filter(function (e) { return e.cat === c.id; }), h = k.filter(function (e) { return e.file; }).length;
      return '<button data-acat="' + c.id + '" class="' + (c.id === LIB.cat ? "on" : "") + '">' + c.label + " " + h + "/" + k.length + "</button>";
    }).join("");
    $("#anim-list").innerHTML = LIB.list.filter(function (e) { return e.cat === LIB.cat; }).map(function (e) {
      return '<button data-anim="' + e.id + '" class="' + (e.file ? "" : "miss") + '" title="Mixamo：' + e.search + '">' + (e.file ? "▶ " : "⬇ ") + e.label + (e.slot ? "<i>基本</i>" : "") + "</button>";
    }).join("");
    var EX = NS.FaceDecal ? NS.FaceDecal.EXPR : {};               // 表情按鈕
    $("#face-row").innerHTML = '<span>表情</span><button data-face="normal">平常</button>' + Object.keys(EX).map(function (k) { return '<button data-face="' + k + '">' + EX[k].label + "</button>"; }).join("");
  }
  function emoFace(e, r) { var f = player.rig && player.rig.__face; if (f && e.face) f.play(e.face, r.info.duration); }   // 技能鈕施放的情緒：換臉到動作結束（邊走邊做也維持）
  function timedFace() { var f = player.rig && player.rig.__face; return !!(f && f.timed); }
  function setFace(n) { var f = player.rig && player.rig.__face; if (f) f.set(n || "normal"); }
  function onFinished(name) { if (/^mx_/.test(name) && player.sm.state === "IDLE") { player.sm.locoClip = null; if (!timedFace()) setFace("normal"); } }   // 預覽播完回到待機
  player.on("state", function (e) { if (e && e.to !== "IDLE" && !timedFace()) setFace("normal"); });   // 開始移動就換回平常的臉
  if (NS.FaceDecal) NS.FaceDecal.bindCelebrate(player);           // 慶祝＝開心（預設情緒）
  player.anim.on("finished", onFinished);
  player.on("character", function () { player.anim.on("finished", onFinished); applyBase(); });   // 換角色後重新套用
  renderAnims(); refreshSkillUI();
  if (LIB.on) applyBase();
  w.__mfLab = { LIB: LIB, player: player, srcOf: srcOf, baked: baked };   // 除錯用（動作庫檢查）

  /* ================= 鏡頭 ================= */
  /* 鏡頭：第三人稱斜後方，跟著角色的高度（Z）；上下拖曳＝仰角／俯視
   *   pitch：鏡頭仰角（弧度，0.4＝正常視角；負＝從低處往上看、大＝往下俯視），放開後維持拖曳後的角度
   *   zoom：縮放（1＝正常；電腦滾輪、手機／平板雙指開合） */
  var cam = { yaw: 0, dist: 4.4, height: 2.35, pitch: 0.4, pitch0: 0.4, zoom: 1, look: new THREE.Vector3(), pos: new THREE.Vector3(), target: new THREE.Vector3() };
  /* 鏡頭模式（2027-01-02）：norm 平常、mob 一般怪獸、boss／fly 噴火龍在地面／飛行、v25 玩家選的 2.5D（ViewMode.js）
   *   怪獸追過來或靠近 7 公尺內自動拉高拉遠，10 公尺內都沒有怪 4 秒後回復。2.5D 時一般怪獸不切換，只有噴火龍會（俯視看不到飛起來的龍）。
   *   VIEWS＝預設的俯角、縮放；每種模式各自記住玩家手動調過的值。除了 2.5D，方向都由玩家決定 */
  var VIEW = NS.ViewMode, VIEWS = { norm: [0.4, 1], mob: [0.66, 2.2], boss: [0.5, 2.7], fly: [0.06, 2.7], v25: [VIEW ? VIEW.PITCH : 0.87, 2.4] }, FIGHT = { tilt: 0.09, near: 7, far: 10, hold: 4 };
  var fight = { on: false, t: 0, chk: 0, kind: "mob", k: 0, mode: "norm", own: {}, tk: 0 };
  cam.tp = cam.pitch; cam.tz = cam.zoom;                          // 目標角度、目標縮放：切換時平順移過去；手動操作立刻生效
  function fightStep(dt) {
    fight.tk += ((fight.mode !== "norm" && fight.mode !== "v25" ? 1 : 0) - fight.tk) * (1 - Math.exp(-4 * dt));   // 2.5D 角色放在正中
    fight.k += ((fight.mode !== "norm" ? 1 : 0) - fight.k) * (1 - Math.exp(-4 * dt));
    if ((fight.chk -= dt) <= 0) {
      fight.chk = 0.2; var P = player.controller.pos, hot = false, warm = false, kind = null;
      if (typeof mons !== "undefined" && mons && !mons.dead) mons.list.forEach(function (m) {
        if (m.site !== mons.site || !m.ready || m.down || (m.hidden && !m.aggro)) return;      // 隱形的怪不觸發，才不會洩漏位置
        var d = Math.hypot(m.x - P.x, m.z - P.z) - (m.r || 0), b = m.def.boss; if (Math.abs(m.y - P.y) > (b ? 30 : 6)) return;
        if (m.aggro || d < (b ? 14 : FIGHT.near)) hot = true; if (m.aggro || d < (b ? 18 : FIGHT.far)) { warm = true; if (b) kind = m.y - P.y > 2 ? "fly" : "boss"; }
      });
      if (warm) fight.t = 0; else fight.t += 0.2;
      if (mons && mons.site !== fight.site) { fight.site = mons.site; if (fight.on) fight.t = FIGHT.hold; }   // 換場景：立刻回到平常視角
      if (warm) fight.kind = kind || "mob";
      if (!fight.on && hot) fight.on = true; else if (fight.on && !warm && (fight.t >= FIGHT.hold || (mons && mons.dead))) fight.on = false;
      var top = VIEW && VIEW.on(), md = fight.on && (!top || fight.kind !== "mob") ? fight.kind : top ? "v25" : "norm";
      if (md !== fight.mode) { fight.mode = md; cam.v25 = md === "v25"; var F = fight.own[md] || VIEWS[md]; cam.tp = F[0]; cam.tz = F[1]; }
    }
    var e = 1 - Math.exp(-3 * dt); cam.pitch += (cam.tp - cam.pitch) * e; cam.zoom += (cam.tz - cam.zoom) * e;
  }
  function camHand() { fight.own[fight.mode] = [cam.tp, cam.tz]; }   // 手動調過：以玩家的為準，下次同一種情況沿用
  var ZOOM = [0.45, 2.8];
  var PITCH = [-0.55, 1.35];
  if (w.__mfLab) { w.__mfLab.cam = cam; w.__mfLab.fight = fight; }
  function camGround(x, z) { var C0 = player.controller; return sks && sks.terrain ? Math.max(0, sks.terrain.groundAt(x, z)) : C0.groundAt ? Math.max(0, C0.groundAt(x, z)) : 0; }
  function updateCamera(dt, snap) {
    var P = player.controller.pos, portrait = w.innerHeight > w.innerWidth;
    var R = Math.hypot(cam.dist, cam.height - 0.5) * (portrait ? 1.3 : 1) * cam.zoom;   // 鏡頭到角色的距離（zoom＝1 時和正常視角一樣遠）
    var ky = snap ? 1 : 1 - Math.exp(-6 * dt);
    // 跟隨：把這一格內角色的移動算進去，落後距離只跟速度有關、跟幀數無關（原本幀數一起伏，角色就在畫面裡前後抖）
    var ek = snap ? 0 : Math.exp(-8 * dt), lg = snap || !cam.px ? 0 : (1 - ek) / (8 * Math.max(dt, 1e-4)); if (!cam.px) cam.px = { x: P.x, z: P.z };
    var mx = P.x - cam.px.x, mz = P.z - cam.px.z; if (mx * mx + mz * mz > 9) lg = 1; cam.px.x = P.x; cam.px.z = P.z;
    cam.target.x = P.x + (cam.target.x - (P.x - mx)) * ek - mx * lg; cam.target.z = P.z + (cam.target.z - (P.z - mz)) * ek - mz * lg;
    cam.target.y += (P.y + 0.55 - cam.target.y) * ky;   // 角色高度（爬上高台、掉進坑裡都跟著）
    var cp = Math.cos(cam.pitch), T = cam.target;
    cam.pos.set(T.x + Math.sin(cam.yaw) * cp * R, T.y + Math.sin(cam.pitch) * R, T.z + Math.cos(cam.yaw) * cp * R);
    var g = camGround(cam.pos.x, cam.pos.z) + 0.3;               // 不鑽到地面、土塊裡
    if (cam.pos.y < g) cam.pos.y = g;
    cam.look.set(T.x, T.y + (cam.pitch < 0 ? -cam.pitch * R * 0.4 : 0), T.z);   // 仰角：鏡頭貼近地面、視線往上抬
    camera.position.copy(cam.pos); camera.lookAt(cam.look); if (fight.tk > 0.001) camera.rotateX(FIGHT.tilt * fight.tk);   // 戰鬥時角色放低一點，前方看得更遠
    sun.position.set(P.x + 3, P.y + 6, P.z + 4); sun.target.position.set(P.x, P.y, P.z);   // 影子跟著角色高度（多場景有起伏地形）
  }
  function resize() {
    var W = canvas.clientWidth || w.innerWidth, H = canvas.clientHeight || w.innerHeight;
    renderer.setSize(W, H, false); camera.aspect = W / H; if (SCN && SCN.bloom) SCN.bloom.resize(W, H);
    camera.fov = W < H ? 52 : 40; camera.updateProjectionMatrix();
  }
  w.addEventListener("resize", resize); resize();
  // 手機轉向時尺寸回報常延遲：持續檢查，一變就重算，避免畫面被壓扁
  (function(){var lw=-1,lh=-1;function chk(){var cw=canvas.clientWidth,ch=canvas.clientHeight;if(cw!==lw||ch!==lh){lw=cw;lh=ch;resize();}}chk();addEventListener('orientationchange',function(){[80,250,500,900,1500].forEach(function(t){setTimeout(chk,t)})});if(window.visualViewport)visualViewport.addEventListener('resize',chk);setInterval(chk,300)})();
  updateCamera(0, true);
  // 縮放：電腦滾輪、手機／平板雙指開合（兩根手指都放在鏡頭區）
  (function camZoom() {
    function setZoom(z) { var k = z / cam.zoom; cam.tz = Math.max(ZOOM[0], Math.min(ZOOM[1], cam.tz * k)); cam.zoom = Math.max(ZOOM[0], Math.min(ZOOM[1], z)); camHand(); }
    canvas.addEventListener("wheel", function (e) { e.preventDefault(); setZoom(cam.zoom * (1 + Math.sign(e.deltaY) * Math.min(0.2, Math.abs(e.deltaY) * 0.0012))); }, { passive: false });
    var ch = input.camHandler; if (!ch) return;
    var pts = new Map(), d0 = ch.onDown, m0 = ch.onMove, u0 = ch.onUp;
    ch.multi = true;                                             // 讓第二根手指也能落在鏡頭區
    function spread() { var a = Array.from(pts.values()); return a.length < 2 ? 0 : Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); }
    ch.onDown = function (p) { pts.set(p.id, { x: p.x, y: p.y }); if (pts.size === 1) d0.call(ch, p); };
    ch.onMove = function (p) {
      var o = pts.get(p.id); if (!o) return;
      if (pts.size >= 2) { var b = spread(); o.x = p.x; o.y = p.y; var a2 = spread(); if (a2 > 0 && b > 0) setZoom(cam.zoom * b / a2); return; }   // 雙指：開合縮放（不轉鏡頭）
      o.x = p.x; o.y = p.y; m0.call(ch, p);
    };
    ch.onUp = function (p, c) {
      pts.delete(p.id); u0.call(ch, p, c);
      if (pts.size === 1) { var r = Array.from(pts.values())[0]; ch._lx = r.x; ch._ly = r.y; }   // 剩一根手指：從目前位置繼續拖，不會跳
    };
  })();

  /* ================= HUD ================= */
  var toastT = 0;
  function toast(msg) { var t = $("#toast"); t.textContent = msg; t.classList.add("on"); toastT = 1.8; }
  var placed = {};
  function goalCount() { return Object.keys(placed).filter(function (k) { return placed[k]; }).length; }
  function setGoalChip() { $("#st-goal").textContent = "目標 " + goalCount() + "/3"; }

  player.on("action", function (e) {
    var r = e.result;
    if (!r.ok && r.message) toast(r.message);
    if (!r.ok && r.reason === "busy") { CK.tick("lockBusy"); }
    if (!r.ok && r.reason === "airborne") { CK.tick("noDouble"); }
    if (r.ok) {
      var t = e.type === "action" ? (inter.busy === "grab" ? "grab" : "release") : e.type;
      if (e.meta && e.meta.moving) CK.tick("move_" + t);
      if (e.meta && e.meta.source === "touch" && e.meta.moving) CK.tick("mt_" + t);
      if (e.meta && e.meta.source === "touch") CK.tick("mtButton");
    }
  });
  input.on("blocked", function (id) { if (id === "action") CK.tick("lockBusy"); });
  input.on("press", function (id) { if (id === "sprint" && input.joystick.value.active) CK.tick("mt_sprint"); });
  input.on("touchcancel", function () { CK.flag.cancelled = true; });

  inter.on("grabDone", function (it) { CK.tick("grab"); CK.flag.heldSince = performance.now(); toast("抓到了：" + it.icon + " " + it.name); });
  inter.on("placed", function (e) {
    CK.tick("release"); CK.tick("placeOk");
    if (e.place.kind === "goal") { placed[e.item.id] = true; toast(e.item.icon + " 放進目標了！"); }
    else { placed[e.item.id] = false; if (e.place.kind === "stump") toast("放在木樁上了"); }
    setGoalChip();
  });
  inter.on("grabStart", function (it) { placed[it.id] = false; setGoalChip(); });
  player.on("state", function (e) {
    $("#st-state").textContent = e.to;
    if (e.to === "WALK") CK.tick("walk");
    if (e.to === "RUN") CK.tick("run");
    if (e.to === "JUMP") CK.tick("jump");
    if (e.to === "CELEBRATE") CK.tick("celebrate");
    if (e.to === "CARRY") CK.tick("carryState");
    if (e.from === "CELEBRATE" || e.from === "RELEASE" || e.from === "GRAB") CK.tick("backNormal");
    if (e.from === "JUMP" && (e.to === "IDLE" || e.to === "WALK" || e.to === "RUN" || e.to === "CARRY")) CK.tick("jumpBack");
  });

  // 工具列
  var openPop = null;
  function hasSkills() { var c = CHARS[charIdx]; return !!(c && c.glb && c.glb.props && !c.glb.basic); }
  function canSlots() { var c = CHARS[charIdx]; return hasSkills() || NS.SkillBook.get() <= 2 && !!(c && c.glb && c.glb.face); }   // 日・生活、月・情緒：有表情貼片的造型都能用（含背包客）
  var skillPlaying = {};
  // 技能施放手感（點一下／拖曳瞄準／輸入緩衝／冷卻／名稱提示）：共用 SkillCaster
  var caster = NS.SkillCaster({ input: input, player: player, n: SS.N, camYaw: function () { return cam.yaw; }, entry: SS.entry, enabled: canSlots, keyIndex: SS.keyIndex,
    play: function (e) { if (e.act === "fishing") return fishing ? fishing.use() : Promise.reject(new Error("釣魚未載入")); skillPlaying["mx_" + e.id] = 1; return preview(e, true); } });
  // 生活技能「釣魚」：只有池塘和河流能釣（原練習場的釣魚池、竹林溪澗的溪水）
  var fishing = NS.Fishing ? new NS.Fishing({ THREE: THREE, scene: scene, player: player, base: "", toast: function (t) { toast(t); },
    loadClip: function (id) { var e = LIB.list.filter(function (x) { return x.id === id; })[0]; return srcOf(e).then(function (s) { return baked(e, s).clip; }); },
    waterAt: function (x, z) { if (inField()) return at("pond") ? POND.at(x, z) : null; var h = SCN.h; return h && h.waterAt ? h.waterAt(x, z) : null; }, placeAt: function () { return inField() ? "pool" : "brook"; }, cam: function () { return cam; },
    keyText: function () { return input.touchUI ? "釣魚鈕" : "Q"; } }) : null;
  w.__fish = fishing;                                        // 除錯用
  function castSkill(i) { caster.request(i, null); }
  setInterval(function () {   // 技能鈕放完回到待機（不要停在最後一格）
    var n = player.anim.cur, a = player.anim.curAction;
    if (skillPlaying[n] && a && a.paused && player.sm.state === "IDLE") { delete skillPlaying[n]; player.anim.play("idle", { fade: 0.35 }); }
  }, 250);
  function refreshSkillUI() {
    NS.SkillBook.setChar(CHARS[charIdx]);               // 地水火風光技能書跟著造型的元素
    var on = hasSkills(), btn = $('[data-cmd="skills"]'); if (btn) btn.hidden = !on;
    if (!on && !$("#skills").hidden) $("#skills").hidden = true;
    var ch = CHARS[charIdx]; SS.refresh(canSlots(), !!(ch && ch.glb && ch.glb.face));
    if (sks) { sks.refresh(); placeSpecial(); }   // 有位置編號的技能（能量球 1、範圍魔法 3、元素導師特殊技能 4～8）   // 技能 1 能量球、技能 3 範圍魔法（CharacterSkillSystem）跟著顯示／隱藏
  }
  function renderSkills() { $("#skill-slots").innerHTML = SS.panelHTML(!!sks); }
  SS.bindPanel($("#skill-slots"));
  SS.onChange(function () { if (!$("#skills").hidden) renderSkills(); });
  NS.SkillBook.on(function () { refreshSkillUI(); });   // 換技能書：特殊技能只在元素書顯示，技能欄換成那本書的內容
  function toggle(id) { var el = $("#" + id), on = el.hidden; ["views", "debug", "check", "anims", "skills"].forEach(function (k) { $("#" + k).hidden = true; }); el.hidden = !on; openPop = on ? id : null; if (id === "check" && on) CK.render(); }
  stage.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    var cmd = b.dataset.cmd;
    if (cmd === "preview") { w.location.href = "../device-preview.html?page=lab&from=lab&char=" + encodeURIComponent(CHARS[charIdx].id) + (EMBED ? "&embed=1" : ""); return; }
    if (cmd === "char") { charIdx = (charIdx + 1) % CHARS.length; applyChar(); CK.tick("swapChar"); }
    else if (cmd === "anims") { renderAnims(); toggle("anims"); }
    else if (cmd === "skills") { if (!input.touchUI && SS.keyboard) SS.keyboard.open(); else { renderSkills(); toggle("skills"); } }   // 電腦：鍵盤視窗；觸控：6 格選單
    else if (cmd === "outfit") {
      if (CHARS[charIdx].glb) { toast("AI 模型的換裝＝換成另一套模型"); return; }
      outfitIdx = (outfitIdx + 1) % OUTFIT_KEYS.length; player.setCharacter(charSpec()); toast("換裝：" + ["森林綠", "天空藍", "夕陽橘"][outfitIdx]); CK.tick("swapChar");
    }
    else if (cmd === "room") { if (ROOMS) ROOMS.pick(); }
    else if (cmd === "views") toggle("views");
    else if (cmd === "debug") toggle("debug");
    else if (cmd === "check") toggle("check");
    else if (cmd === "check-reset") { CK.reset(); }
    else if (cmd === "celebrate") input.push("celebrate", "keyboard");
    if (b.dataset.acat) { LIB.cat = b.dataset.acat; renderAnims(); }
    if (b.dataset.face) { if (!(player.rig && player.rig.__face)) toast("這個角色還沒有表情貼片"); else { setFace(b.dataset.face); toast("表情：" + player.rig.__face.label(b.dataset.face)); } }
    if (b.dataset.anim) { var ae = LIB.list.filter(function (x) { return x.id === b.dataset.anim; })[0]; if (ae) preview(ae); }
    if (b.dataset.view) {
      var off = { front: 0, left: -Math.PI / 2, back: Math.PI, right: Math.PI / 2 }[b.dataset.view];
      player.controller.faceTo(cam.yaw + off);
      CK.view[b.dataset.view] = true; if (Object.keys(CK.view).length >= 4) CK.tick("turn4");
    }
    if (b.dataset.fps != null) { fpsCap = +b.dataset.fps; d.querySelectorAll("[data-fps]").forEach(function (x) { x.classList.toggle("on", x === b); }); if (fpsCap) CK.tick("fps" + fpsCap); }
    if (b.dataset.ui) { input.setTouchUI(b.dataset.ui === "touch"); }
    if (b.dataset.stress != null) stressRun();
    if (b.dataset.onehit != null && mons) {   // GM 測試：一擊斃殺（快速測怪獸死亡、重生）
      mons.oneHit = b.dataset.onehit === "1"; try { w.localStorage.setItem("mf-lab-onehit", mons.oneHit ? "1" : "0"); } catch (e) {}
      d.querySelectorAll("[data-onehit]").forEach(function (x) { x.classList.toggle("on", x === b); });
      toast(mons.oneHit ? "⚔️ 一擊斃殺：開啟（任何技能打中怪獸都直接打倒）" : "一擊斃殺：關閉");
    }
  });
  // 右上「⚙️ 設定」下拉選單：角色選擇點進去選；其他項目打開各自的面板並收起選單
  (function () {
    var mb = $("#hud-menu-btn"), mn = $("#hud-menu"), list = $("#hud-list"), sub = $("#hud-sub");
    function show(on) { mn.hidden = !on; mb.setAttribute("aria-expanded", on ? "true" : "false"); if (on) back(); }
    // 從選單打開的面板（動作庫、技能設定、轉身、驗收清單、除錯資訊）右上角都有「‹ 返回」：關掉面板、回到設定選單
    ["views", "skills", "anims", "debug", "check"].forEach(function (id) {
      var p = $("#" + id); if (!p) return;
      var bar = d.createElement("div"); bar.className = "pop-bar";
      bar.innerHTML = '<button type="button" class="pop-back">‹ 返回</button>';
      p.insertBefore(bar, p.firstChild);
      bar.firstChild.addEventListener("click", function (e) { e.stopPropagation(); p.hidden = true; openPop = null; setTimeout(function () { show(true); }, 0); });
    });
    function back() { sub.hidden = true; list.hidden = false; }
    function openChar() {
      sub.innerHTML = '<div class="sub-hd"><button data-back>‹ 返回</button><b>角色選擇</b></div>' +
        CHARS.map(function (c, i) { return '<button data-ci="' + i + '"' + (i === charIdx ? ' class="on"' : "") + ">" + c.label + "</button>"; }).join("");
      list.hidden = true; sub.hidden = false;
    }
    function openScene() {                                       // 場景選擇：原練習場＋五大元素場景（還沒做好的顯示「製作中」）
      var K = w.MFSceneKit, cur = w.__lab && w.__lab.scenes() ? w.__lab.scenes().cur : "field";
      var rows = [{ id: "field", name: "原練習場", ready: true }].concat(K ? K.list() : []);
      sub.innerHTML = '<div class="sub-hd"><button data-back>‹ 返回</button><b>場景選擇</b></div>' +
        rows.map(function (r) { return '<button data-scn="' + r.id + '"' + (r.id === cur ? ' class="on"' : "") + (r.ready ? "" : " disabled") + ">" + r.name + (r.ready ? "" : "（製作中）") + "</button>"; }).join("");
      list.hidden = true; sub.hidden = false;
    }
    mb.addEventListener("click", function () { show(mn.hidden); });
    list.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      if (b.dataset.sub === "char") openChar();
      else if (b.dataset.sub === "scene") openScene();
      else if (b.hasAttribute("data-close")) setTimeout(function () { show(false); }, 0);
    });
    sub.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      if (b.hasAttribute("data-back")) return back();
      if (b.dataset.scn) { if (w.__labScene) w.__labScene(b.dataset.scn, function () { show(false); }); return; }
      var i = +b.dataset.ci; if (isNaN(i)) return;
      if (i !== charIdx) { charIdx = i; applyChar(); CK.tick("swapChar"); }
      openChar();
    });
    d.addEventListener("pointerdown", function (e) { if (!mn.hidden && !e.target.closest(".hud-menu")) show(false); }, true);
  })();
  var spin = $("#spin");
  d.querySelector('[data-cmd="char"]').textContent = CHARS[charIdx].label;

  // 調整參數
  function tune(id, key, fmt) {
    var el = $("#tune-" + id), v = $("#tune-" + id + "-v");
    el.value = player.controller.p[key]; v.textContent = fmt(el.value);
    el.addEventListener("input", function () { player.controller.p[key] = +el.value; v.textContent = fmt(el.value); });
  }
  tune("run", "runSpeed", function (x) { return (+x).toFixed(1) + " m/s"; });
  tune("jump", "jumpHeight", function (x) { return (+x).toFixed(2) + " m"; });

  /* ================= 驗收清單 ================= */
  var CK = {
    key: "mfc-lab-check-" + (device.touch ? device.kind : "desktop"),
    done: {}, flag: {}, view: {},
    groups: [
      ["角色動畫", [["idle", "待機：呼吸、眨眼、偶爾轉頭"], ["walk", "走路"], ["run", "衝刺（跑步）"], ["jump", "跳躍：下蹲 → 起跳 → 滯空 → 落地"], ["turn4", "轉身：正面、左側、背面、右側（連續旋轉）", "按 🔄 轉身 逐一點四個方向"], ["grab", "抓取動畫"], ["release", "放下動畫"], ["celebrate", "慶祝"], ["swapChar", "切換角色或換裝，動畫照常"]]],
      ["多點觸控", [["mtJoy", "左手搖桿可控制上下左右", "推動搖桿走一段"], ["mtDiag", "斜向移動"], ["mtButton", "右手可獨立執行技能"], ["mt2", "左右手同時操作（偵測到 2 指以上）"], ["mt_sprint", "搖桿推到底自動跑步"], ["mt_jump", "移動＋跳躍"], ["mt_grab", "移動＋抓取"], ["mt_release", "移動＋放下"], ["mt_celebrate", "移動＋其他技能（慶祝）"], ["mtRecover", "觸控中斷後恢復正常", "例如滑出畫面、切到別的 App 再回來，然後再推搖桿"]]],
      ["物品互動", [["grab", "抓取附近物品"], ["autoRelease", "抓取後按鈕自動變成「放下」"], ["autoGrab", "放下後按鈕自動恢復「抓取」"], ["follow", "物品跟著手部移動（拿著走 2 秒）"], ["lockBusy", "抓取／放下進行中，重複按會被鎖定"], ["placeOk", "放下時落在地面或平台上，不穿透"]]],
      ["角色狀態", [["airCtl", "跳躍中仍能控制方向"], ["noDouble", "空中不能再跳（不會無限連跳）"], ["carryState", "持有物品時使用抱持移動"], ["jumpBack", "跳躍結束回到移動或待機"], ["backNormal", "抓取／放下／慶祝結束後回到正常狀態"]]],
      ["效能", [["fps30", "30 FPS 下速度一致", "⚙️ 中選 30"], ["fps60", "60 FPS", "⚙️ 中選 60"]]]
    ],
    load: function () { try { this.done = JSON.parse(localStorage.getItem(this.key) || "{}"); } catch (e) { this.done = {}; } },
    save: function () { try { localStorage.setItem(this.key, JSON.stringify(this.done)); } catch (e) {} },
    tick: function (k) { if (this.done[k]) return; this.done[k] = Date.now(); this.save(); if (!$("#check").hidden) this.render(); },
    reset: function () { this.done = {}; this.view = {}; this.save(); this.render(); },
    render: function () {
      var self = this, total = 0, ok = 0, h = "";
      this.groups.forEach(function (g) {
        h += "<h4>" + g[0] + "</h4><ul>";
        g[1].forEach(function (it) { total++; var on = !!self.done[it[0]]; if (on) ok++; h += '<li class="' + (on ? "ok" : "") + '"><i></i><div>' + it[1] + (it[2] ? "<small>" + it[2] + "</small>" : "") + "</div></li>"; });
        h += "</ul>";
      });
      h += '<div class="sum">已通過 ' + ok + " / " + total + " 項（自動偵測，存在這台裝置）。</div>";
      $("#check-list").innerHTML = h;
      $("#check-dev").textContent = { phone: "手機", tablet: "平板", desktop: "電腦" }[device.touch ? device.kind : "desktop"] + (device.iOS ? "・iOS" : device.android ? "・Android" : "");
    }
  };
  CK.load();

  /* ---- 10 人同時暴擊壓力測試（除錯資訊 → 10 人暴擊；網址 ?stress=1 進場後自動開始）---- */
  function stressRun() {
    if (!DN || DN.st) return; var box = $("#stress-box"), el = $("#stress-out"); $("#debug").hidden = true; box.hidden = false; $("#stress-box button").onclick = function () { box.hidden = true; };
    DN.stress({
      spot: function (i) { var C = player.controller, a = cam.yaw + Math.PI + (i - 4.5) * 0.16, r = 2.2 + (i % 3) * 0.7; return new THREE.Vector3(C.pos.x + Math.sin(a) * r, C.pos.y + 0.5 + (i % 2) * 0.35, C.pos.z + Math.cos(a) * r); },
      step: function (n, i, m) { el.textContent = "測試中 " + i + "／" + m + "：" + n + "（約 " + (m - i + 1) * 6 + " 秒，請不要切換畫面）"; },
      done: function (R) { el.textContent = "10 人同時暴擊，每秒 40 次（" + (device.kind === "phone" ? "手機" : "電腦") + "）\n" + R.map(function (r) { return r.name + "：平均 " + r.fps + " FPS，特效花費 " + r.cost.toFixed(2) + " 毫秒"; }).join("\n"); w.__stress = R; }
    });
  }
  /* ================= 技能＋特效（CharacterSkillSystem／VFXManager）＋練習靶 ================= */
  var LOWFX = device.kind === "phone" || QS.fx === "low";       // 手機：低效能特效模式（粒子減半）
  var vfx = NS.VFXManager ? new NS.VFXManager({ THREE: THREE, scene: scene, low: LOWFX }) : null;
  var DUMMIES = [];
  STN = "dummy";
  (function () {   // 練習靶：被能量球打到會搖晃、閃光、跳出傷害數字；HP 歸零倒下，2.5 秒後站起來
    var red = clay(0xd9534f), white = clay(0xfff4e6), wood = clay(0xa8774f);
    [[-1.7, -4.2], [1.9, -4.7], [-3.8, -7.2]].forEach(function (p, i) { DUMMIES.push(mkDummy(p, i, field, 100)); inter.obstacles.push({ x: p[0], z: p[1], r: 0.3 }); });
    /** 做一個練習靶；技能練習場也用（SkillRooms 的 o.dummy） */
    function mkDummy(p, i, par, hp) {
      var g = new THREE.Group(), body = new THREE.Group(); g.position.set(p[0], 0, p[1]); g.add(body); par.add(g);
      var post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.0, 12), wood); post.position.y = 0.5; body.add(post);
      var mats = [];
      [[0.95, 0.26, red], [1.15, 0.2, white], [1.32, 0.13, red]].forEach(function (r) { var m = r[2].clone(); mats.push(m); var t = new THREE.Mesh(new THREE.CylinderGeometry(r[1], r[1], 0.12, 20), m); t.position.y = r[0]; body.add(t); });
      var hm = white.clone(); mats.push(hm); var head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), hm); head.position.y = 1.52; body.add(head);
      var base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.08, 18), wood); base.position.y = 0.04; g.add(base);
      g.traverse(function (o) { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
      var t = { id: "dummy" + i, x: p[0], z: p[1], r: 0.27, h: 1.65, hp: hp, hpMax: hp, g: g, body: body, mats: mats, wob: 0, wv: 0, ax: new THREE.Vector3(1, 0, 0), flash: 0, down: false, downT: 0, fall: 0 };
      t.hit = function (dmg, pos, dir, r) {
        if (t.down) return;
        t.hp -= dmg; t.flash = 1; t.wv += 5 + dmg * 0.25; t.ax.set(dir.z, 0, -dir.x).normalize();
        popNum(new THREE.Vector3(t.x, 1.9, t.z), "-" + dmg, t.hp <= 0, r && r.crit ? "crit" : "");
        if (t.hp <= 0) { t.down = true; t.downT = 2.5; t.hp = 0; }
      };
      return t;
    }
    DUMMIES.make = mkDummy;
  })();
  STN = "partner";
  // 練習夥伴（風元素特殊技能 2「氣流鎖鏈」）：多人連線前代替隊友的木偶。平常在右前方來回走，連線後跟著玩家走、一起加速
  var PARTNER = (function () {
    var g = new THREE.Group(), wood = clay(0xc99a63), dk = clay(0x8a5f38), teal = clay(0x35b99a), way = [[5.6, -11.5], [12.5, -11.5]], i = 1, wait = 0, ph = 0;
    function m(geo, mt, x, y, z, p) { var q = new THREE.Mesh(geo, mt); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; (p || g).add(q); return q; }
    m(new THREE.CylinderGeometry(0.13, 0.19, 0.34, 14), teal, 0, 0.44, 0); m(new THREE.SphereGeometry(0.23, 22, 16), wood, 0, 0.83, 0); m(new THREE.TorusGeometry(0.135, 0.045, 8, 20), clay(0xf2fff9), 0, 0.62, 0).rotation.x = Math.PI / 2; var tail = m(new THREE.BoxGeometry(0.1, 0.03, 0.34), clay(0xf2fff9), 0.06, 0.6, -0.27);
    [-0.08, 0.08].forEach(function (x) { m(new THREE.SphereGeometry(0.026, 10, 8), dk, x, 0.85, 0.212); }); m(new THREE.TorusGeometry(0.05, 0.011, 6, 12, Math.PI), dk, 0, 0.785, 0.216).rotation.z = Math.PI; m(new THREE.ConeGeometry(0.07, 0.15, 8), teal, 0, 1.1, 0);
    var legs = [-0.08, 0.08].map(function (x) { var h = new THREE.Group(); h.position.set(x, 0.29, 0); g.add(h); m(new THREE.CylinderGeometry(0.05, 0.06, 0.26, 10), dk, 0, -0.14, 0, h); return h; }), arms = [-0.2, 0.2].map(function (x) { var h = new THREE.Group(); h.position.set(x, 0.56, 0); h.rotation.z = x * 1.2; g.add(h); m(new THREE.CylinderGeometry(0.04, 0.045, 0.26, 10), wood, 0, -0.12, 0, h); return h; });
    g.position.set(way[0][0], 0, way[0][1]); field.add(g);
    var t = { id: "partner", name: "練習夥伴", x: way[0][0], y: 0, z: way[0][1], r: 0.26, h: 1.0, buff: 1, linked: false, yaw: Math.PI / 2, obstacle: { id: "dummy_partner", x: way[0][0], z: way[0][1], r: 0.24, h: 1.05 } }; inter.obstacles.push(t.obstacle);
    t.g = g; t.moveTo = function (x, z, y) { t.x = x; t.z = z; t.y = y || 0; t.pulled = 0.15; sync(); }; t.link = function (k) { t.buff = k; t.linked = true; }; t.unlink = function () { t.buff = 1; t.linked = false; wait = 1.2; };
    // 托舉旋風：被吹上去，抓著蒲公英慢慢飄下來
    t.blow = function (q) { if (t.air || q.h < 3) return; t.air = { up: 1, q: q, a: Math.atan2(t.z - q.z, t.x - q.x) }; }; t.drift = { x: 0, z: 0 }; t.hands = function (out) { return out.set(t.x, t.y + 1.02, t.z); };
    t.fly = function (dt) {
      var F = t.air, q = F.q, C = player.controller, g; if (F.up) { t.y += 11 * dt; F.a += 4.2 * dt; t.x = q.x + Math.cos(F.a) * 0.5; t.z = q.z + Math.sin(F.a) * 0.5; t.yaw = -F.a; if (t.y >= q.y + q.h - 0.6) { F.up = 0; F.d = Math.atan2(way[i][0] - t.x, way[i][1] - t.z); } }
      else { t.gliding = true; t.y -= 1.9 * dt; t.drift.x = Math.sin(F.d) * 0.5; t.drift.z = Math.cos(F.d) * 0.5; if (Math.hypot(way[i][0] - t.x, way[i][1] - t.z) > 0.5) { t.x += Math.sin(F.d) * 1.5 * dt; t.z += Math.cos(F.d) * 1.5 * dt; } t.yaw = F.d; g = C.groundAt ? C.groundAt(t.x, t.z, t.y + 0.3) || 0 : 0; if (t.y <= g) { t.y = g; t.air = null; t.gliding = false; wait = 0.6; } }
      sync(); g = Math.sin(performance.now() / 300) * 0.12; legs[0].rotation.x = 0.2 + g; legs[1].rotation.x = 0.2 - g; arms[0].rotation.x = arms[1].rotation.x = -2.9; return true;
    };
    t.wind = 1; t.gale = function (k) { t.wind = k; }; t.ankle = function (s, out) { return legs[s].localToWorld(out.set(0, -0.2, 0)); };      // 領航風場的御風狀態
    function sync() { g.position.set(t.x, t.y, t.z); t.obstacle.x = t.x; t.obstacle.z = t.z; }
    t.update = function (dt, P0) {
      if (t.air && t.fly(dt)) { g.rotation.y = t.yaw; g.position.y = t.y; return; }
      var tx = t.linked ? P0.x : way[i][0], tz = t.linked ? P0.z : way[i][1], dx = tx - t.x, dz = tz - t.z, d = Math.hypot(dx, dz), v = 0; if (t.pulled > 0) t.pulled -= dt;
      if (!(t.pulled > 0)) { if (wait > 0) wait -= dt; else if (d > (t.linked ? 2.6 : 0.1)) v = Math.min((t.linked ? 2.6 : 1.3) * Math.max(t.buff, t.wind), d / dt); else if (!t.linked) { i = 1 - i; wait = 1.2; } }
      if (v && sks) { var x = t.x + dx / d * v * dt, z = t.z + dz / d * v * dt; if (sks.chainMove(t, x, z) || sks.chainMove(t, x, t.z) || sks.chainMove(t, t.x, z)) t.pulled = 0; else v = 0; }
      if (d > 0.2) t.yaw = NS.math.dampAngle(t.yaw, Math.atan2(dx, dz), 8, dt); g.rotation.y = t.yaw; ph += v * dt * 6.5; var s = v ? Math.sin(ph) * 0.65 : 0, fl = t.pulled > 0 ? 1 : 0; legs[0].rotation.x = fl ? -0.5 : s; legs[1].rotation.x = fl ? -0.3 : -s; arms[0].rotation.x = fl ? -1.7 : -s; arms[1].rotation.x = fl ? -1.7 : s; g.position.y = t.y + (v ? Math.abs(Math.cos(ph)) * 0.03 : 0) + fl * 0.12; tail.rotation.x = 0.35 - (v || fl ? 0.3 : 0) + Math.sin(ph * 1.3) * 0.08;
    };
    return t;
  })();
  var nums = [];
  var DN = NS.DamageNumbers ? new NS.DamageNumbers({ THREE: THREE, base: "fx/", low: device.kind === "phone" }) : null, dnCost = 0;
  /** 傷害數字（-N）與 MISS 用 DamageNumbers；其他文字（獲得物品、現形、招式名稱）照原本的方式。big＝打倒（和暴擊同樣式） */
  function popNum(pos, text, big, cls) {
    var q = DN && /^(🔥)?-(\d+)$/.exec(text);
    if (q) { DN.pop(pos, cls === "hurt" ? "hurt" : big || cls === "crit" ? "crit" : "hit", (cls === "hurt" ? "-" : "") + q[2]); return; }
    if (DN && text === "MISS") { DN.pop(pos, "miss"); return; }
    var e = d.createElement("div"); e.className = "fx-num" + (big ? " big" : "") + (cls ? " " + cls : ""); e.textContent = text; stage.appendChild(e);
    nums.push({ el: e, pos: pos.clone(), t: 0 });
  }
  (function () { var st = d.createElement("style"); st.textContent = ".fx-num{position:absolute;left:0;top:0;z-index:20;pointer-events:none;font:800 22px/1 system-ui,sans-serif;color:#fff3c4;-webkit-text-stroke:1px #a33a00;text-shadow:0 2px 6px rgba(120,30,0,.6);white-space:nowrap;will-change:transform,opacity}.fx-num.big{font-size:26px;color:#ffd36b}.fx-num.crit{color:#ffe14a;font-size:20px;-webkit-text-stroke:1px #8a3a00}.fx-num.heal{color:#d9ffb8;-webkit-text-stroke:1px #2f7a3a;text-shadow:0 2px 6px rgba(20,90,40,.55)}"; d.head.appendChild(st); })();
  function updateFx(dt) {
    DUMMIES.forEach(function (t) {
      t.wv += (-t.wob * 60 - t.wv * 6) * dt; t.wob += t.wv * dt;          // 彈簧搖晃
      if (t.down) { t.fall = Math.min(1, t.fall + dt * 3); t.downT -= dt; if (t.downT <= 0) { t.down = false; t.hp = t.hpMax; } }
      else t.fall = Math.max(0, t.fall - dt * 2.5);
      t.body.quaternion.setFromAxisAngle(t.ax, Math.max(-0.6, Math.min(0.6, t.wob * 0.08)) + t.fall * 1.45);
      if (t.flash > 0) { t.flash = Math.max(0, t.flash - dt * 4); t.mats.forEach(function (m) { m.emissive.setRGB(t.flash * 1.2, t.flash * 0.45, 0); }); }
    });
    if (!nums.length) return;
    var v = new THREE.Vector3(), W = canvas.clientWidth, H = canvas.clientHeight;
    for (var i = nums.length - 1; i >= 0; i--) {
      var n = nums[i]; n.t += dt;
      v.copy(n.pos); v.y += n.t * 0.9; v.project(camera);
      n.el.style.transform = "translate(" + ((v.x * 0.5 + 0.5) * W).toFixed(1) + "px," + ((-v.y * 0.5 + 0.5) * H).toFixed(1) + "px) translate(-50%,-50%) scale(" + (1 + Math.max(0, 0.3 - n.t) * 1.5).toFixed(2) + ")";
      n.el.style.opacity = String(Math.max(0, 1 - Math.max(0, n.t - 0.6) / 0.5));
      if (n.t > 1.1) { n.el.remove(); nums.splice(i, 1); }
    }
  }
  function loadClip(id) {   // 技能動作：動作庫的 Mixamo 動作 → 這個角色的骨架（和動作預覽共用快取）
    var e = LIB.list.filter(function (x) { return x.id === id && x.file; })[0];
    if (!e) return Promise.reject(new Error("動作庫沒有 " + id));
    return srcOf(e).then(function (src) { var r = baked(e, src), nm = "mx_" + e.id; player.lib.clips[nm] = r.clip; return { name: nm, duration: r.info.duration }; });
  }
  STN = "lift";
  /* ---- 搬運練習區（地元素特殊技能 2「巨岩搬運」）：右前方三個可以隔空舉起的重物＋兩塊機關壓板 ---- */
  var LIFT = [], PLATES = [];
  (function buildLiftCourse() {
    function obj(id, name, kind, x, z, r, h, build) {
      var g = new THREE.Group(); build(g); g.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      g.position.set(x, 0, z); field.add(g);
      var ob = { id: id, name: name, kind: kind, mesh: g, x: x, z: z, r: r, h: h };
      ob.obstacle = { id: "lift_" + id, x: x, z: z, r: r, h: h }; inter.obstacles.push(ob.obstacle);   // 放在地上時是實體（擋路、可以跳上去）
      LIFT.push(ob);
    }
    obj("boulder", "巨石", "boulder", 7.0, 5.0, 0.55, 0.95, function (g) {
      var m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 1), clay(0x8f8577)); m.scale.set(1.05, 0.86, 0.95); m.position.y = 0.47; g.add(m);
    });
    obj("cube", "機關方塊", "cube", 8.8, 6.6, 0.5, 0.8, function (g) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), clay(0x9a8a72)); m.position.y = 0.4; g.add(m);
      var rune = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.12, 0.82), new THREE.MeshBasicMaterial({ color: lin(0x2fe39a) })); rune.position.y = 0.4; g.add(rune);   // 碧綠符文帶
    });
    obj("crate", "重型資源箱", "crate", 6.2, 7.6, 0.5, 0.75, function (g) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.7), clay(0x9a6a3a)); m.position.y = 0.36; g.add(m);
      [-0.3, 0.3].forEach(function (x) { var b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.72), clay(0x5c5a58)); b.position.set(x, 0.36, 0); g.add(b); });   // 鐵箍
    });
    [[3.0, 8.2], [10.2, 3.4]].forEach(function (p, k) {
      var g = new THREE.Group(), base = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.8, 0.08, 32), clay(0x7a6a58)), top = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.06, 32), new THREE.MeshStandardMaterial({ color: lin(0x9a8a72), emissive: lin(0x0e5a34), emissiveIntensity: 0.2 }));
      base.position.y = 0.04; top.position.y = 0.1; g.add(base); g.add(top); g.position.set(p[0], 0, p[1]); field.add(g);
      PLATES.push({ id: "plate" + (k + 1), x: p[0], z: p[1], r: 0.8, mesh: g, top: top });
    });
  })();
  /* ---- 採集練習區（地元素特殊技能 4「大地脈衝」）：左側的礦石、藥草和散落的資源 ---- */
  STN = "hidden";
  /* ---- 隱藏物件區（水元素特殊技能 1「潮汐之眼」）：右前方，平常看不見的道路、寶箱與機關弱點 ---- */
  var HIDDEN = [];
  (function buildHidden() {
    var path = new THREE.Group();                                // 隱形道路：一串貼地的踏石，從 (8,-1.6) 彎向寶箱
    [[8, -1.6], [8.7, -2.4], [9.3, -3.3], [9.7, -4.3], [10.3, -5.1], [10.8, -5.9]].forEach(function (p, i) {
      var st = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.05, 6), new THREE.MeshStandardMaterial({ color: lin(0x9fdcf0), roughness: 0.4, emissive: lin(0x0d4a7a), emissiveIntensity: 0.5 }));
      st.position.set(p[0], 0.03, p[1]); st.rotation.y = i * 0.7; path.add(st);
    });
    field.add(path); HIDDEN.push({ id: "path1", kind: "path", name: "隱形道路", x: 9.4, z: -3.8, obj: path });
    var chest = new THREE.Group();                               // 隱藏寶箱
    var box = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.42, 0.48), new THREE.MeshStandardMaterial({ color: lin(0x8a5a2e), roughness: 0.7 })); box.position.y = 0.21; chest.add(box);
    var hinge = new THREE.Group(); hinge.position.set(0, 0.42, -0.24); chest.add(hinge);   // 箱蓋的鉸鏈在後緣
    var lid = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.7, 12, 1, false, 0, Math.PI), new THREE.MeshStandardMaterial({ color: lin(0x9c6a36), roughness: 0.6 })); lid.rotation.z = Math.PI / 2; lid.position.z = 0.24; hinge.add(lid);
    var band = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: lin(0xe8c45a), metalness: 0.6, roughness: 0.35 })); band.position.y = 0.3; chest.add(band);
    chest.position.set(11.3, 0, -6.6); chest.rotation.y = -0.6; field.add(chest);
    HIDDEN.push({ id: "chest1", kind: "chest", name: "隱藏寶箱", x: 11.3, z: -6.6, obj: chest, hinge: hinge, touchR: 1.2, loot: "水之結晶" });
    inter.obstacles.push({ x: 11.3, z: -6.6, r: 0.42, h: 0.6 });
    var pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.46, 1.8, 8), clay(0x8f8a80));   // 機關石柱（看得見）＋弱點符文（隱藏）
    pillar.position.set(9.2, 0.9, -7.6); pillar.castShadow = true; field.add(pillar);
    var pillarOb = { x: 9.2, z: -7.6, r: 0.48, h: 1.8 }; inter.obstacles.push(pillarOb);
    var weak = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 8, 6), new THREE.MeshStandardMaterial({ color: lin(0x7ff0ff), emissive: lin(0x1aa0d0), emissiveIntensity: 1 }));
    var core = new THREE.Mesh(new THREE.CircleGeometry(0.1, 6), new THREE.MeshBasicMaterial({ color: lin(0xd8fbff) })); core.position.z = 0.01; weak.add(core);
    weak.position.set(9.2, 1.1, -7.6 + 0.43); weak.rotation.x = -0.08; field.add(weak);   // 石柱朝向起點的那一面
    [[6.9, -2.7], [12.6, -3.4]].forEach(function (p, i) {        // 隱藏陷阱：地上的尖刺板（潮汐之眼、靈泉聲納會讓它顯形）
      var tr = new THREE.Group(), base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 8), new THREE.MeshStandardMaterial({ color: lin(0x5a5048), roughness: 0.8 }));
      base.position.y = 0.025; tr.add(base);
      var spikes = new THREE.Group(); spikes.name = "spikes"; tr.add(spikes);
      for (var k = 0; k < 7; k++) { var sp = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.22, 5), new THREE.MeshStandardMaterial({ color: lin(0xb8b8c0), metalness: 0.6, roughness: 0.35 })); var a = k / 7 * 6.28, r = k ? 0.28 : 0; sp.position.set(Math.cos(a) * r, 0.13, Math.sin(a) * r); spikes.add(sp); }
      tr.position.set(p[0], 0, p[1]); field.add(tr);
      HIDDEN.push({ id: "trap" + (i + 1), kind: "trap", name: "隱藏陷阱", x: p[0], z: p[1], obj: tr, spikes: spikes, touchR: 0.9 });
    });
    HIDDEN.push({ id: "weak1", kind: "weak", name: "機關弱點", x: 9.2, z: -7.2, y: 1.1, obj: weak, pillar: pillar, pillarOb: pillarOb, touchR: 1.2 });
  })();
  /* 解除隱藏後的效果：水元素導師碰到顯形中的物件 */
  function gem(key, src) { return NS.dailyLoot ? NS.dailyLoot(key, "g_water", "水之結晶", src) : { ok: false, msg: "" }; }      // 水之結晶放進背包，每個來源每天一次
  var tweens = [], portal = null, portalSaid = false;
  function tween(dur, fn) { tweens.push({ t: 0, dur: dur, fn: fn }); if (tweens.length === 1) w.requestAnimationFrame(tweenTick); }
  var tLast = 0;
  function tweenTick(now) {
    var dt = Math.min(0.05, tLast ? (now - tLast) / 1000 : 0.016); tLast = now;
    for (var i = tweens.length - 1; i >= 0; i--) { var T = tweens[i]; T.t += dt; var k = Math.min(1, T.t / T.dur); T.fn(k, dt); if (k >= 1 && !T.loop) tweens.splice(i, 1); }
    if (tweens.length) w.requestAnimationFrame(tweenTick); else tLast = 0;
  }
  function makePortal(x, z) {                                   // 隱藏關卡入口：水之門（地面水渦＋直立水環）
    var g = new THREE.Group(); g.position.set(x, 0, z);
    var ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.07, 10, 40), new THREE.MeshStandardMaterial({ color: lin(0x6fdcff), emissive: lin(0x1a8ad0), emissiveIntensity: 1.2, metalness: 0.2, roughness: 0.3 }));
    ring.position.y = 0.95; g.add(ring);
    var film = new THREE.Mesh(new THREE.CircleGeometry(0.72, 40), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      uniforms: { uT: { value: 0 } },
      vertexShader: "varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: "uniform float uT; varying vec2 vU; void main(){ vec2 p = vU - 0.5; float r = length(p) * 2.0, a = atan(p.y, p.x);" +
        " float sw = 0.5 + 0.5 * sin(a * 3.0 + r * 9.0 - uT * 3.0); vec3 c = mix(vec3(0.03, 0.18, 0.42), vec3(0.3, 0.9, 1.0), sw * (1.0 - r * 0.6));" +
        " gl_FragColor = vec4(c * 1.3, (0.55 + sw * 0.3) * (1.0 - smoothstep(0.92, 1.0, r))); }" }));
    film.position.y = 0.95; g.add(film);
    g.scale.setScalar(0.01); field.add(g);
    return { g: g, film: film, ring: ring };
  }
  function onUnlock(h) {
    mech(h.name, { path: "leaf", trap: "spike", chest: "gem", weak: "gate" }[h.kind] || "dot", h.kind === "weak" ? h.pillar : h.obj, h.kind === "weak" ? 1.9 : 0.6);
    if (h.kind === "path") toast("💧 隱形道路已解除隱藏");
    else if (h.kind === "trap") { tween(0.5, function (k) { h.spikes.position.y = -0.24 * k; }); toast("💧 水流封住尖刺：陷阱已解除"); }
    else if (h.kind === "chest") {
      tween(0.7, function (k) { h.hinge.rotation.x = -1.9 * (1 - Math.pow(1 - k, 3)); });
      var r = gem("chest", "打開隱藏寶箱");
      if (vfx) vfx.burst({ pos: new THREE.Vector3(h.x, 0.6, h.z), count: 18, speed: [0.5, 1.6], life: [0.5, 1], size: [0.1, 0.02], color: [0xfff1b0, 0x3fe0ff], up: 1.8, drag: 1.5 });
      if (r.ok) popNum(new THREE.Vector3(h.x, 1.2, h.z), "+1 " + h.loot, false, "heal");
      toast("🎁 打開隱藏寶箱！" + r.msg);
    } else if (h.kind === "weak") {
      toast("⚙️ 機關解鎖：石柱沉入地面，隱藏關卡入口出現");
      var ob = h.pillarOb, P0 = h.pillar.position.y, W0 = h.obj.position.y;
      tween(1.4, function (k) {                                  // 石柱與弱點符文一起沉下
        var e = k * k; h.pillar.position.y = P0 - 1.85 * e; h.obj.position.y = W0 - 1.85 * e; ob.h = 1.8 * (1 - e);
        if (k >= 1) { h.pillar.visible = h.obj.visible = false; var i = inter.obstacles.indexOf(ob); if (i >= 0) inter.obstacles.splice(i, 1); }
      });
      setTimeout(function () {
        portal = makePortal(ob.x, ob.z);
        tween(0.8, function (k) { portal.g.scale.setScalar(Math.max(0.01, 1 - Math.pow(1 - k, 3))); });
        var loop = { t: 0, dur: 1e9, loop: true, fn: function (k, dt) {      // 水之門轉動；玩家走進去時提示
          portal.film.material.uniforms.uT.value += dt; portal.ring.rotation.z += dt * 0.4;
          var C = player.controller, d = Math.hypot(C.pos.x - ob.x, C.pos.z - ob.z);
          if (d < 0.6 && !portalSaid) { portalSaid = true; toast("🌊 隱藏關卡「水之秘境」入口（關卡內容之後開放）"); }
          if (d > 1.2) portalSaid = false;
        } };
        tweens.push(loop); if (tweens.length === 1) w.requestAnimationFrame(tweenTick);
      }, 1400);
    }
  }
  var revGot = [], revTimer = 0;
  function onReveal(h) {                                       // 一次掃描發現的東西合併成一則提示
    if (revGot.indexOf(h.name) < 0) revGot.push(h.name);
    clearTimeout(revTimer); revTimer = setTimeout(function () { toast("💧 發現：" + revGot.join("、")); revGot = []; }, 600);
  }

  STN = "nodes";
  var NODES = [], RES = { ore: 0, herb: 0 };
  (function buildResources() {
    function ore(x, z, s) {
      var g = new THREE.Group(), base = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 * s, 0), clay(0x8c8478)); base.scale.set(1.2, 0.8, 1); base.position.y = 0.2 * s; g.add(base);
      for (var k = 0; k < 4; k++) {                               // 礦石上的碧綠晶簇
        var c = new THREE.Mesh(new THREE.OctahedronGeometry(0.1 * s, 0), new THREE.MeshStandardMaterial({ color: lin(0x7fd8b0), roughness: 0.3, emissive: lin(0x0e5a34), emissiveIntensity: 0.5 }));
        c.scale.set(0.7, 1.6, 0.7); c.position.set(Math.cos(k * 1.7) * 0.16 * s, 0.38 * s, Math.sin(k * 1.7) * 0.14 * s); c.rotation.z = (k - 1.5) * 0.35; g.add(c);
      }
      g.traverse(function (m) { if (m.isMesh) m.castShadow = true; }); g.position.set(x, 0, z); field.add(g);
      NODES.push({ id: "ore" + NODES.length, kind: "ore", name: "礦石", x: x, z: z, mesh: g });
    }
    function herb(x, z) {
      var g = new THREE.Group();
      for (var k = 0; k < 6; k++) { var l = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.36, 4), clay(k % 2 ? 0x6fbf4a : 0x8fd06a)); l.position.set(Math.cos(k) * 0.08, 0.17, Math.sin(k) * 0.08); l.rotation.set(Math.sin(k) * 0.4, 0, Math.cos(k) * 0.4); g.add(l); }
      var fl = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), clay(0xf6e27a)); fl.position.y = 0.38; g.add(fl);
      g.position.set(x, 0, z); field.add(g);
      NODES.push({ id: "herb" + NODES.length, kind: "herb", name: "藥草", x: x, z: z, mesh: g });
    }
    ore(-10, 0.2, 1.1); ore(-9, 2.3, 0.9); ore(-11.2, 2.4, 1);
    herb(-8.6, 0.4); herb(-10.7, -0.9); herb(-9.9, 3.4);
  })();
  var RES_DROPS = [{ kind: "ore", x: -9.5, z: 1.3 }, { kind: "herb", x: -8.4, z: 2.9 }, { kind: "ore", x: -11.4, z: 0.9 }];   // 地上散落的資源
  var resGot = { ore: 0, herb: 0 }, resTimer = 0;
  function onCollect(kind, n) {                                  // 吸到的資源：一次脈衝收完再合併顯示一次
    RES[kind] = (RES[kind] || 0) + n; resGot[kind] = (resGot[kind] || 0) + n;
    clearTimeout(resTimer);
    resTimer = setTimeout(function () {
      var parts = []; if (resGot.ore) parts.push("礦石 +" + resGot.ore); if (resGot.herb) parts.push("藥草 +" + resGot.herb);
      toast("💠 " + parts.join("、") + "（共 礦石 " + RES.ore + "・藥草 " + RES.herb + "）"); resGot = { ore: 0, herb: 0 };
    }, 500);
  }
  STN = "puzzle";
  // 解謎練習區（水元素特殊技能 3「水鏡回溯」）：左前方的水紋密碼陣
  var PUZZLE = NS.RunePuzzle && NS.MechLog ? new NS.RunePuzzle({ THREE: THREE, parent: field, x: -11, z: -5.2, vfx: vfx, toast: function (t) { toast(t); }, obstacles: inter.obstacles,
    onSolved: function (z) {
      var r = gem("rune", "解開水紋密碼陣"); if (r.ok) popNum(new THREE.Vector3(z.o.x, 1.4, z.o.z), "+1 水之結晶", false, "heal"); toast("🌊 密碼解開了！" + r.msg);
      if (vfx) vfx.burst({ pos: new THREE.Vector3(z.o.x, 0.5, z.o.z), count: 26, speed: [0.8, 2.2], life: [0.6, 1.2], size: [0.12, 0.02], color: [0xffffff, 0x3fc8ff], up: 2.4, drag: 1.4 });
    } }) : null;
  STN = "circuit";
  // 光之迴路（光元素特殊技能 1「真理光束」）：左前方遠處。依隱藏順序踩亮五座星座台，得到光之結晶
  var CIRCUIT = NS.LightCircuit ? new NS.LightCircuit({ THREE: THREE, parent: field, x: -11, z: -18.5, nodes: [[-15.6, -17.2], [-12.9, -22.6], [-7.6, -21.6], [-6.6, -16.6], [-10.4, -14.4]], vfx: vfx, toast: function (t) { toast(t); }, obstacles: inter.obstacles,
    onSolved: function (z) {
      var r = NS.dailyLoot ? NS.dailyLoot("lightcircuit", "g_light", "光之結晶", "點亮光之迴路") : { ok: false, msg: "" }; if (r.ok) popNum(new THREE.Vector3(z.o.x, 2.3, z.o.z), "+1 光之結晶", false, "heal"); toast("✨ 光之迴路全部點亮！" + r.msg);
      if (vfx) vfx.burst({ pos: new THREE.Vector3(z.o.x, 1.7, z.o.z), count: 40, speed: [1, 3.2], life: [0.7, 1.4], size: [0.13, 0.02], color: [0xffffff, 0xffc83a], up: 1.8, drag: 1.4 });
    } }) : null;
  STN = "stones";
  // 信標練習區（風元素特殊技能 1「順風傳音」）：右側的風語石陣。30 秒內用信標喚醒三座風語石，中央的風之花打開，得到風之結晶
  var STONES = NS.WindStones ? new NS.WindStones({ THREE: THREE, parent: field, x: 19, z: -4, stones: [[20, -15], [27, 1], [14, 5]], radius: 2, keep: 30, vfx: vfx, toast: function (t) { toast(t); }, obstacles: inter.obstacles,
    onSolved: function (z) {
      var r = NS.dailyLoot ? NS.dailyLoot("windstone", "g_wind", "風之結晶", "喚醒風語石陣") : { ok: false, msg: "" }; if (r.ok) popNum(new THREE.Vector3(z.o.x, 1.9, z.o.z), "+1 風之結晶", false, "heal"); toast("🍃 風語石全部醒了，風之花打開！" + r.msg);
    } }) : null;
  STN = "trial";
  // 平台練習區（水元素特殊技能 4「止水領域」）：止水試煉，左後方。踏上台階 → 兩座快速來回的平台 → 終點的水之結晶
  var TRIAL = null;
  if (NS.MovingPlatforms) (function () {
    var st = new THREE.MeshStandardMaterial({ color: lin(0x8d99a6), roughness: 0.85 }), mv = new THREE.MeshStandardMaterial({ color: lin(0x3f7fb8), roughness: 0.45 }), ed = new THREE.MeshBasicMaterial({ color: lin(0x7fe6ff) });
    var L = [[-4, 0.4], [-4.95, 0.8], [-5.9, 1.2]].map(function (p) { return { a: [p[0], p[1], 11], w: 1, d: 1.6, h: p[1] }; });
    L.push({ a: [-7.15, 1.5, 11], w: 1.5, d: 1.6, h: 1.5 }, { a: [-9.05, 1.5, 9.7], b: [-9.05, 1.5, 12.3], w: 1.4, d: 1.4, period: 2.3 }, { a: [-10.9, 1.5, 12.3], b: [-10.9, 1.5, 9.7], w: 1.4, d: 1.4, period: 1.9 }, { a: [-12.85, 1.5, 11], w: 1.6, d: 1.8, h: 1.5 });
    var MP = new NS.MovingPlatforms({ THREE: THREE, parent: field, material: st, moveMat: mv, edgeMat: ed, list: L }), g = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), new THREE.MeshStandardMaterial({ color: lin(0x7fe0ff), emissive: lin(0x1a8ad0), emissiveIntensity: 0.9, roughness: 0.1 }));
    g.scale.set(0.8, 1.5, 0.8); g.position.set(-13.05, 2.1, 11); field.add(g);
    [[-7.15, 0.75, 1.5], [-12.85, 0.75, 1.6]].forEach(function (p) { [-0.35, 0.35].forEach(function (z) { [-1, 1].forEach(function (s) { inter.obstacles.push({ x: p[0] + s * 0.35, z: 11 + z, r: 0.42, h: 1.15 }); }); }); });      // 高台底部擋路，要從台階上去
    var wait = 0;
    TRIAL = { mp: MP, update: function (dt, C) {
      MP.update(dt, C); g.rotation.y += dt * 1.6; if (wait > 0) { wait -= dt; g.visible = wait <= 0; return; }
      if (C.pos.y > 1.3 && Math.hypot(C.pos.x - g.position.x, C.pos.z - g.position.z) < 0.75) {
        wait = 8; g.visible = false; var r = gem("still", "通過止水試煉"); toast("🫧 通過止水試煉！" + r.msg); if (r.ok) popNum(new THREE.Vector3(g.position.x, 2.6, 11), "+1 水之結晶", false, "heal");
        if (vfx) vfx.burst({ pos: g.position.clone(), count: 22, speed: [0.8, 2], life: [0.5, 1], size: [0.12, 0.02], color: [0xffffff, 0x3fc8ff], up: 1.6, drag: 1.5 });
      } } };
  })();
  STN = "walk";
  // 環境練習區（水元素特殊技能 5「柔水化勁」）：化勁步道，正後方。泥沼 → 火徑 → 擺錘 → 終點的水之結晶
  var WALK = null;
  if (NS.EnvHazards) (function () {
    var H = new NS.EnvHazards({ THREE: THREE, parent: field, player: player, vfx: vfx, onStrike: function (q) { if (mons) mons.hurtPlayer({ name: q.name, x: q.x, z: q.z, def: { damage: q.dmg } }, { dmg: q.dmg, knock: true }); } });
    H.swamp({ x: 0, z: 15, w: 3.6, d: 3.4, slow: 0.45 }).fire({ x: 0, z: 18.6, w: 3.6, d: 2.6, dps: 8 }).pendulum({ x: 0, z: 21.6, len: 2.5, amp: 0.85, period: 2.6, span: 2.6, dmg: 10 });
    var rail = clay(0x9aa4ae); [-2.05, 2.05].forEach(function (x) { for (var z = 13.2; z <= 20.1; z += 1.15) { var s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), rail); s.position.set(x, 0.12, z); s.rotation.set(z, x, 0); s.castShadow = true; field.add(s); } });
    var g = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), new THREE.MeshStandardMaterial({ color: lin(0x7fe0ff), emissive: lin(0x1a8ad0), emissiveIntensity: 0.9, roughness: 0.1 })), wait = 0, seen = {};
    g.scale.set(0.8, 1.5, 0.8); g.position.set(0, 0.75, 24); field.add(g); var ped = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 0.12, 24), rail); ped.position.set(0, 0.06, 24); ped.receiveShadow = true; field.add(ped);
    WALK = { h: H, dps: 0, update: function (dt, C) {
      this.dps = H.update(dt); g.rotation.y += dt * 1.6; if (H.over.swamp) seen.s = 1; if (H.over.fire && seen.s) seen.f = 1; if (wait > 0) { wait -= dt; g.visible = wait <= 0; return; }
      if (C.pos.y < 0.6 && Math.hypot(C.pos.x, C.pos.z - 24) < 0.7) {
        if (!seen.f) { if (!seen.said) { seen.said = 1; toast("從泥沼那一頭開始，依序走過泥沼、火徑和擺錘"); } return; }
        wait = 8; seen = {}; g.visible = false; var r = gem("flow", "走完化勁步道"); toast("💧 走完化勁步道！" + r.msg); if (r.ok) popNum(new THREE.Vector3(0, 1.5, 24), "+1 水之結晶", false, "heal");
        if (vfx) vfx.burst({ pos: g.position.clone(), count: 22, speed: [0.8, 2], life: [0.5, 1], size: [0.12, 0.02], color: [0xffffff, 0x3fc8ff], up: 1.6, drag: 1.5 });
      } else if (Math.hypot(C.pos.x, C.pos.z - 24) > 1.5) seen.said = 0;
    } };
    // 柔水化勁期間：可以從任何高度跳下、走下去（原本超過 1.5 m 不能往下跳）；落地時化解墜落
    var top = null, lastY = 0; player.controller.on("land", function () { if (top != null && top - player.controller.pos.y > 1.5 && player.absorb) player.absorb("fall"); top = null; });
    WALK.after = function (C) {
      var st = player.status; if (st && st.fluid && C.grounded && C.jumpPhase === "none" && !C.kinematic && lastY - C.pos.y > 0.45 && lastY - C.pos.y < 9) { C.pos.y = lastY; C.grounded = false; C.jumpPhase = "air"; C.phaseT = 0; C.vel.y = 0; }
      if (!C.grounded) top = top == null ? C.pos.y : Math.max(top, C.pos.y); lastY = C.pos.y;
    };
  })();
  STN = "core";
  // 機關核心練習（火元素特殊技能 2「炎陽鎖定」）：右後方的熔核石門，只有炎陽鎖定能擊破門上的核心；10 秒後重新封上
  var CORES = [];
  (function () {
    var g = new THREE.Group(), st = clay(0x7a6c66), dk = clay(0x574a47), X = 6.5, Z = 12, ob = [{ x: X - 0.45, z: Z, r: 0.42, h: 2 }, { x: X + 0.45, z: Z, r: 0.42, h: 2 }]; g.position.set(X, 0, Z); field.add(g);
    function box(a, b, c, m, x, y, z, p) { var q = new THREE.Mesh(new THREE.BoxGeometry(a, b, c), m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; (p || g).add(q); return q; }
    [-1.15, 1.15].forEach(function (x) { box(0.42, 2.3, 0.5, st, x, 1.15, 0); box(0.54, 0.18, 0.62, dk, x, 0.09, 0); inter.obstacles.push({ x: X + x, z: Z, r: 0.32, h: 2.3 }); }); box(3, 0.34, 0.62, dk, 0, 2.42, 0);
    var L = new THREE.Group(), R = new THREE.Group(); g.add(L); g.add(R); box(0.94, 2.2, 0.26, dk, -0.47, 1.1, 0, L); box(0.94, 2.2, 0.26, dk, 0.47, 1.1, 0, R);
    var cm = new THREE.MeshStandardMaterial({ color: lin(0xff7a2a), emissive: lin(0xff4a10), emissiveIntensity: 1.1, roughness: 0.35 }), core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 0), cm), rg = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.055, 8, 6), st); core.position.set(0, 1.1, 0); rg.position.set(0, 1.1, -0.15); g.add(core); g.add(rg); var rg2 = rg.clone(); rg2.position.z = 0.15; g.add(rg2);
    inter.obstacles.push(ob[0], ob[1]);
    var t = { id: "core1", name: "機關核心", x: X, z: Z, y: 0, h: 2, r: 0.4, down: false, blast: function () {
      if (t.down) return; t.down = true; core.visible = rg.visible = rg2.visible = false; mech("熔核石門 開啟", "gate", g, 2.4); toast("🔥 機關核心擊破！石門開啟（10 秒後重新封上）"); ob.forEach(function (o) { o.h = -1; });
      if (vfx) vfx.burst({ pos: new THREE.Vector3(X, 1.1, Z), count: 26, speed: [1.5, 4], life: [0.5, 1], size: [0.13, 0.03], color: [0xffc060, 0x5a4038], up: 1.5, drag: 1.5 });
      tween(0.8, function (k) { var e = k * k * (3 - 2 * k); L.position.y = R.position.y = -2.25 * e; });
      setTimeout(function () {
        tween(0.8, function (k) { var e = k * k * (3 - 2 * k), C = player.controller; if (inField() && Math.abs(C.pos.x - X) < 1.1 && Math.abs(C.pos.z - Z) < 0.6) C.pos.z = Z - 0.75; L.position.y = R.position.y = -2.25 * (1 - e);      // 關門時站在門口：推到門外，不會卡住
          if (k >= 1) { ob.forEach(function (o) { o.h = 2; }); core.visible = rg.visible = rg2.visible = true; t.down = false; mech("熔核石門 關閉", "gate", g, 2.4); } });
      }, 10000);
    } };
    CORES.push(t);
  })();
  STN = "break";
  // 破陣練習（火元素特殊技能 5「破陣火隕」）：左側的赤晶封印。三叢赤紅結晶擋在前面，後面是上了大型機關鎖的石門；只有破陣火隕能擊碎，12 秒後恢復
  var BREAKS = [];
  (function () {
    var X = -15, Z = 2, g = new THREE.Group(), st = clay(0x7d726c), dk = clay(0x50464a), BACK = 12000; g.position.set(X, 0, Z); g.rotation.y = Math.PI / 2; field.add(g);      // 正面朝向場地中央（+X）
    function W(x, z) { return { x: X + z, z: Z - x }; }
    function box(a, b, c, m, x, y, z, p) { var q = new THREE.Mesh(new THREE.BoxGeometry(a, b, c), m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; (p || g).add(q); return q; }
    function shards(c, y, col) { if (vfx) vfx.burst({ pos: new THREE.Vector3(c.x, y, c.z), count: 30, speed: [1.5, 5.5], life: [0.5, 1.1], size: [0.16, 0.03], color: col, up: 2, drag: 1.5 }); }
    function clear(pts, r) { var P0 = player.controller.pos; if (inField()) pts.forEach(function (c) { if (Math.hypot(P0.x - c.x, P0.z - c.z) < r) P0.x = c.x + r + 0.1; }); }      // 恢復時站在原地的人往場地中央推，不會卡住
    var cm = new THREE.MeshStandardMaterial({ color: lin(0xe0202c), emissive: lin(0xa00a14), emissiveIntensity: 0.55, roughness: 0.18, metalness: 0.1, flatShading: true }), cg = new THREE.CylinderGeometry(0.62, 1, 1, 6), tg = new THREE.ConeGeometry(0.62, 0.5, 6);
    [-1.15, 0, 1.15].forEach(function (x, n) {
      var c = new THREE.Group(), w0 = W(x, 2.6), o = { x: w0.x, z: w0.z, r: 0.55, h: 1.6 }; c.position.set(x, 0, 2.6); g.add(c);
      [[0, 0, 0.26, 1.25, 0, 0], [-0.32, 0.10, 0.17, 0.80, 0.05, 0.38], [0.33, 0.06, 0.18, 0.92, -0.04, -0.34], [0.06, 0.32, 0.15, 0.62, 0.42, 0], [-0.08, -0.30, 0.15, 0.70, -0.40, 0.08]].forEach(function (s) { var k = new THREE.Group(), a = new THREE.Mesh(cg, cm), t = new THREE.Mesh(tg, cm); a.scale.set(s[2], s[3], s[2]); a.position.y = s[3] / 2; t.scale.set(s[2], 0.62, s[2]); t.position.y = s[3] + 0.155; a.castShadow = t.castShadow = true; k.add(a); k.add(t); k.position.set(s[0], -0.05, s[1]); k.rotation.set(s[4], n * 1.3 + s[0] * 5, s[5]); c.add(k); });
      inter.obstacles.push(o); var t = { id: "redcry" + n, name: "赤紅結晶", x: w0.x, z: w0.z, y: 0, r: 0.55, down: false, smash: function () {
        t.down = true; c.visible = false; o.h = -1; shards(w0, 0.7, [0xffb0a0, 0xe01424]); mech("赤紅結晶 碎裂", "gem", c, 1.4);
        setTimeout(function () { clear([w0], 0.9); c.visible = true; c.scale.setScalar(0.01); tween(0.9, function (k) { c.scale.setScalar(Math.max(0.01, 1 - Math.pow(1 - k, 3))); if (k >= 1) { o.h = 1.6; t.down = false; } }); }, BACK);
      } }; BREAKS.push(t);
    });
    [-1.5, 1.5].forEach(function (x) { box(0.55, 2.7, 0.6, st, x, 1.35, 0); box(0.72, 0.2, 0.76, dk, x, 0.1, 0); var q = W(x, 0); inter.obstacles.push({ x: q.x, z: q.z, r: 0.42, h: 2.7 }); }); box(3.8, 0.42, 0.74, dk, 0, 2.86, 0);
    var L = new THREE.Group(), R = new THREE.Group(), lock = new THREE.Group(), iron = new THREE.MeshStandardMaterial({ color: lin(0x6a6f78), metalness: 0.75, roughness: 0.38 }), gold = new THREE.MeshStandardMaterial({ color: lin(0xd8a030), metalness: 0.7, roughness: 0.32 }); g.add(L); g.add(R); g.add(lock);
    box(1.2, 2.6, 0.28, st, -0.61, 1.3, 0, L); box(1.2, 2.6, 0.28, st, 0.61, 1.3, 0, R);
    [0.75, -0.75].forEach(function (r) { var b = box(3.0, 0.15, 0.12, iron, 0, 1.3, 0.2, lock); b.rotation.z = r; }); var body = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.24, 8), iron); body.rotation.x = Math.PI / 2; body.position.set(0, 1.3, 0.3); body.castShadow = true; lock.add(body); var rg = new THREE.Mesh(new THREE.TorusGeometry(0.40, 0.06, 8, 24), gold); rg.position.set(0, 1.3, 0.43); lock.add(rg); var hub = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.1, 6), gold); hub.rotation.x = Math.PI / 2; hub.position.set(0, 1.3, 0.45); lock.add(hub); var key = box(0.07, 0.17, 0.04, clay(0x201818), 0, 1.28, 0.51, lock); key.castShadow = false;
    var dob = [-0.6, 0, 0.6].map(function (x) { var q = W(x, 0), o = { x: q.x, z: q.z, r: 0.42, h: 2.6 }; inter.obstacles.push(o); return o; }), lw = W(0, 0.3), t = { id: "biglock", name: "大型機關鎖", x: lw.x, z: lw.z, y: 0, r: 0.6, down: false, smash: function () {
      t.down = true; lock.visible = false; dob.forEach(function (o) { o.h = -1; }); shards(lw, 1.3, [0xffd070, 0x6a6f78]); mech("大型機關鎖 擊破", "gate", g, 2.9); toast("☄️ 擊碎大型機關鎖！石門打開（12 秒後恢復）");
      tween(0.7, function (k) { var e = k * k * (3 - 2 * k); L.position.x = -1.12 * e; R.position.x = 1.12 * e; });
      setTimeout(function () { tween(0.7, function (k) { var e = 1 - k * k * (3 - 2 * k); L.position.x = -1.12 * e; R.position.x = 1.12 * e; if (k >= 1) { clear(dob, 0.75); lock.visible = true; dob.forEach(function (o) { o.h = 2.6; }); t.down = false; } }); }, BACK);
    } }; BREAKS.push(t);
  })();
  STN = "mon";
  function fluidOn() { return !!(WALK && at("walk") && player.status && player.status.fluid); }
  /** 止水領域範圍內有幾個機關、平台（提示用） */
  function slowables(z) { var n = 0, q = function (x, y, c) { if (Math.hypot(x - z.x, y - z.y, c - z.z) < z.r) n++; }; if (inField()) { if (TRIAL && at("trial")) TRIAL.mp.list.forEach(function (p) { if (p.move) q(p.x, p.y, p.z); }); if (PUZZLE && at("puzzle")) q(PUZZLE.o.x, 0.5, PUZZLE.o.z); } return n; }
  function mech(name, glyph, obj, h) { if (NS.MechLog) NS.MechLog.rec({ name: name, glyph: glyph, obj: obj, h: h }); }      // 機關變化記一筆，水鏡回溯可以重看
  function onPlate(pl, on) {                                    // 機關壓板：有重物壓著＝下沉、發光
    pl.top.position.y = on ? 0.06 : 0.1; pl.top.material.emissiveIntensity = on ? 1.4 : 0.2; pl.top.material.emissive.set(on ? 0x2fe39a : 0x0e5a34).convertSRGBToLinear();
    mech("壓板 " + pl.id.replace("plate", "") + (on ? " 啟動" : " 彈起"), "plate", pl.mesh, 0.3);
    if (on) { toast("機關啟動！（" + pl.id.replace("plate", "壓板 ") + "）"); if (vfx) vfx.shockwave({ pos: new THREE.Vector3(pl.x, 0.12, pl.z), color: 0x2fe39a, r0: 0.4, r1: 1.6, dur: 0.6, opacity: 0.9 }); }
  }
  var sks = NS.CharacterSkillSystem && vfx && w.MFCHAR_SKILLS ? new NS.CharacterSkillSystem({
    THREE: THREE, scene: scene, player: player, input: input, vfx: vfx, config: w.MFCHAR_SKILLS, skills: "ready", labSkills: true,   // 技能設定檔裡所有已完成的技能（和技能樹、3D 學院同步）
    levels: true, drape: true,                                               // 技能等級 Lv.1～5（和 3D 學院同步）
    onArea: function (c, R) { if (mons) mons.missHidden(c, R); },      // 打到隱形怪獸：MISS
    ground: ground, onAvail: function () { placeSpecial(); },
    shove: function (m, ux, uz, d, q) { return mons ? mons.shove(m, ux, uz, d, q) : false; },      // 柔水化勁：推開怪獸
    washables: function () { var a = WALK && at("walk") ? [WALK.h] : []; if (mons) mons.sensed().forEach(function (m) { if (m.ctl && m.ctl.douse) a.push({ dirty: function () { return []; }, wash: function (c, inFan, sec, cb) { if (m.ctl.douse(inFan)) cb("fire", c.x, c.z); } }); }); return a; },      // 澆熄火徑、龍火，沖散泥沼
    truths: function () { return CIRCUIT && at("circuit") ? [CIRCUIT.truth()] : []; },      // 真理光束可以照的機關
    slowables: slowables, cores: CORES, breakables: BREAKS,
    payHp: function (k) { return mons ? mons.payHp(k) : 0; }, cleanse: function () { if (mons) mons.cleanse(); }, downed: function () { return !!(mons && mons.dead); },      // 浴火涅槃：代價＝目前生命的一半、解除負面狀態
    unsafe: function (q) {                                    // 不算安全立足點：熔岩、火徑、泥沼、龍火（q＝檢查某個點，省略＝角色現在的位置）
      var P0 = q || player.controller.pos, h = SCN && SCN.h; if (h && h.hazardAt && h.hazardAt(P0.x, P0.z, P0.y)) return true;
      if (ROOMS && ROOMS.unsafe(P0)) return true;
      return !q && !!((WALK && at("walk") && (WALK.h.inside.fire || WALK.h.inside.swamp)) || (TRIAL && at("trial") && TRIAL.mp.standing(player.controller) && TRIAL.mp.standing(player.controller).move) || (mons && mons.fire > 0));
    },
    monsters: function () { return mons ? mons.sensed() : []; },   // 包含隱形中的怪獸（靈泉聲納會讓它現形）   // 厚土庇護壁：附近有怪獸不能施放
    heal: function (mb, frac) {                               // 厚土庇護壁：每秒回復最大生命的 frac（生命值在 MonsterSystem）
      if (mb.id !== "me" || !mons || mons.dead) return;
      var a = Math.min(mons.hpMax - mons.hp, Math.round(mons.hpMax * frac));
      if (a > 0) { mons.hp += a; mons.drawHp(); }
      popNum(new THREE.Vector3(mb.pos.x, mb.pos.y + 1.4, mb.pos.z), a > 0 ? "+" + a : "生命已滿", false, "heal");
    },
    hiddenObjects: HIDDEN, onReveal: onReveal, onUnlock: onUnlock,   // 潮汐之眼：顯形中被水元素導師碰到＝解除隱藏               // 潮汐之眼：隱藏物件、顯形時
    resourceNodes: NODES, resourceDrops: RES_DROPS, onCollect: onCollect,
    onPulse: function (c, R) { return mons ? mons.pulseHit(c, R) : 0; },   // 大地脈衝：守護獸已打倒的水晶礦脈直接碎裂、獲得水晶   // 大地脈衝：採集點、散落資源、吸到時
    totems: function () { return TOTEMS && at("totem") ? TOTEMS.list : []; }, faceCam: function (y) { cam.yaw = y; },      // 天穹聖眼
    bridgeCollide: function (P, v, r) { if (sks.terrain) sks.terrain.collide(P, v, r, null); },      // 走在光橋上：只被岩塊擋住
    voidAt: function (x, z, y) { var h = SCN && SCN.h, r = ROOMS && ROOMS.cur(); if (r) return !!(r.pit && y < r.pit); return !!h && ((h.fallY != null && y < h.fallY) || !!(h.hazardAt && h.hazardAt(x, z, y))); },      // 風脈傳送：雲海、熔岩不能當落點
    fallAt: function (x, z, y) { var h = SCN && SCN.h; return !!h && h.fallY != null && y < h.fallY; }, glideFloor: function () { var h = SCN && SCN.h; return h && h.fallY != null ? h.fallY + 0.8 : -1e6; },      // 托舉旋風：滑翔不會落進雲海
    linkables: function () { return (at("partner") ? [PARTNER] : []).concat(ROOMS ? ROOMS.mates() : []); },      // 氣流鎖鏈的隊友；多人連線後加上真正的隊友
    liftObjects: LIFT, plates: PLATES, onPlate: onPlate,          // 巨岩搬運：可以舉起的重物與機關壓板   // ground：大地藍圖挖坑時把地面挖空；onAvail：換元素導師時特殊技能鈕顯示／隱藏
    loadClip: loadClip, enabled: function () { return hasSkills() && NS.SkillBook.isMain(); }, camYaw: function () { return cam.yaw; }, topView: function () { return !!cam.v25; }, slot: 9, camera: camera, dom: canvas,   // camera＋dom：電腦版滑鼠瞄準
    targets: function () { return mons ? DUMMIES.concat(mons.targets()) : DUMMIES; }, obstacles: inter.obstacles.filter(function (o) { return !/^dummy/.test(o.id || ""); }), bounds: FIELD - 0.5
  }) : null;
  if (NS.SkillLevelPanel && sks && sks.lvfx) NS.SkillLevelPanel({ sks: sks });   // 技能等級測試台（Lv.1～5）
  /* ---- 測試怪獸（技能測試對象）：樹妖（血量 100、攻擊 10）、吸血鬼（血量 200、攻擊 20），3 m 內發現玩家會追過來攻擊 ---- */
  /* 怪獸分場地（site）：原練習場＝field；樹之巨人、地晶怪在「青苔古林」（各 10 隻）；熔岩樹妖在「熔岩裂谷」（30 隻）；五色水晶守護獸在「水晶洞窟」。第一次進入時生成，見下方「多場景」 */
  var MOVED = ["tree", "giant", "crystal", "dragon", "guard"], MDEFS = w.MF_MONSTERS ? w.MF_MONSTERS.merged(w.MF_MONSTERS.load()) : null;
  var SITES = {
    "earth-moss": { group: new THREE.Group(), obs: [], spawned: false, kinds: ["giant", "crystal"], each: 10, seed: 314, minDist: 8 },
    "fire-lava": { group: new THREE.Group(), obs: [], spawned: false, kinds: ["tree"], each: 30, seed: 271, minDist: 7, boss: ["dragon"],   // BOSS 噴火龍：位置在 monsters.js 的 home
     
      weight: function (h, x, z) {                               // 不生在熔岩裡、也不貼著熔岩邊（周圍 1.5 m 都要是岩地）
        if (!h.hazardAt) return 1;
        for (var a = 0; a < 6.28; a += 1.05) { var px = x + Math.cos(a) * 1.5, pz = z + Math.sin(a) * 1.5; if (h.hazardAt(px, pz, h.groundAt(px, pz))) return 0; }
        return h.hazardAt(x, z, h.groundAt(x, z)) ? 0 : 1;
      } },
    sonar: { group: new THREE.Group(), obs: [], spawned: false, kinds: [], each: 0 },      // 靈泉聲納練習場的隱形吸血鬼
    siege: { group: new THREE.Group(), obs: [], spawned: false, kinds: [], each: 0 },      // 不動明王陣練習場的吸血鬼
    none: { group: new THREE.Group(), obs: [], spawned: true, kinds: [], each: 0 },      // 沒有怪獸的技能練習場
    "light-crystal": { group: new THREE.Group(), obs: [], spawned: false, kinds: [], each: 0, seed: 1, minDist: 8, boss: ["guard"] }   // 五色水晶守護獸：位置在 monsters.js 的 variants（boss＝固定位置的怪獸）
  };
  var mons = NS.MonsterSystem ? new NS.MonsterSystem({ THREE: THREE, scene: scene,
    defs: MDEFS ? MDEFS.filter(function (dd) { return MOVED.indexOf(dd.id) < 0; }) : undefined,
    parentFor: function (site) { return site === "field" ? field : SITES[site].group; },       // 怪獸本體放在所屬場地（換場景時一起隱藏）
    obstaclesFor: function (site) { return site === "field" ? inter.obstacles : SITES[site].obs; },
    boundsFor: function (site) { return site === "field" ? FIELD - 0.5 : 47.5; }, player: player, base: "monsters/", root: stage,
    hazardFor: function (site) {                                 // 危險地形（熔岩溝）：怪獸追擊、閒晃時繞開
      var h = SCN && SCN.cur === site ? SCN.h : null; if (!h || !h.hazardAt) return null;
      return function (x, z) { return h.hazardAt(x, z, h.groundAt(x, z)); };
    },
    pushOut: function (m) { if (sks && sks.bulwark) sks.bulwark.pushOut(m, 0.4); },   // 厚土庇護壁：怪獸走不過去、隔著岩壁打不到
    blockHit: function (m) { var bw = sks && sks.bulwark, C0 = player.controller, hp = bw && bw.blockAttack(m, C0.pos); if (!hp) return false; bw.hit(hp); popNum(new THREE.Vector3(hp.x, hp.y + 0.5, hp.z), "岩壁擋下", false, "heal"); return true; },
    obstacles: inter.obstacles, camera: camera, dom: canvas, popNum: popNum, onHurt: function () { if (DN) DN.flash(player.object); }, toast: function (t) { toast(t); }, loadClip: loadClip, playerHp: 300, vfx: vfx, renderer: renderer, shake: function (a, t) { if (sks && sks.lvfx) sks.lvfx.shake(a, t); }, interaction: inter, bounds: FIELD - 0.5,
    onReward: function (key, zh, n) { var k = "crystal_" + key; RES[k] = (RES[k] || 0) + n; toast("💎 獲得 " + zh + "水晶 ×" + n + "（共 " + RES[k] + " 顆）"); },   // 採集水晶礦的獎勵
    groundAt: function (x, z) { return sks && sks.terrain ? sks.terrain.groundAt(x, z) : 0; } }) : null;
  if (mons) player.on("character", function () { mons.preload(); });   // 換角色：受擊動作重新轉換到新骨架
  if (mons && QS.gm === "1") {                                   // GM（從學院開啟時帶 gm=1）：除錯資訊顯示「一擊斃殺」開關，記在本機
    d.querySelectorAll(".gm-only").forEach(function (x) { x.hidden = false; });
    var oh = false; try { oh = w.localStorage.getItem("mf-lab-onehit") === "1"; } catch (e) {}
    mons.oneHit = oh; d.querySelectorAll("[data-onehit]").forEach(function (x) { x.classList.toggle("on", (x.dataset.onehit === "1") === oh); });
  }
  if (mons) {                                                    // 按 E（抓取）：靠近水晶礦脈時改成採集水晶
    var act0 = player.act.bind(player);
    player.act = function (type, meta) { if (type === "action" && mons.tryMine()) return { ok: true, mine: true }; return act0(type, meta); };
  }
  /* ---- 攀爬練習區（預設技能：爬牆、爬下牆、爬梯子、爬繩）----
   *   左後方：1.5 m 石台（按跳躍爬上去；站在邊緣面向外按跳躍爬下來）
   *   左前方：1 m 深的坑（邊緣按跳躍爬下去；坑裡面向坑壁按跳躍爬上來）
   *   右後方：2.4 m 高台，正面有梯子、左側有繩子（走過去自動爬；在頂端按跳躍爬下來） */
  var climbSys = null;
  function buildClimbCourse(tg) {
    STN = "climb";
    var i, j;
    for (i = -7; i <= -6; i++) for (j = -6; j <= -5; j++) tg.shape(i * 4, j * 4, 1.5, false, true, true);     // 1.5 m 石台
    for (i = -7; i <= -6; i++) for (j = 3; j <= 4; j++) tg.shape(i * 4, j * 4, -1, false, true, true);       // 1 m 深坑
    for (i = 4; i <= 5; i++) for (j = -7; j <= -5; j++) tg.shape(i * 4, j * 4, 2.4, false, true, true);      // 2.4 m 高台
    var wood = clay(0x9a6a3a), rope = clay(0xd8c49a);
    // 梯子：高台正面（z＝-4）中間
    var lad = new THREE.Group();
    [-0.22, 0.22].forEach(function (x) { var r = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.75, 0.06), wood); r.position.set(x, 1.37, 0); r.castShadow = true; lad.add(r); });
    for (var k = 0; k < 9; k++) { var g = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.44, 6), wood); g.rotation.z = Math.PI / 2; g.position.set(0, 0.25 + k * 0.29, 0); lad.add(g); }
    lad.position.set(5, 0, -3.93); field.add(lad);
    // 繩子：從高台左側（x＝4）上方的木架垂下
    var post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.1, 0.1), wood); post.position.set(4.15, 2.4 + 0.55, -6.45); post.castShadow = true; field.add(post);
    var arm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.08), wood); arm.position.set(3.93, 2.4 + 1.06, -6.45); field.add(arm);
    var arm2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.53), wood); arm2.position.set(3.72, 2.4 + 1.06, -6.21); field.add(arm2);
    var rp = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 3.3, 6), rope); rp.position.set(3.72, 2.4 + 1.06 - 1.65, -6); rp.castShadow = true; field.add(rp);
    if (!NS.ClimbSystem) return;
    climbSys = NS.ClimbSystem({ THREE: THREE, player: player, heightAt: function (x, z) { return player.controller.groundAt(x, z, player.controller.pos.y + 2); },   // 含厚土庇護壁（可以攀上去）
      loadFBX: function (e) { return srcOf(e); },
      hint: function (t) { toast(t); },
      climbables: [
        { type: "ladder", x: 5, z: -3.62, yaw: Math.PI, bottom: 0, top: 2.4, exit: { x: 5, z: -4.45 } },
        { type: "rope", x: 3.62, z: -6, yaw: Math.PI / 2, bottom: 0, top: 2.4, exit: { x: 4.5, z: -6 } }
      ] });
  }
  // 元素導師特殊技能 1～5 ＝ 技能欄位 4～8（只有該元素的導師看得到）
  function placeSpecial() {
    if (!sks) return;
    sks.placeSlots(SS);
  }
  if (sks) {
    sks.refresh(); placeSpecial();
    if (sks.terrain) {                                         // 大地藍圖改變的地形：角色站得上去、被岩塊擋住、掉進坑裡
      player.controller.groundAt = function (x, z) { return sks.terrain.groundAt(x, z); };
      player.controller.collider = function (P, v, r, c) { sks.terrain.collide(P, v, r, fluidOn() ? null : c); };      // 柔水化勁：高處邊緣不擋
      if (TRIAL) player.controller.groundAt = function (x, z, y) { var g = sks.terrain.groundAt(x, z), p = at("trial") ? TRIAL.mp.groundAt(x, z, y) : null; return p != null && p > g ? p : g; };      // 站得上移動平台
      buildClimbCourse(sks.terrain);
      if (player.controller.climbCheck) { var cc2 = player.controller.climbCheck; player.controller.climbCheck = function (c) { var p = cc2(c); return p && (p.blocked || p.kind === "edge") && fluidOn() ? null : p; }; }      // 柔水化勁：在高處邊緣按跳躍＝直接跳下去
      if (TRIAL && player.controller.climbCheck) { var cc1 = player.controller.climbCheck; player.controller.climbCheck = function (c) { return at("trial") && TRIAL.mp.standing(c) ? null : cc1(c); }; }      // 站在平台上按跳躍＝跳躍，不攀附邊緣
    }
  }

  STN = "totem";
  // 圖騰（天穹聖眼的傳送點）：走近解鎖；站的位置附近自動找空位
  var TOTEMS = NS.Totems ? new NS.Totems({ THREE: THREE, parent: field, id: "lab", practice: true, vfx: vfx, toast: function (t) { toast(t); }, block: function (x, y, z, r, h) { inter.obstacles.push({ id: "totem", x: x, z: z, r: r, h: h }); if (sks && sks.o.obstacles.indexOf(inter.obstacles[inter.obstacles.length - 1]) < 0) sks.o.obstacles.push(inter.obstacles[inter.obstacles.length - 1]); } }) : null;
  if (TOTEMS) [["start", "起點", 0, 3.4, Math.PI], ["rune", "符文解謎", -8.2, -4.4, -1.6], ["light", "光之迴路", -10.6, -12, Math.PI], ["wind", "風語石陣", 19, 0.8, Math.PI], ["mate", "夥伴步道", 9, -8.6, Math.PI]].forEach(function (q) {
    var p = NS.Totems.spot(q[2], q[3], q[4], function (x, z) { return Math.hypot(x, z) < 28 && Math.abs(sks && sks.terrain ? sks.terrain.groundAt(x, z) : 0) < 0.05 && !inter.obstacles.concat(inter.items.map(function (i) { return { x: i.pos.x, z: i.pos.z, r: 0.3 }; })).some(function (o) { return Math.hypot(o.x - x, o.z - z) < (o.r || 0.3) + 0.8; }) ? 0 : null; }); if (p) TOTEMS.add({ id: q[0], name: q[1], x: p.x, y: 0, z: p.z, ax: q[2], ay: 0, az: q[3], yaw: q[4] });
  });

  /* ================= 多場景（scenes/SceneKit.js）=================
   * 原本的練習場＝場景「原練習場」（field 群組＋怪獸＋練習區，完全不變）。
   * 切到其他場景：field 整組隱藏、怪獸暫停，場地清單（障礙物、可抓物、練習靶、隱藏物件、採集點、搬運物、攀爬點）先收起來，
   * 換成新場景的地面高度與障礙物；大地藍圖的土塊也分場景保存。切回來全部還原。
   * 新場景：設定 → 場景選擇，或網址 ?scene=earth-moss */
  STN = "mon";
  [[DUMMIES, "dummy"], [HIDDEN, "hidden"], [NODES, "nodes"], [RES_DROPS, "nodes"], [LIFT, "lift"], [PLATES, "lift"], [CORES, "core"], [BREAKS, "break"], [inter.items, "items"], [climbSys ? climbSys.climbables : [], "climb"]].forEach(function (q) { tagAll(q[0], q[1]); });
  var SCN = null, SCN_BLOOM = null, fieldStart = { x: 0, y: 0, z: 1.5, yaw: 0 };
  function inField() { return !SCN || SCN.cur === "field"; }
  function at(k) { return inField() && (!ROOMS || ROOMS.on(k)); }      // 這一區現在在場上（在原練習場，而且沒有被技能練習場收起來）
  if (w.MFSceneKit) (function () {
    var K = w.MFSceneKit, C = player.controller, T = sks && sks.terrain;
    var LISTS = [inter.obstacles, sks && sks.o.obstacles, inter.items, DUMMIES, HIDDEN, NODES, RES_DROPS, LIFT, PLATES, CORES, BREAKS, climbSys && climbSys.climbables].filter(Boolean);
    var saved = null, fieldBounds = { walk: C.p.bounds, sks: sks && sks.o.bounds };
    function calm() { player.controller.envScale = 1; if (sks && sks.sky) sks.cancel(); if (sks && sks.mirror) sks.mirror.clear(); if (sks && sks.still) sks.still.clear(); if (sks && sks.brand) sks.brand.clear(); if (sks && sks.beacon) sks.beacon.clear(); if (sks && sks.truth) sks.truth.clear(); if (sks && sks.ss) { if (sks.sf) sks.cancel(); sks.dropStars(); sks.stars.clear(); } if (sks && sks.renew) { sks.rnQ.length = 0; sks.renew.clear(); } if (sks && sks.bridge) { sks.endPen(); sks.bridge.clear(); sks.brOn = false; } if (sks && sks.ch) sks.endChain(); if (sks && sks.tunnel) sks.tunnel.clear(); if (sks && sks.gale) sks.gale.clear(); if (sks && sks.wdfx) sks.wdfx.clear(); if (sks && sks.col) { sks.col.clear(); C.glide = null; } if (sks && sks.safe) sks.safe.length = 0; if (NS.MechLog) NS.MechLog.clear(); }
    function stash() { calm(); saved = LISTS.map(function (a) { return a.splice(0); }); }
    function unstash() { if (saved) LISTS.forEach(function (a, i) { a.length = 0; Array.prototype.push.apply(a, saved[i]); }); saved = null; }
    function terrainState(def, h) {                              // 大地藍圖：每個場景各自的土塊；地面高度改成新場景的起伏
      if (!T) { C.groundAt = h ? h.groundAt : null; return; }
      var st = { cells: T.cells, ops: T.ops, has: T.has, baseFn: T.baseFn, noDig: T.o.noDig };
      if (h) { if (!T.fieldState) T.fieldState = st; T.cells = {}; T.ops = []; T.has = false; T.baseFn = h.groundAt; T.o.noDig = true; }   // 新場景：原本的地面不能往下挖
      else if (T.fieldState) { var f = T.fieldState; T.cells = f.cells; T.ops = f.ops; T.has = f.has; T.baseFn = f.baseFn; T.o.noDig = f.noDig; T.fieldState = null; }
      T.baseCache = {}; T.rebuild();
    }
    function place(x, z, yaw, camYaw) {
      C.pos.x = x; C.pos.z = z; C.pos.y = 999; C.pos.y = C.ground(); C.vel.x = C.vel.y = C.vel.z = 0; C.grounded = true; C.jumpPhase = "none";   // 從上方找地面（多層地面時站到最上層）
      C.yaw = C.targetYaw = yaw; cam.yaw = camYaw; updateCamera(0, true);
    }
    /* 多層地面（浮空群島）：地形底圖用最上層；角色在下層時（最上層高出腳邊 0.6 m 以上）改問場景腳下那一層。
     * 額外碰撞（站在島上時不會走出島緣，要跳過去）；邊緣太高「不能往下跳」的判定在多層場景關掉（才能跳跳石）。
     * 這些包裝只裝一次，之後厚土庇護壁等再包在外面也不會被拆掉。 */
    var layer = null, g0 = C.groundAt, c0 = C.collider, cc0 = C.climbCheck;
    C.groundAt = function (x, z, y) {
      var g = g0 ? g0.call(C, x, z, y) : 0;
      if (layer && layer.layered && y != null && g > y + 0.6) { var g2 = layer.groundAt(x, z, y); if (g2 < g) return g2; }
      return g;
    };
    C.collider = function (P2, v, r, c) { if (c0) c0.call(C, P2, v, r, c); if (layer && layer.collide) layer.collide(P2, v, r, c || C); };
    if (cc0) C.climbCheck = function (c) { var pl = cc0(c); return pl && pl.blocked && layer && layer.layered ? null : pl; };
    function siteMonsters(def, h) {                              // 場景的怪獸：第一次進入時生成（分散在地圖各處），之後留著、只隱藏
      var st = SITES[def.id]; if (mons) mons.setSite(def.id); if (!st || !mons || !MDEFS) return;
      if (!st.spawned) {
        st.spawned = true;
        var bosses = MDEFS.filter(function (dd) { return (st.boss || []).indexOf(dd.id) >= 0; });
        var n = st.kinds.length * st.each, pts = K.scatter({ count: n, seed: st.seed, minDist: st.minDist, landing: 14, margin: 5,   // 離傳送區 14 m 以外、彼此至少 minDist
          avoid: h.obstacles.map(function (o) { return { x: o.x, z: o.z, r: o.r + 1.5 }; }).concat(bosses.map(function (b) { return { x: b.home[0], z: b.home[1], r: 8 }; })), tries: 6000,   // BOSS 的地盤 8 m 內不放小怪
          weight: st.weight ? function (x, z) { return st.weight(h, x, z); } : null });
        var list = pts.map(function (p, i) {
          var src = MDEFS.filter(function (dd) { return dd.id === st.kinds[i % st.kinds.length]; })[0];
          var dd = JSON.parse(JSON.stringify(src));               // 每隻各自一份（動作骨頭各自綁定）
          dd.id = src.id + "_" + def.id + "_" + (i / st.kinds.length | 0); dd.home = [p.x, p.z]; dd.sleep = 38;   // 離玩家 38 m 以外又沒在追：休眠
          return dd;
        });
        mons.addDefs(list.concat(bosses), def.id);
      }
      scene.add(st.group);
      st.obs.forEach(function (o) { inter.obstacles.push(o); });
    }
    var tierLow = device.kind === "phone" || QS.q === "low";
    SCN = new K.SceneManager({
      THREE: THREE, scene: scene, camera: camera, renderer: renderer, lights: { hemi: hemi, sun: sun, fill: fill },
      bloom: SCN_BLOOM = new K.Bloom({ THREE: THREE, renderer: renderer, scene: scene, camera: camera, disabled: tierLow || QS.bloom === "0" }),   // 手機不開 Bloom（效能）
      tier: device.kind === "phone" || QS.q === "low" ? "low" : "mid",
      enter: function (def, h) {
        if (def) {                                               // 進入新場景
          if (!saved) stash();                                  // 第一次離開原練習場時收起場地清單
          field.visible = false;
          h.obstacles.forEach(function (o) { inter.obstacles.push(o); if (sks) sks.o.obstacles.push(o); });
          terrainState(def, h);
          var wr = def.walkRadius || 48; C.p.bounds = wr; if (sks) sks.o.bounds = wr + 1;   // 方形場地 ±50 內：角色走到半徑 48（水晶洞窟到岩壁為止）
          layer = h.layered || h.collide ? h : null;
          var sp = def.landing.spawn, yw = def.landing.yaw || 0; place(sp[0], sp[2], yw, yw + Math.PI);   // 鏡頭在角色背後
          siteMonsters(def, h);
        } else {                                                 // 回到原練習場
          field.visible = true; unstash(); terrainState(null, null); layer = null;
          if (mons) mons.setSite("field");
          C.p.bounds = fieldBounds.walk; if (sks) sks.o.bounds = fieldBounds.sks;
          place(fieldStart.x, fieldStart.z, fieldStart.yaw, 0);
        }
      },
      leave: function (def, h) {                                 // 離開新場景：拿掉它的障礙物（場地清單在 enter 時處理）
        var st = SITES[def.id]; if (st) scene.remove(st.group);
        [inter.obstacles, sks && sks.o.obstacles].forEach(function (a) { if (!a) return; for (var i = a.length - 1; i >= 0; i--) if (h.obstacles.indexOf(a[i]) >= 0) a.splice(i, 1); });
      }
    });
    SCN.bloom = SCN_BLOOM;
    SCN.checkFall = function () {                               // 掉進雲海（低於 fallY）：回到傳送台
      var h = SCN.h; if (!h || h.fallY == null || C.pos.y > h.fallY) return;
      var sp = SCN.def.landing.spawn, yw = SCN.def.landing.yaw || 0; place(sp[0], sp[2], yw, yw + Math.PI); toast("🌬️ 掉進雲海，回到傳送台");
    };
    // 技能練習場（SkillRooms.js）：一個技能一個場地，在原練習場上切換
    if (NS.SkillRooms && sks) ROOMS = NS.SkillRooms({ THREE: THREE, scene: scene, field: field, ground: ground, lists: LISTS, terrain: T, calm: calm, stage: stage, touch: function () { return input.touchUI; }, lab: function () { return w.__lab; },
      place: function (x, z, yaw, cy) { if (fishing && fishing.active) fishing.end(); place(x, z, yaw, cy == null ? yaw + Math.PI : cy); }, faceCam: function () { player.controller.faceTo(cam.yaw); }, dummy: DUMMIES.make, figure: function () { var f = PARTNER.g.clone(true); f.rotation.y = 0; return f; }, popNum: popNum, vfx: vfx, toast: function (t) { toast(t); }, book: NS.SkillBook, go: function (id) { w.__labRoom(id); },
      monsters: function (on) {                                  // true＝原練習場的怪獸、false＝沒有怪獸、字串＝這間專用的怪獸（SITES）
        ["sonar", "siege"].forEach(function (k) { if (on === k) scene.add(SITES[k].group); else scene.remove(SITES[k].group); }); if (mons) mons.setSite(on === true ? "field" : on || "none");
      },
      mobs: function (site, id, homes, ex) {                     // 練習場專用的怪獸：第一次進入時建立
        var st = SITES[site], src = (w.MF_MONSTERS ? w.MF_MONSTERS.merged(w.MF_MONSTERS.load()) : []).filter(      /* 重新讀一份乾淨的設定：MDEFS 裡的招式已經綁上場地怪獸的骨頭，不能複製（B-58） */
          function (dd) { return dd.id === id; })[0]; if (mons && src && !st.spawned) { st.spawned = true; mons.addDefs(homes.map(function (h, i) { return Object.assign(JSON.parse(JSON.stringify(src)), ex, { id: id + "_" + site + i, home: h }); }), site); }
        return { obs: st.obs, list: function () { return mons ? mons.list.filter(function (m) { return m.site === site; }) : []; } };
      },
      useChar: function (el) {                                   // 換上該元素的導師（沒有這個造型就維持原本角色）
        var c = CHARS[charIdx], want = CHARS.findIndex(function (q) { return q.id === el + (/girl/.test(c.id) ? "-girl" : "-boy"); }); if (want < 0) want = CHARS.findIndex(function (q) { return q.id.indexOf(el + "-") === 0; });
        if (c.id.indexOf(el + "-") === 0) return true; if (want < 0) return false; charIdx = want; applyChar(); return true;
      },
      onChange: function (r) { $("#st-goal").hidden = !!r || !inField(); if (!r) place(fieldStart.x, fieldStart.z, fieldStart.yaw, 0); } });
    w.__labRoom = function (id) { function go() { fade.style.opacity = "1"; setTimeout(function () { try { ROOMS.set(id); } catch (e) { console.error(e && e.stack || e); } setTimeout(function () { fade.style.opacity = "0"; }, 60); }, 360); } if (!ROOMS) return; if (inter.held || inter.busy) return toast("先放下手上的物品"); if (inField()) go(); else w.__labScene("field", function (ok) { if (ok) go(); }); };
    var fade = d.createElement("div");
    fade.style.cssText = "position:absolute;inset:0;z-index:40;background:#0d1a12;opacity:0;pointer-events:none;transition:opacity .35s";
    stage.appendChild(fade);
    w.__labScene = function (id, done) {                         // 切換場景（淡出 → 換場景 → 淡入）
      if (id === SCN.cur) { if (done) done(true); return; }
      if (inter.held || inter.busy) { toast("先放下手上的物品再換場景"); if (done) done(false); return; }
      if (player.sm.state === "CLIMB") { toast("攀爬中不能換場景"); if (done) done(false); return; }
      fade.style.opacity = "1";
      setTimeout(function () {
        var ok = false;
        try { if (ROOMS) ROOMS.leave(); ok = SCN.go(id); } catch (e) { console.error(e && e.stack || e); toast("場景載入失敗：" + (e && e.message || e)); try { SCN.go("field"); } catch (e2) {} }
        $("#st-goal").hidden = !inField();
        if (ok) toast("🗺️ " + SCN.name());
        setTimeout(function () { fade.style.opacity = "0"; }, 60);
        if (done) done(ok);
      }, 360);
    };
    if (QS.room) setTimeout(function () { w.__labRoom(QS.room); }, 0);
    else if (ROOMS && EMBED && !QS.scene && !PREVIEW) ROOMS.pick();      // 從主畫面進入：先選練習場
    if (QS.scene && K.get(QS.scene)) setTimeout(function () { w.__labScene(QS.scene); }, 0);
  })();

  /* ================= 主迴圈 ================= */
  var fpsCap = 0, last = performance.now(), acc = 0, frames = 0, fpsShown = 0, fpsT = 0, prevUI = null, dbgT = 0;
  function frame(now) {
    w.requestAnimationFrame(frame);
    var dt = (now - last) / 1000;
    if (fpsCap && dt < 1 / fpsCap - 0.002) return;                 // 30 / 60 FPS 測試
    if (DN && DN.st) DN.stressStep(dt, dnCost);
    last = now; dt = Math.min(dt, 0.05);
    if (sks && sks.lvfx) dt = sks.lvfx.timeScale(dt);         // 技能 Lv.5 範圍魔法命中瞬間的頓幀
    frames++; fpsT += dt; if (fpsT >= 0.5) { fpsShown = Math.round(frames / fpsT); frames = 0; fpsT = 0; }

    if (spin.checked && player.sm.state === "IDLE") player.controller.faceTo(player.controller.yaw + 0.9);
    var s = input.sample(dt);
    if (cam.v25) cam.yaw = VIEW.yaw(cam.yaw, s.cameraDelta, dt); else cam.yaw -= s.cameraDelta * 0.006;
    if (s.cameraDeltaY && !cam.v25) { var pd = s.cameraDeltaY * 0.005; cam.tp = Math.max(PITCH[0], Math.min(PITCH[1], cam.tp + pd)); cam.pitch = Math.max(PITCH[0], Math.min(PITCH[1], cam.pitch + pd)); camHand(); }
    fightStep(dt);   // 上下拖曳：往下拉＝俯視、往上拉＝仰角
    var C = player.controller, wasAir = !C.grounded;
    if (TRIAL && at("trial")) TRIAL.update(dt, C);
    player.update(dt, cam.yaw, s);
    if (TRIAL && at("trial")) TRIAL.mp.after(C);
    if (WALK && at("walk")) { WALK.after(C); WALK.update(dt, C); }
    if (ROOMS) ROOMS.update(dt, player.controller.pos);
    if (at("pond")) POND.update(dt);
    if (PUZZLE && at("puzzle")) PUZZLE.update(dt, player.controller.pos);
    if (STONES && at("stones")) STONES.update(dt, player.controller.pos);
    if (CIRCUIT && at("circuit")) CIRCUIT.update(dt, player.controller.pos);
    if (at("partner")) PARTNER.update(dt, player.controller.pos);
    if (TOTEMS && at("totem")) TOTEMS.update(dt, player.controller.pos);
    if (fishing) fishing.update(dt);                           // 生活技能「釣魚」
    if (climbSys) climbSys.update(dt);                         // 走向梯子、繩子自動攀爬
    if (sks) sks.update(dt);                                   // 技能狀態（蓄力、施展、能量球飛行、冷卻）
    if (mons) mons.update(dt);                                 // 測試怪獸（偵測、追擊、攻擊、血條）；只有目前場景的怪獸會動
    if (SCN) { SCN.update(dt, player.controller.pos); if (SCN.checkFall) SCN.checkFall(); }
    if (mons) { var hz = SCN && SCN.h, PC = player.controller.pos; mons.burn(dt, hz && hz.hazardAt && hz.hazardAt(PC.x, PC.z, PC.y) ? (hz.burn || 10) : WALK && at("walk") ? WALK.dps + (ROOMS ? ROOMS.dps() : 0) : ROOMS ? ROOMS.dps() : 0); }   // 熔岩灼燒：每秒扣 10   // 多場景：場景動畫、邊緣霧、掉下浮空島回傳送台

    // 自動驗收偵測
    if (s.joystickActive && s.mag > 0.3) { CK.tick("mtJoy"); if (Math.abs(s.moveX) > 0.35 && Math.abs(s.moveY) > 0.35) CK.tick("mtDiag"); if (CK.flag.cancelled) CK.tick("mtRecover"); }
    if (s.pointers >= 2) CK.tick("mt2");
    if (s.joystickActive && s.sprint) CK.tick("mt_sprint");
    if (wasAir && s.mag > 0.3 && C.speed() > 0.4) CK.tick("airCtl");
    var ui = inter.uiState().mode;
    if (prevUI === "busy" && ui === "release") CK.tick("autoRelease");
    if (prevUI === "busy" && ui === "grab") CK.tick("autoGrab");
    prevUI = ui;
    if (inter.held && C.speed() > 0.3 && CK.flag.heldSince && now - CK.flag.heldSince > 2000) CK.tick("follow");
    if (fpsCap === 30 && C.speed() > 0.5) CK.tick("fps30");
    if (fpsCap === 60 && C.speed() > 0.5) CK.tick("fps60");

    // 目標高亮與持有顯示
    var tg = inter.target;
    hi.visible = !!tg;
    if (tg) { hi.position.set(tg.pos.x, tg.pos.y + 0.01, tg.pos.z); var sc2 = (tg.radius + 0.08) / 0.25 * (1 + Math.sin(now / 180) * 0.06); hi.scale.set(sc2, sc2, 1); }
    var heldChip = $("#st-held");
    if (inter.held) { heldChip.hidden = false; heldChip.textContent = "持有 " + inter.held.icon + " " + inter.held.name; } else heldChip.hidden = true;
    ring.material.opacity = 0.65 + Math.sin(now / 400) * 0.2;

    if (toastT > 0) { toastT -= dt; if (toastT <= 0) $("#toast").classList.remove("on"); }
    if (!$("#debug").hidden && (dbgT -= dt) <= 0) {
      dbgT = 0.15;
      $("#dbg-txt").textContent =
        "FPS      " + fpsShown + (fpsCap ? "（上限 " + fpsCap + "）" : "") +
        "\n狀態     " + player.sm.state + (player.sm.sub ? " / " + player.sm.sub : "") +
        "\n動畫     " + player.anim.cur + (player.anim.armsOn ? " + 抱持層" : "") + (LIB.info ? "\n" + LIB.info : "") +
        "\n速度     " + C.speed().toFixed(2) + " m/s  " + (C.grounded ? "地面" : "空中 y=" + C.pos.y.toFixed(2)) +
        "\n跳躍     " + C.jumpPhase +
        "\n持有     " + (inter.held ? inter.held.name : "—") + (inter.busy ? "（" + inter.busy + "）" : "") +
        "\n目標     " + (inter.target ? inter.target.name : "—") +
        "\n觸控點   " + input.mt.owners.size + "  " + input.mt.snapshot().map(function (o) { return o.name + "#" + o.id; }).join(" ") +
        "\n最多同時 " + input.mt.stats.maxSimultaneous + " 指；中斷 " + input.mt.stats.cancels + " 次" +
        "\n裝置     " + device.kind + (input.touchUI ? "・觸控介面" : "・鍵盤滑鼠") + "  " + w.innerWidth + "×" + w.innerHeight +
        (sks ? "\n技能     " + NS.CharacterSkillSystem.prototype.status.call(sks) : "") +
        (mons ? "\n怪獸     " + mons.status() : "") +
        (vfx ? (function (v) { return "\n特效     粒子 " + v.particles + "/" + v.max + "  光球 " + v.orbs + "  圓環 " + v.rings + (v.low ? "（低效能）" : ""); })(vfx.stats()) : "") +
        "\n繪製     " + renderer.info.render.calls + " 次  幾何 " + renderer.info.memory.geometries + "  貼圖 " + renderer.info.memory.textures;
    }
    updateCamera(dt);
    if (vfx) vfx.update(dt, camera, renderer);                 // 特效（同一個主迴圈，不另開迴圈）
    updateFx(dt); var c0 = DN && DN.st ? performance.now() : 0; if (DN) DN.update(dt); if (c0) dnCost = performance.now() - c0;
    if (sks) sks.preRender(camera);                            // 範圍魔法的鏡頭震動（鏡頭位置算好之後才加）
    var CUT = w.MFWorld && w.MFWorld.cut; if (CUT && fight.k > 0.3 && player.object.visible) { var bz = renderer.getDrawingBufferSize(new THREE.Vector2()); w.MFWorld.cutFor(camera, player.controller.pos, bz.x, bz.y); }   // 戰鬥視角：樹、竹子擋住角色時挖半透明的窗
    if (SCN && SCN.bloom) SCN.bloom.render(); else renderer.render(scene, camera);   // 場景有 Bloom 時走後處理
    if (CUT) CUT.z = 0;
    if (DN) { c0 = DN.st ? performance.now() : 0; DN.render(renderer, camera); if (c0) dnCost += performance.now() - c0; }      // 傷害數字疊在最上面
  }
  CK.tick("idle");
  boot.classList.add("done");
  w.requestAnimationFrame(frame);
  if (QS.stress === "1") setTimeout(stressRun, 3000);

  // 給自動化測試使用
  w.__lab = { dn: DN, popNum: popNum, rooms: ROOMS, fishing: fishing, totems: TOTEMS, puzzle: PUZZLE, circuit: CIRCUIT, stones: STONES, partner: PARTNER, trial: TRIAL, walk: WALK, scenes: function () { return SCN; }, player: player, input: input, inter: inter, CK: CK, cam: cam, camera: camera, THREE: THREE, renderer: renderer, sks: sks, vfx: vfx, dummies: DUMMIES, mons: mons, climb: function () { return climbSys; } };
  // 測試：網址加 ?aoetest=1，數字鍵 1～5 直接在角色前方預覽五元素範圍魔法（1 地、2 水、3 火、4 風、5 光），不必換造型
  if (QS.aoetest && sks && sks.aoe) {
    var AOE_EL = ["earth", "water", "fire", "wind", "light"];
    w.addEventListener("keydown", function (e) {
      var m = /^Digit([1-5])$/.exec(e.code); if (!m || e.repeat) return;
      e.preventDefault(); e.stopImmediatePropagation();
      var ak = sks.list.filter(function (k) { return k.type === "aoe"; })[0], A = ak.area;   // 半徑、距離跟設定檔一致
      var C = player.controller, c = new THREE.Vector3(C.pos.x + Math.sin(C.yaw) * A.dist, C.pos.y, C.pos.z + Math.cos(C.yaw) * A.dist), el = AOE_EL[+m[1] - 1];
      sks.aoe.trigger(el, c, A.radius, { cast: 0.6, onImpact: function () { sks.aoeHit(ak, c, A.radius); } });
      toast("預覽範圍魔法：" + (w.MFCHAR_SKILLS.skills.filter(function (k) { return k.type === "aoe"; })[0].names[el]));
    }, true);
    toast("範圍魔法預覽：數字鍵 1 地、2 水、3 火、4 風、5 光");
  }
})(window);
