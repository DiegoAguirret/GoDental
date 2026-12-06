import { data } from "@/core/data";
import { DataError } from "@/core/data/adapter";
import type { Appointment, Clinic, Patient, Service } from "@/core/types";
import type { PayMethod } from "@/core/payment";

export interface BookingInput {
  clinic: Clinic;
  service: Service;
  start: Date;
  patient: Pick<Patient, "dni" | "firstName" | "lastName" | "phone" | "email">;
  source: Appointment["source"];
  dentistId?: string;
  deposit?: { method: PayMethod; operationNumber: string; screenshot: Blob };
}

export { DataError as BookingError };

// Solo devuelve algo si quien pregunta es personal del consultorio (en la web pública la seguridad lo impide).
export async function findPatientByDni(clinicId: string, dni: string) {
  try {
    const rows = await data.list("patients", { clinicId, dni });
    return rows[0] ?? null;
  } catch {
    return null;
  }
}

// La validación final (horario libre, número de operación único) la hace el servidor.
export async function createBooking(input: BookingInput) {
  const screenshotRef = input.deposit ? await data.upload(input.deposit.screenshot, `deposits/${input.clinic.id}`) : undefined;
  return data.book({
    clinicId: input.clinic.id,
    serviceId: input.service.id,
    start: input.start,
    patient: input.patient,
    source: input.source,
    dentistId: input.dentistId,
    deposit: input.deposit && screenshotRef ? { method: input.deposit.method, operationNumber: input.deposit.operationNumber.trim(), screenshotRef } : undefined,
  });
}

export async function reviewDeposit(depositId: string, approve: boolean) {
  const dep = await data.get("deposits", depositId);
  if (!dep) return;
  await data.update("deposits", depositId, { status: approve ? "aprobado" : "rechazado", reviewedAt: new Date().toISOString() });
  await data.update("appointments", dep.appointmentId, approve ? { status: "confirmada", holdUntil: undefined } : { status: "cancelada" });
}
