/*!
 * MechLog — 機關紀錄器：機關、環境有變化就記一筆；水元素特殊技能 3「水鏡回溯」用它重現過去 10 秒的順序
 *   任何關卡、地圖都可以直接呼叫：
 *     MFChar.MechLog.rec({ name: "月之石", glyph: "moon", obj: 機關的 Object3D（可省略）, pos: {x,y,z}（有 obj 可省略） })
 *   recent(秒數) → 由舊到新的紀錄；draw(ctx, glyph, x, y, r)：畫圖案（紀錄、機關、水鏡共用，靠形狀分辨，不靠顏色）
 *   glyph：drop 水滴、moon 月、star 星、leaf 葉、flame 火、sun 日、night 夜、plate 壓板、gate 門、spike 尖刺、gem 結晶、dot
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, L = [], KEEP = 30, MAX = 60, PI = Math.PI;
  function now() { return performance.now() / 1000; }
  function poly(c, P) { P.forEach(function (p, i) { i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); }); c.closePath(); }
  // 以 (0,0) 為中心、半徑 1 的圖案
  var G = {
    drop: function (c) { c.moveTo(0, -1); c.bezierCurveTo(0.42, -0.3, 0.7, 0.02, 0.7, 0.36); c.arc(0, 0.32, 0.7, 0, PI); c.bezierCurveTo(-0.7, 0.02, -0.42, -0.3, 0, -1); },
    moon: function (c) { c.arc(0, 0, 0.92, -PI * 0.42, PI * 0.92, false); c.arc(-0.32, -0.26, 0.72, PI * 0.8, -PI * 0.3, true); c.closePath(); },
    star: function (c) { var P = []; for (var i = 0; i < 10; i++) { var a = -PI / 2 + i * PI / 5, r = i % 2 ? 0.42 : 1; P.push([Math.cos(a) * r, Math.sin(a) * r]); } poly(c, P); },
    leaf: function (c) { c.moveTo(-0.75, 0.8); c.bezierCurveTo(-1, -0.3, -0.1, -1, 0.9, -0.9); c.bezierCurveTo(1, 0.2, 0.3, 0.95, -0.55, 0.62); c.closePath(); },
    flame: function (c) { c.moveTo(0, 1); c.bezierCurveTo(-0.62, 1, -0.85, 0.42, -0.5, -0.1); c.bezierCurveTo(-0.4, 0.16, -0.24, 0.2, -0.22, -0.02); c.bezierCurveTo(-0.3, -0.45, 0.04, -0.78, 0.18, -1.05); c.bezierCurveTo(0.2, -0.6, 0.76, -0.3, 0.76, 0.34); c.bezierCurveTo(0.76, 0.75, 0.42, 1, 0, 1); },
    sun: function (c) { var P = []; for (var i = 0; i < 24; i++) { var a = i * PI / 12, r = i % 2 ? 0.66 : 1; P.push([Math.cos(a) * r, Math.sin(a) * r]); } poly(c, P); },
    plate: function (c) { c.arc(0, 0, 0.95, 0, PI * 2); c.closePath(); c.moveTo(0.34, 0); c.arc(0, 0, 0.62, 0, PI * 2, true); c.closePath(); c.moveTo(0.3, 0); c.arc(0, 0, 0.3, 0, PI * 2); },
    gate: function (c) { c.moveTo(-0.75, 1); c.lineTo(-0.75, -0.2); c.arc(0, -0.2, 0.75, PI, 0); c.lineTo(0.75, 1); c.lineTo(0.4, 1); c.lineTo(0.4, -0.15); c.arc(0, -0.15, 0.4, 0, PI, true); c.lineTo(-0.4, 1); c.closePath(); },
    spike: function (c) { poly(c, [[-0.95, 0.8], [-0.62, -0.5], [-0.32, 0.5], [0, -0.95], [0.32, 0.5], [0.62, -0.5], [0.95, 0.8]]); },
    gem: function (c) { poly(c, [[0, -1], [0.7, -0.35], [0.5, 0.7], [0, 1], [-0.5, 0.7], [-0.7, -0.35]]); },
    dot: function (c) { c.arc(0, 0, 0.6, 0, PI * 2); }
  };
  G.night = G.moon;
  NS.MechLog = {
    SPAN: 10,
    rec: function (e) {
      if (!e || !e.name) return; if (e.obj && !e.pos) { e.obj.updateWorldMatrix(true, false); var m = e.obj.matrixWorld.elements; e.pos = { x: m[12], y: m[13], z: m[14] }; }
      e.t = now(); L.push(e); while (L.length > MAX || L.length && e.t - L[0].t > KEEP) L.shift();
    },
    recent: function (sec) { var t = now() - (sec || this.SPAN); return L.filter(function (e) { return e.t >= t; }); },
    clear: function () { L.length = 0; },
    draw: function (c, glyph, x, y, r) { c.save(); c.translate(x, y); c.scale(r, r); c.beginPath(); (G[glyph] || G.dot)(c); c.fill(); c.restore(); }
  };
})(window);
