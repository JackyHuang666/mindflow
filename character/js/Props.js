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

  /** 世界座標轉骨頭 local，讓道具在目前（站姿）時是我們要的方向與位置 */
  function mount(THREE, bone, obj, worldPos, worldQuat, size) {
    bone.updateMatrixWorld(true);
    var bq = new THREE.Quaternion(), bs = new THREE.Vector3(); bone.getWorldQuaternion(bq); bone.getWorldScale(bs);
    obj.position.copy(bone.worldToLocal(worldPos.clone()));
    obj.quaternion.copy(bq.clone().invert().multiply(worldQuat));
    obj.scale.setScalar(size / bs.x);
    bone.add(obj);
  }

  /** 法杖保持大致直立：每幀把「跟著手轉」的方向和「角色直立」方向混合（k＝直立比例），跑跳時不會倒過來 */
  function stabilize(THREE, obj, root, k) {
    var q0 = obj.quaternion.clone(), hq = new THREE.Quaternion(), rq = new THREE.Quaternion(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
    var orig = obj.updateMatrixWorld;
    obj.userData.upright = k;
    obj.updateMatrixWorld = function (force) {
      var kk = obj.userData.upright;
      if (kk > 0 && obj.parent) {
        obj.parent.getWorldQuaternion(hq); root.getWorldQuaternion(rq);
        qa.copy(hq).multiply(q0);                 // 跟著手
        qb.copy(qa).slerp(rq, kk);                // 往直立靠
        obj.quaternion.copy(hq.invert().multiply(qb));
      }
      return orig.call(obj, force);
    };
  }

  function attach(THREE, rig, list, opts) {
    opts = opts || {};
    var B = rig.bones, root = rig.root, props = rig.props || {};
    root.updateMatrixWorld(true);
    var rq = new THREE.Quaternion(); root.getWorldQuaternion(rq);
    var rs = new THREE.Vector3(); root.getWorldScale(rs);
    function palm(side) {
      var h = B[side + "Hand"], m = B[side + "HandMiddle1"] || B[side + "HandIndex1"];
      var a = new THREE.Vector3(), b = new THREE.Vector3(); h.getWorldPosition(a);
      if (m) { m.getWorldPosition(b); a.lerp(b, 0.55); }
      return a;
    }
    if (list.indexOf("staff") >= 0 && B.RightHand) {
      var st = makeStaff(THREE);
      mount(THREE, B.RightHand, st, palm("Right"), rq.clone(), rs.x);        // 直立
      stabilize(THREE, st, root, opts.upright != null ? opts.upright : 0.8);
      props.staff = st;
    }
    if (list.indexOf("book") >= 0 && B.LeftHand) {
      var bk = makeBook(THREE, opts.base);
      var q = rq.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2));   // 封面朝外側
      var p = palm("Left");
      mount(THREE, B.LeftHand, bk, p, q, rs.x);
      props.book = bk;
    }
    props.glow = function (k) { if (props.staff) props.staff.userData.crystal.emissiveIntensity = 0.55 * (k == null ? 1 : k); };
    rig.props = props;
    return props;
  }

  NS.Props = { attach: attach, makeStaff: makeStaff, makeBook: makeBook };
})(window);
