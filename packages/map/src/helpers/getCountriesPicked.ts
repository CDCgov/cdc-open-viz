import { resolveWorldBoundary, worldGeographyOptions } from './worldGeography'
import type { MapConfig } from '../types/MapConfig'

export interface CountryPickedInfo {
  iso: string
  name: string
}

export const getCountriesPicked = (config: MapConfig): CountryPickedInfo[] => {
  if (!config.general.countriesPicked || config.general.countriesPicked.length === 0) {
    return []
  }

  return config.general.countriesPicked.map(country => {
    return {
      iso: resolveWorldBoundary(country.iso) ?? resolveWorldBoundary(country.name) ?? country.iso,
      name: country.name
    }
  })
}

export const getSupportedCountryOptions = () => worldGeographyOptions.map(({ code, label }) => ({ value: code, label }))

/**
 * Helper to determine if the map should show only selected countries
 * Returns true if countries are selected, false if showing all countries
 */
export const isMultiCountryActive = (config: MapConfig): boolean => {
  return Boolean(config.general.countriesPicked && config.general.countriesPicked.length > 0)
}

/**
 * Helper to determine display mode for unselected countries
 * Returns 'hidden' if hideUnselectedCountries is true, 'grayed' if false (default)
 */
export const getUnselectedCountryDisplayMode = (config: MapConfig): 'hidden' | 'grayed' | 'normal' => {
  if (!isMultiCountryActive(config)) {
    return 'normal' // Show all countries normally when none are specifically selected
  }

  return config.general.hideUnselectedCountries ? 'hidden' : 'grayed'
}
