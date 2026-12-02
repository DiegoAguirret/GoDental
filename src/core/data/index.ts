"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { DataAdapter } from "./adapter";
import { demoAdapter } from "./demo-adapter";
import { supabaseAdapter } from "./supabase-adapter";

// Con las variables de Supabase en .env.local, la app usa la base en la nube; sin ellas, la demo del navegador.
export const data: DataAdapter = process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_KEY ? supabaseAdapter : demoAdapter;

let version = 0;
const versionListeners = new Set<() => void>();
let wired = false;
function wire() {
  if (wired || typeof window === "undefined") return;
  wired = true;
  data.subscribe(() => {
    version++;
    versionListeners.forEach((l) => l());
  });
}

function useDataVersion() {
  wire();
  return useSyncExternalStore(
    (cb) => {
      versionListeners.add(cb);
      return () => versionListeners.delete(cb);
    },
    () => version,
    () => 0,
  );
}

// Ejecuta una consulta async y la repite cuando cambian los datos (Supabase: al llegar un evento en tiempo real).
export function useLive<T>(query: () => Promise<T>, deps: unknown[] = []): T | undefined {
  const v = useDataVersion();
  const [value, setValue] = useState<T>();
  useEffect(() => {
    let alive = true;
    query()
      .then((r) => alive && setValue(r))
      .catch((e) => console.error(e));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v, ...deps]);
  return value;
}

// URL abrible de un archivo guardado (en Supabase los archivos clínicos son privados y se firman por 1 hora).
export function useFileUrl(ref?: string) {
  return useLive(async () => (ref ? data.fileUrl(ref) : ""), [ref]);
}
