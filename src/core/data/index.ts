"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { DataAdapter, PublicBookInput, StaffRole } from "./adapter";
import { demoAdapter } from "./demo-adapter";
import { supabaseAdapter } from "./supabase-adapter";
import { MAX, ValidationError, cleanRow, isEmail } from "../validate";
import { PLAN_LIMITS, limitReached } from "../plans";

// Con las variables de Supabase en .env.local, la app usa la base en la nube; sin ellas, la demo del navegador.
const adapter: DataAdapter = process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_KEY ? supabaseAdapter : demoAdapter;

// Toda escritura pasa por las reglas de datos (core/validate): se limpian los espacios y se rechaza lo que no
// cumple, con un mensaje para el usuario. La base repite los mismos límites con restricciones CHECK.
export const data: DataAdapter = Object.assign(Object.create(adapter) as DataAdapter, {
  insert: (async (table, row) => {
    const clean = cleanRow(table, row as Record<string, unknown>, true) as typeof row;
    if (table === "dentists") await checkDentistLimit((row as unknown as { clinicId: string }).clinicId);
    return adapter.insert(table, clean);
  }) as DataAdapter["insert"],
  update: (async (table, id, patch) => adapter.update(table, id, cleanRow(table, patch as Record<string, unknown>, false) as typeof patch)) as DataAdapter["update"],
  // La reserva pública (web y asistente) crea o actualiza al paciente: sus datos pasan por las mismas reglas.
  book: async (input: PublicBookInput) => {
    const op = input.deposit?.operationNumber.replace(/\D/g, "") ?? "";
    if (input.deposit && (op.length < 6 || op.length > MAX.operationNumber)) throw new ValidationError("El número de operación tiene entre 6 y 20 dígitos.", "operationNumber");
    return adapter.book({
      ...input,
      patient: cleanRow("patients", { ...input.patient }, true),
      deposit: input.deposit && { ...input.deposit, operationNumber: op },
    });
  },
  invite: async (email: string, role: StaffRole | "superadmin", clinicId?: string) => {
    const clean = email.trim().toLowerCase();
    if (!isEmail(clean)) throw new ValidationError("El correo no es válido (ej. nombre@gmail.com).", "email");
    if (clinicId && role !== "superadmin") await checkTeamLimit(clinicId, role, clean);
    return adapter.invite(clean, role, clinicId);
  },
});

// Topes del plan (core/plans). Aquí se avisa con un mensaje claro; la base los hace cumplir igual.
async function checkDentistLimit(clinicId: string) {
  const [clinic, dentists] = await Promise.all([adapter.get("clinics", clinicId), adapter.list("dentists", { clinicId })]);
  if (clinic && dentists.length >= PLAN_LIMITS[clinic.plan].dentists) throw new ValidationError(limitReached(clinic.plan, "dentists"));
}
async function checkTeamLimit(clinicId: string, role: StaffRole, email: string) {
  const [clinic, team] = await Promise.all([adapter.get("clinics", clinicId), adapter.team(clinicId)]);
  const same = team.filter((m) => m.role === role && m.email.toLowerCase() !== email).length;
  if (clinic && same >= PLAN_LIMITS[clinic.plan][role]) throw new ValidationError(limitReached(clinic.plan, role));
}

let version = 0;
const versionListeners = new Set<() => void>();
let wired = false;
function wire() {
  if (wired || typeof window === "undefined") return;
  wired = true;
  data.subscribe(() => {
    version++;
    versionListeners.forEach((l) => l());
  });
}

function useDataVersion() {
  wire();
  return useSyncExternalStore(
    (cb) => {
      versionListeners.add(cb);
      return () => versionListeners.delete(cb);
    },
    () => version,
    () => 0,
  );
}

// Ejecuta una consulta async y la repite cuando cambian los datos (Supabase: al llegar un evento en tiempo real).
// initial: lo que ya trajo el servidor; se muestra de entrada y luego se refresca con la consulta.
export function useLive<T>(query: () => Promise<T>, deps: unknown[] = [], initial?: T): T | undefined {
  const v = useDataVersion();
  const [value, setValue] = useState<T | undefined>(initial);
  useEffect(() => {
    let alive = true;
    query()
      .then((r) => alive && setValue(r))
      .catch((e) => console.error(e));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v, ...deps]);
  return value;
}

// URL abrible de un archivo guardado (en Supabase los archivos clínicos son privados y se firman por 1 hora).
export function useFileUrl(ref?: string) {
  return useLive(async () => (ref ? data.fileUrl(ref) : ""), [ref]);
}
