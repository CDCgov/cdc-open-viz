import { describe, expect, it } from 'vitest'
import { getDashboardTabAnnouncement, getDashboardTabDescription } from './multiDashboardAccessibility'

describe('getDashboardTabAnnouncement', () => {
  it('announces the tab position and visualization type counts', () => {
    expect(
      getDashboardTabAnnouncement(
        {
          label: 'Respiratory Trends',
          visualizations: {
            chart1: { type: 'chart' },
            chart2: { type: 'chart' },
            map1: { type: 'map' },
            table1: { type: 'table' }
          }
        } as any,
        1,
        3
      )
    ).toBe('Tab 2 of 3. Respiratory Trends selected. Contains 4 visualizations: 2 charts, 1 map, 1 data table.')
  })

  it('announces an empty dashboard without a type breakdown', () => {
    expect(getDashboardTabAnnouncement({ label: 'Empty', visualizations: {} } as any, 0, 1)).toBe(
      'Tab 1 of 1. Empty selected. Contains no visualizations.'
    )
  })

  it('does not count dashboard filters as visualizations', () => {
    expect(
      getDashboardTabAnnouncement(
        {
          label: 'Filtered Trends',
          dashboard: { sharedFilters: [{ showDropdown: true }, { showDropdown: false }, { type: 'urlfilter' }] },
          visualizations: {
            filters: { type: 'dashboardFilters', sharedFilterIndexes: [0, 1, '2', 3] },
            chart: { type: 'chart' }
          }
        } as any,
        0,
        1
      )
    ).toBe('Tab 1 of 1. Filtered Trends selected. Contains 1 visualization: 1 chart. Includes 2 filters.')
  })

  it('provides a focus-time description without selection language', () => {
    expect(
      getDashboardTabDescription({
        label: 'Respiratory Trends',
        visualizations: { chart: { type: 'chart' } }
      } as any)
    ).toBe('Contains 1 visualization: 1 chart.')
  })

  it('announces filter-only dashboards without calling filters visualizations', () => {
    expect(
      getDashboardTabAnnouncement(
        {
          label: 'Filter Controls',
          dashboard: { sharedFilters: [{ showDropdown: true }] },
          visualizations: { filters: { type: 'dashboardFilters', sharedFilterIndexes: [0] } }
        } as any,
        0,
        1
      )
    ).toBe('Tab 1 of 1. Filter Controls selected. Contains no visualizations. Includes 1 filter.')
  })

  it('omits the filter count for a widget with no visible controls', () => {
    expect(
      getDashboardTabDescription({
        dashboard: { sharedFilters: [{ showDropdown: false }] },
        visualizations: {
          hidden: { type: 'dashboardFilters', sharedFilterIndexes: [0] },
          empty: { type: 'dashboardFilters', sharedFilterIndexes: [] }
        }
      } as any)
    ).toBe('Contains no visualizations.')
  })
})
