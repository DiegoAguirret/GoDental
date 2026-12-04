import type { Plan } from "./types";

// Cuántas personas permite cada plan. La base repite estos números (supabase/migrations/0009_plan_limits.sql),
// así el límite se cumple aunque alguien salte la app.
//   dentists: fichas de la pestaña Dentistas (cada una con su agenda).
//   admin:    cuentas de «dentista a cargo» en Equipo.
//   staff:    cuentas de asistente en Equipo.
export const PLAN_LIMITS: Record<Plan, { dentists: number; admin: number; staff: number }> = {
  gratis: { dentists: 2, admin: 2, staff: 1 },
  pro: { dentists: 6, admin: 6, staff: 6 },
};

export const planName = (p: Plan) => (p === "pro" ? "Pro" : "Gratis");

const WHAT = { dentists: ["dentista", "dentistas"], admin: ["dentista a cargo", "dentistas a cargo"], staff: ["asistente", "asistentes"] } as const;

// «Hasta 2 dentistas», «hasta 1 asistente».
export const upTo = (n: number, what: keyof typeof WHAT) => `hasta ${n} ${WHAT[what][n === 1 ? 0 : 1]}`;

// El aviso cuando ya se llegó al tope, con lo que permite Pro.
export function limitReached(plan: Plan, what: keyof typeof WHAT) {
  const n = PLAN_LIMITS[plan][what];
  const more = plan === "gratis" ? ` Con el plan Pro, ${upTo(PLAN_LIMITS.pro[what], what)}.` : "";
  return `Tu plan ${planName(plan)} permite ${upTo(n, what)}.${more}`;
}
