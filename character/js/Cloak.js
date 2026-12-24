/* 長斗篷飄動：跑步時斗篷下半部往後飄、帶一點波浪；走路輕微；停下來慢慢垂回。
   每個頂點的飄動權重（只有綠色斗篷、越低越大、背面最多）事先算好存在 models/earth_*_cloak.json，
   實際位移在頂點著色器的蒙皮之後做，不吃 CPU。 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {};
  function attach(THREE, rig, url, getState, opt) {
    return fetch(url).then(function (r) { return r.json(); }).then(function (j) {
      var bin = atob(j.w), arr = new Float32Array(j.n);
      for (var i = 0; i < j.n; i++) arr[i] = bin.charCodeAt(i) / 255;
      var tb = j.t ? atob(j.t) : "", tint = new Float32Array(j.n);
      for (i = 0; i < tb.length; i++) tint[i] = tb.charCodeAt(i) / 255;
      var us = [];
      (rig.meshes || []).forEach(function (mesh) {
        var g = mesh.geometry; if (!g || !g.attributes.position || g.attributes.position.count !== j.n) return;
        g.setAttribute("flut", new THREE.BufferAttribute(arr, 1)); g.setAttribute("ctint", new THREE.BufferAttribute(tint, 1));
        var u = { uFl: { value: 0 }, uT: { value: 0 }, uAng: { value: 0.785 }, uWave: { value: 1 }, uGreen: { value: new THREE.Color().fromArray((opt && opt.color) || j.green || [0.12, 0.25, 0.12]).convertSRGBToLinear() }, uPiv: { value: new THREE.Vector2(j.pivot ? j.pivot[0] : 0, j.pivot ? j.pivot[1] : 0.56) } }; us.push(u);
        (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach(function (m) {
          var po = m.onBeforeCompile;                              // 和換髮型的著色器修改疊加
          m.onBeforeCompile = function (sh, rr) {
            if (po) po.call(this, sh, rr);
            sh.uniforms.uFl = u.uFl; sh.uniforms.uT = u.uT; sh.uniforms.uPiv = u.uPiv; sh.uniforms.uAng = u.uAng; sh.uniforms.uWave = u.uWave; sh.uniforms.uGreen = u.uGreen;
            sh.vertexShader = "attribute float flut;\nattribute float ctint;\nvarying float vFlut;\nvarying float vTint;\nuniform float uFl;\nuniform float uT;\nuniform vec2 uPiv;\nuniform float uAng;\nuniform float uWave;\n" + sh.vertexShader.replace("#include <skinning_vertex>",
              "#include <skinning_vertex>\nvFlut = flut; vTint = ctint;\n" +
              "{ float f = flut * uFl; if (f > 0.0) {\n" +
              // 以肩膀高度、背後為軸，把背面斗篷整片往後轉（剛體旋轉，不拉伸，形狀不變），最多約 45 度，帶一點起伏
              "  float th = f * (uAng + uWave * 0.06 * sin(uT * 11.0 + position.y * 6.0));\n" +
              "  vec2 r = transformed.xy - uPiv; float c = cos(th), s = sin(th);\n" +
              "  transformed.xy = uPiv + vec2(r.x * c + r.y * s, -r.x * s + r.y * c); } }");
            // 斗篷內側（貼圖是米白色）改成和外側一樣的綠色；外側的綠色、金色刺繡不受影響
            sh.fragmentShader = "varying float vFlut;\nvarying float vTint;\nuniform vec3 uGreen;\n" + sh.fragmentShader.replace("#include <map_fragment>",
              "#include <map_fragment>\n" +
              "{ vec3 dc = diffuseColor.rgb; float mx = max(max(dc.r, dc.g), dc.b), mn = min(min(dc.r, dc.g), dc.b);\n" +
              "  float cream = smoothstep(0.06, 0.12, mn);\n" +
              "  float k = max(smoothstep(0.02, 0.12, vFlut), smoothstep(0.3, 0.7, vTint)); if (!gl_FrontFacing) cream = 1.0;\n" +
              "  diffuseColor.rgb = mix(dc, uGreen * (0.75 + 0.5 * dc.g / max(mx, 1e-3) * 0.5), cream * k); }");
          };
          m.side = THREE.DoubleSide;                              // 掀起來時看得到背面，背面也要畫
          m.__pk = (m.__pk || "") + "|cloakrot3"; m.customProgramCacheKey = function () { return this.__pk; };
          m.needsUpdate = true;
        });
        var last = performance.now(), cur = 0, t = 0, qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
        mesh.onBeforeRender = function () {
          var now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
          var tg = +getState() || 0;
          cur += (tg - cur) * Math.min(1, dt * (tg > cur ? 6 : 3));
          t += dt * (0.6 + cur);
          u.uFl.value = cur; u.uT.value = t;
          if (w.__cloakAng != null) u.uAng.value = w.__cloakAng * Math.PI / 180;   // 模擬頁的滑桿
          if (w.__cloakWave != null) u.uWave.value = w.__cloakWave;
        };
      });
      return us;
    });
  }
  NS.Cloak = { attach: attach };
})(window);
