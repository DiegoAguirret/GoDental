// Motor del asistente, independiente del canal: la web y WhatsApp usan exactamente esta lógica.
// El menú funciona sin IA (gratis y sin caídas). La IA solo responde preguntas libres con
// información PÚBLICA del consultorio: nunca recibe DNI ni datos clínicos.
import { clinicAddress, fmtDate, fmtTime, isDni, mapsLink, soles, waLink } from "@/core/format";
import { askDoctorMessage, askInfoMessage } from "@/modules/messaging/whatsapp";
import { priceLabel } from "@/core/price";
import type { Clinic, Dentist, Faq, Promotion, Service } from "@/core/types";
import type { PortalData } from "@/core/data/adapter";

// "faq:<id>" abre la respuesta de una pregunta frecuente del consultorio.
export type OptionId = "reservar" | "mis_citas" | "servicios" | "horarios" | "promos" | "doctor" | "menu" | "salir" | "faqs" | `faq:${string}`;

export interface BotOption {
  id: OptionId;
  label: string;
}
export type BotAction = { type: "booking" } | { type: "link"; label: string; url: string };

export interface BotReply {
  messages: string[];
  options: BotOption[];
  actions?: BotAction[];
}

export interface BotState {
  stage: "menu" | "ask_dni" | "ask_code" | "verified";
  dni?: string;
  code?: string; // solo vive en la memoria del chat
  attempts?: number;
}

export interface BotContext {
  clinic: Clinic;
  services: () => Promise<Service[]>;
  promotions: () => Promise<Promotion[]>;
  faqs: () => Promise<Faq[]>;
  dentists?: () => Promise<Dentist[]>;
  // Datos del paciente solo con DNI + su código de paciente (lo entrega el consultorio).
  portal: (dni: string, code: string) => Promise<PortalData | null>;
  codeHint: string;
  ai?: (question: string, knowledge: string) => Promise<string | null>;
  channel: "web" | "whatsapp";
}

export type BotInput = { kind: "start" } | { kind: "option"; id: OptionId } | { kind: "text"; text: string };

export const MENU: BotOption[] = [
  { id: "reservar", label: "Reservar cita" },
  { id: "mis_citas", label: "Mis citas y atenciones" },
  { id: "servicios", label: "Servicios y precios" },
  { id: "horarios", label: "Horarios y ubicación" },
  { id: "promos", label: "Promociones" },
  { id: "doctor", label: "Hablar con el doctor" },
];
const BACK: BotOption[] = [{ id: "menu", label: "Ver menú" }];

// El menú, con «Preguntas frecuentes» solo si el consultorio cargó alguna.
async function menuOptions(ctx: BotContext): Promise<BotOption[]> {
  const faqs = await ctx.faqs().catch(() => [] as Faq[]);
  return faqs.length ? [...MENU.slice(0, 5), { id: "faqs", label: "Preguntas frecuentes" }, ...MENU.slice(5)] : MENU;
}
const DAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

function hoursText(clinic: Clinic) {
  return [1, 2, 3, 4, 5, 6, 0]
    .map((d) => {
      const h = clinic.hours[d];
      if (!h) return `${DAYS[d]}: cerrado`;
      return `${DAYS[d]}: ${h.open}–${h.close}${h.breakStart ? ` (refrigerio ${h.breakStart}–${h.breakEnd})` : ""}`;
    })
    .join("\n");
}

async function publicKnowledge(ctx: BotContext) {
  const [services, promos, faqs, dentists] = await Promise.all([ctx.services(), ctx.promotions(), ctx.faqs(), ctx.dentists?.() ?? []]);
  const team = dentists.filter((d) => d.active);
  return [
    `Consultorio: ${ctx.clinic.name}. Dirección: ${clinicAddress(ctx.clinic) || "aún no publicada; se pide por WhatsApp"}.`,
    `Horario:\n${hoursText(ctx.clinic)}`,
    `Servicios:\n${services.map((s) => `- ${s.name}: ${priceLabel(s)} (referencial), ${s.durationMin} min. ${s.description}`).join("\n")}`,
    ...(team.length ? [`Dentistas:\n${team.map((d) => `- ${d.name}${d.specialty ? `: ${d.specialty}` : ""}`).join("\n")}`] : []),
    `Promociones:\n${promos.filter((p) => p.active).map((p) => `- ${p.title}: ${p.body}`).join("\n") || "ninguna"}`,
    `Preguntas frecuentes:\n${faqs.map((f) => `- ${f.question} ${f.answer}`).join("\n")}`,
    `Política de adelanto: ${ctx.clinic.depositPolicy}`,
  ].join("\n\n");
}

function intentFromText(text: string): OptionId | null {
  const t = norm(text);
  if (/^(hola|buenas|menu|inicio|opciones|buenos)/.test(t)) return "menu";
  if (/(reserv|separar|agendar|sacar cita|quiero una cita|cita para)/.test(t)) return "reservar";
  if (/(mis citas|mi cita|mi historia|mis atenciones|cuando me toca)/.test(t)) return "mis_citas";
  if (/(precio|cuanto cuesta|cuanto vale|costo|servicio|tarifa)/.test(t)) return "servicios";
  if (/(horario|abren|cierran|atienden hoy|direccion|donde|ubicacion|como llego|mapa)/.test(t)) return "horarios";
  if (/(promo|oferta|descuento|campana)/.test(t)) return "promos";
  if (/(doctor|doctora|humano|persona|hablar con)/.test(t)) return "doctor";
  return null;
}

function matchFaq(text: string, faqs: Faq[]) {
  const t = norm(text);
  let best: { faq: Faq; score: number } | null = null;
  for (const f of faqs) {
    const score = f.keywords.filter((k) => t.includes(norm(k))).length;
    if (score > 0 && (!best || score > best.score)) best = { faq: f, score };
  }
  return best?.faq ?? null;
}

async function option(ctx: BotContext, state: BotState, id: OptionId): Promise<{ state: BotState; reply: BotReply }> {
  const { clinic } = ctx;
  if (id.startsWith("faq:")) {
    const faq = (await ctx.faqs()).find((f) => `faq:${f.id}` === id);
    return {
      state,
      reply: faq
        ? { messages: [faq.answer], options: [{ id: "faqs", label: "Otra pregunta" }, { id: "reservar", label: "Reservar cita" }, ...BACK] }
        : { messages: ["Esa pregunta ya no está disponible."], options: await menuOptions(ctx) },
    };
  }
  switch (id) {
    case "menu":
      return { state: { ...state, stage: state.stage === "verified" ? "verified" : "menu" }, reply: { messages: ["¿En qué te ayudo?"], options: await menuOptions(ctx) } };
    case "salir":
      return { state: { stage: "menu" }, reply: { messages: ["Listo, cerré tu sesión en este chat."], options: await menuOptions(ctx) } };
    case "faqs": {
      const faqs = await ctx.faqs();
      return {
        state,
        reply: faqs.length
          ? { messages: ["Elige tu pregunta:"], options: [...faqs.map((f): BotOption => ({ id: `faq:${f.id}`, label: f.question })), { id: "doctor", label: "Mi pregunta no está: hablar con el doctor" }, ...BACK] }
          : { messages: ["Aún no hay preguntas frecuentes. Puedes escribirle al doctor."], options: [{ id: "doctor", label: "Hablar con el doctor" }, ...BACK] },
      };
    }
    case "reservar":
      return {
        state,
        reply: {
          messages: ["Puedes reservar en 1 minuto: eliges el servicio, el día y la hora."],
          options: BACK,
          actions: ctx.channel === "web" ? [{ type: "booking" }] : [{ type: "link", label: "Reservar cita", url: `/c/${clinic.slug}?reservar=1` }],
        },
      };
    case "servicios": {
      const s = (await ctx.services()).filter((x) => x.bookable).sort((a, b) => a.order - b.order);
      return {
        state,
        reply: { messages: ["Estos son nuestros servicios:", s.map((x) => `• ${x.name}: ${priceLabel(x)}`).join("\n"), "Son precios referenciales por el total. El precio final se confirma en la consulta, tras evaluar tu caso."], options: [{ id: "reservar", label: "Reservar cita" }, ...BACK] },
      };
    }
    case "horarios":
      return {
        state,
        reply: {
          messages: [clinicAddress(clinic) ? `Estamos en ${clinicAddress(clinic)}.` : "Escríbenos por WhatsApp y te enviamos la dirección.", hoursText(clinic)],
          options: BACK,
          actions: mapsLink(clinic)
            ? [{ type: "link", label: "Abrir en Google Maps", url: mapsLink(clinic)! }]
            : [{ type: "link", label: "Pedir la dirección", url: waLink(clinic.whatsappClinic, askInfoMessage(clinic.name)) }],
        },
      };
    case "promos": {
      const p = (await ctx.promotions()).filter((x) => x.active);
      return {
        state,
        reply: { messages: p.length ? p.map((x) => `🎉 ${x.title}\n${x.body}${x.validUntil ? `\nVálido hasta el ${fmtDate(x.validUntil, { day: "numeric", month: "long" }).toLowerCase()}.` : ""}`) : ["Por ahora no hay promociones activas."], options: [{ id: "reservar", label: "Reservar cita" }, ...BACK] },
      };
    }
    case "doctor":
      return {
        state,
        reply: {
          messages: ["Te paso con el doctor por WhatsApp. Responde apenas termina de atender."],
          options: BACK,
          actions: [{ type: "link", label: "Escribir al doctor", url: waLink(clinic.whatsappDoctor, askDoctorMessage(clinic.name)) }],
        },
      };
    case "mis_citas": {
      if (state.stage === "verified" && state.dni && state.code) {
        const p = await ctx.portal(state.dni, state.code);
        if (p) return { state, reply: await patientSummary(ctx, p) };
      }
      return { state: { stage: "ask_dni" }, reply: { messages: ["Para cuidar tu información, primero te identifico. Escribe tu DNI (8 dígitos)."], options: BACK } };
    }
  }
  return option(ctx, state, "menu");
}

async function patientSummary(ctx: BotContext, p: PortalData): Promise<BotReply> {
  const { appointments: appts, visits } = p;
  const services = await ctx.services();
  const name = (id: string) => services.find((s) => s.id === id)?.name ?? "Cita";
  const upcoming = appts
    .filter((a) => new Date(a.start) > new Date() && !["cancelada", "no_vino"].includes(a.status))
    .sort((a, b) => a.start.localeCompare(b.start));
  const last = [...visits].sort((a, b) => b.date.localeCompare(a.date))[0];
  const debt = visits.reduce((s, v) => s + (v.amount - v.paid), 0);
  const msgs: string[] = [];
  msgs.push(
    upcoming.length
      ? `Tus próximas citas:\n${upcoming.map((a) => `• ${fmtDate(a.start)} a las ${fmtTime(a.start)}: ${name(a.serviceId)}${a.status === "por_verificar" ? " (adelanto en revisión)" : ""}`).join("\n")}`
      : "No tienes citas próximas.",
  );
  if (last) msgs.push(`Tu última atención fue el ${fmtDate(last.date, { day: "numeric", month: "long", year: "numeric" }).toLowerCase()}: ${last.title}.`);
  if (debt > 0) msgs.push(`Tienes un saldo pendiente de ${soles(debt)}.`);
  return { messages: msgs, options: [{ id: "reservar", label: "Reservar cita" }, { id: "salir", label: "Cerrar mi sesión" }, ...BACK], actions: ctx.channel === "web" ? [{ type: "link", label: "Ver mi cuenta completa", url: `/paciente?c=${ctx.clinic.slug}` }] : undefined };
}

export async function botTurn(ctx: BotContext, state: BotState, input: BotInput): Promise<{ state: BotState; reply: BotReply }> {
  if (input.kind === "start") {
    // En la web se elige de la lista (no hay caja de texto); por WhatsApp se puede escribir.
    const ask = ctx.channel === "web" ? "¿En qué te ayudo? Elige una opción." : "Elige una opción o escríbeme tu pregunta.";
    return { state: { stage: "menu" }, reply: { messages: [`¡Hola! Soy el asistente de ${ctx.clinic.name}.`, ask], options: await menuOptions(ctx) } };
  }
  if (input.kind === "option") return option(ctx, state, input.id);

  const text = input.text.trim();

  if (state.stage === "ask_dni") {
    const dni = text.replace(/\D/g, "");
    if (!isDni(dni)) return { state, reply: { messages: ["El DNI tiene 8 dígitos. Escríbelo otra vez, por favor."], options: BACK } };
    // No se dice si el DNI existe: así nadie puede averiguar quién es paciente.
    return { state: { stage: "ask_code", dni, attempts: 0 }, reply: { messages: [`Ahora escribe tu código de paciente de 6 dígitos. Te lo da el consultorio en tu primera cita${ctx.codeHint ? ` ${ctx.codeHint}` : ""}.`], options: BACK } };
  }

  if (state.stage === "ask_code" && state.dni) {
    const code = text.replace(/\D/g, "");
    let p: PortalData | null = null;
    try {
      p = code.length === 6 ? await ctx.portal(state.dni, code) : null;
    } catch (err) {
      // bloqueo por demasiados intentos u otro error del servidor
      return { state: { stage: "menu" }, reply: { messages: [err instanceof Error ? err.message : "No pudimos revisar tu código. Inténtalo más tarde."], options: await menuOptions(ctx) } };
    }
    if (!p) {
      const attempts = (state.attempts ?? 0) + 1;
      if (attempts >= 3) return { state: { stage: "menu" }, reply: { messages: ["El código no coincide. Por seguridad empezamos de nuevo."], options: await menuOptions(ctx) } };
      return { state: { ...state, attempts }, reply: { messages: ["Ese código no coincide. Revisa y vuelve a escribirlo."], options: BACK } };
    }
    const reply = await patientSummary(ctx, p);
    return { state: { stage: "verified", dni: state.dni, code }, reply: { ...reply, messages: [`Hola, ${p.patient.firstName}.`, ...reply.messages] } };
  }

  const intent = intentFromText(text);
  if (intent) return option(ctx, state, intent);

  const faq = matchFaq(text, await ctx.faqs());
  if (faq) return { state, reply: { messages: [faq.answer], options: BACK } };

  if (ctx.ai) {
    const answer = await ctx.ai(text, await publicKnowledge(ctx)).catch(() => null);
    if (answer) return { state, reply: { messages: [answer], options: [{ id: "doctor", label: "Hablar con el doctor" }, ...BACK] } };
  }

  return { state, reply: { messages: ["No estoy seguro de cómo ayudarte con eso. Elige una opción o habla con el doctor."], options: await menuOptions(ctx) } };
}
