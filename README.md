# PARKSHIFT 3D

Open **Main Menu → Afterglow Preview** to drive the Nightjar R through the city at sunset. Open **Settings → Paint color** in the preview to customize the coupe. Low uses direct ACES rendering and the lite car GLB. Medium and High use the detail GLB and add bloom and color grading on supported GPUs. Choose **Parking Career** from the preview menu to resume the saved parking mission.

In Afterglow Preview, follow the four-lane road north through Downtown, Industrial and Harbor to Skyline Bridge and Northline Fuel. **M** opens the route map, with a landmark for each district. Afterglow uses its own city layout and keeps parking mission progress separate.

The playable, traffic, and parked fleets use licensed artist meshes processed in Blender. Open [the editable fleet scene](assets/blender/parkshift-fleet.blend) to inspect all 25 cars. To regenerate the non-Aurum GLBs, run Blender 4.5 in background mode with `--factory-startup --disable-autoexec --python-exit-code 1 --python scripts/blender_fleet.py`, then run `node scripts/prepare-fleet.mjs`. Run Blender in background mode with `--python scripts/blender_garage.py` to rebuild the editable scene from the intermediate GLBs. [Fleet sources and attribution](ASSET_LICENSES.md)

PARKSHIFT 3D is a browser parking simulator with a fixed-step Rapier vehicle controller, five courses, 50 missions, local progression, and a real-time garage.

The default Aurum S uses Márcio Meireles’s licensed artist-made sedan, fitted to the existing parking and driving simulation. It ships in three Meshopt-compressed GLB levels of detail. The garage still uses the existing catalog and saved customization.

## Run locally

Use Node.js 22.12 or newer to build the project.

```sh
npm install
npm run dev
npm run build
npm run preview
```

Open [the development game](http://127.0.0.1:5180) or [the production preview](http://127.0.0.1:4173). Players need a desktop browser with WebGL 2. Serve the contents of `dist` over HTTP. Vercel can build the project using the checked-in configuration.

## Play

The first mission opens on launch. Accelerate with **W**, brake with **S**, and steer with **A/D**. Arrow keys also work. Use **R** for Reverse, **F** for Drive, **N** for Neutral, **P** for Park, and **Space** for the handbrake. Drive entirely into the marked bay, align the car with the bay direction, stop, select Park, and hold for two seconds.

Press **C** to cycle cameras, **L** for lights, **H** to honk, **Q/E** for signals, **X** for hazards, **B** for the engine, **M** for the map, and **V** to reset the vehicle. Drag to orbit the camera and scroll to zoom. **Esc** pauses. Use the PARKSHIFT mark to open the main menu and switch modes or visit the garage.

Every mission can be selected from the corresponding mode, with the free-drive mode listing courses. Completion awards credits for vehicle purchases and upgrades. The game stores progression, settings, vehicles, and best times in the current browser profile.

Settings includes four graphics presets, camera field of view, five weather choices, and six times of day. Night Parking sets its own night lighting.

## Rebuild the Blender assets

The game loads the exported GLBs directly. For asset authoring, the workspace has a verified portable [Blender 4.5 LTS](https://download.blender.org/release/Blender4.5/) copy under `.tools/blender`. The downloadable inputs and attribution are documented in [ASSET_LICENSES.md](ASSET_LICENSES.md).

The Nightjar needs the Aurum intermediate from `scripts/blender_assets.py` and the Vesper intermediate from `scripts/blender_fleet.py -- vesper`. With both present, run Blender in background mode with `--python scripts/blender_coupe.py`, then run `node scripts/prepare-fleet.mjs nightjar` to package the detail and lite GLBs.

To regenerate the Afterglow city kit, run Blender in background mode with `--python scripts/blender_city.py`, then run `node scripts/prepare-city.mjs`. The kit loads only when Afterglow opens. Run `node tests/city.mjs` to drive the route in desktop Chromium and verify the return to Parking Career.

```powershell
$blender = (Get-ChildItem '.tools/blender' -Filter blender.exe -File -Recurse | Select-Object -First 1).FullName
& $blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/blender_assets.py -- --asset all
node scripts/prepare-licensed-assets.mjs
npm run build
```

## Browser verification

With the development server running, use `npm run test:browser`. Set `PARKSHIFT_BROWSER` to an installed Chromium browser executable if Playwright's packaged Chromium is unavailable. The smoke tests use developer-only simulation controls for parking edge cases. Production builds omit those controls.

Run `node tests/automotive.mjs` against the development server for Aurum S captures. Run `node tests/overhaul.mjs` for the fleet, all courses, all 50 parking targets, weather, and preset measurements. The local LOD and texture pipeline is documented in [ASSET_LICENSES.md](ASSET_LICENSES.md).

See [ASSET_LICENSES.md](ASSET_LICENSES.md) for provenance and [TESTING.md](TESTING.md) for measured results and limitations.
