"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { data, useLive } from "@/core/data";
import { fmtDate, fmtTime, fullName, sameDay, waLink } from "@/core/format";
import type { Appointment } from "@/core/types";
import { Button, StatusPill, cx } from "@/components/ui";
import { usePanelClinic } from "@/modules/panel/PanelShell";
import { appointmentsApi } from "@/modules/scheduling/service";

export default function AgendaPage() {
  const clinic = usePanelClinic();
  const [day, setDay] = useState(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const appts = useLive(() => data.list("appointments", { clinicId: clinic.id }), [clinic.id]);
  const patients = useLive(() => data.list("patients", { clinicId: clinic.id }), [clinic.id]);
  const services = useLive(() => data.list("services", { clinicId: clinic.id }), [clinic.id]);

  const list = useMemo(() => (appts ?? []).filter((a) => sameDay(new Date(a.start), day) && a.status !== "cancelada").sort((a, b) => a.start.localeCompare(b.start)), [appts, day]);
  const p = (id: string) => patients?.find((x) => x.id === id);
  const s = (id: string) => services?.find((x) => x.id === id);

  const move = (n: number) => setDay((d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
  const isToday = sameDay(day, new Date());

  function reminder(a: Appointment) {
    const pt = p(a.patientId);
    if (!pt) return "#";
    const when = `${isToday ? "hoy" : fmtDate(a.start).toLowerCase()} a las ${fmtTime(a.start)}`;
    return waLink(pt.phone, `Hola ${pt.firstName}, te recordamos tu cita de ${s(a.serviceId)?.name ?? "control"} ${when} en ${clinic.name} (${clinic.address}). Responde SÍ para confirmar o escríbenos si necesitas cambiarla.`);
  }

  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-bold">{isToday ? "Hoy" : fmtDate(day.toISOString(), { weekday: "long" })}</h1>
          <p className="text-ink-soft">{fmtDate(day.toISOString(), { day: "numeric", month: "long", year: "numeric" })} · {list.length} citas</p>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => move(-1)} aria-label="Día anterior">‹</Button>
          {!isToday && <Button variant="ghost" onClick={() => { const d = new Date(); d.setHours(0, 0, 0, 0); setDay(d); }}>Hoy</Button>}
          <Button variant="ghost" onClick={() => move(1)} aria-label="Día siguiente">›</Button>
        </div>
      </div>

      <ol className="mt-8 space-y-3">
        {list.map((a) => {
          const pt = p(a.patientId);
          const past = new Date(a.end) < new Date();
          return (
            <li key={a.id} className={cx("rounded-2xl bg-paper border border-line p-4 sm:p-5 grid sm:grid-cols-[88px_1fr_auto] gap-3 items-start", a.status === "atendida" && "opacity-70")}>
              <div>
                <p className="font-display text-2xl font-bold">{fmtTime(a.start)}</p>
                <p className="text-sm text-ink-soft">{fmtTime(a.end)}</p>
              </div>
              <div>
                <p className="text-lg font-bold">
                  {pt ? <Link href={`/panel/pacientes/${pt.id}`} className="hover:text-carbon">{fullName(pt)}</Link> : "Paciente"}
                </p>
                <p className="text-ink-soft">{s(a.serviceId)?.name}{a.note && ` · ${a.note}`}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <StatusPill status={a.status} />
                  <span className="text-sm text-ink-soft">Reservó por {a.source === "bot" ? "el asistente" : a.source === "panel" ? "el panel" : "la web"}</span>
                </div>
              </div>
              <div className="flex flex-wrap sm:flex-col gap-2 sm:items-end">
                {a.status === "por_verificar" && <Link href="/panel/adelantos" className="h-9 px-3 rounded-lg bg-wait-soft text-wait font-semibold text-sm grid place-items-center">Revisar adelanto</Link>}
                {a.status === "reservada" && !past && (
                  <>
                    <a href={reminder(a)} target="_blank" rel="noreferrer" className="h-9 px-3 rounded-lg bg-[#1f9d55] text-white font-semibold text-sm grid place-items-center">Enviar recordatorio</a>
                    <Button size="sm" variant="soft" onClick={() => appointmentsApi.setStatus(a.id, "confirmada")}>Marcar confirmada</Button>
                  </>
                )}
                {["reservada", "confirmada"].includes(a.status) && (
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => appointmentsApi.setStatus(a.id, "atendida")}>Atendida</Button>
                    <Button size="sm" variant="danger" onClick={() => appointmentsApi.setStatus(a.id, "no_vino")}>No vino</Button>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {list.length === 0 && (
        <div className="mt-8 rounded-2xl border-2 border-dashed border-line p-8 text-center">
          <p className="text-lg font-semibold">Sin citas este día.</p>
          <p className="text-ink-soft mt-1">Comparte tu página para que te reserven: <a className="text-carbon font-semibold" href={`/c/${clinic.slug}`} target="_blank">/c/{clinic.slug}</a></p>
        </div>
      )}
    </div>
  );
}
