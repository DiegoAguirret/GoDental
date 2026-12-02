-- Ajustes aplicados después de 0002 (en este orden).

-- La política de archivos del paciente necesita una función con permisos propios
-- (el paciente sin cuenta no puede leer la tabla files).
create or replace function public.file_is_visible(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.files f where f.url = p_path and f.visible_to_patient)
$$;
grant execute on function public.file_is_visible to anon, authenticated;
drop policy if exists clinical_patient_visible on storage.objects;
create policy clinical_patient_visible on storage.objects for select to anon, authenticated
  using (bucket_id = 'clinical' and public.file_is_visible(name));

-- Reclamar consultorio o superadmin exige haber iniciado sesión.
revoke execute on function public.claim_clinic(uuid), public.claim_superadmin() from anon;

-- Cambios en tiempo real para el panel y la página pública.
alter publication supabase_realtime add table public.clinics, public.services, public.patients, public.appointments, public.deposits, public.visits, public.files, public.promotions, public.faqs;
