---
name: game-debugging
description: Diagnose visual faults, control regressions, physics instability, and loading errors.
---

## Workflow and quality

Reproduce the failure on one known mission and preset. Inspect body transforms, wheel state, renderer output and input separately. Record the input sequence and measurable symptom before tuning.

## Testing checklist

- Repeat the original failure path after the fix, check adjacent behaviors, and run production smoke tests.
- Run the production build and record browser evidence.