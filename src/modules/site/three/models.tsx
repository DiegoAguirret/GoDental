"use client";

import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import { crownGeometry as anatomicCrown } from "@/modules/dental3d/geometry";
import type { Tooth } from "@/modules/dental3d/anatomy";

// Modelos 3D hechos en código (sin archivos externos): una muela con sus capas y un implante.

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
// Cambia la opacidad del material de una malla (se hace por la referencia, no por el valor memorizado).
const fade = (m: THREE.Mesh | null, to: number, k = 0.12) => {
  if (!m) return;
  const mat = m.material as THREE.MeshPhysicalMaterial;
  mat.opacity = THREE.MathUtils.lerp(mat.opacity, to, k);
};

const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// Corona del primer molar superior a escala real (10 × 11 × 7,5 mm, Wheeler), hecha con el mismo modelo
// anatómico del odontograma 3D. En estas escenas 1 unidad = 5 mm y el cuello (unión con la raíz) queda en y = −0,55.
const MOLAR: Tooth = { n: "16", arch: "upper", digit: 6, kind: "molar", primary: false, w: 10, d: 11, h: 7.5, pos: [0, 0, 0], axes: { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, mesial: 1, s: 0 };
export const NECK_Y = -0.55;
const CROWN_MID = 0.28; // centro de la corona: dentina y pulpa se encogen hacia aquí

export function crownGeometry(scale = 1) {
  const g = anatomicCrown(MOLAR, { stub: 0 });
  g.deleteAttribute("region");
  g.deleteAttribute("color");
  g.scale(0.2, 0.2, 0.2);
  g.translate(0, NECK_Y - CROWN_MID, 0);
  g.scale(scale, scale, scale);
  g.translate(0, CROWN_MID, 0);
  g.computeVertexNormals();
  return g;
}

// Tronco radicular: la parte de la raíz antes de que se separe en tres (bifurcación), de sección ovalada.
export function trunkGeometry() {
  const g = new THREE.CylinderGeometry(1, 0.86, 0.62, 56, 4, false);
  g.scale(0.8, 1, 0.97);
  g.translate(0, NECK_Y - 0.31, 0);
  return g;
}

// Las tres raíces del primer molar superior (x hacia mesial, z hacia vestibular): mesiovestibular curvada hacia distal,
// distovestibular más corta y recta, palatina la más larga y abierta hacia el paladar.
export const ROOTS = [
  { name: "mesiovestibular", len: 2.1, topR: 0.42, bend: 0.2, dir: -1, at: [0.3, 0.32], tilt: [-0.12, 0.1], flat: 0.62 },
  { name: "distovestibular", len: 1.9, topR: 0.36, bend: 0.06, dir: -1, at: [-0.34, 0.32], tilt: [-0.1, -0.1], flat: 0.66 },
  { name: "palatina", len: 2.3, topR: 0.4, bend: 0.05, dir: 1, at: [0, -0.36], tilt: [0.28, 0], flat: 0.95 },
] as const;
export const ROOT_TOP = NECK_Y - 0.58;

// Raíz: cono alargado, con la punta redondeada y una leve curva.
export function rootGeometry(len = 1.5, topR = 0.26, bend = 0.12, dir = 1) {
  const g = new THREE.CylinderGeometry(topR, 0.06, len, 40, 30, false);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const t = (len / 2 - v.y) / len; // 0 arriba, 1 en la punta
    pos.setXYZ(i, v.x + bend * t * t * dir, v.y - len / 2, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// Tornillo de implante: núcleo cónico y una rosca helicoidal.
export function screwGeometries() {
  const len = 1.7;
  const core = new THREE.CylinderGeometry(0.27, 0.18, len, 48, 1);
  const pts: THREE.Vector3[] = [];
  const turns = 9;
  for (let i = 0; i <= turns * 40; i++) {
    const t = i / (turns * 40);
    const a = t * turns * Math.PI * 2;
    const r = 0.29 - 0.09 * t + 0.03;
    pts.push(new THREE.Vector3(Math.cos(a) * r, len / 2 - t * len, Math.sin(a) * r));
  }
  const thread = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), turns * 60, 0.045, 10, false);
  return { core, thread, len };
}

export const materials = {
  enamel: () => new THREE.MeshPhysicalMaterial({ color: "#f8fafd", roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.06, sheen: 0.4, sheenColor: new THREE.Color("#dfe8ff"), transparent: true }),
  dentin: () => new THREE.MeshPhysicalMaterial({ color: "#f0dfbd", roughness: 0.45, clearcoat: 0.3, transparent: true }),
  pulp: () => new THREE.MeshPhysicalMaterial({ color: "#e04b67", roughness: 0.35, emissive: new THREE.Color("#7a0f25"), emissiveIntensity: 0.35, clearcoat: 0.6, transparent: true }),
  root: () => new THREE.MeshPhysicalMaterial({ color: "#ead7b0", roughness: 0.55, clearcoat: 0.2, transparent: true }),
  titanium: () => new THREE.MeshPhysicalMaterial({ color: "#dfe4ec", metalness: 0.75, roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.1 }),
  bone: () => new THREE.MeshPhysicalMaterial({ color: "#f3e6c9", roughness: 0.6, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }),
  gum: () => new THREE.MeshPhysicalMaterial({ color: "#d4626f", roughness: 0.5, clearcoat: 0.25, transparent: true, opacity: 0.5, depthWrite: false }),
};

// Tronco y raíces de la muela con su material (en las capas también se usan para los conductos).
function Roots({ material, canal, firstRef }: { material: THREE.Material; canal?: boolean; firstRef?: React.Ref<THREE.Mesh> }) {
  const geos = useMemo(() => ROOTS.map((r) => (canal ? rootGeometry(r.len * 0.95, 0.07, r.bend, r.dir) : rootGeometry(r.len, r.topR, r.bend, r.dir))), [canal]);
  // conducto: baja desde la cámara pulpar (en la corona) hasta donde se separan las raíces
  const trunk = useMemo(() => (canal ? new THREE.CylinderGeometry(0.11, 0.08, 0.9, 20) : trunkGeometry()), [canal]);
  return (
    <group>
      <mesh geometry={trunk} material={material} position={canal ? [0, (ROOT_TOP - 0.07) / 2, 0] : [0, 0, 0]} />
      {ROOTS.map((r, i) => (
        <mesh key={r.name} ref={i === 0 ? firstRef : undefined} geometry={geos[i]} material={material} position={[r.at[0] * (canal ? 0.95 : 1), ROOT_TOP + 0.04, r.at[1] * (canal ? 0.95 : 1)]} rotation={[r.tilt[0], 0, r.tilt[1]]} scale={canal ? [r.flat * 0.8, 0.97, 0.8] : [r.flat, 1, 1]} />
      ))}
    </group>
  );
}

// Muela completa (portada): flota, gira despacio y se inclina hacia el puntero.
export function HeroMolar() {
  const group = useRef<THREE.Group>(null);
  const crown = useMemo(() => crownGeometry(1), []);
  const enamel = useMemo(() => materials.enamel(), []);
  const root = useMemo(() => materials.root(), []);
  useFrame((state, dt) => {
    if (!group.current) return;
    const g = group.current;
    g.rotation.y += dt * 0.35;
    g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, 0.3 + state.pointer.y * 0.25, 0.05);
    g.rotation.z = THREE.MathUtils.lerp(g.rotation.z, -state.pointer.x * 0.2, 0.05);
    g.position.y = Math.sin(state.clock.elapsedTime * 0.9) * 0.06 + 0.8;
  });
  return (
    <group ref={group} scale={0.8}>
      <mesh geometry={crown} material={enamel} />
      <Roots material={root} />
    </group>
  );
}

// Muela que se separa en capas según el avance del scroll (0 a 1).
export function ExplodedMolar({ progress }: { progress: MotionValue<number> }) {
  const group = useRef<THREE.Group>(null);
  const enamelMesh = useRef<THREE.Mesh>(null);
  const dentinMesh = useRef<THREE.Mesh>(null);
  const pulpGroup = useRef<THREE.Group>(null);
  const rootsGroup = useRef<THREE.Group>(null);
  const pulpMesh = useRef<THREE.Mesh>(null);
  const rootMesh = useRef<THREE.Mesh>(null);
  const geo = useMemo(
    () => ({
      enamel: crownGeometry(1),
      dentin: crownGeometry(0.86),
      pulp: crownGeometry(0.42),
    }),
    [],
  );
  const mat = useMemo(() => ({ enamel: materials.enamel(), dentin: materials.dentin(), pulp: materials.pulp(), root: materials.root() }), []);

  useFrame((state, dt) => {
    const p = progress.get();
    const open = smooth(0.03, 0.2, p); // la muela se abre al empezar
    // capa activa según la etapa: 0 esmalte, 1 dentina, 2 pulpa, 3 raíces
    const stage = p < 0.34 ? 0 : p < 0.56 ? 1 : p < 0.78 ? 2 : 3;
    const focus = (i: number) => (open < 0.5 ? 1 : stage === i ? 1 : 0.28);
    if (group.current) {
      group.current.rotation.y += dt * 0.25;
      group.current.rotation.x = 0.28 + Math.sin(state.clock.elapsedTime * 0.5) * 0.04;
    }
    if (enamelMesh.current) {
      enamelMesh.current.position.y = 1.55 * open;
      fade(enamelMesh.current, focus(0));
    }
    if (dentinMesh.current) {
      dentinMesh.current.position.y = 0.75 * open;
      fade(dentinMesh.current, focus(1));
    }
    if (pulpGroup.current) {
      pulpGroup.current.position.y = 0.05 * open;
      fade(pulpMesh.current, focus(2));
    }
    if (rootsGroup.current) {
      rootsGroup.current.position.y = -0.85 * open;
      fade(rootMesh.current, focus(3));
    }
  });

  return (
    <group ref={group} scale={0.78} position={[0, 0.75, 0]}>
      <mesh ref={enamelMesh} geometry={geo.enamel} material={mat.enamel} />
      <mesh ref={dentinMesh} geometry={geo.dentin} material={mat.dentin} />
      <group ref={pulpGroup}>
        <mesh ref={pulpMesh} geometry={geo.pulp} material={mat.pulp} />
        <Roots material={mat.pulp} canal />
      </group>
      <group ref={rootsGroup}>
        <Roots material={mat.root} firstRef={rootMesh} />
      </group>
    </group>
  );
}

// Implante que se arma según el scroll: tornillo que se enrosca, pilar que encaja y corona que baja.
export function ImplantAssembly({ progress }: { progress: MotionValue<number> }) {
  const group = useRef<THREE.Group>(null);
  const screw = useRef<THREE.Group>(null);
  const abutment = useRef<THREE.Group>(null);
  const crownRef = useRef<THREE.Mesh>(null);
  const gumRef = useRef<THREE.Mesh>(null);
  const geo = useMemo(() => {
    const s = screwGeometries();
    return {
      ...s,
      abut: new THREE.CylinderGeometry(0.2, 0.29, 0.55, 48, 1),
      collar: new THREE.CylinderGeometry(0.34, 0.3, 0.12, 48),
      crown: crownGeometry(0.95),
      gum: new THREE.CylinderGeometry(0.95, 0.95, 0.24, 64, 1, false),
      bone: new THREE.CylinderGeometry(0.92, 0.8, 1.9, 64, 1, false),
    };
  }, []);
  const mat = useMemo(() => ({ ti: materials.titanium(), enamel: materials.enamel(), gum: materials.gum(), bone: materials.bone() }), []);

  useFrame((state, dt) => {
    const p = progress.get();
    const s1 = smooth(0.02, 0.34, p);
    const s2 = smooth(0.36, 0.62, p);
    const s3 = smooth(0.66, 0.92, p);
    if (group.current) {
      group.current.rotation.y += dt * 0.18;
      group.current.rotation.x = 0.32;
    }
    if (screw.current) {
      screw.current.position.y = THREE.MathUtils.lerp(2.6, -0.95, s1);
      screw.current.rotation.y = -s1 * Math.PI * 6; // se enrosca
    }
    if (abutment.current) abutment.current.position.y = THREE.MathUtils.lerp(3.2, 0.32, s2);
    if (crownRef.current) crownRef.current.position.y = THREE.MathUtils.lerp(4.2, 1.15, s3);
    fade(gumRef.current, 0.5 - 0.2 * s3, 1);
  });

  return (
    <group ref={group} scale={0.85} position={[0, -0.4, 0]}>
      <mesh geometry={geo.bone} material={mat.bone} position={[0, -0.9, 0]} />
      <mesh ref={gumRef} geometry={geo.gum} material={mat.gum} position={[0, 0.1, 0]} />
      <group ref={screw}>
        <mesh geometry={geo.core} material={mat.ti} />
        <mesh geometry={geo.thread} material={mat.ti} />
      </group>
      <group ref={abutment}>
        <mesh geometry={geo.collar} material={mat.ti} position={[0, -0.32, 0]} />
        <mesh geometry={geo.abut} material={mat.ti} />
      </group>
      <mesh ref={crownRef} geometry={geo.crown} material={mat.enamel} />
    </group>
  );
}
