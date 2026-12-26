/*!
 * MFWorld Tree Night — 世界樹浮島的夜間點光：入口小路矮燈、樹根發光菇、螢火蟲、觀景台邊緣暖光圈，2026-12-26
 *   c.treeNight({ x, z, y 島的高度, rot, gnd(a,b) 島面相對高度或 null, paths [[[a,b]…]…] 小路, roots [[a,b]…] 樹根旁的位置, gate [a,b], shell 觀景台外圈, deck, clear(a,b) 該處是否走得到 })
 *   座標 a、b 都是樹心座標（公尺）。由 world-tree-isle.js 呼叫。全部是材質發光，沒有真正的燈光、沒有碰撞；白天不亮（矮燈與小菇仍看得到）。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld; if (!NS || !NS.Ctx) return;
  NS.Ctx.prototype.treeNight = function (o) {
    var c = this, THREE = c.THREE, low = c.low || c.phone, r = NS.util.rng(977), i, uN = { value: 0 }, uT = { value: 0 }, GOLD = [1.0, 0.62, 0.22], TEAL = [0.16, 0.82, 0.78], V3 = THREE.Vector3;
    var G = new THREE.Group(); G.name = "TreeNight"; G.position.set(o.x, o.y, o.z); G.rotation.y = o.rot; c.live.add(G);
    var halo = { p: [], c: [], s: [], h: [] }, pool = { p: [], c: [], u: [], i: [] };   // halo＝光點與螢火蟲、pool＝照在地上的光
    var dot = function (x, y, z, col, s, ph) { halo.p.push(x, y, z); halo.c.push(col[0], col[1], col[2]); halo.s.push(s); halo.h.push(ph || 0); };
    var patch = function (a, b, R, col, k) {   // 貼著地形的光暈
      var n = 6, st = pool.p.length / 3, y0 = o.gnd(a, b); for (var v = 0; v <= n; v++) for (var u = 0; u <= n; u++) { var x = (u / n * 2 - 1), z = (v / n * 2 - 1), g = o.gnd(a + x * R, b + z * R); if (g == null || Math.abs(g - y0) > R * 0.8) g = y0; pool.p.push(a + x * R, g + 0.14, b + z * R); pool.u.push(x, z); pool.c.push(col[0] * k, col[1] * k, col[2] * k); if (u < n && v < n) { var m = st + v * (n + 1) + u; pool.i.push(m, m + n + 1, m + 1, m + 1, m + n + 1, m + n + 2); } } };
    var inst = function (geo, mat, list, nm) { if (!list.length) return; var im = new THREE.InstancedMesh(geo, mat, list.length), d = new THREE.Object3D(); list.forEach(function (e, k) { d.position.set(e[0], e[1], e[2]); d.rotation.set(e[5] || 0, e[4] || 0, e[6] || 0); d.scale.setScalar(e[3]); d.updateMatrix(); im.setMatrixAt(k, d.matrix); }); im.frustumCulled = false; im.name = nm; G.add(im); return im; };

    // ── 1. 入口小路：左右交錯的木樁矮燈，大門兩側各一盞較大的 ──
    var lamps = [], P = [].concat.apply([], o.paths || []), acc = 0, side = 1, lamp = function (a, b, s) { var g = o.gnd(a, b); if (g == null) return false; lamps.push([a, g - 0.05, b, s, r() * 6]); dot(a, g + 1.02 * s, b, GOLD, 3.4 * s, 0); patch(a, b, 3.4 * s, GOLD, 0.50); return true; };
    (o.paths || []).forEach(function (P) { acc = 2; for (i = 1; i < P.length; i++) { var dx = P[i][0] - P[i - 1][0], dz = P[i][1] - P[i - 1][1], L = Math.hypot(dx, dz) || 1; acc += L; if (acc < 5.6 || Math.hypot(P[i][0] - o.gate[0], P[i][1] - o.gate[1]) < 4) continue; for (var t = 0; t < 2; t++) { var off = 2.25, a = P[i][0] - dz / L * off * side, b = P[i][1] + dx / L * off * side; side = -side; if (o.clear(a, b) && lamps.every(function (q) { return Math.hypot(q[0] - a, q[2] - b) > 4; }) && lamp(a, b, 1)) { acc = 0; break; } } } });
    if (o.pier) [-1, 1].forEach(function (k) { var Q = o.pier, u = Q.len - 1.0, v = k * (Q.w / 2 - 0.15), a = Q.a + Q.dx * u + Q.dz * v, b = Q.b + Q.dz * u - Q.dx * v; lamps.push([a, Q.y - 0.02, b, 0.85, 0]); dot(a, Q.y + 0.87, b, GOLD, 2.9, 0); });
    var gl = Math.hypot(o.gate[0], o.gate[1]), gx = o.gate[1] / gl, gz = -o.gate[0] / gl; [-3.4, 3.4].forEach(function (k) { lamp(o.gate[0] + gx * k, o.gate[1] + gz * k, 1.5); });
    var postM = new THREE.MeshStandardMaterial({ color: 0x5b3d22, roughness: 0.9 }), bulbM = new THREE.MeshStandardMaterial({ color: 0xd99a4a, emissive: 0xff8f24, emissiveIntensity: 0.1, roughness: 0.5 });
    var post = new THREE.CylinderGeometry(0.075, 0.115, 0.86, 7); post.translate(0, 0.43, 0); var bulb = new THREE.SphereGeometry(0.165, 10, 8); bulb.scale(1, 1.25, 1); bulb.translate(0, 1.02, 0); var hat = new THREE.ConeGeometry(0.27, 0.16, 8); hat.translate(0, 1.27, 0);
    inst(post, postM, lamps, "tn-post"); inst(hat, postM, lamps, "tn-hat"); inst(bulb, bulbM, lamps, "tn-bulb");

    // ── 2. 樹根旁的發光菇：一叢 3～5 朵 ──
    var caps = [], n = 0; (o.roots || []).forEach(function (q) { var g0 = o.gnd(q[0], q[1]); if (g0 == null || (low && n++ % 2)) return; var K = 3 + Math.floor(r() * 3), big = 0.8 + r() * 0.6; for (var k = 0; k < K; k++) { var an = r() * 6.283, d = k ? 0.35 + r() * 0.65 : 0, a = q[0] + Math.cos(an) * d, b = q[1] + Math.sin(an) * d, g = o.gnd(a, b); if (g == null || Math.abs(g - g0) > 0.7) continue; caps.push([a, g - 0.04, b, big * (k ? 0.35 + r() * 0.4 : 1), r() * 6, (r() - 0.5) * 0.24, (r() - 0.5) * 0.24]); } dot(q[0], g0 + 0.6 * big, q[1], TEAL, 3.0 * big, 0); patch(q[0], q[1], 2.7 * big, TEAL, 0.34); });
    var stemM = new THREE.MeshStandardMaterial({ color: 0xe6dcc4, emissive: 0x2f9f95, emissiveIntensity: 0, roughness: 0.8 }), capM = new THREE.MeshStandardMaterial({ color: 0x4fa79c, emissive: 0x12b8ac, emissiveIntensity: 0.05, roughness: 0.45, side: THREE.DoubleSide });
    var stem = new THREE.CylinderGeometry(0.05, 0.085, 0.62, 6); stem.translate(0, 0.31, 0); var cap = new THREE.SphereGeometry(0.31, 12, 5, 0, 6.2832, 0, 1.45); cap.scale(1, 0.78, 1); cap.translate(0, 0.52, 0);
    inst(stem, stemM, caps, "tn-stem"); inst(cap, capM, caps, "tn-cap");

    // ── 3. 螢火蟲：小路與樹根附近慢慢飄，一明一滅 ──
    var spots = P.filter(function (q, i) { return i % 3 === 0; }).concat(o.roots || []); for (i = 0; i < (low ? 45 : 130) && spots.length; i++) { var q = spots[Math.floor(r() * spots.length)], fa = q[0] + (r() - 0.5) * 9, fb = q[1] + (r() - 0.5) * 9, fg = o.gnd(fa, fb); if (fg == null) continue; dot(fa, fg + 0.7 + r() * r() * 5, fb, [0.95, 0.92, 0.38], 0.34 + r() * 0.2, 1 + r() * 60); }
    var geo = function (g, a) { for (var k in a) g.setAttribute(k, new THREE.Float32BufferAttribute(a[k][0], a[k][1])); return g; }, sm = function (vs, fs, side) { return new THREE.ShaderMaterial({ uniforms: { uN: uN, uT: uT, uH: { value: 900 } }, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: side || THREE.FrontSide }); };
    var hg = geo(new THREE.BufferGeometry(), { position: [halo.p, 3], aC: [halo.c, 3], aS: [halo.s, 1], aP: [halo.h, 1] });
    var hm = sm("attribute vec3 aC; attribute float aS, aP; uniform float uT, uH; varying vec3 vC; varying float vF; void main() { vec3 p = position; float k = 1.0; vF = step(0.5, aP); if (aP > 0.5) { p += vec3(sin(uT * 0.31 + aP) * 1.6, sin(uT * 0.53 + aP * 2.1) * 0.7, cos(uT * 0.27 + aP * 1.7) * 1.6); k = smoothstep(0.1, 0.9, 0.5 + 0.5 * sin(uT * 1.3 + aP * 3.0)); } vC = aC * k; vec4 m = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = clamp(aS * uH / max(1.0, -m.z), 2.0, 190.0); }",
      "uniform float uN; varying vec3 vC; varying float vF; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; float g = pow(1.0 - d, 2.2); gl_FragColor = vec4(vC * (g * mix(0.55, 1.0, vF) + vF * smoothstep(0.35, 0.1, d)) * uN, 1.0); }");
    var pts = new THREE.Points(hg, hm); pts.frustumCulled = false; pts.name = "tn-halo"; pts.renderOrder = 4; G.add(pts); pts.onBeforeRender = function (rd) { hm.uniforms.uH.value = rd.domElement.height * 1.0; };
    var pg = geo(new THREE.BufferGeometry(), { position: [pool.p, 3], aC: [pool.c, 3], aU: [pool.u, 2] }); pg.setIndex(pool.i);
    var pm = sm("attribute vec3 aC; attribute vec2 aU; varying vec3 vC; varying vec2 vU; void main() { vC = aC; vU = aU; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", "uniform float uN; varying vec3 vC; varying vec2 vU; void main() { float d = min(1.0, length(vU)); gl_FragColor = vec4(vC * pow(1.0 - d, 1.6) * uN, 1.0); }", THREE.DoubleSide); pm.polygonOffset = true; pm.polygonOffsetFactor = pm.polygonOffsetUnits = -1; var pmM = new THREE.Mesh(pg, pm); pmM.name = "tn-pool"; pmM.frustumCulled = false; pmM.renderOrder = 3; G.add(pmM);

    // ── 4. 觀景台邊緣：一圈細暖光＋底面往樹幹漸暗的柔光（掛在觀景台外圈，7F 時一起隱藏） ──
    var rimM = null, R0 = 22.5, SG = low ? 72 : 144; if (o.shell) {
      rimM = new THREE.MeshStandardMaterial({ color: 0xa87838, emissive: 0xff9430, emissiveIntensity: 0.15, roughness: 0.5 }); var rim = new THREE.Mesh(new THREE.TorusGeometry(R0 + 0.03, 0.075, 6, SG), rimM); rim.rotation.x = Math.PI / 2; rim.position.y = -0.2; rim.name = "tn-rim"; o.shell.add(rim);
      var ug = new THREE.RingGeometry(15, R0, SG, 1), un = sm("varying float vR; void main() { vR = length(position.xy); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", "uniform float uN; varying float vR; void main() { float k = smoothstep(15.0, 22.5, vR); gl_FragColor = vec4(vec3(1.0, 0.58, 0.22) * (0.07 + 0.25 * k * k) * uN, 1.0); }", THREE.DoubleSide), um = new THREE.Mesh(ug, un); um.rotation.x = Math.PI / 2; um.position.y = -0.38; um.name = "tn-under"; o.shell.add(um);
    }
    var tod = function (T) { var k = (T && T.night) || 0; uN.value = k; pts.visible = pmM.visible = k > 0.02; if (um) um.visible = k > 0.02; bulbM.emissiveIntensity = 0.1 + 0.95 * k; capM.emissiveIntensity = 0.05 + 0.62 * k; stemM.emissiveIntensity = 0.25 * k; if (rimM) rimM.emissiveIntensity = 0.15 + 0.95 * k; }; tod(null); c.todHooks.push(tod);
    c.anims.push(function (t) { uT.value = t; });
    G.userData.stat = { lamps: lamps.length, caps: caps.length, pts: halo.s.length }; return G;
  };
})(window);
