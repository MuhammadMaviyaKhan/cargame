---
name: threejs-expert
description: Build or debug Three.js scenes, materials, model loading, cameras, and lighting.
---

## Workflow and quality

Use meters and +Z forward for vehicle geometry. Reuse the renderer and IBL across environments. Share immutable geometry and dispose scene-specific resources when switching maps.

## Testing checklist

- Verify all cameras, render bounds, transparency, facade visibility, and resource counts after stage swaps.
- Run the production build and record browser evidence.