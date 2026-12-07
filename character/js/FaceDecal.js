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
  var TAU = Math.PI * 2;
  function clay(g, col, draw) {           // 先畫本體（帶壓在臉上的陰影），再疊一層左上方亮面
    g.save(); g.shadowColor = "rgba(40,20,10,0.35)"; g.shadowBlur = 3; g.shadowOffsetY = 1.5;
    g.fillStyle = rgb(col); g.strokeStyle = rgb(col); draw(g, false); g.restore();
    g.save(); g.globalAlpha = 0.28; g.fillStyle = rgb(col, 1.7); g.strokeStyle = rgb(col, 1.7); g.translate(-0.8, -1.2); draw(g, true); g.restore();
  }
  function spark(g, x, y, r) { g.save(); g.fillStyle = "rgba(255,255,255,0.9)"; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.restore(); }
  function star(g, x, y, r) {             // 四角星亮光（興奮）
    g.save(); g.fillStyle = "rgba(255,255,255,0.95)"; g.beginPath();
    for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4 - Math.PI / 2, rr = i % 2 ? r * 0.32 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    g.closePath(); g.fill(); g.restore();
  }

  /** 眉毛。side：-1 畫面左邊（角色的右眉），+1 畫面右邊；tilt > 0 內側（靠鼻子）往上 */
  function drawBrow(g, col, b, side, o) {
    var cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, len = (b.x1 - b.x0) * (o.len || 0.92);
    var lift = (o.lift || 0) + (o.raise && o.raise.side === side ? o.raise.lift : 0), tilt = o.tilt || 0;
    var ix = cx - side * len / 2, ox = cx + side * len / 2, iy = cy + lift - tilt * len * 0.5, oy = cy + lift + tilt * len * 0.5;
    clay(g, col, function (g2, hi) {
      g2.lineCap = "round"; g2.lineWidth = hi ? 3 : (o.thick || 10);
      g2.beginPath(); g2.moveTo(ix, iy); g2.quadraticCurveTo(cx, (iy + oy) / 2 - (o.arch || 3), ox, oy); g2.stroke();
    });
  }

  /** 眼睛 */
  function drawEye(g, col, e, side, o) {
    var t = o.type || "oval", lx = (o.look ? o.look[0] : 0) * e.w * 0.5, ly = (o.look ? o.look[1] : 0) * e.h * 0.5;
    var cx = e.cx + lx, cy = e.cy + (o.drop || 0) + ly, rx = e.w / 2 * (o.sx || 1), ry = e.h / 2 * (o.sy || 1);
    if (t === "arc") {                      // 笑瞇眼 ∩
      clay(g, col, function (g2, hi) {
        g2.lineCap = "round"; g2.lineWidth = hi ? 3 : (o.thick || 8);
        g2.beginPath(); g2.moveTo(cx - rx * 1.15, cy + ry * 0.25); g2.quadraticCurveTo(cx, cy - ry * 1.05, cx + rx * 1.15, cy + ry * 0.25); g2.stroke();
      });
      return;
    }
    if (t === "white") {                    // 害怕：瞪大的眼白＋小瞳孔
      g.save(); g.shadowColor = "rgba(40,20,10,0.3)"; g.shadowBlur = 3; g.shadowOffsetY = 1;
      g.fillStyle = "#fffaf4"; g.strokeStyle = rgb(col); g.lineWidth = 3.5;
      g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, TAU); g.fill(); g.stroke(); g.restore();
      var pr = rx * (o.pupil || 0.35);
      clay(g, col, function (g2, hi) { g2.beginPath(); g2.arc(cx + side * -rx * 0.05, cy + ry * 0.1, hi ? pr * 0.4 : pr, 0, TAU); g2.fill(); });
      return;
    }
    clay(g, col, function (g2, hi) {
      g2.save();
      if (o.lid != null || o.cut != null) {   // 上眼皮切掉一塊：lid > 0 外側往下（難過、累），< 0 內側往下（生氣）
        var k = (o.lid || 0) * side, y0 = cy - ry * (o.cut != null ? o.cut : 0.25);
        g2.beginPath(); g2.moveTo(cx - rx * 1.6, y0 - k); g2.lineTo(cx + rx * 1.6, y0 + k); g2.lineTo(cx + rx * 1.6, cy + ry * 2); g2.lineTo(cx - rx * 1.6, cy + ry * 2); g2.closePath(); g2.clip();
      }
      g2.beginPath();
      if (hi) g2.ellipse(cx - rx * 0.25, cy - ry * 0.05, rx * 0.28, ry * 0.22, 0, 0, TAU); else g2.ellipse(cx, cy, rx, ry, 0, 0, TAU);
      g2.fill(); g2.restore();
    });
    if (o.spark === false) return;
    var lidded = o.lid != null || o.cut != null;
    var sx = cx - rx * 0.3, sy = cy + (lidded ? ry * 0.2 : -ry * 0.3);
    if (t === "star") { star(g, sx, sy - ry * 0.05, rx * 0.75); spark(g, cx + rx * 0.35, cy + ry * 0.45, rx * 0.18); }
    else spark(g, sx, sy, Math.max(2, rx * (t === "round" ? 0.3 : 0.24)));
  }

  /** 嘴巴 */
  function drawMouth(g, col, m, o) {
    var t = o.type || "curve", cx = m.cx + (o.dx || 0), cy = m.cy + (o.dy || 0), hw = m.w / 2 * (o.w || 1), h = o.h || 16;
    var inside = "#7d2f27", tongue = "#e58a86";
    function outlined(path) {
      g.save(); g.shadowColor = "rgba(40,20,10,0.3)"; g.shadowBlur = 3; g.shadowOffsetY = 1.2;
      g.fillStyle = inside; path(); g.fill(); g.restore();
      g.save(); path(); g.clip(); g.fillStyle = tongue; g.beginPath(); g.ellipse(cx, cy + h * 0.85, hw * 0.55, h * 0.45, 0, 0, TAU); g.fill(); g.restore();
      g.save(); g.strokeStyle = rgb(col); g.lineWidth = 3.5; g.lineJoin = "round"; path(); g.stroke(); g.restore();
    }
    if (t === "open") {                      // 張口笑（D 字形）
      outlined(function () { g.beginPath(); g.moveTo(cx - hw, cy - h * 0.15); g.quadraticCurveTo(cx, cy + h * 0.05, cx + hw, cy - h * 0.15); g.quadraticCurveTo(cx + hw * 0.6, cy + h * 1.25, cx, cy + h * 1.2); g.quadraticCurveTo(cx - hw * 0.6, cy + h * 1.25, cx - hw, cy - h * 0.15); g.closePath(); });
      return;
    }
    if (t === "o" || t === "oval") {        // 驚訝的 O 型嘴、累的小開口
      outlined(function () { g.beginPath(); g.ellipse(cx, cy + h * 0.3, hw, h / 2, 0, 0, TAU); });
      return;
    }
    clay(g, col, function (g2, hi) {
      g2.lineCap = "round"; g2.lineJoin = "round"; g2.lineWidth = hi ? 2.5 : (o.thick || 7);
      g2.beginPath();
      if (t === "wavy") {                     // 害怕、失落：波浪嘴
        var n = o.waves || 4, amp = o.amp || 3;
        for (var i = 0; i <= n * 2; i++) { var x = cx - hw + (2 * hw) * i / (n * 2), y = cy + (i % 2 ? -amp : amp); if (i) g2.lineTo(x, y); else g2.moveTo(x, y); }
      } else if (t === "side") {              // 思考：歪一邊的短嘴
        var tl = o.tilt || -0.25; g2.moveTo(cx - hw, cy - tl * hw); g2.quadraticCurveTo(cx, cy + 2, cx + hw, cy + tl * hw);
      } else {                                 // 一般弧線：bend > 0 笑、< 0 嘴角往下
        var bend = o.bend || 0; g2.moveTo(cx - hw, cy - bend * 0.5); g2.quadraticCurveTo(cx, cy + bend * 1.2, cx + hw, cy - bend * 0.5);
      }
      g2.stroke();
    });
  }

  /* ---------- 額外符號：腮紅、汗滴、眼淚、生氣青筋、陰影線 ---------- */
  function blush(g, meta, a) {
    meta.eyes.forEach(function (e, i) {
      var x = e.cx + (i === 0 ? -1 : 1) * e.w * 0.6, y = e.cy + e.h * 1.15, r = e.w * 1.25;
      var gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, "rgba(240,110,110," + a + ")"); gr.addColorStop(1, "rgba(240,110,110,0)");
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, r, r * 0.6, 0, 0, TAU); g.fill();
    });
  }
  function flush(g, meta, a) {             // 生氣：整張臉脹紅（中間、臉頰最紅，往外漸淡到貼片邊緣）
    var L = meta.eyes[0], R = meta.eyes[1], cx = (L.cx + R.cx) / 2, d = R.cx - L.cx, cy = (L.cy + meta.mouth.cy) / 2;
    var rx = d * 0.92, ry = d * 0.8;
    g.save(); g.translate(cx, cy); g.scale(1, ry / rx);
    var gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    gr.addColorStop(0, "rgba(226,62,52," + a + ")"); gr.addColorStop(0.55, "rgba(226,62,52," + (a * 0.8) + ")"); gr.addColorStop(1, "rgba(226,62,52,0)");
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx, 0, TAU); g.fill(); g.restore();
  }
  function drop(g, x, y, r, color) {       // 水滴（汗、淚）
    g.save(); g.shadowColor = "rgba(30,60,90,0.25)"; g.shadowBlur = 2; g.shadowOffsetY = 1;
    g.fillStyle = color || "#9fd6f2"; g.beginPath(); g.moveTo(x, y - r * 1.8); g.quadraticCurveTo(x + r * 1.1, y - r * 0.2, x, y + r); g.quadraticCurveTo(x - r * 1.1, y - r * 0.2, x, y - r * 1.8); g.fill(); g.restore();
    spark(g, x - r * 0.3, y - r * 0.1, r * 0.25);
  }
  function tearStreak(g, e, side) {        // 難過：眼角下方的淚痕＋淚滴
    var x = e.cx + side * e.w * 0.55, y0 = e.cy + e.h * 0.55, y1 = y0 + e.h * 0.9;
    g.save(); g.lineCap = "round";
    var gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, "rgba(110,185,235,0.95)"); gr.addColorStop(1, "rgba(110,185,235,0.45)");
    g.strokeStyle = gr; g.lineWidth = 7; g.beginPath(); g.moveTo(x, y0); g.quadraticCurveTo(x + side * 3, (y0 + y1) / 2, x + side * 1, y1); g.stroke();
    g.strokeStyle = "rgba(255,255,255,0.6)"; g.lineWidth = 2; g.beginPath(); g.moveTo(x - side * 1.2, y0 + 2); g.quadraticCurveTo(x + side * 2, (y0 + y1) / 2, x, y1 - 4); g.stroke();
    g.restore();
    drop(g, x + side * 1, y1 + 6, 7.5, "#86c6ee");
  }
  function angerMark(g, x, y, r) {          // 漫畫的生氣青筋
    g.save(); g.strokeStyle = "#d8463c"; g.lineWidth = 4; g.lineCap = "round";
    for (var i = 0; i < 4; i++) {
      g.save(); g.translate(x, y); g.rotate(i * Math.PI / 2 + Math.PI / 4);
      g.beginPath(); g.moveTo(r * 0.35, -r * 0.55); g.quadraticCurveTo(r * 0.2, 0, r * 0.35, r * 0.55); g.stroke(); g.restore();
    }
    g.restore();
  }
  function gloom(g, meta) {                // 失落：額頭的陰影線
    var x0 = meta.brows[0].x0, x1 = meta.brows[1].x1, y0 = Math.min(meta.brows[0].y0, meta.brows[1].y0) - 38, y1 = y0 + 30;
    g.save(); g.strokeStyle = "rgba(110,90,170,0.45)"; g.lineWidth = 3.5; g.lineCap = "round";
    for (var i = 0; i < 6; i++) { var x = x0 + (x1 - x0) * (i + 0.5) / 6; g.beginPath(); g.moveTo(x, y0 + (i % 2) * 4); g.lineTo(x, y1 - (i % 3) * 3); g.stroke(); }
    g.restore();
  }

  /* ---------- 表情設定（之後新增表情就在這裡加一筆） ---------- */
  var EXPR = {
    happy: { label: "開心", brow: { lift: -5, tilt: 0.08, arch: 6 }, eye: { type: "arc" }, mouth: { type: "open", w: 0.8, h: 20, dy: -4 }, blush: 0.45 },
    angry: { label: "生氣", brow: { lift: 9, tilt: -0.5, arch: -2, thick: 13 }, eye: { lid: -7, cut: 0.25, sy: 0.9 }, mouth: { w: 0.5, dy: 8, bend: -7 }, anger: true, flush: 0.42, blush: 0.7 },
    sad: { label: "難過", brow: { tilt: 0.4, lift: -3, arch: -1, thick: 11 }, eye: { sy: 0.95, drop: 2, lid: 6, cut: 0.5 }, mouth: { w: 0.5, dy: 6, bend: -9 }, tears: true },
    excited: { label: "興奮", brow: { lift: -9, tilt: 0.05, arch: 7 }, eye: { type: "star", sx: 1.15, sy: 1.1 }, mouth: { type: "open", w: 0.95, h: 27, dy: -6 }, blush: 0.6 },
    defeated: { label: "失落", brow: { tilt: 0.32, lift: 3, arch: -2 }, eye: { cut: 0.05, drop: 5, sy: 0.85, lid: 3 }, mouth: { type: "wavy", w: 0.42, dy: 8, amp: 2.2, waves: 3, thick: 6 }, tear: true, gloom: true },
    scared: { label: "害怕", brow: { tilt: 0.5, lift: -9, arch: 2 }, eye: { type: "white", sx: 1.25, sy: 1.1, pupil: 0.33 }, mouth: { type: "wavy", w: 0.6, dy: 6, amp: 4, waves: 4 }, sweat: 1 },
    surprised: { label: "驚訝", brow: { lift: -14, tilt: 0.1, arch: 9 }, eye: { type: "round", sx: 1.3, sy: 1.05 }, mouth: { type: "o", w: 0.3, h: 22, dy: 2 } },
    tired: { label: "累了", brow: { tilt: 0.25, lift: 3, arch: 0 }, eye: { cut: 0.05, drop: 4, sy: 0.9, spark: false }, mouth: { type: "oval", w: 0.33, h: 10, dy: 6 }, sweat: 2 },
    thinking: { label: "思考", brow: { arch: 3, raise: { side: 1, lift: -10 } }, eye: { look: [0.3, -0.28] }, mouth: { type: "side", w: 0.32, dx: 10, dy: 4, tilt: -0.3 } }
  };

  function drawFace(g, meta, base, name) {
    var s = SIZE / meta.res, e = EXPR[name];
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, SIZE, SIZE);
    g.drawImage(base, 0, 0, SIZE, SIZE);                       // 空白臉：蓋住原本的五官
    if (!e) return;
    g.setTransform(s, 0, 0, s, 0, 0);
    var col = meta.color.feature;
    if (e.flush) flush(g, meta, e.flush);
    if (e.blush) blush(g, meta, e.blush);
    if (e.gloom) gloom(g, meta);
    meta.brows.forEach(function (b, i) { drawBrow(g, col, b, i === 0 ? -1 : 1, e.brow || {}); });
    meta.eyes.forEach(function (ey, i) { drawEye(g, col, ey, i === 0 ? -1 : 1, e.eye || {}); });
    drawMouth(g, col, meta.mouth, e.mouth || {});
    var R = meta.eyes[1], L = meta.eyes[0];
    if (e.tears) meta.eyes.forEach(function (ey, i) { tearStreak(g, ey, i === 0 ? -1 : 1); });
    if (e.tear) drop(g, L.cx - L.w * 0.1, L.cy + L.h * 0.95, 5);
    if (e.sweat) { drop(g, R.cx + R.w * 2.1, R.cy - R.h * 0.9, 6); if (e.sweat > 1) drop(g, R.cx + R.w * 2.6, R.cy + R.h * 0.1, 4.5); }
    if (e.anger) angerMark(g, R.cx + R.w * 1.9, meta.brows[1].y0 - 22, 13);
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
      var sm = b.skinned.material, phys = sm && sm.isMeshPhysicalMaterial;     // 角色有黏土光澤時，臉部貼片用同樣的光澤，臉才不會比身體霧
      var mat = new THREE[phys ? "MeshPhysicalMaterial" : "MeshStandardMaterial"](Object.assign({ map: tex, transparent: true, depthWrite: false, roughness: phys ? sm.roughness : 0.78, metalness: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 },
        phys ? { clearcoat: sm.clearcoat, clearcoatRoughness: sm.clearcoatRoughness } : {}));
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
