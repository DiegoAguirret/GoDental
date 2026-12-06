"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { data, useLive } from "@/core/data";
import { canManage } from "@/core/data/adapter";
import { hasFeature } from "@/core/features";
import { cap, soles } from "@/core/format";
import { addMonths, byDentist, byService, canSeeMonth, monthSummary, monthlyCollected, owedTotal, sameYM, ymOf, type YM } from "@/core/reports";
import type { Clinic } from "@/core/types";
import { PageHeader, ProBadge, cx } from "@/components/ui";
import { useNow } from "@/core/useNow";
import { useAccess } from "@/modules/panel/AuthGate";
import { usePanelClinic } from "@/modules/panel/PanelShell";
import { MonthBars } from "@/modules/panel/MonthBars";

// Reportes: cuánto produjo el consultorio en un mes. Solo el dentista a cargo (igual que Configuración).
// Gratis: el mes actual y el anterior. Pro (módulo «reportes»): cualquier mes, 12 meses de cobros,
// por dentista y por servicio. El asistente ve saldos en Pacientes; aquí no entra.

const monthName = (ym: YM, opts: Intl.DateTimeFormatOptions = { month: "long", year: "numeric" }) =>
  new Date(ym.year, ym.month, 1).toLocaleDateString("es-PE", opts);
const shortMonth = (ym: YM) => monthName(ym, { month: "short" }).replace(".", "");
const pct = (x: number) => `${Math.round(x * 100)} %`;

export default function ReportesPage() {
  const clinic = usePanelClinic();
  const access = useAccess();
  if (!canManage(access, clinic.id))
    return (
      <div>
        <h1 className="text-4xl font-bold">Reportes</h1>
        <p className="mt-3 max-w-[60ch] text-[18px]">Los reportes son del dentista a cargo: cuánto se cobró y atendió cada mes. Si necesitas un dato, pídeselo.</p>
        <Link href="/panel" className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-carbon px-4 font-semibold text-white py-2 leading-tight text-center">Ir a la agenda</Link>
      </div>
    );
  return <Reports clinic={clinic} />;
}

function Reports({ clinic }: { clinic: Clinic }) {
  const patients = useLive(() => data.list("patients", { clinicId: clinic.id }), [clinic.id]);
  const appts = useLive(() => data.list("appointments", { clinicId: clinic.id }), [clinic.id]);
  const visits = useLive(() => data.list("visits", { clinicId: clinic.id }), [clinic.id]);
  const dentists = useLive(() => data.list("dentists", { clinicId: clinic.id }), [clinic.id]);
  const services = useLive(() => data.list("services", { clinicId: clinic.id }), [clinic.id]);
  const now = new Date(useNow());
  const pro = hasFeature(clinic, "reportes");
  const [back, setBack] = useState(0); // meses hacia atrás desde el actual
  const thisMonth = ymOf(now);
  const ym = addMonths(thisMonth, -back);
  const canPrev = canSeeMonth(addMonths(ym, -1), now, pro);

  const ready = patients && appts && visits && dentists && services;
  const s = monthSummary({ patients: patients ?? [], appts: appts ?? [], visits: visits ?? [] }, ym);
  const owed = owedTotal(visits ?? []);
  const title = back === 0 ? "Este mes" : back === 1 ? "Mes pasado" : cap(monthName(ym));

  return (
    <div>
      <PageHeader title="Reportes" sub="Cuánto cobró y atendió tu consultorio. Solo lo ves tú, como dentista a cargo.">
        <div className="flex items-center gap-1" role="group" aria-label="Elegir mes">
          <button type="button" onClick={() => setBack(back + 1)} disabled={!canPrev} aria-label="Mes anterior" className="grid h-11 w-11 place-items-center rounded-xl border border-line text-xl hover:bg-ink/5 disabled:cursor-not-allowed disabled:opacity-40">‹</button>
          <span className="min-w-[11rem] text-center font-semibold">{cap(monthName(ym))}</span>
          <button type="button" onClick={() => setBack(back - 1)} disabled={back === 0} aria-label="Mes siguiente" className="grid h-11 w-11 place-items-center rounded-xl border border-line text-xl hover:bg-ink/5 disabled:cursor-not-allowed disabled:opacity-40">›</button>
        </div>
      </PageHeader>
      {!pro && !canPrev && <p className="mt-3 text-[15px] text-ink-soft lg:text-right">Los meses anteriores se ven con el plan Pro.</p>}

      <section className="mt-6" aria-labelledby="resumen">
        <h2 id="resumen" className="text-xl font-bold">{title}</h2>
        <dl className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-4 xl:grid-cols-5">
          <Kpi label="Cobrado" lead>{ready ? soles(s.cobrado) : "…"}</Kpi>
          <Kpi label="Atenciones">{ready ? s.atenciones : "…"}</Kpi>
          <Kpi label="Citas atendidas">{ready ? s.atendidas : "…"}</Kpi>
          <Kpi label="No vinieron" note={ready ? (s.inasistencia === null ? "Inasistencia —" : `Inasistencia ${pct(s.inasistencia)}`) : undefined}>{ready ? s.noVino : "…"}</Kpi>
          <Kpi label="Pacientes nuevos">{ready ? s.nuevos : "…"}</Kpi>
        </dl>
        <p className="mt-3 max-w-[80ch] text-[15px] text-ink-soft">
          «Cobrado» suma lo pagado en las atenciones del mes. GoDental guarda cuánto se pagó en cada atención, no la fecha de cada pago: un saldo que se cobra después suma en el mes de la atención.
        </p>
      </section>

      <div className="mt-8 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        {pro ? (
          <Panel title="Cobrado en los últimos 12 meses" hint="Toca una columna para ver ese mes.">
            <MonthBars
              data={monthlyCollected(visits ?? [], thisMonth).map((m) => ({
                key: `${m.ym.year}-${m.ym.month}`,
                label: shortMonth(m.ym),
                long: cap(monthName(m.ym)),
                value: m.cobrado,
                current: sameYM(m.ym, ym),
              }))}
              format={soles}
              onPick={(key) => {
                const [y, m] = key.split("-").map(Number);
                setBack(thisMonth.year * 12 + thisMonth.month - (y * 12 + m));
              }}
            />
          </Panel>
        ) : (
          <ProOffer />
        )}
        <section className="rounded-2xl border border-line bg-paper p-5" aria-labelledby="por-cobrar">
          <h2 id="por-cobrar" className="text-[15px] font-semibold text-ink-soft">Por cobrar en todo el consultorio</h2>
          <p className={cx("mt-1 font-display text-[32px] font-bold tabular-nums", owed > 0 && "text-caries")}>{ready ? soles(owed) : "…"}</p>
          <p className="mt-1 text-[15px] text-ink-soft">Lo que deben tus pacientes por sus atenciones, de cualquier mes.</p>
          {owed > 0 && (
            <Link href="/panel/seguimiento#con-saldo" className="mt-3 inline-block font-semibold text-carbon hover:underline underline-offset-4">
              Ver quién debe en Seguimiento ›
            </Link>
          )}
        </section>
      </div>

      {pro && ready && (
        <div className="mt-5 grid items-start gap-5 xl:grid-cols-2">
          <Panel title={`Por dentista · ${monthName(ym)}`}>
            <Table
              head={["Dentista", "Atenciones", "Cobrado", "Por cobrar"]}
              rows={byDentist(visits, ym).map((r) => [dentists.find((d) => d.id === r.dentistId)?.name ?? "Sin indicar", r.atenciones, soles(r.cobrado), soles(r.porCobrar)])}
              empty="No hubo atenciones este mes."
            />
          </Panel>
          <Panel title={`Por servicio · ${monthName(ym)}`}>
            <Table
              head={["Servicio", "Citas atendidas"]}
              rows={byService(appts, ym).map((r) => [services.find((x) => x.id === r.serviceId)?.name ?? "Servicio eliminado", r.atendidas])}
              empty="No hubo citas atendidas este mes. Márcalas como «Atendida» en la Agenda."
            />
          </Panel>
        </div>
      )}
    </div>
  );
}

function Kpi({ label, lead, note, children }: { label: string; lead?: boolean; note?: string; children: ReactNode }) {
  return (
    <div className={cx("bg-paper px-5 py-4", lead && "col-span-2 sm:col-span-4 xl:col-span-1")}>
      <dt className="text-[15px] font-semibold text-ink-soft">{label}</dt>
      <dd className={cx("mt-1 tabular-nums", lead ? "font-display text-[34px] font-bold leading-tight" : "text-[26px] leading-tight")}>{children}</dd>
      {note && <dd className="mt-0.5 text-sm text-ink-soft">{note}</dd>}
    </div>
  );
}

function Panel({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-paper p-5" aria-label={title}>
      <h2 className="text-xl font-bold">{cap(title)}</h2>
      {hint && <p className="mt-0.5 text-[15px] text-ink-soft">{hint}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

function Table({ head, rows, empty }: { head: string[]; rows: (string | number)[][]; empty: string }) {
  if (!rows.length) return <p className="rounded-xl bg-enamel px-4 py-3 text-ink-soft">{empty}</p>;
  return (
    <table className="w-full text-left text-[16px]">
      <thead>
        <tr className="border-b border-line text-sm text-ink-soft">
          {head.map((h, i) => (
            <th key={h} className={cx("py-2 font-semibold", i > 0 ? "pl-4 text-right" : "pr-4")}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={String(r[0])} className="border-b border-line last:border-b-0">
            {r.map((c, i) => (
              <td key={i} className={cx("py-2.5", i > 0 ? "pl-4 text-right tabular-nums whitespace-nowrap" : "pr-4")}>{c}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// Sin el módulo Pro: lo que trae, en un solo aviso (no un aviso por cada parte).
function ProOffer() {
  return (
    <section className="rounded-2xl border border-line bg-paper p-5" aria-labelledby="reportes-pro">
      <h2 id="reportes-pro" className="flex items-center gap-2 text-xl font-bold">
        Reportes completos <ProBadge />
      </h2>
      <p className="mt-1 text-[15px] text-ink-soft">Con el plan Pro ves además:</p>
      <ul className="mt-3 space-y-2 text-[16px]">
        <li>· Cualquier mes, no solo este y el anterior.</li>
        <li>· Lo cobrado mes a mes en el último año, en barras.</li>
        <li>· Cuánto atendió, cobró y tiene por cobrar cada dentista.</li>
        <li>· Qué servicios se atendieron más.</li>
      </ul>
      <p className="mt-3 text-[15px] text-ink-soft">Para activarlo, habla con quien administra tu sistema.</p>
    </section>
  );
}
