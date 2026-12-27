# PARKSHIFT 3D

The project-local skills in .agents/skills cover gameplay, Three.js, physics, UI, environments, performance, QA, debugging, automotive modeling, PBR materials, lighting, and glTF optimization. Read the corresponding skill before changing those components.

## Architecture

- src/catalog.ts defines vehicles, maps, missions, input labels, and persistent data.
- src/environment.ts owns world geometry and collision descriptors.
- src/vehicle.ts builds vehicle presentation and the Rapier wheel setup.
- src/aurum.ts loads the licensed Aurum S GLBs, applies saved customization, and connects model nodes to vehicle telemetry and wheel transforms.
- src/fleet.ts loads the other player and NPC vehicles, shares cached GLBs, and fits materials and wheels without changing chassis data.
- src/weather.ts owns atmosphere profiles, pooled precipitation and windshield effects.
- src/sceneAssets.ts loads and normalizes Blender environment assets, including the façade kit when Downtown opens.
- src/main.ts owns the browser lifecycle, fixed simulation, camera, HUD and player flow.
- src/sound.ts creates vehicle sound effects through Web Audio.
- tests/browser.mjs drives real browser checks.
- tests/automotive.mjs captures the six automotive views and checks the lights, tire contact, and live LOD selection.
- tests/overhaul.mjs captures the upgraded fleet and environments, verifies the 50 parking targets, and samples rendering performance.
- scripts/prepare-licensed-assets.mjs rebuilds the licensed GLB LODs and local foliage and surface texture formats from documented inputs.
- scripts/blender_assets.py prepares the artist meshes with Blender’s Python API and records the asset manifest.
- scripts/blender_fleet.py and scripts/prepare-fleet.mjs rebuild the licensed non-Aurum vehicle meshes.

Keep visual scale in meters with +Z forward. Register model sources in ASSET_LICENSES.md. Never expose test hooks in release builds. Run npm run build and exercise the changed flow in desktop Chromium. For visual work capture screenshots at the three target resolutions. Record measured results with the environment used.
