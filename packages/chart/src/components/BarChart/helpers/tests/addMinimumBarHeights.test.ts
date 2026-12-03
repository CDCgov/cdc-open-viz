import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { BarStack } from '@visx/shape'
import type { BarStack as BarStackGeometry } from '@visx/shape/lib/types'
import { scaleBand, scaleLinear } from '@visx/scale'
import { addMinimumBarHeights } from '..'

const createSegment = ({ key, height, y, value }: { key: string; height: number; y: number; value: unknown }) => ({
  key,
  height,
  y,
  bar: {
    data: {
      [key]: value
    }
  }
})

const createStacks = (heights: number[], values: unknown[] = heights, baseline = 100) => {
  let bottom = baseline
  return heights.map((height, index) => {
    const key = `Series ${index}`
    const y = bottom - height
    bottom = y
    return { bars: [createSegment({ key, height, y, value: values[index] })] }
  })
}

const createRenderedStacks = (keys: string[], values: Record<string, number | string>) => {
  let barStacks: BarStackGeometry<Record<string, number | string>, string>[] = []
  renderToStaticMarkup(
    createElement(BarStack<Record<string, number | string>, string>, {
      data: [{ category: 'Example', ...values }],
      keys,
      x: datum => datum.category,
      xScale: scaleBand({ domain: ['Example'], range: [0, 10] }),
      yScale: scaleLinear({ domain: [0, 100], range: [100, 0] }),
      color: () => '#000',
      children: stacks => {
        barStacks = stacks
        return null
      }
    })
  )
  return barStacks
}

describe('addMinimumBarHeights', () => {
  describe.each([
    { position: 'before', keys: ['Missing', 'Confirmed', 'Probable'] },
    { position: 'between', keys: ['Confirmed', 'Missing', 'Probable'] },
    { position: 'after', keys: ['Confirmed', 'Probable', 'Missing'] }
  ])('with a missing series $position valid segments', ({ keys }) => {
    it('enlarges only the real tiny stack while preserving its proportions and baseline', () => {
      const barStacks = createRenderedStacks(keys, { Confirmed: 0.8, Probable: 0.2 })
      const missing = barStacks[keys.indexOf('Missing')].bars[0]
      const originalMissing = structuredClone(missing)
      // VisX gives an omitted value finite, positive geometry rather than zero height.
      expect(missing.height).toBeGreaterThan(3)

      addMinimumBarHeights(barStacks)

      const confirmed = barStacks[keys.indexOf('Confirmed')].bars[0]
      const probable = barStacks[keys.indexOf('Probable')].bars[0]
      expect(confirmed.height).toBeCloseTo(2.4)
      expect(probable.height).toBeCloseTo(0.6)
      expect(confirmed.y + confirmed.height).toBeCloseTo(100)
      expect(probable.y + probable.height).toBeCloseTo(confirmed.y)
      expect(probable.y).toBeCloseTo(97)
      expect(missing).toEqual(originalMissing)
    })

    it('borrows only from real donors while preserving the stack boundaries', () => {
      const barStacks = createRenderedStacks(keys, { Confirmed: 60, Probable: 0.5 })
      const missing = barStacks[keys.indexOf('Missing')].bars[0]
      const originalMissing = structuredClone(missing)

      addMinimumBarHeights(barStacks)

      const confirmed = barStacks[keys.indexOf('Confirmed')].bars[0]
      const probable = barStacks[keys.indexOf('Probable')].bars[0]
      expect(confirmed.height).toBeCloseTo(57.5)
      expect(probable.height).toBeCloseTo(3)
      expect(confirmed.y + confirmed.height).toBeCloseTo(100)
      expect(probable.y + probable.height).toBeCloseTo(confirmed.y)
      expect(probable.y).toBeCloseTo(39.5)
      expect(missing).toEqual(originalMissing)
    })
  })

  it('anchors an isolated tiny confirmed segment when probable cases are omitted', () => {
    const barStacks = createRenderedStacks(['Probable', 'Confirmed'], { Confirmed: 0.5 })

    addMinimumBarHeights(barStacks)

    expect(barStacks[1].bars[0].height).toBeCloseTo(3)
    expect(barStacks[1].bars[0].y).toBeCloseTo(97)
  })

  it.each([0, '0'])('keeps a rendered zero (%s) invisible alongside a tiny segment', value => {
    const barStacks = createRenderedStacks(['Zero', 'Confirmed'], { Zero: value, Confirmed: 0.5 })
    const originalZero = structuredClone(barStacks[0].bars[0])

    addMinimumBarHeights(barStacks)

    expect(barStacks[0].bars[0]).toEqual(originalZero)
    expect(barStacks[1].bars[0].height).toBeCloseTo(3)
    expect(barStacks[1].bars[0].y).toBeCloseTo(97)
  })

  it('enlarges an entire tiny stack to three pixels with the measles example proportions', () => {
    const barStacks = createStacks([0.8, 0.2], ['80', '20'])

    addMinimumBarHeights(barStacks)

    const [confirmed, probable] = barStacks.map(stack => stack.bars[0])
    expect(confirmed.height).toBeCloseTo(2.4)
    expect(probable.height).toBeCloseTo(0.6)
    expect(confirmed.height + probable.height).toBeCloseTo(3)
    expect(confirmed.height / probable.height).toBeCloseTo(4)
    expect(confirmed.y + confirmed.height).toBeCloseTo(100)
    expect(probable.y + probable.height).toBeCloseTo(confirmed.y)
    expect(probable.y).toBeCloseTo(97)
  })

  it.each([[3], [4], [4.8, 1.2], [2.4, 0.6], [2, 2], [3.1, 0.1, 0.1], [10, 20]])(
    'preserves the original geometry when borrowing does not qualify (%j)',
    (...heights) => {
      const barStacks = createStacks(heights)
      const original = structuredClone(barStacks)

      addMinimumBarHeights(barStacks)

      expect(barStacks).toEqual(original)
    }
  )

  it('enlarges a stack just below three pixels proportionally', () => {
    const barStacks = createStacks([2.3992, 0.5998])

    addMinimumBarHeights(barStacks)

    expect(barStacks[0].bars[0].height).toBeCloseTo(2.4)
    expect(barStacks[1].bars[0].height).toBeCloseTo(0.6)
    expect(barStacks[0].bars[0].y + barStacks[0].bars[0].height).toBeCloseTo(100)
  })

  it.each([
    { name: 'a large bar with one tiny segment', heights: [299, 1], expected: [297, 3] },
    { name: 'donors of different sizes', heights: [100, 200, 1], expected: [100 - 2 / 3, 200 - 4 / 3, 3] },
    { name: 'multiple tiny segments', heights: [100, 1, 200, 2], expected: [99, 3, 198, 3] },
    { name: 'exactly five percent donor shrinkage', heights: [40, 1], expected: [38, 3] },
    { name: 'a donor ending at exactly three pixels', heights: [3.125, 2.875], expected: [3, 3] },
    { name: 'a three-pixel segment excluded from donors', heights: [3.125, 3, 2.875], expected: [3, 3, 3] },
    { name: 'a zero-height segment excluded from adjustment', heights: [299, 0, 1], expected: [297, 0, 3] }
  ])('borrows within the limits for $name', ({ heights, expected }) => {
    const barStacks = createStacks(heights)
    const original = structuredClone(barStacks)

    addMinimumBarHeights(barStacks)

    const segments = barStacks.map(stack => stack.bars[0])
    const totalHeight = heights.reduce((total, height) => total + height, 0)
    segments.forEach((segment, index) => {
      expect(segment.height).toBeCloseTo(expected[index])
      if (heights[index] > 3) {
        expect(heights[index] - segment.height).toBeLessThanOrEqual(heights[index] * 0.05)
        expect(segment.height).toBeGreaterThanOrEqual(3)
      }
      if (heights[index] === 0) expect(segment).toEqual(original[index].bars[0])
    })
    const positiveSegments = segments.filter(segment => segment.height > 0)
    expect(segments.reduce((total, segment) => total + segment.height, 0)).toBeCloseTo(totalHeight)
    expect(positiveSegments[0].y + positiveSegments[0].height).toBeCloseTo(100)
    positiveSegments.slice(1).forEach((segment, index) => {
      expect(segment.y + segment.height).toBeCloseTo(positiveSegments[index].y)
    })
    expect(positiveSegments[positiveSegments.length - 1].y).toBeCloseTo(100 - totalHeight)
  })

  it.each([
    { name: 'donor shrinkage just above five percent', heights: [39.999, 1] },
    { name: 'a donor falling below three pixels despite shrinking less than five percent', heights: [3.0625, 2.875] },
    { name: 'no donor strictly greater than three pixels', heights: [3, 2.875] },
    { name: 'exactly five percent of the total but more than five percent of the donor', heights: [36, 3, 1] },
    { name: 'more than five percent of both the total and donor height', heights: [35.999, 3, 1] },
    { name: 'multiple tiny segments exceeding the donor shrinkage limit', heights: [100, 1, 1, 1] }
  ])('leaves every segment unchanged for $name', ({ heights }) => {
    const barStacks = createStacks(heights)
    const original = structuredClone(barStacks)

    addMinimumBarHeights(barStacks)

    expect(barStacks).toEqual(original)
  })

  it('preserves proportions and adjacent boundaries across three tiny segments', () => {
    const barStacks = createStacks([0.1, 0.2, 0.3], [1, 2, 3], 50)

    addMinimumBarHeights(barStacks)

    const segments = barStacks.map(stack => stack.bars[0])
    expect(segments.map(segment => segment.height)).toEqual([
      expect.closeTo(0.5),
      expect.closeTo(1),
      expect.closeTo(1.5)
    ])
    expect(segments[0].y + segments[0].height).toBeCloseTo(50)
    expect(segments[1].y + segments[1].height).toBeCloseTo(segments[0].y)
    expect(segments[2].y + segments[2].height).toBeCloseTo(segments[1].y)
    expect(segments[2].y).toBeCloseTo(47)
  })

  it('adjusts categories independently', () => {
    const smallStacks = createStacks([0.8, 0.2])
    const largeStacks = createStacks([8, 2])
    const barStacks = smallStacks.map((stack, index) => ({ bars: [stack.bars[0], largeStacks[index].bars[0]] }))
    const originalLargeSegments = structuredClone(largeStacks)

    addMinimumBarHeights(barStacks)

    expect(barStacks[0].bars[0].height).toBeCloseTo(2.4)
    expect(barStacks[1].bars[0].height).toBeCloseTo(0.6)
    barStacks.forEach((stack, index) => expect(stack.bars[1]).toEqual(originalLargeSegments[index].bars[0]))
  })

  it.each([0, '0', undefined, null])('keeps a zero-height segment (%s) invisible alongside tiny segments', value => {
    const barStacks = createStacks([0, 0.8, 0, 0.2, 0], [value, '80', value, '20', value])

    addMinimumBarHeights(barStacks)

    expect(barStacks.map(stack => stack.bars[0].height)).toEqual([0, expect.closeTo(2.4), 0, expect.closeTo(0.6), 0])
    const confirmed = barStacks[1].bars[0]
    const probable = barStacks[3].bars[0]
    expect(confirmed.y + confirmed.height).toBeCloseTo(100)
    expect(probable.y + probable.height).toBeCloseTo(confirmed.y)
  })

  it.each([
    [-0.8, -0.2],
    [0.8, -0.2]
  ])('leaves negative and mixed-sign stacks unchanged (%j)', (...heights) => {
    const barStacks = createStacks(heights)
    const original = structuredClone(barStacks)

    addMinimumBarHeights(barStacks)

    expect(barStacks).toEqual(original)
  })

  it.each([NaN, Infinity])('does not propagate non-finite geometry (%s) to other segments', height => {
    const barStacks = createStacks([0.8, height])
    const original = structuredClone(barStacks)

    addMinimumBarHeights(barStacks)

    expect(barStacks).toEqual(original)
  })

  it('handles empty stacks', () => {
    expect(addMinimumBarHeights([])).toEqual([])
    expect(addMinimumBarHeights([{ bars: [] }])).toEqual([{ bars: [] }])
  })

  it('gives an isolated tiny positive segment a minimum visible height while preserving its baseline', () => {
    const barStacks = [
      {
        bars: [createSegment({ key: 'Tiny', height: 0.02, y: 99.98, value: 0.005 })]
      }
    ]

    addMinimumBarHeights(barStacks)

    expect(barStacks[0].bars[0].height).toBe(3)
    expect(barStacks[0].bars[0].y).toBeCloseTo(97)
    expect(barStacks[0].bars[0].y + barStacks[0].bars[0].height).toBeCloseTo(100)
  })

  it('leaves exact zero segments at zero height', () => {
    const barStacks = [
      {
        bars: [createSegment({ key: 'Zero', height: 0, y: 100, value: 0 })]
      }
    ]

    addMinimumBarHeights(barStacks)

    expect(barStacks[0].bars[0].height).toBe(0)
    expect(barStacks[0].bars[0].y).toBe(100)
  })
})
