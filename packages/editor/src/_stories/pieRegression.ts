import { expect } from 'storybook/test'

const normalize = (value: string | null | undefined) => value?.replace(/\s+/g, ' ').trim() || ''

export const PIE_CSV = `Category,Value,Alternate
Alpha,40,2500.25
Beta,30,1000.5
Gamma,20,750.25
Delta,10,500`

export const expectedSegments = [
  { category: 'Alpha', percentage: '40%' },
  { category: 'Beta', percentage: '30%' },
  { category: 'Gamma', percentage: '20%' },
  { category: 'Delta', percentage: '10%' }
]

export const getPieSegments = (canvasElement: HTMLElement) =>
  Array.from(canvasElement.querySelectorAll<SVGGElement>('svg.animated-pie g[class*="slice-"]'))

export const getRenderedCategories = (canvasElement: HTMLElement) =>
  getPieSegments(canvasElement)
    .map(
      segment =>
        Array.from(segment.classList)
          .find(className => className.startsWith('slice-'))
          ?.slice(6) || ''
    )
    .filter(Boolean)

export const getDataTable = (canvasElement: HTMLElement) =>
  canvasElement.querySelector<HTMLTableElement>('.data-table-container table.data-table')

export const getDataTableRows = (canvasElement: HTMLElement) =>
  Array.from(getDataTable(canvasElement)?.querySelectorAll<HTMLElement>('tbody tr') || [])

const getPercentage = (value: string | null | undefined) => normalize(value).match(/\d+(?:\.\d+)?%/)?.[0] || ''

const toUniqueRecord = (entries: [string, string][], label: string) => {
  const keys = entries.map(([key]) => key)
  expect(new Set(keys).size, `${label} must not contain duplicate categories`).toBe(entries.length)
  return Object.fromEntries(entries)
}

export const getPieCategoryPercentages = (canvasElement: HTMLElement) =>
  toUniqueRecord(
    getPieSegments(canvasElement).map(segment => {
      const category = Array.from(segment.classList)
        .find(className => className.startsWith('slice-'))!
        .slice(6)
      return [category, getPercentage(segment.textContent)]
    }),
    'Rendered Pie'
  )

export const getTableCategoryPercentages = (canvasElement: HTMLElement) =>
  toUniqueRecord(
    getDataTableRows(canvasElement).map(row => {
      const category = expectedSegments.find(({ category }) => normalize(row.textContent).includes(category))?.category
      expect(category, `Expected a known category in data-table row: ${normalize(row.textContent)}`).toBeTruthy()
      return [category!, getPercentage(row.textContent)] as [string, string]
    }),
    'Rendered data table'
  )

export const getPieCategoryColors = (canvasElement: HTMLElement) =>
  toUniqueRecord(
    getPieSegments(canvasElement).map(segment => {
      const category = Array.from(segment.classList)
        .find(className => className.startsWith('slice-'))!
        .slice(6)
      const fill = segment.querySelector<SVGPathElement>('path')?.getAttribute('fill') || ''
      return [category, fill]
    }),
    'Rendered Pie colors'
  )

export const isPieVisible = (canvasElement: HTMLElement) => {
  const pie = canvasElement.querySelector<SVGSVGElement>('svg.animated-pie')
  if (!pie) return false
  const style = getComputedStyle(pie)
  return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0'
}
