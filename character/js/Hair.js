/* 換髮型、髮色：把原本的頭髮收成貼頭皮的形狀並染色，換上獨立的髮型網格（掛在頭骨頭上，跟著頭動）。
   資料由 character/tools/hairbuild.py 產生：
     models/hair/hair_m.json、hair_f.json  髮型網格（男、女各 4 款）與 6 種髮色
     models/hair/<boy|girl|earth_boy|earth_girl>_hair.json  該模型原本頭髮收成頭皮的新頂點、染色範圍
   用法：NS.Hair.attachFromUrl(THREE, rig, 模型網址, "款式.顏色", 資料資料夾)；款式 0＝原本髮型，顏色 1～6 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {};
  var cache = {}, VER = "1";   // 髮型資料改版時加一
  function getJ(url) { return cache[url] || (cache[url] = fetch(url + "?v=" + VER).then(function (r) { if (!r.ok) throw new Error(url + " " + r.status); return r.json(); })); }
  function dec(s, C) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new C(u.buffer); }

  /** 材質多三個頂點屬性：hairT 染成髮色、hairS 染成膚色（和斗篷的著色器修改可以疊加） */
  function patchTint(THREE, m, U) {
    m.__hairU = U;
    if (m.__hairPatched) return; m.__hairPatched = true;
    var prev = m.onBeforeCompile;
    m.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(this, sh, r);
      sh.uniforms.uHairC = m.__hairU.c; sh.uniforms.uHairSk = m.__hairU.s;
      sh.vertexShader = "attribute vec2 hairT;\nvarying vec2 vHT;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvHT = hairT;");
      sh.fragmentShader = "varying vec2 vHT;\nuniform vec3 uHairC;\nuniform vec3 uHairSk;\n" + sh.fragmentShader.replace("#include <map_fragment>",
        "#include <map_fragment>\n{ float hl = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));\n" +
        "  float hk = smoothstep(0.02, 0.2, vHT.x) * max(1.0 - smoothstep(0.13, 0.2, hl), smoothstep(0.85, 0.97, vHT.x));\n" +
        "  diffuseColor.rgb = mix(diffuseColor.rgb, mix(uHairC * 0.9, uHairSk, smoothstep(0.3, 0.7, vHT.y)), hk); }");
    };
    m.__pk = (m.__pk || "") + "|hairtint";
    m.customProgramCacheKey = function () { return this.__pk; };
    m.needsUpdate = true;
  }

  function parse(spec) {
    var a = String(spec || "").split("."), s = parseInt(a[0], 10) || 0, c = parseInt(a[1], 10) || 1;
    return { style: Math.max(0, Math.min(4, s)), color: Math.max(1, Math.min(6, c)) };
  }
  /** 網址 hair=m2.3_f1.4（男生款式.顏色_女生款式.顏色）；也接受單一 "2.3"（男女同號） */
  function pick(spec, g) {
    var hit = String(spec || "").split("_").filter(function (x) { return x.charAt(0) === g; })[0];
    return hit ? hit.slice(1) : /^\d/.test(spec || "") ? spec : "0";
  }
  function modelName(url) {
    var n = String(url || "").split("?")[0].split("/").pop().replace(/\.gltf\.json$/, "");
    return /^(boy|girl|earth_boy|earth_girl)$/.test(n) ? n : null;
  }

  function attachFromUrl(THREE, rig, modelUrl, spec, base) {
    var name = modelName(modelUrl), g = /girl/.test(name || "") ? "f" : "m", o = parse(pick(spec, g));
    if (rig.__hair) { try { rig.__hair.remove(); } catch (e) {} rig.__hair = null; }
    if (!o.style || !name) return Promise.resolve(null);
    return Promise.all([getJ(base + "hair_" + g + ".json"), getJ(base + name + "_hair.json")]).then(function (r) {
      var set = r[0], mk = r[1], S = set.styles[o.style - 1];
      if (!S) return null;
      var skin = null;
      (rig.meshes || []).forEach(function (m) { if (m.isSkinnedMesh && m.geometry.attributes.position.count === mk.n) skin = m; });
      var head = rig.bones && rig.bones.Head;
      if (!skin || !head) return null;
      var hex = function (h) { var c = new THREE.Color("#" + h); c.convertSRGBToLinear(); c.r = Math.max(c.r, 0.012); c.g = Math.max(c.g, 0.011); c.b = Math.max(c.b, 0.011); return c; }   /* 純黑留一點亮度，看得出髮絲起伏 */, hc = hex(set.colors[o.color - 1]);
      // 1. 原本的頭髮收成貼著頭皮的形狀，染成新髮色（髮尾收到脖子、染成膚色）
      var G0 = skin.geometry, G = G0.clone(), i, k;
      var id = dec(mk.idx, Uint32Array), qp = dec(mk.pos, Int16Array), qn = dec(mk.nor, Int16Array), pa = G.attributes.position, na = G.attributes.normal;
      for (i = 0; i < id.length; i++) {
        pa.setXYZ(id[i], qp[i * 3] / 30000, qp[i * 3 + 1] / 30000, qp[i * 3 + 2] / 30000);
        if (na) na.setXYZ(id[i], qn[i * 3] / 32000, qn[i * 3 + 1] / 32000, qn[i * 3 + 2] / 32000);
      }
      var tt = new Float32Array(mk.n * 2), ti = dec(mk.ti, Uint32Array), tv = dec(mk.tv, Uint8Array), sv = dec(mk.sv, Uint8Array);
      for (i = 0; i < ti.length; i++) { tt[ti[i] * 2] = tv[i] / 255; tt[ti[i] * 2 + 1] = sv[i] / 255; }
      G.setAttribute("hairT", new THREE.BufferAttribute(tt, 2));
      var dr = dec(mk.drop, Uint32Array), ix = G.index;
      for (i = 0; ix && i < dr.length; i++) for (k = 1; k < 3; k++) ix.setX(dr[i] * 3 + k, ix.getX(dr[i] * 3));
      skin.geometry = G; G0.dispose();
      var U = { c: { value: hc }, s: { value: new THREE.Color().setRGB(mk.skin[0], mk.skin[1], mk.skin[2]).convertSRGBToLinear() } };
      (Array.isArray(skin.material) ? skin.material : [skin.material]).forEach(function (m) { patchTint(THREE, m, U); });
      // 2. 新髮型：對齊頭顱中心 → 頭骨頭座標，掛在頭上
      var geo = new THREE.BufferGeometry(), P = dec(S.p, Float32Array), N = dec(S.n, Float32Array);
      for (i = 0; i < P.length; i += 3) { P[i] += mk.c[0]; P[i + 1] += mk.c[1]; }
      geo.setAttribute("position", new THREE.BufferAttribute(P, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(N, 3));
      geo.setIndex(new THREE.BufferAttribute(dec(S.i, Uint16Array), 1));
      var hi = skin.skeleton.bones.indexOf(head);
      geo.applyMatrix4(new THREE.Matrix4().copy(skin.skeleton.boneInverses[hi]).multiply(skin.bindMatrix));
      var mat = new THREE.MeshStandardMaterial({ color: hc, roughness: 0.62, metalness: 0, side: THREE.DoubleSide });
      var mesh = new THREE.Mesh(geo, mat); mesh.name = "HairStyle"; mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
      head.add(mesh);
      var h = { mesh: mesh, remove: function () { head.remove(mesh); geo.dispose(); mat.dispose(); } };
      rig.__hair = h; return h;
    }).catch(function (e) { console.error("髮型載入失敗", e); return null; });
  }

  /** 遊戲頁用：從網址讀 hair 參數套用（沒有設定就什麼都不做） */
  function apply(THREE, rig, modelUrl, base) {
    var h = new URLSearchParams(w.location.search).get("hair");
    return h ? attachFromUrl(THREE, rig, modelUrl, h, base) : Promise.resolve(null);
  }
  NS.Hair = { attachFromUrl: attachFromUrl, apply: apply };
})(window);
