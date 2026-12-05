"use client";

import { useState } from "react";
import { data } from "@/core/data";
import { toCsv } from "@/core/csv";
import { fullName } from "@/core/format";
import type { Appointment, Clinic, Patient } from "@/core/types";
import { Button, SettingsSection, statusLabel } from "@/components/ui";

// «Tus datos»: el dentista a cargo baja pacientes, citas y atenciones en CSV (se abre en Excel).
// Fechas AAAA-MM-DD y horas HH:MM en la hora de este equipo, para que Excel las ordene.

type Kind = "pacientes" | "citas" | "atenciones";
const KINDS: { id: Kind; label: string; detail: string }[] = [
  { id: "pacientes", label: "Pacientes", detail: "DNI, nombre, celular, correo y antecedentes." },
  { id: "citas", label: "Citas", detail: "Todas, con su estado, servicio y dentista." },
  { id: "atenciones", label: "Atenciones", detail: "Qué se hizo, montos, pagos y saldos." },
];

const pad = (n: number) => String(n).padStart(2, "0");
const day = (iso?: string) => {
  if (!iso) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso; // fecha sin hora (nacimiento): tal cual
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const time = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const SOURCE: Record<Appointment["source"], string> = { web: "La web", bot: "El asistente", panel: "El panel", whatsapp: "WhatsApp" };

export function downloadCsv(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function buildCsv(kind: Kind, clinicId: string): Promise<string> {
  const where = { clinicId };
  const patients = await data.list("patients", where);
  const byId = new Map<string, Patient>(patients.map((p) => [p.id, p]));
  const name = (id: string) => (byId.get(id) ? fullName(byId.get(id)!) : "");
  const dni = (id: string) => byId.get(id)?.dni ?? "";

  if (kind === "pacientes") {
    const rows = [...patients].sort((a, b) => a.lastName.localeCompare(b.lastName, "es") || a.firstName.localeCompare(b.firstName, "es"));
    return toCsv<Patient>([
      { label: "DNI", value: (p) => p.dni },
      { label: "Nombres", value: (p) => p.firstName },
      { label: "Apellidos", value: (p) => p.lastName },
      { label: "Celular", value: (p) => p.phone },
      { label: "Correo", value: (p) => p.email },
      { label: "Fecha de nacimiento", value: (p) => day(p.birthDate) },
      { label: "Alergias", value: (p) => p.allergies },
      { label: "Enfermedades", value: (p) => p.conditions },
      { label: "Medicamentos", value: (p) => p.medications },
      { label: "Notas", value: (p) => p.notes },
      { label: "Registrado", value: (p) => day(p.createdAt) },
    ], rows);
  }

  const dentists = new Map((await data.list("dentists", where)).map((d) => [d.id, d.name]));
  if (kind === "citas") {
    const services = new Map((await data.list("services", where)).map((s) => [s.id, s.name]));
    const rows = (await data.list("appointments", where)).sort((a, b) => a.start.localeCompare(b.start));
    return toCsv<Appointment>([
      { label: "Fecha", value: (a) => day(a.start) },
      { label: "Inicio", value: (a) => time(a.start) },
      { label: "Fin", value: (a) => time(a.end) },
      { label: "Paciente", value: (a) => name(a.patientId) },
      { label: "DNI", value: (a) => dni(a.patientId) },
      { label: "Servicio", value: (a) => services.get(a.serviceId) ?? "" },
      { label: "Dentista", value: (a) => (a.dentistId ? dentists.get(a.dentistId) ?? "" : "") },
      { label: "Estado", value: (a) => statusLabel(a.status) },
      { label: "Reservó por", value: (a) => SOURCE[a.source] ?? a.source },
      { label: "Nota", value: (a) => a.note },
    ], rows);
  }

  const visits = (await data.list("visits", where)).sort((a, b) => a.date.localeCompare(b.date));
  return toCsv([
    { label: "Fecha", value: (v) => day(v.date) },
    { label: "Paciente", value: (v) => name(v.patientId) },
    { label: "DNI", value: (v) => dni(v.patientId) },
    { label: "Qué se hizo", value: (v) => v.title },
    { label: "Atendió", value: (v) => (v.dentistId ? dentists.get(v.dentistId) ?? "" : "") },
    { label: "Monto (S/)", value: (v) => v.amount },
    { label: "Pagado (S/)", value: (v) => v.paid },
    { label: "Saldo (S/)", value: (v) => Math.max(0, v.amount - v.paid) },
    { label: "Notas", value: (v) => v.notes },
  ], visits);
}

export function DataExport({ clinic }: { clinic: Clinic }) {
  const [busy, setBusy] = useState<Kind | null>(null);
  const [error, setError] = useState("");

  async function download(kind: Kind) {
    setBusy(kind);
    setError("");
    try {
      const text = await buildCsv(kind, clinic.id);
      downloadCsv(`godental-${clinic.slug}-${kind}-${day(new Date().toISOString())}.csv`, text);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo preparar el archivo. Revisa tu conexión.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <SettingsSection title="Tus datos" description="Descárgalos en Excel cuando quieras: son de tu consultorio. Guarda una copia de vez en cuando.">
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {KINDS.map((k) => (
          <li key={k.id} className="flex flex-col justify-between gap-4 rounded-2xl border border-line bg-white p-5">
            <div>
              <h3 className="text-[17px] font-bold">{k.label}</h3>
              <p className="mt-1 text-[15px] text-ink-soft">{k.detail}</p>
            </div>
            <Button variant="ghost" onClick={() => download(k.id)} disabled={busy !== null} className="self-start">
              {busy === k.id ? "Preparando…" : "Descargar"}
            </Button>
          </li>
        ))}
      </ul>
      <p className="mt-4 max-w-[64ch] text-[15px] text-ink-soft">Cada archivo es un CSV: ábrelo con Excel o Google Sheets. Tiene datos de salud de tus pacientes; guárdalo en un lugar seguro.</p>
      {error && <p className="mt-3 font-semibold text-caries" role="alert">{error}</p>}
    </SettingsSection>
  );
}
