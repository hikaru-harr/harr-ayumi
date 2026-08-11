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
npx tsc --noEmit       # 型チェック（tsconfig は strict）
```

Supabase ローカル環境（`supabase/` に config・migration あり。CLI は devDependencies 同梱）:

```bash
npx supabase start                 # ローカルの Postgres/Auth/Storage を Docker で起動
npx supabase db reset              # DB を落として migrations を頭から再適用（初期化）
npx supabase migration new <名前>  # 新しいマイグレーションSQLを作成
npx supabase stop                  # 停止
```

- テストランナーは未導入（テストコマンドなし）。

## アーキテクチャ

**Ayumi** は、写真・動画・資料をアップロードして人生の思い出を時系列で振り返るモバイルアプリ。設計の詳細（コンセプト・コスト方針・**目指す最終構成**）は `README.md` がソース・オブ・トゥルース。この節は README との差分と、実装で確定した事実を扱う。

### 全体構成（README の目標形）
- **フロント**: React Native + Expo（本リポジトリ）
- **認証・DB・API**: Supabase（Postgres + Auth + 自動生成API）— メタ情報のみ保持
- **メディア実体**: 最終形は Cloudflare R2（S3互換、egress無料）を「Edge Function で署名付きURL取得 → R2へ直接アップロード → メタ情報を Supabase に保存」で扱う。**重いメディア実体と軽いメタ情報を分離するのが設計の核**。

### 現状（README の目標形との差分 — 重要）
- **メディア実体はまだ R2 ではなく、private な Supabase Storage バケット `memories`**。README の「初期はStorageのみで始め、伸びたらR2へ移す」段階にいる。Edge Function / 署名付きURL / R2 は未導入。
- **`src/lib/memories.ts` の `uploadMemory()` が実アップロードの本命であり、将来 R2 へ差し替える単一地点**。ここは Storage へ直接 `upload` → `memories` テーブルへ `insert`（失敗時はアップロード済みファイルを掃除）する。
- **タイムライン画面（`src/app/index.tsx`）のアップロードはまだ `setTimeout` のモック**で、`uploadMemory()` とは未接続。実データ表示・実アップロード接続が次の作業。

### 認証とルーティング
- `src/app/_layout.tsx` が `supabase.auth` のセッションを購読し、`<Stack.Protected guard={!!session}>` でルートを出し分ける（expo-router の宣言的ガード）。ログイン済み → `index`/`photo`、未ログイン → `login`。**画面の保護はこのガードで行い、各画面内で個別にリダイレクトしない**。
- `src/lib/supabase.ts` … Supabase クライアント。セッションは AsyncStorage に永続化（`detectSessionInUrl:false` でモバイル向け）。

### データモデル（実装済みスキーマ — README のたたき台から確定）
- `memories` 1テーブルに集約。**中間テーブルや tags 辞書は持たず、タグは `tags text[]` カラムに内包**（個人利用向けの簡素化。README のたたき台とは異なるので注意）。
- **内容重複の防止**: `unique(user_id, content_hash)`。`content_hash` はファイル内容の SHA-256。
- **Storage のパス規約**: `{user_id}/{uuid}.{拡張子}`。RLS は DB・Storage とも「パス先頭フォルダ = `auth.uid()`」で自分のデータのみ CRUD 可。
- `type` は現状 `'image' | 'video'`（`document` は将来追加）。`taken_at` がタイムラインの並び順。

## コード規約・プロジェクト構成

- **ルーティング**: expo-router のファイルベースルーティング。画面は `src/app/` 配下（Expo デフォルトの `app/` ではなく `src/app/`）。`index.tsx` がホーム、`_layout.tsx` がルートレイアウト。
- **パスエイリアス**（`tsconfig.json`）: `@/*` → `src/*`、`@/assets/*` → `assets/*`。相対パスより優先して使う。
- **実験的機能が有効**（`app.json`）: `typedRoutes`（ルートの型安全）、`reactCompiler`（React Compiler による自動メモ化 — 手動の `useMemo`/`useCallback` は原則不要）。
- **TypeScript strict** 有効。
- 想定ディレクトリ（README 記載、未作成のものを含む）: `src/components/`（共通コンポーネント）、`src/constants/`・`src/hooks/`（テーマ・フック）。

## 環境変数

`src/lib/supabase.ts` が以下を参照する（`EXPO_PUBLIC_` 接頭辞 = Expo がクライアントに埋め込む公開変数）。`.env` で管理:

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`

R2 認証情報などは R2 導入時に追加予定（未導入）。
