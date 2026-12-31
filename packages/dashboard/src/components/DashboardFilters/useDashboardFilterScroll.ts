import { useLayoutEffect, useRef } from 'react'
import type { SharedFilter } from '../../types/SharedFilter'
import { getStickyFilterHeaderBars, getStickyFilterHeaderOffset } from './useStickyFilterOffset'

const getResultRows = (results: HTMLDivElement) =>
  Array.from(results.querySelectorAll<HTMLDivElement>(':scope > [data-row-index]'))

export type CaptureFilterScroll = (
  target?: 'results' | 'filters' | 'deferred-results',
  preserveScrollPosition?: boolean
) => (() => void) | undefined

export const prepareStickyFilterScroll = (
  filterType: SharedFilter['type'],
  reloadsURLData: boolean,
  captureFilterScroll: CaptureFilterScroll | undefined,
  isStale: () => boolean
) => {
  if (reloadsURLData) {
    return { isStale, beforeResultsCommit: captureFilterScroll?.('deferred-results') }
  }

  if (filterType === 'datafilter') captureFilterScroll?.()
}

export const useDashboardFilterScroll = (filteredData: unknown) => {
  const resultsRef = useRef<HTMLDivElement>(null)
  const pending = useRef<{ row?: HTMLElement; form: HTMLFormElement; target: 'filters' | 'results' }>()

  const captureFilterScroll: CaptureFilterScroll = (target = 'results', preserveScrollPosition = false) => {
    pending.current = undefined
    const results = resultsRef.current
    const form = results?.parentElement?.querySelector<HTMLFormElement>(
      ':scope > .row .dashboard-filters__form[data-docked]'
    )
    const window = form?.ownerDocument.defaultView
    if (!results || !form || !window) return

    if (target === 'filters') {
      pending.current = { form, target }
      return
    }

    let row: HTMLElement | undefined
    if (preserveScrollPosition) {
      const filterBottom = form.getBoundingClientRect().bottom
      row = getResultRows(results).find(row => {
        const bounds = row.getBoundingClientRect()
        return bounds.height > 0 && bounds.bottom > filterBottom && bounds.top < window.innerHeight
      })
      if (!row) return
    }

    const snapshot = { row, form, target: 'results' } as const
    if (target === 'deferred-results') {
      // Wait for the response to commit, even if the selection changes the current rows immediately.
      return () => {
        if (resultsRef.current === results && form.isConnected) pending.current = snapshot
      }
    }
    pending.current = snapshot
  }

  useLayoutEffect(() => {
    const previous = pending.current
    pending.current = undefined
    const results = resultsRef.current
    if (!previous || !results || !previous.form.isConnected) return
    if (previous.row && results.contains(previous.row)) return

    const window = results.ownerDocument.defaultView
    const filterRow = previous.form.closest('.row')
    if (!window || !filterRow) return

    const bars = getStickyFilterHeaderBars(results.ownerDocument)
    if (previous.target === 'filters') {
      const { top, bottom } = filterRow.getBoundingClientRect()
      const headerOffset = getStickyFilterHeaderOffset(window, bars)
      if (top >= headerOffset && bottom <= window.innerHeight) return

      const destinationOffset = getStickyFilterHeaderOffset(window, bars, top < headerOffset)
      window.scrollBy({ top: top - destinationOffset, behavior: 'instant' })
      return
    }

    // The row is in place even while its lazy visualization is mounting.
    const [firstRow] = getResultRows(results)
    if (!firstRow) return

    const firstRowTop = firstRow.getBoundingClientRect().top
    const filterBounds = previous.form.getBoundingClientRect()
    const rowGap = parseFloat(window.getComputedStyle(filterRow).marginBottom) || 0
    const visibleResultsStart = Math.max(filterBounds.bottom, getStickyFilterHeaderOffset(window, bars)) + rowGap
    if (previous.row && firstRowTop >= visibleResultsStart - 1 && firstRowTop < window.innerHeight) return

    const headerOffset = getStickyFilterHeaderOffset(window, bars, firstRowTop < visibleResultsStart)
    const scrollDistance = firstRowTop - headerOffset - filterBounds.height - rowGap
    if (Math.abs(scrollDistance) > 1) window.scrollBy({ top: scrollDistance, behavior: 'instant' })
  }, [filteredData])

  return { resultsRef, captureFilterScroll }
}
