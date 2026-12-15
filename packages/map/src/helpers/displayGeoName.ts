import { titleCase } from './titleCase'
import {
  supportedStates,
  supportedTerritories,
  supportedCountries,
  supportedCounties,
  supportedCities,
  stateKeys,
  territoryKeys,
  countyKeys,
  cityKeys
} from '../data/supported-geos'
import { getCountryGeographyUidAlias, getGeographyUidAlias, getLocalizedGeographyName } from './geographyTranslations'
import { getWorldGeographyLabel } from './worldGeography'

const countryNames = new Map(
  Object.entries<string[]>(supportedCountries).map(([uid, names]) => [uid.toUpperCase(), names[0]])
)

/**
 * Converts a geographic key to its display name.
 *
 * @param {string} key - The geographic key to convert.
 * @param {string} [displayOverride] - If provided, returns this value immediately (used for translated/alternate display names).
 * @param {string} [locale] - Optional display locale for supported geography translations.
 * @returns {string} - The display name for the geographic key.
 */
export const displayGeoName = (key: string, displayOverride?: string, locale?: string): string => {
  const rawKey = String(key || '')
  const trimmedOverride = typeof displayOverride === 'string' ? displayOverride.trim() : ''
  const normalizedKey = rawKey.toUpperCase()
  const normalizedOverride = trimmedOverride.toUpperCase()

  if (trimmedOverride && normalizedOverride !== normalizedKey) {
    return trimmedOverride
  }

  let value = rawKey
  let wasLookedUp = false

  // Map to first item in values array which is the preferred label
  if (stateKeys.includes(normalizedKey)) {
    value = titleCase(supportedStates[normalizedKey][0])
    wasLookedUp = true
  }

  if (territoryKeys.includes(normalizedKey)) {
    value = titleCase(supportedTerritories[normalizedKey][0])
    wasLookedUp = true
    if (value === 'U.s. Virgin Islands') {
      value = 'U.S. Virgin Islands'
    }
  }

  const countryName = countryNames.get(normalizedKey) ?? getWorldGeographyLabel(normalizedKey)
  if (countryName) {
    value = titleCase(countryName)
    wasLookedUp = true
  }

  if (countyKeys.includes(value)) {
    value = titleCase(supportedCounties[key])
    wasLookedUp = true
  }

  // Check dictionary replacements before city lookup to handle special cases like DC
  const dict = {
    'Washington D.C.': 'District of Columbia',
    'WASHINGTON DC': 'District of Columbia',
    DC: 'District of Columbia',
    'WASHINGTON DC.': 'District of Columbia',
    'DISTRICT OF COLUMBIA': 'District of Columbia',
    Dc: 'District of Columbia',
    Congo: 'Republic of the Congo'
  }

  if (Object.keys(dict).includes(value)) {
    value = dict[value]
    wasLookedUp = true
  }

  if (cityKeys.includes(normalizedKey)) {
    value = titleCase(String(value) || '')
    wasLookedUp = true
  }

  // If value was looked up from our dictionaries and needs formatting, or if it's a 2-letter abbreviation, return as-is.
  // Otherwise the value is a custom/unrecognized entry (e.g. a manually-entered site name) - display it exactly
  // as entered rather than guessing at title-casing, since that can mangle intentional abbreviations (e.g. "ID:2472").
  const geographyUid = countryNames.has(normalizedKey)
    ? normalizedKey
    : getGeographyUidAlias(rawKey) || getCountryGeographyUidAlias(rawKey) || normalizedKey
  const localizedValue = getLocalizedGeographyName(geographyUid, locale)
  if (localizedValue) return localizedValue

  // Geography input may be supplied in Spanish while the display locale is English.
  // Resolve the canonical UID back through the normal geography dictionaries so
  // the tooltip/table value uses the English name instead of the imported label.
  if (geographyUid !== normalizedKey) return displayGeoName(geographyUid, undefined, locale)

  return value
}
