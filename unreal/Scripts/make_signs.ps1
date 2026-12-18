# Draws the street signs, door plates, the notice board and two wall prints as PNGs (Windows GDI+, Microsoft YaHei).
# Output: unreal/SourceArt/Generated. Scripts/setup_project.py imports them into /Game/LastCut/Signs.
param([string]$Out = (Join-Path $PSScriptRoot "..\SourceArt\Generated"))
Add-Type -AssemblyName System.Drawing
New-Item -ItemType Directory -Force $Out | Out-Null
$font = "Microsoft YaHei"

function New-Canvas($w, $h, $bg) {
  $bmp = New-Object System.Drawing.Bitmap $w, $h
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'; $g.TextRenderingHint = 'AntiAliasGridFit'; $g.InterpolationMode = 'HighQualityBicubic'
  $g.Clear([System.Drawing.ColorTranslator]::FromHtml($bg))
  return @($bmp, $g)
}
function Brush($hex) { New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml($hex)) }
function Text($g, $s, $size, $hex, $x, $y, $w, $h, $style = 'Bold', $align = 'Center') {
  $f = New-Object System.Drawing.Font $font, $size, ([System.Drawing.FontStyle]::$style), ([System.Drawing.GraphicsUnit]::Pixel)
  $fmt = New-Object System.Drawing.StringFormat
  $fmt.Alignment = $align; $fmt.LineAlignment = 'Center'
  $g.DrawString($s, $f, (Brush $hex), (New-Object System.Drawing.RectangleF $x, $y, $w, $h), $fmt)
}
function Noise($g, $w, $h, $n, $alpha, $seed) {
  $r = New-Object System.Random $seed
  for ($i = 0; $i -lt $n; $i++) {
    $c = [System.Drawing.Color]::FromArgb($alpha, $r.Next(0, 60), $r.Next(0, 50), $r.Next(0, 40))
    $g.FillRectangle((New-Object System.Drawing.SolidBrush $c), $r.Next(0, $w), $r.Next(0, $h), $r.Next(1, 4), $r.Next(1, 4))
  }
}
function Save($pair, $name) { $pair[1].Dispose(); $pair[0].Save((Join-Path $Out "$name.png"), [System.Drawing.Imaging.ImageFormat]::Png); $pair[0].Dispose() }

# Door plates for 101-103: brushed brass with the room number.
$names = @{ "101" = "王"; "102" = "陈"; "103" = "周" }
foreach ($room in "101", "102", "103") {
  $c = New-Canvas 512 300 "#b89a5e"; $g = $c[1]
  $lg = New-Object System.Drawing.Drawing2D.LinearGradientBrush (New-Object System.Drawing.Rectangle 0, 0, 512, 300), ([System.Drawing.ColorTranslator]::FromHtml("#d9bd7f")), ([System.Drawing.ColorTranslator]::FromHtml("#9c7d45")), 90
  $g.FillRectangle($lg, 0, 0, 512, 300)
  $g.DrawRectangle((New-Object System.Drawing.Pen ([System.Drawing.ColorTranslator]::FromHtml("#6e5428")), 10), 12, 12, 488, 276)
  Text $g $room 150 "#2f2414" 0 10 512 210
  Text $g ("梧桐里 · " + $names[$room] + " 宅") 40 "#3d2f1a" 0 200 512 80 'Regular'
  Noise $g 512 300 2500 18 ([int]$room)
  Save $c "T_Sign_$room"
}
# Our own door.
$c = New-Canvas 512 228 "#ece6da"; $g = $c[1]
$g.DrawRectangle((New-Object System.Drawing.Pen ([System.Drawing.ColorTranslator]::FromHtml("#7a6a55")), 8), 8, 8, 496, 212)
Text $g "302" 130 "#3a3229" 0 0 512 170
Text $g "请随手关门" 34 "#6b5e4e" 0 160 512 60 'Regular'
Save $c "T_Sign_HomeDoor"
# Building sign.
$c = New-Canvas 1024 512 "#2f4a40"; $g = $c[1]
$g.DrawRectangle((New-Object System.Drawing.Pen ([System.Drawing.ColorTranslator]::FromHtml("#c9b27a")), 14), 20, 20, 984, 472)
Text $g "梧桐里" 190 "#f3ead2" 0 30 1024 260
Text $g "7 号楼 · 1–3 层住户入口" 64 "#d9c99c" 0 300 1024 150 'Regular'
Save $c "T_Sign_Building"
# Shop sign.
$c = New-Canvas 2048 474 "#2f6b4f"; $g = $c[1]
$lg = New-Object System.Drawing.Drawing2D.LinearGradientBrush (New-Object System.Drawing.Rectangle 0, 0, 2048, 474), ([System.Drawing.ColorTranslator]::FromHtml("#357a5a")), ([System.Drawing.ColorTranslator]::FromHtml("#23503b")), 90
$g.FillRectangle($lg, 0, 0, 2048, 474)
Text $g "邻里便利店" 290 "#fff6dc" 0 -10 2048 380
Text $g "日用百货 · 烟酒饮料 · 代收快递 · 营业 7:00–23:00" 64 "#f2d98d" 0 350 2048 110 'Regular'
Save $c "T_Sign_Shop"
# Notice board: cork with pinned papers.
$c = New-Canvas 1024 648 "#b98d5b"; $g = $c[1]
Noise $g 1024 648 30000 40 7
$g.FillRectangle((Brush "#2f4a40"), 0, 0, 1024, 96)
Text $g "梧桐里社区公告栏" 62 "#f3ead2" 0 0 1024 96
$papers = @(
  @(40, 130, 300, 230, "#fffdf6", "今日任务", "每天早上贴出 3 项`n完成后到这里领奖"),
  @(370, 120, 290, 250, "#fff3c4", "失物招领", "橘猫「年糕」常在`n长椅上晒太阳`n请勿惊扰"),
  @(690, 140, 290, 220, "#eaf4ff", "便利店招跑腿", "报酬现结`n找李老板"),
  @(60, 400, 420, 210, "#fffdf6", "文明养犬 · 垃圾分类", "可回收物周三、周六收运`n厨余垃圾每日 19:00 前投放"),
  @(530, 410, 430, 200, "#ffe9e4", "社区义诊", "本周六上午 9:00`n社区服务中心一楼")
)
$i = 0
foreach ($p in $papers) {
  $i++
  $g.FillRectangle((Brush "#00000030"), $p[0] + 6, $p[1] + 8, $p[2], $p[3])
  $g.FillRectangle((Brush $p[4]), $p[0], $p[1], $p[2], $p[3])
  $g.FillEllipse((Brush "#c8463a"), $p[0] + $p[2] / 2 - 10, $p[1] + 6, 20, 20)
  Text $g $p[5] 34 "#2a2420" $p[0] ($p[1] + 26) $p[2] 54
  Text $g $p[6] 26 "#4a4038" ($p[0] + 10) ($p[1] + 80) ($p[2] - 20) ($p[3] - 90) 'Regular'
}
Save $c "T_Sign_Board"
# Two abstract prints for the flat.
$c = New-Canvas 900 700 "#efe6d4"; $g = $c[1]
$g.FillEllipse((Brush "#d98c5f"), 120, 140, 420, 420)
$g.FillRectangle((Brush "#3f5b4f"), 430, 260, 330, 330)
$g.FillEllipse((Brush "#e3b55a"), 560, 120, 160, 160)
Noise $g 900 700 6000 14 3
Save $c "T_Art_1"
$c = New-Canvas 500 750 "#f3ede2"; $g = $c[1]
for ($k = 0; $k -lt 7; $k++) { $g.FillRectangle((Brush (@("#7f958b", "#c98e6d", "#5c6f85", "#e3b55a", "#b85d4c", "#8c6f9b", "#6b8f71")[$k])), 60, 70 + $k * 90, 380, 60) }
Noise $g 500 750 4000 14 5
Save $c "T_Art_2"
# A plain white texture stored linearly (default for roughness maps).
$c = New-Canvas 8 8 "#ffffff"
Save $c "T_LC_WhiteLinear"
"Signs written to $Out"
