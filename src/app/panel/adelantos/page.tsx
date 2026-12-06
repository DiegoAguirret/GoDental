"use client";

import { useState } from "react";
import { data, useLive } from "@/core/data";
import { fmtDate, fmtTime, fullName, soles, waLink } from "@/core/format";
import { depositFollowUpMessage } from "@/modules/messaging/whatsapp";
import { Button, PageHeader, cx } from "@/components/ui";
import { useNow } from "@/core/useNow";
import { StoredImage } from "@/components/StoredImage";
import { usePanelClinic } from "@/modules/panel/PanelShell";
import { reviewDeposit } from "@/modules/booking/service";
import { methodLabel } from "@/core/payment";

export default function AdelantosPage() {
  const clinic = usePanelClinic();
  const deposits = useLive(() => data.list("deposits", { clinicId: clinic.id }), [clinic.id]);
  const appts = useLive(() => data.list("appointments", { clinicId: clinic.id }), [clinic.id]);
  const patients = useLive(() => data.list("patients", { clinicId: clinic.id }), [clinic.id]);
  const services = useLive(() => data.list("services", { clinicId: clinic.id }), [clinic.id]);
  const [zoom, setZoom] = useState<string | null>(null);
  const now = useNow();

  const pending = (deposits ?? []).filter((d) => d.status === "pendiente").sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const done = (deposits ?? []).filter((d) => d.status !== "pendiente").sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 10);
  const total = pending.reduce((s, d) => s + d.amount, 0);
  const pt = (id: string) => patients?.find((x) => x.id === id);

  return (
    <div>
      <PageHeader
        title="Adelantos por verificar"
        sub={pending.length ? `${pending.length} por revisar · ${soles(total)} en total. El más antiguo va primero.` : "Aquí llegan los pagos por Yape, Plin o transferencia que hacen los pacientes al reservar."}
      />

      <div className="mt-8 grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_384px]">
        <section className="min-w-0" aria-label="Por revisar">
          <ul className="space-y-4">
            {pending.map((d) => {
              const a = appts?.find((x) => x.id === d.appointmentId);
              const p = pt(d.patientId);
              const sv = services?.find((x) => x.id === a?.serviceId);
              const mins = a?.holdUntil ? Math.round((new Date(a.holdUntil).getTime() - now) / 60000) : null;
              return (
                <li key={d.id} className="rounded-2xl bg-paper border border-line p-5 grid sm:grid-cols-[150px_1fr] gap-5">
                  <button onClick={() => setZoom(d.screenshotUrl)} className="rounded-xl overflow-hidden border border-line h-52 bg-enamel" aria-label="Ver captura en grande">
                    <StoredImage src={d.screenshotUrl} alt="Captura del pago" className="h-full w-full object-cover object-top" />
                  </button>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                      <p className="font-display text-3xl font-bold tabular-nums">{soles(d.amount)} <span className="text-base font-normal text-ink-soft">por {methodLabel(d.method)}</span></p>
                      <p className="text-lg">Operación <b className="tracking-wide tabular-nums">{d.operationNumber}</b></p>
                    </div>
                    <p className="mt-2">{p && fullName(p)} · DNI {p?.dni}</p>
                    {a && <p className="text-ink-soft">{sv?.name} · {fmtDate(a.start)}, {fmtTime(a.start)}</p>}
                    {mins !== null && <p className={cx("mt-2 text-sm font-semibold", mins < 30 ? "text-caries" : "text-wait")}>{mins > 0 ? `El horario se libera en ${mins} min si no lo apruebas` : "El plazo venció: el horario ya está libre"}</p>}
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button onClick={() => reviewDeposit(d.id, true)}>Pago recibido: confirmar cita</Button>
                      <Button variant="danger" onClick={() => reviewDeposit(d.id, false)}>No llegó: rechazar</Button>
                      {p && <a className="min-h-11 px-4 rounded-xl border border-line font-semibold grid place-items-center hover:bg-ink/5 py-2 leading-tight text-center" target="_blank" rel="noreferrer" href={waLink(p.phone, depositFollowUpMessage({ firstName: p.firstName, clinicName: clinic.name, amount: d.amount, method: d.method, operation: d.operationNumber }))}>Escribir al paciente</a>}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          {deposits && pending.length === 0 && <p className="rounded-2xl bg-ok-soft text-ok px-5 py-4 font-semibold">No hay adelantos pendientes.</p>}
        </section>

        <aside className="grid gap-5 md:grid-cols-2 xl:grid-cols-1">
          <section className="rounded-2xl border border-line bg-paper p-5" aria-labelledby="como-verificar">
            <h2 id="como-verificar" className="font-bold">Cómo verificar un pago</h2>
            <ol className="mt-3 space-y-3 text-[15px]">
              {["Abre tu app de Yape o Plin, o la de tu banco si fue una transferencia.", "Busca el pago con ese número de operación y revisa que el monto sea el mismo.", "Si llegó, confirma la cita. Si no, recházalo y el horario vuelve a quedar libre."].map((t, i) => (
                <li key={i} className="flex gap-3">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-carbon-soft text-sm font-bold text-carbon tabular-nums">{i + 1}</span>
                  <span>{t}</span>
                </li>
              ))}
            </ol>
            <p className="mt-4 border-t border-line pt-3 text-sm text-ink-soft">Una captura se puede editar: tu app es la prueba.</p>
          </section>

          <section className="rounded-2xl border border-line bg-paper p-5" aria-labelledby="revisados">
            <h2 id="revisados" className="font-bold">Revisados</h2>
            {done.length === 0 ? (
              <p className="mt-2 text-[15px] text-ink-soft">Todavía no revisaste ningún adelanto.</p>
            ) : (
              <ul className="mt-2 divide-y divide-line">
                {done.map((d) => {
                  const p = pt(d.patientId);
                  return (
                    <li key={d.id} className="flex items-start justify-between gap-3 py-2.5 text-[15px]">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{p ? fullName(p) : "Paciente"}</p>
                        <p className="text-sm text-ink-soft tabular-nums">{fmtDate(d.createdAt, { day: "numeric", month: "short" })} · Op. {d.operationNumber}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-semibold tabular-nums">{soles(d.amount)}</p>
                        <p className={cx("text-sm font-semibold", d.status === "aprobado" ? "text-ok" : "text-caries")}>{d.status === "aprobado" ? "Aprobado" : "Rechazado"}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </aside>
      </div>

      {zoom && (
        <div className="fixed inset-0 z-50 bg-ink/70 grid place-items-center p-6" onClick={() => setZoom(null)} role="dialog" aria-label="Captura del pago">
          <StoredImage src={zoom} alt="Captura del pago en grande" className="max-h-[90vh] rounded-2xl" />
        </div>
      )}
    </div>
  );
}
