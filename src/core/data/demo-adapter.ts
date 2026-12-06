import { DataError, type DataAdapter, type PortalData, type TeamMember } from "./adapter";
import type { Appointment, TableName, Tables } from "../types";
import { buildSeed } from "./seed";
import { blobToDataUrl, compressImage } from "./image";
import { depositAmount, freeSlots, hasTeam, pickDentist } from "@/modules/scheduling/service";
import { hasFeature } from "../features";
import { hasBank } from "../payment";

// Adaptador de demostración: guarda todo en el navegador (localStorage), sin cuentas ni servidores.
type DB = { [K in TableName]: Tables[K][] };

const KEY = "dental-demo-v5"; // v5: datos para Reportes (fechas de alta, atendidas y una paciente nueva)
const TEAM_KEY = "dental-demo-team";
type DemoInvite = { id: string; clinicId: string; email: string; role: "admin" | "staff" };
const demoTeam = (): DemoInvite[] => JSON.parse(localStorage.getItem(TEAM_KEY) ?? "[]");
const saveTeam = (list: DemoInvite[]) => {
  localStorage.setItem(TEAM_KEY, JSON.stringify(list));
  emit();
};
const listeners = new Set<() => void>();
let db: DB | null = null;

function load(): DB {
  if (db) return db;
  const raw = typeof window !== "undefined" ? window.localStorage.getItem(KEY) : null;
  db = raw ? (JSON.parse(raw) as DB) : buildSeed();
  persist();
  return db;
}

function persist() {
  if (typeof window === "undefined" || !db) return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    console.warn("El almacenamiento del navegador está lleno: borra archivos de prueba o reinicia la demo.");
  }
}

function emit() {
  persist();
  listeners.forEach((l) => l());
}

export const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);

const newCode = () => String(Math.floor(Math.random() * 1e6)).padStart(6, "0");

function matches<T>(row: T, where?: Partial<T>) {
  if (!where) return true;
  return Object.entries(where).every(([k, v]) => v === undefined || (row as Record<string, unknown>)[k] === v);
}

const rows = <T extends TableName>(t: T) => load()[t] as Tables[T][];

function insertRow<T extends TableName>(table: T, row: Omit<Tables[T], "id" | "createdAt"> & { id?: string }): Tables[T] {
  const full = { createdAt: new Date().toISOString(), ...row, id: row.id ?? uid() } as unknown as Tables[T];
  (load()[table] as unknown[]).push(full);
  return full;
}

export const demoAdapter: DataAdapter = {
  kind: "demo",

  async list(table, where) {
    return rows(table).filter((r) => matches(r, where));
  },
  async get(table, id) {
    return ((rows(table) as { id: string }[]).find((r) => r.id === id) as never) ?? null;
  },
  async insert(table, row) {
    const extra = table === "patients" && !(row as { portalCode?: string }).portalCode ? { portalCode: newCode() } : {};
    const full = insertRow(table, { ...row, ...extra } as typeof row);
    emit();
    return full;
  },
  async update(table, id, patch) {
    const list = rows(table) as { id: string }[];
    const i = list.findIndex((r) => r.id === id);
    if (i < 0) throw new DataError(`No existe ${table}/${id}`);
    list[i] = { ...list[i], ...patch };
    emit();
    return list[i] as never;
  },
  async remove(table, id) {
    const all = load() as unknown as Record<string, { id: string }[]>;
    all[table] = all[table].filter((r) => r.id !== id);
    emit();
  },

  async upload(file, folder) {
    // En la demo todo vive en el navegador: las fotos van más livianas para no llenar el almacenamiento local.
    const photo = folder.startsWith("fotos/");
    return blobToDataUrl(await compressImage(file, photo ? 900 : 1100, photo ? 0.62 : 0.72));
  },
  async fileUrl(ref) {
    return ref;
  },
  async removeFile() {
    // En la demo el archivo vive dentro del registro: al quitarlo del registro ya no queda.
  },

  async busy(clinicId) {
    return rows("appointments").filter((a) => a.clinicId === clinicId);
  },
  async book(input) {
    const clinic = rows("clinics").find((c) => c.id === input.clinicId);
    const service = rows("services").find((s) => s.id === input.serviceId && s.clinicId === input.clinicId);
    if (!clinic || !service) throw new DataError("Ese servicio no se puede reservar en línea.");
    const appts = rows("appointments").filter((a) => a.clinicId === clinic.id);
    const dentists = rows("dentists").filter((d) => d.clinicId === clinic.id);
    const day = new Date(input.start);
    day.setHours(0, 0, 0, 0);
    let dentistId: string | undefined;
    if (hasTeam(dentists)) {
      dentistId = pickDentist(clinic, service, input.start, appts, dentists, input.dentistId)?.id;
      if (!dentistId) throw new DataError("Ese horario acaba de ocuparse. Elige otro.");
    } else if (!freeSlots(clinic, service, day, appts).some((s) => s.getTime() === input.start.getTime())) throw new DataError("Ese horario acaba de ocuparse. Elige otro.");
    const needs = depositAmount(service) > 0 && hasFeature(clinic, "adelantoYape");
    const dep = input.deposit;
    if (needs) {
      if (!dep) throw new DataError("Este servicio pide un adelanto para separar el horario.");
      if (dep.method === "transferencia" && !hasBank(clinic)) throw new DataError("Este consultorio no recibe transferencias. Paga por Yape o Plin.");
      if (rows("deposits").some((d) => d.clinicId === clinic.id && d.operationNumber === dep.operationNumber && d.status !== "rechazado"))
        throw new DataError("Ese número de operación ya fue usado en otra reserva.");
    }
    let patient = rows("patients").find((p) => p.clinicId === clinic.id && p.dni === input.patient.dni);
    if (!patient) patient = insertRow("patients", { clinicId: clinic.id, ...input.patient, portalCode: newCode() });
    const appt = insertRow("appointments", {
      clinicId: clinic.id,
      patientId: patient.id,
      serviceId: service.id,
      dentistId,
      start: input.start.toISOString(),
      end: new Date(input.start.getTime() + service.durationMin * 60000).toISOString(),
      status: needs ? "por_verificar" : "reservada",
      source: input.source,
      holdUntil: needs ? new Date(Date.now() + 120 * 60000).toISOString() : undefined,
    });
    if (needs && dep) {
      insertRow("deposits", {
        clinicId: clinic.id,
        appointmentId: appt.id,
        patientId: patient.id,
        method: dep.method,
        amount: depositAmount(service),
        operationNumber: dep.operationNumber,
        screenshotUrl: dep.screenshotRef,
        status: "pendiente",
      });
    }
    emit();
    return { needsDeposit: needs, dentistId };
  },
  async portal(slug, dni, code) {
    const clinic = rows("clinics").find((c) => c.slug === slug);
    const patient = clinic && rows("patients").find((p) => p.clinicId === clinic.id && p.dni === dni && p.portalCode === code);
    if (!patient) return null;
    const result: PortalData = {
      patient,
      appointments: rows("appointments").filter((a) => a.patientId === patient.id),
      visits: rows("visits").filter((v) => v.patientId === patient.id),
      files: rows("files").filter((f) => f.patientId === patient.id && f.visibleToPatient),
    };
    return result;
  },
  async portalCancel(slug, dni, code, appointmentId) {
    const p = await demoAdapter.portal(slug, dni, code);
    const a = p?.appointments.find((x: Appointment) => x.id === appointmentId);
    if (!a || !["reservada", "confirmada"].includes(a.status)) return false;
    await demoAdapter.update("appointments", a.id, { status: "cancelada" });
    return true;
  },

  // En la demo el visitante lo ve todo como superadmin; el equipo se guarda en este navegador.
  async access() {
    const ids = rows("clinics").map((c) => c.id);
    return { userId: "demo", email: "demo@godental.local", superadmin: true, clinicIds: ids, roles: Object.fromEntries(ids.map((id) => [id, "admin" as const])) };
  },
  async signIn() {},
  async signInWithGoogle() {
    throw new DataError("En la demo no hace falta: ya entraste como administrador.");
  },
  async signUp() {
    return { needsConfirmation: false };
  },
  async signOut() {},
  async sendPasswordReset() {},
  async updatePassword() {},

  async team(clinicId) {
    const me: TeamMember = { userId: "demo", email: "demo@godental.local", role: "admin", pending: false, invitationId: null, isMe: true };
    return [me, ...demoTeam().filter((t) => t.clinicId === clinicId).map((t) => ({ userId: null, email: t.email, role: t.role, pending: true, invitationId: t.id, isMe: false }))];
  },
  async invite(email, role, clinicId) {
    if (!clinicId || role === "superadmin") return;
    const list = demoTeam();
    if (list.some((t) => t.clinicId === clinicId && t.email === email.toLowerCase())) throw new DataError("Ya existe: revisa si no lo agregaste antes.");
    saveTeam([...list, { id: crypto.randomUUID(), clinicId, email: email.trim().toLowerCase(), role }]);
  },
  async cancelInvitation(id) {
    saveTeam(demoTeam().filter((t) => t.id !== id));
  },
  async removeMember() {},

  subscribe(listener) {
    listeners.add(listener);
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) {
        db = null;
        listener();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  },
  reset() {
    db = buildSeed();
    emit();
  },
};
