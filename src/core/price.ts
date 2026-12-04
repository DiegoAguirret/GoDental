import { soles } from "./format";

// Cómo se muestra un precio al público. Regla para no caer en publicidad engañosa (Código de Protección
// y Defensa del Consumidor, Ley 29571): el monto es el total a pagar, «desde» cuando depende del caso,
// y sin monto («a consultar») cuando el consultorio prefiere darlo después de evaluar.
export const PRICE_NOTE = "Precios referenciales en soles, monto total. El costo final se confirma tras la evaluación clínica de cada caso.";

export function priceLabel(p: { price: number; priceFrom?: boolean }) {
  if (!p.price || p.price <= 0) return "Precio a consultar";
  return `${p.priceFrom ? "desde " : ""}${soles(p.price)}`;
}
