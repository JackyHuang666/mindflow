-- 身心智慧學院：自由打字（GM 逐一開放）、過濾、檢舉（聊天第 4 步）
-- 先套用 chat/academy_chat.sql、chat/friends.sql，再套用這一份。只需執行一次。
alter table public.chat_msgs alter column phrase drop not null, add column body text check (char_length(body) between 1 and 60),
  add column hidden boolean not null default false, add column cleared boolean not null default false, add constraint chat_msgs_one check (num_nonnulls(phrase, body) = 1);
alter table public.friend_msgs alter column phrase drop not null, add column body text check (char_length(body) between 1 and 60),
  add column hidden boolean not null default false, add column cleared boolean not null default false, add constraint friend_msgs_one check (num_nonnulls(phrase, body) = 1);
alter table public.chat_users add column can_type boolean not null default false;   -- GM 逐一開放打字
create table public.chat_conf (id int primary key default 1 check (id = 1), type_ac boolean not null default true, type_fr boolean not null default true);
insert into public.chat_conf default values;
create table public.chat_words (word text primary key check (char_length(word) between 2 and 20));
insert into public.chat_words values ('他媽的'),('你媽的'),('幹你'),('操你'),('靠北'),('靠杯'),('王八蛋'),('混蛋'),('白癡'),('白痴'),('智障'),('低能'),('腦殘'),('去死'),('賤人'),('婊子'),('機掰'),('雞掰'),('廢物'),('fuck'),('shit'),('bitch'),('asshole');
create table public.chat_reports (
  ch text not null check (ch in ('ac','fr')), msg_id bigint not null,
  by_user uuid not null references auth.users(id) on delete cascade, at timestamptz not null default now(),
  primary key (ch, msg_id, by_user)
);
create index chat_reports_by on public.chat_reports (by_user, at);
alter table public.chat_conf enable row level security; alter table public.chat_words enable row level security; alter table public.chat_reports enable row level security;
revoke all on public.chat_conf, public.chat_words, public.chat_reports from anon, authenticated;

-- 內部用：整理成方便比對的樣子（全形轉半形、小寫、去掉空白與標點）
create function public.chat_norm(t text) returns text language sql immutable set search_path = '' as $$
  select regexp_replace(lower(normalize(t, NFKC)), '[[:space:][:punct:]，。、！？：；「」『』（）～…·．‧]', '', 'g') $$;

-- 內部用：聯絡方式與不當用語
create function public.chat_filter(p text) returns void language plpgsql security definer set search_path = '' as $$
declare t text := lower(normalize(p, NFKC)); s text := public.chat_norm(p);
begin
  if translate(s, '〇零一二三四五六七八九', '00123456789') ~ '[0-9]{7,}'
    or t ~ '[a-z0-9]\s*@|@\s*[a-z0-9_]' or t ~ 'https?:|www\.|[a-z0-9-]+\s*\.\s*(com|net|org|tw|me|gg|io|cc|app|link|ly|xyz|co|tv|cn|jp)([^a-z]|$)'
    or t ~ '(^|[^a-z])(line|ig|instagram|fb|facebook|messenger|wechat|weixin|telegram|tg|discord|dc|whatsapp|tiktok|snapchat|threads)([^a-z]|$)'
    or s ~ '臉書|微信|抖音|小紅書|加賴|我的賴|賴id|我的電話|我的手機' then raise exception '為了安全，請不要留下電話、網址或其他聯絡方式'; end if;
  if exists (select 1 from public.chat_words w where position(public.chat_norm(w.word) in s) > 0) then raise exception '這句話裡有不適合的用語，換個說法吧'; end if;
end $$;

-- 打字發言。p_ch：ac 學院、fr 夥伴
create function public.chat_say(p_ch text, p_text text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare u public.chat_users := public.chat_me(); b text; newid bigint; cf public.chat_conf; lt timestamptz; n int; dup boolean;
begin
  if p_ch is null or p_ch not in ('ac','fr') then raise exception '沒有這個頻道'; end if;
  perform public.chat_check(u);
  if not u.can_type and not public.is_super_admin() then raise exception '你的帳號目前只能用快捷語'; end if;
  select * into cf from public.chat_conf where id = 1;
  if not (case when p_ch = 'ac' then cf.type_ac else cf.type_fr end) then raise exception '目前暫停打字，請先用快捷語'; end if;
  b := trim(regexp_replace(regexp_replace(coalesce(p_text, ''), '[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]', '', 'g'), '[[:cntrl:][:space:]]+', ' ', 'g'));
  if b = '' then raise exception '還沒有輸入內容'; end if;
  if char_length(b) > 60 then raise exception '每則最多 60 個字'; end if;
  perform public.chat_filter(b);
  if p_ch = 'ac' then
    select max(at), count(*) filter (where at > now() - interval '1 day'), coalesce(bool_or(body is not null and public.chat_norm(body) = public.chat_norm(b) and at > now() - interval '10 minutes'), false) into lt, n, dup from public.chat_msgs where user_id = u.user_id;
  else
    select max(at), count(*) filter (where at > now() - interval '1 day'), coalesce(bool_or(body is not null and public.chat_norm(body) = public.chat_norm(b) and at > now() - interval '10 minutes'), false) into lt, n, dup from public.friend_msgs where user_id = u.user_id;
  end if;
  if lt > clock_timestamp() - interval '5 seconds' then raise exception '慢慢來，5 秒後再說下一句'; end if;
  if n >= 200 then raise exception '今天說了好多話，明天再聊吧'; end if;
  if dup then raise exception '同樣的話剛剛說過了'; end if;
  if p_ch = 'ac' then insert into public.chat_msgs(acad, user_id, body, at) values (u.acad, u.user_id, b, clock_timestamp()) returning id into newid;
  else insert into public.friend_msgs(user_id, body, at) values (u.user_id, b, clock_timestamp()) returning id into newid; end if;
  return newid;
end $$;

-- 內部用：目前使用者能不能處理這個學院頻道／夥伴頻道的檢舉（GM 全部；學院管理者只限自己學院的學院頻道）
create function public.chat_judge_ok(p_ch text, p_acad text) returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_super_admin() or (p_ch = 'ac' and exists (select 1 from public.members m where m.user_id = auth.uid() and m.role = 'ACADEMY_ADMIN' and m.academy = p_acad)) $$;

create function public.chat_report(p_ch text, p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.chat_users := public.chat_me(); uid uuid := u.user_id; t uuid;
begin
  if p_ch = 'ac' then select user_id into t from public.chat_msgs where id = p_id and acad = u.acad and not hidden;
  elsif p_ch = 'fr' then select m.user_id into t from public.friend_msgs m join public.friends f on f.a = least(uid, m.user_id) and f.b = greatest(uid, m.user_id) and f.status = 'ok' and m.at >= f.at where m.id = p_id and not m.hidden; end if;
  if t is null then raise exception '找不到這則訊息'; end if;
  if t = uid then raise exception '不能檢舉自己的訊息'; end if;
  if (select count(*) from public.chat_reports where by_user = uid and at > now() - interval '1 day') >= 20 then raise exception '今天檢舉次數已達上限'; end if;
  delete from public.chat_reports where at < now() - interval '30 days';
  insert into public.chat_reports(ch, msg_id, by_user) values (p_ch, p_id, uid) on conflict do nothing;
  if (select count(*) from public.chat_reports where ch = p_ch and msg_id = p_id) >= 3 then   -- 3 位不同玩家檢舉：先隱藏；審核過「沒問題」的不再自動隱藏
    if p_ch = 'ac' then update public.chat_msgs set hidden = true where id = p_id and not cleared; else update public.friend_msgs set hidden = true where id = p_id and not cleared; end if;
  end if;
end $$;

-- 檢舉名單：不顯示檢舉人；附前後各 3 則（夥伴頻道只附同一人的）
create function public.chat_report_list() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); gm boolean := public.is_super_admin(); res jsonb;
begin
  if uid is null or not (gm or exists (select 1 from public.members where user_id = uid and role = 'ACADEMY_ADMIN' and academy is not null)) then raise exception '沒有權限'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('ch', r.ch, 'id', r.msg_id, 'c', r.c, 'n', c.name, 'p', m.phrase, 'x', m.body, 'at', m.at, 'hid', m.hidden, 'acad', m.acad,
      'muted', case when c.muted_until > now() then c.muted_until end,
      'ctx', case when r.ch = 'ac' then (select jsonb_agg(jsonb_build_object('n', y.name, 'p', z.phrase, 'x', z.body, 'at', z.at, 'cur', z.id = r.msg_id) order by z.id) from (
          (select * from public.chat_msgs q where q.acad = m.acad and q.id <= r.msg_id order by q.id desc limit 4) union (select * from public.chat_msgs q where q.acad = m.acad and q.id > r.msg_id order by q.id limit 3)) z join public.chat_users y on y.user_id = z.user_id)
        else (select jsonb_agg(jsonb_build_object('n', c.name, 'p', z.phrase, 'x', z.body, 'at', z.at, 'cur', z.id = r.msg_id) order by z.id) from (
          (select * from public.friend_msgs q where q.user_id = m.user_id and q.id <= r.msg_id order by q.id desc limit 4) union (select * from public.friend_msgs q where q.user_id = m.user_id and q.id > r.msg_id order by q.id limit 3)) z) end
    ) order by m.hidden desc, r.c desc, r.msg_id), '[]'::jsonb) into res
  from (select ch, msg_id, count(*) c from public.chat_reports group by ch, msg_id) r
  join (select 'ac' ch, id, user_id, acad, phrase, body, at, hidden from public.chat_msgs union all select 'fr', id, user_id, null, phrase, body, at, hidden from public.friend_msgs) m on m.ch = r.ch and m.id = r.msg_id
  join public.chat_users c on c.user_id = m.user_id
  where public.chat_judge_ok(r.ch, m.acad) and (gm or m.user_id <> uid);
  return res;
end $$;

-- 處理檢舉。p_act：keep 沒問題並恢復顯示／del 刪除／mute 禁言（學院管理者最多 7 天）
create function public.chat_judge(p_ch text, p_id bigint, p_act text, p_days int default null) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); gm boolean := public.is_super_admin(); t uuid; ac text;
begin
  if uid is null then raise exception '請先登入'; end if;
  if not exists (select 1 from public.chat_reports where ch = p_ch and msg_id = p_id) then raise exception '這個檢舉已經處理過了'; end if;
  if p_ch = 'ac' then select user_id, acad into t, ac from public.chat_msgs where id = p_id; else select user_id into t from public.friend_msgs where id = p_id; end if;
  if t is null or not public.chat_judge_ok(p_ch, ac) or (t = uid and not gm) then raise exception '沒有權限'; end if;
  if p_act = 'mute' then
    if t = uid then raise exception '不能禁言自己'; end if;
    if not gm and exists (select 1 from public.members where user_id = t and role in ('SUPER_ADMIN','ACADEMY_ADMIN','INSTRUCTOR')) then raise exception '管理人員請交給 GM 處理'; end if;
    update public.chat_users set muted_until = greatest(muted_until, now() + make_interval(days => greatest(1, least(coalesce(p_days, 1), case when gm then 3650 else 7 end)))) where user_id = t;
    return;
  end if;
  if p_act = 'del' then if p_ch = 'ac' then delete from public.chat_msgs where id = p_id; else delete from public.friend_msgs where id = p_id; end if;
  elsif p_act = 'keep' then if p_ch = 'ac' then update public.chat_msgs set hidden = false, cleared = true where id = p_id; else update public.friend_msgs set hidden = false, cleared = true where id = p_id; end if;
  else raise exception '沒有這個操作'; end if;
  delete from public.chat_reports where ch = p_ch and msg_id = p_id;
end $$;

-- GM 設定。p_act：get／type_ac、type_fr（總開關）／word（p_on 加入或移除）／type（p_val＝遊戲 ID 或代號，p_on 開放或關閉打字）
create function public.chat_admin(p_act text default 'get', p_val text default null, p_on boolean default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v text := trim(coalesce(p_val, '')); n int;
begin
  if auth.uid() is null or not public.is_super_admin() then raise exception '只有 GM 可以設定'; end if;
  if p_act = 'type_ac' then update public.chat_conf set type_ac = p_on where id = 1;
  elsif p_act = 'type_fr' then update public.chat_conf set type_fr = p_on where id = 1;
  elsif p_act = 'word' then
    if p_on then
      if char_length(public.chat_norm(v)) not between 2 and 20 then raise exception '詞語要 2 到 20 個字'; end if;
      insert into public.chat_words values (public.chat_norm(v)) on conflict do nothing;
    else delete from public.chat_words where word = v; end if;
  elsif p_act = 'type' then
    update public.chat_users c set can_type = p_on where c.pub::text = v or exists (select 1 from public.players p where p.user_id = c.user_id and p.game_id = v);
    get diagnostics n = row_count; if n = 0 then raise exception '找不到這位玩家，或他還沒有用過聊天'; end if;
  end if;
  return (select jsonb_build_object('type_ac', cf.type_ac, 'type_fr', cf.type_fr,
    'words', (select coalesce(jsonb_agg(w.word order by w.word), '[]'::jsonb) from public.chat_words w),
    'typers', (select coalesce(jsonb_agg(jsonb_build_object('k', c.pub, 'n', c.name, 'acad', c.acad, 'g', p.game_id) order by c.name), '[]'::jsonb) from public.chat_users c left join public.players p on p.user_id = c.user_id where c.can_type)) from public.chat_conf cf where cf.id = 1);
end $$;

-- 讀取頻道：加上文字內容、隱藏、能不能打字、待處理檢舉數
create or replace function public.chat_feed(p_acad text, p_name text, p_limit int default 50) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u public.chat_users; uid uuid; fixed text; gm boolean; mgr boolean; ac text; res jsonb; fresh boolean; rep int := 0;
begin
  if auth.uid() is null then raise exception '請先登入'; end if;
  uid := auth.uid();
  fresh := not exists (select 1 from public.chat_users where user_id = uid);
  u := public.chat_me();
  gm := public.is_super_admin();
  select m.academy into fixed from public.members m where m.user_id = uid;
  if p_acad is null or p_acad not in ('earth','water','fire','wind','light') then p_acad := u.acad; end if;
  ac := coalesce(fixed, case when p_acad <> u.acad and (fresh or gm or u.acad_at is null or u.acad_at < now() - interval '7 days') then p_acad else u.acad end);
  if ac <> u.acad then
    update public.chat_users set acad = ac, acad_at = case when fresh then null else now() end where user_id = uid returning * into u;
  end if;
  mgr := gm or public.chat_judge_ok('ac', fixed);
  if mgr then select count(distinct (r.ch, r.msg_id)) into rep from public.chat_reports r
      left join public.chat_msgs a on r.ch = 'ac' and a.id = r.msg_id left join public.friend_msgs f on r.ch = 'fr' and f.id = r.msg_id
      where coalesce(a.id, f.id) is not null and public.chat_judge_ok(r.ch, a.acad) and (gm or a.user_id <> uid); end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'p', t.phrase, 'x', t.body, 'at', t.at, 'n', t.name, 'k', t.pub, 'me', t.user_id = uid) || case when gm then jsonb_build_object('t', t.can_type) else '{}'::jsonb end order by t.id), '[]'::jsonb) into res
    from (select m.id, m.phrase, m.body, m.at, m.user_id, c.name, c.pub, c.can_type from public.chat_msgs m join public.chat_users c on c.user_id = m.user_id
          where m.acad = u.acad and m.at > now() - interval '30 days' and not m.hidden
            and not exists (select 1 from public.friend_blocks x where x.user_id = uid and x.target = m.user_id)
          order by m.id desc limit greatest(1, least(coalesce(p_limit, 50), 50))) t;
  return jsonb_build_object('acad', u.acad, 'name', u.name, 'ok', u.name_ok, 'gm', gm, 'mgr', mgr, 'rep', rep, 'msgs', res,
    'type', (gm or u.can_type) and (select type_ac from public.chat_conf where id = 1),
    'muted', case when u.muted_until > now() then u.muted_until end,
    'next', case when fixed is null and not gm and p_acad <> u.acad then u.acad_at + interval '7 days' end);
end $$;

create or replace function public.friend_sync(p_lv int, p_week int, p_streak int, p_share boolean, p_limit int default 50) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u public.chat_users := public.chat_me(); uid uuid := u.user_id; tz text := 'Asia/Taipei'; fr jsonb; inb jsonb; bl jsonb; ms jsonb;
begin
  p_lv := greatest(1, least(coalesce(p_lv, 1), 999)); p_week := greatest(0, least(coalesce(p_week, 0), 9999999)); p_streak := greatest(0, least(coalesce(p_streak, 0), 99999));
  if not coalesce(p_share, false) then p_lv := null; p_week := null; p_streak := null; end if;
  if (u.lv, u.week_xp, u.streak) is distinct from (p_lv, p_week, p_streak) or u.stat_at is null or u.stat_at < now() - interval '6 hours' then
    update public.chat_users set lv = p_lv, week_xp = p_week, streak = p_streak, stat_at = now() where user_id = uid;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('k', c.pub, 'n', c.name, 'acad', c.acad, 'lv', c.lv,
      'week', case when c.lv is null then null when date_trunc('week', c.stat_at at time zone tz) = date_trunc('week', now() at time zone tz) then c.week_xp else 0 end,
      'streak', case when c.lv is null then null when (c.stat_at at time zone tz)::date >= (now() at time zone tz)::date - 1 then c.streak else 0 end,
      'got', case when f.a = uid then f.cheer_b else f.cheer_a end,
      'sent', coalesce(((case when f.a = uid then f.cheer_a else f.cheer_b end) at time zone tz)::date = (now() at time zone tz)::date, false)) order by c.name), '[]'::jsonb) into fr
    from public.friends f join public.chat_users c on c.user_id = case when f.a = uid then f.b else f.a end
    where (f.a = uid or f.b = uid) and f.status = 'ok';
  select coalesce(jsonb_agg(jsonb_build_object('k', c.pub, 'n', c.name, 'acad', c.acad, 'at', f.at) order by f.at), '[]'::jsonb) into inb
    from public.friends f join public.chat_users c on c.user_id = f.by_user
    where (f.a = uid or f.b = uid) and f.status = 'wait' and f.by_user <> uid;
  select coalesce(jsonb_agg(jsonb_build_object('k', c.pub, 'n', c.name) order by x.at), '[]'::jsonb) into bl
    from public.friend_blocks x join public.chat_users c on c.user_id = x.target where x.user_id = uid;
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'p', t.phrase, 'x', t.body, 'at', t.at, 'n', t.name, 'k', t.pub, 'me', t.user_id = uid) order by t.id), '[]'::jsonb) into ms
    from (select m.id, m.phrase, m.body, m.at, m.user_id, c.name, c.pub from public.friend_msgs m join public.chat_users c on c.user_id = m.user_id
          where m.at > now() - interval '30 days' and not m.hidden and (m.user_id = uid
            or exists (select 1 from public.friends f where f.a = least(uid, m.user_id) and f.b = greatest(uid, m.user_id) and f.status = 'ok' and m.at >= f.at))   -- 成為夥伴之後的訊息才看得到
          order by m.id desc limit greatest(1, least(coalesce(p_limit, 50), 50))) t;
  return jsonb_build_object('name', u.name, 'ok', u.name_ok, 'muted', case when u.muted_until > now() then u.muted_until end, 'friends', fr, 'inbox', inb, 'blocks', bl, 'msgs', ms,
    'type', (public.is_super_admin() or u.can_type) and (select type_fr from public.chat_conf where id = 1));
end $$;

revoke all on function public.chat_norm(text), public.chat_filter(text), public.chat_judge_ok(text,text) from public, anon, authenticated;
revoke all on function public.chat_say(text,text), public.chat_report(text,bigint), public.chat_report_list(), public.chat_judge(text,bigint,text,int), public.chat_admin(text,text,boolean) from public, anon;
grant execute on function public.chat_say(text,text), public.chat_report(text,bigint), public.chat_report_list(), public.chat_judge(text,bigint,text,int), public.chat_admin(text,text,boolean) to authenticated;
