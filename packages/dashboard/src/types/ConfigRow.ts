import { ConfigureData } from '@cdc/core/types/ConfigureData'

import type { DashboardColumnWidget, DashboardCondition } from '@cdc/core/helpers/dashboardColumnWidgets'

export type { DashboardCondition } from '@cdc/core/helpers/dashboardColumnWidgets'

type Col = {
  equalHeight?: boolean
  width: number | null
  hide?: boolean
  widgets?: DashboardColumnWidget[]
  toggleName?: string
  uuid?: string | number
}

export type ConfigRow = {
  columns: Col[]
  expandCollapseAllButtons: boolean
  uuid?: string | number
  toggle?: boolean
  equalHeight?: boolean
  multiVizColumn?: string
  originalMultiVizColumn?: string
  dashboardCondition?: DashboardCondition
} & ConfigureData
