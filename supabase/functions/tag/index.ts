// AIタグ付け Edge Function
//   memoryId を受け取り、その画像を OpenAI互換API(Vision) に渡してタグを生成し、
//   memories.tags を更新する。プロバイダ(OpenRouter/Ollama/他)は環境変数で差し替え可能。
//   service_role / AI_API_KEY はこの関数内(サーバー)のみで使用する。
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { encodeBase64 } from "https://deno.land/std@0.224.0/encoding/base64.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "content-type": "application/json" },
  });
}

function extToMime(key: string): string {
  const ext = key.split(".").pop()?.toLowerCase();
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "gif") return "image/gif";
  return "image/jpeg";
}

// AIの応答からタグ配列を取り出す（```json や前置きが混ざっても拾う）
function parseTags(text: string): string[] {
  const cleaned = text.replace(/```json/gi, "").replace(/```/g, "").trim();
  const start = cleaned.indexOf("[");
  const end = cleaned.lastIndexOf("]");
  const slice = start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned;
  try {
    const arr = JSON.parse(slice);
    if (Array.isArray(arr)) {
      return arr.map((t) => String(t).trim()).filter(Boolean).slice(0, 5);
    }
  } catch (_) {
    // 失敗時は空
  }
  return [];
}

type PendingMem = { id: string; storage_key: string };

// 1枚の画像にAIタグを付けてDBを更新する。付けたタグを返す（失敗時は例外）。
// providedDataUrl があればそれ（クライアントで縮小済みの base64）を使い、Storageから
// 原本をDLしない（フル解像度を扱うとワーカーのメモリ上限に達するため）。
async function tagOne(
  admin: any,
  mem: PendingMem,
  providedDataUrl?: string,
): Promise<string[]> {
  let dataUrl = providedDataUrl;
  if (!dataUrl) {
    // 画像をStorageから取得して data URL(base64) に
    const dl = await admin.storage.from("memories").download(mem.storage_key);
    if (dl.error || !dl.data) {
      throw new Error(`download_failed: ${dl.error?.message ?? "no data"}`);
    }
    const bytes = new Uint8Array(await dl.data.arrayBuffer());
    dataUrl = `data:${extToMime(mem.storage_key)};base64,${encodeBase64(bytes)}`;
  }

  // OpenAI互換API（プロバイダは環境変数で差し替え可能。ロックインしない）
  const baseUrl = Deno.env.get("AI_BASE_URL") ?? "https://openrouter.ai/api/v1";
  const apiKey = Deno.env.get("AI_API_KEY") ?? "";
  const model = Deno.env.get("AI_MODEL") ?? "google/gemini-2.0-flash-001";

  // AI呼び出しがハングしても関数全体を巻き込まないよう単発でタイムアウトさせる
  const timeoutMs = Number(Deno.env.get("AI_TIMEOUT_MS") ?? "120000");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      signal: ctrl.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text:
                  'この画像に写っているものや雰囲気を表す日本語のタグを最大5個、JSON配列だけで返してください。説明や前置きは不要です。例: ["旅行","海","夕日"]',
              },
              { type: "image_url", image_url: { url: dataUrl } },
            ],
          },
        ],
      }),
    });
  } catch (e) {
    // AbortError(タイムアウト)を含む fetch 失敗
    throw new Error(`ai_fetch_failed: ${String(e)}`);
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    throw new Error(`ai_error ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content ?? "[]";
  const aiTags = parseTags(text);

  // 更新直前に現在のタグを読み、AIタグと和集合にする。
  // AI呼び出し中にユーザーが手動で付けたタグを上書きで消さないため。
  const cur = await admin
    .from("memories")
    .select("tags")
    .eq("id", mem.id)
    .maybeSingle();
  if (cur.error) throw new Error(`reread_failed: ${cur.error.message}`);
  // 既存タグを優先しつつAIタグを足すが、合計は最大5に制限する。
  // （AI応答は parseTags で5に切っているが、既存タグとの和集合で5を超えないため）
  const MAX_TAGS = 5;
  const existing: string[] = cur.data?.tags ?? [];
  const merged = [...existing];
  for (const t of aiTags) {
    if (merged.length >= MAX_TAGS) break;
    if (!merged.includes(t)) merged.push(t);
  }

  const up = await admin
    .from("memories")
    .update({ tags: merged })
    .eq("id", mem.id);
  if (up.error) throw new Error(`update_failed: ${up.error.message}`);
  return merged;
}

// サーバ側の直列キュー。単一モードの背景タグ付けを「1枚ずつ」処理する
// （遅いモデルに同時多発で投げない＝メモリ/負荷を抑える）。per_worker では
// ワーカーが再利用されるため、同一ワーカーが捌く invoke 間でこの状態が効く。
let tagChain: Promise<unknown> = Promise.resolve();

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  try {
    const body = await req.json().catch(() => ({}));
    const memoryId: string | undefined = body?.memoryId;
    // クライアントが縮小した画像(base64 データURL)。あれば Storage DL せずこれを使う。
    const inlineImage: string | undefined = body?.image;

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // --- 単一指定モード（memoryId あり）---
    if (memoryId) {
      const { data: mem, error: memErr } = await admin
        .from("memories")
        .select("id, storage_key, type")
        .eq("id", memoryId)
        .maybeSingle();
      if (memErr) return json({ error: "query_error", detail: memErr.message }, 500);
      if (!mem) return json({ error: "not_found" }, 404);
      if (mem.type !== "image") return json({ tags: [] }); // 動画は対象外
      // AI処理は時間がかかる(ローカルの遅いモデルで数十秒)。リクエストを長時間
      // 保持するとローカル Edge Runtime にワーカーを打ち切られる(546)ため、
      // レスポンスは即返し、実処理は背景で行う。さらに tagChain で直列化し
      // 「前の1枚が終わってから次」を保証する。
      const job = tagChain
        .catch(() => {}) // 前段の失敗は無視して継続
        .then(() => tagOne(admin, mem, inlineImage))
        .catch((e) => console.error("tag bg failed:", memoryId, String(e)));
      tagChain = job;
      // @ts-ignore Supabase Edge Runtime のグローバル（レスポンス後も処理を継続）
      if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(job);
      return json({ queued: true }, 202);
    }

    // --- バッチモード（memoryId なし）: 未処理(tags空 & image)を最大N件 ---
    // 1回の invoke を短く保つため既定を小さめに（remaining で runTagging が継続処理する）
    const limit = Number(Deno.env.get("TAG_BATCH_LIMIT") ?? "2");
    const { data: pending, error: pErr } = await admin
      .from("memories")
      .select("id, storage_key")
      .eq("type", "image")
      .eq("tags", "{}") // 空配列 = 未タグ
      .limit(limit);
    if (pErr) return json({ error: "query_error", detail: pErr.message }, 500);

    const targets = pending ?? [];
    // 1件ずつ順に処理（1件が失敗しても残りは続行）
    const results: { id: string; ok: boolean; tags?: string[]; error?: string }[] = [];
    for (const mem of targets) {
      try {
        const tags = await tagOne(admin, mem);
        results.push({ id: mem.id, ok: true, tags });
      } catch (e) {
        results.push({ id: mem.id, ok: false, error: String(e) });
      }
    }
    const done = results.filter((r) => r.ok).length;
    // remaining: この limit で拾いきれず未処理が残っている可能性（=再度叩けば続く）
    return json({ processed: targets.length, done, remaining: targets.length === limit, results });
  } catch (e) {
    return json({ error: "server_error", detail: String(e) }, 500);
  }
});
