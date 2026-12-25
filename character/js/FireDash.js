/*!
 * FireDash — 火元素特殊技能 1「瞬燃衝刺」的特效；移動、充能、無敵規則在 CharacterSkillSystem 的 type: "dash"
 *   角色化為赤紅流光（蒙皮模型外包一層火焰）＋三個殘影、原地爆開一圈火焰環、路徑留下燃燒的火羽與電漿火花
 * 用法：
 *   var fx = new MFChar.FireDash({ THREE, scene, vfx, player, low, groundAt, shake });
 *   var u = fx.start(路徑 { a:{x,y,z}, b:{x,y,z}, hs:[9 個高度], yaw, ground: 是否在地面起步 }, 移動秒數)
 *   fx.move(進度 0～1)   fx.end(是否落地)   fx.warm()（先編譯，第一次施放才不會卡）   fx.update(dt)
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, E = NS.EarthCataclysm, F = NS.FireNova, PI = Math.PI; if (!E || !F) return;
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function es(x) { x = c01(x); return x * x * (3 - 2 * x); }
  function oc(x) { return 1 - Math.pow(1 - c01(x), 3); }
  var HD = E.NOISE + F.SH.ramp;
  // 路徑：起點到終點的直線，高度用 9 個取樣點（貼著地形）
  var PH = "uniform vec3 uP0, uP1; uniform float uPH[9]; vec3 path(float s){ float k = clamp(s, 0.0, 1.0) * 8.0, i = min(floor(k), 7.0); int n = int(i + 0.5); vec3 p = mix(uP0, uP1, s); p.y = mix(uPH[n], uPH[n + 1], k - i); return p; } ";
  /* 流光帶：aR＝（相位, 纏繞半徑, 高度, 半寬）；半寬小於 0.03 的是電漿細線 */
  var RV = PH + "attribute vec4 aR; uniform float uT, uHead, uTail; varying vec2 vU; varying float vW, vPh, vN; vec3 C(float s){ vec3 d = normalize(uP1 - uP0 + vec3(0.0001, 0.0, 0.0)), r = normalize(vec3(-d.z, 0.0, d.x)); float a = aR.x + s * 8.5 - uT * 7.0, e = aR.y * (0.55 + 0.45 * sin(3.14159 * clamp(s, 0.0, 1.0))); vec3 p = path(s) + vec3(0.0, aR.z, 0.0) + r * cos(a) * e + vec3(0.0, sin(a) * e, 0.0); if (aR.w < 0.03) { float j = floor(uT * 26.0) + aR.x * 7.0; p += (r * (fract(sin(floor(s * 22.0) * 12.99 + j) * 43758.5) - 0.5) + vec3(0.0, fract(sin(floor(s * 22.0) * 78.2 + j) * 24634.6) - 0.5, 0.0)) * 0.30; } return p; }" +
    " void main(){ float s = position.x; vU = position.xy; vW = aR.w; vPh = aR.x; vec3 c = C(s), t = C(min(s + 0.02, 1.02)) - C(s - 0.02); vec4 m = viewMatrix * vec4(c, 1.0); vec3 tv = normalize((viewMatrix * vec4(t, 0.0)).xyz), n = normalize(cross(tv, normalize(m.xyz))); float tp = smoothstep(uTail - 0.05, uTail + 0.55, s); vN = smoothstep(1.2, 3.8, -m.z); m.xyz += n * position.y * aR.w * (0.15 + 0.85 * tp) * (0.4 + 0.6 * vN); gl_Position = projectionMatrix * m; }";
  var RF = HD + "uniform float uT, uHead, uTail, uA; varying vec2 vU; varying float vW, vPh, vN; void main(){ float s = vU.x, y = vU.y; if (s > uHead) discard; float b = smoothstep(uTail - 0.02, uTail + 0.5, s) * uA * (0.25 + 0.75 * vN); if (b < 0.01) discard; if (vW < 0.03) { float a = (1.0 - abs(y)) * b * step(0.35, fract(sin(floor(s * 9.0) + floor(uT * 20.0) * 3.7 + vPh) * 4375.8)); gl_FragColor = vec4(vec3(1.0, 0.86, 0.72) * a * 1.3, a * 0.6); return; }" +
    " float n = fbm(vec2(s * 5.0 - uT * 7.0 + vPh, y * 1.7 + vPh)), n2 = fbm(vec2(s * 12.0 - uT * 12.0, y * 4.2 + vPh)); float hd = exp(-(uHead - s) * 6.0); float v = (1.0 - abs(y)) * 1.2 + (n - 0.5) * 1.6 + (n2 - 0.5) * 0.8 - 0.35 - (1.0 - b) * 1.25; if (v <= 0.0) discard; float a = smoothstep(0.0, 0.2, v); float h = clamp(v * 0.47 + hd * 0.26 - 0.05, 0.0, 1.0); gl_FragColor = vec4(fire(h) * a, a * mix(0.92, 0.65, h)); }";
  /* 火羽：路徑上飄落、邊飄邊燒的羽毛。aF＝（沿路徑位置, 橫向, 高度, 種子） */
  var LV = PH + "attribute vec4 aF; uniform float uTI, uGo; varying vec2 vU; varying float vK, vS; void main(){ float sd = aF.w, life = 1.0 + 0.7 * sd, k = (uTI - aF.x * uGo - 0.02) / life; vU = uv * 2.0 - 1.0; vS = sd; vK = k; if (k <= 0.0 || k >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } vec3 d = normalize(uP1 - uP0 + vec3(0.0001, 0.0, 0.0)), r = vec3(-d.z, 0.0, d.x); float pop = 1.0 - pow(1.0 - min(k * 5.0, 1.0), 3.0), t = uTI * (1.6 + sd) + sd * 40.0;" +
    " vec3 p = path(aF.x) + r * (aF.y * (0.35 + 0.65 * pop) + sin(t) * 0.16 * k) + d * (0.55 * pop * (0.4 + sd) + cos(t * 0.8) * 0.08); p.y += max(0.06, aF.z + 0.18 * pop - 0.85 * k * k * (0.7 + sd * 0.6) + 0.05 * sin(t * 2.0)); vec4 m = viewMatrix * vec4(p, 1.0); float nr = clamp((-m.z - 0.5) / 3.2, 0.0, 1.0); float a = sin(t) * 0.9 + sd * 6.283, c = cos(a), s = sin(a), z = (0.13 + 0.10 * fract(sd * 7.3)) * min(1.0, k * 9.0) * nr; vec2 q = position.xy * vec2(0.62 * (0.55 + 0.45 * abs(cos(t * 1.3))), 1.0) * z; m.xy += vec2(c * q.x - s * q.y, s * q.x + c * q.y); gl_Position = projectionMatrix * m; }";
  var LF = HD + "uniform float uTI; varying vec2 vU; varying float vK, vS; void main(){ float y = vU.y * 0.5 + 0.5, sx = vU.x - 0.22 * sin(y * 2.6 - 0.4); float wd = 0.80 * pow(sin(3.14159 * pow(clamp((y - 0.10) / 0.90, 0.0, 1.0), 0.75)), 0.8); float barb = abs(fract((y * 1.0 - abs(sx) * 0.55) * 9.0 + vS * 3.0) - 0.5); float e = wd - abs(sx) - smoothstep(0.30, 0.5, barb) * 0.16 * step(0.05, abs(sx)); float quill = (1.0 - smoothstep(0.03, 0.07, abs(sx))) * step(0.0, y) * step(y, 0.96); float n = fbm(vU * 3.2 + vS * 20.0); float br = n + (1.0 - y) * 0.35 + 0.12 - vK * 1.35; if (br <= 0.0) discard; float a = max(smoothstep(0.0, 0.10, e), quill); if (a < 0.02) discard;" +
    " float em = 1.0 - smoothstep(0.0, 0.16, br); float h = clamp(0.24 + 0.36 * (1.0 - abs(sx) / max(wd, 0.05)) + quill * 0.35 + em * 0.6 + 0.08 * sin(uTI * 20.0 + vS * 30.0) - vK * 0.18, 0.0, 1.0); gl_FragColor = vec4(fire(h) * a, a * 0.94); }";
  /* 火焰環：垂直於衝刺方向的震波環（像音爆），與地面的一圈火 */
  var OV = "varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  var OF = HD + "uniform float uT, uK, uA; varying vec2 vP; void main(){ float r = length(vP), th = atan(vP.y, vP.x); if (r > 1.0) discard; vec2 d = vP / max(r, 0.01); float n = fbm(d * 3.4 + vec2(uT * 2.0, -uT * 3.0) - d * uK * 3.0), n2 = fbm(d * 9.0 - uT * 3.0); float R = 0.12 + 0.68 * uK, wd = mix(0.20, 0.07, uK); float o = r - R; float v = 1.0 - (o > 0.0 ? o / (wd * (0.5 + 1.8 * n2)) : -o / (wd * 0.8)) - (n - 0.42) * 1.2 - uK * uK * 0.75; if (v <= 0.0) discard; float a = smoothstep(0.0, 0.25, v) * uA; float h = clamp(v * 0.95 - uK * 0.15, 0.0, 1.0); gl_FragColor = vec4(fire(h) * a, a * mix(0.85, 0.5, h)); }";
  var GF = HD + "uniform float uT, uK, uA; varying vec2 vP; void main(){ float r = length(vP); if (r > 1.0) discard; vec2 q = vP / max(r, 0.01); float n = fbm(vP * 4.0 + 2.0), n2 = fbm(q * 4.0 + uT * 1.5), n3 = fbm(vP * 13.0); float R = 0.15 + 0.72 * uK, d = r - R - (n2 - 0.5) * 0.18; float rg = exp(-abs(d) * (d > 0.0 ? 24.0 : 8.0)); float ch = (1.0 - smoothstep(R - 0.14, R, r + (n - 0.5) * 0.2)) * 0.66; float ck = (1.0 - smoothstep(0.02, 0.07, abs(n3 - 0.5))) * ch * (1.0 - uK * 0.7); float h = clamp(rg * (1.2 - uK * 0.5) + ck * 0.8, 0.0, 1.0); vec3 c = mix(vec3(0.05, 0.028, 0.025), fire(h), smoothstep(0.1, 0.4, h)); float a = max(ch * (1.0 - smoothstep(0.7, 1.0, r)), smoothstep(0.08, 0.4, h) * (1.0 - smoothstep(0.88, 1.0, r))) * uA; gl_FragColor = vec4(c * a, a * 0.9); }";
  /* 身體的火焰與殘影：蒙皮模型往外推、火舌往後拉 */
  var KV = "#include <common>\n#include <skinning_pars_vertex>\nuniform float uFT, uOut, uDrag; uniform vec3 uOff, uDir; varying vec3 vWp, vWn, vWv; varying float vB;\n" +
    "void main(){\n#include <beginnormal_vertex>\n#include <skinbase_vertex>\n#include <skinnormal_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\n vec4 wp = modelMatrix * vec4(transformed, 1.0); vec3 wn = normalize(mat3(modelMatrix) * objectNormal); float bk = max(0.0, -dot(wn, uDir)); float f = 0.5 + 0.5 * sin(wp.y * 23.0 + uFT * 31.0 + wp.x * 17.0) * sin(wp.z * 19.0 - uFT * 23.0); vB = bk; vWp = wp.xyz; vWn = wn; wp.xyz += wn * uOut + uOff - uDir * uDrag * bk * (0.35 + 0.65 * f); vWv = cameraPosition - wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp;\n}";
  var KF = HD + "uniform float uFT, uFA, uGhost; varying vec3 vWp, vWn, vWv; varying float vB; void main(){ if (uFA < 0.005) discard; float f = 1.0 - abs(dot(normalize(vWn), normalize(vWv))); float n = fbm(vWp.xy * 6.0 + vec2(vWp.z * 5.0, -uFT * 4.0)); float h = clamp(mix(0.04 + n * 0.62 + f * 0.24, 0.04 + n * 0.26 + f * 0.30, uGhost) , 0.0, 1.0); float a = uFA * mix(0.94, (0.22 + 0.78 * f) * smoothstep(0.10, 0.45, n + (1.0 - uGhost)), uGhost); gl_FragColor = vec4(fire(h) * a, a * mix(0.95, 0.7, uGhost)); }";

  function FireDash(o) { this.o = o; this.units = []; this.tm = { value: 0 }; this.skins = []; this.rig = null; this.g = new o.THREE.Group(); this.g.name = "FireDash"; this.g.userData.mfFx = true; o.scene.add(this.g); this.body = 0; this.cur = null; }
  var P = FireDash.prototype;

  P.unit = function () {
    for (var i = 0; i < this.units.length; i++) if (!this.units[i].on) return this.units[i];
    if (this.units.length >= 3) return this.units.reduce(function (a, b) { return b.t > a.t ? b : a; });
    var T = this.o.THREE, low = this.o.low, V = T.Vector3, u = { p0: { value: new V() }, p1: { value: new V() }, ph: { value: new Float32Array(9) }, ti: { value: 0 }, go: { value: 0.24 } }, G = u.g = new T.Group(), self = this, n = 40, pos = [], idx = [];
    function add(m, ord) { m.frustumCulled = false; m.renderOrder = ord; G.add(m); return m; }
    for (i = 0; i <= n; i++) { pos.push(i / n, -1, 0, i / n, 1, 0); if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    var R = [0, 0.03, 0.52, 0.40, 1.3, 0.30, 0.55, 0.075, 1.3 + PI, 0.30, 0.55, 0.075, 0.7, 0.22, 0.6, 0.011, 2.9, 0.26, 0.45, 0.010, 5.1, 0.20, 0.8, 0.009], g = new T.InstancedBufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.setAttribute("aR", new T.InstancedBufferAttribute(new Float32Array(R), 4)); g.instanceCount = low ? 4 : 6;
    u.ru = { uT: self.tm, uP0: u.p0, uP1: u.p1, uPH: u.ph, uHead: { value: 0 }, uTail: { value: 0 }, uA: { value: 0 } }; u.rib = add(new T.Mesh(g, E.glowMaterial(T, RV, RF, u.ru)), 18);
    var nF = low ? 14 : 30, q = new T.PlaneGeometry(2, 2), fg = new T.InstancedBufferGeometry(), aF = []; for (i = 0; i < nF; i++) aF.push((i + 0.5) / nF, ((i * 0.618) % 1 - 0.5) * 1.3, 0.35 + (i * 0.381 % 1) * 0.75, (i * 0.727 + 0.11) % 1);
    fg.index = q.index; fg.setAttribute("position", q.attributes.position); fg.setAttribute("uv", q.attributes.uv); fg.setAttribute("aF", new T.InstancedBufferAttribute(new Float32Array(aF), 4)); fg.instanceCount = nF;
    u.fea = add(new T.Mesh(fg, E.glowMaterial(T, LV, LF, { uTI: u.ti, uGo: u.go, uP0: u.p0, uP1: u.p1, uPH: u.ph })), 19);
    function disc(fr, flat) { var U = { uT: self.tm, uK: { value: 0 }, uA: { value: 0 } }, geo = new T.PlaneGeometry(2, 2), m = add(new T.Mesh(geo, E.glowMaterial(T, OV.replace("position.xy;", flat ? "vec2(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);" : "position.xy;"), fr, U)), flat ? 14 : 20); if (flat) { geo.rotateX(-PI / 2); m.material.polygonOffset = true; m.material.polygonOffsetFactor = -4; m.material.polygonOffsetUnits = -4; } return { m: m, u: U }; }
    u.boom = disc(OF); u.boom2 = disc(OF); u.scorch = disc(GF, true);
    // 地面往外推的一圈火牆（和範圍魔法的火浪同一個 shader）
    var gh = E.ghNew(), cg = new T.CylinderGeometry(1, 1, 1, low ? 28 : 44, low ? 8 : 14, true); cg.translate(0, 0.5, 0); u.wu = { uT: self.tm, uH: { value: 0.6 }, uR0: { value: 1 }, uTw: { value: 1 }, uWall: { value: 1 }, uA: { value: 0 }, uF: { value: 4 }, uGH: gh.uGH, uGR: gh.uGR }; u.wall = add(new T.Mesh(cg, E.glowMaterial(T, F.THEME.colV, F.THEME.colF, u.wu)), 17);
    this.g.add(G); G.visible = false; this.units.push(u); return u;
  };
  /** 依目前造型建立身體的火焰與殘影（換造型後重建） */
  P.build = function () {
    var T = this.o.THREE, rig = this.o.player.rig; if (!rig || this.rig === rig) return; this.drop(); this.rig = rig;
    for (var k = 0; k <= (this.o.low ? 2 : 3); k++) {
      var u = { uFT: this.tm, uFA: { value: 0 }, uOut: { value: k ? 0 : 0.016 }, uDrag: { value: k ? 0.12 : 0.34 }, uOff: { value: new T.Vector3() }, uDir: { value: new T.Vector3(0, 0, 1) }, uGhost: { value: k ? 1 : 0 } };
      this.skins.push({ k: k, u: u, ms: FireDash.layer(T, rig, this.o.renderer, KV, KF, u, k ? 11 : 13) });
    }
  };
  /** 沿著角色的蒙皮模型外包一層特效材質（骨架、斗篷飄動共用）；回傳網格清單，預設隱藏。浴火涅槃也用這一份 */
  FireDash.layer = function (T, rig, renderer, vs, fs, u, order) {
    var src = [], out = []; rig.root.traverse(function (m) { if (m.isSkinnedMesh && m.visible && m.geometry.attributes.normal && !m.userData.waterSkin && !m.userData.fireSkin) src.push(m); });
    src.forEach(function (m) {
      var m0 = Array.isArray(m.material) ? m.material[0] : m.material, sh = { uniforms: {}, vertexShader: vs, fragmentShader: "#include <map_fragment>\n#include <common>" }; try { if (m0.onBeforeCompile) m0.onBeforeCompile(sh, renderer); } catch (e) { sh.uniforms = {}; sh.vertexShader = vs; }      // 沿用原材質的頂點變形（斗篷飄動），火焰才貼著身體
      var U = {}; Object.keys(sh.uniforms).forEach(function (n) { if (sh.uniforms[n]) U[n] = sh.uniforms[n]; }); Object.keys(u).forEach(function (n) { U[n] = u[n]; });
      var mt = E.glowMaterial(T, sh.vertexShader, fs, U); mt.skinning = true; mt.side = T.FrontSide; var q = new T.SkinnedMesh(m.geometry, mt); q.userData.fireSkin = true; q.frustumCulled = false; q.renderOrder = order; m.parent.add(q); q.position.copy(m.position); q.quaternion.copy(m.quaternion); q.scale.copy(m.scale); q.bind(m.skeleton, m.bindMatrix); q.bindMode = m.bindMode; q.visible = false; out.push(q);
    });
    return out;
  };
  FireDash.BODY_VS = KV;
  P.drop = function () { this.skins.forEach(function (L) { L.ms.forEach(function (q) { if (q.parent) q.parent.remove(q); q.material.dispose(); }); }); this.skins = []; this.rig = null; };
  P.show = function (on) { if (this.shown === on) return; this.shown = on; this.skins.forEach(function (L) { L.ms.forEach(function (q) { q.visible = on; }); }); };
  /** 火元素導師登場時先把所有材質畫一次（透明），第一次衝刺才不會卡頓 */
  P.warm = function () {
    var rig = this.o.player.rig; if (!rig || this.warmRig === rig || this.cur) return; this.warmRig = rig; this.build(); this.shown = null; this.show(true); this.warmN = 3;
    if (!this.units.length) { var u = this.unit(); u.g.visible = true; u.t = 9; u.ti.value = -1; u.on = false; u.warm = true; [u.boom, u.boom2, u.scorch].forEach(function (d) { d.m.visible = true; d.u.uA.value = 0; }); }
  };

  P.start = function (p, go) {
    this.build(); var u = this.unit(), T = this.o.THREE, i, dir = { x: Math.sin(p.yaw), z: Math.cos(p.yaw) }, v = this.o.vfx; if (u.warm) u.warm = false;
    u.on = true; u.t = 0; u.goT = go; u.go.value = go; u.k = 0; u.te = -1; u.path = p; u.dir = dir; u.g.visible = true; u.ti.value = 0; u.p0.value.set(p.a.x, p.a.y, p.a.z); u.p1.value.set(p.b.x, p.b.y, p.b.z); for (i = 0; i < 9; i++) u.ph.value[i] = p.hs[i];
    [[u.boom, p.a, 0.52], [u.boom2, p.b, 0.52]].forEach(function (q) { q[0].m.position.set(q[1].x, q[1].y + q[2], q[1].z); q[0].m.rotation.set(0, p.yaw, 0); q[0].m.visible = false; });
    u.scorch.m.position.set(p.a.x, p.a.y + 0.03, p.a.z); u.wall.position.set(p.a.x, p.a.y, p.a.z); if (p.ground) E.drape(T, u.scorch.m, p.a, 1.7, this.o.groundAt, true);
    this.cur = u; this.body = 1; this.len = Math.hypot(p.b.x - p.a.x, p.b.z - p.a.z);
    if (v) { var c = new T.Vector3(p.a.x, p.a.y + 0.5, p.a.z); v.burst({ pos: c, count: this.o.low ? 12 : 26, speed: [2.2, 6], life: [0.2, 0.5], size: [0.1, 0.015], color: [0xfff0c8, 0xff4a14], up: 0.8, drag: 3 }); }
    if (this.o.shake) this.o.shake(0.035, 0.16);
  };
  P.move = function (k) { if (this.cur) this.cur.k = k; };
  P.end = function (landed) {
    var u = this.cur; if (!u) return; this.cur = null; u.te = u.t; u.k = 1; u.landed = landed; var p = u.path.b, v = this.o.vfx;
    if (v) v.burst({ pos: new this.o.THREE.Vector3(p.x, p.y + 0.45, p.z), count: this.o.low ? 8 : 16, speed: [1.2, 3.6], life: [0.25, 0.55], size: [0.09, 0.015], color: [0xffe2a0, 0xff4a14], up: 0.8, drag: 2.4 });
  };
  function at(u, s) { s = c01(s); var a = u.path.a, b = u.path.b, k = s * 8, i = Math.min(7, Math.floor(k)); return { x: a.x + (b.x - a.x) * s, y: u.ph.value[i] + (u.ph.value[i + 1] - u.ph.value[i]) * (k - i), z: a.z + (b.z - a.z) * s }; }
  P.update = function (dt) {
    this.tm.value += dt; var self = this;
    if (this.warmN && !--this.warmN) { if (!this.cur) this.show(false); this.units.forEach(function (u) { if (u.warm) { u.warm = false; u.g.visible = false; } }); }
    this.units.forEach(function (u) {
      if (!u.on) return; u.t += dt; u.ti.value = u.t; var t = u.t, e = u.te < 0 ? 0 : t - u.te, k;
      u.ru.uHead.value = u.k; u.ru.uTail.value = -0.5 + (u.te < 0 ? 0.25 * u.k : 0.25 + 1.25 * es(e / 0.42)); u.ru.uA.value = u.te < 0 ? 1 : 1 - es((e - 0.12) / 0.34); u.rib.visible = u.k > 0.01 && u.ru.uA.value > 0.01;
      k = c01(t / 0.38); u.boom.u.uK.value = oc(k); u.boom.u.uA.value = 1 - es((k - 0.55) / 0.45); u.boom.m.scale.setScalar(1.5); u.boom.m.visible = k < 1;
      k = u.te < 0 ? 1 : c01(e / 0.28); u.boom2.u.uK.value = oc(k); u.boom2.u.uA.value = 0.8 * (1 - es((k - 0.4) / 0.6)); u.boom2.m.scale.setScalar(0.85); u.boom2.m.visible = k < 1;
      k = c01(t / 0.75); u.scorch.u.uK.value = 1 - Math.pow(1 - k, 2.6); u.scorch.u.uA.value = 1 - es((k - 0.35) / 0.65); u.scorch.m.scale.setScalar(1.7); u.scorch.m.visible = u.path.ground && k < 1;
      k = c01(t / 0.45); u.wu.uR0.value = 0.25 + 1.3 * (1 - Math.pow(1 - k, 2.2)); u.wu.uH.value = 0.75 * (0.6 + 0.6 * Math.sin(Math.min(1, k * 1.2) * PI * 0.6)); u.wu.uF.value = 2 + 3 * k; u.wu.uA.value = 1 - es((k - 0.45) / 0.55); u.wall.visible = u.path.ground && k < 1;
      if (t > 2.1) { u.on = false; u.g.visible = false; }
    });
    // 身體與殘影：衝刺中全亮，結束後 0.22 秒內退掉；殘影沿著走過的路徑跟在後面
    var c = this.cur, last = c || this.lastU; if (c) { this.body = 1; this.lastU = c; } else if (this.body > 0) this.body = Math.max(0, this.body - dt / 0.22);
    if (this.body > 0 && last) {
      this.show(true); var L = Math.max(this.len, 0.5), here = at(last, last.k);
      this.skins.forEach(function (S) { S.u.uDir.value.set(last.dir.x, 0, last.dir.z); if (!S.k) { S.u.uFA.value = es(self.body); return; }
        var s = last.k - S.k * 0.85 / L * (0.35 + 0.65 * self.body), q = at(last, Math.max(0, s)); S.u.uOff.value.set(q.x - here.x, q.y - here.y, q.z - here.z); S.u.uFA.value = s < -0.02 ? 0 : self.body * [0, 0.8, 0.55, 0.34][S.k]; });
    } else if (!this.warmN && this.shown) { this.show(false); this.lastU = null; }
  };
  P.dispose = function () { this.drop(); this.o.scene.remove(this.g); this.g.traverse(function (m) { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); this.units = []; };
  NS.FireDash = FireDash;
})(window);
