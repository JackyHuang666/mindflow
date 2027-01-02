-- 導師認證（2027-01-02；已套用到雲端，這裡是備份，不要重跑）。教室權限見 rooms.sql
create table public.tutor_certs (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default '',
  game_id text,
  target int not null check (target between 51 and 60),
  note text not null default '',
  stats jsonb not null default '{}',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  at timestamptz not null default now(),
  reason text not null default '',
  by_name text,
  decided_at timestamptz
);
create unique index tutor_certs_one_pending on public.tutor_certs (user_id) where status = 'pending';
create index tutor_certs_user_at on public.tutor_certs (user_id, at desc);
alter table public.tutor_certs enable row level security;
revoke all on public.tutor_certs from anon, authenticated;
grant select on public.tutor_certs to authenticated;
create policy tc_sel on public.tutor_certs for select to authenticated
  using (user_id = (select auth.uid()) or (select public.my_role()) = 'SUPER_ADMIN');

-- 玩家送出申請：同一時間只有一筆待審；已有同等級的待審就沿用
create function public.cert_request(p_target int, p_note text, p_stats jsonb) returns setof public.tutor_certs
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); r public.tutor_certs%rowtype; pl public.players%rowtype;
begin
  if u is null then raise exception '請先登入'; end if;
  if p_target is null or p_target not between 51 and 60 then raise exception '認證等級不正確'; end if;
  if p_stats is not null and (jsonb_typeof(p_stats) <> 'object' or octet_length(p_stats::text) > 3000) then raise exception '申請資料格式不正確'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text, 51));
  select * into r from public.tutor_certs where user_id = u and status = 'pending';
  if found and r.target = p_target then return next r; return; end if;
  if (select count(*) from public.tutor_certs where user_id = u and at > now() - interval '1 day') >= 10 then raise exception '今天申請太多次，請明天再試'; end if;
  delete from public.tutor_certs where user_id = u and status = 'pending';
  select * into pl from public.players where user_id = u;
  insert into public.tutor_certs (user_id, name, game_id, target, note, stats)
  values (u, coalesce(nullif(pl.name, ''), '玩家'), pl.game_id, p_target, left(coalesce(p_note, ''), 80), coalesce(p_stats, '{}')) returning * into r;
  return next r;
end $$;

-- GM 指派教室給已認證的玩家：還不是成員就建立講師身分並直接綁定，學員／訪客改為講師
create function public.tutor_rooms(p_user uuid, p_rooms text[]) returns text
language plpgsql security definer set search_path = '' as $$
declare m public.members%rowtype; nm text; n int := coalesce(cardinality(p_rooms), 0);
begin
  if public.my_role() is distinct from 'SUPER_ADMIN' then raise exception '只有 GM 能指派教室'; end if;
  select * into m from public.members where user_id = p_user limit 1;
  if not found then
    if n = 0 then return null; end if;
    select c.name into nm from public.tutor_certs c where c.user_id = p_user and c.status = 'approved' order by c.at desc limit 1;
    if not found then raise exception '這位玩家還沒有通過導師認證'; end if;
    insert into public.members (id, name, role, academy, user_id) values ('u-' || replace(gen_random_uuid()::text, '-', ''), nm, 'INSTRUCTOR', 'water', p_user) returning * into m;
  elsif m.role in ('STUDENT', 'GUEST') then
    if n = 0 then return m.id; end if;
    update public.members set role = 'INSTRUCTOR', academy = coalesce(academy, 'water') where id = m.id;
  elsif m.role <> 'INSTRUCTOR' then
    if n = 0 then return m.id; end if;
    raise exception '這位是管理者，不能改成講師';
  end if;
  perform public.room_assign(m.id, p_rooms);
  return m.id;
end $$;

-- GM 審核；p_rooms 有勾選時同時指派教室（要嘛全部成功，要嘛全部不動）
create function public.cert_decide(p_id bigint, p_ok boolean, p_reason text, p_rooms text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.tutor_certs%rowtype;
begin
  if public.my_role() is distinct from 'SUPER_ADMIN' then raise exception '只有 GM 能審核導師認證'; end if;
  if p_ok is null or (not p_ok and coalesce(trim(p_reason), '') = '') then raise exception '請填寫退回原因'; end if;
  update public.tutor_certs set status = case when p_ok then 'approved' else 'rejected' end, reason = left(coalesce(p_reason, ''), 80),
    by_name = (select name from public.members where user_id = auth.uid() limit 1), decided_at = now()
  where id = p_id and status = 'pending' returning * into r;
  if not found then raise exception '這筆申請已經處理過，請重新整理'; end if;
  if p_ok and p_rooms is not null then perform public.tutor_rooms(r.user_id, p_rooms); end if;
end $$;
revoke execute on function public.cert_request(int, text, jsonb), public.tutor_rooms(uuid, text[]), public.cert_decide(bigint, boolean, text, text[]) from public, anon;
grant execute on function public.cert_request(int, text, jsonb), public.tutor_rooms(uuid, text[]), public.cert_decide(bigint, boolean, text, text[]) to authenticated;
