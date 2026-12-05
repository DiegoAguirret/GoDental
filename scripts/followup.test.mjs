import { test } from "node:test";
import assert from "node:assert/strict";
import { weekStart, weekDays, waitLabel, controlDue, missedNotBack, birthdaysSoon, withBalance, contactedRecently, contactedLast, dueTomorrow } from "../src/core/followup.ts";

// Fechas locales: los tests no dependen de la zona horaria de la máquina.
const D = (y, m, d, h = 10, min = 0) => new Date(y, m - 1, d, h, min);
const iso = (...a) => D(...a).toISOString();
const P = (id, extra = {}) => ({ id, ...extra });
const A = (patientId, start, status) => ({ patientId, start, status });
const V = (patientId, date, amount = 0, paid = 0) => ({ patientId, date, amount, paid });
const ids = (rows) => rows.map((r) => r.patient.id);

// ---------- Semana ----------

test("weekStart: miércoles y domingo caen en el lunes de su semana", () => {
  assert.deepEqual(weekStart(D(2026, 12, 9)), D(2026, 12, 7, 0));
  assert.deepEqual(weekStart(D(2026, 12, 13)), D(2026, 12, 7, 0));
  assert.deepEqual(weekStart(D(2026, 12, 7, 0)), D(2026, 12, 7, 0));
});

test("weekDays: lunes a domingo, cruzando el año", () => {
  const w = weekDays(D(2027, 1, 1));
  assert.equal(w.length, 7);
  assert.deepEqual(w[0], D(2026, 12, 28, 0));
  assert.deepEqual(w[6], D(2027, 1, 3, 0));
});

// ---------- Sala ----------

test("waitLabel: recién llegó, minutos y horas", () => {
  const t = D(2026, 12, 5, 10, 0);
  assert.equal(waitLabel(t.toISOString(), t.getTime() + 30_000), "En sala · recién llegó");
  assert.equal(waitLabel(t.toISOString(), t.getTime() + 12 * 60_000), "En sala · hace 12 min");
  assert.equal(waitLabel(t.toISOString(), t.getTime() + 65 * 60_000), "En sala · hace 1 h 5 min");
  assert.equal(waitLabel(t.toISOString(), t.getTime() + 120 * 60_000), "En sala · hace 2 h");
});

// ---------- Les toca control ----------

const NOW = D(2026, 12, 5);

test("controlDue: atendida hace 7 meses y nada próximo → le toca", () => {
  const r = controlDue([P("a")], [A("a", iso(2026, 5, 1), "atendida")], [], NOW);
  assert.deepEqual(ids(r), ["a"]);
  assert.equal(r[0].months, 7);
  assert.equal(r[0].last, iso(2026, 5, 1));
});

test("controlDue: con cita próxima reservada no aparece", () => {
  const r = controlDue([P("a")], [A("a", iso(2026, 5, 1), "atendida"), A("a", iso(2026, 12, 10), "reservada")], [], NOW);
  assert.deepEqual(r, []);
});

test("controlDue: atendida hace 5 meses no aparece", () => {
  assert.deepEqual(controlDue([P("a")], [A("a", iso(2026, 7, 1), "atendida")], [], NOW), []);
});

test("controlDue: solo una atención (sin cita) también cuenta", () => {
  const r = controlDue([P("a")], [], [V("a", iso(2026, 5, 20))], NOW);
  assert.deepEqual(ids(r), ["a"]);
  assert.equal(r[0].last, iso(2026, 5, 20));
});

test("controlDue: cuenta lo más reciente entre citas y atenciones", () => {
  assert.deepEqual(controlDue([P("a")], [A("a", iso(2026, 1, 1), "atendida")], [V("a", iso(2026, 11, 1))], NOW), []);
});

test("controlDue: sin historial no aparece", () => {
  assert.deepEqual(controlDue([P("a")], [A("a", iso(2026, 3, 1), "no_vino")], [], NOW), []);
});

test("controlDue: la más antigua primero", () => {
  const r = controlDue([P("a"), P("b")], [A("a", iso(2026, 5, 1), "atendida"), A("b", iso(2026, 1, 1), "atendida")], [], NOW);
  assert.deepEqual(ids(r), ["b", "a"]);
});

// ---------- Faltaron y no volvieron ----------

test("missedNotBack: faltó hace 20 días y nada después → aparece", () => {
  const r = missedNotBack([P("a")], [A("a", iso(2026, 11, 15), "no_vino")], [], NOW);
  assert.deepEqual(ids(r), ["a"]);
  assert.equal(r[0].missedAt, iso(2026, 11, 15));
});

test("missedNotBack: falta de hace más de 90 días no aparece", () => {
  assert.deepEqual(missedNotBack([P("a")], [A("a", iso(2026, 8, 1), "no_vino")], [], NOW), []);
});

test("missedNotBack: si después fue atendido no aparece", () => {
  assert.deepEqual(missedNotBack([P("a")], [A("a", iso(2026, 11, 15), "no_vino"), A("a", iso(2026, 11, 25), "atendida")], [], NOW), []);
  assert.deepEqual(missedNotBack([P("a")], [A("a", iso(2026, 11, 15), "no_vino")], [V("a", iso(2026, 11, 25))], NOW), []);
});

test("missedNotBack: con cita próxima no aparece", () => {
  assert.deepEqual(missedNotBack([P("a")], [A("a", iso(2026, 11, 15), "no_vino"), A("a", iso(2026, 12, 12), "reservada")], [], NOW), []);
});

// ---------- Cumpleaños ----------

test("birthdaysSoon: cruza el año (28 dic → 2 ene)", () => {
  const r = birthdaysSoon([P("a", { birthDate: "2000-01-02" })], D(2026, 12, 28));
  assert.equal(r.length, 1);
  assert.equal(r[0].inDays, 5);
  assert.equal(r[0].age, 27);
  assert.deepEqual(r[0].date, D(2027, 1, 2, 0));
});

test("birthdaysSoon: hoy es su cumpleaños (fecha leída como local, no UTC)", () => {
  const r = birthdaysSoon([P("a", { birthDate: "1990-12-28" })], D(2026, 12, 28, 8));
  assert.equal(r[0].inDays, 0);
  assert.equal(r[0].age, 36);
});

test("birthdaysSoon: ya pasó o está a más de 7 días → no aparece", () => {
  const r = birthdaysSoon([P("a", { birthDate: "2000-12-20" }), P("b", { birthDate: "2000-01-10" }), P("c")], D(2026, 12, 28));
  assert.deepEqual(r, []);
});

test("birthdaysSoon: 29 de febrero se celebra el 28 en año no bisiesto", () => {
  const r = birthdaysSoon([P("a", { birthDate: "2004-02-29" })], D(2027, 2, 25));
  assert.equal(r[0].inDays, 3);
  assert.deepEqual(r[0].date, D(2027, 2, 28, 0));
});

test("birthdaysSoon: ordenado por cercanía", () => {
  const r = birthdaysSoon([P("a", { birthDate: "2000-01-02" }), P("b", { birthDate: "1990-12-29" })], D(2026, 12, 28));
  assert.deepEqual(ids(r), ["b", "a"]);
});

// ---------- Con saldo ----------

test("withBalance: suma lo que falta pagar y ordena por deuda", () => {
  const r = withBalance(
    [P("a"), P("b"), P("c")],
    [V("a", iso(2026, 1, 1), 50, 50), V("a", iso(2026, 2, 1), 1450, 1000), V("b", iso(2026, 1, 1), 120, 120), V("c", iso(2026, 1, 1), 900, 0)],
  );
  assert.deepEqual(ids(r), ["c", "a"]);
  assert.equal(r[1].debt, 450);
});

// ---------- Le escribiste ----------

test("contactedRecently: 10 días sí, 40 días no, nunca no", () => {
  assert.equal(contactedRecently(P("a", { lastContactedAt: iso(2026, 11, 25) }), NOW), true);
  assert.equal(contactedRecently(P("a", { lastContactedAt: iso(2026, 10, 26) }), NOW), false);
  assert.equal(contactedRecently(P("a"), NOW), false);
});

test("contactedLast: los escritos van al final sin cambiar el orden", () => {
  const items = [
    { patient: P("a", { lastContactedAt: iso(2026, 11, 25) }) },
    { patient: P("b") },
    { patient: P("c", { lastContactedAt: iso(2026, 12, 1) }) },
    { patient: P("d", { lastContactedAt: iso(2026, 10, 1) }) },
  ];
  assert.deepEqual(ids(contactedLast(items, NOW)), ["b", "d", "a", "c"]);
});

// ---------- Recordar a los de mañana ----------

test("dueTomorrow: solo reservadas de mañana, por hora", () => {
  const appts = [
    A("a", iso(2026, 12, 6, 9, 30), "reservada"),
    A("b", iso(2026, 12, 6, 8, 0), "reservada"),
    A("c", iso(2026, 12, 6, 11, 0), "confirmada"),
    A("d", iso(2026, 12, 5, 16, 0), "reservada"),
    A("e", iso(2026, 12, 6, 12, 0), "cancelada"),
    A("f", iso(2026, 12, 7, 9, 0), "reservada"),
  ];
  assert.deepEqual(dueTomorrow(appts, NOW).map((a) => a.patientId), ["b", "a"]);
});
