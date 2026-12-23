// If config key names or position in the config have been changed with a version change,
// process those config entries and format old values into new

import update_4_24_4 from './ver/4.24.4'
import update_4_24_3 from './ver/4.24.3'
import update_4_24_5 from './ver/4.24.5'
import update_4_24_7 from './ver/4.24.7'
import update_4_24_8_1 from './ver/4.24.8-1'
import update_4_24_9 from './ver/4.24.9'
import versionNeedsUpdate from './ver/versionNeedsUpdate'
import update_4_24_10 from './ver/4.24.10'
import update_4_24_10_1 from './ver/4.24.10-1'
import update_4_24_11 from './ver/4.24.11'
import update_4_25_1 from './ver/4.25.1'
import update_4_25_3 from './ver/4.25.3'
import update_4_25_4 from './ver/4.25.4'
import update_4_25_4_1 from './ver/4.25.4-1'
import update_4_25_6 from './ver/4.25.6'
import update_4_25_7 from './ver/4.25.7'
import update_4_25_8 from './ver/4.25.8'
import update_4_25_9 from './ver/4.25.9'
import update_4_25_10 from './ver/4.25.10'
import update_4_25_11 from './ver/4.25.11'
import update_4_26_1 from './ver/4.26.1'
import update_4_26_2 from './ver/4.26.2'
import update_4_26_3 from './ver/4.26.3'
import update_4_26_4 from './ver/4.26.4'
import update_4_26_4_1 from './ver/4.26.4-1'
import update_4_26_5 from './ver/4.26.5'
import update_4_26_6 from './ver/4.26.6'
import update_4_26_6_1 from './ver/4.26.6-1'
import update_4_26_6_2 from './ver/4.26.6-2'
import update_4_26_7 from './ver/4.26.7'
import update_4_26_8 from './ver/4.26.8'
import update_4_26_8_1 from './ver/4.26.8-1'
import update_4_26_8_2 from './ver/4.26.8-2'
import update_4_26_10 from './ver/4.26.10'
import update_4_26_11 from './ver/4.26.11'
import update_4_27_1 from './ver/4.27.1'

import { stripDataFromConfig, restoreDataToConfig } from './configDataHelpers'
import cloneConfig from './cloneConfig'
import type { CoveMigration, CoveMigrationContext } from './ver/migrationContext'
import {
  addSyntheticMultiDashboardRootCollections,
  removeSyntheticMultiDashboardRootCollections
} from './ver/multiDashboardMigrationShape'

type MigrationEntry = [string, CoveMigration]

const versions: MigrationEntry[] = [
  ['4.24.3', update_4_24_3],
  ['4.24.4', update_4_24_4],
  ['4.24.5', update_4_24_5],
  ['4.24.7', update_4_24_7],
  ['4.24.8-1', update_4_24_8_1],
  ['4.24.9', update_4_24_9],
  ['4.24.10', update_4_24_10],
  ['4.24.10-1', update_4_24_10_1],
  ['4.24.11', update_4_24_11],
  ['4.25.1', update_4_25_1],
  ['4.25.3', update_4_25_3],
  ['4.25.4', update_4_25_4],
  ['4.25.4-1', update_4_25_4_1],
  ['4.25.6', update_4_25_6],
  ['4.25.7', update_4_25_7],
  ['4.25.8', update_4_25_8],
  ['4.25.9', update_4_25_9],
  ['4.25.10', update_4_25_10],
  ['4.25.11', update_4_25_11],
  ['4.26.1', update_4_26_1],
  ['4.26.2', update_4_26_2],
  ['4.26.3', update_4_26_3],
  ['4.26.4', update_4_26_4],
  ['4.26.4-1', update_4_26_4_1],
  ['4.26.5', update_4_26_5],
  ['4.26.6', update_4_26_6],
  ['4.26.6-1', update_4_26_6_1],
  ['4.26.6-2', update_4_26_6_2],
  ['4.26.7', update_4_26_7],
  ['4.26.8', update_4_26_8],
  ['4.26.8-1', update_4_26_8_1],
  ['4.26.8-2', update_4_26_8_2],
  ['4.26.10', update_4_26_10],
  ['4.26.11', update_4_26_11],
  ['4.27.1', update_4_27_1]
]

export const CURRENT_COVE_CONFIG_VERSION = versions[versions.length - 1][0]

export const coveUpdateWorker = (config, multiDashboardVersion?, isMultiDashboardChild = false) => {
  // Strip data from config for performance
  const { strippedConfig, extractedData } = stripDataFromConfig(config)
  let genConfig = strippedConfig

  if (multiDashboardVersion && !genConfig.version) genConfig.version = multiDashboardVersion

  const startingVersion = genConfig.version
  // Immutable entry snapshot: migrations may inspect original shape but must only transform genConfig.
  const startingConfig = cloneConfig(genConfig)
  const migrationContext: CoveMigrationContext = { startingConfig, isMultiDashboardChild }
  const syntheticRootCollections = addSyntheticMultiDashboardRootCollections(genConfig)

  versions.forEach(([version, updateFunction]) => {
    if (versionNeedsUpdate(startingVersion, version)) {
      genConfig = updateFunction(genConfig, migrationContext)
    }
  })

  if (genConfig.multiDashboards) {
    genConfig.multiDashboards.forEach((dashboard, index) => {
      dashboard.type = 'dashboard'
      // Each sub-dashboard migrates from its own version (falls back to the outer starting version
      // if the sub-dashboard has never been versioned). Passing undefined here avoids
      // overwriting a sub-dashboard that already has its own version.
      const subVersion = dashboard.version ?? startingVersion
      genConfig.multiDashboards[index] = coveUpdateWorker(dashboard, subVersion, true)
    })
  }

  removeSyntheticMultiDashboardRootCollections(genConfig, syntheticRootCollections)

  // Always set to the latest version
  genConfig.version = CURRENT_COVE_CONFIG_VERSION

  // Restore data arrays after all updates are complete
  return restoreDataToConfig(genConfig, extractedData)
}

export default coveUpdateWorker
