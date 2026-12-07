"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { data, useLive } from "@/core/data";
import { fmtDate, fmtTime, isDni, soles, waLink } from "@/core/format";
import { askPortalCodeMessage, rescheduleMessage } from "@/modules/messaging/whatsapp";
import type { Clinic } from "@/core/types";
import { Button, Field, Input, StatusPill } from "@/components/ui";
import { ClinicLogo } from "@/components/ClinicLogo";
import { GoDentalLogo } from "@/components/Brand";
import { findClinics } from "./find-clinic";
import { StoredImage, StoredLink } from "@/components/StoredImage";
import { ChartHistory } from "@/modules/clinical/ChartHistory";
import { DEMO_CODE, showDemoHints } from "@/core/demo";

const SESSION = "portal-v2";
// El último consultorio donde el paciente entró a su cuenta, para ofrecérselo en el buscador.
const LAST = "portal-last-clinic";
type Creds = { dni: string; code: string };

export function PatientPortal() {
  const params = useSearchParams();
  const slug = params.get("c") ?? "";
  const clinic = useLive(async () => (await data.list("clinics", { slug }))[0] ?? null, [slug]);
  const [creds, setCreds] = useState<Creds | null>(() => {
    try {
      const raw = sessionStorage.getItem(`${SESSION}-${slug}`);
      return raw ? (JSON.parse(raw) as Creds) : null;
    } catch {
      return null;
    }
  });
  useEffect(() => {
    if (creds) {
      sessionStorage.setItem(`${SESSION}-${slug}`, JSON.stringify(creds));
      try { localStorage.setItem(LAST, slug); } catch { /* sin almacenamiento: solo no se recuerda */ }
    } else sessionStorage.removeItem(`${SESSION}-${slug}`);
  }, [creds, slug]);

  if (clinic === undefined) return <p className="p-10 text-ink-soft">Cargando…</p>;
  if (!clinic) return <FindClinic notFound={slug !== ""} />;

  return (
    <div className="flex-1">
      <header className="border-b border-line bg-paper">
        <div className="mx-auto max-w-5xl px-5 h-16 flex items-center justify-between">
          <a href={`/c/${clinic.slug}`} className="text-lg"><ClinicLogo clinic={clinic} size={34} /></a>
          {creds && <Button variant="ghost" size="sm" onClick={() => setCreds(null)}>Cerrar sesión</Button>}
        </div>
      </header>
      {creds ? <Dashboard clinic={clinic} creds={creds} onLogout={() => setCreds(null)} /> : <Login clinic={clinic} onLogin={setCreds} />}
    </div>
  );
}

function Login({ clinic, onLogin }: { clinic: Clinic; onLogin: (c: Creds) => void }) {
  const [dni, setDni] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <div className="mx-auto max-w-md px-5 py-16">
      <h1 className="text-4xl font-bold">Mi cuenta</h1>
      <p className="mt-2">Mira tus citas, tus atenciones, tu odontograma y lo que el doctor te compartió.</p>
      <form
        className="mt-8 space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            const p = await data.portal(clinic.slug, dni, code);
            if (p) onLogin({ dni, code });
            else setError("El DNI o el código no coinciden. Revísalos e inténtalo otra vez.");
          } catch (err) {
            // p. ej. bloqueo por demasiados intentos
            setError(err instanceof Error ? err.message : "No pudimos revisar tu código. Inténtalo otra vez.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <Field label="DNI"><Input inputMode="numeric" maxLength={8} value={dni} onChange={(e) => setDni(e.target.value.replace(/\D/g, ""))} autoFocus /></Field>
        <Field label="Código de paciente" hint={`Son 6 dígitos. Te lo da el consultorio en tu primera cita.${showDemoHints() ? ` En la demo es ${DEMO_CODE}.` : ""}`}>
          <Input inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
        </Field>
        {error && <p className="text-caries font-semibold" role="alert">{error}</p>}
        <Button size="lg" className="w-full" disabled={!isDni(dni) || code.length !== 6 || busy}>{busy ? "Entrando…" : "Entrar"}</Button>
      </form>
      <p className="mt-10 text-[15px]">¿No tienes código? Pídelo por WhatsApp: <a className="text-carbon font-semibold" target="_blank" rel="noreferrer" href={waLink(clinic.whatsappClinic, askPortalCodeMessage())}>escribir al consultorio</a>.</p>
      <p className="mt-3 text-[15px]">¿Te atiendes en otro consultorio? <Link className="text-carbon font-semibold" href="/paciente">Buscarlo</Link>.</p>
    </div>
  );
}

// /paciente sin consultorio (p. ej. desde la portada de GoDental): cada cuenta es de un consultorio, así que primero
// se busca el consultorio y después se entra con el DNI y el código.
function FindClinic({ notFound }: { notFound: boolean }) {
  const clinics = useLive(() => data.list("clinics"), []);
  const [q, setQ] = useState("");
  const [lastSlug] = useState(() => {
    try {
      return localStorage.getItem(LAST) ?? "";
    } catch {
      return "";
    }
  });
  const last = clinics?.find((c) => c.slug === lastSlug && c.features.portalPaciente);
  const found = useMemo(() => findClinics(clinics ?? [], q), [clinics, q]);
  const typed = q.trim().length >= 2;

  return (
    <div className="flex-1">
      <header className="border-b border-line bg-paper">
        <div className="mx-auto max-w-5xl px-5 h-16 flex items-center">
          <Link href="/" aria-label="GoDental, inicio"><GoDentalLogo size={30} /></Link>
        </div>
      </header>
      <div className="mx-auto max-w-md px-5 py-16">
        <h1 className="text-4xl font-bold">Mi cuenta de paciente</h1>
        <p className="mt-3 text-[18px]">Tu cuenta es del consultorio donde te atiendes. Búscalo y entra con tu DNI y el código que te dieron ahí.</p>
        {notFound && <p className="mt-4 rounded-xl bg-caries/10 px-4 py-3 font-semibold text-caries" role="alert">No encontramos ese consultorio. Búscalo por su nombre.</p>}
        {last && (
          <Link href={`/paciente?c=${last.slug}`} className="mt-8 flex min-h-16 items-center justify-between gap-3 rounded-2xl border border-line bg-paper px-4 py-3 hover:border-ink/25">
            <span className="min-w-0">
              <span className="block text-[14px] text-ink-soft">La última vez entraste en</span>
              <ClinicLogo clinic={last} size={30} />
            </span>
            <span aria-hidden className="text-[20px] text-carbon">→</span>
          </Link>
        )}
        <div className="mt-8">
          <Field label="Nombre del consultorio o distrito">
            <Input type="search" placeholder="Ej. Cúspide Dental o Los Olivos" value={q} onChange={(e) => setQ(e.target.value)} autoFocus={!last} enterKeyHint="search" />
          </Field>
        </div>
        <ul className="mt-4 space-y-2" aria-live="polite">
          {found.map((c) => (
            <li key={c.slug}>
              <Link href={`/paciente?c=${c.slug}`} className="flex min-h-16 items-center justify-between gap-3 rounded-2xl border border-line bg-paper px-4 py-3 hover:border-ink/25">
                <span className="min-w-0">
                  <ClinicLogo clinic={c} size={30} />
                  <span className="mt-0.5 block text-[14px] text-ink-soft">{c.district}</span>
                </span>
                <span aria-hidden className="text-[20px] text-carbon">→</span>
              </Link>
            </li>
          ))}
        </ul>
        {typed && clinics && found.length === 0 && <p className="mt-4 text-[15px]">No encontramos «{q.trim()}». Revisa el nombre o pide a tu consultorio el enlace de su página: ahí, en <b>Ingresar → Soy paciente</b>, está tu cuenta.</p>}
        {!typed && <p className="mt-4 text-[15px] text-ink-soft">Escribe al menos 2 letras.</p>}
      </div>
    </div>
  );
}

function Dashboard({ clinic, creds, onLogout }: { clinic: Clinic; creds: Creds; onLogout: () => void }) {
  const portal = useLive(() => data.portal(clinic.slug, creds.dni, creds.code), [creds.dni, creds.code]);
  const services = useLive(() => data.list("services", { clinicId: clinic.id }), [clinic.id]);
  const promos = useLive(() => data.list("promotions", { clinicId: clinic.id, active: true }), [clinic.id]);
  const dentists = useLive(() => data.list("dentists", { clinicId: clinic.id }), [clinic.id]);

  useEffect(() => {
    if (portal === null) onLogout(); // el código cambió o el paciente ya no existe
  }, [portal, onLogout]);
  const patient = portal?.patient;
  const appts = portal?.appointments;
  const visits = portal?.visits;
  const files = portal?.files;

  if (!patient || !appts || !visits) return <p className="p-10 text-ink-soft">Cargando…</p>;
  const upcoming = appts.filter((a) => new Date(a.start) > new Date() && !["cancelada", "no_vino"].includes(a.status)).sort((a, b) => a.start.localeCompare(b.start));
  const debt = visits.reduce((s, v) => s + v.amount - v.paid, 0);
  const sv = (id: string) => services?.find((s) => s.id === id)?.name ?? "Cita";
  const dn = (id?: string) => (id ? dentists?.find((d) => d.id === id)?.name : undefined);

  return (
    <div className="mx-auto max-w-5xl px-5 py-10 space-y-12">
      <section>
        <h1 className="text-4xl font-bold">Hola, {patient.firstName}</h1>
        {debt > 0 && <p className="mt-2 text-lg">Tienes un saldo pendiente de <b className="text-caries">{soles(debt)}</b>.</p>}
      </section>

      <section>
        <h2 className="text-2xl font-bold">Próximas citas</h2>
        <ul className="mt-4 space-y-3">
          {upcoming.map((a) => (
            <li key={a.id} className="rounded-2xl bg-paper border border-line p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-display text-2xl font-bold">{fmtDate(a.start)}, {fmtTime(a.start)}</p>
                <p className="text-ink-soft">{sv(a.serviceId)}{dn(a.dentistId) && ` · con ${dn(a.dentistId)}`}</p>
                <div className="mt-2"><StatusPill status={a.status} /></div>
              </div>
              <div className="flex gap-2">
                <a className="min-h-11 px-4 rounded-xl border border-line font-semibold grid place-items-center hover:bg-ink/5 py-2 leading-tight text-center" target="_blank" rel="noreferrer" href={waLink(clinic.whatsappClinic, rescheduleMessage({ firstName: patient.firstName, lastName: patient.lastName, dni: patient.dni, service: sv(a.serviceId), start: a.start }))}>Reprogramar</a>
                {["reservada", "confirmada"].includes(a.status) && <Button variant="danger" onClick={() => confirm("¿Cancelar esta cita?") && data.portalCancel(clinic.slug, creds.dni, creds.code, a.id)}>Cancelar</Button>}
              </div>
            </li>
          ))}
        </ul>
        {upcoming.length === 0 && <p className="mt-3 text-ink-soft">No tienes citas próximas. <a className="text-carbon font-semibold" href={`/c/${clinic.slug}?reservar=1`}>Reservar una cita</a></p>}
      </section>

      {visits.length > 0 && (
        <section>
          <h2 className="text-2xl font-bold">Mi odontograma</h2>
          <p className="text-ink-soft mt-1">Rojo: lo que falta tratar. Azul: lo que ya se trató. Toca “Ver evolución” para ver cómo ha cambiado tu boca.</p>
          <div className="mt-4 rounded-3xl bg-paper border border-line p-4 sm:p-6">
            <ChartHistory visits={visits} readOnly />
          </div>
        </section>
      )}

      <section>
        <h2 className="text-2xl font-bold">Mis atenciones</h2>
        <table className="mt-4 w-full text-left">
          <thead className="text-sm text-ink-soft"><tr><th className="py-2">Fecha</th><th>Tratamiento</th><th className="text-right">Monto</th><th className="text-right">Saldo</th></tr></thead>
          <tbody>
            {[...visits].sort((a, b) => b.date.localeCompare(a.date)).map((v) => (
              <tr key={v.id} className="border-t border-line">
                <td className="py-3 whitespace-nowrap">{fmtDate(v.date, { day: "numeric", month: "short", year: "numeric" })}</td>
                <td>{v.title}{dn(v.dentistId) && <span className="block text-sm text-ink-soft">{dn(v.dentistId)}</span>}</td>
                <td className="text-right">{soles(v.amount)}</td>
                <td className={v.amount > v.paid ? "text-right text-caries font-semibold" : "text-right text-ink-soft"}>{v.amount > v.paid ? soles(v.amount - v.paid) : "Pagado"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {visits.length === 0 && <p className="mt-3 text-ink-soft">Aquí verás cada atención después de tu cita.</p>}
      </section>

      {files && files.length > 0 && (
        <section>
          <h2 className="text-2xl font-bold">Archivos que te compartió el doctor</h2>
          <ul className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
            {files.map((f) => (
              <li key={f.id}>
                <StoredLink src={f.url} className="block rounded-2xl overflow-hidden border border-line bg-paper">
                  {f.mime.startsWith("image/") ? <StoredImage src={f.url} alt={f.name} className="h-32 w-full object-cover" /> : <span className="h-32 grid place-items-center font-bold">PDF</span>}
                  <span className="block p-2.5 text-sm"><b className="capitalize">{f.kind}</b><br /><span className="text-ink-soft">{fmtDate(f.createdAt, { day: "numeric", month: "short" })}</span></span>
                </StoredLink>
              </li>
            ))}
          </ul>
        </section>
      )}

      {promos && promos.length > 0 && (
        <section className="rounded-3xl bg-sand p-6">
          <h2 className="text-2xl font-bold text-sand-deep">Promociones para ti</h2>
          <ul className="mt-3 space-y-3">
            {promos.map((p) => (
              <li key={p.id}><b>{p.title}</b><br />{p.body}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
