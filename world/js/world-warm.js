/*!
 * MFWorld 材質背景編譯（2027-01-02，B-64 進場時間）：手機第一次進場要編譯 100 多個著色程式，逐一等要 47 秒；改成一次送出、背景編譯，畫面不卡。
 *   做法：編譯交給瀏覽器在背景做（KHR_parallel_shader_compile），還沒好的材質先用同色的簡單材質代替，好了自動換成正式的。
 *   透明、粒子、光暈、自訂著色的東西沒有代替品，好了才出現。之後走進新場地、GM 放新物件，遇到沒編譯過的材質也走同一條路，不再停頓。
 *   範圍：地圖本體（ctx.root、ctx.live）、天空與主角；技能特效等不在裡面的照原本方式。瀏覽器不支援時完全不啟用。
 *   three r128：靠 renderer.renderBufferDirect 攔截、program.getUniforms() 的同一個物件補資料。升級 three 時要重新檢查。
 *   開關：?warm=0
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld; if (!NS || !NS.Ctx) return;
  var P = NS.Ctx.prototype, off = /[?&]warm=0(&|$)/.test(w.location.search);

  P.warmStart = function (renderer, scene, camera) {
    var c = this, T = c.THREE, gl = renderer.getContext(), ext = !off && renderer.capabilities.isWebGL2 && gl.getExtension("KHR_parallel_shader_compile"); if (!ext || c._warm) return;
    var PR = renderer.properties, draw = renderer.renderBufferDirect, wait = new Map(), queue = [], queued = new WeakSet(), PH = new WeakMap(), KIND = {}, t0 = performance.now(), must = new Set(), fr = -1, fn = 0;
    var W = c._warm = { n: 0, ms: 0, late: 0, busy: function () { return wait.size + queue.length > 0; }, left: function () { return wait.size + queue.length; } };

    /* 只送出、不查結果：three 會在建立程式後馬上查，一查就要等它編完 */
    function fake(fn) {
      var gp = gl.getProgramParameter, none = function () { return ""; };
      gl.getProgramInfoLog = none; gl.getShaderInfoLog = none;
      gl.getProgramParameter = function (p, k) { return k === gl.LINK_STATUS ? true : k === gl.ACTIVE_UNIFORMS || k === gl.ACTIVE_ATTRIBUTES ? 0 : gp.call(gl, p, k); };
      try { fn(); } finally { delete gl.getProgramInfoLog; delete gl.getShaderInfoLog; delete gl.getProgramParameter; }
    }
    function mats(o) { return Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; }
    function link(m) { var p = PR.get(m).currentProgram, e; if (!p || p.__mfOk) return null; if (!wait.has(p) && p.getUniforms().seq.length) { p.__mfOk = true; return null; } e = wait.get(p); if (!e) { wait.set(p, e = new Set()); p.__mfWait = true; W.n++; } e.add(m); return p; }
    function compile(list, need) {
      if (!list.length) return; var px = Object.create(scene); px.traverse = function (f) { list.forEach(f); };
      try { fake(function () { renderer.compile(px, camera); }); } catch (e) { w.console.warn("warm", e); }
      list.forEach(function (o) { mats(o).forEach(function (m) { var p = link(m); if (p && need) must.add(p); }); });
    }
    function finish(p) {
      var U = p.getUniforms(), S = wait.get(p); wait.delete(p); must.delete(p); p.__mfWait = false; if (!p.usedTimes) return;                     // usedTimes 0＝等待途中已經被釋放
      if (!gl.getProgramParameter(p.program, gl.LINK_STATUS)) w.console.error("著色程式編譯失敗：" + p.name + " " + gl.getProgramInfoLog(p.program));
      var F = new U.constructor(gl, p.program); U.seq = F.seq; U.map = F.map; p.__mfOk = true;
      S.forEach(function (m) { var q = PR.get(m); if (q.currentProgram === p) q.uniformsList = U.constructor.seqWithValue(U.seq, q.uniforms); });
    }
    function poll() {
      var t = performance.now(), L;
      while (queue.length && wait.size < (W.main ? 8 : 4) && performance.now() - t < 8) { L = queue.splice(0, 4); compile(L, false); }                     // 一次只排幾個：稍後才載好的主角可以插隊
      if (!wait.size) return;
      wait.forEach(function (S, p) { if (performance.now() - t > 6) return; if (!p.usedTimes || gl.getProgramParameter(p.program, ext.COMPLETION_STATUS_KHR)) finish(p); });
      if (!wait.size && !queue.length && !W.ms) W.ms = Math.round(performance.now() - t0);
    }

    /* 代替用的簡單材質：同一種只有一個著色程式，顏色照原本的 */
    function kind(o, vc) { return (o.isInstancedMesh ? o.instanceColor ? "c" : "i" : "m") + (vc ? "v" : ""); }
    function simple(color, vc) { return new T.MeshLambertMaterial({ color: color, vertexColors: vc, side: T.DoubleSide }); }
    function stand(m, o, g) {
      if (m.isShaderMaterial || m.transparent || m.alphaTest > 0 || o.isSkinnedMesh || !o.isMesh || !m.color) return null;
      var a = g.attributes.color, mixv = m.vertexColors && Object.prototype.hasOwnProperty.call(m, "customProgramCacheKey"), vc = !!(m.vertexColors && a && !mixv && !(a.isInterleavedBufferAttribute && !a.normalized)), e = PH.get(m), k = kind(o, vc), q;   // 沒有正規化的頂點色是鋪面座標；自訂著色的地形拿頂點色放岩石／苔蘚比例；都不是顏色
      q = KIND[k]; if (!q || PR.get(q).currentProgram && PR.get(q).currentProgram.__mfWait) return null;
      if (!e) PH.set(m, e = {}); if (!e[k]) { e[k] = simple(m.color, vc); if (mixv) e[k].color.set(0x77704f).convertSRGBToLinear(); else if (m.map) e[k].color.multiplyScalar(0.72); } return e[k];
    }
    function mine(o) { for (; o; o = o.parent) if (o === c.root || o === c.live) return true; return false; }
    renderer.renderBufferDirect = function (cam, sc, g, m, o, grp) {
      var p = PR.get(m).currentProgram, q, f;
      if (p && !p.__mfWait && !p.__mfDrawn && o.material === m && mine(o)) {                       // 編好之後第一次畫還要約 0.02～0.06 秒：每格最多畫 5 種新的，其餘下一格再換
        f = renderer.info.render.frame; if (f !== fr) { fr = f; fn = 0; } if (fn >= 5) { q = stand(m, o, g); if (q) draw.call(renderer, cam, sc, g, q, o, grp); return; } fn++; p.__mfDrawn = true;
      }
      if (p ? p.__mfWait : sc && (o.material === m || Array.isArray(o.material)) && mine(o)) {
        if (!p && !queued.has(m)) { queued.add(m); queue.unshift(one(o, m)); W.late++; }                         // 剛出現在眼前的先編
        q = stand(m, o, g); if (q) draw.call(renderer, cam, sc, g, q, o, grp); return;
      }
      draw.call(renderer, cam, sc, g, m, o, grp);
      if (!p) link(m);
    };
    function one(o, m) { var q = Object.create(o); Object.defineProperty(q, "material", { value: m }); return q; }

    /** 主角換造型時由 world.js 呼叫：主角沒好之前不進場 */
    W.add = function (root) { var L = []; W.main = true; root.traverse(function (o) { if (o.material) L.push(o); }); compile(L, true); };
    /** 可以進場了嗎：全部好了；或天空、主角、代替材質好了而且至少等了 min 毫秒；最多等 max 毫秒 */
    W.ready = function (min, max) { var s = performance.now(); return new Promise(function (ok) { var iv = setInterval(function () { var d = performance.now() - s; if (!W.busy() || (d >= min && !must.size) || d >= max) { clearInterval(iv); W.enter = W.left(); ok(); } }, 30); }); };

    W.must = function () { var a = []; must.forEach(function (p) { a.push(p.name); }); return a; };
    var bg = new T.BoxGeometry(1, 1, 1), bv = bg.clone(), F = []; bv.setAttribute("color", new T.BufferAttribute(new Float32Array(bv.attributes.position.count * 3), 3));
    [["m", 0], ["mv", 1], ["i", 0], ["c", 0]].forEach(function (k) { var m = KIND[k[0]] = simple(0xffffff, !!k[1]), o = k[0][0] === "m" ? new T.Mesh(k[1] ? bv : bg, m) : new T.InstancedMesh(bg, m, 1); if (k[0] === "c") o.setColorAt(0, new T.Color()); F.push(o); });
    var sky = [], A = [], seen = new Set(), sp = new T.Sphere(), cp = camera.position;
    c.live.children.concat(scene.children.filter(function (o) { return o !== c.root && o !== c.live; }), c.root).forEach(function (ch) {
      var world = ch === c.root || c.live.children.indexOf(ch) >= 0; if (!world && ch.name !== "Sky") return;
      ch.traverseVisible(function (o) {                                                          // 現在看不到的先不編，出現時再排隊
        if (!o.material) return; var L = mats(o).filter(function (m) { return !seen.has(m); }); if (!L.length) return; L.forEach(function (m) { seen.add(m); });
        if (ch.name === "Sky") { sky.push(o); return; }
        var d = 0, g = o.geometry; if (g && !o.isSprite) { if (!g.boundingSphere && g.attributes.position && g.attributes.position.count) try { g.computeBoundingSphere(); } catch (e) {} if (g.boundingSphere) { sp.copy(g.boundingSphere).applyMatrix4(o.matrixWorld); d = Math.max(0, sp.center.distanceTo(cp) - sp.radius); } } else d = o.getWorldPosition(new T.Vector3()).distanceTo(cp);
        A.push([d + (o.isSprite || L[0].isShaderMaterial || L[0].transparent ? 60 : 0), o]);
      });
    });
    A.sort(function (a, b) { return a[0] - b[0]; });
    compile(F, true); compile(sky.filter(function (o) { return !mats(o)[0].transparent; }), true); sky.forEach(function (o) { A.unshift([0, o]); }); A.forEach(function (a) { mats(a[1]).forEach(function (m) { if (!queued.has(m)) { queued.add(m); queue.push(one(a[1], m)); } }); });
    setInterval(poll, 30);
  };
  P.warmBusy = function () { return !!(this._warm && this._warm.busy()); };
})(window);
