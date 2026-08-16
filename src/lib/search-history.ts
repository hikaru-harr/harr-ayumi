// 検索履歴の純粋ロジック（副作用なし・テスト可能）。永続化(AsyncStorage)は画面側で行う。

// 履歴に語を追加した新しい配列を返す。前後空白除去・空は無視・重複は先頭へ寄せ・最大 max 件。
export function addRecent(list: string[], term: string, max = 10): string[] {
  const t = term.trim();
  if (!t) return list;
  return [t, ...list.filter((h) => h !== t)].slice(0, max);
}

// 履歴から語を除いた新しい配列を返す
export function removeRecent(list: string[], term: string): string[] {
  return list.filter((h) => h !== term);
}
