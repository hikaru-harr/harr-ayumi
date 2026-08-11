-- ============================================================
-- メディア実体（写真/動画）の置き場となる Storage バケット
--   private（public=false）にして、配信は署名付きURLで行う
--   ファイルは {user_id}/{uuid}.{拡張子} のパスで保存する
-- ============================================================

insert into storage.buckets (id, name, public)
values ('memories', 'memories', false)
on conflict (id) do nothing;

-- ---- Storage の RLS: 自分の user_id フォルダ配下だけ操作可 ----
--   storage.foldername(name)[1] = パスの先頭フォルダ = user_id

create policy "select_own_media" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'memories'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

create policy "insert_own_media" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'memories'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

create policy "delete_own_media" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'memories'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );
