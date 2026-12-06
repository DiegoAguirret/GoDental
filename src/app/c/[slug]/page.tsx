import { Suspense } from "react";
import type { Metadata } from "next";
import { ClientOnly } from "@/components/ui";
import { ClinicPublic } from "@/modules/site/ClinicPublic";
import { getClinicSite, siteFromServer, type ClinicSite } from "@/core/data/site";

// Página pública de cada consultorio. Con Supabase se arma en el servidor y se guarda un minuto: el paciente que
// abre el enlace desde WhatsApp la ve completa al instante, aunque su celular sea lento. Los horarios libres y la
// reserva siguen saliendo del navegador. En la demo (datos en el navegador) se arma toda en el navegador.

// Si Supabase no responde, la página igual abre: pide los datos desde el navegador, como antes.
const siteOf = (slug: string): Promise<ClinicSite | null | undefined> => getClinicSite(slug).catch(() => undefined);

// Nombre, lugar y foto del consultorio en la pestaña y en la vista previa del enlace (WhatsApp, Facebook).
export async function generateMetadata({ params }: PageProps<"/c/[slug]">): Promise<Metadata> {
  const fallback: Metadata = { title: { absolute: "Consultorio dental" } };
  if (!siteFromServer) return fallback;
  const site = await siteOf((await params).slug);
  if (!site) return fallback;
  const { clinic } = site;
  const place = clinic.district.split(",")[0].trim();
  const title = place ? `${clinic.name} · ${place}` : clinic.name;
  const description = `Consultorio dental${clinic.district.trim() ? ` en ${clinic.district.trim()}` : ""}. Precios a la vista y reserva en línea, con confirmación por WhatsApp.`;
  const photo = clinic.photos?.[0];
  return {
    title: { absolute: title },
    description,
    openGraph: { title, description, siteName: clinic.name, type: "website", locale: "es_PE", ...(photo ? { images: [{ url: photo, alt: clinic.name }] } : {}) },
  };
}

export default function ClinicRoute({ params }: PageProps<"/c/[slug]">) {
  if (!siteFromServer)
    return (
      <ClientOnly>
        <FromParams params={params} />
      </ClientOnly>
    );
  // El parámetro se lee dentro del Suspense: el armazón de la página sale al instante y el consultorio llega detrás.
  return (
    <Suspense fallback={<SiteSkeleton />}>
      <SiteFromServer params={params} />
    </Suspense>
  );
}

async function SiteFromServer({ params }: { params: PageProps<"/c/[slug]">["params"] }) {
  const { slug } = await params;
  const site = await siteOf(slug);
  // Sin datos del servidor (consultorio recién creado o Supabase caído): se piden desde el navegador.
  if (!site)
    return (
      <ClientOnly fallback={<SiteSkeleton />}>
        <ClinicPublic slug={slug} />
      </ClientOnly>
    );
  return <ClinicPublic slug={slug} initial={site} />;
}

async function FromParams({ params }: { params: PageProps<"/c/[slug]">["params"] }) {
  return <ClinicPublic slug={(await params).slug} />;
}

// Mientras llega el consultorio: la forma de la portada, sin textos inventados.
function SiteSkeleton() {
  return (
    <div className="flex-1 bg-shell" aria-busy="true" aria-label="Cargando la página del consultorio">
      <div className="h-[68px] border-b border-line bg-shell" />
      <div className="mx-auto grid w-full max-w-[1440px] grid-cols-1 gap-10 px-5 pt-8 sm:px-8 lg:grid-cols-12 lg:gap-14 lg:pt-12">
        <div className="space-y-5 lg:col-span-6">
          <div className="h-8 w-56 rounded-full bg-line/70" />
          <div className="h-28 w-full max-w-[14ch] rounded-2xl bg-line/70 text-[clamp(2.5rem,5.2vw,4.4rem)]" />
          <div className="h-6 w-4/5 rounded-lg bg-line/60" />
          <div className="h-56 rounded-3xl bg-paper" />
        </div>
        <div className="aspect-[4/3] rounded-3xl bg-line/60 lg:col-span-6 lg:aspect-[4/5]" />
      </div>
    </div>
  );
}
