"use client";

import { useState, type ReactNode } from "react";
import type { ChartState } from "@/core/types";
import type { ToothMark } from "@/components/teeth";
import { cx } from "@/components/ui";
import { Dental3D, type View } from "@/modules/dental3d/Dental3D";

// Modelo dental 3D para las páginas públicas: se gira, se abre la boca y cada diente se marca con un toque.
// Sano → caries → tratado → sano (el mismo código de colores del odontograma del panel).
// En las páginas públicas un toque nunca hace desaparecer un diente: confunde más de lo que muestra.
const NEXT: (ToothMark | undefined)[] = [undefined, "caries", "restauracion"];

export const toChart = (marks: Record<string, ToothMark>): ChartState =>
  Object.fromEntries(
    Object.entries(marks).map(([n, m]) => [n, m === "ausente" ? { whole: "ausente" as const } : { surfaces: { O: m } }]),
  );

type Marks = Record<string, ToothMark>;

// Con `marks` y `onMarks` el estado lo lleva quien la usa (la portada arma el presupuesto con él).
export function Arch3D({ view = "mordida", initialMarks = {}, marks: controlled, onMarks, interactive = true, tone = "dark", className, controls = true, autoRotate = true, caption, aside }: { view?: View; initialMarks?: Marks; marks?: Marks; onMarks?: (m: Marks) => void; interactive?: boolean; tone?: "dark" | "light"; className?: string; controls?: boolean; autoRotate?: boolean; caption?: ReactNode; aside?: ReactNode }) {
  const [own, setOwn] = useState(initialMarks);
  const marks = controlled ?? own;
  const counts = Object.values(marks).reduce((c, m) => ({ ...c, [m]: (c[m] ?? 0) + 1 }), {} as Partial<Record<ToothMark, number>>);
  const dark = tone === "dark";
  const pick = (n: string) => {
    const next = { ...marks };
    const v = NEXT[(NEXT.indexOf(marks[n]) + 1) % NEXT.length];
    if (v) next[n] = v;
    else delete next[n];
    if (onMarks) onMarks(next);
    if (!controlled) setOwn(next);
  };
  return (
    <Dental3D
      className={className}
      chart={toChart(marks)}
      view={view}
      views={controls}
      angles={controls}
      tone={tone}
      autoRotate={autoRotate}
      interaction={interactive ? "tooth" : "none"}
      onPick={interactive ? pick : undefined}
      caption={caption ?? (interactive ? "Toca un diente para marcarlo. Arrastra para girar." : "Arrastra para girar.")}
      aside={
        aside ?? <span className="font-semibold tabular-nums">
          <span className={cx(dark ? "text-[#ff9b9b]" : "text-caries")}>{counts.caries ?? 0} por tratar</span>
          {" · "}
          <span className={cx(dark ? "text-[#b9c6ff]" : "text-carbon")}>{counts.restauracion ?? 0} tratadas</span>
          {counts.ausente ? <span> · {counts.ausente} ausentes</span> : null}
        </span>
      }
    />
  );
}
