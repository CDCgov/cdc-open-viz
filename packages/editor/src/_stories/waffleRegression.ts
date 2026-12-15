import { expect, waitFor } from 'storybook/test'

export const WAFFLE_CSV = `Region,Year,Participants,Report Date,Optional
North,2024,20,2026-01-15,Present
South,2024,15,2026-02-20,
North,2025,10,2026-03-01,Zero
West,2025,15,2026-04-10,`

export const metric = (root: HTMLElement) =>
  root.querySelector('.cove-waffle-chart__data--primary')?.textContent?.replace(/\s+/g, ' ').trim() || ''

export const waffleNodes = (root: HTMLElement) =>
  Array.from(root.querySelectorAll<SVGElement>('.cove-waffle-chart .cdc-waffle-chart__node'))

export const filledNodeCount = (root: HTMLElement) =>
  waffleNodes(root).filter(node => Number(node.getAttribute('fill-opacity')) === 1).length

export const expectMetricAndNodes = async (root: HTMLElement, expectedMetric: string, expectedFilled: number) => {
  await waitFor(() => {
    expect(metric(root)).toBe(expectedMetric)
    expect(filledNodeCount(root)).toBe(expectedFilled)
  })
}
