# Redes sociales del consultorio — diseño corto

Aprobado por el dueño del proyecto el 2026-12-05 («Sí, hazlo así»).

## Para qué
En Perú el paciente revisa el Instagram, el Facebook o el TikTok del consultorio antes de ir (videos, antes y después,
comentarios): le da confianza. Y quien ya los sigue en redes debería poder reservar sin buscar la página.

- **Meta:** cada consultorio guarda sus tres redes en el panel; su página las muestra y lleva al perfil con un toque;
  el panel le da un enlace para la bio que abre la reserva directo.
- **Fuera:** mostrar publicaciones dentro de la web (pide apps aprobadas por Meta y TikTok), otras redes.
- **Lo que lo haría fallar:** íconos arriba que saquen al paciente antes de reservar; que alguien guarde un enlace a
  otro sitio (engañoso) que la página muestre como si fuera la red del consultorio.

## Enfoques
1. **Tres columnas con el enlace completo** (`instagram`, `facebook`, `tiktok`): el panel acepta `@usuario` o el enlace
   y guarda siempre el enlace limpio. Elegido: Facebook tiene páginas con enlaces sin usuario
   (`profile.php?id=…`), así que guardar solo el usuario no alcanza; y la página no tiene que armar nada.
2. Una columna JSON `socials`: más flexible para sumar redes, pero sin reglas por campo en la base. Descartado.
3. Guardar solo el usuario: no cubre esas páginas de Facebook. Descartado.

## Lo decidido
- **Datos:** migración 0011, tres `text not null default ''`. La base solo acepta vacío o un enlace `https://` del
  dominio de cada red (mismas reglas que `src/core/validate.ts`), hasta 200 caracteres.
- **Panel:** Configuración → Consultorio, sección «Redes sociales» con los tres campos (se guardan con «Guardar cambios»,
  como el resto) y el «Enlace para tu bio» (`/c/<slug>?reservar=1`) con botón «Copiar».
- **Página:** íconos en el pie y en «Ubicación y horario»; solo los que estén llenos; abren en pestaña nueva
  (`rel="noopener noreferrer"`), con nombre accesible («Instagram de Consultorio X»). Nada en la portada ni en la barra.
- **Demo:** datos de ejemplo en `seed.ts`.
- **Manual:** se actualiza.

## Para quien lo construya
Íconos dibujados en SVG propio (sin librería nueva). Producción: la migración se aplica solo con la aprobación explícita
del dueño.
