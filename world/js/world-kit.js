/*!
 * MFWorld Kit — SWT MindFlow 3D 地圖共用工具（three.js r128，全部程式生成，不需要外部模型檔）
 *
 *   var c = MFWorld.createContext(THREE, scene, { quality: "mid" });
 *   c.island({...}); c.bridge({...}); c.terrace({...}); c.ramp({...});    // 可走的地面＋外觀＋欄杆
 *   c.tree(...); c.glassDome(...); c.palace(...) ...                       // 建築與景物（自動加入碰撞）
 *   c.finish();                                                            // 產生欄杆、把靜態網格依材質合併
 *   每幀：c.update(t, dt)                                                   // 瀑布、光環、地球等動畫
 *
 * 新地圖只要另寫一個 maps/<名稱>.js 呼叫這些積木，不用改這個檔案。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld = w.MFWorld || {};
  NS.maps = NS.maps || {};

  /* ================================================================ 小工具 */
  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function segDist(px, pz, ax, az, bx, bz) {
    var dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz, t = L ? clamp(((px - ax) * dx + (pz - az) * dz) / L, 0, 1) : 0;
    var qx = ax + dx * t - px, qz = az + dz * t - pz;
    return { d: Math.sqrt(qx * qx + qz * qz), t: t };
  }
  /** 浮島懸崖的截面：上半部幾乎垂直（帶兩道岩階），下半部才收尖；k＝0（頂）～1（底） */
  function cliffR(k) {
    if (k < 0.58) return 1 - k * 0.08 + (k > 0.16 && k < 0.22 ? 0.05 : 0) - (k > 0.22 ? 0.035 : 0) + (k > 0.36 && k < 0.41 ? 0.04 : 0) - (k > 0.41 ? 0.03 : 0);
    var u = (k - 0.58) / 0.42; return Math.max(0.04, (0.92 - 0.06) * (1 - Math.pow(u, 1.35)) + 0.04 * (1 - u));
  }
  NS.inArc = function (a, g) { if (!g) return false; var d = a - (g[0] + g[1]) / 2; d = Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); return d < (g[1] - g[0]) / 2; };   // 角度是否在 [起, 迄] 之間
  NS.util = { rng: rng, clamp: clamp, segDist: segDist, cliffR: cliffR };

  /* ================================================================ 物理：可走區域（地面高度）＋障礙物 */
  function Physics() {
    this.regions = [];   // {type:'circle'|'rect'|'path', ...}
    this.circles = [];   // 圓柱障礙 {x,z,r,base,top}
    this.boxes = [];     // 方形障礙 {x,z,hw,hd,rot,base,top}
    this.solids = [];    // 給鏡頭用的實心體（浮島、平台）{x,z,rx,rz,top,bottom}
    this.prev = { x: 0, z: 0 };
    this.stepUp = 0.45;
  }
  Physics.prototype.addCircle = function (x, z, r, h, tag) { var g = { type: "circle", x: x, z: z, r: r, h: h, tag: tag }; this.regions.push(g); return g; };
  /** ext：坡道兩端往外多延伸的長度（高度維持端點值），讓坡道和相接的平台重疊、不會留下走不過去的縫 */
  Physics.prototype.addRect = function (x, z, wd, dp, rot, h0, h1, tag, ext) {
    var g = { type: "rect", x: x, z: z, hw: wd / 2, hd: dp / 2, ext: ext || 0, rot: rot || 0, h0: h0, h1: h1 == null ? h0 : h1, tag: tag, c: Math.cos(rot || 0), s: Math.sin(rot || 0) };
    this.regions.push(g); return g;
  };
  Physics.prototype.addPath = function (pts, width, tag) { var g = { type: "path", pts: pts, hw: width / 2, tag: tag }; this.regions.push(g); return g; };
  /** 區域在 (x,z) 的地面高度；m 是往內縮的距離（角色半徑），負數＝往外擴 */
  Physics.prototype.heightIn = function (g, x, z, m) {
    if (g.type === "grid") {                                                         // 格子自己的地面高度：雙線性內插（放大後階梯才不會一格一格跳）
      var G = g.g, gq = this.gridCell(G, x, z), gh = gq >= 0 ? G.hts[gq] : NaN; if (gh !== gh) return null;
      var ddx = x - G.x, ddz = z - G.z, fx = (ddx * G.c - ddz * G.s + G.half) / G.cell - 0.5, fz = (ddx * G.s + ddz * G.c + G.half) / G.cell - 0.5;
      var i0 = Math.floor(fx), j0 = Math.floor(fz), tx = fx - i0, tz = fz - j0;
      var V = function (i, j) { if (i < 0 || j < 0 || i >= G.n || j >= G.n) return G.floor; var q = j * G.n + i, v = G.hts[q]; return v === v ? v : G.solidEdge ? gh : G.floor; };   // solidEdge：格子邊緣維持自己的高度，不往最低處掉
      return (V(i0, j0) * (1 - tx) + V(i0 + 1, j0) * tx) * (1 - tz) + (V(i0, j0 + 1) * (1 - tx) + V(i0 + 1, j0 + 1) * tx) * tz;
    }
    if (g.type === "circle") { var dx = x - g.x, dz = z - g.z; return dx * dx + dz * dz <= (g.r - m) * (g.r - m) ? g.h : null; }
    if (g.type === "rect") {
      var lx = (x - g.x) * g.c - (z - g.z) * g.s, lz = (x - g.x) * g.s + (z - g.z) * g.c;   // 世界 → 區域座標（rot 為繞 Y 軸）
      if (Math.abs(lx) > g.hw - m || Math.abs(lz) > g.hd + g.ext - m) return null;
      return g.h0 + (g.h1 - g.h0) * clamp((lz + g.hd) / (2 * g.hd), 0, 1);
    }
    var best = null, bd = 1e9, p = g.pts;
    for (var i = 0; i < p.length - 1; i++) {
      if (i === 0 && g.noCap0 && (x - p[0][0]) * (p[1][0] - p[0][0]) + (z - p[0][1]) * (p[1][1] - p[0][1]) < 0) continue;   // 起點不加圓頭（接光梯洞口時，橋面不能蓋到洞口）
      var r = segDist(x, z, p[i][0], p[i][1], p[i + 1][0], p[i + 1][1]);
      if (r.d <= g.hw - m && r.d < bd) { bd = r.d; best = p[i][2] + (p[i + 1][2] - p[i][2]) * r.t; }
    }
    return best;
  };
  /** 地面高度：只接受「不高於 y＋台階高度」的區域，取最高者；y 省略時取最高 */
  Physics.prototype.groundAt = function (x, z, y, m) {
    var best = null, lim = y == null ? 1e9 : y + this.stepUp;
    for (var i = 0; i < this.regions.length; i++) {
      var h = this.heightIn(this.regions[i], x, z, m || 0);
      if (h != null && this.regions[i].lock && y != null && Math.abs(h - y) < 1) return h;   // 行進中的光梯平台：乘客跟著平台走，不會被經過的樓板接走
      if (h != null && h <= lim && (best == null || h > best)) best = h;
    }
    return best;
  };
  /** (x,z) 是否在 owner 以外的任何區域或障礙物裡（欄杆遇到通道、建築就自動留缺口） */
  Physics.prototype.covered = function (x, z, owner, pad) {
    for (var i = 0; i < this.regions.length; i++) { var g = this.regions[i]; if (g !== owner && this.heightIn(g, x, z, -pad) != null) return true; }
    return this.blocked(x, z, null, pad * 0.5);
  };
  Physics.prototype.blocked = function (x, z, y, pad) {
    pad = pad || 0;
    if (this.grids && this.gridHit(x, z, y, pad)) return true;
    for (var i = 0; i < this.circles.length; i++) { var c = this.circles[i]; if (y != null && (y > c.top || y < c.base - 1.2)) continue; var dx = x - c.x, dz = z - c.z; if (dx * dx + dz * dz < (c.r + pad) * (c.r + pad)) return true; }
    for (var j = 0; j < this.boxes.length; j++) {
      var b = this.boxes[j]; if (y != null && (y > b.top || y < b.base - 1.2)) continue;
      var lx = (x - b.x) * Math.cos(b.rot) - (z - b.z) * Math.sin(b.rot), lz = (x - b.x) * Math.sin(b.rot) + (z - b.z) * Math.cos(b.rot);
      if (Math.abs(lx) < b.hw + pad && Math.abs(lz) < b.hd + pad) return true;
    }
    return false;
  };
  Physics.prototype.addCircleObstacle = function (x, z, r, base, top) { this.circles.push({ x: x, z: z, r: r, base: base, top: top }); };
  Physics.prototype.addBoxObstacle = function (x, z, wd, dp, rot, base, top) { this.boxes.push({ x: x, z: z, hw: wd / 2, hd: dp / 2, rot: rot || 0, base: base, top: top }); };
  Physics.prototype.walkable = function (x, z, y, r) {
    var m = r * 0.85;
    if (this.grids && this.gridHit(x, z, y, m)) return false;
    if (this.edges && this.overEdge(x, z, y)) return false;
    if (this.rims && this.rimPush(x, z, y, m * 0.9, 1.5) > 0.02) return false;
    var g0 = this.groundAt(x, z, y, m);
    if (g0 != null && this.drops && y - g0 > 1.6 && this.inDrop(x, z, g0)) { var p0 = this.groundAt(this.prev.x, this.prev.z, y); if (p0 != null && p0 - g0 > 1.6) return false; }   // 高台、階梯旁邊的草地在下方：有護欄的高處不能直接走下去
    if (g0 != null) {   // 頭頂淨空：腳上方 0.45～2.25 公尺有樓梯、橋面或較高的地面（含板厚）＝身體會穿進去；已經在裡面的人可以走出來
      var hu = this.groundAt(x, z, y + 1.8); if (hu != null && hu > y + this.stepUp + 0.02 && hu > g0 + this.stepUp + 0.02) { var hp = this.groundAt(this.prev.x, this.prev.z, y + 1.8); if (hp == null || hp <= y + this.stepUp + 0.02) return false; }
      return true;
    }
    // 兩塊相鄰的區域（例如聖殿平台和兩側中段平台）接縫處：腳底四周都有地面就能走（原本只看單一區域，接縫會變成看不見的牆）
    if (this.groundAt(x, z, y) == null) return false;
    return this.groundAt(x + m, z, y) != null && this.groundAt(x - m, z, y) != null && this.groundAt(x, z + m, y) != null && this.groundAt(x, z - m, y) != null;
  };
  /** drops：位在高台下方的草地（廣場四周）；這個高度是不是踩在這種草地上 */
  Physics.prototype.inDrop = function (x, z, h) { for (var i = 0; i < this.drops.length; i++) { var v = this.heightIn(this.drops[i], x, z, 0); if (v != null && Math.abs(v - h) < 0.05) return true; } return false; };
  /** 橋身厚：橋面板 1.5 公尺、中央樑到 3.4 公尺。離地不到 3.1 公尺的橋段整個擋住，4.9 公尺以內只擋中央樑（橋面上照常走） */
  Physics.prototype.fillBridges = function () {
    var self = this; this.regions.slice().forEach(function (q) { var st = q.tag === "palaceStairUp"; if (q.type !== "path" || (q.tag && !st)) return;   // 殿堂外側弧形階梯是實心厚階：底下 5.2 公尺以內也擋住
     
      for (var s = 0; s < q.pts.length - 1; s++) { var a = q.pts[s], b = q.pts[s + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 3)), ry = Math.atan2(b[0] - a[0], b[1] - a[1]);
        for (var m = 0; m < n; m++) { var t = (m + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, hy = a[2] + (b[2] - a[2]) * t, g = null; for (var k = -1; k <= 1; k++) { var h = self.groundAt(x + Math.cos(ry) * q.hw * 0.9 * k, z - Math.sin(ry) * q.hw * 0.9 * k, hy - 0.5 - self.stepUp); if (h != null && (g == null || h > g)) g = h; } if (g != null && st) { if (hy - g < 5.2) self.addBoxObstacle(x, z, q.hw * 2 + 0.2, L / n + 0.1, ry, g - 1, hy - 0.95); } else if (g != null && hy - g < 3.1) self.addBoxObstacle(x, z, q.hw * 2 + 0.2, L / n + 0.1, ry, g - 1, hy - 0.5); else if (g != null && hy - g < 4.9) self.addBoxObstacle(x, z, q.hw * 1.1 + 0.2, L / n + 0.1, ry, g - 1, hy - 1.6); } } });
  };
  /** 島緣沒有柵欄：可走範圍延伸到島緣；浮島的岩體擋住從下方村莊走進來的人。要等地圖全部蓋好才做（河谷高度、植栽位置都是用原本的範圍算的） */
  Physics.prototype.openEdges = function () {
    var self = this; this.edges = this.regions.filter(function (g) { return g.edgeR; });
    this.edges.forEach(function (g) { g.r = Math.max(g.r, g.edgeR); self.addCircleObstacle(g.x, g.z, g.rockR, g.h - 150, g.h - 2.5); self.addCircleObstacle(g.x, g.z, g.lipR || g.rockR, g.h - 6, g.h - 0.6); });   // 頂到離島面 0.6 公尺：只差 2 公尺的兩座島，也不會從低的走進高的崖壁裡
    (this._late || []).forEach(function (f) { f(self); }); this._late = null; this.fillBridges();
  };
  /** 地圖與植栽都放好以後才加的地面、障礙（台基、門階、欄杆、岸石）：太早加會改變植栽避讓的結果，樹的位置會整批跑掉 */
  Physics.prototype.later = function (f) { if (this._late === null) f(this); else (this._late || (this._late = [])).push(f); };
  /** 岸邊、草地上的石頭：露出地面超過 0.4 公尺才擋（矮的直接跨過去）；y＝地面高度、top＝石頭頂 */
  Physics.prototype.addStone = function (x, z, r, y, top, cb) { if (top - y > 0.4) this.later(function (ph) { for (var a = 0; a < 8; a++) if (ph.groundAt(x + Math.cos(a * 0.785) * 2.4, z + Math.sin(a * 0.785) * 2.4, y + 0.6) == null) return; ph.addCircleObstacle(x, z, r, y - 0.5, top); if (cb) cb(ph.circles[ph.circles.length - 1]); });   // 緊鄰島緣的石頭不擋，免得把窄路堵死
  };
  /** 站在島緣、往外一步會掉到 2 公尺以下：不能走（不會從島緣掉到下方的村莊或池塘裡） */
  Physics.prototype.overEdge = function (x, z, y) {
    for (var i = 0; i < this.edges.length; i++) { var g = this.edges[i], d; if (y < g.h - 0.6 || y > g.h + 5) continue; d = Math.hypot(x - g.x, z - g.z); if (d < g.r - 1 || d > g.r + 2.5) continue; var gy = this.groundAt(x, z, y); if (gy == null || gy < g.h - 2) return true; }
    return false;
  };
  /** 格狀障礙（外部模型用，例如世界樹的岩石與樹根）：g = { x, z, rot, n, cell, half, bits(Uint8Array), base, top } */
  Physics.prototype.addGridObstacle = function (g) {
    g.c = Math.cos(g.rot || 0); g.s = Math.sin(g.rot || 0); (this.grids || (this.grids = [])).push(g);
    if (g.hts) this.regions.push({ type: "grid", g: g, x: g.x, z: g.z, r: g.half * 1.42, tag: g.tag });   // 格子自己的地面高度（模型上的階梯、平台）；x、z、r 給小地圖與草地範圍用
    return g;
  };
  /** 世界座標 → 格子編號（超出格子範圍回傳 -1） */
  Physics.prototype.gridCell = function (g, x, z) {
    var dx = x - g.x, dz = z - g.z, mx = dx * g.c - dz * g.s, mz = dx * g.s + dz * g.c, i = Math.floor((mx + g.half) / g.cell), j = Math.floor((mz + g.half) / g.cell);
    return i < 0 || j < 0 || i >= g.n || j >= g.n ? -1 : j * g.n + i;
  };
  Physics.prototype.gridHit = function (x, z, y, pad) {
    for (var gi = 0; gi < this.grids.length; gi++) {
      var g = this.grids[gi]; if (y != null && (y > g.top || y < g.base - 1.2)) continue;
      for (var k = 0; k < 5; k++) {
        var q = this.gridCell(g, x + (k === 1 ? pad : k === 2 ? -pad : 0), z + (k === 3 ? pad : k === 4 ? -pad : 0));
        if (q >= 0 && g.bits[q >> 3] & (1 << (q & 7)) && !(g.clear && y != null && y > g.hts[q] + g.clear)) return true;   // clear：這種格子只擋「離這格地面不到 clear 公尺」的人（上方跨過的橋不擋）
      }
    }
    return false;
  };
  /** 角色碰撞（給 CharacterController.collider 用）：先推離建築，再確保腳下有地面（不會走出欄杆、不會掉下浮島） */
  Physics.prototype.collide = function (P, v, r, free) {      // free＝滑翔中：可以越過沒有地面的地方，只被建築和島的岩體擋住
    var i;
    for (i = 0; i < this.circles.length; i++) {
      var c = this.circles[i]; if (P.y >= c.top || P.y + 1 < c.base) continue;
      var dx = P.x - c.x, dz = P.z - c.z, d = Math.sqrt(dx * dx + dz * dz), min = r + c.r;
      if (d < min && d > 1e-6) { var nx = dx / d, nz = dz / d; P.x = c.x + nx * min; P.z = c.z + nz * min; var vn = v.x * nx + v.z * nz; if (vn < 0) { v.x -= vn * nx; v.z -= vn * nz; } }
    }
    for (i = 0; i < this.boxes.length; i++) {
      var b = this.boxes[i]; if (P.y >= b.top || P.y + 1 < b.base) continue;
      var cs = Math.cos(b.rot), sn = Math.sin(b.rot), ox = P.x - b.x, oz = P.z - b.z;
      var lx = ox * cs - oz * sn, lz = ox * sn + oz * cs;
      var qx = clamp(lx, -b.hw, b.hw), qz = clamp(lz, -b.hd, b.hd), ex = lx - qx, ez = lz - qz, dd = Math.sqrt(ex * ex + ez * ez);
      if (dd >= r) continue;
      if (dd < 1e-6) { var e = [lx + b.hw, b.hw - lx, lz + b.hd, b.hd - lz], k = e.indexOf(Math.min.apply(null, e)); ex = [-1, 1, 0, 0][k]; ez = [0, 0, -1, 1][k]; lx += ex * (e[k] + r); lz += ez * (e[k] + r); }
      else { ex /= dd; ez /= dd; lx = qx + ex * r; lz = qz + ez * r; }
      P.x = b.x + lx * cs + lz * sn; P.z = b.z - lx * sn + lz * cs;
      var wx = ex * cs + ez * sn, wz = -ex * sn + ez * cs, vn2 = v.x * wx + v.z * wz;
      if (vn2 < 0) { v.x -= vn2 * wx; v.z -= vn2 * wz; }
    }
    if (this.rims) { var rp = this._rp || (this._rp = {}), ds = this.rimPush(P.x, P.z, P.y, r, 1.5, rp); if (ds > 0) { P.x += rp.x * ds; P.z += rp.z * ds; var v3 = v.x * rp.x + v.z * rp.z; if (v3 < 0) { v.x -= v3 * rp.x; v.z -= v3 * rp.z; } } }
    if (free) { if (this.solidAt(P.x, P.y + 0.4, P.z)) { P.x = this.prev.x; P.z = this.prev.z; v.x = v.z = 0; } return; }
    if (!this.walkable(P.x, P.z, P.y, r)) { var self = this, y = P.y; this.slide(P, v, function (x, z) { return self.walkable(x, z, y, r); }); }
  };
  /** 這一步走不過去：把移動方向往左右偏，選偏得最少又走得通的方向沿著邊緣滑（斜的欄杆、彎的步道都能順順跑過去）；都不行才停下 */
  Physics.prototype.slide = function (P, v, ok) {
    var px = this.prev.x, pz = this.prev.z, dx = P.x - px, dz = P.z - pz, d = Math.sqrt(dx * dx + dz * dz);
    if (d > 1e-5) for (var i = 1; i <= 8; i++) for (var s = 0; s < 2; s++) {
      var a = i * 0.18 * ((s === 0) === (this.side !== -1) ? 1 : -1), c = Math.cos(a), n = Math.sin(a), x = px + (dx * c + dz * n) * c, z = pz + (dz * c - dx * n) * c;
      if (!ok(x, z)) continue;
      this.side = a > 0 ? 1 : -1; P.x = x; P.z = z;                                    // 記住上次滑的那一側，不會左右來回
      var vx = v.x, vz = v.z; v.x = (vx * c + vz * n) * c; v.z = (vz * c - vx * n) * c; return;
    }
    P.x = px; P.z = pz; v.x = v.z = 0;
  };
  /** 草唇（world-cliff.js 的 rims）：回傳要往外推多少公尺才離開；0＝沒碰到。tall＝身高（鏡頭傳 0） */
  Physics.prototype.rimPush = function (x, z, y, r, tall, out) {
    for (var i = 0; i < this.rims.length; i++) {
      var g = this.rims[i]; if (y > g.h - 0.6 || y < g.h - 12) continue; var dx = x - g.x, dz = z - g.z, m = Math.max(g.rx, g.rz) + 4; if (dx > m || dx < -m || dz > m || dz < -m) continue;
      var t = Math.atan2(dz / g.rz, dx / g.rx), ex = Math.cos(t) * g.rx, ez = Math.sin(t) * g.rz, L = Math.hypot(ex, ez), e = Math.hypot(dx, dz) - L; if (e > 3 || e < -5) continue;
      var q = g.at(t), need = q.ov + r; if (e >= need || y + tall < g.h - 0.7 - q.D || g.open(t)) continue; if (out) { out.x = ex / L; out.z = ez / L; } return need - e;
    }
    return 0;
  };
  /** 鏡頭用：這個點是否在建築或浮島裡面 */
  Physics.prototype.solidAt = function (x, y, z) {
    if (this.blocked(x, z, y, 0.25) || (this.rims && this.rimPush(x, z, y, 0.2, 0) > 0)) return true;
    for (var i = 0; i < this.solids.length; i++) {
      var s = this.solids[i]; if (y > s.top + 0.15 || y < s.bottom) continue;
      var dx = (x - s.x) / s.rx, dz = (z - s.z) / s.rz, k = (s.top - y) / (s.top - s.bottom), cr = cliffR(k) * 0.95;   // 懸崖截面
      if (dx * dx + dz * dz < cr * cr) return true;
    }
    return false;
  };
  /** 跟隨鏡頭用：細的東西（樹幹、柱子、燈、欄杆、桌椅）不算，經過時鏡頭不會被拉近又彈開；牆、建築、浮島照算 */
  Physics.prototype.camSolid = function (x, y, z) {
    if (this.camWalls) for (var cw = 0; cw < this.camWalls.length; cw++) if (this.camWalls[cw](x, y, z)) return true;      // 特殊形狀的岩壁（後山梯田後方）自己判斷
    var c = this.circles, b = this.boxes; if (!this._cc || this._cn !== c.length + b.length) { this._cn = c.length + b.length; this._cc = c.filter(function (q) { return q.r >= 2; }); this._cb = b.filter(function (q) { return Math.min(q.hw, q.hd) >= 0.7 && Math.max(q.hw, q.hd) >= 1.2; }); }
    var gs = this.grids; if (gs && gs.some(function (q) { return q.camFree; })) this.grids = gs.filter(function (q) { return !q.camFree; });      // camFree：防跌落的隱形牆只擋角色，不擋鏡頭（地形本身由地面高度檢查）
    this.circles = this._cc; this.boxes = this._cb; var h = this.solidAt(x, y, z); this.circles = c; this.boxes = b; this.grids = gs; return h;
  };
  /** 跟隨鏡頭用：這個點是否在高的細東西裡（樹幹、柱子：高 4 公尺以上、半徑 0.3～2 公尺；立牌：高 2～8 公尺的薄板） */
  Physics.prototype.camPillar = function (x, y, z) {
    var c = this.circles; if (this._pn !== c.length + this.boxes.length) { this._pn = c.length + this.boxes.length; this._pb = this.boxes.filter(function (q) { return Math.min(q.hw, q.hd) < 0.7 && Math.max(q.hw, q.hd) > 0.5 && q.top - q.base > 2 && q.top - q.base < 8; }); this._pc = c.filter(function (q) { return q.r >= 0.3 && q.r < 2 && q.top - q.base > 4; }); }
    for (var i = 0; i < this._pc.length; i++) { var q = this._pc[i], dx = x - q.x, dz = z - q.z; if (y < q.top && y > q.base - 1 && dx * dx + dz * dz < (q.r + 0.3) * (q.r + 0.3)) return true; }
    for (i = 0; i < this._pb.length; i++) { var b = this._pb[i], cs = Math.cos(b.rot), sn = Math.sin(b.rot), ox = x - b.x, oz = z - b.z; if (y < b.top && y > b.base && Math.abs(ox * cs - oz * sn) < b.hw + 0.2 && Math.abs(ox * sn + oz * cs) < b.hd + 0.2) return true; }
    return false;
  };
  NS.Physics = Physics;

  /* ================================================================ 靜態網格合併（同材質合成一個網格，減少繪製次數） */
  /* 索引幾何：以前 add() 一律 toNonIndexed()，每個三角形帶 3 個獨立頂點（實測 50～77% 的頂點是重複的）。
   * 現在保留來源幾何的索引，合併時只做索引位移；位置、法線、uv、顏色與三角形順序完全不變，畫面相同，
   * 但頂點資料與頂點著色工作大幅減少。網址 ?idx=0 可關閉（回到舊的非索引），方便比對。 */
  function idxOn() { try { if (new URLSearchParams(location.search).get("idx") === "0") return false; } catch (e) { } return true; }
  if (!/[?&]batch=0(&|$)/.test(location.search) && w.WebGL2RenderingContext) NS.heldArrays = [];
  NS.dropArray = function () {
    if (NS.heldArrays && this.array && this.array.length < 80000) { NS.heldArrays.push([this, w.performance.now()]); w.__mfArraysFreed = true; return; }      // 小零件：等即時合批（world-batch.js）用完再放掉
    this.array = null; w.__mfArraysFreed = true; };
  function Batcher(THREE) { this.THREE = THREE; this.groups = new Map(); this.stat = /[?&](bstat|perf)=1(&|$)/.test(location.search) ? [] : null; }   // stat：只在 ?perf=1／?bstat=1 時記錄每個零件（名稱、面數、位置、材質），給「靜態面數排行」用
  Batcher.prototype.add = function (geom, mat, matrix, opt) {
    opt = opt || {};
    var key = mat.uuid + (opt.cast === false ? "" : "|c") + (opt.receive === false ? "" : "|r");
    var g = this.groups.get(key);
    if (!g) { g = { mat: mat, parts: [], cast: opt.cast !== false, receive: opt.receive !== false }; this.groups.set(key, g); }
    if (this.stat) { var tr = (geom.index ? geom.index.count : geom.attributes.position.count) / 3; this.stat.push([(geom.name || geom.type || "geo") + "#" + Math.round(tr), tr, matrix.elements[12], matrix.elements[14], mat.uuid]); }
    var gg = geom.clone();
    if (gg.index && !idxOn()) gg = gg.toNonIndexed();
    gg.applyMatrix4(matrix);
    g.parts.push(gg);
  };
  /** 把一個 Object3D 底下所有 Mesh 依世界座標加入（加入後原物件可以丟掉） */
  Batcher.prototype.addObject = function (obj, opt) {
    var self = this; obj.updateMatrixWorld(true);
    obj.traverse(function (m) { if (m.isMesh && !m.userData.live) self.add(m.geometry, m.material, m.matrixWorld, Object.assign({ cast: true, receive: true }, m.userData.batch || {}, opt || {})); });
  };
  /* 空間切塊：以前每種材質把「整張地圖」的靜態零件合成一個網格，包圍球涵蓋全世界，視錐裁切完全失效（每幀整個世界都畫，陰影也是）。
   * 現在每種材質再依零件中心的 x、z 切成 cell 公尺的格子，各自有包圍球，鏡頭外與陰影範圍外的塊會被 three.js 自動略過。
   * 零件一律完整保留、不切碎，所以畫面不變。cell：預設 CHUNK_CELL（目前 0＝關閉，維持舊行為）；網址 ?chunk=N 可開啟實驗。 */
  var CHUNK_CELL = 0;           // 預設關閉：實測整張地圖主要是大型建築，切成 250m 後鏡頭內仍有約 90% 三角面，Draw Calls 卻多一倍，沒有淨收益
  function chunkCell() {
    try { var v = new URLSearchParams(location.search).get("chunk"); if (v !== null && v !== "" && isFinite(+v)) return +v > 0 ? +v : 0; } catch (e) { }
    return CHUNK_CELL;
  }
  Batcher.prototype.build = function (parent, freeCpu, cell) {
    var THREE = this.THREE, out = [], cellSize = cell != null ? cell : chunkCell(), nParts = 0, IDX = idxOn();
    function emit(g, parts) {
      var n = 0; parts.forEach(function (p) { n += p.attributes.position.count; });
      var hasCol = parts.some(function (p) { return !!p.attributes.color; });
      var pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = hasCol ? new Float32Array(n * 3).fill(1) : null, o = 0;
      var anyIdx = IDX && parts.some(function (p) { return !!p.index; }), iTot = 0, io = 0, idx = null;
      if (anyIdx) { parts.forEach(function (p) { iTot += p.index ? p.index.count : p.attributes.position.count; }); idx = n > 65535 ? new Uint32Array(iTot) : new Uint16Array(iTot); }
      parts.forEach(function (p) {
        var c = p.attributes.position.count;
        if (idx) { var k; if (p.index) { var ia = p.index.array; for (k = 0; k < ia.length; k++) idx[io++] = ia[k] + o; } else { for (k = 0; k < c; k++) idx[io++] = o + k; } }
        pos.set(p.attributes.position.array, o * 3);
        if (p.attributes.normal) nor.set(p.attributes.normal.array, o * 3);
        if (p.attributes.uv) uv.set(p.attributes.uv.array, o * 2);
        if (col && p.attributes.color) col.set(p.attributes.color.array, o * 3);
        o += c; p.dispose();
      });
      var geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
      geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      if (col) geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
      if (idx) geo.setIndex(new THREE.BufferAttribute(idx, 1));
      geo.computeBoundingSphere(); geo.computeBoundingBox();
      // 手機／低畫質：上傳到顯示卡後就丟掉 JS 這邊的副本（靜態場景不會再改，省下一半記憶體；3D 被系統回收恢復時改成重新載入頁面）
      if (freeCpu) { Object.keys(geo.attributes).forEach(function (k) { geo.attributes[k].onUpload(NS.dropArray); }); if (geo.index) geo.index.onUpload(NS.dropArray); }   // 一定要用共用函式：就地寫的函式會連同這裡的 pos、nor、uv 一起抓住，副本永遠放不掉（B-64）
      var mesh = new THREE.Mesh(geo, g.mat); mesh.castShadow = g.cast; mesh.receiveShadow = g.receive; mesh.matrixAutoUpdate = false;
      parent.add(mesh); out.push(mesh);
    }
    this.groups.forEach(function (g) {
      if (!(cellSize > 0)) { emit(g, g.parts); nParts += g.parts.length; return; }
      var cells = new Map();
      g.parts.forEach(function (p) {
        p.computeBoundingBox(); var b = p.boundingBox;
        var k = Math.floor((b.min.x + b.max.x) / 2 / cellSize) + "," + Math.floor((b.min.z + b.max.z) / 2 / cellSize), a = cells.get(k);
        if (!a) cells.set(k, a = []); a.push(p); nParts++;
      });
      cells.forEach(function (parts) { emit(g, parts); });
    });
    this.groups.clear();
    out.chunkInfo = { cell: cellSize, meshes: out.length, parts: nParts, indexed: IDX };
    return out;
  };
  NS.Batcher = Batcher;

  /* ================================================================ 程式貼圖（canvas 畫，全部快取、不重複產生） */
  function makeTextures(THREE, aniso) {
    var cache = {};
    function canvasTex(key, wd, ht, draw, opt) {
      if (cache[key]) return cache[key];
      var cv = document.createElement("canvas"); cv.width = wd; cv.height = ht;
      draw(cv.getContext("2d"), wd, ht);
      var t = new THREE.CanvasTexture(cv);
      opt = opt || {};
      if (opt.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
      if (opt.srgb !== false) t.encoding = THREE.sRGBEncoding;
      t.anisotropy = aniso || 1;
      cache[key] = t; return t;
    }
    function noise(ctx, wd, ht, n, a, colors, seed, sz) {
      var r = rng(seed || 7); for (var i = 0; i < n; i++) { ctx.globalAlpha = a * (0.4 + r() * 0.6); ctx.fillStyle = colors[(r() * colors.length) | 0]; var s = (sz || 3) * (0.5 + r()); ctx.fillRect(r() * wd, r() * ht, s, s); } ctx.globalAlpha = 1;
    }
    var T = {
      pave: function () {
        return canvasTex("pave", 1024, 1024, function (c, W, H) {
          c.fillStyle = "#efe6d8"; c.fillRect(0, 0, W, H);
          if (T.art.marble) { for (var mx = 0; mx < W; mx += 256) for (var my = 0; my < H; my += 256) c.drawImage(T.art.marble, mx, my, 256, 256); c.fillStyle = "rgba(246,238,226,.45)"; c.fillRect(0, 0, W, H); }
          else noise(c, W, H, 3000, 0.25, ["#ffffff", "#e2d5c0", "#d8cbb6"], 3, 6);
          var cx = W / 2, cy = H / 2; c.lineWidth = 3;
          if (!T.art.d_floor) for (var r = 60; r < W / 2; r += 64) { c.strokeStyle = "rgba(160,140,110,.35)"; c.beginPath(); c.arc(cx, cy, r, 0, 7); c.stroke(); }
          if (!T.art.d_floor) for (var k = 0; k < 48; k++) { var a = k / 48 * Math.PI * 2; c.beginPath(); c.moveTo(cx + Math.cos(a) * 60, cy + Math.sin(a) * 60); c.lineTo(cx + Math.cos(a) * W / 2, cy + Math.sin(a) * W / 2); c.stroke(); }
          var lw = T.S > 1 ? 4 : 1;                    // 大地圖：金色嵌線維持約 30 公分寬
          c.strokeStyle = "#d8a948"; c.lineWidth = 8 / lw;
          [190, 300, 470].forEach(function (rr) { c.beginPath(); c.arc(cx, cy, rr, 0, 7); c.stroke(); });
          c.lineWidth = 4 / lw; for (var j = 0; j < 12; j++) { var b = j / 12 * Math.PI * 2; c.beginPath(); c.moveTo(cx + Math.cos(b) * 190, cy + Math.sin(b) * 190); c.lineTo(cx + Math.cos(b) * 300, cy + Math.sin(b) * 300); c.stroke(); }
        });
      },
      road: function () {
        return canvasTex("road", 256, 256, function (c, W, H) {
          c.fillStyle = "#ece2d2"; c.fillRect(0, 0, W, H);
          var r = rng(11);
          if (!T.art.d_floor) for (var y = 0; y < H; y += 32) for (var x = (y / 32) % 2 ? -32 : 0; x < W; x += 64) {
            var l = 222 + (r() * 22 | 0); c.fillStyle = "rgb(" + (l + 8) + "," + l + "," + (l - 14) + ")"; c.fillRect(x + 2, y + 2, 60, 28);
          }
          if (T.art.marble) { c.globalAlpha = 0.35; c.drawImage(T.art.marble, 0, 0, W, H); c.globalAlpha = 1; }
          noise(c, W, H, 900, 0.18, ["#fff", "#cbbca3"], 5, 3);
          if (!(T.S > 1)) { c.fillStyle = "#d4a64a"; c.fillRect(0, 0, 6, H); c.fillRect(W - 6, 0, 6, H); }   // 大地圖：貼圖會重複很多次，不畫金邊（不然像車道線）
        }, { repeat: true });
      },
      grass: function () {
        return canvasTex("grass", 256, 256, function (c, W, H) {
          c.fillStyle = "#8cc760"; c.fillRect(0, 0, W, H);
          noise(c, W, H, 5000, 0.5, ["#a4d672", "#76b04e", "#9bd06a", "#c3e38a", "#6aa548"], 9, 4);
        }, { repeat: true });
      },
      rock: function () {
        return canvasTex("rock", 256, 256, function (c, W, H) {
          c.fillStyle = "#a39a8d"; c.fillRect(0, 0, W, H);
          noise(c, W, H, 3000, 0.45, ["#8a8276", "#b8afa2", "#7b7468", "#c7bfb2"], 13, 7);
          var r = rng(4); c.strokeStyle = "rgba(90,84,76,.5)"; c.lineWidth = 2;
          for (var i = 0; i < 40; i++) { var x = r() * W; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + (r() - 0.5) * 40, H); c.stroke(); }
        }, { repeat: true });
      },
      windows: function (tone, em) {   // em＝發光貼圖：只有窗玻璃發光，牆面是黑色（夜晚整面牆不會變白）
        return canvasTex("win-" + tone + (em ? "-em" : ""), 256, 256, function (c, W, H) {
          c.fillStyle = em ? "#000000" : "#f3ebdc"; c.fillRect(0, 0, W, H);
          var glow = tone === "cyan" ? ["#bff3ff", "#6fd3f5"] : tone === "violet" ? ["#efe1ff", "#b78cf2"] : ["#fff2c4", "#f2b75a"];
          for (var i = 0; i < 4; i++) {
            var x = 14 + i * 60, g = c.createLinearGradient(0, 70, 0, 220); g.addColorStop(0, glow[0]); g.addColorStop(1, glow[1]);
            c.fillStyle = em ? "#000000" : "#d3b064"; c.beginPath(); c.moveTo(x - 4, 224); c.lineTo(x - 4, 96); c.arc(x + 20, 96, 24, Math.PI, 0); c.lineTo(x + 44, 224); c.fill();
            c.fillStyle = g; c.beginPath(); c.moveTo(x, 220); c.lineTo(x, 96); c.arc(x + 20, 96, 20, Math.PI, 0); c.lineTo(x + 40, 220); c.fill();
            c.fillStyle = "rgba(160,120,60,.6)"; c.fillRect(x + 19, 80, 2, 140); c.fillRect(x, 150, 40, 2);
          }
          c.fillStyle = em ? "#000000" : "#d9b25c"; c.fillRect(0, 0, W, 10); c.fillRect(0, H - 14, W, 14);
        }, { repeat: true });
      },
      portal: function (tone) {
        return canvasTex("portal-" + tone, 256, 512, function (c, W, H) {
          var col = tone === "gold" ? ["255,236,170", "255,190,90"] : tone === "violet" ? ["240,220,255", "170,120,255"] : ["220,250,255", "90,200,255"];   // cyanPlain＝藍色光門（沒有世界樹圖案）
          var g = c.createRadialGradient(W / 2, H * 0.48, 10, W / 2, H * 0.48, W * 0.75); g.addColorStop(0, "rgba(" + col[0] + ",1)"); g.addColorStop(0.55, "rgba(" + col[1] + ",.9)"); g.addColorStop(1, "rgba(" + col[1] + ",.25)");
          c.fillStyle = g; c.fillRect(0, 0, W, H);
          c.strokeStyle = "rgba(255,255,255,.85)"; c.lineWidth = 5; c.beginPath(); c.arc(W / 2, H * 0.42, W * 0.36, 0, 7); c.stroke();
          // 拱門形狀的光門（上方半圓、門框金線、中央光柱）
          c.globalCompositeOperation = "destination-in"; c.beginPath(); c.moveTo(0, H); c.lineTo(0, W / 2); c.arc(W / 2, W / 2, W / 2, Math.PI, 0); c.lineTo(W, H); c.fill(); c.globalCompositeOperation = "source-over";
          c.strokeStyle = "rgba(255,226,150,.95)"; c.lineWidth = 10; c.beginPath(); c.moveTo(5, H); c.lineTo(5, W / 2); c.arc(W / 2, W / 2, W / 2 - 5, Math.PI, 0); c.lineTo(W - 5, H); c.stroke();
          var lg = c.createLinearGradient(W * 0.35, 0, W * 0.65, 0); lg.addColorStop(0, "rgba(255,255,255,0)"); lg.addColorStop(0.5, "rgba(255,255,255,.55)"); lg.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = lg; c.fillRect(W * 0.35, W * 0.3, W * 0.3, H);
          if (tone === "cyan") {                                     // 中央聖殿：光之世界樹
            c.fillStyle = "rgba(255,226,150,.95)"; c.fillRect(W / 2 - 7, H * 0.42, 14, H * 0.3);
            [[0, -40, 60], [-46, -10, 44], [46, -10, 44], [-24, -44, 40], [26, -46, 40]].forEach(function (b) { c.beginPath(); c.arc(W / 2 + b[0], H * 0.42 + b[1], b[2], 0, 7); c.fillStyle = "rgba(170,240,160,.9)"; c.fill(); });
          }
        });
      },
      earth: function () {
        return canvasTex("earth", 512, 256, function (c, W, H) {
          var g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#2a6fd6"); g.addColorStop(0.5, "#3d9ef5"); g.addColorStop(1, "#2a6fd6");
          c.fillStyle = g; c.fillRect(0, 0, W, H);
          var r = rng(21);
          for (var i = 0; i < 26; i++) {                               // 大陸：一團團重疊的圓
            var x = r() * W, y = H * 0.2 + r() * H * 0.6, n = 6 + (r() * 10 | 0);
            for (var k = 0; k < n; k++) { c.fillStyle = r() < 0.7 ? "#7fd18a" : "#e9f3d4"; c.beginPath(); c.arc((x + (r() - 0.5) * 70 + W) % W, y + (r() - 0.5) * 40, 6 + r() * 18, 0, 7); c.fill(); }
          }
          c.strokeStyle = "rgba(200,245,255,.5)"; c.lineWidth = 1.5;
          for (var j = 1; j < 8; j++) { c.beginPath(); c.moveTo(0, j * H / 8); c.lineTo(W, j * H / 8); c.stroke(); }
          for (var m = 1; m < 16; m++) { c.beginPath(); c.moveTo(m * W / 16, 0); c.lineTo(m * W / 16, H); c.stroke(); }
        });
      },
      glow: function () {
        return canvasTex("glow", 128, 128, function (c, W, H) {
          var g = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.35, "rgba(255,255,255,.45)"); g.addColorStop(1, "rgba(255,255,255,0)");
          c.fillStyle = g; c.fillRect(0, 0, W, H);
        });
      },
      cloud: function () {
        return canvasTex("cloud", 256, 128, function (c, W, H) {
          var r = rng(33);
          for (var i = 0; i < 26; i++) {
            var x = W * (0.18 + r() * 0.64), y = H * (0.45 + (r() - 0.5) * 0.35), rr = 18 + r() * 34, g = c.createRadialGradient(x, y, 0, x, y, rr);
            g.addColorStop(0, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(0, 0, W, H);
          }
        });
      },
      cloudSea: function () {
        return canvasTex("cloudsea", 512, 512, function (c, W, H) {
          c.fillStyle = "#eef5fb"; c.fillRect(0, 0, W, H);
          var r = rng(41);
          for (var i = 0; i < 160; i++) {
            var x = r() * W, y = r() * H, rr = 20 + r() * 60, g = c.createRadialGradient(x, y, 0, x, y, rr), b = r() < 0.5;
            g.addColorStop(0, b ? "rgba(255,255,255,.9)" : "rgba(196,214,236,.55)"); g.addColorStop(1, "rgba(255,255,255,0)");
            c.fillStyle = g; [[0, 0], [-W, 0], [0, -H], [-W, -H]].forEach(function (o) { c.save(); c.translate(o[0], o[1]); c.fillRect(0, 0, W * 2, H * 2); c.restore(); });
          }
        }, { repeat: true });
      },
      fall: function () {
        return canvasTex("fall", 64, 256, function (c, W, H) {
          c.clearRect(0, 0, W, H); var r = rng(51);
          for (var i = 0; i < 70; i++) { var x = r() * W, wd = 1 + r() * 3; c.fillStyle = "rgba(255,255,255," + (0.25 + r() * 0.6) + ")"; c.fillRect(x, r() * H, wd, 40 + r() * 140); }
          var g = c.createLinearGradient(0, 0, W, 0); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.15, "rgba(210,240,255,.35)"); g.addColorStop(0.85, "rgba(210,240,255,.35)"); g.addColorStop(1, "rgba(255,255,255,0)");
          c.fillStyle = g; c.fillRect(0, 0, W, H);
        }, { repeat: true });
      },
      lotus: function () {
        return canvasTex("lotus", 512, 512, function (c, W, H) {
          c.clearRect(0, 0, W, H); c.translate(W / 2, H / 2);
          c.strokeStyle = "#e0b24f"; c.lineWidth = 6; c.fillStyle = "rgba(255,226,150,.35)";
          for (var i = 0; i < 8; i++) { c.save(); c.rotate(i / 8 * Math.PI * 2); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(70, -90, 0, -200); c.quadraticCurveTo(-70, -90, 0, 0); c.fill(); c.stroke(); c.restore(); }
          c.beginPath(); c.arc(0, 0, 230, 0, 7); c.stroke(); c.beginPath(); c.arc(0, 0, 40, 0, 7); c.fillStyle = "#f6d88a"; c.fill();
        });
      },
      emblem: function (kind, color) {
        return canvasTex("emb-" + kind + color, 256, 256, function (c, W, H) {
          c.clearRect(0, 0, W, H); c.translate(W / 2, H / 2); c.strokeStyle = color; c.fillStyle = color; c.lineWidth = 9;
          c.beginPath(); c.arc(0, 0, 112, 0, 7); c.stroke();
          if (kind === "star") { for (var k = 0; k < 2; k++) { c.beginPath(); for (var i = 0; i < 3; i++) { var a = i / 3 * Math.PI * 2 + k * Math.PI / 3 - Math.PI / 2; c[i ? "lineTo" : "moveTo"](Math.cos(a) * 86, Math.sin(a) * 86); } c.closePath(); c.stroke(); } c.beginPath(); c.arc(0, 0, 22, 0, 7); c.fill(); }
          else if (kind === "sun") { c.beginPath(); c.arc(0, 0, 40, 0, 7); c.fill(); for (var j = 0; j < 12; j++) { c.save(); c.rotate(j / 12 * Math.PI * 2); c.fillRect(-5, -98, 10, 38); c.restore(); } }
          else if (kind === "flame") { c.beginPath(); c.moveTo(0, -84); c.bezierCurveTo(52, -20, 58, 30, 0, 72); c.bezierCurveTo(-58, 30, -52, -20, 0, -84); c.fill(); c.fillStyle = "rgba(255,255,255,.75)"; c.beginPath(); c.moveTo(0, -20); c.bezierCurveTo(24, 10, 24, 40, 0, 58); c.bezierCurveTo(-24, 40, -24, 10, 0, -20); c.fill(); }
          else { c.beginPath(); c.arc(0, -10, 44, Math.PI, 0); c.fill(); c.fillRect(-26, -10, 52, 14); c.beginPath(); c.arc(-44, -2, 26, 0, 7); c.arc(44, -2, 26, 0, 7); c.fill(); c.fillRect(-9, 0, 18, 70); }
        }, { srgb: true });
      },
      // 彩繪玻璃（藍色漸層＋白金色鉛條、尖拱窗格、菱格、圓窗）：智慧殿堂的穹頂與長窗
      stained: function (tone) {   // tone＝"violet"：紫色彩繪玻璃（共創村）
        var V = tone === "violet";
        return canvasTex("stained" + (V ? "V" : ""), 512, 1024, function (c, W, H) {
          var g = c.createLinearGradient(0, 0, 0, H);
          if (V) { g.addColorStop(0, "#f0dcff"); g.addColorStop(0.35, "#b48cf6"); g.addColorStop(0.75, "#7c52d8"); g.addColorStop(1, "#5a36b0"); }
          else { g.addColorStop(0, "#a9e6ff"); g.addColorStop(0.35, "#4fa6f0"); g.addColorStop(0.75, "#2a6fd0"); g.addColorStop(1, "#1d4fa8"); }
          c.fillStyle = g; c.fillRect(0, 0, W, H);
          var r = rng(71);
          for (var i = 0; i < 160; i++) { c.globalAlpha = 0.12 + r() * 0.2; c.fillStyle = r() < 0.5 ? (V ? "#f6e8ff" : "#d8f6ff") : (V ? "#3e2090" : "#1a3f90"); c.fillRect((r() * 8 | 0) * 64, (r() * 16 | 0) * 64, 64, 64); }
          c.globalAlpha = 1; c.lineCap = "round";
          c.strokeStyle = "rgba(225,240,255,.55)"; c.lineWidth = 2;                       // 細菱格
          for (var d = -H; d < W + H; d += 64) { c.beginPath(); c.moveTo(d, 0); c.lineTo(d + H, H); c.stroke(); c.beginPath(); c.moveTo(d, H); c.lineTo(d + H, 0); c.stroke(); }
          c.strokeStyle = "rgba(250,252,255,.95)"; c.lineWidth = 7;                        // 主鉛條與尖拱
          for (var x = 0; x <= W; x += 128) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
          for (var y = 0; y <= H; y += 512) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
          for (var px = 0; px < W; px += 128) for (var py = 0; py < H; py += 512) {
            c.beginPath(); c.moveTo(px + 10, py + 500); c.lineTo(px + 10, py + 170); c.arc(px + 128 - 10, py + 170, 108, Math.PI, Math.PI * 4 / 3); c.arc(px + 10, py + 170, 108, Math.PI * 5 / 3, 0); c.lineTo(px + 118, py + 500); c.stroke();
            c.beginPath(); c.arc(px + 64, py + 300, 30, 0, 7); c.stroke();
          }
          c.strokeStyle = "#f2cf7a"; c.lineWidth = 3;                                          // 金邊
          for (var x2 = 0; x2 <= W; x2 += 128) { c.beginPath(); c.moveTo(x2 + 5, 0); c.lineTo(x2 + 5, H); c.stroke(); }
          for (var k = 0; k < 220; k++) { c.fillStyle = "rgba(255,255,255," + (0.4 + r() * 0.6) + ")"; c.beginPath(); c.arc(r() * W, r() * H, 1 + r() * 2.5, 0, 7); c.fill(); }
        }, { repeat: true });
      },
      // 正立面大尖拱的彩繪玻璃：以世界樹圓窗為中心放射的鉛條、同心弧、直向窗櫺（UV＝尖拱外框 0～1）
      facadeGlass: function () {
        return canvasTex("facadeglass", 1024, 1024, function (c, W, H) {
          var g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#bdeeff"); g.addColorStop(0.35, "#5ab4f4"); g.addColorStop(0.7, "#2f7ad8"); g.addColorStop(1, "#2560c0");
          c.fillStyle = g; c.fillRect(0, 0, W, H);
          var cx = W / 2, cy = H * (1 - 0.585), r = rng(83);
          for (var i = 0; i < 90; i++) { var a = r() * Math.PI * 2, d = 0.3 + r() * 0.9; c.globalAlpha = 0.1 + r() * 0.18; c.fillStyle = r() < 0.6 ? "#e8fbff" : "#183c8c"; c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, d * W, a, a + 0.12 + r() * 0.15); c.closePath(); c.fill(); }
          c.globalAlpha = 1; c.strokeStyle = "rgba(250,253,255,.95)"; c.lineWidth = 6;
          for (var k = 0; k < 28; k++) { var an = k / 28 * Math.PI * 2; c.beginPath(); c.moveTo(cx + Math.cos(an) * W * 0.27, cy + Math.sin(an) * W * 0.27); c.lineTo(cx + Math.cos(an) * W * 1.2, cy + Math.sin(an) * W * 1.2); c.stroke(); }
          [0.34, 0.45, 0.6, 0.78].forEach(function (rr, i) { c.lineWidth = i % 2 ? 4 : 7; c.strokeStyle = i % 2 ? "#f2cf7a" : "rgba(250,253,255,.95)"; c.beginPath(); c.arc(cx, cy, W * rr, 0, 7); c.stroke(); });
          c.strokeStyle = "rgba(250,253,255,.9)"; c.lineWidth = 9;
          [0.12, 0.3, 0.7, 0.88].forEach(function (x) { c.beginPath(); c.moveTo(W * x, H); c.lineTo(W * x, cy + W * 0.3); c.stroke(); });
          for (var s2 = 0; s2 < 160; s2++) { c.fillStyle = "rgba(255,255,255," + (0.4 + r() * 0.6) + ")"; c.beginPath(); c.arc(r() * W, r() * H, 1.5 + r() * 3, 0, 7); c.fill(); }
        });
      },
      // 光之世界樹圓窗：同心光環＋符文刻度＋金色樹幹與綠色樹冠
      treeRing: function () {
        return canvasTex("treering", 1024, 1024, function (c, W, H) {
          c.clearRect(0, 0, W, H); var cx = W / 2, cy = H / 2, r = rng(57);
          var g = c.createRadialGradient(cx, cy, 0, cx, cy, W / 2); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(214,248,255,1)"); g.addColorStop(0.62, "rgba(92,190,255,.95)"); g.addColorStop(0.9, "rgba(40,120,230,.85)"); g.addColorStop(1, "rgba(40,120,230,0)");
          c.fillStyle = g; c.beginPath(); c.arc(cx, cy, W / 2, 0, 7); c.fill();
          for (var a = 0; a < 40; a++) { var an = a / 40 * Math.PI * 2; c.strokeStyle = "rgba(255,255,255,.18)"; c.lineWidth = 6; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(an) * W * 0.48, cy + Math.sin(an) * W * 0.48); c.stroke(); }
          [0.47, 0.42, 0.33, 0.25].forEach(function (k, i) { c.strokeStyle = i % 2 ? "rgba(255,236,170,.9)" : "rgba(255,255,255,.95)"; c.lineWidth = i ? 5 : 10; c.beginPath(); c.arc(cx, cy, W * k, 0, 7); c.stroke(); });
          c.fillStyle = "rgba(255,255,255,.9)"; for (var t = 0; t < 72; t++) { var at = t / 72 * Math.PI * 2; c.save(); c.translate(cx + Math.cos(at) * W * 0.445, cy + Math.sin(at) * W * 0.445); c.rotate(at); c.fillRect(-2, -10, 4, t % 3 ? 10 : 20); c.restore(); }
          // 樹幹（往下散開的根）＋樹冠
          c.fillStyle = "#d8a860"; c.beginPath(); c.moveTo(cx - 36, cy + 300); c.quadraticCurveTo(cx - 20, cy + 120, cx - 26, cy - 10); c.lineTo(cx + 26, cy - 10); c.quadraticCurveTo(cx + 20, cy + 120, cx + 36, cy + 300); c.closePath(); c.fill();
          [[-120, 300], [-70, 310], [70, 310], [120, 300]].forEach(function (q) { c.strokeStyle = "#d8a860"; c.lineWidth = 16; c.beginPath(); c.moveTo(cx, cy + 230); c.quadraticCurveTo(cx + q[0] * 0.4, cy + 270, cx + q[0], cy + q[1]); c.stroke(); });
          [[-90, -60], [90, -60], [-40, -110], [50, -100]].forEach(function (q) { c.strokeStyle = "#cf9c55"; c.lineWidth = 18; c.beginPath(); c.moveTo(cx, cy + 20); c.quadraticCurveTo(cx + q[0] * 0.3, cy - 20, cx + q[0], cy + q[1]); c.stroke(); });
          for (var b = 0; b < 70; b++) { var ba = r() * Math.PI * 2, bd = Math.sqrt(r()), bx = cx + Math.cos(ba) * bd * 230, by = cy - 120 + Math.sin(ba) * bd * 120, br = 40 + r() * 46;
            var lg = c.createRadialGradient(bx, by - br * 0.3, 0, bx, by, br); lg.addColorStop(0, r() < 0.2 ? "#f6f0a0" : "#b8ec8a"); lg.addColorStop(1, r() < 0.5 ? "#4fa24a" : "#3f8f45"); c.fillStyle = lg; c.beginPath(); c.arc(bx, by, br, 0, 7); c.fill(); }
          for (var s2 = 0; s2 < 60; s2++) { c.fillStyle = "rgba(255,250,200," + (0.5 + r() * 0.5) + ")"; c.beginPath(); c.arc(cx + (r() - 0.5) * 520, cy - 120 + (r() - 0.5) * 300, 2 + r() * 4, 0, 7); c.fill(); }
        });
      },
      // 火焰窗：暖琥珀色拱窗底＋放射光＋白金色火焰（UV＝半圓拱外框 0～1，火焰在中下方）
      flameWin: function () {
        return canvasTex("flamewin", 512, 1024, function (c, W, H) {
          var g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#ffe8a8"); g.addColorStop(0.5, "#f4b048"); g.addColorStop(1, "#c8781e"); c.fillStyle = g; c.fillRect(0, 0, W, H);
          var cx = W / 2, cy = H * 0.58;
          c.strokeStyle = "rgba(255,248,220,.75)"; c.lineWidth = 6;
          for (var i = 0; i < 14; i++) { var a = -Math.PI + i / 13 * Math.PI; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * W, cy + Math.sin(a) * W); c.stroke(); }
          [180, 250, 330].forEach(function (r, i) { c.lineWidth = i === 1 ? 4 : 7; c.strokeStyle = i === 1 ? "rgba(170,100,20,.7)" : "rgba(255,250,230,.85)"; c.beginPath(); c.arc(cx, cy, r, 0, 7); c.stroke(); });
          var rg = c.createRadialGradient(cx, cy, 0, cx, cy, 230); rg.addColorStop(0, "rgba(255,255,240,1)"); rg.addColorStop(1, "rgba(255,220,140,0)"); c.fillStyle = rg; c.fillRect(0, 0, W, H);
          c.save(); c.translate(cx, cy + 150); c.shadowColor = "#fff6d0"; c.shadowBlur = 40;
          var fg = c.createLinearGradient(0, -330, 0, 0); fg.addColorStop(0, "#fffdf0"); fg.addColorStop(0.6, "#ffe48a"); fg.addColorStop(1, "#ffb43c"); c.fillStyle = fg;
          c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(130, -60, 150, -200, 20, -330); c.bezierCurveTo(40, -230, -10, -190, -50, -230); c.bezierCurveTo(-150, -150, -130, -60, 0, 0); c.fill();
          c.fillStyle = "rgba(255,255,255,.95)"; c.beginPath(); c.moveTo(0, -20); c.bezierCurveTo(60, -60, 60, -140, 5, -200); c.bezierCurveTo(-55, -140, -55, -60, 0, -20); c.fill(); c.restore();
        });
      },
      // 地面青色光紋（電路般的折線、節點圓點；加亮混合用，背景黑色）
      circuit: function () {
        return canvasTex("circuit", 512, 1024, function (c, W, H) {
          c.fillStyle = "#000"; c.fillRect(0, 0, W, H); var r = rng(64);
          c.strokeStyle = "rgba(150,245,255,1)"; c.shadowColor = "#7ff0ff"; c.shadowBlur = 10; c.lineCap = "round"; c.lineJoin = "round";
          for (var i = 0; i < 16; i++) {
            var x = W * (0.12 + r() * 0.76), yy = 0; c.lineWidth = r() < 0.3 ? 6 : 3.5; c.beginPath(); c.moveTo(x, yy);
            while (yy < H) { var step = 60 + r() * 140, dx = (r() < 0.5 ? -1 : 1) * (20 + r() * 70); yy += step; c.lineTo(x, yy); if (r() < 0.6) { x = Math.max(20, Math.min(W - 20, x + dx)); yy += Math.abs(dx); c.lineTo(x, yy); } }
            c.stroke();
            for (var k = 0; k < 2; k++) { c.fillStyle = "rgba(200,255,255,1)"; c.beginPath(); c.arc(x, Math.min(H - 10, r() * H), 7, 0, 7); c.fill(); }
          }
        });
      },
      // 神聖幾何徽章（梅塔特隆立方）：13 個圓、全部連線、六芒星，白紫色發光（加亮混合用，背景黑色）
      metatron: function () {
        return canvasTex("metatron", 512, 512, function (c, W, H) {
          c.clearRect(0, 0, W, H); var cx = W / 2, cy = H / 2, R1 = 62, P = [[cx, cy]];
          for (var i = 0; i < 6; i++) { var a = i / 6 * Math.PI * 2 - Math.PI / 2; P.push([cx + Math.cos(a) * R1 * 2, cy + Math.sin(a) * R1 * 2]); }
          for (var j = 0; j < 6; j++) { var b = j / 6 * Math.PI * 2 - Math.PI / 2; P.push([cx + Math.cos(b) * R1 * 3.46, cy + Math.sin(b) * R1 * 3.46]); }
          var gl = c.createRadialGradient(cx, cy, 0, cx, cy, W / 2); gl.addColorStop(0, "rgba(220,200,255,.35)"); gl.addColorStop(1, "rgba(150,100,240,0)"); c.fillStyle = gl; c.fillRect(0, 0, W, H);
          c.shadowColor = "#f0e6ff"; c.shadowBlur = 18; c.strokeStyle = "rgba(250,246,255,1)"; c.lineWidth = 7;   // 線條要粗：放大後約 30 公尺寬，遠看才清楚
          for (var p = 0; p < P.length; p++) for (var q = p + 1; q < P.length; q++) { c.beginPath(); c.moveTo(P[p][0], P[p][1]); c.lineTo(P[q][0], P[q][1]); c.stroke(); }
          c.lineWidth = 11; P.forEach(function (pt) { c.beginPath(); c.arc(pt[0], pt[1], R1 * 0.72, 0, 7); c.stroke(); });
          c.lineWidth = 16; c.beginPath(); c.arc(cx, cy, W * 0.46, 0, 7); c.stroke(); c.lineWidth = 7; c.beginPath(); c.arc(cx, cy, W * 0.405, 0, 7); c.stroke();
        });
      },
      bannerMeta: function () {
        return canvasTex("bannermeta", 256, 512, function (c, W, H) {
          var g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#8a5ce6"); g.addColorStop(1, "#4b2a9e"); c.fillStyle = g;
          c.beginPath(); c.moveTo(0, 0); c.lineTo(W, 0); c.lineTo(W, H - 60); c.lineTo(W / 2, H); c.lineTo(0, H - 60); c.closePath(); c.fill();
          c.strokeStyle = "#f2cf7a"; c.lineWidth = 10; c.stroke();
          c.strokeStyle = "rgba(255,255,255,.95)"; c.lineWidth = 6; var cx = W / 2, cy = 210;
          c.beginPath(); c.arc(cx, cy, 70, 0, 7); c.stroke();
          for (var k = 0; k < 2; k++) { c.beginPath(); for (var i = 0; i < 3; i++) { var a = i / 3 * Math.PI * 2 + k * Math.PI / 3 - Math.PI / 2; c[i ? "lineTo" : "moveTo"](cx + Math.cos(a) * 62, cy + Math.sin(a) * 62); } c.closePath(); c.stroke(); }
          c.beginPath(); c.arc(cx, cy, 16, 0, 7); c.stroke();
          c.fillStyle = "#f2cf7a"; c.fillRect(30, 330, W - 60, 6); c.fillRect(50, 352, W - 100, 4);
        });
      },
      // 太陽羅盤圓窗：暖金放射光、同心環、16 道光芒、八角星
      roseSun: function () {
        return canvasTex("rosesun", 512, 512, function (c, W, H) {
          c.clearRect(0, 0, W, H); var cx = W / 2, cy = H / 2;
          var g = c.createRadialGradient(cx, cy, 0, cx, cy, W / 2); g.addColorStop(0, "#fffbe6"); g.addColorStop(0.35, "#ffd98a"); g.addColorStop(0.8, "#f2a640"); g.addColorStop(1, "#c8781e");
          c.fillStyle = g; c.beginPath(); c.arc(cx, cy, W / 2, 0, 7); c.fill();
          c.strokeStyle = "rgba(255,248,220,.95)"; c.lineWidth = 5;
          for (var i = 0; i < 16; i++) { var a = i / 16 * Math.PI * 2; c.beginPath(); c.moveTo(cx + Math.cos(a) * 60, cy + Math.sin(a) * 60); c.lineTo(cx + Math.cos(a) * 250, cy + Math.sin(a) * 250); c.stroke(); }
          [0.47, 0.36, 0.24, 0.12].forEach(function (k, i) { c.lineWidth = i % 2 ? 4 : 8; c.strokeStyle = i % 2 ? "rgba(180,110,30,.8)" : "rgba(255,250,230,.95)"; c.beginPath(); c.arc(cx, cy, W * k, 0, 7); c.stroke(); });
          c.fillStyle = "rgba(255,255,245,.95)"; c.beginPath();
          for (var k = 0; k < 16; k++) { var b = k / 16 * Math.PI * 2 - Math.PI / 2, rr = k % 2 ? 40 : 150; c[k ? "lineTo" : "moveTo"](cx + Math.cos(b) * rr, cy + Math.sin(b) * rr); } c.closePath(); c.fill();
        });
      },
      // 冥想光門：藍色放射光、同心光環、盤坐的光之人形與頭頂火焰光
      meditate: function () {
        return canvasTex("meditate", 1024, 1024, function (c, W, H) {
          c.clearRect(0, 0, W, H); var cx = W / 2, cy = H / 2, r = rng(91);
          var g = c.createRadialGradient(cx, cy * 1.05, 0, cx, cy, W / 2); g.addColorStop(0, "rgba(120,205,250,1)"); g.addColorStop(0.35, "rgba(60,150,235,1)"); g.addColorStop(0.75, "rgba(28,95,205,.98)"); g.addColorStop(1, "rgba(18,60,160,.92)");
          c.fillStyle = g; c.beginPath(); c.arc(cx, cy, W / 2, 0, 7); c.fill();
          for (var a = 0; a < 48; a++) { var an = a / 48 * Math.PI * 2; c.strokeStyle = "rgba(255,255,255,.14)"; c.lineWidth = 8; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(an) * W, cy + Math.sin(an) * W); c.stroke(); }
          [0.46, 0.4, 0.3].forEach(function (k, i) { c.strokeStyle = i === 1 ? "rgba(255,236,170,.8)" : "rgba(255,255,255,.85)"; c.lineWidth = i ? 4 : 9; c.beginPath(); c.arc(cx, cy, W * k, 0, 7); c.stroke(); });
          // 盤坐的人形（藍白色、外發光）
          c.save(); c.shadowColor = "rgba(160,230,255,1)"; c.shadowBlur = 36; c.fillStyle = "rgba(225,245,255,1)";
          c.beginPath(); c.ellipse(cx, cy + 250, 230, 62, 0, 0, 7); c.fill();                                           // 盤腿
          c.beginPath(); c.moveTo(cx - 120, cy + 230); c.quadraticCurveTo(cx - 135, cy + 40, cx - 70, cy - 20); c.lineTo(cx + 70, cy - 20); c.quadraticCurveTo(cx + 135, cy + 40, cx + 120, cy + 230); c.closePath(); c.fill();   // 身體
          c.beginPath(); c.arc(cx, cy - 85, 62, 0, 7); c.fill();                                                          // 頭
          c.lineWidth = 34; c.strokeStyle = "rgba(205,240,255,.95)"; c.lineCap = "round";
          [-1, 1].forEach(function (sd) { c.beginPath(); c.moveTo(cx + sd * 90, cy + 10); c.quadraticCurveTo(cx + sd * 170, cy + 150, cx + sd * 70, cy + 215); c.stroke(); });   // 手臂放在膝上
          c.restore();
          var fl = c.createRadialGradient(cx, cy - 210, 0, cx, cy - 210, 110); fl.addColorStop(0, "rgba(255,255,255,.95)"); fl.addColorStop(1, "rgba(160,230,255,0)");
          c.fillStyle = fl; c.beginPath(); c.moveTo(cx, cy - 330); c.quadraticCurveTo(cx + 60, cy - 210, cx, cy - 150); c.quadraticCurveTo(cx - 60, cy - 210, cx, cy - 330); c.fill();
          for (var s2 = 0; s2 < 90; s2++) { c.fillStyle = "rgba(255,255,255," + (0.4 + r() * 0.6) + ")"; c.beginPath(); c.arc(cx + (r() - 0.5) * 900, cy + (r() - 0.5) * 900, 1.5 + r() * 3.5, 0, 7); c.fill(); }
          c.globalCompositeOperation = "destination-in"; c.beginPath(); c.arc(cx, cy, W / 2, 0, 7); c.fill(); c.globalCompositeOperation = "source-over";
        });
      },
      // 養生村旗：藍底、金邊、白色蓮花
      bannerLotus: function () {
        return canvasTex("bannerlotus", 256, 512, function (c, W, H) {
          var g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#4a86e6"); g.addColorStop(1, "#2251b0"); c.fillStyle = g;
          c.beginPath(); c.moveTo(0, 0); c.lineTo(W, 0); c.lineTo(W, H - 60); c.lineTo(W / 2, H); c.lineTo(0, H - 60); c.closePath(); c.fill();
          c.strokeStyle = "#f2cf7a"; c.lineWidth = 10; c.stroke();
          c.save(); c.translate(W / 2, 230); c.fillStyle = "rgba(255,255,255,.95)";
          [[-1.05, 0.8], [-0.5, 0.95], [0, 1], [0.5, 0.95], [1.05, 0.8]].forEach(function (p) { c.save(); c.rotate(p[0] * 0.7); c.beginPath(); c.moveTo(0, 20); c.quadraticCurveTo(38 * p[1], -40, 0, -100 * p[1]); c.quadraticCurveTo(-38 * p[1], -40, 0, 20); c.fill(); c.restore(); });
          c.fillRect(-60, 26, 120, 6); c.restore();
          c.fillStyle = "#f2cf7a"; c.fillRect(30, 330, W - 60, 6); c.fillRect(50, 352, W - 100, 4);
        });
      },
      // 學院旗：藍底、金邊、世界樹徽章
      bannerTree: function () {
        return canvasTex("bannertree", 256, 512, function (c, W, H) {
          var g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#3d7be0"); g.addColorStop(1, "#1d4aa8"); c.fillStyle = g;
          c.beginPath(); c.moveTo(0, 0); c.lineTo(W, 0); c.lineTo(W, H - 60); c.lineTo(W / 2, H); c.lineTo(0, H - 60); c.closePath(); c.fill();
          c.strokeStyle = "#f2cf7a"; c.lineWidth = 10; c.stroke();
          c.strokeStyle = "rgba(255,255,255,.9)"; c.lineWidth = 7; c.beginPath(); c.arc(W / 2, 200, 70, 0, 7); c.stroke();
          c.fillStyle = "#ffffff"; c.fillRect(W / 2 - 6, 190, 12, 70);
          [[0, -30, 34], [-34, -6, 26], [34, -6, 26], [-18, -38, 22], [20, -38, 22]].forEach(function (b) { c.beginPath(); c.arc(W / 2 + b[0], 200 + b[1], b[2], 0, 7); c.fill(); });
          c.fillStyle = "#f2cf7a"; c.fillRect(30, 330, W - 60, 6); c.fillRect(50, 352, W - 100, 4);
        });
      },
      label: function (text, sub, tint) {
        return canvasTex("lbl-" + text + sub, 512, 160, function (c, W, H) {
          c.clearRect(0, 0, W, H);
          c.fillStyle = "rgba(14,34,58,.72)"; var r = 36;
          c.beginPath(); c.moveTo(r, 8); c.lineTo(W - r, 8); c.quadraticCurveTo(W - 8, 8, W - 8, r + 8); c.lineTo(W - 8, H - r - 8); c.quadraticCurveTo(W - 8, H - 8, W - r, H - 8); c.lineTo(r, H - 8); c.quadraticCurveTo(8, H - 8, 8, H - r - 8); c.lineTo(8, r + 8); c.quadraticCurveTo(8, 8, r, 8); c.fill();
          c.strokeStyle = tint || "#f2cf7a"; c.lineWidth = 4; c.stroke();
          c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#fff6dc";
          c.font = "700 58px 'Noto Sans TC','PingFang TC','Microsoft JhengHei',sans-serif"; c.fillText(text, W / 2, sub ? 64 : H / 2);
          if (sub) { c.fillStyle = tint || "#f2cf7a"; c.font = "600 32px 'Noto Sans TC','PingFang TC','Microsoft JhengHei',sans-serif"; c.fillText(sub, W / 2, 118); }
        });
      }
    };
    T.art = {};
    T.drop = function (t) { Object.keys(cache).forEach(function (k) { if (cache[k] === t) delete cache[k]; }); };   // 區域釋放時（world-zones.js）：忘掉這張，下次用到重畫
    T.each = function (f) { Object.keys(cache).forEach(function (k) { f(cache[k]); }); };
    T.dispose = function () { Object.keys(cache).forEach(function (k) { cache[k].dispose(); }); };
    return T;
  }

  /* ================================================================ 場景積木 */
  function Ctx(THREE, scene, opt) {
    this.THREE = THREE; this.scene = scene; this.opt = opt = opt || {};
    this.q = opt.quality || "mid"; this.low = this.q === "low"; this.phone = !!opt.phone;
    this.phys = new Physics();
    this.batch = new Batcher(THREE);
    // 串流模組（world-stream.js）：opt.shareFrom = 主 ctx，共用貼圖、材質、幾何快取（不重複建立），自己有碰撞、合併網格與根群組
    var sf = opt.shareFrom; this.shared = !!sf;
    if (sf) { this.tex = sf.tex; this.mats = sf.mats; this.geos = sf.geos; }
    else { this.tex = makeTextures(THREE, opt.aniso || 1); this.tex.art = opt.art || {}; this.tex.S = opt.scale || 1; this.mats = {}; this.geos = {}; }
    this.anims = []; this.labels = []; this.portals = []; this.railJobs = []; this.lights = [];
    this.glowables = []; this.glowSprites = []; this.glow = 1;   // 時段切換時調整：發光材質、光暈、點光源的強度
    this.root = new THREE.Group(); this.root.name = "World"; scene.add(this.root);
    this.live = new THREE.Group(); this.live.name = "WorldLive"; scene.add(this.live);
    this.rand = rng(opt.seed || 1234);
    this.art = opt.art || {};   // 從主畫面與分鏡圖裁出的手繪貼圖（HTMLImageElement），沒有時改用程式貼圖
    // 地圖比例：地圖檔用「配置單位」，S 倍放大成公尺（浮島、建築、廣場、道路）；欄杆、台階、路燈、地磚、小草維持真人尺寸
    this.S = opt.scale || 1; this.TS = Math.max(1, this.S * 0.45);   // TS：樹木放大倍數
  }
  var P = Ctx.prototype;
  /** 手繪貼圖（同一張只建立一次）；rx, ry 是重複次數 */
  P.artTex = function (key, rx, ry) {
    var img = this.art[key]; if (!img) return null;
    var k = "art_" + key + "_" + (rx || 1) + "x" + (ry || 1); if (this.mats[k]) return this.mats[k];
    var THREE = this.THREE, t = new THREE.Texture(img); t.needsUpdate = true; t.encoding = THREE.sRGBEncoding;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx || 1, ry || 1); t.anisotropy = this.opt.aniso || 1;
    this.mats[k] = t; this._artTex = (this._artTex || []).concat(t); return t;
  };
  P.lin = function (hex) { return new this.THREE.Color(hex).convertSRGBToLinear(); };

  /* ---------------- 材質強化：世界座標細節（明暗、凹凸、粗糙度）、雲影、隨風擺動 ----------------
   同一個材質可以疊加多種強化；每種組合有自己的著色器快取鍵（three r128 預設用 onBeforeCompile 原始碼當快取鍵，
   不設定的話不同強化的材質會共用錯的著色器）。 */
  P.dataTex = function (key, rx) {
    var img = this.art[key]; if (!img) return null;
    var k = "data_" + key; if (this.mats[k]) return this.mats[k];
    var THREE = this.THREE, t = new THREE.Texture(img); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = this.opt.aniso || 1;
    if (rx) t.repeat.set(rx, rx);
    return (this.mats[k] = t);
  };
  P.enhance = function (m, feat) {
    if (!m || !m.isMaterial) return;
    var f = m.userData.feat || (m.userData.feat = {}); Object.keys(feat).forEach(function (k) { f[k] = feat[k]; });
    var U = this.sharedU || (this.sharedU = { uTime: { value: 0 }, uSway: { value: 1 }, uCloudK: { value: 0 }, uCloudT: { value: 0 } });
    m.extensions = m.extensions || {}; m.extensions.derivatives = true;
    var key = "mfx|" + (f.detail ? f.detail.tex.uuid + ":" + f.detail.scale + ":" + f.detail.alb + ":" + f.detail.bump + ":" + f.detail.rough : "") + "|" + (f.cloud ? 1 : 0) + "|" + (f.sway || "");
    m.customProgramCacheKey = function () { return key; };
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uTime = U.uTime; sh.uniforms.uSway = U.uSway; sh.uniforms.uCloudK = U.uCloudK; sh.uniforms.uCloudT = U.uCloudT; var WF = f.sway === "grass" && w.MFChar && w.MFChar.WindFX; if (WF) sh.uniforms.uGust = { value: WF.G };
      var V = "uniform float uTime; uniform float uSway; varying vec3 vFxW; varying vec3 vFxN;\n", Fh = "uniform float uCloudK; uniform float uCloudT; varying vec3 vFxW; varying vec3 vFxN;\n" +
        "float fxH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }" +
        "float fxN(vec2 p){ vec2 i = floor(p), q = fract(p); q = q * q * (3.0 - 2.0 * q); return mix(mix(fxH(i), fxH(i + vec2(1.0, 0.0)), q.x), mix(fxH(i + vec2(0.0, 1.0)), fxH(i + vec2(1.0, 1.0)), q.x), q.y); }\n";
      sh.vertexShader = (WF ? "uniform vec4 uGust;\n" : "") + V + sh.vertexShader;
      var wpos = "vec4 fxw = modelMatrix * vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n fxw = modelMatrix * instanceMatrix * vec4(transformed, 1.0);\n#endif\n";
      if (f.sway) sh.vertexShader = sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n" + wpos +
        (f.sway === "grass" ? " float fxk = uSway * 0.12 * transformed.y;" : " float fxk = uSway * (0.05 + 0.03 * sin(fxw.x * 0.13 + fxw.z * 0.07));") +
        " transformed.x += sin(uTime * 1.7 + fxw.x * 0.6 + fxw.z * 0.4) * fxk; transformed.z += cos(uTime * 1.3 + fxw.z * 0.6 + fxw.x * 0.3) * fxk * 0.8;" +
        (WF ? "\n#ifdef USE_INSTANCING\n { vec3 wx = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; float hh = clamp(transformed.y, 0.0, 1.0) * 0.6; " + WF.BEND + " vec3 iv = vec3(mfB.x, -length(mfB) * 0.4, mfB.y) * mat3(instanceMatrix); transformed += iv / max(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), 0.01); }\n#endif\n" : ""));
      sh.vertexShader = sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n {" + wpos + " vFxW = fxw.xyz; }\n vFxN = normalize(mat3(modelMatrix) * objectNormal);");
      var F = sh.fragmentShader;
      if (f.sway === "grass") F = F.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n normal = normalize(vNormal);");   // 草葉背面也用朝上的法線（不會變黑）
      if (f.detail) {
        sh.uniforms.uDTex = { value: f.detail.tex };
        Fh += "uniform sampler2D uDTex; vec3 fxD = vec3(0.5);" +
          "vec3 fxTri(vec3 p, vec3 n){ vec3 b = pow(abs(n), vec3(4.0)); b /= (b.x + b.y + b.z); return texture2D(uDTex, p.zy).rgb * b.x + texture2D(uDTex, p.xz).rgb * b.y + texture2D(uDTex, p.xy).rgb * b.z; }" +
          "vec3 fxBump(vec3 sp, vec3 sn, vec2 dH){ vec3 sx = dFdx(sp), sy = dFdy(sp); vec3 r1 = cross(sy, sn), r2 = cross(sn, sx); float det = dot(sx, r1) * (gl_FrontFacing ? 1.0 : -1.0); return normalize(abs(det) * sn - sign(det) * (dH.x * r1 + dH.y * r2)); }\n";
        var D = f.detail, sc = (+D.scale).toFixed(4);
        F = F.replace("#include <map_fragment>", "#include <map_fragment>\n fxD = fxTri(vFxW * " + sc + ", normalize(vFxN)); diffuseColor.rgb *= mix(1.0, fxD.r * 1.12, " + (+D.alb).toFixed(3) + ");");
        if (F.indexOf("#include <roughnessmap_fragment>") >= 0) F = F.replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor * mix(1.0, 0.55 + fxD.b * 0.9, " + (+D.rough).toFixed(3) + "), 0.04, 1.0);");
        F = F.replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n normal = fxBump(-vViewPosition, normal, vec2(dFdx(fxD.g), dFdy(fxD.g)) * " + (+D.bump).toFixed(3) + ");");
      }
      if (f.cloud) F = F.replace("#include <dithering_fragment>", "#include <dithering_fragment>\n vec2 fxq = vFxW.xz * 0.022 + vec2(uCloudT * 0.012, uCloudT * 0.007); float fxc = smoothstep(0.5, 0.78, fxN(fxq) * 0.65 + fxN(fxq * 2.3) * 0.35); gl_FragColor.rgb *= 1.0 - uCloudK * fxc;");
      sh.fragmentShader = Fh + F;
    };
    m.needsUpdate = true;
  };
  /** 依畫質套用寫實細節（地圖建完後呼叫一次） */
  P.realism = function () {
    if (this.low) return;
    var self = this, d = function (k, tex, scale, alb, bump, rough) { var m = self.mats[k], t = self.dataTex(tex); if (m && m.isMaterial && t) self.enhance(m, { detail: { tex: t, scale: scale, alb: alb, bump: bump, rough: rough } }); };
    var hiQ = this.q === "high" || this.q === "ultra", B = hiQ ? 1 : 0.7;
    d("stone", "d_wall", 0.5, 0.22, 0.7 * B, 0.5); d("stoneDark", "d_wall", 0.5, 0.3, 0.9 * B, 0.5);
    d("pave", "d_floor", 0.5, 0.45, 0.8 * B, 0.8); d("road", "d_floor", 0.5, 0.45, 0.8 * B, 0.8);
    Object.keys(this.mats).forEach(function (k) { if (/^(road\d|bridgeDeck)/.test(k)) d(k, "d_floor", 0.5, 0.45, 0.8 * B, 0.8); if (/^win(Cyan|Warm|Violet)/.test(k)) d(k, "d_wall", 0.5, 0.25, 1.0 * B, 0.5); });
    ["goldRoof", "violetRoof", "blueRoof"].forEach(function (k) { d(k, "d_roof", 0.9, 0.45, 1.6 * B, 0.7); });
    var big = this.S > 1 ? 1 / (this.S * 0.3) : 1;                                  // 大地圖：岩層紋理跟著懸崖放大
    ["rock", "rockDark", "earth"].forEach(function (k) { d(k, "d_rock", 0.16 * big, 0.55, 2.2 * B, 0.6); });
    d("gold", "d_gold", 1.1, 0.35, 1.3 * B, 0.5);                          // 金邊雕花
    d("trunk", "d_rock", 1.6, 0.5, 1.4 * B, 0.5); d("worldTrunk", "d_rock", 0.6 * big, 0.35, 1.6 * B, 0.5);
    // 水面：波紋法線＋天空反射
    var wn = this.dataTex("n_water", 3), w = this.mats.water;
    if (wn && w) { w.normalMap = wn; w.normalScale.set(0.5, 0.5); w.roughness = 0.04; w.metalness = 0.35; w.needsUpdate = true; this.anims.push(function (t) { wn.offset.set(t * 0.02, t * 0.013); }); }
  };
  /** 共用材質（同一個 key 只建立一次） */
  P.mat = function (key) {
    if (this.mats[key]) return this.mats[key];
    var THREE = this.THREE, L = this.lin.bind(this), t = this.tex, m;
    var std = function (o) { return new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.75, metalness: 0 }, o)); };
    var basic = function (o) { return new THREE.MeshBasicMaterial(o); };
    var self = this, glow = function (m, base) { self.glowables.push({ m: m, base: base, kind: m.isMeshBasicMaterial ? "basic" : "emissive" }); return m; };
    switch (key) {
      case "stone": m = std({ color: L("#f7f0e3"), roughness: 0.5, emissive: L("#3a2e1c"), emissiveIntensity: 0.08 }); break;
      case "stoneDark": m = std({ color: L("#e6d7bc"), roughness: 0.6 }); break;
      case "gold": m = std({ color: L("#f0c25e"), metalness: 0.85, roughness: 0.25, emissive: L("#6a4408"), emissiveIntensity: 0.45 }); break;
      case "goldRoof": m = std({ color: L("#f2b648"), metalness: 0.6, roughness: 0.3, emissive: L("#6a3c06"), emissiveIntensity: 0.4 }); break;
      case "violetRoof": m = std({ color: L("#a07ef0"), metalness: 0.35, roughness: 0.35, emissive: L("#3a1c80"), emissiveIntensity: 0.45 }); break;
      case "blueRoof": m = std({ color: L("#5c9df0"), metalness: 0.45, roughness: 0.28, emissive: L("#123c80"), emissiveIntensity: 0.25 }); break;
      case "pave": m = std({ map: t.pave(), roughness: 0.4, metalness: 0.05 }); break;
      case "road": m = std({ map: t.road(), roughness: 0.45 }); break;
      case "grass": m = std({ map: t.grass(), roughness: 0.95, emissive: L("#2c5a12"), emissiveIntensity: 0.12 }); if (this.S > 1) m.map.repeat.set(48, 48); break;
      case "rock": m = this.art.cliff ? std({ map: this.artTex("cliff", this.S > 1 ? 8 : 3, this.S > 1 ? 6 : 2), color: L("#f6f0e8"), roughness: 0.9, emissive: L("#20283c"), emissiveIntensity: 0.25 }) : std({ map: t.rock(), color: L("#f2ece2"), roughness: 0.92, flatShading: true }); break;
      case "rockDark": m = this.art.cliff ? std({ map: this.artTex("cliff", this.S > 1 ? 8 : 3, this.S > 1 ? 6 : 2), color: L("#c8cfe6"), roughness: 0.9, emissive: L("#1a2030"), emissiveIntensity: 0.25 }) : std({ map: t.rock(), color: L("#d4ccc0"), roughness: 0.92, flatShading: true }); break;
      case "earth": m = std({ color: L("#b39268"), roughness: 1 }); break;
      case "trunk": m = std({ color: L("#a57a4e"), roughness: 0.85 }); break;
      case "worldTrunk": m = this.art.bark ? glow(std({ map: this.artTex("bark", 3, 2), emissiveMap: this.artTex("bark", 3, 2), color: L("#ffffff"), roughness: 0.55, emissive: L("#ffd08a"), emissiveIntensity: 0.55 }), 0.55) : glow(std({ color: L("#e2b97c"), roughness: 0.6, emissive: L("#c07a20"), emissiveIntensity: 0.4 }), 0.4); break;
      case "leaf": m = this.art.foliage ? std({ map: this.artTex("foliage", 2, 2), color: L("#ffffff"), roughness: 0.8, emissive: L("#1f4a10"), emissiveIntensity: 0.2 }) : std({ color: L("#5fb544"), roughness: 0.8, emissive: L("#1f5a12"), emissiveIntensity: 0.18 }); break;
      case "leaf2": m = this.art.foliage ? std({ map: this.artTex("foliage", 2, 2), color: L("#e8ffb0"), roughness: 0.8, emissive: L("#3a6a10"), emissiveIntensity: 0.2 }) : std({ color: L("#93d454"), roughness: 0.8, emissive: L("#3a6a10"), emissiveIntensity: 0.18 }); break;
      case "leafDark": m = this.art.foliage ? std({ map: this.artTex("foliage", 2, 2), color: L("#a8d89a"), roughness: 0.8, emissive: L("#103a10"), emissiveIntensity: 0.15 }) : std({ color: L("#3e9440"), roughness: 0.85, emissive: L("#123f12"), emissiveIntensity: 0.15 }); break;
      case "leafGold": m = this.art.foliage ? glow(std({ map: this.artTex("foliage", 2, 2), color: L("#fff0a8"), roughness: 0.8, emissive: L("#8a7a10"), emissiveIntensity: 0.3 }), 0.3) : glow(std({ color: L("#cfe266"), roughness: 0.7, emissive: L("#8a7a10"), emissiveIntensity: 0.3 }), 0.3); break;
      case "pink": m = this.art.blossom ? std({ map: this.artTex("blossom", 2, 2), color: L("#ffffff"), roughness: 0.8, emissive: L("#6a2040"), emissiveIntensity: 0.18 }) : std({ color: L("#f7a6c8"), roughness: 0.75, emissive: L("#6a2040"), emissiveIntensity: 0.18 }); break;
      case "pink2": m = this.art.blossom ? std({ map: this.artTex("blossom", 2, 2), color: L("#ffe6f0"), roughness: 0.8, emissive: L("#6a3048"), emissiveIntensity: 0.18 }) : std({ color: L("#ffd2e6"), roughness: 0.75, emissive: L("#6a3048"), emissiveIntensity: 0.15 }); break;
      case "flower": m = std({ color: L("#ffffff"), roughness: 0.7, emissive: L("#ffffff"), emissiveIntensity: 0.12 }); break;
      case "leafCard": case "leafCard2": case "leafCardGold": case "leafCardDark": case "petalCard": case "vineCard":
        m = std({ map: this.artTex(key === "petalCard" ? "petals" : "leaves", 1, 1), color: L({ leafCard: "#ffffff", leafCard2: "#e2f5a8", leafCardGold: "#f6eb9a", leafCardDark: "#9cc488", petalCard: "#ffffff", vineCard: "#7fb86a" }[key]),
          alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75, emissive: L(key === "petalCard" ? "#5a2038" : "#1a3a0e"), emissiveIntensity: 0.22 });
        m.userData.alphaCard = true; break;
      case "cloud": m = std({ map: this.artTex("cloud", 1, 1), color: L("#ffffff"), roughness: 1, emissive: L("#ffffff"), emissiveIntensity: 0.32, emissiveMap: this.artTex("cloud", 1, 1) }); break;
      case "glass": m = glow(std({ color: L("#d6f2ff"), metalness: 0.6, roughness: 0.05, transparent: true, opacity: 0.3, depthWrite: false, emissive: L("#7fd3ff"), emissiveIntensity: 0.22, side: THREE.DoubleSide }), 0.22); break;
      case "glassViolet": m = glow(std({ color: L("#e2d2ff"), metalness: 0.6, roughness: 0.05, transparent: true, opacity: 0.42, depthWrite: false, emissive: L("#a06cf5"), emissiveIntensity: 0.4, side: THREE.DoubleSide }), 0.4); break;
      case "glassBlue": m = glow(std({ color: L("#a8d8ff"), metalness: 0.6, roughness: 0.06, transparent: true, opacity: 0.6, depthWrite: false, emissive: L("#3f9be6"), emissiveIntensity: 0.45, side: THREE.DoubleSide }), 0.45); break;
      case "glazeCyan": m = glow(new THREE.MeshPhysicalMaterial({ color: L("#5fd2e8"), metalness: 0.35, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08, emissive: L("#1aa6c8"), emissiveIntensity: 0.35, reflectivity: 0.8 }), 0.35); break;
      case "water": m = glow(std({ color: L("#6fd6ff"), roughness: 0.05, metalness: 0.4, emissive: L("#26a8e6"), emissiveIntensity: 0.55, transparent: true, opacity: 0.9 }), 0.55); break;
      case "winWarm": m = glow(std({ map: t.windows("warm"), emissiveMap: t.windows("warm", true), emissive: L("#ffffff"), emissiveIntensity: 0.8, roughness: 0.5 }), 0.8); break;
      case "winCyan": m = glow(std({ map: t.windows("cyan"), emissiveMap: t.windows("cyan", true), emissive: L("#ffffff"), emissiveIntensity: 0.8, roughness: 0.5 }), 0.8); break;
      case "winViolet": m = glow(std({ map: t.windows("violet"), emissiveMap: t.windows("violet", true), emissive: L("#ffffff"), emissiveIntensity: 0.8, roughness: 0.5 }), 0.8); break;
      case "glowCyan": m = glow(basic({ color: L("#a6f0ff") }), 1); break;
      case "facadeGlass": m = glow(std({ map: t.facadeGlass(), emissiveMap: t.facadeGlass(), emissive: L("#ffffff"), emissiveIntensity: 0.6, roughness: 0.15, metalness: 0.3 }), 0.6); break;
      case "stained": m = glow(std({ map: t.stained(), emissiveMap: t.stained(), emissive: L("#ffffff"), emissiveIntensity: 0.55, roughness: 0.15, metalness: 0.35 }), 0.55); break;
      case "crystal": m = glow(new THREE.MeshPhysicalMaterial({ color: L("#9fe0ff"), metalness: 0.2, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05, emissive: L("#2f9fe0"), emissiveIntensity: 0.4, reflectivity: 0.9 }), 0.4); break;
      case "bannerLotus": m = std({ map: t.bannerLotus(), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.7, emissive: L("#0a2470"), emissiveIntensity: 0.3 }); break;
      case "bannerMeta": m = std({ map: t.bannerMeta(), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.7, emissive: L("#2a0a70"), emissiveIntensity: 0.3 }); break;
      case "leafCyan": m = glow(std({ map: this.art.foliage ? this.artTex("foliage", 2, 2) : null, color: L("#a8f4ff"), roughness: 0.7, emissive: L("#2ab8d8"), emissiveIntensity: 0.45 }), 0.45); break;
      case "stainedViolet": m = glow(std({ map: t.stained("violet"), emissiveMap: t.stained("violet"), color: L("#ffffff"), emissive: L("#ffffff"), emissiveIntensity: 0.6, roughness: 0.15, metalness: 0.35 }), 0.6); break;
      case "bannerTree": m = std({ map: t.bannerTree(), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.7, emissive: L("#0a2470"), emissiveIntensity: 0.3 }); break;
      case "glowGold": m = glow(basic({ color: L("#ffe39a") }), 1); break;
      case "glowViolet": m = glow(basic({ color: L("#dcc2ff") }), 1); break;
      case "glowPink": m = glow(basic({ color: L("#ffd4e6") }), 1); break;
      case "banner": m = std({ color: L("#2e62d0"), roughness: 0.7, side: THREE.DoubleSide, emissive: L("#0a2470"), emissiveIntensity: 0.3 }); break;
      case "bannerViolet": m = std({ color: L("#6a46c8"), roughness: 0.7, side: THREE.DoubleSide }); break;
      default: throw new Error("unknown material " + key);
    }
    if (/^(pave|road)$/.test(key)) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -4; }   // 地磚蓋在草地上：遠處不閃爍
    m.name = key; this.mats[key] = m; return m;
  };
  /** 共用幾何（同參數只建立一次） */
  P.geo = function (key, make) { var g = this.geos[key] || (this.geos[key] = make()); if (g && !g.name) g.name = key; return g; };

  /** 把幾何以位置、旋轉、縮放加入靜態合併 */
  P.put = function (geom, matKey, x, y, z, ry, sx, sy, sz, opt, rx, rz) {
    var THREE = this.THREE, m = this._m || (this._m = new THREE.Matrix4()), q = this._q || (this._q = new THREE.Quaternion()), e = this._e || (this._e = new THREE.Euler());
    e.set(rx || 0, ry || 0, rz || 0, "YXZ"); q.setFromEuler(e);
    if (!this._v1) { this._v1 = new THREE.Vector3(); this._v2 = new THREE.Vector3(); }
    m.compose(this._v1.set(x, y, z), q, this._v2.set(sx == null ? 1 : sx, sy == null ? (sx == null ? 1 : sx) : sy, sz == null ? (sx == null ? 1 : sx) : sz));
    this.batch.add(geom, typeof matKey === "string" ? this.mat(matKey) : matKey, m, opt);
  };
  P.box = function (matKey, x, y, z, wd, ht, dp, ry, opt) { this.put(this.geo("box", function () { return new this.THREE.BoxGeometry(1, 1, 1); }.bind(this)), matKey, x, y, z, ry, wd, ht, dp, opt); };
  P.cyl = function (matKey, x, y, z, rTop, rBot, ht, seg, opt) {
    var THREE = this.THREE; seg = seg || 12;
    this.put(this.geo("cyl" + rTop + "_" + rBot + "_" + seg, function () { return new THREE.CylinderGeometry(rTop, rBot, 1, seg); }), matKey, x, y, z, 0, 1, ht, 1, opt);
  };

  /* ---------------- 可走的地面 ---------------- */
  /** 浮島：可走半徑 r、地面高度 h；外觀包含草地、石板、岩石底座、瀑布 */
  P.island = function (o) {
    var S = this.S; o = Object.assign({}, o, { x: o.x * S, z: o.z * S, r: o.r * S, h: o.h * S, rim: (o.rim == null ? 1.6 : o.rim) * S, pave: (o.pave || 0) * S, depth: o.depth ? o.depth * S : 0,
      falls: (o.falls || []).map(function (f) { return { a: f.a, w: (f.w || 3) * S, len: f.len ? f.len * S : 0, vert: !!f.vert, real: !!f.real, land: f.land != null ? f.land * S : null }; }) });
    var THREE = this.THREE, r = o.r, h = o.h, R = r + o.rim, sx = o.sx || 1, sz = o.sz || 1, self = this;
    var reg = o.walk === false ? null : this.phys.addCircle(o.x, o.z, r, h, o.tag);
    if (reg && this.realMode && S > 1) { reg.edgeR = R - 0.8; reg.rockR = R * 0.97; reg.lipR = R + 0.8; }   // 島緣沒有柵欄：地圖蓋好後可走範圍延伸到離島緣 0.8 公尺（openEdges）
    if (!o.noBlades && (o.grass === true || (o.walk !== false && o.grass !== false))) (this.grassAreas || (this.grassAreas = [])).push({ x: o.x, z: o.z, R: R - 0.25, sx: o.sx, sz: o.sz, h: h - (o.grassDrop || 0.04), top: h, pave: o.pave || 0 });
    // 草地頂面
    var top = this.geo("disc48", function () { var g = new THREE.CircleGeometry(1, 48); g.rotateX(-Math.PI / 2); return g; });
    if (o.noTop !== true) this.put(top, "grass", o.x, h - (o.grassDrop || 0.04), o.z, 0, R * sx, 1, R * sz, { cast: false });   // noTop：島頂另外畫（例如挖了寫實河道的草地）
    if (o.pave) this.put(top, o.paveMat || "pave", o.x, h + 0.01, o.z, o.paveRot || 0, o.pave, 1, o.pave, { cast: false });
    // 側邊土層＋岩石底座（越往下越窄、邊緣不規則）
    var tall = o.walk === false && !o.grass ? 1 : 1.45;                             // 主要浮島：高聳的懸崖
    var NR = tall > 1 && this.nearRock();                                         // 主要浮島（五村、智慧殿堂、世界樹…）：改用使用者提供的浮島近景模型當岩石底座
    var bSeed = o.seed || ((o.x * 31 + o.z * 17) | 0);
    if (NR) this.nearRim(o.x, o.z, h, R, sx, sz, bSeed, (o.falls || []).filter(function (f) { return f.vert; }), o.rimGap, o.lawnR);                          // 不規則土層＋草唇（與岩石自然銜接）
    else this.put(this.geo("band", function () { return new THREE.CylinderGeometry(1, 0.96, 1, 40, 1, true); }), "earth", o.x, h - 0.6 * S, o.z, 0, R * sx, 1.15 * S, R * sz, { cast: false });
    var depth = (o.depth || R * 1.4) * tall, seed = o.seed || ((o.x * 31 + o.z * 17) | 0);
    var key = "cliff" + seed;
    var under = this.geo(key, function () {
      // 懸崖：近乎垂直的岩壁、兩道岩階、直向的岩脊（每座島的起伏都不同）
      var rr = rng(seed), pts = [], n = 22, ph = rr() * 6.28, ph2 = rr() * 6.28;
      for (var i = 0; i <= n; i++) { var k = i / n; pts.push(new THREE.Vector2(cliffR(k), -k)); }
      var g = new THREE.LatheGeometry(pts, 40), p = g.attributes.position;
      for (var j = 0; j < p.count; j++) {
        var x = p.getX(j), z = p.getZ(j), y = p.getY(j), a = Math.atan2(z, x), k = -y;
        var ridge = 1 + 0.07 * Math.sin(a * 7 + ph) + 0.045 * Math.sin(a * 13 + ph2 + k * 3) + 0.035 * Math.sin(a * 23 + k * 9);
        var s = k < 0.02 ? 1 : ridge * (1 + (rr() - 0.5) * 0.05); p.setX(j, x * s); p.setZ(j, z * s);
      }
      g.computeVertexNormals(); return g;
    });
    if (NR) {   /* 每座島一份：頂點色 r 記錄這座島岩石頂的世界高度，著色器用「距離岩石頂幾公尺」決定苔蘚漸層（低多邊形的大面不會把漸層拉滿整面） */
      var gI = NR.g.clone(), nI = gI.attributes.position.count, cI = new Float32Array(nI * 3), tY = h - 0.35 * S;
      for (var ci = 0; ci < nI; ci++) cI[ci * 3] = tY;
      if (o.rockIn) {   // rockIn：岩石不能凸出島緣（旁邊緊接著池塘、河谷）。岩石會轉角度，要換算成轉完以後的位置再收
        var pI = gI.attributes.position, rA = (seed % 7) * 0.9, cA = Math.cos(rA), sA = Math.sin(rA);
        for (ci = 0; ci < nI; ci++) { var ux = pI.getX(ci) * sx * 1.02, uz = pI.getZ(ci) * sz * 1.02, eI = Math.hypot((ux * cA + uz * sA) / sx, (uz * cA - ux * sA) / sz); if (eI > o.rockIn) { pI.setX(ci, pI.getX(ci) * o.rockIn / eI); pI.setZ(ci, pI.getZ(ci) * o.rockIn / eI); } }
      }
      gI.setAttribute("color", new THREE.BufferAttribute(cI, 3)); NR = { g: NR.g, m: NR.m, gi: gI };
    }
    if (NR) this.put(NR.gi, NR.m, o.x, h - 0.35 * S, o.z, (seed % 7) * 0.9, R * sx * 1.02, depth + 0.8 * S, R * sz * 1.02, { cast: false });
    else this.put(under, o.dark ? "rockDark" : "rock", o.x, h - 1.15 * S, o.z, (seed % 7) * 0.4, R * sx, depth, R * sz, { cast: false });
    this.phys.solids.push({ x: o.x, z: o.z, rx: R * sx, rz: R * sz, top: h, bottom: h - 1.15 * S - depth });
    var hugO = null, surfM = null, surfR = new THREE.Raycaster();
    if (NR && (o.falls || []).length) {   // 瀑布沿著浮島模型的岩壁往下：用同樣的位置、角度、縮放擺一個探測用網格，水平打光線找岩面
      var pm = new THREE.Mesh(NR.g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), rc = new THREE.Raycaster();
      pm.matrixWorld.compose(new THREE.Vector3(o.x, h - 0.35 * S, o.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (seed % 7) * 0.9, 0, "YXZ")), new THREE.Vector3(R * sx * 1.02, depth + 0.8 * S, R * sz * 1.02));
      hugO = function (a) { return { cx: o.x, cz: o.z, f: function (yw) { var far = R * Math.max(sx, sz) * 3; rc.set(new THREE.Vector3(o.x + Math.cos(a) * far, yw, o.z + Math.sin(a) * far), new THREE.Vector3(-Math.cos(a), 0, -Math.sin(a))); rc.far = far; var hh = rc.intersectObject(pm, false)[0]; return hh ? far - hh.distance : null; } }; };
    }
    (o.falls || []).forEach(function (f) { var hv = hugO ? { hug: hugO(f.a), vert: !!f.vert, real: !!f.real, land: f.land } : null; self.waterfall(o.x + Math.cos(f.a) * R * sx * (f.vert ? (R - (f.real && o.noTop ? 0.04 : 0.15) * S) / R : 0.98), f.vert ? (f.real && self.realSheet && o.noTop ? h - 0.45 : h + 0.03) : h - 0.15, o.z + Math.sin(f.a) * R * sz * (f.vert ? (R - (f.real && o.noTop ? 0.04 : 0.15) * S) / R : 0.98), f.a, f.w, f.len || depth * 0.9, hv); });
    if (tall > 1 && !this.low) this.railJobs.push(function () { self.cliffGreen(o.x, o.z, R, sx, sz, h, reg, o.falls || [], !!NR, o.rimGap, NR && self.cliffRocks ? function (a, yw) {   // 岩面距離（world-cliff.js 放岩塊用）：從島外水平打光線
      var pm2 = surfM || (surfM = (function () { var q = new THREE.Mesh(NR.gi, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); q.matrixWorld.compose(new THREE.Vector3(o.x, h - 0.35 * S, o.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (seed % 7) * 0.9, 0, "YXZ")), new THREE.Vector3(R * sx * 1.02, depth + 0.8 * S, R * sz * 1.02)); return q; })()), far = R * Math.max(sx, sz) * 3;
      surfR.set(new THREE.Vector3(o.x + Math.cos(a) * far, yw, o.z + Math.sin(a) * far), new THREE.Vector3(-Math.cos(a), 0, -Math.sin(a))); surfR.far = far; var hh = surfR.intersectObject(pm2, false)[0]; return hh ? far - hh.distance : null; } : null); });
    if (reg && o.rail !== false) this.railJobs.push(function () { self.railCircle(reg, o.x, o.z, r + 0.1, h, o.lamps); });
    return reg;
  };
  /** 真實岩石材質（使用者提供的 ambientCG CC0 材質球）：依世界座標三向投影，不靠模型的 UV，不會拉伸。
   *  Rock030＝灰色裂紋岩（岩體）；Rock063＝苔蘚岩（島頂、土層、朝上的岩面）；Rock064＝苔蘚石塊（低頻混入岩體，打散重複感）。
   *  opt.weights：讀頂點色 r 當苔蘚權重；opt.moss：整體苔蘚量（土層＝1）。手機／低畫質不算法線貼圖。 */
  P.triRock = function (opt) {
    opt = opt || {}; if (!this.realTex) return null;
    var key = "triRock" + (opt.weights ? "W" : "") + (opt.moss || 0) + (opt.home ? "H" : ""); if (this.mats[key]) return this.mats[key];
    var THREE = this.THREE, lowq = this.low || this.phone, self = this;
    var T = function (n) { return self.realTex(n, false, 1, 1); };
    var U = { tA: { value: T("rock030_diff_1k.jpg") }, tB: { value: T("rock063_diff_1k.jpg") }, tC: { value: T("rock064_diff_1k.jpg") },
      nA: { value: T("rock030_nor_1k.jpg") }, nB: { value: T("rock063_nor_1k.jpg") }, uS: { value: 1 / 7 }, uMoss: { value: opt.moss || 0 }, uSc: { value: this.S || 1 } };
    var m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0, emissive: this.lin("#1c2026"), emissiveIntensity: 0.6, side: THREE.DoubleSide, vertexColors: !!opt.weights, flatShading: !!opt.flat });
    m.onBeforeCompile = function (sh) {
      Object.keys(U).forEach(function (k) { sh.uniforms[k] = U[k]; });
      sh.vertexShader = "varying vec3 vWP;\nvarying vec3 vWN;\n" + (opt.home ? "attribute vec3 aHP, aHN;\n" : "") + sh.vertexShader.replace("#include <project_vertex>",
        opt.home ? "#include <project_vertex>\nvWP = aHP; vWN = normalize(aHN);" :                                    // 可以搬的石頭（world-boulders.js）：紋路用原本位置的座標
        "#include <project_vertex>\n#ifdef USE_INSTANCING\nmat3 imR = mat3(instanceMatrix); vWP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * (imR * (objectNormal / vec3(dot(imR[0], imR[0]), dot(imR[1], imR[1]), dot(imR[2], imR[2])))));\n#else\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);\n#endif");
      sh.fragmentShader = [(lowq ? "#define MF_LOWQ" : ""), "uniform sampler2D tA, tB, tC, nA, nB;", "uniform float uS, uMoss, uSc;", "varying vec3 vWP;", "varying vec3 vWN;",
        "vec3 triC(sampler2D t, vec3 p, vec3 w) { return texture2D(t, p.zy).rgb * w.x + texture2D(t, p.xz).rgb * w.y + texture2D(t, p.xy).rgb * w.z; }",
        "float lum3(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }"].join("\n") + "\n" + sh.fragmentShader
        .replace("#include <map_fragment>", [
          "vec3 WN = normalize(vWN), bw = pow(abs(WN), vec3(4.0)); bw /= (bw.x + bw.y + bw.z);",
          "vec3 PP = vWP * uS;",
          "vec3 cA = triC(tA, PP, bw), cB = triC(tB, PP * 0.8 + 0.17, bw), cC = triC(tC, PP * 0.55 + 0.41, bw);",
          "float strat = 0.5 + 0.5 * sin(vWP.y * 0.07 + sin(vWP.x * 0.021) * 3.0 + sin(vWP.z * 0.027) * 3.0);",   // 低頻岩層：混入一些苔蘚石塊
          "vec3 body = mix(cA * 1.25, cC * 1.05, smoothstep(0.7, 0.98, strat) * 0.35);", "body *= 0.55 + 0.9 * lum3(triC(tA, PP * 0.11 + 0.53, bw)) * 1.6;",
          "float wM = uMoss;",
          "#ifdef USE_COLOR", "float dM = vColor.r - vWP.y, eM = uSc * (3.2 + 1.6 * sin(vWP.x * 0.11 / uSc + sin(vWP.z * 0.07 / uSc) * 2.0) + 1.0 * sin(vWP.z * 0.23 / uSc));", "wM = max(wM, 1.0 - smoothstep(eM * 0.3, eM, dM));", "#endif",
          "wM = max(wM, smoothstep(0.45, 0.85, WN.y) * 0.75);",                                                        // 朝上的岩面長苔
          "wM = clamp((wM - 0.5) * 3.0 + 0.5 + (lum3(cB) - lum3(cA)) * 1.6, 0.0, 1.0);",                              // 依貼圖明暗打散交界
          "cB = mix(vec3(lum3(cB)), cB, 0.72) * vec3(0.92, 1.0, 0.9);", "vec3 rc = mix(body, cB, wM);",
          "diffuseColor.rgb *= pow(rc, vec3(2.2)) * 1.25;"].join("\n"))
        .replace("#include <color_fragment>", "")
        .replace("#include <normal_fragment_maps>", [
          "#ifndef MF_LOWQ",
          "vec3 tx = mix(texture2D(nA, PP.zy).xyz, texture2D(nB, PP.zy * 0.8 + 0.17).xyz, wM) * 2.0 - 1.0;",
          "vec3 ty = mix(texture2D(nA, PP.xz).xyz, texture2D(nB, PP.xz * 0.8 + 0.17).xyz, wM) * 2.0 - 1.0;",
          "vec3 tz = mix(texture2D(nA, PP.xy).xyz, texture2D(nB, PP.xy * 0.8 + 0.17).xyz, wM) * 2.0 - 1.0;",
          "tx.xy *= 0.9; ty.xy *= 0.9; tz.xy *= 0.9;",
          "tx = vec3(tx.xy + WN.zy, abs(tx.z) * WN.x); ty = vec3(ty.xy + WN.xz, abs(ty.z) * WN.y); tz = vec3(tz.xy + WN.xy, abs(tz.z) * WN.z);",   // whiteout 混合
          "vec3 nW = normalize(tx.zyx * bw.x + ty.xzy * bw.y + tz.xyz * bw.z) * (gl_FrontFacing ? 1.0 : -1.0);",
          "normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);",
          "#endif"].join("\n"));
    };
    m.customProgramCacheKey = function () { return key + (lowq ? "L" : ""); };
    m.userData.tri = opt; return (this.mats[key] = m);
  };
  /** 主要浮島的島緣（配合浮島近景模型）：
   *  土層＝低多邊形、平面著色，下緣高低起伏、一條條往下伸進岩石凹處（越往下越往內縮，自然沒入岩石）；
   *  草唇＝草皮邊緣往外凸一點再往下垂，蓋住草皮與土層的交界。 */
  P.nearRim = function (x, z, h, R, sx, sz, seed, vf, gap, lawnR) {   // gap：[起, 迄]（角度）這一段和旁邊的土地相連，島緣的土層、草唇收到地面下
    vf = vf || []; var low = function (a) { return NS.inArc(a, gap) ? 0.55 : 0; };
    var notch = function (a) { for (var q = 0; q < vf.length; q++) { var d = Math.abs(((a - vf[q].a + Math.PI * 3) % (Math.PI * 2)) - Math.PI), hw = vf[q].w / 2 / R + 0.03; if (d < hw) return 1; if (d < hw + 0.05) return (hw + 0.05 - d) / 0.05; } return 0; };   // 溪流出口：草唇留缺口
    var THREE = this.THREE, S = this.S, self = this;
    var vk = vf.map(function (f) { return f.a.toFixed(2); }).join(","), angs = function (n) { var A = []; for (var i = 0; i < n; i++) A.push(i / n * Math.PI * 2); vf.forEach(function (f) { var hw = f.w / 2 / R + 0.03; [-hw - 0.05, -hw, 0, hw, hw + 0.05].forEach(function (d) { A.push(((f.a + d) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2)); }); }); A.sort(function (a, b) { return a - b; }); A.push(A[0] + Math.PI * 2); return A; };   // 瀑布口兩側多取幾個角度，缺口才會剛好和河道同寬
    var band = this.geo("nrBand" + seed + vk, function () {
      var r = rng(seed * 3 + 1), AA = angs(56), NS2 = AA.length - 1, rows = 4, pos = [], idx = [], ph = r() * 6.28, ph2 = r() * 6.28;
      for (var i = 0; i <= NS2; i++) {
        var a = AA[i], nt = notch(a);
        var tongue = Math.max(0, Math.sin(a * 9 + ph)) * 0.9 + Math.max(0, Math.sin(a * 17 + ph2)) * 0.55 + r() * 0.35;   // 往下伸的土舌
        var bot = 1.15 + tongue * 1.1;                                              // 下緣深度（×S 公尺）
        for (var k = 0; k <= rows; k++) {
          var t = k / rows, y = -0.02 - t * bot - low(a) - nt * 0.26 * (1 - t), rad = 1 - 0.035 * t - 0.07 * t * t * Math.min(1, tongue + 0.3) + (k > 0 && k < rows ? (r() - 0.5) * 0.012 : 0);
          pos.push(Math.cos(a) * rad, y, Math.sin(a) * rad);
        }
      }
      for (i = 0; i < NS2; i++) for (var k2 = 0; k2 < rows; k2++) { var A = i * (rows + 1) + k2, B = A + rows + 1; idx.push(A, B, A + 1, B, B + 1, A + 1); }
      var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
      g = g.toNonIndexed(); g.computeVertexNormals();                               // 不共用頂點＝平面著色（低多邊形風格，與岩石一致）
      g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      return g;
    });
    var mE = this.triRock({ moss: 1 }) || this.mats.nrEarth || (this.mats.nrEarth = new THREE.MeshStandardMaterial({ color: this.lin("#8a6a45"), roughness: 1, flatShading: true, side: THREE.DoubleSide }));   // 土層＝苔蘚岩
    var bIn = this.cliffLip && S > 1 && this.realTex ? 0.968 * (lawnR || 1) : 1; this.put(band, mE, x, h - (bIn < 1 ? 0.5 : 0), z, 0, R * sx * bIn, S, R * sz * bIn, { cast: false });   // 有一體草唇時，土層縮到裡面當襯底
    if (this.cliffLip && S > 1 && this.realTex) { this.cliffLip({ x: x, z: z, h: h, R: R, sx: sx, sz: sz, edge: lawnR || 1, vf: vf, low: low }); return; }   // 草皮捲下去的一體草唇（world-cliff.js）
    var lip = this.geo("nrLip" + seed + (gap ? "g" : "") + "_" + vf.map(function (f) { return f.a.toFixed(2); }).join(","), function () {
      var r = rng(seed * 7 + 5), AA = angs(72), NS2 = AA.length - 1, pos = [], idx = [], prof = [[0.975, -0.03], [1.018, -0.12], [1.022, -0.34], [1.012, -0.62]];
      for (var i = 0; i <= NS2; i++) {
        var a = AA[i], drop = 0.75 + r() * 0.9, nt = notch(a);       // 草往下垂的長度不一；溪流出口處收進去
        for (var k = 0; k < prof.length; k++) { var P0 = prof[k], yy = k === prof.length - 1 ? -0.3 - drop * 0.55 : P0[1], rr0 = P0[0] - (P0[0] - 0.96) * nt; yy = yy * (1 - nt) - (0.3 + 0.05 * k) * nt - low(a); pos.push(Math.cos(a) * rr0, yy, Math.sin(a) * rr0); }
      }
      var nr = prof.length;
      for (i = 0; i < NS2; i++) for (var k2 = 0; k2 < nr - 1; k2++) { var A = i * nr + k2, B = A + nr; idx.push(A, B, A + 1, B, B + 1, A + 1); }
      var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
      var uv = []; for (i = 0; i < pos.length / 3; i++) uv.push(pos[i * 3] * 6, pos[i * 3 + 2] * 6);
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g = g.toNonIndexed(); g.computeVertexNormals(); return g;
    });
    var mL = this.mats.nrLip || (this.mats.nrLip = (function () { var t = self.triRock({ moss: 1 }), m; if (t) { m = t.clone(); m.onBeforeCompile = t.onBeforeCompile; m.customProgramCacheKey = t.customProgramCacheKey; m.color = self.lin("#a8d070"); return m; }   // 草唇＝偏綠的苔蘚岩質感，與土層連成一片
      m = self.mat("grass").clone(); m.side = THREE.DoubleSide; m.color = self.lin("#c8dca0"); return m; })());
    this.put(lip, mL, x, h, z, 0, R * sx, S, R * sz, { cast: false });
  };
  /** 浮島近景模型（models/near_island.glb，使用者提供）：整理成「原點＝島頂中央、島緣平均半徑 1、高度 1（往下）」的幾何，給 island() 縮放使用 */
  P.nearRock = function () {
    if (this._nearRock !== undefined) return this._nearRock;
    var src = this.art && this.art.nearIsland, THREE = this.THREE, g = null, m = null; this._nearRock = null;
    if (!src) return null;
    src.updateMatrixWorld(true);
    src.traverse(function (q) { if (q.isMesh && !g) { g = q.geometry.clone(); g.applyMatrix4(q.matrixWorld); m = q.material; } });
    if (!g) return null;
    g.computeBoundingBox(); var b = g.boundingBox, cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2, top = b.max.y, ht = b.max.y - b.min.y;
    var p = g.attributes.position, sum = 0, n = 0;
    for (var i = 0; i < p.count; i++) if (p.getY(i) > top - ht * 0.12) { sum += Math.hypot(p.getX(i) - cx, p.getZ(i) - cz); n++; }   // 島緣平均半徑
    var rim = n ? sum / n : Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2;
    g.translate(-cx, -top, -cz); g.scale(1 / rim, 1 / ht, 1 / rim);
    /* 島緣對齊草皮：模型上緣高低、寬窄不一，會在土層下露出中空。依角度量出上緣的最外半徑與最高點，
       把上段撐到半徑 0.95（略縮在土層內，讓土層包住岩石頂）、往上提到 0（越往下影響越小，30% 深度以下保持原樣） */
    var NB = 48, rMax = [], yTop = [], P2 = g.attributes.position;
    for (var bI = 0; bI < NB; bI++) { rMax.push(0); yTop.push(-1); }
    for (i = 0; i < P2.count; i++) { var vx = P2.getX(i), vy = P2.getY(i), vz = P2.getZ(i), rr2 = Math.hypot(vx, vz), bi = ((Math.round((Math.atan2(vz, vx) + Math.PI) / (2 * Math.PI) * NB) % NB) + NB) % NB;
      if (vy > -0.15) rMax[bi] = Math.max(rMax[bi], rr2);
      if (rr2 > 0.6) yTop[bi] = Math.max(yTop[bi], vy); }
    for (var pass = 0; pass < 2; pass++) for (bI = 0; bI < NB; bI++) { if (!rMax[bI]) rMax[bI] = rMax[(bI + 1) % NB] || rMax[(bI + NB - 1) % NB] || 1; if (yTop[bI] < -0.9) yTop[bI] = Math.max(yTop[(bI + 1) % NB], yTop[(bI + NB - 1) % NB]); }
    var sm = function (A) { return A.map(function (v, j) { return (A[(j + NB - 1) % NB] + 2 * v + A[(j + 1) % NB]) / 4; }); };
    rMax = sm(sm(rMax)); yTop = sm(sm(yTop));
    var lerpB = function (A, ang) { var f = (ang + Math.PI) / (2 * Math.PI) * NB, j0 = Math.floor(f), t2 = f - j0; return A[((j0 % NB) + NB) % NB] * (1 - t2) + A[((j0 + 1) % NB + NB) % NB] * t2; };
    for (i = 0; i < P2.count; i++) { var x2 = P2.getX(i), y2 = P2.getY(i), z2 = P2.getZ(i), an = Math.atan2(z2, x2), dpt = -y2;
      var wgt = dpt <= 0 ? 1 : dpt >= 0.3 ? 0 : 1 - dpt / 0.3; wgt = wgt * wgt * (3 - 2 * wgt);
      var rs = 1 + (0.95 / Math.max(0.3, lerpB(rMax, an)) - 1) * wgt, ys = -lerpB(yTop, an) * wgt;
      P2.setX(i, x2 * rs); P2.setZ(i, z2 * rs); P2.setY(i, Math.min(0, y2 + ys)); }
    g.computeVertexNormals(); g.computeBoundingSphere();
    if (m) { m = m.clone(); m.side = THREE.DoubleSide; m.roughness = 0.85; m.metalness = 0; }
    m = this.triRock({ weights: true }) || m || this.mat("rock");
    this._nearRock = { g: g, m: m };
    return this._nearRock;
  };
  /** 方形平台（可以是坡道：h0 → h1 沿區域 +Z 方向） */
  P.terrace = function (o) {
    var S = this.S; o = Object.assign({}, o, { x: o.x * S, z: o.z * S, w: o.w * S, d: o.d * S, h: o.h * S, thick: (o.thick || 2.6) * S });
    var self = this, reg = this.phys.addRect(o.x, o.z, o.w, o.d, o.rot || 0, o.h, o.h, o.tag);
    var real = o.real && this.realMats, RM = real ? this.realMats() : null;      // 寫實版：白大理石擋土牆＋金邊、大理石板地面、鏤空護欄（world-real.js）
    this.box(real ? RM.wall : "stoneDark", o.x, o.h - (o.thick || 2.6) / 2 - 0.05, o.z, o.w + 0.3, o.thick || 2.6, o.d + 0.3, o.rot || 0, { cast: false });
    var THREE = this.THREE, pl = this.geo("plane", function () { var g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; });
    var mat = real ? (this.mats["realTerr" + o.w + "x" + o.d] || (this.mats["realTerr" + o.w + "x" + o.d] = (function () { var m = RM.slab.clone(); m.map = m.map.clone(); m.map.needsUpdate = true; m.map.repeat.set(o.w / 3, o.d / 3); return m; })()))
      : this.mats["road" + o.w + "x" + o.d] || (this.mats["road" + o.w + "x" + o.d] = (function () { var m = self.mat("road").clone(); m.map = self.tex.road().clone(); m.map.needsUpdate = true; m.map.repeat.set(o.w / 4, o.d / 4); return m; })());
    if (real && this.fxFloor && !o.rot) {   // 平台地面與擋土牆貼面（world-ground-fx.js）
      this.fxFloor(o.x, o.z, o.w, o.d, o.h + 0.005, o.axis);
      var ha = o.w / 2 + 0.165, hb = o.d / 2 + 0.165, yT = o.h - 0.05, yB = o.h - 0.05 - (o.thick || 2.6), C4 = [[-ha, hb], [ha, hb], [ha, -hb], [-ha, -hb], [-ha, hb]].map(function (q) { return [o.x + q[0], o.z + q[1], yT]; });
      for (var e4 = 0; e4 < 4; e4++) this.fxWall([C4[e4], C4[e4 + 1]], function () { return yB; }, true);
    } else this.put(pl, mat, o.x, o.h + 0.005, o.z, o.rot || 0, o.w, 1, o.d, { cast: false });
    if (real) [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(function (e) { self.box(RM.gold, o.x + e[0] * (o.w / 2 + 0.16), o.h - 0.12, o.z + e[1] * (o.d / 2 + 0.16), e[0] ? 0.04 : o.w + 0.34, 0.06, e[1] ? 0.04 : o.d + 0.34, 0, { cast: false }); });
    if (o.rail !== false) this.railJobs.push(function () {
      if (!real) { self.railRect(reg, o.h, o.railSkip); return; }
      var hw = reg.hw + 0.05, hd = reg.hd + 0.05, c0 = reg.c, s0 = reg.s, P4 = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd], [-hw, -hd]].map(function (q) { return [reg.x + q[0] * c0 + q[1] * s0, reg.z - q[0] * s0 + q[1] * c0]; });
      ["n", "e", "s", "w"].forEach(function (e, i) { if (!o.railSkip || o.railSkip.indexOf(e) < 0) self.realRail([P4[i], P4[i + 1]], reg, o.h, 16); });
    });
    return reg;
  };
  P.ramp = function (o) {   // 階梯：外觀是一階一階（每階約 28 公分，真人尺寸），物理是平滑坡道（腳不會卡住）
    var S = this.S; o = Object.assign({}, o, { x: o.x * S, z: o.z * S, w: o.w * S, d: o.d * S, h0: o.h0 * S, h1: o.h1 * S });
    var reg = this.phys.addRect(o.x, o.z, o.w, o.d, o.rot || 0, o.h0, o.h1, o.tag, o.ext == null ? 0.7 : o.ext), n = Math.max(2, Math.round(Math.abs(o.h1 - o.h0) / 0.28));
    var c = Math.cos(o.rot || 0), s = Math.sin(o.rot || 0), self = this;
    for (var k = 0; k < n; k++) {   // 每一階一個方塊，頂面高度＝坡道在該階中間的高度（腳和台階最多差半階）
      var lz = -o.d / 2 + (k + 0.5) * o.d / n, top = o.h0 + (o.h1 - o.h0) * (k + 0.5) / n, base = Math.min(o.h0, o.h1) - 0.6 * S;
      if (o.real && this.realMats) {   // 寫實版：白大理石台階＋每階前緣一道金線
        var RM2 = this.realMats();
        this.box(this.fxStepMat ? this.fxStepMat() : k % 2 ? RM2.stepA : RM2.stepB, o.x + lz * s, (top + base) / 2, o.z + lz * c, o.w, top - base, o.d / n + 0.01, o.rot || 0, { cast: false });
        var lzE = lz + (o.h1 < o.h0 ? 1 : -1) * o.d / n / 2;
        this.box(RM2.gold, o.x + lzE * s, top + 0.005, o.z + lzE * c, o.w, 0.012, 0.05, o.rot || 0, { cast: false });
      } else this.box(k % 2 ? "stone" : "stoneDark", o.x + lz * s, (top + base) / 2, o.z + lz * c, o.w, top - base, o.d / n + 0.01, o.rot || 0, { cast: false });
    }
    if (o.real && this.fxWall) [-1, 1].forEach(function (sd) {   // 階梯側面貼石材
      var off = sd * (o.w / 2 + 0.03), yb = Math.min(o.h0, o.h1) - 0.6 * S, P2 = [-1, 1].map(function (t) { var lz = t * o.d / 2; return [o.x + off * c + lz * s, o.z - off * s + lz * c, (t < 0 ? o.h0 : o.h1) - 0.16]; }); if (sd > 0) P2.reverse(); self.fxWall(P2, function () { return yb; });
    });
    if (o.walls || (o.walls !== false && S > 1)) [-1, 1].forEach(function (sd) {   // 階梯兩側的隱形擋牆：不會從側面穿過台階
      var off = o.w / 2 + 0.2; self.phys.addBoxObstacle(o.x + sd * off * c, o.z - sd * off * s, 0.3, o.d, o.rot || 0, Math.min(o.h0, o.h1) - 1, Math.max(o.h0, o.h1));
    });
    if (o.rail !== false) this.railJobs.push(function () {
      [-1, 1].forEach(function (sd) {
        var pts = [], hw = o.w / 2 + 0.05; for (var i = 0; i <= 6; i++) { var lz = -o.d / 2 + i * o.d / 6; pts.push([o.x + (sd * hw) * c + lz * s, o.z - (sd * hw) * s + lz * c, o.h0 + (o.h1 - o.h0) * i / 6]); }
        if (o.real && self.realRail) self.realRail(pts, reg, 0, 0, true); else self.railLine(pts, reg, true);
      });
    });
    return reg;
  };
  /** 橋／步道：控制點 [x,z,h]，自動平滑；寬度 w；clip：[x, z, r, h]（公尺）橋尾照村莊圓形鋪面切齊；glow：石縫光帶顏色（NS.GLOW） */
  P.bridge = function (o) {
    var S = this.S, K = S > 1 ? S * 0.5 : 1;                                     // K：橋身結構（厚度、拱）的放大倍數
    o = Object.assign({}, o, { w: o.w * S, lampEvery: (o.lampEvery || 7) * (S > 1 ? 3 : 1) });
    var THREE = this.THREE, self = this, cp = o.pts.map(function (p) { return new THREE.Vector3(p[0] * S, p[2] * S, p[1] * S); });
    var curve = cp.length > 2 ? new THREE.CatmullRomCurve3(cp, false, "centripetal") : new THREE.LineCurve3(cp[0], cp[1]);
    var L = curve.getLength(), FX = o.real && this.realMats && this.fxDeckMat, SEG = S > 1 ? (FX ? 2.5 : 6) : 1.6, n = Math.max(2, Math.ceil(L / SEG)), PZ = FX && this._fxPlaza, V = function (v) { return [v.x, v.z, PZ && Math.hypot(v.x - PZ[0], v.z - PZ[1]) < PZ[2] + 9 ? Math.max(v.y, Math.min(cp[0].y, 0)) : FX && o.clip && Math.hypot(v.x - o.clip[0], v.z - o.clip[1]) < o.clip[2] + 9 ? Math.max(v.y, o.clip[3]) : v.y]; }, pts = curve.getSpacedPoints(n).map(V);   // 平滑曲線在上坡前會略微下沉，廣場邊緣以橋頭高度為下限，橋面才不會低過草皮
    var reg = this.phys.addPath(pts, o.w, o.tag), wd = o.w;
    var deck = this.mats["bridgeDeck" + wd] || (this.mats["bridgeDeck" + wd] = (function () { var m = self.mat("road").clone(); m.map = self.tex.road().clone(); m.map.needsUpdate = true; if (S > 1) m.map.repeat.set(wd / 6, SEG / 6); else m.map.repeat.set(1, 1.6 / wd); return m; })());
    if (o.real && this.realMats) deck = this.mats["realDeck" + wd] || (this.mats["realDeck" + wd] = (function () { var m = self.realMats().slab.clone(); m.map = m.map.clone(); m.map.needsUpdate = true; m.map.repeat.set(wd / 3, SEG / 3); return m; })());   // 寫實版：大理石板（world-real.js）
    for (var i = 0; i < pts.length - 1; i++) {
      var a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], seg = Math.sqrt(dx * dx + dz * dz), dh = b[2] - a[2];
      // YXZ 尤拉角：區域 +Z 對準行進方向，再繞 X 抬起坡度
      var yaw = Math.atan2(dx, dz), slope = -Math.atan2(dh, seg), mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, my = (a[2] + b[2]) / 2;
      var bx = this.geo("box", function () { return new THREE.BoxGeometry(1, 1, 1); });
      if (!FX) this.put(this.geo("plane", function () { var g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; }), deck, mx, my + 0.005, mz, yaw, wd, 1, seg + 0.06, { cast: false }, slope);
      if (FX && this._fxPlaza && Math.hypot(mx - this._fxPlaza[0], mz - this._fxPlaza[1]) < this._fxPlaza[2] - 0.8) continue;   // 廣場範圍內不放橋身
      if (FX && o.clip && Math.hypot(mx - o.clip[0], mz - o.clip[1]) < o.clip[2] + 2.2) continue;
      this.put(bx, "stoneDark", mx, my - 0.3 * K - (FX ? 0.03 : 0), mz, yaw, wd + 0.25, 0.6 * K, seg + 0.08, { cast: false }, slope);
      this.put(bx, "stone", mx, my - 0.95 * K, mz, yaw, wd * 0.55, 0.8 * K, seg + 0.08, { cast: false }, slope);
    }
    if (FX) {   // 橋面、步道：沿曲線連續鋪設（world-ground-fx.js），轉彎不斷開；和主廣場相接處照圓弧切齊
      var fine = curve.getSpacedPoints(Math.max(n, Math.ceil(L / 1.25))).map(V), near = PZ && fine.some(function (p) { return Math.hypot(p[0] - PZ[0], p[1] - PZ[1]) < PZ[2] + 1; });
      this.batch.add(this.fxRibbon(fine, wd), this.fxDeckMat([near ? PZ : null, o.clip].filter(Boolean), o.glow), new THREE.Matrix4(), { cast: false });
    }
    // 橋下的拱（每隔幾段一個）
    var aStep = Math.max(2, Math.round(6.4 * K / SEG));
    if (o.arches !== false) for (var k = 2; k < pts.length - 2; k += aStep) {
      var p = pts[k], q = pts[k + 1], yaw2 = Math.atan2(-(q[1] - p[1]), q[0] - p[0]);
      this.put(this.geo("arch", function () { return new THREE.TorusGeometry(1.6, 0.22, 6, 14, Math.PI); }), "stone", p[0], p[2] - 1.3 * K, p[1], yaw2, K, K, K, { cast: false }, 0, Math.PI);
    }
    if (o.rail !== false) this.railJobs.push(function () {
      [-1, 1].forEach(function (sd) {
        var side = pts.map(function (p, i) {
          var a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.sqrt(dx * dx + dz * dz) || 1;
          return [p[0] - dz / l * (wd / 2 + 0.05) * sd, p[1] + dx / l * (wd / 2 + 0.05) * sd, p[2]];
        });
        var keepRail = function (x, z, y) { var R2 = self.phys.regions; for (var q = 0; q < R2.length; q++) { var g = R2[q]; if (g === reg) continue; var hh = g.edgeR ? (Math.hypot(x - g.x, z - g.z) < g.edgeR ? g.h : null) : self.phys.heightIn(g, x, z, 0); if (hh != null && Math.abs(hh - y) < 0.8) return false; } return true; };   // 橋面高過底下的地面（跨過島緣、河道）時護欄照樣接上
        if (o.real && self.realRail) self.realRail(side, reg, side[0][2], 16, keepRail);   /* 每個點帶自己的高度：護欄順著拱橋起伏（原本整條用橋頭高度，拱橋時護欄懸空） */ else self.railLine(side, reg, false, o.lampEvery || 7);
      });
    });
    return reg;
  };

  /** 崖頂邊緣一圈灌木與小樹、崖壁垂下的藤蔓（避開橋頭、瀑布） */
  P.cliffGreen = function (x, z, R, sx, sz, h, owner, falls, nr, gap, surf) {
    var rimC = null, THREE = this.THREE, r = rng((x * 13 + z * 7) | 0), ph = this.phys, per = Math.PI * 2 * R * ((sx || 1) + (sz || 1)) / 2;
    var nearFall = function (a) { return NS.inArc(a, gap) || falls.some(function (f) { var d = Math.abs(((a - f.a + Math.PI * 3) % (Math.PI * 2)) - Math.PI); return d < 0.22; }); };
    var vine = this.geo("vine", function () { var g = new THREE.PlaneGeometry(1, 1, 1, 4); g.translate(0, -0.5, 0); var p = g.attributes.position; for (var i = 0; i < p.count; i++) p.setZ(i, Math.pow(-p.getY(i), 1.5) * 0.25); return g; });
    var G = this.S > 1 ? 4 : 1;                                                   // 大地圖：島緣灌木放大、間距加大（控制面數）
    var nB = Math.round(per / ((this.q === "high" || this.q === "ultra" ? 1.5 : 2.2) * G * 1.4)), nV = Math.round(per / (2.4 * G));
    for (var i = 0; i < nB; i++) {
      var a = i / nB * Math.PI * 2 + r() * 0.08, rad = R * (0.9 + r() * 0.08), bx = x + Math.cos(a) * rad * (sx || 1), bz = z + Math.sin(a) * rad * (sz || 1);
      if (ph.covered(bx, bz, owner, 1.2 * G) || nearFall(a)) continue;
      if (owner && owner.realRim && this.realBush) { (rimC || (rimC = [])).push([bx, bz, (0.35 + r() * 0.25) * G]); continue; }   // 寫實區：改用寫實灌叢
      if (r() < 0.32) this.tree(bx, h, bz, (0.55 + r() * 0.45) * G, r() < 0.2 ? "pink" : "round", false, true);
      else this.bush(bx, h - 0.05, bz, (0.7 + r() * 0.6) * G, r() < 0.5 ? "leaf" : "leafDark");
    }
    if (rimC) { this.realBush(rimC, h - 0.1, Math.round(rimC.length * 110 * this.realQ()), r, 2.1); var self2 = this; [[0xff6fae, 5, 0.05], [0xffffff, 14, 0.055]].forEach(function (F) { self2.realFlowers(rimC, h - 0.1, Math.round(rimC.length * 12 * self2.realQ()), F[0], F[1], F[2], r, true); }); }
    if (surf && this.S > 1) { this.cliffRocks({ x: x, z: z, R: R, sx: sx || 1, sz: sz || 1, h: h, owner: owner, falls: falls, gap: gap, surf: surf, edge: owner ? 1 : 0.985 }); return; }   // 主要浮島：岩塊（world-cliff.js），取代平面葉片與直條樹根
    if (!this.art.leaves) return;
    for (var v = 0; v < nV; v++) {
      var av = r() * Math.PI * 2; if (nearFall(av)) continue;
      var vx = x + Math.cos(av) * R * (sx || 1) * 1.01, vz = z + Math.sin(av) * R * (sz || 1) * 1.01; if (ph.covered(vx, vz, owner, 1.2)) continue;
      var L = (2 + r() * 5) * (this.S > 1 ? this.S * 0.6 : 1);
      this.put(vine, r() < 0.5 ? "vineCard" : "leafCardDark", vx, h - 0.1, vz, Math.PI / 2 - av, (1.2 + r() * 1.2) * G, L, G, { cast: false });
    }
    if (!nr) return;
    /* 主要浮島的接縫裝飾：沿土層下緣加密藤蔓、垂掛的根鬚、苔蘚片、嵌在交界的小碎石 */
    var S2 = this.S, root = this.geo("rootCard", function () { var g = new THREE.PlaneGeometry(1, 1, 1, 3); g.translate(0, -0.5, 0); var p = g.attributes.position; for (var i = 0; i < p.count; i++) { var yy = -p.getY(i); p.setX(i, p.getX(i) * (1 - yy * 0.8)); p.setZ(i, yy * yy * 0.3); } return g; });
    var mR = this.mats.nrRoot || (this.mats.nrRoot = new THREE.MeshStandardMaterial({ color: this.lin("#5a3e26"), roughness: 1, side: THREE.DoubleSide }));
    var peb = this.geo("pebble", function () { return new THREE.IcosahedronGeometry(1, 0); });
    var nSeam = Math.round(per / (1.6 * G));
    for (var q = 0; q < nSeam; q++) {
      var aq = r() * Math.PI * 2; if (nearFall(aq)) continue;
      var cq = Math.cos(aq), sq = Math.sin(aq), dy = (1.1 + r() * 1.4) * S2, rq = R * (0.995 - 0.04 * (dy / S2 - 1.1) / 1.4);
      var qx = x + cq * rq * (sx || 1), qz = z + sq * rq * (sz || 1), kind = r();
      if (kind < 0.3) this.put(vine, r() < 0.5 ? "vineCard" : "leafCardDark", qx, h - dy * 0.6, qz, Math.PI / 2 - aq, (0.8 + r()) * G, (1.5 + r() * 3.5) * S2 * (S2 > 1 ? 0.6 : 1), G, { cast: false });
      else if (kind < 0.6) this.put(root, mR, qx, h - dy * 0.5, qz, Math.PI / 2 - aq, (0.12 + r() * 0.15) * G, (1 + r() * 2.5) * S2 * (S2 > 1 ? 0.6 : 1), G, { cast: false });
      else if (kind < 0.8) this.put(vine, "leafCardDark", qx + cq * 0.05, h - dy, qz + sq * 0.05, Math.PI / 2 - aq, (1.2 + r() * 1.4) * G, (0.5 + r() * 0.6) * G, G * 0.4, { cast: false });   // 苔蘚片
      else { var ps = (0.25 + r() * 0.45) * G; this.put(peb, this.triRock({}) || "rockDark", qx + cq * ps * 0.3, h - dy * (0.7 + r() * 0.4), qz + sq * ps * 0.3, r() * 6, ps, ps * 0.7, ps, { cast: false }, r() * 3, r() * 3); }
    }
  };
  /* ---------------- 欄杆（遇到其他通道或建築自動留缺口） ---------------- */
  P.railLine = function (pts, owner, force, lampEvery) {
    var THREE = this.THREE, phys = this.phys, self = this, posts = [], acc = 0, nextLamp = lampEvery ? lampEvery * 0.5 : 1e9, spacing = this.S > 1 ? 1.9 : 1.15;
    var resampled = [pts[0]];
    for (var i = 0; i < pts.length - 1; i++) {
      var a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.sqrt(dx * dx + dz * dz), m = Math.max(1, Math.round(L / spacing));
      for (var k = 1; k <= m; k++) resampled.push([a[0] + dx * k / m, a[1] + dz * k / m, a[2] + (b[2] - a[2]) * k / m]);
    }
    resampled.forEach(function (p, i) { var ok = force || !phys.covered(p[0], p[1], owner, 0.35); posts.push(ok ? p : null); });
    var post = this.geo("baluster", function () { return new THREE.CylinderGeometry(0.07, 0.1, 0.78, 6, 1, true); });   // 不封頂（上下都被扶手、底座蓋住）
    var rail = this.geo("railbar", function () { return new THREE.BoxGeometry(1, 0.12, 0.2); });
    for (var j = 0; j < posts.length; j++) {
      var p0 = posts[j]; if (!p0) continue;
      this.put(post, "stone", p0[0], p0[2] + 0.39, p0[1], 0, 1, 1, 1, { cast: false });
      if (j > 0) { var dd = Math.hypot(p0[0] - resampled[j - 1][0], p0[1] - resampled[j - 1][1]); acc += dd; }
      var p1 = posts[j + 1];
      if (p1) {
        var ddx = p1[0] - p0[0], ddz = p1[1] - p0[1], len = Math.sqrt(ddx * ddx + ddz * ddz), yaw = Math.atan2(-ddz, ddx), sl = Math.atan2(p1[2] - p0[2], len);
        this.put(rail, "stone", (p0[0] + p1[0]) / 2, (p0[2] + p1[2]) / 2 + 0.84, (p0[1] + p1[1]) / 2, yaw, len + 0.08, 1, 1, { cast: false }, 0, sl);
        this.put(rail, "gold", (p0[0] + p1[0]) / 2, (p0[2] + p1[2]) / 2 + 0.92, (p0[1] + p1[1]) / 2, yaw, len + 0.08, 0.3, 0.5, { cast: false }, 0, sl);
        this.put(rail, "stoneDark", (p0[0] + p1[0]) / 2, (p0[2] + p1[2]) / 2 + 0.05, (p0[1] + p1[1]) / 2, yaw, len + 0.08, 1, 1.2, { cast: false }, 0, sl);
      }
      if (acc >= nextLamp) { nextLamp += lampEvery; self.lamp(p0[0], p0[2], p0[1]); }
    }
  };
  P.railCircle = function (owner, x, z, R, h, lamps) {
    var n = Math.max(12, Math.round(Math.PI * 2 * R / (this.S > 1 ? 1.9 : 1.15))), pts = [];
    for (var i = 0; i <= n; i++) { var a = i / n * Math.PI * 2; pts.push([x + Math.cos(a) * R, z + Math.sin(a) * R, h]); }
    this.railLine(pts, owner, false, lamps ? Math.PI * 2 * R / lamps : 0);
  };
  /** skip：不畫欄杆的邊（"n"＝-Z、"e"＝+X、"s"＝+Z、"w"＝-X；例如靠著上一層擋土牆的那一邊） */
  P.railRect = function (reg, h, skip) {
    var c = reg.c, s = reg.s, hw = reg.hw + 0.05, hd = reg.hd + 0.05, pts = [], self = this;
    [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd], [-hw, -hd]].forEach(function (q) { pts.push([reg.x + q[0] * c + q[1] * s, reg.z - q[0] * s + q[1] * c, h]); });
    if (!skip || !skip.length) { this.railLine(pts, reg, false, this.S > 1 ? 24 : 9); return; }
    ["n", "e", "s", "w"].forEach(function (e, i) { if (skip.indexOf(e) < 0) self.railLine([pts[i], pts[i + 1]], reg, false, self.S > 1 ? 24 : 9); });
  };

  /* ---------------- 景物 ---------------- */
  P.lamp = function (x, y, z) {   // 水晶燈柱（發光不放真的燈，省效能）
    var THREE = this.THREE;
    this.cyl("stone", x, y + 0.9, z, 0.09, 0.13, 1.8, 6, { cast: false });
    this.cyl("gold", x, y + 1.85, z, 0.2, 0.12, 0.14, 6, { cast: false });
    this.put(this.geo("crystal", function () { return new THREE.OctahedronGeometry(0.2, 0); }), "glowCyan", x, y + 2.15, z, 0, 1, 1.6, 1, { cast: false });
    if (!this.low) (this.lampPts || (this.lampPts = [])).push([x, y + 2.15, z]);
  };
  /** 蓬鬆的樹冠塊：表面有起伏的圓球（畫質高時更圓滑） */
  P.puff = function (variant, detail) {
    var THREE = this.THREE, det = detail != null ? detail : this.q === "high" || this.q === "ultra" ? 2 : 1;
    return this.geo("puff" + det + "_" + variant, function () {
      var g = new THREE.IcosahedronGeometry(1, det), p = g.attributes.position, r = rng(900 + variant), v = new THREE.Vector3(), nor = new Float32Array(p.count * 3);
      var bumps = []; for (var i = 0; i < 7; i++) bumps.push(new THREE.Vector3(r() - 0.5, r() - 0.3, r() - 0.5).normalize());
      for (var j = 0; j < p.count; j++) {
        v.fromBufferAttribute(p, j); var n = v.clone().normalize(), k = 1;
        bumps.forEach(function (b) { k += Math.max(0, n.dot(b) - 0.55) * 0.55; });
        if (n.y < -0.3) k *= 0.85 + (n.y + 1) * 0.2;                       // 底部稍微平一點，像插畫裡的樹冠
        v.copy(n).multiplyScalar(k); p.setXYZ(j, v.x, v.y, v.z); nor[j * 3] = n.x; nor[j * 3 + 1] = n.y; nor[j * 3 + 2] = n.z;
      }
      g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));   // 用球面方向當法線：圓滑柔和，沒有稜角
      return g;
    });
  };
  /** 葉片卡群：在橢球殼上隨機擺放的葉片小方塊，法線朝外（葉叢受光柔和、不會一片亮一片暗） */
  P.cardCluster = function (variant, n, card, rx, ry, rz) {
    var THREE = this.THREE, key = "cards" + variant + "_" + n + "_" + card + "_" + rx + ry + rz;
    return this.geo(key, function () {
      var r = rng(300 + variant), pos = [], nor = [], uv = [], idx = [], q = new THREE.Quaternion(), e = new THREE.Euler(), u = new THREE.Vector3(), v = new THREE.Vector3(), dir = new THREE.Vector3();
      for (var i = 0; i < n; i++) {
        dir.set(r() * 2 - 1, r() * 1.6 - 0.6, r() * 2 - 1).normalize(); var k = 0.55 + r() * 0.45;
        var cx = dir.x * rx * k, cy = dir.y * ry * k, cz = dir.z * rz * k, sz = card * (0.75 + r() * 0.5);
        e.set(r() * 6.28, r() * 6.28, r() * 6.28); q.setFromEuler(e); u.set(1, 0, 0).applyQuaternion(q).multiplyScalar(sz / 2); v.set(0, 1, 0).applyQuaternion(q).multiplyScalar(sz / 2);
        var nn = new THREE.Vector3(cx, cy * 0.7 + 0.25 * ry, cz).normalize(), b = pos.length / 3, fl = r() < 0.5;
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c) { pos.push(cx + u.x * c[0] + v.x * c[1], cy + u.y * c[0] + v.y * c[1], cz + u.z * c[0] + v.z * c[1]); nor.push(nn.x, nn.y, nn.z); uv.push(fl ? (1 - c[0]) / 2 : (c[0] + 1) / 2, (c[1] + 1) / 2); });
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
      var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
    });
  };
  P.tree = function (x, y, z, s, kind, solid, lite) {
    var THREE = this.THREE, r = this.rand, cards = !!this.art.leaves && !this.low, nC = this.q === "high" || this.q === "ultra" ? 34 : 24;
    if (lite && cards && kind !== "cypress") {                                       // 輕量樹（島緣、遠處）：樹幹＋一團葉＋葉片
      this.put(this.geo("trunkTaper", function () { return new THREE.CylinderGeometry(0.1, 0.2, 1, 8); }), "trunk", x, y + 0.95 * s, z, r() * 6, s, 1.9 * s, s);
      var lk = kind === "pink" ? ["pink", "petalCard"] : [r() < 0.5 ? "leaf" : "leafDark", r() < 0.5 ? "leafCard" : "leafCard2"];
      this.put(this.puff((r() * 4) | 0, 1), lk[0], x, y + 2.4 * s, z, r() * 6, 1.05 * s, 0.82 * s, 1.05 * s);
      this.put(this.cardCluster((r() * 4) | 0, 18, 0.7, 1.3, 1.0, 1.3), lk[1], x, y + 2.45 * s, z, r() * 6, s, s, s, { cast: false });
      if (kind === "pink") (this.pinkTrees || (this.pinkTrees = [])).push([x, y + 2.3 * s, z, s]);
      return;
    }
    s = s || 1; kind = kind || "round";
    if (kind === "cypress") {
      this.cyl("trunk", x, y + 0.4 * s, z, 0.12 * s, 0.16 * s, 0.8 * s, 6);
      var cone = this.geo("cypress", function () { var g = new THREE.SphereGeometry(1, 12, 10); var p = g.attributes.position; for (var i = 0; i < p.count; i++) { var yy = p.getY(i), k = Math.pow((1 - yy) / 2, 0.75) * 1.15; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals(); return g; });
      this.put(cone, "leafDark", x, y + 2.3 * s, z, r() * 3, 0.56 * s, 1.85 * s, 0.56 * s);
      if (cards) this.put(this.cardCluster((r() * 4) | 0, 16, 0.55, 0.75, 1.9, 0.75), "leafCardDark", x, y + 2.3 * s, z, r() * 6, s, s, s, { cast: true });
    } else {
      // 樹幹（略微傾斜）＋三根分枝
      var lean = (r() - 0.5) * 0.12, la = r() * 6.28;
      this.put(this.geo("trunkTaper", function () { return new THREE.CylinderGeometry(0.1, 0.2, 1, 8); }), "trunk", x, y + 0.95 * s, z, la, s, 1.9 * s, s, null, lean);
      for (var bi = 0; bi < 3; bi++) {
        var ba = la + bi * 2.1 + r() * 0.5, tilt = 0.7 + r() * 0.35;
        this.put(this.geo("branch", function () { var g = new THREE.CylinderGeometry(0.045, 0.085, 1, 6); g.translate(0, 0.5, 0); return g; }), "trunk", x + Math.sin(ba) * 0.05 * s, y + 1.55 * s, z + Math.cos(ba) * 0.05 * s, ba, s, (0.9 + r() * 0.3) * s, s, null, tilt);
      }
      var leafs = kind === "pink" ? ["pink", "pink2"] : kind === "gold" ? ["leafGold", "leaf2"] : ["leafDark", "leaf"];
      var cardM = kind === "pink" ? "petalCard" : kind === "gold" ? "leafCardGold" : (r() < 0.5 ? "leafCard" : "leafCard2");
      if (cards) {
        // 內層較暗的葉團（填滿空隙）＋外層一片片葉子
        // 多層次不規則樹冠：主葉團＋兩團深淺不同、偏移的副葉團
        this.put(this.puff((r() * 4) | 0), leafs[0], x, y + 2.45 * s, z, r() * 6, 0.95 * s, 0.75 * s, 0.95 * s, { cast: false });
        for (var pl = 0; pl < 2; pl++) { var pa = r() * 6.28, pd = (0.45 + r() * 0.3) * s, ps = (0.55 + r() * 0.2) * s; this.put(this.puff(4 + pl, 1), leafs[(pl + 1) % leafs.length], x + Math.cos(pa) * pd, y + (2.1 + r() * 0.8) * s, z + Math.sin(pa) * pd, r() * 6, ps, ps * 0.8, ps, { cast: false }); }
        this.put(kind === "pink" ? this.cardCluster((r() * 4) | 0, nC + 14, 0.46, 1.25, 0.95, 1.25) : this.cardCluster((r() * 4) | 0, nC, 0.62, 1.3, 1.0, 1.3), cardM, x, y + 2.45 * s, z, r() * 6, s, s, s);
        if (kind !== "pink") this.put(this.cardCluster(4 + ((r() * 3) | 0), 12, 0.5, 0.8, 0.6, 0.8), cardM, x + (r() - 0.5) * 0.8 * s, y + 3.1 * s, z + (r() - 0.5) * 0.8 * s, r() * 6, s, s, s);
      } else {
        var n = kind === "pink" ? 7 : 6, lf = kind === "pink" ? ["pink", "pink2", "pink"] : kind === "gold" ? ["leafGold", "leaf2", "leafGold"] : ["leaf", "leaf2", "leaf"];
        for (var i = 0; i < n; i++) {
          var a = i / (n - 1) * 6.28 + r(), top = i === 0, d = top ? 0 : (0.6 + r() * 0.25) * s, sc = (top ? 1.05 : 0.68 + r() * 0.2) * s;
          this.put(this.puff(i % 4), lf[i % lf.length], x + Math.cos(a) * d, y + (top ? 2.55 : 1.95 + r() * 0.5) * s, z + Math.sin(a) * d, r() * 6, sc, sc * 0.85, sc);
        }
      }
      if (kind === "pink") (this.pinkTrees || (this.pinkTrees = [])).push([x, y + 2.3 * s, z, s]);
      else (this.trees || (this.trees = [])).push([x, y + 2.3 * s, z, s]);
      if (kind === "pink" && !this.low) for (var f = 0; f < 6; f++) { var af = r() * 6.28; this.put(this.geo("dot", function () { return new THREE.IcosahedronGeometry(0.12, 0); }), "pink2", x + Math.cos(af) * (0.6 + r() * 1.2) * s, y + 0.06, z + Math.sin(af) * (0.6 + r() * 1.2) * s, 0, 1.2, 0.3, 1.2, { cast: false }); }
    }
    if (solid) this.phys.addCircleObstacle(x, z, 0.32 * s, y, y + 2.5 * s);
  };
  /** 立體小草（InstancedMesh）：長在浮島草地上，避開石板、步道、建築 */
  P._bladeGeo = function (c0, c1) {
    var THREE = this.THREE, pos = [], col = [], idx = [], base = new THREE.Color(c0 || 0x2f6a1e), tip = new THREE.Color(c1 || 0xbfe27a);
    for (var b = 0; b < 4; b++) {
      var a = b / 4 * Math.PI + 0.3, ca = Math.cos(a), sa = Math.sin(a), h = 0.26 + (b % 2) * 0.1, bend = 0.06 + b * 0.02, k = pos.length / 3;
      [[-0.016, 0, 0], [0.016, 0, 0], [0.009, h * 0.55, bend * 0.4], [-0.009, h * 0.55, bend * 0.4], [0, h, bend]].forEach(function (p) { pos.push(p[0] * ca - p[2] * sa, p[1], p[0] * sa + p[2] * ca); var c = base.clone().lerp(tip, p[1] / h); col.push(c.r, c.g, c.b); });
      idx.push(k, k + 1, k + 2, k, k + 2, k + 3, k + 3, k + 2, k + 4);
    }
    var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map(function (v, i) { return i % 3 === 1 ? 1 : 0; }), 3)); return g;   // 法線朝上：草地受光一致
  };
  P.grassField = function () {
    var THREE = this.THREE, n = { low: 0, mid: this.phone ? 4000 : 5500, high: 16000, ultra: 22000 }[this.q] || 0; if (!n || !this.grassAreas) return;
    if (this.S > 1) return this.grassPatch(n);
    var blade = this._bladeGeo();
    var mat = this.grassMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, emissive: this.lin("#1a3a0a"), emissiveIntensity: 0.2 });
    var areas = this.grassAreas, tot = 0; areas.forEach(function (a) { a.w = a.R * a.R * (a.sx || 1) * (a.sz || 1); tot += a.w; });
    var mesh = new THREE.InstancedMesh(blade, mat, n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), r = rng(808), ph = this.phys, cnt = 0, cl = new THREE.Color();
    var skip = function (x, z, a) {
      var dx = x - a.x, dz = z - a.z; if (a.pave && dx * dx + dz * dz < (a.pave + 0.25) * (a.pave + 0.25)) return true;
      for (var i = 0; i < ph.regions.length; i++) { var g = ph.regions[i]; if (g.type === "circle" && g.tag !== "plaza" && Math.abs(g.h - a.top) < 0.01) continue; if (ph.heightIn(g, x, z, -0.2) != null) return true; }
      return ph.blocked(x, z, null, 0.15);
    };
    areas.forEach(function (a) {
      var k = Math.round(n * a.w / tot), tries = 0, made = 0;
      while (made < k && tries++ < k * 6 && cnt < n) {
        var ang = r() * 6.28, rad = Math.sqrt(r()) * a.R * 0.97, x = a.x + Math.cos(ang) * rad * (a.sx || 1), z = a.z + Math.sin(ang) * rad * (a.sz || 1);
        if (skip(x, z, a)) continue;
        var sc = 0.6 + r() * 0.6; e.set(0, r() * 6.28, (r() - 0.5) * 0.2); q.setFromEuler(e);
        m4.compose(new THREE.Vector3(x, a.h - 0.02, z), q, new THREE.Vector3(sc, sc * (0.8 + r() * 0.5), sc)); mesh.setMatrixAt(cnt, m4);
        cl.setHSL(0.24 + r() * 0.06, 0.55, 0.45 + r() * 0.2); mesh.setColorAt(cnt, cl); cnt++; made++;
      }
    });
    mesh.count = cnt; mesh.receiveShadow = true; mesh.castShadow = false; mesh.frustumCulled = false; this.live.add(mesh); this.grass = mesh;
  };
  /** 大地圖的小草：只在玩家周圍一圈長（固定格點＋雜湊擺位，玩家走動時重排，看起來草一直都在原地） */
  P.grassPatch = function (n) {
    var THREE = this.THREE, self = this, ph = this.phys, areas = this.grassAreas;
    var blade = this._bladeGeo(0x3f7a22, 0x9ccf62);                                   // 不用逐株顏色（每株顏色在這個版本會讓草變黑）
    var mat = this.grassMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, emissive: this.lin("#1a3a0a"), emissiveIntensity: 0.2 });
    var mesh = new THREE.InstancedMesh(blade, mat, n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), cl = new THREE.Color(), v = new THREE.Vector3(), sv = new THREE.Vector3();
    var cell = 0.44, RAD = Math.sqrt(n * cell * cell / Math.PI) * 0.97;                        // 約 5 叢／平方公尺
    var hash = function (i, j, k) { var h = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return h - Math.floor(h); };
    var areaAt = function (x, z) {
      for (var i = 0; i < areas.length; i++) { var a = areas[i], dx = (x - a.x) / (a.sx || 1), dz = (z - a.z) / (a.sz || 1), d2 = dx * dx + dz * dz; if (d2 < a.R * a.R * 0.94 && !(a.pave && d2 < (a.pave + 0.25) * (a.pave + 0.25))) return a; }
      return null;
    };
    var near = function (x, z, a) {   // 只檢查附近的區域與障礙（加速）
      for (var i = 0; i < self._gReg.length; i++) { var g = self._gReg[i]; if (g.type === "circle" && g.tag !== "plaza" && Math.abs(g.h - a.top) < 0.01) continue; if (ph.heightIn(g, x, z, -0.2) != null) return true; }
      for (var c = 0; c < self._gCir.length; c++) { var o = self._gCir[c], ox = x - o.x, oz = z - o.z; if (ox * ox + oz * oz < (o.r + 0.15) * (o.r + 0.15)) return true; }
      for (var b = 0; b < self._gBox.length; b++) { var bb = self._gBox[b], lx = (x - bb.x) * Math.cos(bb.rot) - (z - bb.z) * Math.sin(bb.rot), lz = (x - bb.x) * Math.sin(bb.rot) + (z - bb.z) * Math.cos(bb.rot); if (Math.abs(lx) < bb.hw + 0.15 && Math.abs(lz) < bb.hd + 0.15) return true; }
      return false;
    };
    var last = null;
    this.grassAround = function (px, pz, force) {
      if (!force && last && Math.hypot(px - last[0], pz - last[1]) < RAD * 0.22) return;
      last = [px, pz]; var cnt = 0, R2 = RAD * RAD, M = RAD + 2;
      self._gReg = ph.regions.filter(function (g) { var rr = g.r || Math.hypot(g.hw || 0, (g.hd || 0) + (g.ext || 0)); if (g.type === "path") return g.pts.some(function (p) { return Math.hypot(p[0] - px, p[1] - pz) < M + 20; }); return Math.hypot(g.x - px, g.z - pz) < M + rr; });
      self._gCir = ph.circles.filter(function (o) { return Math.hypot(o.x - px, o.z - pz) < M + o.r; });
      self._gBox = ph.boxes.filter(function (o) { return Math.hypot(o.x - px, o.z - pz) < M + o.hw + o.hd; });
      var i0 = Math.floor((px - RAD) / cell), i1 = Math.ceil((px + RAD) / cell), j0 = Math.floor((pz - RAD) / cell), j1 = Math.ceil((pz + RAD) / cell);
      for (var i = i0; i <= i1 && cnt < n; i++) for (var j = j0; j <= j1 && cnt < n; j++) {
        var x = (i + hash(i, j, 1)) * cell, z = (j + hash(i, j, 2)) * cell, dx = x - px, dz = z - pz, d2 = dx * dx + dz * dz; if (d2 > R2) continue;
        var a = areaAt(x, z); if (!a || near(x, z, a)) continue;
        var edge = 1 - Math.pow(Math.sqrt(d2) / RAD, 2.2), sc = (0.6 + hash(i, j, 3) * 0.6) * edge;
        e.set(0, hash(i, j, 4) * 6.28, (hash(i, j, 5) - 0.5) * 0.2); q.setFromEuler(e);
        m4.compose(v.set(x, a.h - 0.02, z), q, sv.set(sc, sc * (0.8 + hash(i, j, 6) * 0.5), sc)); mesh.setMatrixAt(cnt, m4);
        cnt++;
      }
      mesh.count = cnt; mesh.instanceMatrix.needsUpdate = true;
    };
    mesh.receiveShadow = true; mesh.castShadow = false; mesh.frustumCulled = false; mesh.count = 0; this.live.add(mesh); this.grass = mesh;
  };
  P.bush = function (x, y, z, s, matKey) {
    var r = this.rand;
    for (var i = 0; i < 3; i++) { var a = r() * 6.28, d = i ? 0.45 * s : 0, sc = (i ? 0.55 : 0.7) * s; this.put(this.puff(i, 1), matKey || "leafDark", x + Math.cos(a) * d, y + 0.35 * s, z + Math.sin(a) * d, r() * 6, sc, sc * 0.75, sc, { cast: false }); }
    if (r() < 0.5) for (var f = 0; f < 5; f++) { var af = r() * 6.28; this.put(this.geo("dot", function () { return new this.THREE.IcosahedronGeometry(0.12, 0); }.bind(this)), r() < 0.5 ? "pink" : "flower", x + Math.cos(af) * 0.55 * s, y + (0.4 + r() * 0.35) * s, z + Math.sin(af) * 0.55 * s, 0, 1, 1, 1, { cast: false }); }
  };
  P.flowerBed = function (x, y, z, r, colorKey) {
    (this.flowers || (this.flowers = [])).push([x, y, z, r]);
    var THREE = this.THREE, n = Math.round(Math.min(r * r * 5, 30 + r * 9)), rr = this.rand, dot = this.geo("dot", function () { return new THREE.IcosahedronGeometry(0.12, 0); });
    this.put(this.geo("disc48", function () { var g = new THREE.CircleGeometry(1, 48); g.rotateX(-Math.PI / 2); return g; }), "leafDark", x, y + 0.03, z, 0, r, 1, r, { cast: false });
    for (var i = 0; i < n; i++) { var a = rr() * 6.28, d = Math.sqrt(rr()) * r * 0.92; this.put(dot, rr() < 0.6 ? colorKey || "pink" : "flower", x + Math.cos(a) * d, y + 0.12 + rr() * 0.1, z + Math.sin(a) * d, 0, 1, 1, 1, { cast: false }); }
  };
  /** 光梯（升降平台）：落差太大、做不出階梯的地方用（規範：水平距離內落差超過 20 m）。o = { x, z, y0, y1, r }（公尺）
   *  平台是一塊會移動的圓形地面：玩家站上去、站定 0.8 秒後往另一端移動（到站後要先走下平台，再站上去才會再出發）（每秒 7 m），角色腳下貼地所以會跟著上下；
   *  平台不在這一端時，這一端的洞口沒有地面，走不進去；站在洞口旁會把平台叫過來。 */
  P.lift = function (o) {   // o.stops＋o.names：多樓層（每層都停，站上平台選樓層）
    var THREE = this.THREE, self = this, r = o.r || 4, H = o.y1 - o.y0;
    var reg = this.phys.addCircle(o.x, o.z, r, o.y0, "lift");
    var plat = new THREE.Group();
    plat.add(new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.92, 0.5, 40), o.tech ? new THREE.MeshStandardMaterial({ color: 0x18233a, metalness: 0.8, roughness: 0.25, emissive: 0x0a2a44, emissiveIntensity: 0.6 }) : this.realMats ? this.realMats().white : this.mat("stone")));
    var ring = new THREE.Mesh(new THREE.TorusGeometry(r - 0.15, 0.12, 6, 48), this.mat("glowGold")); ring.rotation.x = Math.PI / 2; ring.position.y = 0.26; plat.add(ring);
    var disc = new THREE.Mesh(new THREE.CircleGeometry(r * 0.7, 40), new THREE.MeshBasicMaterial({ color: 0x9fefff, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.27; plat.add(disc);
    plat.children.forEach(function (m) { m.castShadow = false; m.receiveShadow = true; });
    plat.position.set(o.x, o.y0 - 0.25, o.z); this.live.add(plat);
    if (o.beam !== false) {
      var beamM = new THREE.MeshBasicMaterial({ color: 0x8fe6ff, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
      var beam = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.3, r + 0.3, H + 6, 32, 1, true), beamM); beam.position.set(o.x, o.y0 + H / 2 + 2, o.z); this.live.add(beam);
      [o.y0, o.y1].forEach(function (yy) { var t = new THREE.Mesh(new THREE.TorusGeometry(r + 0.35, 0.18, 6, 48), self.mat("glowGold")); t.rotation.x = Math.PI / 2; t.position.set(o.x, yy + 0.05, o.z); self.live.add(t); });
      this.anims.push(function (t) { beamM.opacity = 0.13 + Math.sin(t * 2.2) * 0.04; });
    }
    this.anims.push(function (t) { disc.material.opacity = 0.3 + Math.sin(t * 3) * 0.08; });
    var L = { x: o.x, z: o.z, r: r, y0: o.y0, y1: o.y1, y: o.y0, to: null, wait: 0, armed: true, speed: o.speed || 7, region: reg, plat: plat, camMax: o.camMax || 0, rider: false,
      update: function (dt, P) {
        var d = Math.hypot(P.x - L.x, P.z - L.z), on = d < r - 0.2 && Math.abs(P.y - L.y) < 0.7;
        var still = L.px == null || Math.hypot(P.x - L.px, P.z - L.pz) < 0.6 * dt; L.px = P.x; L.pz = P.z;   // 站定才出發（走過平台不會被載走）
        if (L.to != null) {
          var dir = L.to > L.y ? 1 : -1; L.y += dir * L.speed * dt;
          if ((L.y - L.to) * dir >= 0) { L.y = L.to; L.to = null; L.wait = 0; L.armed = !on; if (L.stops && on) L.arrive = true; }   // 到站：乘客要先走下平台，再站上去才會再出發
        } else if (L.stops) {                                                   // 多樓層：站上平台跳出樓層面板（world.js），選了才出發
          L.choosing = on;
          if (!on) for (var si = 0; si < L.stops.length; si++) { var sy = L.stops[si];
            if (sy !== L.y && d < r + 4 && Math.abs(P.y - sy) < 1.5) { L.to = sy; break; } }   // 站在某層的電梯口旁：把平台叫過來
        } else {
          var other = L.y === L.y0 ? L.y1 : L.y0;
          if (!on) L.armed = true;
          if (on && still && L.armed) { L.wait += dt; if (L.wait > 0.8) L.to = other; } else if (on) L.wait = 0;
          else { L.wait = 0; if (d < r + 4 && Math.abs(P.y - other) < 1.5) L.to = other; }   // 站在另一端的洞口旁：把平台叫過來
        }
        if (L.to != null) L.choosing = false;
        reg.lock = L.to != null;
        reg.h = L.y; plat.position.y = L.y - 0.25; L.rider = on && L.to != null;
      },
      go: function (i) { var sy = L.stops && L.stops[i]; if (sy != null && sy !== L.y && L.to == null) { L.to = sy; L.choosing = false; } },
      floorIndex: function () { if (!L.stops) return -1; var b = 0; for (var i = 1; i < L.stops.length; i++) if (Math.abs(L.stops[i] - L.y) < Math.abs(L.stops[b] - L.y)) b = i; return b; } };
    if (o.stops && o.stops.length > 1) { L.stops = o.stops.slice().sort(function (a, b) { return a - b; }); L.names = o.names || L.stops.map(function (_, i) { return (i + 1) + "F"; }); L.title = o.title || "光梯"; L.choosing = false; }
    (this.lifts || (this.lifts = [])).push(L);
    return L;
  };

  /** 遠景浮島（models/far_island.glb）：只看不能走，以能量核心廣場為圓心、距離 550～870 m、島頂高度 Y 100～200 m、半徑 20～55 m。
   *  兩個網格（岩石、頂面）各用一個 InstancedMesh；頂面換成草地材質；每座島頂中央一棵樹，不加瀑布。
   *  r＝environment 的亂數：每座島取 4 個值，和原本的漂浮小島一樣多，所以之後的景物不會換位置。 */
  P.farIslands = function (n, r) {
    var THREE = this.THREE, self = this, src = this.art.farIsland, parts = [];
    src.updateMatrixWorld(true);
    src.traverse(function (o) { if (o.isMesh) { var g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); parts.push({ g: g, m: o.material, tex: !!(o.material && o.material.map) }); } });
    if (!parts.length) return;
    var box = new THREE.Box3(); parts.forEach(function (p) { p.g.computeBoundingBox(); box.union(p.g.boundingBox); });
    var cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2, top = box.max.y, half = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2;
    parts.forEach(function (p) { p.g.translate(-cx, -top, -cz); p.g.computeBoundingSphere(); });   // 原點＝島頂中央（高度＝島頂）
    var grass = this.mat("grass"), list = [], spots = [];
    if (this.realMats) grass = this.mats.farLawn || (this.mats.farLawn = (function () { if (self.fxLawn) return self.fxLawn(); var m = self.realMats().lawn.clone(); m.map = self.realTex("grass_diff_1k.jpg", 1, 6, 6); m.normalMap = self.realTex("grass_nor_1k.jpg", 0, 6, 6); return m; })());   // 寫實草皮（和村莊島面同一種）
    var hit = new THREE.Raycaster(), probe = parts.map(function (p) { return new THREE.Mesh(p.g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); });
    var surf = function (mtx, wx, wz, wy) {   // 島頂地面（世界座標）：從島頂上方往下打在模型上
      var o = new THREE.Vector3(wx, wy + 60, wz), best = null;
      hit.set(o, new THREE.Vector3(0, -1, 0));
      probe.forEach(function (m) { m.matrixWorld.copy(mtx); var h = hit.intersectObject(m)[0]; if (h && (!best || h.point.y > best.y)) best = h.point; });
      return best;
    };
    for (var q = 0; q < n; q++) {
      var ai = r() * Math.PI * 2, d = 550 + r() * 320, y = 100 + r() * 100, R = 20 + r() * 35, sc = R / half, x, z;
      for (var tr = 0; tr < 16; tr++) {   // 和已放好的浮島保持距離（只轉角度，不多用亂數）
        x = Math.cos(ai) * d; z = Math.sin(ai) * d;
        if (!spots.some(function (o) { return Math.hypot(o[0] - x, o[1] - z) < (o[2] + R) * 1.6 && Math.abs(o[3] - y) < (o[2] + R) * 1.2; })) break;
        ai += 0.41;
      }
      spots.push([x, z, R, y]);
      var ry = ai * 2.7 + q;
      var mtx = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(sc, sc * (0.9 + (q % 4) * 0.08), sc));
      list.push(mtx);
      var c0 = surf(mtx, x, z, y); if (c0) this.tree(c0.x, c0.y - 0.3, c0.z, Math.min(12, R * 0.27), q % 3 ? "round" : "cypress");
    }
    parts.forEach(function (p) {
      var im = new THREE.InstancedMesh(p.g, p.tex ? p.m : grass, list.length);
      list.forEach(function (m, i) { im.setMatrixAt(i, m); });
      im.instanceMatrix.needsUpdate = true; im.castShadow = im.receiveShadow = false; im.frustumCulled = false; im.name = "FarIsland";
      self.live.add(im);
    });
    this.farIslandList = list;
  };

  P.waterfall = function (x, y, z, ang, wd, len, opt) {
    var small = opt && opt.small;                                                   // 小瀑布（建築、水池）：不加雲霧與水霧粒子
    var THREE = this.THREE, self = this, real = opt && opt.real && this.realFallLayers, land = opt && opt.land != null ? opt.land : null;
    if (land != null) len = y - land + 0.15;                                        // 落到地面的瀑布：剛好打進水面
    if (!this.fallMat) this.fallMat = this.fallShaderMat();
    // 形狀：一股或多股水流（寬的瀑布拆成 2～3 股），往下逐漸變寬；有 opt.hug 時沿著岩壁往下（不會穿進岩石、也不會離太遠）
    var strands = [], rs = rng(((x * 7 + z * 13) | 0) + 5);
    if (!small && wd > 7) { var nS = wd > 14 ? 3 : 2; for (var si = 0; si < nS; si++) { var w0 = wd / nS * (0.62 + rs() * 0.3); strands.push({ c: (-wd / 2 + wd / nS * (si + 0.5)) + (rs() - 0.5) * wd / nS * 0.25, w: w0, L: len * (0.82 + rs() * 0.18) }); } }
    else strands.push({ c: 0, w: wd, L: len });
    var hug = opt && opt.hug, N = small ? 6 : 24, W4 = Math.max(1, wd / 4), ca = Math.cos(ang), sa = Math.sin(ang);
    var zOut = null;
    if (hug && opt.vert) {   /* 垂直落下：水流出島緣先往外拋（水平距離∝√落差），之後受地心引力直直落下；離岩面保持間隙，避開下方外凸的岩石 */
      zOut = []; var clrV = 0.8 + wd * 0.04, R0v = Math.hypot(x - hug.cx, z - hug.cz), need = [], zMax = 0.6;
      for (var v0 = 0; v0 <= N; v0++) { var rv = hug.f(y - len * v0 / N), nd = rv == null ? 0 : rv + clrV - R0v; need.push(nd); zMax = Math.max(zMax, nd); }
      var kc = real ? Math.min(0.1, 2 / len) : 0.1, run = 0;
      for (v0 = 0; v0 <= N; v0++) { var kk = v0 / N, zv = Math.max(zMax * Math.min(1, Math.sqrt(kk / kc)), need[v0]); run = Math.max(run, zv); zOut.push(run); }
    } else if (hug) {   // 每一列的向外距離：貼著岩面（保留間隙），岩壁往內收時最多以 25° 斜度跟進，之後就直直落下
      zOut = []; var clr = 0.6 + wd * 0.05, prev = 0.35, R0 = Math.hypot(x - hug.cx, z - hug.cz);
      for (var r0 = 0; r0 <= N; r0++) { var yy = y - len * r0 / N, rr = hug.f(yy), dy = len / N;
        var zz = rr == null ? prev : Math.max(rr + clr - R0, prev - 0.47 * dy); if (r0 === 0) zz = Math.max(zz, 0.35); zOut.push(zz); prev = zz; }
    }
    if (real) {   // 寫實瀑布（world-water.js）：多層水幕；落到地面時加落水處的水花水霧，不放雲海用的霧片
      this.realFallLayers(x, y, z, ang, wd, len, zOut, N, land, hug);
      (this.fallsList || (this.fallsList = [])).push({ x: x, y: y, z: z, ang: ang, wd: wd, len: len });
      if (land != null) return;
    } else strands.forEach(function (st) {
      var g = new THREE.PlaneGeometry(st.w, st.L, 1, N), p = g.attributes.position, uvA = g.attributes.uv, aF = new Float32Array(p.count * 2), ku = Math.max(1, st.w / 6), kv = Math.max(1, st.L / 24);
      for (var i = 0; i < p.count; i++) {
        var u = p.getX(i) / st.w + 0.5, k = 1 - (p.getY(i) / st.L + 0.5);                   // u：左→右，k：上 0 → 下 1
        p.setX(i, (p.getX(i)) * (1 + 0.32 * k) + st.c);
        p.setY(i, -k * st.L);
        var zr = zOut ? zOut[Math.min(N, Math.round(k * N * st.L / len))] : Math.pow(k, 2.2) * 1.8 * W4;   // 沒有岩壁資料：原本往外拋的弧線
        p.setZ(i, zr + Math.sin(u * 3.1 + k * 4) * 0.08 * W4);
        uvA.setXY(i, u * ku, (1 - k + 0.42 * k * k) * kv); /* 越往下紋路越拉長（像在加速） */ aF[i * 2] = u; aF[i * 2 + 1] = k;
      }
      g.setAttribute("aF", new THREE.BufferAttribute(aF, 2)); g.computeVertexNormals();
      var m = new THREE.Mesh(g, self.fallMat); m.position.set(x, y, z); m.rotation.y = Math.PI / 2 - ang; m.userData.live = true; m.renderOrder = 2; m.frustumCulled = true;
      self.live.add(m);
    });
    if (!small) (this.fallsList || (this.fallsList = [])).push({ x: x, y: y, z: z, ang: ang, wd: wd, len: len });
    if (small) return;
    // 瀑布頂端的白色水花、底部的水霧雲團
    // 瀑布頂端的水花：柔和半透明的水霧（原本的實心雲團看起來像一坨坨黏土，已移除）
    if (this.art.cloudSprite && !real) { var tm = this.topMistMat || (this.topMistMat = (function () { var t = new THREE.Texture(self.art.cloudSprite); t.needsUpdate = true; t.encoding = THREE.sRGBEncoding; return self.spriteMat("topMist", "#ffffff", 0.55, t); })());
      for (var k = 0; k < (this.low ? 1 : 2); k++) { var tsp = new THREE.Sprite(tm), ts = wd * (1.3 + k * 0.4); tsp.position.set(x + Math.cos(ang) * (1.2 + k) * W4 + Math.sin(ang) * (k - 0.5) * wd * 0.3, y - 0.4 * W4 - k * 0.8 * W4, z + Math.sin(ang) * (1.2 + k) * W4 - Math.cos(ang) * (k - 0.5) * wd * 0.3); tsp.scale.set(ts, ts * 0.45, 1); tsp.renderOrder = 3; this.live.add(tsp); } }
    if (this.art.cloudSprite) { var mm = this.mistSprMat || (this.mistSprMat = (function () { var t = new THREE.Texture(self.art.cloudSprite); t.needsUpdate = true; t.encoding = THREE.sRGBEncoding; return self.spriteMat("cloudMist", "#ffffff", 0.9, t); })());
      for (var q = 0; q < (this.low ? 1 : 3); q++) { var ms = wd * (3.2 + q); var sp = new THREE.Sprite(mm); sp.position.set(x + Math.cos(ang) * (2 + q) * W4 + Math.sin(ang) * (q - 1) * wd * 0.5, y - len * 0.9 + q * 1.5 * W4, z + Math.sin(ang) * (2 + q) * W4 - Math.cos(ang) * (q - 1) * wd * 0.5); sp.scale.set(ms, ms * 0.55, 1); this.live.add(sp); } }
    else for (var q2 = 0; q2 < (this.low ? 2 : 5); q2++) { var ox = (q2 - 2) * wd * 0.35, sz = wd * (0.7 + q2 % 2 * 0.3); this.put(this.puff(q2 % 4), "cloud", x + Math.cos(ang) * (1.6 + q2 % 2) + Math.sin(ang) * ox, y - len * 0.93 + (q2 % 2) * 1.2, z + Math.sin(ang) * (1.6 + q2 % 2) - Math.cos(ang) * ox, q2, sz, sz * 0.6, sz, { cast: false }); }
  };
  /** 瀑布材質（顯示卡運算）：一張固定的水紋貼圖，兩層不同速度疊加、越往下越快越拉長、左右扭動；兩側邊緣柔化、上緣白色水花、下段散成水霧。
   *  不再每幀重畫畫布上傳（手機省效能）。aF＝(橫向 0～1, 由上往下 0～1)。 */
  /** 島上的水：泉眼 → 河道（可多條）→ 島緣（瀑布由 island() 的 falls:{vert:true} 產生，角度要對上河道出口）。
   *  o：{ x, z（島中心）, h, rivers:[{ pts:[[x,z],…]（島中心相對座標）, w0, w1 }], springs:[[x,z],…], ponds:[[x, z, r, 出水口方向]] }，單位＝配置單位（× S）。
   *  水面略高於草皮；河道登記成障礙（只擋到地面上 1.2 公尺，高過這個高度的橋可以從上面通過）；兩岸放石頭。 */
  /** 這個位置的水面高度（沒有水＝null）；同一處有上下兩層水時取最接近 y 的（釣魚用） */
  /** 釣魚地點：river 河流、pond 池塘、tree 世界樹（各水面函式的 kind） */
  P.placeAt = function (x, z, y) { var b = null, k = "pond", W = this.waters || []; for (var i = 0; i < W.length; i++) { var q = W[i](x, z); if (q != null && (b == null || Math.abs(q - y) < Math.abs(b - y))) { b = q; k = W[i].kind ? W[i].kind(x, z) : "pond"; } } return k; };
  P.waterAt = function (x, z, y) { var b = null, W = this.waters || []; for (var i = 0; i < W.length; i++) { var q = W[i](x, z); if (q != null && (b == null || Math.abs(q - y) < Math.abs(b - y))) b = q; } return b; };
  P.pondStream = function (o) {
    var S = this.S, THREE = this.THREE, self = this, cx = o.x * S, cz = o.z * S, h = o.h * S, rr = rng(((o.x * 11 + o.z * 5) | 0) + 9);
    var wM = this.streamMat(), G = S > 1 ? 1.7 : 1;
    var stones = this.geo("pebble", function () { return new THREE.IcosahedronGeometry(1, 0); }), rockM = this.triRock({}) || "rockDark";
    var ribbon = function (pts, w0, w1) {
      var curve = new THREE.CatmullRomCurve3(pts.map(function (q) { return new THREE.Vector3(q[0], 0, q[1]); }), false, "centripetal"), L = curve.getLength(), n = Math.max(8, Math.ceil(L / 2)), P = curve.getSpacedPoints(n), pos = [], uv = [], idx = [];
      for (var j = 0; j <= n; j++) { var t = j / n, a0 = P[Math.max(0, j - 1)], b0 = P[Math.min(n, j + 1)], dx = b0.x - a0.x, dz = b0.z - a0.z, l = Math.hypot(dx, dz) || 1, wj = (w0 + (w1 - w0) * t) * (1 + 0.08 * Math.sin(j * 1.7)) / 2;
        pos.push(P[j].x - dz / l * wj, 0, P[j].z + dx / l * wj, P[j].x + dz / l * wj, 0, P[j].z - dx / l * wj); uv.push(0, t * L / 6, 1, t * L / 6);
        if (j < n) idx.push(j * 2, j * 2 + 1, j * 2 + 2, j * 2 + 1, j * 2 + 3, j * 2 + 2);
        if (j % 2 === 0) self.phys.addCircleObstacle(P[j].x, P[j].z, wj * 0.9, h - 0.5, h + 1.2);
        if (!self.low && j % 3 === 1) [-1, 1].forEach(function (sd) { var ps = (0.35 + rr() * 0.6) * G; self.phys.addStone(P[j].x - dz / l * (wj + ps * 0.5) * sd, P[j].z + dx / l * (wj + ps * 0.5) * sd, ps * 0.75, h, h + ps * 0.6); self.put(stones, rockM, P[j].x - dz / l * (wj + ps * 0.5) * sd, h + ps * 0.15, P[j].z + dx / l * (wj + ps * 0.5) * sd, rr() * 6, ps, ps * 0.55, ps, { cast: false }, rr() * 3, rr() * 3); });
      }
      var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      var m = new THREE.Mesh(g, wM.flow); m.position.y = h + 0.07; m.renderOrder = 1; self.live.add(m);
    };
    /* 寫實水（world-water.js）：real 的池塘與河段先收集成河道形狀 → 草地往下挖（realVillage 用 carve 畫草地）→ 寫實水面＋岸邊石頭 */
    var carve = [], realOK = !!this.realRiver, field = null, dfn = null, WD = 0.9;
    (o.ponds || []).forEach(function (pd) { if (pd.poly) { if (realOK) { pd.shape = self.smoothPoly(pd.poly.map(function (q) { return [cx + q[0] * S, cz + q[1] * S]; })); carve.push({ poly: pd.shape, d: pd.d || 1.6 }); } return; } if (pd.real && realOK) carve.push({ pond: [cx + pd[0] * S, cz + pd[1] * S, pd[2] * S], d: (pd.d || 1.2) }); });
    (o.rivers || []).forEach(function (rv) { if (!(rv.real && realOK)) return; if (typeof rv.lip === "number") { var e9 = rv.pts[rv.pts.length - 1], bk = Math.max(1.1, (rv.w1 || rv.w0) * 0.45); rv.pts = rv.pts.slice(0, -1).concat([[e9[0] - Math.cos(rv.lip) * bk, e9[1] - Math.sin(rv.lip) * bk], e9]); }   // lip＝瀑布方向（角度）：最後一段先轉正再流出去
      rv.line = self.splineLine(rv.pts.map(function (q) { return [cx + q[0] * S, cz + q[1] * S]; }), 2.5); carve.push({ pts: rv.line, w0: rv.w0 * S, w1: (rv.w1 || rv.w0) * S, d: rv.d || WD, taper0: rv.taper0, taper1: rv.taper1, lip: rv.lip }); });
    if (carve.length) { field = this.carveField(carve, o.inflow); dfn = this.carveDepthFn(field); this.realSheet(field, h - 0.45, function (x, z) { return -0.45 - dfn(x, z).y; }); var wf = function (x, z) { return field(x, z).e < -0.3 ? h - 0.45 : null; }; wf.kind = function (x, z) {
        return (o.ponds || []).some(function (pd) {
          if (pd.shape) { for (var i = 0, j = pd.shape.length - 1, c = false; i < pd.shape.length; j = i++) { var a = pd.shape[i], b = pd.shape[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
          return pd.real && Math.hypot(x - (cx + pd[0] * S), z - (cz + pd[1] * S)) < pd[2] * S * 1.1; }) ? "pond" : "river"; };
      (this.waters = this.waters || []).push(wf); }   // 同一高度的河與池塘＝一整片水面；waters：釣魚用
    var bankStones = function (x0, z0) { if (self.low) return; for (var q9 = 0; q9 < 2; q9++) { if (rr() < 0.42) continue; var ps = (0.22 + Math.pow(rr(), 2) * 0.95) * G, ox = (rr() - 0.5) * 2, oz = (rr() - 0.5) * 2, D = dfn(x0 + ox, z0 + oz); if (o.noStone && o.noStone(x0, z0)) continue; var bs = null; if (!(o.pass && o.pass(x0, z0))) (function (q) { self.phys.addStone(x0 + ox, z0 + oz, ps * 0.8, h + D.y, h + D.y + ps * 0.62, function (cc) { self.stoneCol(q.s, cc); }); bs = q; })({}); var ls = self.looseStone(self.boulders ? self.boulders()[Math.floor(rr() * 3)] : stones, rockM, x0 + ox, h + D.y + ps * 0.1, z0 + oz, rr() * 6, ps, ps * 0.55, ps, { cast: false }, rr() * 3, rr() * 3, { g: h + D.y, h: ps * 0.62, r: ps * 0.9 }); if (bs) bs.s = ls; } };
    var WS = -0.45;                                                                // 寫實水面：比草地低 0.45 公尺
    (o.ponds || []).forEach(function (pd) { if (pd.poly) {   // 不規則的池塘（poly＝湖岸控制點）
        if (!realOK) return; self.lakeBlock(pd.shape, h - 0.5, h + 1.2);
        pd.shape.forEach(function (q, k9) { var b9 = pd.shape[(k9 + 1) % pd.shape.length], tx = b9[0] - q[0], tz = b9[1] - q[1], tl = Math.hypot(tx, tz) || 1, sx = q[0] + tz / tl * 0.9, sz = q[1] - tx / tl * 0.9; if (field(sx, sz).e < 0) { sx = q[0] - tz / tl * 0.9; sz = q[1] + tx / tl * 0.9; } if (field(sx, sz).e > 0.3) bankStones(sx, sz); });   // 河口不放石頭
        return; }
      if (!(pd.real && realOK)) return;
      var px = cx + pd[0] * S, pz = cz + pd[1] * S, pr = pd[2] * S;
      self.phys.addCircleObstacle(px, pz, pr + 1.0, h - 0.5, h + 1.2);
      for (var e9 = 0; e9 < 16; e9++) { var a9 = e9 / 16 * Math.PI * 2 + rr() * 0.2; if (pd[3] != null && Math.abs(((a9 - pd[3] + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.45) continue; var bx9 = px + Math.cos(a9) * (pr + 0.8), bz9 = pz + Math.sin(a9) * (pr + 0.8); if (field(bx9, bz9).e > 0.3) bankStones(bx9, bz9); }
    });
    (o.rivers || []).forEach(function (rv) { if (!(rv.real && realOK)) return;
      var Pp = rv.line, NL9 = Pp.length - 1;
      self.waterSound({ seg: Pp.map(function (q) { return [q[0], h, q[1]]; }), r: 30, vol: 0.3 });
      for (var j9 = 0; j9 <= NL9; j9++) { var a0 = Pp[Math.max(0, j9 - 1)], b0 = Pp[Math.min(NL9, j9 + 1)], dx = b0[0] - a0[0], dz = b0[1] - a0[1], l = Math.hypot(dx, dz) || 1, wj = (rv.w0 + ((rv.w1 || rv.w0) - rv.w0) * j9 / NL9) * S / 2;
        self.phys.addCircleObstacle(Pp[j9][0], Pp[j9][1], wj + 1.1, h - 0.5, h + 1.2);
        if (j9 % 2 === 0) [-1, 1].forEach(function (sd) { var bx9 = Pp[j9][0] + dz / l * (wj + 1.1) * sd, bz9 = Pp[j9][1] - dx / l * (wj + 1.1) * sd; if (field(bx9, bz9).e > 0.3) bankStones(bx9, bz9); }); }
    });
    (o.ponds || []).forEach(function (pd) {   // 池塘（接上方瀑布的水潭）：不規則的圓＋深色池緣＋水霧＋池邊石頭
      if (pd.poly || (pd.real && realOK)) return;
      var px = cx + pd[0] * S, pz = cz + pd[1] * S, pr = pd[2] * S, NP = 36, f1 = rr() * 6, f2 = rr() * 6, rad = function (a) { return pr * (1 + 0.1 * Math.sin(a * 3 + f1) + 0.06 * Math.sin(a * 5 + f2)); };
      var pp = [0, 0, 0], pi = [], puv = [0, 0];
      for (var i = 0; i <= NP; i++) { var a = i / NP * Math.PI * 2, rd = rad(a); pp.push(Math.cos(a) * rd, 0, Math.sin(a) * rd); puv.push(Math.cos(a) * rd / 8, Math.sin(a) * rd / 8); if (i < NP) pi.push(0, i + 2, i + 1); }
      var pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.Float32BufferAttribute(pp, 3)); pg.setAttribute("uv", new THREE.Float32BufferAttribute(puv, 2)); pg.setIndex(pi); pg.computeVertexNormals();
      var pm = new THREE.Mesh(pg, wM.pond); pm.position.set(px, h + 0.075, pz); pm.renderOrder = 1; self.live.add(pm); (self.waters = self.waters || []).push(function (x, z) { return Math.hypot(x - px, z - pz) < pr * 0.82 ? h + 0.075 : null; });
      var bed = new THREE.Mesh(pg, self.mats.pondBed || (self.mats.pondBed = new THREE.MeshStandardMaterial({ color: self.lin("#2d3a33"), roughness: 1 }))); bed.position.set(px, h + 0.04, pz); bed.scale.set(1.08, 1, 1.08); self.live.add(bed);
      self.phys.addCircleObstacle(px, pz, pr * 0.95, h - 0.5, h + 1.2);
      self.glowSprite(px, h + 1.5 * (S > 1 ? 2 : 1), pz, pr * 1.6, "#f2fbff", 0.45);   // 瀑布落水處的水霧
      if (!self.low) for (var e = 0; e < 18; e++) { var ea = e / 18 * Math.PI * 2 + rr() * 0.12, es = (0.5 + rr() * 0.9) * G, er = rad(ea) * 1.06 + es * 0.3; if (pd[3] && Math.abs(((ea - pd[3] + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.5) continue;
        self.put(stones, rockM, px + Math.cos(ea) * er, h + es * 0.2, pz + Math.sin(ea) * er, rr() * 6, es, es * 0.5, es, { cast: false }, rr() * 3, rr() * 3); }
    });
    (o.rivers || []).forEach(function (rv) { if (rv.real && realOK) return; ribbon(rv.pts.map(function (q) { return [cx + q[0] * S, cz + q[1] * S]; }), rv.w0 * S, (rv.w1 || rv.w0) * S); });
    (o.springs || []).forEach(function (q) {   // 泉眼：一圈岩石＋水氣光點
      var sx0 = cx + q[0] * S, sz0 = cz + q[1] * S;
      for (var q2 = 0; q2 < 7; q2++) { var qa = q2 / 7 * Math.PI * 2, qs = (0.6 + rr() * 0.7) * (S > 1 ? 1.8 : 1); self.put(stones, rockM, sx0 + Math.cos(qa) * 0.55 * S, h + qs * 0.3, sz0 + Math.sin(qa) * 0.55 * S, rr() * 6, qs, qs * 0.8, qs, { cast: false }, rr() * 3, rr() * 3); }
      self.glowSprite(sx0, h + 1.2, sz0, 3 * (S > 1 ? 2 : 1), "#dff6ff", 0.35);
    });
    return { carve: carve, field: field };
  };
  /** 河道的水面材質：順流捲動的水紋（pond：慢慢飄動的水光，保留給之後的池塘） */
  P.streamMat = function () {
    if (this._streamMat) return this._streamMat;
    var THREE = this.THREE, self = this, c = document.createElement("canvas"); c.width = 128; c.height = 256; var x = c.getContext("2d"), r = rng(31);
    x.fillStyle = "#3d7486"; x.fillRect(0, 0, 128, 256);
    for (var i = 0; i < 90; i++) { var sx = r() * 128, sy = r() * 256, L = 20 + r() * 70, a = 0.08 + r() * 0.25; for (var wy = -1; wy <= 1; wy++) { var g = x.createLinearGradient(0, sy + wy * 256, 0, sy + L + wy * 256); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,255,255," + a + ")"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(sx, sy + wy * 256, 1 + r() * 3, L); } }
    var t1 = new THREE.CanvasTexture(c); t1.wrapS = t1.wrapT = THREE.RepeatWrapping; t1.encoding = THREE.sRGBEncoding;
    var t2 = t1.clone(); t2.needsUpdate = true; t2.repeat.set(1.5, 0.75);
    var mk = function (t, op) { return new THREE.MeshStandardMaterial({ map: t, color: self.lin("#a9d6e2"), roughness: 0.06, metalness: 0.5, envMapIntensity: 1.2, emissive: self.lin("#0e4a5e"), emissiveIntensity: 0.25, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide }); };
    var M = { flow: mk(t1, 0.8), pond: mk(t2, 0.86) };
    this.anims.push(function (tt, dt) { var sp = self.waterSpeed == null ? 1 : self.waterSpeed; t1.offset.y -= (dt || 0.016) * 0.5 * sp; t2.offset.x = Math.sin(tt * 0.1) * 0.08; t2.offset.y = tt * 0.01; });
    return (this._streamMat = M);
  };
  P.fallShaderMat = function () {
    var THREE = this.THREE, self = this, c = document.createElement("canvas"); c.width = 128; c.height = 512; var x = c.getContext("2d"), r = rng(55);
    x.fillStyle = "rgba(210,236,255,0.35)"; x.fillRect(0, 0, 128, 512);
    if (this.art.fall) { x.globalAlpha = 0.55; x.drawImage(this.art.fall, 0, 0, 128, 512); x.globalAlpha = 1; }
    x.globalCompositeOperation = "lighter";
    for (var i = 0; i < 70; i++) { var sx = r() * 128, w = 1 + r() * 4, L = 60 + r() * 260, sy = r() * 512, a = 0.18 + r() * 0.5;
      for (var wrap = -1; wrap <= 1; wrap++) for (var wx = -1; wx <= 1; wx++) { var g2 = x.createLinearGradient(0, sy - L + wrap * 512, 0, sy + wrap * 512); g2.addColorStop(0, "rgba(255,255,255,0)"); g2.addColorStop(0.7, "rgba(255,255,255," + a + ")"); g2.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g2; x.fillRect(sx + wx * 128, sy - L + wrap * 512, w, L); } }
    var t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.LinearEncoding;
    var U = { uT: { value: 0 }, uTex: { value: t } }, m = new THREE.MeshBasicMaterial({ color: this.lin("#eef9ff"), transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide, fog: true });
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uT = U.uT; sh.uniforms.uTex = U.uTex;
      sh.vertexShader = "attribute vec2 aF;\nvarying vec2 vF;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvF = aF;");
      sh.fragmentShader = "uniform float uT;\nuniform sampler2D uTex;\nvarying vec2 vF;\n" + sh.fragmentShader.replace("vec4 diffuseColor = vec4( diffuse, opacity );", [
        "float k = vF.y, u = vF.x;",
        "float wob = sin(k * 9.0 - uT * 2.1 + u * 5.0) * 0.018 + sin(k * 23.0 - uT * 3.7) * 0.006;",
        "float A = texture2D(uTex, vec2(vUv.x + wob, vUv.y + uT)).r;",
        "float B = texture2D(uTex, vec2(vUv.x * 0.5 + 0.37 - wob, vUv.y * 0.45 + uT * 0.48)).r;",
        "float edge = smoothstep(0.0, 0.16 + 0.1 * B, u) * smoothstep(1.0, 0.84 - 0.1 * A, u);",   // 兩側柔化，邊緣不規則
        "float top = smoothstep(0.0, 0.035, k), bot = 1.0 - smoothstep(0.58, 1.0, k);",            // 上緣淡入、下段散成水霧
        "float body = 0.32 + 0.55 * A + 0.35 * B;",
        "float foam = (1.0 - smoothstep(0.0, 0.14, k)) * (0.6 + 0.4 * A);",                        // 上緣白色水花
        "float mist = smoothstep(0.45, 0.95, k);",
        "vec3 col = mix(diffuse * vec3(0.80, 0.90, 1.0), vec3(1.0), clamp(0.35 * A + foam + mist * 0.55, 0.0, 1.0)) * (1.0 + foam * 0.45);",
        "float al = clamp(body * edge * top * bot + foam * edge * 0.5, 0.0, 1.0) * mix(1.0, 0.55, mist);",
        "vec4 diffuseColor = vec4( col, al * opacity );"].join("\n"));
    };
    m.defines = { USE_UV: "" };                                                  // 讓 three 宣告 uv／vUv（沒有貼圖時預設不宣告）
    m.customProgramCacheKey = function () { return "mfFall2"; };
    this.anims.push(function (tt, dt) { var sp = self.waterSpeed == null ? 1 : self.waterSpeed; U.uT.value += (dt || 0.016) * sp * 0.55; });
    return m;
  };
  P.spriteMat = function (key, color, opacity, tex, additive) {
    var k = "spr" + key + color + opacity; if (this.mats[k]) return this.mats[k];
    var THREE = this.THREE;
    if (additive) this.mats[k + "_glow"] = 1;
    return (this.mats[k] = new THREE.SpriteMaterial({ map: tex || this.tex.glow(), color: this.lin(color), transparent: true, opacity: opacity, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, fog: true }));
  };
  P.glowSprite = function (x, y, z, size, color, opacity) {
    var s = new this.THREE.Sprite(this.spriteMat("glow", color, opacity == null ? 0.7 : opacity, null, true)); s.position.set(x, y, z); s.scale.set(size, size, 1); this.live.add(s);
    this.glowSprites.push({ s: s, size: size }); return s;
  };
  P.light = function (x, y, z, color, intensity, dist) {
    if (this.low || this.lights.length >= (this.phone ? 3 : 6)) return null;
    if (this.S > 1) intensity /= 2.6;                                              // 大地圖：光照範圍變大，強度降低（夜晚不會過曝）
    var l = new this.THREE.PointLight(this.lin(color), intensity, dist, 2); l.position.set(x, y, z); l.userData.base = intensity; this.live.add(l); this.lights.push(l); return l;
  };
  /** 發光符文環：flat＝平放在地面；否則是直立的光帶。會慢慢旋轉 */
  P.runeRing = function (x, y, z, r, wd, color, speed, flat, repeat) {
    var THREE = this.THREE, img = this.art.runes; if (!img) return null;
    var t = new THREE.CanvasTexture(img); t.wrapS = THREE.RepeatWrapping; t.repeat.set(repeat || Math.max(2, Math.round(r / 2)), 1);
    var seg = 128, geo;
    if (flat) {
      var pos = [], uv = [], idx = [];
      for (var i = 0; i <= seg; i++) { var a = i / seg * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a); pos.push(c * (r - wd / 2), 0, sn * (r - wd / 2), c * (r + wd / 2), 0, sn * (r + wd / 2)); uv.push(i / seg, 0, i / seg, 1); if (i < seg) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
      geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    } else geo = new THREE.CylinderGeometry(r, r, wd, seg, 1, true);
    var m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, color: this.lin(color), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.renderOrder = 3; this.live.add(m);
    this.glowables.push({ m: m.material, base: 1, kind: "basic" });
    this.anims.push(function (tt) { m.rotation.y = tt * (speed || 0.05); m.material.opacity = 0.75 + 0.25 * Math.sin(tt * 1.5 + r); });
    return m;
  };
  /** 地名牌（靠近時才清楚顯示） */
  P.label = function (x, y, z, text, sub, tint) {
    var THREE = this.THREE, S = this.S, mat = new THREE.SpriteMaterial({ map: this.tex.label(text, sub, tint), transparent: true, depthWrite: false, depthTest: false, fog: false });
    var s = new THREE.Sprite(mat); s.position.set(x * S, y * S, z * S); s.scale.set(6.4, 2, 1); s.renderOrder = 10; this.live.add(s);
    this.labels.push(s); return s;
  };
  /** 入口：玩家靠近時出現「進入」提示 */
  P.portal = function (o) { this.portals.push(o); return o; };

  /* ---------------- 建築 ---------------- */
  P.glassDome = function (o) {
    var S = this.S, THREE = this.THREE, r = o.r, yG = o.y * S, y = yG - (S > 1 ? 0.3 * S - 0.15 : 0), self = this, glass = o.glass || "glass", drumH = o.drumH || 2.4;   // 大地圖：圓頂基座往下沉
    o = Object.assign({}, o, { x: o.x * S, z: o.z * S });
    var g = new THREE.Group(); g.position.set(o.x, y, o.z); g.rotation.y = o.rot || 0; g.scale.setScalar(S);
    var winM = S > 1 ? this.matRepeat(o.win || "winCyan", Math.max(1, Math.round(2 * Math.PI * r * S / 34)), Math.max(1, Math.round(drumH * S / 13))) : (o.win || "winCyan");
    var add = function (geo, mk, px, py, pz, ry, sx, sy, sz, rx, rz) { var m = new THREE.Mesh(geo, typeof mk === "string" ? self.mat(mk) : mk); m.position.set(px, py, pz); m.rotation.set(rx || 0, ry || 0, rz || 0, "YXZ"); m.scale.set(sx || 1, sy || 1, sz || 1); g.add(m); return m; };
    add(new THREE.CylinderGeometry(r + 0.9, r + 1.1, 0.5, 40), "stoneDark", 0, 0.25 - 0.2, 0);
    add(new THREE.CylinderGeometry(r, r, drumH, 32, 1, true), winM, 0, drumH / 2, 0);
    add(new THREE.TorusGeometry(r + 0.05, 0.14, 6, 40), "gold", 0, drumH, 0, 0, 1, 1, 1, Math.PI / 2);
    var cols = Math.round(r * 3.2);
    for (var i = 0; i < cols; i++) { var a = i / cols * Math.PI * 2; add(new THREE.CylinderGeometry(0.15, 0.18, drumH + 0.4, 8), "stone", Math.cos(a) * (r + 0.55), (drumH + 0.4) / 2, Math.sin(a) * (r + 0.55)); }
    add(new THREE.TorusGeometry(r + 0.55, 0.16, 6, 40), "stone", 0, drumH + 0.45, 0, 0, 1, 1, 1, Math.PI / 2);
    var dome = add(new THREE.SphereGeometry(r, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2), glass, 0, drumH, 0); dome.castShadow = false;
    for (var k = 0; k < 10; k++) add(new THREE.TorusGeometry(r, 0.07, 4, 20, Math.PI), "gold", 0, drumH, 0, k / 10 * Math.PI, 1, 1, 1);
    [0.35, 0.69, 0.9].forEach(function (k) { var rr = r * Math.sqrt(1 - k * k); add(new THREE.TorusGeometry(rr, 0.06, 4, 32), "gold", 0, drumH + r * k, 0, 0, 1, 1, 1, Math.PI / 2); });
    add(new THREE.TorusGeometry(r + 1.05, 0.08, 4, 48), "glow" + (o.glow || "Cyan"), 0, 0.08, 0, 0, 1, 1, 1, Math.PI / 2);
    // 門口兩側的旗幟（同分鏡圖的藍色學院旗）
    [-1.9, 1.9].forEach(function (bx) {
      add(new THREE.CylinderGeometry(0.06, 0.08, 4.2, 6), "gold", bx, 2.1, r + 1.4);
      add(new THREE.PlaneGeometry(0.9, 2.2), o.glow === "Violet" ? "bannerViolet" : "banner", bx + (bx > 0 ? 0.5 : -0.5), 3, r + 1.4);
      add(new THREE.OctahedronGeometry(0.16, 0), "gold", bx, 4.35, r + 1.4);
    });
    add(new THREE.CylinderGeometry(0.25, 0.5, 0.8, 10), "gold", 0, drumH + r + 0.3, 0);
    add(new THREE.OctahedronGeometry(0.4, 0), "glowCyan", 0, drumH + r + 1.1, 0, 0, 1, 1.8, 1);
    // 正門（朝區域 +Z）
    add(new THREE.BoxGeometry(2.6, 3.2, 0.9), "stone", 0, 1.6, r + 0.55);
    add(new THREE.PlaneGeometry(1.7, 2.5), new THREE.MeshBasicMaterial({ map: this.tex.portal(o.glow === "Violet" ? "violet" : "cyanPlain"), transparent: true }), 0, 1.3, r + 1.01);
    this.batch.addObject(g);
    // 內部的光（不合併，才能有動畫）
    if (o.inner) { var s = this.glowSprite(o.x, y + drumH * 0.6 * S, o.z, r * 1.6 * S, o.inner, 0.55); this.anims.push(function (t) { s.material.opacity = 0.45 + Math.sin(t * 1.6) * 0.12; }); }
    this.phys.addCircleObstacle(o.x, o.z, (r + 0.75) * S, y - 0.5 * S, y + (drumH + r) * S);
    var dd = (r + (S > 1 ? 1.01 : 2.2)) * S + (S > 1 ? 2.6 : 0);                 // 入口感應點：門前約 2.6 公尺
    if (S > 1) this.phys.addBoxObstacle(o.x + Math.sin(o.rot || 0) * (r + 0.55) * S, o.z + Math.cos(o.rot || 0) * (r + 0.55) * S, 2.6 * S, 0.9 * S, o.rot || 0, y - 0.5 * S, y + 3.2 * S);   // 門廊
    var fx = o.x + Math.sin(o.rot || 0) * dd, fz = o.z + Math.cos(o.rot || 0) * dd;
    return { door: [fx, fz] };
  };
  P.pavilion = function (x, y, z, r, roofKey) {   // 涼亭（大地圖：整座放大）
    var THREE = this.THREE, n = 6, S = this.S, g = new THREE.Group(), self = this;
    g.position.set(x * S, y * S - (S > 1 ? 0.2 * S - 0.1 : 0), z * S); g.scale.setScalar(S);
    var add = function (geo, mk, px, py, pz, sx, sy, sz) { var m = new THREE.Mesh(geo, self.mat(mk)); m.position.set(px, py, pz); m.scale.set(sx, sy, sz); g.add(m); };
    var cyl6 = function (a, b) { return new THREE.CylinderGeometry(a, b, 1, 6); };
    add(cyl6(r + 0.2, r + 0.3), "stoneDark", 0, 0.1, 0, 1, 0.2, 1);
    for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2; add(cyl6(0.1, 0.12), "stone", Math.cos(a) * r, 1.2, Math.sin(a) * r, 1, 2.2, 1); }
    add(this.geo("cone6", function () { return new THREE.ConeGeometry(1, 1, 6); }), roofKey || "violetRoof", 0, 2.9, 0, r * 1.35, 1.4, r * 1.35);
    add(cyl6(0.05, 0.08), "gold", 0, 3.8, 0, 1, 0.6, 1);
    this.batch.addObject(g);
    for (var j = 0; j < n; j++) { var b = j / n * Math.PI * 2; this.phys.addCircleObstacle(x * S + Math.cos(b) * r * S, z * S + Math.sin(b) * r * S, 0.14 * S, y * S, y * S + 3.6 * S); }   // 只有柱子會擋（可以走進亭子裡）
  };
  /** 兩坡屋頂（三角柱）：寬 w（X）、深 d（Z）、高 h */
  P.gable = function (matKey, x, y, z, wd, ht, dp, ry) {
    var THREE = this.THREE, geo = this.geo("gable", function () {
      var s = new THREE.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 1); s.lineTo(-0.5, 0);
      var g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -0.5); return g;
    });
    this.put(geo, matKey, x, y, z, ry || 0, wd, ht, dp);
  };
  /** 金色殿堂（導師村、圓滿村用）；正面朝 rot 方向 */
  P.hall = function (o) {
    var S = this.S, THREE = this.THREE, self = this, yG = o.y * S, y = yG - (S > 1 ? 0.6 * S - 0.15 : 0), wd = o.w || 10, dp = o.d || 8, ht = o.h || 5, roof = o.roof || "goldRoof";
    o = Object.assign({}, o, { x: o.x * S, z: o.z * S });
    var g = new THREE.Group(); g.position.set(o.x, y, o.z); g.rotation.y = o.rot || 0; g.scale.setScalar(S);
    var add = function (geo, mk, px, py, pz, sx, sy, sz, ry) { var m = new THREE.Mesh(geo, typeof mk === "string" ? self.mat(mk) : mk); m.position.set(px, py, pz); m.scale.set(sx || 1, sy || 1, sz || 1); m.rotation.y = ry || 0; g.add(m); return m; };
    var box = new THREE.BoxGeometry(1, 1, 1), cyl = new THREE.CylinderGeometry(1, 1, 1, 12), cone4 = new THREE.ConeGeometry(1, 1, 4);
    var gab = (function () { var s = new THREE.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 1); s.lineTo(-0.5, 0); var e = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); e.translate(0, 0, -0.5); return e; })();
    var win = S > 1 ? this.matRepeat(o.win || "winWarm", Math.max(1, Math.round(wd * S / 34)), Math.max(1, Math.round(ht * S / 13))) : (o.win || "winWarm");
    add(box, "stoneDark", 0, 0.3, 0, wd + 1.4, 0.6, dp + 1.4);
    add(box, win, 0, 0.6 + ht / 2, 0, wd, ht, dp);
    add(box, "gold", 0, 0.6 + ht + 0.12, 0, wd + 0.4, 0.25, dp + 0.4);
    add(gab, roof, 0, 0.6 + ht + 0.25, 0, wd + 0.6, 2.6, dp + 0.6);
    // 兩側翼樓
    [-1, 1].forEach(function (sd) {
      add(box, win, sd * (wd / 2 + 2.2), 0.6 + ht * 0.4, 0.6, 4.2, ht * 0.8, dp - 1.6);
      add(gab, roof, sd * (wd / 2 + 2.2), 0.6 + ht * 0.8 + 0.1, 0.6, 4.6, 1.8, dp - 1.2);
    });
    // 中央塔樓＋尖頂
    add(box, win, 0, 0.6 + ht + 2.2, dp * 0.15, 3.6, 4.4, 3.6);
    add(cone4, roof, 0, 0.6 + ht + 4.4 + 1.6, dp * 0.15, 3.1, 3.2, 3.1, Math.PI / 4);
    add(cyl, "gold", 0, 0.6 + ht + 7.8, dp * 0.15, 0.08, 1.4, 0.08);
    // 正門與門廊
    add(box, "stone", 0, 0.6 + 1.7, dp / 2 + 0.8, 3.8, 3.4, 1.6);
    add(gab, roof, 0, 0.6 + 3.4, dp / 2 + 0.8, 4.4, 1.4, 1.9, 0);
    add(new THREE.PlaneGeometry(2.2, 2.6), new THREE.MeshBasicMaterial({ map: this.tex.portal("gold"), transparent: true }), 0, 0.6 + 1.3, dp / 2 + 1.61);
    [-1.6, 1.6].forEach(function (cx) { add(cyl, "stone", cx, 0.6 + 1.7, dp / 2 + 1.7, 0.18, 3.4, 0.18); });
    // 屋脊金線、四角小尖塔、門前燈籠
    var pin = new THREE.ConeGeometry(0.25, 1.4, 8);
    add(box, "gold", 0, 0.6 + ht + 2.85, 0, 0.18, 0.18, dp + 0.7);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) {
      add(cyl, "stone", q[0] * (wd / 2 + 4.3), 0.6 + ht * 0.4, q[1] * (dp / 2 - 0.2) + 0.6, 0.35, ht * 0.8 + 0.4, 0.35);
      add(pin, roof, q[0] * (wd / 2 + 4.3), 0.6 + ht * 0.8 + 1.1, q[1] * (dp / 2 - 0.2) + 0.6);
      add(pin, roof, q[0] * (wd / 2 + 0.1), 0.6 + ht + 0.9, q[1] * (dp / 2 + 0.1));
    });
    this.batch.addObject(g);
    var cR = Math.cos(o.rot || 0), sR = Math.sin(o.rot || 0);
    [-2.6, 2.6].forEach(function (lx) { var wx = o.x + (lx * cR + (dp / 2 + 2.2) * sR) * S, wz = o.z + (-lx * sR + (dp / 2 + 2.2) * cR) * S; self.lamp(wx, yG, wz); self.glowSprite(wx, yG + 2.15, wz, 1.8, "#ffe2a0", 0.6); });
    if (o.emblem) {   // 門上的徽章（發光，正對前方）
      var em = new THREE.Mesh(new THREE.PlaneGeometry(1.8 * S, 1.8 * S), new THREE.MeshBasicMaterial({ map: this.tex.emblem(o.emblem, o.emblemColor || "#ffe9a8"), transparent: true, depthWrite: false }));
      var c = Math.cos(o.rot || 0), s = Math.sin(o.rot || 0), lz = (dp / 2 + 0.33) * S;
      em.position.set(o.x + s * lz, y + (ht + 1.75) * S, o.z + c * lz); em.rotation.y = o.rot || 0; this.live.add(em);
    }
    var hw = (wd / 2 + 4.4), c2 = Math.cos(o.rot || 0), s2 = Math.sin(o.rot || 0);
    this.phys.addBoxObstacle(o.x + s2 * 0.4 * S, o.z + c2 * 0.4 * S, hw * 2 * S, (dp + 3.4) * S, o.rot || 0, y - 0.5 * S, y + (ht + 8) * S);
    var dd = S > 1 ? (0.4 + (dp + 3.4) / 2) * S + 2.6 : dp / 2 + 3.6;               // 入口感應點：門廊前約 2.6 公尺
    return { door: [o.x + s2 * dd, o.z + c2 * dd] };
  };

  /* ---------------- 天空與遠景（漸層天空、太陽／月亮、星星、立體積雲、雲海、遠山、漂浮小島、光點） ---------------- */
  P.environment = function (o) {
    o = o || {};
    var THREE = this.THREE, self = this, L = this.lin.bind(this), r = rng(o.seed || 77), S = this.S;
    // 天空、雲海、雲片、地平線放在同一個群組，整組依地圖比例放大
    var envG = new THREE.Group(); envG.name = "Sky"; envG.scale.setScalar(S); this.live.add(envG);
    var U = { top: { value: L("#1f6fe0") }, mid: { value: L("#6fb6ff") }, hor: { value: L("#e6f4ff") }, sunCol: { value: L("#fff2d0") }, sunDir: { value: new THREE.Vector3(-0.35, 0.55, -0.75).normalize() }, stars: { value: 0 }, sunSize: { value: 1 }, haze: { value: 0.55 }, dk: { value: 0 }, anti: { value: L("#a9789c") }, nt: { value: 0 }, mPh: { value: 3.14159 }, uT: { value: 0 } };   // dk：黃昏程度；anti：黃昏時背對太陽那一側的地平線顏色
    var sky = new THREE.Mesh(new THREE.SphereGeometry(720, 48, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U,
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: [
        "uniform vec3 top; uniform vec3 mid; uniform vec3 hor; uniform vec3 sunCol; uniform vec3 sunDir; uniform float stars; uniform float sunSize; uniform float haze; uniform float dk; uniform vec3 anti; uniform float nt; uniform float mPh; uniform float uT; varying vec3 vP;",
        "float h31(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }",
        "float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h31(i), h31(i + vec3(1.0, 0.0, 0.0)), f.x), mix(h31(i + vec3(0.0, 1.0, 0.0)), h31(i + vec3(1.0, 1.0, 0.0)), f.x), f.y), mix(mix(h31(i + vec3(0.0, 0.0, 1.0)), h31(i + vec3(1.0, 0.0, 1.0)), f.x), mix(h31(i + vec3(0.0, 1.0, 1.0)), h31(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z); }",
        "vec3 star(vec3 d, float N, float th, float rad, float sd){ vec3 p = d * N + 200.0, id = floor(p); float a = h31(id + sd * 17.0); if (a < th) return vec3(0.0); vec3 o = vec3(h31(id + 3.1), h31(id + 5.7), h31(id + 9.2)) * 0.6 + 0.2; float k = length(p - id - o) / rad, b = h31(id + 1.7); return mix(mix(vec3(0.72, 0.84, 1.0), vec3(1.0), b), vec3(1.0, 0.86, 0.66), step(0.84, b)) * smoothstep(1.0, 0.15, k) * (0.45 + 0.55 * b) * (0.80 + 0.20 * sin(uT * (0.8 + 2.2 * b) + a * 900.0)); }",
        "void main(){",
        "  vec3 d = normalize(vP); float h = d.y;",
        "  float e = mix(0.12, 0.26, dk), sw = 0.5 + 0.5 * dot(normalize(d.xz + 1e-4), normalize(sunDir.xz + 1e-4)); vec3 hr = mix(hor, mix(anti, hor, smoothstep(0.15, 0.95, sw)), dk);",   // 黃昏：太陽那側金橘，另一側紫粉
        "  vec3 c = h > e ? mix(mid, top, smoothstep(e, mix(0.8, 0.72, dk), h)) : mix(hr, mid, smoothstep(-0.08, e, h));",
        "  c = mix(c, hr * 1.04, exp(-abs(h) * 14.0) * haze);",                 // 地平線的空氣霧化
        "  vec3 M = normalize(sunDir); float s = max(dot(d, M), 0.0);",
        "  c += sunCol * (1.0 - nt) * (smoothstep(0.9993 - 0.0006 * sunSize, 0.9997, s) * 2.2 + pow(s, 80.0) * 0.6 + pow(s, 7.0) * 0.22 + pow(s, 2.0) * 0.06 * (1.0 - h));",
        // 星星：三種亮度，隨機分布、各自閃爍，帶一點冷暖色；銀河斜跨天空
        "  if (stars > 0.0 && h > 0.0) { float fd = smoothstep(0.02, 0.30, h) * stars, mw = dot(d, normalize(vec3(0.55, 0.42, 0.72))); mw = exp(-mw * mw * 16.0); vec3 sc = vec3(0.0);",
        "    sc += star(d, 38.0, 0.88 - 0.03 * mw, 0.115, 1.0) * 5.0 + star(d, 90.0, 0.90 - 0.08 * mw, 0.19, 2.0) * 2.4;",
        this.low ? "" : "    sc += star(d, 170.0, 0.94 - 0.24 * mw, 0.30, 3.0) * 1.1; float ng = vn(d * 5.0) * 0.6 + vn(d * 13.0) * 0.4; sc += mix(vec3(0.10, 0.13, 0.26), vec3(0.20, 0.16, 0.28), vn(d * 3.0 + 7.0)) * mw * smoothstep(0.28, 0.80, ng) * 1.5 * nt;",
        "    c += sc * fd; }",
        // 月亮：球面打光，受光方向由月相決定（mPh：0 新月、PI 滿月）；暗面留一點地照
        "  if (nt > 0.0) { float il = 0.5 - 0.5 * cos(mPh); c += sunCol * nt * (0.25 + 0.75 * il) * (pow(s, 420.0) * 0.30 + pow(s, 60.0) * 0.16 + pow(s, 9.0) * 0.07);",
        "    vec3 R = normalize(cross(M, vec3(0.0, 1.0, 0.0))), Up = cross(R, M); vec2 q = vec2(dot(d, R), dot(d, Up)) / 0.046; float r2 = dot(q, q);",
        "    if (s > 0.5 && r2 < 1.1) { q = vec2(q.x * 0.94 - q.y * 0.34, q.x * 0.34 + q.y * 0.94); vec3 n = vec3(q, sqrt(max(0.0, 1.0 - r2))), l = vec3(sin(mPh), 0.0, -cos(mPh)); float lt = smoothstep(-0.05, 0.22, dot(n, l)), mr = vn(n * 2.1 + 3.0) * 0.65 + vn(n * 5.3 + 9.0) * 0.35, cr = vn(n * 14.0); vec3 al = mix(vec3(0.95, 0.93, 0.86), vec3(0.52, 0.55, 0.62), smoothstep(0.42, 0.66, mr)) * (0.90 + 0.18 * cr) * (0.80 + 0.20 * n.z);",
        "      c = mix(c, al * lt * 1.0 + mix(c, vec3(0.055, 0.075, 0.125), 0.7) * (1.0 - lt), nt * (1.0 - smoothstep(0.94, 1.03, r2))); } }",
        "  gl_FragColor = vec4(c, 1.0);",
        "}"].join("\n")
    }));
    sky.renderOrder = -10; sky.frustumCulled = false; envG.add(sky); this.sky = sky; this.skyU = U; this.anims.push(function (t) { U.uT.value = t; });
    // 雲海：大平面（底色）＋流動貼圖
    var seaT = this.art.cloud ? this.artTex("cloud", 9, 9) : this.tex.cloudSea(); if (!this.art.cloud) seaT.repeat.set(7, 7);
    var seaMat = new THREE.MeshBasicMaterial({ map: seaT, color: L("#ffffff"), fog: true });
    var sea = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800), seaMat);
    sea.rotation.x = -Math.PI / 2; sea.position.y = o.seaY || -30; envG.add(sea); this.seaMat = seaMat;
    this.anims.push(function (t) { seaT.offset.set(t * 0.0015, t * 0.0008); });
    // 多層天空：高空卷雲層（緩慢旋轉的半透明穹頂）
    if (!this.low) {
      var cc = document.createElement("canvas"); cc.width = 1024; cc.height = 256; var cx2 = cc.getContext("2d"), cr = rng(88); cx2.fillStyle = "#000"; cx2.fillRect(0, 0, 1024, 256);   // 不透明黑底＋白雲＝透明度遮罩（iPhone 對近乎透明的像素會存成亂色，加上調色後變成天空中的彩色斑點）
      for (var ci = 0; ci < 260; ci++) { var px = cr() * 1024, py = 30 + Math.pow(cr(), 1.6) * 200, lw = 40 + cr() * 160, g2 = cx2.createRadialGradient(px, py, 0, px, py, lw);
        g2.addColorStop(0, "rgba(255,255,255," + (0.12 + cr() * 0.22) + ")"); g2.addColorStop(1, "rgba(255,255,255,0)"); cx2.save(); cx2.translate(px, py); cx2.scale(1, 0.12 + cr() * 0.1); cx2.translate(-px, -py); cx2.fillStyle = g2; cx2.fillRect(px - lw, py - lw, lw * 2, lw * 2);
        [-1024, 1024].forEach(function (o) { cx2.save(); cx2.translate(o, 0); cx2.fillRect(px - lw, py - lw, lw * 2, lw * 2); cx2.restore(); }); cx2.restore(); }
      var ct = new THREE.CanvasTexture(cc); ct.wrapS = THREE.RepeatWrapping;
      var cirrus = new THREE.Mesh(new THREE.SphereGeometry(660, 48, 12, 0, Math.PI * 2, 0.1, Math.PI * 0.42), new THREE.MeshBasicMaterial({ color: 0xffffff, alphaMap: ct, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false, opacity: 0.9 }));
      cirrus.renderOrder = -9; envG.add(cirrus); this.cirrus = cirrus;
      this.anims.push(function (t) { cirrus.rotation.y = t * 0.004; });
    }
    // 翻湧雲海：用雜訊即時起伏的雲層（頂點位移＋光照），浮島像是從雲裡升起
    if (!this.low) {
      var seg = this.q === "high" || this.q === "ultra" ? 200 : this.phone ? 90 : 130, R0 = 380;
      var sg = new THREE.PlaneGeometry(R0 * 2, R0 * 2, seg, seg); sg.rotateX(-Math.PI / 2);
      var NZ = "float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), f.x), f.y); }" +
        "float fb(vec2 p){ float a = 0.0, m = 0.5; for (int i = 0; i < 4; i++) { a += n2(p) * m; p *= 2.03; m *= 0.5; } return a; }";
      this.seaU = { uTime: { value: 0 }, uLit: { value: L("#ffffff") }, uShade: { value: L("#b9cbe6") }, uSun: { value: new THREE.Vector3(-0.35, 0.8, 0.55) }, uFogC: { value: L("#dcecfb") }, uFogD: { value: 0.0036 }, uOp: { value: 1 } };
      var sea2 = new THREE.Mesh(sg, new THREE.ShaderMaterial({
        uniforms: this.seaU, transparent: true, fog: false,
        vertexShader: "uniform float uTime; varying vec3 vW; varying vec3 vN; varying float vE; varying float vH;" + NZ +
          "float H(vec2 q){ return fb(q * 0.016 + uTime * vec2(0.006, 0.004)) * 11.0 + fb(q * 0.05 - uTime * vec2(0.01, 0.004)) * 3.0; }" +
          "void main(){ vec3 p = position; float h = H(p.xz); p.y += h; float e = 1.5; vN = normalize(vec3(H(p.xz - vec2(e, 0.0)) - H(p.xz + vec2(e, 0.0)), 2.0 * e, H(p.xz - vec2(0.0, e)) - H(p.xz + vec2(0.0, e))));" +
          " vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; vE = length(position.xz) / " + R0.toFixed(1) + "; vH = h / 14.0; gl_Position = projectionMatrix * viewMatrix * w; }",
        fragmentShader: "uniform vec3 uLit; uniform vec3 uShade; uniform vec3 uSun; uniform vec3 uFogC; uniform float uFogD; uniform float uOp; varying vec3 vW; varying vec3 vN; varying float vE; varying float vH;" +
          "void main(){ float l = dot(normalize(vN), normalize(uSun)) * 0.5 + 0.5; vec3 c = mix(uShade, uLit, smoothstep(0.25, 0.95, l) * (0.55 + 0.45 * vH));" +
          " float d = length(vW - cameraPosition); float f = 1.0 - exp(-uFogD * uFogD * d * d); c = mix(c, uFogC, clamp(f, 0.0, 1.0));" +
          " gl_FragColor = vec4(c, uOp * (1.0 - smoothstep(0.7, 1.0, vE))); }"
      }));
      sea2.position.set(0, (o.seaY || -30) + 6, -8); sea2.renderOrder = 0; envG.add(sea2);
      var seaU = this.seaU; this.anims.push(function (t) { seaU.uTime.value = t; });
    }
    // 立體積雲：一團團白色蓬鬆球（雲海表面的雲浪、浮島下方的雲、地平線上的大積雲）
    var nNear = this.low ? 30 : this.phone ? 45 : 110, nFar = this.low ? 10 : this.phone ? 18 : 30;
    var cloudCluster = function (cx, cy, cz, size, flat) {
      var n = 4 + (r() * 4 | 0);
      for (var i = 0; i < n; i++) {
        var a = r() * 6.28, dd = r() * size * 0.9, sc = size * (0.45 + r() * 0.45);
        self.put(self.puff(i % 4), "cloud", (cx + Math.cos(a) * dd) * S, (cy + (i ? r() * size * 0.35 : size * 0.2)) * S, (cz + Math.sin(a) * dd * (flat ? 1 : 0.6)) * S, r() * 6, sc * S, sc * (flat ? 0.45 : 0.7) * S, sc * S, { cast: false, receive: false });
      }
    };
    // 雲：使用從主畫面與參考圖裁出的手繪雲片（3 種），分「浮島下方雲層」與「遠方雲團」兩層；沒有手繪雲時才用立體雲球
    var spr = [this.art.cloudSprite, this.art.cloudSprite2, this.art.cloudSprite3].filter(Boolean).map(function (img, i) { var t = new THREE.Texture(img); t.needsUpdate = true; t.encoding = THREE.sRGBEncoding; var cm0 = self.spriteMat("cloud" + i, "#ffffff", 0.95, t); cm0.fog = false; return cm0; });   // 不吃霧：遠處的雲片會整片變成霧色，像一塊塊橘色／黑色剪影
    if (spr.length) {
      var nLow = this.low ? 30 : this.phone ? 60 : 110, nHi = this.low ? 10 : this.phone ? 22 : 40;
      for (var i = 0; i < nLow; i++) { var a = r() * Math.PI * 2, d = 18 + Math.sqrt(r()) * 150, sc = 20 + r() * 40, cl = new THREE.Sprite(spr[i % spr.length]); cl.position.set(Math.cos(a) * d, (o.seaY || -30) + 4 + r() * 14, Math.sin(a) * d - 8); cl.scale.set(sc * (r() < 0.5 ? -1 : 1), sc * 0.55, 1); envG.add(cl); }
      for (var j = 0; j < nHi; j++) { var a2 = r() * Math.PI * 2, d2 = 140 + r() * 260, sc2 = 50 + r() * 80, c2 = new THREE.Sprite(spr[j % spr.length]); c2.position.set(Math.cos(a2) * d2, -12 + r() * 50, Math.sin(a2) * d2); c2.scale.set(sc2, sc2 * 0.55, 1); envG.add(c2); }
    } else {
      for (var i2 = 0; i2 < nNear; i2++) { var a5 = r() * Math.PI * 2, d5 = 20 + Math.sqrt(r()) * 110; cloudCluster(Math.cos(a5) * d5, (o.seaY || -30) + 3 + r() * 10, Math.sin(a5) * d5 - 8, 5 + r() * 7, true); }
      for (var j2 = 0; j2 < nFar; j2++) { var a6 = r() * Math.PI * 2, d6 = 170 + r() * 170; cloudCluster(Math.cos(a6) * d6, -10 + r() * 45, Math.sin(a6) * d6, 14 + r() * 16, false); }
      var cm = this.spriteMat("cloud", "#ffffff", 0.92, this.tex.cloud());
      for (var k = 0; k < 20; k++) { var a3 = r() * Math.PI * 2, d3 = 60 + r() * 260, sc3 = 18 + r() * 40, cl3 = new THREE.Sprite(cm); cl3.position.set(Math.cos(a3) * d3, -20 + r() * 12, Math.sin(a3) * d3); cl3.scale.set(sc3, sc3 * 0.45, 1); envG.add(cl3); }
    }
    // 360° 手繪地平線：參考圖上緣的天空、遠山、石柱浮島與雲海，繞成一圈（取代程式產生的遠山）
    if (this.art.horizon) {
      var ht = new THREE.Texture(this.art.horizon); ht.needsUpdate = true; ht.encoding = THREE.sRGBEncoding; ht.wrapS = THREE.RepeatWrapping;
      var HR = 640, HH = Math.PI * 2 * HR / 16;                                        // 原圖比例 16:1
      var hz = new THREE.Mesh(new THREE.CylinderGeometry(HR, HR, HH, 96, 1, true), new THREE.MeshBasicMaterial({ map: ht, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false }));
      // 黃昏、夜晚：圖裡的藍天變透明（露出天空本身的漸層，不會有接縫），雲和遠山、石柱島依時段重新上色；白天維持原圖
      var hU = this.horU = { hK: { value: 0 }, hLit: { value: L("#ffffff") }, hShd: { value: L("#ffffff") }, hLand: { value: L("#ffffff") }, hSun: { value: new THREE.Vector3(0, 0, -1) }, hW: { value: 0 } };
      hz.material.onBeforeCompile = function (sh) { Object.assign(sh.uniforms, hU); sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vHp;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvHp = position;");
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vHp; uniform float hK, hW; uniform vec3 hLit, hShd, hLand, hSun;")
          .replace("#include <map_fragment>", "#include <map_fragment>\nif (hK > 0.001) { vec3 t = diffuseColor.rgb; float l = dot(t, vec3(0.25, 0.65, 0.10)), bl = (t.b - t.r) / max(t.b, 0.02), cl = 1.0 - smoothstep(0.22, 0.78, bl), isl = smoothstep(0.02, 0.10, t.g - t.b * 0.92) * (1.0 - smoothstep(0.55, 0.75, l)), mt = (1.0 - smoothstep(0.30, 0.44, l)) * (1.0 - smoothstep(0.80, 0.90, bl)), ld = max(isl, mt); float sw = mix(1.0, 0.62 + 0.55 * smoothstep(-0.4, 1.0, dot(normalize(vHp.xz), normalize(hSun.xz))), hW); vec3 cc = mix(hShd, hLit, smoothstep(0.30, 0.92, l)) * sw, gc = hLand * (0.55 + 1.9 * l) * mix(1.0, sw, 0.5); vec3 rc = mix(cc, gc, ld); float a = max(cl * 0.92, ld * mix(0.72, 0.95, isl)); diffuseColor.rgb = mix(t, rc, hK); diffuseColor.a *= mix(1.0, a, hK); }"); };
      hz.position.y = -6 + HH * 0.27; hz.renderOrder = -8; envG.add(hz); this.horizonMesh = hz;
    }
    // 低空霧帶：浮島之間緩慢飄移的薄霧（空氣透視、層次感）
    if (!this.low && this.art.cloudSprite) {
      var mt = new THREE.Texture(this.art.cloudSprite); mt.needsUpdate = true; mt.encoding = THREE.sRGBEncoding;
      var mm2 = new THREE.MeshBasicMaterial({ map: mt, color: L("#ffffff"), transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide, fog: true }); this.mistMat = mm2;
      var mists = [];
      for (var mi = 0; mi < (this.phone ? 10 : 18); mi++) {
        var ma = r() * 6.28, md = 18 + r() * 60, ms = 26 + r() * 30, mp = new THREE.Mesh(new THREE.PlaneGeometry(ms, ms * 0.68), mm2);
        mp.rotation.x = -Math.PI / 2; mp.rotation.z = r() * 6.28; mp.position.set(Math.cos(ma) * md, -6 - r() * 10, Math.sin(ma) * md - 8); mp.userData.v = 0.3 + r() * 0.4; mp.renderOrder = 1; envG.add(mp); mists.push(mp);
      }
      this.anims.push(function (t, dt) { mists.forEach(function (m) { m.position.x += m.userData.v * (dt || 0.016); if (m.position.x > 90) m.position.x = -90; }); });
    }
    // 遠山（淡藍、受天空顏色影響）
    // 遠山：有稜線起伏、山腳隱入霧中（頂點顏色由上到下變淡）
    var mtnA = new THREE.MeshBasicMaterial({ color: L("#9dbbe6"), fog: false, vertexColors: true }), mtnB = new THREE.MeshBasicMaterial({ color: L("#c3d8f2"), fog: false, vertexColors: true }); this.mtnMats = [mtnA, mtnB];
    var cone = (function () {
      var g = new THREE.ConeGeometry(1, 1, 14, 6), p = g.attributes.position, col = [], rr = rng(61);
      for (var i = 0; i < p.count; i++) {
        var y = p.getY(i) + 0.5, a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + (Math.sin(a * 3 + y * 5) * 0.18 + (rr() - 0.5) * 0.16) * (1 - y);
        p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); var sh = 0.82 + 0.18 * Math.max(0, Math.cos(a - 2.2)) ; var t = 0.78 + 0.22 * y; col.push(t * sh, t * sh, t * (0.9 + 0.1 * sh));
      }
      g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
    })();
    var mtnC = new THREE.MeshBasicMaterial({ color: L("#d6e4f5"), fog: false, vertexColors: true }); this.mtnMats.push(mtnC);
    for (var m2 = 0; m2 < (this.art.horizon ? 0 : 26); m2++) {                                                     // 更遠一層、更淡的山脈剪影
      var a4 = m2 / 26 * Math.PI * 2 + 0.12 + r() * 0.15, d4 = 600 + r() * 60, h4 = 90 + r() * 150, w4 = 70 + r() * 70;
      this.batch.add(cone, mtnC, new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a4) * d4 * S, (-60 + h4 / 2) * S, Math.sin(a4) * d4 * S), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * 3, 0)), new THREE.Vector3(w4 * S, h4 * S, w4 * S)), { cast: false, receive: false });
    }
    for (var m = 0; m < (this.art.horizon ? 0 : 34); m++) {
      var am = m / 34 * Math.PI * 2 + r() * 0.15, dm = 380 + r() * 120, hm = 50 + r() * 120, wm = 40 + r() * 50;
      var mm = new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(am) * dm * S, (-40 + hm / 2) * S, Math.sin(am) * dm * S), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * 3, 0)), new THREE.Vector3(wm * S, hm * S, wm * S));
      this.batch.add(cone, m % 2 ? mtnA : mtnB, mm, { cast: false, receive: false });
    }
    // 漂浮小島（有的帶小瀑布）
    var nI = this.low ? 8 : 18;
    if (o.floatIslands !== true) { for (var qr = 0; qr < nI * 4; qr++) r(); nI = 0; }   // 2026-12-21 使用者要求刪除天空中帶樹的浮島（亂數照樣用掉，後面的景物位置不變）；地圖設 floatIslands: true 才有
    else if (this.art.farIsland) { this.farIslands(nI, r); nI = 0; }   // 有模型：改用浮島模型
    for (var q = 0; q < nI; q++) {
      var ai = r() * Math.PI * 2, di = 75 + r() * 170, yi = 8 + r() * 55, si = 2 + r() * 6;
      this.island({ x: Math.cos(ai) * di, z: Math.sin(ai) * di, r: si, h: yi, rim: 0.4, walk: false, rail: false, depth: si * 2.2, seed: 500 + q, dark: q % 2, falls: q % 3 === 0 && !this.low ? [{ a: ai + Math.PI, w: si * 0.35, len: si * 3 }] : [] });
      this.tree(Math.cos(ai) * di * S, yi * S, Math.sin(ai) * di * S, si * 0.45 * Math.max(1, S * 0.6), q % 3 ? "round" : "cypress");
    }
    // 金色光點：使用者要求移除天空中的彩色斑點（2026-11-29），預設不產生；地圖設 sparkles: true 才有
    if (!this.low && o.sparkles === true) {
      var nP = this.phone ? 260 : 520, pos = new Float32Array(nP * 3);
      for (var p = 0; p < nP; p++) { var ap = r() * Math.PI * 2, dp = r() * 60 * S; pos[p * 3] = Math.cos(ap) * dp; pos[p * 3 + 1] = r() * 20 * Math.max(1, S * 0.5); pos[p * 3 + 2] = (Math.sin(ap) * dp - 8 * S); }
      var pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      var pm = new THREE.PointsMaterial({ map: this.tex.glow(), color: L("#ffe9a6"), size: S > 1 ? 1.4 : 0.5, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 });
      var pts = new THREE.Points(pg, pm); this.live.add(pts); this.sparkMat = pm;
      this.anims.push(function (t) { pts.rotation.y = t * 0.02; pts.position.y = Math.sin(t * 0.4) * 0.4; });
    }
  };

  /** 燈柱光暈（地圖建完後一次產生，時段切換時一起調整亮度） */
  P._lampGlows = function () {
    if (!this.lampPts || !this.lampPts.length) return;
    var THREE = this.THREE, n = this.lampPts.length, pos = new Float32Array(n * 3);
    this.lampPts.forEach(function (p, i) { pos[i * 3] = p[0]; pos[i * 3 + 1] = p[1]; pos[i * 3 + 2] = p[2]; });
    var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.lampMat = new THREE.PointsMaterial({ map: this.tex.glow(), color: this.lin("#9feeff"), size: 2.2, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.35 });
    this.live.add(new THREE.Points(g, this.lampMat));
  };

  /** 時段（白天／黃昏／夜晚）：由 world.js 傳入混合好的設定，這裡負責場景內的天空、雲、發光強度 */
  P.applyTime = function (T) {
    var U = this.skyU, self = this;
    if (U) { U.top.value.copy(T.top); U.mid.value.copy(T.mid); U.hor.value.copy(T.hor); U.sunCol.value.copy(T.sunCol); U.sunDir.value.copy(T.skySun); U.stars.value = T.stars; U.sunSize.value = T.sunSize; if (T.haze != null) U.haze.value = T.haze; U.nt.value = T.night || 0; if (T.moon != null) U.mPh.value = T.moon * 6.28319; if (T.anti) { U.dk.value = T.dusk || 0; U.anti.value.copy(T.anti); } }
    if (this.seaMat) this.seaMat.color.copy(T.sea);
    if (this.mats.cloud) { this.mats.cloud.color.copy(T.cloud); this.mats.cloud.emissive.copy(T.cloud); this.mats.cloud.emissiveIntensity = T.cloudGlow; }
    Object.keys(this.mats).forEach(function (k) { if (k.indexOf("sprcloud") === 0) self.mats[k].color.copy(T.cloud); });
    if (this.mtnMats) { this.mtnMats[0].color.copy(T.mtn).multiplyScalar(0.85); this.mtnMats[1].color.copy(T.mtn); if (this.mtnMats[2]) this.mtnMats[2].color.copy(T.mtn).lerp(T.hor, 0.55); }
    if (this.horU && T.hzLit) { var hq = this.horU; hq.hK.value = Math.min(1, (T.dusk || 0) + (T.night || 0)); hq.hW.value = T.dusk || 0; hq.hLit.value.copy(T.hzLit); hq.hShd.value.copy(T.hzShd); hq.hLand.value.copy(T.hzLand); hq.hSun.value.copy(T.skySun); }
    else if (this.horizonMesh) this.horizonMesh.material.color.copy(T.cloud).multiplyScalar(1 - T.night * 0.3);
    if (this.cirrus) { var co = 0.42 * (T.dusk || 0) + 0.12 * (T.night || 0); this.cirrus.material.color.copy(T.cloud); this.cirrus.material.opacity = co; this.cirrus.visible = co > 0.02; }   // 白天不顯示高空卷雲（使用者：早上天空要乾淨晴朗，卷雲看起來像霧霾）
    if (this.seaU) { this.seaU.uLit.value.copy(T.cloud); this.seaU.uShade.value.copy(T.cloud).lerp(T.mid, 0.45).multiplyScalar(0.8); this.seaU.uSun.value.copy(T.skySun).setY(Math.max(0.25, T.skySun.y)); this.seaU.uFogC.value.copy(T.fog); this.seaU.uFogD.value = T.dens; }
    if (this.fallMat) this.fallMat.color.copy(T.fall);
    if (this.mistMat) this.mistMat.color.copy(T.cloud);
    var g = T.glow; this.glow = g;
    this.glowables.forEach(function (q) {
      if (q.kind === "emissive") q.m.emissiveIntensity = q.base * g;
      else { if (!q.col) q.col = q.m.color.clone(); q.m.color.copy(q.col).multiplyScalar(Math.min(1.6, 0.75 + g * 0.35)); }
    });
    this.glowSprites.forEach(function (q) { q.s.material.opacity = Math.min(1, (q.s.material.userData.base || (q.s.material.userData.base = q.s.material.opacity)) * (0.55 + g * 0.45)); });
    this.lights.forEach(function (l) { l.intensity = l.userData.base * (0.5 + g * 0.5); });
    if (this.lampMat) { this.lampMat.opacity = Math.min(0.95, 0.12 + (g - 1) * 0.5 + 0.2); this.lampMat.size = 1.6 + g * 0.7; }
    if (this.sparkMat) this.sparkMat.opacity = Math.min(1, 0.55 + g * 0.2);
    (this.todHooks || []).forEach(function (f) { f(T); });
  };

  /** 每幀動畫 */
  P.update = function (t, dt, camPos) {
    if (camPos) this._camPos = camPos;                            // 水聲等依鏡頭位置調整
    for (var i = 0; i < this.anims.length; i++) this.anims[i](t, dt);
    var inside = false;                                          // 鏡頭在室內（例如世界樹裡）：外面的地名牌全部隱藏（地名牌不會被牆擋住）
    if (camPos && this.indoors) for (var q = 0; q < this.indoors.length; q++) { var z0 = this.indoors[q]; if (camPos.y > z0.y0 && camPos.y < z0.y1 && Math.hypot(camPos.x - z0.x, camPos.z - z0.z) < z0.r) { inside = true; break; } }
    if (inside !== this._inside) { this._inside = inside; for (var j2 = 0; j2 < this.labels.length; j2++) this.labels[j2].visible = !inside; }
    if (camPos && !inside) for (var j = 0; j < this.labels.length; j++) {   // 地名牌：近看清楚、遠看淡
      var LS = Math.max(1, this.S * 0.4), s = this.labels[j], d = s.position.distanceTo(camPos), k = clamp(1.25 - d / (70 * LS * 1.2), 0.15, 1);
      s.material.opacity = k; var sc = clamp(d / (14 * LS), 1, 2.6) * LS; s.scale.set(6.4 * sc, 2 * sc, 1);
    }
  };
  /** 地圖建完後呼叫：產生欄杆、合併靜態網格 */
  P.finish = function () {
    this.railJobs.forEach(function (f) { f(); }); this.railJobs = []; this.phys.openEdges();
    (this.lateJobs || []).forEach(function (f) { f(); }); this.lateJobs = [];   // 最後才跑（例如把散布的寫實樹葉、灌木合成一個 InstancedMesh）
    this._lampGlows();
    this.grassField();
    this.batchStat = this.batch.stat;   // 只有 ?perf=1／?bstat=1 才有
    this.meshes = (this.phone || this.low) && this.farBuild && !NS.farOff ? this.farBuild(this.batch, this.root) : this.batch.build(this.root, this.phone || this.low);   // 手機：遠近分級（world-far.js）
    var THREE = this.THREE;
    this.meshes.forEach(function (m) { if (m.material.userData.alphaCard) m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: m.material.map, alphaTest: 0.45 }); });
    var tris = 0, verts = 0; this.meshes.forEach(function (m) { var g = m.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; verts += g.attributes.position.count; });
    this.stats = { staticMeshes: this.meshes.length, staticTris: Math.round(tris), materials: Object.keys(this.mats).length, chunkCell: this.meshes.chunkInfo ? this.meshes.chunkInfo.cell : 0, staticVerts: verts, indexed: !!(this.meshes.chunkInfo && this.meshes.chunkInfo.indexed) };
    return this.stats;
  };
  P.dispose = function () {
    var THREE = this.THREE;
    [this.root, this.live].forEach(function (g) { g.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh && o.dispose) o.dispose(); }); });
    if (this.shared) { [this.root, this.live].forEach(function (g) { if (g.parent) g.parent.remove(g); }); return; }   // 串流模組：材質、貼圖、幾何快取是主 ctx 的，不能釋放
    Object.keys(this.mats).forEach(function (k) { this.mats[k].dispose(); }, this);
    Object.keys(this.geos).forEach(function (k) { this.geos[k].dispose(); }, this);
    this.tex.dispose();
  };

  NS.createContext = function (THREE, scene, opt) { return new Ctx(THREE, scene, opt); };
  NS.Ctx = Ctx;
})(window);
