-- WhoDrives Plus 3.7 – upozornění na mobil (Web Push). Spusť po schema.sql a plus.sql, jde pustit opakovaně.
--
-- Co server ví: že nějaké zařízení (náhodné ID) ve skupině chce upozornění a kam je push služba
-- (Google/Apple/Mozilla) doručí. Kdo to je a co v upozornění stojí, neví – text šifruje appka klíčem skupiny
-- a rozšifruje ho až telefon příjemce.
-- Klíče VAPID si serverová funkce push-send vygeneruje sama při prvním použití a uloží je sem,
-- soukromý klíč nikdy neopustí server a nikdo ho nemusí nikam vkládat.

create table if not exists public.wd_push_subs (
  group_id   uuid not null references public.wd_groups(id) on delete cascade,
  sid        text not null,
  endpoint   text not null,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now(),
  primary key (group_id, sid)
);
alter table public.wd_push_subs enable row level security;
revoke all on table public.wd_push_subs from public, anon, authenticated;

create table if not exists public.wd_push_keys (
  id         int primary key check (id = 1),
  pub        text not null,
  jwk        jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.wd_push_keys enable row level security;
revoke all on table public.wd_push_keys from public, anon, authenticated;

-- jen známé push služby, ať funkce neposílá požadavky kamkoli
create or replace function public.wd_push_endpoint_ok(p text)
returns boolean language sql immutable as $$
  select p is not null and length(p) <= 1000 and p ~ '^https://(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/'
$$;

-- appka: tohle zařízení chce upozornění z téhle skupiny
create or replace function public.wd_sub_set(p_secret text, p_sid text, p_endpoint text, p_p256dh text, p_auth text)
returns boolean
language plpgsql security definer set search_path = public, pg_temp
as $$
declare gid uuid := wd_group_id(p_secret);
begin
  if p_sid is null or p_sid !~ '^[a-z0-9]{8,24}$' or not wd_push_endpoint_ok(p_endpoint)
     or p_p256dh is null or p_p256dh !~ '^[A-Za-z0-9_-]{80,100}$'
     or p_auth is null or p_auth !~ '^[A-Za-z0-9_-]{16,32}$' then
    raise exception 'bad_sub' using errcode = '22023';
  end if;
  if (select count(*) from wd_push_subs where group_id = gid and sid <> p_sid) >= 60 then
    raise exception 'too_many' using errcode = '53400';
  end if;
  insert into wd_push_subs (group_id, sid, endpoint, p256dh, auth)
  values (gid, p_sid, p_endpoint, p_p256dh, p_auth)
  on conflict (group_id, sid) do update
    set endpoint = excluded.endpoint, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
  return true;
end $$;

create or replace function public.wd_sub_del(p_secret text, p_sid text)
returns boolean
language plpgsql security definer set search_path = public, pg_temp
as $$
declare gid uuid := wd_group_id(p_secret);
begin
  delete from wd_push_subs where group_id = gid and sid = p_sid;
  return found;
end $$;

revoke all on function public.wd_sub_set(text, text, text, text, text) from public;
revoke all on function public.wd_sub_del(text, text) from public;
grant execute on function public.wd_sub_set(text, text, text, text, text) to anon, authenticated;
grant execute on function public.wd_sub_del(text, text) to anon, authenticated;

-- jen pro funkci push-send (service role): kam poslat, smazat neplatné, klíče VAPID
create or replace function public.wd_push_targets(p_secret text, p_sids text[])
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $$
declare gid uuid := wd_group_id(p_secret);
begin
  return coalesce((select jsonb_agg(jsonb_build_object('sid', sid, 'endpoint', endpoint, 'p256dh', p256dh, 'auth', auth))
                     from (select * from wd_push_subs where group_id = gid and sid = any(p_sids[1:20])) s), '[]'::jsonb);
end $$;

create or replace function public.wd_push_gone(p_secret text, p_sid text)
returns boolean
language plpgsql security definer set search_path = public, pg_temp
as $$
declare gid uuid := wd_group_id(p_secret);
begin
  delete from wd_push_subs where group_id = gid and sid = p_sid;
  return found;
end $$;

create or replace function public.wd_push_vapid(p_pub text default null, p_jwk jsonb default null)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if p_pub is not null and p_jwk is not null then
    insert into wd_push_keys (id, pub, jwk) values (1, p_pub, p_jwk) on conflict (id) do nothing;
  end if;
  return (select jsonb_build_object('pub', pub, 'jwk', jwk) from wd_push_keys where id = 1);
end $$;

revoke all on function public.wd_push_targets(text, text[]) from public, anon, authenticated;
revoke all on function public.wd_push_gone(text, text) from public, anon, authenticated;
revoke all on function public.wd_push_vapid(text, jsonb) from public, anon, authenticated;
grant execute on function public.wd_push_targets(text, text[]) to service_role;
grant execute on function public.wd_push_gone(text, text) to service_role;
grant execute on function public.wd_push_vapid(text, jsonb) to service_role;
