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
  var SIZE = 1024;

  function loadJSON(url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error("讀不到 " + url); return r.json(); }); }
  function loadImage(url) {
    return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { rej(new Error("讀不到 " + url)); }; im.src = url; });
  }

  /* ---------- 黏土風五官畫法（2026-12-25 依使用者的「表情參考包」重畫）
     座標是 400×400 臉部投影圖的像素；尺寸都以兩眼距離 d 為單位，四種臉型共用同一套設定 ---------- */
  var TAU = Math.PI * 2, INK = [52, 30, 19];
  function mix(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
  function rgba(c, a) { return "rgba(" + Math.round(c[0]) + "," + Math.round(c[1]) + "," + Math.round(c[2]) + "," + a + ")"; }
  function soft(g, blur, dy, a) { g.shadowColor = "rgba(70,30,12," + (a || 0.35) + ")"; g.shadowBlur = blur * SIZE / 400; g.shadowOffsetY = dy * SIZE / 400; }
  function qp(a, c, b, t) { var u = 1 - t; return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]; }
  /** 有粗細變化的筆畫：沿二次曲線 a→c→b，width(t) 是該處的粗細；回傳路徑函式 */
  function taper(a, c, b, width) {
    var L = [], R = [], n = 20, k;
    for (k = 0; k <= n; k++) { var t = k / n, p = qp(a, c, b, t), q = qp(a, c, b, Math.min(1, t + 0.02)), o = qp(a, c, b, Math.max(0, t - 0.02)), dx = q[0] - o[0], dy = q[1] - o[1], l = Math.hypot(dx, dy) || 1, h = width(t) / 2; L.push([p[0] - dy / l * h, p[1] + dx / l * h]); R.push([p[0] + dy / l * h, p[1] - dx / l * h]); }
    function cap(o, from, h) { var a0 = Math.atan2(from[1] - o[1], from[0] - o[0]), C = []; for (var i = 1; i < 8; i++) C.push([o[0] + Math.cos(a0 - i * Math.PI / 8) * h, o[1] + Math.sin(a0 - i * Math.PI / 8) * h]); return C; }   // 圓頭
    var path = L.concat(cap(b, L[n], width(1) / 2), R.slice().reverse(), cap(a, R[0], width(0) / 2));
    return function (g) { g.beginPath(); path.forEach(function (v, i) { if (i) g.lineTo(v[0], v[1]); else g.moveTo(v[0], v[1]); }); g.closePath(); };
  }
  /** 一條黏土：上緣亮、下緣暗、壓在臉上的柔和陰影 */
  function clayFill(g, path, col, y0, y1) {
    var gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, rgba(mix(col, [255, 225, 190], 0.20), 1)); gr.addColorStop(0.5, rgba(col, 1)); gr.addColorStop(1, rgba(mix(col, [0, 0, 0], 0.22), 1));
    g.save(); soft(g, 2.2, 1.4, 0.38); g.fillStyle = gr; path(g); g.fill("nonzero"); g.restore();
  }

  /** 眉毛：side −1＝畫面左、+1＝畫面右；tilt > 0 內側（靠鼻子）往上；in 往中間靠 */
  function drawBrow(g, c, b, side, o) {
    var d = c.d, cx = (b.x0 + b.x1) / 2 - side * (o.in || 0) * d, cy = (b.y0 + b.y1) / 2, len = d * (o.len || 0.36), r = o.sides ? o.sides[side < 0 ? 0 : 1] : {};
    var lift = (r.lift != null ? r.lift : o.lift || 0) * d, tilt = r.tilt != null ? r.tilt : o.tilt || 0, arch = (r.arch != null ? r.arch : o.arch || 0) * d, T = d * (o.thick || 0.082);
    var a = [cx - side * len / 2, cy - lift - tilt * len / 2], e = [cx + side * len / 2, cy - lift + tilt * len / 2], m = [cx + side * len * 0.06, (a[1] + e[1]) / 2 - arch * 2];
    clayFill(g, taper(a, m, e, function (t) { return T * (0.74 + 0.5 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.62) - 0.62 * t * t); }), c.brow, cy - lift - T - arch, cy - lift + T);
  }

  /** 眼睛：rx、ry＝大小（× d）；white＝有眼白；iris＝瞳孔佔眼睛的比例；lid＝上眼皮蓋住多少（0～1）、slope＝眼皮斜度（> 0 外側往下） */
  function drawEye(g, c, e, side, o) {
    var d = c.d, cx = e.cx, cy = e.cy + (o.dy || 0) * d, rx = d * (o.rx || 0.10), ry = d * (o.ry || 0.145);
    if (o.arc) {                            // 笑瞇眼 ∩
      var w1 = d * 0.155, h1 = d * 0.15; clayFill(g, taper([cx - w1, cy + h1 * 0.55], [cx, cy - h1 * 1.25], [cx + w1, cy + h1 * 0.55], function (t) { return d * (0.034 + 0.032 * Math.sin(t * Math.PI)); }), INK, cy - h1, cy + h1); return;
    }
    var lid = o.lid || 0, sl = (o.slope || 0) * side * rx, ly = cy - ry + 2 * ry * lid;
    function shape(k) { g.beginPath(); g.ellipse(cx, cy, rx * (k || 1), ry * (k || 1), 0, 0, TAU); }
    function clipLid() { if (!lid) return; g.beginPath(); g.moveTo(cx - rx * 2, ly - sl * 2); g.quadraticCurveTo(cx, ly - ry * 0.10, cx + rx * 2, ly + sl * 2); g.lineTo(cx + rx * 2, cy + ry * 3); g.lineTo(cx - rx * 2, cy + ry * 3); g.closePath(); g.clip(); }
    var ik = o.white ? o.iris || 0.74 : 1, ix = cx + (o.look ? o.look[0] : 0) * rx, iy = cy + (o.look ? o.look[1] : 0) * ry, ir = rx * (o.white ? Math.min(0.96, ik * 1.12) : 1), ih = ry * ik;
    g.save(); clipLid();
    g.save(); soft(g, 2, 1, 0.3); g.fillStyle = o.white ? "#fffaf3" : rgba(INK, 1); shape(); g.fill(); g.restore();
    shape(); g.clip();
    if (o.white) { var wg = g.createLinearGradient(0, cy - ry, 0, cy + ry); wg.addColorStop(0, "rgba(150,110,85,0.55)"); wg.addColorStop(0.38, "rgba(255,250,243,0)"); g.fillStyle = wg; g.fillRect(cx - rx, cy - ry, rx * 2, ry * 2); }
    var gr = g.createLinearGradient(0, iy - ih, 0, iy + ih); gr.addColorStop(0, "#1f100a"); gr.addColorStop(0.45, "#3d2114"); gr.addColorStop(1, o.white ? "#92592f" : "#6b3f25");
    g.fillStyle = gr; g.beginPath(); g.ellipse(ix, iy, ir, ih, 0, 0, TAU); g.fill();
    if (o.white) { g.strokeStyle = "rgba(38,18,10,0.85)"; g.lineWidth = d * 0.012; g.stroke(); g.fillStyle = "rgba(20,9,5,0.85)"; g.beginPath(); g.ellipse(ix, iy - ih * 0.05, ir * 0.52, ih * 0.52, 0, 0, TAU); g.fill(); }
    if (o.wet) {                            // 含淚：下緣一圈水光
      var tg = g.createLinearGradient(0, cy + ry * 0.35, 0, cy + ry); tg.addColorStop(0, "rgba(190,228,250,0)"); tg.addColorStop(1, "rgba(190,228,250,0.95)"); g.fillStyle = tg; g.fillRect(cx - rx, cy, rx * 2, ry);
    }
    var sh = o.shine == null ? 1 : o.shine, top = Math.max(iy - ih * 0.42, lid ? ly + ry * 0.30 : -1e9);
    if (sh > 0) { g.fillStyle = "rgba(255,255,255,0.97)"; g.beginPath(); g.ellipse(ix + ir * 0.30, top, ir * 0.25 * sh, ih * 0.20 * sh, 0.3, 0, TAU); g.fill(); g.beginPath(); g.arc(ix - ir * 0.34, iy + ih * 0.42, ir * 0.13 * sh, 0, TAU); g.fill(); }
    if (o.wet) { g.beginPath(); g.arc(ix - ir * 0.30, top + ih * 0.18, ir * 0.17, 0, TAU); g.fill(); }
    g.restore();
    // 上眼線（有眼皮時沿著眼皮）、女生的睫毛
    var lw = d * (o.line || 0.034), A, M, B;
    if (lid) { var u = Math.min(0.999, Math.abs(1 - 2 * lid)), hx = rx * Math.max(0.72, Math.sqrt(1 - u * u)) * 1.14; A = [cx - hx, ly - sl * hx / rx]; B = [cx + hx, ly + sl * hx / rx]; M = [cx, ly - ry * 0.10]; }
    else if (o.white) { A = [cx - rx * 0.98, cy - ry * 0.30]; B = [cx + rx * 0.98, cy - ry * 0.30]; M = [cx, cy - ry * 1.72]; }
    if (A) { g.save(); g.fillStyle = rgba(INK, 1); taper(A, M, B, function (t) { return lw * (0.45 + 0.75 * Math.sin(t * Math.PI)); })(g); g.fill("nonzero"); g.restore(); }
    if (c.girl && (o.white || o.lash)) {
      var P0 = side > 0 ? B : A; if (P0) [[0.055, -0.045], [0.066, -0.008]].forEach(function (q, n) { g.fillStyle = rgba(INK, 1); var s0 = [P0[0] - side * d * 0.012 * (1 - n), P0[1] - d * 0.022 * (1 - n)], s1 = [s0[0] + side * d * q[0], s0[1] + d * q[1]]; taper(s0, [(s0[0] + s1[0]) / 2, (s0[1] + s1[1]) / 2 + d * 0.012], s1, function (t) { return d * 0.026 * (1 - 0.75 * t); })(g); g.fill("nonzero"); });
    }
    if (o.white) { g.save(); g.strokeStyle = rgba(mix(c.skin, INK, 0.45), 0.55); g.lineWidth = d * 0.010; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0.25, Math.PI - 0.25); g.stroke(); g.restore(); }
    if (o.crease) { g.save(); g.strokeStyle = rgba(mix(c.skin, [120, 60, 35], 0.45), 0.7); g.lineWidth = d * 0.014; g.lineCap = "round"; g.beginPath(); g.moveTo(cx - rx * 1.0, ly - ry * 0.42 - sl); g.quadraticCurveTo(cx, ly - ry * 0.72, cx + rx * 1.0, ly - ry * 0.42 + sl); g.stroke(); g.restore(); }
    if (o.bag) { g.save(); g.strokeStyle = rgba(mix(c.skin, [120, 60, 45], 0.45), 0.75); g.lineWidth = d * 0.016; g.lineCap = "round"; g.beginPath(); g.moveTo(cx - rx * 0.95, cy + ry * 0.92); g.quadraticCurveTo(cx, cy + ry * 1.42, cx + rx * 0.95, cy + ry * 0.92); g.stroke(); g.restore(); }
  }

  /** 嘴巴：smile 張口笑（牙齒＋舌頭）、frown 嘴角往下、wail 張口哀號（害怕、累）、o 驚訝、small 歪一邊的小嘴 */
  function drawMouth(g, c, m, o) {
    var d = c.d, cx = m.cx + (o.dx || 0) * d, cy = m.cy + (o.dy || 0) * d, hw = d * (o.w || 0.3) / 2, h = d * (o.h || 0.1), path;
    if (o.type === "frown" || o.type === "small") {
      var k = o.type === "small", a = [cx - hw, cy + h * (k ? 0.55 : 0.5)], b = [cx + hw, cy + h * (k ? 0.10 : 0.5)];
      clayFill(g, taper(a, [cx + (k ? hw * 0.2 : 0), cy - h * (k ? 0.75 : 1.0)], b, function (t) { return d * (o.thick || 0.040) * (0.55 + 0.6 * Math.sin(t * Math.PI)); }), mix(INK, [120, 55, 35], 0.45), cy - h, cy + h);
      var sg = g.createRadialGradient(cx, cy + h * 0.5 + d * 0.075, 0, cx, cy + h * 0.5 + d * 0.075, hw * 0.75); sg.addColorStop(0, rgba(mix(c.skin, [110, 45, 25], 0.5), 0.30)); sg.addColorStop(1, rgba(c.skin, 0));   // 下唇的淡陰影
      g.save(); g.translate(0, (cy + h * 0.5 + d * 0.075) * 0.65); g.scale(1, 0.35); g.fillStyle = sg; g.beginPath(); g.arc(cx, cy + h * 0.5 + d * 0.075, hw * 0.75, 0, TAU); g.fill(); g.restore(); return;
    }
    if (o.type === "smile") path = function () { g.beginPath(); g.moveTo(cx - hw, cy - h * 0.42); g.quadraticCurveTo(cx, cy - h * 0.20, cx + hw, cy - h * 0.42); g.quadraticCurveTo(cx + hw * 1.05, cy - h * 0.30, cx + hw * 0.93, cy - h * 0.05); g.bezierCurveTo(cx + hw * 0.62, cy + h * 0.62, cx - hw * 0.62, cy + h * 0.62, cx - hw * 0.93, cy - h * 0.05); g.quadraticCurveTo(cx - hw * 1.05, cy - h * 0.30, cx - hw, cy - h * 0.42); g.closePath(); };
    else if (o.type === "wail") path = function () { g.beginPath(); g.moveTo(cx - hw, cy + h * 0.28); g.bezierCurveTo(cx - hw * 0.86, cy - h * 0.62, cx + hw * 0.86, cy - h * 0.62, cx + hw, cy + h * 0.28); g.quadraticCurveTo(cx + hw * 0.94, cy + h * 0.60, cx + hw * 0.58, cy + h * 0.44); g.quadraticCurveTo(cx, cy + h * 0.26, cx - hw * 0.58, cy + h * 0.44); g.quadraticCurveTo(cx - hw * 0.94, cy + h * 0.60, cx - hw, cy + h * 0.28); g.closePath(); };
    else path = function () { g.beginPath(); g.ellipse(cx, cy, hw, h / 2, 0, 0, TAU); };
    var gr = g.createLinearGradient(0, cy - h / 2, 0, cy + h / 2); gr.addColorStop(0, "#4a1511"); gr.addColorStop(1, "#8c3129");
    g.save(); soft(g, 2.5, 1.2, 0.35); g.fillStyle = gr; path(); g.fill(); g.restore();
    g.save(); path(); g.clip();
    var ty = o.type === "smile" ? cy + h * 0.40 : o.type === "wail" ? cy + h * 0.52 : cy + h * 0.42, tw = hw * (o.type === "o" ? 0.80 : 0.62), th = h * (o.type === "wail" ? 0.36 : 0.32), tg = g.createLinearGradient(0, ty - th, 0, ty + th); tg.addColorStop(0, "#ee8f88"); tg.addColorStop(1, "#c95a56");
    g.fillStyle = tg; g.beginPath(); g.ellipse(cx, ty, tw, th, 0, 0, TAU); g.fill(); g.fillStyle = "rgba(255,215,208,0.45)"; g.beginPath(); g.ellipse(cx - tw * 0.25, ty - th * 0.55, tw * 0.35, th * 0.16, 0, 0, TAU); g.fill();
    if (o.type === "smile") {               // 上排牙齒：貼著上唇的一條，兩端收圓
      g.save(); soft(g, 1.5, 1.2, 0.5); g.fillStyle = "#fffaf0"; g.beginPath(); g.moveTo(cx - hw * 0.84, cy - h * 0.60); g.lineTo(cx + hw * 0.84, cy - h * 0.60); g.quadraticCurveTo(cx + hw * 0.84, cy - h * 0.13, cx + hw * 0.62, cy - h * 0.10); g.quadraticCurveTo(cx, cy + h * 0.03, cx - hw * 0.62, cy - h * 0.10); g.quadraticCurveTo(cx - hw * 0.84, cy - h * 0.13, cx - hw * 0.84, cy - h * 0.60); g.fill(); g.restore();
    }
    g.restore();
    g.save(); g.strokeStyle = rgba(mix(INK, [150, 60, 40], 0.5), 0.9); g.lineWidth = d * 0.017; g.lineJoin = "round"; path(); g.stroke(); g.restore();
  }

  /* ---------- 腮紅、皺紋、淚珠、汗滴 ---------- */
  function blush(g, c, a, hatch) {
    c.meta.eyes.forEach(function (e, i) {
      var s = i ? 1 : -1, x = e.cx + s * c.d * 0.13, y = e.cy + c.d * 0.36, r = c.d * 0.27, gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, "rgba(236,96,84," + a + ")"); gr.addColorStop(0.5, "rgba(236,96,84," + a * 0.55 + ")"); gr.addColorStop(1, "rgba(236,96,84,0)"); g.save(); g.translate(0, y * 0.22); g.scale(1, 0.78); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.restore();
      if (hatch) for (var k = -1; k <= 1; k++) { g.fillStyle = "rgba(222,92,78,0.62)"; var hx = x + k * c.d * 0.065; taper([hx + c.d * 0.022, y - c.d * 0.042], [hx, y], [hx - c.d * 0.022, y + c.d * 0.042], function (t) { return c.d * 0.020 * (0.5 + 0.6 * Math.sin(t * Math.PI)); })(g); g.fill("nonzero"); }
    });
  }
  function wrinkle(g, c, n) {              // 眉心的皺紋
    var L = c.meta.brows, x = (L[0].x1 + L[1].x0) / 2, y = (L[0].y0 + L[0].y1 + L[1].y0 + L[1].y1) / 4 - c.d * 0.02, d = c.d; g.fillStyle = rgba(mix(c.skin, [105, 50, 28], 0.5), 0.75);
    (n > 1 ? [-1, 1] : [0]).forEach(function (s) { var x0 = x + s * d * 0.05; taper([x0 - s * d * 0.012, y - d * 0.06], [x0 + s * d * 0.018, y], [x0 - s * d * 0.004, y + d * 0.055], function (t) { return d * 0.022 * (0.4 + 0.7 * Math.sin(t * Math.PI)); })(g); g.fill("nonzero"); });
  }
  function water(g, x, y, r, tail) {        // 淚珠（tail 0）、汗滴（tail 1.6）：半透明的藍，下緣亮、上方有白色反光
    g.save(); g.shadowColor = "rgba(45,85,120,0.45)"; g.shadowBlur = 2.5 * SIZE / 400; g.shadowOffsetY = 1.2 * SIZE / 400;
    var gr = g.createLinearGradient(0, y - r * (1 + tail), 0, y + r); gr.addColorStop(0, "rgba(205,235,250,0.95)"); gr.addColorStop(0.6, "rgba(132,196,234,0.97)"); gr.addColorStop(1, "rgba(205,238,252,1)"); g.fillStyle = gr; g.beginPath();
    if (tail) { g.moveTo(x, y - r * (1 + tail)); g.bezierCurveTo(x + r * 0.35, y - r * tail * 0.7, x + r, y - r * 0.5, x + r, y); g.arc(x, y, r, 0, Math.PI); g.bezierCurveTo(x - r, y - r * 0.5, x - r * 0.35, y - r * tail * 0.7, x, y - r * (1 + tail)); } else g.ellipse(x, y, r * 1.12, r * 0.92, 0, 0, TAU);
    g.fill(); g.restore(); g.fillStyle = "rgba(255,255,255,0.95)"; g.beginPath(); g.ellipse(x - r * 0.32, y - r * 0.30, r * 0.26, r * 0.20, -0.5, 0, TAU); g.fill();
  }

  /* ---------- 表情設定（單位：兩眼距離 d；新增表情就在這裡加一筆） ---------- */
  var EXPR = {
    happy: { label: "開心", brow: { lift: 0.05, tilt: 0.12, arch: 0.045 }, eye: { arc: true }, mouth: { type: "smile", w: 0.68, h: 0.44, dy: 0.02 }, blush: 0.42 },
    angry: { label: "生氣", brow: { lift: -0.10, tilt: -0.58, arch: 0.012, thick: 0.098, len: 0.40, in: 0.035 }, eye: { rx: 0.098, ry: 0.140, lid: 0.20, slope: -0.42, shine: 0.55, dy: 0.01 }, mouth: { type: "frown", w: 0.38, h: 0.12, thick: 0.050, dy: 0.02 }, wrinkle: 2, blush: 0.62 },
    sad: { label: "難過", brow: { lift: 0.0, tilt: 0.58, arch: 0.02 }, eye: { rx: 0.140, ry: 0.150, white: true, iris: 0.92, lid: 0.22, slope: 0.34, wet: true, look: [0, 0.08], shine: 1.1, line: 0.040 }, mouth: { type: "frown", w: 0.30, h: 0.095, dy: 0.03 }, tears: true, blush: 0.30 },
    excited: { label: "興奮", brow: { lift: 0.055, tilt: 0.14, arch: 0.055 }, eye: { rx: 0.172, ry: 0.200, white: true, iris: 0.80, shine: 1.35, look: [0, 0.03] }, mouth: { type: "smile", w: 0.80, h: 0.54, dy: 0.03 }, blush: 0.34, hatch: true, symbol: ["rays", "star"] },
    defeated: { label: "失落", brow: { lift: -0.01, tilt: 0.40, arch: 0.03 }, eye: { rx: 0.105, ry: 0.140, lid: 0.45, slope: 0.12, shine: 0.45, look: [0, 0.10], line: 0.044, crease: true, lash: true, dy: 0.01 }, mouth: { type: "frown", w: 0.28, h: 0.085, dy: 0.03 }, blush: 0.16 },
    scared: { label: "害怕", brow: { lift: 0.035, tilt: 0.60, arch: 0.02 }, eye: { rx: 0.170, ry: 0.196, white: true, iris: 0.60, shine: 1.15 }, mouth: { type: "wail", w: 0.52, h: 0.26, dy: 0.02 }, wrinkle: 1, blush: 0.12 },
    surprised: { label: "驚訝", brow: { lift: 0.045, tilt: 0.14, arch: 0.065 }, eye: { rx: 0.160, ry: 0.192, white: true, iris: 0.68, shine: 1.15 }, mouth: { type: "o", w: 0.21, h: 0.30, dy: 0.03 }, blush: 0.26, symbol: ["excl"] },
    tired: { label: "累了", brow: { lift: 0.02, tilt: 0.36, arch: 0.04 }, eye: { rx: 0.140, ry: 0.140, white: true, iris: 0.72, lid: 0.52, slope: 0.12, shine: 0.45, look: [0, 0.12], line: 0.044, crease: true, bag: true }, mouth: { type: "wail", w: 0.38, h: 0.24, dy: 0.03 }, sweat: true, blush: 0.16 },
    thinking: { label: "思考", brow: { sides: [{ lift: -0.01, tilt: 0.34, arch: 0.03 }, { lift: 0.09, tilt: 0.0, arch: 0.055 }] }, eye: { rx: 0.098, ry: 0.138, shine: 0.8, look: [0, 0], dy: -0.015 }, mouth: { type: "small", w: 0.25, h: 0.085, dx: 0.03, dy: 0.02 }, blush: 0.14, symbol: ["ques"] }
  };

  function drawFace(g, meta, base, name, look) {
    var s = SIZE / meta.res, e = EXPR[name];
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, SIZE, SIZE);
    g.drawImage(base, 0, 0, SIZE, SIZE);                       // 空白臉：蓋住原本的五官
    if (!e) return;
    g.setTransform(s, 0, 0, s, 0, 0);
    look = look || {};
    var L = meta.eyes[0], R = meta.eyes[1], c = { d: R.cx - L.cx, meta: meta, skin: meta.color.skin, brow: look.brow || mix(meta.color.feature, INK, 0.45), girl: !!look.girl }, d = c.d;
    if (e.blush) blush(g, c, e.blush, e.hatch);
    if (e.wrinkle) wrinkle(g, c, e.wrinkle);
    meta.eyes.forEach(function (ey, i) { drawEye(g, c, ey, i ? 1 : -1, e.eye); });
    meta.brows.forEach(function (b, i) { drawBrow(g, c, b, i ? 1 : -1, e.brow); });
    drawMouth(g, c, meta.mouth, e.mouth);
    if (e.tears) meta.eyes.forEach(function (ey, i) { var q = i ? 1 : -1; water(g, ey.cx + q * d * 0.105, ey.cy + d * 0.185, d * 0.052, 0); });
    if (e.sweat) meta.eyes.forEach(function (ey, i) { var q = i ? 1 : -1; water(g, ey.cx + q * d * 0.235, ey.cy + d * 0.30, d * 0.040, 1.5); });
  }

  /* ---------- 頭旁邊的符號：閃光線、星星、驚嘆號、問號 ---------- */
  function symbolCanvas(kind) {
    var cv = w.document.createElement("canvas"); cv.width = cv.height = 128; var g = cv.getContext("2d");
    g.lineCap = g.lineJoin = "round"; g.textAlign = "center"; g.textBaseline = "middle";
    function two(draw) { g.strokeStyle = g.fillStyle = "#fffaf0"; g.lineWidth = 21; draw(true); g.strokeStyle = g.fillStyle = kind === "rays" || kind === "star" ? "#f2b233" : "#8a5a38"; g.lineWidth = 11; draw(false); }
    if (kind === "rays") two(function () { [[100, 40, 88, 12], [78, 62, 48, 34], [68, 92, 30, 82]].forEach(function (q) { g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(q[2], q[3]); g.stroke(); }); });
    else if (kind === "star") two(function (o) { g.beginPath(); for (var i = 0; i < 4; i++) { var a = i * Math.PI / 2 - Math.PI / 2, b = a + Math.PI / 4; g[i ? "lineTo" : "moveTo"](64 + Math.cos(a) * 46, 64 + Math.sin(a) * 46); g.quadraticCurveTo(64 + Math.cos(b) * 12, 64 + Math.sin(b) * 12, 64 + Math.cos(a + Math.PI / 2) * 46, 64 + Math.sin(a + Math.PI / 2) * 46); } g.closePath(); if (o) { g.lineWidth = 12; g.stroke(); } g.fill(); });
    else if (kind === "excl") two(function () { g.lineWidth += 5; g.beginPath(); g.moveTo(74, 24); g.lineTo(64, 74); g.stroke(); g.beginPath(); g.arc(57, 106, g.lineWidth / 2, 0, TAU); g.fill(); });
    else two(function () { g.beginPath(); g.moveTo(40, 42); g.bezierCurveTo(42, 10, 94, 12, 90, 46); g.bezierCurveTo(88, 64, 66, 62, 64, 84); g.stroke(); g.beginPath(); g.arc(62, 109, g.lineWidth * 0.6, 0, TAU); g.fill(); });
    return cv;
  }
  var SPOT = { rays: [18, -14, 78], star: [372, -34, 58], excl: [28, -36, 92], ques: [26, -38, 92] };          // 臉部投影圖上的位置與大小（px）

  /** 模型的眉毛、眼睛、嘴巴是刻出來的立體形狀，換表情時會從貼片底下透出來（變成雙重眉毛）：
   *  五官附近的頂點改用周圍皮膚的平滑延伸（法線＋位置），凸起處仍保持在原本表面之外 */
  function flatten(meta, pos, nor) {
    var n = pos.length / 3, id = [], key = {}, m = 0, i, k, c, it, uv = meta.uv, R = meta.res;
    for (i = 0; i < n; i++) { k = Math.round(pos[i * 3] * 5e4) + "," + Math.round(pos[i * 3 + 1] * 5e4) + "," + Math.round(pos[i * 3 + 2] * 5e4); if (key[k] == null) key[k] = m++; id.push(key[k]); }
    var br = meta.brows, ey = meta.eyes, mo = meta.mouth, d = ey[1].cx - ey[0].cx;
    var box = [0, 1].map(function (q) { return [Math.min(br[q].x0, ey[q].cx - ey[q].w / 2) - 12, Math.max(br[q].x1, ey[q].cx + ey[q].w / 2) + 12, br[q].y0 - 12, ey[q].cy + ey[q].h / 2 + 12]; }).concat([[mo.cx - mo.w / 2 - 12, mo.cx + mo.w / 2 + 12, mo.cy - mo.h / 2 - 12, mo.cy + mo.h / 2 + 12]]);   // 左眉眼、右眉眼、嘴
    // 臉的正前方：投影圖的右、下兩個方向的垂直方向
    var fr = frameOf(pos, uv, R), F = [fr.r[1] * fr.q[2] - fr.r[2] * fr.q[1], fr.r[2] * fr.q[0] - fr.r[0] * fr.q[2], fr.r[0] * fr.q[1] - fr.r[1] * fr.q[0]], l = Math.hypot(F[0], F[1], F[2]), dot = 0;
    for (i = 0; i < n; i++) for (c = 0; c < 3; c++) dot += nor[i * 3 + c] * F[c]; l *= dot < 0 ? -1 : 1; F = [F[0] / l, F[1] / l, F[2] / l];
    var X = [], Y = [], Z = [], N0 = [], reg = [], nb = [];
    for (i = 0; i < m; i++) { N0.push([0, 0, 0]); nb.push({}); }
    for (i = 0; i < n; i++) { k = id[i]; X[k] = uv[i * 2] * R; Y[k] = (1 - uv[i * 2 + 1]) * R; Z[k] = pos[i * 3] * F[0] + pos[i * 3 + 1] * F[1] + pos[i * 3 + 2] * F[2]; for (c = 0; c < 3; c++) N0[k][c] += nor[i * 3 + c]; }
    for (i = 0; i < m; i++) { reg[i] = -1; box.forEach(function (b, q) { if (X[i] > b[0] && X[i] < b[1] && Y[i] > b[2] && Y[i] < b[3]) reg[i] = q; }); l = Math.hypot(N0[i][0], N0[i][1], N0[i][2]) || 1; for (c = 0; c < 3; c++) N0[i][c] /= l; }
    var T = meta.tris; for (i = 0; i < T.length; i += 3) for (c = 0; c < 3; c++) { var a = id[T[i + c]], b2 = id[T[i + (c + 1) % 3]]; if (a !== b2) nb[a][b2] = nb[b2][a] = 1; }
    for (i = 0; i < m; i++) if (reg[i] >= 0) for (k = 0; k < m; k++) if (k !== i && Math.abs(X[k] - X[i]) < 15 && Math.abs(Y[k] - Y[i]) < 15 && Math.abs(Z[k] - Z[i]) < fr.px * 25) nb[i][k] = 1;   // 眼珠、嘴唇是獨立的小塊，和旁邊的皮膚沒有相連：距離近的也算鄰居
    var L = nb.map(function (q) { return Object.keys(q).map(Number); }), Z1 = Z.slice(), N1 = N0.map(function (q) { return q.slice(); }), nx = (ey[0].cx + ey[1].cx) / 2, FIT = [];
    box.forEach(function (b, q) {            // 用周圍的皮膚（不含鼻子）配一個平滑曲面
      var A = [], v, w0, u; for (u = 0; u < 6; u++) A.push([0, 0, 0, 0, 0, 0, 0]); var cx = (b[0] + b[1]) / 2, cy = (b[2] + b[3]) / 2; function basis(x, y) { x = (x - cx) / 60; y = (y - cy) / 60; return [1, x, y, x * x, x * y, y * y]; }
      for (i = 0; i < m; i++) { if (reg[i] >= 0 || X[i] < b[0] - 26 || X[i] > b[1] + 26 || Y[i] < b[2] - 16 || Y[i] > b[3] + 26) continue; if (Math.abs(X[i] - nx) < d * 0.24 && Y[i] > ey[0].cy - d * 0.1 && Y[i] < mo.cy - mo.h * 0.9) continue; v = basis(X[i], Y[i]); for (u = 0; u < 6; u++) { for (w0 = 0; w0 < 6; w0++) A[u][w0] += v[u] * v[w0]; A[u][6] += v[u] * Z[i]; } }
      for (u = 0; u < 6; u++) A[u][u] += 1e-6;
      for (u = 0; u < 6; u++) { var pv = u; for (v = u + 1; v < 6; v++) if (Math.abs(A[v][u]) > Math.abs(A[pv][u])) pv = v; var t0 = A[u]; A[u] = A[pv]; A[pv] = t0; for (v = 0; v < 6; v++) if (v !== u) { var f = A[v][u] / A[u][u]; for (w0 = u; w0 < 7; w0++) A[v][w0] -= f * A[u][w0]; } }
      var K = A.map(function (r, u2) { return r[6] / r[u2]; }); FIT.push(function (x, y) { return basis(x, y).reduce(function (t, e, u2) { return t + e * K[u2]; }, 0); });
    });
    var E = Z.map(function () { return 0; }); box.forEach(function (b, q) { for (i = 0; i < m; i++) if (reg[i] < 0 && L[i].some(function (v) { return reg[v] === q; })) E[i] = Z[i] - FIT[q](X[i], Y[i]); });      // 邊緣的誤差往內平滑帶過去，接縫才會密合
    for (it = 0; it < 220; it++) for (i = 0; i < m; i++) { if (reg[i] < 0 || L[i].length < 3) continue; var se = 0, sn = [0, 0, 0]; L[i].forEach(function (v) { se += E[v]; for (c = 0; c < 3; c++) sn[c] += N1[v][c]; }); E[i] = se / L[i].length; for (c = 0; c < 3; c++) N1[i][c] = sn[c] / L[i].length; }
    var up = box.map(function () { return 0; }); for (i = 0; i < m; i++) if (reg[i] >= 0) { Z1[i] = FIT[reg[i]](X[i], Y[i]) + E[i]; up[reg[i]] = Math.max(up[reg[i]], Z[i] - Z1[i]); }                   // 整塊抬到最高的凸起之上，原本的唇線、眉毛才不會刺穿
    for (i = 0; i < n; i++) { k = id[i]; if (reg[k] < 0) continue; l = Math.hypot(N1[k][0], N1[k][1], N1[k][2]) || 1; var dz = Z1[k] + Math.min(up[reg[k]], fr.px * 16) + fr.px - Z[k]; for (c = 0; c < 3; c++) { nor[i * 3 + c] = N1[k][c] / l; pos[i * 3 + c] += F[c] * dz; } }
    // 補洞：唇線、眼眶的陡面沒有收進貼片，留下的破洞會看到底下原本的五官
    var use = {}, dir = {}, ex = { n: 0, pos: [], nor: [], uv: [], tris: [] };
    for (i = 0; i < T.length; i += 3) for (c = 0; c < 3; c++) { var e0 = id[T[i + c]], e1 = id[T[i + (c + 1) % 3]], ek = e0 < e1 ? e0 + "," + e1 : e1 + "," + e0; use[ek] = (use[ek] || 0) + 1; dir[ek] = [e0, e1, T[i + c], T[i + (c + 1) % 3]]; }
    var next = {}; Object.keys(use).forEach(function (q) { var g0 = dir[q]; if (use[q] === 1 && reg[g0[0]] >= 0 && reg[g0[1]] >= 0) (next[g0[1]] = next[g0[1]] || []).push([g0[0], g0[3], g0[2]]); });   // 反向走破洞的邊緣
    Object.keys(next).forEach(function (st) {
      while (next[st] && next[st].length) {
        var loop = [], at = +st, ok = false, q; while (next[at] && next[at].length && loop.length < 200) { q = next[at].pop(); loop.push(q); at = q[0]; if (at === +st) { ok = true; break; } }
        if (!ok || loop.length < 3) continue; var ci = n + ex.n++, cp = [0, 0, 0], cn = [0, 0, 0], cu = [0, 0];
        loop.forEach(function (q) { for (c = 0; c < 3; c++) { cp[c] += pos[q[1] * 3 + c] / loop.length; cn[c] += nor[q[1] * 3 + c] / loop.length; } cu[0] += uv[q[1] * 2] / loop.length; cu[1] += uv[q[1] * 2 + 1] / loop.length; ex.tris.push(ci, q[1], q[2]); });
        ex.pos = ex.pos.concat(cp); ex.nor = ex.nor.concat(cn); ex.uv = ex.uv.concat(cu);
      }
    });
    return ex;
  }
  /** 臉部投影圖的座標（px）→ 頭骨座標：最小平方法求 中心＋右＋下 三個向量（放符號用） */
  function frameOf(P, uv, res) {
    var n = P.length / 3, mu = 0, mv = 0, C = [0, 0, 0], i, c; for (i = 0; i < n; i++) { mu += uv[i * 2] * res / n; mv += (1 - uv[i * 2 + 1]) * res / n; for (c = 0; c < 3; c++) C[c] += P[i * 3 + c] / n; }
    var a = 0, b = 0, d = 0, X = [0, 0, 0], Y = [0, 0, 0]; for (i = 0; i < n; i++) { var u = uv[i * 2] * res - mu, v = (1 - uv[i * 2 + 1]) * res - mv; a += u * u; b += u * v; d += v * v; for (c = 0; c < 3; c++) { X[c] += u * (P[i * 3 + c] - C[c]); Y[c] += v * (P[i * 3 + c] - C[c]); } }
    var D = a * d - b * b, r = [], q = []; for (c = 0; c < 3; c++) { r.push((X[c] * d - Y[c] * b) / D); q.push((Y[c] * a - X[c] * b) / D); }
    return { r: r, q: q, px: Math.hypot(r[0], r[1], r[2]), at: function (x, y) { return [0, 1, 2].map(function (k) { return C[k] + r[k] * (x - mu) + q[k] * (y - mv); }); } };
  }
  /** 這個角色原本的眉毛顏色：從皮膚貼圖取樣（五種元素導師共用臉型，但眉毛顏色不同） */
  function browColor(skinned, meta, fixed) {
    try {
      var im = skinned.material.map.image, uv = skinned.geometry.attributes.uv, cv = w.document.createElement("canvas"), S = 512, L = []; cv.width = cv.height = S; var g = cv.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0, S, S); var D = g.getImageData(0, 0, S, S).data;
      meta.verts.forEach(function (k, i) { var x = meta.uv[i * 2] * meta.res, y = (1 - meta.uv[i * 2 + 1]) * meta.res; if (!meta.brows.some(function (b) { return x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1; })) return; var a = Math.min(S - 1, Math.max(0, Math.floor((fixed ? meta.muv[i * 2] : uv.getX(k)) * S))), b = Math.min(S - 1, Math.max(0, Math.floor((fixed ? meta.muv[i * 2 + 1] : uv.getY(k)) * S))), o = (b * S + a) * 4; L.push([D[o], D[o + 1], D[o + 2]]); });
      if (L.length < 4) return null; L.sort(function (p, q) { return p[0] + p[1] + p[2] - q[0] - q[1] - q[2]; }); L = L.slice(0, Math.max(2, L.length >> 2)); var c = [0, 0, 0]; L.forEach(function (p) { for (var i = 0; i < 3; i++) c[i] += p[i] / L.length; });
      return c[0] + c[1] + c[2] < 420 ? c : null;
    } catch (e) { return null; }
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
    // 有自己身體模型的套裝，頭是同一顆但頂點重新編號：編號對不上時，改用貼片檔裡記的位置（pos／nor）
    var R = meta.pos, off = 0; if (R) for (var c = 0; c < n; c += 7) { var q = meta.verts[c]; off = Math.max(off, q < P.count ? Math.abs(P.getX(q) - R[c * 3]) + Math.abs(P.getY(q) - R[c * 3 + 1]) + Math.abs(P.getZ(q) - R[c * 3 + 2]) : 9); }
    var fixed = off > 0.06;
    for (var i = 0; i < n; i++) {
      var k = meta.verts[i];
      if (fixed) { v.fromArray(R, i * 3); nv.fromArray(meta.nor, i * 3); } else { v.fromBufferAttribute(P, k); nv.fromBufferAttribute(Nn, k); }
      v.applyMatrix4(M); nv.applyMatrix3(N3).normalize();
      v.addScaledVector(nv, lift);
      pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; nor[i * 3] = nv.x; nor[i * 3 + 1] = nv.y; nor[i * 3 + 2] = nv.z;
    }
    var extra = flatten(meta, pos, nor), tris = meta.tris, uvs = meta.uv;
    if (extra.n) { pos = Float32Array.from(Array.prototype.concat.call(Array.from(pos), extra.pos)); nor = Float32Array.from(Array.from(nor).concat(extra.nor)); uvs = uvs.concat(extra.uv); tris = tris.concat(extra.tris); }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(uvs), 2));
    geo.setIndex(tris);
    return { geo: geo, head: head, skinned: sk, fixed: fixed };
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
      var look = { girl: /girl/.test(path), brow: browColor(b.skinned, meta, b.fixed) }, fr = frameOf(b.geo.attributes.position.array, b.geo.attributes.uv.array, meta.res), syms = {};
      function symbols(list) {                                                      // 頭旁邊的符號（輕輕上下浮動）
        Object.keys(syms).forEach(function (k) { syms[k].visible = false; });
        (list || []).forEach(function (k) {
          var sp = syms[k], q = SPOT[k], at = fr.at(q[0], q[1]);
          if (!sp) {
            var t = new THREE.CanvasTexture(symbolCanvas(k)); t.encoding = tex.encoding; sp = syms[k] = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false })); sp.name = "FaceSymbol"; sp.renderOrder = 3; sp.scale.setScalar(q[2] * fr.px); b.head.add(sp);
            var up = fr.at(q[0], q[1] - 7), v = [up[0] - at[0], up[1] - at[1], up[2] - at[2]]; sp.onBeforeRender = function () { var m = Math.sin(w.performance.now() / 260); sp.position.set(at[0] + v[0] * m, at[1] + v[1] * m, at[2] + v[2] * m); };
          }
          sp.position.set(at[0], at[1], at[2]); sp.visible = true;
        });
      }
      var timer = 0, face = {
        name: "normal", mesh: mesh,
        names: Object.keys(EXPR),
        label: function (n) { return EXPR[n] ? EXPR[n].label : "平常"; },
        /** 播放情緒：換臉 sec 秒後自動換回平常（移動中也維持；中途換別的表情就取消計時） */
        play: function (n, sec) { face.set(n); face.timed = true; timer = setTimeout(function () { face.set("normal"); }, sec * 1000); },
        timed: false,
        set: function (n) {
          clearTimeout(timer); face.timed = false;
          if (!EXPR[n]) n = "normal";
          if (n === face.name) return;
          face.name = n;
          symbols(EXPR[n] && EXPR[n].symbol);
          if (n === "normal") { mesh.visible = false; return; }
          drawFace(g, meta, img, n, look); tex.needsUpdate = true; mesh.visible = true;
        },
        dispose: function () { clearTimeout(timer); b.head.remove(mesh); Object.keys(syms).forEach(function (k) { b.head.remove(syms[k]); syms[k].material.map.dispose(); syms[k].material.dispose(); }); b.geo.dispose(); mat.dispose(); tex.dispose(); delete rig.__face; }
      };
      rig.__face = face;
      return face;
    });
  }

  /** 開心是預設情緒：慶祝動作一開始就換成開心，慶祝結束換回平常（練習場、3D 學院共用） */
  function bindCelebrate(player) {
    player.on("state", function (e) {
      if (e && e.to === "CELEBRATE" && player.anim.stopUpper) player.anim.stopUpper(0.15);      // 還在做別的情緒：整個換成慶祝
      var f = player.rig && player.rig.__face; if (!f || !e) return;
      if (e.to === "CELEBRATE") f.set("happy"); else if (e.from === "CELEBRATE" && f.name === "happy") f.set("normal");
    });
  }

  NS.FaceDecal = { load: load, EXPR: EXPR, draw: drawFace, symbol: symbolCanvas, bindCelebrate: bindCelebrate };
})(window);
