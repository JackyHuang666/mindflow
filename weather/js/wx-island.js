'use strict';
/* 情緒氣象站：空中島嶼場景（程式建模的黏土風小島、雲海、六朵天氣雲、天氣特效）。
   theme 'A'＝心晴氣象島、'B'＝森林溫泉島。build() 回傳 group，可以整座放進其他 Three.js 場景（例如 3D 學院的空中島嶼）。
   和迷宮尋寶同樣用 Three.js r128，粒子數依裝置分級。 */
(function (root) {
  function build(THREE, scene, o) {
    const lin = h => new THREE.Color(h).convertSRGBToLinear();
    const clay = (hex, x) => new THREE.MeshStandardMaterial(Object.assign({ color: lin(hex), roughness: 0.88, metalness: 0 }, x || {}));
    const phone = o.phone, isB = o.theme === 'B', R = isB ? 6.3 : 6, obstacles = [];
    const g = new THREE.Group(); scene.add(g);
    const shadowy = m => { m.castShadow = true; m.receiveShadow = true; return m; };
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

    /* 島：草地頂面＋岩石倒錐 */
    const top = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(R, R - 0.25, 0.5, 40), clay(isB ? '#6fa95c' : '#86c46e')));
    top.position.y = -0.25; top.castShadow = false; g.add(top);
    const rimG = new THREE.TorusGeometry(R - 0.12, 0.16, 6, 40); const rim = new THREE.Mesh(rimG, clay(isB ? '#5a9450' : '#6fae5c')); rim.rotation.x = Math.PI / 2; rim.position.y = -0.02; g.add(rim);
    const rockG = new THREE.ConeGeometry(R - 0.2, 4.6, 14, 3);
    const p = rockG.attributes.position;
    for (let i = 0; i < p.count; i++) { if (p.getY(i) > 2.2) continue; p.setX(i, p.getX(i) * (0.85 + rnd() * 0.3)); p.setZ(i, p.getZ(i) * (0.85 + rnd() * 0.3)); }
    rockG.computeVertexNormals();
    const rock = new THREE.Mesh(rockG, clay(isB ? '#8d7e6c' : '#b79d7c', { flatShading: true })); rock.rotation.x = Math.PI; rock.position.y = -2.8; g.add(rock);
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.22, R - 0.3, 0.5, 40), clay('#9a7a58')); soil.position.y = -0.7; g.add(soil);

    if (!isB) {
    /* 石板路：出生點 → 觀星台 */
    const stoneM = clay('#e6dccb');
    [[0, 4.3], [0.3, 3.5], [0.7, 2.7], [1.1, 1.9], [1.5, 1.1], [1.8, 0.3], [2.1, -0.5], [2.3, -1.3]].forEach(([x, z], i) => {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.34 + (i % 2) * 0.05, 0.36, 0.06, 10), stoneM); s.position.set(x, 0.02, z); s.receiveShadow = true; g.add(s);
    });

    /* 樹 */
    function tree(x, z, s) {
      const t = new THREE.Group(); t.position.set(x, 0, z); t.scale.setScalar(s);
      t.add(shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.7, 7), clay('#8a6446'))));
      t.children[0].position.y = 0.35;
      [[0, 1.0, 0, 0.55, '#5fae5a'], [0.22, 1.35, 0.05, 0.4, '#77c066'], [-0.2, 1.3, -0.08, 0.38, '#69b85e']].forEach(([a, b, c, r, col]) => {
        const m = shadowy(new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), clay(col, { flatShading: true }))); m.position.set(a, b, c); t.add(m);
      });
      g.add(t); obstacles.push({ x, z, r: 0.35 * s });
    }
    tree(4.3, 2.6, 1.1); tree(-4.5, 2.3, 1); tree(1.6, -4.7, 0.95); tree(-2.6, 4.1, 0.85); tree(4.6, -2.0, 0.8); tree(-4.6, -2.4, 0.75);

    /* 小屋 */
    const house = new THREE.Group(); house.position.set(-2.9, 0, -2.3); house.rotation.y = 0.5;
    const wall = shadowy(new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, 1.2), clay('#f3e6cf'))); wall.position.y = 0.5; house.add(wall);
    const roof = shadowy(new THREE.Mesh(new THREE.ConeGeometry(1.25, 0.8, 4), clay('#d9825b', { flatShading: true }))); roof.position.y = 1.4; roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 0.85); house.add(roof);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.56, 0.04), clay('#9a6a46')); door.position.set(0, 0.28, 0.61); house.add(door);
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.26, 0.04), clay('#bfe6ff', { emissive: lin('#3d6a88'), emissiveIntensity: 0.4 })); win.position.set(0.48, 0.62, 0.61); house.add(win);
    g.add(house); obstacles.push({ x: -2.9, z: -2.3, r: 1.05 });
    }

    /* 觀星台＋望遠鏡 */
    const tel = isB ? { x: 3.6, z: 0.9 } : { x: 2.5, z: -2.4 };
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.0, 0.12, isB ? 9 : 20), clay(isB ? '#a9a39a' : '#c9a77c', isB ? { flatShading: true } : {})); deck.position.set(tel.x, 0.06, tel.z); deck.receiveShadow = true; g.add(deck);
    const scope = new THREE.Group(); scope.position.set(tel.x, 0.12, tel.z);
    for (let i = 0; i < 3; i++) { const l = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.75, 5), clay('#7a5a3f'))); const a = i * 2.094; l.position.set(Math.cos(a) * 0.16, 0.35, Math.sin(a) * 0.16); l.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4); scope.add(l); }
    const tube = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 0.75, 12), clay('#3f6fb0', { metalness: 0.2, roughness: 0.5 }))); tube.position.y = 0.82; tube.rotation.set(-0.9, 0, 0.3); scope.add(tube);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.075, 14), new THREE.MeshBasicMaterial({ color: lin('#bfe8ff') })); lens.position.set(0.1, 1.12, -0.24); lens.rotation.set(-0.9 - Math.PI / 2, 0, 0.3); scope.add(lens);
    g.add(scope); obstacles.push({ x: tel.x, z: tel.z, r: 0.32 });
    const telRing = ring(1.05, '#ffd34d'); telRing.position.set(tel.x, 0.14, tel.z); g.add(telRing);

    /* ===== 森林溫泉島（篇章 B）：參考使用者提供的空中島嶼圖——
       岩石島底、垂藤青苔、後方高崖瀑布流進溫泉池、池水分兩道溪從島緣落下、針葉林、螢火蟲、白鳥 ===== */
    let steam = [], flies = null, lamps = [], falls = [], birds = [];
    if (isB) {
      const keep = o.keep || [], free = (x, z, r) => !obstacles.some(q => Math.hypot(q.x - x, q.z - z) < q.r + r) && !keep.some(k => Math.hypot(k[0] - x, k[1] - z) < 1.1);
      const stone = clay('#b8afa2', { flatShading: true }), moss = clay('#6f9a52', { flatShading: true }), cliffM = clay('#9a6e4c', { flatShading: true }), cliffD = clay('#7d5a40', { flatShading: true });
      const wood = clay('#7a4f35');
      const soft = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
      const fallTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d'); x.fillStyle = 'rgba(190,240,250,.55)'; x.fillRect(0, 0, 64, 256);
        for (let i = 0; i < 70; i++) { x.fillStyle = 'rgba(255,255,255,' + (0.35 + rnd() * 0.5) + ')'; x.fillRect(rnd() * 64, rnd() * 256, 1 + rnd() * 3, 18 + rnd() * 60); }
        const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
      function fall(w, h, x, y, z, ry, tilt) {
        const tex = fallTex.clone(); tex.needsUpdate = true; tex.repeat.set(w * 1.2, h * 0.35);
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 1, 6), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
        const pa = m.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { const v = (pa.getY(i) + h / 2) / h; pa.setZ(i, (1 - v) * (1 - v) * (tilt || 0)); } pa.needsUpdate = true;
        m.position.set(x, y, z); m.rotation.y = ry || 0; g.add(m); falls.push(tex);
        const foam = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, transparent: true, depthWrite: false, opacity: 0.7 })); foam.scale.set(w * 1.8, w * 0.9, 1);
        foam.position.set(x - Math.sin(ry || 0) * (tilt || 0), y - h / 2, z - Math.cos(ry || 0) * (tilt || 0)); g.add(foam); steam.push(Object.assign(foam, { userData: { foam: true, ph: rnd() } }));
        return m;
      }
      /* 島底：參差的岩石、往下垂的尖岩、青苔與藤蔓 */
      rock.visible = false;
      const under = new THREE.Group(); g.add(under);
      [[0, 0, R - 0.1, 5.2], [1.6, 0.8, 2.2, 3.4], [-1.8, -0.6, 2.4, 3.8], [0.4, -2.0, 2.0, 3.0], [-0.6, 2.0, 1.8, 2.6], [2.4, -1.6, 1.5, 2.4]].forEach(([x, z, r, h], k) => {
        const geo = new THREE.ConeGeometry(r, h, 9, 4), pa = geo.attributes.position;
        for (let i = 0; i < pa.count; i++) { if (pa.getY(i) > h / 2 - 0.01) continue; const j = 0.75 + rnd() * 0.5; pa.setX(i, pa.getX(i) * j); pa.setZ(i, pa.getZ(i) * j); pa.setY(i, pa.getY(i) + (rnd() - 0.5) * 0.25); }
        geo.computeVertexNormals();
        const m = new THREE.Mesh(geo, k % 2 ? cliffD : cliffM); m.rotation.x = Math.PI; m.position.set(x, -0.45 - h / 2, z); under.add(m);
      });
      for (let i = 0; i < 26; i++) { const a = rnd() * 6.283, rr = R - 0.25 - rnd() * 0.4; const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.25 + rnd() * 0.25, 0), moss); m.position.set(Math.cos(a) * rr, -0.55 - rnd() * 0.5, Math.sin(a) * rr); m.scale.y = 0.6; under.add(m); }
      const vineM = clay('#5d8a45');
      for (let i = 0; i < (phone ? 10 : 18); i++) { const a = rnd() * 6.283, len = 0.8 + rnd() * 1.8; const v = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.012, len, 4), vineM); v.position.set(Math.cos(a) * (R - 0.05), -0.4 - len / 2, Math.sin(a) * (R - 0.05)); v.rotation.z = (rnd() - 0.5) * 0.15; under.add(v); }
      /* 後方高崖＋瀑布，流進溫泉池 */
      const cliff = new THREE.Group(); cliff.position.set(0, 0, -4.4); g.add(cliff);
      [[0, 0.6, 0, 1.25, 1.3], [-1.0, 0.45, 0.2, 0.95, 1.0], [1.05, 0.5, 0.1, 1.0, 1.1], [0.2, 1.5, -0.2, 0.95, 0.9], [-0.7, 1.25, -0.3, 0.8, 0.8], [0.8, 1.35, -0.3, 0.8, 0.85]].forEach(([x, y, z, r, sy], k) => {
        const m = shadowy(new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), k % 2 ? cliffD : cliffM)); m.position.set(x, y, z); m.scale.set(1.1, sy, 0.9); m.rotation.y = rnd() * 3; cliff.add(m); });
      [[-0.6, 2.05, -0.2], [0.65, 2.1, -0.3], [0, 2.3, -0.5]].forEach(([x, y, z]) => { const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), moss); m.position.set(x, y, z); m.scale.y = 0.45; cliff.add(m); });
      obstacles.push({ x: 0, z: -4.4, r: 1.6 });
      fall(0.75, 2.15, 0, 1.1, -3.38, 0, 0.35);
      /* 溫泉池（主池＋小池） */
      function pool(x, z, r, n) {
        const k = Math.round(r * 14);
        for (let i = 0; i < k; i++) { const a = i / k * 6.283, rr = r + 0.08 + rnd() * 0.08; const m = shadowy(new THREE.Mesh(new THREE.DodecahedronGeometry(0.16 + rnd() * 0.1, 0), i % 3 ? stone : moss)); m.position.set(x + Math.cos(a) * rr, 0.06, z + Math.sin(a) * rr); m.scale.y = 0.7; m.rotation.y = rnd() * 3; g.add(m); }
        const w = new THREE.Mesh(new THREE.CircleGeometry(r, 32), new THREE.MeshStandardMaterial({ color: lin('#79dcd6'), roughness: 0.12, metalness: 0.1, emissive: lin('#2f9aa0'), emissiveIntensity: 0.35 })); w.rotation.x = -Math.PI / 2; w.position.set(x, 0.05, z); g.add(w);
        for (let i = 0; i < (phone ? n - 2 : n); i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, transparent: true, depthWrite: false })); m.userData = { ph: rnd(), x: x + (rnd() - 0.5) * r * 1.2, z: z + (rnd() - 0.5) * r * 1.2 }; g.add(m); steam.push(m); }
        obstacles.push({ x, z, r: r + 0.2 });
      }
      pool(0, -2.0, 1.3, 9); pool(1.9, 1.9, 0.6, 4);
      /* 池水分成兩道小溪，從島緣落下成瀑布 */
      const waterM = new THREE.MeshStandardMaterial({ color: lin('#86e0da'), roughness: 0.15, emissive: lin('#2f9aa0'), emissiveIntensity: 0.3 });
      [[-1, -2.3, -5.95, -2.9], [1, 2.3, 5.95, -2.9]].forEach(([sd, x0, x1, z1]) => {
        const z0 = -2.35, len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(z1 - z0, x1 - x0);
        const st = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.42), waterM); st.rotation.x = -Math.PI / 2; st.rotation.z = -ang; st.position.set((x0 + x1) / 2, 0.035, (z0 + z1) / 2); g.add(st);
        for (let i = 0; i < 8; i++) { const u = rnd(), m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09 + rnd() * 0.06, 0), i % 2 ? stone : moss); m.position.set(x0 + (x1 - x0) * u + (rnd() - 0.5) * 0.1, 0.04, z0 + (z1 - z0) * u + (i % 2 ? 0.27 : -0.27)); m.scale.y = 0.6; g.add(m); }
        const a = Math.atan2(z1, x1); fall(0.55, 3.6, Math.cos(a) * (R + 0.12), -1.75, Math.sin(a) * (R + 0.12), -a + Math.PI / 2, -0.5);
      });
      /* 涼亭（溫泉旁的休息處） */
      const pav = new THREE.Group(); pav.position.set(-3.6, 0, 0.4); pav.rotation.y = -0.5;
      const roofM = clay('#5c3a2e', { flatShading: true });
      const floor = shadowy(new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 1.4), clay('#a07a55'))); floor.position.y = 0.07; pav.add(floor);
      [[-0.56, -0.56], [0.56, -0.56], [-0.56, 0.56], [0.56, 0.56]].forEach(([a, c]) => { const p = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.2, 8), wood)); p.position.set(a, 0.74, c); pav.add(p); });
      const r1 = shadowy(new THREE.Mesh(new THREE.ConeGeometry(1.25, 0.5, 4), roofM)); r1.position.y = 1.56; r1.rotation.y = Math.PI / 4; pav.add(r1);
      const r2 = shadowy(new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.42, 4), roofM)); r2.position.y = 1.92; r2.rotation.y = Math.PI / 4; pav.add(r2);
      g.add(pav); obstacles.push({ x: -3.6, z: 0.4, r: 1.0 });
      /* 雲朵船碼頭（抵達處） */
      const pier = shadowy(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 2.6), clay('#a07a55'))); pier.position.set(0, 0.02, R + 0.7); g.add(pier);
      const boat = new THREE.Group(); boat.position.set(0.95, -0.05, R + 1.6);
      const cm = new THREE.MeshStandardMaterial({ color: lin('#ffffff'), roughness: 1 });
      [[0, 0, 0, 0.42], [0.38, -0.04, 0, 0.3], [-0.38, -0.04, 0, 0.3], [0, -0.05, 0.3, 0.3], [0, -0.05, -0.3, 0.3]].forEach(([a, b, c, r]) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), cm); m.position.set(a, b, c); m.scale.y = 0.55; boat.add(m); });
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.8, 6), wood); mast.position.y = 0.45; boat.add(mast);
      const sail = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.6, 3), clay('#ffd9a8')); sail.position.set(0.12, 0.5, 0); boat.add(sail);
      g.add(boat);
      /* 木棧步道：碼頭 → 溫泉池；岔路到觀星台 */
      const plank = clay('#b58b62');
      [[0, 4.5], [0, 3.85], [0.05, 3.2], [0.05, 2.55], [0, 1.9], [0, 1.25], [0, 0.6], [0.7, 0.75], [1.4, 0.8], [2.1, 0.85]].forEach(([x, z], i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(i > 6 ? 0.42 : 0.72, 0.05, i > 6 ? 0.68 : 0.42), plank); m.position.set(x, 0.03, z); m.receiveShadow = true; g.add(m); });
      /* 石燈籠 */
      function lantern(x, z) {
        const L = new THREE.Group(); L.position.set(x, 0, z);
        const base = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 0.35, 6), stone)); base.position.y = 0.18; L.add(base);
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.26), new THREE.MeshStandardMaterial({ color: lin('#fff1c4'), emissive: lin('#ffb84d'), emissiveIntensity: 0.9 })); box.position.y = 0.47; L.add(box);
        const cap = shadowy(new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.2, 6), stone)); cap.position.y = 0.68; L.add(cap);
        g.add(L); lamps.push(box); obstacles.push({ x, z, r: 0.2 });
      }
      lantern(-0.75, 3.5); lantern(0.75, 2.9); lantern(-0.8, 0.9); lantern(1.05, -0.35); lantern(-1.45, -0.6);
      /* 植物：針葉樹、熱帶蕨類、花 */
      function pine(x, z, s) {
        const t = new THREE.Group(); t.position.set(x, 0, z); t.scale.setScalar(s);
        const tr = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 0.9, 6), clay('#6b4a33'))); tr.position.y = 0.45; t.add(tr);
        [[0.6, 0.8, 1.0, '#2f6e44'], [0.5, 0.75, 1.5, '#3c7d4f'], [0.38, 0.65, 1.95, '#4a8c5c'], [0.24, 0.5, 2.3, '#579868']].forEach(([r, h, y, c]) => { const m = shadowy(new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), clay(c, { flatShading: true }))); m.position.y = y; t.add(m); });
        g.add(t); obstacles.push({ x, z, r: 0.3 * s });
      }
      const frondM = clay('#4f9a4c', { side: THREE.DoubleSide });
      function fern(x, z, s) {
        const f = new THREE.Group(); f.position.set(x, 0, z); f.scale.setScalar(s); f.rotation.y = rnd() * 6;
        for (let i = 0; i < 7; i++) { const l = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.7), frondM); l.position.y = 0.3; l.rotation.set(-0.9 + rnd() * 0.2, i / 7 * 6.283, 0); l.translateY(0.25); l.castShadow = true; f.add(l); }
        g.add(f);
      }
      for (let i = 0, n = phone ? 22 : 34; i < n; i++) {
        const a = i / n * 6.283 + rnd() * 0.12, rr = 4.95 + rnd() * 0.9, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
        if (Math.abs(x) < 1.3 && z > 0) continue;
        if (Math.abs(z + 2.85) < 0.7 && Math.abs(x) > 4.3) continue;              // 溪流落下的地方
        if (!free(x, z, 0.4) || Math.hypot(x - 3.6, z - 0.9) < 1.5) continue;
        pine(x, z, 0.9 + rnd() * 0.6);
      }
      [[-1.3, -4.9, 1.2], [1.4, -5.0, 1.3], [-0.2, -5.4, 1.4]].forEach(([x, z, s2]) => pine(x, z, s2));
      for (let i = 0; i < (phone ? 14 : 26); i++) { const a = rnd() * 6.283, rr = 1.5 + rnd() * 3.6, x = Math.cos(a) * rr, z = Math.sin(a) * rr; if (!free(x, z, 0.3) || Math.abs(x) < 0.6 && z > 0) continue; fern(x, z, 0.7 + rnd() * 0.5); }
      for (let i = 0; i < (phone ? 8 : 14); i++) { const a = rnd() * 6.283, rr = 1.8 + rnd() * 3, x = Math.cos(a) * rr, z = Math.sin(a) * rr; if (!free(x, z, 0.3)) continue;
        const m = shadowy(new THREE.Mesh(new THREE.DodecahedronGeometry(0.14 + rnd() * 0.14, 0), rnd() < 0.5 ? moss : stone)); m.position.set(x, 0.07, z); m.scale.y = 0.6; g.add(m); }
      /* 螢火蟲光點 */
      const N = phone ? 30 : 60, fp = new Float32Array(N * 3), fd = [];
      for (let i = 0; i < N; i++) { const a = rnd() * 6.283, rr = 0.8 + rnd() * 5; fd.push({ x: Math.cos(a) * rr, z: Math.sin(a) * rr, y: 0.3 + rnd() * 2.2, ph: rnd() * 6 }); }
      const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3));
      const fc = document.createElement('canvas'); fc.width = fc.height = 32; const fx2 = fc.getContext('2d'), fgr = fx2.createRadialGradient(16, 16, 1, 16, 16, 15); fgr.addColorStop(0, 'rgba(255,250,190,1)'); fgr.addColorStop(1, 'rgba(255,240,120,0)'); fx2.fillStyle = fgr; fx2.fillRect(0, 0, 32, 32);
      const pts = new THREE.Points(fg, new THREE.PointsMaterial({ size: 0.24, map: new THREE.CanvasTexture(fc), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xfff6a0 }));
      g.add(pts); flies = { pts, fd, boat };
      /* 白鳥：繞著島飛 */
      const birdM = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
      for (let i = 0; i < 3; i++) {
        const b = new THREE.Group(), wl = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.14), birdM), wr = wl.clone();
        wl.position.x = -0.2; wr.position.x = 0.2; const bl = new THREE.Group(), br = new THREE.Group(); bl.add(wl); br.add(wr); b.add(bl, br);
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), birdM); body.scale.z = 2; b.add(body);
        b.userData = { r: 7.5 + i * 1.4, y: 3.2 + i * 0.7, sp: 0.18 + i * 0.05, ph: i * 2.1, bl, br }; g.add(b); birds.push(b);
      }
    }

    /* 花 */
    const flowerCols = isB ? ['#ffffff', '#c9b6ff', '#f2f2c4', '#9fd6c8', '#ffffff'] : ['#ff9ec7', '#ffd166', '#b7a6ff', '#ffffff', '#ff8a7a'];
    for (let i = 0, n = phone ? 26 : 48; i < n; i++) {
      const a = rnd() * 6.283, r = 1.5 + rnd() * (R - 1.9), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (obstacles.some(q => Math.hypot(q.x - x, q.z - z) < q.r + 0.3) || Math.abs(x - 1) < 0.7 && z > -1.5) continue;
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), clay(flowerCols[i % 5])); f.position.set(x, 0.07, z); g.add(f);
    }

    /* 雲海 */
    const seaM = new THREE.MeshLambertMaterial({ color: lin('#ffffff'), transparent: true, opacity: 0.92 });
    for (let i = 0, n = phone ? 26 : 44; i < n; i++) {
      const a = rnd() * 6.283, r = 7 + rnd() * 22, s = 1.6 + rnd() * 2.6;
      const c = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), seaM); c.scale.set(s * 1.6, s * 0.45, s); c.position.set(Math.cos(a) * r, -4.6 - rnd() * 1.2, Math.sin(a) * r); g.add(c);
    }

    function ring(r, col) {
      const m = new THREE.Mesh(new THREE.RingGeometry(r - 0.07, r, 36), new THREE.MeshBasicMaterial({ color: lin(col), transparent: true, opacity: 0.7, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; return m;
    }
    function emojiTex(ch) {
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
      x.font = '92px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(ch, 64, 70);
      const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
    }

    /* 六朵天氣雲：雲底下有觀測圈 */
    const clouds = [];
    Object.keys(o.clouds).forEach((id, i) => {
      const e = o.emo(id), [x, z] = o.clouds[id];
      const grp = new THREE.Group(); grp.position.set(x, 1.75, z);
      const tint = new THREE.Color(e.color).lerp(new THREE.Color('#ffffff'), id === 'storm' ? 0.25 : 0.55);
      const cm = new THREE.MeshStandardMaterial({ color: tint.convertSRGBToLinear(), roughness: 1, transparent: id === 'fog', opacity: id === 'fog' ? 0.7 : 1 });
      [[0, 0, 0, 0.42], [0.36, -0.06, 0.05, 0.32], [-0.36, -0.05, -0.02, 0.3], [0.12, 0.2, -0.08, 0.3], [-0.14, 0.12, 0.14, 0.26]].forEach(([a, b, c, r]) => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), cm); m.position.set(a, b, c); m.castShadow = true; grp.add(m);
      });
      const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTex(e.icon), depthWrite: false })); icon.scale.set(0.5, 0.5, 1); icon.position.y = 0.62; grp.add(icon);
      let extra = null;
      if (id === 'rainy' || id === 'storm') {
        const pos = new Float32Array(12 * 6); for (let k = 0; k < 12; k++) { const px = (rnd() - 0.5) * 0.7, pz = (rnd() - 0.5) * 0.5, py = -0.3 - rnd() * 1.1; pos.set([px, py, pz, px, py - 0.14, pz], k * 6); }
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        extra = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: lin('#cfeaff'), transparent: true, opacity: 0.8 })); grp.add(extra);
      }
      if (id === 'sunny') { extra = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), new THREE.MeshBasicMaterial({ color: lin('#ffd84d') })); extra.position.set(0.42, 0.25, 0.15); grp.add(extra); }
      if (id === 'rainbow') {
        extra = new THREE.Group(); ['#ff6b6b', '#ffb347', '#ffe066', '#7ed957', '#5fb8ff', '#b28dff'].forEach((c, k) => { const t = new THREE.Mesh(new THREE.TorusGeometry(0.55 - k * 0.045, 0.022, 4, 24, Math.PI), new THREE.MeshBasicMaterial({ color: lin(c) })); extra.add(t); });
        extra.position.set(0, -0.15, -0.05); grp.add(extra);
      }
      const light = id === 'storm' ? new THREE.PointLight(lin('#d8d0ff'), 0, 3) : null; if (light) grp.add(light);
      g.add(grp);
      const rg = ring(0.72, e.color); rg.position.set(x, 0.03, z); g.add(rg);
      const sh = new THREE.Mesh(new THREE.CircleGeometry(0.55, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.12, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.set(x, 0.025, z); g.add(sh);
      clouds.push({ id, e, x, z, grp, ring: rg, extra, light, ph: i * 1.3, seen: false });
    });

    /* 天氣特效：雨、閃電、霧、彩虹 */
    const N = phone ? 220 : 420, rp = new Float32Array(N * 6), rv = new Float32Array(N);
    for (let i = 0; i < N; i++) { rv[i] = 7 + rnd() * 4; const x = (rnd() - 0.5) * 18, y = rnd() * 9, z = (rnd() - 0.5) * 18; rp.set([x, y, z, x, y - 0.32, z], i * 6); }
    const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(rp, 3));
    const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: lin('#d6ecff'), transparent: true, opacity: 0 })); rain.frustumCulled = false; scene.add(rain);
    const bow = new THREE.Group(); ['#ff6b6b', '#ffb347', '#ffe066', '#7ed957', '#5fb8ff', '#b28dff'].forEach((c, k) => bow.add(new THREE.Mesh(new THREE.TorusGeometry(11 - k * 0.42, 0.2, 4, 48, Math.PI), new THREE.MeshBasicMaterial({ color: lin(c), transparent: true, opacity: 0 }))));
    bow.position.set(-1, -3, -13); scene.add(bow);
    const sunBall = new THREE.Mesh(new THREE.SphereGeometry(1.4, 20, 14), new THREE.MeshBasicMaterial({ color: lin('#fff1a8'), transparent: true, opacity: 0 })); sunBall.position.set(9, 9, -16); scene.add(sunBall);

    const W = { cur: null, rain: 0, rainT: 0, bow: 0, bowT: 0, sun: 0, sunT: 0, flash: 0, nextFlash: 3, fogNear: 14, fogFar: 34, fogNearT: 14, fogFarT: 34,
      sky: new THREE.Color(), skyT: new THREE.Color(), fog: new THREE.Color(), fogT: new THREE.Color(), sunC: new THREE.Color(), sunCT: new THREE.Color(), sunI: 1, sunIT: 1, hemiI: 1, hemiIT: 1 };
    function setWeather(pre, snap) {
      W.cur = pre.fx; W.skyT.copy(lin(pre.sky)); W.fogT.copy(lin(pre.fog)); W.sunCT.copy(lin(pre.sun[0])); W.sunIT = pre.sun[1]; W.hemiIT = pre.hemi;
      W.rainT = pre.fx === 'rain' ? 0.55 : pre.fx === 'storm' ? 0.85 : 0; W.bowT = pre.fx === 'rainbow' ? 0.6 : 0; W.sunT = pre.fx === 'sun' ? 0.9 : 0;
      W.fogNearT = pre.fx === 'fog' ? 3 : 14; W.fogFarT = pre.fx === 'fog' ? 15 : 34;
      if (snap) { W.sky.copy(W.skyT); W.fog.copy(W.fogT); W.sunC.copy(W.sunCT); W.sunI = W.sunIT; W.hemiI = W.hemiIT; W.rain = W.rainT; W.bow = W.bowT; W.sun = W.sunT; W.fogNear = W.fogNearT; W.fogFar = W.fogFarT; }
    }
    function update(t, dt, cx, cz) {
      const k = 1 - Math.exp(-1.6 * dt);
      W.sky.lerp(W.skyT, k); W.fog.lerp(W.fogT, k); W.sunC.lerp(W.sunCT, k);
      W.sunI += (W.sunIT - W.sunI) * k; W.hemiI += (W.hemiIT - W.hemiI) * k; W.rain += (W.rainT - W.rain) * k; W.bow += (W.bowT - W.bow) * k; W.sun += (W.sunT - W.sun) * k;
      W.fogNear += (W.fogNearT - W.fogNear) * k; W.fogFar += (W.fogFarT - W.fogFar) * k;
      if (W.cur === 'storm') { W.nextFlash -= dt; if (W.nextFlash <= 0) { W.flash = 1; W.nextFlash = 3.5 + Math.random() * 4; o.onFlash && o.onFlash(); } }
      W.flash = Math.max(0, W.flash - dt * 5);
      scene.background.copy(W.sky).lerp(new THREE.Color(1, 1, 1), W.flash * 0.5);
      scene.fog.color.copy(W.fog); scene.fog.near = W.fogNear; scene.fog.far = W.fogFar;
      o.sun.color.copy(W.sunC); o.sun.intensity = W.sunI; o.hemi.intensity = W.hemiI + W.flash * 1.6;
      rain.material.opacity = W.rain; rain.visible = W.rain > 0.02;
      if (rain.visible) {
        const a = rain.geometry.attributes.position, arr = a.array;
        for (let i = 0; i < N; i++) { let y = arr[i * 6 + 1] - rv[i] * dt; if (y < -1) { y += 10; arr[i * 6] = cx + (Math.random() - 0.5) * 18; arr[i * 6 + 2] = cz + (Math.random() - 0.5) * 18; arr[i * 6 + 3] = arr[i * 6]; arr[i * 6 + 5] = arr[i * 6 + 2]; } arr[i * 6 + 1] = y; arr[i * 6 + 4] = y - 0.32; }
        a.needsUpdate = true;
      }
      bow.children.forEach(m => { m.material.opacity = W.bow; }); bow.visible = W.bow > 0.02;
      sunBall.material.opacity = W.sun; sunBall.visible = W.sun > 0.02;
      clouds.forEach(c => {
        c.grp.position.y = 1.75 + Math.sin(t * 0.9 + c.ph) * 0.08; c.grp.rotation.y = Math.sin(t * 0.3 + c.ph) * 0.2;
        if (c.extra && (c.id === 'rainy' || c.id === 'storm')) { const a = c.extra.geometry.attributes.position, arr = a.array; for (let i = 0; i < arr.length; i += 3) { arr[i + 1] -= dt * 1.6; if (arr[i + 1] < -1.5) arr[i + 1] += 1.2; } a.needsUpdate = true; }
        if (c.light) c.light.intensity = Math.random() < 0.012 ? 3 : c.light.intensity * 0.85;
        c.ring.material.opacity = c.seen ? 0.95 : 0.45 + Math.sin(t * 3 + c.ph) * 0.25;
        c.ring.material.color.copy(lin(c.seen ? '#ffd34d' : c.e.color));
      });
      telRing.material.opacity = 0.35 + Math.sin(t * 2.6) * 0.3;
      falls.forEach(tx => { tx.offset.y += dt * 1.6; });
      birds.forEach(b => { const d = b.userData, a = t * d.sp + d.ph; b.position.set(Math.cos(a) * d.r, d.y + Math.sin(t * 0.7 + d.ph) * 0.4, Math.sin(a) * d.r); b.rotation.y = -a; const f = Math.sin(t * 9 + d.ph) * 0.6; d.bl.rotation.z = f; d.br.rotation.z = -f; });
      steam.forEach(m => { if (m.userData.foam) { m.material.opacity = 0.5 + Math.sin(t * 4 + m.userData.ph * 6) * 0.15; return; } const u = (t * 0.22 + m.userData.ph) % 1; if (m.userData.x != null) { m.position.x = m.userData.x + Math.sin(t + m.userData.ph * 6) * 0.1; m.position.z = m.userData.z; } m.position.y = 0.15 + u * 1.5; m.material.opacity = Math.sin(u * Math.PI) * 0.55; m.scale.setScalar(0.4 + u * 0.8); });
      if (flies && flies.pts) { const a = flies.pts.geometry.attributes.position; flies.fd.forEach((f, i) => { a.array[i * 3] = f.x + Math.sin(t * 0.5 + f.ph) * 0.5; a.array[i * 3 + 1] = f.y + Math.sin(t * 0.9 + f.ph * 2) * 0.25; a.array[i * 3 + 2] = f.z + Math.cos(t * 0.4 + f.ph) * 0.5; }); a.needsUpdate = true; flies.pts.material.opacity = 0.6 + Math.sin(t * 2) * 0.25; }
      if (flies && flies.boat) { flies.boat.position.y = -0.05 + Math.sin(t * 1.2) * 0.06; flies.boat.rotation.z = Math.sin(t * 0.9) * 0.05; }
      lamps.forEach((l, i) => { l.material.emissiveIntensity = 0.8 + Math.sin(t * 7 + i * 2) * 0.08 + Math.sin(t * 13 + i) * 0.05; });
    }
    return { group: g, R, obstacles, clouds, tel, telRing, setWeather, update, spawn: isB ? { x: 0, z: 4.6 } : { x: 0, z: 4.3 } };
  }
  root.WXIsland = { build };
})(window);
