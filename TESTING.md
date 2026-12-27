# PARKSHIFT 3D verification

## Run the game and checks

Run `npm install`, then start the development server with `npm run dev`. Run `npm run build` to regenerate `dist`, then `npm run preview` to run the static bundle locally.

| Check | Command | Evidence |
| --- | --- | --- |
| Core browser regression | `npm run test:browser` | [Checks and preset measurements](screenshots/measurements.json) |
| Aurum S artwork and controls | `node tests/automotive.mjs` | [Visual checks](screenshots/aurum/visual-checks.json) and [rear three-quarter view](screenshots/aurum/rear-angle.png) |
| Licensed fleet, artwork and saved progression | `node tests/fleet.mjs` | [Model requests and coverage](screenshots/fleet/verification.json) |
| Overhaul, vehicles, courses and preset benchmark | `node tests/overhaul.mjs` | [Browser results](screenshots/overhaul/verification.json) and [LOD geometry and transfer sizes](screenshots/overhaul/lod-metrics.json) |
| Microsoft Edge smoke check | Open the development game in Edge and drive with the keyboard | [Successful GLB requests and browser results](screenshots/overhaul/edge-smoke.json) |
| Final production preview | Open the built game in Chrome and drive with the keyboard | [Successful GLB requests and browser results](screenshots/overhaul/production-smoke.json) |

The scripts use `PARKSHIFT_URL` for a development server on a non-default port. Set `PARKSHIFT_PREVIEW` to run the production smoke check as part of `npm run test:browser`. Use `PARKSHIFT_BROWSER` to select a locally installed Chromium browser. Production omits debugging controls.

The starting visual reference was captured from the running game before the Blender pass. [Before Blender](screenshots/before-blender/gameplay.png) · [After Blender](screenshots/overhaul/after-gameplay.png) · [Earlier procedural car](screenshots/before-artist-replacement/gameplay.png)

- Sedan views. [Front](screenshots/aurum/front.png) · [Rear](screenshots/aurum/rear.png) · [Rear three-quarter](screenshots/aurum/rear-angle.png) · [Side](screenshots/aurum/side.png) · [Cockpit](screenshots/aurum/interior.png) · [Driving](screenshots/aurum/driving.png)
- Courses. [Academy](screenshots/overhaul/map-academy.png) · [Downtown](screenshots/overhaul/map-downtown.png) · [Mall](screenshots/overhaul/map-mall.png) · [Airport](screenshots/overhaul/map-airport.png) · [Mountain](screenshots/overhaul/map-mountain.png)
- Additional views. [Night](screenshots/overhaul/night.png) · [Rain](screenshots/overhaul/rain-city.png) · [Rain cockpit](screenshots/overhaul/rain-cockpit.png) · [Garage](screenshots/overhaul/garage.png) · [Parking result](screenshots/parking-complete.png)

## Rendering measurements

The short preset report in `screenshots/overhaul/verification.json` samples the Academy while driving at 1366×768 with adaptive resolution disabled. It records the browser-reported GPU, approximate mean FPS, 95th percentile frame time, resolution scale, draw calls and triangles. The regression report samples stationary gameplay separately. The measurements represent short sessions on this machine and can vary by course, weather and background load.

The earlier Blender environment pass on Intel HD Graphics 620 averaged 30.0 FPS on each of Low, Medium, High and Ultra, with 95th-percentile frame times between 33.4 and 33.7 ms. The separate Aurum Low driving check averaged 60.0 FPS on the same GPU.

The 50-level sweep uses controlled parking poses to exercise the actual footprint, orientation, gear and dwell checks. Normal keyboard driving, braking, reversing and completing a bay are tested separately. The sweep does not represent driving every route from its starting point.

## Implemented scope

| Area | Status |
| --- | --- |
| Licensed player sedan | Blender-processed artist mesh with separately rendered wheels and interior, fitted to the existing Rapier chassis. Three local Meshopt-compressed GLBs use 16,475, 35,937 and 113,231 triangles with four wheel instances. |
| Fleet | Twelve selectable cars use licensed source meshes, including Parkshift's Corolla Cross and Pak Suzuki Alto adaptations. The traffic pool uses four individual variants and the three parking maps use nine individual parked variants. The new models use PBR paint and existing HDRI lighting, with PCF soft shadows on the quality presets that enable shadow maps. |
| Driving feedback | A custom speed and RPM cluster displays live speed, gear and signals. Existing collision events apply alpha-masked paint scuffs, a brief flash, and a shader-driven burst of GPU sparks. Manual vehicle reset clears the damage visuals. |
| Surfaces and foliage | Local PBR scans, Blender-processed broadleaf geometry nearby, instanced foliage impostors farther away, and KTX2 on compatible hardware with WebP fallback. Existing course collision and mission coordinates were retained. |
| Lighting and weather | Photographic HDRI reflections, six times of day, five weather settings, rain, wet road response, tire spray, windshield effects, and night lights. |
| Course presentation | Blender-exported barriers, lamps, benches, flowers, and a lazy-loaded Downtown façade kit. Instanced groups are split spatially for culling. |
| Rendering and UI | Four graphics presets, adjustable FOV, route guidance, reverse lines, preserved controls, and adaptive resolution. High and Ultra share the high-detail player mesh. |

## Remaining scope

- The non-Aurum models use game-ready exterior meshes. Their cockpit-camera view uses the adapted, shared artist-made interior.
- The five courses reuse their existing road layouts. Expanded city blocks, roundabouts, a pedestrian system, true scene-reflection mirrors, and streamed terrain chunks would require additional implementation.
- Wet surfaces use image-based reflections. Ultra raises detail settings and shadow resolution. Dedicated screen-space reflections, bloom, and ambient-occlusion passes are absent.
- The available tools were Context7, Blender 4.5.16 LTS in background mode, and local Chrome and Edge automation through Playwright. Blender MCP, Playwright MCP, and Chrome DevTools MCP were unavailable.
