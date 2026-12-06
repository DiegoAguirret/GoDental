# PR 3 · Papeles con logo y Reportes — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que el consultorio imprima o guarde en PDF un presupuesto y una constancia de pago con su logo, y que el dentista a cargo vea cuánto produjo el mes (Gratis) o cualquier mes, 12 meses y por dentista y servicio (Pro).

**Architecture:** La lógica de meses y sumas va en un módulo puro sin imports (`src/core/reports.ts`) y la codificación del presupuesto en `budget.ts`, ambos probados con `node --test`. La hoja A4 es una ruta del panel que oculta la barra al imprimir. Reportes es una página nueva del panel, solo para quien ve Configuración, con un módulo Pro `reportes` en `clinics.features`. La migración 0013 impide que un consultorio cambie su propio plan o módulos y prende `reportes` en los consultorios Pro.

**Tech Stack:** Next.js 16 (App Router, páginas cliente), Tailwind 4 (`print:`), Supabase (Postgres + RLS + trigger), capa `data` con adaptador demo y Supabase, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-05-funciones-odontosys-design.md` (secciones B4, B5, C).

## Global Constraints

- Papeles: Gratis, para todo el equipo. Reportes: solo dentista a cargo (menú `adminOnly` + guarda `canManage` en la página, como Configuración).
- Gratis = mes actual y anterior. Pro (`reportes`) = cualquier mes, barras de lo cobrado en 12 meses, tabla por dentista (atenciones, cobrado, por cobrar) y por servicio (citas atendidas). Sin el módulo, esas partes muestran un aviso «Con el plan Pro…».
- Presupuesto: «Precios referenciales; el costo final se confirma tras la evaluación». Constancia: «No es un comprobante de pago SUNAT».
- En Reportes se dice: «Cobrado» cuenta lo pagado en las atenciones de ese mes (GoDental guarda lo pagado por atención, no la fecha de cada pago).
- Pantallas de trabajo (design-taste-frontend, app-screens): KPIs en un solo contenedor dividido por líneas de 1 px, etiqueta gris arriba y valor abajo, sin íconos; barras con esquinas rectas, un solo color (carbon), 4–5 líneas guía horizontales, marcas del eje redondas y el cero como base.
- Migración `0013_plan_protegido.sql`: aplicarla en producción necesita el sí de Diego, antes de fusionar.
- Textos en español de Perú, sin jerga. Ancho completo (sin `max-w` en las páginas). No se toca `.env.local` ni claves.
- Archivos existentes en CRLF: editarlos con la herramienta Edit.

## Review Focus

1. **Bordes de mes en hora local:** una atención el 30 nov a las 23:30 en Lima es de noviembre, aunque en UTC ya sea 1 dic (test en Task 1).
2. **Consultorio Gratis que intenta ver meses anteriores:** no ve los números; ve el aviso Pro (test de `canSeeMonth` en Task 1 y prueba en la demo en Task 4).
3. **Mes sin citas atendidas ni faltas:** la inasistencia es «—», no «0 %» ni «NaN %» (test en Task 1).
4. **Imprimir antes de que cargue el logo:** el PDF sale sin logo; la impresión automática espera a las imágenes y a las fuentes (Task 3).
5. **Constancia con una atención de otro paciente o que no existe:** «No encontramos esa atención», sin romper la página (Task 3).

---

### Task 1: Lógica pura de reportes

**Files:**
- Create: `src/core/reports.ts`
- Test: `scripts/reports.test.mjs`

**Interfaces:**
- Produces (exportado de `src/core/reports.ts`, sin imports; tipos estructurales locales):
  - `type YM = { year: number; month: number }` (month 0–11)
  - `type RPatient = { id: string; createdAt: string }`, `type RAppt = { start: string; status: string; serviceId: string }`, `type RVisit = { patientId: string; dentistId?: string; date: string; amount: number; paid: number }`
  - `ymOf(d: Date): YM`, `addMonths(ym: YM, n: number): YM`, `sameYM(a: YM, b: YM): boolean`, `inMonth(iso: string, ym: YM): boolean` (fecha local).
  - `canSeeMonth(ym: YM, now: Date, pro: boolean): boolean` — Pro: cualquier mes no futuro; Gratis: el actual o el anterior.
  - `monthSummary(d: { patients: RPatient[]; appts: RAppt[]; visits: RVisit[] }, ym: YM): { cobrado: number; atenciones: number; atendidas: number; noVino: number; inasistencia: number | null; nuevos: number }` — `inasistencia = noVino / (atendidas + noVino)`, `null` si la suma es 0.
  - `owedTotal(visits: RVisit[]): number` — suma por paciente de `amount - paid`, solo saldos > 0 (el mismo número que Seguimiento → Con saldo).
  - `monthlyCollected(visits: RVisit[], end: YM, n = 12): { ym: YM; cobrado: number }[]` — de más antiguo a `end`.
  - `byDentist(visits: RVisit[], ym: YM): { dentistId?: string; atenciones: number; cobrado: number; porCobrar: number }[]` — de las atenciones de ese mes; por cobrado, mayor primero.
  - `byService(appts: RAppt[], ym: YM): { serviceId: string; atendidas: number }[]` — citas `atendida` del mes; mayor primero.
  - `niceTicks(max: number, count = 4): number[]` — `0` y pasos redondos (1, 2, 2.5, 5 × 10ⁿ); el último ≥ `max`; `[0]`→`[0, 1]` cuando `max` es 0.

- [ ] **Step 1: Write the failing tests** (`new Date(año, mes, día, h, m)` para no depender de la zona): bordes de mes (30 nov 23:30 es noviembre; 1 dic 00:10 es diciembre); `addMonths` con cambio de año (ene −1 → dic del año anterior; dic +1 → ene); `canSeeMonth` (Gratis: actual y anterior sí, dos atrás no, futuro no; Pro: dos atrás sí, futuro no); `monthSummary` con citas atendida/no_vino/reservada y visitas de otro mes (cobrado = suma de `paid` del mes, `nuevos` por `createdAt`); inasistencia `null` sin citas y `0.25` con 3 atendidas y 1 falta; `owedTotal` no resta un pago de más de otro paciente; `monthlyCollected` da 12 meses con ceros en los vacíos y termina en `end`; `byDentist` agrupa sin dentista aparte; `byService` cuenta solo `atendida`; `niceTicks(1450)` → `[0, 500, 1000, 1500]`, `niceTicks(0)` → `[0, 1]`, `niceTicks(80)` → `[0, 20, 40, 60, 80]`.
- [ ] **Step 2: Run** `node --test scripts/reports.test.mjs` → FAIL (no existe el módulo).
- [ ] **Step 3: Implement** `src/core/reports.ts` con las firmas de arriba.
- [ ] **Step 4: Run** `npm test` → todo pasa.
- [ ] **Step 5: Commit** `feat(reportes): lógica pura de meses, resumen y barras`.

### Task 2: El presupuesto viaja en la dirección

**Files:**
- Modify: `src/modules/clinical/budget.ts`
- Test: `scripts/budget.test.mjs`

**Interfaces:**
- Produces: `budgetKey(chart: ChartState): string` — piezas por tratar, en orden FDI, «16c.46c.38e» (`c` = caries en alguna cara, `e` = extracción indicada; la extracción manda); `chartFromKey(key: string): ChartState` — el odontograma mínimo que da el mismo presupuesto; ignora lo que no entiende (pieza no numérica, letra desconocida).

- [ ] **Step 1: Failing tests:** ida y vuelta (`budgetFromChart(chartFromKey(budgetKey(c)), S)` igual a `budgetFromChart(c, S)` con el odontograma de la demo); piezas sin nada por tratar no salen; `chartFromKey("16c.xx.99z.")` → solo la 16; clave vacía → `{}`.
- [ ] **Step 2: Run** → FAIL. **Step 3:** implementar. **Step 4:** `npm test` pasa. **Step 5: Commit** `feat(presupuesto): clave corta del odontograma para imprimir`.

### Task 3: Hoja A4 con logo (presupuesto y constancia)

**Files:**
- Create: `src/app/panel/pacientes/[id]/imprimir/page.tsx` (envoltorio de servidor que pasa `params`), `src/modules/panel/PrintSheet.tsx`
- Modify: `src/modules/panel/PanelShell.tsx` (`print:hidden` en la barra, `print:p-0` en `main`), `src/app/globals.css` (`@page { size: A4; margin: 14mm }` y fondo blanco al imprimir), `src/modules/panel/PatientFile.tsx` (botones)

**Interfaces:**
- Consumes: `budgetKey`, `chartFromKey`, `budgetFromChart`, `budgetTotal` (Task 2); `ClinicLogo`; `clinicAddress`, `phoneLabel`, `fmtDate`, `soles`.
- Ruta: `/panel/pacientes/<id>/imprimir?doc=presupuesto&piezas=<clave>` (sin `piezas`: el odontograma de la última atención) y `?doc=constancia&visita=<id>`.

- [ ] **Step 1:** `PrintSheet`: en pantalla, una barra con «‹ Volver a la ficha» y «Imprimir o guardar PDF» (oculta al imprimir) y la hoja (fondo blanco, ancho A4 en pantalla grande, todo el ancho en el celular). Encabezado: logo + nombre, dirección, celular del consultorio. Título del documento, fecha, paciente y DNI. Presupuesto: tabla pieza · tratamiento · precio («desde»), total («aproximado» si hay «desde») y la nota de precios referenciales. Constancia: fecha y título de la atención, quién atendió, monto, pagado, saldo, y «No es un comprobante de pago SUNAT». Pie: «Emitido el <hoy> con GoDental».
- [ ] **Step 2:** Impresión automática una sola vez al estar lista: espera `document.fonts.ready` y que las `<img>` de la hoja terminen de cargar (o fallen), luego `window.print()`.
- [ ] **Step 3:** Estados: paciente de otro consultorio o inexistente → «No encontramos este paciente»; `visita` ajena o inexistente → «No encontramos esa atención»; presupuesto sin piezas → «No hay nada marcado por tratar en el odontograma» (sin imprimir solo).
- [ ] **Step 4:** En la ficha: «Imprimir / PDF» al lado de «Enviar por WhatsApp» en Presupuesto (con `piezas` del odontograma en pantalla) y «Constancia de pago» en cada atención; los dos abren pestaña nueva.
- [ ] **Step 5:** `npm run check` pasa; en la demo, la hoja se ve y el diálogo de imprimir se abre; en la vista previa de impresión no sale la barra lateral.
- [ ] **Step 6: Commit** `feat(papeles): presupuesto y constancia de pago con logo para imprimir`.

### Task 4: Reportes (Gratis + Pro)

**Files:**
- Create: `src/app/panel/reportes/page.tsx`, `src/modules/panel/MonthBars.tsx`
- Modify: `src/core/types.ts` (`FeatureKey` + `"reportes"`), `src/core/features.ts` (`reportes: { label: "Reportes completos", description: "Cualquier mes, 12 meses de cobros y resultados por dentista y por servicio.", plan: "pro", ready: true }`), `src/modules/panel/PanelShell.tsx` (menú «Reportes», `adminOnly`), `src/core/data/seed.ts` (pacientes con su fecha de alta; una paciente nueva este mes con su cita atendida y su atención de hoy), `src/core/data/demo-adapter.ts` (`KEY = "dental-demo-v5"`)

**Interfaces:**
- Consumes: todo `src/core/reports.ts` (Task 1); `hasFeature`; `canManage`; `ProBadge`.
- `MonthBars({ data: { label: string; value: number; current: boolean }[], format: (n: number) => string })` — columnas rectas, un color (el mes elegido en carbon, los demás en carbon claro), `niceTicks`, el valor al pasar el dedo o el mouse.

- [ ] **Step 1:** Página: título «Reportes», navegación ‹ mes › (Gratis: solo actual y anterior; más atrás, la flecha se apaga y queda el aviso Pro). Resumen en una franja: Cobrado (el número principal), Atenciones, Citas atendidas, No vinieron (con % de inasistencia o «—»), Pacientes nuevos. Aparte, «Por cobrar» del consultorio con enlace a Seguimiento → Con saldo. La nota sobre «Cobrado».
- [ ] **Step 2:** Pro: «Cobrado en 12 meses» (`MonthBars`), tabla por dentista y tabla por servicio del mes elegido. Sin `reportes`: cada parte es un aviso «Con el plan Pro ves… Pídelo a quien administra tu sistema.» con `ProBadge`.
- [ ] **Step 3:** El asistente no ve «Reportes» en el menú y, si entra por la dirección, ve que es del dentista a cargo.
- [ ] **Step 4:** Datos de la demo con números en el mes actual y el anterior; `KEY` v5.
- [ ] **Step 5:** `npm run check` y `npm test` pasan; en la demo: Cúspide (Gratis) ve el mes y el anterior y el aviso Pro; con `reportes` prendido desde Administración ve todo. 1440 px y 375 px sin desbordes.
- [ ] **Step 6: Commit** `feat(reportes): reporte del mes y reportes completos Pro`.

### Task 5: Migración 0013 — el plan y los módulos solo los cambia GoDental

**Files:**
- Create: `supabase/migrations/0013_plan_protegido.sql`

- [ ] **Step 1:** Trigger `before update on public.clinics` (función en `private`, `security definer`, `search_path = ''`): si `new.plan` o `new.features` son distintos de los anteriores y la petición viene de un usuario de la app (`auth.role()` es `authenticated` o `anon`) que no es superadmin, error «Solo GoDental puede cambiar el plan o los módulos del consultorio.». Configuración solo guarda sus campos, así que no la afecta.
- [ ] **Step 2:** `update public.clinics set features = features || '{"reportes": true}' where plan = 'pro';` (los consultorios Pro ya tienen Reportes completos).
- [ ] **Step 3: Commit** `feat(seguridad): solo GoDental cambia el plan y los módulos (0013)`. Se aplica en producción con el sí de Diego; después se prueba dentro de una transacción que se deshace.

### Task 6: Página de GoDental, manual y guía

**Files:**
- Modify: `src/modules/marketing/Landing.tsx` (INCLUDED suma «Presupuesto y constancia de pago con tu logo» y «Reporte del mes: cobros, atenciones y faltas»)
- Manual de uso y guía de pruebas (documentos de Claude, fuera del repo).

- [ ] **Step 1:** Landing. **Step 2:** `npm run check` y `npm run build` pasan. **Step 3: Commit** `feat(landing): papeles con logo y reporte del mes en lo incluido`. **Step 4:** Manual (Papeles, Reportes, Plan Pro) y guía (casos de impresión, Gratis/Pro, asistente sin Reportes).
