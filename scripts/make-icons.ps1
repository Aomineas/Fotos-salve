Add-Type -AssemblyName System.Drawing

function New-Icon([int]$size, [string]$path, [bool]$maskable) {
  $bmp = New-Object System.Drawing.Bitmap($size, $size)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.Color]::FromArgb(255, 14, 10, 28))

  $pad = if ($maskable) { [int]($size * 0.12) } else { 0 }
  $bgBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    (New-Object System.Drawing.Rectangle($pad, $pad, ($size - 2*$pad), ($size - 2*$pad))),
    [System.Drawing.Color]::FromArgb(255, 58, 16, 120),
    [System.Drawing.Color]::FromArgb(255, 20, 8, 48),
    45
  )
  $g.FillRectangle($bgBrush, $pad, $pad, ($size - 2*$pad), ($size - 2*$pad))

  $accent = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(60, 187, 134, 252))
  $cx = [int]($size*0.74); $cy = [int]($size*0.26); $cr = [int]($size*0.26)
  $g.FillEllipse($accent, $cx-$cr, $cy-$cr, $cr*2, $cr*2)
  $accent2 = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(50, 3, 218, 198))
  $cx2 = [int]($size*0.24); $cy2 = [int]($size*0.78); $cr2 = [int]($size*0.22)
  $g.FillEllipse($accent2, $cx2-$cr2, $cy2-$cr2, $cr2*2, $cr2*2)

  $penW = [float]([Math]::Max(2, $size * 0.028))
  $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(245,255,255,255), $penW)
  $pen2 = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255,187,134,252), [float]([Math]::Max(2,$size*0.024)))

  $x = [int]($size*0.24); $y = [int]($size*0.38); $w = [int]($size*0.52); $h = [int]($size*0.34)
  $r = [int]($size*0.06)
  $path2 = New-Object System.Drawing.Drawing2D.GraphicsPath
  $path2.AddArc($x, $y, $r*2, $r*2, 180, 90)
  $path2.AddArc($x+$w-$r*2, $y, $r*2, $r*2, 270, 90)
  $path2.AddArc($x+$w-$r*2, $y+$h-$r*2, $r*2, $r*2, 0, 90)
  $path2.AddArc($x, $y+$h-$r*2, $r*2, $r*2, 90, 90)
  $path2.CloseFigure()
  $g.DrawPath($pen, $path2)

  # lens
  $lr = [int]($size*0.115)
  $lx = [int]($size*0.5 - $lr); $ly = [int]($size*0.55 - $lr)
  $g.DrawEllipse($pen2, $lx, $ly, $lr*2, $lr*2)
  $inner = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(90, 124, 58, 237))
  $g.FillEllipse($inner, $lx+([int]($size*0.025)), $ly+([int]($size*0.025)), ($lr*2)-([int]($size*0.05)), ($lr*2)-([int]($size*0.05)))

  # top bump
  $bx = [int]($size*0.58); $by = [int]($size*0.31); $bw=[int]($size*0.14); $bh=[int]($size*0.08)
  $bBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255,187,134,252))
  $g.FillRectangle($bBrush, $bx,$by,$bw,$bh)

  # small sparkle
  $sp = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255,255,255,255))
  $g.FillEllipse($sp, [int]($size*0.66), [int]($size*0.46), [int]($size*0.035), [int]($size*0.035))

  $g.Dispose()
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

New-Item -ItemType Directory -Force -Path "public/icons" | Out-Null
New-Icon 192 "public/icons/icon-192.png" $false
New-Icon 512 "public/icons/icon-512.png" $false
New-Icon 512 "public/icons/icon-maskable-512.png" $true
New-Icon 180 "public/icons/apple-touch-icon.png" $false
New-Icon 64  "public/icons/favicon-64.png" $false
New-Icon 32  "public/icons/favicon-32.png" $false
Write-Output "ok"