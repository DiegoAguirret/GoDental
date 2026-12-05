-- 0011 · Redes sociales del consultorio (Instagram, Facebook y TikTok), para su página pública.
-- Se guarda el enlace limpio al perfil; vacío = no se muestra. La app convierte «@usuario» o el enlace copiado del
-- celular en esta forma (src/core/social.ts, mismas expresiones), y la base no acepta otra: así nadie deja en la
-- página un enlace a otro sitio que parezca la red del consultorio.
alter table public.clinics
  add column if not exists instagram text not null default ''
    constraint clinics_instagram_fmt check (instagram = '' or instagram ~ '^https://www\.instagram\.com/[A-Za-z0-9._]{1,30}$'),
  add column if not exists facebook text not null default ''
    constraint clinics_facebook_fmt check (facebook = '' or facebook ~ '^https://www\.facebook\.com/([A-Za-z0-9.-]{1,80}|profile\.php\?id=[0-9]{5,20}|share/[A-Za-z0-9_-]{4,40})$'),
  add column if not exists tiktok text not null default ''
    constraint clinics_tiktok_fmt check (tiktok = '' or tiktok ~ '^https://www\.tiktok\.com/@[A-Za-z0-9._]{2,24}$');
