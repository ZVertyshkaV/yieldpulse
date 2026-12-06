# Запуск сборки APK: сверяет android/ с app.json, докачивает большие AAR React Native и вызывает gradlew
# Использование: powershell -ExecutionPolicy Bypass -File scripts\build-apk.ps1 [-SkipPrebuild]
param([switch]$SkipPrebuild)
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$jdk = Get-ChildItem 'C:\Program Files\Eclipse Adoptium' -Directory -ErrorAction SilentlyContinue |
  Where-Object Name -like '*jdk-17*' | Select-Object -First 1
if (-not $jdk) { throw 'Не найден JDK 17 в C:\Program Files\Eclipse Adoptium' }

$env:JAVA_HOME = $jdk.FullName
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
$env:PATH = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:PATH"

# Вывод внешних программ в stderr не должен ронять скрипт: результат смотрим по коду выхода
function Invoke-Native([string]$command, [string[]]$NativeArgs) {
  $ErrorActionPreference = 'Continue'
  & $command @NativeArgs
  if ($LASTEXITCODE -ne 0) { throw "$command завершился с кодом $LASTEXITCODE" }
}

$android = Join-Path $root 'android'

# Папка android генерируется и могла устареть относительно app.json (например, versionCode).
# Тот же шаг делает и облачная сборка.
if (-not $SkipPrebuild) {
  Push-Location $root
  try {
    Invoke-Native 'npx' @('expo', 'prebuild', '--platform', 'android', '--no-install')
  } finally {
    Pop-Location
  }
}
if (-not (Test-Path $android)) { throw 'Нет папки android — сначала выполните: npx expo prebuild --platform android' }

# Большие AAR React Native (151 МБ и 62 МБ) качаем заранее с докачкой:
# Gradle сам их скачать не может и падает с "Read timed out" на :app:checkReleaseAarMetadata
& (Join-Path $PSScriptRoot 'fetch-rn-artifacts.ps1')

Push-Location $android
try {
  # Локальный репозиторий с докачанными AAR должен стоять раньше Maven Central
  $initScript = Join-Path $PSScriptRoot 'gradle-local-repo.init.gradle'
  # Большой таймаут и повторы: на медленном канале Gradle срывает скачивание остальных AAR-файлов
  Invoke-Native '.\gradlew.bat' @(
    'assembleRelease', '--no-daemon',
    "--init-script=$initScript",
    '-Dorg.gradle.internal.http.socketTimeout=300000',
    '-Dorg.gradle.internal.http.connectionTimeout=300000',
    '-Dorg.gradle.internal.repository.max.retries=6',
    '-Dorg.gradle.internal.repository.initial.backoff=3000'
  )
} finally {
  Pop-Location
}

Get-ChildItem (Join-Path $android 'app\build\outputs\apk\release') -Filter *.apk |
  Select-Object FullName, @{ n = 'РазмерМБ'; e = { [math]::Round($_.Length / 1MB, 1) } } |
  Format-Table -AutoSize
