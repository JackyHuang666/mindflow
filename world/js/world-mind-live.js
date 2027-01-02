/*!
 * world-mind-live — 智慧村 1F 入口大廳「課程直播投影」（2027-01-02）
 *   平時收起：懸浮光球＋環繞字帶（不擋村名招牌，也不載入影片）。玩家走近按「打開布幕」才展開成大螢幕＋左右資訊面板；選單可以收起，離開 22 公尺自動收起。每位玩家各自開關。
 *   內容：看板 live（world-board.js；GM 編輯、雲端同步）：直播連結、Zoom 互動連結、預錄影片清單。只要貼公開連結（https），由下面的 PROV 判斷平台。
 *     網頁播放器（YouTube 等）：播放器墊在 3D 畫布後面，布幕平面挖空露出來（c.holo，world.js 每格畫完呼叫）；角色走過去仍會擋在前面。預設靜音，按「開聲音」才有聲音。
 *     影片檔（mp4、webm、m3u8）：直接當貼圖。Zoom：官方不允許把會議連結嵌進網頁，布幕顯示「加入 Zoom」；要讓畫面上布幕，請在 Zoom 開「直播到 YouTube」再貼 YouTube 連結。
 *   ★ 加新平台：在 PROV 加一筆 { id, name, test(網址, 網域) → { embed, sound, loop… } }，其他地方不用改。
 *   五間會館（教室）各有一座，內容各自獨立（看板 live-body、live-emo、live-calm、live-inner、live-mindful）：平時是主牆旁的小光球，打開時布幕懸在主牆前。加教室：ROOM 加一筆＋world-board.js 的 LVROOM 加一筆，在那間的 build 呼叫 A.live(k, 名稱)。
 *   記憶體：收起時沒有布幕貼圖與播放器，打開才建立，收好就釋放；同時只會有一座打開。
 *   由 world-mind-inside.js 的 1F build 呼叫 A.live(k)（大廳）；離開智慧村時跟著釋放，影片也停止下載。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld, A = NS && NS.mindInside; if (!A || !NS.Board) return;
  var PI = Math.PI, RC = 7, MW = 5.6, MH = 3.15, Y0 = 1.07;      // 螢幕弧度半徑、主螢幕寬高、底緣離地高度

  var qs = function (o) { return Object.keys(o).filter(function (k) { return o[k] != null && o[k] !== ""; }).map(function (k) { return k + "=" + encodeURIComponent(o[k]); }).join("&"); }, IDR = /^[\w-]{6,64}$/;
  /** 平台清單：test(u 網址物件, h 去掉 www/m 的網域) 認得就回傳物件：
   *   embed(聲音, 循環) → 播放器網址（布幕與放大觀看共用）；say(指令) → 不重新載入就能開關聲音的訊息；join＝只能另外加入（Zoom）；file＝影片檔；win＝播放器要先點一下，只能放大觀看 */
  var PROV = [
    { id: "youtube", name: "YouTube", test: function (u, h) {
      if (!/^(youtube\.com|youtube-nocookie\.com|music\.youtube\.com|youtu\.be)$/.test(h)) return null;
      var q = u.searchParams, p = u.pathname, v = h === "youtu.be" ? p.slice(1) : q.get("v") || (/^\/(?:live|embed|shorts|v)\/([\w-]+)/.exec(p) || [])[1], l = q.get("list"), ch = (/^\/channel\/(UC[\w-]+)/.exec(p) || [])[1], t = /^(?:(\d+)m)?(\d+)s?$/.exec(q.get("t") || q.get("start") || ""); if (v === "live_stream") { ch = q.get("channel"); v = null; } if (!IDR.test(v || "")) v = null; if (!IDR.test(l || "")) l = null; if (!v && !l && !ch) return null;
      return { embed: function (snd, loop) { return "https://www.youtube.com/embed/" + (v || (ch ? "live_stream" : "videoseries")) + "?" + qs({ channel: v ? null : ch, list: l, playlist: loop && v && !l ? v : null, loop: loop ? 1 : null, start: t ? (+t[1] || 0) * 60 + +t[2] : null, autoplay: 1, mute: snd ? 0 : 1, playsinline: 1, rel: 0, enablejsapi: 1, origin: location.origin }); },
        say: function (snd) { return [{ event: "command", func: snd ? "unMute" : "mute", args: [] }].concat(snd ? [{ event: "command", func: "setVolume", args: [100] }, { event: "command", func: "playVideo", args: [] }] : []).map(function (m) { return JSON.stringify(m); }); }, hello: JSON.stringify({ event: "listening", id: 1, channel: "widget" }) }; } },
    { id: "zoom", name: "Zoom", test: function (u, h) { return /(^|\.)zoom\.(us|com)$/.test(h) && /^\/(j|w|s|my|wc)\//.test(u.pathname) ? { join: true } : null; } },
    { id: "meet", name: "線上會議", test: function (u, h) { return /^(meet\.google\.com|teams\.microsoft\.com|teams\.live\.com)$/.test(h) || /\.webex\.com$/.test(h) ? { join: true } : null; } },
    { id: "vimeo", name: "Vimeo", test: function (u, h) { var m = /^(?:vimeo\.com\/(?:.*\/)?|player\.vimeo\.com\/video\/)(\d+)(?:\/(\w+))?/.exec(h + u.pathname); return m && { embed: function (snd, loop) { return "https://player.vimeo.com/video/" + m[1] + "?" + qs({ h: m[2] || u.searchParams.get("h"), autoplay: 1, muted: snd ? 0 : 1, loop: loop ? 1 : 0, playsinline: 1 }); } }; } },
    { id: "twitch", name: "Twitch", test: function (u, h) { if (h !== "twitch.tv") return null; var v = /^\/videos\/(\d+)/.exec(u.pathname), c = /^\/(\w{3,30})\/?$/.exec(u.pathname); return v || c ? { embed: function (snd) { return "https://player.twitch.tv/?" + qs({ video: v && "v" + v[1], channel: v ? null : c[1], parent: location.hostname, muted: snd ? "false" : "true", autoplay: "true" }); } } : null; } },
    { id: "facebook", name: "Facebook", test: function (u, h) { return /^(facebook\.com|fb\.watch)$/.test(h) && /video|watch|live|reel/.test(u.href) ? { embed: function (snd) { return "https://www.facebook.com/plugins/video.php?" + qs({ href: u.href, show_text: "false", autoplay: "true", mute: snd ? 0 : 1 }); } } : null; } },
    { id: "drive", name: "Google 雲端硬碟", test: function (u, h) { var m = h === "drive.google.com" && /^\/file\/d\/([\w-]+)/.exec(u.pathname); return m ? { win: true, embed: function () { return "https://drive.google.com/file/d/" + m[1] + "/preview"; } } : null; } },
    { id: "file", name: "影片檔", test: function (u) { return /\.(mp4|webm|m3u8)$/i.test(u.pathname) ? { file: true } : null; } }
  ];
  /** 公開連結 → { id, name, u, embed|file|join|win }；認不得的平台＝另開分頁；不是 https（或同網域）＝null */
  function media(s) {
    s = String(s || "").trim(); if (!s) return null; var u; try { u = new URL(s, location.href); } catch (e) { return null; } if (u.protocol !== "https:" && u.origin !== location.origin) return null;
    var h = u.hostname.replace(/^(www|m)\./, ""), i, r; for (i = 0; i < PROV.length; i++) { r = PROV[i].test(u, h); if (r) { r.id = PROV[i].id; r.name = PROV[i].name; r.u = u.href; return r; } } return { id: "link", name: "連結", u: u.href, join: true };
  }
  var BTN = "min-height:44px;display:inline-flex;align-items:center;padding:0 14px;border-radius:10px;border:1px solid rgba(143,240,255,.5);background:rgba(90,210,240,.14);color:inherit;font:600 15px/1.3 sans-serif;text-align:left;text-decoration:none;cursor:pointer", ALLOW = "autoplay; fullscreen; picture-in-picture; encrypted-media";
  function el(t, p, css, txt) { var e = document.createElement(t); if (css) e.style.cssText = css; if (txt != null) e.textContent = txt; if (p) p.appendChild(e); return e; }
  function frameOf(m, snd, loop) { var f = document.createElement("iframe"); f.allow = ALLOW; f.allowFullscreen = true; f.referrerPolicy = "strict-origin-when-cross-origin"; f.src = m.embed(snd, loop); return f; }
  /** 全畫面視窗的外框：Esc、關閉鈕、擋住遊戲操作；回傳 { box, bar, shut } */
  var SHT = [];      // 疊在一起的視窗：Esc 只關最上面那個，全部關掉才恢復操作
  function sheet(css, onShut) {
    var W = w.__world, inp = W && W.input, box = el("div", null, "position:fixed;inset:0;z-index:72;box-sizing:border-box;color:#eafcff;font:16px/1.4 sans-serif;padding:max(10px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));" + css), esc = function (e) { if (e.code === "Escape" && SHT[SHT.length - 1] === box) { e.stopImmediatePropagation(); shut(); } }, shut = function () { if (!box.parentNode) return; box.remove(); SHT.splice(SHT.indexOf(box), 1); w.removeEventListener("keydown", esc, true); if (inp && !SHT.length) inp.enabled = true; if (onShut) onShut(); };
    box.setAttribute("data-mfc-pass", ""); w.addEventListener("keydown", esc, true); ["pointerdown", "touchstart", "wheel"].forEach(function (n) { box.addEventListener(n, function (e) { e.stopPropagation(); }, { passive: true }); }); if (inp) inp.enabled = false; document.body.appendChild(box); SHT.push(box); return { box: box, shut: shut };
  }
  function openTab(m) { w.open(m.u, "_blank", "noopener"); }
  /** 放大觀看（有聲音） */
  function watch(m, title, done) {
    if (m.join) { openTab(m); return; }
    var v = m.file ? document.createElement("video") : frameOf(m, true, false), S = sheet("background:rgba(3,14,26,.94);display:flex;flex-direction:column;gap:10px", function () { if (m.file) { v.removeAttribute("src"); v.load(); } if (done) done(); }), bar = el("div", S.box, "display:flex;gap:10px;align-items:center"), a, x;
    el("b", bar, "flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap", "📺 " + title); a = el("a", bar, BTN, "另開視窗"); a.href = m.u; a.target = "_blank"; a.rel = "noopener"; x = el("button", bar, BTN, "✕ 關閉"); x.onclick = S.shut;
    v.style.cssText = "flex:1;min-height:0;width:100%;border:1px solid rgba(143,240,255,.4);border-radius:12px;background:#000;object-fit:contain"; v.title = title; if (m.file) { v.controls = v.autoplay = v.playsInline = true; v.src = m.u; } S.box.appendChild(v); x.focus();
  }

  /** 教室：q＝會館圓、mn＝主牆方向、dist＝布幕離圓心、s＝大小（1＝寬 5.6 公尺）、y＝布幕底緣離地、ox＝收起時光球往左右偏多少 */
  var ROOM = {
    "live-body": function () { return { q: A.B, mn: 180, dist: 3.9, s: 0.95, y: 1.4, ox: -3.9 }; }, "live-emo": function () { return { q: A.E, mn: 0, dist: 3.9, s: 0.95, y: 1.4, ox: -3.9 }; },
    "live-calm": function () { return { q: A.M3, mn: 270, dist: 5.2, s: 1.1, y: 1.6, ox: -4.3 }; }, "live-inner": function () { return { q: A.side["3I"], mn: 180, dist: 3.9, s: 0.95, y: 1.4, ox: -3.9 }; }, "live-mindful": function () { return { q: A.side["3M"], mn: 0, dist: 3.9, s: 0.95, y: 1.6, ox: -3.9 }; }
  };
  A.live = function (k, id) {
    var RM = ROOM[id] && ROOM[id](), D = RM ? { x: RM.q.x, z: RM.q.z } : A.D; if (!RM) id = "live";
    var T = k.T, c = k.c, low = k.low, V3 = T.Vector3, G = new T.Group(), F = k.F, i, d = NS.Board.get(id), lin = c.low ? 0 : 1; G.name = "MindLive"; if (RM) { var m0 = RM.mn * PI / 180; G.position.set(D.x + Math.cos(m0) * RM.dist, F + RM.y - Y0 * RM.s, D.z + Math.sin(m0) * RM.dist); G.rotation.y = Math.atan2(-Math.cos(m0), -Math.sin(m0)); G.scale.setScalar(RM.s); } else G.position.set(D.x, F, D.z); k.g.add(G);
    // ── 投影座：鑲在石盤中央，高 3 公分，可以直接走過 ──
    if (!RM) { k.put("metal", new T.CylinderGeometry(1.06, 1.1, 0.04, k.sg(64, 40)), k.m4(D.x, F + 0.02, D.z), "#5d6b74"); k.put("glow", new T.RingGeometry(0.9, 0.95, k.sg(72, 48)).rotateX(-PI / 2), k.m4(D.x, F + 0.043, D.z), "#9df3ff"); k.put("glow", new T.RingGeometry(0.3, 0.33, k.sg(48, 32)).rotateX(-PI / 2), k.m4(D.x, F + 0.043, D.z), "#9df3ff"); for (i = 0; i < 12; i++) k.put("glow", new T.BoxGeometry(0.02, 0.006, 0.26), k.m4(D.x + Math.cos(i * PI / 6) * 0.62, F + 0.043, D.z + Math.sin(i * PI / 6) * 0.62, PI / 2 - i * PI / 6), "#6fd6ea"); }
    var uT = { value: 0 }, uO = { value: 0 }, uL = { value: lin }, uA = { value: 0 }, uF = { value: 0 }, ZF = -0.35, HEAD = "uniform float uT,uO,uL,uA;vec4 fin(vec3 c,float a){if(uL>.5)c=pow(max(c,0.),vec3(2.2));return vec4(c,a);}float h1(float x){return fract(sin(x*91.7)*4373.5);}\n";
    var mat = function (vs, fs, u) { return new T.ShaderMaterial({ uniforms: Object.assign({ uT: uT, uO: uO, uL: uL, uA: uA }, u), transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false, vertexShader: vs, fragmentShader: HEAD + fs }); }, VS = "varying vec2 vU;varying vec3 vP;void main(){vU=uv;vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}";
    // ── 弧形螢幕：一個網格三片；aR＝這片在畫布上的左右範圍、aL＝片內座標、aS＝1 為側面板 ──
    var cv = null, tx = null, uTx = { value: null }, alloc = function () { if (cv) return; cv = document.createElement("canvas"); cv.width = low ? 1536 : 2560; cv.height = low ? 540 : 900; tx = new T.CanvasTexture(cv); tx.anisotropy = 8; tx.generateMipmaps = false; tx.minFilter = T.LinearFilter; uTx.value = tx; }, free = function () { if (!cv) return; tx.dispose(); cv.width = cv.height = 1; cv = tx = uTx.value = null; };      // 打開才建立，收好就釋放
    var P = [], U = [], Rg = [], Lo = [], Sd = [], Ix = [], TH = MW / RC / 2, arc = function (a0, a1, rr, y0, y1, u0, u1, s) { var n = low ? 14 : 24, o = P.length / 3; for (var j = 0; j <= n; j++) { var t = j / n, a = a0 + (a1 - a0) * t; [0, 1].forEach(function (v) { P.push(Math.sin(a) * rr, y0 + (y1 - y0) * v, RC - Math.cos(a) * rr - 1.3); U.push(u0 + (u1 - u0) * t, v); Rg.push(u0, u1); Lo.push(t, v); Sd.push(s); }); if (j < n) Ix.push(o + j * 2, o + j * 2 + 2, o + j * 2 + 1, o + j * 2 + 1, o + j * 2 + 2, o + j * 2 + 3); } };
    arc(-TH, TH, RC, Y0, Y0 + MH, 480 / 2560, 2080 / 2560, 0); var g0 = TH + 0.045, g1 = g0 + 1.68 / 6.6; arc(-g1, -g0, 6.6, Y0 + 0.14, Y0 + MH - 0.14, 0, 480 / 2560, 1); arc(g0, g1, 6.6, Y0 + 0.14, Y0 + MH - 0.14, 2080 / 2560, 1, 1);
    var ge = new T.BufferGeometry(), at = function (n, a, s) { ge.setAttribute(n, new T.Float32BufferAttribute(a, s)); }; at("position", P, 3); at("uv", U, 2); at("aR", Rg, 2); at("aL", Lo, 2); at("aS", Sd, 1); ge.setIndex(Ix);
    var uV = { value: null }, uN = { value: 0 }, scr = new T.Mesh(ge, mat("attribute vec2 aR,aL;attribute float aS;uniform float uF;varying vec2 vU,vR,vL;varying float vS;void main(){vU=uv;vR=aR;vL=aL;vS=aS;vec3 p=position;if(aS<.5)p=mix(p,vec3((aL.x-.5)*" + MW.toFixed(2) + ",p.y," + ZF.toFixed(2) + "),uF);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}",
      "uniform sampler2D tA,tV;uniform float uN;varying vec2 vU,vR,vL;varying float vS;void main(){float o=vS>.5?smoothstep(.55,1.,uO):smoothstep(0.,.8,uO);vec2 l=vL,u=vU;if(!gl_FrontFacing){u.x=vR.x+vR.y-u.x;l.x=1.-l.x;}float e=abs(vL.x-.5)*2.;if(vS>.5)e=abs(vL.y-.5)*2.;if(e>o)discard;float g=(1.-o)*.03*sin(vL.y*40.+uT*30.);u.x=clamp(u.x+g*(vR.y-vR.x),vR.x+.001,vR.y-.001);" +
      "vec4 c=texture2D(tA,u);if(vS<.5&&uN>.5){vec3 v=texture2D(tV,l).rgb;c=vec4(mix(v,c.rgb,c.a),.98);}" +
      "if(vS<.5&&uN<.5){float x=vL.x,e1=smoothstep(.02,.3,x)*smoothstep(.98,.7,x),z=0.;for(int i=0;i<4;i++){float f=float(i),y=.175+e1*(.045*sin(x*(7.+f*2.3)+uT*(.8+f*.23)+f)+.022*sin(x*(17.+f*5.)-uT*(1.3-f*.2)));z+=exp(-abs(vL.y-y)*(260.-f*40.))*(.9-f*.16);}c.rgb+=vec3(.35,.95,1.)*z*e1*(1.-.6*smoothstep(.5,1.,max(c.r,c.b)));}" +
      "float s=.95+.05*sin(vL.y*560.),b=fract(uT*.11+vS*.4),w=exp(-pow((1.-vL.y-b)*14.,2.));c.rgb=c.rgb*s+vec3(.10,.42,.50)*w*.35;float d=min(min(vL.x,1.-vL.x)*(vS>.5?.55:1.78),min(vL.y,1.-vL.y));c.rgb+=vec3(.25,.85,1.)*(exp(-d*46.)*.7);float f=smoothstep(.07,0.,o-e)*step(.01,1.-uO);c.rgb=mix(c.rgb,vec3(.8,1.,1.),f);gl_FragColor=fin(c.rgb,max(c.a,f)*(.97+.03*sin(uT*17.)));}", { tA: uTx, tV: uV, uN: uN, uF: uF })); scr.frustumCulled = false; scr.renderOrder = 7; G.add(scr);
    var beam = null;
    // ── 光束：投影座 → 螢幕底緣；光球狀態時是細光錐 ──
    (function () { var p = [], u = [], ix = [], n = low ? 20 : 36, j; for (j = 0; j <= n; j++) { var t = j / n, a = -TH + 2 * TH * t, x = (t - 0.5) * (RM ? 0.3 : 1.5), z = RM ? -1.3 : Math.sqrt(Math.max(0, 0.72 - x * x)) * -0.4; p.push(x, RM ? Y0 + MH + 0.52 : 0.05, z, Math.sin(a) * RC, RM ? Y0 + MH : Y0, RC - Math.cos(a) * RC - 1.3); u.push(t, 0, t, 1); if (j < n) ix.push(j * 2, j * 2 + 2, j * 2 + 1, j * 2 + 1, j * 2 + 2, j * 2 + 3); } var e = new T.BufferGeometry(); e.setAttribute("position", new T.Float32BufferAttribute(p, 3)); e.setAttribute("uv", new T.Float32BufferAttribute(u, 2)); e.setIndex(ix);
      var m = new T.Mesh(e, mat(VS, "varying vec2 vU;varying vec3 vP;void main(){float r=0.;for(int i=0;i<3;i++){float f=float(i);r+=pow(.5+.5*sin(vU.x*(26.+f*17.)+uT*(.5+f*.37)*(mod(f,2.)*2.-1.)+f*2.),6.);}float a=(.10+.16*r)*pow(1.-vU.y,.7)+.10*exp(-(1.-vU.y)*9.);a*=smoothstep(0.,.12,vU.x)*smoothstep(1.,.88,vU.x)*smoothstep(.1,.7,uO);gl_FragColor=fin(vec3(.30,.86,1.),a);}")); m.renderOrder = 5; G.add(m); beam = m; if (RM) return;
      var k1 = new T.Mesh(new T.CylinderGeometry(0.95, 0.3, 2.1, low ? 24 : 40, 1, true), mat(VS, "varying vec2 vU;varying vec3 vP;void main(){float r=pow(.5+.5*sin(vU.x*75.4+uT*.8),5.);gl_FragColor=fin(vec3(.30,.84,1.),(.10+.20*r)*pow(1.-vU.y,1.3)*(1.-smoothstep(0.,.5,uO)));}")); k1.position.y = 1.1; k1.renderOrder = 5; G.add(k1); })();
    // ── 地面光環（石盤範圍）──
    var fl = new T.Mesh(new T.CircleGeometry(4.1, low ? 48 : 80), mat(VS, "varying vec2 vU;varying vec3 vP;float seg(float a,float n,float w){return step(fract(a*n),w);}void main(){float r=length(vP.xy),a=atan(vP.y,vP.x)/6.28318+.5,z=0.;z+=smoothstep(.02,.0,abs(r-3.75))*seg(a+uT*.010,12.,.62)*.8;z+=smoothstep(.05,.03,abs(r-3.45))*seg(a-uT*.016,72.,.35)*.55;z+=smoothstep(.016,.0,abs(r-2.45))*.5;z+=smoothstep(.06,.04,abs(r-2.25))*seg(a+uT*.03,3.,.2)*.9;z+=smoothstep(.02,.0,abs(r-1.32))*.7;float w=fract(uT*.22);z+=exp(-pow((r-1.1-w*2.7)*7.,2.))*(1.-w)*(.35+.35*uA);vec3 c=mix(vec3(.05,.60,.78),vec3(.95,.25,.38),uA*.55*smoothstep(.3,0.,abs(r-3.75)));gl_FragColor=fin(c,z*(.55+.35*uO));}")); fl.rotation.x = -PI / 2; fl.position.y = 0.045; fl.renderOrder = 2; if (!RM) G.add(fl);
    // ── 光球：線框球、光點、三道軌道環、環繞字帶；展開後縮小停在螢幕上方 ──
    var orb = new T.Group(), LM = function (col, op) { return new T.LineBasicMaterial({ color: new T.Color(col).convertSRGBToLinear(), transparent: true, opacity: op, depthWrite: false, toneMapped: false }); }, ico = new T.LineSegments(new T.WireframeGeometry(new T.IcosahedronGeometry(0.78, low ? 1 : 2)), LM("#22b4d8", 0.75)); orb.add(ico);
    var core = new T.Mesh(new T.SphereGeometry(0.6, 28, 20), mat("varying vec3 vN,vE;void main(){vec4 p=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vE=normalize(-p.xyz);gl_Position=projectionMatrix*p;}", "varying vec3 vN,vE;void main(){float f=1.-abs(dot(vN,vE)),w=.5+.5*sin(vN.y*16.-uT*2.4);gl_FragColor=fin(mix(vec3(.10,.55,.78),vec3(.72,.98,1.),f*f+w*.25),.30+.55*f+.12*w);}")); core.renderOrder = 6; orb.add(core);
    var rings = [[1.06, 0.4, 0.2], [1.2, -0.5, 1.3], [1.34, 1.2, 2.4]].map(function (q, n) { var r = new T.Mesh(new T.TorusGeometry(q[0], 0.012, 6, low ? 48 : 80, PI * 1.55), new T.MeshBasicMaterial({ color: new T.Color(n === 1 ? "#e7b75e" : "#27bfe2").convertSRGBToLinear(), transparent: true, opacity: 0.9, toneMapped: false })); r.rotation.set(q[1], q[2], 0); orb.add(r); return r; }); orb.position.y = 3.15; G.add(orb);
    var tc = document.createElement("canvas"); tc.width = 2048; tc.height = 96; var tt = new T.CanvasTexture(tc); tt.wrapS = T.RepeatWrapping; var tape = new T.Mesh(new T.CylinderGeometry(1.62, 1.62, 0.34, low ? 40 : 64, 1, true), mat(VS, "uniform sampler2D tA;varying vec2 vU;varying vec3 vP;void main(){vec2 u=vU;if(!gl_FrontFacing)discard;vec4 c=texture2D(tA,vec2(u.x+uT*.018,u.y));gl_FragColor=fin(c.rgb,c.a*(1.-smoothstep(0.,.45,uO)));}", { tA: { value: tt } })); tape.position.y = 3.15; tape.renderOrder = 8; G.add(tape);
    // ── 上升光點 ──
    var np = low ? 36 : 90, pp = [], ps = []; for (i = 0; i < np; i++) { var a = i * 2.4, q = 0.3 + 3.1 * Math.sqrt((i * 0.618) % 1); pp.push(Math.cos(a) * q, 0, Math.sin(a) * q); ps.push((i * 0.377) % 1, 0.5 + (i * 0.71) % 1 * 0.8); } var pg = new T.BufferGeometry(); pg.setAttribute("position", new T.Float32BufferAttribute(pp, 3)); pg.setAttribute("aQ", new T.Float32BufferAttribute(ps, 2)); pg.boundingSphere = new T.Sphere(new V3(0, 2.5, 0), 5);
    var pm = mat("attribute vec2 aQ;uniform float uT,uS;varying float vF;void main(){float f=fract(aQ.x+uT*.05*aQ.y);vec3 p=position;p.y=.05+f*5.2;p.x+=sin(uT*.4+aQ.x*20.)*.12;vF=sin(f*3.1416);vec4 e=modelViewMatrix*vec4(p,1.);gl_PointSize=uS*aQ.y/max(.5,-e.z);gl_Position=projectionMatrix*e;}", "varying float vF;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=fin(vec3(.45,.93,1.),smoothstep(1.,.1,r)*vF*.8);}", { uS: { value: low ? 26 : 34 } }); var pt = new T.Points(pg, pm); pt.renderOrder = 6; if (RM) { pg.dispose(); fl.geometry.dispose(); } else G.add(pt), k.glows.push([new V3(D.x, F + 0.25, D.z), 2.6, 0.12]);

    // ── 內容：布幕現在放什麼 ──
    var cur = null, v = null, vt = null, vOk = false, last = 0, tape0 = "", pick = -1, snd = false, web = null, hold = false, near = false, want = false, err = "";      // cur＝{ m, t 標題, live }；pick＝玩家自己點播第幾部（-1＝跟著 GM 的設定）
    var st = function () { return d.now.rows[0][0]; }, vids = function () { return d.vids.rows.map(function (r) { return { m: media(r[1]), t: r[0] || "課程影片" }; }).filter(function (q) { return q.m; }); };
    function paint() {
      var live = st() === "直播中", D2 = Object.assign({}, d); if (cur && !cur.live) D2.vt = cur.t; if (pick >= 0) D2.now = { rows: [["播放影片", d.now.rows[0][1], ""]] }; D2.msg = err || (cur && cur.m.join ? "走近按「加入 " + cur.m.name + "」" : cur && cur.m.win ? "走近按「放大觀看」" : "");
      if (cv) NS.Board.draw(id, cv, D2, vOk ? "video" : web && web.ok ? "frame" : true), tx.needsUpdate = true; var s = pick < 0 && live ? "● 直播中　" + d.now.rows[0][1] : cur && !cur.live ? "▶ " + cur.t : d.head.title + "　走近打開布幕", g = tc.getContext("2d"), j; if (s === tape0) return; tape0 = s;
      g.clearRect(0, 0, 2048, 96); g.fillStyle = "rgba(4,34,52,.78)"; g.fillRect(0, 8, 2048, 80); g.fillStyle = live ? "#ff5570" : "#7feaff"; g.fillRect(0, 6, 2048, 4); g.fillRect(0, 86, 2048, 4); g.textAlign = "center"; g.textBaseline = "middle"; for (j = 0; j < 2; j++) { var z = 50; do { g.font = "800 " + z + "px sans-serif"; z -= 2; } while (g.measureText(s).width > 940 && z > 20); g.fillStyle = "#f2fdff"; g.fillText(s, 512 + j * 1024, 50); } tt.needsUpdate = true;
    }
    function drop() { if (v) { v.pause(); v.removeAttribute("src"); v.load(); v = null; } if (vt) { vt.dispose(); vt = null; } vOk = false; uN.value = 0; uV.value = null; unframe(); }
    function choose() {
      var L = vids(), q = null; if (pick >= 0 && L[pick]) q = { m: L[pick].m, t: L[pick].t }; else { pick = -1; if (st() === "直播中") { var m = media(d.info.url) || media(d.info.zoom); q = m && { m: m, t: d.now.rows[0][1], live: true }; } else if (st() === "播放影片" && L[0]) q = { m: L[0].m, t: L[0].t }; }
      drop(); cur = q; err = ""; snd = false; uA.value = pick < 0 && st() === "直播中" ? 1 : 0; if (want && cur && cur.m.file) file(cur.m); paint(); tip();
    }
    /** 打開、收起布幕（只影響自己的畫面） */
    function openUp() { if (A.liveOpen && A.liveOpen !== fold) A.liveOpen(); A.liveOpen = fold; want = true; eye(true); alloc(); paint(); if (cur && cur.m.file && !v) file(cur.m); face(); tip(); }
    function fold() { want = false; if (A.liveOpen === fold) { A.liveOpen = null; eye(false); } pick = -1; choose(); }
    function file(m) { v = document.createElement("video"); v.crossOrigin = "anonymous"; v.muted = v.loop = v.playsInline = true; v.setAttribute("playsinline", ""); v.setAttribute("muted", ""); v.preload = "auto"; var v0 = v; v.addEventListener("playing", function () { if (v !== v0 || vOk) return; vt = new T.VideoTexture(v); vt.minFilter = vt.magFilter = T.LinearFilter; vt.generateMipmaps = false; uV.value = vt; uN.value = 1; vOk = true; paint(); }); v.addEventListener("error", function () { if (v === v0) { drop(); err = "影片暫時無法播放"; paint(); } }); v.src = m.u; }
    function sound(on) { snd = on; if (v) { v.muted = !on; if (on) v.play().catch(function () {}); } if (web) { if (cur.m.say) cur.m.say(on).forEach(post); else web.f.src = cur.m.embed(on, !cur.live); } hush(); }
    // 開始看影片時把鏡頭轉到正對布幕、略微仰看，整片布幕才進得了畫面；玩家之後可以自己轉
    function eye(on) { var M = w.__world && w.__world.cam; if (M) M.watch = on; }      // 觀看布幕的鏡頭規則（world.js 的 roomCam）
    function face() { var W = w.__world, P = W && W.player && W.player.controller.pos, M = W && W.cam; if (!P || !M) return; G.updateWorldMatrix(true, false); var e = G.matrixWorld.elements, x = P.x - e[12] - e[8] * ZF, z = P.z - e[14] - e[10] * ZF, f = x * e[8] + z * e[10] > 0 ? 1 : -1; M.yaw = Math.hypot(x, z) > 2 ? Math.atan2(x, z) : Math.atan2(e[8] * f, e[10] * f); M.ease = null; M.pitch = -0.1; }
    function hush() { if (snd && (vOk || web)) try { if (w.parent !== w && w.parent.__mfBgm && w.parent.__mfBgm.hush) w.parent.__mfBgm.hush(2600); } catch (e) {} }

    // ── 網頁播放器：墊在畫布後面，用和 3D 相同的投影矩陣貼在布幕平面上 ──
    var PX = low ? 854 : 1280, PY = low ? 480 : 720, stage = document.getElementById("stage"), cvs = document.getElementById("cv");
    function post(m) { if (web && web.f.contentWindow) try { web.f.contentWindow.postMessage(m, new URL(web.f.src).origin); } catch (e) {} }
    function frame() {
      if (web || !cur || !cur.m.embed || cur.m.win || !stage || !cvs || hold) return; var b = el("div", null, "position:absolute;inset:0;overflow:hidden;z-index:-1;pointer-events:none;background:#000"), f = frameOf(cur.m, false, !cur.live); b.setAttribute("aria-hidden", "true"); f.tabIndex = -1; f.title = cur.t; f.style.cssText = "position:absolute;left:0;top:0;border:0;transform-origin:0 0;visibility:hidden;width:" + PX + "px;height:" + PY + "px"; b.appendChild(f); stage.insertBefore(b, stage.firstChild);
      var me = web = { b: b, f: f, ok: false, at: Date.now() }; f.addEventListener("load", function () { if (web !== me) return; if (cur.m.hello) { post(cur.m.hello); w.setTimeout(function () { if (web === me) post(cur.m.hello); }, 800); } if (!me.ok) { me.ok = true; paint(); } });
      cvs.style.background = "transparent"; c.holo = holo;
    }
    function unframe() { if (!web) return; web.b.remove(); web = null; if (c.holo === holo) c.holo = null; if (cvs) cvs.style.background = ""; }
    // YouTube 回報錯誤（影片不開放嵌入、已下架）：布幕改顯示說明
    function onMsg(e) { if (!web || e.source !== web.f.contentWindow || !/^https:\/\/(www\.)?youtube(-nocookie)?\.com$/.test(e.origin)) return; var m; try { m = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch (x) { return; } if (m && m.event === "onError") { var n = +m.info; unframe(); err = n === 101 || n === 150 || n === 153 ? "影片主人沒有開放在這裡播放，請按「放大觀看」另開視窗" : "影片暫時無法播放"; cur.bad = true; paint(); } }
    w.addEventListener("message", onMsg);
    var hs = new T.Scene(), hm = new T.Mesh(new T.PlaneGeometry(MW * 0.978, MH * 0.962), new T.ShaderMaterial({ side: T.DoubleSide, transparent: true, blending: T.NoBlending, vertexShader: "void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "void main(){gl_FragColor=vec4(0.);}" })), fill = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: T.CustomBlending, blendSrc: T.ZeroFactor, blendDst: T.OneFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.ZeroFactor, vertexShader: "void main(){gl_Position=vec4(position.xy,0.,1.);}", fragmentShader: "void main(){gl_FragColor=vec4(1.);}" })), dN = new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide }), dS = new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide, skinning: true }), ps = new T.Scene(), pv = new T.Matrix4(), mv = new T.Matrix4(), v4 = new T.Vector4();
    hs.autoUpdate = ps.autoUpdate = false; hm.matrixAutoUpdate = false; hm.frustumCulled = fill.frustumCulled = false; fill.renderOrder = -1; hm.renderOrder = 1; hs.add(fill, hm);
    function holo(rd, cam, post3, who) {
      var show = web && web.ok && uF.value > 0.995 && uO.value > 0.97; if (!web) return; G.updateWorldMatrix(true, false); mv.copy(G.matrixWorld); pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(mv);
      var W = cvs.clientWidth, H = cvs.clientHeight, e = G.matrixWorld.elements, front = (cam.position.x - e[12]) * e[8] + (cam.position.z - e[14]) * e[10] > ZF, s = front ? 1 : -1, col = function (x, y, z, q) { v4.set(x, y, z, q).applyMatrix4(pv); return [(0.5 * v4.x + 0.5 * v4.w) * W, (0.5 * v4.w - 0.5 * v4.y) * H, v4.w]; }, a = col(MW * s / PX, 0, 0, 0), b = col(0, -MH / PY, 0, 0), o = col(-MW * s / 2, Y0 + MH, ZF, 1), mid = col(0, Y0 + MH / 2, ZF, 1); if (mid[2] < 0.3) show = false;
      web.f.style.visibility = show ? "visible" : "hidden"; if (!show) return; var k0 = 1 / mid[2], n = function (x) { return (x * k0).toFixed(7); };
      web.f.style.transform = "matrix3d(" + [n(a[0]), n(a[1]), 0, n(a[2]), n(b[0]), n(b[1]), 0, n(b[2]), 0, 0, 1, 0, n(o[0]), n(o[1]), 0, n(o[2])].join(",") + ")";
      // 有後製時螢幕上沒有深度資料：先只畫角色的深度，角色才會擋在布幕前面
      var ac = rd.autoClear, sa = rd.shadowMap.autoUpdate, sn = rd.shadowMap.needsUpdate; rd.autoClear = false; rd.shadowMap.autoUpdate = rd.shadowMap.needsUpdate = false; rd.setRenderTarget(null);
      if (post3) { rd.clearDepth(); if (who && who.visible) { var sw = []; who.traverse(function (m) { if (m.isMesh) { sw.push([m, m.material]); m.material = m.isSkinnedMesh ? dS : dN; } }); ps.children = [who]; rd.render(ps, cam); ps.children = []; sw.forEach(function (q) { q[0].material = q[1]; }); } }
      hm.matrix.copy(G.matrixWorld).multiply(mv.makeTranslation(0, Y0 + MH / 2, ZF)); hm.matrixWorld.copy(hm.matrix); rd.render(hs, cam); rd.autoClear = ac; rd.shadowMap.autoUpdate = sa; rd.shadowMap.needsUpdate = sn;
    }

    // ── 走近的選單 ──
    var p = k.wp(D.x, D.z + (RM ? 0 : 2.6)), ep = { x: p[0], z: p[1], y: k.o.y + F, r: RM ? Math.min(7, RM.q.r - 2) : 4.2, name: RM ? "教學投影" : "課程投影布幕" };
    function tip() { var live = pick < 0 && st() === "直播中"; ep.sub = live ? "直播中：" + d.now.rows[0][1] : cur ? "播放中：" + cur.t : "直播、課程影片、課程表"; ep.btn = want ? "📺 選單" : "📺 打開布幕"; if (!want && cur && !live) ep.sub = "課程影片：" + cur.t; ep.v = (ep.v || 0) + 1; }
    function menu() {
      var S = sheet("background:rgba(3,14,26,.55);display:flex;align-items:center;justify-content:center"), c0 = el("div", S.box, "width:min(560px,100%);max-height:100%;overflow:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;box-sizing:border-box;padding:16px;border-radius:16px;border:1px solid rgba(143,240,255,.5);background:rgba(6,34,52,.96);display:grid;gap:10px"), hd = el("div", c0, "display:flex;align-items:center;gap:10px"), x, L = vids(), z = media(d.info.zoom), live = st() === "直播中", lm = live ? media(d.info.url) : null;
      el("b", hd, "flex:1;font-size:18px", "📺 " + d.head.title); x = el("button", hd, BTN, "✕"); x.setAttribute("aria-label", "關閉"); x.onclick = S.shut; S.box.addEventListener("click", function (e) { if (e.target === S.box) S.shut(); });
      var go = function (txt, f, hot) { var b = el("button", c0, BTN + (hot ? ";background:#1fb4d8;color:#02202c;border-color:#8ff0ff" : ""), txt); b.onclick = function () { S.shut(); f(); }; return b; }, h = function (t) { el("div", c0, "margin-top:4px;font-size:13px;color:#9fdcec", t); };
      if (cur) { h((cur.live ? "直播中：" : "布幕播放中：") + cur.t); if (!cur.m.join && !cur.m.win && !cur.bad) go(snd ? "🔇 關閉聲音" : "🔊 開聲音（在布幕上看）", function () { sound(!snd); if (snd) face(); }, true); if (!cur.m.join) go("⛶ 放大觀看", function () { var q = cur; if (q.bad) { openTab(q.m); return; } hold = true; unframe(); if (v) v.pause(); paint(); watch(q.m, q.t, function () { hold = false; }); }); }
      if (live && lm && lm.join) go("🎥 加入 " + lm.name, function () { openTab(lm); }, true); if (z && (!lm || z.u !== lm.u)) go("🎥 加入 " + z.name + " 互動", function () { openTab(z); });
      if (pick >= 0 && (live || st() === "播放影片")) go(live ? "↩ 回到直播" : "↩ 回到預設影片", function () { pick = -1; choose(); });
      if (L.length) { h("課程影片（在布幕上播放，只有自己看得到選擇）"); L.forEach(function (q, i) { go("▶ " + q.t + (q.m.name === "YouTube" ? "" : "（" + q.m.name + "）"), function () { if (q.m.join) { openTab(q.m); return; } pick = i; choose(); face(); if (q.m.win) watch(q.m, q.t); else if (q.m.file) sound(true); }); }); }
      if (pick >= 0 && !live && st() !== "播放影片") go("⏹ 停止播放", function () { pick = -1; choose(); });
      h("其他"); go("⏏ 收起布幕", fold); go("📋 課程表", function () { NS.Board.view(id, c); }); if (NS.Board.can(id)) go("✏️ 編輯布幕內容（" + (NS.Board.isGM ? "GM" : "講師") + "）", function () { NS.Board.edit(id); }); x.focus();
    }
    ep.act = function () { if (want) menu(); else openUp(); }; (c.interacts || (c.interacts = [])).push(ep);
    NS.Board.onChange(id, function (n) { if (!alive()) return; d = n; pick = -1; choose(); });
    function alive() { var q = k.g; while (q.parent) q = q.parent; return !!q.isScene; }
    function end() { drop(); free(); if (A.liveOpen === fold) { A.liveOpen = null; eye(false); } w.clearInterval(tm); w.removeEventListener("message", onMsg); }
    var FAR = RM ? RM.q.r + 3.5 : 22, wp = k.wp(D.x, D.z), open = false, lt = 0, tm = w.setInterval(function () { if (!alive()) return end(); hush(); if (Date.now() - last > 1500 && v && !v.paused) v.pause(); }, 1000); choose();
    c.anims.push(function (t) {
      var W = w.__world, P = W && W.player && W.player.controller && W.player.controller.pos, dt = Math.min(0.1, Math.max(0, t - lt)); lt = t; uT.value = t % 3600; last = Date.now(); var q = P ? Math.hypot(P.x - wp[0], P.z - wp[1]) : 99, up = P && Math.abs(P.y - k.o.y - F) < 9; near = up && q < 15; if (RM) { up = P && Math.abs(P.y - k.o.y - F) < 2.5; near = up && q < RM.q.r + 3; G.visible = !!(up && q < RM.q.r + 6); } if (want && (!up || q > FAR)) fold(); open = want;
      uO.value += ((open ? 1 : 0) - uO.value) * (1 - Math.exp(-dt * 3.2)); if (Math.abs((open ? 1 : 0) - uO.value) < 0.004) { uO.value = open ? 1 : 0; if (!open) free(); } var o = uO.value; scr.visible = o > 0.01; tape.visible = o < 0.5; beam.visible = !RM || o > 0.01; var s = RM ? 0.5 - 0.26 * o : 1 - 0.74 * o; orb.scale.setScalar(s); orb.position.set(RM ? RM.ox * (1 - o) : 0, (RM ? 3.3 + 1.42 * o : 3.15 + 1.5 * o) + Math.sin(t * 0.9) * 0.05, -1.3 * o); if (RM) { tape.scale.setScalar(0.5); tape.position.copy(orb.position); } ico.rotation.y = t * 0.25; ico.rotation.x = t * 0.11; rings.forEach(function (r, n) { r.rotation.z = t * (0.5 + n * 0.22) * (n % 2 ? -1 : 1); });
      // 網頁播放器：走近 15 公尺內才載入，離開 22 公尺就移除；布幕同時攤平
      if (want && !web && near && cur && o > 0.9 && !cur.bad) { frame(); if (web) paint(); } else if (web && (!up || q > FAR)) { unframe(); snd = false; paint(); }
      var fl1 = web ? 1 : 0; uF.value += (fl1 - uF.value) * (1 - Math.exp(-dt * 5)); if (Math.abs(fl1 - uF.value) < 0.006) uF.value = fl1;
      if (v && v.paused && up && q < 30 && !hold) { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); }
    });
    (A.liveDbg || (A.liveDbg = {}))[id] = { G: G, uO: uO, mem: function () { return !!cv; } };
  };
  A.liveMedia = media; A.liveWatch = watch; A.liveSheet = sheet;      // 互動電視牆（world-tvwall.js）共用
})(window);
