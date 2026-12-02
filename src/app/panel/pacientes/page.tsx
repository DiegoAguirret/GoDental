"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { data, useLive } from "@/core/data";
import { fmtDate, fullName, isDni, soles } from "@/core/format";
import { Button, Field, Input } from "@/components/ui";
import { usePanelClinic } from "@/modules/panel/PanelShell";

export default function PacientesPage() {
  const clinic = usePanelClinic();
  const router = useRouter();
  const patients = useLive(() => data.list("patients", { clinicId: clinic.id }), [clinic.id]);
  const visits = useLive(() => data.list("visits", { clinicId: clinic.id }), [clinic.id]);
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ dni: "", firstName: "", lastName: "", phone: "" });

  const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const list = (patients ?? []).filter((p) => !q || norm(`${p.firstName} ${p.lastName} ${p.dni}`).includes(norm(q))).sort((a, b) => a.lastName.localeCompare(b.lastName));

  async function create() {
    const p = await data.insert("patients", { clinicId: clinic.id, dni: form.dni, firstName: form.firstName.trim(), lastName: form.lastName.trim(), phone: "51" + form.phone.replace(/\D/g, "") });
    router.push(`/panel/pacientes/${p.id}`);
  }

  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-4xl font-bold">Pacientes</h1>
        <Button onClick={() => setAdding((a) => !a)}>{adding ? "Cancelar" : "Nuevo paciente"}</Button>
      </div>

      {adding && (
        <div className="mt-6 rounded-2xl bg-paper border border-line p-5 grid sm:grid-cols-2 gap-4">
          <Field label="DNI"><Input inputMode="numeric" maxLength={8} value={form.dni} onChange={(e) => setForm({ ...form, dni: e.target.value.replace(/\D/g, "") })} /></Field>
          <Field label="Celular"><Input inputMode="tel" placeholder="9XX XXX XXX" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
          <Field label="Nombres"><Input value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} /></Field>
          <Field label="Apellidos"><Input value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} /></Field>
          <div className="sm:col-span-2">
            <Button disabled={!isDni(form.dni) || !form.firstName || !form.lastName || (patients ?? []).some((p) => p.dni === form.dni)} onClick={create}>Crear y abrir ficha</Button>
            {(patients ?? []).some((p) => p.dni === form.dni) && <span className="ml-3 text-caries font-semibold">Ya existe un paciente con ese DNI.</span>}
          </div>
        </div>
      )}

      <Input className="mt-6" placeholder="Buscar por nombre o DNI" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar paciente" />

      <table className="mt-4 w-full text-left">
        <thead className="text-sm text-ink-soft">
          <tr><th className="py-2 font-semibold">Paciente</th><th className="font-semibold">DNI</th><th className="font-semibold hidden sm:table-cell">Última atención</th><th className="font-semibold text-right">Saldo</th></tr>
        </thead>
        <tbody>
          {list.map((p) => {
            const vs = (visits ?? []).filter((v) => v.patientId === p.id);
            const last = vs.sort((a, b) => b.date.localeCompare(a.date))[0];
            const debt = vs.reduce((s, v) => s + v.amount - v.paid, 0);
            return (
              <tr key={p.id} className="border-t border-line hover:bg-paper">
                <td className="py-3"><Link href={`/panel/pacientes/${p.id}`} className="font-semibold text-lg hover:text-carbon">{fullName(p)}</Link></td>
                <td>{p.dni}</td>
                <td className="hidden sm:table-cell text-ink-soft">{last ? `${fmtDate(last.date, { day: "numeric", month: "short", year: "numeric" })} · ${last.title}` : "Sin atenciones"}</td>
                <td className={debt > 0 ? "text-right font-semibold text-caries" : "text-right text-ink-soft"}>{debt > 0 ? soles(debt) : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {list.length === 0 && <p className="mt-6 text-ink-soft">No hay pacientes con esa búsqueda.</p>}
    </div>
  );
}
