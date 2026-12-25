/*!
 * MFWorld Tree Facade — 世界樹外觀的「單向保護色玻璃」，2026-12-25
 *   使用者規則：從室內可以清楚看到戶外；從戶外遠看是完整的樹皮（保護色），走近才看得到淡淡的窗框紋路。樹幹不開洞、不加突出物，外觀永遠是一棵完整的樹。
 *   c.treeFacade({ x, z, y 島的高度, rot, floors: [2F…7F 地板高度], top })：由 world-tree-isle.js 呼叫，回傳：
 *     group      樹幹縫隙後面的樹皮色外牆（半徑 15.14，剛好包住樓板邊緣與光條；只有朝外一面；鏡頭在室內時隱藏）
 *     patch(sh, 座標變數)  把窗框紋路加進材質：uWin 貼圖（橫軸＝角度 0～360°、縱軸＝高度 10～74 公尺；R＝窗框與窗櫺、G＝玻璃範圍），離鏡頭 NEAR 公尺內最清楚、FAR 公尺外完全消失
 *   WINS＝室內窗戶的真實角度 [起, 迄, 格數]，跟各樓層 world-tree-hall*.js 的窗戶一致；室內窗戶改了要一起改。
 *   室內往外看的部分由 world-tree-isle.js 的 VIEW／uSee 處理（人在室內時樹幹不畫）。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld; if (!NS || !NS.Ctx || !NS.hallBark) return;
  var M0 = 10, MH = 64, NEAR = 24, FAR = 62;
  var WINS = [[[214, 314, 6], [32, 62, 2]], [[197, 274, 3], [296, 356, 2]], [[19, 57, 2], [133, 203, 3], [308, 326, 1]], [[18, 60, 2], [130, 200, 3], [306, 323, 1]], [[18, 60, 2], [123, 146, 1], [224, 322, 4]], [[22, 60, 2], [132, 318, 7]]];
  NS.Ctx.prototype.treeFacade = function (o) {
    var c = this, THREE = c.THREE, low = c.low || c.phone, cv = document.createElement("canvas"); cv.width = low ? 2048 : 4096; cv.height = low ? 512 : 1024; var g = cv.getContext("2d"), X = function (d) { return d / 360 * cv.width; }, Y = function (y) { return (1 - (y - M0) / MH) * cv.height; }, S = cv.width / 4096; g.fillStyle = "#000"; g.fillRect(0, 0, cv.width, cv.height); g.globalCompositeOperation = "lighter"; g.lineJoin = g.lineCap = "round";
    // 每一格：下方上圓的窗、外框一粗一細、窗櫺
    WINS.forEach(function (Q, k) { var y = o.floors[k]; Q.forEach(function (q) { var bw = (q[1] - q[0]) / q[2]; for (var b = 0; b < q[2]; b++) { var a0 = q[0] + b * bw + 0.8, a1 = q[0] + (b + 1) * bw - 0.8, rd = Math.min(5.2, (a1 - a0) * 0.45), path = function (e) { g.beginPath(); g.moveTo(X(a0 + e), Y(y + 0.4 + e * 0.26)); g.lineTo(X(a0 + e), Y(y + 5.2)); g.bezierCurveTo(X(a0 + e), Y(y + 6.2 - e * 0.26), X(a0 + e + rd * 0.45), Y(y + 6.7 - e * 0.26), X(a0 + rd), Y(y + 6.7 - e * 0.26)); g.lineTo(X(a1 - rd), Y(y + 6.7 - e * 0.26)); g.bezierCurveTo(X(a1 - e - rd * 0.45), Y(y + 6.7 - e * 0.26), X(a1 - e), Y(y + 6.2 - e * 0.26), X(a1 - e), Y(y + 5.2)); g.lineTo(X(a1 - e), Y(y + 0.4 + e * 0.26)); g.closePath(); };
      path(0); g.fillStyle = "#00ff00"; g.fill(); g.strokeStyle = "#ff0000"; g.lineWidth = 3.8 * S; g.stroke(); path(0.7); g.strokeStyle = "#900000"; g.lineWidth = 2.2 * S; g.stroke(); g.save(); path(0.7); g.clip(); g.strokeStyle = "#a00000"; var nv = Math.max(2, Math.round((a1 - a0) / 5.5)); g.beginPath(); for (var n = 1; n < nv; n++) { var d = a0 + (a1 - a0) * n / nv; g.moveTo(X(d), Y(y)); g.lineTo(X(d), Y(y + 7)); } [1.9, 4.6].forEach(function (h) { g.moveTo(X(a0), Y(y + h)); g.lineTo(X(a1), Y(y + h)); }); g.stroke(); g.restore(); } }); });
    var tx = new THREE.CanvasTexture(cv); tx.minFilter = tx.magFilter = THREE.LinearFilter; tx.generateMipmaps = false;
    /** v＝世界樹區域座標的 varying（x、z 相對樹心，y 相對島面） */
    var patch = function (sh, v) { sh.uniforms.uWin = { value: tx }; sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uWin;\nvec2 wnK = vec2(0.0);").replace("#include <map_fragment>", "#include <map_fragment>\nif (" + v + ".y > 11.0 && " + v + ".y < 69.5) { float wnR = length(" + v + ".xz), wnD = 1.0 - smoothstep(" + NEAR + ".0, " + FAR + ".0, length(vViewPosition)); if (wnR > 14.5 && wnR < 46.0 && wnD > 0.0) wnK = texture2D(uWin, vec2(fract(atan(" + v + ".x, " + v + ".z) / 6.2831853 + 1.0), (" + v + ".y - " + M0 + ".0) / " + MH + ".0)).rg * wnD * (1.0 - smoothstep(27.0, 36.0, wnR)) * (1.0 - smoothstep(0.42, 0.72, abs(normalize(cross(dFdx(" + v + "), dFdy(" + v + "))).y))); }\ndiffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.80, 0.86, 0.88), wnK.g * 0.55);\ndiffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.55 + vec3(0.20, 0.145, 0.065), wnK.r * 0.46);").replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.34, wnK.g * 0.6);").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(0.05, 0.034, 0.013) * wnK.r;"); };

    var bk = NS.hallBark(c, low), wl = new THREE.CylinderGeometry(15.14, 15.14, o.top - o.floors[0], low ? 48 : 96, 1, true), wu = wl.attributes.uv; for (var i = 0; i < wu.count; i++) wu.setXY(i, wu.getX(i) * 22, wu.getY(i) * 2.2);
    var m = new THREE.MeshStandardMaterial({ map: bk.map, color: 0x2c2a10, roughness: 0.95, envMapIntensity: 0.3, emissiveMap: bk.map, emissive: 0x1c1a0a, emissiveIntensity: 0.3 }), cy = (o.top + o.floors[0]) / 2; m.onBeforeCompile = function (sh) { sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWn;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWn = vec3(position.x, position.y + " + cy.toFixed(3) + ", position.z);"); sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vWn;"); patch(sh, "vWn"); }; m.customProgramCacheKey = function () { return "treefacade"; };
    var G = new THREE.Mesh(wl, m); G.name = "TreeFacade"; G.position.set(o.x, o.y + cy, o.z); G.rotation.y = o.rot; G.receiveShadow = true; c.live.add(G);
    return { group: G, patch: patch };
  };
})(window);
