# Проверка 16 КБ выравнивания native-библиотек в APK (Android 15+).
#
# Использование:
#   powershell -ExecutionPolicy Bypass -File scripts/verify-16kb.ps1
#   powershell -ExecutionPolicy Bypass -File scripts/verify-16kb.ps1 -Apk dist\TrueYieldi-1.7.0.apk
#
# Скрипт использует zipalign -P 16 из Android build-tools 34+.
param(
  [string]$Apk = ""
)

$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent

if (-not $Apk) {
  $Apk = Get-ChildItem -Path (Join-Path $root "dist") -Filter "*.apk" -ErrorAction SilentlyContinue |
    Sort-Object LastWriteTime -Descending |
    Select-Object -First 1 -ExpandProperty FullName
}

if (-not $Apk -or -not (Test-Path $Apk)) {
  throw "APK не найден. Укажите путь: -Apk dist\TrueYieldi-*.apk"
}

$sdk = $env:ANDROID_HOME
if (-not $sdk) { $sdk = $env:ANDROID_SDK_ROOT }
if (-not $sdk) {
  $localProps = Join-Path $root "android\local.properties"
  if (Test-Path $localProps) {
    $line = Get-Content $localProps | Where-Object { $_ -match "^sdk.dir=" } | Select-Object -First 1
    if ($line) {
      $sdk = ($line -replace "^sdk.dir=", "").Replace("\\", "\").Replace("\:", ":")
    }
  }
}
if (-not $sdk -or -not (Test-Path $sdk)) {
  throw "Не найден Android SDK. Задайте ANDROID_HOME."
}

$buildTools = Get-ChildItem -Path (Join-Path $sdk "build-tools") -Directory |
  Sort-Object Name -Descending |
  Select-Object -First 1
$zipalign = Join-Path $buildTools.FullName "zipalign.exe"
if (-not (Test-Path $zipalign)) {
  throw "zipalign не найден в $($buildTools.FullName). Нужны build-tools 34+."
}

Write-Host "APK: $Apk"
Write-Host "zipalign: $zipalign"
& $zipalign -c -P 16 -v 4 $Apk
if ($LASTEXITCODE -ne 0) {
  throw "APK не выровнен на 16 КБ. Android 15 может отказать в установке."
}
Write-Host "OK: все native-библиотеки выровнены на 16 КБ."
