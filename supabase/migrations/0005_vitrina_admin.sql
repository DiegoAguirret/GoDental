-- Logo y fotos de la página pública: los sube y los borra solo el dentista a cargo (o GoDental),
-- igual que el resto de la configuración. La ruta empieza con el id del consultorio.
drop policy if exists vitrina_staff_write on storage.objects;
create policy vitrina_admin_write on storage.objects for insert to authenticated
  with check (bucket_id = 'vitrina' and private.is_clinic_admin(((storage.foldername(name))[1])::uuid));

drop policy if exists vitrina_admin_delete on storage.objects;
create policy vitrina_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'vitrina' and private.is_clinic_admin(((storage.foldername(name))[1])::uuid));
