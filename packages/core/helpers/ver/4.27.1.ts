import cloneConfig from '../cloneConfig'

const backfillTileTitleTemplate = config => {
  if (!config || typeof config !== 'object') return
  if (
    config.type === 'chart' &&
    config.smallMultiples &&
    typeof config.smallMultiples === 'object' &&
    !Array.isArray(config.smallMultiples)
  ) {
    if (config.smallMultiples.titleTemplate === undefined) {
      config.smallMultiples.titleTemplate = '{{tileTitle}}'
    }
  }
  if (config.type === 'dashboard' && config.visualizations) {
    Object.values(config.visualizations).forEach(backfillTileTitleTemplate)
  }
}

const update_4_27_1 = config => {
  const newConfig = cloneConfig(config)
  backfillTileTitleTemplate(newConfig)
  newConfig.version = '4.27.1'
  return newConfig
}

export default update_4_27_1
