---
name: webgl-optimization
description: Profile draw calls, frame times, adaptive resolution, and WebGL resource lifecycle.
---

## Workflow and quality

Track frame time, geometry counts and draw calls. Instance or merge repeated static props. Preserve visual and physical layout across presets. Record exact hardware and browser when reporting FPS.

## Testing checklist

- Capture preset measurements after warm-up and compare resource counts across repeated scene swaps.
- Run the production build and record browser evidence.