# Funciones inspiradas en OdontoSys, ancho de pantalla y limpieza — diseño

Fecha: 2026-12-05 · Rama: `feat/funciones-odontosys`

## Por qué

Diego comparó GoDental con [OdontoSys](https://odontosys.com/) (400 clínicas, 25 años) y pidió sumar lo que sirva a los consultorios de la familia, decidir qué queda gratis, qué se limita y qué pasa a Pro, y quitar o mejorar lo que sobre. Aparte, siente que las pantallas están muy centradas, con mucho margen, y pidió elegir lo mejor con las skills de diseño.

Éxito: el dentista recupera pacientes (controles, faltas, saldos) sin planillas, entrega papeles con su logo y ve cuánto produjo el mes; todo con herramientas gratis y sin prometer nada que el sistema no hace.

Anti-objetivos: mensajes automáticos de pago (WhatsApp API) en esta entrega; prometer copias de seguridad diarias (Supabase gratis no las tiene); un «recibo» que parezca comprobante SUNAT.

## Lo que ya tiene GoDental frente a OdontoSys

| OdontoSys | GoDental hoy |
| --- | --- |
| Agenda por profesional, recordatorio por WhatsApp | Sí (día + calendario del mes; recordatorio con un toque) |
| Odontograma, notas, procedimientos, archivos | Sí |
| Usuarios y permisos | Sí (dentista a cargo / asistente) |
| Presupuesto | Sí, como texto por WhatsApp |
| Vista semanal, aviso de llegada a sala | **No** |
| Próximo control, faltas, cumpleaños | **No** |
| Presupuesto en PDF con logo, recibos | **No** |
| Reportes de producción por doctor, aviso a deudores | **No** (solo el filtro «Con saldo») |
| Exportar a Excel | **No** |
| App en el celular | Web sin «instalar en la pantalla de inicio» |
| Periodontograma, historial de cambios, cuotas, laboratorio, Google Calendar | No — fuera de esta entrega (Diego: «ninguna Pro por ahora») |

## Decisiones

### A. Ancho de pantalla (decidido con design-taste-frontend)

La skill, basada en 247 sitios premiados: el contenedor centrado de 1100–1300 px es «el marco de los sitios genéricos»; lo fuerte es **un par de márgenes ajustados (16–32 px) iguales a ambos lados**, lo grande (fotos, campos de color, tipografía) a todo el ancho, y el ancho máximo solo en los párrafos (largo de línea en `ch`). Para pantallas de trabajo (panel), lo común es el **lienzo fluido** con 24–64 px de margen y el contenido hasta el borde derecho.

- **Página del consultorio** (`/c/[slug]`) y **página de GoDental** (`/`): se quita el tope de 1440 / 1376 px. Márgenes `px-5 sm:px-8` (20 / 32 px) en todas las secciones y en la barra de arriba. Los textos conservan su largo de línea. Revisar a 1440, 1920 y 2400 px que ninguna foto quede más alta que la pantalla (si pasa, se le pone un alto máximo, no un ancho máximo a la página).
- **Panel**: se quita el `max-w-[1320px]`; el lienzo usa todo el ancho junto a la barra lateral con `px-5 md:px-8`. La Agenda ensancha su columna lateral en pantallas muy anchas.

### B. Funciones nuevas y su plan

| Función | Plan | Quién la ve |
| --- | --- | --- |
| Agenda semanal (Día / Semana) | Gratis | Todo el equipo |
| «Llegó» (paciente en sala de espera) | Gratis | Todo el equipo |
| Seguimiento: controles, faltas, cumpleaños, saldos, con WhatsApp listo | Gratis | Todo el equipo |
| Recordar a todos los de mañana | Gratis | Todo el equipo |
| Presupuesto y constancia de pago para imprimir o guardar en PDF | Gratis | Todo el equipo |
| Reporte del mes y el anterior | Gratis | Solo dentista a cargo |
| Reportes completos: cualquier mes, 12 meses, por dentista y por servicio | **Pro** (módulo `reportes`) | Solo dentista a cargo |
| Descargar mis datos en Excel (CSV) | Gratis siempre (los datos son del consultorio) | Solo dentista a cargo |
| Instalar el panel en el celular | Gratis | Todo el equipo |

Ideas para después, con su plan ya decidido: confirmación con un toque desde el recordatorio (Pro; necesita una función pública con token), receta imprimible (Gratis, reutiliza la hoja de impresión), lista de espera (Pro), importar pacientes desde Excel (Gratis).

#### B1. Agenda semanal y «Llegó»
- Interruptor **Día / Semana** en la Agenda. Semana = lunes a domingo, una columna por día con sus citas en orden (hora, paciente, color del dentista, estado); los filtros por dentista siguen. ‹ › mueve una semana. Tocar una cita abre ese día en la vista Día. En el celular la semana es una lista por día.
- Botón **Llegó** en las citas de hoy reservadas o confirmadas: guarda `arrivedAt` (hora) sin cambiar el estado, así no se tocan las funciones de reserva ni de horarios ocupados. La tarjeta muestra «En sala · hace 12 min»; el resumen del día suma «En sala». «Atendida» / «No vino» siguen igual.

#### B2. Seguimiento (página nueva del panel)
Cuatro listas, cada persona con su motivo y un botón de WhatsApp con el mensaje listo:
1. **Les toca control:** su última cita atendida (o atención) fue hace 6 meses o más y no tiene cita próxima.
2. **Faltaron y no volvieron:** tuvo «No vino» en los últimos 90 días y después no tiene cita atendida ni próxima.
3. **Cumpleaños:** hoy y los próximos 7 días (con fecha de nacimiento cargada).
4. **Con saldo:** debe algo en sus atenciones; el mensaje dice cuánto.
- **Le escribí:** al tocar WhatsApp se guarda `lastContactedAt` en el paciente; quien recibió mensaje en los últimos 30 días baja al final con «Le escribiste el 3 dic». Sale de la lista solo cuando reserva o paga.
- Mensajes nuevos en `modules/messaging/whatsapp.ts`, en el tono de los actuales.

#### B3. Recordar a todos los de mañana
En la Agenda (vista Día de mañana, o desde hoy), un botón **Recordar a los de mañana** abre una lista con cada cita reservada de mañana y su botón de WhatsApp; cada uno se marca como enviado en esa pantalla. Sigue siendo un toque por paciente (WhatsApp no permite más sin la API de pago); el texto de venta lo dice así.

#### B4. Papeles con tu logo
Ruta `/panel/pacientes/[id]/imprimir?doc=presupuesto` o `doc=constancia&visita=<id>`: hoja A4 con logo, nombre, dirección y celular del consultorio, paciente y DNI, fecha, líneas y total; se abre el diálogo de imprimir (desde ahí «Guardar como PDF»). Sin la barra del panel al imprimir.
- **Presupuesto:** las mismas líneas que hoy salen del odontograma, con la nota «Precios referenciales; el costo final se confirma tras la evaluación».
- **Constancia de pago:** por atención: monto, pagado, saldo. Dice «No es un comprobante de pago SUNAT».
- Botones **Imprimir / PDF** junto a «Enviar por WhatsApp» en Presupuesto y en cada atención.

#### B5. Reportes (solo dentista a cargo)
Página **Reportes**, visible solo para quien ve Configuración.
- **Gratis:** mes actual y anterior. Cobrado (lo pagado en atenciones de ese mes), Atenciones, Citas atendidas, No vinieron (y el % de inasistencia), Pacientes nuevos, y Por cobrar (saldo total del consultorio) con enlace a Seguimiento → Con saldo.
- **Pro (`reportes`):** cualquier mes, barras de lo cobrado en 12 meses, y tablas por dentista (atenciones, cobrado, por cobrar) y por servicio (citas atendidas). Sin el módulo, esas partes se ven como un aviso «Con el plan Pro…».
- Límite conocido: GoDental guarda lo pagado por atención, no cada pago con su fecha; «Cobrado en el mes» cuenta las atenciones de ese mes. Se dice en la pantalla.
- El asistente puede ver saldos en Pacientes; el reporte se oculta en la interfaz, no en la base (igual que hoy).

#### B6. Descargar mis datos
En Configuración, sección **Tus datos**: tres botones que bajan CSV (UTF-8 con BOM para que Excel respete las tildes): Pacientes, Citas, Atenciones. Solo el dentista a cargo.

#### B7. Instalar en el celular
Manifest solo del panel (`/panel` e `/ingresar`), para que un paciente que guarde la página del consultorio no termine en el panel: nombre «GoDental», `start_url: /panel`, íconos PNG 192 y 512 generados del logo, color de la barra.

### C. Página de GoDental (`/`)
- «Agenda con recordatorios por WhatsApp» → «Agenda con recordatorio por WhatsApp en un toque» (no son automáticos).
- La lista «Todo esto, incluido» suma Seguimiento de pacientes, papeles con tu logo y el reporte del mes.
- Preguntas nuevas: «¿Puedo llevarme mis datos?» (sí, en Excel, desde Configuración) y «¿Están seguros los datos de mis pacientes?» (cada consultorio separado, conexión cifrada, solo tu equipo; sin prometer copias diarias).
- Se borran `public/file.svg`, `globe.svg`, `next.svg`, `vercel.svg` y `window.svg` (restos de la plantilla, nadie los usa).

## Base de datos

Migración `0012_seguimiento.sql` (aditiva, sin tocar funciones):
- `appointments.arrived_at timestamptz null`
- `patients.last_contacted_at timestamptz null`

Aplicarla en producción necesita el sí de Diego. El módulo `reportes` va en `clinics.features` (jsonb): no necesita migración.

## Entregas

Tres PR, cada uno se fusiona con el sí de Diego y actualiza el manual y la guía de pruebas:
1. **Ancho + página de GoDental + Descargar datos + Instalar** (sin migración).
2. **Agenda semanal, Llegó, Seguimiento y Recordar a los de mañana** (migración 0012).
3. **Papeles con logo y Reportes** (Gratis + Pro).

## Lo que queda a criterio de quien construye
Diseño visual de cada pantalla siguiendo el panel actual y las reglas de pantallas de trabajo de design-taste-frontend; textos exactos de los mensajes; cómo se ve la semana en el celular.

## Riesgo abierto
Supabase gratis no hace copias de seguridad automáticas. Mientras tanto, «Descargar mis datos» deja una copia en manos del consultorio. Una copia programada gratis queda para después.
