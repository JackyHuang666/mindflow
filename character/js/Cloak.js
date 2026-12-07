/* 長斗篷飄動：跑步時斗篷下半部往後飄、帶一點波浪；走路輕微；停下來慢慢垂回。
   每個頂點的飄動權重（只有綠色斗篷、越低越大、背面最多）事先算好存在 models/earth_*_cloak.json，
   實際位移在頂點著色器的蒙皮之後做，不吃 CPU。 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {};
  function attach(THREE, rig, url, getState) {
    return fetch(url).then(function (r) { return r.json(); }).then(function (j) {
      var bin = atob(j.w), arr = new Float32Array(j.n);
      for (var i = 0; i < j.n; i++) arr[i] = bin.charCodeAt(i) / 255;
      var us = [];
      (rig.meshes || []).forEach(function (mesh) {
        var g = mesh.geometry; if (!g || !g.attributes.position || g.attributes.position.count !== j.n) return;
        g.setAttribute("flut", new THREE.BufferAttribute(arr, 1));
        var u = { uFl: { value: 0 }, uT: { value: 0 }, uBack: { value: new THREE.Vector3(0, 0, -1) } }; us.push(u);
        (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach(function (m) {
          m.onBeforeCompile = function (sh) {
            sh.uniforms.uFl = u.uFl; sh.uniforms.uT = u.uT; sh.uniforms.uBack = u.uBack;
            sh.vertexShader = "attribute float flut;\nuniform float uFl;\nuniform float uT;\nuniform vec3 uBack;\n" + sh.vertexShader.replace("#include <skinning_vertex>",
              "#include <skinning_vertex>\n" +
              "{ float f = flut * uFl; float ph = uT * 13.0 + position.y * 20.0 + position.x * 9.0;\n" +
              "  float d = max(0.5 - position.y, 0.0);\n" +                       // 離腰越遠飄得越多：整片往後掀起，約與身體成 45 度
              "  transformed += uBack * (f * d * (0.9 + 0.22 * sin(ph)));\n" +
              "  transformed.y += f * d * (0.32 + 0.08 * sin(ph * 0.8));\n" +
              "  transformed.xz += vec2(uBack.z, -uBack.x) * (f * d * 0.12 * sin(ph * 1.3 + 1.0)); }");
          };
          m.customProgramCacheKey = function () { return "cloakflut"; };
          m.needsUpdate = true;
        });
        var last = performance.now(), cur = 0, t = 0, qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
        mesh.onBeforeRender = function () {
          var now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
          var tg = +getState() || 0;
          cur += (tg - cur) * Math.min(1, dt * (tg > cur ? 6 : 3));
          t += dt * (0.6 + cur);
          u.uFl.value = cur; u.uT.value = t;
          // 「正後方」＝角色根節點朝向的反方向，換算到網格自己的座標（模型節點有旋轉，不能直接用 -Z）
          if (rig.root) { rig.root.getWorldQuaternion(qa); mesh.getWorldQuaternion(qb); u.uBack.set(0, 0, -1).applyQuaternion(qa).applyQuaternion(qb.invert()).setY(0).normalize(); }
        };
      });
      return us;
    });
  }
  NS.Cloak = { attach: attach };
})(window);
