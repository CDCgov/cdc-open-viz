import React, { type PointerEvent as ReactPointerEvent, useContext, useId, useRef, useState } from 'react'
import { APP_FONT_COLOR } from '@cdc/core/helpers/constants'

// visx
import { HtmlLabel, CircleSubject, Connector, Annotation as VisxAnnotation } from '@visx/annotation'
import { MarkerArrow } from '@visx/marker'

// styles
import './Annotation.Draggable.styles.css'
import ConfigContext from '../../context'
import { MapContext } from '../../types/MapContext'

type AnnotationsProps = {
  annotationViewBox: { x: number; y: number; width: number; height: number }
  onDragStateChange?: (state: boolean) => void
}

type AnnotationGeometry = { x: number; y: number; dx: number; dy: number }

type ControlledEditableAnnotationProps = AnnotationGeometry & {
  canEditLabel: boolean
  canEditSubject: boolean
  children: React.ReactNode
  height: number
  onDragEnd: (geometry: AnnotationGeometry) => void
  onDragStart: () => void
  width: number
}

type ActiveDrag = {
  geometry: AnnotationGeometry
  kind: 'label' | 'subject'
  pointerId: number
  startX: number
  startY: number
}

const getPointerPosition = (event: ReactPointerEvent<SVGCircleElement>, width: number, height: number) => {
  const svg = event.currentTarget.ownerSVGElement
  const coordinateRoot = event.currentTarget.parentElement as SVGGElement | null
  const screenMatrix = coordinateRoot?.getScreenCTM?.()
  if (svg?.createSVGPoint && screenMatrix) {
    const point = svg.createSVGPoint()
    point.x = event.clientX
    point.y = event.clientY
    return point.matrixTransform(screenMatrix.inverse())
  }

  const bounds = svg?.getBoundingClientRect()
  if (bounds?.width && bounds.height) {
    return {
      x: ((event.clientX - bounds.left) / bounds.width) * width,
      y: ((event.clientY - bounds.top) / bounds.height) * height
    }
  }
  return { x: event.clientX, y: event.clientY }
}

const ControlledEditableAnnotation = ({
  canEditLabel,
  canEditSubject,
  children,
  dx,
  dy,
  height,
  onDragEnd,
  onDragStart,
  width,
  x,
  y
}: ControlledEditableAnnotationProps) => {
  const activeDrag = useRef<ActiveDrag | null>(null)
  const [preview, setPreview] = useState<AnnotationGeometry | null>(null)
  const displayed = preview ?? { x, y, dx, dy }

  const resolveGeometry = (event: ReactPointerEvent<SVGCircleElement>) => {
    const active = activeDrag.current
    if (!active) return null
    const pointer = getPointerPosition(event, width, height)
    const deltaX = pointer.x - active.startX
    const deltaY = pointer.y - active.startY

    return active.kind === 'subject'
      ? { ...active.geometry, x: active.geometry.x + deltaX, y: active.geometry.y + deltaY }
      : { ...active.geometry, dx: active.geometry.dx + deltaX, dy: active.geometry.dy + deltaY }
  }

  const beginDrag = (kind: ActiveDrag['kind']) => (event: ReactPointerEvent<SVGCircleElement>) => {
    event.preventDefault()
    event.stopPropagation()
    const pointer = getPointerPosition(event, width, height)
    event.currentTarget.setPointerCapture?.(event.pointerId)
    activeDrag.current = {
      geometry: { x, y, dx, dy },
      kind,
      pointerId: event.pointerId,
      startX: pointer.x,
      startY: pointer.y
    }
    setPreview({ x, y, dx, dy })
    onDragStart()
  }

  const moveDrag = (event: ReactPointerEvent<SVGCircleElement>) => {
    if (activeDrag.current?.pointerId !== event.pointerId) return
    event.preventDefault()
    const geometry = resolveGeometry(event)
    if (geometry) setPreview(geometry)
  }

  const finishDrag = (event: ReactPointerEvent<SVGCircleElement>) => {
    if (activeDrag.current?.pointerId !== event.pointerId) return
    const geometry = resolveGeometry(event)
    activeDrag.current = null
    event.currentTarget.releasePointerCapture?.(event.pointerId)
    setPreview(null)
    if (geometry) onDragEnd(geometry)
  }

  const cancelDrag = (event: ReactPointerEvent<SVGCircleElement>) => {
    if (activeDrag.current?.pointerId !== event.pointerId) return
    activeDrag.current = null
    event.currentTarget.releasePointerCapture?.(event.pointerId)
    setPreview(null)
    onDragEnd({ x, y, dx, dy })
  }

  const dragHandleProps = {
    cursor: activeDrag.current ? 'grabbing' : 'grab',
    fill: 'transparent',
    r: 15,
    style: { touchAction: 'none' },
    stroke: 'red',
    strokeDasharray: '4,2',
    strokeWidth: 2,
    onPointerMove: moveDrag,
    onPointerUp: finishDrag,
    onPointerCancel: cancelDrag
  }

  return (
    <>
      <VisxAnnotation {...displayed}>{children}</VisxAnnotation>
      {canEditSubject && (
        <circle
          {...dragHandleProps}
          className='annotation__subject-drag-handle'
          cx={displayed.x}
          cy={displayed.y}
          onPointerDown={beginDrag('subject')}
        />
      )}
      {canEditLabel && (
        <circle
          {...dragHandleProps}
          className='annotation__label-drag-handle'
          cx={displayed.x + displayed.dx}
          cy={displayed.y + displayed.dy}
          onPointerDown={beginDrag('label')}
        />
      )}
    </>
  )
}

const Annotations: React.FC<AnnotationsProps> = ({ annotationViewBox, onDragStateChange }) => {
  const { config, setConfig, isEditor } = useContext<MapContext>(ConfigContext)
  const { x: viewBoxX, y: viewBoxY, width, height } = annotationViewBox
  const { annotations } = config
  const markerIdPrefix = useId().replaceAll(':', '')

  return (
    annotations &&
    annotations.map((annotation, index) => {
      const { marker, x, y, dx, dy, edit, connectionType, savedDimensions, coordinateSpace } = annotation
      const hasSavedDimensions =
        Array.isArray(savedDimensions) &&
        savedDimensions.length === 2 &&
        savedDimensions.every(value => Number.isFinite(value) && value > 0)
      // Recover only the reported legacy creation pattern. A dimension mismatch
      // alone can also mean a valid SVG annotation is being shown in a new viewBox.
      const isLegacyDefault =
        coordinateSpace == null &&
        config.general?.geoType === 'us' &&
        hasSavedDimensions &&
        dx === 0 &&
        dy === 0 &&
        x === savedDimensions[0] / 2 &&
        y === savedDimensions[1] / 2 &&
        (x > viewBoxX + width || y > viewBoxY + height)
      const isPixelGeometry = hasSavedDimensions && (coordinateSpace === 'pixels' || isLegacyDefault)
      const scaleX = isPixelGeometry ? width / savedDimensions[0] : 1
      const scaleY = isPixelGeometry ? height / savedDimensions[1] : 1
      const localX = isPixelGeometry ? x * scaleX : x - viewBoxX
      const localY = isPixelGeometry ? y * scaleY : y - viewBoxY
      const localDx = dx * scaleX
      const localDy = dy * scaleY
      const markerId = `map-annotation-marker-${markerIdPrefix}-${index}`
      const pathProps = marker === 'arrow' ? { markerStart: `url(#${markerId})` } : undefined

      const annotationContents = (
        <>
          <HtmlLabel className='' showAnchorLine={false}>
            <div
              style={{
                padding: '10px',
                borderRadius: 5,
                backgroundColor: `rgba(255, 255, 255, ${annotation?.opacity ? Number(annotation?.opacity) / 100 : 1})`
              }}
              role='presentation'
              // ! IMPORTANT: Workaround for 508
              // - HTML needs to be set from the editor, and we need a wrapper with the tabIndex
              // - TabIndex is only supposed to be used on interactive elements. This is a workaround.
              tabIndex={0}
              aria-label={`Annotation text that reads: ${annotation.text}`}
              dangerouslySetInnerHTML={{ __html: annotation.text }}
            />
          </HtmlLabel>

          {connectionType === 'line' && <Connector type='line' stroke={APP_FONT_COLOR} pathProps={pathProps} />}

          {connectionType === 'elbow' && <Connector type='elbow' stroke={APP_FONT_COLOR} pathProps={pathProps} />}

          {marker === 'circle' && <CircleSubject className='circle-subject' stroke={APP_FONT_COLOR} radius={8} />}
        </>
      )

      const persistGeometry = (geometry: AnnotationGeometry) => {
        onDragStateChange?.(false)
        const updatedAnnotations = annotations.map((savedAnnotation, idx) => {
          if (idx === index) {
            return {
              ...savedAnnotation,
              x: geometry.x + viewBoxX,
              y: geometry.y + viewBoxY,
              dx: geometry.dx,
              dy: geometry.dy,
              savedDimensions: [width, height],
              coordinateSpace: 'viewBox'
            }
          }
          return savedAnnotation
        })

        setConfig({
          ...config,
          annotations: updatedAnnotations
        })
      }

      return (
        <React.Fragment key={`annotation--${index}`}>
          {marker === 'arrow' && (
            <MarkerArrow
              fill={APP_FONT_COLOR}
              id={markerId}
              stroke={APP_FONT_COLOR}
              markerWidth={12}
              size={10}
              strokeWidth={1}
              orient='auto-start-reverse'
            />
          )}
          <g transform={`translate(${viewBoxX} ${viewBoxY})`}>
            {isEditor ? (
              <ControlledEditableAnnotation
                width={width}
                height={height}
                dx={localDx}
                dy={localDy}
                x={localX}
                y={localY}
                canEditLabel={edit.label || false}
                canEditSubject={edit.subject || false}
                onDragEnd={persistGeometry}
                onDragStart={() => onDragStateChange?.(true)}
              >
                {annotationContents}
              </ControlledEditableAnnotation>
            ) : (
              <VisxAnnotation x={localX} y={localY} dx={localDx} dy={localDy}>
                {annotationContents}
              </VisxAnnotation>
            )}
          </g>
        </React.Fragment>
      )
    })
  )
}

export default Annotations
