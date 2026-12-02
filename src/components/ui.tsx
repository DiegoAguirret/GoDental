"use client";

import { Suspense, use, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { browser } from "react-dom";
import type { AppointmentStatus } from "@/core/types";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
export { cx };

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" | "soft"; size?: "md" | "lg" | "sm" };
export function Button({ variant = "primary", size = "md", className, ...p }: BtnProps) {
  return (
    <button
      {...p}
      className={cx(
        "inline-flex items-center justify-center gap-2 font-semibold transition-[background-color,transform] active:translate-y-px disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer",
        size === "lg" && "h-13 px-6 rounded-[4px] text-lg",
        size === "md" && "h-11 px-4 rounded-[4px]",
        size === "sm" && "h-9 px-3 rounded-[4px] text-sm",
        variant === "primary" && "bg-carbon text-white hover:bg-[#1b35b3]",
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
        "inline-flex items-center justify-center gap-2 h-11 px-4 rounded-[4px] font-semibold transition-colors active:translate-y-px",
        variant === "primary" && "bg-carbon text-white hover:bg-[#1b35b3]",
        variant === "ghost" && "border border-line hover:bg-ink/5",
        variant === "whatsapp" && "bg-[#1f9d55] text-white hover:bg-[#188247]",
        className,
      )}
    >
      {children}
    </a>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="block text-sm font-semibold mb-1.5">{label}</span>
      {children}
      {hint && <span className="block text-sm text-ink-soft mt-1">{hint}</span>}
    </label>
  );
}

export const inputCls = "w-full h-12 rounded-[4px] border border-line bg-paper px-3.5 text-[17px] focus:border-carbon outline-none";

export function Input(p: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cx(inputCls, p.className)} />;
}
export function Textarea(p: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...p} className={cx(inputCls, "h-auto min-h-24 py-3", p.className)} />;
}

const STATUS: Record<AppointmentStatus, { label: string; cls: string }> = {
  por_verificar: { label: "Adelanto por verificar", cls: "bg-wait-soft text-wait" },
  reservada: { label: "Reservada", cls: "bg-carbon-soft text-carbon" },
  confirmada: { label: "Confirmada", cls: "bg-ok-soft text-ok" },
  atendida: { label: "Atendida", cls: "bg-ink/8 text-ink" },
  no_vino: { label: "No vino", cls: "bg-caries-soft text-caries" },
  cancelada: { label: "Cancelada", cls: "bg-ink/5 text-ink-soft line-through" },
};
export function StatusPill({ status }: { status: AppointmentStatus }) {
  const s = STATUS[status];
  return <span className={cx("inline-block rounded-full px-2.5 py-0.5 text-sm font-semibold whitespace-nowrap", s.cls)}>{s.label}</span>;
}

export function ProBadge() {
  return <span className="rounded-full bg-gum px-2 py-0.5 text-xs font-bold text-gum-deep">Pro</span>;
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
