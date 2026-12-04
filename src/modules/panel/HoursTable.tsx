"use client";

import type { Clinic, DayHours } from "@/core/types";

const DAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
type Hours = Clinic["hours"];

// Horario semanal editable: el del consultorio o el propio de un dentista.
export function HoursTable({ value, onChange }: { value: Hours; onChange: (next: Hours) => void }) {
  return (
    <table className="w-full text-left">
      <thead className="text-sm text-ink-soft">
        <tr>
          <th className="py-2">Día</th>
          <th>Abre</th>
          <th>Cierra</th>
          <th>Refrigerio</th>
        </tr>
      </thead>
      <tbody>
        {[1, 2, 3, 4, 5, 6, 0].map((d) => {
          const v = value[d];
          const upd = (patch: Partial<DayHours>) => onChange({ ...value, [d]: { ...(v ?? { open: "09:00", close: "18:00" }), ...patch } });
          return (
            <tr key={d} className="border-t border-line">
              <td className="py-2.5">
                <label className="flex items-center gap-2 font-semibold">
                  <input type="checkbox" className="h-5 w-5 accent-carbon" checked={!!v} onChange={(e) => onChange({ ...value, [d]: e.target.checked ? { open: "09:00", close: "18:00" } : null })} />
                  {DAYS[d]}
                </label>
              </td>
              <td>{v && <input type="time" className="h-10 rounded-lg border border-line px-2" value={v.open} onChange={(e) => upd({ open: e.target.value })} aria-label={`${DAYS[d]}: abre`} />}</td>
              <td>{v && <input type="time" className="h-10 rounded-lg border border-line px-2" value={v.close} onChange={(e) => upd({ close: e.target.value })} aria-label={`${DAYS[d]}: cierra`} />}</td>
              <td className="whitespace-nowrap">
                {v && (
                  <>
                    <input type="time" className="h-10 rounded-lg border border-line px-2" value={v.breakStart ?? ""} onChange={(e) => upd({ breakStart: e.target.value || undefined })} aria-label={`${DAYS[d]}: inicio del refrigerio`} />
                    {" – "}
                    <input type="time" className="h-10 rounded-lg border border-line px-2" value={v.breakEnd ?? ""} onChange={(e) => upd({ breakEnd: e.target.value || undefined })} aria-label={`${DAYS[d]}: fin del refrigerio`} />
                  </>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
