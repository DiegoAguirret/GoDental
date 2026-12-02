-- Endurecimiento de seguridad (auditoría del 2026-12-01).

-- 1) Las funciones internas de permisos salen del esquema expuesto por la API (public) a uno privado.
--    Las políticas RLS y de Storage siguen funcionando: apuntan a la función, no a su nombre.
create schema if not exists private;
grant usage on schema private to anon, authenticated;

alter function public.is_superadmin() set schema private;
alter function public.is_member(uuid) set schema private;
alter function public.file_is_visible(text) set schema private;

create or replace function private.is_superadmin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.superadmins where user_id = auth.uid())
$$;

create or replace function private.is_member(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships where clinic_id = c and user_id = auth.uid())
      or private.is_superadmin()
$$;

create or replace function private.file_is_visible(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.files f where f.url = p_path and f.visible_to_patient)
$$;

-- 2) Código de paciente con azar criptográfico.
alter table public.patients alter column portal_code
  set default lpad(((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 1000000)::text, 6, '0');

-- 3) Bloqueo por intentos fallidos en la cuenta del paciente: 5 errores en 15 minutos bloquean ese DNI 15 minutos.
create table if not exists private.portal_attempts (
  id bigint generated always as identity primary key,
  slug text not null,
  dni text not null,
  at timestamptz not null default now()
);
create index if not exists portal_attempts_key on private.portal_attempts (slug, dni, at);

create or replace function private.portal_locked(p_slug text, p_dni text) returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) >= 5 from private.portal_attempts
  where slug = p_slug and dni = p_dni and at > now() - interval '15 minutes'
$$;

create or replace function private.portal_patient(p_slug text, p_dni text, p_code text) returns public.patients
language plpgsql security definer set search_path = '' as $$
declare p public.patients;
begin
  if p_slug is null or p_dni !~ '^\d{8}$' or p_code !~ '^\d{6}$' then return null; end if;
  if private.portal_locked(p_slug, p_dni) then
    raise exception 'Demasiados intentos. Espera 15 minutos o pide tu código al consultorio.';
  end if;
  select pt.* into p from public.patients pt join public.clinics c on c.id = pt.clinic_id
  where c.slug = p_slug and pt.dni = p_dni and pt.portal_code = p_code;
  if not found then
    insert into private.portal_attempts (slug, dni) values (p_slug, p_dni);
    delete from private.portal_attempts where at < now() - interval '1 day';
    return null;
  end if;
  delete from private.portal_attempts where slug = p_slug and dni = p_dni;
  return p;
end $$;

create or replace function public.patient_portal(p_slug text, p_dni text, p_code text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare p public.patients;
begin
  p := private.portal_patient(p_slug, p_dni, p_code);
  if p.id is null then return null; end if;
  return jsonb_build_object(
    'patient', jsonb_build_object('id', p.id, 'clinicId', p.clinic_id, 'dni', p.dni, 'firstName', p.first_name, 'lastName', p.last_name, 'phone', p.phone, 'email', p.email, 'createdAt', p.created_at),
    'appointments', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'clinicId', a.clinic_id, 'patientId', a.patient_id, 'serviceId', a.service_id, 'start', a.start_at, 'end', a.end_at, 'status', a.status, 'source', a.source, 'createdAt', a.created_at)) from public.appointments a where a.patient_id = p.id), '[]'::jsonb),
    'visits', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'clinicId', v.clinic_id, 'patientId', v.patient_id, 'date', v.date, 'title', v.title, 'notes', v.notes, 'amount', v.amount, 'paid', v.paid, 'chart', v.chart, 'createdAt', v.created_at)) from public.visits v where v.patient_id = p.id), '[]'::jsonb),
    'files', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'clinicId', f.clinic_id, 'patientId', f.patient_id, 'name', f.name, 'kind', f.kind, 'url', f.url, 'mime', f.mime, 'visibleToPatient', true, 'createdAt', f.created_at)) from public.files f where f.patient_id = p.id and f.visible_to_patient), '[]'::jsonb)
  );
end $$;

create or replace function public.patient_cancel(p_slug text, p_dni text, p_code text, p_appointment uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare p public.patients;
begin
  p := private.portal_patient(p_slug, p_dni, p_code);
  if p.id is null then return false; end if;
  update public.appointments set status = 'cancelada'
  where id = p_appointment and patient_id = p.id and start_at > now() and status in ('reservada','confirmada');
  return found;
end $$;

-- 4) Reservas públicas: tope de citas próximas por DNI y de adelantos sin revisar por consultorio.
create or replace function private.booking_allowed(p_clinic uuid, p_dni text) returns boolean
language sql stable security definer set search_path = '' as $$
  select
    (select count(*) from public.appointments a join public.patients pt on pt.id = a.patient_id
      where a.clinic_id = p_clinic and pt.dni = p_dni and a.start_at > now()
        and a.status in ('por_verificar','reservada','confirmada')) < 3
    and
    (select count(*) from public.appointments a
      where a.clinic_id = p_clinic and a.status = 'por_verificar' and (a.hold_until is null or a.hold_until > now())) < 25
$$;

create or replace function public.public_book_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_dni text;
begin
  -- Solo aplica a las reservas que entran por la web pública (sin sesión de personal).
  if auth.uid() is not null and private.is_member(new.clinic_id) then return new; end if;
  select dni into v_dni from public.patients where id = new.patient_id;
  if not private.booking_allowed(new.clinic_id, v_dni) then
    raise exception 'Ya tienes 3 citas próximas en este consultorio. Escríbenos por WhatsApp si necesitas otra.';
  end if;
  return new;
end $$;

drop trigger if exists appointments_public_guard on public.appointments;
create trigger appointments_public_guard before insert on public.appointments
  for each row execute function public.public_book_guard();
revoke all on function public.public_book_guard() from public, anon, authenticated;

-- 5) Archivos: tamaño y tipo permitidos por bucket.
update storage.buckets set file_size_limit = 3145728, allowed_mime_types = array['image/jpeg','image/png','image/webp'] where id = 'deposits';
update storage.buckets set file_size_limit = 10485760, allowed_mime_types = array['image/jpeg','image/png','image/webp','application/pdf'] where id = 'clinical';
update storage.buckets set file_size_limit = 2097152, allowed_mime_types = array['image/jpeg','image/png','image/webp','image/svg+xml'] where id = 'vitrina';

revoke all on function public.patient_portal, public.patient_cancel from public;
grant execute on function public.patient_portal, public.patient_cancel to anon, authenticated;
