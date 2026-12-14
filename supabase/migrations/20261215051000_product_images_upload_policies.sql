-- Profile/banner/submission image uploads were failing: product-images bucket
-- had no storage.objects policies, so authenticated uploads were denied by RLS.
-- Allow authenticated users to manage only their own folder:
--   avatars/<uid>/..., banners/<uid>/..., submissions/<uid>/...

drop policy if exists "Users upload own reseller images" on storage.objects;
create policy "Users upload own reseller images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'product-images'
    and (storage.foldername(name))[1] in ('avatars', 'banners', 'submissions')
    and (storage.foldername(name))[2] = (auth.uid())::text
  );

drop policy if exists "Users update own reseller images" on storage.objects;
create policy "Users update own reseller images"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'product-images'
    and (storage.foldername(name))[1] in ('avatars', 'banners', 'submissions')
    and (storage.foldername(name))[2] = (auth.uid())::text
  )
  with check (
    bucket_id = 'product-images'
    and (storage.foldername(name))[1] in ('avatars', 'banners', 'submissions')
    and (storage.foldername(name))[2] = (auth.uid())::text
  );

drop policy if exists "Users delete own reseller images" on storage.objects;
create policy "Users delete own reseller images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'product-images'
    and (storage.foldername(name))[1] in ('avatars', 'banners', 'submissions')
    and (storage.foldername(name))[2] = (auth.uid())::text
  );
