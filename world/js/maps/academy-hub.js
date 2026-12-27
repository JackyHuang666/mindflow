/*!
 * 地圖：身心智慧學院・全景（依「遊戲主畫面」與 3D 分鏡 1、2、6 重建）
 *
 * 配置（俯視，北方＝畫面上方＝ -Z）：
 *   南：觀景台 → 雲端步道 → 能量核心廣場（旋轉地球）→ 大階梯 → 中央聖殿（智慧殿堂）
 *   西：智慧村（玻璃圓頂、冥想光影）、西北：養生村（玻璃圓頂、蓮花池）
 *   東：共創村（紫色圓頂）、東北：導師村（金色殿堂）→ 世界樹、東南：圓滿村（櫻花金殿）
 * 單位：配置單位 × scale（5）＝公尺（2026-11-29 由 10 縮小為 5）。浮島、建築、廣場、道路依 scale 放大；欄杆、台階、路燈、地磚、小草維持真人尺寸（角色身高約 1.7 公尺）。
 * 所有座標集中在這個檔案，調整配置不用改程式。
 */
(function (w) {
  "use strict";
  var MW = w.MFWorld, SC = 5;   // 地圖比例：建築、浮島、廣場、道路 × SC；欄杆、台階、路燈、樹等維持真人尺寸

  MW.maps["academy-hub"] = {
    title: "身心智慧學院・3D 全景",
    scale: SC,
    spawn: { x: 0, z: 33.6 * SC, yaw: Math.PI },
    sky: { top: "#2a74d8", mid: "#86c4ff", horizon: "#eef7ff" },
    fog: { color: "#dcecfb", near: 90, far: 420 },
    sun: { dir: [-0.35, 0.8, 0.55], color: "#fff0d6", intensity: 1.75 },
    // 進場空拍：[鏡頭 x, y, z, 看向 x, y, z]；最後一點＝玩家身後的跟隨鏡頭位置（銜接不跳動）
    intro: { dur: 14, path: [[-390.0,290.0,480.0,0.0,40.0,-100.0],[-150.0,210.0,290.0,0.0,40.0,-90.0],[130.0,170.0,130.0,-20.0,60.0,-150.0],[220.0,140.0,-60.0,160.0,70.0,-225.0],[60.0,100.0,0.0,0.0,50.0,-150.0],[10.0,20.0,165.0,0.0,10.0,100.0],[0.0,3.15,171.1,0.0,1.17,168.0]] },
    build: function (c) {
      c.realMode = !!c.realPlaza;   // 寫實模式：c.tree / c.bush 改用寫實樹與灌木
      var PI = Math.PI;
      c.environment({ seed: 77, seaY: -32 });

      /* ---------- 中央浮島（只是外觀，可走的範圍由廣場、階梯、平台決定） ---------- */
      var PFX = !!(c.realPlaza && c.plazaGround); if (PFX) c._fxPlaza = [0, 0, 57.05];   // 主廣場草坡與新鋪面（world-ground-fx.js）
      c.island({ x: 0, z: -12, r: 18.4, h: -0.25, sz: 1.35, walk: false, rail: false, grass: true, noTop: PFX, noBlades: PFX, depth: 30, seed: 3, rockIn: 0.955, lawnR: PFX ? 0.985 : 1,
        falls: c.realSheet && c.realMode && c.art.pcgValley ? [] : [{ a: PI * 0.92, w: 5, len: 26 }, { a: PI * 0.08, w: 5, len: 26 }, { a: PI * 0.62, w: 3, len: 22 }, { a: PI * 0.38, w: 3, len: 22 }] });   // 寫實版：東西兩側由河谷取代；南側兩道沒有水源、懸在島緣外，不放

      /* ---------- 觀景台 → 雲端步道 → 能量核心廣場 ---------- */
      var bal = c.island({ x: 0, z: 34, r: 5.6, h: 0, rim: 0.7, pave: 0, rail: false, grass: false, depth: 10, seed: 8, lamps: 0, falls: PFX ? [] : [{ a: PI / 2, w: 2.2, len: 16 }] });
      var GLW = c.realMats && c.fxGlowU ? w.MFWorld.GLOW : null;   // 石縫光帶（夜間照明）：道路、橋、廣場暖金，村莊圓環用各自的元素色
      var road = c.bridge({ pts: [[0, 29.4, 0], [0, PFX ? 11.1 : 11.6, 0]], w: 4.4, lampEvery: 6, tag: "road", real: !!c.realMats, glow: GLW && GLW.road });
      var S = c.S, T = c.TS;
      // 入口觀景台（寫實版試做區）：大理石廣場與步道、鏤空護欄、藍寶石水晶燈、金邊花台、櫸木老樹、櫻花樹（world-real.js）
      if (c.realEntrance) c.realEntrance({ x: 0, z: 34 * S, h: 0, r: 5.6 * S, R: 6.3 * S, reg: bal, plazaR: 1.2 * S, aveW: 1.2 * S, aveTo: 34 * S - 5.6 * S,
        trees: [{ x: -0.85 * S, z: 31.8 * S, kind: "cherry" }, { x: 0.95 * S, z: 30.2 * S, kind: "cherry" }, { x: 1.35 * S, z: 33 * S, kind: "zelkova" }, { x: -1.2 * S, z: 30.6 * S, kind: "zelkova" }] });
      // 雲端步道（寫實版）：大理石橋面、鏤空護欄與水晶燈、兩側花台與林蔭（中央的蓮花地紋保留）
      if (c.realBoulevard) c.railJobs.unshift(function () { c.realBoulevard({ x: 0, z0: 29.4 * S, z1: 11.6 * S, w: 4.4 * S, h: 0, reg: road, glow: !!GLW, skip: [[20 * S, 22]] }); });   // 等所有通道建好後再放（才知道哪裡要留空）
      var plaza = c.phys.addCircle(0, 0, 11 * S, 0, "plaza");
      c.cyl("stoneDark", 0, -0.35 * S, 0, 11.4 * S, 11.6 * S, 0.7 * S, 96, { cast: false });
      var REAL = !!c.realPlaza, beds = [];
      if (!REAL) {
        c.put(c.geo("disc96", function () { var g = new c.THREE.CircleGeometry(1, 96); g.rotateX(-PI / 2); return g; }), "pave", 0, 0.005, 0, 0, 11 * S, 1, 11 * S, { cast: false });
        c.railJobs.push(function () { c.railCircle(plaza, 0, 0, 11 * S + 0.1, 0, 24); });
      }
      c.globeFountain({ x: 0, y: 0, z: 0 });
      // 步道中央的蓮花地紋
      var lotus = new c.THREE.Mesh(new c.THREE.PlaneGeometry(3.6 * S, 3.6 * S), new c.THREE.MeshBasicMaterial({ map: c.tex.lotus(), transparent: true, depthWrite: false }));
      lotus.rotation.x = -PI / 2; lotus.position.set(0, 0.03, 20 * S); c.live.add(lotus);
      // 廣場四角的花台（花台邊高度維持真人尺寸，坐得上去的高度）
      [PI * 0.25, PI * 0.75, PI * 1.25, PI * 1.75].forEach(function (a) {
        var x = Math.cos(a) * 8.3 * S, z = Math.sin(a) * 8.3 * S, rr = 1.25 * S;
        if (REAL) beds.push({ x: x, z: z, r: rr, kind: a < PI ? "cherry" : "zelkova" });
        else {
          c.cyl("stone", x, 0.3, z, rr - 0.1 * S, rr, 0.6, 48); c.flowerBed(x, 0.55, z, rr * 0.9, a < PI ? "pink" : "flower");
          c.tree(x, 0.6, z, 1.1 * T, a < PI ? "pink" : "round"); c.tree(x + rr * 0.45, 0.6, z - rr * 0.3, 0.7 * T, a < PI ? "pink" : "round", false, true); c.tree(x - rr * 0.4, 0.6, z + rr * 0.4, 0.75 * T, "round", false, true);
        }
        c.phys.addCircleObstacle(x, z, rr, -0.5, 0.75);
      });
      // 能量核心廣場（寫實版）：大理石鋪面、金色鑲嵌圓紋、鏤空護欄與水晶燈、四角寫實花圃（南側櫻花、北側櫸木）
      if (REAL) c.realPlaza({ x: 0, z: 0, R: 11 * S, h: 0, reg: plaza, beds: beds, paveMat: PFX ? c.fxPave({ x: 0, z: 0, spokes: 16, bands: [["slab", 14, 26], ["strip", 26, 26.25], ["set", 26.25, 27.85], ["strip", 27.85, 28.1], ["slab", 28.1, 40], ["strip", 40, 40.25], ["set", 40.25, 41.85], ["strip", 41.85, 42.1], ["ash", 42.1, 54.6], ["strip", 54.6, 54.85], ["set", 54.85, 57.1]], glow: GLW ? { col: GLW.road, r: [54.725, 40.125, 26.125] } : undefined }) : null, paveR: PFX ? 57.05 : 0 });
      if (PFX) { c.box("stoneDark", 0, -1.04, 57.2, 4.4 * S, 1.99, 2.4, 0, { cast: false }); c.plazaGround({ x: 0, z: 0, R: 57, glow: GLW ? { col: GLW.road, r: 54.725, seg: [[-57, 6.5, -80, 4.5, 7.53], [57, 9.8, 75, 15, 7.53]] } : null, y0: -0.04, slope: 9, zMin: -92, isle: { x: 0, z: -12 * S, rx: 20 * S * 0.985, rz: 20 * S * 1.35 * 0.985, y: -0.25 * S - 0.04 } }); c.phys.later(function (p) { p.addCircle(0, 0, 57, 0, "plaza"); }); }

      /* ---------- 大階梯 → 聖殿平台 → 中央聖殿（寫實版：白大理石台階＋金線、大理石平台、鏤空護欄與水晶燈、寫實柏樹） ---------- */
      // 三段大階梯：中央階梯 → 第一平台 → 左右兩道側階梯 → 第二平台 → 中央階梯 → 聖殿平台
      c.ramp({ x: 0, z: -11.55, w: 6, d: 2.1, h0: 0.7, h1: 0, tag: "stairs", real: REAL });
      c.terrace({ x: 0, z: -14.275, w: 15, d: 3.35, h: 0.7, tag: "landing1", axis: true, railSkip: ["n"], real: REAL });
      [-1, 1].forEach(function (sd) { c.ramp({ x: sd * 4.6, z: -15, w: 2.6, d: 2.0, h0: 1.5, h1: 0.7, tag: "stairs2", real: REAL }); });
      [-1, 1].forEach(function (sd) { if (REAL) c.realCypress(sd * 2.2 * S, 0.7 * S, -15.4 * S, 15, 2.1, 70 + sd); else c.tree(sd * 2.2 * S, 0.7 * S, -15.4 * S, 0.8 * T, "cypress", true); });
      var emb = new c.THREE.Mesh(new c.THREE.CircleGeometry(3.6, 48), new c.THREE.MeshBasicMaterial({ map: c.tex.emblem("sun", "#ffe39a"), transparent: true, depthWrite: false }));
      emb.position.set(0, 0.7 * S + 4.2, -16 * S + 0.6); c.live.add(emb);                                   // 第二平台擋土牆上的金色徽章
      c.terrace({ x: 0, z: -17.775, w: 15, d: 3.55, h: 1.5, tag: "landing2", axis: true, railSkip: ["n"], real: REAL });
      c.ramp({ x: 0, z: -18.5, w: 5, d: 2.2, h0: 2.4, h1: 1.5, tag: "stairs3", real: REAL });
      var terr = c.terrace({ x: 0, z: -27.8, w: 34, d: 16.4, h: 2.4, tag: "terrace", axis: true, real: REAL });
      // 平台邊緣的隱形擋牆（高的一層不能直接跳到低的一層；階梯口留空）
      var ledge = function (x0, x1, z, h) { c.phys.addBoxObstacle((x0 + x1) / 2 * S, z * S + 0.2, (x1 - x0) * S, 0.4, 0, h * S - 0.5, h * S + 2); };
      ledge(-7.5, -5.9, -16, 1.5); ledge(-3.3, 3.3, -16, 1.5); ledge(5.9, 7.5, -16, 1.5);
      ledge(-7.5, -2.5, -19.6, 2.4); ledge(2.5, 7.5, -19.6, 2.4);
      var HALL2 = REAL && !/[?&]hall=1\b/.test(location.search);   // 設定圖版聖殿（預設；網址加 ?hall=1 可看舊版）
      var pal = c.palace({ x: 0, y: 2.4, z: -23, v2: HALL2 });
      if (HALL2) [-1, 1].forEach(function (sd) {   // 8 字形雙層階梯的下層：聖殿平台兩側往前伸出中段平台 → 弧形階梯往內、往前下到能量核心廣場
        c.terrace({ x: sd * 12.5, z: -17.6, w: 9, d: 4, h: 2.4, tag: "terraceX", real: REAL });
        if (c.realCurveStair) c.realCurveStair({ pts: [[sd * 13, -15.7], [sd * 13.4, -12.6], [sd * 11.2, -9.0], [sd * 7.4, -8.2]].map(function (q) { return [q[0] * S, q[1] * S]; }), h0: 2.4 * S, h1: 0, w: 1.9 * S, tag: "plazaStair" });
      });
      c.label(0, 2.4 + 33, -31, "智慧殿堂", "中央聖殿", "#9fe9ff");
      c.portal({ id: "hallin", name: "智慧殿堂", sub: "整合心智、精神、策略與團隊智慧", x: pal.door[0], z: pal.door[1] + 0.4, r: 3.4 });
      (HALL2 ? [] : [-15, -11.5, -7.5, 7.5, 11.5, 15]).forEach(function (x, i) { if (REAL) c.realCypress(x * S, 2.4 * S, -20.6 * S, 15, 2.1, 80 + i); else c.tree(x * S, 2.4 * S, -20.6 * S, 0.8 * T, "cypress", true); });

      /* ---------- 西：智慧村（水學院） ---------- */
      // 浮島放大到半徑 11.5、往西移 1.5（主殿後方留出可繞行的步道）
      // 靜心空間：扁長玻璃殼主殿＋前方玻璃圓頂冥想光門＋層疊水池；島緣多道大瀑布
      // 2026-12-20 依參考圖調整（示意）：往西移、降到廣場下方 6 公尺、土地加大（可走半徑 14）；北緣伸到養生村崖下，
      // 養生村南緣的瀑布落進北邊的水潭 → 分成東西兩條河繞著主殿 → 在島的正南方匯流，從島緣形成一道垂直落下的大瀑布
      // 各村專屬石材（使用者提供的 10 款之中）；vBands：半徑 30 公尺的村莊圓形鋪面分圈
      var LOC = { water: { d: "pave_moss_diff_1k.jpg", n: "pave_moss_nr_1k.jpg", per: [3.2, 3.2], tint: [0.86, 0.84, 0.92], sat: 0.6 },   // 智慧村：長苔灰磚
        earth: { d: "pave_slate_diff_1k.jpg", n: "pave_slate_nr_1k.jpg", per: [4.8, 2.4], tint: [1.05, 1.02, 1.50], sat: 0.85 },          // 養生村：彩色板岩
        wind: { d: "pave_fieldstone_diff_1k.jpg", n: "pave_fieldstone_nr_1k.jpg", per: [4.8, 2.4], tint: [1.05, 1.00, 1.50], sat: 0.5 },  // 共創村：深色石
        fire: { d: "pave_sandstone_diff_1k.jpg", n: "pave_sandstone_nr_1k.jpg", per: [3.6, 3.6], tint: [1.10, 1.12, 1.50], sat: 0.85 },   // 導師村：暖色砂岩
        light: { d: "pave_cobble_diff_1k.jpg", n: "pave_cobble_nr_1k.jpg", per: [3.6, 3.6], tint: [1.22, 1.25, 1.75], sat: 0.75 } };      // 圓滿村：米黃圓石
      // 村莊圓形鋪面：vx, vz 中心、vr 半徑（地圖單位）
      var vPave = function (vx, vz, vr, loc, spokes, glow) { return PFX ? c.fxPave({ x: vx * S, z: vz * S, spokes: spokes, loc: loc, bands: vBandsR(vr * S), glow: glow ? { col: glow, r: [vr * S - 2.075, 13.875] } : undefined }) : REAL ? c.realPaveMat(vr * S) : undefined; };
      var vBandsR = function (R) { return [["slab", 0, 12], ["strip", 12, 12.25], ["set", 12.25, 13.75], ["strip", 13.75, 14], ["loc", 14, R - 2.2], ["strip", R - 2.2, R - 1.95], ["set", R - 1.95, R + 0.1]]; };
      var WX = -36, WZ = 0.5, WH = -1.2, WR = 14, WRim = 2.6, WE = 0.8, WB = WX + Math.sqrt(WR * WR - WE * WE) - 0.1, WP = WX + 5.9;   // WB：橋跨過島緣的位置；WP：橋接到磁磚地面的位置
      c.layoutMoves = (c.layoutMoves || []).concat([{ x0: -29.5 * S, z0: 6 * S, r: 13.1 * S, dx: -5.5 * S, dy: -1.6 * S, dz: 0 }, { x0: -35 * S, z0: 6 * S, r: 13.1 * S, dx: (WX + 35) * S, dy: 0, dz: (WZ - 6) * S }]);   // 佈置模式擺在舊島上的物件跟著島移動（兩次調整依序套用）
      // 2026-12-20 依參考圖：河面加寬（東支 16 公尺、西支 13 公尺），東西兩支各自流到島緣，形成兩道垂直落下的瀑布（東南緣、西南緣）
      // 2026-12-20 依使用者標記：西支（北 → 西繞主殿 → 南，寬約 21 公尺）在南緣偏東流出；東支（北 → 東、經過拱橋下 → 東南，寬約 18 公尺）在東南緣流出；兩道瀑布都在南緣、中間隔一段陸地
      var WRd = 10.8, WRw = 2.0, WRe = 3.6, WRwst = 4.2, WFe = PI * 0.25, WFwst = PI * 0.42, WFw = 4.0, WFw2 = 4.4;
      var WF = [{ a: WFe, w: WFw * 0.95 + 0.25, vert: true, real: true }, { a: WFwst, w: WFw2 * 0.95 + 0.25, vert: true, real: true }];
      var pol = function (a, r) { return [Math.cos(a) * r, Math.sin(a) * r]; };
      var arcR = function (a0, a1, r0, r1) { var pts = [], n = Math.max(3, Math.ceil(Math.abs(a1 - a0) / 0.16)); for (var i = 0; i <= n; i++) { var t = i / n, a = a0 + (a1 - a0) * t, rr = r0 + (r1 - r0) * t + (i > 0 && i < n ? Math.sin(i * 1.3) * 0.3 : 0); pts.push(pol(a, rr)); } return pts; };
      var arc = function (a0, a1) { var pts = [], n = Math.max(3, Math.ceil(Math.abs(a1 - a0) / 0.18)); for (var i = 0; i <= n; i++) { var a = a0 + (a1 - a0) * i / n, d = WRd + (i > 0 && i < n ? Math.sin(i * 1.3) * 0.35 : 0); pts.push([Math.cos(a) * d, Math.sin(a) * d]); } return pts; };
      var wm = c.island({ x: WX, z: WZ, r: WR, rim: WRim, h: WH, noTop: REAL && !!c.realRiver, pave: 6, depth: 16, seed: 11, lamps: 0, rail: !REAL, grass: !REAL, paveMat: vPave(WX, WZ, 6, LOC.water, 12, GLW && GLW.water), falls: WF, rimGap: REAL && c.realRiver && c.realSheet && c.art.pcgValley ? [-65 * PI / 180, -7 * PI / 180] : null });
      var WPx = -35.5 - WX, WPz = -26 + 11.5 + 1.6 - WZ + 1.1;                        // 水潭：在養生村南緣瀑布的正下方
      // 2026-12-25 依使用者標記的水流圖：島的東北側是大三角形池塘（養生村、智慧殿堂兩路瀑布在這裡匯流）→ 西支繞主殿、東支經過拱橋下 → 兩道南緣瀑布；河道全部改成挖下去的寫實河道
      var WFLOW = REAL && c.realRiver && c.realSheet && c.waterLand && c.art.pcgValley, WU = function (q) { return [q[0] / S - WX, q[1] / S - WZ]; }, WLAKE = [[-184, -62], [-173, -62], [-158, -61.5], [-146, -66], [-134, -72], [-123, -82], [-118, -93], [-115, -103], [-107, -107], [-99.5, -103], [-98, -92], [-100, -80], [-99, -60], [-99, -40], [-101, -24], [-107, -14], [-116, -12], [-124, -19], [-134, -31], [-146, -42], [-160, -44], [-174, -42], [-185, -41], [-193, -44], [-195, -52], [-192, -60]];
      var WS15 = c.pondStream({ x: WX, z: WZ, h: WH, inflow: [[-177.5, -61], [-106, -100]], ponds: [WFLOW ? { poly: WLAKE.map(WU), d: 1.7 } : Object.assign([WPx, WPz, 1.9, PI * 0.5], { real: true, d: 1.3 })], rivers: WFLOW ? [
        { pts: [WU([-112, -20]), WU([-117, -8]), WU([-121, 6]), pol(PI * 0.12, 11.3), pol(PI * 0.19, 12.8), pol(WFe, WR + WRim - 0.04)], w0: WRe, w1: WFw * 0.95, real: true, lip: WFe },   // 東支
        { pts: arcR(-PI * 0.5 - 0.02, -PI * 1.45, WRd, 11.4).concat([pol(PI * 0.48, 12.8), pol(WFwst, WR + WRim - 0.04)]), w0: WRwst, w1: WFw2 * 0.95, real: true, lip: WFwst }              // 西支
      ] : [
        { pts: [[WPx, WPz + 1.2], [WPx * 0.6, WPz + 2.4], [0, -WRd]], w0: WRe * 0.85, w1: WRe, real: true },   // 水潭 → 河道北端
        { pts: arcR(-PI * 0.5, PI * 0.12, WRd, 11.0), w0: WRe, w1: WRe },
        { pts: [pol(PI * 0.12, 11.0), pol(PI * 0.19, 12.8), pol(WFe, WR + WRim - 0.04)], w0: WRe, w1: WFw * 0.95 },
        { pts: arcR(-PI * 0.5, -PI * 1.45, WRd, 11.4), w0: WRwst, w1: WRwst },
        { pts: [pol(-PI * 1.45, 11.4), pol(PI * 0.48, 12.8), pol(WFwst, WR + WRim - 0.04)], w0: WRwst, w1: WFw2 * 0.95 }
      ] });
      if (WFLOW) c.waterLand({ h: WH * S, field: WS15.field, core: { x: WX * S, z: WZ * S, R: (WR + WRim) * S }, depth: 24, seed: 61, bushes: 18,   // 大池塘超出圓形島的部分：補一塊土地
        outline: [[-160, -67], [-146, -71.5], [-133, -78.5], [-124, -92], [-123, -107], [-119, -117], [-95.5, -117], [-94, -104], [-93, -90], [-91.5, -70], [-91, -45], [-92, -22], [-95, -6], [-104, -3], [-122, -20], [-140, -45]] });
      c.bridge({ pts: [[-10, 1.6, 0], [-11.9, 1.4, 0], [-16, 0.9, 0.55], [WB, WZ - WE, WH + 0.8], [WX + WRd - 0.3, WZ - WE - 0.05, WH + 0.55], [WP + (PFX ? 0.3 : 0), WZ - WE - 0.1, WH]].concat(PFX ? [[WX + 5.4, WZ - WE - 0.1, WH]] : []), w: 3.6, lampEvery: 6, real: REAL, glow: GLW && GLW.road, clip: PFX ? [WX * S, WZ * S, 29.8, WH * S] : null });   // 拱橋：中段拱起，往下跨過島緣與河道，接到主殿前的磁磚地面
      var mind = c.mindHall({ x: WX - 1.5, y: WH, z: WZ + 0.5, rot: PI / 2 });
      c.label(WX - 1.5, WH + 9.5, WZ + 0.5, "智慧村・水學院", "認知覺醒", "#9fe9ff");
      c.portal({ id: "mind", name: "智慧村", sub: "認知覺醒・水學院", x: mind.door[0], z: mind.door[1], r: 3.4 });
      // 智慧村周圍環境（寫實版）：大理石鋪面、寫實草皮與草葉、鏤空護欄與水晶燈、櫸木／柏樹、花叢
      if (REAL) c.realVillage({ glow: GLW ? { road: GLW.road, ring: GLW.water } : null, x: WX * S, z: WZ * S, r: WR * S, R: (WR + WRim) * S, h: WH * S, pave: 6 * S, reg: wm, carve: WS15, railGap: WFLOW, kinds: ["zelkova", "cypress", "zelkova", "cypress"], trees: 7, seed: 111,
        keep: [[WP * S, (WZ - WE - 0.1) * S, mind.door[0], mind.door[1]]] });

      /* ---------- 西北：養生村（地學院） ---------- */
      // 玻璃溫室圓頂殿（兩層白色拱廊）＋前方蓮花倒影池＋北側金頂涼亭＋南側玻璃長廊溫室；島緣多道瀑布
      var PCGV = REAL && c.realRiver && c.pcgValley && c.art.pcgValley, LFS = null, LFR = null;   // 養生村試做 Vision PCG 森林河谷（資料載入失敗時維持原樣）
      var lf = c.island({ x: -35.5, z: -26, r: 11.5, h: 3.2, pave: 6.5, depth: 18, seed: 13, rail: !REAL, grass: !REAL, noTop: !!PCGV, rimGap: PCGV ? [166 * PI / 180, 318 * PI / 180] : null, paveMat: vPave(-35.5, -26, 6.5, LOC.earth, 12, GLW && GLW.earth),
        falls: PCGV ? [{ a: PI * 0.5, w: 2.45, len: 5.2, vert: true, real: true, land: -1.2 - 0.09 }]   // 新土地：只留南緣接智慧村的瀑布（其他島緣瀑布變成陸地內側）
          : [{ a: PI, w: 4, len: 24 }, { a: PI * 0.75, w: 3, len: 20 }, { a: PI * 1.3, w: 3.5, len: 22 }, { a: PI * 0.5, w: 2.6, len: 5.2, vert: true, real: true, land: -1.2 - 0.09 }, { a: PI * 1.5, w: 4, len: 26 }] });
      c.bridge({ pts: [[-16, -24, 2.4], [-19.5, -24.45, 2.85], [-22.2, -24.75, 3.2], [-25.6, -25, 3.2]], w: 3.6, lampEvery: 5, real: REAL, glow: GLW && GLW.road });
      var VWp = [[-96, -150], [-97, -132], [-101, -116], [-106, -101]], VEp = [[86, -189.5], [92, -181], [96.5, -168], [99, -153], [100, -139], [101, -122], [101, -92], [103, -55], [99, -20], [84, 15], [71, 45], [61, 70]], VWl = PCGV && c.splineLine(VWp, 2), VEl = PCGV && c.splineLine(VEp, 2);   // 東、西河谷的中心線（上游的河、分流的支流都接在這條線上）
      var LFW = [-279, -185];   // 新土地西緣：通往後山梯田藥圃的橋頭（公尺）
      if (PCGV) {
        /* 2026-12-21 養生村新土地（Vision PCG 森林河谷資料）：土地往西、往北延伸到智慧殿堂後方，分兩層——中層（和村莊同高 16 m）＋後山森林高台（26 m）。
         * 2026-12-25 水路依使用者標記重排：世界樹池塘 → 兩段瀑布 → 殿堂東北方池塘 A →（往西）殿堂西北方池塘 B → 養生村西側河＋殿堂西側河谷 → 智慧村大池塘；（往南）東側河谷 → 分到中央廣場東側與導師村、共創村、圓滿村 */
        var MD = PCGV.riverMeander, LFp = function (a, rr) { return [Math.cos(a) * rr, Math.sin(a) * rr]; }, LU = function (q) { return [q[0] / S + 35.5, q[1] / S + 26]; };
        var LRM = [[-138, -213], [-155, -216], [-172, -218], [-190, -217], [-210, -210], [-228, -197], [-242, -178], [-247, -158], [-241, -140]];   // 中層河道（公尺）：池塘 B → 主殿西側
        LFR = LRM.map(LU); for (var lq = 0; lq <= 10; lq++) { var lt = lq / 10, la = PI * (0.985 - 0.425 * lt), lm = MD[Math.min(MD.length - 1, Math.round(lt * (MD.length - 1)))]; LFR.push(LFp(la, 10.5 + (lq > 0 && lq < 10 ? lm * 0.5 : 0) + lt * 0.2)); }
        LFR.push(LFp(PI * 0.52, 11.9), [0, 11.5 + 1.6 - 0.04]);
        var LA = [[18, -228], [24, -237], [38, -243], [54, -244], [68, -240], [77, -232], [79.5, -220], [76, -210], [64, -206.5], [48, -208], [32, -212], [20, -219]];   // 池塘 A（殿堂東北方）
        var LB = [[-142, -212], [-134, -223], [-118, -230], [-96, -232.5], [-74, -231], [-56, -225], [-47, -215], [-53, -203], [-70, -195], [-90, -190.5], [-112, -192], [-131, -199]];   // 池塘 B（殿堂西北方）
        LFS = c.pondStream({ x: -35.5, z: -26, h: 3.2, noStone: function (x, z) { return Math.abs(x + 198) < 17 && Math.abs(z + 96.5) < 10.5; }, inflow: [[79, -278]], pass: function (x, z) { return z < -274; },   // 水潭北側的窄路：石頭不擋
          ponds: [{ poly: LA.map(LU), d: 1.7 }, { poly: LB.map(LU), d: 1.7 }, Object.assign([].concat(LU([78, -276.5]), [1.3, 2.0]), { real: true, d: 1.5 })],
          rivers: [{ pts: LFR, w0: 1.1, w1: 2.2, real: true, lip: PI * 0.5 },
            { pts: [[76.5, -271], [73, -262], [67, -253], [60, -240]].map(LU), w0: 1.3, w1: 1.5, real: true },          // 瀑布水潭 → 池塘 A
            { pts: [[24, -224], [8, -227], [-12, -229], [-32, -226], [-52, -217]].map(LU), w0: 1.4, w1: 1.4, real: true },  // 池塘 A → 池塘 B
            { pts: [[-104, -195], [-104, -178], [-99, -163], VWl[0], VWl[1]].map(LU), w0: 1.2, w1: 1.0, real: true, d: 0.95, lip: true },       // 池塘 B → 西側河谷
            { pts: [[74, -214], [77.5, -204], [81.5, -196], VEl[0], VEl[1]].map(LU), w0: 1.2, w1: 1.0, real: true, d: 0.95, lip: true }] });                      // 池塘 A → 東側河谷
        // 跨過河道的兩座橋：西邊通往後山高台與梯田藥圃、殿堂正後方通往北側
        c.bridge({ pts: [[-190 / S, -201 / S, 3.2], [-190 / S, -211.5 / S, 3.62], [-190 / S, -222.5 / S, 3.62], [-190 / S, -233 / S, 3.2]], w: 1.8, lampEvery: 5, real: true, glow: GLW && GLW.road });
        c.bridge({ pts: [[-12 / S, -213.5 / S, 3.2], [-12 / S, -223.5 / S, 3.65], [-12 / S, -234.5 / S, 3.65], [-12 / S, -244 / S, 3.2]], w: 1.8, lampEvery: 5, real: true, glow: GLW && GLW.road });
        c.pcgLand({ data: PCGV, h0: 3.2 * S, h1: 5.2 * S, core: { x: -35.5 * S, z: -26 * S, R: 13.1 * S }, ramp: [-166, -232, -160, -286, 9], seed: 2121,
          outline: [[-238, -112], [-262, -122], [-272, -140], [-282, -170], [-276, -200], [-262, -226], [-246, -246], [-240, -275], [-228, -305], [-202, -326], [-160, -336], [-115, -332], [-75, -326], [-20, -318], [25, -300], [40, -275], [57, -270], [63, -284], [73, -288.5], [84, -286], [89.5, -276], [89.5, -262], [90, -245], [89, -222], [90, -190.6], [70, -181.4], [50, -172], [25, -180], [0, -190], [-25, -189], [-45, -178], [-62, -163], [-85, -150.3], [-107, -149.7], [-120, -162], [-128, -170]],   // 東段：延伸到智慧殿堂正後方；(90,-190.6)–(70,-181.4)、(-85,-150.3)–(-107,-149.7) 是東、西河谷的入口
          plateau: [[-246, -246], [-240, -275], [-228, -305], [-202, -326], [-160, -336], [-115, -332], [-75, -326], [-20, -318], [25, -300], [40, -275], [28, -262], [0, -254], [-40, -248], [-70, -247], [-95, -249], [-140, -254], [-190, -254]],
          fields: [LFS.field], falls: [],
          river: LRM, riverW: 5, gaps: [[LFW[0], LFW[1], 9], [-96, -150, 12], [86, -189, 12], [-190, -217, 17], [-12, -229, 17]], trees: 32, rocks: 50, bushes: 70, bamboo: 3 });
      } else c.pondStream({ x: -35.5, z: -26, h: 3.2, springs: [[2.4, 7.4]], rivers: [{ pts: [[2.4, 7.4], [1.2, 9.4], [0, 11.5 + 1.6 - 0.15]], w0: 1.2, w1: 2.4 }] });   // 南緣瀑布的水源：泉眼 → 小溪 → 島緣（落到下方智慧村的水潭）
      var life = c.wellnessHall({ x: -39.2, y: 3.2, z: -26.2, rot: PI / 2 });
      c.lotusPool({ x: -29.8, y: 3.2, z: -26.2, r: 1.75 });
      c.label(-39.2, 3.2 + 12.5, -26.2, "養生村・地學院", "覺察之門", "#c9ffb0");
      if (!life.open) c.portal({ id: "gate", name: "養生村", sub: "覺察之門・地學院", x: life.door[0], z: life.door[1], r: 3.4 });

      /* ---------- map_15 養生村・後山梯田藥圃（50 地圖總藍圖原訂：中心 {−275, 22, −368}、半徑 42、L1；與養生村相鄰） ---------- */
      // 2026-12-20 面積加大為 5 倍（半徑 42 → 94）：沿藍圖原本的方向往外推，和養生村保持約 12.5 公尺的間距
      // 島頂＝使用者提供的模型（中央岩峰＋草坡），島底＝浮島近景岩石；岩峰南面八層梯田（每層一種藥草）＋石階；一座拱橋從養生村西北緣過來
      if (c.terraceHill) {
        var R15 = 42 * Math.sqrt(5), K15 = R15 / 42, Lx = -35.5 * S, Lz = -26 * S, LR = 13.1 * S;            // 養生村中心與島緣半徑（公尺）
        var d15 = Math.hypot(-275 - Lx, -200 - Lz), u15 = [(-275 - Lx) / d15, (-200 - Lz) / d15], D15 = LR + R15 + 12.5 + (PCGV ? 65 : 0);   // 養生村新土地往西北延伸：藥圃跟著外移 65 公尺
        var H15 = { x: Lx + u15[0] * D15, z: Lz + u15[1] * D15, y: 22, r: R15 };          // 公尺（引擎座標）
        var bh = c.terraceHill({ x: H15.x, z: H15.z, y: H15.y, r: H15.r, rot: 0, depth: 75 * K15, terr: { a0: 0.95, a1: 2.25, rIn: 13 * K15, rOut: 31 * K15, tiers: 8, stairA: PI * 0.5, clear: window.MFWorld.garden ? [PI * 0.5 - 0.235, PI * 0.5 - 0.04] : null } });
        if (bh) {
          c.garden15 = { x: H15.x, z: H15.z, r: 28.9 * K15, y: bh.tiers[0], a: PI * 0.5 - 0.137 };      // 種植園圃（world-garden.js）：第 1 層、石階東側
          var aB = PCGV ? Math.atan2(LFW[1] - H15.z, LFW[0] - H15.x) : Math.atan2(Lz - H15.z, Lx - H15.x), L15 = [H15.x + Math.cos(aB) * (R15 - 9), H15.z + Math.sin(aB) * (R15 - 9)], S15 = PCGV ? [LFW[0] + Math.cos(aB) * 3, LFW[1] + Math.sin(aB) * 3] : [Lx - Math.cos(aB) * 53, Lz - Math.sin(aB) * 53];
          var yL = bh.ground(L15[0], L15[1]); if (yL == null) yL = H15.y; for (var w15 = -6; w15 <= 6; w15 += 2) { var g15 = bh.ground(L15[0] - Math.sin(aB) * w15, L15[1] + Math.cos(aB) * w15); if (g15 != null) yL = Math.max(yL, g15 + 0.02); }   // 橋寬範圍內最高的地面：橋面不會被草皮蓋住
          c.bridge({ pts: [[S15[0] / S, S15[1] / S, 3.2], [(S15[0] - Math.cos(aB) * 11) / S, (S15[1] - Math.sin(aB) * 11) / S, 3.23], [(S15[0] + L15[0]) / 2 / S, (S15[1] + L15[1]) / 2 / S, (3.2 * S + yL) / 2 / S + 0.25], [L15[0] / S, L15[1] / S, yL / S]], w: 2.6, lampEvery: 5, real: REAL, glow: GLW && GLW.road });
          c.label(H15.x / S, bh.tiers[bh.tiers.length - 1] / S + 8, (H15.z + 22 * K15) / S, "養生村・後山梯田藥圃", "藥草梯田", "#c9ffb0");
          c.warp15 = [H15.x + Math.cos(aB) * (R15 - 12), H15.z + Math.sin(aB) * (R15 - 12), yL, H15.x / S, (H15.z + (31 * K15 + 3.6)) / S];   // GM 地圖傳送：橋頭上島的地方；面向梯田石階的坡底
        }
      }

      /* ---------- 東：共創村（風學院，紫色圓頂） ---------- */
      // 紫色玻璃大穹頂宮殿（兩層白色拱廊、三拱門廊）＋列柱翼廊與紫頂八角涼亭＋水晶燈座、蓮花池、紫色法陣；島緣多道瀑布
      // 2026-12-25 水流：導師村的河落進北緣水潭 → 沿村莊西側往南 → 西南緣瀑布 → 圓滿村
      var EV = WFLOW && PCGV, CFa = 122 * PI / 180, MFa = 119.4 * PI / 180, YFa = -158.5 * PI / 180, VU = function (cx, cz) { return function (q) { return [q[0] / S - cx, q[1] / S - cz]; }; }, rimP = function (a, R) { return [Math.cos(a) * (R - 0.04), Math.sin(a) * (R - 0.04)]; };
      var co = c.island({ x: 29.5, z: 4, r: 10.5, h: 0.4, pave: 6, depth: 15, seed: 17, rail: !REAL, grass: !REAL, noTop: !!EV, paveMat: vPave(29.5, 4, 6, LOC.wind, 8, GLW && GLW.wind),
        falls: EV ? [{ a: CFa, w: 1.25, len: 2, vert: true, real: true, land: -0.09 }] : [{ a: 0, w: 4, len: 20 }, { a: PI * 0.3, w: 3, len: 16 }, { a: -PI * 0.25, w: 3, len: 17 }, { a: PI * 0.55, w: 3.5, len: 20 }, { a: -PI * 0.55, w: 3.5, len: 20 }] });
      var CFS = EV ? c.pondStream({ x: 29.5, z: 4, h: 0.4, ponds: [Object.assign([].concat(VU(29.5, 4)([138.3, -32.5]), [1.05, 2.6]), { real: true, d: 1.2 })],
        rivers: [{ pts: [[136, -31.5], [126, -29], [114.5, -21], [107, -9], [104.5, 6], [104.5, 22], [104.8, 36], [106.5, 50], [110.5, 62]].map(VU(29.5, 4)).concat([rimP(CFa, 12.1)]), w0: 1.0, w1: 1.0, real: true, lip: CFa }] }) : null;
      c.bridge({ pts: EV ? [[10, 1.6, 0], [11.9, 2.05, 0], [15, 3, 0.35], [19.6, 3.75, 0.82], [22, 3.95, 0.82], [24.2, 4, 0.4]] : [[10, 1.6, 0], [15, 3, 0.2], [20.5, 3.8, 0.4]], w: 3.6, lampEvery: 6, real: REAL, glow: GLW && GLW.road });
      var chess, coHall = function () { return c.cocreateHall({ x: 30.2, y: 0.4, z: 4, rot: -PI / 2 }); };
      if (c.farZone && /[?&]far=1(&|$)/.test(location.search)) chess = c.farZone({ id: "co-hall", name: "共創村", x: 30.2 * S, z: 4 * S, near: 95, out: 115, build: coHall });   // 樣本（?far=1）：遠處用低面數版，走近才建完整版
      else chess = coHall();
      [-1, 1].forEach(function (sd) { c.lotusPool({ x: EV ? 23.9 : 22.8, y: 0.4, z: 4 + sd * 4.9, r: EV ? 1.15 : 1.5, simple: true }); });
      c.label(30.2, 0.4 + 12, 4, "共創村・風學院", "智慧棋局", "#d9b8ff");
      c.portal({ id: "chess", name: "共創村", sub: "智慧棋局・風學院", x: chess.door[0], z: chess.door[1], r: 3.4 });

      /* ---------- 東北：導師村（火學院，金色殿堂）→ 世界樹 ---------- */
      // 知識殿堂：奶油金色多山牆莊園＋金色穹頂火焰尖頂；門前發光法陣與小水池；島緣多道瀑布
      // 2026-12-25 水流：東側河谷的分流點（同樣 Y 12）→ 從西北緣流進村莊 → 沿西側往南 → 南緣瀑布 → 共創村
      var mt = c.island({ x: 35, z: -20, r: 12.5, h: 2.4, pave: 6, depth: 16, seed: 19, rail: !REAL, grass: !REAL, noTop: !!EV, rimGap: EV ? [-164 * PI / 180, -144 * PI / 180] : null, paveMat: vPave(35, -20, 6, LOC.fire, 12, GLW && GLW.fire), falls: EV ? [{ a: MFa, w: 1.25, len: 10, vert: true, real: true, land: 0.31 }] : [{ a: 0, w: 4, len: 22 }, { a: PI * 0.2, w: 3, len: 18 }, { a: -PI * 0.3, w: 3.5, len: 20 }, { a: PI * 0.45, w: 2.6, len: 16 }] });
      var VEh = EV ? VEl.reduce(function (b, q, k) { return Math.hypot(q[0] - 100.5, q[1] + 129) < Math.hypot(VEl[b][0] - 100.5, VEl[b][1] + 129) ? k : b; }, 0) : 0, VEm = EV ? VEl.slice(1, VEh + 1) : null;   // 東河谷分流段：和導師村的河畫成同一片水面
      var MFS = EV ? c.pondStream({ x: 35, z: -20, h: 2.4, noStone: function (x) { return x < 109; }, rivers: [{ pts: VEm.map(VU(35, -20)), w0: 1.0, w1: 1.0, real: true, d: 0.95, lip: true }, { pts: [[100, -141.5], [104.5, -137.8], [110.5, -134], [117.5, -127.5], [122.5, -115], [123, -101], [124, -86], [129.5, -70], [136, -55]].map(VU(35, -20)).concat([rimP(MFa, 14.1)]), w0: 1.0, w1: 1.0, real: true, lip: MFa }] }) : null;
      if (EV) c.waterLand({ h: 2.4 * S, field: MFS.field, core: { x: 35 * S, z: -20 * S, R: 14.1 * S }, depth: 16, seed: 67, bushes: 5, outline: [[106.5, -146], [113, -142.8], [121, -140], [124, -132], [120, -122], [112, -118], [107, -121]] });   // 河谷與村莊之間的小塊土地
      c.bridge({ pts: EV ? [[16, -22, 2.4], [20, -21.6, 2.4], [23.3, -21.15, 2.85], [25.9, -20.95, 2.85], [28.4, -20.8, 2.4]] : [[16, -22, 2.4], [19.6, -21.5, 2.4], [24, -21, 2.4]], w: 3.6, lampEvery: 5, real: REAL, glow: GLW && GLW.road });
      var mentor = c.mentorHall({ x: 35.4, y: 2.4, z: -20, rot: -PI / 2 });
      c.label(35.4, 2.4 + 15, -20, "導師村・知識殿堂", "心智突破", "#ffd58a");
      c.portal({ id: "mentor", name: "導師村", sub: "心智突破・火學院", x: mentor.door[0], z: mentor.door[1], r: 3.4 });

      // 世界樹＋浮島（使用者提供的「世界樹與浮島.glb」，2026-12-24 取代舊的樹與浮島）：實際公尺比例，島寬約 235 m、模型 0＝Y 60；
      // 島比舊的大（舊 136 m），中心由 (160, -225) 往東北移到 (202, -300)，避開導師村與養生村新土地。載入失敗或 ?wt=old 時用舊版
      // 2026-12-27 光梯移到導師村北緣（使用者圈選的位置，正對世界樹浮島南端）：島頂只需要一小段短橋；導師村側用石板路（MROAD，realVillage 的 roads）接到圓形鋪面
      var MLIFT = [171, -165.5], MROAD = [[158.8, -118.4], [155.2, -122.5], [151.4, -127.6], [150.6, -137], [156, -148.5], [165, -156.5], [170.2, -161.5], [171, -166]];
      var wt = null, tree = null, TX = 32, TZ = -45, TLY = 44, TISLE = c.worldTreeIsle && c.art.worldIsle ? c.worldTreeIsle({ x: 202, z: -300, y: 60, rot: -44.4 * PI / 180, from: MLIFT, water: EV ? { land: 3.2 * S - 0.45 } : null }) : null;
      if (!TISLE) c.bridge({ pts: [[26.5, -26.2, 2.4], [24.6, -27.9, 2.4], [22.62, -29.65, 2.4]], w: 1.8, lampEvery: 5, real: REAL, glow: GLW && GLW.road });   // 導師村 → 光梯
      c.treeIsle = TISLE;
      if (TISLE) {
        TX = 202 / S; TZ = -300 / S; TLY = (60 + 150) / S;
        var LX = MLIFT[0], LZ = MLIFT[1], TL = TISLE.land, tdx = TL.x - LX, tdz = TL.z - LZ, tdl = Math.hypot(tdx, tdz), tP = function (d) { return [(LX + tdx / tdl * d) / S, (LZ + tdz / tdl * d) / S, TL.y / S + 0.02]; };
        c.put(new c.THREE.CylinderGeometry(4.9, 5.1, 0.6, 48), "stoneDark", LX, 2.4 * S - 0.18, LZ, 0, 1, 1, 1, { cast: false }); c.phys.addCircle(LX, LZ, 4.9, 2.4 * S + 0.12, "liftPad");   // 石台：平台升上去時底下還有地面
        c.lift({ x: LX, z: LZ, y0: 2.4 * S + 0.2, y1: TL.y + 0.1, r: 4 });
        c.bridge({ pts: [tP(3.4), tP(tdl * 0.5), tP(tdl)], w: 1.4, arches: false, lampEvery: 5, real: REAL, glow: GLW && GLW.road }).noCap0 = true;   // 光梯 → 世界樹浮島
      } else {
        // 世界樹（使用者提供的模型 ×2.5，底盤半徑約 62.5 m、樹高約 150 m）：島面 Y 60（2026-12-19 由 20 改為 60）；島緣多道瀑布
        wt = c.island({ x: 32, z: -45, r: 13, h: 12, pave: 13, rim: 0.6, depth: 6, seed: 23, lamps: 8, rail: !REAL, grass: !REAL, paveMat: REAL ? c.realPaveMat(13 * S) : undefined,
          falls: [{ a: -PI / 2, w: 5, len: 26 }, { a: -PI * 0.15, w: 3, len: 22 }, { a: -PI * 0.85, w: 3, len: 22 }, { a: PI * 0.05, w: 3.5, len: 24 }, { a: PI * 1.05, w: 4, len: 26 }, { a: -PI * 0.35, w: 2.6, len: 18 }] });
        // 導師村（Y 12）到世界樹島（Y 60）落差 48 m：短橋 → 光梯（升降平台）→ 頂端短橋（原本的斜橋約 40°，走不上去）
        c.lift({ x: 22.62 * S, z: -29.65 * S, y0: 2.4 * S, y1: 12 * S, r: 4 });   // 離島心 90 m（避開島緣岩壁）
        c.bridge({ pts: [[22.98, -30.23, 12], [24.3, -32.4, 12], [25.54, -34.42, 12]], w: 1.4, lampEvery: 5, real: REAL, glow: GLW && GLW.road }).noCap0 = true;   // 從光梯平台邊緣開始（平台不在上面時，洞口沒有地面）
        tree = c.worldTree({ x: 32, y: 12, z: -45, rot: Math.atan2(-4.4, 7.2), scale: 1 });
      }
      c.label(TX, TLY, TZ, "世界樹", "晁海十階成長路徑", "#ffe39a");

      /* ---------- 東南：圓滿村（光學院，櫻花金殿） ---------- */
      // 白金色圓頂神殿（正面火焰拱窗、兩側小圓頂）＋青色水晶花台、水晶方尖碑、花瓣倒影池、地面光紋、白色圓頂涼亭；島緣多道瀑布
      // 2026-12-25 水流：共創村的河落進北緣水潭 → 沿西北側 → 西緣瀑布落進雲海
      var yv = c.island({ x: 23.5, z: 26, r: 10.5, h: 0, pave: 5.5, depth: 15, seed: 29, rail: !REAL, grass: !REAL, noTop: !!EV, paveMat: vPave(23.5, 26, 5.5, LOC.light, 16, GLW && GLW.light),
        falls: EV ? [{ a: YFa, w: 1.35, len: 7, vert: true, real: true }] : [{ a: PI * 0.5, w: 4, len: 18 }, { a: PI * 0.15, w: 3, len: 16 }, { a: PI * 0.3, w: 3.5, len: 20 }, { a: -PI * 0.1, w: 3, len: 18 }, { a: PI * 0.72, w: 2.6, len: 16 }] });
      var YFS = EV ? c.pondStream({ x: 23.5, z: 26, h: 0, ponds: [Object.assign([].concat(VU(23.5, 26)([113, 76.5]), [1.0, 2.8]), { real: true, d: 1.2 })],
        rivers: [{ pts: [[111, 77.5], [103, 82], [93, 89], [82, 97], [72, 103.5]].map(VU(23.5, 26)).concat([rimP(YFa, 12.1)]), w0: 1.0, w1: 1.1, real: true, lip: YFa }] }) : null;
      c.bridge({ pts: [[1.2, 22.4, 0], [7, 24, 0], [14.6, 25.6, 0]], w: 3.4, lampEvery: 6, real: REAL, glow: GLW && GLW.road, clip: PFX ? [2.2 * S - 2000, 114, 2000, 0] : null });   // clip：很大的圓＝沿主步道邊緣切齊，兩層石板不重疊
      var lifeV = c.lifeHall({ x: 25.2, y: 0, z: 26.4, rot: -PI / 2 });
      c.label(25.2, 11.5, 26.4, "圓滿村・光學院", "生命價值", "#ffd0e4");
      c.portal({ id: "life", name: "圓滿村", sub: "生命價值・光學院", x: lifeV.door[0], z: lifeV.door[1], r: 3.4 });

      /* ---------- GM 地圖傳送（50 地圖總藍圖的編號；位置跟著目前的地圖算，島移動過也會對） ---------- */
      // [編號, 名稱, x, z（配置單位）, 面向的點 x, z（配置單位）, 大約高度（配置單位，多層的地方選對那一層）]
      var WARP = [
        ["map_01", "出生觀景台", 0, 33.6, 0, 20, 0],
        ["map_02", "雲端步道", 0, 20.5, 0, 0, 0],
        ["map_03", "能量核心廣場", 0, 8, 0, -10, 0],
        ["map_04", "三段大階梯", 0, -13.6, 0, -30, 1.2],
        ["map_05", "聖殿平台", 9, pal.door[1] / S + 4, 0, pal.door[1] / S - 4, 2.4],
        ["map_06", "智慧殿堂（大門前）", pal.door[0] / S, pal.door[1] / S + 3, pal.door[0] / S, pal.door[1] / S - 5, 2.4],
        ["map_09", "智慧橋", -16, 0.9, WX, WZ, 0.55],
        ["map_10", "智慧村・靜心殿", WP - 0.6, WZ - WE - 0.1, mind.door[0] / S, mind.door[1] / S, WH],
        ["map_13", "養生橋", -20.6, -24.6, -35.5, -26, 2.8],
        ["map_14", "養生村・溫室殿", -25.6, -25, -39.2, -26.2, 3.2],
        ["map_15", "養生村・後山梯田藥圃", c.warp15 ? c.warp15[0] / S : -52, c.warp15 ? c.warp15[1] / S : -37, c.warp15 ? c.warp15[3] : -55, c.warp15 ? c.warp15[4] : -33, c.warp15 ? c.warp15[2] / S : 4],
        PCGV ? ["pcg", "養生村・後山森林高台", -150 / S, -292 / S, -96 / S, -212 / S, 5.2] : null,
        ["map_17", "共創橋", 15, 3, 29.5, 4, 0.2],
        ["map_18", "共創村・紫穹宮", EV ? 24 : 20.5, EV ? 4 : 3.8, chess.door[0] / S, chess.door[1] / S, 0.4],
        ["map_21", "導師橋", 19.6, -21.5, 35, -20, 2.4],
        ["map_22", "導師村・知識殿堂", EV ? 28.4 : 24, EV ? -20.8 : -21, mentor.door[0] / S, mentor.door[1] / S, 2.4],
        TISLE ? ["map_25", "世界樹光梯（導師村）", 162 / S, -153.5 / S, MLIFT[0] / S, MLIFT[1] / S, 2.4] : ["map_25", "世界樹橋", 24.6, -27.9, TX, TZ, 2.4],
        TISLE ? ["map_26", "世界樹・浮島", TISLE.land.x / S, TISLE.land.z / S, TX, TZ, TISLE.land.y / S] : ["map_26", "世界樹・圓形高台", 25.54, -34.42, 32, -45, 12],
        TISLE ? ["tree1F", "世界樹・1F 品質認證委員會", TISLE.hall[0] / S, TISLE.hall[1] / S, TX, TZ, TISLE.hall[2] / S] : null,
        TISLE ? ["treeGate", "世界樹・1F 傳送門前", TISLE.door[0] / S, TISLE.door[1] / S, TX, TZ, 60 / S] : null,
        ["map_29", "圓滿橋", 7, 24, 23.5, 26, 0],
        ["map_30", "圓滿村・白金神殿", 14.6, 25.6, lifeV.door[0] / S, lifeV.door[1] / S, 0]
      ];
      // 圖騰（天穹聖眼的傳送點）放在旁邊空曠的草地，不擋步道、廣場與橋（公尺）
      if (PFX && EV) c.totemSpots = { map_01: [14, 176], map_03: [17, 62], map_06: [31, -57], map_10: [-147, -20], map_14: [-128, -109], map_18: [112.5, 32.5], map_22: [138, -89], map_30: [74, 145], map_26: [163, -199, 60] };   // 第三個數字：從這個高度往下找地面
      // 不能叫 c.warps：那是傳送門（warpGate）的清單，會被蓋掉（B-29）
      c.gmWarps = WARP.filter(Boolean).map(function (q) { return { id: q[0], name: q[1], x: q[2] * S, z: q[3] * S, yaw: Math.atan2((q[4] - q[2]) * S, (q[5] - q[3]) * S), y: q[6] * S }; });
      c.gmWarps.push({ id: "waterTrial", name: "智慧村・水掌機關", x: -149.5, z: 14, yaw: Math.PI / 2, y: -6 });
      c.gmWarps.push({ id: "windStones", name: "共創村・風語石陣", x: 157, z: -7, yaw: 2.6, y: 2 });
      // 五個村莊與智慧殿堂各一座通用傳送門（world-portal.js）：位置在橋頭旁（公尺），離橋面與通往大門的路至少 3 公尺，不擋路，斜 45 度面向橋；走進去選目的地
      if (c.villageGates && S === 5) {
        var PG = [];
        if (c.isleGate) PG.push({ name: "世界樹", sub: "世界樹浮島", theme: "tree", at: c.isleGate });
        c.villageGates([
          { name: "智慧村", sub: "水學院", theme: "water", x: -153, z: -15, y: -1.2 * S, face: PI / 4 },
          { name: "養生村", sub: "地學院", theme: "earth", x: -120, z: -138, y: 3.2 * S, face: PI / 4 },
          { name: "共創村", sub: "風學院", theme: "wind", x: 115, z: 5, y: 0.4 * S, face: -PI / 4 },
          { name: "導師村", sub: "火學院", theme: "fire", x: 146, z: -117, y: 2.4 * S, face: -PI / 4 },
          { name: "圓滿村", sub: "光學院", theme: "light", x: 76, z: 115, y: 0, face: -PI / 4 },
          { name: "智慧殿堂", sub: "中央聖殿", theme: "hall", x: 15, z: -103, y: 2.4 * S, face: -PI / 4 }], PG);
      }

      if (PCGV && c.riverValley) {   // 等所有村莊都建好（要量兩側地面高度）   // 東、西兩條河谷：夾在中央本島和兩側村莊之間；河面一律低於兩側平地（auto），一層層往下
        c.riverValley({ pts: VWp, sheet: 1, hw: 10, ww: 5, auto: { start: 16, margin: 3 }, end: { land: WFLOW ? -1.2 * S - 0.45 : null }, seed: 31 });   // 西：落進智慧村的大池塘
        c.riverValley({ pts: VEp, sheet: EV ? 2 : 1, hw: 10, ww: 5, auto: { start: 16, margin: 3, hold: EV ? { to: [100.5, -129], h: 2.4 * S } : null, step: PFX ? 0 : null, lawn: PFX ? function (x, z) { var ex = x / (20 * S), ez = (z + 12 * S) / (27 * S); return ex * ex + ez * ez < 1 ? -0.25 * S - 0.04 : null; } : null }, cut: MFS && MFS.field, end: {}, seed: 47 });   // 東：分流點前和導師村同高 → 沿本島東側到東南，落進雲海
      }
      c.phys.later(function (p) { p.addBoxObstacle(91, -194.5, 3.4, 5, 0, 12, 19); });   // 河谷起點旁沒有地面的小缺角
      if (EV && PFX && c.fxFill) {   // 2026-12-27 補破洞：河谷和村莊、殿堂之間看得到天空的縫（位置用正上方的高度圖量的）
        var hW = function (x, z) { return z > -112 ? 8.75 : z > -118 ? 9.74 - (z + 118) * 0.165 : 9.0 + Math.min(0.74, Math.max(0, (z + 147) * 0.06)); }, hE = function (x, z) { return -4.38 + 0.74 * Math.min(1, Math.max(0, (z + 120) / 15)); };
        c.fxFill({ poly: [[-120, -166], [-107, -166], [-107, -155], [-104.5, -152], [-104.5, -147.7], [-118, -147.7]], h: 15.94, depth: 9, taper: 0.03, seed: 901 });   // 西河谷上層，靠養生村
        c.fxFill({ poly: [[-94, -152.5], [-85, -152.5], [-85, -147.7], [-94, -147.7]], h: 15.88, depth: 9, taper: 0.03, seed: 902 });                             // 西河谷上層，靠殿堂
        c.fxFill({ poly: [[-120, -148.4], [-106, -148.4], [-106, -139], [-106.5, -130], [-108, -118], [-110.8, -112], [-111.5, -104], [-118, -104], [-120, -112], [-120, -130]], h: hW, zs: [-147, -134.67, -118, -112], depth: 18, taper: 0.12, seed: 903 });
        c.fxFill({ poly: [[-88.6, -148.4], [-84.4, -148.4], [-84.4, -116], [-88.6, -116]], h: hW, zs: [-147, -134.67, -118, -112], depth: 12, taper: 0.1, seed: 904 });
        c.fxFill({ poly: [[84.4, -169], [86.4, -168.5], [88.3, -163], [89.4, -150], [89.4, -128.6], [84.4, -128.6]], h: function (x) { return 12.04 + Math.max(0, x - 84.4) * 0.12; }, depth: 17, taper: 0.03, seed: 905 });               // 東河谷上層，靠殿堂
        c.fxFill({ poly: [[103.4, -131], [109.3, -131], [109.3, -127.6], [103.4, -128.4]], h: 11.4, depth: 17, taper: 0.02, seed: 906 });                             // 東河谷瀑布旁，靠導師村
        c.fxFill({ poly: [[82, -129.4], [91.5, -129.4], [92, -113], [83, -113]], h: -4.1, depth: 10, taper: 0.15, seed: 907 });
        c.fxFill({ poly: [[106.8, -129.4], [121, -129.4], [119, -100], [125, -75], [138, -58], [150, -48], [150, -36], [135, -31], [120, -22], [108, -22], [109.8, -31], [111.6, -42], [111.6, -64], [110.6, -90], [109.6, -112]], h: hE, zs: [-120, -105], depth: 16, taper: 0.2, seed: 908 });   // 導師村、共創村、東河谷之間的三角地
        c.fxFill({ poly: [[87.6, 25], [97, 25], [99, 46], [103, 55], [107, 63], [95, 58.5], [85, 59.5], [73, 63.5], [77, 56], [77.6, 50], [80.9, 43], [84.6, 37], [86, 31]], h: -3.58, depth: 15, taper: 0.3, seed: 909, skirt: 3.5 });                  // 東河谷尾端和共創村之間
        c.fxFill({ poly: [[-141, -77], [-135, -76.5], [-127.5, -83], [-129, -88], [-141, -85]], h: -6.2, depth: 9, taper: 0.1, seed: 910 });
        // 智慧村南緣（兩道瀑布之間與後方）：從草皮邊緣往下長出崖壁，接住底下的岩體
        (c.cliffOver || (c.cliffOver = [])).push({ x: WX * S, z: WZ * S, a0: 50 * PI / 180, a1: 73 * PI / 180, add: 6.4 });   // 岩塊跟著加厚的崖壁往外移（world-cliff.js）
        if (WS15) { var dW = c.carveDepthFn(WS15.field), RC = (WR + WRim) * S - 0.35, wp = []; for (var ai = 34; ai <= 86; ai += 2) wp.push([WX * S + Math.cos(ai * PI / 180) * RC, WZ * S + Math.sin(ai * PI / 180) * RC]);
          c.fxCliff({ pts: wp, y: function (x, z) { return WH * S + dW(x, z).y - 0.12; }, depth: 44, dir: function (x, z, k) { var an = Math.atan2(z / S - WZ, x / S - WX) * 180 / PI, mid = Math.max(0, Math.min(1, (an - 50) / 4, (73 - an) / 3)), f = mid * 6 * Math.min(1, k / 0.16) * (1 - k * 0.35) - 3 * k * k; return [(x / S - WX) * S / RC * f, (z / S - WZ) * S / RC * f]; }, seed: 911 }); }
      }
      /* ---------- 花草樹木（村莊內的樹有碰撞；中央浮島外圍只是景觀） ---------- */
      var vil = [
        [wm, WX, WZ, WR, WH, ["round", "round", "cypress", "bush", "flowers"], [[WP, WZ - WE - 0.1, mind.door[0] / S, mind.door[1] / S]], "flower"],
        [lf, -35.5, -26, 11.5, 3.2, ["round", "pink", "bush", "flowers"], [[-25.6, -25, -29.8, -28.6], [-29.8, -28.6, life.door[0] / S, life.door[1] / S], [-25.6, -25, -29.8, -23.8], [-29.8, -23.8, life.door[0] / S, life.door[1] / S]], "pink"],
        [co, 29.5, 4, 10.5, 0.4, ["round", "cypress", "bush", "flowers"], [[EV ? 24.2 : 20.5, EV ? 4 : 3.8, chess.door[0] / S, chess.door[1] / S], [chess.door[0] / S - 0.4, 4, chess.door[0] / S - 3.2, 4, 4.2]], "flower"],
        [mt, 35, -20, 12.5, 2.4, ["round", "gold", "bush"], [[EV ? 28.4 : 24, EV ? -20.8 : -21, mentor.door[0] / S, mentor.door[1] / S]].concat(TISLE ? MROAD.slice(1).map(function (q, i) { return [MROAD[i][0] / S, MROAD[i][1] / S, q[0] / S, q[1] / S]; }) : [[EV ? 28.4 : 24, EV ? -20.8 : -21, 26.4, -28]]).concat([[mentor.door[0] / S - 0.5, -20, mentor.door[0] / S - 3.2, -20, 4.6]]), "pink"],
        wt ? [wt, 32, -45, 13, 12, ["bush", "flowers"], [[25.54, -34.42, tree.door[0] / S, tree.door[1] / S]], "flower"] : null,
        [yv, 23.5, 26, 10.5, 0, ["pink", "pink", "pink", "flowers", "bush"], [[14.6, 25.6, lifeV.door[0] / S, lifeV.door[1] / S], [lifeV.door[0] / S - 0.4, 26.4, lifeV.door[0] / S - 4.6, 26.4, 4.4]], "pink"]
      ];
      vil.forEach(function (v, i) {
        if (!v) return;   // 新世界樹浮島不用舊的鋪面與護欄（編號保留，其他村莊的樹木位置不變）
        if (REAL && v[0] !== wm) {   // 其他村莊周圍環境（寫實版）：照智慧村的做法；樹種配合村莊主題，世界樹島只換鋪面與護欄
          var RV = { lf: [["cherry", "zelkova"], 6, 6.5], co: [["zelkova", "cypress"], 6, 6], mt: [["zelkova", "cherry"], 6, 6], wt: [[], 0, 13], yv: [["cherry", "cherry", "zelkova"], 6, 5.5] }[["lf", "co", "mt", "wt", "yv"][[lf, co, mt, wt, yv].indexOf(v[0])]];
          c.realVillage({ x: v[1] * S, z: v[2] * S, r: v[3] * S, R: (v[3] + 1.6) * S, h: v[4] * S, pave: RV[2] * S, reg: v[0], kinds: RV[0], trees: RV[1], seed: 120 + i * 11, flowers: RV[1] > 0,
            keep: v[6].map(function (k) { return [k[0] * S, k[1] * S, k[2] * S, k[3] * S]; }),
            glow: GLW ? { road: GLW.road, ring: v[0] === lf ? GLW.earth : v[0] === co ? GLW.wind : v[0] === mt ? GLW.fire : GLW.light } : null,
            apron: v[0] === lf ? [[-25.6 * S, -25 * S, 3.6 * S]] : v[0] === mt ? [[(EV ? 28.4 : 24) * S, (EV ? -20.8 : -21) * S, 3.6 * S]].concat(TISLE ? [] : [[26.5 * S, -26.2 * S, 1.8 * S]]) : v[0] === yv ? [[14.6 * S, 25.6 * S, 3.4 * S]] : null,   // 橋尾 [x, z, 寬]：同寬的石板弧形順接到圓形鋪面
            roads: v[0] === mt && TISLE ? [{ pts: MROAD, w: 1.6 * S }] : null,   // 鋪面 → 光梯的石板路
            carve: v[0] === lf && LFS ? LFS : v[0] === co ? CFS : v[0] === mt ? MFS : v[0] === yv ? YFS : undefined, railGap: v[0] !== lf,
            pcg: v[0] === lf && LFS ? { noLandmarks: true, data: PCGV, rot: PI / 3, zoom: 0.65, amp: 0.9, maxH: 4.5, river: LFR.map(function (q) { return [(-35.5 + q[0]) * S, (-26 + q[1]) * S]; }), riverW: [1.0 * S, 2.2 * S], trees: 14, rocks: 40, bushes: 46, seed: 1521 } : undefined });
        }
        if (REAL) return;   // 已改寫實版（c.realVillage）
        c.scatter({ x: v[1], z: v[2], rMin: v[3] * 0.45, rMax: v[3] - 1.1, y: v[4], count: 22, kinds: v[5], keep: v[6].map(function (k) { return k.concat([2.8]); }), owner: v[0], avoidWalk: false, solid: true, pad: 1.1, flower: v[7], seed: 100 + i });
        c.scatter({ x: v[1], z: v[2], rMin: v[3] * 0.3, rMax: v[3] - 0.6, y: v[4], count: 40, kinds: v[7] === "pink" ? ["litePink", "liteRound", "bush", "flowers"] : ["liteRound", "liteRound", "bush", "flowers"], keep: v[6].map(function (k) { return k.concat([2.8]); }), owner: v[0], avoidWalk: false, solid: true, pad: 0.9, flower: v[7], seed: 200 + i });
      });
      c.scatter({ x: 0, z: -12, rMin: 4, rMax: 19, sz: 1.35, y: -0.25, count: 150, kinds: ["round", "round", "pink", "cypress", "bush", "bush", "flowers"], avoidWalk: true, pad: 1.4, seed: 7 });
      c.scatter({ x: 0, z: -12, rMin: 6, rMax: 19.5, sz: 1.35, y: -0.25, count: REAL ? 200 : 420, kinds: REAL ? ["bush", "bush", "liteRound", "litePink"] : ["liteRound", "liteRound", "litePink", "bush", "bush"], avoidWalk: true, pad: 1.0, seed: 8 });   // 茂密的花園（寫實版以灌木為主，少量櫻花）
    }
  };
})(window);
