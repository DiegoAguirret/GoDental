import { data } from "@/core/data";
import type { Appointment, Clinic, Dentist, Service } from "@/core/types";

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

const BLOCKING: Appointment["status"][] = ["por_verificar", "reservada", "confirmada", "atendida"];

export function isBlocking(a: Appointment, now = Date.now()) {
  if (!BLOCKING.includes(a.status)) return false;
  // una cita esperando verificación libera su horario cuando vence el plazo
  if (a.status === "por_verificar" && a.holdUntil && new Date(a.holdUntil).getTime() < now) return false;
  return true;
}

// Colores de las etiquetas de cada dentista en la agenda (se leen bien sobre blanco y entre sí).
export const DENTIST_COLORS = ["#0f766e", "#7c3aed", "#c2410c", "#1d4ed8", "#be185d", "#4d7c0f"];

const byOrder = (a: Dentist, b: Dentist) => a.order - b.order || a.createdAt.localeCompare(b.createdAt);

// ¿El consultorio trabaja con agenda por dentista? Basta un dentista activo que se pueda reservar en línea.
export const hasTeam = (dentists?: Dentist[]) => (dentists ?? []).some((d) => d.active && d.bookable);

// Dentistas que el paciente puede elegir para este servicio, en el orden del consultorio.
export function bookableDentists(dentists: Dentist[] | undefined, service?: Service) {
  return (dentists ?? [])
    .filter((d) => d.active && d.bookable && (!service || d.serviceIds.length === 0 || d.serviceIds.includes(service.id)))
    .sort(byOrder);
}

export const dentistHours = (clinic: Clinic, d?: Dentist) => d?.hours ?? clinic.hours;

function slotsIn(hours: Clinic["hours"], step: number, service: Service, day: Date, busy: (readonly [number, number])[], now: number): Date[] {
  const h = hours[day.getDay()];
  if (!h) return [];
  const open = toMin(h.open);
  const close = toMin(h.close);
  const slots: Date[] = [];
  for (let t = open; t + service.durationMin <= close; t += step) {
    const end = t + service.durationMin;
    if (h.breakStart && h.breakEnd && t < toMin(h.breakEnd) && end > toMin(h.breakStart)) continue;
    const start = new Date(day);
    start.setHours(Math.floor(t / 60), t % 60, 0, 0);
    const s = start.getTime();
    const e = s + service.durationMin * 60000;
    if (s < now + 30 * 60000) continue; // no se reserva con menos de 30 min
    if (busy.some(([bs, be]) => s < be && e > bs)) continue;
    slots.push(start);
  }
  return slots;
}

const span = (a: Appointment) => [new Date(a.start).getTime(), new Date(a.end).getTime()] as const;

// Horarios libres de un día para un servicio. Sin dentistas: el horario del consultorio y una cita por hora.
// Con dentistas: cada uno con su horario y sus citas; una hora está libre si algún dentista elegible lo está.
// Las citas sin dentista asignado ocupan la hora de todos (igual que en el servidor).
export function freeSlots(clinic: Clinic, service: Service, day: Date, appointments: Appointment[], opts: { dentists?: Dentist[]; dentistId?: string } = {}): Date[] {
  const now = Date.now();
  const blocking = appointments.filter((a) => isBlocking(a, now));
  if (!hasTeam(opts.dentists)) return slotsIn(clinic.hours, clinic.slotMinutes, service, day, blocking.map(span), now);
  const found = new Map<number, Date>();
  for (const d of bookableDentists(opts.dentists, service)) {
    if (opts.dentistId && d.id !== opts.dentistId) continue;
    const busy = blocking.filter((a) => !a.dentistId || a.dentistId === d.id).map(span);
    for (const s of slotsIn(dentistHours(clinic, d), clinic.slotMinutes, service, day, busy, now)) if (!found.has(s.getTime())) found.set(s.getTime(), s);
  }
  return [...found.values()].sort((a, b) => a.getTime() - b.getTime());
}

// ¿Se atiende ese día? (para apagar los días cerrados en la reserva)
export function opensOn(clinic: Clinic, service: Service | undefined, day: Date, opts: { dentists?: Dentist[]; dentistId?: string } = {}) {
  if (!hasTeam(opts.dentists)) return !!clinic.hours[day.getDay()];
  return bookableDentists(opts.dentists, service).some((d) => (!opts.dentistId || d.id === opts.dentistId) && !!dentistHours(clinic, d)[day.getDay()]);
}

// Quién toma la cita: el elegido, o el primero libre en el orden del consultorio (igual que el servidor).
export function pickDentist(clinic: Clinic, service: Service, start: Date, appointments: Appointment[], dentists: Dentist[], dentistId?: string) {
  const day = new Date(start);
  day.setHours(0, 0, 0, 0);
  return bookableDentists(dentists, service).find(
    (d) => (!dentistId || d.id === dentistId) && freeSlots(clinic, service, day, appointments, { dentists, dentistId: d.id }).some((s) => s.getTime() === start.getTime()),
  );
}

export function nextDays(n = 14) {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + i);
    return d;
  });
}

export function depositAmount(service: Service) {
  if (!service.deposit) return 0;
  return service.deposit.type === "fijo" ? service.deposit.value : Math.round((service.price * service.deposit.value) / 100);
}

export const appointmentsApi = {
  listByClinic: (clinicId: string) => data.list("appointments", { clinicId }),
  setStatus: (id: string, status: Appointment["status"]) => data.update("appointments", id, { status }),
};
