export type Column = {
  name?: string
  label: string
  prefix: string
  suffix: string
  roundToPlace?: number | '' | `${number}`
  commas: boolean
  dataTable: boolean
  order?: number
  showInViz: boolean
  startingPoint: string
  series?: string
  tooltips: boolean
  tooltipPosition?: 'top' | 'bottom'
  forestPlot: boolean
  forestPlotAlignRight: boolean
  forestPlotStartingPoint: number
}
