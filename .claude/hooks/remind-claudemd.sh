#!/usr/bin/env bash
# Stop フック用: ソースを変更したのに CLAUDE.md が未更新なら更新を促す。
# 判定は git 作業ツリー（追跡変更＋未追跡ファイル）。CLAUDE.md 自体が変更済みなら黙る。
# 出力は Claude Code が読む JSON（systemMessage）。ブロックはしない（exit 0）。
changed="$(git diff --name-only HEAD 2>/dev/null; git ls-files --others --exclude-standard 2>/dev/null)"
if printf '%s\n' "$changed" | grep -qE '^(src/|supabase/(functions|migrations)/|package\.json)' \
  && ! printf '%s\n' "$changed" | grep -qx 'CLAUDE.md'; then
  printf '{"systemMessage":"CLAUDE.md 未更新の可能性: ソース変更を検知しましたが CLAUDE.md は未更新です。アーキテクチャ/データモデル/コマンド/環境変数/主要フローに影響する変更なら CLAUDE.md も更新してください（軽微なUI/スタイルは除外）。"}\n'
fi
exit 0
