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
    var bottom = -0.12, top = 0.2;                                  // 短杖：全長約為原本一半，握把在下段
    // 杖身：下細上粗、微微不規則的木頭
    var pts = [], n = 14;
    for (var i = 0; i <= n; i++) { var t = i / n, y = bottom + (top - bottom) * t; pts.push(new THREE.Vector2(0.0105 + 0.006 * t + 0.0012 * Math.sin(t * 19), y)); }
    var shaft = new THREE.Mesh(new THREE.LatheGeometry(pts, 10), wood); g.add(shaft);
    // 底部金色杖尾
    var cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.011, 0.025, 12), gold); cap.position.y = bottom - 0.008; g.add(cap);
    // 綁繩握把
    for (var k = 0; k < 9; k++) {
      var ring = new THREE.Mesh(new THREE.TorusGeometry(0.0128, 0.0032, 6, 14), wrap);
      ring.rotation.x = Math.PI / 2; ring.position.y = -0.02 + k * 0.0105; g.add(ring);
    }
    // 金色雕紋帶
    [0.09, 0.15].forEach(function (y) {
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
   * 握拳：站姿時對每節手指試轉 local X/Y/Z 軸，挑「指尖最往掌心移動」的那一軸當彎曲軸，
   * 之後每幀（動作算完後）設成「動作的旋轉 × 彎曲」。st.amount：0 張開～1 握緊
   */
  function makeFist(THREE, rig, side, amount, thumb) {
    var B = rig.bones, hand = B[side + "Hand"], F = fingerBones(rig.root, side), root = rig.root;
    if (!hand || !F.Middle || !F.Index || !F.Pinky) return null;
    root.updateMatrixWorld(true);
    var wp = function (o) { return o.getWorldPosition(new THREE.Vector3()); };
    var d = wp(F.Middle[1]).sub(wp(F.Middle[0])).normalize();
    var across = wp(F.Index[0]).sub(wp(F.Pinky[0])).normalize();
    var n = new THREE.Vector3().crossVectors(d, across).normalize();
    var down = new THREE.Vector3(0, -1, 0).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion()));
    if (n.dot(down) < 0) n.negate();                                     // A 字站姿時掌心朝下
    var palmC = wp(F.Middle[0]).addScaledVector(n, 0.02);
    var AX = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
    var ANG = { Thumb: thumb ? [0.3, 0.45, 0.35] : [0, 0, 0], Index: [1.0, 1.3, 0.9], Middle: [1.05, 1.35, 0.95], Ring: [1.1, 1.35, 0.95], Pinky: [1.15, 1.35, 0.95] };
    var list = [], q0 = new THREE.Quaternion();
    Object.keys(F).forEach(function (k) {
      if (k === "Thumb" && !thumb) return;                        // 拇指預設不彎；拿法杖時讓拇指扣住杖身
      var chain = F[k];
      chain.forEach(function (b, i) {
        if (!b || !chain[i + 1]) return;
        var tipB = chain[Math.min(chain.length - 1, i + 2)] || chain[i + 1];
        q0.copy(b.quaternion); var best = null, bestS = -1e9;
        AX.forEach(function (ax) {
          [1, -1].forEach(function (sg) {
            var t0 = wp(tipB);
            b.quaternion.copy(q0).multiply(new THREE.Quaternion().setFromAxisAngle(ax, 0.4 * sg)); root.updateMatrixWorld(true);
            var t1 = wp(tipB), mv = t1.clone().sub(t0);
            var sc = k === "Thumb" ? -t1.distanceTo(palmC) + t0.distanceTo(palmC) : mv.dot(n) - 0.3 * Math.abs(mv.dot(across));
            if (sc > bestS) { bestS = sc; best = ax.clone().multiplyScalar(sg); }
            b.quaternion.copy(q0); root.updateMatrixWorld(true);
          });
        });
        list.push({ b: b, axis: best, ang: ANG[k][i], base: b.quaternion.clone(), last: new THREE.Quaternion(2, 0, 0, 0) });
      });
    });
    var tmp = new THREE.Quaternion(), st = { amount: amount, on: true };
    hook(hand, function () {
      if (!st.on || !st.amount) return;
      for (var i = 0; i < list.length; i++) {
        var f = list[i];
        if (!f.b.quaternion.equals(f.last)) f.base.copy(f.b.quaternion);     // 動作有改這節手指 → 以動作為準；沒改 → 沿用上次的底（不會越彎越多）
        f.b.quaternion.copy(f.base).multiply(tmp.setFromAxisAngle(f.axis, f.ang * st.amount));
        f.last.copy(f.b.quaternion);
      }
    });
    return { state: st, palm: n, dir: d, across: across };
  }

  /** 骨頭指向角色座標的某方向（只轉最小角度，保留原本的扭轉）；active() 為真才作用 */
  function aimHook(THREE, rig, bone, child, dirRoot, active) {
    var c = child.position.clone().normalize(), pq = new THREE.Quaternion(), cq = new THREE.Quaternion(), rq = new THREE.Quaternion(), v = new THREE.Vector3(), t = new THREE.Vector3(), dq = new THREE.Quaternion();
    var dir = dirRoot.clone().normalize();
    hook(bone, function () {
      if (!active()) return;
      bone.parent.getWorldQuaternion(pq); rig.root.getWorldQuaternion(rq);
      cq.copy(pq).multiply(bone.quaternion);
      v.copy(c).applyQuaternion(cq).normalize(); t.copy(dir).applyQuaternion(rq);
      dq.setFromUnitVectors(v, t); cq.premultiply(dq);
      bone.quaternion.copy(pq.invert().multiply(cq));
    });
  }

  /** 前臂沿自己的長軸轉，讓掌心朝上（托書用）；palmW＝站姿時掌心法線（世界座標） */
  function palmUpHook(THREE, rig, fore, hand, palmW, active) {
    fore.parent.updateMatrixWorld(true); fore.updateMatrixWorld(true);
    var nH = palmW.clone().applyQuaternion(hand.getWorldQuaternion(new THREE.Quaternion()).invert());
    var pq = new THREE.Quaternion(), fq = new THREE.Quaternion(), hq = new THREE.Quaternion(), rq = new THREE.Quaternion(), r = new THREE.Quaternion();
    var ax = new THREE.Vector3(), p = new THREE.Vector3(), t = new THREE.Vector3(), cr = new THREE.Vector3();
    hook(fore, function () {
      if (!active()) return;
      fore.parent.getWorldQuaternion(pq); fq.copy(pq).multiply(fore.quaternion); hq.copy(fq).multiply(hand.quaternion);
      ax.copy(hand.position).normalize().applyQuaternion(fq);
      p.copy(nH).applyQuaternion(hq); p.addScaledVector(ax, -p.dot(ax));
      t.set(0, 1, 0).applyQuaternion(rig.root.getWorldQuaternion(rq)); t.addScaledVector(ax, -t.dot(ax));
      if (p.lengthSq() < 1e-8 || t.lengthSq() < 1e-8) return;
      var ang = Math.atan2(cr.crossVectors(p, t).dot(ax), p.dot(t));
      fq.premultiply(r.setFromAxisAngle(ax, ang));
      fore.quaternion.copy(pq.invert().multiply(fq));
    });
  }

  /** 道具保持大致直立：每幀把「跟著手轉」和「角色直立」混合（k＝直立比例） */
  function stabilize(THREE, obj, root, k, extra) {
    var q0 = obj.quaternion.clone(), hq = new THREE.Quaternion(), rq = new THREE.Quaternion(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
    var orig = obj.updateMatrixWorld;
    obj.userData.upright = k;
    obj.updateMatrixWorld = function (force) {
      var kk = obj.userData.upright;
      if (kk > 0 && obj.parent) {
        obj.parent.getWorldQuaternion(hq); root.getWorldQuaternion(rq);
        if (extra) rq.multiply(extra);
        qa.copy(hq).multiply(q0); qb.copy(qa).slerp(rq, kk);
        obj.quaternion.copy(hq.invert().multiply(qb));
      }
      return orig.call(obj, force);
    };
  }

  /** 第一次握住時，把杖身移到彎好的手指後面、掌心前面（手指包住杖身） */
  function centerInFist(THREE, st, F, active, root, off) {
    var bones = [];
    ["Index", "Middle", "Ring", "Pinky"].forEach(function (k) { (F[k] || []).forEach(function (b) { if (b) bones.push(b); }); });
    if (!bones.length) return;
    var orig = st.updateMatrixWorld, n = 0, done = false, c = new THREE.Vector3(), t = new THREE.Vector3(), q = new THREE.Quaternion();
    st.updateMatrixWorld = function (force) {
      var r = orig.call(st, force);
      if (!done && active() && ++n > 3 && st.parent) {
        c.set(0, 0, 0); bones.forEach(function (b) { c.add(b.getWorldPosition(t)); }); c.multiplyScalar(1 / bones.length);
        var sp = st.getWorldPosition(new THREE.Vector3()), ax = new THREE.Vector3(0, 1, 0).applyQuaternion(st.getWorldQuaternion(q));
        c.add(off.clone().applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion())).multiplyScalar(root.getWorldScale(t).x));   // 手指圈中心往掌心、往身體偏一點
        var d = c.sub(sp); d.addScaledVector(ax, -d.dot(ax));
        st.position.copy(st.parent.worldToLocal(sp.add(d)));
        done = true; r = orig.call(st, true);
      }
      return r;
    };
  }

  /**
   * 書本對齊（Anchor＝抱書手的 Hand 骨頭，掛上後跟著手走）：第一次抱書時，在角色座標下
   *  - 書底貼在掌心上緣、書脊朝外（角色外側），書往身體中線延伸，手在書的內下角扶住
   *  - 讀出蒙皮後的身體表面（排除手臂／手的頂點），把書背貼在胸腹前緣外 4mm，不穿進胸口或披風
   */
  function fitBook(THREE, bk, rig, hand, F, side, active) {
    var root = rig.root, orig = bk.updateMatrixWorld, n = 0, done = false;
    var meshes = []; root.traverse(function (o) { if (o.isSkinnedMesh) meshes.push(o); });
    bk.updateMatrixWorld = function (force) {
      var r = orig.call(bk, force);
      if (done || !active() || ++n <= 3 || !bk.parent) return r;
      done = true;
      var inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), sc = root.getWorldScale(new THREE.Vector3()).x;
      var toR = function (v) { return v.applyMatrix4(inv).multiplyScalar(sc); };          // 世界 → 角色座標（公尺）
      var box = bk.children[0]; box.geometry.computeBoundingBox();
      var bb = box.geometry.boundingBox, lo = new THREE.Vector3(1e9, 1e9, 1e9), hi = lo.clone().multiplyScalar(-1);
      for (var i = 0; i < 8; i++) {
        var v = toR(new THREE.Vector3(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).applyMatrix4(box.matrixWorld));
        lo.min(v); hi.max(v);
      }
      var W = hi.x - lo.x;
      var hp = toR(hand.getWorldPosition(new THREE.Vector3())), kn = toR(F.Middle[0].getWorldPosition(new THREE.Vector3()));
      var s = side === "Left" ? 1 : -1;                                                       // +1＝角色左側
      // 手在書的內下角（靠身體中線那一角），書往外側延伸，書脊在外側
      var dx = s < 0 ? (kn.x + 0.015) - hi.x : (kn.x - 0.015) - lo.x;
      var dy = (Math.max(kn.y, hp.y) + 0.004) - lo.y;                                         // 書底貼掌心上緣
      // 身體前緣：書覆蓋範圍內、非手臂的蒙皮頂點，取最前面的 z
      var front = -1e9, v = new THREE.Vector3(), x0 = lo.x + dx - 0.01, x1 = hi.x + dx + 0.01, y0 = lo.y + dy, y1 = hi.y + dy;
      meshes.forEach(function (m) {
        var g = m.geometry, P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, bones = m.skeleton.bones;
        for (var k = 0; k < P.count; k++) {
          var ws = [SW.getX(k), SW.getY(k), SW.getZ(k), SW.getW(k)], is = [SI.getX(k), SI.getY(k), SI.getZ(k), SI.getW(k)], bi = is[0], bw = ws[0];
          for (var j = 1; j < 4; j++) if (ws[j] > bw) { bw = ws[j]; bi = is[j]; }
          if (/Arm|Hand|Shoulder/.test(bones[bi].name)) continue;
          v.fromBufferAttribute(P, k); m.boneTransform(k, v); toR(v.applyMatrix4(m.matrixWorld));
          if (v.x > x0 && v.x < x1 && v.y > y0 && v.y < y1 && v.z > front) front = v.z;
        }
      });
      var dz = front > -1e8 ? front + 0.004 - lo.z : 0;
      var w = bk.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(dx, dy, dz).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion())));
      bk.position.copy(bk.parent.worldToLocal(w));
      bk.userData.fit = { dx: dx, dy: dy, dz: dz, bodyFront: front };
      return orig.call(bk, true);
    };
  }

  function attach(THREE, rig, list, opts) {
    opts = opts || {};
    var B = rig.bones, root = rig.root, props = rig.props || {};
    var V = function (x, y, z) { return new THREE.Vector3(x, y, z); };
    root.updateMatrixWorld(true);
    var rs = root.getWorldScale(new THREE.Vector3()), rq = root.getWorldQuaternion(new THREE.Quaternion());
    var wp = function (o) { return o.getWorldPosition(new THREE.Vector3()); };
    // 拿道具的手臂姿勢（角色座標：+Z 前、+X 角色左手、+Y 上），只在待機／走跑跳時套用
    props.hold = true;
    // 參考圖：左手直握法杖（手在胸口高度），右手前臂橫在身前、把書抱在右側腰胸前。opts.staffHand 可改成 "Right"
    var SS = opts.staffHand === "Right" ? "Right" : "Left", BS = SS === "Left" ? "Right" : "Left";
    var ss = SS === "Left" ? 1 : -1, bs = -ss;                       // +1＝角色左側（+X）
    var hasS = list.indexOf("staff") >= 0 && B[SS + "Hand"], hasB = list.indexOf("book") >= 0 && B[BS + "Hand"];
    var fS = hasS ? makeFist(THREE, rig, SS, 1, true) : null;          // 握拳要在站姿下算彎曲軸；握杖的手拇指扣住
    var fB = hasB ? makeFist(THREE, rig, BS, 0.55) : null;             // 抱書的手：手指自然微曲、包住書角
    var holding = function () { return props.hold && (!props.holdFn || props.holdFn()); };
    if (hasS && B[SS + "Arm"]) {        // 握杖：上臂微往外前、手肘微彎，前臂斜向前上，拳頭在腰胸高度
      aimHook(THREE, rig, B[SS + "Arm"], B[SS + "ForeArm"], V(ss * 0.2, -0.95, 0.22), holding);
      aimHook(THREE, rig, B[SS + "ForeArm"], B[SS + "Hand"], V(ss * 0.05, 0.55, 0.83), holding);
    }
    if (hasB && B[BS + "Arm"]) {        // 抱書：上臂貼身、手肘往前彎，前臂斜橫在胸腹前往身體中線
      if (fB) palmUpHook(THREE, rig, B[BS + "ForeArm"], B[BS + "Hand"], fB.palm, holding);   // 先裝＝在瞄準之後才執行
      aimHook(THREE, rig, B[BS + "Arm"], B[BS + "ForeArm"], V(bs * 0.12, -0.95, 0.28), holding);
      aimHook(THREE, rig, B[BS + "ForeArm"], B[BS + "Hand"], V(-bs * 0.86, 0.1, 0.5), holding);
    }
    root.updateMatrixWorld(true);
    if (hasS) {
      var FS = fingerBones(root, SS);
      var c = wp(FS.Middle[0]).lerp(wp(FS.Middle[1]), 0.3);
      if (fS) c.addScaledVector(fS.palm, 0.017 * rs.x);
      var st = makeStaff(THREE);
      mount(THREE, B[SS + "Hand"], st, c, rq.clone(), rs.x);
      stabilize(THREE, st, root, opts.upright != null ? opts.upright : 0.75);
      centerInFist(THREE, st, FS, holding, root, V(-ss * 0.008, 0, -0.014));
      props.staff = st; props.fistStaff = fS && fS.state;
    }
    if (hasB) {
      var FB = fingerBones(root, BS);
      var bk = makeBook(THREE, opts.base);
      // 書立著、封面朝前並稍微朝抱書那一側；書背在手的外側，書往身體中線延伸
      var yaw = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), bs * 0.12);
      var q = rq.clone().multiply(yaw);
      var p = wp(FB.Middle[0]).lerp(wp(B[BS + "Hand"]), 0.4);
      if (fB) p.addScaledVector(fB.palm, 0.012 * rs.x);
      p.add(V(0, 0.025, 0.018).applyQuaternion(rq).multiplyScalar(rs.x)).add(V(bs > 0 ? -0.07 : -0.03, 0, 0).applyQuaternion(q).multiplyScalar(rs.x));
      mount(THREE, B[BS + "Hand"], bk, p, q, rs.x);
      stabilize(THREE, bk, root, 0.6, yaw);
      fitBook(THREE, bk, rig, B[BS + "Hand"], FB, BS, holding);
      props.book = bk; props.fistBook = fB && fB.state;
    }
    props.glow = function (k) { if (props.staff) props.staff.userData.crystal.emissiveIntensity = 0.55 * (k == null ? 1 : k); };
    rig.props = props;
    return props;
  }

  NS.Props = { attach: attach, makeStaff: makeStaff, makeBook: makeBook };
})(window);
