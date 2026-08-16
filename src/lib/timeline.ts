// タイムライン(月グルーピング＋グリッド行分割)の純粋ロジック。
// 画面(index.tsx)から切り出してユニットテスト可能にしたもの。

export const COLUMNS = 3; // グリッドの横枚数

export type Photo = {
  id: string;
  uri: string;
  type: "image" | "video";
  originalName: string | null;
  takenAt: number; // 撮影日(EXIF)。取得できなければ追加日にフォールバック
  status: "uploading" | "done" | "failed";
  tags: string[]; // 検索用（AIタグ等）
};

export type Section = { title: string; data: Photo[][] };

// 検索クエリに一致するか（タグ or ファイル名の部分一致・大文字小文字無視）。空クエリは常に一致。
export function matchesQuery(photo: Photo, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (photo.originalName?.toLowerCase().includes(q)) return true;
  return photo.tags.some((t) => t.toLowerCase().includes(q));
}

// クエリで写真を絞り込む（空クエリはそのまま返す）
export function filterPhotos(photos: Photo[], query: string): Photo[] {
  if (!query.trim()) return photos;
  return photos.filter((p) => matchesQuery(p, query));
}

// EXIF の "YYYY:MM:DD HH:MM:SS" を epoch(ms) に変換。失敗時は null
export function parseExifDate(s?: string | null): number | null {
  if (!s) return null;
  const n = s.match(/^(\d{4}):(\d{2}):(\d{2})\s(\d{2}):(\d{2}):(\d{2})/);
  if (!n) return null;
  const [, y, mo, d, h, mi, se] = n.map(Number);
  const t = new Date(y, mo - 1, d, h, mi, se).getTime();
  return Number.isNaN(t) ? null : t;
}

export function monthTitle(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}年${d.getMonth() + 1}月`;
}

export function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

// 再試行(失敗) → 進行中 → 完了 の順。同じ状態内は新しい順
export function statusRank(s: Photo["status"]): number {
  return s === "failed" ? 0 : s === "uploading" ? 1 : 2;
}

// 写真を月ごとにまとめ、各月を横COLUMNS枚ずつの行に分割
export function buildSections(photos: Photo[]): Section[] {
  const sorted = [...photos].sort(
    (a, b) =>
      statusRank(a.status) - statusRank(b.status) || b.takenAt - a.takenAt,
  );
  const groups: Record<string, Photo[]> = {};
  const order: string[] = [];
  for (const p of sorted) {
    const key = monthTitle(p.takenAt);
    if (!groups[key]) {
      groups[key] = [];
      order.push(key);
    }
    groups[key].push(p);
  }
  return order.map((title) => ({ title, data: chunk(groups[title], COLUMNS) }));
}
