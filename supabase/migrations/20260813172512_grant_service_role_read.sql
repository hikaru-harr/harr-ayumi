-- ============================================================
-- 公開ページ用 Edge Function は service_role でアクセスする。
-- migration で作成したテーブルには service_role の権限が自動付与
-- されないため、読み取り権限を明示的に付与する。
-- （RLSはバイパスするが、テーブルへの GRANT は別途必要）
-- ============================================================

grant select on shares to service_role;
grant select on memories to service_role;
