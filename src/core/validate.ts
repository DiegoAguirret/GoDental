// Reglas de los datos: qué acepta cada campo y cuánto puede medir.
// Se aplican en tres capas que usan estas mismas reglas:
//   1. Al escribir: los campos descartan lo que no corresponde (letras en un celular, números en un nombre).
//   2. Antes de guardar: la capa de datos limpia los espacios y rechaza lo que no cumple, con un mensaje claro.
//   3. En la base: restricciones CHECK (supabase/migrations/0008_data_integrity.sql) con los mismos límites.
import type { DayHours, TableName } from "./types";
import { normalizeSocial, SOCIAL_ERROR, type SocialNetwork } from "./social";
import { bankProblem, BANK_MAX, normalizeAccount, normalizeCci } from "./payment";

export const MAX = {
  clinicName: 80,
  tagline: 120,
  address: 120,
  district: 60,
  mapQuery: 160,
  phone: 20,
  personName: 60,
  depositPolicy: 400,
  slug: 40,
  serviceName: 80,
  serviceDescription: 240,
  dentistName: 80,
  specialty: 80,
  promoTitle: 80,
  promoBody: 400,
  faqQuestion: 160,
  faqAnswer: 600,
  faqKeywords: 200,
  keyword: 40,
  keywords: 20,
  email: 254,
  visitTitle: 120,
  clinicalNote: 2000,
  healthField: 300,
  appointmentNote: 500,
  operationNumber: 20,
  question: 500,
  search: 80,
  fileName: 200,
} as const;

export const PRICE_MAX = 100_000; // soles
export const MINUTES = { min: 5, max: 480 } as const;

// ---------- 1. Filtros al escribir ----------
// Quitan solo lo que sobra; lo demás queda como el usuario lo escribió.

const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export type InputKind = "line" | "text" | "name" | "phone" | "digits" | "int" | "money" | "email" | "slug";

export const keep: Record<InputKind, (s: string) => string> = {
  // Texto de una línea: sin saltos ni caracteres de control.
  line: (s) => s.replace(/[\r\n\t]+/g, " ").replace(CONTROL, ""),
  // Texto largo (notas, descripciones): admite saltos de línea.
  text: (s) => s.replace(CONTROL, ""),
  // Nombres de personas: letras (con tildes y ñ), espacios, punto, apóstrofo y guion. «Dra. María José O'Neil-Pérez».
  name: (s) => s.replace(/[^\p{L}\p{M} .'’-]/gu, "").replace(/ {2,}/g, " ").replace(/^ +/, ""),
  // Celulares: dígitos, espacios y un «+» al inicio.
  phone: (s) => s.replace(/[^\d +]/g, "").replace(/(?!^)\+/g, "").replace(/ {2,}/g, " ").replace(/^ +/, ""),
  digits: (s) => s.replace(/\D/g, ""),
  int: (s) => s.replace(/\D/g, "").replace(/^0+(?=\d)/, ""),
  // Montos: dígitos y hasta 2 decimales; la coma se toma como punto.
  money: (s) => {
    let v = s.replace(/,/g, ".").replace(/[^\d.]/g, "");
    const dot = v.indexOf(".");
    if (dot >= 0) v = v.slice(0, dot + 1) + v.slice(dot + 1).replace(/\./g, "").slice(0, 2);
    return v.replace(/^0+(?=\d)/, "");
  },
  email: (s) => s.replace(/\s/g, ""),
  slug: (s) => s.toLowerCase().replace(/[^a-z0-9-]/g, ""),
};

// Atributos de cada tipo de campo: teclado del celular, autocompletado y largo máximo por defecto.
export const KIND_PROPS: Record<InputKind, { inputMode?: "text" | "tel" | "numeric" | "decimal" | "email"; maxLength?: number; autoCapitalize?: string; spellCheck?: boolean }> = {
  line: {},
  text: {},
  name: { autoCapitalize: "words", maxLength: MAX.personName },
  phone: { inputMode: "tel", maxLength: MAX.phone },
  digits: { inputMode: "numeric" },
  int: { inputMode: "numeric", maxLength: 6 },
  money: { inputMode: "decimal", maxLength: 9 },
  email: { inputMode: "email", maxLength: MAX.email, autoCapitalize: "off", spellCheck: false },
  slug: { autoCapitalize: "off", spellCheck: false, maxLength: MAX.slug },
};

// ---------- 2. Comprobaciones al guardar ----------

const digitsOf = (v: string) => v.replace(/\D/g, "");

// Celular peruano (9 dígitos que empiezan en 9, con o sin 51) o número internacional con «+» (8 a 15 dígitos).
export function isPhone(v: string) {
  const d = digitsOf(v);
  if (/^9\d{8}$/.test(d) || /^519\d{8}$/.test(d)) return true;
  return v.trim().startsWith("+") && d.length >= 8 && d.length <= 15;
}
export const isEmail = (v: string) => v.length <= MAX.email && /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(v) && /\.[a-z]{2,}$/i.test(v);
export const isPersonName = (v: string) => /^[\p{L}\p{M} .'’-]+$/u.test(v) && (v.match(/\p{L}/gu)?.length ?? 0) >= 2;
export const isDni = (v: string) => /^\d{8}$/.test(v);
export const isSlug = (v: string) => /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/.test(v) && v.length >= 3;

// Guarda los celulares peruanos siempre igual (9 dígitos), así se comparan y se buscan bien.
export function normalizePhone(v: string) {
  const t = v.trim();
  if (!t) return "";
  const d = digitsOf(t);
  if (/^9\d{8}$/.test(d)) return d;
  if (/^519\d{8}$/.test(d)) return d.slice(2);
  return t.startsWith("+") ? `+${d}` : d;
}

type Rule =
  | { kind: "line" | "text"; max: number; required?: string }
  | { kind: "name"; max: number; required?: string; label: string }
  | { kind: "phone"; label: string; required?: string }
  | { kind: "email"; label: string; required?: string }
  | { kind: "dni" }
  | { kind: "slug" }
  | { kind: "date"; label: string; past?: boolean }
  | { kind: "number"; label: string; min: number; max: number; integer?: boolean }
  | { kind: "social"; network: SocialNetwork }
  | { kind: "bankAccount" }
  | { kind: "cci" };

// Qué se revisa en cada tabla. Solo se revisan los campos que llegan (una actualización parcial no exige los demás).
const RULES: Partial<Record<TableName, Record<string, Rule>>> = {
  clinics: {
    name: { kind: "line", max: MAX.clinicName, required: "Escribe el nombre del consultorio." },
    slug: { kind: "slug" },
    tagline: { kind: "line", max: MAX.tagline },
    address: { kind: "line", max: MAX.address },
    district: { kind: "line", max: MAX.district },
    mapQuery: { kind: "line", max: MAX.mapQuery },
    whatsappClinic: { kind: "phone", label: "El WhatsApp del consultorio" },
    whatsappDoctor: { kind: "phone", label: "El WhatsApp del doctor" },
    yapeNumber: { kind: "phone", label: "El número de Yape o Plin" },
    yapeHolder: { kind: "name", max: MAX.personName, label: "El titular del Yape o Plin" },
    depositPolicy: { kind: "text", max: MAX.depositPolicy },
    bankName: { kind: "line", max: BANK_MAX.name },
    bankAccount: { kind: "bankAccount" },
    bankCci: { kind: "cci" },
    bankHolder: { kind: "line", max: BANK_MAX.holder },
    instagram: { kind: "social", network: "instagram" },
    facebook: { kind: "social", network: "facebook" },
    tiktok: { kind: "social", network: "tiktok" },
    slotMinutes: { kind: "number", label: "La duración de cada turno", min: MINUTES.min, max: 240, integer: true },
  },
  services: {
    name: { kind: "line", max: MAX.serviceName, required: "Escribe el nombre del servicio." },
    description: { kind: "line", max: MAX.serviceDescription },
    price: { kind: "number", label: "El precio", min: 0, max: PRICE_MAX },
    durationMin: { kind: "number", label: "La duración", min: MINUTES.min, max: MINUTES.max, integer: true },
  },
  dentists: {
    name: { kind: "line", max: MAX.dentistName, required: "Escribe el nombre del dentista." },
    specialty: { kind: "line", max: MAX.specialty },
  },
  patients: {
    dni: { kind: "dni" },
    firstName: { kind: "name", max: MAX.personName, label: "Los nombres", required: "Escribe los nombres del paciente." },
    lastName: { kind: "name", max: MAX.personName, label: "Los apellidos", required: "Escribe los apellidos del paciente." },
    phone: { kind: "phone", label: "El celular" },
    email: { kind: "email", label: "El correo" },
    birthDate: { kind: "date", label: "La fecha de nacimiento", past: true },
    allergies: { kind: "line", max: MAX.healthField },
    conditions: { kind: "line", max: MAX.healthField },
    medications: { kind: "line", max: MAX.healthField },
    notes: { kind: "text", max: MAX.clinicalNote },
  },
  visits: {
    title: { kind: "line", max: MAX.visitTitle, required: "Escribe qué se hizo." },
    notes: { kind: "text", max: MAX.clinicalNote },
    amount: { kind: "number", label: "El monto", min: 0, max: PRICE_MAX },
    paid: { kind: "number", label: "Lo pagado", min: 0, max: PRICE_MAX },
  },
  files: {
    name: { kind: "line", max: MAX.fileName, required: "El archivo necesita un nombre." },
  },
  appointments: {
    note: { kind: "text", max: MAX.appointmentNote },
  },
  promotions: {
    title: { kind: "line", max: MAX.promoTitle, required: "Escribe el título de la promoción." },
    body: { kind: "text", max: MAX.promoBody },
  },
  faqs: {
    question: { kind: "line", max: MAX.faqQuestion, required: "Escribe la pregunta." },
    answer: { kind: "text", max: MAX.faqAnswer, required: "Escribe la respuesta." },
  },
};

export class ValidationError extends Error {
  constructor(message: string, readonly field?: string) {
    super(message);
    this.name = "ValidationError";
  }
}

const tooLong = (max: number) => `Es muy largo: hasta ${max} caracteres.`;

// Revisa y limpia un valor según su regla. Devuelve el valor limpio o lanza ValidationError.
function cleanValue(field: string, rule: Rule, raw: unknown): unknown {
  if (rule.kind === "number") {
    if (raw === undefined || raw === null || raw === "") return raw;
    const n = typeof raw === "number" ? raw : Number(raw);
    if (!Number.isFinite(n)) throw new ValidationError(`${rule.label} debe ser un número.`, field);
    if (rule.integer && !Number.isInteger(n)) throw new ValidationError(`${rule.label} debe ser un número entero.`, field);
    if (n < rule.min || n > rule.max) throw new ValidationError(`${rule.label} debe estar entre ${rule.min} y ${rule.max.toLocaleString("es-PE")}.`, field);
    return Math.round(n * 100) / 100;
  }
  if (raw === undefined || raw === null) return raw;
  if (typeof raw !== "string") return raw;

  switch (rule.kind) {
    case "line":
    case "text": {
      const v = rule.kind === "line" ? keep.line(raw).replace(/ {2,}/g, " ").trim() : keep.text(raw).trim();
      if (!v && rule.required) throw new ValidationError(rule.required, field);
      if (v.length > rule.max) throw new ValidationError(tooLong(rule.max), field);
      return v;
    }
    case "name": {
      const v = raw.replace(/\s+/g, " ").trim();
      if (!v) {
        if (rule.required) throw new ValidationError(rule.required, field);
        return v;
      }
      if (!isPersonName(v)) throw new ValidationError(`${rule.label} solo puede tener letras, espacios, puntos, apóstrofos o guiones.`, field);
      if (v.length > rule.max) throw new ValidationError(tooLong(rule.max), field);
      return v;
    }
    case "phone": {
      const v = raw.trim();
      if (!v) {
        if (rule.required) throw new ValidationError(rule.required, field);
        return "";
      }
      if (!isPhone(v)) throw new ValidationError(`${rule.label} debe ser un celular de 9 dígitos que empiece con 9 (ej. 999 742 152).`, field);
      return normalizePhone(v);
    }
    case "email": {
      const v = raw.trim().toLowerCase();
      if (!v) {
        if (rule.required) throw new ValidationError(rule.required, field);
        return undefined;
      }
      if (!isEmail(v)) throw new ValidationError(`${rule.label} no es válido (ej. nombre@gmail.com).`, field);
      return v;
    }
    case "dni": {
      const v = raw.trim();
      if (!isDni(v)) throw new ValidationError("El DNI debe tener 8 dígitos.", field);
      return v;
    }
    case "slug": {
      const v = raw.trim();
      if (!isSlug(v)) throw new ValidationError("La dirección web solo puede tener letras minúsculas, números y guiones (3 a 40).", field);
      return v;
    }
    case "social": {
      // «@usuario» o el enlace copiado del celular → el enlace limpio al perfil (src/core/social.ts).
      const v = normalizeSocial(rule.network, raw);
      if (v === null) throw new ValidationError(SOCIAL_ERROR[rule.network], field);
      return v;
    }
    case "bankAccount": {
      const v = normalizeAccount(raw);
      if (v === null) throw new ValidationError("El número de cuenta debe tener de 8 a 20 dígitos (ej. 191-12345678-0-12).", field);
      return v;
    }
    case "cci": {
      const v = normalizeCci(raw);
      if (v === null) throw new ValidationError("El CCI debe tener 20 dígitos.", field);
      return v;
    }
    case "date": {
      const v = raw.trim();
      if (!v) return undefined;
      const d = new Date(`${v}T12:00:00`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(d.getTime())) throw new ValidationError(`${rule.label} no es una fecha válida.`, field);
      if (rule.past && (d > new Date() || d.getFullYear() < 1900)) throw new ValidationError(`${rule.label} debe estar entre 1900 y hoy.`, field);
      return v;
    }
  }
}

// Revisa y limpia una fila antes de guardarla. `whole` = es una fila nueva: se exigen los campos obligatorios.
export function cleanRow<T extends Record<string, unknown>>(table: TableName, row: T, whole: boolean): T {
  const rules = RULES[table];
  if (!rules) return row;
  const out: Record<string, unknown> = { ...row };
  for (const [field, rule] of Object.entries(rules)) {
    const present = field in out;
    if (!present && !(whole && "required" in rule && rule.required)) continue;
    out[field] = cleanValue(field, rule, present ? out[field] : "");
  }
  crossChecks(table, out);
  return out as T;
}

// Un horario semanal tiene sentido: abre antes de cerrar y el refrigerio cae dentro, completo (inicio y fin).
const DAY_NAMES = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
export function hoursProblem(hours: Record<number, DayHours | null> | undefined): string | null {
  if (!hours) return null;
  const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
  for (const [k, h] of Object.entries(hours)) {
    if (!h) continue;
    const day = DAY_NAMES[Number(k)] ?? "un día";
    if (!hhmm.test(h.open) || !hhmm.test(h.close)) return `Completa la hora de apertura y de cierre del ${day}.`;
    if (h.open >= h.close) return `El ${day} la hora de cierre debe ser después de la de apertura.`;
    if (!!h.breakStart !== !!h.breakEnd) return `Completa el inicio y el fin del refrigerio del ${day}, o deja los dos vacíos.`;
    if (h.breakStart && h.breakEnd) {
      if (!hhmm.test(h.breakStart) || !hhmm.test(h.breakEnd)) return `Revisa las horas del refrigerio del ${day}.`;
      if (h.breakStart >= h.breakEnd) return `El ${day} el refrigerio debe terminar después de empezar.`;
      if (h.breakStart <= h.open || h.breakEnd >= h.close) return `El ${day} el refrigerio debe estar dentro del horario de atención.`;
    }
  }
  return null;
}

// Reglas entre campos de una misma fila.
function crossChecks(table: TableName, r: Record<string, unknown>) {
  if ((table === "clinics" || table === "dentists") && r.hours) {
    const p = hoursProblem(r.hours as Record<number, DayHours | null>);
    if (p) throw new ValidationError(p, "hours");
  }
  if (table === "services" && r.deposit && typeof r.deposit === "object") {
    const d = r.deposit as { type: string; value: number };
    if (!(d.value > 0)) throw new ValidationError("El adelanto debe ser mayor que 0.", "deposit");
    if (d.type === "porcentaje" && d.value > 100) throw new ValidationError("El adelanto no puede pasar del 100 % del precio.", "deposit");
    if (d.type === "fijo" && typeof r.price === "number" && r.price > 0 && d.value > r.price) throw new ValidationError("El adelanto no puede ser mayor que el precio.", "deposit");
  }
  // La cuenta del adelanto se revisa cuando llega entera (el formulario de Configuración la manda junta).
  if (table === "clinics" && ["bankName", "bankAccount", "bankCci", "bankHolder"].every((k) => k in r)) {
    const p = bankProblem(r as { bankName?: string; bankAccount?: string; bankCci?: string; bankHolder?: string });
    if (p) throw new ValidationError(p.message, p.field);
  }
  if (table === "visits" && typeof r.amount === "number" && typeof r.paid === "number" && r.paid > r.amount)
    throw new ValidationError("Lo pagado no puede ser mayor que el monto.", "paid");
  if (table === "faqs" && Array.isArray(r.keywords)) {
    const kws = [...new Set((r.keywords as unknown[]).map((k) => keep.line(String(k)).trim().toLowerCase()).filter(Boolean))];
    if (!kws.length) throw new ValidationError("Escribe al menos una palabra clave.", "keywords");
    if (kws.length > MAX.keywords) throw new ValidationError(`Hasta ${MAX.keywords} palabras clave.`, "keywords");
    if (kws.some((k) => k.length > MAX.keyword)) throw new ValidationError(`Cada palabra clave puede tener hasta ${MAX.keyword} caracteres.`, "keywords");
    r.keywords = kws;
  }
}
