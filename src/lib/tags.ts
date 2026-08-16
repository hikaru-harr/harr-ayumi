// TagSheet の編集操作を純粋関数として切り出したもの（副作用なし・テスト可能）。
// UI 側は状態更新にこれらを使う。Supabase など外部依存は持たない。

// 指定 index のタグを value に置き換えた新しい配列を返す
export function editTagAt(tags: string[], index: number, value: string): string[] {
  return tags.map((t, i) => (i === index ? value : t));
}

// 指定 index のタグを取り除いた新しい配列を返す
export function removeTagAt(tags: string[], index: number): string[] {
  return tags.filter((_, i) => i !== index);
}

// 入力を1件追加する。前後空白を除去し、空なら元の配列をそのまま返す。
// 追加入力の反映（addDraft）と、保存直前の打ちかけ畳み込み（fold）の両方で使う。
export function appendTag(tags: string[], raw: string): string[] {
  const v = raw.trim();
  return v ? [...tags, v] : tags;
}
