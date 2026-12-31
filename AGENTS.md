# Super Intelligence (SI) Agent Instructions

This file helps Super Intelligence (SI) coding assistants understand how to work with this repository. Use it as an index to these sections:

- [Testing Commands](#testing-commands): Required testing strategy plus targeted/quick/full test commands.
- [Test Discovery & Storybook MCP](#test-discovery--storybook-mcp): How SI tools locate tests, story files, and the shared test helpers.
- [Branch Comparison](#branch-comparison): Default base branch for feature diffs.
- [Context Documents](#context-documents): Deep guidance for specific systems and workflows.
- [Configuration Changes](#configuration-changes): Required guidance for changing configuration fields and behavior.
- [Config Documentation Maintenance](#config-documentation-maintenance): Rules for keeping package `CONFIG.md` files and shared config docs up to date.

## Branch Comparison

Feature branches usually branch from `dev`; compare against `dev` by default when determining what a feature contains.

## Testing Commands

Use repo-local script commands for consistency (`yarn ...`) and avoid relying on a globally installed `lerna`.

### Required Test Strategy

- Default to targeted tests for the files/components you changed.
- If changes span many areas, run quick suites.
- Do not run full suites unless the user explicitly asks for them.

### Targeted Tests (Default)

For unit targeting, copy this root command shape exactly; both `--` separators are required.

- Unit tests for one package/file:
  - Use package-relative test file paths after `--scope`, not repository-root paths.
  - `yarn test-unit:quick -- --scope @cdc/<package-name> -- src/.../<file>.test.<js|jsx|ts|tsx>`
  - Example: `yarn test-unit:quick -- --scope @cdc/dashboard -- src/test/CdcDashboardComponent.test.tsx`
- Storybook tests for one story file:
  - `yarn test-storybook:quick packages/.../_stories/<file>.stories.<js|jsx|ts|tsx>`
  - Example: `yarn test-storybook:quick packages/chart/src/_stories/ChartEditor.stories.tsx`

### Quick Suites (For Broad Changes)

- Unit quick mode (bypasses standalone build checks by setting `COVE_QUICK_TESTS=1`):
  - `yarn test-unit:quick`
- Storybook quick mode (sets `COVE_QUICK_TESTS=1` and excludes files matching `*.smoke.stories.<js|jsx|ts|tsx>`):
  - `yarn test-storybook:quick`

### Full Suites (Opt-In Only)

Run full suites only when the user explicitly requests them:

- `yarn test-unit`
- `yarn test-storybook`

## Test Discovery & Storybook MCP

The repo is set up so SI tools can discover and run tests without being prompted for file locations or commands.

### Story & test file locations

- Story tests (Storybook `play` functions):
  - `_stories/**/*.stories.@(js|jsx|ts|tsx)`
  - `packages/**/_stories/*.stories.@(js|jsx|ts|tsx)`
- MDX Storybook docs pages:
  - `_stories/**/*.stories.mdx`
  - `packages/**/_stories/*.stories.mdx`
  - These are typically docs-only stories and usually do not contain `play` tests.
- `*.smoke.stories.*` are excluded in quick mode (`COVE_QUICK_TESTS=1`).
- Unit tests: `packages/**/src/**/*.{test,spec}.{js,ts,jsx,tsx}`.
- Test wiring: `vitest.config.ts` and `vitest.setup.ts`.
- `vitest.setup.ts` pre-warms lazy modules to avoid dynamic-import failures in sharded tests.

### Shared test helpers

Story tests should use shared primitives from `@cdc/core/helpers/testing` (`packages/core/helpers/testing.ts`) such as `assertVisualizationRendered`, `performAndAssert`, `waitForEditor`, and `openAccordion`. Prefer these over ad-hoc polling. See `docs/TESTING_BEST_PRACTICES.md`.

### VS Code integrations

- **Tasks** (`.vscode/tasks.json`): `Storybook: Start`, `Test: Storybook (quick)`, `Test: Storybook (target file)`, `Test: Storybook (full)`, `Test: Unit (quick)`, `Test: Unit (full)`. Prefer tasks for execution instead of parsing `package.json`.
- **MCP servers** (workspace-root `.mcp.json`): Storybook MCP (`http://localhost:6006/mcp`) and optional Playwright MCP (`stdio`). This is the native Copilot workspace configuration; do not use the deprecated `.vscode/mcp.json` format for Copilot.

### Using the Storybook MCP server

The Storybook MCP server is reachable only while Storybook is running. Run `Storybook: Start` (or `yarn storybook`) first, then use `http://localhost:6006/mcp` to enumerate and inspect stories.

### Using the Playwright MCP server

Playwright MCP is optional and useful for browser-driven debugging/verification from chat. Skip it for code-only changes or routine test execution.

The Playwright MCP package in `.mcp.json` is pinned for reproducibility and uses `npx -y` to avoid an interactive install prompt. Check for updates with `npm view @playwright/mcp version` (or the `MCP: Check Playwright Latest` task). When adopting a newer stable release, update the pin in `.mcp.json` in the same change.

## Context Documents

Before working on a specific area, read the relevant context document from the `docs/` directory:

| Document                                                    | When to Use                                                                                                                                                                                                                                               |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/PROJECT_OVERVIEW.md`                                  | Getting oriented in COVE. Covers the monorepo, local development, testing, and contributor workflows.                                                                                                                                                     |
| `docs/SI_ADOPTION.md`                                       | Updating or reviewing the repo's Super Intelligence (SI) usage notes, adoption goals, or guidance about where SI-assisted workflows are being used.                                                                                                       |
| `docs/BUBBLE_LAYERS.md`                                     | Working on map bubble layer behavior, bubble layer config, bubble legends, bubble editor UI, or the `4.26.7` bubble layer migration.                                                                                                                      |
| `docs/DOT_DENSITY_MAPS.md`                                  | Working on county dot density authoring, saved settings, deterministic sampling, disease series, or the native Canvas layer integration.                                                                                                                  |
| `docs/MAP_OVER_TIME.md`                                     | Working on choropleth time playback, including the supported maps, input data shape, filtering, and validation.                                                                                                                                           |
| `docs/FILTERED_TEXT_DEPRECATION.md`                         | Working on the `filtered-text` deprecation. Phase 1 was implemented in `4.26.5`; Phase 2 has been implemented for `4.26.8`. Covers the two-phase rollout, migration contract, and cleanup/removal expectations.                                           |
| `docs/TESTING_BEST_PRACTICES.md`                            | Writing or reviewing editor interaction tests. Covers the `performAndAssert` pattern, testing helpers, and common pitfalls to avoid.                                                                                                                      |
| `docs/qa/regression-templates/QA_REGRESSION_TEST_PROMPT.md` | Converting a UI-focused script from `docs/qa/regression-scripts/` into a durable Storybook `play` test grouped under `Regression Tests`, with Storybook and Playwright-assisted exploration. Use with the neighboring `QA_REGRESSION_SCRIPT_TEMPLATE.md`. |
| `docs/DATA_IMPORT_DESCRIBE_DATA.md`                         | Working on Describe Data in Data Import, including data orientation, column assignments, and how visualizations consume the transformed data.                                                                                                             |
| `docs/COLUMN_REMAP_SYSTEM.md`                               | Working on Data Import column-remapping behavior, schema comparison, replacement-data workflows, recursive config updates, conflict handling, or raw/transformed column changes.                                                                          |
| `docs/CONFIG_DOCUMENTATION_GUIDE.md`                        | Maintaining or creating package `CONFIG.md` files. Covers maintenance triggers, ownership rules, README example workflow, shared `@cdc/core` references, and new-package setup.                                                                           |
| `docs/CONFIG_FIELD_GUIDE.md`                                | Read before adding configuration fields or changing defaults, allowed values, or legacy behavior. Covers explicit values, creation defaults, migrations, input handling, editor persistence, and testing.                                                 |
| `docs/CSS_REFACTOR.md`                                      | Working on the core style architecture, SCSS/CSS file ownership, wrapper class migrations, colocated component styles, or legacy style cleanup.                                                                                                           |
| `docs/DASHBOARD_BUG_FIXES.md`                               | Investigating previously fixed dashboard/core stability bugs, including multi-dashboard migrations, dataset loading, API filter loading, row errors, shared filters, and stale dashboard state.                                                           |
| `docs/DASHBOARD_CONDITIONS.md`                              | Working on dashboard-condition visibility logic. Covers condition config, target scoping, precomputed condition data, unresolved-vs-empty behavior, and v1 exclusions.                                                                                    |
| `docs/DASHBOARD_FILTERS_FLOW.md`                            | Working on dashboard filtering, data flow, or filter-related bugs. Contains flow diagrams, data transformation pipelines, and refactoring notes.                                                                                                          |
| `docs/DASHBOARD_STICKY_FILTERS.md`                          | Working on sticky dashboard filters, docked layout and tooltip layering, CDC template header offsets, or scroll behavior after filter changes.                                                                                                            |
| `docs/PACKAGE_DEPENDENCIES.md`                              | Adding imports between packages or understanding the monorepo architecture. Explains the allowed dependency hierarchy (core → visualizations → orchestrators).                                                                                            |
| `docs/MIGRATION_SYSTEM.md`                                  | Working on shared config migrations, version ordering, suffixed follow-up migrations, or malformed saved-version fallback behavior. Explains the `coveUpdateWorker` flow and migration rules.                                                             |
| `docs/MODERNIZATION_SYSTEM.md`                              | Working on modernization recipes, applicability, editor entry actions, selectable review, dashboard aggregation, runtime previews, or deciding between modernization and config migration.                                                                |
| `docs/PALETTE_MIGRATION.md`                                 | Working with color palettes or the palette selection system. Covers the v1 → v2 migration, helper functions, and configuration structure.                                                                                                                 |
| `docs/CHART_ANNOTATION_LAYOUT.md`                           | Working on chart annotation placement, responsive label sizing, label dragging, connector endpoints, or event-line label behavior.                                                                                                                        |
| `docs/CHART_Y_AXIS_DOMAIN.md`                               | Working on chart Y-axis domain behavior, filter-domain source data, automatic max rounding, min/max bounds, brush Y-domain behavior, smallest-axis floors, padding, inline labels, top Y-axis titles, or editor domain controls.                          |
| `docs/HEATMAP_EDITOR_FLOW.md`                               | Working on HeatMap authoring, runtime validation, series-driven data shape, editor panels, axis behavior, tooltip behavior, or HeatMap fixtures/tests.                                                                                                    |
| `docs/COVE_EVENTS.md`                                       | Adding analytics events or working with the metrics system. Documents the event format, available event types, and usage patterns.                                                                                                                        |
| `docs/PR_CHANGES_AGAINST_DEV.md`                            | Reviewing the current branch's changes against `dev`, especially wrapper class-name changes and downstream custom CSS/JS targeting impacts.                                                                                                               |
| `docs/PRODUCTION_BUNDLE_ANALYSIS.md`                        | Investigating production bundle size or how COVE assets reach CDC pages. Covers the Vite and TemplatePackage build path and records measurements from the October 2026 investigation.                                                                     |
| `docs/PUBLIC_DOCUMENTATION_WORKFLOW.md`                     | Drafting public COVE documentation for editor-facing authoring changes and choosing the right live documentation page to update.                                                                                                                          |
| `docs/VISUALIZATION_WRAPPERS.md`                            | Working on visualization wrapper structure, shell layout, or wrapper consistency. Covers `VisualizationContainer`, `VisualizationContent`, compatibility modes, and guardrails.                                                                           |
| `docs/BUTTON_SYSTEM.md`                                     | Working on shared buttons, legacy `.btn` migration, or button styling consistency. Covers the `Button` prop API, migration rules, compatibility aliases, and current exceptions.                                                                          |

Read `docs/MIGRATION_SYSTEM.md` before editing any shared migration in `packages/core/helpers/ver` or the migration list in `packages/core/helpers/coveUpdateWorker.ts`.

For [migration tests](./docs/MIGRATION_SYSTEM.md#testing-guidance), avoid both direct assertions on the worker's version stamp and whole-config comparisons between its output and a saved config or single migration result. Assert the relevant fields and test individual migrations in isolation.

### Creating New Context Documents

When you complete work on a substantial feature or complex system, **prompt the user** to consider creating a new context document if:

- The feature involves non-obvious data flow or state management
- There are important patterns or conventions that future developers should follow
- The implementation has gotchas, edge cases, or decisions that aren't self-evident from the code
- Multiple files or packages interact in ways that would take time to rediscover

Suggest a document name and brief outline. Context documents are not user documentation—they're notes for human developers or SI coding assistants who will work on this area again.

## Configuration Changes

Before adding, moving, or replacing configuration fields, or changing defaults, allowed values, or legacy behavior, read [docs/CONFIG_FIELD_GUIDE.md](./docs/CONFIG_FIELD_GUIDE.md).

## Config Documentation Maintenance

When a change affects consumer-facing configuration, you must review the relevant config documentation as part of the same change.

For full guidance, see [docs/CONFIG_DOCUMENTATION_GUIDE.md](./docs/CONFIG_DOCUMENTATION_GUIDE.md).

This applies when you change:

- authorable config fields,
- package defaults or initial state,
- supported enum values,
- migrations or legacy-config handling,
- editor-exported config that consumers are likely to encounter,
- runtime behavior that changes how a documented field is interpreted.
