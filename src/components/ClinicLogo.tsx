import type { Clinic } from "@/core/types";
import { MolarMark } from "./teeth";

// Logo por defecto: la pieza del odontograma (cuadro de 5 caras), el símbolo con el que el dentista
// marca cada diente. Cada consultorio recibe una combinación distinta de caras pintadas según su nombre,
// así dos consultorios nunca comparten el mismo logo.
const FACES = {
  top: "2,2 46,2 33,15 15,15",
  right: "46,2 46,46 33,33 33,15",
  bottom: "15,33 33,33 46,46 2,46",
  left: "2,2 15,15 15,33 2,46",
  center: "15,15 33,15 33,33 15,33",
};
export type Face = keyof typeof FACES;

const PATTERNS: { blue: Face[]; pink: Face[] }[] = [
  { blue: ["top"], pink: ["center"] },
  { blue: ["left", "top"], pink: ["center"] },
  { blue: ["center"], pink: ["top", "bottom"] },
  { blue: ["right"], pink: ["center", "left"] },
  { blue: ["top", "bottom"], pink: ["center"] },
  { blue: ["center", "right"], pink: ["left"] },
];

function hash(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

export function LogoMark({ seed, size = 40, className }: { seed: string; size?: number; className?: string }) {
  return <MolarMark seed={seed} size={size || "100%"} className={className} />;
}

export function SquareMark({ seed, size = 40, className }: { seed: string; size?: number; className?: string }) {
  const p = PATTERNS[hash(seed) % PATTERNS.length];
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={className} aria-hidden>
      <rect x="0" y="0" width="48" height="48" rx="11" fill="#ffffff" />
      {(Object.keys(FACES) as Face[]).map((f) => (
        <polygon
          key={f}
          points={FACES[f]}
          fill={p.blue.includes(f) ? "#2442d4" : p.pink.includes(f) ? "#f2b8c0" : "#ffffff"}
          stroke="#152036"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}

// Logo del consultorio: el subido por el dueño o el generado + el nombre.
export function ClinicLogo({ clinic, size = 40, showName = true, invert = false, className = "" }: { clinic: Pick<Clinic, "name" | "slug" | "logoUrl">; size?: number; showName?: boolean; invert?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      {clinic.logoUrl ? (
        <img src={clinic.logoUrl} alt={showName ? "" : `Logo de ${clinic.name}`} style={{ height: size, width: "auto", maxWidth: size * 3 }} className="object-contain rounded-lg" />
      ) : (
        <MolarMark seed={clinic.slug || clinic.name} size={size} />
      )}
      {showName && <span className={`font-display font-bold leading-tight ${invert ? "text-white" : "text-ink"}`}>{clinic.name}</span>}
    </span>
  );
}

// El motivo suelto: una pieza del odontograma con las caras que se pidan pintadas.
export function Motif({ fill = {}, size = 24, stroke = "#152036", className, strokeWidth = 2.4 }: { fill?: Partial<Record<Face, string>>; size?: number | string; stroke?: string; className?: string; strokeWidth?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={className} aria-hidden>
      {(Object.keys(FACES) as Face[]).map((f) => (
        <polygon key={f} points={FACES[f]} fill={fill[f] ?? "transparent"} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />
      ))}
    </svg>
  );
}

export const FACE_ORDER: Face[] = ["top", "right", "bottom", "left", "center"];
