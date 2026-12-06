// Modelo de datos compartido por todos los módulos.
// Cada fila de negocio lleva clinicId: así un mismo sistema atiende a muchos consultorios (multi-tenant).
import type { PayMethod } from "./payment";

export type ID = string;

export type FeatureKey =
  | "reservaOnline"
  | "adelantoYape"
  | "botWeb"
  | "botWhatsapp"
  | "portalPaciente"
  | "recordatoriosAuto"
  | "iaAvanzada"
  | "boletaSunat"
  | "pagosOnline"
  | "reportes";

export type Plan = "gratis" | "pro";

export interface DayHours {
  open: string; // "09:00"
  close: string; // "19:00"
  breakStart?: string;
  breakEnd?: string;
}

export const MAX_CLINIC_PHOTOS = 7; // la galería de la página: una grande, dos al lado y una fila de cuatro

export interface Clinic {
  id: ID;
  slug: string;
  name: string;
  tagline: string;
  logoUrl?: string; // logo subido por el dueño; si no hay, se dibuja el logo generado
  photos?: string[]; // fotos de la página, hasta MAX_CLINIC_PHOTOS (la primera es la principal y sale más grande)
  district: string;
  address: string;
  mapQuery: string;
  whatsappClinic: string; // número del consultorio (bot / información)
  whatsappDoctor: string; // número personal del dentista (solo para "hablar con el doctor")
  yapeNumber: string;
  yapeHolder: string;
  depositPolicy: string;
  // Cuenta para el adelanto por transferencia (src/core/payment.ts); vacía = el paciente no ve esa opción.
  bankName?: string;
  bankAccount?: string; // con guiones, como lo da el banco
  bankCci?: string; // 20 dígitos
  bankHolder?: string;
  // Enlaces a sus perfiles (src/core/social.ts); vacío o ausente = no se muestra en su página.
  instagram?: string;
  facebook?: string;
  tiktok?: string;
  hours: Record<number, DayHours | null>; // 0 = domingo … 6 = sábado
  slotMinutes: number;
  plan: Plan;
  features: Record<FeatureKey, boolean>;
  createdAt: string;
}

export interface Service {
  id: ID;
  clinicId: ID;
  name: string;
  description: string;
  price: number; // soles
  priceFrom?: boolean; // "desde S/"
  durationMin: number;
  deposit?: { type: "fijo" | "porcentaje"; value: number };
  bookable: boolean;
  order: number;
}

// Dentista que atiende en el consultorio. Con dos o más, cada uno tiene su propia agenda:
// la misma hora se puede reservar una vez por dentista.
export interface Dentist {
  id: ID;
  clinicId: ID;
  name: string; // como lo ve el paciente: «Dra. Ana Torres»
  specialty: string; // «Ortodoncia», «Odontología general»…
  color: string; // color de su etiqueta en la agenda ("#0f766e")
  photo?: string; // su foto para la página pública; sin foto se muestran sus iniciales
  hours?: Record<number, DayHours | null>; // sin horario propio = el del consultorio
  serviceIds: ID[]; // vacío = atiende todos los servicios
  bookable: boolean; // el paciente puede elegirlo en la reserva en línea
  active: boolean; // false = ya no atiende: no sale en la página ni en la reserva
  order: number;
  createdAt: string;
}

export interface Patient {
  id: ID;
  clinicId: ID;
  dni: string;
  firstName: string;
  lastName: string;
  phone: string;
  email?: string;
  birthDate?: string;
  allergies?: string;
  conditions?: string;
  medications?: string;
  notes?: string;
  portalCode?: string; // código de 6 dígitos que el consultorio entrega al paciente para su cuenta
  lastContactedAt?: string; // ISO, última vez que se le escribió desde Seguimiento
  createdAt: string;
}

export type AppointmentStatus =
  | "por_verificar" // esperando que el consultorio confirme el adelanto
  | "reservada"
  | "confirmada"
  | "atendida"
  | "no_vino"
  | "cancelada";

export interface Appointment {
  id: ID;
  clinicId: ID;
  patientId: ID;
  serviceId: ID;
  dentistId?: ID; // sin dentista = ocupa la hora de todos (citas de antes o sin asignar)
  start: string; // ISO
  end: string; // ISO
  status: AppointmentStatus;
  source: "web" | "bot" | "panel" | "whatsapp";
  note?: string;
  holdUntil?: string; // ISO, mientras se verifica el adelanto
  arrivedAt?: string; // ISO, llegó a la sala («Llegó»); el estado no cambia
  createdAt: string;
}

export type DepositStatus = "pendiente" | "aprobado" | "rechazado" | "vencido";

export interface Deposit {
  id: ID;
  clinicId: ID;
  appointmentId: ID;
  patientId: ID;
  method: PayMethod;
  amount: number;
  operationNumber: string;
  screenshotUrl: string;
  status: DepositStatus;
  reviewedAt?: string;
  createdAt: string;
}

// ---- Clínico ----
export type Surface = "V" | "L" | "M" | "D" | "O"; // vestibular, lingual/palatino, mesial, distal, oclusal/incisal
export type SurfaceCondition = "caries" | "restauracion";
export type ToothCondition = "corona" | "endodoncia" | "extraccion" | "ausente" | "implante";

export interface ToothState {
  surfaces?: Partial<Record<Surface, SurfaceCondition>>;
  whole?: ToothCondition;
}

export type ChartState = Record<string, ToothState>; // clave = número FDI ("16", "21", "55"…)

export interface Visit {
  id: ID;
  clinicId: ID;
  patientId: ID;
  dentistId?: ID; // quién atendió
  date: string; // ISO
  title: string;
  notes: string;
  amount: number;
  paid: number;
  chart: ChartState; // odontograma como quedó al final de esta atención
  createdAt: string;
}

export interface ClinicalFile {
  id: ID;
  clinicId: ID;
  patientId: ID;
  visitId?: ID;
  name: string;
  kind: "radiografia" | "foto" | "documento" | "receta";
  url: string;
  mime: string;
  visibleToPatient: boolean;
  createdAt: string;
}

export interface Promotion {
  id: ID;
  clinicId: ID;
  title: string;
  body: string;
  validUntil?: string;
  active: boolean;
  createdAt: string;
}

export interface Faq {
  id: ID;
  clinicId: ID;
  question: string;
  answer: string;
  keywords: string[];
}

export interface Tables {
  clinics: Clinic;
  services: Service;
  dentists: Dentist;
  patients: Patient;
  appointments: Appointment;
  deposits: Deposit;
  visits: Visit;
  files: ClinicalFile;
  promotions: Promotion;
  faqs: Faq;
}

export type TableName = keyof Tables;
