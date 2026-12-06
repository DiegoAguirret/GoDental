import type { Clinic, FeatureKey, Plan } from "./types";

// Catálogo de módulos. Lo de pago se activa por consultorio desde el panel de superadmin,
// sin cambiar código: el módulo revisa su interruptor con hasFeature().
export const FEATURES: Record<FeatureKey, { label: string; description: string; plan: Plan; ready: boolean }> = {
  reservaOnline: { label: "Reserva online", description: "Página pública con horarios libres.", plan: "gratis", ready: true },
  adelantoYape: { label: "Adelanto con Yape, Plin o transferencia", description: "El paciente sube su captura y el consultorio la verifica.", plan: "gratis", ready: true },
  botWeb: { label: "Asistente en la web", description: "Menú de ayuda y consulta de citas con DNI.", plan: "gratis", ready: true },
  portalPaciente: { label: "Cuenta del paciente", description: "Citas, atenciones, archivos y promociones.", plan: "gratis", ready: true },
  botWhatsapp: { label: "Asistente en WhatsApp", description: "El mismo asistente en el número del consultorio (API oficial de Meta).", plan: "gratis", ready: false },
  recordatoriosAuto: { label: "Recordatorios automáticos", description: "WhatsApp 24 h antes sin tocar nada (USD 0,03 por mensaje en Perú).", plan: "pro", ready: false },
  iaAvanzada: { label: "IA avanzada", description: "Respuestas con un modelo de pago y mayor límite diario.", plan: "pro", ready: false },
  boletaSunat: { label: "Boleta electrónica SUNAT", description: "Emisión desde el cobro con un OSE.", plan: "pro", ready: false },
  pagosOnline: { label: "Pagos online automáticos", description: "Yape y tarjeta con confirmación automática (Culqi o Mercado Pago).", plan: "pro", ready: false },
  reportes: { label: "Reportes completos", description: "Cualquier mes, 12 meses de cobros y resultados por dentista y por servicio.", plan: "pro", ready: true },
};

export function defaultFeatures(plan: Plan): Record<FeatureKey, boolean> {
  return Object.fromEntries(
    (Object.keys(FEATURES) as FeatureKey[]).map((k) => [k, FEATURES[k].plan === "gratis" || plan === "pro"]),
  ) as Record<FeatureKey, boolean>;
}

export const hasFeature = (clinic: Pick<Clinic, "features"> | null | undefined, key: FeatureKey) =>
  Boolean(clinic?.features?.[key]);
