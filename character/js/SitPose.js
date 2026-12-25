/*!
 * SitPose — 坐姿貼合：Q 版短腿坐任何椅子都不穿圖（釣魚椅、世界樹辦公椅、之後的造型椅共用）
 *
 *   var sit = new MFChar.SitPose(THREE, player);
 *   sit.begin(MFChar.Chairs.fishing, { arms: true });   // arms＝手放在大腿上（釣魚時由釣魚動作控制，不要開）
 *   sit.place(x, y, z, yaw, scaleXYZ);                  // 椅子的世界位置、方向、縮放
 *   sit.update(dt, weight);                             // 每格在角色動作更新之後呼叫
 *   sit.end(fade);                                      // 站起來
 *
 * 做法：1. 量角色大腿、小腿長度，讓膝蓋剛好在椅面前緣外面，小腿直接垂在椅子前方；腿短就往前坐，不是把腿塞進椅面。
 *       2. 衣服、背包、斗篷比骨架寬，用頂點著色器把仍在椅面下、椅背後、扶手外的頂點推回椅面上／椅背前。
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {};
  var THIGH = 0.045, SHIN = 0.055;                       // 大腿半徑（關節到椅面）、小腿半徑（關節到椅面前緣）
  var HEAD = "uniform mat4 uSitM;\nuniform vec4 uSitA;\nuniform vec4 uSitB;\nuniform vec4 uSitC;\n";
  var BODY = [
    "if (uSitA.x > 0.5) {",
    "  vec3 sc = (uSitM * (modelMatrix * vec4(transformed, 1.0))).xyz, sq = sc;",
    "  if (abs(sc.x) < uSitB.w + 0.2 && sc.z > uSitC.y && sc.z < uSitA.y + 0.01 && sc.y > -0.1 && sc.y < uSitC.z) {",
    "    if (sc.y < uSitC.x) sq.x = clamp(sc.x, -uSitB.w, uSitB.w);",                                   // 扶手內側
    "    float sy = uSitA.z + uSitA.w * (uSitA.y - sq.z);",                                                // 椅面高度
    "    if (sq.y < sy) { if (uSitA.y - sq.z < sy - sq.y) sq.z = uSitA.y + 0.012; else sq.y = sy; }",      // 椅面下：近的一邊推出去（往前垂或往上貼）
    "    sq.z = max(sq.z, uSitB.x + uSitB.z * (sq.y - uSitB.y));",                                         // 椅背前
    "    transformed += ((sq - sc) * mat3(uSitM)) * mat3(modelMatrix) / dot(modelMatrix[0].xyz, modelMatrix[0].xyz);",
    "  }",
    "}", ""].join("\n");

  function SitPose(THREE, player) {
    this.T = THREE; this.pl = player; this.active = false; this.fade = 0; this.v = []; for (var i = 0; i < 6; i++) this.v.push(new THREE.Vector3());
    this.q = [0, 1, 2, 3].map(function () { return new THREE.Quaternion(); }); this.m = new THREE.Matrix4();
    this.u = { uSitM: { value: new THREE.Matrix4() }, uSitA: { value: new THREE.Vector4() }, uSitB: { value: new THREE.Vector4() }, uSitC: { value: new THREE.Vector4() } };
  }
  var P = SitPose.prototype;

  /** 角色的腿：大腿、小腿長度與腳踝高度（公尺） */
  SitPose.legs = function (THREE, rig) {
    var B = rig.bones, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); rig.root.updateWorldMatrix(true, true);
    B.LeftUpLeg.getWorldPosition(a); B.LeftLeg.getWorldPosition(b); B.LeftFoot.getWorldPosition(c);
    return { thigh: a.distanceTo(b), shin: b.distanceTo(c), ankle: c.y - rig.root.getWorldPosition(a).y };
  };
  /** 隨身椅：依小腿長度選縮放，讓腳踩得到地 → [x, y, z] */
  SitPose.fit = function (def, legs) {
    if (!def.fit) return [1, 1, 1]; var s = Math.min(def.fit[1], Math.max(def.fit[0], (legs.shin + legs.ankle - THIGH) / def.seat.top)); return [s * (def.wide || 1), s, s];
  };
  /** 臀部關節在椅子座標的前後位置 */
  SitPose.hipZ = function (def, legs, s) { return def.seat.front * s[2] + SHIN - legs.thigh; };

  P.patch = function (rig) {                             // 角色材質加上「不穿過椅子」；斗篷等晚載入的效果蓋掉時會自動補回
    var u = this.u; rig.root.traverse(function (o) {
      if (!o.isSkinnedMesh) return; (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) {
        if (m.__sit && m.onBeforeCompile === m.__sit) return;
        var old = m.onBeforeCompile, key = m.hasOwnProperty("customProgramCacheKey") ? m.customProgramCacheKey : null;
        m.__sit = m.onBeforeCompile = function (sh, r) {
          old.call(this, sh, r); for (var k in u) sh.uniforms[k] = u[k];
          sh.vertexShader = HEAD + sh.vertexShader.replace("#include <project_vertex>", BODY + "#include <project_vertex>");
        };
        m.customProgramCacheKey = function () { return (key ? key.call(m) : old.toString()) + "|sit1"; }; m.needsUpdate = true;
      });
    });
  };
  P.take = function (rig) {
    var T = this.T, B = rig.bones, y = this.pl.object.rotation.y, iq = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -y), self = this;
    this.rig = rig; this.base = rig.root.position.clone(); this.legs = SitPose.legs(T, rig); this.foot = {}; this.hid = [];
    ["Left", "Right"].forEach(function (s) { self.foot[s] = iq.clone().multiply(B[s + "Foot"].getWorldQuaternion(new T.Quaternion())); });   // 站著時腳掌的方向：坐下後腳掌也保持平放
    ["staff", "book"].forEach(function (k) { var p = rig.props && rig.props[k]; if (p && p.visible) { p.visible = false; self.hid.push(p); } });      // 導師的法杖、書先收起來
    var pr = rig.props; if (pr && this.hid.length) { this.hold = pr.hold; pr.hold = false; if (pr.bareHands) pr.bareHands(true); this.pr = pr; }
    this.shoes(rig);
  };
  /** 有些模型的鞋底有幾個點誤綁到脊椎，坐下時會被拉成尖刺：改綁到同側的腳（每個模型只做一次） */
  P.shoes = function (rig) {
    var T = this.T, B = rig.bones;
    rig.root.traverse(function (m) {
      if (!m.isSkinnedMesh || m.geometry.userData.shoes || m.geometry.attributes.position.count < 500) return; var g = m.geometry; g.userData.shoes = true;
      var bs = m.skeleton.bones, L = bs.indexOf(B.LeftFoot), R = bs.indexOf(B.RightFoot), H = bs.indexOf(B.Hips), bi = m.bindMatrix.clone().invert(); if (L < 0 || R < 0 || H < 0) return;
      var at = function (k) { return new T.Vector3().setFromMatrixPosition(m.skeleton.boneInverses[k].clone().invert()).applyMatrix4(bi); };      // 骨頭在原始模型裡的位置（和現在的動作無關）
      var l = at(L), r = at(R), up = at(H).sub(l.clone().add(r).multiplyScalar(0.5)).normalize(), v = new T.Vector3(), I = g.attributes.skinIndex, W = g.attributes.skinWeight, P = g.attributes.position, bad = bs.map(function (b) { return /Spine/.test(b.name); }), n = 0;
      for (var i = 0; i < P.count; i++) {
        var hit = false, k; for (k = 0; k < 4; k++) if (W.array[i * 4 + k] > 0.02 && bad[I.array[i * 4 + k]]) hit = true; if (!hit) continue;
        v.fromBufferAttribute(P, i); if (v.clone().sub(l).dot(up) > 0) continue;                                                             // 腳踝以下才改
        var f = v.distanceTo(l) < v.distanceTo(r) ? L : R; for (k = 0; k < 4; k++) if (bad[I.array[i * 4 + k]]) I.array[i * 4 + k] = f; n++;
      }
      if (n) I.needsUpdate = true;
    });
  };
  P.begin = function (def, o) {
    var rig = this.pl.rig; if (this.rig) this.release(); if (!rig || !rig.bones || !rig.bones.LeftUpLeg) return false;
    this.def = def; this.o = o || {}; this.take(rig); this.active = true; this.s = SitPose.fit(def, this.legs); return true;
  };
  P.place = function (x, y, z, yaw, s) {
    var d = this.def, u = this.u; s = this.s = s || this.s; this.at = [x, y, z]; this.yaw = yaw;
    this.m.makeRotationY(yaw).setPosition(x, y, z); u.uSitM.value.copy(this.m).invert();
    u.uSitA.value.set(0, d.seat.front * s[2], d.seat.top * s[1], (d.seat.slope || 0) * s[1] / s[2]);
    u.uSitB.value.set(d.back.z * s[2], d.back.y * s[1], d.back.slope * s[2] / s[1], d.side * s[0]);
    u.uSitC.value.set(d.arm * s[1], d.back.z * s[2] - 0.6, 1.6, 0);
  };
  P.aim = function (bone, child, x, y, z, k) {           // 把骨頭轉到世界方向（不依賴骨頭軸向，任何骨架都能用）
    if (!bone || !child) return; var a = this.v[0], b = this.v[1], q = this.q; bone.getWorldPosition(a); child.getWorldPosition(b); b.sub(a).normalize(); a.set(x, y, z).normalize();
    q[0].setFromUnitVectors(b, a); if (k < 1) q[0].slerp(q[3].set(0, 0, 0, 1), 1 - k); bone.getWorldQuaternion(q[1]); q[0].multiply(q[1]); bone.parent.getWorldQuaternion(q[2]); bone.quaternion.copy(q[2].invert().multiply(q[0])); bone.updateMatrixWorld(true);
  };
  P.update = function (dt, k) {
    if (!this.active) { if (this.fade > 0 && this.rig) { this.ft += dt; var f = Math.min(1, this.ft / this.fade); this.rig.root.position.lerpVectors(this.from, this.base, f * f * (3 - 2 * f)); if (f >= 1) { this.fade = 0; this.rig = null; } } return; }
    if (this.pl.rig !== this.rig) { var o = this.o; this.release(); if (!this.pl.rig || !this.pl.rig.bones) return; this.take(this.pl.rig); this.o = o; }   // 坐著時換角色
    if (k == null) k = 1; var self = this, rig = this.rig, B = rig.bones, F = [Math.sin(this.yaw), Math.cos(this.yaw)], R = [Math.cos(this.yaw), -Math.sin(this.yaw)];
    this.patch(rig); this.u.uSitA.value.x = k > 0.6 ? 1 : 0; this.pl.object.updateMatrixWorld(true);
    var dir = function (b, c, side, y, fwd) { self.aim(b, c, R[0] * side + F[0] * fwd, y, R[1] * side + F[1] * fwd, k); };
    ["Left", "Right"].forEach(function (s) {
      var sg = s === "Left" ? 1 : -1, ft = B[s + "Foot"], q = self.q;
      dir(B[s + "UpLeg"], B[s + "Leg"], sg * 0.1, -0.02, 1); dir(B[s + "Leg"], ft, 0, -1, 0.1);
      q[0].setFromAxisAngle(self.v[2].set(0, 1, 0), self.yaw).multiply(self.foot[s]); ft.parent.getWorldQuaternion(q[1]); ft.quaternion.slerp(q[1].invert().multiply(q[0]), k); ft.updateMatrixWorld(true);
      if (self.o.arms && !self.pl.anim.upperName) { dir(B[s + "Arm"], B[s + "ForeArm"], sg * 0.32, -1, 0.3); dir(B[s + "ForeArm"], B[s + "Hand"], -sg * 0.3, -0.35, 1); }
    });
    // 臀部放到椅面上：前後由大腿長度決定，膝蓋剛好在前緣外
    var a = this.v[2], b = this.v[3], c = this.v[4], def = this.def, s = this.s, hz = SitPose.hipZ(def, this.legs, s);
    B.LeftUpLeg.getWorldPosition(a); B.RightUpLeg.getWorldPosition(b); a.add(b).multiplyScalar(0.5); rig.root.getWorldPosition(c);
    c.x += this.at[0] + F[0] * hz - a.x; c.z += this.at[2] + F[1] * hz - a.z; c.y += this.at[1] + def.seat.top * s[1] + THIGH - a.y; rig.root.parent.worldToLocal(c);
    rig.root.position.copy(this.base).lerp(c, k); rig.root.updateMatrixWorld(true);
  };
  P.release = function () { this.hid.forEach(function (m) { m.visible = true; }); this.hid = []; if (this.pr) { this.pr.hold = this.hold; if (this.pr.bareHands) this.pr.bareHands(false); this.pr = null; } if (this.rig) this.rig.root.position.copy(this.base); this.u.uSitA.value.x = 0; this.rig = null; this.fade = 0; };
  P.end = function (fade) {
    if (!this.active) return; this.active = false; this.from = this.rig.root.position.clone(); var r = this.rig, b = this.base; this.release();
    if (fade && this.pl.rig === r) { this.rig = r; this.base = b; r.root.position.copy(this.from); this.fade = fade; this.ft = 0; }
  };
  NS.SitPose = SitPose;
})(window);
