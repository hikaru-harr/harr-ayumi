# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## 最重要ルール

- **コードを書く前に、必ず https://docs.expo.dev/versions/v57.0.0/ の該当バージョンのドキュメントを確認すること**（AGENTS.md の指示）。Expo は SDK ごとに API が変わるため、記憶や旧バージョンの知識で書かない。

## コマンド

```bash
npm install            # 依存インストール
npx expo start         # 開発サーバー起動（QR / i=iOS / a=Android / w=Web）
npm run ios            # expo start --ios
npm run android        # expo start --android
npm run web            # expo start --web
npm run lint           # expo lint（ESLint）
```

- テストランナーは未導入（テストコマンドなし）。
- 型チェックは `npx tsc --noEmit`（`tsconfig` は strict）。

## アーキテクチャ

**Ayumi** は、写真・動画・資料をアップロードして人生の思い出を時系列で振り返るモバイルアプリ。設計の詳細（コンセプト・データモデル・コスト方針）は `README.md` がソース・オブ・トゥルース。

現状は **Expo SDK 57 + expo-router の初期セットアップ段階**で、実装は `src/app/index.tsx` / `src/app/_layout.tsx` の雛形2ファイルのみ。以下は README で定めた将来構成:

- **フロント**: React Native + Expo（本リポジトリ）
- **認証・DB・API**: Supabase（Postgres + Auth + 自動生成API）— メタ情報のみ保持
- **メディア実体**: Cloudflare R2（S3互換、egress無料）
- **署名付きURL発行**: Supabase Edge Function
- アップロードは「Edge Function で署名付きURL取得 → R2へ直接アップロード → メタ情報を Supabase に保存」の流れ。重いメディア実体（R2）と軽いメタ情報（Supabase）を分離するのが設計の核。

## コード規約・プロジェクト構成

- **ルーティング**: expo-router のファイルベースルーティング。画面は `src/app/` 配下（Expo デフォルトの `app/` ではなく `src/app/`）。`index.tsx` がホーム、`_layout.tsx` がルートレイアウト。
- **パスエイリアス**（`tsconfig.json`）: `@/*` → `src/*`、`@/assets/*` → `assets/*`。相対パスより優先して使う。
- **実験的機能が有効**（`app.json`）: `typedRoutes`（ルートの型安全）、`reactCompiler`（React Compiler による自動メモ化 — 手動の `useMemo`/`useCallback` は原則不要）。
- **TypeScript strict** 有効。
- 想定ディレクトリ（README 記載、未作成のものを含む）: `src/components/`（共通コンポーネント）、`src/constants/`・`src/hooks/`（テーマ・フック）。

## 環境変数

Supabase URL / anon key、R2 認証情報などは今後 `.env` で管理予定（未導入）。
