/*!
 * world-eco-monsters.js — GM 素材庫「怪獸」頁籤：練習場的怪獸當成場景擺設
 *   模型、貼圖、身高都讀 character/monsters/monsters.js（和練習場同一份）；只站在原地待機，不追擊、不攻擊，也不能被打，會擋路。
 *   第一次用到才下載；同一種共用幾何、材質、貼圖，每隻各自一副骨架。手機、低畫質用小尺寸貼圖（_s）。
 *   省效能：離鏡頭 32 m 以外不動（骨架不算），85 m 以外不畫；畫面外由外框裁切。
 *   設成「可戰鬥」的：離開佈置模式後這裡的擺設收起來（userData.off），改由 world-combat.js 的怪獸上場
 *   用法：MFWorld.monsters.list → 素材清單；load(THREE, 素材, { small, cast }) → Promise<{ group, circles }>；clone(素材原型) → group；tick(groups, camera, dt)
 */
(function (w) {
  "use strict";
  var MW = w.MFWorld = w.MFWorld || {}, MM = w.MF_MONSTERS; if (!MM) return;
  var BASE = "../character/monsters/", NEAR = 32, FAR = 85;
  var TRIS = { tree: 3000, vampire: 6000, giant: 3500, crystal: 2961, guard: 2500, dragon: 4000 }, ICON = { tree: "🌋", vampire: "🧛", giant: "🌳", crystal: "🪨", guard: "💎", dragon: "🐉" };
  var list = [], cur = null;
  MM.list.forEach(function (d) {
    if (!TRIS[d.id]) return;
    (d.variants || [null]).forEach(function (v) {
      list.push({ id: "mon_" + d.id + (v ? "_" + v.key : ""), name: d.name + (v ? "・" + v.zh : ""), cat: "怪獸", icon: ICON[d.id], mon: d, variant: v ? v.key : "", tris: TRIS[d.id], tex: v ? Object.assign({}, d.tex, { map: v.map }) : d.tex, mth: list.length });
    });
  });
  function cutHole(sh) { sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\n\tif (texelColor.a < 0.5) discard;"); }   // 貼圖透明處鏤空（吸血鬼的布料）
  var texs = {};
  function material(T, x, small) {
    var tl = new T.TextureLoader(), t = function (f, srgb) { if (!f) return null; if (small && x.small) f = f.replace(/\.webp$/, "_s.webp"); if (texs[f]) return texs[f]; var q = tl.load(BASE + f); if (srgb) q.encoding = T.sRGBEncoding; q.anisotropy = small ? 2 : 4; return (texs[f] = q); };
    var m = new T.MeshStandardMaterial({ map: t(x.map, true), normalMap: t(x.normal), roughness: 0.85, metalness: 0, skinning: true, side: x.cut || x.double ? T.DoubleSide : T.FrontSide });
    if (x.emissive) { m.emissive = new T.Color(1, 1, 1); m.emissiveMap = t(x.emissive, true); }
    if (x.cut) m.onBeforeCompile = cutHole; return m;
  }
  function pin(clip) { clip.tracks.forEach(function (t) { if (!/hips\.position$/i.test(t.name)) return; var v = t.values; for (var i = 3; i < v.length; i += 3) { v[i] = v[0]; v[i + 2] = v[2]; } }); return clip; }   // 原地待機：去掉水平位移

  function load(T, A, o) {
    var d = A.mon, dragon = d.boss === "dragon";
    var src = dragon ? new Promise(function (ok, no) { new T.GLTFLoader().load(BASE + d.model, function (g) { ok({ root: g.scene }); }, undefined, no); }) : w.MFChar.MixamoClip.load(T, BASE + d.model);
    return src.then(function (r) {
      var g = new T.Group(), body = dragon ? r.root : copy(r.root), clip = dragon ? null : pin(r.clip), mat = dragon ? null : material(T, A.tex, o.small); g.add(body);
      body.traverse(function (c) { if (!c.isMesh) return; if (mat) c.material = mat; else c.material.skinning = true; c.castShadow = o.cast !== false; c.receiveShadow = true; });
      g.userData.mon = { clip: clip, loop: !!d.idleLoop, dragon: dragon };
      if (clip) { var mx = new T.AnimationMixer(body); mx.clipAction(clip).play(); mx.update(0); }
      // 依站姿的蒙皮頂點量身高、貼齊地面、置中，並把外框寫回幾何（裁切、選取圈用；綁定姿勢的外框不可靠）
      var box = measure(T, g), k = d.height / Math.max(0.01, box.max.y - box.min.y); body.scale.multiplyScalar(k);
      body.position.set(body.position.x * k - (box.min.x + box.max.x) / 2 * k, body.position.y * k - box.min.y * k, body.position.z * k - (box.min.z + box.max.z) / 2 * k);
      box = measure(T, g);
      g.traverse(function (c) { if (!c.isSkinnedMesh) return; var b = c.geometry.boundingBox = box.clone().applyMatrix4(new T.Matrix4().copy(c.matrixWorld).invert()), s = c.geometry.boundingSphere = new T.Sphere(); b.getBoundingSphere(s); s.radius *= 1.15; c.frustumCulled = true; });
      return { group: g, circles: [{ x: 0, z: 0, r: d.radius * 0.85, b: 0, t: d.height }] };
    });
  }
  function measure(T, g) {
    var box = new T.Box3(), v = new T.Vector3(); g.updateMatrixWorld(true);
    g.traverse(function (c) { if (!c.isSkinnedMesh) return; var p = c.geometry.attributes.position, st = Math.max(1, Math.floor(p.count / 1500)); for (var i = 0; i < p.count; i += st) { v.fromBufferAttribute(p, i); c.boneTransform(i, v); box.expandByPoint(v.applyMatrix4(c.matrixWorld)); } });
    return box;
  }
  /** 複製含骨架的模型：骨頭對應到複製出來的骨頭 */
  function copy(src) {
    var map = new Map(), pair = [], dst = src.clone(true);
    (function walk(a, b) { map.set(a, b); if (b.isSkinnedMesh) pair.push([a, b]); for (var i = 0; i < a.children.length; i++) walk(a.children[i], b.children[i]); })(src, dst);
    pair.forEach(function (p) { var sk = p[0].skeleton.clone(); sk.bones = p[0].skeleton.bones.map(function (b) { return map.get(b) || b; }); p[1].bind(sk, p[0].bindMatrix.clone()); });
    return dst;
  }
  function clone(g0) { var g = copy(g0); g.userData = { mon: g0.userData.mon, t: Math.random() * 9 }; return g; }

  /* 噴火龍沒有動作檔：呼吸、擺頭、擺尾、翅膀微動（在骨頭的靜止姿勢上疊加小角度） */
  var SWAY = [["Spine_3", 0.03, 0.05, 0.6, 0], ["Head_0", 0.03, 0.06, 0.6, 0.5], ["Head_1", -0.03, 0.06, 0.6, 1], ["bone_1", 0, 0.04, 0.9, 0]], q1, q2, E;
  function dragon(T, g, t) {
    var S = g.userData.sway; q1 = q1 || new T.Quaternion(); q2 = q2 || new T.Quaternion(); E = E || new T.Euler();
    if (!S) {
      S = g.userData.sway = []; g.updateMatrixWorld(true); g.getWorldQuaternion(q2).invert();
      g.traverse(function (b) { if (b.isBone) SWAY.forEach(function (s) { if (b.name.replace(/^tripo:*_?/, "") === s[0]) { var P = b.parent.getWorldQuaternion(new T.Quaternion()).premultiply(q2); S.push({ b: b, s: s, P: P, Pi: P.clone().invert(), q0: b.quaternion.clone() }); } }); });
    }
    S.forEach(function (o) { var s = o.s; q1.setFromEuler(E.set(s[1] * Math.sin(t * 1.7), s[2] * Math.sin(t * s[3] - s[4]), 0)); o.b.quaternion.copy(o.Pi).multiply(q1).multiply(o.P).multiply(o.q0); });
  }
  function tick(T, groups, camera, dt) {
    groups.forEach(function (g) {
      var u = g.userData, m = u.mon; if (u.off) { g.visible = false; return; } var D = g.position.distanceTo(camera.position); g.visible = D < FAR * Math.max(1, g.scale.x); if (!g.visible || D > NEAR * Math.max(1, g.scale.x)) return;
      if (m.dragon) { u.t += dt; dragon(T, g, u.t); return; }
      if (!u.mx) { u.mx = new T.AnimationMixer(g.children[0]); var a = u.mx.clipAction(m.clip); a.play(); a.time = m.loop ? u.t % m.clip.duration : 0; if (!m.loop) a.paused = true; u.mx.update(0); return; }   // 沒有循環待機動作的（樹妖、吸血鬼）停在站姿，和練習場一樣
      if (m.loop) u.mx.update(dt);
    });
  }
  /** 這款素材的怪獸設定（含 GM「怪獸資訊」調整過的重生時間） */
  function def(id) { var a = list.filter(function (q) { return q.id === id; })[0]; cur = cur || MM.merged(MM.load()); return a && cur.filter(function (d) { return d.id === a.mon.id; })[0]; }
  MW.monsters = { list: list, def: def, load: load, clone: clone, tick: tick };
})(window);
