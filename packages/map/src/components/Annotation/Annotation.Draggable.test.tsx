import React, { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ConfigContext from '../../context'
import Annotations from './Annotation.Draggable'

vi.mock('@visx/annotation', async () => {
  return {
    Annotation: ({ children, x }) => (
      <g data-testid='rendered-annotation' data-rendered-x={x}>
        {children}
      </g>
    ),
    CircleSubject: () => <circle />,
    Connector: () => <path />,
    HtmlLabel: ({ children }) => <foreignObject data-testid='annotation-label'>{children}</foreignObject>
  }
})

vi.mock('@visx/marker', () => ({ MarkerArrow: () => <defs /> }))

const initialAnnotation = {
  text: 'Dragged annotation',
  x: 120,
  y: 80,
  dx: 20,
  dy: -20,
  edit: { subject: true, label: true },
  connectionType: 'line',
  marker: 'arrow',
  opacity: 100
}

describe('map annotation dragging', () => {
  it('commits full-viewBox coordinates and clears the transient drag delta', () => {
    const dragStateChange = vi.fn()

    const Harness = () => {
      const [config, setConfig] = useState({ annotations: [initialAnnotation] })

      return (
        <ConfigContext.Provider value={{ config, isEditor: true, setConfig } as any}>
          <svg>
            <Annotations
              annotationViewBox={{ x: 100, y: 50, width: 300, height: 200 }}
              onDragStateChange={dragStateChange}
            />
          </svg>
          <output data-testid='saved-x'>{config.annotations[0].x}</output>
        </ConfigContext.Provider>
      )
    }

    render(<Harness />)

    const label = screen.getByTestId('annotation-label')
    const subjectHandle = document.querySelector<SVGCircleElement>('.annotation__subject-drag-handle')!
    const firePointer = (type: string, clientX: number) => {
      const event = new Event(type, { bubbles: true })
      Object.defineProperties(event, {
        clientX: { value: clientX },
        clientY: { value: 30 },
        pointerId: { value: 1 }
      })
      fireEvent(subjectHandle, event)
    }

    expect(screen.getByTestId('rendered-annotation')).toHaveAttribute('data-rendered-x', '20')
    firePointer('pointerdown', 20)
    firePointer('pointermove', 30)
    expect(screen.getByTestId('rendered-annotation')).toHaveAttribute('data-rendered-x', '30')
    firePointer('pointerup', 30)

    expect(screen.getByTestId('saved-x')).toHaveTextContent('130')
    expect(screen.getByTestId('rendered-annotation')).toHaveAttribute('data-rendered-x', '30')
    expect(screen.getByTestId('annotation-label')).toBe(label)
    expect(dragStateChange.mock.calls).toEqual([[true], [false]])
  })
})
