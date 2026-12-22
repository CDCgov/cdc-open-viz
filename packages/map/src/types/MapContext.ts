import { DataRow, type MapConfig, type MapPosition } from './MapConfig'
import { type ViewPort } from '@cdc/core/types/ViewPort'
import { DimensionsType } from '@cdc/core/types/Dimensions'
import { VizFilter } from '@cdc/core/types/VizFilter'
import { MapRefInterface } from '../hooks/useProgrammaticMapTooltip'
import { MutableRefObject } from 'react'

export type MapContext = {
  container: HTMLElement | null
  selectedLocationId?: string
  currentViewport: ViewPort
  customNavigationHandler?: Function
  vizViewport?: ViewPort
  content: { geoName: string; keyedData: Record<string, any> }
  dimensions: DimensionsType
  displayDataAsText: string | number
  displayGeoName: (key: string, displayOverride?: string) => string
  filteredCountryCode: string
  filteredCountyCode: string
  filteredStateCode: string
  generateRuntimeData: (
    configObj: MapConfig,
    filters: VizFilter[],
    hash: number,
    test?: boolean
  ) => { [uid: string]: DataRow }
  geoClickHandler: (geoDisplayName: string, geoData: object) => void
  handleCircleClick: Function
  handleDragStateChange: Function
  isDraggingAnnotation: boolean
  isDashboard: boolean
  isEditor: boolean
  isFilterValueSupported: boolean
  bubbleLegendScale?: number
  useDynamicViewbox?: boolean
  loadConfig: (configObj: MapConfig) => void
  logo: string
  mapId: string
  position: MapPosition
  resetLegendToggles: Function
  runtimeFilters: Function
  runtimeLegend
  runtimeBubbleLegend
  hiddenDensitySeries?: string[]
  /** Runtime-only source schema; dashboard config.data may already contain filtered rows. */
  densitySourceColumns?: readonly string[]
  setParentConfig: Function
  setRuntimeData: Function
  setFilteredStateCountyCode: (stateCode: string, countyCode?: string) => void
  setSharedFilter?: Function
  clearSharedFilter?: (key: string) => void
  hasActiveSharedFilter?: boolean
  setSharedFilterValue: Function
  setConfig: (newState: MapConfig) => MapConfig
  config: MapConfig
  viewport: ViewPort
  statesToShow: string[]
  scale: number
  translate: [number, number]
  topoData: object
  runtimeData: Object[]
  geographyPreviewData?: DataRow[]
  tooltipId: string
  interactionLabel?: string
  handleSmallMultipleHover?: (geoId: string | null, yCoordinate?: number) => void
  mapRefForSync?: MutableRefObject<MapRefInterface | null>
}
