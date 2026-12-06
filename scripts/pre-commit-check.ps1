#!/usr/bin/env pwsh
# Быстрая проверка проекта перед коммитом (PowerShell)
$ErrorActionPreference = 'Stop'

Write-Host "🔍 TypeScript..."
npx tsc --noEmit

Write-Host "🔍 ESLint..."
npx eslint src --ext .ts,.tsx --max-warnings 0

Write-Host "📦 Версии синхронизированы?"
$VERSION_JSON = node -p "require('./app.json').expo.version"
$VERSION_TS = node -p "const fs=require('fs'); const m=fs.readFileSync('App.tsx','utf8').match(/APP_VERSION = '([^']+)'/); m?m[1]:'';"
$VERSION_CHANGELOG = node -p "require('./changelog.json').entries[0].version"

Write-Host "  app.json:      $VERSION_JSON"
Write-Host "  App.tsx:       $VERSION_TS"
Write-Host "  changelog:     $VERSION_CHANGELOG"

if ($VERSION_JSON -eq $VERSION_TS -and $VERSION_TS -eq $VERSION_CHANGELOG) {
    Write-Host "✅ Версии совпадают"
} else {
    Write-Host "❌ Версии РАЗНЫЕ — исправь перед релизом"
    exit 1
}

Write-Host "✅ Всё готово к коммиту"
