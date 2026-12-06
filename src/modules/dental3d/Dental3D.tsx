"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { useInView } from "motion/react";
import type { ChartState } from "@/core/types";
import { DentalArch, type ToothMark } from "@/components/teeth";
import { cx } from "@/components/ui";
import { useWebGL } from "@/modules/site/three/Showcase";
import { surfaceLabel, toothName } from "@/modules/clinical/odontogram-model";
import type { Dentition } from "./anatomy";
import type { SurfaceKey } from "./geometry";
import type { Interaction, Orbit, View } from "./Scene";

const Scene = dynamic(() => import("./Scene"), { ssr: false });

export type { View, Interaction } from "./Scene";
export type { SurfaceKey } from "./geometry";

const VIEWS: { id: View; label: string }[] = [
  { id: "mordida", label: "Mordida" },
  { id: "superior", label: "Superior" },
  { id: "inferior", label: "Inferior" },
];
const ANGLES: { id: string; label: string; az: number; el: number }[] = [
  { id: "frente", label: "Frente", az: 0, el: 0.1 },
  { id: "lado", label: "Lado", az: Math.PI / 2, el: 0.1 },
  { id: "arriba", label: "Arriba", az: 0, el: 1.38 },
];
// Marca que la persona acaba de mover el modelo (pausa el giro automático unos segundos).
const touch = (o: Orbit, patch: Partial<Orbit> = {}) => Object.assign(o, patch, { lastUser: performance.now() });
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const START: Record<View, { az: number; el: number }> = { mordida: { az: 0.42, el: 0.2 }, superior: { az: 0, el: 0.95 }, inferior: { az: 0, el: 0.95 } };

// Resumen por pieza para el dibujo de respaldo (equipos sin 3D).
function summary(chart: ChartState): Record<string, ToothMark> {
  const out: Record<string, ToothMark> = {};
  for (const [n, t] of Object.entries(chart)) {
    const vals = Object.values(t.surfaces ?? {});
    if (t.whole === "ausente") out[n] = "ausente";
    else if (vals.includes("caries") || t.whole === "extraccion") out[n] = "caries";
    else if (vals.length || t.whole) out[n] = "restauracion";
  }
  return out;
}

export interface Dental3DProps {
  chart?: ChartState;
  interaction?: Interaction;
  onPick?: (n: string, s: SurfaceKey) => void;
  onHover?: (n: string | null, s: SurfaceKey | null) => void;
  selected?: string | null;
  view?: View;
  views?: boolean; // muestra Mordida / Superior / Inferior y Abrir
  angles?: boolean; // muestra Frente / Lado / Arriba
  dentition?: Dentition;
  labels?: boolean;
  zoomable?: boolean;
  autoRotate?: boolean;
  tone?: "dark" | "light";
  caption?: ReactNode; // texto de abajo cuando no hay nada señalado
  aside?: ReactNode; // a la derecha del texto de abajo (conteos)
  className?: string;
  canvasClassName?: string;
  footer?: boolean;
  label?: string;
  render3d?: boolean; // false = solo el dibujo liviano (celulares: el 3D se abre al pedirlo)
  action?: ReactNode; // a la derecha de la barra de arriba (p. ej. «Ver en 3D»)
}

export function Dental3D({ chart = {}, interaction = "tooth", onPick, onHover, selected = null, view: initialView = "mordida", views = true, angles = true, dentition = "adulto", labels = false, zoomable = false, autoRotate = false, tone = "dark", caption, aside, className, canvasClassName, footer = true, label = "Modelo dental en 3D", render3d = true, action }: Dental3DProps) {
  const box = useRef<HTMLDivElement>(null);
  const near = useInView(box, { margin: "300px 0px", once: true });
  // Se carga una vez al acercarse y, cuando sale de la pantalla, deja de dibujarse (no se descarta).
  const onScreen = useInView(box, { margin: "100px 0px" });
  const webgl = useWebGL();
  const [view, setView] = useState<View>(initialView);
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState<{ n: string; s: SurfaceKey | null } | null>(null);
  const orbit = useRef<Orbit>({ ...START[initialView], zoom: 1, lastUser: 0 });
  const press = useRef<{ x: number; y: number; az: number; el: number; moved: boolean; mouse: boolean } | null>(null);
  const dark = tone === "dark";

  // Giro lento mientras nadie lo toca.
  useEffect(() => {
    if (!autoRotate || !near || !onScreen) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const o = orbit.current;
      if (now - o.lastUser > 3500) o.az += ((now - last) / 1000) * 0.22;
      last = now;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [autoRotate, near, onScreen]);

  // Rueda del mouse: acercar o alejar (solo donde se pide, para no robarle el scroll a la página).
  useEffect(() => {
    const el = box.current;
    if (!el || !zoomable) return;
    const wheel = (ev: WheelEvent) => {
      ev.preventDefault();
      const o = orbit.current;
      touch(o, { zoom: Math.min(1.7, Math.max(0.45, o.zoom * Math.exp(ev.deltaY * 0.0012))) });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [zoomable]);

  function pickView(v: View) {
    setView(v);
    if (v !== "mordida") setOpen(false);
    touch(orbit.current, START[v]);
  }
  const hover = (n: string | null, s: SurfaceKey | null) => {
    setHovered(n ? { n, s } : null);
    onHover?.(n, s);
  };
  const pick = (n: string, s: SurfaceKey) => {
    if (press.current?.moved) return;
    onPick?.(n, s);
  };

  const btn = (active: boolean) =>
    cx("min-h-9 px-3 py-1.5 text-center text-[14px] font-semibold leading-tight transition-colors", active ? (dark ? "bg-white text-ink" : "bg-ink text-white") : dark ? "text-white/80 hover:bg-white/10" : "text-ink hover:bg-ink/5");
  const bar = cx("inline-flex rounded-xl p-1", dark ? "bg-white/10" : "bg-paper border border-line");
  const info = hovered ?? (selected ? { n: selected, s: null } : null);

  return (
    <div className={cx("relative flex flex-col", className)}>
      {(views || angles || action) && (
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
          {views ? (
            <div className="flex flex-wrap items-center gap-2">
              <div className={bar} role="radiogroup" aria-label="Arcada">
                {VIEWS.map((v) => (
                  <button key={v.id} type="button" role="radio" aria-checked={view === v.id} onClick={() => pickView(v.id)} className={btn(view === v.id)}>
                    {v.label}
                  </button>
                ))}
              </div>
              {view === "mordida" && render3d && (
                <button type="button" aria-pressed={open} onClick={() => setOpen((o) => !o)} className={cx(bar, btn(open))}>
                  {open ? "Cerrar boca" : "Abrir boca"}
                </button>
              )}
            </div>
          ) : (
            <span />
          )}
          {action}
          {angles && (
            <div className={cx(bar, "hidden sm:inline-flex")} role="group" aria-label="Ángulo de la cámara">
              {ANGLES.map((a) => (
                <button key={a.id} type="button" onClick={() => touch(orbit.current, { az: a.az, el: view === "mordida" ? a.el : Math.max(0.35, a.el) })} className={btn(false)}>
                  {a.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div
        ref={box}
        role="img"
        aria-label={label}
        className={cx("relative touch-pan-y select-none", render3d && webgl && "cursor-grab active:cursor-grabbing", canvasClassName ?? "flex-1 min-h-0")}
        onPointerDown={(ev) => (press.current = { x: ev.clientX, y: ev.clientY, az: orbit.current.az, el: orbit.current.el, moved: false, mouse: ev.pointerType === "mouse" })}
        onPointerMove={(ev) => {
          const p = press.current;
          if (!p || ev.buttons === 0) return;
          const dx = ev.clientX - p.x, dy = ev.clientY - p.y;
          if (Math.hypot(dx, dy) > 6) p.moved = true;
          const o = orbit.current;
          o.az = p.az - dx * 0.009;
          // con mouse también se inclina; en pantallas táctiles el gesto vertical sigue siendo scroll
          if (p.mouse) o.el = Math.min(1.45, Math.max(view === "mordida" ? -0.35 : 0.2, p.el + dy * 0.007));
          touch(o);
        }}
        onPointerUp={() => setTimeout(() => (press.current = null), 0)}
        onPointerLeave={() => (press.current = null)}
      >
        {near && webgl && render3d ? (
          <Scene active={onScreen} dentition={dentition} view={view} open={open} chart={chart} selected={selected} hovered={hovered} interaction={interaction} labels={labels} orbit={orbit} onHover={hover} onPick={pick} />
        ) : (
          <div className="grid h-full place-items-center p-4">
            <DentalArch arches={view === "superior" ? ["upper"] : view === "inferior" ? ["lower"] : ["upper", "lower"]} tone={tone} marks={summary(chart)} selected={selected} onPick={interaction === "none" ? undefined : (n) => onPick?.(n, "O")} className="h-full max-h-full w-auto max-w-full" label={label} />
          </div>
        )}
      </div>

      {footer && (
      <div className={cx("mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[15px] min-h-6", dark ? "text-white/85" : "text-ink-soft")} aria-live="polite">
        <span>
          {info ? (
            <>
              <b className={dark ? "text-white" : "text-ink"}>Pieza {info.n}</b> · {cap(toothName(info.n))}
              {info.s && interaction === "surface" ? <> · cara {surfaceLabel(info.n, info.s)}</> : null}
            </>
          ) : (
            (caption ?? (interaction === "none" ? "Arrastra para girar." : "Toca un diente. Arrastra para girar."))
          )}
        </span>
        {aside}
      </div>
      )}
    </div>
  );
}
