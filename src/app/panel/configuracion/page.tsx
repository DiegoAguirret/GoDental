"use client";

import { useState } from "react";
import { data, useLive } from "@/core/data";
import { FEATURES } from "@/core/features";
import { MAX_CLINIC_PHOTOS, type Clinic, type FeatureKey, type Service } from "@/core/types";
import { Button, Field, Input, ProBadge, Textarea, cx } from "@/components/ui";
import { usePanelClinic } from "@/modules/panel/PanelShell";
import { useAccess } from "@/modules/panel/AuthGate";
import { TeamEditor } from "@/modules/panel/TeamEditor";
import { canManage } from "@/core/data/adapter";
import Link from "next/link";
import { ClinicLogo, LogoMark } from "@/components/ClinicLogo";

type Tab = "consultorio" | "servicios" | "horario" | "promos" | "asistente" | "equipo" | "plan";
const TABS: { id: Tab; label: string }[] = [
  { id: "consultorio", label: "Consultorio" },
  { id: "servicios", label: "Servicios y precios" },
  { id: "horario", label: "Horario" },
  { id: "promos", label: "Promociones" },
  { id: "asistente", label: "Asistente" },
  { id: "equipo", label: "Equipo" },
  { id: "plan", label: "Mi plan" },
];
const DAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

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
        <Link href="/panel" className="mt-6 inline-flex h-11 items-center rounded-xl bg-carbon px-4 font-semibold text-white">Ir a la agenda</Link>
      </div>
    );
  return (
    <div className={tab === "equipo" ? "max-w-5xl" : "max-w-4xl"}>
      <h1 className="text-4xl font-bold">Configuración</h1>
      <p className="mt-2 text-ink-soft">Todo lo que cambies aquí se ve al instante en tu página y en el asistente. No hace falta tocar código.</p>
      <nav className="mt-6 flex gap-1 border-b border-line overflow-x-auto" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={cx("px-4 py-3 font-semibold border-b-2 -mb-px whitespace-nowrap", tab === t.id ? "border-carbon text-carbon" : "border-transparent text-ink-soft hover:text-ink")}>{t.label}</button>
        ))}
      </nav>
      <div className="mt-6">
        {tab === "consultorio" && <ClinicForm clinic={clinic} />}
        {tab === "servicios" && <ServicesEditor clinic={clinic} />}
        {tab === "horario" && <HoursEditor clinic={clinic} />}
        {tab === "promos" && <PromosEditor clinic={clinic} />}
        {tab === "asistente" && <FaqEditor clinic={clinic} />}
        {tab === "equipo" && <TeamEditor clinic={clinic} />}
        {tab === "plan" && <PlanView clinic={clinic} />}
      </div>
    </div>
  );
}

// Lo que se edita en este formulario. Se guarda solo esto, así no pisa el logo ni las fotos que se cambiaron aparte.
const CLINIC_FIELDS = ["name", "district", "tagline", "address", "mapQuery", "whatsappClinic", "whatsappDoctor", "yapeNumber", "yapeHolder", "depositPolicy"] as const;
type ClinicFields = Pick<Clinic, (typeof CLINIC_FIELDS)[number]>;
const clinicFields = (c: Clinic) => Object.fromEntries(CLINIC_FIELDS.map((k) => [k, c[k]])) as ClinicFields;

function ClinicForm({ clinic }: { clinic: Clinic }) {
  const [f, setF] = useState(() => clinicFields(clinic));
  const [saved, flash] = useSaved();
  const set = (k: keyof ClinicFields) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="grid sm:grid-cols-2 gap-4 max-w-3xl">
      <div className="sm:col-span-2"><LogoEditor clinic={clinic} /></div>
      <div className="sm:col-span-2"><PhotosEditor clinic={clinic} /></div>
      <Field label="Nombre del consultorio"><Input value={f.name} onChange={set("name")} /></Field>
      <Field label="Distrito"><Input value={f.district} onChange={set("district")} /></Field>
      <div className="sm:col-span-2"><Field label="Frase principal de tu página"><Input value={f.tagline} onChange={set("tagline")} /></Field></div>
      <div className="sm:col-span-2"><Field label="Dirección"><Input value={f.address} onChange={set("address")} /></Field></div>
      <div className="sm:col-span-2"><Field label="Búsqueda para el mapa" hint="Escribe lo que pondrías en Google Maps para encontrarte."><Input value={f.mapQuery} onChange={set("mapQuery")} /></Field></div>
      <Field label="WhatsApp del consultorio" hint="Recibe las consultas e información."><Input value={f.whatsappClinic} onChange={set("whatsappClinic")} /></Field>
      <Field label="WhatsApp personal del doctor" hint="Solo para “Hablar con el doctor”."><Input value={f.whatsappDoctor} onChange={set("whatsappDoctor")} /></Field>
      <Field label="Número de Yape/Plin"><Input value={f.yapeNumber} onChange={set("yapeNumber")} /></Field>
      <Field label="Titular del Yape"><Input value={f.yapeHolder} onChange={set("yapeHolder")} /></Field>
      <div className="sm:col-span-2"><Field label="Política del adelanto" hint="El paciente la acepta antes de pagar."><Textarea value={f.depositPolicy} onChange={set("depositPolicy")} /></Field></div>
      <div className="sm:col-span-2 flex items-center gap-3">
        <Button onClick={async () => { await data.update("clinics", clinic.id, f); flash(); }}>Guardar cambios</Button>
        <Saved on={saved} />
      </div>
    </div>
  );
}

function ServicesEditor({ clinic }: { clinic: Clinic }) {
  const services = useLive(() => data.list("services", { clinicId: clinic.id }), [clinic.id]);
  const sorted = (services ?? []).sort((a, b) => a.order - b.order);
  return (
    <div className="space-y-3">
      {sorted.map((s) => <ServiceRow key={s.id} s={s} />)}
      <Button variant="soft" onClick={() => data.insert("services", { clinicId: clinic.id, name: "Nuevo servicio", description: "", price: 0, durationMin: 30, bookable: true, order: sorted.length + 1 })}>Agregar servicio</Button>
    </div>
  );
}

function ServiceRow({ s }: { s: Service }) {
  const [f, setF] = useState(s);
  const [saved, flash] = useSaved();
  const dirty = JSON.stringify(f) !== JSON.stringify(s);
  return (
    <div className="rounded-2xl bg-paper border border-line p-4 grid sm:grid-cols-[2fr_1fr_1fr] gap-3">
      <Field label="Servicio"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label="Precio S/" hint="Monto total. 0 = «Precio a consultar»."><Input inputMode="decimal" value={f.price} onChange={(e) => setF({ ...f, price: Number(e.target.value) || 0 })} /></Field>
      <Field label="Duración (min)"><Input inputMode="numeric" value={f.durationMin} onChange={(e) => setF({ ...f, durationMin: Number(e.target.value) || 0 })} /></Field>
      <div className="sm:col-span-3"><Field label="Descripción"><Input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field></div>
      <div className="sm:col-span-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[15px]">
        <label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5 accent-carbon" checked={!!f.priceFrom} onChange={(e) => setF({ ...f, priceFrom: e.target.checked })} />Mostrar “desde”</label>
        <label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5 accent-carbon" checked={f.bookable} onChange={(e) => setF({ ...f, bookable: e.target.checked })} />Se puede reservar en línea</label>
        <label className="flex items-center gap-2">
          <input type="checkbox" className="h-5 w-5 accent-carbon" checked={!!f.deposit} onChange={(e) => setF({ ...f, deposit: e.target.checked ? { type: "fijo", value: 20 } : undefined })} />Pide adelanto
        </label>
        {f.deposit && (
          <span className="flex items-center gap-2">
            <Input className="w-24 h-10" inputMode="numeric" value={f.deposit.value} onChange={(e) => setF({ ...f, deposit: { ...f.deposit!, value: Number(e.target.value) || 0 } })} aria-label="Valor del adelanto" />
            <select className="h-10 rounded-xl border border-line px-2 bg-paper" value={f.deposit.type} onChange={(e) => setF({ ...f, deposit: { ...f.deposit!, type: e.target.value as "fijo" | "porcentaje" } })} aria-label="Tipo de adelanto">
              <option value="fijo">soles</option>
              <option value="porcentaje">% del precio</option>
            </select>
          </span>
        )}
        <span className="ml-auto flex items-center gap-2">
          <Saved on={saved} />
          <Button size="sm" variant="danger" onClick={() => confirm(`¿Eliminar “${s.name}”?`) && data.remove("services", s.id)}>Eliminar</Button>
          <Button size="sm" disabled={!dirty} onClick={async () => { await data.update("services", s.id, f); flash(); }}>Guardar</Button>
        </span>
      </div>
    </div>
  );
}

function HoursEditor({ clinic }: { clinic: Clinic }) {
  const [h, setH] = useState(clinic.hours);
  const [saved, flash] = useSaved();
  return (
    <div className="max-w-2xl">
      <table className="w-full text-left">
        <thead className="text-sm text-ink-soft"><tr><th className="py-2">Día</th><th>Abre</th><th>Cierra</th><th>Refrigerio</th></tr></thead>
        <tbody>
          {[1, 2, 3, 4, 5, 6, 0].map((d) => {
            const v = h[d];
            const upd = (patch: Partial<NonNullable<typeof v>>) => setH({ ...h, [d]: { ...(v ?? { open: "09:00", close: "18:00" }), ...patch } });
            return (
              <tr key={d} className="border-t border-line">
                <td className="py-2.5">
                  <label className="flex items-center gap-2 font-semibold">
                    <input type="checkbox" className="h-5 w-5 accent-carbon" checked={!!v} onChange={(e) => setH({ ...h, [d]: e.target.checked ? { open: "09:00", close: "18:00" } : null })} />
                    {DAYS[d]}
                  </label>
                </td>
                <td>{v && <input type="time" className="h-10 rounded-lg border border-line px-2" value={v.open} onChange={(e) => upd({ open: e.target.value })} />}</td>
                <td>{v && <input type="time" className="h-10 rounded-lg border border-line px-2" value={v.close} onChange={(e) => upd({ close: e.target.value })} />}</td>
                <td className="whitespace-nowrap">{v && (<><input type="time" className="h-10 rounded-lg border border-line px-2" value={v.breakStart ?? ""} onChange={(e) => upd({ breakStart: e.target.value || undefined })} aria-label="Inicio refrigerio" /> – <input type="time" className="h-10 rounded-lg border border-line px-2" value={v.breakEnd ?? ""} onChange={(e) => upd({ breakEnd: e.target.value || undefined })} aria-label="Fin refrigerio" /></>)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="mt-5 flex items-center gap-3">
        <Button onClick={async () => { await data.update("clinics", clinic.id, { hours: h }); flash(); }}>Guardar horario</Button>
        <Saved on={saved} />
      </div>
    </div>
  );
}

function PromosEditor({ clinic }: { clinic: Clinic }) {
  const promos = useLive(() => data.list("promotions", { clinicId: clinic.id }), [clinic.id]);
  const [f, setF] = useState({ title: "", body: "" });
  return (
    <div className="max-w-3xl space-y-4">
      <div className="rounded-2xl bg-sand/60 p-5 space-y-3">
        <h2 className="text-xl font-bold">Nueva promoción</h2>
        <Field label="Título"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Ej. Limpieza a S/ 99 todo diciembre" /></Field>
        <Field label="Detalle"><Textarea value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field>
        <Button disabled={!f.title.trim()} onClick={async () => { await data.insert("promotions", { clinicId: clinic.id, title: f.title.trim(), body: f.body.trim(), active: true }); setF({ title: "", body: "" }); }}>Publicar promoción</Button>
        <p className="text-sm text-ink-soft">Aparece en tu página, en el asistente y en la cuenta de cada paciente.</p>
      </div>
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
  );
}

function FaqEditor({ clinic }: { clinic: Clinic }) {
  const faqs = useLive(() => data.list("faqs", { clinicId: clinic.id }), [clinic.id]);
  const [f, setF] = useState({ question: "", answer: "", keywords: "" });
  return (
    <div className="max-w-3xl space-y-4">
      <p className="text-ink-soft">El asistente responde estas preguntas cuando el paciente escribe alguna de las palabras clave. Lo demás lo resuelve con el menú.</p>
      {(faqs ?? []).map((q) => (
        <div key={q.id} className="rounded-2xl bg-paper border border-line p-4">
          <div className="flex justify-between gap-4">
            <p className="font-bold">{q.question}</p>
            <button className="text-caries font-semibold text-sm" onClick={() => data.remove("faqs", q.id)}>Eliminar</button>
          </div>
          <p className="mt-1">{q.answer}</p>
          <p className="mt-2 text-sm text-ink-soft">Palabras clave: {q.keywords.join(", ")}</p>
        </div>
      ))}
      <div className="rounded-2xl border-2 border-dashed border-line p-5 space-y-3">
        <h2 className="text-xl font-bold">Agregar pregunta frecuente</h2>
        <Field label="Pregunta"><Input value={f.question} onChange={(e) => setF({ ...f, question: e.target.value })} /></Field>
        <Field label="Respuesta"><Textarea value={f.answer} onChange={(e) => setF({ ...f, answer: e.target.value })} /></Field>
        <Field label="Palabras clave" hint="Separadas por comas. Ej: brackets, frenillos, ortodoncia"><Input value={f.keywords} onChange={(e) => setF({ ...f, keywords: e.target.value })} /></Field>
        <Button disabled={!f.question.trim() || !f.answer.trim() || !f.keywords.trim()} onClick={async () => { await data.insert("faqs", { clinicId: clinic.id, question: f.question.trim(), answer: f.answer.trim(), keywords: f.keywords.split(",").map((k) => k.trim()).filter(Boolean) }); setF({ question: "", answer: "", keywords: "" }); }}>Agregar</Button>
      </div>
    </div>
  );
}

function PlanView({ clinic }: { clinic: Clinic }) {
  return (
    <div className="max-w-3xl">
      <p className="text-lg">Plan actual: <b className="capitalize">{clinic.plan}</b></p>
      <ul className="mt-4 divide-y divide-line border-y border-line">
        {(Object.keys(FEATURES) as FeatureKey[]).map((k) => {
          const f = FEATURES[k];
          const on = clinic.features[k];
          return (
            <li key={k} className="py-3.5 flex items-start justify-between gap-4">
              <div>
                <p className="font-semibold flex items-center gap-2">{f.label} {f.plan === "pro" && <ProBadge />}{!f.ready && <span className="text-xs text-ink-soft">(próximamente)</span>}</p>
                <p className="text-ink-soft text-[15px]">{f.description}</p>
              </div>
              <span className={cx("text-sm font-semibold whitespace-nowrap", on ? "text-ok" : "text-ink-soft")}>{on ? "Activo" : "No incluido"}</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-ink-soft">Para activar módulos Pro, habla con quien administra tu sistema.</p>
    </div>
  );
}

function LogoEditor({ clinic }: { clinic: Clinic }) {
  const [busy, setBusy] = useState(false);
  async function upload(file?: File) {
    if (!file) return;
    setBusy(true);
    const url = await data.upload(file, `logos/${clinic.id}`);
    await data.update("clinics", clinic.id, { logoUrl: url });
    setBusy(false);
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
        <label className="h-11 px-4 rounded-xl bg-carbon text-white font-semibold grid place-items-center cursor-pointer">
          {busy ? "Subiendo…" : clinic.logoUrl ? "Cambiar logo" : "Subir mi logo"}
          <input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} />
        </label>
        {clinic.logoUrl && (
          <Button variant="ghost" onClick={() => data.update("clinics", clinic.id, { logoUrl: undefined })}>
            <LogoMark seed={clinic.slug} size={22} /> Usar el logo generado
          </Button>
        )}
      </div>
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
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-md">
          <p className="font-semibold">Fotos del consultorio <span className="font-normal text-ink-soft tabular-nums">· {photos.length} de {MAX_CLINIC_PHOTOS}</span></p>
          <p className="text-sm text-ink-soft">Salen en tu página, en “Así es el consultorio”. La primera es la principal y se ve más grande.</p>
        </div>
        <label className={cx("h-11 px-4 rounded-xl bg-carbon text-white font-semibold grid place-items-center", busy || room <= 0 ? "opacity-50 cursor-not-allowed" : "cursor-pointer hover:bg-carbon-deep")}>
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
        <ul className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {photos.map((url, i) => (
            <li key={`${i}:${url.slice(-40)}`}>
              <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-enamel">
                {/* eslint-disable-next-line @next/next/no-img-element -- foto subida (Storage o, en la demo, dentro del navegador) */}
                <img src={url} alt={`Foto ${i + 1}${i === 0 ? ", la principal" : ""}`} className="h-full w-full object-cover" />
                {i === 0 && <span className="absolute left-2 top-2 rounded-md bg-carbon px-2 py-0.5 text-xs font-semibold text-white">Principal</span>}
              </div>
              <div className="mt-1 flex items-center text-sm font-semibold">
                {i > 0 && (
                  <button type="button" disabled={!!busy} onClick={() => save([url, ...photos.filter((_, j) => j !== i)])} className="h-9 text-carbon hover:underline disabled:opacity-50">
                    Hacer principal
                  </button>
                )}
                <button type="button" disabled={!!busy} onClick={() => drop(i)} className="ml-auto h-9 text-caries hover:underline disabled:opacity-50">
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
