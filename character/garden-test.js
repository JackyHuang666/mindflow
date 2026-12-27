/* 種植規則測試：node character/garden-test.js */
require("./garden-data.js"); var G = global.MFGarden, assert = require("assert");
function days(s) { return (s.age / 24).toFixed(1); }
// 照著提示照顧（每 12 小時看一次）→ 都能種到最後，品質三顆星
["snake", "sunflower", "strawberry"].forEach(function (id) { ["seed", "sprout"].forEach(function (k) {
  var s = G.plant(id, k), acts = {}, i = 0; for (; i < 200 && !G.done(s); i++) { G.needs(s).forEach(function (n) { if (n.act) { var r = G.care(s, n.act); if (r.ok) acts[n.act] = (acts[n.act] || 0) + 1; } }); G.step(s, 12, true); }
  assert(G.done(s), id + " 沒長成"); assert(G.stars(s) === 3, id + " 品質 " + s.q); console.log(id, k, days(s) + " 天", "品質", s.q | 0, JSON.stringify(acts)); }); });
// 完全不管：不會枯死、品質下降、停止生長
["snake", "sunflower", "strawberry"].forEach(function (id) { var s = G.plant(id, "seed"); G.step(s, 24 * 10, true); assert(s.q >= 20); console.log("不管 10 天", id, G.progress(s).name, "品質", s.q | 0, G.needs(s).map(function (n) { return n.name; }).join("、")); });
var f = G.plant("sunflower", "seed"); G.step(f, 240, true); assert(f.q < 45 && !G.done(f));
// 澆太多、施太多會提醒；硬要做會扣品質；收成
var a = G.plant("snake", "sprout"); assert(G.care(a, "water").ask); G.care(a, "water", true); assert(G.needs(a).some(function (n) { return n.key === "wet"; }));
var b = G.plant("strawberry", "sprout"); b.n.K = 90; assert(G.care(b, "k").ask); var q = b.q; G.care(b, "k", true); assert(b.q < q);
b.g = G.total(G.plants.strawberry); assert(G.harvest(b).keep && G.stage(b) === 3); f.g = 1e3; assert(!G.harvest(f).keep);
assert(Object.keys(G.SITE).length === 188); assert(G.fit(G.plant("strawberry", "seed", "terrace3")) === 3 && G.fit(G.plant("strawberry", "seed", "terrace2")) === 2 && G.fit(G.plant("tulip", "seed", "terrace3")) === 2 && G.fit(G.plant("sunflower", "seed", "terrace3")) === 2 && G.fit(G.plant("strawberry", "seed", "terrace")) === 2 && G.fit(G.plant("sunflower", "seed", "terrace2")) === 2 && G.fit(G.plant("sunflower", "seed")) === 3 && G.fit(G.plant("snake", "seed")) === 1);
assert(G.price("snake", "seed") === 24 && G.price("strawberry", "sprout") === 180); 
// 溫室：育苗台發芽較快、只養到幼苗、移植後能長成；雨林床適合觀葉植物；缺光補燈、缺濕開噴霧
["monstera", "orbifolia", "strawberry", "sunflower"].forEach(function (id) { var s = G.plant(id, "seed", "nursery"), t = G.plant(id, "seed", "terrace"), go = function (x, end) { for (var i = 0; i < 200 && !end(x); i++) { G.needs(x).forEach(function (n) { if (n.act) G.care(x, n.act); }); G.step(x, 6, true); } assert(end(x), id + " 沒長好"); };
  go(s, G.ready); assert(!G.done(s) && G.stage(s) === 2); G.step(s, 48, false); assert(G.stage(s) === 2); go(t, function (x) { return G.stage(x) === 2; });
  var a = G.plant(id, "seed", "nursery"); go(a, function (x) { return G.stage(x) === 2; }); assert(a.age <= t.age, id + " 育苗沒有比較快"); G.move(s, id === "strawberry" ? "terrace3" : id === "sunflower" ? "terrace" : "rain"); assert(G.fit(s) === 3, id + " 適合度 " + G.fit(s)); go(s, G.done); console.log("移植後長成", id, days(s) + " 天", s.q | 0); });
var h = G.plant("orbifolia", "sprout", "nursery"); assert(G.needs(h).some(function (n) { return n.act === "mist"; })); G.care(h, "mist"); assert(!G.needs(h).some(function (n) { return n.key === "air"; }) && G.fit(h) === 3);
var l = G.plant("strawberry", "sprout", "rain"); assert(G.needs(l).some(function (n) { return n.act === "lamp"; }) && G.fit(l) === 1); G.care(l, "lamp"); assert(G.fit(l) === 2);
// 5～12 號格：每種植物都有三顆愛心的地方、照提示能長成；放錯類別不能種；獎勵依難度，賺得回種籽錢
var BEST = { cranberry: "terrace3", dahlia: "terrace", geranium: "terrace", marigold: "terrace", cleome: "terrace", gerbera: "terrace", snapdragon: "terrace2", peony: "terrace2", delphinium: "terrace2", iris: "terrace2", daffodil: "terrace2", lavender: "terrace2", tulip: "terrace2", rose: "terrace2", chrysanth: "terrace2", strawberry: "terrace3", blueberry: "terrace3", raspberry: "terrace3", blackberry: "terrace3", cosmos: "terrace", zinnia: "terrace", sunflower: "terrace", burro: "dry", phalaenopsis: "wall", tillandsia: "wall", fiddle: "pot", schefflera: "pot", mango: "dome", coconut: "dome", snake: "dry", hydrangea: "glade", lilyvalley: "glade", foxglove: "glade", navel: "grove", fuyu: "grove", concord: "vine", apple: "orchard", pear: "orchard", cherry: "orchard", peach: "orchard", plum: "orchard", apricot: "orchard" };
Object.keys(BEST).forEach(function (id) { assert(G.can(id, BEST[id])); var s = G.plant(id, "seed", BEST[id]); assert(G.fit(s) === 3, id + " 適合度"); for (var i = 0; i < 200 && !G.done(s); i++) { G.needs(s).forEach(function (n) { if (n.act) G.care(s, n.act); }); G.step(s, 12, true); } assert(G.done(s) && G.stars(s) === 3, id + " " + s.q); console.log(BEST[id], id, days(s) + " 天", s.q | 0); });
assert(!G.can("mango", "rain") && G.can("mango", "nursery") && !G.can("phalaenopsis", "nursery") && !G.can("snake", "wall") && !G.can("snake", "dome") && G.can("snake", "pot"));
var bz = G.plant("burro", "sprout", "rain"); assert(G.needs(bz).some(function (n) { return n.name === "這裡太潮濕"; }) && G.fit(bz) === 1);
var dr = G.plant("snake", "sprout", "dry"), rn = G.plant("snake", "sprout", "rain"); dr.w = rn.w = 95; G.step(dr, 12, false); G.step(rn, 12, false); assert(dr.w < rn.w - 10);
var tr = G.plant("mango", "sprout", "dome"); for (var hv = 0; hv < 8; hv++) { tr.g = 1e3; var h1 = G.harvest(tr); assert(h1.keep && h1.coin === (hv ? 22 : 95) && h1.cost === 0); }
var st4 = G.plant("strawberry", "sprout"), ct = 0; for (;;) { st4.g = 1e3; ct++; if (!G.harvest(st4).keep) break; } assert(ct === 4);
Object.keys(G.plants).forEach(function (id) { assert(G.plants[id].diff >= 1 && ["seed", "sprout"].every(function (k) { var c = G.price(id, k), a = G.reward({ id: id, kind: k, cost: c }, 3, 9), z = G.reward({ id: id, kind: k, cost: c }, 1, 1); return z.coin > c && a.profit >= c * 0.25; }), id + " 投資報酬太低"); });
Object.keys(G.plants).forEach(function (id) { ["env", "do", "more"].forEach(function (k) { assert(G.plants[id].care[k].length === 6); }); }); // 天數：照顧得好時種籽、幼苗都在 3～10 天；每天只照顧一次也不超過 10 天半；重複收成 3 天；舊存檔換算後階段與比例不變
Object.keys(G.plants).forEach(function (id) { var c = G.pace(id); assert(c.seed <= 10 && c.sprout >= 3, id); var a = G.can(id, "terrace") ? BEST[id] || ({ monstera: "rain", orbifolia: "rain" })[id] || "terrace" : BEST[id];
  ["seed", "sprout"].forEach(function (k) { var s = G.plant(id, k, a), n = 0, look = function () { G.needs(s).forEach(function (x) { if (x.act) G.care(s, x.act); }); }; look(); while (!G.done(s) && n < 30) { G.step(s, 24, true); n++; look(); } assert(n >= 3 && n <= 11, id + k + n); console.log("每天看一次", id, k, n + " 天", "品質", Math.round(s.q), "・全速 " + c[k] + " 天"); }); });
var ov = G.plant("strawberry", "seed"); ov.g = 36; delete ov.v; G.upgrade(ov); assert(G.stage(ov) === 2 && Math.abs(G.progress(ov).part - 0.5) < 0.01); // 收益平衡：15 格種滿、三星、從種籽開始，平均每天的利潤要接近釣魚（一天全賣約 130）
[0, 5].forEach(function (m) { var ids = Object.keys(G.plants), a = ids.reduce(function (n, id) { return n + G.reward({ id: id, kind: "seed" }, 3, m).profit / G.pace(id).seed; }, 0) / ids.length * 15; console.log("15 格每天利潤 熟練 " + m + "：" + Math.round(a)); assert(a > 100 && a < 175); });
["concord", "apple", "mango"].forEach(function (id) { var v = G.plant(id, "sprout", BEST[id]); for (var i = 0; i < 9; i++) { v.g = 1e3; assert(G.harvest(v).keep, id + " 要能一直收成"); } });
assert(G.home("apple").name === "梯田第 7～8 層" && G.fit(G.plant("apple", "seed", "grove")) === 2 && G.fit(G.plant("navel", "seed", "orchard")) === 2 && G.fit(G.plant("mango", "seed", "orchard")) === 2 && !G.can("rose", "orchard") && !G.can("apple", "terrace3") && Object.keys(G.plants).length === 44);
// 梯田高低層：種錯層只慢一點，品質一樣能到三顆星
[["tulip", "terrace"], ["cosmos", "terrace2"], ["cosmos", "terrace3"], ["rose", "terrace3"], ["blueberry", "terrace2"]].forEach(function (q) { var s = G.plant(q[0], "seed", q[1]), n = 0; while (!G.done(s) && n++ < 30) { G.needs(s).forEach(function (x) { if (x.act) G.care(s, x.act); }); G.step(s, 24, true); } assert(G.done(s) && G.stars(s) === 3 && n <= G.pace(q[0]).seed * 1.35 + 1, q[0] + " " + n); console.log("種錯層", q.join(), n + " 天", G.home(q[0]).name); });
// 森林高台：果樹、葡萄、林地花各有自己的格子；樹蔭下不能開燈；同時最多 MAX 株
assert(G.can("mango", "grove") && !G.can("concord", "grove") && G.can("concord", "nursery") && !G.can("concord", "terrace") && !G.can("navel", "glade") && !G.can("hydrangea", "vine"));
assert(G.fit(G.plant("mango", "seed", "grove")) === 2 && G.fit(G.plant("fuyu", "seed", "dome")) === 2 && G.fit(G.plant("navel", "seed", "dome")) === 3);
var gl = G.plant("sunflower", "sprout", "glade"); assert(G.needs(gl).some(function (n) { return n.key === "dark" && n.act === ""; }));
[0, 5].forEach(function (m) { var nBed = { terrace: 6, terrace2: 6, terrace3: 6, orchard: 4, rain: 2, dry: 2, wall: 2, pot: 2, dome: 2, grove: 3, vine: 2, glade: 3 }, all = []; Object.keys(nBed).forEach(function (a) { var best = 0; Object.keys(G.plants).forEach(function (id) { if (!G.can(id, a) || G.fit(G.plant(id, "seed", a)) < 3) return; var P = G.plants[id], v = G.reward({ id: id, kind: "seed", crops: P.again && P.kind ? 1 : 0 }, 3, m).profit / (P.again && P.kind ? 3 : G.pace(id).seed); best = Math.max(best, v); }); for (var i = 0; i < nBed[a]; i++) all.push(best); });
  var sum = all.sort(function (x, y) { return y - x; }).slice(0, G.MAX).reduce(function (x, y) { return x + y; }, 0); console.log("最會選的玩家，每天利潤 熟練 " + m + "：" + Math.round(sum)); assert(sum < 205); });
console.log("OK");
