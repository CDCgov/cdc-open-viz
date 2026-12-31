import React from 'react'
import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DashboardContext, DashboardDispatchContext, initialState } from '../../DashboardContext'
import DashboardFiltersWrapper from './DashboardFiltersWrapper'
import { useStickyFilterOffset } from './useStickyFilterOffset'

vi.mock('@cdc/core/components/ui/Icon', () => ({
  default: props => <span data-testid='mock-icon' {...props} />
}))

const createSharedFilter = (overrides = {}) =>
  ({
    key: 'Year',
    type: 'datafilter',
    filterStyle: 'dropdown',
    showDropdown: true,
    values: ['2023', '2024'],
    active: '2023',
    columnName: 'year',
    parents: [],
    ...overrides
  } as any)

const renderWrapper = ({
  grayBackground,
  sharedFilters = [createSharedFilter()],
  sharedFilterIndexes = [0],
  enableStickyFilters = false,
  isEditor = false
}: {
  grayBackground?: boolean
  sharedFilters?: any[]
  sharedFilterIndexes?: any[]
  enableStickyFilters?: boolean
  isEditor?: boolean
} = {}) => {
  const visualizationConfig = {
    uid: 'dashboardFilters1',
    type: 'dashboardFilters',
    visualizationType: 'dashboardFilters',
    filterBehavior: 'Filter Change',
    filterSectionTitle: 'Filter by year',
    filterIntro: 'Choose a <strong>year</strong> to update the dashboard.',
    sharedFilterIndexes,
    visual: grayBackground === undefined ? undefined : { grayBackground }
  } as any

  return render(
    <DashboardContext.Provider
      value={{
        ...initialState,
        config: {
          type: 'dashboard',
          dashboard: { sharedFilters },
          datasets: {},
          rows: [],
          visualizations: {
            dashboardFilters1: visualizationConfig
          }
        } as any,
        data: {},
        outerContainerRef: vi.fn(),
        setParentConfig: vi.fn(),
        isDebug: false,
        isEditor: false,
        reloadURLData: vi.fn(),
        loadAPIFilters: vi.fn(),
        setAPIFilterDropdowns: vi.fn(),
        setAPILoading: vi.fn()
      }}
    >
      <DashboardDispatchContext.Provider value={vi.fn()}>
        <DashboardFiltersWrapper
          apiFilterDropdowns={{}}
          visualizationConfig={visualizationConfig}
          setConfig={vi.fn()}
          currentViewport={'lg' as any}
          isEditor={isEditor}
          enableStickyFilters={enableStickyFilters}
          interactionLabel='dashboard-test'
        />
      </DashboardDispatchContext.Provider>
    </DashboardContext.Provider>
  )
}

describe('DashboardFiltersWrapper visual styles', () => {
  it.each([false, true])('keeps the original undocked layout with gray background %s', grayBackground => {
    const sharedFilters = [createSharedFilter({ note: 'Choose a reporting year.' })]
    const regular = renderWrapper({ sharedFilters, grayBackground })
    const stickyEnabled = renderWrapper({ enableStickyFilters: true, sharedFilters, grayBackground })

    const layout = stickyEnabled.container.cloneNode(true) as HTMLElement
    expect(layout.querySelector('.dashboard-filters__placeholder')).toHaveAttribute('hidden')
    layout.querySelector('.dashboard-filters__placeholder')?.remove()
    expect(layout.innerHTML).toEqual(regular.container.innerHTML)
    regular.unmount()
    const form = stickyEnabled.container.querySelector('form')
    expect(form?.querySelector('select')).toHaveAccessibleName('Year')
    expect(form).toHaveTextContent('Choose a reporting year.')
    expect(form).not.toContainElement(stickyEnabled.container.querySelector('.dashboard-filters__section-title'))
    expect(form).not.toContainElement(stickyEnabled.container.querySelector('.filters-section__intro-text'))
  })

  it('holds the docked form at a steady viewport position until the dashboard ends', async () => {
    class ResizeObserverMock {
      observe() {}
      disconnect() {}
    }
    vi.stubGlobal('ResizeObserver', ResizeObserverMock)

    const Filters = () => {
      const { formRef, placeholderRef } = useStickyFilterOffset(true)
      return (
        <div className='cdc-dashboard-inner-container'>
          <form ref={formRef} />
          <div ref={placeholderRef} hidden />
        </div>
      )
    }
    const { container, unmount } = render(<Filters />)
    const viewportWidth = vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1280)
    try {
      const dashboard = container.firstElementChild as HTMLDivElement
      const form = dashboard.firstElementChild as HTMLFormElement
      const placeholder = dashboard.lastElementChild as HTMLDivElement
      let naturalTop = 5
      let dashboardLeft = 0
      let dashboardWidth = 440
      let dashboardBottom = 600
      let formHeight = 60
      placeholder.style.paddingTop = '4px'
      vi.spyOn(dashboard, 'getBoundingClientRect').mockImplementation(
        () => new DOMRect(dashboardLeft, 0, dashboardWidth, dashboardBottom)
      )
      vi.spyOn(form, 'getBoundingClientRect').mockImplementation(
        () => new DOMRect(dashboardLeft + 20, naturalTop, dashboardWidth - 40, formHeight)
      )
      vi.spyOn(placeholder, 'getBoundingClientRect').mockImplementation(
        () => new DOMRect(dashboardLeft + 20, naturalTop, dashboardWidth - 40, 60)
      )

      const scroll = async () => {
        window.dispatchEvent(new Event('scroll'))
        await new Promise(resolve => window.requestAnimationFrame(resolve))
      }
      await scroll()
      expect(form).not.toHaveAttribute('data-docked')

      naturalTop = 3
      await scroll()
      expect(form).toHaveAttribute('data-docked')
      expect(form.style.getPropertyValue('--dashboard-filter-top')).toBe('0px')
      expect(form.style.getPropertyValue('--dashboard-filter-backdrop-inset')).toBe('0 -20px 0 -20px')
      expect(form.style.getPropertyValue('--dashboard-filter-left')).toBe('20px')
      expect(form.style.getPropertyValue('--dashboard-filter-width')).toBe('400px')
      expect(placeholder.style.height).toBe('60px')

      dashboardLeft = 32
      dashboardWidth = 1216
      await scroll()
      expect(form.style.getPropertyValue('--dashboard-filter-backdrop-inset')).toBe('0 -52px 0 -52px')

      dashboardLeft = 33
      await scroll()
      expect(form.style.getPropertyValue('--dashboard-filter-backdrop-inset')).toBe('0 -20px 0 -20px')

      form.style.paddingTop = '4px'
      form.style.paddingBottom = '8px'
      formHeight = 72
      await scroll()
      expect(placeholder.style.height).toBe('60px')

      naturalTop = 5
      await scroll()
      expect(form).not.toHaveAttribute('data-docked')
      expect(placeholder).toHaveAttribute('hidden')

      form.style.paddingTop = ''
      form.style.paddingBottom = ''
      formHeight = 60
      naturalTop = -40
      await scroll()
      expect(form).toHaveAttribute('data-docked')

      form.style.paddingTop = '4px'
      form.style.paddingBottom = '8px'
      formHeight = 72
      const setProperty = vi.spyOn(form.style, 'setProperty')
      naturalTop = -180
      await scroll()
      expect(setProperty).not.toHaveBeenCalled()

      dashboardBottom = 30
      await scroll()
      expect(form.style.getPropertyValue('--dashboard-filter-top')).toBe('-42px')

      dashboardBottom = -5
      await scroll()
      expect(form).not.toHaveAttribute('data-docked')
      expect(placeholder).toHaveAttribute('hidden')
    } finally {
      unmount()
      viewportWidth.mockRestore()
      vi.unstubAllGlobals()
    }
  })

  it('wraps filters in the dashboard filters callout when grey background is enabled', () => {
    const { container } = renderWrapper({ grayBackground: true })

    const callout = container.querySelector('.cdc-callout.cdc-callout--dashboard-filters')
    const sectionTitle = container.querySelector('.dashboard-filters__section-title')

    expect(callout).toBeInTheDocument()
    expect(sectionTitle).toHaveTextContent('Filter by year')
    expect(callout).toContainElement(sectionTitle as Element)
  })

  it.each([false, undefined])('keeps the existing unwrapped layout when grayBackground is %s', value => {
    const { container } = renderWrapper({ grayBackground: value })

    expect(container.querySelector('.cdc-callout.cdc-callout--dashboard-filters')).not.toBeInTheDocument()
  })

  it('renders filter intro text above dashboard filter controls', () => {
    const { container } = renderWrapper()
    const sectionTitle = container.querySelector('.dashboard-filters__section-title')
    const intro = container.querySelector('.filters-section__intro-text')

    expect(sectionTitle).toBeInTheDocument()
    expect(sectionTitle).toHaveTextContent('Filter by year')
    expect(intro).toBeInTheDocument()
    expect(intro).toHaveTextContent('Choose a year to update the dashboard.')
    expect(intro?.querySelector('strong')).toHaveTextContent('year')
  })

  it('renders no dashboard filters container when every referenced filter is hidden', () => {
    const { container } = renderWrapper({ sharedFilters: [createSharedFilter({ showDropdown: false })] })

    expect(container.querySelector('.cove-dashboard-filters-container')).not.toBeInTheDocument()
  })

  it('renders no dashboard filters container when sharedFilterIndexes is empty', () => {
    const { container } = renderWrapper({ sharedFilterIndexes: [] })

    expect(container.querySelector('.cove-dashboard-filters-container')).not.toBeInTheDocument()
  })

  it('renders no dashboard filters container when sharedFilterIndexes only references missing filters', () => {
    const { container } = renderWrapper({ sharedFilterIndexes: [4] })

    expect(container.querySelector('.cove-dashboard-filters-container')).not.toBeInTheDocument()
  })

  it('keeps the editor sidebar available without rendering an empty runtime filters container', () => {
    const { container, getByText } = renderWrapper({
      sharedFilters: [createSharedFilter({ showDropdown: false })],
      isEditor: true
    })

    expect(getByText('Configure Dashboard Filters')).toBeInTheDocument()
    expect(container.querySelector('.cove-dashboard-filters-container')).not.toBeInTheDocument()
  })

  it.each([
    ['urlfilter', createSharedFilter({ type: 'urlfilter', showDropdown: false })],
    ['nestedDropdown', createSharedFilter({ filterStyle: 'nested-dropdown', showDropdown: false })],
    ['tabSimple', createSharedFilter({ filterStyle: 'tab-simple', showDropdown: false })]
  ])('keeps %s dashboard filters visible under dashboard-specific rules', (_label, filter) => {
    const { container } = renderWrapper({ sharedFilters: [filter] })

    expect(container.querySelector('.cove-dashboard-filters-container')).toBeInTheDocument()
  })
})
