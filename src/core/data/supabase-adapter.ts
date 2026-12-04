import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { DataError, type Access, type DataAdapter, type PortalData, type StaffRole, type TeamMember } from "./adapter";
import type { Appointment, TableName } from "../types";
import { compressImage } from "./image";

// Adaptador de Supabase (plan gratis). Los nombres de columna son los del modelo en snake_case.
const RENAME: Record<string, string> = { start: "start_at", end: "end_at", order: "sort_order" };
const UNRENAME = Object.fromEntries(Object.entries(RENAME).map(([a, b]) => [b, a]));
const toSnake = (k: string) => RENAME[k] ?? k.replace(/[A-Z]/g, (m) => "_" + m.toLowerCase());
const toCamel = (k: string) => UNRENAME[k] ?? k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

function toDb(obj: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === "createdAt") continue;
    out[toSnake(k)] = v === undefined ? null : v; // undefined = borrar el valor
  }
  return out;
}
function fromDb<T>(row: Record<string, unknown>): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (v === null) continue; // en el modelo, lo que falta es undefined
    out[toCamel(k)] = typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v) && ["price", "amount", "paid"].includes(toCamel(k)) ? Number(v) : v;
  }
  return out as T;
}

let client: SupabaseClient | null = null;
function sb() {
  if (!client) {
    client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_KEY!, {
      auth: { persistSession: true, autoRefreshToken: true },
    });
  }
  return client;
}

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
let channelOn = false;
let acceptedFor: string | null = null;

function fail(error: { message: string; code?: string } | null): asserts error is null {
  if (!error) return;
  if (error.code === "23505") throw new DataError("Ya existe: revisa si no lo agregaste antes.");
  if (error.code === "42501" || /row-level security|permission denied/i.test(error.message)) throw new DataError("Tu cuenta no tiene permiso para hacer esto. Pídeselo al dentista a cargo.");
  if (error) throw new DataError(error.message || "No se pudo guardar. Revisa tu conexión.");
}

// Referencias a archivos privados: "sb://bucket/ruta". Los públicos se guardan como URL normal.
const PRIVATE = "sb://";
const signed = new Map<string, { url: string; until: number }>();

export const supabaseAdapter: DataAdapter = {
  kind: "supabase",

  async list(table, where) {
    let q = sb().from(table).select("*");
    for (const [k, v] of Object.entries(where ?? {})) if (v !== undefined) q = q.eq(toSnake(k), v as never);
    const { data, error } = await q;
    fail(error);
    return (data ?? []).map((r) => fromDb(r));
  },
  async get(table, id) {
    const { data, error } = await sb().from(table).select("*").eq("id", id).maybeSingle();
    fail(error);
    return data ? fromDb(data) : null;
  },
  async insert(table, row) {
    const { data, error } = await sb().from(table).insert(toDb(row as Record<string, unknown>)).select().single();
    fail(error);
    emit();
    return fromDb(data);
  },
  async update(table, id, patch) {
    const { data, error } = await sb().from(table).update(toDb(patch as Record<string, unknown>)).eq("id", id).select().single();
    fail(error);
    emit();
    return fromDb(data);
  },
  async remove(table, id) {
    const { error } = await sb().from(table).delete().eq("id", id);
    fail(error);
    emit();
  },

  async upload(file, folder) {
    const [kind, ...rest] = folder.split("/");
    const bucket = kind === "deposits" ? "deposits" : kind === "clinical" ? "clinical" : "vitrina";
    const body = await compressImage(file);
    const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/webp": "webp", "image/png": "png", "image/svg+xml": "svg", "application/pdf": "pdf" };
    const ext = EXT[body.type] ?? (file as File).name?.split(".").pop() ?? "bin";
    const path = `${rest.join("/")}/${crypto.randomUUID()}.${ext}`;
    const { error } = await sb().storage.from(bucket).upload(path, body, { contentType: body.type || undefined, upsert: false });
    fail(error);
    if (bucket === "vitrina") return sb().storage.from(bucket).getPublicUrl(path).data.publicUrl;
    return `${PRIVATE}${bucket}/${path}`;
  },
  async fileUrl(ref) {
    if (!ref.startsWith(PRIVATE)) return ref;
    const hit = signed.get(ref);
    if (hit && hit.until > Date.now()) return hit.url;
    const [bucket, ...rest] = ref.slice(PRIVATE.length).split("/");
    const { data, error } = await sb().storage.from(bucket).createSignedUrl(rest.join("/"), 3600);
    if (error || !data) return "";
    signed.set(ref, { url: data.signedUrl, until: Date.now() + 50 * 60000 });
    return data.signedUrl;
  },
  async removeFile(ref) {
    const PUBLIC = "/storage/v1/object/public/vitrina/";
    let bucket: string, path: string;
    if (ref.startsWith(PRIVATE)) {
      const [b, ...rest] = ref.slice(PRIVATE.length).split("/");
      [bucket, path] = [b, rest.join("/")];
    } else if (ref.includes(PUBLIC)) {
      [bucket, path] = ["vitrina", decodeURIComponent(ref.split(PUBLIC)[1].split("?")[0])];
    } else return; // fotos de ejemplo u otras URLs: no son nuestras
    const { error } = await sb().storage.from(bucket).remove([path]);
    fail(error);
    signed.delete(ref);
  },

  async busy(clinicId) {
    const { data, error } = await sb().rpc("public_busy", { p_clinic: clinicId });
    fail(error);
    return ((data ?? []) as Record<string, unknown>[]).map((r) => ({ ...fromDb<Appointment>(r), clinicId }));
  },
  async book(input) {
    const { data, error } = await sb().rpc("public_book", {
      p_clinic: input.clinicId,
      p_service: input.serviceId,
      p_start: input.start.toISOString(),
      p_dni: input.patient.dni,
      p_first: input.patient.firstName,
      p_last: input.patient.lastName,
      p_phone: input.patient.phone,
      p_email: input.patient.email ?? "",
      p_source: input.source,
      p_method: input.deposit?.method ?? null,
      p_op: input.deposit?.operationNumber ?? null,
      p_screenshot: input.deposit?.screenshotRef ?? null,
      p_dentist: input.dentistId ?? null,
    });
    fail(error);
    emit();
    const r = (data ?? {}) as { needsDeposit?: boolean; dentistId?: string | null };
    return { needsDeposit: Boolean(r.needsDeposit), dentistId: r.dentistId ?? undefined };
  },
  async portal(slug, dni, code) {
    const { data, error } = await sb().rpc("patient_portal", { p_slug: slug, p_dni: dni, p_code: code });
    fail(error);
    return (data as PortalData | null) ?? null;
  },
  async portalCancel(slug, dni, code, appointmentId) {
    const { data, error } = await sb().rpc("patient_cancel", { p_slug: slug, p_dni: dni, p_code: code, p_appointment: appointmentId });
    fail(error);
    emit();
    return Boolean(data);
  },

  async access(): Promise<Access> {
    const { data } = await sb().auth.getSession();
    const user = data.session?.user;
    if (!user) return { userId: null, email: null, superadmin: false, clinicIds: [], roles: {} };
    // Una vez por sesión: convierte las invitaciones pendientes de este correo en permisos.
    if (acceptedFor !== user.id) {
      acceptedFor = user.id;
      await sb().rpc("accept_invitations");
    }
    const [{ data: sa }, { data: ms }] = await Promise.all([
      sb().from("superadmins").select("user_id").eq("user_id", user.id).maybeSingle(),
      sb().from("memberships").select("clinic_id, role").eq("user_id", user.id),
    ]);
    const roles = Object.fromEntries((ms ?? []).map((m) => [m.clinic_id as string, m.role as StaffRole]));
    return { userId: user.id, email: user.email ?? null, superadmin: !!sa, clinicIds: Object.keys(roles), roles };
  },
  async signIn(email, password) {
    const { error } = await sb().auth.signInWithPassword({ email, password });
    if (error) throw new DataError(error.message.includes("Invalid") ? "Correo o contraseña incorrectos." : error.message.includes("not confirmed") ? "Primero confirma tu correo: revisa tu bandeja de entrada." : error.message);
    emit();
  },
  async signInWithGoogle() {
    // Google ya verificó el correo, así que las invitaciones con ese correo se aceptan al volver.
    const { error } = await sb().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/ingresar`, queryParams: { prompt: "select_account" } },
    });
    if (error) throw new DataError("No se pudo abrir Google. Vuelve a intentarlo o entra con tu correo.");
  },
  async signUp(email, password, context) {
    const { data, error } = await sb().auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: typeof window !== "undefined" ? `${window.location.origin}/ingresar` : undefined,
        // La plantilla «Confirm signup» lee {{ .Data.clinic_name }} para decir quién invitó.
        data: context?.clinicName ? { clinic_name: context.clinicName } : undefined,
      },
    });
    if (error) throw new DataError(error.message.includes("Password") ? "La contraseña debe tener al menos 8 caracteres." : error.message.includes("registered") ? "Ese correo ya tiene cuenta. Entra con tu contraseña." : error.message);
    emit();
    return { needsConfirmation: !data.session };
  },
  async signOut() {
    acceptedFor = null;
    await sb().auth.signOut();
    emit();
  },
  async sendPasswordReset(email) {
    const { error } = await sb().auth.resetPasswordForEmail(email, { redirectTo: typeof window !== "undefined" ? `${window.location.origin}/ingresar?nueva=1` : undefined });
    fail(error);
  },
  async updatePassword(password) {
    const { error } = await sb().auth.updateUser({ password });
    if (error) throw new DataError(/session/i.test(error.message) ? "El enlace venció o ya se usó. Pide uno nuevo desde «¿Olvidaste tu contraseña?»." : error.message.includes("Password") ? "La contraseña debe tener al menos 8 caracteres." : error.message);
    emit();
  },

  async team(clinicId) {
    const { data, error } = await sb().rpc("clinic_team", { p_clinic: clinicId });
    fail(error);
    type Row = { user_id: string | null; email: string; role: StaffRole; pending: boolean; invitation_id: string | null; is_me: boolean };
    return ((data ?? []) as Row[]).map((r): TeamMember => ({ userId: r.user_id, email: r.email, role: r.role, pending: r.pending, invitationId: r.invitation_id, isMe: r.is_me }));
  },
  async invite(email, role, clinicId) {
    const { error } = await sb().from("invitations").insert({ email: email.trim().toLowerCase(), role, clinic_id: clinicId ?? null });
    fail(error);
    emit();
  },
  async cancelInvitation(invitationId) {
    const { error } = await sb().from("invitations").delete().eq("id", invitationId);
    fail(error);
    emit();
  },
  async removeMember(clinicId, userId) {
    const { error } = await sb().from("memberships").delete().eq("clinic_id", clinicId).eq("user_id", userId);
    fail(error);
    emit();
  },

  subscribe(listener) {
    listeners.add(listener);
    if (!channelOn) {
      channelOn = true;
      sb()
        .channel("cambios")
        .on("postgres_changes", { event: "*", schema: "public" }, () => emit())
        .subscribe();
      sb().auth.onAuthStateChange(() => emit());
    }
    return () => listeners.delete(listener);
  },
};

export type { TableName };
