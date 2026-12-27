/**
 * 角色手持道具（程式建模，不用另外下載模型）：法杖、魔法書
 *   MFChar.Props.attach(THREE, rig, ["staff", "book"], { base: "models/" })
 *   rig.props.staff / rig.props.book：THREE.Group，可 .visible 切換
 *   rig.props.glow(0～2)：法杖水晶亮度（技能用）
 * 道具在角色站姿時對準：法杖直立握在右手掌心、書立著拿在左手。
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {};

  function lin(THREE, hex) { var c = new THREE.Color(hex); return c.convertSRGBToLinear ? c.convertSRGBToLinear() : c; }   // 輸出是 sRGB，顏色先轉線性才不會偏淡
  function std(THREE, color, o) {
    return new THREE.MeshStandardMaterial(Object.assign({ color: lin(THREE, color), roughness: 0.75, metalness: 0 }, o || {}));
  }

  /** 法杖：原點在握把（手掌）位置，往上 +Y。總長約 0.9（角色身高 1） */
  /* 元素造型（opts.style）：metal 金屬色、crystal/glow 水晶色、shape: "hex"（六角水晶）｜"drop"（水滴）、
     shape: "flame"（火新版：尖瓣金冠＋多面紅晶）、extra: "wings"（風：翅膀）｜"star"（火舊版：星形框）、book 書背色、cover 封面圖 */
  function makeStaff(THREE, S) {
    S = S || {};
    var g = new THREE.Group(); g.name = "Prop_staff";
    if (S.shape === "pointer") {                                       // 溫柔老師：細長的木製指讀棒（下粗上細、頂端圓頭），沒有水晶
      var pw = std(THREE, 0x6d4634, { roughness: 0.6 }), pp = [[0, -0.070], [0.0062, -0.069], [0.0074, -0.064], [0.0072, -0.02], [0.0060, 0.06], [0.0044, 0.166], [0.0046, 0.172], [0.0062, 0.177], [0.0064, 0.182], [0.0046, 0.187], [0, 0.189]];
      var pm = new THREE.Mesh(new THREE.LatheGeometry(pp.map(function (q) { return new THREE.Vector2(q[0], q[1]); }), 14), pw); pm.castShadow = true; g.add(pm);
      g.userData.own = g.userData.short = true; g.userData.tilt = -0.19; g.userData.tiltQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -0.19);                  // 站著時尖端往外斜
      return g;
    }
    if (S.shape === "flask") {                                         // 小小科學家：錐形燒瓶（握住瓶頸，瓶身在拳頭下方），裝半瓶藍色藥水
      var V2 = function (q) { return new THREE.Vector2(q[0], q[1]); }, lathe = function (p, m, o) { var x = new THREE.Mesh(new THREE.LatheGeometry(p.map(V2), 32), m); x.renderOrder = o || 0; g.add(x); return x; };
      var glass = new THREE.MeshPhysicalMaterial({ color: lin(THREE, 0xc4ecf5), roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, opacity: 0.36, depthWrite: false, side: THREE.DoubleSide });
      var liq = new THREE.MeshPhysicalMaterial({ color: lin(THREE, 0x1fa9e6), roughness: 0.18, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, emissive: lin(THREE, 0x0a6fae), emissiveIntensity: 0.35 });
      lathe([[0, -0.0935], [0.040, -0.0935], [0.0455, -0.0915], [0.0468, -0.087], [0.0435, -0.077], [0.0290, -0.053], [0, -0.053]], liq).castShadow = true;                                    // 藥水
      lathe([[0, -0.0965], [0.042, -0.0965], [0.0485, -0.0940], [0.0498, -0.0875], [0.0465, -0.0770], [0.0180, -0.0300], [0.0142, -0.0200], [0.0138, 0.0420], [0.0150, 0.0455]], glass, 2);   // 瓶身
      var rim = new THREE.Mesh(new THREE.TorusGeometry(0.0158, 0.0030, 10, 28), new THREE.MeshPhysicalMaterial({ color: lin(THREE, 0xd8f3f8), roughness: 0.1, clearcoat: 1, transparent: true, opacity: 0.75 })); rim.rotation.x = Math.PI / 2; rim.position.y = 0.0470; rim.renderOrder = 3; g.add(rim);      // 瓶口
      var bub = std(THREE, 0x9be3fb, { roughness: 0.3 }); [[0.030, -0.066, 0.0165, 0.0030], [-0.012, -0.064, 0.0325, 0.0022], [0.013, -0.074, 0.0395, 0.0026]].forEach(function (b) { var m = new THREE.Mesh(new THREE.SphereGeometry(b[3], 10, 8), bub); m.position.set(b[0], b[1], b[2]); g.add(m); });
      g.userData.own = g.userData.short = true; g.userData.tiltQ = new THREE.Quaternion();                                                              // 瓶子拿正，藥水面是平的；short：戴頭飾時不往下移（Hats.js）
      return g;
    }
    if (S.shape === "bottle") {                                        // 瑜伽運動：運動水壺（右手從外側握住瓶身的凹腰），半透明瓶身裝水
      var Vb = function (q) { return new THREE.Vector2(q[0], q[1]); }, la = function (p, m, o) { var x = new THREE.Mesh(new THREE.LatheGeometry(p.map(Vb), 36), m); x.renderOrder = o || 0; g.add(x); return x; };
      var bb = new THREE.MeshPhysicalMaterial({ color: lin(THREE, S.metal || 0x6c7a9c), roughness: 0.22, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.15, transparent: true, opacity: 0.55, depthWrite: false }), wt = std(THREE, S.crystal || 0x2c3350, { roughness: 0.35 }), cp = std(THREE, S.cap || 0x434f70, { roughness: 0.5 });
      la([[0, -0.0720], [0.0355, -0.0720], [0.0385, -0.0680], [0.0385, -0.0300], [0.0315, -0.0140], [0.0312, 0.0140], [0.0355, 0.0260], [0, 0.0260]], wt).castShadow = true;                         // 水
      la([[0, -0.0750], [0.0370, -0.0750], [0.0405, -0.0705], [0.0405, -0.0300], [0.0335, -0.0140], [0.0332, 0.0140], [0.0395, 0.0300], [0.0400, 0.0480], [0.0350, 0.0600], [0.0290, 0.0650]], bb, 2);     // 瓶身
      la([[0, 0.0630], [0.0318, 0.0630], [0.0330, 0.0650], [0.0330, 0.0705], [0.0312, 0.0720], [0.0312, 0.0745], [0.0330, 0.0760], [0.0330, 0.0830], [0.0305, 0.0855], [0.0190, 0.0900], [0.0150, 0.0935], [0.0135, 0.1050], [0.0165, 0.1070], [0.0165, 0.1130], [0.0140, 0.1155], [0.0085, 0.1165], [0, 0.1165]], cp).castShadow = true;      // 瓶蓋、吸嘴
      g.userData.own = g.userData.short = true; g.userData.tiltQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.10); g.userData.grip = "grip_bottle.json?v=1"; g.userData.right = true; g.userData.reach = 0.060;
      return g;
    }
    if (S.shape === "compass") {                                       // 背包客：黃銅羅盤（左手掌心朝上托著），蓋子往前掀開；原點＝盤身中心
      var gd = std(THREE, S.metal || 0xd9ab4c, { roughness: 0.36, metalness: 0.22 }), gi = std(THREE, 0xe0bd68, { roughness: 0.35, metalness: 0.35 }), cR = S.size || 0.033, cadd = function (e, m, o) { var x = new THREE.Mesh(e, m); x.castShadow = true; (o || g).add(x); return x; }, v2 = function (q) { return new THREE.Vector2(q[0] * cR, q[1]); };
      cadd(new THREE.LatheGeometry([[0, -0.0060], [0.86, -0.0060], [0.97, -0.0045], [1, -0.0010], [1, 0.0035], [0.96, 0.0055], [0.88, 0.0055], [0.86, 0.0036], [0.86, 0.0030]].map(v2), 40), gd);
      var dial = cadd(new THREE.CircleGeometry(cR * 0.87, 36), std(THREE, 0xf6efdc, { roughness: 0.6 })); dial.rotation.x = -Math.PI / 2; dial.position.y = 0.0032;
      for (var ck = 0; ck < 12; ck++) { var tk = cadd(new THREE.BoxGeometry(ck % 3 ? 0.0010 : 0.0018, 0.0006, ck % 3 ? 0.0035 : 0.0060), std(THREE, 0x5a4636)), ca = ck / 12 * Math.PI * 2; tk.position.set(Math.sin(ca) * cR * 0.72, 0.0036, Math.cos(ca) * cR * 0.72); tk.rotation.y = ca; }
      var ndl = new THREE.Group(); ndl.position.y = 0.0050; ndl.rotation.y = 0.5; g.add(ndl);
      [[1, 0xc8402f], [-1, 0x3f4e63]].forEach(function (q) { var e = new THREE.ConeGeometry(0.0040, cR * 0.60, 4), m = cadd(e, std(THREE, q[1], { roughness: 0.5 }), ndl); m.scale.set(1, 1, 0.3); m.rotation.x = q[0] * Math.PI / 2; m.position.z = q[0] * cR * 0.30; });
      cadd(new THREE.SphereGeometry(0.0026, 10, 8), gd, ndl);
      var lid = new THREE.Group(); lid.position.set(0, 0.0045, cR * 0.98); lid.rotation.x = 0.28; g.add(lid);              // 掀開的蓋子：鉸鏈在前緣，微微往前倒
      var ld = cadd(new THREE.LatheGeometry([[0, 0.0036], [0.80, 0.0032], [0.95, 0.0016], [1, -0.0010], [0.98, -0.0030], [0.90, -0.0030], [0.88, -0.0012], [0, -0.0012]].map(v2), 40), gd, lid); ld.rotation.x = Math.PI / 2; ld.position.y = cR * 1.02;
      var rg = cadd(new THREE.TorusGeometry(cR * 0.62, 0.0009, 6, 36), gi, lid); rg.position.set(0, cR * 1.02, 0.0034);
      var hg = cadd(new THREE.CylinderGeometry(0.0030, 0.0030, cR * 0.55, 10), gd, lid); hg.rotation.z = Math.PI / 2;
      var lp = cadd(new THREE.TorusGeometry(0.0044, 0.0014, 8, 16), gd, lid); lp.position.y = cR * 2.02 + 0.0040;
      g.userData.own = g.userData.short = true; g.userData.round = 0.0110; g.userData.upright = 0;
      return g;
    }
    if (S.shape === "coconut") {                                       // 夏日泳裝：椰子飲料（右手掌心朝上托住），吸管、小紙傘；原點＝椰子中心
      var cr = S.size || 0.052, cg = function (ny, f) {                  // 以高度比例 0～1 繞一圈的曲面：f(t, 角度) → [半徑, 高]
        var p = [], ix = [], N = 48; for (var i = 0; i <= ny; i++) for (var j = 0; j <= N; j++) { var a = j / N * Math.PI * 2, q = f(i / ny, a); p.push(Math.sin(a) * q[0], q[1], Math.cos(a) * q[0]); }
        for (i = 0; i < ny; i++) for (j = 0; j < N; j++) { var k = i * (N + 1) + j; ix.push(k, k + 1, k + N + 1, k + 1, k + N + 2, k + N + 1); }
        var e = new THREE.BufferGeometry(); e.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); e.setIndex(ix); e.computeVertexNormals(); return e; };
      var cm = function (e, m) { var x = new THREE.Mesh(e, m); x.castShadow = true; g.add(x); return x; }, bump = function (u, a) { return 1 + 0.010 * Math.sin(a * 9 + u * 5) + 0.007 * Math.sin(a * 17 - u * 9); };
      var husk = std(THREE, S.metal || 0x9a7f48, { roughness: 0.8 }), meat = std(THREE, 0xf3efd9, { roughness: 0.6 }), sph = function (u, a) { return [cr * Math.sin(u) * bump(u, a), -cr * Math.cos(u) * 0.98]; };
      cm(cg(20, function (t, a) { return sph(0.001 + t * 2.34, a); }), husk);
      cm(cg(12, function (t, a) { var lo = 2.10 + 0.075 * Math.sin(a * 7) + 0.04 * Math.sin(a * 4 + 1), q = sph(lo + (2.40 - lo) * Math.min(1, t * 1.5), a), w = t < 0.12 ? 0 : 0.0018; if (t > 0.67) { var z = (t - 0.67) / 0.33; return [(q[0] + w) * (1 - 0.16 * z), q[1] - 0.004 * z * z]; } return [q[0] + w, q[1] + w * 0.6]; }), meat);      // 削開的白色果肉邊
      var ju = cm(new THREE.CircleGeometry(cr * 0.63, 32), std(THREE, 0xfaf8ea, { roughness: 0.3 })); ju.rotation.x = -Math.PI / 2; ju.position.y = cr * 0.66;
      cm(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.008, 0.020, 0.004], [-0.0125, 0.070, 0.002], [-0.0145, 0.0800, 0.002], [-0.0220, 0.0850, 0.004], [-0.0400, 0.0905, 0.008]].map(function (q) { return new THREE.Vector3(q[0], q[1], q[2]); })), 28, 0.0032, 8), std(THREE, 0xe8cf6a, { roughness: 0.5 }));
      var um = new THREE.Group(); um.position.set(0.012, 0.030, 0.012); um.rotation.set(0.10, 0, -0.42); g.add(um);
      var us = new THREE.Mesh(new THREE.CylinderGeometry(0.0013, 0.0013, 0.056, 6), std(THREE, 0xd9b98a)); us.position.y = 0.028; um.add(us);
      var ug = new THREE.ConeGeometry(0.036, 0.018, 24, 1, true).toNonIndexed(), uc = [], un = ug.attributes.position.count, pal = [0xf06a9b, 0xf6d05a, 0x67c7b5, 0xa58bd6, 0xf08a5a, 0x8fd06a, 0x62aee0, 0xf4a6c4].map(function (h) { return lin(THREE, h); });
      for (var ui = 0; ui < un; ui++) { var c8 = pal[Math.floor(ui / un * 8) % 8]; uc.push(c8.r, c8.g, c8.b); }
      ug.setAttribute("color", new THREE.Float32BufferAttribute(uc, 3)); ug.computeVertexNormals(); var uu = new THREE.Mesh(ug, std(THREE, 0xffffff, { roughness: 0.7, vertexColors: true, side: THREE.DoubleSide })); uu.position.y = 0.052; uu.castShadow = true; um.add(uu);
      g.userData.own = g.userData.short = true; g.userData.round = cr; g.userData.upright = 0;
      return g;
    }
    if (S.shape === "ball") {                                          // 籃球健將：籃球（夾在左側腰際，手掌從外側往下托住）
      var br = S.size || 0.082, bw = std(THREE, S.metal || 0xe07a34, { roughness: 0.62 }), bs2 = std(THREE, 0x5a2c17, { roughness: 0.8 }), bg = new THREE.Group(); g.add(bg);
      var sp = new THREE.Mesh(new THREE.SphereGeometry(br, 48, 32), bw); sp.castShadow = true; bg.add(sp);
      var seam = function (f) { var q = []; for (var i = 0; i < 72; i++) q.push(f(i / 72 * Math.PI * 2).normalize().multiplyScalar(br - 0.0002)); bg.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(q, true), 96, 0.0019, 6, true), bs2)); };
      seam(function (t) { return new THREE.Vector3(Math.cos(t), Math.sin(t), 0); }); seam(function (t) { return new THREE.Vector3(0, Math.sin(t), Math.cos(t)); });
      [-1, 1].forEach(function (e) { seam(function (t) { var x = e * (0.60 - 0.20 * Math.cos(2 * t)), k = Math.sqrt(1 - x * x); return new THREE.Vector3(x, Math.sin(t) * k, Math.cos(t) * k); }); });      // 兩側的弧線
      bg.rotation.set(0.5, 0.45, 0.35); g.userData.own = g.userData.short = true; g.userData.round = br; g.userData.upright = 0;
      return g;
    }
    if (S.shape === "lantern") {                                       // 冬日說書人：復古提燈（握住提把，燈身垂在拳頭下方）
      var lm = std(THREE, S.metal || 0x6b4a38, { roughness: 0.42, metalness: 0.35 }), V2l = function (q) { return new THREE.Vector2(q[0], q[1]); }, dr = S.drop || 0.05, lk = S.size || 1;
      var ln = new THREE.Group(); ln.position.y = -dr; ln.scale.setScalar(lk); g.add(ln);
      var lat = function (p, m, o) { var x = new THREE.Mesh(new THREE.LatheGeometry(p.map(V2l), 28), m); x.renderOrder = o || 0; x.castShadow = !o; ln.add(x); return x; };
      var tubeL = function (pts, r, into) { var x = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(function (q) { return new THREE.Vector3(q[0], q[1], 0); })), 22, r, 7), lm); x.castShadow = true; (into || ln).add(x); };
      lat([[0, 0], [0.010, -0.0005], [0.0215, -0.006], [0.0225, -0.0085], [0.0165, -0.0105], [0.0160, -0.0200], [0.0205, -0.0225], [0.0215, -0.0270], [0.0190, -0.0335], [0, -0.0335]], lm);           // 頂蓋、煙囪
      lat([[0, -0.0990], [0.0215, -0.0990], [0.0235, -0.1030], [0.0205, -0.1080], [0.0330, -0.1140], [0.0360, -0.1220], [0.0385, -0.1260], [0.0385, -0.1330], [0.0360, -0.1350], [0, -0.1350]], lm);      // 底座
      var gp = new THREE.CatmullRomCurve3([[0.0165, -0.0325], [0.0195, -0.0420], [0.0268, -0.0555], [0.0292, -0.0690], [0.0268, -0.0830], [0.0208, -0.0950], [0.0188, -0.1005]].map(function (q) { return new THREE.Vector3(q[0], q[1], 0); })).getPoints(22);
      var gg = new THREE.LatheGeometry(gp.map(function (q) { return new THREE.Vector2(q.x, q.y); }), 28), gc = [], c0 = lin(THREE, 0xfff3c4), c1 = lin(THREE, 0xe9b75c), cc = new THREE.Color();
      for (var gi = 0; gi < gg.attributes.position.count; gi++) { var gk = Math.min(1, Math.pow(Math.abs(gg.attributes.position.getY(gi) + 0.071) / 0.034, 1.7)); cc.copy(c0).lerp(c1, gk); gc.push(cc.r, cc.g, cc.b); }
      gg.setAttribute("color", new THREE.Float32BufferAttribute(gc, 3)); ln.add(new THREE.Mesh(gg, new THREE.MeshBasicMaterial({ vertexColors: true })));                                                    // 發亮的燈罩：中間亮、上下偏橘
      [-1, 1].forEach(function (e) { tubeL([[e * 0.018, -0.0240], [e * 0.034, -0.0270], [e * 0.0425, -0.0400], [e * 0.0430, -0.0850], [e * 0.0405, -0.1040], [e * 0.0310, -0.1150]], 0.0036); });               // 兩側支架
      var hw = 0.0215 * lk + 0.004; tubeL([[-hw, -dr - 0.026 * lk], [-hw, -dr * 0.45], [-hw * 0.92, -0.012], [-hw * 0.55, 0], [0, 0.0005], [hw * 0.55, 0], [hw * 0.92, -0.012], [hw, -dr * 0.45], [hw, -dr - 0.026 * lk]], 0.0030, g);      // 提把
      g.userData.own = g.userData.short = true; g.userData.bar = true; g.userData.tiltQ = new THREE.Quaternion();                   // bar：握的是橫桿（拳頭在上、手指往前彎下來）
      return g;
    }
    var wood = std(THREE, 0x7a4b2a, { roughness: 0.8 }), wrap = std(THREE, S.wrap || 0xa86a3c, { roughness: 0.85 });
    var gold = std(THREE, S.metal || 0xd9a93f, { roughness: 0.35, metalness: 0.55 });
    var isKey = S.shape === "key"; if (isKey) wood = gold;             // 古鑰匙：整支都是古銅金屬
    var bottom = isKey ? -0.062 : -0.12, top = isKey ? 0.074 : 0.2;                                  // 短杖：全長約為原本一半，握把在下段
    // 杖身：下細上粗、微微不規則的木頭
    var pts = [], n = 14;
    for (var i = 0; i <= n; i++) { var t = i / n, y = bottom + (top - bottom) * t; pts.push(new THREE.Vector2(isKey ? 0.0058 : 0.0078 + 0.0045 * t + 0.0008 * Math.sin(t * 19), y)); }
    var shaft = new THREE.Mesh(new THREE.LatheGeometry(pts, 10), wood); g.add(shaft);
    // 底部金色杖尾
    var cap = new THREE.Mesh(new THREE.CylinderGeometry(isKey ? 0.0066 : 0.0095, isKey ? 0.006 : 0.0085, isKey ? 0.008 : 0.022, 12), gold); cap.position.y = bottom - 0.008; g.add(cap);
    // 綁繩握把
    for (var k = 0; k < (isKey ? 0 : 9); k++) {
      var ring = new THREE.Mesh(new THREE.TorusGeometry(0.0092, 0.0022, 6, 14), wrap);
      ring.rotation.x = Math.PI / 2; ring.position.y = -0.02 + k * 0.0105; g.add(ring);
    }
    // 金色雕紋帶
    (isKey ? [] : [0.09, 0.15]).forEach(function (y) {
      var band = new THREE.Mesh(new THREE.TorusGeometry(0.0128, 0.002, 6, 16), gold); band.rotation.x = Math.PI / 2; band.position.y = y; g.add(band);
    });
    // 金球
    if (S.shape !== "flame" && !isKey) { var ball = new THREE.Mesh(new THREE.SphereGeometry(0.024, 16, 12), gold); ball.position.y = top + 0.015; g.add(ball); }
    var cm = new THREE.MeshStandardMaterial({ color: lin(THREE, S.crystal || 0x1f9e55), emissive: lin(THREE, S.glow || 0x23d06a), emissiveIntensity: 0.55, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.92 });
    if (S.shape === "flame") {
      // 火（2026-12-15 新版）：金色杯形托＋兩道金環，6 片尖瓣金冠向上張開，托著一顆拉長的紅色多面水晶，
      var cupF = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.011, 0.032, 12), gold); cupF.position.y = top + 0.012; g.add(cupF);
      [top - 0.008, top + 0.03].forEach(function (y, i) {
        var rg = new THREE.Mesh(new THREE.TorusGeometry(i ? 0.024 : 0.013, 0.0032, 6, 16), gold); rg.rotation.x = Math.PI / 2; rg.position.y = y; g.add(rg);
      });
      var pet = new THREE.Shape(); pet.moveTo(-0.01, 0); pet.quadraticCurveTo(-0.014, 0.035, 0, 0.062); pet.quadraticCurveTo(0.014, 0.035, 0.01, 0); pet.lineTo(-0.01, 0);
      var petG = new THREE.ExtrudeGeometry(pet, { depth: 0.003, bevelEnabled: false });
      for (var c = 0; c < 6; c++) {
        var a = c / 6 * Math.PI * 2, pv = new THREE.Group();
        pv.position.set(Math.sin(a) * 0.022, top + 0.028, Math.cos(a) * 0.022); pv.rotation.y = a;
        var pm = new THREE.Mesh(petG, gold); pm.rotation.x = 0.2; pv.add(pm); g.add(pv);   // 尖瓣往外張開
      }
      var bodyF = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.017, 0.075, 6), cm); bodyF.position.y = top + 0.085;
      var tipF = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.075, 6), cm); tipF.position.y = top + 0.16;
      g.add(bodyF, tipF);
    } else if (S.shape === "nova" || S.shape === "star6") {
      // 星空魔法師：男＝菱形金晶加放射尖角、女＝立體六芒星；底下金色爪托
      var six = S.shape === "star6", hd = new THREE.Group(), cy = top + (six ? 0.096 : 0.100), cone = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.010, 0.030, 8), gold); cone.position.y = top + 0.036; g.add(cone);
      [-1, 1].forEach(function (e) { var cv = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, top + 0.036, e * 0.012), new THREE.Vector3(0, top + 0.054, e * 0.036), new THREE.Vector3(0, top + 0.080, e * 0.030)); hd.add(new THREE.Mesh(new THREE.TubeGeometry(cv, 10, 0.0042, 6, false), gold)); });
      cm.opacity = 0.97; cm.flatShading = true;
      var PT = six ? 6 : 4, R1 = six ? 0.058 : 0.050, R2 = six ? 0.030 : 0.033, V = [0.017, 0, 0, -0.017, 0, 0], I = [], q;
      for (q = 0; q < PT * 2; q++) { var an = q / PT * Math.PI, rr = q % 2 ? R2 : R1; V.push(0, Math.cos(an) * rr, Math.sin(an) * rr); }
      for (q = 0; q < PT * 2; q++) { var q1 = 2 + q, q2 = 2 + (q + 1) % (PT * 2); I.push(0, q1, q2, 1, q2, q1); }
      var sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.Float32BufferAttribute(V, 3)); sg.setIndex(I); sg = sg.toNonIndexed(); sg.computeVertexNormals();
      var sm = new THREE.Mesh(sg, cm); sm.position.y = cy; hd.add(sm);
      if (!six) for (q = 0; q < 8; q++) {                                            // 放射尖角：正方向短、斜方向長
        var sa = (q + 0.5) / 8 * Math.PI * 2, sl = 0.022, sp1 = new THREE.Mesh(new THREE.ConeGeometry(0.0055, sl, 5), gold); sp1.position.set(0, cy + Math.cos(sa) * 0.050, Math.sin(sa) * 0.050); sp1.rotation.x = sa; hd.add(sp1);
      }
      hd.rotation.y = Math.PI * 0.40; g.add(hd);                                        // 星面朝前，稍微側一點看得到厚度
    } else if (isKey) {
      // 古風學者：古董鑰匙（依設定圖，全長約身高的五分之一，握在鑰匙柄中段）。頂端三葉環（中間鑲一顆小琥珀，施法時發光）、頸部環飾、底端鑰匙齒
      var kh = new THREE.Group(), ky = top + 0.026, tor = function (y, z) { var m = new THREE.Mesh(new THREE.TorusGeometry(0.0112, 0.0036, 8, 20), gold); m.rotation.y = Math.PI / 2; m.position.set(0, y, z); kh.add(m); };
      tor(ky + 0.0195, 0); tor(ky - 0.0035, 0.0168); tor(ky - 0.0035, -0.0168);
      var kr = new THREE.Mesh(new THREE.CylinderGeometry(0.0090, 0.0090, 0.0075, 16), gold); kr.rotation.z = Math.PI / 2; kr.position.set(0, ky + 0.002, 0); kh.add(kr);
      var kg = new THREE.Mesh(new THREE.SphereGeometry(0.0064, 12, 8), cm); kg.position.set(0, ky + 0.002, 0); kh.add(kg);
      [[0.006, 0.0088, 0.010], [-0.006, 0.0104, 0.006], [-0.016, 0.0080, 0.005]].forEach(function (q) { var m = new THREE.Mesh(new THREE.CylinderGeometry(q[1], q[1] * 0.88, q[2], 14), gold); m.position.y = top + q[0]; kh.add(m); });
      [[0.004, 0.022, 0.0075], [0.017, 0.017, 0.0065]].forEach(function (q) { var m = new THREE.Mesh(new THREE.BoxGeometry(0.0062, q[2], q[1]), gold); m.position.set(0, bottom + q[0], q[1] / 2); kh.add(m); });
      kh.rotation.y = Math.PI * 0.40; g.add(kh);
    } else if (S.shape === "drop") {
      // 水滴水晶：下圓上尖，底下一圈金屬托
      var dp = [], m = 16;
      for (var d = 0; d <= m; d++) { var tt = d / m, r = tt < 0.45 ? Math.sin(tt / 0.45 * Math.PI / 2) * 0.03 : 0.03 * Math.pow(1 - (tt - 0.45) / 0.55, 1.4); dp.push(new THREE.Vector2(Math.max(r, 0.0005), tt * 0.12)); }
      var drop = new THREE.Mesh(new THREE.LatheGeometry(dp, 16), cm); drop.position.y = top + 0.03; g.add(drop);
      var cup = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.004, 6, 16), gold); cup.rotation.x = Math.PI / 2; cup.position.y = top + 0.035; g.add(cup);
    } else {
      // 金色爪托（5 根彎爪抱住水晶）＋拉長的六角水晶
      for (var c = 0; c < 5; c++) {
        var a = c / 5 * Math.PI * 2;
        var curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(Math.cos(a) * 0.012, top + 0.03, Math.sin(a) * 0.012),
          new THREE.Vector3(Math.cos(a) * 0.04, top + 0.06, Math.sin(a) * 0.04), new THREE.Vector3(Math.cos(a) * 0.022, top + 0.11, Math.sin(a) * 0.022));
        g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.0035, 5, false), gold));
      }
      // 三段都直接用法杖座標（不另外位移），漸層才能從下到上連續
      var body = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.07, 6, 1, true).translate(0, top + 0.085, 0), cm);
      var tip = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.05, 6, 1, true).translate(0, top + 0.145, 0), cm);
      var bot = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.03, 6, 1, true).rotateX(Math.PI).translate(0, top + 0.035, 0), cm);
      if (!S.crystal) earthGrad(THREE, cm, top);
      g.add(body, tip, bot);
    }
    if (S.extra === "wings") {
      // 風：水晶兩側一對發光的小翅膀（三片羽毛）
      var wm = new THREE.MeshStandardMaterial({ color: lin(THREE, S.crystal || 0xbfefff), emissive: lin(THREE, S.glow || 0x9fe8ff), emissiveIntensity: 0.6, roughness: 0.3, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
      [-1, 1].forEach(function (sd) {
        for (var f = 0; f < 3; f++) {
          var fe = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), wm);
          fe.scale.set(0.034 - f * 0.006, 0.011, 0.004);
          fe.position.set(sd * (0.034 - f * 0.002), top + 0.1 - f * 0.014, 0);
          fe.rotation.z = sd * (0.55 - f * 0.3); g.add(fe);
        }
      });
    }
    if (S.extra === "star") {
      // 火：水晶外一圈四角星形金框
      var sp = new THREE.Shape(), R1 = 0.06, R2 = 0.03;
      for (var q = 0; q < 8; q++) { var an = q / 8 * Math.PI * 2 + Math.PI / 2, rr = q % 2 ? R2 : R1; sp[q ? "lineTo" : "moveTo"](Math.cos(an) * rr, Math.sin(an) * rr); }
      var hole = new THREE.Path(); hole.absarc(0, 0, 0.036, 0, Math.PI * 2, true); sp.holes.push(hole);
      var star = new THREE.Mesh(new THREE.ExtrudeGeometry(sp, { depth: 0.008, bevelEnabled: false }), gold);
      star.position.set(0, top + 0.09, -0.004); g.add(star);
      var star2 = star.clone(); star2.rotation.y = Math.PI / 2; star2.position.set(-0.004, top + 0.09, 0); g.add(star2);
    }
    g.userData.crystal = cm; g.userData.short = isKey;
    return g;
  }

  /** 地元素水晶的漸層（依女導師設定圖）：底部深綠→薄荷綠→中段淡金黃→尖端琥珀棕，邊緣較深、中間通透。
      只改畫面，材質主色不動：技能系統靠 crystal.color 判斷導師屬性 */
  function earthGrad(THREE, m, y0) {
    var c = [0x136b38, 0x68bd78, 0xf2c054, 0xb0683a, 0xcc8028].map(function (h) { return lin(THREE, h); });
    m.onBeforeCompile = function (sh) {
      sh.uniforms.eC = { value: c };
      sh.vertexShader = "varying float vCy;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvCy = position.y - " + y0.toFixed(4) + ";");
      sh.fragmentShader = "varying float vCy;\nuniform vec3 eC[5];\n" + sh.fragmentShader
        .replace("#include <map_fragment>", ["#include <map_fragment>",
          "vec3 eG = mix(eC[0], eC[1], smoothstep(0.035, 0.066, vCy));",
          "eG = mix(eG, eC[2], smoothstep(0.060, 0.088, vCy));",
          "float eR = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));",
          "eG = mix(eG, eC[4], smoothstep(0.35, 0.95, eR) * 0.6 * smoothstep(0.070, 0.095, vCy));",
          "eG = mix(eG, eC[3], smoothstep(0.122, 0.160, vCy) * 0.85);",
          "diffuseColor.rgb = eG; diffuseColor.a *= mix(0.72, 0.95, eR);"].join("\n"))
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance = eG * max(max(totalEmissiveRadiance.r, totalEmissiveRadiance.g), totalEmissiveRadiance.b);");
    };
    m.customProgramCacheKey = function () { return "mfearth" + y0.toFixed(4); };
  }

  /** 魔法書：原點在書背中間，書立著，封面朝 +Z */
  function makeBook(THREE, base, S) {
    S = S || {};
    var g = new THREE.Group(); g.name = "Prop_book";
    if (S.bookShape === "laptop") {                                   // 職場菁英：闔起來的銀色筆電
      var al = std(THREE, 0xaeb1b8, { roughness: 0.55, metalness: 0.12 }), dk = std(THREE, 0x3a3d46, { roughness: 0.6 }), LW = 0.150, LH = 0.200, LD = 0.012;
      var core = new THREE.Mesh(new THREE.BoxGeometry(LW - 0.006, LH - 0.006, LD), dk); core.position.x = LW / 2; g.add(core);      // 中間的細縫（螢幕與機身之間）；第一個子物件供 placeBook 量大小
      var rr = 0.010, sh = new THREE.Shape(), ax = LW / 2 - rr, ay = LH / 2 - rr;
      sh.absarc(ax, ay, rr, 0, Math.PI / 2); sh.absarc(-ax, ay, rr, Math.PI / 2, Math.PI); sh.absarc(-ax, -ay, rr, Math.PI, Math.PI * 1.5); sh.absarc(ax, -ay, rr, Math.PI * 1.5, Math.PI * 2);
      [[-LD / 2, LD * 0.40], [LD * 0.02, LD * 0.44]].forEach(function (q) {
        var m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: q[1], bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0008, bevelSegments: 2, curveSegments: 6 }), al); m.position.set(LW / 2, 0, q[0]); m.castShadow = true; g.add(m); });
      var lg = new THREE.Mesh(new THREE.CircleGeometry(0.009, 20), std(THREE, 0xe6e8ee, { roughness: 0.25, metalness: 0.2 })); lg.position.set(LW / 2, 0, LD / 2 + 0.0016); g.add(lg); g.userData.laptop = true;
      g.children.forEach(function (c) { c.position.x -= LW - 0.086; c.position.y -= 0.060; c.position.z += 0.008; });       // 下緣對準手指勾住的位置，後段多留一點

      return g;
    }
    if (S.bookShape === "text") {                                     // 溫柔老師：綠色硬皮課本（封面比書頁大一圈、書背微圓、封面壓一道溝）
      var cv = std(THREE, S.book || 0x56704c, { roughness: 0.72 }), gv = std(THREE, S.groove || 0x455c3d, { roughness: 0.8 }), pg = std(THREE, 0xf3ead6, { roughness: 0.9 }), TG = !!(S.atom || S.tale), TW = TG ? 0.1015 : 0.112, TH = TG ? 0.148 : 0.152, TD = TG ? 0.030 : 0.026, ct = 0.0032;      // TG：手的大小、位置和書本厚度跟元素導師一樣，換成四指繞過書口的扣書手
      var bx0 = TG ? 0 : -0.012, by0 = TG ? 0.004 : 0.012, pb = new THREE.Mesh(new THREE.BoxGeometry(TW - 0.006, TH - 0.010, TD - ct), pg); pb.position.x = TW / 2 - 0.002; g.add(pb);      // 第一個子物件供 placeBook 量大小
      var r0 = 0.005, cs = new THREE.Shape(), cx = TW / 2 - r0, cy = TH / 2 - r0;
      cs.absarc(cx, cy, r0, 0, Math.PI / 2); cs.lineTo(-TW / 2, TH / 2); cs.lineTo(-TW / 2, -TH / 2); cs.absarc(cx, -cy, r0, Math.PI * 1.5, Math.PI * 2);
      [-1, 1].forEach(function (e) {
        var m = new THREE.Mesh(new THREE.ExtrudeGeometry(cs, { depth: ct - 0.0012, bevelEnabled: true, bevelThickness: 0.0006, bevelSize: 0.0006, bevelSegments: 2, curveSegments: 5 }), cv); m.position.set(TW / 2, 0, e > 0 ? TD / 2 - ct + 0.0006 : -TD / 2 + 0.0006); m.castShadow = true; g.add(m);
        var gr = new THREE.Mesh(new THREE.BoxGeometry(0.0022, TH - 0.001, 0.0008), gv); gr.position.set(0.012, 0, e * (TD / 2 + 0.0002)); g.add(gr);
      });
      var sp = new THREE.Mesh(new THREE.CylinderGeometry(TD / 2, TD / 2, TH + 0.0012, 14, 1, false, Math.PI, Math.PI), cv); sp.scale.x = 0.42; sp.position.x = 0.0006; sp.castShadow = true; g.add(sp);      // 圓書背
      if (S.tale) {                                                    // 冬日說書人：故事書封面（愛心＋兩側枝葉），書背另一個顏色
        sp.material = std(THREE, S.spine || 0x8a6a55, { roughness: 0.75 });
        var hs = new THREE.Shape(), hk = 0.0125; hs.moveTo(0, -hk); hs.bezierCurveTo(-hk * 1.5, -hk * 0.1, -hk * 1.15, hk, -hk * 0.5, hk); hs.bezierCurveTo(-hk * 0.15, hk, 0, hk * 0.75, 0, hk * 0.5); hs.bezierCurveTo(0, hk * 0.75, hk * 0.15, hk, hk * 0.5, hk); hs.bezierCurveTo(hk * 1.15, hk, hk * 1.5, -hk * 0.1, 0, -hk);
        var lv = []; [-1, 1].forEach(function (e) { for (var i = 0; i < 8; i++) { var a = -1.0 + i * 0.30, r = 0.0285, x = e * Math.cos(a) * r, y = Math.sin(a) * r * 1.12, L = new THREE.Shape(); L.absellipse(x + e * (i % 2 ? 0.0030 : -0.0028), y, 0.0075, 0.0029, 0, Math.PI * 2, false, e > 0 ? a + (i % 2 ? 0.75 : 2.0) : Math.PI - a - (i % 2 ? 0.75 : 2.0)); lv.push(L); } });
        var hg = new THREE.ShapeGeometry(hs, 10), lg2 = new THREE.ShapeGeometry(lv, 6), hm = std(THREE, 0xc8463c, { roughness: 0.6, side: THREE.DoubleSide }), vm = std(THREE, 0x5f7a48, { roughness: 0.7, side: THREE.DoubleSide });
        [-1, 1].forEach(function (e) { [[hg, hm, 0.031], [lg2, vm, 0.036]].forEach(function (q) { var m = new THREE.Mesh(q[0], q[1]); m.position.set(TW / 2 + 0.004, q[2], e * (TD / 2 + 0.0007)); if (e < 0) m.rotation.y = Math.PI; g.add(m); }); });
      }
      if (S.atom) {                                                    // 小小科學家：封面的原子圖案（三條軌道＋原子核），前後都有
        var am = std(THREE, S.atom, { roughness: 0.5 }), ag = new THREE.TorusGeometry(0.026, 0.0019, 6, 40), ay = 0.037;      // 圖案在手的上方
        [-1, 1].forEach(function (e) {
          for (var i = 0; i < 3; i++) { var o = new THREE.Mesh(ag, am), h = new THREE.Group(); o.scale.set(1, 0.40, 0.35); h.rotation.z = Math.PI / 2 + i * Math.PI / 3; h.position.set(TW / 2 + 0.004, ay, e * (TD / 2 + 0.0003)); h.add(o); g.add(h); }
          var nu = new THREE.Mesh(new THREE.SphereGeometry(0.0054, 14, 10), am); nu.scale.z = 0.25; nu.position.set(TW / 2 + 0.004, ay, e * (TD / 2 + 0.0003)); g.add(nu);
        });
      }
      g.userData.own = true; g.userData.slim = !TG; if (TG) g.userData.grip = "grip_hold.json?v=1";      // 扣書手：四指繞過書口
      g.children.forEach(function (c) { c.position.x += bx0; c.position.y += by0; });                       // 書口對準手指扣住的位置，書往上多露一點
      return g;
    }
    var W = 0.1, H = 0.14, D = 0.03;
    var green = std(THREE, S.book || 0x2f7d3e, { roughness: 0.7 }), pages = std(THREE, 0xf1e6c8, { roughness: 0.9 });
    var cover = std(THREE, 0xffffff, { roughness: 0.6 });
    var tex = new THREE.TextureLoader().load((base || "models/") + (S.cover || "prop_book_cover.jpg?v=1"));
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    cover.map = tex;
    // 材質順序：+x（書口）、-x（書背）、+y、-y（書頁上下緣）、+z（封面）、-z（封底）
    var box = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), [pages, green, pages, pages, cover, green]);
    box.position.x = W / 2; g.add(box);
    return g;
  }

  /** 側背包：皮革書包＋兩個紙卷，掛在角色左側腰際（背帶畫在衣服貼圖上）。原點在包背（貼身體那面）中央，+X 朝外、+Z 朝前 */
  function makeBag(THREE) {
    var g = new THREE.Group(); g.name = "Prop_bag";
    var lea = std(THREE, 0x5b3427, { roughness: 0.6 }), flapM = std(THREE, 0x6a3e2e, { roughness: 0.55 }), brass = std(THREE, 0xb58a48, { roughness: 0.4, metalness: 0.5 }), paper = std(THREE, 0xd9c49a, { roughness: 0.9 }), dark = std(THREE, 0x7a5a38, { roughness: 0.8 });
    var slab = function (wd, ht, dp, r, m, x, y, z) {
      var s = new THREE.Shape(), a = wd / 2 - r, b = ht / 2 - r, e = 0.004; s.absarc(a, b, r, 0, Math.PI / 2); s.absarc(-a, b, r, Math.PI / 2, Math.PI); s.absarc(-a, -b, r, Math.PI, Math.PI * 1.5); s.absarc(a, -b, r, Math.PI * 1.5, Math.PI * 2);
      var o = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: dp, bevelEnabled: true, bevelThickness: e, bevelSize: e, bevelSegments: 3, curveSegments: 5 }), m); o.rotation.y = Math.PI / 2; o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
    slab(0.098, 0.078, 0.036, 0.014, lea, 0.002, 0, 0); slab(0.102, 0.046, 0.005, 0.012, flapM, 0.041, 0.018, 0);
    [-0.026, 0.026].forEach(function (z) {
      slab(0.011, 0.040, 0.003, 0.003, lea, 0.049, 0.002, z);
      var b = new THREE.Mesh(new THREE.TorusGeometry(0.0072, 0.0018, 6, 4), brass); b.rotation.set(0, Math.PI / 2, Math.PI / 4, "YXZ"); b.position.set(0.055, -0.012, z); g.add(b);
    });
    [[-0.026, 0.055, -0.5, 0.0115, 0.085], [0.004, 0.050, -0.28, 0.0095, 0.070]].forEach(function (q) {
      var r = new THREE.Group(), c = new THREE.Mesh(new THREE.CylinderGeometry(q[3], q[3], q[4], 14), paper), i = new THREE.Mesh(new THREE.CylinderGeometry(q[3] * 0.55, q[3] * 0.55, 0.0015, 12), dark), t = new THREE.Mesh(new THREE.CylinderGeometry(q[3] * 1.06, q[3] * 1.06, 0.008, 14, 1, true), dark);
      i.position.y = q[4] / 2 + 0.0004; t.position.y = 0.012; c.castShadow = true; r.add(c, i, t); r.position.set(0.018, q[1], q[0]); r.rotation.x = q[2]; g.add(r);
    });
    return g;
  }

  /** 夏日泳裝：草編提籃＋捲起的彩色毛巾。原點＝前臂中心，+Z 順著前臂；兩條提把從手臂上方繞過去 */
  function makeBasket(THREE) {
    var g = new THREE.Group(); g.name = "Prop_book"; var straw = std(THREE, 0xd2ad72, { roughness: 0.85 }), add = function (e, m, o) { var x = new THREE.Mesh(e, m); x.castShadow = true; (o || g).add(x); return x; };
    var top = -0.088, H = 0.125, rows = 11, sub = 4, N = 72, p = [], ix = [], i, j, rim = function (a, u, off) {      // u：0 底～1 口
      var A = 0.072 + 0.022 * u + off, Bz = 0.041 + 0.010 * u + off, s = Math.sin(a), c = Math.cos(a), r = 1 / Math.pow(Math.pow(Math.abs(s) / Bz, 2.8) + Math.pow(Math.abs(c) / A, 2.8), 1 / 2.8); return [s * r, c * r]; };
    var ring = function (u, off, y) { for (var k = 0; k <= N; k++) { var a = k / N * Math.PI * 2, q = rim(a, u, off(a)); p.push(q[0], y(a), q[1]); } };
    p.push(0, top - H, 0); for (j = 1; j <= N; j++) p.push(0, top - H, 0);
    for (i = 0; i <= rows * sub; i++) (function (t, f) { ring(t, function (a) { return 0.0030 * Math.sqrt(Math.max(0, 1 - f * f)) + 0.0006 * Math.sin(a * 36 + i * 1.6); }, function () { return top - H + H * t; }); })(i / (rows * sub), (i % sub) / sub * 2 - 1 + 0.02);
    ring(1, function () { return -0.004; }, function () { return top; }); ring(0.8, function () { return -0.004; }, function () { return top - 0.030; });
    for (j = 0; j <= N; j++) p.push(0, top - 0.030, 0);
    var R = p.length / 3 / (N + 1); for (i = 0; i < R - 1; i++) for (j = 0; j < N; j++) { var k = i * (N + 1) + j; ix.push(k, k + 1, k + N + 1, k + 1, k + N + 2, k + N + 1); }
    var e = new THREE.BufferGeometry(); e.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); e.setIndex(ix); e.computeVertexNormals(); add(e, straw);
    [-0.034, 0.034].forEach(function (z) {                                                                       // 提把：兩股繩子，內側籃口 → 手臂上方 → 外側籃口
      [0, Math.PI].forEach(function (ph) {
        var c = [], base = new THREE.CatmullRomCurve3([[-0.0535, top - 0.020], [-0.0530, top + 0.010], [-0.0470, -0.030], [-0.0330, 0.018], [0, 0.0385], [0.0330, 0.018], [0.0470, -0.030], [0.0530, top + 0.010], [0.0535, top - 0.020]].map(function (q) { return new THREE.Vector3(q[0], q[1], z * (q[1] < -0.05 ? 1 : 0.92)); }));
        for (var i2 = 0; i2 <= 60; i2++) { var t = i2 / 60, b = base.getPointAt(t), w2 = t * 70 + ph; b.z += Math.cos(w2) * 0.0024; b.x += Math.sin(w2) * 0.0018; b.y += Math.sin(w2) * 0.0012; c.push(b); }
        add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c), 110, 0.0031, 6), straw); }); });
    var tw = new THREE.Group(); tw.position.set(0, top + 0.006, 0); g.add(tw); var len = 0.152, col = [0x5cb8dc, 0xf08ab4, 0xf6cf5e, 0xef6f62, 0xf6cf5e, 0xef6f62, 0xf3a56b, 0xf6cf5e], w1 = len / col.length;
    col.forEach(function (h, n) { var m = add(new THREE.CylinderGeometry(0.0335, 0.0335, w1, 28, 1, true), std(THREE, h, { roughness: 0.95 }), tw); m.rotation.x = Math.PI / 2; m.position.z = -len / 2 + w1 * (n + 0.5); });
    [1, -1].forEach(function (s) {                                                                            // 兩端：毛巾捲的螺旋
      var c = [], c2 = []; for (var q = 0; q <= 60; q++) { var t = q / 60, a = t * Math.PI * 5, r = 0.0025 + 0.0275 * t; c.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, s * (len / 2 - 0.001))); r = Math.max(0, r - 0.0055); c2.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, s * (len / 2 - 0.0025))); }
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c), 90, 0.0040, 7), std(THREE, s > 0 ? 0xf08ab4 : 0xf6cf5e, { roughness: 0.95 }), tw); add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c2), 90, 0.0032, 7), std(THREE, s > 0 ? 0x5cb8dc : 0xf3a56b, { roughness: 0.95 }), tw);
      var d = add(new THREE.CircleGeometry(0.0333, 28), std(THREE, s > 0 ? 0xf08ab4 : 0xf6cf5e, { roughness: 0.95 }), tw); d.position.z = s * (len / 2 - 0.002); if (s < 0) d.rotation.y = Math.PI; });
    return g;
  }

  /** 世界座標轉骨頭 local，讓道具在目前姿勢時是我們要的方向與位置 */
  function mount(THREE, bone, obj, worldPos, worldQuat, size) {
    bone.updateMatrixWorld(true);
    var bq = new THREE.Quaternion(), bs = new THREE.Vector3(); bone.getWorldQuaternion(bq); bone.getWorldScale(bs);
    obj.position.copy(bone.worldToLocal(worldPos.clone()));
    obj.quaternion.copy(bq.clone().invert().multiply(worldQuat));
    obj.scale.setScalar(size / bs.x);
    bone.add(obj);
  }

  /** 在骨頭 updateMatrixWorld 前先改它的旋轉（動作混合器算完之後、畫面計算之前），用來疊加握拳、拿道具的手勢 */
  function hook(bone, fn) {
    var orig = bone.updateMatrixWorld;
    bone.updateMatrixWorld = function (force) { fn(); return orig.call(bone, force); };
  }

  /**
   * 手臂避開掛在身側的東西（瑜伽墊）：手快碰到時，整隻手臂往外讓開剛好的角度，離開後平滑收回。所有動作都有效。
   * o＝模型原始座標的圓筒（軸向前後）：c 中心、r 半徑、l 半長；手與袖子的粗細見 pad
   */
  function armClear(THREE, rig, side, o) {
    var B = rig.bones, A = B[side + "Arm"], E = B[side + "ForeArm"], H = B[side + "Hand"], F = H && fingerBones(rig.root, side), M = F && F.Middle && F.Middle[0], sk = null, hi; if (!A || !E || !M) return;
    rig.root.traverse(function (m) { if (m.isSkinnedMesh && !sk) sk = m; }); hi = sk ? sk.skeleton.bones.indexOf(B.Hips) : -1; if (hi < 0) return;
    var raw = new THREE.Matrix4().copy(sk.skeleton.boneInverses[hi]).multiply(sk.bindMatrix), W = new THREE.Matrix4(), I = new THREE.Matrix4(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), S = new THREE.Vector3(), P = [], pad = [0.045, 0.045, 0.040, 0.030, 0.028, 0.026];
    var q0 = new THREE.Quaternion(), pq = new THREE.Quaternion(), dq = new THREE.Quaternion(), ax = new THREE.Vector3(), th = 0, tT = 0, i; for (i = 0; i < 6; i++) P.push(new THREE.Vector3());
    var out = side === "Left" ? 1 : -1;                                // 往外抬的轉向（繞角色前後軸）
    var hit = function (a) {                                           // 手臂往外 a 弧度時，有沒有碰到
      var c = Math.cos(a), s = Math.sin(a) * out; for (var i = 0; i < 6; i++) {
        var p = P[i], y = p.y - S.y, z = p.z - S.z, x = Math.max(0, Math.abs(p.x - o.c[0]) - o.l), Y = S.y + y * c - z * s, Z = S.z + z * c + y * s, g = o.r + pad[i], k = x / pad[i]; if (k >= 1) continue;
        if (Math.hypot(Y - o.c[1], Z - o.c[2]) < g * Math.sqrt(1 - k * k)) return true; } return false; };
    var orig = A.updateMatrixWorld;
    A.updateMatrixWorld = function (force) {
      q0.copy(A.quaternion); A.updateMatrix(); W.multiplyMatrices(B.Hips.matrixWorld, raw); I.copy(W).invert();
      m1.multiplyMatrices(I, A.parent.matrixWorld).multiply(A.matrix); S.setFromMatrixPosition(m1);
      E.updateMatrix(); m1.multiply(E.matrix); P[0].setFromMatrixPosition(m1); H.updateMatrix(); m2.copy(m1).multiply(H.matrix); P[2].setFromMatrixPosition(m2); P[1].copy(P[0]).lerp(P[2], 0.5); M.updateMatrix(); m2.multiply(M.matrix); P[4].setFromMatrixPosition(m2); P[3].copy(P[2]).lerp(P[4], 0.5); P[5].copy(P[4]).multiplyScalar(1.75).addScaledVector(P[2], -0.75);
      var a = 0; if (hit(0)) { while (a < 1.1 && hit(a)) a += 0.035; }
      var t = w.performance.now() / 1000, d = Math.min(0.05, t - tT); tT = t; th += (a - th) * Math.min(1, d * (a > th ? 22 : 7)); if (Math.abs(a - th) < 0.004) th = a;
      if (th > 0.002) { ax.set(1, 0, 0).transformDirection(W); A.parent.getWorldQuaternion(pq); dq.setFromAxisAngle(ax, th * out); A.quaternion.premultiply(pq).premultiply(dq).premultiply(pq.invert()); }
      var r = orig.call(A, force); A.quaternion.copy(q0); return r;
    };
    rig.__armClear = { get: function () { return th; }, hit: function () { return hit(0) ? 1 : 0; } };
  }

  function fingerBones(root, side) {
    var out = {};
    root.traverse(function (o) {
      var m = /(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)(\d)$/.exec(o.name.replace(/^mixamorig:?/, ""));
      if (m && m[1] === side && +m[3] <= 3) { (out[m[2]] = out[m[2]] || [])[+m[3] - 1] = o; }
    });
    return out;
  }

  /**
   * 握拳：站姿時對每節手指試轉 local X/Y/Z 軸，挑「指尖最往掌心移動」的那一軸當彎曲軸，
   * 之後每幀（動作算完後）設成「動作的旋轉 × 彎曲」。st.amount：0 張開～1 握緊
   */
  function makeFist(THREE, rig, side, amount, thumb) {
    var B = rig.bones, hand = B[side + "Hand"], F = fingerBones(rig.root, side), root = rig.root;
    if (!hand || !F.Middle || !F.Index || !F.Pinky) return null;
    root.updateMatrixWorld(true);
    var wp = function (o) { return o.getWorldPosition(new THREE.Vector3()); };
    var d = wp(F.Middle[1]).sub(wp(F.Middle[0])).normalize();
    var across = wp(F.Index[0]).sub(wp(F.Pinky[0])).normalize();
    var n = new THREE.Vector3().crossVectors(d, across).normalize();
    var down = new THREE.Vector3(0, -1, 0).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion()));
    if (n.dot(down) < 0) n.negate();                                     // 先假設 A 字站姿時掌心朝下
    var th = F.Thumb && (F.Thumb[2] || F.Thumb[1]);                       // 再用拇指確認：拇指尖一定在掌心那一側（Tripo 的 A 字手掌不一定朝下）
    if (th && wp(th).sub(wp(F.Middle[0])).dot(n) < 0) n.negate();
    var palmC = wp(F.Middle[0]).addScaledVector(n, 0.02);
    var AX = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
    var ANG = { Thumb: thumb ? [0.3, 0.45, 0.35] : [0, 0, 0], Index: [1.0, 1.3, 0.9], Middle: [1.05, 1.35, 0.95], Ring: [1.1, 1.35, 0.95], Pinky: [1.15, 1.35, 0.95] };
    var list = [], q0 = new THREE.Quaternion();
    Object.keys(F).forEach(function (k) {
      if (k === "Thumb" && !thumb) return;                        // 拇指預設不彎；拿法杖時讓拇指扣住杖身
      var chain = F[k];
      chain.forEach(function (b, i) {
        if (!b || !chain[i + 1]) return;
        var tipB = chain[Math.min(chain.length - 1, i + 2)] || chain[i + 1];
        q0.copy(b.quaternion); var best = null, bestS = -1e9;
        AX.forEach(function (ax) {
          [1, -1].forEach(function (sg) {
            var t0 = wp(tipB);
            b.quaternion.copy(q0).multiply(new THREE.Quaternion().setFromAxisAngle(ax, 0.4 * sg)); root.updateMatrixWorld(true);
            var t1 = wp(tipB), mv = t1.clone().sub(t0);
            var sc = k === "Thumb" ? -t1.distanceTo(palmC) + t0.distanceTo(palmC) : mv.dot(n) - 0.3 * Math.abs(mv.dot(across));
            if (sc > bestS) { bestS = sc; best = ax.clone().multiplyScalar(sg); }
            b.quaternion.copy(q0); root.updateMatrixWorld(true);
          });
        });
        list.push({ b: b, axis: best, ang: ANG[k][i], base: b.quaternion.clone(), last: new THREE.Quaternion(2, 0, 0, 0) });
      });
    });
    var tmp = new THREE.Quaternion(), st = { amount: amount, on: true };
    hook(hand, function () {
      if (!st.on || !st.amount) return;
      for (var i = 0; i < list.length; i++) {
        var f = list[i];
        if (!f.b.quaternion.equals(f.last)) f.base.copy(f.b.quaternion);     // 動作有改這節手指 → 以動作為準；沒改 → 沿用上次的底（不會越彎越多）
        f.b.quaternion.copy(f.base).multiply(tmp.setFromAxisAngle(f.axis, f.ang * st.amount));
        f.last.copy(f.b.quaternion);
      }
    });
    return { state: st, palm: n, palmL: n.clone().applyQuaternion(hand.getWorldQuaternion(new THREE.Quaternion()).invert()), dir: d, across: across };
  }

  /** 手勢的平滑切換：施法開始、結束時，手臂在「動作」和「拿道具的固定姿勢」之間過渡，不會瞬間跳過去。
   *  begin 要最後掛（最先執行：還原成動作原本的旋轉），end 要最先掛（最後執行：依比例混合） */
  function blendHooks(THREE, bones, weight) {
    var st = bones.map(function () { return { src: new THREE.Quaternion(), out: new THREE.Quaternion(), on: false }; });
    bones.forEach(function (b, i) { hook(b, function () { var q = st[i], k = weight(); if (k > 0 && k < 1) { var full = b.quaternion.clone(); b.quaternion.copy(q.src).slerp(full, k); } q.out.copy(b.quaternion); q.on = k > 0; }); });
    return function begin() { bones.forEach(function (b, i) { hook(b, function () { var q = st[i]; if (q.on && b.quaternion.equals(q.out)) b.quaternion.copy(q.src); else q.src.copy(b.quaternion); }); }); };   // 動作沒有重寫這根骨頭時（姿勢不變），用上次記下的
  }

  /** 骨頭指向角色座標的某方向（只轉最小角度，保留原本的扭轉）；active() 為真才作用 */
  function aimHook(THREE, rig, bone, child, dirRoot, active, swing) {
    var c = child.position.clone().normalize(), pq = new THREE.Quaternion(), cq = new THREE.Quaternion(), rq = new THREE.Quaternion(), v = new THREE.Vector3(), t = new THREE.Vector3(), dq = new THREE.Quaternion();
    var dir = dirRoot.clone().normalize();
    hook(bone, function () {
      if (!active()) return;
      bone.parent.getWorldQuaternion(pq); rig.root.getWorldQuaternion(rq);
      cq.copy(pq).multiply(bone.quaternion);
      v.copy(c).applyQuaternion(cq).normalize(); t.copy(dir);
      if (swing) {
        if (swing.measure === bone) {             // 量動作裡這隻上臂前後擺的角度（走路、跑步的擺手），整隻拿道具的手臂跟著擺
          var vr = v.clone().applyQuaternion(rq.clone().invert());
          var pitch = Math.max(-0.9, Math.min(swing.fmax != null ? swing.fmax : 0.9, Math.atan2(vr.z, -vr.y)));   // fmax：往前擺的上限（握杖的手不要把杖甩到臉上）
          swing.q.setFromAxisAngle(swing.ax, -pitch * swing.k);
          if (swing.out) {                        // 走跑時整隻抱書的手往身體外側張開一點，擺動時書在身側、不撞進身體
            swing.amp2 = (swing.amp2 || 0) * 0.94 + Math.abs(pitch) * 0.06;
            swing.oq = swing.oq || new THREE.Quaternion();
            swing.oq.setFromAxisAngle(swing.oax || (swing.oax = new THREE.Vector3(0, 0, 1)), swing.out * Math.min(1, swing.amp2 * 2.2));
            swing.q.premultiply(swing.oq);
          }
          if (swing.lean) {                       // 走跑時（手臂有在擺）法杖頂端往外、往後傾，不擋到臉；待機時回到直立
            swing.amp = (swing.amp || 0) * 0.94 + Math.abs(pitch) * 0.06;
            var am = Math.min(1, swing.amp * 2.2);
            swing.lean.setFromEuler(swing.eu.set(-0.35 * am, 0, -swing.ss * 0.42 * am));
          }
        }
        t.applyQuaternion(swing.q);
      }
      t.applyQuaternion(rq);
      dq.setFromUnitVectors(v, t); cq.premultiply(dq);
      bone.quaternion.copy(pq.invert().multiply(cq));
    });
  }

  /** 前臂沿自己的長軸轉，讓掌心朝向 target（角色座標）；palmW＝站姿時掌心法線（世界座標）。扭轉放在前臂，手腕才不會扭成麻花 */
  function palmHook(THREE, rig, fore, hand, palmW, target, active) {
    fore.parent.updateMatrixWorld(true); fore.updateMatrixWorld(true);
    var nH = palmW.clone().applyQuaternion(hand.getWorldQuaternion(new THREE.Quaternion()).invert());
    var pq = new THREE.Quaternion(), fq = new THREE.Quaternion(), hq = new THREE.Quaternion(), rq = new THREE.Quaternion(), r = new THREE.Quaternion();
    var ax = new THREE.Vector3(), p = new THREE.Vector3(), t = new THREE.Vector3(), cr = new THREE.Vector3();
    hook(fore, function () {
      if (!active()) return;
      fore.parent.getWorldQuaternion(pq); fq.copy(pq).multiply(fore.quaternion); hq.copy(fq).multiply(hand.quaternion);
      ax.copy(hand.position).normalize().applyQuaternion(fq);
      p.copy(nH).applyQuaternion(hq); p.addScaledVector(ax, -p.dot(ax));
      t.copy(target).applyQuaternion(rig.root.getWorldQuaternion(rq)); t.addScaledVector(ax, -t.dot(ax));
      if (p.lengthSq() < 1e-8 || t.lengthSq() < 1e-8) return;
      var ang = Math.atan2(cr.crossVectors(p, t).dot(ax), p.dot(t));
      fq.premultiply(r.setFromAxisAngle(ax, ang));
      fore.quaternion.copy(pq.invert().multiply(fq));
    });
  }

  /** 道具保持大致直立：每幀把「跟著手轉」和「角色直立」混合（k＝直立比例） */
  function stabilize(THREE, obj, root, k, extra, along) {
    obj.userData.q0 = obj.quaternion.clone();
    var hq = new THREE.Quaternion(), rq = new THREE.Quaternion(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
    var orig = obj.updateMatrixWorld;
    // 施法時手掌（袖口跟著手掌轉）可能和法杖平行 → 杖身會穿過袖口。夾角小於 48 度時，把杖頂往角色前方讓開
    var MIN = 0.84, u = new THREE.Vector3(), f = new THREE.Vector3(), pr = new THREE.Vector3(), fw = new THREE.Vector3(), g0 = new THREE.Quaternion(), dq = new THREE.Quaternion();
    function keepOff(q, r) {
      u.set(0, 1, 0).applyQuaternion(q); f.copy(along).applyQuaternion(obj.parent.getWorldQuaternion(g0));
      var c = u.dot(f), sg = c < 0 ? -1 : 1, a = Math.acos(Math.min(1, Math.abs(c))); if (a >= MIN) return;
      f.multiplyScalar(sg); fw.set(0, 0, 1).applyQuaternion(r); fw.addScaledVector(f, -fw.dot(f));
      pr.copy(u).addScaledVector(f, -u.dot(f)).addScaledVector(fw, 0.7 * (1 - a / MIN)); if (pr.lengthSq() < 1e-6) return;
      pr.normalize().multiplyScalar(Math.sin(MIN)).addScaledVector(f, Math.cos(MIN));
      q.premultiply(dq.setFromUnitVectors(u, pr));
    }
    obj.userData.upright = k;
    obj.updateMatrixWorld = function (force) {
      var kk = obj.userData.upright;
      if (kk > 0 && obj.parent) {
        obj.parent.getWorldQuaternion(hq); root.getWorldQuaternion(rq);
        if (extra) rq.multiply(extra);
        if (obj.userData.tiltQ) rq.multiply(obj.userData.tiltQ);
        qa.copy(hq).multiply(obj.userData.q0); qb.copy(qa).slerp(rq, kk);
        if (along) keepOff(qb, rq);
        obj.quaternion.copy(hq.invert().multiply(qb));
      }
      return orig.call(obj, force);
    };
  }

  /** 第一次在拿道具姿勢下畫出來時（手臂、手指都到位後）跑一次 fn，算道具的對齊 */
  function onFirstHold(obj, active, fn) {
    var orig = obj.updateMatrixWorld, n = 0, done = false;
    obj.updateMatrixWorld = function (force) {
      var r = orig.call(obj, force);
      if (!done && active() && ++n > 3 && obj.parent) { done = true; fn(); r = orig.call(obj, true); }
      return r;
    };
  }

  /** 把物件放到世界座標的位置／方向（掛在原本的骨頭下） */
  function setWorld(THREE, obj, pos, quat) {
    var pq = obj.parent.getWorldQuaternion(new THREE.Quaternion());
    obj.position.copy(obj.parent.worldToLocal(pos.clone()));
    obj.quaternion.copy(pq.invert().multiply(quat));
    if (obj.userData.q0) obj.userData.q0.copy(obj.quaternion);
  }

  /**
   * 法杖對齊（Socket＝握杖手的 Hand 骨頭）：拳心＝中指根部與彎回的指尖之間，
   * 杖身直立、極微往外傾，從拳心穿過 → 掌心貼杖、四指從前面包住、拇指扣在上面
   */
  function placeStaff(THREE, st, root, hand, F, fist, s) {
    var rq = root.getWorldQuaternion(new THREE.Quaternion()), sc = root.getWorldScale(new THREE.Vector3()).x;
    var hq = hand.getWorldQuaternion(new THREE.Quaternion());
    var palm = fist ? fist.palmL.clone().applyQuaternion(hq) : new THREE.Vector3();
    var tipB = F.Middle[2] || F.Middle[1];                                   // 拳心＝中指根部與彎回來的指尖中間（杖夾在掌心與四指之間）
    var c = F.Middle[0].getWorldPosition(new THREE.Vector3()).lerp(tipB.getWorldPosition(new THREE.Vector3()), 0.5).addScaledVector(palm, 0.004 * sc);
    var tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -s * (st.userData.tilt ? -st.userData.tilt : 0.05));
    if (st.userData.own) {                                             // 封口袖子：拳頭接在前臂的延長線上，手腕從袖口正中央出來
      var sq = rq.clone().multiply(st.userData.tiltQ || tilt), up = new THREE.Vector3(0, 1, 0).applyQuaternion(sq), h = hand.getWorldPosition(new THREE.Vector3()), fd = h.clone().sub(hand.parent.getWorldPosition(new THREE.Vector3())).normalize();
      var hd, br = st.userData.bar; if (br) up.set(1, 0, 0).applyQuaternion(sq);                                              // 橫桿：拳頭在桿子的垂直面上接手腕
      hd = fd.clone().addScaledVector(up, -fd.dot(up)).normalize(); c.copy(h).addScaledVector(fd, 0.016 * sc).addScaledVector(hd, (br ? 0.034 : st.userData.reach || 0.050) * sc);
    }
    if (st.userData.round) {                                           // 球：球心在掌心正前方，剛好貼著手掌和手指
      var w1 = hand.getWorldPosition(new THREE.Vector3()), m1 = F.Middle[0].getWorldPosition(new THREE.Vector3());
      c.copy(w1).lerp(m1, 0.95).addScaledVector(palm.normalize(), (st.userData.round + 0.0125) * sc); setWorld(THREE, st, c, rq.clone()); return;
    }
    setWorld(THREE, st, c, rq.clone().multiply(tilt));
  }

  /**
   * 書本對齊（Socket＝抱書手的 Hand 骨頭）：書立在掌心上、封面朝外前方、書口朝前、書背朝後，
   * 上緣往胸口靠；手在書下緣靠前的位置托住。最後讀身體表面，書背若碰到腰／胸就往外推到離 4mm
   */
  function placeBook(THREE, bk, rig, hand, F, fist, s) {
    var root = rig.root, rq = root.getWorldQuaternion(new THREE.Quaternion()), sc = root.getWorldScale(new THREE.Vector3()).x;
    var V = function (x, y, z) { return new THREE.Vector3(x, y, z); };
    var q = rq.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), s * 0.3))     // 上緣往身體中線靠
      .multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), s * 1.15));                    // 封面朝外前方、書口朝前
    var LP = bk.userData.laptop;                                                                       // 筆電：夾在腰側，封面比較朝前
    if (LP) {                                                                                          // 筆電：長邊前後放、夾在腰側
      var fd = hand.getWorldPosition(V(0, 0, 0)).sub(hand.parent.getWorldPosition(V(0, 0, 0))).applyQuaternion(rq.clone().invert()).normalize();
      var nz = V(s * 0.97, 0.10, 0.22).normalize();                                                    // 直立貼著腰側、封面朝外，不跟著前臂傾斜
      var nx = fd.clone().addScaledVector(nz, -fd.dot(nz)).normalize();                                 // 短邊順著前臂往下，手指勾住下緣
      q = rq.clone().multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(nx, nz.clone().cross(nx), nz)));
    }
    var box = bk.children[0], Wd = box.geometry.parameters.width, Hd = box.geometry.parameters.height;
    var pos = hand.getWorldPosition(new THREE.Vector3()).sub((LP ? V(0.022, -0.038, 0.056) : bk.userData.grip ? V(0.014, -0.040, 0.048) : V(0.022, -0.038, 0.031)).applyQuaternion(q).multiplyScalar(sc));   // 手腕在封面外側、靠書背下方，手掌按著封面、四指扣住書口
    setWorld(THREE, bk, pos, q);
    bk.updateMatrixWorld(true);
    // 防穿模：書範圍內的身體頂點（不含手臂／手），算它們在封面法線方向超過書背多少
    var cn = V(0, 0, 1).applyQuaternion(q), back = box.localToWorld(V(0, 0, -box.geometry.parameters.depth / 2));
    var ax = V(1, 0, 0).applyQuaternion(q), ay = V(0, 1, 0).applyQuaternion(q), ctr = box.localToWorld(V(0, 0, 0));
    var push = 0, gap = LP ? 0 : 0.004, v = new THREE.Vector3(), meshes = [];      // 筆電直接貼著外套
    root.traverse(function (o) { if (o.isSkinnedMesh) meshes.push(o); });
    meshes.forEach(function (m) {
      var g = m.geometry, Pa = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, bones = m.skeleton.bones;
      for (var k = 0; k < Pa.count; k++) {
        var ws = [SW.getX(k), SW.getY(k), SW.getZ(k), SW.getW(k)], is = [SI.getX(k), SI.getY(k), SI.getZ(k), SI.getW(k)], bi = is[0], bw = ws[0];
        for (var j = 1; j < 4; j++) if (ws[j] > bw) { bw = ws[j]; bi = is[j]; }
        if (/Arm|Hand|Shoulder/.test(bones[bi].name)) continue;
        v.fromBufferAttribute(Pa, k); m.boneTransform(k, v); v.applyMatrix4(m.matrixWorld);
        var d = v.clone().sub(ctr);
        if (Math.abs(d.dot(ax)) > Wd * sc / 2 || Math.abs(d.dot(ay)) > Hd * sc / 2) continue;
        var dep = v.clone().sub(back).dot(cn);                          // >0：身體在書背外側（穿進書裡）
        if (dep > -gap * sc && dep < 0.08 * sc) push = Math.max(push, dep + gap * sc);
      }
    });
    if (push > 0) { pos.addScaledVector(cn, push); setWorld(THREE, bk, pos, q); }
    bk.userData.fit = { push: push / sc };
  }

  /* 握姿手（models/grip.json，離線雕好的小網格）：原模型手指是低面數相黏的網格，彎成拳頭會擠成一團，
     所以拿道具時把原本的手藏起來，換成跟著道具的握姿手，再用一段手腕接回袖口。fist＝握法杖，clasp＝按住書封 */
  var gripData = {};
  function loadGrip(base, file) {
    var u = (base || "models/") + (file || "grip.json?v=1");
    return gripData[u] || (gripData[u] = w.fetch(u).then(function (r) { if (!r.ok) throw new Error("grip " + r.status); return r.json(); }));
  }
  function gripGeometry(THREE, d, unit) {
    var dec = function (s, C) { var t = atob(s), u = new Uint8Array(t.length); for (var i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return new C(u.buffer); };
    var p = dec(d.p, Int16Array), n = dec(d.n, Int8Array), a = dec(d.a, Uint8Array), P = new Float32Array(p.length), N = new Float32Array(p.length), C = new Float32Array(p.length);
    for (var i = 0; i < p.length; i++) { P[i] = p[i] * unit; N[i] = n[i] / 127; var k = a[(i / 3) | 0] / 255; C[i] = [0.72, 0.56, 0.46][i % 3] * (1 - k) + k; }   // 指縫暗一點、偏暖
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.BufferAttribute(N, 3)); g.setAttribute("color", new THREE.BufferAttribute(C, 3));
    g.setIndex(new THREE.BufferAttribute(dec(d.i, Uint16Array), 1));
    return g;
  }
  /** 藏起原本的手：手腕以外、權重屬於這隻手的三角面不畫（袖口保留） */
  function hideHand(THREE, rig, side, whole) {                      // whole：短袖，連前臂一起藏（手肘以下整塊換掉）；"hand"：袖口本來就封住的衣服，整隻手都藏、不用內襯
    var re = new RegExp(side + (whole && whole !== "hand" ? "(Hand|ForeArm)" : "Hand")), hand = rig.bones[side + "Hand"], fore = rig.bones[side + "ForeArm"];
    rig.root.traverse(function (m) {
      if (!m.isSkinnedMesh) return;
      var g = m.geometry, bs = m.skeleton.bones, hi = bs.indexOf(hand), fi = bs.indexOf(fore);
      if (hi < 0 || fi < 0 || !g.index) return;
      var at = function (k) { return new THREE.Vector3().setFromMatrixPosition(m.skeleton.boneInverses[k].clone().invert()); };
      var bi = m.bindMatrix.clone().invert(), h = at(hi).applyMatrix4(bi), ax = h.clone().sub(at(fi).applyMatrix4(bi)).normalize();
      // 袖口內襯：手腕後面一片深色圓片，從袖口看進去是陰影，不會看到空的袖管
      var ln = new THREE.Mesh(new THREE.CircleGeometry(0.031, 20), new THREE.MeshBasicMaterial({ color: lin(THREE, 0x6b4c38), side: THREE.DoubleSide }));
      ln.applyMatrix4(m.skeleton.boneInverses[hi].clone().multiply(m.bindMatrix).multiply(new THREE.Matrix4().compose(h.clone().addScaledVector(ax, -0.018),
        new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), ax), new THREE.Vector3(1, 1, 1)))); ln.name = "Prop_sleeve"; if (!whole) hand.add(ln);
      if ((g.userData.noHand || {})[side]) return;
      var P = g.attributes.position, I = g.attributes.skinIndex, W = g.attributes.skinWeight, hit = new Uint8Array(P.count), v = new THREE.Vector3(), isH = bs.map(function (b) { return re.test(b.name); });
      for (var k = 0; k < P.count; k++) {
        var s = (isH[I.getX(k)] ? W.getX(k) : 0) + (isH[I.getY(k)] ? W.getY(k) : 0) + (isH[I.getZ(k)] ? W.getZ(k) : 0) + (isH[I.getW(k)] ? W.getW(k) : 0);
        v.fromBufferAttribute(P, k).sub(h); var d = v.dot(ax), rr = v.addScaledVector(ax, -d).length();       // d：離手腕多遠、rr：離手臂中軸多遠（袖口在外圈，手腕在內圈）
        hit[k] = s > 0.4 && (whole || d > 0.0115 || (d > -0.02 && rr < 0.025)) ? 1 : 0;
      }
      var a = g.index.array, out = [];
      for (var t = 0; t < a.length; t += 3) if (!(hit[a[t]] || hit[a[t + 1]] || hit[a[t + 2]])) out.push(a[t], a[t + 1], a[t + 2]);
      g.userData.fullIndex = g.userData.fullIndex || g.index;          // 留著完整的手：坐下、釣魚時道具收起來，要換回來（bareHands）
      g.setIndex(new THREE.BufferAttribute(new a.constructor(out), 1));
      (g.userData.noHand = g.userData.noHand || {})[side] = true;
    });
  }
  /** 道具收起來時露出原本的手（on）／換回握姿手。只換這個角色自己的索引，頂點資料共用 */
  function bareHands(THREE, rig, on) {
    rig.root.traverse(function (m) {
      if (m.name === "Prop_sleeve") { m.visible = !on; return; } if (!m.isSkinnedMesh) return;
      if (!on) { if (m.userData.cutGeo) { m.geometry = m.userData.cutGeo; m.userData.cutGeo = null; } return; }
      var g = m.geometry; if (m.userData.cutGeo || !g.userData.fullIndex) return;
      var f = m.userData.bareGeo; if (!f || f.__of !== g) { f = m.userData.bareGeo = new THREE.BufferGeometry(); f.__of = g; for (var k in g.attributes) f.setAttribute(k, g.attributes[k]); f.setIndex(g.userData.fullIndex); f.groups = g.groups; f.boundingSphere = g.boundingSphere; f.boundingBox = g.boundingBox; }
      m.userData.cutGeo = g; m.geometry = f;
    });
  }
  /** 把握姿手掛在道具上；yaw：隨手腕方向繞道具長軸轉（法杖會自己保持直立，手要跟著朝向手腕） */
  function addGrip(THREE, rig, obj, side, d, unit, skin, yaw) {
    var hand = rig.bones[side + "Hand"], mid = fingerBones(rig.root, side).Middle[0];
    var mat = new THREE.MeshPhysicalMaterial({ color: skin, vertexColors: true, roughness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.32 });
    var grp = new THREE.Group(), me = new THREE.Mesh(gripGeometry(THREE, d, unit), mat); grp.name = "Prop_grip"; me.castShadow = true; grp.add(me);
    if (obj.userData.laptop || obj.userData.slim) { me.scale.set(0.80, 0.86, 0.95); me.position.fromArray(d.wrist).multiply(new THREE.Vector3(0.20, 0.14, 0.05)); }      // 握筆電：手掌小一點、手指短一點，以手腕為準縮放
    var plain = mat.clone(); plain.vertexColors = false;
    var tube = new THREE.Mesh(new THREE.CylinderGeometry(0.0235, d.wr * 0.97, 1, 18, 1, true), plain); tube.castShadow = true; grp.add(tube);
    var own = obj.userData.own, fore = hand.parent, e = new THREE.Vector3(), ball = null;                 // own：袖口封住的衣服，手腕順著前臂伸進袖子
    if (own) { ball = new THREE.Mesh(new THREE.SphereGeometry(d.wr * 0.985, 18, 12), plain); ball.position.fromArray(d.wrist); grp.add(ball); }
    var a = new THREE.Vector3().fromArray(d.wrist), ya = Math.atan2(a.x, a.z), b = new THREE.Vector3(), f = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
    var orig = grp.updateMatrixWorld;
    grp.updateMatrixWorld = function (force) {
      obj.worldToLocal(b.setFromMatrixPosition(hand.matrixWorld)); obj.worldToLocal(f.copy(mid.position).applyMatrix4(hand.matrixWorld));
      if (own) { obj.worldToLocal(e.setFromMatrixPosition(fore.matrixWorld)); f.copy(b).sub(e).normalize(); b.addScaledVector(f, -0.030); } else
      { f.sub(b).normalize(); b.addScaledVector(f, -0.022); }                       // 往袖子裡多伸一點，接縫藏在袖口內
      if (yaw) { grp.rotation.y = Math.atan2(b.x, b.z) - ya; b.applyAxisAngle(Y, -grp.rotation.y); }
      dir.copy(b).sub(a); var L = Math.max(1e-4, dir.length());
      tube.position.copy(a).addScaledVector(dir, 0.5); tube.scale.set(1, L, 1); tube.quaternion.setFromUnitVectors(Y, dir.divideScalar(L));
      return orig.call(grp, true);
    };
    obj.add(grp);
    return grp;
  }

  /** 挺拔站姿：站著不動時抬頭挺胸、雙腿打直、腳尖朝正前方；走跑、施法時平滑放開 */
  function standTall(THREE, rig, props, EASE, free, straps, opts, fH) {
    var B = rig.bones, root = rig.root, V = function (x, y, z) { return new THREE.Vector3(x, y, z); }, Q = function () { return new THREE.Quaternion(); };
    if (!B.Hips || !B.LeftFoot || !B.RightFoot) return;
    var ri = root.getWorldQuaternion(Q()).invert(), rot = function (x, y) { return Q().setFromEuler(new THREE.Euler(x, y, 0)); };
    var at = function (b) { return root.worldToLocal(b.getWorldPosition(V(0, 0, 0))); };
    var sw = 0, sT = 0, weight = function () {
      if (!props.hold) return (sw = 0);
      var t = w.performance.now() / 1000, d = Math.min(0.05, t - sT), on = (!props.holdFn || props.holdFn()) && (!props.idleFn || props.idleFn());
      if (d > 0.001) { sT = t; sw = Math.max(0, Math.min(1, sw + (on ? d : -d) / EASE)); }
      return sw * sw * (3 - 2 * sw); };
    var list = [], add = function (b, turn, breath) { if (b) list.push({ b: b, q: turn.multiply(ri.clone().multiply(b.getWorldQuaternion(Q()))), breath: breath || 0 }); };
    add(B.Hips, rot(0, 0)); add(B.Spine, rot(0, 0)); add(B.Spine1, rot(-0.05, 0)); add(B.Spine2, rot(-0.09, 0), 0.014);   // 胸口往上挺，帶一點呼吸
    add(B.Neck, rot(-0.02, 0)); add(B.Head, rot(-0.03, 0), 0.006);
    var rise = 0;
    ["Left", "Right"].forEach(function (S) {
      var U = B[S + "UpLeg"], K = B[S + "Leg"], F = B[S + "Foot"], T = F.children.filter(function (c) { return /ToeBase/.test(c.name); })[0], a = at(U), k = at(K), f = at(F), dir = V((f.x - a.x) * 0.6, f.y - a.y, 0).normalize();
      add(U, Q().setFromUnitVectors(k.clone().sub(a).normalize(), dir)); add(K, Q().setFromUnitVectors(f.clone().sub(k).normalize(), dir));
      rise = Math.max(rise, (a.distanceTo(k) + k.distanceTo(f)) * -dir.y - (a.y - f.y));
      if (T) { var td = at(T).sub(f), yaw = Math.atan2(td.x, td.z); add(F, rot(0, -yaw)); add(T, rot(0, -yaw)); }
    });
    var basis = function (d, f) { d = d.clone().normalize(); f = f.clone().addScaledVector(d, -f.dot(d)).normalize(); return new THREE.Matrix4().makeBasis(d, f, d.clone().cross(f)); };
    if (straps) {                                                      // 雙手握書包背帶：straps＝背帶握點離肩膀的位置 [外, 上, 前]（以手臂全長為 1）
      var held = [], chest = B.LeftShoulder && B.LeftShoulder.parent || B.Spine1, rs = root.getWorldScale(V(0, 0, 0)).x, u1 = 0;
      ["Left", "Right"].forEach(function (S) {
        var fx = S === "Left" ? 1 : -1, FB = fingerBones(root, S), A = at(B[S + "Arm"]), E = at(B[S + "ForeArm"]), H = at(B[S + "Hand"]), l1 = A.distanceTo(E), l2 = E.distanceTo(H), L = l1 + l2; u1 = L / 0.226;
        var g = V(fx * straps[0], straps[1], straps[2]).multiplyScalar(L), t = g.clone().add(V(fx * 0.031, -0.008, -0.002).multiplyScalar(u1)).applyAxisAngle(V(1, 0, 0), -0.09);
        var d = t.length(), n = t.clone().divideScalar(d), x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
        var pole = V(fx * 0.34, -0.93, -0.22); pole.addScaledVector(n, -pole.dot(n)).normalize(); var el = n.clone().multiplyScalar(x).addScaledVector(pole, h);
        add(B[S + "Arm"], Q().setFromUnitVectors(E.clone().sub(A).normalize(), el.clone().normalize())); add(B[S + "ForeArm"], Q().setFromUnitVectors(H.clone().sub(E).normalize(), t.clone().sub(el).normalize()));
        if (FB.Middle && FB.Index && FB.Pinky) add(B[S + "Hand"], Q().setFromRotationMatrix(basis(V(-fx * 0.80, 0.36, 0.20), V(fx * 0.3, 1, 0.12)).multiply(basis(at(FB.Middle[0]).sub(H), at(FB.Index[0]).sub(at(FB.Pinky[0]))).transpose())));
        var an = new THREE.Group(); an.name = "Prop_strap"; an.visible = false; held.push(an);
        mount(THREE, chest, an, root.localToWorld(A.clone().add(g)), root.getWorldQuaternion(Q()), rs);
      });
      // 握住時換成握姿手，走跑、施法時換回自己的手（模型只換一次索引，不重複載入）
      // 拳頭＋手腕＋前臂是一整塊（strap_school.json，依這個站姿做的），所以手腕沒有接縫
      loadGrip(opts.base, "strap_school.json?v=1").then(function (J) {
        var mat = new THREE.MeshPhysicalMaterial({ color: lin(THREE, opts.style.skin || 0xf4c18d), vertexColors: true, roughness: 0.74, clearcoat: 0.1, clearcoatRoughness: 0.45 });
        ["Left", "Right"].forEach(function (S, i) { var me = new THREE.Mesh(gripGeometry(THREE, J[opts.style.strapHand + S.charAt(0)], J.unit), mat); me.name = "Prop_grip"; me.castShadow = true; held[i].add(me); hideHand(THREE, rig, S, true); });
        var sm = null; root.traverse(function (o) { if (o.isSkinnedMesh && o.geometry.userData.fullIndex) sm = o; });
        hook(B.Hips, function () { var on = weight() > 0.55; held[0].visible = held[1].visible = on; if (sm && !!sm.userData.cutGeo === on) bareHands(THREE, rig, !on); });
      }).catch(function (e) { console.warn("[Props]", e.message); });
    }
    else if (free && opts.style.strap1) {                              // 一隻手握住肩上的背帶（strap1＝握點離肩膀 [外, 上, 前]，手臂全長為 1）：整隻手臂固定在胸口上，走路、跑步也握著，施法時才放開
      var sx = free === "Left" ? 1 : -1, gp = opts.style.strap1, GB = fingerBones(root, free), sh = B[free + "Shoulder"], ch = sh.parent, a0 = at(B[free + "Arm"]), e0 = at(B[free + "ForeArm"]), h0b = at(B[free + "Hand"]), m1 = a0.distanceTo(e0), m2 = e0.distanceTo(h0b), mL = m1 + m2, us = mL / 0.226;
      var gq = V(sx * gp[0], gp[1], gp[2]).multiplyScalar(mL), tg = gq.clone().add(V(sx * 0.031, -0.008, -0.002).multiplyScalar(us)).applyAxisAngle(V(1, 0, 0), -0.09), dd = Math.min(tg.length(), mL * 0.995), nn = tg.clone().normalize(), xx = (m1 * m1 - m2 * m2 + dd * dd) / (2 * dd), hh = Math.sqrt(Math.max(0, m1 * m1 - xx * xx));
      var pl = V(sx * 0.62, -0.78, -0.12); pl.addScaledVector(nn, -pl.dot(nn)).normalize(); var eb = nn.clone().multiplyScalar(xx).addScaledVector(pl, hh), rel = function (b) { return ri.clone().multiply(b.getWorldQuaternion(Q())); };
      var up1 = ch, hit = null; while (up1 && !(hit = list.filter(function (l) { return l.b === up1; })[0])) up1 = up1.parent;      // 胸口（鎖骨的上一節）站好時的方向
      var cT = hit ? hit.q.clone().multiply(rel(up1).invert().multiply(rel(ch))) : rel(ch), sT0 = cT.clone().multiply(rel(ch).invert().multiply(rel(sh)));
      var tq = [sT0, Q().setFromUnitVectors(e0.clone().sub(a0).normalize(), eb.clone().normalize()).multiply(rel(B[free + "Arm"])), Q().setFromUnitVectors(h0b.clone().sub(e0).normalize(), nn.clone().multiplyScalar(dd).sub(eb).normalize()).multiply(rel(B[free + "ForeArm"])),
        Q().setFromRotationMatrix(basis(V(-sx * 0.80, 0.36, 0.20), V(sx * 0.3, 1, 0.12)).multiply(basis(at(GB.Middle[0]).sub(h0b), at(GB.Index[0]).sub(at(GB.Pinky[0]))).transpose())).multiply(rel(B[free + "Hand"]))];
      var bs4 = [sh, B[free + "Arm"], B[free + "ForeArm"], B[free + "Hand"]], loc = tq.map(function (q, i) { return (i ? tq[i - 1] : cT).clone().invert().multiply(q); });
      var kw = 0, kT = 0, grab = function () { if (!props.hold) return (kw = 0); var t = w.performance.now() / 1000, d = Math.min(0.05, t - kT); if (d > 0.001) { kT = t; kw = Math.max(0, Math.min(1, kw + (!props.holdFn || props.holdFn() ? d : -d) / EASE)); } return kw * kw * (3 - 2 * kw); };
      var gb = blendHooks(THREE, bs4, grab); bs4.forEach(function (b, i) { hook(b, function () { if (grab() > 0) b.quaternion.copy(loc[i]); }); }); gb();
      var anc = new THREE.Group(); anc.name = "Prop_strap"; anc.visible = false; mount(THREE, ch, anc, root.localToWorld(a0.clone().add(gq)), root.getWorldQuaternion(Q()), root.getWorldScale(V(0, 0, 0)).x);
      loadGrip(opts.base, "strap_school.json?v=1").then(function (J) {
        var mt = new THREE.MeshPhysicalMaterial({ color: lin(THREE, opts.style.skin || opts.skin || 0xf4c18d), vertexColors: true, roughness: 0.74, clearcoat: 0.1, clearcoatRoughness: 0.45 }), ge = gripGeometry(THREE, J[opts.style.strapHand + free.charAt(0)], J.unit), me; var gpA = ge.attributes.position, gi = ge.index.array, keep = [], nr = function (i) { return Math.hypot(gpA.getX(i), gpA.getY(i), gpA.getZ(i)) < (opts.style.gripCut || 0.070); };
        for (var ti = 0; ti < gi.length; ti += 3) if (nr(gi[ti]) && nr(gi[ti + 1]) && nr(gi[ti + 2])) keep.push(gi[ti], gi[ti + 1], gi[ti + 2]);      // 長袖：前臂藏在袖子裡，只留手和手腕
        ge.setIndex(new THREE.BufferAttribute(new Uint16Array(keep), 1)); me = new THREE.Mesh(ge, mt); me.name = "Prop_grip"; me.castShadow = true; anc.add(me);
        hideHand(THREE, rig, free, "hand");
        // 施法放開背帶時露出自己的手：把這隻手的三角面另外做成一塊，和握姿手輪流顯示
        var own = [], src = []; root.traverse(function (o) { if (o.isSkinnedMesh && o.geometry.userData.fullIndex) src.push(o); });
        src.forEach(function (m) {
          var g = m.geometry, I = g.attributes.skinIndex, W = g.attributes.skinWeight, hi = m.skeleton.bones.indexOf(B[free + "Hand"]), full = g.userData.fullIndex.array, out = [];
          var re = new RegExp(free + "Hand"), isH = m.skeleton.bones.map(function (b) { return re.test(b.name); }); if (hi < 0) return;
          var hit = function (k) { return (isH[I.getX(k)] ? W.getX(k) : 0) + (isH[I.getY(k)] ? W.getY(k) : 0) + (isH[I.getZ(k)] ? W.getZ(k) : 0) + (isH[I.getW(k)] ? W.getW(k) : 0) > 0.4; };
          for (var t = 0; t < full.length; t += 3) if (hit(full[t]) || hit(full[t + 1]) || hit(full[t + 2])) out.push(full[t], full[t + 1], full[t + 2]);
          if (!out.length) return;
          var hg = new THREE.BufferGeometry(); for (var k in g.attributes) hg.setAttribute(k, g.attributes[k]); hg.setIndex(new THREE.BufferAttribute(new full.constructor(out), 1)); hg.boundingSphere = g.boundingSphere; hg.boundingBox = g.boundingBox;
          var hm = new THREE.SkinnedMesh(hg, m.material); hm.name = "Prop_hand"; hm.castShadow = m.castShadow; hm.frustumCulled = m.frustumCulled; hm.position.copy(m.position); hm.quaternion.copy(m.quaternion); hm.scale.copy(m.scale); m.parent.add(hm); hm.bind(m.skeleton, m.bindMatrix); hm.visible = false; own.push([hm, m]);
        });
        hook(B.Hips, function () { var on = grab() > 0.55; anc.visible = on; own.forEach(function (e) { e[0].visible = !on && !e[1].userData.cutGeo; }); });
      }).catch(function (e) { console.warn("[Props]", e.message); });
    }
    else if (free && B[free + "Arm"]) {                                      // 沒拿東西的手：自然垂在身側、手肘微彎、手心朝大腿
      var fx = free === "Left" ? 1 : -1, FB = fingerBones(root, free), A = at(B[free + "Arm"]), E = at(B[free + "ForeArm"]), H = at(B[free + "Hand"]), up2 = V(fx * 0.17, -0.98, 0).normalize(), lo2 = V(fx * 0.05, -0.97, 0.22).normalize();
      var hip = opts.style.hip, hf = V(-fx * 0.02, -0.93, 0.36), hs = V(-fx * 0.25, 0, 1);
      if (hip) {                                                       // 插腰：手腕放在腰側（hip＝手腕位置 [外, 高, 前]），手肘往外撐開，手指順著腰往前包
        var l1 = A.distanceTo(E), l2 = E.distanceTo(H), t0 = V(fx * hip[0], hip[1], hip[2]).sub(A), d0 = Math.min(t0.length(), (l1 + l2) * 0.995), n0 = t0.clone().normalize(), x0 = (l1 * l1 - l2 * l2 + d0 * d0) / (2 * d0), h0 = Math.sqrt(Math.max(0, l1 * l1 - x0 * x0)), po = V(fx * 0.95, 0.05, -0.38);
        po.addScaledVector(n0, -po.dot(n0)).normalize(); up2 = n0.clone().multiplyScalar(x0).addScaledVector(po, h0).normalize(); lo2 = n0.clone().multiplyScalar(d0).sub(up2.clone().multiplyScalar(l1)).normalize(); hf = V(-fx * 0.50, -0.12, 0.86); hs = V(fx * 0.05, 0.97, 0.14);
      }
      add(B[free + "Arm"], Q().setFromUnitVectors(E.clone().sub(A).normalize(), up2)); add(B[free + "ForeArm"], hip && FB.Index && FB.Pinky ? Q().setFromRotationMatrix(basis(lo2, hs).multiply(basis(H.clone().sub(E), at(FB.Index[0]).sub(at(FB.Pinky[0]))).transpose())) : Q().setFromUnitVectors(H.clone().sub(E).normalize(), lo2));      // 插腰：前臂跟著手掌一起轉，手腕才不會擰
      if (FB.Middle && FB.Index && FB.Pinky) {                             // 手掌：指尖順著前臂往下、食指側朝前
        add(B[free + "Hand"], Q().setFromRotationMatrix(basis(hf, hs).multiply(basis(at(FB.Middle[0]).sub(H), at(FB.Index[0]).sub(at(FB.Pinky[0]))).transpose())));
      }
    }
    // 腳尖：動作本身帶外八，依骨架的外八角度沿小腿軸轉正（走路、跑步、施法都有效）；站著時再對準正前方
    var feet = [], on = function () { return props.hold ? 1 : 0; };
    ["Left", "Right"].forEach(function (S) {
      var F = B[S + "Foot"], T = F.children.filter(function (c) { return /ToeBase/.test(c.name); })[0]; if (!T) return;
      var td = at(T).sub(at(F)), fix = Q().setFromAxisAngle(F.position.clone().normalize(), Math.atan2(td.x, td.z) * 0.92), i = list.findIndex(function (e) { return e.b === F; }), st = list.splice(i, 1)[0];
      feet.push({ b: F, fix: fix, q: st.q });
    });
    var fBegin = blendHooks(THREE, feet.map(function (e) { return e.b; }), on);
    feet.forEach(function (e) {
      var pq = Q(), rq = Q();
      hook(e.b, function () { if (!props.hold) return; e.b.quaternion.premultiply(e.fix); var k = weight(); if (k <= 0) return;
        e.b.parent.getWorldQuaternion(pq); root.getWorldQuaternion(rq); e.b.quaternion.slerp(pq.invert().multiply(rq).multiply(e.q), k); });
    });
    fBegin();
    var hp = B.Hips.position.clone(), up = root.localToWorld(V(0, rise, 0)).sub(root.localToWorld(V(0, 0, 0))), pm = new THREE.Matrix3().setFromMatrix4(B.Hips.parent.matrixWorld).invert(); hp.add(up.applyMatrix3(pm));
    var begin = blendHooks(THREE, list.map(function (e) { return e.b; }), weight);
    list.forEach(function (e) {
      var pq = Q(), rq = Q(), bq = Q(), X = V(1, 0, 0);
      hook(e.b, function () { if (weight() <= 0) return; e.b.parent.getWorldQuaternion(pq); root.getWorldQuaternion(rq);
        if (e.breath) rq.multiply(bq.setFromAxisAngle(X, Math.sin(w.performance.now() / 1000 * 1.7) * e.breath)); e.b.quaternion.copy(pq.invert().multiply(rq).multiply(e.q)); });
    });
    begin();
    var src = hp.clone(), out = V(1e9, 0, 0);
    hook(B.Hips, function () { var p = B.Hips.position, k = weight(); if (fH) fH.state.amount = 0.36 * k; if (p.equals(out)) p.copy(src); else src.copy(p); if (k > 0) p.lerp(hp, k); out.copy(p); });
  }

  function attach(THREE, rig, list, opts) {
    opts = opts || {};
    var B = rig.bones, root = rig.root, props = rig.props || {};
    var V = function (x, y, z) { return new THREE.Vector3(x, y, z); };
    root.updateMatrixWorld(true);
    var rs = root.getWorldScale(new THREE.Vector3()), rq = root.getWorldQuaternion(new THREE.Quaternion());
    var wp = function (o) { return o.getWorldPosition(new THREE.Vector3()); };
    if (opts.style && opts.style.mat) armClear(THREE, rig, "Left", opts.style.mat);          // 最先裝，才會在所有手勢算完後最後執行
    // 拿道具的手臂姿勢（角色座標：+Z 前、+X 角色左手、+Y 上），只在待機／走跑跳時套用
    props.hold = true;
    // 參考圖：左手直握法杖（手在胸口高度），右手前臂橫在身前、把書抱在右側腰胸前。opts.staffHand 可改成 "Right"
    var SS = (opts.staffHand || opts.style && opts.style.staffHand) === "Right" ? "Right" : "Left", BS = SS === "Left" ? "Right" : "Left";
    var ss = SS === "Left" ? 1 : -1, bs = -ss;                       // +1＝角色左側（+X）
    var hasS = list.indexOf("staff") >= 0 && B[SS + "Hand"], hasB = list.indexOf("book") >= 0 && B[BS + "Hand"];
    var RD = !!opts.style && /^(ball|coconut|compass)$/.test(opts.style.shape), CO = RD && opts.style.shape !== "ball", CM = CO && opts.style.shape === "compass", BK = !hasB && opts.style && opts.style.basket && B[BS + "ForeArm"];      // 圓的東西用自己的手貼住；CO：椰子掌心朝上托；BK：另一隻前臂掛提籃
    var fK = BK ? makeFist(THREE, rig, BS, 0.32, false) : null;
    var fS = hasS ? makeFist(THREE, rig, SS, CM ? 0.10 : RD ? 0.30 : 0.85, !RD) : null;          // 握拳要在站姿下算彎曲軸；握杖的手拇指扣住
    var fB = hasB ? makeFist(THREE, rig, BS, 0.75) : null;             // 抱書的手：手指彎起來包住書的下緣
    var fH = !hasB && opts.style && opts.style.hip ? makeFist(THREE, rig, BS, 0, true) : null;      // 插腰的手：站著時手指彎起來貼著腰
    var hw = 0, hwT = 0, EASE = 0.24;                                 // 固定姿勢的比例 0～1，0.24 秒過渡
    var weight = function () {
      if (!props.hold) return (hw = 0);                              // 換算動作時：立刻完全放開
      var t = w.performance.now() / 1000, d = Math.min(0.05, t - hwT); 
      if (d > 0.001) { hwT = t; hw = Math.max(0, Math.min(1, hw + (!props.holdFn || props.holdFn() ? d : -d) / EASE)); }
      return hw * hw * (3 - 2 * hw);
    };
    var holding = function () { return weight() > 0; }, held = function () { return weight() >= 1; };
    var armB = []; if (hasS) armB.push(B[SS + "Arm"], B[SS + "ForeArm"], B[SS + "Hand"]); if (hasB) armB.push(B[BS + "Arm"], B[BS + "ForeArm"]); if (BK) armB.push(B[BS + "Arm"], B[BS + "ForeArm"], B[BS + "Hand"]);
    var blendBegin = blendHooks(THREE, armB.filter(Boolean), weight);
    var U = V(0, 1, 0);
    var swS = { q: new THREE.Quaternion(), ax: V(1, 0, 0), k: 0.7, fmax: 0.15, measure: B[SS + "Arm"], lean: new THREE.Quaternion(), eu: new THREE.Euler(), ss: ss }, swB = { q: new THREE.Quaternion(), ax: V(1, 0, 0), k: 0.6, fmax: 0.5, out: bs * 0.32, measure: B[BS + "Arm"] };
    if (opts.style && opts.style.shape === "lantern") { swS.k = 0.18; swS.fmax = 0.05; }                    // 提燈：走路時手穩一點，燈才不會撞到腿
    var BL = opts.style && opts.style.shape === "ball"; if (BL) { swS.k = 0.12; swS.fmax = 0.04; } if (CO) { swS.k = 0.15; swS.fmax = 0.05; } if (BK) { swB.k = 0.15; swB.fmax = 0.06; }          // 抱球：手臂穩穩夾著，走跑只跟著微微晃
    if (hasS && B[SS + "Arm"]) {
      // 握杖（參考圖）：上臂微往外前、手肘微彎；前臂斜向前上；前臂扭轉讓掌心朝身體中線；
      // 手腕再往下折一點讓手指朝前 → 拳頭的「指圈」變成直立，直立的杖身剛好從掌心與五指之間穿過
      if (fS) palmHook(THREE, rig, B[SS + "ForeArm"], B[SS + "Hand"], fS.palm, CM ? V(-ss * 0.04, 1, 0) : CO ? V(-ss * 0.10, 1, -0.10) : BL ? V(-ss * 0.80, 0.60, 0.10) : V(-ss, 0, -0.15), holding);
      var PT = opts.style && /^(pointer|flask|lantern|bottle)$/.test(opts.style.shape);          // 指讀棒、燒瓶
      var FK = PT && opts.style.shape !== "pointer";                      // 燒瓶比較寬，手收近身體一點：手肘微張、拳頭舉到肩膀高度
      var LN = PT && opts.style.shape === "lantern";                   // 提燈：手肘往外張、前臂放平，燈身才不會碰到袖子
      aimHook(THREE, rig, B[SS + "Arm"], B[SS + "ForeArm"], CM ? V(ss * 0.34, -0.94, 0.06) : CO ? V(ss * 0.42, -0.90, 0.06) : BL ? V(ss * (opts.style.out || 0.83), -0.60, -0.10) : LN ? V(ss * 0.57, -0.81, 0.10) : FK ? V(ss * 0.36, -0.92, 0.14) : PT ? V(ss * 0.38, -0.86, 0.34) : V(ss * 0.2, -0.95, 0.22), holding, swS);
      aimHook(THREE, rig, B[SS + "ForeArm"], B[SS + "Hand"], CM ? V(ss * 0.14, 0.24, 0.96) : CO ? V(ss * 0.34, 0.46, 0.82) : BL ? V(ss * 0.28, -0.88, 0.38) : LN ? V(ss * 0.10, 0.66, 0.74) : FK ? V(ss * 0.12, 0.76, 0.64) : PT ? V(ss * 0.15, 0.69, 0.71) : V(ss * 0.05, 0.55, 0.83), holding, swS);
      var FSm = fingerBones(root, SS).Middle;
      if (FSm && FSm[0]) aimHook(THREE, rig, B[SS + "Hand"], FSm[0], CM ? V(-ss * 0.10, 0.02, 1) : CO ? V(-ss * 0.10, 0.06, 1) : BL ? V(-ss * 0.35, -0.55, 0.75) : V(-ss * 0.15, 0.05, 1), holding, swS);
    }
    if (hasB && B[BS + "Arm"]) {
      // 抱書（參考圖）：上臂貼著身體側邊下垂、手肘彎；前臂往前稍往內、略往下，手在右腰前；
      // 前臂扭轉讓掌心朝上偏內，書立在掌心、夾在前臂內側與腰側之間
      if (fB) palmHook(THREE, rig, B[BS + "ForeArm"], B[BS + "Hand"], fB.palm, V(-bs, 0.5, 0), holding);
      var LT = opts.style && opts.style.bookShape === "laptop";       // 夾筆電：手肘外張、前臂往前下方收回腰側
      aimHook(THREE, rig, B[BS + "Arm"], B[BS + "ForeArm"], LT ? V(bs * 0.44, -0.88, -0.12) : V(bs * 0.3, -0.95, 0.06), holding, swB);
      aimHook(THREE, rig, B[BS + "ForeArm"], B[BS + "Hand"], LT ? V(bs * 0.04, -0.87, 0.46) : V(bs * 0.1, -0.4, 0.91), holding, swB);
    }
    if (BK) {                                                          // 提籃掛在前臂上：手肘彎成直角、手掌朝上微彎，走路、跑步也提著
      palmHook(THREE, rig, B[BS + "ForeArm"], B[BS + "Hand"], fK.palm, V(-bs * 0.55, 0.85, -0.10), holding);
      aimHook(THREE, rig, B[BS + "Arm"], B[BS + "ForeArm"], V(bs * 0.56, -0.83, 0.02), holding, swB);
      aimHook(THREE, rig, B[BS + "ForeArm"], B[BS + "Hand"], V(bs * 0.12, 0.24, 0.96), holding, swB);
      var FKm = fingerBones(root, BS).Middle; if (FKm && FKm[0]) aimHook(THREE, rig, B[BS + "Hand"], FKm[0], V(-bs * 0.12, 0.34, 0.93), holding, swB);
    }
    blendBegin();
    if (opts.style && opts.style.stance) standTall(THREE, rig, props, EASE, hasS ? (hasB || BK ? null : BS) : SS, opts.style.straps, opts, fH);
    root.updateMatrixWorld(true);
    // 握姿手只做了「左手法杖、右手書」這一組；載入失敗就沿用原本的手
    var skin = lin(THREE, opts.skin || 0xf4c18d);
    var grip = function (obj, side, kind, yaw) {
      if (SS !== "Left" && !obj.userData.right) return;
      loadGrip(opts.base, obj.userData.grip).then(function (J) { var on = obj; if (obj.userData.bar) { on = new THREE.Group(); on.rotation.z = Math.PI / 2; on.userData = { own: true }; obj.add(on); on.updateMatrixWorld(true); }      // 橫桿：握姿手轉 90 度
        addGrip(THREE, rig, on, side, J[kind], J.unit, skin, yaw); hideHand(THREE, rig, side, obj.userData.own ? "hand" : false); }).catch(function (e) { console.warn("[Props]", e.message); });
    };
    if (hasS) {
      var FS = fingerBones(root, SS);
      var st = makeStaff(THREE, opts.style);
      mount(THREE, B[SS + "Hand"], st, wp(B[SS + "Hand"]), rq.clone(), rs.x);
      stabilize(THREE, st, root, opts.upright != null ? opts.upright : st.userData.round ? 0 : st.userData.bar ? 0.96 : 0.85, st.userData.bar ? null : swS.lean, FS.Middle ? FS.Middle[0].position.clone().normalize() : null);
      onFirstHold(st, held, function () { placeStaff(THREE, st, root, B[SS + "Hand"], FS, fS, ss); if (!st.userData.round) grip(st, SS, "fist", true); });
      props.staff = st; props.fistStaff = fS && fS.state;
    }
    if (hasB) {
      var FB = fingerBones(root, BS);
      var bk = makeBook(THREE, opts.base, opts.style);
      mount(THREE, B[BS + "Hand"], bk, wp(B[BS + "Hand"]), rq.clone(), rs.x);
      onFirstHold(bk, held, function () { placeBook(THREE, bk, rig, B[BS + "Hand"], FB, fB, bs); grip(bk, BS, "clasp", false); });
      props.book = bk; props.fistBook = fB && fB.state;
    }
    if (BK) {
      var bs1 = makeBasket(THREE), fa = B[BS + "ForeArm"]; mount(THREE, fa, bs1, wp(fa).lerp(wp(B[BS + "Hand"]), 0.55), rq.clone(), rs.x); stabilize(THREE, bs1, root, 1); props.bag = bs1; props.fistBag = fK && fK.state;
    }
    if (list.indexOf("bag") >= 0 && B.Hips) {
      var bg = makeBag(THREE), bp = (opts.style && opts.style.bag) || [0.158, 0.322, -0.012];
      mount(THREE, B.Hips, bg, root.localToWorld(V(bp[0], bp[1], bp[2])), rq.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, bp[3] || 0, bp[4] || 0))), rs.x * 1.28); props.bag = bg;
    }
    props.glow = function (k) { if (props.staff && props.staff.userData.crystal) props.staff.userData.crystal.emissiveIntensity = 0.55 * (k == null ? 1 : k); };
    props.bareHands = function (on) { bareHands(THREE, rig, on); };
    rig.props = props;
    return props;
  }

  NS.Props = { attach: attach, makeStaff: makeStaff, makeBook: makeBook };
})(window);
