-- 身心智慧學院：學院頻道（快捷語聊天）
-- 只新增 2 張表和 5 個函式，不修改現有資料。整段一起執行；中途出錯會全部取消。
begin;

-- 資料表不開放給前端，只能透過下面的函式存取
create table public.chat_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  acad text not null check (acad in ('earth','water','fire','wind','light')),
  acad_at timestamptz,                         -- 上次「更換」學院的時間；null＝還沒換過，第一次不限制
  name text not null check (char_length(name) between 1 and 16),
  name_locked boolean not null default false,  -- GM 改過名字：玩家改暱稱不再覆蓋
  muted_until timestamptz
);
create table public.chat_msgs (
  id bigint generated always as identity primary key,
  acad text not null check (acad in ('earth','water','fire','wind','light')),
  user_id uuid not null references auth.users(id) on delete cascade,
  phrase smallint not null check (phrase between 1 and 200),   -- 第幾句快捷語，不存文字
  at timestamptz not null default now()
);
create index chat_msgs_acad_id on public.chat_msgs (acad, id desc);
create index chat_msgs_user_at on public.chat_msgs (user_id, at desc);
create index chat_msgs_at on public.chat_msgs (at);
alter table public.chat_users enable row level security;
alter table public.chat_msgs enable row level security;
revoke all on public.chat_users, public.chat_msgs from anon, authenticated;

-- 登記自己的學院與名稱，回傳狀態與最近訊息
create function public.chat_feed(p_acad text, p_name text, p_limit int default 50) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); u public.chat_users%rowtype; fixed text; nm text; gm boolean; ac text; res jsonb;
begin
  if uid is null then raise exception '請先登入'; end if;
  gm := public.is_super_admin();
  select m.academy into fixed from public.members m where m.user_id = uid;
  nm := coalesce(nullif(left(trim(regexp_replace(coalesce(p_name,''), '[[:cntrl:]]', '', 'g')), 16), ''), '同學');
  if p_acad is null or p_acad not in ('earth','water','fire','wind','light') then p_acad := 'earth'; end if;
  insert into public.chat_users(user_id, acad, name) values (uid, coalesce(fixed, p_acad), nm) on conflict (user_id) do nothing;
  select * into u from public.chat_users where user_id = uid for update;
  ac := coalesce(fixed, case when p_acad <> u.acad and (gm or u.acad_at is null or u.acad_at < now() - interval '7 days') then p_acad else u.acad end);
  if ac <> u.acad or (not u.name_locked and nm <> u.name) then
    update public.chat_users set acad = ac,
      acad_at = case when ac <> u.acad then now() else acad_at end,
      name = case when name_locked then name else nm end
      where user_id = uid returning * into u;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'p', t.phrase, 'at', t.at, 'n', t.name, 'me', t.user_id = uid) order by t.id), '[]'::jsonb) into res
    from (select m.id, m.phrase, m.at, m.user_id, c.name from public.chat_msgs m join public.chat_users c on c.user_id = m.user_id
          where m.acad = u.acad and m.at > now() - interval '30 days' order by m.id desc limit greatest(1, least(coalesce(p_limit, 50), 50))) t;
  return jsonb_build_object('acad', u.acad, 'name', u.name, 'gm', gm, 'msgs', res,
    'muted', case when u.muted_until > now() then u.muted_until end,
    'next', case when fixed is null and not gm and p_acad <> u.acad then u.acad_at + interval '7 days' end);
end $$;

create function public.chat_send(p_phrase int) returns bigint
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); u public.chat_users%rowtype; newid bigint;
begin
  if uid is null then raise exception '請先登入'; end if;
  if p_phrase is null or p_phrase not between 1 and 200 then raise exception '沒有這句快捷語'; end if;
  select * into u from public.chat_users where user_id = uid for update;   -- 鎖住自己這一列，同時送出也只算一則
  if not found then raise exception '請先開啟學院頻道'; end if;
  if u.muted_until > now() then raise exception '目前被禁言，暫時不能發言'; end if;
  if exists (select 1 from public.chat_msgs where user_id = uid and at > clock_timestamp() - interval '5 seconds') then raise exception '慢慢來，5 秒後再說下一句'; end if;
  if (select count(*) from public.chat_msgs where user_id = uid and at > now() - interval '1 day') >= 200 then raise exception '今天說了好多話，明天再聊吧'; end if;
  insert into public.chat_msgs(acad, user_id, phrase, at) values (u.acad, uid, p_phrase, clock_timestamp()) returning id into newid;
  delete from public.chat_msgs where at < now() - interval '30 days';
  return newid;
end $$;

-- GM 管理：以訊息編號指定對象，不需要知道對方身分。p_act：del／mute（p_days 天）／rename（p_name）
create function public.chat_mod(p_id bigint, p_act text, p_days int default null, p_name text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare target uuid; nm text;
begin
  if auth.uid() is null or not public.is_super_admin() then raise exception '只有 GM 可以管理頻道'; end if;
  select user_id into target from public.chat_msgs where id = p_id;
  if not found then raise exception '找不到這則訊息'; end if;
  if p_act = 'del' then delete from public.chat_msgs where id = p_id;
  elsif p_act = 'mute' then
    if target = auth.uid() then raise exception '不能禁言自己'; end if;
    update public.chat_users set muted_until = now() + make_interval(days => greatest(1, least(coalesce(p_days, 1), 3650))) where user_id = target;
  elsif p_act = 'rename' then
    nm := nullif(left(trim(regexp_replace(coalesce(p_name,''), '[[:cntrl:]]', '', 'g')), 16), '');
    if nm is null then raise exception '請輸入名字'; end if;
    update public.chat_users set name = nm, name_locked = true where user_id = target;
  else raise exception '沒有這個操作'; end if;
end $$;

create function public.chat_muted() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_super_admin() then raise exception '只有 GM 可以管理頻道'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('g', p.game_id, 'n', c.name, 'until', c.muted_until) order by c.muted_until), '[]'::jsonb)
    from public.chat_users c join public.players p on p.user_id = c.user_id where c.muted_until > now());
end $$;

create function public.chat_unmute(p_game_id text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_super_admin() then raise exception '只有 GM 可以管理頻道'; end if;
  update public.chat_users c set muted_until = null from public.players p where p.user_id = c.user_id and p.game_id = p_game_id;
end $$;

revoke all on function public.chat_feed(text,text,int), public.chat_send(int), public.chat_mod(bigint,text,int,text), public.chat_muted(), public.chat_unmute(text) from public, anon;
grant execute on function public.chat_feed(text,text,int), public.chat_send(int), public.chat_mod(bigint,text,int,text), public.chat_muted(), public.chat_unmute(text) to authenticated;

commit;
