---
name: weather-simulation
description: Implement Parkshift visual weather and related vehicle response.
---
 
## Workflow

Separate time of day, precipitation, visibility and wheel friction. Pool rain and spray, reuse wet materials, and let low graphics use cheaper effects. Avoid moving colliders when switching weather.

## Verification

- Verify wet braking, dry recovery, indoor visibility, night lighting and settings persistence.
- Run the production build after changing this subsystem.