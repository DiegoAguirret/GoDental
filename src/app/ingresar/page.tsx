import type { Metadata } from "next";
import { ClientOnly } from "@/components/ui";
import { Splash } from "@/modules/panel/AuthGate";
import { StaffLogin } from "@/modules/panel/StaffLogin";

export const metadata: Metadata = { title: "Ingresar", robots: { index: false, follow: false }, manifest: "/panel.webmanifest" };

export default function IngresarPage() {
  return (
    <ClientOnly fallback={<Splash />}>
      <StaffLogin />
    </ClientOnly>
  );
}
