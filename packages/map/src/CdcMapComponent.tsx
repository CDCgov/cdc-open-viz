import {
  getLocationHighlighter,
  isLocationHighlighterEligible,
  buildLocationOptions
} from './helpers/locationHighlighter'
// Vendor
import React, { Suspense, lazy, useEffect, useRef, useId, useReducer, useContext, useMemo, useState } from 'react'
import 'whatwg-fetch'
import { Tooltip as ReactTooltip } from 'react-tooltip'
import parse from 'html-react-parser'
import 'react-tooltip/dist/react-tooltip.css'

// Core Components
import DataTable from '@cdc/core/components/DataTable'
import Filters from '@cdc/core/components/Filters'
import { VisualizationContainer, VisualizationContent } from '@cdc/core/components/Layout'
import MediaControls from '@cdc/core/components/MediaControls'
import SkipTo from '@cdc/core/components/elements/SkipTo'
import Title from '@cdc/core/components/ui/Title'
import Waiting from '@cdc/core/components/Waiting'
import Alert from '@cdc/core/components/Alert'
import FootnotesStandAlone from '@cdc/core/components/Footnotes/FootnotesStandAlone'
import { normalizePlaybackSecondsPerFrame } from '@cdc/core/components/PlaybackButton'
import { supportedStatesFipsCodes, supportedCounties } from './data/supported-geos'

// types
import { type MapConfig } from './types/MapConfig'
import { Datasets } from '@cdc/core/types/DataSet'

// Sass
import './css/main.css'
import './cdcMapComponent.styles.css'

// Core Helpers
import {
  isFilterHiddenByQuery,
  removeQueryParam,
  updateQueryParam,
  updateQueryParams
} from '@cdc/core/helpers/queryStringUtils'
import { generateRuntimeFilters } from './helpers/generateRuntimeFilters'
import { type MapReducerType, MapState } from './store/map.reducer'
import { addValuesToFilters } from '@cdc/core/helpers/addValuesToFilters'
import { hasVisibleVizFilters } from '@cdc/core/helpers/filterVisibility'
import { processMarkupVariables } from '@cdc/core/helpers/markupProcessor'
import { resolveCsvDownloadFileName } from '@cdc/core/components/DataTable/helpers/resolveCsvDownloadFileName'

// Map Helpers
import { addUIDs } from './helpers/addUIDs'
import { displayGeoName } from './helpers/displayGeoName'
import { formatLegendLocation } from './helpers/formatLegendLocation'
import { generateRuntimeLegendHash } from './helpers/generateRuntimeLegendHash'
import { getMapContainerClasses } from './helpers/getMapContainerClasses'
import { handleMapTabbing } from './helpers/handleMapTabbing'
import { navigationHandler } from './helpers/navigationHandler'
import { hashObj } from '@cdc/core/helpers/hashObj'
import { applyLegendToRow } from './helpers/applyLegendToRow'
import { getPatternForRow } from './helpers/getPatternForRow'
import { generateRuntimeLegend, type GeneratedLegend } from './helpers/generateRuntimeLegend'
import generateRuntimeData, {
  generateBubbleLayerRuntimeData,
  rowMatchesRuntimeFilters
} from './helpers/generateRuntimeData'
import { reloadURLData } from './helpers/urlDataHelpers'
import { observeMapSvgLoaded } from './helpers/mapObserverHelpers'
import {
  shouldShowDataTable,
  filterCountyTableRuntimeDataByStateCode,
  prepareBubbleMapDataTable
} from './helpers/dataTableHelpers'
import { prepareSmallMultiplesDataTable } from './helpers/smallMultiplesHelpers'
import { normalizeDotDensityLegend, withDotDensityColumns } from './helpers/dotDensityConfig'
import { getConfiguredBubbleLayers, getMapRuntimeGeoColumnName, mapConfigForBubbleLayer } from './helpers/bubbleLayers'
import {
  DEFAULT_TIME_PLAYBACK_NOTE,
  getTimePlaybackEligibility,
  projectTimePlaybackFrame
} from './helpers/timePlayback'

// Child Components
import Annotation from './components/Annotation'
import ConfigContext, { MapDispatchContext } from './context'
import Error from './components/EditorPanel/components/Error'
import Legend from './components/Legend'
import MapContainer from './components/MapContainer'
import NavigationMenu from './components/NavigationMenu'
import LocationHighlighter from './components/LocationHighlighter'
import { getLocationLinks, hasLocationLinkColumn } from './helpers/locationLinks'
import TimePlaybackControls from './components/TimePlaybackControls'

// hooks
import { useLocationHighlighterData } from './hooks/useLocationHighlighterData'
import useResizeObserver from './hooks/useResizeObserver'
import useLegendMemo from './hooks/useLegendMemo'
import usePrefersReducedMotion from '@cdc/core/hooks/usePrefersReducedMotion'
import { LegendMemoProvider } from './context/LegendMemoContext'
import { VizFilter } from '@cdc/core/types/VizFilter'
import { getInitialState, mapReducer } from './store/map.reducer'
import defaults from './data/initial-state'
import { applyConfigDefaults } from '@cdc/core/helpers/applyConfigDefaults'
import EditorContext from '@cdc/core/contexts/EditorContext'
import MapActions from './store/map.actions'
import cloneDeep from 'lodash/cloneDeep'
import { cloneConfig } from '@cdc/core/helpers/cloneConfig'
import useModal from './hooks/useModal'
import { publishAnalyticsEvent } from '@cdc/core/helpers/metrics/helpers'
import { getVizTitle, getVizSubType } from '@cdc/core/helpers/metrics/utils'
import { ENABLE_CHART_MAP_TP5_TREATMENT } from '@cdc/core/helpers/constants'
import CalloutFlag from '@cdc/core/assets/callout-flag.svg?url'
import { useQueryParamsListener } from '@cdc/core/hooks/useQueryParamsListener'
import { SVG_WIDTH } from './helpers/constants'
import {
  getMissingRequiredMapFields,
  getMapDensitySourceColumns,
  type MissingRequiredMapField
} from './helpers/getMissingRequiredMapFields'
const EditorPanel = lazy(() => import('./components/EditorPanel'))

type CdcMapComponent = {
  config: MapConfig
  /** Internal: the wrapper already migrated and hydrated this config. */
  configIsPrepared?: boolean
  isEditor?: boolean
  isDashboard?: boolean
  link?: string
  logo?: string
  navigationHandler: Function
  setSharedFilter: Function
  clearSharedFilter?: (key: string) => void
  hasActiveSharedFilter?: boolean
  setSharedFilterValue: Function
  setConfig?: Function
  loadConfig?: Function
  datasets?: Datasets
  interactionLabel: string
}

const CdcMapComponent: React.FC<CdcMapComponent> = ({
  config: configObj,
  configIsPrepared = false,
  navigationHandler: customNavigationHandler,
  isDashboard = false,
  isEditor = false,
  logo = '',
  setSharedFilter,
  clearSharedFilter,
  hasActiveSharedFilter = false,
  setSharedFilterValue,
  link,
  setConfig: setParentConfig,
  loadConfig,
  datasets,
  interactionLabel = 'no link provided'
}) => {
  const normalizedConfig = normalizeDotDensityLegend(configObj)
  const effectiveConfig = configIsPrepared ? normalizedConfig : applyConfigDefaults(normalizedConfig, defaults)
  const initialState = getInitialState({ ...effectiveConfig, ...(configObj.data ? { data: configObj.data } : {}) })

  const [mapState, dispatch] = useReducer<MapReducerType<MapState, MapActions>>(mapReducer, initialState as MapState)

  const {
    loading,
    displayPanel,
    runtimeData,
    runtimeFilters,
    runtimeLegend,
    runtimeBubbleLegend,
    hiddenDensitySeries,
    config,
    modal,
    accessibleStatus,
    filteredCountryCode,
    filteredCountyCode,
    filteredStateCode,
    position,
    scale,
    translate,
    projection,
    statesToShow,
    requiredColumns,
    topoData,
    coveLoadedHasRan,
    isDraggingAnnotation
  } = mapState

  const timePlaybackEligibility = useMemo(
    () => getTimePlaybackEligibility(config, runtimeFilters),
    [config, runtimeFilters]
  )
  const playbackFilterColumn = timePlaybackEligibility.eligible ? config.timePlayback?.column : undefined
  const previewRuntimeFilters = useMemo(
    () =>
      playbackFilterColumn
        ? runtimeFilters.filter(filter => filter.columnName !== playbackFilterColumn)
        : runtimeFilters,
    [playbackFilterColumn, runtimeFilters]
  )
  const playbackFrames = timePlaybackEligibility.frames
  const initialTimeFrameIndex = timePlaybackEligibility.eligible
    ? Math.max(
        0,
        playbackFrames.findIndex(frame => String(frame) === String(timePlaybackEligibility.initialFrame))
      )
    : 0
  const [selectedLocationId, setSelectedLocationId] = useState('')
  const [timeFrameIndex, setTimeFrameIndex] = useState<number | null>(null)
  const [isTimePlaybackPlaying, setIsTimePlaybackPlaying] = useState(false)
  const [hasTimePlaybackStarted, setHasTimePlaybackStarted] = useState(false)
  const prefersReducedMotion = usePrefersReducedMotion()
  const resolvedTimeFrameIndex = timePlaybackEligibility.eligible
    ? Math.min(timeFrameIndex ?? initialTimeFrameIndex, playbackFrames.length - 1)
    : 0
  const currentTimeFrame = playbackFrames[resolvedTimeFrameIndex]
  const playbackFrameData = useMemo(
    () =>
      timePlaybackEligibility.eligible
        ? projectTimePlaybackFrame(
            timePlaybackEligibility.filteredData,
            config.timePlayback?.column ?? '',
            currentTimeFrame
          )
        : configObj.data,
    [
      config.timePlayback?.column,
      configObj.data,
      currentTimeFrame,
      timePlaybackEligibility.eligible,
      timePlaybackEligibility.filteredData
    ]
  )
  const geographyPreviewData = useMemo(() => {
    if (!isEditor || config.general.geoType !== 'world' || !playbackFrameData) return undefined
    return previewRuntimeFilters.length
      ? playbackFrameData.filter(row => rowMatchesRuntimeFilters(row, previewRuntimeFilters))
      : playbackFrameData
  }, [isEditor, config.general.geoType, playbackFrameData, previewRuntimeFilters])
  const playbackTableData = useMemo(() => {
    if (!timePlaybackEligibility.eligible) return undefined

    const tableRows = playbackFrames.flatMap(frame =>
      projectTimePlaybackFrame(timePlaybackEligibility.filteredData, config.timePlayback?.column ?? '', frame)
    )
    addUIDs({ ...config, data: tableRows }, getMapRuntimeGeoColumnName(config))

    return tableRows.filter(row => config.table.showNonGeoData || row.uid)
  }, [config, playbackFrames, timePlaybackEligibility.eligible, timePlaybackEligibility.filteredData])
  const playbackSignature = useMemo(
    () =>
      hashObj({
        eligible: timePlaybackEligibility.eligible,
        frames: playbackFrames,
        filteredData: timePlaybackEligibility.filteredData
      }),
    [playbackFrames, timePlaybackEligibility.eligible, timePlaybackEligibility.filteredData]
  )

  const editorContext = useContext(EditorContext)

  const setConfig = (newMapConfig: MapConfig): void => {
    const normalized = normalizeDotDensityLegend(newMapConfig)
    dispatch({ type: 'SET_CONFIG', payload: normalized })
    if (isEditor && !isDashboard) {
      editorContext.setTempConfig(normalized)
    }
  }

  const synchronizedConfig = useRef({
    data: configObj.data,
    dataMetadata: configObj.dataMetadata,
    configIsPrepared,
    filtersHash: hashObj(configObj.filters)
  })
  useEffect(() => {
    const previous = synchronizedConfig.current
    if (
      previous.data === configObj.data &&
      previous.dataMetadata === configObj.dataMetadata &&
      previous.configIsPrepared === configIsPrepared
    )
      return

    const filtersHash = hashObj(configObj.filters)
    synchronizedConfig.current = {
      data: configObj.data,
      dataMetadata: configObj.dataMetadata,
      configIsPrepared,
      filtersHash
    }
    const configClone = normalizeDotDensityLegend(cloneConfig(configObj))
    const effectiveConfig = configIsPrepared ? configClone : applyConfigDefaults(configClone, defaults)
    // Refresh data/metadata without reapplying load defaults. Explicit incoming filter changes still win.
    const _newConfig = {
      ...effectiveConfig,
      filters: filtersHash === previous.filtersHash ? config.filters : effectiveConfig.filters
    }
    if (configObj.data) {
      _newConfig.data = configObj.data
    }
    setConfig(_newConfig)
  }, [configObj.data, configObj.dataMetadata, configIsPrepared]) // eslint-disable-line

  const _setRuntimeData = (data: any) => {
    const _newFilters = addValuesToFilters(data, [])
    setConfig({ ...config, filters: _newFilters })
    if (config) {
      dispatch({ type: 'SET_RUNTIME_DATA', payload: data })
    } else {
      dispatch({ type: 'SET_RUNTIME_FILTERS', payload: data })
    }
  }

  const setFilters = (filters: VizFilter[]) => {
    const filterCopy = cloneDeep(filters)
    if (config.general.showStateDropdown) {
      const [stateFilter, countyFilter] = filterCopy.filter(
        f => f.staticFilter && ['state', 'county'].includes(f.columnName)
      )
      const stateCode = (stateFilter?.active as string) || ''
      const countyCode = (countyFilter?.active as string) || ''

      setFilteredStateCountyCode(stateCode, countyCode)
      if (countyFilter) filterCopy.pop() // remove county filter
      filterCopy.pop() // remove state filter
    }
    const playbackColumn = timePlaybackEligibility.eligible ? config.timePlayback?.column : undefined
    const preservedTimeFilters = playbackColumn
      ? config.filters.filter(filter => filter.columnName === playbackColumn)
      : []
    _setRuntimeData([...filterCopy, ...preservedTimeFilters])
  }

  useEffect(() => {
    setTimeFrameIndex(timePlaybackEligibility.eligible ? initialTimeFrameIndex : null)
    setIsTimePlaybackPlaying(false)
    setHasTimePlaybackStarted(false)
  }, [initialTimeFrameIndex, playbackSignature, timePlaybackEligibility.eligible])

  useEffect(() => {
    if (!timePlaybackEligibility.eligible || !isTimePlaybackPlaying) return

    const secondsPerFrame = normalizePlaybackSecondsPerFrame(config.timePlayback?.secondsPerFrame)
    if (secondsPerFrame === 0) {
      setTimeFrameIndex(playbackFrames.length - 1)
      setIsTimePlaybackPlaying(false)
      return
    }

    const timer = window.setInterval(() => {
      setTimeFrameIndex(currentIndex => {
        const index = currentIndex ?? initialTimeFrameIndex
        if (index >= playbackFrames.length - 1) {
          setIsTimePlaybackPlaying(false)
          return index
        }
        const nextIndex = index + 1
        if (nextIndex >= playbackFrames.length - 1) setIsTimePlaybackPlaying(false)
        return nextIndex
      })
    }, secondsPerFrame * 1000)

    return () => window.clearInterval(timer)
  }, [
    config.timePlayback?.secondsPerFrame,
    initialTimeFrameIndex,
    isTimePlaybackPlaying,
    playbackFrames.length,
    timePlaybackEligibility.eligible
  ])

  // Refs
  const innerContainerRef = useRef<HTMLDivElement | null>(null)
  const legendRef = useRef(null)
  const mapSvg = useRef(null)
  const tooltipRef = useRef(null)
  const [bubbleLegendScale, setBubbleLegendScale] = useState(1)

  // Legend memo hook
  const {
    legendMemo,
    legendSpecialClassLastMemo,
    bubbleLegendMemo,
    bubbleLegendSpecialClassLastMemo,
    getBubbleLegendMemo,
    getBubbleLegendSpecialClassLastMemo
  } = useLegendMemo()

  // IDs
  const imageId = useMemo(() => `download-id-${Math.random().toString(36).substring(2, 11)}`, [])
  const legendId = useId()
  const mapId = useId()
  const tooltipId = 'tooltipId'

  // hooks
  const { currentViewport, vizViewport, dimensions, container, outerContainerRef } = useResizeObserver(
    isEditor,
    config.showEditorPanel
  )

  useEffect(() => {
    const mapContainer = mapSvg.current as HTMLElement | null
    const svg = mapContainer?.querySelector('svg[viewBox]') as SVGSVGElement | null
    const renderedMapSvgWidth = svg?.getBoundingClientRect().width ?? mapContainer?.getBoundingClientRect().width ?? 0
    const nextScale = renderedMapSvgWidth > 0 ? renderedMapSvgWidth / SVG_WIDTH : 1

    setBubbleLegendScale(currentScale => (Math.abs(currentScale - nextScale) > 0.001 ? nextScale : currentScale))
  }, [
    currentViewport,
    dimensions,
    runtimeData,
    config.general.geoType,
    config.general.showSidebar,
    config.legend.position
  ])

  useEffect(() => {
    if (!mapSvg.current || coveLoadedHasRan) return
    return observeMapSvgLoaded(mapSvg, config, coveLoadedHasRan, dispatch)
  }, [config, loading, runtimeData, coveLoadedHasRan])

  useEffect(() => {
    // UID
    const bubbleLayers = getConfiguredBubbleLayers(config)
    const geoColName = getMapRuntimeGeoColumnName(config)
    const hasConfiguredBubbleLayerData = bubbleLayers.length > 0
    if (config.data && geoColName && geoColName !== config.data.fromColumn) {
      addUIDs(config, geoColName)
    }

    // Filters
    const visibleConfigFilters = playbackFilterColumn
      ? config.filters.filter(filter => filter.columnName !== playbackFilterColumn)
      : config.filters
    const hashFilters = hashObj(visibleConfigFilters)
    let filters: VizFilter[]

    if (visibleConfigFilters?.length && hashFilters !== runtimeFilters.fromHash) {
      filters = generateRuntimeFilters(
        { ...config, data: configObj.data, filters: visibleConfigFilters },
        hashFilters,
        previewRuntimeFilters
      )

      if (filters) {
        filters.forEach((filter: VizFilter, index: number) => {
          if (isFilterHiddenByQuery(filter)) {
            filters[index].showDropdown = false
          }
        })
        dispatch({ type: 'SET_RUNTIME_FILTERS', payload: filters })
      }
    } else if (!visibleConfigFilters?.length && runtimeFilters.length) {
      dispatch({ type: 'SET_RUNTIME_FILTERS', payload: [] })
    }

    const hashLegend = generateRuntimeLegendHash(config, runtimeFilters)

    const hashData = hashObj({
      data: playbackFrameData,
      columns: config.columns,
      bubble: config.bubble,
      geoType: config.general.geoType,
      type: config.general.type,
      geo: config.columns.geo.name,
      primary: config.columns.primary.name,
      mapPosition: config.mapPosition,
      map: config.map,
      table: config.table,
      currentTimeFrame,
      ...(filters || previewRuntimeFilters)
    })

    // Data
    if (hashData !== runtimeData?.fromHash && (config.data?.fromColumn || hasConfiguredBubbleLayerData)) {
      const isCategoryLegend = config?.legend?.type === 'category'
      const newRuntimeData = generateRuntimeData(
        { ...config, data: playbackFrameData ?? [] },
        filters || previewRuntimeFilters,
        hashData,
        isCategoryLegend,
        config.table.showNonGeoData
      )
      dispatch({ type: 'SET_RUNTIME_DATA', payload: newRuntimeData })
    } else {
      if (hashLegend !== runtimeLegend?.fromHash && undefined === runtimeData?.init) {
        const legend = generateRuntimeLegend(
          {
            ...config,
            legend: { ...config.legend, unified: config.smallMultiples?.mode ? true : config.legend?.unified }
          },
          runtimeData,
          hashLegend,
          setConfig,
          runtimeFilters,
          legendMemo,
          legendSpecialClassLastMemo
        )
        dispatch({ type: 'SET_RUNTIME_LEGEND', payload: legend })
      }
    }
  }, [
    config,
    configObj.data,
    currentTimeFrame,
    playbackFrameData,
    playbackFilterColumn,
    previewRuntimeFilters,
    runtimeFilters
  ])

  useEffect(() => {
    const legendConfig = timePlaybackEligibility.eligible
      ? {
          ...config,
          data: timePlaybackEligibility.filteredData.map(row => ({ ...row })),
          legend: { ...config.legend, unified: true }
        }
      : {
          ...config,
          data: configObj.data,
          legend: { ...config.legend, unified: config.smallMultiples?.mode ? true : config.legend?.unified }
        }
    const hashLegend = generateRuntimeLegendHash(legendConfig, runtimeFilters)
    const legend = generateRuntimeLegend(
      legendConfig,
      runtimeData,
      hashLegend,
      setConfig,
      runtimeFilters,
      legendMemo,
      legendSpecialClassLastMemo
    )
    dispatch({ type: 'SET_RUNTIME_LEGEND', payload: legend })

    const bubbleLayers = getConfiguredBubbleLayers(config)
    if (bubbleLayers.length) {
      const bubbleLegends = bubbleLayers.map((layer, index) => {
        const baseBubbleConfig = mapConfigForBubbleLayer({ ...config, data: configObj.data }, layer)
        const hashBubbleLegend = hashObj({
          bubbleLayer: layer,
          data: config.data,
          ...runtimeFilters
        })

        // Size-only layers have no data column to classify by — skip classification
        // entirely so the color legend stays empty instead of grouping on `undefined`.
        if (!baseBubbleConfig.columns.primary.name) {
          const emptyLegend: GeneratedLegend = {
            fromHash: hashBubbleLegend ?? 0,
            runtimeDataHash: runtimeFilters?.fromHash ?? 0,
            items: []
          }
          return emptyLegend
        }

        const bubbleLayerRuntimeData = generateBubbleLayerRuntimeData(
          { ...config, data: configObj.data },
          layer,
          runtimeFilters,
          hashBubbleLegend
        )
        const bubbleConfigObj = {
          ...baseBubbleConfig,
          data: Object.values(bubbleLayerRuntimeData ?? {}),
          legend: {
            ...baseBubbleConfig.legend,
            unified: layer.legend?.unified === true
          }
        }
        return (
          generateRuntimeLegend(
            bubbleConfigObj,
            bubbleLayerRuntimeData,
            hashBubbleLegend,
            setConfig,
            runtimeFilters,
            getBubbleLegendMemo(index),
            getBubbleLegendSpecialClassLastMemo(index)
          ) ?? []
        )
      })
      dispatch({ type: 'SET_RUNTIME_BUBBLE_LEGEND', payload: bubbleLegends })
    } else {
      dispatch({ type: 'SET_RUNTIME_BUBBLE_LEGEND', payload: [] })
    }
  }, [runtimeData, config, runtimeFilters, timePlaybackEligibility, configObj.data])

  useEffect(() => {
    if (!isDashboard) {
      reloadURLData(config, setConfig)
    }
  }, [JSON.stringify(config.filters)])

  const { general, tooltips, table, columns } = config
  const { subtext = '', geoType, showDownloadImgButton, showDownloadPdfButton, headerColor, introText } = general
  const { closeModal } = useModal()

  let title = config.general.title
  let processedSuperTitle = general.superTitle
  let processedSubtext = subtext
  let processedTimePlaybackNote = config.timePlayback?.note ?? DEFAULT_TIME_PLAYBACK_NOTE
  let processedIntroText = introText
  let processedFootnotes = general.footnotes

  // Process markup variables if enabled
  if (config.enableMarkupVariables && config.markupVariables?.length > 0) {
    // Combine viz filters with dashboard filters for markup processing
    const combinedFilters = [...(config.filters || []), ...(config.dashboardFilters || [])]

    const markupOptions = {
      isEditor,
      filters: combinedFilters,
      locale: config.locale,
      dataMetadata: config.dataMetadata
    }

    if (title) {
      title = processMarkupVariables(title, config.data || [], config.markupVariables, markupOptions).processedContent
    }
    if (general.superTitle) {
      processedSuperTitle = processMarkupVariables(
        general.superTitle,
        config.data || [],
        config.markupVariables,
        markupOptions
      ).processedContent
    }
    if (subtext) {
      processedSubtext = processMarkupVariables(
        subtext,
        config.data || [],
        config.markupVariables,
        markupOptions
      ).processedContent
    }
    if (processedTimePlaybackNote) {
      processedTimePlaybackNote = processMarkupVariables(
        processedTimePlaybackNote,
        config.data || [],
        config.markupVariables,
        markupOptions
      ).processedContent
    }
    if (introText) {
      processedIntroText = processMarkupVariables(
        introText,
        config.data || [],
        config.markupVariables,
        markupOptions
      ).processedContent
    }
    if (general.footnotes) {
      processedFootnotes = processMarkupVariables(
        general.footnotes,
        config.data || [],
        config.markupVariables,
        markupOptions
      ).processedContent
    }
  }

  if (isEditor) {
    if (!title || title === '') title = 'Map Title'
  }

  if (!table.label || table.label === '') table.label = 'Data Table'
  const mapDataTableIsRendered = shouldShowDataTable(config, table, general, loading)
  const mapDataConfig = config.dataKey ? datasets?.[config.dataKey] : undefined
  const mediaFilenameFallback = resolveCsvDownloadFileName({
    config,
    dataConfig: mapDataConfig,
    vizTitle: general.title
  }).replace(/\.csv$/i, '')
  const isTp5Treatment = ENABLE_CHART_MAP_TP5_TREATMENT && config.visual?.tp5Treatment

  const sharedTitleProps = {
    title,
    superTitle: processedSuperTitle,
    titleStyle: isTp5Treatment ? 'small' : general.titleStyle,
    config
  }

  const showDownloadOnlyTitle =
    Boolean(config.general.title?.trim()) &&
    general.showTitle === false &&
    general.includeTitleInDownload === true &&
    general.showDownloadImgButton === true

  const mapTitle = (
    <Title
      {...sharedTitleProps}
      showTitle={general.showTitle}
      classes={['map-title', general.showTitle === true ? 'visible' : 'hidden', `${headerColor}`]}
    />
  )

  const downloadOnlyMapTitle = showDownloadOnlyTitle ? (
    <div hidden data-download-only data-download-owner={imageId}>
      <Title {...sharedTitleProps} showTitle={true} classes={['map-title', 'visible', `${headerColor}`]} />
    </div>
  ) : null

  const mapTitleContent = (
    <>
      {mapTitle}
      {downloadOnlyMapTitle}
    </>
  )

  const STATE_CODE = 'state-code'
  const COUNTY_CODE = 'county-code'
  const setFilteredStateCountyCode = (stateCode: string, countyCode?: string) => {
    const stateCodePattern = /^\d\d$/
    const normalizedStateCode = stateCodePattern.test(stateCode) ? stateCode : ''
    let _countyCode = ''
    if (countyCode) {
      const countyCodePattern = /^\d{5}$/
      _countyCode = countyCodePattern.test(countyCode) ? countyCode : ''
    }
    if (!normalizedStateCode) {
      updateQueryParams({ [STATE_CODE]: '', [COUNTY_CODE]: '' })
    } else {
      updateQueryParams({ [STATE_CODE]: normalizedStateCode, [COUNTY_CODE]: _countyCode })
    }
  }

  const setFilteredStateCodeFromQuery = ({
    [STATE_CODE]: stateCode,
    [COUNTY_CODE]: countyCode
  }: Record<string, string>) => {
    dispatch({ type: 'SET_FILTERED_STATE_COUNTY_CODE', payload: { stateCode, countyCode } })
  }

  useQueryParamsListener([STATE_CODE, COUNTY_CODE], setFilteredStateCodeFromQuery)

  const densitySourceColumns = useMemo(
    () => getMapDensitySourceColumns({ data: config.data, dataKey: config.dataKey }, datasets),
    [config.data, config.dataKey, datasets]
  )

  const locationLinks = getLocationLinks(config)
  const highlighterSettings = getLocationHighlighter(config)
  const locationHighlighterData = useLocationHighlighterData({
    config,
    runtimeData,
    sourceData: playbackFrameData ?? [],
    runtimeFilters: previewRuntimeFilters
  })
  const highlightedLocationId =
    isLocationHighlighterEligible(config) &&
    highlighterSettings.enabled &&
    highlighterSettings.highlightSelectedLocation &&
    locationHighlighterData &&
    buildLocationOptions(locationHighlighterData.config, locationHighlighterData.runtimeData).some(
      option => option.id === selectedLocationId
    )
      ? selectedLocationId
      : ''

  const mapProps = {
    selectedLocationId: highlightedLocationId,
    setParentConfig,
    container,
    content: modal,
    currentViewport,
    vizViewport,
    customNavigationHandler,
    dimensions,
    filteredCountryCode,
    filteredCountyCode,
    filteredStateCode,
    isDashboard,
    isEditor,
    bubbleLegendScale,
    logo,
    mapId,
    position,
    projection,
    runtimeData,
    geographyPreviewData,
    runtimeFilters,
    runtimeLegend,
    runtimeBubbleLegend,
    hiddenDensitySeries,
    densitySourceColumns,
    scale,
    setConfig,
    setFilteredStateCountyCode,
    setSharedFilter,
    clearSharedFilter,
    hasActiveSharedFilter,
    setSharedFilterValue,
    config,
    statesToShow,
    tooltipId,
    tooltipRef,
    topoData,
    translate,
    isDraggingAnnotation,
    loadConfig,
    interactionLabel
  }

  // Memoize data table preparation and county filtering to avoid recomputing on unrelated renders.
  const { dataTableConfig, dataTableColumns, dataTableRuntimeData } = useMemo(() => {
    let preparedConfig = timePlaybackEligibility.eligible ? { ...config, data: playbackTableData ?? [] } : config
    let preparedColumns = columns
    let preparedRuntimeData = timePlaybackEligibility.eligible ? playbackTableData ?? [] : runtimeData

    if (config.smallMultiples?.mode) {
      const prepared = prepareSmallMultiplesDataTable(config, columns, runtimeData)
      preparedConfig = prepared.config
      preparedColumns = prepared.columns
      preparedRuntimeData = prepared.runtimeData
    }

    const preparedBubbleTable = prepareBubbleMapDataTable(preparedConfig, preparedColumns, preparedRuntimeData)
    preparedConfig = preparedBubbleTable.config
    preparedColumns = preparedBubbleTable.columns
    preparedRuntimeData = preparedBubbleTable.runtimeData
    preparedConfig = withDotDensityColumns(preparedConfig)
    preparedColumns = preparedConfig.columns

    if (config.general.geoType === 'us-county' && filteredStateCode) {
      preparedRuntimeData = filterCountyTableRuntimeDataByStateCode(
        preparedRuntimeData,
        filteredStateCode,
        preparedConfig
      )
    }

    return {
      dataTableConfig: preparedConfig,
      dataTableColumns: preparedColumns,
      dataTableRuntimeData: preparedRuntimeData
    }
  }, [config, columns, runtimeData, filteredStateCode, playbackTableData, timePlaybackEligibility.eligible])

  if (!config.data) return <></>

  const tabId = handleMapTabbing(config, loading, legendId)

  // this only shows in Dashboard config mode and only if Show Table is also set
  const tableLink = (
    <a
      href={`#data-table-${config.dataKey}`}
      className='margin-left-href'
      onClick={() => {
        publishAnalyticsEvent({
          vizType: config.type,
          vizSubType: getVizSubType(config),
          eventType: `link_to_data_table_click`,
          eventAction: 'click',
          eventLabel: `${interactionLabel}`,
          vizTitle: getVizTitle(config),
          specifics: `table: #data-table-${config.dataKey}`
        })
      }}
    >
      {config.dataKey} (Go to Table)
    </a>
  )

  const applyStateFilter = (config: MapConfig): MapConfig => {
    if (config.general.showStateDropdown && config.general.geoType === 'us-county') {
      const stateFilter: VizFilter = {
        columnName: 'state',
        label: 'Select Location',
        filterStyle: 'dropdown',
        labels: supportedStatesFipsCodes,
        values: Object.keys(supportedStatesFipsCodes),
        resetLabel: 'United States',
        staticFilter: true,
        active: filteredStateCode
      }
      let countyFilter: VizFilter | undefined
      if (filteredStateCode) {
        const counties = Object.keys(supportedCounties).filter(countyCode => countyCode.startsWith(filteredStateCode))
        countyFilter = {
          columnName: 'county',
          label: 'Select County',
          filterStyle: 'dropdown',
          labels: supportedCounties,
          values: counties,
          resetLabel: 'All Counties',
          staticFilter: true,
          active: filteredCountyCode
        }
      }
      return {
        ...config,
        filters: [...(config.filters || []), stateFilter, ...(countyFilter ? [countyFilter] : [])]
      }
    }
    return config
  }

  const showLocationHighlighter = isLocationHighlighterEligible(config) && highlighterSettings.enabled

  const locationHighlighter =
    showLocationHighlighter && locationHighlighterData ? (
      <LocationHighlighter
        config={locationHighlighterData.config}
        runtimeData={locationHighlighterData.runtimeData}
        sourceData={locationHighlighterData.sourceData}
        runtimeFilters={locationHighlighterData.runtimeFilters}
        isEditor={isEditor}
        onSelectionChange={setSelectedLocationId}
      />
    ) : null

  const missingRequiredMapFields = getMissingRequiredMapFields(config, datasets)
  const shouldRenderMap = !isEditor || missingRequiredMapFields.length === 0

  const revealRequiredMapField = ({ target, subsectionTarget }: MissingRequiredMapField) => {
    const revealTarget = () => {
      if (target === 'map-dot-density-count') {
        const densityButton = container?.querySelector<HTMLElement>("[data-required-field-section='map-dot-density']")
        if (densityButton?.getAttribute('aria-expanded') !== 'true') densityButton?.click()
        window.requestAnimationFrame(() =>
          container?.querySelector<HTMLElement>("[data-required-field-control='map-dot-density-count']")?.focus()
        )
        return
      }
      const columnsButton = container?.querySelector<HTMLElement>("[data-required-field-section='map-columns']")
      if (columnsButton?.getAttribute('aria-expanded') !== 'true') columnsButton?.click()

      window.requestAnimationFrame(() => {
        const subsectionButton = subsectionTarget
          ? container?.querySelector<HTMLElement>(`[data-required-field-subsection='${subsectionTarget}']`)
          : null
        if (subsectionButton?.getAttribute('aria-expanded') !== 'true') subsectionButton?.click()

        window.requestAnimationFrame(() => {
          const fieldControl = container?.querySelector<HTMLElement>(`[data-required-field-control='${target}']`)
          fieldControl?.focus()
          fieldControl?.scrollIntoView?.({ block: 'nearest' })
        })
      })
    }

    const collapsedEditorToggle = container?.querySelector<HTMLButtonElement>('.editor-panel__toggle.collapsed')
    if (collapsedEditorToggle) {
      collapsedEditorToggle.click()
      window.requestAnimationFrame(revealTarget)
    } else {
      revealTarget()
    }
  }

  const filterConfig = applyStateFilter(
    playbackFilterColumn
      ? { ...config, filters: config.filters.filter(filter => filter.columnName !== playbackFilterColumn) }
      : config
  )

  const handleTimePlayback = () => {
    setHasTimePlaybackStarted(true)
    if (resolvedTimeFrameIndex >= playbackFrames.length - 1) {
      setTimeFrameIndex(0)
      setIsTimePlaybackPlaying(true)
      return
    }
    setIsTimePlaybackPlaying(current => !current)
  }

  const handleTimeScrub = (frameIndex: number) => {
    setHasTimePlaybackStarted(true)
    setIsTimePlaybackPlaying(false)
    setTimeFrameIndex(Math.max(0, Math.min(frameIndex, playbackFrames.length - 1)))
  }

  return (
    <LegendMemoProvider
      legendMemo={legendMemo}
      legendSpecialClassLastMemo={legendSpecialClassLastMemo}
      bubbleLegendMemo={bubbleLegendMemo}
      bubbleLegendSpecialClassLastMemo={bubbleLegendSpecialClassLastMemo}
      getBubbleLegendMemo={getBubbleLegendMemo}
      getBubbleLegendSpecialClassLastMemo={getBubbleLegendSpecialClassLastMemo}
    >
      <ConfigContext.Provider value={mapProps}>
        <MapDispatchContext.Provider value={dispatch}>
          <VisualizationContainer
            config={config}
            isEditor={isEditor}
            ref={outerContainerRef}
            currentViewport={currentViewport}
            imageId={imageId}
            editorPanel={
              isEditor ? (
                <Suspense fallback={null}>
                  <EditorPanel datasets={datasets} />
                </Suspense>
              ) : null
            }
          >
            {isEditor && missingRequiredMapFields.length > 0 && (
              <section className='map-required-fields-alerts' aria-label='Required map fields'>
                {missingRequiredMapFields.map(missingField => (
                  <Alert
                    key={missingField.target}
                    type='info'
                    message={
                      <span>
                        Missing field: <strong>{missingField.field}</strong>.{' '}
                        <button
                          type='button'
                          className='map-required-fields-alerts__link'
                          aria-label={`Open ${missingField.section} and focus ${missingField.field}`}
                          onClick={() => revealRequiredMapField(missingField)}
                        >
                          More information
                        </button>
                      </span>
                    }
                    showCloseButton={false}
                  />
                ))}
              </section>
            )}
            {requiredColumns?.length > 0 && (
              <Waiting requiredColumns={requiredColumns} className={displayPanel ? `waiting` : `waiting collapsed`} />
            )}
            {shouldRenderMap && !runtimeData.init && (general.type === 'navigation' || runtimeLegend) && (
              <VisualizationContent
                beforeContent={highlighterSettings.position === 'above' ? locationHighlighter : null}
                beforeFooter={highlighterSettings.position === 'below' ? locationHighlighter : null}
                innerClassName={[
                  'cdc-map-inner-container',
                  currentViewport,
                  config?.runtime?.editorErrorMessage.length > 0 ? 'type-map--has-error' : ''
                ]
                  .filter(Boolean)
                  .join(' ')}
                innerProps={{ ref: innerContainerRef }}
                bodyWrapClassName={isTp5Treatment ? 'cdc-callout d-flex flex-column' : ''}
                bodyClassName={[
                  !config.visual?.border || isTp5Treatment ? 'no-borders' : '',
                  config.visual?.border && !isTp5Treatment ? 'component--has-legacy-border' : '',
                  config.visual?.borderColorTheme ? 'component--has-border-color-theme' : '',
                  config.visual?.accent ? 'component--has-accent' : '',
                  config.visual?.background ? 'component--has-background' : '',
                  config.visual?.hideBackgroundColor ? 'component--hide-background-color' : '',
                  isTp5Treatment ? 'component--tp5-treatment' : ''
                ]
                  .filter(Boolean)
                  .join(' ')}
                filters={
                  hasVisibleVizFilters(filterConfig.filters) ? (
                    <Filters
                      config={filterConfig}
                      setFilters={setFilters}
                      dimensions={dimensions}
                      interactionLabel={interactionLabel}
                    />
                  ) : undefined
                }
                bodySubtext={
                  processedSubtext.length > 0 ? <p className='subtext cove-prose'>{parse(processedSubtext)}</p> : null
                }
                bodyAnnotations={config.annotations?.length > 0 ? <Annotation.Dropdown /> : null}
                bodyFooter={
                  <>
                    {isDashboard && config.table?.forceDisplay && config.table.showDataTableLink
                      ? tableLink
                      : link && link}

                    {mapDataTableIsRendered ? (
                      <DataTable
                        mapLinkSettings={
                          general.type === 'data'
                            ? {
                                enabled: hasLocationLinkColumn(config) && locationLinks.enableDataTableLinks,
                                target: general.navigationTarget
                              }
                            : undefined
                        }
                        columns={dataTableColumns}
                        config={dataTableConfig}
                        viewport={currentViewport}
                        dataConfig={mapDataConfig}
                        displayGeoName={(key, displayOverride) => displayGeoName(key, displayOverride, config.locale)}
                        expandDataTable={table.expanded}
                        formatLegendLocation={key =>
                          formatLegendLocation(key, dataTableRuntimeData?.[key]?.[dataTableConfig.columns.geo.name])
                        }
                        imageRef={imageId}
                        indexTitle={table.indexLabel || dataTableColumns.geo?.label}
                        innerContainerRef={innerContainerRef}
                        legendMemo={legendMemo}
                        legendSpecialClassLastMemo={legendSpecialClassLastMemo}
                        navigationHandler={navigationHandler}
                        outerContainerRef={outerContainerRef}
                        rawData={dataTableConfig.data}
                        runtimeData={dataTableRuntimeData}
                        runtimeLegend={runtimeLegend}
                        showDownloadImgButton={showDownloadImgButton}
                        showDownloadPdfButton={showDownloadPdfButton}
                        includeContextInDownload={config.general?.includeContextInDownload}
                        tabbingId={tabId}
                        tableTitle={table.label}
                        vizTitle={general.title}
                        applyLegendToRow={applyLegendToRow}
                        getPatternForRow={getPatternForRow}
                        wrapColumns={table.wrapColumns}
                        hasSubtextAbove={processedSubtext.length > 0}
                        interactionLabel={interactionLabel}
                      />
                    ) : (
                      (showDownloadImgButton || showDownloadPdfButton) && (
                        <div className='w-100 d-flex justify-content-end'>
                          <MediaControls.Section classes={['download-links', 'mt-4', 'mb-2']}>
                            {showDownloadImgButton && (
                              <MediaControls.DownloadLink
                                type='image'
                                title='Download Map as Image'
                                state={config}
                                elementToCapture={imageId}
                                interactionLabel={interactionLabel}
                                includeContextInDownload={config.general?.includeContextInDownload}
                                imageFilenameFallback={mediaFilenameFallback}
                              />
                            )}
                            {showDownloadPdfButton && (
                              <MediaControls.DownloadLink
                                type='pdf'
                                title='Download Map as PDF'
                                state={config}
                                elementToCapture={imageId}
                                interactionLabel={interactionLabel}
                                includeContextInDownload={config.general?.includeContextInDownload}
                                imageFilenameFallback={mediaFilenameFallback}
                              />
                            )}
                          </MediaControls.Section>
                        </div>
                      )
                    )}

                    {processedFootnotes && (
                      <section className='footnotes cove-prose pt-2 mt-4'>{parse(processedFootnotes)}</section>
                    )}
                  </>
                }
                header={isTp5Treatment ? null : mapTitleContent}
                messageIsIntroText={!!processedIntroText}
                message={processedIntroText ? <div className='cove-prose'>{parse(processedIntroText)}</div> : null}
              >
                <>
                  {isTp5Treatment && <img src={CalloutFlag} alt='' className='cdc-callout__flag' aria-hidden='true' />}
                  {isTp5Treatment && mapTitleContent}
                  {config?.runtime?.editorErrorMessage.length > 0 && <Error />}
                  <SkipTo skipId={tabId} skipMessage='Skip Over Map Container' />
                  {config?.annotations?.length > 0 && (
                    <SkipTo skipId={tabId} skipMessage={`Skip over annotations`} key={`skip-annotations`} />
                  )}

                  {timePlaybackEligibility.eligible && currentTimeFrame !== undefined && (
                    <TimePlaybackControls
                      currentFrame={currentTimeFrame}
                      frameIndex={resolvedTimeFrameIndex}
                      frames={playbackFrames}
                      isAtEnd={hasTimePlaybackStarted && resolvedTimeFrameIndex === playbackFrames.length - 1}
                      isAtLast={resolvedTimeFrameIndex === playbackFrames.length - 1}
                      isAtStart={resolvedTimeFrameIndex === 0}
                      isPlaying={isTimePlaybackPlaying}
                      isMobileLayout={currentViewport === 'xs' || currentViewport === 'xxs'}
                      note={processedTimePlaybackNote || undefined}
                      showPreviousNextButtons={config.timePlayback?.showPreviousNextButtons ?? true}
                      showSlider={config.timePlayback?.showSlider ?? true}
                      onNext={() => handleTimeScrub(resolvedTimeFrameIndex + 1)}
                      onPlayback={handleTimePlayback}
                      onPrevious={() => handleTimeScrub(resolvedTimeFrameIndex - 1)}
                      onScrub={handleTimeScrub}
                    />
                  )}

                  <div
                    role='region'
                    tabIndex={0}
                    className={[
                      ...getMapContainerClasses(config, modal, currentViewport),
                      timePlaybackEligibility.eligible ? 'map-time-playback-enabled' : '',
                      timePlaybackEligibility.eligible && prefersReducedMotion ? 'map-time-playback-reduced-motion' : ''
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onClick={e => closeModal(e, modal)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        closeModal(e, modal)
                      }
                    }}
                  >
                    <MapContainer
                      config={config}
                      modal={modal}
                      currentViewport={currentViewport}
                      geoType={geoType}
                      general={general}
                      logo={logo}
                      mapSvgRef={mapSvg}
                    />

                    {general.showSidebar && 'navigation' !== general.type && (
                      <Legend
                        bubbleLegendScale={bubbleLegendScale}
                        dimensions={dimensions}
                        ref={legendRef}
                        skipId={tabId}
                        containerWidthPadding={0}
                        currentViewport={currentViewport}
                        interactionLabel={interactionLabel}
                      />
                    )}
                  </div>

                  {'navigation' === general.type && (
                    <NavigationMenu
                      mapTabbingID={tabId}
                      displayGeoName={(key, displayOverride) => displayGeoName(key, displayOverride, config.locale)}
                      data={runtimeData}
                      options={general}
                      columns={config.columns}
                      navigationHandler={val => navigationHandler('_blank', val, customNavigationHandler)}
                    />
                  )}
                </>
              </VisualizationContent>
            )}

            <div aria-live='assertive' className='cdcdataviz-sr-only'>
              {accessibleStatus}
            </div>

            {!isDraggingAnnotation && 'hover' === tooltips.appearanceType && (
              <ReactTooltip
                id={`tooltip__${tooltipId}`}
                float={true}
                className={`tooltip tooltip-test`}
                style={{ background: `rgba(255,255,255, ${config.tooltips.opacity / 100})`, color: 'black' }}
              />
            )}
            <div
              ref={tooltipRef}
              id={`tooltip__${tooltipId}-canvas`}
              className='tooltip'
              style={{
                background: `rgba(255,255,255,${config.tooltips.opacity / 100})`,
                position: 'absolute',
                whiteSpace: 'nowrap',
                display: 'none' // can't use d-none here
              }}
            ></div>
            <FootnotesStandAlone
              config={config.footnotes}
              filters={config.filters?.filter(f => f.filterFootnotes)}
              markupVariables={config.markupVariables}
              enableMarkupVariables={config.enableMarkupVariables}
              data={config.data}
              dataMetadata={config.dataMetadata}
              footerClassName='cove-visualization__footnotes'
            />
          </VisualizationContainer>
        </MapDispatchContext.Provider>
      </ConfigContext.Provider>
    </LegendMemoProvider>
  )
}

export default CdcMapComponent
