import { cx } from "@/components/ui";

// Dibujos livianos de «Conoce tu tratamiento» para celulares: el corte de una muela y un implante,
// con la parte del paso resaltada. Pesan unos pocos KB y no necesitan 3D; el modelo 3D se abre si la persona lo pide.

const LAYER = "transition-opacity duration-500 motion-reduce:transition-none";
const on = (active: boolean) => cx(LAYER, active ? "opacity-100" : "opacity-25");
const edge = (active: boolean) => (active ? { stroke: "#ffffff", strokeWidth: 2.5, strokeLinejoin: "round" as const } : {});

const MOLAR = ["esmalte", "dentina", "pulpa", "raíces"];
const IMPLANT = ["tornillo", "pilar", "corona"];

export function TreatmentFigure({ topic, step, className }: { topic: "muela" | "implante"; step: number; className?: string }) {
  const names = topic === "muela" ? MOLAR : IMPLANT;
  const label = topic === "muela" ? `Corte de una muela, con ${names[step]} resaltado` : `Implante dental, con ${names[step] === "corona" ? "la corona resaltada" : `el ${names[step]} resaltado`}`;
  return (
    <svg viewBox="0 0 200 260" role="img" aria-label={label} className={className}>
      <rect x="22" y="132" width="156" height="124" rx="18" fill="#ffffff" opacity="0.06" />
      {topic === "muela" ? <Molar step={step} /> : <Implant step={step} />}
    </svg>
  );
}

function Molar({ step }: { step: number }) {
  return (
    <>
      <path className={on(step === 3)} {...edge(step === 3)} fill="#cfae74" d="M52 120C52 150 56 190 66 236C70 246 80 246 82 236C86 205 92 170 100 160C108 170 114 205 118 236C120 246 130 246 134 236C144 190 148 150 148 120Z" />
      <path className={on(step === 0)} {...edge(step === 0)} fill="#f3efe6" d="M48 124C40 100 38 70 46 52C52 38 62 30 74 32C84 34 92 44 100 44C108 44 116 34 126 32C138 30 148 38 154 52C162 70 160 100 152 124Z" />
      <path className={on(step === 1)} {...edge(step === 1)} fill="#e3c48d" d="M58 126C54 104 54 80 60 66C66 56 74 52 80 54C88 56 94 62 100 62C106 62 112 56 120 54C126 52 134 56 140 66C146 80 146 104 142 126Z" />
      <g className={on(step === 2)} {...edge(step === 2)} fill="#e86a86">
        <path d="M74 126C72 108 73 92 78 80C84 87 92 90 100 90C108 90 116 87 122 80C127 92 128 108 126 126C118 132 110 136 100 136C90 136 82 132 74 126Z" />
        <path d="M76 128C75 160 72 200 72 232L76 232C77 200 80 160 84 132Z" />
        <path d="M124 128C125 160 128 200 128 232L124 232C123 200 120 160 116 132Z" />
      </g>
    </>
  );
}

function Implant({ step }: { step: number }) {
  const threads = [154, 166, 178, 190, 202, 214];
  return (
    <>
      <path fill="#e86a86" opacity="0.3" d="M22 140C52 126 72 124 88 128H112C128 124 148 126 178 140V148H22Z" />
      <g className={on(step === 0)}>
        <path {...edge(step === 0)} fill="#b8c2d6" d="M88 142H112V222C112 234 106 242 100 244C94 242 88 234 88 222Z" />
        {threads.map((y) => (
          <path key={y} d={`M84 ${y}L116 ${y - 6}`} stroke="#8e9ab3" strokeWidth="3" strokeLinecap="round" />
        ))}
      </g>
      <path className={on(step === 1)} {...edge(step === 1)} fill="#d6dce8" d="M91 112H109L113 142H87Z" />
      <path className={on(step === 2)} {...edge(step === 2)} fill="#f3efe6" d="M66 114C60 94 60 66 70 54C78 46 88 46 100 52C112 46 122 46 130 54C140 66 140 94 134 114C122 120 78 120 66 114Z" />
    </>
  );
}
