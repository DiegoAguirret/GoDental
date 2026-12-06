// Todos los mensajes de WhatsApp que arma GoDental, en un solo lugar y con el mismo estilo:
// saludo corto, un dato por línea con su ícono, lo importante en *negrita* y un siguiente paso claro.
// WhatsApp muestra *texto* en negrita y respeta los saltos de línea.
import { clinicAddress, fmtDate, fmtTime, soles } from "@/core/format";
import type { Clinic } from "@/core/types";
import type { StaffRole } from "@/core/data/adapter";
import type { BudgetLine } from "@/modules/clinical/budget";
import { methodLabel } from "@/core/payment";

type Row = string | false | null | undefined;

// Une las líneas: "" es un renglón en blanco a propósito; false/null/undefined es un dato que no está.
const lines = (...rows: Row[]) =>
  rows
    .filter((r): r is string => typeof r === "string")
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const when = (iso: string) => ({ date: fmtDate(iso), time: fmtTime(iso) });
const origin = () => (typeof window !== "undefined" ? window.location.origin : "");
const wallet = methodLabel; // «por Yape», «por Plin», «por transferencia»

// ---------- Del consultorio (o de GoDental) hacia otra persona ----------

// Invitación al panel. Un Gmail entra con Google; un alias con «+» u otro correo, con contraseña
// (Google no reconoce los alias como cuentas).
export function inviteMessage(clinic: Pick<Clinic, "name" | "slug">, email: string, role?: StaffRole) {
  const url = `${origin()}/ingresar?c=${encodeURIComponent(clinic.slug)}`;
  const google = /@(gmail|googlemail)\.com$/i.test(email) && !email.includes("+");
  const rol = role === "admin" ? "*dentista a cargo*" : role === "staff" ? "*asistente*" : null;
  const what =
    role === "admin"
      ? "Tendrás la agenda, las historias clínicas y los adelantos, y además manejarás los precios, los horarios y la página del consultorio."
      : "Tendrás la agenda del día, las historias clínicas y los adelantos, en la computadora o en el celular.";
  const steps: Row[] = google
    ? ["1️⃣ Abre este enlace:", url, "", `2️⃣ Pulsa *Continuar con Google* y elige ${email}`]
    : ["1️⃣ Abre este enlace:", url, "", "2️⃣ Elige *Activar mi cuenta*", `3️⃣ Escribe este correo: ${email}`, "4️⃣ Crea tu contraseña y confírmala desde tu correo"];
  return lines(
    "¡Hola! 👋",
    "",
    `*${clinic.name}* te invitó a su panel en *GoDental*${rol ? ` como ${rol}` : ""}.`,
    "",
    what,
    "",
    "*Para entrar (toma 2 minutos):*",
    ...steps,
    "",
    "🔒 Cada persona entra con su propia cuenta y solo ve los datos de su consultorio.",
  );
}

// Recordatorio de cita, el día antes o el mismo día.
export function reminderMessage(o: {
  firstName: string;
  clinic: Pick<Clinic, "name" | "address" | "district">;
  service?: string;
  dentist?: string;
  start: string;
  isToday: boolean;
}) {
  const t = when(o.start);
  return lines(
    `Hola ${o.firstName} 👋`,
    "",
    `Te recordamos tu cita en *${o.clinic.name}*:`,
    "",
    `🦷 ${o.service || "Control"}`,
    !!o.dentist && `🩺 Con ${o.dentist}`,
    `📅 *${o.isToday ? "Hoy" : t.date}*`,
    `🕐 *${t.time}*`,
    !!clinicAddress(o.clinic) && `📍 ${clinicAddress(o.clinic)}`,
    "",
    "Responde *SÍ* para confirmar.",
    "Si necesitas otra hora, escríbenos por aquí y te ayudamos a cambiarla. 😊",
  );
}

// Acceso a la cuenta del paciente.
export function portalAccessMessage(o: { firstName: string; clinicName: string; slug: string; dni: string; code: string }) {
  return lines(
    `Hola ${o.firstName} 👋`,
    "",
    `Ya tienes tu *cuenta de paciente* en *${o.clinicName}*. Ahí ves tus próximas citas, tus atenciones y los archivos que te compartamos, cuando quieras.`,
    "",
    "👉 Entra aquí:",
    `${origin()}/paciente?c=${encodeURIComponent(o.slug)}`,
    "",
    `🪪 DNI: ${o.dni}`,
    `🔑 Código: *${o.code}*`,
    "",
    "Guarda este mensaje. El código es solo tuyo: no lo compartas.",
  );
}

// Presupuesto armado desde el odontograma.
export function budgetMessage(firstName: string, clinicName: string, items: BudgetLine[], total: number) {
  const approx = items.some((l) => l.from);
  return lines(
    `Hola ${firstName} 👋`,
    "",
    `Este es tu presupuesto en *${clinicName}*:`,
    "",
    ...items.map((l) => `🦷 Pieza ${l.tooth} · ${l.treatment}: ${l.from ? "desde " : ""}${soles(l.price)}`),
    "",
    `*Total${approx ? " aproximado" : ""}: ${soles(total)}*`,
    "",
    "El precio final se confirma en la consulta, después de revisar cada pieza.",
    "¿Te separamos una cita para empezar? Responde por aquí. 😊",
  );
}

// Para escribirle al paciente sobre su adelanto: el consultorio completa el resto.
export function depositFollowUpMessage(o: { firstName: string; clinicName: string; amount: number; method: string; operation: string }) {
  const head = lines(
    `Hola ${o.firstName} 👋`,
    "",
    `Te escribimos de *${o.clinicName}* sobre tu adelanto:`,
    "",
    `💳 ${soles(o.amount)} por ${wallet(o.method)}`,
    `🧾 Operación ${o.operation}`,
  );
  return `${head}\n\n`;
}

// ---------- Seguimiento ----------

const bookLink = (slug: string) => `${origin()}/c/${encodeURIComponent(slug)}`;

// Le toca su control: hace meses que no viene y no tiene cita.
export function controlMessage(o: { firstName: string; clinic: Pick<Clinic, "name" | "slug">; months: number }) {
  return lines(
    `Hola ${o.firstName} 👋`,
    "",
    `Ya pasaron *${o.months} meses* desde tu última visita a *${o.clinic.name}*.`,
    "",
    "🦷 Es buen momento para tu control y limpieza: así cuidamos lo que ya hicimos y vemos todo a tiempo.",
    "",
    "¿Te separamos una cita? Responde por aquí o reserva en:",
    bookLink(o.clinic.slug),
  );
}

// Faltó a su cita y no volvió a reservar.
export function missedMessage(o: { firstName: string; clinic: Pick<Clinic, "name" | "slug"> }) {
  return lines(
    `Hola ${o.firstName} 👋`,
    "",
    `Te escribimos de *${o.clinic.name}*: no pudiste venir a tu última cita y queremos ayudarte a retomarla.`,
    "",
    "📅 ¿Qué día y hora te quedan mejor? Responde por aquí o elige tu horario en:",
    bookLink(o.clinic.slug),
  );
}

export function birthdayMessage(o: { firstName: string; clinicName: string }) {
  return lines(`¡Feliz cumpleaños, ${o.firstName}! 🎂`, "", `Todo el equipo de *${o.clinicName}* te desea un día lleno de sonrisas. 😁🦷`);
}

// Saldo pendiente de sus atenciones.
export function balanceMessage(o: { firstName: string; clinicName: string; debt: number }) {
  return lines(
    `Hola ${o.firstName} 👋`,
    "",
    `Te escribimos de *${o.clinicName}* sobre tu cuenta:`,
    "",
    `💳 Saldo pendiente: *${soles(o.debt)}*`,
    "",
    "Puedes pagarlo en tu próxima visita.",
    "Si ya lo pagaste, avísanos por aquí y lo actualizamos. 😊",
  );
}

// Mensaje en blanco al paciente, desde su ficha.
export const greetPatientMessage = (firstName: string, clinicName: string) => `Hola ${firstName} 👋\nTe escribimos de *${clinicName}*.\n\n`;

// ---------- Del paciente hacia el consultorio ----------

// Aviso después de reservar en la página: todo lo que el consultorio necesita para ubicar la cita.
export function bookedNoticeMessage(o: {
  firstName: string;
  lastName: string;
  dni: string;
  service: string;
  dentist?: string;
  start: string;
  deposit?: { method: string; operation: string };
}) {
  const t = when(o.start);
  return lines(
    "Hola 👋 Acabo de reservar una cita en su página:",
    "",
    `🦷 ${o.service}`,
    !!o.dentist && `🩺 Con ${o.dentist}`,
    `📅 ${t.date}`,
    `🕐 ${t.time}`,
    !!o.deposit && `💳 Adelanto por ${wallet(o.deposit.method)}, operación ${o.deposit.operation}`,
    "",
    `👤 ${o.firstName} ${o.lastName}`,
    `🪪 DNI ${o.dni}`,
  );
}

export function rescheduleMessage(o: { firstName: string; lastName: string; dni: string; service?: string; start: string }) {
  const t = when(o.start);
  return lines(
    `Hola 👋 Soy ${o.firstName} ${o.lastName} (DNI ${o.dni}).`,
    "",
    "Necesito *reprogramar* esta cita:",
    !!o.service && `🦷 ${o.service}`,
    `📅 ${t.date}, ${t.time}`,
    "",
    "¿Qué otros horarios tienen disponibles?",
  );
}

export const askPortalCodeMessage = () => "Hola 👋 Quisiera mi *código de paciente* para entrar a mi cuenta en su página.\n\nMi nombre y DNI son: ";

export const askInfoMessage = (clinicName: string) => `Hola 👋 Vi la página de *${clinicName}* y quisiera más información sobre sus servicios.`;

export const askDoctorMessage = (clinicName: string) => `Hola doctor(a) 👋 Le escribo desde la página de *${clinicName}*.\n\n`;

export const askTreatmentMessage = () => "Hola doctor(a) 👋 Quisiera saber si un tratamiento es para mi caso.\n\nLe cuento: ";

export function toothSymptomMessage(o: { tooth: number | string; toothName: string; symptom: string }) {
  return lines(
    "Hola doctor(a) 👋 Le escribo desde la página.",
    "",
    `🦷 Pieza ${o.tooth} (${o.toothName})`,
    `⚠️ ${o.symptom}`,
    "",
    "¿Me puede orientar o darme una cita?",
  );
}

// Formulario «¿Tienes una duda?» de la página.
export function questionMessage(o: { name: string; service: string; question: string }) {
  return lines(
    `Hola 👋 Soy ${o.name.trim() || "un paciente"}.`,
    "",
    !!o.service && `🦷 Consulto por: ${o.service}`,
    !!o.question.trim() && `💬 ${o.question.trim()}`,
  );
}
