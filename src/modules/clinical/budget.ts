import type { ChartState, Service } from "@/core/types";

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

// El presupuesto en pocas letras, para la dirección de la hoja que se imprime: «11c.16c.38e.46c»
// (c = caries en alguna cara, e = extracción indicada). Así se imprime lo que está en pantalla,
// aunque todavía no se haya guardado la atención.
export function budgetKey(chart: ChartState): string {
  return Object.keys(chart)
    .sort(fdi)
    .map((tooth) => {
      const t = chart[tooth];
      if (RULES[0].pending(t)) return `${tooth}e`;
      if (RULES[1].pending(t)) return `${tooth}c`;
      return "";
    })
    .filter(Boolean)
    .join(".");
}

// El odontograma mínimo que da el mismo presupuesto. Lo que no se entiende se ignora.
export function chartFromKey(key: string | null | undefined): ChartState {
  const chart: ChartState = {};
  for (const part of (key ?? "").split(".")) {
    const m = /^(\d{2})([ce])$/.exec(part);
    if (!m) continue;
    chart[m[1]] = m[2] === "e" ? { whole: "extraccion" } : { surfaces: { O: "caries" } };
  }
  return chart;
}

