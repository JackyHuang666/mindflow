/*!
 * MFWorld 區域按需載入（2026-12-27，B-64 第 2 項）
 *   規則（使用者定）：玩家沒有靠近的地點，不佔記憶體。走進去才建立，離開就釋放。
 *   用法（地圖建置時登記，不會馬上建）：
 *     ctx.zone({ id: "tree-2F", name: "2F 營運市場中心", want: function (P) { return true／false; }, build: function () { …照常用 ctx 的積木… } });
 *       want：依玩家位置 P 判斷現在需不需要這一區；build：和平常建地圖一樣，加進 ctx.live、phys、anims、interacts…都會自動記下來，釋放時移除。
 *   釋放：幾何、實例、只有這一區在用的貼圖、環境反射、碰撞、動畫、互動點、看板訂閱，以及這一區新增的共用快取。
 *   建立時玩家已經在裡面（傳送門）：先蓋一層過場，等貼圖載完再淡出。光梯會先建目的樓層，搭乘時就準備好。
 *   開關：?zone=0 全部照舊在進場時一次建好。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld; if (!NS || !NS.Ctx) return;
  var KEEP = 1500, WAIT = 3000, off = /[?&]zone=0(&|$)/.test(w.location.search), veil = null;

  NS.Ctx.prototype.zone = function (z) {
    if (off) { z.build(); return null; }
    (this.zones || (this.zones = [])).push(z); z.rec = null; z.seen = 0; return z;
  };

  /* 建立前後比對：哪些清單多了什麼（_c*、_p* 是碰撞的篩選快取，不算） */
  function lists(c) {
    var out = [];
    [c, c.phys].forEach(function (o) { Object.keys(o).forEach(function (k) { if (Array.isArray(o[k]) && k !== "zones" && !/^_[cp][a-z]$/.test(k)) out.push([o, k, o[k].length]); }); });
    var S = NS.Board && NS.Board.subs; if (S) Object.keys(S).forEach(function (k) { out.push([S, k, S[k].length]); });
    return out;
  }
  function build(c, z) {
    var t0 = performance.now(), own = new Set(Object.keys(c)), a = lists(c), mats = Object.keys(c.mats), n0 = c.root.children.length, n1 = c.live.children.length, err = null;
    try { z.build(); } catch (e) { err = e; }
    var had = new Map(); a.forEach(function (q) { if (!had.has(q[0])) had.set(q[0], {}); had.get(q[0])[q[1]] = q[2]; });
    var rec = { items: [], objs: c.root.children.slice(n0).concat(c.live.children.slice(n1)), keys: Object.keys(c.mats).filter(function (k) { return mats.indexOf(k) < 0; }), ms: 0, at: performance.now() };
    lists(c).forEach(function (q) { var from = (had.get(q[0]) || {})[q[1]] || 0, add = q[0][q[1]].slice(from); if (add.length) rec.items.push([q[0], q[1], add]); });
    rec.props = Object.keys(c).filter(function (k) { return !own.has(k) && c[k] && typeof c[k] === "object" && !Array.isArray(c[k]); });   // 例：ctx.treeHall2G＝這一層的群組，不清掉就整層留在記憶體
    rec.objs.forEach(function (o) { o.userData.zone = z.id; });
    z.rec = rec; c.phys._cc = null; c.phys._pn = null;                              // 碰撞篩選快取重算
    if (err) { w.console.error("zone " + z.id, err); free(c, z); z.bad = true; return; }
    rec.items.forEach(function (q) { if (q[0] === c && q[1] === "todHooks" && c._tod) q[2].forEach(function (f) { f(c._tod); }); });   // 補上目前時段的明暗
    rec.ms = Math.round(performance.now() - t0); z.count = (z.count || 0) + 1;
  }
  function texturesOf(root, T, M) {
    root.traverse(function (o) { if (o.material) [].concat(o.material).forEach(function (m) {
      if (!m || M.has(m)) return; M.add(m); var k, v; for (k in m) if (m[k] && m[k].isTexture) T.add(m[k]);
      if (m.uniforms) for (k in m.uniforms) { v = m.uniforms[k] && m.uniforms[k].value; if (v && v.isTexture) T.add(v); } }); });
  }
  function free(c, z) {
    var rec = z.rec; if (!rec) return; z.rec = null;
    rec.objs.forEach(function (o) { if (o.parent) o.parent.remove(o); });
    var T = new Set(), M = new Set(), T2 = new Set(), M2 = new Set(); rec.objs.forEach(function (o) { texturesOf(o, T, M); }); texturesOf(c.scene, T2, M2);   // 其他地方還在用的不動
    rec.items.forEach(function (q) { var L = q[0][q[1]]; if (L) q[2].forEach(function (x) { if (q[1] === "glowables" && (x.far || M2.has(x.m))) return; var i = L.lastIndexOf(x); if (i >= 0) L.splice(i, 1); if (q[1] === "indoorEnvs" && x.rt) x.rt.dispose(); }); });
    rec.props.forEach(function (k) { delete c[k]; });
    c.phys._cc = null; c.phys._pn = null;
    rec.keys.forEach(function (k) { var m = c.mats[k]; if (!m || M2.has(m) || T2.has(m)) return; if (m.isTexture) T.add(m); delete c.mats[k]; });
    rec.objs.forEach(function (o) { o.traverse(function (m) { if (m.geometry) m.geometry.dispose(); if (m.isInstancedMesh) m.dispose(); }); });
    T.forEach(function (t) { var d = Object.getOwnPropertyDescriptor(t, "image"); if (!T2.has(t) && !(d && d.get)) { t.dispose(); if (z.far && c.tex.drop) c.tex.drop(t); } });   // 共用快取的貼圖還留著原稿，下次用到會自動重新上傳
  }
  /* ---------- 遠景版：建築類（從遠處看得到）。第一次照常建，順便把零件依格子合併成低面數模型常駐；完整版走近才建、走遠釋放 ---------- */
  var PLANT = ["tree", "bush", "flowerBed", "realTree", "realBush", "realFlowers", "realCypress", "light", "glowSprite", "runeRing"];   // 樹、花、點光源、光暈不跟著卸載（避免位置改變、著色器重編；光暈共用一張小圖，很省）
  function noop() { return null; }
  /** z：{ id, name, x, z（公尺）, near, out, build, cell }；回傳 build() 的結果（例如大門位置） */
  NS.Ctx.prototype.farZone = function (z) {
    var c = this, B = c.batch.constructor, main = c.batch, first = true, ret;
    if (off || !this.zone) return z.build();
    var run = z.build;
    z.build = function () {
      var b = new B(c.THREE), n1 = c.live.children.length, own = {}, k, ph = c.phys, keep = {}, jobs = [c.railJobs.length, (c.lateJobs || []).length];
      PLANT.forEach(function (n) { if (!c[n]) return; own[n] = c[n]; c[n] = first ? function () { var s = c.batch; c.batch = main; try { return own[n].apply(c, arguments); } finally { c.batch = s; } } : noop; });
      if (!first) for (k in ph) if (Array.isArray(ph[k])) keep[k] = ph[k].length;
      var sv = c.batch; c.batch = b; try { ret = run(); } finally { c.batch = sv; PLANT.forEach(function (n) { if (own[n]) delete c[n]; }); }
      if (!first) { for (k in keep) ph[k].length = keep[k]; c.railJobs.length = jobs[0]; if (c.lateJobs) c.lateJobs.length = jobs[1]; }     // 碰撞一直都在，不重複加
      if (first) z.lod = simplify(c, b, c.live.children.slice(n1), z.cell || 1);
      b.build(c.live, c.phone || c.low).forEach(function (m) { if (m.material.userData.alphaCard) m.customDepthMaterial = new c.THREE.MeshDepthMaterial({ depthPacking: c.THREE.RGBADepthPacking, map: m.material.map, alphaTest: 0.45 }); });
    };
    z.far = true; z.want = function (P) {
      var q = c._camPos, d = Math.hypot(P.x - z.x, P.z - z.z); if (q) d = Math.min(d, Math.hypot(q.x - z.x, q.z - z.z));
      return d < (z.rec && z.on ? z.out : z.near) ? (d < z.near * 0.6 && !z.rec ? 2 : 1) : 0; };
    c.zone(z);
    build(c, z); if (z.rec) { z.rec.items = z.rec.items.filter(function (q) { return q[0] !== c.phys && !/^(railJobs|lateJobs|lights|_realLod|_realThin)$/.test(q[1]); }); z.rec.objs = z.rec.objs.filter(function (o) { return !o.isLight; }); show(z, false); }
    first = false; z.re = function () { var had = c.mats, a = c.anims.length, neu = {}; z.rec.keys.forEach(function (n) { neu[n] = had[n]; }); c.mats = neu; try { if (c.realism) c.realism(); } finally { c.mats = had; c.anims.length = a; } if (c._tod) c.applyTime(c._tod); };
    c.live.add(z.lod); z.lod.userData.zone = z.id; return ret;
  };
  function show(z, on) { z.on = on; z.rec && z.rec.objs.forEach(function (o) { o.visible = on; }); if (z.lod) z.lod.visible = !on; }
  /* 有圖案的零件（窗牆、彩繪玻璃、旗幟、大門、徽章）保留原形，貼圖縮小；其他細碎零件（柱、欄杆、拱線）依 cell 公尺的格子合併頂點 */
  function simplify(c, b, live, cell) {
    var THREE = c.THREE, G = new THREE.Group(), S = { v: new Map(), t: new Set(), i: [], f: [] }, tx = new Map(), I = new THREE.Matrix4(); G.name = "FarLOD";
    function small(t) {
      var im = t.image, k = im && im.width ? Math.min(1, 128 / Math.max(im.width, im.height)) : 1, q = tx.get(t); if (q) return q; if (k === 1) { tx.set(t, t); return t; }
      var cv = document.createElement("canvas"); cv.width = Math.max(4, Math.round(im.width * k)); cv.height = Math.max(4, Math.round(im.height * k)); cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height);
      q = new THREE.CanvasTexture(cv); q.encoding = t.encoding; q.wrapS = t.wrapS; q.wrapT = t.wrapT; q.repeat.copy(t.repeat); q.offset.copy(t.offset); tx.set(t, q); return q;
    }
    function mesh(g, m) { var o = new THREE.Mesh(g, m); o.receiveShadow = o.castShadow = o.matrixAutoUpdate = false; G.add(o); return o; }
    function copyMat(m) {
      var q = m.clone(); ["map", "emissiveMap", "alphaMap"].forEach(function (k) { if (q[k]) q[k] = small(m[k]); }); ["normalMap", "roughnessMap", "metalnessMap", "aoMap", "bumpMap"].forEach(function (k) { if (q[k]) q[k] = null; });
      c.glowables.slice().forEach(function (e) { if (e.m === m) c.glowables.push({ m: q, base: e.base, kind: e.kind, far: true }); }); return q;                    // 夜晚一樣會變亮
    }
    b.groups.forEach(function (g) {
      var m = g.mat; if (m.map || m.emissiveMap || m.isMeshBasicMaterial) { var bb = new b.constructor(THREE); g.parts.forEach(function (p) { bb.add(p, copyMat.q && copyMat.q.k === m ? copyMat.q.v : (copyMat.q = { k: m, v: copyMat(m) }).v, I, { cast: false, receive: false }); }); bb.build(G, c.phone || c.low); return; }
      var cr = m.color; g.parts.forEach(function (p) {
        var P = p.attributes.position, ix = p.index, n = P.count, map = new Array(n), i, k, e, big = (ix ? ix.count : n) <= 192; if (big) { if (!p.boundingBox) p.computeBoundingBox(); var z0 = p.boundingBox; big = Math.max(z0.max.x - z0.min.x, z0.max.y - z0.min.y, z0.max.z - z0.min.z) > 6; }   // 大面積的牆、台基、屋頂不簡化：平面移位會蓋住貼在上面的門窗
        for (i = 0; i < n; i++) {
          k = big ? "#" + (S.u = (S.u || 0) + 1) : Math.round(P.getX(i) / cell) + "," + Math.round(P.getY(i) / cell) + "," + Math.round(P.getZ(i) / cell); e = S.v.get(k); if (!e) S.v.set(k, e = { x: 0, y: 0, z: 0, r: 0, g: 0, b: 0, n: 0, i: -1 });
          e.x += P.getX(i); e.y += P.getY(i); e.z += P.getZ(i); e.r += cr.r * 0.8; e.g += cr.g * 0.8; e.b += cr.b * 0.8; e.n++; map[i] = e;
        }
        for (i = 0; i < (ix ? ix.count : n); i += 3) {
          var A = map[ix ? ix.getX(i) : i], C = map[ix ? ix.getX(i + 1) : i + 1], D = map[ix ? ix.getX(i + 2) : i + 2]; if (A === C || C === D || A === D) continue;
          [A, C, D].forEach(function (v) { if (v.i < 0) v.i = S.i.push(v) - 1; }); var o = [A.i, C.i, D.i].sort(function (x, y) { return x - y; }), key = o[0] * 4e10 + o[1] * 2e5 + o[2]; if (S.t.has(key)) continue; S.t.add(key); S.f.push(A.i, C.i, D.i);
        }
      });
    });
    if (S.f.length) {
      var n = S.i.length, p = new Float32Array(n * 3), q = new Uint8Array(n * 3), g = new THREE.BufferGeometry();
      S.i.forEach(function (v, i) { p[i * 3] = v.x / v.n; p[i * 3 + 1] = v.y / v.n; p[i * 3 + 2] = v.z / v.n; q[i * 3] = Math.min(255, v.r / v.n * 255); q[i * 3 + 1] = Math.min(255, v.g / v.n * 255); q[i * 3 + 2] = Math.min(255, v.b / v.n * 255); });
      g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("color", new THREE.BufferAttribute(q, 3, true)); g.setIndex(new THREE.BufferAttribute(n < 65535 ? new Uint16Array(S.f) : new Uint32Array(S.f), 1)); g.computeBoundingSphere();
      mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide, flatShading: true }));
    }
    live.forEach(function (o) { if (!o.isMesh || o.isInstancedMesh) return; o.updateMatrix(); mesh(o.geometry.clone().applyMatrix4(o.matrix), copyMat(o.material)).renderOrder = o.renderOrder; });   // 徽章、水晶（遠處不轉動）
    return G;
  }
  function waiting(z) { var T = new Set(), M = new Set(), n = 0; z.rec.objs.forEach(function (o) { texturesOf(o, T, M); }); T.forEach(function (t) { if (!t.image) n++; }); return n; }
  function ready(z) { if (!z.far || !z.rec) return; z.rec.items = z.rec.items.filter(function (q) { return !/^(railJobs|lateJobs|lights|_realLod|_realThin)$/.test(q[1]); }); z.re(); show(z, true); }
  function cover(txt) {
    if (!veil) { veil = document.createElement("div"); veil.setAttribute("style", "position:fixed;inset:0;z-index:57;display:flex;align-items:center;justify-content:center;background:#2a1c10;color:#ffe9bd;font:600 18px/1.5 system-ui,'Noto Sans TC',sans-serif;pointer-events:none;transition:opacity .35s"); document.body.appendChild(veil); }
    veil.textContent = "進入 " + txt; veil.style.opacity = "1"; veil.hidden = false; veil.style.display = "flex";
  }

  /** world.js 每幀呼叫（在移動、傳送之後、繪製之前）。P：玩家位置 */
  NS.Ctx.prototype.updateZones = function (P) {
    var c = this, Z = this.zones, now = performance.now(), i, z, V = this._veil; if (!Z) return;
    if (V) {
      if (V.step === 0) { V.step = 1; return; }                                                 // 先讓過場畫出來，下一幀才建
      if (!V.z.rec && !V.z.bad) { build(c, V.z); ready(V.z); }
      if (V.z.bad || !V.z.rec || !waiting(V.z) || performance.now() - V.t > WAIT) { if (V.step++ > 3) { veil.style.opacity = "0"; setTimeout(function () { if (!c._veil) veil.style.display = "none"; }, 400); this._veil = null; } }
      return;
    }
    for (i = 0; i < Z.length; i++) {
      z = Z[i]; var need = z.want(P);                                                           // 2＝人已經在裡面；1＝快到了，先準備
      if (need) { z.seen = now; if (!z.rec && !z.bad) { if (need === 2) { cover(z.name || ""); this._veil = { z: z, t: performance.now(), step: 0 }; } else { build(c, z); ready(z); } return; } if (z.far && z.rec && !z.on) show(z, true); }
      else if (z.rec && now - z.seen > KEEP) { free(c, z); if (z.far) show(z, false); return; }
    }
  };
  /** 這個項目（例如 indoorEnvs 的一筆）所屬的區域是不是還在載貼圖（最多等 WAIT） */
  NS.Ctx.prototype.zoneLoading = function (item) {
    var Z = this.zones || [], i, j; for (i = 0; i < Z.length; i++) if (Z[i].rec) for (j = 0; j < Z[i].rec.items.length; j++) if (Z[i].rec.items[j][2].indexOf(item) >= 0) return performance.now() - Z[i].rec.at < WAIT && waiting(Z[i]) > 0;
    return false;
  };
  NS.Ctx.prototype.zoneStat = function () { return (this.zones || []).filter(function (z) { return z.rec; }).map(function (z) { return { id: z.id, ms: z.rec.ms }; }); };
})(window);
