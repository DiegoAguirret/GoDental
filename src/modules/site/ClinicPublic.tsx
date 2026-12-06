"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useReducedMotion } from "@/core/useReducedMotion";
import { useClientNow, useHydrated } from "@/core/useNow";
import { data, useLive } from "@/core/data";
import type { ClinicSite } from "@/core/data/site";
import { clinicAddress, dayLabel, fmtDate, fmtTime, mapsLink, mapsQuery, soles, waLink } from "@/core/format";
import { askInfoMessage, askTreatmentMessage, questionMessage, toothSymptomMessage } from "@/modules/messaging/whatsapp";
import { PRICE_NOTE, priceLabel } from "@/core/price";
import { hasFeature } from "@/core/features";
import { MAX_CLINIC_PHOTOS, type Appointment, type Clinic, type Dentist, type Faq as FaqRow, type Promotion, type Service } from "@/core/types";
import { DentistAvatar, dentistColor } from "@/components/DentistBadge";
import { DEMO_PHOTOS } from "./demo-credits";
import { cx } from "@/components/ui";
import { ClinicLogo } from "@/components/ClinicLogo";
import { SocialIcon } from "@/components/SocialIcons";
import { socialLinks } from "@/core/social";
import { MAX, keep } from "@/core/validate";
import { DentalArch, ToothIcon, kindOf, type ToothKind } from "@/components/teeth";
import { SearchButton, SearchIcon, SearchPalette, useSearchShortcut, type SearchItem } from "@/components/SearchPalette";
import { Dental3D } from "@/modules/dental3d/Dental3D";
import { toothName } from "@/modules/clinical/odontogram-model";
import { BookingFlow } from "@/modules/booking/BookingFlow";
import { ChatWidget } from "@/modules/bot/ChatWidget";
import { bookableDentists, dentistHours, depositAmount, freeSlots, hasTeam, nextDays } from "@/modules/scheduling/service";
import { HeroTooth, TreatmentExplainer, View3DButton, useAuto3D, useWebGL } from "./three/Showcase";
import { SHEET } from "./sheet";
import { hasBank, payWords } from "@/core/payment";

// Página pública del consultorio. Todos los consultorios comparten esta plantilla, la paleta y la tipografía
// de GoDental; cambian el logo, las fotos, los textos y los precios. Orden pensado como las webs de clínicas
// mejor valoradas: reservar y ver precios primero, luego confianza (fotos, cómo funciona), después dudas.

const DAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const BLUE = "#2442d4";
const EASE = [0.2, 0.7, 0.2, 1] as const;
// El mismo ancho que la página de GoDental: en pantallas grandes la página se abre, sin estirar los textos (cada uno tiene su largo de línea).
const WRAP = "mx-auto w-full max-w-[1440px]";
// Abajo hay más aire que arriba: la hoja siguiente sube 32 px (48 en computadora) sobre esta.
const SECTION = cx(SHEET, "px-5 sm:px-8 pt-16 pb-24 lg:pt-24 lg:pb-36");
const H2 = "text-[clamp(2rem,3.6vw,3.2rem)] font-extrabold leading-[1.05]";
const LEAD = "mt-3 text-[17px] text-ink-soft max-w-[60ch]";
// Un solo azul de oscuro a claro: el orden de los pasos se lee por el color.
const STAGE_TONES = [
  { bg: "#0e1a2e", fg: "#ffffff" },
  { bg: "#1c36a8", fg: "#ffffff" },
  { bg: "#2442d4", fg: "#ffffff" },
  { bg: "#d6ddfb", fg: "#0e1a2e" },
];

const noSub = () => () => {};
const scrollToId = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
const openAssistant = () => window.dispatchEvent(new Event("abrir-asistente"));

// initial: los datos que ya trajo el servidor. Con ellos la página llega dibujada en el HTML (se ve antes de que
// cargue el JavaScript, clave en celulares lentos) y después se refresca sola. Sin ellos (demo) se piden aquí.
export function ClinicPublic({ slug, initial }: { slug: string; initial?: ClinicSite }) {
  const clinic = useLive(async () => (await data.list("clinics", { slug }))[0] ?? null, [slug], initial?.clinic);
  if (clinic === undefined) return <div className="p-10 text-ink-soft">Cargando…</div>;
  if (!clinic)
    return (
      <div className="p-10">
        <h1 className="text-3xl font-bold">No encontramos este consultorio</h1>
        <p className="mt-2">Revisa el enlace o vuelve al inicio.</p>
      </div>
    );
  return <ClinicPage clinic={clinic} initial={initial?.clinic.id === clinic.id ? initial : undefined} />;
}

// En pantallas chicas no hay desplazamiento de entrada: el texto en movimiento quedaría detrás del bloque siguiente.
const wideScreen = () => typeof window !== "undefined" && window.innerWidth >= 1024;

// Entrada suave al bajar, solo en computadora. El contenido llega visible en el HTML; recién en el navegador se
// esconde lo que aún está más abajo de la pantalla y aparece al llegar (Web Animations: corre fuera del hilo principal).
function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !wideScreen() || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) return; // ya se ve: no se esconde
    el.style.opacity = "0.001";
    el.style.transform = "translateY(24px)";
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        el.animate([{ opacity: 0.001, transform: "translateY(24px)" }, { opacity: 1, transform: "none" }], { duration: 550, delay: delay * 1000, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)", fill: "backwards" });
        el.style.opacity = "";
        el.style.transform = "";
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [delay]);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

const photosOf = (clinic: Clinic) => (clinic.photos ?? []).slice(0, MAX_CLINIC_PHOTOS);
const photoAlt = (clinic: Clinic, url: string, i: number, n: number) => DEMO_PHOTOS[url]?.alt ?? `${clinic.name}, foto ${i + 1} de ${n}`;
const placeOf = (clinic: Clinic) => clinic.district.split(",")[0];

function ClinicPage({ clinic, initial }: { clinic: Clinic; initial?: ClinicSite }) {
  const router = useRouter();
  // La pestaña lleva el nombre del consultorio (la página es suya, no de GoDental).
  useEffect(() => {
    document.title = `${clinic.name}${clinic.district ? ` · ${placeOf(clinic)}` : ""}`;
  }, [clinic]);
  const services = useLive(() => data.list("services", { clinicId: clinic.id }), [clinic.id], initial?.services);
  // Los horarios ocupados cambian a cada rato: siempre se piden desde el navegador.
  const appointments = useLive(() => data.busy(clinic.id), [clinic.id]);
  const promos = useLive(() => data.list("promotions", { clinicId: clinic.id, active: true }), [clinic.id], initial?.promotions);
  const dentistRows = useLive(() => data.list("dentists", { clinicId: clinic.id }), [clinic.id], initial?.dentists);
  const [picked, setBooking] = useState<{ service?: Service; start?: Date; dentistId?: string } | null>(null);
  // «?reservar» (enlace del asistente o de WhatsApp) abre la reserva apenas la página funciona. Se lee del navegador
  // y no de Next: así la página entera se puede armar en el servidor, que no recibe esa parte de la dirección.
  const askedInUrl = useSyncExternalStore(noSub, () => new URLSearchParams(window.location.search).has("reservar"), () => false);
  const [urlDone, setUrlDone] = useState(false);
  const booking = picked ?? (askedInUrl && !urlDone ? {} : null);
  const [searching, setSearching] = useState(false);
  const openSearch = useCallback(() => setSearching(true), []);
  useSearchShortcut(openSearch);

  const dentists = useMemo(() => (dentistRows ?? []).filter((d) => d.active).sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt)), [dentistRows]);
  const team = hasTeam(dentists);
  // Con agenda por dentista, solo se ofrecen en línea los servicios que algún dentista atiende.
  const sorted = useMemo(() => (services ?? []).filter((s) => s.bookable && (!team || bookableDentists(dentists, s).length > 0)).sort((a, b) => a.order - b.order), [services, team, dentists]);
  const main = sorted[0];
  const canBook = hasFeature(clinic, "reservaOnline");
  const hasBot = hasFeature(clinic, "botWeb");
  const photos = photosOf(clinic);
  const infoLink = waLink(clinic.whatsappClinic, askInfoMessage(clinic.name));
  const maps = mapsLink(clinic);
  const hasPlace = !!clinicAddress(clinic);
  const book = (service?: Service) => setBooking({ service });

  const sections = [
    { id: "servicios", label: "Servicios y precios" },
    ...(dentists.length ? [{ id: "equipo", label: "Equipo" }] : []),
    ...(photos.length ? [{ id: "fotos", label: "Fotos" }] : []),
    { id: "tratamientos", label: "Tratamientos" },
    { id: "como-llegar", label: hasPlace ? "Ubicación" : "Horario" },
    { id: "preguntas", label: "Preguntas" },
  ];

  const items: SearchItem[] = [
    ...(canBook ? [{ id: "reservar", group: "Acciones", label: "Reservar una cita", hint: "Elige tratamiento y horario", keywords: "cita turno agendar horario", run: () => book() }] : []),
    { id: "whatsapp", group: "Acciones", label: "Escribir por WhatsApp", hint: "Se abre con el mensaje listo", keywords: "contacto telefono mensaje", run: () => window.open(infoLink, "_blank", "noreferrer") },
    ...(hasBot ? [{ id: "asistente", group: "Acciones", label: "Preguntar al asistente", hint: "Responde al instante", keywords: "chat duda ayuda", run: openAssistant }] : []),
    ...(hasPlace ? [{ id: "mapa", group: "Acciones", label: "Cómo llegar", hint: clinicAddress({ address: clinic.address, district: placeOf(clinic) }), keywords: "direccion mapa ubicacion google maps", run: () => scrollToId("como-llegar") }] : []),
    ...sorted.map((s) => ({ id: `s-${s.id}`, group: "Tratamientos", label: s.name, hint: `${priceLabel(s)} · ${s.durationMin} min`, keywords: s.description, run: () => (canBook ? book(s) : scrollToId("servicios")) })),
    ...dentists.map((d) => ({ id: `d-${d.id}`, group: "Equipo", label: d.name, hint: d.specialty || "Dentista", keywords: "doctor doctora dentista", run: () => (canBook && d.bookable ? setBooking({ dentistId: d.id }) : scrollToId("equipo")) })),
    { id: "sec-servicios", group: "Secciones", label: "Servicios y precios", keywords: "precio costo tarifa", run: () => scrollToId("servicios") },
    ...(promos?.length ? [{ id: "sec-promos", group: "Secciones", label: "Promociones", keywords: "oferta descuento", run: () => scrollToId("promociones") }] : []),
    { id: "sec-dolor", group: "Secciones", label: "¿Dónde te molesta?", hint: "Elige el diente y te orientamos", keywords: "dolor duele diente muela sensibilidad", run: () => scrollToId("donde-te-molesta") },
    ...(photos.length ? [{ id: "sec-fotos", group: "Secciones", label: "Fotos del consultorio", run: () => scrollToId("fotos") }] : []),
    { id: "sec-trat", group: "Secciones", label: "Conoce tu tratamiento", hint: "Muela por dentro e implante en 3D", keywords: "implante endodoncia caries capas", run: () => scrollToId("tratamientos") },
    { id: "sec-horario", group: "Secciones", label: "Horario de atención", keywords: "hora abierto cerrado", run: () => scrollToId("como-llegar") },
    { id: "sec-faq", group: "Secciones", label: "Preguntas frecuentes", keywords: "adelanto pago yape plin cancelar", run: () => scrollToId("preguntas") },
    { id: "paciente", group: "Ingresar", label: "Mi cuenta de paciente", hint: "Citas, odontograma y archivos", keywords: "login dni codigo", run: () => router.push(`/paciente?c=${clinic.slug}`) },
    { id: "equipo", group: "Ingresar", label: "Soy del consultorio", hint: "Agenda, pacientes y adelantos", keywords: "login panel doctor asistente", run: () => router.push("/ingresar") },
  ];

  return (
    // overflow-x-clip: si algo se pasa de ancho, no se arrastra la página de lado en el celular (y la barra de abajo
    // no se estira fuera de la pantalla). Con «clip» la barra superior sigue fija al hacer scroll.
    <div className="flex-1 overflow-x-clip bg-shell pb-[76px] lg:pb-0">
      <SiteHeader clinic={clinic} sections={sections} canBook={canBook} onBook={() => book()} onSearch={openSearch} />
      <main>
        <Hero clinic={clinic} main={main} appointments={appointments} dentists={dentists} canBook={canBook} photo={photos[0]} mapsLink={maps} infoLink={infoLink} onPick={(start) => setBooking({ service: main, start })} onBook={() => book()} />
        <ServicesSection services={sorted} canBook={canBook} onBook={book} />
        <Team clinic={clinic} dentists={dentists} canBook={canBook} onBook={(dentistId) => setBooking({ dentistId })} />
        {promos && promos.length > 0 && <PromoBand promos={promos} canBook={canBook} onBook={() => book()} />}
        <PainFinder clinic={clinic} services={sorted} canBook={canBook} onBook={book} />
        <Gallery clinic={clinic} />
        <Steps clinic={clinic} />
        <TreatmentExplainer services={sorted} canBook={canBook} onBook={book} askLink={waLink(clinic.whatsappDoctor, askTreatmentMessage())} />
        <Location clinic={clinic} infoLink={infoLink} mapsLink={maps} />
        <Faq clinic={clinic} services={sorted} initialFaqs={initial?.faqs} />
        <Ask clinic={clinic} services={sorted} hasBot={hasBot} />
      </main>
      <Footer clinic={clinic} canBook={canBook} onBook={() => book()} />
      <MobileBar canBook={canBook} infoLink={infoLink} onBook={() => book()} />

      <SearchPalette open={searching} onClose={() => setSearching(false)} items={items} placeholder={`Busca en ${clinic.name}: limpieza, precios, horario…`} />
      {hasBot && <ChatWidget clinic={clinic} onBooking={() => book()} />}
      {booking && <BookingFlow clinic={clinic} initialService={booking.service} initialStart={booking.start} initialDentistId={booking.dentistId} onClose={() => { setBooking(null); setUrlDone(true); }} />}
    </div>
  );
}

// ---------- Barra superior fija: secciones, buscador, ingreso y reserva siempre a la mano ----------

function useScrolled(px = 8) {
  const [s, setS] = useState(false);
  useEffect(() => {
    const on = () => setS(window.scrollY > px);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [px]);
  return s;
}

function useDismiss(open: boolean, close: () => void, ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open) return;
    const out = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && close();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", out);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", out);
      document.removeEventListener("keydown", esc);
    };
  }, [open, close, ref]);
}

function LoginMenu({ clinic }: { clinic: Clinic }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, ref);
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-[15px] font-semibold text-ink hover:bg-ink/5 py-2 leading-tight text-center">
        Ingresar
        <motion.span aria-hidden animate={{ rotate: open ? 180 : 0 }} className="text-[12px]">▾</motion.span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 520, damping: 34 }}
            className="absolute right-0 top-[calc(100%+8px)] z-50 w-72 origin-top-right rounded-2xl border border-line bg-paper p-2 shadow-[var(--shadow-lift)]"
          >
            <a role="menuitem" href={`/paciente?c=${clinic.slug}`} className="block rounded-xl px-4 py-3 hover:bg-enamel">
              <b className="block text-[16px]">Soy paciente</b>
              <span className="text-[14px] text-ink-soft">Mis citas, mi odontograma y mis archivos</span>
            </a>
            <a role="menuitem" href="/ingresar" className="block rounded-xl px-4 py-3 hover:bg-enamel">
              <b className="block text-[16px]">Soy del consultorio</b>
              <span className="text-[14px] text-ink-soft">Agenda, pacientes y adelantos</span>
            </a>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SiteHeader({ clinic, sections, canBook, onBook, onSearch }: { clinic: Clinic; sections: { id: string; label: string }[]; canBook: boolean; onBook: () => void; onSearch: () => void }) {
  const scrolled = useScrolled();
  const [menu, setMenu] = useState(false);
  return (
    <header className={cx("sticky top-0 z-40 transition-[background-color,box-shadow,border-color] duration-300", scrolled ? "border-b border-line bg-paper lg:bg-paper/90 lg:backdrop-blur-md" : "border-b border-transparent bg-shell", "px-5 sm:px-8")}>
      <div className={cx(WRAP, "flex h-[72px] items-center justify-between gap-4")}>
        <a href="#inicio" className="min-w-0 shrink text-[19px]" aria-label={`${clinic.name}, inicio`}>
          <ClinicLogo clinic={clinic} size={40} />
        </a>
        {/* Las secciones caben en una fila desde 1280 px; antes van en el menú, como en el celular. */}
        <nav aria-label="Secciones" className="hidden xl:flex items-center gap-1 text-[15px] font-semibold">
          {sections.map((s) => (
            <a key={s.id} href={`#${s.id}`} className="whitespace-nowrap rounded-xl px-3 py-2 text-ink/80 hover:bg-ink/5 hover:text-ink">
              {s.label}
            </a>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          <SearchButton onClick={onSearch} label="Buscar" className="max-xl:w-11 max-xl:justify-center max-xl:px-0" />
          <div className="hidden xl:block">
            <LoginMenu clinic={clinic} />
          </div>
          {canBook && (
            <button onClick={onBook} className="hidden sm:inline-flex min-h-11 items-center whitespace-nowrap rounded-xl bg-carbon px-5 text-[15px] font-semibold text-white hover:bg-carbon-deep active:scale-[0.98] transition py-2 leading-tight text-center">
              Reservar cita
            </button>
          )}
          <button onClick={() => setMenu(true)} aria-label="Abrir menú" aria-expanded={menu} className="xl:hidden grid h-11 w-11 place-items-center rounded-xl border border-line bg-paper">
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
          </button>
        </div>
      </div>

      <AnimatePresence>
        {menu && (
          <motion.div className="fixed inset-0 z-[60] bg-ink/40 xl:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMenu(false)}>
            <motion.nav
              aria-label="Menú"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 38 }}
              className="absolute right-0 top-0 flex h-full w-[min(360px,88vw)] flex-col bg-paper p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-[17px] font-bold">Menú</span>
                <button onClick={() => setMenu(false)} className="min-h-10 rounded-xl px-3 font-semibold hover:bg-enamel py-2 leading-tight text-center">Cerrar</button>
              </div>
              <ul className="mt-4 divide-y divide-line">
                {sections.map((s) => (
                  <li key={s.id}>
                    <a href={`#${s.id}`} onClick={() => setMenu(false)} className="flex items-center justify-between py-3.5 text-[18px] font-semibold">
                      {s.label} <span aria-hidden className="text-ink-soft">→</span>
                    </a>
                  </li>
                ))}
              </ul>
              <p className="mt-6 text-[13px] font-semibold uppercase tracking-[0.08em] text-ink-soft">Ingresar</p>
              <a href={`/paciente?c=${clinic.slug}`} className="mt-2 rounded-xl bg-enamel px-4 py-3">
                <b className="block">Soy paciente</b>
                <span className="text-[14px] text-ink-soft">Mis citas y mi odontograma</span>
              </a>
              <a href="/ingresar" className="mt-2 rounded-xl bg-enamel px-4 py-3">
                <b className="block">Soy del consultorio</b>
                <span className="text-[14px] text-ink-soft">Agenda, pacientes y adelantos</span>
              </a>
              {canBook && (
                <button onClick={() => { setMenu(false); onBook(); }} className="mt-auto min-h-13 rounded-xl bg-carbon font-semibold text-white py-2 leading-tight text-center">
                  Reservar cita
                </button>
              )}
            </motion.nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

// En el celular, reservar y escribir quedan siempre al alcance del pulgar. Fondo sólido, sin desenfoque:
// en celulares de gama baja, desenfocar lo que pasa por detrás en cada cuadro del scroll lo vuelve lento.
function MobileBar({ canBook, infoLink, onBook }: { canBook: boolean; infoLink: string; onBook: () => void }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper px-3 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] lg:hidden">
      <div className={cx("grid gap-2", canBook ? "grid-cols-[1fr_1.4fr]" : "grid-cols-1")}>
        <a href={infoLink} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-wa font-semibold text-white py-2 leading-tight text-center">
          <WaIcon /> WhatsApp
        </a>
        {canBook && (
          <button onClick={onBook} className="min-h-12 rounded-xl bg-carbon font-semibold text-white active:scale-[0.98] transition py-2 leading-tight text-center">
            Reservar cita
          </button>
        )}
      </div>
    </div>
  );
}

function WaIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden fill="currentColor">
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.2.3-.9.9-.9 2.2s.9 2.5 1.1 2.7c.1.2 1.8 2.8 4.4 3.9 1.6.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z" />
    </svg>
  );
}

// ---------- Portada: lo esencial y los horarios libres; al lado, el consultorio de verdad ----------

const toMin = (s: string) => {
  const [h, m] = s.split(":").map(Number);
  return h * 60 + (m || 0);
};

function openStatus(clinic: Clinic, now: number): { open: boolean; text: string } {
  const d = new Date(now);
  const mins = d.getHours() * 60 + d.getMinutes();
  const today = clinic.hours[d.getDay()];
  if (today && mins >= toMin(today.open) && mins < toMin(today.close)) return { open: true, text: `Abierto ahora · hasta las ${today.close}` };
  if (today && mins < toMin(today.open)) return { open: false, text: `Cerrado ahora · abre hoy a las ${today.open}` };
  for (let i = 1; i <= 7; i++) {
    const day = (d.getDay() + i) % 7;
    const h = clinic.hours[day];
    if (h) return { open: false, text: `Cerrado ahora · abre ${i === 1 ? "mañana" : `el ${DAYS[day].toLowerCase()}`} a las ${h.open}` };
  }
  return { open: false, text: "Sin horario publicado" };
}

function Hero({ clinic, main, appointments, dentists, canBook, photo, mapsLink, infoLink, onPick, onBook }: { clinic: Clinic; main?: Service; appointments?: Appointment[]; dentists: Dentist[]; canBook: boolean; photo?: string; mapsLink?: string; infoLink: string; onPick: (d: Date) => void; onBook: () => void }) {
  const reduce = useReducedMotion();
  // Abierto o cerrado según la hora del paciente: en el servidor (otra hora y otra zona) se deja el espacio vacío.
  const now = useClientNow();
  const status = now === null ? null : openStatus(clinic, now);
  const upcoming = useMemo(() => {
    if (!main || !appointments) return [];
    const out: Date[] = [];
    for (const d of nextDays(7)) {
      out.push(...freeSlots(clinic, main, d, appointments, { dentists }));
      if (out.length >= 6) break;
    }
    return out.slice(0, 6);
  }, [main, appointments, clinic, dentists]);
  const [picked, setPicked] = useState(0);
  const slot = upcoming[Math.min(picked, Math.max(upcoming.length - 1, 0))];
  const dep = main ? depositAmount(main) : 0;

  return (
    <section id="inicio" className="px-5 sm:px-8 pt-6 pb-24 lg:pt-10 lg:pb-36">
      <div className={cx(WRAP, "grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-14")}>
        <div className="lg:col-span-6">
          <p aria-hidden={!status || undefined} className={cx("inline-flex min-h-[34px] items-center gap-2 rounded-full border border-line bg-paper px-3 py-1.5 text-[14px] font-semibold transition-opacity duration-300", !status && "opacity-0")}>
            <span className={cx("h-2 w-2 rounded-full", status?.open ? "bg-ok" : "bg-ink-soft/50")} aria-hidden />
            {status?.text ?? "Horario de hoy"}
          </p>
          {/* La entrada de las palabras es CSS (globals.css, .hero-word): corre antes que el JavaScript y solo en
              computadora. En el celular el título se ve de inmediato. */}
          <h1 className="mt-6 text-[clamp(2.5rem,5.2vw,4.4rem)] font-extrabold leading-[1.02] tracking-[-0.035em] max-w-[14ch]" aria-label={clinic.tagline}>
            {clinic.tagline.split(" ").map((w, i) => (
              <span key={i} aria-hidden className="inline-block overflow-hidden align-bottom pb-[0.06em] mr-[0.22em]">
                <span className="hero-word inline-block" style={{ animationDelay: `${100 + i * 60}ms` }}>
                  {w}
                </span>
              </span>
            ))}
          </h1>
          <p className="mt-5 text-[19px] text-ink-soft max-w-[44ch]">
            Consultorio dental{clinic.district.trim() ? ` en ${clinic.district.trim()}` : ""}. Precios a la vista y reserva en línea, con confirmación por WhatsApp.
          </p>

          {canBook && main ? (
            <div className="mt-8 rounded-3xl border border-line bg-paper p-4 sm:p-5 shadow-[var(--shadow-soft)]">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-[17px] font-bold">Próximos horarios · {main.name}</h2>
                <button onClick={onBook} className="shrink-0 text-[15px] font-semibold text-carbon hover:underline underline-offset-4">Ver todos</button>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Horarios libres">
                {upcoming.map((t, i) => (
                  <button
                    key={t.toISOString()}
                    role="radio"
                    aria-checked={i === picked}
                    onClick={() => setPicked(i)}
                    className={cx("rounded-xl px-3 py-2 text-left transition-colors active:translate-y-px", i === picked ? "bg-ink text-white" : "bg-enamel hover:bg-carbon-soft")}
                  >
                    <span className={cx("block text-[13px]", i === picked ? "text-white/75" : "text-ink-soft")}>{dayLabel(t)}</span>
                    <span className="block font-display text-[19px] font-bold tabular-nums">{fmtTime(t.toISOString())}</span>
                  </button>
                ))}
                {!appointments && Array.from({ length: 6 }, (_, i) => <span key={i} className="h-[60px] rounded-xl bg-enamel animate-pulse" aria-hidden />)}
              </div>
              {appointments && upcoming.length === 0 && <p className="mt-3 text-[15px]">Esta semana está llena. Abre la reserva para ver más días.</p>}
              {slot && (
                <div className="mt-4 flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.p key={slot.toISOString()} initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }} className="text-[15px] leading-snug">
                      <b className="block text-[16px]">{fmtDate(slot.toISOString())}, {fmtTime(slot.toISOString())}</b>
                      <span className="text-ink-soft">{dep > 0 ? `Separas con ${soles(dep)} por ${payWords(clinic)}` : `${priceLabel(main)} · ${main.durationMin} min`}</span>
                    </motion.p>
                  </AnimatePresence>
                  <button onClick={() => onPick(slot)} className="min-h-12 shrink-0 rounded-xl bg-carbon px-5 font-semibold text-white hover:bg-carbon-deep active:scale-[0.98] transition py-2 leading-tight text-center">
                    Reservar este horario
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-8 flex flex-wrap gap-3">
              <a href={infoLink} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-wa px-5 font-semibold text-white hover:bg-wa-deep py-2 leading-tight text-center"><WaIcon /> Pedir cita por WhatsApp</a>
              <a href="#servicios" className="inline-flex min-h-12 items-center rounded-xl border border-line bg-paper px-5 font-semibold hover:border-ink/25 py-2 leading-tight text-center">Ver precios</a>
            </div>
          )}

          <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-[15px] text-ink-soft">
            {["Precios referenciales a la vista", hasBank(clinic) ? "Pagos con Yape, Plin, transferencia o efectivo" : "Pagos con Yape, Plin o efectivo", "Recordatorio por WhatsApp"].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden><path d="M4 10.5l4 4 8-9" fill="none" stroke="#2442d4" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                {t}
              </li>
            ))}
          </ul>
          {/* Quien ya se atendió llega aquí desde el celular: su cuenta, a un toque (en computadora está en «Ingresar»). */}
          <a href={`/paciente?c=${clinic.slug}`} className="mt-5 block py-2 text-[16px] font-semibold text-carbon underline-offset-4 hover:underline xl:hidden">
            ¿Ya eres paciente? Mira tus citas y tu odontograma →
          </a>
        </div>

        <div className="lg:col-span-6">
          <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-night lg:aspect-[4/5] xl:aspect-square">
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element -- foto subida por el consultorio, de otro dominio
              <img src={photo} alt={photoAlt(clinic, photo, 0, 1)} fetchPriority="high" className="hero-photo absolute inset-0 h-full w-full object-cover" />
            ) : (
              <HeroTooth />
            )}
            {clinicAddress(clinic) && (
              <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-3 rounded-2xl bg-paper p-3 pl-4 shadow-[var(--shadow-soft)] sm:inset-x-4 sm:bottom-4">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{clinic.address.trim() || clinic.district}</p>
                  {clinic.address.trim() && clinic.district.trim() && <p className="truncate text-[14px] text-ink-soft">{clinic.district}</p>}
                </div>
                {mapsLink && <a href={mapsLink} target="_blank" rel="noreferrer" className="shrink-0 rounded-xl bg-ink px-4 py-2.5 text-[14px] font-semibold text-white hover:bg-ink-2">Cómo llegar</a>}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

// ---------- Servicios: buscador y categorías, como la carta de una clínica grande ----------

const CATS: { id: string; label: string; re: RegExp }[] = [
  { id: "prevencion", label: "Prevención", re: /consulta|diagn|limpieza|profila|control|fluor|sellant/ },
  { id: "restauracion", label: "Restauración", re: /resina|curaci|endodon|corona|incrust/ },
  { id: "estetica", label: "Estética", re: /blanque|carilla|estetic/ },
  { id: "ortodoncia", label: "Ortodoncia", re: /ortodon|bracket|alineador/ },
  { id: "cirugia", label: "Cirugía e implantes", re: /extracci|cirug|implante|cordal/ },
];
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

function serviceTooth(name: string, i: number): ToothKind {
  const n = name.toLowerCase();
  if (/limpieza|blanque/.test(n)) return "incisor";
  if (/ortodon/.test(n)) return "canine";
  if (/resina|curaci|endodon/.test(n)) return "premolar";
  if (/consulta|extracci/.test(n)) return "molar";
  return (["molar", "premolar", "incisor", "canine"] as ToothKind[])[i % 4];
}

const FIRST = 6;

function ServicesSection({ services, canBook, onBook }: { services: Service[]; canBook: boolean; onBook: (s: Service) => void }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("todos");
  const [all, setAll] = useState(false);
  const cats = CATS.filter((c) => services.some((s) => c.re.test(norm(s.name))));
  const filtered = services.filter((s) => {
    const c = CATS.find((x) => x.id === cat);
    if (c && !c.re.test(norm(s.name))) return false;
    const words = norm(q).split(/\s+/).filter(Boolean);
    return words.every((w) => norm(`${s.name} ${s.description}`).includes(w));
  });
  const narrowed = q.trim() !== "" || cat !== "todos";
  const shown = narrowed || all ? filtered : filtered.slice(0, FIRST);

  return (
    <section id="servicios" className={cx(SECTION, "bg-paper")} aria-labelledby="servicios-titulo">
      <div className={WRAP}>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-end">
          <Reveal className="lg:col-span-7">
            <h2 id="servicios-titulo" className={H2}>Servicios y precios</h2>
            <p className={LEAD}>{PRICE_NOTE}</p>
          </Reveal>
          <div className="lg:col-span-5">
            <label className="relative block">
              <span className="sr-only">Buscar tratamiento</span>
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-soft"><SearchIcon /></span>
              <input value={q} maxLength={MAX.search} onChange={(e) => setQ(e.target.value)} placeholder="Buscar tratamiento: limpieza, resina…" className="h-12 w-full rounded-xl border border-line bg-enamel pl-11 pr-4 text-[16px] outline-none focus:border-carbon focus:bg-paper" />
            </label>
          </div>
        </div>

        {cats.length > 1 && (
          <div className="mt-6 -mx-5 px-5 sm:mx-0 sm:px-0 scroll-row gap-2" role="tablist" aria-label="Categorías">
            {[{ id: "todos", label: "Todos" }, ...cats].map((c) => (
              <button key={c.id} role="tab" aria-selected={cat === c.id} onClick={() => setCat(c.id)} className={cx("min-h-10 rounded-full px-4 text-[15px] font-semibold whitespace-nowrap transition-colors py-2 leading-tight text-center", cat === c.id ? "bg-ink text-white" : "bg-enamel text-ink hover:bg-carbon-soft")}>
                {c.label}
              </button>
            ))}
          </div>
        )}

        <motion.ul layout className="mt-8 grid gap-3 md:grid-cols-2">
          <AnimatePresence initial={false}>
            {shown.map((s, i) => {
              const dep = depositAmount(s);
              return (
                <motion.li key={s.id} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.98 }} transition={{ duration: 0.25, ease: EASE }} className="group flex gap-4 rounded-2xl border border-line bg-paper p-5 transition-shadow hover:shadow-[var(--shadow-soft)]">
                  <ToothIcon kind={serviceTooth(s.name, i)} size={44} accent={dep ? BLUE : undefined} className="shrink-0 transition-transform duration-500 group-hover:rotate-[14deg]" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-4">
                      <h3 className="text-[19px] font-bold leading-snug">{s.name}</h3>
                      <p className="font-display text-[19px] font-bold whitespace-nowrap tabular-nums">{priceLabel(s)}</p>
                    </div>
                    <p className="mt-1 text-[15px] text-ink-soft">{s.description} {s.durationMin} min.</p>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      {dep > 0 ? <span className="rounded-full bg-sand px-2.5 py-1 text-[13px] font-semibold text-sand-deep">Separas con {soles(dep)}</span> : <span />}
                      {canBook && (
                        <button onClick={() => onBook(s)} className="min-h-9 rounded-lg px-3 text-[15px] font-semibold text-carbon hover:bg-carbon-soft py-2 leading-tight text-center">
                          Reservar →
                        </button>
                      )}
                    </div>
                  </div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </motion.ul>
        {!shown.length && <p className="mt-8 text-ink-soft">No encontramos ese tratamiento. Escríbenos por WhatsApp y te orientamos.</p>}
        {!narrowed && filtered.length > FIRST && (
          <div className="mt-6 text-center">
            <button onClick={() => setAll((a) => !a)} className="min-h-12 rounded-xl border border-line px-6 font-semibold hover:border-ink/25 py-2 leading-tight text-center">
              {all ? "Ver menos" : `Ver los ${filtered.length} tratamientos`}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

// ---------- Equipo: quién atiende, con su especialidad y sus días ----------
const SHORT_DAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

// «Lun, Mié, Vie 15:00–19:00 · Sáb 09:00–14:00»: los días con el mismo horario van juntos.
function daysSummary(hours: Clinic["hours"]) {
  const groups = new Map<string, string[]>();
  for (const d of [1, 2, 3, 4, 5, 6, 0]) {
    const h = hours[d];
    if (!h) continue;
    const key = `${h.open}–${h.close}`;
    groups.set(key, [...(groups.get(key) ?? []), SHORT_DAYS[d]]);
  }
  return [...groups].map(([time, days]) => `${days.join(", ")} ${time}`).join(" · ");
}

function Team({ clinic, dentists, canBook, onBook }: { clinic: Clinic; dentists: Dentist[]; canBook: boolean; onBook: (dentistId: string) => void }) {
  if (!dentists.length) return null;
  const choose = dentists.filter((d) => d.bookable).length > 1;
  return (
    <section id="equipo" className={cx(SECTION, "bg-shell")} aria-labelledby="equipo-titulo">
      {/* En computadora, el título a la izquierda y los dentistas a su lado, como en Promociones. */}
      <div className={cx(WRAP, "grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-8")}>
        <Reveal className="lg:col-span-4">
          <h2 id="equipo-titulo" className={H2}>Quién te atiende</h2>
          {canBook && choose && <p className={LEAD}>Al reservar eliges con quién atenderte, o el primero disponible.</p>}
        </Reveal>
        {/* Retratos en círculo, uno al lado del otro. Con mouse, la foto está en gris y se pinta al pasar por
            encima (o al llegar con el teclado). En el celular no hay «pasar por encima»: ahí va siempre a color. */}
        <ul className="flex flex-wrap gap-x-6 gap-y-12 sm:gap-x-12 lg:col-span-8">
          {dentists.map((d, i) => (
            <li key={d.id} className="group w-[calc(50%-12px)] sm:w-48">
              <Reveal delay={Math.min(i, 3) * 0.05} className="flex h-full flex-col items-center text-center">
                <span className="relative block rounded-full p-1 ring-1 ring-line transition-[box-shadow] duration-300 group-hover:ring-2 group-hover:ring-(--ring) group-focus-within:ring-2 group-focus-within:ring-(--ring)" style={{ "--ring": dentistColor(d) } as CSSProperties}>
                  <DentistAvatar
                    dentist={d}
                    size={176}
                    className={cx(
                      "!size-32 sm:!size-44",
                      d.photo && "transition-[filter] duration-500 ease-out motion-reduce:transition-none [@media(hover:hover)]:grayscale group-hover:grayscale-0 group-focus-within:grayscale-0",
                    )}
                  />
                </span>
                <h3 className="mt-5 text-[19px] font-bold leading-snug">{d.name}</h3>
                {d.specialty && <p className="mt-0.5 text-[15px] text-ink-soft">{d.specialty}</p>}
                <p className="mt-2 text-[14px] tabular-nums text-ink-soft">{daysSummary(dentistHours(clinic, d))}</p>
                {canBook && d.bookable && (
                  <button onClick={() => onBook(d.id)} aria-label={`Reservar con ${d.name}`} className="mt-2 min-h-9 rounded-lg px-3 text-[15px] font-semibold text-carbon hover:bg-carbon-soft py-2 leading-tight text-center">
                    Reservar →
                  </button>
                )}
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ---------- Promociones: tarjetas que se deslizan, con vigencia y condiciones a la vista ----------

function PromoBand({ promos, canBook, onBook }: { promos: Promotion[]; canBook: boolean; onBook: () => void }) {
  return (
    <section id="promociones" className={cx(SECTION, "bg-sand")} aria-labelledby="promos">
      <div className={cx(WRAP, "grid grid-cols-1 gap-8 lg:grid-cols-12")}>
        <Reveal className="lg:col-span-4">
          <h2 id="promos" className={H2}>Promociones</h2>
          <p className="mt-3 text-[17px] text-sand-deep max-w-[32ch]">Vigentes por tiempo limitado y sujetas a evaluación clínica.</p>
          {canBook && <button onClick={onBook} className="mt-6 min-h-12 px-5 rounded-xl bg-ink text-white font-semibold hover:bg-ink-2 active:scale-[0.98] transition py-2 leading-tight text-center">Reservar con promoción</button>}
        </Reveal>
        <ul className="lg:col-span-8 -mx-5 px-5 sm:mx-0 sm:px-0 scroll-row gap-3">
          {promos.map((p, i) => (
            <li key={p.id} className="w-[84%] sm:w-[calc(50%-6px)] rounded-2xl bg-paper p-6">
              <ToothIcon kind={(["molar", "incisor", "premolar"] as ToothKind[])[i % 3]} size={40} accent={i % 2 ? undefined : BLUE} />
              <h3 className="mt-4 text-[21px] font-bold leading-tight">{p.title}</h3>
              <p className="mt-2 text-[16px] text-ink-soft">{p.body}</p>
              {p.validUntil && <p className="mt-4 inline-block rounded-full bg-sand px-3 py-1 text-[14px] font-semibold text-sand-deep">Válida hasta el {fmtDate(p.validUntil, { day: "numeric", month: "long" }).toLowerCase()}</p>}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ---------- ¿Dónde te molesta?: toca el diente (o elige la zona) y te orientamos ----------

const SYMPTOMS: { id: string; label: string; match: RegExp; note: string }[] = [
  { id: "dolor", label: "Me duele", match: /consulta|diagn/, note: "El doctor revisa la pieza y te dice qué necesita. Si el dolor es fuerte o hay hinchazón, escríbele hoy mismo." },
  { id: "frio", label: "Sensible al frío o al dulce", match: /resina|curaci/, note: "Muchas veces es una caries pequeña que se resuelve con una curación." },
  { id: "roto", label: "Se rompió o se astilló", match: /resina|curaci/, note: "Una pieza rota se puede reconstruir. Mientras tanto, evita masticar de ese lado." },
  { id: "encias", label: "Me sangran las encías", match: /limpieza/, note: "El sangrado suele deberse al sarro. Una limpieza profesional lo resuelve." },
  { id: "color", label: "Quiero que se vea más blanco", match: /blanque/, note: "Primero revisamos que no haya caries; luego el blanqueamiento es de una sesión." },
  { id: "chueco", label: "Está chueco", match: /ortodon/, note: "En la evaluación vemos si conviene brackets y te damos el presupuesto." },
];
// Atajos para quien prefiere no girar el modelo. «Derecha» es la derecha del paciente.
const ZONES = [
  { label: "Arriba · derecha", tooth: "16" },
  { label: "Arriba · adelante", tooth: "11" },
  { label: "Arriba · izquierda", tooth: "26" },
  { label: "Abajo · derecha", tooth: "46" },
  { label: "Abajo · adelante", tooth: "41" },
  { label: "Abajo · izquierda", tooth: "36" },
];

function PainFinder({ clinic, services, canBook, onBook }: { clinic: Clinic; services: Service[]; canBook: boolean; onBook: (s: Service) => void }) {
  const [tooth, setTooth] = useState<string | null>(null);
  const [symptom, setSymptom] = useState<string | null>(null);
  const reduce = useReducedMotion();
  // En celulares se elige el diente en el dibujo (liviano); el modelo 3D se abre con «Ver en 3D».
  const webgl = useWebGL();
  const auto3d = useAuto3D();
  const [want3d, setWant3d] = useState(false);
  const show3d = webgl && (auto3d || want3d);
  const sym = SYMPTOMS.find((x) => x.id === symptom);
  // Sin servicios cargados (o ninguno que encaje) igual se recomienda: una evaluación con el doctor.
  const suggestion = sym ? services.find((s) => sym.match.test(s.name.toLowerCase())) ?? services[0] : undefined;
  const doctorPhone = clinic.whatsappDoctor?.trim() || clinic.whatsappClinic?.trim() || "";
  const step = !tooth ? 0 : !sym ? 1 : 2;
  const steps = ["Elige el diente", "¿Qué sientes?", "Tu recomendación"];
  const kindLabel: Record<ToothKind, string> = { incisor: "Los incisivos son los que más se ven al sonreír.", canine: "Los caninos guían la mordida.", premolar: "Los premolares trituran y suelen tener caries entre diente y diente.", molar: "Las muelas hacen la mayor parte de la masticación." };
  const choose = (n: string) => {
    setTooth(n);
    setSymptom(null);
  };

  return (
    <section id="donde-te-molesta" className={cx(SHEET, "bg-night text-white px-5 sm:px-8 pt-20 pb-28 lg:pt-28 lg:pb-40")} aria-labelledby="molesta-titulo">
      <div className={cx(WRAP, "grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12 lg:items-center")}>
        <div className="lg:col-span-7 order-2 lg:order-1">
          <div className="relative rounded-3xl bg-[radial-gradient(120%_90%_at_50%_20%,#1b2a5c_0%,#0a1430_70%)] p-3 sm:p-5">
            <Dental3D
              selected={tooth}
              onPick={(n) => choose(n)}
              interaction="tooth"
              view="mordida"
              angles={false}
              autoRotate={!tooth && !reduce}
              render3d={show3d}
              action={webgl && !show3d ? <View3DButton onClick={() => setWant3d(true)} /> : undefined}
              className="w-full"
              canvasClassName="h-[340px] sm:h-[440px]"
              caption="Tu lado derecho aparece a la izquierda, como te ve el doctor."
              label="Elige el diente que te molesta"
            />
            <AnimatePresence initial={false}>
              {!tooth && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="pointer-events-none absolute left-1/2 top-[46%] -translate-x-1/2 whitespace-nowrap rounded-full bg-[#24356b] px-4 py-2 text-[14px] font-semibold">
                  {show3d && <span aria-hidden className="mr-2 inline-block motion-safe:animate-[nudge_1.8s_ease-in-out_infinite]">↔</span>}
                  {show3d ? "Arrastra y toca un diente" : "Toca el diente que te molesta"}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <div className="mt-4">
            <p className="text-[14px] font-semibold text-white/65">O elige la zona</p>
            <div className="mt-2 -mx-5 px-5 sm:mx-0 sm:px-0 scroll-row gap-2 sm:flex-wrap">
              {ZONES.map((z) => (
                <button key={z.tooth} onClick={() => choose(z.tooth)} className={cx("min-h-10 rounded-full px-4 text-[14px] font-semibold whitespace-nowrap transition-colors py-2 leading-tight text-center", tooth === z.tooth ? "bg-white text-ink" : "bg-white/10 hover:bg-white/20")}>
                  {z.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="lg:col-span-5 order-1 lg:order-2">
          <h2 id="molesta-titulo" className={cx(H2, "text-white")}>¿Dónde te molesta?</h2>
          <p className="mt-4 text-[17px] text-white/80 max-w-[44ch]">Toca el diente en el modelo y cuéntanos qué sientes. Te decimos con qué empezar.</p>

          <ol className="mt-8 grid grid-cols-3 gap-2" aria-label="Pasos">
            {steps.map((label, i) => (
              <li key={label} className="text-[13px] sm:text-[14px]">
                <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <motion.div className="h-full bg-gold origin-left" initial={false} animate={{ scaleX: step >= i ? 1 : 0 }} transition={{ duration: reduce ? 0 : 0.5, ease: EASE }} />
                </div>
                <span className={cx("mt-2 block font-semibold transition-colors", step >= i ? "text-white" : "text-white/55")}>{label}</span>
              </li>
            ))}
          </ol>

          <div className="mt-8 min-h-[300px]" aria-live="polite">
            <AnimatePresence mode="wait" initial={false}>
              {!tooth ? (
                <motion.div key="none" initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
                  <p className="text-[21px] font-display font-bold">Toca un diente para empezar.</p>
                </motion.div>
              ) : (
                <motion.div key={tooth} initial={reduce ? false : { opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ type: "spring", stiffness: 420, damping: 30 }}>
                  <p className="font-display text-[32px] font-extrabold leading-tight">Pieza {tooth}</p>
                  <p className="text-[16px] text-white/80 first-letter:uppercase">{toothName(tooth)}. {kindLabel[kindOf(tooth)]}</p>
                  <div className="mt-5 flex flex-wrap gap-2" role="radiogroup" aria-label="Qué sientes">
                    {SYMPTOMS.map((x) => (
                      <button key={x.id} role="radio" aria-checked={symptom === x.id} onClick={() => setSymptom(x.id)} className={cx("rounded-full px-4 min-h-10 text-[14px] font-semibold transition-colors active:scale-95 py-2 leading-tight text-center", symptom === x.id ? "bg-white text-ink" : "bg-white/10 hover:bg-white/20")}>
                        {x.label}
                      </button>
                    ))}
                  </div>
                  <AnimatePresence mode="wait">
                    {sym && (
                      <motion.div key={sym.id} initial={reduce ? false : { opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ type: "spring", stiffness: 320, damping: 26 }} className="mt-6 rounded-2xl bg-paper text-ink p-5">
                        <p className="text-[14px] text-ink-soft">Te recomendamos empezar con</p>
                        <p className="font-display text-[21px] font-bold">{suggestion ? `${suggestion.name} · ${priceLabel(suggestion)}` : "Una evaluación con el doctor"}</p>
                        <p className="mt-2 text-[15px]">{sym.note}</p>
                        <div className="mt-4 flex flex-wrap gap-2">
                          {canBook && suggestion && (
                            <button onClick={() => onBook(suggestion)} className="min-h-11 px-5 rounded-xl bg-carbon text-white font-semibold hover:bg-carbon-deep py-2 leading-tight text-center">
                              Reservar {suggestion.name.toLowerCase()}
                            </button>
                          )}
                          {doctorPhone && (
                            <a target="_blank" rel="noreferrer" href={waLink(doctorPhone, toothSymptomMessage({ tooth, toothName: toothName(tooth), symptom: sym.label }))} className={cx("min-h-11 px-5 rounded-xl font-semibold inline-flex items-center py-2 leading-tight text-center", canBook && suggestion ? "bg-enamel hover:bg-carbon-soft" : "bg-wa text-white hover:bg-wa-deep")}>
                              Contarle al doctor por WhatsApp
                            </a>
                          )}
                        </div>
                        <p className="mt-3 text-[13px] text-ink-soft">Es una orientación, no un diagnóstico: el doctor lo confirma al revisarte.</p>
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

// ---------- Fotos: proporción 4:3 en todas (casi sin recorte); en el celular se deslizan ----------

const GRID_MAX = 5;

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
    const list = tiles.current;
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
      list[Math.min(from, GRID_MAX - 1)]?.focus();
    };
    // Solo al abrir y cerrar: pasar de foto no mueve el foco.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown === null, n]);

  if (!n) return null;
  const grid = photos.slice(0, GRID_MAX);
  return (
    <section id="fotos" className={cx(SECTION, "bg-shell")} aria-labelledby="fotos-titulo">
      <div className={WRAP}>
        <Reveal className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="fotos-titulo" className={H2}>Así es el consultorio</h2>
          <p className="text-[15px] text-ink-soft sm:hidden">Desliza para ver más →</p>
        </Reveal>
        <ul className={cx("mt-8 -mx-5 px-5 scroll-row gap-3 sm:mx-0 sm:px-0 sm:grid sm:overflow-visible", n === 1 ? "sm:grid-cols-1" : n === 2 ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-4")}>
          {grid.map((url, i) => {
            const big = i === 0 && n >= 3;
            const more = i === GRID_MAX - 1 && n > GRID_MAX ? n - GRID_MAX : 0;
            return (
              <li key={`${i}:${url.slice(-40)}`} className={cx("w-[82%] sm:w-auto aspect-[4/3]", big && "sm:col-span-2 lg:row-span-2 lg:aspect-auto")}>
                <button type="button" ref={(el) => { tiles.current[i] = el; }} onClick={() => setShown(i)} className="group relative block h-full w-full overflow-hidden rounded-2xl bg-line cursor-zoom-in">
                  {/* eslint-disable-next-line @next/next/no-img-element -- fotos del consultorio, ya comprimidas al subirlas */}
                  <img src={url} alt={photoAlt(clinic, url, i, n)} loading={i < 2 ? "eager" : "lazy"} decoding="async" className="absolute inset-0 h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-700 motion-safe:group-hover:scale-[1.04]" />
                  {more > 0 && <span className="absolute inset-0 grid place-items-center bg-ink/55 font-display text-[28px] font-bold text-white">+{more}</span>}
                </button>
              </li>
            );
          })}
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
            <img key={shown} src={photos[shown]} alt={photoAlt(clinic, photos[shown], shown, n)} className="max-h-full max-w-full object-contain rounded-xl motion-safe:animate-[fadein_.2s_ease]" onClick={(e) => e.stopPropagation()} />
            <button ref={closeBtn} type="button" onClick={() => setShown(null)} className="absolute right-3 top-3 min-h-11 px-4 rounded-xl bg-white/10 font-semibold hover:bg-white/20 py-2 leading-tight text-center">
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

// ---------- Cómo funciona: acordeón horizontal; las pantallas son dibujos livianos, sin 3D ----------

const UI_CARD = "rounded-2xl bg-white text-ink p-5 w-full max-w-[340px] shadow-[var(--shadow-soft)]";

function SlotsFragment() {
  const times = ["09:00", "09:30", "10:30", "11:00", "15:00", "16:30"];
  return (
    <div data-ui className={UI_CARD}>
      <p className="font-display font-bold text-[17px]">Mañana</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {times.map((t, i) => (
          <span key={t} className={cx("rounded-xl px-2 py-2 text-center font-display font-bold text-[16px]", i === 2 ? "bg-carbon text-white" : "bg-enamel")}>{t}</span>
        ))}
      </div>
    </div>
  );
}

function YapeFragment({ clinic }: { clinic: Clinic }) {
  return (
    <div data-ui className={UI_CARD}>
      <p className="text-[15px] text-ink-soft">Adelanto para separar</p>
      <p className="font-display font-extrabold text-[34px] leading-tight">S/ 20</p>
      <p className="text-[15px]">Yape o Plin al {clinic.yapeNumber}</p>
      <div className="mt-4 flex items-center gap-3 rounded-xl bg-ok-soft px-3 py-2.5 text-ok font-semibold text-[15px]">
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="11" fill="#17805a" /><path d="M7 12.5l3.2 3.2L17 9" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg> Captura recibida
      </div>
    </div>
  );
}

function ReminderFragment({ clinic }: { clinic: Clinic }) {
  return (
    <div data-ui className="w-full max-w-[340px] rounded-2xl bg-[#e7f6ea] p-4 text-ink">
      <p className="rounded-xl bg-white px-3.5 py-3 text-[15px] leading-snug">Hola Rosa, te recordamos tu cita de mañana a las 10:00 en {clinic.name}. ¿Confirmas?</p>
      <div className="mt-2 grid grid-cols-2 gap-2 text-[15px] font-semibold text-wa">
        <span className="rounded-xl bg-white py-2 text-center">Sí, confirmo</span>
        <span className="rounded-xl bg-white py-2 text-center">Cambiar hora</span>
      </div>
    </div>
  );
}

function ChartFragment() {
  return (
    <div data-ui className={UI_CARD}>
      <p className="font-display font-bold text-[17px]">Mi odontograma</p>
      <DentalArch arches={["upper"]} marks={{ "16": "restauracion", "26": "restauracion", "14": "caries" }} className="mt-2 h-auto w-full" label="Arcada superior con una caries y dos restauraciones" />
      <p className="mt-2 text-[15px]"><b className="text-caries">1 por tratar</b> · <b className="text-carbon">2 tratadas</b></p>
    </div>
  );
}

function Steps({ clinic }: { clinic: Clinic }) {
  const stages: { name: string; body: string; visual: ReactNode }[] = [
    { name: "Eliges tu horario", body: "Ves los horarios libres de verdad y reservas en un minuto, sin llamar ni esperar respuesta.", visual: <SlotsFragment /> },
    ...(hasFeature(clinic, "adelantoYape") ? [{ name: "Separas con Yape", body: "Solo si el tratamiento lo pide: yapeas el adelanto, subes la captura y el consultorio la confirma.", visual: <YapeFragment clinic={clinic} /> }] : []),
    { name: "Te recordamos", body: "Antes de tu cita te llega un WhatsApp para confirmar o cambiar la hora.", visual: <ReminderFragment clinic={clinic} /> },
    { name: "Te atendemos", body: "El doctor ya tiene tu historia y tu odontograma. Después, en tu cuenta ves lo que se hizo y lo que falta.", visual: <ChartFragment /> },
  ];
  const [open, setOpen] = useState(0);
  // El primer paso llega visible en el HTML; al cambiar de paso, el dibujo entra con movimiento.
  const hydrated = useHydrated();
  const tones = STAGE_TONES.slice(STAGE_TONES.length - stages.length);
  return (
    <section className={cx(SECTION, "bg-paper")} id="como-funciona" aria-labelledby="como-titulo">
      <div className={WRAP}>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-12 md:items-end">
          <Reveal className="md:col-span-6"><h2 id="como-titulo" className={H2}>Así de simple</h2></Reveal>
          <Reveal className="md:col-start-7 md:col-span-6" delay={0.08}>
            <p className="text-[17px] text-ink-soft max-w-[52ch]">De la reserva al control, todo pasa por tu celular.</p>
          </Reveal>
        </div>
        <div className="mt-10 flex flex-col overflow-hidden rounded-3xl md:h-[440px] md:flex-row">
          {stages.map((st, i) => {
            const active = i === open;
            const tone = tones[i];
            return (
              <motion.div key={st.name} layout transition={{ duration: 0.45, ease: EASE }} style={{ background: tone.bg, color: tone.fg }} className={cx("relative overflow-hidden", active ? "md:flex-[6]" : "md:flex-1")}>
                {active ? (
                  <div className="grid gap-8 p-6 md:h-full md:grid-cols-2 md:p-10 items-stretch">
                    <div className="flex flex-col">
                      <p className="font-display text-[15px] font-bold opacity-70">Paso {i + 1}</p>
                      <h3 className="mt-1 text-[clamp(1.7rem,2.6vw,2.3rem)] font-extrabold leading-tight">{st.name}</h3>
                      <p className="mt-auto pt-6 text-[19px] leading-snug max-w-[28ch]">{st.body}</p>
                    </div>
                    <motion.div key={st.name} initial={hydrated ? { y: 20, opacity: 0 } : false} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.15, duration: 0.4 }} className="flex items-center justify-center md:justify-end">
                      {st.visual}
                    </motion.div>
                  </div>
                ) : (
                  <button onClick={() => setOpen(i)} aria-expanded={false} className="h-16 w-full px-5 text-left hover:brightness-110 md:h-full md:px-0">
                    <span className="whitespace-nowrap text-[16px] font-bold md:absolute md:bottom-6 md:left-1/2 md:-translate-x-1/2 md:rotate-180 md:[writing-mode:vertical-rl]">{i + 1}. {st.name}</span>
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

// ---------- Ubicación y horario ----------

function Location({ clinic, infoLink, mapsLink }: { clinic: Clinic; infoLink: string; mapsLink?: string }) {
  // «Hoy» según el día del paciente; el servidor no lo marca (su día y zona horaria pueden ser otros).
  const now = useClientNow();
  const todayIdx = now === null ? -1 : new Date(now).getDay();
  const hasPlace = !!clinicAddress(clinic);
  const query = mapsQuery(clinic);
  const socials = socialLinks(clinic);
  return (
    <section id="como-llegar" className={cx(SECTION, "bg-shell")} aria-labelledby="como-llegar-titulo">
      <div className={cx(WRAP, "grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start")}>
        <Reveal className={query ? "lg:col-span-5" : "lg:col-span-12"}>
          <h2 id="como-llegar-titulo" className={H2}>{hasPlace ? "Ubicación y horario" : "Horario de atención"}</h2>
          {hasPlace && (
            <p className="mt-4 text-[19px]">
              {clinic.address.trim() || clinic.district}
              {clinic.address.trim() && clinic.district.trim() && <><br /><span className="text-ink-soft">{clinic.district}</span></>}
            </p>
          )}
          <table className="mt-8 w-full max-w-sm text-[16px]">
            <caption className="sr-only">Horario de atención</caption>
            <tbody className="divide-y divide-line">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                const h = clinic.hours[d];
                return (
                  <tr key={d} className={cx(d === todayIdx && "font-bold text-carbon")}>
                    <th scope="row" className="py-2 pr-4 text-left font-[inherit]">{DAYS[d]}{d === todayIdx && " (hoy)"}</th>
                    <td className="py-2 text-right tabular-nums">{h ? `${h.open} – ${h.close}` : "Cerrado"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="mt-8 flex flex-wrap gap-3">
            {mapsLink && <a className="inline-flex min-h-12 items-center rounded-xl bg-ink px-5 font-semibold text-white hover:bg-ink-2 py-2 leading-tight text-center" target="_blank" rel="noreferrer" href={mapsLink}>Abrir en Google Maps</a>}
            <a className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-wa px-5 font-semibold text-white hover:bg-wa-deep py-2 leading-tight text-center" target="_blank" rel="noreferrer" href={infoLink}><WaIcon /> {hasPlace ? "Pedir información" : "Pedir la dirección"}</a>
          </div>
          {/* Sus redes: abajo, después de reservar y escribir, para no sacar al paciente antes de tiempo. */}
          {socials.length > 0 && (
            <div className="mt-8">
              <h3 className="text-[15px] font-semibold text-ink-soft">Síguenos</h3>
              <ul className="mt-3 flex flex-wrap gap-2.5">
                {socials.map((s) => (
                  <li key={s.network}>
                    <a href={s.url} target="_blank" rel="noopener noreferrer" aria-label={`${s.label} de ${clinic.name}`} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-paper px-4 font-semibold hover:border-ink/30 py-2 leading-tight text-center">
                      <SocialIcon network={s.network} /> {s.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Reveal>
        {query && (
          <Reveal className="lg:col-span-7" delay={0.08}>
            <iframe title={`Mapa de ${clinic.name}`} className="h-[380px] w-full rounded-3xl bg-line lg:h-[500px]" loading="lazy" referrerPolicy="no-referrer-when-downgrade" src={`https://www.google.com/maps?q=${encodeURIComponent(query)}&output=embed`} />
          </Reveal>
        )}
      </div>
    </section>
  );
}

// ---------- Preguntas frecuentes: acordeón, una abierta a la vez ----------

// Si el consultorio ya responde cómo se paga, la general sobra.
const PAY_Q = "¿Cómo puedo pagar?";

function Faq({ clinic, services, initialFaqs }: { clinic: Clinic; services: Service[]; initialFaqs?: FaqRow[] }) {
  const anyDeposit = services.some((s) => depositAmount(s) > 0);
  // Primero las que cargó el consultorio en Configuración → Asistente; después las generales de GoDental.
  const own = useLive(() => data.list("faqs", { clinicId: clinic.id }), [clinic.id], initialFaqs) ?? [];
  const general: [string, string][] = [
    ["¿Los precios de la página son finales?", "Son referenciales y corresponden al monto total. El costo final se confirma en la consulta, después de evaluar tu caso; si cambia, te lo explicamos antes de empezar."],
    [
      "¿Necesito pagar un adelanto para reservar?",
      anyDeposit
        ? `Solo algunos tratamientos lo piden y lo verás al reservar. Se paga ${depositHow(clinic)} y el consultorio confirma tu cita al recibirlo.`
        : "No. Reservas tu horario y pagas en el consultorio.",
    ],
    [PAY_Q, hasBank(clinic) ? "En el consultorio puedes pagar en efectivo, Yape, Plin o transferencia." : "En el consultorio puedes pagar en efectivo, Yape o Plin."],
    ["¿Puedo cambiar o cancelar mi cita?", "Sí. Antes de tu cita te escribimos por WhatsApp para confirmarla o cambiarla, y desde tu cuenta de paciente también puedes cancelarla."],
    ["¿Dónde veo mis citas y mi odontograma?", "En «Mi cuenta de paciente», con tu DNI y el código de 6 dígitos que te da el consultorio en tu primera visita."],
  ];
  const qa: [string, string][] = [...own.map((q): [string, string] => [q.question, q.answer]), ...general.filter(([q]) => !own.some((o) => o.question === q || (q === PAY_Q && o.keywords.some((k) => /pag|yape|plin/i.test(k)))))];
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="preguntas" className={cx(SECTION, "bg-paper")} aria-labelledby="faq-titulo">
      <div className={cx(WRAP, "grid grid-cols-1 gap-10 lg:grid-cols-12")}>
        <Reveal className="lg:col-span-4">
          <h2 id="faq-titulo" className={H2}>Preguntas frecuentes</h2>
          <p className="mt-3 text-[17px] text-ink-soft">¿Otra duda? Escríbenos y te respondemos el mismo día.</p>
        </Reveal>
        <ul className="lg:col-span-8 divide-y divide-line border-y border-line">
          {qa.map(([q, a], i) => {
            const on = open === i;
            return (
              <li key={q}>
                <button aria-expanded={on} onClick={() => setOpen(on ? null : i)} className="flex w-full items-center justify-between gap-6 py-5 text-left">
                  <span className="font-display text-[19px] font-bold leading-snug">{q}</span>
                  <motion.span aria-hidden animate={{ rotate: on ? 45 : 0 }} transition={{ duration: 0.2 }} className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-enamel text-[20px] leading-none">+</motion.span>
                </button>
                <AnimatePresence initial={false}>
                  {on && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.28, ease: EASE }} className="overflow-hidden">
                      <p className="pb-5 pr-12 text-[17px] text-ink-soft">{a}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

// ---------- ¿Tienes una duda?: se abre WhatsApp con el mensaje listo ----------

function Ask({ clinic, services, hasBot }: { clinic: Clinic; services: Service[]; hasBot: boolean }) {
  const [f, setF] = useState({ name: "", service: "", question: "" });
  const text = questionMessage(f);
  const field = "h-12 w-full rounded-xl bg-white/12 px-4 text-[16px] placeholder:text-white/70 outline-none focus:bg-white/20";
  return (
    <section id="pregunta" className={cx(SHEET, "bg-shell px-3 sm:px-8 pt-16 pb-24 lg:pt-24 lg:pb-36")}>
      <Reveal className={WRAP}>
        <form
          className="grid gap-8 rounded-3xl bg-carbon p-7 text-white md:grid-cols-2 md:p-12"
          onSubmit={(e) => {
            e.preventDefault();
            window.open(waLink(clinic.whatsappClinic, text), "_blank", "noreferrer");
          }}
        >
          <div className="flex flex-col">
            <h2 className="text-[clamp(2rem,3.2vw,2.8rem)] font-extrabold leading-[1.05]">¿Tienes una duda?</h2>
            <p className="mt-4 text-[17px] text-white/85 max-w-[34ch]">Escríbela aquí y se abre tu WhatsApp con el mensaje listo para el consultorio.</p>
            {hasBot && (
              <button type="button" onClick={openAssistant} className="mt-auto pt-6 text-left text-[16px] font-semibold underline underline-offset-4">
                O pregúntale ahora al asistente
              </button>
            )}
          </div>
          <div className="flex flex-col gap-2.5">
            <label className="sr-only" htmlFor="q-name">Tu nombre</label>
            <input id="q-name" placeholder="Tu nombre" autoComplete="name" maxLength={MAX.personName} value={f.name} onChange={(e) => setF({ ...f, name: keep.name(e.target.value) })} className={field} />
            <label className="sr-only" htmlFor="q-service">Tratamiento</label>
            <select id="q-service" value={f.service} onChange={(e) => setF({ ...f, service: e.target.value })} className={field}>
              <option value="" className="text-ink">¿Sobre qué tratamiento?</option>
              {services.map((s) => <option key={s.id} className="text-ink">{s.name}</option>)}
            </select>
            <label className="sr-only" htmlFor="q-text">Tu pregunta</label>
            <textarea id="q-text" required placeholder="Tu pregunta" maxLength={MAX.question} value={f.question} onChange={(e) => setF({ ...f, question: keep.text(e.target.value) })} className={cx(field, "h-auto min-h-28 py-3")} />
            <button className="mt-1 inline-flex min-h-13 items-center justify-center gap-2 rounded-xl bg-white font-semibold text-ink hover:bg-enamel active:scale-[0.99] transition py-2 leading-tight text-center"><WaIcon /> Enviar por WhatsApp</button>
          </div>
        </form>
      </Reveal>
    </section>
  );
}

// ---------- Pie ----------

const YEAR = new Date().getFullYear();
const footLink = "hover:text-gold text-left";

function Footer({ clinic, canBook, onBook }: { clinic: Clinic; canBook: boolean; onBook: () => void }) {
  const socials = socialLinks(clinic);
  return (
    <footer className={cx(SHEET, "bg-ink text-white px-5 sm:px-8 pt-16 pb-8")}>
      <div className={cx(WRAP, "grid grid-cols-1 gap-10 lg:grid-cols-12")}>
        <div className="lg:col-span-4">
          <a href="#inicio" className="inline-flex items-center gap-3" aria-label={`${clinic.name}, volver arriba`}>
            {/* El mismo logo de arriba: el subido por el consultorio o, si no hay, el generado. */}
            <ClinicLogo clinic={clinic} size={40} showName={false} invert />
            <span className="font-display text-[21px] font-extrabold leading-tight">{clinic.name}</span>
          </a>
          <p className="mt-4 max-w-[32ch] text-[16px] leading-relaxed text-white/75">Consultorio dental{clinic.district.trim() ? ` en ${clinic.district.trim()}` : ""}.</p>
          {socials.length > 0 && (
            <ul className="mt-5 flex gap-2.5" aria-label="Redes sociales">
              {socials.map((s) => (
                <li key={s.network}>
                  <a href={s.url} target="_blank" rel="noopener noreferrer" aria-label={`${s.label} de ${clinic.name}`} className="grid size-11 place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/20">
                    <SocialIcon network={s.network} />
                  </a>
                </li>
              ))}
            </ul>
          )}
          {canBook && (
            <button onClick={onBook} className="mt-6 min-h-12 px-5 rounded-xl bg-white text-ink font-semibold hover:bg-carbon-soft active:scale-95 transition py-2 leading-tight text-center">
              Reservar cita
            </button>
          )}
        </div>
        <nav aria-label="Pie de página" className="lg:col-span-7 lg:col-start-6 grid grid-cols-2 sm:grid-cols-3 gap-8 text-[16px]">
          <div>
            <h2 className="text-[14px] font-semibold text-white/55">Consultorio</h2>
            <ul className="mt-3 space-y-2.5">
              <li><a href="#servicios" className={footLink}>Servicios y precios</a></li>
              <li><a href="#como-funciona" className={footLink}>Cómo funciona</a></li>
              <li><a href="#preguntas" className={footLink}>Preguntas frecuentes</a></li>
              <li><a href="#pregunta" className={footLink}>Hacer una pregunta</a></li>
            </ul>
          </div>
          <div>
            <h2 className="text-[14px] font-semibold text-white/55">Pacientes</h2>
            <ul className="mt-3 space-y-2.5">
              <li><a href={`/paciente?c=${clinic.slug}`} className={footLink}>Mi cuenta de paciente</a></li>
              {photosOf(clinic).length > 0 && <li><a href="#fotos" className={footLink}>Fotos del consultorio</a></li>}
              <li><a href="#como-llegar" className={footLink}>{clinicAddress(clinic) ? "Ubicación y horario" : "Horario de atención"}</a></li>
              <li><a href="/ingresar" className={footLink}>Ingreso del equipo</a></li>
            </ul>
          </div>
          <div className="col-span-2 sm:col-span-1">
            {clinicAddress(clinic) && (
              <>
                <h2 className="text-[14px] font-semibold text-white/55">Dirección</h2>
                <address className="mt-3 not-italic leading-relaxed">
                  {clinic.address.trim() || clinic.district}
                  {clinic.address.trim() && clinic.district.trim() && <><br />{clinic.district}</>}
                </address>
              </>
            )}
            {clinic.yapeNumber.trim() && <p className="mt-3 text-white/75">Yape y Plin: {clinic.yapeNumber}</p>}
          </div>
        </nav>
      </div>
      <div className={cx(WRAP, "mt-14 pt-6 border-t border-white/10 flex flex-wrap justify-between gap-3 text-[14px] text-white/55")}>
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
    <div className={cx(WRAP, "mt-3")}>
      <p className="max-w-[70ch] text-[13px] leading-relaxed text-white/50">Fotos: {credits.join(" · ")}.</p>
    </div>
  );
}

// Cómo se paga el adelanto en este consultorio, para la respuesta de las preguntas frecuentes.
function depositHow(clinic: Clinic) {
  const yape = clinic.yapeNumber.trim();
  const bank = hasBank(clinic);
  if (yape && bank) return `por Yape o Plin al ${yape}, o por transferencia (los datos de la cuenta salen al reservar),`;
  if (bank) return "por transferencia (los datos de la cuenta salen al reservar)";
  return `por Yape o Plin al ${yape}`;
}
