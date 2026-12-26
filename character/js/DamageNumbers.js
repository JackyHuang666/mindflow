/* DamageNumbers.js — 傷害數字特效（一般、暴擊、MISS、玩家受傷），所有角色共用同一套樣式
 *   var dn = new MFChar.DamageNumbers({ THREE, base: "fx/", low: 手機 });
 *   dn.pop(世界座標, 樣式, 數值, { mate: 隊友 })   樣式：hit 一般、crit 暴擊（後面有爆裂圖示）、miss、hurt 玩家受傷（帶負號）
 *   dn.update(dt)   dn.render(renderer, camera)  → 主畫面畫完後呼叫；全部數字一次繪製
 *   dn.flash(物件)  玩家受傷：身體閃紅兩下
 * 數字事先畫好在 fx/damage-numbers.webp，不在每一格重畫。隊友（mate）只有縮小半透明的數字，沒有爆裂圖示。
 * 上限：電腦 40 個數字／6 個爆裂圖示，手機 20／3；超過時先收掉隊友最舊的。 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, AW = 1024, AH = 512, EM = 64;
  var G = {"n0":[4,4,69,88,46.5],"n1":[77,4,51,88,29],"n2":[132,4,62,88,39.3],"n3":[198,4,61,88,39],"n4":[263,4,62,88,39.6],"n5":[329,4,62,88,39.1],"n6":[395,4,65,88,42.4],"n7":[464,4,57,88,34.5],"n8":[525,4,65,88,42.2],"n9":[594,4,65,88,42.4],"c0":[4,98,69,88,46.5],"c1":[77,98,51,88,29],"c2":[132,98,62,88,39.3],"c3":[198,98,61,88,39],"c4":[263,98,62,88,39.6],"c5":[329,98,62,88,39.1],"c6":[395,98,65,88,42.4],"c7":[464,98,57,88,34.5],"c8":[525,98,65,88,42.2],"c9":[594,98,65,88,42.4],"h0":[4,192,69,88,46.5],"h1":[77,192,51,88,29],"h2":[132,192,62,88,39.3],"h3":[198,192,61,88,39],"h4":[263,192,62,88,39.6],"h5":[329,192,62,88,39.1],"h6":[395,192,65,88,42.4],"h7":[464,192,57,88,34.5],"h8":[525,192,65,88,42.2],"h9":[594,192,65,88,42.4],"h-":[663,192,58,88,35.4],"xMISS":[4,286,186,88,163],"icon":[420,286,200,150,0]};      // 圖集位置：[x, y, 寬, 高, 字距]（字身大小 64）
  var ST = { hit: { k: "n", z: 38, life: 0.95 }, crit: { k: "c", z: 46, life: 1.05 }, miss: { k: "x", z: 32, life: 0.95 }, hurt: { k: "h", z: 40, life: 0.95 } };

  function DamageNumbers(o) {
    var T = this.T = o.THREE, self = this; this.low = !!o.low; this.max = this.low ? 20 : 40; this.maxIcon = this.low ? 3 : 6;
    this.on = true; this.list = []; this.fl = []; this.size = 1; this.shown = 0;
    var Q = this.Q = this.max * 6, geo = this.geo = new T.BufferGeometry(), idx = new Uint16Array(Q * 6), i;
    for (i = 0; i < Q; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    function at(n, s) { var a = new T.BufferAttribute(new Float32Array(Q * 4 * s), s); a.setUsage(T.DynamicDrawUsage); geo.setAttribute(n, a); return a; }
    this.aP = at("position", 3); this.aO = at("off", 2); this.aU = at("uv", 2); this.aA = at("al", 1); geo.setIndex(new T.BufferAttribute(idx, 1)); geo.setDrawRange(0, 0);
    this.uni = { map: { value: null }, res: { value: new T.Vector2(1, 1) } };
    var mesh = this.mesh = new T.Mesh(geo, new T.ShaderMaterial({ uniforms: this.uni, side: T.DoubleSide, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
      vertexShader: "attribute vec2 off;attribute float al;uniform vec2 res;varying vec2 vU;varying float vA;void main(){vU=uv;vA=al;vec4 p=projectionMatrix*viewMatrix*vec4(position,1.0);p.xy+=off/res*2.0*p.w;gl_Position=p;}",
      fragmentShader: "uniform sampler2D map;varying vec2 vU;varying float vA;void main(){gl_FragColor=texture2D(map,vU)*vA;}" }));
    mesh.frustumCulled = false; this.scene = new T.Scene(); this.scene.add(mesh);
    var tex = new T.TextureLoader().load((o.base || "fx/") + "damage-numbers.webp?v=1", function () { self.ready = true; }); tex.premultiplyAlpha = true; tex.flipY = false; tex.anisotropy = 1; this.uni.map.value = tex;
  }
  var P = DamageNumbers.prototype;

  P.pop = function (pos, style, value, op) {
    if (!this.on) return; var S = ST[style] || ST.hit, L = this.list, mate = !!(op && op.mate), i, n = 0, ic = 0;
    if (L.length >= this.max) { for (i = 0; i < L.length && !L[i].mate; i++); L.splice(i < L.length ? i : 0, 1); }
    for (i = 0; i < L.length; i++) { if (L[i].icon) ic++; if (L[i].t < 0.35 && Math.abs(L[i].x - pos.x) + Math.abs(L[i].z - pos.z) < 0.5) n++; }
    n = Math.min(n, 4);                                          // 短時間打中同一個目標：往上錯開，不疊在一起
    var g = style === "miss" ? ["xMISS"] : String(value).split("").map(function (c) { return S.k + c; }).filter(function (k) { return G[k]; });
    var wd = 0; g.forEach(function (k) { wd += G[k][4] * 1.06; });
    L.push({ x: pos.x, y: pos.y, z: pos.z, t: 0, S: S, st: style, g: g, w: wd, mate: mate, icon: style === "crit" && !mate && ic < this.maxIcon, up: n * 30, side: n ? (n % 2 ? 14 : -14) : 0 });
  };

  P.quad = function (q, n, cx, cy, wd, hg, key, a, sk) {
    var r = G[key], P0 = this.aP.array, O = this.aO.array, U = this.aU.array, A = this.aA.array, i;
    for (i = 0; i < 4; i++) {
      var v = q * 4 + i, sx = i & 1, sy = i >> 1, oy = cy + (0.5 - sy) * hg;
      P0[v * 3] = n.x; P0[v * 3 + 1] = n.y; P0[v * 3 + 2] = n.z; O[v * 2] = cx + (sx - 0.5) * wd + (sk ? (0.5 - sy) * hg * sk : 0); O[v * 2 + 1] = oy;
      U[v * 2] = (r[0] + sx * r[2]) / AW; U[v * 2 + 1] = (r[1] + sy * r[3]) / AH; A[v] = a;
    }
  };
  P.update = function (dt) {
    var L = this.list, i, j, q = 0, K = this.size;
    for (i = L.length - 1; i >= 0; i--) { L[i].t += dt; if (L[i].t > L[i].S.life) L.splice(i, 1); }
    this.updateFlash(dt);
    for (i = 0; i < L.length; i++) {
      var n = L[i], t = n.t, S = n.S, a = Math.min(1, (S.life - t) / 0.25) * (n.mate ? 0.55 : 1), p = t < 0.07 ? 1.45 - t / 0.07 * 0.5 : t < 0.13 ? 0.95 + (t - 0.07) / 0.06 * 0.05 : 1;
      var z = S.z * K * (n.mate ? 0.62 : 1) * p, u = z / EM, x = n.side * K, y = (n.up + (t < 0.16 ? 0 : (t - 0.16) * 28)) * K, sk = 0;
      if (n.st === "miss") { x += Math.min(1, t * 5) * 26 * K; y = n.up * K; sk = 0.2; }
      if (n.st === "hurt") { x += (12 + t * 34) * K; y = (n.up + Math.sin(Math.min(1, t / 0.5) * 1.57) * 22 - Math.max(0, t - 0.5) * 70) * K; }
      if (n.icon && q < this.Q) { var iw = n.w * u + z * 1.5; this.quad(q++, n, x, y, iw, iw * 0.75, "icon", a); }
      var cx = x - n.w * u / 2;
      for (j = 0; j < n.g.length && q < this.Q; j++) { var r = G[n.g[j]], ad = r[4] * u * 1.06; this.quad(q++, n, cx + ad / 2, y + 0.02 * z, r[2] * u, r[3] * u, n.g[j], a, sk); cx += ad; }
    }
    this.shown = q; this.geo.setDrawRange(0, q * 6);
    if (q) { var self = this; ["aP", "aO", "aU", "aA"].forEach(function (k) { var b = self[k]; b.updateRange.offset = 0; b.updateRange.count = q * 4 * b.itemSize; b.needsUpdate = true; }); }
  };
  P.render = function (R, cam) {
    if (!this.shown || !this.ready) return;
    var c = R.domElement; this.uni.res.value.set(c.clientWidth || 1, c.clientHeight || 1); this.size = Math.max(0.78, Math.min(1.1, (c.clientHeight || 800) / 800));
    var ac = R.autoClear, ar = R.info.autoReset; R.autoClear = false; R.info.autoReset = false;      // 疊在畫面上，不清掉已經畫好的
    R.render(this.scene, cam); R.autoClear = ac; R.info.autoReset = ar;
  };

  /** 玩家受傷：身體閃紅兩下（改材質的自發光，結束後還原） */
  P.flash = function (ob) {
    if (!ob || !this.on) return; var F = this.fl[0];
    if (F && F.ob === ob) { F.t = 0; return; } if (F) this.endFlash();
    var ms = []; ob.traverse(function (q) { if (q.isMesh && q.visible) (Array.isArray(q.material) ? q.material : [q.material]).forEach(function (m) { if (m && m.emissive && !ms.some(function (e) { return e.m === m; })) ms.push({ m: m, c: m.emissive.clone(), i: m.emissiveIntensity, map: m.emissiveMap }); }); });
    ms = ms.filter(function (e) { return !e.map; });             // 有自發光貼圖的（燈、眼飾）不動
    this.fl.push({ ob: ob, ms: ms, t: 0 });
  };
  P.endFlash = function () { var F = this.fl.pop(); if (F) F.ms.forEach(function (e) { e.m.emissive.copy(e.c); e.m.emissiveIntensity = e.i; }); };
  P.updateFlash = function (dt) {
    var F = this.fl[0]; if (!F) return; F.t += dt; if (F.t > 0.32) { this.endFlash(); return; }
    var on = F.t < 0.11 || F.t > 0.2; F.ms.forEach(function (e) { if (on) { e.m.emissive.setRGB(0.75, 0.05, 0.07); e.m.emissiveIntensity = 1; } else { e.m.emissive.copy(e.c); e.m.emissiveIntensity = e.i; } });
  };

  /** 10 人同時暴擊壓力測試：依序量「關閉特效」「正式設定（自己 1 人完整、隊友 9 人簡化）」「10 人全部完整版」
   *  o：{ spot(): 出現位置, now(): 畫面時間（毫秒）, step(文字), done(結果陣列) }；每人每 0.25 秒一次暴擊＝每秒 40 次 */
  P.stress = function (o) {
    if (this.st) return false; this.list.length = 0;
    this.st = { o: o, i: 0, t: 0, acc: 0, k: 0, ms: [], cost: 0, out: [], W: 1, D: 5, M: [["關閉特效", 0], ["正式設定", 1], ["10 人都用完整特效", 2]] }; o.step(this.st.M[0][0], 1, 3); return true;
  };
  P.stressStep = function (raw, cost) {                          // raw：這一格的實際秒數；cost：上一格花在傷害數字上的毫秒
    var s = this.st; if (!s) return; var m = s.M[s.i][1]; s.t += raw; s.acc += raw;
    if (m) while (s.acc >= 0.025) { s.acc -= 0.025; var who = s.k++ % 10; this.pop(s.o.spot(who), "crit", 40 + (s.k * 7) % 60, { mate: m === 1 && who > 0 }); }
    if (s.t > s.W) { s.ms.push(raw * 1000); s.cost += cost || 0; }
    if (s.t < s.W + s.D) return;
    var a = s.ms.slice().sort(function (x, y) { return x - y; }), sum = 0; a.forEach(function (x) { sum += x; });
    s.out.push({ name: s.M[s.i][0], fps: Math.round(1000 * a.length / sum), slow: Math.round(a[Math.floor(a.length * 0.95)] || 0), cost: s.cost / a.length });
    s.t = s.acc = s.cost = 0; s.ms = []; s.i++; this.list.length = 0;
    if (s.i >= s.M.length) { this.st = null; s.o.done(s.out); } else s.o.step(s.M[s.i][0], s.i + 1, s.M.length);
  };
  NS.DamageNumbers = DamageNumbers;
})(window);
