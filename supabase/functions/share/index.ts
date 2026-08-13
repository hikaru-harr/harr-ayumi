// 公開ダウンロードページ用 Edge Function
//   トークンを受け取り、共有を検証（期限・パスワード）して
//   その共有に入った写真だけを署名付きURLで返す。
//   service_role はこの関数（サーバー）内でのみ使用する。
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

async function sha256(s: string): Promise<string> {
  const buf = new TextEncoder().encode(s);
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "content-type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  try {
    const { token, password } = await req.json();
    if (!token) return json({ error: "no_token" }, 400);

    // RLSをバイパスする管理者クライアント（サーバー内のみ）
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // トークンで共有を1件だけ厳密に取得
    const { data: share, error: shareErr } = await admin
      .from("shares")
      .select("id, name, expires_at, password_hash")
      .eq("share_token", token)
      .maybeSingle();
    if (shareErr) {
      return json({ error: "server_error", detail: shareErr.message }, 500);
    }
    if (!share) return json({ error: "not_found" }, 404);

    // 期限切れ
    if (share.expires_at && new Date(share.expires_at) < new Date()) {
      return json({ error: "expired" }, 410);
    }

    // パスワード検証（設定されている場合のみ）
    if (share.password_hash) {
      if (!password) return json({ error: "password_required" }, 401);
      const h = await sha256(String(password).trim());
      if (h !== share.password_hash) {
        return json({ error: "wrong_password" }, 401);
      }
    }

    // その共有に入った写真だけを取得
    const { data: mems } = await admin
      .from("memories")
      .select("id, type, storage_key, original_name, taken_at")
      .contains("share_ids", [share.id])
      .order("taken_at", { ascending: false });

    const keys = (mems ?? []).map((m: { storage_key: string }) => m.storage_key);
    let urlByKey = new Map<string, string>();
    if (keys.length) {
      const { data: signed } = await admin.storage
        .from("memories")
        .createSignedUrls(keys, 3600);
      urlByKey = new Map(
        (signed ?? []).map((s: { path: string; signedUrl: string }) => [
          s.path,
          s.signedUrl,
        ]),
      );
    }

    // ローカルは署名URLが内部ホスト(kong:8000)になるのでブラウザ用URLへ置換
    const publicBase =
      Deno.env.get("PUBLIC_SUPABASE_URL") ?? "http://127.0.0.1:54321";
    const items = (mems ?? []).map(
      (m: {
        id: string;
        type: string;
        storage_key: string;
        original_name: string | null;
      }) => ({
        id: m.id,
        type: m.type,
        originalName: m.original_name,
        url: (urlByKey.get(m.storage_key) ?? "").replace(
          "http://kong:8000",
          publicBase,
        ),
      }),
    );

    return json({ name: share.name, items });
  } catch (e) {
    return json({ error: "server_error", detail: String(e) }, 500);
  }
});
