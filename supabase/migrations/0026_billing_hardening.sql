-- ─────────────────────────────────────────────────────────────────────────
-- 0026 · Blindaje de la prueba gratis y del plan
--
-- Antes: cada cuenta nueva recibía 14 días de Pro al primer `lp_entitlement`.
-- Con cuentas nuevas (o alias tipo nombre+1@gmail.com) se encadenaban pruebas
-- sin fin.
--
-- Ahora:
--  · La prueba la concede SOLO la función `billing` (clave de servicio) con
--    `lp_grant_trial`, una vez por equipo y una vez por correo normalizado
--    (lp_trial_claims). La app manda un identificador del equipo (hash).
--  · La prueba queda atada a ese equipo (trial_device): en otro PC, o pidiendo
--    la licencia con otro identificador, cuenta como Gratis.
--  · Las pruebas antiguas (sin equipo) se respetan hasta que terminen.
--  · Los planes pagados y el plan Iglesia no dependen del equipo.
-- ─────────────────────────────────────────────────────────────────────────

alter table public.lp_subscriptions add column if not exists trial_device text;

create table if not exists public.lp_trial_claims (
  claim      text primary key,            -- 'dev:<sha256>' | 'email:<correo normalizado>'
  user_id    uuid not null,
  created_at timestamptz not null default now()
);
alter table public.lp_trial_claims enable row level security;
-- Sin políticas: solo el servidor (service role) la lee y escribe.

-- Lo que ya existía también cuenta como prueba usada (por correo).
insert into public.lp_trial_claims (claim, user_id)
select 'email:' || case
         when x.dom in ('gmail.com', 'googlemail.com') then replace(split_part(x.loc, '+', 1), '.', '') || '@gmail.com'
         else split_part(x.loc, '+', 1) || '@' || x.dom end,
       x.user_id
  from (select s.user_id, split_part(lower(a.email), '@', 1) as loc, split_part(lower(a.email), '@', 2) as dom
          from public.lp_subscriptions s join auth.users a on a.id = s.user_id
         where a.email like '%@%' and s.trial_ends_at is not null) x
on conflict (claim) do nothing;

-- ── Conceder la prueba (solo servidor) ───────────────────────────────────
-- Devuelve true si se concedió ahora. Si la cuenta ya tiene fila, no hace nada.
-- Si el equipo o el correo ya tuvieron prueba con otra cuenta, crea la fila
-- en Gratis (sin prueba).
create or replace function public.lp_grant_trial(p_uid uuid, p_device text, p_email text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  used boolean;
begin
  if p_uid is null or p_device is null or p_device !~ '^[0-9a-f]{64}$' then
    return false;
  end if;
  perform 1 from public.lp_subscriptions where user_id = p_uid;
  if found then return false; end if;

  -- Serializa por equipo para que dos cuentas a la vez no se cuelen.
  perform pg_advisory_xact_lock(hashtext('lp_trial:' || p_device));

  select exists (
    select 1 from public.lp_trial_claims
     where user_id <> p_uid
       and (claim = 'dev:' || p_device or (p_email is not null and claim = 'email:' || p_email))
  ) into used;

  if used then
    insert into public.lp_subscriptions (user_id, plan, status)
    values (p_uid, 'free', 'none')
    on conflict (user_id) do nothing;
    return false;
  end if;

  insert into public.lp_subscriptions (user_id, plan, status, trial_ends_at, trial_device)
  values (p_uid, 'pro', 'trial', now() + interval '14 days', p_device)
  on conflict (user_id) do nothing;
  if not found then return false; end if;

  insert into public.lp_trial_claims (claim, user_id) values ('dev:' || p_device, p_uid) on conflict (claim) do nothing;
  if p_email is not null then
    insert into public.lp_trial_claims (claim, user_id) values ('email:' || p_email, p_uid) on conflict (claim) do nothing;
  end if;
  return true;
end;
$$;

revoke all on function public.lp_grant_trial(uuid, text, text) from public, anon, authenticated;
grant execute on function public.lp_grant_trial(uuid, text, text) to service_role;

-- ── ¿Qué plan tengo? (ya no crea pruebas; la prueba vale solo en su equipo) ──
drop function if exists public.lp_entitlement();

create or replace function public.lp_entitlement(p_device text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  s   public.lp_subscriptions;
  ch  record;
  t   timestamptz := now();
begin
  if uid is null then
    return jsonb_build_object('plan', 'free', 'status', 'anon');
  end if;

  select * into s from public.lp_subscriptions where user_id = uid;

  -- 1) Su propia suscripción pagada (cancelada también vale hasta fin del periodo)
  if found and s.status in ('active', 'past_due', 'canceled') and s.current_period_end is not null and s.current_period_end > t then
    return jsonb_build_object('plan', s.plan, 'status', s.status, 'until', s.current_period_end,
      'interval', s.billing_interval, 'source', case when s.provider = 'comp' then 'comp' else 'own' end,
      'library_id', s.library_id, 'founder', s.founder);
  end if;

  -- 2) Cubierto por el plan Iglesia de una librería en la que es miembro.
  select c.user_id as owner, c.current_period_end as until, c.library_id
    into ch
    from public.lp_subscriptions c
   where c.plan = 'church'
     and c.status in ('active', 'past_due', 'canceled')
     and c.current_period_end > t
     and c.library_id is not null
     and (c.user_id = uid or uid in (
           select x.user_id from (
             select m.user_id,
                    row_number() over (order by (m.user_id = c.user_id) desc, m.created_at, m.user_id) as rn
               from public.memberships m
              where m.library_id = c.library_id) x
            where x.rn <= c.seats))
   order by c.current_period_end desc
   limit 1;
  if found then
    return jsonb_build_object('plan', 'church', 'status', 'member', 'until', ch.until,
      'source', 'church', 'library_id', ch.library_id, 'founder', coalesce(s.founder, false));
  end if;

  -- 3) Prueba vigente (atada a su equipo si se concedió con equipo)
  if s.user_id is not null and s.trial_ends_at is not null and s.trial_ends_at > t
     and (s.trial_device is null or s.trial_device = p_device) then
    return jsonb_build_object('plan', 'pro', 'status', 'trial', 'until', s.trial_ends_at,
      'source', 'trial', 'founder', s.founder);
  end if;

  -- 4) Gratis
  return jsonb_build_object('plan', 'free',
    'status', case
      when s.user_id is null then 'none'
      when s.trial_ends_at is not null and s.trial_ends_at > t then 'trial_other_device'
      when s.trial_ends_at is not null then 'trial_ended'
      else 'none' end,
    'trial_ended_at', s.trial_ends_at, 'founder', coalesce(s.founder, false),
    'last_status', s.status);
end;
$$;

revoke all on function public.lp_entitlement(text) from public, anon;
grant execute on function public.lp_entitlement(text) to authenticated;
