// Pruebas del CSV que baja «Tus datos». Correr con: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { csvCell, toCsv } from "../src/core/csv.ts";

test("una celda simple queda igual, con tildes y ñ", () => {
  assert.equal(csvCell("Muñoz"), "Muñoz");
  assert.equal(csvCell("Odontología"), "Odontología");
});

test("números y vacíos", () => {
  assert.equal(csvCell(80), "80");
  assert.equal(csvCell(0), "0");
  assert.equal(csvCell(undefined), "");
  assert.equal(csvCell(""), "");
});

test("comillas y comas van entre comillas, con las comillas duplicadas", () => {
  assert.equal(csvCell('Dijo "hola", y se fue'), '"Dijo ""hola"", y se fue"');
  assert.equal(csvCell("Lima, Perú"), '"Lima, Perú"');
});

test("un salto de línea dentro de una nota queda en una sola celda", () => {
  assert.equal(csvCell("línea 1\nlínea 2"), '"línea 1\nlínea 2"');
  assert.equal(csvCell("línea 1\r\nlínea 2"), '"línea 1\r\nlínea 2"');
});

test("un texto que empieza como fórmula no se ejecuta en Excel", () => {
  assert.equal(csvCell("=HYPERLINK(1)"), "'=HYPERLINK(1)");
  assert.equal(csvCell("+51 999"), "'+51 999");
  assert.equal(csvCell("-5"), "'-5");
  assert.equal(csvCell("@SUMA(A1)"), "'@SUMA(A1)");
  assert.equal(csvCell("\t=1"), "'\t=1");
  // Protegida y además con coma: primero el apóstrofo, luego las comillas.
  assert.equal(csvCell("=1,2"), "\"'=1,2\"");
});

test("los números negativos de verdad no se tocan", () => {
  assert.equal(csvCell(-5), "-5");
});

test("toCsv: BOM, encabezados, filas y fin de línea de Windows", () => {
  const out = toCsv([{ label: "DNI", value: (r) => r.dni }], [{ dni: "45678912" }]);
  assert.equal(out, "﻿DNI\r\n45678912\r\n");
});

test("toCsv: varias columnas separadas por coma y encabezados protegidos", () => {
  const out = toCsv(
    [
      { label: "Paciente", value: (r) => r.name },
      { label: "Monto (S/)", value: (r) => r.amount },
      { label: "Nota", value: (r) => r.note },
    ],
    [
      { name: "Ana Muñoz", amount: 120, note: undefined },
      { name: "Luis Pérez", amount: 0, note: "Paga, el viernes" },
    ],
  );
  assert.equal(out, "﻿Paciente,Monto (S/),Nota\r\nAna Muñoz,120,\r\nLuis Pérez,0,\"Paga, el viernes\"\r\n");
});

test("toCsv sin filas deja solo los encabezados", () => {
  assert.equal(toCsv([{ label: "DNI", value: () => "" }], []), "﻿DNI\r\n");
});
