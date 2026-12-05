'use strict';
/* 情緒氣象站：關卡互動點（物品、訊息泡泡、飄移的情緒雲、隱藏光點、時段標柱、記憶石、辦公桌）。
   每個互動點有地面光圈；走進光圈就會觸發（由 wx-play.js 決定要做什麼）。 */
(function (root) {
  function build(THREE, scene, o) {
    const lin = h => new THREE.Color(h).convertSRGBToLinear();
    const clay = (hex, x) => new THREE.MeshStandardMaterial(Object.assign({ color: lin(hex), roughness: 0.88, metalness: 0 }, x || {}));
    const texCache = {};
    function tex(text, opt) {
      const k = text + JSON.stringify(opt || {}); if (texCache[k]) return texCache[k];
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
      if (opt && opt.bg) { x.fillStyle = opt.bg; x.beginPath(); x.arc(64, 64, 56, 0, 6.283); x.fill(); x.lineWidth = 6; x.strokeStyle = opt.line || '#fff'; x.stroke(); }
      x.font = (opt && opt.font) || '88px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = (opt && opt.color) || '#000'; x.fillText(text, 64, 70);
      const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return (texCache[k] = t);
    }
    const sprite = (t, s) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true })); m.scale.set(s, s, 1); return m; };
    function ring(col) { const m = new THREE.Mesh(new THREE.RingGeometry(0.65, 0.72, 36), new THREE.MeshBasicMaterial({ color: lin(col), transparent: true, opacity: 0.6, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = 0.03; return m; }
    const list = [];
    (o.spots || []).forEach((sp, i) => {
      const g = new THREE.Group(); g.position.set(sp.x, 0, sp.z); scene.add(g);
      const col = sp.color || '#ffd34d', s = Object.assign({ done: false, ph: i * 1.7, g }, sp);
      s.ring = ring(col); scene.add(s.ring); s.ring.position.x = sp.x; s.ring.position.z = sp.z;
      if (sp.kind === 'item' || sp.kind === 'desk' || sp.kind === 'post' || sp.kind === 'station') {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, sp.kind === 'post' ? 1.1 : 0.7, 8), clay('#9a7350')); post.position.y = sp.kind === 'post' ? 0.55 : 0.35; post.castShadow = true; g.add(post);
        if (sp.kind === 'desk') { const top = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.55), clay('#c9a77c')); top.position.y = 0.55; top.castShadow = true; g.add(top); post.visible = false;
          [[-0.38, -0.22], [0.38, -0.22], [-0.38, 0.22], [0.38, 0.22]].forEach(([a, b]) => { const l = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.55, 0.05), clay('#9a7350')); l.position.set(a, 0.27, b); g.add(l); }); }
        if (sp.kind === 'post') { const board = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 20), clay('#f3e6cf')); board.rotation.x = Math.PI / 2; board.position.y = 1.15; g.add(board); }
        s.icon3 = sprite(tex(sp.icon), sp.kind === 'post' ? 0.48 : 0.55); s.icon3.position.y = sp.kind === 'post' ? 1.17 : 1.0; if (sp.kind === 'post') s.icon3.position.z = 0.05; g.add(s.icon3);
      } else if (sp.kind === 'bubble') {
        s.icon3 = sprite(tex(sp.icon || '💬', { bg: '#ffffff', line: '#62b6ee' }), 0.7); s.icon3.position.y = 1.4; g.add(s.icon3);
      } else if (sp.kind === 'drift') {
        const cm = new THREE.MeshStandardMaterial({ color: lin('#eef2f7'), roughness: 1 });
        [[0, 0, 0, 0.3], [0.26, -0.04, 0, 0.22], [-0.26, -0.04, 0, 0.22], [0.08, 0.15, 0, 0.2]].forEach(([a, b, c, r]) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 7), cm); m.position.set(a, b, c); m.castShadow = true; g.add(m); });
        g.position.y = 1.3; s.icon3 = sprite(tex(sp.icon || '💭'), 0.4); s.icon3.position.y = 0.45; g.add(s.icon3);
        s.r = Math.hypot(sp.x, sp.z); s.a = Math.atan2(sp.z, sp.x);
      } else if (sp.kind === 'puff') {
        const cm = new THREE.MeshStandardMaterial({ color: lin('#6f7a8c'), roughness: 1 });
        [[0, 0, 0, 0.28], [0.24, -0.04, 0.02, 0.2], [-0.24, -0.04, -0.02, 0.2], [0.06, 0.14, 0, 0.18]].forEach(([a, b, c, r]) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 7), cm); m.position.set(a, b, c); m.castShadow = true; g.add(m); });
        g.position.y = 1.0; s.icon3 = sprite(tex(sp.icon || '💨'), 0.36); s.icon3.position.y = 0.42; g.add(s.icon3); s.ring.material.color.copy(lin('#9fb3cf'));
      } else if (sp.kind === 'hidden') {
        s.icon3 = sprite(tex('✨'), 0.45); s.icon3.position.y = 0.35; g.add(s.icon3); s.ring.visible = false;
      } else if (sp.kind === 'stone') {
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.16, 9), clay('#d9d3c7', { flatShading: true })); st.position.y = 0.08; st.castShadow = true; g.add(st);
        s.icon3 = sprite(tex(sp.icon || '❔'), 0.45); s.icon3.position.y = 0.55; g.add(s.icon3);
        s.num = sprite(tex(sp.label || '', { font: 'bold 64px sans-serif', color: '#fff', bg: '#3f6fb0', line: '#fff' }), 0.26); s.num.position.y = 0.95; g.add(s.num);
      }
      list.push(s);
    });
    function setDone(s, on) { if (s.kind === 'puff' && on) s.fade = 1; s.done = on; s.ring.visible = true; s.ring.material.color.copy(lin(on ? '#ffd34d' : (s.color || '#ffd34d'))); s.pop = 1; }
    function update(t, dt, px, pz) {
      list.forEach(s => {
        if (s.kind === 'drift' && !s.done) { s.a += dt * (s.speed || 0.12); s.x = Math.cos(s.a) * s.r; s.z = Math.sin(s.a) * s.r; s.g.position.x = s.x; s.g.position.z = s.z; s.ring.position.x = s.x; s.ring.position.z = s.z; s.g.position.y = 1.3 + Math.sin(t + s.ph) * 0.08; }
        if (s.kind === 'puff') { if (s.fade > 0) { s.fade = Math.max(0, s.fade - dt * 1.5); s.g.position.y = 1.0 + (1 - s.fade) * 1.5; s.g.scale.setScalar(Math.max(0.01, s.fade)); if (!s.fade) s.g.visible = false; } else if (!s.done) s.g.position.y = 1.0 + Math.sin(t * 1.3 + s.ph) * 0.06; }
        if (s.kind === 'bubble') s.icon3.position.y = 1.4 + Math.sin(t * 1.6 + s.ph) * 0.08;
        if (s.kind === 'hidden' && !s.done) { const d = Math.hypot(px - s.x, pz - s.z); s.icon3.material.opacity = Math.max(0, Math.min(1, (2.6 - d) / 1.2)) * (0.6 + Math.sin(t * 5 + s.ph) * 0.4); s.icon3.visible = s.icon3.material.opacity > 0.02; }
        if (s.kind === 'hidden' && s.done) s.icon3.visible = false;
        s.ring.material.opacity = s.done ? 0.9 : s.kind === 'hidden' ? 0 : 0.4 + Math.sin(t * 3 + s.ph) * 0.25;
        if (s.pop > 0) { s.pop = Math.max(0, s.pop - dt * 2); if (s.icon3) { const k = 1 + Math.sin(s.pop * Math.PI) * 0.35; s.icon3.scale.setScalar((s.kind === 'bubble' ? 0.7 : s.kind === 'post' ? 0.48 : 0.5) * k); } }
      });
    }
    function setIcon(s, ch) { if (s.icon3) { s.icon3.material.map = tex(ch); s.icon3.material.needsUpdate = true; } }
    return { list, update, setDone, setIcon };
  }
  root.WXSpots = { build };
})(window);
