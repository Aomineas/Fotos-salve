Add-Type -AssemblyName System.Drawing

function New-Icon([int]$size, [string]$path, [bool]$maskable) {
  $bmp = New-Object System.Drawing.Bitmap($size, $size)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.Clear([System.Drawing.Color]::FromArgb(255, 18, 10, 38))
  $bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    (New-Object System.Drawing.Rectangle(0,0,$size,$size)),
    [System.Drawing.Color]::FromArgb(255, 98, 0, 234),
    [System.Drawing.Color]::FromArgb(255, 32, 10, 70),
    45.0)
  $pad = 0
  if ($maskable) { $pad = [int]($size * 0.18) }
  $g.FillRectangle($bg, $pad, $pad, $size-2*$pad, $size-2*$pad)
  $accent = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(60, 187, 134, 252))
  $cx = [int]($size*0.72); $cy = [int]($size*0.28); $cr = [int]($size*0.28)
  $g.FillEllipse($accent, $cx-$cr, $cy-$cr, $cr*2, $cr*2)
  $accent2 = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(50, 3, 218, 198))
  $cx2 = [int]($size*0.25); $cy2 = [int]($size*0.78); $cr2 = [int]($size*0.22)
  $g.FillEllipse($accent2, $cx2-$cr2, $cy2-$cr2, $cr2*2, $cr2*2)
  $penW = [float]([Math]::Max(2,$size*0.035))
  $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255,255,255,255), $penW)
  $pen2W = [float]([Math]::Max(2,$size*0.028))
  $pen2 = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255,220,200,255), $pen2W)
  $ix = [int]($size*0.26); $iy = [int]($size*0.36); $iw = [int]($size*0.48); $ih = [int]($size*0.34)
  $g.DrawRectangle($pen, $ix, $iy, $iw, $ih)
  $lr = [int]($size*0.12)
  $lx = [int]($size*0.5 - $lr); $ly = [int]($size*0.53 - $lr)
  $g.DrawEllipse($pen2, $lx, $ly, $lr*2, $lr*2)
  $inner = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(140, 120,60,220))
  $inset = [int]($size*0.03)
  $g.FillEllipse($inner, $lx+$inset, $ly+$inset, ($lr*2)-(2*$inset), ($lr*2)-(2*$inset))
  $bx = [int]($size*0.58); $by = [int]($size*0.30); $bw=[int]($size*0.12); $bh=[int]($size*0.07)
  $g.FillRectangle((New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255,200,170,255))), $bx,$by,$bw,$bh)
  $g.Dispose(); $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
}

$map = @{ 'mipmap-mdpi'=48; 'mipmap-hdpi'=72; 'mipmap-xhdpi'=96; 'mipmap-xxhdpi'=144; 'mipmap-xxxhdpi'=192 }
foreach ($k in $map.Keys) {
  $dir = "android/app/src/main/res/$k"
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  New-Icon $map[$k] "$dir/ic_launcher.png" $false
  New-Icon $map[$k] "$dir/ic_launcher_round.png" $false
  New-Icon $map[$k] "$dir/ic_launcher_foreground.png" $true
}

# splash
$sw=480; $sh=800
$bmp = New-Object System.Drawing.Bitmap($sw,$sh)
$g=[System.Drawing.Graphics]::FromImage($bmp)
$bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush((New-Object System.Drawing.Rectangle(0,0,$sw,$sh)), [System.Drawing.Color]::FromArgb(255,22,10,48), [System.Drawing.Color]::FromArgb(255,10,6,24), 90.0)
$g.FillRectangle($bg,0,0,$sw,$sh)
$g.SmoothingMode='AntiAlias'
$pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255,187,134,252), 5)
$g.DrawRectangle($pen, 170, 330, 140, 100)
$g.DrawEllipse($pen, 210, 350, 60, 60)
$brush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
$font = New-Object System.Drawing.Font('Segoe UI', 28, [System.Drawing.FontStyle]::Bold)
$sf = New-Object System.Drawing.StringFormat; $sf.Alignment='Center'
$g.DrawString('Fotos Salve', $font, $brush, [float]240, [float]470, $sf)
$font2 = New-Object System.Drawing.Font('Segoe UI', 12, [System.Drawing.FontStyle]::Regular)
$brush2 = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(200,200,200,220))
$g.DrawString('Suas memorias, sempre com voce', $font2, $brush2, [float]240, [float]520, $sf)
$g.Dispose(); $bmp.Save('android/app/src/main/res/drawable/splash.png',[System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()

$targets = @('drawable-port-mdpi','drawable-port-hdpi','drawable-port-xhdpi','drawable-port-xxhdpi','drawable-port-xxxhdpi','drawable-land-mdpi','drawable-land-hdpi','drawable-land-xhdpi','drawable-land-xxhdpi','drawable-land-xxxhdpi')
foreach ($t in $targets) {
  Copy-Item 'android/app/src/main/res/drawable/splash.png' "android/app/src/main/res/$t/splash.png" -Force
}
Write-Output "icons-ok"
