/*!
 * world-hall-plants.js — 世界樹各樓層的室內植栽：圖鑑植物（world-eco-codex.js，近景 ≤180 面），2026-12-27
 *   位置由各樓層的裝潢程式決定（hallGrove 的 fern／broad／pot），這裡只決定種什麼、多大：
 *     fern、broad＝花槽裡的矮叢與闊葉；pot＝盆栽，放在地上且大小 2.5 以上是落地盆，其餘是桌上、層架小盆。
 *   每層樓一個主題（THEME，改品種只改這裡，名稱＝圖鑑 id）；相鄰的位置種同一種，看起來是一叢一叢。
 *   主題加 round: true＝全部種在白色圓盆（花槽的 fern／broad 也會配盆，不會懸空）。
 *   同一張葉片圖集合併成一次繪製，每個 hallGrove 最多三次；低畫質用中景模型。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld; if (!NS || !NS.eco) return;
  var THEME = {
    h1: { big: ["fiddle", "parlour"], desk: ["clarinervium", "peperomia"], own: ["bonsai"], fern: ["rabbitfoot", "maidenhair", "ctenanthe", "clarinervium"], broad: ["parlour", "crystalhope", "adansonii"] },                       // 品質認證：深色岩洞、蕨與深綠脈葉
    h2: { big: ["fiddle", "zz", "tineke"], desk: ["pilea", "marble", "peperomia"], own: ["kerrii", "pearls"], fern: ["marble", "ctenanthe", "rabbitfoot", "brasil"], broad: ["peru", "adansonii", "schefflera"] },                 // 營運市場：明亮大葉
    h3: { big: ["schefflera", "parlour", "maculata"], desk: ["hypoestes", "brasil", "moonvalley"], own: ["hoyacompacta", "xmascactus"], fern: ["maidenhair", "ctenanthe", "brasil", "hypoestes", "asparagus"], broad: ["phalaenopsis", "ghost", "marble"] },   // 內容傳播：蘭花與彩葉
    h4: { big: ["bambino", "tineke", "schefflera"], desk: ["pilea", "peperomia", "moonvalley"], own: ["hearts", "pearls", "kerrii"], fern: ["asparagus", "whitestar", "pilea", "rabbitfoot"], broad: ["peperomia", "marble", "adansonii"] },   // 課程研發：清新圓葉
    h5: { big: ["raven", "cylindrica", "zz"], desk: ["flytrap", "tillandsia", "scindapsus"], own: ["bonsai", "burro"], fern: ["rattlesnake", "scindapsus", "tillandsia", "rosso"], broad: ["cylindrica", "crystalhope", "peru"] },          // 研發實驗：造型特殊的標本感
    h6: { big: ["maculata", "tineke", "fiddle"], desk: ["nanouk", "triostar", "hypoestes"], own: ["xmascactus", "hearts"], fern: ["zebrina", "hypoestes", "fittonia", "triostar"], broad: ["oxalis", "nanouk", "angelwing"] },              // 品牌創意：紫、粉彩葉
    h7: { big: ["strelitzia", "fiddle", "zz"], desk: ["clarinervium", "phalaenopsis", "ctenanthe"], own: ["bonsai", "kerrii"], fern: ["clarinervium", "ctenanthe", "rabbitfoot", "maidenhair"], broad: ["phalaenopsis", "peru", "schefflera"] },   // 總院：沉穩深綠、白蘭
    dk: { big: ["strelitzia", "schefflera", "cylindrica"], desk: ["peperomia", "pilea"], own: ["bonsai"], fern: ["asparagus", "rabbitfoot", "brasil", "ctenanthe"], broad: ["strelitzia", "adansonii", "marble"] }                    // 觀景台
  };
  NS.hallPlantTheme = THEME;
  var F = null, MATS = {};
  /** 素材只備妥一次，全部樓層共用（渲染場只拿來取幾何與圖集，本身不畫） */
  function field(c) { return F || (F = NS.eco.createField({ THREE: c.THREE, scene: new c.THREE.Group(), quality: "mid", maxItems: 1 })); }
  /** 室內材質：葉背不變黑；自發光乘頂點色，夜晚與背光處仍看得到葉色 */
  function mat(THREE, map) {
    var k = map ? map.uuid : "-"; if (MATS[k]) return MATS[k];
    var m = new THREE.MeshStandardMaterial({ map: map || null, vertexColors: true, side: THREE.DoubleSide, roughness: 0.72, envMapIntensity: 0.35, emissive: 0xffffff, emissiveMap: map || null, emissiveIntensity: 0.16 }); if (map) m.alphaTest = 0.45;
    m.onBeforeCompile = function (s) { s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 geometryNormal = normal;").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor;"); };
    m.customProgramCacheKey = function () { return "hallPlant"; }; m.name = "hall-plants"; m.userData.noEnhance = true; return (MATS[k] = m);
  }
  /** o = { G 樓層群組, low, theme, list: [[種類, x, y, z, 大小, 盆色, 盆口半徑, 盆高]] } */
  NS.hallPlants = function (c, o) {
    if (!o.list.length) return; var THREE = c.THREE, Q = THEME[o.theme] || THEME.h4, r = NS.util.rng(o.list.length * 13 + 5), lod = o.low ? 1 : 0, seq = { big: 0, desk: 0 }, last = "";
    var plan = o.list.map(function (p) {
      var kind = p[0], own = false, L, id, R0 = Math.hypot(p[1], p[3]), a = Math.atan2(p[3], p[1]) + Math.PI;
      if (kind === "pot") {
        if (p[4] >= 2.5 && p[2] < 0.3) id = Q.big[seq.big++ % Q.big.length];
        else { own = Q.own.length && seq.desk % 3 === 2 && p[4] >= 1.2; L = own ? Q.own : Q.desk; id = L[(own ? (seq.desk / 3 | 0) : seq.desk) % L.length]; if (id === last && L.length > 1) id = L[(L.indexOf(id) + 1) % L.length]; last = id; seq.desk++; }
      } else { L = Q[kind]; var w2 = R0 < 6 ? 0.62 : 0.115, s = Math.floor(a / w2), h = Math.abs(Math.sin(s * 12.99 + (kind === "fern" ? 3.1 : 7.7)) * 43758.5); id = L[Math.floor((h - Math.floor(h)) * L.length)]; }   // 依方位分段：同一段種同一種
      return { p: p, own: own, gone: false, id: "eco_pl_" + id, ry: r() * 6.283, k: 0.88 + r() * 0.26, t: 0.88 + r() * 0.22 };
    });
    var f = field(c), ids = {}; plan.forEach(function (q) { ids[q.id] = 1; });
    Promise.all(Object.keys(ids).map(function (id) { return f.preload(id).catch(function (e) { console.warn("室內植栽 " + id + "：" + e.message); }); })).then(function () {
      var B = {}, qt = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), n3 = new THREE.Color();
      var bin = function (map) { var k = map ? map.uuid : "-"; return B[k] || (B[k] = { map: map, p: [], n: [], u: [], c: [], i: [] }); };
      var put = function (b, g, x, y, z, s, ry, t) {
        var A = g.attributes, P = A.position.array, N = A.normal.array, U = A.uv && A.uv.array, C = A.color && A.color.array, m = A.position.count, b0 = b.p.length / 3, cs = Math.cos(ry), sn = Math.sin(ry), j;
        for (j = 0; j < m; j++) { var a = j * 3, px = P[a] * s, pz = P[a + 2] * s; b.p.push(x + px * cs + pz * sn, y + P[a + 1] * s, z - px * sn + pz * cs); b.n.push(N[a] * cs + N[a + 2] * sn, N[a + 1], -N[a] * sn + N[a + 2] * cs); b.u.push(U ? U[j * 2] : 0, U ? U[j * 2 + 1] : 0); if (C) b.c.push(C[a] * t, C[a + 1] * t, C[a + 2] * t); else b.c.push(t, t, t); }
        if (g.index) for (j = 0; j < g.index.count; j++) b.i.push(b0 + g.index.getX(j)); else for (j = 0; j < m; j++) b.i.push(b0 + j);
      };
      var tris = 0, made = [];
      var draw = function () {
      made.forEach(function (m) { o.G.remove(m); m.geometry.dispose(); }); made = []; B = {}; tris = 0;
      plan.forEach(function (q) {
        var L = f.geometryOf(q.id, lod); if (!L || q.gone) return; var p = q.p, s = p[4], bb = L.geo.boundingBox, h = bb.max.y, rad = Math.max(-bb.min.x, bb.max.x, -bb.min.z, bb.max.z), y = p[2], k;
        if (p[0] === "pot" || Q.round) {
          var ph = p[7], pr = p[6], desk = p[0] !== "pot"; if (Q.round) { pr = desk ? Math.min(0.24, 0.07 + 0.13 * s) : Math.max(0.1, pr * (s >= 2.5 ? 1.08 : 1.15)); ph = pr * 1.42; }
          if (q.own) k = Math.min(0.35 * s / h, 0.21 * s / rad);
          else {
            k = desk ? Math.min(s * 0.95 / h, s * 0.62 / rad) * q.k : s >= 2.5 && y < 0.3 ? Math.min((1.12 + (q.k - 0.88) * 1.3) / h, 0.62 / rad) : Math.min(0.24 * s / h, 0.3 * s / rad);
            var pg = pot(THREE, o.low, Q.round), b1 = bin(null), bc = b1.c.length; pg.scale(pr, ph, pr); put(b1, pg, p[1], y, p[3], 1, 0, 1); n3.set(Q.round ? "#fbf9f4" : p[5] || "#e4d3b4").convertSRGBToLinear();
            for (var j = 0; j < pg.attributes.position.count; j++) { var soil = pg.userData.soil[j], sh = 0.86 + 0.14 * pg.userData.v[j]; b1.c[bc + j * 3] = soil ? 0.035 : n3.r * sh; b1.c[bc + j * 3 + 1] = soil ? 0.022 : n3.g * sh; b1.c[bc + j * 3 + 2] = soil ? 0.012 : n3.b * sh; }
            tris += pg.index.count / 3; pg.dispose(); y += ph * 0.87;
          }
        } else k = Math.min(s * 1.05 / h, s * 0.72 / rad) * q.k;
        put(bin(L.mat.map || null), L.geo, p[1], y, p[3], k, q.ry, q.t); tris += L.tris;
      });
      Object.keys(B).forEach(function (k) {
        var b = B[k]; if (!b.i.length) return; var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(b.u, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(b.c, 3)); g.setIndex(b.i); g.computeBoundingSphere();
        var m = new THREE.Mesh(g, mat(THREE, b.map)); m.name = "hall-plants"; m.receiveShadow = true; o.G.add(m); made.push(m);
      });
      };
      register(c, o, plan, f); draw(); plan.ready = draw;
      (NS.hallPlantStat || (NS.hallPlantStat = {}))[o.theme] = ((NS.hallPlantStat || {})[o.theme] || 0) + tris;
    });
  };
  /** 每一株登記到 GM 佈置模式：可以單獨點選刪除，刪完整批重建一次（仍是同樣的繪製次數） */
  function register(c, o, plan, f) {
    var LN = NS.liveNative; if (!LN) return; var V = new c.THREE.Vector3(); o.G.updateWorldMatrix(true, false);
    plan.forEach(function (q) {
      var p = q.p, big = p[0] === "pot" && p[4] >= 2.5 && p[2] < 0.3, h = big ? 1.5 : Math.max(0.3, Math.min(0.9, p[4] * 0.5)), d = NS.eco.defs[q.id]; if (!d) return; V.set(p[1], p[2], p[3]).applyMatrix4(o.G.matrixWorld);
      LN.add({ kind: "hp:" + o.theme, name: d.name + (p[0] === "pot" ? "（盆栽）" : ""), id: "hp:" + o.theme + "@" + p[1].toFixed(2) + "," + p[2].toFixed(2) + "," + p[3].toFixed(2), x: V.x, y: V.y, z: V.z, pick: big ? 0.4 : 0.2, ring: big ? 0.6 : 0.3, h: h, root: o.G, room: true, post: big,
        set: function (v) { q.gone = v; if (plan.ready) plan.ready(); } }, c.phys);
    });
  }
  /** 陶盆：收底、盆口有一圈厚邊、盆土；單位尺寸（盆口半徑 1、高 1） */
  function pot(THREE, low, round) {
    var pf = round ? [[0, 0], [0.5, 0], [0.8, 0.13], [0.98, 0.34], [1.02, 0.52], [0.95, 0.76], [0.8, 0.95], [0.78, 1], [0.7, 1], [0.7, 0.88], [0, 0.88]] : [[0, 0], [0.62, 0], [0.67, 0.03], [0.93, 0.8], [1.05, 0.82], [1.05, 1], [0.9, 1], [0.88, 0.88], [0, 0.88]], n = round ? (low ? 14 : 22) : low ? 8 : 14, g = new THREE.LatheGeometry(pf.map(function (q) { return new THREE.Vector2(q[0], q[1]); }), n), m = g.attributes.position.count, s = [], v = [], K = pf.length;
    for (var i = 0; i < m; i++) { var k = i % K; s.push(k >= K - 2); v.push(pf[k][1]); } g.userData = { soil: s, v: v }; return g;
  }
})(window);
