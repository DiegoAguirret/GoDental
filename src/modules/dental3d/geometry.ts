import * as THREE from "three";
import type { Tooth } from "./anatomy";

// Geometría hecha en código, en milímetros. Cada corona guarda en cada vértice a qué cara pertenece
// (oclusal, mesial, distal, vestibular, lingual) para pintarla y para saber qué cara se tocó.

export const SURFACES = ["O", "M", "D", "V", "L"] as const;
export type SurfaceKey = (typeof SURFACES)[number];

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const gauss = (a: number, b: number, sa: number, sb: number) => Math.exp(-((a * a) / (sa * sa) + (b * b) / (sb * sb)));

// Cúspides en coordenadas normalizadas de la cara oclusal: m = hacia mesial, b = hacia vestibular (−b = lingual).
type Cusp = { m: number; b: number; h: number; sm?: number; sb?: number };
function cuspsFor(t: Tooth): Cusp[] {
  const up = t.arch === "upper";
  if (t.kind === "molar") {
    if (t.primary && t.digit === 4) return [{ m: 0.3, b: 0.4, h: 0.9 }, { m: -0.35, b: 0.4, h: 0.75 }, { m: 0.1, b: -0.45, h: 1 }];
    return up
      ? [{ m: 0.42, b: 0.45, h: 0.95 }, { m: -0.42, b: 0.45, h: 0.85 }, { m: 0.38, b: -0.45, h: 1 }, { m: -0.45, b: -0.5, h: 0.7, sm: 0.3, sb: 0.3 }]
      : [{ m: 0.5, b: 0.45, h: 0.85 }, { m: -0.08, b: 0.5, h: 0.82 }, { m: -0.62, b: 0.2, h: 0.6, sm: 0.25, sb: 0.3 }, { m: 0.45, b: -0.45, h: 1 }, { m: -0.4, b: -0.45, h: 0.95 }];
  }
  if (t.kind === "premolar") {
    const lingual = up ? 0.9 : t.digit === 4 ? 0.45 : 0.8;
    return [{ m: 0, b: 0.45, h: 1, sm: 0.55, sb: 0.36 }, { m: 0, b: -0.45, h: lingual, sm: 0.5, sb: 0.34 }];
  }
  return [];
}

// Perfil del ancho de la corona según la altura (t = 0 cuello, 1 borde oclusal).
function profile(t: Tooth, y: number) {
  const anterior = t.kind === "incisor" || t.kind === "canine";
  const rimT = anterior ? 0.93 : 0.8;
  const u = y / t.h;
  if (u < 0) {
    // raíz corta escondida en la encía
    const k = clamp(-y / 3);
    return { md: (anterior ? 0.72 : 0.8) * (1 - 0.25 * k), bl: 0.88 * (1 - 0.22 * k) };
  }
  const cervMD = t.kind === "incisor" ? 0.68 : t.kind === "canine" ? 0.72 : 0.8;
  const peakMD = t.kind === "incisor" ? 0.85 : 0.45;
  let md: number;
  if (u < peakMD) md = cervMD + (1 - cervMD) * Math.sin(((u / peakMD) * Math.PI) / 2);
  else md = 1 - (t.kind === "incisor" ? 0.02 : 0.06) * smooth(peakMD, rimT, u);
  const rimBL = t.kind === "incisor" ? 0.28 : t.kind === "canine" ? 0.42 : 0.7;
  const peakBL = anterior ? 0.22 : 0.32;
  let bl: number;
  if (u < peakBL) bl = 0.88 + 0.12 * Math.sin(((u / peakBL) * Math.PI) / 2);
  else bl = 1 - (1 - rimBL) * Math.pow(smooth(peakBL, rimT, u), 1.3);
  return { md, bl, rim: rimT };
}

const SQUARE = { molar: 3.1, premolar: 2.7, canine: 2.8, incisor: 3.6 };

function shape(phi: number, n: number) {
  const c = Math.cos(phi), s = Math.sin(phi);
  return [Math.sign(c) * Math.pow(Math.abs(c), 2 / n), Math.sign(s) * Math.pow(Math.abs(s), 2 / n)];
}

function regionOf(x: number, z: number, halfW: number, halfD: number, mesial: 1 | -1, occlusal: boolean) {
  if (occlusal) return 0;
  const a = x / halfW, b = z / halfD;
  if (Math.abs(b) >= Math.abs(a)) return b >= 0 ? 3 : 4;
  return Math.sign(a) === mesial ? 1 : 2;
}

// Corona de una pieza en su sistema local: x a lo largo de la arcada, y hacia la punta, z hacia vestibular.
export function crownGeometry(t: Tooth, opts: { stub?: number } = {}) {
  const stub = opts.stub ?? 3; // raíz corta escondida en la encía (0 = la corona termina en el cuello)
  const S = 56; // segmentos alrededor
  const SIDE = 26; // anillos de los costados (desde la raíz escondida hasta el borde)
  const CAP = 16; // anillos de la cara oclusal
  const n = SQUARE[t.kind];
  const hw = t.w / 2, hd = t.d / 2;
  const rim = profile(t, t.h).rim ?? 0.8;
  const yRim = t.h * rim;
  const positions: number[] = [];
  const regions: number[] = [];
  const ring = (y: number, scaleMD: number, scaleBL: number, occl: (x: number, z: number, q: number) => number | null, q = 1) => {
    for (let i = 0; i < S; i++) {
      const [cx, cz] = shape((i / S) * Math.PI * 2, n);
      const x = cx * hw * scaleMD * q;
      const z = cz * hd * scaleBL * q;
      const yy = occl(x, z, q) ?? y;
      positions.push(x, yy, z);
      regions.push(regionOf(x, z, hw * scaleMD, hd * scaleBL, t.mesial, q < 0.62));
    }
  };

  // costados
  for (let r = 0; r <= SIDE; r++) {
    const y = -stub + ((yRim + stub) * r) / SIDE;
    const p = profile(t, y);
    ring(y, p.md, p.bl, () => null);
  }
  // cara oclusal o borde incisal
  const pr = profile(t, yRim);
  const cusps = cuspsFor(t);
  const anterior = t.kind === "incisor" || t.kind === "canine";
  const top = (x: number, z: number, q: number) => {
    const m = (x / (hw * pr.md)) * t.mesial; // −1..1, positivo hacia mesial
    const b = z / (hd * pr.bl); // positivo hacia vestibular
    let y = yRim + t.h * (anterior ? 0.05 : 0.04) * Math.sqrt(1 - Math.pow(q, 6));
    if (t.kind === "canine") {
      y += t.h * 0.16 * gauss(m, b - 0.1, 0.5, 0.9); // punta
      y += t.h * 0.05 * (1 - Math.abs(m)) * gauss(0, b, 1, 0.7); // aristas
    } else if (t.kind === "incisor") {
      y += t.h * 0.015 * (1 - m * m);
    } else {
      for (const c of cusps) y += t.h * 0.22 * c.h * gauss(m - c.m, b - c.b, c.sm ?? 0.36, c.sb ?? 0.36);
      y -= t.h * 0.06 * gauss(m, b, 0.32, 0.3); // fosa central
      const groove = t.kind === "premolar" ? Math.abs(b) : Math.min(Math.abs(m), Math.abs(b));
      y -= t.h * 0.035 * Math.exp(-Math.pow(groove / 0.07, 2)) * smooth(0.95, 0.4, q); // surcos
      y += t.h * 0.03 * smooth(0.55, 0.85, Math.abs(m)) * smooth(1, 0.7, q); // rebordes marginales
    }
    return y;
  };
  for (let k = 1; k <= CAP; k++) {
    const q = 1 - k / (CAP + 1);
    ring(yRim, pr.md, pr.bl, top, q);
  }
  // centro de la cara oclusal y fondo
  positions.push(0, top(0, 0, 0), 0);
  regions.push(0);
  positions.push(0, -stub, 0);
  regions.push(1);

  const rings = SIDE + 1 + CAP;
  const idx: number[] = [];
  for (let r = 0; r < rings - 1; r++) {
    for (let i = 0; i < S; i++) {
      const a = r * S + i, b = r * S + ((i + 1) % S), c = (r + 1) * S + i, d = (r + 1) * S + ((i + 1) % S);
      idx.push(a, c, b, b, c, d);
    }
  }
  const center = rings * S, bottom = center + 1, last = (rings - 1) * S;
  for (let i = 0; i < S; i++) {
    idx.push(last + i, center, last + ((i + 1) % S));
    idx.push(i, (i + 1) % S, bottom);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("region", new THREE.Float32BufferAttribute(regions, 1));
  g.setAttribute("color", new THREE.Float32BufferAttribute(new Array(regions.length * 3).fill(1), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Matriz que lleva la pieza de su sistema local a la boca.
export function toothMatrix(t: Tooth) {
  const m = new THREE.Matrix4();
  m.makeBasis(new THREE.Vector3(...t.axes.x), new THREE.Vector3(...t.axes.y), new THREE.Vector3(...t.axes.z));
  m.setPosition(...t.pos);
  return m;
}

// ---------- Encía, paladar y base de yeso (como un modelo de estudio) ----------

interface Sample {
  x: number;
  z: number;
  nx: number;
  nz: number;
  cej: number;
  hw: number;
  bump: number;
}

function sampleArch(teeth: Tooth[], count: number): Sample[] {
  const ends = (a: Tooth, b: Tooth) => {
    const dx = a.pos[0] - b.pos[0], dz = a.pos[2] - b.pos[2];
    const l = Math.hypot(dx, dz) || 1;
    const k = a.w / 2 + 3.2;
    return new THREE.Vector3(a.pos[0] + (dx / l) * k, 0, a.pos[2] + (dz / l) * k);
  };
  const pts = [ends(teeth[0], teeth[1]), ...teeth.map((t) => new THREE.Vector3(t.pos[0], 0, t.pos[2])), ends(teeth[teeth.length - 1], teeth[teeth.length - 2])];
  const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
  const len = curve.getLength();
  // límites entre dientes (para las papilas), en fracción del largo
  const along = pts.map((_, i) => i / (pts.length - 1)); // en una Catmull-Rom cada punto cae en t = i/(n−1)
  const bounds: number[] = [];
  for (let i = 1; i < teeth.length; i++) bounds.push((along[i] + along[i + 1]) / 2);
  const cx = teeth.reduce((a, t) => a + t.pos[0], 0) / teeth.length;
  const cz = teeth.reduce((a, t) => a + t.pos[2], 0) / teeth.length;
  const out: Sample[] = [];
  for (let i = 0; i < count; i++) {
    const u = i / (count - 1);
    const p = curve.getPoint(u);
    const tg = curve.getTangent(u);
    let nx = tg.z, nz = -tg.x;
    if ((p.x - cx) * nx + (p.z - cz) * nz < 0) {
      nx = -nx;
      nz = -nz;
    }
    // pieza más cercana para tomar su cuello y su grosor
    const f = u * (pts.length - 1) - 1;
    const i0 = clamp(Math.floor(f), 0, teeth.length - 1);
    const i1 = clamp(i0 + 1, 0, teeth.length - 1);
    const k = clamp(f - i0);
    const a = teeth[i0], b = teeth[i1];
    const cej = a.pos[1] + (b.pos[1] - a.pos[1]) * k;
    const hw = (a.d + (b.d - a.d) * k) / 2 + 2.3;
    const dist = Math.min(...bounds.map((bb) => Math.abs(bb - u))) * len;
    out.push({ x: p.x, z: p.z, nx, nz, cej, hw, bump: Math.exp(-Math.pow(dist / 1.7, 2)) * (f > -0.4 && f < teeth.length - 0.6 ? 1 : 0) });
  }
  return out;
}

// Tapa plana con vértices propios (así su sombreado es plano y no se mezcla con la curva de al lado).
// `pts` es el contorno en 3D y `out` hacia dónde mira la cara.
function addCap(pos: number[], idx: number[], pts: number[][], out: THREE.Vector3) {
  const e1 = new THREE.Vector3(0, 1, 0).cross(out).normalize();
  const contour = pts.map((p) => new THREE.Vector2(p[0] * e1.x + p[2] * e1.z, p[1]));
  const tris = THREE.ShapeUtils.triangulateShape(contour, []);
  if (!tris.length) return;
  const first = pos.length / 3;
  for (const p of pts) pos.push(p[0], p[1], p[2]);
  const [a, b, c] = tris[0];
  const A = new THREE.Vector3().fromArray(pts[a]);
  const n = new THREE.Vector3().fromArray(pts[b]).sub(A).cross(new THREE.Vector3().fromArray(pts[c]).sub(A));
  const flip = n.dot(out) < 0;
  for (const [i, j, k] of tris) {
    if (flip) idx.push(first + i, first + k, first + j);
    else idx.push(first + i, first + j, first + k);
  }
}

// Sección de la encía: u de −1 (lingual) a +1 (vestibular), dy hacia la cara oclusal.
const GUM_PROFILE: [number, number][] = [[-1.32, -1], [-1.22, -0.55], [-1.08, -0.3], [-0.98, -0.13], [-0.86, -0.035], [-0.6, 0], [0, 0.01], [0.6, 0], [0.86, -0.035], [0.98, -0.13], [1.08, -0.3], [1.22, -0.55], [1.32, -1]];

export function gumGeometry(teeth: Tooth[], up: 1 | -1, depth = 10) {
  const S = sampleArch(teeth, 240);
  const baseLevel = up > 0 ? Math.min(...S.map((s) => s.cej)) - depth : Math.max(...S.map((s) => s.cej)) + depth;
  const P = GUM_PROFILE.length;
  const pos: number[] = [];
  for (const s of S) {
    const top = s.cej + up * (1.1 + 2.4 * s.bump);
    for (const [u, dy] of GUM_PROFILE) {
      const y = dy <= -0.99 ? baseLevel : top + up * dy * depth;
      pos.push(s.x + s.nx * u * s.hw, y, s.z + s.nz * u * s.hw);
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < S.length - 1; i++) {
    for (let j = 0; j < P - 1; j++) {
      const a = i * P + j, b = a + 1, c = a + P, d = c + 1;
      if (up > 0) idx.push(a, c, b, b, c, d);
      else idx.push(a, b, c, b, d, c);
    }
  }
  // extremos de atrás: corte recto y macizo, como un modelo de yeso recortado
  for (const end of [0, S.length - 1]) {
    const nb = end === 0 ? 1 : S.length - 2;
    const out = new THREE.Vector3(S[end].x - S[nb].x, 0, S[end].z - S[nb].z).normalize();
    const pts: number[][] = [];
    for (let j = 0; j < P; j++) pts.push(pos.slice((end * P + j) * 3, (end * P + j) * 3 + 3));
    addCap(pos, idx, pts, out);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();

  // paladar (solo arriba): bóveda que une el borde interno de la encía de un lado con el del otro
  let palate: THREE.BufferGeometry | null = null;
  if (up < 0) {
    const half = Math.floor(S.length / 2);
    const M = 24;
    const pp: number[] = [];
    const inner = (s: Sample) => {
      const [u, dy] = GUM_PROFILE[4];
      return [s.x + s.nx * u * s.hw, s.cej + up * (1.1 + 2.4 * s.bump) + up * dy * depth, s.z + s.nz * u * s.hw];
    };
    for (let i = 0; i < half; i++) {
      const A = inner(S[i]), B = inner(S[S.length - 1 - i]);
      const backness = 1 - i / half;
      const vault = Math.min(depth - 1.2, 4 + 9 * Math.sqrt(backness));
      for (let k = 0; k <= M; k++) {
        const t = k / M;
        pp.push(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t - up * vault * Math.sin(Math.PI * t), A[2] + (B[2] - A[2]) * t);
      }
    }
    const pi: number[] = [];
    for (let i = 0; i < half - 1; i++) {
      for (let k = 0; k < M; k++) {
        const a = i * (M + 1) + k, b = a + 1, c = a + M + 1, d = c + 1;
        pi.push(a, b, c, b, d, c);
      }
    }
    // pared de atrás: rellena el espacio entre la bóveda y la base (visto por detrás no queda hueco)
    const row = (i: number) => Array.from({ length: M + 1 }, (_, k) => pp.slice((i * (M + 1) + k) * 3, (i * (M + 1) + k) * 3 + 3));
    const back = row(0), next = row(1);
    const mid = (r: number[][]) => r[M >> 1];
    const out = new THREE.Vector3(mid(back)[0] - mid(next)[0], 0, mid(back)[2] - mid(next)[2]).normalize();
    const A = back[0], B = back[M];
    addCap(pp, pi, [...back, [B[0], baseLevel, B[2]], [A[0], baseLevel, A[2]]], out);
    palate = new THREE.BufferGeometry();
    palate.setAttribute("position", new THREE.Float32BufferAttribute(pp, 3));
    palate.setIndex(pi);
    palate.computeVertexNormals();
  }

  // base de yeso: la silueta exterior de la arcada, cerrada atrás, como un modelo recortado
  // contorno: todo el borde vestibular y, atrás, las esquinas linguales (así la base cubre los extremos de la encía)
  const at = (s: Sample, u: number) => [s.x + s.nx * u * s.hw, s.z + s.nz * u * s.hw];
  const outer = [...S.map((s) => at(s, 1.42)), at(S[S.length - 1], -1.42), at(S[0], -1.42)];
  const shapeGeo = new THREE.Shape(outer.map(([x, z]) => new THREE.Vector2(x, -z)));
  const thick = 7;
  const base = new THREE.ExtrudeGeometry(shapeGeo, { depth: thick, bevelEnabled: true, bevelThickness: 0.7, bevelSize: 0.7, bevelSegments: 3, curveSegments: 4 });
  base.rotateX(-Math.PI / 2);
  base.translate(0, up > 0 ? baseLevel - thick : baseLevel, 0);

  return { gum: g, palate, base, baseLevel, bottom: up > 0 ? baseLevel - thick - 0.7 : baseLevel + thick + 0.7 };
}
