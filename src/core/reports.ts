// Los números de Reportes, sin imports: se prueban con node --test (scripts/reports.test.mjs).
// Todo se cuenta por mes en la hora del equipo: una atención del 30 a las 23:30 es de ese mes.
// «Cobrado» es lo pagado en las atenciones del mes: GoDental guarda cuánto se pagó por atención,
// no la fecha de cada pago.

export type YM = { year: number; month: number }; // month 0–11, como Date
export type RPatient = { id: string; createdAt: string };
export type RAppt = { start: string; status: string; serviceId: string };
export type RVisit = { patientId: string; dentistId?: string; date: string; amount: number; paid: number };

export const ymOf = (d: Date): YM => ({ year: d.getFullYear(), month: d.getMonth() });

export function addMonths(ym: YM, n: number): YM {
  const i = ym.year * 12 + ym.month + n;
  return { year: Math.floor(i / 12), month: ((i % 12) + 12) % 12 };
}

export const sameYM = (a: YM, b: YM) => a.year === b.year && a.month === b.month;
const index = (ym: YM) => ym.year * 12 + ym.month;

export const inMonth = (iso: string, ym: YM) => sameYM(ymOf(new Date(iso)), ym);

// Gratis: el mes actual y el anterior. Pro: cualquier mes. Nadie ve meses que aún no llegan.
export function canSeeMonth(ym: YM, now: Date, pro: boolean): boolean {
  const back = index(ymOf(now)) - index(ym);
  return back >= 0 && (pro || back <= 1);
}

export function monthSummary(d: { patients: RPatient[]; appts: RAppt[]; visits: RVisit[] }, ym: YM) {
  const visits = d.visits.filter((v) => inMonth(v.date, ym));
  const appts = d.appts.filter((a) => inMonth(a.start, ym));
  const atendidas = appts.filter((a) => a.status === "atendida").length;
  const noVino = appts.filter((a) => a.status === "no_vino").length;
  return {
    cobrado: visits.reduce((s, v) => s + v.paid, 0),
    atenciones: visits.length,
    atendidas,
    noVino,
    inasistencia: atendidas + noVino ? noVino / (atendidas + noVino) : null,
    nuevos: d.patients.filter((p) => inMonth(p.createdAt, ym)).length,
  };
}

// El saldo de cada paciente (lo que costaron sus atenciones menos lo que pagó), solo los que deben.
// Es el mismo total que la lista «Con saldo» de Seguimiento.
export function owedTotal(visits: RVisit[]): number {
  const debt = new Map<string, number>();
  for (const v of visits) debt.set(v.patientId, (debt.get(v.patientId) ?? 0) + v.amount - v.paid);
  let total = 0;
  for (const n of debt.values()) if (n > 0) total += n;
  return total;
}

export function monthlyCollected(visits: RVisit[], end: YM, n = 12): { ym: YM; cobrado: number }[] {
  return Array.from({ length: n }, (_, i) => {
    const ym = addMonths(end, i - n + 1);
    return { ym, cobrado: visits.filter((v) => inMonth(v.date, ym)).reduce((s, v) => s + v.paid, 0) };
  });
}

export function byDentist(visits: RVisit[], ym: YM) {
  const rows = new Map<string, { dentistId?: string; atenciones: number; cobrado: number; porCobrar: number }>();
  for (const v of visits) {
    if (!inMonth(v.date, ym)) continue;
    const key = v.dentistId ?? "";
    const r = rows.get(key) ?? { dentistId: v.dentistId, atenciones: 0, cobrado: 0, porCobrar: 0 };
    r.atenciones += 1;
    r.cobrado += v.paid;
    r.porCobrar += Math.max(0, v.amount - v.paid);
    rows.set(key, r);
  }
  return [...rows.values()].sort((a, b) => b.cobrado - a.cobrado);
}

export function byService(appts: RAppt[], ym: YM) {
  const count = new Map<string, number>();
  for (const a of appts) if (a.status === "atendida" && inMonth(a.start, ym)) count.set(a.serviceId, (count.get(a.serviceId) ?? 0) + 1);
  return [...count].map(([serviceId, atendidas]) => ({ serviceId, atendidas })).sort((a, b) => b.atendidas - a.atendidas);
}

// Marcas del eje: desde 0, en pasos redondos (1, 2, 2,5 o 5 por una potencia de 10), y la última cubre el máximo.
export function niceTicks(max: number, count = 4): number[] {
  if (!(max > 0)) return [0, 1];
  const raw = max / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? 10 * pow;
  const ticks = [0];
  while (ticks[ticks.length - 1] < max) ticks.push(Math.round((ticks.length * step) * 1e6) / 1e6);
  return ticks;
}
