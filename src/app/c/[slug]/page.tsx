import type { Metadata } from "next";
import { ClientOnly } from "@/components/ui";

export const metadata: Metadata = { title: { absolute: "Consultorio dental" } };
import { ClinicPublic } from "@/modules/site/ClinicPublic";

// El parámetro se lee dentro del límite de Suspense de ClientOnly (requisito de Cache Components).
export default function ClinicRoute({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <ClientOnly>
      <ClinicPublic slugParam={params} />
    </ClientOnly>
  );
}
