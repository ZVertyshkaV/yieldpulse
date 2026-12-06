# Докачивает большие AAR React Native в локальный Maven-репозиторий (%USERPROFILE%\.m2\repository)
# Использование: powershell -ExecutionPolicy Bypass -File scripts\fetch-rn-artifacts.ps1 [-Variants release,debug]
param(
  [string]$Variants = 'release',
  [int]$MaxAttempts = 60,
  [string]$MavenCentral = 'https://repo1.maven.org/maven2'
)
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$rnPackage = Join-Path $root 'node_modules\react-native\package.json'
if (-not (Test-Path $rnPackage)) { throw "Нет файла $rnPackage — сначала выполните: npm install" }
$rnVersion = (Get-Content $rnPackage -Raw | ConvertFrom-Json).version

$curl = Get-Command curl.exe -ErrorAction SilentlyContinue
if (-not $curl) { throw 'Не найден curl.exe (входит в Windows 10/11)' }

$repo = Join-Path $env:USERPROFILE '.m2\repository'
$group = 'com/facebook/react'
$files = @()
foreach ($artifact in 'react-android', 'hermes-android') {
  $dir = "$group/$artifact/$rnVersion"
  $files += "$dir/$artifact-$rnVersion.pom"
  $files += "$dir/$artifact-$rnVersion.module"
  foreach ($variant in ($Variants -split ',')) {
    $variant = $variant.Trim()
    if ($variant) { $files += "$dir/$artifact-$rnVersion-$variant.aar" }
  }
}

# Сообщения curl в stderr не должны ронять скрипт: результат смотрим по коду выхода
function Invoke-Curl([string[]]$CurlArgs) {
  $ErrorActionPreference = 'Continue'
  & $script:curl.Source @CurlArgs
  $script:curlExit = $LASTEXITCODE
}

function Get-Sha1([string]$path) {
  if (-not (Test-Path $path)) { return '' }
  (Get-FileHash -Algorithm SHA1 -Path $path).Hash.ToLower()
}

# Качает один файл, продолжая с места обрыва, пока не сойдётся с контрольной суммой
function Get-Artifact([string]$relative) {
  $target = Join-Path $repo ($relative -replace '/', '\')
  $url = "$MavenCentral/$relative"
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $target) | Out-Null

  if (-not $relative.EndsWith('.aar')) {
    # Метаданные маленькие — их Gradle и сам качает без проблем; копируем для целостности репозитория
    Invoke-Curl @('-fsSL', '--retry', '10', '--retry-delay', '2', '-o', $target, $url)
    if ($script:curlExit -eq 22) {
      Write-Host "SKIP $($relative.Split('/')[-1]): нет в Maven Central"
      return
    }
    if ($script:curlExit -ne 0) { throw "Не удалось скачать $url (curl: $($script:curlExit))" }
    return
  }

  $sumFile = "$target.sha1"
  Invoke-Curl @('-fsSL', '--retry', '10', '--retry-delay', '2', '-o', $sumFile, "$url.sha1")
  if ($script:curlExit -eq 22) {
    # Артефакта нет в Maven Central (например, hermes-android отсутствует с RN 0.83 —
    # Hermes теперь внутри react-android). Пропускаем, Gradle сам разберётся.
    Write-Host "SKIP $($relative.Split('/')[-1]): нет в Maven Central"
    return
  }
  if ($script:curlExit -ne 0) { throw "Не получена контрольная сумма $url.sha1 (curl: $($script:curlExit))" }
  $expected = (Get-Content $sumFile -Raw).Trim().ToLower()

  foreach ($attempt in 1..$MaxAttempts) {
    if ((Get-Sha1 $target) -eq $expected) { return }
    $doneMb = 0
    if (Test-Path $target) { $doneMb = [math]::Round((Get-Item $target).Length / 1MB, 1) }
    Write-Host "  $([IO.Path]::GetFileName($target)): скачано $doneMb МБ, попытка $attempt"
    # -C -                                : продолжить с места обрыва
    # --speed-limit 1024 --speed-time 30  : бросить зависшее соединение (медленнее 1 КБ/с дольше 30 с)
    Invoke-Curl @('-fsSL', '-C', '-', '--retry', '10', '--retry-delay', '2', '--connect-timeout', '20',
      '--speed-limit', '1024', '--speed-time', '30', '-o', $target, $url)
    $code = $script:curlExit
    if ((Get-Sha1 $target) -eq $expected) { return }
    # 22/33 — сервер отказал в докачке: файл уже целиком, но битый. Начинаем заново
    if ($code -eq 22 -or $code -eq 33) { Remove-Item $target -ErrorAction SilentlyContinue }
    Start-Sleep -Seconds 2
  }
  Remove-Item $target -ErrorAction SilentlyContinue
  throw "Не удалось скачать $url после $MaxAttempts попыток"
}

Write-Host "React Native $rnVersion -> $repo"
foreach ($file in $files) {
  Get-Artifact $file
  Write-Host "OK  $($file.Split('/')[-1])"
}
Write-Host "`nБольшие AAR готовы: Gradle возьмёт их из локального репозитория"
