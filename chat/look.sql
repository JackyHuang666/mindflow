-- 身心智慧學院：夥伴頁顯示好友的造型（2026-12-26，已套用 migration friend_look，不要重跑）。先套用 chat/care.sql
-- 只存造型代號「套裝_性別|髮型|眼飾|頭飾|頭飾顏色」（wardrobe.js 的 lookCode()）；玩家關閉分享時清空。
alter table public.chat_users add column look text check (look is null or look ~ '^[a-z0-9_|]{1,60}$');

drop function public.friend_sync(int, int, int, boolean, int);
create function public.friend_sync(p_lv int, p_week int, p_streak int, p_share boolean, p_limit int default 50, p_look text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u public.chat_users := public.chat_me(); uid uuid := u.user_id; tz text := 'Asia/Taipei'; fr jsonb; inb jsonb; bl jsonb; ms jsonb;
begin
  p_lv := greatest(1, least(coalesce(p_lv, 1), 999)); p_week := greatest(0, least(coalesce(p_week, 0), 9999999)); p_streak := greatest(0, least(coalesce(p_streak, 0), 99999));
  if p_look is null or p_look !~ '^[a-z0-9_|]{1,60}$' then p_look := u.look; end if;   -- 舊版遊戲不會傳，保留原值
  if not coalesce(p_share, false) then p_lv := null; p_week := null; p_streak := null; p_look := null; end if;
  if (u.lv, u.week_xp, u.streak, u.look) is distinct from (p_lv, p_week, p_streak, p_look) or u.stat_at is null or u.stat_at < now() - interval '6 hours' then
    update public.chat_users set lv = p_lv, week_xp = p_week, streak = p_streak, look = p_look, stat_at = now() where user_id = uid;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('k', c.pub, 'n', c.name, 'acad', c.acad, 'lv', c.lv, 'look', c.look,
      'week', case when c.lv is null then null when date_trunc('week', c.stat_at at time zone tz) = date_trunc('week', now() at time zone tz) then c.week_xp else 0 end,
      'streak', case when c.lv is null then null when (c.stat_at at time zone tz)::date >= (now() at time zone tz)::date - 1 then c.streak else 0 end,
      'got', case when f.a = uid then f.cheer_b else f.cheer_a end,
      'sent', coalesce(((case when f.a = uid then f.cheer_a else f.cheer_b end) at time zone tz)::date = (now() at time zone tz)::date, false)) order by c.name), '[]'::jsonb) into fr
    from public.friends f join public.chat_users c on c.user_id = case when f.a = uid then f.b else f.a end
    where (f.a = uid or f.b = uid) and f.status = 'ok';
  select coalesce(jsonb_agg(jsonb_build_object('k', c.pub, 'n', c.name, 'acad', c.acad, 'look', c.look, 'at', f.at) order by f.at), '[]'::jsonb) into inb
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
revoke all on function public.friend_sync(int, int, int, boolean, int, text) from public, anon;
grant execute on function public.friend_sync(int, int, int, boolean, int, text) to authenticated;
notify pgrst, 'reload schema';
