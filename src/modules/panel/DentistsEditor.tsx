"use client";

import { useState } from "react";
import { data, useLive } from "@/core/data";
import type { Clinic, Dentist, Service } from "@/core/types";
import { Button, Field, Input, cx } from "@/components/ui";
import { DentistAvatar } from "@/components/DentistBadge";
import { DENTIST_COLORS } from "@/modules/scheduling/service";
import { HoursTable } from "./HoursTable";
import { MAX } from "@/core/validate";
import { PLAN_LIMITS, limitReached, planName } from "@/core/plans";

// Los dentistas del consultorio. Con al menos uno, cada dentista tiene su agenda y el paciente elige con quién.
export function DentistsEditor({ clinic }: { clinic: Clinic }) {
  const dentists = useLive(() => data.list("dentists", { clinicId: clinic.id }), [clinic.id]);
  const services = useLive(() => data.list("services", { clinicId: clinic.id }), [clinic.id]);
  const sorted = [...(dentists ?? [])].sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt));
  // «Agregar dentista» abre una ficha en blanco que se guarda recién con «Guardar»: así no quedan fichas vacías
  // y no se abre otra mientras haya una sin terminar. Cada plan tiene su tope (core/plans).
  const [draft, setDraft] = useState<Dentist | null>(null);
  const limit = PLAN_LIMITS[clinic.plan].dentists;
  const full = sorted.length >= limit;

  function add() {
    const color = DENTIST_COLORS.find((c) => !sorted.some((d) => d.color === c)) ?? DENTIST_COLORS[sorted.length % DENTIST_COLORS.length];
    setDraft({ id: "", createdAt: "", clinicId: clinic.id, name: "", specialty: "", color, serviceIds: [], bookable: true, active: true, order: (sorted.at(-1)?.order ?? 0) + 1 });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="max-w-[75ch] text-[15px] leading-relaxed">
        <p>
          <b>Con dentistas cargados, cada uno tiene su agenda.</b> La página deja que el paciente elija con quién atenderse (o «el primero disponible») y ofrece la misma hora una vez por dentista.
        </p>
        <p className="mt-1 text-ink-soft">Sin dentistas, el consultorio tiene una sola agenda y una cita por horario.</p>
      </div>
      <div className="flex flex-col items-end gap-1">
        <Button variant="soft" onClick={add} disabled={!dentists || !!draft || full}>Agregar dentista</Button>
        {dentists && <p className="text-sm text-ink-soft tabular-nums">{sorted.length} de {limit} · plan {planName(clinic.plan)}</p>}
      </div>
      </div>
      {full && <p className="rounded-xl bg-wait-soft px-4 py-3 text-[15px] font-semibold text-wait" role="status">{limitReached(clinic.plan, "dentists")}</p>}
      {draft && !full && <p className="text-[15px] text-ink-soft" role="status">Completa y guarda la ficha nueva antes de agregar otra.</p>}
      <div className="grid gap-4 2xl:grid-cols-2">
        {sorted.map((d) => (
          <DentistRow key={d.id} d={d} clinic={clinic} services={(services ?? []).sort((a, b) => a.order - b.order)} />
        ))}
        {draft && <DentistRow key="nuevo" d={draft} isNew onClose={() => setDraft(null)} clinic={clinic} services={(services ?? []).sort((a, b) => a.order - b.order)} />}
      </div>
      {dentists && sorted.length === 0 && !draft && <p className="rounded-xl border-2 border-dashed border-line p-5 text-ink-soft">Aún no hay dentistas. Agrega a cada uno, incluido tú.</p>}
    </div>
  );
}

function DentistRow({ d, clinic, services, isNew, onClose }: { d: Dentist; clinic: Clinic; services: Service[]; isNew?: boolean; onClose?: () => void }) {
  const [f, setF] = useState(d);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const dirty = isNew || JSON.stringify(f) !== JSON.stringify(d);
  const some = f.serviceIds.length > 0;

  async function save() {
    setError("");
    try {
      if (isNew) {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { id: _id, createdAt: _at, ...row } = f;
        await data.insert("dentists", row);
        onClose?.();
        return;
      }
      setF(await data.update("dentists", d.id, f));
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar.");
    }
  }

  function remove() {
    const msg = `¿Eliminar a ${d.name}? Sus citas quedan sin dentista asignado.\n\nSi solo dejó de atender, mejor desmarca «Atiende actualmente»: así se guarda quién atendió cada cita.`;
    if (!confirm(msg)) return;
    data.remove("dentists", d.id);
    if (d.photo) data.removeFile(d.photo).catch((e) => console.warn("No se pudo borrar la foto", e));
  }

  // La foto se guarda apenas se sube (como el logo). En una ficha nueva, se guarda con la ficha.
  const [photoBusy, setPhotoBusy] = useState(false);
  async function uploadPhoto(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = ""; // permite volver a elegir el mismo archivo
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return setError("La foto debe ser JPG, PNG o WebP.");
    setError("");
    setPhotoBusy(true);
    try {
      const url = await data.upload(file, `fotos/${clinic.id}`);
      const old = f.photo;
      setF((x) => ({ ...x, photo: url }));
      if (!isNew) await data.update("dentists", d.id, { photo: url });
      if (old) data.removeFile(old).catch(() => {}); // la foto reemplazada ya no se usa
    } catch {
      setError("No se pudo subir la foto. Prueba con otra en JPG o PNG.");
    } finally {
      setPhotoBusy(false);
    }
  }
  async function removePhoto() {
    const old = f.photo;
    if (!old) return;
    setF((x) => ({ ...x, photo: undefined }));
    if (!isNew) await data.update("dentists", d.id, { photo: undefined });
    data.removeFile(old).catch(() => {});
  }

  return (
    <div className={cx("flex h-full flex-col rounded-2xl border border-line bg-paper p-5", !f.active && "opacity-75")}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <DentistAvatar dentist={f} size={64} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-bold">{f.name || (isNew ? "Nuevo dentista" : "Sin nombre")}</p>
          <p className="truncate text-[15px] text-ink-soft">{f.active ? f.specialty || "Sin especialidad" : "Ya no atiende"}</p>
        </div>
        <div className="flex gap-2">
          <label className={cx("grid min-h-9 cursor-pointer place-items-center rounded-xl border border-line px-3 py-1.5 text-center text-sm font-semibold leading-tight hover:bg-ink/5", photoBusy && "opacity-60")}>
            {photoBusy ? "Subiendo…" : f.photo ? "Cambiar foto" : "Subir foto"}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={photoBusy} onChange={(e) => uploadPhoto(e.currentTarget)} />
          </label>
          {f.photo && !photoBusy && <Button size="sm" variant="ghost" onClick={removePhoto}>Quitar</Button>}
        </div>
      </div>
      {!f.photo && <p className="mt-2 text-sm text-ink-soft">Con foto, sale en «Quién te atiende» de tu página. Mejor de frente, con buena luz y el rostro centrado.</p>}

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="Nombre" hint="Como lo verá el paciente. Ej. Dra. Ana Torres">
          <Input value={f.name} maxLength={MAX.dentistName} autoFocus={isNew} placeholder="Ej. Dra. Ana Torres" onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="Especialidad">
          <Input value={f.specialty} maxLength={MAX.specialty} placeholder="Ej. Ortodoncia" onChange={(e) => setF({ ...f, specialty: e.target.value })} />
        </Field>
      </div>

      <fieldset className="mt-4">
        <legend className="text-[15px] font-semibold">Color en la agenda</legend>
        <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Color en la agenda">
          {DENTIST_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={f.color === c}
              aria-label={`Color ${c}`}
              onClick={() => setF({ ...f, color: c })}
              className={cx("h-9 w-9 rounded-full ring-offset-2 ring-offset-paper", f.color === c ? "ring-2 ring-ink" : "hover:ring-2 hover:ring-line")}
              style={{ background: c }}
            />
          ))}
        </div>
      </fieldset>

      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-[15px]">
        <label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5 accent-carbon" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />Atiende actualmente</label>
        <label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5 accent-carbon" checked={f.bookable} onChange={(e) => setF({ ...f, bookable: e.target.checked })} />Se puede reservar en línea</label>
      </div>

      <fieldset className="mt-5">
        <legend className="text-[15px] font-semibold">Servicios que atiende</legend>
        <div className="mt-2 flex flex-wrap gap-x-6 gap-y-2 text-[15px]">
          <label className="flex items-center gap-2"><input type="radio" className="h-5 w-5 accent-carbon" checked={!some} onChange={() => setF({ ...f, serviceIds: [] })} />Todos</label>
          <label className="flex items-center gap-2"><input type="radio" className="h-5 w-5 accent-carbon" checked={some} onChange={() => setF({ ...f, serviceIds: services.slice(0, 1).map((s) => s.id) })} disabled={!services.length} />Solo algunos</label>
        </div>
        {some && (
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {services.map((s) => {
              const on = f.serviceIds.includes(s.id);
              return (
                <label key={s.id} className="flex items-center gap-2 text-[15px]">
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-carbon"
                    checked={on}
                    onChange={() => {
                      const next = on ? f.serviceIds.filter((x) => x !== s.id) : [...f.serviceIds, s.id];
                      setF({ ...f, serviceIds: next });
                    }}
                  />
                  {s.name}
                </label>
              );
            })}
          </div>
        )}
      </fieldset>

      <fieldset className="mt-5">
        <legend className="text-[15px] font-semibold">Horario</legend>
        <label className="mt-2 flex items-center gap-2 text-[15px]">
          <input type="checkbox" className="h-5 w-5 accent-carbon" checked={!f.hours} onChange={(e) => setF({ ...f, hours: e.target.checked ? undefined : clinic.hours })} />
          El mismo del consultorio
        </label>
        {f.hours && (
          <div className="mt-3 overflow-x-auto">
            <HoursTable value={f.hours} onChange={(hours) => setF({ ...f, hours })} />
          </div>
        )}
      </fieldset>

      <div className="mt-auto flex flex-wrap items-center justify-end gap-2 pt-5">
        {saved && <span className="mr-auto font-semibold text-ok" role="status">Guardado.</span>}
        {error && <span className="mr-auto font-semibold text-caries" role="alert">{error}</span>}
        {isNew ? <Button size="sm" variant="ghost" onClick={() => { if (f.photo) data.removeFile(f.photo).catch(() => {}); onClose?.(); }}>Cancelar</Button> : <Button size="sm" variant="danger" onClick={remove}>Eliminar</Button>}
        <Button size="sm" disabled={!dirty || !f.name.trim()} onClick={save}>Guardar</Button>
      </div>
    </div>
  );
}
