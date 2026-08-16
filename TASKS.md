# 並行タスク割り当て

`feat/timeline-prototype` から分岐した並行開発タスク。各タスクは専用の worktree/ブランチで進め、
完了条件は CLAUDE.md「並行開発とタスク完了条件（DoD）」に従う（実装 → 単体テスト → CLAUDE.md 更新 → コミット、push しない）。

**衝突回避のため、自タスクに割り当てられたファイル以外は原則触らない**（共有する CLAUDE.md は該当節のみ最小編集）。

| ID | ブランチ | 概要 | 触ってよいファイル |
|----|----------|------|--------------------|
| A | `feat/tag-logic-tests` | TagSheet の編集ロジックを純粋関数化＋テスト | `src/lib/tags.ts`(新規), `src/lib/tags.test.ts`(新規), `src/components/TagSheet.tsx` |
| B | `feat/share-mappers-tests` | 共有の純粋ロジック（DB行→Share変換）を切り出してテスト | `src/lib/share-mappers.ts`(新規), `src/lib/share-mappers.test.ts`(新規), `src/lib/shares.ts` |
| E | `feat/photo-cell-extract` | タイムラインの写真セルを `PhotoCell` コンポーネントへ抽出 | `src/app/index.tsx`, `src/components/PhotoCell.tsx`(新規) |

## 各タスクの詳細

### A: TagSheet 編集ロジックの純粋関数化＋テスト
`src/components/TagSheet.tsx` に埋まっている draft 操作を純粋関数へ切り出す:
- タグ追加（trim・空は無視）／指定 index の編集・削除／保存直前の「打ちかけ入力の畳み込み」
- `updateMemoryTags` が行う整形（trim・空除去・重複排除）と同等のロジックも純粋関数化を検討（重複を避け共通化してもよい）
- 切り出した関数を Vitest でテストし、TagSheet はその関数を使う形にリファクタ
- 注意: `src/lib/tags.ts` は Supabase を import しない純粋モジュールにする（テストで supabase を読み込ませない）

### B: 共有の純粋ロジックのテスト
`src/lib/shares.ts` の `toShare()`（DB行→`Share`型のマッピング：created_at/expires_at の epoch 変換、password_hash 有無→`hasPassword` 等）を
Supabase 非依存の純粋モジュール `src/lib/share-mappers.ts` へ切り出し、`shares.ts` はそこから import する。切り出した関数を Vitest でテスト。
（`shares.ts` は先頭で supabase を import しているため、直接テストすると supabase 初期化で落ちる。`media.ts` と同じ切り出し方針。）

### E: PhotoCell コンポーネント抽出
`src/app/index.tsx` の写真セル（`renderItem` 内の 1 枚分：画像・選択チェック・動画バッジ・アップロード中/失敗オーバーレイ・再試行）を
`src/components/PhotoCell.tsx` へ抽出し、`index.tsx` から props で受け渡す。挙動は同一に保つ。
（純粋関数ではないためテストは必須としないが、切り出し後 `npx tsc --noEmit` と lint が通ること。）
