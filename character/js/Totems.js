/*!
 * Totems — 圖騰（天穹聖眼的傳送點）：走到旁邊就解鎖，記在這台裝置（localStorage["mf-totem-<地圖>"]）；練習場與 3D 學院共用
 *
 *   var T = new MFChar.Totems({ THREE, parent, id: "academy", vfx, toast, block: function (x, y, z, r, h) {} });
 *   T.add({ id, name, x, y, z, ax, az, yaw })   x、z 圖騰的位置；ax、az 傳送過來時站的位置；yaw 站好後面向
 *   T.update(dt, 玩家位置)；T.list → [{ ..., on 已解鎖 }]；T.unlock(id)
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, NEAR = 3;
  function Totems(o) { this.o = o; this.list = []; this.key = "mf-totem-" + o.id; this.got = {}; this.t = 0; try { this.got = JSON.parse(w.localStorage.getItem(this.key) || "{}") || {}; } catch (e) {} this.M = null; }
  var P = Totems.prototype;
  P.mats = function () {
    if (this.M) return this.M; var T = this.o.THREE; function m(c, r, mt, em) { var q = new T.MeshStandardMaterial({ color: new T.Color(c).convertSRGBToLinear(), roughness: r, metalness: mt }); if (em) { q.emissive = new T.Color(em).convertSRGBToLinear(); q.toneMapped = false; } return q; }
    return (this.M = { stone: m("#e9e4d8", 0.75, 0), gold: m("#d9a63a", 0.35, 0.75), on: m("#ffd46a", 0.3, 0, "#ffc23a"), off: m("#8b93a3", 0.5, 0, "#2b3242") });
  };
  P.add = function (t) {
    var T = this.o.THREE, M = this.mats(), g = new T.Group(); function a(geo, mt, y, ry) { var m = new T.Mesh(geo, mt); m.position.y = y; if (ry) m.rotation.y = ry; m.castShadow = m.receiveShadow = true; g.add(m); return m; }
    if (!this.G) this.G = { b: new T.CylinderGeometry(0.50, 0.58, 0.16, 8), c: new T.CylinderGeometry(0.36, 0.44, 0.14, 8), p: new T.CylinderGeometry(0.17, 0.26, 0.95, 8), r: new T.TorusGeometry(0.235, 0.028, 6, 24).rotateX(Math.PI / 2), k: new T.CylinderGeometry(0.29, 0.17, 0.16, 8), x: new T.OctahedronGeometry(0.17, 0), h: new T.TorusGeometry(0.29, 0.016, 6, 32) }; var G = this.G;
    a(G.b, M.stone, 0.08); a(G.c, M.stone, 0.23); a(G.p, M.stone, 0.77); a(G.r, M.gold, 0.48); a(G.r, M.gold, 1.08).scale.setScalar(0.86); a(G.k, M.gold, 1.32); t.on = !!this.got[t.id]; t.gem = a(G.x, t.on ? M.on : M.off, 1.74); t.gem.scale.set(1, 1.45, 1); t.halo = a(G.h, M.gold, 1.74);
    g.position.set(t.x, t.y, t.z); g.name = "Totem:" + t.id; t.g = g; this.o.parent.add(g); if (this.o.block) this.o.block(t.x, t.y, t.z, 0.5, 1.7); this.list.push(t); return t;
  };
  P.unlock = function (id) {
    var t = this.list.filter(function (q) { return q.id === id; })[0], v = this.o.vfx, T = this.o.THREE; if (!t || t.on) return false; t.on = true; this.got[id] = 1; t.gem.material = this.mats().on; try { w.localStorage.setItem(this.key, JSON.stringify(this.got)); } catch (e) {}
    if (v) v.burst({ pos: new T.Vector3(t.x, t.y + 1.7, t.z), count: v.low ? 14 : 36, speed: [0.8, 3], life: [0.6, 1.3], size: [0.12, 0.02], color: [0xffffff, 0xffc83a], up: 0.8, drag: 1.8 });
    if (this.o.toast) this.o.toast("解鎖圖騰：" + t.name + "（" + this.list.filter(function (q) { return q.on; }).length + "/" + this.list.length + "）"); return true;
  };
  P.update = function (dt, p) {
    this.t += dt; for (var i = 0; i < this.list.length; i++) { var t = this.list[i], d = Math.hypot(p.x - t.x, p.z - t.z); if (d > 60) continue; t.gem.rotation.y = this.t * 0.9 + i; t.gem.position.y = 1.74 + Math.sin(this.t * 1.8 + i) * 0.04; t.halo.rotation.set(this.t * 0.7, this.t * 0.5 + i, 0); if (!t.on && d < NEAR && Math.abs(p.y - t.y) < 1.5) this.unlock(t.id); }
  };
  /** 在 (x, z) 旁邊找一個放得下圖騰的空位；free(x, z) → 高度或 null */
  Totems.spot = function (x, z, yaw, free) { var R = [2, 2.6, 3.2, 1.7], A = [1.57, -1.57, 2.2, -2.2, 0.9, -0.9, 3.14], i, j, a, y; for (i = 0; i < R.length; i++) for (j = 0; j < A.length; j++) { a = yaw + A[j]; y = free(x + Math.sin(a) * R[i], z + Math.cos(a) * R[i]); if (y != null) return { x: x + Math.sin(a) * R[i], y: y, z: z + Math.cos(a) * R[i] }; } return null; };
  NS.Totems = Totems;
})(window);
