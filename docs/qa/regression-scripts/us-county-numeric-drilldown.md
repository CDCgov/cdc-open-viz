# Regression: MAP-004 — U.S. county numeric drilldown

Use a configured county-level numeric map with zoom enabled and two local data rows. Maricopa County, Arizona (`04013`) has value `13`. Cobb County, Georgia (`13067`) has value `67`. Load the bundled 2019 county topology.

1. Click within Maricopa County on the national map. The map focuses on Arizona and shows Reset Zoom.
2. Hover Maricopa County in the focused map. Its tooltip shows Maricopa and value 13.
3. Set **Detail displays on** to Click and select Maricopa in the focused map. Its detail popup shows the same county and value.
4. Dismiss the popup and reset zoom. The overview returns and the reset control disappears.
5. Return to Hover and click within Cobb County. The map focuses on Georgia and hovering Cobb shows its name and value 67.
6. Reset and confirm the full map returns.

The [county geography story](../../../packages/map/src/_stories/MAP-CountyDrilldown.Regression.stories.tsx) uses known coordinates inside each county for the overview and focused interactions.
