-- 身心智慧學院：真實夥伴＋夥伴頻道（聊天第 3 步），並為學院頻道加上「名字確認」
-- 先套用 chat/academy_chat.sql，再套用這一份。只需執行一次。
alter table public.chat_users
  add column pub uuid not null default gen_random_uuid() unique,  -- 給前端用的代號，不透露帳號或遊戲 ID
  add column name_ok boolean not null default false,              -- 玩家確認過「別人看到的名字」才能發言、加夥伴
  add column lv int, add column week_xp int, add column streak int, add column stat_at timestamptz,  -- 給夥伴看的成長摘要；玩家關閉分享時為 null
  add column inv_day date, add column inv_n int not null default 0;

create table public.friends (            -- 一對玩家一列，a < b
  a uuid not null references auth.users(id) on delete cascade,
  b uuid not null references auth.users(id) on delete cascade,
  status text not null check (status in ('wait','ok','no')),
  by_user uuid not null,                 -- 送出邀請的人
  at timestamptz not null default now(),
  cheer_a timestamptz, cheer_b timestamptz,   -- a／b 最近一次為對方加油
  primary key (a, b), check (a < b)
);
create index friends_b on public.friends (b);
create table public.friend_blocks (
  user_id uuid not null references auth.users(id) on delete cascade,
  target uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now(),
  primary key (user_id, target)
);
create index friend_blocks_target on public.friend_blocks (target);
create table public.friend_msgs (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  phrase smallint not null check (phrase between 1 and 200),
  at timestamptz not null default now()
);
create index friend_msgs_user_id on public.friend_msgs (user_id, id desc);
create index friend_msgs_at on public.friend_msgs (at);
alter table public.friends enable row level security;
alter table public.friend_blocks enable row level security;
alter table public.friend_msgs enable row level security;
revoke all on public.friends, public.friend_blocks, public.friend_msgs from anon, authenticated;

-- 內部用：取得並鎖住自己這一列，沒有就建立（不開放前端呼叫）
create function public.chat_me() returns public.chat_users
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); u public.chat_users%rowtype; fixed text;
begin
  if uid is null then raise exception '請先登入'; end if;
  select * into u from public.chat_users where user_id = uid for update;
  if not found then
    select m.academy into fixed from public.members m where m.user_id = uid;
    insert into public.chat_users(user_id, acad, name) values (uid, coalesce(fixed, 'earth'), '同學') on conflict (user_id) do nothing;
    select * into u from public.chat_users where user_id = uid for update;
  end if;
  return u;
end $$;

-- 內部用：發言與社交動作的共同檢查
create function public.chat_check(u public.chat_users) returns void
language plpgsql set search_path = '' as $$
begin
  if not u.name_ok then raise exception '請先確認別人會看到的名字'; end if;
  if u.muted_until > now() then raise exception '目前被禁言，暫時不能使用'; end if;
end $$;

-- 確認別人會看到的名字
create function public.chat_confirm(p_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare u public.chat_users := public.chat_me(); nm text;
begin
  nm := nullif(left(trim(regexp_replace(coalesce(p_name,''), '[[:cntrl:]]', '', 'g')), 16), '');
  if nm is null then raise exception '請輸入名字'; end if;
  update public.chat_users set name_ok = true, name = case when name_locked then name else nm end where user_id = u.user_id returning name into nm;
  return nm;
end $$;

create or replace function public.chat_feed(p_acad text, p_name text, p_limit int default 50) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u public.chat_users; uid uuid; fixed text; gm boolean; ac text; res jsonb; fresh boolean;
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
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'p', t.phrase, 'at', t.at, 'n', t.name, 'k', t.pub, 'me', t.user_id = uid) order by t.id), '[]'::jsonb) into res
    from (select m.id, m.phrase, m.at, m.user_id, c.name, c.pub from public.chat_msgs m join public.chat_users c on c.user_id = m.user_id
          where m.acad = u.acad and m.at > now() - interval '30 days'
            and not exists (select 1 from public.friend_blocks x where x.user_id = uid and x.target = m.user_id)
          order by m.id desc limit greatest(1, least(coalesce(p_limit, 50), 50))) t;
  return jsonb_build_object('acad', u.acad, 'name', u.name, 'ok', u.name_ok, 'gm', gm, 'msgs', res,
    'muted', case when u.muted_until > now() then u.muted_until end,
    'next', case when fixed is null and not gm and p_acad <> u.acad then u.acad_at + interval '7 days' end);
end $$;

create or replace function public.chat_send(p_phrase int) returns bigint
language plpgsql security definer set search_path = '' as $$
declare u public.chat_users := public.chat_me(); newid bigint;
begin
  if p_phrase is null or p_phrase not between 1 and 200 then raise exception '沒有這句快捷語'; end if;
  perform public.chat_check(u);
  if exists (select 1 from public.chat_msgs where user_id = u.user_id and at > clock_timestamp() - interval '5 seconds') then raise exception '慢慢來，5 秒後再說下一句'; end if;
  if (select count(*) from public.chat_msgs where user_id = u.user_id and at > now() - interval '1 day') >= 200 then raise exception '今天說了好多話，明天再聊吧'; end if;
  insert into public.chat_msgs(acad, user_id, phrase, at) values (u.acad, u.user_id, p_phrase, clock_timestamp()) returning id into newid;
  delete from public.chat_msgs where at < now() - interval '30 days';
  return newid;
end $$;

-- 夥伴清單、收到的邀請、封鎖名單、夥伴頻道訊息；順便更新自己給夥伴看的成長摘要
create function public.friend_sync(p_lv int, p_week int, p_streak int, p_share boolean, p_limit int default 50) returns jsonb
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
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'p', t.phrase, 'at', t.at, 'n', t.name, 'k', t.pub, 'me', t.user_id = uid) order by t.id), '[]'::jsonb) into ms
    from (select m.id, m.phrase, m.at, m.user_id, c.name, c.pub from public.friend_msgs m join public.chat_users c on c.user_id = m.user_id
          where m.at > now() - interval '30 days' and (m.user_id = uid
            or exists (select 1 from public.friends f where f.a = least(uid, m.user_id) and f.b = greatest(uid, m.user_id) and f.status = 'ok' and m.at >= f.at))   -- 成為夥伴之後的訊息才看得到
          order by m.id desc limit greatest(1, least(coalesce(p_limit, 50), 50))) t;
  return jsonb_build_object('name', u.name, 'ok', u.name_ok, 'muted', case when u.muted_until > now() then u.muted_until end, 'friends', fr, 'inbox', inb, 'blocks', bl, 'msgs', ms);
end $$;

-- 送出邀請：用遊戲 ID，或頻道訊息上的代號。對方不存在、封鎖了你、7 天內婉拒過，都一樣回覆成功，不透露原因
create function public.friend_invite(p_game_id text default null, p_k uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.chat_users := public.chat_me(); uid uuid := u.user_id; t uuid; f public.friends; d date := (now() at time zone 'Asia/Taipei')::date;
begin
  perform public.chat_check(u);
  if u.inv_day = d and u.inv_n >= 10 then raise exception '今天已經送出 10 個邀請，明天再邀請吧'; end if;
  if (select count(*) from public.friends x where (x.a = uid or x.b = uid) and x.status = 'ok') >= 50 then raise exception '夥伴已滿 50 位'; end if;
  if p_k is not null then select c.user_id into t from public.chat_users c where c.pub = p_k;
  else select p.user_id into t from public.players p where p.game_id = trim(p_game_id); end if;
  if t = uid then raise exception '不能邀請自己喔'; end if;
  if exists (select 1 from public.friend_blocks where user_id = uid and target = t) then raise exception '你已封鎖這位玩家，請先解除封鎖'; end if;
  if t is not null then
    select * into f from public.friends where a = least(uid, t) and b = greatest(uid, t) for update;
    if f.status = 'ok' then raise exception '你們已經是夥伴了'; end if;
  end if;
  update public.chat_users set inv_n = case when inv_day = d then inv_n + 1 else 1 end, inv_day = d where user_id = uid;
  if t is null or exists (select 1 from public.friend_blocks where user_id = t and target = uid) then return; end if;
  if f.status = 'wait' and f.by_user <> uid then perform public.friend_act((select pub from public.chat_users where user_id = t), 'accept'); return; end if;   -- 對方也邀請了你：直接成為夥伴
  if f.status = 'no' and f.by_user = uid and f.at > now() - interval '7 days' then return; end if;
  insert into public.friends(a, b, status, by_user) values (least(uid, t), greatest(uid, t), 'wait', uid)
    on conflict (a, b) do update set status = 'wait', by_user = uid, at = now() where friends.status = 'no';
end $$;

-- p_act：accept／decline／remove／cheer／block／unblock
create function public.friend_act(p_k uuid, p_act text) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.chat_users := public.chat_me(); uid uuid := u.user_id; t uuid; f public.friends; tz text := 'Asia/Taipei';
begin
  select user_id into t from public.chat_users where pub = p_k;
  if t is null or t = uid then raise exception '找不到這位玩家'; end if;
  if p_act = 'unblock' then delete from public.friend_blocks where user_id = uid and target = t; return; end if;
  if p_act = 'block' then
    if (select count(*) from public.friend_blocks where user_id = uid) >= 500 then raise exception '封鎖名單已滿'; end if;
    insert into public.friend_blocks(user_id, target) values (uid, t) on conflict do nothing;
    delete from public.friends where a = least(uid, t) and b = greatest(uid, t); return;
  end if;
  select * into f from public.friends where a = least(uid, t) and b = greatest(uid, t) for update;
  if p_act = 'accept' then
    if f.status is distinct from 'wait' or f.by_user = uid then raise exception '這個邀請已經不在了'; end if;
    perform public.chat_check(u);
    if (select count(*) from public.friends x where (x.a = uid or x.b = uid) and x.status = 'ok') >= 50 then raise exception '你的夥伴已滿 50 位'; end if;
    if (select count(*) from public.friends x where (x.a = t or x.b = t) and x.status = 'ok') >= 50 then raise exception '對方的夥伴已滿 50 位'; end if;
    update public.friends set status = 'ok', at = now(), cheer_a = null, cheer_b = null where a = f.a and b = f.b;
  elsif p_act = 'decline' then
    if f.status is distinct from 'wait' or f.by_user = uid then raise exception '這個邀請已經不在了'; end if;
    update public.friends set status = 'no', at = now() where a = f.a and b = f.b;
  elsif p_act = 'remove' then delete from public.friends where a = f.a and b = f.b and status = 'ok';
  elsif p_act = 'cheer' then
    if f.status is distinct from 'ok' then raise exception '你們還不是夥伴'; end if;
    perform public.chat_check(u);
    if ((case when f.a = uid then f.cheer_a else f.cheer_b end) at time zone tz)::date = (now() at time zone tz)::date then raise exception '今天已經為他加油過了，明天再來'; end if;
    update public.friends set cheer_a = case when a = uid then now() else cheer_a end, cheer_b = case when b = uid then now() else cheer_b end where a = f.a and b = f.b;
  else raise exception '沒有這個操作'; end if;
end $$;

create function public.friend_send(p_phrase int) returns bigint
language plpgsql security definer set search_path = '' as $$
declare u public.chat_users := public.chat_me(); newid bigint;
begin
  if p_phrase is null or p_phrase not between 1 and 200 then raise exception '沒有這句快捷語'; end if;
  perform public.chat_check(u);
  if exists (select 1 from public.friend_msgs where user_id = u.user_id and at > clock_timestamp() - interval '5 seconds') then raise exception '慢慢來，5 秒後再說下一句'; end if;
  if (select count(*) from public.friend_msgs where user_id = u.user_id and at > now() - interval '1 day') >= 200 then raise exception '今天說了好多話，明天再聊吧'; end if;
  insert into public.friend_msgs(user_id, phrase, at) values (u.user_id, p_phrase, clock_timestamp()) returning id into newid;
  delete from public.friend_msgs where at < now() - interval '30 days';
  return newid;
end $$;

revoke all on function public.chat_me(), public.chat_check(public.chat_users) from public, anon, authenticated;
revoke all on function public.chat_confirm(text), public.friend_sync(int,int,int,boolean,int), public.friend_invite(text,uuid), public.friend_act(uuid,text), public.friend_send(int) from public, anon;
grant execute on function public.chat_confirm(text), public.friend_sync(int,int,int,boolean,int), public.friend_invite(text,uuid), public.friend_act(uuid,text), public.friend_send(int) to authenticated;
