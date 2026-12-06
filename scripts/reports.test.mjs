// Pruebas de los números de Reportes. Correr con: npm test
// Las fechas se arman en hora local (new Date(año, mes, día, h, m)) para no depender de la zona del equipo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { addMonths, byDentist, byService, canSeeMonth, inMonth, monthSummary, monthlyCollected, niceTicks, owedTotal, ymOf } from "../src/core/reports.ts";

const iso = (y, m, d, h = 10, min = 0) => new Date(y, m, d, h, min).toISOString();
const NOV = { year: 2026, month: 10 };
const DEC = { year: 2026, month: 11 };

test("el borde del mes es la medianoche local", () => {
  assert.equal(inMonth(iso(2026, 10, 30, 23, 30), NOV), true);
  assert.equal(inMonth(iso(2026, 10, 30, 23, 30), DEC), false);
  assert.equal(inMonth(iso(2026, 11, 1, 0, 10), DEC), true);
  assert.deepEqual(ymOf(new Date(2026, 11, 5)), DEC);
});

test("sumar meses cruza el año", () => {
  assert.deepEqual(addMonths({ year: 2027, month: 0 }, -1), { year: 2026, month: 11 });
  assert.deepEqual(addMonths(DEC, 1), { year: 2027, month: 0 });
  assert.deepEqual(addMonths(DEC, -13), { year: 2025, month: 10 });
});

test("Gratis ve el mes actual y el anterior; Pro, cualquiera; nadie el futuro", () => {
  const now = new Date(2026, 11, 5);
  assert.equal(canSeeMonth(DEC, now, false), true);
  assert.equal(canSeeMonth(NOV, now, false), true);
  assert.equal(canSeeMonth({ year: 2026, month: 9 }, now, false), false);
  assert.equal(canSeeMonth({ year: 2027, month: 0 }, now, false), false);
  assert.equal(canSeeMonth({ year: 2026, month: 9 }, now, true), true);
  assert.equal(canSeeMonth({ year: 2025, month: 0 }, now, true), true);
  assert.equal(canSeeMonth({ year: 2027, month: 0 }, now, true), false);
});

test("el resumen del mes cuenta solo lo de ese mes", () => {
  const d = {
    patients: [
      { id: "p1", createdAt: iso(2026, 9, 2) },
      { id: "p2", createdAt: iso(2026, 11, 1, 9) },
      { id: "p3", createdAt: iso(2026, 11, 4) },
    ],
    appts: [
      { start: iso(2026, 11, 1), status: "atendida", serviceId: "s1" },
      { start: iso(2026, 11, 2), status: "atendida", serviceId: "s2" },
      { start: iso(2026, 11, 3), status: "atendida", serviceId: "s1" },
      { start: iso(2026, 11, 3, 12), status: "no_vino", serviceId: "s1" },
      { start: iso(2026, 11, 9), status: "reservada", serviceId: "s1" },
      { start: iso(2026, 10, 20), status: "no_vino", serviceId: "s1" },
    ],
    visits: [
      { patientId: "p1", date: iso(2026, 11, 1), amount: 200, paid: 150 },
      { patientId: "p2", date: iso(2026, 11, 2), amount: 120, paid: 120 },
      { patientId: "p1", date: iso(2026, 10, 28), amount: 50, paid: 50 },
    ],
  };
  assert.deepEqual(monthSummary(d, DEC), { cobrado: 270, atenciones: 2, atendidas: 3, noVino: 1, inasistencia: 0.25, nuevos: 2 });
});

test("sin citas atendidas ni faltas, la inasistencia es null (se muestra «—»)", () => {
  const s = monthSummary({ patients: [], appts: [{ start: iso(2026, 11, 9), status: "reservada", serviceId: "s1" }], visits: [] }, DEC);
  assert.equal(s.inasistencia, null);
  assert.equal(s.cobrado, 0);
});

test("por cobrar suma los saldos por paciente, sin que un pago de más de otro lo reste", () => {
  const visits = [
    { patientId: "p1", date: iso(2026, 11, 1), amount: 1450, paid: 1000 },
    { patientId: "p1", date: iso(2026, 10, 1), amount: 200, paid: 200 },
    { patientId: "p2", date: iso(2026, 11, 1), amount: 100, paid: 150 },
    { patientId: "p3", date: iso(2026, 9, 1), amount: 80, paid: 0 },
  ];
  assert.equal(owedTotal(visits), 530);
});

test("lo cobrado en 12 meses: termina en el mes elegido y pone ceros en los vacíos", () => {
  const visits = [
    { patientId: "p1", date: iso(2026, 11, 1), amount: 300, paid: 300 },
    { patientId: "p1", date: iso(2026, 11, 3), amount: 100, paid: 40 },
    { patientId: "p1", date: iso(2026, 0, 15), amount: 50, paid: 50 },
    { patientId: "p1", date: iso(2025, 11, 31), amount: 999, paid: 999 },
  ];
  const months = monthlyCollected(visits, DEC);
  assert.equal(months.length, 12);
  assert.deepEqual(months[0], { ym: { year: 2026, month: 0 }, cobrado: 50 });
  assert.deepEqual(months[11], { ym: DEC, cobrado: 340 });
  assert.equal(months[5].cobrado, 0);
});

test("por dentista: atenciones, cobrado y por cobrar del mes; sin dentista va aparte", () => {
  const visits = [
    { patientId: "p1", dentistId: "d1", date: iso(2026, 11, 1), amount: 200, paid: 150 },
    { patientId: "p2", dentistId: "d1", date: iso(2026, 11, 2), amount: 100, paid: 100 },
    { patientId: "p3", dentistId: "d2", date: iso(2026, 11, 2), amount: 1450, paid: 1000 },
    { patientId: "p4", date: iso(2026, 11, 3), amount: 50, paid: 50 },
    { patientId: "p5", dentistId: "d2", date: iso(2026, 10, 3), amount: 500, paid: 0 },
  ];
  assert.deepEqual(byDentist(visits, DEC), [
    { dentistId: "d2", atenciones: 1, cobrado: 1000, porCobrar: 450 },
    { dentistId: "d1", atenciones: 2, cobrado: 250, porCobrar: 50 },
    { dentistId: undefined, atenciones: 1, cobrado: 50, porCobrar: 0 },
  ]);
});

test("por servicio cuenta solo citas atendidas del mes", () => {
  const appts = [
    { start: iso(2026, 11, 1), status: "atendida", serviceId: "s1" },
    { start: iso(2026, 11, 2), status: "atendida", serviceId: "s2" },
    { start: iso(2026, 11, 3), status: "atendida", serviceId: "s2" },
    { start: iso(2026, 11, 3), status: "no_vino", serviceId: "s1" },
    { start: iso(2026, 10, 3), status: "atendida", serviceId: "s1" },
  ];
  assert.deepEqual(byService(appts, DEC), [
    { serviceId: "s2", atendidas: 2 },
    { serviceId: "s1", atendidas: 1 },
  ]);
});

test("marcas del eje redondas, con el cero como base", () => {
  assert.deepEqual(niceTicks(1450), [0, 500, 1000, 1500]);
  assert.deepEqual(niceTicks(80), [0, 20, 40, 60, 80]);
  assert.deepEqual(niceTicks(0), [0, 1]);
  assert.deepEqual(niceTicks(7), [0, 2, 4, 6, 8]);
  assert.deepEqual(niceTicks(240), [0, 100, 200, 300]);
});
