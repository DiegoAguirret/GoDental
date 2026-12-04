"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, animate, motion, useInView, useMotionValue } from "motion/react";
import { useReducedMotion } from "@/core/useReducedMotion";
import { priceLabel } from "@/core/price";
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

const EASE = [0.2, 0.7, 0.2, 1] as const;

// ---------- Portada sin fotos: la muela de porcelana ----------
// Solo se usa cuando el consultorio aún no subió fotos: una foto real del consultorio genera más confianza.

export function HeroTooth() {
  const webgl = useWebGL();
  const reduce = useReducedMotion();
  return (
    <div className="absolute inset-0 overflow-hidden bg-night">
      {webgl ? (
        <motion.div className="absolute inset-0" initial={reduce ? false : { opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1.4, ease: EASE }}>
          <HeroToothCanvas />
        </motion.div>
      ) : (
        <div className="absolute inset-0 grid place-items-center p-10">
          <DentalArch tone="dark" className="w-full max-w-[460px]" label="Dientes de las dos arcadas" />
        </div>
      )}
    </div>
  );
}

// ---------- Conoce tu tratamiento: una escena 3D que se recorre con botones ----------
// Antes eran dos secciones de varias pantallas que avanzaban con el scroll; ahora la persona elige
// el paso y el modelo se anima hasta él. Ocupa una sola pantalla y se entiende sin instrucciones.

type Step = { title: string; body: string; tip?: string; match?: RegExp; at: number };
const TOPICS: { id: "muela" | "implante"; label: string; intro: string; steps: Step[] }[] = [
  {
    id: "muela",
    label: "Por dentro de una muela",
    intro: "Cuatro capas, cada una con su tratamiento.",
    steps: [
      { title: "Esmalte", body: "La capa más dura del cuerpo. Con el tiempo se mancha y acumula sarro.", tip: "Se cuida con limpieza y blanqueamiento.", match: /limpieza|blanque/, at: 0.25 },
      { title: "Dentina", body: "Debajo del esmalte. Cuando la caries llega aquí aparece la sensibilidad al frío y al dulce.", tip: "Se repara con una curación del color del diente.", match: /resina|curaci/, at: 0.45 },
      { title: "Pulpa", body: "El nervio y los vasos de la muela. Si se infecta, duele de verdad.", tip: "Se puede salvar con una endodoncia.", match: /endodon/, at: 0.67 },
      { title: "Raíces", body: "Sujetan la muela al hueso. Cuando ya no se puede salvar, se retira con cuidado.", tip: "Extracción con anestesia local.", match: /extracci/, at: 0.9 },
    ],
  },
  {
    id: "implante",
    label: "Implante dental",
    intro: "Así se repone una pieza que falta.",
    steps: [
      { title: "Tornillo", body: "Un tornillo de titanio se coloca en el hueso y hace de raíz nueva. El hueso lo integra en unos meses.", match: /implante/, at: 0.34 },
      { title: "Pilar", body: "Encima va el pilar: la pieza que une la raíz nueva con el diente que se ve.", match: /implante/, at: 0.63 },
      { title: "Corona", body: "Al final, una corona hecha a la medida y del color de tus dientes.", match: /implante|corona/, at: 0.93 },
    ],
  },
];
const AUTO_MS = 4800;

export function TreatmentExplainer({ services, canBook, onBook, askLink }: { services: Service[]; canBook: boolean; onBook: (s: Service) => void; askLink: string }) {
  const box = useRef<HTMLElement>(null);
  const near = useInView(box, { margin: "300px 0px" });
  const seen = useInView(box, { amount: 0.45 });
  const webgl = useWebGL();
  const reduce = useReducedMotion();
  const [topicIdx, setTopicIdx] = useState(0);
  const [step, setStep] = useState(0);
  const [auto, setAuto] = useState(true);
  const progress = useMotionValue(0);
  const topic = TOPICS[topicIdx];
  const cur = topic.steps[step];
  const service = cur.match ? services.find((s) => cur.match!.test(s.name.toLowerCase())) : undefined;
  const playing = auto && seen && !reduce;

  // El modelo se anima hasta el paso elegido (o salta, si la persona prefiere sin movimiento).
  useEffect(() => {
    const c = animate(progress, cur.at, { duration: reduce ? 0 : 1.1, ease: EASE });
    return () => c.stop();
  }, [cur.at, progress, reduce]);

  // Avanza solo mientras se ve y nadie tocó los botones.
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => setStep((s) => (s + 1) % topic.steps.length), AUTO_MS);
    return () => clearTimeout(t);
  }, [playing, step, topic.steps.length]);

  const pickTopic = (i: number) => {
    setTopicIdx(i);
    setStep(0);
    progress.set(0);
  };
  const go = (i: number) => {
    setAuto(false);
    setStep((i + topic.steps.length) % topic.steps.length);
  };

  return (
    <section ref={box} id="tratamientos" className="bg-night text-white px-5 sm:px-8 py-20 lg:py-28" aria-labelledby="tratamientos-titulo">
      <div className="mx-auto max-w-[1200px]">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <h2 id="tratamientos-titulo" className="text-[clamp(2rem,3.6vw,3.2rem)] font-extrabold leading-[1.05]">Conoce tu tratamiento</h2>
            <p className="mt-3 max-w-[48ch] text-[17px] text-white/75">{topic.intro} Elige un paso y el modelo te lo muestra.</p>
          </div>
          <div className="inline-flex rounded-xl bg-white/10 p-1" role="tablist" aria-label="Tema">
            {TOPICS.map((t, i) => (
              <button key={t.id} type="button" role="tab" aria-selected={i === topicIdx} onClick={() => pickTopic(i)} className={cx("relative h-10 rounded-lg px-4 text-[15px] font-semibold transition-colors", i === topicIdx ? "text-ink" : "text-white/80 hover:text-white")}>
                {i === topicIdx && <motion.span layoutId="tema-activo" className="absolute inset-0 rounded-lg bg-white" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
                <span className="relative">{t.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-7">
            <div className="relative h-[340px] overflow-hidden rounded-3xl bg-[radial-gradient(120%_90%_at_50%_20%,#1b2a5c_0%,#0a1430_70%)] sm:h-[420px] lg:h-[520px]">
              {near && webgl ? (
                topic.id === "muela" ? <ExplodeCanvas key="muela" progress={progress} /> : <ImplantCanvas key="implante" progress={progress} />
              ) : (
                <div className="absolute inset-0 grid place-items-center p-10">
                  <DentalArch tone="dark" className="w-full max-w-[380px]" label="Dientes de las dos arcadas" />
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 p-4">
                <span className="rounded-full bg-white/10 px-3 py-1.5 text-[14px] font-semibold text-white/85 backdrop-blur">
                  Paso {step + 1} de {topic.steps.length} · {cur.title}
                </span>
                <div className="flex gap-2">
                  <button type="button" aria-label="Paso anterior" onClick={() => go(step - 1)} className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-lg hover:bg-white/20">←</button>
                  <button type="button" aria-label="Paso siguiente" onClick={() => go(step + 1)} className="grid h-10 w-10 place-items-center rounded-full bg-white text-lg text-ink hover:bg-enamel">→</button>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col gap-2">
          <ol className="flex flex-col gap-2" aria-label={topic.label}>
            {topic.steps.map((s, i) => {
              const on = i === step;
              return (
                <li key={`${topic.id}-${s.title}`}>
                  <button type="button" aria-expanded={on} onClick={() => go(i)} className={cx("relative w-full overflow-hidden rounded-2xl p-5 text-left transition-colors", on ? "bg-white/10" : "hover:bg-white/5")}>
                    <span className="flex items-baseline gap-3">
                      <span className={cx("font-display text-[15px] font-bold tabular-nums", on ? "text-gold" : "text-white/45")}>0{i + 1}</span>
                      <span className={cx("font-display text-[22px] font-bold leading-tight", on ? "text-white" : "text-white/70")}>{s.title}</span>
                    </span>
                    <AnimatePresence initial={false}>
                      {on && (
                        <motion.span key="body" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: EASE }} className="block overflow-hidden">
                          <span className="block pt-2 text-[17px] leading-relaxed text-white/80">{s.body}</span>
                          {s.tip && <span className="mt-1 block text-[15px] font-semibold text-gold">{s.tip}</span>}
                        </motion.span>
                      )}
                    </AnimatePresence>
                    {on && playing && <motion.span key={`barra-${topic.id}-${step}`} aria-hidden className="absolute bottom-0 left-0 h-[2px] w-full origin-left bg-gold" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: AUTO_MS / 1000, ease: "linear" }} />}
                  </button>
                </li>
              );
            })}
          </ol>
            <div className="mt-2 rounded-2xl border border-white/10 p-5" aria-live="polite">
              {service ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-[17px]">
                    {service.name} · <b>{priceLabel(service)}</b>
                  </p>
                  {canBook && (
                    <button type="button" onClick={() => onBook(service)} className="h-11 rounded-xl bg-white px-5 font-semibold text-ink hover:bg-enamel">
                      Reservar
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-[17px] text-white/80">¿No sabes si es tu caso?</p>
                  <a target="_blank" rel="noreferrer" href={askLink} className="inline-flex h-11 items-center rounded-xl bg-white px-5 font-semibold text-ink hover:bg-enamel">
                    Preguntar al doctor
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
