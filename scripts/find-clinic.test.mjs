import { test } from "node:test";
import assert from "node:assert/strict";
import { findClinics } from "../src/modules/portal/find-clinic.ts";

const on = { portalPaciente: true };
const CLINICS = [
  { slug: "cuspide", name: "Cúspide Dental", district: "San Martín de Porres, Lima", features: on },
  { slug: "dental-norte", name: "Dental Norte", district: "Los Olivos, Lima", features: on },
  { slug: "arilua", name: "Arilua", district: "Los Olivos", features: on },
  { slug: "sin-portal", name: "Dental Sur", district: "Surco, Lima", features: { portalPaciente: false } },
];
const slugs = (q) => findClinics(CLINICS, q).map((c) => c.slug);

test("findClinics: con menos de 2 letras no muestra nada", () => {
  assert.deepEqual(slugs(""), []);
  assert.deepEqual(slugs(" c "), []);
});

test("findClinics: sin tildes ni mayúsculas, por nombre o distrito", () => {
  assert.deepEqual(slugs("cuspide"), ["cuspide"]);
  assert.deepEqual(slugs("SAN MARTIN"), ["cuspide"]);
  assert.deepEqual(slugs("olivos"), ["arilua", "dental-norte"]);
});

test("findClinics: cada palabra tiene que estar", () => {
  assert.deepEqual(slugs("dental olivos"), ["dental-norte"]);
  assert.deepEqual(slugs("dental miraflores"), []);
});

test("findClinics: primero los que empiezan con lo escrito", () => {
  assert.deepEqual(slugs("dental"), ["dental-norte", "cuspide"]);
});

test("findClinics: no muestra consultorios sin cuenta del paciente", () => {
  assert.deepEqual(slugs("surco"), []);
  assert.deepEqual(slugs("dental sur"), []);
});

test("findClinics: como mucho 8", () => {
  const many = Array.from({ length: 12 }, (_, i) => ({ slug: `c${i}`, name: `Dental ${i}`, district: "Lima", features: on }));
  assert.equal(findClinics(many, "dental").length, 8);
});
