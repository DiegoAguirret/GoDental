"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import type { ChartState, ToothState } from "@/core/types";
import { Studio, canvasProps, frameloop } from "@/modules/site/three/Stage";
import { layoutArch, type Dentition, type Tooth } from "./anatomy";
import { SURFACES, crownGeometry, gumGeometry, toothMatrix, type SurfaceKey } from "./geometry";

// Modelo de estudio dental en 3D, a escala (1 unidad = 10 mm): dientes, encía, paladar y base de yeso.

export type View = "mordida" | "superior" | "inferior";
export type Interaction = "none" | "tooth" | "surface";

export interface Orbit {
  az: number; // giro horizontal (rad)
  el: number; // altura de la cámara (rad)
  zoom: number;
  lastUser: number; // última vez que la persona movió el modelo (ms)
}

export interface SceneProps {
  dentition: Dentition;
  view: View;
  open: boolean;
  chart: ChartState;
  selected: string | null;
  hovered: { n: string; s: SurfaceKey | null } | null;
  interaction: Interaction;
  labels: boolean;
  active?: boolean; // false = fuera de pantalla: no se dibuja
  orbit: RefObject<Orbit>;
  onHover: (n: string | null, s: SurfaceKey | null) => void;
  onPick: (n: string, s: SurfaceKey) => void;
}

const MM = 0.1;
const COLOR: Record<string, [number, number, number]> = {
  base: [1, 1, 1],
  caries: [0.84, 0.19, 0.19],
  restauracion: [0.17, 0.3, 0.86],
  corona: [0.82, 0.86, 1],
  implante: [0.9, 0.92, 0.97],
  extraccion: [1, 0.72, 0.72],
  endodoncia: [0.4, 0.5, 0.95],
  hover: [0.52, 0.64, 1],
};
const mix = (a: number[], b: number[], k: number) => a.map((v, i) => v + (b[i] - v) * k) as [number, number, number];

function paint(g: THREE.BufferGeometry, st: ToothState | undefined, hoverSurface: SurfaceKey | null, hoverAll: boolean) {
  const reg = g.getAttribute("region");
  const col = g.getAttribute("color");
  for (let i = 0; i < reg.count; i++) {
    const s = SURFACES[reg.getX(i)];
    let c = COLOR.base;
    if (st?.whole && st.whole !== "endodoncia" && st.whole !== "ausente") c = COLOR[st.whole];
    const sc = st?.surfaces?.[s];
    if (sc) c = COLOR[sc];
    if (st?.whole === "endodoncia" && s === "O") c = COLOR.endodoncia;
    if (hoverAll) c = mix(c, COLOR.hover, 0.3);
    else if (hoverSurface === s) c = mix(c, COLOR.hover, 0.5);
    col.setXYZ(i, c[0], c[1], c[2]);
  }
  col.needsUpdate = true;
}

// Número FDI dibujado en una textura (sin elementos HTML encima del lienzo).
const labelCache = new Map<string, THREE.SpriteMaterial>();
function labelMaterial(n: string, active: boolean) {
  const key = n + (active ? "*" : "");
  let m = labelCache.get(key);
  if (!m) {
    const c = document.createElement("canvas");
    c.width = 96;
    c.height = 56;
    const g = c.getContext("2d")!;
    g.fillStyle = active ? "#2442d4" : "rgba(255,255,255,0.92)";
    g.beginPath();
    g.roundRect(6, 6, 84, 44, 12);
    g.fill();
    g.fillStyle = active ? "#ffffff" : "#0e1a2e";
    g.font = "700 30px system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(n, 48, 30);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    m = new THREE.SpriteMaterial({ map: tex, depthWrite: false, depthTest: false });
    labelCache.set(key, m);
  }
  return m;
}

function ToothMesh({ t, st, hovered, hoverSurface, selected, interaction, labels, onHover, onPick }: { t: Tooth; st?: ToothState; hovered: boolean; hoverSurface: SurfaceKey | null; selected: boolean; interaction: Interaction; labels: boolean; onHover: SceneProps["onHover"]; onPick: SceneProps["onPick"] }) {
  const mesh = useRef<THREE.Mesh>(null);
  const geo = useMemo(() => crownGeometry(t), [t]);
  const matrix = useMemo(() => toothMatrix(t), [t]);
  const enamel = useMemo(() => new THREE.MeshPhysicalMaterial({ color: "#f6f1e7", vertexColors: true, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.16, sheen: 0.3, sheenColor: new THREE.Color("#ffffff") }), []);
  const label = useMemo(() => new THREE.Vector3(0, -1.5, 0).applyMatrix4(matrix).add(new THREE.Vector3(...t.axes.z).multiplyScalar(t.d / 2 + 5)), [matrix, t]);
  const ghost = useMemo(() => new THREE.MeshPhysicalMaterial({ color: "#c8d2ea", transparent: true, opacity: 0.14, depthWrite: false }), []);
  const absent = st?.whole === "ausente";

  useEffect(() => {
    const g = mesh.current?.geometry;
    if (g) paint(g, st, hovered ? hoverSurface : null, hovered && interaction === "tooth");
  }, [st, hovered, hoverSurface, interaction]);

  useFrame(() => {
    const m = mesh.current;
    if (!m || absent) return;
    const mat = m.material as THREE.MeshPhysicalMaterial;
    const target = selected ? 0.6 : hovered ? 0.2 : 0;
    mat.emissive.set(selected ? "#2442d4" : "#3b5bff");
    mat.emissiveIntensity = THREE.MathUtils.lerp(mat.emissiveIntensity, target, 0.2);
  });

  if (absent && interaction !== "surface") return null;
  const surfaceAt = (e: ThreeEvent<PointerEvent | MouseEvent>): SurfaceKey => {
    const a = e.face?.a ?? 0;
    return SURFACES[(e.object as THREE.Mesh).geometry.getAttribute("region").getX(a)];
  };
  const events =
    interaction === "none"
      ? {}
      : {
          onPointerMove: (e: ThreeEvent<PointerEvent>) => {
            e.stopPropagation();
            onHover(t.n, interaction === "surface" && !absent ? surfaceAt(e) : null);
          },
          onPointerOut: () => onHover(null, null),
          onClick: (e: ThreeEvent<MouseEvent>) => {
            e.stopPropagation();
            onPick(t.n, absent ? "O" : surfaceAt(e));
          },
        };

  return (
    <group>
      <mesh ref={mesh} geometry={geo} material={absent ? ghost : enamel} matrixAutoUpdate={false} matrix={matrix} {...events} />
      {st?.whole === "implante" && (
        <mesh matrixAutoUpdate={false} matrix={matrix}>
          <torusGeometry args={[Math.min(t.w, t.d) * 0.42, 0.45, 12, 40]} />
          <meshPhysicalMaterial color="#c9ced8" metalness={0.8} roughness={0.25} />
        </mesh>
      )}
      {labels && <sprite position={label} renderOrder={10} scale={[5.4, 3.15, 1]} material={labelMaterial(t.n, selected)} raycast={() => null} />}
    </group>
  );
}

function useModel(dentition: Dentition) {
  return useMemo(() => {
    const lower = layoutArch("lower", dentition);
    const upper = layoutArch("upper", dentition);
    const lowGum = gumGeometry(lower, 1);
    const upGum = gumGeometry(upper, -1);
    lowGum.base.computeBoundingBox();
    upGum.base.computeBoundingBox();
    const lb = lowGum.base.boundingBox!, ub = upGum.base.boundingBox!;
    const zMid = (Math.max(lb.max.z, ub.max.z) + Math.min(lb.min.z, ub.min.z)) / 2;
    // medio ancho, media profundidad y alturas (en unidades de escena) para encuadrar la cámara
    const bounds = {
      rx: Math.max(-lb.min.x, lb.max.x, -ub.min.x, ub.max.x) * MM,
      rz: ((Math.max(lb.max.z, ub.max.z) - Math.min(lb.min.z, ub.min.z)) / 2) * MM,
      low: lowGum.bottom * MM,
      high: upGum.bottom * MM,
    };
    return { lower, upper, lowGum, upGum, zMid, bounds };
  }, [dentition]);
}

const q = new THREE.Quaternion();
const e = new THREE.Euler();

function Model({ m, ...p }: SceneProps & { m: ReturnType<typeof useModel> }) {
  const upper = useRef<THREE.Group>(null);
  const lower = useRef<THREE.Group>(null);
  // Encía rosa coral (como una encía sana o un modelo de estudio), húmeda pero sin brillo que la aclare.
  const gum = useMemo(() => new THREE.MeshPhysicalMaterial({ color: "#d4626f", roughness: 0.55, clearcoat: 0.18, clearcoatRoughness: 0.4, sheen: 0.2, sheenColor: new THREE.Color("#e8949c"), side: THREE.DoubleSide }), []);
  // Base gris clara: así los dientes (marfil) no se confunden con ella.
  const plaster = useMemo(() => new THREE.MeshStandardMaterial({ color: "#d9dde4", roughness: 0.9 }), []);
  const hinge = useMemo(() => new THREE.Vector3(0, 14, m.zMid - 42), [m.zMid]);

  // Vista: cada arcada se mueve (y se voltea la superior) con una transición suave.
  useFrame(() => {
    const U = upper.current, L = lower.current;
    if (!U || !L) return;
    const k = 0.12;
    // inferior: en su sitio o abriendo la boca alrededor de la bisagra
    const openAng = p.view === "mordida" && p.open ? 0.3 : 0;
    const lowAway = p.view === "superior";
    q.setFromEuler(e.set(openAng, 0, 0));
    L.quaternion.slerp(q, k);
    const lp = new THREE.Vector3(0, 0, 0).sub(hinge).applyQuaternion(L.quaternion).add(hinge);
    L.position.lerp(lowAway ? new THREE.Vector3(0, -60, 0) : lp, k);
    L.visible = L.position.y > -50;
    // superior: en su sitio, volteada para verla por la cara oclusal, o fuera de la vista
    const flip = p.view === "superior";
    q.setFromEuler(e.set(0, 0, flip ? Math.PI : 0));
    U.quaternion.slerp(q, k);
    U.position.lerp(new THREE.Vector3(0, p.view === "inferior" ? 70 : 0, 0), k);
    U.visible = U.position.y < 55;
  });

  const tooth = (t: Tooth) => (
    <ToothMesh key={t.n} t={t} st={p.chart[t.n]} hovered={p.hovered?.n === t.n} hoverSurface={p.hovered?.n === t.n ? p.hovered.s : null} selected={p.selected === t.n} interaction={p.interaction} labels={p.labels} onHover={p.onHover} onPick={p.onPick} />
  );

  return (
    <group scale={MM} position={[0, 0, -m.zMid * MM]}>
      <group ref={lower}>
        {m.lower.map(tooth)}
        <mesh geometry={m.lowGum.gum} material={gum} />
        <mesh geometry={m.lowGum.base} material={plaster} />
      </group>
      <group ref={upper}>
        {m.upper.map(tooth)}
        <mesh geometry={m.upGum.gum} material={gum} />
        {m.upGum.palate && <mesh geometry={m.upGum.palate} material={gum} />}
        <mesh geometry={m.upGum.base} material={plaster} />
      </group>
    </group>
  );
}

// Cámara que gira alrededor del modelo y se aleja lo justo para que entre completo desde cualquier ángulo.
type Bounds = { rx: number; rz: number; low: number; high: number };
function Rig({ view, open, orbit, bounds }: { view: View; open: boolean; orbit: RefObject<Orbit>; bounds: Bounds }) {
  const cur = useRef({ az: 0, el: 0.4, dist: 0, ty: 0, ready: false });
  useFrame((state) => {
    const o = orbit.current;
    if (!o) return;
    const c = cur.current;
    if (!c.ready) Object.assign(c, { az: o.az, el: o.el, ready: true });
    c.az += (o.az - c.az) * 0.14;
    c.el += (o.el - c.el) * 0.14;
    const cam = state.camera as THREE.PerspectiveCamera;
    const vf = THREE.MathUtils.degToRad(cam.fov) / 2;
    const hf = Math.atan(Math.tan(vf) * (state.size.width / state.size.height));
    const both = view === "mordida";
    const bottom = bounds.low - (both && open ? 1.2 : 0);
    const top = both ? bounds.high : 0.15;
    const ry = (top - bottom) / 2;
    // medio ancho visto desde este giro (mezcla de ancho y profundidad del modelo)
    const rw = Math.abs(Math.cos(c.az)) * bounds.rx + Math.abs(Math.sin(c.az)) * bounds.rz;
    const rd = Math.abs(Math.sin(c.az)) * bounds.rx + Math.abs(Math.cos(c.az)) * bounds.rz;
    const halfH = Math.abs(Math.sin(c.el)) * rd + Math.cos(c.el) * ry;
    const want = (Math.max(rw / Math.tan(hf), halfH / Math.tan(vf)) * 1.02 + rd * 0.32) * o.zoom;
    c.dist = c.dist ? c.dist + (want - c.dist) * 0.12 : want;
    const ty = (top + bottom) / 2;
    c.ty = c.ready && c.dist !== want ? c.ty + (ty - c.ty) * 0.12 : ty;
    cam.position.set(Math.sin(c.az) * Math.cos(c.el) * c.dist, c.ty + Math.sin(c.el) * c.dist, Math.cos(c.az) * Math.cos(c.el) * c.dist);
    cam.lookAt(0, c.ty, 0);
  });
  return null;
}

export default function DentalScene(p: SceneProps) {
  const model = useModel(p.dentition);
  return (
    <Canvas {...canvasProps} frameloop={frameloop(p.active)} camera={{ position: [0, 3, 12], fov: 30, near: 0.1, far: 200 }} onPointerMissed={() => p.onHover(null, null)}>
      <Rig view={p.view} open={p.open} orbit={p.orbit} bounds={model.bounds} />
      <Studio shadowY={-2.75}>
        <Model {...p} m={model} />
      </Studio>
    </Canvas>
  );
}
