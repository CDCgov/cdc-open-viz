import type { Meta, StoryObj } from '@storybook/react-vite'
import { within, userEvent, expect } from 'storybook/test'
import CdcMap from '../CdcMap'
import usaStateGradientConfig from './_mock/usa-state-gradient.json'
import reportedAnnotationsConfig from './_mock/annotations-us-maps.json'
import multiCountryConfig from './_mock/multi-country.json'
import wastewaterMapSmallMultiplesConfig from './_mock/small_multiples/wastewater-map-small-multiples.json'
import { performAndAssert, waitForEditor, waitForPresence, openAccordion } from '@cdc/core/helpers/testing'

type Story = StoryObj<typeof CdcMap>

const mapMeta: Meta<typeof CdcMap> = {
  title: 'Components/Templates/Map/Editor Tests',
  component: CdcMap,
  parameters: {
    layout: 'fullscreen'
  }
}

export default mapMeta

const DEFAULT_ARGS = {
  isEditor: true,
  config: usaStateGradientConfig
}

export const TextAnnotationsSectionTests: Story = {
  args: {
    config: usaStateGradientConfig,
    isEditor: true
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    // Wait for editor to load
    await waitForEditor(canvas)

    // Open the Text Annotations accordion
    await openAccordion(canvas, 'Text Annotations')

    // ==========================================================================
    // TEST: Add Annotation
    // ==========================================================================
    const addAnnotationButton = Array.from(canvasElement.querySelectorAll('button')).find(btn => {
      return btn.textContent?.includes('Add Annotation')
    }) as HTMLButtonElement

    expect(addAnnotationButton).toBeTruthy()

    await performAndAssert(
      'Add Annotation → Click to add default annotation',
      () => {
        // Check the actual visualization - annotations appear as divs with aria-label
        // Default annotation text is "New Annotation"
        const annotationElements = canvasElement.querySelectorAll('div[aria-label*="Annotation text"]')
        return {
          annotationCount: annotationElements.length
        }
      },
      async () => {
        await userEvent.click(addAnnotationButton)
      },
      (before, after) => {
        // After clicking, a new annotation should appear in the visualization
        return after.annotationCount > before.annotationCount
      }
    )

    // ==========================================================================
    // TEST: Change Annotation Text
    // ==========================================================================
    // Wait for the annotation sub-accordion to appear and find the button with "New Annotation" or "Select Column"
    await waitForPresence('.accordion__button', canvasElement)
    const annotationAccordionButtons = canvasElement.querySelectorAll('.accordion__button')
    const annotationAccordionButton = Array.from(annotationAccordionButtons).find(
      btn => btn.textContent?.includes('New annotation') || btn.textContent?.includes('Select Column')
    ) as HTMLElement

    expect(annotationAccordionButton).toBeTruthy()

    // Open the annotation's sub-accordion
    await userEvent.click(annotationAccordionButton)

    // Find the annotation text textarea
    const annotationTextarea = Array.from(canvasElement.querySelectorAll('textarea')).find(textarea => {
      const label = textarea.closest('label')
      return label?.textContent?.includes('Annotation Text')
    }) as HTMLTextAreaElement

    expect(annotationTextarea).toBeTruthy()

    await performAndAssert(
      'Annotation Text → Render HTML',
      () => {
        // Check the actual visualization - the annotation div should contain the text
        const annotationDivs = canvasElement.querySelectorAll('div[aria-label*="Annotation text"]')
        const texts = Array.from(annotationDivs).map(div => div.innerHTML)
        return {
          annotationTexts: texts.join('|')
        }
      },
      async () => {
        // Select all text and replace it
        await userEvent.click(annotationTextarea)
        await userEvent.keyboard('{Control>}a{/Control}')
        await userEvent.type(annotationTextarea, '<strong>Important Note</strong>')
        await userEvent.tab() // Trigger blur to commit the change
      },
      (before, after) => {
        // After changing the text, the annotation should display the new text
        return after.annotationTexts.includes('<strong>Important Note</strong>')
      }
    )

    // ==========================================================================
    // TEST: Delete Annotation
    // ==========================================================================
    const deleteButton = Array.from(canvasElement.querySelectorAll('button')).find(btn => {
      return btn.textContent?.includes('Delete Annotation')
    }) as HTMLButtonElement

    expect(deleteButton).toBeTruthy()

    await performAndAssert(
      'Delete Annotation → Remove annotation from map',
      () => {
        // Check the visualization - count the annotations
        const annotationDivs = canvasElement.querySelectorAll('div[aria-label*="Annotation text"]')
        return {
          annotationCount: annotationDivs.length
        }
      },
      async () => {
        await userEvent.click(deleteButton)
      },
      (before, after) => {
        // After deleting, annotation count should decrease
        return after.annotationCount < before.annotationCount
      }
    )

    for (let count = 1; count <= 4; count++) {
      await performAndAssert(
        `Add annotation ${count} to the map`,
        () => canvasElement.querySelectorAll('div[aria-label*="Annotation text"]').length,
        async () => await userEvent.click(canvas.getByRole('button', { name: 'Add Annotation' })),
        (_before, after) => after === count
      )
    }
  }
}

export const SavedAnnotationsDragging: Story = {
  name: 'Saved U.S. annotations with overlapping subjects and labels',
  args: { config: reportedAnnotationsConfig, isEditor: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitForEditor(canvas)
    await waitForPresence('.annotation__label-drag-handle', canvasElement)

    const svg = canvasElement.querySelector<SVGSVGElement>('.map-container > section > svg')!
    expect(svg).toBeInTheDocument()
    const handles = svg.querySelectorAll<SVGCircleElement>('.annotation__label-drag-handle')
    const connectors = svg.querySelectorAll<SVGPathElement>('.visx-annotation-connector')
    expect(handles).toHaveLength(2)
    expect(connectors).toHaveLength(2)
    // DOM presence alone does not prove an SVG element is inside the visible map.
    for (const handle of handles) {
      expect(Number(handle.getAttribute('cx'))).toBeCloseTo(svg.viewBox.baseVal.width / 2)
      expect(Number(handle.getAttribute('cy'))).toBeCloseTo(svg.viewBox.baseVal.height / 2)
    }

    await openAccordion(canvas, 'Text Annotations')
    await userEvent.click(canvas.getByRole('button', { name: 'New annotation ...' }))
    await performAndAssert(
      'Editing legacy annotation text preserves its visible position',
      () => svg.querySelector('[aria-label^="Annotation text that reads:"]')?.textContent,
      async () => {
        const input = canvas.getAllByLabelText('Annotation Text:')[0]
        await userEvent.clear(input)
        await userEvent.type(input, 'Legacy annotation')
      },
      (_before, after) => after === 'Legacy annotation'
    )
    expect(Number(handles[0].getAttribute('cx'))).toBeCloseTo(svg.viewBox.baseVal.width / 2)
    expect(Number(handles[0].getAttribute('cy'))).toBeCloseTo(svg.viewBox.baseVal.height / 2)

    // The report saves both labels directly on their subjects. Preserve that explicit
    // placement, but allow each label to be dragged out to reveal its connector.
    for (const index of [1, 0]) {
      const handle = handles[index]
      const subject = svg.querySelectorAll('.annotation__subject-drag-handle')[index]
      const subjectX = subject.getAttribute('cx')
      const subjectY = subject.getAttribute('cy')
      expect(handle.getAttribute('cx')).toBe(subjectX)
      expect(handle.getAttribute('cy')).toBe(subjectY)
      const bounds = handle.getBoundingClientRect()
      const start = { clientX: bounds.x + bounds.width / 2, clientY: bounds.y + bounds.height / 2 }
      const end = { clientX: start.clientX + 80, clientY: start.clientY - 60 }
      const label = svg.querySelectorAll('.visx-annotationlabel')[index]
      const readGeometry = () => ({
        path: connectors[index].getAttribute('d'),
        label: label.getAttribute('transform')
      })

      await performAndAssert(
        `Drag saved annotation ${index + 1}: label and connector move together`,
        readGeometry,
        async () => {
          await userEvent.pointer([
            { target: handle, keys: '[MouseLeft>]', coords: start },
            { target: handle, coords: end },
            { target: handle, keys: '[/MouseLeft]', coords: end }
          ])
        },
        (before, after) => before.path !== after.path && before.label !== after.label
      )
      // Moving the label must leave its subject fixed and create a visible length.
      expect(subject).toHaveAttribute('cx', subjectX!)
      expect(subject).toHaveAttribute('cy', subjectY!)
      expect(Number(handle.getAttribute('cx'))).toBeGreaterThan(Number(subjectX))
      expect(Number(handle.getAttribute('cy'))).toBeLessThan(Number(subjectY))
    }

    const arrowId = connectors[0].getAttribute('marker-start')?.match(/^url\(#(.+)\)$/)?.[1]
    expect(arrowId).toBeTruthy()
    expect(svg.querySelector(`marker[id="${arrowId}"]`)).toBeInTheDocument()
    expect(connectors[1]).not.toHaveAttribute('marker-start')
    expect(svg.querySelector('.circle-subject')).toBeInTheDocument()
  }
}

// ============================================================================
// SMALL MULTIPLES SECTION TESTS
// ============================================================================
