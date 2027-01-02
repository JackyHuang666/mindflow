/*!
 * MFWorld 合批第二版（2027-01-02）：減少重複繪製，不改外觀、不減面，進場後不增加工作
 *   第一版（資料貼圖）進場後才建立、要多編譯一百多個著色器、每格重傳資料，反而卡頓（BUG_LOG B-BT1）。這一版的三條規則：
 *   1. 載入畫面期間一次做完，進場後不再建立。
 *   2. 網格一律用原本的材質畫：頂點先換算到同一個座標再接起來，不產生新的著色器。
 *   3. 穩定後不重傳資料。只有光點的亮度每格上傳一小段（74 個光點約 1 KB）。
 *   網格：先試跑幾個時間點，看誰會動。不動的接到世界座標；整組一起轉的（螺旋光梯的踏板）接到會轉的那個群組底下，跟著轉。
 *   光點、雲霧（Sprite）：同一張圖、同一種混色的用一次實例繪製；一般半透明的依遠近排序，順序有變才重傳。
 *   原本的物件留在場景（碰撞、點選、動畫照常），只是不再自己畫：o.__mfb 有值＝已合併。之後被移動、隱藏、換材質的會自動退出，改回自己畫。
 *   不合併：會變形或各自會動的、已經是批次的、自訂著色會讀物件自己座標的、彼此重疊的半透明網格、進場後才出現的。不想被合併的設 userData.nobatch = true。
 *   three r128、WebGL2。用法：載入時 ctx.mergeLive(renderer, scene, camera)，每格 ctx._batch.tick()；關閉 ?batch=0
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld; if (!NS || !NS.Ctx) return;
  var off = /[?&]batch=0(&|$)/.test(w.location.search), TRI = 6000, CELL = 130, TIMES = [0, 0.41, 1.37, 3.1, 7.9];   // TRI：單一零件面數上限；CELL：靜止的東西每 130 公尺一格，太遠的不接在一起（鏡頭外的才能略過）

  NS.Ctx.prototype.mergeLive = function (renderer, scene, camera) {
    var c = this, T = c.THREE; if (off || c._batch || !c.live || !renderer.capabilities.isWebGL2) return null;
    var O3 = T.Object3D.prototype, M0 = T.Material.prototype, drawing = false, peek = false, B = [], SB = [], frame = 0, ids = new WeakMap(), idn = 0, t0 = performance.now(), nOut = 0;
    var root = new T.Group(); root.name = "LiveBatch"; root.matrixAutoUpdate = false; c.live.add(root);
    function uid(x) { if (!x) return 0; var i = ids.get(x); if (!i) ids.set(x, i = ++idn); return i; }
    /* 合併掉的物件：畫面繪製時當作不在鏡頭的圖層裡，其他時候（點選）照常 */
    var none = function () {}, HID = { mask: 1, mfb: true, test: function () { return !drawing; }, set: none, enable: none, disable: none, toggle: none };
    function cover(o, b) { o.__mfb = b; o.layers = HID; } function free(o) { o.__mfb = null; if (o.layers.mfb) o.layers = new T.Layers(); }

    /* ---------- 材質：哪些可以當成同一種 ---------- */
    var LIB = { MeshBasicMaterial: "basic", MeshLambertMaterial: "lambert", MeshPhongMaterial: "phong", MeshStandardMaterial: "standard", MeshPhysicalMaterial: "physical" }, INFO = new Map(), SKIP = /^(uuid|id|name|version|userData|onBeforeCompile|customProgramCacheKey|_listeners|type)$/;
    function val(x) { return x == null ? "0" : typeof x === "object" ? (x.isTexture || x.isRenderTarget ? "t" + uid(x) : x.toArray ? x.toArray().join("/") : "o" + uid(x)) : typeof x === "function" ? "" : String(x); }
    function vals(m) { var s = "", k; for (k in m) if (!SKIP.test(k)) s += val(m[k]) + ";"; return s; }
    /** 自訂著色：頂點著色器加進去的程式，只准用世界座標（modelMatrix × 位置），不然換算座標後畫面會變；回傳 null＝不能合併 */
    function info(m) {
      var e = INFO.get(m); if (e) return e; e = { ok: true, key: "m" + uid(m) }; INFO.set(m, e);
      var ob = m.onBeforeCompile; if (ob === M0.onBeforeCompile) { if (!Object.prototype.hasOwnProperty.call(m, "customProgramCacheKey")) e.plain = true; return e; }
      try {
        var lib = T.ShaderLib[LIB[m.type]], sh = { uniforms: Object.assign({}, lib.uniforms), vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader, defines: {} }; ob.call(m, sh, renderer);
        var base = new Set(lib.vertexShader.split("\n").map(function (x) { return x.trim(); })), add = sh.vertexShader.split("\n").map(function (x) { return x.trim(); }).filter(function (x) { return x && !base.has(x); }).join("\n");
        add = add.replace(/\/\/[^\n]*/g, "").replace(/#include\s*<[^>]*>/g, "").replace(/#ifdef USE_INSTANCING[\s\S]*?(#else|#endif)/g, "").replace(/modelMatrix\s*\*\s*vec4\(\s*(position|transformed)\s*,\s*1\.0*\s*\)/g, "W").replace(/mat3\(\s*modelMatrix\s*\)\s*\*\s*(objectNormal|normal|transformedNormal)\b/g, "N");
        e.ok = !/\b(position|normal|transformed|objectNormal|modelMatrix|modelViewMatrix|normalMatrix|transformedNormal)\b/.test(add);
      } catch (x) { e.ok = false; }
      return e;
    }
    function able(o) {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.userData.batch || o.children.length || Array.isArray(o.material) || !o.material || o.customDepthMaterial || o.customDistanceMaterial || o.onBeforeRender !== O3.onBeforeRender || o.onAfterRender !== O3.onAfterRender || !o.frustumCulled && !o.geometry) return false;
      var m = o.material, g = o.geometry, p = g && g.attributes && g.attributes.position, k, a; if (!LIB[m.type] || m.stencilWrite || m.wireframe || !m.visible || m.skinning || m.morphTargets || (m.clippingPlanes && m.clippingPlanes.length) || m.displacementMap || (m.normalMap && m.normalMapType === T.ObjectSpaceNormalMap)) return false;
            if (!p || p.itemSize !== 3 || g.morphAttributes.position || g.drawRange.start || g.drawRange.count !== Infinity || (g.index ? g.index.count : p.count) / 3 > TRI) return false;
      for (k in g.attributes) { a = g.attributes[k]; if (a.isInstancedBufferAttribute || !(a.isInterleavedBufferAttribute ? a.data.array : a.array) || !(a.isInterleavedBufferAttribute ? a.data.array : a.array).length || a.usage === T.DynamicDrawUsage) return false; } if (g.index && !(g.index.array && g.index.array.length)) return false;
      return info(m).ok;
    }

    /* ---------- 試跑：找出會動、會變的 ---------- */
    var NODES = [], L = [], SP = [];
    (function walk(o, seen) {
      if (o === root || o.userData.nobatch || o.parent === scene && (o.name === "Sky" || o.isCamera || o.isLight)) return; seen = seen && o.visible; if (o !== scene) NODES.push(o);
      if (seen && o.isSprite) SP.push(o); else if (seen && able(o)) L.push(o);
      for (var j = 0; j < o.children.length; j++) walk(o.children[j], seen);
    })(scene, true);
    var mats = new Set(L.map(function (o) { return o.material; })), geos = new Map(); L.forEach(function (o) { geos.set(o, o.geometry); });
    function snap(first) {
      NODES.forEach(function (o) { if (o.matrixAutoUpdate) o.updateMatrix(); var e = o.matrix.elements, q = o.__mfs, i; if (first) { o.__mfs = { e: Float32Array.from(e), v: o.visible }; return; } if (q.mv) return; for (i = 0; i < 16; i++) if (q.e[i] !== Math.fround(e[i])) { q.mv = true; break; } if (q.v !== o.visible) q.bk = true; });
      mats.forEach(function (m) { var s = vals(m), f = info(m); if (first) f.v0 = s; else if (f.v0 !== s) f.chg = true; });
    }
    TIMES.forEach(function (t, i) { c.update(t, 0.016, camera.position); snap(i === 0); }); c.update(0, 0.016, camera.position); scene.updateMatrixWorld();

    /* ---------- 網格 ---------- */
    var G = new Map(), inv = new T.Matrix4(), rel = new T.Matrix4(), n3 = new T.Matrix3(), v = new T.Vector3(), sp = new T.Sphere();
    L.forEach(function (o) {
      if (geos.get(o) !== o.geometry) return; var f = o, ch = [], q, m = o.material, e = info(m), g = o.geometry, k, at;
      for (; f !== scene && !f.__mfs.mv; f = f.parent) { if (f.__mfs.bk || !f.visible) return; ch.push(f); }          // f＝跟著動的群組；都不動就是整個世界
      if (f === o) return; if (!g.boundingSphere) g.computeBoundingSphere(); sp.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
      k = (e.plain && !e.chg ? m.type + e.v0 : e.key) + "|" + (o.castShadow ? 1 : 0) + (o.receiveShadow ? 1 : 0) + o.renderOrder + (o.frustumCulled ? "" : "f") + "|" + uid(f) + (f === scene && (g.index ? g.index.count : g.attributes.position.count) > 1200 ? "|" + Math.floor(sp.center.x / CELL) + "," + Math.floor(sp.center.z / CELL) : "");
      for (at in g.attributes) k += "|" + at + g.attributes[at].itemSize;
      rel.copy(inv.copy(f.matrixWorld).invert()).multiply(o.matrixWorld); if (!(rel.determinant() > 0)) return;
      q = G.get(k); if (!q) G.set(k, q = { f: f, m: [] }); if (m.transparent && m.blending !== T.AdditiveBlending && q.m.some(function (r) { return r.s.intersectsSphere(sp); })) return;      // 一般半透明要依遠近排序：只接彼此沒有碰到的（例如各處的瀑布）；加亮混色沒有先後
      q.m.push({ o: o, g: g, mt: m, ch: ch, r: rel.clone(), s: sp.clone() });
    });
    G.forEach(function (q) { if (q.m.length > 1) build(q); });
    function build(q) {
      var R = q.m, A = R[0].g.attributes, names = Object.keys(A), nv = 0, ni = 0, out = {}, ix, vo = 0, io = 0, g = new T.BufferGeometry();
      R.forEach(function (r) { nv += r.g.attributes.position.count; ni += r.g.index ? r.g.index.count : r.g.attributes.position.count; });
      names.forEach(function (k) { out[k] = new Float32Array(nv * A[k].itemSize); }); ix = new (nv > 65535 ? Uint32Array : Uint16Array)(ni);
      R.forEach(function (r) {
        var cn = r.g.attributes.position.count, j; n3.getNormalMatrix(r.r);
        names.forEach(function (k) {
          var a = r.g.attributes[k], s = a.itemSize, t = out[k], p = vo * s, z = a.normalized && !a.isInterleavedBufferAttribute ? 1 / ({ Int8Array: 127, Uint8Array: 255, Uint8ClampedArray: 255, Int16Array: 32767, Uint16Array: 65535 }[a.array.constructor.name] || 1) : 1;
          for (j = 0; j < cn; j++, p += s) {
            if (k === "position") { v.set(a.getX(j) * z, a.getY(j) * z, a.getZ(j) * z).applyMatrix4(r.r); t[p] = v.x; t[p + 1] = v.y; t[p + 2] = v.z; } else if (k === "normal") { v.set(a.getX(j) * z, a.getY(j) * z, a.getZ(j) * z).applyMatrix3(n3).normalize(); t[p] = v.x; t[p + 1] = v.y; t[p + 2] = v.z; }
            else { t[p] = a.getX(j) * z; if (s > 1) t[p + 1] = a.getY(j) * z; if (s > 2) t[p + 2] = a.getZ(j) * z; if (s > 3) t[p + 3] = a.getW(j) * z; }
          }
        });
        r.i = io; if (r.g.index) for (j = 0; j < r.g.index.count; j++) ix[io++] = r.g.index.getX(j) + vo; else for (j = 0; j < cn; j++) ix[io++] = vo + j; r.n = io - r.i; vo += cn;
      });
      names.forEach(function (k) { g.setAttribute(k, new T.BufferAttribute(out[k], A[k].itemSize)); if (NS.dropArray && c.phone) g.attributes[k].onUpload(NS.dropArray); }); g.setIndex(new T.BufferAttribute(ix, 1)); g.computeBoundingSphere();
      var o0 = R[0].o, b = { m: R, left: R.length, ix0: null, mesh: new T.Mesh(g, o0.material), ix: ix }, M = b.mesh; M.name = "batch"; M.castShadow = o0.castShadow; M.receiveShadow = o0.receiveShadow; M.renderOrder = o0.renderOrder; M.frustumCulled = o0.frustumCulled; M.raycast = none; M.userData.batch = true; M.matrixAutoUpdate = false;
      (q.f === scene ? root : q.f).add(M); M.updateMatrixWorld(true); R.forEach(function (r) { r.vis = true; r.hit = 0; r.sg = r.g.index ? r.g.index.version : 0; cover(r.o, b); }); B.push(b);
    }
    /* 監看：看得見嗎、有沒有被移動（每格，只比對沒動過的節點）；材質、形狀（每 15 格輪流） */
    var WN = new Set(); B.forEach(function (b) { b.m.forEach(function (r) { r.ch.forEach(function (n) { WN.add(n); }); }); }); WN = Array.from(WN); NODES.forEach(function (o) { if (WN.indexOf(o) < 0) delete o.__mfs; });
    function shown(o) { for (; o; o = o.parent) { if (o === scene) return true; if (!o.visible) return false; } return false; }
    function up(o) { if (o.__bf === frame) return o.__bv; var p = o.parent, r = o.visible && (p ? up(p) : o === scene); o.__bf = frame; o.__bv = r; return r; }
    function redo(b) {      // 有零件退出或隱藏：重排索引，只在有變化時上傳一次
      var g = b.mesh.geometry, n = 0; if (!b.ix0) b.ix0 = b.ix.slice(); b.m.forEach(function (r) { if (r.vis && !r.gone) { b.ix.set(b.ix0.subarray(r.i, r.i + r.n), n); n += r.n; } }); g.index.needsUpdate = true; g.setDrawRange(0, n); b.mesh.visible = n > 0;
    }
    function quit(b, r) { r.gone = true; b.left--; free(r.o); nOut++; b.dirty = true; }
    function watch() {
      var i, j, n, e, q, moved = null;
      for (i = 0; i < WN.length; i++) { n = WN[i]; e = n.matrix.elements; q = n.__mfs.e; if (q[12] !== Math.fround(e[12]) || q[13] !== Math.fround(e[13]) || q[14] !== Math.fround(e[14]) || q[0] !== Math.fround(e[0]) || q[5] !== Math.fround(e[5]) || q[10] !== Math.fround(e[10]) || q[2] !== Math.fround(e[2]) || q[8] !== Math.fround(e[8]) || q[1] !== Math.fround(e[1])) { (moved || (moved = new Set())).add(n); q.set(e); } }
      for (i = 0; i < B.length; i++) {
        var b = B[i], deep = (frame + i) % 15 === 0, m0 = b.mesh.material;
        for (j = 0; j < b.m.length; j++) {
          var r = b.m[j], o = r.o; if (r.gone) continue; var s = up(o);
          if (s !== r.vis) { r.vis = s; b.dirty = true; if (++r.hit > 6) { quit(b, r); continue; } }                       // 常常開關的：讓它自己畫
          if (moved && r.ch.some(function (x) { return moved.has(x); })) { quit(b, r); continue; }
          if (deep && (o.material !== r.mt || o.geometry !== r.g || (r.g.index ? r.g.index.version : 0) !== r.sg || (r.mt !== m0 && differ(r.mt, m0)))) quit(b, r);
        }
        if (b.dirty) { b.dirty = false; redo(b); }
      }
    }
    function differ(a, b) { return a.opacity !== b.opacity || a.map !== b.map || a.visible !== b.visible || (a.color && !a.color.equals(b.color)) || (a.emissive && (!a.emissive.equals(b.emissive) || a.emissiveIntensity !== b.emissiveIntensity)) || a.envMap !== b.envMap || a.envMapIntensity !== b.envMapIntensity || a.roughness !== b.roughness || a.metalness !== b.metalness || a.onBeforeCompile !== b.onBeforeCompile; }

    /* ---------- 光點、雲霧 ---------- */
    var SV = "attribute vec4 a0; attribute vec4 a1; attribute vec4 a2;\nuniform mat3 uvT; varying vec2 vUv; varying vec4 vC;\n#include <common>\n#include <fog_pars_vertex>\nvoid main(){ vC = a2; vUv = (uvT * vec3(uv, 1.0)).xy; vec4 mvPosition = viewMatrix * vec4(a0.xyz, 1.0); vec2 al = (position.xy - (a1.zw - vec2(0.5))) * a1.xy; float c0 = cos(a0.w), s0 = sin(a0.w); mvPosition.xy += vec2(c0 * al.x - s0 * al.y, s0 * al.x + c0 * al.y); gl_Position = projectionMatrix * mvPosition; if (a2.w <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);\n#include <fog_vertex>\n}",
      SF = "uniform sampler2D map; uniform float enc; varying vec2 vUv; varying vec4 vC;\n#include <common>\n#include <fog_pars_fragment>\nvoid main(){ vec4 q = texture2D(map, vUv); if (enc > 0.5) q = sRGBToLinear(q); q *= vC; gl_FragColor = q;\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n#include <fog_fragment>\n}";
    (function () {
      var K = new Map(); SP.forEach(function (o) { var m = o.material; if (!m || !m.isSpriteMaterial || !m.map || !m.map.image || m.alphaMap || m.alphaTest || m.onBeforeCompile !== M0.onBeforeCompile || m.sizeAttenuation === false || o.onBeforeRender !== O3.onBeforeRender) return;
        var k = [uid(m.map), m.blending, m.depthTest, m.depthWrite, m.fog, m.toneMapped, m.premultipliedAlpha, o.renderOrder].join(); (K.get(k) || K.set(k, []).get(k)).push(o); });
      K.forEach(function (Q) {
        if (Q.length < 2) return; var m = Q[0].material, n = Q.length, u = T.UniformsUtils.merge([T.UniformsLib.fog, {}]); u.map = { value: m.map }; u.enc = { value: 0 }; u.uvT = { value: new T.Matrix3() };
        var mt = new T.ShaderMaterial({ uniforms: u, vertexShader: SV, fragmentShader: SF, transparent: true, blending: m.blending, depthTest: m.depthTest, depthWrite: m.depthWrite, fog: m.fog, toneMapped: m.toneMapped, side: T.DoubleSide }); mt.premultipliedAlpha = m.premultipliedAlpha; mt.extensions.derivatives = false;
        var g = new T.InstancedBufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3)); g.setAttribute("uv", new T.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.boundingSphere = new T.Sphere(new T.Vector3(), 1e6); g.instanceCount = n;
        ["a0", "a1", "a2"].forEach(function (k) { var a = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.usage = T.DynamicDrawUsage; g.setAttribute(k, a); });
        var me = new T.Mesh(g, mt); me.name = "batch-sprite"; me.frustumCulled = false; me.matrixAutoUpdate = false; me.updateMatrixWorld = none; me.raycast = none; me.renderOrder = Q[0].renderOrder; me.userData.batch = true; root.add(me);
        var s = { L: Q.map(function (o, i) { return { o: o, m: o.material, d: 0, i: i }; }), me: me, u: u, map: m.map, sort: m.blending !== T.AdditiveBlending, A: g.attributes }; Q.forEach(function (o) { cover(o, s); }); SB.push(s);
      });
    })();
    function put(a, i, x, y, z, q) { var t = a.array; if (t[i] !== Math.fround(x) || t[i + 1] !== Math.fround(y) || t[i + 2] !== Math.fround(z) || t[i + 3] !== Math.fround(q)) { t[i] = x; t[i + 1] = y; t[i + 2] = z; t[i + 3] = q; a.needsUpdate = true; } }
    function sprites(s, cam) {
      var ce = cam.matrixWorld.elements, L = s.L, i, r, e, m, d = 0, n = 0, ok = true;
      for (i = L.length - 1; i >= 0; i--) { r = L[i]; if (r.o.material !== r.m || r.m.map !== s.map) { free(r.o); L.splice(i, 1); nOut++; s.me.geometry.instanceCount = L.length; } }
      for (i = 0; i < L.length; i++) { r = L[i]; e = r.o.matrixWorld.elements; r.v = up(r.o) && r.m.visible && r.m.opacity > 0; r.d = -((e[12] - ce[12]) * ce[8] + (e[13] - ce[13]) * ce[9] + (e[14] - ce[14]) * ce[10]); if (r.v) { d += r.d; n++; } if (i && L[i - 1].d < r.d - 0.01) ok = false; }
      s.me.visible = n > 0; if (!n) return; if (s.sort && !ok) L.sort(function (a, b) { return b.d - a.d; });
      for (i = 0; i < L.length; i++) { r = L[i]; m = r.m; e = r.o.matrixWorld.elements; put(s.A.a0, i * 4, e[12], e[13], e[14], m.rotation); put(s.A.a1, i * 4, Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), r.o.center.x, r.o.center.y); put(s.A.a2, i * 4, m.color.r, m.color.g, m.color.b, r.v ? m.opacity : 0); }
      if (s.map.matrixAutoUpdate) s.map.updateMatrix(); s.u.uvT.value.copy(s.map.matrix); s.u.enc.value = s.map.encoding === T.sRGBEncoding ? 1 : 0;
      d /= n; e = s.me.matrixWorld.elements; e[12] = ce[12] - ce[8] * d; e[13] = ce[13] - ce[9] * d; e[14] = ce[14] - ce[10] * d;      // 排序用的位置（著色器不讀這個矩陣）
    }

    var obr = scene.onBeforeRender, oar = scene.onAfterRender;
    scene.onBeforeRender = function () { obr.apply(this, arguments); drawing = !peek; }; scene.onAfterRender = function () { drawing = false; oar.apply(this, arguments); };
    c._batch = {
      root: root, list: B, sprites: SB,
      /** 測試用：v＝true 暫時照原本的方式畫（逐像素比對） */
      peek: function (v) { peek = v; root.visible = !v; B.forEach(function (b) { b.mesh.visible = !v && b.left > 0; }); },
      /** 每格呼叫（算完動畫、畫之前） */
      tick: function (cam) { if (peek) return; frame++; watch(); for (var i = 0; i < SB.length; i++) sprites(SB[i], cam || camera); },
      stat: function () { return { batches: B.length, meshes: B.reduce(function (s, b) { return s + b.left; }, 0), sprites: SB.map(function (s) { return s.L.length; }), out: nOut, ms: c._batch.ms }; }
    };
    c._batch.tick(); c._batch.ms = Math.round(performance.now() - t0); if (c._warm && SB.length) c._warm.add(root);      // 光點的著色器（一兩種）在載入畫面編完
    return c._batch;
  };
})(window);
