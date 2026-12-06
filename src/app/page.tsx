import type { Metadata } from "next";
import { Landing } from "@/modules/marketing/Landing";

export const metadata: Metadata = {
  title: { absolute: "GoDental — la web y el panel de tu consultorio dental" },
  description: "Tu página con precios, reservas con adelanto por Yape, Plin o transferencia, asistente, historia clínica y odontograma. Para consultorios dentales en Perú. Empieza gratis.",
};

export default function Home() {
  return <Landing />;
}
