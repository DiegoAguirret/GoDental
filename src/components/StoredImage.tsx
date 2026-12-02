"use client";

import { useFileUrl } from "@/core/data";

// Imagen guardada en la base (privada en Supabase): pide una URL firmada antes de mostrarla.
export function StoredImage({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const url = useFileUrl(src);
  if (!url) return <span className={`block bg-line animate-pulse ${className ?? ""}`} aria-label={alt} />;
  return <img src={url} alt={alt} className={className} />;
}

export function StoredLink({ src, children, className }: { src: string; children: React.ReactNode; className?: string }) {
  const url = useFileUrl(src);
  return (
    <a href={url || undefined} target="_blank" rel="noreferrer" className={className}>
      {children}
    </a>
  );
}
