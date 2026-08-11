-- ============================================================
-- Ayumi 初期スキーマ
--   memories … 思い出1件（写真 or 動画）。タグは配列カラムに内包し、
--               中間テーブルや tags 辞書は持たない（個人利用向けのシンプル構成）
-- ============================================================

create table memories (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade, -- 所有ユーザー
  type          text not null check (type in ('image', 'video')),          -- 種別（documentは将来追加）
  storage_key   text not null,            -- Storage上のパス {user_id}/{uuid}.{拡張子}
  original_name text,                     -- 元のファイル名（日本語可・表示用）
  content_hash  text not null,            -- ファイル内容のSHA-256（重複判定に使用）
  title         text,                     -- タイトル（任意）
  taken_at      timestamptz not null,     -- 撮影日＝タイムラインの並び順
  location      jsonb,                    -- 場所（任意）例: {"name":"京都","lat":35.0,"lng":135.7}
  note          text,                     -- メモ（任意）
  tags          text[] not null default '{}',  -- AIタグ等の名前配列（例: {"旅行","家族"}）
  created_at    timestamptz not null default now(),

  -- 同一ユーザーが「全く同じ内容のファイル」を二重登録できないようにする
  unique (user_id, content_hash)
);

-- タイムライン取得を速くする索引（ユーザーごと・新しい順）
create index memories_user_taken_at_idx on memories (user_id, taken_at desc);

-- タグでの絞り込み・集計を速くする GIN 索引（例: where tags @> '{旅行}'）
create index memories_tags_idx on memories using gin (tags);

-- ============================================================
-- RLS（行レベルセキュリティ）: 自分のデータだけ CRUD 可能
--   タグも memories に内包されるので、この1テーブルの制御で完結する
-- ============================================================
alter table memories enable row level security;

-- ログインユーザー(authenticated)にテーブル操作を許可（触れる行は下のRLSで自分のみに制限）
grant select, insert, update, delete on memories to authenticated;

create policy "select_own_memories" on memories
  for select using (auth.uid() = user_id);
create policy "insert_own_memories" on memories
  for insert with check (auth.uid() = user_id);
create policy "update_own_memories" on memories
  for update using (auth.uid() = user_id);
create policy "delete_own_memories" on memories
  for delete using (auth.uid() = user_id);
