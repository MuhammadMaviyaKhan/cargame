---
name: vehicle-physics
description: Tune Rapier vehicle dynamics, wheel presentation, and parking criteria.
---

## Workflow and quality

Set wheel forces before the fixed world step. Match collider and wheel positions to rendered proportions. Limit reverse and forward shifts until speed allows it. Include parking footprint, alignment, dwell and P in the success gate.

## Testing checklist

- Verify direction, wheel contact, stopping distance, slope launch, boundary collisions, and reset.
- Run the production build and record browser evidence.