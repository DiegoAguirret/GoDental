// Anatomía dental a escala real (milímetros) y disposición de las arcadas en la boca.
// Medidas promedio de corona (Wheeler): ancho mesio-distal, profundidad vestíbulo-lingual y alto cervico-oclusal.
// Ejes del mundo: X hacia la izquierda del paciente, Y hacia arriba, Z hacia adelante (hacia quien mira de frente).

export type Arch = "upper" | "lower";
export type Kind = "incisor" | "canine" | "premolar" | "molar";
export type Dentition = "adulto" | "nino";

type Dims = Record<number, [number, number, number]>; // dígito → [ancho, profundidad, alto]

const PERMANENT: Record<Arch, Dims> = {
  upper: { 1: [8.5, 7, 10.5], 2: [6.5, 6, 9], 3: [7.5, 8, 10], 4: [7, 9, 8.5], 5: [6.5, 9, 8], 6: [10, 11, 7.5], 7: [9, 11, 7], 8: [8.5, 10, 6.5] },
  lower: { 1: [5, 6, 9], 2: [5.5, 6.5, 9.5], 3: [7, 7.5, 11], 4: [7, 7.5, 8.5], 5: [7, 8, 8], 6: [11, 10.5, 7.5], 7: [10.5, 10, 7], 8: [10, 9.5, 7] },
};
const PRIMARY: Record<Arch, Dims> = {
  upper: { 1: [6.5, 5, 6], 2: [5.2, 4.2, 5.6], 3: [7, 7, 6.5], 4: [7.3, 8.5, 5.1], 5: [8.2, 10, 5.7] },
  lower: { 1: [4.2, 4, 5], 2: [4.5, 4.2, 5.2], 3: [5, 5, 6], 4: [7.7, 7, 6], 5: [9.9, 8.7, 5.5] },
};

// Inclinación de la corona en grados (+ hacia vestibular, − hacia lingual). Da el perfil real visto de lado.
const INCLINATION: Record<Arch, Record<number, number>> = {
  upper: { 1: 17, 2: 13, 3: 8, 4: 2, 5: 2, 6: 4, 7: 6, 8: 6 },
  lower: { 1: 4, 2: 4, 3: 2, 4: -6, 5: -10, 6: -14, 7: -18, 8: -20 },
};

// Dónde queda el centro del primer molar (o segundo de leche) respecto de la línea media y de los incisivos.
const TARGET: Record<Dentition, Record<Arch, { depth: number; x: number; front: number; molar: number }>> = {
  adulto: { upper: { depth: 24.5, x: 25, front: 1, molar: 6 }, lower: { depth: 22, x: 22.5, front: 0, molar: 6 } },
  nino: { upper: { depth: 18.5, x: 19.5, front: 2, molar: 5 }, lower: { depth: 16.5, x: 17.5, front: 0, molar: 5 } },
};

export interface Tooth {
  n: string; // número FDI
  arch: Arch;
  digit: number;
  kind: Kind;
  primary: boolean;
  w: number;
  d: number;
  h: number;
  pos: [number, number, number]; // centro del cuello (unión con la encía), en mm
  axes: { x: [number, number, number]; y: [number, number, number]; z: [number, number, number] }; // y = hacia la punta, z = vestibular
  mesial: 1 | -1; // hacia qué lado del eje x local está la cara mesial
  s: number; // posición a lo largo de la arcada (mm desde la distal derecha)
}

export function kindOf(digit: number, primary: boolean): Kind {
  if (digit <= 2) return "incisor";
  if (digit === 3) return "canine";
  if (primary) return "molar";
  return digit <= 5 ? "premolar" : "molar";
}

// Forma de la arcada: z = −c·|x|^P. Con P > 2 el frente es más plano y los costados más rectos, como en la boca.
const P = 2.6;
const curveZ = (c: number, x: number) => -c * Math.pow(Math.abs(x), P);

// Coloca las coronas una tras otra como cuerdas de la curva: cada pieza toca a la siguiente en un punto de la arcada.
function chordPlace(c: number, widths: number[]) {
  const out: { x0: number; x1: number }[] = [];
  let x0 = 0;
  for (const w of widths) {
    let lo = x0, hi = x0 + w;
    for (let i = 0; i < 40; i++) {
      const m = (lo + hi) / 2;
      if (Math.hypot(m - x0, curveZ(c, m) - curveZ(c, x0)) < w) lo = m;
      else hi = m;
    }
    out.push({ x0, x1: (lo + hi) / 2 });
    x0 = (lo + hi) / 2;
  }
  return out;
}

const norm = (v: number[]) => {
  const l = Math.hypot(...v) || 1;
  return v.map((a) => a / l) as [number, number, number];
};
const cross = (a: number[], b: number[]): [number, number, number] => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export function layoutArch(arch: Arch, dentition: Dentition = "adulto"): Tooth[] {
  const primary = dentition === "nino";
  const dims = (primary ? PRIMARY : PERMANENT)[arch];
  const digits = Object.keys(dims).map(Number);
  const t = TARGET[dentition][arch];
  const widths = digits.map((d) => dims[d][0]);
  const centerS = (i: number) => widths.slice(0, i).reduce((a, b) => a + b, 0) + widths[i] / 2;

  // Curva que deja el primer molar a la profundidad real; luego un ajuste leve de ancho atrás.
  const depthAt = (c: number) => {
    const ch = chordPlace(c, widths)[t.molar - 1];
    return -(curveZ(c, ch.x0) + curveZ(c, ch.x1)) / 2;
  };
  let lo = 0.0005, hi = 0.2;
  for (let i = 0; i < 50; i++) {
    const c = (lo + hi) / 2;
    if (depthAt(c) < t.depth) lo = c;
    else hi = c;
  }
  const c = (lo + hi) / 2;
  const chords = chordPlace(c, widths);
  const mol = chords[t.molar - 1];
  const sx = Math.min(1.15, Math.max(0.88, t.x / ((mol.x0 + mol.x1) / 2)));

  const up: [number, number, number] = arch === "lower" ? [0, 1, 0] : [0, -1, 0];
  const half = digits.map((digit, i) => {
    const [w, d, h] = dims[digit];
    return { digit, ch: chords[i], w, d, h, s: centerS(i) };
  });
  const total = widths.reduce((a, b) => a + b, 0);

  const out: Tooth[] = [];
  for (const side of [-1, 1] as const) {
    // side −1 = derecha del paciente (cuadrantes 1/4, 5/8), +1 = izquierda (2/3, 6/7)
    const quadrant = arch === "upper" ? (side < 0 ? 1 : 2) : side < 0 ? 4 : 3;
    const q = primary ? quadrant + 4 : quadrant;
    for (const p of half) {
      // el ajuste de ancho se aplica sobre todo atrás: adelante los incisivos quedan en contacto
      const k = Math.min(1, Math.max(0, (p.digit - 2) / 4));
      const stretch = 1 + (sx - 1) * k;
      const ax0 = p.ch.x0 * stretch, ax1 = p.ch.x1 * stretch;
      const x = side * (ax0 + ax1) / 2;
      const z = t.front + (curveZ(c, p.ch.x0) + curveZ(c, p.ch.x1)) / 2;
      const dzdx = (side * (curveZ(c, p.ch.x1) - curveZ(c, p.ch.x0))) / (ax1 - ax0); // dirección de la cuerda
      const outward = norm([-dzdx, 0, 1]);
      const kind = kindOf(p.digit, primary);
      const incl = ((primary ? 0.5 : 1) * INCLINATION[arch][p.digit] * Math.PI) / 180;
      // base: y hacia la punta de la corona, z hacia vestibular, x = y × z
      let ay = up;
      let az = outward;
      const ax = cross(ay, az);
      // inclinación alrededor del eje x local
      ay = norm(ay.map((v, k) => v * Math.cos(incl) + az[k] * Math.sin(incl)));
      az = norm(cross(ax, ay));
      const overbite = arch === "upper" && p.digit <= 3 ? (primary ? 1.4 : 2.4) : 0;
      const y = arch === "lower" ? -p.h * 0.97 : p.h * 0.97 + 0.4 - overbite;
      const towardMid = -Math.sign(x || side);
      out.push({
        n: `${q}${p.digit}`,
        arch,
        digit: p.digit,
        kind,
        primary,
        w: p.w,
        d: p.d,
        h: p.h,
        pos: [x, y, z],
        axes: { x: ax, y: ay, z: az },
        mesial: ax[0] * towardMid >= 0 ? 1 : -1,
        s: side < 0 ? total - p.s : total + p.s,
      });
    }
  }
  return out.sort((a, b) => a.s - b.s);
}
