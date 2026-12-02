"use client";

import { useSyncExternalStore } from "react";

// Igual que useReducedMotion de motion, pero seguro al hidratar: en el servidor y en la primera
// pintura del navegador vale false (mismo HTML), y justo después toma la preferencia real del sistema.
const QUERY = "(prefers-reduced-motion: reduce)";
const subscribe = (cb: () => void) => {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

export const useReducedMotion = () => useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
