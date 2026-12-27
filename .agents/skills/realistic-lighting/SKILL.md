---
name: realistic-lighting
description: Improve Parkshift skies, exposure, realistic illumination, shadows and reflections.
---

## Workflow and quality

Keep the sky centered on the viewing camera inside its far plane. Align the key light to the visual sun and use independent ambient and reflected light. Light parked cars without changing road or collision geometry. Prefer cached IBL and limited movable shadow casters.

## Verification

- Inspect horizon, corners, tire contact, clearcoat highlights, night lamps, camera clipping and all graphics presets.
- Record the resulting screenshot or asset metrics with the change.