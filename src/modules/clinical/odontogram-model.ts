import type { ChartState, Surface, SurfaceCondition, ToothCondition, ToothState } from "@/core/types";

// Numeración FDI. Filas vistas de frente al paciente: su derecha queda a nuestra izquierda.
export const ADULT = {
  upper: ["18", "17", "16", "15", "14", "13", "12", "11", "21", "22", "23", "24", "25", "26", "27", "28"],
  lower: ["48", "47", "46", "45", "44", "43", "42", "41", "31", "32", "33", "34", "35", "36", "37", "38"],
};
export const CHILD = {
  upper: ["55", "54", "53", "52", "51", "61", "62", "63", "64", "65"],
  lower: ["85", "84", "83", "82", "81", "71", "72", "73", "74", "75"],
};

export type Tool = SurfaceCondition | ToothCondition | "borrar";

export const TOOLS: { id: Tool; label: string; scope: "superficie" | "pieza"; color: "caries" | "carbon" | "ink" }[] = [
  { id: "caries", label: "Caries", scope: "superficie", color: "caries" },
  { id: "restauracion", label: "Restauración", scope: "superficie", color: "carbon" },
  { id: "corona", label: "Corona", scope: "pieza", color: "carbon" },
  { id: "endodoncia", label: "Endodoncia", scope: "pieza", color: "carbon" },
  { id: "implante", label: "Implante", scope: "pieza", color: "carbon" },
  { id: "extraccion", label: "Extracción indicada", scope: "pieza", color: "caries" },
  { id: "ausente", label: "Ausente", scope: "pieza", color: "carbon" },
  { id: "borrar", label: "Borrar", scope: "superficie", color: "ink" },
];

const quadrant = (n: string) => Number(n[0]);
export const isUpper = (n: string) => [1, 2, 5, 6].includes(quadrant(n));
// En cuadrantes 1/4 (5/8) la línea media está a la derecha del dibujo.
export const mesialIsRight = (n: string) => [1, 4, 5, 8].includes(quadrant(n));
const isAnterior = (n: string) => Number(n[1]) <= 3;

export const SURFACE_NAME: Record<Surface, string> = { V: "vestibular", L: "lingual/palatino", M: "mesial", D: "distal", O: "oclusal" };
export const surfaceLabel = (n: string, s: Surface) =>
  s === "O" ? (isAnterior(n) ? "incisal" : "oclusal") : s === "L" ? (isUpper(n) ? "palatino" : "lingual") : SURFACE_NAME[s];

// Qué superficie ocupa cada zona del dibujo (arriba/abajo/izquierda/derecha/centro)
export function surfaceAt(n: string, zone: "top" | "bottom" | "left" | "right" | "center"): Surface {
  if (zone === "center") return "O";
  if (zone === "top") return isUpper(n) ? "V" : "L";
  if (zone === "bottom") return isUpper(n) ? "L" : "V";
  if (zone === "right") return mesialIsRight(n) ? "M" : "D";
  return mesialIsRight(n) ? "D" : "M";
}

const NAMES: Record<string, string> = { "1": "incisivo central", "2": "incisivo lateral", "3": "canino", "4": "primer premolar", "5": "segundo premolar", "6": "primer molar", "7": "segundo molar", "8": "tercer molar" };
const CHILD_NAMES: Record<string, string> = { "1": "incisivo central", "2": "incisivo lateral", "3": "canino", "4": "primer molar", "5": "segundo molar" };
export function toothName(n: string) {
  const q = quadrant(n);
  const child = q >= 5;
  const side = [1, 4, 5, 8].includes(q) ? "derecho" : "izquierdo";
  const arch = isUpper(n) ? "superior" : "inferior";
  return `${(child ? CHILD_NAMES : NAMES)[n[1]]} ${arch} ${side}${child ? " (de leche)" : ""}`;
}

const SURFACE_TOOLS: Tool[] = ["caries", "restauracion"];

export function applyTool(chart: ChartState, tooth: string, tool: Tool, surface?: Surface): ChartState {
  const prev: ToothState = chart[tooth] ?? {};
  let next: ToothState;
  if (tool === "borrar") {
    // Borra la marca de esa superficie y cualquier marca de pieza completa.
    const surfaces = { ...prev.surfaces };
    if (surface) delete surfaces[surface];
    next = surface ? { surfaces } : {};
  } else if (SURFACE_TOOLS.includes(tool)) {
    if (!surface) return chart;
    const cur = prev.surfaces?.[surface];
    const surfaces = { ...prev.surfaces };
    if (cur === tool) delete surfaces[surface];
    else surfaces[surface] = tool as SurfaceCondition;
    next = { ...prev, surfaces };
  } else {
    next = { ...prev, whole: prev.whole === tool ? undefined : (tool as ToothCondition) };
  }
  const out = { ...chart };
  if (!next.whole && (!next.surfaces || Object.keys(next.surfaces).length === 0)) delete out[tooth];
  else out[tooth] = next;
  return out;
}

export function countConditions(chart: ChartState) {
  const c = { porTratar: 0, tratados: 0, ausentes: 0 };
  for (const t of Object.values(chart)) {
    const vals = Object.values(t.surfaces ?? {});
    if (vals.includes("caries") || t.whole === "extraccion") c.porTratar++;
    else if (t.whole === "ausente") c.ausentes++;
    else if (vals.length || t.whole) c.tratados++;
  }
  return c;
}
