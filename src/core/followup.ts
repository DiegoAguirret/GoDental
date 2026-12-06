// Lógica pura de la Agenda semanal, la sala de espera y Seguimiento.
// Sin imports, para que `node --test` la cargue tal cual (scripts/followup.test.mjs).
// Las fechas se cuentan en la hora del equipo (zona local del navegador).

export type FPatient = { id: string; birthDate?: string; lastContactedAt?: string };
export type FAppt = { patientId: string; start: string; status: string };
export type FVisit = { patientId: string; date: string; amount: number; paid: number };

const DAY = 86400000;
const UPCOMING = ["reservada", "confirmada", "por_verificar"];

const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
// Días de calendario entre dos medianoches (sin líos de horario de verano).
const daysBetween = (a: Date, b: Date) => Math.round((midnight(b).getTime() - midnight(a).getTime()) / DAY);

// ---------- Semana ----------

export function weekStart(d: Date): Date {
  const back = (d.getDay() + 6) % 7; // lunes = 0 … domingo = 6
  return addDays(d, -back);
}

export function weekDays(d: Date): Date[] {
  const first = weekStart(d);
  return Array.from({ length: 7 }, (_, i) => addDays(first, i));
}

// ---------- Sala ----------

export function waitLabel(arrivedAt: string, now: number): string {
  const min = Math.floor((now - new Date(arrivedAt).getTime()) / 60000);
  if (min < 1) return "En sala · recién llegó";
  if (min < 60) return `En sala · hace ${min} min`;
  const h = Math.floor(min / 60), m = min % 60;
  return `En sala · hace ${h} h${m ? ` ${m} min` : ""}`;
}

// ---------- Seguimiento ----------

const hasUpcoming = (patientId: string, appts: FAppt[], now: Date) =>
  appts.some((a) => a.patientId === patientId && UPCOMING.includes(a.status) && new Date(a.start).getTime() > now.getTime());

// Lo último que se le hizo: la cita atendida o la atención más reciente (ISO).
function lastSeen(patientId: string, appts: FAppt[], visits: FVisit[]): string | undefined {
  const dates = [
    ...appts.filter((a) => a.patientId === patientId && a.status === "atendida").map((a) => a.start),
    ...visits.filter((v) => v.patientId === patientId).map((v) => v.date),
  ];
  return dates.sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0];
}

const monthsSince = (from: Date, to: Date) =>
  (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth()) - (to.getDate() < from.getDate() ? 1 : 0);

// Les toca control: su última visita fue hace 6 meses o más y no tienen cita por delante.
export function controlDue<P extends FPatient>(patients: P[], appts: FAppt[], visits: FVisit[], now: Date) {
  const out: { patient: P; last: string; months: number }[] = [];
  for (const patient of patients) {
    const last = lastSeen(patient.id, appts, visits);
    if (!last || hasUpcoming(patient.id, appts, now)) continue;
    const months = monthsSince(new Date(last), now);
    if (months >= 6) out.push({ patient, last, months });
  }
  return out.sort((a, b) => new Date(a.last).getTime() - new Date(b.last).getTime());
}

// Faltaron y no volvieron: «No vino» en los últimos 90 días, sin visita después ni cita por delante.
export function missedNotBack<P extends FPatient>(patients: P[], appts: FAppt[], visits: FVisit[], now: Date) {
  const since = now.getTime() - 90 * DAY;
  const out: { patient: P; missedAt: string }[] = [];
  for (const patient of patients) {
    const missedAt = appts
      .filter((a) => a.patientId === patient.id && a.status === "no_vino")
      .map((a) => a.start)
      .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0];
    if (!missedAt) continue;
    const t = new Date(missedAt).getTime();
    if (t < since || t > now.getTime() || hasUpcoming(patient.id, appts, now)) continue;
    const last = lastSeen(patient.id, appts, visits);
    if (last && new Date(last).getTime() > t) continue;
    out.push({ patient, missedAt });
  }
  return out.sort((a, b) => new Date(b.missedAt).getTime() - new Date(a.missedAt).getTime());
}

// "AAAA-MM-DD" → su cumpleaños en el año dado, como fecha local (29 feb → 28 feb si no es bisiesto).
function birthdayIn(birthDate: string, year: number): Date | null {
  const [y, m, d] = birthDate.split("-").map(Number);
  if (!y || !m || !d) return null;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return new Date(year, m - 1, m === 2 && d === 29 && !leap ? 28 : d);
}

export function birthdaysSoon<P extends FPatient>(patients: P[], now: Date, days = 7) {
  const today = midnight(now);
  const out: { patient: P; date: Date; inDays: number; age: number }[] = [];
  for (const patient of patients) {
    if (!patient.birthDate) continue;
    let date = birthdayIn(patient.birthDate, today.getFullYear());
    if (!date) continue;
    if (date < today) date = birthdayIn(patient.birthDate, today.getFullYear() + 1)!;
    const inDays = daysBetween(today, date);
    if (inDays > days) continue;
    out.push({ patient, date, inDays, age: date.getFullYear() - Number(patient.birthDate.slice(0, 4)) });
  }
  return out.sort((a, b) => a.inDays - b.inDays);
}

export function withBalance<P extends FPatient>(patients: P[], visits: FVisit[]) {
  const out: { patient: P; debt: number }[] = [];
  for (const patient of patients) {
    const debt = visits.filter((v) => v.patientId === patient.id).reduce((s, v) => s + v.amount - v.paid, 0);
    if (debt > 0) out.push({ patient, debt });
  }
  return out.sort((a, b) => b.debt - a.debt);
}

export const contactedRecently = (p: FPatient, now: Date, days = 30) =>
  !!p.lastContactedAt && now.getTime() - new Date(p.lastContactedAt).getTime() <= days * DAY;

// A quien ya se le escribió hace poco baja al final, sin cambiar el orden de cada grupo.
export function contactedLast<T extends { patient: FPatient }>(items: T[], now: Date): T[] {
  return [...items.filter((i) => !contactedRecently(i.patient, now)), ...items.filter((i) => contactedRecently(i.patient, now))];
}

// ---------- Recordar a los de mañana ----------

export function dueTomorrow<A extends FAppt>(appts: A[], now: Date): A[] {
  const tomorrow = addDays(now, 1);
  return appts
    .filter((a) => a.status === "reservada" && daysBetween(tomorrow, new Date(a.start)) === 0)
    .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
}
