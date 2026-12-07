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
  function makeStaff(THREE) {
    var g = new THREE.Group(); g.name = "Prop_staff";
    var wood = std(THREE, 0x7a4b2a, { roughness: 0.8 }), wrap = std(THREE, 0xa86a3c, { roughness: 0.85 });
    var gold = std(THREE, 0xd9a93f, { roughness: 0.35, metalness: 0.55 });
    var bottom = -0.3, top = 0.5;                                   // 握把在下方約三分之一
    // 杖身：下細上粗、微微不規則的木頭
    var pts = [], n = 14;
    for (var i = 0; i <= n; i++) { var t = i / n, y = bottom + (top - bottom) * t; pts.push(new THREE.Vector2(0.0105 + 0.006 * t + 0.0012 * Math.sin(t * 19), y)); }
    var shaft = new THREE.Mesh(new THREE.LatheGeometry(pts, 10), wood); g.add(shaft);
    // 底部金色杖尾
    var cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.011, 0.025, 12), gold); cap.position.y = bottom - 0.008; g.add(cap);
    // 綁繩握把
    for (var k = 0; k < 9; k++) {
      var ring = new THREE.Mesh(new THREE.TorusGeometry(0.0128, 0.0032, 6, 14), wrap);
      ring.rotation.x = Math.PI / 2; ring.position.y = -0.11 + k * 0.012; g.add(ring);
    }
    // 金色雕紋帶
    [0.18, 0.3, 0.42].forEach(function (y) {
      var band = new THREE.Mesh(new THREE.TorusGeometry(0.0158, 0.0022, 6, 16), gold); band.rotation.x = Math.PI / 2; band.position.y = y; g.add(band);
    });
    // 金球
    var ball = new THREE.Mesh(new THREE.SphereGeometry(0.024, 16, 12), gold); ball.position.y = top + 0.015; g.add(ball);
    // 金色爪托（5 根彎爪抱住水晶）
    for (var c = 0; c < 5; c++) {
      var a = c / 5 * Math.PI * 2;
      var curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(Math.cos(a) * 0.012, top + 0.03, Math.sin(a) * 0.012),
        new THREE.Vector3(Math.cos(a) * 0.04, top + 0.06, Math.sin(a) * 0.04), new THREE.Vector3(Math.cos(a) * 0.022, top + 0.11, Math.sin(a) * 0.022));
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.0035, 5, false), gold));
    }
    // 綠水晶：拉長的六角水晶，會發光
    var cm = new THREE.MeshStandardMaterial({ color: lin(THREE, 0x1f9e55), emissive: lin(THREE, 0x23d06a), emissiveIntensity: 0.55, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.92 });
    var body = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.07, 6), cm); body.position.y = top + 0.085;
    var tip = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.05, 6), cm); tip.position.y = top + 0.145;
    var bot = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.03, 6), cm); bot.rotation.x = Math.PI; bot.position.y = top + 0.035;
    g.add(body, tip, bot);
    g.userData.crystal = cm;
    return g;
  }

  /** 魔法書：原點在書背中間，書立著，封面朝 +Z */
  function makeBook(THREE, base) {
    var g = new THREE.Group(); g.name = "Prop_book";
    var W = 0.1, H = 0.14, D = 0.03;
    var green = std(THREE, 0x2f7d3e, { roughness: 0.7 }), pages = std(THREE, 0xf1e6c8, { roughness: 0.9 });
    var cover = std(THREE, 0xffffff, { roughness: 0.6 });
    var tex = new THREE.TextureLoader().load((base || "models/") + "prop_book_cover.jpg?v=1");
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    cover.map = tex;
    // 材質順序：+x（書口）、-x（書背）、+y、-y（書頁上下緣）、+z（封面）、-z（封底）
    var box = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), [pages, green, pages, pages, cover, green]);
    box.position.x = W / 2; g.add(box);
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

  function fingerBones(root, side) {
    var out = {};
    root.traverse(function (o) {
      var m = /(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)(\d)$/.exec(o.name.replace(/^mixamorig:?/, ""));
      if (m && m[1] === side && +m[3] <= 3) { (out[m[2]] = out[m[2]] || [])[+m[3] - 1] = o; }
    });
    return out;
  }

  /**
   * 握拳：依站姿算每根手指往掌心彎的軸（骨頭 local），之後每幀設成「站姿 × 彎曲」。
   * amount：0 張開～1 握緊。回傳 {palm 掌心法線, center 握拳中心}（世界座標，站姿時）
   */
  function makeFist(THREE, rig, side, amount, active) {
    var B = rig.bones, hand = B[side + "Hand"], F = fingerBones(rig.root, side);
    if (!hand || !F.Middle || !F.Index || !F.Pinky) return null;
    rig.root.updateMatrixWorld(true);
    var wp = function (o) { return o.getWorldPosition(new THREE.Vector3()); };
    var d = wp(F.Middle[1] || F.Middle[0]).sub(wp(F.Middle[0])).normalize();          // 手指方向
    var across = wp(F.Index[0]).sub(wp(F.Pinky[0])).normalize();
    var n = new THREE.Vector3().crossVectors(d, across).normalize();                    // 掌心法線（兩個方向之一）
    var hips = wp(B.Hips), hp = wp(hand), toBody = hips.clone().sub(hp); toBody.y = 0;
    if (n.dot(toBody) < 0) n.negate();                                                  // 站姿時掌心朝身體
    var axis = new THREE.Vector3().crossVectors(n, d).normalize();                     // 繞這個軸轉 +角度＝往掌心彎
    var test = d.clone().applyAxisAngle(axis, 0.5); if (test.dot(n) < 0) axis.negate();
    var ANG = { Thumb: [0.35, 0.45, 0.4], Index: [1.05, 1.35, 0.9], Middle: [1.1, 1.4, 0.95], Ring: [1.15, 1.4, 0.95], Pinky: [1.2, 1.4, 0.95] };
    var list = [];
    Object.keys(F).forEach(function (k) {
      F[k].forEach(function (b, i) {
        if (!b) return;
        var wq = b.getWorldQuaternion(new THREE.Quaternion());
        var ax = axis.clone();
        if (k === "Thumb") ax = n.clone().cross(across).normalize().multiplyScalar(axis.dot(n.clone().cross(across)) >= 0 ? 1 : -1);
        var la = ax.applyQuaternion(wq.clone().invert()).normalize();
        list.push({ b: b, rest: b.quaternion.clone(), axis: la, ang: ANG[k][i] });
      });
    });
    var tmp = new THREE.Quaternion();
    var st = { amount: amount };
    hook(hand, function () {
      if (!active()) return;
      for (var i = 0; i < list.length; i++) { var f = list[i]; f.b.quaternion.copy(f.rest).multiply(tmp.setFromAxisAngle(f.axis, f.ang * st.amount)); }
    });
    var center = wp(F.Middle[0]).lerp(wp(F.Middle[1] || F.Middle[0]), 0.5).addScaledVector(n, 0.018);
    return { state: st, palm: n, dir: d, axis: axis, center: center };
  }

  /** 讓骨頭指向角色座標的某個方向（只在 active 時） */
  function aimHook(THREE, rig, bone, child, dirRoot, active) {
    var c = child.position.clone().normalize(), pq = new THREE.Quaternion(), cq = new THREE.Quaternion(), rq = new THREE.Quaternion(), v = new THREE.Vector3(), t = new THREE.Vector3(), dq = new THREE.Quaternion();
    hook(bone, function () {
      if (!active()) return;
      bone.parent.getWorldQuaternion(pq); rig.root.getWorldQuaternion(rq);
      cq.copy(pq).multiply(bone.quaternion);
      v.copy(c).applyQuaternion(cq); t.copy(dirRoot).applyQuaternion(rq).normalize();
      dq.setFromUnitVectors(v.normalize(), t); cq.premultiply(dq);
      bone.quaternion.copy(pq.invert().multiply(cq));
    });
  }

  /** 手的朝向：手指（張開時）指向 fingerDir、握拳軸指向 axisDir（角色座標） */
  function handHook(THREE, rig, hand, info, fingerDir, axisDir, active) {
    var rq0 = rig.root.getWorldQuaternion(new THREE.Quaternion()).invert();
    var hq0 = hand.getWorldQuaternion(new THREE.Quaternion());
    var d0 = info.dir.clone().applyQuaternion(rq0), a0 = info.axis.clone().applyQuaternion(rq0);   // 站姿（角色座標）
    var restRel = rq0.clone().multiply(hq0);                                                          // 手相對角色的站姿旋轉
    function basis(x, y) { var X = x.clone().normalize(), Z = new THREE.Vector3().crossVectors(X, y).normalize(), Y = new THREE.Vector3().crossVectors(Z, X); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); }
    var R = basis(fingerDir, axisDir).multiply(basis(d0, a0).invert());
    var targetRel = R.multiply(restRel);
    var pq = new THREE.Quaternion(), rq = new THREE.Quaternion();
    hook(hand, function () {
      if (!active()) return;
      hand.parent.getWorldQuaternion(pq); rig.root.getWorldQuaternion(rq);
      hand.quaternion.copy(pq.invert().multiply(rq).multiply(targetRel));
    });
  }

  function attach(THREE, rig, list, opts) {
    opts = opts || {};
    var B = rig.bones, root = rig.root, props = rig.props || {};
    var V = function (x, y, z) { return new THREE.Vector3(x, y, z); };
    // 角色座標：面向 +Z、左手在 +X、上 +Y
    props.hold = true;
    var holding = function () { return props.hold && (!props.holdFn || props.holdFn()); };
    root.updateMatrixWorld(true);
    var rs = root.getWorldScale(new THREE.Vector3());

    var wantStaff = list.indexOf("staff") >= 0 && B.RightHand, wantBook = list.indexOf("book") >= 0 && B.LeftHand;
    var fR = wantStaff ? makeFist(THREE, rig, "Right", 1, function () { return true; }) : null;
    var fL = wantBook ? makeFist(THREE, rig, "Left", 0.35, function () { return true; }) : null;
    // 拿法杖：右上臂稍往前、手肘彎、拳頭在腰側前方，握拳軸直立
    if (fR) {
      aimHook(THREE, rig, B.RightArm, B.RightForeArm, V(-0.28, -0.93, 0.22), holding);
      aimHook(THREE, rig, B.RightForeArm, B.RightHand, V(-0.12, 0.05, 1), holding);
      handHook(THREE, rig, B.RightHand, fR, V(0.75, 0, 0.45), V(0, 1, 0), holding);
    }
    // 抱書：左上臂往下、前臂橫在身體前側往內，掌心朝上托住書
    if (fL) {
      aimHook(THREE, rig, B.LeftArm, B.LeftForeArm, V(0.3, -0.92, 0.12), holding);
      aimHook(THREE, rig, B.LeftForeArm, B.LeftHand, V(-0.45, 0.25, 0.85), holding);
      handHook(THREE, rig, B.LeftHand, fL, V(-0.55, 0.1, 0.8), V(0.35, 0, -0.2), holding);
    }
    // 套用拿道具的姿勢，再把道具對準
    root.updateMatrixWorld(true);
    var rq = root.getWorldQuaternion(new THREE.Quaternion());
    if (fR) {
      var st = makeStaff(THREE);
      var F = fingerBones(root, "Right");
      var c = F.Middle[0].getWorldPosition(new THREE.Vector3()).lerp(F.Middle[1].getWorldPosition(new THREE.Vector3()), 0.6);
      var hp = B.RightHand.getWorldPosition(new THREE.Vector3());
      var ax = V(0, 1, 0).applyQuaternion(rq);
      // 拳頭中心：指根和第二節中間，往掌心內側（遠離手背）一點
      var palmN = c.clone().sub(hp); palmN.sub(ax.clone().multiplyScalar(palmN.dot(ax))).normalize();
      c.addScaledVector(palmN, -0.004 * rs.x);
      var off = opts.staffGrip != null ? opts.staffGrip : 0.0;       // 握把高度微調（往上＋）
      c.addScaledVector(ax, off * rs.x);
      mount(THREE, B.RightHand, st, c, rq.clone(), rs.x);
      props.staff = st;
    }
    if (fL) {
      var bk = makeBook(THREE, opts.base);
      var lh = B.LeftHand.getWorldPosition(new THREE.Vector3()), F2 = fingerBones(root, "Left");
      var tip = F2.Middle[1].getWorldPosition(new THREE.Vector3());
      var p = lh.clone().lerp(tip, 0.5).add(V(0, 0.075, -0.02).applyQuaternion(rq).multiplyScalar(rs.x));
      // 書立著、封面朝前並稍微朝外，書背靠近身體中線
      var q = rq.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), 0.35)).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -0.08));
      mount(THREE, B.LeftHand, bk, p.add(V(-0.05, 0, 0).applyQuaternion(q).multiplyScalar(rs.x)), q, rs.x);
      props.book = bk;
    }
    props.glow = function (k) { if (props.staff) props.staff.userData.crystal.emissiveIntensity = 0.55 * (k == null ? 1 : k); };
    rig.props = props;
    return props;
  }

  NS.Props = { attach: attach, makeStaff: makeStaff, makeBook: makeBook };
})(window);
