import { cacheLife, cacheTag } from "next/cache";
import type { Clinic, Dentist, Faq, Promotion, Service } from "../types";
import { fromDb } from "./rows";

// La página pública del consultorio se dibuja en el servidor con estos datos, así el paciente la ve completa
// apenas abre el enlace, aunque su celular sea lento. Solo usa la llave pública (la misma del navegador) y lo
// que cualquiera puede leer: consultorio, servicios, dentistas que atienden, promociones activas y preguntas.

export interface ClinicSite {
  clinic: Clinic;
  services: Service[];
  dentists: Dentist[];
  promotions: Promotion[];
  faqs: Faq[];
}

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_KEY;
// Sin Supabase (demo), los datos viven en el navegador y la página se arma allí.
export const siteFromServer = !!(URL && KEY);

const SLUG = /^[a-z0-9-]{1,40}$/;

async function rows<T>(path: string): Promise<T[]> {
  const res = await fetch(`${URL}/rest/v1/${path}`, { headers: { apikey: KEY!, Accept: "application/json" } });
  if (!res.ok) throw new Error(`Supabase respondió ${res.status} al leer ${path.split("?")[0]}`);
  return ((await res.json()) as Record<string, unknown>[]).map((r) => fromDb<T>(r));
}

// Guardado 1 minuto y renovado en segundo plano: los cambios del panel salen en la página en ~1 minuto,
// y el navegador vuelve a pedir los datos al abrirla, así que el paciente siempre termina viendo lo último.
// null = no existe ese consultorio. Si Supabase falla, lanza el error (no se guarda) y la página los pide desde el navegador.
export async function getClinicSite(slug: string): Promise<ClinicSite | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(`sitio:${slug}`);
  if (!siteFromServer || !SLUG.test(slug)) return null;
  const [clinic] = await rows<Clinic>(`clinics?slug=eq.${slug}&select=*&limit=1`);
  if (!clinic) return null;
  const id = encodeURIComponent(clinic.id);
  const [services, dentists, promotions, faqs] = await Promise.all([
    rows<Service>(`services?clinic_id=eq.${id}&select=*`),
    rows<Dentist>(`dentists?clinic_id=eq.${id}&active=eq.true&select=*`),
    rows<Promotion>(`promotions?clinic_id=eq.${id}&active=eq.true&select=*`),
    rows<Faq>(`faqs?clinic_id=eq.${id}&select=*`),
  ]);
  return { clinic, services, dentists, promotions, faqs };
}
