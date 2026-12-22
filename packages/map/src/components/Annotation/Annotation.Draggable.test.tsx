import React, { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ConfigContext from '../../context'
import Annotations from './Annotation.Draggable'

vi.mock('@visx/annotation', async () => {
  return {
    Annotation: ({ children, x, y, dx, dy }) => (
      <g
        data-testid='rendered-annotation'
        data-rendered-x={x}
        data-rendered-y={y}
        data-rendered-dx={dx}
        data-rendered-dy={dy}
      >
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
  it.each([undefined, 'viewBox'])(
    'keeps SVG positions when the viewBox changes (coordinateSpace: %s)',
    coordinateSpace => {
      const config = {
        general: { geoType: 'single-state' },
        annotations: [{ ...initialAnnotation, x: 250, y: 150, savedDimensions: [300, 200], coordinateSpace }]
      }
      const draw = (width: number, height: number) => (
        <ConfigContext.Provider value={{ config, isEditor: false, setConfig: vi.fn() } as any}>
          <svg>
            <Annotations annotationViewBox={{ x: 100, y: 50, width, height }} />
          </svg>
        </ConfigContext.Provider>
      )
      const { rerender } = render(draw(300, 200))
      rerender(draw(400, 300))
      const annotation = screen.getByTestId('rendered-annotation')
      expect(annotation).toHaveAttribute('data-rendered-x', '150')
      expect(annotation).toHaveAttribute('data-rendered-y', '100')
      expect(annotation).toHaveAttribute('data-rendered-dx', '20')
      expect(annotation).toHaveAttribute('data-rendered-dy', '-20')
    }
  )

  it.each([true, false])('scales legacy saved pixels into the visible map (editor: %s)', isEditor => {
    render(
      <ConfigContext.Provider
        value={
          {
            config: {
              annotations: [
                {
                  ...initialAnnotation,
                  x: 880,
                  y: 500,
                  dx: 80,
                  dy: -40,
                  savedDimensions: [1760, 1000],
                  coordinateSpace: 'pixels'
                }
              ]
            },
            isEditor,
            setConfig: vi.fn()
          } as any
        }
      >
        <svg>
          <Annotations annotationViewBox={{ x: 0, y: 0, width: 880, height: 500 }} />
        </svg>
      </ConfigContext.Provider>
    )
    const annotation = screen.getByTestId('rendered-annotation')
    expect(annotation).toHaveAttribute('data-rendered-x', '440')
    expect(annotation).toHaveAttribute('data-rendered-y', '250')
    expect(annotation).toHaveAttribute('data-rendered-dx', '40')
    expect(annotation).toHaveAttribute('data-rendered-dy', '-20')
  })

  it.each([undefined, 'viewBox', 'unknown'])(
    'only repairs the unmarked legacy U.S. creation pattern (%s)',
    coordinateSpace => {
      render(
        <ConfigContext.Provider
          value={
            {
              config: {
                general: { geoType: 'us' },
                annotations: [
                  { ...initialAnnotation, x: 900, y: 500, dx: 0, dy: 0, savedDimensions: [1800, 1000], coordinateSpace }
                ]
              },
              isEditor: false,
              setConfig: vi.fn()
            } as any
          }
        >
          <svg>
            <Annotations annotationViewBox={{ x: 0, y: 0, width: 880, height: 500 }} />
          </svg>
        </ConfigContext.Provider>
      )
      expect(screen.getByTestId('rendered-annotation')).toHaveAttribute(
        'data-rendered-x',
        coordinateSpace === undefined ? '440' : '900'
      )
      expect(screen.getByTestId('rendered-annotation')).toHaveAttribute('data-rendered-dx', '0')
    }
  )

  it.each([undefined, [0, 0], [NaN, 500], [880, 500]].map(savedDimensions => ({ savedDimensions })))(
    'preserves native coordinates with saved dimensions %j',
    ({ savedDimensions }) => {
      render(
        <ConfigContext.Provider
          value={
            {
              config: { annotations: [{ ...initialAnnotation, savedDimensions }] },
              isEditor: false,
              setConfig: vi.fn()
            } as any
          }
        >
          <svg>
            <Annotations annotationViewBox={{ x: 0, y: 0, width: 880, height: 500 }} />
          </svg>
        </ConfigContext.Provider>
      )
      expect(screen.getByTestId('rendered-annotation')).toHaveAttribute('data-rendered-x', '120')
      expect(screen.getByTestId('rendered-annotation')).toHaveAttribute('data-rendered-dx', '20')
    }
  )

  it('persists converted geometry with its new dimensions without scaling again after a drag', () => {
    const Harness = () => {
      const [config, setConfig] = useState({
        annotations: [
          {
            ...initialAnnotation,
            x: 880,
            y: 500,
            dx: 0,
            dy: 0,
            savedDimensions: [1760, 1000],
            coordinateSpace: 'pixels'
          }
        ]
      })
      return (
        <ConfigContext.Provider value={{ config, isEditor: true, setConfig } as any}>
          <svg>
            <Annotations annotationViewBox={{ x: 0, y: 0, width: 880, height: 500 }} />
          </svg>
          <output data-testid='saved-geometry'>{JSON.stringify(config.annotations[0])}</output>
        </ConfigContext.Provider>
      )
    }
    const { rerender } = render(<Harness />)
    const handle = document.querySelector('.annotation__label-drag-handle')!
    for (const [type, clientX, clientY] of [
      ['pointerdown', 440, 250],
      ['pointermove', 480, 220],
      ['pointerup', 480, 220]
    ] as const) {
      const event = new Event(type, { bubbles: true })
      Object.defineProperties(event, {
        clientX: { value: clientX },
        clientY: { value: clientY },
        pointerId: { value: 1 }
      })
      fireEvent(handle, event)
    }
    const savedAnnotation = JSON.parse(screen.getByTestId('saved-geometry').textContent!)
    expect(savedAnnotation).toMatchObject({
      x: 440,
      y: 250,
      dx: 40,
      dy: -30,
      savedDimensions: [880, 500],
      coordinateSpace: 'viewBox'
    })
    expect(screen.getByTestId('rendered-annotation')).toHaveAttribute('data-rendered-x', '440')
    expect(screen.getByTestId('rendered-annotation')).toHaveAttribute('data-rendered-dx', '40')
    rerender(
      <ConfigContext.Provider
        value={{ config: { annotations: [savedAnnotation] }, isEditor: false, setConfig: vi.fn() } as any}
      >
        <svg>
          <Annotations annotationViewBox={{ x: 100, y: 50, width: 400, height: 300 }} />
        </svg>
      </ConfigContext.Provider>
    )
    expect(screen.getByTestId('rendered-annotation')).toHaveAttribute('data-rendered-x', '340')
    expect(screen.getByTestId('rendered-annotation')).toHaveAttribute('data-rendered-dx', '40')
  })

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
