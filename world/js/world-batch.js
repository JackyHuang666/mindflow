/*!
 * MFWorld 即時合批（2027-01-02）：減少繪製次數，不改外觀、不減面
 *   小零件：同一種外觀規格（材質種類、貼圖、混色、影子…相同）的網格接成一批，一次畫完。每個零件的位置、旋轉、大小、顏色、透明度、發光、顯示與否，
 *     每格從原本的物件讀進一張資料貼圖，著色器照編號取用。所以會動的、會閃的、會變色的也能合併；原本的程式完全不用改。
 *   光點、雲霧（Sprite）：同一種混色的合成一批，依遠近排序；一批最多 12 張圖。
 *   原本的物件留在場景裡（碰撞、點選、動畫照常），只是不再自己畫：o.__mfb 有值＝已合批。
 *   自動維護：新出現的物件每秒檢查一次，形狀或材質換掉的會退出、重新分組；離開場景的會釋放。
 *   材質：自訂著色（onBeforeCompile）會試跑兩次，產生的程式與參數都相同才算同一種；只差貼圖的，一批裡最多放 8 張圖，照編號取用。
 *   不合併：批次植栽、角色、面數很多的建築、頂點會變動的、自訂繪製程序的。
 *   three r128、WebGL2。用法：ctx.liveBatch(renderer, scene, camera)。預設關閉，?batch=1 才開（2027-01-02：進場後陸續編譯著色器、每格重傳資料貼圖，實測比不合批更卡，見 BUG_LOG B-BT1；改良後再改回預設開）
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld; if (!NS || !NS.Ctx) return;
  var off = !/[?&]batch=1(&|$)/.test(w.location.search), TRI = 8000, BIG = 12000, TMAX = 12, NEAR = 45, W8 = 7;   // TRI：單一零件面數上限；BIG：整批超過這個面數就剔除鏡頭外的零件

  NS.Ctx.prototype.liveBatch = function (renderer, scene, camera) {
    var c = this, T = c.THREE; if (off || c._batch || !renderer.capabilities.isWebGL2) return null;
    var PR = renderer.properties, O3 = T.Object3D.prototype, drawing = false, peek = false, root = new T.Group(), B = [], SB = [], seen = new WeakMap(), frame = 0, lastScan = -1e9, fr = new T.Frustum(), m4 = new T.Matrix4(), v = new T.Vector3(), sp = new T.Sphere(), ids = new WeakMap(), idn = 0;
    root.name = "LiveBatch"; root.matrixAutoUpdate = false; (c.live || scene).add(root);
    var none = function () {}; function hide(b) { return { mask: 1, mfb: true, test: function () { return !drawing || !!b.by; }, set: none, enable: none, disable: none, toggle: none }; }   // 畫面繪製時當作不在；點選（Raycaster）照常
    function uid(x) { if (!x) return 0; var i = ids.get(x); if (!i) ids.set(x, i = ++idn); return i; }
    function patched(m) { return m.onBeforeCompile !== T.Material.prototype.onBeforeCompile; }

    /* ---------- 自訂著色是否相同：試跑兩次，比對程式與加入的參數（每次都是同一個物件＝會動的共用參數，認物件；否則認數值） ---------- */
    var LIB = { MeshBasicMaterial: "basic", MeshLambertMaterial: "lambert", MeshPhongMaterial: "phong", MeshStandardMaterial: "standard", MeshPhysicalMaterial: "physical" }, SIG = new WeakMap();
    function val(x) { return x == null ? "0" : typeof x === "object" ? (x.isTexture || x.isRenderTarget ? "t" + uid(x) : x.toArray ? x.toArray().join("/") : "o" + uid(x)) : String(x); }
    function hash(t) { var h = 5381, i; for (i = 0; i < t.length; i++) h = (h * 33 ^ t.charCodeAt(i)) | 0; return h + "_" + t.length; }
    function sigOf(m) {
      var e = SIG.get(m), ob = m.onBeforeCompile; if (e && e.f === ob && e.v === m.version) return e.s; var s;
      if (m.isShaderMaterial) s = "S" + hash(m.vertexShader) + hash(m.fragmentShader);
      else try {
        var lib = T.ShaderLib[LIB[m.type]], run = function () { var sh = { uniforms: Object.assign({}, lib.uniforms), vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader, defines: {} }; ob.call(m, sh, renderer); return sh; }, a = run(), b = run();
        s = "P" + hash(a.vertexShader) + hash(a.fragmentShader) + (Object.prototype.hasOwnProperty.call(m, "customProgramCacheKey") ? hash(m.customProgramCacheKey()) : ""); if (a.vertexShader !== b.vertexShader || a.fragmentShader !== b.fragmentShader) s = "#" + uid(m);
        else for (var k in a.uniforms) { var h = a.uniforms[k]; if (h !== lib.uniforms[k]) s += ";" + k + (h === b.uniforms[k] ? "h" + uid(h) : val(h.value)); }
      } catch (x) { s = "#" + uid(m); }
      SIG.set(m, { f: ob, v: m.version, s: s }); return s;
    }
    function uvals(m) { var s = "", k; for (k in m.uniforms) s += k + val(m.uniforms[k].value) + ";"; return s; }
    /** 可以一批放幾張圖：手機片段著色器最多 16 張貼圖，扣掉其他用途 */
    function room(m) { if (m.isShaderMaterial || !m.map || m.map.isVideoTexture || m.map.isCubeTexture) return 0; var n = 0, i; for (i = 1; i < MAPS.length; i++) if (m[MAPS[i]] && MAPS[i] !== "emissiveMap") n++; if (patched(m)) n += 3; n = Math.min(8, 12 - n); if (m.emissiveMap) n = Math.floor(n / 2); return n > 1 ? n : 0; }

    /* ---------- 分組規格 ---------- */
    var MAPS = ["map", "normalMap", "roughnessMap", "metalnessMap", "emissiveMap", "alphaMap", "aoMap", "lightMap", "bumpMap", "envMap", "displacementMap"], FL = ["transparent", "blending", "depthWrite", "depthTest", "depthFunc", "side", "shadowSide", "alphaTest", "vertexColors", "flatShading", "toneMapped", "fog", "polygonOffset", "polygonOffsetFactor", "polygonOffsetUnits", "colorWrite", "premultipliedAlpha", "bumpScale", "aoMapIntensity", "lightMapIntensity", "combine", "reflectivity", "dithering", "clearcoat", "transmission"];
    function keyOf(o) {
      var m = o.material, g = o.geometry, k = m.type + (o.isPoints ? "P" : ""), i, x, mm = room(m), at; for (i = 0; i < MAPS.length; i++) if ((x = m[MAPS[i]])) k += "|" + i + ":" + (mm && (i === 0 || i === 4) ? "M" + x.encoding + (x.matrixAutoUpdate ? "" : "x") : uid(x));
      for (i = 0; i < FL.length; i++) { x = m[FL[i]]; if (x !== undefined) k += "," + (typeof x === "number" ? Math.round(x * 1000) / 1000 : x ? 1 : 0); }
      if (m.normalMap) k += "n" + m.normalScale.x + "/" + m.normalScale.y; if (m.defines) k += JSON.stringify(m.defines); if (m.extensions && m.extensions.derivatives) k += "d"; if (m.isShaderMaterial) k += sigOf(m); else if (patched(m)) k += sigOf(m); if (m.isShaderMaterial || o.isPoints) for (at in g.attributes) k += at + g.attributes[at].itemSize;
      return k + ";" + (o.castShadow ? 1 : 0) + (o.receiveShadow ? 1 : 0) + o.renderOrder + (g.attributes.uv ? "u" : "") + (g.attributes.color ? "c" + g.attributes.color.itemSize : "") + (g.attributes.uv2 ? "2" : "") + (g.attributes.normal ? "n" : "") + (patched(m) ? Object.keys(g.attributes).length : "");
    }
    function whole(a) { var q = a.isInterleavedBufferAttribute ? a.data : a; return !!(q.array && q.array.length >= q.count * (a.isInterleavedBufferAttribute ? q.stride : a.itemSize) && q.array.length); }
    function ver(g) { var s = 0, k; for (k in g.attributes) s += g.attributes[k].version || (g.attributes[k].data && g.attributes[k].data.version) || 0; return s + (g.index ? g.index.version : 0); }
    function able(o) {
      if (o.isSprite) { var q = o.material; return !!(q && q.isSpriteMaterial && q.map && !q.alphaMap && !q.alphaTest && !patched(q) && q.map.image); }
      if (!(o.isMesh || o.isPoints && o.material && o.material.isShaderMaterial) || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material) || !o.material || o.customDepthMaterial || o.onBeforeRender !== O3.onBeforeRender || o.onAfterRender !== O3.onAfterRender) return false;
      var m = o.material, g = o.geometry, p = g && g.attributes && g.attributes.position; if (!/^(Mesh(Basic|Standard|Lambert|Physical|Phong)|Shader)Material$/.test(m.type) || m.isRawShaderMaterial || (m.isShaderMaterial && (m.lights || !/void\s+main\s*\(\s*\)\s*\{/.test(m.vertexShader))) || m.stencilWrite || m.wireframe || m.visible === false || m.skinning || m.morphTargets || (m.clippingPlanes && m.clippingPlanes.length)) return false;
      if (!p || p.itemSize !== 3 || g.morphAttributes.position || g.drawRange.start || g.drawRange.count !== Infinity || (g.index ? g.index.count : p.count) / 3 > TRI) return false;
      for (var k in g.attributes) { if ((!m.isShaderMaterial && !patched(m) && !/^(position|normal|uv|uv2|color)$/.test(k)) || g.attributes[k].isInstancedBufferAttribute || !whole(g.attributes[k])) return false; } if (g.index && !whole(g.index)) return false;
      return o.matrixWorld.determinant() > 0;
    }

    /* ---------- 著色器：每個零件自己的矩陣與材質數值 ---------- */
    var VD = "attribute float bId;\nuniform highp sampler2D bTx;\nvarying vec4 vBc;\nvarying vec3 vBe;\nvarying vec3 vBp;\n",
      VM = "\n  ivec2 bq = ivec2(0, int(bId + 0.5)); vec4 b0 = texelFetch(bTx, bq, 0), b1 = texelFetch(bTx, bq + ivec2(1, 0), 0), b2 = texelFetch(bTx, bq + ivec2(2, 0), 0);\n  mat4 modelMatrix = mat4(b0.x, b1.x, b2.x, 0.0, b0.y, b1.y, b2.y, 0.0, b0.z, b1.z, b2.z, 0.0, b0.w, b1.w, b2.w, 1.0); mat4 modelViewMatrix = viewMatrix * modelMatrix;\n",
      VN = "  mat3 normalMatrix = transpose(inverse(mat3(modelViewMatrix)));\n  vBc = texelFetch(bTx, bq + ivec2(3, 0), 0); vBe = texelFetch(bTx, bq + ivec2(4, 0), 0).rgb; vBp = texelFetch(bTx, bq + ivec2(5, 0), 0).xyz;\n";
    function patch(sh, tx, mm) {
      sh.uniforms.bTx = { value: tx };
      if (mm) {                                                   // 多張圖：貼圖座標的縮放位移、取樣都照這個零件的編號
        var CH = T.ShaderChunk, N = mm.n, tap = function (nm, u) { var q = "vec4 " + nm + "(vec2 p){ int t = int(" + u[1] + " + 0.5); "; for (var i = 0; i < u[2]; i++) q += (i ? "else " : "") + "if (t == " + i + ") return texture2D(" + u[0] + "[" + i + "], p); "; return q + "return vec4(1.0); }\n"; };
        sh.uniforms.bM = mm.map; sh.uniforms.bU = mm.uv; if (mm.em) sh.uniforms.bE = mm.em;
        sh.vertexShader = "uniform mat3 bU[" + N + "]; varying vec2 vBm;\n" + sh.vertexShader.replace(/void\s+main\s*\(\s*\)\s*\{/, function (q) { return q + "\n  vBm = texelFetch(bTx, ivec2(6, int(bId + 0.5)), 0).xy; mat3 uvTransform = bU[int(vBm.x + 0.5)];\n"; });
        var F = sh.fragmentShader.replace("#include <map_fragment>", CH.map_fragment).replace("#include <emissivemap_fragment>", CH.emissivemap_fragment).replace(/texture2D\s*\(\s*map\s*,/g, "bTap(").replace(/texture2D\s*\(\s*emissiveMap\s*,/g, "bTae(");
        sh.fragmentShader = "uniform sampler2D bM[" + N + "]; " + (mm.em ? "uniform sampler2D bE[" + mm.ne + "]; " : "") + "varying vec2 vBm;\n" + tap("bTap", ["bM", "vBm.x", N]) + (mm.em ? tap("bTae", ["bE", "vBm.y", mm.ne]) : "") + F;
      }
      sh.vertexShader = sh.vertexShader.replace(/void\s+main\s*\(\s*\)\s*\{/, function (q) { return VD + q + VM + VN; });
      if (!sh.__raw) sh.fragmentShader = sh.fragmentShader.replace("#include <envmap_physical_pars_fragment>", "varying vec3 vBp;\n" + T.ShaderChunk.envmap_physical_pars_fragment.replace(/\benvMapIntensity\b/g, "vBp.z"));
      if (!sh.__raw) sh.fragmentShader = sh.fragmentShader.replace(/void\s+main\s*\(\s*\)\s*\{/, function (q) { return "varying vec4 vBc;\nvarying vec3 vBe;\n" + (/vBp/.test(sh.fragmentShader) ? "" : "varying vec3 vBp;\n") + q + "\n  vec3 diffuse = vBc.rgb; float opacity = vBc.a; vec3 emissive = vBe; float roughness = vBp.x; float metalness = vBp.y;\n"; });
    }
    function matFor(m, tx, mm) {
      if (m.isShaderMaterial) {                                   // 自己寫的著色器：只換矩陣，參數共用原本那份（會動的照動）
        var z = { uniforms: {}, vertexShader: m.vertexShader, fragmentShader: m.fragmentShader, __raw: true }, k, y; patch(z, tx); y = m.clone(); y.uniforms = {}; for (k in m.uniforms) y.uniforms[k] = m.uniforms[k]; y.uniforms.bTx = z.uniforms.bTx; y.vertexShader = z.vertexShader; y.userData = {}; if (m.defines) y.defines = m.defines; if (m.extensions) y.extensions = m.extensions; return y;
      }
      var q = m.clone(), ob = patched(m) ? m.onBeforeCompile : null, src = ob ? sigOf(m) + (Object.prototype.hasOwnProperty.call(m, "customProgramCacheKey") ? m.customProgramCacheKey() : ob.toString()) : "";
      q.userData = {}; if (m.defines) q.defines = Object.assign({}, m.defines); if (m.extensions) q.extensions = Object.assign({}, m.extensions); q.onBeforeCompile = function (sh, r) { if (ob) ob.call(m, sh, r); patch(sh, tx, mm); }; var ck = "mfb|" + (mm ? mm.n + "/" + mm.ne : "") + "|" + src; q.customProgramCacheKey = function () { return ck; }; return q;
    }
    function depthFor(tx) {
      var q = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }); q.onBeforeCompile = function (sh) { sh.uniforms.bTx = { value: tx }; sh.vertexShader = sh.vertexShader.replace(/void\s+main\s*\(\s*\)\s*\{/, function (k) { return "attribute float bId;\nuniform highp sampler2D bTx;\n" + k + VM; }); };
      q.customProgramCacheKey = function () { return "mfb-depth"; }; return q;
    }

    /* ---------- 建一批 ---------- */
    function build(list, key) {
      list.sort(list[0].material.transparent ? function (x, y) { return x.id - y.id; } : function (x, y) { return x.material.id - y.material.id || x.id - y.id; });      // 批次裡的先後和 three 原本的繪製順序一樣
      var n = list.length, nv = 0, ni = 0, A = list[0].geometry.attributes, g = new T.BufferGeometry(), names = Object.keys(A), out = {}, id, ix, b, vo = 0, io = 0;
      list.forEach(function (o) { var q = o.geometry; nv += q.attributes.position.count; ni += q.index ? q.index.count : q.attributes.position.count; });
      names.forEach(function (k) { out[k] = new Float32Array(nv * A[k].itemSize); }); id = new Float32Array(nv); ix = new (nv > 65535 ? Uint32Array : Uint16Array)(ni);
      var tx = new T.DataTexture(new Float32Array(n * W8 * 4), W8, n, T.RGBAFormat, T.FloatType); tx.minFilter = tx.magFilter = T.NearestFilter; tx.generateMipmaps = false;
      b = { key: key, m: [], tx: tx, D: tx.image.data, on: false, big: ni / 3 > BIG, sort: list[0].material.transparent && list[0].material.blending === T.NormalBlending && !list[0].isPoints, tr: list[0].material.transparent, cast: list[0].castShadow, src: list[0].material, left: n, ord: "" };
      list.forEach(function (o, i) {
        var q = o.geometry, cn = q.attributes.position.count, j, k, a, s, t, r;
        names.forEach(function (nm) { a = q.attributes[nm]; s = a.itemSize; t = out[nm]; if (!a.isInterleavedBufferAttribute && !a.normalized) t.set(s * cn === a.array.length ? a.array : a.array.subarray(0, s * cn), vo * s); else { var z = a.normalized ? 1 / ({ Int8Array: 127, Uint8Array: 255, Int16Array: 32767, Uint16Array: 65535 }[(a.data || a).array.constructor.name] || 1) : 1; for (j = 0; j < cn; j++) { t[(vo + j) * s] = a.getX(j) * z; if (s > 1) t[(vo + j) * s + 1] = a.getY(j) * z; if (s > 2) t[(vo + j) * s + 2] = a.getZ(j) * z; if (s > 3) t[(vo + j) * s + 3] = a.getW(j) * z; } } });
        for (j = 0; j < cn; j++) id[vo + j] = i; var i0 = io; if (q.index) for (j = 0, k = q.index.count; j < k; j++) ix[io++] = q.index.getX(j) + vo; else for (j = 0; j < cn; j++) ix[io++] = vo + j;
        if (!q.boundingSphere) q.computeBoundingSphere();
        r = { o: o, i: i, g: q, mt: o.material, mv: ver(q), iv: q.index ? q.index.version : 0, i0: i0, n: io - i0, s: new T.Sphere(), e: new Float32Array(16), vis: -1, c: new Float32Array(10).fill(NaN) }; r.e[0] = NaN; b.m.push(r); vo += cn;
      });
      names.forEach(function (k) { g.setAttribute(k, new T.BufferAttribute(out[k], A[k].itemSize)); }); g.setAttribute("bId", new T.BufferAttribute(id, 1)); g.setIndex(new T.BufferAttribute(ix, 1)); g.boundingSphere = new T.Sphere(new T.Vector3(), 1e6);
      if (b.sort || b.big) { b.ix0 = ix.slice(); g.index.usage = T.DynamicDrawUsage; } else names.concat("bId").forEach(function (k) { if (NS.dropArray) g.attributes[k].onUpload(NS.dropArray); });
      if (room(b.src)) { var ms = [], es = []; b.m.forEach(function (r) { var q = r.mt, a = ms.indexOf(q.map), e = q.emissiveMap ? es.indexOf(q.emissiveMap) : 0; if (a < 0) a = ms.push(q.map) - 1; if (e < 0) e = es.push(q.emissiveMap) - 1; r.mp = q.map; r.me = q.emissiveMap; b.D[(r.i * W8 + 6) * 4] = a; b.D[(r.i * W8 + 6) * 4 + 1] = e; });
        if (ms.length > 1 || es.length > 1) { b.mm = { n: ms.length, ne: Math.max(1, es.length), map: { value: ms }, uv: { value: ms.map(function () { return new T.Matrix3(); }) }, em: es.length ? { value: es } : null }; } }
      b.mat = matFor(b.src, tx, b.mm); var M = b.mesh = new (list[0].isPoints ? T.Points : T.Mesh)(g, b.mat); M.name = "batch"; M.castShadow = b.cast; M.receiveShadow = list[0].receiveShadow; M.renderOrder = list[0].renderOrder; M.frustumCulled = false; M.matrixAutoUpdate = false; if (b.cast) M.customDepthMaterial = depthFor(tx);
      M.userData.batch = true; b.so = { m: list[0].material.id, i: list[0].id }; M.__mfo = b.so; M.raycast = function () {}; M.updateMatrixWorld = function () {}; g.setDrawRange(0, 0); M.visible = true; root.add(M); B.push(b); b.ni = ni; list.forEach(function (o) { o.__mfb = b; }); return b;
    }
    function ready(mat) { var p = PR.get(mat).currentProgram; return !!p && !p.__mfWait; }
    function free(r) { var o = r.o; if (r.gone) return; r.gone = true; if (o.layers.mfb) o.layers = new T.Layers(); o.__mfb = null; }
    function eject(b, r) { if (r.gone) return; free(r); b.left--; zero(b, r); seen.delete(r.o); }
    function zero(b, r) { if (r.vis === 0) return; r.vis = 0; for (var k = r.i * W8 * 4, j = 0; j < 12; j++) b.D[k + j] = 0; b.tx.needsUpdate = true; }
    function kill(b) { b.m.forEach(free); root.remove(b.mesh); b.mesh.geometry.dispose(); b.mat.dispose(); b.tx.dispose(); if (b.mesh.customDepthMaterial) b.mesh.customDepthMaterial.dispose(); }

    /* ---------- 每次繪製前：把原本物件的狀態抄進資料貼圖 ---------- */
    function shown(o) { if (o.__bf === frame) return o.__bv; var p = o.parent, r = o.visible && (p ? shown(p) : o === scene); o.__bf = frame; o.__bv = r; return r; }
    var FW = new T.Vector3(); function depth(e, cp) { return (e[12] - cp.x) * FW.x + (e[13] - cp.y) * FW.y + (e[14] - cp.z) * FW.z; }      // 透明物件的前後順序：和 three 相同，用物件原點的鏡頭深度
    var WHITE = new T.Color(1, 1, 1), KEEPS = ["envMap"];
    function refresh(cam) {
      frame++; m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(m4); var cp = v.setFromMatrixPosition(cam.matrixWorld).clone(), i, j, ce = cam.matrixWorld.elements; FW.set(-ce[8], -ce[9], -ce[10]);
      for (i = 0; i < B.length; i++) {
        var b = B[i], D = b.D, any = false, dz = 0, dn = 0, ch = false;
        if (!b.on) { if (!ready(b.mat)) continue; b.on = true; b.mesh.geometry.setDrawRange(0, Infinity); var hd = hide(b); b.m.forEach(function (r) { if (!r.gone) r.o.layers = hd; }); }
        for (j = 0; j < b.m.length; j++) {
          var r = b.m[j], o = r.o, k = r.i * W8 * 4; if (r.gone) continue;
          if (o.geometry !== r.g || o.material !== r.mt || (r.g.index && r.g.index.version !== r.iv) || (r.mp && (r.mp !== r.mt.map || r.me !== r.mt.emissiveMap))) { eject(b, r); ch = true; continue; }
          var vis = shown(o) && r.mt.visible; if (!vis) { if (r.vis !== 0) { zero(b, r); r.e[0] = NaN; } continue; }
          var e = o.matrixWorld.elements, q = r.e; if (r.vis !== 1 || q[0] !== e[0] || q[12] !== e[12] || q[13] !== e[13] || q[14] !== e[14] || q[5] !== e[5] || q[10] !== e[10] || q[1] !== e[1] || q[2] !== e[2] || q[6] !== e[6] || q[8] !== e[8]) {
            q.set(e); r.vis = 1; D[k] = e[0]; D[k + 1] = e[4]; D[k + 2] = e[8]; D[k + 3] = e[12]; D[k + 4] = e[1]; D[k + 5] = e[5]; D[k + 6] = e[9]; D[k + 7] = e[13]; D[k + 8] = e[2]; D[k + 9] = e[6]; D[k + 10] = e[10]; D[k + 11] = e[14]; r.s.copy(r.g.boundingSphere).applyMatrix4(o.matrixWorld); ch = true;
          }
          var m = r.mt, cc = r.c, cl = m.color || WHITE, em = m.emissive, ei = em ? m.emissiveIntensity : 0, er = em ? em.r * ei : 0, eg = em ? em.g * ei : 0, eb = em ? em.b * ei : 0, ro = m.roughness || 0, me = m.metalness || 0, en = m.envMapIntensity || 0;
          if (cc[0] !== Math.fround(cl.r) || cc[1] !== Math.fround(cl.g) || cc[2] !== Math.fround(cl.b) || cc[3] !== Math.fround(m.opacity) || cc[4] !== Math.fround(er) || cc[5] !== Math.fround(eg) || cc[6] !== Math.fround(eb) || cc[7] !== Math.fround(ro) || cc[8] !== Math.fround(me) || cc[9] !== Math.fround(en)) {
            cc[0] = D[k + 12] = cl.r; cc[1] = D[k + 13] = cl.g; cc[2] = D[k + 14] = cl.b; cc[3] = D[k + 15] = m.opacity; cc[4] = D[k + 16] = er; cc[5] = D[k + 17] = eg; cc[6] = D[k + 18] = eb; cc[7] = D[k + 20] = ro; cc[8] = D[k + 21] = me; cc[9] = D[k + 22] = en; ch = true;
          }
          if (b.big) { var nr = b.cast && r.s.center.distanceTo(cp) - r.s.radius < 110, sr = r.s.radius; if (nr || fr.intersectsSphere(r.s)) { any = true; if (!r.in) { r.in = true; b.ord = ""; } } else if (r.in) { r.s.radius = sr + 12; if (!fr.intersectsSphere(r.s)) { r.in = false; b.ord = ""; } r.s.radius = sr; } }      // 大批次：鏡頭外的零件不送進繪製
          if (!any || b.tr) { if (fr.intersectsSphere(r.s)) { any = true; dz += depth(e, cp); dn++; } else if (b.cast && !any && r.s.center.distanceTo(cp) < 110) any = true; }
        }
        if (ch) b.tx.needsUpdate = true; b.mesh.visible = any && !b.by;
        if (any) {
          var s0 = b.src; if (b.mat.envMap !== s0.envMap || b.mat.version0 !== s0.version) { if (b.mat.version0 !== undefined) b.mat.needsUpdate = true; b.mat.version0 = s0.version; } KEEPS.forEach(function (x) { if (s0[x] !== undefined) b.mat[x] = s0[x]; });
          if (b.mm) b.mm.map.value.forEach(function (t, x) { if (t.matrixAutoUpdate) t.updateMatrix(); b.mm.uv.value[x].copy(t.matrix); });
          if (b.src.isShaderMaterial && frame % 30 === 0) { var u0 = uvals(b.src); b.m.forEach(function (r) { if (!r.gone && r.mt !== b.src && uvals(r.mt) !== u0) eject(b, r); }); }
          if (b.tr && dn) { at(b.mesh, cam, cp, dz / dn); if (b.sort) order(b, cp); } if (b.big && !b.sort && !b.ord) order(b, cp);
        }
      }
      for (i = 0; i < SB.length; i++) sprites(SB[i], cam, cp);
    }
    function at(mesh, cam, cp, d) { var e = cam.matrixWorld.elements, q = mesh.matrixWorld.elements; q[12] = cp.x - e[8] * d; q[13] = cp.y - e[9] * d; q[14] = cp.z - e[10] * d; }      // 透明的批次：排序用的位置（著色器不讀這個矩陣）
    function order(b, cp) {                                       // 一般透明：批次裡由遠到近重排
      var L = b.m.filter(function (r) { return !r.gone && r.vis === 1 && (!b.big || r.in); }); if (b.sort) L.forEach(function (r) { r.d = depth(r.o.matrixWorld.elements, cp); }); if (b.sort) L.sort(function (x, y) { return y.d - x.d || x.i - y.i; }); var k = L.map(function (r) { return r.i; }).join() + "."; if (k === b.ord) return; b.ord = k;
      var g = b.mesh.geometry, a = g.index.array, n = 0; L.forEach(function (r) { a.set(b.ix0.subarray(r.i0, r.i0 + r.n), n); n += r.n; }); g.index.needsUpdate = true; g.setDrawRange(0, n);
    }

    /* ---------- 光點、雲霧 ---------- */
    var SV = "attribute vec4 a0; attribute vec4 a1; attribute vec4 a2; attribute vec2 a3;\nuniform mat3 uvT[" + TMAX + "]; varying vec2 vUv; varying vec4 vC; varying float vT;\n#include <common>\n#include <fog_pars_vertex>\nvoid main(){ int t = int(a3.x + 0.5); vT = a3.x; vC = a2; vUv = (uvT[t] * vec3(uv, 1.0)).xy; vec4 mvPosition = viewMatrix * vec4(a0.xyz, 1.0); vec2 sc = a1.xy; if (a3.y < 0.5) sc *= -mvPosition.z;\n vec2 al = (position.xy - (a1.zw - vec2(0.5))) * sc; float c0 = cos(a0.w), s0 = sin(a0.w); mvPosition.xy += vec2(c0 * al.x - s0 * al.y, s0 * al.x + c0 * al.y); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}";
    var SF = (function () { var s = "uniform sampler2D tx[" + TMAX + "]; uniform float enc[" + TMAX + "]; varying vec2 vUv; varying vec4 vC; varying float vT;\n#include <common>\n#include <fog_pars_fragment>\nvec4 tap(){ int t = int(vT + 0.5); vec4 q = vec4(0.0); float e = 0.0;\n"; for (var i = 0; i < TMAX; i++) s += (i ? " else " : " ") + "if (t == " + i + ") { q = texture2D(tx[" + i + "], vUv); e = enc[" + i + "]; }\n"; return s + " return e > 0.5 ? sRGBToLinear(q) : q; }\nvoid main(){ vec4 diffuseColor = vC * tap(); vec3 outgoingLight = diffuseColor.rgb; gl_FragColor = vec4(outgoingLight, diffuseColor.a);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n#include <fog_fragment>\n}"; })();
    function sKey(m, o) { return [m.blending, m.depthTest ? 1 : 0, m.depthWrite ? 1 : 0, m.fog ? 1 : 0, m.toneMapped ? 1 : 0, o.renderOrder, m.premultipliedAlpha ? 1 : 0].join(); }
    function sBatch(key, m, o) {
      var s = { key: key, L: [], maps: [], parts: [] }, u = T.UniformsUtils.merge([T.UniformsLib.fog, {}]); u.tx = { value: [] }; u.enc = { value: new Float32Array(TMAX) }; u.uvT = { value: [] }; for (var i = 0; i < TMAX; i++) u.uvT.value.push(new T.Matrix3()); s.u = u;
      s.mat = new T.ShaderMaterial({ uniforms: u, vertexShader: SV, fragmentShader: SF, transparent: true, blending: m.blending, depthTest: m.depthTest, depthWrite: m.depthWrite, fog: m.fog, toneMapped: m.toneMapped, side: T.DoubleSide }); s.mat.premultipliedAlpha = m.premultipliedAlpha;
      [0, 1].forEach(function () { var g = new T.InstancedBufferGeometry(), me; g.setAttribute("position", new T.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3)); g.setAttribute("uv", new T.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.boundingSphere = new T.Sphere(new T.Vector3(), 1e6); g.instanceCount = 0; me = new T.Mesh(g, s.mat); me.name = "batch-sprite"; me.frustumCulled = false; me.matrixAutoUpdate = false; me.updateMatrixWorld = function () {}; me.raycast = function () {}; me.renderOrder = o.renderOrder; me.userData.batch = true; root.add(me); s.parts.push({ g: g, me: me, cap: 0 }); });
      SB.push(s); return s;
    }
    function grow(p, n) { if (n <= p.cap) return; p.cap = Math.max(32, Math.ceil(n * 1.5)); [["a0", 4], ["a1", 4], ["a2", 4], ["a3", 2]].forEach(function (k) { var a = new T.InstancedBufferAttribute(new Float32Array(p.cap * k[1]), k[1]); a.usage = T.DynamicDrawUsage; p.g.setAttribute(k[0], a); }); p.g._maxInstanceCount = p.cap; }
    function addSprite(o) {
      var m = o.material, k = sKey(m, o), s = SB.filter(function (q) { return q.key === k && (q.maps.indexOf(m.map) >= 0 || q.maps.length < TMAX); })[0] || sBatch(k, m, o); if (s.maps.indexOf(m.map) < 0) s.maps.push(m.map);
      s.L.push({ o: o, mt: m, k: k, map: m.map, t: s.maps.indexOf(m.map) }); o.__mfb = s;
    }
    function sprites(s, cam, cp) {
      var i, r, L = s.L, V = [[], []], A, e, m, dead = false, u = s.u;
      if (!s.on) { u.tx.value = padded(s.maps); s.parts.forEach(function (p) { grow(p, 1); p.g.instanceCount = 0; p.me.visible = true; }); if (!ready(s.mat)) return; s.on = true; }
      for (i = 0; i < L.length; i++) {
        r = L[i]; if (r.gone) continue; m = r.mt; if (r.o.material !== m || m.map !== r.map) { r.gone = true; dead = true; if (r.o.layers.mfb) r.o.layers = new T.Layers(); r.o.__mfb = null; seen.delete(r.o); continue; }
        if (!r.o.layers.mfb) r.o.layers = s.hide || (s.hide = hide(s)); if (!shown(r.o) || !m.visible || m.opacity <= 0) continue;
        e = r.o.matrixWorld.elements; r.x = e[12]; r.y = e[13]; r.z = e[14]; r.sx = Math.hypot(e[0], e[1], e[2]); r.sy = Math.hypot(e[4], e[5], e[6]); sp.center.set(r.x, r.y, r.z); sp.radius = 0.7071067811865476 * Math.max(r.sx, r.sy); if (m.sizeAttenuation !== false && r.o.frustumCulled && !fr.intersectsSphere(sp)) continue;
        r.d = depth(e, cp); V[r.d > NEAR ? 0 : 1].push(r);
      }
      if (dead) s.L = L.filter(function (q) { return !q.gone; });
      u.tx.value = padded(s.maps); s.maps.forEach(function (t, j) { if (t.matrixAutoUpdate) t.updateMatrix(); u.uvT.value[j].copy(t.matrix); u.enc.value[j] = t.encoding === T.sRGBEncoding ? 1 : 0; });
      V.forEach(function (Q, h) {
        var p = s.parts[h], n = Q.length, dz = 0; p.g.instanceCount = n; p.me.visible = n > 0 && !s.by; if (!n) return; grow(p, n); Q.sort(function (x, y) { return y.d - x.d; }); A = p.g.attributes; var a0 = A.a0.array, a1 = A.a1.array, a2 = A.a2.array, a3 = A.a3.array;
        for (var j = 0; j < n; j++) { r = Q[j]; m = r.mt; dz += r.d; a0[j * 4] = r.x; a0[j * 4 + 1] = r.y; a0[j * 4 + 2] = r.z; a0[j * 4 + 3] = m.rotation; a1[j * 4] = r.sx; a1[j * 4 + 1] = r.sy; a1[j * 4 + 2] = r.o.center.x; a1[j * 4 + 3] = r.o.center.y; a2[j * 4] = m.color.r; a2[j * 4 + 1] = m.color.g; a2[j * 4 + 2] = m.color.b; a2[j * 4 + 3] = m.opacity; a3[j * 2] = r.t; a3[j * 2 + 1] = m.sizeAttenuation === false ? 0 : 1; }
        A.a0.needsUpdate = A.a1.needsUpdate = A.a2.needsUpdate = A.a3.needsUpdate = true; at(p.me, cam, cp, dz / n);
      });
    }
    function padded(L) { var a = L.slice(); while (a.length < TMAX) a.push(L[0]); return a; }

    /* ---------- 每秒掃描：新的加入、變了的退出、離開的釋放 ---------- */
    var want = [];
    function inScene(o) { for (; o.parent; o = o.parent); return o === scene; }
    function scan() {
      var G = new Map(), i;
      for (i = B.length - 1; i >= 0; i--) { var b = B[i]; b.m.forEach(function (r) { if (!r.gone && (!inScene(r.o) || ver(r.g) !== r.mv || keyOf(r.o) !== b.key)) { if (ver(r.g) !== r.mv) r.o.__mfbNo = true; eject(b, r); } }); if (b.left < 2) { kill(b); B.splice(i, 1); } }
      SB.forEach(function (s) { s.L = s.L.filter(function (r) { var ok = !r.gone && inScene(r.o) && sKey(r.mt, r.o) === r.k; if (!ok && !r.gone) { r.gone = true; if (r.o.layers.mfb) r.o.layers = new T.Layers(); r.o.__mfb = null; } return ok; }); });
      (function walk(o) {
        if (o === root || !o.visible || o.userData.nobatch) return;
        if (!o.__mfb && !o.__mfbNo && (o.isMesh || o.isSprite || o.isPoints) && able(o)) {
          if (o.isSprite) addSprite(o);
          else { var z = ver(o.geometry), s = seen.get(o); if (s === undefined || s !== z) seen.set(o, z); else { var k = keyOf(o), gk = k + (o.material.isShaderMaterial ? "\u0001" + uvals(o.material) : ""); (G.get(gk) || G.set(gk, []).get(gk)).push(o); } }     // 形狀連續兩次檢查都沒變才合併
        }
        for (var j = 0; j < o.children.length; j++) walk(o.children[j]);
      })(scene);
      want = []; G.forEach(function (L, k) {
        k = k.split("\u0001")[0];
        if (L.length < 2) return; var N = room(L[0].material), P = [L]; if (N) { var E = L.map(function (o) { return [uid(o.material.map) * 1e5 + uid(o.material.emissiveMap), o]; }).sort(function (x, y) { return x[0] - y[0]; }), ms = new Set(), es = new Set(), cur = []; P = [cur]; E.forEach(function (e) { var o = e[1], a = o.material.map, q = o.material.emissiveMap; if ((!ms.has(a) && ms.size >= N) || (q && !es.has(q) && es.size >= N)) { P.push(cur = []); ms.clear(); es.clear(); } ms.add(a); if (q) es.add(q); cur.push(o); }); }
        P.forEach(function (L) { for (var a = 0; a < L.length; a += 1500) if (L.length - a > 1) want.push([L.slice(a, a + 1500), k]); });
      });
      if (!want.length && NS.heldArrays && NS.heldArrays.length) { var tt = performance.now(); NS.heldArrays = NS.heldArrays.filter(function (h) { if (tt - h[1] < 4000) return true; h[0].array = null; return false; }); }      // 合完就放掉手機版暫留的頂點資料
      want.sort(function (x, y) { return y[0].length - x[0].length; });
    }
    /* 繪製順序：疊在同一個平面上的東西，後畫的蓋在上面。合批的網格沿用原本物件的順位（材質、物件編號；r128 的著色程式編號固定是 -1，不影響順序） */
    function mid(a) { var q = a.object.__mfo; return q ? q.m : a.material.id; } function oid(a) { var q = a.object.__mfo; return q ? q.i : a.id; }
    renderer.setOpaqueSort(function (a, b) { return a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || mid(a) - mid(b) || a.z - b.z || oid(a) - oid(b); });
    renderer.setTransparentSort(function (a, b) { return a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || b.z - a.z || oid(a) - oid(b); });
    var obr = scene.onBeforeRender, oar = scene.onAfterRender;
    scene.onBeforeRender = function (rd, sc, cam) { obr.apply(this, arguments); if (peek) { root.visible = false; return; } root.visible = true; if (cam.isCamera && !cam.isArrayCamera) refresh(cam); drawing = true; };
    scene.onAfterRender = function () { drawing = false; oar.apply(this, arguments); };
    c._batch = {
      /** 測試用：v＝true 暫時照原本的方式畫（逐像素比對） */
      peek: function (v) { peek = v; }, root: root, list: B, sprites: SB, off: function () { B.forEach(kill); B.length = 0; SB.forEach(function (s) { s.L.forEach(function (r) { if (r.o.layers.mfb) r.o.layers = new T.Layers(); r.o.__mfb = null; }); s.parts.forEach(function (p) { root.remove(p.me); }); }); SB.length = 0; want = []; lastScan = 1e18; },
      on: function () { lastScan = -1e9; },
      /** 每格呼叫：一次只建一兩批，不會卡一下 */
      tick: function () { var t = performance.now(), q; if (t - lastScan > 1000) { lastScan = t; scan(); } for (var n = 0; n < 2 && want.length; n++) { q = want.shift(); q[0] = q[0].filter(function (o) { return !o.__mfb && inScene(o); }); if (q[0].length > 1) build(q[0], q[1]); } },
      stat: function () { return { batches: B.length, meshes: B.reduce(function (s, b) { return s + b.left; }, 0), on: B.filter(function (b) { return b.on; }).length, sprites: SB.map(function (s) { return s.L.length + "/" + s.maps.length; }), want: want.length }; }
    };
    return c._batch;
  };
})(window);
