import { describe, expect, it } from 'vitest'
import update_4_27_1 from '../4.27.1'
import { coveUpdateWorker } from '../../coveUpdateWorker'

const chart = () => ({ type: 'chart', smallMultiples: { mode: 'by-column', tileTitles: { CA: 'California' } } })

describe('4.27.1 small multiple title template', () => {
  it('backfills without changing legacy overrides or input and is idempotent', () => {
    const config = chart()
    const original = structuredClone(config)
    const result = update_4_27_1(config)
    expect(result.smallMultiples).toEqual({ ...original.smallMultiples, titleTemplate: '{{tileTitle}}' })
    expect(config).toEqual(original)
    expect(update_4_27_1(result)).toEqual(result)
  })
  it.each(['', '   ', '<b>{{tileTitle}}</b>', null])('preserves explicit template %j', titleTemplate => {
    const config = { ...chart(), smallMultiples: { titleTemplate } }
    expect(update_4_27_1(config).smallMultiples.titleTemplate).toBe(titleTemplate)
  })
  it('limits backfill to existing chart settings, including dashboard children', () => {
    const config = {
      type: 'dashboard',
      visualizations: {
        chart: chart(),
        map: { type: 'map', smallMultiples: { mode: 'by-column' } },
        plain: { type: 'chart' },
        malformed: { type: 'chart', smallMultiples: null },
        nested: { type: 'dashboard', visualizations: { chart: chart() } }
      }
    }
    const result = update_4_27_1(config)
    expect(result.visualizations.chart.smallMultiples.titleTemplate).toBe('{{tileTitle}}')
    expect(result.visualizations.nested.visualizations.chart.smallMultiples.titleTemplate).toBe('{{tileTitle}}')
    expect(result.visualizations.map).toEqual(config.visualizations.map)
    expect(result.visualizations.plain).toEqual(config.visualizations.plain)
    expect(result.visualizations.malformed).toEqual(config.visualizations.malformed)
  })
  it('runs after 4.26.11 and respects multi-dashboard child eligibility', () => {
    const dashboard = (version?: string) => ({
      type: 'dashboard',
      version,
      rows: [],
      dashboard: {},
      visualizations: { chart: chart() }
    })
    const config = { ...dashboard('4.26.11'), multiDashboards: [dashboard(), dashboard('4.27.1')] }
    const result = coveUpdateWorker(config)
    expect(result.visualizations.chart.smallMultiples.titleTemplate).toBe('{{tileTitle}}')
    expect(result.multiDashboards[0].visualizations.chart.smallMultiples.titleTemplate).toBe('{{tileTitle}}')
    expect(result.multiDashboards[1].visualizations.chart.smallMultiples.titleTemplate).toBeUndefined()
  })
})

describe('4.27.1 dashboard columns', () => {
  const condition = { id: 'existing-condition', datasetKey: 'source', operator: 'hasData' }

  it('converts both old column forms and keeps condition ids, width, and order', () => {
    const config = {
      type: 'dashboard',
      rows: [
        {
          columns: [
            { width: 6, widget: 'single', conditionalWidgets: [{ widget: '' }], toggleName: 'Single' },
            {
              width: 6,
              conditionalWidgets: [
                { widget: 'conditional', dashboardCondition: condition },
                { widget: '' },
                { widget: 'always' }
              ]
            }
          ]
        },
        { columns: [{ width: 12 }] }
      ],
      dashboard: { sharedFilters: [{ usedBy: ['single', 'conditional', 'always', 0] }] }
    }

    const result = update_4_27_1(config)
    expect(result.rows[0].columns).toEqual([
      { width: 6, widgets: [{ widget: 'single' }], toggleName: 'Single' },
      { width: 6, widgets: [{ widget: 'conditional', dashboardCondition: condition }, { widget: 'always' }] }
    ])
    expect(result.rows[1].columns).toEqual([{ width: 12 }])
    expect(result.dashboard.sharedFilters).toEqual(config.dashboard.sharedFilters)
    expect(config.rows[0].columns[0].widget).toBe('single')
    expect(update_4_27_1(result).rows).toEqual(result.rows)
  })

  it('keeps an existing widgets array when old fields are present', () => {
    const config = {
      type: 'dashboard',
      rows: [
        {
          columns: [
            {
              width: 12,
              widget: 'old',
              conditionalWidgets: [{ widget: 'old-stack' }],
              widgets: [{ widget: 'current' }]
            }
          ]
        }
      ]
    }

    expect(update_4_27_1(config).rows[0].columns[0]).toEqual({ width: 12, widgets: [{ widget: 'current' }] })
  })

  it('converts old columns on a saved dashboard tab through the migration worker', () => {
    const config = {
      type: 'dashboard',
      version: '4.26.11',
      multiDashboards: [
        {
          label: 'First',
          dashboard: { sharedFilters: [] },
          rows: [{ columns: [{ width: 12, widget: 'chart' }] }],
          visualizations: { chart: chart() }
        }
      ]
    }

    const result = coveUpdateWorker(config)
    expect(result.multiDashboards[0].rows[0].columns[0]).toEqual({ width: 12, widgets: [{ widget: 'chart' }] })
    expect(result).not.toHaveProperty('rows')
  })
})
