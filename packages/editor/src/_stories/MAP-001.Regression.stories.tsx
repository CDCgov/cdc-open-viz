import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import {
  assertVisualizationRendered,
  createPacedStoryAction,
  openEditorAccordion,
  performAndAssert,
  waitForPresence
} from '@cdc/core/helpers/testing'
import CdcEditor from '../CdcEditor'
import { createStateMapRegressionConfig } from './stateMapRegression'

// Source regression: docs/qa/regression-scripts/build-a-standard-us-numeric-map.md

const meta: Meta<typeof CdcEditor> = {
  title: 'Regression Tests/Map/U.S. State or County Map',
  id: 'regression-tests-map-scripts',
  component: CdcEditor,
  parameters: { layout: 'fullscreen' },
  render: args => <CdcEditor {...args} config={structuredClone(args.config)} />
}

export default meta
type Story = StoryObj<typeof CdcEditor>

const getGeographyGroup = (canvasElement: HTMLElement, name: string) => {
  const group = canvasElement.querySelector<SVGGElement>(`g[data-name="${name}"] > g.geo-group`)
  expect(group).toBeTruthy()
  return group!
}

const getAnnotationElements = (canvasElement: HTMLElement) =>
  Array.from(canvasElement.querySelectorAll<HTMLElement>('.map-container [aria-label^="Annotation text that reads:"]'))

const getAnnotationConnectors = (canvasElement: HTMLElement) =>
  Array.from(
    canvasElement.querySelectorAll<SVGPathElement>('.map-container > section > svg .visx-annotation-connector')
  )

const getSvgPathNumbers = (path: SVGPathElement) =>
  path
    .getAttribute('d')
    ?.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi)
    ?.map(Number) ?? []

const getVisibleTooltipText = (canvasElement: HTMLElement) => {
  const tooltip = Array.from(canvasElement.querySelectorAll<HTMLElement>('.tooltip-test')).find(element => {
    const style = getComputedStyle(element)
    return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0'
  })
  return tooltip?.textContent || ''
}

export const MAP001: Story = {
  name: 'MAP-001 — Standard US State Map - No FIPS Codes',
  args: { config: createStateMapRegressionConfig('Rate') },
  play: async ({ canvasElement, mount, step }) => {
    const canvas = within(canvasElement)
    const user = userEvent.setup()
    const interact = createPacedStoryAction(step)
    const consoleErrors: unknown[][] = []
    const unhandledRejections: unknown[] = []
    const originalConsoleError = console.error
    const recordConsoleError = (...args: unknown[]) => {
      consoleErrors.push(args)
      originalConsoleError(...args)
    }
    const recordUnhandledRejection = (event: PromiseRejectionEvent) => unhandledRejections.push(event.reason)

    console.error = recordConsoleError
    window.addEventListener('unhandledrejection', recordUnhandledRejection)

    try {
      await mount()
      await assertVisualizationRendered(canvasElement)
      await waitForPresence('g[data-name="Alabama"] > g.geo-group', canvasElement)
      await waitFor(() => {
        expect(canvasElement.querySelector('.map-required-fields-alerts')).not.toBeInTheDocument()
        expect(canvasElement.querySelector('.legend-container')).toBeVisible()
        expect(canvasElement.querySelectorAll('.legend-container linearGradient stop')).toHaveLength(5)
      })

      const alabama = getGeographyGroup(canvasElement, 'Alabama')
      const alaska = getGeographyGroup(canvasElement, 'Alaska')
      expect(alabama.getAttribute('data-tooltip-html')).toContain('State: Alabama')
      expect(alabama.getAttribute('data-tooltip-html')).toContain('Rate: 130')
      expect(alaska.getAttribute('data-tooltip-html')).toContain('State: Alaska')
      expect(alaska.getAttribute('data-tooltip-html')).toContain('Rate: 40')
      expect(getComputedStyle(alabama).fill).not.toBe(getComputedStyle(alaska).fill)

      await performAndAssert(
        'Alabama hover shows its mapped Rate value',
        () => getVisibleTooltipText(canvasElement),
        async () => user.hover(alabama),
        (_before, after) => after.includes('State: Alabama') && after.includes('Rate: 130')
      )
      await performAndAssert(
        'Alabama tooltip hides after hover ends',
        () => getVisibleTooltipText(canvasElement),
        async () => user.unhover(alabama),
        (before, after) => before.includes('State: Alabama') && after === ''
      )

      await performAndAssert(
        'Alaska hover shows its mapped Rate value',
        () => getVisibleTooltipText(canvasElement),
        async () => user.hover(alaska),
        (_before, after) => after.includes('State: Alaska') && after.includes('Rate: 40')
      )
      await performAndAssert(
        'Alaska tooltip hides after hover ends',
        () => getVisibleTooltipText(canvasElement),
        async () => user.unhover(alaska),
        (before, after) => before.includes('State: Alaska') && after === ''
      )

      const general = within(await openEditorAccordion(canvasElement, 'General', interact))
      const titleInput = general.getByRole('textbox', { name: /^Title/ })
      expect(titleInput).toHaveValue('')
      await performAndAssert(
        'Map title appears in the visualization',
        () => canvasElement.querySelector('.cove-title, .map-title')?.textContent?.trim() || '',
        async () => {
          await user.clear(titleInput)
          await user.type(titleInput, 'Standard US Map Regression Test')
        },
        (_before, after) => after === 'Standard US Map Regression Test'
      )
      expect(canvas.getByRole('heading', { name: 'Standard US Map Regression Test' })).toBeVisible()

      const activeAnnotationsAccordion = await openEditorAccordion(canvasElement, 'Text Annotations', interact)
      const annotations = within(activeAnnotationsAccordion)
      expect(getAnnotationElements(canvasElement)).toHaveLength(0)
      expect(annotations.queryByRole('button', { name: /New annotation/ })).not.toBeInTheDocument()
      const addAnnotationButton = annotations.getByRole('button', { name: 'Add Annotation' })
      await performAndAssert(
        'First default annotation appears',
        () => getAnnotationElements(canvasElement).map(element => element.getAttribute('aria-label')),
        async () => user.click(addAnnotationButton),
        (before, after) =>
          before.length === 0 && after.length === 1 && after[0] === 'Annotation text that reads: New annotation'
      )

      const firstAnnotationButton = within(activeAnnotationsAccordion!).getByRole('button', { name: /New annotation/ })
      await user.click(firstAnnotationButton)
      const firstAnnotationItem = firstAnnotationButton.closest<HTMLElement>(
        '[data-accordion-component="AccordionItem"]'
      )
      const firstAnnotationText = within(firstAnnotationItem!).getByLabelText('Annotation Text:')
      await performAndAssert(
        'First annotation text replaces the default',
        () => getAnnotationElements(canvasElement).map(element => element.getAttribute('aria-label')),
        async () => {
          await user.clear(firstAnnotationText)
          await user.type(firstAnnotationText, 'First map annotation')
        },
        (_before, after) =>
          after.length === 1 &&
          after[0] === 'Annotation text that reads: First map annotation' &&
          !after.includes('Annotation text that reads: New annotation')
      )
      expect(getAnnotationElements(canvasElement)[0]).toHaveAttribute('tabindex', '0')

      await performAndAssert(
        'Second default annotation appears without changing the first',
        () => getAnnotationElements(canvasElement).map(element => element.getAttribute('aria-label')),
        async () => user.click(addAnnotationButton),
        (before, after) =>
          before.length === 1 &&
          before.includes('Annotation text that reads: First map annotation') &&
          after.length === 2 &&
          after.includes('Annotation text that reads: First map annotation') &&
          after.includes('Annotation text that reads: New annotation')
      )

      const secondAnnotationButton = within(activeAnnotationsAccordion!).getByRole('button', { name: /New annotation/ })
      await user.click(secondAnnotationButton)
      const secondAnnotationItem = secondAnnotationButton.closest<HTMLElement>(
        '[data-accordion-component="AccordionItem"]'
      )
      const secondAnnotationText = within(secondAnnotationItem!).getByLabelText('Annotation Text:')
      await performAndAssert(
        'Second annotation text replaces the default',
        () => getAnnotationElements(canvasElement).map(element => element.getAttribute('aria-label')),
        async () => {
          await user.clear(secondAnnotationText)
          await user.type(secondAnnotationText, 'Second map annotation')
        },
        (_before, after) =>
          after.length === 2 &&
          after.includes('Annotation text that reads: First map annotation') &&
          after.includes('Annotation text that reads: Second map annotation') &&
          !after.includes('Annotation text that reads: New annotation')
      )

      const finalAnnotations = getAnnotationElements(canvasElement)
      expect(finalAnnotations).toHaveLength(2)
      for (const annotation of finalAnnotations) expect(annotation).toHaveAttribute('tabindex', '0')

      const mapSvg = canvasElement.querySelector<SVGSVGElement>('.map-container > section > svg')
      expect(mapSvg).toBeTruthy()
      const { x: viewBoxX, y: viewBoxY, width: viewBoxWidth, height: viewBoxHeight } = mapSvg!.viewBox.baseVal
      const connectors = getAnnotationConnectors(canvasElement)
      expect(connectors).toHaveLength(2)

      const markerIds = connectors.map(connector => {
        const coordinates = getSvgPathNumbers(connector)
        expect(coordinates.length).toBeGreaterThanOrEqual(4)

        const [subjectX, subjectY] = coordinates
        const [labelX, labelY] = coordinates.slice(-2)
        expect(subjectX + viewBoxX).toBeCloseTo(viewBoxX + viewBoxWidth / 2)
        expect(subjectY + viewBoxY).toBeCloseTo(viewBoxY + viewBoxHeight / 2)
        expect([labelX, labelY]).not.toEqual([subjectX, subjectY])

        const markerStart = connector.getAttribute('marker-start')
        const markerId = markerStart?.match(/^url\(#(.+)\)$/)?.[1]
        expect(markerId).toBeTruthy()
        expect(mapSvg!.querySelector(`marker[id="${markerId}"]`)).toBeInTheDocument()
        return markerId
      })

      expect(new Set(markerIds).size).toBe(2)
      expect(
        consoleErrors.map(args => args.map(value => String(value)).join(' ')),
        'Expected the editor workflow to emit no console errors'
      ).toEqual([])
      expect(unhandledRejections).toEqual([])
    } finally {
      console.error = originalConsoleError
      window.removeEventListener('unhandledrejection', recordUnhandledRejection)
    }
  }
}
