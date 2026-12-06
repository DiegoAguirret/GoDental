"use client";

import { useState } from "react";
import { cap, fmtDate, fmtTime, fullName, waLink } from "@/core/format";
import { dueTomorrow } from "@/core/followup";
import type { Appointment, Clinic, Dentist, Patient, Service } from "@/core/types";
import { reminderMessage } from "@/modules/messaging/whatsapp";
import { Button, cx } from "@/components/ui";

// «Recordar a los de mañana»: todas las citas reservadas de mañana en una lista, cada una con su WhatsApp.
// WhatsApp no deja enviar a varios de golpe sin su API de pago: es un toque por paciente.
// Las marcas «Enviado» se guardan en este navegador por fecha, así siguen al volver de WhatsApp.

const pad = (n: number) => String(n).padStart(2, "0");
const keyFor = (d: Date) => `godental:recordados:${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function readSent(key: string): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function RemindTomorrow({
  clinic,
  appts,
  patient,
  service,
  dentist,
}: {
  clinic: Pick<Clinic, "name" | "address" | "district">;
  appts: Appointment[];
  patient: (id: string) => Patient | undefined;
  service: (id: string) => Service | undefined;
  dentist: (id?: string) => Dentist | undefined;
}) {
  const now = new Date();
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const key = keyFor(tomorrow);
  const due = dueTomorrow(appts, now);
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState<string[]>(() => readSent(key));

  if (!due.length) return null;
  const done = due.filter((a) => sent.includes(a.id)).length;
  const all = done === due.length;

  function mark(id: string) {
    if (sent.includes(id)) return;
    const next = [...sent, id];
    setSent(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* sin espacio: la marca queda solo en esta pantalla */
    }
  }

  if (!open)
    return (
      <div className={cx("mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4", all ? "bg-ok-soft" : "bg-carbon-soft")}>
        <p className={cx("font-semibold", all ? "text-ok" : "text-carbon")}>
          {all
            ? `Ya enviaste ${due.length === 1 ? "el recordatorio" : `los ${due.length} recordatorios`} de mañana ✓`
            : `Mañana ${due.length === 1 ? "hay 1 cita reservada" : `hay ${due.length} citas reservadas`} por recordar${done ? ` · ${done} enviados` : ""}`}
        </p>
        <Button size="sm" variant={all ? "ghost" : "primary"} onClick={() => setOpen(true)}>
          {all ? "Ver la lista" : "Recordar a los de mañana"}
        </Button>
      </div>
    );

  return (
    <section className="mb-5 rounded-2xl border border-line bg-paper p-5" aria-labelledby="recordar-titulo">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="recordar-titulo" className="text-xl font-bold">Recordar a los de mañana</h2>
          <p className="mt-0.5 text-ink-soft">
            {cap(fmtDate(tomorrow.toISOString()))} · <b className="text-ink tabular-nums">{done} de {due.length}</b> enviados
          </p>
        </div>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cerrar</Button>
      </div>
      <ol className="mt-4 divide-y divide-line">
        {due.map((a) => {
          const pt = patient(a.patientId);
          const sv = service(a.serviceId);
          const dr = dentist(a.dentistId);
          const ok = sent.includes(a.id);
          const href = pt ? waLink(pt.phone, reminderMessage({ firstName: pt.firstName, clinic, service: sv?.name, dentist: dr?.name, start: a.start, isToday: false })) : undefined;
          return (
            <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <span className="w-14 font-display text-xl font-bold tabular-nums">{fmtTime(a.start)}</span>
              <span className="min-w-[10rem] flex-1">
                <span className="block font-semibold">{pt ? fullName(pt) : "Paciente"}</span>
                <span className="block text-[15px] text-ink-soft">{[sv?.name, dr?.name].filter(Boolean).join(" · ")}</span>
              </span>
              {href && (
                <a
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => mark(a.id)}
                  className={cx("grid min-h-10 place-items-center rounded-xl px-4 text-sm font-semibold py-2 leading-tight text-center", ok ? "bg-ok-soft text-ok" : "bg-wa text-white hover:bg-wa-deep")}
                  aria-label={`${ok ? "Enviado ✓: enviar otra vez" : "Enviar por WhatsApp"} el recordatorio a ${pt ? fullName(pt) : "este paciente"}`}
                >
                  {ok ? "Enviado ✓" : "Enviar por WhatsApp"}
                </a>
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-[15px] text-ink-soft">WhatsApp no deja enviar a todos de golpe: es un toque por paciente. Las citas que ya confirmaron no aparecen.</p>
    </section>
  );
}
