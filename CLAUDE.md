# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## 最重要ルール

- **コードを書く前に、必ず https://docs.expo.dev/versions/v57.0.0/ の該当バージョンのドキュメントを確認すること**（AGENTS.md の指示）。Expo は SDK ごとに API が変わるため、記憶や旧バージョンの知識で書かない。
- **アーキテクチャ・データモデル・コマンド・環境変数・主要な機能フローに影響する実装をしたら、同じ作業内で該当箇所の CLAUDE.md を更新すること**。ドキュメントとコードを乖離させない（軽微なUI調整やスタイル変更は対象外）。

## 並行開発とタスク完了条件（DoD）

複数セッションで並行実装する場合、各タスクは**専用の worktree/ブランチ**で進め、以下を満たして「完了」とする（**push はしない**）:

1. 割り当てられた実装を完了する
2. **単体テスト**: 純粋関数は `src/lib` に切り出して Vitest（既存方針どおり）。副作用依存（Supabase 等）はモック不要な範囲まで
3. 関係する箇所の **CLAUDE.md を更新**（他ブランチとの衝突を避けるため、**該当する節だけを最小編集**する）
4. コミットする（push しない）

タスクの割り当て・スコープは **`TASKS.md`** を参照。衝突回避のため、割り当てられたファイル以外は原則触らない。

## コマンド

```bash
npm install            # 依存インストール
npx expo start         # 開発サーバー起動（QR / i=iOS / a=Android / w=Web）
npm run ios            # expo start --ios
npm run android        # expo start --android
npm run web            # expo start --web
npm run lint           # expo lint（ESLint）
npx tsc --noEmit       # 型チェック（tsconfig は strict）
npm test               # Vitest（純粋関数のユニットテストを1回実行）
npm run test:watch     # Vitest（監視モード）
```

Supabase ローカル環境（`supabase/` に config・migration あり。CLI は devDependencies 同梱）:

```bash
npx supabase start                 # ローカルの Postgres/Auth/Storage を Docker で起動
npx supabase db reset              # DB を落として migrations を頭から再適用（初期化）
npx supabase migration new <名前>  # 新しいマイグレーションSQLを作成
npx supabase stop                  # 停止

npx supabase functions serve       # Edge Function をローカル起動（supabase/functions/.env を自動読込）
npx supabase functions deploy tag  # 単一関数を本番へデプロイ（share も同様）
```

- **テストは Vitest**（`vitest.config.mts`、node 環境、`src/**/*.test.ts` を対象、`@`→`src` エイリアス）。**純粋関数のみを対象**にする方針: 画面やクライアントに埋まったロジックを Supabase 非依存の単一モジュール（`src/lib/timeline.ts`・`src/lib/media.ts`・`src/lib/tags.ts`・`src/lib/share-mappers.ts`・`src/lib/search-history.ts`）へ切り出してテストする（`tags.ts` は TagSheet の編集操作、`share-mappers.ts` は共有の DB 行→`Share` 型の変換、`timeline.ts` は日付整形/グルーピング＋検索フィルタ、`search-history.ts` は検索履歴の追加/削除）。Supabase 依存の関数（`uploadMemory`/`listMemories` 等）はモックが要るため現状は対象外。テストはソースと同階層に `*.test.ts` で置く。

## アーキテクチャ

**Ayumi** は、写真・動画・資料をアップロードして人生の思い出を時系列で振り返るモバイルアプリ。設計の詳細（コンセプト・コスト方針・**目指す最終構成**）は `README.md` がソース・オブ・トゥルース。この節は README との差分と、実装で確定した事実を扱う。

### 全体構成（README の目標形）
- **フロント**: React Native + Expo（本リポジトリ）
- **認証・DB・API**: Supabase（Postgres + Auth + 自動生成API）— メタ情報のみ保持
- **メディア実体**: 最終形は Cloudflare R2（S3互換、egress無料）を「Edge Function で署名付きURL取得 → R2へ直接アップロード → メタ情報を Supabase に保存」で扱う。**重いメディア実体と軽いメタ情報を分離するのが設計の核**。

### 現状（README の目標形との差分 — 重要）
- **メディア実体はまだ R2 ではなく、private な Supabase Storage バケット `memories`**。README の「初期はStorageのみで始め、伸びたらR2へ移す」段階にいる。**未導入は R2 のみ**（Edge Function・署名付きURLは導入済み。後述の「Edge Functions」参照）。
- **`src/lib/memories.ts` の `uploadMemory()` が実アップロードの本命であり、将来 R2 へ差し替える単一地点**。ここは Storage へ直接 `upload` → `memories` テーブルへ `insert`（失敗時はアップロード済みファイルを掃除）する。
- **タイムライン画面（`src/app/(tabs)/index.tsx`）は `uploadMemory()`・`listMemories()` に実接続済み**（実アップロード・実データ表示は動く）。残る `setTimeout` は通知の自動消去用でアップロードとは無関係。
- **検索**: 専用の**検索タブ**（`src/app/(tabs)/search.tsx`）で `listMemories()` 全件を読み、**タグ＋ファイル名**を部分一致フィルタしてグリッド表示。**未入力時は「最近の検索」履歴**（AsyncStorage `ayumi.searchHistory`。純粋ロジックは `src/lib/search-history.ts` の `addRecent`/`removeRecent`）を表示し、タップで再検索。`MemoryItem`/`Photo` は `tags` を保持し、絞り込みは純粋関数 `filterPhotos()`/`matchesQuery()`（`src/lib/timeline.ts`、クライアント側・個人規模前提）。メモ/コメント未実装なので現状の検索対象はタグとファイル名のみ。
- **AIタグ付け（`functions/tag`）はフロント接続済み**。`uploadMemory()` 自体は `tags: []` で insert し、`src/app/index.tsx` の `runUpload()` が**アップロード成功ごと**に、得られた本物IDと**縮小した画像**を `enqueueTagging(id, image)`（`src/lib/memories.ts`）へ渡す。画像は `makeTagImage()`（`expo-image-manipulator` で長辺~1024pxのJPEG base64）で作る＝**原本はStorageに保存しつつ、タグ付けには縮小版をインラインで送る**（フル解像度=数MBを関数に渡すとローカル edge-runtime のワーカーがメモリ上限で落ちるため）。`enqueueTagging` は**クライアント側の順次キュー**（`Promise` チェーン）で `tag` を単一モードで呼ぶ（UI はブロックしない・1件失敗でも連鎖は止めない）。`tag` 単一モードは即 `202` を返しAI処理はサーバ側バックグラウンドで走るため、invoke 自体はすぐ完了する。動画は対象外。生成後のタグは**写真詳細画面（`src/app/photo.tsx`）の右下ボタン**から確認・編集・削除・追加できる（`getMemoryTags()` で取得、`updateMemoryTags()` で保存＝trim・空・重複を除去）。**署名付きURLは1時間で失効**するため、詳細画面は params の URL を信じず `getMemoryMedia(id)` で fresh な署名URLを取り直す（リロード/ディープリンク対策。動画は `player.replaceAsync` で差し替え）。アップロード直後の写真も `uploadMemory()` が返す本物IDへ差し替え済み（`index.tsx`）なので詳細のタグ取得は効く。ただしタグ付け自体は非同期なので、付与が終わるまでは詳細のタグが空のこともある。

### 認証とルーティング
- `src/app/_layout.tsx` が `supabase.auth` のセッションを購読し、`<Stack.Protected guard={!!session}>` でルートを出し分ける（expo-router の宣言的ガード）。ログイン済み → `(tabs)`/`photo`/`shares/[id]`、未ログイン → `login`。**画面の保護はこのガードで行い、各画面内で個別にリダイレクトしない**。
- **主要ナビは下部タブ**（`src/app/(tabs)/_layout.tsx` の `<Tabs>`）: `index`（タイムライン）/ `search`（検索）/ `favorites`（お気に入り）/ `shares`（共有一覧）/ `settings`（ログアウト等）。**詳細系（`photo`・`shares/[id]`）はタブ外**でルート Stack にプッシュ＝タブバー無しのフルスクリーン。タブバーは半透明のフローティング表示（`tabBarStyle` を absolute＋マージン＋角丸）。
- `src/lib/supabase.ts` … Supabase クライアント。セッションは AsyncStorage に永続化（`detectSessionInUrl:false` でモバイル向け）。

### データモデル（実装済みスキーマ — README のたたき台から確定）
- `memories` 1テーブルに集約。**中間テーブルや tags 辞書は持たず、タグは `tags text[]` カラムに内包**（個人利用向けの簡素化。README のたたき台とは異なるので注意）。
- **内容重複の防止**: `unique(user_id, content_hash)`。`content_hash` はファイル内容の SHA-256。
- **Storage のパス規約**: `{user_id}/{uuid}.{拡張子}`。RLS は DB・Storage とも「パス先頭フォルダ = `auth.uid()`」で自分のデータのみ CRUD 可。
- `type` は現状 `'image' | 'video'`（`document` は将来追加）。`taken_at` がタイムラインの並び順。
- **お気に入りは `is_favorite boolean`（既定 false）にインライン**（tags/share_ids と同じ方針・別テーブルなし）。写真詳細（`photo.tsx`）の右下の星ボタンでトグル（`setFavorite(id, value)`）。部分索引 `memories_favorite_idx`（`where is_favorite`）あり。タイムラインでの絞り込み表示は未実装。

### 共有機能（実装済み — README にない確定事項）
- **共有の箱 = `shares` テーブル**（所有者 `user_id`、`name`）。写真との紐付けは **中間テーブルを持たず `memories.share_ids uuid[]`（配列）で多対多を表現**（tags と同じ簡素化方針）。`src/lib/shares.ts` の `addMemoriesToShare()` が各 memory の `share_ids` に追加、`removeMemoriesFromShare()` が外す（写真本体は消さない）。共有詳細（`shares/[id].tsx`）は `SelectablePhotoGrid` を **`shareId` 指定の共有詳細モード**で使い、長押し選択→「共有から外す」ができる。共有リンクの操作（発行/設定変更/コピー）は**画面下部の固定バー**に集約。設定モーダルから**この共有を削除**（`deleteShare()`＝全 memory から shareId を外してから shares 行を削除・写真は残す）→確認して一覧へ戻る（共有一覧は `useFocusEffect` で再取得）。
- **公開リンク**: `shares.share_token`(unique) / `expires_at`(null=無期限) / `password_hash`(SHA-256)。`publishShare()` で発行（トークンは初回だけ生成、期限・パスワードは毎回更新）、`unpublishShare()` で3カラムをクリアして無効化。
- **共有一覧（`src/app/(tabs)/shares.tsx`）**: 右下 **＋FAB → 作成モーダル**で共有名を入力、任意で「共有リンクも発行する」をオンにすると期限・パスワードもその場で設定（`createShare()` が id を返し、続けて `publishShare()`）。各行の**ゴミ箱**で削除（確認あり）。`useFocusEffect` で再取得。
- **公開ページ `src/app/s/[token].tsx` はログイン不要**。`fetchPublicShare()` が anon キーで `functions/v1/share` を叩き、期限・パスワード検証を通った写真だけを署名付きURLで受け取る（RLSを跨ぐ処理はEdge Function側の service_role が担う）。

### Edge Functions（`supabase/functions/`）
サーバーでしか使えない権限（`service_role` によるRLSバイパス、AI APIキー）を隔離する場所。クライアントには絶対に置かない秘密をここで扱う。

- **`share`** … 公開ダウンロードページ用。`token` を受け、期限・パスワード（SHA-256）を検証し、その共有に入った写真だけを署名付きURLで返す。`verify_jwt=false`（匿名アクセス可）。
- **`tag`** … AIタグ付け。画像を **OpenAI互換 Vision API**（`/chat/completions`）に渡して日本語タグを最大5個生成 → `memories.tags` を更新。`verify_jwt=false`。画像ソースは**リクエストの `image`（クライアントで縮小した base64 データURL）を優先**し、無ければ Storage から原本をDLする（`image` 経由なら関数のメモリ消費が小さい）。**2モード**: `memoryId` ありは**単一指定**、`memoryId` なしは**バッチ**（未処理=tags空&image を最大N件処理し `remaining` を返す・backfill 用途）。**フロントは単一指定を `enqueueTagging` から呼ぶ**。単一指定は**即 `202 {queued:true}` を返し、AI処理は `EdgeRuntime.waitUntil` のバックグラウンドタスクで実行**する（ローカルの遅いモデルで AI が数十秒かかっても、リクエストを長時間保持してワーカーが打ち切られる=`546` を避けるため。タグは非同期で保存され、詳細を開き直すと反映）。さらにモジュールレベルの `tagChain`（`Promise` チェーン）で**サーバ側で直列化**し「前の1枚が終わってから次」を処理する（遅いモデルへ同時多発で投げずメモリ/負荷を抑える。`per_worker` はワーカー再利用のため同一ワーカーが捌く invoke 間で有効）。AI 呼び出しは `AbortController` でタイムアウト（`AI_TIMEOUT_MS`、既定120秒）。動画は対象外で `[]`。
  - **プロバイダにロックインしない設計**: エンドポイント・モデル・キーを `AI_BASE_URL` / `AI_MODEL` / `AI_API_KEY` の3環境変数で差し替える。クラウド（OpenRouter等）とローカル（Ollama）を env だけで切り替えられる。
  - **ローカル開発**: Ollama を立て、`supabase/functions/.env` を `AI_BASE_URL=http://host.docker.internal:11434/v1` に向ける（`host.docker.internal` は Docker 内の Edge Function からホストの Ollama へ到達するための名前）。`.env` に切替コメント例あり。最終的にはクラウドプロバイダを使う想定。



- **ルーティング**: expo-router のファイルベースルーティング。画面は `src/app/` 配下（Expo デフォルトの `app/` ではなく `src/app/`）。`_layout.tsx` がルート Stack、`(tabs)/` が下部タブ群（`(tabs)/index.tsx` がタイムライン=ホーム）。`(tabs)` はURL上は透過（`/`, `/favorites`, `/shares`, `/settings`）。`お気に入り一覧は listFavorites()、詳細への遷移は /photo に { id, type } を渡す（署名URLは詳細側で都度取得）。
- **パスエイリアス**（`tsconfig.json`）: `@/*` → `src/*`、`@/assets/*` → `assets/*`。相対パスより優先して使う。
- **実験的機能が有効**（`app.json`）: `typedRoutes`（ルートの型安全）、`reactCompiler`（React Compiler による自動メモ化 — 手動の `useMemo`/`useCallback` は原則不要）。
- **TypeScript strict** 有効。
- **共通コンポーネント（`src/components/`）**: `PhotoCell`（グリッド1枚＝画像・選択チェック・動画/失敗オーバーレイ）、`TagSheet`（タグ編集ボトムシート）、`SelectablePhotoGrid`（**長押し選択→下部メニューで共有/削除**まで内包したグリッド。タイムライン `index.tsx`・検索 `search.tsx`・お気に入り `favorites.tsx` が共用。親は `photos`/`onPressPhoto`/`onRetry`/`onDeleted`/`onSelectingChange`/`emptyComponent` を渡すだけ。`showMonthBar` でタイムライン専用の**上部横スクロール月バー**（タップで `scrollToLocation` ジャンプ）＋スクロール中だけ中央に現在月ピルを出す。`shareId`/`headerComponent`/`onRemovedFromShare` で共有詳細モード）。
- **ロギング**: `src/lib/logger.ts` の `log.info/warn/error(tag, msg)` を使う（console にも出しつつ直近200件をリングバッファ保持）。エラーは `errMsg(e)` で整形。アプリ内の**ログ画面 `src/app/logs.tsx`**（設定タブ→「ログ」）で端末上から確認できる。散在していた `console.warn` は全てこの `log` 経由に統一済み。Edge Function（`tag`/`share`）のログは Supabase ダッシュボード（Functions → Logs）で見る。
- 想定ディレクトリ（README 記載、未作成のものを含む）: `src/constants/`・`src/hooks/`（テーマ・フック）。

## 環境変数

セットアップ時は `.env.example` と `supabase/functions/.env.example`（いずれもコミット済みのテンプレート）をコピーして値を埋める。

`src/lib/supabase.ts` が以下を参照する（`EXPO_PUBLIC_` 接頭辞 = Expo がクライアントに埋め込む公開変数）。`.env` で管理:

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`

**Edge Function 側の env**（`supabase/functions/.env`。`.gitignore` 済みでコミットしない。`SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` はローカルでは CLI が自動注入）:

- `AI_BASE_URL`（既定 `https://openrouter.ai/api/v1`）/ `AI_MODEL`（既定 `google/gemini-2.0-flash-001`）/ `AI_API_KEY` … `tag` 関数用。ローカルは Ollama に向ける（上記「Edge Functions」参照）。

R2 認証情報などは R2 導入時に追加予定（未導入）。
