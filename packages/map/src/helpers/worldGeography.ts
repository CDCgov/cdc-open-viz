import worldBoundaries from '../data/world-boundaries.json'
import { cityKeys, supportedCountries } from '../data/supported-geos'
import type { DataRow } from '../types/MapConfig'
import { titleCase } from './titleCase'

const normalize = (value: DataRow[string]) =>
  String(value == null || typeof value === 'object' ? '' : value)
    .trim()
    .toUpperCase()
const countryNames: Record<string, string[]> = supportedCountries
const boundaryNames: Record<string, string> = worldBoundaries
const boundaryCodesByName = new Map<string, string | null>()
const knownLocations = new Set<string>()
const cityCodes = new Set(cityKeys)

export const hasWorldBoundary = (id: string) => Object.hasOwn(boundaryNames, id)

// Regenerate the compact index with scripts/update-world-boundaries.mjs when world-topo.json changes.
// Keep the polygon data lazy so the matcher can run synchronously in data processing.
for (const [code, name] of Object.entries(boundaryNames)) {
  for (const alias of [name, ...(countryNames[code] ?? [])]) {
    const key = normalize(alias)
    if (!key) continue
    const existing = boundaryCodesByName.get(key)
    boundaryCodesByName.set(key, existing === undefined || existing === code ? code : null)
  }
}

const legacyCodes = new Map<string, string>()
for (const [code, names] of Object.entries(countryNames)) {
  for (const name of [code, ...names]) knownLocations.add(normalize(name))
  if (hasWorldBoundary(code)) continue

  // Some legacy keys share the primary name of a boundary in the current map.
  const boundary = boundaryCodesByName.get(normalize(names[0]))
  if (boundary) legacyCodes.set(normalize(code), boundary)
}

const lookupWorldBoundary = (key: string) => {
  if (hasWorldBoundary(key)) return key
  const boundary = boundaryCodesByName.get(key)
  return boundary === undefined ? legacyCodes.get(key) : boundary
}

// A null result represents an ambiguous name. Undefined means no boundary was found.
export const resolveWorldBoundary = (value: DataRow[string]) => lookupWorldBoundary(normalize(value))

export const resolveWorldCity = (value: string) => {
  const code = value.toUpperCase()
  return cityCodes.has(code) ? code : undefined
}

export const worldCityOptions = cityKeys
  .filter(code => resolveWorldBoundary(code) === undefined)
  .map(code => {
    const displayName = titleCase(code)
    return {
      label: resolveWorldCity(displayName) === code ? displayName : code,
      searchTerms: [code]
    }
  })
  .sort((a, b) => a.label.localeCompare(b.label))

export const getWorldGeographyLabel = (code: string) => countryNames[code]?.[0] ?? boundaryNames[code]

const legacyAliases = [...legacyCodes.keys()]

export const worldGeographyOptions = Object.entries(boundaryNames)
  .map(([code, boundaryName]) => {
    const label = getWorldGeographyLabel(code)
    const labelKey = normalize(label)
    const aliases = new Map<string, string>()
    for (const name of [...(countryNames[code] ?? []), boundaryName, ...legacyAliases]) {
      const key = normalize(name)
      if (key && key !== code && key !== labelKey && !aliases.has(key) && lookupWorldBoundary(key) === code) {
        aliases.set(key, name)
      }
    }
    return { code, label, aliases: [...aliases.values()], searchTerms: [code, labelKey, ...aliases.keys()] }
  })
  .sort((a, b) => a.label.localeCompare(b.label))

type GeographyIssue = {
  value: string
  reason: 'blank' | 'unknown' | 'ambiguous' | 'no-boundary'
  rows: number
}

const getWorldGeographyMatch = (row: unknown, column: string) => {
  const cell = row && typeof row === 'object' && Object.hasOwn(row, column) ? (row as DataRow)[column] : undefined
  const rawValue = typeof cell === 'object' && cell !== null ? '(Invalid location value)' : String(cell ?? '')
  const key = normalize(rawValue)
  const boundary = lookupWorldBoundary(key)
  const city = boundary === undefined ? resolveWorldCity(rawValue) : undefined
  return { rawValue, key, boundary, city, code: boundary ?? city }
}

export const hasDuplicateWorldLocations = (data: readonly unknown[], column: string): boolean => {
  const seen = new Set<string>()
  return data.some(row => {
    const { code } = getWorldGeographyMatch(row, column)
    if (!code) return false
    if (seen.has(code)) return true
    seen.add(code)
    return false
  })
}

export const validateWorldGeography = (data: readonly unknown[], column: string) => {
  let matchedRows = 0
  const matchesByCode = new Map<string, { kind: 'boundary' | 'city'; rows: number; values: Map<string, number> }>()
  const issues = new Map<string, GeographyIssue>()

  for (const row of data) {
    const { rawValue, key, boundary, city, code } = getWorldGeographyMatch(row, column)
    if (code) {
      matchedRows++
      let match = matchesByCode.get(code)
      if (!match) {
        match = { kind: city ? 'city' : 'boundary', rows: 0, values: new Map() }
        matchesByCode.set(code, match)
      }
      match.rows++
      match.values.set(rawValue, (match.values.get(rawValue) ?? 0) + 1)
      continue
    }

    const value = key ? rawValue : ''
    const existing = issues.get(value)
    if (existing) {
      existing.rows++
      continue
    }

    let reason: GeographyIssue['reason'] = 'unknown'
    if (!key) reason = 'blank'
    else if (boundary === null) reason = 'ambiguous'
    else if (knownLocations.has(key)) reason = 'no-boundary'
    issues.set(value, { value, reason, rows: 1 })
  }

  const matches = [...matchesByCode].map(([code, { kind, rows, values }]) => ({
    code,
    kind,
    rows,
    values: [...values].map(([value, rows]) => ({ value, rows }))
  }))
  return { matchedRows, totalRows: data.length, matches, issues: [...issues.values()] }
}
