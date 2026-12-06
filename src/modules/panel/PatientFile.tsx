"use client";

import Link from "next/link";
import { use, useMemo, useState } from "react";
import { data, useLive } from "@/core/data";
import { fmtDate, fullName, sameDay, soles, waLink } from "@/core/format";
import { DentistTag } from "@/components/DentistBadge";
import type { ChartState, ClinicalFile, Patient, Visit } from "@/core/types";
import { Button, Counter, Field, Input, SettingsSection, Textarea, cx, inputCls } from "@/components/ui";
import { MAX, ValidationError } from "@/core/validate";
import { useNow } from "@/core/useNow";
import { usePanelClinic } from "@/modules/panel/PanelShell";
import { StoredImage, StoredLink } from "@/components/StoredImage";
import { ChartHistory } from "@/modules/clinical/ChartHistory";
import { budgetFromChart, budgetKey, budgetTotal } from "@/modules/clinical/budget";
import { budgetMessage, greetPatientMessage, portalAccessMessage } from "@/modules/messaging/whatsapp";

// Hoja para imprimir o guardar en PDF (PrintSheet), en otra pestaña: la ficha queda como estaba.
const printHref = (patientId: string, slug: string, q: Record<string, string>) =>
  `/panel/pacientes/${patientId}/imprimir?${new URLSearchParams({ ...q, c: slug })}`;
const PRINT_BTN = "inline-flex min-h-9 items-center rounded-xl border border-line px-3 py-1.5 text-center text-sm font-semibold leading-tight hover:bg-ink/5";

type Tab = "odontograma" | "atenciones" | "archivos" | "datos";
const TABS: { id: Tab; label: string }[] = [
  { id: "odontograma", label: "Odontograma" },
  { id: "atenciones", label: "Atenciones" },
  { id: "archivos", label: "Archivos" },
  { id: "datos", label: "Datos y antecedentes" },
];

export function PatientFile({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const clinic = usePanelClinic();
  const patient = useLive(() => data.get("patients", id), [id]);
  const visits = useLive(() => data.list("visits", { clinicId: clinic.id, patientId: id }), [id, clinic.id]);
  const files = useLive(() => data.list("files", { clinicId: clinic.id, patientId: id }), [id, clinic.id]);
  const dentists = useLive(() => data.list("dentists", { clinicId: clinic.id }), [clinic.id]);
  const [tab, setTab] = useState<Tab>("odontograma");
  const now = useNow();

  if (patient === undefined || !visits) return <p className="text-ink-soft">Cargando…</p>;
  if (!patient || patient.clinicId !== clinic.id) return <p>No encontramos este paciente. <Link className="text-carbon" href="/panel/pacientes">Volver</Link></p>;

  const debt = visits.reduce((s, v) => s + v.amount - v.paid, 0);
  const age = patient.birthDate ? Math.floor((now - new Date(patient.birthDate).getTime()) / 31557600000) : null;

  return (
    <div>
      <Link href="/panel/pacientes" className="text-ink-soft hover:text-ink">‹ Pacientes</Link>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-bold">{fullName(patient)}</h1>
          <p className="text-ink-soft mt-1">DNI {patient.dni}{age !== null && ` · ${age} años`} · {visits.length} atenciones{debt > 0 && <> · <b className="text-caries">debe {soles(debt)}</b></>}</p>
          {patient.portalCode && (
            <p className="mt-2 text-[15px]">
              Código de paciente <b className="font-display text-lg tracking-wider">{patient.portalCode}</b>{" "}
              <a
                className="ml-2 font-semibold text-carbon hover:underline underline-offset-4"
                target="_blank"
                rel="noreferrer"
                href={waLink(patient.phone, portalAccessMessage({ firstName: patient.firstName, clinicName: clinic.name, slug: clinic.slug, dni: patient.dni, code: patient.portalCode }))}
              >
                Enviárselo por WhatsApp
              </a>
            </p>
          )}
        </div>
        <a className="min-h-11 px-4 rounded-xl bg-wa text-white font-semibold grid place-items-center py-2 leading-tight text-center" href={waLink(patient.phone, greetPatientMessage(patient.firstName, clinic.name))} target="_blank" rel="noreferrer">WhatsApp</a>
      </div>
      {patient.allergies && <p className="mt-4 rounded-xl bg-caries-soft text-caries px-4 py-2.5 font-semibold">Alergia: {patient.allergies}</p>}

      <nav className="mt-6 flex gap-1 border-b border-line overflow-x-auto" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={cx("px-4 py-3 font-semibold border-b-2 -mb-px whitespace-nowrap", tab === t.id ? "border-carbon text-carbon" : "border-transparent text-ink-soft hover:text-ink")}>
            {t.label}{t.id === "archivos" && files?.length ? ` (${files.length})` : ""}
          </button>
        ))}
      </nav>

      <div className="mt-6">
        {tab === "odontograma" && <ChartTab patient={patient} />}
        {tab === "atenciones" && (
          <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_340px]">
          <ol className="relative border-l-2 border-line ml-2 space-y-6">
            {[...visits].sort((a, b) => b.date.localeCompare(a.date)).map((v) => (
              <li key={v.id} className="pl-6 relative">
                <span className="absolute -left-[9px] top-1.5 h-4 w-4 rounded-full bg-carbon ring-4 ring-enamel" />
                <p className="text-sm text-ink-soft">
                  {fmtDate(v.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
                  {(() => {
                    const d = dentists?.find((x) => x.id === v.dentistId);
                    return d && <> · <DentistTag dentist={d} className="font-semibold text-ink" /></>;
                  })()}
                </p>
                <h3 className="text-xl font-bold">{v.title}</h3>
                <p className="mt-1 max-w-[70ch]">{v.notes}</p>
                <p className="mt-1 text-sm">{soles(v.amount)} · pagó {soles(v.paid)}{v.amount > v.paid && <b className="text-caries"> · debe {soles(v.amount - v.paid)}</b>}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {v.amount > v.paid && <Button size="sm" variant="soft" onClick={() => data.update("visits", v.id, { paid: v.amount })}>Registrar pago completo</Button>}
                  <a className={PRINT_BTN} href={printHref(patient.id, clinic.slug, { doc: "constancia", visita: v.id })} target="_blank" rel="noreferrer">Constancia de pago</a>
                </div>
              </li>
            ))}
            {visits.length === 0 && <li className="pl-6 text-ink-soft">Aún no hay atenciones. Registra la primera desde la pestaña Odontograma.</li>}
          </ol>
          <Account visits={visits} />
          </div>
        )}
        {tab === "archivos" && <FilesTab patient={patient} files={files ?? []} />}
        {tab === "datos" && <DataTab patient={patient} />}
      </div>
    </div>
  );
}

// La cuenta del paciente: lo que costaron sus atenciones, lo que pagó y lo que debe.
function Account({ visits }: { visits: Visit[] }) {
  const total = visits.reduce((s, v) => s + v.amount, 0);
  const paid = visits.reduce((s, v) => s + v.paid, 0);
  const owed = visits.filter((v) => v.amount > v.paid).length;
  return (
    <section className="rounded-2xl border border-line bg-paper p-5 xl:sticky xl:top-8" aria-labelledby="cuenta">
      <h2 id="cuenta" className="font-bold">Cuenta del paciente</h2>
      <dl className="mt-3 divide-y divide-line text-[15px]">
        <div className="flex justify-between gap-3 py-2.5"><dt className="text-ink-soft">Atenciones</dt><dd className="tabular-nums">{visits.length}</dd></div>
        <div className="flex justify-between gap-3 py-2.5"><dt className="text-ink-soft">Total de tratamientos</dt><dd className="tabular-nums">{soles(total)}</dd></div>
        <div className="flex justify-between gap-3 py-2.5"><dt className="text-ink-soft">Pagado</dt><dd className="tabular-nums">{soles(paid)}</dd></div>
      </dl>
      <p className={cx("mt-1 flex items-baseline justify-between gap-3 border-t-2 border-ink pt-2.5 font-bold", total > paid && "text-caries")}>
        <span>{total > paid ? "Saldo por cobrar" : "Saldo"}</span>
        <span className="font-display text-2xl tabular-nums">{soles(total - paid)}</span>
      </p>
      {owed > 0 && <p className="mt-2 text-sm text-ink-soft">Debe en {owed} {owed === 1 ? "atención" : "atenciones"}: usa «Registrar pago completo» en cada una.</p>}
    </section>
  );
}

function ChartTab({ patient }: { patient: Patient }) {
  const visits = useLive(() => data.list("visits", { clinicId: patient.clinicId, patientId: patient.id }), [patient.id]);
  const last = useMemo(() => [...(visits ?? [])].sort((a, b) => b.date.localeCompare(a.date))[0], [visits]);
  if (!visits) return null;
  // Al guardar una atención cambia "last" y el editor se reinicia desde ese odontograma.
  return <ChartEditor key={last?.id ?? "nuevo"} patient={patient} visits={visits} initial={last?.chart ?? {}} />;
}

function ChartEditor({ patient, visits, initial }: { patient: Patient; visits: Visit[]; initial: ChartState }) {
  const [draft, setDraft] = useState<ChartState>(initial);
  const [form, setForm] = useState({ title: "", notes: "", amount: "", paid: "" });
  const [saved, setSaved] = useState(false);
  const dentists = useLive(() => data.list("dentists", { clinicId: patient.clinicId }), [patient.clinicId]);
  const appts = useLive(() => data.list("appointments", { clinicId: patient.clinicId, patientId: patient.id }), [patient.id]);
  const team = (dentists ?? []).filter((d) => d.active).sort((a, b) => a.order - b.order);
  // Quién atendió: el de su cita de hoy; si no, el de su última atención; si no, el primero del consultorio.
  const today = (appts ?? []).find((a) => a.dentistId && sameDay(new Date(a.start), new Date()) && a.status !== "cancelada");
  const lastVisit = [...visits].sort((a, b) => b.date.localeCompare(a.date)).find((v) => v.dentistId);
  const suggested = [today?.dentistId, lastVisit?.dentistId].find((id) => team.some((d) => d.id === id)) ?? team[0]?.id ?? "";
  const [picked, setPicked] = useState<string | null>(null);
  const dentistId = picked ?? suggested;

  const [error, setError] = useState("");
  async function save() {
    setError("");
    try {
      await data.insert("visits", {
        clinicId: patient.clinicId,
        patientId: patient.id,
        date: new Date().toISOString(),
        title: form.title,
        notes: form.notes,
        amount: Number(form.amount) || 0,
        paid: Number(form.paid) || 0,
        chart: draft,
        dentistId: dentistId || undefined,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar.");
      return;
    }
    setForm({ title: "", notes: "", amount: "", paid: "" });
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }

  return (
    <div className="grid xl:grid-cols-[minmax(0,1fr)_380px] gap-8 items-start">
      <div className="rounded-3xl bg-paper border border-line p-4 sm:p-6">
        <ChartHistory visits={visits} draft={draft} onDraftChange={setDraft} />
      </div>
      <div className="space-y-6">
        <div className="rounded-3xl bg-paper border border-line p-5 space-y-4">
          <h2 className="text-xl font-bold">Registrar atención de hoy</h2>
          <p className="text-sm text-ink-soft">Se guarda con el odontograma tal como lo dejes en el punto “Hoy”.</p>
          {team.length > 0 && (
            <Field label="Atendió">
              <select className={inputCls} value={dentistId} onChange={(e) => setPicked(e.target.value)}>
                {team.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
                <option value="">Sin indicar</option>
              </select>
            </Field>
          )}
          <Field label="Qué se hizo"><Input maxLength={MAX.visitTitle} placeholder="Ej. Curación 16 oclusal" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          <Field label="Notas clínicas"><Textarea maxLength={MAX.clinicalNote} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /><Counter value={form.notes} max={MAX.clinicalNote} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Monto S/"><Input kind="money" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
            <Field label="Pagó S/"><Input kind="money" value={form.paid} onChange={(e) => setForm({ ...form, paid: e.target.value })} /></Field>
          </div>
          {error && <p className="text-caries font-semibold" role="alert">{error}</p>}
          <Button className="w-full" disabled={!form.title.trim()} onClick={save}>Guardar atención</Button>
          {saved && <p className="text-ok font-semibold" role="status">Atención guardada.</p>}
        </div>
        <Budget patient={patient} chart={draft} />
      </div>
    </div>
  );
}

// Presupuesto con los precios del consultorio, armado con lo que está en rojo en el odontograma.
function Budget({ patient, chart }: { patient: Patient; chart: ChartState }) {
  const clinic = usePanelClinic();
  const services = useLive(() => data.list("services", { clinicId: clinic.id }), [clinic.id]);
  const lines = budgetFromChart(chart, services ?? []);
  const approx = lines.some((l) => l.from);
  return (
    <section className="rounded-3xl bg-paper border border-line p-5" aria-labelledby="presupuesto">
      <h2 id="presupuesto" className="text-xl font-bold">Presupuesto</h2>
      {lines.length === 0 ? (
        <p className="mt-2 text-sm text-ink-soft">Marca caries o extracciones en el odontograma y aquí se arma el presupuesto con tus precios.</p>
      ) : (
        <>
          <ul className="mt-3 divide-y divide-line">
            {lines.map((l) => (
              <li key={l.tooth} className="flex items-baseline justify-between gap-3 py-2">
                <span><b>Pieza {l.tooth}</b> · {l.treatment}</span>
                <span className="tabular-nums whitespace-nowrap">{l.from && <span className="text-sm text-ink-soft">desde </span>}{soles(l.price)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 flex items-baseline justify-between gap-3 border-t-2 border-ink pt-2 font-bold">
            <span>Total{approx && " aproximado"}</span>
            <span className="font-display text-2xl tabular-nums">{soles(budgetTotal(lines))}</span>
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <a className="min-h-11 rounded-xl bg-wa text-white font-semibold grid place-items-center hover:bg-wa-deep py-2 leading-tight text-center" href={waLink(patient.phone, budgetMessage(patient.firstName, clinic.name, lines, budgetTotal(lines)))} target="_blank" rel="noreferrer">
              Enviar por WhatsApp
            </a>
            <a className="min-h-11 rounded-xl border border-line font-semibold grid place-items-center hover:bg-ink/5 py-2 leading-tight text-center" href={printHref(patient.id, clinic.slug, { doc: "presupuesto", piezas: budgetKey(chart) })} target="_blank" rel="noreferrer">
              Imprimir / PDF
            </a>
          </div>
        </>
      )}
    </section>
  );
}

function FilesTab({ patient, files }: { patient: Patient; files: ClinicalFile[] }) {
  const [kind, setKind] = useState<ClinicalFile["kind"]>("radiografia");
  const [visible, setVisible] = useState(true);
  const [busy, setBusy] = useState(false);

  async function upload(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true);
    for (const f of Array.from(list)) {
      const url = await data.upload(f, `clinical/${patient.clinicId}/${patient.id}`);
      await data.insert("files", { clinicId: patient.clinicId, patientId: patient.id, name: f.name.slice(0, MAX.fileName), kind, url, mime: f.type, visibleToPatient: visible });
    }
    setBusy(false);
  }

  return (
    <div>
      <div className="rounded-2xl bg-paper border border-line p-5 flex flex-wrap items-end gap-4">
        <Field label="Tipo">
          <select className="h-12 rounded-xl border border-line px-3 bg-paper" value={kind} onChange={(e) => setKind(e.target.value as ClinicalFile["kind"])}>
            <option value="radiografia">Radiografía</option>
            <option value="foto">Foto</option>
            <option value="receta">Receta o indicaciones</option>
            <option value="documento">Documento</option>
          </select>
        </Field>
        <label className="flex items-center gap-2 h-12">
          <input type="checkbox" className="h-5 w-5 accent-carbon" checked={visible} onChange={(e) => setVisible(e.target.checked)} />
          El paciente puede verlo en su cuenta
        </label>
        <label className="min-h-12 px-5 py-2 rounded-xl bg-carbon text-white font-semibold grid place-items-center text-center leading-tight cursor-pointer">
          {busy ? "Subiendo…" : "Subir archivo"}
          <input type="file" className="sr-only" multiple accept="image/*,application/pdf" onChange={(e) => upload(e.target.files)} />
        </label>
      </div>
      <ul className="mt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-4">
        {files.map((f) => (
          <li key={f.id} className="rounded-2xl bg-paper border border-line overflow-hidden">
            <StoredLink src={f.url} className="block h-36 bg-ink/90">
              {f.mime.startsWith("image/") ? <StoredImage src={f.url} alt={f.name} className="h-full w-full object-cover" /> : <span className="h-full grid place-items-center text-white font-bold">PDF</span>}
            </StoredLink>
            <div className="p-3 text-sm">
              <p className="font-semibold truncate">{f.name}</p>
              <p className="text-ink-soft capitalize">{f.kind} · {fmtDate(f.createdAt, { day: "numeric", month: "short" })}</p>
              <label className="mt-2 flex items-center gap-2">
                <input type="checkbox" className="h-4 w-4 accent-carbon" checked={f.visibleToPatient} onChange={(e) => data.update("files", f.id, { visibleToPatient: e.target.checked })} />
                Visible para el paciente
              </label>
            </div>
          </li>
        ))}
      </ul>
      {files.length === 0 && <p className="mt-6 text-ink-soft">Sube radiografías, fotos de antes y después o recetas. Tú decides cuáles ve el paciente.</p>}
    </div>
  );
}

function DataTab({ patient }: { patient: Patient }) {
  const [f, setF] = useState(patient);
  const [saved, setSaved] = useState(false);
  const [bad, setBad] = useState<{ field?: string; msg: string } | null>(null);
  const set = (k: keyof Patient) => (e: { target: { value: string } }) => {
    setF({ ...f, [k]: e.target.value });
    if (bad?.field === k) setBad(null);
  };
  const err = (k: keyof Patient) => (bad?.field === k ? bad.msg : null);
  async function save() {
    setBad(null);
    try {
      setF(await data.update("patients", patient.id, f));
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      setBad({ field: e instanceof ValidationError ? e.field : undefined, msg: e instanceof Error ? e.message : "No se pudo guardar." });
    }
  }
  return (
    <div>
      <SettingsSection title="Datos personales" description="Con el celular le llegan los recordatorios y el código de su cuenta.">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <Field label="Nombres" error={err("firstName")}><Input kind="name" value={f.firstName} onChange={set("firstName")} /></Field>
          <Field label="Apellidos" error={err("lastName")}><Input kind="name" value={f.lastName} onChange={set("lastName")} /></Field>
          <Field label="Fecha de nacimiento" error={err("birthDate")}><Input type="date" min="1900-01-01" max={new Date().toISOString().slice(0, 10)} value={f.birthDate ?? ""} onChange={set("birthDate")} /></Field>
          <Field label="Celular" error={err("phone")}><Input kind="phone" placeholder="999 742 152" value={f.phone} onChange={set("phone")} /></Field>
          <Field label="Correo" error={err("email")}><Input type="email" placeholder="nombre@gmail.com" value={f.email ?? ""} onChange={set("email")} /></Field>
        </div>
      </SettingsSection>
      <SettingsSection title="Antecedentes" description="Las alergias salen en rojo arriba de la ficha, para verlas antes de atender.">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <Field label="Alergias" error={err("allergies")}><Input maxLength={MAX.healthField} value={f.allergies ?? ""} onChange={set("allergies")} /></Field>
          <Field label="Enfermedades" error={err("conditions")}><Input maxLength={MAX.healthField} value={f.conditions ?? ""} onChange={set("conditions")} /></Field>
          <Field label="Medicamentos" error={err("medications")}><Input maxLength={MAX.healthField} value={f.medications ?? ""} onChange={set("medications")} /></Field>
        </div>
      </SettingsSection>
      <SettingsSection title="Notas internas" description="Solo las ve el equipo del consultorio. El paciente no las ve en su cuenta.">
        <Textarea maxLength={MAX.clinicalNote} value={f.notes ?? ""} onChange={set("notes")} aria-label="Notas internas" />
        <Counter value={f.notes ?? ""} max={MAX.clinicalNote} />
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button onClick={save}>Guardar cambios</Button>
          {saved && <span className="text-ok font-semibold" role="status">Guardado.</span>}
          {bad && <span className="text-caries font-semibold" role="alert">{bad.msg}</span>}
        </div>
      </SettingsSection>
    </div>
  );
}
