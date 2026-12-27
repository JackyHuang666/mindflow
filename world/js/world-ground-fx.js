/*!
 * MFWorld Ground FX — 戶外草皮與鋪面（主廣場示意，使用者確認後推到五個村莊），2026-12-26
 *   c.fxLawn()：寫實草皮材質。世界座標、兩種比例與方向混合、大塊深淺變化，不會出現一條一條的重複紋；同世界樹浮島的草色。
 *   c.fxPave({ x, z, bands })：圓形廣場鋪面；c.fxDeckMat(clip)＋c.fxRibbon(pts, 寬)：步道與橋面。石材與用途見 fxStone 的說明。
 *   c.plazaGround({ x, z, R 廣場半徑, isle:{ x, z, rx, rz, y }, slope 坡長 })：廣場四周的草地。從廣場邊緣緩緩降到島面，可以走下去；台階、平台、步道底下補碰撞，不會走進結構裡。
 *   樹皮模組的雜訊函式 NS.treeBark 只借用 tbN（不貼圖）。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld; if (!NS || !NS.Ctx || !NS.treeBark) return; var P = NS.Ctx.prototype;
  var ss = function (a, b, x) { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  var LIN = "\nvec3 fxT(sampler2D t, vec2 u) { return pow(texture2D(t, u).rgb, vec3(2.2)); }\nvec2 fxH(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }";

  /* ---------------- 石縫光帶（夜間照明） ----------------
   *  嵌在淺色石條中央的細光帶：白天是淡金色鑲嵌線、不發光；黃昏半亮，夜晚全亮並照亮兩側石板與草地。全部在材質裡算，不加燈、不加貼圖。
   *  鋪面程式把 gDL 設成「離光帶中心幾公尺」、gAl 設成「沿光帶幾公尺」（光往 gAl 變大的方向流動）。顏色：NS.GLOW */
  NS.GLOW = { road: [1.0, 0.66, 0.30], water: [0.08, 0.46, 1.0], earth: [0.12, 0.92, 0.26], wind: [0.50, 0.20, 1.0], fire: [1.0, 0.30, 0.07], light: [1.0, 0.84, 0.56] };   // 道路暖金；圓環：水藍、地綠、風紫、火橘、光金白
  var GLF = "\nuniform float uGl, uGt; uniform vec3 uGc; float gDL = 99.0, gAl = 0.0;\nfloat glFlow(float s) { float w = 0.5 + 0.5 * sin((s - uGt * 2.6) * 0.349); return 0.78 + 0.42 * w * w * w; }\nfloat glHalo(float d) { return 0.95 * exp(-d * d / 1.3) + 0.30 * exp(-d / 3.2); }";
  P.fxGlowU = function (col) {
    var c = this, G = this._fxGlow; if (!G) { G = this._fxGlow = { l: { value: 0 }, t: { value: 0 } }; (this.todHooks || (this.todHooks = [])).push(function (T) { G.l.value = T ? Math.min(1, Math.max(T.night || 0, (T.dusk || 0) * 0.55)) : 0; }); this.anims.push(function (t) { G.t.value = t; }); }
    return { uGl: G.l, uGt: G.t, uGc: { value: new c.THREE.Vector3().fromArray(col) } };
  };

  /** o.glow：{ col, r 圓環光帶半徑, seg:[[x0, z0, x1, z1, 半寬]…最多 2 段引道] } 光帶照到草地上的光｜o.vc：吃頂點色（河岸濕土）；o.edge：[x, z, r] 圓形鋪面，交界鋪苔土（省略＝主廣場） */
  P.fxLawn = function (o) {
    o = o || {}; var KEY = "fxLawn" + (o.vc ? "V" : "") + (o.edge ? o.edge.map(Math.round).join("_") : "") + (o.glow ? "G" : ""); if (this.mats[KEY]) return this.mats[KEY]; var c = this, THREE = this.THREE, TB = NS.treeBark(this.low || this.phone);
    var m = new THREE.MeshStandardMaterial({ normalMap: this.realTex("grass_nor_1k.jpg", 0, 1, 1), normalScale: new THREE.Vector2(0.5, 0.5), roughness: 1, envMapIntensity: 0.35 }), gd = { value: this.realTex("grass_diff_1k.jpg", 1, 1, 1) }, mg = { value: this.realTex("moss_ground_diff_512.jpg", 1, 1, 1) }, eg = { value: o.edge ? new THREE.Vector3(o.edge[0], o.edge[1], o.edge[2]) : this._fxEdge || (this._fxEdge = new THREE.Vector3(0, 0, -99)) };   // _fxEdge：廣場圓心與半徑，交界鋪苔土
    var gu = null, gf = "", ge = ""; if (o.glow) { gu = this.fxGlowU(o.glow.col); var sg = (o.glow.seg || []).slice(0, 2); while (sg.length < 2) sg.push([0, 0, 0.01, 0, -1]); gu.uSg = { value: sg.map(function (q) { return new THREE.Vector4(q[0], q[1], q[2], q[3]); }) }; gu.uSh = { value: new THREE.Vector2(sg[0][4], sg[1][4]) }; gu.uSr = { value: new THREE.Vector3(o.edge[0], o.edge[1], o.glow.r) };
      gf = GLF + " uniform vec4 uSg[2]; uniform vec2 uSh; uniform vec3 uSr;\nfloat glSeg(vec4 g, float h, vec2 p) { if (h < 0.0) return 99.0; vec2 a = p - g.xy, b = g.zw - g.xy; return abs(length(a - b * clamp(dot(a, b) / dot(b, b), 0.0, 1.0)) - h); }";
      ge = "\n{ float d = min(abs(distance(vFx.xz, uSr.xy) - uSr.z), min(glSeg(uSg[0], uSh.x, vFx.xz), glSeg(uSg[1], uSh.y, vFx.xz))); if (d < 16.0) totalEmissiveRadiance += diffuseColor.rgb * uGc * glHalo(d) * uGl * 1.5; }"; }
    m.onBeforeCompile = function (sh) { if (gu) Object.assign(sh.uniforms, gu); sh.uniforms.uGd = gd; sh.uniforms.uMg = mg; sh.uniforms.uEg = eg; sh.uniforms.uTN = NS.treeNight; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vFx;").replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvFx = (modelMatrix * vec4(transformed, 1.0)).xyz; vUv = vFx.xz / 2.7;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vFx; uniform sampler2D uGd, uMg; uniform vec3 uEg;" + TB.fn + LIN + gf).replace("#include <color_fragment>", "#include <color_fragment>\nvec2 q = vFx.xz; float a = tbN(vec3(q * 0.045, 3.0)), b = tbN(vec3(q * 0.21, 9.0)); vec3 g = mix(fxT(uGd, q / 2.7), fxT(uGd, q.yx / 7.3 + 0.37), 0.35 + 0.3 * b); float l = dot(g, vec3(0.3, 0.6, 0.1)); vec3 t = mix(vec3(0.085, 0.150, 0.030), vec3(0.170, 0.205, 0.050), a); t = mix(t, vec3(0.110, 0.185, 0.045), b * 0.6); diffuseColor.rgb = t * (0.42 + 4.3 * l) * vec3(0.92, 0.96, 1.0); float ed = distance(q, uEg.xy) - uEg.z; if (uEg.z > 0.0 && ed < 3.2) { float w = 1.0 - smoothstep(0.25, 1.9, ed + 1.5 * (b - 0.5) + 0.7 * (tbN(vec3(q * 1.7, 5.0)) - 0.5)); diffuseColor.rgb = mix(diffuseColor.rgb, fxT(uMg, q / 2.4) * vec3(0.62, 0.98, 0.80), w * 0.85); }" + (o.vc ? "\ndiffuseColor.rgb *= vColor;" : ""))
        .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.directSpecular *= 0.15;").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uTN * vec3(0.10, 0.15, 0.26);" + ge); };
    m.customProgramCacheKey = function () { return "fxLawn" + (o.vc ? "V" : "") + (o.glow ? "G" : ""); }; m.vertexColors = !!o.vc; m.userData.noEnhance = true; return (this.mats[KEY] = m);
  };

  /* ---------------- 石材（使用者提供的 ambientCG 材質球） ----------------
   *  fxAsh：灰米色方石（主磚）｜fxSet：深灰小方石（收邊、轉彎、分隔帶）｜fxSlab：石灰華大板（重點）｜fxStrip：淺色石條
   *  全部用「公尺座標 p」鋪：x 橫向、y 前進方向；gT、gB 是這兩個方向在世界中的方向（算凹凸用）。取樣自帶導數，換材質、換磚的交界不會出現細線。 */
  P.fxStone = function () {
    if (this._fxStone) return this._fxStone; var hq = !(this.low || this.phone), self = this, T = function (n, s) { return { value: self.realTex(n, s, 1, 1) }; };
    var U = { uTv: T("travertine001_diff_1k.jpg", 1), uAs: T("pave_ashlar_diff_1k.jpg", 1), uSe: T("pave_setts_diff_1k.jpg", 1) }; if (hq) { U.uTvN = T("travertine001_nor_1k.jpg", 0); U.uAsN = T("pave_ashlar_nr_1k.jpg", 0); U.uSeN = T("pave_setts_nr_1k.jpg", 0); }
    var fn = "\nuniform sampler2D uTv, uAs, uSe" + (hq ? ", uTvN, uAsN, uSeN" : "") + ";\nvec3 gC, gN; float gR; vec2 gX, gY;" +
      "\n#if __VERSION__ >= 300\n#define FXG(t, u, k) textureGrad(t, u, gX * (k), gY * (k))\n#else\n#define FXG(t, u, k) texture2D(t, u)\n#endif" +
      "\nvec3 fxL(vec3 c) { return pow(c, vec3(2.2)); }" +
      "\nvoid fxAsh(vec2 p) { vec2 k = vec2(1.0 / 4.2); gC = fxL(FXG(uAs, p * k, k).rgb) * vec3(1.42, 1.56, 1.84);" + (hq ? " vec3 n = FXG(uAsN, p * k, k).rgb; gN = vec3((n.xy * 2.0 - 1.0) * 1.1, 1.0); gR = 0.25 + 0.72 * n.z;" : " gN = vec3(0.0, 0.0, 1.0); gR = 0.8;") + " gC *= 0.90 + 0.22 * tbN(vec3(p * 0.16, 4.0)); }" +
      "\nvoid fxSet(vec2 p) { vec2 k = vec2(1.0 / 3.6, 1.0 / 1.8); gC = fxL(FXG(uSe, p * k, k).rgb) * vec3(0.62, 0.70, 0.88);" + (hq ? " vec3 n = FXG(uSeN, p * k, k).rgb; gN = vec3((n.xy * 2.0 - 1.0) * 1.3, 1.0); gR = 0.25 + 0.72 * n.z;" : " gN = vec3(0.0, 0.0, 1.0); gR = 0.85;") + " }" +
      // 石灰華大板：錯縫鋪，每塊取石材不同位置與深淺；磚縫 1.2 公分、倒角
      "\nvoid fxSlab(vec2 p, vec2 sz, float per) { float row = floor(p.y / sz.y), fy = p.y - row * sz.y, x = p.x + sz.x * 0.5 * mod(row, 2.0), col = floor(x / sz.x), fx = x - col * sz.x; vec2 id = vec2(per > 0.0 ? mod(col, per) : col, row), h = fxH(id + 13.0); vec2 k = vec2(1.0 / 2.6), u = vec2(fx, fy) * k; if (h.x > 0.5) u = -u; u += h * 7.0; gC = fxL(FXG(uTv, u, k).rgb) * vec3(1.36, 1.50, 1.76) * (0.86 + 0.28 * h.y);" + (hq ? " vec3 n = FXG(uTvN, u, k).rgb; gN = vec3((n.xy * 2.0 - 1.0) * (h.x > 0.5 ? -0.7 : 0.7), 1.0);" : " gN = vec3(0.0, 0.0, 1.0);") + " gR = 0.34 + 0.16 * tbN(vec3(p * 0.8, 6.0)); float e = min(min(fx, sz.x - fx), min(fy, sz.y - fy)), px = length(gX) + length(gY), g = (1.0 - smoothstep(0.007, 0.016 + px * 0.7, e)) * (1.0 - smoothstep(0.10, 0.5, px)); vec2 bv = vec2(smoothstep(0.035, 0.0, fx) - smoothstep(0.035, 0.0, sz.x - fx), smoothstep(0.035, 0.0, fy) - smoothstep(0.035, 0.0, sz.y - fy)); gN.xy -= bv * 0.55 * (1.0 - smoothstep(0.02, 0.10, px)); gC = mix(gC, vec3(0.10, 0.085, 0.066), g * 0.8); gR = mix(gR, 0.95, g); }" +
      // 淺色石條：分開兩種石材的收邊線（寬約 0.25 公尺，每 1.2 公尺一塊）
      "\nvoid fxStrip(vec2 p, float along, float d, float hw) { float c = floor(along / 1.2), f = along - c * 1.2, px = length(gX) + length(gY); gC = fxL(FXG(uTv, vec2(along, d) * 0.3 + fxH(vec2(c, 2.0)), vec2(0.3)).rgb) * vec3(1.75, 1.72, 1.66); gC = mix(gC, vec3(0.60, 0.60, 0.58), 0.45); gN = vec3(0.0, 0.0, 1.0); gR = 0.5; float g = (1.0 - smoothstep(0.006, 0.016 + px * 0.7, min(min(f, 1.2 - f), hw - abs(d)))) * (1.0 - smoothstep(0.08, 0.4, px)); gC = mix(gC, vec3(0.10, 0.085, 0.066), g * 0.75); }";
    // 把 gC、gN、gR 接進標準材質；body＝決定每個位置鋪哪一種石材的程式，要設好 gT、gB
    //  loc：各村專屬石材 { d, n 貼圖, per:[寬, 高] 公尺, tint, sat 飽和度 }，鋪面裡用 "loc" 圈
    var mat = function (key, vary, varyV, body, loc, glow) {
      var UL = {}, fl = ""; if (loc) { UL.uLo = T(loc.d, 1); if (hq) UL.uLoN = T(loc.n, 0); UL.uLp = { value: new self.THREE.Vector2(1 / loc.per[0], 1 / loc.per[1]) }; UL.uLt = { value: new self.THREE.Vector3().fromArray(loc.tint) }; UL.uLs = { value: loc.sat == null ? 1 : loc.sat };
        fl = "\nuniform sampler2D uLo" + (hq ? ", uLoN" : "") + "; uniform vec2 uLp; uniform vec3 uLt; uniform float uLs;\nvoid fxLoc(vec2 p) { gC = fxL(FXG(uLo, p * uLp, uLp).rgb); gC = mix(vec3(dot(gC, vec3(0.35, 0.45, 0.20))), gC, uLs) * uLt;" + (hq ? " vec3 n = FXG(uLoN, p * uLp, uLp).rgb; gN = vec3((n.xy * 2.0 - 1.0) * 1.1, 1.0); gR = 0.25 + 0.72 * n.z;" : " gN = vec3(0.0, 0.0, 1.0); gR = 0.82;") + " gC *= 0.88 + 0.26 * tbN(vec3(p * 0.16, 4.0)); }"; }
      var gc = "", ge = ""; if (glow) { Object.assign(UL, self.fxGlowU(glow)); fl += GLF;
        gc = "\nfloat gpx = length(vec2(length(gX), length(gY))), gco = (1.0 - smoothstep(0.050, 0.062 + gpx, gDL)) * min(1.0, 0.11 / max(gpx, 0.11) * 1.6); gC = mix(gC, vec3(0.62, 0.45, 0.20), gco * 0.85); gR = mix(gR, 0.32, gco); gN = mix(gN, vec3(0.0, 0.0, 1.0), gco);";
        ge = "\nif (gDL < 16.0) totalEmissiveRadiance += uGc * uGl * glFlow(gAl) * (gco * 1.35 + diffuseColor.rgb * glHalo(gDL) * 1.5);"; }
      var m = new self.THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.42 });
      m.onBeforeCompile = function (sh) { Object.assign(sh.uniforms, U, UL); sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vFx;" + vary[0]).replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvFx = (modelMatrix * vec4(transformed, 1.0)).xyz;" + varyV);
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vFx;" + vary[1] + NS.treeBark(!hq).fn + LIN + fn + fl).replace("#include <color_fragment>", "#include <color_fragment>\nvec3 gT, gB;" + body + gc + "\nfloat wr = tbN(vec3(vFx.xz * 0.09, 2.0)) * 0.6 + tbN(vec3(vFx.xz * 0.55, 7.0)) * 0.4; diffuseColor.rgb = gC * (0.90 + 0.18 * wr);")
          .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>" + ge)
          .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(gR + 0.10 * (wr - 0.5), 0.05, 1.0);")
          .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n{ float nf = 1.0 - smoothstep(14.0, 60.0, length(vViewPosition)); vec3 tv = normalize((viewMatrix * vec4(gT, 0.0)).xyz), bv = normalize((viewMatrix * vec4(gB, 0.0)).xyz); normal = normalize(normal + (tv * gN.x + bv * gN.y) * nf); }"); if (/^fx(Wall|Step)/.test(key)) sh.fragmentShader = sh.fragmentShader.replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= vec3(2.7, 2.45, 2.1);"); };   // 牆面、台階立面常在背光處：補環境光，和殿堂的暖色一致
      m.customProgramCacheKey = function () { return "fxStone" + key + hq + !!loc + !!glow; }; m.userData.noEnhance = true; if (/^fx(Wall|Step)/.test(key)) m.envMapIntensity = 1; return m;
    };
    return (this._fxStone = { mat: mat });
  };

  /** 圓形廣場鋪面：o = { x, z, slab:[內, 外], set:[[內, 外]…], ash:[內, 外], spokes } 半徑由小到大：石灰華大板 → 小方石環 → 灰米方石（放射石條）→ 小方石外圈；磚跟著圓弧排，每一圈塊數是整數，接頭看不出來 */
  P.fxPave = function (o) {
    var f = function (v) { return v.toFixed(3); }, B = o.bands, body = "\nvec2 q = vFx.xz - vec2(" + f(o.x) + ", " + f(o.z) + "); float r = length(q), th = atan(q.y, q.x), a = th / 6.28318 + 0.5; vec2 er = q / max(r, 0.01), et = vec2(-er.y, er.x); vec2 dx = dFdx(q), dy = dFdy(q); gX = vec2(dot(dx, et), dot(dx, er)); gY = vec2(dot(dy, et), dot(dy, er)); gT = vec3(et.x, 0.0, et.y); gB = vec3(er.x, 0.0, er.y);";
    B.forEach(function (b, i) { var rc = (b[1] + b[2]) / 2, C = 6.28318 * rc, n;   // [種類, 內, 外]
      body += (i ? " else " : "\n") + (i < B.length - 1 ? "if (r < " + f(b[2]) + ") " : "") + "{ ";
      if (b[0] === "slab") { n = Math.round(C / 1.9); var nr = Math.max(1, Math.round((b[2] - b[1]) / 0.95)); body += "float rr = r - " + f(b[1]) + ", rh = " + f((b[2] - b[1]) / nr) + ", rw = floor(rr / rh), nc = floor(6.28318 * (" + f(b[1]) + " + (rw + 0.5) * rh) / 1.9 + 0.5), w = 6.28318 * r / nc; float ax = a * nc * w; fxSlab(vec2(ax, rr), vec2(w, rh), nc);"; }
      if (b[0] === "ash" || b[0] === "loc") { var pw = b[0] === "loc" ? o.loc.per[0] : 4.2; n = Math.round(C / pw); body += (b[0] === "loc" ? "fxLoc" : "fxAsh") + "(vec2(a * " + n + ".0 * " + f(pw) + ", (r - " + f(b[1]) + ")" + (b[0] === "loc" ? "" : " * " + f(Math.round((b[2] - b[1]) / 4.2) * 4.2 / (b[2] - b[1]))) + ")); "; if (o.spokes) body += "float sp = (fract(a * " + o.spokes + ".0 + 0.5) - 0.5) * 6.28318 * r / " + o.spokes + ".0; if (abs(sp) < 0.62) { if (abs(sp) < 0.40) fxSet(vec2(r, sp + 0.9)); else fxStrip(vec2(0.0), r, abs(sp) - 0.51, 0.11); }"; }
      if (b[0] === "set") { n = Math.round(C / 3.6); body += "fxSet(vec2(a * " + n + ".0 * 3.6, r - " + f(b[1]) + "));"; }
      if (b[0] === "strip") { body += "fxStrip(vec2(0.0), a * " + f(Math.round(C / 1.2) * 1.2) + ", r - " + f(rc) + ", " + f((b[2] - b[1]) / 2) + ");"; }
      body += " }"; });
    if (o.glow) body += "\ngDL = " + o.glow.r.reduce(function (e, v) { return "min(" + e + ", abs(r - " + f(v) + "))"; }, "99.0") + "; gAl = a * " + f(Math.round(6.28318 * o.glow.r[0] / 18) * 18) + ";";
    return this.fxStone().mat("P" + JSON.stringify(o).replace(/[^0-9a-z]/g, "_"), ["", ""], "", body, o.loc, o.glow && o.glow.col);
  };

  /** 步道、橋面：整條沿曲線連續的帶狀網格（uv＝離中線公尺、沿路公尺；color＝前進方向角、離端點公尺、半寬），轉彎時磚跟著彎。
   *  寬的路：中央石灰華大板＋兩側小方石線＋灰米方石＋淺色石條＋小方石收邊；窄的路省掉中央大板。clip：[[x, z, r]…] 和圓形廣場相接的地方照圓弧切齊 */
  P.fxDeckMat = function (clip, glow) {   // glow：光帶顏色（路兩側的淺色石條）
    var k = "fxDeck" + (clip ? clip.join("_") : "") + (glow ? "G" + glow.join("_") : ""); if (this.mats[k]) return this.mats[k];
    var body = "\nvec2 p = vD.xy; float t = abs(p.x), hw = vE.z, e = vE.y; " + (clip || []).map(function (c) { return "if (distance(vFx.xz, vec2(" + c[0].toFixed(2) + ", " + c[1].toFixed(2) + ")) < " + c[2].toFixed(2) + ") discard; "; }).join("") + "gX = dFdx(p); gY = dFdy(p); vec2 dr = vec2(cos(vE.x), sin(vE.x)); gB = vec3(dr.x, 0.0, dr.y); gT = vec3(-dr.y, 0.0, dr.x);" +
      " float bw = hw > 6.0 ? 1.35 : 0.72, rn = hw > 6.0 ? 2.85 : 0.0, sd = p.x < 0.0 ? 0.0 : 31.0;" +
      "\nif (t > hw - bw) fxSet(vec2(p.y + sd, hw - t)); else if (t > hw - bw - 0.24) fxStrip(p, p.y + sd, t - (hw - bw - 0.12), 0.12);" +
      " else if (e < 1.35) fxSet(vec2(p.x + 40.0, e)); else if (e < 1.59) fxStrip(p, p.x + 60.0, e - 1.47, 0.12);" +
      " else if (rn > 0.0 && t < rn) fxSlab(vec2(p.x + rn, p.y), vec2(1.9, 0.95), 0.0); else if (rn > 0.0 && t < rn + 0.20) fxStrip(p, p.y + sd, t - rn - 0.10, 0.10); else if (rn > 0.0 && t < rn + 0.74) fxSet(vec2(p.y + sd * 1.7, t - rn + 0.9)); else fxAsh(vec2(p.x, p.y));" + (glow ? "\ngDL = abs(t - (hw - bw - 0.12)); gAl = p.y;" : "");
    var m = this.fxStone().mat(k, ["\nattribute vec3 color; varying vec2 vD; varying vec3 vE;", "\nvarying vec2 vD; varying vec3 vE;"], " vD = uv; vE = color;", body, null, glow); return (this.mats[k] = m);
  };
  /** pts：[[x, z, y]…]（中心線，間距約 1.5 公尺以內）；回傳帶狀幾何 */
  P.fxRibbon = function (pts, wd) {
    var THREE = this.THREE, n = pts.length, ps = [], uv = [], co = [], ix = [], s = 0, L = 0, hw = wd / 2, i, M = wd > 12 ? 6 : 4; for (i = 1; i < n; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    var lastA = null; for (i = 0; i < n; i++) { var a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, an = Math.atan2(dz, dx); if (lastA != null) { while (an - lastA > Math.PI) an -= Math.PI * 2; while (an - lastA < -Math.PI) an += Math.PI * 2; } lastA = an; if (i) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      for (var j = 0; j <= M; j++) { var t = (j / M * 2 - 1) * hw; ps.push(pts[i][0] - dz / l * t, pts[i][2] + 0.03, pts[i][1] + dx / l * t); uv.push(t, s); co.push(an, Math.min(s, L - s), hw); }
      if (i < n - 1) for (j = 0; j < M; j++) { var q = i * (M + 1) + j; ix.push(q, q + 1, q + M + 1, q + 1, q + M + 2, q + M + 1); } }
    var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(ps, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(co, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
  };

  /* ---------------- 平台、擋土牆、台階（智慧殿堂外圍） ----------------
   *  fxFloor：矩形平台地面。淺色壓邊＋小方石收邊＋灰米方石；大平台內側再加一道分隔帶與石灰華大板；axis＝正對大門的中央大板步道
   *  fxWall：牆面。淺色壓頂＋陰影線＋灰米方石，每 9 公尺一道石灰華壁柱；fxStep：台階（踏面亮、立面暗，搭配原本的金線） */
  var quadGeo = function (THREE, ps, uv, co, ix) { var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(ps, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(co, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; };
  var VARY = ["\nattribute vec3 color; varying vec2 vD; varying vec3 vE;", "\nvarying vec2 vD; varying vec3 vE;"];
  P.fxFloor = function (x, z, w, d, y, axis) {
    var m = this.mats.fxFloor || (this.mats.fxFloor = this.fxStone().mat("fxFloor", VARY, " vD = uv; vE = color;",
      "\nvec2 p = vD, q = vE.xy - abs(p); gX = dFdx(p); gY = dFdy(p); gT = vec3(1.0, 0.0, 0.0); gB = vec3(0.0, 0.0, 1.0); float e = min(q.x, q.y), al = p.x + 300.0; bool sx = q.x < q.y, big = min(vE.x, vE.y) > 20.0; if (sx) al = p.y + 300.0;" +
      "\nbool edge = e < 1.86 || (big && e > 10.3 && e < 12.24); if (edge && sx) { gX = gX.yx; gY = gY.yx; }" +
      "\nif (e < 0.42) fxStrip(p, al, e - 0.21, 0.21); else if (e < 1.62) fxSet(vec2(al, e)); else if (e < 1.86) fxStrip(p, al, e - 1.74, 0.12);" +
      "\nelse if (vE.z > 0.5 && p.y > 0.0 - (big ? 0.0 : 99.0) && abs(p.x) < 5.75) { float t = abs(p.x); if (t < 4.75) fxSlab(vec2(p.x + 4.75, p.y), vec2(1.9, 0.95), 0.0); else if (t < 4.99) { gX = gX.yx; gY = gY.yx; fxStrip(p, p.y + 300.0, t - 4.87, 0.12); } else { gX = gX.yx; gY = gY.yx; fxSet(vec2(p.y + 300.0, t)); gN.xy = gN.yx; } }" +
      "\nelse if (!big || e < 10.3) fxAsh(p); else if (e < 10.54) fxStrip(p, al, e - 10.42, 0.12); else if (e < 12.0) fxSet(vec2(al, e)); else if (e < 12.24) fxStrip(p, al, e - 12.12, 0.12); else fxSlab(p + 200.0, vec2(1.9, 0.95), 0.0);" +
      "\nif (edge && sx) gN.xy = gN.yx;"));
    var a = w / 2, b = d / 2, ps = [], uv = [], co = []; [[-a, -b], [a, -b], [a, b], [-a, b]].forEach(function (q) { ps.push(x + q[0], y, z + q[1]); uv.push(q[0], q[1]); co.push(a, b, axis ? 1 : 0); });
    this.batch.add(quadGeo(this.THREE, ps, uv, co, [0, 2, 1, 0, 3, 2]), m, new this.THREE.Matrix4(), { cast: false });
  };
  /** 牆面貼皮：pts [[x, z, 頂高]…] 沿牆走（牆的外側在行進方向的右手邊），bot(i) 底高；pil＝要不要壁柱 */
  P.fxWall = function (pts, bot, pil) {
    var m = this.mats.fxWall || (this.mats.fxWall = this.fxStone().mat("fxWall", VARY, " vD = uv; vE = color;",
      "\nvec2 p = vD; gX = dFdx(p); gY = dFdy(p); gT = vec3(cos(vE.x), 0.0, sin(vE.x)); gB = vec3(0.0, -1.0, 0.0); float d = p.y, L = vE.z, n = max(1.0, floor(L / 9.0 + 0.5)), w = L / n, u = p.x, c = L > 0.0 ? abs(fract(u / w + 0.5) - 0.5) * w : 99.0;" +
      "\nif (d < 0.46) fxStrip(p, u + 100.0, d - 0.23, 0.23); else if (d < 0.60) { fxStrip(p, u, 0.0, 9.0); gC *= 0.30; } else if (c < 0.72) fxSlab(vec2((fract(u / w + 0.5) - 0.5) * w + 0.72, d - 0.60), vec2(1.44, 0.90), 0.0); else if (c < 0.84) { fxAsh(p); gC *= 0.38; } else fxAsh(vec2(u, d - 0.60));" +
      "\ngC *= 1.4 * mix(1.0, 0.72, smoothstep(0.5, 11.0, d));"));
    var ps = [], uv = [], co = [], ix = [], s = 0, L = 0, i, n = pts.length; for (i = 1; i < n; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    var last = null; for (i = 0; i < n; i++) { var a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], an = Math.atan2(b[1] - a[1], b[0] - a[0]); if (last != null) { while (an - last > Math.PI) an -= Math.PI * 2; while (an - last < -Math.PI) an += Math.PI * 2; } last = an; if (i) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      var B = bot(i); ps.push(pts[i][0], pts[i][2], pts[i][1], pts[i][0], B, pts[i][1]); uv.push(s, 0, s, pts[i][2] - B); co.push(an, 0, pil ? L : -1, an, 0, pil ? L : -1);
      if (i < n - 1) { var q = i * 2; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
    this.batch.add(quadGeo(this.THREE, ps, uv, co, ix), m, new this.THREE.Matrix4(), { cast: false });
  };
  P.fxStepMat = function () {
    return this.mats.fxStep || (this.mats.fxStep = this.fxStone().mat("fxStep", ["", ""], "", "\nvec3 fN = normalize(cross(dFdx(vFx), dFdy(vFx))); bool tp = abs(fN.y) > 0.5; vec2 p = tp ? vFx.xz : vec2(vFx.x + vFx.z, vFx.y); gX = dFdx(p); gY = dFdy(p); gT = vec3(1.0, 0.0, 0.0); gB = vec3(0.0, 0.0, 1.0); vec2 k = vec2(1.0 / 2.6); gC = fxL(FXG(uTv, p * k, k).rgb) * vec3(1.40, 1.52, 1.74) * (tp ? 1.0 : 1.25); gN = vec3(0.0, 0.0, 1.0); gR = 0.5;"));
  };

  /** 補土地：河谷和村莊、殿堂之間看得到天空的縫。o = { poly: [[x, z]…]（公尺）, h: 高度或 function(x, z), depth: 岩壁深度, taper: 底部內縮比例 }
   *  邊緣塞到兩側原有地面底下（比它低幾公分），所以不會重疊閃爍；可以走。 */
  P.fxFill = function (o) {
    var THREE = this.THREE, self = this, r = NS.util.rng(o.seed || 881), Q = o.poly, h = typeof o.h === "function" ? o.h : function () { return o.h; }, ring = [], cx = 0, cz = 0, i, j, ps = [], cl = [], uv = [], dep = o.depth || 14, tp = o.taper == null ? 0.3 : o.taper;
    for (i = 0; i < Q.length; i++) { var a = Q[i], b = Q[(i + 1) % Q.length], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3)); for (j = 0; j < n; j++) ring.push(new THREE.Vector2(a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n)); }
    ring.forEach(function (v) { cx += v.x / ring.length; cz += v.y / ring.length; });
    // 高度有轉折時（o.zs：轉折處的 z），切成一條一條再鋪，每條都是平的斜面，看到的和走到的高度才會一樣
    var ix = [], zs = [-1e9].concat(o.zs || [], [1e9]), clip = function (P, z, up) { var R = []; P.forEach(function (a, k) { var b = P[(k + 1) % P.length], ia = up ? a.y >= z : a.y <= z, ib = up ? b.y >= z : b.y <= z; if (ia) R.push(a); if (ia !== ib) { var t = (z - a.y) / (b.y - a.y); R.push(new THREE.Vector2(a.x + (b.x - a.x) * t, z)); } }); return R; };
    for (var zi = 0; zi < zs.length - 1; zi++) { var PL = o.zs ? clip(clip(ring, zs[zi], true), zs[zi + 1], false) : ring; if (PL.length < 3) continue; var b0 = ps.length / 3;
      PL.forEach(function (v) { ps.push(v.x, h(v.x, v.y), v.y); cl.push(0.95, 1, 1); uv.push(v.x / 5.04, v.y / 5.04); });
      THREE.ShapeUtils.triangulateShape(PL, []).forEach(function (t) { var A = PL[t[0]], B = PL[t[1]], C = PL[t[2]]; if ((B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x) > 0) ix.push(b0 + t[0], b0 + t[2], b0 + t[1]); else ix.push(b0 + t[0], b0 + t[1], b0 + t[2]); }); }
    // 草皮收邊：四周往外緩降（o.skirt 公尺寬，預設 1.1；往下 0.65 公尺），法線和草面連續，看不出一道埂，和旁邊高一點低一點的地面交疊，不露出黑色的切口
    var sw = o.skirt || 1.1, SD = function (d) { var t = d / sw; return 0.65 * t * t * (1.5 - 0.5 * t); }, SK = [0, 0.33, 0.66, 1].map(function (t) { return [t * sw, SD(t * sw)]; }), nk = SK.length, R0 = ring.length, area = 0, sk = ps.length / 3; ring.forEach(function (v, k) { var b = ring[(k + 1) % R0]; area += v.x * b.y - b.x * v.y; }); var sg = area > 0 ? 1 : -1;
    ring.forEach(function (v, k) { var a = ring[(k + R0 - 1) % R0], b = ring[(k + 1) % R0], tx = b.x - a.x, tz = b.y - a.y, l = Math.hypot(tx, tz) || 1, nx = tz / l * sg, nz = -tx / l * sg, y = h(v.x, v.y); SK.forEach(function (q) { var x = v.x + nx * q[0], z = v.y + nz * q[0]; ps.push(x, y - q[1], z); cl.push(0.95, 1, 1); uv.push(x / 5.04, z / 5.04); }); });
    for (i = 0; i < R0; i++) for (j = 0; j < nk - 1; j++) { var A0 = sk + i * nk + j, B0 = sk + (i + 1) % R0 * nk + j; if (sg > 0) ix.push(A0, B0, A0 + 1, B0, B0 + 1, A0 + 1); else ix.push(A0, A0 + 1, B0, B0, A0 + 1, B0 + 1); }
    var na2 = this._fxMesh(ps, cl, uv, ix, this.fxLawn({ vc: true, edge: [0, 0, -99] })).geometry.attributes.normal; for (i = 0; i < R0; i++) { var tn = ring[i], ex = 0.5, gx = h(tn.x + ex, tn.y) - h(tn.x - ex, tn.y), gz = h(tn.x, tn.y + ex) - h(tn.x, tn.y - ex), ln = Math.hypot(gx, 1, gz); na2.setXYZ(sk + i * nk, -gx / ln, 1 / ln, -gz / ln); }
    this.fxCliff({ pts: ring.map(function (v) { return [v.x, v.y]; }), closed: true, y: function (x, z) { return h(x, z) - 0.03; }, depth: dep, dir: function (x, z, k) { return [(cx - x) * tp * k, (cz - z) * tp * k]; }, cap: [cx, cz], rng: r });
    this.phys.later(function (p) {
      var x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; Q.forEach(function (q) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); });
      var half = Math.ceil(Math.max(x1 - x0, z1 - z0) / 2) + 1 + Math.ceil(o.skirt || 0), N = half * 2, X = (x0 + x1) / 2, Z = (z0 + z1) / 2, hts = new Float32Array(N * N), lo = 1e9;
      for (var k = 0; k < N * N; k++) { var x = X - half + (k % N) + 0.5, z = Z - half + Math.floor(k / N) + 0.5, c = false; for (var u = 0, v = Q.length - 1; u < Q.length; v = u++) if ((Q[u][1] > z) !== (Q[v][1] > z) && x < (Q[v][0] - Q[u][0]) * (z - Q[u][1]) / (Q[v][1] - Q[u][1]) + Q[u][0]) c = !c; hts[k] = c ? h(x, z) : NaN; if (!c && o.skirt) { var bd = 1e9, bx = 0, bz = 0; for (u = 0, v = Q.length - 1; u < Q.length; v = u++) { var ax = Q[v][0], az = Q[v][1], ux = Q[u][0] - ax, uz = Q[u][1] - az, tt = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz))), d2 = Math.hypot(x - ax - ux * tt, z - az - uz * tt); if (d2 < bd) { bd = d2; bx = ax + ux * tt; bz = az + uz * tt; } } if (bd < sw) { var hy = h(bx, bz) - SD(bd), g0 = p.groundAt(x, z, hy + 0.5); if (g0 != null && g0 < hy && hy - g0 < 0.8) { hts[k] = hy; c = true; } } }   // 緩坡底下原本就有地面才能走
        if (c) lo = Math.min(lo, hts[k]); }
      p.addGridObstacle({ x: X, z: Z, rot: 0, n: N, cell: 1, half: half, bits: new Uint8Array(Math.ceil(N * N / 8)), hts: hts, floor: lo, base: lo - 1, top: lo - 0.9, solidEdge: true, tag: "fill" });
    });
  };
  P._fxMesh = function (ps, cl, uv, ix, mat) { var THREE = this.THREE, g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(ps, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(cl, 3)); if (uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); var m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.name = "fxFill"; this.live.add(m); return m; };
  /** 岩壁：沿著 pts 往下長的不規則崖壁。o = { pts, closed, y(x, z) 頂端高度, depth, dir(x, z, 0～1) 往下時的水平位移, cap 底部收口, rng } */
  P.fxCliff = function (o) {
    var THREE = this.THREE, r = o.rng || NS.util.rng(o.seed || 77), L = [0, 0.05, 0.16, 0.38, 0.68, 1], K = L.length, sp = [], sc = [], si = [], n = o.pts.length, i, l, rk = this.triRock ? this.triRock({ weights: true }) : this.mat("rockDark");
    var mt = this.mats.fxCliffRock || (this.mats.fxCliffRock = (function () { var m = rk.clone(); m.onBeforeCompile = rk.onBeforeCompile; m.customProgramCacheKey = rk.customProgramCacheKey; m.side = THREE.DoubleSide; return m; })());
    o.pts.forEach(function (v) { var t = o.y(v[0], v[1]); L.forEach(function (k, q) { var d = o.dir(v[0], v[1], k), w = q > 1 ? 0.9 : q * 0.25; sp.push(v[0] + d[0] + (r() - 0.5) * w, t - o.depth * k * (q > 1 ? 0.9 + r() * 0.2 : 1), v[1] + d[1] + (r() - 0.5) * w); sc.push(t + 2.5, 0, 0); }); });
    for (i = 0; i < (o.closed ? n : n - 1); i++) for (l = 0; l < K - 1; l++) { var A = i * K + l, B = ((i + 1) % n) * K + l; si.push(A, A + 1, B, B, A + 1, B + 1); }
    if (o.cap) { var bc = sp.length / 3, yb = o.y(o.cap[0], o.cap[1]); sp.push(o.cap[0], yb - o.depth * 1.15, o.cap[1]); sc.push(yb + 2.5, 0, 0); for (i = 0; i < n; i++) si.push(i * K + K - 1, bc, ((i + 1) % n) * K + K - 1); }
    this._fxMesh(sp, sc, null, si, mt);
  };

  P.plazaGround = function (o) {
    (this._fxEdge || (this._fxEdge = new this.THREE.Vector3())).set(o.x, o.z, o.R);
    var c = this, THREE = this.THREE, S = this.S, ph = this.phys, low = this.low || this.phone, I = o.isle, r = NS.util.rng(717), i, j;
    var Y = function (x, z) { return o.y0 + (I.y - o.y0) * ss(0, o.slope, Math.hypot(x - o.x, z - o.z) - o.R); }, E = function (x, z) { return Math.hypot((x - I.x) / I.rx, (z - I.z) / I.rz); };
    // ── 1. 草坡網格：貼著廣場外緣一圈一圈往外，到島緣沉進原本的草唇底下 ──
    var na = low ? 72 : 120, rs = [0, 1.5, 3.2, 5.2, 7.4, 9.8, 12.5, 17, 23, 30, 38, 47, 57, 68, 80, 95, 112, 132, 155, 182], ps = [], uv = [], ix = [], id = [];
    for (j = 0; j < rs.length; j++) for (i = 0; i <= na; i++) { var a = i / na * 6.28318, d = o.R + rs[j], x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d, e = E(x, z); if (e > 1) { var lo = 0, hi = 1; for (var t = 0; t < 14; t++) { var md = (lo + hi) / 2, xx = o.x + Math.cos(a) * (o.R + (d - o.R) * md), zz = o.z + Math.sin(a) * (o.R + (d - o.R) * md); if (E(xx, zz) > 1) hi = md; else lo = md; } x = o.x + Math.cos(a) * (o.R + (d - o.R) * lo); z = o.z + Math.sin(a) * (o.R + (d - o.R) * lo); } ps.push(x, Y(x, z), z); uv.push(x / 2.7, z / 2.7); id.push(e > 1 && j && E(o.x + Math.cos(a) * (o.R + rs[j - 1]), o.z + Math.sin(a) * (o.R + rs[j - 1])) > 1 ? 1 : 0); }
    for (j = 0; j < rs.length - 1; j++) for (i = 0; i < na; i++) { var A = j * (na + 1) + i, B = A + na + 1; if (id[B] && id[B + 1] && id[A] && id[A + 1]) continue; ix.push(A, A + 1, B, A + 1, B + 1, B); }
    var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(ps, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); var lawn = new THREE.Mesh(g, this.fxLawn(o.glow ? { edge: [o.x, o.z, o.R], glow: o.glow } : undefined)); lawn.receiveShadow = true; lawn.name = "plaza-lawn"; this.live.add(lawn);
    // ── 2. 可走範圍與碰撞（最後才加，不影響植栽避讓） ──
    ph.later(function (p) {
      var cell = 1, half = Math.ceil(Math.max(I.rx, I.rz)) + 2, N = half * 2, bits = new Uint8Array(Math.ceil(N * N / 8)), hts = new Float32Array(N * N);
      for (var k = 0; k < N * N; k++) { var x = I.x - half + (k % N + 0.5) * cell, z = I.z - half + (Math.floor(k / N) + 0.5) * cell, ok = E(x, z) < 0.97 && z > o.zMin && Math.hypot(x - o.x, z - o.z) > o.R - 3; hts[k] = ok ? Y(x, z) : NaN; }
      p.addGridObstacle({ x: I.x, z: I.z, rot: 0, n: N, cell: cell, half: half, bits: bits, hts: hts, base: I.y - 1, top: I.y - 0.9, tag: "plazaLawn" }); (p.drops || (p.drops = [])).push(p.regions[p.regions.length - 1]);
      // 架在草地上的平台：從旁邊走不進去，頂面以上照常走（橋由 Physics.fillBridges 處理）
      var box = function (x, z, wd, dp, rot, top) { p.addBoxObstacle(x, z, wd, dp, rot, I.y - 1, top); };
      p.regions.slice().forEach(function (q) {
        if (q.type === "rect" && /^(landing|terrace)/.test(q.tag || "")) box(q.x, q.z, q.hw * 2 + 0.3, q.hd * 2 + 0.3, q.rot, q.h0 - 0.5);
        if (q.type === "path" && /^(road|plazaStair)$/.test(q.tag || "")) for (var s = 0; s < q.pts.length - 1; s++) { var a = q.pts[s], b = q.pts[s + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 3)); for (var m = 0; m < n; m++) { var t = (m + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, hy = a[2] + (b[2] - a[2]) * t; if (E(x, z) < 1.05 && z > o.zMin && Math.hypot(x - o.x, z - o.z) > o.R - 1 && hy - Y(x, z) > 0.55) box(x, z, q.hw * 2 + 0.2, L / n + 0.1, Math.atan2(b[0] - a[0], b[1] - a[1]), hy - 0.5); } }
      });
    });
    // ── 3. 草叢與小花：廣場外緣、步道旁較密 ──
    var tp = [], tn = [], tc = [], ti = []; for (i = 0; i < 9; i++) { var an = i * 2.4 + r(), rd = 0.03 + r() * 0.13, ln = 0.24 + r() * 0.2, wd = 0.022 + r() * 0.012, cx = Math.cos(an), sx = Math.sin(an), bx = cx * rd, bz = sx * rd, tx = cx * (rd + ln * 0.45), tz = sx * (rd + ln * 0.45), v0 = tp.length / 3; [[bx - sx * wd, 0, bz + cx * wd, 0], [bx + sx * wd, 0, bz - cx * wd, 0], [(bx + tx) / 2 - sx * wd * 0.8, ln * 0.62, (bz + tz) / 2 + cx * wd * 0.8, 0.6], [(bx + tx) / 2 + sx * wd * 0.8, ln * 0.62, (bz + tz) / 2 - cx * wd * 0.8, 0.6], [tx, ln, tz, 1]].forEach(function (q) { tp.push(q[0], q[1], q[2]); tn.push(0, 1, 0); tc.push(0.42 + 0.75 * q[3], 0.42 + 0.75 * q[3], 0.42 + 0.5 * q[3]); }); ti.push(v0, v0 + 1, v0 + 2, v0 + 2, v0 + 1, v0 + 3, v0 + 2, v0 + 3, v0 + 4); }
    var tg = new THREE.BufferGeometry(); tg.setAttribute("position", new THREE.Float32BufferAttribute(tp, 3)); tg.setAttribute("normal", new THREE.Float32BufferAttribute(tn, 3)); tg.setAttribute("color", new THREE.Float32BufferAttribute(tc, 3)); tg.setIndex(ti);
    var uT = { value: 0 }, tm = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.3 }); tm.userData.noEnhance = true;
    tm.onBeforeCompile = function (sh) { sh.uniforms.uT = uT; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvec3 iw = vec3(instanceMatrix[3]); transformed.xz += vec2(sin(uT * 1.6 + iw.x * 0.35 + iw.z * 0.2), cos(uT * 1.3 + iw.z * 0.4)) * 0.10 * position.y; transformed *= 1.0 - smoothstep(45.0, 60.0, length(iw - cameraPosition));"); sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal);"); };
    this.lateJobs = this.lateJobs || []; this.lateJobs.push(function () {
      var L = [], want = low ? 900 : 4200, tries = 0; while (L.length < want && tries++ < want * 16) { var a = r() * 6.2832, d = o.R + 0.4 + Math.pow(r(), 1.6) * 40, x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d; if (E(x, z) > 0.95 || z < o.zMin + 2) continue; var y = Y(x, z), up = ph.groundAt(x, z, 1e3); if (up == null || up > y + 0.02 || ph.regions.some(function (g) { return g.type === "path" && ph.heightIn(g, x, z, -0.4) != null; }) || ph.blocked(x, z, y + 0.1, 0.3)) continue; if (r() > 0.18 + 0.82 * Math.exp(-(d - o.R) / 6)) continue; L.push([x, y - 0.01, z, 0.7 + r() * 0.85, r() * 6.28]); }
      if (!L.length) return; var im = new THREE.InstancedMesh(tg, tm, L.length), dm = new THREE.Object3D(), q = new THREE.Color(); L.forEach(function (e, k) { var v = e[4] % 1; dm.position.set(e[0], e[1], e[2]); dm.rotation.y = e[4]; dm.scale.set(e[3], e[3] * (0.8 + v * 0.5), e[3]); dm.updateMatrix(); im.setMatrixAt(k, dm.matrix); im.setColorAt(k, q.setRGB(0.095 + v * 0.065, 0.175 + v * 0.045, 0.036)); }); im.frustumCulled = false; im.receiveShadow = true; im.name = "plaza-tufts"; c.live.add(im);
    });
    this.anims.push(function (t) { uT.value = t; });
  };
})(window);
