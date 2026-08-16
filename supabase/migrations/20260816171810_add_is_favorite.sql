-- お気に入りフラグ。個人利用向けに memories へインライン（tags/share_ids と同じ簡素化方針、
-- 別テーブルは持たない）。RLS は既存の memories ポリシー（自分の行のみ update 可）で完結する。
alter table memories
  add column is_favorite boolean not null default false;

-- お気に入り絞り込み（例: where is_favorite）を速くする部分索引。true の行のみを対象にする。
create index memories_favorite_idx on memories (user_id, taken_at desc)
  where is_favorite;
