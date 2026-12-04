"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { data, useLive } from "@/core/data";
import { fmtDate, fmtTime, fullName, sameDay, waLink } from "@/core/format";
import type { Appointment, Dentist } from "@/core/types";
import { DentistTag, dentistColor } from "@/components/DentistBadge";
import { Button, StatusPill, cx } from "@/components/ui";
import { usePanelClinic } from "@/modules/panel/PanelShell";
import { appointmentsApi, isBlocking } from "@/modules/scheduling/service";

type Filter = "todos" | "sin" | string; // string = id del dentista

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
  const dentists = useLive(() => data.list("dentists", { clinicId: clinic.id }), [clinic.id]);
  const [filter, setFilter] = useState<Filter>("todos");

  const ofDay = useMemo(() => (appts ?? []).filter((a) => sameDay(new Date(a.start), day) && a.status !== "cancelada").sort((a, b) => a.start.localeCompare(b.start)), [appts, day]);
  const team = useMemo(() => [...(dentists ?? [])].sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt)), [dentists]);
  const working = team.filter((d) => d.active || ofDay.some((a) => a.dentistId === d.id));
  const unassigned = team.length ? ofDay.filter((a) => !a.dentistId).length : 0;
  const list = filter === "todos" ? ofDay : filter === "sin" ? ofDay.filter((a) => !a.dentistId) : ofDay.filter((a) => a.dentistId === filter);
  const p = (id: string) => patients?.find((x) => x.id === id);
  const s = (id: string) => services?.find((x) => x.id === id);
  const dn = (id?: string) => (id ? team.find((x) => x.id === id) : undefined);

  // Cambiar quién atiende. Si ese dentista ya tiene otra cita a esa hora, se pregunta antes.
  async function assign(a: Appointment, dentistId: string) {
    const d = dn(dentistId);
    const clash = d && (appts ?? []).find((x) => x.id !== a.id && x.dentistId === d.id && isBlocking(x) && x.start < a.end && x.end > a.start);
    if (clash && !confirm(`${d.name} ya tiene una cita de ${fmtTime(clash.start)} a ${fmtTime(clash.end)}. ¿Asignarla igual?`)) return;
    await data.update("appointments", a.id, { dentistId: dentistId || undefined });
  }

  const move = (n: number) => setDay((d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
  const isToday = sameDay(day, new Date());

  function reminder(a: Appointment) {
    const pt = p(a.patientId);
    if (!pt) return "#";
    const when = `${isToday ? "hoy" : fmtDate(a.start).toLowerCase()} a las ${fmtTime(a.start)}`;
    const withWho = dn(a.dentistId) ? ` con ${dn(a.dentistId)!.name}` : "";
    return waLink(pt.phone, `Hola ${pt.firstName}, te recordamos tu cita de ${s(a.serviceId)?.name ?? "control"}${withWho} ${when} en ${clinic.name} (${clinic.address}). Responde SÍ para confirmar o escríbenos si necesitas cambiarla.`);
  }

  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-bold">{isToday ? "Hoy" : fmtDate(day.toISOString(), { weekday: "long" })}</h1>
          <p className="text-ink-soft">{fmtDate(day.toISOString(), { day: "numeric", month: "long", year: "numeric" })} · {ofDay.length} citas</p>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => move(-1)} aria-label="Día anterior">‹</Button>
          {!isToday && <Button variant="ghost" onClick={() => { const d = new Date(); d.setHours(0, 0, 0, 0); setDay(d); }}>Hoy</Button>}
          <Button variant="ghost" onClick={() => move(1)} aria-label="Día siguiente">›</Button>
        </div>
      </div>

      {working.length > 0 && (
        <div className="mt-6 -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Ver la agenda de">
          <FilterChip on={filter === "todos"} onClick={() => setFilter("todos")} count={ofDay.length}>Todos</FilterChip>
          {working.map((d) => (
            <FilterChip key={d.id} on={filter === d.id} onClick={() => setFilter(d.id)} count={ofDay.filter((a) => a.dentistId === d.id).length} dentist={d}>
              {d.name}
            </FilterChip>
          ))}
          {(unassigned > 0 || filter === "sin") && (
            <FilterChip on={filter === "sin"} onClick={() => setFilter("sin")} count={unassigned}>Sin asignar</FilterChip>
          )}
        </div>
      )}

      <ol className="mt-6 space-y-3">
        {list.map((a) => {
          const pt = p(a.patientId);
          const past = new Date(a.end) < new Date();
          const who = dn(a.dentistId);
          return (
            <li
              key={a.id}
              className={cx("rounded-2xl bg-paper border border-line p-4 sm:p-5 grid sm:grid-cols-[88px_1fr_auto] gap-3 items-start", team.length > 0 && "border-l-4", a.status === "atendida" && "opacity-70")}
              style={team.length > 0 ? { borderLeftColor: who ? dentistColor(who) : "var(--color-line)" } : undefined}
            >
              <div>
                <p className="font-display text-2xl font-bold">{fmtTime(a.start)}</p>
                <p className="text-sm text-ink-soft">{fmtTime(a.end)}</p>
              </div>
              <div>
                <p className="text-lg font-bold">
                  {pt ? <Link href={`/panel/pacientes/${pt.id}`} className="hover:text-carbon">{fullName(pt)}</Link> : "Paciente"}
                </p>
                <p className="text-ink-soft">{s(a.serviceId)?.name}{a.note && ` · ${a.note}`}</p>
                {team.length > 0 && (
                  <label className="mt-2 flex flex-wrap items-center gap-2 text-[15px]">
                    <span className="text-ink-soft">Atiende</span>
                    <span className="relative inline-flex items-center">
                      <span aria-hidden className="pointer-events-none absolute left-3 h-2.5 w-2.5 rounded-full" style={{ background: who ? dentistColor(who) : "transparent", boxShadow: who ? undefined : "inset 0 0 0 1.5px var(--color-ink-soft)" }} />
                      <select
                        className="h-9 rounded-lg border border-line bg-paper pl-8 pr-2 font-semibold"
                        value={a.dentistId ?? ""}
                        onChange={(e) => assign(a, e.target.value)}
                        aria-label={`Dentista de la cita de las ${fmtTime(a.start)}`}
                      >
                        <option value="">Sin asignar</option>
                        {team.filter((d) => d.active || d.id === a.dentistId).map((d) => (
                          <option key={d.id} value={d.id}>{d.name}</option>
                        ))}
                      </select>
                    </span>
                  </label>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <StatusPill status={a.status} />
                  <span className="text-sm text-ink-soft">Reservó por {a.source === "bot" ? "el asistente" : a.source === "panel" ? "el panel" : "la web"}</span>
                </div>
              </div>
              <div className="flex flex-wrap sm:flex-col gap-2 sm:items-end">
                {a.status === "por_verificar" && <Link href="/panel/adelantos" className="h-9 px-3 rounded-lg bg-wait-soft text-wait font-semibold text-sm grid place-items-center">Revisar adelanto</Link>}
                {a.status === "reservada" && !past && (
                  <>
                    <a href={reminder(a)} target="_blank" rel="noreferrer" className="h-9 px-3 rounded-lg bg-wa text-white font-semibold text-sm grid place-items-center">Enviar recordatorio</a>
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
      {list.length === 0 && ofDay.length > 0 && (
        <div className="mt-2 rounded-2xl border-2 border-dashed border-line p-8 text-center">
          <p className="text-lg font-semibold">{filter === "sin" ? "Todas las citas de este día tienen dentista." : `${dn(filter)?.name ?? "Este dentista"} no tiene citas este día.`}</p>
          <button className="mt-2 font-semibold text-carbon" onClick={() => setFilter("todos")}>Ver todas las citas</button>
        </div>
      )}
      {ofDay.length === 0 && (
        <div className="mt-8 rounded-2xl border-2 border-dashed border-line p-8 text-center">
          <p className="text-lg font-semibold">Sin citas este día.</p>
          <p className="text-ink-soft mt-1">Comparte tu página para que te reserven: <a className="text-carbon font-semibold" href={`/c/${clinic.slug}`} target="_blank">/c/{clinic.slug}</a></p>
        </div>
      )}
    </div>
  );
}

function FilterChip({ on, onClick, count, dentist, children }: { on: boolean; onClick: () => void; count: number; dentist?: Dentist; children: ReactNode }) {
  return (
    <button
      role="tab"
      aria-selected={on}
      onClick={onClick}
      className={cx("inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-[15px] font-semibold", on ? "border-ink bg-ink text-white" : "border-line bg-paper hover:border-ink/40")}
    >
      {dentist ? <DentistTag dentist={dentist} /> : children}
      <span className={cx("tabular-nums", on ? "text-white/70" : "text-ink-soft")}>{count}</span>
    </button>
  );
}
