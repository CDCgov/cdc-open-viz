import {
  CdcChart,
  CdcMap as CdcMapComponent,
  CdcDataBite,
  CdcWaffleChart,
  CdcMarkupInclude
} from './DashboardChildRenderers'
import { APIFilterDropdowns } from './DashboardFilters'
import DashboardSharedFilters from './DashboardFilters'
import DataTableStandAlone from '@cdc/core/components/DataTable/DataTableStandAlone'
import DataTransform from '@cdc/core/helpers/DataTransform'
import { Suspense } from 'react'
import { AnyVisualization } from '@cdc/core/types/Visualization'
import { DashboardState } from '../store/dashboard.reducer'

const transform = new DataTransform()

type DashboardEditorProps = {
  visualizationKey: string
  visualizationConfig: AnyVisualization
  _updateConfig: (config: any) => void
  isDebug?: boolean
  setSharedFilter?: Function
  clearSharedFilter?: (key: string) => void
  hasActiveSharedFilter?: (key: string) => boolean
  apiFilterDropdowns?: APIFilterDropdowns
  state: DashboardState
  interactionLabel: string
}

const DashboardEditorContent: React.FC<DashboardEditorProps> = ({
  visualizationKey,
  visualizationConfig,
  _updateConfig,
  isDebug,
  setSharedFilter,
  clearSharedFilter,
  hasActiveSharedFilter,
  apiFilterDropdowns,
  state,
  interactionLabel = ''
}) => {
  const setsSharedFilter =
    state.config.dashboard.sharedFilters &&
    state.config.dashboard.sharedFilters.filter(sharedFilter => sharedFilter.setBy === visualizationKey).length > 0
  const setSharedFilterValue = setsSharedFilter
    ? state.config.dashboard.sharedFilters.filter(sharedFilter => sharedFilter.setBy === visualizationKey)[0].active
    : undefined
  switch (visualizationConfig.type) {
    case 'chart': {
      const { data, dataDescription, formattedData, dataUrl } = visualizationConfig
      // Give chart settings usable rows while the dashboard's data layout is still being chosen.
      let editorConfig = visualizationConfig
      if (!dataUrl && !formattedData && dataDescription) {
        const sourceRows = data?.length ? transform.autoStandardize(data) ?? [] : []
        editorConfig = {
          ...visualizationConfig,
          formattedData: transform.developerStandardize(sourceRows, dataDescription) ?? sourceRows
        }
      }
      return (
        <CdcChart
          key={visualizationKey}
          config={editorConfig}
          isEditor={true}
          isDebug={isDebug}
          setConfig={_updateConfig}
          setSharedFilter={setsSharedFilter ? setSharedFilter : undefined}
          setSharedFilterValue={setSharedFilterValue}
          dashboardConfig={state.config}
          datasets={state.config.datasets}
          isDashboard={true}
        />
      )
    }
    case 'map':
      return (
        <CdcMapComponent
          key={visualizationKey}
          config={visualizationConfig}
          isEditor={true}
          isDebug={isDebug}
          setConfig={_updateConfig}
          setSharedFilter={setsSharedFilter ? setSharedFilter : undefined}
          clearSharedFilter={setsSharedFilter ? clearSharedFilter : undefined}
          hasActiveSharedFilter={
            setsSharedFilter && hasActiveSharedFilter ? hasActiveSharedFilter(visualizationKey) : false
          }
          setSharedFilterValue={setSharedFilterValue}
          isDashboard={true}
          showLoader={false}
          dashboardConfig={state.config}
          datasets={state.config.datasets}
          interactionLabel={interactionLabel}
        />
      )

    case 'data-bite':
      return (
        <CdcDataBite
          key={visualizationKey}
          config={{ ...visualizationConfig, newViz: true }}
          rawData={
            state.data?.[visualizationConfig.dataKey] ||
            state.config.datasets?.[visualizationConfig.dataKey]?.data ||
            []
          }
          isEditor={true}
          setConfig={_updateConfig}
          isDashboard={true}
          interactionLabel={interactionLabel}
        />
      )

    case 'waffle-chart':
      return (
        <CdcWaffleChart
          key={visualizationKey}
          config={visualizationConfig}
          rawData={
            state.data?.[visualizationConfig.dataKey] ||
            state.config.datasets?.[visualizationConfig.dataKey]?.data ||
            []
          }
          isEditor={true}
          setConfig={_updateConfig}
          isDashboard={true}
          interactionLabel={interactionLabel}
        />
      )

    case 'markup-include':
      return (
        <CdcMarkupInclude
          key={visualizationKey}
          config={visualizationConfig}
          rawData={
            state.data?.[visualizationConfig.dataKey] ||
            state.config.datasets?.[visualizationConfig.dataKey]?.data ||
            []
          }
          isEditor={true}
          setConfig={_updateConfig}
          isDashboard={true}
          datasets={state.config.datasets}
          interactionLabel={interactionLabel}
        />
      )

    case 'dashboardFilters':
      return (
        <DashboardSharedFilters
          isEditor={true}
          visualizationConfig={visualizationConfig}
          apiFilterDropdowns={apiFilterDropdowns}
          setConfig={_updateConfig}
          interactionLabel={interactionLabel}
        />
      )

    case 'table':
      return (
        <DataTableStandAlone
          visualizationKey={visualizationKey}
          config={visualizationConfig}
          isEditor={true}
          updateConfig={_updateConfig}
          datasets={state.config.datasets}
          interactionLabel={interactionLabel}
        />
      )

    default:
      return null
  }
}

const DashboardEditors: React.FC<DashboardEditorProps> = props => (
  <Suspense fallback={null}>
    <DashboardEditorContent {...props} />
  </Suspense>
)

export default DashboardEditors
