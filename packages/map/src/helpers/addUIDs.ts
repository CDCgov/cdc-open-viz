import {
  supportedCities,
  supportedCounties,
  supportedCountries,
  supportedRegions,
  supportedStates,
  supportedTerritories,
  stateKeys,
  territoryKeys,
  regionKeys,
  countryKeys,
  countyKeys,
  cityKeys
} from './../data/supported-geos'

import { SUPPORTED_DC_NAMES, GEO_TYPES, GEOCODE_TYPES } from './constants'
import { DataRow, MapConfig } from '../types/MapConfig'
import { getGeographyUidAlias } from './geographyTranslations'
import { resolveWorldBoundary, resolveWorldCity } from './worldGeography'

// Note: Key arrays are now imported from supported-geos for better performance

const geoLookups: Record<string, GeoLookup> = {
  state: { keys: stateKeys, data: supportedStates },
  territory: { keys: territoryKeys, data: supportedTerritories },
  region: { keys: regionKeys, data: supportedRegions },
  country: { keys: countryKeys, data: supportedCountries }
}

const memoizedFindUID = (
  geoName: string,
  type: keyof typeof geoLookups,
  caseInsensitive = false
): string | undefined => {
  const lookup = geoLookups[type]
  if (caseInsensitive) {
    const lowerGeoName = geoName.toLowerCase()
    return lookup.keys.find(key => lookup.data[key].some(name => name.toLowerCase() === lowerGeoName))
  }
  return lookup.keys.find(key => lookup.data[key].includes(geoName))
}

const hasValidCoordinates = (row: Row, columns: GeoConfig['columns']): boolean => {
  return !!(
    columns.latitude?.name &&
    columns.longitude?.name &&
    row[columns.latitude.name] &&
    row[columns.longitude.name]
  )
}

const normalizeGeoName = (value: unknown): string => {
  if (value == null) return ''
  return String(value).toUpperCase()
}

const findCityUID = (geoName: string): string | undefined => {
  if (!geoName) return undefined
  return cityKeys.find(key => key === geoName.toUpperCase())
}

const handleDCDisplay = (geoName: string, displayAsHex: boolean): string | null => {
  if (displayAsHex && SUPPORTED_DC_NAMES.includes(geoName)) {
    return 'US-DC'
  }
  return null
}

const handleUSLocation = (row: DataRow, geoColumn: string, displayAsHex: boolean): string | null => {
  const geoName = normalizeGeoName(row[geoColumn])

  let uid = getGeographyUidAlias(geoName)
  if (!uid) uid = memoizedFindUID(geoName, 'state')
  if (!uid) {
    uid = memoizedFindUID(geoName, 'territory')
  }

  if (!uid) uid = handleDCDisplay(geoName, displayAsHex)
  if (!uid) uid = findCityUID(geoName)

  return uid
}

export const getWorldLocationUID = (value: DataRow[string], isWorldGeocodeType = false): string | null => {
  if (value == null || typeof value === 'object') return null
  if (!isWorldGeocodeType) {
    const boundary = resolveWorldBoundary(value)
    if (boundary !== undefined) return boundary
  }

  const geoName = normalizeGeoName(value)
  if (!geoName) return null

  // Use case-insensitive matching for world countries to handle various input formats
  let uid = memoizedFindUID(geoName, 'country', true)
  if (!uid && (isWorldGeocodeType || geoName)) {
    uid = resolveWorldCity(geoName)
  }

  return uid
}

const handleWorldLocation = (row: DataRow, geoColumn: string, isWorldGeocodeType: boolean): string | null =>
  getWorldLocationUID(row[geoColumn], isWorldGeocodeType)

const handleCountyLocation = (row: DataRow, geoColumn: string): string | undefined => {
  const fips = row[geoColumn]
  return countyKeys.find(key => key === fips)
}

const setRowUID = (row: DataRow, uid: string | null): void => {
  if (uid) {
    Object.defineProperty(row, 'uid', {
      value: uid,
      writable: true
    })
  }
}

/**
 * Adds unique identifiers to geographic data rows based on their location type and name.
 * @param {MapConfig} configObj - Configuration object containing data and processing rules
 * @param {string} fromColumn - Source column identifier
 * @throws {Error} When configuration is invalid or required data is missing
 */
export const addUIDs = (configObj: MapConfig, fromColumn: string) => {
  const { general, columns, data } = configObj
  const { displayAsHex, geoType, type: geocodeType } = general

  const geoName = fromColumn || columns.geo.name

  if (!geoName) return

  data.forEach(row => {
    let uid = null
    if (row.uid) {
      row.uid = null // Reset existing UID
    }

    switch (geoType) {
      case GEO_TYPES.US:
        uid = handleUSLocation(row, geoName, displayAsHex)
        break

      case GEO_TYPES.US_REGION:
        uid = memoizedFindUID(normalizeGeoName(row[geoName]), 'region')
        break

      case GEO_TYPES.WORLD:
        uid = handleWorldLocation(row, geoName, geocodeType === GEOCODE_TYPES.WORLD)
        break

      case GEO_TYPES.US_COUNTY:
      case GEO_TYPES.SINGLE_STATE:
        if (geocodeType !== GEOCODE_TYPES.US) {
          uid = handleCountyLocation(row, geoName)
        }
        break
    }

    // Handle special cases
    if (!uid) {
      if (geocodeType === GEOCODE_TYPES.US) {
        uid = row[geoName]
      } else if (hasValidCoordinates(row, columns)) {
        uid = `${row[geoName]}`
      }
    }

    setRowUID(row, uid)
  })

  configObj.data.fromColumn = fromColumn
}
