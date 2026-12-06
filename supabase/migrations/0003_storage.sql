-- Photos for issues: private bucket, 5 MB limit, images only.
-- Files are stored as <user id>/<random>.jpg and served through signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('issue-photos', 'issue-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "issue photos: upload into own folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'issue-photos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "issue photos: signed-in users can view"
  on storage.objects for select to authenticated
  using (bucket_id = 'issue-photos');
