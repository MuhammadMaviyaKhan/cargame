---
name: game-testing
description: Verify parking, gameplay inputs, saves, and production builds in a desktop browser.
---

## Workflow and quality

Use browser keyboard events for normal paths and development-only state utilities for edge cases. Verify footprint, orientation, speed, dwell, and gear independently. Capture the console and screenshots.

## Testing checklist

- Run at all target viewports, verify reward persistence and duplicate prevention, inspect WebGL output, and test the static production bundle.
- Run the production build and record browser evidence.