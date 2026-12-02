import { MolarMark } from "./teeth";
import { cx } from "./ui";

// Marca del producto (GoDental). Cada consultorio tiene la suya; esta es la del sistema.
export function GoDentalLogo({ size = 34, invert = false, className }: { size?: number; invert?: boolean; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-2.5 font-display font-extrabold tracking-[-0.03em]", invert ? "text-white" : "text-ink", className)}>
      <MolarMark seed="godental" size={size} />
      <span className="text-[1.25em] leading-none">
        Go<span className={invert ? "text-[#f2b8c0]" : "text-carbon"}>Dental</span>
      </span>
    </span>
  );
}
