-- Operaciones públicas con validación en el servidor (el navegador nunca escribe directo en tablas privadas).

-- Horarios ocupados de un consultorio: solo inicio, fin y estado, sin datos del paciente.
create or replace function public.public_busy(p_clinic uuid)
returns table (id uuid, start_at timestamptz, end_at timestamptz, status text, hold_until timestamptz)
language sql stable security definer set search_path = public as $$
  select a.id, a.start_at, a.end_at, a.status, a.hold_until
  from public.appointments a
  where a.clinic_id = p_clinic and a.end_at > now() - interval '1 day'
    and a.status in ('por_verificar','reservada','confirmada','atendida')
$$;

-- Reserva pública: valida servicio, horario, choque y adelanto; crea o reutiliza al paciente por DNI.
create or replace function public.public_book(
  p_clinic uuid, p_service uuid, p_start timestamptz,
  p_dni text, p_first text, p_last text, p_phone text, p_email text,
  p_source text default 'web', p_method text default null, p_op text default null, p_screenshot text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  c public.clinics; s public.services; v_end timestamptz; v_patient uuid; v_appt uuid;
  v_dep numeric; v_needs boolean; v_dow int; h jsonb; v_local timestamp;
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
  v_local := p_start at time zone 'America/Lima';
  v_dow := extract(dow from v_local);
  h := c.hours -> v_dow::text;
  if h is null or jsonb_typeof(h) = 'null' then raise exception 'Ese día no atendemos.'; end if;
  if v_local::time < (h->>'open')::time or (v_end at time zone 'America/Lima')::time > (h->>'close')::time then
    raise exception 'Ese horario está fuera de la atención del consultorio.';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_clinic::text));
  if exists (
    select 1 from public.appointments a
    where a.clinic_id = p_clinic and a.start_at < v_end and a.end_at > p_start
      and (a.status in ('reservada','confirmada','atendida') or (a.status = 'por_verificar' and (a.hold_until is null or a.hold_until > now())))
  ) then raise exception 'Ese horario acaba de ocuparse. Elige otro.'; end if;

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

  insert into public.appointments (clinic_id, patient_id, service_id, start_at, end_at, status, source, hold_until)
  values (p_clinic, v_patient, p_service, p_start, v_end,
          case when v_needs then 'por_verificar' else 'reservada' end,
          case when p_source in ('web','bot','whatsapp') then p_source else 'web' end,
          case when v_needs then now() + interval '2 hours' end)
  returning id into v_appt;

  if v_needs then
    insert into public.deposits (clinic_id, appointment_id, patient_id, method, amount, operation_number, screenshot_url)
    values (p_clinic, v_appt, v_patient, case when p_method = 'plin' then 'plin' else 'yape' end, v_dep, p_op, p_screenshot);
  end if;

  return jsonb_build_object('appointmentId', v_appt, 'needsDeposit', v_needs);
end $$;

-- Cuenta del paciente: DNI + código de paciente (lo entrega el consultorio). Devuelve solo lo suyo.
create or replace function public.patient_portal(p_slug text, p_dni text, p_code text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p public.patients;
begin
  select pt.* into p from public.patients pt join public.clinics c on c.id = pt.clinic_id
  where c.slug = p_slug and pt.dni = p_dni and pt.portal_code = p_code;
  if not found then return null; end if;
  return jsonb_build_object(
    'patient', jsonb_build_object('id', p.id, 'clinicId', p.clinic_id, 'dni', p.dni, 'firstName', p.first_name, 'lastName', p.last_name, 'phone', p.phone, 'email', p.email, 'createdAt', p.created_at),
    'appointments', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'clinicId', a.clinic_id, 'patientId', a.patient_id, 'serviceId', a.service_id, 'start', a.start_at, 'end', a.end_at, 'status', a.status, 'source', a.source, 'createdAt', a.created_at)) from public.appointments a where a.patient_id = p.id), '[]'::jsonb),
    'visits', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'clinicId', v.clinic_id, 'patientId', v.patient_id, 'date', v.date, 'title', v.title, 'notes', v.notes, 'amount', v.amount, 'paid', v.paid, 'chart', v.chart, 'createdAt', v.created_at)) from public.visits v where v.patient_id = p.id), '[]'::jsonb),
    'files', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'clinicId', f.clinic_id, 'patientId', f.patient_id, 'name', f.name, 'kind', f.kind, 'url', f.url, 'mime', f.mime, 'visibleToPatient', true, 'createdAt', f.created_at)) from public.files f where f.patient_id = p.id and f.visible_to_patient), '[]'::jsonb)
  );
end $$;

create or replace function public.patient_cancel(p_slug text, p_dni text, p_code text, p_appointment uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare p public.patients;
begin
  select pt.* into p from public.patients pt join public.clinics c on c.id = pt.clinic_id
  where c.slug = p_slug and pt.dni = p_dni and pt.portal_code = p_code;
  if not found then return false; end if;
  update public.appointments set status = 'cancelada'
  where id = p_appointment and patient_id = p.id and start_at > now() and status in ('reservada','confirmada');
  return found;
end $$;

-- Primer ingreso: el primer usuario reclama un consultorio sin dueño, y el primero de todos es superadmin.
create or replace function public.claim_clinic(p_clinic uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Inicia sesión primero.'; end if;
  if exists (select 1 from public.memberships where clinic_id = p_clinic) then return false; end if;
  insert into public.memberships (clinic_id, user_id, role) values (p_clinic, auth.uid(), 'admin');
  return true;
end $$;

create or replace function public.claim_superadmin()
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Inicia sesión primero.'; end if;
  if exists (select 1 from public.superadmins) then return false; end if;
  insert into public.superadmins (user_id) values (auth.uid());
  return true;
end $$;

revoke all on function public.public_book, public.patient_portal, public.patient_cancel, public.public_busy, public.claim_clinic, public.claim_superadmin from public;
grant execute on function public.public_busy, public.public_book, public.patient_portal, public.patient_cancel to anon, authenticated;
grant execute on function public.claim_clinic, public.claim_superadmin to authenticated;

-- ===== Archivos =====
insert into storage.buckets (id, name, public) values
  ('vitrina', 'vitrina', true),   -- logos y fotos de la página pública
  ('deposits', 'deposits', false), -- capturas de Yape/Plin
  ('clinical', 'clinical', false)  -- radiografías, fotos clínicas, recetas
on conflict (id) do nothing;

create policy vitrina_staff_write on storage.objects for insert to authenticated
  with check (bucket_id = 'vitrina' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy deposits_anon_upload on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'deposits' and exists (select 1 from public.clinics c where c.id::text = (storage.foldername(name))[1]));
create policy deposits_staff_read on storage.objects for select to authenticated
  using (bucket_id = 'deposits' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy clinical_staff_all on storage.objects for all to authenticated
  using (bucket_id = 'clinical' and public.is_member(((storage.foldername(name))[1])::uuid))
  with check (bucket_id = 'clinical' and public.is_member(((storage.foldername(name))[1])::uuid));
-- El paciente puede abrir solo los archivos que el doctor marcó como visibles (ruta aleatoria e imposible de adivinar).
create policy clinical_patient_visible on storage.objects for select to anon, authenticated
  using (bucket_id = 'clinical' and exists (select 1 from public.files f where f.url = name and f.visible_to_patient));
