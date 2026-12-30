import { FILTER_STYLE } from '../types/FilterStyles'
import { SharedFilter } from '../types/SharedFilter'

export const isSourceOrderDataDropdown = (filter: SharedFilter & { multiSelect?: boolean; pivot?: boolean }) =>
  filter.order === 'data' &&
  filter.type !== 'urlfilter' &&
  filter.showDropdown &&
  (!filter.filterStyle || filter.filterStyle === FILTER_STYLE.dropdown) &&
  !filter.multiSelect &&
  !filter.pivot

export const getNonblankResetLabel = (resetLabel: SharedFilter['resetLabel']) =>
  typeof resetLabel === 'string' && resetLabel.trim() ? resetLabel : undefined

export const getSourceOrderDropdownActive = ({ active, defaultValue, resetLabel, values }: SharedFilter) => {
  const resetPrompt = getNonblankResetLabel(resetLabel)
  if (typeof active === 'string' && active && (active === resetPrompt || values.includes(active))) return active
  if (defaultValue && values.includes(defaultValue)) return defaultValue
  return resetPrompt ?? values[0]
}
