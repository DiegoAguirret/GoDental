import type { ChartState, Service } from "@/core/types";
import { soles } from "@/core/format";

// Presupuesto que sale del odontograma: lo marcado en rojo (por tratar) se cobra con los precios del consultorio.
// Una pieza con extracción indicada no suma también la curación.
const RULES = [
  { pending: (t: ChartState[string]) => t.whole === "extraccion", match: /extracci/, fallback: "Extracción" },
  { pending: (t: ChartState[string]) => Object.values(t.surfaces ?? {}).includes("caries"), match: /resina|curaci/, fallback: "Curación" },
];

export interface BudgetLine {
  tooth: string;
  treatment: string;
  price: number;
  from: boolean;
}

const fdi = (a: string, b: string) => Number(a) - Number(b);

export function budgetFromChart(chart: ChartState, services: Pick<Service, "name" | "price" | "priceFrom">[]): BudgetLine[] {
  const out: BudgetLine[] = [];
  for (const tooth of Object.keys(chart).sort(fdi)) {
    const rule = RULES.find((r) => r.pending(chart[tooth]));
    if (!rule) continue;
    const s = services.find((x) => rule.match.test(x.name.toLowerCase()));
    out.push({ tooth, treatment: s?.name ?? rule.fallback, price: s?.price ?? 0, from: !!s?.priceFrom });
  }
  return out;
}

export const budgetTotal = (lines: BudgetLine[]) => lines.reduce((sum, l) => sum + l.price, 0);

export function budgetMessage(firstName: string, clinicName: string, lines: BudgetLine[]) {
  const items = lines.map((l) => `• Pieza ${l.tooth}: ${l.treatment}, ${l.from ? "desde " : ""}${soles(l.price)}`).join("\n");
  const approx = lines.some((l) => l.from) ? " aproximado" : "";
  return `Hola ${firstName}, este es tu presupuesto en ${clinicName}:\n${items}\nTotal${approx}: ${soles(budgetTotal(lines))}. El precio final se confirma en la consulta.`;
}
