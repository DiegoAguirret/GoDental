-- Roles por invitación (preparación para producción, 2026-12-01).
-- Antes: el primer usuario registrado podía hacerse superadmin o adueñarse de un consultorio sin dueño.
-- Ahora nadie se asigna permisos: el superadmin invita al dentista a cargo, y el dentista invita a su equipo.
-- Roles: superadmin (dueño de GoDental), admin (dentista a cargo del consultorio), staff (asistente).

drop function if exists public.claim_clinic(uuid);
drop function if exists public.claim_superadmin();

-- ¿El usuario actual está a cargo de este consultorio?
create or replace function private.is_clinic_admin(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships where clinic_id = c and user_id = auth.uid() and role = 'admin')
      or private.is_superadmin()
$$;

-- La configuración del consultorio (datos, servicios, promociones, respuestas del asistente) es solo del dentista a cargo.
-- El asistente sigue trabajando agenda, pacientes, adelantos e historias clínicas.
drop policy if exists clinics_update on public.clinics;
create policy clinics_update on public.clinics for update
  using (private.is_clinic_admin(id)) with check (private.is_clinic_admin(id));

drop policy if exists services_write on public.services;
create policy services_write on public.services for all
  using (private.is_clinic_admin(clinic_id)) with check (private.is_clinic_admin(clinic_id));

drop policy if exists promos_write on public.promotions;
create policy promos_write on public.promotions for all
  using (private.is_clinic_admin(clinic_id)) with check (private.is_clinic_admin(clinic_id));

drop policy if exists faqs_write on public.faqs;
create policy faqs_write on public.faqs for all
  using (private.is_clinic_admin(clinic_id)) with check (private.is_clinic_admin(clinic_id));

-- El dentista a cargo puede quitar a alguien de su equipo (no a sí mismo).
drop policy if exists memberships_clinic_admin_delete on public.memberships;
create policy memberships_clinic_admin_delete on public.memberships for delete
  using (private.is_clinic_admin(clinic_id) and user_id <> auth.uid());

-- ===== Invitaciones =====
create table if not exists public.invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  clinic_id uuid references public.clinics on delete cascade,
  role text not null check (role in ('superadmin','admin','staff')),
  invited_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now(),
  check ((role = 'superadmin') = (clinic_id is null))
);
create unique index if not exists invitations_unique
  on public.invitations (email, coalesce(clinic_id, '00000000-0000-0000-0000-000000000000'::uuid));

alter table public.invitations enable row level security;

create policy invitations_read on public.invitations for select
  using (private.is_superadmin() or (clinic_id is not null and private.is_clinic_admin(clinic_id)));
-- Solo el superadmin invita a otro superadmin; el dentista a cargo invita dentistas o asistentes a su consultorio.
create policy invitations_insert on public.invitations for insert
  with check (private.is_superadmin() or (clinic_id is not null and role in ('admin','staff') and private.is_clinic_admin(clinic_id)));
create policy invitations_delete on public.invitations for delete
  using (private.is_superadmin() or (clinic_id is not null and private.is_clinic_admin(clinic_id)));

-- Al entrar, la cuenta recibe los permisos a los que fue invitada. Exige el correo confirmado:
-- así nadie puede registrarse con el correo de otra persona y quedarse con su invitación.
create or replace function public.accept_invitations() returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_email text;
  n int := 0;
begin
  if auth.uid() is null then return 0; end if;
  select lower(u.email) into v_email from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null;
  if v_email is null then return 0; end if;

  insert into public.superadmins (user_id)
    select auth.uid() from public.invitations where email = v_email and role = 'superadmin'
    on conflict do nothing;

  insert into public.memberships (clinic_id, user_id, role)
    select clinic_id, auth.uid(), role from public.invitations where email = v_email and clinic_id is not null
    on conflict (clinic_id, user_id) do update set role = excluded.role;

  delete from public.invitations where email = v_email;
  get diagnostics n = row_count;
  return n;
end $$;

-- Equipo del consultorio: miembros con su correo e invitaciones pendientes. Solo lo ve quien está a cargo.
create or replace function public.clinic_team(p_clinic uuid)
returns table (user_id uuid, email text, role text, pending boolean, invitation_id uuid, is_me boolean)
language sql stable security definer set search_path = '' as $$
  select m.user_id, u.email::text, m.role, false, null::uuid, m.user_id = auth.uid()
    from public.memberships m join auth.users u on u.id = m.user_id
    where m.clinic_id = p_clinic and private.is_clinic_admin(p_clinic)
  union all
  select null::uuid, i.email, i.role, true, i.id, false
    from public.invitations i
    where i.clinic_id = p_clinic and private.is_clinic_admin(p_clinic)
$$;

revoke all on function public.accept_invitations(), public.clinic_team(uuid) from public, anon;
grant execute on function public.accept_invitations(), public.clinic_team(uuid) to authenticated;
revoke all on function private.is_clinic_admin(uuid) from public;
grant execute on function private.is_clinic_admin(uuid) to anon, authenticated;
