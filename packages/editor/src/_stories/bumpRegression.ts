import { expect } from 'storybook/test'
import chartConfig from '../../../chart/src/data/initial-state'

export const BUMP_ROWS = [
  ['2024-01-01', '1', '2', '3', 'Opening'],
  ['2024-02-01', '2', '1', '3', 'Second'],
  ['2024-03-01', '3', '1', '2', 'Third'],
  ['2024-04-01', '2', '3', '1', 'Closing']
]

const EXPECTED_POINTS = BUMP_ROWS.flatMap(([date, alpha, beta, gamma]) => [
  { date, series: 'Alpha', rank: alpha },
  { date, series: 'Beta', rank: beta },
  { date, series: 'Gamma', rank: gamma }
])

export const BUMP_CSV = ['Date,Alpha,Beta,Gamma,Note', ...BUMP_ROWS.map(row => row.join(','))].join('\n')

const bumpData = BUMP_ROWS.map(([Date, Alpha, Beta, Gamma, Note]) => ({ Date, Alpha, Beta, Gamma, Note }))

export const bumpConfig = {
  ...chartConfig,
  title: 'Rank',
  visualizationType: 'Bump Chart',
  data: bumpData,
  formattedData: bumpData,
  dataDescription: { horizontal: false, series: true, singleRow: true },
  series: ['Alpha', 'Beta', 'Gamma'].map(dataKey => ({ dataKey, type: 'Bump Chart', axis: 'Left', tooltip: true })),
  tooltips: { ...chartConfig.tooltips, dateDisplayFormat: '%Y-%m-%d' },
  xAxis: {
    ...chartConfig.xAxis,
    type: 'date-time',
    dataKey: 'Date',
    dateParseFormat: '%Y-%m-%d',
    dateDisplayFormat: '%Y-%m-%d'
  }
}

export const linePaths = (root: HTMLElement) =>
  Array.from(root.querySelectorAll<SVGPathElement>('g.line-chart-group path.visx-linepath'))

export const bumpCircles = (root: HTMLElement) =>
  Array.from(root.querySelectorAll<SVGCircleElement>('circle[data-tooltip-id$="-bump"][data-tooltip-html]'))

export const assertBumpGeometry = (root: HTMLElement) => {
  const paths = linePaths(root)
  expect(paths).toHaveLength(3)
  paths.forEach(path => {
    expect(path.getAttribute('d')).toMatch(/^M.+L/)
    expect(path.getTotalLength()).toBeGreaterThan(0)
  })

  const circles = bumpCircles(root)
  expect(circles).toHaveLength(12)
  const matched = EXPECTED_POINTS.map(point => {
    const circle = circles.find(candidate => {
      const tooltip = candidate.dataset.tooltipHtml || ''
      return tooltip.includes(point.date) && tooltip.includes(`${point.series}: ${point.rank}`)
    })
    expect(circle, `Expected ${point.series} rank ${point.rank} on ${point.date}`).toBeTruthy()
    return { ...point, circle: circle! }
  })
  expect(new Set(matched.map(point => point.circle)).size).toBe(12)
  matched.forEach(({ rank, circle }) => {
    expect(circle).toHaveAttribute('r', '10')
    expect(circle.getAttribute('cx')).not.toBeNull()
    expect(circle.getAttribute('cy')).not.toBeNull()
    expect(Number.isFinite(Number(circle.getAttribute('cx')))).toBe(true)
    expect(Number.isFinite(Number(circle.getAttribute('cy')))).toBe(true)
    expect(circle.nextElementSibling?.tagName.toLowerCase()).toBe('text')
    expect(circle.nextElementSibling?.textContent?.trim()).toBe(rank)
  })
  for (const date of BUMP_ROWS.map(row => row[0])) {
    const rank1 = matched.find(point => point.date === date && point.rank === '1')!
    const rank3 = matched.find(point => point.date === date && point.rank === '3')!
    expect(Number(rank1.circle.getAttribute('cy'))).toBeLessThan(Number(rank3.circle.getAttribute('cy')))
  }
}
