/*!
 * 3D 學院：造型角色（地元素導師…）的道具、表情與右手 6 顆技能鈕
 *   world.js 載入角色後呼叫 WS.attach(rig, model)；換角色時呼叫 WS.refresh(model)
 *   技能＝動作庫「技能姿態」的 Mixamo 招式（character/anims/library.js），只有拿道具的造型才有
 *   ✨ 技能 選單：6 格各選一招，記在這台裝置（和練習場共用同一份設定）
 */
(function (w) {
  "use strict";
  var NS = w.MFChar;
  // 2026-12-12：按鈕不用圖示，改用位置編號（2＝進入／抓取、3～8＝技能；1 是練習場的火球位置）；尚未指定的格子保持空白（v2 設定，預設全空，和練習場共用）
  var N = 6, ICON = ["", "", "", "", "", ""], KEY = "mfc.skillSlots.v2", DEF = [null, null, null, null, null, null], POS = [4, 5, 6, 7, 8, 3];
  var IDX = []; for (var _i = 0; _i < N; _i++) IDX.push(_i);
  // 技能 1～4 在外圈弧線；技能 5 在跳躍鈕左邊、技能 6 在跳躍鈕上方（和抓取／進入同一圈）
  function skillDef(i) { var d = { id: "skill" + (i + 1), label: "技能", icon: ICON[i], mode: "aim", slot: 3 + i }; if (i === 5) { d.ring = "inner"; d.order = 3; } return d; }
  NS.skillDef = skillDef; NS.SKILL_N = N; NS.SKILL_ICON = ICON; NS.SKILL_DEF = DEF;

  function init(o) {
    var THREE = o.THREE, player = o.player, input = o.input, toast = o.toast, BASE = o.base;
    var LIST = (w.MFCHAR_ANIMS || []).filter(function (e) { return e.cat === "skill" && e.file; });
    var slots = (function () { try { var v = JSON.parse(w.localStorage.getItem(KEY)); if (v && v.length >= 4) return v.slice(0, N).concat(DEF.slice(v.length)); } catch (e) {} return DEF.slice(); })();   // 舊的 4 格設定自動補上技能 5、6
    var cur = null, src = {};

    IDX.forEach(function (i) { input.actions.addButton(skillDef(i)); input.actions.setNumber("skill" + (i + 1), POS[i]); });
    input.actions.setNumber("action", 2);

    // HUD：✨ 技能 按鈕＋選單
    var hud = w.document.querySelector(".whud"), btn = w.document.createElement("button");
    btn.className = "wbtn"; btn.id = "wSkill"; btn.setAttribute("data-mfc-pass", ""); btn.setAttribute("data-close", ""); btn.textContent = "技能設定"; btn.hidden = true;
    var ref = w.document.getElementById("wSkillSlot") || w.document.getElementById("wTime"); if (ref && ref.parentNode) ref.parentNode.insertBefore(btn, ref); else if (hud) hud.appendChild(btn);   // 放進右上「⚙️ 設定」選單
    var pop = w.document.createElement("div"); pop.className = "wskpop"; pop.setAttribute("data-mfc-pass", ""); pop.setAttribute("data-mfc-scroll", ""); pop.hidden = true;
    w.document.body.appendChild(pop);
    var css = w.document.createElement("style");
    css.textContent = ".wskpop{position:fixed;z-index:60;right:calc(12px + env(safe-area-inset-right));top:calc(60px + env(safe-area-inset-top));background:rgba(20,32,36,.88);color:#fff;border-radius:16px;padding:12px 14px;font:13px/1.4 inherit;font-family:inherit;max-width:min(330px,calc(100vw - 24px));box-shadow:0 10px 30px rgba(0,0,0,.3);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}" +
      ".wskpop b{display:block;margin-bottom:6px}.wskpop label{display:flex;align-items:center;gap:8px;margin:7px 0}.wskpop select{flex:1;font:inherit;font-family:inherit;padding:6px 8px;border-radius:10px;border:0;color:#1d2a33;background:#fff}.wskpop small{opacity:.75}";
    w.document.head.appendChild(css);
    btn.onclick = function () {
      if (!input.touchUI) { kb.open(); return; }               // 電腦版：鍵盤視窗
      if (pop.hidden) render(); pop.hidden = !pop.hidden;
    };
    w.document.addEventListener("pointerdown", function (e) { if (!pop.hidden && !e.target.closest(".wskpop") && e.target !== btn) pop.hidden = true; }, true);   // 點其他地方收起
    function render() {
      pop.innerHTML = "<b>技能設定</b>" + IDX.slice().sort(function (a, b) { return POS[a] - POS[b]; }).map(function (i) {   // 依位置編號列出，沒有圖示
        return '<label>' + POS[i] + '<select data-sk="' + i + '"><option value=""' + (slots[i] ? "" : " selected") + ">（空白）</option>" + LIST.map(function (e) { return '<option value="' + e.id + '"' + (e.id === slots[i] ? " selected" : "") + ">" + e.label + "</option>"; }).join("") + "</select></label>";
      }).join("");
    }
    pop.addEventListener("change", function (e) {
      var s = e.target.closest("select[data-sk]"); if (!s) return;
      slots[+s.dataset.sk] = s.value || null; saveSlots();
      var en = entry(+s.dataset.sk); toast(POS[+s.dataset.sk] + " 號鈕" + (en ? "換成「" + en.label + "」" : "改成空白"));
    });

    function saveSlots() { try { w.localStorage.setItem(KEY, JSON.stringify(slots)); } catch (er) {} refresh(cur); }
    function byId(id) { return LIST.filter(function (e) { return e.id === id; })[0]; }
    // 電腦版自訂按鍵：1～6 和手機的 6 顆技能鈕共用；其他鍵（Q、R、F…）只在電腦上用
    var KEYS2 = "mfc.skillKeys.v1", EXTRA = ["Digit7", "Digit8", "Digit9", "Digit0", "KeyQ", "KeyR", "KeyT", "KeyY", "KeyU", "KeyI", "KeyO", "KeyP", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL", "KeyZ", "KeyX", "KeyV", "KeyB", "KeyN", "KeyM"];
    var extra = (function () { try { return JSON.parse(w.localStorage.getItem(KEYS2)) || {}; } catch (e) { return {}; } })();
    function saveExtra() { try { w.localStorage.setItem(KEYS2, JSON.stringify(extra)); } catch (e) {} }
    function entry(i) { return i < N ? byId(slots[i]) : byId(extra[EXTRA[i - N]]); }
    function keyIndex(code) { var m = /^Digit([1-6])$/.exec(code); if (m) return +m[1] - 1; var k = EXTRA.indexOf(code); return k >= 0 && extra[code] ? N + k : -1; }
    function skillOfKey(code) { var m = /^Digit([1-6])$/.exec(code); return m ? slots[+m[1] - 1] : extra[code]; }
    function setKey(code, id) {
      var m = /^Digit([1-6])$/.exec(code);
      if (m) { slots[+m[1] - 1] = id || null; saveSlots(); }
      else if (EXTRA.indexOf(code) >= 0) { if (id) extra[code] = id; else delete extra[code]; saveExtra(); }
    }
    function on() { return !!(cur && cur.props); }
    function refresh(m) {
      cur = m || null; var v = on();
      btn.hidden = !v; if (!v) pop.hidden = true;
      var cb = input.actions.buttons.celebrate; if (cb) cb.el.style.display = v ? "none" : "";
      IDX.forEach(function (i) {
        var b = input.actions.buttons["skill" + (i + 1)]; if (!b) return;
        b.el.style.display = v ? "" : "none"; b.handler.enabled = v;
        var e = entry(i); b.el.querySelector(".mfc-btn-lb").textContent = e ? e.label.replace(/\s+/g, "").replace(/^單手魔法攻擊/, "魔攻").replace(/^雙手/, "") : "";   // 空白格只顯示編號
      });
    }
    // 播放技能動作，回傳 Promise<動作秒數>（手感：緩衝、冷卻、瞄準、提示由 SkillCaster 處理）
    function play(e) {
      var rig = player.rig; if (!rig) return Promise.reject(null);
      if (!src[e.id]) src[e.id] = NS.MixamoClip.load(THREE, BASE + e.file);
      return src[e.id].then(function (s) {
        rig.__mfAnims = rig.__mfAnims || {};
        if (!rig.__mfAnims[e.id]) rig.__mfAnims[e.id] = NS.MixamoClip.bake(rig, s, { name: "mx_" + e.id, speed: e.speed, headFix: e.headFix, limit: e.limit, mirror: e.mirror });
        var nm = "mx_" + e.id; player.lib.clips[nm] = rig.__mfAnims[e.id].clip;
        if (player.rig !== rig || player.sm.state !== "IDLE") return 0;
        player.anim.play(nm, { fade: 0.2, once: true, restart: true });
        var dur = player.lib.clips[nm].duration;   // 招式放完回到待機（不要停在最後一格；換角色時 anim 會換新，所以用計時而不是事件）
        setTimeout(function () { if (player.rig === rig && player.anim.cur === nm && player.sm.state === "IDLE") player.anim.play("idle", { fade: 0.35 }); }, dur * 1000 + 150);
        if (rig.props && rig.props.glow) { rig.props.glow(2); setTimeout(function () { if (rig.props) rig.props.glow(1); }, 1600); }
        return dur;
      });
    }
    var caster = NS.SkillCaster({ input: input, player: player, n: N, camYaw: o.camYaw, entry: entry, enabled: on, play: play, keyIndex: keyIndex });
    var kb = NS.SkillKeyboard({ list: LIST, input: input, toast: toast, get: skillOfKey, set: setKey, assignable: function (code) { return /^Digit[1-6]$/.test(code) || EXTRA.indexOf(code) >= 0; },
      reset: function () { for (var i = 0; i < N; i++) slots[i] = DEF[i]; extra = {}; saveSlots(); saveExtra(); } });
    function cast(i) { caster.request(i, null); }

    /** 角色模型載入後：表情貼片、手持道具（待機／走跑跳時拿道具的手勢） */
    function attach(rig, m) {
      rig.__locoLimit = m.locoLimit;
      if (m.face && NS.FaceDecal) NS.FaceDecal.load(THREE, rig, BASE + m.face).catch(function (e) { console.error(e); });
      if (m.cloak && NS.Cloak) NS.Cloak.attach(THREE, rig, BASE + m.cloak, function () { var n = rig === player.rig && player.anim && player.anim.cur || ""; return /^run/.test(n) ? 1 : /^walk/.test(n) ? 0.35 : 0; }, { color: m.cloakColor }).catch(function (e) { console.error(e); });   // 斗篷飄動
      if (m.props && NS.Props) {
        var pr = NS.Props.attach(THREE, rig, m.props, { base: BASE + "models/", style: m.style });
        pr.holdFn = function () { return rig === player.rig && /^(idle|walk|run|turn|jump)/.test(player.anim && player.anim.cur || "") && !(player.interaction && player.interaction.held); };
      }
    }
    /* ---- 基本移動一律用 Mixamo（待機、走路、跑步、撿起、放下、歡呼）；跳躍、轉身沿用原本的動作 ---- */
    var BASEL = (w.MFCHAR_ANIMS || []).filter(function (e) { return e.slot && e.file; });
    function swapClip(name, clip, clipNoArms, stride) {
      var lib = player.lib, anim = player.anim;
      lib.__proc = lib.__proc || {};
      if (!lib.__proc[name]) lib.__proc[name] = { c: lib.clips[name], n: lib.clips[name + "_noArms"], s: lib.stride[name] };
      var pp = lib.__proc[name], c = clip || pp.c, n = clip ? clipNoArms : pp.n, st = clip ? (stride || pp.s) : pp.s;
      if (lib.clips[name] === c) return;
      lib.clips[name] = c;
      if (n) lib.clips[name + "_noArms"] = n; else delete lib.clips[name + "_noArms"];
      if (st) lib.stride[name] = st; else delete lib.stride[name];
      var playing = anim.cur === name;
      [name, name + "_noArms"].forEach(function (k) { var a = anim.actions[k]; if (!a) return; if (a !== anim.curAction) a.stop(); delete anim.actions[k]; });
      if (player.sm) player.sm.locoClip = null;
      if (playing && anim.curOpts && !anim.curOpts.once) anim.play(name, { fade: 0.15 });
    }
    function applyBase() {
      var rig = player.rig; if (!rig || !rig.bones) return;
      BASEL.forEach(function (e) {
        if (!src[e.id]) src[e.id] = NS.MixamoClip.load(THREE, BASE + e.file);
        src[e.id].then(function (s) {
          if (player.rig !== rig) return;
          try {
            rig.__mfAnims = rig.__mfAnims || {};
            if (!rig.__mfAnims[e.id]) rig.__mfAnims[e.id] = NS.MixamoClip.bake(rig, s, { name: "mx_" + e.id, speed: e.speed, headFix: e.headFix, mirror: e.mirror,
              limit: rig.__locoLimit && (e.slot === "walk" || e.slot === "run") ? Object.assign({}, e.limit || {}, rig.__locoLimit) : e.limit });   // 長斗篷造型：限制膝蓋彎曲，腳跟不穿過披風
            var r = rig.__mfAnims[e.id];
            swapClip(e.slot, r.clip, r.clipNoArms, e.loop && e.inPlace ? r.stride : 0);
            var op = player.sm.opt;                              // 撿起／放下：手碰到物品的時間點＝動作中手最低的時候
            if (e.slot === "grab") op.grabContact = Math.min(0.85, Math.max(0.2, r.info.handLow));
            if (e.slot === "release") op.releaseContact = Math.min(0.85, Math.max(0.2, r.info.handLow));
          } catch (err) { console.error(err); }
        }, function (err) { console.error(err); });
      });
    }
    player.on("character", applyBase);
    applyBase();
    refresh(null);
    w.__mfSkills = { player: player, cast: cast, slots: slots };   // 除錯用
    return { attach: attach, refresh: refresh };
  }
  w.MFWorldSkills = { init: init };
})(window);
