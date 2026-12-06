import type { Appointment, ClinicalFile, Patient, TableName, Tables, Visit } from "../types";
import type { PayMethod } from "../payment";

export interface PublicBookInput {
  clinicId: string;
  serviceId: string;
  start: Date;
  patient: Pick<Patient, "dni" | "firstName" | "lastName" | "phone" | "email">;
  source: Appointment["source"];
  dentistId?: string; // sin dentista = «el primero disponible» (si el consultorio tiene dentistas)
  deposit?: { method: PayMethod; operationNumber: string; screenshotRef: string };
}

export interface BookResult {
  needsDeposit: boolean;
  dentistId?: string; // quién atiende (lo elige el servidor si el paciente no eligió)
}

export interface PortalData {
  patient: Patient;
  appointments: Appointment[];
  visits: Visit[];
  files: ClinicalFile[];
}

export type StaffRole = "admin" | "staff"; // admin = dentista a cargo; staff = asistente

export interface Access {
  userId: string | null;
  email: string | null;
  superadmin: boolean; // dueño de GoDental: ve todos los consultorios y sus planes
  clinicIds: string[]; // consultorios donde trabaja este usuario
  roles: Record<string, StaffRole>; // rol en cada consultorio
}

export interface TeamMember {
  userId: string | null;
  email: string;
  role: StaffRole;
  pending: boolean; // invitado que todavía no entra
  invitationId: string | null;
  isMe: boolean;
}

// ¿Puede cambiar la configuración y el equipo de este consultorio?
export const canManage = (a: Access | null | undefined, clinicId: string | undefined) =>
  !!a && !!clinicId && (a.superadmin || a.roles[clinicId] === "admin");

// Contrato único de acceso a datos. El adaptador demo guarda en el navegador; el de Supabase en la nube.
// Las pantallas y módulos solo conocen este contrato, así cambiar de adaptador no obliga a reescribirlos.
export interface DataAdapter {
  kind: "demo" | "supabase";

  // Tablas (el personal del consultorio; en Supabase lo filtra la seguridad RLS)
  list<T extends TableName>(table: T, where?: Partial<Tables[T]>): Promise<Tables[T][]>;
  get<T extends TableName>(table: T, id: string): Promise<Tables[T] | null>;
  insert<T extends TableName>(table: T, row: Omit<Tables[T], "id" | "createdAt"> & { id?: string }): Promise<Tables[T]>;
  update<T extends TableName>(table: T, id: string, patch: Partial<Tables[T]>): Promise<Tables[T]>;
  remove<T extends TableName>(table: T, id: string): Promise<void>;

  // Archivos: folder empieza por deposits/, clinical/, logos/ o fotos/. Devuelve una referencia guardable.
  upload(file: Blob, folder: string): Promise<string>;
  fileUrl(ref: string): Promise<string>; // convierte la referencia en una URL que se puede abrir
  removeFile(ref: string): Promise<void>; // borra el archivo guardado; ignora lo que no subimos nosotros

  // Operaciones públicas (sin cuenta), validadas en el servidor
  busy(clinicId: string): Promise<Appointment[]>;
  book(input: PublicBookInput): Promise<BookResult>;
  portal(slug: string, dni: string, code: string): Promise<PortalData | null>;
  portalCancel(slug: string, dni: string, code: string, appointmentId: string): Promise<boolean>;

  // Cuentas del personal
  access(): Promise<Access>;
  signIn(email: string, password: string): Promise<void>;
  signInWithGoogle(): Promise<void>; // lleva a Google y vuelve a /ingresar; el rol sale igual de la invitación
  // context.clinicName: consultorio del enlace de invitación; el correo de confirmación lo nombra.
  signUp(email: string, password: string, context?: { clinicName?: string }): Promise<{ needsConfirmation: boolean }>;
  signOut(): Promise<void>;
  sendPasswordReset(email: string): Promise<void>;
  updatePassword(password: string): Promise<void>;

  // Equipo: los permisos solo se dan por invitación (nadie se los asigna solo)
  team(clinicId: string): Promise<TeamMember[]>;
  invite(email: string, role: StaffRole | "superadmin", clinicId?: string): Promise<void>;
  cancelInvitation(invitationId: string): Promise<void>;
  removeMember(clinicId: string, userId: string): Promise<void>;

  subscribe(listener: () => void): () => void; // avisa cuando algo cambia (Supabase: tiempo real)
  reset?(): void;
}

export class DataError extends Error {}
