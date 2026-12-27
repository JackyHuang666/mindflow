/*!
 * world-portal — 通用傳送門（2026-12-27）：白石拱門＋金邊＋徽記＋旋轉光幕；通往任何地圖或遊戲都用這一套，只換主題
 *   NS.portalThemes：主題（color 主色、color2 亮絲、edge 外緣、gem 寶石、icon 徽記、dress 周邊裝飾、off 尚未開放）。新增目的地＝加一筆主題。
 *   c.warpGate(o)：{ x, z, y, face 門的正面朝向, theme, name, sub, ... } ＋ 其中一種：
 *     to: [x,y,z], yaw, msg  → 走進去直接傳送（世界樹島面 ↔ 1F）；  pick: 函式 → 走進去呼叫一次，離開後才會再觸發（村莊的目的地選單、之後開啟其他遊戲）
 *   c.villageGates(list)：五個村莊各一座，走進去選目的地；到達時站在對方的傳送門前。
 *   造型依材質合併（每座 8 次繪製）；手機與低畫質減面；離鏡頭太遠不畫。
 */
(function (w) {
  "use strict";
  var RC = 1.95, R0 = 1.5, R1 = 2.02, A0 = -0.70;
  function rnd(s) { return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
  function merge(T, list) {
    var n = 0; list = list.map(function (g) { var q = g.index ? g.toNonIndexed() : g; n += q.attributes.position.count; q.userData.c = g.userData.c; return q; });
    var P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), o = 0;
    list.forEach(function (g) { P.set(g.attributes.position.array, o); N.set(g.attributes.normal.array, o); var k = g.attributes.position.count, c = g.userData.c || new T.Color(1, 1, 1); for (var i = 0; i < k; i++) { C[o + i * 3] = c.r; C[o + i * 3 + 1] = c.g; C[o + i * 3 + 2] = c.b; } o += k * 3; });
    var G = new T.BufferGeometry(); G.setAttribute("position", new T.BufferAttribute(P, 3)); G.setAttribute("normal", new T.BufferAttribute(N, 3)); G.setAttribute("color", new T.BufferAttribute(C, 3)); return G;
  }
  var ICON = {
    tree: function (x) { x.fillRect(118, 130, 20, 70); [[128, 90, 46], [88, 116, 32], [168, 116, 32]].forEach(function (c) { x.beginPath(); x.arc(c[0], c[1], c[2], 0, 7); x.fill(); }); x.beginPath(); x.moveTo(118, 180); x.quadraticCurveTo(112, 200, 82, 206); x.lineTo(174, 206); x.quadraticCurveTo(144, 200, 138, 180); x.fill(); },
    water: function (x) { x.beginPath(); x.moveTo(128, 46); x.bezierCurveTo(150, 90, 190, 120, 190, 154); x.arc(128, 154, 62, 0, Math.PI); x.bezierCurveTo(66, 120, 106, 90, 128, 46); x.fill(); },
    earth: function (x) { x.beginPath(); x.moveTo(40, 196); x.lineTo(104, 74); x.lineTo(138, 134); x.lineTo(160, 102); x.lineTo(216, 196); x.fill(); },
    fire: function (x) { x.beginPath(); x.moveTo(132, 40); x.bezierCurveTo(140, 90, 196, 110, 188, 160); x.bezierCurveTo(182, 208, 74, 212, 68, 156); x.bezierCurveTo(66, 128, 90, 118, 94, 94); x.bezierCurveTo(112, 112, 128, 90, 132, 40); x.fill(); },
    wind: function (x) { x.lineWidth = 17; x.lineCap = "round"; x.beginPath(); x.moveTo(46, 104); x.lineTo(150, 104); x.arc(150, 76, 28, Math.PI / 2, -Math.PI, true); x.stroke(); x.beginPath(); x.moveTo(46, 138); x.lineTo(186, 138); x.arc(186, 164, 26, -Math.PI / 2, Math.PI * .9); x.stroke(); x.beginPath(); x.moveTo(70, 172); x.lineTo(130, 172); x.stroke(); },
    light: function (x) { x.beginPath(); x.arc(128, 128, 36, 0, 7); x.fill(); for (var i = 0; i < 8; i++) { x.save(); x.translate(128, 128); x.rotate(i * Math.PI / 4); x.beginPath(); x.moveTo(-10, -50); x.lineTo(0, -88); x.lineTo(10, -50); x.fill(); x.restore(); } },
    game: function (x) { x.beginPath(); x.moveTo(128, 44); [[150, 104], [212, 108], [164, 146], [180, 206], [128, 172], [76, 206], [92, 146], [44, 108], [106, 104]].forEach(function (p) { x.lineTo(p[0], p[1]); }); x.fill(); },
    hall: function (x) { x.beginPath(); x.moveTo(128, 48); x.lineTo(212, 100); x.lineTo(44, 100); x.fill(); x.fillRect(52, 108, 152, 14); [64, 104, 138, 178].forEach(function (a) { x.fillRect(a, 128, 15, 56); }); x.fillRect(46, 190, 164, 16); },
    lock: function (x) { x.lineWidth = 16; x.beginPath(); x.arc(128, 108, 34, Math.PI, 0); x.lineTo(162, 128); x.moveTo(94, 108); x.lineTo(94, 128); x.stroke(); x.fillRect(76, 122, 104, 76); }
  };
  function badge(T, o) { var c = document.createElement("canvas"); c.width = c.height = 256; var x = c.getContext("2d"), g = x.createRadialGradient(128, 100, 10, 128, 128, 128), k = new T.Color(o.color), k3 = o.edge ? new T.Color(o.edge) : k; g.addColorStop(0, "#" + k.clone().lerp(new T.Color(0xffffff), .25).getHexString()); g.addColorStop(1, "#" + k3.clone().multiplyScalar(.5).getHexString()); x.fillStyle = g; x.fillRect(0, 0, 256, 256); x.fillStyle = x.strokeStyle = "#fff8e2"; ICON[o.icon](x); return new T.CanvasTexture(c); }
  function sign(T, o) {
    var c = document.createElement("canvas"); c.width = 512; c.height = 224; var x = c.getContext("2d"), i, r = rnd(7); x.fillStyle = "#6b4727"; x.fillRect(0, 0, 512, 224);
    for (i = 0; i < 60; i++) { x.fillStyle = "rgba(" + (r() > .5 ? "30,16,6," : "190,140,90,") + (.05 + r() * .1) + ")"; x.fillRect(0, r() * 224, 512, 1 + r() * 4); }
    x.strokeStyle = "#e6bf6a"; x.lineWidth = 6; x.strokeRect(12, 12, 488, 200); x.textAlign = "center"; x.fillStyle = "#fff3d2"; x.font = "bold 74px 'Noto Sans CJK TC','Noto Sans TC',sans-serif"; x.fillText(o.name, 256, 108); x.font = "38px 'Noto Sans CJK TC','Noto Sans TC',sans-serif"; x.fillStyle = "#f0cd8c"; x.fillText(o.sub || "", 256, 174); return new T.CanvasTexture(c);
  }
  function srgb(T, t) { t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t; }
  function build(T, o) {
    var g = new T.Group(), R = rnd(o.seed || 11), col = new T.Color(o.color), col2 = new T.Color(o.color2 || o.color), low = !!o.low, SG = low ? 0.5 : 1, off = !!o.off, GA = off ? 0x77736a : col.clone().lerp(new T.Color(0xffffff), .12), GB = off || !o.gem ? GA : new T.Color(o.gem), col3 = new T.Color(o.edge || o.color), S = [], Gd = [], Gl = [], i, a;
    var put = function (L, q, c, x, y, z, rx, ry, rz) { if (rz) q.rotateZ(rz); if (rx) q.rotateX(rx); if (ry) q.rotateY(ry); q.translate(x || 0, y || 0, z || 0); q.userData.c = new T.Color(c); if (!c.isColor || c.srgb || L === Gl) q.userData.c.convertSRGBToLinear(); L.push(q); return q; };
    var tone = function (h, v) { var c = new T.Color(h), k = 1 + (R() - .5) * v; c.multiplyScalar(k); c.srgb = 1; return c; };
    // 石台：三層淺圓盤（很低，走上去不會卡）
    put(S, new T.CylinderGeometry(2.75, 2.95, .7, low ? 28 : 48), 0xb9b2a2, 0, -.33, 0); put(S, new T.CylinderGeometry(2.25, 2.3, .1, low ? 28 : 48), 0xd6cfbf, 0, .012, 0);
    // 拱圈：一塊一塊的楔形石
    var n = 17, A1 = Math.PI - A0, st = (A1 - A0) / n;
    for (i = 0; i < n; i++) {
      var s = new T.Shape(), b0 = A0 + i * st + .008, b1 = A0 + (i + 1) * st - .008, key = i === 8, e = key ? 0 : (i % 2 ? .035 : 0);
      s.absarc(0, 0, R1 + e, b0, b1, false); s.absarc(0, 0, R0 + .02, b1, b0, true);
      var dp = .44 + (i % 2 ? .05 : 0) + 0, q = new T.ExtrudeGeometry(s, { depth: dp, bevelEnabled: true, bevelThickness: .03, bevelSize: .025, bevelOffset: -.025, bevelSegments: 1, curveSegments: low ? 2 : 4 });
      put(S, q, tone(0xe9e3d5, .1), 0, RC, -dp / 2);
    }
    // 兩側石座
    [-1, 1].forEach(function (sd) {
      var x = sd * 1.42; put(S, new T.BoxGeometry(.92, .16, .92), 0xcfc7b6, x, .19, 0); put(S, new T.BoxGeometry(.76, .44, .72), 0xe4ddce, x, .49, 0); put(S, new T.BoxGeometry(.9, .12, .84), 0xd8d0bf, x, .76, 0);
      put(Gd, new T.BoxGeometry(.93, .035, .87), 0xffffff, x, .69, 0); put(Gd, new T.BoxGeometry(.94, .035, .94), 0xffffff, x, .28, 0);
      [-1, 1].forEach(function (f) { put(Gd, new T.TorusGeometry(.13, .022, 6, 4), 0xffffff, x, .49, f * .365); put(Gl, new T.OctahedronGeometry(.085), GB, x, .49, f * .37); });
    });
    // 金邊、寶石、發光刻紋
    [-1, 1].forEach(function (f) {
      put(Gd, new T.TorusGeometry(R0 + .03, .035, low ? 4 : 6, low ? 28 : 48, A1 - A0), 0xffffff, 0, RC, f * .25, 0, 0, A0); put(Gd, new T.TorusGeometry(R1 - .03, .025, low ? 4 : 6, low ? 28 : 48, A1 - A0), 0xffffff, 0, RC, f * .275, 0, 0, A0);
      put(Gl, new T.TorusGeometry(1.70, .013, 3, low ? 28 : 48, A1 - A0), GA, 0, RC, f * .258, 0, 0, A0); put(Gl, new T.TorusGeometry(1.86, .013, 3, low ? 28 : 48, A1 - A0), GA, 0, RC, f * .258, 0, 0, A0);
      for (i = 0; i < 34; i++) { a = A0 + (i + .5) * (A1 - A0) / 34; if (Math.abs(a - Math.PI / 2) < .2 || i % 4 === 1) continue; put(Gl, new T.BoxGeometry(i % 3 ? .03 : .075, .018, .02), GA, Math.cos(a) * 1.78, RC + Math.sin(a) * 1.78, f * .275, 0, 0, a + (i % 2 ? .6 : 0)); }
      [.12, .86, Math.PI - .86, Math.PI - .12].forEach(function (a) { var x = Math.cos(a) * 1.78, y = RC + Math.sin(a) * 1.78; put(Gd, new T.TorusGeometry(.105, .028, 4, low ? 10 : 16), 0xffffff, x, y, f * .285); var h = new T.SphereGeometry(.09, low ? 8 : 12, low ? 5 : 8); h.scale(1, 1, .6); put(Gl, h, GB, x, y, f * .29); });
    });
    // 頂部徽記＋兩片金翼
    var cy = RC + R1 + .12; put(S, new T.CylinderGeometry(.45, .45, .62, 32), 0xe9e3d5, 0, cy, 0, Math.PI / 2);
    [-1, 1].forEach(function (f) { put(Gd, new T.TorusGeometry(.4, .045, low ? 5 : 8, low ? 20 : 36), 0xffffff, 0, cy, f * .32); });
    [-1, 1].forEach(function (sd) { for (i = 0; i < 3; i++) { var s2 = new T.Shape(); s2.moveTo(0, -.05); s2.quadraticCurveTo(.34, -.03, .62 - i * .13, .26); s2.quadraticCurveTo(.26, .16, 0, .09); var q2 = new T.ExtrudeGeometry(s2, { depth: .07, bevelEnabled: true, bevelThickness: .015, bevelSize: .015, bevelSegments: 1, curveSegments: 8 }); q2.rotateZ(-.32 + i * .36); if (sd < 0) q2.rotateY(Math.PI); put(Gd, q2, 0xffffff, sd * .38, cy - .08 + i * .13, sd < 0 ? .035 : -.035); } });
    put(Gl, new T.OctahedronGeometry(.11), GB, 0, cy + .62, 0); put(Gd, new T.ConeGeometry(.07, .16, 8), 0xffffff, 0, cy + .46, 0);
    // 周邊裝飾（唯一會換造型的部分）
    DRESS[o.dress || "none"](T, put, S, R, tone, low);
    // 指示牌
    var add = function (q, m, sh) { var h = new T.Mesh(q, m); h.castShadow = sh !== false; h.receiveShadow = sh !== false; g.add(h); return h; };
    if (o.name) { put(S, new T.CylinderGeometry(.05, .06, 1.9, 8), 0x5b3b20, 2.72, .55, .75); put(S, new T.BoxGeometry(1.14, .52, .07), 0x5b3b20, 2.72, 1.28, .82, 0, -.2); var sm = new T.MeshStandardMaterial({ map: srgb(T, sign(T, o)), roughness: .8, emissive: 0xffffff, emissiveIntensity: .12 }); sm.emissiveMap = sm.map; var sp = add(new T.PlaneGeometry(1.08, .47), sm, false); sp.position.set(2.712, 1.28, .862); sp.rotation.y = -.2; }
    var stone = new T.MeshStandardMaterial({ vertexColors: true, roughness: .82, metalness: 0, side: 2, emissive: 0x9fb4d8, emissiveIntensity: 0 }), gold = new T.MeshStandardMaterial({ color: new T.Color(off ? 0x9b9384 : 0xe6b04a).convertSRGBToLinear(), roughness: .34, metalness: .55, emissive: 0x4a2806, emissiveIntensity: off ? 0 : .5 });
    stone.customProgramCacheKey = function () { return "mfportal"; }; stone.onBeforeCompile = function (sh) { sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvP=position;"); sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vP;float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}").replace("#include <color_fragment>", "#include <color_fragment>\nfloat nn=n3(vP*3.+40.)*.6+n3(vP*14.+40.)*.4;diffuseColor.rgb*=.78+.4*nn;diffuseColor.rgb*=mix(.72,1.,smoothstep(0.,.8,vP.y));"); };
    add(merge(T, S), stone); add(merge(T, Gd), gold);
    var glowM = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }); add(merge(T, Gl), glowM, false);
    var bm = new T.MeshBasicMaterial({ map: srgb(T, badge(T, o)), toneMapped: false }); if (off) bm.color.set(0x8a8a8a);[1, -1].forEach(function (f) { var q = add(new T.CircleGeometry(.37, low ? 20 : 32), bm, false); q.position.set(0, cy, f * .325); if (f < 0) q.rotation.y = Math.PI; });
    // 光幕：緩慢旋轉的星雲漩渦（同一支著色器，只換兩個顏色）
    var U = { t: { value: 0 }, a: { value: col }, b: { value: col2 }, e: { value: col3 }, k: { value: off ? 0 : 1 }, near: { value: 0 }, dp: { value: o.deep || .16 } }, vs = new T.Shape(); vs.moveTo(-1.02, -RC + .1); vs.lineTo(-1.02, -1.1); vs.absarc(0, 0, 1.5, Math.PI + .82, -.82, true); vs.lineTo(1.02, -RC + .1);
    var vm = new T.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: true, side: 2, toneMapped: false, vertexShader: "varying vec2 v;void main(){v=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: "varying vec2 v;uniform float t,k,near,dp;uniform vec3 a,b,e;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}float fb(vec2 p){return n(p)*.55+n(p*2.1+7.)*.3+n(p*4.3+3.)*.15;}" +
        "void main(){float r=length(v)/1.5;r=min(r,1.25);float an=1.9*(1.-r)*2.2+t*.25;vec2 q=mat2(cos(an),-sin(an),sin(an),cos(an))*v;float c=fb(q*1.7+3.)*.65+fb(q*3.4-t*.12)*.35;float arm=smoothstep(.42,.72,c);vec3 d=mix(a*dp,a*.85,smoothstep(.25,.6,c));d=mix(d,b,arm*.75);d=mix(d,e*.95,smoothstep(.55,.95,r)*smoothstep(.3,.7,c)*.8);d+=mix(b,vec3(1.),.6)*exp(-r*r*9.)*.75;d+=mix(e,vec3(1.),.3)*smoothstep(.72,1.,r)*(1.-smoothstep(1.,1.12,r))*.5;vec2 s=floor(q*17.);float st=step(.965,h(s))*smoothstep(.45,.0,length(fract(q*17.)-.5));d+=st*(.6+.4*sin(t*2.+h(s+3.)*40.));float al=mix(.86,.97,arm);if(k<.5){d=vec3(.10,.11,.13)+c*.08;al=.8;}d*=.92+near*.3;gl_FragColor=vec4(pow(clamp(d,0.,1.),vec3(2.2)),al);\n#include <encodings_fragment>\n}" });
    var veil = add(new T.ShapeGeometry(vs, 40), vm, false); veil.position.set(0, RC, 0);
    // 地面光圈＋飄浮光點
    var ringM = new T.MeshBasicMaterial({ color: col.clone().convertSRGBToLinear(), transparent: true, opacity: off ? 0 : .8, depthWrite: false, toneMapped: false }), rg = []; put(rg, new T.RingGeometry(1.92, 2.0, 60), 0xffffff, 0, 0, 0, -Math.PI / 2); put(rg, new T.RingGeometry(1.62, 1.65, 60), 0xffffff, 0, 0, 0, -Math.PI / 2);
    for (i = 0; i < 12; i++) { a = i / 12 * 6.283; put(rg, new T.CircleGeometry(.055, 4), 0xffffff, Math.cos(a) * 1.79, 0, Math.sin(a) * 1.79, -Math.PI / 2); } add(merge(T, rg), ringM, false).position.y = .072;
    var pc = o.low ? 14 : 34, pp = new Float32Array(pc * 3), sd = []; for (i = 0; i < pc; i++) sd.push([(R() - .5) * 3, R(), .25 + R() * 1.1, R() * 6]);
    var pg = new T.BufferGeometry(); pg.setAttribute("position", new T.BufferAttribute(pp, 3)); var dc = document.createElement("canvas"); dc.width = dc.height = 32; var dx = dc.getContext("2d"), dg = dx.createRadialGradient(16, 16, 0, 16, 16, 16); dg.addColorStop(0, "#fff"); dg.addColorStop(.3, "rgba(255,255,255,.7)"); dg.addColorStop(1, "rgba(255,255,255,0)"); dx.fillStyle = dg; dx.fillRect(0, 0, 32, 32);
    var pts = new T.Points(pg, new T.PointsMaterial({ map: new T.CanvasTexture(dc), color: col.clone().lerp(new T.Color(0xffffff), .3), size: .13, transparent: true, depthWrite: false, toneMapped: false })); pts.frustumCulled = false; if (!off) g.add(pts);
    return { group: g, near: U.near, gold: gold, tick: function (t) { U.t.value = t; for (var i = 0; i < pc; i++) { var s = sd[i], u = (s[1] + t * .06) % 1; pp[i * 3] = s[0] + Math.sin(t * .6 + s[3]) * .15; pp[i * 3 + 1] = .2 + u * 3.6; pp[i * 3 + 2] = s[2]; } pg.attributes.position.needsUpdate = true; },
      night: function (n) { stone.emissiveIntensity = n * .05; } };
  }
  // ── 周邊裝飾 ──
  function sides(f) { [-1, 1].forEach(function (sd) { f(sd); }); }
  function leaf(T, l) { var q = new T.BufferGeometry(), v = [0, 0, 0, l * .32, l * .45, .03, 0, l, 0, 0, 0, 0, 0, l, 0, -l * .32, l * .45, .03]; q.setAttribute("position", new T.BufferAttribute(new Float32Array(v), 3)); q.computeVertexNormals(); return q; }
  function tuft(T, put, D, R, tone, x, y, z, n, l, c) { for (var i = 0; i < n; i++) put(D, leaf(T, l * (.6 + R() * .6)), tone(c, .5), x + (R() - .5) * .22, y, z + (R() - .5) * .22, .3 + R() * .8, R() * 6.3); }
  function rock(T, put, D, R, tone, x, z, s, c) { var q = new T.IcosahedronGeometry(s, 1), p = q.attributes.position, i, m = {}; for (i = 0; i < p.count; i++) { var k = [p.getX(i), p.getY(i), p.getZ(i)].map(function (v) { return v.toFixed(3); }).join(), f = m[k] || (m[k] = .8 + R() * .35); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * .72, p.getZ(i) * f); } q.computeVertexNormals(); put(D, q, tone(c, .2), x, s * .4, z, 0, R() * 6); }
  function crystal(T, put, L, R, x, z, h, c, tilt) { var q = new T.CylinderGeometry(h * .17, h * .13, h * .72, 6); q.translate(0, h * .36, 0); var t = new T.ConeGeometry(h * .17, h * .28, 6); t.translate(0, h * .86, 0);[q, t].forEach(function (k) { put(L, k, c, x, .05, z, tilt[0], 0, tilt[1]); }); }
  var DRESS = {
    none: function () { },
    roots: function (T, put, D, R, tone, low) {
      sides(function (sd) {
        for (var k = 0; k < 4; k++) { var pts = [], n = 16, end = [1.45, 1.22, 1.75, .75][k], ph = k * 1.7 + (sd > 0 ? 0 : .8), th = [.17, .13, .09, .075][k];
          pts.push(new T.Vector3(sd * (3.1 + k * .22), -.12, .5 - k * .42)); pts.push(new T.Vector3(sd * (2.55 + k * .08), .16, .42 - k * .34));
          for (var i = 0; i <= n; i++) { var a = -.52 + (end + .52) * i / n, rr = 2.03 + .07 * Math.cos(ph + i * .8), z = Math.sin(ph + i * .62) * .3; pts.push(new T.Vector3(sd * Math.cos(a) * rr, RC + Math.sin(a) * rr, z)); }
          var cv = new T.CatmullRomCurve3(pts), q = new T.TubeGeometry(cv, low ? 26 : 48, th, low ? 5 : 7, false), p = q.attributes.position, N = q.attributes.normal, u = q.attributes.uv;
          for (i = 0; i < p.count; i++) { var f = 1 - .72 * u.getX(i), w = (1 + .16 * Math.sin(u.getY(i) * 6.283 * 3 + u.getX(i) * 14)) * f - 1; p.setXYZ(i, p.getX(i) + N.getX(i) * th * w, p.getY(i) + N.getY(i) * th * w, p.getZ(i) + N.getZ(i) * th * w); }
          q.computeVertexNormals(); put(D, q, tone(k % 2 ? 0x6e4a2a : 0x83592f, .1));
          for (i = 5; i < 36; i += low ? 2 : 1) { var P = cv.getPoint(i / 37); if (R() < .35) continue; var up = P.y > .3 ? .1 : .16; if (R() < .5) { var m = new T.IcosahedronGeometry(.07 + R() * .06, low ? 0 : 1); m.scale(1.3, .55, 1.2); put(D, m, tone(0x6f9a34, .4), P.x, P.y + up * (1 - i / 60), P.z); } else tuft(T, put, D, R, tone, P.x, P.y + .03, P.z, 4, .2, R() < .5 ? 0x7fb440 : 0x5c9238); }
          for (i = 0; i < 5; i++) { P = cv.getPoint(.3 + R() * .6); for (var h = 0; h < 5; h++) { var l = new T.CircleGeometry(.045, 5); l.translate(0, .05, 0); put(D, l, 0xffe9a8, P.x, P.y + .06, P.z + .16, 0, 0, h * 1.2566); } }
        } });
    },
    water: function (T, put, D, R, tone, Gl) { sides(function (sd) { [[2.3, .35, .95, .1], [2.55, .05, .62, .35], [2.12, .62, .5, -.05], [2.5, -.4, .8, .25], [2.75, .4, .4, .45]].forEach(function (k, i) { crystal(T, put, D, R, sd * k[0], k[1], k[2], i % 2 ? 0x8fdcff : 0x4fb4f0, [.1, -sd * k[3]]); }); rock(T, put, D, R, tone, sd * 2.7, -.1, .25, 0x7f93a6); }); },
    earth: function (T, put, D, R, tone) { sides(function (sd) { rock(T, put, D, R, tone, sd * 2.4, .1, .42, 0xa98a5e); rock(T, put, D, R, tone, sd * 2.72, .5, .24, 0xb99a6c); rock(T, put, D, R, tone, sd * 2.6, -.45, .3, 0x9a7d55); for (var i = 0; i < 6; i++) tuft(T, put, D, R, tone, sd * (2.1 + R() * .7), .04, .3 + R() * .6, 7, .34, 0x6f9e3a); for (i = 0; i < 9; i++) { var x = sd * (2.05 + R() * .8), z = .4 + R() * .6, y = .22 + R() * .2; for (var h = 0; h < 5; h++) { var l = new T.CircleGeometry(.05, 6); l.translate(0, .055, 0); put(D, l, i % 2 ? 0xffc23c : 0xff9a5a, x, y, z, 0, 0, h * 1.2566); } } }); },
    fire: function (T, put, D, R, tone, Gl) { sides(function (sd) { rock(T, put, D, R, tone, sd * 2.4, .1, .46, 0x4a3632); rock(T, put, D, R, tone, sd * 2.75, .45, .27, 0x3f2e2b); rock(T, put, D, R, tone, sd * 2.65, -.5, .33, 0x523a34); [[2.3, .5, .8, .15], [2.62, .2, .55, .4], [2.45, .72, .38, .2]].forEach(function (k, i) { crystal(T, put, D, R, sd * k[0], k[1], k[2], i ? 0xff7a2a : 0xff4a22, [.12, -sd * k[3]]); }); }); },
    wind: function (T, put, D, R, tone) { sides(function (sd) { var pts = []; for (var i = 0; i <= 26; i++) { var a = -.6 + (sd > 0 ? 1.9 : 1.2) * i / 26; pts.push(new T.Vector3(sd * Math.cos(a) * (2.05 + .05 * Math.sin(i)), RC + Math.sin(a) * 2.05, Math.sin(i * .7) * .27)); } var cv = new T.CatmullRomCurve3(pts); put(D, new T.TubeGeometry(cv, 60, .028, 5), 0x5f7d3a); for (i = 0; i < 46; i++) { var P = cv.getPoint(i / 46); tuft(T, put, D, R, tone, P.x, P.y, P.z + .04, 3, .26, i % 3 ? 0x54b06a : 0x9fdc7a); } for (i = 0; i < 5; i++) tuft(T, put, D, R, tone, sd * (2.2 + R() * .5), .04, .2 + R() * .6, 8, .42, 0x5fb877); }); },
    light: function (T, put, D, R, tone, Gl) { sides(function (sd) { [[2.32, .3, .9, .1], [2.6, .1, .55, .35], [2.2, .65, .42, 0]].forEach(function (k, i) { crystal(T, put, D, R, sd * k[0], k[1], k[2], i ? 0xfff0b0 : 0xffd766, [.08, -sd * k[3]]); }); for (var i = 0; i < 5; i++) tuft(T, put, D, R, tone, sd * (2.15 + R() * .6), .04, .3 + R() * .6, 6, .3, 0xe8e4c0); }); }
  };

  // ── 主題 ──
  var NS = w.MFWorld, P = NS.Ctx.prototype, TH = NS.portalThemes = {
    tree:  { color: 0x3fd6a0, color2: 0xffe08a, icon: "tree", dress: "roots" },
    water: { color: 0x2a72e8, color2: 0x9fd8ff, icon: "water", dress: "water" },
    earth: { color: 0x1f8f4c, color2: 0xd98a34, edge: 0xb0622c, gem: 0xd98228, icon: "earth", dress: "earth" },      // 綠＋琥珀棕：地元素法杖水晶的漸層（Props.js earthGrad）
    wind:  { color: 0x7fd6ea, color2: 0xf2feff, icon: "wind", dress: "wind" },
    fire:  { color: 0xf0502a, color2: 0xffd070, icon: "fire", dress: "fire" },
    light: { color: 0xf2c84e, color2: 0xfffbe8, deep: .5, icon: "light", dress: "light" },
    hall:  { color: 0x7650e0, color2: 0xffe39a, gem: 0xe8b23c, icon: "hall", dress: "none" },      // 智慧殿堂：紫＋金
    game:  { color: 0x9a62f0, color2: 0xffb8f0, icon: "game", dress: "none" },
    off:   { color: 0x888888, icon: "lock", dress: "none", off: true }
  };
  P.warpGate = function (o) {
    /* 傳送門本體走近才建、走遠釋放（B-64 第 3 項）：指示牌、徽記、石環每座約 1.5 MB。碰撞與傳送範圍一直都在。 */
    var c = this, T = c.THREE, low = c.low || c.phone, arg = Object.assign({ name: o.name, sub: o.sub, low: low }, TH[o.theme || "game"]), lazy = low && !/[?&]zone=0(&|$)/.test(w.location.search), q = null, g = new T.Group(), far = low ? 90 : 170, tn = 0, t0 = -9, nt = 0;
    function make() { q = build(T, arg); while (q.group.children.length) g.add(q.group.children[0]); g.traverse(function (m) { m.updateMatrix(); }); q.night(nt); }
    function drop() { g.children.slice().forEach(function (m) { g.remove(m); if (m.geometry) m.geometry.dispose(); [].concat(m.material || []).forEach(function (k) { ["map", "emissiveMap"].forEach(function (n) { if (k[n]) k[n].dispose(); }); k.dispose(); }); }); q = null; }
    if (!lazy) make();
    g.name = "WarpGate"; g.position.set(o.x, o.y, o.z); g.rotation.y = o.face || 0; c.live.add(g);
    var cs = Math.cos(o.face || 0), sn = Math.sin(o.face || 0), at = function (lx, lz) { return [o.x + lx * cs + lz * sn, o.z - lx * sn + lz * cs]; };
    c.phys.later(function (ph) { [[-1.42, 0, .5], [1.42, 0, .5], [-1.9, 0, .3], [1.9, 0, .3], [2.72, .78, .14]].forEach(function (k) { var a = at(k[0], k[1]); ph.addCircleObstacle(a[0], a[1], k[2], o.y - .5, o.y + 2.4); }); });
    (c.todHooks || (c.todHooks = [])).push(function (T) { nt = (T && T.night) || 0; if (q) q.night(nt); });
    c.anims.push(function (t) {
      tn = t; var W = w.__world, cam = W && W.camera; if (cam) { var d2 = cam.position.distanceToSquared(g.position); g.visible = d2 < far * far; if (!g.visible) { if (q && lazy && d2 > (far + 15) * (far + 15)) drop(); return; } if (!q) make(); }
      if (!q) return;
      var pl = W && W.player && W.player.object, d = pl ? pl.position.distanceTo(g.position) : 99, k = Math.max(0, Math.min(1, (7 - d) / 5)) + Math.max(0, 1 - (t - t0) * 1.5) * 1.5; q.near.value += (k - q.near.value) * .12; q.tick(t);
    });
    var W2 = { x: o.x, z: o.z, y: o.y, r: 0.85, to: o.to, yaw: o.yaw, msg: o.msg, pick: o.pick, front: at(0, 3.4), face: o.face || 0, name: o.name, flash: function () { t0 = tn; } };
    (c.warps || (c.warps = [])).push(W2); return W2;
  };

  /** 每幀檢查傳送門：站進光幕就把 pos 移到出口，回傳該傳送門（world.js 再處理朝向、提示）；傳送後 1.2 秒內不再觸發。pick 型只開選單，走開後才會再開 */
  P.updateWarps = function (dt, pos) {
    if ((this.warpT = Math.max(0, (this.warpT || 0) - Math.max(0, dt))) > 0) return null;   // 載入後第一幀 dt 可能是負的，不能讓冷卻變長
    for (var i = 0; i < this.warps.length; i++) {
      var q = this.warps[i], d = Math.hypot(pos.x - q.x, pos.z - q.z), on = d < q.r && Math.abs(pos.y - q.y) < 1.2;
      if (q.pick) { if (on && !q.inside) { q.inside = true; q.flash(); q.pick(q); } else if (q.inside && d > q.r + .5) { q.inside = false; if (q.leave) q.leave(); } continue; }
      if (on) { pos.x = q.to[0]; pos.y = q.to[1]; pos.z = q.to[2]; this.warpT = 1.2; q.flash(); return q; }
    }
    return null;
  };

  // ── 村莊傳送門：目的地選單（一頁式、暖色半透明；離開光幕自動收起） ──
  var box = null, css = ".pt-box{position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:58;width:min(430px,calc(100vw - 24px));box-sizing:border-box;padding:8px 10px 10px;border-radius:14px;background:rgba(255,248,232,.86);border:1px solid rgba(201,162,78,.75);box-shadow:0 6px 22px rgba(70,50,20,.28);color:#4a3a22;font:15px/1.25 system-ui,'Noto Sans TC',sans-serif}.pt-box[hidden]{display:none}.pt-hd{display:flex;align-items:center;justify-content:space-between;padding:0 2px 6px 4px}.pt-hd b{font-size:16px}.pt-hd button{width:36px;height:32px;border:0;background:none;color:#7a6238;font-size:18px;cursor:pointer}.pt-g{display:grid;grid-template-columns:repeat(3,1fr);gap:7px}.pt-g button{display:flex;align-items:center;gap:7px;min-height:44px;padding:5px 8px;border-radius:10px;border:1px solid rgba(160,130,80,.4);background:rgba(255,255,255,.72);color:inherit;font:inherit;text-align:left;cursor:pointer}.pt-g button:hover,.pt-g button:focus-visible{background:#fff;border-color:#c9a24e;outline:none}.pt-g i{flex:none;width:16px;height:16px;border-radius:50%;border:2px solid #d9b25c}.pt-g small{display:block;font-size:12px;color:#836d4a}";
  function hide() { if (box) box.hidden = true; }
  function open(title, list, go) {
    var d = document; if (!box) { var st = d.createElement("style"); st.textContent = css; d.head.appendChild(st); box = d.createElement("section"); box.className = "pt-box"; box.setAttribute("data-mfc-pass", ""); box.setAttribute("aria-label", "傳送門目的地"); d.body.appendChild(box); d.addEventListener("keydown", function (e) { if (e.key === "Escape") hide(); }); }
    box.innerHTML = '<div class="pt-hd"><b></b><button type="button" aria-label="關閉">✕</button></div><div class="pt-g"></div>'; box.querySelector("b").textContent = title; box.querySelector("button").onclick = hide;
    list.forEach(function (q) { var b = d.createElement("button"), t = TH[q.theme] || TH.game, h = function (c) { return "#" + ("00000" + c.toString(16)).slice(-6); }; b.type = "button"; b.innerHTML = '<i></i><span></span>'; b.firstChild.style.background = t.edge ? "linear-gradient(135deg," + h(t.color) + " 50%," + h(t.gem) + " 50%)" : h(t.color); b.lastChild.textContent = q.name; var s = d.createElement("small"); s.textContent = q.sub; b.lastChild.appendChild(s); b.onclick = function () { hide(); go(q); }; box.lastChild.appendChild(b); });
    box.hidden = false;
  }
  /** list：[{ name, sub, theme, x, z, y, face }]；extra：沒有傳送門、但可以去的地方 [{ name, sub, theme, at: [x, z, yaw, y] }] */
  P.villageGates = function (list, extra) {
    var c = this, all = []; list.forEach(function (o) {
      var g = c.warpGate(Object.assign({}, o, { pick: function () { open("要前往哪裡？", all.filter(function (q) { return q.name !== o.name; }), function (q) { var W = w.__world; if (W && W.warp(q.at[0], q.at[1], q.at[2], q.at[3])) { c.warpT = 1.2; g.inside = false; if (q.gate) q.gate.flash(); } }); } })); g.leave = hide;
      all.push({ name: o.name, sub: o.sub, theme: o.theme, at: [g.front[0], g.front[1], o.face, o.y], gate: g });
    });
    (extra || []).forEach(function (q) { all.push(q); }); return (c.villagePorts = all);
  };
})(window);
