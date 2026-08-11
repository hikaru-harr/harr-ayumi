-- ============================================================
-- shares … 共有の箱（写真/動画を束ねて共有するための単位。階層なし）
--   写真の実体は増やさず、memories.share_ids に「どの箱に入れたか」を持たせる
-- ============================================================

create table shares (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade, -- 所有者
  name       text not null,            -- 例「運動会2026・田中さん用」
  created_at timestamptz not null default now()
);

create index shares_user_idx on shares (user_id, created_at desc);

-- RLS: 自分の共有だけ CRUD 可能
alter table shares enable row level security;
grant select, insert, update, delete on shares to authenticated;

create policy "select_own_shares" on shares
  for select using (auth.uid() = user_id);
create policy "insert_own_shares" on shares
  for insert with check (auth.uid() = user_id);
create policy "update_own_shares" on shares
  for update using (auth.uid() = user_id);
create policy "delete_own_shares" on shares
  for delete using (auth.uid() = user_id);

-- ============================================================
-- memories がどの共有の箱に入っているか（複数可・多対多を配列で表現）
-- ============================================================
alter table memories add column share_ids uuid[] not null default '{}';

-- 「この箱の中身」を速く引くための GIN 索引（例: where share_ids @> '{箱ID}'）
create index memories_share_ids_idx on memories using gin (share_ids);
