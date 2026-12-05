// Запуск сборки APK: подставляет пути Java и Android SDK, затем вызывает gradlew
// Использование: powershell -ExecutionPolicy Bypass -File scripts\build-apk.ps1
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$jdk = Get-ChildItem 'C:\Program Files\Eclipse Adoptium' -Directory -ErrorAction SilentlyContinue |
  Where-Object Name -like '*jdk-17*' | Select-Object -First 1
if (-not $jdk) { throw 'Не найден JDK 17 в C:\Program Files\Eclipse Adoptium' }

$env:JAVA_HOME = $jdk.FullName
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
$env:PATH = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:PATH"

$android = Join-Path $root 'android'
if (-not (Test-Path $android)) { throw 'Нет папки android — сначала выполните: npx expo prebuild --platform android' }

Push-Location $android
try {
  # Большой таймаут и повторы: на медленном канале Gradle срывает скачивание AAR-файлов
  & .\gradlew.bat assembleRelease --no-daemon `
    "-Dorg.gradle.internal.http.socketTimeout=300000" `
    "-Dorg.gradle.internal.http.connectionTimeout=300000" `
    "-Dorg.gradle.internal.repository.max.retries=6" `
    "-Dorg.gradle.internal.repository.initial.backoff=3000"
  if ($LASTEXITCODE -ne 0) { throw "Сборка завершилась с кодом $LASTEXITCODE" }
} finally {
  Pop-Location
}

Get-ChildItem (Join-Path $android 'app\build\outputs\apk\release') -Filter *.apk |
  Select-Object FullName, @{ n = 'РазмерМБ'; e = { [math]::Round($_.Length / 1MB, 1) } } |
  Format-Table -AutoSize
