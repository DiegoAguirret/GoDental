import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeAccount, normalizeCci, cciLabel, hasBank, payMethods, payWords, bankProblem, methodLabel } from "../src/core/payment.ts";

const BANK = { bankName: "BCP", bankAccount: "191-12345678-0-12", bankCci: "", bankHolder: "Ana Torres" };

// ---------- Número de cuenta y CCI ----------

test("normalizeAccount: guarda el número con guiones, como lo da el banco", () => {
  assert.equal(normalizeAccount("191-12345678-0-12"), "191-12345678-0-12");
  assert.equal(normalizeAccount(" 191 12345678 0 12 "), "191-12345678-0-12");
  assert.equal(normalizeAccount("0011--0123-0200123456"), "0011-0123-0200123456");
  assert.equal(normalizeAccount("1911234567801"), "1911234567801");
});

test("normalizeAccount: vacío queda vacío; letras, menos de 8 o más de 20 dígitos no valen", () => {
  assert.equal(normalizeAccount("   "), "");
  assert.equal(normalizeAccount("191-ABC"), null);
  assert.equal(normalizeAccount("1234567"), null);
  assert.equal(normalizeAccount("123456789012345678901"), null);
});

test("normalizeCci: se guarda solo con los 20 dígitos", () => {
  assert.equal(normalizeCci("002-191-112345678012-55"), "00219111234567801255");
  assert.equal(normalizeCci("00219111234567801255"), "00219111234567801255");
  assert.equal(normalizeCci(""), "");
});

test("normalizeCci: con otra cantidad de dígitos o con letras no vale", () => {
  assert.equal(normalizeCci("0021911123456780125"), null);
  assert.equal(normalizeCci("002191112345678012555"), null);
  assert.equal(normalizeCci("00219111234567801A55"), null);
});

test("cciLabel: se muestra en grupos de banco, oficina, cuenta y control", () => {
  assert.equal(cciLabel("00219111234567801255"), "002 191 112345678012 55");
  assert.equal(cciLabel("123"), "123");
});

// ---------- Qué medios ve el paciente ----------

test("hasBank: hace falta banco, titular y número de cuenta o CCI", () => {
  assert.equal(hasBank(BANK), true);
  assert.equal(hasBank({ ...BANK, bankAccount: "", bankCci: "00219111234567801255" }), true);
  assert.equal(hasBank({ ...BANK, bankAccount: "", bankCci: "" }), false);
  assert.equal(hasBank({ ...BANK, bankName: " " }), false);
  assert.equal(hasBank({ ...BANK, bankHolder: "" }), false);
  assert.equal(hasBank({}), false);
});

test("payMethods: Yape y Plin si hay número; transferencia si la cuenta está completa", () => {
  assert.deepEqual(payMethods({ yapeNumber: "999742152", ...BANK }), ["yape", "plin", "transferencia"]);
  assert.deepEqual(payMethods({ yapeNumber: "999742152" }), ["yape", "plin"]);
  assert.deepEqual(payMethods({ yapeNumber: "", ...BANK }), ["transferencia"]);
  assert.deepEqual(payMethods({ yapeNumber: "  " }), []);
});

test("payWords: los medios que acepta el consultorio, para «Separas con S/ 20 por …»", () => {
  assert.equal(payWords({ yapeNumber: "999742152" }), "Yape o Plin");
  assert.equal(payWords({ yapeNumber: "999742152", ...BANK }), "Yape, Plin o transferencia");
  assert.equal(payWords({ yapeNumber: "", ...BANK }), "transferencia");
  assert.equal(payWords({ yapeNumber: "" }), "Yape o Plin");
});

test("methodLabel: nombre para mostrar de cada medio", () => {
  assert.equal(methodLabel("yape"), "Yape");
  assert.equal(methodLabel("plin"), "Plin");
  assert.equal(methodLabel("transferencia"), "transferencia");
});

// ---------- Cuenta a medio llenar ----------

test("bankProblem: sin datos del banco no hay nada que revisar", () => {
  assert.equal(bankProblem({ bankName: "", bankAccount: "", bankCci: "", bankHolder: "" }), null);
  assert.equal(bankProblem(BANK), null);
});

test("bankProblem: dice qué falta, en el campo que falta", () => {
  assert.deepEqual(bankProblem({ ...BANK, bankName: "" }), { field: "bankName", message: "Escribe el banco de la cuenta." });
  assert.deepEqual(bankProblem({ ...BANK, bankAccount: "", bankCci: "" }), { field: "bankAccount", message: "Escribe el número de cuenta o el CCI." });
  assert.deepEqual(bankProblem({ ...BANK, bankHolder: " " }), { field: "bankHolder", message: "Escribe el titular de la cuenta." });
  assert.deepEqual(bankProblem({ bankName: "", bankAccount: "", bankCci: "00219111234567801255", bankHolder: "" }), { field: "bankName", message: "Escribe el banco de la cuenta." });
});
