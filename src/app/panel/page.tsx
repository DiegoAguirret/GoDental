"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { data, useLive } from "@/core/data";
import { cap, fmtDate, fmtTime, fullName, sameDay, waLink } from "@/core/format";
import { reminderMessage } from "@/modules/messaging/whatsapp";
import type { Appointment, AppointmentStatus, Dentist } from "@/core/types";
import { DentistTag, dentistColor } from "@/components/DentistBadge";
import { Button, PageHeader, StatusPill, cx } from "@/components/ui";
import { useNow } from "@/core/useNow";
import { waitLabel, weekDays } from "@/core/followup";
import { usePanelClinic } from "@/modules/panel/PanelShell";
import { RemindTomorrow } from "@/modules/panel/RemindTomorrow";
import { WeekView } from "@/modules/panel/WeekView";
import { appointmentsApi, isBlocking } from "@/modules/scheduling/service";

type Filter = "todos" | "sin" | string; // string = id del dentista
type View = "dia" | "semana";

const ACTIVE = ["reservada", "confirmada"];
// En sala: llegó y todavía no se marcó como atendida ni como «No vino».
const inRoom = (a: Appointment) => !!a.arrivedAt && ACTIVE.includes(a.status);

// «7 – 13 de diciembre» o «29 de diciembre – 4 de enero».
function weekRange(days: Date[]) {
  const a = days[0], b = days[6];
  const m = (d: Date) => d.toLocaleDateString("es-PE", { month: "long" }).toLowerCase();
  return a.getMonth() === b.getMonth() ? `${a.getDate()} – ${b.getDate()} de ${m(b)}` : `${a.getDate()} de ${m(a)} – ${b.getDate()} de ${m(b)}`;
}

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

export default function AgendaPage() {
  const clinic = usePanelClinic();
  const [day, setDay] = useState(startOfToday);
  const appts = useLive(() => data.list("appointments", { clinicId: clinic.id }), [clinic.id]);
  const patients = useLive(() => data.list("patients", { clinicId: clinic.id }), [clinic.id]);
  const services = useLive(() => data.list("services", { clinicId: clinic.id }), [clinic.id]);
  const dentists = useLive(() => data.list("dentists", { clinicId: clinic.id }), [clinic.id]);
  const [filter, setFilter] = useState<Filter>("todos");
  const [view, setView] = useState<View>("dia");
  const [failed, setFailed] = useState<string | null>(null); // id de la cita cuyo «Llegó» no se guardó
  const now = useNow();

  const ofDay = useMemo(() => (appts ?? []).filter((a) => sameDay(new Date(a.start), day) && a.status !== "cancelada").sort((a, b) => a.start.localeCompare(b.start)), [appts, day]);
  const week = useMemo(() => weekDays(day), [day]);
  const ofWeek = useMemo(() => {
    const from = week[0].getTime(), to = new Date(week[6].getFullYear(), week[6].getMonth(), week[6].getDate() + 1).getTime();
    return (appts ?? []).filter((a) => a.status !== "cancelada" && new Date(a.start).getTime() >= from && new Date(a.start).getTime() < to).sort((a, b) => a.start.localeCompare(b.start));
  }, [appts, week]);
  const shown = view === "dia" ? ofDay : ofWeek;
  // Citas por día, para marcar en el calendario los días que tienen agenda.
  const perDay = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of appts ?? []) if (a.status !== "cancelada") m.set(dayKey(new Date(a.start)), (m.get(dayKey(new Date(a.start))) ?? 0) + 1);
    return m;
  }, [appts]);
  const team = useMemo(() => [...(dentists ?? [])].sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt)), [dentists]);
  const working = team.filter((d) => d.active || shown.some((a) => a.dentistId === d.id));
  const unassigned = team.length ? shown.filter((a) => !a.dentistId).length : 0;
  const pick = (rows: Appointment[]) => (filter === "todos" ? rows : filter === "sin" ? rows.filter((a) => !a.dentistId) : rows.filter((a) => a.dentistId === filter));
  const list = pick(ofDay);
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

  // «Llegó» guarda la hora en la cita; el estado no cambia. undefined = deshacer.
  async function arrive(a: Appointment, at: string | undefined) {
    setFailed(null);
    try {
      await data.update("appointments", a.id, { arrivedAt: at });
    } catch {
      setFailed(a.id);
    }
  }

  const move = (n: number) => setDay((d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n * (view === "semana" ? 7 : 1)));
  const isToday = sameDay(day, new Date());
  const isTomorrow = sameDay(day, new Date(now + 86400000));
  const thisWeek = week.some((d) => sameDay(d, new Date()));
  const next = isToday ? ofDay.find((a) => new Date(a.start).getTime() > now && ["reservada", "confirmada", "por_verificar"].includes(a.status)) : undefined;
  const openDay = (d: Date) => {
    setDay(d);
    setView("dia");
  };

  function reminder(a: Appointment) {
    const pt = p(a.patientId);
    if (!pt) return "#";
    return waLink(pt.phone, reminderMessage({ firstName: pt.firstName, clinic, service: s(a.serviceId)?.name, dentist: dn(a.dentistId)?.name, start: a.start, isToday }));
  }

  return (
    <div>
      <PageHeader
        title={view === "semana" ? (thisWeek ? "Esta semana" : "Semana") : isToday ? "Hoy" : fmtDate(day.toISOString(), { weekday: "long" })}
        sub={
          view === "semana"
            ? `${weekRange(week)} · ${ofWeek.length} ${ofWeek.length === 1 ? "cita" : "citas"}`
            : `${fmtDate(day.toISOString(), { day: "numeric", month: "long", year: "numeric" })} · ${ofDay.length} ${ofDay.length === 1 ? "cita" : "citas"}`
        }
      >
        <div className="mr-2 inline-flex rounded-xl border border-line bg-paper p-1" role="group" aria-label="Ver por">
          {(["dia", "semana"] as const).map((v) => (
            <button
              key={v}
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={cx("min-h-9 rounded-lg px-4 text-[15px] font-semibold py-2 leading-tight text-center", view === v ? "bg-ink text-white" : "text-ink-soft hover:text-ink")}
            >
              {v === "dia" ? "Día" : "Semana"}
            </button>
          ))}
        </div>
        <Button variant="ghost" onClick={() => move(-1)} aria-label={view === "semana" ? "Semana anterior" : "Día anterior"}>‹</Button>
        {(view === "semana" ? !thisWeek : !isToday) && <Button variant="ghost" onClick={() => setDay(startOfToday())}>Hoy</Button>}
        <Button variant="ghost" onClick={() => move(1)} aria-label={view === "semana" ? "Semana siguiente" : "Día siguiente"}>›</Button>
      </PageHeader>

      <div className={cx("mt-6 grid items-start gap-8", view === "dia" && "xl:grid-cols-[minmax(0,1fr)_340px]")}>
        <div className="min-w-0">
          {view === "dia" && (isToday || isTomorrow) && appts && (
            <RemindTomorrow clinic={clinic} appts={appts} patient={p} service={s} dentist={dn} />
          )}
          {working.length > 0 && (
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Ver la agenda de">
              <FilterChip on={filter === "todos"} onClick={() => setFilter("todos")} count={shown.length}>Todos</FilterChip>
              {working.map((d) => (
                <FilterChip key={d.id} on={filter === d.id} onClick={() => setFilter(d.id)} count={shown.filter((a) => a.dentistId === d.id).length} dentist={d}>
                  {d.name}
                </FilterChip>
              ))}
              {(unassigned > 0 || filter === "sin") && (
                <FilterChip on={filter === "sin"} onClick={() => setFilter("sin")} count={unassigned}>Sin asignar</FilterChip>
              )}
            </div>
          )}

          {view === "semana" && (
            <div className={cx(working.length > 0 && "mt-5")}>
              <WeekView
                days={week}
                appts={pick(ofWeek)}
                patientName={(id) => (p(id) ? fullName(p(id)!) : "Paciente")}
                color={team.length ? (id) => (dn(id) ? dentistColor(dn(id)) : "var(--color-line)") : undefined}
                onOpenDay={openDay}
              />
            </div>
          )}

          {view === "dia" && (
          <>
          <ol className={cx("space-y-3", working.length > 0 && "mt-5")}>
            {list.map((a) => {
              const pt = p(a.patientId);
              const past = new Date(a.end) < new Date();
              const who = dn(a.dentistId);
              return (
                <li
                  key={a.id}
                  className={cx("rounded-2xl bg-paper border border-line p-4 sm:p-5 grid sm:grid-cols-[88px_1fr_auto] gap-3 sm:gap-5 items-start", team.length > 0 && "border-l-4", a.status === "atendida" && "opacity-70")}
                  style={team.length > 0 ? { borderLeftColor: who ? dentistColor(who) : "var(--color-line)" } : undefined}
                >
                  <div>
                    <p className="font-display text-2xl font-bold tabular-nums">{fmtTime(a.start)}</p>
                    <p className="text-sm text-ink-soft tabular-nums">{fmtTime(a.end)}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-lg font-bold">
                      {pt ? <Link href={`/panel/pacientes/${pt.id}`} className="hover:text-carbon">{fullName(pt)}</Link> : "Paciente"}
                    </p>
                    <p className="text-ink-soft">{s(a.serviceId)?.name}{a.note && ` · ${a.note}`}</p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2">
                      {team.length > 0 && (
                        <label className="flex items-center gap-2 text-[15px]">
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
                      <StatusPill status={a.status} />
                      {inRoom(a) && (
                        <span className="inline-flex items-center gap-2 rounded-full bg-ok-soft px-2.5 py-0.5 text-sm font-semibold text-ok">
                          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-ok" />
                          {waitLabel(a.arrivedAt!, now)}
                          <button onClick={() => arrive(a, undefined)} className="font-normal text-ink-soft underline underline-offset-2 hover:text-ink" aria-label={`Deshacer la llegada de las ${fmtTime(a.start)}`}>Deshacer</button>
                        </span>
                      )}
                      <span className="text-sm text-ink-soft">Reservó por {a.source === "bot" ? "el asistente" : a.source === "panel" ? "el panel" : "la web"}</span>
                    </div>
                    {failed === a.id && <p role="alert" className="mt-2 text-sm font-semibold text-caries">No se pudo guardar la llegada. Revisa tu conexión e inténtalo otra vez.</p>}
                  </div>
                  <div className="flex flex-wrap sm:flex-col gap-2 sm:items-end">
                    {a.status === "por_verificar" && <Link href="/panel/adelantos" className="min-h-9 px-3 rounded-lg bg-wait-soft text-wait font-semibold text-sm grid place-items-center py-2 leading-tight text-center">Revisar adelanto</Link>}
                    {isToday && ACTIVE.includes(a.status) && !a.arrivedAt && (
                      <Button size="sm" variant="ghost" onClick={() => arrive(a, new Date().toISOString())} aria-label={`Llegó a la sala el paciente de las ${fmtTime(a.start)}`}>Llegó</Button>
                    )}
                    {a.status === "reservada" && !past && !a.arrivedAt && (
                      <>
                        <a href={reminder(a)} target="_blank" rel="noreferrer" className="min-h-9 px-3 rounded-lg bg-wa text-white font-semibold text-sm grid place-items-center py-2 leading-tight text-center">Enviar recordatorio</a>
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
            <div className={cx("rounded-2xl border-2 border-dashed border-line p-10 text-center", working.length > 0 && "mt-5")}>
              <p className="text-lg font-semibold">Sin citas este día.</p>
              <p className="text-ink-soft mt-1">Comparte tu página para que te reserven: <a className="text-carbon font-semibold" href={`/c/${clinic.slug}`} target="_blank">/c/{clinic.slug}</a></p>
            </div>
          )}
          </>
          )}
        </div>

        {view === "dia" && (
          <aside className="grid gap-5 md:grid-cols-2 xl:sticky xl:top-8 xl:grid-cols-1" aria-label="Calendario y resumen">
            <MonthCalendar day={day} onPick={setDay} perDay={perDay} />
            <DaySummary
              title={isToday ? "Resumen de hoy" : "Resumen del día"}
              ofDay={ofDay}
              waiting={isToday ? ofDay.filter(inRoom).length : undefined}
              next={next && { time: fmtTime(next.start), who: p(next.patientId) ? fullName(p(next.patientId)!) : "Paciente", mins: Math.round((new Date(next.start).getTime() - now) / 60000) }}
            />
          </aside>
        )}
      </div>
    </div>
  );
}

const WEEK = ["L", "M", "M", "J", "V", "S", "D"];

// Calendario del mes: un punto en los días con citas. Al elegir un día, la agenda salta a ese día.
function MonthCalendar({ day, onPick, perDay }: { day: Date; onPick: (d: Date) => void; perDay: Map<string, number> }) {
  const [month, setMonth] = useState(() => new Date(day.getFullYear(), day.getMonth(), 1));
  const [seen, setSeen] = useState(day);
  if (day !== seen) {
    // Con ‹ › la agenda puede pasar a otro mes: el calendario la sigue.
    setSeen(day);
    if (day.getMonth() !== month.getMonth() || day.getFullYear() !== month.getFullYear()) setMonth(new Date(day.getFullYear(), day.getMonth(), 1));
  }
  const offset = (month.getDay() + 6) % 7; // la semana empieza el lunes
  const total = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [...Array<null>(offset).fill(null), ...Array.from({ length: total }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1))];
  const today = new Date();
  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));

  return (
    <section className="rounded-2xl border border-line bg-paper p-4" aria-labelledby="cal-mes">
      <div className="flex items-center justify-between pl-1">
        <h2 id="cal-mes" className="font-bold">{cap(month.toLocaleDateString("es-PE", { month: "long", year: "numeric" }))}</h2>
        <div className="flex">
          <button onClick={() => shift(-1)} aria-label="Mes anterior" className="grid h-9 w-9 place-items-center rounded-lg text-lg hover:bg-ink/5">‹</button>
          <button onClick={() => shift(1)} aria-label="Mes siguiente" className="grid h-9 w-9 place-items-center rounded-lg text-lg hover:bg-ink/5">›</button>
        </div>
      </div>
      <div className="mt-2 grid grid-cols-7 text-center text-xs font-semibold text-ink-soft" aria-hidden>
        {WEEK.map((w, i) => <span key={i} className="py-1">{w}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-y-1">
        {cells.map((d, i) => {
          if (!d) return <span key={i} />;
          const n = perDay.get(dayKey(d)) ?? 0;
          const on = sameDay(d, day);
          const isToday = sameDay(d, today);
          return (
            <button
              key={i}
              onClick={() => onPick(d)}
              aria-pressed={on}
              aria-label={`${fmtDate(d.toISOString(), { weekday: "long", day: "numeric", month: "long" })}: ${n ? `${n} ${n === 1 ? "cita" : "citas"}` : "sin citas"}`}
              className={cx(
                "mx-auto flex h-10 w-10 flex-col items-center justify-center rounded-xl text-[15px] leading-none tabular-nums",
                on ? "bg-ink text-white" : "hover:bg-ink/5",
                !on && isToday && "font-bold text-carbon ring-1 ring-inset ring-carbon",
              )}
            >
              {d.getDate()}
              <span aria-hidden className={cx("mt-1 h-1 w-1 rounded-full", n ? (on ? "bg-white" : "bg-carbon") : "bg-transparent")} />
            </button>
          );
        })}
      </div>
    </section>
  );
}

const SUMMARY: { status: AppointmentStatus; label: string; dot: string }[] = [
  { status: "por_verificar", label: "Adelanto por verificar", dot: "bg-wait" },
  { status: "reservada", label: "Por confirmar", dot: "bg-carbon" },
  { status: "confirmada", label: "Confirmadas", dot: "bg-ok" },
  { status: "atendida", label: "Atendidas", dot: "bg-ink" },
  { status: "no_vino", label: "No vinieron", dot: "bg-caries" },
];

function DaySummary({ title, ofDay, waiting, next }: { title: string; ofDay: Appointment[]; waiting?: number; next?: { time: string; who: string; mins: number } }) {
  return (
    <section className="rounded-2xl border border-line bg-paper p-5" aria-labelledby="resumen-dia">
      <h2 id="resumen-dia" className="font-bold">{title}</h2>
      {next && (
        <div className="mt-3 rounded-xl bg-carbon-soft px-4 py-3">
          <p className="text-sm font-semibold text-carbon">Siguiente{next.mins <= 120 && ` · en ${next.mins} min`}</p>
          <p className="mt-0.5 truncate"><b className="tabular-nums">{next.time}</b> · {next.who}</p>
        </div>
      )}
      <ul className="mt-3 divide-y divide-line">
        {waiting !== undefined && (
          <li className={cx("flex items-center gap-3 py-2.5 text-[15px]", !waiting && "text-ink-soft")}>
            <span aria-hidden className={cx("h-2 w-2 shrink-0 rounded-full", waiting ? "bg-ok" : "bg-line")} />
            <span className="flex-1">En sala</span>
            <span className="font-semibold tabular-nums">{waiting}</span>
          </li>
        )}
        {SUMMARY.map((r) => {
          const n = ofDay.filter((a) => a.status === r.status).length;
          return (
            <li key={r.status} className={cx("flex items-center gap-3 py-2.5 text-[15px]", !n && "text-ink-soft")}>
              <span aria-hidden className={cx("h-2 w-2 shrink-0 rounded-full", n ? r.dot : "bg-line")} />
              <span className="flex-1">{r.label}</span>
              <span className="font-semibold tabular-nums">{n}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function FilterChip({ on, onClick, count, dentist, children }: { on: boolean; onClick: () => void; count: number; dentist?: Dentist; children: ReactNode }) {
  return (
    <button
      role="tab"
      aria-selected={on}
      onClick={onClick}
      className={cx("inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-[15px] font-semibold py-2 leading-tight text-center", on ? "border-ink bg-ink text-white" : "border-line bg-paper hover:border-ink/40")}
    >
      {dentist ? <DentistTag dentist={dentist} /> : children}
      <span className={cx("tabular-nums", on ? "text-white/70" : "text-ink-soft")}>{count}</span>
    </button>
  );
}
