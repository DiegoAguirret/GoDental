import type { Metadata } from "next";
import { ClientOnly } from "@/components/ui";
import { AuthGate, Splash } from "@/modules/panel/AuthGate";

export const metadata: Metadata = { title: "Panel", robots: { index: false, follow: false } };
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
