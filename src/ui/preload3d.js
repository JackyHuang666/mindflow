/* 3D 學院預先下載：玩家打開「學院」選單，或之前進過 3D 學院時，在主畫面背景先把檔案下載到瀏覽器快取，進場就不用等網路。
 *   只下載、不解開、不建場景，不增加遊戲記憶體。進入任何遊戲就停；省流量模式不做；每次開啟網頁只做一次。?pre3d=0 關閉 */
(function (w) {
  "use strict";
  var KEY = "mf-3d-been", done = false, stop = false, d = w.document;
  if (!w.fetch || /[?&]pre3d=0(&|$)/.test(w.location.search) || (w.navigator.connection && w.navigator.connection.saveData)) return;
  function busy() { return stop || d.body.classList.contains("mfc-lab-open"); }
  function run() {
    if (done || busy()) return; done = true;
    var ver = (d.querySelector('meta[name="app-version"]') || {}).content || "", phone = w.MF_TIER === "phone" || w.MF_TIER === "tablet";
    Promise.all([fetch("world/index.html?_v=" + encodeURIComponent(ver)).then(function (r) { return r.text(); }), phone ? fetch("world/preload.json?_v=" + encodeURIComponent(ver)).then(function (r) { return r.json(); }) : { files: [] }]).then(function (a) {
      var L = [], re = /<(?:script|link)[^>]+(?:src|href)="([^"#]+\.(?:js|css)(?:\?[^"]*)?)"/g, m, base = new URL("world/", w.location.href);
      while ((m = re.exec(a[0]))) if (!/^https?:/.test(m[1])) L.push(new URL(m[1], base).href);
      a[1].files.forEach(function (u) { L.push(new URL(u, w.location.href).href); });
      function next() { if (busy()) return; var u = L.shift(); if (!u) return; fetch(u, { priority: "low" }).then(function (r) { return r.blob(); }).catch(function () {}).then(next); }
      for (var i = 0; i < 4; i++) next();
    }).catch(function () { done = false; });
  }
  d.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest("#nav-team,[data-am]"); if (!b) return; if (b.dataset.am === "world3d") { stop = true; try { w.localStorage.setItem(KEY, "1"); } catch (x) {} } else if (!b.classList.contains("nav-lock")) run(); }, true);
  var been = null; try { been = w.localStorage.getItem(KEY); } catch (x) {}
  if (been) w.addEventListener("load", function () { setTimeout(run, 6000); });
  w.MFPreload3d = { run: run, state: function () { return { done: done, stop: stop }; } };
})(window);
