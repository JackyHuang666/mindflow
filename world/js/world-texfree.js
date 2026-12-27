/*!
 * MFWorld 貼圖原稿釋放（B-64 第 1 項，2026-12-27）
 *   手機／平板／低畫質：程式畫的貼圖（canvas）上傳到顯示卡後，不再由貼圖抓住原稿，讓瀏覽器回收那份記憶體。畫面不變。
 *   - 之後還會重畫的看板、校徽：畫它的程式自己留著 canvas，所以不會被回收，重畫照常。
 *   - 原稿已回收、又有程式要讀（GM 佈置複製貼圖等）：從顯示卡讀回來重建，不會變黑。
 *   - 3D 被系統回收後恢復：沿用 __mfArraysFreed，由 gl-guard.js 重新載入頁面。
 *   2026-12-27 追加：著色器裡用到的貼圖（onBeforeCompile 的 uniforms）、主角模型的貼圖一起放開；
 *   頂點與實例資料上傳後也放開（sweepArrays），之後有程式要讀，就從顯示卡讀回來，內容相同。每幀在改的資料不動。
 *   開關：?tf=0 全部關閉；?af=0 只關閉頂點資料釋放。
 */
(function (w) {
  "use strict";
  var MW = w.MFWorld = w.MFWorld || {};
  MW.freeTextures = function (renderer, ctx, hero) {
    var st = { freed: 0, mb: 0, rebuilt: 0 };
    if (!w.WeakRef || /[?&]tf=0(&|$)/.test(w.location.search)) return st;
    var P = renderer.properties, gl0 = renderer.getContext(), BUF = new WeakMap(), VER = new WeakMap(), arrOn = renderer.capabilities.isWebGL2 && !/[?&]af=0(&|$)/.test(w.location.search);
    st.arr = 0; st.arrMb = 0; st.arrBack = 0;
    if (arrOn) { var bd0 = gl0.bufferData; gl0.bufferData = function (tg, a) {                  // 記下每份資料在顯示卡的哪個緩衝區
      if (a && a.buffer && a.length > 256) BUF.set(a, { b: gl0.getParameter(tg === gl0.ELEMENT_ARRAY_BUFFER ? gl0.ELEMENT_ARRAY_BUFFER_BINDING : gl0.ARRAY_BUFFER_BINDING), t: tg });
      return bd0.apply(gl0, arguments); }; }
    function ownA(at, v) { Object.defineProperty(at, "array", { configurable: true, enumerable: true, writable: true, value: v }); }
    function readBack(C, n, B) {
      var out = new C(n); gl0.bindBuffer(gl0.COPY_READ_BUFFER, B.b); gl0.getBufferSubData(gl0.COPY_READ_BUFFER, 0, out); gl0.bindBuffer(gl0.COPY_READ_BUFFER, null);
      BUF.set(out, B); st.arrBack++; return out;
    }
    function freeArr(at) {
      var a = at.array, B = BUF.get(a), C = a.constructor, n = a.length, ref = new w.WeakRef(a); st.arr++; st.arrMb += a.byteLength / 1048576; a = null;
      Object.defineProperty(at, "array", { configurable: true, enumerable: true, get: function () { var v = ref.deref(); if (!v) v = readBack(C, n, B); VER.set(at, -1); ownA(at, v); return v; }, set: function (v) { ownA(at, v); } });
      w.__mfArraysFreed = true;
    }
    /* 連續兩次檢查版本都沒變才放開；放開後又被讀過的（VER＝-1）代表有程式要用，就不再動 */
    function checkArr(at) {
      if (!at || at.isInterleavedBufferAttribute || at.usage !== 35044) return;                    // 35044＝STATIC_DRAW
      var d = Object.getOwnPropertyDescriptor(at, "array"), a = d && d.value, v = VER.get(at); if (!a || a.length <= 256 || v === -1 || !BUF.has(a)) return;
      if (v === at.version) freeArr(at); else VER.set(at, at.version);
    }
    function rebuild(t, W, H) {
      var gl = renderer.getContext(), old = gl.getParameter(gl.FRAMEBUFFER_BINDING), fb = gl.createFramebuffer(), px = new Uint8Array(W * H * 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, P.get(t).__webglTexture, 0);
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
      gl.bindFramebuffer(gl.FRAMEBUFFER, old); gl.deleteFramebuffer(fb);
      var cv = document.createElement("canvas"), g, id, y; cv.width = W; cv.height = H; g = cv.getContext("2d"); id = g.createImageData(W, H);
      for (y = 0; y < H; y++) id.data.set(px.subarray(y * W * 4, (y + 1) * W * 4), (t.flipY ? H - 1 - y : y) * W * 4);
      g.putImageData(id, 0, 0); st.rebuilt++; return cv;
    }
    function own(t, v) { Object.defineProperty(t, "image", { configurable: true, enumerable: true, writable: true, value: v }); }
    function cvUrl(im) { return im.tagName === "IMG" && /^(https?|\/)/.test(im.src) ? im.src : im.__mfUrl; }   // 圖檔的網址：world-far.js 之後照網址重讀
    function free(t) {
      var cv = t.image, W = cv.width, H = cv.height, ref = new w.WeakRef(cv); cv = null; t.__mfWH = [W, H]; t.__mfUrl = cvUrl(t.image) || null;
      Object.defineProperty(t, "image", { configurable: true, enumerable: true,
        get: function () { var c = ref.deref(); if (!c) own(t, c = rebuild(t, W, H)); return c; }, set: function (v) { own(t, v); } });
      st.freed++; st.mb += W * H * 4 / 1048576; w.__mfArraysFreed = true;
    }
    function check(t) {
      if (!t || !t.isTexture) return;
      var d = Object.getOwnPropertyDescriptor(t, "image"), c = d && d.value;                  // 已放開的貼圖是 getter，沒有 value
      if (!c || !(c.tagName === "CANVAS" || (c.tagName === "IMG" && c.complete && cvUrl(c)) || (w.ImageBitmap && c instanceof w.ImageBitmap)) || !c.width || !c.height || t.premultiplyAlpha) return;
      var p = P.get(t); if (p.__webglTexture && p.__version === t.version) free(t);
    }
    st.sweep = function () {
      var seen = new Set();
      function mat(m) { if (!m || seen.has(m)) return; seen.add(m); var k; for (k in m) check(m[k]); if (m.uniforms) for (k in m.uniforms) check(m.uniforms[k] && m.uniforms[k].value); var U = P.get(m).uniforms; if (U && U !== m.uniforms) for (k in U) check(U[k] && U[k].value); }
      [ctx.root, ctx.live].forEach(function (g) { if (g) g.children.forEach(function (ch) { if (ch.userData.zone) return; ch.traverse(function (o) { if (Array.isArray(o.material)) o.material.forEach(mat); else mat(o.material); if (arrOn && o.geometry && !o.isSkinnedMesh) { var ge = o.geometry; for (var n in ge.attributes) checkArr(ge.attributes[n]); checkArr(ge.index); if (o.isInstancedMesh) { checkArr(o.instanceMatrix); checkArr(o.instanceColor); } } }); }); });   // 按需載入的區域整組釋放，不用放開原稿
      var h = hero && hero(); if (h) { if (h.rig && h.rig.gltf && h.rig.gltf.parser) h.rig.gltf.parser = null; st.player(h.object); }   // parser 抓著整個模型原始檔（約 8 MB），讀完就用不到
    };
    st.player = function (root) { var seen = new Set(); root.traverse(function (o) { if (o.isMesh) [].concat(o.material).forEach(function (m) { if (!m || seen.has(m) || !m.isMeshStandardMaterial) return; seen.add(m); ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap"].forEach(function (k) { check(m[k]); }); }); }); };
    setInterval(st.sweep, 4000);
    return st;
  };
})(window);
