// CSV para «Tus datos»: se abre directo en Excel con tildes (BOM UTF-8) y sin ejecutar fórmulas.
// Sin imports, para que `node --test` lo cargue tal cual (scripts/csv.test.mjs).

export type CsvColumn<T> = { label: string; value: (row: T) => string | number | undefined };

// Un texto que empieza con estos caracteres Excel lo lee como fórmula (inyección de fórmulas);
// se le antepone un apóstrofo para que quede como texto.
const FORMULA_START = /^[=+\-@\t\r]/;

export function csvCell(v: string | number | undefined): string {
  if (v === undefined || v === null) return "";
  if (typeof v === "number") return String(v);
  let s = v;
  if (FORMULA_START.test(s)) s = "'" + s;
  if (/[",\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
}

export function toCsv<T>(columns: CsvColumn<T>[], rows: T[]): string {
  const line = (cells: (string | number | undefined)[]) => cells.map(csvCell).join(",") + "\r\n";
  return "﻿" + line(columns.map((c) => c.label)) + rows.map((r) => line(columns.map((c) => c.value(r)))).join("");
}
