-- ============================================================
-- AIタグ付け Edge Function（tag）は service_role で memories.tags を
-- 更新する。既存の grant は select のみだったため update を追加する。
-- （RLSはバイパスするが、テーブルへの GRANT は別途必要）
-- ============================================================

grant update on memories to service_role;
