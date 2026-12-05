"use client";

import type { ReactNode } from "react";
import { Canvas } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import type { MotionValue } from "motion/react";
import { ExplodedMolar, HeroMolar, ImplantAssembly } from "./models";

// Escenario de estudio: luces suaves tipo "foto de producto", sin descargar nada de internet.
export function Studio({ children, shadowY = -2.3 }: { children: ReactNode; shadowY?: number }) {
  return (
    <>
      <ambientLight intensity={0.35} />
      <directionalLight position={[3, 5, 4]} intensity={1.4} />
      <directionalLight position={[-4, 2, -3]} intensity={0.8} color="#9db0ff" />
      <Environment resolution={256}>
        <Lightformer form="rect" intensity={3} position={[0, 4, 2]} scale={[6, 1.5, 1]} />
        <Lightformer form="rect" intensity={2} color="#a9b8ff" position={[-5, 1, 1]} rotation-y={Math.PI / 2} scale={[4, 4, 1]} />
        <Lightformer form="rect" intensity={1.5} color="#ffd6de" position={[5, 0, 1]} rotation-y={-Math.PI / 2} scale={[4, 4, 1]} />
        <Lightformer form="ring" intensity={2} position={[0, 0, -6]} scale={6} />
      </Environment>
      {children}
      <ContactShadows position={[0, shadowY, 0]} opacity={0.45} scale={8} blur={2.6} far={4} resolution={256} color="#000814" />
    </>
  );
}

// Densidad tope 1.5: en estos modelos suaves no se nota la diferencia y son ~25 % menos píxeles por cuadro.
// Sin «high-performance»: en laptops con dos tarjetas no despierta la grande (y no gasta batería).
export const canvasProps = { dpr: [1, 1.5] as [number, number], gl: { antialias: true, alpha: true, powerPreference: "default" as const } };
// Fuera de pantalla la escena deja de dibujarse (no gasta batería ni le quita cuadros al scroll).
export const frameloop = (active = true) => (active ? "always" : "never") as "always" | "never";

export function HeroToothCanvas({ active }: { active?: boolean }) {
  return (
    <Canvas {...canvasProps} frameloop={frameloop(active)} camera={{ position: [0, 0.2, 7.4], fov: 32 }}>
      <Studio>
        <HeroMolar />
      </Studio>
    </Canvas>
  );
}

export function ExplodeCanvas({ progress, active }: { progress: MotionValue<number>; active?: boolean }) {
  return (
    <Canvas {...canvasProps} frameloop={frameloop(active)} camera={{ position: [0, 0.4, 10.2], fov: 34 }}>
      <Studio shadowY={-3.6}>
        <ExplodedMolar progress={progress} />
      </Studio>
    </Canvas>
  );
}

export function ImplantCanvas({ progress, active }: { progress: MotionValue<number>; active?: boolean }) {
  return (
    <Canvas {...canvasProps} frameloop={frameloop(active)} camera={{ position: [0, 1.2, 7.6], fov: 34 }}>
      <Studio shadowY={-2.6}>
        <ImplantAssembly progress={progress} />
      </Studio>
    </Canvas>
  );
}
