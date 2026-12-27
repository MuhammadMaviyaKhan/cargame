---
name: gltf-optimization
description: Prepare a Blender GLB for Parkshift's static WebGL build.
---

## Workflow

Keep names and pivot parents across LODs. Measure instantiated triangle count, preserve normal and UV seams, and compress textures with the format that fits the target renderer.

## Verification

- Reload each LOD through the actual GLTFLoader, inspect the seams, then check network and GPU counts.
- Record the actual result and any unavailable inputs.