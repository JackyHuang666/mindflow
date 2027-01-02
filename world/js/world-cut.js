/*!
 * MFWorld.cut — 室內鏡頭：擋在鏡頭與角色之間的桌子、樹幹變半透明（2027-01-02）
 *   用網點挖出一個橢圓：只影響比角色更靠近鏡頭的像素，所以地板、角色、後面的牆都不變。不換材質、不增加繪製次數。
 *   3D 學院室內與練習場戰鬥視角共用。要在建立任何材質之前載入。world.js 每格設定 v：x、y＝角色在畫面上的位置（像素）、z＝半徑（像素，0＝關閉）、w＝角色的距離。
 *   v 必須是一般物件（不是 THREE.Vector4）：UniformsUtils.clone 會保留同一份，改一次全部材質生效。
 */
(function (w) {
  "use strict";
  var T = w.THREE, NS = w.MFWorld = w.MFWorld || {}; if (!T) return;
  var v = NS.cut = { x: 0, y: 0, z: 0, w: 0 }, C = T.ShaderChunk, keep = "0.2";   // keep＝擋住的東西留下多少（0＝全透明）
  C.clipping_planes_pars_fragment += "\nuniform vec4 mfCut;\nfloat mfB2(vec2 a){ a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }\nfloat mfBay(vec2 a){ return mfB2(a * 0.5) * 0.25 + mfB2(a); }\n";
  C.clipping_planes_fragment += "\nif (mfCut.z > 0.0 && 1.0 / gl_FragCoord.w < mfCut.w) { vec2 mfQ = (gl_FragCoord.xy - mfCut.xy) / vec2(mfCut.z * 0.85, mfCut.z); if (mfBay(floor(gl_FragCoord.xy)) > mix(" + keep + ", 1.0, smoothstep(0.7, 1.0, length(mfQ)))) discard; }\n";
  ["basic", "lambert", "phong", "standard", "physical", "toon", "matcap"].forEach(function (k) { if (T.ShaderLib[k]) T.ShaderLib[k].uniforms.mfCut = { value: v }; });
  var q = new T.Vector3();
  /** 打開圓窗：p＝角色腳底位置，W、H＝目前畫布（或後製緩衝）的像素大小。畫完主畫面要把 cut.z 設回 0 */
  NS.cutFor = function (camera, p, W, H) {
    camera.updateMatrixWorld(); q.set(p.x, p.y + 0.95, p.z); var d = q.distanceTo(camera.position); q.project(camera);
    var r0 = H / 2 / Math.tan(camera.fov * Math.PI / 360) * 0.9 / d; v.z = Math.max(r0, H * 0.2);   // 離得遠也至少佔畫面高度四成；下緣固定在腳邊，不挖到地板
    v.x = (q.x + 1) / 2 * W; v.y = (q.y + 1) / 2 * H + v.z - r0; v.w = d - 0.95;
  };
})(window);
