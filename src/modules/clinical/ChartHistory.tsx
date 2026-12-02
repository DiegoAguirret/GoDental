"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import type { ChartState, Visit } from "@/core/types";
import { fmtDate } from "@/core/format";
import { Button, cx } from "@/components/ui";
import { Odontogram } from "./Odontogram";

// Línea de tiempo del odontograma: cada atención guarda cómo quedó la boca.
// Al moverse entre visitas, los dientes cambian de color con animación.
export function ChartHistory({ visits, draft, onDraftChange, readOnly }: { visits: Visit[]; draft?: ChartState; onDraftChange?: (c: ChartState) => void; readOnly?: boolean }) {
  const ordered = useMemo(() => [...visits].sort((a, b) => a.date.localeCompare(b.date)), [visits]);
  const editable = !readOnly && !!onDraftChange;
  const lastIndex = editable ? ordered.length : ordered.length - 1; // en edición, el último punto es "Hoy"
  const [picked, setIdx] = useState<number | null>(null); // null = la más reciente
  const idx = Math.min(picked ?? lastIndex, lastIndex);
  const [playingFlag, setPlaying] = useState(false);
  const playing = playingFlag && idx < lastIndex;

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => setIdx((i) => (i ?? 0) + 1), 1100);
    return () => clearTimeout(t);
  }, [playing, idx]);

  const atToday = editable && idx === ordered.length;
  const chart: ChartState = atToday ? (draft ?? ordered.at(-1)?.chart ?? {}) : (ordered[idx]?.chart ?? {});
  const points = [...ordered.map((v) => ({ key: v.id, label: fmtDate(v.date, { day: "numeric", month: "short", year: "2-digit" }), title: v.title })), ...(editable ? [{ key: "hoy", label: "Hoy", title: "Atención de hoy (sin guardar)" }] : [])];

  return (
    <div>
      {points.length > 1 && (
        <div className="mb-5 flex items-center gap-4">
          <Button
            variant="soft"
            size="sm"
            onClick={() => {
              setIdx(0);
              setPlaying(true);
            }}
            disabled={playing}
            aria-label="Reproducir la evolución del odontograma"
          >
            ▶ Ver evolución
          </Button>
          <ol className="relative flex-1 flex justify-between" aria-label="Atenciones">
            <div className="absolute left-2 right-2 top-[9px] h-0.5 bg-line" aria-hidden />
            <motion.div className="absolute left-2 top-[9px] h-0.5 bg-carbon origin-left" style={{ right: 8 }} animate={{ scaleX: points.length > 1 ? idx / (points.length - 1) : 0 }} transition={{ type: "spring", stiffness: 200, damping: 30 }} aria-hidden />
            {points.map((p, i) => (
              <li key={p.key} className="relative flex flex-col items-center">
                <button
                  onClick={() => {
                    setPlaying(false);
                    setIdx(i);
                  }}
                  className={cx("h-5 w-5 rounded-full border-2 transition-colors", i <= idx ? "bg-carbon border-carbon" : "bg-paper border-line", i === idx && "ring-4 ring-carbon-soft")}
                  aria-label={`${p.label}: ${p.title}`}
                  aria-current={i === idx}
                />
                <span className={cx("mt-1.5 text-xs whitespace-nowrap", i === idx ? "font-bold" : "text-ink-soft")}>{p.label}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      {!atToday && points[idx] && <p className="mb-3 text-[15px]"><b>{points[idx].title}</b> <span className="text-ink-soft">· así quedó la boca en esta atención</span></p>}
      <Odontogram chart={chart} readOnly={readOnly || !atToday} onChange={atToday ? onDraftChange : undefined} />
    </div>
  );
}
