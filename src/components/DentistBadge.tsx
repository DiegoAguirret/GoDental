import type { Dentist } from "@/core/types";
import { cx } from "./ui";

// Iniciales sin el «Dr.»/«Dra.»: «Dra. Ana Torres» → «AT».
export function dentistInitials(name: string) {
  const words = name.replace(/^(dra?|doctora?)\.?\s+/i, "").split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? "") + (words[1]?.[0] ?? "")).toUpperCase();
}

export const dentistColor = (d?: Pick<Dentist, "color">) => d?.color || "#64748b";

// Su foto en un círculo; sin foto, sus iniciales sobre su color.
export function DentistAvatar({ dentist, size = 40, className }: { dentist: Pick<Dentist, "name" | "color" | "photo">; size?: number; className?: string }) {
  if (dentist.photo)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- archivo ya comprimido al subirlo, de otro dominio
      <img src={dentist.photo} alt="" aria-hidden width={size} height={size} loading="lazy" className={cx("shrink-0 rounded-full object-cover object-top", className)} style={{ width: size, height: size }} />
    );
  return (
    <span
      aria-hidden
      className={cx("grid shrink-0 place-items-center rounded-full font-semibold text-white", className)}
      style={{ width: size, height: size, background: dentistColor(dentist), fontSize: Math.round(size * 0.38) }}
    >
      {dentistInitials(dentist.name)}
    </span>
  );
}

// Punto de color + nombre: así se reconoce a cada dentista en la agenda de un vistazo.
export function DentistTag({ dentist, className }: { dentist: Pick<Dentist, "name" | "color">; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5", className)}>
      <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: dentistColor(dentist) }} />
      {dentist.name}
    </span>
  );
}
