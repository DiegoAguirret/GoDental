"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { data, useLive } from "@/core/data";
import { canManage } from "@/core/data/adapter";
import type { Clinic } from "@/core/types";
import { cx } from "@/components/ui";
import { ClinicLogo } from "@/components/ClinicLogo";
import { Splash, useAccess } from "./AuthGate";

const ClinicCtx = createContext<Clinic | null>(null);
export const usePanelClinic = () => {
  const c = useContext(ClinicCtx);
  if (!c) throw new Error("usePanelClinic fuera del panel");
  return c;
};

export const PANEL_CLINIC_KEY = "panel-clinic";

// Cada opción declara quién la ve. El asistente no ve Configuración (ni la base de datos lo deja cambiarla).
const NAV: { href: string; label: string; adminOnly?: boolean }[] = [
  { href: "/panel", label: "Agenda" },
  { href: "/panel/adelantos", label: "Adelantos" },
  { href: "/panel/pacientes", label: "Pacientes" },
  { href: "/panel/seguimiento", label: "Seguimiento" },
  { href: "/panel/reportes", label: "Reportes", adminOnly: true },
  { href: "/panel/configuracion", label: "Configuración", adminOnly: true },
];

const ROLE_LABEL = { admin: "Dentista a cargo", staff: "Asistente" } as const;

export function PanelShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const access = useAccess();
  // ?c=slug: el consultorio que eligió quien te trajo aquí (Administración, el ingreso). Manda sobre el
  // último que se vio, porque el panel puede seguir montado de una visita anterior con otro consultorio.
  const asked = useSearchParams().get("c");
  const [slug, setSlug] = useState(() => asked ?? localStorage.getItem(PANEL_CLINIC_KEY));
  const [lastAsked, setLastAsked] = useState(asked);
  if (asked !== lastAsked) {
    setLastAsked(asked);
    if (asked) setSlug(asked);
  }
  useEffect(() => {
    if (asked) localStorage.setItem(PANEL_CLINIC_KEY, asked);
  }, [asked]);
  const clinics = useLive(async () => (await data.list("clinics")).filter((c) => !access || access.superadmin || access.clinicIds.includes(c.id)), [access]);
  const clinic = clinics?.find((c) => c.slug === slug) ?? clinics?.[0];
  const pending = useLive(async () => (clinic ? (await data.list("deposits", { clinicId: clinic.id, status: "pendiente" })).length : 0), [clinic?.id]);

  if (!clinics) return <Splash />;
  if (!clinic) return <p className="p-10 text-[18px]">Todavía no hay consultorios. Créalos desde la <Link className="font-semibold text-carbon" href="/admin">administración</Link>.</p>;

  const manage = canManage(access, clinic.id);
  const role = access?.superadmin && !access.roles[clinic.id] ? "Administrador GoDental" : ROLE_LABEL[access?.roles[clinic.id] ?? "staff"];
  const nav = NAV.filter((n) => !n.adminOnly || manage);
  const pick = (s: string) => {
    localStorage.setItem(PANEL_CLINIC_KEY, s);
    setSlug(s);
    router.replace(`${pathname}?c=${encodeURIComponent(s)}`);
  };
  async function signOut() {
    await data.signOut();
    router.replace("/ingresar");
  }

  return (
    <ClinicCtx.Provider value={clinic}>
      <div className="flex-1 flex flex-col md:flex-row">
        <aside className="md:w-64 md:h-svh bg-ink text-white md:sticky md:top-0 flex flex-col print:hidden">
          <div className="px-5 pt-5 pb-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <ClinicLogo clinic={clinic} size={36} invert className="text-lg" />
              <p className="mt-1.5 text-sm text-white/60">{role}</p>
            </div>
            <button onClick={signOut} className="md:hidden shrink-0 min-h-9 px-3 rounded-full bg-white/10 text-sm font-semibold py-2 leading-tight text-center">Salir</button>
          </div>
          {clinics.length > 1 && (
            <label className="block px-5 pb-4 text-sm">
              <span className="text-white/55">Consultorio</span>
              <select value={clinic.slug} onChange={(e) => pick(e.target.value)} className="mt-1 w-full h-10 rounded-xl bg-white/10 px-2">
                {clinics.map((c) => (
                  <option key={c.id} value={c.slug} className="text-ink">{c.name}</option>
                ))}
              </select>
            </label>
          )}
          <nav className="flex md:flex-col gap-1 px-3 pb-3 overflow-x-auto" aria-label="Secciones del panel">
            {nav.map((n) => {
              const active = n.href === "/panel" ? pathname === "/panel" : pathname.startsWith(n.href);
              return (
                <Link key={n.href} href={n.href} aria-current={active ? "page" : undefined} className={cx("shrink-0 rounded-xl px-3 py-2.5 font-semibold flex items-center justify-between gap-2 transition-colors", active ? "bg-white text-ink" : "text-white/80 hover:bg-white/10")}>
                  {n.label}
                  {n.href === "/panel/adelantos" && !!pending && <span className="rounded-full bg-caries text-white text-xs px-2 py-0.5" aria-label={`${pending} por revisar`}>{pending}</span>}
                </Link>
              );
            })}
          </nav>
          <div className="hidden md:block mt-auto px-5 py-5 border-t border-white/10 text-[15px] space-y-2.5">
            <a href={`/c/${clinic.slug}`} target="_blank" rel="noreferrer" className="block text-white/80 hover:text-white">Ver mi página pública ↗</a>
            {access?.superadmin && <Link href="/admin" className="block text-white/80 hover:text-white">Administración GoDental</Link>}
            <div className="pt-2.5 border-t border-white/10">
              <p className="truncate text-white/55" title={access?.email ?? ""}>{access?.email}</p>
              <button onClick={signOut} className="mt-1 font-semibold text-white/85 hover:text-white">Cerrar sesión</button>
            </div>
          </div>
        </aside>
        {/* Las pantallas ocupan el ancho disponible hasta ~1320 px y se centran en monitores más grandes. */}
        <main className="flex-1 min-w-0 px-5 md:px-8 xl:px-10 py-8 print:p-0">
          <div className="mx-auto w-full max-w-[1320px] print:max-w-none">{children}</div>
        </main>
      </div>
    </ClinicCtx.Provider>
  );
}
