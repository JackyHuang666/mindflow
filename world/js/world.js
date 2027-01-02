/*!
 * MFWorld 執行頁：載入地圖（maps/*.js）、放入原有的背包客角色、第三人稱鏡頭、HUD 與入口。
 * 網址參數：?map=academy-hub  &char=boy-ai|girl-ai  &embed=1（學院內開啟）  &q=low|mid|high|ultra（畫質，預設跟學院設定）
 */
(function () {
  "use strict";
  var NS = window.MFChar, MW = window.MFWorld, THREE = window.THREE, d = document, $ = function (id) { return d.getElementById(id); };
  var boot = $("wBoot");
  if (!THREE || !NS || !MW) { boot.textContent = "3D 引擎載入失敗，請重新整理。"; return; }

  var QS = new URLSearchParams(location.search);
  var EMBED = QS.get("embed") === "1" && window.parent !== window;
  if (EMBED) d.documentElement.classList.add("embed");
  var MAP = MW.maps[QS.get("map") || "academy-hub"] || MW.maps["academy-hub"];
  var WS = MAP.scale || 1, FS = WS > 1 ? WS * 0.8 : 1;                        // 地圖比例（地圖放大時霧也要變淡）
  var BASE = window.WORLD_CHAR_BASE || "../character/";

  /* ===== 輸入（沿用角色系統：左手搖桿、右手技能；電腦 WASD） ===== */
  var stage = $("stage");
  NS.lockBrowserGestures(stage);
  var input = new NS.InputManager({ root: stage, uiParent: stage, actionKeys: { KeyC: "celebrate", KeyX: "celebrate", Enter: "action" } });
  input.actions.addButton({ id: "celebrate", label: "慶祝", icon: "🎉", mode: "tap", slot: 3 });
  var device = input.device;

  /* ===== 畫質：跟學院「畫質與色彩」設定（手機／平板預設中、電腦預設高） ===== */
  var Q = QS.get("q");
  if (!/^(low|mid|high|ultra)$/.test(Q || "")) { try { Q = (JSON.parse(localStorage.getItem("mf-gfx") || "null") || {}).quality; } catch (e) { Q = null; } }
  if (!/^(low|mid|high|ultra)$/.test(Q || "")) Q = device.kind === "desktop" ? "high" : "mid";
  var QS_CAP = { low: 1, mid: 1.25, high: 1.5, ultra: 2 }[Q], phone = device.kind === "phone" || device.kind === "tablet";   // 平板記憶體和手機一樣有限（B-23）：一起用省記憶體模式（貼圖、葉片、陰影、解析度）

  /* ===== 繪圖器與場景 ===== */
  var renderer = new THREE.WebGLRenderer({ canvas: $("cv"), antialias: Q !== "low", alpha: true, powerPreference: "high-performance" });
  var PRQ = parseFloat(QS.get("pr"));                                                  // 測試用：?pr=1 強制繪圖解析度倍率（0.5～2），後製緩衝跟著走
  renderer.setPixelRatio(PRQ >= 0.5 && PRQ <= 2 ? PRQ : Math.min(window.devicePixelRatio || 1, QS_CAP, phone ? 1.5 : 2));
  if (window.MFGLGuard) MFGLGuard.watch(renderer);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.88;
  renderer.shadowMap.enabled = Q !== "low"; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  var lin = function (h) { return new THREE.Color(h).convertSRGBToLinear(); };
  var scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(lin(MAP.fog.color), 0.0042);                 // 指數霧：高空雲海的霧氣景深
  var camera = new THREE.PerspectiveCamera(50, 1, WS > 1 ? 0.25 : 0.1, WS > 1 ? 780 * WS * 1.3 : 780);
  var hemi = new THREE.HemisphereLight(lin("#cfe6ff"), lin("#cdb48a"), 0.72); scene.add(hemi);
  var sun = new THREE.DirectionalLight(lin(MAP.sun.color), MAP.sun.intensity), SUN = new THREE.Vector3().fromArray(MAP.sun.dir).normalize();
  sun.castShadow = renderer.shadowMap.enabled;
  var SM = Q === "mid" ? (phone ? 1024 : 2048) : 4096; sun.shadow.mapSize.set(SM, SM);   // 高解析度柔和陰影（PCFSoftShadowMap）
  // 陰影更新頻率：手機＋中畫質預設每 2 幀重畫一次陰影圖（另一幀沿用上一張，影子最多落後一幀）；?sh=1 每幀（原行為）、?sh=2／3 強制隔 N 幀
  var SHE = QS.get("sh") ? Math.max(1, Math.min(6, parseInt(QS.get("sh"), 10) || 1)) : (phone && Q === "mid" ? 2 : 1), shN = 0;
  function setSHE(n) { SHE = Math.max(1, n); renderer.shadowMap.autoUpdate = SHE === 1; if (SHE === 1) renderer.shadowMap.needsUpdate = false; }
  setSHE(SHE);
  var SHR = WS > 1 ? 42 : 18, SUND = WS > 1 ? 160 : 50;                      // 陰影範圍（以玩家為中心）
  (function (c) { c.left = c.bottom = -SHR; c.right = c.top = SHR; c.near = 1; c.far = SUND * 2.6; })(sun.shadow.camera);
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);

  // 手機、平板、低畫質：大圖改載縮好的小圖（world-small.js；所有經過 three.js 載入器的圖檔與模型都會套用）
  var lite = (phone || Q === "low") && MW.smallUrl && !/[?&]sm=0(&|$)/.test(location.search), sml = lite ? MW.smallUrl : function (u) { return u; };
  if (lite && MW.eco) MW.eco.smallUrl = MW.smallUrl;                                                          // 松柏圖集也用小圖
  if (lite) THREE.DefaultLoadingManager.setURLModifier(sml);
  /* ===== 手繪貼圖（從主畫面與分鏡圖裁出，tex/）：先載入再建圖；載入失敗時改用程式貼圖 ===== */
  var ART = { foliage: "foliage.jpg", blossom: "blossom.jpg", cliff: "cliff.jpg", fall: "fall.jpg", bark: "bark.jpg", marble: "marble.jpg", cloud: "cloud.jpg", cloudSprite: "cloud_sprite.png", cloudSprite2: "cloud_sprite2.png", cloudSprite3: "cloud_sprite3.png", horizon: "horizon.png" };
  var art = {}, artBase = window.WORLD_TEX_BASE || "tex/";
  var artJobs = Object.keys(ART).map(function (k) { return new Promise(function (ok) { var im = new Image(); im.onload = function () { art[k] = im; ok(); }; im.onerror = function () { ok(); }; im.src = artBase + ART[k] + "?v=2"; }); });
  if (THREE.GLTFLoader) artJobs.push(new Promise(function (ok) { new THREE.GLTFLoader().load("models/near_island.glb?v=1", function (g) { art.nearIsland = g.scene; ok(); }, undefined, function () { ok(); }); }));   // 主要浮島的岩石底座（使用者提供，models/near_island.glb）
  [["travertine", "tex/cc0/travertine001_diff_1k.jpg?v=1"], ["travertineN", "tex/cc0/travertine001_nor_1k.jpg?v=1"]].forEach(function (q) { artJobs.push(new Promise(function (ok) { var im = new Image(); im.onload = function () { art[q[0]] = im; ok(); }; im.onerror = function () { ok(); }; im.src = sml(q[1]); })); });   // 戶外鋪路磁磚（使用者提供的 ambientCG Travertine001）
  if (THREE.GLTFLoader) artJobs.push(new Promise(function (ok) { new THREE.GLTFLoader().load("models/backhill_terrace.glb?v=1", function (g) { art.backHill = g.scene; ok(); }, undefined, function () { ok(); }); }));   // map_15 養生村後山的島頂（使用者提供，models/backhill_terrace.glb）
  // （2026-12-21 使用者要求刪除天空中帶樹的浮島：不再載入 models/far_island.glb）
  // 世界樹＋浮島（使用者提供，models/world_tree_isle.glb；2026-12-24 起取代舊世界樹與舊浮島；?wt=old 可看舊版比對）
  var oldTree = /[?&]wt=old(&|$)/.test(location.search);
  if (THREE.GLTFLoader && !oldTree) artJobs.push(new Promise(function (ok) { new THREE.GLTFLoader().load("models/world_tree_isle.glb?v=1", function (g) { art.worldIsle = g.scene; ok(); }, undefined, function () { ok(); }); }));
  // 舊世界樹模型（models/world_tree.glb，只有 ?wt=old 才載入）＋碰撞格（models/world_tree_grid.js）：任一個載入失敗就用原本程式產生的世界樹
  if (THREE.GLTFLoader && oldTree && window.MFWorldTreeData) artJobs.push(new Promise(function (ok) { new THREE.GLTFLoader().load("models/world_tree.glb?v=1", function (g) { art.worldTree = g.scene; ok(); }, undefined, function () { ok(); }); }));
  if (!/[?&]pcg=0/.test(location.search) && window.fetch) artJobs.push(fetch("scenes/pcg/forest_valley_lite.json?v=1").then(function (r) { return r.ok ? r.json() : null; }).then(function (d) { if (d) art.pcgValley = d; }).catch(function () {}));   // 養生村：Vision PCG 森林河谷資料（地形、樹木岩石位置；?pcg=0 可關掉比對）
  // 載入計時：各階段完成的毫秒數（從開啟頁面起算），進場後記到閃退紀錄的「載入」一筆，方便比較不同手機
  var LT = { js: Math.round(performance.now()) }; function mark(k) { LT[k] = Math.round(performance.now()); }
  /* 角色檔案和地圖同時下載：只先放進瀏覽器快取，不解開、不佔記憶體；applyChar 用到時就不必再等網路 */
  (function () {
    var id = QS.get("char"), L = (window.MFCHAR_MODELS || []).concat(window.MFCHAR_LAB_MODELS || []), m = L.filter(function (q) { return q.id === id; })[0]; if (!m || !window.fetch || !/\.json/.test(m.url)) return;
var U = BASE + m.url, get = function (u) { return fetch(sml(u)).then(function (r) { return r.blob(); }).catch(function () {}); }; if (m.tex) get(BASE + m.tex);
    fetch(U).then(function (r) { return r.text(); }).then(function (t) { var dir = U.split("?")[0].replace(/[^/]*$/, ""), re = /"uri":"([^":]{1,120}\.(?:jpg|png|webp))"/g, k; while ((k = re.exec(t))) get(dir + k[1]); }).catch(function () {});
  })();
  Promise.all(artJobs).then(function () { mark("files"); return start(); });
  async function start() {
  // 程式化 PBR 細節貼圖：用 Canvas 在執行時畫出大理石磚紋、石牆、屋瓦、凹凸岩石、金邊雕花、水波法線、葉片（world-tex.js）
  if (Q !== "low" && MW.genTextures) { var GT = MW.genTextures(phone || Q === "mid" ? 256 : 512); Object.keys(GT).forEach(function (k) { if (k !== "ms") art[k] = GT[k]; }); }
  /* ===== 建立地圖 ===== */
  var c = MW.createContext(THREE, scene, { quality: Q, phone: phone, art: art, scale: WS, aniso: Math.min(4, renderer.capabilities.getMaxAnisotropy()) });
  var t0b = performance.now();
  var bld = MAP.build(c);                                                 // 地圖的 build 可以分段（產生器，在各村之間停一下）
  if (bld && bld.next) { if (c.buildStaged && (phone || Q === "low") && !MW.farOff) await c.buildStaged(bld, renderer, new THREE.Vector3(MAP.spawn.x, 0, MAP.spawn.z)); else while (!bld.next().done); }   // 手機：建完一村就存好、釋放，再建下一村；電腦：一次建完
  mark("build");
  var stats = c.finish(); mark("finish");
  c.realism();                                                            // 寫實細節：石材、地磚、屋瓦、岩層的凹凸與粗糙度、水波
  // 實例化物件分區塊（P3 實驗，預設關閉）：?ic=N 開啟，N=格子邊長（公尺）。實測 draw calls 增加 2～3 倍、三角面幾乎不減，故預設不用
  var icM = /[?&]ic=(\d+)/.exec(location.search), icS = /[?&]ics=(\d+)/.exec(location.search);
  if (MW.chunkInstanced && icM && +icM[1] > 0) stats.instChunk = MW.chunkInstanced(THREE, c, { cell: +icM[1], skip: [c.grass], shadowR: icS ? +icS[1] : 70 });
  // 手機效能測試（學院本體既有植栽；新登記植栽見 world-plants.js 自動套用同名參數）：?vd=0.5 只畫 50%；?ish=0 不進陰影 pass。未帶參數時不動
  var vdM = /[?&]vd=([0-9.]+)/.exec(location.search), ishM = /[?&]ish=0(&|$)/.test(location.search);
  if (MW.plants && ((vdM && +vdM[1] > 0 && +vdM[1] < 1) || ishM)) stats.thin = MW.plants.thinLegacy(THREE, c, { frac: vdM ? Math.min(1, +vdM[1]) : 1, noShadow: ishM, skip: [c.grass] });
  stats.buildMs = Math.round(performance.now() - t0b);
  var phys = c.phys;
  // 反射：金色、玻璃、水面會映出天空（材質依種類設定反射強度）
  Object.keys(c.mats).forEach(function (k) {
    var m = c.mats[k]; if (!m || !m.isMeshStandardMaterial) return;
    m.envMapIntensity = /^(gold|goldRoof|glass|glassBlue|glassViolet|glazeCyan|water|blueRoof|violetRoof)/.test(k) ? 1.1 : /^(stone|pave|road)/.test(k) ? 0.3 : 0.2;
  });

  /* ===== 時段：白天／黃昏／夜晚（依時間＝跟學院主畫面相同的規則） ===== */
  var TOD = {
    day: { top: "#1f6fe0", mid: "#6fb6ff", hor: "#c4e2ff", sunCol: "#fff2d0", sunDir: [-0.7, 0.6, 0.4], skySun: [-0.35, 0.55, -0.75], sunSize: 1, sun: "#ffe4b8", sunI: 2.05, hemiS: "#bcd8ff", hemiG: "#d9b27a", hemiI: 0.32, fog: "#b9dbff", near: 110, far: 520, dens: 0.0008, haze: 0.08, exp: 0.64, glow: 1, stars: 0, sea: "#ffffff", cloud: "#ffffff", cloudGlow: 0.32, mtn: "#c3d8f2", fall: "#f4fcff", bloom: 0.38, thr: 0.98, sat: 1.28, tint: "#fff6ea", lift: "#000000", anti: "#c4e2ff", hzLit: "#ffffff", hzShd: "#ffffff", hzLand: "#ffffff", dusk: 0, night: 0 },
    dusk: { top: "#3d5ba8", mid: "#b096b8", hor: "#ffd092", sunCol: "#ffb060", sunDir: [-0.3, 0.3, -0.9], skySun: [-0.3, 0.06, -0.95], sunSize: 2.4, sun: "#ffb27a", sunI: 1.35, hemiS: "#ffc8a6", hemiG: "#6a4a52", hemiI: 0.36, fog: "#dcb0a4", near: 90, far: 460, dens: 0.0044, haze: 0.5, exp: 0.8, glow: 1.6, stars: 0.12, sea: "#e8b6a6", cloud: "#ffd0b2", cloudGlow: 0.42, mtn: "#c9a3b8", fall: "#ffe9d6", bloom: 0.42, thr: 0.97, sat: 1.22, tint: "#fff0e0", lift: "#140600", anti: "#dca3b0", hzLit: "#ffd2ad", hzShd: "#a583a8", hzLand: "#8f7488", dusk: 1, night: 0 },
    night: { top: "#172a5c", mid: "#2c4889", hor: "#5b7bb8", sunCol: "#cfe0ff", sunDir: [0.45, 0.7, -0.45], skySun: [0.4, 0.45, -0.8], sunSize: 1.5, sun: "#9db6ff", sunI: 0.5, hemiS: "#7088cc", hemiG: "#3a4066", hemiI: 0.9, fog: "#253a6c", near: 70, far: 380, dens: 0.0058, haze: 0.45, exp: 0.95, glow: 2.4, stars: 1, sea: "#55689a", cloud: "#6a7eb0", cloudGlow: 0.22, mtn: "#3b5285", fall: "#bcd6ff", bloom: 0.75, thr: 0.84, sat: 1.15, tint: "#e6eeff", lift: "#00040e", anti: "#5b7bb8", hzLit: "#5f76ab", hzShd: "#2b3f74", hzLand: "#334a80", dusk: 0, night: 1 }
  };
  function prep(p) { var o = {}; Object.keys(p).forEach(function (k) { var v = p[k]; o[k] = typeof v === "string" ? lin(v) : Array.isArray(v) ? new THREE.Vector3().fromArray(v).normalize() : v; }); return o; }
  Object.keys(TOD).forEach(function (k) { TOD[k].dens /= FS; TOD[k] = prep(TOD[k]); });
  function mixT(a, b, k) { var o = {}; Object.keys(a).forEach(function (n) { var x = a[n], y = b[n]; o[n] = x.isColor ? x.clone().lerp(y, k) : x.isVector3 ? x.clone().lerp(y, k).normalize() : x + (y - x) * k; }); return o; }
  var TIME_KEY = "mf-world-time", TIME_ORDER = ["auto", "day", "dusk", "night"], TIME_LABEL = { auto: "🕒 依時間", day: "☀️ 白天", dusk: "🌇 黃昏", night: "🌙 夜晚" };
  var timeMode = QS.get("time"); if (TIME_ORDER.indexOf(timeMode) < 0) { try { timeMode = localStorage.getItem(TIME_KEY); } catch (e) { timeMode = null; } } if (TIME_ORDER.indexOf(timeMode) < 0) timeMode = "auto";
  try { if (EMBED && window.parent.__mfFx) timeMode = window.parent.__mfFx.get().time || timeMode; } catch (e) { /* ignore */ }
  function wantedTime() {
    if (timeMode !== "auto") return timeMode;
    var dd = new Date(), h = MW.dayHour ? MW.dayHour(dd) : dd.getHours() + dd.getMinutes() / 60;
    return h >= 6.5 && h < 16.5 ? "day" : (h >= 16.5 && h < 18.5) || (h >= 5.5 && h < 6.5) ? "dusk" : "night";
  }
  // 太陽、月亮依時間移動（world-celestial.js）：直接更新各時段的方向與亮度；早晚的陽光較暖較柔，月亮越圓月光越亮
  var CELB = {}; Object.keys(TOD).forEach(function (k) { TOD[k].moon = 0.5; CELB[k] = { sun: TOD[k].sun.clone(), sunI: TOD[k].sunI, col: TOD[k].sunCol.clone() }; }); var WARM = lin("#ffae66"), celT = 0, celEnv = new THREE.Vector3();
  function celUpdate() {
    if (!MW.celestial) return; var now = new Date(), sm = function (a, b, x) { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
    Object.keys(TOD).forEach(function (k) { var q = MW.celestial(k, now), T = TOD[k], B = CELB[k]; T.skySun.copy(q.sky); T.sunDir.copy(q.light); T.moon = q.phase;
      if (k === "day") { var lo = 1 - sm(16, 42, q.elev); T.sun.copy(B.sun).lerp(WARM, lo * 0.6); T.sunCol.copy(B.col).lerp(WARM, lo * 0.4); T.sunI = B.sunI * (1 - 0.16 * lo); }
      if (k === "night") T.sunI = B.sunI * (0.7 + 0.5 * q.ill); });
  }
  celUpdate();
  var todCur = TOD[wantedTime()], todFrom = todCur, todTo = todCur, todK = 1, todName = wantedTime(), envDirty = true, POST = null;
  function applyTod(T) {
    c.applyTime(T);
    c._tod = T;
    scene.fog.color.copy(T.fog); scene.fog.density = T.dens;
    hemi.color.copy(T.hemiS); hemi.groundColor.copy(T.hemiG); hemi.intensity = T.hemiI;
    sun.color.copy(T.sun); sun.intensity = T.sunI; SUN.copy(T.sunDir);
    renderer.toneMappingExposure = T.exp;
    if (POST) { POST.bloom.threshold = T.thr; POST.grade.uniforms.tint.value.copy(T.tint); POST.grade.uniforms.lift.value.copy(T.lift); }
  }
  // 與學院主畫面同步（從學院開啟時）：時段、6 種畫面效果都跟主畫面「效果設定」一致；在全景切換時段也會改到主畫面
  var host = null; try { if (EMBED && window.parent.__mfFx) host = window.parent.__mfFx; } catch (e) { host = null; }
  var FXSET = { rays: 1, life: 1, grade: 1, halo: 1, water: 1, spark: 1 };
  function syncHost() {
    if (!host) return; var h; try { h = host.get(); } catch (e) { host = null; return; }
    if (h && h.fx) FXSET = h.fx; if (h && TIME_ORDER.indexOf(h.time) >= 0 && h.time !== timeMode) setTime(h.time, false, true);
  }
  setInterval(syncHost, 1000);
  function setTime(mode, instant, fromHost) {
    timeMode = mode; try { localStorage.setItem(TIME_KEY, mode); } catch (e) { /* ignore */ }
    if (host && !fromHost) try { host.setTime(mode); } catch (e) { /* ignore */ }
    $("wTime").textContent = TIME_LABEL[mode];
    var nm = wantedTime(); if (nm === todName && !instant) return;
    if (!instant && NS.MechLog) NS.MechLog.rec({ name: "天色變成" + ({ day: "白天", dusk: "黃昏", night: "夜晚" }[nm] || ""), glyph: nm === "night" ? "night" : "sun" });      // 水鏡回溯可以重看環境變化
    todName = nm; todFrom = todCur; todTo = TOD[nm]; todK = instant ? 1 : 0; if (instant) { todCur = todTo; applyTod(todCur); envDirty = true; }
  }
  $("wTime").onclick = function () { setTime(TIME_ORDER[(TIME_ORDER.indexOf(timeMode) + 1) % TIME_ORDER.length]); toast("時段：" + TIME_LABEL[timeMode].slice(2) + (timeMode === "auto" ? "（現在是" + { day: "白天", dusk: "黃昏", night: "夜晚" }[todName] + "）" : "")); };
  setInterval(function () { if (timeMode === "auto") setTime("auto"); }, 60000);
  // 天空反射貼圖：用目前時段的天空顏色畫一張全景漸層圖，再轉成反射用的貼圖（換時段時重算一次）
  var pmrem = Q === "low" ? null : new THREE.PMREMGenerator(renderer), envCv = d.createElement("canvas"), envRT = null, envTex = null;
  envCv.width = 256; envCv.height = 128;
  function hex(cl) { return "#" + cl.clone().convertLinearToSRGB().getHexString(); }
  function updateEnv() {
    envDirty = false; celEnv.copy(todCur.skySun); if (!pmrem) return;
    var T = todCur, g = envCv.getContext("2d"), gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, hex(T.top)); gr.addColorStop(0.32, hex(T.mid)); gr.addColorStop(0.5, hex(T.hor)); gr.addColorStop(0.56, hex(T.cloud)); gr.addColorStop(1, hex(T.hemiG));
    g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
    var sx = (Math.atan2(T.skySun.z, T.skySun.x) / (Math.PI * 2) + 0.5) * 256, sy = (0.5 - Math.asin(T.skySun.y) / Math.PI) * 128, rg = g.createRadialGradient(sx, sy, 0, sx, sy, 26);
    rg.addColorStop(0, hex(T.sunCol)); rg.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = rg; g.fillRect(0, 0, 256, 128);
    if (envTex) envTex.dispose(); envTex = new THREE.CanvasTexture(envCv); envTex.encoding = THREE.sRGBEncoding; envTex.mapping = THREE.EquirectangularReflectionMapping;
    var old = envRT; envRT = pmrem.fromEquirectangular(envTex); scene.environment = envRT.texture; if (old) old.dispose();
  }

  /* ===== 柔光暈（畫質高／超高才開；中畫質用光暈貼圖代替；低畫質關閉） ===== */
  function loadScript(src) { return new Promise(function (ok, no) { var e = d.createElement("script"); e.src = src; e.onload = ok; e.onerror = no; d.head.appendChild(e); }); }
  var FX = MW.createFX({ THREE: THREE, scene: scene, camera: camera, renderer: renderer, ctx: c, quality: Q, phone: phone });
  var FULL = Q === "high" || Q === "ultra";
  if (Q !== "low") {
    var EX = window.WORLD_THREE_EXAMPLES || "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/";
    (FULL ? ["shaders/CopyShader.js", "shaders/LuminosityHighPassShader.js", "shaders/BokehShader.js", "shaders/SSAOShader.js", "math/SimplexNoise.js", "postprocessing/EffectComposer.js", "postprocessing/RenderPass.js", "postprocessing/ShaderPass.js", "postprocessing/UnrealBloomPass.js", "postprocessing/BokehPass.js", "postprocessing/SSAOPass.js"]
      : ["shaders/CopyShader.js", "shaders/LuminosityHighPassShader.js", "postprocessing/EffectComposer.js", "postprocessing/RenderPass.js", "postprocessing/ShaderPass.js", "postprocessing/UnrealBloomPass.js"])
      .reduce(function (p, f) { return p.then(function () { return loadScript(EX + f); }); }, Promise.resolve())
      .then(function () {
        var W = renderer.domElement.clientWidth || innerWidth, H = renderer.domElement.clientHeight || innerHeight;
        var rt = new THREE.WebGLRenderTarget(W, H, { type: renderer.capabilities.isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType });
        var comp = new THREE.EffectComposer(renderer, rt);
        var ssao = null, god = null, bokeh = null, paint = null;
        if (FULL) {
          // 環境光遮蔽（角落、牆腳、樹下的柔和陰影）；它自己會畫一次場景，所以取代一般的 RenderPass
          ssao = new THREE.SSAOPass(scene, camera, W, H); ssao.kernelRadius = 0.9; ssao.minDistance = 0.0002 * 780 / camera.far; ssao.maxDistance = 0.006 * 780 / camera.far; comp.addPass(ssao);
          // 遠處（雲海、天空背景）的深度精度不夠，會出現假的條紋陰影：只在 70 公尺內做環境光遮蔽，越遠越淡
          ssao.ssaoMaterial.fragmentShader = ssao.ssaoMaterial.fragmentShader.replace("gl_FragColor = vec4( vec3( 1.0 - occlusion ), 1.0 );", "gl_FragColor = vec4( vec3( 1.0 - occlusion * (1.0 - smoothstep( 35.0, 70.0, -viewZ )) ), 1.0 );");
          ssao.ssaoMaterial.needsUpdate = true;
          // 算法線時不畫透明物件（光暈、雲片、粒子、玻璃）：不然會在它們後面多出方形的陰影
          (function () { var ro = ssao.renderOverride.bind(ssao), list = [], tList = -1;
            ssao.renderOverride = function (r, mat, tgt, cc, ca) {
              if (mat !== ssao.normalMaterial) return ro(r, mat, tgt, cc, ca);
              if (performance.now() - tList > 4000) { tList = performance.now(); list = []; scene.traverse(function (o) { if ((o.isSprite || o.isPoints || (o.isMesh && o.material && o.material.transparent)) && o.visible) list.push(o); }); }
              scene.children.forEach(function (o) { if (o.userData.mfFx && o.visible && list.indexOf(o) < 0) list.push(o); });   // 技能特效是臨時出現的，清單還沒更新到也要跳過
              list.forEach(function (o) { o.userData._v = o.visible; o.visible = false; }); ro(r, mat, tgt, cc, ca); list.forEach(function (o) { o.visible = o.userData._v; });
            }; })();
          // 螢幕光束 → 景深
          god = new THREE.ShaderPass(FX.godRaysShader); comp.addPass(god);
          bokeh = new THREE.BokehPass(scene, camera, { focus: 7, aperture: 0.00002, maxblur: 0.0028, width: W, height: H }); comp.addPass(bokeh);
        } else comp.addPass(new THREE.RenderPass(scene, camera));
        // 泛光：地球、水晶、能量光束、光門發出藍金色輝光（中畫質用半解析度，比較省電）
        var bloom = new THREE.UnrealBloomPass(new THREE.Vector2(FULL ? W : W / 2, FULL ? H : H / 2), todCur.bloom, FULL ? 0.55 : 0.45, todCur.thr); comp.addPass(bloom);
        paint = new THREE.ShaderPass(FX.paintShader); paint.enabled = false;
        var grade = new THREE.ShaderPass(FX.gradeShader); comp.addPass(grade);
        POST = { comp: comp, bloom: bloom, grade: grade, god: god, bokeh: bokeh, paint: paint, ssao: ssao };
        resize(); applyTod(todCur);
      })
      .catch(function (e) { console.warn("柔光暈載入失敗，改用一般畫面", e); });
  }

  /* ===== 玩家（沿用原本的背包客模型、動畫與控制） ===== */
  var inter = new NS.InteractionManager(); inter.bounds = 1e6;
  var player = NS.createPlayer({ THREE: THREE, scene: scene, input: input, interaction: inter, character: "boy",
    controller: { bounds: 1e6, walkSpeed: 1.5, runSpeed: 5, jumpHeight: 0.85, radius: 0.26 } });
  var C = player.controller;
  var TG = null;                                                           // 大地藍圖改變的地形（地元素導師特殊技能 1）
  C.groundAt = function (x, z, y) {                                        // 地面高度偵測（樓梯、坡道、浮島高低差）＋大地藍圖的土塊
    var g = phys.groundAt(x, z, y), t = TG ? TG.cellH(x, z) : null;
    if (t != null && (y == null || t <= y + 0.45) && (g == null || t >= g - 0.01)) return t;
    return g;
  };
  function inHall() { return !!c._inside; }
  C.collider = function (P, v, r, c) {                                     // 建築碰撞＋不會走出欄杆＋土塊
    phys.collide(P, v, r, C.glide && !C.grounded && !inHall()); if (TG) TG.collide(P, v, r, c);
    if (c && c.grounded && !c.kinematic) {                                  // 站在地上時，前方低超過 1.5 m 就擋住（不會從高處走下去摔落；和練習場同一規則）
      var g = C.groundAt(P.x, P.z, P.y);
      if (g == null || g < P.y - 1.5) phys.slide(P, v, function (x, z) { var q = C.groundAt(x, z, P.y); return q != null && q >= P.y - 1.5; });   // 沿著邊緣滑過去，不會卡住
    }
  };
  player.object.traverse(function (o) { if (o.isMesh) o.castShadow = true; });
  /** GM 地圖傳送：瞬間移到 (x, z)，面向 yaw；yh＝大約高度（多層的地方用來選對那一層，省略＝最高的地面） */
  function warp(x, z, yaw, yh) {
    if (SIT && typeof standUp === "function") standUp();
    var y = yh != null ? phys.groundAt(x, z, yh + 3) : null; if (y == null) y = phys.groundAt(x, z); if (y == null) return false;
    C.pos.x = x; C.pos.z = z; C.pos.y = y; C.vel.x = C.vel.y = C.vel.z = 0; if (yaw != null) { C.yaw = C.targetYaw = yaw; cam.yaw = yaw + Math.PI; }
    player.object.position.set(x, y, z); updateCamera(0, true, false, null); return true;
  }
  function toSpawn() { var s = MAP.spawn; C.pos.x = s.x; C.pos.z = s.z; C.pos.y = phys.groundAt(s.x, s.z) || 0; C.vel.x = C.vel.y = C.vel.z = 0; C.yaw = C.targetYaw = s.yaw; cam.yaw = s.yaw + Math.PI; }

  // 造型角色（地元素導師…）：從學院開啟時只列出玩家已購買的（網址 own=earth-boy,earth-girl），直接開網址（測試）則全部列出
  var OWN = EMBED ? String(QS.get("own") || "").split(",").filter(Boolean) : null;
  var AI = (window.MFCHAR_MODELS || []).concat((window.MFCHAR_LAB_MODELS || []).filter(function (m) { return !OWN || OWN.indexOf(m.id) >= 0; }))
    .map(function (m) { return Object.assign({}, m, { url: BASE + m.url, face: m.face, tex: m.tex && BASE + m.tex }); });
  var WSK = window.MFWorldSkills ? MFWorldSkills.init({ THREE: THREE, player: player, input: input, toast: function (t) { toast(t); }, base: BASE, camYaw: function () { return cam.yaw; }, topView: function () { return !!cam.v25; },
    waterAt: function (x, z) { return c.waterAt ? c.waterAt(x, z, C.pos.y) : null; }, placeAt: function (x, z) { return c.placeAt ? c.placeAt(x, z, C.pos.y) : "pond"; }, night: function () { return todCur.night > 0.5; },                 // 釣魚：水面高度
    cam: function () { return cam; }, mons: function () { return COMBAT && COMBAT.sys; },
    truths: function () { return TRIAL ? TRIAL.truths() : []; },
    washables: function () { return TRIAL ? TRIAL.list() : []; },               // 柔水化勁的水掌：可以推動、澆熄的機關
    bridgeCollide: function (P, v, r) { phys.collide(P, v, r, true); },
    liftStones: c.liftStones || (c.liftStones = []), liftGround: function (x, z) { var g = C.groundAt(x, z, C.pos.y + 1); return g == null ? C.pos.y : g; },            // 巨岩搬運：落點高度；不能丟到水裡、建築裡、島外
    liftOk: function (x, z) { var g = C.groundAt(x, z, C.pos.y + 1); return g != null && Math.abs(g - C.pos.y) < 6 && !phys.blocked(x, z, g + 0.3, 0.5); },
    totems: function () { return TOTEMS ? TOTEMS.list : []; }, faceCam: function (y) { cam.yaw = y; cam.manualT = 0; }, skyBlock: function () { return inHall() ? "室內不能施放，請到戶外" : (c.lifts || []).some(function (l) { return l.rider; }) ? "搭乘光梯時不能施放" : null; },      // 天穹聖眼
    solidAt: function (x, y, z) { return phys.solidAt(x, y, z); },               // 風脈傳送：風洞不能穿過建築
    blinkBlock: function () { return SIT ? "先站起來再瞬移" : null; }, blinkLand: function (x, y, z, r) { return phys.walkable(x, z, y, r) && !phys.blocked(x, z, y, 0); },
    scene: scene, camera: camera, dom: renderer.domElement, groundAt: function (x, z) { return phys.groundAt(x, z, C.pos.y + 0.5); }, low: QS.get("fx") === "low" || /iPhone|Android.+Mobile/i.test(navigator.userAgent) }) : null;
  TG = WSK && WSK.terrain || null;
  // 圖騰（天穹聖眼的傳送點）：九個主要地標，傳送落點沿用地圖傳送清單，圖騰放在旁邊草地（c.totemSpots）
  var TOTEMS = WSK && NS.Totems ? new NS.Totems({ THREE: THREE, parent: scene, id: MAP.id || "academy", vfx: WSK.vfx, toast: function (t) { toast(t); }, block: function (x, y, z, r, h) { phys.addCircleObstacle(x, z, r, y - 0.5, y + h); } }) : null;
  if (TOTEMS) [["map_01", "出生觀景台"], ["map_03", "能量核心廣場"], ["map_06", "智慧殿堂"], ["map_10", "智慧村"], ["map_14", "養生村"], ["map_18", "共創村"], ["map_22", "導師村"], ["map_30", "圓滿村"], ["map_26", "世界樹浮島"]].forEach(function (n) {
    var q = (c.gmWarps || []).filter(function (g) { return g.id === n[0]; })[0], y; if (!q) return; y = phys.groundAt(q.x, q.z, q.y + 3); if (y == null) y = phys.groundAt(q.x, q.z); if (y == null) return;
    var sp = (c.totemSpots || {})[n[0]], sy = sp ? phys.groundAt(sp[0], sp[1], sp[2] || 20) : null;   // 地圖指定的草地位置；沒有指定才在傳送點旁邊找空位
    if (sy != null) { TOTEMS.add({ id: n[0], name: n[1], x: sp[0], y: sy, z: sp[1], ax: q.x, ay: y, az: q.z, yaw: q.yaw }); return; }
    var p = NS.Totems.spot(q.x, q.z, q.yaw, function (x, z) { var g = phys.groundAt(x, z, y + 0.3); return g != null && Math.abs(g - y) < 0.25 && phys.walkable(x, z, g, 0.7) && !phys.blocked(x, z, g + 0.2, 0.75) ? g : null; }); if (p) TOTEMS.add({ id: n[0], name: n[1], x: p.x, y: p.y, z: p.z, ax: q.x, ay: y, az: q.z, yaw: q.yaw });
  });
  // 怪獸戰鬥（world-combat.js）：GM 佈置模式設成「可戰鬥」的怪獸。被打倒 2 秒後在最近一座已解鎖的圖騰復活，沒有就回入口
  var BT;
  var COMBAT = WSK && MW.combat ? MW.combat({ THREE: THREE, scene: scene, phys: phys, player: player, camera: camera, renderer: renderer, dom: renderer.domElement, toast: function (t) { toast(t); }, vfx: WSK.vfx, low: Q === "low" || phone, loadClip: WSK.loadClip, sks: function () { return WSK.sks; },
    waterAt: function (x, z, y) { return c.waterAt ? c.waterAt(x, z, y) : null; }, busy: function () { return !readyFlag || !!intro || !!SIT || !!(WSK.fishing && WSK.fishing.active) || (c.lifts || []).some(function (l) { return l.rider; }); },
    revive: function (P) { var b = null, bd = 1e9; (TOTEMS ? TOTEMS.list : []).forEach(function (t) { var d = Math.hypot(t.ax - P.x, t.ay - P.y, t.az - P.z); if (t.on && d < bd) { bd = d; b = t; } }); var s = MAP.spawn; return b ? { x: b.ax, y: b.ay, z: b.az, yaw: b.yaw || 0 } : { x: s.x, y: phys.groundAt(s.x, s.z) || 0, z: s.z, yaw: s.yaw }; } }) : null;
  // 智慧村的水掌機關：水車閘門、炭火石燈陣（走近才建立）
  var TRIAL = WSK && MW.waterTrial ? MW.waterTrial({ THREE: THREE, scene: scene, phys: phys, player: player, toast: function (t) { toast(t); }, vfx: WSK.vfx, low: Q === "low" || phone, fx: function () { return WSK.sks && WSK.sks.wfx; }, isWater: function () { return WSK.element() === "water"; } }) : null;
  // 共創村（風學院）北側空地的風語石陣：順風傳音的信標喚醒三座風語石，得到風之結晶（每天一次）。走到 90 公尺內才建立
  var STONES = null, WSTN = MAP.id == null && MW.maps["academy-hub"] === MAP ? { x: 160, z: -13, y: 2, st: [[170, -18], [150, -10], [167, -4]] } : null;
  function windStones(dt) {
    var P = player.controller.pos, d; if (!WSTN || !WSK || !NS.WindStones) return; d = Math.hypot(P.x - WSTN.x, P.z - WSTN.z);
    if (!STONES) { if (d > 90) return; STONES = new NS.WindStones({ THREE: THREE, parent: scene, x: WSTN.x, z: WSTN.z, y: WSTN.y, stones: WSTN.st, radius: 2, keep: 30, vfx: WSK.vfx, toast: function (t) { toast(t); }, obstacles: { push: function (q) { phys.addCircleObstacle(q.x, q.z, q.r, WSTN.y - 0.5, WSTN.y + q.h); } },
      onSolved: function () { var r = NS.dailyLoot ? NS.dailyLoot("windstone", "g_wind", "風之結晶", "喚醒風語石陣") : { msg: "" }; toast("🍃 風語石全部醒了！" + r.msg); } }); }
    STONES.g.visible = d < 150; if (d < 60) STONES.update(dt, P);
  }
  // 攀爬（預設技能，和練習場同一套）：按跳躍攀附岩壁／邊緣（之後地圖加上梯子、繩子也一樣），上下操作移動；超過 1.5 m 的邊緣不能往下跳
  var CLIMB = NS.ClimbSystem ? NS.ClimbSystem({ THREE: THREE, player: player, heightAt: function (x, z) { return C.groundAt(x, z, C.pos.y + 2); }, nullAs: -1e4,
    climbables: MAP.climbables || [], hint: function (t) { toast(t); },
    loadFBX: function (e) { var cc = window.__mfClimbSrc = window.__mfClimbSrc || {}; return cc[e.id] || (cc[e.id] = NS.MixamoClip.load(THREE, BASE + e.file)); } }) : null;   // scene／camera：能量球技能與特效
  var charIdx = Math.max(0, AI.findIndex(function (m) { return m.id === QS.get("char"); }));
  var rigCache = {};
  function applyChar(done) {
    var m = AI[charIdx]; $("wChar").textContent = m ? m.label : "🧑 背包客";
    if (WSK) WSK.refresh(m);
    if (!m) { if (done) done(); return; }
    if (rigCache[m.id]) { player.setCharacter({ rig: rigCache[m.id] }); shadowOn(); if (done) done(); return; }
    NS.GLBCharacterLoader.load(THREE, m.url, Object.assign({ height: 1 }, m, { name: m.label })).then(function (rig) {
      rig.keep = true; rigCache[m.id] = rig; if (WSK) WSK.attach(rig, m); if (AI[charIdx] === m) { player.setCharacter({ rig: rig }); shadowOn(); if (c._warm) c._warm.add(player.object); } if (done) done();
    }, function (err) { console.error(err); toast("角色模型載入失敗，先用備用角色"); if (done) done(); });
  }
  function shadowOn() {
    player.object.traverse(function (o) {
      if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = false;
      // 手機／低畫質：角色模型的 2048 貼圖縮成 1024（顯示記憶體 −3/4）
      if (phone || Q === "low") (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) {
        ["map", "normalMap", "roughnessMap", "metalnessMap", "emissiveMap", "aoMap"].forEach(function (k) {
          var t = m && m[k], im = t && t.image; if (!im || t.__mfSmall || (im.width || 0) <= 1024) return;
          try { var cv = document.createElement("canvas"); cv.width = cv.height = 1024; cv.getContext("2d").drawImage(im, 0, 0, 1024, 1024); t.image = cv; t.__mfSmall = true; t.needsUpdate = true; if (im.close) im.close(); } catch (e) {}
        });
      });
    });
  }
  $("wChar").onclick = function () { if (AI.length < 2) return; charIdx = (charIdx + 1) % AI.length; applyChar(); var q = new URLSearchParams(location.search); q.set("char", AI[charIdx].id); history.replaceState(null, "", "?" + q); };

  /* ===== 鏡頭：第三人稱斜後方跟隨；拖曳旋轉（左右＋上下）、滾輪／雙指縮放、避開建築與地形 ===== */
  var cam = { yaw: 0, pitch: 0.32, pitch0: 0.32, dist: 6.5, cur: 6.5, min: 2.2, max: WS > 1 ? 70 : 16, target: new THREE.Vector3(), manualT: 9, pitchD: 0 };
  var PRESETS = [[3.6, 0.22, "近"], [6.5, 0.32, "中"], [11, 0.5, "遠"]].concat(WS > 1 ? [[42, 0.42, "全景"]] : []), preset = 1;
  /* 室內（c.indoors 裡有 room 的：世界樹各樓層、智慧村）用自己的鏡頭（2027-01-02）
   *   範圍只看房間的圓牆、地板、天花，不被家具推來推去；擋住角色的東西改成半透明（world-cut.js）；縮放 2.5～8 公尺；不自動轉；室內外各自記住距離與角度 */
  var ROOM = { min: 2.5, max: 8, pre: [3.2, 5, 8, 8] };
  /* 2.5D 視角（character/js/ViewMode.js）：只在戶外；室內、溫室裡、搭光梯時暫停。鏡頭不避障，擋住角色的建築挖半透明窗 */
  var VIEW = NS.ViewMode, V25 = { min: 6, max: 16, dist: 8.5 };
  function want25(RM) {
    if (!VIEW || !VIEW.on() || RM || (c.lifts || []).some(function (l) { return l.rider; })) return false;
    return !(c.indoors || []).some(function (Z) { return !Z.room && C.pos.y > Z.y0 && C.pos.y < Z.y1 && Math.hypot(C.pos.x - Z.x, C.pos.z - Z.z) < Z.r; });
  }
  function zoomCam(k) { var R = cam.v25 ? V25 : cam.room ? ROOM : cam; cam.dist = THREE.MathUtils.clamp(cam.dist * k, R.min, R.max); if (cam.v25) V25.dist = cam.dist; }
  function presetCam(i) { if (VIEW) VIEW.set(false); cam.v25 = false; preset = i; cam.dist = cam.room ? ROOM.pre[i] : PRESETS[i][0]; cam.pitch = cam.pitch0 = PRESETS[i][1]; cam.ease = null; $("wCam").textContent = "🎥 " + PRESETS[i][2]; }
  function roomAt(P) {   // 人在哪個房間；站在兩間之間的走道也算
    var L = c.indoors, near = null, n = 0, i, Z, d; if (!L) return null;
    for (i = 0; i < L.length; i++) { Z = L[i]; if (!Z.room || P.y < Z.y0 || P.y > Z.y1) continue; d = Math.hypot(P.x - Z.x, P.z - Z.z) - Z.r; if (d < 0) return Z; if (d < 3.5) { n++; if (!near) near = Z; } }
    return n > 1 ? near : null;
  }
  function roomHas(Z, x, z, m) { for (var L = c.indoors, i = 0; i < L.length; i++) if (L[i].room === Z.room && C.pos.y >= L[i].y0 && C.pos.y <= L[i].y1 && Math.hypot(x - L[i].x, z - L[i].z) < L[i].r - m) return L[i]; return null; }
  function roomShut(Z, x, z) {   // near＝相通的房間 id；牆另一邊不相通的房間，鏡頭不能進去
    for (var L = c.indoors, i = 0, no = false; i < L.length; i++) { var q = L[i]; if (q.room !== Z.room || C.pos.y < q.y0 || C.pos.y > q.y1 || Math.hypot(x - q.x, z - q.z) > q.r) continue; if (q === Z || Z.near.indexOf(q.id) >= 0) return false; no = true; }
    return no;
  }
  function roomCam(dt, snap, Z, pt) {
    var P = C.pos, t = cam.target, sx = Math.sin(cam.yaw), sz = Math.cos(cam.yaw), i, fl = Z.floors[0]; for (i = 0; i < Z.floors.length; i++) if (Z.floors[i] < P.y + 0.6) fl = Z.floors[i];
    // 往後退最多能退多遠（水平）：碰到圓牆為止
    var m = Math.min(0.8, Math.max(0.15, Z.r - Math.hypot(t.x - Z.x, t.z - Z.z) - 0.3)), D = Math.min(cam.dist, ROOM.max), hm = D, a = 0;
    function out(h) { var x = t.x + sx * h, z = t.z + sz * h; if (Z.near && roomShut(Z, x, z)) return true;
      return !roomHas(Z, x, z, m) && (Z.room === "tree" || Z.tight || phys.camSolid(x, t.y + 0.6, z)); }
    for (i = 1; i <= 16; i++) { var h = D * i / 16; if (out(h)) { for (var b = 0; b < 6; b++) { var q = (a + h) / 2; if (out(q)) h = q; else a = q; } hm = a; break; } a = h; }
    // 靠牆：先把鏡頭抬高來保持距離（最多 43°），還是太近才再抬高
    var el = pt, d = D; if (cam.watch && pt < 0.15) d = Math.min(D, hm / Math.cos(pt));      // 看投影布幕時：靠牆就拉近，不抬高成俯視（world-mind-live.js）
    else if (D * Math.cos(pt) > hm) { var dm = Math.min(D, 3); el = Math.max(pt, Math.min(0.75, Math.acos(Math.min(1, hm / D)))); d = Math.min(D, hm / Math.cos(el)); if (d < dm && pt > 0) { el = Math.max(el, Math.min(1.3, Math.acos(Math.min(1, hm / dm)))); d = Math.min(dm, hm / Math.cos(el)); } }
    cam.el = snap || cam.el == null ? el : cam.el + (el - cam.el) * (1 - Math.exp(-12 * dt)); d = Math.min(d, hm / Math.max(0.05, Math.cos(cam.el)));
    var here = roomHas(Z, t.x + sx * d * Math.cos(cam.el), t.z + sz * d * Math.cos(cam.el), 0) || Z, top = Math.min(Z.top != null ? Z.top : fl + Z.h, here.top != null ? here.top : fl + (here.h || Z.h)) - 0.15;
    if (cam.el > 0.02) d = Math.min(d, (top - t.y) / Math.sin(cam.el));
    d = Math.max(0.5, d); cam.cur = snap ? d : cam.cur + (d - cam.cur) * (1 - Math.exp(-12 * dt)); cam.cur = Math.min(cam.cur, Math.max(0.5, hm / Math.max(0.05, Math.cos(cam.el)))); cam.free = 0; cam.thin = 0;
    var ce = Math.cos(cam.el); camera.position.set(t.x + sx * ce * cam.cur, t.y + Math.sin(cam.el) * cam.cur, t.z + sz * ce * cam.cur);
    var g = phys.groundAt(camera.position.x, camera.position.z, fl + 1.2), lo = (g != null && g > fl ? g : fl) + 0.35; camera.position.y = THREE.MathUtils.clamp(camera.position.y, lo, Math.max(lo, top)); cam.up = 0;   // 永遠留在這一層的地板與天花之間
  }
  var CUT = window.MFWorld && window.MFWorld.cut;
  function cutOn() {   // 只在畫主畫面時打開（倒影、環境貼圖不挖洞）
    if (!CUT || !(cam.room || cam.v25) || !player.object.visible) return;
    var t = POST && POST.comp.renderTarget1; MFWorld.cutFor(camera, C.pos, t ? t.width : renderer.domElement.width, t ? t.height : renderer.domElement.height);
  }
  (function camInput() {
    var ch = input.camHandler, pts = new Map();
    ch.multi = true;                                                     // 讓第二根手指也能落在鏡頭區（雙指縮放）
    function spread() { var a = Array.from(pts.values()); return a.length < 2 ? 0 : Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); }
    ch.onDown = function (p) { pts.set(p.id, { x: p.x, y: p.y }); };
    ch.onMove = function (p) {
      var o = pts.get(p.id); if (!o) return;
      if (pts.size >= 2) { var b = spread(); o.x = p.x; o.y = p.y; var a = spread(); if (a > 0 && b > 0) zoomCam(b / a); }
      else { input.camDelta += p.x - o.x; cam.pitchD += p.y - o.y; o.x = p.x; o.y = p.y; }   // 往下拉＝俯視、往上拉＝仰角（放開後維持角度）
      cam.manualT = 0;
    };
    ch.onUp = function (p) { pts.delete(p.id); };
    stage.addEventListener("wheel", function (e) { e.preventDefault(); zoomCam(1 + Math.sign(e.deltaY) * Math.min(0.25, Math.abs(e.deltaY) * 0.0015)); cam.manualT = 0; }, { passive: false });
  })();
  $("wCam").onclick = function () { presetCam((preset + 1) % PRESETS.length); };
  var _dir = new THREE.Vector3(), _p = new THREE.Vector3();
  function updateCamera(dt, snap, moving, s) {
    var P = C.pos;
    var drag = s ? s.cameraDelta : 0; if (cam.v25) { cam.yaw = VIEW.yaw(cam.yaw, drag, dt, snap); cam.pitchD = 0; } else cam.yaw -= drag * 0.0065;
    // 進出室內：換成那一邊上次調好的距離與角度
    var RM = (c.lifts || []).some(function (l) { return l.rider; }) ? cam.room : roomAt(P), W25 = want25(RM);
    if (cam.v25 && !W25) { cam.v25 = false; cam.dist = cam.o25[0]; cam.ease = cam.o25[1]; }
    if (!RM !== !cam.room) { var old = cam.room ? "inn" : "outn", now = RM ? "inn" : "outn"; cam[old] = [cam.dist, cam.ease != null ? cam.ease : cam.pitch]; var nw = cam[now] || [ROOM.pre[1], 0.38]; cam.dist = nw[0]; cam.ease = nw[1]; cam.el = null; } cam.room = RM;
    if (W25 && !cam.v25) { cam.v25 = true; cam.o25 = [cam.dist, cam.ease != null ? cam.ease : cam.pitch]; cam.dist = V25.dist; cam.ease = VIEW.PITCH; if (snap) cam.yaw = VIEW.yaw(0, 0, 0, true); }
    if (cam.ease != null) { if (cam.pitchD) cam.ease = null; else { cam.pitch = snap ? cam.ease : cam.pitch + (cam.ease - cam.pitch) * (1 - Math.exp(-5 * dt)); if (Math.abs(cam.pitch - cam.ease) < 0.004) cam.ease = null; } }
    var under = !!c.mirrors && c.mirrors.some(function (q) { return !q.low && Math.hypot(P.x - q.pos.x, P.z - q.pos.z) < q.r && P.y < q.top && P.y > q.top - 9; });      // 頭上是鏡面天花：可以再往上抬頭，看見鏡中的自己
    cam.pitch = THREE.MathUtils.clamp(cam.pitch + cam.pitchD * 0.0045, under ? -1.1 : Math.min(-0.55, cam.pitch + 1.6 * dt), 1.35); cam.pitchD = 0; var pt = Math.max(cam.pitch, -0.55);   // 負＝從低處往上看（仰角）、大＝往下俯視
    cam.manualT += dt;
    // 移動時鏡頭慢慢回到角色斜後方（玩家手動轉鏡頭後 3 秒內不干擾；斜走、橫移、滑鼠點地移動時不跟，鏡頭不會自己轉）
    var fwT = !RM && !cam.v25 && moving && cam.manualT > 3 && s && !s.clickMove ? (1 - THREE.MathUtils.smoothstep(Math.abs(s.moveX), 0.3, 0.6)) * THREE.MathUtils.smoothstep(s.moveY, -0.35, 0) : 0;
    cam.fw = (cam.fw || 0) + (fwT - (cam.fw || 0)) * (1 - Math.exp(-4 * dt));             // 跟轉的力道漸進，不會在斜向時忽開忽關
    if (cam.fw > 0.01) cam.yaw = NS.math.dampAngle(cam.yaw, C.yaw + Math.PI, 1.3 * cam.fw, dt);
    var ky = snap ? 1 : 1 - Math.exp(-6 * dt);
    // 跟隨：把這一格內角色的移動算進去，落後距離只跟速度有關、跟幀數無關（原本幀數一起伏，角色就在畫面裡前後抖）
    var ek = snap ? 0 : Math.exp(-10 * dt), lg = snap || !cam.px ? 0 : (1 - ek) / (10 * Math.max(dt, 1e-4)); if (!cam.px) cam.px = { x: P.x, z: P.z };
    var mx = P.x - cam.px.x, mz = P.z - cam.px.z; if (mx * mx + mz * mz > 9) lg = 1; cam.px.x = P.x; cam.px.z = P.z;
    cam.target.x = P.x + (cam.target.x - (P.x - mx)) * ek - mx * lg; cam.target.z = P.z + (cam.target.z - (P.z - mz)) * ek - mz * lg;
    cam.target.y += (P.y + 1.05 - cam.target.y) * ky;
    var cp = Math.cos(pt);
    _dir.set(Math.sin(cam.yaw) * cp, Math.sin(pt), Math.cos(cam.yaw) * cp);
    var ride = null; if (c.lifts) for (var lk = 0; lk < c.lifts.length; lk++) if (c.lifts[lk].rider) ride = c.lifts[lk];
    if (RM && !ride) roomCam(dt, snap, RM, pt); else {
    // 鏡頭碰撞：從角色往鏡頭方向逐段檢查，碰到建築、浮島或地面就拉近
    var allow = cam.dist, steps = cam.dist > 20 ? 44 : 22, t0 = 0.5;
    // 地面只看「這一段視線附近」的那一層：世界樹、橋、浮島上方還有別的樓層，不能拿最高的那層來比（B-50）
    var zone = null;
    if (c.indoors && !ride) for (var zi = 0; zi < c.indoors.length; zi++) { var Z = c.indoors[zi]; if (P.y > Z.y0 && P.y < Z.y1 && Math.hypot(P.x - Z.x, P.z - Z.z) < Z.r) zone = Z; }
    var zr = zone ? Math.max(zone.r - 0.8, Math.hypot(cam.target.x - zone.x, cam.target.z - zone.z) + 0.3) : 0;
    function camHit(t) {
      _p.copy(cam.target).addScaledVector(_dir, t);
      if (zone && (Math.hypot(_p.x - zone.x, _p.z - zone.z) > zr || _p.y > (zone.top != null ? zone.top : cam.target.y + 5.7))) return true;   // 圓形室內：鏡頭不穿出牆與天花板
      if (phys.camSolid(_p.x, _p.y, _p.z)) return true;
      var g = phys.groundAt(_p.x, _p.z, _p.y + 0.6); return cam.pitch > 0.05 && g != null && _p.y < g + 0.35;   // 仰角時碰到地面不拉近（下面改成貼著地面）
    }
    function rock(t) { _p.copy(cam.target).addScaledVector(_dir, t); var g = phys.groundAt(_p.x, _p.z, _p.y + 0.6); return !!(phys.camWalls && phys.camWalls.some(function (f) { return f(_p.x, _p.y, _p.z); })) || phys.solids.some(function (q) { return _p.y < q.top && _p.y > q.bottom && Math.hypot((_p.x - q.x) / q.rx, (_p.z - q.z) / q.rz) < 0.95; }) || (g != null && _p.y < g + 0.35); }   // 2.5D 只避山壁與地形；建築交給半透明窗
    var free = false; if (cam.v25) {   // 2.5D：鏡頭那一點卡在山壁裡時，先把角度抬高找空位
      var e0 = pt; for (var ei = 0; ei < 4 && !free; ei++) { e0 = Math.min(1.45, pt + ei * 0.16); _dir.set(Math.sin(cam.yaw) * Math.cos(e0), Math.sin(e0), Math.cos(cam.yaw) * Math.cos(e0)); free = !rock(cam.dist); } if (!free) e0 = pt;
      cam.e25 = snap || cam.e25 == null ? e0 : cam.e25 + (e0 - cam.e25) * (1 - Math.exp(-5 * dt)); _dir.set(Math.sin(cam.yaw) * Math.cos(cam.e25), Math.sin(cam.e25), Math.cos(cam.yaw) * Math.cos(cam.e25));
    } else cam.e25 = null;
    if (!free && !(ride && ride.camMax)) for (var i = 1; i <= steps; i++) {   // 搭光梯時鏡頭只受通道大小限制，不會每經過一層樓板就被拉到身上
      var t = 0.5 + (cam.dist - 0.5) * i / steps;
      if (camHit(t)) { for (var bi = 0; bi < 4; bi++) { var tm = (t0 + t) / 2; if (camHit(tm)) t = tm; else t0 = tm; } allow = Math.max(0.6, t0 - 0.25); break; }   // 找出準確的碰撞位置（原本以一段 0.27 m 跳動，跑步時鏡頭會一頓一頓）
      t0 = t;
    }
    // 高的細柱（樹幹、樹柱）：經過時不理它；擋在鏡頭與角色之間超過 0.45 秒才慢慢繞到它前面
    var tall = 0; if (!cam.v25 && !(ride && ride.camMax)) for (var ti = 1; ti <= 16 && !tall; ti++) { var tt = 0.7 + (allow - 0.7) * ti / 16; _p.copy(cam.target).addScaledVector(_dir, tt); if (phys.camPillar(_p.x, _p.y, _p.z)) tall = tt; }
    cam.thin = tall ? Math.min(0.9, (cam.thin || 0) + dt) : Math.max(0, (cam.thin || 0) - dt * 2); if (tall && cam.thin > 0.45) allow = Math.max(1.6, Math.min(allow, tall - (allow - 0.7) / 16 - 0.35));
    if (c.lifts) for (var lj = 0; lj < c.lifts.length; lj++) if (c.lifts[lj].rider && c.lifts[lj].camMax) allow = Math.min(allow, c.lifts[lj].camMax);   // 搭乘窄通道的光梯：鏡頭留在通道裡
    cam.free = allow < cam.cur - 0.02 ? 0 : (cam.free || 0) + dt;                              // 障礙離開 0.25 秒後才慢慢退回去，經過一排柱子不會一直前後拉
    cam.cur = snap ? allow : allow < cam.cur ? cam.cur - Math.min((cam.cur - allow) * (1 - Math.exp(-7 * dt)), 9 * dt) : cam.free > 0.25 ? cam.cur + (allow - cam.cur) * (1 - Math.exp(-2.2 * dt)) : cam.cur;
    camera.position.copy(cam.target).addScaledVector(_dir, cam.cur);
    var cg = phys.groundAt(camera.position.x, camera.position.z, Math.max(camera.position.y, P.y - 0.6) + 0.9), up = cg == null ? 0 : Math.max(0, cg + 0.35 - camera.position.y);
    cam.up = snap ? up : (cam.up || 0) + (up - (cam.up || 0)) * (1 - Math.exp(-(up > (cam.up || 0) ? 14 : 5) * dt)); camera.position.y += cam.up;   // 不鑽到地面下（平順抬高，不瞬移）
    }
    camera.lookAt(cam.target.x, cam.target.y + 0.12 + (pt < 0 ? -pt * cam.cur * 0.4 : 0), cam.target.z);   // 仰角：鏡頭貼近地面、視線往上抬
    cam.k25 = snap ? +!!cam.v25 : (cam.k25 || 0) + (+!!cam.v25 - (cam.k25 || 0)) * (1 - Math.exp(-5 * dt)); if (cam.k25 > 0.001) camera.rotateX(VIEW.TILT * cam.k25);   // 2.5D：角色放低一點，前方看得更遠
    if (cam.pitch < pt) camera.rotateX((pt - cam.pitch) * 1.45);              // 鏡面天花下再抬頭：鏡頭位置不動，只有視線往上
    player.object.visible = cam.cur > 0.9;                                   // 鏡頭被擠到角色身上時暫時隱藏角色
    sun.position.set(P.x + SUN.x * SUND, P.y + SUN.y * SUND, P.z + SUN.z * SUND); sun.target.position.set(P.x, P.y, P.z);
  }
  // 鏡面天花的倒影（c.mirrors，由室內區登記）：每格只拍六面中的一面，拍完就停；時段明暗改變時重拍
  var MCC = null, MCN = 0;
  function shootMirror() {
    var e = c.mirrors.find(function (q) { return q.face < 6; }); if (!e || (c.warmBusy && c.warmBusy()) || ++MCN % 2 || (c.zoneLoading && c.zoneLoading(e))) return;
    if (!MCC) MCC = new THREE.CubeCamera(0.2, 120, e.rt);
    MCC.position.copy(e.pos); MCC.updateMatrixWorld(true);
    var pv = player.object.visible, vis = c.mirrors.map(function (q) { return q.mesh.visible; }), oc = renderer.getClearColor(new THREE.Color()), oa = renderer.getClearAlpha(), sh = renderer.shadowMap.autoUpdate;
    player.object.visible = false; c.mirrors.forEach(function (q) { q.mesh.visible = false; }); renderer.shadowMap.autoUpdate = false; renderer.setClearColor(todCur.night > 0.5 ? 0x1b2744 : 0xb9cdd2, 1);
    e.rt.texture.generateMipmaps = e.face === 5; renderer.setRenderTarget(e.rt, e.face); renderer.clear(); renderer.render(scene, MCC.children[e.face]); renderer.setRenderTarget(null);
    renderer.setClearColor(oc, oa); renderer.shadowMap.autoUpdate = sh; c.mirrors.forEach(function (q, i) { q.mesh.visible = vis[i]; }); player.object.visible = pv;
    if (++e.face === 6) e.uK.value = 1;
  }
  // 鏡面裡的玩家：把角色上下翻轉後單獨畫進一張小圖，鏡面著色器再疊上去；人在這個空間、鏡面在畫面裡才畫。之後的隊友角色放進 c.mirrorCast（Object3D 陣列）就會一起映出
  var MP = null;
  function castMirror() {
    var P = player.object.position, on = null;
    c.mirrors.forEach(function (q) { q.uP.value = 0; if (q.face > 5 && !q.noCast && Math.hypot(P.x - (q.at || q.pos).x, P.z - (q.at || q.pos).z) < (q.cr || q.r) && P.y < q.top && P.y > q.top - 9) on = q; }); if (!on) return;
    if (!MP) { MP = { sc: new THREE.Scene(), up: new THREE.Object3D(), fr: new THREE.Frustum(), m: new THREE.Matrix4(), sp: new THREE.Sphere(), s: new THREE.Vector2(), L: [], rt: new THREE.WebGLRenderTarget(4, 4) }; MP.sc.autoUpdate = false; MP.rt.texture.encoding = POST ? THREE.LinearEncoding : THREE.sRGBEncoding; scene.traverse(function (o) { if (o.isLight) MP.L.push(o); }); }
    camera.updateMatrixWorld(); MP.fr.setFromProjectionMatrix(MP.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); MP.sp.center.setFromMatrixPosition(on.mesh.matrixWorld); MP.sp.radius = 5.2; if (!MP.fr.intersectsSphere(MP.sp)) return;
    renderer.getDrawingBufferSize(MP.s).multiplyScalar(0.6).floor(); if (MP.rt.width !== MP.s.x || MP.rt.height !== MP.s.y) MP.rt.setSize(MP.s.x, MP.s.y);
    var Y = MP.sp.center.y, who = [player.object].concat(c.mirrorCast || []), par = who.map(function (o) { return o.parent; }), vis = who.map(function (o) { return o.visible; }), rec = [], skn = [], lm = MP.L.map(function (l) { return l.matrixWorld.elements[13]; });
    var K = on.k || 1.8, NR = on.nrm; if (NR) { var e0 = on.at, pd = 2 * (NR.x * e0.x + NR.z * e0.z); MP.up.matrix.set(1 - 2 * NR.x * NR.x, 0, -2 * NR.x * NR.z, pd * NR.x, 0, 1, 0, 0, -2 * NR.x * NR.z, 0, 1 - 2 * NR.z * NR.z, pd * NR.z, 0, 0, 0, 1); } MP.up.matrixAutoUpdate = !NR;      // nrm＝立著的鏡子（水平法線）：左右翻轉；其他是水平鏡面：上下翻轉。k＝鏡中人的放大倍數、at＋cr＝人在哪裡才映
                                                                 // 鏡中的人放大一點（像微凹的鏡面），以腳底為中心，抬頭才認得出來
    who.forEach(function (o, i) { MP.up.scale.set(K, -K, K); MP.up.position.set((1 - K) * o.position.x, 2 * Y + (K - 1) * o.position.y, (1 - K) * o.position.z); MP.up.updateMatrixWorld(true); o.parent = MP.up; if (!i) o.visible = true; o.updateMatrixWorld(true); o.traverse(function (m) { if (m.receiveShadow) { m.receiveShadow = false; rec.push(m); } if (m.isSkinnedMesh) { m.skeleton.update(); m.skeleton.frame = renderer.info.render.frame + (renderer.info.autoReset ? 1 : 0); skn.push([m, m.frustumCulled]); m.frustumCulled = false; } }); });
    if (!NR) MP.L.forEach(function (l) { var e = l.matrixWorld.elements; e[13] = l.isHemisphereLight ? -e[13] : 2 * Y - e[13]; if (l.target) l.target.matrixWorld.elements[13] = 2 * Y - l.target.matrixWorld.elements[13]; });
    MP.sc.fog = scene.fog; MP.sc.environment = scene.environment; MP.sc.children = MP.L.concat(who);
    var oc = renderer.getClearColor(new THREE.Color()), oa = renderer.getClearAlpha(), sh = renderer.shadowMap.autoUpdate, sn = renderer.shadowMap.needsUpdate; renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = false;
    renderer.setClearColor(0, 0); renderer.setRenderTarget(MP.rt); renderer.clear(); renderer.render(MP.sc, camera); renderer.setRenderTarget(null); renderer.setClearColor(oc, oa); renderer.shadowMap.autoUpdate = sh; renderer.shadowMap.needsUpdate = sn;
    MP.L.forEach(function (l, i) { l.matrixWorld.elements[13] = lm[i]; if (l.target && !NR) l.target.matrixWorld.elements[13] = 2 * Y - l.target.matrixWorld.elements[13]; });
    MP.sc.children = []; rec.forEach(function (m) { m.receiveShadow = true; }); who.forEach(function (o, i) { o.parent = par[i]; o.visible = vis[i]; o.updateMatrixWorld(true); }); skn.forEach(function (q) { q[0].frustumCulled = q[1]; q[0].skeleton.update(); q[0].skeleton.frame = -1; });
    on.tP.value = MP.rt.texture; on.uP.value = 1;
  }
  function resize() { var cv = renderer.domElement, W = cv.clientWidth || innerWidth, H = cv.clientHeight || innerHeight; renderer.setSize(W, H, false); if (typeof POST !== "undefined" && POST) { POST.comp.setPixelRatio(renderer.getPixelRatio()); POST.comp.setSize(W, H); if (POST.paint) POST.paint.uniforms.res.value.set(W * renderer.getPixelRatio(), H * renderer.getPixelRatio()); } camera.aspect = W / H; camera.fov = W < H ? 62 : 50; camera.updateProjectionMatrix(); }
  addEventListener("resize", resize); resize();
  (function () { var lw = -1, lh = -1; function chk() { var cv = renderer.domElement; if (cv.clientWidth !== lw || cv.clientHeight !== lh) { lw = cv.clientWidth; lh = cv.clientHeight; resize(); } } addEventListener("orientationchange", function () { [80, 250, 500, 900, 1500].forEach(function (t) { setTimeout(chk, t); }); }); if (window.visualViewport) visualViewport.addEventListener("resize", chk); setInterval(chk, 400); })();

  /* ===== 入口：靠近建築大門時出現「進入」 ===== */
  var near = null, actBtn = input.actions.buttons.action && input.actions.buttons.action.el;
  function setActBtn() {
    if (!actBtn) return;
    actBtn.querySelector(".mfc-btn-ic").textContent = "2";   // 位置編號（不用圖示） actBtn.querySelector(".mfc-btn-lb").textContent = "進入";
    actBtn.classList.toggle("locked", !near || (!near.id && !near.act)); actBtn.classList.remove("mode-grab");
  }
  var nearSit = false;
  function checkPortal() {
    var best = null, bd = 1e9;
    c.portals.forEach(function (p) { var dd = Math.hypot(C.pos.x - p.x, C.pos.z - p.z); if (dd < (p.r || 3) && dd < bd) { bd = dd; best = p; } });
    if (c.interacts) c.interacts.forEach(function (p) {                       // 室內互動點（坐下、查看）：同一層才算
      if (p.y != null && Math.abs(C.pos.y - p.y) > 2) return;
      var dd = Math.hypot(C.pos.x - p.x, C.pos.z - p.z); if (dd < (p.r || 2) && dd < bd) { bd = dd; best = p; }
    });
    if (SIT) best = SIT.it;
    if (best !== near || nearSit !== !!SIT || (best && best.v !== near.v0)) {      // v：互動點自己改了按鈕文字時加一，提示就會跟著更新
      near = best; if (best) best.v0 = best.v; nearSit = !!SIT; var el = $("wPrompt");
      if (!near) el.hidden = true;
      else {
        el.hidden = false;
        $("wPName").textContent = near.name; $("wPSub").textContent = near.sub || "";
        var go = $("wGo"), key = input.touchUI ? "" : "（E）";
        if (near.act) { go.disabled = false; go.textContent = (SIT ? "🪑 起立" : near.btn || "查看") + key; }
        else { go.disabled = !near.id; go.textContent = near.id ? "🚪 進入" + key : "即將開放"; }
      }
      setActBtn();
    }
  }
  /* ===== 室內互動：坐下（c.requestSit）、點擊物件（c.clickables）、檢視面板（c.viewer） ===== */
  var SIT = null;
  c.requestSit = function (seat) {
    SIT = seat; C.vel.x = C.vel.y = C.vel.z = 0; C.pos.x = seat.x; C.pos.z = seat.z; C.pos.y = seat.y; C.yaw = C.targetYaw = seat.yaw;
    cam.yaw = seat.yaw + Math.PI; cam.manualT = 0; toast("坐上" + seat.it.name + "（移動或按「起立」離開）");
  };
  function standUp() {
    if (!SIT) return; var s0 = SIT, sf = s0.back ? -s0.back : 0.75; SIT = null; if (SITP) SITP.end();   // back：前面是桌子的座位，往後站起來
    C.pos.x = s0.x + Math.sin(s0.yaw) * sf; C.pos.z = s0.z + Math.cos(s0.yaw) * sf; C.pos.y = s0.y; C.vel.x = C.vel.y = C.vel.z = 0;
  }
  var SITP = null;                                                            // 坐姿貼合：character/js/SitPose.js（椅子尺寸在 character/chairs.js）
  function sitPose(dt) {
    var N = window.MFChar; if (!N || !N.SitPose || !player.rig) return; SITP = SITP || new N.SitPose(THREE, player);
    if (!SITP.active) {
      var ia = player.anim && player.anim.actions.idle; SIT.t = (SIT.t || 0) + dt; if (ia && ia.getEffectiveWeight() < 0.98 && SIT.t < 0.4) return;   // 等走路動作停穩，腳掌才會是平的
      if (!SITP.begin(N.Chairs[SIT.chair] || N.Chairs.office_leather, { arms: true })) return;
      var oz = SIT.oz || 0; SITP.place(SIT.x + Math.sin(SIT.yaw) * oz, SIT.y, SIT.z + Math.cos(SIT.yaw) * oz, SIT.yaw, SIT.scale || [1, 1, 1]);
    }
    SITP.update(dt, 1);
  }
  c.clickables = c.clickables || [];
  (function () {                                                              // 點擊（滑鼠或手指點一下，不是拖曳）
    var cv = renderer.domElement, d0 = null, rc = new THREE.Raycaster(), nd = new THREE.Vector2();
    cv.addEventListener("pointerdown", function (e) { d0 = { x: e.clientX, y: e.clientY, t: performance.now() }; }, true);
    cv.addEventListener("pointerup", function (e) {
      if (!d0 || Math.hypot(e.clientX - d0.x, e.clientY - d0.y) > 8 || performance.now() - d0.t > 450 || !c.clickables.length) return;
      var r = cv.getBoundingClientRect(); nd.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
      rc.setFromCamera(nd, camera); rc.far = 30;
      var objs = c.clickables.filter(function (k) { return k.mesh.visible !== false && (!k.near || Math.hypot(C.pos.x - k.near[0], C.pos.z - k.near[1]) < k.near[2]); }).map(function (k) { return k.mesh; });
      var h = objs.length ? rc.intersectObjects(objs, false)[0] : null; if (!h) return;
      for (var i = 0; i < c.clickables.length; i++) if (c.clickables[i].mesh === h.object) { c.clickables[i].onClick(h); break; }
    }, true);
  })();
  c.viewer = function (o) {                                                   // o = { title, n, i, draw(canvas, i) → 標題 }
    var box = $("wView"); if (!box) {
      box = document.createElement("div"); box.id = "wView"; box.className = "wview"; box.setAttribute("data-mfc-pass", "");
      box.innerHTML = '<div class="card"><button class="x" aria-label="關閉">✕</button><b class="t"></b><canvas></canvas><div class="nav"><button class="p">‹ 上一張</button><span class="k"></span><button class="n">下一張 ›</button></div></div>';
      stage.appendChild(box);
      box.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
      box.querySelector(".x").onclick = function () { c.viewer(null); };
      box.addEventListener("click", function (e) { if (e.target === box) c.viewer(null); });
      addEventListener("keydown", function (e) { if (!box.hidden && e.code === "Escape") { e.stopPropagation(); c.viewer(null); } }, true);
    }
    if (!o) { box.hidden = true; input.enabled = true; return; }
    var cvs = box.querySelector("canvas"), show = function (i) {
      o.i = (i + o.n) % o.n; var t = o.draw(cvs, o.i); box.querySelector(".t").textContent = t || o.title || "";
      box.querySelector(".k").textContent = o.n > 1 ? (o.i + 1) + " / " + o.n : "";
    };
    box.querySelector(".nav").style.display = o.n > 1 ? "" : "none";
    box.querySelector(".p").onclick = function () { show(o.i - 1); };
    box.querySelector(".n").onclick = function () { show(o.i + 1); };
    box.hidden = false; input.enabled = false; show(o.i || 0);
  };
  function enter(p) {
    if (!p) return;
    if (p.act) { if (SIT) standUp(); else p.act(); return; }
    if (!p.id) { toast(p.name + "：" + (p.sub || "即將開放")); return; }
    if (EMBED) { try { window.parent.postMessage({ type: "mf-world-enter", scene: p.id }, location.origin === "null" ? "*" : location.origin); } catch (e) { /* ignore */ } toast("前往 " + p.name + "…"); }
    else toast("請從學院主畫面開啟 3D 全景，才能進入「" + p.name + "」");
    player.sm.queued = "CELEBRATE";
  }
  $("wGo").onclick = function () { enter(near); };

  /* ===== HUD ===== */
  var toastT = 0;
  var liftShown = null, liftCur = -1;
  function liftPanel() {                                                      // 多樓層光梯：站上平台時顯示樓層按鈕
    var L = null;
    if (c.lifts) for (var i = 0; i < c.lifts.length; i++) if (c.lifts[i].choosing) { L = c.lifts[i]; break; }
    var box = $("wLift");
    if (L !== liftShown) {
      liftShown = L; liftCur = -1; box.hidden = !L;
      if (L) {
        $("wLiftT").textContent = L.title; var bs = $("wLiftBtns"); bs.innerHTML = "";
        L.names.forEach(function (nm, k) { var b = document.createElement("button"); b.textContent = nm; b.setAttribute("data-mfc-pass", "");
          b.addEventListener("click", function (e) { e.stopPropagation(); L.go(k); }); bs.appendChild(b); });
      }
    }
    if (c.lifts) for (var a = 0; a < c.lifts.length; a++) if (c.lifts[a].arrive) { c.lifts[a].arrive = false; toast(c.lifts[a].title + "：" + c.lifts[a].names[c.lifts[a].floorIndex()]); }
    if (L) { var f = L.floorIndex(); if (f !== liftCur) { liftCur = f; var bl = $("wLiftBtns").children; for (var j = 0; j < bl.length; j++) bl[j].classList.toggle("cur", j === f); } }
  }
  function toast(s) { var t = $("wToast"); t.textContent = s; t.classList.add("on"); toastT = 2.4; }
  $("wTitle").textContent = MAP.title;
  $("wBack").onclick = function () {
    if (EMBED) { try { window.parent.postMessage({ type: "mfc-lab-close" }, location.origin === "null" ? "*" : location.origin); } catch (e) { /* ignore */ } }
    else location.href = "../index.html";
  };
  $("wHelp").onclick = function () { $("wHelpBox").hidden = !$("wHelpBox").hidden; };
  // 右上「選單」（2026-12-27 重排）：玩家 6 格；「設定」一頁調完音樂、音效、時段、鏡頭、按鈕；GM 專用的在另一個分頁
  (function () {
    var mb = $("wMenuBtn"), mn = $("wMenu"), hd = $("wMenuHd"), list = $("wMenuList"), gm = $("wMenuGm"), sub = $("wMenuSub"), cur = null, tab = "list";
    var GM = new URLSearchParams(location.search).get("gm") === "1", SFX = window.MFChar && window.MFChar.SoundSwitch;
    // 背景音樂由主畫面播放（index.html 的 __mfBgm）：開關與音量和主畫面「效果設定」是同一組；單獨開啟 3D 學院時沒有這一項
    var BGM = null; try { if (EMBED && window.parent.__mfBgm) BGM = window.parent.__mfBgm; } catch (e) { BGM = null; }
    function show(on) { mn.hidden = !on; mb.setAttribute("aria-expanded", on ? "true" : "false"); if (on) { tab = "list"; back(); } }
    function head(title) {
      hd.innerHTML = (title ? '<button class="wbtn" data-back aria-label="返回">‹</button><b>' + title + "</b>" : GM ? '<button class="wbtn" data-tab="list" aria-pressed="' + (tab === "list") + '">選單</button><button class="wbtn" data-tab="gm" aria-pressed="' + (tab === "gm") + '">GM</button>' : "<b>選單</b>") + '<i></i><button class="wbtn" data-x aria-label="關閉選單">✕</button>';
    }
    function back() { cur = null; mn.classList.remove("long"); sub.hidden = true; list.hidden = tab !== "list"; gm.hidden = tab !== "gm"; head(""); if (GM && window.MFWorld && MFWorld.Board) gm.querySelector('[data-sub="board"]').hidden = false; }
    function seg(k, items, on) { return '<div class="wseg" role="group">' + items.map(function (it) { return '<button class="wbtn" data-set="' + k + '" data-v="' + it[0] + '" aria-pressed="' + (it[0] === on) + '">' + it[1] + "</button>"; }).join("") + "</div>"; }
    function line(name, h) { return '<div class="wrow"><span>' + name + "</span>" + h + "</div>"; }
    function floor() { var f = 0; (c.lifts || []).forEach(function (L) { if (!L.names || Math.hypot(C.pos.x - L.x, C.pos.z - L.z) > 40 || C.pos.y < L.stops[0] - 3) return; var k = 0; L.stops.forEach(function (y, i) { if (Math.abs(y - C.pos.y) < Math.abs(L.stops[k] - C.pos.y)) k = i; }); var m = /(\d+)F/.exec(L.names[k]); f = m ? +m[1] + (L.fb || 0) : 0; }); return f; }
    var SUB = {
      char: { title: "角色", draw: function () { return '<div class="wgrid">' + AI.map(function (m, i) { return '<button class="wbtn" data-set="char" data-v="' + i + '" aria-pressed="' + (i === charIdx) + '">' + m.label + "</button>"; }).join("") + "</div>"; } },
      set: { title: "設定", draw: function () {
        var vol = function (name, k, g, label) { return line(name, '<button class="wbtn wsw" data-set="' + k + '" aria-pressed="' + g.on + '">' + (g.on ? "開" : "關") + '</button><input type="range" min="0" max="100" step="1" value="' + g.vol + '" data-vol="' + k + '" aria-label="' + label + '" data-mfc-pass' + (g.on ? "" : " disabled") + "><output>" + g.vol + "</output>"); };
        return (BGM ? vol("音樂", "bgm", BGM.get(), "背景音樂音量") : "") + (SFX ? vol("音效", "sfx", SFX.get(), "音效音量") : "") +
          line("時段", seg("time", TIME_ORDER.map(function (k) { return [k, k === "auto" ? "自動" : TIME_LABEL[k].split(" ")[1]]; }), timeMode)) +
          line("鏡頭", seg("cam", PRESETS.map(function (p, i) { return [i, p[2]]; }).concat(VIEW ? [["25", "2.5D"]] : []), VIEW && VIEW.on() ? "25" : preset)) +
          (!d.documentElement.classList.contains("mfc-touch") ? "" : line("操作", '<div class="wseg"><button class="wbtn" data-mfc-settings data-close data-mfc-pass>按鈕大小與位置 ›</button></div>'));
      } },
      board: { title: "看板編輯", draw: function () {   // 玩家所在樓層的看板排前面
        var f = floor(), a = MFWorld.Board.list(); a.sort(function (x, y) { return (y.f === f) - (x.f === f) || x.f - y.f; });
        return '<div class="wgrid">' + a.map(function (b) { return '<button class="wbtn' + (f && b.f === f ? " near" : "") + '" data-set="board" data-v="' + b.id + '"><small>' + (b.f > 200 ? "共創村 " + (b.f - 200) + "F" : b.f > 100 ? "智慧村 " + (b.f - 100) + "F" : b.f ? b.f + "F" : "") + "</small>" + b.name + "</button>"; }).join("") + "</div>";
      } }
    };
    var SET = {
      char: function (i) { i = +i; if (i === charIdx) return; charIdx = i; applyChar(); var q = new URLSearchParams(location.search); q.set("char", AI[charIdx].id); history.replaceState(null, "", "?" + q); },
      time: function (k) { setTime(k); },
      cam: function (i) { if (i !== "25") return presetCam(+i); VIEW.set(true); if (!want25(cam.room)) toast("室內維持原本的視角，到戶外會換成 2.5D"); },
      bgm: function () { BGM.setOn(!BGM.get().on); },
      sfx: function () { SFX.set(!SFX.get().on); if (SFX.get().on) SFX.test(); },
      board: function (id) { show(false); MFWorld.Board.edit(id); }
    };
    function open(k) { cur = k; head(SUB[k].title); sub.innerHTML = SUB[k].draw(); list.hidden = gm.hidden = true; sub.hidden = false; mn.classList.toggle("long", k === "char"); if (k === "char") { var o = sub.querySelector('[aria-pressed="true"]'); if (o) mn.scrollTop = o.offsetTop - mn.clientHeight / 2; } }
    sub.addEventListener("input", function (e) { if (cur !== "set" || e.target.type !== "range") return; (e.target.dataset.vol === "sfx" ? SFX : BGM).setVol(e.target.value); e.target.nextElementSibling.textContent = e.target.value; });
    sub.addEventListener("change", function (e) { if (e.target.dataset.vol === "sfx") SFX.test(); });
    mb.onclick = function () { show(mn.hidden); };
    mn.addEventListener("click", function (e) {
      var b = e.target.closest("button"), x = b && b.dataset; if (!b) return;
      if (x.x != null) show(false);
      else if (x.back != null) back();
      else if (x.tab) { tab = x.tab; back(); }
      else if (x.sub) open(x.sub);
      else if (x.set) { var k = cur; SET[x.set](x.v); if (!mn.hidden) open(k); }                    // 選了之後標亮，選單保持開著
      else if (b.hasAttribute("data-close")) setTimeout(function () { show(false); }, 0);
    });
    d.addEventListener("pointerdown", function (e) { if (!mn.hidden && !e.target.closest(".wmenu-wrap") && !e.target.closest(".wskpop")) show(false); }, true);
  })();
  $("wHelpBox").onclick = function () { $("wHelpBox").hidden = true; };
  $("wDebug").onclick = function () {   // GM：除錯資訊，第一次點才載入
    if (window.__wdebug) return window.__wdebug.toggle();
    var x = d.createElement("script"); x.src = "js/world-debug.js?v=1"; x.onload = function () { window.__wdebug.show(true); }; x.onerror = function () { x.remove(); toast("除錯資訊載入失敗，請再點一次"); }; d.body.appendChild(x);
  };

  /* ===== 小地圖（由可走區域自動畫出；點一下放大） ===== */
  var mapCv = $("wMap"), mapBg = null, mapT = 0, B = (function () {
    var b = [1e9, 1e9, -1e9, -1e9];
    phys.regions.forEach(function (g) { var pts = g.type === "path" ? g.pts : [[g.x - (g.r || g.hw || 0), g.z - (g.r || g.hd || 0)], [g.x + (g.r || g.hw || 0), g.z + (g.r || g.hd || 0)]]; pts.forEach(function (p) { b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); }); });
    return [b[0] - 4, b[1] - 4, b[2] + 4, b[3] + 4];
  })();
  if (!mapCv.__mf) mapCv.onclick = function () { mapCv.classList.toggle("big"); mapBg = null; };   // 空照地圖可能比這裡先準備好，不要蓋掉它的點擊
  function drawMap(now) {
    if (mapCv.__mf || now - mapT < 100) return; mapT = now;                  // __mf：已由 src/ui/worldMap.js 的空照地圖接手
    var r = mapCv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2), W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
    if (!W || !H) return;
    var sc = Math.min(W / (B[2] - B[0]), H / (B[3] - B[1])), ox = (W - (B[2] - B[0]) * sc) / 2, oy = (H - (B[3] - B[1]) * sc) / 2;
    var X = function (x) { return ox + (x - B[0]) * sc; }, Y = function (z) { return oy + (z - B[1]) * sc; };
    if (!mapBg || mapBg.width !== W || mapBg.height !== H) {
      mapBg = d.createElement("canvas"); mapBg.width = W; mapBg.height = H; var g = mapBg.getContext("2d");
      g.fillStyle = "rgba(240,236,224,.95)"; g.strokeStyle = "rgba(240,236,224,.95)"; g.lineCap = "round";
      phys.regions.forEach(function (q) {
        if (q.type === "circle") { g.beginPath(); g.arc(X(q.x), Y(q.z), q.r * sc, 0, 7); g.fill(); }
        else if (q.type === "rect") { g.save(); g.translate(X(q.x), Y(q.z)); g.rotate(-q.rot); g.fillRect(-q.hw * sc, -q.hd * sc, q.hw * 2 * sc, q.hd * 2 * sc); g.restore(); }
        else if (q.pts) { g.lineWidth = q.hw * 2 * sc; g.beginPath(); q.pts.forEach(function (p, i) { g[i ? "lineTo" : "moveTo"](X(p[0]), Y(p[1])); }); g.stroke(); }
      });
      g.fillStyle = "rgba(120,140,160,.75)";
      phys.circles.forEach(function (o) { if (o.r > 1.5) { g.beginPath(); g.arc(X(o.x), Y(o.z), o.r * sc, 0, 7); g.fill(); } });
      phys.boxes.forEach(function (o) { g.save(); g.translate(X(o.x), Y(o.z)); g.rotate(-o.rot); g.fillRect(-o.hw * sc, -o.hd * sc, o.hw * 2 * sc, o.hd * 2 * sc); g.restore(); });
      c.portals.forEach(function (p) { g.fillStyle = p.id ? "#f2b84b" : "#9aa7b4"; g.beginPath(); g.arc(X(p.x), Y(p.z), 3.2 * dpr, 0, 7); g.fill(); });
    }
    if (mapCv.width !== W || mapCv.height !== H) { mapCv.width = W; mapCv.height = H; }
    var x = mapCv.getContext("2d"); x.clearRect(0, 0, W, H); x.drawImage(mapBg, 0, 0);
    ((NS.WindBeacon && NS.WindBeacon.live) || []).forEach(function (b) {      // 順風傳音的信標
      var k = (now / 1400) % 1; x.strokeStyle = "rgba(20,190,150," + (1 - k).toFixed(2) + ")"; x.lineWidth = 2 * dpr; x.beginPath(); x.arc(X(b.x), Y(b.z), (4 + k * 10) * dpr, 0, 7); x.stroke(); x.fillStyle = "#19c79c"; x.strokeStyle = "#fff"; x.lineWidth = 1.5 * dpr; x.beginPath(); x.arc(X(b.x), Y(b.z), 4 * dpr, 0, 7); x.fill(); x.stroke();
    });
    x.save(); x.translate(X(C.pos.x), Y(C.pos.z)); x.rotate(Math.PI - C.yaw); x.fillStyle = "#2f7fe0"; x.strokeStyle = "#fff"; x.lineWidth = 1.5 * dpr;
    var a = 6 * dpr; x.beginPath(); x.moveTo(0, -a); x.lineTo(a * 0.7, a * 0.7); x.lineTo(0, a * 0.3); x.lineTo(-a * 0.7, a * 0.7); x.closePath(); x.fill(); x.stroke(); x.restore();
  }

  /* ===== 主迴圈 ===== */
  var last = performance.now(), readyFlag = false, clockT = 0;
  var onChar = null;
  function ready() { readyFlag = true; mark("char"); if (onChar) onChar(); boot.classList.add("done"); toast("歡迎來到 " + MAP.title.split("・")[0] + "！走到建築大門前可以進入"); }
  toSpawn(); updateCamera(0, true, false, null);
  $("wTime").textContent = TIME_LABEL[timeMode]; applyTod(todCur);
  if ((phone || Q === "low") && c.warmStart) { if (envDirty) updateEnv(); scene.updateMatrixWorld(true); c.warmStart(renderer, scene, camera); }   // 手機：材質在背景編譯（world-warm.js）；要在天色與環境反光設定好之後，編出來的版本才和實際用的相同
  if (AI.length) { player.object.visible = false; applyChar(function () { player.object.visible = true; ready(); }); } else ready();
  function merge() {                                                         // 合批：還在載入畫面時做完；失敗就照原本的方式畫
    try { BT = c.mergeLive ? c.mergeLive(renderer, scene, camera) : null; } catch (e) { BT = null; console.error("合批失敗", e); } mark("merge");
    return BT && c._warm ? c._warm.ready(0, 2500) : 0;
  }
  function first(now) {                                                      // 第一格畫面：之後記下載入時間
    frame(now); mark("play");
    var wait = setInterval(function () {
      if (!readyFlag) return; clearInterval(wait); LT.total = Math.max(LT.play, LT.char || 0); var D = null; try { D = EMBED && window.parent.MFDiag; } catch (e) { D = null; }
      var R = performance.getEntriesByType ? performance.getEntriesByType("resource") : [], net = R.filter(function (r) { return r.transferSize > 2000; }).length, kb = Math.round(R.reduce(function (a, r) { return a + (r.transferSize || 0); }, 0) / 1024);
      LT.files_n = R.length; LT.net_n = net; LT.kb = kb; LT.q = Q; if (c.farStat) { var F = c.farStat(); if (F) { LT.save = F.stagedMs; LT.wait = F.waitMs; } }
      if (c._warm) LT.sh_enter = c._warm.enter; window.__mfLoad = LT; if (D && D.log) D.log("load", "3D 學院載入 " + (LT.total / 1000).toFixed(1) + " 秒", LT);
      if (c._warm && D && D.log) { var tw = 0, iw = setInterval(function () { if (c._warm.busy() && ++tw < 60) return; clearInterval(iw); D.log("load", "3D 學院材質編譯 " + (c._warm.ms / 1000).toFixed(1) + " 秒", { n: c._warm.n, ms: c._warm.ms, late: c._warm.late, left: c._warm.left() }); }, 2000); }
    }, 500);
  }
  function frame(now) {
    requestAnimationFrame(frame);
    var cap = window.__world.fpsCap; if (cap && now - last < 1000 / cap - 2) return;   // 除錯資訊：30／60 FPS 測試
    var rawDt = Math.max(0, Math.min((now - last) / 1000, 0.25)), dt = Math.min(rawDt, 0.05); last = now; clockT += dt;   // 第一格的時間戳可能早於 last（載入很久時差好幾秒），不能是負的
    if (WSK && WSK.timeScale) dt = WSK.timeScale(dt);                         // 技能命中瞬間的頓幀
    var s = input.sample(dt);
    // 「進入」鍵（E／Enter／右手 🚪）不交給抓取系統
    for (var i = s.actions.length - 1; i >= 0; i--) if (s.actions[i].type === "action") { s.actions.splice(i, 1); if (near) enter(near); }
    if (!readyFlag) { s.moveX = s.moveY = s.mag = 0; s.actions.length = 0; }
    if (SIT) {                                                                // 坐著：推搖桿或跳躍就起立
      var jumpReq = s.actions.some(function (q) { return q.type === "jump"; });
      if (s.mag > 0.35 || jumpReq) standUp(); else { s.moveX = s.moveY = s.mag = 0; s.actions.length = 0; C.pos.x = SIT.x; C.pos.z = SIT.z; C.pos.y = SIT.y; C.vel.x = C.vel.y = C.vel.z = 0; C.yaw = C.targetYaw = SIT.yaw; }
    }
    phys.prev.x = C.pos.x; phys.prev.z = C.pos.z;
    player.update(dt, cam.yaw, s);
    if (SIT) { C.pos.x = SIT.x; C.pos.z = SIT.z; C.pos.y = SIT.y; C.yaw = SIT.yaw; player.object.position.set(SIT.x, SIT.y, SIT.z); player.object.rotation.y = SIT.yaw; sitPose(dt); }
    if (c.lifts) for (var li = 0; li < c.lifts.length; li++) c.lifts[li].update(dt * (NS.SlowZones ? NS.SlowZones.at(c.lifts[li].x, c.lifts[li].y, c.lifts[li].z) : 1), C.pos);   // 光梯（升降平台）
    liftPanel();
    var wp = c.warps ? c.updateWarps(dt, C.pos) : null, warped = !!wp;            // 光門：走進去就傳送到另一邊（世界樹頂層：電梯廳 ↔ 外側觀景台）
    if (wp) { C.vel.x = C.vel.y = C.vel.z = 0; C.yaw = C.targetYaw = wp.yaw; cam.yaw = wp.yaw + Math.PI; phys.prev.x = C.pos.x; phys.prev.z = C.pos.z; if (wp.msg) toast(wp.msg); }
    if (c.updateZones) c.updateZones(C.pos); if (c._growList) c.growLater(C.pos); if (c.updateFar) { c.updateFar(C.pos); c.updateFarTex(C.pos); }   // 沒有靠近的室內不佔記憶體：走進去才建、離開就釋放（world-zones.js）
    if (TRIAL) TRIAL.update(dt); windStones(dt);
    if (TOTEMS) TOTEMS.update(dt, C.pos);
    if (c.stoneTick) c.stoneTick(dt, C.pos, camera, { low: 0.7, mid: 0.9, high: 1.1, ultra: 1.3 }[Q] || 0.9);
    if (WSK && WSK.update) WSK.update(dt, camera, renderer);                   // 能量球技能（蓄力、飛行、冷卻）與特效
    if (COMBAT) COMBAT.update(dt);                                            // 怪獸戰鬥
    if (CLIMB) CLIMB.update(dt);                                              // 攀爬提示（按跳躍攀附）
    if (C.pos.y < -20 * WS) { toSpawn(); toast("回到觀景台"); }                  // 保險：不應該發生，但萬一掉下去就回起點
    setActBtn();
    checkPortal();
    if (todK < 1) { todK = Math.min(1, todK + dt / 1.6); var e = todK * todK * (3 - 2 * todK); todCur = mixT(todFrom, todTo, e); applyTod(todCur); if (todK >= 1) { todCur = todTo; envDirty = true; } }
    else if (performance.now() - celT > 10000) { celT = performance.now(); celUpdate(); applyTod(todCur); if (celEnv.distanceTo(todCur.skySun) > 0.14) envDirty = true; }   // 每 10 秒移動一次（約 0.04 度，看不出跳動）；移動約 8 度才重算環境反射
    if (envDirty) updateEnv();
    c.update(clockT, dt, camera.position);
    if (POST) {                                                               // 室內（世界樹裡）：泛光加強、門檻放低，燈帶與金飾才有光暈
      var ins = !!c._inside, kb = 1 - Math.exp(-3 * dt), b = POST.bloom;
      b.strength += ((ins ? Math.max(todCur.bloom, 0.85) : todCur.bloom) - b.strength) * kb;
      b.threshold += ((ins ? 0.9 : todCur.thr) - b.threshold) * kb;
      b.radius += ((ins ? 0.7 : FULL ? 0.55 : 0.45) - b.radius) * kb;
    }
    if (c._inside && c.indoorEnvs && pmrem) c.indoorEnvs.forEach(function (e) {   // 第一次走進室內：從室內中央拍環境貼圖，給地板、桌面、金屬反射
      if (e.done || (c.zoneLoading && c.zoneLoading(e))) return; e.done = true;   // 這一區的貼圖還沒載完：等一下再拍，不然反射是黑的
      var rt = new THREE.WebGLCubeRenderTarget(e.low ? 128 : 256, { format: THREE.RGBFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, encoding: THREE.sRGBEncoding });
      var cc = new THREE.CubeCamera(0.3, 400, rt), pv = player.object.visible; cc.position.copy(e.pos); player.object.visible = false;
      scene.add(cc); cc.update(renderer, scene); scene.remove(cc); player.object.visible = pv;
      e.rt = pmrem.fromCubemap(rt.texture); var env = e.rt.texture; rt.dispose();
      e.mats.forEach(function (m) { m.envMap = env; m.envMapIntensity = m.envMapIntensity == null ? 1 : Math.max(m.envMapIntensity, 0.9); m.needsUpdate = true; });
    });
    if (c.mirrors && c.mirrors.length) shootMirror();
    if (c.grassAround) c.grassAround(C.pos.x, C.pos.z);                       // 大地圖：小草跟著玩家周圍重排
    FX.update(clockT, dt, { fx: FXSET, dusk: todCur.dusk, night: todCur.night, sunDir: SUN });
    effects(clockT);
    if (intro) { if (intro.update(rawDt)) endIntro(); } else updateCamera(dt, warped, s.mag > 0.05, s);
    drawMap(now);
    if (now - streamT > 250) { streamT = now; if (stream) stream.update(C.pos.x, C.pos.z); if (stats.instChunk) stats.instChunk.update(C.pos.x, C.pos.z); }
    if (toastT > 0 && (toastT -= dt) <= 0) $("wToast").classList.remove("on");
    if (SHE > 1 && renderer.shadowMap.enabled) { if (shN++ % SHE === 0) renderer.shadowMap.needsUpdate = true; }   // 隔幀更新陰影圖
    if (WSK && WSK.setLinear) WSK.setLinear(!!POST);
    if (WSK && WSK.preRender) WSK.preRender(camera);                          // 範圍魔法的鏡頭震動
    if (c.mirrors && c.mirrors.length) castMirror();
    if (BT) BT.tick(camera);      // 合批（world-batch.js）：減少繪製次數；載入畫面期間就合好
    cutOn(); if (POST) POST.comp.render(dt); else renderer.render(scene, camera); if (COMBAT) COMBAT.render(); if (CUT) CUT.z = 0;
    FX.renderOverlay(); if (c.holo) c.holo(renderer, camera, !!POST, player.object);      // 投影布幕上的網頁播放器：把布幕挖空，露出墊在畫布後面的播放器（world-mind-live.js）
  }
  /* ===== 6 種效果的強度（跟主畫面同一組開關）與時段 ===== */
  var _sv = new THREE.Vector3();
  function effects(t) {
    var F = FX.fxNow, T = todCur, day = 1 - T.night;
    c.glowSprites.forEach(function (q, i) { var b = q.s.material.userData.base; if (b == null) return; q.s.material.opacity = Math.min(1, b * (0.55 + c.glow * 0.45) * (0.3 + 0.7 * F.halo) * (1 + 0.18 * F.halo * Math.sin(t * 2.2 + i))); });
    if (c.sparkMat) c.sparkMat.opacity = Math.min(1, 0.55 + c.glow * 0.2) * F.spark * (1 + 0.3 * T.night);
    if (c.lampMat) c.lampMat.size = (1.6 + c.glow * 0.7) * (0.6 + 0.4 * F.halo);
    if (!POST) return;
    POST.bloom.strength = T.bloom * (0.35 + 0.65 * F.rays);
    var g = POST.grade.uniforms; g.sat.value = 1 + (T.sat - 1) * 0.6 * F.grade; g.vig.value = 0.3 * F.grade; g.grain.value = 0.012 * F.grade; g.time.value = t;
    if (!POST.god) { g.grain.value = 0; return; }                      // 中畫質：只有泛光與調色
    _sv.copy(camera.position).addScaledVector(SUN, 500).project(camera);
    var on = _sv.z < 1 && Math.abs(_sv.x) < 1.3 && Math.abs(_sv.y) < 1.3 ? 1 : 0;
    POST.god.uniforms.sun.value.set(_sv.x * 0.5 + 0.5, _sv.y * 0.5 + 0.5); POST.god.uniforms.k.value = on * F.rays * day * (1 + 0.3 * T.dusk);
    POST.god.uniforms.col.value.copy(T.sun);
    var bu = POST.bokeh.uniforms; bu.focus.value = intro ? 40 * WS : camera.position.distanceTo(cam.target); bu.aperture.value = 0.00002 * F.grade;
  }

  /* ===== 進場空拍運鏡（每次開啟播放一次；點一下或按任意鍵略過） ===== */
  var intro = null;
  function endIntro() {
    if (!intro) return; intro = null; d.documentElement.classList.remove("intro");
    var sk = $("wSkip"); if (sk) sk.hidden = true;
    updateCamera(0, true, false, null); input.enabled = true;
  }
  // 進場空拍（環繞特效）：預設關閉，直接從出生點開始；網址加 ?intro=1 才播放
  if (QS.get("intro") === "1" && MAP.intro) {
    intro = new MW.Intro(THREE, camera, MAP.intro.path, MAP.intro.dur || 11);
    d.documentElement.classList.add("intro"); input.enabled = false;
    var sk = $("wSkip"); if (sk) { sk.hidden = false; sk.onclick = function (e) { e.stopPropagation(); endIntro(); }; }
    addEventListener("keydown", function k() { if (intro && intro.t > 0.4) endIntro(); removeEventListener("keydown", k); });
    stage.addEventListener("pointerdown", function p() { if (intro && intro.t > 0.4) endIntro(); }, { once: false });
  }
  /* ===== 串流載入（P1）：地圖模組依距離載入／卸載；沒有登錄模組時什麼都不做。?stream=0 關閉 ===== */
  var stream = null, streamT = 0;
  if (MW.createStreamer && !/[?&]stream=0(&|$)/.test(location.search)) {
    stream = MW.createStreamer(THREE, scene, c, { onLoad: function () { applyTod(todCur); } });
    Object.keys(MW.modules || {}).forEach(function (id) { stream.register(MW.modules[id]); });
  }
  var texFree = (phone || Q === "low") && MW.freeTextures ? MW.freeTextures(renderer, c, function () { return player; }) : null;   // 手機：貼圖上傳顯示卡後放開原稿（world-texfree.js，B-64）
  if (c._far) { scene.updateMatrixWorld(true); c.updateFar(C.pos, true); c.farTextures(renderer); if (c._far.tex) c._far.tex.tick(C.pos, true); }   // 手機：遠處只留低面數模型與小貼圖（world-far.js）
  if (c.farReady) Promise.all([c._warm ? c._warm.ready(600, 3000) : 0, c.farReady(c._warm ? 800 : 4000), new Promise(function (ok) { if (readyFlag) ok(); else { onChar = ok; setTimeout(ok, 6000); } })]).then(merge).then(function () { requestAnimationFrame(first); }); else { merge(); requestAnimationFrame(first); }   // 手機：先把遠處的模型與原圖存好、放掉，才開始畫（建圖暫存和顯示記憶體的高峰錯開）

  // 給自動化測試使用
  window.__world = { mirror: [function () { shootMirror(); }, function () { castMirror(); }], texFree: texFree, stones: function () { return STONES; }, totems: TOTEMS, trial: TRIAL, combat: COMBAT, get batch() { return BT; }, get mons() { return COMBAT && COMBAT.sys; }, stream: stream, post: function () { return POST; }, sit: function () { return SIT; }, standUp: standUp, THREE: THREE, scene: scene, camera: camera, renderer: renderer, player: player, input: input, phys: phys, ctx: c, cam: cam, stats: stats, quality: Q,
    get ready() { return readyFlag; }, get near() { return near; }, get post() { return !!POST; }, get postPasses() { return POST; }, get time() { return todName; }, get intro() { return !!intro; }, fx: FX, fxSet: function () { return FXSET; }, art: art,
    get shadowEvery() { return SHE; }, set shadowEvery(n) { setSHE(n); },
    toSpawn: toSpawn, warp: warp, enter: enter, setTime: setTime, skipIntro: function () { endIntro(); } };
  }
})();
