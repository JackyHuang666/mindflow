'use strict';
/* 情緒氣象站：紀錄與進度。存在 localStorage 的 mf-wx-v1（mf- 開頭：在學院內登入時會跟著雲端存檔同步）。
   欄位依規格：player_id、record_date、record_time、level_id、primary_emotion、secondary_emotions、body_sensations、
   energy_level、emotion_intensity、personal_need、self_care_action、reflection_note（另存 stars、mode）。 */
(function (root) {
  const KEY = 'mf-wx-v1', MAXREC = 400;
  const pad = n => String(n).padStart(2, '0');
  const dateStr = d => (d = d || new Date(), d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()));
  const timeStr = d => (d = d || new Date(), pad(d.getHours()) + ':' + pad(d.getMinutes()));
  function blank() { return { v: 1, best: {}, rec: [], sp: {}, mode: 'std' }; }
  function read() {
    try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && Array.isArray(o.rec)) return Object.assign(blank(), o); } catch (e) { /* ignore */ }
    return blank();
  }
  function write(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); return true; } catch (e) { return false; } }
  function playerId() { try { const p = JSON.parse(localStorage.getItem('mf-cloud-player') || 'null'); if (p && (p.game_id || p.gameId)) return String(p.game_id || p.gameId); } catch (e) { /* ignore */ } return 'local'; }

  const R = {
    KEY, dateStr, timeStr, read,
    mode: () => read().mode, setMode(m) { const o = read(); o.mode = m; write(o); },
    best: id => { const b = read().best[id]; return b == null ? -1 : b; },
    /* 學院開啟時以 ?p= 帶入的星數為準（和迷宮、記憶星球相同） */
    syncBest(str) { if (!str) return; const o = read(); [...str].forEach((c, i) => { if (/[0-3]/.test(c)) o.best[i + 1] = Math.max(+c, o.best[i + 1] == null ? -1 : o.best[i + 1]); }); write(o); },
    spirit(id) { const s = read().sp[id]; return Object.assign({ pts: 0, day: '' }, s); },
    /* 存一筆紀錄＋更新星數＋精靈成長。同一天同一關預設覆寫同一筆，forceNew 才另外新增 */
    save(data, stars, spiritId, forceNew) {
      const o = read(), now = new Date(), today = dateStr(now);
      const rec = Object.assign({ player_id: playerId(), record_date: today, record_time: timeStr(now) }, data, { stars });
      let replaced = false;
      if (!forceNew) {
        for (let i = o.rec.length - 1; i >= 0; i--) if (o.rec[i].record_date === today && o.rec[i].level_id === rec.level_id && !o.rec[i].extra) { rec.id = o.rec[i].id; o.rec[i] = rec; replaced = true; break; }
      }
      if (!replaced) { rec.id = 'r' + now.getTime().toString(36); if (forceNew) rec.extra = true; o.rec.push(rec); if (o.rec.length > MAXREC) o.rec = o.rec.slice(-MAXREC); }
      const before = o.best[rec.level_id] == null ? -1 : o.best[rec.level_id], gained = Math.max(0, stars - Math.max(0, before));
      if (stars > before) o.best[rec.level_id] = stars;
      const sp = Object.assign({ pts: 0, day: '' }, o.sp[spiritId]), daily = sp.day !== today ? 1 : 0;
      const ptsBefore = sp.pts; sp.pts += gained + daily; sp.day = today; o.sp[spiritId] = sp;
      const ok = write(o);
      return { ok, rec, replaced, before, gained, daily, ptsBefore, pts: sp.pts };
    },
    all: () => read().rec.slice()
  };
  root.WXRec = R;
})(window);
