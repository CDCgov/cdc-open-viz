import { AnyVisualization } from '@cdc/core/types/Visualization'
import { MultiDashboard } from '../../types/MultiDashboard'

const typeLabels: Record<string, { singular: string; plural: string }> = {
  chart: { singular: 'chart', plural: 'charts' },
  map: { singular: 'map', plural: 'maps' },
  'data-bite': { singular: 'data bite', plural: 'data bites' },
  'waffle-chart': { singular: 'waffle chart', plural: 'waffle charts' },
  'markup-include': { singular: 'text section', plural: 'text sections' },
  table: { singular: 'data table', plural: 'data tables' },
  navigation: { singular: 'navigation item', plural: 'navigation items' },
  dashboardFilters: { singular: 'filter', plural: 'filters' },
  other: { singular: 'other element', plural: 'other elements' }
}

const formatCount = (count: number, labels: { singular: string; plural: string }) =>
  `${count} ${count === 1 ? labels.singular : labels.plural}`

export const getDashboardTabAnnouncement = (dashboard: MultiDashboard, index: number, total: number) => {
  return `Tab ${index + 1} of ${total}. ${dashboard.label} selected. ${getDashboardTabDescription(dashboard)}`
}

export const getDashboardTabDescription = (dashboard: MultiDashboard) => {
  const visualizations = Object.values(dashboard.visualizations || {}) as AnyVisualization[]
  const dashboardFilterCount = visualizations.filter(visualization => visualization.type === 'dashboardFilters').length
  const actualVisualizations = visualizations.filter(visualization => visualization.type !== 'dashboardFilters')
  const counts = actualVisualizations.reduce<Record<string, number>>((acc, visualization) => {
    acc[visualization.type] = (acc[visualization.type] || 0) + 1
    return acc
  }, {})
  const countText = Object.entries(counts)
    .map(([type, count]) => formatCount(count, typeLabels[type] || typeLabels.other))
    .join(', ')
  const visualizationSummary = actualVisualizations.length
    ? `Contains ${formatCount(actualVisualizations.length, {
        singular: 'visualization',
        plural: 'visualizations'
      })}: ${countText}.`
    : 'Contains no visualizations.'
  const filterSummary = dashboardFilterCount
    ? ` Includes ${formatCount(dashboardFilterCount, { singular: 'filter', plural: 'filters' })}.`
    : ''

  return `${visualizationSummary}${filterSummary}`
}

export const getDashboardTabDescriptionId = (index: number) => `multi-dashboard-tab-description-${index}`

export const DashboardTabDescription = ({ dashboard, index }) => (
  <span id={getDashboardTabDescriptionId(index)} className='cdcdataviz-sr-only'>
    {getDashboardTabDescription(dashboard)}
  </span>
)

export const DashboardTabAnnouncement = ({ dashboard, index, total }) => (
  <span className='cdcdataviz-sr-only' role='status' aria-live='polite' aria-atomic='true'>
    {getDashboardTabAnnouncement(dashboard, index, total)}
  </span>
)
