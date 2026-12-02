"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { data, useLive } from "@/core/data";
import type { Access } from "@/core/data/adapter";
import { GoDentalLogo } from "@/components/Brand";

const AccessCtx = createContext<Access | null>(null);
export const useAccess = () => useContext(AccessCtx);

// A dónde va cada persona al entrar: el superadmin a la administración, el equipo a su panel.
export function homeFor(a: Access): string | null {
  if (a.superadmin) return "/admin";
  if (a.clinicIds.length) return "/panel";
  return null;
}

// Solo se aceptan destinos internos del sistema (evita redirecciones a otros sitios).
export function safeNext(next: string | null): string | null {
  return next && /^\/(panel|admin)(\/[\w\-/]*)?$/.test(next) ? next : null;
}

export function Splash() {
  return (
    <div className="flex-1 grid place-items-center min-h-svh" role="status" aria-label="Cargando">
      <div className="animate-pulse"><GoDentalLogo size={40} /></div>
    </div>
  );
}

// Puerta de las zonas privadas. Sin sesión → /ingresar. Sin el rol necesario → a su propia zona.
// La seguridad real está en la base de datos (RLS): aunque alguien abra la URL, no recibe datos ajenos.
export function AuthGate({ children, requireSuperadmin }: { children: ReactNode; requireSuperadmin?: boolean }) {
  const access = useLive(() => data.access(), []);
  const router = useRouter();
  const pathname = usePathname();
  const allowed = !!access?.userId && (requireSuperadmin ? access.superadmin : access.superadmin || access.clinicIds.length > 0);

  useEffect(() => {
    if (!access || allowed) return;
    if (!access.userId) router.replace(`/ingresar?next=${encodeURIComponent(pathname)}`);
    else router.replace(homeFor(access) ?? "/ingresar");
  }, [access, allowed, pathname, router]);

  if (!access || !allowed) return <Splash />;
  return <AccessCtx.Provider value={access}>{children}</AccessCtx.Provider>;
}
