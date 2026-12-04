"use client";

import { useId, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useReducedMotion } from "@/core/useReducedMotion";
import { toothName } from "@/modules/clinical/odontogram-model";

// Dientes vistos desde arriba (vista oclusal), cada uno con su forma y en su lugar dentro de la arcada.
export type ToothKind = "incisor" | "canine" | "premolar" | "molar";

// Corona de una muela vista desde arriba: cuatro cúspides con sus surcos (sistema de 48x48).
export const MOLAR_CROWN_PATH = "M14 6.5C19 4.6 21 8.6 24 8.6S29 4.6 34 6.5C41.2 9 43.4 16 41.4 21c-1.2 3-1.2 3 0 6 2 5-.2 12-7.4 14.5-5 1.9-7-2.1-10-2.1s-5 4-10 2.1C6.8 39 4.6 32 6.6 27c1.2-3 1.2-3 0-6C4.6 16 6.8 9 14 6.5Z";

export const kindOf = (n: string): ToothKind => {
  const d = Number(n[1]);
  if (Number(n[0]) >= 5) return d <= 2 ? "incisor" : d === 3 ? "canine" : "molar";
  if (d <= 2) return "incisor";
  if (d === 3) return "canine";
  if (d <= 5) return "premolar";
  return "molar";
};

// Ancho (mesio-distal) y profundidad (vestíbulo-lingual) aproximados, en mm.
const UPPER: Record<string, [number, number]> = { "1": [8.6, 7], "2": [6.6, 6.2], "3": [7.6, 8], "4": [7, 9], "5": [6.6, 9], "6": [10.2, 11], "7": [9.2, 11], "8": [8.6, 10] };
const LOWER: Record<string, [number, number]> = { "1": [5.4, 6], "2": [5.9, 6.2], "3": [7, 7.6], "4": [7, 8], "5": [7.1, 8.2], "6": [11, 10.4], "7": [10.4, 10], "8": [10, 9.6] };

const CHILD_UPPER: Record<string, [number, number]> = { "1": [6.5, 5.2], "2": [5.2, 4.8], "3": [7, 7], "4": [7.3, 8.5], "5": [8.8, 9.6] };
const CHILD_LOWER: Record<string, [number, number]> = { "1": [4.2, 4], "2": [4.6, 4.2], "3": [5.8, 5.6], "4": [7.8, 7.2], "5": [9.8, 8.8] };
export const CHILD_UPPER_ROW = ["55", "54", "53", "52", "51", "61", "62", "63", "64", "65"];
export const CHILD_LOWER_ROW = ["85", "84", "83", "82", "81", "71", "72", "73", "74", "75"];

export const UPPER_ROW = ["18", "17", "16", "15", "14", "13", "12", "11", "21", "22", "23", "24", "25", "26", "27", "28"];
export const LOWER_ROW = ["48", "47", "46", "45", "44", "43", "42", "41", "31", "32", "33", "34", "35", "36", "37", "38"];

// Contorno y surcos de cada tipo, centrado en 0,0. El lado vestibular (hacia la mejilla o el labio) es -y.
export function toothPaths(kind: ToothKind, w: number, d: number) {
  const hw = w / 2, hd = d / 2;
  switch (kind) {
    case "incisor": {
      const h = d * 0.74;
      return {
        outline: `M${-hw},${-h / 2 + 1.4} Q${-hw},${-h / 2} ${-hw + 1.6},${-h / 2} L${hw - 1.6},${-h / 2} Q${hw},${-h / 2} ${hw},${-h / 2 + 1.4} Q${hw * 0.9},${h / 2} 0,${h / 2} Q${-hw * 0.9},${h / 2} ${-hw},${-h / 2 + 1.4}Z`,
        grooves: `M${-hw * 0.62},${-h * 0.12} L${hw * 0.62},${-h * 0.12}`,
      };
    }
    case "canine":
      return {
        outline: `M0,${-hd} C${hw * 1.3},${-hd * 0.9} ${hw * 1.3},${hd * 0.55} 0,${hd} C${-hw * 1.3},${hd * 0.55} ${-hw * 1.3},${-hd * 0.9} 0,${-hd}Z`,
        grooves: `M0,${-hd * 0.55} L0,${hd * 0.3} M${-hw * 0.5},${-hd * 0.05} L0,${-hd * 0.2} L${hw * 0.5},${-hd * 0.05}`,
      };
    case "premolar":
      return {
        outline: `M0,${-hd} C${hw * 1.34},${-hd} ${hw * 1.34},${hd} 0,${hd} C${-hw * 1.34},${hd} ${-hw * 1.34},${-hd} 0,${-hd}Z`,
        grooves: `M${-hw * 0.55},0 C${-hw * 0.2},${-hd * 0.12} ${hw * 0.2},${-hd * 0.12} ${hw * 0.55},0`,
      };
    case "molar":
      return {
        outline: `M${-hw + 2.2},${-hd} C${-hw * 0.2},${-hd - 0.9} ${hw * 0.2},${-hd - 0.9} ${hw - 2.2},${-hd} Q${hw},${-hd} ${hw},${-hd + 2.2} C${hw + 0.8},${-hd * 0.2} ${hw + 0.8},${hd * 0.2} ${hw},${hd - 2.2} Q${hw},${hd} ${hw - 2.2},${hd} C${hw * 0.2},${hd + 0.9} ${-hw * 0.2},${hd + 0.9} ${-hw + 2.2},${hd} Q${-hw},${hd} ${-hw},${hd - 2.2} C${-hw - 0.8},${hd * 0.2} ${-hw - 0.8},${-hd * 0.2} ${-hw},${-hd + 2.2} Q${-hw},${-hd} ${-hw + 2.2},${-hd}Z`,
        grooves: `M${-hw * 0.6},${hd * 0.05} L${hw * 0.6},${-hd * 0.05} M${-hw * 0.12},${-hd * 0.62} L${-hw * 0.05},${hd * 0.05} M${hw * 0.15},${-hd * 0.02} L${hw * 0.05},${hd * 0.6}`,
      };
  }
}

const MOLAR_GROOVES = "M24 12.5v8M24 27.5v8M12.5 24h8M27.5 24h8";

function ToothBody({ kind, w, d, fill, stroke, groove, strokeWidth, grooveWidth, showGrooves = true }: { kind: ToothKind; w: number; d: number; fill: string; stroke: string; groove: string; strokeWidth: number; grooveWidth: number; showGrooves?: boolean }) {
  if (kind === "molar") {
    const sx = (w * 1.12) / 38, sy = (d * 1.12) / 38;
    return (
      <g transform={`scale(${sx} ${sy}) translate(-24 -24)`}>
        <path d={MOLAR_CROWN_PATH} fill={fill} stroke={stroke} strokeWidth={strokeWidth} vectorEffect="non-scaling-stroke" strokeLinejoin="round" style={{ transition: "fill .25s" }} />
        {showGrooves && <path d={MOLAR_GROOVES} fill="none" stroke={groove} strokeWidth={grooveWidth} vectorEffect="non-scaling-stroke" strokeLinecap="round" opacity={0.8} />}
      </g>
    );
  }
  const { outline, grooves } = toothPaths(kind, w, d);
  return (
    <>
      <path d={outline} fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" style={{ transition: "fill .25s" }} />
      {showGrooves && <path d={grooves} fill="none" stroke={groove} strokeWidth={grooveWidth} strokeLinecap="round" opacity={0.8} />}
    </>
  );
}

// Contorno de un diente como elemento SVG (sirve también dentro de un clipPath).
export function ToothOutline({ kind, w, d, ...rest }: { kind: ToothKind; w: number; d: number } & Omit<React.SVGProps<SVGPathElement>, "d" | "ref">) {
  if (kind === "molar") {
    const sx = (w * 1.12) / 38, sy = (d * 1.12) / 38;
    return <path d={MOLAR_CROWN_PATH} transform={`scale(${sx} ${sy}) translate(-24 -24)`} vectorEffect="non-scaling-stroke" {...rest} />;
  }
  return <path d={toothPaths(kind, w, d).outline} {...rest} />;
}

// Media anchura y media profundidad visibles de cada forma (para repartir las 5 caras).
export function toothHalfBox(kind: ToothKind, w: number, d: number): [number, number] {
  if (kind === "molar") return [w * 0.56, d * 0.56];
  if (kind === "incisor") return [w * 0.5, d * 0.37];
  return [w * 0.62, d * 0.5];
}

export interface PlacedTooth {
  n: string;
  kind: ToothKind;
  x: number;
  y: number;
  rot: number;
  w: number;
  d: number;
  lower: boolean;
  order: number; // 0 = incisivo central, crece hacia atrás
}

// Coloca los 16 dientes de una arcada uno junto al otro sobre media elipse (más profunda que ancha, como la boca).
// El largo de la curva se ajusta a la suma de los anchos reales, así los dientes quedan en contacto.
export function archLayout(arch: "upper" | "lower", scale: number, set: "adult" | "child" = "adult"): PlacedTooth[] {
  const child = set === "child";
  const row = arch === "upper" ? (child ? CHILD_UPPER_ROW : UPPER_ROW) : child ? CHILD_LOWER_ROW : LOWER_ROW;
  const dims = arch === "upper" ? (child ? CHILD_UPPER : UPPER) : child ? CHILD_LOWER : LOWER;
  const thetaMax = 1.36;
  const ratio = arch === "upper" ? 1.08 : 1.0; // profundidad / ancho de la arcada
  const widths = row.map((n) => dims[n[1]][0] * scale);
  const sumW = widths.reduce((p, c) => p + c, 0) * 1.015;
  const steps = 800;
  const unit: { x: number; y: number; s: number }[] = [];
  let s = 0;
  for (let i = 0; i <= steps; i++) {
    const t = -thetaMax + (2 * thetaMax * i) / steps;
    const x = Math.sin(t);
    const y = ratio * (1 - Math.cos(t));
    if (i > 0) s += Math.hypot(x - unit[i - 1].x, y - unit[i - 1].y);
    unit.push({ x, y, s });
  }
  const a = sumW / s; // radio horizontal para que la curva mida lo que miden los dientes
  let acc = 0;
  const lower = arch === "lower";
  return row.map((n, i) => {
    const mid = acc + widths[i] / 2;
    acc += widths[i] * 1.015;
    const target = mid / a;
    const k = Math.max(1, unit.findIndex((p) => p.s >= target));
    const p = unit[k];
    const q = unit[k - 1];
    const rot = (Math.atan2(p.y - q.y, p.x - q.x) * 180) / Math.PI;
    const r2 = (v: number) => Math.round(v * 100) / 100; // redondeo: el servidor y el navegador dan el mismo SVG
    return { n, kind: kindOf(n), x: r2(p.x * a), y: r2(lower ? -p.y * a : p.y * a), rot: r2(lower ? -rot : rot), w: widths[i], d: dims[n[1]][1] * scale, lower, order: Number(n[1]) - 1 };
  });
}

export type ToothMark = "caries" | "restauracion" | "ausente";
const MARK_FILL: Record<ToothMark, string> = { caries: "#d63a3a", restauracion: "#2442d4", ausente: "#eef1f6" };

interface ArchProps {
  arches?: ("upper" | "lower")[];
  selected?: string | null;
  onPick?: (n: string) => void;
  marks?: Record<string, ToothMark>;
  className?: string;
  label?: string;
  tone?: "light" | "dark";
  playful?: boolean; // modo "juego": encías, relieve, dientes que respiran y destellos al elegir
}

// Recorrido suave por el centro de los dientes de una arcada (para dibujar la encía).
function gumPath(teeth: PlacedTooth[]) {
  if (teeth.length < 2) return "";
  const pts = teeth.map((t) => [t.x, t.y]);
  const first = pts[0], second = pts[1], last = pts[pts.length - 1], prev = pts[pts.length - 2];
  const ext = (a: number[], b: number[], k: number) => [a[0] + (a[0] - b[0]) * k, a[1] + (a[1] - b[1]) * k];
  const all = [ext(first, second, 0.6), ...pts, ext(last, prev, 0.6)];
  let d = `M${all[0][0]},${all[0][1]}`;
  for (let i = 1; i < all.length - 1; i++) {
    const mx = (all[i][0] + all[i + 1][0]) / 2, my = (all[i][1] + all[i + 1][1]) / 2;
    d += ` Q${all[i][0]},${all[i][1]} ${mx},${my}`;
  }
  d += ` L${all[all.length - 1][0]},${all[all.length - 1][1]}`;
  return d;
}

const SPARKS = Array.from({ length: 10 }, (_, i) => {
  const a = (i / 10) * Math.PI * 2;
  return { dx: Math.cos(a), dy: Math.sin(a), c: ["#d8c3a0", "#ffffff", "#8fa2ec"][i % 3], r: i % 2 ? 2.2 : 3 };
});

// Las dos arcadas como se ven en la boca: superior arriba (incisivos al frente), inferior abajo.
export function DentalArch({ arches = ["upper", "lower"], selected, onPick, marks = {}, className, label = "Dientes vistos desde arriba", tone = "light", playful = false }: ArchProps) {
  const reduce = useReducedMotion();
  const uid = useId().replace(/:/g, "");
  const [hover, setHover] = useState<string | null>(null);
  const { teeth, box, upper, lower } = useMemo(() => {
    const up = arches.includes("upper") ? archLayout("upper", 2.2) : [];
    const low = arches.includes("lower") ? archLayout("lower", 2.2) : [];
    const upDepth = up.length ? Math.max(...up.map((t) => t.y)) : 0;
    const lowDepth = low.length ? Math.max(...low.map((t) => -t.y)) : 0;
    const gap = 64;
    const lowPlaced = low.map((t) => ({ ...t, y: t.y + upDepth + gap + lowDepth }));
    const out = [...up, ...lowPlaced];
    const pad = playful ? 26 : 14;
    const xs = out.map((t) => t.x), ys = out.map((t) => t.y);
    return { teeth: out, upper: up, lower: lowPlaced, box: { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad, w: Math.max(...xs) - Math.min(...xs) + pad * 2, h: Math.max(...ys) - Math.min(...ys) + pad * 2 } };
  }, [arches, playful]);
  const ink = tone === "dark" && !playful ? "#ffffff" : "#0e1a2e";
  const enamel = playful ? `url(#en${uid})` : tone === "dark" ? "rgba(255,255,255,0.1)" : "#ffffff";
  const interactive = !!onPick;
  const sel = teeth.find((t) => t.n === selected);
  const hint = !selected && playful && interactive ? teeth.find((t) => t.n === "46") : undefined;
  const gumW = 2.2 * 11.5;

  return (
    <svg viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} className={className} role={interactive ? "group" : "img"} aria-label={label}>
      {playful && (
        <defs>
          <radialGradient id={`en${uid}`} cx="38%" cy="32%" r="75%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="70%" stopColor="#f1f3f8" />
            <stop offset="100%" stopColor="#d9dfe9" />
          </radialGradient>
          <radialGradient id={`sel${uid}`} cx="38%" cy="32%" r="75%">
            <stop offset="0%" stopColor="#5b74ff" />
            <stop offset="100%" stopColor="#1c36a8" />
          </radialGradient>
          <filter id={`sh${uid}`} x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="1.6" stdDeviation="1.3" floodColor="#3a0d1a" floodOpacity="0.35" />
          </filter>
        </defs>
      )}

      {/* encías */}
      {playful &&
        [upper, lower].map((arch, i) =>
          arch.length ? (
            <motion.g key={`gum${i}`} initial={reduce ? false : { opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ duration: 0.6 }}>
              <path d={gumPath(arch)} fill="none" stroke="#c9566d" strokeWidth={gumW + 7} strokeLinecap="round" strokeLinejoin="round" />
              <path d={gumPath(arch)} fill="none" stroke="#f3a3b2" strokeWidth={gumW} strokeLinecap="round" strokeLinejoin="round" />
              <path d={gumPath(arch)} fill="none" stroke="#ffc6d0" strokeWidth={gumW * 0.35} strokeLinecap="round" strokeLinejoin="round" opacity={0.55} transform="translate(0 -2)" />
            </motion.g>
          ) : null,
        )}

      {teeth.map((t) => {
        const isSel = selected === t.n;
        const isHover = hover === t.n;
        const mark = marks[t.n];
        const fill = isSel ? (playful ? `url(#sel${uid})` : "#2442d4") : mark ? MARK_FILL[mark] : isHover && !playful ? "#e8ecfb" : enamel;
        const lines = isSel ? "#ffffff" : mark && mark !== "ausente" ? "#ffffff" : playful ? "#9aa6ba" : ink;
        const outline = isSel ? "#1c36a8" : playful ? (isHover ? "#2442d4" : "#b9c2d2") : ink;
        return (
          <motion.g
            key={t.n}
            initial={reduce ? false : { opacity: 0, scale: 0.3, y: playful ? -14 : 0 }}
            whileInView={{ opacity: 1, scale: 1, y: 0 }}
            viewport={{ once: true, margin: "-5% 0px" }}
            transition={{ type: "spring", stiffness: 260, damping: 15, delay: reduce ? 0 : 0.045 * t.order + (t.lower ? 0.18 : 0) }}
            style={{ transformBox: "fill-box", transformOrigin: "center" }}
          >
            <motion.g
              animate={playful && !reduce && !isSel ? { y: [0, -1.4, 0] } : { y: 0 }}
              transition={playful && !reduce ? { duration: 2.6, repeat: Infinity, ease: "easeInOut", delay: (t.order + (t.n[0] === "2" || t.n[0] === "3" ? 0.5 : 0)) * 0.18 } : undefined}
            >
              <g transform={`translate(${t.x} ${t.y}) rotate(${t.rot})${t.lower ? " scale(1 -1)" : ""}`}>
                <motion.g
                  style={{ transformBox: "fill-box", transformOrigin: "center" }}
                  animate={{ scale: isSel ? 1.22 : isHover ? (playful ? 1.16 : 1.08) : 1, rotate: isSel && playful && !reduce ? [0, -8, 8, -4, 0] : 0 }}
                  transition={{ scale: { type: "spring", stiffness: 480, damping: 16 }, rotate: { duration: 0.5 } }}
                  whileTap={interactive ? { scale: 0.9 } : undefined}
                  onMouseEnter={() => interactive && setHover(t.n)}
                  onMouseLeave={() => interactive && setHover(null)}
                  onClick={() => onPick?.(t.n)}
                  onKeyDown={(e) => {
                    if (onPick && (e.key === "Enter" || e.key === " ")) {
                      e.preventDefault();
                      onPick(t.n);
                    }
                  }}
                  tabIndex={interactive ? 0 : undefined}
                  role={interactive ? "button" : undefined}
                  aria-pressed={interactive ? isSel : undefined}
                  aria-label={interactive ? `Pieza ${t.n}, ${toothName(t.n)}` : undefined}
                  className={interactive ? "cursor-pointer outline-none [&:focus-visible_path]:stroke-[#2442d4]" : undefined}
                  filter={playful ? `url(#sh${uid})` : undefined}
                >
                  <ToothBody kind={t.kind} w={t.w} d={t.d} fill={fill} stroke={outline} groove={lines} strokeWidth={playful ? 1.2 : 1.5} grooveWidth={1.1} showGrooves={mark !== "ausente"} />
                  {mark === "ausente" && <path d={`M${-t.w * 0.3},${-t.d * 0.3} L${t.w * 0.3},${t.d * 0.3} M${t.w * 0.3},${-t.d * 0.3} L${-t.w * 0.3},${t.d * 0.3}`} stroke="#2442d4" strokeWidth={1.6} strokeLinecap="round" />}
                </motion.g>
              </g>
            </motion.g>
          </motion.g>
        );
      })}

      {/* pista: "toca aquí" hasta que eligen un diente */}
      <AnimatePresence>
        {hint && !reduce && (
          <motion.g key="hint" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ delay: 1.6 }} pointerEvents="none">
            <motion.circle cx={hint.x} cy={hint.y} fill="none" stroke="#ffffff" strokeWidth={2} initial={{ r: 10, opacity: 0.9 }} animate={{ r: 30, opacity: 0 }} transition={{ duration: 1.4, repeat: Infinity, ease: "easeOut" }} />
            <motion.circle cx={hint.x} cy={hint.y} r={6} fill="#ffffff" animate={{ scale: [1, 0.7, 1] }} transition={{ duration: 1.4, repeat: Infinity }} style={{ transformBox: "fill-box", transformOrigin: "center" }} />
          </motion.g>
        )}
      </AnimatePresence>

      {/* al elegir: anillo, destellos y pulso de "aquí duele" */}
      {sel && !reduce && (
        <g key={sel.n} pointerEvents="none">
          <motion.circle cx={sel.x} cy={sel.y} fill="none" stroke={playful ? "#ffffff" : "#2442d4"} strokeWidth={2} initial={{ r: 8, opacity: 0.9 }} animate={{ r: 34, opacity: 0 }} transition={{ duration: 0.8, ease: "easeOut" }} />
          {playful &&
            SPARKS.map((p, i) => (
              <motion.circle key={i} r={p.r} fill={p.c} initial={{ cx: sel.x, cy: sel.y, opacity: 1 }} animate={{ cx: sel.x + p.dx * 30, cy: sel.y + p.dy * 30, opacity: 0 }} transition={{ duration: 0.7, ease: "easeOut", delay: 0.05 }} />
            ))}
          {playful && (
            <motion.circle cx={sel.x} cy={sel.y} fill="none" stroke="#d8c3a0" strokeWidth={1.6} strokeDasharray="3 4" initial={{ r: 16, opacity: 0.8 }} animate={{ r: 24, opacity: 0 }} transition={{ duration: 1.2, repeat: Infinity, ease: "easeOut", delay: 0.6 }} />
          )}
        </g>
      )}
    </svg>
  );
}

// Un diente suelto, visto desde arriba (viñetas, íconos).
export function ToothIcon({ kind, size = 40, fill = "#ffffff", accent, className }: { kind: ToothKind; size?: number; fill?: string; accent?: string; className?: string }) {
  const dims: Record<ToothKind, [number, number]> = { incisor: [30, 34], canine: [26, 32], premolar: [26, 32], molar: [34, 36] };
  const [w, d] = dims[kind];
  return (
    <svg width={size} height={size} viewBox="-22 -22 44 44" className={className} aria-hidden>
      <ToothBody kind={kind} w={w} d={d} fill={accent ?? fill} stroke="#0e1a2e" groove={accent ? "#ffffff" : "#0e1a2e"} strokeWidth={2.2} grooveWidth={1.8} />
    </svg>
  );
}

// Marca por defecto de un consultorio: una muela vista desde arriba con sus cuatro cúspides.
// El color de fondo y la cúspide resaltada cambian según el nombre, así cada consultorio tiene la suya.
export const MOLAR_CROWN = MOLAR_CROWN_PATH;
export function MolarMark({ seed, size = 40, className }: { seed: string; size?: number | string; className?: string }) {
  let h = 7;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const bg = ["#2442d4", "#0e1a2e", "#1c36a8"][h % 3];
  const cusp = [
    [15.6, 15.6],
    [32.4, 15.6],
    [15.6, 32.4],
    [32.4, 32.4],
  ][(h >> 2) % 4];
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={className} aria-hidden>
      <path d={MOLAR_CROWN} fill={bg} />
      <circle cx={cusp[0]} cy={cusp[1]} r={5.2} fill="#d8c3a0" />
      <path d="M24 12.5v8M24 27.5v8M12.5 24h8M27.5 24h8" stroke="#ffffff" strokeWidth={2.4} strokeLinecap="round" />
      <circle cx={24} cy={24} r={2.6} fill="#ffffff" />
    </svg>
  );
}
