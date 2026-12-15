import type { Meta, StoryObj } from '@storybook/react-vite'

type CaseLink = [label: string, destination: string]

const reviewRoutes: { name: string; packageCases: CaseLink[]; sharedCases?: CaseLink[] }[] = [
  {
    name: 'Chart',
    packageCases: [
      ['Multi-series bar editor', 'chart-bar-chart--bar-001'],
      ['Line chart editor', 'chart-line-chart--line-001']
    ],
    sharedCases: [
      ['Ordered area chart filters', 'shared-filters-chart--area-002'],
      ['Standard chart legend', 'shared-legend-chart--standard-legend-section'],
      ['Chart data table controls', 'shared-data-table-chart--chart-table-controls'],
      ['Bump chart title variables', 'shared-markup-variables-chart--bump-title'],
      ['Required chart data series', 'shared-required-fields-chart--completes-data-series']
    ]
  },
  {
    name: 'Map',
    packageCases: [
      ['MAP-001 — U.S. state map editor', 'map-scripts--map-001'],
      ['MAP-002 — US Regional Map Regression', 'map-scripts--map-002'],
      ['MAP-003 — World numeric map editor', 'map-scripts--map-003'],
      ['MAP-003 — Selected World Countries Zoom', 'components-templates-map-zoom--selected-world-countries'],
      ['MAP-004 — U.S. county numeric drilldown', 'map--county-numeric-drilldown'],
      ['MAP-005 — U.S. geocode map and save/reopen', 'map-scripts--map-005'],
      ['MAP-006 — Single-state map', 'map-scripts--map-006'],
      ['MAP-006 — Alaska Census Year Filter', 'map-county-geography--alaska-census-year-filter'],
      ['MAP-007 — Multi-state map', 'map-scripts--map-007'],
      ['MAP-007 — Multi State City Markers', 'map-city-markers--multi-state-city-markers'],
      ['MAP-008 — U.S. categorical map', 'map-scripts--map-008']
    ],
    sharedCases: [
      ['MAP-002 — Map Text Placement', 'shared-general-text--map-text'],
      ['MAP-002 — Regional Legend Markup', 'shared-legend-map--regional-legend-markup'],
      ['MAP-002 — Numeric Column Sorting', 'shared-data-table-map--numeric-column-sorting'],
      ['MAP-003 — World Legend Markup', 'shared-legend-map--world-legend-markup'],
      ['MAP-003 — Filter Styles and Nested Selection', 'map-scripts-filters--filters-section-tests'],
      ['U.S. state filters', 'map-scripts-filters--us-state-filters'],
      ['County filters', 'map-scripts-filters--county-filters'],
      ['Geocode filters', 'map-scripts-filters--geocode-filters'],
      ['World map filters', 'map-scripts-filters--world-filters'],
      ['Map legend controls', 'shared-legend-map--legend-section-tests'],
      ['Map data table controls', 'shared-data-table-map--data-table-section-tests'],
      ['Required fields when switching map types', 'shared-required-fields-map--switches-required-fields-with-map-type']
    ]
  },
  {
    name: 'Data Bite',
    packageCases: [['Data Bite editor', 'data-bite-editor--db-001']],
    sharedCases: [
      ['Data point filter', 'shared-filters-data-bite--data-bite-data-point-filter'],
      ['Data Bite text fields', 'shared-general-text--data-bite-text'],
      ['Data Bite message variables', 'shared-markup-variables-data-bite--data-bite-message'],
      ['Data Bite title in Advanced Editor', 'shared-advanced-editor-data-bite--data-bite-title']
    ]
  },
  {
    name: 'Waffle Chart and Gauge',
    packageCases: [
      ['Waffle Chart editor', 'waffle-chart-waffle--waffle-001'],
      ['Gauge editor', 'waffle-chart-gauge--gauge-001']
    ],
    sharedCases: [
      ['Combined Waffle filters', 'shared-filters-waffle-chart--waffle-filter-combination'],
      ['Gauge data point filter', 'shared-filters-waffle-chart--gauge-data-point-filter'],
      ['Waffle message variables', 'shared-markup-variables-waffle-chart--waffle-message'],
      ['Gauge message variables', 'shared-markup-variables-waffle-chart--gauge-message']
    ]
  },
  {
    name: 'Vega Importer (Misc)',
    packageCases: [
      ['Import a Vega bar chart', 'misc-vega-importer--bars-tests'],
      ['Handle a spec without data', 'misc-vega-importer--no-data-error-tests']
    ]
  }
]

const dataImportCases: CaseLink[] = [
  ['Multi-series CSV', 'shared-data-import--upload-multi-series-csv'],
  ['Horizontal CSV', 'shared-data-import--upload-horizontal-csv'],
  ['Multi-row CSV', 'shared-data-import--upload-multi-row-csv'],
  ['Single-series map sample', 'shared-data-import--use-single-series-map-sample'],
  ['Sankey import and Configure', 'shared-data-import--configure-sankey-without-data-designer']
]

const inProgressCases: CaseLink[] = [
  ['Gallery example – Area Chart with annotations', 'in-progress-gallery-charts--area-chart-with-annotations'],
  ['Pages example – State Specific Dashboard', 'in-progress-pages-art--state-specific-dashboard']
]

const CaseLinks = ({ cases }: { cases: CaseLink[] }) => (
  <ul>
    {cases.map(([label, destination]) => (
      <li key={destination}>
        <a
          href={`./?path=/story/${
            destination.startsWith('components-') ? destination : `regression-tests-${destination}`
          }`}
          target='_top'
        >
          {label}
        </a>
      </li>
    ))}
  </ul>
)

const RegressionReviewGuide = () => (
  <main style={{ maxWidth: '48rem', margin: '0 auto', padding: '2rem', lineHeight: 1.6 }}>
    <h1>Regression Tests · Start Here</h1>
    <p>
      Start with the package affected by the change, then check the relevant shared behavior. These routes give you a
      quick starting point. Use the sidebar to find additional variants and cases for the change you are reviewing.
    </p>
    <p>
      Editor stories may open at Configure with data already loaded. For stories that run actions automatically, open
      the Interactions panel to follow each step and see where a check failed.
    </p>
    <p>
      For stories with labeled steps, choose <strong>Slower</strong> from the <strong>QA playback</strong> toolbar menu,
      then click <strong>Rerun</strong> in the Interactions panel.
    </p>

    {reviewRoutes.map(({ name, packageCases, sharedCases }) => (
      <section key={name}>
        <h2>{name}</h2>
        <CaseLinks cases={packageCases} />
        {sharedCases && (
          <>
            <h3>Shared checks</h3>
            <CaseLinks cases={sharedCases} />
          </>
        )}
      </section>
    ))}

    <section>
      <h2>Shared data import</h2>
      <p>Use these cases when a change affects loading data, previewing rows, or moving from import to Configure.</p>
      <CaseLinks cases={dataImportCases} />
    </section>

    <section>
      <h2>Optional release checks</h2>
      <p>
        Look under <strong>_In Progress</strong> for Gallery fixtures and Pages. Check that the visualization renders
        and inspect the changed behavior. Some examples load live data and may be affected by network availability.
      </p>
      <CaseLinks cases={inProgressCases} />
    </section>
  </main>
)

const meta = {
  title: 'Regression Tests',
  component: RegressionReviewGuide,
  parameters: { layout: 'fullscreen' }
} satisfies Meta<typeof RegressionReviewGuide>

export default meta
type Story = StoryObj<typeof meta>

export const StartHere: Story = {}
