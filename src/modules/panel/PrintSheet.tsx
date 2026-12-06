"use client";

import Link from "next/link";
import { use, useEffect, useRef, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { data, useLive } from "@/core/data";
import { clinicAddress, fmtDate, fullName, phoneLabel, soles } from "@/core/format";
import type { Clinic, Patient } from "@/core/types";
import { Button } from "@/components/ui";
import { ClinicLogo } from "@/components/ClinicLogo";
import { budgetFromChart, budgetTotal, chartFromKey } from "@/modules/clinical/budget";
import { usePanelClinic } from "./PanelShell";

// Papeles para imprimir o guardar en PDF, con el logo del consultorio:
//   ?doc=presupuesto&piezas=11c.16c  — lo que estaba en pantalla en el odontograma (sin piezas: la última atención)
//   ?doc=constancia&visita=<id>      — lo pagado en una atención. No es un comprobante SUNAT.
// Al abrir se muestra el diálogo de imprimir una vez, cuando ya cargaron el logo y las letras.

const LONG: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" };

export function PrintSheet({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const q = useSearchParams();
  const clinic = usePanelClinic();
  const patient = useLive(() => data.get("patients", id), [id]);
  const visits = useLive(() => data.list("visits", { clinicId: clinic.id, patientId: id }), [id, clinic.id]);
  const services = useLive(() => data.list("services", { clinicId: clinic.id }), [clinic.id]);
  const dentists = useLive(() => data.list("dentists", { clinicId: clinic.id }), [clinic.id]);
  const sheet = useRef<HTMLDivElement>(null);

  const loading = patient === undefined || !visits || !services || !dentists;
  const found = !loading && !!patient && patient.clinicId === clinic.id;
  const doc = q.get("doc") === "constancia" ? "constancia" : "presupuesto";

  let body: ReactNode = null;
  let title = "";
  if (found) {
    if (doc === "presupuesto") {
      const last = [...visits].sort((a, b) => b.date.localeCompare(a.date))[0];
      const key = q.get("piezas");
      const lines = budgetFromChart(key !== null ? chartFromKey(key) : (last?.chart ?? {}), services);
      title = "Presupuesto";
      if (lines.length) body = <Budget lines={lines} />;
    } else {
      const visit = visits.find((v) => v.id === q.get("visita"));
      title = "Constancia de pago";
      if (visit) {
        const dentist = dentists.find((d) => d.id === visit.dentistId);
        body = <Receipt title={visit.title} date={visit.date} dentist={dentist?.name} amount={visit.amount} paid={visit.paid} />;
      }
    }
  }
  // El nombre del PDF sale del título de la pestaña al imprimir: «Presupuesto - Rosa Mendoza Huamán».
  const docName = found && body ? `${title} - ${fullName(patient)}` : "";
  const print = () => printAs(docName);
  useAutoPrint(docName, sheet);

  if (loading) return <p className="text-ink-soft">Cargando…</p>;
  const back = (
    <Link href={found ? `/panel/pacientes/${id}` : "/panel/pacientes"} className="text-ink-soft hover:text-ink">
      ‹ {found ? "Volver a la ficha" : "Pacientes"}
    </Link>
  );
  if (!found) return <Missing back={back}>No encontramos este paciente.</Missing>;
  if (!body)
    return (
      <Missing back={back}>
        {doc === "presupuesto" ? "No hay nada marcado por tratar en el odontograma. Marca caries o extracciones y vuelve a abrir el presupuesto." : "No encontramos esa atención."}
      </Missing>
    );

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        {back}
        <Button onClick={print}>Imprimir o guardar PDF</Button>
      </div>
      <p className="mt-2 text-[15px] text-ink-soft print:hidden">En el diálogo de imprimir, elige «Guardar como PDF» para enviarlo o archivarlo.</p>
      <div ref={sheet} className="mt-6 w-full max-w-[210mm] rounded-2xl border border-line bg-paper p-[clamp(20px,5vw,56px)] print:mt-0 print:max-w-none print:rounded-none print:border-0 print:p-0">
        <Letterhead clinic={clinic} />
        <div className="mt-10 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h1 className="text-3xl font-bold">{title}</h1>
          <p className="text-ink-soft">{fmtDate(new Date().toISOString(), LONG)}</p>
        </div>
        <PatientLine patient={patient} />
        {body}
      </div>
    </div>
  );
}

// Next pone su propio título al navegar: se cambia justo antes de imprimir y se devuelve al terminar.
function printAs(name: string) {
  const before = document.title;
  document.title = name;
  window.addEventListener("afterprint", () => (document.title = before), { once: true });
  window.print();
}

// Imprime una vez por papel, cuando la hoja está lista: espera las letras y que cada imagen cargue (o falle).
function useAutoPrint(name: string, sheet: React.RefObject<HTMLDivElement | null>) {
  const printed = useRef("");
  useEffect(() => {
    if (!name || printed.current === name) return;
    let cancelled = false;
    (async () => {
      await document.fonts.ready;
      const imgs = Array.from(sheet.current?.querySelectorAll("img") ?? []);
      await Promise.all(
        imgs.map((img) =>
          img.complete
            ? null
            : new Promise((done) => {
                img.addEventListener("load", done, { once: true });
                img.addEventListener("error", done, { once: true });
              }),
        ),
      );
      if (cancelled || printed.current === name) return;
      printed.current = name;
      printAs(name);
    })();
    return () => {
      cancelled = true;
    };
  }, [name, sheet]);
}

function Missing({ back, children }: { back: ReactNode; children: ReactNode }) {
  return (
    <div>
      {back}
      <p className="mt-4 max-w-[60ch] text-[18px]">{children}</p>
    </div>
  );
}

function Letterhead({ clinic }: { clinic: Clinic }) {
  const address = clinicAddress(clinic);
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border-b-2 border-ink pb-5">
      <ClinicLogo clinic={clinic} size={56} className="text-2xl" />
      <div className="text-[15px] leading-relaxed sm:text-right">
        {address && <p>{address}</p>}
        {clinic.whatsappClinic && <p>Celular y WhatsApp: {phoneLabel(clinic.whatsappClinic)}</p>}
      </div>
    </header>
  );
}

function PatientLine({ patient }: { patient: Patient }) {
  return (
    <p className="mt-3 text-[17px]">
      Paciente: <b>{fullName(patient)}</b> · DNI {patient.dni}
    </p>
  );
}

function Budget({ lines }: { lines: ReturnType<typeof budgetFromChart> }) {
  const approx = lines.some((l) => l.from);
  return (
    <>
      <table className="mt-8 w-full text-left text-[16px]">
        <thead>
          <tr className="border-b-2 border-line text-sm text-ink-soft">
            <th className="py-2 pr-4 font-semibold">Pieza</th>
            <th className="py-2 pr-4 font-semibold">Tratamiento</th>
            <th className="py-2 text-right font-semibold">Precio</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.tooth} className="border-b border-line">
              <td className="py-2.5 pr-4 tabular-nums">{l.tooth}</td>
              <td className="py-2.5 pr-4">{l.treatment}</td>
              <td className="py-2.5 text-right tabular-nums whitespace-nowrap">
                {l.from && <span className="text-sm text-ink-soft">desde </span>}
                {soles(l.price)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={2} className="pt-4 font-bold">Total{approx && " aproximado"}</td>
            <td className="pt-4 text-right font-display text-2xl font-bold tabular-nums whitespace-nowrap">{soles(budgetTotal(lines))}</td>
          </tr>
        </tfoot>
      </table>
      <p className="mt-8 text-[15px] text-ink-soft">Precios referenciales; el costo final se confirma tras la evaluación.</p>
    </>
  );
}

function Receipt({ title, date, dentist, amount, paid }: { title: string; date: string; dentist?: string; amount: number; paid: number }) {
  const rows: [string, string][] = [
    ["Atención", title],
    ["Fecha de la atención", fmtDate(date, LONG)],
    ...(dentist ? ([["Atendió", dentist]] as [string, string][]) : []),
    ["Monto", soles(amount)],
    ["Pagado", soles(paid)],
  ];
  const owed = Math.max(0, amount - paid);
  return (
    <>
      <dl className="mt-8 divide-y divide-line border-t border-line text-[16px]">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-6 py-2.5">
            <dt className="text-ink-soft">{k}</dt>
            <dd className="text-right tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="flex items-baseline justify-between gap-6 border-t-2 border-ink pt-3 font-bold">
        <span>Saldo</span>
        <span className="font-display text-2xl tabular-nums">{soles(owed)}</span>
      </p>
      <p className="mt-8 text-[15px] font-semibold">No es un comprobante de pago SUNAT.</p>
      <p className="text-[15px] text-ink-soft">Constancia de lo pagado por esta atención.</p>
    </>
  );
}
