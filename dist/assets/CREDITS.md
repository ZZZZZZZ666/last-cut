# Third-party assets

| What | Source | Licence | Files |
| --- | --- | --- | --- |
| Realistic people and idle animations | [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) (Female_Adult_14, Male_Adult_07, Male_Adult_10, Male_Adult_14, f/m_idle_breathe_01) | MIT, see `people/LICENSE-Rocketbox.txt` | `people/*.glb` |
| Photo materials: laminate_floor_02, painted_plaster_wall, plastered_wall, concrete_pavement, asphalt_04, red_brick, denmin_fabric_02, bark_brown_02 | [Poly Haven](https://polyhaven.com) | CC0 | `materials/*.jpg` |
| Sky lighting: kloofendal_48d_partly_cloudy_puresky | [Poly Haven](https://polyhaven.com) | CC0 | `materials/sky.hdr` |
| three.js r187 | [three.js](https://threejs.org) | MIT, see `../vendor/three/LICENSE` | `../vendor/three/` |

The avatars were converted from FBX with FBX2glTF, their textures reduced to 1024 px (colour) and 512 px (normal and opacity), and the materials compressed to 1K JPEG. The conversion script is `art-src/attach-textures.mjs` (kept out of the repository with the source files).
