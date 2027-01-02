#!/bin/bash
# 發布：先把自己的修改 commit 好，再執行 bash tools/publish.sh。任何一步失敗就停止，不會推送（B-85）。
# 順序：沒有未提交的修改 → 合併遠端 → 沒有衝突標記 → 每支 JS 語法正確、沒有重複載入 → 版本號 → 推送
set -euo pipefail
cd "$(dirname "$0")/.."
stop() { echo "✗ 停止發布：$1"; exit 1; }
[ -z "$(git status --porcelain)" ] || stop "還有沒提交的修改"
[ "$(git symbolic-ref --short -q HEAD || true)" = main ] || stop "不在 main 分支（可能合併到一半）"
git pull -q --rebase || stop "合併遠端時有衝突，先處理完再執行 git rebase --continue"
[ -z "$(git grep -lE '^(<{7}|>{7}) ' || true)" ] || stop "還有合併衝突標記"
for f in $(git ls-files 'world/js/*.js' 'world/js/maps/*.js'); do node --check "$f" || stop "$f 語法錯誤"; done
D=$(grep -o '<script src="[^"?]*' world/index.html | sort | uniq -d); [ -z "$D" ] || stop "world/index.html 重複載入：$D"
python3 tools/stamp-version.py
git commit -qam "更新版本號"
git push -q origin HEAD:main || stop "推送失敗（遠端又有更新），再執行一次"
echo "✓ 已推送 $(git rev-parse --short HEAD)"
