// Buscador de «Mi cuenta de paciente» (/paciente sin consultorio): el paciente escribe el nombre o el distrito
// de su consultorio y entra a su cuenta ahí. Sin tildes ni mayúsculas; solo consultorios con la cuenta del paciente.
import type { Clinic } from "@/core/types";

type Findable = Pick<Clinic, "slug" | "name" | "district"> & { features: Partial<Clinic["features"]> };

const MIN = 2;
const LIMIT = 8;

const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export function findClinics<T extends Findable>(clinics: T[], query: string, limit = LIMIT): T[] {
  const q = plain(query);
  if (q.length < MIN) return [];
  const words = q.split(/\s+/);
  return clinics
    .filter((c) => c.features.portalPaciente)
    .filter((c) => {
      const text = plain(`${c.name} ${c.district} ${c.slug}`);
      return words.every((w) => text.includes(w));
    })
    .sort((a, b) => Number(plain(b.name).startsWith(q)) - Number(plain(a.name).startsWith(q)) || a.name.localeCompare(b.name, "es"))
    .slice(0, limit);
}
