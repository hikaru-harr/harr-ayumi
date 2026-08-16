// 共有(shares)の DB 行 → アプリ用 Share 型への純粋マッピング。
// Supabase を import しないので、そのままユニットテストできる（shares.ts から利用）。

export type Share = {
  id: string;
  name: string;
  createdAt: number; // epoch ms
  shareToken: string | null;
  expiresAt: number | null; // null = 無期限
  hasPassword: boolean;
};

// shares テーブルの1行（SHARE_COLS で取得する形）
export type ShareRow = {
  id: string;
  name: string;
  created_at: string;
  share_token: string | null;
  expires_at: string | null;
  password_hash: string | null;
};

// DB 行を Share に変換する。日時は epoch(ms)、expires_at 未設定は null(無期限)、
// password_hash の有無を hasPassword に落とす（ハッシュ自体はクライアントに渡さない）。
export function toShare(row: ShareRow): Share {
  return {
    id: row.id,
    name: row.name,
    createdAt: new Date(row.created_at).getTime(),
    shareToken: row.share_token,
    expiresAt: row.expires_at ? new Date(row.expires_at).getTime() : null,
    hasPassword: row.password_hash != null,
  };
}
