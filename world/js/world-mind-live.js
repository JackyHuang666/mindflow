/*!
 * world-mind-live — 智慧村 1F 入口大廳「課程直播投影」（2027-01-02）
 *   待機且沒有人靠近：懸浮光球＋環繞字帶（不擋村名招牌）。走近 9 公尺內，或狀態是「直播中」：展開成弧形大螢幕＋左右資訊面板，兩面都看得到正字。
 *   內容：看板 live（world-board.js；GM 編輯、雲端同步）。影像網址（只收 https 或同網域）：
 *     YouTube → 投影顯示課程資訊，按「觀看直播」開啟播放視窗（瀏覽器不允許把 YouTube 畫面貼到 3D 物件上）
 *     mp4、webm、m3u8 → 影像直接放進投影（靜音；影片主機要允許跨網域 CORS；m3u8 只有 Safari／iPhone 能直接播），按「觀看直播」有聲音
 *     其他網址 → 按「觀看直播」開新分頁
 *   由 world-mind-inside.js 的 1F build 呼叫 A.live(k)；離開智慧村時跟著釋放，影片也停止下載。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld, A = NS && NS.mindInside; if (!A || !NS.Board) return;
  var PI = Math.PI, D = A.D, RC = 7, MW = 5.6, MH = 3.15, Y0 = 1.07, NEAR = 9, LEAVE = 11;      // 螢幕弧度半徑、主螢幕寬高、底緣離地高度、展開與收合距離

  /** 網址 → { k: yt|video|link, u } */
  function media(s) {
    var u; try { u = new URL(String(s || "").trim(), location.href); } catch (e) { return null; } if (!String(s || "").trim() || (u.protocol !== "https:" && u.origin !== location.origin)) return null;
    var h = u.hostname.replace(/^(www|m)\./, ""), id = h === "youtu.be" ? u.pathname.slice(1) : h === "youtube.com" ? u.searchParams.get("v") || (/^\/(?:live|embed|shorts)\/([\w-]+)/.exec(u.pathname) || [])[1] : null;
    if (id && /^[\w-]{6,20}$/.test(id)) return { k: "yt", u: "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1&playsinline=1&rel=0", web: u.href };
    return { k: /\.(mp4|webm|m3u8)$/i.test(u.pathname) ? "video" : "link", u: u.href, web: u.href };
  }
  /** 播放視窗（有聲音） */
  function watch(m, title) {
    if (!m) return; if (m.k === "link") { w.open(m.u, "_blank", "noopener"); return; }
    var W = w.__world, inp = W && W.input, box = document.createElement("div"), bar = document.createElement("div"), b = document.createElement("b"), x = document.createElement("button"), a = document.createElement("a"), v = document.createElement(m.k === "yt" ? "iframe" : "video");
    box.setAttribute("data-mfc-pass", ""); box.style.cssText = "position:fixed;inset:0;z-index:72;background:rgba(3,14,26,.94);display:flex;flex-direction:column;gap:10px;padding:max(10px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));box-sizing:border-box;color:#eafcff;font:16px/1.4 sans-serif";
    bar.style.cssText = "display:flex;gap:10px;align-items:center"; b.style.cssText = "flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"; b.textContent = "📺 " + title; x.textContent = "✕ 關閉"; a.textContent = "另開視窗"; a.href = m.web; a.target = "_blank"; a.rel = "noopener"; [x, a].forEach(function (e) { e.style.cssText = "min-height:44px;display:inline-flex;align-items:center;padding:0 14px;border-radius:10px;border:1px solid rgba(143,240,255,.5);background:rgba(90,210,240,.14);color:inherit;font-size:15px;text-decoration:none;cursor:pointer"; });
    v.style.cssText = "flex:1;min-height:0;width:100%;border:1px solid rgba(143,240,255,.4);border-radius:12px;background:#000;object-fit:contain"; if (m.k === "yt") { v.allow = "autoplay; fullscreen; picture-in-picture; encrypted-media"; v.allowFullscreen = true; v.referrerPolicy = "strict-origin-when-cross-origin"; } else { v.controls = v.autoplay = v.playsInline = true; } v.title = title; v.src = m.u;
    var esc = function (e) { if (e.code === "Escape") { e.stopPropagation(); shut(); } }, shut = function () { v.removeAttribute("src"); if (v.load) v.load(); box.remove(); w.removeEventListener("keydown", esc, true); if (inp) inp.enabled = true; }; x.onclick = shut; w.addEventListener("keydown", esc, true); ["pointerdown", "touchstart", "wheel"].forEach(function (n) { box.addEventListener(n, function (e) { e.stopPropagation(); }, { passive: true }); });
    bar.appendChild(b); bar.appendChild(a); bar.appendChild(x); box.appendChild(bar); box.appendChild(v); if (inp) inp.enabled = false; document.body.appendChild(box); x.focus();
  }

  A.live = function (k) {
    var T = k.T, c = k.c, low = k.low, V3 = T.Vector3, G = new T.Group(), F = k.F, id = "live", d = NS.Board.get(id), lin = c.low ? 0 : 1; G.name = "MindLive"; G.position.set(D.x, F, D.z); k.g.add(G);
    // ── 投影座：鑲在石盤中央，高 3 公分，可以直接走過 ──
    k.put("metal", new T.CylinderGeometry(1.06, 1.1, 0.04, k.sg(64, 40)), k.m4(D.x, F + 0.02, D.z), "#5d6b74"); k.put("glow", new T.RingGeometry(0.9, 0.95, k.sg(72, 48)).rotateX(-PI / 2), k.m4(D.x, F + 0.043, D.z), "#9df3ff"); k.put("glow", new T.RingGeometry(0.3, 0.33, k.sg(48, 32)).rotateX(-PI / 2), k.m4(D.x, F + 0.043, D.z), "#9df3ff"); for (var i = 0; i < 12; i++) k.put("glow", new T.BoxGeometry(0.02, 0.006, 0.26), k.m4(D.x + Math.cos(i * PI / 6) * 0.62, F + 0.043, D.z + Math.sin(i * PI / 6) * 0.62, PI / 2 - i * PI / 6), "#6fd6ea");
    var uT = { value: 0 }, uO = { value: 0 }, uL = { value: lin }, uA = { value: 0 }, HEAD = "uniform float uT,uO,uL,uA;vec4 fin(vec3 c,float a){if(uL>.5)c=pow(max(c,0.),vec3(2.2));return vec4(c,a);}float h1(float x){return fract(sin(x*91.7)*4373.5);}\n";
    var mat = function (vs, fs, u) { return new T.ShaderMaterial({ uniforms: Object.assign({ uT: uT, uO: uO, uL: uL, uA: uA }, u), transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false, vertexShader: vs, fragmentShader: HEAD + fs }); }, VS = "varying vec2 vU;varying vec3 vP;void main(){vU=uv;vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}";
    // ── 弧形螢幕：一個網格三片；aR＝這片在畫布上的左右範圍、aL＝片內座標、aS＝1 為側面板 ──
    var cv = document.createElement("canvas"); cv.width = low ? 1536 : 2560; cv.height = low ? 540 : 900; var tx = new T.CanvasTexture(cv); tx.anisotropy = 8; tx.generateMipmaps = false; tx.minFilter = T.LinearFilter;
    var P = [], U = [], Rg = [], Lo = [], Sd = [], Ix = [], TH = MW / RC / 2, arc = function (a0, a1, rr, y0, y1, u0, u1, s) { var n = low ? 14 : 24, o = P.length / 3; for (var j = 0; j <= n; j++) { var t = j / n, a = a0 + (a1 - a0) * t; [0, 1].forEach(function (v) { P.push(Math.sin(a) * rr, y0 + (y1 - y0) * v, RC - Math.cos(a) * rr - 1.3); U.push(u0 + (u1 - u0) * t, v); Rg.push(u0, u1); Lo.push(t, v); Sd.push(s); }); if (j < n) Ix.push(o + j * 2, o + j * 2 + 2, o + j * 2 + 1, o + j * 2 + 1, o + j * 2 + 2, o + j * 2 + 3); } };
    arc(-TH, TH, RC, Y0, Y0 + MH, 480 / 2560, 2080 / 2560, 0); var g0 = TH + 0.045, g1 = g0 + 1.68 / 6.6; arc(-g1, -g0, 6.6, Y0 + 0.14, Y0 + MH - 0.14, 0, 480 / 2560, 1); arc(g0, g1, 6.6, Y0 + 0.14, Y0 + MH - 0.14, 2080 / 2560, 1, 1);
    var ge = new T.BufferGeometry(), at = function (n, a, s) { ge.setAttribute(n, new T.Float32BufferAttribute(a, s)); }; at("position", P, 3); at("uv", U, 2); at("aR", Rg, 2); at("aL", Lo, 2); at("aS", Sd, 1); ge.setIndex(Ix);
    var uV = { value: null }, uN = { value: 0 }, scr = new T.Mesh(ge, mat("attribute vec2 aR,aL;attribute float aS;varying vec2 vU,vR,vL;varying float vS;void main(){vU=uv;vR=aR;vL=aL;vS=aS;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      "uniform sampler2D tA,tV;uniform float uN;varying vec2 vU,vR,vL;varying float vS;void main(){float o=vS>.5?smoothstep(.55,1.,uO):smoothstep(0.,.8,uO);vec2 l=vL,u=vU;if(!gl_FrontFacing){u.x=vR.x+vR.y-u.x;l.x=1.-l.x;}float e=abs(vL.x-.5)*2.;if(vS>.5)e=abs(vL.y-.5)*2.;if(e>o)discard;float g=(1.-o)*.03*sin(vL.y*40.+uT*30.);u.x=clamp(u.x+g*(vR.y-vR.x),vR.x+.001,vR.y-.001);" +
      "vec4 c=texture2D(tA,u);if(vS<.5&&uN>.5){vec3 v=texture2D(tV,l).rgb;c=vec4(mix(v,c.rgb,c.a),.98);}" +
      "if(vS<.5&&uN<.5){float x=vL.x,e1=smoothstep(.02,.3,x)*smoothstep(.98,.7,x),z=0.;for(int i=0;i<4;i++){float f=float(i),y=.175+e1*(.045*sin(x*(7.+f*2.3)+uT*(.8+f*.23)+f)+.022*sin(x*(17.+f*5.)-uT*(1.3-f*.2)));z+=exp(-abs(vL.y-y)*(260.-f*40.))*(.9-f*.16);}c.rgb+=vec3(.35,.95,1.)*z*e1*(1.-.6*smoothstep(.5,1.,max(c.r,c.b)));}" +
      "float s=.95+.05*sin(vL.y*560.),b=fract(uT*.11+vS*.4),w=exp(-pow((1.-vL.y-b)*14.,2.));c.rgb=c.rgb*s+vec3(.10,.42,.50)*w*.35;float d=min(min(vL.x,1.-vL.x)*(vS>.5?.55:1.78),min(vL.y,1.-vL.y));c.rgb+=vec3(.25,.85,1.)*(exp(-d*46.)*.7);float f=smoothstep(.07,0.,o-e)*step(.01,1.-uO);c.rgb=mix(c.rgb,vec3(.8,1.,1.),f);gl_FragColor=fin(c.rgb,max(c.a,f)*(.97+.03*sin(uT*17.)));}", { tA: { value: tx }, tV: uV, uN: uN })); scr.renderOrder = 7; G.add(scr);
    // ── 光束：投影座 → 螢幕底緣；光球狀態時是細光錐 ──
    (function () { var p = [], u = [], ix = [], n = low ? 20 : 36, j; for (j = 0; j <= n; j++) { var t = j / n, a = -TH + 2 * TH * t, x = (t - 0.5) * 1.5, z = Math.sqrt(Math.max(0, 0.72 - x * x)) * -0.4; p.push(x, 0.05, z, Math.sin(a) * RC, Y0, RC - Math.cos(a) * RC - 1.3); u.push(t, 0, t, 1); if (j < n) ix.push(j * 2, j * 2 + 2, j * 2 + 1, j * 2 + 1, j * 2 + 2, j * 2 + 3); } var e = new T.BufferGeometry(); e.setAttribute("position", new T.Float32BufferAttribute(p, 3)); e.setAttribute("uv", new T.Float32BufferAttribute(u, 2)); e.setIndex(ix);
      var m = new T.Mesh(e, mat(VS, "varying vec2 vU;varying vec3 vP;void main(){float r=0.;for(int i=0;i<3;i++){float f=float(i);r+=pow(.5+.5*sin(vU.x*(26.+f*17.)+uT*(.5+f*.37)*(mod(f,2.)*2.-1.)+f*2.),6.);}float a=(.10+.16*r)*pow(1.-vU.y,.7)+.10*exp(-(1.-vU.y)*9.);a*=smoothstep(0.,.12,vU.x)*smoothstep(1.,.88,vU.x)*smoothstep(.1,.7,uO);gl_FragColor=fin(vec3(.30,.86,1.),a);}")); m.renderOrder = 5; G.add(m);
      var k1 = new T.Mesh(new T.CylinderGeometry(0.95, 0.3, 2.1, low ? 24 : 40, 1, true), mat(VS, "varying vec2 vU;varying vec3 vP;void main(){float r=pow(.5+.5*sin(vU.x*75.4+uT*.8),5.);gl_FragColor=fin(vec3(.30,.84,1.),(.10+.20*r)*pow(1.-vU.y,1.3)*(1.-smoothstep(0.,.5,uO)));}")); k1.position.y = 1.1; k1.renderOrder = 5; G.add(k1); })();
    // ── 地面光環（石盤範圍）──
    var fl = new T.Mesh(new T.CircleGeometry(4.1, low ? 48 : 80), mat(VS, "varying vec2 vU;varying vec3 vP;float seg(float a,float n,float w){return step(fract(a*n),w);}void main(){float r=length(vP.xy),a=atan(vP.y,vP.x)/6.28318+.5,z=0.;z+=smoothstep(.02,.0,abs(r-3.75))*seg(a+uT*.010,12.,.62)*.8;z+=smoothstep(.05,.03,abs(r-3.45))*seg(a-uT*.016,72.,.35)*.55;z+=smoothstep(.016,.0,abs(r-2.45))*.5;z+=smoothstep(.06,.04,abs(r-2.25))*seg(a+uT*.03,3.,.2)*.9;z+=smoothstep(.02,.0,abs(r-1.32))*.7;float w=fract(uT*.22);z+=exp(-pow((r-1.1-w*2.7)*7.,2.))*(1.-w)*(.35+.35*uA);vec3 c=mix(vec3(.05,.60,.78),vec3(.95,.25,.38),uA*.55*smoothstep(.3,0.,abs(r-3.75)));gl_FragColor=fin(c,z*(.55+.35*uO));}")); fl.rotation.x = -PI / 2; fl.position.y = 0.045; fl.renderOrder = 2; G.add(fl);
    // ── 光球：線框球、光點、三道軌道環、環繞字帶；展開後縮小停在螢幕上方 ──
    var orb = new T.Group(), LM = function (col, op) { return new T.LineBasicMaterial({ color: new T.Color(col).convertSRGBToLinear(), transparent: true, opacity: op, depthWrite: false, toneMapped: false }); }, ico = new T.LineSegments(new T.WireframeGeometry(new T.IcosahedronGeometry(0.78, low ? 1 : 2)), LM("#22b4d8", 0.75)); orb.add(ico);
    var core = new T.Mesh(new T.SphereGeometry(0.6, 28, 20), mat("varying vec3 vN,vE;void main(){vec4 p=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vE=normalize(-p.xyz);gl_Position=projectionMatrix*p;}", "varying vec3 vN,vE;void main(){float f=1.-abs(dot(vN,vE)),w=.5+.5*sin(vN.y*16.-uT*2.4);gl_FragColor=fin(mix(vec3(.10,.55,.78),vec3(.72,.98,1.),f*f+w*.25),.30+.55*f+.12*w);}")); core.renderOrder = 6; orb.add(core);
    var rings = [[1.06, 0.4, 0.2], [1.2, -0.5, 1.3], [1.34, 1.2, 2.4]].map(function (q, n) { var r = new T.Mesh(new T.TorusGeometry(q[0], 0.012, 6, low ? 48 : 80, PI * 1.55), new T.MeshBasicMaterial({ color: new T.Color(n === 1 ? "#e7b75e" : "#27bfe2").convertSRGBToLinear(), transparent: true, opacity: 0.9, toneMapped: false })); r.rotation.set(q[1], q[2], 0); orb.add(r); return r; }); orb.position.y = 3.15; G.add(orb);
    var tc = document.createElement("canvas"); tc.width = 2048; tc.height = 96; var tt = new T.CanvasTexture(tc); tt.wrapS = T.RepeatWrapping; var tape = new T.Mesh(new T.CylinderGeometry(1.62, 1.62, 0.34, low ? 40 : 64, 1, true), mat(VS, "uniform sampler2D tA;varying vec2 vU;varying vec3 vP;void main(){vec2 u=vU;if(!gl_FrontFacing)discard;vec4 c=texture2D(tA,vec2(u.x+uT*.018,u.y));gl_FragColor=fin(c.rgb,c.a*(1.-smoothstep(0.,.45,uO)));}", { tA: { value: tt } })); tape.position.y = 3.15; tape.renderOrder = 8; G.add(tape);
    // ── 上升光點 ──
    var np = low ? 36 : 90, pp = [], ps = []; for (i = 0; i < np; i++) { var a = i * 2.4, q = 0.3 + 3.1 * Math.sqrt((i * 0.618) % 1); pp.push(Math.cos(a) * q, 0, Math.sin(a) * q); ps.push((i * 0.377) % 1, 0.5 + (i * 0.71) % 1 * 0.8); } var pg = new T.BufferGeometry(); pg.setAttribute("position", new T.Float32BufferAttribute(pp, 3)); pg.setAttribute("aQ", new T.Float32BufferAttribute(ps, 2)); pg.boundingSphere = new T.Sphere(new V3(0, 2.5, 0), 5);
    var pm = mat("attribute vec2 aQ;uniform float uT,uS;varying float vF;void main(){float f=fract(aQ.x+uT*.05*aQ.y);vec3 p=position;p.y=.05+f*5.2;p.x+=sin(uT*.4+aQ.x*20.)*.12;vF=sin(f*3.1416);vec4 e=modelViewMatrix*vec4(p,1.);gl_PointSize=uS*aQ.y/max(.5,-e.z);gl_Position=projectionMatrix*e;}", "varying float vF;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=fin(vec3(.45,.93,1.),smoothstep(1.,.1,r)*vF*.8);}", { uS: { value: low ? 26 : 34 } }); var pt = new T.Points(pg, pm); pt.renderOrder = 6; G.add(pt); k.glows.push([new V3(D.x, F + 0.25, D.z), 2.6, 0.12]);

    // ── 內容與影片 ──
    var on = false, m = null, v = null, vt = null, vOk = false, last = 0, tape0 = "";
    function paint() {
      NS.Board.draw(id, cv, d, vOk ? "video" : true); tx.needsUpdate = true; var s = (on ? "● 直播中　" + d.now.rows[0][1] : d.head.title + "　走近看課程"), g = tc.getContext("2d"), j; if (s === tape0) return; tape0 = s;
      g.clearRect(0, 0, 2048, 96); g.fillStyle = "rgba(4,34,52,.78)"; g.fillRect(0, 8, 2048, 80); g.fillStyle = on ? "#ff5570" : "#7feaff"; g.fillRect(0, 6, 2048, 4); g.fillRect(0, 86, 2048, 4); g.textAlign = "center"; g.textBaseline = "middle"; for (j = 0; j < 2; j++) { var z = 50; do { g.font = "800 " + z + "px sans-serif"; z -= 2; } while (g.measureText(s).width > 940 && z > 20); g.fillStyle = "#f2fdff"; g.fillText(s, 512 + j * 1024, 50); } tt.needsUpdate = true;
    }
    function drop() { if (v) { v.pause(); v.removeAttribute("src"); v.load(); v = null; } if (vt) { vt.dispose(); vt = null; } vOk = false; uN.value = 0; uV.value = null; }
    function load() { on = d.now.rows[0][0] === "直播中"; m = media(d.info.url); drop(); uA.value = on ? 1 : 0;
      if (on && m && m.k === "video") { v = document.createElement("video"); v.crossOrigin = "anonymous"; v.muted = v.loop = v.playsInline = true; v.setAttribute("playsinline", ""); v.setAttribute("muted", ""); v.preload = "auto"; var v0 = v; v.addEventListener("playing", function () { if (v !== v0 || vOk) return; vt = new T.VideoTexture(v); vt.minFilter = vt.magFilter = T.LinearFilter; vt.generateMipmaps = false; uV.value = vt; uN.value = 1; vOk = true; paint(); }); v.addEventListener("error", function () { if (v === v0) { drop(); paint(); } }); v.src = m.u; }
      paint(); tip(); }
    var p = k.wp(D.x, D.z + 2.6), ep = { x: p[0], z: p[1], y: k.o.y + F, r: 4.2, name: "課程直播投影" };
    function tip() { var can = on && m; ep.sub = can ? d.now.rows[0][1] : NS.Board.isGM ? "GM 可以修改課程、狀態與影像網址" : "實體課程線上同步"; ep.btn = can ? "📺 觀看直播" : NS.Board.isGM ? "✏️ 編輯" : "📋 課程表"; }
    ep.act = function () { if (on && m) watch(m, d.now.rows[0][1]); else if (NS.Board.isGM) NS.Board.edit(id); else NS.Board.view(id, c); }; (c.interacts || (c.interacts = [])).push(ep);
    NS.Board.onChange(id, function (n) { if (!G.parent || !alive()) return; d = n; load(); });
    function alive() { var q = k.g; while (q.parent) q = q.parent; return !!q.isScene; }
    var wp = k.wp(D.x, D.z), open = false, lt = 0, tm = w.setInterval(function () { if (Date.now() - last > 1500 && v && !v.paused) v.pause(); if (!alive()) { drop(); w.clearInterval(tm); } }, 1000); load();
    c.anims.push(function (t) {
      var W = w.__world, P = W && W.player && W.player.controller && W.player.controller.pos, dt = Math.min(0.1, Math.max(0, t - lt)); lt = t; uT.value = t % 3600; last = Date.now(); var q = P ? Math.hypot(P.x - wp[0], P.z - wp[1]) : 99, up = P && Math.abs(P.y - k.o.y - F) < 9; open = on || (up && q < (open ? LEAVE : NEAR));
      uO.value += ((open ? 1 : 0) - uO.value) * (1 - Math.exp(-dt * 3.2)); if (Math.abs((open ? 1 : 0) - uO.value) < 0.004) uO.value = open ? 1 : 0; var o = uO.value; scr.visible = o > 0.01; tape.visible = o < 0.5; var s = 1 - 0.74 * o; orb.scale.setScalar(s); orb.position.y = 3.15 + 1.5 * o + Math.sin(t * 0.9) * 0.05; orb.position.z = -1.3 * o; ico.rotation.y = t * 0.25; ico.rotation.x = t * 0.11; rings.forEach(function (r, n) { r.rotation.z = t * (0.5 + n * 0.22) * (n % 2 ? -1 : 1); });
      if (v && v.paused && up && q < 30) { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); }
    });
    A.liveDbg = { G: G, uO: uO };
  };
  A.liveMedia = media;
})(window);
