import { resolvePatternColor } from '@cdc/core/helpers/patternColors'
import useMapHighlight from '../../../hooks/useMapHighlight'
import { MAP_DIMMED_OPACITY } from '../../../helpers/mapHighlight'
import { canNavigateMap } from '../../../helpers/locationLinks'
import React, { useState, useEffect, useContext, useMemo, useRef } from 'react'

import ErrorBoundary from '@cdc/core/components/ErrorBoundary'
import { publishAnalyticsEvent } from '@cdc/core/helpers/metrics/helpers'
import { getVizTitle, getVizSubType } from '@cdc/core/helpers/metrics/utils'

// United States Topojson resources
import hexTopoJSON from '../data/us-hex-topo.json'
import { supportedTerritories } from '../../../data/supported-geos'
import { unwrapJsonModule } from '../../../helpers/unwrapJsonModule'
import stateCoordinates from '../../../data/state-coordinates'

import { geoCentroid, geoPath } from 'd3-geo'
import { feature as topoFeature } from 'topojson-client'
import { AlbersUsa, Mercator } from '@visx/geo'
import CityList from '../../CityList'
import BubbleList from '../../BubbleList'
import { supportedStates } from '../../../data/supported-geos'
import { geoAlbersUsa } from 'd3-composite-projections'
import { PatternLines, PatternCircles, PatternWaves } from '@visx/pattern'
import HexIcon from './HexIcon'
import { patternSizes } from '../helpers/patternSizes'
import Annotation from '../../Annotation'
import Territory from './Territory'
import {
  TERRITORY_DESKTOP_SVG_WIDTH,
  TERRITORY_HEXAGON_VIEWBOX_WIDTH,
  TERRITORY_MOBILE_SVG_WIDTH,
  TERRITORY_RECTANGLE_VIEWBOX_WIDTH
} from './Territory/constants'
import FilterControls from '../../FilterControls'

import ConfigContext, { MapDispatchContext } from '../../../context'
import { useLegendMemoContext } from '../../../context/LegendMemoContext'
import { MapContext } from '../../../types/MapContext'
import { getContrastColor, outlinedTextColor } from '@cdc/core/helpers/cove/accessibility'
import { sanitizeToSvgId } from '@cdc/core/helpers/cove/string'
import TerritoriesSection from './TerritoriesSection'
import SmallMultiples from '../../SmallMultiples/SmallMultiples'
import { useSynchronizedGeographies } from '../../../hooks/useSynchronizedGeographies'

import { isMobileStateLabelViewport, isMobileTerritoryViewport } from '@cdc/core/helpers/viewports'
import { APP_FONT_COLOR } from '@cdc/core/helpers/constants'

import useMapLayers from '../../../hooks/useMapLayers'
import useGeoClickHandler from '../../../hooks/useGeoClickHandler'
import { applyLegendToRow } from '../../../helpers/applyLegendToRow'
import useApplyTooltipsToGeo from '../../../hooks/useApplyTooltipsToGeo'
import { createScopedKey } from '../../../helpers/createScopedKey'
import { getGeoFillColor, getGeoStrokeColor } from '../../../helpers/colors'
import {
  DEFAULT_MAP_BACKGROUND,
  DISABLED_MAP_COLOR,
  SVG_HEIGHT,
  SVG_VIEWBOX,
  SVG_WIDTH
} from '../../../helpers/constants'
import { displayGeoName } from '../../../helpers/displayGeoName'
import { handleMapAriaLabels } from '../../../helpers/handleMapAriaLabels'
import { titleCase } from '../../../helpers/titleCase'
import { hashObj } from '@cdc/core/helpers/hashObj'
import { getMatchingPatternForRow } from '../../../helpers/getMatchingPatternForRow'
import { getVisibleStateTerritories, isTerritoryBubblePlaceable } from '../../../helpers/bubblePlacement'
import { getConfiguredBubbleLayers } from '../../../helpers/bubbleLayers'
import { getBubbleRenderData, type BubbleRenderRow } from '../../../helpers/bubbleRenderData'
import { getBaseGeoTooltipAttributes } from '../../../helpers/baseGeoTooltip'
import { getStateCalloutPosition, stateCallouts } from '../../../helpers/stateCallouts'
import type { BubblePositionOverrides } from '../../../helpers/bubblePlacement'
const { features: unitedStatesHex } = topoFeature(hexTopoJSON, hexTopoJSON.objects.states)

const DC_GEO_KEY = 'US-DC'

const nudges = {
  'US-FL': [15, 3],
  'US-AK': [0, -8],
  'US-CA': [-10, 0],
  'US-NY': [5, 0],
  'US-MI': [13, 20],
  'US-LA': [-10, -3],
  'US-HI': [-10, 10],
  'US-ID': [0, 10],
  'US-WV': [-2, 2]
}

const UsaMap = () => {
  const {
    runtimeData,
    config,
    setConfig,
    tooltipId,
    mapId,
    logo,
    currentViewport,
    vizViewport,
    dimensions,
    translate,
    runtimeLegend,
    runtimeBubbleLegend,
    bubbleLegendScale,
    runtimeFilters,
    interactionLabel,
    clearSharedFilter,
    hasActiveSharedFilter
  } = useContext<MapContext>(ConfigContext)

  const a11y = handleMapAriaLabels(config)

  const { legendMemo, legendSpecialClassLastMemo, getBubbleLegendMemo, getBubbleLegendSpecialClassLastMemo } =
    useLegendMemoContext()

  const { getSyncProps, syncHandlers } = useSynchronizedGeographies()

  const { general, columns, tooltips, hexMap, map, annotations } = config
  const { displayAsHex } = general
  const bubbleLayers = getConfiguredBubbleLayers(config)
  const hasBubbleLayers = bubbleLayers.length > 0
  const { geoClickHandler } = useGeoClickHandler()
  const { applyTooltipsToGeo } = useApplyTooltipsToGeo()
  const dispatch = useContext(MapDispatchContext)

  const handleDragStateChange = (dragState: any) => {
    dispatch({ type: 'SET_IS_DRAGGING_ANNOTATION', payload: dragState })
  }

  // "Choose State" options
  const [focusedStates, setFocusedStates] = useState(null)

  const dataRef = useRef(null)

  const legendMemoUpdated = focusedStates?.every(geo => {
    const geoKey = geo.properties.iso
    const geoData = runtimeData[geoKey]
    const hash = hashObj(geoData)
    return legendMemo.current.has(hash)
  })

  // we use dataRef so that we can use the old data when legendMemo has not been updated yet
  // prevents flickering of the map when filter is changed
  if (legendMemoUpdated) dataRef.current = runtimeData

  useEffect(() => {
    const fetchData = async () => {
      import(/* webpackChunkName: "us-topo" */ '../data/us-topo.json').then(module => {
        const topoJSON = unwrapJsonModule(module)
        setFocusedStates(topoFeature(topoJSON, topoJSON.objects.states).features)
      })
    }
    fetchData()
  }, [])

  // When returning from another map we want to reset the state
  useEffect(() => {
    dispatch({ type: 'SET_TRANSLATE', payload: [SVG_WIDTH / 2, SVG_HEIGHT / 2] })
  }, [general.geoType])

  const territoriesData = useMemo(() => getVisibleStateTerritories(config, runtimeData), [config, runtimeData])

  const bubbleRenderRows: BubbleRenderRow[] = hasBubbleLayers
    ? getBubbleRenderData({
        config,
        geoType: general.geoType,
        getBubbleLegendMemo,
        getBubbleLegendSpecialClassLastMemo,
        legendMemo,
        legendSpecialClassLastMemo,
        runtimeBubbleLegend,
        runtimeData: runtimeData as any,
        runtimeFilters,
        runtimeLegend,
        tooltipId,
        applyTooltipsToGeo
      })
    : []

  const geoStrokeColor = getGeoStrokeColor(config)
  const geoFillColor = getGeoFillColor(config)

  const { isDimmed, isHighlighted } = useMapHighlight()
  const hasActiveHighlight = isDimmed()
  const getLocationHighlightStyles = (
    locationId: string,
    geoData: Record<string, any> | undefined = runtimeData?.[locationId]
  ) => ({
    opacity: isDimmed(locationId, geoData?.[columns.geo.name]) ? MAP_DIMMED_OPACITY : 1,
    stroke: isHighlighted(locationId, geoData?.[columns.geo.name]) ? 'rgba(0, 0, 0, 1)' : geoStrokeColor
  })
  const mapBubbleScale =
    Number.isFinite(Number(bubbleLegendScale)) && Number(bubbleLegendScale) > 0 ? Number(bubbleLegendScale) : 1
  const territoryRenderedSvgWidth = isMobileTerritoryViewport(vizViewport)
    ? TERRITORY_MOBILE_SVG_WIDTH
    : TERRITORY_DESKTOP_SVG_WIDTH
  const territoryViewBoxWidth = displayAsHex ? TERRITORY_HEXAGON_VIEWBOX_WIDTH : TERRITORY_RECTANGLE_VIEWBOX_WIDTH
  const territorySvgScale = territoryRenderedSvgWidth / territoryViewBoxWidth
  const territoryBubbleRadiusScale = mapBubbleScale / territorySvgScale

  // Chrome needs wider stroke for small maps or it doesn't render the pattern
  const mapWidth = dimensions?.[0] || 880
  const patternLinesStrokeWidth = mapWidth < 200 ? 1.75 : mapWidth < 375 ? 1.25 : 0.75

  const territories = territoriesData.map(territory => {
    const Shape = displayAsHex ? Territory.Hexagon : Territory.Rectangle

    const territoryData = runtimeData?.[territory]
    const territoryBubbleRows = displayAsHex
      ? []
      : bubbleRenderRows
          .filter(
            bubbleRow => bubbleRow.uid === territory && isTerritoryBubblePlaceable(bubbleRow, config, runtimeData)
          )
          .map(bubbleRow => ({
            ...bubbleRow,
            tooltipHtml: applyTooltipsToGeo(
              displayGeoName(territory, undefined, config.locale),
              bubbleRow.sourceRow,
              'string',
              bubbleRow.bubbleLayerConfig
            )
          }))

    let toolTip

    let styles: React.CSSProperties & {
      '--territory-hover-fill'?: string
      '--territory-active-fill'?: string
    } = {
      fill: geoFillColor,
      color: APP_FONT_COLOR,
      ...getLocationHighlightStyles(territory)
    }

    const label = supportedTerritories[territory][1]

    if (!territoryData)
      return (
        <Shape
          key={createScopedKey(mapId, 'territory', territory)}
          label={label}
          style={styles}
          textColor={styles.color}
          strokeColor='#fff'
          territoryData={territoryData}
          backgroundColor={styles.fill}
          bubbleRenderRows={territoryBubbleRows}
          bubbleRadiusScale={territoryBubbleRadiusScale}
          mapId={mapId}
          getSyncProps={getSyncProps}
          syncHandlers={syncHandlers}
        />
      )

    toolTip = applyTooltipsToGeo(displayGeoName(territory, undefined, config.locale), territoryData)

    const legendColors = applyLegendToRow(territoryData, config, runtimeLegend, legendMemo, legendSpecialClassLastMemo)

    if (legendColors) {
      let needsPointer = false

      // If we need to add a pointer cursor
      if (
        (canNavigateMap(config) && columns.navigate && territoryData[columns.navigate.name]) ||
        tooltips.appearanceType === 'click'
      ) {
        needsPointer = true
      }

      const { textColor, strokeColor } = outlinedTextColor(legendColors[0])

      styles = {
        color: textColor,
        fill: legendColors[0],
        ...getLocationHighlightStyles(territory, territoryData),
        cursor: needsPointer ? 'pointer' : 'default',
        '--territory-hover-fill': legendColors[1],
        '--territory-active-fill': legendColors[2]
      }

      return (
        <Shape
          key={createScopedKey(mapId, 'territory', territory)}
          label={label}
          style={styles}
          strokeWidth={isHighlighted(territory, territoryData?.[columns.geo.name]) ? 2 : 1}
          textColor={textColor}
          strokeColor={strokeColor}
          handleShapeClick={() => geoClickHandler(territory, territoryData)}
          dataTooltipId={`tooltip__${tooltipId}`}
          dataTooltipHtml={toolTip}
          territory={territory}
          territoryData={territoryData}
          tabIndex={-1}
          backgroundColor={styles.fill}
          bubbleRenderRows={territoryBubbleRows}
          bubbleRadiusScale={territoryBubbleRadiusScale}
          mapId={mapId}
          getSyncProps={getSyncProps}
          syncHandlers={syncHandlers}
        />
      )
    }
  })

  let pathGenerator = geoPath().projection(geoAlbersUsa().translate(translate))

  // Note: Layers are different from patterns
  const { pathArray } = useMapLayers(config, setConfig, pathGenerator, tooltipId)

  if (!focusedStates) {
    return <></>
  }

  if (config.smallMultiples?.mode) {
    return <SmallMultiples />
  }

  // Constructs and displays markup for all geos on the map (except territories right now)
  const constructGeoJsx = (geographies, projection) => {
    let showLabel = general.displayStateLabels
    const renderLabelsAboveBubbles = hasBubbleLayers && !displayAsHex && showLabel
    const calloutConnectors: React.ReactNode[] = []
    const highlightedConnectors: React.ReactNode[] = []
    const highlightedLabels: React.ReactNode[] = []
    const calloutBubblePositions: BubblePositionOverrides = {}
    const getBubbleLabelColorByState = () => {
      const labelColors = new Map<string, string>()

      if (!renderLabelsAboveBubbles || general.geoType !== 'us') return labelColors

      bubbleRenderRows.forEach(bubbleRow => {
        const stateUid = String(bubbleRow.uid ?? '')
        if (!stateUid || bubbleRow.usesExplicitCoordinates) return
        if (stateCallouts[stateUid] && !bubbleRow.placeOverLabels) return
        labelColors.set(stateUid, bubbleRow.fillColor)
      })

      return labelColors
    }
    const bubbleLabelColorByState = getBubbleLabelColorByState()

    // Order alphabetically. Important for accessibility if ever read out loud.
    geographies.map(state => {
      if (!state.feature.properties.iso) return
      state.feature.properties.name = titleCase(supportedStates[state.feature.properties.iso][0])
    })

    geographies.sort((a, b) => {
      const first = a.feature.properties.name.toUpperCase() // ignore upper and lowercase
      const second = b.feature.properties.name.toUpperCase() // ignore upper and lowercase
      if (first < second) {
        return -1
      }
      if (first > second) {
        return 1
      }

      // names must be equal
      return 0
    })

    const labelJsx: React.ReactNode[] = []
    const isGeoHighlighted = (id: string) => isHighlighted(id, runtimeData?.[id]?.[columns.geo.name])
    const connectorsFor = (id: string) => (isGeoHighlighted(id) ? highlightedConnectors : calloutConnectors)
    const labelsFor = (id: string) => (isGeoHighlighted(id) ? highlightedLabels : labelJsx)

    const geosJsx = geographies.map(({ feature: geo, path = '' }, geoIndex) => {
      const key = createScopedKey(mapId, displayAsHex ? 'hex-state' : 'state', geo.properties.iso)

      let styles = {
        fill: geoFillColor,
        cursor: 'default',
        ...getLocationHighlightStyles(geo.properties.iso)
      }

      // Map the name from the geo data with the appropriate key for the processed data
      let geoKey = geo.properties.iso
      let geoName = geo.properties.name

      if (!geoKey) return

      const geoData = runtimeData?.[geoKey]

      let legendColors

      // Once we receive data for this geographic item, setup variables.
      if (geoData !== undefined) {
        legendColors = applyLegendToRow(geoData, config, runtimeLegend, legendMemo, legendSpecialClassLastMemo)
      }

      const geoDisplayName = displayGeoName(geoKey, undefined, config.locale)

      // If a legend applies, return it with appropriate information.
      if (legendColors && legendColors[0] !== '#000000') {
        const tooltip = applyTooltipsToGeo(geoDisplayName, geoData)
        const tooltipAttrs = getBaseGeoTooltipAttributes(tooltip, tooltipId, hasBubbleLayers)
        const highlightStyles = getLocationHighlightStyles(geoKey, geoData)
        const geoOpacity = highlightStyles.opacity
        const bubbleLabelColor = bubbleLabelColorByState.get(geoKey)
        const stateLabel = geoLabel(
          geo,
          bubbleLabelColor ?? legendColors[0],
          projection,
          Boolean(bubbleLabelColor),
          renderLabelsAboveBubbles ? connectorsFor(geoKey) : undefined,
          geoOpacity,
          renderLabelsAboveBubbles ? calloutBubblePositions : undefined
        )
        if (renderLabelsAboveBubbles && stateLabel) {
          labelsFor(geoKey).push(
            <g key={`${key}-label`} style={{ opacity: geoOpacity }}>
              {stateLabel}
            </g>
          )
        } else if (!displayAsHex && showLabel && stateLabel && isGeoHighlighted(geoKey)) {
          highlightedLabels.push(
            <g key={`${key}-highlight-label`} aria-hidden='true'>
              {stateLabel}
            </g>
          )
        }

        styles = {
          fill: legendColors[0],
          ...highlightStyles,
          cursor: 'default',
          '&:hover': {
            fill: legendColors[1]
          },
          '&:active': {
            fill: legendColors[2]
          }
        }

        // When to add pointer cursor
        if (
          (canNavigateMap(config) && columns.navigate && geoData[columns.navigate.name]) ||
          tooltips.appearanceType === 'click'
        ) {
          styles.cursor = 'pointer'
        }

        const getArrowDirection = (geoData, geo, bgColor) => {
          const centroid = projection(geoCentroid(geo))

          const iconSize = 8

          const textColor = getContrastColor('#FFF', bgColor)

          return (
            <>
              {hexMap.shapeGroups.map((group, groupIndex) => {
                return group.items.map((item, itemIndex) => {
                  const shapeConditionKey = createScopedKey(
                    mapId,
                    'state-shape',
                    groupIndex,
                    itemIndex,
                    item.key,
                    item.operator,
                    item.value,
                    item.shape
                  )
                  const hexIcon = (
                    <HexIcon
                      key={shapeConditionKey}
                      textColor={textColor}
                      item={item}
                      index={itemIndex}
                      centroid={centroid}
                      iconSize={iconSize}
                    />
                  )

                  switch (item.operator) {
                    case '=':
                      if (geoData[item.key] === item.value || Number(geoData[item.key]) === Number(item.value)) {
                        return hexIcon
                      }
                      break
                    case '≠':
                      if (geoData[item.key] !== item.value && Number(geoData[item.key]) !== Number(item.value)) {
                        return hexIcon
                      }
                      break
                    case '<':
                      if (Number(geoData[item.key]) < Number(item.value)) {
                        return hexIcon
                      }
                      break
                    case '>':
                      if (Number(geoData[item.key]) > Number(item.value)) {
                        return hexIcon
                      }
                      break
                    case '<=':
                      if (Number(geoData[item.key]) <= Number(item.value)) {
                        return hexIcon
                      }
                      break
                    case '>=':
                      if (item.operator === '>=') {
                        if (Number(geoData[item.key]) >= Number(item.value)) {
                          return hexIcon
                        }
                      }
                      break
                    default:
                      break
                  }
                })
              })}
            </>
          )
        }

        return (
          <g data-name={geoName} key={key} tabIndex={-1}>
            <g
              {...getSyncProps(geoKey)}
              className='geo-group'
              style={styles}
              onClick={() => geoClickHandler(geoDisplayName, geoData)}
              id={geoName}
              {...tooltipAttrs}
              tabIndex={-1}
              onMouseEnter={e => {
                // Track hover analytics event if this is a new location
                const locationName = geoDisplayName.replace(/[^a-zA-Z0-9]/g, '_')
                publishAnalyticsEvent({
                  vizType: config.type,
                  vizSubType: getVizSubType(config),
                  eventType: `map_hover`,
                  eventAction: 'hover',
                  eventLabel: interactionLabel,
                  vizTitle: getVizTitle(config),
                  location: geoDisplayName,
                  specifics: `location: ${locationName?.toLowerCase()}`
                })
                syncHandlers.onMouseEnter(geoKey, e.clientY)
              }}
              onMouseLeave={() => {
                syncHandlers.onMouseLeave()
              }}
            >
              {/* state path */}
              <path tabIndex={-1} className='single-geo' strokeWidth={1} d={path} />

              {/* apply patterns on top of state path*/}
              {(() => {
                const matchedPattern = getMatchingPatternForRow(geoData, map?.patterns)

                if (!matchedPattern) {
                  return null
                }

                const { pattern: patternData, matchedDataKey } = matchedPattern
                const { pattern, size } = patternData
                const currentFill = styles.fill
                const patternColor = resolvePatternColor(patternData.color, currentFill)
                const sanitizedDataKey = sanitizeToSvgId(matchedDataKey)
                const patternId = `${mapId}--${sanitizedDataKey}--${geoIndex}`

                return (
                  <>
                    {pattern === 'waves' && (
                      <PatternWaves
                        id={patternId}
                        height={patternSizes[size] ?? 10}
                        width={patternSizes[size] ?? 10}
                        fill='transparent'
                        stroke={patternColor}
                        strokeWidth={0.75}
                      />
                    )}
                    {pattern === 'circles' && (
                      <PatternCircles
                        id={patternId}
                        height={patternSizes[size] ?? 10}
                        width={patternSizes[size] ?? 10}
                        fill={patternColor}
                        stroke={patternColor}
                        radius={0.5}
                      />
                    )}
                    {pattern === 'diagonalLines' && (
                      <PatternLines
                        id={patternId}
                        height={patternSizes[size] ?? 6}
                        width={patternSizes[size] ?? 6}
                        stroke={patternColor}
                        strokeWidth={patternLinesStrokeWidth}
                        orientation={['diagonalRightToLeft']}
                      />
                    )}
                    <path
                      className={`pattern-geoKey--${matchedDataKey}`}
                      tabIndex={-1}
                      stroke='transparent'
                      d={path}
                      fill={`url(#${patternId})`}
                    />
                  </>
                )
              })()}
              {(displayAsHex || (showLabel && !renderLabelsAboveBubbles)) && stateLabel}
              {displayAsHex && hexMap.type === 'shapes' && getArrowDirection(geoData, geo, legendColors[0])}
            </g>
          </g>
        )
      }

      // Default return state, just geo with no additional information
      const bubbleLabelColor = bubbleLabelColorByState.get(geoKey)
      const stateLabel = geoLabel(
        geo,
        bubbleLabelColor ?? styles.fill,
        projection,
        Boolean(bubbleLabelColor),
        renderLabelsAboveBubbles ? connectorsFor(geoKey) : undefined,
        styles.opacity,
        renderLabelsAboveBubbles ? calloutBubblePositions : undefined
      )
      if (renderLabelsAboveBubbles && stateLabel) {
        labelsFor(geoKey).push(
          <g key={`${key}-label`} style={{ opacity: styles.opacity }}>
            {stateLabel}
          </g>
        )
      } else if (!displayAsHex && showLabel && stateLabel && isGeoHighlighted(geoKey)) {
        highlightedLabels.push(
          <g key={`${key}-highlight-label`} aria-hidden='true'>
            {stateLabel}
          </g>
        )
      }

      return (
        <g data-name={geoName} key={key} tabIndex={-1}>
          <g className='geo-group' style={styles} tabIndex={-1}>
            <path tabIndex={-1} className='single-geo' stroke={styles.stroke} strokeWidth={1.3} d={path} />
            {(displayAsHex || (showLabel && !renderLabelsAboveBubbles)) && stateLabel}
          </g>
        </g>
      )
    })

    // Shared edges can be covered by neighboring states drawn later. Keep the
    // selected outline above all state shapes without changing their reading order.
    const selectedGeography = geographies.find(({ feature }) => isGeoHighlighted(feature.properties.iso))
    const selectedOutline = selectedGeography ? (
      <path
        key='selected-state-outline'
        className='selected-state-outline'
        d={selectedGeography.path}
        fill='none'
        stroke='rgba(0, 0, 0, 1)'
        strokeWidth={2}
        pointerEvents='none'
        aria-hidden='true'
      />
    ) : null

    if (displayAsHex) return [...geosJsx, selectedOutline]

    const dcStateLabel = showLabel
      ? renderDcStateLabel(
          projection,
          bubbleLabelColorByState.get(DC_GEO_KEY),
          renderLabelsAboveBubbles ? connectorsFor(DC_GEO_KEY) : undefined,
          renderLabelsAboveBubbles ? calloutBubblePositions : undefined
        )
      : null
    if (dcStateLabel && !renderLabelsAboveBubbles) {
      geosJsx.push(<React.Fragment key='dc-callout'>{dcStateLabel}</React.Fragment>)
    }

    // Cities
    geosJsx.push(
      <CityList
        applyLegendToRow={applyLegendToRow}
        applyTooltipsToGeo={applyTooltipsToGeo}
        geoClickHandler={geoClickHandler}
        key='cities'
        highlightedOnly={false}
        projection={projection}
        titleCase={titleCase}
        tooltipId={tooltipId}
      />
    )

    if (calloutConnectors.length) {
      geosJsx.push(
        <g key='state-callout-connectors' pointerEvents='none'>
          {calloutConnectors}
        </g>
      )
    }

    // Bubbles
    if (hasBubbleLayers) {
      geosJsx.push(
        <BubbleList
          key='bubbles'
          highlightedOnly={false}
          runtimeData={dataRef.current}
          projection={projection}
          positionOverrides={calloutBubblePositions}
        />
      )
    }

    if (renderLabelsAboveBubbles && labelJsx.length > 0) {
      geosJsx.push(
        <g key='state-labels-above-bubbles' className='state-labels-above-bubbles' pointerEvents='none'>
          {labelJsx}
        </g>
      )
    }

    if (dcStateLabel && renderLabelsAboveBubbles && !isGeoHighlighted(DC_GEO_KEY)) {
      geosJsx.push(<React.Fragment key='dc-callout'>{dcStateLabel}</React.Fragment>)
    }

    // })

    if (pathArray.length > 0) {
      pathArray.map(layer => {
        return geosJsx.push(
          <g key={layer.key} style={{ opacity: isDimmed() ? MAP_DIMMED_OPACITY : 1 }}>
            {layer}
          </g>
        )
      })
    }
    if (hasActiveHighlight) {
      // Foreground graphics share the dashboard/dropdown highlight decision. Labels
      // without bubble layers retain their original hit targets and gain decorative
      // copies here; the foreground outline and labels do not intercept interaction.
      geosJsx.push(
        <g key='highlighted-connectors' pointerEvents='none'>
          {highlightedConnectors}
        </g>,
        <BubbleList
          key='highlighted-bubbles'
          projection={projection}
          positionOverrides={calloutBubblePositions}
          highlightedOnly
        />,
        <CityList key='highlighted-cities' projection={projection} tooltipId={tooltipId} highlightedOnly />,
        selectedOutline,
        <g key='highlighted-labels' pointerEvents='none'>
          {highlightedLabels}
        </g>
      )
      if (dcStateLabel && isGeoHighlighted(DC_GEO_KEY)) {
        geosJsx.push(<React.Fragment key='highlighted-dc-callout'>{dcStateLabel}</React.Fragment>)
      }
    }
    return geosJsx
  }

  function renderDcStateLabel(
    projection,
    bubbleColor?: string,
    connectors?: React.ReactNode[],
    bubblePositions?: BubblePositionOverrides
  ) {
    const dcData = runtimeData?.[DC_GEO_KEY]
    if (!dcData) return null

    const dcCoordinates = stateCoordinates[DC_GEO_KEY]
    if (!dcCoordinates) return null

    const centroid = projection([Number(dcCoordinates.Longitude), Number(dcCoordinates.Latitude)])
    if (!centroid) return null

    const { opacity } = getLocationHighlightStyles(DC_GEO_KEY, dcData)
    const calloutFontSize = isMobileStateLabelViewport(currentViewport) ? 16 : 13
    const { lineEnd, bubbleCenter } = getStateCalloutPosition(DC_GEO_KEY, centroid, calloutFontSize)!
    if (bubblePositions) bubblePositions[DC_GEO_KEY] = bubbleCenter
    const { textColor } = outlinedTextColor(bubbleColor ?? '#FFF')
    const connector = (
      <line
        key='dc-callout-line'
        opacity={connectors ? opacity : undefined}
        className='dc-callout__line'
        x1={centroid[0]}
        y1={centroid[1]}
        x2={lineEnd[0]}
        y2={lineEnd[1]}
        stroke='rgba(0,0,0,.5)'
        strokeWidth={1}
      />
    )
    if (connectors) connectors.push(connector)

    return (
      <g className='dc-callout' style={{ opacity }} tabIndex={-1} pointerEvents='none' aria-hidden='true'>
        {!connectors && connector}
        <text
          className='dc-callout__label'
          x={4}
          strokeWidth='0'
          stroke={APP_FONT_COLOR}
          fontSize={calloutFontSize}
          fontWeight={900}
          style={{ fill: textColor }}
          alignmentBaseline='middle'
          transform={`translate(${lineEnd})`}
        >
          DC
        </text>
      </g>
    )
  }

  const geoLabel = (
    geo,
    bgColor = '#FFFFFF',
    projection,
    useProvidedBackground = false,
    connectors?: React.ReactNode[],
    connectorOpacity = 1,
    bubblePositions?: BubblePositionOverrides
  ) => {
    const centroid = projection ? projection(geoCentroid(geo)) : [22, 17.5]
    const abbr = geo.properties.iso
    const calloutFontSize = isMobileStateLabelViewport(currentViewport) ? 16 : 13
    const callout = !displayAsHex ? getStateCalloutPosition(abbr, centroid, calloutFontSize) : null
    if (callout && bubblePositions) bubblePositions[abbr] = callout.bubbleCenter

    if (undefined === abbr) return null

    // Offset labels sit outside their geography, so they use white unless a bubble is the visual background.
    if (!useProvidedBackground && ((abbr === 'US-HI' && !general.displayAsHex) || (callout && !general.displayAsHex))) {
      bgColor = '#FFF'
    }
    const { textColor, strokeColor } = outlinedTextColor(bgColor)

    let x = 0,
      y = hexMap.type === 'shapes' && general.displayAsHex ? -10 : 5

    // used to nudge/move some of the labels for better readability
    if (nudges[abbr] && false === displayAsHex) {
      x += nudges[abbr][0]
      y += nudges[abbr][1]
    }

    if (!callout) {
      return (
        <g transform={`translate(${centroid})`} tabIndex={-1}>
          <text
            x={x}
            y={y}
            fontSize={isMobileStateLabelViewport(vizViewport) ? 16 : 13}
            fontWeight={900}
            strokeWidth='1'
            paintOrder='stroke'
            stroke={strokeColor}
            style={{ fill: textColor }}
            textAnchor='middle'
          >
            {abbr.substring(3)}
          </text>
        </g>
      )
    }

    const connector = (
      <line
        key={`${abbr}-callout-line`}
        opacity={connectors ? connectorOpacity : undefined}
        x1={centroid[0]}
        y1={centroid[1]}
        x2={callout.lineEnd[0]}
        y2={callout.lineEnd[1]}
        stroke='rgba(0,0,0,.5)'
        strokeWidth={1}
      />
    )
    if (connectors) connectors.push(connector)

    return (
      <g tabIndex={-1}>
        {!connectors && connector}
        <text
          x={4}
          strokeWidth='0'
          stroke={APP_FONT_COLOR}
          fontSize={calloutFontSize}
          fontWeight={900}
          style={{ fill: textColor }}
          alignmentBaseline='middle'
          transform={`translate(${callout.lineEnd})`}
        >
          {abbr.substring(3)}
        </text>
      </g>
    )
  }

  return (
    <ErrorBoundary component='UsaMap'>
      <svg viewBox={SVG_VIEWBOX} role='img' aria-label={a11y}>
        {general.displayAsHex ? (
          <Mercator data={unitedStatesHex} scale={650} translate={[1600, 775]}>
            {({ features, projection }) => constructGeoJsx(features, projection)}
          </Mercator>
        ) : (
          <AlbersUsa data={focusedStates} translate={translate}>
            {({ features, projection }) => constructGeoJsx(features, projection)}
          </AlbersUsa>
        )}
        {annotations?.length > 0 && (
          <Annotation.Draggable
            annotationViewBox={{ x: 0, y: 0, width: SVG_WIDTH, height: SVG_HEIGHT }}
            onDragStateChange={handleDragStateChange}
          />
        )}
      </svg>

      <FilterControls />

      <TerritoriesSection territories={territories} logo={logo} config={config} territoriesData={territoriesData} />
    </ErrorBoundary>
  )
}

export default UsaMap
