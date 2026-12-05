// Filas de Supabase ↔ modelo: las columnas van en snake_case y algunas cambian de nombre
// (start, end y order son palabras reservadas en SQL). Lo usan el navegador y el servidor.
const RENAME: Record<string, string> = { start: "start_at", end: "end_at", order: "sort_order" };
const UNRENAME = Object.fromEntries(Object.entries(RENAME).map(([a, b]) => [b, a]));
export const toSnake = (k: string) => RENAME[k] ?? k.replace(/[A-Z]/g, (m) => "_" + m.toLowerCase());
const toCamel = (k: string) => UNRENAME[k] ?? k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

export function toDb(obj: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === "createdAt") continue;
    out[toSnake(k)] = v === undefined ? null : v; // undefined = borrar el valor
  }
  return out;
}

export function fromDb<T>(row: Record<string, unknown>): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (v === null) continue; // en el modelo, lo que falta es undefined
    out[toCamel(k)] = typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v) && ["price", "amount", "paid"].includes(toCamel(k)) ? Number(v) : v;
  }
  return out as T;
}
