/*!
 * WaterSkin — 水元素特殊技能 5「柔水化勁」：角色周身包覆一層緩慢流轉的透明水膜
 *   水膜＝把角色的蒙皮模型沿法線往外推一點再畫一次（骨架、斗篷飄動共用，不會脫離身體）；
 *   受到衝擊時從撞擊點泛起青碧色波紋（最多同時 4 圈），並往外噴出水珠
 * 用法：
 *   var s = new MFChar.WaterSkin({ THREE, scene, vfx, player, low });
 *   s.start(秒數)   s.hit(世界座標 {x,y,z}, 強度 0～1, 方向來源 {x,z})   s.update(dt)   s.stop()
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, N = 4;
  function c01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  var VS = "#include <common>\n#include <skinning_pars_vertex>\nuniform float uWT; uniform float uOut; uniform vec4 uH[4]; varying vec3 vWp; varying vec3 vWn; varying vec3 vWv; varying float vRip;\n" +
    "void main(){\n#include <beginnormal_vertex>\n#include <skinbase_vertex>\n#include <skinnormal_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\n" +
    " vec4 wp = modelMatrix * vec4(transformed, 1.0); vec3 wn = normalize(mat3(modelMatrix) * objectNormal); float rp = 0.0;\n" +
    " for (int i = 0; i < 4; i++){ float g = uH[i].w; if (g < 1.0) { float d = distance(wp.xyz, uH[i].xyz); rp += sin((d - g * 1.7) * 26.0) * exp(-pow((d - g * 1.7) * 5.0, 2.0)) * (1.0 - g); } }\n" +
    " float wv = 0.005 * sin(wp.y * 13.0 + uWT * 1.5) + 0.004 * sin((wp.x + wp.z) * 17.0 - uWT * 1.1);\n" +
    " wp.xyz += wn * (uOut * (0.024 + wv) + rp * 0.03); vRip = rp; vWp = wp.xyz; vWn = wn; vec4 e = viewMatrix * wp; vWv = cameraPosition - wp.xyz; gl_Position = projectionMatrix * e;\n}";
  var FS = "uniform float uWT; uniform float uWA; uniform float uBoost; uniform vec3 uC; varying vec3 vWp; varying vec3 vWn; varying vec3 vWv; varying float vRip; uniform float uMelt;\n" +
    "void main(){ float my = vWp.y - uC.y, ml = uMelt + 0.05 * sin(atan(vWp.z - uC.z, vWp.x - uC.x) * 5.0 + uWT * 3.0) + 0.02 * sin(vWp.x * 40.0); if (my > ml) discard; vec3 n = normalize(vWn), v = normalize(vWv); float f = 1.0 - abs(dot(n, v)); vec3 q = vWp - uC; float a = atan(q.z, q.x), y = q.y;\n" +
    " float s1 = sin(a * 2.0 + y * 7.0 - uWT * 0.9 + 0.8 * sin(y * 5.0 + uWT * 0.6)), s2 = sin(a * 3.0 - y * 9.0 + uWT * 0.7 + 0.9 * sin(a * 2.0 - uWT * 0.4));\n" +      // 緩慢繞身流轉的水流
    " float st = pow(0.5 + 0.5 * s1, 7.0) + 0.7 * pow(0.5 + 0.5 * s2, 9.0); float gl = pow(max(dot(reflect(-v, n), normalize(vec3(0.35, 0.85, 0.4))), 0.0), 22.0); float r = max(vRip, 0.0), rr = abs(vRip);\n" +
    " vec3 c = mix(vec3(0.02, 0.30, 0.62), vec3(0.30, 0.88, 1.0), clamp(f * f + st * 0.45, 0.0, 1.0)); c = mix(c, vec3(0.10, 1.0, 0.80), clamp(rr * 1.1, 0.0, 1.0)); c += vec3(0.75, 1.0, 1.0) * (gl * 0.8 + r * r * 0.5);\n" +
    " float al = 0.13 + 0.62 * pow(f, 1.8) + st * 0.20 + gl * 0.5 + rr * 0.75 + uBoost * 0.05; float me = exp(-(ml - my) * 22.0) * step(uMelt, 4.0); c = mix(c, vec3(0.80, 1.0, 1.0), me * 0.7); al += me * 0.7; gl_FragColor = vec4(c, clamp(al, 0.0, 0.94) * uWA);\n#include <encodings_fragment>\n}";

  function WaterSkin(o) { this.o = o; this.on = false; this.t = 0; this.T = 0; this.meshes = []; this.rig = null; this.h = []; for (var i = 0; i < N; i++) this.h.push(new o.THREE.Vector4(0, 0, 0, 1)); this.k = 0; this.u = { uWT: { value: 0 }, uWA: { value: 0 }, uOut: { value: 0 }, uBoost: { value: 0 }, uMelt: { value: 9 }, uC: { value: new o.THREE.Vector3() }, uH: { value: this.h } }; }
  var P = WaterSkin.prototype;
  /** 依目前造型建立水膜；換造型後重建 */
  P.build = function () {
    var T = this.o.THREE, self = this, rig = this.o.player.rig; if (!rig || this.rig === rig) return; this.drop(); this.rig = rig; var src = [];
    rig.root.traverse(function (m) { if (m.isSkinnedMesh && m.visible && m.geometry.attributes.normal && !m.userData.waterSkin) src.push(m); });
    src.forEach(function (m) {
      var mt0 = Array.isArray(m.material) ? m.material[0] : m.material, sh = { uniforms: {}, vertexShader: VS, fragmentShader: "#include <map_fragment>\n#include <common>" };
      try { if (mt0.onBeforeCompile) mt0.onBeforeCompile(sh, self.o.renderer); } catch (e) { sh.uniforms = {}; sh.vertexShader = VS; }      // 沿用原材質的頂點變形（斗篷飄動、坐姿），水膜才會貼著身體
      var U = {}; Object.keys(sh.uniforms).forEach(function (k) { if (sh.uniforms[k]) U[k] = sh.uniforms[k]; }); Object.keys(self.u).forEach(function (k) { U[k] = self.u[k]; });
      var mat = new T.ShaderMaterial({ uniforms: U, vertexShader: sh.vertexShader, fragmentShader: FS, transparent: true, depthWrite: false, skinning: true, toneMapped: false }), q = new T.SkinnedMesh(m.geometry, mat);
      q.userData.waterSkin = true; q.frustumCulled = false; q.renderOrder = 12; q.castShadow = q.receiveShadow = false; m.parent.add(q); q.position.copy(m.position); q.quaternion.copy(m.quaternion); q.scale.copy(m.scale); q.bind(m.skeleton, m.bindMatrix); q.bindMode = m.bindMode; self.meshes.push(q);
    });
  };
  P.drop = function () { this.meshes.forEach(function (q) { if (q.parent) q.parent.remove(q); q.material.dispose(); }); this.meshes = []; this.rig = null; };
  P.start = function (dur) {
    this.melt = 0; this.u.uMelt.value = 9; this.build(); this.on = true; this.t = 0; this.dur = dur; this.boost = 0; this.h.forEach(function (v) { v.w = 1; }); var C = this.o.player.controller.pos, T = this.o.THREE;
    var fx = this.o.fx; if (fx) { fx.ripple(C, 1.7, { dur: 1.1, teal: 0.6 }); fx.crown(C, 0.55, 0.55, { teal: 0.6, drops: 14 }); }
    else if (this.o.vfx) { this.o.vfx.converge({ to: new T.Vector3(C.x, C.y + 0.55, C.z), count: this.o.low ? 12 : 26, radius: 1.3, life: [0.3, 0.55], size: [0.11, 0.03], color: [0xd8fbff, 0x2fc8d8] }); this.o.vfx.shockwave({ pos: new T.Vector3(C.x, C.y + 0.08, C.z), color: 0x4fe0e8, r0: 0.2, r1: 1.5, dur: 0.6, opacity: 0.8 }); }
    this.hit({ x: C.x, y: C.y + 0.1, z: C.z }, 0);
  };
  P.stop = function () { var fx = this.o.fx, c0 = this.o.player.controller.pos; if (fx && this.on) { fx.drops({ x: c0.x, y: c0.y + 0.1, z: c0.z }, 26, { r0: 0.14, r1: 0.26, h: 0.95, speed: [0, 0.3], up: [-0.2, 0.4], floor: c0.y }); fx.ripple(c0, 1.2, { dur: 1.1, teal: 0.6 }); } if (fx && this.on && this.meshes.length) { this.on = false; this.melt = 0.001; this.u.uWA.value = 1; return; } this.on = false; this.melt = 0; this.u.uWA.value = 0; this.drop(); };
  /** 結束：水膜從頭往腳流下去（0.6 秒），流完才移除 */
  P.meltStep = function (dt) { if (!this.melt) return; this.melt += dt / 0.6; var c = this.o.player.controller.pos; this.u.uC.value.set(c.x, c.y, c.z); this.u.uWT.value += dt; this.u.uMelt.value = 1.25 * (1 - this.melt * this.melt); if (this.melt >= 1 || this.o.player.rig !== this.rig) { this.melt = 0; this.u.uWA.value = 0; this.drop(); } };
  /** 泛起波紋；k > 0 時往外噴水珠 */
  P.hit = function (p, k, from) {
    if (!this.on) return; var v = this.h[this.k = (this.k + 1) % N], T = this.o.THREE, vfx = this.o.vfx, C = this.o.player.controller.pos; v.set(p.x, p.y, p.z, 0); if (!k) return;
    if (this.o.fx) {                                            // 受擊：水珠往撞擊方向的反側甩出、腳下水波與水花
      var fx = this.o.fx, ox = p.x - C.x, oz = p.z - C.z, ol = Math.hypot(ox, oz) || 1, big = k >= 0.7; fx.drops(p, big ? 26 : 8, { r1: 0.1, speed: [0.5, 1.5], up: [0.8, 2.4], dir: { x: ox / ol * 1.6 * k, z: oz / ol * 1.6 * k }, floor: C.y });
      fx.ripple(C, big ? 2 : 1, { dur: big ? 1 : 0.7, teal: 1, a: big ? 1 : 0.7 }); if (big) { fx.crown(C, 0.7, 0.8, { teal: 1, drops: 12 }); fx.shell({ x: C.x, y: C.y, z: C.z }, 1.6, { dur: 0.5, teal: 1 }); } return;
    }
    if (!vfx) return;
    var n = Math.round((this.o.low ? 9 : 18) * k) + 3; vfx.burst({ pos: new T.Vector3(p.x, p.y, p.z), count: n, speed: [0.9, 2.6], life: [0.35, 0.75], size: [0.13, 0.03], color: [0xeafffa, 0x22d8c0], up: 1.5, drag: 1.8 });
    vfx.burst({ pos: new T.Vector3(C.x, C.y + 0.6, C.z), count: Math.round(n * 0.6), speed: [1.2, 2.8], life: [0.3, 0.6], size: [0.08, 0.02], color: [0xc8fff4, 0x1fb8e0], up: 0.5, drag: 2 });
    if (k >= 0.7) vfx.shockwave({ pos: new T.Vector3(C.x, C.y + 0.5, C.z), color: 0x2fe0c8, r0: 0.35, r1: 1.7, dur: 0.45, opacity: 0.85 });
  };
  P.update = function (dt) {
    if (!this.on) return false; this.t += dt; if (this.t >= this.dur) { this.stop(); return false; } if (this.o.player.rig !== this.rig) this.build();
    var u = this.u, C = this.o.player.controller, k = c01(this.t / 0.4), e = k * k * (3 - 2 * k), left = this.dur - this.t; u.uWT.value += dt; u.uOut.value = 1 + 2.2 * (1 - e); u.uWA.value = e * c01(left / 0.5) * (left < 1.6 ? 0.8 + 0.2 * Math.sin(this.t * 11) : 1); u.uC.value.set(C.pos.x, C.pos.y, C.pos.z);
    u.uBoost.value += ((this.boost ? 1 : 0) - u.uBoost.value) * Math.min(1, dt * 5); this.h.forEach(function (v) { if (v.w < 1) v.w = Math.min(1, v.w + dt * 1.25); });
    this.T += dt; var vfx = this.o.vfx, sp = Math.hypot(C.vel.x, C.vel.z);
    if (this.o.fx) { var run = this.boost && sp > 1; if (this.T > (run ? 0.16 : 0.45)) { this.T = 0; this.o.fx.drops({ x: C.pos.x, y: C.pos.y + 0.15, z: C.pos.z }, run ? 5 : 1, { r0: 0.18, r1: 0.26, h: 0.7, speed: [0, 0.3], up: [0, run ? 1 : 0.2], floor: C.pos.y, dir: run ? { x: -C.vel.x * 0.1, z: -C.vel.z * 0.1 } : null }); if (run && C.grounded !== false && !this.o.tai) this.o.fx.ripple(C.pos, 0.55, { dur: 0.7, teal: 0.8, a: 0.8 }); } return true; }      // 移動加速時一路踏出水波
    if (vfx && this.T > (this.boost && sp > 1 ? 0.05 : 0.4)) { this.T = 0; var a = Math.random() * 6.28; vfx.burst({ pos: new this.o.THREE.Vector3(C.pos.x + Math.cos(a) * 0.22, C.pos.y + 0.15 + Math.random() * 0.7, C.pos.z + Math.sin(a) * 0.22), count: 1, speed: [0.02, 0.15], life: [0.4, 0.7], size: [0.075, 0.02], color: [0xd8fff8, 0x2fc8e0], up: -0.2, drag: 1 }); }
    return true;
  };
  NS.WaterSkin = WaterSkin;
})(window);
