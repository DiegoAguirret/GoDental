import type { Metadata } from "next";
import { ClientOnly } from "@/components/ui";

export const metadata: Metadata = { title: "Mi cuenta", robots: { index: false, follow: false } };
import { PatientPortal } from "@/modules/portal/PatientPortal";

export default function PacientePage() {
  return (
    <ClientOnly>
      <PatientPortal />
    </ClientOnly>
  );
}
