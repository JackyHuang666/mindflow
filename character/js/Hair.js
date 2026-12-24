/* 換髮型、髮色：把原本貼在頭上的頭髮藏起來，換上獨立的髮型網格（掛在頭骨頭上，跟著頭動）。
   資料由 character/tools/hairbuild.py 產生：
     models/hair/hair_m.json、hair_f.json  髮型網格（男、女各 4 款）與 6 種髮色
     models/hair/<boy|girl|earth_boy|earth_girl>_hair.json  該模型要藏起來的原本頭髮頂點、髮型位移
   用法：NS.Hair.attachFromUrl(THREE, rig, 模型網址, "款式.顏色", 資料資料夾)；款式 0＝原本髮型，顏色 1～6 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {};
  var cache = {};
  function getJ(url) { return cache[url] || (cache[url] = fetch(url).then(function (r) { if (!r.ok) throw new Error(url + " " + r.status); return r.json(); })); }
  function dec(s, C) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new C(u.buffer); }

  /** 讓材質多一個頂點屬性 hairHide，值大於 0.5 的地方不畫（和斗篷的著色器修改可以疊加） */
  function patchHide(m) {
    if (m.__hairPatched) return; m.__hairPatched = true;
    var prev = m.onBeforeCompile;
    m.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(this, sh, r);
      sh.vertexShader = "attribute float hairHide;\nvarying float vHH;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvHH = hairHide;");
      sh.fragmentShader = "varying float vHH;\n" + sh.fragmentShader.replace("void main() {", "void main() {\nif (vHH > 0.5) discard;");
    };
    m.__pk = (m.__pk || "") + "|hairhide";
    m.customProgramCacheKey = function () { return this.__pk; };
    m.needsUpdate = true;
  }

  function parse(spec) {
    var a = String(spec || "").split("."), s = parseInt(a[0], 10) || 0, c = parseInt(a[1], 10) || 1;
    return { style: Math.max(0, Math.min(4, s)), color: Math.max(1, Math.min(6, c)) };
  }
  function modelName(url) {
    var n = String(url || "").split("?")[0].split("/").pop().replace(/\.gltf\.json$/, "");
    return /^(boy|girl|earth_boy|earth_girl)$/.test(n) ? n : null;
  }

  function attachFromUrl(THREE, rig, modelUrl, spec, base) {
    var o = parse(spec), name = modelName(modelUrl);
    if (rig.__hair) { try { rig.__hair.remove(); } catch (e) {} rig.__hair = null; }
    if (!o.style || !name) return Promise.resolve(null);
    var g = /girl/.test(name) ? "f" : "m";
    return Promise.all([getJ(base + "hair_" + g + ".json"), getJ(base + name + "_hair.json")]).then(function (r) {
      var set = r[0], mk = r[1], S = set.styles[o.style - 1];
      if (!S) return null;
      var skin = null;
      (rig.meshes || []).forEach(function (m) { if (m.isSkinnedMesh && m.geometry.attributes.position.count === mk.n) skin = m; });
      var head = rig.bones && rig.bones.Head;
      if (!skin || !head) return null;
      // 1. 藏起原本的頭髮
      var flag = new Float32Array(mk.n), idx = dec(mk.idx, Uint32Array);
      for (var i = 0; i < idx.length; i++) flag[idx[i]] = 1;
      skin.geometry.setAttribute("hairHide", new THREE.BufferAttribute(flag, 1));
      (Array.isArray(skin.material) ? skin.material : [skin.material]).forEach(patchHide);
      // 2. 新髮型：模型座標 → 頭骨頭座標，掛在頭上
      var geo = new THREE.BufferGeometry(), P = dec(S.p, Float32Array), N = dec(S.n, Float32Array);
      for (i = 0; i < P.length; i += 3) { P[i] += mk.off[0]; P[i + 1] += mk.off[1]; P[i + 2] += mk.off[2]; }
      geo.setAttribute("position", new THREE.BufferAttribute(P, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(N, 3));
      geo.setIndex(new THREE.BufferAttribute(dec(S.i, Uint16Array), 1));
      var hi = skin.skeleton.bones.indexOf(head);
      geo.applyMatrix4(new THREE.Matrix4().copy(skin.skeleton.boneInverses[hi]).multiply(skin.bindMatrix));
      var mat = new THREE.MeshStandardMaterial({ color: new THREE.Color("#" + set.colors[o.color - 1]), roughness: 0.62, metalness: 0, side: THREE.DoubleSide });
      var mesh = new THREE.Mesh(geo, mat); mesh.name = "HairStyle"; mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
      head.add(mesh);
      var h = { mesh: mesh, remove: function () { head.remove(mesh); geo.dispose(); mat.dispose(); skin.geometry.deleteAttribute("hairHide"); } };
      rig.__hair = h; return h;
    }).catch(function (e) { console.error("髮型載入失敗", e); return null; });
  }

  NS.Hair = { attachFromUrl: attachFromUrl, parse: parse, COLORS: ["349275", "e7602c", "d368e7", "000000", "57a0e7", "adebef"], COLOR_NAMES: ["青綠", "橘紅", "紫", "黑", "藍", "淺青"],
    STYLES: { f: ["馬尾", "瀏海鮑伯", "雙丸子", "側邊低丸子"], m: ["側分油頭", "尖刺短髮", "俐落短髮", "波浪中長髮"] } };
})(window);
