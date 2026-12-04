"use client";

import { useState } from "react";
import { data, useLive } from "@/core/data";
import { fmtDate, fmtTime, fullName, soles, waLink } from "@/core/format";
import { depositFollowUpMessage } from "@/modules/messaging/whatsapp";
import { Button, cx } from "@/components/ui";
import { useNow } from "@/core/useNow";
import { StoredImage } from "@/components/StoredImage";
import { usePanelClinic } from "@/modules/panel/PanelShell";
import { reviewDeposit } from "@/modules/booking/service";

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

  return (
    <div className="max-w-4xl">
      <h1 className="text-4xl font-bold">Adelantos por verificar</h1>
      <p className="mt-2 text-ink-soft max-w-[62ch]">Antes de aprobar, abre tu app de Yape o Plin y confirma que el pago llegó con ese monto y ese número de operación. Una captura se puede editar: tu app es la prueba.</p>

      <ul className="mt-8 space-y-4">
        {pending.map((d) => {
          const a = appts?.find((x) => x.id === d.appointmentId);
          const pt = patients?.find((x) => x.id === d.patientId);
          const sv = services?.find((x) => x.id === a?.serviceId);
          const mins = a?.holdUntil ? Math.round((new Date(a.holdUntil).getTime() - now) / 60000) : null;
          return (
            <li key={d.id} className="rounded-2xl bg-paper border border-line p-5 grid sm:grid-cols-[120px_1fr] gap-5">
              <button onClick={() => setZoom(d.screenshotUrl)} className="rounded-xl overflow-hidden border border-line h-44 bg-enamel" aria-label="Ver captura en grande">
                <StoredImage src={d.screenshotUrl} alt="Captura del pago" className="h-full w-full object-cover object-top" />
              </button>
              <div>
                <p className="font-display text-3xl font-bold">{soles(d.amount)} <span className="text-base font-normal text-ink-soft capitalize">por {d.method}</span></p>
                <p className="mt-1 text-lg">Operación <b className="tracking-wide">{d.operationNumber}</b></p>
                <p className="mt-2">{pt && fullName(pt)} · DNI {pt?.dni}</p>
                {a && <p className="text-ink-soft">{sv?.name} · {fmtDate(a.start)}, {fmtTime(a.start)}</p>}
                {mins !== null && <p className={cx("mt-2 text-sm font-semibold", mins < 30 ? "text-caries" : "text-wait")}>{mins > 0 ? `El horario se libera en ${mins} min si no lo apruebas` : "El plazo venció: el horario ya está libre"}</p>}
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button onClick={() => reviewDeposit(d.id, true)}>Pago recibido: confirmar cita</Button>
                  <Button variant="danger" onClick={() => reviewDeposit(d.id, false)}>No llegó: rechazar</Button>
                  {pt && <a className="h-11 px-4 rounded-xl border border-line font-semibold grid place-items-center hover:bg-ink/5" target="_blank" rel="noreferrer" href={waLink(pt.phone, depositFollowUpMessage({ firstName: pt.firstName, clinicName: clinic.name, amount: d.amount, method: d.method, operation: d.operationNumber }))}>Escribir al paciente</a>}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {pending.length === 0 && <p className="mt-8 rounded-2xl bg-ok-soft text-ok px-5 py-4 font-semibold">No hay adelantos pendientes.</p>}

      {done.length > 0 && (
        <>
          <h2 className="mt-12 text-2xl font-bold">Revisados</h2>
          <table className="mt-4 w-full text-left">
            <thead className="text-sm text-ink-soft"><tr><th className="py-2">Fecha</th><th>Paciente</th><th>Operación</th><th>Monto</th><th>Estado</th></tr></thead>
            <tbody>
              {done.map((d) => (
                <tr key={d.id} className="border-t border-line">
                  <td className="py-2.5">{fmtDate(d.createdAt, { day: "numeric", month: "short" })}</td>
                  <td>{(() => { const pt = patients?.find((x) => x.id === d.patientId); return pt ? fullName(pt) : ""; })()}</td>
                  <td>{d.operationNumber}</td>
                  <td>{soles(d.amount)}</td>
                  <td className={d.status === "aprobado" ? "text-ok font-semibold" : "text-caries font-semibold"}>{d.status === "aprobado" ? "Aprobado" : "Rechazado"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {zoom && (
        <div className="fixed inset-0 z-50 bg-ink/70 grid place-items-center p-6" onClick={() => setZoom(null)} role="dialog" aria-label="Captura del pago">
          <StoredImage src={zoom} alt="Captura del pago en grande" className="max-h-[90vh] rounded-2xl" />
        </div>
      )}
    </div>
  );
}
