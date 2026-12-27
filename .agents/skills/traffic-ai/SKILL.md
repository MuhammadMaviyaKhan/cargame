---
name: traffic-ai
description: Implement Map traffic, traffic lights, moving scenery and in-circuit obstacle behavior.
---
 
## Workflow

Follow authored lanes and reserve crossings by phase. Step traffic at the simulation timestep and use bounded speeds, headway and colliders. Keep timed missions clear of unplanned moving obstacles.

## Verification

- Verify phase transitions, safe spacing, traffic restart, collision response and free-drive cleanup.
- Run the production build after changing this subsystem.