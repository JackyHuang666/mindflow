'use strict';
/* 情緒氣象站：心晴氣象島場景（程式建模的黏土風小島、雲海、六朵天氣雲、天氣特效）。
   和迷宮尋寶同樣用 Three.js r128，粒子數依裝置分級。 */
(function (root) {
  function build(THREE, scene, o) {
    const lin = h => new THREE.Color(h).convertSRGBToLinear();
    const clay = (hex, x) => new THREE.MeshStandardMaterial(Object.assign({ color: lin(hex), roughness: 0.88, metalness: 0 }, x || {}));
    const phone = o.phone, R = 6, obstacles = [];
    const g = new THREE.Group(); scene.add(g);
    const shadowy = m => { m.castShadow = true; m.receiveShadow = true; return m; };
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

    /* 島：草地頂面＋岩石倒錐 */
    const top = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(R, R - 0.25, 0.5, 40), clay('#86c46e')));
    top.position.y = -0.25; top.castShadow = false; g.add(top);
    const rimG = new THREE.TorusGeometry(R - 0.12, 0.16, 6, 40); const rim = new THREE.Mesh(rimG, clay('#6fae5c')); rim.rotation.x = Math.PI / 2; rim.position.y = -0.02; g.add(rim);
    const rockG = new THREE.ConeGeometry(R - 0.2, 4.6, 14, 3);
    const p = rockG.attributes.position;
    for (let i = 0; i < p.count; i++) { if (p.getY(i) > 2.2) continue; p.setX(i, p.getX(i) * (0.85 + rnd() * 0.3)); p.setZ(i, p.getZ(i) * (0.85 + rnd() * 0.3)); }
    rockG.computeVertexNormals();
    const rock = new THREE.Mesh(rockG, clay('#b79d7c', { flatShading: true })); rock.rotation.x = Math.PI; rock.position.y = -2.8; g.add(rock);
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.22, R - 0.3, 0.5, 40), clay('#9a7a58')); soil.position.y = -0.7; g.add(soil);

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

    /* 觀星台＋望遠鏡 */
    const tel = { x: 2.5, z: -2.4 };
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.0, 0.12, 20), clay('#c9a77c')); deck.position.set(tel.x, 0.06, tel.z); deck.receiveShadow = true; g.add(deck);
    const scope = new THREE.Group(); scope.position.set(tel.x, 0.12, tel.z);
    for (let i = 0; i < 3; i++) { const l = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.75, 5), clay('#7a5a3f'))); const a = i * 2.094; l.position.set(Math.cos(a) * 0.16, 0.35, Math.sin(a) * 0.16); l.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4); scope.add(l); }
    const tube = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 0.75, 12), clay('#3f6fb0', { metalness: 0.2, roughness: 0.5 }))); tube.position.y = 0.82; tube.rotation.set(-0.9, 0, 0.3); scope.add(tube);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.075, 14), new THREE.MeshBasicMaterial({ color: lin('#bfe8ff') })); lens.position.set(0.1, 1.12, -0.24); lens.rotation.set(-0.9 - Math.PI / 2, 0, 0.3); scope.add(lens);
    g.add(scope); obstacles.push({ x: tel.x, z: tel.z, r: 0.32 });
    const telRing = ring(1.05, '#ffd34d'); telRing.position.set(tel.x, 0.14, tel.z); g.add(telRing);

    /* 溫泉（篇章 B：森林溫泉） */
    let steam = [];
    if (o.spring) {
      const sx = -1.0, sz = -0.6;
      const rim2 = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.13, 6, 20), clay('#b8afa2', { flatShading: true })); rim2.rotation.x = Math.PI / 2; rim2.position.set(sx, 0.05, sz); g.add(rim2);
      const water = new THREE.Mesh(new THREE.CircleGeometry(0.76, 28), new THREE.MeshStandardMaterial({ color: lin('#7fd6d0'), roughness: 0.2, metalness: 0.1, emissive: lin('#2a7f86'), emissiveIntensity: 0.25 })); water.rotation.x = -Math.PI / 2; water.position.set(sx, 0.06, sz); g.add(water);
      const sc = document.createElement('canvas'); sc.width = sc.height = 64; const sg = sc.getContext('2d'), gr = sg.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); sg.fillStyle = gr; sg.fillRect(0, 0, 64, 64);
      const st = new THREE.CanvasTexture(sc);
      for (let i = 0; i < 5; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: st, transparent: true, depthWrite: false })); m.position.set(sx + (rnd() - 0.5) * 0.8, 0.2, sz + (rnd() - 0.5) * 0.8); m.userData.ph = rnd(); g.add(m); steam.push(m); }
      obstacles.push({ x: sx, z: sz, r: 0.85 });
    }

    /* 花 */
    const flowerCols = ['#ff9ec7', '#ffd166', '#b7a6ff', '#ffffff', '#ff8a7a'];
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
      steam.forEach(m => { const u = (t * 0.25 + m.userData.ph) % 1; m.position.y = 0.15 + u * 1.3; m.material.opacity = Math.sin(u * Math.PI) * 0.6; m.scale.setScalar(0.35 + u * 0.6); });
    }
    return { R, obstacles, clouds, tel, telRing, setWeather, update };
  }
  root.WXIsland = { build };
})(window);
