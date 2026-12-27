/* 種植規則測試：node character/garden-test.js */
require("./garden-data.js"); var G = global.MFGarden, assert = require("assert");
function days(s) { return (s.age / 24).toFixed(1); }
// 照著提示照顧（每 12 小時看一次）→ 都能種到最後，品質三顆星
["snake", "sunflower", "strawberry"].forEach(function (id) { ["seed", "sprout"].forEach(function (k) {
  var s = G.plant(id, k), acts = {}, i = 0; for (; i < 90 && !G.done(s); i++) { G.needs(s).forEach(function (n) { if (n.act) { var r = G.care(s, n.act); if (r.ok) acts[n.act] = (acts[n.act] || 0) + 1; } }); G.step(s, 12, true); }
  assert(G.done(s), id + " 沒長成"); assert(G.stars(s) === 3, id + " 品質 " + s.q); console.log(id, k, days(s) + " 天", "品質", s.q | 0, JSON.stringify(acts)); }); });
// 完全不管：不會枯死、品質下降、停止生長
["snake", "sunflower", "strawberry"].forEach(function (id) { var s = G.plant(id, "seed"); G.step(s, 24 * 10, true); assert(s.q >= 20); console.log("不管 10 天", id, G.progress(s).name, "品質", s.q | 0, G.needs(s).map(function (n) { return n.name; }).join("、")); });
var f = G.plant("sunflower", "seed"); G.step(f, 240, true); assert(f.q < 45 && !G.done(f));
// 澆太多、施太多會提醒；硬要做會扣品質；收成
var a = G.plant("snake", "sprout"); assert(G.care(a, "water").ask); G.care(a, "water", true); assert(G.needs(a).some(function (n) { return n.key === "wet"; }));
var b = G.plant("strawberry", "sprout"); b.n.K = 90; assert(G.care(b, "k").ask); var q = b.q; G.care(b, "k", true); assert(b.q < q);
b.g = G.total(G.plants.strawberry); assert(G.harvest(b).keep && G.stage(b) === 3); f.g = 1e3; assert(!G.harvest(f).keep);
assert(Object.keys(G.SITE).length === 188); assert(G.fit(G.plant("strawberry", "seed")) === 3 && G.fit(G.plant("sunflower", "seed")) === 3 && G.fit(G.plant("snake", "seed")) === 1);
assert(G.price("snake", "seed") === 24 && G.price("strawberry", "sprout") === 180); 
// 溫室：育苗台發芽較快、只養到幼苗、移植後能長成；雨林床適合觀葉植物；缺光補燈、缺濕開噴霧
["monstera", "orbifolia", "strawberry", "sunflower"].forEach(function (id) { var s = G.plant(id, "seed", "nursery"), t = G.plant(id, "seed", "terrace"), go = function (x, end) { for (var i = 0; i < 90 && !end(x); i++) { G.needs(x).forEach(function (n) { if (n.act) G.care(x, n.act); }); G.step(x, 6, true); } assert(end(x), id + " 沒長好"); };
  go(s, G.ready); assert(!G.done(s) && G.stage(s) === 2); G.step(s, 48, false); assert(G.stage(s) === 2); go(t, function (x) { return G.stage(x) === 2; });
  var a = G.plant(id, "seed", "nursery"); go(a, function (x) { return G.stage(x) === 2; }); assert(a.age <= t.age, id + " 育苗沒有比較快"); G.move(s, id === "strawberry" || id === "sunflower" ? "terrace" : "rain"); assert(G.fit(s) === 3, id + " 適合度 " + G.fit(s)); go(s, G.done); console.log("移植後長成", id, days(s) + " 天", s.q | 0); });
var h = G.plant("orbifolia", "sprout", "nursery"); assert(G.needs(h).some(function (n) { return n.act === "mist"; })); G.care(h, "mist"); assert(!G.needs(h).some(function (n) { return n.key === "air"; }) && G.fit(h) === 3);
var l = G.plant("strawberry", "sprout", "rain"); assert(G.needs(l).some(function (n) { return n.act === "lamp"; }) && G.fit(l) === 1); G.care(l, "lamp"); assert(G.fit(l) === 2);
Object.keys(G.plants).forEach(function (id) { ["env", "do", "more"].forEach(function (k) { assert(G.plants[id].care[k].length === 6); }); }); console.log("OK");
