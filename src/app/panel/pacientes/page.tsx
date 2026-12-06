"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { data, useLive } from "@/core/data";
import { fmtDate, fmtTime, fullName, isDni, phoneLabel, soles } from "@/core/format";
import { Button, Field, Input, PageHeader, cx } from "@/components/ui";
import { useNow } from "@/core/useNow";
import { MAX, ValidationError } from "@/core/validate";
import { usePanelClinic } from "@/modules/panel/PanelShell";

type Show = "todos" | "deben";

export default function PacientesPage() {
  const clinic = usePanelClinic();
  const router = useRouter();
  const patients = useLive(() => data.list("patients", { clinicId: clinic.id }), [clinic.id]);
  const visits = useLive(() => data.list("visits", { clinicId: clinic.id }), [clinic.id]);
  const appts = useLive(() => data.list("appointments", { clinicId: clinic.id }), [clinic.id]);
  const now = useNow();
  const [q, setQ] = useState("");
  const [show, setShow] = useState<Show>("todos");
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ dni: "", firstName: "", lastName: "", phone: "" });

  const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const rows = (patients ?? []).map((p) => {
    const vs = (visits ?? []).filter((v) => v.patientId === p.id);
    const last = [...vs].sort((a, b) => b.date.localeCompare(a.date))[0];
    const debt = vs.reduce((s, v) => s + v.amount - v.paid, 0);
    const next = (appts ?? [])
      .filter((a) => a.patientId === p.id && new Date(a.start).getTime() > now && ["reservada", "confirmada", "por_verificar"].includes(a.status))
      .sort((a, b) => a.start.localeCompare(b.start))[0];
    return { p, visits: vs.length, last, debt, next };
  });
  const owing = rows.filter((r) => r.debt > 0);
  const list = (show === "deben" ? owing : rows)
    .filter(({ p }) => !q || norm(`${p.firstName} ${p.lastName} ${p.dni} ${p.phone}`).includes(norm(q)))
    .sort((a, b) => a.p.lastName.localeCompare(b.p.lastName));
  const duplicate = (patients ?? []).some((p) => p.dni === form.dni);

  const [error, setError] = useState<{ field?: string; msg: string } | null>(null);
  const err = (k: string) => (error?.field === k ? error.msg : null);
  async function create() {
    setError(null);
    try {
      const p = await data.insert("patients", { clinicId: clinic.id, dni: form.dni, firstName: form.firstName, lastName: form.lastName, phone: form.phone });
      router.push(`/panel/pacientes/${p.id}`);
    } catch (e) {
      setError({ field: e instanceof ValidationError ? e.field : undefined, msg: e instanceof Error ? e.message : "No se pudo crear." });
    }
  }

  return (
    <div>
      <PageHeader
        title="Pacientes"
        sub={patients ? `${patients.length} ${patients.length === 1 ? "paciente" : "pacientes"}${owing.length ? ` · ${owing.length} con saldo por cobrar` : ""}` : undefined}
      >
        <Button variant={adding ? "ghost" : "primary"} onClick={() => setAdding((a) => !a)}>{adding ? "Cancelar" : "Nuevo paciente"}</Button>
      </PageHeader>

      {adding && (
        <div className="mt-6 rounded-2xl bg-paper border border-line p-5">
          <h2 className="font-bold">Nuevo paciente</h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Field label="DNI" error={err("dni")}><Input kind="digits" maxLength={8} value={form.dni} onChange={(e) => setForm({ ...form, dni: e.target.value })} /></Field>
            <Field label="Nombres" error={err("firstName")}><Input kind="name" autoComplete="off" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} /></Field>
            <Field label="Apellidos" error={err("lastName")}><Input kind="name" autoComplete="off" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} /></Field>
            <Field label="Celular" error={err("phone")}><Input kind="phone" autoComplete="off" placeholder="999 742 152" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button disabled={!isDni(form.dni) || !form.firstName || !form.lastName || duplicate} onClick={create}>Crear y abrir ficha</Button>
            {duplicate && <span className="text-caries font-semibold">Ya existe un paciente con ese DNI.</span>}
            {error && !error.field && <span className="text-caries font-semibold" role="alert">{error.msg}</span>}
          </div>
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Input className="sm:max-w-md" placeholder="Buscar por nombre, DNI o celular" maxLength={MAX.search} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar paciente" />
        <div className="flex gap-2" role="tablist" aria-label="Mostrar">
          {([["todos", "Todos", rows.length], ["deben", "Con saldo", owing.length]] as const).map(([id, label, n]) => (
            <button key={id} role="tab" aria-selected={show === id} onClick={() => setShow(id)} className={cx("inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-[15px] font-semibold py-2 leading-tight text-center", show === id ? "border-ink bg-ink text-white" : "border-line bg-paper hover:border-ink/40")}>
              {label} <span className={cx("tabular-nums", show === id ? "text-white/70" : "text-ink-soft")}>{n}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-paper">
        <table className="w-full text-left">
          <thead className="bg-enamel text-sm text-ink-soft">
            <tr>
              <th className="py-3 pl-5 pr-3 font-semibold">Paciente</th>
              <th className="px-3 font-semibold">DNI</th>
              <th className="hidden px-3 font-semibold md:table-cell">Celular</th>
              <th className="hidden px-3 font-semibold lg:table-cell">Última atención</th>
              <th className="hidden px-3 font-semibold lg:table-cell">Próxima cita</th>
              <th className="hidden px-3 text-right font-semibold xl:table-cell">Atenciones</th>
              <th className="py-3 pl-3 pr-5 text-right font-semibold">Saldo</th>
            </tr>
          </thead>
          <tbody>
            {list.map(({ p, visits: n, last, debt, next }) => (
              <tr key={p.id} className="border-t border-line hover:bg-enamel/60">
                <td className="py-3 pl-5 pr-3"><Link href={`/panel/pacientes/${p.id}`} className="font-semibold text-lg hover:text-carbon">{fullName(p)}</Link></td>
                <td className="px-3 tabular-nums">{p.dni}</td>
                <td className="hidden px-3 tabular-nums md:table-cell">{phoneLabel(p.phone)}</td>
                <td className="hidden px-3 text-ink-soft lg:table-cell">{last ? `${fmtDate(last.date, { day: "numeric", month: "short", year: "numeric" })} · ${last.title}` : "Sin atenciones"}</td>
                <td className="hidden px-3 lg:table-cell">{next ? <span className="tabular-nums">{fmtDate(next.start, { weekday: "short", day: "numeric", month: "short" })}, {fmtTime(next.start)}</span> : <span className="text-ink-soft">—</span>}</td>
                <td className="hidden px-3 text-right tabular-nums xl:table-cell">{n}</td>
                <td className={cx("py-3 pl-3 pr-5 text-right tabular-nums", debt > 0 ? "font-semibold text-caries" : "text-ink-soft")}>{debt > 0 ? soles(debt) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {patients && list.length === 0 && (
          <p className="border-t border-line px-5 py-8 text-center text-ink-soft">
            {q ? "No hay pacientes con esa búsqueda." : show === "deben" ? "Nadie tiene saldo por cobrar." : "Todavía no hay pacientes. Llegan solos cuando reservan en tu página, o créalos con «Nuevo paciente»."}
          </p>
        )}
      </div>
    </div>
  );
}
