"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { data, useLive } from "@/core/data";
import { FEATURES } from "@/core/features";
import { MAX_CLINIC_PHOTOS, type Clinic, type Faq, type FeatureKey, type Service } from "@/core/types";
import { Button, Counter, Field, Input, PageHeader, ProBadge, SettingsSection, Textarea, cx } from "@/components/ui";
import { MAX, MINUTES, PRICE_MAX, ValidationError } from "@/core/validate";
import { usePanelClinic } from "@/modules/panel/PanelShell";
import { useAccess } from "@/modules/panel/AuthGate";
import { TeamEditor } from "@/modules/panel/TeamEditor";
import { DentistsEditor } from "@/modules/panel/DentistsEditor";
import { DataExport } from "@/modules/panel/DataExport";
import { HoursTable } from "@/modules/panel/HoursTable";
import { canManage } from "@/core/data/adapter";
import Link from "next/link";
import { ClinicLogo, LogoMark } from "@/components/ClinicLogo";
import { cap, clinicAddress, phoneLabel } from "@/core/format";
import { SOCIAL_LABEL, SOCIAL_NETWORKS } from "@/core/social";
import { BANK_MAX, hasBank } from "@/core/payment";

type Tab = "consultorio" | "servicios" | "horario" | "dentistas" | "promos" | "asistente" | "equipo" | "datos" | "plan";
const TABS: { id: Tab; label: string }[] = [
  { id: "consultorio", label: "Consultorio" },
  { id: "servicios", label: "Servicios y precios" },
  { id: "horario", label: "Horario" },
  { id: "dentistas", label: "Dentistas" },
  { id: "promos", label: "Promociones" },
  { id: "asistente", label: "Asistente" },
  { id: "equipo", label: "Equipo" },
  { id: "datos", label: "Tus datos" },
  { id: "plan", label: "Mi plan" },
];

function Saved({ on }: { on: boolean }) {
  return on ? <span className="text-ok font-semibold" role="status">Guardado.</span> : null;
}
function useSaved() {
  const [on, setOn] = useState(false);
  return [on, () => { setOn(true); setTimeout(() => setOn(false), 2000); }] as const;
}

export default function ConfigPage() {
  const clinic = usePanelClinic();
  const access = useAccess();
  const [tab, setTab] = useState<Tab>("consultorio");
  if (!canManage(access, clinic.id))
    return (
      <div className="max-w-xl">
        <h1 className="text-4xl font-bold">Configuración</h1>
        <p className="mt-3 text-[18px]">Esta sección es del dentista a cargo: precios, horarios, la página del consultorio y el equipo. Si necesitas cambiar algo, pídeselo.</p>
        <Link href="/panel" className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-carbon px-4 font-semibold text-white py-2 leading-tight text-center">Ir a la agenda</Link>
      </div>
    );
  return (
    <div>
      <PageHeader title="Configuración" sub="Todo lo que cambies aquí se ve al instante en tu página y en el asistente. No hace falta tocar código.">
        <a href={`/c/${clinic.slug}`} target="_blank" rel="noreferrer" className="min-h-11 px-4 rounded-xl border border-line font-semibold grid place-items-center hover:bg-ink/5 py-2 leading-tight text-center">Ver mi página ↗</a>
      </PageHeader>
      <nav className="mt-6 flex gap-1 border-b border-line overflow-x-auto" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={cx("px-4 py-3 font-semibold border-b-2 -mb-px whitespace-nowrap", tab === t.id ? "border-carbon text-carbon" : "border-transparent text-ink-soft hover:text-ink")}>{t.label}</button>
        ))}
      </nav>
      {/* key: al cambiar de consultorio, los formularios empiezan de cero con sus datos (sin arrastrar los del anterior). */}
      <div className="mt-8" key={clinic.id}>
        {tab === "consultorio" && <ClinicForm clinic={clinic} />}
        {tab === "servicios" && <ServicesEditor clinic={clinic} />}
        {tab === "horario" && <HoursEditor clinic={clinic} />}
        {tab === "dentistas" && <DentistsEditor clinic={clinic} />}
        {tab === "promos" && <PromosEditor clinic={clinic} />}
        {tab === "asistente" && <FaqEditor clinic={clinic} />}
        {tab === "equipo" && <TeamEditor clinic={clinic} />}
        {tab === "datos" && <DataExport clinic={clinic} />}
        {tab === "plan" && <PlanView clinic={clinic} />}
      </div>
    </div>
  );
}

// Lo que se edita en este formulario. Se guarda solo esto, así no pisa el logo ni las fotos que se cambiaron aparte.
const CLINIC_FIELDS = ["name", "district", "tagline", "address", "mapQuery", "whatsappClinic", "whatsappDoctor", "yapeNumber", "yapeHolder", "bankName", "bankAccount", "bankCci", "bankHolder", "depositPolicy", "instagram", "facebook", "tiktok"] as const;
type ClinicFields = Pick<Clinic, (typeof CLINIC_FIELDS)[number]>;
// Lo que aún no tiene valor (p. ej. la cuenta del banco) empieza vacío: así se guarda "" y no se borra la columna.
const clinicFields = (c: Clinic) => Object.fromEntries(CLINIC_FIELDS.map((k) => [k, c[k] ?? ""])) as ClinicFields;

function ClinicForm({ clinic }: { clinic: Clinic }) {
  const [f, setF] = useState(() => clinicFields(clinic));
  const [saved, flash] = useSaved();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [bad, setBad] = useState<{ field?: string; msg: string } | null>(null);
  const set = (k: keyof ClinicFields) => (e: { target: { value: string } }) => {
    setF({ ...f, [k]: e.target.value });
    if (bad?.field === k) setBad(null);
  };
  const err = (k: keyof ClinicFields) => (bad?.field === k ? bad.msg : null);
  const val = (k: keyof ClinicFields) => f[k] ?? "";
  const dirty = CLINIC_FIELDS.some((k) => (f[k] ?? "") !== (clinic[k] ?? ""));

  async function save() {
    setBusy(true);
    setError("");
    setBad(null);
    try {
      const saved = await data.update("clinics", clinic.id, f);
      setF(clinicFields(saved)); // lo guardado, ya limpio (espacios, celulares en 9 dígitos)
      flash();
    } catch (e) {
      if (e instanceof ValidationError) setBad({ field: e.field, msg: e.message });
      setError(e instanceof Error ? e.message : "No se pudo guardar. Revisa tu conexión.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid items-start gap-10 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0">
        <SettingsSection title="Logo y nombre" description="Salen arriba en tu página, en el asistente y en los mensajes de WhatsApp. El logo se guarda apenas lo subes.">
          <LogoEditor clinic={clinic} />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Nombre del consultorio" error={err("name")}><Input maxLength={MAX.clinicName} value={val("name")} onChange={set("name")} /></Field>
            <Field label="Frase principal de tu página" hint="Una línea sobre lo que hacen por el paciente." error={err("tagline")}><Input maxLength={MAX.tagline} value={val("tagline")} onChange={set("tagline")} /></Field>
          </div>
        </SettingsSection>
        <SettingsSection title="Fotos" description="Salen en «Así es el consultorio». La primera es la principal y se ve más grande. Se guardan apenas las subes.">
          <PhotosEditor clinic={clinic} />
        </SettingsSection>
        <SettingsSection title="Ubicación" description="Si la dejas vacía, tu página no muestra dirección ni mapa, y el paciente te la pide por WhatsApp.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Dirección" error={err("address")}><Input maxLength={MAX.address} autoComplete="street-address" value={val("address")} onChange={set("address")} placeholder="Ej. Av. Los Próceres 123, 2.º piso" /></Field>
            <Field label="Distrito" error={err("district")}><Input maxLength={MAX.district} value={val("district")} onChange={set("district")} placeholder="Ej. San Isidro, Lima" /></Field>
            <div className="sm:col-span-2"><Field label="Búsqueda para el mapa" hint="Lo que escribirías en Google Maps para encontrarte. Si lo dejas vacío, se usa la dirección." error={err("mapQuery")}><Input maxLength={MAX.mapQuery} value={val("mapQuery")} onChange={set("mapQuery")} /></Field></div>
          </div>
        </SettingsSection>
        <SettingsSection title="WhatsApp" description="Escribe el celular como lo dices: 999 742 152. El código del Perú se agrega solo.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="WhatsApp del consultorio" hint="Recibe las consultas y los avisos de reserva." error={err("whatsappClinic")}><Input kind="phone" placeholder="999 742 152" value={val("whatsappClinic")} onChange={set("whatsappClinic")} /></Field>
            <Field label="WhatsApp personal del doctor" hint="Solo para «Hablar con el doctor»." error={err("whatsappDoctor")}><Input kind="phone" placeholder="999 742 152" value={val("whatsappDoctor")} onChange={set("whatsappDoctor")} /></Field>
          </div>
        </SettingsSection>
        <SettingsSection title="Redes sociales" description="Salen al final de tu página y junto a tu horario, para que el paciente vea tus fotos y videos. Escribe tu usuario (@tuconsultorio) o pega el enlace de tu perfil.">
          <div className="grid gap-4 sm:grid-cols-2">
            {SOCIAL_NETWORKS.map((n) => (
              <Field key={n} label={SOCIAL_LABEL[n]} error={err(n)}>
                <Input inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} maxLength={200} placeholder="@tuconsultorio" value={val(n)} onChange={set(n)} />
              </Field>
            ))}
          </div>
          <BioLink slug={clinic.slug} />
        </SettingsSection>
        <SettingsSection title="Adelantos" description="Si un tratamiento pide adelanto, el paciente lo paga por Yape, Plin o transferencia y te manda la captura para que la revises. Llena lo que uses: el paciente solo ve esas opciones.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Número de Yape o Plin" error={err("yapeNumber")}><Input kind="phone" placeholder="999 742 152" value={val("yapeNumber")} onChange={set("yapeNumber")} /></Field>
            <Field label="Titular del Yape o Plin" hint="El nombre de la persona que ve el paciente al pagar." error={err("yapeHolder")}><Input kind="name" placeholder="Ej. Ana Torres" value={val("yapeHolder")} onChange={set("yapeHolder")} /></Field>
            <h3 className="sm:col-span-2 mt-2 text-[15px] font-semibold">Cuenta para transferencias <span className="font-normal text-ink-soft">(opcional)</span></h3>
            <Field label="Banco" error={err("bankName")}><Input maxLength={BANK_MAX.name} placeholder="Ej. BCP" value={val("bankName")} onChange={set("bankName")} /></Field>
            <Field label="Titular de la cuenta" hint="Una persona o la empresa del consultorio." error={err("bankHolder")}><Input maxLength={BANK_MAX.holder} placeholder="Ej. Ana Torres" value={val("bankHolder")} onChange={set("bankHolder")} /></Field>
            {/* Una fila entera cada uno: los 20 dígitos del CCI no caben en media columna. */}
            <div className="sm:col-span-2"><Field label="Número de cuenta" hint="Para quien paga desde el mismo banco." error={err("bankAccount")}><Input inputMode="numeric" maxLength={30} placeholder="Ej. 191-12345678-0-12" value={val("bankAccount")} onChange={(e) => set("bankAccount")({ target: { value: e.target.value.replace(/[^\d -]/g, "") } })} /></Field></div>
            <div className="sm:col-span-2"><Field label="CCI" hint="Los 20 dígitos para quien paga desde otro banco." error={err("bankCci")}><Input inputMode="numeric" maxLength={30} placeholder="Ej. 002 191 112345678012 55" value={val("bankCci")} onChange={(e) => set("bankCci")({ target: { value: e.target.value.replace(/[^\d -]/g, "") } })} /></Field></div>
            <div className="sm:col-span-2"><Field label="Política del adelanto" hint="El paciente la acepta antes de pagar." error={err("depositPolicy")}><Textarea maxLength={MAX.depositPolicy} value={val("depositPolicy")} onChange={set("depositPolicy")} /><Counter value={val("depositPolicy")} max={MAX.depositPolicy} /></Field></div>
          </div>
        </SettingsSection>

        {/* Siempre a la vista: el formulario es largo y lo de arriba (logo, fotos) se guarda solo. */}
        <div className="sticky bottom-4 z-10 mt-2 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-paper px-5 py-3 shadow-[0_12px_32px_-16px_rgba(14,26,46,0.35)]">
          <p role="status" className={cx("text-[15px] font-semibold", error ? "text-caries" : saved ? "text-ok" : dirty ? "text-wait" : "text-ink-soft")}>
            {error || (saved ? "Guardado." : dirty ? "Tienes cambios sin guardar." : "Todo está guardado.")}
          </p>
          <Button disabled={!dirty || busy} onClick={save}>{busy ? "Guardando…" : "Guardar cambios"}</Button>
        </div>
      </div>
      <PagePreview clinic={clinic} f={f} />
    </div>
  );
}

// El enlace que va en la bio de Instagram o TikTok: abre la página con la reserva ya abierta («?reservar»).
const noSub = () => () => {};
function BioLink({ slug }: { slug: string }) {
  const origin = useSyncExternalStore(noSub, () => window.location.origin, () => "");
  const link = `${origin}/c/${slug}?reservar=1`;
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Sin permiso para copiar: el enlace queda seleccionado para copiarlo a mano.
      (document.getElementById("enlace-bio") as HTMLInputElement | null)?.select();
    }
  }
  return (
    <div className="mt-5 rounded-2xl bg-enamel p-4">
      <label htmlFor="enlace-bio" className="block text-sm font-semibold">Enlace para tu bio</label>
      <p className="mt-0.5 text-sm text-ink-soft">Ponlo en la bio de tu Instagram o TikTok: quien lo toca llega directo a reservar.</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <Input id="enlace-bio" readOnly value={link} onFocus={(e) => e.target.select()} className="min-w-0 flex-1 basis-64 bg-paper text-[15px]" />
        <Button variant="soft" onClick={copy} aria-live="polite">{copied ? "Copiado" : "Copiar"}</Button>
      </div>
    </div>
  );
}

// Lo que ve el paciente arriba de tu página, con lo que vas escribiendo (aún sin guardar).
function PagePreview({ clinic, f }: { clinic: Clinic; f: ClinicFields }) {
  const photo = clinic.photos?.[0];
  const place = clinicAddress(f);
  const wa = (f.whatsappClinic ?? "").trim();
  const yape = (f.yapeNumber ?? "").trim();
  return (
    <aside className="hidden xl:block xl:sticky xl:top-8" aria-label="Vista previa de tu página">
      <p className="text-sm font-semibold text-ink-soft">Así se ve tu página</p>
      <div className="mt-2 overflow-hidden rounded-2xl border border-line bg-paper">
        <div className="aspect-[16/10] bg-enamel">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- foto subida (Storage o, en la demo, dentro del navegador)
            <img src={photo} alt="" className="h-full w-full object-cover" />
          ) : (
            <p className="grid h-full place-items-center px-8 text-center text-sm text-ink-soft">Aquí va la foto principal. Súbela en «Fotos».</p>
          )}
        </div>
        <div className="p-5">
          <ClinicLogo clinic={{ ...clinic, name: f.name?.trim() || "Tu consultorio" }} size={32} />
          <p className={cx("mt-3 font-display text-xl font-bold leading-snug", !f.tagline?.trim() && "text-ink-soft")}>{f.tagline?.trim() || "Tu frase principal"}</p>
          {place && <p className="mt-2 text-sm text-ink-soft">{place}</p>}
          <div className="mt-4 grid gap-2 text-sm font-semibold">
            <span className="grid min-h-10 place-items-center rounded-xl bg-carbon px-2 py-2 text-center leading-tight text-white">Reservar cita</span>
            {wa && <span className="grid min-h-10 place-items-center rounded-xl border border-line px-2 py-2 text-center leading-tight tabular-nums">WhatsApp {phoneLabel(wa)}</span>}
          </div>
        </div>
        {yape && (
          <p className="border-t border-line px-5 py-3 text-sm">
            <b>Yape o Plin:</b> <span className="tabular-nums">{phoneLabel(yape)}</span>{f.yapeHolder?.trim() && ` · ${f.yapeHolder.trim()}`}
          </p>
        )}
        {hasBank(f) && (
          <p className="border-t border-line px-5 py-3 text-sm">
            <b>Transferencia:</b> {f.bankName?.trim()} · {f.bankHolder?.trim()}
          </p>
        )}
      </div>
      <a href={`/c/${clinic.slug}`} target="_blank" rel="noreferrer" className="mt-3 inline-block font-semibold text-carbon underline-offset-4 hover:underline">Abrir mi página ↗</a>
    </aside>
  );
}

function ServicesEditor({ clinic }: { clinic: Clinic }) {
  const services = useLive(() => data.list("services", { clinicId: clinic.id }), [clinic.id]);
  const sorted = (services ?? []).sort((a, b) => a.order - b.order);
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <p className="max-w-[70ch] text-ink-soft">Salen en tu página con su precio y su duración. Cada tarjeta se guarda por separado.</p>
        <Button variant="soft" onClick={() => data.insert("services", { clinicId: clinic.id, name: "Nuevo servicio", description: "", price: 0, durationMin: 30, bookable: true, order: sorted.length + 1 })}>Agregar servicio</Button>
      </div>
      <div className="mt-6 grid gap-4 xl:grid-cols-2">
        {sorted.map((s) => <ServiceRow key={s.id} s={s} />)}
      </div>
      {services && sorted.length === 0 && <p className="mt-6 rounded-2xl border-2 border-dashed border-line p-6 text-ink-soft">Aún no hay servicios. Agrega los tratamientos que ofreces, con su precio.</p>}
    </div>
  );
}

function ServiceRow({ s }: { s: Service }) {
  const [f, setF] = useState(s);
  const [saved, flash] = useSaved();
  const [bad, setBad] = useState<{ field?: string; msg: string } | null>(null);
  const dirty = JSON.stringify(f) !== JSON.stringify(s);
  const err = (k: string) => (bad?.field === k ? bad.msg : null);
  async function save() {
    setBad(null);
    try {
      setF(await data.update("services", s.id, f));
      flash();
    } catch (e) {
      setBad({ field: e instanceof ValidationError ? e.field : undefined, msg: e instanceof Error ? e.message : "No se pudo guardar." });
    }
  }
  return (
    <div className="flex h-full flex-col rounded-2xl bg-paper border border-line p-5">
      <div className="grid gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2"><Field label="Servicio" error={err("name")}><Input maxLength={MAX.serviceName} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field></div>
      <Field label="Precio S/" hint="Monto total. 0 = «Precio a consultar»." error={err("price")}><Input kind="int" maxLength={String(PRICE_MAX).length} value={f.price} onChange={(e) => setF({ ...f, price: Number(e.target.value) || 0 })} /></Field>
      <Field label="Duración (min)" hint={`Entre ${MINUTES.min} y ${MINUTES.max} minutos.`} error={err("durationMin")}><Input kind="int" maxLength={3} value={f.durationMin} onChange={(e) => setF({ ...f, durationMin: Number(e.target.value) || 0 })} /></Field>
      <div className="sm:col-span-2"><Field label="Descripción" error={err("description")}><Input maxLength={MAX.serviceDescription} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field></div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[15px]">
        <label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5 accent-carbon" checked={!!f.priceFrom} onChange={(e) => setF({ ...f, priceFrom: e.target.checked })} />Mostrar “desde”</label>
        <label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5 accent-carbon" checked={f.bookable} onChange={(e) => setF({ ...f, bookable: e.target.checked })} />Se puede reservar en línea</label>
        <label className="flex items-center gap-2">
          <input type="checkbox" className="h-5 w-5 accent-carbon" checked={!!f.deposit} onChange={(e) => setF({ ...f, deposit: e.target.checked ? { type: "fijo", value: 20 } : undefined })} />Pide adelanto
        </label>
        {f.deposit && (
          <span className="flex items-center gap-2">
            <Input kind="int" maxLength={f.deposit.type === "porcentaje" ? 3 : String(PRICE_MAX).length} className="w-24 h-10" value={f.deposit.value} onChange={(e) => setF({ ...f, deposit: { ...f.deposit!, value: Number(e.target.value) || 0 } })} aria-label="Valor del adelanto" />
            <select className="h-10 rounded-xl border border-line px-2 bg-paper" value={f.deposit.type} onChange={(e) => setF({ ...f, deposit: { ...f.deposit!, type: e.target.value as "fijo" | "porcentaje" } })} aria-label="Tipo de adelanto">
              <option value="fijo">soles</option>
              <option value="porcentaje">% del precio</option>
            </select>
          </span>
        )}
      </div>
      {bad && !["name", "price", "durationMin", "description"].includes(bad.field ?? "") && <p className="mt-3 text-sm font-semibold text-caries" role="alert">{bad.msg}</p>}
      <div className="mt-auto pt-5">
        <div className="flex items-center justify-end gap-2 border-t border-line pt-4">
          <span className="mr-auto"><Saved on={saved} /></span>
          <Button size="sm" variant="danger" onClick={() => confirm(`¿Eliminar “${s.name}”?`) && data.remove("services", s.id)}>Eliminar</Button>
          <Button size="sm" disabled={!dirty} onClick={save}>Guardar</Button>
        </div>
      </div>
    </div>
  );
}

function HoursEditor({ clinic }: { clinic: Clinic }) {
  const [h, setH] = useState(clinic.hours);
  const [saved, flash] = useSaved();
  const [error, setError] = useState("");
  async function save() {
    setError("");
    try {
      await data.update("clinics", clinic.id, { hours: h });
      flash();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar.");
    }
  }
  return (
    <SettingsSection title="Horario de atención" description="Es el horario de tu página y de las reservas en línea. Si un dentista atiende en otro horario, cámbialo en la pestaña Dentistas.">
      <div className="max-w-4xl overflow-x-auto rounded-2xl border border-line bg-paper px-5 py-2">
        <HoursTable value={h} onChange={setH} />
      </div>
      <div className="mt-5 flex items-center gap-3">
        <Button onClick={save}>Guardar horario</Button>
        <Saved on={saved} />
        {error && <p className="font-semibold text-caries" role="alert">{error}</p>}
      </div>
    </SettingsSection>
  );
}

function PromosEditor({ clinic }: { clinic: Clinic }) {
  const promos = useLive(() => data.list("promotions", { clinicId: clinic.id }), [clinic.id]);
  const [f, setF] = useState({ title: "", body: "" });
  const [error, setError] = useState("");
  async function publish() {
    setError("");
    try {
      await data.insert("promotions", { clinicId: clinic.id, title: f.title, body: f.body, active: true });
      setF({ title: "", body: "" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo publicar.");
    }
  }
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_384px]">
      <div className="rounded-2xl bg-sand/60 p-5 space-y-3 lg:order-last lg:sticky lg:top-8">
        <h2 className="text-xl font-bold">Nueva promoción</h2>
        <Field label="Título"><Input maxLength={MAX.promoTitle} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Ej. Limpieza a S/ 99 todo diciembre" /></Field>
        <Field label="Detalle"><Textarea maxLength={MAX.promoBody} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /><Counter value={f.body} max={MAX.promoBody} /></Field>
        {error && <p className="text-sm font-semibold text-caries" role="alert">{error}</p>}
        <Button disabled={!f.title.trim()} onClick={publish}>Publicar promoción</Button>
        <p className="text-sm text-ink-soft">Aparece en tu página, en el asistente y en la cuenta de cada paciente.</p>
      </div>
      <section className="min-w-0" aria-labelledby="promos-publicadas">
      <h2 id="promos-publicadas" className="text-lg font-bold">Promociones publicadas</h2>
      <p className="mt-1 text-[15px] text-ink-soft">Desmarca «Activa» para dejar de mostrar una sin borrarla.</p>
      {promos && promos.length === 0 && <p className="mt-4 rounded-2xl border-2 border-dashed border-line p-6 text-ink-soft">Aún no hay promociones.</p>}
      <div className="mt-4 grid gap-3 2xl:grid-cols-2">
      {(promos ?? []).map((p) => (
        <div key={p.id} className="rounded-2xl bg-paper border border-line p-4 flex items-start justify-between gap-4">
          <div>
            <p className="font-bold">{p.title}</p>
            <p className="text-ink-soft">{p.body}</p>
          </div>
          <label className="flex items-center gap-2 whitespace-nowrap">
            <input type="checkbox" className="h-5 w-5 accent-carbon" checked={p.active} onChange={(e) => data.update("promotions", p.id, { active: e.target.checked })} />
            Activa
          </label>
        </div>
      ))}
      </div>
      </section>
    </div>
  );
}

// Preguntas frecuentes del asistente: se agregan, se editan y se eliminan. Una pregunta se edita en su
// propia tarjeta; el formulario de la derecha es solo para agregar.
type FaqDraft = { question: string; answer: string; keywords: string };
type FaqError = { field?: string; msg: string } | null;
const faqDraft = (q?: Faq): FaqDraft => ({ question: q?.question ?? "", answer: q?.answer ?? "", keywords: q?.keywords.join(", ") ?? "" });
const faqRow = (f: FaqDraft) => ({ question: f.question, answer: f.answer, keywords: f.keywords.split(",") });
const faqReady = (f: FaqDraft) => !!(f.question.trim() && f.answer.trim() && f.keywords.trim());
const faqError = (e: unknown, fallback: string): FaqError => ({ field: e instanceof ValidationError ? e.field : undefined, msg: e instanceof Error ? e.message : fallback });
const FAQ_FIELDS = ["question", "answer", "keywords"];

function FaqFields({ f, setF, bad, autoFocus }: { f: FaqDraft; setF: (f: FaqDraft) => void; bad: FaqError; autoFocus?: boolean }) {
  const err = (k: string) => (bad?.field === k ? bad.msg : null);
  return (
    <>
      <Field label="Pregunta" error={err("question")}><Input autoFocus={autoFocus} maxLength={MAX.faqQuestion} value={f.question} onChange={(e) => setF({ ...f, question: e.target.value })} /></Field>
      <Field label="Respuesta" error={err("answer")}><Textarea maxLength={MAX.faqAnswer} value={f.answer} onChange={(e) => setF({ ...f, answer: e.target.value })} /><Counter value={f.answer} max={MAX.faqAnswer} /></Field>
      <Field label="Palabras clave" hint="Separadas por comas. Ej: brackets, frenillos, ortodoncia" error={err("keywords")}><Input maxLength={MAX.faqKeywords} value={f.keywords} onChange={(e) => setF({ ...f, keywords: e.target.value })} /></Field>
      {bad && !FAQ_FIELDS.includes(bad.field ?? "") && <p className="text-sm font-semibold text-caries" role="alert">{bad.msg}</p>}
    </>
  );
}

function FaqEditor({ clinic }: { clinic: Clinic }) {
  const faqs = useLive(() => data.list("faqs", { clinicId: clinic.id }), [clinic.id]);
  const [f, setF] = useState(faqDraft());
  const [bad, setBad] = useState<FaqError>(null);
  async function add() {
    setBad(null);
    try {
      await data.insert("faqs", { clinicId: clinic.id, ...faqRow(f) });
      setF(faqDraft());
    } catch (e) {
      setBad(faqError(e, "No se pudo agregar."));
    }
  }
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_384px]">
      <section className="min-w-0 space-y-4" aria-labelledby="faqs-titulo">
        <div>
          <h2 id="faqs-titulo" className="text-lg font-bold">Preguntas frecuentes</h2>
          <p className="mt-1 text-[15px] text-ink-soft">El asistente responde estas preguntas cuando el paciente escribe alguna de las palabras clave. Lo demás lo resuelve con el menú.</p>
        </div>
        {faqs && faqs.length === 0 && <p className="rounded-2xl border-2 border-dashed border-line p-6 text-ink-soft">Aún no hay preguntas. Agrega las que más te hacen por WhatsApp.</p>}
        {(faqs ?? []).map((q) => <FaqRow key={q.id} q={q} />)}
      </section>
      <div className="rounded-2xl bg-paper border border-line p-5 space-y-3 lg:sticky lg:top-8">
        <h2 className="text-xl font-bold">Agregar pregunta frecuente</h2>
        <FaqFields f={f} setF={setF} bad={bad} />
        <Button disabled={!faqReady(f)} onClick={add}>Agregar</Button>
      </div>
    </div>
  );
}

function FaqRow({ q }: { q: Faq }) {
  const [f, setF] = useState<FaqDraft | null>(null); // null: se ve la pregunta; con datos: se está editando
  const [bad, setBad] = useState<FaqError>(null);
  const [busy, setBusy] = useState(false);
  const [saved, flash] = useSaved();
  const editBtn = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  // Al cerrar el formulario (guardar o cancelar), el foco vuelve a «Editar» para quien usa el teclado.
  useEffect(() => {
    if (f) wasEditing.current = true;
    else if (wasEditing.current) {
      wasEditing.current = false;
      editBtn.current?.focus();
    }
  }, [f]);
  const close = () => {
    setF(null);
    setBad(null);
  };
  async function save() {
    if (!f) return;
    setBad(null);
    setBusy(true);
    try {
      await data.update("faqs", q.id, faqRow(f));
      close();
      flash();
    } catch (e) {
      setBad(faqError(e, "No se pudo guardar."));
    } finally {
      setBusy(false);
    }
  }
  if (f) {
    const dirty = JSON.stringify(f) !== JSON.stringify(faqDraft(q));
    return (
      <div className="rounded-2xl bg-paper border-2 border-carbon p-4 space-y-3" role="group" aria-label={`Editar «${q.question}»`}>
        <FaqFields f={f} setF={setF} bad={bad} autoFocus />
        <div className="flex justify-end gap-2 border-t border-line pt-3">
          <Button size="sm" variant="ghost" onClick={close}>Cancelar</Button>
          <Button size="sm" disabled={!dirty || !faqReady(f) || busy} onClick={save}>{busy ? "Guardando…" : "Guardar"}</Button>
        </div>
      </div>
    );
  }
  return (
    <div className="rounded-2xl bg-paper border border-line p-4">
      <div className="flex justify-between gap-4">
        <p className="font-bold">{q.question}</p>
        <div className="flex shrink-0 items-start gap-4 text-sm font-semibold">
          <button ref={editBtn} type="button" className="-my-2 py-2 text-carbon hover:underline underline-offset-4" aria-label={`Editar «${q.question}»`} onClick={() => setF(faqDraft(q))}>Editar</button>
          <button type="button" className="-my-2 py-2 text-caries hover:underline underline-offset-4" aria-label={`Eliminar «${q.question}»`} onClick={() => confirm(`¿Eliminar «${q.question}»?`) && data.remove("faqs", q.id)}>Eliminar</button>
        </div>
      </div>
      <p className="mt-1">{q.answer}</p>
      <p className="mt-2 text-sm text-ink-soft">Palabras clave: {q.keywords.join(", ")}</p>
      {saved && <p className="mt-2 text-sm"><Saved on={saved} /></p>}
    </div>
  );
}

function PlanView({ clinic }: { clinic: Clinic }) {
  return (
    <SettingsSection title={`Plan ${cap(clinic.plan)}`} description="Es el plan con el que funciona tu consultorio. Para activar módulos Pro, habla con quien administra tu sistema.">
      <ul className="grid gap-x-10 border-t border-line md:grid-cols-2">
        {(Object.keys(FEATURES) as FeatureKey[]).map((k) => {
          const f = FEATURES[k];
          const on = clinic.features[k];
          return (
            <li key={k} className="border-b border-line py-3.5 flex items-start justify-between gap-4">
              <div>
                <p className="font-semibold flex items-center gap-2">{f.label} {f.plan === "pro" && <ProBadge />}{!f.ready && <span className="text-xs text-ink-soft">(próximamente)</span>}</p>
                <p className="text-ink-soft text-[15px]">{f.description}</p>
              </div>
              <span className={cx("text-sm font-semibold whitespace-nowrap", on ? "text-ok" : "text-ink-soft")}>{on ? "Activo" : "No incluido"}</span>
            </li>
          );
        })}
      </ul>
    </SettingsSection>
  );
}

function LogoEditor({ clinic }: { clinic: Clinic }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function upload(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = ""; // permite volver a elegir el mismo archivo
    if (!file) return;
    setError("");
    // El SVG se sube tal cual (no se comprime): el almacenamiento acepta hasta 2 MB por archivo.
    if (file.type === "image/svg+xml" && file.size > 2 * 1024 * 1024) return setError("Ese SVG pesa más de 2 MB. Usa uno más liviano o un PNG.");
    setBusy(true);
    try {
      const url = await data.upload(file, `logos/${clinic.id}`);
      await data.update("clinics", clinic.id, { logoUrl: url });
    } catch {
      setError("No se pudo subir el logo. Prueba con un PNG, JPG o SVG.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="rounded-2xl bg-paper border border-line p-5 flex flex-wrap items-center gap-5">
      <div className="text-xl"><ClinicLogo clinic={clinic} size={56} /></div>
      <div className="flex-1 min-w-56">
        <p className="font-semibold">Logo</p>
        <p className="text-sm text-ink-soft">
          {clinic.logoUrl ? "Usas tu propio logo." : "Este logo se creó para tu consultorio: la pieza del odontograma con tu propia combinación de caras. Puedes cambiarlo por el tuyo."}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <label className="min-h-11 px-4 py-2 rounded-xl bg-carbon text-white font-semibold grid place-items-center text-center leading-tight cursor-pointer">
          {busy ? "Subiendo…" : clinic.logoUrl ? "Cambiar logo" : "Subir mi logo"}
          <input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" className="sr-only" disabled={busy} onChange={(e) => upload(e.currentTarget)} />
        </label>
        {clinic.logoUrl && (
          <Button variant="ghost" onClick={() => data.update("clinics", clinic.id, { logoUrl: undefined })}>
            <LogoMark seed={clinic.slug} size={22} /> Usar el logo generado
          </Button>
        )}
      </div>
      {error && <p role="alert" className="w-full text-[15px] text-caries">{error}</p>}
    </div>
  );
}

// Fotos de la página pública ("Así es el consultorio"). Las sube y las quita solo el dentista a cargo.
function PhotosEditor({ clinic }: { clinic: Clinic }) {
  const photos = clinic.photos ?? [];
  const room = MAX_CLINIC_PHOTOS - photos.length;
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const save = (next: string[]) => data.update("clinics", clinic.id, { photos: next });

  async function add(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    input.value = ""; // permite volver a elegir la misma foto
    if (!files.length || room <= 0) return;
    const picked = files.slice(0, room);
    const notes = files.length > room ? [`Caben ${MAX_CLINIC_PHOTOS} fotos: subimos ${picked.length} y dejamos ${files.length - picked.length}.`] : [];
    const urls: string[] = [];
    for (const [i, file] of picked.entries()) {
      setBusy(picked.length > 1 ? `Subiendo ${i + 1} de ${picked.length}…` : "Subiendo…");
      try {
        urls.push(await data.upload(file, `fotos/${clinic.id}`));
      } catch {
        notes.push(`“${file.name}” no se pudo subir. Prueba con una foto JPG o PNG.`);
      }
    }
    if (urls.length) {
      try {
        const current = (await data.get("clinics", clinic.id))?.photos ?? photos; // por si cambió en otra pestaña
        await save([...current, ...urls].slice(0, MAX_CLINIC_PHOTOS));
      } catch {
        notes.push("No se pudieron guardar las fotos. Vuelve a intentarlo.");
      }
    }
    setNote(notes.join(" "));
    setBusy(null);
  }

  async function drop(i: number) {
    if (!confirm("¿Quitar esta foto de tu página? Se borra y no se puede recuperar.")) return;
    setBusy("Quitando…");
    setNote("");
    try {
      await save(photos.filter((_, j) => j !== i));
      // Ya no sale en la página; si borrar el archivo falla, solo queda guardado sin usarse.
      await data.removeFile(photos[i]).catch((e) => console.warn("No se pudo borrar el archivo de la foto", e));
    } catch {
      setNote("No se pudo quitar la foto. Vuelve a intentarlo.");
    }
    setBusy(null);
  }

  return (
    <div className="rounded-2xl bg-paper border border-line p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="font-semibold">Fotos del consultorio <span className="font-normal text-ink-soft tabular-nums">· {photos.length} de {MAX_CLINIC_PHOTOS}</span></p>
        <label className={cx("min-h-11 px-4 py-2 rounded-xl bg-carbon text-white font-semibold grid place-items-center text-center leading-tight", busy || room <= 0 ? "opacity-50 cursor-not-allowed" : "cursor-pointer hover:bg-carbon-deep")}>
          {busy ?? (room <= 0 ? `Ya tienes las ${MAX_CLINIC_PHOTOS}` : photos.length ? "Agregar fotos" : "Subir fotos")}
          <input type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={!!busy || room <= 0} onChange={(e) => add(e.currentTarget)} />
        </label>
      </div>
      {note && <p role="alert" className="mt-3 text-[15px] text-caries">{note}</p>}
      {photos.length === 0 ? (
        <p className="mt-4 rounded-xl border-2 border-dashed border-line p-5 text-ink-soft">
          Sube la fachada, la sala de espera y el sillón. Es lo primero que mira un paciente que todavía no te conoce.
        </p>
      ) : (
        <ul className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {photos.map((url, i) => (
            <li key={`${i}:${url.slice(-40)}`}>
              <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-enamel">
                {/* eslint-disable-next-line @next/next/no-img-element -- foto subida (Storage o, en la demo, dentro del navegador) */}
                <img src={url} alt={`Foto ${i + 1}${i === 0 ? ", la principal" : ""}`} className="h-full w-full object-cover" />
                {i === 0 && <span className="absolute left-2 top-2 rounded-md bg-carbon px-2 py-0.5 text-xs font-semibold text-white">Principal</span>}
              </div>
              <div className="mt-1 flex items-center text-sm font-semibold">
                {i > 0 && (
                  <button type="button" disabled={!!busy} onClick={() => save([url, ...photos.filter((_, j) => j !== i)])} className="min-h-9 text-carbon hover:underline disabled:opacity-50 py-2 leading-tight text-center">
                    Hacer principal
                  </button>
                )}
                <button type="button" disabled={!!busy} onClick={() => drop(i)} className="ml-auto min-h-9 text-caries hover:underline disabled:opacity-50 py-2 leading-tight text-center">
                  Quitar
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
