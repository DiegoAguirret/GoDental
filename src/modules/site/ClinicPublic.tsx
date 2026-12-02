"use client";

import { use, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useReducedMotion } from "@/core/useReducedMotion";
import { data, useLive } from "@/core/data";
import { dayLabel, fmtDate, fmtTime, soles, waLink } from "@/core/format";
import { hasFeature } from "@/core/features";
import { MAX_CLINIC_PHOTOS, type Appointment, type Clinic, type Promotion, type Service } from "@/core/types";
import { DEMO_PHOTOS } from "./demo-credits";
import { cx } from "@/components/ui";
import { ClinicLogo, LogoMark } from "@/components/ClinicLogo";
import { ToothIcon, kindOf, type ToothKind } from "@/components/teeth";
import { Dental3D } from "@/modules/dental3d/Dental3D";
import { toothName } from "@/modules/clinical/odontogram-model";
import { BookingFlow } from "@/modules/booking/BookingFlow";
import { ChatWidget } from "@/modules/bot/ChatWidget";
import { depositAmount, freeSlots, nextDays } from "@/modules/scheduling/service";
import { AnatomyScroll, HeroTooth, ImplantScroll } from "./three/Showcase";

const DAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const BLUE = "#2442d4";
// Un solo azul de oscuro a claro: el orden de los pasos se lee por el color.
const STAGE_TONES = [
  { bg: "#152036", fg: "#ffffff" },
  { bg: "#1b35b3", fg: "#ffffff" },
  { bg: "#2442d4", fg: "#ffffff" },
  { bg: "#8fa2ec", fg: "#152036" },
  { bg: "#d6ddfb", fg: "#152036" },
];
const H2 = "text-[clamp(2.2rem,4vw,3.6rem)] font-extrabold";

export function ClinicPublic({ slugParam }: { slugParam: Promise<{ slug: string }> }) {
  const { slug } = use(slugParam);
  const clinic = useLive(async () => (await data.list("clinics", { slug }))[0] ?? null, [slug]);
  if (clinic === undefined) return <div className="p-10 text-ink-soft">Cargando…</div>;
  if (!clinic)
    return (
      <div className="p-10">
        <h1 className="text-3xl font-bold">No encontramos este consultorio</h1>
        <p className="mt-2">Revisa el enlace o vuelve al inicio.</p>
      </div>
    );
  return <ClinicPage clinic={clinic} />;
}

// En pantallas chicas no hay desplazamiento de entrada: el texto en movimiento quedaría detrás del bloque siguiente.
const wideScreen = () => typeof window !== "undefined" && window.innerWidth >= 1024;

function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  const reduce = useReducedMotion() || !wideScreen();
  return (
    <motion.div className={className} initial={reduce ? false : { y: 28 }} whileInView={{ y: 0 }} viewport={{ once: true, margin: "-8% 0px" }} transition={{ duration: 0.55, delay, ease: [0.2, 0.7, 0.2, 1] }}>
      {children}
    </motion.div>
  );
}

function ClinicPage({ clinic }: { clinic: Clinic }) {
  const params = useSearchParams();
  // La pestaña lleva el nombre del consultorio (la página es suya, no de GoDental).
  useEffect(() => {
    document.title = `${clinic.name}${clinic.district ? ` · ${clinic.district.split(",")[0]}` : ""}`;
  }, [clinic.name, clinic.district]);
  const services = useLive(() => data.list("services", { clinicId: clinic.id }), [clinic.id]);
  const appointments = useLive(() => data.busy(clinic.id), [clinic.id]);
  const promos = useLive(() => data.list("promotions", { clinicId: clinic.id, active: true }), [clinic.id]);
  const [booking, setBooking] = useState<{ service?: Service; start?: Date } | null>(params.get("reservar") ? {} : null);

  const sorted = useMemo(() => (services ?? []).filter((s) => s.bookable).sort((a, b) => a.order - b.order), [services]);
  const main = sorted[0];
  const canBook = hasFeature(clinic, "reservaOnline");
  const infoLink = waLink(clinic.whatsappClinic, `Hola, quisiera más información sobre los servicios de ${clinic.name}.`);
  const open = () => setBooking({});

  return (
    <div className="flex-1 bg-enamel">
      <Hero clinic={clinic} main={main} appointments={appointments} canBook={canBook} onPick={(start) => setBooking({ service: main, start })} onBook={open} />
      {/* Primero lo que el vecino viene a buscar: precios, promociones, dónde queda y cómo reservar. Después, lo que explica. */}
      <Statement clinic={clinic} services={sorted} />
      <ServicesMenu services={sorted} canBook={canBook} onBook={(s) => setBooking({ service: s })} />
      {promos && promos.length > 0 && <PromoBand promos={promos} canBook={canBook} onBook={open} />}
      <Gallery clinic={clinic} />
      <Location clinic={clinic} infoLink={infoLink} />
      <Steps clinic={clinic} />
      <PainFinder clinic={clinic} services={sorted} canBook={canBook} onBook={(s) => setBooking({ service: s })} />
      <AnatomyScroll services={sorted} canBook={canBook} onBook={(s) => setBooking({ service: s })} />
      <ImplantScroll askLink={waLink(clinic.whatsappDoctor, `Hola doctor(a), me falta una pieza y quisiera saber si un implante es mi caso.`)} />
      <Coupon clinic={clinic} services={sorted} />
      <Footer clinic={clinic} canBook={canBook} onBook={open} />

      {hasFeature(clinic, "botWeb") && <ChatWidget clinic={clinic} onBooking={open} />}
      {booking && <BookingFlow clinic={clinic} initialService={booking.service} initialStart={booking.start} onClose={() => setBooking(null)} />}
    </div>
  );
}

// ---------- Portada: la tarjeta del consultorio junto al sillón ----------

// Acceso para pacientes y personal, visible desde la portada.
function LoginMenu({ clinic }: { clinic: Clinic }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" className="h-11 px-5 rounded-full bg-ink text-white font-semibold text-[15px] hover:bg-[#22304d] active:scale-95 transition-transform">
        Ingresar
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 500, damping: 32 }}
            className="absolute right-0 top-[calc(100%+8px)] z-30 w-72 origin-top-right rounded-[4px] bg-paper p-2 shadow-[0_24px_48px_-16px_rgba(21,32,54,.35)]"
          >
            <a role="menuitem" href={`/paciente?c=${clinic.slug}`} className="block rounded-[4px] px-4 py-3 hover:bg-enamel">
              <b className="block text-[17px]">Soy paciente</b>
              <span className="text-[15px]">Mis citas, mi odontograma y mis archivos</span>
            </a>
            <a role="menuitem" href="/ingresar" className="block rounded-[4px] px-4 py-3 hover:bg-enamel">
              <b className="block text-[17px]">Soy del consultorio</b>
              <span className="text-[15px]">Agenda, pacientes y adelantos</span>
            </a>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Hero({ clinic, main, appointments, canBook, onPick, onBook }: { clinic: Clinic; main?: Service; appointments?: Appointment[]; canBook: boolean; onPick: (d: Date) => void; onBook: () => void }) {
  const reduce = useReducedMotion();
  const today = clinic.hours[new Date().getDay()];
  const upcoming = useMemo(() => {
    if (!main || !appointments) return [];
    const out: Date[] = [];
    for (const d of nextDays(7)) {
      out.push(...freeSlots(clinic, main, d, appointments));
      if (out.length >= 6) break;
    }
    return out.slice(0, 6);
  }, [main, appointments, clinic]);
  const [picked, setPicked] = useState(0);
  const slot = upcoming[Math.min(picked, Math.max(upcoming.length - 1, 0))];

  return (
    <section id="inicio" className="grid lg:grid-cols-2 gap-3 p-3 lg:min-h-svh">
      <div className="order-1 lg:order-2 relative h-[56svh] lg:h-[calc(100svh-24px)] lg:sticky lg:top-3 overflow-hidden rounded-[4px] bg-[#080f33]">
        <HeroTooth />
      </div>

      <div className="order-2 lg:order-1 -mt-9 lg:mt-0 relative z-10 bg-paper rounded-[4px] flex flex-col">
        <div className="px-5 sm:px-10 lg:px-[clamp(40px,4.7vw,68px)] pt-7 pb-8 flex-1 flex flex-col">
          <div className="flex items-center justify-between gap-4">
            <span className="text-[22px]"><ClinicLogo clinic={clinic} size={52} /></span>
            <LoginMenu clinic={clinic} />
          </div>
          <h1 className="mt-8 text-[clamp(2.5rem,5vw,4.75rem)] font-extrabold max-w-[13ch] leading-[0.98]" aria-label={clinic.tagline}>
            {clinic.tagline.split(" ").map((w, i) => (
              <span key={i} aria-hidden className="inline-block overflow-hidden align-bottom pb-[0.06em] mr-[0.22em]">
                <motion.span className="inline-block" initial={reduce ? false : { y: "105%" }} animate={{ y: 0 }} transition={{ duration: 0.8, delay: 0.15 + i * 0.07, ease: [0.2, 0.7, 0.2, 1] }}>
                  {w}
                </motion.span>
              </span>
            ))}
          </h1>
          <p className="mt-6 text-[22px] max-w-[42ch]">
            Consultorio dental en {clinic.district}. {today ? `Hoy atendemos de ${today.open} a ${today.close}.` : "Hoy no atendemos; reserva para otro día."}
          </p>

          {canBook && main && (
            <div className="mt-9 grid xl:grid-cols-[1fr_auto] gap-6 items-start">
              <div>
                <h2 className="text-[22px] font-bold">Horarios libres para {main.name.toLowerCase()}</h2>
                <div className="mt-3 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Horarios libres">
                  {upcoming.map((t, i) => (
                    <button
                      key={t.toISOString()}
                      role="radio"
                      aria-checked={i === picked}
                      onClick={() => setPicked(i)}
                      className={cx("rounded-[4px] px-3 py-2.5 text-left transition-colors active:translate-y-px", i === picked ? "bg-ink text-white" : "bg-enamel hover:bg-carbon-soft")}
                    >
                      <span className="block text-[15px]">{dayLabel(t)}</span>
                      <span className="block font-display text-[22px] font-bold">{fmtTime(t.toISOString())}</span>
                    </button>
                  ))}
                  {!appointments && Array.from({ length: 6 }, (_, i) => <span key={i} className="h-[68px] rounded-[4px] bg-enamel animate-pulse" aria-hidden />)}
                </div>
                {appointments && upcoming.length === 0 && <p className="mt-3">Esta semana está llena. Abre la reserva para ver más días.</p>}
              </div>
              {slot && <AppointmentCard clinic={clinic} service={main} start={slot} onBook={() => onPick(slot)} />}
            </div>
          )}

          <nav className="mt-auto pt-10 flex flex-wrap gap-x-7 gap-y-2 text-[17px]" aria-label="Secciones">
            <a href="#servicios" className="font-semibold hover:text-carbon">Servicios y precios</a>
            <a href="#como-llegar" className="font-semibold hover:text-carbon">Cómo llegar</a>
            <a href="#pregunta" className="font-semibold hover:text-carbon">Hacer una pregunta</a>
            <a href="#donde-te-molesta" className="font-semibold hover:text-carbon">¿Dónde te molesta?</a>
            <button onClick={() => window.dispatchEvent(new Event("abrir-asistente"))} className="font-semibold hover:text-carbon">Preguntar al asistente</button>
            {canBook && <button onClick={onBook} className="font-semibold text-carbon hover:underline underline-offset-4">Ver todos los horarios</button>}
          </nav>
        </div>
      </div>
    </section>
  );
}

// La tarjetita de cita que el consultorio de barrio entrega en papel, llenándose sola al elegir un horario.
function AppointmentCard({ clinic, service, start, onBook }: { clinic: Clinic; service: Service; start: Date; onBook: () => void }) {
  const reduce = useReducedMotion();
  const dep = depositAmount(service);
  return (
    <div className="w-full xl:w-64 bg-gum rounded-[4px] p-4">
      <LogoMark seed={clinic.slug} size={30} />
      <AnimatePresence mode="wait">
        <motion.div key={start.toISOString()} initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}>
          <p className="mt-3 font-display text-[36px] font-extrabold leading-tight">{fmtTime(start.toISOString())}</p>
          <p className="text-[17px]">{fmtDate(start.toISOString())}</p>
          <p className="text-[17px]">{service.name}</p>
        </motion.div>
      </AnimatePresence>
      <p className="mt-2 text-[17px]">{dep > 0 ? `Separas con ${soles(dep)} por Yape` : `${soles(service.price)} · ${service.durationMin} min`}</p>
      <button onClick={onBook} className="mt-4 w-full h-12 rounded-[4px] bg-carbon text-white font-semibold hover:bg-[#1b35b3] active:translate-y-px transition-[background-color,transform]">
        Reservar este horario
      </button>
    </div>
  );
}

// ---------- Declaración con miniaturas en la línea ----------

function InlineTooth({ kind }: { kind: ToothKind }) {
  return <ToothIcon kind={kind} accent={BLUE} className="!inline-block h-[0.95em] w-[0.95em] align-[-0.12em] mx-[0.08em]" />;
}

function Statement({ clinic, services }: { clinic: Clinic; services: Service[] }) {
  const names = services.slice(1, 4).map((s) => s.name.toLowerCase());
  if (names.length < 2) return null;
  return (
    <section className="px-5 sm:px-8 pt-20 pb-6 lg:pt-28 lg:pb-10" aria-label="Qué hacemos">
      <Reveal>
        <p className="mx-auto max-w-[min(60rem,100%)] text-[clamp(1.5rem,2.6vw,2.25rem)] font-display font-semibold leading-[1.22]">
          Hacemos {names[0]} <InlineTooth kind="incisor" />, {names[1]} <InlineTooth kind="premolar" />
          {names[2] ? <> y {names[2]} <InlineTooth kind="molar" /></> : null} para los vecinos de {clinic.district.split(",")[0]}, con el precio a la vista y la cita sin hacer cola.
        </p>
      </Reveal>
    </section>
  );
}

// Diente que acompaña a cada servicio en la carta.
function serviceTooth(name: string, i: number): ToothKind {
  const n = name.toLowerCase();
  if (/limpieza|blanque/.test(n)) return "incisor";
  if (/ortodon/.test(n)) return "canine";
  if (/resina|curaci|endodon/.test(n)) return "premolar";
  if (/consulta|extracci/.test(n)) return "molar";
  return (["molar", "premolar", "incisor", "canine"] as ToothKind[])[i % 4];
}

// ---------- ¿Dónde te molesta?: toca el diente y te orientamos ----------

const SYMPTOMS: { id: string; label: string; match: RegExp; note: string }[] = [
  { id: "dolor", label: "Me duele", match: /consulta|diagn/, note: "El doctor revisa la pieza y te dice qué necesita. Si el dolor es fuerte o hay hinchazón, escríbele hoy mismo." },
  { id: "frio", label: "Sensible al frío o al dulce", match: /resina|curaci/, note: "Muchas veces es una caries pequeña que se resuelve con una curación." },
  { id: "roto", label: "Se rompió o se astilló", match: /resina|curaci/, note: "Una pieza rota se puede reconstruir. Mientras tanto, evita masticar de ese lado." },
  { id: "encias", label: "Me sangran las encías", match: /limpieza/, note: "El sangrado suele deberse al sarro. Una limpieza profesional lo resuelve." },
  { id: "color", label: "Quiero que se vea más blanco", match: /blanque/, note: "Primero revisamos que no haya caries; luego el blanqueamiento es de una sesión." },
  { id: "chueco", label: "Está chueco", match: /ortodon/, note: "En la evaluación vemos si conviene brackets y te damos el presupuesto." },
];

function PainFinder({ clinic, services, canBook, onBook }: { clinic: Clinic; services: Service[]; canBook: boolean; onBook: (s: Service) => void }) {
  const [tooth, setTooth] = useState<string | null>(null);
  const [symptom, setSymptom] = useState<string | null>(null);
  const reduce = useReducedMotion();
  const sym = SYMPTOMS.find((x) => x.id === symptom);
  const suggestion = sym ? services.find((s) => sym.match.test(s.name.toLowerCase())) ?? services[0] : undefined;
  const step = !tooth ? 0 : !sym ? 1 : 2;
  const steps = ["Elige el diente", "¿Qué sientes?", "Tu recomendación"];
  const kindLabel: Record<ToothKind, string> = { incisor: "Los incisivos son los que más se ven al sonreír.", canine: "Los caninos guían la mordida.", premolar: "Los premolares trituran y suelen tener caries entre diente y diente.", molar: "Las muelas hacen la mayor parte de la masticación." };
  const spring = { type: "spring" as const, stiffness: 420, damping: 26 };

  return (
    <section id="donde-te-molesta" className="bg-ink text-white px-5 sm:px-8 py-24 lg:py-32">
      <div className="mx-auto max-w-[1280px] grid lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-7 order-2 lg:order-1">
          <Dental3D
            selected={tooth}
            onPick={(n) => { setTooth(n); setSymptom(null); }}
            interaction="tooth"
            view="mordida"
            className="w-full"
            canvasClassName="h-[360px] sm:h-[460px]"
            caption="Gira el modelo y toca el diente. Tu lado derecho queda a la izquierda, como te ve el doctor."
            label="Elige el diente que te molesta"
          />
        </div>
        <div className="lg:col-span-5 order-1 lg:order-2">
          <h2 className="text-[clamp(2.2rem,4vw,3.6rem)] font-extrabold leading-[1.02]">¿Dónde te molesta?</h2>
          <p className="mt-4 text-[17px] text-white/85 max-w-[44ch]">Toca el diente en el modelo y cuéntanos qué sientes. Te decimos con qué empezar.</p>

          {/* progreso del juego: tres pasos */}
          <ol className="mt-8 grid grid-cols-3 gap-2" aria-label="Pasos">
            {steps.map((label, i) => (
              <li key={label} className="text-[13px] sm:text-[15px]">
                <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <motion.div className="h-full bg-[#f2b8c0] origin-left" initial={false} animate={{ scaleX: step >= i ? 1 : 0 }} transition={{ duration: reduce ? 0 : 0.5, ease: [0.2, 0.7, 0.2, 1] }} />
                </div>
                <span className={cx("mt-2 block font-semibold transition-colors", step >= i ? "text-white" : "text-white/55")}>{label}</span>
              </li>
            ))}
          </ol>

          <div className="mt-8 min-h-[320px]" aria-live="polite">
            <AnimatePresence mode="wait">
              {!tooth ? (
                <motion.div key="none" initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
                  <p className="text-[22px] font-display font-bold">Toca un diente para empezar.</p>
                  <p className="mt-2 text-[15px] text-white/75">Puedes usar el dedo, el mouse o el teclado.</p>
                </motion.div>
              ) : (
                <motion.div key={tooth} initial={reduce ? false : { opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={spring}>
                  <div className="flex items-baseline gap-3">
                    <motion.p initial={reduce ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 500, damping: 14 }} className="font-display text-[36px] font-extrabold leading-tight origin-left">
                      Pieza {tooth}
                    </motion.p>
                  </div>
                  <p className="text-[17px] text-white/85 first-letter:uppercase">{toothName(tooth)}. {kindLabel[kindOf(tooth)]}</p>
                  <motion.div className="mt-6 flex flex-wrap gap-2" role="radiogroup" aria-label="Qué sientes" initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: reduce ? 0 : 0.05 } } }}>
                    {SYMPTOMS.map((x) => (
                      <motion.button
                        key={x.id}
                        role="radio"
                        aria-checked={symptom === x.id}
                        onClick={() => setSymptom(x.id)}
                        variants={{ hidden: { opacity: 0, y: 12, scale: 0.9 }, show: { opacity: 1, y: 0, scale: 1 } }}
                        whileHover={reduce ? undefined : { y: -2 }}
                        whileTap={{ scale: 0.92 }}
                        animate={symptom === x.id ? { scale: [1, 1.12, 1] } : undefined}
                        className={cx("rounded-full px-4 h-11 text-[15px] font-semibold transition-colors", symptom === x.id ? "bg-white text-ink" : "bg-white/10 hover:bg-white/20")}
                      >
                        {x.label}
                      </motion.button>
                    ))}
                  </motion.div>
                  <AnimatePresence mode="wait">
                    {sym && suggestion && (
                      <motion.div key={sym.id} initial={reduce ? false : { opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -12 }} transition={{ type: "spring", stiffness: 300, damping: 22 }}>
                        <div className="mt-6 rounded-[4px] bg-white text-ink p-5">
                          <div>
                            <p className="text-[15px]">Te recomendamos empezar con</p>
                            <p className="font-display text-[22px] font-bold">{suggestion.name} · {suggestion.priceFrom ? "desde " : ""}{soles(suggestion.price)}</p>
                            <p className="mt-2 text-[15px]">{sym.note}</p>
                            <div className="mt-4 flex flex-wrap gap-2">
                              {canBook && (
                                <motion.button whileHover={reduce ? undefined : { scale: 1.03 }} whileTap={{ scale: 0.95 }} onClick={() => onBook(suggestion)} className="h-11 px-5 rounded-[4px] bg-carbon text-white font-semibold hover:bg-[#1b35b3]">
                                  Reservar {suggestion.name.toLowerCase()}
                                </motion.button>
                              )}
                              <a target="_blank" rel="noreferrer" href={waLink(clinic.whatsappDoctor, `Hola doctor(a), me molesta la pieza ${tooth} (${toothName(tooth)}): ${sym.label.toLowerCase()}.`)} className="h-11 px-5 rounded-[4px] bg-enamel font-semibold inline-flex items-center hover:bg-carbon-soft">Contarle al doctor</a>
                            </div>
                            <p className="mt-3 text-[13px] text-ink-soft">Es una orientación, no un diagnóstico: el doctor lo confirma al revisarte.</p>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  <button onClick={() => { setTooth(null); setSymptom(null); }} className="mt-5 text-[15px] font-semibold text-white/80 hover:text-white underline underline-offset-4">Elegir otro diente</button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}

// ---------- Servicios: carta en dos columnas; la viñeta es una pieza del odontograma ----------

function ServicesMenu({ services, canBook, onBook }: { services: Service[]; canBook: boolean; onBook: (s: Service) => void }) {
  return (
    <section id="servicios" className="px-5 sm:px-8 py-14 lg:py-20">
      <div className="mx-auto max-w-[1280px]">
        <Reveal className="flex items-baseline justify-between gap-4">
          <h2 className={H2}>Servicios y precios</h2>
          <span className="text-[17px] whitespace-nowrap">{services.length} tratamientos</span>
        </Reveal>
        <p className="mt-3 text-[17px] max-w-[60ch]">El precio final se confirma en la consulta, según cada caso. Pagas en efectivo, Yape o Plin.</p>
        <ul className="mt-12 grid md:grid-cols-2 gap-x-16 gap-y-10">
          {services.map((s, i) => {
            const dep = depositAmount(s);
            return (
              <li key={s.id}>
                <Reveal delay={(i % 2) * 0.07} className="grid grid-cols-[56px_1fr] gap-5 group">
                  <ToothIcon kind={serviceTooth(s.name, i)} size={56} accent={dep ? BLUE : undefined} className="transition-transform duration-500 group-hover:rotate-[18deg] group-hover:scale-110" />
                  <div>
                    <div className="flex items-baseline justify-between gap-4">
                      <h3 className="text-[22px] font-bold leading-snug">{s.name}</h3>
                      <p className="font-display text-[22px] font-bold whitespace-nowrap">
                        {s.priceFrom && <span className="text-[17px] font-normal">desde </span>}
                        {soles(s.price)}
                      </p>
                    </div>
                    <p className="mt-1 text-[17px] max-w-[44ch]">{s.description} {s.durationMin} min.</p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1">
                      {dep > 0 && <span className="text-[17px] text-gum-deep font-semibold">Separas con {soles(dep)}</span>}
                      {canBook && (
                        <button onClick={() => onBook(s)} className="text-[17px] font-semibold text-carbon hover:underline underline-offset-4">
                          Reservar {s.name.toLowerCase()}
                        </button>
                      )}
                    </div>
                  </div>
                </Reveal>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

// ---------- Cómo funciona: acordeón horizontal de paneles azules ----------

const UI_CARD = "rounded-[4px] bg-white text-ink p-5 w-full max-w-[340px]";

function SlotsFragment() {
  const times = ["09:00", "09:30", "10:30", "11:00", "15:00", "16:30"];
  return (
    <div data-ui className={UI_CARD}>
      <p className="font-display font-bold text-[17px]">Mañana</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {times.map((t, i) => (
          <span key={t} className={cx("rounded-[4px] px-2 py-2 text-center font-display font-bold text-[17px]", i === 2 ? "bg-carbon text-white" : "bg-enamel")}>{t}</span>
        ))}
      </div>
    </div>
  );
}

function YapeFragment({ clinic }: { clinic: Clinic }) {
  return (
    <div data-ui className={UI_CARD}>
      <p className="text-[15px]">Adelanto para separar</p>
      <p className="font-display font-extrabold text-[36px] leading-tight">S/ 20</p>
      <p className="text-[15px]">Yape o Plin al {clinic.yapeNumber}</p>
      <div className="mt-4 flex items-center gap-3 rounded-[4px] bg-ok-soft px-3 py-2.5 text-ok font-semibold text-[15px]">
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="11" fill="#17805a" /><path d="M7 12.5l3.2 3.2L17 9" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg> Captura recibida
      </div>
    </div>
  );
}

function ReminderFragment({ clinic }: { clinic: Clinic }) {
  return (
    <div data-ui className="w-full max-w-[340px] rounded-[4px] bg-[#e7f6ea] p-4 text-ink">
      <p className="rounded-[4px] bg-white px-3.5 py-3 text-[15px] leading-snug">
        Hola Rosa, te recordamos tu cita de mañana a las 10:00 en {clinic.name}. ¿Confirmas?
      </p>
      <div className="mt-2 grid grid-cols-2 gap-2 text-[15px] font-semibold text-[#157a43]">
        <span className="rounded-[4px] bg-white py-2 text-center">Sí, confirmo</span>
        <span className="rounded-[4px] bg-white py-2 text-center">Cambiar hora</span>
      </div>
    </div>
  );
}

function ChartFragment() {
  return (
    <div data-ui className={UI_CARD}>
      <p className="font-display font-bold text-[17px]">Mi odontograma</p>
      <Dental3D chart={{ "16": { surfaces: { O: "restauracion" } }, "26": { surfaces: { O: "restauracion" } }, "14": { surfaces: { O: "caries" } } }} view="superior" views={false} angles={false} interaction="none" autoRotate tone="light" footer={false} className="mt-2" canvasClassName="h-[200px]" label="Arcada superior con una caries y dos restauraciones" />
      <p className="mt-2 text-[15px]"><b className="text-caries">1 por tratar</b> · <b className="text-carbon">2 tratadas</b></p>
    </div>
  );
}

function Steps({ clinic }: { clinic: Clinic }) {
  const stages: { name: string; body: string; visual: ReactNode }[] = [
    { name: "Eliges tu horario", body: "Ves los horarios libres de verdad y reservas en un minuto, sin llamar ni esperar respuesta.", visual: <SlotsFragment /> },
    ...(hasFeature(clinic, "adelantoYape") ? [{ name: "Separas con Yape", body: "Solo si el tratamiento lo pide: yapeas el adelanto, subes la captura y el consultorio la confirma.", visual: <YapeFragment clinic={clinic} /> }] : []),
    { name: "Te recordamos", body: "Un día antes te llega un WhatsApp para confirmar o cambiar la hora.", visual: <ReminderFragment clinic={clinic} /> },
    { name: "Te atendemos", body: "Llegas, te sientas y el doctor ya tiene tu historia y tu odontograma a la mano.", visual: <ChartFragment /> },
    { name: "Sigues tu boca", body: "En tu cuenta ves tus citas, lo que se hizo en cada visita y lo que falta tratar.", visual: <ChartFragment /> },
  ];
  const [open, setOpen] = useState(0);
  const tones = STAGE_TONES.slice(STAGE_TONES.length - stages.length);
  return (
    <section className="px-5 sm:px-8 py-14 lg:py-20" id="como-funciona">
      <div className="mx-auto max-w-[1280px]">
        <div className="grid md:grid-cols-12 gap-6 items-end">
          <Reveal className="md:col-span-5"><h2 className={H2}>Así de simple</h2></Reveal>
          <Reveal className="md:col-start-7 md:col-span-6" delay={0.08}>
            <p className="text-[17px] max-w-[58ch]">De la reserva al control, todo pasa por tu celular. El consultorio sigue siendo el de siempre, a la vuelta de tu casa.</p>
          </Reveal>
        </div>
        <div className="mt-14 flex flex-col md:flex-row md:h-[460px] overflow-hidden rounded-[4px]">
          {stages.map((st, i) => {
            const active = i === open;
            const tone = tones[i];
            return (
              <motion.div key={st.name} layout transition={{ duration: 0.45, ease: [0.2, 0.7, 0.2, 1] }} style={{ background: tone.bg, color: tone.fg }} className={cx("relative overflow-hidden", active ? "md:flex-[6]" : "md:flex-1")}>
                {active ? (
                  <div className="p-6 md:p-10 md:h-full grid md:grid-cols-2 gap-8 items-stretch">
                    <div className="flex flex-col">
                      <h3 className="text-[clamp(1.8rem,2.8vw,2.5rem)] font-extrabold leading-tight">{st.name}</h3>
                      <p className="mt-auto pt-6 text-[22px] leading-snug max-w-[28ch]">{st.body}</p>
                    </div>
                    <motion.div key={st.name} initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.15, duration: 0.4 }} className="flex items-center justify-center md:justify-end">
                      {st.visual}
                    </motion.div>
                  </div>
                ) : (
                  <button onClick={() => setOpen(i)} aria-expanded={false} className="w-full h-16 md:h-full text-left px-5 md:px-0 hover:brightness-110">
                    <span className="md:absolute md:left-1/2 md:bottom-6 md:-translate-x-1/2 md:[writing-mode:vertical-rl] md:rotate-180 whitespace-nowrap text-[17px] font-bold">{st.name}</span>
                  </button>
                )}
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// ---------- Promociones: la franja rosa que parte la página ----------

function PromoBand({ promos, canBook, onBook }: { promos: Promotion[]; canBook: boolean; onBook: () => void }) {
  return (
    <section className="bg-gum px-5 sm:px-8 py-20 lg:py-28" aria-labelledby="promos">
      <div className="mx-auto max-w-[1280px] grid lg:grid-cols-12 gap-10">
        <Reveal className="lg:col-span-4">
          <h2 id="promos" className={cx(H2, "text-gum-deep")}>Este mes</h2>
          {canBook && <button onClick={onBook} className="mt-6 h-12 px-5 rounded-[4px] bg-ink text-white font-semibold hover:bg-[#22304d] active:translate-y-px transition-[background-color,transform]">Aprovechar y reservar</button>}
        </Reveal>
        <div className="lg:col-span-8 grid sm:grid-cols-2 gap-10">
          {promos.map((p, i) => (
            <Reveal key={p.id} delay={i * 0.08}>
              <ToothIcon kind={(["molar", "incisor", "premolar"] as ToothKind[])[i % 3]} size={48} accent={i % 2 ? undefined : BLUE} />
              <h3 className="mt-4 text-[22px] font-bold leading-tight">{p.title}</h3>
              <p className="mt-2 text-[17px]">{p.body}</p>
              {p.validUntil && <p className="mt-2 text-[17px] text-gum-deep font-semibold">Hasta el {fmtDate(p.validUntil, { day: "numeric", month: "long" }).toLowerCase()}.</p>}
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

// ---------- Pregunta: cupón para recortar que se envía por WhatsApp ----------

function Coupon({ clinic, services }: { clinic: Clinic; services: Service[] }) {
  const [f, setF] = useState({ name: "", service: "", question: "" });
  const text = `Hola, soy ${f.name || "un vecino"}.${f.service ? ` Consulto por: ${f.service}.` : ""} ${f.question}`.trim();
  const notch =
    "radial-gradient(circle 14px at 46% 0, transparent 13.5px, #000 14px) top / 100% 51% no-repeat, radial-gradient(circle 14px at 46% 100%, transparent 13.5px, #000 14px) bottom / 100% 51% no-repeat";
  const field = "h-13 rounded-[4px] bg-white/15 px-4 text-[17px] placeholder:text-white/80 outline-none focus:bg-white/25";
  return (
    <section id="pregunta" className="px-3 sm:px-8 py-20 lg:py-28">
      <Reveal className="mx-auto max-w-[1180px]">
        <form
          className="bg-carbon text-white rounded-[4px] grid md:grid-cols-[46%_54%]"
          style={{ mask: notch, WebkitMask: notch }}
          onSubmit={(e) => {
            e.preventDefault();
            window.open(waLink(clinic.whatsappClinic, text), "_blank", "noreferrer");
          }}
        >
          <div className="p-8 md:p-12 flex flex-col gap-6 md:border-r-[5px] md:border-dotted md:border-enamel">
            <h2 className="text-[clamp(2rem,3.2vw,2.9rem)] font-extrabold leading-[1.02]">¿Tienes una duda?</h2>
            <p className="mt-auto text-[17px] max-w-[34ch]">Escríbela aquí y se abre tu WhatsApp con el mensaje listo para el consultorio. Respondemos el mismo día.</p>
          </div>
          <div className="p-8 md:p-12 flex flex-col gap-2.5">
            <label className="sr-only" htmlFor="q-name">Tu nombre</label>
            <input id="q-name" placeholder="Tu nombre" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={field} />
            <label className="sr-only" htmlFor="q-service">Tratamiento</label>
            <select id="q-service" value={f.service} onChange={(e) => setF({ ...f, service: e.target.value })} className={field}>
              <option value="" className="text-ink">¿Sobre qué tratamiento?</option>
              {services.map((s) => <option key={s.id} className="text-ink">{s.name}</option>)}
            </select>
            <label className="sr-only" htmlFor="q-text">Tu pregunta</label>
            <textarea id="q-text" required placeholder="Tu pregunta" value={f.question} onChange={(e) => setF({ ...f, question: e.target.value })} className={cx(field, "h-auto min-h-28 py-3")} />
            <button className="mt-1 h-14 rounded-[4px] bg-ink font-semibold text-[17px] hover:bg-[#22304d] active:translate-y-px transition-[background-color,transform]">Enviar por WhatsApp</button>
            <button type="button" onClick={() => window.dispatchEvent(new Event("abrir-asistente"))} className="mt-2 text-[17px] font-semibold underline underline-offset-4 text-left">O pregúntale ahora al asistente</button>
          </div>
        </form>
      </Reveal>
    </section>
  );
}

// ---------- Cómo llegar ----------

// ---------- Fotos: así es el consultorio, antes de ver cómo llegar ----------

const photosOf = (clinic: Clinic) => (clinic.photos ?? []).slice(0, MAX_CLINIC_PHOTOS);
const photoAlt = (clinic: Clinic, url: string, i: number, n: number) => DEMO_PHOTOS[url]?.alt ?? `${clinic.name}, foto ${i + 1} de ${n}`;

// Una grande con dos al lado y, debajo, una fila que reparte el ancho entre las que queden.
const BOTTOM_ROW = ["", "lg:col-span-12", "lg:col-span-6", "lg:col-span-4", "lg:col-span-3"];
function tileClass(i: number, n: number) {
  const wideOnPhone = i === 0 || (i === n - 1 && (n - 1) % 2 === 1);
  const phone = wideOnPhone ? cx("col-span-2", i === 0 ? "aspect-[4/3]" : "aspect-[16/10]") : "aspect-square";
  const desk =
    n === 1 ? "lg:col-span-12 lg:h-[560px]"
    : n === 2 ? (i === 0 ? "lg:col-span-7 lg:h-[480px]" : "lg:col-span-5 lg:h-[480px]")
    : i === 0 ? "lg:col-span-8 lg:row-span-2 lg:h-[524px]"
    : i <= 2 ? "lg:col-span-4 lg:h-[254px]"
    : `${BOTTOM_ROW[n - 3]} lg:h-[280px]`;
  return cx(phone, "lg:aspect-auto", desk);
}

function Gallery({ clinic }: { clinic: Clinic }) {
  const photos = photosOf(clinic);
  const n = photos.length;
  const [shown, setShown] = useState<number | null>(null);
  const tiles = useRef<(HTMLButtonElement | null)[]>([]);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (shown === null) return;
    const from = shown;
    const list = tiles.current; // la misma lista que React va llenando; se lee al cerrar
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShown(null);
      if (e.key === "ArrowRight") setShown((i) => (i === null ? i : (i + 1) % n));
      if (e.key === "ArrowLeft") setShown((i) => (i === null ? i : (i - 1 + n) % n));
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    closeBtn.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      list[from]?.focus();
    };
    // Solo al abrir y cerrar: pasar de foto no mueve el foco.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown === null, n]);

  if (!n) return null;
  return (
    <section id="fotos" className="px-5 sm:px-8 py-14 lg:py-20" aria-labelledby="fotos-titulo">
      <div className="mx-auto max-w-[1280px]">
        <Reveal>
          <h2 id="fotos-titulo" className={H2}>Así es el consultorio</h2>
        </Reveal>
        <ul className="mt-8 grid grid-cols-2 lg:grid-cols-12 gap-3 lg:gap-4">
          {photos.map((url, i) => (
            <li key={`${i}:${url.slice(-40)}`} className={tileClass(i, n)}>
              <button
                type="button"
                ref={(el) => { tiles.current[i] = el; }}
                onClick={() => setShown(i)}
                className="group relative block h-full w-full overflow-hidden rounded-[4px] bg-line cursor-zoom-in"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- fotos del consultorio, ya comprimidas al subirlas */}
                <img src={url} alt={photoAlt(clinic, url, i, n)} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.03]" />
              </button>
            </li>
          ))}
        </ul>
      </div>

      <AnimatePresence>
        {shown !== null && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`Fotos de ${clinic.name}`}
            className="fixed inset-0 z-[70] bg-ink/95 text-white flex items-center justify-center px-4 py-16 sm:px-20"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.2 }}
            onClick={() => setShown(null)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- la misma foto, en grande */}
            <img src={photos[shown]} alt={photoAlt(clinic, photos[shown], shown, n)} className="max-h-full max-w-full object-contain rounded-[4px]" onClick={(e) => e.stopPropagation()} />
            <button ref={closeBtn} type="button" onClick={() => setShown(null)} className="absolute right-3 top-3 h-11 px-4 rounded-[4px] bg-white/10 font-semibold hover:bg-white/20">
              Cerrar
            </button>
            {n > 1 && (
              <>
                <button type="button" aria-label="Foto anterior" onClick={(e) => { e.stopPropagation(); setShown((shown - 1 + n) % n); }} className="absolute left-2 sm:left-5 top-1/2 -translate-y-1/2 h-12 w-12 rounded-full bg-white/10 text-2xl hover:bg-white/20">←</button>
                <button type="button" aria-label="Foto siguiente" onClick={(e) => { e.stopPropagation(); setShown((shown + 1) % n); }} className="absolute right-2 sm:right-5 top-1/2 -translate-y-1/2 h-12 w-12 rounded-full bg-white/10 text-2xl hover:bg-white/20">→</button>
                <p className="absolute bottom-4 left-1/2 -translate-x-1/2 text-[15px] tabular-nums text-white/80" aria-live="polite">{shown + 1} de {n}</p>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

function Location({ clinic, infoLink }: { clinic: Clinic; infoLink: string }) {
  const todayIdx = new Date().getDay();
  return (
    <section id="como-llegar" className="px-5 sm:px-8 py-14 lg:py-20" aria-labelledby="como-llegar-titulo">
      <div className="mx-auto max-w-[1280px] grid lg:grid-cols-12 gap-10 items-start">
        <Reveal className="lg:col-span-5">
          <h2 id="como-llegar-titulo" className={H2}>Cómo llegar</h2>
          <p className="mt-4 text-[22px]">{clinic.address}<br />{clinic.district}</p>
          <table className="mt-8 w-full max-w-sm text-[17px]">
            <caption className="sr-only">Horario de atención</caption>
            <tbody>
              {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                const h = clinic.hours[d];
                return (
                  <tr key={d} className={cx(d === todayIdx && "font-bold text-carbon")}>
                    <th scope="row" className="py-1.5 pr-4 text-left font-[inherit]">{DAYS[d]}{d === todayIdx && " (hoy)"}</th>
                    <td className="py-1.5 text-right">{h ? `${h.open} – ${h.close}` : "Cerrado"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="mt-8 flex flex-wrap gap-3">
            <a className="h-12 px-5 rounded-[4px] bg-ink text-white font-semibold inline-flex items-center hover:bg-[#22304d]" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(clinic.mapQuery)}`}>Abrir en Google Maps</a>
            <a className="h-12 px-5 rounded-[4px] bg-[#157a43] text-white font-semibold inline-flex items-center hover:bg-[#106437]" target="_blank" rel="noreferrer" href={infoLink}>Pedir información</a>
          </div>
        </Reveal>
        <Reveal className="lg:col-span-7" delay={0.08}>
          <iframe
            title={`Mapa de ${clinic.name}`}
            className="w-full h-[420px] lg:h-[520px] rounded-[4px] bg-line"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            src={`https://www.google.com/maps?q=${encodeURIComponent(clinic.mapQuery)}&output=embed`}
          />
        </Reveal>
      </div>
    </section>
  );
}

// ---------- Pie estándar: marca, enlaces, contacto y línea final ----------

const YEAR = new Date().getFullYear();
const footLink = "hover:text-[#f2b8c0] text-left";

function Footer({ clinic, canBook, onBook }: { clinic: Clinic; canBook: boolean; onBook: () => void }) {
  return (
    <footer className="bg-ink text-white px-5 sm:px-8 pt-16 pb-8">
      <div className="mx-auto max-w-[1280px] grid gap-10 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <a href="#inicio" className="inline-flex items-center gap-3" aria-label={`${clinic.name}, volver arriba`}>
            <LogoMark seed={clinic.slug} size={40} />
            <span className="font-display text-[22px] font-extrabold leading-tight tracking-[-0.02em]">{clinic.name}</span>
          </a>
          <p className="mt-4 max-w-[32ch] text-[16px] leading-relaxed text-white/80">Consultorio dental en {clinic.district}.</p>
          {canBook && (
            <button onClick={onBook} className="mt-6 h-12 px-5 rounded-[4px] bg-white text-ink font-semibold hover:bg-carbon-soft active:scale-95 transition">
              Reservar cita
            </button>
          )}
        </div>
        <nav aria-label="Pie de página" className="lg:col-span-7 lg:col-start-6 grid grid-cols-2 sm:grid-cols-3 gap-8 text-[16px]">
          <div>
            <h2 className="text-[15px] font-semibold text-white/60">Consultorio</h2>
            <ul className="mt-3 space-y-2.5">
              <li><a href="#servicios" className={footLink}>Servicios y precios</a></li>
              <li><a href="#como-funciona" className={footLink}>Cómo funciona</a></li>
              <li><a href="#pregunta" className={footLink}>Hacer una pregunta</a></li>
              <li><button onClick={() => window.dispatchEvent(new Event("abrir-asistente"))} className={footLink}>Preguntar al asistente</button></li>
            </ul>
          </div>
          <div>
            <h2 className="text-[15px] font-semibold text-white/60">Pacientes</h2>
            <ul className="mt-3 space-y-2.5">
              <li><a href={`/paciente?c=${clinic.slug}`} className={footLink}>Mi cuenta de paciente</a></li>
              {photosOf(clinic).length > 0 && <li><a href="#fotos" className={footLink}>Fotos del consultorio</a></li>}
              <li><a href="#como-llegar" className={footLink}>Cómo llegar</a></li>
            </ul>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <h2 className="text-[15px] font-semibold text-white/60">Dirección</h2>
            <address className="mt-3 not-italic leading-relaxed">
              {clinic.address}
              <br />
              {clinic.district}
            </address>
            <p className="mt-3 text-white/80">Yape y Plin: {clinic.yapeNumber}</p>
          </div>
        </nav>
      </div>
      <div className="mx-auto max-w-[1280px] mt-14 pt-6 border-t border-white/10 flex flex-wrap justify-between gap-3 text-[14px] text-white/60">
        <p suppressHydrationWarning>© {YEAR} {clinic.name}</p>
        <Link href="/" className="hover:text-white">Página hecha con GoDental</Link>
      </div>
      <PhotoCredits clinic={clinic} />
    </footer>
  );
}

// Las fotos de ejemplo llevan su crédito; las que sube el consultorio son suyas y no lo necesitan.
function PhotoCredits({ clinic }: { clinic: Clinic }) {
  const credits = photosOf(clinic).flatMap((url) => DEMO_PHOTOS[url]?.credit ?? []);
  if (!credits.length) return null;
  return (
    <div className="mx-auto max-w-[1280px] mt-3">
      <p className="max-w-[60ch] text-[14px] leading-relaxed text-white/60">Fotos: {credits.join(" · ")}.</p>
    </div>
  );
}
