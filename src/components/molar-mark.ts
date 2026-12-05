// Geometría de la marca de muela (sistema de 48x48), sin React ni "use client":
// la usan MolarMark (teeth.tsx) en el navegador y el ícono de la app (/icono-app) en el servidor.

// Corona de una muela vista desde arriba: cuatro cúspides con sus surcos.
export const MOLAR_CROWN_PATH = "M14 6.5C19 4.6 21 8.6 24 8.6S29 4.6 34 6.5C41.2 9 43.4 16 41.4 21c-1.2 3-1.2 3 0 6 2 5-.2 12-7.4 14.5-5 1.9-7-2.1-10-2.1s-5 4-10 2.1C6.8 39 4.6 32 6.6 27c1.2-3 1.2-3 0-6C4.6 16 6.8 9 14 6.5Z";
export const MOLAR_CROSS_PATH = "M24 12.5v8M24 27.5v8M12.5 24h8M27.5 24h8";
export const MOLAR_CUSP_COLOR = "#d8c3a0";

// El color de fondo y la cúspide resaltada cambian según el nombre, así cada consultorio tiene la suya.
export function molarMarkStyle(seed: string): { bg: string; cusp: [number, number] } {
  let h = 7;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const bg = ["#2442d4", "#0e1a2e", "#1c36a8"][h % 3];
  const cusp = ([[15.6, 15.6], [32.4, 15.6], [15.6, 32.4], [32.4, 32.4]] as [number, number][])[(h >> 2) % 4];
  return { bg, cusp };
}
