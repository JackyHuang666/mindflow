/*!
 * MFWorld 貼圖原稿釋放（B-64 第 1 項，2026-12-27）
 *   手機／平板／低畫質：程式畫的貼圖（canvas）上傳到顯示卡後，不再由貼圖抓住原稿，讓瀏覽器回收那份記憶體。畫面不變。
 *   - 之後還會重畫的看板、校徽：畫它的程式自己留著 canvas，所以不會被回收，重畫照常。
 *   - 原稿已回收、又有程式要讀（GM 佈置複製貼圖等）：從顯示卡讀回來重建，不會變黑。
 *   - 3D 被系統回收後恢復：沿用 __mfArraysFreed，由 gl-guard.js 重新載入頁面。
 *   只處理地圖（ctx.root、ctx.live），不碰角色。開關：?tf=0 關閉。
 */
(function (w) {
  "use strict";
  var MW = w.MFWorld = w.MFWorld || {};
  MW.freeTextures = function (renderer, ctx) {
    var st = { freed: 0, mb: 0, rebuilt: 0 };
    if (!w.WeakRef || /[?&]tf=0(&|$)/.test(w.location.search)) return st;
    var P = renderer.properties;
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
    function free(t) {
      var cv = t.image, W = cv.width, H = cv.height, ref = new w.WeakRef(cv); cv = null;
      Object.defineProperty(t, "image", { configurable: true, enumerable: true,
        get: function () { var c = ref.deref(); if (!c) own(t, c = rebuild(t, W, H)); return c; }, set: function (v) { own(t, v); } });
      st.freed++; st.mb += W * H * 4 / 1048576; w.__mfArraysFreed = true;
    }
    function check(t) {
      if (!t || !t.isTexture) return;
      var d = Object.getOwnPropertyDescriptor(t, "image"), c = d && d.value;                  // 已放開的貼圖是 getter，沒有 value
      if (!c || c.tagName !== "CANVAS" || !c.width || !c.height || t.premultiplyAlpha) return;
      var p = P.get(t); if (p.__webglTexture && p.__version === t.version) free(t);
    }
    st.sweep = function () {
      var seen = new Set();
      function mat(m) { if (!m || seen.has(m)) return; seen.add(m); var k; for (k in m) check(m[k]); if (m.uniforms) for (k in m.uniforms) check(m.uniforms[k] && m.uniforms[k].value); }
      [ctx.root, ctx.live].forEach(function (g) { if (g) g.children.forEach(function (ch) { if (ch.userData.zone) return; ch.traverse(function (o) { if (Array.isArray(o.material)) o.material.forEach(mat); else mat(o.material); }); }); });   // 按需載入的區域整組釋放，不用放開原稿
    };
    setInterval(st.sweep, 4000);
    return st;
  };
})(window);
