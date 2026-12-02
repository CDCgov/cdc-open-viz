---
title: 'Right-align map logos'
type: 'bugfix'
created: '2026-12-01'
status: 'done'
route: 'one-shot'
---

# Right-align map logos

## Intent

**Problem:** CDC logos rendered by map variants without the world-map-specific stylesheet remain left-aligned, creating inconsistent branding placement.

**Approach:** Move the shared `map-logo` alignment rules into the map component stylesheet so every map logo renderer receives the same right-alignment behavior.

## Suggested Review Order

**Shared map presentation**

- Apply one right-alignment rule to every map logo renderer.
  [`cdcMapComponent.styles.css:12`](../../packages/map/src/cdcMapComponent.styles.css#L12)

- Remove the world-only duplicate after centralizing the behavior.
  [`worldMap.styles.css:17`](../../packages/map/src/components/WorldMap/worldMap.styles.css#L17)
