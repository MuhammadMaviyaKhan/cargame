# Asset provenance

## Licensed assets in the overhaul

| Asset | Creator | Source and license | Parkshift changes |
| --- | --- | --- | --- |
| Generic Sedan Car, displayed as Aurum S | Márcio Meireles (MMC Works) | [Artist listing](https://www.fab.com/listings/427e19dd-ca86-47cd-b1b2-0b0fd01d8853) · [Sketchfab listing](https://sketchfab.com/3d-models/generic-sedan-car-58c33766470d46e7b2aed542650494e5) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Fit the artist’s mesh to the existing axles, tuned paint and glazing, added Parkshift instrumentation, plate and bumper optics, and generated three compressed LODs. |
| Generic passenger car pack | Comrade1280 | [Artist listing](https://sketchfab.com/3d-models/generic-passenger-car-pack-20f9af9b8a404d5cb022ac6fe87f21f5) · [Pinned TU Munich redistribution](https://github.com/TUM-VT/Sumonity-PassengerCars/tree/92be5975162ff9348c96d76dd6077321dce013dc) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Coupe, hatchback, SUV, pickup, off-road SUV, sedan, estate and minivan. Parkshift fitted body proportions and wheel hubs, restored and adapted texture atlases, remapped light materials, and compressed the runtime GLBs. |
| Free Low Poly Vehicles Pack | Raphael Gonçalves (RGS Dev) | [Artist listing](https://rgsdev.itch.io/free-low-poly-vehicles-pack) · [Artist upload](https://opengameart.org/content/free-low-poly-vehicles-pack) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | Sports, Sedan and Muscle supply Cinder V10, Flux E and Havoc 69. Eleven other body variants appear in traffic and parked roles. Parkshift fitted the chassis and wheels and assigned PBR and emissive controls. |
| Jacaranda Tree | Rico Cilliers, with guidance by Rob Tuytel | [Poly Haven Jacaranda Tree](https://polyhaven.com/a/jacaranda_tree) · [CC0](https://polyhaven.com/license) | Uses the openly redistributed, rendered foliage impostor, instanced on the courses. The BC3 data is repackaged in KTX2 and also has a WebP fallback. |
| Pine Tree 01 | Rico Cilliers, with photography by Rob Tuytel | [Poly Haven Pine Tree 01](https://polyhaven.com/a/pine_tree_01) · [CC0](https://polyhaven.com/license) | Same foliage preparation as Jacaranda Tree. |
| Asphalt 02 | Rob Tuytel | [Poly Haven Asphalt 02](https://polyhaven.com/a/asphalt_02) · [CC0](https://polyhaven.com/license) | 1K albedo and smaller normal and AO/roughness/metalness maps. |
| Brushed Concrete | Dario Barresi and Dimitrios Savva | [Poly Haven Brushed Concrete](https://polyhaven.com/a/brushed_concrete) · [CC0](https://polyhaven.com/license) | Compressed maps for curbs and cast concrete surfaces. |
| Brick Wall 02 | Dimitrios Savva | [Poly Haven Brick Wall 02](https://polyhaven.com/a/brick_wall_02) · [CC0](https://polyhaven.com/license) | Compressed exterior masonry maps. |
| Grass Ground | Charlotte Baglioni | [Poly Haven Grass Ground](https://polyhaven.com/a/grass_ground) · [CC0](https://polyhaven.com/license) | Compressed albedo for verges. |
| Mall Parking Lot HDRI | Sergej Majboroda | [Poly Haven Mall Parking Lot](https://polyhaven.com/a/mall_parking_lot) · [CC0](https://polyhaven.com/license) | Local 1K Radiance HDR used for PMREM reflections. |
| Modular Urban Apartments Facade | James Ray Cock | [Poly Haven apartment façade](https://polyhaven.com/a/modular_urban_apartments_facade) · [CC0](https://polyhaven.com/license) | Selected and grounded entry, window and cornice sections in Blender, compressed them, and assembled them into the existing Downtown frontages. |
| Concrete Road Barrier 02 | Amal Kumar | [Poly Haven road barrier](https://polyhaven.com/a/concrete_road_barrier_02) · [CC0](https://polyhaven.com/license) | Simplified in Blender and instanced in the existing barrier positions. |
| Street Lamp 01 | Josh Dean | [Poly Haven street lamp](https://polyhaven.com/a/street_lamp_01) · [CC0](https://polyhaven.com/license) | Simplified in Blender and placed at its natural height along the existing streets. |
| Painted Wooden Bench | Kirill Sannikov | [Poly Haven bench](https://polyhaven.com/a/painted_wooden_bench) · [CC0](https://polyhaven.com/license) | Blender origin and GLB preparation for the Academy and Downtown. |
| Tree Small 02 | Rico Cilliers | [Poly Haven small tree](https://polyhaven.com/a/tree_small_02) · [CC0](https://polyhaven.com/license) | Reduced trunk, branches, and leaves separately in Blender to preserve the silhouette. The final nearby broadleaf GLB has 51,085 triangles. |
| Flower Empodium | Jenelle van Heerden and Rico Cilliers | [Poly Haven flowers](https://polyhaven.com/a/flower_empodium) · [CC0](https://polyhaven.com/license) | One authored variant exported from Blender and instanced at the Academy. |

The sedan’s local input comes from the Open Vehicle Control System project’s openly licensed standalone vehicle pack. That distribution merged the body by material, separated the steering wheel, kept one reusable wheel, added mirror glass, and downsized textures. The upstream redistribution includes CC BY 4.0 attribution for both the original and the distributed adaptations. [Pinned source](https://github.com/open-vehicle-control-system/godot_simulator/tree/dd1e7e4d3e499dc81b9480c2c8ee89f98bea3bda/simulator/default_packs/default_car) · [Local attribution](assets/source/ATTRIBUTION.md)

The foliage impostors come from the same project’s CC0 environmental distribution. Parkshift uses the foliage atlases in its own courses. [Pinned foliage source](https://github.com/open-vehicle-control-system/godot_simulator/tree/dd1e7e4d3e499dc81b9480c2c8ee89f98bea3bda/simulator/default_packs/default_track/trees) · [Local license](assets/source/foliage-LICENCE.txt)

The Aurum S credit is also available in the game’s Credits menu.

## Project-authored assets

Course layouts, menus, signage, training cones, rain effects, and synthesized audio belong to the existing Parkshift implementation. The additional fleet reuses an optimized adaptation of the MMC Works cockpit geometry for the cockpit camera. Run `node scripts/generate-cone.mjs` to regenerate the training cone.

The [fleet Blender manifest](assets/blender/fleet/manifest.json) identifies the exact FBX behind each playable and NPC variation. The [runtime inventory](assets/blender/fleet/runtime-models.json) records triangle and transfer sizes.

The in-game Corolla Cross is a debadged Parkshift adaptation of Comrade1280's CC BY 4.0 SUV. Parkshift reshaped the body and made new grille and lamp geometry in Blender. The chassis uses Toyota's published 4,460 × 1,825 × 1,620 mm dimensions and 2,640 mm wheelbase. [Toyota exterior specification](https://content.toyota.com.ph/uploads/vehicles/27/001_27_1749528423077_000.pdf#page=2)

The Pak Suzuki Alto 660 adapts Comrade1280's CC BY 4.0 hatchback. Parkshift reshaped the body and modeled a narrow upper grille, larger lower intake, angular headlamps, and low rear lamp clusters. The in-game car uses the Pakistan-market 3,395 × 1,475 × 1,490 mm dimensions, 2,460 mm wheelbase, and right-hand-drive view. [Pak Suzuki specifications](https://suzukipakistan.com/api/media/file/Alto%20Specification%20Sheet.pdf#page=1)

## Authoring and runtime dependencies

The individual models processed by Blender are recorded in [the import/export manifest](assets/blender/manifest.json). Source glTF files, textures and the Poly Haven creator metadata are kept in `assets/source/polyhaven`. Run the Blender and packaging commands in the README to regenerate the optimized graphics assets. Three.js is MIT-licensed and Rapier is Apache-2.0-licensed. npm packages carry their own dependency licenses.
