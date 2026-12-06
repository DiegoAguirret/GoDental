"use client";

import Link from "next/link";
import { useState } from "react";
import { data, useLive } from "@/core/data";
import { fmtDate, fullName, soles, waLink } from "@/core/format";
import { birthdaysSoon, contactedLast, contactedRecently, controlDue, missedNotBack, withBalance } from "@/core/followup";
import type { Patient } from "@/core/types";
import { PageHeader, cx } from "@/components/ui";
import { useNow } from "@/core/useNow";
import { usePanelClinic } from "@/modules/panel/PanelShell";
import { balanceMessage, birthdayMessage, controlMessage, missedMessage } from "@/modules/messaging/whatsapp";

// Seguimiento: a quién escribirle hoy. Cada persona con su motivo y el WhatsApp listo.
// Al escribirle se guarda la fecha; quien recibió mensaje en los últimos 30 días baja al final de la lista.
// Sale de la lista sola cuando reserva (control, faltas) o paga (saldo).

type Row = { patient: Patient; reason: string; message: string };
type Section = { id: string; title: string; hint: string; rows: Row[] };

const short = (iso: string) => fmtDate(iso, { day: "numeric", month: "short" });

export default function SeguimientoPage() {
  const clinic = usePanelClinic();
  const patients = useLive(() => data.list("patients", { clinicId: clinic.id }), [clinic.id]);
  const visits = useLive(() => data.list("visits", { clinicId: clinic.id }), [clinic.id]);
  const appts = useLive(() => data.list("appointments", { clinicId: clinic.id }), [clinic.id]);
  const now = new Date(useNow());
  const [failed, setFailed] = useState<string | null>(null);

  async function contacted(p: Patient) {
    setFailed(null);
    try {
      await data.update("patients", p.id, { lastContactedAt: new Date().toISOString() });
    } catch {
      setFailed(p.id);
    }
  }

  const ready = patients && visits && appts;
  const ps = patients ?? [], vs = visits ?? [], ap = appts ?? [];
  const sections: Section[] = [
    {
      id: "control",
      title: "Les toca control",
      hint: "Su última visita fue hace 6 meses o más y no tienen cita.",
      rows: contactedLast(controlDue(ps, ap, vs, now), now).map((r) => ({
        patient: r.patient,
        reason: `Última visita: ${short(r.last)} · hace ${r.months} meses`,
        message: controlMessage({ firstName: r.patient.firstName, clinic, months: r.months }),
      })),
    },
    {
      id: "faltaron",
      title: "Faltaron y no volvieron",
      hint: "Marcados «No vino» en los últimos 90 días y sin cita después.",
      rows: contactedLast(missedNotBack(ps, ap, vs, now), now).map((r) => ({
        patient: r.patient,
        reason: `Faltó el ${short(r.missedAt)}`,
        message: missedMessage({ firstName: r.patient.firstName, clinic }),
      })),
    },
    {
      id: "cumpleanos",
      title: "Cumpleaños",
      hint: "Hoy y los próximos 7 días.",
      rows: contactedLast(birthdaysSoon(ps, now), now).map((r) => ({
        patient: r.patient,
        reason:
          r.inDays === 0
            ? `Hoy cumple ${r.age} 🎂`
            : r.inDays === 1
              ? `Mañana cumple ${r.age}`
              : `Cumple ${r.age} el ${fmtDate(r.date.toISOString(), { weekday: "long", day: "numeric", month: "short" }).toLowerCase()}`,
        message: birthdayMessage({ firstName: r.patient.firstName, clinicName: clinic.name }),
      })),
    },
    {
      id: "con-saldo",
      title: "Con saldo",
      hint: "Deben algo de sus atenciones.",
      rows: contactedLast(withBalance(ps, vs), now).map((r) => ({
        patient: r.patient,
        reason: `Debe ${soles(r.debt)}`,
        message: balanceMessage({ firstName: r.patient.firstName, clinicName: clinic.name, debt: r.debt }),
      })),
    },
  ];
  const pending = new Set(sections.flatMap((s) => s.rows.filter((r) => !contactedRecently(r.patient, now)).map((r) => r.patient.id))).size;

  return (
    <div>
      <PageHeader
        title="Seguimiento"
        sub={ready ? (pending ? `${pending} ${pending === 1 ? "paciente" : "pacientes"} por escribir` : "Todo al día: no hay nadie por escribir.") : undefined}
      />

      <nav className="-mx-1 mt-6 flex gap-2 overflow-x-auto px-1 pb-1" aria-label="Ir a la lista">
        {sections.map((s) => (
          <a key={s.id} href={`#${s.id}`} className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border border-line bg-paper px-4 text-[15px] font-semibold hover:border-ink/40 py-2 leading-tight text-center">
            {s.title} <span className="tabular-nums text-ink-soft">{s.rows.length}</span>
          </a>
        ))}
      </nav>

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-2">
        {sections.map((s) => (
          <section key={s.id} id={s.id} className="scroll-mt-8 rounded-2xl border border-line bg-paper p-5" aria-labelledby={`${s.id}-titulo`}>
            <h2 id={`${s.id}-titulo`} className="flex items-baseline gap-2 text-xl font-bold">
              {s.title} <span className="text-base font-semibold tabular-nums text-ink-soft">{s.rows.length}</span>
            </h2>
            <p className="mt-0.5 text-[15px] text-ink-soft">{s.hint}</p>
            {ready && s.rows.length === 0 && <p className="mt-4 rounded-xl bg-enamel px-4 py-3 text-ink-soft">Nadie por ahora.</p>}
            <ul className="mt-3 divide-y divide-line">
              {s.rows.map(({ patient: p, reason, message }) => {
                const recent = contactedRecently(p, now);
                return (
                  <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                    <span className="min-w-[12rem] flex-1">
                      <Link href={`/panel/pacientes/${p.id}`} className={cx("block text-[17px] font-semibold hover:text-carbon", recent && "text-ink-soft")}>{fullName(p)}</Link>
                      <span className="block text-[15px] text-ink-soft">
                        {reason}
                        {recent && p.lastContactedAt && ` · Le escribiste el ${short(p.lastContactedAt)}`}
                      </span>
                      {failed === p.id && <span role="alert" className="mt-1 block text-sm font-semibold text-caries">No se pudo guardar que le escribiste. Revisa tu conexión.</span>}
                    </span>
                    <a
                      href={waLink(p.phone, message)}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => contacted(p)}
                      className={cx("grid min-h-10 shrink-0 place-items-center rounded-xl px-4 text-sm font-semibold py-2 leading-tight text-center", recent ? "border border-line text-ink hover:bg-ink/5" : "bg-wa text-white hover:bg-wa-deep")}
                      aria-label={`${recent ? "Escribir otra vez" : "Escribir por WhatsApp"} a ${fullName(p)}`}
                    >
                      {recent ? "Escribir otra vez" : "Escribir por WhatsApp"}
                    </a>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
