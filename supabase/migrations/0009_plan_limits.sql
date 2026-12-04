-- 0009 · Topes de cada plan (los mismos números que src/core/plans.ts).
--   Gratis: 2 dentistas (fichas con agenda), 2 cuentas de dentista a cargo y 1 asistente.
--   Pro:    6 dentistas, 6 cuentas de dentista a cargo y 6 asistentes.
-- Se revisan al crear: lo que ya existe se queda (un consultorio que baja de Pro a Gratis no pierde a nadie,
-- pero no puede agregar más hasta quedar bajo el tope).

create or replace function private.plan_limit(p_plan text, p_what text) returns int
language sql immutable set search_path = '' as $$
  select case p_what
    when 'dentists' then case p_plan when 'pro' then 6 else 2 end
    when 'admin' then case p_plan when 'pro' then 6 else 2 end
    when 'staff' then case p_plan when 'pro' then 6 else 1 end
  end
$$;

-- Dentistas: se bloquea la fila del consultorio para que dos clics a la vez no pasen el tope.
create or replace function private.check_dentist_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_plan text;
  v_max int;
  v_n int;
begin
  select plan into v_plan from public.clinics where id = new.clinic_id for update;
  v_max := private.plan_limit(v_plan, 'dentists');
  select count(*) into v_n from public.dentists where clinic_id = new.clinic_id;
  if v_n >= v_max then
    raise exception 'Tu plan % permite hasta % dentistas.', case v_plan when 'pro' then 'Pro' else 'Gratis' end, v_max
      using errcode = 'check_violation';
  end if;
  return new;
end $$;

drop trigger if exists dentists_plan_limit on public.dentists;
create trigger dentists_plan_limit before insert on public.dentists
  for each row execute function private.check_dentist_limit();

-- Equipo: miembros con ese rol más invitaciones pendientes, sin contar a la misma persona (reinvitarla no suma).
create or replace function private.check_team_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_plan text;
  v_max int;
  v_n int;
begin
  if new.clinic_id is null then return new; end if; -- invitación de superadmin: no es de un consultorio
  select plan into v_plan from public.clinics where id = new.clinic_id for update;
  v_max := private.plan_limit(v_plan, new.role);
  select count(*) into v_n from (
    select 1 from public.memberships m join auth.users u on u.id = m.user_id
      where m.clinic_id = new.clinic_id and m.role = new.role and lower(u.email) <> new.email
    union all
    select 1 from public.invitations i
      where i.clinic_id = new.clinic_id and i.role = new.role and i.email <> new.email
  ) t;
  if v_n >= v_max then
    raise exception 'Tu plan % permite hasta % %.', case v_plan when 'pro' then 'Pro' else 'Gratis' end, v_max,
      case new.role when 'staff' then case v_max when 1 then 'asistente' else 'asistentes' end else 'dentistas a cargo' end
      using errcode = 'check_violation';
  end if;
  return new;
end $$;

drop trigger if exists invitations_plan_limit on public.invitations;
create trigger invitations_plan_limit before insert on public.invitations
  for each row execute function private.check_team_limit();

revoke all on function private.plan_limit(text, text), private.check_dentist_limit(), private.check_team_limit() from public, anon, authenticated;
