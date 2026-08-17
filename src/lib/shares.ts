import { supabase } from "@/lib/supabase";
import { toShare, type Share } from "@/lib/share-mappers";

export type { Share };

const SHARE_COLS =
  "id, name, created_at, share_token, expires_at, password_hash";

// パスワードの SHA-256（16進）
async function hashPassword(pw: string): Promise<string> {
  const buf = new TextEncoder().encode(pw);
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// 共有の箱を作る
// 共有(箱)を作り、その id を返す（作成直後にリンク発行する等で使う）
export async function createShare(name: string): Promise<string> {
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) throw new Error("未ログインです");

  const { data, error } = await supabase
    .from("shares")
    .insert({ user_id: userId, name })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

// 自分の共有を新しい順で取得
export async function listShares(): Promise<Share[]> {
  const { data, error } = await supabase
    .from("shares")
    .select(SHARE_COLS)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(toShare);
}

// 単一の共有を取得
export async function getShare(shareId: string): Promise<Share | null> {
  const { data, error } = await supabase
    .from("shares")
    .select(SHARE_COLS)
    .eq("id", shareId)
    .maybeSingle();
  if (error) throw error;
  return data ? toShare(data) : null;
}

// 共有リンクを発行/更新（トークンは初回だけ生成、期限は毎回設定）
export async function publishShare(
  shareId: string,
  expiresAt: number | null,
  password: string | null,
): Promise<Share> {
  const current = await getShare(shareId);
  if (!current) throw new Error("共有が見つかりません");
  const token = current.shareToken ?? crypto.randomUUID().replace(/-/g, "");
  const passwordHash = password ? await hashPassword(password) : null;
  const { error } = await supabase
    .from("shares")
    .update({
      share_token: token,
      expires_at: expiresAt ? new Date(expiresAt).toISOString() : null,
      password_hash: passwordHash,
    })
    .eq("id", shareId);
  if (error) throw error;
  return {
    ...current,
    shareToken: token,
    expiresAt,
    hasPassword: passwordHash != null,
  };
}

// 共有リンクを解除（トークン/期限/パスワードをクリア＝リンク無効化）
export async function unpublishShare(shareId: string): Promise<Share> {
  const current = await getShare(shareId);
  if (!current) throw new Error("共有が見つかりません");
  const { error } = await supabase
    .from("shares")
    .update({ share_token: null, expires_at: null, password_hash: null })
    .eq("id", shareId);
  if (error) throw error;
  return { ...current, shareToken: null, expiresAt: null, hasPassword: false };
}

// 選んだ写真を共有(箱)に追加する（各 memory の share_ids に shareId を足す）
export async function addMemoriesToShare(
  shareId: string,
  memoryIds: string[],
): Promise<void> {
  if (memoryIds.length === 0) return;

  const { data, error } = await supabase
    .from("memories")
    .select("id, share_ids")
    .in("id", memoryIds);
  if (error) throw error;

  for (const m of data ?? []) {
    if (m.share_ids.includes(shareId)) continue; // 既に入っていれば飛ばす
    const { error: upErr } = await supabase
      .from("memories")
      .update({ share_ids: [...m.share_ids, shareId] })
      .eq("id", m.id);
    if (upErr) throw upErr;
  }
}

// 選んだ写真を共有(箱)から外す（各 memory の share_ids から shareId を除く）。
// 写真自体は削除しない＝他の共有やタイムラインには残る。
export async function removeMemoriesFromShare(
  shareId: string,
  memoryIds: string[],
): Promise<void> {
  if (memoryIds.length === 0) return;

  const { data, error } = await supabase
    .from("memories")
    .select("id, share_ids")
    .in("id", memoryIds);
  if (error) throw error;

  for (const m of data ?? []) {
    if (!m.share_ids.includes(shareId)) continue; // 入っていなければ飛ばす
    const { error: upErr } = await supabase
      .from("memories")
      .update({
        share_ids: m.share_ids.filter((s: string) => s !== shareId),
      })
      .eq("id", m.id);
    if (upErr) throw upErr;
  }
}

// 共有(箱)そのものを削除する。写真は消さない＝先に全 memory から shareId を外して
// 孤立参照を残さず、その後 shares 行を削除する。RLSで自分の共有のみ可。
export async function deleteShare(shareId: string): Promise<void> {
  const { data, error } = await supabase
    .from("memories")
    .select("id")
    .contains("share_ids", [shareId]);
  if (error) throw error;
  await removeMemoriesFromShare(
    shareId,
    (data ?? []).map((m) => m.id),
  );

  const { error: delErr } = await supabase
    .from("shares")
    .delete()
    .eq("id", shareId);
  if (delErr) throw delErr;
}

export type PublicShareItem = {
  id: string;
  type: "image" | "video";
  originalName: string | null;
  url: string;
};

export type PublicShareResult =
  | { ok: true; name: string; items: PublicShareItem[] }
  | { ok: false; error: string };

// 公開ページから Edge Function を呼び、共有の中身を取得（ログイン不要）
export async function fetchPublicShare(
  token: string,
  password?: string,
): Promise<PublicShareResult> {
  const base = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const anon = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";
  const res = await fetch(`${base}/functions/v1/share`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: anon,
      Authorization: `Bearer ${anon}`,
    },
    body: JSON.stringify({ token, password }),
  });
  const data = await res.json();
  if (!res.ok) return { ok: false, error: data?.error ?? "error" };
  return { ok: true, name: data.name, items: data.items };
}
