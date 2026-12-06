"use client";

import { fmtTime, sameDay } from "@/core/format";
import type { Appointment, AppointmentStatus } from "@/core/types";
import { cx, statusLabel } from "@/components/ui";

// Semana de lunes a domingo. En pantallas anchas, una columna por día; en el celular, una lista por día
// (solo los días con citas). Tocar una cita o un día abre ese día en la vista Día.

// En una columna angosta: punto de color y la palabra corta del estado.
const SHORT: Record<AppointmentStatus, { label: string; dot: string }> = {
  por_verificar: { label: "Por verificar", dot: "bg-wait" },
  reservada: { label: "Reservada", dot: "bg-carbon" },
  confirmada: { label: "Confirmada", dot: "bg-ok" },
  atendida: { label: "Atendida", dot: "bg-ink" },
  no_vino: { label: "No vino", dot: "bg-caries" },
  cancelada: { label: "Cancelada", dot: "bg-line" },
};

const weekday = (d: Date, style: "short" | "long") => {
  const w = d.toLocaleDateString("es-PE", { weekday: style });
  return w.charAt(0).toUpperCase() + w.slice(1).replace(".", "");
};

export function WeekView({
  days,
  appts,
  patientName,
  color,
  onOpenDay,
}: {
  days: Date[];
  appts: Appointment[]; // ya sin canceladas y con el filtro de dentista aplicado
  patientName: (id: string) => string;
  color?: (dentistId?: string) => string | undefined; // sin equipo, sin color
  onOpenDay: (d: Date) => void;
}) {
  const today = new Date();
  const total = appts.length;

  return (
    <div>
      <div className="grid gap-4 lg:grid-cols-7 lg:gap-2.5">
        {days.map((d) => {
          const items = appts.filter((a) => sameDay(new Date(a.start), d));
          const isToday = sameDay(d, today);
          const month = d.toLocaleDateString("es-PE", { month: "short" }).replace(".", "").toLowerCase();
          return (
            <section key={d.toISOString()} className={cx("min-w-0", !items.length && "hidden lg:block")} aria-label={`${weekday(d, "long")} ${d.getDate()}: ${items.length} ${items.length === 1 ? "cita" : "citas"}`}>
              <button
                onClick={() => onOpenDay(d)}
                className={cx(
                  "flex w-full items-baseline justify-between gap-2 rounded-xl px-3 py-2 text-left hover:bg-ink/5",
                  isToday && "bg-carbon-soft text-carbon hover:bg-carbon-soft",
                )}
              >
                <span className="font-bold">
                  <span className="lg:hidden">{weekday(d, "long")} {d.getDate()} {month}</span>
                  <span className="hidden lg:inline">{weekday(d, "short")} {d.getDate()}</span>
                  {isToday && <span className="ml-1.5 text-sm font-semibold">· Hoy</span>}
                </span>
                <span className={cx("text-sm tabular-nums", isToday ? "text-carbon" : "text-ink-soft")}>{items.length || ""}</span>
              </button>
              <ol className="mt-1.5 space-y-1.5">
                {items.map((a) => {
                  const c = color?.(a.dentistId);
                  return (
                    <li key={a.id}>
                      <button
                        onClick={() => onOpenDay(d)}
                        aria-label={`${fmtTime(a.start)}, ${patientName(a.patientId)}, ${statusLabel(a.status)}. Ver el día`}
                        className={cx("w-full rounded-xl border border-line bg-paper px-3 py-2 text-left hover:border-ink/30", c && "border-l-4", a.status === "atendida" && "opacity-70")}
                        style={c ? { borderLeftColor: c } : undefined}
                      >
                        <span className="flex items-baseline gap-3 lg:block">
                          <span className="font-bold tabular-nums">{fmtTime(a.start)}</span>
                          <span className="block min-w-0 truncate lg:mt-0.5 lg:line-clamp-2 lg:whitespace-normal lg:text-[15px] lg:leading-snug">{patientName(a.patientId)}</span>
                        </span>
                        <span className="mt-1 flex items-center gap-1.5 text-sm text-ink-soft">
                          <span aria-hidden className={cx("h-2 w-2 shrink-0 rounded-full", SHORT[a.status].dot)} />
                          {SHORT[a.status].label}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}
      </div>
      {total === 0 && (
        <div className="mt-4 rounded-2xl border-2 border-dashed border-line p-10 text-center">
          <p className="text-lg font-semibold">Sin citas esta semana.</p>
        </div>
      )}
    </div>
  );
}
