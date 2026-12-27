/* 元素導師換髮型。網址 hair=<男生款式>_<女生款式>（例 hair=neat_pony，0＝原本髮型），由主畫面依「我的穿搭」帶進來。
   有換髮型時：角色模型改用光頭版（models/bald_*），再把髮型網格（models/hair/<款式>.json）掛在頭骨上；沒換就完全照舊。
   這支要放在 models.js 後面：載入時就把導師的模型設定換好，練習場、3D 學院不用各自判斷。
   用法：NS.Hair.attach(THREE, rig, 模型設定 m, "models/")（m.hair 有值才作用） */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {};
  var STYLES = { m: ["pomp", "spiky", "neat", "wavy"], f: ["bob", "pony", "buns2", "bunslow"] };
  var VER = "2", COLOR = 0x9c6a4a, cache = {};

  function get(url) { return w.fetch(url).then(function (r) { if (!r.ok) throw new Error(url + " " + r.status); return r.json(); }); }
  function load(url) { return cache[url] || (cache[url] = get(url).catch(function () { return get(url); }).catch(function (e) { delete cache[url]; throw e; })); }   // 網路不穩時再試一次，避免角色光頭
  function dec(s, C) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new C(u.buffer); }

  /** 依網址參數換掉導師的模型設定 */
  function dress(spec) {
    var a = String(spec || "").split("_"), want = { m: a[0], f: a[1] };
    (w.MFCHAR_MODELS || []).concat(w.MFCHAR_LAB_MODELS || []).forEach(function (m) {
      var k = /^(earth|water|fire|wind|light|wiz|sage|biz|school|teach|sci|story|ball|yoga|swim|bp)-(boy|girl)$/.exec(m.kind || m.id); if (!k) return;
      var g = k[2] === "girl" ? "f" : "m", st = want[g]; if (STYLES[g].indexOf(st) < 0) return;
      m.hair = st;
      var own = /^(biz|school|teach|sci|story|ball|yoga|swim|bp)$/.test(k[1]);                                           // 有自己身體模型的套裝（短上衣、長褲…）：光頭版也是自己的檔案，貼圖寫在模型檔裡
      m.url = "models/bald_" + (own ? k[1] + "_" : "") + k[2] + ".gltf.json?v=" + (own ? "1" : VER);
      if (g === "f") m.height = (m.height || 1) * 0.9534;                       // 載入時依檔案記錄的總高縮放：女生光頭版少了頭髮高度要補回；男生檔案的總高紀錄沒變，不用補
      if (g === "f") { if (!own) m.cloak = "models/bald_girl_cloak.json?v=" + VER; m.face = "models/bald_girl?v=" + VER + "b"; }   // 光頭女生的網格不同，披風、表情貼片的頂點資料跟著換
      if (k[1] !== "earth" && !own) m.tex = "models/bald_" + k[1] + "_" + k[2] + "_basecolor.jpg?v=" + VER;
    });
  }

  function material(THREE, body) {
    var c = new THREE.Color(COLOR); if (c.convertSRGBToLinear) c.convertSRGBToLinear();
    var b = (Array.isArray(body) ? body[0] : body) || {}, K = b.clearcoat != null && THREE.MeshPhysicalMaterial, o = { color: c, roughness: 0.62, metalness: 0, side: THREE.DoubleSide };
    if (K) { o.roughness = b.roughness; o.clearcoat = b.clearcoat; o.clearcoatRoughness = b.clearcoatRoughness; }   // 光澤直接沿用身體的黏土亮面，和原本髮型一致
    var m = new (K ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)(o); if (b.envMapIntensity != null) m.envMapIntensity = b.envMapIntensity;
    m.onBeforeCompile = function (sh) {                                          // hairA：髮束縫隙的陰影（1＝亮；大於 1.5＝分線）
      sh.vertexShader = "attribute float hairA;\nvarying float vHA;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvHA = hairA;");
      sh.fragmentShader = "varying float vHA;\n" + sh.fragmentShader.replace("#include <map_fragment>",
        "#include <map_fragment>\ndiffuseColor.rgb *= mix(vec3(0.58, 0.50, 0.47), vec3(1.0), smoothstep(0.0, 0.62, vHA)) * (gl_FrontFacing ? 1.0 : 0.5);\nif (vHA > 1.5) diffuseColor.rgb = vec3(0.62, 0.44, 0.32);");
    };
    m.customProgramCacheKey = function () { return "mfhair1"; };
    return m;
  }

  function attach(THREE, rig, m, base) {
    if (!m || !m.hair) return Promise.resolve(null);
    return load((base || "models/") + "hair/" + m.hair + ".json?v=" + VER).then(function (J) {
      var head = rig.bones && rig.bones.Head, skin = (rig.meshes || []).filter(function (x) { return x.isSkinnedMesh; })[0]; if (!head || !skin) return null;
      var p = dec(J.p, Int16Array), n = dec(J.n, Int8Array), a = dec(J.a, Uint8Array), P = new Float32Array(p.length), N = new Float32Array(p.length), A = new Float32Array(a.length), i;
      for (i = 0; i < p.length; i++) { P[i] = p[i] * J.unit; N[i] = n[i] / 127; }
      for (i = 0; i < a.length; i++) A[i] = a[i] / 120;
      var g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.BufferAttribute(N, 3)); g.setAttribute("hairA", new THREE.BufferAttribute(A, 1));
      g.setIndex(new THREE.BufferAttribute(dec(J.i, Uint16Array), 1));
      g.applyMatrix4(new THREE.Matrix4().copy(skin.skeleton.boneInverses[skin.skeleton.bones.indexOf(head)]).multiply(skin.bindMatrix));   // 模型座標 → 頭骨座標
      var mesh = new THREE.Mesh(g, material(THREE, skin.material)); mesh.name = "HairStyle"; mesh.castShadow = true; head.add(mesh);
      return mesh;
    }).catch(function (e) { console.error("髮型載入失敗", e); return null; });
  }

  var spec = null; try { spec = new URLSearchParams(w.location.search).get("hair"); } catch (e) {}
  if (spec) dress(spec);
  NS.Hair = { STYLES: STYLES, dress: dress, attach: attach };
})(window);
