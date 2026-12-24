/* 換髮型、髮色：把原本的頭髮收成貼頭皮的形狀並染色，換上獨立的髮型網格（掛在頭骨頭上，跟著頭動）。
   資料由 character/tools/hairbuild.py 產生：
     models/hair/hair_m.json、hair_f.json  髮型網格（男、女各 4 款）與 6 種髮色
     models/hair/<boy|girl|earth_boy|earth_girl>_hair.json  該模型原本頭髮收成頭皮的新頂點、染色範圍
   用法：NS.Hair.attachFromUrl(THREE, rig, 模型網址, "款式.顏色", 資料資料夾)；款式 0＝原本髮型，顏色 1～6 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {};
  var cache = {}, VER = "2";   // 髮型資料改版時加一
  function getJ(url) { return cache[url] || (cache[url] = fetch(url + "?v=" + VER).then(function (r) { if (!r.ok) throw new Error(url + " " + r.status); return r.json(); })); }
  function dec(s, C) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new C(u.buffer); }

  /** 材質多三個頂點屬性：hairT 染成髮色、hairS 染成膚色（和斗篷的著色器修改可以疊加） */
  function patchTint(THREE, m, U) {
    m.__hairU = U;
    if (m.__hairPatched) return; m.__hairPatched = true;
    var prev = m.onBeforeCompile;
    m.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(this, sh, r);
      sh.uniforms.uHairC = m.__hairU.c; sh.uniforms.uHairSk = m.__hairU.s; sh.uniforms.uHairCl = m.__hairU.l;
      sh.vertexShader = "attribute vec2 hairT;\nvarying vec2 vHT;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvHT = hairT;");
      sh.fragmentShader = "varying vec2 vHT;\nuniform vec3 uHairC;\nuniform vec3 uHairSk;\nuniform vec2 uHairCl;\n" + sh.fragmentShader.replace("#include <map_fragment>",
        "#include <map_fragment>\n{ float hl = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));\n" +
        "  float hk = smoothstep(0.02, 0.2, vHT.x) * max(1.0 - smoothstep(0.13, 0.2, hl), smoothstep(0.85, 0.97, vHT.x));\n" +
        "  diffuseColor.rgb = mix(diffuseColor.rgb, mix(uHairC * 0.9, uHairSk, smoothstep(0.3, 0.7, vHT.y)), hk);\n  diffuseColor.rgb = mix(diffuseColor.rgb, mapTexelToLinear(texture2D(map, uHairCl)).rgb, smoothstep(0.02, 0.3, -vHT.y)); }")
        // 頭皮用平滑法線（不套舊頭髮的凹凸貼圖，也不受摺面影響）
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = normalize(mix(normal, normalize(vNormal), smoothstep(0.9, 0.98, vHT.x)));");
    };
    m.__pk = (m.__pk || "") + "|hairtint3";
    m.customProgramCacheKey = function () { return this.__pk; };
    m.needsUpdate = true;
  }

  /** 頭髮材質：沿髮流的髮束凹凸（大束＋細絲）、溝縫與底部陰影、柔和光澤；全部在著色器算，不用貼圖 */
  function hairMaterial(THREE, color) {
    var m = new THREE.MeshStandardMaterial({ color: color, roughness: 0.58, metalness: 0, side: THREE.DoubleSide });
    m.extensions = { derivatives: true };
    m.onBeforeCompile = function (sh) {
      sh.vertexShader = "attribute vec2 hairD;\nattribute vec2 hairA;\nvarying vec2 vHD;\nvarying vec2 vHA;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvHD = hairD; vHA = hairA;");
      sh.fragmentShader = "varying vec2 vHD;\nvarying vec2 vHA;\n" +
        "float hh(float i, float s) { return fract(sin(i * 12.9898 + s * 78.233) * 43758.5453); }\n" +
        // 一圈 K 束，每束寬窄不同；回傳（圓弧剖面的高度, 對 a 的斜率）
        "float hj(float i, float K, float s) { return i + hh(mod(i + K, K), s) * 0.5 - 0.25; }\n" +
        "vec2 hb(float a, float K, float s) { float x = a * K, i = floor(x), b0 = hj(i, K, s), b1 = hj(i + 1.0, K, s);\n" +
        "  if (x < b0) { b1 = b0; b0 = hj(i - 1.0, K, s); } else if (x > b1) { b0 = b1; b1 = hj(i + 2.0, K, s); }\n" +
        "  float q = 2.0 * (x - b0) / (b1 - b0) - 1.0, q2 = q * q; return vec2(1.0 - q2 * q2, -8.0 * q2 * q / (b1 - b0) * K); }\n" +
        sh.fragmentShader
          .replace("#include <map_fragment>", "#include <map_fragment>\n" +
            "float hr = max(length(vHD), 0.02), ha = atan(vHD.y, vHD.x) / 6.2831853 + 0.5;\n" +
            "float hfd = smoothstep(0.12, 0.5, hr) * vHA.y;\n" +                                    // 髮旋中心淡掉，避免擠成一點
            "vec2 hdx = dFdx(vHD), hdy = dFdy(vHD);\n" +
            "vec2 hda = vec2(vHD.x * hdx.y - vHD.y * hdx.x, vHD.x * hdy.y - vHD.y * hdy.x) / (6.2831853 * hr * hr);\n" +   // 角度在畫面上的變化（解析式，不會鋸齒）
            "float hw = length(hda);\n" +
            "float hfc = clamp(1.5 - hw * 26.0 * 3.0, 0.0, 1.0) * hfd, hfa = clamp(1.4 - hw * 88.0 * 3.0, 0.0, 1.0) * hfd;\n" +   // 離遠時紋路淡掉，不閃爍
            "vec2 hC = hb(ha, 26.0, 1.0), hF = hb(ha, 88.0, 2.0);\n" +
            "vec2 hG = (hC.y * 0.0034 * hfc + hF.y * 0.00045 * hfa) * hda;\n" +
            "float hSh = mix(0.9, mix(0.55, 1.04, hC.x), hfc) * mix(0.97, mix(0.9, 1.02, hF.x), hfa);\n" +
            "diffuseColor.rgb *= hSh * mix(0.42, 1.08, smoothstep(0.1, 0.95, vHA.x)) * (gl_FrontFacing ? 1.0 : 0.5);")
          .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" +
            "{ vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); float hs = 0.9 * (length(px) + length(py));\n" +
            "  vec3 r1 = cross(py, normal), r2 = cross(normal, px); float dt = dot(px, r1);\n" +
            "  vec3 gr = sign(dt) * (clamp(hG.x, -hs, hs) * r1 + clamp(hG.y, -hs, hs) * r2);\n" +
            "  normal = normalize(abs(dt) * normal - gr); }");
    };
    m.customProgramCacheKey = function () { return "hairstrand3"; };
    return m;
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
      var tt = new Float32Array(mk.n * 2), ti = dec(mk.ti, Uint32Array), tv = dec(mk.tv, Uint8Array), sv = dec(mk.sv, Int8Array);
      for (i = 0; i < ti.length; i++) { tt[ti[i] * 2] = tv[i] / 255; tt[ti[i] * 2 + 1] = sv[i] / 127; }
      G.setAttribute("hairT", new THREE.BufferAttribute(tt, 2));
      var dr = dec(mk.drop, Uint32Array), ix = G.index;
      for (i = 0; ix && i < dr.length; i++) for (k = 1; k < 3; k++) ix.setX(dr[i] * 3 + k, ix.getX(dr[i] * 3));
      skin.geometry = G; G0.dispose();
      var U = { c: { value: hc }, s: { value: new THREE.Color().setRGB(mk.skin[0], mk.skin[1], mk.skin[2]).convertSRGBToLinear() }, l: { value: new THREE.Vector2(mk.cuv[0], mk.cuv[1]) } };
      (Array.isArray(skin.material) ? skin.material : [skin.material]).forEach(function (m) { patchTint(THREE, m, U); });
      // 2. 新髮型：對齊頭顱中心 → 頭骨頭座標，掛在頭上
      var geo = new THREE.BufferGeometry(), P16 = dec(S.p, Int16Array), P = new Float32Array(P16.length), n8 = dec(S.n, Int8Array), N = new Float32Array(n8.length);
      for (i = 0; i < P.length; i += 3) {
        P[i] = P16[i] / 30000 + mk.c[0]; P[i + 1] = P16[i + 1] / 30000 + mk.c[1]; P[i + 2] = P16[i + 2] / 30000;
        N[i] = n8[i] / 127; N[i + 1] = n8[i + 1] / 127; N[i + 2] = n8[i + 2] / 127;
      }
      var d16 = dec(S.d, Int16Array), D = new Float32Array(d16.length); for (i = 0; i < D.length; i++) D[i] = d16[i] / 6000;
      geo.setAttribute("position", new THREE.BufferAttribute(P, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(N, 3));
      geo.setAttribute("hairD", new THREE.BufferAttribute(D, 2)); geo.setAttribute("hairA", new THREE.BufferAttribute(dec(S.a, Uint8Array), 2, true));
      geo.setIndex(new THREE.BufferAttribute(dec(S.i, Uint16Array), 1));
      var hi = skin.skeleton.bones.indexOf(head);
      geo.applyMatrix4(new THREE.Matrix4().copy(skin.skeleton.boneInverses[hi]).multiply(skin.bindMatrix));
      var mat = hairMaterial(THREE, hc);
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
