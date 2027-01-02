/*!
 * MFWorld Props — 身心智慧學院風格的大型景物（聖殿、能量地球、世界樹、蓮花池、冥想光影）
 * 全部以程式生成並併入 MFWorld Kit 的靜態合併；動畫部分放在 c.live。其他地圖可以直接重複使用。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld, P = NS.Ctx.prototype, rng = NS.util.rng;

  /** 重複貼圖的材質副本（窗戶牆面依尺寸重複，不會被拉長） */
  P.matRepeat = function (key, rx, ry) {
    var k = key + "@" + rx + "x" + ry; if (this.mats[k]) return this.mats[k];
    var base = this.mat(key), m = base.clone(), THREE = this.THREE;
    ["map", "emissiveMap"].forEach(function (p) { if (base[p]) { m[p] = base[p].clone(); m[p].wrapS = m[p].wrapT = THREE.RepeatWrapping; m[p].repeat.set(rx, ry); m[p].needsUpdate = true; } });
    var gq = this.glowables.filter(function (q) { return q.m === base; })[0]; if (gq) this.glowables.push({ m: m, base: gq.base, kind: gq.kind });
    m.name = k; this.mats[k] = m; return m;
  };

  function grp(c, x, y, z, rot) {
    var THREE = c.THREE, g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rot || 0;
    g.addM = function (geo, mk, px, py, pz, sx, sy, sz, ry, rx, rz) {
      var m = new THREE.Mesh(geo, typeof mk === "string" ? c.mat(mk) : mk);
      m.position.set(px, py, pz); m.scale.set(sx == null ? 1 : sx, sy == null ? 1 : sy, sz == null ? 1 : sz); m.rotation.set(rx || 0, ry || 0, rz || 0, "YXZ"); g.add(m);
      if ((mk === "stone" || mk === "stoneDark") && !rx && !rz) low.push(m);
      return m;
    };
    // 建築的台基、門階（離地 0.06～0.75 公尺的石塊頂面）：補上可以踩的高度，腳才不會陷進石頭裡
    var low = []; c.phys.later(function (ph) {
      var v = new THREE.Vector3(), sc = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
      low.forEach(function (m) {
        var P = m.geometry.parameters || {}, isB = m.geometry.type === "BoxGeometry", isC = m.geometry.type === "CylinderGeometry" && !P.openEnded; if (!isB && !isC) return;
        m.matrixWorld.decompose(v, q, sc); var top = v.y + P.height * sc.y / 2, up = top - y; if (up < 0.06 || up > 0.75) return;
        if (isB) { var wd = P.width * sc.x, dp = P.depth * sc.z; if (Math.min(wd, dp) < 0.5 || Math.max(wd, dp) < 2) return; e.setFromQuaternion(q, "YXZ"); ph.addRect(v.x, v.z, wd, dp, e.y, top, top, "plinth"); }
        else if (Math.abs(sc.x - sc.z) < 0.01 * sc.x && P.radiusTop * sc.x > 1.5) ph.addCircle(v.x, v.z, P.radiusTop * sc.x, top, "plinth");
      });
    });
    return g;
  }

  /** 尖拱輪廓（等邊哥德式尖拱）：寬 w、起拱高度 spring；頂點高度＝spring＋w×0.866 */
  function archPath(THREE, sh, w, spring, ox, oy) {
    ox = ox || 0; oy = oy || 0;
    sh.moveTo(ox - w / 2, oy); sh.lineTo(ox - w / 2, oy + spring);
    sh.absarc(ox + w / 2, oy + spring, w, Math.PI, Math.PI * 2 / 3, true);
    sh.absarc(ox - w / 2, oy + spring, w, Math.PI / 3, 0, true);
    sh.lineTo(ox + w / 2, oy); sh.lineTo(ox - w / 2, oy);
    return sh;
  }
  /** 尖拱面板（彩繪玻璃、光門用）：UV 依外框 0～1 */
  function archPanel(THREE, w, spring) {
    var g = new THREE.ShapeGeometry(archPath(THREE, new THREE.Shape(), w, spring), 12), p = g.attributes.position, uv = g.attributes.uv, H = spring + w * 0.866;
    for (var i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + w / 2) / w, p.getY(i) / H);
    return g;
  }
  /** 尖拱門框（外框挖掉內框，擠出厚度） */
  function archFrame(THREE, w, spring, wi, springI, depth) {
    var sh = archPath(THREE, new THREE.Shape(), w, spring);
    sh.holes.push(archPath(THREE, new THREE.Path(), wi, springI, 0, 0.001));
    var g = new THREE.ExtrudeGeometry(sh, { depth: depth, bevelEnabled: false, curveSegments: 14 });
    return g;
  }
  /** 由粗到細的弧形肋（白色飛扶壁、穹頂花瓣肋） */
  function taperTube(THREE, pts, r0, r1, tub) {
    tub = tub || 28; var rad = 8, curve = new THREE.CatmullRomCurve3(pts.map(function (p) { return new THREE.Vector3(p[0], p[1], p[2]); }), false, "centripetal");
    var g = new THREE.TubeGeometry(curve, tub, 1, rad, false), pa = g.attributes.position, P = new THREE.Vector3();
    for (var i = 0; i <= tub; i++) {
      curve.getPointAt(i / tub, P); var r = r0 + (r1 - r0) * Math.pow(i / tub, 0.85);
      for (var j = 0; j <= rad; j++) { var k = i * (rad + 1) + j; pa.setXYZ(k, P.x + (pa.getX(k) - P.x) * r, P.y + (pa.getY(k) - P.y) * r, P.z + (pa.getZ(k) - P.z) * r); }
    }
    g.computeVertexNormals(); return g;
  }

  /** 中央聖殿・設定圖版（寫實材質）：白大理石主體＋金線、藍色格紋玻璃穹頂與玻璃牆、兩翼拱廊＋陽台＋雙側大階梯＋橢圓玻璃頂、
   *  正面兩座白色尖塔（藍玻璃塔尖）。外形依「中央聖殿四面設定圖」；只放靜態外形，動畫與碰撞沿用 palace()。 */
  function palMats(c) {
    if (c._palM) return c._palM;
    var THREE = c.THREE, M = {}, cv = document.createElement("canvas"); cv.width = cv.height = 256;
    var g = cv.getContext("2d"), gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, "#d4f0ff"); gr.addColorStop(0.45, "#7cbcf2"); gr.addColorStop(1, "#2a62b8"); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    var hl = g.createLinearGradient(0, 0, 256, 256); hl.addColorStop(0.2, "rgba(255,255,255,0)"); hl.addColorStop(0.45, "rgba(255,255,255,0.35)"); hl.addColorStop(0.6, "rgba(255,255,255,0)"); g.fillStyle = hl; g.fillRect(0, 0, 256, 256);
    function trac(g, col) {   // 金色曲線窗花（每一格：中柱＋兩道尖拱＋頂端四葉圓窗＋往兩角的捲草曲線）
      g.strokeStyle = col; g.lineWidth = 7; g.strokeRect(0, 0, 256, 256);
      g.lineWidth = 5; g.lineCap = "round"; g.beginPath();
      g.moveTo(128, 256); g.lineTo(128, 150);
      [[14, 124], [132, 242]].forEach(function (L) { var x0 = L[0], x1 = L[1], xm = (x0 + x1) / 2; g.moveTo(x0, 256); g.lineTo(x0, 160); g.quadraticCurveTo(x0, 106, xm, 92); g.quadraticCurveTo(x1, 106, x1, 160); g.lineTo(x1, 256); });
      g.moveTo(128 + 34, 52); g.arc(128, 52, 34, 0, Math.PI * 2);
      [[0, -15], [15, 0], [0, 15], [-15, 0]].forEach(function (q) { g.moveTo(128 + q[0] + 13, 52 + q[1]); g.arc(128 + q[0], 52 + q[1], 13, 0, Math.PI * 2); });
      g.moveTo(96, 62); g.bezierCurveTo(60, 70, 30, 40, 6, 8); g.moveTo(160, 62); g.bezierCurveTo(196, 70, 226, 40, 250, 8);
      g.moveTo(70, 92); g.bezierCurveTo(64, 70, 44, 66, 30, 76); g.moveTo(186, 92); g.bezierCurveTo(192, 70, 212, 66, 226, 76);
      g.stroke();
    }
    trac(g, "#f6d88a");
    var lc = document.createElement("canvas"); lc.width = lc.height = 256; var lg = lc.getContext("2d"); lg.fillStyle = "#000"; lg.fillRect(0, 0, 256, 256); trac(lg, "#fff");
    var base = new THREE.CanvasTexture(cv); base.encoding = THREE.sRGBEncoding;
    var lineT = new THREE.CanvasTexture(lc);
    // 玻璃的光：窗花線條發金白光（uLine），玻璃本身由內往外透光（uInner，乘上玻璃的藍色漸層）；依時段在 applyTime 調整
    M.glassU = { uLine: { value: new THREE.Color() }, uInner: { value: new THREE.Color() }, uWhite: { value: 0 } };
    M.glass = function (rx, ry) {
      var k = "g" + rx + "x" + ry; if (M[k]) return M[k];
      var t = base.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8;
      var lt = lineT.clone(); lt.needsUpdate = true; lt.wrapS = lt.wrapT = THREE.RepeatWrapping; lt.repeat.set(rx, ry); lt.anisotropy = 8;
      var m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: lt, emissive: 0xffffff, color: 0x9bb8dc, roughness: 0.05, metalness: 0.3, envMapIntensity: 1.0 });
      m.onBeforeCompile = function (sh) {
        sh.uniforms.uLine = M.glassU.uLine; sh.uniforms.uInner = M.glassU.uInner; sh.uniforms.uWhite = M.glassU.uWhite;
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uLine; uniform vec3 uInner; uniform float uWhite;")
          .replace("#include <emissivemap_fragment>", "float lineM = texture2D( emissiveMap, vUv ).g; vec3 paneC = mix(diffuseColor.rgb * 2.2, vec3(1.0), uWhite);\ntotalEmissiveRadiance = uLine * lineM + uInner * paneC * (1.0 - lineM * 0.6);");
      };
      m.customProgramCacheKey = function () { return "palGlass"; };
      return (M[k] = m);
    };
    // 依時段：白天反射陽光、窗花金白光、玻璃淡淡透藍；黃昏更亮；夜晚由內部燈光照亮（玻璃藍白、白多一點；一二樓暖窗白黃光）
    M.applyTod = function (T) {
      var d = T.dusk || 0, n = T.night || 0, day = Math.max(0, 1 - d - n);
      M.glassU.uLine.value.setRGB(1.0 * day + 1.05 * d + 0.95 * n, 0.9 * day + 0.92 * d + 0.98 * n, 0.62 * day + 0.7 * d + 1.0 * n).multiplyScalar(1.1 + 0.3 * n);
      M.glassU.uInner.value.setRGB(0.1 * day + 0.2 * d + 0.42 * n, 0.42 * day + 0.6 * d + 0.66 * n, 0.75 * day + 1.0 * d + 0.95 * n); M.glassU.uWhite.value = 0.05 * d + 0.26 * n;
      Object.keys(M).forEach(function (k) { if (/^g[0-9.]+x/.test(k)) M[k].envMapIntensity = 1.0 * day + 0.7 * d + 0.3 * n; });
      M.warm.color.setRGB(1.35 * day + 1.55 * d + 1.75 * n, 0.95 * day + 1.05 * d + 1.42 * n, 0.5 * day + 0.55 * d + 0.7 * n);
      if (M.door) M.door.color.setRGB(1.0 + 0.15 * d + 0.25 * n, 1.0 + 0.1 * d + 0.25 * n, 1.0 + 0.3 * n);
    };
    (c.todHooks || (c.todHooks = [])).push(M.applyTod);
    M.warm = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.92, 0.42), toneMapped: false });
    var hc = document.createElement("canvas"); hc.width = hc.height = 256; var hg = hc.getContext("2d"), hgr = hg.createRadialGradient(128, 128, 0, 128, 128, 128);
    hgr.addColorStop(0, "rgba(235,250,255,0.95)"); hgr.addColorStop(0.55, "rgba(140,210,255,0.75)"); hgr.addColorStop(0.86, "rgba(90,180,255,0.85)"); hgr.addColorStop(0.93, "rgba(230,250,255,1)"); hgr.addColorStop(1, "rgba(120,200,255,0)");
    hg.fillStyle = hgr; hg.fillRect(0, 0, 256, 256); hg.strokeStyle = "rgba(255,255,255,0.5)"; hg.lineWidth = 1.5;
    for (var hr = 0; hr < 3; hr++) { hg.beginPath(); hg.arc(128, 128, 96 + hr * 8, 0, Math.PI * 2); hg.stroke(); }
    M.halo = new THREE.CanvasTexture(hc); M.halo.encoding = THREE.sRGBEncoding;
    var dc = document.createElement("canvas"); dc.width = 64; dc.height = 128; var dg = dc.getContext("2d"), dgr = dg.createRadialGradient(32, 96, 4, 32, 80, 90);
    dgr.addColorStop(0, "#fffbe8"); dgr.addColorStop(0.35, "#ffe08a"); dgr.addColorStop(1, "#d98a2a"); dg.fillStyle = dgr; dg.fillRect(0, 0, 64, 128);
    M.door = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(dc), toneMapped: false }); M.door.map.encoding = THREE.sRGBEncoding;
    // 外觀材質（設定圖版）：象牙白大理石砌塊（淡淡的石紋＋細砌縫、每塊石頭色調略有不同）、拋光金、深淺漸層的藍寶石玻璃
    function ashlar(seed, base, vein) {
      var N = c.phone || c.low ? 512 : 1024, cvA = document.createElement("canvas"); cvA.width = cvA.height = N; var SK = N / 1024; var ga = cvA.getContext("2d"), rr = NS.util.rng(seed);
      ga.fillStyle = base; ga.fillRect(0, 0, N, N);
      var rows = 8, h = N / rows;
      for (var y = 0; y < rows; y++) { var cols = 3 + (y % 2), w = N / cols, off = y % 2 ? w / 2 : 0;
        for (var x = -1; x <= cols; x++) { var x0 = x * w + off, l = (rr() - 0.5) * 7; ga.fillStyle = l > 0 ? "rgba(255,250,240," + (l / 40) + ")" : "rgba(120,95,60," + (-l / 60) + ")"; ga.fillRect(x0, y * h, w, h);
          ga.fillStyle = "rgba(90,70,45,0.28)"; ga.fillRect(x0, y * h, 2, h); ga.fillStyle = "rgba(255,255,255,0.35)"; ga.fillRect(x0 + 2, y * h, 1.5, h); }
        ga.fillStyle = "rgba(90,70,45,0.3)"; ga.fillRect(0, y * h, N, 2); ga.fillStyle = "rgba(255,255,255,0.4)"; ga.fillRect(0, y * h + 2, N, 1.5); }
      for (var v = 0; v < 26; v++) { ga.strokeStyle = vein + (0.05 + rr() * 0.1) + ")"; ga.lineWidth = 0.6 + rr() * 1.6; ga.beginPath(); var px = rr() * N, py = rr() * N; ga.moveTo(px, py);
        for (var t = 0; t < 12; t++) { px += (rr() - 0.4) * 70 * SK; py += (rr() - 0.5) * 50 * SK; ga.lineTo(px, py); } ga.stroke(); }
      var tx = new THREE.CanvasTexture(cvA); tx.encoding = THREE.sRGBEncoding; tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.anisotropy = 8; return tx;
    }
    var nTex = c.realTex("stone_tiles_nor_1k.jpg", 0, 1, 1);
    M.stone = new THREE.MeshStandardMaterial({ map: ashlar(71, "#efdcbc", "rgba(150,125,95,"), normalMap: nTex, normalScale: new THREE.Vector2(0.12, 0.12), roughness: 0.45, envMapIntensity: 0.32 });
    M.stone2 = new THREE.MeshStandardMaterial({ map: ashlar(83, "#dcc196", "rgba(140,110,75,"), normalMap: nTex, normalScale: new THREE.Vector2(0.14, 0.14), roughness: 0.5, envMapIntensity: 0.3 });
    // 金色雕花（可無縫重複的捲草＋花飾，白色＝有金）：貼在柱面、拱框、簷口；以 1 單位＝一張貼圖
    var fc = document.createElement("canvas"); fc.width = fc.height = 512; var fg = fc.getContext("2d");
    fg.fillStyle = "#000"; fg.fillRect(0, 0, 512, 512); fg.strokeStyle = "#fff"; fg.fillStyle = "#fff"; fg.lineCap = "round"; fg.lineWidth = 21;
    for (var ox = -512; ox <= 512; ox += 512) for (var oy = -512; oy <= 512; oy += 512) {
      fg.save(); fg.translate(ox, oy);
      fg.beginPath(); fg.arc(256, 256, 44, 0, Math.PI * 2); fg.stroke();
      for (var pk = 0; pk < 8; pk++) { var pa = pk / 8 * Math.PI * 2; fg.beginPath(); fg.ellipse(256 + Math.cos(pa) * 74, 256 + Math.sin(pa) * 74, 26, 11, pa, 0, Math.PI * 2); fg.fill(); }
      fg.beginPath(); fg.arc(256, 256, 14, 0, Math.PI * 2); fg.fill();
      [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(function (q) {
        fg.beginPath(); fg.moveTo(256 + q[0] * 70, 256 + q[1] * 110); fg.bezierCurveTo(256 + q[0] * 90, 256 + q[1] * 200, 256 + q[0] * 210, 256 + q[1] * 130, 256 + q[0] * 190, 256 + q[1] * 210); fg.stroke();
        fg.beginPath(); fg.arc(256 + q[0] * 172, 256 + q[1] * 200, 22, 0, Math.PI * 1.6); fg.stroke();
        fg.beginPath(); fg.ellipse(256 + q[0] * 140, 256 + q[1] * 150, 20, 8, q[0] * q[1] * 0.8, 0, Math.PI * 2); fg.fill();
      });
      fg.beginPath(); fg.arc(0, 0, 30, 0, Math.PI * 2); fg.stroke(); fg.beginPath(); fg.arc(0, 0, 10, 0, Math.PI * 2); fg.fill();
      fg.restore();
    }
    var ft = new THREE.CanvasTexture(fc); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.anisotropy = 8;
    M.filigree = new THREE.MeshStandardMaterial({ color: 0xa8700f, metalness: 0.6, roughness: 0.28, envMapIntensity: 0.7, emissive: 0x7a4204, emissiveIntensity: 0.5, alphaMap: ft, alphaTest: 0.45, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    M.gold = new THREE.MeshStandardMaterial({ color: 0xa8700f, metalness: 0.6, roughness: 0.28, envMapIntensity: 0.7, emissive: 0x7a4204, emissiveIntensity: 0.45 });
    return (c._palM = M);
  }
  function palaceV2(c, g, WK) {
    var THREE = c.THREE, R = c.realMats(), PM = palMats(c), Gm = PM.gold, PI = Math.PI;
    var ST = PM.stone, ST2 = PM.stone2, WA = PM.warm;
    function bx(mat, x, y, z, w, h, d, ry, rx) {
      var gg = new THREE.BoxGeometry(w, h, d), uv = gg.attributes.uv, dm = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
      for (var f = 0; f < 6; f++) for (var k = 0; k < 4; k++) { var i = f * 4 + k; uv.setXY(i, uv.getX(i) * dm[f][0] / 6, uv.getY(i) * dm[f][1] / 6); }
      return g.addM(gg, mat, x, y, z, 1, 1, 1, ry || 0, rx || 0);
    }
    function rPath(sh, w, sp, oy) { oy = oy || 0; sh.moveTo(-w / 2, oy); sh.lineTo(-w / 2, oy + sp); sh.absarc(0, oy + sp, w / 2, PI, 0, true); sh.lineTo(w / 2, oy); sh.lineTo(-w / 2, oy); return sh; }
    function rPanel(w, sp) { var gg = new THREE.ShapeGeometry(rPath(new THREE.Shape(), w, sp), 16), p = gg.attributes.position, uv = gg.attributes.uv, H = sp + w / 2; for (var i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + w / 2) / w, p.getY(i) / H); return gg; }
    function rFrame(w, sp, wi, si, d) { var sh = rPath(new THREE.Shape(), w, sp); sh.holes.push(rPath(new THREE.Path(), wi, si, 0.001)); return new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 16 }); }
    function rWin(x, y, z, w, sp, mat, ry) { g.addM(rPanel(w, sp), mat, x, y, z, 1, 1, 1, ry || 0); g.addM(rFrame(w + 0.28, sp + 0.04, w, sp, 0.16), Gm, x, y, z - 0.04, 1, 1, 1, ry || 0); }
    function pWin(x, y, z, w, sp, mat, ry) { g.addM(archPanel(THREE, w, sp), mat, x, y, z, 1, 1, 1, ry || 0); g.addM(archFrame(THREE, w + 0.28, sp + 0.04, w, sp, 0.16), Gm, x, y, z - 0.04, 1, 1, 1, ry || 0); }
    function pinn(x, y, z, s) {                                                        // 尖頂群：藍玻璃主尖＋四座白色小尖＋金環金尖
      g.addM(new THREE.CylinderGeometry(0.55 * s, 0.6 * s, 0.3 * s, 8), Gm, x, y + 0.15 * s, z);
      g.addM(new THREE.ConeGeometry(0.42 * s, 3.2 * s, 8), PM.glass(3, 3), x, y + 1.9 * s, z);
      g.addM(new THREE.ConeGeometry(0.08 * s, 0.9 * s, 6), Gm, x, y + 3.9 * s, z);
      for (var q = 0; q < 4; q++) { var a = q / 4 * PI * 2 + PI / 4; g.addM(new THREE.ConeGeometry(0.13 * s, 1.5 * s, 6), ST, x + Math.cos(a) * 0.48 * s, y + 1.0 * s, z + Math.sin(a) * 0.48 * s); }
    }
    function rail(x0, x1, y, z) {
      var L = Math.abs(x1 - x0), cx = (x0 + x1) / 2; bx(ST, cx, y + 0.9, z, L, 0.16, 0.3); g.addM(new THREE.BoxGeometry(L, 0.05, 0.32), Gm, cx, y + 1.0, z);
      var bal = new THREE.CylinderGeometry(0.06, 0.09, 0.82, 6); for (var t = 0.22; t < L; t += 0.42) g.addM(bal, ST, Math.min(x0, x1) + t, y + 0.42, z);
    }
    // 台基＋一樓（全寬）
    bx(ST2, 0, -1, -7.6, 34, 2.04, 15.7);
    bx(ST, 0, 2.4, -8, 33, 4.8, 12);
    g.addM(new THREE.BoxGeometry(33.2, 0.14, 0.14), Gm, 0, 4.72, -1.95);
    // 主殿身＋穹頂（鼓座、藍玻璃拱窗帶、列柱環、格紋玻璃穹頂、金色經線、花瓣肋）
    bx(ST, 0, 5, -9, 19, 10, 12.5);
    g.addM(new THREE.BoxGeometry(19.4, 0.25, 12.9), Gm, 0, 10.1, -9);
    var DY = 3;
    g.addM(new THREE.CylinderGeometry(6.6, 6.9, 2.2 + DY, 48), ST, 0, 11.2 + DY / 2, -9);
    g.addM(new THREE.CylinderGeometry(6.68, 6.68, DY - 0.4, 48, 1, true), PM.glass(16, 1), 0, 10.1 + 2.2 + (DY - 0.4) / 2 - 0.9, -9);
    [10.15, 12.25 + DY].forEach(function (h) { g.addM(new THREE.TorusGeometry(6.75, 0.12, 6, 64), Gm, 0, h, -9, 1, 1, 1, 0, PI / 2); });
    var colG = new THREE.CylinderGeometry(0.16, 0.2, 2, 8);
    for (var ci = 0; ci < 20; ci++) { var ca = ci / 20 * PI * 2; g.addM(colG, ST, Math.cos(ca) * 7.3, 11.2 + DY, -9 + Math.sin(ca) * 7.3); }
    g.addM(new THREE.TorusGeometry(7.3, 0.18, 6, 72), Gm, 0, 12.3 + DY, -9, 1, 1, 1, 0, PI / 2);
    g.addM(new THREE.SphereGeometry(6.3, 48, 20, 0, PI * 2, 0, PI / 2), PM.glass(16, 5), 0, 12.2 + DY, -9, 1, 1.15, 1);
    for (var mi = 0; mi < 16; mi++) g.addM(new THREE.TorusGeometry(6.33, 0.05, 4, 24, PI), Gm, 0, 12.2 + DY, -9, 1, 1.15, 1, mi / 16 * PI);
    for (var pi = 0; pi < 10; pi++) {
      var a = PI / 2 + (pi + 0.5) / 10 * PI * 2, cc = Math.cos(a), sn = Math.sin(a), front = pi === 0 || pi === 9, top = (front ? 28.5 : 20.6 + (pi % 2) * 0.8) + DY;
      g.addM(taperTube(THREE, [[cc * 6.5, 12 + DY, -9 + sn * 6.5], [cc * 7.1, 15 + DY, -9 + sn * 7.1], [cc * 5.9, 18.6 + DY, -9 + sn * 5.9], [cc * (front ? 3.6 : 2.6), (front ? 24 : 20.2) + DY, -9 + sn * (front ? 3.6 : 2.6)], [cc * (front ? 2.4 : 0.5), top, -9 + sn * (front ? 2.4 : 0.5)]], 0.4, 0.1), ST, 0, 0, 0);
      g.addM(taperTube(THREE, [[cc * 6.62, 12.2 + DY, -9 + sn * 6.62], [cc * 7.22, 15 + DY, -9 + sn * 7.22], [cc * 6.0, 18.6 + DY, -9 + sn * 6.0]], 0.13, 0.08, 14), Gm, 0, 0, 0);
    }
    g.addM(new THREE.TorusGeometry(1.4, 0.16, 6, 32), Gm, 0, 19.3 + DY, -9, 1, 1, 1, 0, PI / 2);
    g.addM(new THREE.CylinderGeometry(0.5, 1.1, 2.4, 12), ST, 0, 20.4 + DY, -9);
    // 中央：一樓發光大門（兩側水晶燈）→ 二樓陽台與發光拱門 → 三樓平台種一棵大樹，背後是大圓拱玻璃窗與藍色光環 → 尖拱山牆＋藍水晶徽章
    bx(ST2, 0, 2.4, -0.85, 7.4, 4.8, 2.3);
    g.addM(rFrame(4.3, 2.4, 3.2, 2.4, 0.5), ST, 0, 0, -0.05);
    g.addM(rFrame(3.5, 2.42, 3.2, 2.4, 0.12), Gm, 0, 0, 0.46);
    g.addM(rPanel(3.2, 2.4), PM.door, 0, 0, 0.32);
    [-1, 1].forEach(function (sd) {
      bx(ST2, sd * 3.25, 2.4, 0.45, 0.8, 4.8, 0.5);
      g.addM(new THREE.CylinderGeometry(0.34, 0.34, 1.1, 6), R.crystal, sd * 3.25, 2.6, 0.95);
      g.addM(new THREE.CylinderGeometry(0.42, 0.3, 0.16, 6), Gm, sd * 3.25, 3.22, 0.95); g.addM(new THREE.CylinderGeometry(0.3, 0.42, 0.16, 6), Gm, sd * 3.25, 1.98, 0.95);
      g.addM(new THREE.ConeGeometry(0.1, 0.5, 6), Gm, sd * 3.25, 3.55, 0.95);
    });
    bx(ST, 0, 4.98, -0.9, 7.8, 0.36, 2.2);
    g.addM(new THREE.BoxGeometry(7.9, 0.1, 0.1), Gm, 0, 4.78, 0.2);
    rail(-3.7, -1.3, 5.16, 0.05); rail(1.3, 3.7, 5.16, 0.05);
    bx(ST2, 0, 6.6, -3.0, 7.6, 3.6, 1.0);
    g.addM(rFrame(2.9, 1.7, 2.0, 1.7, 0.3), ST, 0, 5.16, -2.5);
    g.addM(rFrame(2.25, 1.72, 2.0, 1.7, 0.1), Gm, 0, 5.16, -2.2);
    g.addM(rPanel(2.0, 1.7), PM.door, 0, 5.16, -2.48);
    [-1, 1].forEach(function (sd) {
      g.addM(new THREE.CylinderGeometry(0.22, 0.22, 0.7, 6), R.crystal, sd * 1.8, 6.6, -2.2);
      g.addM(new THREE.CylinderGeometry(0.28, 0.2, 0.1, 6), Gm, sd * 1.8, 7.0, -2.2); g.addM(new THREE.CylinderGeometry(0.2, 0.28, 0.1, 6), Gm, sd * 1.8, 6.2, -2.2);
    });
    // 三樓平台（大樹種在這裡）
    bx(ST, 0, 8.25, -0.6, 9.4, 0.36, 2.0);
    g.addM(new THREE.BoxGeometry(9.5, 0.1, 0.1), Gm, 0, 8.08, 0.42);
    rail(-4.6, -1.6, 8.43, 0.25); rail(1.6, 4.6, 8.43, 0.25);
    g.addM(new THREE.CylinderGeometry(1.5, 1.6, 0.4, 24), ST2, 0, 8.63, -0.75);
    g.addM(new THREE.TorusGeometry(1.55, 0.06, 4, 32), Gm, 0, 8.83, -0.75, 1, 1, 1, 0, PI / 2);
    var fw = 10.4, fs = 12.6;
    g.addM(archPanel(THREE, 9.6, 4.2), ST, 0, 8.4, -1.65);
    g.addM(archFrame(THREE, fw, 4.2, 9.6, 4.2, 1.7), ST2, 0, 8.4, -1.6);
    g.addM(archFrame(THREE, 9.9, 4.22, 9.6, 4.2, 0.12), Gm, 0, 8.4, 0.12);
    g.addM(rFrame(9.4, 4.2, 8.0, 4.2, 1.7), ST2, 0, 8.4, -1.55);
    g.addM(rFrame(8.3, 4.22, 8.0, 4.2, 0.12), Gm, 0, 8.4, 0.17);
    g.addM(rPanel(8.0, 4.2), PM.glass(5, 5), 0, 8.4, -1.5);
    [-2.9, 2.9].forEach(function (mx) { g.addM(new THREE.BoxGeometry(0.12, 4.2, 0.12), Gm, mx, 10.5, -1.42); });
    var ringMat = new THREE.MeshBasicMaterial({ map: PM.halo, transparent: true, depthWrite: false, toneMapped: false });
    c.glowables.push({ m: ringMat, base: 1, kind: "basic" });
    var ring = new THREE.Mesh(new THREE.CircleGeometry(4.3, 64), ringMat); ring.scale.setScalar(0.86); ring.position.set(0, 12.5, -1.4); ring.userData.live = true; g.add(ring);
    g.addM(new THREE.TorusGeometry(3.75, 0.12, 8, 64), Gm, 0, 12.5, -1.38);
    g.addM(new THREE.OctahedronGeometry(1, 0), R.gem, 0, 17.3, 0.3, 0.75, 1.3, 0.45);
    g.addM(new THREE.TorusGeometry(1.05, 0.1, 4, 4), Gm, 0, 17.3, 0.3, 0.75, 1.3, 1, 0, 0, PI / 4);
    g.addM(new THREE.OctahedronGeometry(1, 0), Gm, 0, fs + fw * 0.866 + 0.9, 0.2, 0.9, 1.4, 0.4);
    // 中央兩側高玻璃大窗（圓拱＋金框）
    [-1, 1].forEach(function (sd) {
      bx(ST, sd * 7.4, 12.2, -2.9, 4.2, 7.6, 0.6);
      g.addM(new THREE.BoxGeometry(4.4, 0.2, 0.8), Gm, sd * 7.4, 16.05, -2.9);
      rWin(sd * 7.4, 9.0, -2.58, 3.1, 3.4, PM.glass(2, 4));
    });
    // 扶壁柱＋尖頂群
    [[4.4, 17], [9.6, 15.5]].forEach(function (pp) { [-1, 1].forEach(function (sd) { bx(ST2, sd * pp[0], pp[1] / 2, -1.9, 0.9, pp[1], 1.4); g.addM(new THREE.BoxGeometry(1.0, 0.16, 1.5), Gm, sd * pp[0], pp[1], -1.9); pinn(sd * pp[0], pp[1] + 0.08, -1.9, 0.9); }); });
    [-1, 1].forEach(function (sd) {
      var o = function (v) { return v * sd; };
      // 一樓：暖光圓拱窗列（騎樓）＋騎樓柱
      for (var ax = 4.6; ax < 16.2; ax += 1.45) rWin(o(ax + 0.2), 0.3, -1.96, 0.95, 2.3, WA);
      for (var cx = 5.0; cx <= 16.4; cx += 2.85) { g.addM(new THREE.CylinderGeometry(0.2, 0.24, 4.6, 10), ST, o(cx), 2.3, -0.2); g.addM(new THREE.BoxGeometry(0.55, 0.18, 0.55), Gm, o(cx), 4.55, -0.2); }
      // 二樓陽台＋欄杆＋兩層暖光拱窗廊＋斜玻璃雨遮
      bx(ST, o(10.15), 4.98, -0.9, 12.7, 0.36, 2.2);
      g.addM(new THREE.BoxGeometry(12.8, 0.1, 0.1), Gm, o(10.15), 4.78, 0.2);
      rail(o(4.75), o(16.45), 5.16, 0.05);
      bx(ST, o(10.15), 6.6, -8.25, 12.7, 3.6, 11.5);
      for (var bxx = 4.5; bxx < 16.3; bxx += 1.2) rWin(o(bxx + 0.2), 5.15, -2.48, 0.78, 1.7, WA);
      for (var gp = 5.0; gp <= 16.4; gp += 2.85) g.addM(new THREE.CylinderGeometry(0.07, 0.07, 3.8, 6), Gm, o(gp), 6.9, 0.05);
      g.addM(new THREE.BoxGeometry(12.7, 0.22, 0.22), Gm, o(10.15), 8.75, 0.15);
      bx(PM.glass(10, 2), o(10.15), 9.25, -1.15, 12.7, 0.1, 2.9, 0, 0.32);
      // 外側上層：尖拱玻璃窗＋玻璃屋頂＋角塔
      bx(ST, o(13.3), 10.4, -8.25, 6.6, 4, 10);
      [11.2, 13.3, 15.4].forEach(function (wx) { pWin(o(wx), 8.7, -3.23, 1.4, 1.7, PM.glass(1, 3)); });
      g.addM(new THREE.BoxGeometry(6.8, 0.22, 10.2), Gm, o(13.3), 12.45, -8.25);
      g.addM(new THREE.ConeGeometry(1, 1, 4, 1, false, PI / 4), PM.glass(6, 2), o(13.3), 13.6, -8.25, 4.7, 2.2, 7.0);
      g.addM(new THREE.CylinderGeometry(0.85, 0.95, 16.6, 8), ST2, o(16.4), 8.3, -2.7);
      [5, 8.6, 12.4, 16.6].forEach(function (h) { g.addM(new THREE.TorusGeometry(0.92, 0.07, 4, 8), Gm, o(16.4), h, -2.7, 1, 1, 1, 0, PI / 2); });
      pinn(o(16.4), 16.6, -2.7, 1.15);
      // 8 字形雙層階梯的頂端平台：緊貼中央大門兩側的水晶燈柱、接上二樓陽台（弧形階梯本體在 palace() 用 realCurveStair 建）
      var sw = 1.9, ZC = 1.2;
      bx(ST, o(4.25), 4.81, ZC, 1.0, 0.7, sw);
      g.addM(new THREE.BoxGeometry(1.0, 0.05, sw + 0.02), Gm, o(4.25), 5.17, ZC);
      g.addM(new THREE.BoxGeometry(1.0, 0.12, 0.28), ST, o(4.25), 6.11, ZC + sw / 2 - 0.12);
      g.addM(new THREE.BoxGeometry(1.0, 0.05, 0.3), Gm, o(4.25), 6.19, ZC + sw / 2 - 0.12);
      g.addM(new THREE.BoxGeometry(0.4, 1.1, 0.4), ST2, o(3.9), 5.7, ZC + sw / 2 - 0.12); pinn(o(3.9), 6.25, ZC + sw / 2 - 0.12, 0.36);
      // 後方尖塔群（頂端發光水晶沿用）
      var bx2 = o(11.2), bz = -12.6;
      g.addM(new THREE.CylinderGeometry(1.4, 1.6, 16, 8), ST2, bx2, 8, bz);
      [6, 10, 14].forEach(function (h) { g.addM(new THREE.TorusGeometry(1.5, 0.1, 4, 8), Gm, bx2, h, bz, 1, 1, 1, 0, PI / 2); });
      pinn(bx2, 16, bz, 1.7);
    });
    // 後立面與兩翼外側窗
    g.addM(new THREE.CircleGeometry(2.4, 40), PM.glass(2, 2), 0, 5.5, -15.27, 1, 1, 1, PI);
    g.addM(new THREE.TorusGeometry(2.45, 0.14, 6, 48), Gm, 0, 5.5, -15.27);
    [-5, -3.6, 3.6, 5].forEach(function (ax) { rWin(ax, 0.6, -15.28, 1.0, 2.6, WA, PI); });
    [-1, 1].forEach(function (sd) {
      [7.5, 10.2, 13.3].forEach(function (ax) { rWin(sd * ax, 0.5, -14.03, 1.4, 2.3, WA, PI); rWin(sd * ax, 5.2, -14.03, 1.1, 1.8, WA, PI); });
      [-4.5, -8, -11.5].forEach(function (az) { rWin(sd * 16.52, 0.3, az, 1.4, 2.3, WA, sd * PI / 2); rWin(sd * 16.52, 5.2, az, 1.1, 1.8, WA, sd * PI / 2); });
    });
    // 金色雕花：柱面、拱框、簷口飾帶（平面 UV，1 單位＝一張貼圖）
    var FL = PM.filigree, TILE = 0.75;
    function fPlane(x, y, z, w, h, ry) { var pg = new THREE.PlaneGeometry(w, h), u = pg.attributes.uv; for (var i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * w / TILE, u.getY(i) * h / TILE); g.addM(pg, FL, x, y, z, 1, 1, 1, ry || 0); }
    function fRing(shapeFn, y, z) { var sg = new THREE.ShapeGeometry(shapeFn(), 24), u = sg.attributes.uv; for (var i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / TILE, u.getY(i) / TILE); g.addM(sg, FL, 0, y, z); }
    var ringShape = function (wo, so, wi, si) { return function () { var sh = rPath(new THREE.Shape(), wo, so); sh.holes.push(rPath(new THREE.Path(), wi, si, 0.001)); return sh; }; };
    fRing(ringShape(9.3, 4.2, 8.45, 4.2), 8.4, 0.012);                 // 三樓大圓拱框
    fRing(ringShape(4.22, 2.4, 3.58, 2.4), 0, 0.455);                  // 一樓大門拱框
    fRing(ringShape(2.85, 1.7, 2.3, 1.7), 5.16, -2.195);               // 二樓拱門框
    [-1, 1].forEach(function (sd) {
      fPlane(sd * 4.4, 8.6, -1.19, 0.62, 15.6); fPlane(sd * 9.6, 7.9, -1.19, 0.62, 14.2);          // 扶壁柱正面
      fPlane(sd * 3.25, 2.3, 0.705, 0.5, 3.9);                                                     // 大門兩側柱
      fPlane(sd * 10.62, 4.98, 0.205, 11.7, 0.3); fPlane(sd * 2.55, 4.98, 0.205, 2.4, 0.3);       // 二樓陽台簷口
      fPlane(sd * 10.15, 8.05, -2.49, 12.5, 0.55);                                                 // 二樓拱廊上方飾帶
      fPlane(sd * 13.3, 11.95, -3.24, 6.4, 0.6);                                                   // 外側上層簷口
      fPlane(sd * 7.4, 15.45, -2.59, 4.0, 0.7);                                                    // 中央兩側高牆頂飾帶
      fPlane(sd * 10.15, 4.4, -1.94, 12.5, 0.45);                                                  // 一樓拱廊頂飾帶
    });
    g.children.forEach(function (m) {   // 擠出／平面造型的 UV 是以 1 單位為一張貼圖，改成和方塊一樣 6 單位一張（砌縫大小一致）
      if ((m.material === ST || m.material === ST2) && /Extrude|Shape/.test(m.geometry.type)) { var u = m.geometry.attributes.uv; for (var i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / 6, u.getY(i) / 6); }
    });
    return { ring: ring, ringMat: ringMat, fw: fw, fs: fs, ringY: 12.5, doorZ: 0.3, DZ: -9, tree: [0, 8.83, -0.75] };
  }

  /** 中央聖殿（智慧殿堂）：玻璃大教堂。正面中心在 (x, y, z)，朝 +Z（rot 可轉向）。
   *  花瓣肋包覆的藍色彩繪玻璃穹頂＋水晶尖塔；尖拱正立面裡是發光的世界樹圓窗；兩側白色弧形飛扶壁；
   *  後方兩座水晶尖塔；兩翼玻璃圓頂廳；地面一道真人尺寸的發光大門與學院旗。 */
  P.palace = function (o) {
    var S = this.S, THREE = this.THREE, self = this, x = o.x * S, y = o.y * S, zf = o.z * S, rot = o.rot || 0;
    var g = grp(this, x, y, zf, rot); g.scale.setScalar(S);                          // 地面＝區域 y 0
    var box = new THREE.BoxGeometry(1, 1, 1), cyl = new THREE.CylinderGeometry(1, 1, 1, 16), oct = new THREE.OctahedronGeometry(1, 0);
    var WK = S > 1 ? 3 : 1, stained = this.matRepeat("stained", 3, 1), stainedDome = this.matRepeat("stained", 10, 1.4), winW = this.matRepeat("winWarm", 3 * WK, 1 * WK);
    var v2 = !!(o.v2 && this.realMats), ring, ringMat, fw, fs;
    if (v2) { var pv = palaceV2(this, g, WK); ring = pv.ring; ringMat = pv.ringMat; fw = pv.fw; fs = pv.fs; } else {
    // 台基與主殿身
    g.addM(box, "stoneDark", 0, -1, -7.5, 34, 2.04, 15.5);
    g.addM(box, "stone", 0, 5, -8, 19, 10, 10.5);
    g.addM(box, "gold", 0, 10.1, -8, 19.4, 0.25, 10.9);
    g.addM(box, stained, 0, 5.4, -2.9, 17.6, 8.6, 0.2);                                // 主殿正面的玻璃牆（被飛扶壁與尖拱框住）
    // 穹頂：鼓座＋列柱環＋彩繪玻璃穹頂＋花瓣肋＋水晶尖塔
    var DY = 3;                                                                       // 穹頂整組抬高，從正面尖拱上方露出來
    g.addM(new THREE.CylinderGeometry(6.6, 6.9, 2.2 + DY, 48), "stone", 0, 11.2 + DY / 2, -8);
    g.addM(new THREE.CylinderGeometry(6.68, 6.68, DY - 0.4, 48, 1, true), this.matRepeat("winCyan", 8 * WK, 1 * WK), 0, 10.1 + 2.2 + (DY - 0.4) / 2 - 0.9, -8);   // 鼓座拱窗帶
    [10.15, 12.25 + DY].forEach(function (h) { g.addM(new THREE.TorusGeometry(6.75, 0.12, 6, 64), "gold", 0, h, -8, 1, 1, 1, 0, Math.PI / 2); });
    var colG = new THREE.CylinderGeometry(0.16, 0.2, 2, 8);
    for (var ci = 0; ci < 20; ci++) { var ca = ci / 20 * Math.PI * 2; g.addM(colG, "stone", Math.cos(ca) * 7.3, 11.2 + DY, -8 + Math.sin(ca) * 7.3); }
    g.addM(new THREE.TorusGeometry(7.3, 0.18, 6, 72), "stone", 0, 12.3 + DY, -8, 1, 1, 1, 0, Math.PI / 2);
    g.addM(new THREE.SphereGeometry(6.3, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), stainedDome, 0, 12.2 + DY, -8, 1, 1.15, 1);
    for (var pi = 0; pi < 10; pi++) {                                                 // 花瓣肋（正面兩片往上拉成尖角）
      var a = Math.PI / 2 + (pi + 0.5) / 10 * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a), front = pi === 0 || pi === 9, top = (front ? 28.5 : 20.6 + (pi % 2) * 0.8) + DY;
      g.addM(taperTube(THREE, [[c * 6.5, 12 + DY, -8 + sn * 6.5], [c * 7.1, 15 + DY, -8 + sn * 7.1], [c * 5.9, 18.6 + DY, -8 + sn * 5.9], [c * (front ? 3.6 : 2.6), (front ? 24 : 20.2) + DY, -8 + sn * (front ? 3.6 : 2.6)], [c * (front ? 2.4 : 0.5), top, -8 + sn * (front ? 2.4 : 0.5)]], 0.42, 0.1), "stone", 0, 0, 0);
      g.addM(taperTube(THREE, [[c * 6.62, 12.2 + DY, -8 + sn * 6.62], [c * 7.22, 15 + DY, -8 + sn * 7.22], [c * 6.0, 18.6 + DY, -8 + sn * 6.0]], 0.13, 0.08, 14), "gold", 0, 0, 0);
    }
    g.addM(new THREE.TorusGeometry(1.4, 0.16, 6, 32), "gold", 0, 19.3 + DY, -8, 1, 1, 1, 0, Math.PI / 2);
    g.addM(new THREE.CylinderGeometry(0.5, 1.1, 2.4, 12), "stone", 0, 20.4 + DY, -8);
    // 尖拱正立面：白色門框（內圈金線）＋彩繪玻璃＋世界樹圓窗＋頂端菱形徽章
    var fw = 12.4, fs = 7.6, fwi = 10, fsi = 7.4;
    g.addM(archFrame(THREE, fw, fs, fwi, fsi, 1.6), "stone", 0, 0, -1.6);
    g.addM(archFrame(THREE, fwi + 0.5, fsi + 0.1, fwi, fsi, 0.25), "gold", 0, 0, 0.02);
    g.addM(archPanel(THREE, fwi, fsi), "facadeGlass", 0, 0, -1.2);
    var ringMat = new THREE.MeshBasicMaterial({ map: this.tex.treeRing(), transparent: true, depthWrite: false });
    this.glowables.push({ m: ringMat, base: 1, kind: "basic" });
    var ring = new THREE.Mesh(new THREE.CircleGeometry(4.3, 64), ringMat); ring.position.set(0, 9.4, -1.05); ring.userData.live = true; g.add(ring);
    g.addM(new THREE.TorusGeometry(4.45, 0.18, 8, 72), "gold", 0, 9.4, -1.0);
    g.addM(oct, "gold", 0, fs + fw * 0.866 + 0.9, 0.2, 1.1, 1.7, 0.45);
    // 兩側：白色弧形飛扶壁（三道，往穹頂收）＋其間的尖拱長窗
    [-1, 1].forEach(function (sd) {
      [[[[6.8, 0, -0.8], [7.9, 6.5, -1.3], [7.4, 12.6, -2.4], [5.6, 17.2, -4], [3.6, 20.2, -5.6], [2.8, 21.4, -6.4]], 0.75, 0.22],
       [[[10.8, 0, -2.2], [12.4, 5.8, -2.9], [11.8, 11, -4.4], [9.6, 14.6, -6.2], [7.4, 15.8, -7.8]], 0.62, 0.2],
       [[[14.2, 0, -5.6], [15.8, 4.8, -6.2], [15.2, 9, -7.6], [12.8, 12, -9.2], [10.4, 13, -10.6]], 0.52, 0.18]].forEach(function (R) {
        g.addM(taperTube(THREE, R[0].map(function (p) { return [p[0] * sd, p[1], p[2]]; }), R[1], R[2]), "stone", 0, 0, 0);
      });
      g.addM(box, "stone", sd * 8.9, 6, -2.4, 3.6, 12, 1.2);                       // 第一、二道肋之間的牆＋長窗
      g.addM(archPanel(THREE, 2.6, 7.4), stained, sd * 8.9, 1, -1.78);
      g.addM(archFrame(THREE, 2.95, 7.45, 2.6, 7.4, 0.25), "gold", sd * 8.9, 1, -1.8);
      g.addM(box, "stone", sd * 12.7, 4.6, -4.6, 3.2, 9.2, 1.2);                     // 第二、三道肋之間
      g.addM(archPanel(THREE, 2.2, 4.8), stained, sd * 12.7, 0.8, -3.98);
      g.addM(archFrame(THREE, 2.5, 4.85, 2.2, 4.8, 0.25), "gold", sd * 12.7, 0.8, -4.0);
      g.addM(box, "gold", sd * 6.4, 10, -1.2, 0.5, 20, 0.5);                         // 門框旁的細尖塔
      g.addM(new THREE.ConeGeometry(0.45, 2.6, 8), "gold", sd * 6.4, 21.3, -1.2);
      // 兩翼玻璃圓頂廳（暖光拱窗＋淺藍琉璃頂）
      g.addM(new THREE.CylinderGeometry(3.6, 3.8, 4.6, 32, 1, true), winW, sd * 16.2, 2.3, -9.6);
      g.addM(new THREE.CylinderGeometry(3.9, 3.9, 0.35, 32), "stone", sd * 16.2, 4.75, -9.6);
      g.addM(new THREE.TorusGeometry(3.92, 0.1, 6, 48), "gold", sd * 16.2, 4.95, -9.6, 1, 1, 1, 0, Math.PI / 2);
      g.addM(new THREE.SphereGeometry(3.85, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), "glazeCyan", sd * 16.2, 4.9, -9.6, 1, 0.42, 1);
      for (var rb = 0; rb < 8; rb++) g.addM(new THREE.TorusGeometry(3.86, 0.06, 4, 20, Math.PI), "gold", sd * 16.2, 4.9, -9.6, 1, 0.42, 1, rb / 8 * Math.PI);
      g.addM(new THREE.ConeGeometry(0.3, 1.6, 8), "gold", sd * 16.2, 7.2, -9.6);
      // 後方水晶尖塔群（中央高塔＋四座小塔）
      var tx = sd * 11.2, tz = -12.6;
      g.addM(new THREE.CylinderGeometry(1.7, 1.9, 2, 12), "stone", tx, 1, tz);
      g.addM(new THREE.CylinderGeometry(0.95, 1.1, 15, 6), "crystal", tx, 9.5, tz);
      g.addM(new THREE.ConeGeometry(0.95, 5.5, 6), "crystal", tx, 19.75, tz);
      [10, 14, 18].forEach(function (h) { g.addM(new THREE.TorusGeometry(1.08, 0.1, 6, 6), "gold", tx, h, tz, 1, 1, 1, Math.PI / 6, Math.PI / 2); });
      for (var q = 0; q < 4; q++) { var qa = q / 4 * Math.PI * 2 + 0.6, qx = tx + Math.cos(qa) * 1.35, qz = tz + Math.sin(qa) * 1.35, qh = 9 + (q % 2) * 2.4;
        g.addM(new THREE.CylinderGeometry(0.42, 0.5, qh, 6), "crystal", qx, 2 + qh / 2, qz); g.addM(new THREE.ConeGeometry(0.42, 2.4, 6), "crystal", qx, 2 + qh + 1.2, qz); }
    });
    // 後立面與屋頂
    g.addM(box, "stone", 0, 4.5, -13.6, 14, 9, 1.4);
    g.addM(new THREE.CircleGeometry(2.4, 40), stained, 0, 5.5, -14.32, 1, 1, 1, Math.PI);
    }
    this.batch.addObject(g);
    g.remove(ring); ring.applyMatrix4(g.matrixWorld); this.live.add(ring);           // 圓窗有動畫，不合併

    // 真人尺寸的大門（不跟著放大）：尖拱門框＋發光門＋門前燈柱與學院旗
    var gH = grp(this, x, y, zf, rot), dz0 = v2 ? pv.doorZ * S - 0.1 : (S > 1 ? 0 : -1.4);
    if (!v2) gH.addM(archFrame(THREE, 7.6, 5.8, 5.6, 5.4, 1.4), "stone", 0, 0, dz0 - 0.2);
    gH.addM(archFrame(THREE, 5.9, 5.45, 5.6, 5.4, 0.2), "gold", 0, 0, dz0 + 1.22);
    var doorM = new THREE.MeshBasicMaterial({ map: this.tex.portal("gold"), transparent: true }); this.glowables.push({ m: doorM, base: 1, kind: "basic" });
    gH.addM(archPanel(THREE, 5.6, 5.4), doorM, 0, 0, dz0 + 0.3);
    [-1, 1].forEach(function (sd) {
      gH.addM(new THREE.CylinderGeometry(0.16, 0.22, 15, 8), "gold", sd * 13, 7.5, 7);
      gH.addM(new THREE.OctahedronGeometry(0.45, 0), "gold", sd * 13, 15.3, 7, 1, 1.6, 1);
      gH.addM(new THREE.BoxGeometry(5.2, 0.18, 0.18), "gold", sd * 13, 13.6, 7.1);
      gH.addM(new THREE.PlaneGeometry(4.6, 9.2), "bannerTree", sd * 13, 8.9, 7.15);
    });
    this.batch.addObject(gH);
    var cs = Math.cos(rot), sn2 = Math.sin(rot), W = function (lx, lz) { return [x + lx * cs + lz * sn2, zf - lx * sn2 + lz * cs]; };
    [-1, 1].forEach(function (sd) { var p = W(sd * 13, 7); self.phys.addCircleObstacle(p[0], p[1], 0.35, y - 0.5, y + 15); });
    this.glowSprite(W(0, 1.2)[0], y + 3, W(0, 1.2)[1], 9, "#ffe2a0", 0.55);
    [-1, 1].forEach(function (sd) { [6, 10, 14].forEach(function (lz) { var p = W(sd * 5.5, lz); self.lamp(p[0], y, p[1]); self.glowSprite(p[0], y + 2.15, p[1], 1.8, "#bff3ff", 0.55); }); });

    // 發光符文環、圓窗光暈、穹頂水晶尖塔（動畫）；屋頂上空的光柱與三圈光環已依使用者要求刪除（2026-12-27）
    var DZ = v2 ? pv.DZ : -8; var L = function (lx, ly, lz) { var p = W(lx * S, lz * S); return [p[0], y + ly * S, p[1]]; };
    var rr = L(0, 15.9, DZ); this.runeRing(rr[0], rr[1], rr[2], 6.95 * S, 0.7 * S, "#9fefff", 0.08, false, 8 * WK);
    var rr2 = L(0, 24.8, DZ); this.runeRing(rr2[0], rr2[1], rr2[2], 1.9 * S, 0.5 * S, "#ffe39a", -0.12, false, 3 * WK);
    [-16.2, 16.2].forEach(function (wx) { var q = L(wx, 4.2, -9.6); self.runeRing(q[0], q[1], q[2], 3.95 * S, 0.35 * S, "#9fefff", 0.1, false, 4 * WK); });
    var rg = L(0, v2 ? pv.ringY : 9.4, v2 ? 0.1 : 0.2); this.glowSprite(rg[0], rg[1], rg[2], (v2 ? 8 : 13) * S, "#9fe9ff", v2 ? 0.3 : 0.42);
    if (v2 && this.realTree) { var tq = L(pv.tree[0], pv.tree[1], pv.tree[2]); this.realTree({ x: tq[0], y: tq[1], z: tq[2], kind: "zelkova", seed: 2024, scale: 2.8, dome: { Hc: 7.4, Rv: 3.6, Rh: 5.6 } }); }
    var crystals = [];
    [[0, 27.2, DZ, 1.15], [-11.2, 23.4, -12.6, 0.55], [11.2, 23.4, -12.6, 0.55], [0, fs + fw * 0.866 + 0.9, 0.5, 0.42]].forEach(function (p, i) {
      var m = new THREE.Mesh(oct, self.mat("glowCyan")), q = L(p[0], p[1], p[2]); m.scale.set(p[3] * S, p[3] * (i === 0 ? 2.6 : 1.8) * S, p[3] * S); m.position.set(q[0], q[1], q[2]); self.live.add(m); crystals.push(m);
      self.glowSprite(q[0], q[1], q[2], p[3] * 6 * S, "#9fe9ff", 0.6);
    });
    var lq = L(0, 5, 3); this.light(lq[0], lq[1], lq[2], v2 ? "#ffe8c4" : "#9fe9ff", v2 ? 1.1 : 2.2, 22 * S);
    this.anims.push(function (t) {
      crystals.forEach(function (m, i) { m.rotation.y = t * 0.8 + i; m.position.y += Math.sin(t * 1.5 + i) * 0.004 * S; });
      ringMat.opacity = 0.9 + Math.sin(t * 1.3) * 0.1; ring.rotation.z = Math.sin(t * 0.2) * 0.02;
    });
    if (v2) {
      // 設定圖版：主體從一樓拱廊牆面（z −2）往後；中央門樓只到一樓高；騎樓柱；二樓陽台可以走；8 字形雙層階梯的上層（二樓 → 聖殿平台前緣）
      var BX = function (lx, lz, w, d, b0, b1) { var p = W(lx * S, lz * S); self.phys.addBoxObstacle(p[0], p[1], w * S, d * S, rot, y + b0 * S, y + b1 * S); };
      BX(0, -8.035, 33.2, 12.13, -3, 40); BX(0, -8.92, 19.4, 12.7, -3, 40);   // 兩翼（33 寬，到 z −14）與中央主殿（19 寬，到 z −15.3）分開：主殿兩側凹進去的草地可以走
      BX(0, -0.5, 7.5, 3.0, -3, 4.85);
      [-1, 1].forEach(function (sd) {
        [5.0, 7.85, 10.7, 13.55, 16.4].forEach(function (cx) { var p = W(sd * cx * S, -0.2 * S); self.phys.addCircleObstacle(p[0], p[1], 0.3 * S, y - S, y + 4.85 * S); });
        BX(sd * 10.62, 0.32, 11.75, 0.15, 5.0, 6.4);              // 陽台前緣欄杆（階梯頂端平台處留口）
        BX(sd * 16.55, -0.9, 0.15, 2.4, 5.0, 6.4);
        BX(sd * 4.25, 2.2, 1.1, 0.15, 5.0, 6.4);                  // 頂端平台前緣、內側
        BX(sd * 3.7, 1.2, 0.15, 1.9, 5.0, 6.4);
        var c0 = W(sd * 4.25 * S, 0.95 * S); self.phys.addRect(c0[0], c0[1], 1.0 * S, 2.4 * S, rot, y + 5.16 * S, y + 5.16 * S, "palaceLanding");
        if (self.realCurveStair) {
          var cp = [[4.75, 1.2], [8.0, 1.1], [11.3, 2.0], [12.2, 3.8]].map(function (q) { return W(sd * q[0] * S, q[1] * S); });
          self.realCurveStair({ pts: cp, h0: y + 5.16 * S, h1: y, w: 1.9 * S, slab: 0.7 * S, tag: "palaceStairUp" });
        }
      });
      BX(0, 0.32, 7.5, 0.15, 5.0, 6.4);
      var cb = W(0, -0.9 * S); self.phys.addRect(cb[0], cb[1], 33 * S, 2.2 * S, rot, y + 5.16 * S, y + 5.16 * S, "palaceBalcony");
    } else
    this.phys.addBoxObstacle(x - sn2 * 7.6 * S, zf - cs * 7.6 * S, 31 * S, 15.2 * S, rot, y - 3 * S, y + 40 * S);   // 主殿（含飛扶壁）
    if (!v2) [-16.2, 16.2].forEach(function (wx) { var p = W(wx * S, -9.6 * S); self.phys.addCircleObstacle(p[0], p[1], 4.05 * S, y - 3 * S, y + 8 * S); });   // 兩翼圓頂廳
    var dd = S > 1 ? 3.4 : 1.6;                                                       // 入口感應點：發光大門前
    return { door: [x + sn2 * dd, zf + cs * dd] };
  };

  /** 能量核心：旋轉的地球＋金色軌道環＋噴泉水池 */
  P.globeFountain = function (o) {
    var S = this.S, THREE = this.THREE, x = o.x * S, y = o.y * S, z = o.z * S, self = this;
    var g0 = grp(this, x, y, z, 0); g0.scale.setScalar(S);
    g0.addM(new THREE.CylinderGeometry(4.3, 4.5, 0.6, 40), "stoneDark", 0, 0.3, 0);
    g0.addM(new THREE.CircleGeometry(3.95, 48), "water", 0, 0.56, 0, 1, 1, 1, 0, -Math.PI / 2);
    g0.addM(new THREE.TorusGeometry(4.35, 0.12, 6, 48), "gold", 0, 0.62, 0, 1, 1, 1, 0, Math.PI / 2);
    g0.addM(new THREE.CylinderGeometry(1.2, 1.7, 1.6, 20), "stone", 0, 1.3, 0);
    g0.addM(new THREE.TorusGeometry(1.25, 0.1, 6, 30), "gold", 0, 2.1, 0, 1, 1, 1, 0, Math.PI / 2);
    // 地面上的光環
    [[6, 0.07, "gold"], [8.2, 0.07, "gold"], [5.2, 0.12, "glowCyan"]].forEach(function (r) { g0.addM(new THREE.TorusGeometry(r[0], r[1], 4, 96), r[2], 0, 0.002, 0, 1, 1, 0.3 / S, 0, Math.PI / 2); });
    g0.children.forEach(function (m) { m.userData.batch = { cast: false }; });
    this.batch.addObject(g0);
    var tex = this.tex.earth(), globe = new THREE.Mesh(new THREE.SphereGeometry(2.1 * S, 40, 24), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: this.lin("#bfe8ff"), emissiveIntensity: 0.95, roughness: 0.3, metalness: 0.1 }));
    globe.position.set(x, y + 4.4 * S, z); globe.castShadow = true; this.live.add(globe);
    var ringMat = this.mat("gold"), r1 = new THREE.Mesh(new THREE.TorusGeometry(2.9 * S, 0.06 * S, 6, 80), ringMat), r2 = new THREE.Mesh(new THREE.TorusGeometry(3.3 * S, 0.05 * S, 6, 80), ringMat);
    [r1, r2].forEach(function (r) { r.position.copy(globe.position); self.live.add(r); });
    var halo = this.glowSprite(x, y + 4.4 * S, z, 9 * S, "#8fdcff", 0.55);
    // 噴泉水柱（四道向外的細水流，用發光小粒子表現）
    var jets = [];
    if (!this.low) for (var i = 0; i < 8; i++) { var s = new THREE.Sprite(this.spriteMat("jet", "#e9fbff", 0.7, null, true)); s.scale.set(0.5 * S, 0.5 * S, 1); this.live.add(s); jets.push({ s: s, a: i / 8 * Math.PI * 2, k: i / 8 }); }
    this.light(x, y + 4.4 * S, z, "#8fdcff", 2.4, 16 * S);
    this.runeRing(x, y + 0.03, z, 9.4 * S, 0.7 * S, "#ffe39a", 0.03, true, 10 * (S > 1 ? 4 : 1));                // 廣場地面的金色符文環
    this.runeRing(x, y + 0.04, z, 6.9 * S, 0.45 * S, "#9fefff", -0.05, true, 8 * (S > 1 ? 4 : 1));
    this.anims.push(function (t, dt) {
      globe.rotation.y = t * 0.25;
      r1.rotation.set(Math.PI / 2 + 0.45, t * 0.5, 0); r2.rotation.set(Math.PI / 2 - 0.5, -t * 0.35, 0.3);
      halo.material.opacity = 0.45 + Math.sin(t * 1.7) * 0.1;
      jets.forEach(function (j) { var u = (t * 0.6 + j.k) % 1, d = (1.4 + u * 2.4) * S; j.s.position.set(x + Math.cos(j.a) * d, y + (2.2 + Math.sin(u * Math.PI) * 1.6 - u * 1.4) * S, z + Math.sin(j.a) * d); j.s.material.opacity = 0.7 * (1 - u); });
    });
    this.phys.addCircleObstacle(x, z, 4.4 * S, y - 0.5 * S, y + 7 * S);
  };

  /** 世界樹：發光的金色巨樹（板根、粗枝、傘狀大樹冠、垂掛水晶、環繞樹幹的金色能量環與螺旋光帶）＋樹下的圓形高台
   *  （白金拱廊、拱下水道、欄杆、高燈柱、藍色水晶燈座、一道真人尺寸階梯）＋樹根處的青色水晶光門。
   *  (x, y, z)＝島面中心（配置單位），rot＝光門方向。 */
  /** 世界樹（使用者提供的模型 models/world_tree.glb）：原尺寸（底盤半徑 25 m、樹高約 60 m），底盤頂面＝島面，正面（+Z）朝 rot 方向（橋）。
   *  一樓可走：岩石、樹根、柱子用碰撞格擋住（world_tree_grid.js），正面門廊有階梯與斜坡通到中庭；二樓以上暫時只看（之後接光梯）。 */
  P.worldTreeGLB = function (o) {
    var THREE = this.THREE, S = this.S, D = w.MFWorldTreeData, rot = o.rot || 0, K = D.scale || 1;
    var x = o.x * S, y0 = o.y * S, z = o.z * S, oy = y0 - D.base * K;                   // 模型 y＝D.base 的底盤頂面對齊島面
    var g = this.art.worldTree; g.position.set(x, oy, z); g.rotation.y = rot; g.scale.setScalar(K); g.name = "WorldTreeGLB";
    g.traverse(function (m) {
      if (!m.isMesh) return;
      m.castShadow = true; m.receiveShadow = true;
      var mt = m.material; if (mt && mt.transparent) { m.castShadow = false; mt.depthWrite = false; }   // 玻璃、柵欄：半透明、不投影
    });
    this.live.add(g);
    var bin = atob(D.bits), bits = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) bits[i] = bin.charCodeAt(i);
    var hts = new Float32Array(D.n * D.n); hts.fill(NaN); (D.hts || []).forEach(function (q) { hts[q[0]] = oy + q[1] * K; });
    this.phys.addGridObstacle({ x: x, z: z, rot: rot, n: D.n, cell: D.cell * K, half: D.half * K, bits: bits, hts: hts, floor: y0, base: y0, top: oy + D.top * K, tag: "treeGate" });
    var c = Math.cos(rot), sn = Math.sin(rot), self = this, W = function (mx, mz) { return [x + mx * c + mz * sn, z - mx * sn + mz * c]; };
    D.ramps.forEach(function (rp) { var p = W(0, rp[0] * K); self.phys.addRect(p[0], p[1], (rp[4] || 3) * K, rp[1] * K, rot, oy + rp[2] * K, oy + rp[3] * K, "treeGate"); });
    // 頂層觀景台（模型 y 39.7）：地板與擋住的地方
    if (D.deck) {
      var DK = D.deck, dy = oy + DK.y * K, b64 = function (t) { var bb = atob(t), u = new Uint8Array(bb.length); for (var q = 0; q < bb.length; q++) u[q] = bb.charCodeAt(q); return u; };
      var wk = b64(DK.walk), dh = new Float32Array(DK.n * DK.n); dh.fill(NaN);
      for (var q = 0; q < DK.n * DK.n; q++) if (wk[q >> 3] & (1 << (q & 7))) dh[q] = dy;
      this.phys.addGridObstacle({ x: x, z: z, rot: rot, n: DK.n, cell: DK.cell * K, half: DK.half * K, bits: b64(DK.bits), hts: dh, floor: dy, base: dy, top: dy + 2.2, tag: "treeDeck" });
    }
    // 2F～7F 各樓層地板（光梯每層都停）
    if (D.shaft && D.shaft.rooms) {
      var RM = D.shaft.rooms, b64r = function (t) { var bb = atob(t), u = new Uint8Array(bb.length); for (var q = 0; q < bb.length; q++) u[q] = bb.charCodeAt(q); return u; };
      RM.list.forEach(function (fl, fi) {
        var fy = oy + fl.y * K, wk = b64r(fl.walk), fh = new Float32Array(RM.n * RM.n), dh = fl.dh ? b64r(fl.dh) : null, nw = 0; fh.fill(NaN);
        for (var q = 0; q < RM.n * RM.n; q++) if (wk[q >> 3] & (1 << (q & 7))) fh[q] = dh ? oy + (fl.base + dh[nw++] * 0.005) * K : fy;   // dh：高低起伏的樓層（5F 樹樁平台）
        if (fl.glass) {                                                       // 墊高的地方蓋一層光玻璃地板
          var gb = b64r(fl.glass), pos = [];
          for (var q2 = 0; q2 < RM.n * RM.n; q2++) if (gb[q2 >> 3] & (1 << (q2 & 7))) {
            var mx = -RM.half + (q2 % RM.n) * RM.cell, mz = -RM.half + Math.floor(q2 / RM.n) * RM.cell, c0 = W(mx * K, mz * K), c1 = W((mx + RM.cell) * K, mz * K), c2 = W((mx + RM.cell) * K, (mz + RM.cell) * K), c3 = W(mx * K, (mz + RM.cell) * K);
            pos.push(c0[0], 0, c0[1], c1[0], 0, c1[1], c2[0], 0, c2[1], c0[0], 0, c0[1], c2[0], 0, c2[1], c3[0], 0, c3[1]);
          }
          var gg = new THREE.BufferGeometry(); gg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
          var gm = new THREE.Mesh(gg, new THREE.MeshBasicMaterial({ color: 0x7fe6ff, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }));
          gm.position.y = fy + 0.03; self.live.add(gm);
        }
        self.phys.addGridObstacle({ x: x, z: z, rot: rot, n: RM.n, cell: RM.cell * K, half: RM.half * K, bits: b64r(fl.bits), hts: fh, floor: fy, base: fy, top: fy + 2.2, tag: "treeFloor" + (fi + 2) });
      });
    }
    // 中央電梯通道：螺旋光梯（中庭 → 頂層觀景台）
    var lift = null;
    if (D.shaft && this.lift) {
      var sp = W(D.shaft.x * K, D.shaft.z * K);
      lift = this.spiralLift({ x: sp[0], z: sp[1], y0: oy + D.shaft.y0 * K, y1: oy + D.shaft.y1 * K, r: Math.min(2.0, D.shaft.half * K - 0.2), stops: (D.shaft.floors || []).map(function (f) { return oy + f * K; }), names: D.shaft.names });
    }
    // 電梯口凹槽蓋光玻璃（可走）
    if (D.pitCover && D.deck) {
      var pc = D.pitCover, cx = (pc[0] + pc[1]) / 2, cz = (pc[2] + pc[3]) / 2, cp = W(cx * K, cz * K);
      var glass = new THREE.Mesh(new THREE.PlaneGeometry((pc[1] - pc[0]) * K, (pc[3] - pc[2]) * K),
        new THREE.MeshBasicMaterial({ color: 0x7fe6ff, transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      glass.rotation.set(-Math.PI / 2, 0, rot); glass.position.set(cp[0], oy + D.deck.y * K + 0.03, cp[1]); this.live.add(glass);
      var edge = new THREE.LineSegments(new THREE.EdgesGeometry(glass.geometry), new THREE.LineBasicMaterial({ color: 0x9ff3ff, transparent: true, opacity: 0.8, toneMapped: false }));
      edge.rotation.copy(glass.rotation); edge.position.copy(glass.position); this.live.add(edge);
    }
    // 頂層光門（電梯廳 ↔ 外側觀景台）
    if (D.warps && D.deck) {
      var wy = oy + D.deck.y * K;
      D.warps.forEach(function (q) {
        var a = W(q[0] * K, q[1] * K), b = W(q[2] * K, q[3] * K), out = q[4] === 0;
        self.warpGate({ x: a[0], z: a[1], y: wy, to: [b[0], wy, b[1]], yaw: out ? rot : rot + Math.PI, face: rot + (out ? 0 : Math.PI), msg: out ? "光門：前往樹冠頂層觀景台" : "光門：回到螺旋光梯" });
      });
    }
    if (this.treeHall1F) this.treeHall1F({ x: x, z: z, y: y0, rot: rot, K: K });   // 1F 品質認證委員會室內裝潢（world-tree-hall.js）
    var dp = W(D.door[0] * K, D.door[1] * K);
    return { door: dp, lift: lift };
  };

  // 傳送門 c.warpGate、c.updateWarps 在 world-portal.js（通用傳送門）

  /** 螺旋光梯（科技感）：升降平台（c.lift）＋玻璃光管、三道往上流動的螺旋光帶、各樓層的全息光環、往上飄的光粒子。
   *  o = { x, z, y0, y1, r, stops: [各樓層高度] }；搭乘時鏡頭留在通道裡（camMax）。 */
  P.spiralLift = function (o) {
    var THREE = this.THREE, self = this, r = o.r, H = o.y1 - o.y0, low = this.low || this.phone;
    var L = this.lift({ x: o.x, z: o.z, y0: o.y0, y1: o.y1, r: r, speed: 8, beam: false, tech: true, camMax: r * 0.85, stops: o.stops && o.stops.length ? [o.y0].concat(o.stops, [o.y1]) : null, names: o.names, title: "螺旋光梯" });
    var G = new THREE.Group(); G.position.set(o.x, o.y0, o.z); G.name = "SpiralLift"; this.live.add(G);
    var add = function (m) { m.castShadow = m.receiveShadow = false; G.add(m); return m; };
    // 玻璃光管（很淡的青色，邊緣亮）
    var tubeM = new THREE.MeshBasicMaterial({ color: 0x5fd8ff, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    add(new THREE.Mesh(new THREE.CylinderGeometry(r + 0.12, r + 0.12, H + 3, 40, 1, true), tubeM)).position.y = H / 2 + 1.5;
    // 流動光帶的貼圖：一段一段的亮光，沿著光帶往上捲動
    var cv = document.createElement("canvas"); cv.width = 256; cv.height = 8; var g2 = cv.getContext("2d");
    for (var i = 0; i < 256; i++) { var a = Math.pow(0.5 + 0.5 * Math.sin(i / 256 * Math.PI * 2 * 3), 3); g2.fillStyle = "rgba(255,255,255," + (0.15 + 0.85 * a).toFixed(3) + ")"; g2.fillRect(i, 0, 1, 8); }
    var flow = new THREE.CanvasTexture(cv); flow.wrapS = THREE.RepeatWrapping; flow.repeat.set(Math.max(6, H / 6), 1);
    var cols = [0x6fe9ff, 0xffd56a, 0xb48bff], strands = [];
    var turns = H / 9, segs = low ? 240 : 480;
    cols.forEach(function (col, si) {
      var pts = []; for (var k = 0; k <= 120; k++) { var t = k / 120, ang = t * turns * Math.PI * 2 + si * Math.PI * 2 / 3; pts.push(new THREE.Vector3(Math.cos(ang) * (r + 0.05), t * H + 0.3, Math.sin(ang) * (r + 0.05))); }
      var m = new THREE.MeshBasicMaterial({ color: col, map: flow, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
      strands.push(add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segs, 0.07, low ? 4 : 6, false), m)));
    });
    // 每一層樓板高度一圈全息光環（細環＋刻度環，慢慢轉）
    var rings = [], rM = new THREE.MeshBasicMaterial({ color: 0x9ff3ff, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    [o.y0].concat(o.stops || [], [o.y1]).forEach(function (yy, i) {
      var ring = new THREE.Group(); ring.position.y = yy - o.y0 + 0.08;
      var t1 = new THREE.Mesh(new THREE.TorusGeometry(r + 0.25, 0.045, 4, 64), i % 2 ? rM : self.mat("glowGold")); t1.rotation.x = Math.PI / 2; ring.add(t1);
      for (var q = 0; q < 12; q++) { var tk = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.45), rM); var aa = q / 12 * Math.PI * 2; tk.position.set(Math.cos(aa) * (r + 0.5), 0, Math.sin(aa) * (r + 0.5)); tk.rotation.y = -aa; ring.add(tk); }
      add(ring); rings.push(ring);
    });
    // 往上飄的光粒子
    var NP = low ? 60 : 160, pos = new Float32Array(NP * 3), sd = [];
    for (var p = 0; p < NP; p++) { var ra = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * r * 0.9; pos[p * 3] = Math.cos(ra) * rr; pos[p * 3 + 1] = Math.random() * H; pos[p * 3 + 2] = Math.sin(ra) * rr; sd.push(2 + Math.random() * 4); }
    var pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    var pts2 = add(new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xbff6ff, size: 0.12, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending })));
    pts2.frustumCulled = false;
    // 平台上的發光符文環（跟著平台上下）
    var rune = new THREE.Mesh(new THREE.RingGeometry(r * 0.45, r * 0.62, 48, 1), new THREE.MeshBasicMaterial({ color: 0x6fe9ff, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
    rune.rotation.x = -Math.PI / 2; rune.position.y = 0.28; L.plat.add(rune);
    this.anims.push(function (t, dt) {
      dt = dt || 0.016; flow.offset.x = -t * 0.6;                                 // 光帶往上流
      rings.forEach(function (g, i) { g.rotation.y = t * (i % 2 ? 0.25 : -0.18); });
      rune.rotation.z = t * 0.8;
      var up = L.to != null ? (L.to > L.y ? 2.2 : 0.6) : 1;                        // 上升時粒子跑快一點
      for (var q = 0; q < NP; q++) { var yy = pos[q * 3 + 1] + sd[q] * dt * up; if (yy > H) yy -= H; pos[q * 3 + 1] = yy; }
      pg.attributes.position.needsUpdate = true;
      tubeM.opacity = 0.06 + (L.to != null ? 0.05 : 0) + Math.sin(t * 2) * 0.015;
    });
    return L;
  };

  P.worldTree = function (o) {
    if (this.art.worldTree && w.MFWorldTreeData) return this.worldTreeGLB(o);
    var THREE = this.THREE, self = this, S = this.S, k = (o.scale || 1) * S / 10, r = rng(o.seed || 909), rot = o.rot || 0;
    var x = o.x * S, y0 = o.y * S, z = o.z * S, TH = 6 * k, y = y0 + TH;                 // y＝高台頂面（樹根所在）
    var dx = Math.sin(rot), dz = Math.cos(rot), M = function (v) { return v * k; };
    var tube = function (pts, r0, r1, mk, tub) { self.put(taperTube(THREE, pts.map(function (p) { return [x + p[0] * k, y + p[1] * k, z + p[2] * k]; }), r0 * k, r1 * k, tub || 20), mk || "worldTrunk", 0, 0, 0, 0, 1, 1, 1); };
    var angDiff = function (a, b) { var d = Math.atan2(Math.sin(a - b), Math.cos(a - b)); return Math.abs(d); }, doorA = Math.atan2(dz, dx);
    // 樹幹（底部外擴）
    var prof = [[25, 0], [19, 4], [15, 13], [13, 28], [13.4, 40], [15.5, 49], [11, 57], [4, 63]].map(function (p) { return new THREE.Vector2(p[0] * k, p[1] * k); });
    var trunk = new THREE.LatheGeometry(prof, 24), tp = trunk.attributes.position;
    for (var i = 0; i < tp.count; i++) { var ax = Math.atan2(tp.getZ(i), tp.getX(i)), q = 1 + 0.12 * Math.sin(ax * 5 + tp.getY(i) * 0.05) + (r() - 0.5) * 0.06; tp.setX(i, tp.getX(i) * q); tp.setZ(i, tp.getZ(i) * q); }
    trunk.computeVertexNormals(); this.put(trunk, "worldTrunk", x, y, z, 0, 1, 1, 1);
    // 板根（光門方向留空）
    for (var a = 0; a < 12; a++) {
      var an = a / 12 * Math.PI * 2 + 0.13; if (angDiff(an, doorA) < 0.42) continue;
      var c = Math.cos(an), s = Math.sin(an), L = 40 + r() * 7;
      tube([[c * 9, 20, s * 9], [c * 21, 7, s * 21], [c * 32, 1.5, s * 32], [c * L, -0.3, s * L]], 6.2, 1.2);
    }
    // 粗枝＋次枝（往外、往上展開，撐起傘狀樹冠）
    var ends = [];
    for (var b = 0; b < 10; b++) {
      var ab = b / 10 * Math.PI * 2 + r() * 0.3, cb = Math.cos(ab), sb = Math.sin(ab), R = 72 + r() * 22, H = 92 + r() * 8;
      tube([[cb * 5, 46, sb * 5], [cb * 24, 66, sb * 24], [cb * R * 0.68, 84, sb * R * 0.68], [cb * R, H, sb * R]], 6.4, 1.3);
      ends.push([cb * R, H, sb * R]);
      var a2 = ab + 0.32, R2 = R * 0.62; tube([[cb * R * 0.4, 78, sb * R * 0.4], [Math.cos(a2) * R2, 100, Math.sin(a2) * R2]], 2.8, 0.8, null, 10); ends.push([Math.cos(a2) * R2, 102, Math.sin(a2) * R2]);
    }
    // 傘狀樹冠：外圈低、內圈高的三層葉團＋外層葉片＋金色內光
    var leaves = ["leaf", "leaf2", "leafDark", "leaf"], cards = !!this.art.leaves && !this.low;
    [[28, 70, 100, 90, 102, 20, 27], [18, 38, 72, 101, 113, 22, 28], [9, 0, 38, 111, 121, 22, 30]].forEach(function (Lr, li) {
      for (var n = 0; n < Lr[0]; n++) {
        var aa = n / Lr[0] * Math.PI * 2 + r() * 0.3, rr2 = Lr[1] + r() * (Lr[2] - Lr[1]), hy = Lr[3] + r() * (Lr[4] - Lr[3]), sc = (Lr[5] + r() * (Lr[6] - Lr[5])) * k;
        var px = x + Math.cos(aa) * rr2 * k, pz = z + Math.sin(aa) * rr2 * k, py = y + hy * k;
        self.put(self.puff(n % 4, 2), li === 0 && n % 5 === 0 ? "leafGold" : leaves[(n + li) % 4], px, py, pz, r() * 6, sc, sc * 0.5, sc, { cast: true });
        if (cards && (li < 2 || n % 2 === 0)) self.put(self.cardCluster(20 + (n % 3), 40, 0.16, 1.15, 0.55, 1.15), n % 3 ? "leafCard" : "leafCard2", px, py + sc * 0.12, pz, r() * 6, sc, sc, sc, { cast: false });
      }
    });
    for (var gI = 0; gI < 8; gI++) { var ga = gI / 8 * Math.PI * 2; this.glowSprite(x + Math.cos(ga) * 46 * k, y + 84 * k, z + Math.sin(ga) * 46 * k, 56 * k, "#ffd98a", 0.32); }
    this.glowSprite(x, y + 70 * k, z, 100 * k, "#fff1b8", 0.22);
    // 垂掛的水晶（緩慢擺動）
    var hang = new THREE.Group(); hang.position.set(x, y, z); this.live.add(hang); var pend = [];
    var chainG = new THREE.CylinderGeometry(0.06 * k, 0.06 * k, 1, 4), octG = new THREE.OctahedronGeometry(1, 0);
    for (var p = 0; p < 36; p++) {
      var pa = r() * Math.PI * 2, pr = (26 + r() * 62) * k, top = (86 + r() * 8) * k, len = (10 + r() * 18) * k, gp = new THREE.Group();
      gp.position.set(Math.cos(pa) * pr, top, Math.sin(pa) * pr);
      var ch = new THREE.Mesh(chainG, this.mat("glowGold")); ch.scale.y = len; ch.position.y = -len / 2; gp.add(ch);
      var cr = new THREE.Mesh(octG, this.mat("glowCyan")); cr.scale.set(0.7 * k, 1.9 * k, 0.7 * k); cr.position.y = -len - 1.6 * k; gp.add(cr);
      hang.add(gp); pend.push({ g: gp, ph: r() * 6.28, sp: 0.4 + r() * 0.4 });
      if (p % 3 === 0) this.glowSprite(x + Math.cos(pa) * pr, y + top - len - 1.6 * k, z + Math.sin(pa) * pr, 5 * k, "#9fefff", 0.4);
    }
    // 金色能量環與螺旋光帶（加亮混合，緩慢旋轉）
    var ringMat = new THREE.MeshBasicMaterial({ color: this.lin("#ffd77a"), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    var rings = [[21, 18, 0.25], [24.5, 27, -0.32], [28, 36, 0.2]].map(function (q2, i) { var m = new THREE.Mesh(new THREE.TorusGeometry(q2[0] * k, 0.42 * k, 6, 96), ringMat); m.position.set(x, y + q2[1] * k, z); m.userData.t = q2[2]; m.userData.i = i; self.live.add(m); return m; });
    var hel = []; for (var hh = 0; hh <= 90; hh++) { var t = hh / 90, ha = t * Math.PI * 4.4 + rot; hel.push(new THREE.Vector3(Math.cos(ha) * (17 + 5 * Math.sin(t * Math.PI)) * k, (8 + t * 40) * k, Math.sin(ha) * (17 + 5 * Math.sin(t * Math.PI)) * k)); }
    var spiral = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hel), 220, 0.32 * k, 6, false), ringMat); spiral.position.set(x, y, z); this.live.add(spiral);
    this.light(x, y + 30 * k, z, "#ffd98a", 2.2, 120 * k);
    this.anims.push(function (tt) {
      rings.forEach(function (m) { m.rotation.set(Math.PI / 2 + Math.sin(tt * 0.5 + m.userData.i) * m.userData.t, 0, tt * (m.userData.i % 2 ? -0.25 : 0.2)); });
      spiral.rotation.y = tt * 0.12; ringMat.opacity = 0.7 + Math.sin(tt * 1.3) * 0.15;
      pend.forEach(function (q3) { q3.g.rotation.z = Math.sin(tt * q3.sp + q3.ph) * 0.05; q3.g.rotation.x = Math.cos(tt * q3.sp * 0.8 + q3.ph) * 0.04; });
    });
    // 青色水晶光門（樹根處）
    var gD = grp(this, x + dx * 24.2 * k, y, z + dz * 24.2 * k, rot);
    gD.addM(archFrame(THREE, 10.5 * k, 7.5 * k, 8 * k, 7.2 * k, 1.6 * k), "gold", 0, 0, -0.6 * k);
    var doorM = new THREE.MeshBasicMaterial({ map: this.tex.portal("cyanPlain"), transparent: true }); this.glowables.push({ m: doorM, base: 1, kind: "basic" });
    gD.addM(archPanel(THREE, 8 * k, 7.2 * k), doorM, 0, 0, 0.2 * k);
    gD.addM(new THREE.OctahedronGeometry(1, 0), "glowCyan", 0, (7.5 + 10.5 * 0.866 + 1.2) * k, 0.6 * k, 0.9 * k, 1.6 * k, 0.5 * k);
    this.batch.addObject(gD);
    this.glowSprite(x + dx * 26 * k, y + 6 * k, z + dz * 26 * k, 16 * k, "#9fefff", 0.5);

    // 圓形高台：拱廊外牆（拱下水道、暖光窗）、頂面鋪面、欄杆、燈柱、水晶燈座、樹、一道階梯
    var TR = 52 * k, WK = S > 1 ? 3 : 1;
    this.put(new THREE.CylinderGeometry(TR - 1.6 * k, TR - 1.6 * k, TH, 64, 1, true), this.matRepeat("winWarm", 26 * WK, 1), x, y0 + TH / 2, z, 0, 1, 1, 1, { cast: false });
    this.put(new THREE.CylinderGeometry(TR + 0.7 * k, TR + 0.7 * k, 0.9 * k, 96), "stone", x, y - 0.45 * k, z, 0, 1, 1, 1, { cast: false });
    this.put(new THREE.TorusGeometry(TR + 0.72 * k, 0.12 * k, 6, 128), "gold", x, y - 0.9 * k, z, 0, 1, 1, 1, { cast: false }, Math.PI / 2);
    this.put(this.geo("disc96", function () { var g = new THREE.CircleGeometry(1, 96); g.rotateX(-Math.PI / 2); return g; }), "pave", x, y + 0.012, z, 0, TR, 1, TR, { cast: false });
    var wr = new THREE.RingGeometry(TR - 1.5 * k, TR + 0.3 * k, 96, 1); wr.rotateX(-Math.PI / 2); this.put(wr, "water", x, y0 + 0.35, z, 0, 1, 1, 1, { cast: false });
    var NC = 60, arcR = Math.PI * TR / NC;
    for (var ci = 0; ci < NC; ci++) {
      var ca = ci / NC * Math.PI * 2, ma = ca + Math.PI / NC;
      if (angDiff(ma, doorA) < 0.16 || angDiff(ca, doorA) < 0.12) { if (angDiff(ca, doorA) >= 0.12) this.cyl("stone", x + Math.cos(ca) * TR, y0 + (TH - 0.9 * k) / 2, z + Math.sin(ca) * TR, 0.55 * k, 0.65 * k, TH - 0.9 * k, 10); continue; }
      this.cyl("stone", x + Math.cos(ca) * TR, y0 + (TH - 0.9 * k) / 2, z + Math.sin(ca) * TR, 0.55 * k, 0.65 * k, TH - 0.9 * k, 10);
      this.put(new THREE.TorusGeometry(arcR * 0.86, 0.28 * k, 6, 14, Math.PI), "stone", x + Math.cos(ma) * TR, y0 + TH - 0.9 * k - arcR * 0.86, z + Math.sin(ma) * TR, -ma + Math.PI / 2, 1, 1, 1, { cast: false });
    }
    var reg = this.phys.addCircle(x, z, TR, y, "treeTerrace");
    this.railJobs.push(function () { self.railCircle(reg, x, z, TR + 0.1, y, 0); });
    this.phys.addCircleObstacle(x, z, TR + 0.6 * k, y0 - 1, y - 0.5);                    // 島面上走不進高台裡
    for (var e = 0; e < 80; e++) {                                                     // 高台邊緣的隱形擋牆（階梯口留空）
      var ea = (e + 0.5) / 80 * Math.PI * 2, seg = Math.PI * 2 * TR / 80; if (angDiff(ea, doorA) < 7.5 * k / TR) continue;
      this.phys.addBoxObstacle(x + Math.cos(ea) * (TR + 0.25), z + Math.sin(ea) * (TR + 0.25), 0.4, seg + 0.3, -ea, y - 0.5, y + 2);
    }
    this.ramp({ x: (x + dx * (TR + 7 * k)) / S, z: (z + dz * (TR + 7 * k)) / S, w: 12 * k / S, d: 14 * k / S, h0: y / S, h1: y0 / S, rot: rot, tag: "treeStairs" });
    this.phys.addCircleObstacle(x, z, 24.8 * k, y - 1, y + 200 * k);                    // 樹幹
    for (var ra = 0; ra < 12; ra++) { var rn = ra / 12 * Math.PI * 2 + 0.13; if (angDiff(rn, doorA) < 0.42) continue; this.phys.addCircleObstacle(x + Math.cos(rn) * 31 * k, z + Math.sin(rn) * 31 * k, 3.6 * k, y - 1, y + 8 * k); }
    // 高燈柱（頂端水晶燈籠）、藍色水晶燈座、高台上的小樹
    for (var lI = 0; lI < 8; lI++) {
      var la = lI / 8 * Math.PI * 2 + Math.PI / 8 + doorA; var lx = x + Math.cos(la) * (TR - 3 * k), lz = z + Math.sin(la) * (TR - 3 * k);
      this.cyl("gold", lx, y + 4.5, lz, 0.18, 0.28, 9, 8); this.cyl("stone", lx, y + 0.5, lz, 0.6, 0.7, 1, 8);
      this.put(this.geo("crystal", function () { return new THREE.OctahedronGeometry(0.2, 0); }), "glowGold", lx, y + 9.8, lz, 0, 2.6, 4, 2.6, { cast: false });
      this.glowSprite(lx, y + 9.8, lz, 4.5, "#ffe2a0", 0.6); this.phys.addCircleObstacle(lx, lz, 0.75, y - 0.5, y + 10);
    }
    [-1, 1].forEach(function (sd) {
      var px = x + dx * 33 * k + Math.cos(rot) * sd * 9 * k, pz = z + dz * 33 * k - Math.sin(rot) * sd * 9 * k;
      self.cyl("stone", px, y + 1.2, pz, 1.0, 1.2, 2.4, 8); self.cyl("gold", px, y + 2.5, pz, 1.25, 1.1, 0.25, 8);
      var cm = new THREE.Mesh(octG, self.mat("glowCyan")); cm.position.set(px, y + 4.6, pz); cm.scale.set(0.9, 2.0, 0.9); self.live.add(cm);
      self.glowSprite(px, y + 4.6, pz, 6, "#9fefff", 0.55); self.phys.addCircleObstacle(px, pz, 1.3, y - 0.5, y + 6);
      self.anims.push(function (tt) { cm.rotation.y = tt * 0.7 * sd; });
    });
    for (var tI = 0; tI < 10; tI++) { var ta = tI / 10 * Math.PI * 2 + 0.3; if (angDiff(ta, doorA) < 0.6) continue; this.tree(x + Math.cos(ta) * 45 * k, y, z + Math.sin(ta) * 45 * k, (0.55 + r() * 0.25) * this.TS, tI % 3 ? "round" : "gold", true, true); }
    var dd = 24.2 * k + 1.0 + 2.6;
    return { door: [x + dx * dd, z + dz * dd] };
  };

  /** 半圓拱輪廓（寬 w、起拱高度 spring；頂點＝spring＋w/2） */
  function roundArch(THREE, sh, w, spring) { sh.moveTo(-w / 2, 0); sh.lineTo(-w / 2, spring); sh.absarc(0, spring, w / 2, Math.PI, 0, true); sh.lineTo(w / 2, 0); sh.lineTo(-w / 2, 0); return sh; }

  /** 圓滿村・光學院：白金色圓頂神殿（半圓形前廳、暖光拱窗、白色金肋主穹頂、兩側小圓頂）＋正面大拱窗裡的金色火焰；
   *  門前台階兩側的青色水晶花台、水晶方尖碑、花瓣倒影池、地面青色光紋、金葉盆景、櫻花、白色圓頂涼亭。中心 (x, y, z)（配置單位），正面朝 rot。 */
  P.lifeHall = function (o) {
    var S = this.S, THREE = this.THREE, self = this, x = o.x * S, y = o.y * S, z = o.z * S, rot = o.rot || 0;
    var cs = Math.cos(rot), sn = Math.sin(rot), W = function (lx, lz) { return [x + lx * cs + lz * sn, z - lx * sn + lz * cs]; };
    var g = grp(this, x, y, z, rot); g.scale.setScalar(S);
    var WK = S > 1 ? 3 : 1, winW = this.matRepeat("winWarm", 7 * WK, 1 * WK), winB = this.matRepeat("winWarm", 2 * WK, 1 * WK), winD = this.matRepeat("winWarm", 6 * WK, 0.7 * WK), box = new THREE.BoxGeometry(1, 1, 1);
    var colG = new THREE.CylinderGeometry(0.12, 0.15, 1, 10);
    // 台基、後殿、半圓形前廳（暖光拱窗＋列柱）
    g.addM(new THREE.CylinderGeometry(4.6, 4.8, 0.5, 64), "stoneDark", 0, -0.22, 0.3);
    g.addM(box, "stoneDark", 0, -0.22, -2.8, 9.2, 0.5, 4.6);
    g.addM(box, "gold", 0, 3.25, -2.7, 8.0, 0.12, 4.2);
    var IN = S > 1 && w.MFWorld && w.MFWorld.lifeInside, shut = null;                  // 室內（world-life-inside.js）開放時：前廳牆在大門後面留一個門洞；shut＝室內還沒建好時補上的牆與柱
    if (!IN) g.addM(box, winB, 0, 1.6, -2.7, 7.8, 3.2, 4.0);
    if (!IN) g.addM(new THREE.CylinderGeometry(3.8, 3.8, 3.2, 48, 1, true, -Math.PI / 2, Math.PI), winW, 0, 1.6, -0.7);
    else {
      shut = grp(this, x, y, z, rot); shut.scale.setScalar(S); var HF = Math.PI / 2, seg = function (G, a0, a1, y0, y1) { var q = new THREE.CylinderGeometry(3.8, 3.8, y1 - y0, Math.max(2, Math.round((a1 - a0) * 15)), 1, true, a0, a1 - a0), u = q.attributes.uv, n; for (n = 0; n < u.count; n++) u.setXY(n, (a0 + HF + u.getX(n) * (a1 - a0)) / Math.PI, (y0 + u.getY(n) * (y1 - y0)) / 3.2); G.addM(q, winW, 0, (y0 + y1) / 2, -0.7); };
      // 後殿：朝前的那一面在前廳裡面，外面看不到，會穿進室內，所以拿掉（只留兩側各半公尺的邊）
      var rb = new THREE.BoxGeometry(1, 1, 1), ri = Array.prototype.slice.call(rb.index.array); ri.splice(24, 6); rb.setIndex(ri); rb.clearGroups(); g.addM(rb, winB, 0, 1.6, -2.7, 7.8, 3.2, 4.0); [-1, 1].forEach(function (sd) { g.addM(box, "stone", sd * 3.85, 1.6, -0.72, 0.1, 3.2, 0.04); });
      seg(g, -HF, -IN.dh, 0, 3.2); seg(g, IN.dh, HF, 0, 3.2); seg(g, -IN.dh, IN.dh, IN.dy / S, 3.2); seg(shut, -IN.dh, IN.dh, 0, IN.dy / S); shut.addM(colG, "stone", 0, 1.55, 3.3, 1, 3.1, 1);
    }
    for (var i = 0; i <= 10; i++) { if (IN && i === 5) continue; var a = -Math.PI / 2 + i / 10 * Math.PI; g.addM(colG, "stone", Math.sin(a) * 4.0, 1.55, -0.7 + Math.cos(a) * 4.0, 1, 3.1, 1); }
    g.addM(new THREE.CylinderGeometry(4.2, 4.2, 0.3, 48, 1, false, -Math.PI / 2, Math.PI), "stone", 0, 3.25, -0.7);
    g.addM(new THREE.TorusGeometry(4.21, 0.06, 6, 48, Math.PI), "gold", 0, 3.12, -0.7, 1, 1, 1, Math.PI, Math.PI / 2);
    // 主穹頂：鼓座（拱窗）＋白色穹頂＋金肋＋金環＋燈籠亭與金頂尖
    g.addM(new THREE.CylinderGeometry(3.2, 3.3, 1.3, 48, 1, true), winD, 0, 4.0, -1.3);
    g.addM(new THREE.CylinderGeometry(3.45, 3.45, 0.22, 48), "stone", 0, 4.7, -1.3);
    g.addM(new THREE.SphereGeometry(3.35, 48, 18, 0, Math.PI * 2, 0, Math.PI / 2), "stone", 0, 4.78, -1.3, 1, 0.92, 1);
    for (var k = 0; k < 12; k++) g.addM(new THREE.TorusGeometry(3.37, 0.06, 6, 28, Math.PI), "gold", 0, 4.78, -1.3, 1, 0.92, 1, k / 12 * Math.PI);
    [0.4, 0.75].forEach(function (k2) { g.addM(new THREE.TorusGeometry(3.35 * Math.sqrt(1 - k2 * k2) + 0.02, 0.05, 4, 48), "gold", 0, 4.78 + 3.35 * 0.92 * k2, -1.3, 1, 1, 1, 0, Math.PI / 2); });
    g.addM(new THREE.CylinderGeometry(0.55, 0.6, 0.7, 16), "stone", 0, 8.0, -1.3);
    g.addM(new THREE.SphereGeometry(0.62, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), "goldRoof", 0, 8.35, -1.3);
    g.addM(new THREE.ConeGeometry(0.1, 0.9, 8), "gold", 0, 9.3, -1.3);
    // 正面大拱窗（白框＋金框＋火焰窗）
    var aw = 3.0, asp = 2.6, az = 3.3;
    var sh = roundArch(THREE, new THREE.Shape(), aw + 0.9, asp); sh.holes.push(roundArch(THREE, new THREE.Path(), aw, asp));
    g.addM(new THREE.ExtrudeGeometry(sh, { depth: 0.7, bevelEnabled: false, curveSegments: 20 }), "stone", 0, 2.2, az - 0.35);
    g.addM(new THREE.TorusGeometry(aw / 2 + 0.06, 0.08, 6, 32, Math.PI), "gold", 0, 2.2 + asp, az + 0.37);
    var fM = new THREE.MeshBasicMaterial({ map: this.tex.flameWin(), transparent: true }); this.glowables.push({ m: fM, base: 1, kind: "basic" });
    var fg = new THREE.ShapeGeometry(roundArch(THREE, new THREE.Shape(), aw, asp), 20), fp = fg.attributes.position, fu = fg.attributes.uv;
    for (var q = 0; q < fp.count; q++) fu.setXY(q, (fp.getX(q) + aw / 2) / aw, fp.getY(q) / (asp + aw / 2));
    var fwin = new THREE.Mesh(fg, fM); fwin.position.set(0, 2.2, az); g.add(fwin);
    // 兩側小圓頂
    [-1, 1].forEach(function (sd) {
      var cx = sd * 4.15, cz = -2.6;
      g.addM(new THREE.CylinderGeometry(1.05, 1.1, 1.6, 24, 1, true), winD, cx, 4.0, cz);
      g.addM(new THREE.CylinderGeometry(1.2, 1.2, 0.18, 24), "stone", cx, 4.85, cz);
      g.addM(new THREE.SphereGeometry(1.12, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), "stone", cx, 4.92, cz, 1, 0.95, 1);
      for (var r = 0; r < 8; r++) g.addM(new THREE.TorusGeometry(1.13, 0.035, 4, 16, Math.PI), "gold", cx, 4.92, cz, 1, 0.95, 1, r / 8 * Math.PI);
      g.addM(new THREE.ConeGeometry(0.07, 0.6, 8), "gold", cx, 6.25, cz);
    });
    // 右側白色圓頂涼亭（圓形平台）
    var GX = 6.1, GZ = 1.6;
    g.addM(new THREE.CylinderGeometry(1.55, 1.6, 0.25, 32), "stoneDark", GX, -0.05, GZ);
    for (var p = 0; p < 6; p++) { var pa = p / 6 * Math.PI * 2; g.addM(colG, "stone", GX + Math.cos(pa) * 0.95, 0.85, GZ + Math.sin(pa) * 0.95, 0.8, 1.7, 0.8); }
    g.addM(new THREE.CylinderGeometry(1.1, 1.1, 0.18, 24), "stone", GX, 1.75, GZ);
    g.addM(new THREE.SphereGeometry(1.05, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), "stone", GX, 1.82, GZ, 1, 0.85, 1);
    for (var r2 = 0; r2 < 6; r2++) g.addM(new THREE.TorusGeometry(1.06, 0.03, 4, 16, Math.PI), "gold", GX, 1.82, GZ, 1, 0.85, 1, r2 / 6 * Math.PI);
    g.addM(new THREE.ConeGeometry(0.07, 0.5, 8), "gold", GX, 2.95, GZ);
    this.batch.addObject(g);
    if (shut) { shut.updateMatrixWorld(true); this.live.add(shut); }
    g.remove(fwin); fwin.applyMatrix4(g.matrixWorld); this.live.add(fwin);

    // 真人尺寸：發光大門、門前台階、兩側青色水晶花台、水晶方尖碑、花瓣倒影池、地面青色光紋、金葉盆景
    var gH = grp(this, x, y, z, rot), fz = 3.7 * S;
    var doorM = new THREE.MeshBasicMaterial({ map: this.tex.portal("gold"), transparent: true }); this.glowables.push({ m: doorM, base: 1, kind: "basic" });
    gH.addM(new THREE.PlaneGeometry(4.6, 7.4), doorM, 0, 3.7, fz + 0.05);
    gH.addM(new THREE.TorusGeometry(2.45, 0.3, 8, 20, Math.PI), "stone", 0, 5.3, fz + 0.2);
    [-1, 1].forEach(function (sd) { gH.addM(new THREE.BoxGeometry(0.6, 5.3, 0.6), "stone", sd * 2.45, 2.65, fz + 0.2); });
    for (var st = 0; st < 5; st++) gH.addM(new THREE.BoxGeometry(12, 0.16, 0.7), "stone", 0, 0.08 + (4 - st) * 0.16, fz + 0.45 + st * 0.7);
    var PL = [[-1, 11, 7], [1, 11, 7]];                                              // 階梯兩側花台：[邊, 長, 寬]
    PL.forEach(function (q2) { var sx = q2[0] * (6 + q2[2] / 2 + 0.5); gH.addM(new THREE.BoxGeometry(q2[2], 1.0, q2[1]), "stone", sx, 0.5, fz + 3.2); gH.addM(new THREE.BoxGeometry(q2[2] + 0.2, 0.08, q2[1] + 0.2), "gold", sx, 1.02, fz + 3.2); });
    var OBX = -3.3 * S, OBZ = fz + 2.6 * S;                                         // 水晶方尖碑
    gH.addM(new THREE.BoxGeometry(2.6, 0.6, 2.6), "stoneDark", OBX, 0.3, OBZ);
    gH.addM(new THREE.CylinderGeometry(0.75, 1.05, 9, 4), "stone", OBX, 5.1, OBZ, 1, 1, 1, Math.PI / 4);
    [2.5, 5.5].forEach(function (h) { gH.addM(new THREE.BoxGeometry(1.7, 0.14, 1.7), "gold", OBX, h, OBZ); });
    var PX = 1.9 * S, PZ = fz + 3.4 * S, PR = 5.2;                                  // 花瓣倒影池
    gH.addM(new THREE.CylinderGeometry(PR + 0.8, PR + 0.9, 0.45, 48, 1, true), "stone", PX, 0.22, PZ);
    gH.addM(new THREE.CylinderGeometry(PR, PR, 0.45, 48, 1, true), "stone", PX, 0.22, PZ);
    var rimG = new THREE.RingGeometry(PR, PR + 0.85, 48, 1); rimG.rotateX(-Math.PI / 2); gH.addM(rimG, "stone", PX, 0.45, PZ);
    gH.addM(new THREE.TorusGeometry(PR + 0.45, 0.06, 6, 64), "gold", PX, 0.47, PZ, 1, 1, 1, 0, Math.PI / 2);
    var wG = new THREE.CircleGeometry(PR, 48); wG.rotateX(-Math.PI / 2); gH.addM(wG, "water", PX, 0.34, PZ);
    this.batch.addObject(gH);
    var rr = rng(57), dot = this.geo("dot", function () { return new THREE.IcosahedronGeometry(0.12, 0); });
    var pw = W(PX, PZ); for (var d = 0; d < 46; d++) { var da = rr() * 6.28, dr = Math.sqrt(rr()) * PR * 0.95; this.put(dot, rr() < 0.7 ? "pink2" : "pink", pw[0] + Math.cos(da) * dr, y + 0.36, pw[1] + Math.sin(da) * dr, 0, 1.4, 0.2, 1.4, { cast: false }); }
    this.phys.addCircleObstacle(pw[0], pw[1], PR + 0.9, y - 0.5, y + 1);
    // 花台上的青色植物與水晶
    [-1, 1].forEach(function (sd) {
      var sx = sd * (6 + 3.5 + 0.5), pc = W(sx, fz + 3.2); self.phys.addBoxObstacle(pc[0], pc[1], 7.2, 11.2, rot, y - 0.5, y + 1.2);
      for (var b = 0; b < 4; b++) { var bp = W(sx + (rr() - 0.5) * 5, fz + 3.2 - 4 + b * 2.7); self.bush(bp[0], y + 1.0, bp[1], 1.3 + rr() * 0.5, "leafCyan"); }
      for (var c2 = 0; c2 < 5; c2++) { var cp = W(sx + (rr() - 0.5) * 5.5, fz + 3.2 + (rr() - 0.5) * 10), cm = new THREE.Mesh(self.geo("crystalOct", function () { return new THREE.OctahedronGeometry(1, 0); }), self.mat("glowCyan")); cm.position.set(cp[0], y + 1.5, cp[1]); cm.scale.set(0.25, 0.6 + rr() * 0.4, 0.25); cm.rotation.z = (rr() - 0.5) * 0.5; self.live.add(cm); }
      var gb = W(sd * 5.5 * S, fz + 1.1 * S); self.tree(gb[0], y, gb[1], 0.5 * self.TS, "gold", true);   // 金葉盆景
    });
    var ob = W(OBX, OBZ); this.phys.addBoxObstacle(ob[0], ob[1], 2.7, 2.7, rot, y - 0.5, y + 10);
    var oc = new THREE.Group(); oc.position.set(ob[0], y + 10.4, ob[1]); this.live.add(oc);
    [[0, 0, 1.6, 0.55], [0.55, 0.2, 1.0, 0.35], [-0.5, -0.25, 1.1, 0.35], [0.1, 0.55, 0.9, 0.3]].forEach(function (q3, i) { var m = new THREE.Mesh(self.geo("crystalOct", function () { return new THREE.OctahedronGeometry(1, 0); }), self.mat("glowCyan")); m.position.set(q3[0], q3[2] * 0.6, q3[1]); m.scale.set(q3[3], q3[2], q3[3]); m.rotation.set((i ? 0.3 : 0) * (i % 2 ? 1 : -1), i, (i ? 0.35 : 0)); oc.add(m); });
    this.glowSprite(ob[0], y + 11, ob[1], 7, "#9fefff", 0.55);
    this.anims.push(function (t) { oc.rotation.y = t * 0.25; });
    // 地面青色光紋（從大門往前延伸；有石縫光帶的寫實鋪面不用，2026-12-27）
    if (!(this.realMats && this.fxGlowU)) {
      var cM = new THREE.MeshBasicMaterial({ map: this.tex.circuit(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: this.lin("#9ff6ff") }); this.glowables.push({ m: cM, base: 1, kind: "basic" });
      var cpl = new THREE.Mesh(new THREE.PlaneGeometry(26, 44), cM), cc = W(0, fz + 2.6 + 22); cpl.rotation.set(-Math.PI / 2, 0, 0); cpl.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), rot); cpl.position.set(cc[0], y + 0.12, cc[1]); cpl.renderOrder = 2; cM.polygonOffset = true; cM.polygonOffsetFactor = -2; cM.polygonOffsetUnits = -8; this.live.add(cpl);   // 光紋蓋在地磚上：遠處不被地磚吃掉
      this.anims.push(function (t) { cM.opacity = 0.75 + Math.sin(t * 1.6) * 0.2; });
    }
    // 光暈、燈柱、櫻花、穹頂內的柔光
    var fw = W(0, (az + 0.3) * S); this.glowSprite(fw[0], y + (2.2 + 1.9) * S, fw[1], 4.2 * S, "#ffd98a", 0.4);
    var dp = W(0, fz + 0.6); this.glowSprite(dp[0], y + 3.5, dp[1], 6, "#ffe2a0", 0.4);
    var gz = W(GX * S, GZ * S); this.glowSprite(gz[0], y + 1.0 * S, gz[1], 1.6 * S, "#ffe9b0", 0.4);
    [-1, 1].forEach(function (sd) { [8, 16].forEach(function (lz) { var lp = W(sd * 8.5, fz + 4 + lz); self.lamp(lp[0], y, lp[1]); self.glowSprite(lp[0], y + 2.15, lp[1], 1.8, "#ffe2a0", 0.55); }); });
    [[-5.6, 4.6, 1.15], [5.4, 5.6, 1.0], [-6.6, 1.4, 1.0], [3.9, 7.6, 0.85], [-4.6, -4.6, 1.1], [5.6, -4.2, 1.0]].forEach(function (q4) { var tp = W(q4[0] * S, q4[1] * S); self.tree(tp[0], y, tp[1], q4[2] * self.TS, "pink", true); });
    // 碰撞
    if (IN) IN.mount(this, { x: x, y: y, z: z, rot: rot, onLoad: function (on) { shut.visible = !on; } });
    else {
    var b0 = W(0, -1.6 * S); this.phys.addBoxObstacle(b0[0], b0[1], 9.6 * S, 5.8 * S, rot, y - 1, y + 9 * S);
    var b1 = W(0, -0.7 * S); this.phys.addCircleObstacle(b1[0], b1[1], 4.15 * S, y - 1, y + 9 * S);
    var b2 = W(0, az * S); this.phys.addBoxObstacle(b2[0], b2[1], 4.0 * S, 0.9 * S, rot, y - 1, y + 5 * S);
    }
    var b3 = W(GX * S, GZ * S); this.phys.addCircleObstacle(b3[0], b3[1], 1.6 * S, y - 1, y + 3 * S);
    var dd = W(0, fz + 2.6 + 3.5);
    return { door: dd, inside: !!IN };
  };

  /** 共創村・風學院：白色兩層拱廊宮殿＋紫色彩繪玻璃大穹頂（白肋、正面發光神聖幾何徽章）＋三拱門廊；
   *  兩側列柱翼廊連到紫頂八角涼亭；前方水晶燈座、紫色學院旗、兩側蓮花池、紫色發光法陣。中心 (x, y, z)（配置單位），正面朝 rot。 */
  P.cocreateHall = function (o) {
    var S = this.S, THREE = this.THREE, self = this, x = o.x * S, y = o.y * S, z = o.z * S, rot = o.rot || 0;
    var cs = Math.cos(rot), sn = Math.sin(rot), W = function (lx, lz) { return [x + lx * cs + lz * sn, z - lx * sn + lz * cs]; };
    var g = grp(this, x, y, z, rot); g.scale.setScalar(S);
    var WK = S > 1 ? 3 : 1, winW = this.matRepeat("winWarm", 8 * WK, 1 * WK), winW2 = this.matRepeat("winWarm", 6 * WK, 1 * WK), winS = this.matRepeat("winWarm", 1 * WK, 1 * WK);
    var colG = new THREE.CylinderGeometry(0.12, 0.15, 1, 10), capG = new THREE.BoxGeometry(0.36, 0.1, 0.36), postG = new THREE.CylinderGeometry(0.035, 0.05, 0.3, 6), box = new THREE.BoxGeometry(1, 1, 1);
    var ring = function (n, r, f, a0) { for (var i = 0; i < n; i++) { var a = (a0 || 0) + i / n * Math.PI * 2; f(Math.cos(a) * r, Math.sin(a) * r, a); } };
    var arches = function (n, r, yc, rad, tube, cx, cz) { ring(n, r, function (ax, az, a) { var b = a + Math.PI / n; g.addM(new THREE.TorusGeometry(rad, tube, 6, 14, Math.PI), "stone", (cx || 0) + Math.cos(b) * r, yc, (cz || 0) + Math.sin(b) * r, 1, 1, 1, -b + Math.PI / 2); }); };
    // 台基、一樓拱廊、陽台、二樓鼓座
    g.addM(new THREE.CylinderGeometry(5.6, 5.8, 0.5, 64), "stoneDark", 0, -0.22, 0);
    var drum = new THREE.CylinderGeometry(4.4, 4.4, 2.4, 48, 1, true), DC = S > 1 && w.MFWorld && w.MFWorld.cocreateInside ? 0.127 : 0;
    if (DC) { drum = new THREE.CylinderGeometry(4.4, 4.4, 2.4, 48, 1, true, DC, Math.PI * 2 - DC * 2); for (var du = drum.attributes.uv, dq = 0; dq < du.count; dq++) du.setX(dq, (DC + du.getX(dq) * (Math.PI * 2 - DC * 2)) / (Math.PI * 2)); }      // 室內開放時：門廊後方留出通道（從外面被門廊擋住，看不到缺口）
    g.addM(drum, winW, 0, 1.2, 0);
    ring(22, 4.9, function (cx, cz) { g.addM(colG, "stone", cx, 1.15, cz, 1, 2.3, 1); g.addM(capG, "stone", cx, 2.3, cz); });
    arches(22, 4.9, 1.8, 0.66, 0.08);
    var IN = S > 1 && w.MFWorld && w.MFWorld.cocreateInside, slab = function (r, h, y, ri) { if (!IN) { g.addM(new THREE.CylinderGeometry(r, r, h, 64), "stone", 0, y, 0); return; } g.addM(new THREE.CylinderGeometry(r, r, h, 64, 1, true), "stone", 0, y, 0); [1, -1].forEach(function (u) { var q = new THREE.RingGeometry(ri, r, 64); q.rotateX(-u * Math.PI / 2); g.addM(q, "stone", 0, y + u * h / 2, 0); }); };      // 室內（world-cocreate-inside.js）開放時：兩片樓板中間挖空，中庭直通穹頂；外觀不變
    slab(5.2, 0.26, 2.5, 1.96);
    g.addM(new THREE.TorusGeometry(5.21, 0.06, 6, 72), "gold", 0, 2.4, 0, 1, 1, 1, 0, Math.PI / 2);
    ring(60, 5.05, function (cx, cz) { g.addM(postG, "stone", cx, 2.78, cz); });
    g.addM(new THREE.TorusGeometry(5.05, 0.05, 6, 72), "gold", 0, 2.94, 0, 1, 1, 1, 0, Math.PI / 2);
    g.addM(new THREE.CylinderGeometry(3.95, 3.95, 1.6, 48, 1, true), winW2, 0, 3.4, 0);
    ring(18, 4.08, function (cx, cz) { g.addM(colG, "stone", cx, 3.4, cz, 0.8, 1.6, 0.8); });
    arches(18, 4.08, 3.72, 0.6, 0.06);
    slab(4.25, 0.24, 4.3, 3.9);
    g.addM(new THREE.TorusGeometry(4.26, 0.07, 6, 72), "gold", 0, 4.42, 0, 1, 1, 1, 0, Math.PI / 2);
    // 紫色彩繪玻璃穹頂＋白肋＋金環＋尖頂
    var DR = 3.95, DY = 4.42;
    g.addM(new THREE.SphereGeometry(DR, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), this.matRepeat("stainedViolet", 8, 1.2), 0, DY, 0);
    for (var k = 0; k < 8; k++) if (k !== 4) g.addM(new THREE.TorusGeometry(DR + 0.02, 0.09, 6, 28, Math.PI), "stone", 0, DY, 0, 1, 1, 1, k / 8 * Math.PI);
    [0.3, 0.72].forEach(function (k2) { g.addM(new THREE.TorusGeometry(DR * Math.sqrt(1 - k2 * k2) + 0.02, 0.045, 4, 64), "gold", 0, DY + DR * k2, 0, 1, 1, 1, 0, Math.PI / 2); });
    g.addM(new THREE.CylinderGeometry(0.35, 0.55, 0.5, 16), "stone", 0, DY + DR + 0.1, 0);
    g.addM(new THREE.ConeGeometry(0.16, 1.4, 10), "gold", 0, DY + DR + 1.0, 0);
    // 正面三拱門廊（中央拱門發光、兩側暖光窗）＋屋頂欄杆
    var pbox = box; if (IN) { pbox = box.clone(); pbox.setIndex(Array.prototype.slice.call(box.index.array, 0, 24)); var fs = new THREE.Shape(), dw = IN.PW / 33, dh = (IN.F + 5.2) / 14.5; [[-0.5, -0.5], [-dw, -0.5], [-dw, dh - 0.5], [dw, dh - 0.5], [dw, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].forEach(function (q, i) { fs[i ? "lineTo" : "moveTo"](q[0], q[1]); }); var fg = new THREE.ShapeGeometry(fs), fu = fg.attributes.uv; for (var fi = 0; fi < fu.count; fi++) fu.setXY(fi, fu.getX(fi) + 0.5, fu.getY(fi) + 0.5); g.addM(fg, "stone", 0, 1.45, 5.6, 6.6, 2.9, 1); }      // 門廊：朝室內的那一面不畫，正面在光門後方留門洞（室內還沒建好時由 mount 補上）
    g.addM(pbox, "stone", 0, 1.45, 4.9, 6.6, 2.9, 1.4);
    g.addM(box, "gold", 0, 2.95, 4.9, 6.8, 0.12, 1.55);
    for (var pp = -3.2; pp <= 3.21; pp += 0.27) g.addM(postG, "stone", pp, 3.18, 5.55);
    g.addM(box, "gold", 0, 3.34, 5.55, 6.6, 0.05, 0.08);
    [-2.2, 0, 2.2].forEach(function (cx) { var big = cx === 0; g.addM(new THREE.TorusGeometry(big ? 0.95 : 0.6, 0.1, 6, 20, Math.PI), "gold", cx, big ? 1.55 : 1.3, 5.62); if (!big) g.addM(new THREE.PlaneGeometry(1.1, 1.8), winS, cx, 0.95, 5.61); });
    [-3.1, -1.25, 1.25, 3.1].forEach(function (cx) { g.addM(colG, "stone", cx, 1.4, 5.72, 1.15, 2.8, 1.15); });
    // 兩側列柱翼廊＋紫頂八角涼亭
    [-1, 1].forEach(function (sd) {
      var wx = sd * 5.95;
      g.addM(box, winW2, wx, 0.95, 1.5, 2.6, 1.9, 0.5);
      g.addM(box, "stone", wx, 2.0, 2.0, 2.8, 0.22, 1.5);
      for (var c3 = 0; c3 < 4; c3++) g.addM(colG, "stone", wx - 1.15 + c3 * 0.77, 0.95, 2.6, 0.9, 1.9, 0.9);
      for (var p3 = -1.3; p3 <= 1.31; p3 += 0.26) g.addM(postG, "stone", wx + p3, 2.25, 2.68);
      var gx = sd * 7.8, gz = 2.0;
      g.addM(new THREE.CylinderGeometry(1.5, 1.55, 0.2, 8), "stoneDark", gx, -0.05, gz);
      ring(8, 1.25, function (cx, cz) { g.addM(colG, "stone", gx + cx, 1.0, gz + cz, 0.9, 2.0, 0.9); }, Math.PI / 8);
      arches(8, 1.25, 1.55, 0.46, 0.06, gx, gz);
      g.addM(new THREE.CylinderGeometry(1.5, 1.5, 0.22, 8), "stone", gx, 2.08, gz, 1, 1, 1, Math.PI / 8);
      g.addM(new THREE.ConeGeometry(1.95, 1.3, 8), "violetRoof", gx, 2.85, gz, 1, 1, 1, Math.PI / 8);
      g.addM(new THREE.TorusGeometry(1.75, 0.05, 4, 8), "gold", gx, 2.25, gz, 1, 1, 1, Math.PI / 8, Math.PI / 2);
      g.addM(new THREE.ConeGeometry(0.1, 0.9, 8), "gold", gx, 3.9, gz);
    });
    this.batch.addObject(g);

    // 穹頂正面的發光神聖幾何徽章（貼著穹頂往後仰）
    var PHI = 0.62, eM = new THREE.MeshBasicMaterial({ map: this.tex.metatron(), transparent: true, depthWrite: false, side: THREE.DoubleSide, color: this.lin("#ffffff") });
    this.glowables.push({ m: eM, base: 1, kind: "basic" });
    var emb = new THREE.Mesh(new THREE.CircleGeometry(1.5 * S, 48), eM), ep = W(0, (DR * Math.cos(PHI) + 0.32) * S);
    emb.position.set(ep[0], y + (DY + DR * Math.sin(PHI) + 0.2) * S, ep[1]); emb.rotation.set(-PHI, rot, 0, "YXZ"); emb.renderOrder = 3; this.live.add(emb);
    var bM = new THREE.MeshBasicMaterial({ color: this.lin("#8456e6"), transparent: true, opacity: 0.92, side: THREE.DoubleSide }); this.glowables.push({ m: bM, base: 1, kind: "basic" });
    var back = new THREE.Mesh(new THREE.CircleGeometry(1.42 * S, 48), bM); back.position.copy(emb.position); back.rotation.copy(emb.rotation); back.translateZ(-0.4); back.renderOrder = 2; this.live.add(back);   // 紫色發光底盤，白色線條才看得清楚
    this.glowSprite(ep[0], y + (DY + DR * Math.sin(PHI)) * S, ep[1], 2.4 * S, "#b890ff", 0.22);
    var top = W(0, 0), cr = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), this.mat("glowViolet")); cr.position.set(top[0], y + (DY + DR + 2.0) * S, top[1]); cr.scale.set(0.3 * S, 0.55 * S, 0.3 * S); this.live.add(cr);
    this.glowSprite(top[0], y + (DY + DR + 2.0) * S, top[1], 3 * S, "#d9b8ff", 0.5);
    var lr = W(0, 0); this.runeRing(lr[0], y + (DY + 0.55) * S, lr[1], 4.0 * S, 0.3 * S, "#d9b8ff", 0.07, false, 10 * WK);

    // 真人尺寸：發光大門、門前台階、紫色學院旗、水晶燈座、盆景花台、地面法陣
    var gH = grp(this, x, y, z, rot), fz = 5.6 * S;
    var doorM = new THREE.MeshBasicMaterial({ map: this.tex.portal("violet"), transparent: true }); this.glowables.push({ m: doorM, base: 1, kind: "basic" });
    gH.addM(new THREE.PlaneGeometry(6.4, 10.5), doorM, 0, 5.25, fz + 0.04);
    for (var st = 0; st < 4; st++) gH.addM(new THREE.BoxGeometry(22 + st * 2, 0.16, 0.7), "stone", 0, 0.08 + (3 - st) * 0.16, fz + 0.35 + st * 0.7);
    var K = S > 1 ? S * 0.5 : 1;
    [-1, 1].forEach(function (sd) {
      [[1.6, 0.6], [2.8, 0.95]].forEach(function (b) { var bx = sd * b[0] * S;
        gH.addM(new THREE.CylinderGeometry(0.12, 0.16, 12, 8), "gold", bx, 6, fz + b[1] * S);
        gH.addM(new THREE.BoxGeometry(3.6, 0.12, 0.12), "gold", bx, 11.2, fz + b[1] * S + 0.05);
        gH.addM(new THREE.PlaneGeometry(3.2, 6.6), "bannerMeta", bx, 7.6, fz + b[1] * S + 0.1);
      });
      var cx = sd * 3.0 * S, cz = fz + 3.0 * S;                                       // 水晶燈座
      gH.addM(new THREE.BoxGeometry(0.75 * K, 1.3 * K, 0.75 * K), "stone", cx, 0.65 * K, cz);
      gH.addM(new THREE.BoxGeometry(0.9 * K, 0.12 * K, 0.9 * K), "gold", cx, 1.32 * K, cz);
      gH.addM(new THREE.CylinderGeometry(0.42 * K, 0.3 * K, 0.3 * K, 12), "gold", cx, 1.52 * K, cz);
      [-1, 1].forEach(function (s2) { gH.addM(new THREE.BoxGeometry(1.0 * K, 0.45 * K, 0.5 * K), "stone", sd * 1.25 * S + s2 * 0, 0.22 * K, fz + 1.7 * S + s2 * 0.6 * S); });
    });
    this.batch.addObject(gH);
    [-1, 1].forEach(function (sd) {
      [[1.6, 0.6], [2.8, 0.95]].forEach(function (b) { var p = W(sd * b[0] * S, fz + b[1] * S); self.phys.addCircleObstacle(p[0], p[1], 0.3, y - 0.5, y + 12); });
      var c0 = W(sd * 3.0 * S, fz + 3.0 * S), cm = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), self.mat(sd < 0 ? "glowCyan" : "glowViolet"));
      cm.position.set(c0[0], y + 2.45 * K, c0[1]); cm.scale.set(0.45 * K, 0.95 * K, 0.45 * K); self.live.add(cm);
      self.glowSprite(c0[0], y + 2.45 * K, c0[1], 3.2 * K, sd < 0 ? "#9fe9ff" : "#d9b8ff", 0.55);
      self.anims.push(function (t) { cm.rotation.y = t * 0.6 * sd; cm.position.y = y + 2.45 * K + Math.sin(t * 1.3 + sd) * 0.15 * K; });
      self.phys.addBoxObstacle(c0[0], c0[1], 0.8 * K, 0.8 * K, rot, y - 0.5, y + 1.5 * K);
      [-1, 1].forEach(function (s2) { var p = W(sd * 1.25 * S, fz + 1.7 * S + s2 * 0.6 * S); self.tree(p[0], y + 0.45 * K, p[1], 0.45 * self.TS, "round", false, true); self.phys.addBoxObstacle(p[0], p[1], 1.0 * K, 0.5 * K, rot, y - 0.5, y + 1); });
    });
    var mc = W(0, fz + 2.9 * S); this.runeRing(mc[0], y + 0.03, mc[1], 9, 1.0, "#d9b8ff", 0.04, true, 12); this.runeRing(mc[0], y + 0.04, mc[1], 5.6, 0.7, "#b88cff", -0.06, true, 8);
    this.glowSprite(mc[0], y + 0.6, mc[1], 11, "#c9a8ff", 0.35);
    var dp = W(0, fz + 0.6); this.glowSprite(dp[0], y + 4.5, dp[1], 7, "#e0c8ff", 0.4);
    var lt = W(0, fz + 14); this.light(lt[0], y + 3, lt[1], "#d9b8ff", 0.9, 9 * S);
    this.anims.push(function (t) { eM.opacity = 0.85 + Math.sin(t * 1.2) * 0.15; cr.rotation.y = t * 0.7; });
    // 碰撞：主殿、門廊、翼廊、涼亭
    if (IN) IN.mount(this, { x: x, y: y, z: z, rot: rot }); else {
    var c00 = W(0, 0); this.phys.addCircleObstacle(c00[0], c00[1], 5.25 * S, y - 1, y + 9 * S);
    var b1 = W(0, 4.9 * S); this.phys.addBoxObstacle(b1[0], b1[1], 6.9 * S, 1.6 * S, rot, y - 1, y + 3.5 * S); }
    [-1, 1].forEach(function (sd) { var bw = W(sd * 5.95 * S, 2.0 * S); self.phys.addBoxObstacle(bw[0], bw[1], 2.9 * S, 1.6 * S, rot, y - 1, y + 2.5 * S); var gz = W(sd * 7.8 * S, 2.0 * S); self.phys.addCircleObstacle(gz[0], gz[1], 1.55 * S, y - 1, y + 4 * S); });
    var dd = W(0, fz + 2.6 + 2.8);
    return { door: dd, inside: !!IN };
  };

  function gableGeo(THREE) { var s = new THREE.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 1); s.lineTo(-0.5, 0); var e = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); e.translate(0, 0, -0.5); return e; }
  function flameGeo(THREE) {
    var s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(0.62, 0.35, 0.72, 1.25, 0.08, 2.4); s.bezierCurveTo(0.18, 1.55, -0.1, 1.2, -0.28, 1.55); s.bezierCurveTo(-0.7, 1.1, -0.6, 0.35, 0, 0);
    var e = new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 2, curveSegments: 14 }); e.translate(0, 0, -0.11); return e;
  }

  /** 導師村・知識殿堂：奶油金色的多山牆莊園。金色肋穹頂＋火焰尖頂、上層山牆的太陽羅盤圓窗、發光拱門門廊、
   *  兩翼山牆、右側尖塔、左側小屋、右前方白色涼亭；門前地面發光法陣、小水池、櫻花。中心 (x, y, z)（配置單位），正面朝 rot。 */
  P.mentorHall = function (o) {
    var S = this.S, THREE = this.THREE, self = this, x = o.x * S, y = o.y * S, z = o.z * S, rot = o.rot || 0;
    var cs = Math.cos(rot), sn = Math.sin(rot), W = function (lx, lz) { return [x + lx * cs + lz * sn, z - lx * sn + lz * cs]; };
    var g = grp(this, x, y, z, rot); g.scale.setScalar(S);
    var WK = S > 1 ? 3 : 1, box = new THREE.BoxGeometry(1, 1, 1), gab = gableGeo(THREE), cone4 = new THREE.ConeGeometry(1, 1, 4);
    var wA = this.matRepeat("winWarm", 2 * WK, 1 * WK), wB = this.matRepeat("winWarm", 1.4 * WK, 1.4 * WK), wC = this.matRepeat("winWarm", 1 * WK, 1 * WK);
    var trim = function (px, py, pz, w, d) { g.addM(box, "gold", px, py, pz, w, 0.12, d); };
    var IN = S > 1 && w.MFWorld && w.MFWorld.mentorInside, shut = null;                // 室內（world-mentor-inside.js，只有 GM）：拿掉建築內部互相擋住的牆、大門留洞；外觀不變。shut＝還沒走近時大門後面補上的牆
    // 台基、主樓（兩層）、主屋頂（橫向山牆）
    g.addM(box, "stoneDark", 0, -0.15, -2.6, 17, 0.4, 10.6);
    if (!IN) g.addM(box, wA, 0, 2.2, -3.5, 8, 4.4, 6.5); else IN.shell(THREE, g, wA, 0, 2.2, -3.5, 8, 4.4, 6.5, { front: [1.9 / 8, 0, 6.1 / 8, 1], left: [0.9 / 6.5, 0, 1, 3.6 / 4.4], right: [0, 0, 5.6 / 6.5, 3.6 / 4.4] });
    trim(0, 4.45, -3.5, 8.3, 6.8); if (!IN) trim(0, 2.2, -3.5, 8.1, 6.6); else IN.trim(g, box, 0, 2.2, -3.5, 8.1, 6.6, 4.2);
    g.addM(gab, "goldRoof", 0, 4.5, -3.5, 7.2, 2.3, 8.8, Math.PI / 2);
    // 中央穹頂：暖光鼓座＋金色肋穹頂＋火焰冠刺＋火焰尖頂
    g.addM(new THREE.CylinderGeometry(2.5, 2.6, 1.3, 32, 1, true), wC, 0, 6.35, -3.6);
    g.addM(new THREE.CylinderGeometry(2.75, 2.75, 0.2, 32), "gold", 0, 7.0, -3.6);
    g.addM(new THREE.SphereGeometry(2.7, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), "goldRoof", 0, 7.05, -3.6, 1, 0.95, 1);
    for (var r = 0; r < 12; r++) g.addM(new THREE.TorusGeometry(2.72, 0.07, 6, 24, Math.PI), "gold", 0, 7.05, -3.6, 1, 0.95, 1, r / 12 * Math.PI);
    for (var c2 = 0; c2 < 10; c2++) { var a = c2 / 10 * Math.PI * 2; g.addM(new THREE.ConeGeometry(0.16, 1.1, 8), "goldRoof", Math.cos(a) * 1.0, 9.6, -3.6 + Math.sin(a) * 1.0, 1, 1, 1, -a, 0.55 * Math.sin(a), -0.55 * Math.cos(a)); }
    var fl = flameGeo(THREE);
    [0, Math.PI / 2].forEach(function (ry) { g.addM(fl, "goldRoof", 0, 9.45, -3.6, 1.05, 1.05, 1.05, ry); g.addM(fl, "glowGold", 0, 9.75, -3.6, 0.6, 0.6, 1.4, ry); });
    // 正面中央兩層突出樓＋山牆（太陽羅盤圓窗）
    if (!IN) g.addM(box, wB, 0, 3.2, 0.6, 4.2, 6.4, 2.0); else IN.shell(THREE, g, wB, 0, 3.2, 0.6, 4.2, 6.4, 2.0, { front: [0.6 / 4.2, 0, 3.6 / 4.2, 2.6 / 6.4], back: [0, 0, 1, 4.4 / 6.4] });
    trim(0, 6.42, 0.6, 4.5, 2.3); if (!IN) trim(0, 3.2, 0.6, 4.3, 2.1); else IN.trim(g, box, 0, 3.2, 0.6, 4.3, 2.1);
    g.addM(gab, "goldRoof", 0, 6.5, 0.4, 5.0, 2.5, 2.8);
    g.addM(gab, "stone", 0, 6.5, 1.62, 4.3, 2.1, 0.06);
    var roseM = new THREE.MeshBasicMaterial({ map: this.tex.roseSun(), transparent: true }); this.glowables.push({ m: roseM, base: 1, kind: "basic" });
    var rose = new THREE.Mesh(new THREE.CircleGeometry(1.15, 48), roseM); rose.position.set(0, 5.1, 1.66); g.add(rose);
    g.addM(new THREE.TorusGeometry(1.2, 0.1, 8, 48), "gold", 0, 5.1, 1.66);
    g.addM(new THREE.TorusGeometry(1.75, 0.07, 6, 32, Math.PI), "gold", 0, 6.45, 1.68, 1, 0.55, 1);
    // 門廊（發光拱門、雙柱、小山牆）
    if (!IN) g.addM(box, "stone", 0, 1.3, 2.3, 3.0, 2.6, 1.4);
    else { var DR = [0.98 / 3, 0, 2.02 / 3, 1.68 / 2.6]; IN.shell(THREE, g, "stone", 0, 1.3, 2.3, 3.0, 2.6, 1.4, { front: DR, back: "off" }); g.addM(IN.doorCorner(THREE), "stone", 0, 0, 3.0); shut = grp(this, x, y, z, rot); shut.scale.setScalar(S); shut.addM(new THREE.PlaneGeometry(1.04, 1.68), "stone", 0, 0.84, 3.0); shut.updateMatrixWorld(true); this.live.add(shut); }
    trim(0, 2.62, 2.3, 3.2, 1.6);
    g.addM(gab, "goldRoof", 0, 2.66, 2.3, 3.5, 1.3, 1.8);
    [-1.25, 1.25].forEach(function (cx) { g.addM(new THREE.CylinderGeometry(0.14, 0.16, 2.6, 10), "stone", cx, 1.3, 3.05); });
    g.addM(new THREE.TorusGeometry(0.95, 0.1, 6, 20, Math.PI), "gold", 0, 1.45, 3.03);
    // 兩翼（前山牆）
    [-1, 1].forEach(function (sd) {
      if (!IN) g.addM(box, wA, sd * 5.5, 1.8, -2.8, 3.4, 3.6, 5.6); else { var cut = { }; cut[sd > 0 ? "left" : "right"] = sd > 0 ? [0, 0, 5.35 / 5.6, 1] : [0.25 / 5.6, 0, 1, 1]; IN.shell(THREE, g, wA, sd * 5.5, 1.8, -2.8, 3.4, 3.6, 5.6, cut); }
      trim(sd * 5.5, 3.62, -2.8, 3.6, 5.8);
      g.addM(gab, "goldRoof", sd * 5.5, 3.66, -2.8, 3.9, 1.9, 6.0);
      g.addM(new THREE.CircleGeometry(0.45, 24), "winWarm", sd * 5.5, 4.35, 0.03);
      g.addM(new THREE.TorusGeometry(0.48, 0.06, 6, 24), "gold", sd * 5.5, 4.35, 0.05);
    });
    // 右側尖塔、左側小屋、右前方白色涼亭
    g.addM(box, wC, 6.9, 4.3, -5.8, 1.6, 8.6, 1.6); trim(6.9, 8.62, -5.8, 1.8, 1.8);
    g.addM(cone4, "goldRoof", 6.9, 10.3, -5.8, 1.3, 3.4, 1.3, Math.PI / 4);
    g.addM(new THREE.ConeGeometry(0.08, 1.0, 6), "gold", 6.9, 12.4, -5.8);
    g.addM(box, wC, -7.9, 1.1, -1.4, 2.6, 2.2, 2.6); trim(-7.9, 2.22, -1.4, 2.8, 2.8);
    g.addM(cone4, "goldRoof", -7.9, 2.95, -1.4, 2.25, 1.5, 2.25, Math.PI / 4);
    g.addM(new THREE.CylinderGeometry(1.0, 1.05, 0.16, 24), "stoneDark", 6.3, 0.0, 3.5);
    for (var q = 0; q < 6; q++) { var qa = q / 6 * Math.PI * 2; g.addM(new THREE.CylinderGeometry(0.06, 0.08, 1.5, 8), "stone", 6.3 + Math.cos(qa) * 0.8, 0.8, 3.5 + Math.sin(qa) * 0.8); }
    g.addM(new THREE.CylinderGeometry(0.95, 0.95, 0.16, 24), "stone", 6.3, 1.6, 3.5);
    g.addM(new THREE.SphereGeometry(0.9, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), "stone", 6.3, 1.66, 3.5, 1, 0.9, 1);
    g.addM(new THREE.ConeGeometry(0.1, 0.6, 8), "gold", 6.3, 2.75, 3.5);
    this.batch.addObject(g);
    g.remove(rose); rose.applyMatrix4(g.matrixWorld); this.live.add(rose);

    // 真人尺寸：發光大門、門前台階、地面法陣、小水池、燈柱、櫻花
    var gH = grp(this, x, y, z, rot), fz = 3.0 * S;
    var doorM = new THREE.MeshBasicMaterial({ map: this.tex.portal("gold"), transparent: true }); this.glowables.push({ m: doorM, base: 1, kind: "basic" });
    gH.addM(new THREE.PlaneGeometry(5.2, 8.4), doorM, 0, 4.2, fz + 0.06);
    for (var st = 0; st < 3; st++) gH.addM(new THREE.BoxGeometry(9 + st * 1.2, 0.18, 0.6), "stone", 0, 0.09 + (2 - st) * 0.18, fz + 0.3 + st * 0.6);
    var PX = 3.6 * S, PZ = fz + 16;
    gH.addM(new THREE.BoxGeometry(5.2, 0.5, 5.2), "stone", PX, 0.25, PZ);
    gH.addM(new THREE.PlaneGeometry(4.4, 4.4), "water", PX, 0.46, PZ, 1, 1, 1, 0, -Math.PI / 2);
    this.batch.addObject(gH);
    var pp = W(PX, PZ); this.phys.addBoxObstacle(pp[0], pp[1], 5.4, 5.4, rot, y - 0.5, y + 1);
    var mc = W(0, fz + 11); this.runeRing(mc[0], y + 0.03, mc[1], 7.2, 0.9, "#ffe39a", 0.04, true, 10); this.runeRing(mc[0], y + 0.04, mc[1], 4.6, 0.6, "#ffd58a", -0.06, true, 7);
    this.glowSprite(mc[0], y + 0.6, mc[1], 9, "#ffd98a", 0.35);
    var dp = W(0, fz + 0.6); this.glowSprite(dp[0], y + 4, dp[1], 6, "#ffe2a0", 0.35);
    var lt = W(0, fz + 14); this.light(lt[0], y + 3, lt[1], "#ffd98a", 0.9, 9 * S);
    [-1, 1].forEach(function (sd) { [4, 10, 16].forEach(function (lz) { var p = W(sd * 6.5, fz + lz); self.lamp(p[0], y, p[1]); self.glowSprite(p[0], y + 2.15, p[1], 1.8, "#ffe2a0", 0.55); }); });
    [[-3.6, 5.6, 1.0], [-5.4, 3.9, 0.85], [-2.4, 7.2, 0.7], [4.8, 6.8, 0.8]].forEach(function (q2) { var p = W(q2[0] * S, q2[1] * S); self.tree(p[0], y, p[1], q2[2] * self.TS, "pink", true); });
    var sr = W(0, 0); this.glowSprite(sr[0], y + 9.9 * S, sr[1] - 0, 2.6 * S, "#ffd58a", 0.5);
    this.anims.push(function (t) { roseM.opacity = 0.9 + Math.sin(t * 1.5) * 0.1; });
    // 碰撞
    if (IN) IN.mount(this, { x: x, y: y, z: z, rot: rot, onLoad: function (on) { shut.visible = !on; } });
    else {
      var b0 = W(0, -3.0 * S); this.phys.addBoxObstacle(b0[0], b0[1], 14.6 * S, 7.8 * S, rot, y - 1, y + 10 * S);
      var b1 = W(0, 1.1 * S); this.phys.addBoxObstacle(b1[0], b1[1], 4.4 * S, 2.2 * S, rot, y - 1, y + 7 * S);
      var b2 = W(0, 2.4 * S); this.phys.addBoxObstacle(b2[0], b2[1], 3.3 * S, 1.4 * S, rot, y - 1, y + 3 * S);
    }
    var b3 = W(6.9 * S, -5.8 * S); this.phys.addBoxObstacle(b3[0], b3[1], 1.7 * S, 1.7 * S, rot, y - 1, y + 12 * S);
    var b4 = W(-7.9 * S, -1.4 * S); this.phys.addBoxObstacle(b4[0], b4[1], 2.8 * S, 2.8 * S, rot, y - 1, y + 3 * S);
    var b5 = W(6.3 * S, 3.5 * S); this.phys.addCircleObstacle(b5[0], b5[1], 1.0 * S, y - 1, y + 2.5 * S);
    var dd = W(0, fz + 2.6);
    return { door: dd, inside: !!IN };
  };

  /** 智慧村・靜心空間：白色兩層主殿上覆蓋扁長玻璃殼（白色肋骨，左端以列柱撐起）＋前方玻璃圓頂與冥想光門＋
   *  層疊水池與從建築流出的瀑布＋玻璃小亭。中心在 (x, y, z)（配置單位），正面朝 rot 方向。 */
  P.mindHall = function (o) {
    var S = this.S, THREE = this.THREE, self = this, x = o.x * S, y = o.y * S, z = o.z * S, rot = o.rot || 0;
    var cs = Math.cos(rot), sn = Math.sin(rot), W = function (lx, lz) { return [x + lx * cs + lz * sn, z - lx * sn + lz * cs]; };
    var ANG = Math.PI / 2 - rot;                                                     // 區域 +Z 在世界中的方位角（瀑布用）
    var g = grp(this, x, y, z, rot); g.scale.setScalar(S);
    var WK = S > 1 ? 3 : 1, winW = this.matRepeat("winWarm", 10 * WK, 2 * WK);
    var tube = function (pts, r, mk) { (RG || g).addM(taperTube(THREE, pts, r, r, Math.max(16, pts.length * 4)), mk || "stone", 0, 0, 0); }, RG = null;
    // 台基＋主殿（橢圓兩層，暖光窗）
    g.addM(new THREE.CylinderGeometry(1, 1, 1, 64), "stoneDark", 0, -0.2, -2.3, 7.4, 0.45, 4.6);
    var IN = S > 1 && w.MFWorld && w.MFWorld.mindInside, shut = null;                  // 室內（world-mind-inside.js）開放時：外牆留門洞與窗洞、一樓樓板改成環形；shut＝還沒走近時補上的原本外觀
    if (!IN) {
      g.addM(new THREE.CylinderGeometry(1, 1, 1, 64, 1, true), winW, 0, 1.15, -2.6, 5.6, 2.3, 3.4);
      g.addM(new THREE.CylinderGeometry(1, 1, 1, 64), "stone", 0, 1.17, -2.6, 5.75, 0.16, 3.55);
    } else {
      shut = grp(this, x, y, z, rot); shut.scale.setScalar(S); var CT = IN.cuts, TU = Math.PI * 2;
      var seg = function (G, a0, a1, y0, y1) { var q = new THREE.CylinderGeometry(1, 1, 1, Math.max(4, Math.round((a1 - a0) * 10)), 1, true, a0, a1 - a0), u = q.attributes.uv, i; for (i = 0; i < u.count; i++) u.setXY(i, (a0 + u.getX(i) * (a1 - a0)) / TU, (y0 + u.getY(i) * (y1 - y0)) / 2.3); G.addM(q, winW, 0, (y0 + y1) / 2, -2.6, 5.6, y1 - y0, 3.4); };
      seg(g, CT.win[0] , CT.win[1], 1.17, 2.3); seg(g, CT.win[1], CT.door[0], 0, 2.3); [CT.door[1]].concat(CT.arch[0], CT.arch[1], CT.win[0] + TU).forEach(function (a, i, L) { if (i % 2 === 0) seg(g, a, L[i + 1], 0, 2.3); }); CT.arch.forEach(function (a) { seg(g, a[0], a[1], 1.17, 2.3); seg(shut, a[0], a[1], 0, 1.17); });
      seg(shut, CT.win[0], CT.win[1], 0, 1.17); seg(shut, CT.door[0], CT.door[1], 0, 2.3); g.addM(IN.gable(THREE, winW), winW, 0, 0, 0);
      var rim = function (G, a0, a1) { var n = Math.max(6, Math.round((a1 - a0) * 10)); G.addM(new THREE.CylinderGeometry(1, 1, 1, n, 1, true, a0, a1 - a0), "stone", 0, 1.17, -2.6, 5.75, 0.16, 3.55); [1, -1].forEach(function (u) { var q = new THREE.RingGeometry(0.965, 1, n, 1, u > 0 ? a0 - Math.PI / 2 : Math.PI / 2 - a1, a1 - a0); q.rotateX(-u * Math.PI / 2); G.addM(q, "stone", 0, 1.17 + u * 0.08, -2.6, 5.75, 1, 3.55); }); };
      rim(g, CT.door[1], CT.door[0] + TU); rim(shut, CT.door[0], CT.door[1]);
      CT.win.concat(CT.arch[0], CT.arch[1]).forEach(function (a) { g.addM(new THREE.BoxGeometry(0.09, 1.1, 0.09), "stone", Math.sin(a) * 5.62, 0.6, -2.6 + Math.cos(a) * 3.42, 1, 1, 1, a); });
    }
    if (!(IN && IN.F3)) g.addM(new THREE.CylinderGeometry(1, 1, 1, 64), "stone", 0, 2.32, -2.6, 5.9, 0.2, 3.7);
    else {      // 三樓樓板留一個光梯洞（外觀相同）
      g.addM(new THREE.CylinderGeometry(1, 1, 1, 64, 1, true), "stone", 0, 2.32, -2.6, 5.9, 0.2, 3.7);
      [1, -1].forEach(function (u) { var sh = new THREE.Shape(), hl = new THREE.Path(), i, a; for (i = 0; i <= 64; i++) { a = i / 64 * Math.PI * 2; sh[i ? "lineTo" : "moveTo"](Math.cos(a), Math.sin(a)); } for (i = 0; i <= 24; i++) { a = i / 24 * Math.PI * 2; hl[i ? "lineTo" : "moveTo"]((IN.LF.x + Math.cos(a) * 1.62) / 29.5, -u * (IN.LF.z + 13 + Math.sin(a) * 1.62) / 18.5); } sh.holes.push(hl); var q = new THREE.ShapeGeometry(sh), t = q.attributes.uv; for (i = 0; i < t.count; i++) t.setXY(i, t.getX(i) / 2 + 0.5, t.getY(i) / 2 + 0.5); q.rotateX(-u * Math.PI / 2); g.addM(q, "stone", 0, 2.32 + u * 0.1, -2.6, 5.9, 1, 3.7); });
    }
    // 扁長玻璃殼＋白色肋骨（橫向拱肋、縱向肋、底緣）
    var A = 7, B = 2.7, C = 4.3, Y0 = 2.35, Z0 = -2.4, ell = function (xk, th) { var f = Math.sqrt(Math.max(0, 1 - xk * xk / (A * A))); return [xk, Y0 + B * f * Math.sin(th), Z0 + C * f * Math.cos(th)]; };
    var shell = g.addM(new THREE.SphereGeometry(1, 64, 20, 0, Math.PI * 2, 0, Math.PI / 2), "glass", 0, Y0, Z0, A, B, C); shell.userData.batch = { cast: false };
    if (IN && IN.F3) {      // 拱肋自己一組：鏡頭在 3F 室內時不畫，天窗與拱窗才看得到乾淨的天空；從外面看照舊
      RG = grp(this, x, y, z, rot); RG.scale.setScalar(S); var ribs = RG;
      this.anims.push(function () { var p = self._camPos || (w.__world && w.__world.camera && w.__world.camera.position), q, h; if (!p) return; h = p.y - y; q = W(0, -2.6 * S); q = [p.x - q[0], p.z - q[1]]; ribs.visible = !(h > IN.F3 - 0.2 && h < IN.F3 + 8 && Math.pow((q[0] * cs - q[1] * sn) / (5.9 * S), 2) + Math.pow((q[0] * sn + q[1] * cs) / (3.7 * S), 2) < 1); });
    }
    [-6.2, -4.6, -3, -1.5, 0, 1.5, 3, 4.6, 6.2].forEach(function (xk) { var pts = []; for (var i = 0; i <= 12; i++) pts.push(ell(xk, i / 12 * Math.PI)); tube(pts, 0.07); });
    [0.35, 0.75, Math.PI / 2, Math.PI - 0.75, Math.PI - 0.35].forEach(function (th) { var pts = []; for (var i = 0; i <= 24; i++) pts.push(ell(-A * 0.98 + i / 24 * A * 1.96, th)); tube(pts, 0.06); });
    if (RG) {      // 14 根合成一個模型（一次繪製），放在 live：不和其他靜態建築合併才能單獨開關
      var bp = [], bn = [], bu = [], bi = []; RG.children.forEach(function (m) { var e = m.geometry, n0 = bp.length / 3, t; [["position", bp], ["normal", bn], ["uv", bu]].forEach(function (q) { var v = e.attributes[q[0]].array; for (t = 0; t < v.length; t++) q[1].push(v[t]); }); for (t = 0; t < e.index.count; t++) bi.push(e.index.getX(t) + n0); e.dispose(); });
      RG.clear(); var bg = new THREE.BufferGeometry(); bg.setAttribute("position", new THREE.Float32BufferAttribute(bp, 3)); bg.setAttribute("normal", new THREE.Float32BufferAttribute(bn, 3)); bg.setAttribute("uv", new THREE.Float32BufferAttribute(bu, 2)); bg.setIndex(bi);
      var bm = RG.addM(bg, "stone", 0, 0, 0); bm.castShadow = bm.receiveShadow = true; RG.updateMatrixWorld(true); this.live.add(RG); RG = null;
    }
    (function () { var pts = []; for (var i = 0; i <= 48; i++) { var a = i / 48 * Math.PI * 2; pts.push([Math.cos(a) * A, Y0, Z0 + Math.sin(a) * C]); } tube(pts, 0.12); })();
    [-1, 1].forEach(function (sd) { [-0.9, -2.4, -3.9].forEach(function (cz) { g.addM(new THREE.CylinderGeometry(0.15, 0.2, Y0, 10), "stone", sd * 6.25, Y0 / 2, cz); }); });   // 兩端撐起玻璃殼的列柱
    // 前方玻璃圓頂＋白色肋＋冥想光門（白色厚圓框、金色內環）
    var FX = 1.6, FZ = 1.3, FR = 2.6;
    g.addM(new THREE.CylinderGeometry(FR + 0.15, FR + 0.25, 0.3, 48), "stone", FX, 0.0, FZ);
    var fd = g.addM(new THREE.SphereGeometry(FR, IN ? 72 : 48, IN ? 28 : 16, 0, Math.PI * 2, 0, Math.PI / 2), "glass", FX, 0.15, FZ, 1, 1.05, 1); fd.userData.batch = { cast: false }; w.MFWorld.mindDomeFit(fd, "glass");
    for (var k = 0; k < 8; k++) if (k !== 4) { var rb = g.addM(new THREE.TorusGeometry(FR + 0.01, 0.06, 4, 60, Math.PI), "stone", FX, 0.15, FZ, 1, 1.05, 1, k / 8 * Math.PI); if (IN || k === 3 || k === 5) w.MFWorld.mindDomeFit(rb, k === 3 || k === 5 ? "front" : ""); }   // 正面那一道肋會擋住光門，不畫
    var rh = g.addM(new THREE.TorusGeometry(FR * 0.72, 0.05, 4, IN ? 96 : 40), "stone", FX, 0.15 + FR * 0.73, FZ, 1, 1, 1, 0, Math.PI / 2); if (IN) w.MFWorld.mindDomeFit(rh);
    var PY = 1.68, PR = 1.6, PZ = FZ + 2.12;
    g.addM(new THREE.TorusGeometry(PR + 0.2, 0.24, 10, 64), "stone", FX, PY, PZ);
    g.addM(new THREE.BoxGeometry(1.8, 0.03, 0.9), "stone", FX, 0.015, PZ + 0.35); var sl = [x + (FX * Math.cos(rot) + (PZ + 0.35) * Math.sin(rot)) * S, z + (-FX * Math.sin(rot) + (PZ + 0.35) * Math.cos(rot)) * S]; this.phys.later(function (ph) { ph.addRect(sl[0], sl[1], 1.8 * S, 0.9 * S, rot, y + 0.03 * S, y + 0.03 * S, "step", 0); });   // 門前石階（約 30 公分）
    // 智慧水幕（world-mind-gate.js）：半透明水幕與水滴形神經網路；內緣一圈燈條
    var gate = w.MFWorld.mindGate(THREE, { inside: S > 1 && !!w.MFWorld.mindInside }); this.glowables.push({ m: gate.mat, base: 1, kind: "basic" }, { m: gate.rim, base: 1, kind: "basic" });
    var portal = new THREE.Mesh(new THREE.CircleGeometry(PR + 0.02, 64), gate.mat); portal.position.set(FX, PY, PZ + 0.02); portal.renderOrder = 6; g.add(portal);
    var gRim = new THREE.Mesh(new THREE.TorusGeometry(PR + 0.0, 0.028, 6, 96), gate.rim); gRim.position.set(FX, PY, PZ + 0.1); g.add(gRim);
    // 層疊水池：高台水池（擋土牆）→ 地面倒影池；從主殿流出的瀑布
    var pool = function (px, pz, rx, rz, top, wall) {
      g.addM(new THREE.CylinderGeometry(1, 1, 1, 48, 1, true), "stone", px, top / 2, pz, rx + 0.12, top, rz + 0.12);
      var ring = new THREE.RingGeometry(1, 1.06, 48, 1); ring.rotateX(-Math.PI / 2); g.addM(ring, "stone", px, top + 0.002, pz, rx + 0.06, 1, rz + 0.06);
      var disc = new THREE.CircleGeometry(1, 48); disc.rotateX(-Math.PI / 2); g.addM(disc, "water", px, top - 0.03, pz, rx, 1, rz);
      if (wall) g.addM(new THREE.TorusGeometry(1, 0.02, 4, 48), "gold", px, top + 0.01, pz, rx + 0.12, rz + 0.12, 1, 0, Math.PI / 2);
    };
    pool(-3.6, 2.4, 2.4, 1.6, 0.5, true);
    pool(-1.7, 4.75, 2.5, 1.15, 0.06, false);
    // 玻璃小亭（右側）
    var KX = 5.7, KZ = 2.1;
    g.addM(new THREE.CylinderGeometry(1.1, 1.15, 0.2, 24), "stoneDark", KX, -0.05, KZ);
    for (var q = 0; q < 6; q++) { var qa = q / 6 * Math.PI * 2; g.addM(new THREE.CylinderGeometry(0.06, 0.08, 1.4, 8), "stone", KX + Math.cos(qa) * 0.9, 0.7, KZ + Math.sin(qa) * 0.9); }
    g.addM(new THREE.TorusGeometry(0.95, 0.06, 6, 32), "stone", KX, 1.42, KZ, 1, 1, 1, 0, Math.PI / 2);
    var kd = g.addM(new THREE.SphereGeometry(1.0, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), "glass", KX, 1.42, KZ, 1, 0.75, 1); kd.userData.batch = { cast: false };
    for (var kk = 0; kk < 6; kk++) g.addM(new THREE.TorusGeometry(1.0, 0.03, 4, 16, Math.PI), "stone", KX, 1.42, KZ, 1, 0.75, 1, kk / 6 * Math.PI);
    if (IN) { IN.steps.forEach(function (q) { g.addM(new THREE.BoxGeometry(q[3] / 5, q[0] / 5, q[1] / 5), "stone", FX, q[0] / 10, q[2] / 5); }); shut.updateMatrixWorld(true); this.live.add(shut); }
    this.batch.addObject(g);
    g.remove(portal, gRim); [portal, gRim].forEach(function (m) { m.applyMatrix4(g.matrixWorld); self.live.add(m); });

    // 瀑布（小型：不加雲霧）：主殿正面流進高台水池、高台水池流進倒影池
    var f1 = W(-4.1 * S, -0.1 * S); this.waterfall(f1[0], y + 1.95 * S, f1[1], ANG, 1.1 * S, 1.5 * S, { small: true });
    var f2 = W(-3.1 * S, 3.98 * S); this.waterfall(f2[0], y + 0.5 * S, f2[1], ANG, 1.0 * S, 0.46 * S, { small: true });
    // 光門光暈、門前燈柱、地面符文環、柏樹
    var pc = W(FX * S, (PZ + 0.3) * S); this.glowSprite(pc[0], y + PY * S, pc[1], 4.4 * S, "#8fe8ff", 0.2);
    var lt = W(FX * S, (PZ + 1) * S); this.light(lt[0], y + PY * S, lt[1], "#8fe8ff", 2, 20 * S);
    var rr = W(FX * S, FZ * S); this.runeRing(rr[0], y + 0.04, rr[1], (FR + 0.9) * S, 0.3 * S, "#9fefff", 0.05, true, 10 * WK);
    [[-1.5, 1], [4.7, 1]].forEach(function (q2) { [0.9, 2.1].forEach(function (d) { var p = W((FX + (q2[0] > 0 ? 2.9 : -2.9)) * S, (PZ + d) * S); self.lamp(p[0], y, p[1]); self.glowSprite(p[0], y + 2.15, p[1], 1.8, "#bff3ff", 0.55); }); });
    [[-7.4, 1.4, 1.3], [-6.2, 3.8, 1.0], [7.2, -0.8, 1.2], [6.9, -3.6, 1.0], [3.9, 4.9, 0.9]].forEach(function (q3) { var p = W(q3[0] * S, q3[1] * S); self.tree(p[0], y, p[1], q3[2] * self.TS, "cypress", true); });
    var sIn = W(0, -2.6 * S), sG = this.glowSprite(sIn[0], y + 2.6 * S, sIn[1], 9 * S, "#bfeaff", 0.22);
    var near = 0; this.anims.push(function (t) { gate.tick(t, near); });
    // 碰撞
    // 主殿碰撞：照實際的橢圓台基（長半徑 7.4、短半徑 4.6），用一串圓形貼合，四個角可以走過去
    if (IN) IN.mount(this, { x: x, y: y, z: z, rot: rot, onLoad: function (on, d) { shut.visible = !on; if (sG) sG.visible = !on && d !== 99; near = on ? Math.max(0, Math.min(1, (13 - d) / 10)) : 0; } });
    else for (var ex = -6.6; ex <= 6.61; ex += 1.1) { var er = 4.6 * Math.sqrt(Math.max(0.05, 1 - ex * ex / (7.4 * 7.4))), ec = W(ex * S, -2.3 * S); this.phys.addCircleObstacle(ec[0], ec[1], Math.max(0.9, er * 0.92) * S, y - 1, y + 6 * S); }
    var d0 = W(FX * S, FZ * S); if (!IN) this.phys.addCircleObstacle(d0[0], d0[1], (FR + 0.25) * S, y - 1, y + 3 * S);
    var p1 = W(-3.6 * S, 2.4 * S); this.phys.addBoxObstacle(p1[0], p1[1], 5.0 * S, 3.4 * S, rot, y - 1, y + 0.6 * S + 1);
    var p2 = W(-1.7 * S, 4.75 * S); this.phys.addBoxObstacle(p2[0], p2[1], 5.1 * S, 2.4 * S, rot, y - 1, y + 1.2);
    var k0 = W(KX * S, KZ * S); this.phys.addCircleObstacle(k0[0], k0[1], 1.15 * S, y - 1, y + 2.2 * S);
    var dd = W(FX * S, (PZ + 0.5) * S + 2.6);
    return { door: dd, inside: !!IN };
  };

  /** 養生村・地學院：玻璃溫室圓頂殿（兩層白色拱廊、環繞陽台、正面門廊與蓮花旗）＋金頂小涼亭＋玻璃長廊溫室。
   *  中心在 (x, y, z)（配置單位），正面朝 rot 方向；回傳大門感應點。 */
  P.NS_GH = function () { return w.MFWorld && w.MFWorld.greenhouse; };
  P.wellnessHall = function (o) {
    var S = this.S, THREE = this.THREE, self = this, x = o.x * S, y = o.y * S, z = o.z * S, rot = o.rot || 0;
    var cs = Math.cos(rot), sn = Math.sin(rot), W = function (lx, lz) { return [x + lx * cs + lz * sn, z - lx * sn + lz * cs]; };
    var g = grp(this, x, y, z, rot); g.scale.setScalar(S);
    var GH = S > 1 && this.NS_GH(); var WK = S > 1 ? 3 : 1, winW = this.matRepeat("winWarm", 8 * WK, 1 * WK), winW2 = this.matRepeat("winWarm", 6 * WK, 1 * WK);
    var colG = new THREE.CylinderGeometry(0.13, 0.16, 1, 10), capG = new THREE.BoxGeometry(0.42, 0.12, 0.42), postG = new THREE.CylinderGeometry(0.035, 0.05, 0.32, 6);
    var ring = function (n, r, f) { for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2; f(Math.cos(a) * r, Math.sin(a) * r, a); } };
    var arches = function (n, r, yc, rad, tube) { ring(n, r, function (cx, cz, a) { var b = a + Math.PI / n; g.addM(new THREE.TorusGeometry(rad, tube, 6, 14, Math.PI), "stone", Math.cos(b) * r, yc, Math.sin(b) * r, 1, 1, 1, -b + Math.PI / 2); }); };
    // 台基
    g.addM(new THREE.CylinderGeometry(5.6, 5.8, 0.6, 64), "stoneDark", 0, -0.27, 0);
    // 一樓：內牆（暖光拱窗）＋外圈列柱拱廊
    g.addM(GH ? new THREE.CylinderGeometry(4.4, 4.4, 2.3, 48, 1, true, GH.gap, Math.PI * 2 - GH.gap * 2) : new THREE.CylinderGeometry(4.4, 4.4, 2.3, 48, 1, true), winW, 0, 1.15, 0);   // 溫室室內（world-greenhouse.js）開放時正面留門洞
    var slab = function (ro, h, ri) { return new THREE.LatheGeometry([[ri, -h / 2], [ro, -h / 2], [ro, h / 2], [ri, h / 2], [ri, -h / 2]].map(function (q) { return new THREE.Vector2(q[0], q[1]); }), 64); };   // 環形樓板：室內抬頭看得到圓頂
    ring(22, 5.0, function (cx, cz) { g.addM(colG, "stone", cx, 1.1, cz, 1, 2.2, 1); g.addM(capG, "stone", cx, 2.2, cz); });
    arches(22, 5.0, 1.75, 0.66, 0.08);
    g.addM(GH ? slab(5.35, 0.28, 3.98) : new THREE.CylinderGeometry(5.35, 5.35, 0.28, 64), "stone", 0, 2.4, 0);
    g.addM(new THREE.TorusGeometry(5.36, 0.06, 6, 72), "gold", 0, 2.3, 0, 1, 1, 1, 0, Math.PI / 2);
    // 二樓陽台欄杆
    ring(64, 5.15, function (cx, cz) { g.addM(postG, "stone", cx, 2.7, cz); });
    g.addM(new THREE.TorusGeometry(5.15, 0.05, 6, 72), "gold", 0, 2.87, 0, 1, 1, 1, 0, Math.PI / 2);
    // 二樓鼓座（暖光拱窗＋細柱）
    g.addM(new THREE.CylinderGeometry(3.95, 3.95, 1.7, 48, 1, true), winW2, 0, 3.4, 0);
    ring(18, 4.1, function (cx, cz) { g.addM(colG, "stone", cx, 3.4, cz, 0.8, 1.7, 0.8); });
    arches(18, 4.1, 3.75, 0.62, 0.06);
    g.addM(GH ? slab(4.3, 0.22, 3.9) : new THREE.CylinderGeometry(4.3, 4.3, 0.22, 64), "stone", 0, 4.32, 0);
    g.addM(new THREE.TorusGeometry(4.31, 0.06, 6, 72), "gold", 0, 4.43, 0, 1, 1, 1, 0, Math.PI / 2);
    // 玻璃溫室圓頂＋金色經緯肋＋頂部燈籠亭
    var DR = 3.95, DY = 4.43;
    var dome = g.addM(new THREE.SphereGeometry(DR, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), "glass", 0, DY, 0); dome.userData.batch = { cast: false };
    for (var k = 0; k < 12; k++) g.addM(new THREE.TorusGeometry(DR + 0.01, 0.035, 4, 24, Math.PI), "gold", 0, DY, 0, 1, 1, 1, k / 12 * Math.PI);
    [0.3, 0.58, 0.82].forEach(function (k2) { g.addM(new THREE.TorusGeometry(DR * Math.sqrt(1 - k2 * k2) + 0.01, 0.03, 4, 48), "gold", 0, DY + DR * k2, 0, 1, 1, 1, 0, Math.PI / 2); });
    g.addM(new THREE.CylinderGeometry(0.55, 0.6, 0.7, 16), "stone", 0, DY + DR + 0.25, 0);
    g.addM(new THREE.SphereGeometry(0.6, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), "goldRoof", 0, DY + DR + 0.6, 0);
    // 正面門廊（四柱、拱、山牆線腳）
    [-2.2, -1.2, 1.2, 2.2].forEach(function (cx) { g.addM(colG, "stone", cx, 1.1, 5.7, 1.2, 2.2, 1.2); g.addM(capG, "stone", cx, 2.2, 5.7, 1.1, 1, 1.1); });
    g.addM(new THREE.BoxGeometry(5.4, 0.36, 1.6), "stone", 0, 2.42, 5.25);
    g.addM(new THREE.BoxGeometry(5.5, 0.08, 1.7), "gold", 0, 2.25, 5.25);
    g.addM(new THREE.TorusGeometry(1.05, 0.09, 6, 18, Math.PI), "stone", 0, 1.25, 5.72);
    [-1.7, 1.7].forEach(function (cx) { g.addM(new THREE.TorusGeometry(0.42, 0.06, 6, 14, Math.PI), "stone", cx, 1.65, 5.72); });
    for (var pp = -2.6; pp <= 2.61; pp += 0.26) g.addM(postG, "stone", pp, 2.76, 5.98);
    g.addM(new THREE.BoxGeometry(5.4, 0.05, 0.08), "gold", 0, 2.93, 5.98);
    // 北側：金頂小涼亭（區域 +X）
    var tx = 6.9, tz = 0.6;
    g.addM(new THREE.CylinderGeometry(1.65, 1.75, 0.3, 32), "stoneDark", tx, -0.1, tz);
    ring(8, 1.3, function (cx, cz) { g.addM(colG, "stone", tx + cx, 1.15, tz + cz, 0.9, 2.3, 0.9); });
    arches(8, 1.3, 2.05, 0.48, 0.06);
    g.addM(new THREE.CylinderGeometry(1.5, 1.5, 0.25, 32), "stone", tx, 2.45, tz);
    g.addM(new THREE.SphereGeometry(1.4, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), "goldRoof", tx, 2.55, tz, 1, 0.9, 1);
    g.addM(new THREE.ConeGeometry(0.12, 0.7, 8), "gold", tx, 4.15, tz);
    // 南側：玻璃長廊溫室（區域 -X，筒形玻璃屋頂）
    var gx = -6.9, gz = -0.4, GL = 5.4, GR = 1.45;
    g.addM(new THREE.BoxGeometry(GR * 2 + 0.3, 0.3, GL + 0.3), "stoneDark", gx, -0.1, gz);
    for (var gi = 0; gi <= 6; gi++) { var lz = -GL / 2 + gi * GL / 6; [-1, 1].forEach(function (sd) { g.addM(colG, "stone", gx + sd * GR, 0.9, gz + lz, 0.8, 1.8, 0.8); }); g.addM(new THREE.TorusGeometry(GR, 0.04, 4, 20, Math.PI), "gold", gx, 1.8, gz + lz, 1, 1, 1, 0); }
    [-1, 1].forEach(function (sd) { g.addM(new THREE.BoxGeometry(0.16, 0.2, GL), "stone", gx + sd * GR, 1.85, gz); });
    var vault = g.addM(new THREE.CylinderGeometry(GR, GR, GL, 24, 1, true, -Math.PI / 2, Math.PI), "glass", gx, 1.8, gz, 1, 1, 1, 0, Math.PI / 2); vault.userData.batch = { cast: false };
    g.addM(new THREE.BoxGeometry(GR * 2 - 0.2, 1.7, 0.1), winW2, gx, 0.9, gz - GL / 2);
    this.batch.addObject(g);

    // 真人尺寸的大門、門前階梯、蓮花旗與燈柱（不跟著放大）
    var gH = grp(this, x, y, z, rot), fz = 6.0 * S + (S > 1 ? 0 : 0.3);
    gH.addM(new THREE.BoxGeometry(5.6, 0.2, 1.6), "stone", 0, 0.1, fz - 0.6);
    gH.addM(new THREE.TorusGeometry(2.3, 0.35, 8, 20, Math.PI), "stone", 0, 4.2, fz - 0.9);
    [-1, 1].forEach(function (sd) { gH.addM(new THREE.BoxGeometry(0.7, 4.2, 0.7), "stone", sd * 2.3, 2.1, fz - 0.9); });
    var doorM = new THREE.MeshBasicMaterial({ map: this.tex.portal("gold"), transparent: true }); this.glowables.push({ m: doorM, base: 1, kind: "basic" });
    if (!GH) gH.addM(new THREE.PlaneGeometry(3.9, 6.4), doorM, 0, 3.2, fz - 1.0);
    [-1, 1].forEach(function (sd) {
      gH.addM(new THREE.CylinderGeometry(0.12, 0.16, 9, 8), "gold", sd * 7.5, 4.5, fz + 3);
      gH.addM(new THREE.BoxGeometry(3.2, 0.12, 0.12), "gold", sd * 7.5, 8.3, fz + 3.05);
      gH.addM(new THREE.PlaneGeometry(2.9, 5.8), "bannerLotus", sd * 7.5, 5.2, fz + 3.1);
      gH.addM(new THREE.OctahedronGeometry(0.3, 0), "gold", sd * 7.5, 9.25, fz + 3, 1, 1.6, 1);
    });
    this.batch.addObject(gH);
    [-1, 1].forEach(function (sd) { var p = W(sd * 7.5, fz + 3); self.phys.addCircleObstacle(p[0], p[1], 0.3, y - 0.5, y + 9); [fz + 6, fz + 11].forEach(function (lz) { var q = W(sd * 4.5, lz); self.lamp(q[0], y, q[1]); self.glowSprite(q[0], y + 2.15, q[1], 1.8, "#ffe2a0", 0.55); }); });
    var dp = W(0, fz + 0.4); this.glowSprite(dp[0], y + 3, dp[1], 7, "#ffe2a0", 0.5);

    // 溫室裡的樹（透過玻璃看得到）、陽台上的花草、圓頂內的柔光
    var T = this.TS, inner = [[0, 0, 1.15], [1.9, 0.9, 0.8], [-1.7, 1.2, 0.75], [0.6, -2, 0.8], [-1.2, -1.6, 0.7]];
    if (!GH) inner.forEach(function (q, i) { var p = W(q[0] * S, q[1] * S); self.tree(p[0], y + DY * S, p[1], q[2] * T, i % 3 === 2 ? "pink" : "round", false, i > 0); });
    for (var gi2 = 0; gi2 < 4; gi2++) { var p2 = W(gx * S + (gi2 % 2 ? 0.5 : -0.5) * S, (gz - GL / 2 + 0.9 + gi2 * 1.2) * S); self.tree(p2[0], y, p2[1], 0.6 * T, gi2 % 2 ? "pink" : "round", false, true); }
    ring(14, 4.72, function (cx, cz, a) { if (Math.abs(Math.sin(a)) > 0.94 && Math.cos(a) < 0) return; var p = W(cx * S, cz * S); self.bush(p[0], y + 2.54 * S, p[1], 2.6 + (a % 1), a % 2 > 1 ? "leaf" : "leafDark"); });
    var cIn = W(0, 0); var sIn = this.glowSprite(cIn[0], y + (DY + 1.6) * S, cIn[1], 5 * S, "#d8ffe0", 0.35);
    this.anims.push(function (t) { sIn.material.opacity = 0.3 + Math.sin(t * 1.2) * 0.06; });
    var crys = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), this.mat("glowCyan")); var cq = W(0, 0); crys.position.set(cq[0], y + (DY + DR + 1.35) * S, cq[1]); crys.scale.set(0.28 * S, 0.5 * S, 0.28 * S); this.live.add(crys);
    this.glowSprite(cq[0], y + (DY + DR + 1.35) * S, cq[1], 2.4 * S, "#9fe9ff", 0.55);
    this.anims.push(function (t) { crys.rotation.y = t * 0.7; });
    var lr = W(0, 0); this.runeRing(lr[0], y + 2.62 * S, lr[1], 5.38 * S, 0.12 * S, "#c9ffb0", 0.06, false, 12 * WK);
    // 碰撞：照實際外形（牆在 4.4，列柱、門柱各自一根），柱廊走道、涼亭、長廊都走得進去
    var ph = this.phys, post = function (lx, lz, r2, h) { var p = W(lx * S, lz * S); ph.addCircleObstacle(p[0], p[1], r2 * S, y - 1, y + h * S); };
    if (GH) GH.mount(this, { x: x, y: y, z: z, rot: rot });
    // 地圖建造期間先用整塊範圍佔位（石頭、花草、樹不會長到走道上），全部蓋好後才換成逐柱碰撞
    var hold = [], nC = ph.circles.length, nB = ph.boxes.length, tc = W(tx * S, tz * S), pc = W(0, 5.3 * S), gm2 = W(gx * S, gz * S);
    ph.addCircleObstacle(x, z, 5.6 * S, y - 1, y + 9 * S); ph.addCircleObstacle(tc[0], tc[1], 1.75 * S, y - 1, y + 4 * S);
    ph.addBoxObstacle(pc[0], pc[1], 5.6 * S, 1.6 * S, rot, y - 1, y + 3 * S); ph.addBoxObstacle(gm2[0], gm2[1], (GR * 2 + 0.3) * S, (GL + 0.3) * S, rot, y - 1, y + 3.3 * S);
    hold = ph.circles.slice(nC).concat(ph.boxes.slice(nB));
    var solids = function () {
      ph.circles = ph.circles.filter(function (q) { return hold.indexOf(q) < 0; }); ph.boxes = ph.boxes.filter(function (q) { return hold.indexOf(q) < 0; });
      if (!GH) post(0, 0, 4.42, 9);
      ring(22, 5.0, function (cx, cz) { post(cx, cz, 0.16, 2.2); });
      [-2.2, -1.2, 1.2, 2.2].forEach(function (cx) { post(cx, 5.7, 0.19, 2.2); });
      [-1, 1].forEach(function (sd) { var p = W(sd * 2.3, fz - 0.9); ph.addBoxObstacle(p[0], p[1], 0.8, 0.8, rot, y - 1, y + 4.2); });
      ring(8, 1.3, function (cx, cz) { post(tx + cx, tz + cz, 0.15, 2.3); });
      for (var gk = 0; gk <= 6; gk++) [-1, 1].forEach(function (sd) { post(gx + sd * GR, gz - GL / 2 + gk * GL / 6, 0.13, 1.8); });
      for (gk = 0; gk < 4; gk++) post(gx + (gk % 2 ? 0.5 : -0.5), gz - GL / 2 + 0.9 + gk * 1.2, 0.08, 1);
      var gc = W(gx * S, (gz - GL / 2) * S); ph.addBoxObstacle(gc[0], gc[1], GR * 2 * S, 1.4, rot, y - 1, y + 3.3 * S);
    };
    if (S > 1 && ph.later) ph.later(solids); else solids();
    var dd = W(0, 6.1 * S + 2.6);
    return { door: dd, open: !!GH };
  };

  /** 蓮花倒影池：大水池（真人高度的池邊）＋中央發光蓮花雕塑＋噴泉水柱＋水上蓮花燈＋池邊燈柱 */
  P.lotusPool = function (o) {
    var S = this.S, THREE = this.THREE, self = this, x = o.x * S, y = o.y * S, z = o.z * S, R = o.r * S, K = S > 1 ? S * 0.32 : 1, simple = !!o.simple;   // simple：沒有中央蓮花與噴泉
    // 池邊（空心環：外牆、內牆、頂面）＋深色池底＋水面
    this.put(new THREE.CylinderGeometry(R + 1.4, R + 1.4, 0.6, 96, 1, true), "stone", x, y + 0.3, z, 0, 1, 1, 1, { cast: false });
    this.put(new THREE.CylinderGeometry(R, R, 0.6, 96, 1, true), "stone", x, y + 0.3, z, 0, 1, 1, 1, { cast: false });
    var top = new THREE.RingGeometry(R, R + 1.4, 96, 1); top.rotateX(-Math.PI / 2); this.put(top, "stone", x, y + 0.6, z, 0, 1, 1, 1, { cast: false });
    this.put(this.geo("disc96", function () { var g = new THREE.CircleGeometry(1, 96); g.rotateX(-Math.PI / 2); return g; }), "stoneDark", x, y + 0.06, z, 0, R, 1, R, { cast: false });
    this.put(this.geo("disc96", function () { var g = new THREE.CircleGeometry(1, 96); g.rotateX(-Math.PI / 2); return g; }), "water", x, y + 0.45, z, 0, R, 1, R, { cast: false });
    this.put(new THREE.TorusGeometry(R + 0.6, 0.08, 6, 120), "gold", x, y + 0.62, z, 0, 1, 1, 1, { cast: false }, Math.PI / 2);
    var petal = this.geo("petal", function () { return new THREE.SphereGeometry(1, 10, 6); }), core = null, jets = [];
    if (!simple) {
    // 中央蓮花（三層花瓣，往外打開）
    this.cyl("stone", x, y + 0.6 * K, z, 0.55 * K, 0.85 * K, 1.0 * K, 24);
    [[12, 0.85, 1.25, -1.05, "glowGold"], [10, 0.6, 1.4, -0.7, "flower"], [8, 0.35, 1.55, -0.35, "glowGold"]].forEach(function (L, li) {
      for (var i = 0; i < L[0]; i++) { var a = (i + li * 0.5) / L[0] * Math.PI * 2; self.put(petal, L[4], x + Math.cos(a) * L[1] * K, y + L[2] * K, z + Math.sin(a) * L[1] * K, -a + Math.PI / 2, 0.3 * K, 0.12 * K, 0.72 * K, { cast: false }, L[3]); }
    });
    core = this.glowSprite(x, y + 1.7 * K, z, 4.5 * K, "#fff0c0", 0.75);
    this.light(x, y + 2 * K, z, "#ffe6b0", 1.6, R * 2.2);
    }
    // 噴泉水柱（向外的拋物線）
    if (!this.low && !simple) for (var j = 0; j < 12; j++) { var s = new THREE.Sprite(this.spriteMat("jet", "#e9fbff", 0.7, null, true)); s.scale.set(0.9 * K * 0.5, 0.9 * K * 0.5, 1); this.live.add(s); jets.push({ s: s, a: j / 12 * Math.PI * 2, k: (j % 4) / 4 }); }
    // 水上漂浮的蓮花燈＋池邊燈柱
    var lamps = [];
    for (var f = 0; f < (simple ? 7 : 10); f++) { var fa = f / 10 * Math.PI * 2 + 0.3, fr = R * (0.55 + (f % 2) * 0.2), fx = x + Math.cos(fa) * fr, fz = z + Math.sin(fa) * fr;
      for (var q = 0; q < 6; q++) { var qa = q / 6 * Math.PI * 2; this.put(petal, f % 3 ? "glowPink" : "glowGold", fx + Math.cos(qa) * 0.35, y + 0.55, fz + Math.sin(qa) * 0.35, -qa + Math.PI / 2, 0.16, 0.08, 0.38, { cast: false }, -0.8); }
      lamps.push(this.glowSprite(fx, y + 0.75, fz, 2.2, f % 3 ? "#ffd4e6" : "#ffe9b0", 0.6)); }
    var nL = simple ? 0 : 12;
    for (var p = 0; p < nL; p++) { var pa = p / nL * Math.PI * 2 + Math.PI / 12, lx = x + Math.cos(pa) * (R + 2.4), lz = z + Math.sin(pa) * (R + 2.4); this.lamp(lx, y, lz); this.phys.addCircleObstacle(lx, lz, 0.22, y - 0.5, y + 2.4); }
    this.anims.push(function (t) {
      if (core) core.material.opacity = 0.65 + Math.sin(t * 1.8) * 0.12;
      jets.forEach(function (jj) { var u = (t * 0.45 + jj.k) % 1, d = (0.9 + u * 3.2) * K; jj.s.position.set(x + Math.cos(jj.a) * d, y + (1.6 + Math.sin(u * Math.PI) * 1.8 - u * 1.4) * K, z + Math.sin(jj.a) * d); jj.s.material.opacity = 0.7 * (1 - u); });
      lamps.forEach(function (s, i) { s.position.y = y + 0.75 + Math.sin(t * 0.9 + i) * 0.06; });
    });
    this.phys.addCircleObstacle(x, z, R + 1.0, y - 0.5, y + 1.2);
  };

  /** 蓮花水池 */
  P.lotusFountain = function (o) {
    var S = this.S, THREE = this.THREE, x = o.x * S, y = o.y * S, z = o.z * S, r = o.r || 2.2, H = S > 1 ? 1 : S;   // 水池邊高度維持真人尺寸
    this.cyl("stone", x, y + 0.3 * H, z, (r + 0.25) * S, (r + 0.35) * S, 0.6 * H, 48);
    this.put(this.geo("disc48", function () { var g = new THREE.CircleGeometry(1, 48); g.rotateX(-Math.PI / 2); return g; }), "water", x, y + 0.55 * H, z, 0, r * S, 1, r * S, { cast: false });
    var petal = this.geo("petal", function () { return new THREE.SphereGeometry(1, 10, 6); });
    var K = S > 1 ? S * 0.35 : S;                                                   // 蓮花雕塑：大地圖不用放到 10 倍
    this.cyl("stone", x, y + 0.3 * K, z, 0.5 * K, 0.7 * K, 0.6 * K, 16);
    for (var i = 0; i < 10; i++) { var a = i / 10 * Math.PI * 2; this.put(petal, i % 2 ? "glowPink" : "glowGold", x + Math.cos(a) * 0.55 * K, y + 1.0 * K, z + Math.sin(a) * 0.55 * K, -a + Math.PI / 2, 0.28 * K, 0.14 * K, 0.75 * K, { cast: false }, -0.7); }
    var g = this.glowSprite(x, y + 1.2 * K, z, 4 * K, "#ffe6b0", 0.6);
    this.anims.push(function (t) { g.material.opacity = 0.5 + Math.sin(t * 2.1) * 0.12; });
    this.phys.addCircleObstacle(x, z, (r + 0.35) * S, y - 0.5, y + 0.75 * H + (S > 1 ? 10 : 0));
  };

  /** 冥想中的光之人形（智慧村圓頂內） */
  P.meditator = function (o) {
    var S = this.S, THREE = this.THREE, x = o.x * S, y = o.y * S, z = o.z * S;
    this.cyl("gold", x, y + 0.15 * S, z, 1.1 * S, 1.2 * S, 0.3 * S, 24);
    this.put(this.geo("cone10", function () { return new THREE.ConeGeometry(1, 1, 10); }), "glowCyan", x, y + 0.85 * S, z, 0, 0.75 * S, 1.1 * S, 0.6 * S, { cast: false });
    this.put(this.geo("head", function () { return new THREE.SphereGeometry(0.3, 12, 8); }), "glowCyan", x, y + 1.65 * S, z, 0, S, S, S, { cast: false });
    this.put(this.geo("legs", function () { return new THREE.CylinderGeometry(0.22, 0.22, 1.4, 8); }), "glowCyan", x, y + 0.42 * S, z, 0, S, S, S, { cast: false }, 0, Math.PI / 2);
    var s = this.glowSprite(x, y + 1.3 * S, z, 4.5 * S, "#8fe8ff", 0.6);
    this.anims.push(function (t) { s.scale.setScalar((4.2 + Math.sin(t * 1.2) * 0.4) * S); });
  };

  /** 漂浮的徽章（學院標誌，慢慢旋轉） */
  P.floatEmblem = function (x, y, z, kind, color, size) {
    var S = this.S; x *= S; y *= S; z *= S; size *= S;
    var THREE = this.THREE, m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: this.tex.emblem(kind, color), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    m.position.set(x, y, z); this.live.add(m);
    var g = this.glowSprite(x, y, z, size * 1.6, color, 0.4);
    this.anims.push(function (t) { m.rotation.y = t * 0.5; m.position.y = y + Math.sin(t * 0.9) * 0.3 * S; g.position.y = m.position.y; });
    return m;
  };

  /** 在浮島上隨機種樹（避開通道、建築、入口動線） */
  P.scatter = function (o) {
    var S = this.S, T = this.TS, r = rng(o.seed || 5), n = 0, tries = 0, ph = this.phys, self = this;
    if (S > 1) o = Object.assign({}, o, { count: Math.round(o.count * Math.min(1, S * S / 100 * 1.4) * (this.q === "high" || this.q === "ultra" ? 1 : this.phone ? 0.45 : this.low ? 0.35 : 0.65)) });   // 數量依面積（比例 10 為基準）   // 大地圖：依畫質調整樹木數量
    o = Object.assign({}, o, { x: o.x * S, z: o.z * S, y: o.y * S, rMin: (o.rMin || 0) * S, rMax: o.rMax * S, pad: (o.pad || 1.2) * (T > 1 ? T * 0.7 : 1),
      keep: (o.keep || []).map(function (k) { return [k[0] * S, k[1] * S, k[2] == null ? null : k[2] * S, k[3] == null ? null : k[3] * S, (k[4] || 2.6) * (S > 1 ? S * 0.45 : 1)]; }) });
    while (n < o.count && tries++ < o.count * 40) {
      var a = r() * Math.PI * 2, d = (o.rMin || 0) + Math.sqrt(r()) * (o.rMax - (o.rMin || 0)), x = o.x + Math.cos(a) * d * (o.sx || 1), z = o.z + Math.sin(a) * d * (o.sz || 1);
      if (o.avoidWalk && ph.covered(x, z, o.owner || null, o.pad || 1.2)) continue;
      if (!o.avoidWalk && ph.regions.some(function (g) { return g !== o.owner && g.type !== "circle" && ph.heightIn(g, x, z, -(o.pad || 1.4)) != null; })) continue;
      if (ph.blocked(x, z, null, o.pad || 1.2)) continue;
      if ((o.keep || []).some(function (k) { return NS.util.segDist(x, z, k[0], k[1], k[2] == null ? k[0] : k[2], k[3] == null ? k[1] : k[3]).d < (k[4] || 2.6); })) continue;
      var kind = o.kinds[(r() * o.kinds.length) | 0], s = (o.sMin || 0.9) + r() * ((o.sMax || 1.4) - (o.sMin || 0.9));
      if (kind === "bush") self.bush(x, o.y, z, s * 0.7 * Math.max(1, T * 0.6), r() < 0.5 ? "leafDark" : "leaf");
      else if (kind === "flowers") self.flowerBed(x, o.y, z, s * 0.8 * Math.max(1, T * 0.5), o.flower || "pink");
      else if (kind === "liteRound" || kind === "litePink") self.tree(x, o.y, z, s * 0.9 * T, kind === "litePink" ? "pink" : "round", o.solid, true);
      else self.tree(x, o.y, z, s * T, kind, o.solid);
      n++;
    }
    return n;
  };
})(window);
