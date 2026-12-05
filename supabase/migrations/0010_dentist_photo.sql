-- 0010 · Foto de cada dentista, para la sección «Quién te atiende» de la página pública.
-- Se guarda la URL pública del archivo en el depósito «vitrina» (carpeta del consultorio), como el logo y las fotos.
-- Vacía = se muestran sus iniciales en un círculo de su color.
alter table public.dentists
  add column if not exists photo text
  check (photo is null or (char_length(photo) <= 500 and photo ~ '^https://'));
