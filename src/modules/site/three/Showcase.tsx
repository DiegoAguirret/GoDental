"use client";

import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion, useInView, useMotionValueEvent, useScroll, useTransform, type MotionValue } from "motion/react";
import { useReducedMotion } from "@/core/useReducedMotion";
import { soles } from "@/core/format";
import type { Service } from "@/core/types";
import { cx } from "@/components/ui";
import { DentalArch } from "@/components/teeth";

// Escenas 3D: se cargan solo en el navegador y solo cuando la sección está cerca de la pantalla.
const HeroToothCanvas = dynamic(() => import("./Stage").then((m) => m.HeroToothCanvas), { ssr: false });
const ExplodeCanvas = dynamic(() => import("./Stage").then((m) => m.ExplodeCanvas), { ssr: false });
const ImplantCanvas = dynamic(() => import("./Stage").then((m) => m.ImplantCanvas), { ssr: false });

let webglCache: boolean | undefined;
function hasWebGL() {
  if (webglCache === undefined) {
    try {
      const c = document.createElement("canvas");
      webglCache = !!(c.getContext("webgl2") || c.getContext("webgl"));
    } catch {
      webglCache = false;
    }
  }
  return webglCache;
}
const noop = () => () => {};
export const useWebGL = () => useSyncExternalStore(noop, hasWebGL, () => false);

// Fondo de estudio: azul noche plano; la luz la pone la escena 3D.
const STUDIO_BG = "bg-[#0b1546]";

// ---------- Portada: la muela de porcelana ----------

export function HeroTooth() {
  const webgl = useWebGL();
  const reduce = useReducedMotion();
  return (
    <div className={cx("absolute inset-0 overflow-hidden", STUDIO_BG)}>
      {webgl ? (
        <motion.div className="absolute inset-0" initial={reduce ? false : { opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1.4, ease: [0.2, 0.7, 0.2, 1] }}>
          <HeroToothCanvas />
        </motion.div>
      ) : (
        <div className="absolute inset-0 grid place-items-center p-10">
          <DentalArch tone="dark" className="w-full max-w-[460px]" label="Dientes de las dos arcadas" />
        </div>
      )}
      <div className="absolute inset-x-0 bottom-0 p-5 lg:p-8 flex items-end justify-between gap-4 text-white">
        <p className="max-w-[26ch] text-[15px] text-white/80">Muévela con el cursor. Abajo te mostramos cómo es por dentro.</p>
        <a href="#por-dentro" className="group shrink-0 inline-flex h-11 items-center gap-2 rounded-full bg-white/10 px-5 text-[15px] font-semibold hover:bg-white/20">
          Ver por dentro
          <motion.span aria-hidden animate={reduce ? undefined : { y: [0, 3, 0] }} transition={{ duration: 1.6, repeat: Infinity }}>
            ↓
          </motion.span>
        </a>
      </div>
    </div>
  );
}

// ---------- Sección fija que avanza con el scroll ----------

function useStage(progress: MotionValue<number>, cuts: number[]) {
  const at = (v: number) => cuts.filter((c) => v >= c).length - 1;
  const [stage, setStage] = useState(() => at(progress.get()));
  useMotionValueEvent(progress, "change", (v) => {
    const s = at(v);
    if (s !== stage) setStage(s);
  });
  return stage;
}

function ScrollScene({ id, label, height, canvas, children, flip }: { id: string; label: string; height: string; canvas: (p: MotionValue<number>) => ReactNode; children: (p: MotionValue<number>) => ReactNode; flip?: boolean }) {
  const ref = useRef<HTMLElement>(null);
  const near = useInView(ref, { margin: "300px 0px" });
  const webgl = useWebGL();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const bar = useTransform(scrollYProgress, [0, 1], [0, 1]);
  return (
    <section ref={ref} id={id} aria-label={label} className={cx("relative text-white", height, STUDIO_BG)}>
      <div className="sticky top-0 h-svh overflow-hidden">
        <div className="mx-auto grid h-full max-w-[1440px] grid-rows-[46svh_1fr] lg:grid-rows-1 lg:grid-cols-12">
          <div className={cx("relative lg:col-span-7", flip && "lg:order-2")}>{near && webgl ? canvas(scrollYProgress) : null}</div>
          <div className={cx("relative lg:col-span-5 flex flex-col justify-start lg:justify-center px-5 sm:px-8 lg:px-12 pb-8", flip && "lg:order-1")}>{children(scrollYProgress)}</div>
        </div>
        <motion.div aria-hidden className="absolute bottom-0 left-0 h-[3px] w-full origin-left bg-[#f2b8c0]" style={{ scaleX: bar }} />
      </div>
    </section>
  );
}

function StageList({ items, stage }: { items: { title: string }[]; stage: number }) {
  return (
    <ol className="mt-6 grid grid-cols-4 gap-2" aria-hidden>
      {items.map((it, i) => (
        <li key={it.title} className="text-[13px] sm:text-[15px]">
          <div className="h-1 rounded-full bg-white/15 overflow-hidden">
            <motion.div className="h-full bg-white origin-left" initial={false} animate={{ scaleX: stage >= i ? 1 : 0 }} transition={{ duration: 0.45 }} />
          </div>
          <span className={cx("mt-2 block font-semibold transition-colors", stage === i ? "text-white" : "text-white/55")}>{it.title}</span>
        </li>
      ))}
    </ol>
  );
}

const enter = { initial: { opacity: 0, y: 26, filter: "blur(6px)" }, animate: { opacity: 1, y: 0, filter: "blur(0px)" }, exit: { opacity: 0, y: -18, filter: "blur(6px)" }, transition: { duration: 0.45, ease: [0.2, 0.7, 0.2, 1] as const } };

// ---------- Por dentro de una muela ----------

const LAYERS = [
  { title: "Esmalte", body: "La capa más dura del cuerpo. Con el tiempo se mancha y acumula sarro.", match: /limpieza|blanque/, tip: "Se cuida con limpieza y blanqueamiento." },
  { title: "Dentina", body: "Debajo del esmalte. Cuando la caries llega aquí aparece la sensibilidad al frío y al dulce.", match: /resina|curaci/, tip: "Se repara con una curación del color del diente." },
  { title: "Pulpa", body: "El nervio y los vasos de la muela. Si se infecta, duele de verdad.", match: /endodon/, tip: "Se salva con una endodoncia." },
  { title: "Raíces", body: "Sujetan la muela al hueso. Cuando ya no se puede salvar, se retira con cuidado.", match: /extracci/, tip: "Extracción simple, con anestesia local." },
];

export function AnatomyScroll({ services, canBook, onBook }: { services: Service[]; canBook: boolean; onBook: (s: Service) => void }) {
  return (
    <ScrollScene id="por-dentro" label="Por dentro de una muela" height="h-[260svh]" canvas={(p) => <ExplodeCanvas progress={p} />}>
      {(p) => <AnatomyText progress={p} services={services} canBook={canBook} onBook={onBook} />}
    </ScrollScene>
  );
}

function AnatomyText({ progress, services, canBook, onBook }: { progress: MotionValue<number>; services: Service[]; canBook: boolean; onBook: (s: Service) => void }) {
  const stage = useStage(progress, [0, 0.1, 0.3, 0.5, 0.7]) - 1; // -1 = aún entera
  const layer = LAYERS[stage];
  const service = layer ? services.find((s) => layer.match.test(s.name.toLowerCase())) : undefined;
  return (
    <div className="max-w-[460px]">
      <h2 className="text-[clamp(2.2rem,4vw,3.6rem)] font-extrabold leading-[1.02]">Por dentro de una muela</h2>
      <StageList items={LAYERS} stage={stage} />
      <div className="mt-8 min-h-[230px]" aria-live="polite">
        <AnimatePresence mode="wait">
          {!layer ? (
            <motion.p key="intro" {...enter} className="text-[19px] text-white/85">
              Cuatro capas, cada una con su tratamiento. Sigue bajando y la abrimos para ti.
            </motion.p>
          ) : (
            <motion.div key={layer.title} {...enter}>
              <p className="font-display text-[clamp(2.4rem,4.2vw,3.4rem)] font-extrabold leading-none">{layer.title}</p>
              <p className="mt-4 text-[19px] text-white/85">{layer.body}</p>
              <p className="mt-2 text-[17px] text-[#f2b8c0] font-semibold">{layer.tip}</p>
              {service && (
                <div className="mt-6 flex flex-wrap items-center gap-4">
                  <span className="text-[17px]">
                    {service.name} · <b>{service.priceFrom ? "desde " : ""}{soles(service.price)}</b>
                  </span>
                  {canBook && (
                    <motion.button whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.95 }} onClick={() => onBook(service)} className="h-11 rounded-full bg-white px-5 font-semibold text-ink">
                      Reservar
                    </motion.button>
                  )}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

// ---------- Si te falta una pieza: el implante, pieza por pieza ----------

const IMPLANT = [
  { title: "Tornillo", body: "Un tornillo de titanio se coloca en el hueso y hace de raíz nueva. El hueso lo abraza en unos meses." },
  { title: "Pilar", body: "Encima va el pilar: la pieza que une la raíz nueva con el diente que se ve." },
  { title: "Corona", body: "Al final, una corona hecha a la medida y del color de tus dientes. Masticas y sonríes como antes." },
];

export function ImplantScroll({ askLink }: { askLink: string }) {
  return (
    <ScrollScene id="implante" label="Un implante, pieza por pieza" height="h-[220svh]" flip canvas={(p) => <ImplantCanvas progress={p} />}>
      {(p) => <ImplantText progress={p} askLink={askLink} />}
    </ScrollScene>
  );
}

function ImplantText({ progress, askLink }: { progress: MotionValue<number>; askLink: string }) {
  const stage = useStage(progress, [0, 0.05, 0.35, 0.65]) - 1;
  const step = IMPLANT[stage];
  return (
    <div className="max-w-[460px]">
      <h2 className="text-[clamp(2.2rem,4vw,3.6rem)] font-extrabold leading-[1.02]">¿Te falta una pieza?</h2>
      <p className="mt-4 text-[19px] text-white/85">Así se repone con un implante, pieza por pieza.</p>
      <div className="mt-8 min-h-[220px]" aria-live="polite">
        <AnimatePresence mode="wait">
          {step && (
            <motion.div key={step.title} {...enter}>
              <p className="font-display text-[15px] font-semibold text-white/60">Paso {stage + 1} de 3</p>
              <p className="font-display text-[clamp(2.4rem,4.2vw,3.4rem)] font-extrabold leading-none">{step.title}</p>
              <p className="mt-4 text-[19px] text-white/85">{step.body}</p>
              {stage === 2 && (
                <a target="_blank" rel="noreferrer" href={askLink} className="mt-6 inline-flex h-11 items-center rounded-full bg-white px-5 font-semibold text-ink hover:bg-enamel">
                  Preguntar si es mi caso
                </a>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
