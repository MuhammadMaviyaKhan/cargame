---
name: webgl-performance
description: Measure and improve rendering cost on Parkshift's target hardware.
---

## Workflow

Identify the GPU, viewport, settings, frame timing, and active scene. Batch repeated static props and lazy-load vehicle LODs and course-specific assets. Keep graphics scaling reversible.

## Verification

- Capture mean and tail frame time while driving. Verify preset switching and look for resource growth after repeated scene changes.
- Record the actual result and any unavailable inputs.