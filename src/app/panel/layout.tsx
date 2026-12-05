import type { Metadata } from "next";
import { ClientOnly } from "@/components/ui";
import { AuthGate, Splash } from "@/modules/panel/AuthGate";

// El manifest (instalar en el celular) va solo en el panel y en /ingresar, no en la raíz:
// así un paciente que guarda la página del consultorio no termina en el panel.
export const metadata: Metadata = { title: "Panel", robots: { index: false, follow: false }, manifest: "/panel.webmanifest" };
import { PanelShell } from "@/modules/panel/PanelShell";

export default function PanelLayout({ children }: { children: React.ReactNode }) {
  return (
    <ClientOnly fallback={<Splash />}>
      <AuthGate>
        <PanelShell>{children}</PanelShell>
      </AuthGate>
    </ClientOnly>
  );
}
