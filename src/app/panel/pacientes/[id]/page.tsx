import { PatientFile } from "@/modules/panel/PatientFile";

// Página de servidor: el parámetro se resuelve dentro del Suspense del panel.
export default function FichaRoute({ params }: { params: Promise<{ id: string }> }) {
  return <PatientFile params={params} />;
}
