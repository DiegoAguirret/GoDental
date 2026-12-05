// Redes sociales del consultorio (Instagram, Facebook y TikTok): lo que escribe el dueño en Configuración se guarda
// siempre como el enlace limpio a su perfil, y la página pública solo muestra esos enlaces.
// El dueño puede escribir «@usuario» o pegar el enlace como lo copia del celular (con «?igsh=…», «m.facebook.com», etc.).

export type SocialNetwork = "instagram" | "facebook" | "tiktok";

export const SOCIAL_NETWORKS: readonly SocialNetwork[] = ["instagram", "facebook", "tiktok"];

export const SOCIAL_LABEL: Record<SocialNetwork, string> = { instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok" };

// Las únicas formas que se guardan. Son las mismas expresiones de los CHECK de supabase/migrations/0011_clinic_socials.sql:
// así nadie puede dejar en la página un enlace a otro sitio que parezca la red del consultorio.
export const SOCIAL_URL: Record<SocialNetwork, RegExp> = {
  instagram: /^https:\/\/www\.instagram\.com\/[A-Za-z0-9._]{1,30}$/,
  facebook: /^https:\/\/www\.facebook\.com\/([A-Za-z0-9.-]{1,80}|profile\.php\?id=[0-9]{5,20}|share\/[A-Za-z0-9_-]{4,40})$/,
  tiktok: /^https:\/\/www\.tiktok\.com\/@[A-Za-z0-9._]{2,24}$/,
};

export const SOCIAL_ERROR: Record<SocialNetwork, string> = {
  instagram: "Escribe tu usuario de Instagram (@tuconsultorio) o pega el enlace de tu perfil, no el de una publicación.",
  facebook: "Pega el enlace de tu página de Facebook (facebook.com/…) o escribe su usuario, no el de una publicación.",
  tiktok: "Escribe tu usuario de TikTok (@tuconsultorio) o pega el enlace de tu perfil.",
};

const HOSTS: Record<SocialNetwork, string[]> = { instagram: ["instagram.com"], facebook: ["facebook.com", "fb.com"], tiktok: ["tiktok.com"] };
const BASE: Record<SocialNetwork, string> = { instagram: "https://www.instagram.com/", facebook: "https://www.facebook.com/", tiktok: "https://www.tiktok.com/@" };
// Primeras partes de la ruta que no son un perfil (publicaciones, videos, búsquedas…).
const NOT_PROFILE: Partial<Record<SocialNetwork, RegExp>> = {
  instagram: /^(p|reel|reels|tv|stories|explore|accounts|direct)$/i,
  facebook: /^(watch|photo|photo\.php|reel|events|groups|story\.php|permalink\.php|sharer|sharer\.php|login|marketplace|hashtag|pages)$/i,
};

function toUrl(network: SocialNetwork, v: string): string | null {
  // Solo el usuario: «@tuconsultorio» o «tuconsultorio».
  if (!/[/:]/.test(v)) return BASE[network] + v.replace(/^@/, "");

  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^(www|m|web|mobile)\./, "");
  if (!/^https?:$/.test(u.protocol) || !HOSTS[network].includes(host)) return null;
  const [first, second, third] = u.pathname.split("/").filter(Boolean);
  if (!first || NOT_PROFILE[network]?.test(first)) return null;

  switch (network) {
    case "instagram":
      return BASE.instagram + first;
    case "tiktok":
      // Un video («/@usuario/video/…») lleva igual al perfil de quien lo subió.
      return first.startsWith("@") ? BASE.tiktok + first.slice(1) : null;
    case "facebook": {
      if (first === "profile.php") {
        const id = u.searchParams.get("id");
        return id ? `${BASE.facebook}profile.php?id=${id}` : null;
      }
      // «Compartir perfil» desde la app da facebook.com/share/<código>; «share/p/…» y «share/v/…» son publicaciones.
      if (first === "share") return second && !third ? `${BASE.facebook}share/${second}` : null;
      if (first === "pg") return second ? BASE.facebook + second : null;
      return BASE.facebook + first;
    }
  }
}

// "" si está vacío, el enlace limpio si vale, null si no es un perfil de esa red.
export function normalizeSocial(network: SocialNetwork, raw: string): string | null {
  const v = raw.trim();
  if (!v) return "";
  const url = toUrl(network, v);
  return url && SOCIAL_URL[network].test(url) ? url : null;
}

// Las redes que el consultorio llenó, en orden fijo. Lo que no tenga la forma guardada se ignora.
export function socialLinks(c: Partial<Record<SocialNetwork, string>>) {
  return SOCIAL_NETWORKS.flatMap((network) => {
    const url = c[network]?.trim();
    return url && SOCIAL_URL[network].test(url) ? [{ network, label: SOCIAL_LABEL[network], url }] : [];
  });
}
