"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { AnimatePresence, MotionConfig, motion, useInView } from "motion/react";
import { GoDentalLogo } from "@/components/Brand";
import { MolarMark, type ToothMark } from "@/components/teeth";
import { cx } from "@/components/ui";
import { soles, waLink } from "@/core/format";
import { useReducedMotion } from "@/core/useReducedMotion";
import { budgetFromChart, budgetTotal } from "@/modules/clinical/budget";
import { Arch3D, toChart } from "@/modules/site/three/Arch3D";

// ---------- Datos de la página ----------

const SALES = (process.env.NEXT_PUBLIC_SALES_WHATSAPP ?? "").replace(/\D/g, "");
const EXAMPLE = "/c/cuspide";
const salesLink = (text: string) => (SALES ? waLink(SALES, text) : EXAMPLE);
const ASK = salesLink("Hola 👋 Tengo un consultorio dental y quiero conocer *GoDental* para mi equipo.");
const ASK_LABEL = SALES ? "Quiero GoDental" : "Ver un ejemplo";

// Capítulos: cada sección es un campo de un color; la barra superior toma el color del capítulo que tiene debajo.
const CHAPTERS = {
  paper: { bg: "#f8fafc", fg: "#0e1a2e", action: "bg-carbon text-white" },
  blue: { bg: "#2442d4", fg: "#ffffff", action: "bg-white text-ink" },
  night: { bg: "#0a1430", fg: "#ffffff", action: "bg-white text-ink" },
  gum: { bg: "#efe7da", fg: "#0e1a2e", action: "bg-carbon text-white" },
} as const;
type Chapter = keyof typeof CHAPTERS;

const EASE = [0.2, 0.7, 0.2, 1] as const;

// Entrada de cada parte al aparecer en pantalla. "now": entra al cargar (para la portada).
function Reveal({ children, i = 0, className, now }: { children: ReactNode; i?: number; className?: string; now?: boolean }) {
  const show = { opacity: 1, y: 0 };
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 24 }} animate={now ? show : undefined} whileInView={now ? undefined : show} viewport={{ once: true, margin: "0px 0px -8% 0px" }} transition={{ duration: 0.6, delay: (now ? 0.35 : 0) + i * 0.08, ease: EASE }}>
      {children}
    </motion.div>
  );
}

function Action({ href, children, className, tone = "carbon" }: { href: string; children: ReactNode; className?: string; tone?: "carbon" | "white" }) {
  const external = href.startsWith("http");
  return (
    <motion.a
      href={href}
      target={external ? "_blank" : undefined}
      rel={external ? "noreferrer" : undefined}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.96 }}
      className={cx("inline-flex min-h-14 items-center justify-center px-7 py-3 text-center text-[17px] font-semibold leading-tight transition-colors", tone === "carbon" ? "bg-carbon text-white hover:bg-carbon-deep" : "bg-white text-ink hover:bg-carbon-soft", className)}
    >
      {children}
    </motion.a>
  );
}

// ---------- Barra superior ----------

function Header({ chapter }: { chapter: Chapter }) {
  const c = CHAPTERS[chapter];
  return (
    <header className="fixed inset-x-0 top-0 z-40" style={{ background: c.bg, color: c.fg }}>
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-2 px-4 sm:gap-4 sm:px-8">
        <a href="#inicio" aria-label="GoDental, inicio">
          <GoDentalLogo size={30} invert={c.fg === "#ffffff"} />
        </a>
        <nav aria-label="Principal" className="flex items-center gap-1 sm:gap-2 text-[16px] font-semibold">
          <a href="#funciones" className="hidden md:block px-3 py-2 opacity-85 hover:opacity-100">Funciones</a>
          <a href="#precio" className="hidden md:block px-3 py-2 opacity-85 hover:opacity-100">Precio</a>
          <a href="#preguntas" className="hidden md:block px-3 py-2 opacity-85 hover:opacity-100">Preguntas</a>
          <LoginMenu />
          <a href={ASK} target={SALES ? "_blank" : undefined} rel="noreferrer" className={cx("inline-flex min-h-11 items-center whitespace-nowrap px-3 sm:ml-1 sm:px-5 active:scale-95 py-2 leading-tight text-center", c.action)}>
            <span className="sm:hidden">{SALES ? "WhatsApp" : "Ejemplo"}</span>
            <span className="hidden sm:inline">{ASK_LABEL}</span>
          </a>
        </nav>
      </div>
    </header>
  );
}

// «Ingresar» abre las dos puertas: el panel del consultorio y la cuenta del paciente.
function LoginMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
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
  }, [open, close]);
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" className="inline-flex items-center gap-1 px-2 sm:px-3 py-2 opacity-85 hover:opacity-100">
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
            className="absolute right-0 top-[calc(100%+10px)] z-50 w-72 origin-top-right rounded-2xl border border-line bg-paper p-2 text-ink shadow-[var(--shadow-lift)]"
          >
            <a role="menuitem" href="/ingresar" className="block rounded-xl px-4 py-3 hover:bg-enamel">
              <b className="block text-[16px]">Panel del consultorio</b>
              <span className="text-[14px] font-normal text-ink-soft">Dentistas y asistentes</span>
            </a>
            <a role="menuitem" href="/paciente" className="block rounded-xl px-4 py-3 hover:bg-enamel">
              <b className="block text-[16px]">Cuenta de paciente</b>
              <span className="text-[14px] font-normal text-ink-soft">Busca tu consultorio y mira tus citas</span>
            </a>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ---------- 1. Portada: el titular y el modelo que arma el presupuesto ----------

// Precios de ejemplo (los de Cúspide Dental). En el panel salen de la lista de precios de cada consultorio.
const DEMO_PRICES = [
  { name: "Curación con resina", price: 100, priceFrom: true },
  { name: "Extracción simple", price: 120, priceFrom: true },
];
const HERO_MARKS: Record<string, ToothMark> = { "16": "restauracion", "26": "restauracion", "36": "restauracion", "46": "restauracion", "45": "caries", "24": "caries" };

function Hero() {
  return (
    // Texto y modelo comparten el ancho centrado de la página: el modelo va en una tarjeta, no hasta el borde.
    <section id="inicio" data-chapter="paper" className="bg-enamel px-5 sm:px-8">
      <div className="mx-auto grid w-full max-w-[1376px] grid-cols-1 items-center gap-10 pt-28 pb-12 lg:min-h-[100svh] lg:grid-cols-12 lg:gap-12 lg:py-24">
        <div className="lg:col-span-6 flex flex-col justify-center">
          <Reveal now>
            <h1 className="font-display font-extrabold text-ink leading-[0.9] tracking-[-0.045em] text-[clamp(46px,12vw,140px)] lg:text-[clamp(56px,5.6vw,104px)]">
              Tu consultorio,
              <br />
              en línea.
            </h1>
          </Reveal>
          <Reveal now i={1}>
            <p className="mt-8 max-w-[44ch] text-[17px] lg:text-[20px] leading-snug">
              GoDental es la página web, la agenda y la historia clínica de tu consultorio dental. Tus pacientes ven tus precios, reservan y yapean el adelanto; tú lo ves todo en un panel.
            </p>
          </Reveal>
          <Reveal now i={2} className="mt-10">
            <div className="flex flex-col sm:flex-row sm:items-center gap-x-7 gap-y-4">
              {SALES && (
                <Action href={ASK}>
                  <span className="sm:hidden">Quiero GoDental</span>
                  <span className="hidden sm:inline">Quiero GoDental para mi consultorio</span>
                </Action>
              )}
              <a href={EXAMPLE} className={cx("group inline-flex items-center justify-center gap-2 font-semibold", SALES ? "text-carbon hover:text-carbon-deep" : "h-14 px-7 bg-carbon text-white hover:bg-carbon-deep transition-colors")}>
                Ver cómo la ven tus pacientes
                <span aria-hidden className="transition-transform group-hover:translate-x-1">→</span>
              </a>
            </div>
            <p className="mt-4 text-[15px] text-ink-soft">Gratis · Sin tarjeta · Sin contrato</p>
          </Reveal>
        </div>
        <HeroModel />
      </div>
    </section>
  );
}

// El odontograma de la portada: cada caries que marcas entra al presupuesto con su precio.
function HeroModel() {
  const [marks, setMarks] = useState(HERO_MARKS);
  const lines = budgetFromChart(toChart(marks), DEMO_PRICES);
  const total = budgetTotal(lines);
  const done = Object.values(marks).filter((m) => m === "restauracion").length;
  const shown = lines.slice(0, 3);
  return (
    <div className="lg:col-span-6 bg-night rounded-[28px] flex flex-col p-5 sm:p-8 lg:h-[min(760px,calc(100svh-192px))]">
      <Arch3D
        view="mordida"
        controls={false}
        className="h-[320px] sm:h-[380px] lg:h-auto lg:flex-1 lg:min-h-0"
        marks={marks}
        onMarks={setMarks}
        caption="Toca un diente: un toque es caries, dos es tratada."
        aside={false}
      />
      <div data-ui className="mt-4 bg-paper text-ink rounded-xl p-4 sm:p-5 text-[15px]" aria-live="polite">
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-display text-[17px] font-bold">Presupuesto de Rosa</p>
          <p className="text-ink-soft tabular-nums">{done} {done === 1 ? "pieza tratada" : "piezas tratadas"}</p>
        </div>
        <ul className="mt-2 h-[108px] overflow-hidden divide-y divide-line">
          <AnimatePresence initial={false} mode="popLayout">
            {shown.map((l) => (
              <motion.li key={l.tooth} layout initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.25 }} className="flex items-baseline justify-between gap-3 py-1.5">
                <span className="truncate"><b>Pieza {l.tooth}</b> · {l.treatment}</span>
                <span className="tabular-nums whitespace-nowrap">{l.from && <span className="text-ink-soft">desde </span>}{soles(l.price)}</span>
              </motion.li>
            ))}
          </AnimatePresence>
          {lines.length === 0 && <li className="py-1.5 text-ink-soft">Toca un diente para marcar una caries: entra aquí con su precio.</li>}
        </ul>
        <div className="mt-1 flex items-baseline justify-between gap-3 border-t-2 border-ink pt-2">
          <span className="font-semibold">Total aproximado{lines.length > 3 && <span className="font-normal text-ink-soft"> · {lines.length} piezas</span>}</span>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={total} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }} className="font-display text-[26px] font-extrabold tabular-nums leading-none">
              {soles(total)}
            </motion.span>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

// ---------- 2. Escribe el nombre de tu consultorio ----------

const slugify = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const EXAMPLES = ["Dental Norte", "Consultorio Dra. Quispe", "Sonríe Comas"];
const useHost = () => useSyncExternalStore(() => () => {}, () => window.location.host, () => "");

function TryName() {
  const [name, setName] = useState("Sonrisa Feliz");
  const input = useRef<HTMLInputElement>(null);
  const host = useHost();
  const shown = name.trim() || "Tu consultorio";
  const slug = slugify(shown) || "tu-consultorio";

  return (
    <section data-chapter="paper" className="bg-enamel px-5 sm:px-8 py-[clamp(80px,9vw,128px)]" aria-labelledby="pruebalo">
      <div className="mx-auto max-w-[1376px]">
        <Reveal>
          <h2 id="pruebalo" className="max-w-[22ch] text-[clamp(26px,2.6vw,40px)] font-bold leading-[1.1]">Pruébalo con tu consultorio.</h2>
        </Reveal>
        <div data-ui className="mt-8 flex items-baseline">
          <label htmlFor="nombre-consultorio" className="sr-only">Nombre de tu consultorio</label>
          <input
            id="nombre-consultorio"
            ref={input}
            value={name}
            maxLength={40}
            onChange={(e) => setName(e.target.value.replace(/[\u0000-\u001F\u007F]/g, ""))}
            spellCheck={false}
            autoComplete="off"
            className="peer min-w-0 flex-1 bg-transparent font-display font-extrabold tracking-[-0.045em] leading-none text-[clamp(42px,8vw,132px)] text-ink outline-none placeholder:text-ink/25 caret-carbon"
            placeholder="Tu consultorio"
          />
        </div>

        <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-end">
          <motion.div data-ui layout className="lg:col-span-6 max-w-[560px] bg-paper p-5 sm:p-6 rounded-xl border border-line" aria-live="polite">
            <div className="flex items-center gap-3">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={slug} initial={{ scale: 0.6, rotate: -12, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }} transition={{ type: "spring", stiffness: 420, damping: 22 }}>
                  <MolarMark seed={slug} size={52} />
                </motion.span>
              </AnimatePresence>
              <div className="min-w-0">
                <p className="truncate font-display text-[24px] font-extrabold leading-tight">{shown}</p>
                <p className="truncate text-[15px] text-ink-soft">{host || "tu-sitio"}/c/<b className="text-carbon">{slug}</b></p>
              </div>
            </div>
            <ul className="mt-5 divide-y divide-line border-y border-line text-[17px]">{/* taste-skill-ignore: fragmento de interfaz */}
              {[["Consulta y diagnóstico", "S/ 50"], ["Limpieza dental", "S/ 120"], ["Curación con resina", "desde S/ 100"]].map(([s, p]) => (
                <li key={s} className="flex items-center justify-between gap-4 py-2.5">
                  <span>{s}</span>
                  <b className="tabular-nums whitespace-nowrap">{p}</b>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-[15px] text-ink-soft">Libre hoy:</span>
              {["16:00", "16:30", "18:00"].map((t, i) => (
                <span key={t} className={cx("rounded-xl px-3 py-1.5 text-[15px] font-semibold tabular-nums", i === 1 ? "bg-carbon text-white" : "bg-carbon-soft text-carbon")}>{t}</span>
              ))}
            </div>
          </motion.div>
          <div className="lg:col-span-5 lg:col-start-8">
            <p className="text-[20px] leading-snug max-w-[36ch]">Cada consultorio recibe su propio logo y su dirección web. Si ya tienes logo, lo subes y listo.</p>
            <div className="mt-6 flex flex-wrap gap-2">
              {EXAMPLES.map((ex) => (
                <motion.button
                  key={ex}
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  onClick={() => {
                    setName(ex);
                    input.current?.focus();
                  }}
                  className={cx("min-h-11 px-4 py-2 rounded-xl text-center text-[16px] font-semibold leading-tight transition-colors", name === ex ? "bg-ink text-white" : "bg-[#e9edf5] hover:bg-[#dde3f0]")}
                >
                  {ex}
                </motion.button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ---------- 3. El recorrido del paciente, con las pantallas del producto ----------

// Marcos: el celular del paciente y el panel del consultorio, con su barra lateral real.
function Phone({ children }: { children: ReactNode }) {
  return (
    <div data-ui className="w-[272px] shrink-0 rounded-[30px] bg-ink p-2.5">
      <div className="h-[500px] overflow-hidden rounded-[22px] bg-paper text-ink text-[14px]">{children}</div>
    </div>
  );
}

// El mismo menú del panel de verdad (src/modules/panel/PanelShell.tsx), visto por el dentista a cargo.
const PANEL_NAV = ["Agenda", "Adelantos", "Pacientes", "Seguimiento", "Reportes", "Configuración"];

function PanelFrame({ active, pending, children }: { active: string; pending: number; children: ReactNode }) {
  return (
    <div data-ui className="w-full max-w-[780px] overflow-hidden rounded-xl bg-enamel text-ink text-[14px] sm:grid sm:grid-cols-[164px_1fr] sm:h-[500px]">
      <aside className="bg-ink text-white p-3 sm:p-4 flex sm:flex-col items-center sm:items-stretch gap-3">
        <span className="flex items-center gap-2 font-display font-bold text-[15px]">
          <MolarMark seed="cuspide" size={26} /> <span className="hidden sm:inline">Cúspide Dental</span>
        </span>
        <span className="hidden sm:block -mt-2 text-[12px] text-white/60">Dentista a cargo</span>
        <ul className="flex sm:flex-col gap-1 overflow-hidden">
          {PANEL_NAV.map((n) => (
            <li key={n} className={cx("flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 font-semibold whitespace-nowrap", n === active ? "bg-white text-ink" : "text-white/75", n !== active && "hidden sm:flex")}>
              {n}
              {n === "Adelantos" && pending > 0 && <span className="rounded-full bg-caries px-1.5 text-[11px] text-white">{pending}</span>}
            </li>
          ))}
        </ul>
      </aside>
      <div className="min-w-0 p-4 sm:p-6 overflow-hidden">{children}</div>
    </div>
  );
}

function Bubble({ from, children }: { from: "them" | "me"; children: ReactNode }) {
  return <p className={cx("w-fit max-w-[88%] rounded-xl px-3 py-2 leading-snug", from === "me" ? "ml-auto bg-carbon text-white" : "bg-paper text-ink")}>{children}</p>;
}

function ScreenPage() {
  return (
    <div className="flex items-end justify-center gap-6">
      <Phone>
        <div className="p-4">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 font-display font-bold"><MolarMark seed="cuspide" size={28} /> Cúspide Dental</span>
            <span className="rounded-full bg-ink px-3 py-1 text-[12px] font-semibold text-white">Ingresar</span>
          </div>
          <p className="mt-5 font-display text-[30px] font-extrabold leading-[0.98] tracking-[-0.03em]">Tu sonrisa, en manos expertas</p>
          <p className="mt-2 text-ink-soft">Consultorio dental en San Martín de Porres. Hoy atendemos de 09:00 a 19:00.</p>
          <p className="mt-4 font-bold">Horarios libres para consulta</p>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {["16:00", "16:30", "18:00"].map((t, i) => (
              <span key={t} className={cx("rounded-xl py-1.5 text-center font-display font-bold", i === 1 ? "bg-ink text-white" : "bg-enamel")}>{t}</span>
            ))}
          </div>
          <p className="mt-4 font-bold">Servicios y precios</p>
          <ul className="mt-1 divide-y divide-line">
            {[["Consulta y diagnóstico", "S/ 50"], ["Limpieza dental", "S/ 120"], ["Curación con resina", "desde S/ 100"], ["Endodoncia", "desde S/ 450"]].map(([n, p]) => (
              <li key={n} className="flex justify-between gap-2 py-1.5"><span>{n}</span><b className="whitespace-nowrap tabular-nums">{p}</b></li>
            ))}
          </ul>
          <span className="mt-4 grid min-h-10 place-items-center rounded-xl bg-carbon px-2 py-2 text-center font-semibold leading-tight text-white">Reservar cita</span>
        </div>
      </Phone>
      <div className="hidden xl:flex w-[230px] flex-col gap-2 pb-10 text-[14px]">
        <p className="text-[13px] font-semibold text-ink/70">Asistente de la página, 23:40</p>
        <Bubble from="me">¿Cuánto cuesta una limpieza?</Bubble>
        <Bubble from="them">La limpieza dental cuesta S/ 120 (precio referencial). ¿Te separo una hora?</Bubble>
      </div>
    </div>
  );
}

function ScreenDeposits() {
  const [ok, setOk] = useState(false);
  return (
    <PanelFrame active="Adelantos" pending={ok ? 1 : 2}>
      <p className="font-display text-[22px] font-bold">Adelantos por verificar</p>
      <div className="mt-4 rounded-xl bg-paper p-4 grid grid-cols-[76px_1fr] gap-4">
        <div className="h-[132px] rounded-xl bg-enamel p-2 text-center text-[10px]" aria-hidden>
          <span className="mx-auto mt-3 block h-6 w-6 rounded-full bg-ok" />
          <p className="mt-2 font-semibold">Pago enviado</p>
          <p className="font-display text-[15px] font-bold">S/ 135</p>
          <p className="mt-1 text-ink-soft">Op. 0482</p>
        </div>
        <div className="min-w-0">
          <p className="font-display text-[24px] font-bold leading-tight">S/ 135 <span className="text-[14px] font-normal text-ink-soft">por Yape</span></p>
          <p>Operación <b>0482</b> · Rosa Mendoza</p>
          <p className="text-ink-soft">Endodoncia · jueves, 16:30</p>
          {ok ? (
            <p className="mt-3 inline-block rounded-full bg-ok-soft px-3 py-1 font-semibold text-ok">Cita confirmada</p>
          ) : (
            <>
              <p className="mt-1 text-[13px] font-semibold text-wait">El horario se libera en 38 min si no lo apruebas</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => setOk(true)} className="min-h-9 rounded-xl bg-carbon px-3 font-semibold text-white hover:bg-carbon-deep py-2 leading-tight text-center">Pago recibido: confirmar cita</button>
                <span className="hidden sm:grid min-h-9 place-items-center rounded-xl bg-caries-soft px-3 py-1.5 text-center font-semibold leading-tight text-caries">No llegó</span>
              </div>
            </>
          )}
        </div>
      </div>
      <div className="mt-3 rounded-xl bg-paper p-4 opacity-70">
        <p className="font-display text-[20px] font-bold">S/ 20 <span className="text-[14px] font-normal text-ink-soft">por Plin</span></p>
        <p>Operación <b>7715</b> · Luis Quispe · Consulta y diagnóstico</p>
      </div>
    </PanelFrame>
  );
}

const ROSA: Record<string, ToothMark> = { "16": "restauracion", "26": "restauracion", "14": "caries", "24": "caries" };

function ScreenChart() {
  const lines = budgetFromChart(toChart(ROSA), DEMO_PRICES);
  return (
    <PanelFrame active="Pacientes" pending={2}>
      <p className="text-ink-soft">‹ Pacientes</p>
      <p className="font-display text-[24px] font-bold leading-tight">Rosa Mendoza</p>
      <p className="text-ink-soft">DNI 45678912 · 34 años · 3 atenciones</p>
      <p className="mt-2 rounded-xl bg-caries-soft px-3 py-1.5 font-semibold text-caries">Alergia: penicilina</p>
      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-[1fr_220px]">
        <div className="rounded-xl bg-paper p-2">
          <Arch3D view="superior" tone="light" controls={false} interactive={false} className="h-[220px]" initialMarks={ROSA} caption="Arcada superior" />
        </div>
        <div className="rounded-xl bg-paper p-3">
          <p className="font-bold">Presupuesto</p>
          <ul className="mt-1 divide-y divide-line">
            {lines.map((l) => (
              <li key={l.tooth} className="flex justify-between gap-2 py-1.5"><span>Pieza {l.tooth}</span><span className="tabular-nums">desde {soles(l.price)}</span></li>
            ))}
          </ul>
          <p className="mt-1 flex justify-between border-t-2 border-ink pt-1.5 font-bold"><span>Total</span><span className="tabular-nums">{soles(budgetTotal(lines))}</span></p>
          <span className="mt-3 grid min-h-9 place-items-center rounded-xl bg-wa px-2 py-1.5 text-center font-semibold leading-tight text-white">Enviar por WhatsApp</span>
        </div>
      </div>
    </PanelFrame>
  );
}

function ScreenReturn() {
  return (
    <div className="flex items-end justify-center gap-6">
      <div className="hidden xl:flex w-[240px] flex-col gap-2 pb-10 text-[14px]">
        <p className="text-[13px] font-semibold text-ink/70">WhatsApp del consultorio, un día antes</p>
        <Bubble from="them">Hola Rosa, te recordamos tu cita de Control mañana a las 16:30 en Cúspide Dental. Responde SÍ para confirmar.</Bubble>
        <Bubble from="me">SÍ</Bubble>
      </div>
      <Phone>
        <div className="p-4">
          <span className="flex items-center gap-2 font-display font-bold"><MolarMark seed="cuspide" size={28} /> Mi cuenta</span>
          <p className="mt-5 font-display text-[28px] font-extrabold leading-none">Hola, Rosa</p>
          <p className="mt-5 font-bold">Próximas citas</p>
          <div className="mt-2 rounded-xl bg-enamel p-3">
            <p className="font-display text-[18px] font-bold">Jueves, 16:30</p>
            <p>Control · Cúspide Dental</p>
            <span className="mt-2 inline-block rounded-full bg-ok-soft px-2.5 py-0.5 text-[13px] font-semibold text-ok">Confirmada</span>
          </div>
          <p className="mt-5 font-bold">Mi odontograma</p>
          <p className="mt-1"><b className="text-caries">2 por tratar</b> · <b className="text-carbon">2 tratadas</b></p>
          <p className="mt-5 font-bold">Mis atenciones</p>
          <ul className="mt-1 divide-y divide-line">
            <li className="py-1.5">Curación pieza 16 <span className="text-ink-soft">· 3 oct.</span></li>
            <li className="py-1.5">Limpieza dental <span className="text-ink-soft">· 12 jun.</span></li>
          </ul>
        </div>
      </Phone>
    </div>
  );
}

const JOURNEY: { step: string; who: "paciente" | "dentista"; body: string; screen: () => ReactNode }[] = [
  { step: "Te encuentra", who: "paciente", body: "Tu página muestra cada tratamiento con su precio, tus horarios libres y el mapa. El asistente responde las dudas a cualquier hora.", screen: () => <ScreenPage /> },
  { step: "Reserva y separa", who: "dentista", body: "Elige su hora, paga el adelanto por Yape, Plin o transferencia y sube la captura. Tú revisas que llegó y la cita queda separada. El dinero va directo a tu cuenta.", screen: () => <ScreenDeposits /> },
  { step: "Lo atiendes", who: "dentista", body: "Su historia, sus alergias y su odontograma, a la mano. Marcas las caries y el presupuesto se arma con tus precios, listo para mandarlo por WhatsApp.", screen: () => <ScreenChart /> },
  { step: "Vuelve", who: "paciente", body: "Le recuerdas su cita con un toque. Con su DNI y su código, ve sus citas, su odontograma y lo que se hizo en cada visita.", screen: () => <ScreenReturn /> },
];
const WHO = { paciente: { tag: "Lo ve tu paciente", stage: "bg-sand" }, dentista: { tag: "Lo ves tú", stage: "bg-carbon" } };
const AUTO_MS = 8000;

function Journey() {
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(true);
  const box = useRef<HTMLElement>(null);
  const seen = useInView(box, { amount: 0.4 });
  const reduce = useReducedMotion();
  const playing = auto && seen && !reduce;

  // Avanza solo mientras se ve y nadie eligió un paso.
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => setActive((i) => (i + 1) % JOURNEY.length), AUTO_MS);
    return () => clearTimeout(t);
  }, [playing, active]);

  const pick = (i: number) => {
    setAuto(false);
    setActive(i);
  };
  const cur = JOURNEY[active];

  return (
    <section ref={box} id="funciones" data-chapter="night" className="bg-night text-[#e9edfb] px-5 sm:px-8 py-[clamp(88px,9vw,140px)]" aria-labelledby="funciones-titulo">
      <div className="mx-auto max-w-[1376px]">
        <Reveal className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
          <h2 id="funciones-titulo" className="lg:col-span-7 text-[clamp(40px,5vw,80px)] font-extrabold leading-[1] tracking-[-0.04em] max-w-[15ch]">Del primer clic a su próxima cita.</h2>
          <p className="lg:col-span-4 lg:col-start-9 text-[17px] leading-[1.6] max-w-[40ch]">Así se ve GoDental en cada paso: lo que ve tu paciente y lo que ves tú en el panel.</p>
        </Reveal>

        <div className="mt-14 lg:mt-20 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
          <ol className="lg:col-span-4 grid grid-cols-2 lg:grid-cols-1 gap-2 content-start" role="tablist" aria-label="Pasos del recorrido">
            {JOURNEY.map((j, i) => {
              const on = i === active;
              return (
                <li key={j.step}>
                  <button type="button" role="tab" aria-selected={on} aria-controls="recorrido-pantalla" onClick={() => pick(i)} className={cx("relative w-full overflow-hidden text-left rounded-xl p-4 lg:p-6 transition-colors", on ? "bg-white/10" : "hover:bg-white/5")}>
                    <span className={cx("block text-[19px] lg:text-[clamp(22px,2vw,28px)] font-bold leading-tight transition-opacity", on ? "opacity-100" : "opacity-60")}>{j.step}</span>
                    <span className="hidden lg:block mt-1 text-[15px] text-white/60">{WHO[j.who].tag}</span>
                    <AnimatePresence initial={false}>
                      {on && (
                        <motion.span key="body" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.35, ease: EASE }} className="hidden lg:block overflow-hidden">
                          <span className="block pt-3 text-[17px] leading-[1.6] max-w-[38ch] text-[#e9edfb]">{j.body}</span>
                        </motion.span>
                      )}
                    </AnimatePresence>
                    {on && playing && <motion.span key={`bar-${active}`} aria-hidden className="absolute left-0 bottom-0 h-[2px] w-full origin-left bg-gold" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: AUTO_MS / 1000, ease: "linear" }} />}
                  </button>
                </li>
              );
            })}
          </ol>

          <div className="lg:col-span-8 min-w-0">
            <p className="lg:hidden mb-4 text-[17px] leading-[1.6]"><b className="text-white">{WHO[cur.who].tag}.</b> {cur.body}</p>
            <div id="recorrido-pantalla" role="tabpanel" aria-label={cur.step} className={cx("relative overflow-hidden rounded-xl px-4 py-8 sm:p-10 lg:h-[620px] flex items-center justify-center transition-colors duration-500", WHO[cur.who].stage)}>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={active} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }} transition={{ duration: 0.4, ease: EASE }} className="w-full min-w-0 flex justify-center">
                  {cur.screen()}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ---------- 3b. Confianza: lo que es cierto, dicho en corto ----------

const TRUST = [
  { title: "Cada consultorio ve solo lo suyo.", body: "Tus pacientes y sus historias no se mezclan con los de otro consultorio. Tu asistente ve la agenda, pero no cambia precios ni configuración." },
  { title: "El dinero no pasa por nosotros.", body: "El adelanto llega directo a tu Yape, Plin o cuenta del banco. GoDental solo te muestra la captura para que confirmes que llegó." },
  { title: "Nada que instalar.", body: "Se abre en el navegador del celular o de la computadora, sin descargar aplicaciones." },
];

function Trust() {
  return (
    <section data-chapter="paper" className="bg-enamel px-5 sm:px-8 py-[clamp(88px,9vw,140px)]" aria-labelledby="confianza">
      <div className="mx-auto max-w-[1376px]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
          <Reveal className="lg:col-span-7">
            <h2 id="confianza" className="text-[clamp(40px,5vw,80px)] font-extrabold leading-[1] tracking-[-0.04em] max-w-[13ch]">Hecho con dentistas.</h2>
          </Reveal>
          <Reveal i={1} className="lg:col-span-4 lg:col-start-9">
            <p className="text-[17px] leading-[1.6] max-w-[42ch]">Lo diseñamos junto a tres dentistas de dos consultorios en Perú, con su forma de trabajar: adelantos por Yape, dudas por WhatsApp y pacientes que quieren saber el precio antes de ir.</p>
          </Reveal>
        </div>
        <div className="mt-16 grid md:grid-cols-3 gap-1.5">
          {TRUST.map((t, i) => (
            <Reveal key={t.title} i={i} className={cx("p-6 lg:p-8 min-h-[240px] flex flex-col justify-between", ["bg-ink text-white", "bg-carbon text-white", "bg-sand text-ink"][i])}>
              <h3 className="text-[clamp(24px,2.2vw,32px)] font-bold leading-[1.1] tracking-[-0.02em] max-w-[16ch]">{t.title}</h3>
              <p className="mt-8 text-[17px] leading-[1.55] max-w-[36ch]">{t.body}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

// ---------- 4. Cómo empiezas: la barra de progreso, en grande ----------

const STAGES = [
  { time: "5 minutos", what: "Te creamos la cuenta y tu dirección web.", grow: 1, cls: "bg-gold text-ink" },
  { time: "Una tarde", what: "Cargas tus precios, tu horario y tu logo.", grow: 2.6, cls: "bg-[#8fa2ec] text-ink" },
  { time: "Un mensaje", what: "Compartes tu enlace por WhatsApp y en tus redes.", grow: 1.2, cls: "bg-carbon text-white" },
  { time: "Todos los días", what: "Te llegan reservas con adelanto. Tú atiendes.", grow: 5, cls: "bg-ink text-white" },
];

function HowItStarts() {
  return (
    <section data-chapter="paper" className="bg-enamel px-5 sm:px-8 py-[clamp(80px,9vw,128px)]" aria-labelledby="empezar">
      <div className="mx-auto max-w-[1376px]">
        <Reveal>
          <h2 id="empezar" className="text-[clamp(44px,6.4vw,104px)] font-extrabold leading-[0.95] tracking-[-0.045em]">Listo en una tarde.</h2>
        </Reveal>
        <div data-ui className="mt-16 flex flex-col lg:flex-row gap-1.5 lg:h-[24vh] lg:min-h-[180px]">
          {STAGES.map((s, i) => (
            <motion.div
              key={s.time}
              initial={{ opacity: 0, scaleX: 0.6 }}
              whileInView={{ opacity: 1, scaleX: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.7, delay: i * 0.12, ease: EASE }}
              style={{ flexGrow: s.grow }}
              className={cx("origin-left basis-0 min-h-[96px] lg:min-w-[13%] p-5 flex flex-col justify-between", s.cls)}
            >
              <p className="font-display text-[clamp(22px,2vw,30px)] font-bold leading-tight">{s.time}</p>
              <p className="lg:hidden text-[16px] max-w-[30ch]">{s.what}</p>
            </motion.div>
          ))}
        </div>
        <ol className="hidden lg:flex gap-1.5 mt-4">
          {STAGES.map((s) => (
            <li key={s.time} style={{ flexGrow: s.grow }} className="basis-0 min-w-[13%] pr-4 text-[17px] leading-snug max-w-none">
              <span className="block max-w-[24ch]">{s.what}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

// ---------- 5. Precio: el plan es una frase, y lo que incluye a la vista ----------

const INCLUDED = [
  "Tu página con precios, horario y mapa",
  "Reservas en línea con adelanto por Yape, Plin o transferencia",
  "Agenda con recordatorio por WhatsApp en un toque",
  "Seguimiento de pacientes: controles, faltas, cumpleaños y saldos",
  "Historia clínica con odontograma y presupuesto",
  "Presupuesto y constancia de pago con tu logo",
  "Reporte del mes: cobros, atenciones y faltas",
  "Asistente que responde en tu página",
  "Cuenta para cada paciente",
  "Accesos para tu equipo",
];

function Price() {
  return (
    <section id="precio" data-chapter="gum" className="bg-sand px-5 sm:px-8 py-[clamp(120px,12vw,180px)]" aria-labelledby="precio-titulo">
      <div className="mx-auto max-w-[1376px] w-full">
        <Reveal>
          <h2 id="precio-titulo" className="text-[clamp(46px,8.5vw,136px)] font-extrabold leading-[0.95] tracking-[-0.045em]">
            <span className="inline-block bg-carbon px-[0.15em] text-white">Gratis</span> durante el lanzamiento.
          </h2>
        </Reveal>
        <div className="mt-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-end">
          <Reveal i={1} className="lg:col-span-7">
            <h3 className="text-[20px] font-bold">Todo esto, incluido:</h3>
            <ul className="mt-4 grid sm:grid-cols-2 gap-x-10 gap-y-3 text-[17px] leading-snug">
              {INCLUDED.map((it) => (
                <li key={it} className="flex gap-3">
                  <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden className="mt-0.5 shrink-0"><path d="M4 10.5l4 4 8-9" fill="none" stroke="#2442d4" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  {it}
                </li>
              ))}
            </ul>
          </Reveal>
          {/* Tarjeta: botón a todo el ancho y el texto alineado con él (antes el botón y el texto quedaban corridos). */}
          <Reveal i={2} className="lg:col-start-9 lg:col-span-4 lg:self-center w-full">
            <div className="rounded-2xl bg-paper p-6 sm:p-8">
              <p className="font-display text-[32px] font-extrabold leading-none">S/ 0 <span className="text-[17px] font-semibold text-ink-soft">durante el lanzamiento</span></p>
              <Action href={ASK} className="mt-5 w-full">{SALES ? "Quiero mi consultorio en línea" : "Ver una página de ejemplo"}</Action>
              <p className="mt-4 text-[15px] font-semibold">Sin tarjeta y sin contrato.</p>
              <p className="mt-1 text-[15px] text-ink-soft">Si más adelante hay planes de pago, te avisamos antes y tú decides si sigues. ¿Varias sedes? Te armamos un plan a medida.</p>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

// ---------- 6. Preguntas: acordeón, una abierta a la vez ----------

const FAQ = [
  ["¿Necesito saber de computadoras?", "No. Si usas WhatsApp, puedes usar GoDental. Todo funciona desde el celular, con botones grandes y palabras de todos los días."],
  ["¿Qué necesito para empezar?", "Tu lista de precios, tu horario y, si tienes, tu logo. Con eso tu página queda lista en una tarde."],
  ["¿Quién ve la historia clínica de mis pacientes?", "Solo tú y las personas que invites a tu consultorio. Cada paciente ve únicamente lo suyo, con su DNI y un código de seis dígitos que le da tu consultorio."],
  ["¿Puedo poner mi logo, mis precios y mi horario?", "Sí, y los cambias cuando quieras desde Configuración. Lo que guardas se ve al instante en tu página, en el asistente y en los presupuestos."],
  ["¿Y si tengo una asistente?", "La invitas con su correo. Ella maneja la agenda, los pacientes y los adelantos; los precios y la configuración quedan solo para ti."],
  ["¿Cómo se muestran mis precios?", "Tú eliges para cada tratamiento: un monto, «desde» un monto o «Precio a consultar». La página aclara que son precios referenciales por el total y que el costo final se confirma tras evaluar al paciente, para no prometer lo que depende de cada caso."],
  ["¿Puedo llevarme mis datos?", "Sí, son tuyos. En Configuración → Tus datos descargas tus pacientes, citas y atenciones en Excel cuando quieras, para guardarlos o llevarlos a otro programa."],
  ["¿Están seguros los datos de mis pacientes?", "Cada consultorio está separado: nadie de otro consultorio ve a tus pacientes, y en el tuyo solo entran las personas que invitas, cada una con su permiso. Todo viaja cifrado. Y puedes descargar una copia en Excel cuando quieras."],
  ["¿Cuánto cuesta GoDental?", "Durante el lanzamiento es gratis, sin tarjeta y sin contrato. Si más adelante hay planes de pago, te avisamos antes y tú decides si sigues."],
];

function Questions() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="preguntas" data-chapter="paper" className="bg-enamel px-5 sm:px-8 py-[clamp(80px,9vw,128px)]" aria-labelledby="preguntas-titulo">
      <div className="mx-auto max-w-[1376px] grid grid-cols-1 gap-10 lg:grid-cols-12">
        <Reveal className="lg:col-span-4">
          <h2 id="preguntas-titulo" className="text-[clamp(36px,4vw,64px)] font-extrabold leading-[1] tracking-[-0.04em]">Preguntas de dentistas</h2>
          <p className="mt-4 text-[17px] text-ink-soft max-w-[32ch]">¿Otra duda? {SALES ? "Escríbenos por WhatsApp." : "Mira el consultorio de ejemplo."}</p>
        </Reveal>
        <ul className="lg:col-span-8 divide-y divide-line border-y border-line">
          {FAQ.map(([q, a], i) => {
            const on = open === i;
            return (
              <li key={q}>
                <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : i)} className="flex w-full items-center justify-between gap-6 py-6 text-left">
                  <span className="text-[clamp(20px,1.8vw,26px)] font-display font-bold leading-[1.2] tracking-[-0.02em]">{q}</span>
                  <motion.span aria-hidden animate={{ rotate: on ? 45 : 0 }} transition={{ duration: 0.2 }} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-paper text-[22px] leading-none">+</motion.span>
                </button>
                <AnimatePresence initial={false}>
                  {on && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.28, ease: EASE }} className="overflow-hidden">
                      <p className="pb-6 pr-12 text-[17px] leading-[1.6] max-w-[60ch]">{a}</p>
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

// ---------- 7. Cierre en azul y pie en negro: dos bandas que no se confunden ----------

function Close() {
  return (
    <section data-chapter="blue" className="bg-carbon text-white px-5 sm:px-8 py-[clamp(88px,9vw,140px)]" aria-labelledby="cierre">
      <div className="mx-auto max-w-[1376px] w-full">
        <Reveal>
          <h2 id="cierre" className="text-[clamp(42px,10vw,160px)] font-extrabold leading-[0.9] tracking-[-0.05em] max-w-[12ch]">Abierto, aunque cierres.</h2>
        </Reveal>
      </div>
      <div className="mx-auto max-w-[1376px] w-full mt-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
        <Reveal className="lg:col-span-5">
          <p className="text-[20px] leading-snug max-w-[36ch]">Tus pacientes ven tus precios y reservan a cualquier hora. Tú confirmas cuando abres.</p>
        </Reveal>
        <Reveal i={1} className="lg:col-start-10 lg:col-span-3 lg:justify-self-end w-full lg:w-auto">
          <Action href={ASK} tone="white" className="w-full lg:w-auto">{ASK_LABEL}</Action>
        </Reveal>
      </div>
    </section>
  );
}

// Pie estándar: marca y qué es, columnas de enlaces, y la línea final con el año.
const YEAR = new Date().getFullYear();
const FOOT: { title: string; links: { label: string; href: string; external?: boolean }[] }[] = [
  {
    title: "Producto",
    links: [
      { label: "Funciones", href: "#funciones" },
      { label: "Precio", href: "#precio" },
      { label: "Preguntas", href: "#preguntas" },
      { label: "Consultorio de ejemplo", href: EXAMPLE },
    ],
  },
  {
    title: "Ingresar",
    links: [
      { label: "Panel del consultorio", href: "/ingresar" },
      { label: "Cuenta del paciente", href: "/paciente" },
    ],
  },
  ...(SALES ? [{ title: "Contacto", links: [{ label: "WhatsApp", href: ASK, external: true }] }] : []),
];

function Footer() {
  return (
    <footer data-chapter="night" className="bg-ink text-white px-5 sm:px-8 pt-16 pb-8">
      <div className="mx-auto max-w-[1376px] grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <a href="#inicio" aria-label="GoDental, volver arriba">
            <GoDentalLogo size={30} invert />
          </a>
          <p className="mt-4 max-w-[34ch] text-[16px] leading-relaxed text-white/80">La página web, la agenda y la historia clínica de tu consultorio dental.</p>
        </div>
        <nav aria-label="Pie de página" className="lg:col-span-7 lg:col-start-6 grid grid-cols-2 sm:grid-cols-3 gap-8">
          {FOOT.map((col) => (
            <div key={col.title}>
              <h2 className="text-[15px] font-semibold text-white/60">{col.title}</h2>
              <ul className="mt-3 space-y-2.5 text-[16px]">
                {col.links.map((l) => (
                  <li key={l.label}>
                    <a href={l.href} target={l.external ? "_blank" : undefined} rel={l.external ? "noreferrer" : undefined} className="hover:text-gold">
                      {l.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="mx-auto max-w-[1376px] mt-14 pt-6 border-t border-white/10 flex flex-wrap justify-between gap-3 text-[14px] text-white/60">
        <p suppressHydrationWarning>© {YEAR} GoDental · Hecho en Perú</p>
        <p>Cúspide Dental es un consultorio de ejemplo.</p>
      </div>
    </footer>
  );
}

// ---------- Página ----------

export function Landing() {
  const [chapter, setChapter] = useState<Chapter>("paper");
  const root = useRef<HTMLDivElement>(null);

  // La barra toma el color del capítulo que pasa por debajo de ella (no recolorea la página).
  useEffect(() => {
    const els = Array.from(root.current?.querySelectorAll<HTMLElement>("[data-chapter]") ?? []);
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setChapter((e.target as HTMLElement).dataset.chapter as Chapter);
      },
      { rootMargin: "-32px 0px -99% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <MotionConfig reducedMotion="user">
    <div ref={root} className="flex-1 bg-enamel">
      <Header chapter={chapter} />
      <main>
        <Hero />
        <TryName />
        <Journey />
        <Trust />
        <HowItStarts />
        <Price />
        <Questions />
        <Close />
      </main>
      <Footer />
    </div>
    </MotionConfig>
  );
}
