-- ============================================================
-- 共有リンク: shares に「推測できないトークン」と「有効期限」を追加
--   share_token … 発行時にセットする一意なトークン（未発行は null）
--   expires_at  … 有効期限（null = 無期限）。発行後に変更可能
-- ============================================================

alter table shares add column share_token text unique;
alter table shares add column expires_at timestamptz;

-- トークンからの逆引き（公開ページがトークンで share を探す）を速くする
create index shares_token_idx on shares (share_token);
