"use client";

import { useSyncExternalStore } from "react";

// Hora actual compartida, se actualiza cada 30 s (cuentas regresivas, edades).
let now = Date.now();
const subs = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function subscribe(cb: () => void) {
  subs.add(cb);
  if (!timer) {
    now = Date.now();
    timer = setInterval(() => {
      now = Date.now();
      subs.forEach((s) => s());
    }, 30000);
  }
  return () => {
    subs.delete(cb);
    if (subs.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

export const useNow = () => useSyncExternalStore(subscribe, () => now, () => now);

// Para lo que se dibuja también en el servidor: la hora de allá (y su zona horaria) no es la del paciente.
// Vale null en el servidor y al hidratar (mismo HTML), y justo después la hora real del navegador.
export const useClientNow = () => useSyncExternalStore(subscribe, () => now, () => null);

// false en el servidor y al hidratar; true en cuanto la página ya funciona en el navegador.
const noop = () => () => {};
export const useHydrated = () => useSyncExternalStore(noop, () => true, () => false);
