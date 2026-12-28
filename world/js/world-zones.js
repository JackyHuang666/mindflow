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
    rec.items.forEach(function (q) { var L = q[0][q[1]]; if (L) q[2].forEach(function (x) { var i = L.lastIndexOf(x); if (i >= 0) L.splice(i, 1); if ((q[1] === "indoorEnvs" || q[1] === "mirrors") && x.rt) x.rt.dispose(); }); });
    rec.props.forEach(function (k) { delete c[k]; });
    c.phys._cc = null; c.phys._pn = null;
    rec.objs.forEach(function (o) { if (o.parent) o.parent.remove(o); });
    var T = new Set(), M = new Set(), T2 = new Set(), M2 = new Set(); rec.objs.forEach(function (o) { texturesOf(o, T, M); }); texturesOf(c.scene, T2, M2);   // 其他地方還在用的不動
    rec.keys.forEach(function (k) { var m = c.mats[k]; if (!m || M2.has(m) || T2.has(m)) return; if (m.isTexture) T.add(m); delete c.mats[k]; });
    rec.objs.forEach(function (o) { o.traverse(function (m) { if (m.geometry) m.geometry.dispose(); if (m.isInstancedMesh) m.dispose(); }); });
    T.forEach(function (t) { var d = Object.getOwnPropertyDescriptor(t, "image"); if (!T2.has(t) && !(d && d.get)) t.dispose(); });   // 共用快取的貼圖還留著原稿，下次用到會自動重新上傳
  }
  function waiting(z) { var T = new Set(), M = new Set(), n = 0; z.rec.objs.forEach(function (o) { texturesOf(o, T, M); }); T.forEach(function (t) { if (!t.image) n++; }); return n; }
  function cover(txt) {
    if (!veil) { veil = document.createElement("div"); veil.setAttribute("style", "position:fixed;inset:0;z-index:57;display:flex;align-items:center;justify-content:center;background:#2a1c10;color:#ffe9bd;font:600 18px/1.5 system-ui,'Noto Sans TC',sans-serif;pointer-events:none;transition:opacity .35s"); document.body.appendChild(veil); }
    veil.textContent = "進入 " + txt; veil.style.opacity = "1"; veil.hidden = false; veil.style.display = "flex";
  }

  /** world.js 每幀呼叫（在移動、傳送之後、繪製之前）。P：玩家位置 */
  NS.Ctx.prototype.updateZones = function (P) {
    var c = this, Z = this.zones, now = performance.now(), i, z, V = this._veil; if (!Z) return;
    if (V) {
      if (V.step === 0) { V.step = 1; return; }                                                 // 先讓過場畫出來，下一幀才建
      if (!V.z.rec && !V.z.bad) build(c, V.z);
      if (V.z.bad || !V.z.rec || !waiting(V.z) || performance.now() - V.t > WAIT) { if (V.step++ > 3) { veil.style.opacity = "0"; setTimeout(function () { if (!c._veil) veil.style.display = "none"; }, 400); this._veil = null; } }
      return;
    }
    for (i = 0; i < Z.length; i++) {
      z = Z[i]; var need = z.want(P);                                                           // 2＝人已經在裡面；1＝快到了，先準備
      if (need) { z.seen = now; if (!z.rec && !z.bad) { if (need === 2) { cover(z.name || ""); this._veil = { z: z, t: performance.now(), step: 0 }; } else build(c, z); return; } }
      else if (z.rec && now - z.seen > KEEP) { free(c, z); return; }
    }
  };
  /** 這個項目（例如 indoorEnvs 的一筆）所屬的區域是不是還在載貼圖（最多等 WAIT） */
  NS.Ctx.prototype.zoneLoading = function (item) {
    var Z = this.zones || [], i, j; for (i = 0; i < Z.length; i++) if (Z[i].rec) for (j = 0; j < Z[i].rec.items.length; j++) if (Z[i].rec.items[j][2].indexOf(item) >= 0) return performance.now() - Z[i].rec.at < WAIT && waiting(Z[i]) > 0;
    return false;
  };
  NS.Ctx.prototype.zoneStat = function () { return (this.zones || []).filter(function (z) { return z.rec; }).map(function (z) { return { id: z.id, ms: z.rec.ms }; }); };
})(window);
