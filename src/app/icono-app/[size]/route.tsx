import { ImageResponse } from "next/og";
import { MOLAR_CROSS_PATH, MOLAR_CROWN_PATH, MOLAR_CUSP_COLOR, molarMarkStyle } from "@/components/molar-mark";

// Íconos PNG del panel instalable (public/panel.webmanifest): la muela de GoDental sobre fondo claro.
// La muela ocupa el 64 % del lado, dentro de la zona segura de los íconos «maskable» (círculo del 80 %).
const SIZES = ["192", "512"];

export function generateStaticParams() {
  return SIZES.map((size) => ({ size }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ size: string }> }) {
  const { size } = await params;
  if (!SIZES.includes(size)) return new Response("No existe", { status: 404 });
  const px = Number(size);
  const mark = Math.round(px * 0.64);
  const { bg, cusp } = molarMarkStyle("godental");
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#f4f1ea" }}>
        <svg width={mark} height={mark} viewBox="0 0 48 48">
          <path d={MOLAR_CROWN_PATH} fill={bg} />
          <circle cx={cusp[0]} cy={cusp[1]} r={5.2} fill={MOLAR_CUSP_COLOR} />
          <path d={MOLAR_CROSS_PATH} stroke="#ffffff" strokeWidth={2.4} strokeLinecap="round" />
          <circle cx={24} cy={24} r={2.6} fill="#ffffff" />
        </svg>
      </div>
    ),
    { width: px, height: px },
  );
}
