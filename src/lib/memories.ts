import { supabase } from "@/lib/supabase";
import { guessExt, type UploadInput } from "@/lib/media";

export type { UploadInput };

// ArrayBuffer から SHA-256 の16進文字列を作る（まずWeb向け: crypto.subtle）
// TODO: 実機(Hermes)対応は expo-crypto に差し替える
async function sha256Hex(buf: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// メディアを Storage に保存し memories に記録する（将来R2へ差し替える地点）。
// 挿入した本物の memory id を返す（呼び出し側で仮ID→本物IDの差し替えに使う）。
export async function uploadMemory(input: UploadInput): Promise<string> {
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) throw new Error("未ログインです");

  // ローカルURIを取得してバイト列に（ハッシュ計算とアップロードで再利用）
  const res = await fetch(input.uri);
  const buf = await res.arrayBuffer();
  const contentHash = await sha256Hex(buf);

  const uuid = crypto.randomUUID();
  const ext = guessExt(input);
  const storageKey = `${userId}/${uuid}.${ext}`;
  const contentType =
    res.headers.get("content-type") ??
    (input.type === "video" ? "video/mp4" : "image/jpeg");

  const up = await supabase.storage
    .from("memories")
    .upload(storageKey, buf, { contentType, upsert: false });
  if (up.error) throw up.error;

  const ins = await supabase
    .from("memories")
    .insert({
      user_id: userId,
      type: input.type,
      storage_key: storageKey,
      original_name: input.originalName,
      content_hash: contentHash,
      taken_at: new Date(input.takenAt).toISOString(),
      tags: [],
    })
    .select("id")
    .single();
  if (ins.error) {
    // insert に失敗したらアップロード済みファイルを掃除
    await supabase.storage.from("memories").remove([storageKey]);
    throw ins.error;
  }
  return ins.data.id as string;
}

// アップロードごとに、その memory を単一モードでタグ付けする順次キュー。
// UI はブロックせず裏で1件ずつ処理する（遅いAIに同時多発で投げない＝確実）。
// タグ付けの失敗はアップロード成功を覆さない（握りつぶしてログのみ・連鎖は止めない）。
let tagQueue: Promise<void> = Promise.resolve();

// image を渡すと、その縮小済み base64 データURLでAI処理する（原本はStorageに保存済み・
// 関数側のメモリ節約のため）。未指定なら関数が Storage から原本をDLして処理する。
export function enqueueTagging(memoryId: string, image?: string): void {
  tagQueue = tagQueue
    .then(async () => {
      const { error } = await supabase.functions.invoke("tag", {
        body: image ? { memoryId, image } : { memoryId },
      });
      if (error) {
        console.warn("tagging failed:", memoryId, error.message ?? error);
      }
    })
    .catch(() => {}); // 直前の失敗で連鎖を止めない
}

// 指定 memory の現在のタグを取得（詳細画面で表示・編集の元にする）
export async function getMemoryTags(id: string): Promise<string[]> {
  const { data, error } = await supabase
    .from("memories")
    .select("tags")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data?.tags ?? [];
}

// 指定 memory の fresh な署名付きURLと種別を取得（詳細画面用）。
// 署名URLは1時間で失効するため、リロード/ディープリンク時は params を信じず都度これで取り直す。
export async function getMemoryMedia(
  id: string,
): Promise<{
  uri: string;
  type: "image" | "video";
  isFavorite: boolean;
} | null> {
  const { data, error } = await supabase
    .from("memories")
    .select("storage_key, type, is_favorite")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

  const signed = await supabase.storage
    .from("memories")
    .createSignedUrl(data.storage_key, 3600); // 1時間有効
  if (signed.error) throw signed.error;

  return {
    uri: signed.data.signedUrl,
    type: data.type === "video" ? "video" : "image",
    isFavorite: !!data.is_favorite,
  };
}

// お気に入りフラグを更新する。RLSで自分の行のみ可。
export async function setFavorite(id: string, value: boolean): Promise<void> {
  const { error } = await supabase
    .from("memories")
    .update({ is_favorite: value })
    .eq("id", id);
  if (error) throw error;
}

// タグ列を保存する（前後空白除去・空文字/重複を除いてから更新）。RLSで自分の行のみ可
export async function updateMemoryTags(
  id: string,
  tags: string[],
): Promise<string[]> {
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const t of tags) {
    const v = t.trim();
    if (v && !seen.has(v)) {
      seen.add(v);
      cleaned.push(v);
    }
  }
  const { error } = await supabase
    .from("memories")
    .update({ tags: cleaned })
    .eq("id", id);
  if (error) throw error;
  return cleaned;
}

// 選んだ memories を削除する（Storage 実体 → DB 行 の順）。RLSで自分の行のみ。
// 共有への紐付けは memories.share_ids が行に載るため、行削除で自動的に解消される。
export async function deleteMemories(ids: string[]): Promise<void> {
  if (ids.length === 0) return;

  // 実体削除のため storage_key を集める（存在チェックも兼ねる）
  const { data, error } = await supabase
    .from("memories")
    .select("storage_key")
    .in("id", ids);
  if (error) throw error;

  const keys = (data ?? []).map((m) => m.storage_key);
  if (keys.length > 0) {
    // 実体削除は best-effort（失敗しても行削除は進める＝ユーザーの意図を優先）
    const rm = await supabase.storage.from("memories").remove(keys);
    if (rm.error) console.warn("storage remove failed:", rm.error.message);
  }

  const del = await supabase.from("memories").delete().in("id", ids);
  if (del.error) throw del.error;
}

export type MemoryItem = {
  id: string;
  uri: string; // 署名付きURL（private バケットの一時閲覧URL）
  type: "image" | "video";
  originalName: string | null;
  takenAt: number; // epoch ms
};

// memories 行に署名付きURLを付けて MemoryItem[] にする（listMemories/listFavorites 共通）
async function toItems(
  rows:
    | {
        id: string;
        type: string;
        storage_key: string;
        original_name: string | null;
        taken_at: string;
      }[]
    | null,
): Promise<MemoryItem[]> {
  if (!rows || rows.length === 0) return [];
  const keys = rows.map((m) => m.storage_key);
  const signed = await supabase.storage
    .from("memories")
    .createSignedUrls(keys, 3600); // 1時間有効
  if (signed.error) throw signed.error;
  const urlByKey = new Map(
    (signed.data ?? []).map((s) => [s.path, s.signedUrl]),
  );
  return rows.map((m) => ({
    id: m.id,
    uri: urlByKey.get(m.storage_key) ?? "",
    type: m.type === "video" ? "video" : "image",
    originalName: m.original_name,
    takenAt: new Date(m.taken_at).getTime(),
  }));
}

// 自分の memories を取得し、各メディアの署名付きURLを付けて返す（新しい順）
export async function listMemories(): Promise<MemoryItem[]> {
  const { data, error } = await supabase
    .from("memories")
    .select("id, type, storage_key, original_name, taken_at")
    .order("taken_at", { ascending: false });
  if (error) throw error;
  return toItems(data);
}

// お気に入り（is_favorite=true）のみを新しい順で取得
export async function listFavorites(): Promise<MemoryItem[]> {
  const { data, error } = await supabase
    .from("memories")
    .select("id, type, storage_key, original_name, taken_at")
    .eq("is_favorite", true)
    .order("taken_at", { ascending: false });
  if (error) throw error;
  return toItems(data);
}

// uri のファイル内容の SHA-256（重複チェック用）
export async function hashOfUri(uri: string): Promise<string> {
  const res = await fetch(uri);
  const buf = await res.arrayBuffer();
  return sha256Hex(buf);
}

// 自分の既存 content_hash の集合
export async function existingHashes(): Promise<Set<string>> {
  const { data, error } = await supabase
    .from("memories")
    .select("content_hash");
  if (error) throw error;
  return new Set((data ?? []).map((m) => m.content_hash));
}

// 指定した共有(箱)に入っている memories を取得（署名付きURL付き・新しい順）
export async function listShareMemories(
  shareId: string,
): Promise<MemoryItem[]> {
  const { data, error } = await supabase
    .from("memories")
    .select("id, type, storage_key, original_name, taken_at")
    .contains("share_ids", [shareId])
    .order("taken_at", { ascending: false });
  if (error) throw error;
  if (!data || data.length === 0) return [];

  const keys = data.map((m) => m.storage_key);
  const signed = await supabase.storage
    .from("memories")
    .createSignedUrls(keys, 3600);
  if (signed.error) throw signed.error;

  const urlByKey = new Map(
    (signed.data ?? []).map((s) => [s.path, s.signedUrl]),
  );

  return data.map((m) => ({
    id: m.id,
    uri: urlByKey.get(m.storage_key) ?? "",
    type: m.type === "video" ? "video" : "image",
    originalName: m.original_name,
    takenAt: new Date(m.taken_at).getTime(),
  }));
}
