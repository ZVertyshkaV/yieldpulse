# Генерация иконок и сплэша для Android.
# Запуск: powershell -ExecutionPolicy Bypass -File scripts\make-assets.ps1
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$assets = Join-Path $root 'assets'

# Фоновый тёмный цвет приложения
$bg = [System.Drawing.Color]::FromArgb(255, 11, 14, 17)

# Создать пустой PNG с тёмным фоном
function New-Canvas([int]$size) {
  $bmp = New-Object System.Drawing.Bitmap($size, $size)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.Clear($bg)
  return @{ Bitmap = $bmp; Graphics = $g }
}

# Нарисовать жёлтую треугольную «стрелку вверх» по центру (символ роста)
function Add-Logo($g, [double]$cx, [double]$cy, [double]$scale) {
  $gold = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 252, 213, 53))
  $pts = @(
    (New-Object System.Drawing.PointF(($cx - 0.42 * $scale), ($cy + 0.34 * $scale))),
    (New-Object System.Drawing.PointF(($cx + 0.02 * $scale), ($cy - 0.40 * $scale))),
    (New-Object System.Drawing.PointF(($cx + 0.46 * $scale), ($cy + 0.34 * $scale)))
  )
  $g.FillPolygon($gold, $pts)
  # Полоска-«штырь» внизу, как у значка в приложении
  $g.FillRectangle($gold, [single]($cx - 0.08 * $scale), [single]($cy + 0.10 * $scale), [single](0.16 * $scale), [single](0.30 * $scale))
  $gold.Dispose()
}

# Сохранить картинку в PNG
function Save-Png($bmp, [string]$path) {
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

# --- Основная иконка 1024x1024 ---
$c = New-Canvas 1024
Add-Logo $c.Graphics 512 512 620
Save-Png $c.Bitmap (Join-Path $assets 'icon.png')
$c.Graphics.Dispose()

# --- Адаптивная иконка 1024x1024 (лого вписываем в безопасную зону) ---
$c = New-Canvas 1024
Add-Logo $c.Graphics 512 512 440
Save-Png $c.Bitmap (Join-Path $assets 'adaptive-icon.png')
$c.Graphics.Dispose()

# --- Сплэш-экран 1284x2778 ---
$w = 1284; $h = 2778
$bmp = New-Object System.Drawing.Bitmap($w, $h)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear($bg)
Add-Logo $g ($w / 2) ($h / 2) 420
Save-Png $bmp (Join-Path $assets 'splash.png')
$g.Dispose()

# --- Значок уведомлений (белый на прозрачном) 96x96 ---
$bmp = New-Object System.Drawing.Bitmap(96, 96)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::Transparent)
$white = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
$pts = @(
  (New-Object System.Drawing.PointF(9, 68)),
  (New-Object System.Drawing.PointF(48, 12)),
  (New-Object System.Drawing.PointF(88, 68))
)
$g.FillPolygon($white, $pts)
$g.FillRectangle($white, [single]40, [single]42, [single]17, [single]40)
$white.Dispose()
$bmp.Save((Join-Path $assets 'notification-icon.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()

# --- favicon для web-сборки 48x48 ---
$c = New-Canvas 48
Add-Logo $c.Graphics 24 24 30
Save-Png $c.Bitmap (Join-Path $assets 'favicon.png')
$c.Graphics.Dispose()

# Удалить промежуточный файл источника
Remove-Item (Join-Path $assets 'icon-src.png') -ErrorAction SilentlyContinue

Get-ChildItem $assets | Select-Object Name, Length | Format-Table -AutoSize
"Готово: картинки лежат в $assets"
