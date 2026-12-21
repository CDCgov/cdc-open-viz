import { describe, expect, it } from 'vitest'
import { getStackedVerticalBarThickness, getStackedVerticalBarX } from './BarChart.StackedVertical'

describe('getStackedVerticalBarThickness', () => {
  it.each(['date', 'date-time'])('does not apply bar thickness twice for a %s axis', () => {
    expect(
      getStackedVerticalBarThickness({
        isDateAxisType: true,
        dateScaleWidth: 40,
        xMax: 400,
        barCount: 4,
        barThickness: 0.8
      })
    ).toBe(40)
  })

  it('applies bar thickness to categorical bars', () => {
    expect(
      getStackedVerticalBarThickness({
        isDateAxisType: false,
        dateScaleWidth: 40,
        xMax: 400,
        barCount: 4,
        barThickness: 0.8
      })
    ).toBe(80)
  })
})

describe('getStackedVerticalBarX', () => {
  const categoricalPosition = (scalePosition: number, scaleBandwidth: number, barThickness: number) =>
    getStackedVerticalBarX({
      isDateAxisType: false,
      isDateTimeScaleAxisType: false,
      scalePosition,
      scaleBandwidth,
      barThickness
    })

  it('centers a single categorical bar within its scale band without changing its width', () => {
    const scalePosition = 100
    const scaleBandwidth = 240
    const barThickness = 280
    const barX = categoricalPosition(scalePosition, scaleBandwidth, barThickness)

    expect(barX).toBe(80)
    expect(barX + barThickness / 2).toBe(scalePosition + scaleBandwidth / 2)
  })

  it.each([20, 120, 220])('centers each bar in a multi-category scale band starting at %s', scalePosition => {
    const scaleBandwidth = 75
    const barThickness = 80
    const barX = categoricalPosition(scalePosition, scaleBandwidth, barThickness)

    expect(barX + barThickness / 2).toBe(scalePosition + scaleBandwidth / 2)
  })

  it('keeps centered multi-category bars within their separate scale steps', () => {
    const scalePositions = [20, 120, 220]
    const scaleBandwidth = 75
    const barThickness = 80
    const barPositions = scalePositions.map(scalePosition =>
      categoricalPosition(scalePosition, scaleBandwidth, barThickness)
    )

    barPositions.slice(0, -1).forEach((barX, index) => {
      expect(barX + barThickness).toBeLessThanOrEqual(barPositions[index + 1])
    })
  })

  it('does not move a categorical bar whose width matches its scale band', () => {
    expect(categoricalPosition(100, 80, 80)).toBe(100)
  })

  it('preserves band-scale date positioning', () => {
    expect(
      getStackedVerticalBarX({
        isDateAxisType: true,
        isDateTimeScaleAxisType: false,
        scalePosition: 100,
        scaleBandwidth: 40,
        barThickness: 40
      })
    ).toBe(100)
  })

  it('preserves centered continuous date-time positioning', () => {
    expect(
      getStackedVerticalBarX({
        isDateAxisType: true,
        isDateTimeScaleAxisType: true,
        scalePosition: 100,
        scaleBandwidth: 0,
        barThickness: 40
      })
    ).toBe(80)
  })
})
