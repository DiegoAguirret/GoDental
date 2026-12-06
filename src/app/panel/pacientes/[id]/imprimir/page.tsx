import type { Metadata } from "next";
import { PrintSheet } from "@/modules/panel/PrintSheet";

export const metadata: Metadata = { title: "Imprimir" };

// Página de servidor: el parámetro se resuelve dentro del Suspense del panel.
export default function ImprimirRoute({ params }: { params: Promise<{ id: string }> }) {
  return <PrintSheet params={params} />;
}
