/*!
 * MFWorld Tex — 用 HTML5 Canvas 在執行時產生 PBR 細節貼圖（不需要任何圖檔）
 *
 *   var T = MFWorld.genTextures(512);   // 手機可用 256
 *   T.d_floor / d_wall / d_roof / d_rock / d_gold ：細節貼圖，一張打包三種資料
 *        R＝明暗（albedo 變化）、G＝高度（凹凸 bump）、B＝粗糙度（roughness）
 *   T.n_water ：水波法線貼圖（normal map）
 *   T.leaves / T.petals ：透空的葉片、櫻花瓣卡片
 *   全部都能無縫重複（雜訊在格點上取餘數，左右上下自然接起來）。
 */
(function (w) {
  "use strict";
  var MW = w.MFWorld = w.MFWorld || {};

  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  /** 可無縫重複的平滑雜訊（cells×cells 個格點，雙線性＋平滑內插，格點取餘數） */
  function vnoise(N, cells, seed) {
    var r = rng(seed), g = new Float32Array(cells * cells), out = new Float32Array(N * N), i, x, y;
    for (i = 0; i < g.length; i++) g[i] = r();
    for (y = 0; y < N; y++) {
      var fy = y / N * cells, iy = Math.floor(fy), ty = fy - iy; ty = ty * ty * (3 - 2 * ty);
      var y0 = (iy % cells) * cells, y1 = ((iy + 1) % cells) * cells;
      for (x = 0; x < N; x++) {
        var fx = x / N * cells, ix = Math.floor(fx), tx = fx - ix; tx = tx * tx * (3 - 2 * tx);
        var x0 = ix % cells, x1 = (ix + 1) % cells;
        var a = g[y0 + x0] + (g[y0 + x1] - g[y0 + x0]) * tx, b = g[y1 + x0] + (g[y1 + x1] - g[y1 + x0]) * tx;
        out[y * N + x] = a + (b - a) * ty;
      }
    }
    return out;
  }
  function fbm(N, base, oct, seed, gain) {
    var acc = new Float32Array(N * N), amp = 1, tot = 0; gain = gain || 0.5;
    for (var o = 0; o < oct; o++) { var c = Math.min(N, base << o), n = vnoise(N, c, seed + o * 17); for (var i = 0; i < acc.length; i++) acc[i] += n[i] * amp; tot += amp; amp *= gain; }
    for (var j = 0; j < acc.length; j++) acc[j] /= tot;
    return acc;
  }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function canvas(N) { var c = document.createElement("canvas"); c.width = c.height = N; return c; }
  /** 依函式 f(x,y,i) 回傳 [R,G,B] 0..1 填滿畫布 */
  function pack(N, f) {
    var c = canvas(N), x = c.getContext("2d"), im = x.createImageData(N, N), d = im.data;
    for (var y = 0, i = 0; y < N; y++) for (var xx = 0; xx < N; xx++, i++) { var v = f(xx, y, i); d[i * 4] = clamp01(v[0]) * 255; d[i * 4 + 1] = clamp01(v[1]) * 255; d[i * 4 + 2] = clamp01(v[2]) * 255; d[i * 4 + 3] = 255; }
    x.putImageData(im, 0, 0); return c;
  }
  /** 磚塊：回傳每像素「到灰縫的距離」與磚塊編號 */
  function bricks(N, rows, cols, stagger, gapPx) {
    var edge = new Float32Array(N * N), id = new Float32Array(N * N);
    for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
      var v = y / N, u = x / N, r = Math.floor(v * rows), uu = (u + (stagger ? (r % 2) * 0.5 / cols : 0)) % 1, c = Math.floor(uu * cols);
      var fy = (v * rows) % 1, fx = (uu * cols) % 1, dpx = Math.min(Math.min(fx, 1 - fx) * N / cols, Math.min(fy, 1 - fy) * N / rows);
      edge[y * N + x] = clamp01(dpx / gapPx); id[y * N + x] = ((Math.sin((r * 97 + c * 31) * 12.9898) * 43758.5453) % 1 + 1) % 1;
    }
    return { edge: edge, id: id };
  }

  MW.genTextures = function (N) {
    N = N || 512; var T = {}, t0 = performance.now(), i;

    // 大理石磚紋（地板）：1 公尺方磚 2×2、細灰縫、流動的大理石紋
    var B = bricks(N, 2, 2, false, N / 170), warp = fbm(N, 4, 5, 30), fine = fbm(N, 64, 2, 40);
    T.d_floor = pack(N, function (x, y, k) {
      var u = x / N, v = y / N, vein = Math.pow(Math.abs(Math.sin((u + v * 0.6 + warp[k] * 1.6 + B.id[k]) * Math.PI * 3)), 0.15), e = B.edge[k];
      return [0.9 + B.id[k] * 0.06 - (1 - vein) * 0.22 - (1 - e) * 0.3, Math.pow(e, 0.35) * 0.9 + fine[k] * 0.05, 0.25 + (1 - vein) * 0.2 + (1 - e) * 0.5];
    });
    // 石牆：交錯石塊、灰縫
    var W = bricks(N, 4, 2, true, N / 85), n1 = fbm(N, 8, 5, 10), n2 = fbm(N, 32, 3, 20);
    T.d_wall = pack(N, function (x, y, k) {
      var e = W.edge[k];
      return [0.9 + W.id[k] * 0.07 + (n1[k] - 0.5) * 0.06 - (1 - e) * 0.2, Math.sqrt(e) * (0.85 + 0.15 * n1[k]) - (1 - e) * 0.2 + n2[k] * 0.03, 0.5 + n2[k] * 0.3 + (1 - e) * 0.2];
    });
    // 屋瓦：魚鱗瓦
    var rn = fbm(N, 16, 3, 50);
    T.d_roof = pack(N, function (x, y, k) {
      var ry = y / N * 10, r = Math.floor(ry), fy = ry % 1, xs = ((x / N) * 8 + (r % 2) * 0.5) % 1, s = Math.sqrt((xs - 0.5) * (xs - 0.5) * 1.6 + fy * fy), h = Math.pow(clamp01(1 - s), 0.6);
      return [0.8 + h * 0.2 + (rn[k] - 0.5) * 0.15, h, 0.4 + (1 - h) * 0.3];
    });
    // 凹凸岩石（浮島岩壁）：層理＋裂縫
    var rw = fbm(N, 4, 5, 60), cr = fbm(N, 16, 4, 70), rd = fbm(N, 16, 5, 80);
    T.d_rock = pack(N, function (x, y, k) {
      var strata = 0.5 + 0.5 * Math.sin((y / N * 9 + rw[k] * 2.2) * Math.PI * 2), crack = clamp01(1 - Math.abs(cr[k] - 0.5) * 18), h = strata * 0.5 + rd[k] * 0.5 - crack * 0.4;
      return [0.75 + h * 0.3 - crack * 0.3, h, 0.8 + crack * 0.2];
    });
    // 金邊雕花：卷草紋（螺旋＋葉形），凸起處亮、凹處暗
    T.d_gold = (function () {
      var c = canvas(N), x = c.getContext("2d", { willReadFrequently: true }); x.fillStyle = "#000"; x.fillRect(0, 0, N, N);
      var cell = N / 4; x.strokeStyle = "#fff"; x.fillStyle = "#fff"; x.lineCap = "round";
      for (var gy = 0; gy < 4; gy++) for (var gx = 0; gx < 4; gx++) {
        var cx = gx * cell + cell / 2, cy = gy * cell + cell / 2, dir = (gx + gy) % 2 ? 1 : -1;
        x.lineWidth = N / 64; x.beginPath();
        for (var a = 0; a < Math.PI * 3.2; a += 0.08) { var rr = cell * 0.42 * (1 - a / (Math.PI * 3.6)); var px = cx + Math.cos(a * dir) * rr, py = cy + Math.sin(a * dir) * rr; if (a === 0) x.moveTo(px, py); else x.lineTo(px, py); }
        x.stroke();
        for (var l = 0; l < 4; l++) { x.save(); x.translate(cx, cy); x.rotate(l * Math.PI / 2 + Math.PI / 4); x.beginPath(); x.ellipse(cell * 0.38, 0, cell * 0.1, cell * 0.04, 0, 0, 7); x.fill(); x.restore(); }
      }
      x.lineWidth = N / 40; x.strokeRect(0, 0, N, N);                                 // 外框金線（接縫處相連）
      // 模糊（縮小再放大），讓凸起有圓潤的斜面
      var s = canvas(N / 8), sx = s.getContext("2d"); sx.drawImage(c, 0, 0, N / 8, N / 8);
      var src = x.getImageData(0, 0, N, N).data; x.globalAlpha = 0.6; x.drawImage(s, 0, 0, N, N); x.globalAlpha = 1;
      var blur = x.getImageData(0, 0, N, N).data, sp = fbm(N, 32, 2, 90);
      return pack(N, function (px, py, k) { var h = blur[k * 4] / 255, line = src[k * 4] / 255; return [0.7 + line * 0.3 - (1 - h) * 0.1 + (sp[k] - 0.5) * 0.08, h, 0.25 + (1 - line) * 0.35]; });
    })();
    // 水波法線
    var wh = fbm(N, 8, 5, 90, 0.55), K = N / 6;
    T.n_water = pack(N, function (x, y, k) {
      var xl = y * N + ((x - 1 + N) % N), xr = y * N + ((x + 1) % N), yu = ((y - 1 + N) % N) * N + x, yd = ((y + 1) % N) * N + x;
      var nx = -(wh[xr] - wh[xl]) * K, ny = -(wh[yd] - wh[yu]) * K, nz = 1, l = Math.sqrt(nx * nx + ny * ny + nz * nz);
      return [nx / l * 0.5 + 0.5, ny / l * 0.5 + 0.5, nz / l * 0.5 + 0.5];
    });
    // 葉片／櫻花瓣卡片（透空）
    function leafCard(cols, n, seed, petal) {
      var c = canvas(N), x = c.getContext("2d", { willReadFrequently: true }), r = rng(seed), S = N;
      for (var q = 0; q < n; q++) {
        var gx = r() + r() + r() - 1.5, gy = r() + r() + r() - 1.5, cx = S / 2 + gx * S * 0.32, cy = S / 2 + gy * S * 0.32;
        var d = Math.hypot(cx - S / 2, cy - S / 2) / (S * 0.5), col = cols[(r() * cols.length) | 0], sh = 0.7 + 0.3 * (1 - d) * (0.6 + r() * 0.5);
        x.fillStyle = "rgb(" + Math.min(255, col[0] * sh | 0) + "," + Math.min(255, col[1] * sh | 0) + "," + Math.min(255, col[2] * sh | 0) + ")";
        var L = (18 + r() * 16) * S / 512 * (petal ? 0.7 : 1), Wd = L * (petal ? 0.75 : 0.42);
        x.save(); x.translate(cx, cy); x.rotate(r() * 6.28); x.beginPath(); x.ellipse(0, 0, L, Wd, 0, 0, 7); x.fill();
        if (!petal) { x.strokeStyle = "rgba(0,0,0,.18)"; x.lineWidth = Math.max(1, S / 256); x.beginPath(); x.moveTo(-L * 0.8, 0); x.lineTo(L * 0.8, 0); x.stroke(); }
        x.restore();
      }
      var im = x.getImageData(0, 0, S, S), dd = im.data;                                // 外圈淡出
      for (var y = 0, k = 0; y < S; y++) for (var xx = 0; xx < S; xx++, k++) { var rr = Math.hypot(xx - S / 2, y - S / 2) / (S / 2); dd[k * 4 + 3] *= clamp01((1.02 - rr) / 0.12); }
      x.putImageData(im, 0, 0); return c;
    }
    T.leaves = leafCard([[86, 150, 52], [118, 178, 66], [64, 122, 46], [150, 196, 84], [100, 160, 60]], N > 256 ? 520 : 300, 5, false);
    T.petals = leafCard([[255, 196, 220], [250, 170, 200], [255, 220, 235], [240, 150, 190], [255, 255, 255]], N > 256 ? 700 : 400, 6, true);
    // 發光符文帶（橫向可重複）
    T.runes = (function () {
      var c = document.createElement("canvas"); c.width = 1024; c.height = 64; var x = c.getContext("2d"), r = rng(77);
      x.strokeStyle = "#fff"; x.fillStyle = "#fff"; x.lineWidth = 3; x.lineCap = "round";
      x.globalAlpha = 0.9; x.fillRect(0, 4, 1024, 2); x.fillRect(0, 58, 1024, 2);
      for (var g = 0; g < 32; g++) {
        var cx = g * 32 + 16; x.beginPath();
        var kind = (r() * 5) | 0;
        if (kind === 0) { x.arc(cx, 32, 10, 0, 7); x.moveTo(cx, 18); x.lineTo(cx, 46); }
        else if (kind === 1) { x.moveTo(cx - 10, 44); x.lineTo(cx, 18); x.lineTo(cx + 10, 44); x.moveTo(cx - 6, 34); x.lineTo(cx + 6, 34); }
        else if (kind === 2) { x.moveTo(cx - 10, 20); x.lineTo(cx + 10, 44); x.moveTo(cx + 10, 20); x.lineTo(cx - 10, 44); x.arc(cx, 32, 4, 0, 7); }
        else if (kind === 3) { x.rect(cx - 9, 22, 18, 20); x.moveTo(cx, 22); x.lineTo(cx, 42); }
        else { x.moveTo(cx - 10, 32); x.quadraticCurveTo(cx, 10, cx + 10, 32); x.quadraticCurveTo(cx, 54, cx - 10, 32); }
        x.stroke();
      }
      return c;
    })();
    T.ms = Math.round(performance.now() - t0);
    return T;
  };

  /** 動態瀑布貼圖：每幀往下流的水紋（可疊在手繪瀑布貼圖上） */
  MW.FlowTexture = function (THREE, baseImg) {
    var c = document.createElement("canvas"); c.width = 128; c.height = 256; var x = c.getContext("2d"), r = rng(55), streaks = [];
    for (var i = 0; i < 46; i++) streaks.push({ x: r() * 128, w: 1 + r() * 3.5, len: 30 + r() * 120, y: r() * 256, v: 120 + r() * 160, a: 0.25 + r() * 0.55 });
    var tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding; tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    var off = 0, frame = 0;
    tex.step = function (dt, speed) {
      if ((frame++ & 1) === 1) return;                                                    // 隔幀更新，省效能
      dt *= 2; off = (off + dt * 90 * speed) % 256;
      x.globalCompositeOperation = "source-over"; x.clearRect(0, 0, 128, 256);
      if (baseImg) { x.globalAlpha = 0.85; x.drawImage(baseImg, 0, off - 256, 128, 256); x.drawImage(baseImg, 0, off, 128, 256); x.globalAlpha = 1; }
      else { var g = x.createLinearGradient(0, 0, 128, 0); g.addColorStop(0, "rgba(200,235,255,.15)"); g.addColorStop(0.5, "rgba(230,248,255,.55)"); g.addColorStop(1, "rgba(200,235,255,.15)"); x.fillStyle = g; x.fillRect(0, 0, 128, 256); }
      x.globalCompositeOperation = "lighter";
      streaks.forEach(function (s) {
        s.y = (s.y + dt * s.v * speed) % (256 + s.len);
        var g2 = x.createLinearGradient(0, s.y - s.len, 0, s.y); g2.addColorStop(0, "rgba(255,255,255,0)"); g2.addColorStop(1, "rgba(255,255,255," + s.a + ")");
        x.fillStyle = g2; x.fillRect(s.x, s.y - s.len, s.w, s.len); if (s.y > 256) x.fillRect(s.x, s.y - s.len - 256, s.w, s.len);
      });
      tex.needsUpdate = true;
    };
    return tex;
  };
})(window);
