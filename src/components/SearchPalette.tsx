"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { cx } from "./ui";

// Buscador rápido (como el ⌘K de Linear o Stripe): encuentra servicios, secciones y accesos
// sin recorrer la página. Se abre con «/», con Ctrl+K o desde el botón de la barra.
export type SearchItem = { id: string; group: string; label: string; hint?: string; keywords?: string; run: () => void };

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export function useSearchShortcut(open: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
      if ((e.key === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        open();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
}

export function SearchButton({ onClick, label = "Buscar", className, dark }: { onClick: () => void; label?: string; className?: string; dark?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={cx(
        "group inline-flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-[15px] transition-colors py-2 leading-tight text-center",
        dark ? "bg-white/10 text-white/85 hover:bg-white/15" : "border border-line bg-paper text-ink-soft hover:border-ink/25 hover:text-ink",
        className,
      )}
    >
      <SearchIcon />
      <span className="hidden xl:inline">{label}</span>
      <kbd className={cx("hidden xl:inline rounded-md px-1.5 text-[12px] font-semibold", dark ? "bg-white/10" : "bg-enamel")}>/</kbd>
    </button>
  );
}

export function SearchIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

export function SearchPalette({ open, onClose, items, placeholder = "¿Qué buscas?", empty = "No encontramos eso. Prueba con otra palabra." }: { open: boolean; onClose: () => void; items: SearchItem[]; placeholder?: string; empty?: string }) {
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);

  const results = useMemo(() => {
    const words = norm(q).split(/\s+/).filter(Boolean);
    if (!words.length) return items;
    return items.filter((it) => {
      const hay = norm(`${it.label} ${it.hint ?? ""} ${it.keywords ?? ""} ${it.group}`);
      return words.every((w) => hay.includes(w));
    });
  }, [q, items]);

  useEffect(() => {
    if (!open) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const t = setTimeout(() => input.current?.focus(), 30);
    return () => {
      clearTimeout(t);
      document.body.style.overflow = overflow;
    };
  }, [open]);

  const close = () => {
    setQ("");
    setActive(0);
    onClose();
  };
  const run = (it: SearchItem | undefined) => {
    if (!it) return;
    close();
    // Deja cerrar el diálogo antes de desplazar o abrir otra cosa.
    setTimeout(it.run, 60);
  };
  const move = (d: number) => {
    const n = results.length;
    if (!n) return;
    const next = (active + d + n) % n;
    setActive(next);
    list.current?.querySelector<HTMLElement>(`[data-i="${next}"]`)?.scrollIntoView({ block: "nearest" });
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] flex items-start justify-center bg-ink/45 px-3 pt-[10vh] backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} onMouseDown={close}>
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Buscar"
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 520, damping: 36 }}
            className="w-full max-w-[600px] overflow-hidden rounded-2xl bg-paper shadow-[var(--shadow-lift)]"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-line px-4">
              <span className="text-ink-soft"><SearchIcon size={20} /></span>
              <input
                ref={input}
                value={q}
                maxLength={80}
                onChange={(e) => {
                  setQ(e.target.value);
                  setActive(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    move(1);
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    move(-1);
                  } else if (e.key === "Enter") {
                    e.preventDefault();
                    run(results[active]);
                  } else if (e.key === "Escape") close();
                }}
                placeholder={placeholder}
                aria-label={placeholder}
                aria-controls="buscador-resultados"
                aria-activedescendant={results[active] ? `res-${results[active].id}` : undefined}
                className="h-14 min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-ink-soft/70"
              />
              <button type="button" onClick={close} className="rounded-lg px-2 py-1 text-[13px] font-semibold text-ink-soft hover:bg-enamel">Esc</button>
            </div>
            <ul ref={list} id="buscador-resultados" role="listbox" className="max-h-[min(420px,60vh)] overflow-y-auto p-2">
              {results.map((it, i) => {
                const head = it.group !== results[i - 1]?.group ? it.group : null;
                return (
                  <li key={it.id} role="presentation">
                    {head && <p className="px-3 pb-1 pt-3 text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-soft">{head}</p>}
                    <button
                      type="button"
                      id={`res-${it.id}`}
                      role="option"
                      aria-selected={i === active}
                      data-i={i}
                      onMouseMove={() => setActive(i)}
                      onClick={() => run(it)}
                      className={cx("flex w-full items-center justify-between gap-4 rounded-xl px-3 py-2.5 text-left transition-colors", i === active ? "bg-carbon-soft" : "hover:bg-enamel")}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{it.label}</span>
                        {it.hint && <span className="block truncate text-[14px] text-ink-soft">{it.hint}</span>}
                      </span>
                      {i === active && <span aria-hidden className="shrink-0 text-carbon">↵</span>}
                    </button>
                  </li>
                );
              })}
              {!results.length && <li className="px-3 py-6 text-center text-ink-soft">{empty}</li>}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
