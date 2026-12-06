-- 0013 · El plan y los módulos de un consultorio solo los cambia GoDental.
-- La política clinics_update deja que el dentista a cargo edite su consultorio (nombre, horario, logo…), y con ella
-- también podía cambiar plan y features desde la API y darse módulos Pro sin pagar. Este trigger lo impide:
-- si cambian plan o features y la petición viene de un usuario de la app (anon o authenticated) que no es
-- superadmin, se rechaza. Las migraciones y el panel de Supabase (postgres / service_role) no pasan por esta regla.
-- Configuración guarda solo sus propios campos, así que no la afecta.

create or replace function private.guard_clinic_plan() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.plan is distinct from old.plan or new.features is distinct from old.features)
     and coalesce(auth.role(), '') in ('authenticated', 'anon')
     and not private.is_superadmin() then
    raise exception 'Solo GoDental puede cambiar el plan o los módulos del consultorio.'
      using errcode = 'insufficient_privilege';
  end if;
  return new;
end $$;

revoke all on function private.guard_clinic_plan() from public, anon, authenticated;

drop trigger if exists clinics_plan_guard on public.clinics;
create trigger clinics_plan_guard before update on public.clinics
  for each row execute function private.guard_clinic_plan();

-- Reportes completos es un módulo Pro nuevo: los consultorios que ya son Pro lo reciben encendido.
update public.clinics set features = features || '{"reportes": true}'::jsonb where plan = 'pro';
