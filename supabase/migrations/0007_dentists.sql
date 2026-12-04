-- Agenda por dentista (2026-12-03).
-- Un consultorio puede tener varios dentistas, cada uno con su horario y los servicios que atiende.
-- Sin dentistas cargados todo sigue como antes: una sola agenda y una cita por horario.
-- Con dentistas, la misma hora se puede reservar una vez por dentista, y el paciente elige con quién
-- (o «el primero disponible»). Las citas sin dentista asignado ocupan la hora de todos, por seguridad.

create table if not exists public.dentists (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80), -- como lo ve el paciente: «Dra. Ana Torres»
  specialty text not null default '' check (length(specialty) <= 80),
  color text not null default '' check (color = '' or color ~ '^#[0-9a-f]{6}$'),
  hours jsonb, -- null = el horario del consultorio
  service_ids uuid[] not null default '{}', -- vacío = atiende todos los servicios
  bookable boolean not null default true, -- se puede elegir en la reserva en línea
  active boolean not null default true, -- false = ya no atiende: no sale en la página ni en la reserva
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  unique (clinic_id, id)
);
create index if not exists dentists_clinic on public.dentists (clinic_id, sort_order);

alter table public.dentists enable row level security;
-- La página pública muestra a los dentistas activos; el personal ve también a los que ya no atienden.
create policy dentists_read on public.dentists for select using (active or private.is_member(clinic_id));
-- Agregarlos, cambiar su horario o quitarlos es configuración: solo el dentista a cargo (o GoDental).
create policy dentists_write on public.dentists for all
  using (private.is_clinic_admin(clinic_id)) with check (private.is_clinic_admin(clinic_id));

-- La cita y la atención guardan qué dentista atiende. La llave incluye el consultorio:
-- así nadie asigna un dentista de otro consultorio. Si se borra el dentista, la cita queda sin asignar.
alter table public.appointments add column if not exists dentist_id uuid;
alter table public.appointments add constraint appointments_dentist_fk
  foreign key (clinic_id, dentist_id) references public.dentists (clinic_id, id) on delete set null (dentist_id);
create index if not exists appointments_dentist_start on public.appointments (dentist_id, start_at) where dentist_id is not null;

alter table public.visits add column if not exists dentist_id uuid;
alter table public.visits add constraint visits_dentist_fk
  foreign key (clinic_id, dentist_id) references public.dentists (clinic_id, id) on delete set null (dentist_id);

alter publication supabase_realtime add table public.dentists;

-- ¿Cabe la cita [p_start, p_end) en este horario semanal? Revisa el día, la apertura, el cierre y el refrigerio (hora de Lima).
create or replace function private.fits_hours(h jsonb, p_start timestamptz, p_end timestamptz)
returns boolean language plpgsql stable set search_path = '' as $$
declare
  v_local timestamp := p_start at time zone 'America/Lima';
  v_end timestamp := p_end at time zone 'America/Lima';
  d jsonb;
begin
  d := h -> extract(dow from v_local)::int::text;
  if d is null or jsonb_typeof(d) <> 'object' then return false; end if;
  if v_end::date <> v_local::date then return false; end if;
  if v_local::time < (d->>'open')::time or v_end::time > (d->>'close')::time then return false; end if;
  if coalesce(d->>'breakStart', '') <> '' and coalesce(d->>'breakEnd', '') <> ''
     and v_local::time < (d->>'breakEnd')::time and v_end::time > (d->>'breakStart')::time then return false; end if;
  return true;
end $$;
revoke all on function private.fits_hours(jsonb, timestamptz, timestamptz) from public;

-- Horarios ocupados: ahora dicen también de qué dentista son (sin datos del paciente).
drop function if exists public.public_busy(uuid);
create function public.public_busy(p_clinic uuid)
returns table (id uuid, start_at timestamptz, end_at timestamptz, status text, hold_until timestamptz, dentist_id uuid)
language sql stable security definer set search_path = public as $$
  select a.id, a.start_at, a.end_at, a.status, a.hold_until, a.dentist_id
  from public.appointments a
  where a.clinic_id = p_clinic and a.end_at > now() - interval '1 day'
    and a.status in ('por_verificar','reservada','confirmada','atendida')
$$;

-- Reserva pública con dentista. p_dentist null = «el primero disponible».
drop function if exists public.public_book(uuid, uuid, timestamptz, text, text, text, text, text, text, text, text, text);
create function public.public_book(
  p_clinic uuid, p_service uuid, p_start timestamptz,
  p_dni text, p_first text, p_last text, p_phone text, p_email text,
  p_source text default 'web', p_method text default null, p_op text default null, p_screenshot text default null,
  p_dentist uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  c public.clinics; s public.services; d public.dentists; v_end timestamptz; v_patient uuid; v_appt uuid;
  v_dep numeric; v_needs boolean; v_dow int; h jsonb; v_local timestamp; v_dentist uuid; v_team boolean;
begin
  select * into c from public.clinics where id = p_clinic;
  if not found then raise exception 'El consultorio no existe.'; end if;
  if coalesce((c.features->>'reservaOnline')::boolean, false) = false then raise exception 'La reserva en línea está desactivada.'; end if;
  select * into s from public.services where id = p_service and clinic_id = p_clinic and bookable;
  if not found then raise exception 'Ese servicio no se puede reservar en línea.'; end if;
  if p_dni !~ '^\d{8}$' then raise exception 'El DNI debe tener 8 dígitos.'; end if;
  if length(trim(coalesce(p_first,''))) = 0 or length(trim(coalesce(p_last,''))) = 0 then raise exception 'Escribe tu nombre y apellidos.'; end if;
  if p_start < now() + interval '30 minutes' or p_start > now() + interval '60 days' then raise exception 'Ese horario ya no está disponible.'; end if;

  v_end := p_start + make_interval(mins => s.duration_min);
  perform pg_advisory_xact_lock(hashtext(p_clinic::text));
  v_team := exists (select 1 from public.dentists where clinic_id = p_clinic and active and bookable);

  if not v_team then
    -- Sin dentistas cargados: una sola agenda, como siempre.
    v_local := p_start at time zone 'America/Lima';
    v_dow := extract(dow from v_local);
    h := c.hours -> v_dow::text;
    if h is null or jsonb_typeof(h) = 'null' then raise exception 'Ese día no atendemos.'; end if;
    if not private.fits_hours(c.hours, p_start, v_end) then raise exception 'Ese horario está fuera de la atención del consultorio.'; end if;
    if exists (
      select 1 from public.appointments a
      where a.clinic_id = p_clinic and a.start_at < v_end and a.end_at > p_start
        and (a.status in ('reservada','confirmada','atendida') or (a.status = 'por_verificar' and (a.hold_until is null or a.hold_until > now())))
    ) then raise exception 'Ese horario acaba de ocuparse. Elige otro.'; end if;
  else
    -- Con dentistas: el elegido, o el primero (en el orden del consultorio) que atiende el servicio y está libre.
    for d in
      select * from public.dentists
      where clinic_id = p_clinic and active and bookable
        and (p_dentist is null or id = p_dentist)
        and (cardinality(service_ids) = 0 or p_service = any(service_ids))
      order by sort_order, created_at
    loop
      if private.fits_hours(coalesce(d.hours, c.hours), p_start, v_end) and not exists (
        select 1 from public.appointments a
        where a.clinic_id = p_clinic and (a.dentist_id = d.id or a.dentist_id is null)
          and a.start_at < v_end and a.end_at > p_start
          and (a.status in ('reservada','confirmada','atendida') or (a.status = 'por_verificar' and (a.hold_until is null or a.hold_until > now())))
      ) then
        v_dentist := d.id;
        exit;
      end if;
    end loop;
    if v_dentist is null then raise exception 'Ese horario acaba de ocuparse. Elige otro.'; end if;
  end if;

  v_dep := case
    when s.deposit is null then 0
    when s.deposit->>'type' = 'fijo' then (s.deposit->>'value')::numeric
    else round(s.price * (s.deposit->>'value')::numeric / 100) end;
  v_needs := v_dep > 0 and coalesce((c.features->>'adelantoYape')::boolean, false);
  if v_needs and (p_op is null or length(p_op) < 6 or p_screenshot is null) then raise exception 'Este servicio pide un adelanto para separar el horario.'; end if;
  if v_needs and exists (select 1 from public.deposits where clinic_id = p_clinic and operation_number = p_op and status <> 'rechazado') then
    raise exception 'Ese número de operación ya fue usado en otra reserva.';
  end if;

  -- Paciente existente: no se cambian sus datos desde la web pública.
  insert into public.patients (clinic_id, dni, first_name, last_name, phone, email)
  values (p_clinic, p_dni, trim(p_first), trim(p_last), coalesce(p_phone,''), nullif(trim(coalesce(p_email,'')), ''))
  on conflict (clinic_id, dni) do update set dni = excluded.dni
  returning id into v_patient;

  insert into public.appointments (clinic_id, patient_id, service_id, dentist_id, start_at, end_at, status, source, hold_until)
  values (p_clinic, v_patient, p_service, v_dentist, p_start, v_end,
          case when v_needs then 'por_verificar' else 'reservada' end,
          case when p_source in ('web','bot','whatsapp') then p_source else 'web' end,
          case when v_needs then now() + interval '2 hours' end)
  returning id into v_appt;

  if v_needs then
    insert into public.deposits (clinic_id, appointment_id, patient_id, method, amount, operation_number, screenshot_url)
    values (p_clinic, v_appt, v_patient, case when p_method = 'plin' then 'plin' else 'yape' end, v_dep, p_op, p_screenshot);
  end if;

  return jsonb_build_object('appointmentId', v_appt, 'needsDeposit', v_needs, 'dentistId', v_dentist);
end $$;

revoke all on function public.public_book(uuid, uuid, timestamptz, text, text, text, text, text, text, text, text, text, uuid), public.public_busy(uuid) from public;
grant execute on function public.public_book(uuid, uuid, timestamptz, text, text, text, text, text, text, text, text, text, uuid), public.public_busy(uuid) to anon, authenticated;

-- Cuenta del paciente: sus citas y atenciones dicen con qué dentista.
create or replace function public.patient_portal(p_slug text, p_dni text, p_code text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare p public.patients;
begin
  p := private.portal_patient(p_slug, p_dni, p_code);
  if p.id is null then return null; end if;
  return jsonb_build_object(
    'patient', jsonb_build_object('id', p.id, 'clinicId', p.clinic_id, 'dni', p.dni, 'firstName', p.first_name, 'lastName', p.last_name, 'phone', p.phone, 'email', p.email, 'createdAt', p.created_at),
    'appointments', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', a.id, 'clinicId', a.clinic_id, 'patientId', a.patient_id, 'serviceId', a.service_id, 'dentistId', a.dentist_id, 'start', a.start_at, 'end', a.end_at, 'status', a.status, 'source', a.source, 'createdAt', a.created_at))) from public.appointments a where a.patient_id = p.id), '[]'::jsonb),
    'visits', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', v.id, 'clinicId', v.clinic_id, 'patientId', v.patient_id, 'dentistId', v.dentist_id, 'date', v.date, 'title', v.title, 'notes', v.notes, 'amount', v.amount, 'paid', v.paid, 'chart', v.chart, 'createdAt', v.created_at))) from public.visits v where v.patient_id = p.id), '[]'::jsonb),
    'files', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'clinicId', f.clinic_id, 'patientId', f.patient_id, 'name', f.name, 'kind', f.kind, 'url', f.url, 'mime', f.mime, 'visibleToPatient', true, 'createdAt', f.created_at)) from public.files f where f.patient_id = p.id and f.visible_to_patient), '[]'::jsonb)
  );
end $$;
revoke all on function public.patient_portal(text, text, text) from public;
grant execute on function public.patient_portal(text, text, text) to anon, authenticated;
