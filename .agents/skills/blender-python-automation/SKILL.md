---
name: blender-python-automation
description: Run reproducible Blender background asset import and export with bpy.
---

## Workflow

Use a verified Blender executable, factory startup and disabled automatic script execution. Validate units, dimensions and required node names before export. Write output and asset metrics only into the project's authoring directory.

## Verification

- Run the pipeline from a clean Blender scene and verify loadable GLBs, UV counts, and asset manifests.
- Record the actual result and any unavailable inputs.