// メディアの純粋ヘルパー（Supabase など副作用のある依存を持たない）。
// supabase を読み込まずにユニットテストできるよう memories.ts から切り出したもの。

export type UploadInput = {
  uri: string;
  type: "image" | "video";
  originalName: string | null;
  takenAt: number; // epoch ms
};

// 拡張子は元ファイル名から、無ければ種別から推定
export function guessExt(input: UploadInput): string {
  const m = input.originalName?.match(/\.([a-zA-Z0-9]+)$/);
  if (m) return m[1].toLowerCase();
  return input.type === "video" ? "mp4" : "jpg";
}
