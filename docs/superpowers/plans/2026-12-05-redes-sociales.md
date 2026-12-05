# Redes sociales del consultorio — plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** cada consultorio guarda su Instagram, Facebook y TikTok; su página los muestra; el panel da un enlace para la bio que abre la reserva.

**Architecture:** tres columnas de texto en `clinics` con el enlace ya limpio. Una sola función (`normalizeSocial`) convierte lo que escribe el usuario en ese enlace; la usan la validación al guardar y, con las mismas expresiones, la base (CHECK). La página pública solo pinta los que estén llenos.

**Tech Stack:** Next.js 16 (React 19), Supabase (Postgres + PostgREST), Tailwind 4. Sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-12-05-redes-sociales-design.md`

## Global Constraints
- Enlaces guardados (únicas formas válidas, iguales en app y base):
  - Instagram `^https://www\.instagram\.com/[A-Za-z0-9._]{1,30}$`
  - TikTok `^https://www\.tiktok\.com/@[A-Za-z0-9._]{2,24}$`
  - Facebook `^https://www\.facebook\.com/([A-Za-z0-9.-]{1,80}|profile\.php\?id=[0-9]{5,20}|share/[A-Za-z0-9_-]{4,40})$`
  - o vacío `''`.
- Nada en la portada ni en la barra; enlaces con `target="_blank" rel="noopener noreferrer"`.
- La migración en producción solo con aprobación explícita del dueño, y **antes** de fusionar (si no, guardar Configuración falla por columnas inexistentes).
- No hay framework de pruebas en el repo: las pruebas de `normalizeSocial` se corren con Node (tipos TS nativos) desde un script fuera del repo; lo demás, `npm run check` y el navegador.

## Review Focus
1. Enlaces copiados del celular con basura (`?igsh=…`, `?_t=…&_r=1`, `m.facebook.com`, `fb.com`, sin `https://`) → se guardan limpios.
2. Enlace de una publicación o video en vez del perfil (`instagram.com/p/…`, `tiktok.com/@x/video/…`, `facebook.com/watch`) → Instagram/Facebook lo rechazan con un mensaje claro; TikTok se queda con el perfil `@x`.
3. Otro dominio (`instagram.com.evil.pe`, `evil.pe/instagram.com`) → rechazado.
4. Consultorio sin redes (o datos viejos sin las columnas) → no aparece nada, ni títulos vacíos.
5. Copiar el enlace de la bio sin permiso de portapapeles → el enlace queda visible y seleccionable.

---

### Task 1: Datos y reglas
**Files:** Create `supabase/migrations/0011_clinic_socials.sql`, `src/core/social.ts`. Modify `src/core/types.ts` (Clinic), `src/core/validate.ts` (regla `social`), `src/core/data/seed.ts` (Cúspide con ejemplos).

**Interfaces — Produces:**
- `type SocialNetwork = "instagram" | "facebook" | "tiktok"`; `SOCIAL_NETWORKS: readonly SocialNetwork[]`; `SOCIAL_LABEL: Record<SocialNetwork, string>`.
- `normalizeSocial(network: SocialNetwork, raw: string): string | null` — `""` si vacío, enlace limpio si vale, `null` si no.
- `socialLinks(c: Partial<Record<SocialNetwork, string>>): { network: SocialNetwork; label: string; url: string }[]` — solo los válidos y llenos, en orden Instagram, Facebook, TikTok.
- `Clinic.instagram?`, `Clinic.facebook?`, `Clinic.tiktok?: string`.

- [ ] Script de prueba (fuera del repo) con los casos del Review Focus 1–3 y: `@cuspidedental` → `https://www.instagram.com/cuspidedental`; `facebook.com/profile.php?id=100012345678` → igual con `www`; `https://www.facebook.com/share/1AbCdEf/` → `https://www.facebook.com/share/1AbCdEf`; `tiktok.com/@cuspide.dental?_t=x` → `https://www.tiktok.com/@cuspide.dental`. Correrlo: falla (no existe el módulo).
- [ ] Implementar `social.ts`; correr el script: todo OK.
- [ ] Regla `{ kind: "social"; network }` en `validate.ts` con mensaje por red; columnas en la migración con los CHECK de arriba.
- [ ] `npm run check` sin errores.

### Task 2: Panel
**Files:** Modify `src/app/panel/configuracion/page.tsx` (CLINIC_FIELDS + sección «Redes sociales» + `BioLink`).
- [ ] Tres campos (`inputMode="url"`, sin autocorrección) que se guardan con «Guardar cambios»; tras guardar muestran el enlace limpio.
- [ ] `BioLink({ slug })`: `${origin}/c/${slug}?reservar=1` en un campo de solo lectura + botón «Copiar» → «Copiado».
- [ ] Verificar en la demo: escribir `@x`, guardar, ver el enlace limpio; un dominio ajeno muestra el error en su campo.

### Task 3: Página pública
**Files:** Create `src/components/SocialIcons.tsx` (`SocialIcon({ network })`). Modify `src/modules/site/ClinicPublic.tsx` (`Footer`, `Location`).
- [ ] Pie: íconos redondos bajo la descripción. «Ubicación y horario»: «Síguenos» con ícono + nombre de la red.
- [ ] Verificar demo (Cúspide con redes, Dental Norte sin ninguna) en 375 px y 1280 px; con datos reales, el HTML del servidor trae los enlaces.

### Task 4: Manual, commit y PR
- [ ] Manual: párrafo de «Redes sociales» y «Enlace para tu bio».
- [ ] Commit, push, PR con la nota de aplicar la migración 0011 antes de fusionar.
