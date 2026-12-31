# Dashboard Sticky Filters

Sticky filters keep a dashboard’s filter form within reach while the reader scrolls through that dashboard. This document describes the runtime layout, the CDC template integration, and when filter changes reposition the reader. The [dashboard configuration reference](../packages/dashboard/CONFIG.md#dashboard-filters-widget) covers the authoring fields.

## Which Row Can Dock

The dashboard selects the first eligible row with a filter widget that has `stickyFilters: true`. The widget needs at least one visible filter control and a dedicated, unconditional full-width row. The row can appear after other dashboard content. [Row eligibility](../packages/dashboard/src/components/DashboardFilters/isStickyFilterRow.ts)

The form includes the controls, labels, filter notes, and any actions. The filter section title and intro stay in the page flow. The same form renders before and after docking, and the controls wrap according to the available form width. [Form markup](../packages/dashboard/src/components/DashboardFilters/DashboardFilters.tsx) · [Form styles](../packages/dashboard/src/components/DashboardFilters/dashboardfilter.styles.css)

## Docking and Overlay Layering

- The hook sets `data-docked` and uses fixed positioning once the form reaches the top of the viewport or the bottom of a visible CDC bar. A placeholder keeps the form’s original height in the layout and marks its original position. Fixed positioning lets the form stay visible across later dashboard rows. The hook uses the dashboard’s bottom edge to move the form away as the reader scrolls past it. [Positioning hook](../packages/dashboard/src/components/DashboardFilters/useStickyFilterOffset.ts)
- The docked form adds `0.25rem` of top padding. The hook starts docking that far earlier so the controls stay aligned as the padding takes effect. It reads the same CSS padding from the placeholder. [Docking threshold](../packages/dashboard/src/components/DashboardFilters/useStickyFilterOffset.ts#L63) · [Padding styles](../packages/dashboard/src/components/DashboardFilters/dashboardfilter.styles.css#L8)
- Dashboards with an eligible sticky row group the content before and after it. While the form is docked, each group creates a stacking context below it. A shared stacking context lets tooltips paint over neighboring rows within the same group. Dashboards without an eligible sticky row keep the flat layout. The group after the filter also defines the rows that scroll recovery can select. [Dashboard layout](../packages/dashboard/src/CdcDashboardComponent.tsx) · [Stacking rules](../packages/dashboard/src/components/DashboardFilters/dashboardfilter.styles.css#L23)
- The docked backdrop and divider extend to the viewport edges when both dashboard edges are within 32 CSS pixels of the corresponding viewport edges. Otherwise, they follow the dashboard width. The controls keep their original horizontal alignment. The extra divider is suppressed when the form contains Tab Simple controls, which already have a divider. [Backdrop measurement](../packages/dashboard/src/components/DashboardFilters/useStickyFilterOffset.ts#L84) · [Divider styles](../packages/dashboard/src/components/DashboardFilters/dashboardfilter.styles.css#L32)

## CDC Template Integration

The hook measures `.cdc-header-mobile__title` and `.cdc-page-progress-bar` when they are visible and fixed or sticky at the viewport top. It tracks the topic title’s transform transition frame by frame and observes size changes, so changes to the height of either measured element are picked up. Pages without either bar use a zero header offset. A new bar or renamed template selector would require updating the lookup. [Header measurement](../packages/dashboard/src/components/DashboardFilters/useStickyFilterOffset.ts)

The filter layer sits below the template bars. Its backdrop extends behind the sliding header to mask gaps during the transition. The local standard and wide previews use template markup, but docking and backdrop width are based on the dashboard and viewport geometry. [Docked styles](../packages/dashboard/src/components/DashboardFilters/dashboardfilter.styles.css) · [Local preview](../packages/core/devTemplate/preview.html)

## Scroll Behavior After Filtering

The behavior applies when the reader starts an action from the docked form. By default, Cove brings the first result below the filter into view. With `preserveScrollPosition: true`, Cove remembers the first results row visible below the form before the change. If that DOM row survives, the browser handles any layout shift. If the row disappears, Cove brings the first result into view when needed. The landing calculation leaves space for the CDC header, docked form, and normal row gap. [Scroll hook](../packages/dashboard/src/components/DashboardFilters/useDashboardFilterScroll.ts)

| Action | When Cove checks the scroll position |
| --- | --- |
| Immediate local data filter | After the selection updates the filtered rows. |
| Apply with local data | After the reader clicks Apply and the filtered rows update. Queuing a selection leaves the scroll position alone. |
| Immediate or Apply with an API-backed File Name or Query String filter | After the results for that action commit. The filter widget captures the initial state before changing the selection and defers the scroll check until the dataset reload publishes usable results. Loading dropdown options alone does not trigger a scroll. |
| Clear Filters | After the reset. If needed, Cove brings the filter section itself into view, including its title and intro. Clear can remove every result, so it uses the filter row as its destination. |
| An Auto Load widget on a dashboard that also has an Apply widget | The Auto Load refresh uses the existing scroll behavior. Explicit clicks on Apply follow the rules above. |

The API callback is passed only by the sticky filter widget. Its request counter suppresses a superseded response from that same widget before it can replace the results or trigger a scroll. Reloads started elsewhere have no shared counter. The result rows are direct children of the results group and use `data-row-index`. The scroll hook relies on that structure and on the filter row sharing the group’s parent. [Filter actions](../packages/dashboard/src/components/DashboardFilters/DashboardFiltersWrapper.tsx) · [Dataset reload](../packages/dashboard/src/CdcDashboardComponent.tsx) · [Scroll hook](../packages/dashboard/src/components/DashboardFilters/useDashboardFilterScroll.ts)

## Verification

- The [dashboard component tests](../packages/dashboard/src/test/CdcDashboardComponent.test.tsx) exercise docking with real dashboard markup and mocked geometry. They cover both URL filter modes, immediate and Apply changes, superseded responses from the same widget, the default and opt-in scroll behaviors, and Clear.
- The [filter wrapper tests](../packages/dashboard/src/components/DashboardFilters/DashboardFiltersWrapper.test.tsx) cover the undocked layout, the padding handoff, backdrop width, and release at the dashboard’s end. The [editor tests](../packages/dashboard/src/components/DashboardFilters/DashboardFiltersEditor/DashboardFiltersEditor.test.tsx) cover the two saved settings.
- In a local checkout with the private fixtures, use `examples/private/sticky-filter/state-snapshot-map-file-name-apply.json` for National ↔ state and state ↔ state comparisons. Use `examples/private/cridd/cridd-dashboard-sticky-filter.json` for the default return to the first result when a disease change keeps the map row. These examples are local fixtures. Use `preview=true` to check the CDC header and add `previewWidth=wide` to check the wide embed layout.
