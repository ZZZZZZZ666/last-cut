# Takes in-game screenshots for visual checks: each shot starts the game, poses the camera, saves a PNG and quits.
# Usage: Scripts\shots.ps1 -Out <folder> [-Only name1,name2]
param([string]$Out = (Join-Path $PSScriptRoot "..\Saved\Shots"), [string[]]$Only = @(), [string]$Extra = "")
$editor = "F:\epic\UE_5.9\Engine\Binaries\Win64\UnrealEditor.exe"
$project = (Resolve-Path (Join-Path $PSScriptRoot "..\LastCut.uproject")).Path
New-Item -ItemType Directory -Force $Out | Out-Null
# name = place,x,z,yaw[,pitch[,phone]] | time of day 0..1
$shots = [ordered]@{
  "street_entry"  = @("street,-8.34,3.05,1.75,0.04", 0.45)
  "street_doors"  = @("street,0.4,-1.2,0,0.02", 0.35)
  "street_shop"   = @("street,6.5,1.4,0.9,0.03", 0.55)
  "street_board"  = @("street,1.1,-1.6,3.14,0.05", 0.5)
  "street_dusk"   = @("street,-6,0.5,1.3,0.0", 0.95)
  "home_living"   = @("home,-0.5,0.16,-0.06,0.056", 0.15)
  "home_window"   = @("home,0,2.5,3.14,0.0", 0.3)
  "home_phone"    = @("home,-0.5,0.16,-0.06,0.056,phone", 0.15)
  # Gameplay checks: walk to a goal on its own and interact, or open a phone page.
  "go_aunt"       = @("street,-8.34,3.05,1.75,0.04", 0.4, "-LastCutGo=neighbor1")
  "go_shop"       = @("street,-2,1,1.57,0.04", 0.4, "-LastCutGo=shop")
  "go_board"      = @("street,-2,1,1.57,0.04", 0.4, "-LastCutGo=board")
  "go_exit"       = @("home,-0.5,0.16,-0.06,0.056", 0.2, "-LastCutGo=exit")
  "phone_draw"    = @("home,-0.5,0.16,-0.06,0.056,phone", 0.15, "-LastCutPage=draw")
  "phone_grow"    = @("home,-0.5,0.16,-0.06,0.056,phone", 0.15, "-LastCutPage=grow")
}
foreach ($name in $shots.Keys) {
  if ($Only.Count -and $Only -notcontains $name) { continue }
  $f = Join-Path $Out "$name.png"
  Remove-Item $f -ErrorAction SilentlyContinue
  $argline = "`"$project`" -game -windowed -ResX=1600 -ResY=900 -nosplash -unattended `"-LastCutShot=$f`" -LastCutPose=$($shots[$name][0]) -LastCutTime=$($shots[$name][1]) -log=shot_$name.log $($shots[$name][2]) $Extra"
  $p = Start-Process -FilePath $editor -ArgumentList $argline -PassThru
  if (-not $p.WaitForExit(300000)) { Stop-Process -Id $p.Id -Force; "$name timeout"; continue }
  "$name $(Test-Path $f)"
}
