/*!
 * world-garden — 生活技能 2「種植」小示意：雲嶺梯田第 1～6 層各 3 格、第 7～8 層果園各 2 格（第 1 層是 0～2，其他接在最後 23～41，舊存檔的順序不變）＋溫室 12 格（1、2 育苗台、3、4 雨林濕地床、5、6 多肉砂床、7、8 蘭花牆、9、10 大花盆、11、12 圓頂樹穴）＋森林高台 8 格（world-forest.js：1～3 果園、4、5 葡萄棚架、6～8 樹蔭花圃）（2026-12-27）
 *   只有 GM（網址 gm=1）看得到；規則與資料在 character/garden-data.js（MFGarden）。
 *   個人花園：每位玩家只有自己的一份，不同步給其他玩家（多人連線時也不送出）。紀錄存在玩家帳號 p.garden（主畫面 __mfBag.garden，同步雲端）；直接開 3D 學院頁時改存這台裝置，不扣智慧幣。
 *   沒靠近就不佔記憶體：梯田 150 公尺內才建，森林高台 150 公尺內才建，溫室跟著室內一起建立與釋放（life）。
 *   MFWorld.garden.use()：技能「種植」按下時由 world-skills.js 呼叫；植物模型沿用圖鑑植物（E.young：1 還沒開花、2 還沒結果）。
 */
(function (w) {
  "use strict";
  var MW = w.MFWorld, G = w.MFGarden, d = w.document; if (!MW || !G || new URLSearchParams(location.search).get("gm") !== "1") return;
  var A = MW.garden = {}, KEY = "mf-garden-demo-v1", BK = w.MFCHAR_BOOKS, C = Math.cos, S = Math.sin;
  if (BK && BK.life && !BK.books[1][2]) { BK.books[1][2] = "gardening"; BK.life.gardening = { act: "garden", name: "種植", brief: "到養生村的園圃播種、澆水、施肥。先看看植物缺什麼，再照顧它。", icon: ((d.currentScript && d.currentScript.src) || "").replace(/world\/js\/.*$/, "") + "character/skills/life/gardening.svg?v=1" }; }
  var SPOT = ["terrace", "terrace", "terrace", "nursery", "nursery", "rain", "rain", "dry", "dry", "wall", "wall", "pot", "pot", "dome", "dome", "grove", "grove", "grove", "vine", "vine", "glade", "glade", "glade", "terrace", "terrace", "terrace", "terrace2", "terrace2", "terrace2", "terrace2", "terrace2", "terrace2", "terrace3", "terrace3", "terrace3", "terrace3", "terrace3", "terrace3", "orchard", "orchard", "orchard", "orchard", "dome", "dome", "dome", "dome"], GH = 3, FO = 15, TE = 23, HT = 42, N = SPOT.length, st = load(), beds = new Array(N), T, W, open = -1, tab = "now", sub = "env", pend = null, was = true, geoCache = {}, fly = [], page = 0;
  function host() { try { var B = w.parent !== w && w.parent.__mfBag; return B && B.garden && B.garden.get && B.garden.get() ? B.garden : null; } catch (e) { return null; } }
  /** 紀錄：{ t 上次時間, beds[46], own 永久用品數量, m 每種種成幾次 }；帳號裡還沒有時，接手這台裝置的試玩紀錄 */
  function load() {
    var H = host(), v = null, o = H && H.get(); try { v = JSON.parse(o && o.data || localStorage.getItem(KEY)); } catch (e) {} if (!v || !v.beds) v = { t: Date.now(), beds: [] };
    v.own = v.own || {}; v.m = v.m || {}; for (var i = 0; i < N; i++) { v.beds[i] = v.beds[i] || null; if (v.beds[i]) { v.beds[i].at = SPOT[i]; v.beds[i].cost = +v.beds[i].cost || 0; G.upgrade(v.beds[i]); } } v.beds.length = N; return v;
  }
  function tick(h) { st.beds.forEach(function (s) { if (s) G.step(s, h, true); }); }
  /** 把時間推進到現在；沒有操作時不用存檔，下次載入會從 st.t 重算出一樣的結果 */
  function advance() { var n = Date.now(); if (n > st.t) tick((n - st.t) / 36e5); st.t = n; }
  function save() { advance(); var j = JSON.stringify(st), H = host(); if (H) H.set(j); else try { localStorage.setItem(KEY, j); } catch (e) {} }
  function coins() { var H = host(); return H ? H.get().coins : null; }
  /** 付錢：成功 true；不夠會說還差多少。直接開 3D 學院頁（沒有主畫面）時不扣錢 */
  function pay(cost, text) { var H = host(), c; if (!H || !cost) return true; c = H.get().coins; if (c < cost) { say("智慧幣不夠，還差 " + (cost - c) + "。"); return false; } return H.pay(cost, text) != null; }
  /** 永久用品（補光燈、噴霧器、遮陽網）：還有沒在用的就不用再買 */
  function spare(id) { return (st.own[id] || 0) - st.beds.filter(function (s) { return s && s[id]; }).length; }
  var KEEP = { shade: 1, lamp: 1, mist: 1 };
  /** 快轉：一小時一小時算，回報這段時間長了多少、哪些需求拖慢了它、接下來要做什麼 */
  function skip(h) {
    var s = st.beds[open], a = s ? G.progress(s).all : 0, slow = {}, i, t = h === 24 ? "過了 1 天" : "過了 6 小時"; for (i = 0; i < h; i++) { if (s) todo(s).filter(function (n) { return n.key !== "soon"; }).forEach(function (n) { slow[n.name] = (slow[n.name] || 0) + 1; }); tick(1); } if (!s) return t + "。";
    if (G.done(s)) return t + "，長成了！按「收成」拿獎勵。"; if (G.ready(s)) return t + "，幼苗長好了。按「移植」搬到別的格子，才會繼續長。";
    var up = Math.round((G.progress(s).all - a) * 100), w1 = Object.keys(slow).sort(function (x, y) { return slow[y] - slow[x]; }).slice(0, 2).map(function (k) { return k + " " + slow[k] + " 小時"; });
    return t + "，長了 " + up + "%。" + (w1.length ? "其中" + w1.join("、") + "，所以變慢。先照顧再快轉。" : "照顧得很好！");
  }
  /** 格子的名字：梯田第 1 格、溫室 1 號格 */
  function ter(i) { return i < GH || i >= TE && i < HT; }      // HT 起是後來加的圓頂樹穴 13～16 號格（接在最後面，之前的紀錄才不會跑掉）
  function bedName(i) { return ter(i) ? "梯田 " + (i < GH ? i + 1 : i - TE + 4) + " 號格" : i >= HT ? "溫室 " + (i - HT + 13) + " 號格" : i >= FO ? "高台 " + (i - FO + 1) + " 號格" : "溫室 " + (i - 2) + " 號格"; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  /* ───────── 3D：木框園圃、土、植物 ───────── */
  function mat(c, r) { return new T.MeshStandardMaterial({ color: new T.Color(c).convertSRGBToLinear(), roughness: r == null ? 0.9 : r }); }
  function box(p, m, x, y, z, a, b, c, ry) { var q = new T.Mesh(new T.BoxGeometry(a, b, c), m); q.position.set(x, y, z); if (ry) q.rotation.y = ry; q.castShadow = q.receiveShadow = true; p.add(q); return q; }
  function wood(seed) { return mat(["#8f7a62", "#9c876e", "#85705a", "#a6927a"][seed % 4]); }
  /** 第 t 層（t＝0～7；6、7 是果園，每層 2 格）：格子編號從哪裡開始、位置 */
  function first(t) { return t > 5 ? TE + 15 + (t - 6) * 2 : t ? TE + (t - 1) * 3 : 0; }
  function tier(t) { var q = W.ctx.garden15, r = q.r - t * q.step; return { x: q.x, z: q.z, r: r, y: q.ys[t], a: Math.PI / 2 - q.off / r }; }
  function build(t) {
    var tree = t > 5, nb = tree ? 2 : 3, bx = function (k) { return tree ? -2.3 + k * 4.6 : -3.5 + k * 3.5; }, q = tier(t), n0 = first(t), solid = [], circ = [], root = new T.Group(); root.name = "Garden"; root.position.set(q.x + C(q.a) * q.r, q.y, q.z + S(q.a) * q.r); root.rotation.y = Math.PI / 2 - q.a; W.scene.add(root);
    var part = function (geo, x, y, z) { geo.translate(x, y, z); solid.push(geo); };
    // 直接種在田土裡（2026-12-27 使用者決定，不用木盆）：每格是一塊翻鬆、微微隆起的土畦，四角小木樁、前面一塊編號木牌
    var i, j; for (i = 0; i < nb; i++) {
      var g = new T.Group(); g.position.set(bx(i), 0, -0.1); root.add(g); var LX = tree ? 2.5 : 2.8, LZ = tree ? 2.5 : 2.1;
      var sg = new T.PlaneGeometry(LX, LZ, 32, 26), P = sg.attributes.position; sg.rotateX(-Math.PI / 2);
      for (j = 0; j < P.count; j++) { var px = P.getX(j), pz = P.getZ(j), ed = Math.max(0, Math.min(1, tree ? (1.2 - Math.hypot(px, pz)) / 0.5 : Math.min(LX / 2 - Math.abs(px), LZ / 2 - Math.abs(pz)) / 0.28)); ed = ed * ed * (3 - 2 * ed); P.setY(j, -0.04 + ed * (0.2 + C(tree ? Math.hypot(px, pz) * 8 : pz * 9) * 0.035 + S(px * 23 + j) * 0.012 + S(pz * 31 + px * 17) * 0.01)); } sg.computeVertexNormals();
      var soil = new T.Mesh(sg, mat("#6a4a32", 1)); soil.receiveShadow = true; g.add(soil);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (u) { part(new T.CylinderGeometry(0.035, 0.045, 0.42, 8), g.position.x + u[0] * 1.36, 0.17, g.position.z + u[1] * 1.0); }); if (tree) part(new T.CylinderGeometry(0.03, 0.04, 1.3, 8), g.position.x + 0.42, 0.62, g.position.z + 0.1); /* 果樹旁邊的支柱 */ part(new T.BoxGeometry(0.05, 0.4, 0.03), g.position.x - 0.98, 0.16, g.position.z + 0.975);
      var net = new T.Group(); net.visible = false; g.add(net); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (u) { box(net, wood(3), u[0] * 1.3, 0.95, u[1] * 0.95, 0.07, 2.1, 0.07); });
      var cl = new T.Mesh(new T.PlaneGeometry(2.9, 2.2, 8, 6), new T.MeshLambertMaterial({ color: 0x2f4a3a, transparent: true, opacity: 0.55, side: T.DoubleSide, depthWrite: false })), cp = cl.geometry.attributes.position; cl.geometry.rotateX(-Math.PI / 2); for (j = 0; j < cp.count; j++) cp.setY(j, -0.12 * C(cp.getX(j) / 1.45 * 1.57) * C(cp.getZ(j) / 1.1 * 1.57)); cl.geometry.computeVertexNormals(); cl.position.y = 2.02; cl.castShadow = true; net.add(cl);
      var wp = new T.Vector3(0, 0, 0); beds[n0 + i] = { root: root, g: g, soil: soil, net: net, sy: 0.15, k0: 1, nmax: tree ? 1 : 9, th: tree ? 2.75 : 1.95, sd: tree ? 2.35 : 1.75, cd: tree ? 7.4 : 6, lz: 1, im: null, sig: "", wp: wp, tag: null, tone: [[0.21, 0.125, 0.075], [0.06, 0.034, 0.02]] };
      var yaw = root.rotation.y; (tree ? [0] : [-0.8, 0, 0.8]).forEach(function (x) { var X = g.position.x + x, Z = g.position.z; circ.push({ x: root.position.x + X * C(yaw) + Z * S(yaw), z: root.position.z - X * S(yaw) + Z * C(yaw), r: tree ? 1.1 : 0.8, base: q.y - 1, top: q.y + 1.1 }); });
    }
    var pegs = new T.Mesh(MW.forest.merge(T, solid), wood(1)); pegs.castShadow = true; root.add(pegs);      // 一層的木樁、牌柱合成一個，編號牌合成一張圖：一層只多畫 2 次
    root.add(plates([0, 1, 2].slice(0, nb).map(function (k) { return [n0 < TE ? k + 1 : n0 + k - TE + 4, bx(k) - 0.98, 0.34, 0.9]; })));
    circ.forEach(function (o) { W.phys.circles.push(o); }); if (!t) sign(root); var cn = can(root, [tree ? -4.0 : -5.0, 0.03, 1.75]); for (i = 0; i < nb; i++) { var bd = beds[n0 + i]; bd.can = cn; bd.circ = i ? null : circ; dev(bd, 0.4, 1.3); } placed(n0, n0 + nb);
  }
  /** 一排編號牌：[[數字, x, y, z]…]，共用一張貼圖、一次繪製 */
  function plates(L) {
    var cv = d.createElement("canvas"), x = cv.getContext("2d"), P = [], U = [], I = []; cv.width = 128 * 4; cv.height = 128; L.forEach(function (q, k) { x.save(); x.translate(k * 128, 0); x.fillStyle = "#fff6df"; x.fillRect(0, 0, 128, 128); x.strokeStyle = "#5a8f4e"; x.lineWidth = 10; x.strokeRect(5, 5, 118, 118); x.fillStyle = "#4a3a28"; x.font = "bold " + (q[0] > 9 ? 74 : 88) + "px sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(q[0], 64, 70); x.restore();
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c) { P.push(q[1] + c[0] * 0.13, q[2] + c[1] * 0.13, q[3]); U.push((k + (c[0] + 1) / 2) / 4, (c[1] + 1) / 2); }); I.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3); });
    var g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); var tx = new T.CanvasTexture(cv); tx.encoding = T.sRGBEncoding; return new T.Mesh(g, new T.MeshLambertMaterial({ map: tx, side: T.DoubleSide }));
  }
  /** 編號小牌 */
  function plate(n) { var cv = d.createElement("canvas"); cv.width = cv.height = 128; var x = cv.getContext("2d"); x.fillStyle = "#fff6df"; x.fillRect(0, 0, 128, 128); x.strokeStyle = "#5a8f4e"; x.lineWidth = 10; x.strokeRect(5, 5, 118, 118); x.fillStyle = "#4a3a28"; x.font = "bold " + (n > 9 ? 74 : 88) + "px sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(n, 64, 70); var tx = new T.CanvasTexture(cv); tx.encoding = T.sRGBEncoding; return new T.Mesh(new T.PlaneGeometry(0.26, 0.26), new T.MeshLambertMaterial({ map: tx, side: T.DoubleSide })); }
  /** 溫室的種植格：每一格自己一個 root（位置、朝向由 world-greenhouse.js 決定，正面朝走道）
   *  LX／LZ／H 外框；k 植株放大；n 最多幾株；sd 站的距離、cd 鏡頭距離；tone 土的顏色（乾、濕）；lh 補光燈高度；cn 澆水壺位置；hide 平常不顯示澆水壺 */
  var KIND = {
    nursery: { LX: 2.5, LZ: 0.84, H: 0.2, k: 0.72, n: 9, lz: 0.42, sd: 1.5, cd: 4.6, lh: 1.0, tag: 0.95, hide: 1, frame: "#c9ae84" },
    rain: { LX: 2.3, LZ: 1.7, H: 0.5, k: 1, n: 9, lz: 0.85, sd: 1.5, cd: 4.6, lh: 1.35, tag: 1.75, cn: [1.35, 0.06, 1.05], post: "#b8975f", frame: "#d8bd90" },
    dry: { LX: 2.1, LZ: 1.35, H: 0.36, k: 1, n: 9, lz: 0.7, sd: 1.75, cd: 4.8, lh: 1.3, tag: 1.5, cn: [1.3, 0, 0.85], post: "#cfae7c", frame: "#e2c79a", tone: [[0.62, 0.45, 0.24], [0.30, 0.20, 0.10]] },
    wall: { LX: 1.8, LZ: 0.46, H: 0.24, k: 0.9, n: 2, lz: 0.2, sd: 1.9, cd: 4.6, lh: 1.25, tag: 1.35, hide: 1, frame: "#b98f5c", tone: [[0.24, 0.13, 0.07], [0.09, 0.05, 0.03]] },
    pot: { round: 0.62, LX: 1.2, LZ: 1.2, H: 0.72, k: 1.25, n: 1, lz: 0.4, sd: 1.75, cd: 5, lh: 2.3, tag: 2.1, cn: [1.05, 0, 0.7], frame: "#6f9c94" },
    dome: { round: 1.12, low: 1, LX: 2.2, LZ: 2.2, H: 0.16, k: 1, n: 1, lz: 0.5, sd: 2.75, cd: 7, lh: 3, tag: 2.5, cn: [1.35, 0.05, 0.6], frame: "#e4dccb" },
    grove: { round: 1.12, low: 1, out: 1, LX: 2.2, LZ: 2.2, H: 0.2, k: 1.05, n: 1, lz: 0.5, sd: 2.9, cd: 7.4, lh: 3, tag: 2.6, cn: [1.5, 0, 0.8], frame: "#b3a893" },
    vine: { trellis: 1, out: 1, LX: 2.7, LZ: 0.95, H: 0.3, k: 1.12, n: 1, lz: 0.4, sd: 2.3, cd: 6.2, lh: 2, tag: 2.15, cn: [1.7, 0, 0.55], post: "#8a6d4c", frame: "#a98a62" },
    glade: { out: 1, LX: 2.5, LZ: 1.6, H: 0.34, k: 1, n: 9, lz: 0.8, sd: 1.9, cd: 5, lh: 1.3, tag: 1.55, cn: [1.6, 0, 0.8], post: "#7d6247", frame: "#a08361" }
  };
  function indoor(p, n, base) {
    if (typeof base !== "number" || base < FO) base = GH; var D = KIND[p.at], rt = new T.Group(), g = new T.Group(), LX = D.LX, LZ = D.LZ, H = D.H, m = mat(D.frame, D.round ? 0.5 : 0.85), j, sg, q; rt.name = "GardenIn"; rt.position.set(p.x, p.y, p.z); rt.rotation.y = p.yaw; W.scene.add(rt); rt.add(g);
    if (D.round) { q = D.low ? [[D.round + 0.14, -0.05], [D.round + 0.16, H], [D.round, H + 0.03], [D.round - 0.03, H - 0.08]] : [[0.36, 0], [0.42, 0.03], [D.round, H - 0.12], [D.round + 0.05, H - 0.08], [D.round + 0.05, H], [D.round - 0.04, H], [D.round - 0.06, H - 0.1]]; j = new T.Mesh(new T.LatheGeometry(q.map(function (v) { return new T.Vector2(v[0], v[1]); }), 40), m); m.side = T.DoubleSide; j.castShadow = j.receiveShadow = true; g.add(j); sg = new T.CircleGeometry(D.round - 0.03, 40); }
    else { [-1, 1].forEach(function (s) { box(g, m, 0, H / 2, s * LZ / 2, LX + 0.1, H, 0.09); box(g, m, s * LX / 2, H / 2, 0, 0.09, H, LZ - 0.08); if (D.post) [-1, 1].forEach(function (u) { box(g, mat(D.post), s * LX / 2, H / 2 + 0.05, u * LZ / 2, 0.16, H + 0.1, 0.16); }); }); if (p.at === "wall") box(g, m, 0, 0.02, 0, LX, 0.05, LZ); sg = new T.PlaneGeometry(LX - 0.08, LZ - 0.08, 22, 12); }
    sg.rotateX(-Math.PI / 2); var P = sg.attributes.position; for (j = 0; j < P.count; j++) P.setY(j, H - 0.05 + S(P.getX(j) * 23 + j) * 0.012 + S(P.getZ(j) * 31 + P.getX(j) * 17) * 0.01); sg.computeVertexNormals();
    var soil = new T.Mesh(sg, mat("#6a4a32", 1)); soil.receiveShadow = true; g.add(soil);
    var pl = plate(n + 1); if (D.round) { pl.position.set(-D.round * 0.62, H + 0.16, D.round * 0.62); box(g, wood(1), pl.position.x, H - 0.06, pl.position.z - 0.02, 0.04, 0.4, 0.03); } else { pl.position.set(-LX / 2 + 0.24, D.hide ? H / 2 - 0.02 : Math.min(0.3, H * 0.55), LZ / 2 + 0.056); if (D.hide) pl.scale.setScalar(0.72); } g.add(pl);
    var b = { root: rt, g: g, soil: soil, net: new T.Group(), sy: H - 0.05, k0: D.k, nmax: D.n, lz: D.lz, D: D, tone: D.tone, inside: true, im: null, sig: "", wp: new T.Vector3(), tag: null };
    b.can = can(rt, D.cn || [LX / 2 - 0.2, H, 0.02]); if (D.hide) { b.can.scale.setScalar(0.6); b.can.visible = false; } dev(b, H, D.lh); beds[n + base] = b;
    if (D.out) box(g, mat("#8f8674"), 0, -0.25, 0, D.round ? 1.5 : LX - 0.1, 0.5, D.round ? 1.5 : LZ - 0.1);      // 地面不平時不會懸空
    if (D.trellis) { b.fr = new T.Group(); b.fr.position.y = b.sy; b.fr.scale.setScalar(D.k); g.add(b.fr); [-1.15, 1.15].forEach(function (x) { box(b.fr, mat("#9a8060"), x, 0.82, 0, 0.1, 1.86, 0.1); }); box(b.fr, mat("#9a8060"), 0, 1.62, 0, 2.4, 0.055, 0.055); box(b.fr, mat("#9a8060"), 0, 1.08, 0, 2.3, 0.03, 0.03); }
  }
  /** 建好之後：算世界座標、掛標籤、把植物畫上去 */
  function placed(a, z) { W.phys._cc = W.phys._pn = null; for (var i = a; i < z; i++) { var b = beds[i]; b.root.updateMatrixWorld(true); b.g.getWorldPosition(b.wp); mkTag(b, i); } draw(); }
  /** 離開後釋放 a～z 格：模型、貼圖、標籤、碰撞；沒有別格在用的植物造型也放掉 */
  function release(a, z) {
    if (open >= a && open < z) hide(); var roots = [], i, k, used;
    for (i = a; i < z; i++) { var b = beds[i]; if (!b) continue; if (b.im) { b.g.remove(b.im); b.im.dispose(); } b.tag.remove(); if (b.circ) W.phys.circles = W.phys.circles.filter(function (o) { return b.circ.indexOf(o) < 0; }); if (roots.indexOf(b.root) < 0) roots.push(b.root); delete beds[i]; }
    fly = fly.filter(function (f) { return roots.indexOf(f.m.parent) < 0; }); cans = cans.filter(function (q) { return roots.indexOf(q.parent) < 0; });
    roots.forEach(function (R) { R.parent.remove(R); R.traverse(function (m) { if (m.geometry && m.geometry !== dropG) m.geometry.dispose(); if (m.material && !(dropM && (m.material === dropM.water || m.material === dropM.feed || m.material === dropM.soap))) { if (m.material.map) m.material.map.dispose(); m.material.dispose(); } }); });
    used = beds.map(function (b) { return b.im && b.im.geometry; }); for (k in geoCache) if (used.indexOf(geoCache[k]) < 0) { geoCache[k].dispose(); delete geoCache[k]; } W.phys._cc = W.phys._pn = null;
  }
  /** 人在哪裡就建哪裡：梯田 150 公尺內、森林高台 150 公尺內、溫室跟著室內 */
  function life(p) {
    var q = tier(0), e = Math.hypot(q.x + C(q.a) * q.r - p.x, q.z + S(q.a) * q.r - p.z), H = MW.greenhouse, on = H && H.alive() && H.plots, t;
    if (!beds[0] && e < 150) for (t = 0; t < 8; t++) build(t); else if (beds[0] && e > 180) { release(0, GH); release(TE, HT); }
    if (!beds[3] && on) { H.plots.forEach(function (q, n) { indoor(q, n, n < FO - GH ? GH : HT - FO + GH); }); placed(GH, FO); placed(HT, N); } else if (beds[3] && !on) { release(GH, FO); release(HT, N); }
    var O = MW.forest; if (!O || !W.ctx.pcgLandY) return; e = Math.hypot(O.x - p.x, O.z - p.z);
    if (!beds[FO] && e < 150) { O.build(W); O.plots.forEach(function (q, n) { indoor(q, n, FO); }); placed(FO, TE); } else if (beds[FO] && e > 180) { release(FO, TE); O.free(W); }
  }
  /** 補光燈（桿＋粉白燈條）與噴霧器（小水霧機）：打開時才出現 */
  function dev(b, H, h) {
    var L = b.lampG = new T.Group(), M = b.mistG = new T.Group(), w1 = mat("#eef0ea", 0.4); L.visible = M.visible = false; b.g.add(L); b.g.add(M);
    [-1.12, 1.12].forEach(function (x) { box(L, w1, x, H + h / 2, 0, 0.045, h, 0.045); }); box(L, w1, 0, H + h, 0, 2.3, 0.06, 0.24); var gl = new T.Mesh(new T.BoxGeometry(2.1, 0.03, 0.16), new T.MeshBasicMaterial({ color: 0xffd3f3, toneMapped: false })); gl.position.set(0, H + h - 0.045, 0); L.add(gl);
    var body = new T.Mesh(new T.CylinderGeometry(0.11, 0.14, 0.3, 16), mat("#8fc6cf", 0.35)); var MX = b.mx = b.D && b.D.round ? b.D.round - 0.16 : b.D ? b.D.LX / 2 - 0.2 : 1.0; body.position.set(MX, b.sy + 0.15, b.lz * 0.5); M.add(body); var cv = d.createElement("canvas"); cv.width = cv.height = 64; var q = cv.getContext("2d"), gr = q.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(255,255,255,.55)"); gr.addColorStop(1, "rgba(255,255,255,0)"); q.fillStyle = gr; q.fillRect(0, 0, 64, 64); var tx = new T.CanvasTexture(cv);
    b.puffs = []; for (var i = 0; i < 6; i++) { var sp = new T.Sprite(new T.SpriteMaterial({ map: tx, transparent: true, depthWrite: false })); sp.userData.o = i / 6; M.add(sp); b.puffs.push(sp); }
  }
  function sign(root) {
    var cv = d.createElement("canvas"); cv.width = 512; cv.height = 160; var x = cv.getContext("2d"); x.fillStyle = "#8a6f52"; x.fillRect(0, 0, 512, 160); x.strokeStyle = "rgba(90,56,28,.35)"; x.lineWidth = 3; [38, 80, 122].forEach(function (y) { x.beginPath(); x.moveTo(0, y); x.lineTo(512, y + 3); x.stroke(); });
    x.fillStyle = "#fff7e2"; x.font = "bold 96px sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("雲嶺梯田", 256, 84); var tx = new T.CanvasTexture(cv); tx.encoding = T.sRGBEncoding;
    var SX = -5.3; [-0.95, 0.95].forEach(function (u) { box(root, wood(2), SX + u, 0.9, -1.3, 0.1, 2.4, 0.1); }); box(root, wood(0), SX, 1.9, -1.31, 2.3, 0.74, 0.07); var p = new T.Mesh(new T.PlaneGeometry(2.2, 0.66), new T.MeshLambertMaterial({ map: tx })); p.position.set(SX, 1.9, -1.26); root.add(p);
  }
  function can(root, home) { var canG;      // 澆水壺：平常放在地上，澆水時飛到植物上方
    canG = new T.Group(); var m = mat("#6fb3a8", 0.45), b = new T.Mesh(new T.CylinderGeometry(0.17, 0.2, 0.34, 18), m); b.position.y = 0.17; canG.add(b); var sp = new T.Mesh(new T.CylinderGeometry(0.03, 0.045, 0.42, 10), m); sp.position.set(0.3, 0.24, 0); sp.rotation.z = -0.95; canG.add(sp); var ro = new T.Mesh(new T.CylinderGeometry(0.085, 0.035, 0.07, 14), m); ro.position.set(0.48, 0.37, 0); ro.rotation.z = -0.95; canG.add(ro); var h = new T.Mesh(new T.TorusGeometry(0.15, 0.02, 8, 20, 3.5), m); h.position.set(-0.13, 0.27, 0); h.rotation.z = 0.9; canG.add(h); canG.updateMatrixWorld(true); var gs = canG.children.map(function (o) { return o.geometry.applyMatrix4(o.matrix); }); canG = new T.Group(); canG.add(new T.Mesh(MW.forest.merge(T, gs), m));      // 五個零件合成一個，少畫 4 次
    canG.traverse(function (o) { if (o.isMesh) o.castShadow = true; }); canG.scale.setScalar(0.95); canG.userData.home = home; canG.position.fromArray(home); root.add(canG); cans.push(canG); return canG;
  }
  var cans = [], dropM, dropG;
  function drops(b, what) {      // 水滴／肥料顆粒
    dropG = dropG || new T.SphereGeometry(1, 8, 6); dropM = dropM || { water: new T.MeshBasicMaterial({ color: 0x9fdcff }), feed: new T.MeshLambertMaterial({ color: 0xe9c46a }), soap: new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 }) };
    for (var i = 0; i < 46; i++) { var m = new T.Mesh(dropG, dropM[what]); m.scale.setScalar(what === "water" ? 0.018 : 0.024); m.visible = false; var p = b.g.position; m.position.set(p.x + (Math.random() - 0.5) * (what === "water" ? 0.5 : 1.8), 1.43 + b.sy + Math.random() * 0.15, p.z + (Math.random() - 0.5) * (what === "water" ? 0.4 : 1.1) * b.lz); b.root.add(m); fly.push({ m: m, y: b.sy + 0.13, t: -0.35 - i * 0.028, v: 0 }); }
    if (what === "water") b.can.visible = true, b.can.userData.t = 0, b.can.userData.b = b;
  }
  /* 植物外觀：同一種植物依階段換幾何（種籽＝小土堆、發芽＝兩片子葉、幼苗＝還沒開花的小株…） */
  function sprout() { if (geoCache.sprout) return geoCache.sprout; var K = MW.eco.kit, M = new K.Mesh(), c = [0.32, 0.6, 0.18], c2 = [0.5, 0.78, 0.3], j; function tri(a, b, e, q) { M.t(M.v(a, [0, 1, 0], c, 0.02), M.v(b, [0, 1, 0], q, 0.03), M.v(e, [0, 1, 0], q, 0.03)); }
    [0, 1.57].forEach(function (r) { tri([-0.012 * C(r), 0, -0.012 * S(r)], [0.012 * C(r), 0, 0.012 * S(r)], [0, 0.17, 0], c2); }); [0.3, 3.44].forEach(function (a) { var ox = C(a), oz = S(a), sx = -oz * 0.045, sz = ox * 0.045; for (j = 0; j < 2; j++) { var s = j ? 1 : -1; tri([0, 0.16, 0], [ox * 0.08 + sx * s, 0.2, oz * 0.08 + sz * s], [ox * 0.085, 0.19, oz * 0.085], c2); tri([ox * 0.085, 0.19, oz * 0.085], [ox * 0.08 + sx * s, 0.2, oz * 0.08 + sz * s], [ox * 0.17, 0.2, oz * 0.17], c2); } });
    var g = M.build(T), n = g.attributes.position.count, uv = new Float32Array(n * 2); for (j = 0; j < n; j++) { uv[j * 2] = 0.9375; uv[j * 2 + 1] = 0.125; } g.setAttribute("uv", new T.BufferAttribute(uv, 2)); return (geoCache.sprout = g); }
  function geo(id, y) { var k = id + y; if (!geoCache[k]) { MW.eco.young = y; MW.eco.bare = 1; try { geoCache[k] = MW.eco.generators["pl_" + id](T, 0, MW.eco.defs["eco_pl_" + id].seed); } finally { MW.eco.young = MW.eco.bare = 0; } } return geoCache[k]; }
  var F, m4, qt, ev, col;
  function many(b, s) { var P = G.plants[s.id]; return P.kind === "vine" ? P.n : Math.min(P.n, b.nmax || 9); }
  function plantMesh(b, s) {
    var P = G.plants[s.id], i = G.stage(s), sig = s.id + i + (s.shade ? "n" : ""); b.net.visible = !!s.shade; b.lampG.visible = !!s.lamp; b.mistG.visible = !!s.mist; if (b.sig === sig) return; b.sig = sig; if (b.fr) b.fr.visible = i < 2; if (b.im) { b.g.remove(b.im); b.im.dispose(); b.im = null; }
    if (i === 0) { b.im = new T.InstancedMesh(new T.SphereGeometry(0.13, 12, 7, 0, 6.3, 0, 1.4), b.soil.material, many(b, s)); b.k = [1, 0.55]; b.col = 0; return add(); }
    var id = "eco_pl_" + s.id; F.preload(id).then(function () { if (b.sig !== sig || !b.root.parent) return; var L = F.geometryOf(id, 0);
      var k = (P.kind === "vine" ? [0, 1.5, 1, 1, 1] : P.kind === "tree" ? [0, 1.8, 0.3, 0.72, 1] : [0, 1.5, 0.52, 0.92, 1])[i] * P.scale / (i === 1 ? P.scale : 1), y = i === 2 ? (P.kind === "vine" ? 3 : 1) : i === 3 ? (P.cat === "fruit" ? 2 : P.cat === "flower" ? 4 : 1) : 0;
      b.im = new T.InstancedMesh(i === 1 ? sprout() : geo(s.id, y), L.mat, many(b, s)); if (L.mat.customDepth) b.im.customDepthMaterial = L.mat.customDepth; b.k = [k, 1]; b.col = 1; add(); });
    function add() { b.im.frustumCulled = false; b.im.castShadow = b.im.receiveShadow = true; b.g.add(b.im); b.look = ""; pose(b, s); }
  }
  /** 株形跟著健康變化：缺水垂下、缺肥或太濕變黃、有蟲偏褐；土壤濕的顏色深 */
  function pose(b, s) {
    var wet = s ? s.w / 100 : 0.25; var tn = b.tone || [[0.15, 0.085, 0.045], [0.042, 0.024, 0.014]]; b.soil.material.color.setRGB(tn[0][0], tn[0][1], tn[0][2]).lerp(col.setRGB(tn[1][0], tn[1][1], tn[1][2]), wet); if (!s || !b.im) return;
    var L = G.needs(s).map(function (x) { return x.key; }), dry = L.indexOf("water") >= 0 ? (s.w <= 5 ? 1 : 0.6) : 0, yel = Math.min(1, (L.filter(function (k) { return /^(N|P|K|M|wet)$/.test(k); }).length * 0.45) + (100 - s.q) / 160), key = [dry, yel.toFixed(2), b.sig, Math.round(G.progress(s).part * 10)].join(); if (b.look === key) return; b.look = key;
    var P = G.plants[s.id], n = many(b, s), grow = b.k0 * b.k[0] * (P.kind === "vine" && G.stage(s) > 1 ? 1 : 0.86 + 0.14 * G.progress(s).part), j;
    for (j = 0; j < n; j++) { var x = (j - (n - 1) / 2) * P.spread * (n > 3 ? 0.95 : 1.2), z = n < 2 ? 0 : (j % 2 ? 0.28 : -0.24) * (n > 3 ? 1.2 : 1) * b.lz, v = P.kind === "vine" ? 1 : 0.92 + ((j * 37) % 17) / 100; ev.set(dry * 0.3 * (j % 2 ? 1 : -1), j * 2.1 + 0.4, dry * 0.26); if (P.kind === "vine" && G.stage(s) > 1) ev.set(0, 0, 0); qt.setFromEuler(ev); m4.compose(new T.Vector3(x, b.sy, z), qt, new T.Vector3(grow * v, grow * v * b.k[1] * (1 - (P.kind === "vine" ? 0 : dry * 0.22)), grow * v)); b.im.setMatrixAt(j, m4); if (b.col) b.im.setColorAt(j, col.setRGB(1 + yel * 0.12, 1 - yel * 0.12 - dry * 0.12, 1 - yel * 0.6 - dry * 0.2)); }
    b.im.instanceMatrix.needsUpdate = true; if (b.im.instanceColor) b.im.instanceColor.needsUpdate = true;
  }

  /* ───────── 植物上方的小標籤：進度＋目前缺什麼 ───────── */
  function mkTag(b, i) { var e = b.tag = d.createElement("button"); e.type = "button"; e.className = "gd-tag"; e.setAttribute("data-mfc-pass", ""); e.onclick = function () { show(i); }; d.body.appendChild(e); }
  function tagHTML(s) { if (!s) return '<b>＋ 種植</b>'; var p = G.progress(s), L = todo(s); return "<b>" + G.plants[s.id].name + "・" + p.name + '</b><i class="gd-bar"><u style="width:' + Math.round(p.all * 100) + '%"></u></i><em class="' + (G.done(s) || G.ready(s) ? "ok" : L.some(function (n) { return n.key !== "soon"; }) ? "bad" : L.length ? "soon" : "ok") + '">' + (G.done(s) ? "✨ 可以收成" : G.ready(s) ? "🌱 可以移植" : L.length ? L.slice(0, 2).map(function (n) { return n.ico + n.name; }).join("・") : "🌿 長得很好") + "</em>"; }

  /* ───────── 面板（一頁式；靠左邊線，右邊留給花園） ───────── */
  var pan = d.createElement("section"); pan.className = "gd-pan"; pan.hidden = true; pan.setAttribute("data-mfc-pass", ""); pan.setAttribute("aria-label", "種植"); d.body.appendChild(pan);
  function hrs(h) { if (h === Infinity) return "停止生長中"; h = Math.ceil(h); return h >= 24 ? Math.floor(h / 24) + " 天" + (h % 24 ? " " + h % 24 + " 小時" : "") : h + " 小時"; }
  function say(t) { var e = pan.querySelector(".gd-say"); A.msg = t; if (e) e.textContent = t; }
  /** 可以處理的需求（地點的溫度改不了，另外用一行說明） */
  function todo(s) { return G.needs(s).filter(function (x) { return x.key !== "cold"; }); }
  function used() { return st.beds.filter(Boolean).length; }
  function hearts(n) { return "♥♥♥".slice(0, n) + "♡♡♡".slice(n); }
  function meter(n, v, lo, hi) { return '<div class="gd-m"><span>' + n + '</span><i><s style="left:' + lo + "%;width:" + (hi - lo) + '%"></s><u class="' + (v < lo || v > hi ? "bad" : "") + '" style="width:' + Math.round(v) + '%"></u></i><small>' + (v < lo ? "不足" : v > hi ? "過多" : "剛好") + "</small></div>"; }
  function render() {
    if (open < 0) return; var s = st.beds[open], h, E = G.envs[SPOT[open]];
    if (!s) { var ids = Object.keys(G.plants).filter(function (id) { return G.can(id, SPOT[open]); }).sort(function (a, b) { return G.fit({ id: b, at: SPOT[open] }) - G.fit({ id: a, at: SPOT[open] }) || G.plants[a].diff - G.plants[b].diff; }), pages = Math.ceil(ids.length / 6); page = Math.max(0, Math.min(pages - 1, page));
      h = '<header><b>🌱 ' + bedName(open) + '・選擇植物</b>' + (pages > 1 ? '<div class="gd-pg"><button data-pg="-1"' + (page ? "" : " disabled") + ' aria-label="上一頁">‹</button><span>' + (page + 1) + " / " + pages + '</span><button data-pg="1"' + (page < pages - 1 ? "" : " disabled") + ' aria-label="下一頁">›</button></div>' : "") + '<button data-x aria-label="關閉">✕</button></header><p class="gd-tip">' + E.ico + " " + E.name + "：" + E.tip + '愛心越多越適合。' + (coins() == null ? '' : ' <b>🪙 ' + coins().toLocaleString() + '</b>') + ' <b>🌱 ' + used() + ' / ' + G.MAX + ' 株</b></p><div class="gd-pick">' + ids.slice(page * 6, page * 6 + 6).map(function (id) { var P = G.plants[id], H1 = G.home(id); return '<div class="gd-card"><img src="../plants/' + id + '.webp" alt=""><b>' + P.name + "</b><small>" + hearts(G.fit({ id: id, at: SPOT[open] })) + ' <span>' + H1.ico + H1.name.replace("溫室陽光圓頂", "圓頂").replace("第 1～2 層", "1～2 層").replace("第 3～4 層", "3～4 層") + "</span><br>難度 " + P.diff + "・" + G.pace(id).seed + " 天<br class=gd-br> 賺 🪙" + G.reward({ id: id }, 3, st.m[id]).profit + '</small><button data-sow="' + id + '|seed">種籽 🪙' + G.price(id, "seed") + '</button><button data-sow="' + id + '|sprout">幼苗 🪙' + G.price(id, "sprout") + "</button></div>"; }).join("") + "</div>" + '<p class="gd-tip gd-last">收成會退回全部本金，再加上利潤。幼苗比較快，利潤是種籽的 7 成。第一次種成功，利潤多 50%，還會點亮圖鑑。</p>';
      pan.innerHTML = h; return;
    }
    var P = G.plants[s.id], p = G.progress(s), L = todo(s), cold = G.needs(s).filter(function (x) { return x.key === "cold"; })[0], q = G.stars(s), ok = G.done(s), rdy = G.ready(s), nd = P.need[p.st], rwd = G.reward(s, q, st.m[s.id]);
    h = '<header><img src="../plants/' + s.id + '.webp" alt=""><div><b>' + P.name + '</b><small>品質 <em>' + "★★★".slice(0, q) + "</em>" + "☆☆☆".slice(q) + "　適合度 " + hearts(G.fit(s)) + '</small></div><button data-x aria-label="關閉">✕</button></header>' +
      '<ol class="gd-steps">' + P.stage.map(function (n, i) { return '<li class="' + (i < p.st ? "on" : i === p.st ? "now" : "") + '"><i></i>' + n + "</li>"; }).join("") + "</ol>" +
      '<div class="gd-prog"><i class="gd-bar"><u style="width:' + Math.round(p.all * 100) + '%"></u></i><span>' + (ok ? "長成了，可以收成！" : rdy ? "幼苗長好了，移植到別的格子繼續長" : "完成 " + Math.round(p.all * 100) + "%・到「" + p.next + "」" + (p.toNext === Infinity ? "：停止生長中" : "還要 " + hrs(p.toNext))) + "</span></div>" +
      '<nav><button data-tab="now" class="' + (tab === "now" ? "on" : "") + '">現在狀態</button><button data-tab="care" class="' + (tab === "care" ? "on" : "") + '">養護方法</button><button data-tab="shop" class="' + (tab === "shop" ? "on" : "") + '">園藝用品</button></nav><div class="gd-body">';
    if (tab === "now") {
      h += '<div class="gd-need">' + (L.length ? L.slice(0, 2).map(function (n) { var g = G.goods[n.act]; return '<div class="gd-n"><b>' + n.ico + " " + n.name + "</b><p>" + n.sign + "。<span>" + n.why + "</span></p>" + (n.act ? '<button data-do="' + n.act + '">' + (n.act === "water" ? "澆水" : n.act === "shade" ? "架遮陽網" : n.act === "lamp" ? "開補光燈" : n.act === "mist" ? "開噴霧器" : n.act === "soap" ? "噴皂液" : "施" + g.name) + "</button>" : "") + "</div>"; }).join("") + (L.length > 2 ? '<p class="gd-more">另外還有：' + L.slice(2).map(function (n) { return n.ico + n.name; }).join("、") + "</p>" : "") : '<div class="gd-n good"><b>🌿 ' + (ok ? "照顧得很好" : "現在什麼都不缺") + "</b><p>" + (ok ? "收成可拿 🪙" + rwd.coin + " 和經驗值 " + rwd.xp + (rwd.first ? "，還會點亮圖鑑。" : "。") : "讓它安靜長大，晚點再來看看。") + "</p></div>") + (cold ? '<p class="gd-more cool">🌡️ ' + cold.name + "：" + cold.why + "</p>" : "") + "</div>" +
        '<div class="gd-ms">' + meter("💧 水分", s.w, P.wet[0], P.wet[1]) + ["N", "P", "K", "M"].map(function (k) { return meter({ N: "🍃 氮", P: "🌸 磷", K: "🍎 鉀", M: "🦴 鈣鎂鐵" }[k], s.n[k], nd[k] || 0, k === "N" && P.maxN && p.st >= 2 && p.st < 4 ? P.maxN : 100); }).join("") + "</div>" +
        '<p class="gd-inv"><span>💰 已投入 <b>' + rwd.cost + "</b></span><span>收成可拿 <b>" + rwd.coin + "</b></span><span>淨賺 <b>" + (rwd.coin - rwd.cost) + "</b></span><span>熟練 " + Math.min(G.SKILL, st.m[s.id] || 0) + " / " + G.SKILL + "</span></p>" +
        '<div class="gd-act">' + (ok ? '<button class="gold" data-crop>✂️ 收成</button>' : rdy ? '<button class="gold" data-tab="move">🌱 移植</button><button class="blue" data-do="water">💧 澆水</button>' : '<button class="blue" data-do="water">💧 澆水</button><button data-tab="shop">🧪 施肥</button>') + '<button data-dig>🧹 清空</button></div>';
    } else if (tab === "move") { h += '<p class="gd-tip">要移到哪一格？愛心越多越適合' + P.name + '。</p><div class="gd-move">' + SPOT.map(function (a, i) { return i; }).filter(function (i) { return !G.envs[SPOT[i]].nursery && G.can(s.id, SPOT[i]); }).sort(function (x, y) { return !!st.beds[x] - !!st.beds[y] || G.fit({ id: s.id, at: SPOT[y] }) - G.fit({ id: s.id, at: SPOT[x] }) || x - y; }).slice(0, 9).map(function (i) { var a = SPOT[i], u = st.beds[i]; return '<button data-to="' + i + '"' + (u ? " disabled" : "") + "><b>" + G.envs[a].ico + " " + bedName(i) + "</b><small>" + (u ? "已經種了" + G.plants[u.id].name : hearts(G.fit({ id: s.id, at: a }))) + "</small></button>"; }).join("") + "</div>";
    } else if (tab === "care") { var pc = G.pace(s.id); h += '<div class="gd-sub">' + [["env", "環境"], ["do", "照顧"], ["more", "知識"]].map(function (x) { return '<button data-sub="' + x[0] + '" class="' + (sub === x[0] ? "on" : "") + '">' + x[1] + "</button>"; }).join("") + '<span>🎮 遊戲：' + pc.seed + " 天長成・約 " + (pc.water > 36 ? Math.round(pc.water / 24) + " 天" : pc.water + " 小時") + '澆一次</span></div><dl class="gd-care">' + P.care[sub].map(function (c) { return "<div><dt>" + c[0] + "</dt><dd>" + c[1] + "</dd></div>"; }).join("") + "</dl>"; }
    else h += '<div class="gd-shop">' + Object.keys(G.goods).map(function (id) { var g = G.goods[id], hot = L.some(function (n) { return n.act === id; }); var no = g.ready === false || g.at && g.at.split(" ").indexOf(SPOT[open]) < 0, on = s[id] === 1; return '<button data-do="' + id + '"' + (no ? " disabled" : "") + ' class="' + (hot ? "hot" : "") + '"><b>' + g.ico + " " + g.name + (hot ? "<i>需要</i>" : g.ready === false ? "<i>規劃中</i>" : no ? "<i>" + (/^terrace/.test(g.at) ? "戶外用" : "溫室用") + "</i>" : on ? "<i class=\"use\">使用中</i>" : "") + "</b><small>" + "<span>" + g.desc + "　</span>" + (KEEP[id] ? (on || spare(id) > 0 ? "已擁有，免費用" : "🪙" + g.price + "・永久") : "🪙" + g.price) + "</small></button>"; }).join("") + "</div>";
    h += '</div><p class="gd-say" role="status">' + esc(A.msg || "") + '</p><footer><span>試玩</span><button data-h="6">快轉 6 小時</button><button data-h="24">快轉 1 天</button></footer>'; pan.innerHTML = h;
  }
  function show(i) { if (open !== i) page = 0; open = i; tab = "now"; pend = null; A.msg = ""; if (pan.hidden && W.input) { was = W.input.enabled !== false; W.input.enabled = false; } pan.hidden = false; d.body.classList.add("gd-open"); render(); look(beds[i]); }
  function hide() { if (pan.hidden) return; pan.hidden = true; open = -1; d.body.classList.remove("gd-open"); if (W.input) W.input.enabled = was; }
  /** 站到這一格前面、面向植物，鏡頭轉到斜前方，植物落在面板右側 */
  function look(b) { var root = b.root, yaw = root.rotation.y, X = b.g.position.x - (b.inside ? 1.0 : 1.5), Z = b.D ? b.D.sd : b.sd, x = root.position.x + X * C(yaw) + Z * S(yaw), z = root.position.z - X * S(yaw) + Z * C(yaw), c = W.cam; W.warp(x, z, yaw + Math.PI - 0.6, root.position.y); c.yaw = yaw + 0.1; c.pitch = 0.4; c.dist = b.D ? b.D.cd : b.cd; }
  function act(what) {
    var s = st.beds[open], force = pend === what, g = G.goods[what], buy = g && (KEEP[what] ? !s[what] && spare(what) < 1 : true), c = JSON.parse(JSON.stringify(s)), r = G.care(c, what, force); pend = r.ask ? what : null; if (r.ask) { say(r.msg + "（再按一次仍然執行）"); return; }
    if (r.ok) { if (buy) { if (!pay(g.price, "園藝用品「" + g.name + "」")) return; if (KEEP[what]) st.own[what] = (st.own[what] || 0) + 1; else c.cost = (c.cost || 0) + (host() ? g.price : 0); }
      st.beds[open] = s = c; if (!KEEP[what]) drops(beds[open], what === "water" ? "water" : what === "soap" ? "soap" : "feed"); save(); if (!KEEP[what] && tab === "shop") tab = "now"; } A.msg = r.msg + (r.ok && buy && host() ? "（🪙−" + g.price + "）" : ""); draw(); render();
  }
  /** 收成入帳（主畫面 __mfBag.garden.harvest：經驗值、智慧幣、點亮圖鑑；測試期只有 GM） */
  function bank(id, r) { var H = host(); return H ? H.harvest(id, r.xp, r.coin, r.crop.name) : null; }
  pan.addEventListener("click", function (e) {
    var t = e.target.closest("button"); if (!t || t.disabled) return; var D = t.dataset, s = st.beds[open];
    if ("x" in D) return hide();
    if (D.sow) { var a = D.sow.split("|"), pr = G.price(a[0], a[1]), nm = G.plants[a[0]].name + (a[1] === "seed" ? "種籽" : "幼苗"); if (used() >= G.MAX) return toast("花園同時最多照顧 " + G.MAX + " 株。先收成或清空一格，再種新的。"); if (!pay(pr, "「" + nm + "」")) return toast("智慧幣不夠，買不起" + nm + "。"); st.beds[open] = G.plant(a[0], a[1], SPOT[open]); st.beds[open].cost = host() ? pr : 0; save(); A.msg = "種下" + G.plants[a[0]].name + "了，先看看它現在需要什麼。"; tab = "now"; draw(); return render(); }
    if (D.pg) { page += +D.pg; return render(); }
    if (D.tab) { tab = D.tab; pend = null; return render(); }
    if (D.to) { var to = +D.to, mv = G.move(s, SPOT[to]); st.beds[to] = s; st.beds[open] = null; save(); hide(); draw(); return toast("🌱 " + G.plants[s.id].name + "移到" + bedName(to) + "。" + mv.replace(/^移植好了[。，]/, "")); }
    if (D.sub) { sub = D.sub; return render(); }
    if (D.do) return act(D.do);
    if (D.h) { A.msg = skip(+D.h); pend = null; tab = "now"; draw(); return render(); }
    if ("crop" in D) { var id0 = s.id, r = G.harvest(s, st.m[id0]), bk = bank(id0, r); st.m[id0] = (st.m[id0] || 0) + 1; if (!r.keep) st.beds[open] = null; save(); draw();
      A.msg = "收成" + r.crop.ico + r.crop.name + "！" + (bk ? "" : "（從學院主畫面進來才會入帳）") + (r.cost ? "本金 " + r.cost + "＋" : "") + "利潤 " + r.profit + (r.first ? "＋首次獎勵 " + r.first : "") + "＝🪙" + r.coin + "，經驗值 " + r.xp + "。" + (bk && bk.first ? "📖 圖鑑點亮「" + G.plants[id0].name + "」！" : r.keep ? "它會再開花結果。" : "");
      render(); toast(A.msg); return; }
    if ("dig" in D) { if (pend !== "dig") { pend = "dig"; return say("要把這株植物移走嗎？投入的智慧幣不會退回。再按一次「清空」確認。"); } st.beds[open] = null; pend = null; save(); draw(); render(); }
  });
  w.addEventListener("keydown", function (e) { if (e.code === "Escape" && !pan.hidden) { e.preventDefault(); e.stopImmediatePropagation(); hide(); } }, true);
  var tEl = d.createElement("div"), tT; tEl.className = "gd-toast"; d.body.appendChild(tEl); function toast(t) { tEl.textContent = t; tEl.classList.add("on"); clearTimeout(tT); tT = setTimeout(function () { tEl.classList.remove("on"); }, 2600); }

  function near() { var p = W.player.controller.pos, k = -1, D = 3.4; beds.forEach(function (b, i) { var e = Math.hypot(b.wp.x - p.x, b.wp.z - p.z); if (e < D && Math.abs(b.wp.y - p.y) < 2.5) { D = e; k = i; } }); return k; }
  A.use = function () { if (!W || !A.ready) toast("花園還在準備"); else { var k = near(); if (k < 0) toast("走到養生村的雲嶺梯田、森林高台或溫室的種植格旁邊，再種植"); else show(k); } return Promise.resolve(0.1); };
  function draw() { beds.forEach(function (b, i) { if (!b.tag) return; var s = st.beds[i];      // 溫室分兩段掛標籤，還沒輪到的先跳過
      if (s) { plantMesh(b, s); pose(b, s); } else { if (b.im) { b.g.remove(b.im); b.im.dispose(); b.im = null; } b.sig = ""; if (b.fr) b.fr.visible = true; b.net.visible = b.lampG.visible = b.mistG.visible = false; pose(b, null); } b.tag.innerHTML = tagHTML(s); b.ico = !s ? "" : G.done(s) ? "✨" : (todo(s)[0] || {}).ico || ""; b.tag.setAttribute("data-i", b.ico); }); }

  var last = 0, v3, sec = 0, lifeT = -1e9;
  function frame(now) {
    w.requestAnimationFrame(frame); var dt = Math.min(0.05, (now - last) / 1000); last = now; var p = W.player.controller.pos; if (now - lifeT > 400) { lifeT = now; life(p); } var dd = 1e9; beds.forEach(function (b) { b.dd = Math.hypot(b.wp.x - p.x, b.wp.z - p.z) + (Math.abs(b.wp.y - p.y) > 6 ? 40 : 0); b.root.visible = b.dd < (b.inside && !b.D.out ? 70 : 130); dd = Math.min(dd, b.dd); });
    if (dd > 60) { beds.forEach(function (b) { b.tag.style.display = "none"; }); return; }
    if ((sec += dt) > 20) { sec = 0; advance(); draw(); if (!pan.hidden && !pend) render(); }
    F.tick(W.camera, now / 1000);
    var iw = w.innerWidth, ih = w.innerHeight; beds.forEach(function (b, i) { v3.copy(b.wp); v3.y += b.inside ? b.sy + (st.beds[i] ? b.D.tag : 0.45) : st.beds[i] ? b.th : 1.1; if (st.beds[i] && st.beds[i].lamp) v3.y += 0.35; if (st.beds[i] && st.beds[i].shade) v3.y += 0.75; v3.project(W.camera); var on = v3.z < 1 && Math.abs(v3.x) < 1 && Math.abs(v3.y) < 1 && b.dd < (b.inside && !b.D.out ? 13 : b.inside || st.beds[i] ? 24 : 9) && (open < 0 || open === i); var fr = !b.inside && st.beds[i] && b.dd > (Math.abs(b.wp.y - p.y) > 0.4 ? 4.2 : 9); if (fr && !b.ico) on = false; b.tag.classList.toggle("far", !!fr); b.tag.style.display = on ? "" : "none"; /* 梯田一層層疊著：遠的只留一個小圖示，沒有事要做就不顯示 */ if (on) b.tag.style.transform = "translate(-50%,-100%) translate(" + ((v3.x + 1) / 2 * iw).toFixed(1) + "px," + ((1 - v3.y) / 2 * ih).toFixed(1) + "px)"; });
    cans.forEach(function (canG) { var U = canG.userData, H = U.home; if (U.t != null) { U.t += dt; var k = Math.min(1, U.t / 0.35), o = U.t > 1.9 ? Math.max(0, 1 - (U.t - 1.9) / 0.4) : k, q = U.b.g.position; canG.position.set(H[0] + (q.x - 0.62 - H[0]) * o, H[1] + (1.3 + U.b.sy - H[1]) * o, H[2] + (q.z - H[2]) * o); canG.rotation.z = -0.75 * o; if (U.t > 2.3) { U.t = null; if (U.b.D && U.b.D.hide) canG.visible = false; } } });
    beds.forEach(function (b) { if (b.mistG.visible && b.root.visible) b.puffs.forEach(function (q) { var k = (now / 2600 + q.userData.o) % 1; q.position.set(b.mx - k * 1.5, b.sy + 0.35 + S(k * 3.1) * 0.35, b.lz * 0.5 - k * 0.3); q.scale.setScalar(0.25 + k * 0.9); q.material.opacity = 0.75 * (1 - k); }); });
    for (var i = fly.length - 1; i >= 0; i--) { var f = fly[i]; f.t += dt; if (f.t < 0) continue; f.m.visible = true; f.v += 6 * dt; f.m.position.y -= f.v * dt; if (f.m.position.y < f.y) { f.m.parent.remove(f.m); fly.splice(i, 1); } }
  }
  (function wait(n) { W = w.__world; if (W && W.ready && W.ctx.garden15) { T = W.THREE; F = MW.eco.createField({ THREE: T, scene: W.scene, renderer: W.renderer, quality: W.quality, maxItems: 1 }); m4 = new T.Matrix4(); qt = new T.Quaternion(); ev = new T.Euler(); col = new T.Color(); v3 = new T.Vector3(); advance(); A.ready = true; A.state = st; A.show = show; A.hide = hide; A.beds = beds; A.draw = function () { draw(); render(); }; A.go = function (i) { i = i == null ? 1 : i; if (beds[i]) { look(beds[i]); return true; } var H = MW.greenhouse, TB = ter(i), q = tier(TB && i >= TE ? 1 + Math.floor((i - TE) / 3) : 0), v = !TB && i >= FO ? [MW.forest.x - 8, MW.forest.z, W.ctx.pcgLandY(MW.forest.x - 8, MW.forest.z)] : TB ? [q.x + C(q.a) * (q.r + 2), q.z + S(q.a) * (q.r + 2), q.y] : H.W(0, 16).concat(H.at.y); W.warp(v[0], v[1], 0, v[2]); return false; }; frame(0); return; } if (n < 900) setTimeout(function () { wait(n + 1); }, 250); })(0);

  var css = d.createElement("style"); css.textContent = [
    ".gd-tag{position:fixed;left:0;top:0;z-index:20;border:0;border-radius:12px;padding:5px 9px 6px;background:rgba(255,250,238,.92);color:#4a3a28;font:600 12px/1.3 system-ui,sans-serif;text-align:center;box-shadow:0 3px 10px rgba(60,40,20,.25);cursor:pointer;white-space:nowrap}.gd-tag b{display:block}.gd-tag em{font-style:normal;font-size:11px}.gd-tag em.bad{color:#b8481f}.gd-tag em.soon{color:#8a6a1e}.gd-tag em.ok{color:#2f7a45}",
    ".gd-bar{display:block;height:6px;border-radius:4px;background:#e6d9bf;overflow:hidden;margin:3px 0}.gd-bar u{display:block;height:100%;border-radius:4px;background:linear-gradient(90deg,#8bc34a,#4c9a4f)}",
    ".gd-pan{position:fixed;z-index:62;left:0;top:0;bottom:0;width:min(372px,56vw);box-sizing:border-box;display:flex;flex-direction:column;gap:7px;padding:10px 12px;padding-left:calc(12px + env(safe-area-inset-left));background:rgba(255,249,236,.95);color:#4a3a28;font:14px/1.45 system-ui,sans-serif;border-radius:0 18px 18px 0;box-shadow:6px 0 24px rgba(60,40,20,.28);overflow:hidden}.gd-pan[hidden]{display:none}",
    ".gd-pan button{font:600 13px/1.2 system-ui,sans-serif;border:0;border-radius:10px;padding:8px 10px;background:#efe2c6;color:#4a3a28;cursor:pointer}.gd-pan button:focus-visible,.gd-tag:focus-visible{outline:3px solid #e2a03f}",
    ".gd-pan header{display:flex;align-items:center;gap:9px}.gd-pan header img{width:46px;height:46px;object-fit:contain}.gd-pan header div{flex:1}.gd-pan header b{font-size:17px;display:block}.gd-pan header>b{flex:1}.gd-pan header small{font-size:12px}.gd-pan header em{color:#e09a1a;font-style:normal}.gd-pan [data-x]{padding:9px 12px}",
    ".gd-steps{list-style:none;display:flex;margin:0;padding:0}.gd-steps li{flex:1;text-align:center;font-size:11px;color:#a08d70;position:relative}.gd-steps i{display:block;width:12px;height:12px;border-radius:50%;background:#dccfb3;margin:0 auto 2px;position:relative;z-index:1}.gd-steps li+li:before{content:'';position:absolute;top:5px;right:50%;width:100%;height:2px;background:#dccfb3}.gd-steps .on i,.gd-steps .on+li:before{background:#5fa75a}.gd-steps .now{color:#2f7a45;font-weight:700}.gd-steps .now i{background:#fff;box-shadow:0 0 0 3px #5fa75a}",
    ".gd-prog span{font-size:12.5px}.gd-pan nav{display:flex;gap:5px}.gd-pan nav button{flex:1;padding:7px 4px}.gd-pan nav .on{background:#5a8f4e;color:#fff}.gd-body{flex:1;min-height:0;display:flex;flex-direction:column;gap:7px}",
    ".gd-n{display:grid;grid-template-columns:1fr auto;gap:0 8px;align-items:center;background:#fde9d6;border-radius:12px;padding:7px 10px;margin-bottom:5px}.gd-n b{color:#a8431c}.gd-n p{grid-column:1;margin:0;font-size:12.5px}.gd-n button{grid-column:2;grid-row:1/3;background:#d9763a;color:#fff}.gd-n.good{background:#e3f1d9}.gd-n.good b{color:#2f7a45}.gd-more{margin:0;font-size:12px;color:#a8431c}.gd-more.cool{color:#3a6f8f}",
    ".gd-m{display:grid;grid-template-columns:78px 1fr 34px;gap:7px;align-items:center;font-size:12.5px;margin:4px 0}.gd-m i{position:relative;height:9px;border-radius:5px;background:#eadfc8;overflow:hidden}.gd-m s{position:absolute;top:0;bottom:0;background:#cfe3b8}.gd-m u{position:absolute;left:0;top:2px;bottom:2px;border-radius:3px;background:#4c9a4f}.gd-m u.bad{background:#d9622b}.gd-act{display:flex;gap:6px;margin-top:auto}.gd-act button{flex:1;padding:10px 6px}.gd-act .blue{background:#3d8fb8;color:#fff}.gd-act .gold{background:#e2a03f;color:#3a2608;flex:2}",
    ".gd-sub{display:flex;gap:4px;align-items:center}.gd-sub button{padding:5px 10px;font-size:12px}.gd-sub .on{background:#8a6f52;color:#fff}.gd-sub span{font-size:11px;color:#7a674a;margin-left:auto;text-align:right}.gd-care{margin:0;display:flex;flex-direction:column;justify-content:space-between;flex:1}.gd-care dt{font-weight:700;font-size:13px}.gd-care dd{margin:0;font-size:12.5px}.gd-shop{display:grid;grid-template-columns:1fr 1fr;gap:5px;flex:1;min-height:0}.gd-shop button{text-align:left;padding:5px 8px;overflow:hidden}.gd-shop small{display:block;font-weight:400;font-size:11px;line-height:1.35}.gd-shop i{float:right;font-style:normal;font-size:10px;background:#d9763a;color:#fff;border-radius:6px;padding:1px 5px}.gd-shop button:disabled{opacity:.62}.gd-shop button:disabled i{background:#8d7d63}.gd-shop .hot{box-shadow:inset 0 0 0 2px #d9763a}",
    ".gd-say{margin:0;min-height:18px;font-size:12.5px;color:#2f7a45;font-weight:600}.gd-pan footer{display:flex;gap:6px;align-items:center;border-top:1px dashed #d8c7a4;padding-top:6px}.gd-pan footer button{flex:1;padding:6px;font-size:12px}.gd-pan footer span{font-size:11px;color:#8d7d63}",
    ".gd-tip{margin:0;font-size:12.5px}.gd-pick{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.gd-card{background:#f5ead2;border-radius:12px;padding:7px 5px;text-align:center;display:flex;flex-direction:column;gap:5px}.gd-card img{width:100%;height:62px;object-fit:contain}.gd-card small{font-size:11px;color:#a8431c}.gd-card button{background:#5a8f4e;color:#fff;padding:7px 2px;font-size:12px}",
    ".gd-tag.far{min-width:0;padding:3px 6px;border-radius:50%}.gd-tag.far>*{display:none}.gd-tag.far::before{content:attr(data-i);font-size:14px;line-height:1.2}",
    ".gd-inv{display:flex;flex-wrap:wrap;gap:2px 12px;margin:0;padding:5px 9px;border-radius:10px;background:#fbeec2;font-size:12px}.gd-inv b{color:#8a5a00}",
    ".gd-pan header .gd-pg{display:flex;flex:none;align-items:center;gap:6px}.gd-pg button{padding:5px 13px;font-size:17px}.gd-pg button:disabled{opacity:.4}.gd-pg span{font-weight:600}.gd-card small span{white-space:nowrap}",
    ".gd-move{display:grid;grid-template-columns:1fr 1fr;gap:6px}.gd-move button{text-align:left;padding:9px 10px}.gd-move small{display:block;color:#a8431c;font-weight:400}.gd-move button:disabled{opacity:.55}.gd-shop i.use{background:#4c9a4f}",
    ".gd-toast{position:fixed;z-index:70;left:50%;top:18%;transform:translateX(-50%);background:rgba(255,249,236,.96);color:#4a3a28;border-radius:14px;padding:9px 16px;font:600 14px system-ui,sans-serif;opacity:0;pointer-events:none;transition:opacity .25s}.gd-toast.on{opacity:1}",
    "@media(min-height:461px){.gd-pan{bottom:auto;max-height:100%}.gd-act{margin-top:4px}.gd-care{gap:7px}}@media(max-height:460px){.gd-sub button{padding:3px 9px}.gd-pan{gap:4px;padding-top:6px;padding-bottom:6px;width:min(430px,56vw);font-size:13px}.gd-pan header img{width:32px;height:32px}.gd-pan header b{font-size:14px}.gd-pan [data-x]{padding:6px 10px}.gd-prog{display:flex;gap:8px;align-items:center}.gd-prog .gd-bar{flex:1}.gd-prog span{font-size:11.5px}.gd-steps li{font-size:10px}.gd-pan nav button{padding:5px 4px}.gd-body{gap:3px}.gd-n{padding:3px 8px;margin-bottom:3px}.gd-n p{font-size:11px;line-height:1.3}.gd-ms{display:grid;grid-template-columns:1fr 1fr;gap:0 10px}.gd-ms .gd-m:first-child{grid-column:1/3}.gd-m{margin:2px 0;grid-template-columns:66px 1fr 26px;font-size:11px}.gd-act button{padding:4px 6px}.gd-n{margin-bottom:2px}.gd-care{display:grid;grid-template-columns:1fr 1fr;gap:2px 10px;align-content:space-between}.gd-care dt{font-size:11.5px}.gd-care dd{font-size:11px;line-height:1.35}.gd-n p span,.gd-shop small span{display:none}.gd-shop{grid-template-columns:repeat(3,1fr);gap:4px}.gd-shop button{padding:4px 7px;font-size:12px}.gd-say{font-size:11.5px;min-height:15px}.gd-pan footer{padding-top:3px}.gd-pan footer button{padding:4px}.gd-pick{grid-template-columns:1fr 1fr;gap:5px}.gd-card{display:grid;grid-template-columns:46px 1fr 1fr;gap:2px 5px;align-items:center;padding:5px 6px;text-align:left}.gd-card img{height:42px;grid-row:1/3}.gd-card b{grid-column:2/4;font-size:13px}.gd-card small{grid-column:2/4;font-size:10.5px;line-height:1.25}.gd-card button{padding:6px 1px;font-size:11px}.gd-card button:first-of-type{grid-column:1/3}.gd-card button:last-of-type{grid-column:3/4}.gd-last,.gd-br{display:none}.gd-inv{padding:3px 8px;font-size:11px;gap:0 10px}.gd-pan header b{white-space:nowrap}.gd-pg button{padding:3px 11px}.gd-move{grid-template-columns:1fr 1fr 1fr;gap:4px}.gd-move button{padding:5px 8px;font-size:12px}.gd-move small{font-size:10.5px}}"
  ].join(""); d.head.appendChild(css);
})(window);
