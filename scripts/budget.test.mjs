// Pruebas del presupuesto que viaja en la dirección de la hoja para imprimir. Correr con: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { budgetFromChart, budgetKey, chartFromKey } from "../src/modules/clinical/budget.ts";

const SERVICES = [
  { name: "Curación con resina", price: 100, priceFrom: true },
  { name: "Extracción simple", price: 120, priceFrom: true },
];

// El odontograma de la demo (Rosa): caries, restauraciones, ausente y una extracción indicada.
const CHART = {
  "16": { surfaces: { O: "caries" } },
  "26": { surfaces: { O: "restauracion" } },
  "36": { whole: "ausente" },
  "46": { surfaces: { O: "caries", M: "caries" } },
  "11": { surfaces: { M: "caries" } },
  "38": { whole: "extraccion", surfaces: { O: "caries" } },
};

test("la clave lleva solo lo que se cobra, en orden de pieza", () => {
  assert.equal(budgetKey(CHART), "11c.16c.38e.46c");
  assert.equal(budgetKey({ "26": { surfaces: { O: "restauracion" } } }), "");
});

test("ida y vuelta: el mismo presupuesto", () => {
  assert.deepEqual(budgetFromChart(chartFromKey(budgetKey(CHART)), SERVICES), budgetFromChart(CHART, SERVICES));
});

test("lo que no se entiende se ignora", () => {
  assert.deepEqual(chartFromKey("16c.xx.99z.abc.4"), { "16": { surfaces: { O: "caries" } } });
  assert.deepEqual(chartFromKey(""), {});
  assert.deepEqual(chartFromKey(null), {});
});
