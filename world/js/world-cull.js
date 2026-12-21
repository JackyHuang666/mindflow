/*!
 * MFWorld 實例化物件分區塊（P3 最小樣本）
 *
 * 問題：地圖建好的 InstancedMesh（樹葉面片、花、灌木…）都設 frustumCulled=false（three r128 只用幾何體的包圍球裁切，
 *       實例分散在全世界時只能關掉裁切），所以不管玩家看哪裡，整張地圖的實例每幀都被畫，陰影 pass 也一樣。
 * 做法：把「實例數多、全世界分散」的 InstancedMesh 依位置切成格子，每格一個 InstancedMesh，共用同一份幾何體與材質（GPU 緩衝只有一份），
 *       並把每格的包圍球設成該格實例的範圍 → 視錐裁切生效；陰影 pass 也只畫陰影相機範圍內的格子（玩家周圍約 ±42 m）。
 * 畫面：實例矩陣、顏色、材質完全不變，只是分成幾個繪製呼叫。沒有逐實例的 LOD（這一版不改外觀）。
 * 開關：?ic=0 關閉；?ic=N（N = 格子邊長公尺，預設 80）。
 * 限制：只處理靜態實例（建好後不再改矩陣）；小草 c.grass 每幀重排，不處理；實例數 < MIN 的小網格不動。
 */
(function (w) {
  "use strict";
  var MW = w.MFWorld = w.MFWorld || {};

  /** @returns {{meshes:number, chunks:number, instances:number, ms:number}} */
  MW.chunkInstanced = function (THREE, ctx, opt) {
    opt = opt || {};
    var t0 = performance.now(), MIN = opt.min || 1500, CELL = opt.cell || 120, MAXC = opt.maxChunksPerMesh || 48, skip = opt.skip || [];
    var targets = [];
    [ctx.root, ctx.live].forEach(function (g) {
      g.traverse(function (o) {
        if (!o.isInstancedMesh || o.count < MIN || skip.indexOf(o) >= 0 || o.userData.noChunk || o.frustumCulled !== false) return;
        targets.push(o);
      });
    });
    var lods = [], SHR = opt.shadowR != null ? opt.shadowR : 70, B1 = opt.far1 || 150, B2 = opt.far2 || 260, F1 = opt.frac1 || 0.6, F2 = opt.frac2 || 0.35;
    var stat = { meshes: 0, chunks: 0, instances: 0, ms: 0, cell: CELL }, v = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    targets.forEach(function (m) {
      var geo = m.geometry, n = m.count, im = m.instanceMatrix.array, ic = m.instanceColor ? m.instanceColor.array : null;
      if (!geo.boundingSphere) geo.computeBoundingSphere();
      var gR = geo.boundingSphere.radius, gC = geo.boundingSphere.center, k, cell = CELL, cells, order;
      // 每個實例的中心（含幾何體中心偏移）與半徑（含最大縮放）
      var px = new Float32Array(n), py = new Float32Array(n), pz = new Float32Array(n), rad = new Float32Array(n), mat = new THREE.Matrix4();
      for (k = 0; k < n; k++) {
        mat.fromArray(im, k * 16); v.copy(gC).applyMatrix4(mat); px[k] = v.x; py[k] = v.y; pz[k] = v.z;
        mat.decompose(v, q, sc); rad[k] = gR * Math.max(sc.x, sc.y, sc.z);
      }
      for (var tries = 0; tries < 4; tries++) {                       // 格子太多就放大格子（避免繪製呼叫暴增）
        cells = new Map();
        for (k = 0; k < n; k++) { var key = Math.floor(px[k] / cell) + "," + Math.floor(pz[k] / cell); var a = cells.get(key); if (!a) cells.set(key, a = []); a.push(k); }
        if (cells.size <= MAXC) break; cell *= 2;
      }
      if (cells.size <= 1) return;                                    // 全部擠在一格：切了沒有意義
      var parent = m.parent, idx = parent.children.indexOf(m);
      var seed = 12345;
      cells.forEach(function (list) {
        for (var si = list.length - 1; si > 0; si--) { seed = (seed * 1664525 + 1013904223) >>> 0; var sj = seed % (si + 1), st = list[si]; list[si] = list[sj]; list[sj] = st; }   // 打散順序：遠處只畫前面一部分時，疏密才會均勻
        var cn = list.length, geoC = new THREE.BufferGeometry();
        geoC.index = geo.index; geoC.attributes = geo.attributes; geoC.morphAttributes = geo.morphAttributes; geoC.groups = geo.groups.slice(); geoC.drawRange = geo.drawRange;   // 共用同一份 GPU 緩衝
        var x0 = 1e18, x1 = -1e18, y0 = 1e18, y1 = -1e18, z0 = 1e18, z1 = -1e18, i, r;
        for (i = 0; i < cn; i++) { k = list[i]; r = rad[k]; x0 = Math.min(x0, px[k] - r); x1 = Math.max(x1, px[k] + r); y0 = Math.min(y0, py[k] - r); y1 = Math.max(y1, py[k] + r); z0 = Math.min(z0, pz[k] - r); z1 = Math.max(z1, pz[k] + r); }
        var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, cr = Math.sqrt(((x1 - x0) / 2) * ((x1 - x0) / 2) + ((y1 - y0) / 2) * ((y1 - y0) / 2) + ((z1 - z0) / 2) * ((z1 - z0) / 2));
        geoC.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), cr);                // 包圍球在網格本地座標；裁切時乘上網格的世界矩陣
        geoC.boundingBox = null;
        var c = new THREE.InstancedMesh(geoC, m.material, cn), arr = c.instanceMatrix.array, ca = null;
        if (ic) { c.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cn * 3), 3); ca = c.instanceColor.array; }
        for (i = 0; i < cn; i++) { k = list[i]; for (var e = 0; e < 16; e++) arr[i * 16 + e] = im[k * 16 + e]; if (ca) { ca[i * 3] = ic[k * 3]; ca[i * 3 + 1] = ic[k * 3 + 1]; ca[i * 3 + 2] = ic[k * 3 + 2]; } }
        c.instanceMatrix.needsUpdate = true;
        c.name = m.name; c.castShadow = m.castShadow; c.receiveShadow = m.receiveShadow; c.renderOrder = m.renderOrder; c.visible = m.visible;
        c.userData = Object.assign({}, m.userData, { chunked: true }); c.customDepthMaterial = m.customDepthMaterial; c.customDistanceMaterial = m.customDistanceMaterial;
        c.layers.mask = m.layers.mask; c.frustumCulled = true;
        c.position.copy(m.position); c.quaternion.copy(m.quaternion); c.scale.copy(m.scale); c.updateMatrix(); c.matrixAutoUpdate = m.matrixAutoUpdate;
        parent.add(c); stat.chunks++;
        var wc = new THREE.Vector3(cx, cy, cz).applyMatrix4(c.matrixWorld.copy(c.matrix)); lods.push({ m: c, x: wc.x, z: wc.z, r: cr, n: cn, sh: m.castShadow });
      });
      parent.remove(m);                                               // 原本的整張地圖大網格拿掉（共用的幾何體與材質留給分塊用，所以不 dispose）
      stat.meshes++; stat.instances += n;
    });
    // 依玩家距離：①超過 SHR 公尺的區塊不進陰影 pass（陰影相機本來就只照玩家周圍）；②遠處只畫部分實例（順序已打散，疏密均勻，霧會蓋掉差異）
    stat.update = function (px0, pz0) {
      var drawn = 0, total = 0;
      for (var i = 0; i < lods.length; i++) {
        var L = lods[i], dx = L.x - px0, dz = L.z - pz0, d = Math.sqrt(dx * dx + dz * dz) - L.r, m = L.m;
        if (L.sh) { var s = d < SHR; if (m.castShadow !== s) m.castShadow = s; }
        var cnt = d < B1 ? L.n : Math.max(1, Math.ceil(L.n * (d < B2 ? F1 : F2)));
        if (m.count !== cnt) m.count = cnt;
        total += L.n; drawn += cnt;
      }
      stat.drawn = drawn; stat.total = total;
    };
    stat.ms = Math.round(performance.now() - t0);
    return stat;
  };
})(window);
