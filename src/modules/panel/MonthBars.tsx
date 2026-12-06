"use client";

import { niceTicks } from "@/core/reports";
import { cx } from "@/components/ui";

// Columnas de un solo color (validado con la guía de gráficos: ≥ 3:1 sobre blanco y distinguibles con daltonismo):
// el mes elegido en carbon, los demás en un carbon más claro. Marcas del eje redondas desde 0, la base más marcada.
// Cada columna es un botón: muestra su valor al pasar el mouse o con el teclado, y al tocarla elige ese mes.
// Debajo, una tabla para lectores de pantalla con los mismos números.

const SELECTED = "#2442d4";
const OTHER = "#7385e0";

export type Bar = { key: string; label: string; long: string; value: number; current: boolean };

export function MonthBars({ data, format, onPick }: { data: Bar[]; format: (n: number) => string; onPick?: (key: string) => void }) {
  const ticks = niceTicks(Math.max(0, ...data.map((d) => d.value)));
  const top = ticks[ticks.length - 1];
  const last = data.length - 1;
  return (
    <figure>
      <div className="relative h-[200px]" aria-hidden>
        {ticks.map((t) => (
          <div key={t} className={cx("absolute left-0 right-0 border-t", t === 0 ? "border-ink/45 border-t-2" : "border-line")} style={{ bottom: `${(t / top) * 100}%` }}>
            <span className="absolute left-0 -translate-y-1/2 bg-paper pr-2 text-xs tabular-nums text-ink-soft">{format(t)}</span>
          </div>
        ))}
      </div>
      <div className="relative -mt-[200px] ml-16 flex h-[200px] items-end gap-[2px]">
        {data.map((d) => (
          <button
            key={d.key}
            type="button"
            onClick={() => onPick?.(d.key)}
            className="group relative flex h-full flex-1 cursor-pointer items-end justify-center outline-none"
            aria-label={`${d.long}: ${format(d.value)}`}
            aria-pressed={d.current}
          >
            <span className="block w-full max-w-10 rounded-t-[4px]" style={{ height: `${(d.value / top) * 100}%`, background: d.current ? SELECTED : OTHER }} />
            <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink px-2 py-1 text-xs font-semibold text-white group-hover:block group-focus-visible:block">
              {d.long} · {format(d.value)}
            </span>
          </button>
        ))}
      </div>
      <div className="ml-16 mt-2 flex gap-[2px]" aria-hidden>
        {data.map((d, i) => (
          // En el celular, un mes sí y uno no (siempre el último); en pantallas anchas, todos.
          <span key={d.key} className={cx("flex-1 text-center text-xs", d.current ? "font-bold text-ink" : "text-ink-soft", (last - i) % 2 === 1 && "max-sm:invisible")}>
            {d.label}
          </span>
        ))}
      </div>
      {/* La tabla va dentro de un div oculto: una tabla no se encoge a 1 px y alargaba la página (y la barra lateral se quedaba corta). */}
      <div className="sr-only">
        <table>
          <tbody>
            {data.map((d) => (
              <tr key={d.key}>
                <th scope="row">{d.long}</th>
                <td>{format(d.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
