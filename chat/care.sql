-- 身心智慧學院：求助訊號辨識、關懷通知（聊天第 5 步）
-- 已於 2026-12-25 套用到雲端（migration：chat_care_alerts），這份是備份，不要重跑。
alter table public.chat_words add column kind text not null default 'bad' check (kind in ('bad','care'));   -- bad 擋下的用語、care GM 自訂的求助用語
create table public.chat_care (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  acad text not null, ch text not null check (ch in ('ac','fr')),
  body text not null, at timestamptz not null default now(),
  status text not null default 'new' check (status in ('new','done','false')),
  by_user uuid, done_at timestamptz
);
create index chat_care_status on public.chat_care (status, acad);
create index chat_care_user on public.chat_care (user_id, at);
alter table public.chat_care enable row level security;
revoke all on public.chat_care from anon, authenticated;

-- 內部用：是不是求助訊號。先拿掉口語誇飾（笑死、想死你了），再比對
create function public.chat_care_hit(p text) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare s text := public.chat_norm(p); c text;
begin
  c := regexp_replace(s, '想死(你|妳|您|我)(們)?了|(笑|累|餓|渴|熱|冷|氣|嚇|煩|吵|急|無聊|忙|美|帥|可愛|好吃|難吃|爽|擠|甜|酸|辣|貴|羨慕|開心)死|不想死|自殺防治|自殺突擊', '', 'g');
  return c ~ ('自殺|輕生|自殘|自傷|尋短|尋死|割腕|上吊|燒炭|跳樓|了結(自己|生命|一切|這一切)|結束(自己|我的?|這條|這個)?(生命|性命|一切|這一切)|一了百了'
    || '|不(想|要|願意|願)(再|繼續)*活(下去|著|了|$|[^動力潑絡躍化用])|活不下去|活著(好|很|真|太|真的)*(累|痛苦|沒意義|沒意思|沒有意義|幹嘛)|(想|好想|想要)(去)?死($|[^守記黨背心角纏撐馬])'
    || '|死了(算了|最好|就好|比較好)|不如死|我(真|應)*該死|我去死|想要?(永遠)?(消失|離開(這個?|人)世界?)|沒有我(會|就|都|也)*(更|比較)好|(傷害|弄傷|割|懲罰)(我)?自己|我(真的|快|快要|已經|好像|覺得|要)*撐不下去'
    || '|家暴|性侵|侵犯我|亂摸我|虐待我|被虐待|(爸|媽|爸爸|媽媽|爸媽|繼父|繼母|家人|老師|教練)(又|常|常常|一直|都|會|每天|昨天|今天)*打我'
    || '|suicid|killmyself|wanttodie|wannadie|endmylife|selfharm|hurtmyself')
    or exists (select 1 from public.chat_words w where w.kind = 'care' and position(public.chat_norm(w.word) in c) > 0);
end $$;

create or replace function public.chat_filter(p text) returns void language plpgsql security definer set search_path = '' as $$
declare t text := lower(normalize(p, NFKC)); s text := public.chat_norm(p);
begin
  if translate(s, '〇零一二三四五六七八九', '00123456789') ~ '[0-9]{7,}'
    or t ~ '[a-z0-9]\s*@|@\s*[a-z0-9_]' or t ~ 'https?:|www\.|[a-z0-9-]+\s*\.\s*(com|net|org|tw|me|gg|io|cc|app|link|ly|xyz|co|tv|cn|jp)([^a-z]|$)'
    or t ~ '(^|[^a-z])(line|ig|instagram|fb|facebook|messenger|wechat|weixin|telegram|tg|discord|dc|whatsapp|tiktok|snapchat|threads)([^a-z]|$)'
    or s ~ '臉書|微信|抖音|小紅書|加賴|我的賴|賴id|我的電話|我的手機' then raise exception '為了安全，請不要留下電話、網址或其他聯絡方式'; end if;
  if exists (select 1 from public.chat_words w where w.kind = 'bad' and position(public.chat_norm(w.word) in s) > 0) then raise exception '這句話裡有不適合的用語，換個說法吧'; end if;
end $$;

-- 打字發言。回傳 -1＝辨識到求助訊號：不發到頻道，改通知管理者，前端顯示關懷卡片
create or replace function public.chat_say(p_ch text, p_text text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare u public.chat_users := public.chat_me(); b text; newid bigint; cf public.chat_conf; lt timestamptz; n int; dup boolean;
begin
  if p_ch is null or p_ch not in ('ac','fr') then raise exception '沒有這個頻道'; end if;
  b := trim(regexp_replace(regexp_replace(left(coalesce(p_text, ''), 300), '[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]', '', 'g'), '[[:cntrl:][:space:]]+', ' ', 'g'));
  if b = '' then raise exception '還沒有輸入內容'; end if;
  if public.chat_care_hit(b) then   -- 排在所有限制之前：被禁言、沒開放打字、打太快也要接住
    if (select count(*) from public.chat_care where user_id = u.user_id and at > now() - interval '1 day') < 20 then
      insert into public.chat_care(user_id, acad, ch, body) values (u.user_id, u.acad, p_ch, b);
    end if;
    delete from public.chat_care where status <> 'new' and at < now() - interval '180 days';
    return -1;
  end if;
  perform public.chat_check(u);
  if not u.can_type and not public.is_super_admin() then raise exception '你的帳號目前只能用快捷語'; end if;
  select * into cf from public.chat_conf where id = 1;
  if not (case when p_ch = 'ac' then cf.type_ac else cf.type_fr end) then raise exception '目前暫停打字，請先用快捷語'; end if;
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

-- 關懷通知：GM 全部；學院管理者看自己學院的（含夥伴頻道）。未處理的全部＋最近處理過的 20 筆
create function public.chat_care_list() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); gm boolean := public.is_super_admin(); ac text; res jsonb;
begin
  if uid is null then raise exception '請先登入'; end if;
  select academy into ac from public.members where user_id = uid and role = 'ACADEMY_ADMIN';
  if not gm and ac is null then raise exception '沒有權限'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'x', q.body, 'at', q.at, 'ch', q.ch, 'acad', q.acad, 's', q.status, 'done', q.done_at, 'by', b.name, 'n', c.name, 'g', p.game_id, 'mail', au.email) order by (q.status = 'new') desc, q.at desc), '[]'::jsonb) into res
  from ((select * from public.chat_care k where k.status = 'new' and (gm or k.acad = ac)) union all (select * from public.chat_care k where k.status <> 'new' and (gm or k.acad = ac) order by k.done_at desc limit 20)) q
  join public.chat_users c on c.user_id = q.user_id left join public.players p on p.user_id = q.user_id left join auth.users au on au.id = q.user_id left join public.chat_users b on b.user_id = q.by_user;
  return res;
end $$;

-- p_act：done 已聯絡／false 誤判／new 改回未處理
create function public.chat_care_act(p_id bigint, p_act text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception '請先登入'; end if;
  if p_act is null or p_act not in ('done','false','new') then raise exception '沒有這個操作'; end if;
  update public.chat_care k set status = p_act, by_user = case when p_act = 'new' then null else uid end, done_at = case when p_act = 'new' then null else now() end
    where k.id = p_id and (public.is_super_admin() or exists (select 1 from public.members m where m.user_id = uid and m.role = 'ACADEMY_ADMIN' and m.academy = k.acad));
  if not found then raise exception '沒有權限'; end if;
end $$;

-- GM 設定：多了 care（自訂求助用語）
create or replace function public.chat_admin(p_act text default 'get', p_val text default null, p_on boolean default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v text := trim(coalesce(p_val, '')); n int;
begin
  if auth.uid() is null or not public.is_super_admin() then raise exception '只有 GM 可以設定'; end if;
  if p_act = 'type_ac' then update public.chat_conf set type_ac = p_on where id = 1;
  elsif p_act = 'type_fr' then update public.chat_conf set type_fr = p_on where id = 1;
  elsif p_act in ('word','care') then
    if p_on then
      if char_length(public.chat_norm(v)) not between 2 and 20 then raise exception '詞語要 2 到 20 個字'; end if;
      insert into public.chat_words(word, kind) values (public.chat_norm(v), case when p_act = 'care' then 'care' else 'bad' end) on conflict (word) do update set kind = excluded.kind;
    else delete from public.chat_words where word = v and kind = case when p_act = 'care' then 'care' else 'bad' end; end if;
  elsif p_act = 'type' then
    update public.chat_users c set can_type = p_on where c.pub::text = v or exists (select 1 from public.players p where p.user_id = c.user_id and p.game_id = v);
    get diagnostics n = row_count; if n = 0 then raise exception '找不到這位玩家，或他還沒有用過聊天'; end if;
  end if;
  return (select jsonb_build_object('type_ac', cf.type_ac, 'type_fr', cf.type_fr,
    'words', (select coalesce(jsonb_agg(w.word order by w.word), '[]'::jsonb) from public.chat_words w where w.kind = 'bad'),
    'cares', (select coalesce(jsonb_agg(w.word order by w.word), '[]'::jsonb) from public.chat_words w where w.kind = 'care'),
    'typers', (select coalesce(jsonb_agg(jsonb_build_object('k', c.pub, 'n', c.name, 'acad', c.acad, 'g', p.game_id) order by c.name), '[]'::jsonb) from public.chat_users c left join public.players p on p.user_id = c.user_id where c.can_type)) from public.chat_conf cf where cf.id = 1);
end $$;

revoke all on function public.chat_care_hit(text) from public, anon, authenticated;
revoke all on function public.chat_care_list(), public.chat_care_act(bigint,text) from public, anon;
grant execute on function public.chat_care_list(), public.chat_care_act(bigint,text) to authenticated;
