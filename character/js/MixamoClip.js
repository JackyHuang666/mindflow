/*!
 * MixamoClip — 把 Mixamo 下載的動作（.fbx，Without Skin）換算成本系統角色可用的 AnimationClip
 *
 *   MFChar.MixamoClip.load(THREE, "anims/mixamo/Walking.fbx").then(function (src) {
 *     var r = MFChar.MixamoClip.bake(player.rig, src, { name: "walk" });
 *     // r.clip、r.clipNoArms（持物時用）、r.stride（腳步速度 m/s，給步伐同步）
 *   });
 *
 * 換算方式（世界方向對應）：
 *   1. 骨頭用名稱對應（mixamorig:Hips ↔ mixamorigHips…，連 Spine2、手指、腳趾都對得上）
 *   2. Mixamo 的站姿是 T 字，本系統角色是 A 字：先把來源手臂、腿「對準」目標角色站姿的方向
 *   3. 每一幀：目標骨頭的世界方向 = 來源骨頭的世界方向 × 站姿差（每根骨頭固定一個）
 *      再換回各骨頭自己的 local 旋轉 → 不管兩副骨架的骨頭座標軸怎麼擺都能正確套用
 *   4. 臀部上下起伏依兩個角色的臀部高度等比例縮放
 * 不改動角色模型；只產生新的 AnimationClip，軌道名稱與程式動作相同，可以直接互相 crossFade。
 * 需要 THREE.FBXLoader（第一次使用時自動從 CDN 載入 three r128 的 FBXLoader 與 fflate）。
 */
(function (w) {
  "use strict";
  var NS = w.MFChar;
  var CDN = "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/";
  var ALIGN = [["LeftArm", "LeftForeArm"], ["LeftForeArm", "LeftHand"], ["RightArm", "RightForeArm"], ["RightForeArm", "RightHand"],
    ["LeftUpLeg", "LeftLeg"], ["LeftLeg", "LeftFoot"], ["RightUpLeg", "RightLeg"], ["RightLeg", "RightFoot"]];

  function script(src) {
    return new Promise(function (res, rej) {
      var s = w.document.createElement("script"); s.src = src; s.onload = res;
      s.onerror = function () { rej(new Error("載入失敗：" + src)); };
      w.document.head.appendChild(s);
    });
  }
  var loaderReady = null;
  function ensureLoader(THREE) {
    if (THREE.FBXLoader) return Promise.resolve();
    if (!loaderReady) loaderReady = (w.fflate ? Promise.resolve() : script(CDN + "libs/fflate.min.js"))
      .then(function () { return script(CDN + "loaders/FBXLoader.js"); });
    return loaderReady;
  }

  var cache = {};
  /** 讀取 Mixamo .fbx，回傳 { root, clip }（同一個網址只讀一次） */
  function load(THREE, url) {
    if (!cache[url]) cache[url] = ensureLoader(THREE).then(function () {
      return new Promise(function (res, rej) {
        new THREE.FBXLoader().load(url, function (g) {
          if (!g.animations || !g.animations.length) return rej(new Error("檔案裡沒有動作"));
          res({ root: g, clip: g.animations[0], url: url });
        }, undefined, rej);
      });
    });
    return cache[url];
  }

  function norm(n) { return String(n || "").replace(/^mixamorig[:_]?/i, "").replace(/^.*[:|]/, "").replace(/[\s_.-]/g, "").toLowerCase(); }
  function boneList(root) {
    var out = [];
    root.traverse(function (o) { if (o.isBone || (o !== root && /mixamorig/i.test(o.name))) out.push(o); });
    return out;                                                   // traverse 為先父後子
  }

  /** 物件在「角色座標」（root 底下）的旋轉 */
  function charQ(THREE, root, o, out) {
    var rq = new THREE.Quaternion(); root.getWorldQuaternion(rq);
    o.getWorldQuaternion(out);
    return out.premultiply(rq.invert());
  }
  function charP(THREE, root, o) {
    var p = new THREE.Vector3(); o.getWorldPosition(p);
    return root.worldToLocal(p);
  }

  /** 讓 bone 指向 child 的方向轉到 dir（角色座標），與 GLBCharacterLoader 的站姿校正相同 */
  function aim(THREE, root, bone, child, dir) {
    root.updateMatrixWorld(true);
    var cur = charP(THREE, root, child).sub(charP(THREE, root, bone));
    if (cur.lengthSq() < 1e-10 || dir.lengthSq() < 1e-10) return;
    var C = new THREE.Quaternion().setFromUnitVectors(cur.normalize(), dir.clone().normalize());
    var rootQ = new THREE.Quaternion(); root.getWorldQuaternion(rootQ);
    var Cw = rootQ.clone().multiply(C).multiply(rootQ.clone().invert());
    var bw = new THREE.Quaternion(); bone.getWorldQuaternion(bw);
    var pw = new THREE.Quaternion(); bone.parent.getWorldQuaternion(pw);
    bone.quaternion.copy(pw.invert().multiply(Cw.multiply(bw)));
  }


  /** 角色頭部形狀（頭骨 local 座標的中心與半徑）：從蒙皮網格中主要跟著 Head 動的頂點算出 */
  function headShapeOf(THREE, rig, troot, head) {
    if (rig.__mfHead !== undefined) return rig.__mfHead;
    var mesh = null; troot.traverse(function (o) { if (o.isSkinnedMesh && !mesh) mesh = o; });
    rig.__mfHead = null;
    if (!mesh || !head) return null;
    var hi = mesh.skeleton.bones.indexOf(head); if (hi < 0) return null;
    var pa = mesh.geometry.attributes.position, si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight;
    var norm = sw.normalized ? (sw.array instanceof Uint8Array ? 1 / 255 : sw.array instanceof Uint16Array ? 1 / 65535 : 1) : 1;
    var v = new THREE.Vector3(), box = new THREE.Box3(), n = 0;
    troot.updateMatrixWorld(true);
    for (var i = 0; i < pa.count; i++) {
      var w = 0; for (var k = 0; k < 4; k++) if (si.array[i * 4 + k] === hi) w += sw.array[i * 4 + k] * norm;
      if (w < 0.8) continue;
      v.fromBufferAttribute(pa, i); mesh.boneTransform(i, v); mesh.localToWorld(v); head.worldToLocal(v);
      box.expandByPoint(v); n++;
    }
    if (n < 50) return null;
    var c = box.getCenter(new THREE.Vector3()), a = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    var hqi = charQ(THREE, troot, head, new THREE.Quaternion()).invert();   // 角色的前、上、左方向換成頭骨 local 方向
    rig.__mfHead = { c: c, a: a, fwd: new THREE.Vector3(0, 0, 1).applyQuaternion(hqi), up: new THREE.Vector3(0, 1, 0).applyQuaternion(hqi), side: new THREE.Vector3(1, 0, 0).applyQuaternion(hqi) };
    return rig.__mfHead;
  }
  /**
   * 手臂讓開頭部：逐幀檢查前臂、手掌、手指有沒有進到頭（橢球＋手的粗細）裡，有的話上臂與前臂各轉一點，
   * 沿著頭的表面往外推到剛好離開。沒碰到頭的動作完全不變。
   */
  function clearHead(THREE, c) {
    var T = c.tByName, sh = c.shape, tb = c.tb, vals = c.vals, used = {}; if (!sh) return;
    var hs = new THREE.Vector3(), ts = new THREE.Vector3(), I = new THREE.Matrix4(), p = new THREE.Vector3(), n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), ax = new THREE.Vector3(), dq = new THREE.Quaternion(), pq = new THREE.Quaternion(), A3 = sh.a.clone();
    var sides = ["left", "right"].map(function (sd) {
      var A = T[sd + "arm"], E = T[sd + "forearm"], H = T[sd + "hand"]; if (!A || !E || !H || !vals[tb.indexOf(A)] || !vals[tb.indexOf(E)]) return null;
      return { s: sd === "left" ? 1 : -1, A: A, E: E, H: H, F: ["handmiddle1", "handmiddle3", "handindex3", "handpinky3", "handthumb3"].map(function (k) { return T[sd + k]; }).filter(Boolean) }; }).filter(Boolean);
    // 世界座標的點離頭多近（<1＝在裡面），n＝往外的方向（世界座標）
    function near(w, pad) {
      p.copy(w).applyMatrix4(I).sub(sh.c); var k = pad / hs.x, x = p.x / (A3.x + k), y = p.y / (A3.y + k), z = p.z / (A3.z + k), r = Math.sqrt(x * x + y * y + z * z);
      if (r < 1) n.set(x / (A3.x + k), y / (A3.y + k), z / (A3.z + k)).transformDirection(T.head.matrixWorld); return r; }
    function turn(bone, ang) { bone.parent.getWorldQuaternion(pq); dq.setFromAxisAngle(ax, ang); bone.quaternion.premultiply(pq).premultiply(dq).premultiply(pq.invert()); }
    for (var f = 0; f < c.frames; f++) {
      for (var i = 0; i < tb.length; i++) if (vals[i]) tb[i].quaternion.fromArray(vals[i], f * 4);
      c.troot.updateMatrixWorld(true); I.copy(T.head.matrixWorld).invert(); T.head.getWorldScale(hs); c.troot.getWorldScale(ts);
      sides.forEach(function (S) {
        // 手舉到頭旁邊（手腕高過下巴）：往左右兩側打開成 V 字，並多留一點空間給手上的東西；其他（例如手在臉前）順著頭的表面往外
        var hw = new THREE.Vector3().setFromMatrixPosition(S.H.matrixWorld).applyMatrix4(I).sub(sh.c), up = smooth01((hw.dot(sh.up) / Math.abs(sh.a.dot(sh.up)) + (c.wide ? 1.25 : 0.98)) / 0.5) * (c.touch ? 0 : 1), more = (c.wide ? 0.058 : 0.036) * up, lat = sh.side.clone().multiplyScalar(S.s).transformDirection(T.head.matrixWorld);
        // 舉高時連臉的正前方也算在內（頭前後拉長），手不會擋在臉前面
        A3.copy(sh.a); if (up > 0) A3.set(sh.a.x * (1 + 1.3 * up * Math.abs(sh.fwd.x)), sh.a.y * (1 + 1.3 * up * Math.abs(sh.fwd.y)), sh.a.z * (1 + 1.3 * up * Math.abs(sh.fwd.z)));
        var hit = false, best = new THREE.Vector3(), dir = new THREE.Vector3(), at = new THREE.Vector3();
        for (var it = 0; it < 70; it++) {
          a.setFromMatrixPosition(S.E.matrixWorld); b.setFromMatrixPosition(S.H.matrixWorld); var lo = 1;
          var chk = function (w, pad) { var r = near(w, (pad + more) * ts.x); if (r < lo) { lo = r; best.copy(w); dir.copy(n); } };
          chk(at.copy(a).lerp(b, 0.45), 0.046 - 0.026 * up); chk(b, 0.042); S.F.forEach(function (o, k) { chk(at.setFromMatrixPosition(o.matrixWorld), k ? 0.026 : 0.036); });
          if (lo >= 1) break; hit = true;
          at.setFromMatrixPosition(S.A.matrixWorld); dir.multiplyScalar(1 - 0.75 * up).addScaledVector(lat, 1.2 * up); ax.copy(best).sub(at).cross(dir); if (ax.lengthSq() < 1e-10) break; ax.normalize();      // 繞肩膀，讓最深的那一點往頭外移
          turn(S.A, 0.024); S.A.updateMatrixWorld(true); turn(S.E, 0.024 - 0.034 * up);      // 舉高時前臂反過來轉一點，保持朝上，不會變成平舉
          S.E.updateMatrixWorld(true);
        }
        if (hit) [S.A, S.E].forEach(function (o) { var k = tb.indexOf(o); used[k] = 1; o.quaternion.toArray(vals[k], f * 4); });
      });
    }
    var L = Object.keys(used).map(Number); if (L.length) smoothTracks(vals, L, c.frames, 3);
  }
  function smooth01(x) { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }

  /**
   * 頭部接觸修正：Q 版頭比 Mixamo 角色大很多、手臂又短，摸頭、擦汗的手會插進頭裡或碰不到。
   *   1. 手掌靠近頭時，把手掌目標放到 Q 版頭的表面外（opts.forehead：固定在額頭，左右跟著原動作擦過去）
   *   2. 手臂長度不夠時，上半身與脖子往手的方向低頭（像真的把頭靠過去擦汗）
   *   3. 手臂兩節 IK（上臂、前臂）讓手腕到位，手掌方向維持原動作
   */
  function fixHeadContact(THREE, ctx) {
    var troot = ctx.troot, sroot = ctx.sroot, T = ctx.tByName, S = ctx.sByName, shape = ctx.shape, o = ctx.opts;
    if (!T.head || !S.head || !S.headtopend) return;
    var sTop = charP(THREE, sroot, S.headtopend), sHead = charP(THREE, sroot, S.head);
    var sC = sHead.clone().add(sTop).multiplyScalar(0.5), Rs = sTop.distanceTo(sHead) * 0.5 * ctx.scale;
    var margin = o.margin != null ? o.margin : 0.012;
    var sides = ["left", "right"].map(function (sd) {
      var sPalm = S[sd + "handmiddle1"] || S[sd + "hand"];
      if (!sPalm || !T[sd + "hand"] || !T[sd + "arm"] || !T[sd + "forearm"]) return null;
      var vs = charP(THREE, sroot, sPalm).sub(sC).multiplyScalar(ctx.scale), rs = vs.length();
      var g = 1 - smooth01((rs / Rs - 1.4) / 1.8);                 // 1.4 倍頭半徑內完全修正，3.2 倍外不動
      if (rs < 1e-6) return null;
      if (g <= 0) return armInHead(sd) < 1.02 ? { sd: sd, g: 0, u: vs.divideScalar(rs), rs: rs, onlyAvoid: true } : null;   // 遠離但手臂穿頭：只做避開
      return { sd: sd, g: g, u: vs.divideScalar(rs), rs: rs };
    }).filter(Boolean).sort(function (x, y) { return y.g - x.g; });
    if (!sides.length) return;

    // 點在頭（橢球）裡的程度：<1 在頭裡面
    function headR(pt) {
      var p = T.head.worldToLocal(troot.localToWorld(pt.clone())).sub(shape.c);
      return Math.sqrt(Math.pow(p.x / shape.a.x, 2) + Math.pow(p.y / shape.a.y, 2) + Math.pow(p.z / shape.a.z, 2));
    }
    function armPts(sd) {
      var F = charP(THREE, troot, T[sd + "forearm"]), H = charP(THREE, troot, T[sd + "hand"]), pts = [F, H, F.clone().lerp(H, 0.5)];
      ["handmiddle3", "handindex3", "handthumb3", "handpinky3", "handmiddle1"].forEach(function (n) { if (T[sd + n]) pts.push(charP(THREE, troot, T[sd + n])); });
      return pts;
    }
    function armInHead(sd) { return Math.min.apply(null, armPts(sd).map(headR)); }

    // 目標：手掌要到的位置（角色座標），會跟著頭的姿勢（低頭後重新計算）
    function palmGoal(c) {
      var mg = margin + (c.extra || 0);
      var hq = charQ(THREE, troot, T.head, new THREE.Quaternion()), hqi = hq.clone().invert();
      var tC = troot.worldToLocal(T.head.localToWorld(shape.c.clone()));
      var dl;
      if (o.forehead) {                                              // 額頭：前方偏上，左右依原動作的手位置
        var lat = c.u.x * (o.sweep != null ? o.sweep : 1.2) + (c.sd === "left" ? 1 : -1) * (o.sideBias != null ? o.sideBias : 0.3);   // 偏向擦汗那隻手的一側（手臂短，碰得到）
        lat = Math.max(-0.8, Math.min(0.8, lat));
        dl = shape.fwd.clone().multiplyScalar(0.85).add(shape.up.clone().multiplyScalar(o.height != null ? o.height : 0.4)).add(shape.side.clone().multiplyScalar(lat)).normalize();
      } else dl = c.u.clone().applyQuaternion(hqi);
      var a = shape.a, Rl = 1 / Math.sqrt(Math.pow(dl.x / a.x, 2) + Math.pow(dl.y / a.y, 2) + Math.pow(dl.z / a.z, 2));
      var edge = troot.worldToLocal(T.head.localToWorld(shape.c.clone().add(dl.multiplyScalar(Rl))));
      var Rt = edge.distanceTo(tC), out = edge.sub(tC).normalize();
      var dist = o.forehead ? Rt + mg : Math.max(c.rs, Rs) + (Rt + mg - Rs) * c.g;
      return tC.add(out.multiplyScalar(dist));
    }
    function wristGoal(c) {
      var tw = T[c.sd + "hand"], tp = T[c.sd + "handmiddle1"] || tw;
      var cur = charP(THREE, troot, tp), palm = cur.clone().lerp(palmGoal(c), c.g);
      return palm.sub(cur.sub(charP(THREE, troot, tw)));
    }

    // 手掌方向（opts.palm = "down"：手搭涼棚，掌心朝下、手指往前並朝臉的中間）
    if (o.palm === "down") sides.forEach(function (c) {
      if (c.onlyAvoid) return;
      var H = T[c.sd + "hand"], M1 = T[c.sd + "handmiddle1"], I1 = T[c.sd + "handindex1"], P1 = T[c.sd + "handpinky1"];
      if (!H || !M1 || !I1 || !P1) return;
      var hp = charP(THREE, troot, H), f = charP(THREE, troot, M1).sub(hp).normalize();
      var n = charP(THREE, troot, I1).sub(charP(THREE, troot, P1)).cross(f).normalize();
      if (c.sd === "left") n.negate();                               // 掌心方向（右手、左手相反）
      var inward = c.sd === "left" ? -1 : 1, fin = o.fingerIn != null ? o.fingerIn : 0.6;
      var Df = new THREE.Vector3(inward * fin, -0.15, 1 - fin * 0.4).normalize(), Dn = new THREE.Vector3(0, -1, 0);
      Dn.sub(Df.clone().multiplyScalar(Dn.dot(Df))).normalize();
      var Mc = new THREE.Matrix4().makeBasis(f, n, f.clone().cross(n)), Md = new THREE.Matrix4().makeBasis(Df, Dn, Df.clone().cross(Dn));
      var R = new THREE.Quaternion().setFromRotationMatrix(Md.multiply(Mc.transpose()));
      var hw = charQ(THREE, troot, H, new THREE.Quaternion()), goal = R.multiply(hw);
      setCharQ(THREE, troot, H, hw.clone().slerp(goal, c.g));
    });

    // 低頭：手臂碰不到時，上半身＋脖子朝手的方向彎（最多 maxBend 度）
    var reach = 0, c0 = sides[0], arm = T[c0.sd + "arm"], fore = T[c0.sd + "forearm"], hand = T[c0.sd + "hand"];
    var chain = [[T.neck, 0.55], [T.head, 0.45]].filter(function (x) { return x[0]; });
    // 聳肩：肩膀往上抬，讓短手臂更接近頭
    var shoulder = T[c0.sd + "shoulder"];
    if (shoulder && o.shrug !== false && !c0.onlyAvoid) {
      var sp = charP(THREE, troot, shoulder), ap = charP(THREE, troot, arm), sdir = ap.sub(sp).normalize();
      var sax = sdir.clone().cross(new THREE.Vector3(0, 1, 0)); 
      if (sax.lengthSq() > 1e-8) setCharQ(THREE, troot, shoulder, new THREE.Quaternion().setFromAxisAngle(sax.normalize(), (o.shrug || 22) * Math.PI / 180 * c0.g).multiply(charQ(THREE, troot, shoulder, new THREE.Quaternion())));
    }
    if (o.bend !== false && chain.length && !c0.onlyAvoid) {
      var la = charP(THREE, troot, fore).distanceTo(charP(THREE, troot, arm)), lb = charP(THREE, troot, hand).distanceTo(charP(THREE, troot, fore));
      reach = 0.95 * (la + lb); var saved = chain.map(function (x) { return x[0].quaternion.clone(); });
      var need = function () { return charP(THREE, troot, arm).distanceTo(wristGoal(c0)) - reach; };
      if (need() > 0) {
        var pv = charP(THREE, troot, T.neck || T.head), sh = charP(THREE, troot, arm);
        var axis = palmGoal(c0).sub(pv).cross(sh.sub(pv)); if (axis.lengthSq() < 1e-10) axis.set(1, 0, 0); axis.normalize();
        var apply = function (phi) {
          chain.forEach(function (x, k) { x[0].quaternion.copy(saved[k]); });
          troot.updateMatrixWorld(true);
          chain.forEach(function (x) { setCharQ(THREE, troot, x[0], new THREE.Quaternion().setFromAxisAngle(axis, phi * x[1]).multiply(charQ(THREE, troot, x[0], new THREE.Quaternion()))); });
        };
        var lo = 0, hi = (o.maxBend || 45) * Math.PI / 180;
        apply(hi);
        if (need() > 0) lo = hi;                                     // 彎到最大還不夠：就彎到最大
        else for (var it = 0; it < 14; it++) { var mid = (lo + hi) / 2; apply(mid); if (need() > 0) lo = mid; else hi = mid; }
        apply(hi * c0.g);                                            // 隨靠近程度漸進彎曲
        if (ctx.dbg) ctx.dbg.phi = hi * c0.g * 180 / Math.PI;
      }
    }
    sides.forEach(function (c) {
      var A = T[c.sd + "arm"], F = T[c.sd + "forearm"], Hd = T[c.sd + "hand"];
      var out = c.sd === "left" ? 1 : -1;
      var poleHint = o.pole === "in" ? new THREE.Vector3(-out * 0.5, -0.85, 0.2).normalize()   // 手肘往內、往下（手臂向內微彎）
        : new THREE.Vector3(out, -0.5, -0.15).normalize();                                        // 手肘往外、往下
      var slack = c.onlyAvoid ? 0.98 : 0.98 - ((o.slack != null ? 0.98 - o.slack : 0) * c.g);
      var st = (o.stretch || 1) * c.g + (1 - c.g);
      var wg = c.onlyAvoid ? charP(THREE, troot, Hd) : wristGoal(c);
      armIK(THREE, troot, A, F, Hd, wg, st, poleHint, slack);
      // 防穿頭：手腕、手肘、手指只要還在頭裡，就把手往外推再算一次
      for (var it = 0; it < 8 && armInHead(c.sd) < 1.03; it++) {
        if (c.onlyAvoid) {
          var hp = charP(THREE, troot, Hd), hc = troot.worldToLocal(T.head.localToWorld(shape.c.clone()));
          wg = hp.add(hp.clone().sub(hc).normalize().multiplyScalar(0.02));
        } else { c.extra = (c.extra || 0) + 0.015; wg = wristGoal(c); }
        armIK(THREE, troot, A, F, Hd, wg, Math.max(st, 1.0), poleHint, slack);
      }
      if (ctx.dbg && c === c0) { ctx.dbg.g = c.g; ctx.dbg.err = charP(THREE, troot, T[c.sd + "hand"]).distanceTo(wg); ctx.dbg.reach = reach; ctx.dbg.dist = charP(THREE, troot, T[c.sd + "arm"]).distanceTo(wg); }
    });
  }
  function setCharQ(THREE, troot, bone, Wc) {
    var pq = charQ(THREE, troot, bone.parent, new THREE.Quaternion());
    bone.quaternion.copy(pq.invert().multiply(Wc));
    bone.updateMatrixWorld(true);
  }
  /** 兩節 IK：上臂 A、前臂 F、手 Hd；手腕移到 tgt（角色座標），手掌世界方向不變 */
  function armIK(THREE, troot, A, F, Hd, tgt, maxStretch, poleHint, slack) {
    var S0 = charP(THREE, troot, A), E0 = charP(THREE, troot, F), H0 = charP(THREE, troot, Hd);
    var la = E0.distanceTo(S0), lb = H0.distanceTo(E0);
    [F, Hd].forEach(function (b) { if (b.userData.__mfRP) b.position.copy(b.userData.__mfRP); else b.userData.__mfRP = b.position.clone(); });   // 同一幀重算時不重複拉長
    F.updateMatrixWorld(true); E0 = charP(THREE, troot, F); H0 = charP(THREE, troot, Hd); la = E0.distanceTo(S0); lb = H0.distanceTo(E0);
    var need = tgt.distanceTo(S0) / ((slack || 0.98) * (la + lb));   // slack < 1：留一點彎度（手臂不打直）
    if (maxStretch > 1 && need > 1) {                                // 卡通伸長：手臂不夠長時把上臂、前臂拉長一點
      var k = Math.min(maxStretch, need);
      F.position.multiplyScalar(k); Hd.position.multiplyScalar(k); F.updateMatrixWorld(true);
      E0 = charP(THREE, troot, F); H0 = charP(THREE, troot, Hd); la *= k; lb *= k;
    }
    var D = tgt.clone().sub(S0), d = Math.min(la + lb - 1e-4, Math.max(Math.abs(la - lb) + 1e-4, D.length())), dir = D.normalize();
    var pole = (poleHint ? poleHint.clone().add(E0.clone().sub(S0).normalize().multiplyScalar(0.3)) : E0.clone().sub(S0)); pole.sub(dir.clone().multiplyScalar(pole.dot(dir)));
    if (pole.lengthSq() < 1e-10) pole.set(0, -1, 0).sub(dir.clone().multiplyScalar(-dir.y));
    pole.normalize();
    var cA = (la * la + d * d - lb * lb) / (2 * la * d), sA = Math.sqrt(Math.max(0, 1 - cA * cA));
    var E2 = S0.clone().add(dir.clone().multiplyScalar(la * cA)).add(pole.multiplyScalar(la * sA)), H2 = S0.clone().add(dir.clone().multiplyScalar(d));
    var handW = charQ(THREE, troot, Hd, new THREE.Quaternion());
    var r1 = new THREE.Quaternion().setFromUnitVectors(E0.clone().sub(S0).normalize(), E2.clone().sub(S0).normalize());
    setCharQ(THREE, troot, A, r1.multiply(charQ(THREE, troot, A, new THREE.Quaternion())));
    var E1 = charP(THREE, troot, F), H1 = charP(THREE, troot, Hd);
    var r2 = new THREE.Quaternion().setFromUnitVectors(H1.sub(E1).normalize(), H2.sub(E1).normalize());
    setCharQ(THREE, troot, F, r2.multiply(charQ(THREE, troot, F, new THREE.Quaternion())));
    setCharQ(THREE, troot, Hd, handW);
  }

  /**
   * 把來源動作換算到 rig（ClayCharacterFactory 或 GLBCharacterLoader 產生的角色）。
   * opts = { name: "walk", fps: 30, cast: true 或 { lean, nod, turn, clear, smooth }（施法修飾，見 castPose）, armBones: [...]（持物時要拿掉的骨頭，預設＝雙肩以下全部） }
   */
  /** 超過 a 之後慢慢收斂到 m（不會突然卡住），保留正負號 */
  function softLimit(x, a, m) { var s = x < 0 ? -1 : 1, v = Math.abs(x); return v <= a ? x : s * (a + (m - a) * (1 - Math.exp(-(v - a) / (m - a)))); }
  /**
   * 施法修飾（opts.cast）：Mixamo 的施法動作是給頭小手長的角色做的，直接套到 Q 版導師會彎腰碰地、頭前後甩、法杖穿過臉。
   *   1. 上身：傾斜最多 lean 度，超過的慢慢收斂
   *   2. 頭：穩穩看著施法的方向（最多比上身多轉 turn 度）；仰俯、歪頭都限制在小範圍
   *   3. 手：拿法杖的手留在自己那一側、和頭與身體保持距離；另一手不擋臉
   */
  function castPose(THREE, ctx) {
    var troot = ctx.troot, T = ctx.tByName, rest = ctx.rest, o = ctx.opts, D = Math.PI / 180, V = THREE.Vector3, Q = THREE.Quaternion;
    var chest = T.spine2 || T.spine1 || T.spine, X = new V(1, 0, 0), Y = new V(0, 1, 0), Z = new V(0, 0, 1);
    function delta(b) { return charQ(THREE, troot, b, new Q()).multiply(rest(b).clone().invert()); }     // 相對站姿轉了多少（角色座標）
    function yawOf(q) { var f = Z.clone().applyQuaternion(q), u = Y.clone().applyQuaternion(q); if (f.y > 0.7) f.copy(u).negate(); else if (f.y < -0.7) f.copy(u); return Math.atan2(f.x, f.z); }   // 彎得很低時改用頭頂方向判斷面向
    var hd = delta(T.head), chain = [T.spine, T.spine1, T.spine2].filter(Boolean);
    // 1. 上身
    var up = Y.clone().applyQuaternion(delta(chest)), t = Math.acos(Math.max(-1, Math.min(1, up.y))), k = t - softLimit(t, (o.lean || 20) * 0.45 * D, (o.lean || 20) * D), ax = up.clone().cross(Y);
    if (k > 1e-3 && ax.lengthSq() > 1e-8) { ax.normalize(); chain.forEach(function (b) { setCharQ(THREE, troot, b, new Q().setFromAxisAngle(ax, k / chain.length).multiply(charQ(THREE, troot, b, new Q()))); }); }
    var cd = delta(chest), cy = yawOf(cd);
    // 2. 頭
    var f = Z.clone().applyQuaternion(hd), dy = -Math.atan2(Math.sin(cy), Math.cos(cy)), side = X.clone().applyQuaternion(hd);
    dy *= 1 - smooth01((Math.abs(dy) - 1.5) / 1.0);                 // 眼睛看著施法的方向（正前方）；整個人轉身時跟著身體
    var goal = new Q().setFromAxisAngle(Y, cy + softLimit(dy, 18 * D, (o.turn || 38) * D)).multiply(new Q().setFromAxisAngle(X, -softLimit(Math.asin(Math.max(-1, Math.min(1, f.y))) * 0.5, 5 * D, (o.nod || 11) * D))).multiply(new Q().setFromAxisAngle(Z, softLimit(Math.asin(Math.max(-1, Math.min(1, side.y))) * 0.4, 2 * D, 5 * D)));
    if (T.neck) setCharQ(THREE, troot, T.neck, cd.clone().slerp(goal, 0.5).multiply(rest(T.neck)));
    setCharQ(THREE, troot, T.head, goal.clone().multiply(rest(T.head)));
    // 3. 手：在上身面向的座標裡，把手腕留在自己那一側
    var hs = ctx.shape, cyq = new Q().setFromAxisAngle(Y, cy), cyi = cyq.clone().invert(), hc = hs ? troot.worldToLocal(T.head.localToWorld(hs.c.clone())) : charP(THREE, troot, T.head), pv = charP(THREE, troot, chest);
    var hr = hs ? charP(THREE, troot, T.head).distanceTo(troot.worldToLocal(T.head.localToWorld(T.head.worldToLocal(troot.localToWorld(charP(THREE, troot, T.head))).add(hs.side.clone().multiplyScalar(Math.abs(hs.a.dot(new V(Math.abs(hs.side.x), Math.abs(hs.side.y), Math.abs(hs.side.z))))))))) : 0.2;
    ["left", "right"].forEach(function (sd) {
      var A = T[sd + "arm"], F = T[sd + "forearm"], H = T[sd + "hand"]; if (!A || !F || !H) return;
      var sg = sd === "left" ? 1 : -1, staff = ctx.staffSide === sd, w0 = charP(THREE, troot, H), p = w0.clone().sub(pv).applyQuaternion(cyi), cx = hc.clone().sub(pv).applyQuaternion(cyi);
      var hi = smooth01((p.y + 0.10) / 0.22);                          // 手越高越要避開頭（法杖直立，整根都會經過頭旁邊）
      var min = staff ? cx.x * sg + hr * (o.clear || 1.2) : hr * 0.25 + hr * 0.55 * hi, x = p.x * sg, e = 0.05;
      var nx = min + e * Math.log(1 + Math.exp((x - min) / e));        // 平滑的下限：不會突然跳開
      p.x = nx * sg; if (staff) p.z = Math.max(p.z, -0.04 + 0.04 * Math.exp(Math.min(0, p.z + 0.04) / 0.08));          // 法杖手不要繞到背後
      armIK(THREE, troot, A, F, H, p.applyQuaternion(cyq).add(pv), 1, new V(sg * 0.8, -0.7, -0.25).applyQuaternion(cyq).normalize(), 0.97);
    });
  }
  /** 時間上的平滑（上半身）：去掉甩動與抖動，頭尾姿勢不變 */
  function smoothTracks(vals, idx, frames, R) {
    idx.forEach(function (i) {
      var v = vals[i], src = v.slice(), f, k, c, w, sw, d; 
      for (f = 0; f < frames; f++) {
        var o = [0, 0, 0, 0], rr = Math.min(R, f, frames - 1 - f); sw = 0;
        for (k = -rr; k <= rr; k++) { w = Math.exp(-2 * k * k / (R * R)); d = 0; for (c = 0; c < 4; c++) d += src[(f + k) * 4 + c] * src[f * 4 + c]; if (d < 0) w = -w; for (c = 0; c < 4; c++) o[c] += src[(f + k) * 4 + c] * w; }
        d = Math.hypot(o[0], o[1], o[2], o[3]) || 1; for (c = 0; c < 4; c++) v[f * 4 + c] = o[c] / d;
      }
    });
  }

  /** 取樣角色網格的頂點（不含腿、腳；腳本來就該踩地），快取在 mesh 上 */
  function groundSamples(THREE, troot) {
    var list = []; troot.traverse(function (o) { if (o.isSkinnedMesh) list.push(o); });
    if (!list.length) return null;
    if (troot.userData.__mfGround) return troot.userData.__mfGround;
    var parts = [], total = 0;
    list.forEach(function (m) { total += m.geometry.attributes.position.count; });
    var step = Math.max(1, Math.floor(total / 2500));
    list.forEach(function (mesh) {
      var g = mesh.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = g.attributes.position.count;
      var nrm = sw.normalized ? (sw.array instanceof Uint8Array ? 1 / 255 : sw.array instanceof Uint16Array ? 1 / 65535 : 1) : 1;
      var legSet = {}; mesh.skeleton.bones.forEach(function (b, i) { if (/(upleg|leg|foot|toe)/i.test(b.name)) legSet[i] = 1; });
      var idx = [];
      for (var i = 0; i < n; i += step) {
        var wl = 0; for (var k = 0; k < 4; k++) if (legSet[si.array[i * 4 + k]]) wl += sw.array[i * 4 + k] * nrm;
        if (wl < 0.2) idx.push(i);
      }
      parts.push({ mesh: mesh, idx: idx });
    });
    return (troot.userData.__mfGround = { parts: parts, idx: parts.reduce(function (a, p) { return a.concat(p.idx); }, []) });
  }
  function lowestY(THREE, troot, gs, tmp, invRoot) {
    troot.updateMatrixWorld(true); invRoot.copy(troot.matrixWorld).invert();
    var y = Infinity;
    gs.parts.forEach(function (pt) {
      var m = pt.mesh, pa = m.geometry.attributes.position;
      for (var j = 0; j < pt.idx.length; j++) {
        tmp.fromBufferAttribute(pa, pt.idx[j]); m.boneTransform(pt.idx[j], tmp);
        tmp.applyMatrix4(m.matrixWorld).applyMatrix4(invRoot); if (tmp.y < y) y = tmp.y;
      }
    });
    return y;
  }
  function liftAboveGround(THREE, troot, tb, vals, tHips, hv, frames, hipsParentInv) {
    var gs = groundSamples(THREE, troot); if (!gs || !gs.idx.length) return 0;
    var tmp = new THREE.Vector3(), invRoot = new THREE.Matrix4(), hi = tb.indexOf(tHips);
    var ground = 0, margin = 0.005;                                  // 角色站在 y=0；地面
    var lift = new Float32Array(frames), any = false;
    for (var f = 0; f < frames; f++) {
      for (var i = 0; i < tb.length; i++) if (vals[i]) tb[i].quaternion.fromArray(vals[i], f * 4);
      tHips.position.fromArray(hv, f * 3);
      var y = lowestY(THREE, troot, gs, tmp, invRoot);
      lift[f] = Math.max(0, ground + margin - y); if (lift[f] > 0.01) any = true;
    }
    if (!any) return 0;
    // 平滑：先取鄰近幾幀最大值（不會漏掉），再平均（不會抖）
    var R = 4, mx = new Float32Array(frames), sm = new Float32Array(frames), maxLift = 0;
    for (var a = 0; a < frames; a++) { var m = 0; for (var b = Math.max(0, a - R); b <= Math.min(frames - 1, a + R); b++) m = Math.max(m, lift[b]); mx[a] = m; }
    for (var c = 0; c < frames; c++) { var s = 0, n = 0; for (var e = Math.max(0, c - R); e <= Math.min(frames - 1, c + R); e++) { s += mx[e]; n++; } sm[c] = Math.max(lift[c], s / n); if (sm[c] > maxLift) maxLift = sm[c]; }
    var d = new THREE.Vector3();
    for (var f2 = 0; f2 < frames; f2++) {
      if (sm[f2] <= 0) continue;
      d.set(0, sm[f2], 0).applyMatrix3(hipsParentInv);
      hv[f2 * 3] += d.x; hv[f2 * 3 + 1] += d.y; hv[f2 * 3 + 2] += d.z;
    }
    return maxLift;
  }

  /** 換算時先關掉「拿道具的固定手勢」（待機時會每幀蓋掉手臂），換算完再恢復 */
  function bake(rig, src, opts) {
    var pr = rig.props, h0 = pr && pr.hold;
    if (pr) pr.hold = false;
    try { return bake0(rig, src, opts); } finally { if (pr) pr.hold = h0; }
  }
  function bake0(rig, src, opts) {
    opts = opts || {};
    var THREE = rig.THREE, name = opts.name || src.clip.name, FPS = opts.fps || 30;
    var troot = rig.root;

    /* ---- 目標角色：全部骨頭的站姿 ---- */
    var tb = boneList(troot);
    var saved = tb.map(function (b) { return { q: b.quaternion.clone(), p: b.position.clone() }; });
    if (!rig.__mfRestAll) {                                      // 第一次換算時記下完整站姿（程式動作只動標準骨頭）
      rig.__mfRestAll = {};
      tb.forEach(function (b) { rig.__mfRestAll[b.uuid] = b.quaternion.clone(); });
    }
    tb.forEach(function (b) { var q = rig.__mfRestAll[b.uuid]; if (q) b.quaternion.copy(q); });
    Object.keys(rig.rest).forEach(function (n) { var b = rig.bones[n]; if (b) { b.quaternion.copy(rig.rest[n].q); b.position.copy(rig.rest[n].p); } });
    troot.updateMatrixWorld(true);

    var tIdx = {}; tb.forEach(function (b, i) { tIdx[b.uuid] = i; });
    var tRestW = tb.map(function (b) { return charQ(THREE, troot, b, new THREE.Quaternion()); });
    var tRestL = tb.map(function (b) { return b.quaternion.clone(); });
    var tParentRestW = tb.map(function (b) { return charQ(THREE, troot, b.parent, new THREE.Quaternion()); });
    var tByName = {}; tb.forEach(function (b) { tByName[norm(b.name)] = b; });
    var tHips = tByName.hips;
    if (!tHips) throw new Error("角色沒有 Hips 骨頭");
    var tHipsY = charP(THREE, troot, tHips).y;
    var hipsRestP = tHips.position.clone();
    var hipsParentInv = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().copy(troot.matrixWorld).invert().multiply(tHips.parent.matrixWorld)).invert();
    var tDir = {};                                                // 目標站姿的手臂、腿方向
    ALIGN.forEach(function (pr) {
      var a = tByName[pr[0].toLowerCase()], c = tByName[pr[1].toLowerCase()];
      if (a && c) tDir[pr[0]] = charP(THREE, troot, c).sub(charP(THREE, troot, a));
    });

    var headFix = opts.headFix ? (opts.headFix === true ? {} : opts.headFix) : null;
    var cast = opts.cast ? (opts.cast === true ? {} : opts.cast) : null;
    var shape = headFix || cast ? headShapeOf(THREE, rig, troot, tHips && tByName.head) : null;
    var restPos = tb.map(function (b) { return b.position.clone(); }), posTrack = tb.map(function () { return null; });
    if (shape && headFix && headFix.stretch > 1) ["leftforearm", "lefthand", "rightforearm", "righthand"].forEach(function (n) {   // 伸長手臂用的位置軌道
      var b = tByName[n]; if (b) posTrack[tb.indexOf(b)] = new Float32Array(Math.max(2, Math.round(src.clip.duration * (opts.fps || 30)) + 1) * 3);
    });

    /* ---- 來源動作：同一個面向、對準 A 字站姿 ---- */
    var sroot = new THREE.Group(), model = src.root.clone();     // clone：同一份 fbx 可換算到多個角色
    sroot.add(model); sroot.updateMatrixWorld(true);
    var sb = boneList(model), sByName = {};
    sb.forEach(function (b) { sByName[norm(b.name)] = b; });
    if (!sByName.hips) throw new Error("動作檔沒有 Hips 骨頭");
    if (sByName.leftarm && sByName.rightarm) {                    // 面向 +Z、左手在 +X（與目標角色一致）
      var side = charP(THREE, sroot, sByName.leftarm).sub(charP(THREE, sroot, sByName.rightarm)); side.y = 0;
      if (side.lengthSq() > 1e-8) model.rotation.y = -Math.atan2(-side.z, side.x);
      sroot.updateMatrixWorld(true);
    }
    ALIGN.forEach(function (pr) {
      var a = sByName[pr[0].toLowerCase()], c = sByName[pr[1].toLowerCase()];
      if (a && c && tDir[pr[0]]) aim(THREE, sroot, a, c, tDir[pr[0]]);
    });
    sroot.updateMatrixWorld(true);
    var sHipsY = charP(THREE, sroot, sByName.hips).y, sHipsRest = charP(THREE, sroot, sByName.hips);
    var scale = tHipsY / Math.max(1e-6, sHipsY);

    // 對應表與每根骨頭固定的站姿差：offset = 來源站姿⁻¹ · 目標站姿
    // opts.mirror：左右鏡像（右手的招式改成左手）→ 目標的左骨頭取來源的右骨頭，旋轉對角色的左右平面（x=0）鏡射
    var MIR = !!opts.mirror, mirQ = function (qq) { qq.y = -qq.y; qq.z = -qq.z; return qq; };
    var twin = function (n) { return n.indexOf("left") === 0 ? "right" + n.slice(4) : n.indexOf("right") === 0 ? "left" + n.slice(5) : n; };
    var map = tb.map(function (b, i) {
      var s = sByName[MIR ? twin(norm(b.name)) : norm(b.name)];
      if (!s) return null;
      var sw = charQ(THREE, sroot, s, new THREE.Quaternion());
      if (MIR) mirQ(sw);
      return { s: s, off: sw.invert().multiply(tRestW[i]) };
    });

    var limitIdx = [], lq0 = new THREE.Quaternion(), lq1 = new THREE.Quaternion();                                              // opts.limit = { head: 25, neck: 20 }（度，相對站姿）
    Object.keys(opts.limit || {}).forEach(function (n) { var b = tByName[n.toLowerCase()], i = b ? tb.indexOf(b) : -1; if (i >= 0 && map[i]) limitIdx.push([i, opts.limit[n] * Math.PI / 180]); });

    var staffSide = "left", sp0 = rig.props && rig.props.staff; for (; sp0 && sp0 !== troot; sp0 = sp0.parent) if (/hand/i.test(sp0.name) && /right/i.test(sp0.name)) { staffSide = "right"; break; }
    var restOf = function (b) { return tRestW[tIdx[b.uuid]]; };

    /* ---- 逐幀取樣 ---- */
    var mixer = new THREE.AnimationMixer(model);
    var act = mixer.clipAction(src.clip);
    act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true; act.play();   // 最後一幀取真正的結尾姿勢（循環模式會繞回開頭）
    var dur = src.clip.duration, speed = opts.speed || 1, frames = Math.max(2, Math.round(dur * FPS) + 1);
    var times = new Float32Array(frames), vals = tb.map(function (b, i) { return map[i] ? new Float32Array(frames * 4) : null; });
    var hv = new Float32Array(frames * 3), hc = new Float32Array(frames * 3), W = tb.map(function () { return new THREE.Quaternion(); });
    var q = new THREE.Quaternion(), inv = new THREE.Quaternion(), d = new THREE.Vector3();
    var feet = [sByName.lefttoebase || sByName.leftfoot, sByName.righttoebase || sByName.rightfoot], footPrev = null, footSum = 0, footN = 0, dbgFrames = null, handLow = { y: Infinity, t: 0 };
    for (var f = 0; f < frames; f++) {
      var t = f === frames - 1 ? dur : f / FPS; times[f] = t;
      mixer.setTime(t); sroot.updateMatrixWorld(true);
      for (var i = 0; i < tb.length; i++) {
        var pi = tIdx[tb[i].parent.uuid], PW = pi != null ? W[pi] : tParentRestW[i];
        if (map[i]) {
          charQ(THREE, sroot, map[i].s, W[i]); if (MIR) mirQ(W[i]); W[i].multiply(map[i].off);
          inv.copy(PW).invert(); q.copy(inv).multiply(W[i]);
          q.toArray(vals[i], f * 4);
        } else W[i].copy(PW).multiply(tRestL[i]);
      }
      if (limitIdx.length) for (var li = 0; li < limitIdx.length; li++) {   // 限制轉動角度（例如頭往後仰太多，下巴的皮會被拉開）
        var L0 = limitIdx[li]; lq1.fromArray(vals[L0[0]], f * 4); var ang = lq1.angleTo(tRestL[L0[0]]);
        if (ang > L0[1]) { lq0.copy(tRestL[L0[0]]).slerp(lq1, L0[1] / ang); lq0.toArray(vals[L0[0]], f * 4); }
      }
      if (shape && headFix) {                                        // 頭部接觸修正（Q 版大頭）
        for (var i2 = 0; i2 < tb.length; i2++) { if (vals[i2]) tb[i2].quaternion.fromArray(vals[i2], f * 4); if (posTrack[i2]) tb[i2].position.copy(restPos[i2]); }
        troot.updateMatrixWorld(true);
        var hd = opts.debug ? {} : null;
        fixHeadContact(THREE, { troot: troot, sroot: sroot, tByName: tByName, sByName: sByName, shape: shape, scale: scale, opts: headFix, dbg: hd });
        if (hd) (dbgFrames = dbgFrames || []).push([+t.toFixed(2), hd]);
        for (var i3 = 0; i3 < tb.length; i3++) { if (vals[i3]) tb[i3].quaternion.toArray(vals[i3], f * 4); if (posTrack[i3]) tb[i3].position.toArray(posTrack[i3], f * 3); }
      }
      if (cast && tByName.head) {                                    // 施法修飾：上身、頭、手
        for (var i4 = 0; i4 < tb.length; i4++) if (vals[i4]) tb[i4].quaternion.fromArray(vals[i4], f * 4);
        troot.updateMatrixWorld(true);
        castPose(THREE, { troot: troot, tByName: tByName, shape: shape, opts: cast, staffSide: staffSide, rest: restOf });
        for (var i5 = 0; i5 < tb.length; i5++) if (vals[i5]) tb[i5].quaternion.toArray(vals[i5], f * 4);
      }
      d.copy(charP(THREE, sroot, sByName.hips)).sub(sHipsRest).multiplyScalar(scale); if (MIR) d.x = -d.x;
      hc[f * 3] = d.x; hc[f * 3 + 1] = d.y; hc[f * 3 + 2] = d.z;   // 角色座標的臀部位移（先存，最後再去掉整體位移）
      // 手最低的時間點（撿起／放下時手碰到物品的時機）
      if (sByName.lefthand && sByName.righthand) {
        var hy = Math.min(charP(THREE, sroot, sByName.lefthand).y, charP(THREE, sroot, sByName.righthand).y);
        if (hy < handLow.y) { handLow.y = hy; handLow.t = t; }
      }
      // 腳步速度：著地那隻腳（較低的腳）往後滑的速度＝走路速度
      if (feet[0] && feet[1]) {
        var a0 = charP(THREE, sroot, feet[0]), a1 = charP(THREE, sroot, feet[1]), low = a0.y <= a1.y ? 0 : 1, lp = low ? a1 : a0;
        if (footPrev && footPrev.low === low && t > footPrev.t) { footSum += Math.abs(lp.z - footPrev.z) / (t - footPrev.t); footN++; }
        footPrev = { low: low, z: lp.z, t: t };
      }
    }
    mixer.stopAllAction(); mixer.uncacheRoot(model);
    // 手不穿頭：歡呼、揮手、興奮…原動作照一般人比例做，Q 版大頭會被手插進去 → 統一把手臂往外讓開（攀爬類要抓牢，不動；有 headFix、cast 的另有處理）
    if (!headFix && !cast && opts.clear !== false && tByName.head && !/(^|_)(climb|ladder)/i.test(name)) clearHead(THREE, { troot: troot, tb: tb, vals: vals, tByName: tByName, frames: frames, shape: headShapeOf(THREE, rig, troot, tByName.head), wide: /cheer|excited|wave/.test(name), touch: /wipeSweat|thinking|scared|surprised|sad|defeated|neckStretch|stretch|lie/.test(name) });
    if (cast) smoothTracks(vals, tb.map(function (b, i) { return vals[i] && /^(spine|neck|head|(left|right)(shoulder|arm|forearm|hand)$)/.test(norm(b.name)) ? i : -1; }).filter(function (i) { return i >= 0; }), frames, cast.smooth || 3);

    // 整體位移（沒勾 In Place 的動作會往前跑、往上爬…）：預設把水平位移拉回原地，角色的實際移動交給程式
    var L = (frames - 1) * 3, move = { x: hc[L] - hc[0], y: hc[L + 1] - hc[1], z: hc[L + 2] - hc[2] };
    var strip = { x: opts.keepRoot ? 0 : 1, y: opts.stripY ? 1 : 0, z: opts.keepRoot ? 0 : 1 };
    for (var f4 = 0; f4 < frames; f4++) {
      var u = times[f4] / Math.max(1e-6, dur);
      d.set(hc[f4 * 3] - move.x * u * strip.x, hc[f4 * 3 + 1] - move.y * u * strip.y, hc[f4 * 3 + 2] - move.z * u * strip.z).applyMatrix3(hipsParentInv);
      hv[f4 * 3] = hipsRestP.x + d.x; hv[f4 * 3 + 1] = hipsRestP.y + d.y; hv[f4 * 3 + 2] = hipsRestP.z + d.z;
    }
    // 不穿地：Q 版頭（和背包）比 Mixamo 角色大，倒立、地板動作時頭會埋進地面。
    // 逐幀算角色網格（不含腿、腳）最低點，低於站姿地面就把整個人往上抬，頭剛好貼地。
    var groundLift = 0;
    if (opts.ground !== false) groundLift = liftAboveGround(THREE, troot, tb, vals, tHips, hv, frames, hipsParentInv);
    // 頭尾姿勢差（度）：小＝可以無縫循環
    var loopErr = 0, nErr = 0, qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
    vals.forEach(function (v) { if (!v) return; qa.fromArray(v, 0); qb.fromArray(v, (frames - 1) * 4); loopErr += qa.angleTo(qb); nErr++; });
    loopErr = nErr ? loopErr / nErr * 180 / Math.PI : 0;

    /* ---- 還原目標角色姿勢、組成 AnimationClip ---- */
    tb.forEach(function (b, i) { b.quaternion.copy(saved[i].q); b.position.copy(saved[i].p); });
    troot.updateMatrixWorld(true);

    var armSet = {};
    (opts.armBones || ["LeftShoulder", "RightShoulder"]).forEach(function (n) { armSet[n.toLowerCase()] = 1; });
    function isArm(b) { for (var o = b; o && o !== troot; o = o.parent) if (armSet[norm(o.name)]) return true; return false; }
    if (speed !== 1) { for (var f5 = 0; f5 < frames; f5++) times[f5] /= speed; dur /= speed; }   // 播放速度（例如撿起動作太慢）
    var tracks = [], noArms = [], mapped = 0;
    tb.forEach(function (b, i) {
      if (!vals[i]) return;
      mapped++;
      var tr = new THREE.QuaternionKeyframeTrack(b.name + ".quaternion", times, vals[i]);
      tracks.push(tr); if (!isArm(b)) noArms.push(tr);
    });
    tb.forEach(function (b, i) {
      if (!posTrack[i]) return;
      var pt = new THREE.VectorKeyframeTrack(b.name + ".position", times, posTrack[i]);
      tracks.push(pt); if (!isArm(b)) noArms.push(pt);
    });
    var ht = new THREE.VectorKeyframeTrack(tHips.name + ".position", times, hv);
    tracks.push(ht); noArms.push(ht);

    var rootSpeed = Math.hypot(move.x, move.z) / Math.max(1e-6, dur);
    var stride = rootSpeed > 0.15 ? rootSpeed : footN ? footSum / footN * scale * speed : 0;   // 沒勾 In Place：用整體位移算步速
    return {
      clip: new THREE.AnimationClip(name, dur, tracks),
      clipNoArms: new THREE.AnimationClip(name + "_noArms", dur, noArms),
      stride: stride,
      info: { groundLift: groundLift, headFix: !!shape, headDbg: dbgFrames, duration: dur, frames: frames, bones: mapped, total: tb.length, scale: scale, move: move, loopErr: loopErr, handLow: handLow.t / speed / Math.max(1e-6, dur), speed: speed }
    };
  }

  NS.MixamoClip = { load: load, bake: bake };
})(window);
