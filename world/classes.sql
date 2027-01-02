-- 班級加入碼（2027-01-02；已套用到雲端，這裡是備份，不要重跑）
-- 兩張表都不開放前端直接讀寫，只能用下面的函式。自動建立的學員 members.id 以 s- 開頭，移出最後一個班級時一併移除學院身分。
create table public.classes (
  id text primary key,
  name text not null check (char_length(name) between 1 and 40),
  academy text not null check (academy in ('earth','water','fire','wind','light')),
  code text not null unique,
  code_on boolean not null default true,
  max_n int not null default 50 check (max_n between 1 and 500),
  expires date,
  teacher text references public.members(id) on delete set null,
  grant_cfg jsonb,
  created_at timestamptz not null default now()
);
create table public.class_members (
  class_id text not null references public.classes(id) on delete cascade,
  member_id text not null references public.members(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (class_id, member_id)
);
create index class_members_member on public.class_members (member_id);
create index classes_teacher on public.classes (teacher);
alter table public.classes enable row level security;
alter table public.class_members enable row level security;
revoke all on public.classes, public.class_members from anon, authenticated;

create function public.class_new_code() returns text language plpgsql security definer set search_path = '' as $$
declare a text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; c text; b bytea;
begin
  loop
    b := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    select 'C' || string_agg(substr(a, get_byte(b, i) % 32 + 1, 1), '') into c from unnest(array[0,1,2,3,10,11,12]) i;
    exit when not exists (select 1 from public.classes where code = c);
  end loop;
  return c;
end $$;

-- 重算一位學員的班級授權：個別設定過的授權不動；否則用最近加入、有設定授權的班級
create function public.class_regrant(p_member text) returns void language plpgsql security definer set search_path = '' as $$
declare g public.grants%rowtype; k public.classes%rowtype;
begin
  select * into g from public.grants where admin_id = p_member;
  if found and coalesce(g.granted_by, '') not like 'class:%' then return; end if;
  select c.* into k from public.class_members m join public.classes c on c.id = m.class_id where m.member_id = p_member and c.grant_cfg is not null order by m.joined_at desc limit 1;
  if not found then delete from public.grants where admin_id = p_member; return; end if;
  insert into public.grants (id, admin_id, mode, games, cats, start_date, end_date, status, granted_by, updated_at)
  values ('g-' || replace(gen_random_uuid()::text, '-', ''), p_member, k.grant_cfg->>'mode', '{}', array(select jsonb_array_elements_text(k.grant_cfg->'cats')), '', coalesce(k.grant_cfg->>'end', ''), 'active', 'class:' || k.id, now())
  on conflict (admin_id) do update set mode = excluded.mode, games = excluded.games, cats = excluded.cats, start_date = excluded.start_date, end_date = excluded.end_date, status = excluded.status, granted_by = excluded.granted_by, updated_at = excluded.updated_at;
end $$;

-- GM 建立／修改班級
create function public.class_save(p_id text, p jsonb) returns text language plpgsql security definer set search_path = '' as $$
declare v text := p_id; g jsonb := nullif(p->'grant', 'null'::jsonb); r record;
begin
  if public.my_role() is distinct from 'SUPER_ADMIN' then raise exception '只有 GM 能管理班級'; end if;
  if coalesce(trim(p->>'name'), '') = '' then raise exception '請輸入班級名稱'; end if;
  if nullif(p->>'teacher', '') is not null and not exists (select 1 from public.members where id = p->>'teacher' and role = 'INSTRUCTOR') then raise exception '找不到這位講師'; end if;
  if g is not null then
    if coalesce(g->>'mode', '') not in ('all', 'category') or coalesce(g->>'end', '') !~ '^(\d{4}-\d{2}-\d{2})?$' then raise exception '遊戲授權設定不正確'; end if;
    if jsonb_typeof(g->'cats') is distinct from 'array' then g := g || '{"cats":[]}'; end if;
    if g->>'mode' = 'category' and jsonb_array_length(g->'cats') = 0 then raise exception '請至少選擇一個遊戲分類'; end if;
  end if;
  if v is null then
    v := 'c-' || replace(gen_random_uuid()::text, '-', '');
    insert into public.classes (id, name, academy, code, max_n, expires, teacher, grant_cfg)
    values (v, trim(p->>'name'), p->>'academy', public.class_new_code(), (p->>'max')::int, nullif(p->>'expires', '')::date, nullif(p->>'teacher', ''), g);
  else
    update public.classes set name = trim(p->>'name'), academy = p->>'academy', max_n = (p->>'max')::int, expires = nullif(p->>'expires', '')::date, teacher = nullif(p->>'teacher', ''), grant_cfg = g where id = v;
    if not found then raise exception '找不到這個班級'; end if;
    for r in select member_id from public.class_members where class_id = v loop perform public.class_regrant(r.member_id); end loop;
  end if;
  return v;
end $$;

-- GM 停用／開放加入、換新代碼
create function public.class_code(p_id text, p_on boolean, p_new boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.my_role() is distinct from 'SUPER_ADMIN' then raise exception '只有 GM 能管理班級'; end if;
  update public.classes set code_on = coalesce(p_on, code_on), code = case when p_new then public.class_new_code() else code end where id = p_id;
  if not found then raise exception '找不到這個班級'; end if;
end $$;

-- 移出一位學員；沒有其他班級、又是用班級碼建立的學員，收回學院身分（遊戲進度在玩家自己的存檔，不受影響）
create function public.class_drop(p_id text, p_member text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.my_role() is distinct from 'SUPER_ADMIN' then raise exception '只有 GM 能管理班級'; end if;
  delete from public.class_members where class_id = p_id and member_id = p_member;
  if not found then return; end if;
  if p_member like 's-%' and not exists (select 1 from public.class_members where member_id = p_member) then
    delete from public.members where id = p_member and role = 'STUDENT'; if found then return; end if;
  end if;
  perform public.class_regrant(p_member);
end $$;
create function public.class_delete(p_id text) returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if public.my_role() is distinct from 'SUPER_ADMIN' then raise exception '只有 GM 能管理班級'; end if;
  for r in select member_id from public.class_members where class_id = p_id loop perform public.class_drop(p_id, r.member_id); end loop;
  delete from public.classes where id = p_id;
end $$;

-- 班級與名單：GM 看全部，講師看自己負責的
create function public.class_data() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare gm boolean := public.my_role() = 'SUPER_ADMIN'; me text := public.my_id();
begin
  if me is null then return '[]'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'academy', c.academy, 'code', c.code, 'on', c.code_on, 'max', c.max_n, 'expires', c.expires, 'teacher', c.teacher, 'grant', c.grant_cfg,
      'list', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'gid', p.game_id, 'at', x.joined_at) order by x.joined_at)
        from public.class_members x join public.members m on m.id = x.member_id left join public.players p on p.user_id = m.user_id where x.class_id = c.id), '[]')) order by c.created_at desc)
    from public.classes c where gm or (public.my_role() = 'INSTRUCTOR' and c.teacher = me)), '[]');
end $$;

-- 加入前先看班級名稱與狀態（拿到代碼的人都能查）
create function public.class_peek(p_code text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', c.name, 'teacher', (select name from public.members where id = c.teacher),
    'state', case when not c.code_on then 'off' when c.expires < (now() at time zone 'Asia/Taipei')::date then 'expired'
      when (select count(*) from public.class_members where class_id = c.id) >= c.max_n then 'full' else 'ok' end)
  from public.classes c where c.code = upper(trim(p_code));
$$;

create function public.class_join(p_code text, p_name text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); c public.classes%rowtype; m public.members%rowtype; nm text;
begin
  if u is null then raise exception '請先登入'; end if;
  select * into c from public.classes where code = upper(trim(p_code)) for update;   -- 鎖住班級，同時掃碼也不會超過人數上限
  if not found then raise exception '班級代碼不正確或已更換'; end if;
  select * into m from public.members where user_id = u;
  if found and exists (select 1 from public.class_members where class_id = c.id and member_id = m.id) then return jsonb_build_object('name', c.name, 'again', true); end if;
  if not c.code_on then raise exception '這個班級已停止加入，請洽老師'; end if;
  if c.expires < (now() at time zone 'Asia/Taipei')::date then raise exception '班級代碼已過期，請洽老師'; end if;
  if (select count(*) from public.class_members where class_id = c.id) >= c.max_n then raise exception '這個班級已額滿，請洽老師'; end if;
  if m.id is null then
    nm := left(coalesce(nullif(trim(p_name), ''), (select nullif(name, '') from public.players where user_id = u), '學員'), 30);
    insert into public.members (id, name, role, academy, user_id) values ('s-' || replace(gen_random_uuid()::text, '-', ''), nm, 'STUDENT', c.academy, u) returning * into m;
  elsif m.role = 'GUEST' then update public.members set role = 'STUDENT' where id = m.id;
  elsif m.role <> 'STUDENT' then raise exception '你已經是講師或管理者，不用加入班級'; end if;
  insert into public.class_members (class_id, member_id) values (c.id, m.id);
  perform public.class_regrant(m.id);
  return jsonb_build_object('name', c.name);
end $$;
revoke execute on function public.class_new_code(), public.class_regrant(text), public.class_save(text, jsonb), public.class_code(text, boolean, boolean), public.class_drop(text, text), public.class_delete(text), public.class_data(), public.class_peek(text), public.class_join(text, text) from public, anon, authenticated;
grant execute on function public.class_save(text, jsonb), public.class_code(text, boolean, boolean), public.class_drop(text, text), public.class_delete(text), public.class_data(), public.class_peek(text), public.class_join(text, text) to authenticated;
grant execute on function public.class_peek(text) to anon;
