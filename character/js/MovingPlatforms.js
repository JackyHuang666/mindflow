/*!
 * MovingPlatforms — 會來回移動的平台（可以站上去、會載著角色走），進入減速區（SlowZones）會變慢
 *   new MFChar.MovingPlatforms({ THREE, parent, material, list: [{ a: [x, top, z], b: [x, top, z], w, d, h, period, phase }] })
 *     a＝b 或省略 b：固定的平台；top＝站立面高度；period 來回一趟的秒數
 *   groundAt(x, z, y) → 腳下的平台高度（沒有回傳 null）；update(dt, controller)
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, PI = Math.PI;
  function MovingPlatforms(o) {
    var T = o.THREE; this.o = o;
    this.list = o.list.map(function (q) {
      var g = new T.Group(), h = q.h || 0.22, b = q.b || q.a, m = new T.Mesh(new T.BoxGeometry(q.w, h, q.d), q.b ? o.moveMat : o.material); m.position.y = -h / 2; m.castShadow = m.receiveShadow = true; g.add(m);
      if (q.b) { var e = new T.Mesh(new T.BoxGeometry(q.w + 0.06, 0.05, q.d + 0.06), o.edgeMat); e.position.y = -h * 0.55; g.add(e); }
      o.parent.add(g); var p = { q: q, g: g, a: q.a, b: b, move: !!q.b, t: (q.phase || 0) * (q.period || 1), x: q.a[0], y: q.a[1], z: q.a[2], dx: 0, dz: 0, dy: 0, slow: 1 }; g.position.set(p.x, p.y, p.z); return p;
    });
  }
  var P = MovingPlatforms.prototype;
  P.find = function (x, z, y, up) { var best = null; this.list.forEach(function (p) { if (Math.abs(x - p.x) > p.q.w / 2 + 0.06 || Math.abs(z - p.z) > p.q.d / 2 + 0.06 || y < p.y - up) return; if (!best || p.y > best.y) best = p; }); return best; };
  P.groundAt = function (x, z, y) { if (y == null) return null; var p = this.find(x, z, y, 0.45); if (p && y > p.y + 0.4) p = null;      // 高很多時不算（技能瞄準圈、攀爬從高處找地面，不要貼到平台上）
    return p ? p.y : null; };
  /** 角色正站在平台上 */
  P.standing = function (C) { var p = C && C.grounded ? this.find(C.pos.x, C.pos.z, C.pos.y, 0.12) : null; return p && Math.abs(C.pos.y - p.y) <= 0.12 ? p : null; };
  /** 角色移動之後呼叫：剛走出平台邊緣＝往下掉（控制器原本會直接貼到地面） */
  P.after = function (C) {
    var p = this.standing(C); if (!p && this.last != null && C.grounded && this.last - C.pos.y > 0.45 && C.jumpPhase === "none") { C.pos.y = this.last; C.grounded = false; C.jumpPhase = "air"; C.phaseT = 0; C.vel.y = 0; } this.last = p ? p.y : null;
  };
  P.update = function (dt, C) {
    var on = this.standing(C);
    this.list.forEach(function (p) {
      if (!p.move) return; p.slow = NS.SlowZones ? NS.SlowZones.at(p.x, p.y, p.z) : 1; p.t += dt * p.slow;
      var k = 0.5 - 0.5 * Math.cos(p.t / p.q.period * PI * 2), x = p.a[0] + (p.b[0] - p.a[0]) * k, y = p.a[1] + (p.b[1] - p.a[1]) * k, z = p.a[2] + (p.b[2] - p.a[2]) * k; p.dx = x - p.x; p.dy = y - p.y; p.dz = z - p.z; p.x = x; p.y = y; p.z = z; p.g.position.set(x, y, z);
    });
    if (on && on.move) { C.pos.x += on.dx; C.pos.z += on.dz; C.pos.y += on.dy; }      // 載著站在上面的角色
  };
  NS.MovingPlatforms = MovingPlatforms;
})(window);
