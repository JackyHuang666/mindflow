/*!
 * world-mind-gate — 智慧村大門的智慧水幕（2026-12-28）
 *   半透明流動水幕＋水滴形神經網路＋電路光線＋旋轉儀表光環＋由中心擴散的掃描波（掃過時浮現六角網格）。全部在一個材質裡，一次繪製。
 *   NS.mindGate(THREE, { inside }) → { mat, rim, tick(t, near) }；inside＝室內已開放（水幕更透明）；near 0～1＝玩家靠近的程度（越近越清透）。
 */
(function (w) {
  "use strict";
  var NS = w.MFWorld; if (!NS) return;
  var PI = Math.PI, tex = null;
  /** 線稿：R＝神經網路連線、G＝節點、B＝水滴外框與電路 */
  function art(T) {
    if (tex) return tex;
    var N = 1024, cv = document.createElement("canvas"), q = cv.getContext("2d"), h = N / 2, i, j; cv.width = cv.height = N; q.fillStyle = "#000"; q.fillRect(0, 0, N, N); q.globalCompositeOperation = "lighter"; q.lineCap = "round"; q.lineJoin = "round";
    var X = function (x) { return h + x * h; }, Y = function (y) { return h - y * h; };
    var drop = function (s) { q.beginPath(); q.moveTo(X(0), Y(0.52 * s)); q.bezierCurveTo(X(0.07 * s), Y(0.32 * s), X(0.36 * s), Y(0.12 * s), X(0.36 * s), Y(-0.12 * s)); q.arc(X(0), Y(-0.12 * s), 0.36 * s * h, 0, PI); q.bezierCurveTo(X(-0.36 * s), Y(0.12 * s), X(-0.07 * s), Y(0.32 * s), X(0), Y(0.52 * s)); q.closePath(); };
    var inDrop = function (x, y, s) { if (y <= -0.12 * s) return Math.hypot(x, y + 0.12 * s) < 0.34 * s; var k = (y + 0.12 * s) / (0.64 * s); return k < 1 && Math.abs(x) < 0.345 * s * Math.pow(1 - k, 0.8); };
    // 節點：左右對稱（像左右腦），距離夠遠才放
    var r = NS.util.rng(2027), P = [[0, 0.36], [0, 0.17], [0, -0.03], [0, -0.22], [0, -0.4]]; for (i = 0; i < 900 && P.length < 43; i++) { var x = 0.045 + r() * 0.31, y = -0.47 + r() * 0.85; if (!inDrop(x, y, 0.94) || P.some(function (e) { return Math.hypot(e[0] - x, e[1] - y) < 0.088; })) continue; P.push([x, y], [-x, y]); }
    q.strokeStyle = "rgb(210,0,0)"; q.lineWidth = 2.6; for (i = 0; i < P.length; i++) P.map(function (e, k) { return [Math.hypot(e[0] - P[i][0], e[1] - P[i][1]), k]; }).sort(function (a, b) { return a[0] - b[0]; }).slice(1, 5).forEach(function (e) { if (e[0] > 0.23) return; q.globalAlpha = 0.55; q.beginPath(); q.moveTo(X(P[i][0]), Y(P[i][1])); q.lineTo(X(P[e[1]][0]), Y(P[e[1]][1])); q.stroke(); });
    q.globalAlpha = 1; P.forEach(function (e, k) { var s = k < 5 ? 10 : 5.5 + (k % 3) * 1.6, gr = q.createRadialGradient(X(e[0]), Y(e[1]), 0, X(e[0]), Y(e[1]), s * 2.6); gr.addColorStop(0, "rgb(0,255,0)"); gr.addColorStop(0.32, "rgb(0,235,0)"); gr.addColorStop(0.42, "rgb(0,80,0)"); gr.addColorStop(1, "rgb(0,0,0)"); q.fillStyle = gr; q.beginPath(); q.arc(X(e[0]), Y(e[1]), s * 2.6, 0, 7); q.fill(); });
    // 水滴外框（粗、細兩道）
    q.strokeStyle = "rgb(0,0,255)"; q.lineWidth = 7; drop(1); q.stroke(); q.strokeStyle = "rgb(0,0,120)"; q.lineWidth = 2.4; drop(1.09); q.stroke();
    // 電路：從水滴往外、折 45 度、末端小圓，左右對稱
    q.strokeStyle = "rgb(0,0,170)"; q.lineWidth = 3; var ln = function (a) { [1, -1].forEach(function (s) { q.beginPath(); a.forEach(function (e, k) { q[k ? "lineTo" : "moveTo"](X(e[0] * s), Y(e[1])); }); q.stroke(); var e = a[a.length - 1]; q.beginPath(); q.arc(X(e[0] * s), Y(e[1]), 7, 0, 7); q.stroke(); }); };
    [[[0.2, 0.26], [0.34, 0.26], [0.45, 0.37], [0.6, 0.37]], [[0.27, 0.17], [0.44, 0.17], [0.52, 0.25], [0.7, 0.25]], [[0.38, 0.02], [0.56, 0.02], [0.62, 0.08], [0.74, 0.08]], [[0.4, -0.08], [0.64, -0.08]], [[0.4, -0.18], [0.52, -0.18], [0.6, -0.26], [0.7, -0.26]], [[0.33, -0.34], [0.46, -0.34], [0.55, -0.43], [0.58, -0.43]], [[0.2, -0.46], [0.27, -0.53], [0.27, -0.64]], [[0.08, -0.51], [0.08, -0.7]], [[0.1, 0.44], [0.2, 0.54], [0.2, 0.68]], [[0.14, 0.36], [0.28, 0.5], [0.42, 0.5]]].forEach(ln);
    tex = new T.CanvasTexture(cv); tex.anisotropy = 4; return tex;
  }
  var HEAD = "varying vec2 vG;uniform float uGt,uGn,uGb;uniform sampler2D uGa;" +
    "float gh(vec2 p){return fract(sin(dot(mod(p,vec2(289.)),vec2(12.9898,78.233)))*43758.5453);}float gn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(gh(i),gh(i+vec2(1,0)),f.x),mix(gh(i+vec2(0,1)),gh(i+vec2(1,1)),f.x),f.y);}" +
    "float gl(float d,float h){float e=fwidth(d)+.0008;return 1.-smoothstep(h,h+e*1.5,abs(d));}" +
    "float gs(float a,float n,float duty){float f=abs(fract(a*n)-.5)*2.;return 1.-smoothstep(duty,duty+.03,f);}" +
    "float gx(vec2 p){p=abs(p);return max(dot(p,vec2(.5,.8660254)),p.x);}";
  var BODY = [
    "vec2 p=(vG-.5)*2.;float r=length(p),a=atan(p.y,p.x)/6.2831853+.5,t=uGt;",
    "float w1=gn(vec2(p.x*8.,p.y*1.2+t*.75)),w2=gn(vec2(p.x*27.+w1*2.,p.y*2.1+t*1.5)),w3=gn(p*5.+vec2(t*.2,t*.35));",                 // 往下流的水紋
    "float st=smoothstep(.5,.86,w1*.5+w2*.5),dk=smoothstep(.55,.2,w2);",
    "float q=fract(t*.16)*1.25,wv=exp(-pow((r-q)*9.,2.))*(1.-q*.7),wl=exp(-pow((r-q)*60.,2.))*(1.-q*.75);",                             // 掃描波
    "vec2 hs=vec2(1.,1.7320508),hp=p*11.,ha=mod(hp,hs)-hs*.5,hb=mod(hp-hs*.5,hs)-hs*.5,hc=dot(ha,ha)<dot(hb,hb)?ha:hb;float hx=smoothstep(.455,.49,gx(hc))*(.05+wv*.8+.16*smoothstep(.55,.95,r));",
    "vec3 k=texture2D(uGa,vG+(vec2(w3,w1)-.5)*.012).rgb;",
    "float pu=.5+.5*sin(r*16.-t*2.6),net=k.r*(.45+.75*pu)+k.g*(.75+.5*sin(t*2.+p.x*31.+p.y*17.)),cir=k.b*(.7+.6*smoothstep(.55,1.,sin(r*9.-t*3.2)));",
    "float rg=gl(r-.955,.006)+gl(r-.9,.011)*gs(a+t*.012,3.,.72)*.95+gl(r-.865,.014)*gs(a,90.,.28)*.6+gl(r-.82,.003)*.6+gl(r-.785,.009)*gs(a-t*.02,8.,.42)*.8+gl(r-.9,.026)*gs(a-t*.03,2.,.05);",
    "vec2 mp=vec2(p.x*16.,p.y*7.-t*.8);vec2 mi=floor(mp);float mo=step(.9,gh(mi))*smoothstep(.16,.04,length((fract(mp)-.5)*vec2(.44,1.)))*smoothstep(.95,.6,r);",       // 往上飄的光點
    "float L=clamp(net+cir*.9+rg*.95+hx+wl*.55+mo*.8,0.,1.);",
    "float glo=exp(-dot(p*vec2(1.1,.85),p*vec2(1.1,.85))*3.2);",
    "vec3 wc=mix(vec3(.015,.13,.3),vec3(.06,.42,.62),w3*.7*(1.-glo*.7));wc=mix(wc,vec3(.62,.93,1.),st*(.6-glo*.35));",
    "float al=.36+uGb+glo*.24+st*.22-dk*.1+smoothstep(.78,1.,r)*.24+wv*.08;al*=mix(1.,.45,uGn);",
    "vec3 lc=mix(vec3(.42,.93,1.),vec3(1.),clamp(k.g+k.b*.5+wl*.4,0.,1.));",
    "if(!gl_FrontFacing){al*=.55;L*=.5;}",
    "diffuseColor.rgb*=mix(wc,lc*1.2,L);diffuseColor.a*=clamp(mix(al,.96,L*mix(1.,.6,uGn)),0.,1.);"
  ].join("\n");
  /** 玻璃圓頂的肋骨：擋在水幕前面的那一段拿掉（還沒合併的網格，配置單位；大門圓心 (1.6, 1.68)） */
  NS.mindGateClear = function (m) { m.updateMatrix(); var p = m.geometry.attributes.position, a = m.geometry.index.array, v = new m.position.constructor(), ix = [], j, u; for (j = 0; j < a.length; j += 3) { var X = 0, Y = 0, Z = 0; for (u = 0; u < 3; u++) { v.fromBufferAttribute(p, a[j + u]).applyMatrix4(m.matrix); X += v.x / 3; Y += v.y / 3; Z += v.z / 3; } if (Z > 2.4 && Math.hypot(X - 1.6, Y - 1.68) < 1.8) continue; ix.push(a[j], a[j + 1], a[j + 2]); } m.geometry.setIndex(ix); };
  NS.mindGate = function (T, o) {
    var u = { uGt: { value: 0 }, uGn: { value: 0 }, uGb: { value: o.inside ? 0 : 0.3 }, uGa: { value: art(T) } };
    var m = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: T.DoubleSide }); m.extensions = { derivatives: true };
    m.onBeforeCompile = function (s) { Object.keys(u).forEach(function (k) { s.uniforms[k] = u[k]; }); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vG;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvG=uv;"); s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\n" + HEAD).replace("#include <map_fragment>", "{\n" + BODY + "\n}"); };
    m.customProgramCacheKey = function () { return "mindGate2"; };
    return { mat: m, rim: new T.MeshBasicMaterial({ color: 0xa9efff }), tick: function (t, near) { u.uGt.value = t % 3600; u.uGn.value += ((near || 0) - u.uGn.value) * 0.08; } };
  };
})(window);
