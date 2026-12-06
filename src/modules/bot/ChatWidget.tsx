"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { data } from "@/core/data";
import type { Clinic } from "@/core/types";
import { cx } from "@/components/ui";
import { ClinicLogo } from "@/components/ClinicLogo";
import { botTurn, type BotAction, type BotContext, type BotInput, type BotOption, type BotState } from "./engine";

import { DEMO_CODE, showDemoHints } from "@/core/demo";

export function webBotContext(clinic: Clinic): BotContext {
  return {
    clinic,
    channel: "web",
    services: () => data.list("services", { clinicId: clinic.id }),
    promotions: () => data.list("promotions", { clinicId: clinic.id }),
    faqs: () => data.list("faqs", { clinicId: clinic.id }),
    dentists: () => data.list("dentists", { clinicId: clinic.id }),
    portal: (dni, code) => data.portal(clinic.slug, dni, code),
    codeHint: showDemoHints() ? `(en la demo es ${DEMO_CODE})` : "",
    ai: async (question, knowledge) => {
      const r = await fetch("/api/bot/ai", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question, knowledge }) });
      const j = (await r.json()) as { answer: string | null };
      return j.answer;
    },
  };
}

type Msg = { id: number; from: "bot" | "user"; text: string; actions?: BotAction[] };

export function ChatWidget({ clinic, onBooking }: { clinic: Clinic; onBooking: () => void }) {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [options, setOptions] = useState<BotOption[]>([]);
  const [state, setState] = useState<BotState>({ stage: "menu" });
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const ctx = useMemo(() => webBotContext(clinic), [clinic]);
  const listRef = useRef<HTMLDivElement>(null);
  const nextId = useRef(1);

  async function send(input: BotInput, echo?: string) {
    if (echo) setMsgs((m) => [...m, { id: nextId.current++, from: "user", text: echo }]);
    setTyping(true);
    const { state: s, reply } = await botTurn(ctx, state, input);
    await new Promise((r) => setTimeout(r, 350));
    setTyping(false);
    setState(s);
    setOptions(reply.options);
    setMsgs((m) => [
      ...m,
      ...reply.messages.map((t, i) => ({ id: nextId.current++, from: "bot" as const, text: t, actions: i === reply.messages.length - 1 ? reply.actions : undefined })),
    ]);
  }

  useEffect(() => {
    if (open && msgs.length === 0) send({ kind: "start" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs, typing, options]);

  // Botón flotante solo en pantallas grandes y después de la portada (no tapa horarios ni titulares).
  // En el celular el asistente se abre desde sus enlaces de la página.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.innerWidth >= 1024 && window.scrollY > window.innerHeight * 0.6);
    const onOpen = () => setOpen(true);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("abrir-asistente", onOpen);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("abrir-asistente", onOpen);
    };
  }, []);

  // Solo se escribe cuando el asistente pide el DNI o el código. Lo demás se elige de la lista:
  // escribir libremente terminaba muchas veces en «no te entendí».
  const secret = state.stage === "ask_dni" || state.stage === "ask_code";

  return (
    <>
      <AnimatePresence>
        {(scrolled || open) && (
          <motion.button
            key="fab"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setOpen((o) => !o)}
            className="fixed bottom-[88px] lg:bottom-5 right-4 lg:right-5 z-40 h-15 rounded-full bg-ink text-white pl-4 pr-5 flex items-center gap-2.5 shadow-xl hover:bg-ink-2"
            aria-expanded={open}
            aria-controls="chat-panel"
          >
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M12 3c-3.6 0-6 2.2-6 5.4 0 2 .7 3.3 1.3 5 .7 2 .8 5.6 2.2 5.6 1.2 0 1.3-3.3 2.5-3.3s1.3 3.3 2.5 3.3c1.4 0 1.5-3.6 2.2-5.6.6-1.7 1.3-3 1.3-5C18 5.2 15.6 3 12 3Z" fill="white" />
            </svg>
            <span className="font-semibold">{open ? "Cerrar" : "¿Dudas? Escríbenos"}</span>
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {open && (
          <motion.section
            id="chat-panel"
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 420, damping: 34 }}
            className="fixed z-40 bottom-[160px] lg:bottom-24 right-3 left-3 sm:left-auto sm:right-5 sm:w-[380px] h-[min(600px,72vh)] bg-paper rounded-3xl shadow-2xl border border-line flex flex-col overflow-hidden"
            aria-label={`Asistente de ${clinic.name}`}
          >
            <header className="px-5 py-4 bg-ink text-white">
              <ClinicLogo clinic={clinic} size={32} invert />
              <p className="mt-1 text-sm text-white/70">Asistente automático · responde al instante</p>
            </header>
            <div ref={listRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-2.5" aria-live="polite">
              {msgs.map((m) => (
                <motion.div key={m.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={cx("flex flex-col", m.from === "user" ? "items-end" : "items-start")}>
                  <p className={cx("max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-[15.5px]", m.from === "user" ? "bg-carbon text-white rounded-br-md" : "bg-enamel border border-line rounded-bl-md")}>{m.text}</p>
                  {m.actions?.map((a, i) =>
                    a.type === "booking" ? (
                      <button key={i} onClick={onBooking} className="mt-1.5 rounded-xl bg-carbon text-white px-4 min-h-10 font-semibold py-2 leading-tight text-center">
                        Abrir reserva
                      </button>
                    ) : (
                      <a key={i} href={a.url} target={a.url.startsWith("http") ? "_blank" : undefined} rel="noreferrer" className="mt-1.5 rounded-xl border border-carbon text-carbon px-4 min-h-10 font-semibold inline-flex items-center py-2 leading-tight text-center">
                        {a.label}
                      </a>
                    ),
                  )}
                </motion.div>
              ))}
              {typing && <p className="text-sm text-ink-soft pl-1">Escribiendo…</p>}
              {!typing && options.length > 0 && (
                <ul className="space-y-1.5 pt-1" aria-label="Opciones">
                  {options.map((o) => (
                    <li key={o.id}>
                      <button
                        onClick={() => send({ kind: "option", id: o.id }, o.label)}
                        className="group flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-line bg-paper px-4 py-2 text-left text-[15px] font-semibold hover:border-carbon hover:text-carbon"
                      >
                        <span>{o.label}</span>
                        <span aria-hidden className="text-ink-soft group-hover:text-carbon">›</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {secret && (
            <div className="border-t border-line p-3">
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!text.trim()) return;
                  const t = text;
                  setText("");
                  send({ kind: "text", text: t }, secret ? t.replace(/\d(?=\d{2})/g, "•") : t);
                }}
              >
                <input
                  value={text}
                  onChange={(e) => setText(e.target.value.replace(/\D/g, ""))}
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder={state.stage === "ask_dni" ? "Tu DNI (8 dígitos)" : "Código de 6 dígitos"}
                  maxLength={state.stage === "ask_dni" ? 8 : 6}
                  autoFocus
                  className="flex-1 h-11 rounded-xl border border-line px-3 outline-none focus:border-carbon"
                  aria-label={state.stage === "ask_dni" ? "Tu DNI" : "Tu código de paciente"}
                />
                <button className="min-h-11 px-4 rounded-xl bg-carbon text-white font-semibold py-2 leading-tight text-center">Enviar</button>
              </form>
            </div>
            )}
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
}
