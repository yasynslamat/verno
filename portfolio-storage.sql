-- Verno portfolio image storage
-- Run this script once in Supabase Dashboard > SQL Editor.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio', 'portfolio', true, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can view Verno portfolio" on storage.objects;
create policy "Public can view Verno portfolio"
on storage.objects for select
to public
using (bucket_id = 'portfolio');

drop policy if exists "Verno admin can upload portfolio" on storage.objects;
create policy "Verno admin can upload portfolio"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'portfolio'
  and lower(coalesce(auth.jwt() ->> 'email', '')) = 'matisahray@gmail.com'
);

drop policy if exists "Verno admin can delete portfolio" on storage.objects;
create policy "Verno admin can delete portfolio"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'portfolio'
  and lower(coalesce(auth.jwt() ->> 'email', '')) = 'matisahray@gmail.com'
);
