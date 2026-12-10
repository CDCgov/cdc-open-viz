import { type ConfigTracking } from '../types/ConfigTracking'
import { markConfigTracking } from './markConfigTracking'

type DataSource = {
  dataFileSourceType?: string
}

// Call when committing a successful import, with the source before and after replacement.
export const markFileToUrlConversion = <TConfig extends { tracking?: ConfigTracking }>(
  config: TConfig,
  previousSource: DataSource | undefined,
  nextSource: DataSource | undefined
): TConfig =>
  previousSource?.dataFileSourceType === 'file' && nextSource?.dataFileSourceType === 'url'
    ? markConfigTracking(config, 'fileToUrlConverted', true)
    : config
