import { supabase } from "@/lib/supabase";

export type Share = {
  id: string;
  name: string;
  createdAt: number; // epoch ms
};

// 共有の箱を作る
export async function createShare(name: string): Promise<void> {
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) throw new Error("未ログインです");

  const { error } = await supabase.from("shares").insert({
    user_id: userId,
    name,
  });
  if (error) throw error;
}

// 自分の共有を新しい順で取得
export async function listShares(): Promise<Share[]> {
  const { data, error } = await supabase
    .from("shares")
    .select("id, name, created_at")
    .order("created_at", { ascending: false });
  if (error) throw error;

  return (data ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    createdAt: new Date(s.created_at).getTime(),
  }));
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
