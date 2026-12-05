# PR 2 · Agenda semanal, Llegó, Seguimiento y Recordar a los de mañana — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que el consultorio vea su semana, marque quién llegó a la sala, recuerde a los de mañana en una sola lista y tenga una página de Seguimiento (controles, faltas, cumpleaños, saldos) con WhatsApp listo.

**Architecture:** Toda la lógica de fechas y listas va en un módulo puro sin imports (`src/core/followup.ts`) probado con `node --test`. Las pantallas (Agenda, Seguimiento) solo leen con `useLive` y escriben con `data.update`. Dos columnas nuevas y nulas (`arrived_at`, `last_contacted_at`) en la migración aditiva 0012; ningún estado ni función SQL cambia.

**Tech Stack:** Next.js 16 (App Router, client pages), Tailwind, Supabase (Postgres + RLS), capa `data` con adaptador demo (localStorage) y Supabase, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-05-funciones-odontosys-design.md` (secciones B1, B2, B3, C y Base de datos).

## Global Constraints

- Todo Gratis y para todo el equipo (dentista a cargo y asistente): Seguimiento entra al menú sin `adminOnly`.
- «Llegó» guarda `arrivedAt` (hora) **sin cambiar el estado** de la cita; «Atendida» / «No vino» siguen igual.
- Migración `0012_seguimiento.sql`, aditiva: `appointments.arrived_at timestamptz null`, `patients.last_contacted_at timestamptz null`. Aplicarla en producción necesita el sí de Diego, antes de fusionar.
- Recordatorios: sigue siendo un toque por paciente (sin API de WhatsApp).
- Mensajes nuevos en `src/modules/messaging/whatsapp.ts`, con `lines()` y el tono de los actuales («Hola X 👋», un dato por línea con ícono, `*negrita*`, siguiente paso claro).
- Textos de la interfaz en español de Perú, sin jerga técnica. Ancho completo (sin `max-w` en las páginas).
- No se toca `.env.local`, ni claves; nada de `service_role` en el código.
- Archivos existentes en CRLF: editarlos con la herramienta Edit.

## Review Focus

1. **`birthDate` leído como UTC** ("1990-12-28" → 27 dic a las 19:00 en Lima): el cumpleaños sale un día antes. Se lee como fecha local (test en Task 1).
2. **Cumpleaños el 29 de febrero** en un año no bisiesto: se celebra el 28 de febrero (test en Task 1).
3. **Cambio de año**: cumpleaños del 2 de enero visto el 28 de diciembre, y la semana del 28 dic 2026 al 3 ene 2027 (tests en Task 1).
4. **Guardar `arrivedAt` / `lastContactedAt` antes de que exista la columna** (preview o producción sin 0012): la escritura falla; la pantalla debe mostrar el error, no fingir que guardó (Tasks 3 y 5: `try/catch` con mensaje `role="alert"`).
5. **Volver de WhatsApp recarga la página en el celular**: las marcas «Enviado» de Recordar a los de mañana deben seguir ahí (localStorage por fecha, Task 4).

---

### Task 1: Lógica pura de semana, sala y Seguimiento

**Files:**
- Create: `src/core/followup.ts`
- Test: `scripts/followup.test.mjs`

**Interfaces:**
- Produces (todo exportado de `src/core/followup.ts`, sin imports; tipos locales estructurales):
  - `type FPatient = { id: string; birthDate?: string; lastContactedAt?: string }`
  - `type FAppt = { patientId: string; start: string; status: string }`
  - `type FVisit = { patientId: string; date: string; amount: number; paid: number }`
  - `weekStart(d: Date): Date` — lunes 00:00 local de esa semana.
  - `weekDays(d: Date): Date[]` — 7 fechas, lunes a domingo, a las 00:00.
  - `waitLabel(arrivedAt: string, now: number): string` — «En sala · recién llegó» (< 1 min), «En sala · hace 12 min», «En sala · hace 1 h 5 min», «En sala · hace 2 h».
  - `controlDue<P extends FPatient>(patients: P[], appts: FAppt[], visits: FVisit[], now: Date): { patient: P; last: string; months: number }[]` — última cita `atendida` o atención hace 6 meses o más (meses de calendario) y sin cita próxima (`reservada` | `confirmada` | `por_verificar` con `start > now`). Sin historial → fuera. Orden: la más antigua primero.
  - `missedNotBack<P extends FPatient>(patients: P[], appts: FAppt[], visits: FVisit[], now: Date): { patient: P; missedAt: string }[]` — su último `no_vino` cae en los últimos 90 días, después no hay cita `atendida` ni atención, y no tiene cita próxima. Orden: falta más reciente primero.
  - `birthdaysSoon<P extends FPatient>(patients: P[], now: Date, days = 7): { patient: P; date: Date; inDays: number; age: number }[]` — próximo cumpleaños entre hoy y hoy + `days`; `birthDate` "AAAA-MM-DD" leído como fecha local; 29 feb → 28 feb en año no bisiesto. Orden: `inDays`.
  - `withBalance<P extends FPatient>(patients: P[], visits: FVisit[]): { patient: P; debt: number }[]` — suma de `amount - paid` > 0. Orden: deuda mayor primero.
  - `contactedRecently(p: FPatient, now: Date, days = 30): boolean`
  - `contactedLast<T extends { patient: FPatient }>(items: T[], now: Date): T[]` — los escritos hace ≤ 30 días al final, sin cambiar el orden dentro de cada grupo.
  - `dueTomorrow<A extends FAppt>(appts: A[], now: Date): A[]` — citas `reservada` de mañana (fecha local), por hora.

- [ ] **Step 1: Write the failing tests** in `scripts/followup.test.mjs` (fechas con `new Date(año, mes, día, h, m)` para no depender de la zona horaria; ISO con `.toISOString()`):

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { weekStart, weekDays, waitLabel, controlDue, missedNotBack, birthdaysSoon, withBalance, contactedRecently, contactedLast, dueTomorrow } from "../src/core/followup.ts";

const D = (y, m, d, h = 10, min = 0) => new Date(y, m - 1, d, h, min);
const iso = (...a) => D(...a).toISOString();

test("weekStart: miércoles y domingo caen en el lunes de su semana", () => {
  assert.deepEqual(weekStart(D(2026, 12, 9)), D(2026, 12, 7, 0));
  assert.deepEqual(weekStart(D(2026, 12, 13)), D(2026, 12, 7, 0));
  assert.deepEqual(weekStart(D(2026, 12, 7, 0)), D(2026, 12, 7, 0));
});
test("weekDays: lunes a domingo, cruzando el año", () => {
  const w = weekDays(D(2027, 1, 1));
  assert.equal(w.length, 7);
  assert.deepEqual(w[0], D(2026, 12, 28, 0));
  assert.deepEqual(w[6], D(2027, 1, 3, 0));
});
test("waitLabel", () => {
  const t = D(2026, 12, 5, 10, 0);
  assert.equal(waitLabel(t.toISOString(), t.getTime() + 30_000), "En sala · recién llegó");
  assert.equal(waitLabel(t.toISOString(), t.getTime() + 12 * 60_000), "En sala · hace 12 min");
  assert.equal(waitLabel(t.toISOString(), t.getTime() + 65 * 60_000), "En sala · hace 1 h 5 min");
  assert.equal(waitLabel(t.toISOString(), t.getTime() + 120 * 60_000), "En sala · hace 2 h");
});
// controlDue: now = 5 dic 2026
//  - atendida 1 may 2026, nada más → sale, months 7
//  - atendida 1 may 2026 + reservada 10 dic 2026 → no sale
//  - atendida 1 jul 2026 → no sale (5 meses)
//  - solo atención (visit) 20 may 2026 → sale, last = esa fecha
//  - atendida 1 ene 2026 y atención 1 nov 2026 → no sale (cuenta la más reciente)
//  - sin historial → no sale
//  - orden: la más antigua primero
// missedNotBack: now = 5 dic 2026
//  - no_vino 15 nov 2026 → sale con missedAt
//  - no_vino 1 ago 2026 → no sale (más de 90 días)
//  - no_vino 15 nov + atendida 25 nov → no sale
//  - no_vino 15 nov + atención 25 nov → no sale
//  - no_vino 15 nov + reservada 12 dic → no sale
// birthdaysSoon:
//  - now 28 dic 2026, "2000-01-02" → inDays 5, age 27, date 2 ene 2027
//  - now 28 dic 2026, "1990-12-28" → inDays 0, age 36
//  - now 28 dic 2026, "2000-12-20" → no sale; "2000-01-10" → no sale (13 días)
//  - now 25 feb 2027, "2004-02-29" → inDays 3, date 28 feb 2027
//  - sin birthDate → no sale; orden por inDays
// withBalance: visits 50/50 + 1450/1000 → debt 450; otro paciente 120/120 → no sale; orden deuda mayor primero
// contactedRecently / contactedLast: now 5 dic; hace 10 días → true y va al final; hace 40 días → false; orden estable
// dueTomorrow: now 5 dic 2026 10:00
//  - reservada 6 dic 09:30 y 6 dic 08:00 → salen, 08:00 primero
//  - confirmada 6 dic, reservada 5 dic, cancelada 6 dic, reservada 7 dic → no salen
```

Cada línea de comentario es un `test(...)` con sus `assert`, usando esos valores exactos.

- [ ] **Step 2: Run to verify they fail**

Run: `npm test`
Expected: FAIL — `followup.ts` no existe (ERR_MODULE_NOT_FOUND); `csv.test.mjs` sigue pasando.

- [ ] **Step 3: Implement `src/core/followup.ts`** con las firmas de Interfaces. Meses de calendario: `(ny - ly) * 12 + (nm - lm) - (nd < ld ? 1 : 0)`. Fecha de nacimiento: `split("-")` → `new Date(y, m - 1, d)`; si es 29 feb y el año destino no es bisiesto, usar 28. «Hoy» = `now` a las 00:00 local.

- [ ] **Step 4: Run to verify they pass**

Run: `npm test`
Expected: PASS, todos (csv + followup).

- [ ] **Step 5: Commit**

```bash
git add src/core/followup.ts scripts/followup.test.mjs
git commit -m "feat(seguimiento): lógica pura de semana, sala y listas de seguimiento"
```

---

### Task 2: Migración 0012, tipos y datos de demostración

**Files:**
- Create: `supabase/migrations/0012_seguimiento.sql`
- Modify: `src/core/types.ts` (Appointment, Patient)
- Modify: `src/core/data/seed.ts`, `src/core/data/demo-adapter.ts` (KEY)

**Interfaces:**
- Produces: `Appointment.arrivedAt?: string`, `Patient.lastContactedAt?: string` (ISO). `rows.ts` ya los mapea a `arrived_at` / `last_contacted_at`; `select("*")` ya los trae.

- [ ] **Step 1: Write the migration**, estilo de 0011 (comentario de una línea `-- 0012 · …`, `add column if not exists`), las dos columnas `timestamptz null`, sin default, sin tocar funciones ni políticas (las políticas `*_staff` «for all» ya cubren la escritura del equipo).

- [ ] **Step 2: Add the two optional fields** a los tipos.

- [ ] **Step 3: Seed de demostración** para que cada lista tenga a alguien: paciente `p4` (Jorge Salazar Vega) con atención hace 210 días y sin citas → «Les toca control»; `p5` (María Chávez Ramos) con cita `no_vino` hace 20 días → «Faltaron»; `p3` (Lucía) con `birthDate` = 2015 + mes/día de hoy + 3 días → «Cumpleaños»; `p1` ya debe S/ 450 → «Con saldo». DNIs de 8 dígitos y celulares `519000001xx` como los demás. Subir `KEY` a `"dental-demo-v4"` con el motivo en el comentario (la demo guardada se rehace con los datos nuevos).

- [ ] **Step 4: Verify**

Run: `npm run check`
Expected: tsc sin errores; eslint solo con los 3 avisos de `<img>` que ya existían.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/0012_seguimiento.sql src/core/types.ts src/core/data/seed.ts src/core/data/demo-adapter.ts
git commit -m "feat(seguimiento): migración 0012 (arrived_at, last_contacted_at) y demo"
```

---

### Task 3: Agenda Día / Semana y «Llegó»

**Files:**
- Create: `src/modules/panel/WeekView.tsx`
- Modify: `src/app/panel/page.tsx`

**Interfaces:**
- Consumes: `weekDays`, `weekStart`, `waitLabel` (Task 1); `Appointment.arrivedAt` (Task 2).
- Produces: `WeekView({ day, appts, patientName, dentistColor, onOpenDay }: { day: Date; appts: Appointment[]; patientName: (id: string) => string; dentistColor: (id?: string) => string; onOpenDay: (d: Date) => void })` — `appts` ya filtradas (sin canceladas, con el filtro de dentista aplicado).

- [ ] **Step 1: Interruptor Día / Semana** en la cabecera de la Agenda (estado `view: "dia" | "semana"`, dos botones con `aria-pressed`). En Semana, ‹ › mueven 7 días y el título dice la semana («7 – 13 dic»). Los chips de filtro por dentista siguen funcionando en las dos vistas.

- [ ] **Step 2: `WeekView`**: desde `lg`, 7 columnas iguales (lunes a domingo), cada una con el día («Lun 7»; hoy resaltado) y sus citas por hora: hora, nombre del paciente, barra con el color del dentista, `StatusPill`. Menos de `lg`: lista por día (solo días con citas; «Sin citas esta semana» si no hay ninguna). Tocar una cita o el encabezado de un día llama `onOpenDay` → vuelve a Día en esa fecha. En Semana la columna lateral (calendario + resumen) se oculta y la semana usa todo el ancho.

- [ ] **Step 3: «Llegó»** en las tarjetas de citas de **hoy** con estado `reservada` o `confirmada` y sin `arrivedAt`: `data.update("appointments", id, { arrivedAt: new Date().toISOString() })`. Con `arrivedAt` y estado todavía `reservada`/`confirmada`, la tarjeta muestra la etiqueta `waitLabel(arrivedAt, now)` y un enlace «Deshacer» (`arrivedAt: undefined`). Si la escritura falla, mensaje `role="alert"` en la tarjeta («No se pudo guardar. Revisa tu conexión.»).

- [ ] **Step 4: Resumen del día** suma la fila «En sala» (citas con `arrivedAt` y estado `reservada`/`confirmada`).

- [ ] **Step 5: Verify**

Run: `npm run check` y `npm test`
Expected: limpios como en Task 2.
Luego en la demo (`dental-demo`, puerto 3100, `/panel`): Semana muestra 7 columnas a 1440 px y lista por día a 375 px; tocar una cita abre ese día; «Llegó» muestra «En sala · recién llegó», el resumen cuenta 1 en sala, «Deshacer» lo quita; sin errores en consola.

- [ ] **Step 6: Commit**

```bash
git add src/modules/panel/WeekView.tsx src/app/panel/page.tsx
git commit -m "feat(agenda): vista semanal y «Llegó» con tiempo en sala"
```

---

### Task 4: Recordar a los de mañana

**Files:**
- Create: `src/modules/panel/RemindTomorrow.tsx`
- Modify: `src/app/panel/page.tsx`

**Interfaces:**
- Consumes: `dueTomorrow` (Task 1); `reminderMessage`, `waLink` (existentes).
- Produces: `RemindTomorrow({ clinic, appts, patients, services, dentists, onClose })` — panel en la misma página (no ventana flotante: no hay componente de diálogo y en el celular un panel en línea funciona mejor).

- [ ] **Step 1: Botón «Recordar a los de mañana (N)»** en la vista Día cuando el día mostrado es hoy o mañana y `N = dueTomorrow(...)` > 0 (todas las citas, sin el filtro de dentista).

- [ ] **Step 2: El panel** lista cada cita: hora, paciente, servicio, dentista, y un botón de WhatsApp (`reminderMessage` con `isToday: false`) que abre en otra pestaña y marca la fila «Enviado ✓». Cabecera «2 de 5 enviados». Las marcas se guardan en `localStorage` con la clave `godental:recordados:<AAAA-MM-DD de mañana>` (lista de ids), así siguen al volver de WhatsApp. Una línea de ayuda: «WhatsApp no deja enviar a todos de golpe: es un toque por paciente.»

- [ ] **Step 3: Verify**

Run: `npm run check`
Expected: limpio.
En la demo: el botón aparece hoy con la cita reservada de mañana; tocar WhatsApp marca «Enviado ✓»; recargar la página mantiene la marca.

- [ ] **Step 4: Commit**

```bash
git add src/modules/panel/RemindTomorrow.tsx src/app/panel/page.tsx
git commit -m "feat(agenda): recordar a los de mañana en una lista"
```

---

### Task 5: Página Seguimiento

**Files:**
- Create: `src/app/panel/seguimiento/page.tsx`
- Modify: `src/modules/messaging/whatsapp.ts`
- Modify: `src/modules/panel/PanelShell.tsx` (NAV)

**Interfaces:**
- Consumes: `controlDue`, `missedNotBack`, `birthdaysSoon`, `withBalance`, `contactedRecently`, `contactedLast` (Task 1); `Patient.lastContactedAt` (Task 2).
- Produces (en `whatsapp.ts`):
  - `controlMessage(o: { firstName: string; clinic: Pick<Clinic, "name" | "slug">; months: number })`
  - `missedMessage(o: { firstName: string; clinic: Pick<Clinic, "name" | "slug"> })`
  - `birthdayMessage(o: { firstName: string; clinicName: string })`
  - `balanceMessage(o: { firstName: string; clinicName: string; debt: number })`
  Los de control y faltas cierran con el enlace a la página del consultorio (`${origin()}/c/${slug}`) para reservar.

- [ ] **Step 1: Mensajes** en el tono de los actuales: control («Ya pasaron *7 meses* desde tu última visita…», propone el control y la limpieza), faltas («no pudiste venir a tu última cita», ofrece otra hora), cumpleaños (saludo del equipo, sin vender), saldo («💳 Saldo pendiente: *S/ 450*», pagarlo en la próxima visita; «si ya lo pagaste, avísanos y lo actualizamos»).

- [ ] **Step 2: La página** `PageHeader` «Seguimiento» con el total de personas por atender. Cuatro listas con `id` (`control`, `faltaron`, `cumpleanos`, `con-saldo`) y su número; desde `xl` en dos columnas, en el celular una debajo de otra. Cada fila: nombre (enlace a `/panel/pacientes/<id>`), motivo («Última visita: 1 may · hace 7 meses», «Faltó el 15 nov», «Cumple 27 el sáb 2 ene» / «Hoy cumple 36», «Debe S/ 450») y botón de WhatsApp. Al tocarlo: abre WhatsApp y guarda `lastContactedAt = ahora` (si falla, aviso `role="alert"`). Quien recibió mensaje en los últimos 30 días baja al final de cada lista, en gris, con «Le escribiste el 3 dic». Lista vacía: una línea tranquila («Nadie por ahora.»).

- [ ] **Step 3: Menú**: `{ href: "/panel/seguimiento", label: "Seguimiento" }` después de Pacientes, para todo el equipo.

- [ ] **Step 4: Verify**

Run: `npm run check` y `npm test`
Expected: limpios.
En la demo: las cuatro listas tienen a Jorge, María, Lucía y Rosa; tocar WhatsApp manda a Rosa al final con «Le escribiste el …»; los mensajes abren con el texto completo; la página entra a 375 px sin desbordar.

- [ ] **Step 5: Commit**

```bash
git add src/app/panel/seguimiento/page.tsx src/modules/messaging/whatsapp.ts src/modules/panel/PanelShell.tsx
git commit -m "feat(seguimiento): página con controles, faltas, cumpleaños y saldos"
```

---

### Task 6: Página de GoDental, manual y guía de pruebas

**Files:**
- Modify: `src/modules/marketing/Landing.tsx` (INCLUDED)
- Docs: manual de uso (pestaña 1) y Guía de pruebas, en el documento de Claude.

- [ ] **Step 1:** Sumar a `INCLUDED`: «Seguimiento de pacientes: controles, faltas, cumpleaños y saldos». (Papeles y reporte del mes llegan con el PR 3.)
- [ ] **Step 2:** Manual: Agenda (Día / Semana, Llegó, Recordar a los de mañana) y la sección nueva Seguimiento. Guía de pruebas: un caso por función con lo que debe verse.
- [ ] **Step 3: Verify** `npm run check`, `npm test`, `npm run build` → limpios.
- [ ] **Step 4: Commit**

```bash
git add src/modules/marketing/Landing.tsx
git commit -m "feat(landing): Seguimiento de pacientes en lo incluido"
```
