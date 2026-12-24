'use strict';
/* 情緒氣象站・關卡（2.5D）：背包客在心晴氣象島上走動，觀測天氣雲、用望遠鏡選天氣，
   再點亮身體光點、注入能量水晶、寫下氣象報告。星星依「覺察完整度」給，不看情緒好壞。 */
(function () {
  const NS = window.MFChar, THREE = window.THREE, D = window.WXD, REC = window.WXRec, d = document, $ = id => d.getElementById(id);
  const boot = $('aBoot');
  addEventListener('error', e => { if (boot && !boot.classList.contains('done')) boot.textContent = '載入失敗：' + (e.message || '') + (e.filename ? '（' + String(e.filename).split('/').pop() + ':' + e.lineno + '）' : ''); });
  if (!THREE || !NS) { boot.textContent = '3D 引擎載入失敗，請重新整理。'; return; }
  const QS = new URLSearchParams(location.search);
  const EMBED = QS.get('embed') === '1' && window.parent !== window;
  REC.syncBest(QS.get('p'));
  if (EMBED) { const back = d.querySelector('.ahud a[href="index.html"]'); if (back) back.href = 'index.html?embed=1'; }
  const LEVEL = D.LEVELS[Math.max(1, Math.min(27, parseInt(QS.get('lvl'), 10) || 1)) - 1];
  if (!LEVEL.ready) { boot.textContent = '這一關正在準備中。'; return; }
  { const ch = D.CHAPTERS.find(c => c.id === LEVEL.chapter); const isle2 = { A: '晨光小鎮', B: '森林溫泉島', C: '天空之城' }[LEVEL.chapter]; document.title = '情緒氣象站・' + isle2 + '｜SWT MindFlow'; boot.textContent = isle2 + '載入中…'; }
  const SP = D.SPIRITS[LEVEL.spirit], BASE = window.ADV_BASE || '../character/';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let MODE = D.MODES.find(m => m.id === REC.mode()) || D.MODES[1];

  /* ===== 輸入與場景（同迷宮尋寶的 2.5D 設定） ===== */
  const stage = $('stage'); NS.lockBrowserGestures(stage);
  const input = new NS.InputManager({ root: stage, uiParent: stage }), device = input.device, phone = device.kind === 'phone';
  const renderer = new THREE.WebGLRenderer({ canvas: $('cv'), antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 2));
  if (window.MFGLGuard) MFGLGuard.watch(renderer);
  renderer.outputEncoding = THREE.sRGBEncoding; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(); scene.fog = new THREE.Fog(0xffffff, 14, 34);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x6f8f5a, 1); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1.2); sun.castShadow = true; sun.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048);
  { const c = sun.shadow.camera; c.left = c.bottom = -8; c.right = c.top = 8; c.near = 0.5; c.far = 30; sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.03; }
  sun.position.set(4, 10, 6); scene.add(sun, sun.target);
  const isle = WXIsland.build(THREE, scene, { phone, clouds: LEVEL.clouds || {}, theme: LEVEL.chapter, keep: (LEVEL.spots || []).map(sp => [sp.x, sp.z]).concat(Object.values(LEVEL.clouds || {})), emo: D.emo, sun, hemi, onFlash: () => chime([110, 82], 0.05) });
  isle.setWeather(LEVEL.start || D.START_SKY, true);
  /* 記憶石（第 09 關）：顯示前面各關最近一次紀錄的天氣 */
  const lastRec = n => { const a = REC.all().filter(r => r.level_id === n); return a[a.length - 1] || null; };
  (LEVEL.spots || []).forEach(sp => { if (sp.kind === 'stone') { const r = lastRec(sp.level), e = r && D.emo(r.primary_emotion); sp.icon = e ? e.icon : '❔'; sp.rec = r; } });
  const SPOTS = WXSpots.build(THREE, scene, { spots: LEVEL.spots || [] });

  /* ===== 玩家（背包客） ===== */
  const inter = new NS.InteractionManager();
  const player = NS.createPlayer({ THREE, scene, input, interaction: inter, character: 'boy', controller: { bounds: 1e6 } });
  player.controller.collider = (P, v, r) => {
    isle.obstacles.forEach(q => { const dx = P.x - q.x, dz = P.z - q.z, dd = Math.hypot(dx, dz), m = q.r + r; if (dd < m && dd > 1e-6) { P.x = q.x + dx / dd * m; P.z = q.z + dz / dd * m; } });
    const dd = Math.hypot(P.x, P.z), lim = isle.R - 0.5; if (dd > lim) { P.x *= lim / dd; P.z *= lim / dd; }
  };
  const C = player.controller; C.pos.x = isle.spawn.x; C.pos.y = 0; C.pos.z = isle.spawn.z; C.yaw = C.targetYaw = Math.PI;
  const AI = (window.MFCHAR_MODELS || []).map(m => Object.assign({}, m, { url: BASE + m.url }));
  let savedChar = null; try { savedChar = localStorage.getItem('swt-wx-char'); } catch (e) { /* 無法使用儲存空間 */ }
  let charIdx = Math.max(0, AI.findIndex(m => m.id === (QS.get('char') || savedChar)));
  const glb = {};
  function applyChar(done) {
    const m = AI[charIdx]; $('aChar').textContent = m ? m.label : '🧑 背包客';
    if (!m) return done && done();
    if (glb[m.id]) { player.setCharacter({ rig: glb[m.id] }); return done && done(); }
    NS.GLBCharacterLoader.load(THREE, m.url, Object.assign({ height: 1 }, m, { name: m.label })).then(rig => { rig.keep = true; glb[m.id] = rig; if (NS.Hair) NS.Hair.apply(THREE, rig, m.url, BASE + 'models/hair/'); if (AI[charIdx] === m) player.setCharacter({ rig }); done && done(); },
      () => { toast('角色模型載入失敗，先用備用角色'); done && done(); });
  }
  $('aChar').onclick = () => { if (!AI.length) return; charIdx = (charIdx + 1) % AI.length; try { localStorage.setItem('swt-wx-char', AI[charIdx].id); } catch (e) { /* ignore */ } applyChar(); };

  /* ===== 地之精靈：跟在背包客身邊的看板精靈，依成長值換五種型態 ===== */
  const spState = REC.spirit(LEVEL.spirit);
  const formOf = pts => SP.need.reduce((a, n, i) => pts >= n ? i : a, 0);
  let form = formOf(spState.pts), preview = -1;
  const texL = new THREE.TextureLoader(), spTex = [];
  const spMat = new THREE.SpriteMaterial({ transparent: true, depthWrite: false, toneMapped: false });
  const spirit = new THREE.Sprite(spMat); spirit.center.set(0.5, 0.02); scene.add(spirit);   // 以腳底為支點，任何視角都貼地
  const spPos = new THREE.Vector3(isle.spawn.x - 0.9, 0, isle.spawn.z + 0.4), spPrev = spPos.clone(); let spWalk = 0, spPhase = 0;
  const spShadow = new THREE.Mesh(new THREE.CircleGeometry(0.32, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false }));
  spShadow.rotation.x = -Math.PI / 2; scene.add(spShadow);
  function setForm(f) {
    const load = i => spTex[i] || (spTex[i] = texL.load(SP.img + (i + 1) + SP.ext, t => { t.encoding = THREE.sRGBEncoding; fit(); }));
    spMat.map = load(f); spMat.needsUpdate = true; fit();
    function fit() { const t = spMat.map, im = t && t.image; if (!im || !im.width) return; const h = SP.h[f]; /* Lv.1 約 0.36（原本的一半）→ Lv.5 為 1.0 */ spirit.scale.set(h * im.width / im.height, h, 1); spirit.userData.h = h; }
  }
  setForm(form);
  /* 對話泡泡（跟著精靈在畫面上的位置） */
  const bub = $('wxBubble'); let bubT = 0;
  function say(t, sec) { bub.innerHTML = '<b>' + SP.nick + '</b>' + esc(t); bub.classList.add('on'); bubT = sec || 4.5; }

  /* ===== 鏡頭：2.5D 斜俯視跟隨 ===== */
  /* 鏡頭：繞著背包客的球面座標。水平拖曳＝左右轉、垂直拖曳＝俯視↔平視↔仰角、滾輪／雙指／＋－＝拉近拉遠 */
  const FLY = { intro: true, on: false };   // 開場空拍：intro＝還沒按開始；on＝正在飛近
  const CAM0 = { yaw: 0, pitch: 0.77, dist: 9.2 }, PMIN = -0.26, PMAX = 1.4, DMIN = 2.4, DMAX = 15;
  const cam = Object.assign({ pos: new THREE.Vector3(), look: new THREE.Vector3(), p: 1.25, d: 17 }, CAM0, { pitch: 0.42, dist: 17, yaw: -0.5, p: 0.42 });   // 開場：從高空俯瞰整座島，按「開始」後飛近
  const clampCam = () => { cam.pitch = Math.max(PMIN, Math.min(PMAX, cam.pitch)); cam.dist = Math.max(DMIN, Math.min(DMAX, cam.dist)); };
  function updateCamera(dt, snap) {
    const portrait = innerHeight > innerWidth, k = snap ? 1 : 1 - Math.exp(-6 * dt);
    const kk = FLY.intro ? 1 - Math.exp(-0.25 * dt) : snap ? 1 : 1 - Math.exp((FLY.on ? -1.4 : -6) * dt); if (FLY.on && Math.abs(cam.d - cam.dist) < 0.3) FLY.on = false;
    cam.p += (cam.pitch - cam.p) * kk; cam.d += (cam.dist * (portrait ? 1.25 : 1) - cam.d) * kk;
    const ly = 0.75 + Math.max(0, 0.25 - cam.p) * 2.2;            // 低角度時視線往上抬，可以仰望天空
    if (FLY.on && cam.yawGoal != null) { let dy = (cam.yawGoal - cam.yaw) % 6.2832; if (dy > Math.PI) dy -= 6.2832; if (dy < -Math.PI) dy += 6.2832; cam.yaw += dy * kk; if (Math.abs(dy) < 0.01) cam.yawGoal = null; }
    if (FLY.intro) { cam.yaw += dt * 0.07; cam.look.set(0, -0.6, 0); }   // 開場：繞著整座島慢慢轉，看得到島底的岩石與瀑布
    else { cam.look.x += (C.pos.x - cam.look.x) * k; cam.look.y += (ly - cam.look.y) * k; cam.look.z += (C.pos.z - cam.look.z) * k; }
    const cp = Math.cos(cam.p);
    cam.pos.set(cam.look.x + Math.sin(cam.yaw) * cp * cam.d, Math.max(0.3, 0.75 + Math.sin(cam.p) * cam.d), cam.look.z + Math.cos(cam.yaw) * cp * cam.d);
    camera.position.copy(cam.pos); camera.lookAt(cam.look);
    sun.position.set(C.pos.x + 4, 10, C.pos.z + 6); sun.target.position.set(C.pos.x, 0, C.pos.z);
  }
  /* 自己追蹤鏡頭區的手指：上下拖曳改仰角、雙指捏合縮放（左右轉動沿用共用輸入系統） */
  {
    const pts = new Map(); let pinch0 = 0, dist0 = 0;
    const camZone = e => e.target === renderer.domElement && (e.pointerType !== 'touch' || !input.touchUI || e.clientX >= innerWidth * 0.5);
    stage.addEventListener('pointerdown', e => { if (!camZone(e)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2) { const [p1, p2] = [...pts.values()]; pinch0 = Math.hypot(p1.x - p2.x, p1.y - p2.y); dist0 = cam.dist; } });
    stage.addEventListener('pointermove', e => {
      const q = pts.get(e.pointerId); if (!q) return;
      if (pts.size >= 2) { q.x = e.clientX; q.y = e.clientY; const [p1, p2] = [...pts.values()], dd = Math.hypot(p1.x - p2.x, p1.y - p2.y); if (pinch0 > 20) { cam.dist = dist0 * pinch0 / Math.max(20, dd); clampCam(); } return; }
      cam.pitch += (e.clientY - q.y) * 0.006; clampCam(); q.x = e.clientX; q.y = e.clientY;
    });
    const end = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch0 = 0; };
    stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);
    renderer.domElement.addEventListener('wheel', e => { e.preventDefault(); cam.dist *= Math.exp(e.deltaY * 0.0012); clampCam(); }, { passive: false });
    addEventListener('keydown', e => {
      if (/INPUT|TEXTAREA/.test(e.target.tagName)) return;
      if (e.key === '+' || e.key === '=') { cam.dist /= 1.2; clampCam(); } else if (e.key === '-' || e.key === '_') { cam.dist *= 1.2; clampCam(); }
      else if (e.key === 'PageUp' || e.key === 'q' || e.key === 'Q') { cam.pitch += 0.12; clampCam(); } else if (e.key === 'PageDown' || e.key === 'z' || e.key === 'Z') { cam.pitch -= 0.12; clampCam(); }
    });
    const zb = d.getElementById('wxCam');
    zb.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.c;
      if (k === 'in') cam.dist /= 1.3; else if (k === 'out') cam.dist *= 1.3; else if (k === 'up') cam.pitch += 0.2; else if (k === 'down') cam.pitch -= 0.2; else Object.assign(cam, CAM0); clampCam(); });
  }
  function resize() { const cv = renderer.domElement, W = cv.clientWidth || innerWidth, H = cv.clientHeight || innerHeight; renderer.setSize(W, H, false); camera.aspect = W / H; camera.fov = W < H ? 55 : 42; camera.updateProjectionMatrix(); }
  addEventListener('resize', resize); resize(); updateCamera(0, true);
  (function () { let lw = -1, lh = -1; const chk = () => { const w = renderer.domElement.clientWidth, h = renderer.domElement.clientHeight; if (w !== lw || h !== lh) { lw = w; lh = h; resize(); } }; addEventListener('orientationchange', () => [80, 250, 500, 900].forEach(t => setTimeout(chk, t))); setInterval(chk, 300); })();

  /* ===== 遊戲狀態 ===== */
  const S = { phase: 'intro', seen: new Set(), done: new Set(), votes: {}, extra: { relax: 0, tip: 0, stack: [], battery: 50, temps: {}, breaths: 0, beatHits: 0 }, bottle: [], mix: null, primary: '', secondary: [], body: [], energy: 50, intensity: 50, need: '', care: '', note: '', note2: '', paid: !EMBED, near: null };
  const toastEl = $('aToast'); let toastT = 0;
  function toast(t) { toastEl.textContent = t; toastEl.classList.add('on'); toastT = 2.8; }
  /* ===== 各關任務：進度、★★ 條件、提示文字 ===== */
  const TASK = LEVEL.task, NEED = LEVEL.need, TW = { A: '氣象塔', B: '觀星台', C: '訊息塔' }[LEVEL.chapter] || '氣象塔';
  function progress() { return TASK === 'game' ? (S.extra.gameOK ? 1 : 0) : TASK === 'clouds' ? S.seen.size : TASK === 'jar' ? S.bottle.length : TASK === 'stack' ? S.extra.relax : S.done.size; }
  function star2OK() {
    if (TASK === 'game') return !!S.extra.gameOK;
    if (TASK === 'clouds') return S.seen.size >= 6;
    if (TASK === 'stack') return !!S.extra.tip && S.extra.relax >= 2;
    if (TASK === 'jar') return !!S.mix && S.mix.filter(m => m.v > 0).length >= 2;
    return S.done.size >= NEED;
  }
  const KIND = (LEVEL.spots && LEVEL.spots[0] && LEVEL.spots[0].kind) || '';
  function quest() {
    const n = progress(), q = $('wxQuest'), ok = star2OK();
    const bat = LEVEL.battery ? '　🔋 ' + S.extra.battery : '';
    $('wxSeen').textContent = (TASK === 'game' ? '🎯 ' + n + '/1' : TASK === 'stack' ? '🗂️ 放鬆 ' + n + '/2' : TASK === 'jar' ? '🫙 氣象瓶 ' + n + '/3' : '🎯 ' + n + '/' + NEED) + bat;
    if (S.phase !== 'explore') { q.innerHTML = ''; return; }
    const tail = '<small>完成後到' + TW + '選今天的天氣</small>';
    if (ok && TASK !== 'jar') { q.innerHTML = '完成了！到<b>' + TW + '</b>，選出今天的天氣'; return; }
    q.innerHTML = {
      clouds: '走到（或點一下）雲朵下方的光圈，按 <b>🔭 觀測</b>（' + n + '/6）<small>或直接到' + TW + '選天氣</small>',
      item: '走到發光的物品旁調查（' + n + '/' + NEED + '）' + tail,
      bubble: '走到訊息泡泡旁，看看心裡的第一個反應（' + n + '/' + NEED + '）' + tail,
      drift: '追上慢慢飄的念頭雲（' + n + '/' + NEED + '）' + tail,
      post: '走過時段標柱，替那個時段標上天氣（' + n + '/' + NEED + '）' + tail,
      hidden: '找出藏起來的小確幸（' + n + '/' + NEED + '）<small>靠近時光點才會亮起來</small>',
      stone: '收集記憶石（' + n + '/' + NEED + '）' + tail,
      desk: S.extra.tip ? '在辦公桌做放鬆，讓天空鬆一點（' + n + '/2）' : '到 <b>辦公桌</b> 疊上工作，找出「開始覺得太多」的那一刻',
      jar: '走到雲朵下按 <b>🔭 裝瓶</b>（' + n + '/3），再到' + TW + '調配混合天氣',
      puff: '找到低低的烏雲，跟著做伸展把它拂走（' + n + '/' + NEED + '）' + tail,
      station: '走到' + (LEVEL.chapter === 'C' ? '城市中央的' : '溫泉池前的') + ' <b>' + (LEVEL.stationName || '練習石') + '</b>，開始練習' + tail
    }[TASK === 'clouds' ? 'clouds' : TASK === 'jar' ? 'jar' : KIND] || '';
    if (LEVEL.quest) q.innerHTML = LEVEL.quest + '（' + n + '/' + NEED + '）' + tail;
    if (LEVEL.battery) q.innerHTML += '<small>目前電量 🔋 ' + S.extra.battery + '</small>';
  }
  let AC; function chime(fs, vol) {
    try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); const t = AC.currentTime;
      fs.forEach((f, i) => { const o = AC.createOscillator(), g = AC.createGain(), s = t + i * 0.16; o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(vol || 0.09, s + 0.03); g.gain.exponentialRampToValueAtTime(0.001, s + 1.4); o.connect(g); g.connect(AC.destination); o.start(s); o.stop(s + 1.5); });
    } catch (e) { /* 沒有音效也能玩 */ }
  }
  function controls(on) { input.enabled = on; input.joystick.setVisible(on && input.touchUI); input.actions.setVisible(on && input.touchUI); }

  /* ===== 面板（覆蓋在場景上；data-mfc-pass 讓觸控交給面板） ===== */
  const panel = $('wxPanel');
  function openPanel(html, cls) { panel.className = 'wxp ' + (cls || ''); panel.innerHTML = '<div class="wxp-in">' + html + '</div>'; panel.hidden = false; controls(false); panel.scrollTop = 0; }
  function closePanel() { panel.hidden = true; panel.innerHTML = ''; if (S.phase === 'explore') controls(true); }
  const stars3 = n => '<div class="astars">' + [1, 2, 3].map(k => '<i class="' + (k <= n ? 'on' : '') + '">★</i>').join('') + '</div>';

  /* --- 開始：故事、星星規則、模式 --- */
  function intro() {
    const best = REC.best(LEVEL.id);
    const CH = D.CHAPTERS.find(c => c.id === LEVEL.chapter), arrive = CH && CH.id !== 'A' && LEVEL.id === CH.from;
    openPanel((arrive ? '<p class="wx-arrive">🛶 雲朵船抵達了<b>' + esc(CH.area) + '</b></p>' : '') + '<p class="wx-kicker">養生村・情緒氣象站　篇章 ' + LEVEL.chapter + '・' + esc(CH ? CH.area : '') + '　第 ' + String(LEVEL.id).padStart(2, '0') + ' 關</p><h2>' + esc(LEVEL.title) + '</h2>' +
      (best >= 0 ? stars3(best) + '<p class="small">目前最佳：' + best + ' 顆星</p>' : '') +
      '<p class="wx-story">' + esc(LEVEL.story) + '</p><p class="wx-goal">🎯 ' + esc(LEVEL.goal) + '</p>' +
      '<ul class="arule"><li><b>★</b> 完成氣象報告（任何天氣都算）</li><li><b>★★</b> ' + esc(LEVEL.star2) + '</li><li><b>★★★</b> 寫下一句覺察，標出身體感受，並選一個需要或行動</li></ul>' +
      '<p class="small">情緒沒有好壞，星星只看你觀察得多完整。沒有計時，慢慢來。</p>' +
      '<div class="wx-modes">' + D.MODES.map(m => '<button class="chip' + (m.id === MODE.id ? ' on' : '') + '" data-mode="' + m.id + '">' + m.name + '<small>' + m.time + '</small></button>').join('') + '</div>' +
      '<div class="row"><button class="abtn go" id="wxGo">開始</button></div>', 'center');
    panel.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { MODE = D.MODES.find(m => m.id === b.dataset.mode); REC.setMode(MODE.id); intro(); });
    $('wxGo').onclick = () => {
      const go = $('wxGo');
      if (S.paid) return startExplore();
      go.disabled = true; go.textContent = '確認能量中…';
      askEnergy(r => { if (r.ok) { S.paid = true; if (r.msg) toast(r.msg); startExplore(); } else openPanel('<h2>⚡ 能量不足</h2><p>' + esc(r.msg || '能量不足，稍後再來挑戰。') + '</p><div class="row"><a class="abtn" href="index.html' + (EMBED ? '?embed=1' : '') + '">關卡選單</a></div>', 'center'); });
    };
  }
  function askEnergy(cb) {
    const id = 'e' + Date.now().toString(36), tgt = location.origin === 'null' ? '*' : location.origin; let got = false;
    const h = e => { const m = e.data; if (m && m.type === 'mf-energy-res' && m.id === id) { got = true; removeEventListener('message', h); cb(m); } };
    addEventListener('message', h);
    try { window.parent.postMessage({ type: 'mf-energy', game: 'weather', level: LEVEL.id, id }, tgt); } catch (e) { /* ignore */ }
    setTimeout(() => { if (!got) { removeEventListener('message', h); cb({ ok: true }); } }, 5000);
  }
  function startExplore() {
    FLY.intro = false; FLY.on = true; cam.pitch = CAM0.pitch; cam.dist = CAM0.dist; cam.yawGoal = CAM0.yaw;
    closePanel(); S.phase = 'explore'; controls(true); quest();
    say('嗨！我是' + SP.name + '「' + SP.nick + '」。' + (LEVEL.hello || ''), 6);
  }

  /* --- 觀測雲朵（不擋畫面的小卡） --- */
  const card = $('wxCard');
  function observe(c) {
    const first = !S.seen.has(c.id); S.seen.add(c.id); c.seen = true; quest();
    card.innerHTML = '<span class="ic">' + c.e.icon + '</span><div><b>' + c.e.name + '</b>' + (first ? '<em>新觀測</em>' : '') + '<p>像是：' + c.e.feel + '</p><p>身體可能：' + c.e.body + '</p></div>';
    card.style.setProperty('--c', c.e.color); card.classList.add('on');
    chime(first ? [523, 784] : [659]);
    if (first) say(S.seen.size === 6 ? '六種雲都認識了！到' + TW + '，看看哪一朵最像你今天的心情。' : '這是「' + c.e.name + '」。它沒有好壞，只是一種天氣。', 4);
  }
  function showCard(icon, title, lines, color, tag) {
    card.innerHTML = '<span class="ic">' + icon + '</span><div><b>' + esc(title) + '</b>' + (tag ? '<em>' + tag + '</em>' : '') + lines.map(l => '<p>' + esc(l) + '</p>').join('') + '</div>';
    card.style.setProperty('--c', color || '#ffd34d'); card.classList.add('on');
  }
  /* 第 08 關：把天氣雲裝進氣象瓶（最多 3 種） */
  function jarCard(c) { const inB = S.bottle.includes(c.id); showCard(c.e.icon, c.e.name, [inB ? '已在氣象瓶裡。再按 🔭 可以拿出來。' : S.bottle.length >= 3 ? '氣象瓶滿了（3 種）。先拿出一種才能再裝。' : '按 🔭 把它裝進氣象瓶。', '像是：' + c.e.feel], c.e.color, inB ? '瓶中' : ''); }
  function bottle(c) {
    const i = S.bottle.indexOf(c.id);
    if (i >= 0) S.bottle.splice(i, 1); else if (S.bottle.length < 3) S.bottle.push(c.id); else { toast('氣象瓶最多裝 3 種天氣'); return; }
    c.seen = S.bottle.includes(c.id); chime(c.seen ? [523, 784] : [440]); jarCard(c); quest();
    if (c.seen) say('「' + c.e.name + '」裝進瓶子了。' + (S.bottle.length >= 2 ? '可以到' + TW + '調配看看。' : ''), 3.5);
  }
  /* 互動點：走進光圈或按 🔭 */
  function onSpot(sp, act) {
    if (sp.kind === 'puff') { if (sp.done) return; S.done.add(sp.id); SPOTS.setDone(sp, true); chime([660, 880]); showCard('🙆', '跟著做：', [sp.text], '#9fb3cf', S.done.size + '/' + NEED);
      const left = NEED - S.done.size; isle.setWeather(D.emo(left >= 2 ? 'cloudy' : 'sunny'));
      say(left ? '肩膀輕一點了嗎？還有 ' + left + ' 朵烏雲。' : '烏雲都拂走了！肩膀有沒有鬆一點？', 4); quest(); return; }
    if (sp.kind === 'station') { (GAMES[LEVEL.game] || (() => {}))(sp); return; }
    if (sp.kind === 'hidden') { if (sp.done) return; S.done.add(sp.id); SPOTS.setDone(sp, true); chime([784, 988, 1175]); showCard('✨', '找到小確幸！', [sp.text], '#ffd34d', S.done.size + '/' + NEED); say(S.done.size >= NEED ? '全部找到了！小確幸一直都在，只是要停下來看。' : '找到一個！還有 ' + (NEED - S.done.size) + ' 個藏在島上。', 4); quest(); return; }
    if (sp.kind === 'stone') { const first = !sp.done; if (first) { S.done.add(sp.id); SPOTS.setDone(sp, true); chime([660, 880]); } const r = sp.rec, e = r && D.emo(r.primary_emotion), L = D.LEVELS[sp.level - 1];
      showCard(e ? e.icon : '❔', '第 ' + sp.label + ' 關・' + L.title, e ? [r.record_date + ' 的天氣：' + e.name + (r.reflection_note ? '　「' + r.reflection_note.slice(0, 24) + '」' : '')] : ['這一關還沒有紀錄。之後完成它，記憶石就會記住那天的天氣。'], e ? e.color : '#a9bdd6', first ? S.done.size + '/' + NEED : ''); quest();
      if (first && S.done.size >= NEED) say('8 顆記憶石都回來了！到' + TW + '看看你的天氣圖。', 4); return; }
    if (sp.kind === 'desk') { stackGame(sp); return; }
    if (sp.done && !act) { const e = D.emo(sp.choice); showCard(e.icon, '已標記：' + e.name, [sp.prompt, '按 🔭 可以重新選擇。'], e.color); return; }
    pickPanel(sp);
  }
  function pickPanel(sp) {
    if (sp.thermo) { thermoPanel(sp); return; }
    if (sp.pair) { pairPanel(sp); return; }
    const custom = Array.isArray(sp.opts);
    openPanel('<p class="wx-kicker">' + (LEVEL.kicker ? LEVEL.kicker : sp.kind === 'bubble' ? '💬 訊息' : sp.kind === 'drift' ? '💭 念頭雲' : sp.kind === 'post' ? '🕰️ 時段標柱' : '🔎 調查') + '</p><h2>' + esc(sp.prompt) + '</h2>' +
      (custom ? '<p class="small">' + esc(LEVEL.sub || '你心裡的第一個反應最接近哪一個？') + '沒有對錯。</p><div class="wx-opts">' + sp.opts.map((o, i) => '<button class="wx-opt" data-i="' + i + '"><span>' + (o.ic || D.emo(o.e).icon) + '</span>' + esc(o.t) + '</button>').join('') + '</div>'
        : '<p class="small">選一朵最接近的天氣雲。沒有對錯。</p><div class="wx-sky">' + D.EMO.map((e, i) => '<button class="wx-cl" style="--c:' + e.color + ';--i:' + i + '" data-e="' + e.id + '"><span>' + e.icon + '</span><b>' + e.name + '</b></button>').join('') + '</div>') +
      '<div class="row"><button class="abtn" id="wxLater">等一下再說</button></div>', custom ? 'center' : 'sky');
    const pick = (e, o) => {
      const first = !sp.done;
      if (o && o.en != null) { S.extra.battery = Math.max(0, Math.min(100, S.extra.battery - (sp.en || 0) + o.en)); sp.en = o.en; }
      if (o && o.lv != null) { sp.lv = o.lv; const L = SPOTS.list.filter(x => x.lv != null); S.extra.battery = Math.round(L.reduce((a, x) => a + x.lv, 0) / L.length); }
      if (!sp.noVote) { if (sp.choice) S.votes[sp.choice]--; S.votes[e] = (S.votes[e] || 0) + 1; } sp.choice = e; sp.pickText = o ? o.t : '';
      S.done.add(sp.id); SPOTS.setDone(sp, true); if (sp.kind === 'post' || sp.kind === 'item') SPOTS.setIcon(sp, (o && o.ic) || D.emo(e).icon);
      if (LEVEL.live) isle.setWeather(D.emo(e));
      closePanel(); chime([587, 880]); quest();
      say(S.done.size >= NEED && first ? '都完成了！到' + TW + '，選出現在心裡的天氣。' : o && o.lv != null ? '記下來了。這週平均電量 ' + S.extra.battery + '。' : o && o.en != null ? (o.en > 0 ? '這件事會幫你充電，記得多留一點給它。' : o.en < 0 ? '這件事很耗電，耗電的時候記得補充。' : '好，這件事對電量影響不大。') + '（電量 ' + S.extra.battery + '）' : D.emo(e).fb, 4);
    };
    panel.querySelectorAll('[data-e]').forEach(b => b.onclick = () => pick(b.dataset.e));
    panel.querySelectorAll('[data-i]').forEach(b => b.onclick = () => pick(sp.opts[+b.dataset.i].e, sp.opts[+b.dataset.i]));
    $('wxLater').onclick = closePanel;
  }
  /* 第 05 關：壓力塔（疊工作 → 標出臨界點 → 放鬆讓天空變輕） */
  const JOBS = ['回覆 Email', '開會', '報告截止', '主管來電', '同事求助', '臨時加班'], RELAX = ['喝一杯水', '伸展肩頸', '深呼吸三次', '請同事幫忙', '起來走一走'];
  const stackWx = n => n <= 1 ? 'sunny' : n <= 3 ? 'cloudy' : n === 4 ? 'rainy' : 'storm';
  function stackGame(sp) {
    const X = S.extra;
    const draw = () => {
      const n = X.stack.length, e = D.emo(stackWx(n));
      openPanel('<p class="wx-kicker">🗂️ 工作壓力氣象台</p><h2>' + (X.tip ? '試著讓天空鬆一點' : '把工作一件一件疊上去') + '</h2>' +
        '<div class="wx-stack"><div class="sky" style="--c:' + e.color + '"><span>' + e.icon + '</span><b>' + e.name + '</b></div><div class="tower">' +
        X.stack.map((j, i) => '<i style="--k:' + i + '">' + esc(j) + '</i>').join('') + (n ? '' : '<em>桌上還是空的</em>') + '</div></div>' +
        (X.tip ? '<p class="wx-fb">你在疊到第 ' + X.tip + ' 件時覺得太多了。這就是你的壓力臨界點，記住這個感覺。</p><h4>做一件放鬆的事，拿掉最上面的工作（' + X.relax + '/2）</h4><div class="chips">' + RELAX.map(r => '<button class="chip" data-r="' + r + '"' + (n ? '' : ' disabled') + '>' + r + '</button>').join('') + '</div>'
          : '<p class="small">每疊一件，看看頭上的天氣怎麼變。覺得「太多了」的那一刻，按下面的按鈕。</p><div class="chips">' + JOBS.map(j => '<button class="chip" data-j="' + j + '"' + (X.stack.includes(j) ? ' disabled' : '') + '>＋ ' + j + '</button>').join('') + '</div>' +
            '<div class="row"><button class="abtn go" id="wxTip"' + (n ? '' : ' disabled') + '>✋ 我開始覺得太多了</button></div>') +
        '<div class="row"><button class="abtn" id="wxStackX">回到島上</button></div>', 'sheet');
      panel.querySelectorAll('[data-j]').forEach(b => b.onclick = () => { X.stack.push(b.dataset.j); isle.setWeather(D.emo(stackWx(X.stack.length))); chime([300 + X.stack.length * 40]); draw(); });
      panel.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { if (!X.stack.length) return; X.stack.pop(); X.relax++; isle.setWeather(D.emo(stackWx(X.stack.length))); chime([660, 880]); if (star2OK()) { SPOTS.setDone(sp, true); say('天空鬆開了一點。壓力來的時候，你也可以這樣照顧自己。', 4); } quest(); draw(); });
      const tb = $('wxTip'); if (tb) tb.onclick = () => { X.tip = X.stack.length; chime([523, 659]); quest(); draw(); };
      $('wxStackX').onclick = () => { closePanel(); quest(); };
    };
    draw();
  }
  /* ===== 篇章 B 小遊戲 ===== */
  const ZONE_Y = { head: [14, 78], throat: [80, 96], shoulder: [98, 126], chest: [128, 152], stomach: [154, 194], belly: [196, 230], hands: [221, 251], legs: [252, 338], feet: [346, 366] };
  const GAMES = {
    /* 第 10 關：身體掃描（光從頭頂慢慢掃到腳底，有感覺就點一下） */
    scan(sp) {
      const X = S.extra; X.scan = X.scan || []; let y = X.gameOK ? 0 : 0, run = true, raf = 0, last = performance.now();
      openPanel('<p class="wx-kicker">🧘 身體掃描石</p><h2>讓光從頭頂慢慢掃到腳底</h2><p class="small">跟著光，把注意力放在那個位置。有任何感覺（緊、熱、悶、酸、輕）就按「這裡有感覺」。</p>' +
        '<div class="wx-body"><svg viewBox="0 0 200 380" class="wx-fig"><path class="sil" d="M50 112 Q42 150 40 222 M150 112 Q158 150 160 222"/>' + D.BODY.map(b => '<g class="zone" data-sz="' + b.id + '">' + SH[b.id] + '</g>').join('') +
        '<rect id="wxScanBar" x="0" y="0" width="200" height="10" rx="5" style="fill:#7fe0cc;opacity:.6"/></svg><div><p class="wx-fb" id="wxScanTxt">光在頭頂。</p>' +
        '<div class="row"><button class="abtn go" id="wxScanHit">✋ 這裡有感覺</button><button class="abtn" id="wxScanPause">暫停</button></div><p class="small" id="wxScanList"></p></div></div>' +
        '<div class="row"><button class="abtn" id="wxScanX">回到島上</button></div>', 'sheet');
      const cur = () => Object.keys(ZONE_Y).filter(z => y >= ZONE_Y[z][0] - 6 && y <= ZONE_Y[z][1] + 6);
      const paint = () => {
        $('wxScanBar').setAttribute('y', y - 5);
        D.BODY.forEach(b => panel.querySelector('[data-sz="' + b.id + '"]').classList.toggle('on', X.scan.includes(b.id)));
        const c = cur(); $('wxScanTxt').textContent = y >= 366 ? '掃描完成。謝謝你陪身體走了一圈。' : '光在：' + (c.map(z => D.body(z).name).join('、') || '移動中…');
        $('wxScanList').textContent = X.scan.length ? '有感覺的地方：' + X.scan.map(z => D.body(z).name).join('、') : '';
      };
      const tick = t => {
        if (panel.hidden || !$('wxScanBar')) return;
        if (run) y = Math.min(366, y + (t - last) / 1000 * 18); last = t; paint();
        if (y >= 366) {
          if (!X.gameOK) { X.gameOK = true; S.body = Array.from(new Set(S.body.concat(X.scan))); SPOTS.setDone(sp, true); chime([523, 659, 784]); quest(); say(X.scan.length ? '你聽見了身體的 ' + X.scan.length + ' 個訊號。' : '這次身體很安靜，這也是一種訊息。', 4); }
          $('wxScanHit').disabled = true; $('wxScanPause').disabled = true; return;
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      $('wxScanHit').onclick = () => { cur().slice(0, 2).forEach(z => { if (!X.scan.includes(z)) X.scan.push(z); }); chime([700]); paint(); };
      $('wxScanPause').onclick = e => { run = !run; e.target.textContent = run ? '暫停' : '繼續'; };
      $('wxScanX').onclick = () => { cancelAnimationFrame(raf); closePanel(); quest(); };
    },
    /* 第 11 關：呼吸（按住吸氣、放開吐氣，雷雨慢慢變小） */
    breath(sp) {
      const X = S.extra, seq = ['storm', 'storm', 'rainy', 'cloudy', 'sunny', 'rainbow'];
      let holdT = 0, relT = 0, holding = false, armed = false, r = 0.6, last = performance.now(), raf = 0;
      openPanel('<p class="wx-kicker">🌬️ 呼吸石</p><h2>陪胸口的雷雨慢慢變小</h2><p class="small">按住圓圈慢慢吸氣（約 4 秒），放開慢慢吐氣（約 6 秒）。不用急，照自己的速度。</p>' +
        '<div class="wx-breath"><button id="wxBall" aria-label="按住吸氣，放開吐氣"><span id="wxBallIc"></span><b id="wxBallTx">按住吸氣</b></button></div><p class="wx-fb" id="wxBrTx"></p>' +
        '<div class="row"><button class="abtn" id="wxBrX">回到島上</button></div>', 'sheet');
      const ball = $('wxBall');
      const draw = () => {
        const e = D.emo(seq[Math.min(5, X.breaths)]); $('wxBallIc').textContent = e.icon; ball.style.transform = 'scale(' + r.toFixed(3) + ')'; ball.style.setProperty('--c', e.color);
        $('wxBrTx').textContent = '完成 ' + X.breaths + ' / 5 次深呼吸' + (X.breaths >= 5 ? '。雷雨變成彩虹了。' : '');
      };
      const tick = t => {
        if (panel.hidden || !$('wxBall')) return;
        const dt = (t - last) / 1000; last = t;
        if (holding) { holdT += dt; r = Math.min(1, r + dt * 0.1); $('wxBallTx').textContent = holdT < 4 ? '吸氣… ' + Math.ceil(4 - holdT) : '可以放開，慢慢吐氣'; }
        else {
          relT += dt; r = Math.max(0.6, r - dt * 0.067);
          if (armed) $('wxBallTx').textContent = relT < 6 ? '吐氣… ' + Math.ceil(6 - relT) : '再按住吸氣';
          if (armed && relT >= 3.5) {
            armed = false; X.breaths++; chime([523 + X.breaths * 60]); isle.setWeather(D.emo(seq[Math.min(5, X.breaths)]));
            if (X.breaths >= 5 && !X.gameOK) { X.gameOK = true; SPOTS.setDone(sp, true); quest(); say('呼吸讓雷雨變小了。胸口悶的時候，隨時可以回來這樣呼吸。', 5); }
          }
        }
        draw(); raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick); isle.setWeather(D.emo(seq[Math.min(5, X.breaths)]));
      ball.addEventListener('pointerdown', e => { e.preventDefault(); holding = true; holdT = 0; armed = false; });
      const up = () => { if (!holding) return; holding = false; relT = 0; armed = holdT >= 2.5; if (!armed) $('wxBallTx').textContent = '再吸久一點點'; };
      ball.addEventListener('pointerup', up); ball.addEventListener('pointerleave', up); ball.addEventListener('pointercancel', up);
      $('wxBrX').onclick = () => { cancelAnimationFrame(raf); closePanel(); quest(); };
    },
    /* 第 13 關：心跳（跟著點擊，陪心跳從很快慢慢變慢） */
    beat(sp) {
      const X = S.extra, N = 24, beats = []; let tt = 0;
      for (let i = 0; i < N; i++) { const bpm = 112 - (112 - 62) * i / (N - 1); tt += 60 / bpm; beats.push(tt); }
      let t0 = 0, raf = 0, idx = 0, hit = new Set(), playing = false;
      openPanel('<p class="wx-kicker">💓 心跳石</p><h2>陪心跳從快慢慢變慢</h2><p class="small">愛心跳一下，你就點一下「咚」。不用完美，跟著感覺就好。</p>' +
        '<div class="wx-beat"><span id="wxHeart">❤️</span><b id="wxBpm">準備好了就按「開始」</b></div><div class="row"><button class="abtn go wx-dong" id="wxDong">開始</button></div><p class="wx-fb" id="wxBeatTx"></p>' +
        '<div class="row"><button class="abtn" id="wxBeatX">回到島上</button></div>', 'sheet');
      const heart = $('wxHeart');
      const tick = t => {
        if (panel.hidden || !heart.isConnected) return;
        const el = (t - t0) / 1000;
        while (idx < N && el >= beats[idx]) { heart.classList.remove('pump'); void heart.offsetWidth; heart.classList.add('pump'); chime([110], 0.06); idx++; }
        $('wxBpm').textContent = '心跳 ' + Math.round(112 - (112 - 62) * Math.min(1, idx / (N - 1))) + ' 下／分';
        if (el > beats[N - 1] + 0.6) {
          playing = false; X.beatHits = Math.max(X.beatHits, hit.size); $('wxDong').textContent = '再來一次';
          $('wxBeatTx').textContent = '跟上了 ' + hit.size + ' 下。心跳慢下來了，身體也跟著安靜下來。';
          if (!X.gameOK) { X.gameOK = true; SPOTS.setDone(sp, true); quest(); say('心跳變慢了。緊張的時候，把手放在胸口數一數，也是一種安定。', 5); }
          return;
        }
        raf = requestAnimationFrame(tick);
      };
      $('wxDong').onclick = () => {
        if (!playing) { playing = true; idx = 0; hit = new Set(); t0 = performance.now() + 600; $('wxDong').textContent = '咚'; $('wxBeatTx').textContent = ''; raf = requestAnimationFrame(tick); return; }
        const el = (performance.now() - t0) / 1000; let bi = -1, bd = 9;
        beats.forEach((b, i) => { const dd = Math.abs(b - el); if (dd < bd) { bd = dd; bi = i; } });
        if (bd < 0.2) { hit.add(bi); heart.classList.add('ok'); setTimeout(() => heart.classList.remove('ok'), 150); }
        $('wxBeatTx').textContent = '跟上 ' + hit.size + ' 下';
      };
      $('wxBeatX').onclick = () => { cancelAnimationFrame(raf); closePanel(); quest(); };
    }
  };
  /* 第 15 關：情緒溫度計 */
  function thermoPanel(sp) {
    const T = S.extra.temps; let v = T[sp.id] != null ? T[sp.id] : 40;
    const word = v => v < 20 ? '幾乎沒感覺' : v < 40 ? '溫溫的' : v < 60 ? '有點熱' : v < 80 ? '很燙' : '快要沸騰';
    openPanel('<p class="wx-kicker">🌡️ 情緒溫度計</p><h2>' + esc(sp.prompt) + '</h2><p class="small">遇到這件事，你心裡的溫度大概多高？溫度只是描述，沒有對錯。</p>' +
      '<div class="wx-thermo"><div class="tube"><i id="wxMerc"></i></div><div><strong id="wxTv" class="wx-num"></strong><p id="wxTw" class="wx-fb"></p></div></div>' +
      '<label class="wx-sl"><span>情緒溫度</span><input type="range" id="wxTr" min="0" max="100" value="' + v + '"><span class="ends"><small>0° 平靜</small><small>100° 沸騰</small></span></label>' +
      '<div class="row"><button class="abtn" id="wxLater">等一下再說</button><button class="abtn go" id="wxTok">記下這個溫度</button></div>', 'center');
    const draw = () => { $('wxMerc').style.height = v + '%'; $('wxMerc').style.background = 'hsl(' + (200 - v * 2) + ',75%,55%)'; $('wxTv').textContent = v + '°'; $('wxTw').textContent = word(v); };
    draw(); $('wxTr').oninput = e => { v = +e.target.value; draw(); };
    $('wxLater').onclick = closePanel;
    $('wxTok').onclick = () => {
      T[sp.id] = v; S.done.add(sp.id); SPOTS.setDone(sp, true); closePanel(); chime([587, 880]); quest();
      if (S.done.size >= NEED) { const k = Object.keys(T).sort((a, b) => T[b] - T[a])[0], top = SPOTS.list.find(x => x.id === k); say('你的沸點是：「' + top.prompt + '」（' + T[k] + '°）。知道沸點在哪裡，就能提早降溫。', 6); }
      else say(word(v) + '。還有 ' + (NEED - S.done.size) + ' 支溫度計。', 3);
    };
  }

  /* ===== 篇章 C 小遊戲 ===== */
  Object.assign(GAMES, {
    /* 第 21 關：陪伴雨精靈 */
    comfort(sp) {
      const X = S.extra; X.tried = X.tried || [];
      const WAYS = [['🤫', '靜靜陪在旁邊', '它靠了過來，雨變小了一點。「謝謝你沒有叫我不要哭。」'], ['🤗', '給它一個擁抱', '它的雲朵軟軟的，雨滴慢慢停了幾秒。'], ['👂', '聽它說說話', '它說了好多事。說完之後，天空亮了一些。'], ['🍵', '一起喝杯熱茶', '熱氣暖暖的，它的雲變成了淺淺的灰色。'], ['💧', '說「哭出來沒關係」', '它哭得更大聲了一會兒，然後輕鬆了很多。'], ['☂️', '幫它撐把傘', '它有點驚訝：「原來我也可以被保護。」']];
      const draw = () => {
        const n = X.tried.length, rain = Math.max(0, 5 - n);
        openPanel('<p class="wx-kicker">🌧️ 雨精靈的家</p><h2>陪陪雨精靈</h2><p class="small">悲傷不用被修好。試試看不同的陪伴方式，看看雨精靈的反應。</p>' +
          '<div class="wx-rain"><span>' + (n >= 3 ? '🌦️' : '🌧️') + '</span><i>' + '💧'.repeat(rain) + '</i></div>' +
          '<p class="wx-fb" id="wxCmTx">' + (X.lastMsg || '雨精靈縮在角落，一直在下雨。') + '</p>' +
          '<div class="wx-opts">' + WAYS.map((w, i) => '<button class="wx-opt' + (X.tried.includes(i) ? ' on' : '') + '" data-w="' + i + '"><span>' + w[0] + '</span>' + w[1] + (X.tried.includes(i) ? ' ✓' : '') + '</button>').join('') + '</div>' +
          (n >= 3 ? '<h4>它最喜歡哪一種陪伴？</h4><div class="chips">' + X.tried.map(i => '<button class="chip' + (X.fav === i ? ' on' : '') + '" data-f="' + i + '">' + WAYS[i][0] + ' ' + WAYS[i][1] + '</button>').join('') + '</div>' : '<p class="small">已試 ' + n + ' / 3 種</p>') +
          '<div class="row"><button class="abtn" id="wxCmX">回到島上</button></div>', 'sheet');
        panel.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { const i = +b.dataset.w; if (!X.tried.includes(i)) X.tried.push(i); X.lastMsg = WAYS[i][2]; chime([523 + X.tried.length * 60]); isle.setWeather(D.emo(X.tried.length >= 3 ? 'cloudy' : 'rainy')); draw(); });
        panel.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { X.fav = +b.dataset.f; S.care = WAYS[X.fav][1]; if (!X.gameOK) { X.gameOK = true; SPOTS.setDone(sp, true); quest(); } isle.setWeather(D.emo('rainbow')); chime([523, 659, 784]); say('雨精靈最喜歡「' + WAYS[X.fav][1] + '」。你難過的時候，也可以這樣陪自己。', 5); draw(); });
        $('wxCmX').onclick = () => { closePanel(); quest(); };
      };
      draw();
    },
    /* 第 23 關：需要羅盤 */
    compass(sp) {
      const X = S.extra, N = D.NEEDS; let i = X.needIdx || 0;
      const draw = () => {
        openPanel('<p class="wx-kicker">🧭 需要羅盤</p><h2>此刻，你最需要的是什麼？</h2><p class="small">點周圍的字，或用左右箭頭轉動指針。指到最有感覺的那一個，再按「就是它」。</p>' +
          '<div class="wx-compass"><div class="dial">' + N.map((t, k) => { const a = k / N.length * 360; return '<button class="nd' + (k === i ? ' on' : '') + '" data-n="' + k + '" style="transform:rotate(' + a + 'deg) translateY(-118px) rotate(' + (-a) + 'deg)">' + t + '</button>'; }).join('') +
          '<i class="needle" style="transform:rotate(' + (i / N.length * 360) + 'deg)"></i><b class="hub">🧭</b></div></div>' +
          '<div class="row"><button class="abtn" id="wxCpL">◀</button><button class="abtn go" id="wxCpOk">就是它：' + N[i] + '</button><button class="abtn" id="wxCpR">▶</button></div>' +
          '<div class="row"><button class="abtn" id="wxCpX">回到島上</button></div>', 'sheet');
        panel.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { i = +b.dataset.n; chime([660]); draw(); });
        $('wxCpL').onclick = () => { i = (i + N.length - 1) % N.length; chime([620]); draw(); };
        $('wxCpR').onclick = () => { i = (i + 1) % N.length; chime([700]); draw(); };
        $('wxCpOk').onclick = () => { X.needIdx = i; S.need = N[i]; if (!X.gameOK) { X.gameOK = true; SPOTS.setDone(sp, true); quest(); } chime([523, 659, 784]); say('羅盤指向「' + N[i] + '」。情緒常常是在提醒我們，這個需要還沒被照顧到。', 5); closePanel(); };
        $('wxCpX').onclick = () => { closePanel(); quest(); };
      };
      draw();
    },
    /* 第 24 關：轉晴技能卡 */
    skills(sp) {
      const X = S.extra; X.cards = X.cards || []; const seq = ['storm', 'rainy', 'cloudy', 'sunny'];
      const CARDS = [['🌬️', '慢慢呼吸 5 次', '吸氣數到 4，吐氣數到 6。做 5 次。'], ['🙆', '伸展肩頸', '肩膀聳到耳朵、放下；頭往左右各倒一次。'], ['✍️', '寫下三個字', '用三個字寫下現在的心情，例如「好累喔」。'], ['📞', '找信任的人說', '想一個可以傳訊息的人，傳一句「我今天有點累」。'], ['🚶', '出去走一走', '站起來，走到窗邊或門口，看看外面 30 秒。'], ['🎵', '聽一首喜歡的歌', '選一首讓你安心的歌，閉上眼睛聽一段。']];
      let cur = -1;
      const draw = () => {
        const e = D.emo(seq[Math.min(3, X.cards.length)]);
        openPanel('<p class="wx-kicker">🌤️ 轉晴練習台</p><h2>選一張技能卡，實際做一做</h2><p class="small">轉晴不是把烏雲趕走，而是找到陪自己度過的方法。</p>' +
          '<div class="wx-rain"><span>' + e.icon + '</span><b>' + e.name + '</b></div>' +
          (cur >= 0 ? '<div class="wx-fb"><b>' + CARDS[cur][0] + ' ' + CARDS[cur][1] + '</b><br>' + CARDS[cur][2] + '</div><div class="row"><button class="abtn go" id="wxSkDone">我做完了</button></div>' :
            '<div class="wx-cards">' + CARDS.map((c, k) => '<button class="wx-card2' + (X.cards.includes(k) ? ' on' : '') + '" data-c="' + k + '"><span>' + c[0] + '</span><b>' + c[1] + '</b>' + (X.cards.includes(k) ? '<u>✓</u>' : '') + '</button>').join('') + '</div>') +
          '<p class="small">已完成 ' + X.cards.length + ' / 3 張</p><div class="row"><button class="abtn" id="wxSkX">回到島上</button></div>', 'sheet');
        panel.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { cur = +b.dataset.c; draw(); });
        const dn = $('wxSkDone'); if (dn) dn.onclick = () => { if (!X.cards.includes(cur)) X.cards.push(cur); if (!S.care) S.care = CARDS[cur][1]; cur = -1; isle.setWeather(D.emo(seq[Math.min(3, X.cards.length)])); chime([523 + X.cards.length * 80]);
          if (X.cards.length >= 3 && !X.gameOK) { X.gameOK = true; SPOTS.setDone(sp, true); quest(); say('天空轉晴了一些。記得，這些技能卡隨時都在你身上。', 5); } draw(); };
        $('wxSkX').onclick = () => { closePanel(); quest(); };
      };
      draw();
    },
    /* 第 26 關：晴天處方籤 */
    rx(sp) {
      const X = S.extra; X.rx = X.rx || [];
      const DR = [['🫀 身體', ['喝一杯溫水', '今晚早點睡', '伸展十分鐘']], ['💛 心情', ['聽一首喜歡的歌', '寫下三件好事', '深呼吸三次']], ['🤝 關係', ['傳訊息給朋友', '抱抱家人', '跟人說說話']], ['🪟 環境', ['打開窗戶透透氣', '整理一下桌面', '去曬曬太陽']]];
      const draw = () => {
        openPanel('<p class="wx-kicker">🌿 晴天藥草櫃</p><h2>從抽屜挑 3 個照顧自己的方法</h2><p class="small">挑你真的做得到的。處方是給自己的，不用很厲害。</p>' +
          DR.map(([t, list]) => '<h4>' + t + '</h4><div class="chips">' + list.map(x => '<button class="chip' + (X.rx.includes(x) ? ' on' : '') + '" data-x="' + x + '">' + x + '</button>').join('') + '</div>').join('') +
          (X.rx.length ? '<div class="wx-rx"><b>📜 我的晴天處方籤</b>' + X.rx.map((x, k) => '<p>' + (k + 1) + '. ' + x + '</p>').join('') + '<small>藥師：' + SP.nick + '　用法：今天選一個做做看</small></div>' : '') +
          '<div class="row"><button class="abtn" id="wxRxX">回到島上</button><button class="abtn go" id="wxRxGo"' + (X.rx.length >= 3 ? '' : ' disabled') + '>開出處方（' + X.rx.length + '/3）</button></div>', 'sheet');
        panel.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { const x = b.dataset.x, k = X.rx.indexOf(x); if (k >= 0) X.rx.splice(k, 1); else if (X.rx.length < 3) X.rx.push(x); else toast('處方最多 3 個方法'); chime([660]); draw(); });
        $('wxRxGo').onclick = () => { S.care = X.rx[0]; if (!X.gameOK) { X.gameOK = true; SPOTS.setDone(sp, true); quest(); } isle.setWeather(D.emo('sunny')); chime([523, 659, 784]); say('處方開好了！今天先試試「' + X.rx[0] + '」吧。', 5); closePanel(); };
        $('wxRxX').onclick = () => { closePanel(); quest(); };
      };
      draw();
    }
  });
  /* 第 25 關：人際天氣預報（他的天氣／和他在一起時我的天氣） */
  function pairPanel(sp) {
    let a = sp.pairA || '', b = sp.pairB || '';
    const row = (k, v) => '<div class="wx-sky sm">' + D.EMO.map((e, i) => '<button class="wx-cl' + (v === e.id ? ' on' : '') + '" style="--c:' + e.color + ';--i:' + i + '" data-' + k + '="' + e.id + '"><span>' + e.icon + '</span><b>' + e.name + '</b></button>').join('') + '</div>';
    const draw = () => {
      openPanel('<p class="wx-kicker">🌐 人際天氣預報</p><h2>' + sp.icon + ' ' + esc(sp.prompt) + '</h2><h4>1. 你猜「' + esc(sp.prompt) + '」最近的天氣是？</h4>' + row('pa', a) + '<h4>2. 和他在一起的時候，你自己的天氣是？</h4>' + row('pb', b) +
        (a && b ? '<p class="wx-fb">' + (a === b ? '你們的天氣很像，心情可能會互相影響。' : '他是「' + D.emo(a).name + '」，你是「' + D.emo(b).name + '」。別人的天氣不一定是你造成的，你可以有自己的天氣。') + '</p>' : '') +
        '<div class="row"><button class="abtn" id="wxLater">等一下再說</button><button class="abtn go" id="wxPairOk"' + (a && b ? '' : ' disabled') + '>記下這份預報</button></div>', 'sky');
      panel.querySelectorAll('[data-pa]').forEach(x => x.onclick = () => { a = x.dataset.pa; chime([587]); draw(); });
      panel.querySelectorAll('[data-pb]').forEach(x => x.onclick = () => { b = x.dataset.pb; chime([660]); draw(); });
      $('wxLater').onclick = closePanel;
      $('wxPairOk').onclick = () => { if (sp.pairB) S.votes[sp.pairB]--; sp.pairA = a; sp.pairB = b; sp.choice = b; S.votes[b] = (S.votes[b] || 0) + 1; S.done.add(sp.id); SPOTS.setDone(sp, true); closePanel(); chime([587, 880]); quest();
        say(S.done.size >= NEED ? '三份預報都完成了！到訊息塔選出你自己今天的天氣。' : a === b ? '你們的天氣好像。' : '你們的天氣不一樣，這很正常。', 4); };
    };
    draw();
  }

  /* 第 08 關：調配混合天氣 */
  function mixPanel() {
    if (!S.bottle.length) { toast('先到雲朵下按 🔭 把天氣裝進氣象瓶'); return; }
    const mix = S.mix ? S.mix.slice() : S.bottle.map(id => ({ e: id, v: 50 }));
    const draw = () => {
      const tot = mix.reduce((a, m) => a + m.v, 0) || 1;
      openPanel('<p class="wx-kicker">🫙 氣象瓶</p><h2>調出今天的混合天氣</h2><p class="small">拉動滑桿，決定每種天氣在今天佔了多少。沒有正確比例，只有你的感覺。</p>' +
        '<div class="wx-jar">' + mix.map(m => { const e = D.emo(m.e); return '<i style="flex:' + Math.max(0.0001, m.v) + ';--c:' + e.color + '">' + (m.v ? e.icon : '') + '</i>'; }).join('') + '</div>' +
        mix.map((m, i) => { const e = D.emo(m.e); return '<label class="wx-sl"><span>' + e.icon + ' ' + e.name + '　' + Math.round(m.v / tot * 100) + '%</span><input type="range" min="0" max="100" value="' + m.v + '" data-m="' + i + '"></label>'; }).join('') +
        '<div class="row"><button class="abtn" id="wxMixX">回到島上</button><button class="abtn go" id="wxMixGo">就是這樣的天氣</button></div>', 'sheet');
      panel.querySelectorAll('[data-m]').forEach(r => r.oninput = () => { mix[+r.dataset.m].v = +r.value; draw(); });
      $('wxMixX').onclick = () => { S.mix = mix; closePanel(); quest(); };
      $('wxMixGo').onclick = () => {
        const use = mix.filter(m => m.v > 0).sort((a, b) => b.v - a.v);
        if (!use.length) { toast('至少要有一種天氣'); return; }
        S.mix = mix; S.primary = use[0].e; S.secondary = use.slice(1).map(m => m.e); catchWeather();
      };
    };
    draw();
  }
  /* 第 09 關：我的情緒天氣圖 */
  function mapPanel() {
    const all = REC.all(), cnt = {}; all.forEach(r => { cnt[r.primary_emotion] = (cnt[r.primary_emotion] || 0) + 1; });
    const max = Math.max(1, ...Object.values(cnt));
    const ch = D.CHAPTERS.find(c => c.id === LEVEL.chapterEnd), body = {};
    REC.all().filter(r => r.level_id >= ch.from && r.level_id <= ch.to).forEach(r => (r.body_sensations || []).forEach(z => { body[z] = (body[z] || 0) + 1; }));
    const bmax = Math.max(1, ...Object.values(body));
    const stars = LEVEL.chapterEnd === 'B' ? '<h4>我的身體星座（這個篇章裡，越常有感覺的地方越亮）</h4><div class="wx-const"><svg viewBox="0 0 200 380" class="wx-fig"><path class="sil" d="M50 112 Q42 150 40 222 M150 112 Q158 150 160 222"/>' +
      D.BODY.map(b => '<g class="zone' + (body[b.id] ? ' on' : '') + '" style="opacity:' + (body[b.id] ? 0.35 + 0.65 * body[b.id] / bmax : 1) + '">' + SH[b.id] + '</g>').join('') + '</svg><div>' +
      (Object.keys(body).length ? Object.keys(body).sort((a, b) => body[b] - body[a]).map(z => '<p>✦ ' + D.body(z).name + ' ×' + body[z] + '</p>').join('') : '<p class="small">還沒有身體紀錄。</p>') + '</div></div>' : '';
    let report = '';
    if (LEVEL.chapterEnd === 'C') {
      const all = REC.all(), done = D.LEVELS.filter(l => REC.best(l.id) >= 0).length, bz = {}, nd = {};
      all.forEach(r => { (r.body_sensations || []).forEach(z => { bz[z] = (bz[z] || 0) + 1; }); if (r.personal_need) nd[r.personal_need] = (nd[r.personal_need] || 0) + 1; });
      const top = (o, f) => Object.keys(o).sort((x, y) => o[y] - o[x]).slice(0, 3).map(f).join('、') || '（還沒有紀錄）';
      const fm = SP.form[formOf(REC.spirit(LEVEL.spirit).pts)];
      report = '<div class="wx-report"><p>🗓️ 走過的關卡：<b>' + done + ' / 27</b>　📒 氣象紀錄：<b>' + all.length + '</b> 筆</p><p>🫀 身體最常說話的地方：<b>' + top(bz, z => D.body(z).name) + '</b></p><p>💛 最常出現的需要：<b>' + top(nd, x => x) + '</b></p><p>🌱 ' + SP.name + '：<b>' + fm + '</b></p></div>';
    }
    openPanel('<p class="wx-kicker">🗺️ 篇章 ' + ch.id + '</p><h2>' + (LEVEL.chapterEnd === 'C' ? '我的生命氣象報告' : LEVEL.chapterEnd === 'B' ? '身心氣候總整理' : '我的情緒天氣圖') + '</h2>' + report + stars +
      '<div class="wx-map">' + SPOTS.list.map(sp => { const r = sp.rec, e = r && D.emo(r.primary_emotion); return '<div class="' + (sp.done ? 'got' : '') + '"><small>' + sp.label + '</small><span>' + (sp.done ? (e ? e.icon : '❔') : '·') + '</span><b>' + esc(D.LEVELS[sp.level - 1].title) + '</b></div>'; }).join('') + '</div>' +
      '<h4>到目前為止，每種天氣出現的次數（共 ' + all.length + ' 筆紀錄）</h4>' + D.EMO.map(e => '<div class="wx-bar"><span>' + e.icon + ' ' + e.name + '</span><i><b style="width:' + ((cnt[e.id] || 0) / max * 100) + '%;background:' + e.color + '"></b></i><em>' + (cnt[e.id] || 0) + '</em></div>').join('') +
      '<p class="small">每一種天氣都一樣珍貴，次數多寡沒有好壞。</p><div class="row"><button class="abtn" id="wxMapX">回到島上</button><button class="abtn go" id="wxMapGo">選今天的天氣</button></div>', 'sheet');
    $('wxMapX').onclick = () => { closePanel(); quest(); };
    $('wxMapGo').onclick = () => { telescope.ok = true; telescope(true); };
  }

  /* --- 望遠鏡：選主要天氣（＋次要） --- */
  function telescope(fromMap) {
    if (TASK === 'jar') { mixPanel(); return; }
    if (TASK === 'memory' && !fromMap) { mapPanel(); return; }
    if (!star2OK() && !telescope.ok) {
      openPanel('<h2>🔭 ' + TW + '</h2><p>還沒完成：' + esc(LEVEL.star2) + '（' + progress() + '/' + (TASK === 'stack' ? 2 : NEED) + '）。完成可以拿到 ★★。</p><div class="row"><button class="abtn" id="wxBack">再去看看</button><button class="abtn go" id="wxAnyway">直接選天氣</button></div>', 'center');
      $('wxBack').onclick = closePanel; $('wxAnyway').onclick = () => { telescope.ok = true; telescope(); }; return;
    }
    const top = Object.keys(S.votes).filter(k => S.votes[k] > 0).sort((a, b) => S.votes[b] - S.votes[a])[0];
    S.phase = 'scope';
    const draw = () => {
      openPanel('<h2>從望遠鏡看出去…</h2><p class="small">' + (MODE.secondary ? '先點一朵最像今天的雲（主要天氣）；還有別的感覺，可以再點其他雲當作次要天氣。' : '點一朵最像今天心情的雲。') + '</p>' +
        '<div class="wx-sky">' + D.EMO.map((e, i) => { const on = S.primary === e.id, sec = S.secondary.includes(e.id);
          return '<button class="wx-cl' + (on ? ' on' : sec ? ' sec' : '') + '" style="--c:' + e.color + ';--i:' + i + '" data-e="' + e.id + '"><span>' + e.icon + '</span><b>' + e.name + '</b>' + (on ? '<u>主要</u>' : sec ? '<u>次要</u>' : '') + '</button>'; }).join('') + '</div>' +
        '<p class="wx-fb">' + (S.primary ? esc(D.emo(S.primary).fb) : top ? '剛才你最常選的是「' + D.emo(top).icon + D.emo(top).name + '」。現在心裡的天氣呢？' : '同一天可以同時有好幾種天氣。') + '</p>' +
        '<div class="row"><button class="abtn" id="wxClose">回到島上</button><button class="abtn go" id="wxCatch"' + (S.primary ? '' : ' disabled') + '>收進氣象瓶</button></div>', 'sky');
      panel.querySelectorAll('[data-e]').forEach(b => b.onclick = () => {
        const id = b.dataset.e;
        if (!S.primary || S.primary === id || !MODE.secondary) { S.primary = id; S.secondary = S.secondary.filter(x => x !== id); }
        else if (S.secondary.includes(id)) S.secondary = S.secondary.filter(x => x !== id); else S.secondary.push(id);
        chime([587]); draw();
      });
      $('wxClose').onclick = () => { S.phase = 'explore'; closePanel(); quest(); };
      $('wxCatch').onclick = catchWeather;
    };
    draw();
  }
  function catchWeather() {
    const e = D.emo(S.primary); closePanel(); S.phase = 'change'; controls(false); $('wxQuest').innerHTML = '';
    isle.setWeather(e); chime([523, 659, 784, 1047]); player.act('celebrate');
    say('島上變成「' + e.name + '」了。' + e.fb, 5);
    setTimeout(bodyStep, 2600);
  }

  /* --- 身體光點 --- */
  const SH = { head: '<circle cx="100" cy="46" r="32"/>', throat: '<rect x="89" y="80" width="22" height="16" rx="7"/>',
    shoulder: '<ellipse cx="50" cy="112" rx="24" ry="14"/><ellipse cx="150" cy="112" rx="24" ry="14"/>', chest: '<rect x="78" y="98" width="44" height="54" rx="18"/>',
    stomach: '<rect x="72" y="154" width="56" height="40" rx="16"/>', belly: '<rect x="76" y="196" width="48" height="34" rx="14"/>',
    hands: '<circle cx="40" cy="236" r="15"/><circle cx="160" cy="236" r="15"/>', legs: '<rect x="76" y="234" width="22" height="104" rx="11"/><rect x="102" y="234" width="22" height="104" rx="11"/>',
    feet: '<ellipse cx="86" cy="356" rx="18" ry="10"/><ellipse cx="114" cy="356" rx="18" ry="10"/>' };
  function bodyStep() {
    S.phase = 'body';
    const draw = () => {
      openPanel('<p class="wx-kicker">氣象報告 1／3</p><h2>點亮身體的光點</h2><p class="small">「' + D.emo(S.primary).name + '」來的時候，身體哪裡有感覺？可以選好幾個，沒有感覺也沒關係。</p>' +
        '<div class="wx-body"><svg viewBox="0 0 200 380" class="wx-fig" role="group" aria-label="人體圖"><path class="sil" d="M50 112 Q42 150 40 222 M150 112 Q158 150 160 222"/>' +
        D.BODY.map(b => '<g class="zone' + (S.body.includes(b.id) ? ' on' : '') + '" data-z="' + b.id + '" tabindex="0" role="button" aria-label="' + b.name + '" aria-pressed="' + S.body.includes(b.id) + '">' + SH[b.id] + '</g>').join('') + '</svg>' +
        '<div><div class="chips">' + D.BODY.map(b => '<button class="chip' + (S.body.includes(b.id) ? ' on' : '') + '" data-z="' + b.id + '">' + b.name + '</button>').join('') + '</div>' +
        '<p class="wx-fb">' + (S.body.length ? '已點亮：' + S.body.map(z => D.body(z).name).join('、') + '。身體正在說話，你正在聽。' : '點人體圖或下方按鈕。') + '</p></div></div>' +
        '<div class="row"><button class="abtn go" id="wxNext">下一步</button></div>', 'sheet');
      panel.querySelectorAll('[data-z]').forEach(el => { const f = () => { const z = el.dataset.z; S.body = S.body.includes(z) ? S.body.filter(x => x !== z) : S.body.concat(z); chime([700 + S.body.length * 60]); draw(); };
        el.addEventListener('click', f); el.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); f(); } }); });
      $('wxNext').onclick = energyStep;
    };
    draw();
  }

  /* --- 能量水晶：按住注能，或拖滑桿微調 --- */
  const enText = v => v < 25 ? '電量偏低，身體可能在提醒你放慢。' : v < 50 ? '有一點電，但不多。' : v < 75 ? '電量剛剛好。' : '電力充沛，記得也留一點給休息。';
  function energyStep() {
    if (LEVEL.battery && !energyStep.init) { S.energy = S.extra.battery; energyStep.init = 1; }
    S.phase = 'energy';
    openPanel('<p class="wx-kicker">氣象報告 2／3</p><h2>注入能量水晶</h2><p class="small">按住水晶注入能量，到你覺得「現在的我」的程度就放開。也可以拖下方滑桿。</p>' +
      '<div class="wx-crys"><button class="wx-gem" id="wxGem" aria-label="按住注入能量"><svg viewBox="0 0 100 140"><defs><clipPath id="gc"><path d="M50 4 L92 40 L50 136 L8 40 Z"/></clipPath></defs>' +
      '<path d="M50 4 L92 40 L50 136 L8 40 Z" class="gb"/><rect id="wxFill" x="0" width="100" height="140" clip-path="url(#gc)" class="gf"/><path d="M8 40 H92 M50 4 L32 40 L50 136 L68 40 Z" class="gl"/></svg></button>' +
      '<div><strong id="wxEn" class="wx-num">' + S.energy + '</strong><p id="wxEnT" class="wx-fb">' + enText(S.energy) + '</p></div></div>' +
      '<label class="wx-sl"><span>能量指數</span><input type="range" id="wxEnR" min="0" max="100" value="' + S.energy + '"><span class="ends"><small>0 見底</small><small>100 充沛</small></span></label>' +
      (MODE.intensity ? '<label class="wx-sl"><span>情緒強度（只是描述，沒有對錯）</span><input type="range" id="wxInt" min="0" max="100" value="' + S.intensity + '"><span class="ends"><small>只是路過</small><small>非常強烈</small></span></label>' : '') +
      '<div class="row"><button class="abtn" id="wxPrev">上一步</button><button class="abtn go" id="wxNext">下一步</button></div>', 'sheet');
    const set = v => { S.energy = Math.round(Math.max(0, Math.min(100, v))); $('wxFill').setAttribute('y', String(140 - S.energy * 1.36)); $('wxEn').textContent = S.energy; $('wxEnT').textContent = enText(S.energy); $('wxEnR').value = S.energy; };
    set(S.energy);
    let hold = 0, raf = 0, last = 0;
    const tick = t => { if (!hold) return; set(S.energy + (t - last) / 1000 * 38); last = t; if (S.energy < 100) raf = requestAnimationFrame(tick); };
    const gem = $('wxGem');
    gem.addEventListener('pointerdown', e => { e.preventDefault(); if (S.energy >= 100) set(0); hold = 1; last = performance.now(); raf = requestAnimationFrame(tick); gem.classList.add('on'); });
    const up = () => { if (hold) chime([880]); hold = 0; cancelAnimationFrame(raf); gem.classList.remove('on'); };
    gem.addEventListener('pointerup', up); gem.addEventListener('pointerleave', up); gem.addEventListener('pointercancel', up);
    $('wxEnR').oninput = e => set(+e.target.value);
    const it = $('wxInt'); if (it) it.oninput = e => { S.intensity = +e.target.value; };
    $('wxPrev').onclick = bodyStep; $('wxNext').onclick = reflectStep;
  }

  /* --- 氣象報告：一句覺察＋需要／行動；★★★ 進度即時顯示 --- */
  function deepOK() { return !!S.note.trim() && S.body.length > 0 && !!(S.need || S.care); }
  function reflectStep() {
    S.phase = 'reflect';
    const chips = (list, key) => '<div class="chips">' + list.map(t => '<button class="chip' + (S[key] === t ? ' on' : '') + '" data-k="' + key + '" data-v="' + esc(t) + '">' + esc(t) + '</button>').join('') + '</div>';
    openPanel('<p class="wx-kicker">氣象報告 3／3</p><h2>寫下今天的氣象報告</h2><p class="wx-ask">' + esc(LEVEL.question) + '</p>' +
      '<input class="wx-txt" id="wxNote" maxlength="80" placeholder="用一句話留下今天的覺察" value="' + esc(S.note) + '">' +
      (MODE.extra ? '<p class="wx-ask">' + esc(LEVEL.extraQ) + '</p><input class="wx-txt" id="wxNote2" maxlength="80" placeholder="（可略過）" value="' + esc(S.note2) + '">' : '') +
      '<h4>我現在需要…</h4>' + chips(D.NEEDS, 'need') + '<h4>想為自己做一件小事</h4>' + chips(D.CARES, 'care') +
      '<ul class="wx-check" id="wxCheck"></ul>' +
      '<div class="row"><button class="abtn" id="wxPrev">上一步</button><button class="abtn go" id="wxDone">完成氣象報告</button></div>', 'sheet');
    const chk = () => { $('wxCheck').innerHTML = '<li class="t">★★★ 深度覺察</li>' + [[!!S.note.trim(), '寫下一句覺察'], [S.body.length > 0, '標出身體感受'], [!!(S.need || S.care), '選一個需要或行動']].map(([ok, t]) => '<li class="' + (ok ? 'ok' : '') + '">' + (ok ? '✓' : '○') + ' ' + t + '</li>').join(''); };
    chk();
    $('wxNote').oninput = e => { S.note = e.target.value; chk(); };
    const n2 = $('wxNote2'); if (n2) n2.oninput = e => { S.note2 = e.target.value; };
    panel.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const k = b.dataset.k, v = b.dataset.v; S[k] = S[k] === v ? '' : v; panel.querySelectorAll('[data-k="' + k + '"]').forEach(x => x.classList.toggle('on', S[k] === x.dataset.v)); chk(); });
    $('wxPrev').onclick = energyStep; $('wxDone').onclick = finish;
  }

  /* --- 結算 --- */
  function record() {
    return { level_id: LEVEL.id, primary_emotion: S.primary, secondary_emotions: S.secondary.slice(), body_sensations: S.body.slice(), energy_level: S.energy,
      emotion_intensity: MODE.intensity ? S.intensity : null, personal_need: S.need, self_care_action: S.care, reflection_note: [S.note.trim(), S.note2.trim()].filter(Boolean).join('｜'), mode: MODE.id,
      task: { votes: S.votes, picks: SPOTS.list.filter(sp => sp.choice).map(sp => [sp.id, sp.choice]), tip: S.extra.tip || null, relax: S.extra.relax || null, mix: S.mix, temps: Object.keys(S.extra.temps).length ? S.extra.temps : null, battery: LEVEL.battery ? S.extra.battery : null, breaths: S.extra.breaths || null, scan: S.extra.scan || null, comfort: S.extra.tried ? { tried: S.extra.tried, fav: S.extra.fav } : null, cards: S.extra.cards || null, rx: S.extra.rx || null, pairs: SPOTS.list.filter(sp => sp.pairA).map(sp => [sp.prompt, sp.pairA, sp.pairB]) } };
  }
  function finish() {
    const got = [true, star2OK(), deepOK()], stars = got.filter(Boolean).length;
    const res = REC.save(record(), stars, LEVEL.spirit);
    if (EMBED) try { window.parent.postMessage({ type: 'mf-weather', level: LEVEL.id, stars, sec: Math.round((performance.now() - T0) / 1000), primary: S.primary, energy: S.energy, body: S.body.slice(), note: res.rec.reflection_note || '' }, location.origin === 'null' ? '*' : location.origin); } catch (e) { /* ignore */ }
    const f0 = formOf(res.ptsBefore), f1 = formOf(res.pts), up = f1 > f0;
    form = f1; if (preview < 0) setForm(form);
    S.phase = 'result'; player.act('celebrate'); chime([523, 659, 784, 1047]);
    const e = D.emo(S.primary), rec = res.rec, nxt = SP.need[f1 + 1];
    const pct = nxt == null ? 100 : (res.pts - SP.need[f1]) / (nxt - SP.need[f1]) * 100;
    openPanel('<p class="wx-kicker">第 ' + String(LEVEL.id).padStart(2, '0') + ' 關完成</p>' + stars3(stars) +
      '<ul class="wx-why">' + ['完成氣象報告', LEVEL.star2, '深度覺察'].map((t, i) => '<li class="' + (got[i] ? 'ok' : '') + '">' + '★'.repeat(i + 1) + ' ' + t + (got[i] ? ' ✓' : '') + '</li>').join('') + '</ul>' +
      (res.gained ? '<p class="wx-gain">獲得 ' + res.gained + ' 顆智慧星星 ⭐</p>' : res.before >= stars ? '<p class="small">（這一關已拿過這些星星）</p>' : '') +
      '<article class="wx-card" style="--c:' + e.color + '"><div class="t"><small>' + rec.record_date + '　' + rec.record_time + '</small><small>' + MODE.name + '模式</small></div>' +
      '<div class="big">' + e.icon + '</div><h3>今天的天氣：' + e.name + '</h3>' +
      (rec.secondary_emotions.length ? '<p>同時還有：' + rec.secondary_emotions.map(x => D.emo(x).icon + D.emo(x).name).join('、') + '</p>' : '') +
      (rec.body_sensations.length ? '<p>身體訊號：' + rec.body_sensations.map(x => D.body(x).name).join('、') + '</p>' : '') +
      '<div class="en"><span>能量 ' + rec.energy_level + '</span><i><b style="width:' + rec.energy_level + '%"></b></i></div>' +
      (rec.personal_need ? '<p>我需要：' + esc(rec.personal_need) + '</p>' : '') + (rec.self_care_action ? '<p>小小行動：' + esc(rec.self_care_action) + '</p>' : '') +
      (rec.reflection_note ? '<blockquote>' + esc(rec.reflection_note) + '</blockquote>' : '') + '</article>' +
      '<div class="wx-sp"><img src="' + SP.img + (f1 + 1) + SP.ext + '" alt="' + SP.name + '"><div><b>' + SP.name + '・' + SP.form[f1] + '（Lv.' + (f1 + 1) + '）</b>' +
      '<p class="small">成長值 ' + res.pts + (res.gained ? '（星星 +' + res.gained + '）' : '') + (res.daily ? '（今日首筆 +1）' : '') + '</p><i class="bar"><b style="width:' + pct + '%"></b></i>' +
      (nxt == null ? '<p class="small">已是最終型態</p>' : '<p class="small">再 ' + (nxt - res.pts) + ' 點成長為「' + SP.form[f1 + 1] + '」</p>') + '</div></div>' +
      (up ? '<p class="wx-up">🌱 ' + SP.nick + '長大了！變成「' + SP.form[f1] + '」</p>' : '') + chapterCard() +
      '<p class="small">' + (res.ok ? res.replaced ? '今天這一關已有紀錄，已更新該筆，沒有重複新增。' : '已保存，重新整理也不會消失。' : '儲存失敗：瀏覽器空間不足或被阻擋。') + '</p>' +
      '<div class="row"><button class="abtn" id="wxAgain">再玩一次</button><button class="abtn" id="wxDex">精靈圖鑑</button><a class="abtn" href="index.html' + (EMBED ? '?embed=1' : '') + '">關卡選單</a>' + (D.LEVELS[LEVEL.id] && D.LEVELS[LEVEL.id].ready ? '<a class="abtn go" href="play.html?lvl=' + (LEVEL.id + 1) + (EMBED ? '&embed=1' : '') + '">' + (D.LEVELS[LEVEL.id].chapter !== LEVEL.chapter ? '🛶 前往' + esc(D.CHAPTERS.find(c => c.id === D.LEVELS[LEVEL.id].chapter).area) + ' ›' : '下一關 ›') + '</a>' : '') + '</div>', 'sheet');
    $('wxAgain').onclick = () => location.reload();
    $('wxDex').onclick = () => dex(true);
    if (up) setTimeout(() => say('我長大了！謝謝你願意看見自己的天氣。', 5), 600); else say('謝謝你把今天的天氣告訴我。', 4);
  }

  /* 篇章紀念卡：篇章內每一關都完成過時出現 */
  function chapterCard() {
    const ch = D.CHAPTERS.find(c => LEVEL.id >= c.from && LEVEL.id <= c.to);
    if (!ch || D.LEVELS.slice(ch.from - 1, ch.to).some(l => REC.best(l.id) < 0)) return '';
    const cnt = {}; REC.all().filter(r => r.level_id >= ch.from && r.level_id <= ch.to).forEach(r => { cnt[r.primary_emotion] = (cnt[r.primary_emotion] || 0) + 1; });
    return '<div class="wx-chap"><small>🎴 篇章紀念卡</small><b>篇章 ' + ch.id + '・' + ch.name + '</b><p>' + D.EMO.filter(e => cnt[e.id]).map(e => e.icon + '×' + cnt[e.id]).join('　') + '</p><p class="small">你完成了這個篇章的 ' + (ch.to - ch.from + 1) + ' 關。謝謝你一路認真看見自己的天氣。</p>' + (D.LEVELS.every(l => REC.best(l.id) >= 0) ? '<p class="wx-up">🌈 27 關全部完成！你的生命氣象報告完成了。</p>' : '') + '</div>';
  }
  /* --- 精靈圖鑑（五種型態；測試預覽可切換場景裡的型態） --- */
  function dex(fromResult) {
    const pts = REC.spirit(LEVEL.spirit).pts, f = formOf(pts), back = panel.innerHTML;
    openPanel('<h2>🌱 ' + SP.name + '・成長圖鑑</h2><p class="small">成長值 ' + pts + '。每拿到一顆新星星 +1，每天第一筆氣象紀錄 +1。任何天氣都一樣算。</p>' +
      '<div class="wx-dex">' + SP.form.map((n, i) => '<button class="' + (i <= f ? 'got' : 'lock') + (preview === i ? ' pv' : '') + '" data-f="' + i + '"><img src="' + SP.img + (i + 1) + SP.ext + '" alt=""><b>Lv.' + (i + 1) + ' ' + n + '</b><small>' + (i <= f ? '已解鎖' : '成長值 ' + SP.need[i]) + '</small></button>').join('') + '</div>' +
      '<p class="small">測試用：點任一型態可在島上預覽（不影響成長值）。</p><div class="row"><button class="abtn" id="wxPvOff">恢復目前型態</button><button class="abtn go" id="wxDexX">關閉</button></div>', 'sheet');
    panel.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { preview = +b.dataset.f; setForm(preview); dex(fromResult); });
    $('wxPvOff').onclick = () => { preview = -1; setForm(form); dex(fromResult); };
    $('wxDexX').onclick = () => { if (fromResult) { panel.innerHTML = back; rebindResult(); } else closePanel(); };
  }
  function rebindResult() { $('wxAgain').onclick = () => location.reload(); $('wxDex').onclick = () => dex(true); }
  $('aDex').onclick = () => { if (S.phase === 'explore' || S.phase === 'intro') dex(false); };

  /* ===== 點地面走過去（長輩、單手也好操作）：輕點雲朵、光圈或望遠鏡附近，背包客自動走過去 ===== */
  let goal = null, downAt = null;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  const cv = renderer.domElement;
  stage.addEventListener('pointerdown', e => { if (e.target !== cv) return; downAt = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  stage.addEventListener('pointerup', e => {
    if (!downAt || S.phase !== 'explore') return; const m = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y), dt = performance.now() - downAt.t; downAt = null;
    if (m > 10 || dt > 400) return;
    const r = cv.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera);
    let tgt = null;
    isle.clouds.forEach(c => { if (!tgt && ray.intersectObject(c.grp, true).length) tgt = { x: c.x, z: c.z }; });
    SPOTS.list.forEach(c => { if (!tgt && c.kind !== 'hidden' && ray.intersectObject(c.g, true).length) tgt = { x: c.x, z: c.z }; });
    if (!tgt && ray.ray.intersectPlane(plane, hit) && Math.hypot(hit.x, hit.z) < isle.R) {
      tgt = { x: hit.x, z: hit.z };
      isle.clouds.concat(SPOTS.list).forEach(c => { if (Math.hypot(hit.x - c.x, hit.z - c.z) < 1.0) tgt = { x: c.x, z: c.z }; });
      if (Math.hypot(hit.x - isle.tel.x, hit.z - isle.tel.z) < 1.3) tgt = { x: isle.tel.x, z: isle.tel.z + 0.9, tel: true };
    }
    if (tgt) { goal = tgt; marker.position.set(tgt.x, 0.05, tgt.z); marker.visible = true; }
  });
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.24, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false }));
  marker.rotation.x = -Math.PI / 2; marker.visible = false; scene.add(marker);

  /* ===== 主迴圈 ===== */
  let last = performance.now(), T0 = performance.now(), ready = false;
  const actBtn = () => input.actions.buttons.action && input.actions.buttons.action.el;
  const v3 = new THREE.Vector3();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.05), t = now / 1000; last = now;
    const s = input.sample(dt);
    cam.yaw -= s.cameraDelta * 0.006;
    const act = s.actions.some(a => (a.type || a) === 'action'); s.actions = s.actions.filter(a => (a.type || a) !== 'action');
    if (S.phase !== 'explore') { s.moveX = s.moveY = s.mag = 0; s.sprint = false; s.actions.length = 0; goal = null; marker.visible = false; }
    if (s.mag > 0.05) { goal = null; marker.visible = false; }
    else if (goal) {
      const dx = goal.x - C.pos.x, dz = goal.z - C.pos.z, dd = Math.hypot(dx, dz);
      if (dd < 0.3) { goal = null; marker.visible = false; }
      else { const ux = dx / dd, uz = dz / dd, fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw); s.moveY = ux * fx + uz * fz; s.moveX = ux * -fz + uz * fx; s.mag = Math.min(1, dd * 1.5 + 0.3); }
    }
    player.update(dt, cam.yaw, s);
    /* 附近的目標：雲朵觀測圈或望遠鏡 */
    let near = null, best = 1e9;
    isle.clouds.concat(SPOTS.list).forEach(c => { const dd = Math.hypot(C.pos.x - c.x, C.pos.z - c.z); if (dd < (c.kind === 'drift' ? 1.0 : 0.85) && dd < best) { best = dd; near = c; } });
    if (Math.hypot(C.pos.x - isle.tel.x, C.pos.z - isle.tel.z) < 1.35) near = 'tel';
    const isCloud = near && near !== 'tel' && !near.kind;
    if (S.phase === 'explore' && panel.hidden) {
      if (near !== S.near) { S.near = near; if (!near) card.classList.remove('on');
        if (isCloud) { if (TASK === 'jar') jarCard(near); else if (!near.seen) observe(near); }
        else if (near && near !== 'tel') onSpot(near, false); }
      if (act && near) near === 'tel' ? telescope() : isCloud ? (TASK === 'jar' ? bottle(near) : observe(near)) : onSpot(near, true);
    }
    SPOTS.update(t, dt, C.pos.x, C.pos.z);
    const ab = actBtn();
    if (ab) { const ic = ab.querySelector('.mfc-btn-ic'), lb = ab.querySelector('.mfc-btn-lb'), lab = near === 'tel' ? '望遠鏡' : isCloud ? (TASK === 'jar' ? '裝瓶' : '觀測') : near ? '調查' : '觀測';
      if (lb.textContent !== lab) { lb.textContent = lab; ic.textContent = '🔭'; ab.setAttribute('aria-label', lab); }
      ab.classList.toggle('ready', !!near); ab.classList.toggle('dim', !near); ab.classList.remove('mode-grab'); }
    /* 精靈跟隨（在背包客左後方，輕輕浮動） */
    const side = new THREE.Vector3(-Math.sin(C.yaw) * 1.1 + Math.cos(C.yaw) * 0.45, 0, -Math.cos(C.yaw) * 1.1 - Math.sin(C.yaw) * 0.45);   // 跟在背包客身後（稍微偏一側，不會正好被擋住）
    spPos.lerp(v3.set(C.pos.x + side.x, 0, C.pos.z + side.z), 1 - Math.exp(-3 * dt));
    /* 精靈在地上走路：腳貼地面；移動時小步跳動＋左右搖擺，停下時輕輕呼吸 */
    const h = spirit.userData.h || 0.5, spd = Math.hypot(spPos.x - spPrev.x, spPos.z - spPrev.z) / Math.max(dt, 1e-3); spPrev.copy(spPos);
    spWalk += ((spd > 0.15 ? 1 : 0) - spWalk) * (1 - Math.exp(-8 * dt)); spPhase += dt * (6 + Math.min(spd, 3) * 3);
    const step = Math.abs(Math.sin(spPhase)), breathe = 1 + Math.sin(t * 2) * 0.02 * (1 - spWalk);
    spirit.position.set(spPos.x, step * 0.05 * h * spWalk, spPos.z);
    spMat.rotation = Math.sin(spPhase) * 0.09 * spWalk;
    spirit.scale.y = h * breathe * (1 - (1 - step) * 0.04 * spWalk);
    spShadow.position.set(spPos.x, 0.03, spPos.z); spShadow.scale.setScalar(h * (1 - step * 0.15 * spWalk));
    if (bubT > 0) { bubT -= dt; v3.copy(spirit.position); v3.y += h + 0.15; v3.project(camera); bub.style.left = ((v3.x + 1) / 2 * innerWidth) + 'px'; bub.style.top = ((1 - v3.y) / 2 * innerHeight) + 'px'; if (bubT <= 0) bub.classList.remove('on'); }
    isle.update(t, dt, C.pos.x, C.pos.z);
    if (toastT > 0 && (toastT -= dt) <= 0) toastEl.classList.remove('on');
    updateCamera(dt);
    renderer.render(scene, camera);
  }
  function start() { ready = true; boot.classList.add('done'); intro(); quest(); }
  if (AI.length) { player.object.visible = false; applyChar(() => { player.object.visible = true; start(); }); } else start();
  controls(false);
  requestAnimationFrame(frame);
  window.__wx = { S, isle, SPOTS, star2OK, progress, player, C, REC, get ready() { return ready; }, observe, telescope, finish };
})();
