---
name: game-camera
description: Tune chase, cockpit, hood, top-down, reverse and orbit cameras.
---
 
## Workflow

Compute desired poses from interpolated chassis transforms, then cast against nearby geometry before damping. Keep the car framed without blocking parking targets. Store FOV independently from camera mode.

## Verification

- Inspect all six views, reverse guidelines, window clearance, and ease-in from spawn and reset.
- Run the production build after changing this subsystem.