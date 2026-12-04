-- 0008 · Integridad de datos.
-- La base repite las reglas de src/core/validate.ts (mismos límites), para que ningún dato malo entre
-- aunque alguien salte la app (una llamada directa a la API, un error futuro en el código).
--   · Celulares: siempre guardados igual (9 dígitos «999742152», o «+» y 8 a 15 dígitos si es de otro país).
--     Un disparador los normaliza al guardar, así «51 999 742 152» o «999 742 152» quedan «999742152».
--   · Nombres de personas (titular del Yape/Plin, nombres y apellidos del paciente): sin números.
--   · Largo máximo de cada texto, precios y montos dentro de rango, adelanto coherente con el precio.

-- 1. Normalización de celulares ------------------------------------------------------------------
create or replace function private.norm_phone(p text) returns text
language sql immutable set search_path = '' as $$
  select case
    when btrim(coalesce(p, '')) = '' then ''
    when regexp_replace(p, '\D', '', 'g') ~ '^9[0-9]{8}$' then regexp_replace(p, '\D', '', 'g')
    when regexp_replace(p, '\D', '', 'g') ~ '^519[0-9]{8}$' then substr(regexp_replace(p, '\D', '', 'g'), 3)
    when btrim(p) like '+%' then '+' || regexp_replace(p, '\D', '', 'g')
    else regexp_replace(p, '\D', '', 'g')
  end
$$;

create or replace function private.norm_clinic_phones() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.whatsapp_clinic := private.norm_phone(new.whatsapp_clinic);
  new.whatsapp_doctor := private.norm_phone(new.whatsapp_doctor);
  new.yape_number := private.norm_phone(new.yape_number);
  return new;
end $$;

create or replace function private.norm_patient_phone() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.phone := private.norm_phone(new.phone);
  return new;
end $$;

drop trigger if exists clinics_norm_phones on public.clinics;
create trigger clinics_norm_phones before insert or update of whatsapp_clinic, whatsapp_doctor, yape_number
  on public.clinics for each row execute function private.norm_clinic_phones();

drop trigger if exists patients_norm_phone on public.patients;
create trigger patients_norm_phone before insert or update of phone
  on public.patients for each row execute function private.norm_patient_phone();

-- Los datos ya guardados pasan por la misma normalización (el disparador actúa en este update).
update public.clinics set whatsapp_clinic = whatsapp_clinic, whatsapp_doctor = whatsapp_doctor, yape_number = yape_number;
update public.patients set phone = phone;

-- 2. Restricciones -------------------------------------------------------------------------------
-- Celular válido ya normalizado: vacío, peruano de 9 dígitos que empieza en 9, o internacional con «+».
-- (Se repite en cada CHECK: una restricción no puede llamar a otra.)

alter table public.clinics
  add constraint clinics_name_len check (char_length(btrim(name)) between 1 and 80),
  add constraint clinics_slug_fmt check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  add constraint clinics_tagline_len check (char_length(tagline) <= 120),
  add constraint clinics_address_len check (char_length(address) <= 120),
  add constraint clinics_district_len check (char_length(district) <= 60),
  add constraint clinics_map_query_len check (char_length(map_query) <= 160),
  add constraint clinics_deposit_policy_len check (char_length(deposit_policy) <= 400),
  add constraint clinics_whatsapp_clinic_fmt check (whatsapp_clinic ~ '^(|9[0-9]{8}|\+[0-9]{8,15})$'),
  add constraint clinics_whatsapp_doctor_fmt check (whatsapp_doctor ~ '^(|9[0-9]{8}|\+[0-9]{8,15})$'),
  add constraint clinics_yape_number_fmt check (yape_number ~ '^(|9[0-9]{8}|\+[0-9]{8,15})$'),
  add constraint clinics_yape_holder_fmt check (char_length(yape_holder) <= 60 and yape_holder !~ '[0-9]'),
  add constraint clinics_slot_minutes_range check (slot_minutes between 5 and 240);

alter table public.services
  add constraint services_name_len check (char_length(btrim(name)) between 1 and 80),
  add constraint services_description_len check (char_length(description) <= 240),
  add constraint services_price_range check (price between 0 and 100000),
  add constraint services_duration_range check (duration_min between 5 and 480),
  add constraint services_deposit_fmt check (
    deposit is null or (
      deposit->>'type' in ('fijo', 'porcentaje')
      and jsonb_typeof(deposit->'value') = 'number'
      and (deposit->>'value')::numeric > 0
      and (deposit->>'type' <> 'porcentaje' or (deposit->>'value')::numeric <= 100)
      and (deposit->>'type' <> 'fijo' or (deposit->>'value')::numeric <= price)
    ));

alter table public.patients
  add constraint patients_first_name_fmt check (char_length(btrim(first_name)) between 1 and 60 and first_name !~ '[0-9]'),
  add constraint patients_last_name_fmt check (char_length(btrim(last_name)) between 1 and 60 and last_name !~ '[0-9]'),
  add constraint patients_phone_fmt check (phone ~ '^(|9[0-9]{8}|\+[0-9]{8,15})$'),
  add constraint patients_email_fmt check (email is null or (char_length(email) <= 254 and email ~ '^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$')),
  add constraint patients_allergies_len check (char_length(allergies) <= 300),
  add constraint patients_conditions_len check (char_length(conditions) <= 300),
  add constraint patients_medications_len check (char_length(medications) <= 300),
  add constraint patients_notes_len check (char_length(notes) <= 2000);

alter table public.visits
  add constraint visits_title_len check (char_length(btrim(title)) between 1 and 120),
  add constraint visits_notes_len check (char_length(notes) <= 2000),
  add constraint visits_amount_range check (amount between 0 and 100000),
  add constraint visits_paid_range check (paid between 0 and 100000 and paid <= amount);

alter table public.files
  add constraint files_name_len check (char_length(name) <= 200);

alter table public.appointments
  add constraint appointments_note_len check (char_length(note) <= 500);

alter table public.promotions
  add constraint promotions_title_len check (char_length(btrim(title)) between 1 and 80),
  add constraint promotions_body_len check (char_length(body) <= 400);

alter table public.faqs
  add constraint faqs_question_len check (char_length(btrim(question)) between 1 and 160),
  add constraint faqs_answer_len check (char_length(btrim(answer)) between 1 and 600),
  add constraint faqs_keywords_count check (cardinality(keywords) <= 20);

alter table public.deposits
  add constraint deposits_operation_fmt check (operation_number ~ '^[0-9]{6,20}$'),
  add constraint deposits_amount_range check (amount between 0 and 100000);
