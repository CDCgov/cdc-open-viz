# Dashboard Conditions

This document explains the dashboard conditions feature in `@cdc/dashboard`.

- Use `dashboardCondition` / `Dashboard Condition` for the specific config object, UI labels, and code-level concepts.

This is a developer context document. It is meant to help future contributors understand how the feature works, where the logic lives, and which behavior is intentional.

## Summary

Dashboard conditions are a post-filter visibility layer for dashboard rows and individual row columns/widgets.

The important design constraint is:

1. Existing dashboard shared-filter behavior for rows and visualizations should remain unchanged.
2. Dashboard conditions are evaluated after that existing filtering flow.
3. Conditions can point at a different dataset than the row or widget they control.

V1 supports:

- one inline `dashboardCondition` per row
- ordered visualization stacks in regular columns, with an optional condition per item
- operators `hasData`, `hasNoData`, `columnHasAnyValue`, `columnHasNoneOfValues`, and `filtersIncomplete`
- shared-filter scoping through the existing `usedBy` model

V1 does not support:

- reusable/global condition definitions
- multiple conditions per target
- explicit OR / compound logic
- toggle rows
- multi-viz rows (`multiVizColumn` / `originalMultiVizColumn`)

## Terminology

| Term                 | Meaning                                                                                                                           |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Dashboard Condition  | The inline config object attached to a row or conditional widget entry.                                                           |
| Condition target     | The row-level or component-level thing a dashboard condition belongs to.                                                          |
| Shared filter target | A visualization key or row index that can appear in `sharedFilters[].usedBy`.                                                     |
| Unresolved           | The condition cannot be evaluated yet, usually because its dataset is not loaded or an applicable filter is still at reset state. |

## Config Shape

The v1 config shape is:

```ts
type DashboardCondition = {
  id?: string
  datasetKey?: string
  operator?: 'hasData' | 'hasNoData' | 'columnHasAnyValue' | 'columnHasNoneOfValues' | 'filtersIncomplete'
  columnName?: string
  values?: string[]
}
```

It is used here:

- `rows[].dashboardCondition`
- `rows[].columns[].widgets[].dashboardCondition`

Each stack entry uses this shape.

```ts
type DashboardColumnWidget = {
  widget: string
  dashboardCondition?: DashboardCondition
}
```

Notes:

- `id` is treated as required at runtime once a condition exists, but is still optional in the type because older or hand-authored configs may omit it.
- The editor creates the id when the condition is first saved. New generated condition ids use the compact `condition-xxxxxxxx` format; older saved ids are preserved.
- `id` is internal. It is used for filtered-data cache keys and stable condition identity, not as an author-facing `sharedFilters[].usedBy` target.
- `datasetKey` may differ from the dataset used by the controlled visualization.
- `filtersIncomplete` is a dashboard-state condition and does not use `datasetKey`, `columnName`, or `values`.
- `columnName` and at least one entry in `values` are required for both column value operators.
- Component conditions live on `widgets[]` entries. Every populated column uses `widgets`, including columns with a single unconditional item.
- The 4.27.1 config migration converts older column shapes and preserves authored order and condition ids. Each converted entry is evaluated independently.

## High-Level Flow

The feature intentionally rides on top of the existing dashboard filter pipeline instead of replacing it.

### Phase 1: Existing dashboard filtering

The original dashboard flow still precomputes filtered data for:

- visualization keys
- row indexes

That behavior lives in:

- [packages/dashboard/src/helpers/getFilteredData.ts](../packages/dashboard/src/helpers/getFilteredData.ts)
- [packages/dashboard/src/helpers/getUpdateConfig.ts](../packages/dashboard/src/helpers/getUpdateConfig.ts)

### Phase 2: Condition precompute

Dashboard conditions are added as a third target type in the same `filteredData` cache.

For each dashboard condition target:

1. Find the condition target id.
2. Resolve the owner filter target for that condition target.
3. For `filtersIncomplete`, collect applicable shared filters for that owner target and store a resolved match when any applicable visible filter is at reset state.
4. For data operators, read the condition dataset from `dashboardCondition.datasetKey`.
5. Collect applicable shared filters for that owner target.
6. Ignore filters whose `columnName` is missing from the condition dataset.
7. If an applicable filter is still at reset state, treat the condition as unresolved.
8. Otherwise filter the condition dataset and store the result at `filteredData[dashboardCondition.id]`.

This logic lives in:

- [packages/dashboard/src/helpers/dashboardFilterTargets.ts](../packages/dashboard/src/helpers/dashboardFilterTargets.ts)
- [packages/dashboard/src/helpers/dashboardConditions.ts](../packages/dashboard/src/helpers/dashboardConditions.ts)

### Phase 3: Render-time evaluation

The row visibility helpers read the precomputed condition data and return eligible visualization keys in column and item order. Rendering and dashboard table controls use the same visibility rules.

This keeps render-time logic simple:

- missing cache entry for a condition id means unresolved
- `[]` means resolved-empty
- non-empty array means resolved-non-empty

The evaluator checks for unresolved inputs before applying the operator. Both `hasNoData` and `columnHasNoneOfValues` pass on resolved empty results.

## Why Conditions Use Their Own Filtered Data

Conditions do not directly reuse a row’s or visualization’s filtered data because:

- a condition can point at a different `datasetKey`
- the existing row/viz `filteredData` cache is keyed by row index or visualization key, not by condition id

So the feature extends the same precompute model rather than trying to borrow an unrelated row/viz filtered result. The condition still gets its own cache entry, keyed by `dashboardCondition.id`, while inheriting the filter scope of the row or component it controls.

## Shared Filter Targeting

The feature reuses the dashboard’s existing `usedBy` concept instead of inventing a separate scoping model.

That means `sharedFilters[].usedBy` contains only:

- visualization keys
- row indexes

Dashboard-condition ids are not supported shared-filter targets. A row-level condition inherits the row index target. A component-level condition inherits the same target its component data would use: the row index when data is configured on the row, otherwise the owning visualization key. Unscoped filters (`usedBy` missing or `usedBy: []`) apply to conditions as global filters.

This target-resolution logic lives in:

- [packages/dashboard/src/helpers/dashboardFilterTargets.ts](../packages/dashboard/src/helpers/dashboardFilterTargets.ts)

Important helpers:

- `getSharedFilterTargetOptions`
- `getDashboardConditionTargets`
- `getApplicableFiltersForTarget`
- `matchesSharedFilterTarget`

The target helper file is intentionally broader than dashboard conditions alone. It owns filter-target semantics, while `dashboardConditions.ts` owns condition-specific evaluation and id behavior.

For filtered row and visualization data, shared filters with missing `usedBy` or `usedBy: []` are treated as unscoped/global filters. The runtime filtered-data path and config-update precompute path intentionally use `includeUnscoped: true`, matching dashboard-condition targeting for this narrow behavior.

## Render Rules

The runtime rules are:

- A row-level `dashboardCondition` must pass for the row to render.
- A column renders every eligible item in authored order. Unconditional entries are eligible whenever their row is visible. Conditional entries are eligible once their rule resolves and passes.
- The responsive width belongs to the entire column. Hidden items leave no gaps within the stack. Empty columns retain their authored widths while the row is visible.
- If the row has no visible items, it is omitted.
- Fetch-error suppression checks each dataset consumer. Errors stay visible for condition datasets and when consumer visibility is unresolved.
- Dashboards without a `filtersIncomplete` condition keep the legacy incomplete-filter row suppression and static `Please complete your selection to continue.` message.
- Dashboards with at least one `filtersIncomplete` condition suppress that static reset-filter message and let authored conditional rows/widgets handle the incomplete-filter state.
- A `filtersIncomplete` condition does not disable incomplete-filter suppression for ordinary data-backed rows/widgets; it only replaces the static message with authored conditional content.

Implementation lives in:

- [packages/dashboard/src/components/VisualizationRow.tsx](../packages/dashboard/src/components/VisualizationRow.tsx)

## Unresolved vs Empty

This distinction is central to the feature.

| State                                 | Meaning             | Render behavior    |
| ------------------------------------- | ------------------- | ------------------ |
| No `filteredData[conditionId]` entry  | Unresolved          | Hidden             |
| `filteredData[conditionId] = []`      | Resolved, empty     | `hasNoData` and `columnHasNoneOfValues` pass |
| `filteredData[conditionId] = [ ... ]` | Resolved, non-empty | `hasData` passes. Column value comparisons depend on the rows. |

Typical unresolved cases:

- the condition dataset has not loaded yet
- loading the condition dataset failed and a successful load has not replaced it
- an applicable shared filter is still at reset state
- a required condition setting is missing

This is why unresolved conditions must not be treated as a synonym for empty filtered results.

`filtersIncomplete` is the exception to the data-operator unresolved rule. It is resolved from dashboard filter state alone: it passes when any applicable visible shared filter is at reset state, and fails when applicable filters are complete or absent.

## Editor Model

The editor keeps condition authoring inline at the row or row-column location.

Key editor surfaces:

- [packages/dashboard/src/components/Row.tsx](../packages/dashboard/src/components/Row.tsx)
- [packages/dashboard/src/components/Widget/Widget.tsx](../packages/dashboard/src/components/Widget/Widget.tsx)
- [packages/dashboard/src/components/DashboardConditionModal.tsx](../packages/dashboard/src/components/DashboardConditionModal.tsx)

Important distinction:

- `Row.tsx` and `Widget.tsx` are builder/editor components.
- `VisualizationRow.tsx` is the runtime rendering component.

The editor uses the full dataset for both column value operators:

- dataset selection
- column selection
- distinct value selection

That is separate from runtime visibility, which uses precomputed filtered condition data.

Current editor behavior to preserve:

- row and widget condition controls are separate from data-configuration controls
- the condition control shows a dedicated icon instead of text-only `If`
- condition buttons render with an active visual state when a condition already exists
- saved row and component conditions also render editor-only clickable blue summary strips that open the same condition modal
- summary strips show the column and selected values for column comparisons, with a count after the first three values. The modal lists all selected values. Summaries for `hasData` and `hasNoData` show the condition dataset's display name.
- the active condition icon remains visible when a summary strip is shown
- the modal uses a `Condition Type` dropdown with `No condition` representing the absence of `dashboardCondition`
- the column value options are **Show when column has any of these values** and **Show when column has none of these values**. Switching between them keeps the selected dataset, column, values, and condition id.
- In a regular row with multiple columns, **Add to this column** opens one additional drop or paste slot below existing items. Open slots exist only in editor state. Switching to a one-column layout keeps any existing stack editable and hides the add control.
- Items can be moved between columns or reordered by dropping onto another item in their stack. Moves carry the condition. Pasting follows the dashboard's existing rules for cloning condition ids and shared-filter references.
- Setting or clearing a condition leaves the visualization in place.
- Layout changes to toggle or multi-visualization rows require at most one item per column.

## Supported Operators

### `hasData`

Passes when the filtered condition dataset contains at least one row.

### `hasNoData`

Passes when the filtered condition dataset resolves successfully and is empty.

### `columnHasAnyValue`

Passes when at least one filtered row contains a selected value.

### `columnHasNoneOfValues`

Passes when no filtered row contains a selected value. A resolved empty result passes.

Both column value operators compare cells as strings, so a dataset number like `2024` matches the selected value `'2024'`. Null and missing cells never match.

For example, stack a Map and an explanatory message in one column. Set the Map to show when the `status` column has any of `Yes`, and the message to show when it has none of `Yes`. When both conditions receive the same filtered data, one item appears once evaluation resolves. Both stay hidden while evaluation is unresolved. Each condition still inherits the shared-filter scope of its own target.

### `filtersIncomplete`

Passes when any visible shared filter applicable to the condition owner target is at reset state. It uses the same targeting rules as other dashboard conditions, including unscoped shared filters.

It ignores filters scoped only to unrelated rows or widgets. It is intended for authored "please select filters" content and does not match data/API loading states by itself.

## Contract Note

The saved operator values are now:

- `hasData`
- `hasNoData`
- `columnHasAnyValue`
- `columnHasNoneOfValues`
- `filtersIncomplete`

## V1 Exclusions

Dashboard conditions are intentionally unavailable for:

- toggle rows
- multi-viz rows

The shared helper `dashboardConditionsSupportedForRow(...)` exists to keep that rule consistent across:

- editor gating
- target discovery
- runtime evaluation

If a config somehow contains a dashboard condition on one of those unsupported row types, runtime ignores it in v1.

## Key Files

| File                                                                                                                                                                                                              | Role                                                                               |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| [packages/dashboard/src/helpers/dashboardColumnWidgets.ts](../packages/dashboard/src/helpers/dashboardColumnWidgets.ts) | Column editing helpers and shared saved-form normalization |
| [packages/dashboard/src/helpers/dashboardConditions.ts](../packages/dashboard/src/helpers/dashboardConditions.ts)                                                                                                 | Dashboard-condition ids and operator evaluation                                    |
| [packages/dashboard/src/helpers/dashboardFilterTargets.ts](../packages/dashboard/src/helpers/dashboardFilterTargets.ts)                                                                                           | Shared-filter target resolution for rows, visualizations, and condition owners     |
| [packages/dashboard/src/helpers/getFilteredData.ts](../packages/dashboard/src/helpers/getFilteredData.ts)                                                                                                         | Runtime filtered-data precompute, now including condition targets                  |
| [packages/dashboard/src/helpers/getUpdateConfig.ts](../packages/dashboard/src/helpers/getUpdateConfig.ts)                                                                                                         | Config-update precompute, also includes condition targets                          |
| [packages/dashboard/src/components/VisualizationRow.tsx](../packages/dashboard/src/components/VisualizationRow.tsx)                                                                                               | Runtime row/column visibility decisions                                            |
| [packages/dashboard/src/components/DashboardConditionModal.tsx](../packages/dashboard/src/components/DashboardConditionModal.tsx)                                                                                 | Inline condition authoring modal                                                   |
| [packages/dashboard/src/components/DashboardFilters/DashboardFiltersEditor/components/FilterEditor.tsx](../packages/dashboard/src/components/DashboardFilters/DashboardFiltersEditor/components/FilterEditor.tsx) | Shared-filter `usedBy` targeting UI for row and visualization targets              |

## Intentional Compatibility Decisions

These decisions were made to reduce risk to existing dashboards:

- The original dashboard-conditions work avoided broad changes to legacy row/viz shared-filter behavior.
- Row/viz filtered-data and config-precompute paths now intentionally share unscoped target semantics with dashboard conditions: missing `usedBy` and `usedBy: []` apply globally.
- Remaining legacy quirks outside those paths, including table and footnote filtering behavior, are out of scope for this fix rather than patterns to copy.
- Dashboard conditions were added alongside existing behavior rather than replacing every shared-filter code path.
- Condition-id shared-filter target maintenance is intentionally absent because condition ids are internal and unsupported in `sharedFilters[].usedBy`.
- Reducer-wide defensive condition-id normalization was intentionally avoided.
- A narrow id-normalization step still exists in `getUpdateConfig(...)`, after initial-load migrations normalize legacy row shape.

That last point follows the existing dashboard pattern reasonably well:

- ids are usually created at authoring time
- runtime derivation may still hydrate or repair ids when needed
- id repair keeps a small legacy-row guard because reducer/editor update paths can call `getUpdateConfig(...)` outside the initial-load migration flow

## Known Gotchas

### Remaining shared-filter semantics are scoped by path

Do not assume every shared-filter consumer should be “cleaned up” while touching dashboard conditions or row/viz filtered data.

Row/viz filtered-data and config-precompute paths now intentionally treat missing and empty `usedBy` as global. Other shared-filter consumers can still have older compatibility behavior, and changes there should be made as explicit, tested follow-ups.

### `renderIndex` vs original row index matters

When runtime rows are filtered before rendering, the original row index still needs to be preserved for row-level filtered-data lookups.

Use a separate render-position variable for things like `isLastRow`.

### Editor data and runtime data are intentionally different

If the editor is populating value options from the full dataset while runtime visibility uses filtered data, that is expected.

Do not “simplify” that distinction away unless you are intentionally changing authoring behavior.

## Testing Guidance

The most useful tests for this area are:

- condition precompute tests in `getFilteredData.test.ts`
- condition evaluation tests in `dashboardConditions.test.ts`
- `usedBy` UI option tests in `FilterEditor.test.tsx`
- runtime render tests in `CdcDashboardComponent.test.tsx`

When adding behavior, test these cases first:

- row condition true/false
- column condition true/false
- all passing items render in authored order
- unmatched and unresolved entries leave no gaps in a stack
- adding, moving, copying, reordering, and clearing conditions preserve the other items
- a single unconditional item uses a one-entry `widgets` array
- unresolved vs resolved-empty
- different condition dataset than visualization dataset
- sibling components with independent conditions
- inherited shared-filter scoping through row and visualization targets
- unsupported row types ignored consistently

## Future Refactor Ideas

These are reasonable future improvements, but they were intentionally left out of v1:

- multiple conditions per target
- compound logic (`AND` / `OR`)
- reusable condition definitions
- clearer separation between legacy row/viz filter matching and modern target matching
- moving more dataset-target relationship helpers into `dashboardFilterTargets.ts`

For now, prefer compatibility and explicitness over aggressive cleanup.
