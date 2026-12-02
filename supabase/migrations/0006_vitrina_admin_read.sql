-- Borrar un archivo por la API de Storage también lee la fila (DELETE ... RETURNING),
-- así que el dentista a cargo necesita poder leer los archivos de su consultorio en la vitrina.
-- Las fotos se siguen sirviendo por su URL pública; esto solo afecta a la API.
drop policy if exists vitrina_admin_read on storage.objects;
create policy vitrina_admin_read on storage.objects for select to authenticated
  using (bucket_id = 'vitrina' and private.is_clinic_admin(((storage.foldername(name))[1])::uuid));
