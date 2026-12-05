# GoDental — sistema para consultorios dentales

Prototipo 100 % gratuito para consultorios de barrio en Perú: página del consultorio, reservas con adelanto por Yape/Plin, asistente de chat, “¿Dónde te molesta?” con la arcada dental, panel del dentista con historia clínica y odontograma en vista de arcada, cuenta del paciente y superadmin.

Consultorio de ejemplo (ficticio): **Cúspide Dental**.

## Cómo correrlo

```powershell
npm install
copy .env.example .env.local   # y completa los valores
npm run dev
```

Abre http://localhost:3000:

| Ruta | Quién | Qué ve |
| --- | --- | --- |
| `/` | Cualquiera | Página de GoDental (venta a dentistas) |
| `/c/[slug]` | Vecinos y pacientes | Página del consultorio: precios, reserva, chat, mapa. Ejemplo: `/c/cuspide` |
| `/paciente?c=[slug]` | Paciente | Sus citas y su odontograma con DNI + código (ejemplo: `45678912` / `123456`) |
| `/ingresar` | Equipo y superadmin | Única puerta de entrada; después cada quien va a su zona |
| `/panel` | Dentista a cargo y asistente | Agenda, adelantos, pacientes. Configuración solo el dentista a cargo |
| `/admin` | Superadmin | Consultorios, planes y módulos, invitar al dentista a cargo |

### Roles

| Rol | Cómo se obtiene | Puede |
| --- | --- | --- |
| Superadmin (GoDental) | Invitación por SQL (ver abajo) | Todo, en todos los consultorios |
| Dentista a cargo (`admin`) | Lo invita el superadmin o otro dentista a cargo | Su consultorio completo: configuración, precios, equipo |
| Asistente (`staff`) | Lo invita el dentista a cargo | Agenda, pacientes, adelantos e historias. No toca configuración ni precios |
| Paciente | Su DNI + código de 6 dígitos | Solo sus citas, atenciones y archivos compartidos |

Nadie se asigna permisos: una cuenta nueva sin invitación no ve nada. La invitación se acepta sola al entrar con el **correo confirmado** que fue invitado.

Sin las variables de Supabase la app usa una demo que guarda todo en el navegador.

Revisión antes de subir cambios: `npm run check` (tipos + lint) y `npm run build`.

## Base de datos (Supabase)

Aplicar en orden: `supabase/migrations/0001_init.sql`, `0002_public_functions.sql`, `0002b_fixes.sql`, `0003_security_hardening.sql`, `0004_roles_invitations.sql`, `0005_vitrina_admin.sql`, `0006_vitrina_admin_read.sql`, `0007_dentists.sql`, `0008_data_integrity.sql`, `0009_plan_limits.sql`, `0010_dentist_photo.sql`, `0011_clinic_socials.sql`. Datos de ejemplo: `supabase/seed.sql`. (En el proyecto actual están aplicadas hasta la 0011.)

**Primer superadmin** (una sola vez, en Supabase → SQL Editor, con tu correo):

```sql
insert into public.invitations (email, role) values ('tu-correo@ejemplo.com', 'superadmin');
```

Luego entra a `/ingresar` → «Activar mi cuenta» con ese correo, confirma el correo y vuelve a entrar.

**Supabase → Authentication:**
- *Sign In / Providers → Email:* deja activo *Confirm email* (sin eso, alguien podría registrarse con el correo de un invitado) y pide contraseñas de 8 caracteres o más. *Leaked password protection* solo existe en el plan Pro de Supabase.
- *URL Configuration:* Site URL = tu dominio (por ejemplo `https://godental-pe.vercel.app`; cualquier ruta de ese dominio ya queda permitida) y en Redirect URLs agrega `https://tu-dominio/ingresar` y `http://localhost:3000/**` (el comodín cubre también `/ingresar?nueva=1`, el enlace de nueva contraseña). No agregues comodines de `*.vercel.app`: cualquiera puede crear un proyecto con ese dominio.
- *Emails → SMTP Settings:* sin un SMTP propio, Supabase solo envía correos a los miembros de tu organización en Supabase (y unos pocos por hora), así que los dentistas invitados no recibirían el correo para activar su cuenta. Opciones gratis: Brevo (300 correos al día) o tu Gmail con una contraseña de aplicación (`smtp.gmail.com`, puerto 587).
- *Emails → Templates:* pega `supabase/templates/confirmar-cuenta.html` en **Confirm signup** (asunto `{{ if .Data.clinic_name }}{{ .Data.clinic_name }} te invitó a GoDental{{ else }}Confirma tu correo para entrar a GoDental{{ end }}`; el nombre del consultorio llega desde el enlace de invitación `?c=slug`) y `supabase/templates/nueva-contrasena.html` en **Reset password** (asunto «Crea una nueva contraseña de GoDental»).

## Publicar (gratis)

1. Sube la carpeta a un repositorio de GitHub (`.env.local` no se sube: está en `.gitignore`).
2. En Vercel: *Add New → Project* → importa el repositorio. El nombre del proyecto da el dominio gratis: `nombre.vercel.app`.
3. *Environment Variables:* `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_KEY` y `NEXT_PUBLIC_SALES_WHATSAPP` (copiadas de `.env.local`), `NEXT_PUBLIC_SITE_URL` = `https://nombre.vercel.app`, y opcional `GROQ_API_KEY` para el asistente con IA. **No** pongas `NEXT_PUBLIC_DEMO_HINTS` en producción.
4. *Deploy.* Cada vez que subas cambios a GitHub, Vercel publica solo.
5. Vuelve a Supabase → *URL Configuration* con ese dominio.

El plan Hobby de Vercel es gratis pero solo para uso no comercial: sirve para el piloto gratuito; cuando empieces a cobrar, pasa a Vercel Pro o a otro proveedor.
- **Pacientes:** entran con su DNI y su **código de paciente** de 6 dígitos (está en su ficha del panel).

## Seguridad

- **Secretos:** `.env.local` nunca se sube (está en `.gitignore`). La clave publicable de Supabase puede ir en el navegador; la **service_role** jamás va en el código ni en el navegador. `GROQ_API_KEY` solo se usa en el servidor.
- **Datos por consultorio:** Row Level Security en todas las tablas; el personal solo ve su consultorio.
- **Público sin cuenta:** solo lee la vitrina (consultorio, servicios, promociones, preguntas) y opera por funciones del servidor que validan todo: `public_book` (horario libre, adelanto, número de operación único, máximo 3 citas próximas por DNI), `public_busy` (horarios ocupados sin datos personales), `patient_portal` y `patient_cancel` (DNI + código, bloqueo de 15 minutos tras 5 intentos fallidos).
- **Funciones internas** de permisos en el esquema `private`, fuera de la API.
- **Archivos:** buckets privados para capturas de Yape y archivos clínicos, con límite de tamaño y tipo; el paciente solo abre lo que el doctor marcó como visible, por enlaces firmados de 1 hora.
- **Navegador:** cabeceras de seguridad (CSP, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, HSTS) en `next.config.ts`.
- **IA:** el asistente nunca envía DNI ni datos clínicos a la IA; la ruta `/api/bot/ai` acepta solo peticiones de la propia página y limita 20 preguntas cada 10 minutos por visitante.
- **Pendiente antes de usar con pacientes reales:** confirmación de correo activa y SMTP propio en Supabase Auth (la protección contra contraseñas filtradas requiere el plan Pro); revisar la política de privacidad (Ley 29733); no cargar datos reales en la demo.

## Arquitectura: monolito modular

```
src/
  core/            tipos, datos, formato, módulos activables (features)
    data/          contrato de datos + adaptador demo (navegador) y Supabase
  components/      interfaz común, dientes en vista oclusal, logo
  modules/
    scheduling/    horarios libres
    booking/       reserva + adelanto Yape/Plin
    bot/           motor del asistente (mismo para web y WhatsApp) + widget web
    clinical/      odontograma en arcada e historial
    panel/         panel del dentista, ingreso y ficha del paciente
    portal/        cuenta del paciente
    site/          página pública del consultorio
  app/             rutas: /c/[slug], /panel, /paciente, /admin, /api/bot/ai
supabase/          migraciones y datos de ejemplo
```

Reglas para no reescribir:

1. **Multi-consultorio:** toda fila lleva `clinicId`.
2. **Configuración, no código:** servicios, horarios, textos del bot, promociones y logo se editan desde el panel.
3. **Piezas intercambiables:** datos (`core/data/adapter.ts`), IA (`app/api/bot/ai/route.ts`), canales del bot (`modules/bot/engine.ts`).
4. **Módulos Pro por interruptor:** `core/features.ts` + `/admin`.

## Próximos pasos

- Asistente en WhatsApp: webhook de la API oficial de Meta que llama al mismo `botTurn`.
- Reemplazar las fotos de ejemplo (`public/demo`, créditos en `public/demo/credits.json`) por fotos propias de cada consultorio.
