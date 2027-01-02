/*!
 * MFWorld 場地預算（2026-12-27）：一個固定總量，扣掉玩家所在位置現有的東西，就是還能用的預算
 *   總量：手機中畫質一個畫面能負擔的三角面與繪製次數（TOTAL）。建築、地形、草皮、植栽、角色全部算在一起。
 *   已用：站在這裡往八個方向各看一次，取最重的方向，所以轉鏡頭數字不會跳。走到別的場地、加建築、擴地圖、遠近分級換模型，都會自動重算。
 *   植栽依距離換低面數模型，照實際會畫的那一階算。陰影另計，不含在內。
 *   電腦的場景比手機細（草更密、沒有遠近分級），依畫質用 PC 倍率（實測；ultra 未測，沿用 high）換算成手機中畫質的量，兩邊看到的剩餘比例接近；要準確請用手機看。
 *   總量怎麼來（2026-12-27，iPhone 11 閃退紀錄 crash_logs＋同一把尺重量舊版本）：
 *     記憶體 220 MB：最決定會不會閃退。閃退過的版本是 311～445 MB（低畫質 382 MB 也閃），取最低的 311 打七折。目前戶外 142～166、載入最高 196。
 *     三角面 140 萬：閃退當天手機實際跑過的每格上限約 143 萬；影響順不順，不是閃退主因。
 *     繪製 800 次：含光點。上線當天各地點 365～785。
 *   要調整只改 TOTAL；調高記憶體之前先看真機有沒有新的閃退紀錄。
 *   用法：MFWorld.siteBudget() → { total, used, left, calls:{…}, kinds:{…} }；佈置模式（world-layout.js）和除錯資訊（world-debug.js）共用。
 */
/* ---------- 記憶體計量（只有 GM，網址 gm=1）：在建立 3D 之前掛上，記下放進顯示卡的貼圖、模型、畫面緩衝，以及還留著的畫布 ----------
   不讀場景裡的貼圖原稿（手機版讀了會重新佔記憶體，見 world-texfree.js）。單位 MB，是估算值，不是 iOS 回報的數字。 */
(function (w) {
  "use strict";
  if (!/[?&]gm=1(&|$)/.test(w.location.search) || w.__mfMem) return;
  var M = w.__mfMem = { tex: 0, buf: 0, rb: 0, canvas: function () { var s = 0, seen = new Set(); refs = refs.filter(function (r) { var c = r.deref(); if (c && !seen.has(c)) { seen.add(c); s += c.width * c.height * 4; } return !!c; }); return s; },
    total: function () { return (M.tex + M.buf + M.rb + M.canvas()) / 1048576; } }, refs = [], T = new Map(), B = new Map(), R = new Map();
  if (w.WeakRef) { var ce = Document.prototype.createElement; Document.prototype.createElement = function (n) { var e = ce.apply(this, arguments); if (String(n).toLowerCase() === "canvas") refs.push(new w.WeakRef(e)); return e; }; }
  function set(map, key, k, part, v) { if (!k) return; var o = map.get(k) || {}, d = v - (o[part] || 0); o[part] = v; map.set(k, o); M[key] += d; }
  function del(map, key, k) { var o = k && map.get(k); if (o) { for (var x in o) M[key] -= o[x]; map.delete(k); } }
  function px(f, t) { return f === 0x881A || f === 0x8D7C ? 8 : f === 0x8814 ? 16 : f === 0x8C3A || f === 0x81A6 || f === 0x81A5 || f === 0x88F0 || f === 0x8CAC ? 4 : t === 0x1406 ? 16 : t === 0x140B ? 8 : 4; }
  [w.WebGLRenderingContext, w.WebGL2RenderingContext].forEach(function (C) {
    if (!C) return; var P = C.prototype;
    function wrap(n, fn) { var o = P[n]; if (o) P[n] = function () { var r = o.apply(this, arguments); try { fn.call(this, arguments); } catch (e) {} return r; }; }
    function cur(gl, tg) { return gl.getParameter(tg === 0x0DE1 ? 0x8069 : tg === 0x806F ? 0x806A : tg === 0x8C1A ? 0x8C1D : 0x8514); }
    wrap("texImage2D", function (a) { var s = a.length > 6 ? null : a[5], W = s ? s.videoWidth || s.naturalWidth || s.width : a[3], H = s ? s.videoHeight || s.naturalHeight || s.height : a[4], ty = a.length > 6 ? a[7] : a[4]; set(T, "tex", cur(this, a[0]), a[0] + "|" + a[1], W * H * px(a[2], ty)); });
    wrap("texStorage2D", function (a) { set(T, "tex", cur(this, a[0]), "s", a[3] * a[4] * px(a[2]) * (a[1] > 1 ? 4 / 3 : 1) * (a[0] === 0x8513 ? 6 : 1)); });
    wrap("texImage3D", function (a) { set(T, "tex", cur(this, a[0]), "3|" + a[1], a[3] * a[4] * a[5] * px(a[2], a[8])); });
    wrap("compressedTexImage2D", function (a) { set(T, "tex", cur(this, a[0]), a[0] + "|" + a[1], a[6] ? a[6].byteLength : 0); });
    wrap("generateMipmap", function (a) { var k = cur(this, a[0]), o = T.get(k), s = 0, x; if (!o) return; for (x in o) if (/\|0$/.test(x)) s += o[x]; set(T, "tex", k, "mip", s / 3); });
    wrap("bufferData", function (a) { set(B, "buf", this.getParameter(a[0] === 0x8893 ? 0x8895 : a[0] === 0x8A11 ? 0x8A28 : 0x8894), "d", typeof a[1] === "number" ? a[1] : a[1] ? a[1].byteLength : 0); });
    wrap("renderbufferStorage", function (a) { set(R, "rb", this.getParameter(0x8CA7), "d", a[2] * a[3] * px(a[1])); });
    wrap("renderbufferStorageMultisample", function (a) { set(R, "rb", this.getParameter(0x8CA7), "d", a[1] * a[3] * a[4] * px(a[2])); });
    wrap("deleteTexture", function (a) { del(T, "tex", a[0]); }); wrap("deleteBuffer", function (a) { del(B, "buf", a[0]); }); wrap("deleteRenderbuffer", function (a) { del(R, "rb", a[0]); });
  });
})(window);

(function (w) {
  "use strict";
  var NS = w.MFWorld; if (!NS) return;
  var TOTAL = { tris: 1400000, calls: 800, mem: 220 }, PC = { low: 0.72, mid: 1.87, high: 2.4, ultra: 2.4 }, DIRS = 8, KEEP = 900, LODQ = { low: 0.6, mid: 0.8, high: 1, ultra: 1.3 };
  var last = null, lastT = 0, cam = null, fr = null, m4 = null, sp = null, v = null;
  function tri(g) { var a = g.attributes.position, n = g.index ? g.index.count : a ? a.count : 0; return Math.min(n, g.drawRange.count === Infinity ? n : g.drawRange.count) / 3; }
  function kind(o) {
    for (var p = o; p; p = p.parent) { if (p.userData.layoutItem) return "deco"; if (p.name === "Player" || p.isSkinnedMesh || /^GLBCharacter/.test(p.name)) return "char"; }
    return o.isInstancedMesh && /blade|grass|tuft/i.test(o.name + (o.geometry.name || "")) ? "grass" : "build";
  }
  function site(fresh) {
    var W = w.__world, now = performance.now(); if (!W || !W.scene || !W.player) return null;
    if (last && !fresh && now - lastT < KEEP) return last; lastT = now;
    var T = W.THREE, S = W.scene, L = w.__layout, pos = W.player.controller.pos, list = [], eco = [], ecoRoot = L && L.eco && L.eco.root;
    if (!cam) { cam = new T.PerspectiveCamera(); cam.rotation.order = "YXZ"; fr = new T.Frustum(); m4 = new T.Matrix4(); sp = new T.Sphere(); v = new T.Vector3(); }
    cam.fov = W.camera.fov; cam.aspect = Math.max(W.camera.aspect, 1); cam.near = W.camera.near; cam.far = W.camera.far; cam.updateProjectionMatrix(); cam.position.set(pos.x, pos.y + 3, pos.z);
    (function walk(o) {
      if (!o.visible || o === ecoRoot || (o.userData.layoutItem && o.userData.layoutItem.eco)) return;
      if (o.__mfb) { for (var z = 0; z < o.children.length; z++) walk(o.children[z]); return; }      // 已經合批的（world-batch.js）：由合批的網格代表
      if (o.isSprite) list.push(["fx", 2, 1, o.getWorldPosition(new T.Vector3()), Math.max(o.scale.x, o.scale.y)]);
      else if (o.isPoints) list.push(["fx", 0, 1, null, 0]);
      else if (o.isMesh && (!o.isInstancedMesh || o.count)) {
        var g = o.geometry, c = null, r = 0; if (o.frustumCulled) { if (!g.boundingSphere) g.computeBoundingSphere(); sp.copy(g.boundingSphere).applyMatrix4(o.matrixWorld); c = sp.center.clone(); r = sp.radius; }
        var ghost = o.material && o.material.visible === false; if (!ghost) list.push([kind(o), tri(g) * (o.isInstancedMesh ? o.count : 1), Array.isArray(o.material) ? o.material.length : 1, c, r]);
      }
      for (var i = 0; i < o.children.length; i++) walk(o.children[i]);
    })(S);
    var q = LODQ[W.quality] || 0.8;   // 輕量植栽：和 world-eco.js 的換模規則相同
    (L ? L.items : []).forEach(function (x) {
      var it = x.eco; if (!it || !it.t || !it.t.L) return; var K = it.t.L, D = Math.hypot(it.c[0] - pos.x, it.c[1] - pos.y - 3, it.c[2] - pos.z), dd = Math.max(0, D - it.rad) / (q * it.d.s), n = 0;
      while (n < K.length && dd > K[n].src.def.maxDistance) n++; if (n < K.length) eco.push([it.d.a + n, K[n].src.tris, new T.Vector3(it.c[0], it.c[1], it.c[2]), it.rad]);
    });
    var best = null, most = 0;
    for (var d = 0; d < DIRS; d++) {
      cam.rotation.set(-0.12, d * 2 * Math.PI / DIRS, 0); cam.updateMatrixWorld(true); m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(m4);
      var k = { build: 0, grass: 0, deco: 0, char: 0, fx: 0 }, c = 0, dc = 0, seen = {}, i, x;
      for (i = 0; i < list.length; i++) { x = list[i]; if (x[3]) { sp.center.copy(x[3]); sp.radius = x[4]; if (!fr.intersectsSphere(sp)) continue; } k[x[0]] += x[1]; if (x[0] === "deco") dc += x[2]; else c += x[2]; }
      for (i = 0; i < eco.length; i++) { x = eco[i]; sp.center.copy(x[2]); sp.radius = x[3]; if (!fr.intersectsSphere(sp)) continue; k.deco += x[1]; if (!seen[x[0]]) { seen[x[0]] = 1; dc++; } }
      var big = W.ctx && W.ctx.phone ? 1 : PC[W.quality] || 1, t = 0; ["build", "grass", "char", "fx"].forEach(function (n) { k[n] /= big; }); for (x in k) t += k[x];
      c += dc; most = Math.max(most, c); if (!best || t > best.used) best = { used: t, kinds: k };
    }
    Object.keys(best.kinds).forEach(function (n) { best.kinds[n] = Math.round(best.kinds[n]); });
    best.used = Math.round(best.used); best.total = TOTAL.tris; best.left = TOTAL.tris - best.used; best.calls = Math.round(most); best.callsMax = TOTAL.calls; best.callsLeft = TOTAL.calls - best.calls; best.ms = performance.now() - now;
    var mm = w.__mfMem && W.ctx && W.ctx.phone ? Math.round(w.__mfMem.total()) : 0; best.mem = mm ? { used: mm, max: TOTAL.mem, left: TOTAL.mem - mm } : null;
    return last = best;
  }
  NS.siteBudget = site; NS.siteBudget.TOTAL = TOTAL; NS.siteBudget.PC = PC;
})(window);
