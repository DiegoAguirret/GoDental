import type { MetadataRoute } from "next";

// Las zonas privadas no se indexan en Google (igual piden cuenta; esto solo evita que aparezcan en buscadores).
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/panel", "/admin", "/ingresar", "/paciente"] },
  };
}
