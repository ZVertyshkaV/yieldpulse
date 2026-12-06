#!/usr/bin/env bash
# Быстрая проверка проекта перед коммитом
set -euo pipefail

echo "🔍 TypeScript..."
npx tsc --noEmit

echo "🔍 ESLint..."
npx eslint src --ext .ts,.tsx --max-warnings 0

echo "📦 Версии синхронизированы?"
VERSION_JSON=$(node -p "require('./app.json').expo.version")
VERSION_TS=$(node -p "const fs=require('fs'); const m=fs.readFileSync('App.tsx','utf8').match(/APP_VERSION = '([^']+)'/); m?m[1]:'';")
VERSION_CHANGELOG=$(node -p "require('./changelog.json').entries[0].version")

echo "  app.json:      $VERSION_JSON"
echo "  App.tsx:       $VERSION_TS"
echo "  changelog:     $VERSION_CHANGELOG"

if [ "$VERSION_JSON" = "$VERSION_TS" ] && [ "$VERSION_TS" = "$VERSION_CHANGELOG" ]; then
  echo "✅ Версии совпадают"
else
  echo "❌ Версии РАЗНЫЕ — исправь перед релизом"
  exit 1
fi

echo "✅ Всё готово к коммиту"
