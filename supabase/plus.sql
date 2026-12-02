-- WhoDrives Plus – předplatné pro celou skupinu (spusť po schema.sql, jde pustit opakovaně)
--
-- Co server o předplatném ví: jen to, do kdy má skupina Plus, a ID zákazníka/předplatného ve Stripe.
-- Obsah skupiny zůstává zašifrovaný, do Stripe nikdy nejde tajný odkaz skupiny, jen interní UUID.
-- Stav předplatného mění jen serverové funkce (Edge Functions) se service-role klíčem,
-- appka ho jen čte (wd_pull vrací plan_until).

alter table public.wd_groups
  add column if not exists plan_until      timestamptz,
  add column if not exists stripe_customer text,
  add column if not exists stripe_sub      text;

-- ---------------------------------------------------------------------
-- Pro billing-checkout / billing-portal: tajný token skupiny → interní ID a stav předplatného
create or replace function public.wd_billing_lookup(p_secret text)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  gid uuid := wd_group_id(p_secret);
  r   wd_groups;
begin
  select * into r from wd_groups where id = gid;
  return jsonb_build_object('id', r.id, 'customer', r.stripe_customer, 'sub', r.stripe_sub, 'plan_until', r.plan_until);
end $$;

-- Pro billing-webhook: zapíše stav předplatného podle Stripe
create or replace function public.wd_billing_set(p_group uuid, p_customer text, p_sub text, p_until timestamptz)
returns boolean
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  update wd_groups
     set stripe_customer = coalesce(p_customer, stripe_customer),
         stripe_sub      = coalesce(p_sub, stripe_sub),
         plan_until      = p_until
   where id = p_group;
  return found;
end $$;

revoke all on function public.wd_billing_lookup(text) from public, anon, authenticated;
revoke all on function public.wd_billing_set(uuid, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.wd_billing_lookup(text) to service_role;
grant execute on function public.wd_billing_set(uuid, text, text, timestamptz) to service_role;

-- ---------------------------------------------------------------------
-- wd_pull navíc vrací, do kdy má skupina Plus (starší verze appky to pole prostě ignorují)
create or replace function public.wd_pull(p_secret text, p_since bigint default 0)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  gid uuid := wd_group_id(p_secret);
  v_rows jsonb;
  cnt int;
  max_rev bigint;
  v_until timestamptz;
begin
  perform pg_advisory_xact_lock_shared(hashtextextended(gid::text, 0));

  select coalesce(jsonb_agg(jsonb_build_object('k', k, 'd', d, 'del', del, 'rev', rev) order by rev), '[]'::jsonb),
         count(*), max(rev)
    into v_rows, cnt, max_rev
    from (select k, d, del, rev from wd_docs
           where group_id = gid and rev > coalesce(p_since, 0)
           order by rev limit 1000) t;

  select plan_until into v_until from wd_groups where id = gid;

  return jsonb_build_object('docs', v_rows, 'rev', coalesce(max_rev, p_since, 0), 'more', cnt = 1000,
                            'plan_until', v_until);
end $$;
revoke all on function public.wd_pull(text, bigint) from public;
grant execute on function public.wd_pull(text, bigint) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 3.2: wd_push přijímá i dokumenty loc:<id jízdy> – poloha řidiče během jízdy.
-- Stejně jako ostatní dokumenty jsou šifrované v prohlížeči, server vidí jen šifru.
-- Jinak beze změny proti schema.sql.
create or replace function public.wd_push(p_secret text, p_docs jsonb)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  gid uuid := wd_group_id(p_secret);
  item jsonb;
  v_key text;
  total int;
begin
  if jsonb_typeof(p_docs) <> 'array' or jsonb_array_length(p_docs) > 100 then
    raise exception 'bad_payload' using errcode = '22023';
  end if;
  -- zápisy do jedné skupiny jdou postupně, aby čísla revizí odpovídala pořadí commitů
  perform pg_advisory_xact_lock(hashtextextended(gid::text, 0));

  for item in select * from jsonb_array_elements(p_docs) loop
    v_key := item->>'k';
    if v_key is null or length(v_key) > 64
       or v_key !~ '^(settings|(m|pr|r|p|c|t|loc):[a-z0-9]{1,24}|off:[0-9]{4}-[0-9]{2}-[0-9]{2}:[a-z0-9]{1,24})$' then
      raise exception 'bad_key' using errcode = '22023';
    end if;
    if pg_column_size(item->'d') > 4096 then
      raise exception 'doc_too_large' using errcode = '22023';
    end if;
    insert into wd_docs (group_id, k, d, del, rev, updated_at)
    values (gid, v_key,
            case when coalesce((item->>'del')::boolean, false) then null else item->'d' end,
            coalesce((item->>'del')::boolean, false),
            nextval('wd_rev_seq'), now())
    on conflict (group_id, k) do update
      set d = excluded.d, del = excluded.del, rev = excluded.rev, updated_at = excluded.updated_at;
  end loop;

  select count(*) into total from wd_docs where group_id = gid;
  if total > 20000 then
    raise exception 'group_full' using errcode = '53400';
  end if;
  update wd_groups set last_seen = now() where id = gid;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.wd_push(text, jsonb) from public;
grant execute on function public.wd_push(text, jsonb) to anon, authenticated;
