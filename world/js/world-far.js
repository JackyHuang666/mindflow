/*!
 * MFWorld 遠近分級（2026-12-27，B-64 第 3 項）：玩家沒有靠近的地點，只留遠景版；完整版放手機的儲存空間，走近才讀回來。
 *   只在手機／平板／低畫質啟用。全地圖的靜態模型（建築、地形、河岸、橋、鄰村）一起處理，不用逐村設定；以後新增的地圖零件也自動套用。
 *   一、幾何：零件依 CELL 公尺的格子分區。大而簡單的零件（牆、台基、有圖案的面）常駐；細碎零件另外做一份低面數版（同材質）。
 *       玩家或鏡頭離某一格 NEAR 公尺內：從儲存空間讀回完整版，並把那一格的低面數版藏起來；超過 OUT 公尺就釋放。碰撞與此無關，一直都在。
 *   二、貼圖：依「離最近的使用者多遠、那個東西多大」算出畫面上需要幾點，用不到的就換成小圖，原圖存起來；走近換回原圖。
 *   儲存：IndexedDB「mindflow-lod」，同一個分頁重新載入會覆蓋；不能用時退回 Blob。
 *   開關：?far=0 全部關閉；?ft=0 只關貼圖。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld; if (!NS || !NS.Ctx) return;
  var nq = /[?&]near=(\d+)/.exec(w.location.search), CELL = 80, NEAR = nq ? +nq[1] : 50, OUT = NEAR + 15, off = /[?&]far=0(&|$)/.test(w.location.search), offT = /[?&]ft=0(&|$)/.test(w.location.search), P = NS.Ctx.prototype;

  /* ---------- 儲存空間 ---------- */
  var sid = ""; try { sid = w.sessionStorage.getItem("mf_lod") || ""; if (!sid) w.sessionStorage.setItem("mf_lod", sid = Date.now().toString(36) + Math.random().toString(36).slice(2, 6)); } catch (e) { sid = "x" + Date.now().toString(36); }
  function wrap(r) { return new Promise(function (ok, no) { r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); }; }); }
  function Store() {
    this.mem = {}; this.bytes = 0;
    this.db = new Promise(function (ok) {
      var t = setTimeout(function () { ok(null); }, 20000);
      try { var q = w.indexedDB.open("mindflow-lod", 1); q.onupgradeneeded = function () { q.result.createObjectStore("d"); }; q.onsuccess = function () { clearTimeout(t); ok(q.result); }; q.onerror = q.onblocked = function () { clearTimeout(t); ok(null); }; } catch (e) { clearTimeout(t); ok(null); }
    }).then(function (db) {                                                                     // 清掉自己上次留下的，以及超過 12 小時的舊分頁
      if (!db) return null; var s = db.transaction("d", "readwrite").objectStore("d");
      return wrap(s.getAllKeys()).then(function (K) { var old = Date.now() - 432e5; K.forEach(function (k) { var id = String(k).split("|")[0], t = parseInt(id.slice(0, 8), 36); if (id === sid || !(t > old)) s.delete(k); }); return db; });
    }).catch(function () { return null; });
  }
  Store.prototype.put = function (k, v) { var S = this, n = v.byteLength || v.size || 0; S.bytes += n;
    return S.db.then(function (db) { if (!db) throw 0; return buf(v); }).then(function (v) { return S.db.then(function (db) { return new Promise(function (ok, no) { var t = db.transaction("d", "readwrite"); t.objectStore("d").put(v, sid + "|" + k); t.oncomplete = ok; t.onerror = t.onabort = no; }); }); })                          // 先轉成 ArrayBuffer：Safari 有些模式不能存 Blob
      .catch(function () { S.mem[k] = v instanceof Blob ? v : new Blob([v]); }); };
  Store.prototype.get = function (k) { var S = this, m = S.mem[k]; if (m) return Promise.resolve(m);
    return S.db.then(function (db) { return db ? wrap(db.transaction("d").objectStore("d").get(sid + "|" + k)) : null; }).then(function (v) { if (!v) throw new Error("lod " + k); return v; }); };
  function buf(v) { return v instanceof Blob ? v.arrayBuffer() : v; }

  /* ---------- 幾何 ---------- */
  function box(p) { if (!p.boundingBox) p.computeBoundingBox(); return p.boundingBox; }
  function hyp(b) { return Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z); }
  /** 一個零件合併頂點：同一小格的頂點合一，依法線朝向分開（保留稜角） */
  function cluster(p, D, cs) {
    var Q = p.attributes.position, N = p.attributes.normal, U = p.attributes.uv, C = p.attributes.color, ix = p.index, n = Q.count, b = box(p), pos = new Map(), vtx = new Map(), at = new Array(n), i, base = D.p.length / 3;
    for (i = 0; i < n; i++) {
      var x = Q.getX(i), y = Q.getY(i), z = Q.getZ(i), k = (Math.round((x - b.min.x) / cs) * 1024 + Math.round((y - b.min.y) / cs)) * 1024 + Math.round((z - b.min.z) / cs), e = pos.get(k); if (!e) pos.set(k, e = { x: 0, y: 0, z: 0, n: 0, k: k });
      e.x += x; e.y += y; e.z += z; e.n++;
      var a = N ? N.getX(i) : 0, g = N ? N.getY(i) : 1, h = N ? N.getZ(i) : 0, A = Math.abs(a), B = Math.abs(g), H = Math.abs(h), f = B >= A && B >= H ? (g > 0 ? 0 : 1) : A >= H ? (a > 0 ? 2 : 3) : (h > 0 ? 4 : 5), q = k * 6 + f, v = vtx.get(q);
      if (!v) vtx.set(q, v = { e: e, a: 0, b: 0, c: 0, u: U ? U.getX(i) : 0, v: U ? U.getY(i) : 0, r: 0, g: 0, l: 0, n: 0, i: -1 });
      v.a += a; v.b += g; v.c += h; v.n++; if (C) { v.r += C.getX(i); v.g += C.getY(i); v.l += C.getZ(i); } else { v.r++; v.g++; v.l++; } at[i] = v;
    }
    var m = ix ? ix.count : n, seen = new Set();
    for (i = 0; i < m; i += 3) {
      var T = [at[ix ? ix.getX(i) : i], at[ix ? ix.getX(i + 1) : i + 1], at[ix ? ix.getX(i + 2) : i + 2]]; if (T[0].e === T[1].e || T[1].e === T[2].e || T[0].e === T[2].e) continue;
      T.forEach(function (v) { if (v.i >= 0) return; v.i = base++; var l = Math.hypot(v.a, v.b, v.c) || 1; D.p.push(v.e.x / v.e.n, v.e.y / v.e.n, v.e.z / v.e.n); D.n.push(v.a / l, v.b / l, v.c / l); D.u.push(v.u, v.v); D.c.push(v.r / v.n, v.g / v.n, v.l / v.n); });
      var s = [T[0].i, T[1].i, T[2].i], key = s.slice().sort(function (x, y) { return x - y; }).join(); if (seen.has(key)) continue; seen.add(key); D.i.push(s[0], s[1], s[2]);
    }
  }
  /** 頂點色超出 0～1：這個材質拿它放鋪面座標等資料，不是顏色，要照原值保留、不能合併 */
  function isData(parts) { return parts.some(function (p) { var a = p.attributes.color && p.attributes.color.array, i; if (a && a.BYTES_PER_ELEMENT === 4) for (i = 0; i < a.length; i++) if (a[i] < -0.001 || a[i] > 1.001) return true; return false; }); }
  function tri(P, a, b, c) { var x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], u = P[c] - P[a], v = P[c + 1] - P[a + 1], q = P[c + 2] - P[a + 2]; return Math.hypot(y * q - z * v, z * u - x * q, x * v - y * u); }
  function area(P, ix, from) { var s = 0, i; for (i = from || 0; i < ix.length; i += 3) s += tri(P, ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3); return s; }
  function seq(n) { var a = new Uint32Array(n), i; for (i = 0; i < n; i++) a[i] = i; return a; }
  /** 細長的零件（拱架、旗桿、欄杆）格子太粗會消失：表面積少掉太多就把格子縮小重做 */
  function lower(p, D) {
    var cs = Math.min(1.2, Math.max(0.3, hyp(box(p)) / 5)), A0 = area(p.attributes.position.array, p.index ? p.index.array : seq(p.attributes.position.count)), k, i0 = D.i.length, L = [D.p.length, D.n.length, D.u.length, D.c.length];
    for (k = 0; k < 5; k++, cs /= 2) { if (k === 4) cs = 0.01; cluster(p, D, cs); if (k === 4 || area(D.p, D.i, i0) > A0 * 0.8) return; D.i.length = i0; D.p.length = L[0]; D.n.length = L[1]; D.u.length = L[2]; D.c.length = L[3]; }
  }
  function bag() { return { p: [], n: [], u: [], c: [], i: [] }; }
  /** 壓縮排列：位置 32 位元、法線與頂點色 16 位元（看不出差別，每個頂點少 8 位元組） */
  function pack(D, col) {
    var n = D.p.length / 3, N = new Int16Array(n * 4), C = col ? new Uint16Array(n * 4) : null, i, k;
    for (i = 0; i < n; i++) for (k = 0; k < 3; k++) { N[i * 4 + k] = Math.round(D.n[i * 3 + k] * 32767); if (C) C[i * 4 + k] = Math.round(Math.min(1, Math.max(0, D.c[i * 3 + k])) * 65535); }
    return { p: new Float32Array(D.p), n: N, u: new Float32Array(D.u), c: C, i: n > 65535 ? new Uint32Array(D.i) : new Uint16Array(D.i) };
  }
  /** 整批原樣合併（直接寫進壓縮排列，不經過一般陣列，載入時少佔記憶體） */
  function join(parts, col, fl) {
    var n = 0, m = 0, o = 0, io = 0, A; parts.forEach(function (p) { var c = p.attributes.position.count; n += c; m += p.index ? p.index.count : c; });
    A = { p: new Float32Array(n * 3), n: new Int16Array(n * 4), u: new Float32Array(n * 2), c: !col ? null : fl ? new Float32Array(n * 4) : new Uint16Array(n * 4), i: n > 65535 ? new Uint32Array(m) : new Uint16Array(m) };
    parts.forEach(function (p) {
      var Q = p.attributes.position, N = p.attributes.normal, U = p.attributes.uv, C = p.attributes.color, ix = p.index, c = Q.count, i, k, v, q = ix ? ix.count : c;
      A.p.set(Q.array.length === c * 3 ? Q.array : Q.array.subarray(0, c * 3), o * 3); if (U) A.u.set(U.array.subarray(0, c * 2), o * 2);
      for (i = 0; i < c; i++) { if (N) { A.n[(o + i) * 4] = Math.round(N.getX(i) * 32767); A.n[(o + i) * 4 + 1] = Math.round(N.getY(i) * 32767); A.n[(o + i) * 4 + 2] = Math.round(N.getZ(i) * 32767); }
        if (A.c) for (k = 0; k < 3; k++) { v = C ? (k ? k > 1 ? C.getZ(i) : C.getY(i) : C.getX(i)) : 1; A.c[(o + i) * 4 + k] = fl ? v : Math.round(Math.min(1, Math.max(0, v)) * 65535); } }
      for (i = 0; i < q; i++) A.i[io++] = (ix ? ix.getX(i) : i) + o; o += c; p.dispose();
    });
    return A;
  }
  function geometry(T, A, keepIndex) {
    var g = new T.BufferGeometry(), f = NS.dropArray, ip = new T.BufferAttribute(A.p, 3), n4 = new T.InterleavedBuffer(A.n, 4), uv = new T.BufferAttribute(A.u, 2), ix = new T.BufferAttribute(A.i, 1);
    g.setAttribute("position", ip); g.setAttribute("normal", new T.InterleavedBufferAttribute(n4, 3, 0, true)); g.setAttribute("uv", uv);
    if (A.c) { var c4 = new T.InterleavedBuffer(A.c, 4); g.setAttribute("color", new T.InterleavedBufferAttribute(c4, 3, 0, !(A.c instanceof Float32Array))); c4.onUpload(f); }
    g.setIndex(ix); g.computeBoundingSphere(); g.computeBoundingBox(); ip.onUpload(f); n4.onUpload(f); uv.onUpload(f); if (keepIndex) ix.usage = T.DynamicDrawUsage; else ix.onUpload(f); return g;
  }
  function meshOf(T, g, m, cast, rec) { var o = new T.Mesh(g, m); o.castShadow = cast; o.receiveShadow = rec; o.matrixAutoUpdate = false; return o; }

  /** 把好幾批同材質的排列接成一批（一次只處理一個材質） */
  function concat(L, col, fl) {
    if (L.length === 1 && (!col || L[0].c)) return L[0];
    var n = 0, m = 0, o = 0, io = 0, A; L.forEach(function (a) { n += a.p.length / 3; m += a.i.length; });
    A = { p: new Float32Array(n * 3), n: new Int16Array(n * 4), u: new Float32Array(n * 2), c: !col ? null : fl ? new Float32Array(n * 4) : new Uint16Array(n * 4), i: n > 65535 ? new Uint32Array(m) : new Uint16Array(m) };
    L.forEach(function (a) {
      var c = a.p.length / 3, k; A.p.set(a.p, o * 3); A.n.set(a.n, o * 4); A.u.set(a.u, o * 2);
      if (A.c) { if (!a.c) A.c.fill(fl ? 1 : 65535, o * 4, (o + c) * 4); else if (fl && !(a.c instanceof Float32Array)) for (k = 0; k < c * 4; k++) A.c[o * 4 + k] = a.c[k] / 65535; else A.c.set(a.c, o * 4); }
      for (k = 0; k < a.i.length; k++) A.i[io++] = a.i[k] + o; o += c;
    });
    return A;
  }
  function init(c) { return c._far || (c._far = { cells: new Map(), own: new Map(), acc: new Map(), blobs: 0, far: [], store: new Store(), root: c.root, queue: Promise.resolve(), lanes: [], stat: { near: 0, all: 0, far: 0 } }); }
  /** 把目前累積的零件收走：完整版壓縮後存起來，低面數版與常駐零件先留著，等 farBuild 合併。建圖途中可以呼叫很多次 */
  P.farFlush = function () {
    var c = this, T = c.THREE, L = init(c), now = new Map();
    c.batch.groups.forEach(function (g, key) {
      if (!g.parts.length) return; var acc = L.acc.get(key); if (!acc) L.acc.set(key, acc = { m: g.mat, cast: g.cast, rec: g.receive, keep: [], lo: [], col: false, fl: false });
      var m = g.mat, tex = !!(m.map || m.emissiveMap || m.alphaMap || m.isMeshBasicMaterial || m.isShaderMaterial), keep = [], F = new Map(), col = g.parts.some(function (p) { return !!p.attributes.color; }), own = L.own.get(m); if (!own) L.own.set(m, own = new Map());
      if (isData(g.parts)) acc.fl = true; var fl = acc.fl; if (col) acc.col = true;
      g.parts.forEach(function (p) {
        var b = box(p), e = hyp(b), nt = (p.index ? p.index.count : p.attributes.position.count) / 3, x = (b.min.x + b.max.x) / 2, z = (b.min.z + b.max.z) / 2, k = Math.floor(x / CELL) + "," + Math.floor(z / CELL), q = own.get(k);
        if (!q) own.set(k, q = { b: new T.Box3(), e: 0 }); q.b.union(b); q.e = Math.max(q.e, e);              // 給貼圖判斷距離用
        if (tex || fl || nt <= 14 || (nt <= 64 && e > 6) || e > 60) keep.push(p);
        else { var h = F.get(k); if (!h) F.set(k, h = { full: [], lo: bag(), b: new T.Box3() }); h.b.union(b); h.full.push(p); lower(p, h.lo); }
      });
      g.parts = []; if (keep.length) acc.keep.push(join(keep, col, fl));
      F.forEach(function (h, k) {
        var cell = L.cells.get(k), pc = now.get(k); if (!cell) L.cells.set(k, cell = { k: k, b: new T.Box3(), blobs: [], ranges: [], on: false, meshes: null }); cell.b.union(h.b);
        if (!pc) now.set(k, pc = { cell: cell, parts: [] }); pc.parts.push({ m: m, cast: g.cast, rec: g.receive, A: join(h.full, col) });
        if (h.lo.i.length) acc.lo.push([cell, pack(h.lo, col)]);
      });
    });
    c.batch.groups.clear();
    var all = [];
    now.forEach(function (pc) {                                                                   // 每一格這一批的零件合成一整塊資料
      var H = [], n = 0; pc.parts.forEach(function (q) { var r = { m: q.m, cast: q.cast, rec: q.rec, f: [] }; ["p", "u", "n", "c", "i"].forEach(function (a) { var v = q.A[a]; if (!v) return; r.f.push([a, n, v.length, v.constructor]); n += Math.ceil(v.byteLength / 4) * 4; }); r.src = q.A; H.push(r); });
      var B = new ArrayBuffer(n), bl = { id: "g" + (L.blobs++), head: H, data: B }; H.forEach(function (r) { r.f.forEach(function (f) { new f[3](B, f[1], f[2]).set(r.src[f[0]]); }); r.src = null; }); pc.cell.blobs.push(bl); all.push(bl); L.stat.all += n / 1048576; hold(L, n);
    });
    for (var i = 0; i < all.length; i += 8) (function (a) { L.queue = L.queue.then(function () { return Promise.all(a.map(function (q) { var nb = q.data.byteLength; return L.store.put(q.id, q.data).then(function () { q.data = null; hold(L, -nb); }); })); }); })(all.slice(i, i + 8));
  };
  /** 取代 batch.build（world-kit.js finish 呼叫）。回傳常駐網格 */
  P.farBuild = function (batch, root) {
    var c = this, T = c.THREE, out = [], L = init(c); c.farFlush();
    L.acc.forEach(function (g) {
      if (g.keep.length) { var o = meshOf(T, geometry(T, concat(g.keep, g.col, g.fl)), g.m, g.cast, g.rec); g.keep = null; root.add(o); out.push(o); }
      if (!g.lo.length) return;
      var A = concat(g.lo.map(function (q) { return q[1]; }), g.col, false), src = A.i.slice(), f = meshOf(T, geometry(T, A, true), g.m, false, g.rec), rec = { mesh: f, src: src }, s = 0; f.name = "far"; root.add(f); out.push(f); L.far.push(rec);
      g.lo.forEach(function (q) { q[0].ranges.push([rec, s, s += q[1].i.length]); }); g.lo = null; L.stat.far += (A.p.byteLength + A.n.byteLength + A.u.byteLength + (A.c ? A.c.byteLength : 0) + A.i.byteLength) / 1048576;
    });
    L.acc.clear();
    out.chunkInfo = { cell: CELL, meshes: out.length, parts: 0, indexed: true };
    return out;
  };
  /** 分段建圖（world.js 呼叫，it＝地圖 build 的產生器）：建完一村就存好、釋放，再建下一村。Q：玩家出生點 */
  P.buildStaged = async function (it, renderer, Q) {
    var c = this, L = init(c), t0 = 0; c.farTextures(renderer);
    async function rest() {                                                                     // 邊建邊存：等著存的資料不超過 CAP 就繼續建，只讓畫面喘口氣
      var t = performance.now(); c.farFlush(); if (L.tex) L.tex.tick(Q, true, true);
      await new Promise(function (ok) { setTimeout(ok, 0); }); await room(L, CAP, 1500); t0 += performance.now() - t;
    }
    c._later = [];                                                                               // 草地等進場後再長（world-real.js realBlades）
    while (!it.next().done) await rest();
    await rest();
    var J = c.railJobs, i; c.railJobs = [];                                                       // 欄杆、草皮、河岸：順序不變，累積一定數量就收一次
    for (i = 0; i < J.length; i++) { J[i](); J[i] = null; if (count(c.batch) > 3e5) await rest(); }
    await rest(); c._growList = c._later; c._later = null; L.staged = Math.round(t0);
  };
  /* 等著存檔、還佔在記憶體裡的量（L.held）；room：等它降到 cap 以下（最多 ms 毫秒） */
  var capq = /[?&]cap=(\d+)/.exec(w.location.search), CAP = (capq ? +capq[1] : 32) * 1048576;
  function hold(L, n) { L.held = (L.held || 0) + n; L.heldMax = Math.max(L.heldMax || 0, L.held); if (n < 0 && L.roomers) L.roomers = L.roomers.filter(function (r) { if (L.held > r.cap) return true; r.ok(); return false; }); }
  function room(L, cap, ms) { if ((L.held || 0) <= cap) return Promise.resolve(); return new Promise(function (ok) { (L.roomers || (L.roomers = [])).push({ cap: cap, ok: ok }); setTimeout(ok, ms); }); }
  /** 進場後長草（world.js 每幀呼叫）：離玩家近的先長，每幀最多約 5 毫秒 */
  P.growLater = function (Q) {
    var G = this._growList, t = performance.now(), k, b, d; if (!G || (!G.length && !G.cur)) return;
    if (!G.cur) { b = 1e9; G.forEach(function (g, i) { d = Math.hypot(g.x - Q.x, g.z - Q.z) - g.r; if (d < b) { b = d; k = i; } }); G.cur = G.splice(k, 1)[0]; G.it = G.cur.run(); }
    while (performance.now() - t < 5) if (G.it.next().done) { G.cur = G.it = null; if (!G.length) { this._growList = null; } break; }
  };
  function count(b) { var n = 0; b.groups.forEach(function (g) { g.parts.forEach(function (p) { n += p.attributes.position.count; }); }); return n; }
  function hideFar(cell, hide) { cell.ranges.forEach(function (r) { var at = r[0].mesh.geometry.index; if (hide) at.array.fill(0, r[1], r[2]); else at.array.set(r[0].src.subarray(r[1], r[2]), r[1]); at.needsUpdate = true; }); }
  function near(c, cell, Bs) {
    var L = c._far, T = c.THREE; cell.meshes = [];
    cell.blobs.forEach(function (bl, k) { bl.head.forEach(function (r) { var A = {}; r.f.forEach(function (f) { A[f[0]] = new f[3](Bs[k], f[1], f[2]).slice(); }); var o = meshOf(T, geometry(T, A), r.m, r.cast, r.rec); o.name = "near"; L.root.add(o); cell.meshes.push(o); }); });
    cell.on = true; hideFar(cell, true); L.stat.near++;
  }
  function away(c, cell) { cell.meshes.forEach(function (o) { c._far.root.remove(o); o.geometry.dispose(); }); cell.meshes = null; cell.on = false; hideFar(cell, false); c._far.stat.near--; }
  function dist(c, b, Q) { var d = b.distanceToPoint(Q), q = c._camPos; return q ? Math.min(d, b.distanceToPoint(q)) : d; }

  /** world.js 每幀呼叫；force＝開場前先把腳邊的都準備好 */
  P.updateFar = function (Q, force) {
    var c = this, L = c._far, now = performance.now(); if (!L || (!force && now - (L.t || 0) < 200)) return; L.t = now;
    var best = null, bd = 1e9, d;
    L.cells.forEach(function (cell) {
      d = dist(c, cell.b, Q); if (cell.on) { if (d > OUT) away(c, cell); return; } if (d > NEAR) { cell.want = false; return; } cell.want = true;
      if (cell.blobs.every(function (b) { return b.data; })) { near(c, cell, cell.blobs.map(function (b) { return b.data; })); return; } if (!cell.busy && d < bd) { bd = d; best = cell; }
    });
    if (best) { var k = best; k.busy = true; Promise.all(k.blobs.map(function (b) { return b.data || L.store.get(b.id).then(buf); })).then(function (B) { k.busy = false; if (k.want && !k.on) near(c, k, B); }).catch(function (e) { k.busy = false; k.want = false; w.console.warn(e); }); }
  };
  /** 開場前等資料存好（最多 ms 毫秒）；回傳 Promise。c._far.wait＝實際等了多久 */
  P.farReady = function (ms) {
    var L = this._far, t0 = performance.now(); if (!L) return Promise.resolve();
return room(L, CAP * 1.5, ms).then(function () { L.wait = Math.round(performance.now() - t0); });
  };
  P.farStat = function () { var L = this._far; return L ? { heldMB: Math.round((L.held || 0) / 1048576), heldMax: Math.round((L.heldMax || 0) / 1048576), waitMs: L.wait, stagedMs: L.staged, cells: L.cells.size, on: L.stat.near, farMB: +L.stat.far.toFixed(1), diskMB: +(L.store.bytes / 1048576).toFixed(1), mem: Object.keys(L.store.mem).length, tex: L.tex ? L.tex.stat() : null } : null; };

  /* ---------- 貼圖 ---------- */
  var FULLPX = 800, KEYS = ["map", "emissiveMap", "alphaMap", "normalMap", "roughnessMap", "metalnessMap", "aoMap", "bumpMap", "specularMap"];   // FULLPX：1 公尺的東西在 1 公尺外約佔幾個畫素（手機 2 倍螢幕，略寬）
  function pow2(n) { var p = 64; while (p < n) p *= 2; return p; }
  /** renderer 用來查 onBeforeCompile 加的貼圖；hero() 回傳玩家物件（不動角色的貼圖） */
  P.farTextures = function (renderer) {
    var c = this, L = c._far; if (!L || offT || L.tex) return; var T = c.THREE, pr = renderer.properties, rec = new Map(), sph = new T.Sphere(), seq = 0, X = L.tex = { n: 0, saved: 0, busy: 0 };
    function mul(k) { return /normal|rough|metal|bump|ao/i.test(k) ? 0.5 : 1; }
    function note(need, t, v) { if (t && t.isTexture && !t.isDataTexture && !t.isCubeTexture && !t.isRenderTargetTexture && !t.isVideoTexture) need.set(t, Math.max(need.get(t) || 0, v)); }
    function mats(m, need, d, e) {                                                             // d：距離；e：東西的大小（公尺）
      if (!m) return; var v = d < 25 ? 1e5 : FULLPX * e / d;                  // 需要的點數＝在畫面上佔幾點
      function one(t, k) {                                                                     // GLB 模型的貼圖是攤開的，不算重複鋪；重複鋪的貼圖：一張約 4 公尺；有設平鋪次數的（穹頂彩繪）依零件大小換算
        if (!t || !t.isTexture) return; var q = v, r; if (t.flipY === false) q = v * 0.9; else if (d >= 25 && t.wrapS === T.RepeatWrapping) { r = Math.abs(t.repeat.x * t.repeat.y); q = Math.max(64, FULLPX / d * (r > 1.5 && e > 8 ? Math.min(40, Math.max(4, 3 * e / Math.sqrt(r))) : 4)); }
        note(need, t, q * mul(k));
      }
      KEYS.forEach(function (k) { one(m[k], k); }); var U = m.uniforms || pr.get(m).uniforms, k; if (U) for (k in U) one(U[k] && U[k].value, k);
    }
    function scan(Q, early) {
      var need = new Map(), cam = c._camPos || Q;
      L.own.forEach(function (cells, m) { cells.forEach(function (q) { mats(m, need, dist(c, q.b, Q), q.e); }); });
      c.live.children.concat(c.scene.children.filter(function (o) { return /^(WaterTrial|GMLayout|Garden|EcoField)$/.test(o.name); })).forEach(function (ch) {   // 試煉平台、GM 佈置、種植區也一起
        if (ch.name === "Sky") { ch.traverse(function (o) { [].concat(o.material || []).forEach(function (m) { mats(m, need, 0, 1); }); }); return; }
        ch.traverse(function (o) {
          if (!o.material) return; var d = 0, e = 1;
          if (!ch.userData.zone && o.isSprite) { sph.center.setFromMatrixPosition(o.matrixWorld); e = Math.max(o.scale.x, o.scale.y); d = Math.max(0, Math.min(sph.center.distanceTo(Q), sph.center.distanceTo(cam)) - e / 2); }
          else if (!ch.userData.zone && o.geometry && !o.isSkinnedMesh) { var g = o.geometry; if (!g.boundingSphere) { if (!g.attributes.position) return; g.computeBoundingSphere(); } if (o.isInstancedMesh && !o.frustumCulled) d = 0; else { sph.copy(g.boundingSphere).applyMatrix4(o.matrixWorld); d = Math.max(0, Math.min(sph.center.distanceTo(Q), sph.center.distanceTo(cam)) - sph.radius); e = sph.radius * 2; } if (!(d >= 0)) d = 0; }
          [].concat(o.material).forEach(function (m) { mats(m, need, d, e); });
        });
      });
      /* 只當底稿、沒有直接貼在畫面上的貼圖（平鋪版都是從它複製的）：留小圖就好，之後真的用到會換回原圖 */
      function base(t) { if (t && t.isTexture && !need.has(t) && !pr.get(t).__webglTexture) note(need, t, 1); }
      if (early) return need;                                                                   // 建圖途中：還沒用到的先不動
      Object.keys(c.mats).forEach(function (k) { base(c.mats[k]); }); if (c.tex.each) c.tex.each(base);
      return need;
    }
    /* 同一張圖、同樣鋪法，卻分成 map 與 emissiveMap 兩份上傳：併成一份 */
    L.own.forEach(function (q, m) { var a = m.map, b = m.emissiveMap; if (a && b && a !== b && a.image && a.image === b.image && a.encoding === b.encoding && a.wrapS === b.wrapS && a.wrapT === b.wrapT && a.repeat.equals(b.repeat) && a.offset.equals(b.offset) && a.rotation === b.rotation) m.emissiveMap = a; });
    function size(im) { return im ? [im.naturalWidth || im.width || 0, im.naturalHeight || im.height || 0] : [0, 0]; }
    function toSmall(im, W, H) { var q = document.createElement("canvas"); q.width = W; q.height = H; var g = q.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(im, 0, 0, W, H); return q; }
    function set(t, im) { t.image = im; t.needsUpdate = true; }
    /* 原圖存一次就好：同一張畫布被好幾個貼圖共用（底圖、平鋪版、發光版）時共用同一筆 */
    var SRC = new WeakMap(), SMALL = new WeakMap(), LAST = new WeakMap();   // LAST：已經存過、換回原圖後沒再改過的，不重複存
    function source(im, z, url) {
      var o = SRC.get(im); if (o) return o; o = { W: z[0], H: z[1], id: "t" + (++seq), url: null, full: null, ref: null }; SRC.set(im, o);
      if (url) { o.url = url; return o; }                                                        // 圖檔：之後照網址再讀一次就好，不用存
      o.full = im; if (w.WeakRef) o.ref = new w.WeakRef(im); X.busy++; hold(L, o.W * o.H * 4);
      var ln = seq % 6; L.lanes[ln] = (L.lanes[ln] || L.queue).then(function () { var cv = o.full; if (!cv.toBlob) cv = toSmall(cv, o.W, o.H); return new Promise(function (ok, no) { cv.toBlob(function (b) { if (b) ok(b); else no(); }, "image/png"); }); }).then(function (b) { return L.store.put(o.id, b); }).then(function () { o.full = null; X.busy--; hold(L, -o.W * o.H * 4); }, function () { X.busy--; hold(L, -o.W * o.H * 4); });
      return o;
    }
    function shrink(t, s) {
      var im = t.image, z = size(im), k = s / Math.max(z[0], z[1]), W = Math.max(1, Math.round(z[0] * k)), H = Math.max(1, Math.round(z[1] * k)), o, sm;
      try { sm = toSmall(im, W, H); } catch (e) { rec.set(t, { bad: true }); return; }
      o = LAST.get(t); o = o && o.v === t.version ? o.o : source(im, z, t.__mfUrl || (im.tagName === "IMG" && /^(https?|\/)/.test(im.src) ? im.src : null)); SMALL.set(sm, o); set(t, sm); if (pr.get(t).__webglTexture) renderer.initTexture(t);   // 馬上換掉顯示卡裡的大圖（不在畫面上的東西不會自己更新）
      rec.set(t, { o: o, s: s, v: t.version }); X.n++; X.saved += (o.W * o.H - W * H) * 5.33 / 1048576;
    }
    function done(t, r) { X.n--; X.saved -= (r.o.W * r.o.H) * (1 - Math.pow(r.s / Math.max(r.o.W, r.o.H), 2)) * 5.33 / 1048576; rec.delete(t); }
    function grow(t, r) {
      var o = r.o, im = o.full; if (im) { done(t, r); set(t, im); LAST.set(t, { o: o, v: t.version }); return; }
      if (r.busy) return; r.busy = true; var v0 = t.version;
      L.lanes.push((o.url ? Promise.resolve(null) : L.store.get(o.id)).then(function (b) { return new Promise(function (ok, no) { var im = new Image(), u = o.url || URL.createObjectURL(b instanceof Blob ? b : new Blob([b])); im.onload = function () { if (o.url && size(im)[0] === o.W && size(im)[1] === o.H) return ok(im); var q = toSmall(im, o.W, o.H); if (!o.url) URL.revokeObjectURL(u); ok(q); }; im.onerror = no; im.src = u; }); })
        .then(function (q) { r.busy = false; if (rec.get(t) !== r || t.version !== v0) return; SRC.set(q, o); done(t, r); set(t, q); LAST.set(t, { o: o, v: t.version }); }).catch(function (e) { r.busy = false; w.console.warn("tex", e); })); if (L.lanes.length > 24) L.lanes.splice(6, 12);
    }
    X.stat = function () { return { small: X.n, savedMB: Math.round(X.saved), busy: X.busy }; };
    X.tick = function (Q, all, early) {
      var need = scan(Q, early), left = all ? 1e9 : 2;
      need.forEach(function (v, t) {
        var r = rec.get(t);
        if (r) {
          if (r.bad) return;
          if (t.version !== r.v) { var cv = r.o.full || (r.o.ref && r.o.ref.deref()); if (cv) { done(t, r); set(t, cv); rec.set(t, { bad: true }); } else r.v = t.version; return; }   // 有程式重畫了這張圖：換回它的畫布，之後不再縮
          if (v > r.s * 1.3) grow(t, r); return;
        }
        if (left <= 0) return; var d = Object.getOwnPropertyDescriptor(t, "image"), im = d && d.value, z, p = pr.get(t);
        if (d && d.get) { if (!t.__mfWH) return; z = t.__mfWH; } else { if (!im || !(im.tagName === "CANVAS" || im.tagName === "IMG" || (w.ImageBitmap && im instanceof w.ImageBitmap)) || (im.tagName === "IMG" && !im.complete)) return; z = size(im); }
        if (im && SMALL.has(im)) { var o = SMALL.get(im); rec.set(t, { o: o, s: Math.max(z[0], z[1]), v: t.version }); X.n++; X.saved += (o.W * o.H - z[0] * z[1]) * 5.33 / 1048576; return; }   // 從小圖複製出來的新貼圖：一樣可以換回原圖
        var mx = Math.max(z[0], z[1]), s = pow2(v); if (mx < 256 || s > mx / 2 || (p.__webglTexture && p.__version !== t.version)) return;
        left--; shrink(t, s);
      });
    };
  };
  P.updateFarTex = function (Q) { var X = this._far && this._far.tex, now = performance.now(); if (!X || now - (X.t || 0) < 1000) return; X.t = now; X.tick(Q); };
  NS.farOff = off;
})(window);
