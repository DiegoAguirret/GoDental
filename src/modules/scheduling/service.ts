import { data } from "@/core/data";
import type { Appointment, Clinic, Service } from "@/core/types";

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

// Horarios libres de un día para un servicio, según el horario del consultorio y las citas existentes.
export function freeSlots(clinic: Clinic, service: Service, day: Date, appointments: Appointment[]): Date[] {
  const hours = clinic.hours[day.getDay()];
  if (!hours) return [];
  const open = toMin(hours.open);
  const close = toMin(hours.close);
  const step = clinic.slotMinutes;
  const now = Date.now();
  const busy = appointments
    .filter((a) => isBlocking(a, now))
    .map((a) => [new Date(a.start).getTime(), new Date(a.end).getTime()] as const);

  const slots: Date[] = [];
  for (let t = open; t + service.durationMin <= close; t += step) {
    const end = t + service.durationMin;
    if (hours.breakStart && hours.breakEnd && t < toMin(hours.breakEnd) && end > toMin(hours.breakStart)) continue;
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
