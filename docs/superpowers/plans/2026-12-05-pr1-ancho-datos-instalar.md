# PR 1 — Ancho de pantalla, página de GoDental, descargar datos e instalar — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Las páginas y el panel usan todo el ancho con márgenes ajustados, la página de GoDental deja de sugerir recordatorios automáticos y responde sobre los datos, el dentista a cargo descarga sus datos en Excel y el panel se instala en el celular.

**Architecture:** Sin migración ni dependencias nuevas. El ancho es Tailwind (quitar topes `max-w-[…]`). El CSV es una función pura en `src/core/csv.ts` probada con `node --test`; la descarga vive en una pestaña nueva de Configuración. La instalación usa un manifest estático enlazado solo desde `/panel` e `/ingresar` e íconos PNG generados con `ImageResponse`.

**Tech Stack:** Next 16.4.6 (App Router, cacheComponents), React 19, Tailwind 4, Node 26 (`node --test`, tipos nativos).

**Spec:** `docs/superpowers/specs/2026-12-05-funciones-odontosys-design.md` (secciones A, B6, B7, C).

## Global Constraints

- Márgenes de página: `px-5 sm:px-8` (20 / 32 px), iguales a ambos lados y en la barra de arriba. Sin `max-w` en contenedores de página; el largo de línea se limita en cada párrafo (`max-w-[…ch]`).
- Panel: lienzo fluido `px-5 md:px-8`, sin `max-w-[1320px]`.
- Textos en español de Perú, tuteo, como el resto de la app. Sin promesas de copias diarias.
- Nada de dependencias nuevas; `npm run check` y `npm run build` sin errores.
- Archivos con CRLF: editar con la herramienta Edit (no `sed -i`).
- La lista «Todo esto, incluido» de la página de GoDental NO suma aún Seguimiento, papeles ni reportes: entran con los PR 2 y 3, cuando existan.

## Review Focus

1. Una celda que empieza con `=`, `+`, `-` o `@` (un nombre o nota maliciosa) no debe ejecutarse como fórmula al abrir el CSV en Excel → se antepone `'`.
2. Comas, comillas y saltos de línea dentro de notas → la celda va entre comillas con `""` y Excel la muestra en una sola celda.
3. Tildes y ñ («Muñoz», «Odontología») → se ven bien en Excel (BOM UTF-8).
4. Pantalla de 2400 px de ancho (monitor 1920 con zoom 80 %) → ninguna foto más alta que la ventana y ningún párrafo de más de ~75 caracteres por línea.
5. Un paciente que pulsa «Agregar a la pantalla de inicio» en `/c/[slug]` → no termina en el panel (el manifest no está enlazado ahí).

---

### Task 1: Todo el ancho en páginas y panel

**Files:**
- Modify: `src/modules/site/ClinicPublic.tsx:40-41` (`WRAP` y su comentario)
- Modify: `src/modules/site/three/Showcase.tsx:163`
- Modify: `src/app/c/[slug]/page.tsx:69` (esqueleto de carga)
- Modify: `src/modules/marketing/Landing.tsx` (líneas 64, 238, 513, 569, 603, 650, 695, 730, 735, 772, 796)
- Modify: `src/modules/panel/PanelShell.tsx:109-111`
- Modify: `src/app/panel/page.tsx:78` (columna lateral de la Agenda)

- [ ] **Step 1:** `WRAP = "w-full"` con el comentario «Todo el ancho de la pantalla, con los márgenes de cada sección (20 / 32 px); cada texto limita su propio largo de línea.» En Showcase, esqueleto y Landing, quitar `mx-auto max-w-[1376px]` / `max-w-[1440px]` (dejar `w-full` donde había). Header de Landing: `px-4` → `px-5` para que coincida con las secciones.
- [ ] **Step 2:** PanelShell: `<main className="flex-1 min-w-0 px-5 md:px-8 py-8">{children}</main>` (sin el div de 1320 px; actualizar el comentario). Agenda: añadir `2xl:grid-cols-[minmax(0,1fr)_380px]`.
- [ ] **Step 3: Verificar a 1440, 1920 y 2400 px** en `/c/cuspide` (demo, puerto 3100), `/` y `/panel`: márgenes iguales, sin desbordes horizontales (`document.documentElement.scrollWidth === innerWidth`), ninguna foto más alta que `innerHeight` (si pasa, `max-h-[85svh]` + `object-cover` en esa foto) y párrafos ≤ ~75 caracteres por línea (si uno se estira, `max-w-[60ch]`). A 375 px nada cambia.
- [ ] **Step 4:** `npm run check` → sin errores. Commit «Páginas y panel a todo el ancho con márgenes ajustados».

### Task 2: Página de GoDental y archivos sobrantes

**Files:**
- Modify: `src/modules/marketing/Landing.tsx` (`INCLUDED`, `FAQ`)
- Delete: `public/file.svg`, `public/globe.svg`, `public/next.svg`, `public/vercel.svg`, `public/window.svg`

- [ ] **Step 1:** En `INCLUDED`, «Agenda con recordatorios por WhatsApp» → «Agenda con recordatorio por WhatsApp en un toque».
- [ ] **Step 2:** En `FAQ`, antes de «¿Cuánto cuesta GoDental?», agregar exactamente:
  - «¿Puedo llevarme mis datos?» → «Sí, son tuyos. En Configuración → Tus datos descargas tus pacientes, citas y atenciones en Excel cuando quieras, para guardarlos o llevarlos a otro programa.»
  - «¿Están seguros los datos de mis pacientes?» → «Cada consultorio está separado: nadie de otro consultorio ve a tus pacientes, y en el tuyo solo entran las personas que invitas, cada una con su permiso. Todo viaja cifrado. Y puedes descargar una copia en Excel cuando quieras.»
- [ ] **Step 3:** Borrar los 5 SVG (ya verificado: nada los usa). `npm run check`. Commit «Página de GoDental: recordatorio en un toque y preguntas sobre tus datos».

### Task 3: Descargar mis datos (CSV)

**Files:**
- Create: `src/core/csv.ts`
- Create: `scripts/csv.test.mjs`
- Modify: `package.json` (script `"test": "node --test scripts/"`)
- Create: `src/modules/panel/DataExport.tsx`
- Modify: `src/app/panel/configuracion/page.tsx` (`Tab`, `TABS`, render)

**Interfaces:**
- Produces: `toCsv(columns: { label: string; value: (row: T) => string | number | undefined }[], rows: T[]): string` — devuelve el texto con BOM (`"﻿"`), separador `,`, fin de línea `\r\n`, encabezados = labels. `csvCell(v: string | number | undefined): string` (exportada para la prueba). `downloadCsv(filename: string, text: string): void` en `DataExport.tsx` (Blob `text/csv;charset=utf-8` + enlace temporal).

- [ ] **Step 1: Prueba que falla** — `scripts/csv.test.mjs` con `node:test` y `node:assert/strict`, importando `../src/core/csv.ts`:
  - `csvCell("Muñoz") === "Muñoz"`; `csvCell(80) === "80"`; `csvCell(undefined) === ""`
  - `csvCell('Dijo "hola", y se fue') === '"Dijo ""hola"", y se fue"'`
  - `csvCell("línea 1\nlínea 2") === '"línea 1\nlínea 2"'`
  - `csvCell("=HYPERLINK(1)") === "'=HYPERLINK(1)"`; lo mismo con `+`, `-`, `@` al inicio; `csvCell("-5")` (número negativo como texto) también se protege
  - `toCsv([{label:"DNI", value:r=>r.dni}], [{dni:"45678912"}]) === "﻿DNI\r\n45678912\r\n"`
- [ ] **Step 2:** `npm test` → FAIL (no existe `src/core/csv.ts`).
- [ ] **Step 3:** Implementar `src/core/csv.ts` (sin imports, para que Node lo cargue directo).
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** `DataExport({ clinic }: { clinic: Clinic })` dentro de un `SettingsSection` titulado «Tus datos» («Descárgalos en Excel cuando quieras: son de tu consultorio. Guarda una copia de vez en cuando.»). Tres botones: Pacientes, Citas, Atenciones; cada uno lee con `data.list(…, { clinicId })`, arma el CSV y baja `godental-<slug>-<pacientes|citas|atenciones>-<AAAA-MM-DD>.csv`. Columnas:
  - Pacientes: DNI, Nombres, Apellidos, Celular, Correo, Fecha de nacimiento, Alergias, Enfermedades, Medicamentos, Notas, Registrado.
  - Citas (orden por fecha): Fecha, Inicio, Fin, Paciente, DNI, Servicio, Dentista, Estado, Reservó por, Nota.
  - Atenciones (orden por fecha): Fecha, Paciente, DNI, Qué se hizo, Atendió, Monto (S/), Pagado (S/), Saldo (S/), Notas.
  Fechas `AAAA-MM-DD` y horas `HH:MM` (Excel las ordena). Estado con las palabras de `StatusPill`. Mientras baja, el botón dice «Preparando…»; si falla, mensaje en rojo.
- [ ] **Step 6:** Configuración: pestaña `{ id: "datos", label: "Tus datos" }` después de «Equipo». Verificar en la demo: los 3 archivos bajan y abren con tildes; `npm run check`. Commit «Configuración: descargar tus datos en Excel».

### Task 4: Instalar el panel en el celular

**Files:**
- Create: `public/panel.webmanifest`
- Create: `src/app/icono-app/[size]/route.tsx`
- Modify: `src/app/panel/layout.tsx`, `src/app/ingresar/page.tsx` (metadata)

- [ ] **Step 1:** `public/panel.webmanifest`: `name` «GoDental», `short_name` «GoDental», `start_url` `/panel`, `scope` `/`, `display` `standalone`, `background_color` y `theme_color` `#0e1a2e` (la barra del panel), `icons`: `/icono-app/192` y `/icono-app/512` (`image/png`, `purpose: "any maskable"`).
- [ ] **Step 2:** Route handler `GET` con `ImageResponse` (`next/og`): `size` solo `192` o `512` (otro → 404), fondo `#f4f1ea`, `MolarMark seed="godental"` dibujado al 64 % del lado (zona segura de maskable). `generateStaticParams` → `[{size:"192"},{size:"512"}]`.
- [ ] **Step 3:** `metadata.manifest = "/panel.webmanifest"` en el layout del panel y en `/ingresar` (no en la raíz, Review Focus 5). Verificar: `/icono-app/512` devuelve PNG; `/panel` tiene `<link rel="manifest">` y `/c/cuspide` no. `npm run check` y `npm run build`. Commit «Panel instalable en el celular».

### Task 5: Manual, guía de pruebas y PR

- [ ] **Step 1:** Manual («Tab 1»): Configuración (pestaña Tus datos y su fila en la tabla), página pública y panel a todo el ancho, «Instalar en el celular». Guía de pruebas: pasos de descarga (tildes, una nota con coma), instalar en el celular, ancho en computadora.
- [ ] **Step 2:** Push de la rama, PR «Todo el ancho, tus datos en Excel y panel instalable» con resumen y pruebas; no fusionar sin el sí de Diego.
