/*!
 * FaceDecal — 角色表情貼片（程式畫的黏土風五官）
 *
 *   MFChar.FaceDecal.load(THREE, rig, "models/boy_face").then(function (face) {
 *     face.set("sad");      // 換表情
 *     face.set("normal");   // 回到原本的臉（貼片隱藏）
 *   });
 *
 * 原理：
 *   - tools/face_export.py 事先把臉正面投影成 400×400 的圖，算出臉部貼片要用的頂點、UV、五官位置，
 *     並做好一張去掉原本五官的「空白臉」（<角色>_face.png，只有五官附近不透明）。
 *   - 執行時從角色的蒙皮網格複製這些頂點（換算到頭骨座標、沿法線浮起一點點），掛在頭骨上，跟著頭一起動。
 *   - 貼片貼圖是一張 canvas：先畫空白臉蓋住原本的五官，再用程式畫新的眉毛、眼睛、嘴巴。
 */
(function (w) {
  "use strict";
  var NS = w.MFChar;
  var SIZE = 512;

  function loadJSON(url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error("讀不到 " + url); return r.json(); }); }
  function loadImage(url) {
    return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { rej(new Error("讀不到 " + url)); }; im.src = url; });
  }
  function rgb(c, k) { k = k || 1; return "rgb(" + Math.round(c[0] * k) + "," + Math.round(c[1] * k) + "," + Math.round(c[2] * k) + ")"; }

  /* ---------- 黏土風五官畫法（座標是 400×400 臉部投影圖的像素） ---------- */
  function clay(g, col, draw) {
    g.save();
    g.shadowColor = "rgba(40,20,10,0.35)"; g.shadowBlur = 3; g.shadowOffsetY = 1.5;   // 黏土壓在臉上的陰影
    g.fillStyle = rgb(col); g.strokeStyle = rgb(col);
    draw(g, false);
    g.restore();
    g.save();                                                                            // 左上方的亮面
    g.globalAlpha = 0.28; g.fillStyle = rgb(col, 1.7); g.strokeStyle = rgb(col, 1.7);
    g.translate(-0.8, -1.2); g.scale(1, 1);
    draw(g, true);
    g.restore();
  }
  function brow(g, b, side, o) {   // side：-1 畫面左邊的眉（角色右眉），+1 畫面右邊
    var cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, len = (b.x1 - b.x0) * (o.len || 0.92);
    var tilt = o.tilt || 0;               // 正值：內側（靠鼻子那端）往上
    var ix = cx - side * len / 2, ox = cx + side * len / 2;   // 內側、外側端點
    var iy = cy + (o.lift || 0) - tilt * len * 0.5, oy = cy + (o.lift || 0) + tilt * len * 0.5;
    return function (g2, hi) {
      g2.lineCap = "round"; g2.lineWidth = hi ? 3 : (o.thick || 8);
      g2.beginPath(); g2.moveTo(ix, iy); g2.quadraticCurveTo(cx, (iy + oy) / 2 - (o.arch || 4), ox, oy); g2.stroke();
    };
  }
  function eye(e, side, o) {
    var cx = e.cx, cy = e.cy + (o.drop || 0), rx = e.w / 2 * (o.sx || 1), ry = e.h / 2 * (o.sy || 1);
    return function (g2, hi) {
      g2.save();
      if (o.lid) {                    // 上眼皮斜切：內側高、外側低（難過）或相反
        var t = o.lid * side;           // 外側往下切的量（像素）
        var cy0 = cy - ry * (o.cut != null ? o.cut : 0.25);
        g2.beginPath(); g2.moveTo(cx - rx * 1.6, cy0 - t); g2.lineTo(cx + rx * 1.6, cy0 + t); g2.lineTo(cx + rx * 1.6, cy + ry * 2); g2.lineTo(cx - rx * 1.6, cy + ry * 2); g2.closePath(); g2.clip();
      }
      if (hi) { g2.beginPath(); g2.ellipse(cx - rx * 0.25, cy - ry * 0.05, rx * 0.28, ry * 0.22, 0, 0, Math.PI * 2); g2.fill(); }
      else { g2.beginPath(); g2.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g2.fill(); }
      g2.restore();
    };
  }
  function eyeSpark(g, e, o) {        // 眼睛的反光點（白色小點）
    var cx = e.cx - e.w * 0.12, cy = e.cy + (o.drop || 0) + (o.lid ? e.h * 0.08 : -e.h * 0.12);   // 有眼皮時反光點放低一點
    g.save(); g.fillStyle = "rgba(255,255,255,0.85)"; g.beginPath(); g.arc(cx, cy, Math.max(2, e.w * 0.12), 0, Math.PI * 2); g.fill(); g.restore();
  }
  function mouth(m, o) {
    var cx = m.cx, cy = m.cy + (o.dy || 0), hw = m.w / 2 * (o.w || 1), bend = o.bend || 0;   // bend > 0 嘴角往上（笑），< 0 往下
    return function (g2, hi) {
      g2.lineCap = "round"; g2.lineWidth = hi ? 2.5 : (o.thick || 6);
      g2.beginPath(); g2.moveTo(cx - hw, cy - bend * 0.5); g2.quadraticCurveTo(cx, cy + bend * 1.2, cx + hw, cy - bend * 0.5); g2.stroke();
    };
  }

  /* ---------- 表情設定（之後新增表情就在這裡加一筆） ---------- */
  var EXPR = {
    sad: {
      label: "難過",
      brow: { tilt: 0.4, lift: -3, arch: -1, thick: 11 },
      eye: { sy: 0.95, drop: 2, lid: 6, cut: 0.5 },
      mouth: { w: 0.5, dy: 6, bend: -9, thick: 7 }
    }
  };

  function drawFace(g, meta, base, name) {
    var s = SIZE / meta.res, e = EXPR[name];
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, SIZE, SIZE);
    g.drawImage(base, 0, 0, SIZE, SIZE);                       // 空白臉：蓋住原本的五官
    if (!e) return;
    g.setTransform(s, 0, 0, s, 0, 0);
    var col = meta.color.feature;
    meta.brows.forEach(function (b, i) { clay(g, col, brow(g, b, i === 0 ? -1 : 1, e.brow)); });
    meta.eyes.forEach(function (ey, i) { clay(g, col, eye(ey, i === 0 ? -1 : 1, e.eye)); if (e.eye.spark !== false) eyeSpark(g, ey, e.eye); });
    clay(g, col, mouth(meta.mouth, e.mouth));
  }

  /** 從蒙皮網格複製臉部頂點，換算到頭骨座標 */
  function buildGeometry(THREE, rig, meta) {
    var sk = null; rig.root.traverse(function (o) { if (o.isSkinnedMesh && !sk) sk = o; });
    var head = rig.bones && rig.bones.Head;
    if (!sk || !head) throw new Error("角色沒有蒙皮網格或頭骨");
    var hi = sk.skeleton.bones.indexOf(head); if (hi < 0) throw new Error("頭骨不在骨架裡");
    var M = new THREE.Matrix4().copy(sk.skeleton.boneInverses[hi]).multiply(sk.bindMatrix), N3 = new THREE.Matrix3().getNormalMatrix(M);
    var P = sk.geometry.attributes.position, Nn = sk.geometry.attributes.normal, n = meta.verts.length;
    var pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), v = new THREE.Vector3(), nv = new THREE.Vector3();
    var lift = meta.lift || 0.0015;                                    // 浮起一點，避免和臉打架
    for (var i = 0; i < n; i++) {
      var k = meta.verts[i];
      v.fromBufferAttribute(P, k).applyMatrix4(M); nv.fromBufferAttribute(Nn, k).applyMatrix3(N3).normalize();
      v.addScaledVector(nv, lift);
      pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; nor[i * 3] = nv.x; nor[i * 3 + 1] = nv.y; nor[i * 3 + 2] = nv.z;
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(meta.uv), 2));
    geo.setIndex(meta.tris);
    return { geo: geo, head: head, skinned: sk };
  }

  function load(THREE, rig, base) {
    if (rig.__face) return Promise.resolve(rig.__face);
    var ver = base.indexOf("?") >= 0 ? base.slice(base.indexOf("?")) : "", path = base.split("?")[0];
    return Promise.all([loadJSON(path + "_face.json" + ver), loadImage(path + "_face.png" + ver)]).then(function (r) {
      var meta = r[0], img = r[1], b = buildGeometry(THREE, rig, meta);
      var cv = w.document.createElement("canvas"); cv.width = cv.height = SIZE;
      var g = cv.getContext("2d");
      var tex = new THREE.CanvasTexture(cv);
      var src = b.skinned.material && b.skinned.material.map; if (src) tex.encoding = src.encoding;
      tex.anisotropy = 4;
      var mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.78, metalness: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
      var mesh = new THREE.Mesh(b.geo, mat); mesh.name = "FaceDecal"; mesh.renderOrder = 2; mesh.visible = false; mesh.frustumCulled = false;
      b.head.add(mesh);
      var face = {
        name: "normal", mesh: mesh,
        names: Object.keys(EXPR),
        label: function (n) { return EXPR[n] ? EXPR[n].label : "平常"; },
        set: function (n) {
          if (!EXPR[n]) n = "normal";
          if (n === face.name) return;
          face.name = n;
          if (n === "normal") { mesh.visible = false; return; }
          drawFace(g, meta, img, n); tex.needsUpdate = true; mesh.visible = true;
        },
        dispose: function () { b.head.remove(mesh); b.geo.dispose(); mat.dispose(); tex.dispose(); delete rig.__face; }
      };
      rig.__face = face;
      return face;
    });
  }

  NS.FaceDecal = { load: load, EXPR: EXPR, draw: drawFace };
})(window);
