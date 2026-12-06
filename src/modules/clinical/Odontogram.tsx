"use client";

import { useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useReducedMotion } from "@/core/useReducedMotion";
import type { ChartState, Surface, ToothState } from "@/core/types";
import { cx } from "@/components/ui";
import { ToothOutline, archLayout, toothHalfBox, type PlacedTooth } from "@/components/teeth";
import { TOOLS, applyTool, countConditions, mesialIsRight, surfaceLabel, toothName, type Tool } from "./odontogram-model";
import { Dental3D } from "@/modules/dental3d/Dental3D";

// Odontograma en vista de arcada: cada diente visto desde arriba, en su lugar de la boca,
// con sus 5 caras (vestibular, lingual/palatina, mesial, distal y oclusal) para marcar.
const C = { caries: "#d63a3a", carbon: "#2442d4", empty: "#ffffff", line: "#9aa5b8", zone: "#d7dde7", ink: "#0e1a2e" };
const SCALE = 2.2;

type Zone = "out" | "in" | "plusX" | "minusX" | "center";

// En coordenadas del diente, +x avanza a lo largo de la arcada hacia el lado izquierdo del paciente.
// La mesial mira a la línea media: en los cuadrantes 1/4 (y 5/8) está hacia +x.
function surfaceOfZone(n: string, z: Zone): Surface {
  if (z === "center") return "O";
  if (z === "out") return "V";
  if (z === "in") return "L";
  const mesialPlus = mesialIsRight(n);
  return z === "plusX" ? (mesialPlus ? "M" : "D") : mesialPlus ? "D" : "M";
}

function zonePolys(hw: number, hh: number): { zone: Zone; pts: string; cx: number; cy: number }[] {
  const iw = hw * 0.4, ih = hh * 0.4;
  const P = (a: number[][]) => a.map(([x, y]) => `${x},${y}`).join(" ");
  return [
    { zone: "out", pts: P([[-hw, -hh], [hw, -hh], [iw, -ih], [-iw, -ih]]), cx: 0, cy: -hh * 0.7 },
    { zone: "in", pts: P([[-iw, ih], [iw, ih], [hw, hh], [-hw, hh]]), cx: 0, cy: hh * 0.7 },
    { zone: "plusX", pts: P([[hw, -hh], [hw, hh], [iw, ih], [iw, -ih]]), cx: hw * 0.7, cy: 0 },
    { zone: "minusX", pts: P([[-hw, -hh], [-iw, -ih], [-iw, ih], [-hw, hh]]), cx: -hw * 0.7, cy: 0 },
    { zone: "center", pts: P([[-iw, -ih], [iw, -ih], [iw, ih], [-iw, ih]]), cx: 0, cy: 0 },
  ];
}

const fillFor = (t: ToothState | undefined, s: Surface) => {
  const v = t?.surfaces?.[s];
  return v === "caries" ? C.caries : v === "restauracion" ? C.carbon : C.empty;
};

// Convierte un punto del diente a coordenadas del dibujo (para el destello y los números).
function toWorld(t: PlacedTooth, x: number, y: number) {
  const yy = t.lower ? -y : y;
  const r = (t.rot * Math.PI) / 180;
  return { x: t.x + x * Math.cos(r) - yy * Math.sin(r), y: t.y + x * Math.sin(r) + yy * Math.cos(r) };
}

// Separa los números vecinos a lo largo de la arcada hasta que ninguno se monte sobre otro.
function spreadLabels(pts: { x: number; y: number }[], min: number) {
  const out = pts.map((p) => ({ ...p }));
  for (let it = 0; it < 80; it++) {
    let moved = false;
    for (let i = 0; i < out.length - 1; i++) {
      const a = out[i], b = out[i + 1];
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.01;
      if (dist < min) {
        const push = (min - dist) / 2;
        const ux = dx / dist, uy = dy / dist;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return out;
}

type Label = { n: string; x: number; y: number; size: number };

// Filas como en el odontograma clínico. Mixta: permanente superior, leche superior, leche inferior, permanente inferior.
function useLayout(dentition: "adulto" | "nino" | "mixta") {
  return useMemo(() => {
    const adult = dentition !== "nino";
    const child = dentition !== "adulto";
    const cs = dentition === "mixta" ? SCALE * 0.95 : SCALE * 1.15;
    const rows: { teeth: PlacedTooth[]; lower: boolean; small: boolean }[] = [];
    if (adult) rows.push({ teeth: archLayout("upper", SCALE), lower: false, small: false });
    if (child) rows.push({ teeth: archLayout("upper", cs, "child"), lower: false, small: dentition === "mixta" });
    if (child) rows.push({ teeth: archLayout("lower", cs, "child"), lower: true, small: dentition === "mixta" });
    if (adult) rows.push({ teeth: archLayout("lower", SCALE), lower: true, small: false });

    // Apila las filas de arriba hacia abajo dejando espacio para los números de cada una.
    const out: PlacedTooth[] = [];
    const labels: Label[] = [];
    let cursor = 0;
    rows.forEach((row, ri) => {
      const ys = row.teeth.map((t) => t.y);
      const top = Math.min(...ys), bottom = Math.max(...ys);
      const labelRoom = 24;
      const between = ri === 0 ? 0 : row.lower && !rows[ri - 1].lower ? 46 : 28;
      // superior: los números van arriba (por fuera); inferior: abajo (por fuera)
      const shift = cursor + between + (row.lower ? 0 : labelRoom) - top;
      const placed = row.teeth.map((t) => ({ ...t, y: t.y + shift }));
      out.push(...placed);
      cursor = bottom + shift + (row.lower ? labelRoom : 0);
      const size = row.small ? 9.5 : 11;
      const raw = placed.map((t) => {
        const [, hh] = toothHalfBox(t.kind, t.w, t.d);
        return toWorld(t, 0, -(hh + 10));
      });
      spreadLabels(raw, size * 1.45).forEach((pt, i) => labels.push({ n: placed[i].n, x: pt.x, y: pt.y, size }));
    });

    const pad = 18;
    const xs = [...out.map((t) => t.x), ...labels.map((l) => l.x)];
    const ys = [...out.map((t) => t.y), ...labels.map((l) => l.y)];
    return { teeth: out, labels, box: { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad, w: Math.max(...xs) - Math.min(...xs) + pad * 2, h: Math.max(...ys) - Math.min(...ys) + pad * 2 } };
  }, [dentition]);
}

type Splash = { key: number; x: number; y: number; color: string };

interface Props {
  chart: ChartState;
  onChange?: (next: ChartState) => void;
  readOnly?: boolean;
  compact?: boolean;
}

export function Odontogram({ chart, onChange, readOnly, compact }: Props) {
  const reduce = useReducedMotion();
  const uid = useId().replace(/:/g, "");
  const [dentition, setDentition] = useState<"adulto" | "nino" | "mixta">(() => (Object.keys(chart).some((k) => Number(k[0]) >= 5) ? "mixta" : "adulto"));
  const [tool, setTool] = useState<Tool>("caries");
  const [hover, setHover] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [splash, setSplash] = useState<Splash | null>(null);
  // 3D: el modelo de estudio con sus caras pintables. Ficha: el odontograma clásico en plano.
  const [mode, setMode] = useState<"3d" | "ficha">("3d");
  const show3d = mode === "3d" && dentition !== "mixta";
  const seq = useRef(0);
  const { teeth, labels, box } = useLayout(dentition);
  const counts = countConditions(chart);

  function mark(t: PlacedTooth, z: { zone: Zone; cx: number; cy: number }) {
    if (readOnly || !onChange) return;
    const s = surfaceOfZone(t.n, z.zone);
    const def = TOOLS.find((x) => x.id === tool)!;
    onChange(applyTool(chart, t.n, tool, def.scope === "superficie" || tool === "borrar" ? s : undefined));
    setSelected(t.n);
    const p = toWorld(t, z.cx, z.cy);
    setSplash({ key: ++seq.current, x: p.x, y: p.y, color: tool === "borrar" ? C.line : def.color === "caries" ? C.caries : C.carbon });
  }

  // Marca desde el modelo 3D: la cara llega ya resuelta (oclusal, mesial, distal, vestibular o lingual).
  function mark3d(n: string, s: Surface) {
    setSelected(n);
    if (readOnly || !onChange) return;
    const def = TOOLS.find((x) => x.id === tool)!;
    onChange(applyTool(chart, n, tool, def.scope === "superficie" || tool === "borrar" ? s : undefined));
  }

  const info = selected ?? hover;
  const infoState = info ? chart[info] : undefined;

  return (
    <div className="w-full">
      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex flex-wrap gap-2">
          <div className="inline-flex rounded-xl border border-line p-1 bg-paper" role="radiogroup" aria-label="Vista del odontograma">
            {(["3d", "ficha"] as const).map((m) => (
              <button key={m} role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className={cx("px-3 min-h-9 rounded-lg text-sm font-semibold py-2 leading-tight text-center", mode === m ? "bg-ink text-white" : "hover:bg-ink/5")}>
                {m === "3d" ? "Modelo 3D" : "Ficha"}
              </button>
            ))}
          </div>
          <div className="inline-flex rounded-xl border border-line p-1 bg-paper" role="radiogroup" aria-label="Dentición">
            {(["adulto", "mixta", "nino"] as const).map((d) => (
              <button key={d} role="radio" aria-checked={dentition === d} onClick={() => setDentition(d)} className={cx("px-3 min-h-9 rounded-lg text-sm font-semibold capitalize py-2 leading-tight text-center", dentition === d ? "bg-ink text-white" : "hover:bg-ink/5")}>
                {d === "nino" ? "Niño" : d}
              </button>
            ))}
          </div>
          </div>
          <p className="text-sm text-ink-soft">
            <b className="text-caries">{counts.porTratar}</b> por tratar · <b className="text-carbon">{counts.tratados}</b> tratadas · {counts.ausentes} ausentes
          </p>
        </div>
      )}

      {!readOnly && (
        <div className="flex flex-wrap gap-1.5 mb-4" role="radiogroup" aria-label="Herramienta">
          {TOOLS.map((t) => (
            <button
              key={t.id}
              role="radio"
              aria-checked={tool === t.id}
              onClick={() => setTool(t.id)}
              className={cx(
                "min-h-9 px-3 rounded-full border text-sm font-semibold flex items-center gap-2 transition-colors py-2 leading-tight text-center",
                tool === t.id ? (t.color === "caries" ? "bg-caries text-white border-caries" : t.color === "carbon" ? "bg-carbon text-white border-carbon" : "bg-ink text-white border-ink") : "border-line bg-paper hover:border-ink/40",
              )}
            >
              <span className={cx("h-2.5 w-2.5 rounded-full", t.color === "caries" ? "bg-caries" : t.color === "carbon" ? "bg-carbon" : "bg-ink-soft", tool === t.id && "bg-white")} />
              {t.label}
            </button>
          ))}
        </div>
      )}

      {show3d ? (
        <Dental3D
          key={dentition}
          chart={chart}
          dentition={dentition === "nino" ? "nino" : "adulto"}
          interaction={readOnly ? "tooth" : "surface"}
          selected={selected}
          onHover={(n) => setHover(n)}
          onPick={(n, s) => mark3d(n, s as Surface)}
          labels
          zoomable
          tone="light"
          footer={false}
          className="rounded-2xl bg-[#eef1f7] p-3"
          canvasClassName="h-[420px] sm:h-[500px]"
          label="Odontograma en 3D: modelo de estudio del paciente"
        />
      ) : (
      <div className="flex justify-center">
        <svg viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} className="w-full max-w-[620px] h-auto select-none" role="group" aria-label="Odontograma: arcada superior arriba, inferior abajo">
          <defs>
            {teeth.map((t) => (
              <clipPath id={`c${uid}${t.n}`} key={t.n}>
                <ToothOutline kind={t.kind} w={t.w} d={t.d} />
              </clipPath>
            ))}
          </defs>

          {/* línea media */}
          <line x1={(box.x * 2 + box.w) / 2} x2={(box.x * 2 + box.w) / 2} y1={box.y + 6} y2={box.y + box.h - 6} stroke={C.zone} strokeDasharray="3 6" />

          {teeth.map((t) => {
            const st = chart[t.n];
            const whole = st?.whole;
            const [hw, hh] = toothHalfBox(t.kind, t.w, t.d);
            const zones = zonePolys(hw, hh);
            const faded = whole === "ausente";
            const isSel = selected === t.n;
            const center = t.order;
            return (
              <g key={t.n} onMouseEnter={() => setHover(t.n)} onMouseLeave={() => setHover(null)}>
                <motion.g
                  initial={reduce ? false : { opacity: 0, scale: 0.5 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ type: "spring", stiffness: 280, damping: 20, delay: reduce ? 0 : 0.035 * center + (t.lower ? 0.12 : 0) }}
                  style={{ transformBox: "fill-box", transformOrigin: "center" }}
                >
                  <g transform={`translate(${t.x} ${t.y}) rotate(${t.rot})${t.lower ? " scale(1 -1)" : ""}`} opacity={faded ? 0.3 : 1}>
                    <g clipPath={`url(#c${uid}${t.n})`}>
                      {zones.map((z) => {
                        const s = surfaceOfZone(t.n, z.zone);
                        return (
                          <motion.polygon
                            key={z.zone}
                            points={z.pts}
                            stroke={C.zone}
                            strokeWidth={0.8}
                            initial={false}
                            animate={{ fill: fillFor(st, s) }}
                            transition={{ duration: reduce ? 0 : 0.4 }}
                            className={readOnly ? "" : "cursor-pointer hover:brightness-95"}
                            onClick={() => mark(t, z)}
                          >
                            <title>{`${t.n} · ${surfaceLabel(t.n, s)}`}</title>
                          </motion.polygon>
                        );
                      })}
                    </g>
                    <ToothOutline kind={t.kind} w={t.w} d={t.d} fill="none" stroke={isSel || hover === t.n ? C.ink : C.line} strokeWidth={isSel ? 2.2 : 1.4} strokeLinejoin="round" pointerEvents="none" />
                    <AnimatePresence>
                      {whole === "corona" && (
                        <motion.g key="corona" initial={{ opacity: 0, scale: 1.3 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} style={{ transformBox: "fill-box", transformOrigin: "center" }} pointerEvents="none">
                          <ToothOutline kind={t.kind} w={t.w * 1.12} d={t.d * 1.12} fill="none" stroke={C.carbon} strokeWidth={3.2} />
                        </motion.g>
                      )}
                      {whole === "endodoncia" && (
                        <motion.circle key="endo" r={Math.min(hw, hh) * 0.32} fill={C.carbon} stroke="#fff" strokeWidth={1.4} initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} pointerEvents="none" />
                      )}
                      {whole === "implante" && (
                        <motion.g key="impl" initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={{ type: "spring", stiffness: 220, damping: 14 }} pointerEvents="none">
                          <circle r={Math.min(hw, hh) * 0.55} fill="none" stroke={C.carbon} strokeWidth={2.4} />
                          <circle r={Math.min(hw, hh) * 0.28} fill={C.carbon} />
                        </motion.g>
                      )}
                      {(whole === "extraccion" || whole === "ausente") && (
                        <motion.g key="x" pointerEvents="none" exit={{ opacity: 0 }}>
                          {[`M${-hw},${-hh} L${hw},${hh}`, `M${hw},${-hh} L${-hw},${hh}`].map((dd, k) => (
                            <motion.path key={k} d={dd} stroke={whole === "extraccion" ? C.caries : C.carbon} strokeWidth={3} strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: reduce ? 0 : 0.3, delay: reduce ? 0 : k * 0.15 }} />
                          ))}
                        </motion.g>
                      )}
                    </AnimatePresence>
                  </g>
                </motion.g>
              </g>
            );
          })}

          {labels.map((l) => (
            <text key={`l${l.n}`} x={l.x} y={l.y + l.size * 0.36} textAnchor="middle" fontSize={l.size} fontWeight={700} fill={selected === l.n || hover === l.n ? C.carbon : C.ink} style={{ fontFamily: "var(--font-display)" }} pointerEvents="none">
              {l.n}
            </text>
          ))}

          <AnimatePresence>
            {splash && !reduce && (
              <motion.circle key={splash.key} cx={splash.x} cy={splash.y} fill={splash.color} initial={{ r: 2, opacity: 0.5 }} animate={{ r: 26, opacity: 0 }} transition={{ duration: 0.55, ease: "easeOut" }} pointerEvents="none" />
            )}
          </AnimatePresence>
        </svg>
      </div>
      )}
      {mode === "3d" && dentition === "mixta" && <p className="mt-2 text-sm text-ink-soft">La dentición mixta se marca en la ficha; el modelo 3D muestra adulto o niño.</p>}

      <div className="mt-3 min-h-14 rounded-xl bg-enamel px-4 py-3 text-[15px]" aria-live="polite">
        {info ? (
          <>
            <b className="font-display">Pieza {info}</b> · <span className="capitalize">{toothName(info)}</span>
            <br />
            <span className="text-ink-soft">
              {infoState
                ? [
                    infoState.whole && TOOLS.find((t) => t.id === infoState.whole)?.label,
                    ...Object.entries(infoState.surfaces ?? {}).map(([s, v]) => `${v === "caries" ? "Caries" : "Restauración"} ${surfaceLabel(info, s as Surface)}`),
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : "Sana, sin marcas."}
            </span>
          </>
        ) : (
          <span className="text-ink-soft">{readOnly ? "Pasa el dedo o el mouse sobre una pieza para ver su detalle." : show3d ? "Elige una herramienta y toca la cara del diente en el modelo. Arrastra para girarlo, usa la rueda para acercar y Superior / Inferior para ver cada arcada desde la cara oclusal." : "Elige una herramienta y toca la cara del diente: el borde de afuera es vestibular, el de adentro lingual o palatino, y el centro la cara oclusal."}</span>
        )}
      </div>
    </div>
  );
}
