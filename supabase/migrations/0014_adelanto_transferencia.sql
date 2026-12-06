-- 0014 · Adelanto por transferencia bancaria, además de Yape y Plin.
-- El consultorio guarda su cuenta (banco, número de cuenta y/o CCI, titular) y el paciente puede pagar el adelanto
-- por transferencia y subir la captura, igual que con Yape o Plin. La cuenta es pública como el número de Yape:
-- el paciente la necesita para pagar. Mismas reglas que src/core/payment.ts.

alter table public.clinics
  add column if not exists bank_name text not null default ''
    constraint clinics_bank_name_fmt check (char_length(bank_name) <= 40),
  add column if not exists bank_account text not null default ''
    constraint clinics_bank_account_fmt check (bank_account = '' or (bank_account ~ '^[0-9]+(-[0-9]+)*$'
      and char_length(regexp_replace(bank_account, '[^0-9]', '', 'g')) between 8 and 20)),
  add column if not exists bank_cci text not null default ''
    constraint clinics_bank_cci_fmt check (bank_cci ~ '^(|[0-9]{20})$'),
  add column if not exists bank_holder text not null default ''
    constraint clinics_bank_holder_fmt check (char_length(bank_holder) <= 80);

alter table public.deposits drop constraint if exists deposits_method_check;
alter table public.deposits add constraint deposits_method_check check (method in ('yape','plin','transferencia'));

-- Reserva pública (la de 0007): guarda «transferencia» como medio de pago y la rechaza si el consultorio no tiene
-- una cuenta completa. Misma firma, así que los permisos (anon, authenticated) se mantienen.
create or replace function public.public_book(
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
  if v_needs and p_method = 'transferencia'
     and not (c.bank_name <> '' and c.bank_holder <> '' and (c.bank_account <> '' or c.bank_cci <> '')) then
    raise exception 'Este consultorio no recibe transferencias. Paga por Yape o Plin.';
  end if;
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
    values (p_clinic, v_appt, v_patient, case when p_method in ('plin','transferencia') then p_method else 'yape' end, v_dep, p_op, p_screenshot);
  end if;

  return jsonb_build_object('appointmentId', v_appt, 'needsDeposit', v_needs, 'dentistId', v_dentist);
end $$;
