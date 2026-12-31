import { useLayoutEffect, useRef } from 'react'

const MAX_FULL_BLEED_GUTTER_PX = 32

export const getStickyFilterHeaderBars = (document: Document) =>
  Array.from(document.querySelectorAll<HTMLElement>('.cdc-header-mobile__title, .cdc-page-progress-bar'))

export const getStickyFilterHeaderOffset = (window: Window, bars: HTMLElement[], revealMobileHeader = false) =>
  bars.reduce((bottom, bar) => {
    const style = window.getComputedStyle(bar)
    if ((style.position !== 'fixed' && style.position !== 'sticky') || style.visibility !== 'visible') return bottom

    const bounds = bar.getBoundingClientRect()
    if (bounds.top > 1 || !bounds.width) return bottom
    // Scrolling up can bring the mobile title back before the filter reaches its destination.
    const barBottom = revealMobileHeader && bar.matches('.cdc-header-mobile__title') ? bounds.height : bounds.bottom
    return Math.max(bottom, barBottom)
  }, 0)

export const useStickyFilterOffset = (enabled: boolean) => {
  const formRef = useRef<HTMLFormElement>(null)
  const placeholderRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const form = formRef.current
    const placeholder = placeholderRef.current
    if (!enabled || !form || !placeholder) return

    const dashboard = form.closest('.cdc-dashboard-inner-container')
    const document = form.ownerDocument
    const window = document.defaultView
    if (!dashboard || !window) return

    const bars = getStickyFilterHeaderBars(document)

    let frame = 0
    let placement:
      | {
          top: number
          left: number
          width: number
          reservedHeight: number
          inlinePadding: number
          backdropInset: string
        }
      | undefined
    const movingBars = new Set<EventTarget>()

    const undock = () => {
      if (!placement) return
      placement = undefined
      form.removeAttribute('data-docked')
      form.style.removeProperty('--dashboard-filter-top')
      form.style.removeProperty('--dashboard-filter-left')
      form.style.removeProperty('--dashboard-filter-width')
      form.style.removeProperty('--dashboard-filter-backdrop-inset')
      placeholder.hidden = true
      placeholder.style.removeProperty('height')
    }

    const update = () => {
      frame = 0
      const headerOffset = getStickyFilterHeaderOffset(window, bars)

      const bounds = form.getBoundingClientRect()
      const anchor = placement ? placeholder.getBoundingClientRect() : bounds
      const dashboardBounds = dashboard.getBoundingClientRect()
      const top = Math.min(headerOffset, dashboardBounds.bottom - bounds.height)
      // Dock when the controls reach their padded position, even while the form is still unpadded.
      const dockedTopPadding = parseFloat(window.getComputedStyle(placeholder).paddingTop) || 0

      if (anchor.top >= top + dockedTopPadding || dashboardBounds.bottom <= 0) {
        undock()
      } else {
        // Leave the form's space in the layout while the browser holds the form at the viewport edge.
        const { left, width } = anchor
        const { paddingTop, paddingBottom } = window.getComputedStyle(form)
        const verticalPadding = (parseFloat(paddingTop) || 0) + (parseFloat(paddingBottom) || 0)
        const inlinePadding = placement?.inlinePadding ?? verticalPadding
        const reservedHeight = bounds.height - verticalPadding + inlinePadding
        const viewportWidth = document.documentElement.clientWidth
        const fullBleed =
          Math.abs(dashboardBounds.left) <= MAX_FULL_BLEED_GUTTER_PX &&
          Math.abs(viewportWidth - dashboardBounds.right) <= MAX_FULL_BLEED_GUTTER_PX
        const backdropLeft = fullBleed ? 0 : dashboardBounds.left
        const backdropRight = fullBleed ? viewportWidth : dashboardBounds.right
        const backdropInset = `0 ${anchor.right - backdropRight}px 0 ${backdropLeft - left}px`
        if (placement?.top !== top) form.style.setProperty('--dashboard-filter-top', `${top}px`)
        if (placement?.left !== left) form.style.setProperty('--dashboard-filter-left', `${left}px`)
        if (placement?.width !== width) form.style.setProperty('--dashboard-filter-width', `${width}px`)
        if (placement?.backdropInset !== backdropInset) {
          form.style.setProperty('--dashboard-filter-backdrop-inset', backdropInset)
        }
        if (placement?.reservedHeight !== reservedHeight) placeholder.style.height = `${reservedHeight}px`
        if (!placement) {
          placeholder.hidden = false
          form.setAttribute('data-docked', '')
        }
        placement = { top, left, width, reservedHeight, inlinePadding, backdropInset }
      }
      if (movingBars.size) scheduleUpdate()
    }

    const scheduleUpdate = () => {
      if (!frame) frame = window.requestAnimationFrame(update)
    }

    // The topic bar moves by transform, so its size stays constant during the slide.
    const startTransition = (event: TransitionEvent) => {
      if (!event.target || event.target !== event.currentTarget || event.propertyName !== 'transform') return
      movingBars.add(event.target)
      scheduleUpdate()
    }
    const finishTransition = (event: TransitionEvent) => {
      if (!event.target || event.target !== event.currentTarget || event.propertyName !== 'transform') return
      movingBars.delete(event.target)
      scheduleUpdate()
    }

    const classObserver = new MutationObserver(scheduleUpdate)
    const sizeObserver = new ResizeObserver(scheduleUpdate)
    const classChanges = { attributes: true, attributeFilter: ['class'] }
    sizeObserver.observe(form)
    sizeObserver.observe(dashboard)
    bars.forEach(bar => {
      classObserver.observe(bar, classChanges)
      if (bar.parentElement) classObserver.observe(bar.parentElement, classChanges)
      sizeObserver.observe(bar)
      bar.addEventListener('transitionrun', startTransition)
      bar.addEventListener('transitionend', finishTransition)
      bar.addEventListener('transitioncancel', finishTransition)
    })
    window.addEventListener('scroll', scheduleUpdate, { passive: true, capture: true })
    window.addEventListener('resize', scheduleUpdate)
    update()

    return () => {
      classObserver.disconnect()
      sizeObserver.disconnect()
      bars.forEach(bar => {
        bar.removeEventListener('transitionrun', startTransition)
        bar.removeEventListener('transitionend', finishTransition)
        bar.removeEventListener('transitioncancel', finishTransition)
      })
      window.removeEventListener('scroll', scheduleUpdate, true)
      window.removeEventListener('resize', scheduleUpdate)
      window.cancelAnimationFrame(frame)
      undock()
    }
  }, [enabled])

  return { formRef, placeholderRef }
}
