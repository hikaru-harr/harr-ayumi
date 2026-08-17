// 軽量ロガー。console にも出しつつ直近ログをリングバッファに保持し、
// アプリ内のログ画面（設定タブ→ログ）で端末上から見られるようにする。

export type LogLevel = "debug" | "info" | "warn" | "error";
export type LogEntry = { t: number; level: LogLevel; tag: string; msg: string };

const MAX = 200;

// 純粋: 先頭に追加して最大 max 件に切り詰めた新しい配列を返す（新しい順・テスト可能）
export function pushEntry(
  buffer: LogEntry[],
  entry: LogEntry,
  max = MAX,
): LogEntry[] {
  return [entry, ...buffer].slice(0, max);
}

let buffer: LogEntry[] = [];
const listeners = new Set<() => void>();

function add(level: LogLevel, tag: string, msg: string) {
  buffer = pushEntry(buffer, { t: Date.now(), level, tag, msg });
  const line = `[${level}][${tag}] ${msg}`;
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
  listeners.forEach((l) => l());
}

// タグ＋メッセージで記録する。msg は文字列に整形してから渡す想定。
export const log = {
  debug: (tag: string, msg: string) => add("debug", tag, msg),
  info: (tag: string, msg: string) => add("info", tag, msg),
  warn: (tag: string, msg: string) => add("warn", tag, msg),
  error: (tag: string, msg: string) => add("error", tag, msg),
};

// エラー等を安全に文字列化するヘルパー（catch の e を渡す用）
export function errMsg(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === "object" && e && "message" in e) {
    return String((e as { message: unknown }).message);
  }
  return String(e);
}

export function getLogs(): LogEntry[] {
  return buffer;
}
export function clearLogs(): void {
  buffer = [];
  listeners.forEach((l) => l());
}
export function subscribeLogs(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
