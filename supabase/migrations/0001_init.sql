-- Esquema del sistema dental (Supabase, plan gratis).
-- Columnas = campos de src/core/types.ts en snake_case. Excepciones: start/end -> start_at/end_at, order -> sort_order.
-- Multi-tenant: toda tabla de negocio tiene clinic_id y Row Level Security.
-- El público (sin cuenta) solo lee la vitrina del consultorio y reserva por funciones con validación.

create extension if not exists pgcrypto;

create table public.clinics (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  tagline text not null default '',
  logo_url text,
  photos text[] not null default '{}',
  district text not null default '',
  address text not null default '',
  map_query text not null default '',
  whatsapp_clinic text not null default '',
  whatsapp_doctor text not null default '',
  yape_number text not null default '',
  yape_holder text not null default '',
  deposit_policy text not null default '',
  hours jsonb not null default '{}',
  slot_minutes int not null default 30,
  plan text not null default 'gratis' check (plan in ('gratis','pro')),
  features jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table public.memberships (
  clinic_id uuid not null references public.clinics on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null default 'admin' check (role in ('admin','staff')),
  created_at timestamptz not null default now(),
  primary key (clinic_id, user_id)
);

create table public.superadmins (
  user_id uuid primary key references auth.users on delete cascade,
  created_at timestamptz not null default now()
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics on delete cascade,
  name text not null,
  description text not null default '',
  price numeric(10,2) not null default 0,
  price_from boolean not null default false,
  duration_min int not null default 30,
  deposit jsonb,
  bookable boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table public.patients (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics on delete cascade,
  dni text not null check (dni ~ '^\d{8}$'),
  first_name text not null,
  last_name text not null,
  phone text not null default '',
  email text,
  birth_date date,
  allergies text, conditions text, medications text, notes text,
  portal_code text not null default lpad((floor(random() * 1000000))::int::text, 6, '0'),
  created_at timestamptz not null default now(),
  unique (clinic_id, dni)
);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics on delete cascade,
  patient_id uuid not null references public.patients on delete cascade,
  service_id uuid not null references public.services on delete restrict,
  start_at timestamptz not null,
  end_at timestamptz not null,
  status text not null check (status in ('por_verificar','reservada','confirmada','atendida','no_vino','cancelada')),
  source text not null default 'web' check (source in ('web','bot','panel','whatsapp')),
  note text,
  hold_until timestamptz,
  created_at timestamptz not null default now()
);
create index appointments_clinic_start on public.appointments (clinic_id, start_at);

create table public.deposits (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics on delete cascade,
  appointment_id uuid not null references public.appointments on delete cascade,
  patient_id uuid not null references public.patients on delete cascade,
  method text not null check (method in ('yape','plin')),
  amount numeric(10,2) not null,
  operation_number text not null,
  screenshot_url text not null, -- ruta en el bucket privado "deposits"
  status text not null default 'pendiente' check (status in ('pendiente','aprobado','rechazado','vencido')),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index deposits_op_unique on public.deposits (clinic_id, operation_number) where status <> 'rechazado';

create table public.visits (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics on delete cascade,
  patient_id uuid not null references public.patients on delete cascade,
  date timestamptz not null default now(),
  title text not null,
  notes text not null default '',
  amount numeric(10,2) not null default 0,
  paid numeric(10,2) not null default 0,
  chart jsonb not null default '{}',
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

create table public.files (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics on delete cascade,
  patient_id uuid not null references public.patients on delete cascade,
  visit_id uuid references public.visits on delete set null,
  name text not null,
  kind text not null check (kind in ('radiografia','foto','documento','receta')),
  url text not null, -- ruta en el bucket privado "clinical"
  mime text not null default '',
  visible_to_patient boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.promotions (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics on delete cascade,
  title text not null,
  body text not null default '',
  valid_until timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.faqs (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics on delete cascade,
  question text not null,
  answer text not null,
  keywords text[] not null default '{}',
  created_at timestamptz not null default now()
);

-- ===== Permisos =====
create or replace function public.is_superadmin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.superadmins where user_id = auth.uid())
$$;

create or replace function public.is_member(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.memberships where clinic_id = c and user_id = auth.uid())
      or public.is_superadmin()
$$;

alter table public.clinics enable row level security;
alter table public.memberships enable row level security;
alter table public.superadmins enable row level security;
alter table public.services enable row level security;
alter table public.patients enable row level security;
alter table public.appointments enable row level security;
alter table public.deposits enable row level security;
alter table public.visits enable row level security;
alter table public.files enable row level security;
alter table public.promotions enable row level security;
alter table public.faqs enable row level security;

-- Vitrina pública
create policy clinics_read on public.clinics for select using (true);
create policy clinics_update on public.clinics for update using (public.is_member(id)) with check (public.is_member(id));
create policy clinics_insert on public.clinics for insert with check (public.is_superadmin());
create policy clinics_delete on public.clinics for delete using (public.is_superadmin());
create policy services_read on public.services for select using (true);
create policy services_write on public.services for all using (public.is_member(clinic_id)) with check (public.is_member(clinic_id));
create policy promos_read on public.promotions for select using (active or public.is_member(clinic_id));
create policy promos_write on public.promotions for all using (public.is_member(clinic_id)) with check (public.is_member(clinic_id));
create policy faqs_read on public.faqs for select using (true);
create policy faqs_write on public.faqs for all using (public.is_member(clinic_id)) with check (public.is_member(clinic_id));

-- Datos privados: solo el personal del consultorio
create policy patients_staff on public.patients for all using (public.is_member(clinic_id)) with check (public.is_member(clinic_id));
create policy appointments_staff on public.appointments for all using (public.is_member(clinic_id)) with check (public.is_member(clinic_id));
create policy deposits_staff on public.deposits for all using (public.is_member(clinic_id)) with check (public.is_member(clinic_id));
create policy visits_staff on public.visits for all using (public.is_member(clinic_id)) with check (public.is_member(clinic_id));
create policy files_staff on public.files for all using (public.is_member(clinic_id)) with check (public.is_member(clinic_id));
create policy memberships_read on public.memberships for select using (user_id = auth.uid() or public.is_member(clinic_id));
create policy memberships_admin on public.memberships for all using (public.is_superadmin()) with check (public.is_superadmin());
create policy superadmins_read on public.superadmins for select using (user_id = auth.uid());
