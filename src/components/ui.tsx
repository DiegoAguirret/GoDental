"use client";

import { Suspense, cloneElement, isValidElement, use, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { browser } from "react-dom";
import type { AppointmentStatus } from "@/core/types";
import { KIND_PROPS, keep, type InputKind } from "@/core/validate";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
export { cx };

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" | "soft"; size?: "md" | "lg" | "sm" };
export function Button({ variant = "primary", size = "md", className, ...p }: BtnProps) {
  return (
    <button
      {...p}
      className={cx(
        "inline-flex items-center justify-center gap-2 text-center leading-tight font-semibold transition-[background-color,transform] active:translate-y-px disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer",
        size === "lg" && "min-h-13 px-6 py-2 rounded-xl text-lg",
        size === "md" && "min-h-11 px-4 py-2 rounded-xl",
        size === "sm" && "min-h-9 px-3 py-1.5 rounded-xl text-sm",
        variant === "primary" && "bg-carbon text-white hover:bg-carbon-deep",
        variant === "soft" && "bg-carbon-soft text-carbon hover:bg-[#d6ddfb]",
        variant === "ghost" && "bg-transparent text-ink hover:bg-ink/5 border border-line",
        variant === "danger" && "bg-caries-soft text-caries hover:bg-[#fbd5d5]",
        className,
      )}
    />
  );
}

export function LinkButton({ href, children, className, variant = "primary" }: { href: string; children: ReactNode; className?: string; variant?: "primary" | "ghost" | "whatsapp" }) {
  return (
    <a
      href={href}
      target={href.startsWith("http") ? "_blank" : undefined}
      rel="noreferrer"
      className={cx(
        "inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-xl font-semibold transition-colors active:translate-y-px py-2 leading-tight text-center",
        variant === "primary" && "bg-carbon text-white hover:bg-carbon-deep",
        variant === "ghost" && "border border-line hover:bg-ink/5",
        variant === "whatsapp" && "bg-wa text-white hover:bg-wa-deep",
        className,
      )}
    >
      {children}
    </a>
  );
}

// Con error, el campo se marca en rojo y como inválido para los lectores de pantalla (aria-invalid).
export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string | null; children: ReactNode }) {
  const field = error && isValidElement<{ "aria-invalid"?: boolean }>(children) ? cloneElement(children, { "aria-invalid": true }) : children;
  return (
    <label className="block">
      <span className="block text-sm font-semibold mb-1.5">{label}</span>
      {field}
      {error ? <span className="block text-sm font-semibold text-caries mt-1" role="alert">{error}</span> : hint && <span className="block text-sm text-ink-soft mt-1">{hint}</span>}
    </label>
  );
}

export const inputCls = "w-full h-12 rounded-xl border border-line bg-paper px-3.5 text-[17px] focus:border-carbon outline-none aria-[invalid=true]:border-caries";

// Tipos que no se filtran: el navegador ya los controla (fecha, hora, archivo…) o no se tocan (contraseña).
const RAW_TYPES = new Set(["password", "date", "time", "datetime-local", "file", "checkbox", "radio", "number", "range", "color", "hidden"]);

// `kind` dice qué acepta el campo (core/validate): al escribir se descarta lo demás, y pone el teclado del celular
// y el largo máximo adecuados. Sin `kind`, un campo de texto acepta una línea sin caracteres de control.
export function Input({ kind, onChange, ...p }: InputHTMLAttributes<HTMLInputElement> & { kind?: InputKind }) {
  const k: InputKind | null = kind ?? (p.type === "email" ? "email" : RAW_TYPES.has(p.type ?? "text") ? null : "line");
  return (
    <input
      {...(k ? KIND_PROPS[k] : {})}
      {...p}
      onChange={(e) => {
        if (k) {
          const v = keep[k](e.target.value);
          if (v !== e.target.value) e.target.value = v;
        }
        onChange?.(e);
      }}
      className={cx(inputCls, p.className)}
    />
  );
}
export function Textarea({ onChange, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...p}
      onChange={(e) => {
        const v = keep.text(e.target.value);
        if (v !== e.target.value) e.target.value = v;
        onChange?.(e);
      }}
      className={cx(inputCls, "h-auto min-h-24 py-3", p.className)}
    />
  );
}

// Cuántos caracteres quedan, para los textos largos.
export function Counter({ value, max }: { value: string; max: number }) {
  const left = max - value.length;
  return <span className={cx("block text-right text-sm mt-1 tabular-nums", left <= 20 ? "text-wait font-semibold" : "text-ink-soft")} aria-live="polite">{value.length} / {max}</span>;
}

const STATUS: Record<AppointmentStatus, { label: string; cls: string }> = {
  por_verificar: { label: "Adelanto por verificar", cls: "bg-wait-soft text-wait" },
  reservada: { label: "Reservada", cls: "bg-carbon-soft text-carbon" },
  confirmada: { label: "Confirmada", cls: "bg-ok-soft text-ok" },
  atendida: { label: "Atendida", cls: "bg-ink/8 text-ink" },
  no_vino: { label: "No vino", cls: "bg-caries-soft text-caries" },
  cancelada: { label: "Cancelada", cls: "bg-ink/5 text-ink-soft line-through" },
};
// Las mismas palabras de la etiqueta, para textos y descargas.
export const statusLabel = (s: AppointmentStatus) => STATUS[s].label;
export function StatusPill({ status }: { status: AppointmentStatus }) {
  const s = STATUS[status];
  return <span className={cx("inline-block rounded-full px-2.5 py-0.5 text-sm font-semibold whitespace-nowrap", s.cls)}>{s.label}</span>;
}

// Encabezado de cada pantalla del panel: título y resumen a la izquierda, acciones a la derecha.
export function PageHeader({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h1 className="text-4xl font-bold">{title}</h1>
        {sub && <p className="mt-1.5 max-w-[70ch] text-ink-soft">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

// Una sección de ajustes: qué es y para qué sirve a la izquierda, los campos a la derecha.
export function SettingsSection({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <section className="grid gap-x-10 gap-y-4 border-t border-line py-8 first:border-t-0 first:pt-0 lg:grid-cols-[240px_minmax(0,1fr)]">
      <div>
        <h2 className="text-lg font-bold">{title}</h2>
        {description && <p className="mt-1 text-[15px] leading-relaxed text-ink-soft">{description}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export function ProBadge() {
  return <span className="rounded-full bg-sand px-2 py-0.5 text-xs font-bold text-sand-deep">Pro</span>;
}

function BrowserGate({ children }: { children: ReactNode }) {
  use(browser("Los datos de la demo se guardan en este navegador."));
  return <>{children}</>;
}

// Las pantallas leen datos del navegador (demo): se renderizan solo en el cliente.
export function ClientOnly({ children, fallback }: { children: ReactNode; fallback?: ReactNode }) {
  return (
    <Suspense fallback={fallback ?? <div className="p-10 text-ink-soft">Cargando…</div>}>
      <BrowserGate>{children}</BrowserGate>
    </Suspense>
  );
}
