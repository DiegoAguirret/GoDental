-- 0012 · Sala de espera y Seguimiento. Dos columnas nuevas, vacías por defecto; no cambia ningún estado ni función.
-- arrived_at: hora en que el paciente llegó a la sala («Llegó» en la Agenda). La cita sigue reservada o confirmada,
-- así las funciones de reserva y de horarios ocupados quedan igual.
-- last_contacted_at: última vez que el consultorio le escribió por WhatsApp desde Seguimiento.
-- Las políticas appointments_staff y patients_staff («for all», solo el equipo del consultorio) ya cubren su escritura.
alter table public.appointments add column if not exists arrived_at timestamptz null;
alter table public.patients add column if not exists last_contacted_at timestamptz null;
