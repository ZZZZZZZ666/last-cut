# 就差一刀！· Unreal Engine 5 PC 版

UE 5.9 · C++ · Windows. The rules, scenes and interface are all code, so the project rebuilds from the repo without hand-made editor assets.

## Opening and running

1. Right-click `LastCut.uproject` → Generate Visual Studio project files (optional), or build from the command line:
   `F:\epic\UE_5.9\Engine\Build\BatchFiles\Build.bat LastCutEditor Win64 Development -Project="<this folder>\LastCut.uproject"`
2. Open `LastCut.uproject`. The startup map is `/Game/Maps/WutongLane`. Press Play.

Controls: WASD to move, Shift to run, mouse to look, E to interact, Q for the phone, 1–6 to walk to a destination, T for the quest bar, L for the log, F1 for the guide, Esc for settings.

## Rebuilding the content (only when assets change)

Generated content in `Content/LastCut` comes from files already in `dist/assets` (Poly Haven CC0, Microsoft Rocketbox MIT):

```
powershell -File Scripts\make_signs.ps1          # Chinese signs → SourceArt/Generated
python -I Scripts\prepare_models.py               # webp → png in glb furniture; idle clips merged into meshes
UnrealEditor-Cmd.exe LastCut.uproject -run=pythonscript -script="<abs>\Scripts\setup_project.py" -AllowCommandletRendering
```

Street trees, the parked car and street lights are Epic template content copied from `F:\epic\UE_5.9\Templates\TemplateResources\Standard` (ArchVis HillTree_02, ConceptCar SM_AutomotiveTP_Car, Building SM_StreetLight) into `Content/ArchVis`, `Content/ConceptCar` and `Content/Building`. Their paths are kept, so references resolve. If they are missing, `ALCWorld` falls back to simple shapes.

The tree, street light and other template meshes come from the engine's own templates and are not in git (.gitignore). To get them, copy the contents of `<UE>/Templates/TemplateResources/Standard/<T>/Content/` into `unreal/Content/<T>/` for each `<T>` of `ArchVis`, `ConceptCar`, `Building` and `Geometry` (so `/Game/ArchVis/SampleScene/...` resolves). Without them the game falls back to block-built trees and lamps.

The parked car is "1980s Boxy Sedan" (CC0, AI-generated, from the catalog at github.com/mintdotgg/free-3d-models, file served by mint.gg): `SourceArt/Cars/1980s-boxy-sedan.glb`. `Scripts/recolor_car.py` paints the body black, copies a clean hubcap over the damaged right-rear one and paints a blue rear plate with a made-up number, into `1980s-boxy-sedan_black.glb`, and the `import_cars` step of `setup_project.py` imports it as `/Game/LastCut/Cars/SM_OldSedan`. If that mesh is missing, `ALCWorld::OldSedan` builds a block-model sedan instead.

Set `LASTCUT_FORCE=1` to rebuild materials. The report goes to `Saved/setup_report.txt`. Phone icons in `SourceArt/UI` were rasterised from `dist/assets/ui/*.svg`.

## Visual checks

`Scripts\shots.ps1 -Out <folder> [-Only street_doors,go_aunt]` starts the game, places the camera, takes a screenshot and quits.
Command-line hooks: `-LastCutPose=place,x,z,yaw[,pitch[,phone]]`, `-LastCutTime=0..1`, `-LastCutGo=<goal>` (walk there and interact), `-LastCutPage=<phone page>`, `-LastCutDelay=<s>`, `-LastCutTree=<mesh path|none>`, `-LastCutTreeScale=<f>`.

## Packaging

```
RunUAT.bat BuildCookRun -project="<abs>\LastCut.uproject" -platform=Win64 -clientconfig=Shipping -build -cook -stage -pak -iostore -archive -archivedirectory="<abs>\Packaged" -prereqs -nodebuginfo
```

The output is `Packaged/Windows/LastCut.exe`.

## Code map

- `Source/LastCut/Game`: `ULastCutGame`, a 1:1 port of `dist/engine.js` (money in cents, fixed-point effort, save slot `last-cut.scenario.v2`).
- `Source/LastCut/World`: `LCLayout` (goals, blockers, BFS routing from `world.js`) and `ALCWorld` (procedural flat and street, Lumen lighting, time of day, residents).
- `Source/LastCut/Player`: first-person character and controller (input, auto-walk, interaction, settings, screenshot hooks).
- `Source/LastCut/UI`: HUD, phone, dialogs and tutorial built in C++ UMG (`LCHud`, `LCWidgets`).
