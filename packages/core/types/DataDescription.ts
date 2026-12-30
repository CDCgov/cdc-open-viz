export type DataDescription = {
  series: boolean
  horizontal: boolean
  singleRow: boolean
  seriesKey: string
  xKey: string
  valueKeysTallSupport: string[]
  valueKey?: string
  valueKeys?: string[]
  ignoredKeys: string[]
}

export const DEFAULT_DATA_LAYOUT = { horizontal: false, series: false } satisfies Partial<DataDescription>
