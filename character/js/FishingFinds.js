/*!
 * FishingFinds — 釣魚的驚喜物：漂流瓶（正念小語）、星光碎片；Fishing.js 使用，練習場與 3D 學院共用
 *   機率與每日上限、小語內容在 character/fishes.js（MFFishes.finds、MFFishes.words）
 *   MFChar.FishingFinds.build(THREE, key) → 模型（全長約 1，上端 +0.5 是掛線的地方）；card(o)／closeCard()：小語卡片
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, PI = Math.PI, el = null, onClose = null;
  function build(T, key) {
    var G = new T.Group(), col = function (h) { return new T.Color(h).convertSRGBToLinear(); };
    function std(h, r, o) { var m = new T.MeshStandardMaterial({ color: col(h), roughness: r }); for (var k in o) m[k] = o[k]; return m; }
    function add(g, m, y) { var o = new T.Mesh(g, m); o.position.y = y || 0; o.frustumCulled = false; G.add(o); return o; }
    if (key === "bottle") {
      var P = [[0, -0.5], [0.15, -0.5], [0.185, -0.46], [0.185, 0.02], [0.16, 0.13], [0.085, 0.24], [0.07, 0.3], [0.07, 0.38], [0.09, 0.39], [0.09, 0.43], [0.065, 0.43]].map(function (p) { return new T.Vector2(p[0], p[1]); });
      add(new T.CylinderGeometry(0.075, 0.075, 0.5, 18), std(0xfff3cf, 0.85, { emissive: col(0xffe7a8), emissiveIntensity: 0.25 }), -0.16);      // 紙卷
      add(new T.TorusGeometry(0.08, 0.014, 6, 20).rotateX(PI / 2), std(0xe0503c, 0.6), -0.16);                                                     // 紅繩
      add(new T.CylinderGeometry(0.066, 0.056, 0.14, 14), std(0xb98452, 0.9), 0.44).castShadow = true;                                             // 軟木塞
      var gl = add(new T.LatheGeometry(P, 28), std(0x8fe3d4, 0.08, { transparent: true, opacity: 0.42, side: T.DoubleSide, depthWrite: false })); gl.renderOrder = 6;
    } else {
      var sh = new T.Shape(NS.FishModels.star(5, 0.42, 0.2, PI / 2).map(function (q) { return new T.Vector2(q[0], q[1]); })), g = new T.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.06, bevelSegments: 2 }); g.translate(0, 0, -0.05); g.rotateY(PI / 2);
      add(g, std(0xffcf45, 0.22, { emissive: col(0xffa820), emissiveIntensity: 0.45, metalness: 0.15 })).castShadow = true;
      [[0.3, 0.34, 0.09], [-0.36, -0.05, 0.07], [0.24, -0.4, 0.06]].forEach(function (c) { var o = add(new T.OctahedronGeometry(c[2], 0), std(0xfff0a8, 0.2, { emissive: col(0xffc940), emissiveIntensity: 0.6 }), c[1]); o.position.z = c[0]; o.scale.y = 1.5; });
    }
    return G;
  }

  function css() {
    var s = w.document.createElement("style"); s.textContent =
      ".mfn{position:fixed;inset:0;z-index:950;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(6,16,38,.45);font-family:system-ui,'Noto Sans TC',sans-serif}.mfn[hidden]{display:none}" +
      ".mfn-c{box-sizing:border-box;width:min(400px,92vw);max-height:92vh;overflow:auto;padding:24px 26px 20px;border-radius:14px;background:#fdf3d9;color:#4a3318;text-align:center;box-shadow:0 14px 40px rgba(0,0,0,.45);animation:mfn .35s ease-out}" +
      ".mfn-c small{display:block;font-size:13px;color:#7c5c34}.mfn-c p{margin:14px 0 16px;font-size:21px;line-height:1.65;font-weight:600;text-wrap:balance}.mfn-c em{display:block;margin:0 0 16px;font-style:normal;font-size:13px;color:#7c5c34}" +
      ".mfn-c button{min-width:132px;min-height:44px;padding:8px 20px;border:0;border-radius:22px;background:#2f7d74;color:#fff;font:600 16px system-ui,sans-serif;cursor:pointer}.mfn-c button:focus-visible{outline:3px solid #e59a2b;outline-offset:2px}" +
      "@keyframes mfn{from{transform:translateY(18px) scale(.94);opacity:0}}@media (prefers-reduced-motion:reduce){.mfn-c{animation:none}}@media (max-height:430px){.mfn-c{padding:14px 24px 14px}.mfn-c p{margin:8px 0 10px;font-size:19px}.mfn-c em{margin-bottom:10px}}"; w.document.head.appendChild(s);
  }
  /** o：{ title, text, note, close() } */
  function card(o) {
    var d = w.document; if (!el) { css(); el = d.createElement("div"); el.className = "mfn"; el.setAttribute("data-mfc-pass", ""); el.innerHTML = '<div class="mfn-c" role="dialog" aria-label="漂流瓶小語"><small></small><p></p><em></em><button type="button">收進心裡</button></div>'; d.body.appendChild(el);
      ["pointerdown", "touchstart", "mousedown"].forEach(function (n) { el.addEventListener(n, function (v) { v.stopPropagation(); }); });
      el.addEventListener("click", function (v) { v.stopPropagation(); if (v.target === el || v.target.tagName === "BUTTON") closeCard(); });
      w.addEventListener("keydown", function (v) { if (el.hidden || !/^(KeyF|KeyQ|Enter|Escape|Space)$/.test(v.code)) return; v.preventDefault(); v.stopImmediatePropagation(); if (!v.repeat && w.performance.now() - el.__t > 700) closeCard(); }, true); }
    el.querySelector("small").textContent = o.title; el.querySelector("p").textContent = o.text; el.querySelector("em").textContent = o.note || ""; onClose = o.close; el.hidden = false; el.__t = w.performance.now();
  }
  function closeCard() { if (!el || el.hidden) return; el.hidden = true; var f = onClose; onClose = null; if (f) f(); }
  NS.FishingFinds = { build: build, card: card, closeCard: closeCard, isOpen: function () { return !!el && !el.hidden; } };
})(window);
