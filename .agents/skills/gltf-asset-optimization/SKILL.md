---
name: gltf-asset-optimization
description: Author and validate efficient GLB models, vehicle LODs and textures.
---

## Workflow and quality

Preserve the model pivot, axes, anchors and material slot names across LODs. Merge compatible surfaces by material, instance or clone repeated wheel meshes, and use small compressed textures. Cache prototype geometry and dispose only instance-owned material and texture objects.

## Verification

- Validate GLB import locally, compare triangle and transfer sizes, and profile render frame samples and geometry counts on a named GPU.
- Record the resulting screenshot or asset metrics with the change.