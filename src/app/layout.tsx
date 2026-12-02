import type { Metadata } from "next";
import { Atkinson_Hyperlegible_Next, Bricolage_Grotesque } from "next/font/google";
import "./globals.css";

const bricolage = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"] });
// Atkinson Hyperlegible: diseñada para baja visión, pensada en pacientes mayores.
const atkinson = Atkinson_Hyperlegible_Next({ variable: "--font-atkinson", subsets: ["latin"] });

// La demo lee los datos del navegador (localStorage), así que las pantallas no pueden ser instantáneas
// desde el servidor. Al pasar a Supabase se puede volver a activar por ruta.
export const instant = false;

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: { default: "GoDental — la web y el panel de tu consultorio dental", template: "%s · GoDental" },
  description: "Página web con precios, reservas con adelanto por Yape o Plin, asistente por WhatsApp, historia clínica y odontograma para consultorios dentales en Perú.",
  applicationName: "GoDental",
  openGraph: { type: "website", locale: "es_PE", siteName: "GoDental" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-PE" className={`${bricolage.variable} ${atkinson.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
