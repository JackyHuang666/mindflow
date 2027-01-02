-- 講師教室權限（2027-01-02；已套用到雲端，這裡是備份，不要重跑）
-- room_teachers：哪位講師（members.id）負責哪些教室；只有 GM 能改。
-- room_boards：每間教室的教學投影內容；所有人可讀，只能透過 room_save 寫入（GM 或被指派的講師）。
create table public.room_teachers (
  member_id text primary key references public.members(id) on delete cascade,
  rooms text[] not null default '{}',
  updated_at timestamptz not null default now()
);
create table public.room_boards (
  id text primary key check (id ~ '^live-[a-z0-9-]{1,30}$'),
  data jsonb not null,
  by_id text,
  updated_at timestamptz not null default now()
);
alter table public.room_teachers enable row level security;
alter table public.room_boards enable row level security;
revoke all on public.room_teachers, public.room_boards from anon, authenticated;
grant select on public.room_teachers to authenticated;
grant select (id, data, updated_at) on public.room_boards to anon, authenticated;
create policy rt_sel on public.room_teachers for select to authenticated
  using (member_id = (select public.my_id()) or (select public.my_role()) = 'SUPER_ADMIN');
create policy rb_sel on public.room_boards for select to anon, authenticated using (true);

create function public.room_assign(p_member text, p_rooms text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare r text[];
begin
  if public.my_role() is distinct from 'SUPER_ADMIN' then raise exception '只有 GM 能指派教室'; end if;
  if not exists (select 1 from public.members where id = p_member and role = 'INSTRUCTOR') then raise exception '只有講師能指派教室'; end if;
  select coalesce(array_agg(distinct x order by x), '{}') into r from unnest(coalesce(p_rooms, '{}')) x;
  if cardinality(r) > 40 or exists (select 1 from unnest(r) x where x is null or x !~ '^live-[a-z0-9-]{1,30}$') then raise exception '教室代號不正確'; end if;
  insert into public.room_teachers (member_id, rooms, updated_at) values (p_member, r, now())
  on conflict (member_id) do update set rooms = excluded.rooms, updated_at = excluded.updated_at;
end $$;

create function public.room_save(p_id text, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.members%rowtype; d jsonb;
begin
  select * into m from public.members where user_id = auth.uid() limit 1;
  if not found then raise exception '請先登入並綁定學院身分'; end if;
  if m.role is distinct from 'SUPER_ADMIN' and not (m.role = 'INSTRUCTOR' and exists
     (select 1 from public.room_teachers t where t.member_id = m.id and p_id = any(t.rooms)))
  then raise exception '你沒有這間教室的編輯權限'; end if;
  if p_id is null or p_id !~ '^live-[a-z0-9-]{1,30}$' then raise exception '教室代號不正確'; end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' or octet_length(p_data::text) > 40000 then raise exception '內容格式不正確或太長'; end if;
  d := p_data || jsonb_build_object('by', m.name, 'at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
  insert into public.room_boards (id, data, by_id, updated_at) values (p_id, d, m.id, now())
  on conflict (id) do update set data = excluded.data, by_id = excluded.by_id, updated_at = excluded.updated_at;
  return d;
end $$;
revoke execute on function public.room_assign(text, text[]), public.room_save(text, jsonb) from public, anon;
grant execute on function public.room_assign(text, text[]), public.room_save(text, jsonb) to authenticated;
