/*!
 * SkillLevelPanel — 練習場「技能等級測試台」：切換元素、招式（能量球／範圍魔法）、Lv.1～5，即時顯示傷害與特效說明
 *   只有 GM（gm=1）或直接開測試頁才顯示；玩家的等級由技能樹技能點決定，這裡只是試看（關掉分頁就恢復）；特效要用該元素導師造型施放才看得到
 *
 *   MFChar.SkillLevelPanel({ sks })   sks＝CharacterSkillSystem（取目前角色元素）
 */
(function (w) {
  "use strict";
  var NS = w.MFChar = w.MFChar || {}, d = w.document;
  var ORDER = ["earth", "water", "fire", "wind", "light"];

  NS.SkillLevelPanel = function (o) {
    var C = w.MFCHAR_SKILL_LEVELS, SL = NS.SkillLevels, sks = o.sks;
    if (!C || !SL || !d.body || !SL.canTest()) return null;
    var st = d.createElement("style");
    st.textContent =
      ".slp-btn{position:absolute;right:12px;top:64px;z-index:30;padding:6px 10px;border:0;border-radius:9px;background:rgba(28,42,47,.82);color:#fff;font:700 13px system-ui,sans-serif;cursor:pointer}" +
      ".slp{overflow:auto;box-sizing:border-box;position:absolute;right:12px;top:100px;z-index:30;width:262px;padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.94);box-shadow:0 6px 20px rgba(0,0,0,.18);font:13px/1.5 system-ui,sans-serif;color:#24343a}" +
      ".slp[hidden]{display:none}.slp h4{margin:0 0 6px;font-size:14px}.slp .row{display:flex;gap:4px;margin:6px 0;flex-wrap:wrap}" +
      ".slp .b{flex:1;min-width:38px;padding:5px 0;border:1px solid #c9d6da;border-radius:7px;background:#f4f8f9;color:#24343a;font:700 13px system-ui,sans-serif;cursor:pointer}" +
      ".slp .b.on{background:#2c4148;color:#fff;border-color:#2c4148}.slp .b:disabled{opacity:.4;cursor:default}" +
      ".slp input[type=range]{width:100%}.slp .dmg{font-size:15px;font-weight:800;color:#a33a00}.slp .note{font-size:12px;color:#6a7a80}.slp .desc{margin-top:2px}";
    d.head.appendChild(st);
    var btn = d.createElement("button"); btn.className = "slp-btn"; btn.textContent = "⚡ 技能等級"; d.body.appendChild(btn);
    var el = d.createElement("div"); el.className = "slp"; el.hidden = true; d.body.appendChild(el);
    var S = { el: "earth", type: "orb" };
    /** 放在小地圖左邊、右上按鈕列下方，不蓋住小地圖（沒有小地圖時照原本的位置） */
    function dock() {
      var m = d.querySelector(".mfs-mm"), q = m && m.getBoundingClientRect(), n = q && q.width && q.left > w.innerWidth / 2 ? Math.round(w.innerWidth - q.left + 8) : 12;
      var bar = n > 12 && d.querySelector(".hud-menu"), t = bar ? Math.round(bar.getBoundingClientRect().bottom + 8) : 64;
      btn.style.right = el.style.right = n + "px"; btn.style.top = t + "px"; el.style.top = t + 36 + "px"; el.style.maxHeight = "calc(100vh - " + (t + 48) + "px)";
    }
    dock(); w.addEventListener("resize", dock); [500, 2000, 5000].forEach(function (ms) { w.setTimeout(dock, ms); });      // 小地圖比這個面板晚建立
    function lv() { return SL.get(S.type, S.el); }
    function draw() {
      if (!SL.ready(S.el, lv())) for (var q = C.maxLevel; q > 0; q--) if (SL.ready(S.el, q)) { SL.set(S.type, S.el, q); break; }   // 只做好部分等級的元素：自動切到已完成的等級
      var E = C.elements[S.el], L = SL.info(S.type, lv()), sk = (w.MFCHAR_SKILLS.skills || []).filter(function (x) { return x.id === C.skills[S.type]; })[0];
      var base = sk ? sk.power : { min: 10, max: 30 }, m = L.mult * (E.dmg || 1);
      var dmg = base.min === base.max ? Math.round(base.max * m) : Math.round(base.min * m) + "～" + Math.round(base.max * m);
      var cr = Math.round(((E.crit || 0) + (L.critAdd || 0)) * 100), now = sks && sks.elementNow ? sks.elementNow() : null;
      var nm = C.names && C.names[S.el] && C.names[S.el][S.type] && C.names[S.el][S.type][lv()];
      var extra = S.type === "aoe" ? "　半徑 " + (sk ? (sk.area.radius * L.radius).toFixed(2) : "?") + " m" : (L.splash ? "　爆炸範圍 ×" + L.splash : "");
      el.innerHTML = "<h4>技能等級測試台</h4>" +
        '<div class="row">' + ORDER.map(function (k) { var e = C.elements[k]; return '<button class="b' + (k === S.el ? " on" : "") + '" data-el="' + k + '"' + (e.fx ? "" : " disabled title=\"製作中\"") + ">" + e.zh + "</button>"; }).join("") + "</div>" +
        '<div class="row"><button class="b' + (S.type === "orb" ? " on" : "") + '" data-t="orb">能量球</button><button class="b' + (S.type === "aoe" ? " on" : "") + '" data-t="aoe">範圍魔法</button></div>' +
        '<div class="row">' + [1, 2, 3, 4, 5].map(function (n) { return '<button class="b' + (n === lv() ? " on" : "") + '" data-lv="' + n + '"' + (SL.ready(S.el, n) ? "" : ' disabled title="製作中"') + ">Lv." + n + "</button>"; }).join("") + "</div>" +
        '<input type="range" min="1" max="5" step="1" value="' + lv() + '"' + (Array.isArray(E.fx) ? " disabled" : "") + ">" +
        '<div class="dmg">傷害 ' + dmg + "（×" + m.toFixed(2) + "）</div>" +
        "<div>暴擊率 " + cr + "%（暴擊 ×" + C.crit.mult + "）" + extra + "</div>" +
        '<div class="desc"><b>Lv.' + lv() + " " + (nm ? nm[0] : L.name) + "</b>：" + (nm ? nm[1] : L.desc) + "</div>" +
        '<div class="note">' + (now === S.el ? "目前角色：" + E.zh + "元素導師，用" + (S.type === "orb" ? "能量球" : "範圍魔法") + "試放" : "要換成" + E.zh + "元素導師才看得到這個元素的特效") + "</div>" +
        '<div class="note">GM 試看用：不會改動技能樹的等級，3D 學院也會跟著套用，關掉分頁後恢復。</div><div class="row"><button class="b" data-reset>恢復技能樹等級</button></div>';
      el.querySelectorAll("[data-el]").forEach(function (b) { b.onclick = function () { S.el = b.dataset.el; draw(); }; });
      el.querySelectorAll("[data-t]").forEach(function (b) { b.onclick = function () { S.type = b.dataset.t; draw(); }; });
      el.querySelectorAll("[data-lv]").forEach(function (b) { b.onclick = function () { SL.set(S.type, S.el, +b.dataset.lv); draw(); }; });
      el.querySelector("[data-reset]").onclick = function () { SL.clearTest(); draw(); };
      el.querySelector("input").oninput = function (e) { SL.set(S.type, S.el, +e.target.value); draw(); };
    }
    btn.onclick = function () { dock(); el.hidden = !el.hidden; if (!el.hidden) { var me = sks && sks.elementNow ? sks.elementNow() : null; if (me && C.elements[me] && C.elements[me].fx) S.el = me; draw(); } };   // 打開時先選目前角色的元素
    ["pointerdown", "keydown", "wheel"].forEach(function (ev) { el.addEventListener(ev, function (e) { e.stopPropagation(); }); });   // 操作面板時不要轉鏡頭、不要觸發按鍵施放
    return { el: el, draw: draw };
  };
})(window);
