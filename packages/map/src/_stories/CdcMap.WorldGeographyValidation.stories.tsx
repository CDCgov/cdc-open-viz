import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, spyOn, userEvent, waitFor, within } from 'storybook/test'
import { openAccordion, performAndAssert, waitForEditor, waitForPresence } from '@cdc/core/helpers/testing'
import CdcMap from '../CdcMap'
import { createNewMapConfig } from '../helpers/createNewMapConfig'

const meta: Meta<typeof CdcMap> = {
  title: 'Components/Templates/Map/World Geography Validation',
  component: CdcMap,
  beforeEach: ({ parameters }) => {
    const originalUrl = window.location.href
    const url = new URL(originalUrl)
    if (parameters.coveDeveloperMode) url.searchParams.set('isCoveDeveloper', 'true')
    else url.searchParams.delete('isCoveDeveloper')
    window.history.replaceState(window.history.state, '', url)
    return () => window.history.replaceState(window.history.state, '', originalUrl)
  }
}
export default meta

const duplicateLocationNote = { name: 'Geography matching guidance' }

export const GeographyColumn: StoryObj<typeof CdcMap> = {
  parameters: { coveDeveloperMode: true },
  args: {
    isEditor: true,
    navigationHandler: fn(),
    config: createNewMapConfig({
      type: 'map',
      general: { type: 'data', geoType: 'world', showSidebar: true },
      columns: { geo: { name: 'Country' }, primary: { name: 'Rate' } },
      data: [
        { Country: 'CAN', Corrected: 'Canada', City: 'Boston', UniqueCountry: 'CAN' },
        { Country: 'Andorra', Corrected: 'Mexico', City: 'boston', UniqueCountry: 'MEX' },
        { Country: 'Atlantis', Corrected: 'Guam', City: 'Seattle', UniqueCountry: 'GUM' },
        { Country: 'Atlantis', Corrected: 'France', City: 'SEATTLE', UniqueCountry: 'FRA' },
        { Country: '', Corrected: 'Brazil', City: 'New York City', UniqueCountry: 'BRA' },
        { Country: 'GB', Corrected: 'United Kingdom', City: 'CHICAGO', UniqueCountry: 'GBR' },
        { Country: 'Germnay', Corrected: 'Germany', City: 'Miami', UniqueCountry: 'DEU' },
        { Country: 'San Marino', Corrected: 'Italy', City: 'San Francisco', UniqueCountry: 'ITA' },
        { Country: 'Boston', Corrected: 'United States', City: 'Los Angeles', UniqueCountry: 'USA' },
        { Country: 'Global', Corrected: 'Chile', City: 'Atlanta', UniqueCountry: 'CHL' },
        { Country: null, Corrected: 'Japan', City: 'Denver', UniqueCountry: 'JPN' },
        { Country: '   ', Corrected: 'Argentina', City: 'Austin', UniqueCountry: 'ARG' },
        { Country: 'Republic of Chad', Corrected: 'Chad', City: 'Phoenix', UniqueCountry: 'TCD' },
        { Country: 'Canada', Corrected: 'Canada', City: 'Toronto', UniqueCountry: 'BLZ' },
        { Country: 'CAN', Corrected: 'Canada', City: '', UniqueCountry: 'NZL' }
      ].map((row, index) => ({ ...row, InternalID: `x${index + 1}`, Rate: (index + 1) * 10 }))
    } as any)
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitForEditor(canvas)
    await openAccordion(canvas, 'Columns')
    const validation = canvas.getByRole('region', { name: 'World map geography validation' })
    const panel = within(validation)
    const geography = canvas.getByRole('combobox', { name: /^Geography\b(?! Display Column)/ })
    const getValidationGap = () => validation.getBoundingClientRect().top - geography.getBoundingClientRect().bottom

    await expect(panel.getByRole('status', { name: 'Geography match summary' })).toHaveTextContent(
      '5 of 15 rows matched'
    )
    await expect(getValidationGap()).toBeGreaterThanOrEqual(16)
    const matchHint = canvas.getByRole('note', duplicateLocationNote)
    await waitFor(() => expect(matchHint).toBeVisible())
    await expect(matchHint).toHaveTextContent('Multiple rows match the same location in Country')
    await expect(matchHint).toHaveTextContent('The map uses the first matching row.')
    await expect(matchHint).toHaveTextContent(
      'Use a filter or update your source data to keep one row per location in the current view.'
    )
    await expect(matchHint.getBoundingClientRect().bottom).toBeLessThan(geography.getBoundingClientRect().top)
    const canada = await waitForPresence('path[data-country-code="CAN"]', canvasElement)
    const mexico = await waitForPresence('path[data-country-code="MEX"]', canvasElement)
    const guam = await waitForPresence('path[data-country-code="GUM"]', canvasElement)
    const bostonMarker = await waitForPresence('[data-city-id="BOSTON"]', canvasElement)
    await expect(bostonMarker).toBeVisible()
    await waitFor(() => expect(getComputedStyle(canada).fill).not.toBe(getComputedStyle(mexico).fill))
    const unshadedFill = getComputedStyle(guam).fill

    await expect(panel.getByRole('list', { name: 'Matched map locations' })).not.toBeVisible()
    await expect(panel.getByText('5 rows')).toBeVisible()
    await userEvent.click(panel.getByText('Matched locations'))
    const matches = within(panel.getByRole('list', { name: 'Matched map locations' }))
    await expect(matches.getAllByRole('listitem')).toHaveLength(3)
    const canadaMatch = within(matches.getByText('Canada', { selector: 'strong' }).closest('li'))
    await expect(canadaMatch.getByText('CAN', { selector: 'code' })).toBeVisible()
    await expect(canadaMatch.getByText('3 rows')).toBeVisible()
    await expect(canadaMatch.getByText('From your data')).toBeVisible()
    await expect(canadaMatch.getByText('CAN', { selector: 'dt' }).parentElement).toHaveTextContent('2 rows')
    await expect(canadaMatch.getByText('Canada', { selector: 'dt' }).parentElement).toHaveTextContent('1 row')
    const chadMatch = within(matches.getByText('Chad', { selector: 'strong' }).closest('li'))
    await expect(chadMatch.getByText('TCD', { selector: 'code' })).toBeVisible()
    await expect(chadMatch.getByText('Republic of Chad', { selector: 'dt' })).toBeVisible()
    const bostonMatch = within(matches.getByText('Boston', { selector: 'strong' }).closest('li'))
    await expect(bostonMatch.getByText('City marker')).toBeVisible()

    await expect(panel.getByRole('list', { name: 'Geography issues by value' })).not.toBeVisible()
    await expect(panel.getByText('10 rows')).toBeVisible()
    await userEvent.click(panel.getByText('Review issues'))
    const issues = within(panel.getByRole('list', { name: 'Geography issues by value' }))
    for (const [value, reason, count] of [
      ['Andorra', 'No map boundary', '1 row'],
      ['Atlantis', 'Unknown location', '2 rows'],
      ['(Blank)', 'Missing location', '3 rows'],
      ['GB', 'Unknown location', '1 row'],
      ['Germnay', 'Unknown location', '1 row'],
      ['San Marino', 'No map boundary', '1 row'],
      ['Global', 'Unknown location', '1 row']
    ]) {
      const issue = within(issues.getByText(value).closest('li'))
      await expect(issue.getByText(reason)).toBeVisible()
      await expect(issue.getByText(count)).toBeVisible()
    }

    const countriesSummary = panel.getByText('Supported countries')
    await userEvent.click(countriesSummary)
    const countries = within(countriesSummary.closest('details'))
    const search = countries.getByRole('searchbox', { name: 'Search by name, alias, or code' })
    await userEvent.type(search, 'Guam')
    const list = countries.getByRole('list', { name: 'Supported countries' })
    const guamCode = within(list).getByText('GUM')
    const guamName = within(list).getByText('Guam')
    const copyGuamName = countries.getByRole('button', { name: 'Copy name: Guam' })
    await expect(guamCode).toBeVisible()
    await expect(copyGuamName.getBoundingClientRect().right).toBeLessThan(guamName.getBoundingClientRect().left)
    await expect(guamName.getBoundingClientRect().right).toBeLessThan(guamCode.getBoundingClientRect().left)
    const guamRow = guamName.closest('li')
    const rowRightEdge = guamRow.getBoundingClientRect().right - parseFloat(getComputedStyle(guamRow).paddingRight)
    await expect(guamCode.getBoundingClientRect().right).toBeCloseTo(rowRightEdge)
    await expect(within(list).queryByText('CAN')).not.toBeInTheDocument()
    const clipboard = spyOn(navigator.clipboard, 'writeText').mockResolvedValueOnce(undefined)
    try {
      await userEvent.click(copyGuamName)
      await expect(clipboard).toHaveBeenCalledWith('Guam')
      await expect(countries.getByRole('status')).toHaveTextContent('Guam copied to clipboard.')
      clipboard.mockRejectedValueOnce(new Error('Clipboard permission denied'))
      await userEvent.click(copyGuamName)
      await expect(countries.getByRole('status')).toHaveTextContent('Clipboard unavailable. Copy Guam manually.')
    } finally {
      clipboard.mockRestore()
    }
    await userEvent.clear(search)
    await userEvent.type(search, 'XYZ123')
    await expect(countries.getByText('No matches found.')).toBeVisible()
    await userEvent.clear(search)
    await userEvent.type(search, 'gum')
    await expect(countries.getByText('Guam')).toBeVisible()
    await userEvent.clear(search)
    await userEvent.type(search, 'Republic of Chad')
    const supportedLocations = within(countries.getByRole('list', { name: 'Supported countries' }))
    const chad = within(supportedLocations.getByText('Chad', { exact: true }).closest('li'))
    await expect(chad.getByText('TCD')).toBeVisible()
    await expect(chad.getByText('Also accepts Republic of Chad')).toBeVisible()

    const citiesSummary = panel.getByText('Supported cities')
    await userEvent.click(citiesSummary)
    const cities = within(citiesSummary.closest('details'))
    const citySearch = cities.getByRole('searchbox', { name: 'Search by city name' })
    await userEvent.type(citySearch, 'boston')
    await expect(cities.getByText('Boston')).toBeVisible()
    await expect(cities.queryByRole('button', { name: /^Copy/ })).not.toBeInTheDocument()
    await expect(cities.queryByText('Chad')).not.toBeInTheDocument()
    await expect(chad.getByText('TCD')).toBeVisible()
    await userEvent.clear(citySearch)
    await userEvent.type(citySearch, 'XYZ123')
    await expect(cities.getByText('No matches found.')).toBeVisible()

    const getAlertText = () => panel.queryByRole('alert')?.textContent
    await performAndAssert(
      'All unmatched values trigger an error',
      getAlertText,
      () => userEvent.selectOptions(geography, 'InternalID'),
      (_, after) => after?.includes('No rows match a map location')
    )
    await expect(getValidationGap()).toBeGreaterThanOrEqual(16)
    await expect(panel.queryByText('Matched locations')).not.toBeInTheDocument()
    await expect(canvas.queryByRole('note', duplicateLocationNote)).not.toBeInTheDocument()
    await performAndAssert(
      'Selecting a corrected column clears the issues',
      () => panel.queryByText('All 15 rows matched'),
      () => userEvent.selectOptions(geography, 'Corrected'),
      (_, after) => Boolean(after)
    )
    const review = panel.getByText('Review issues')
    await expect(review).toHaveTextContent('0 rows')
    await expect(within(review.closest('details')).getByText('No issues found.')).toBeVisible()
    await waitFor(() => {
      const shadedGuam = canvasElement.querySelector('path[data-country-code="GUM"]')
      expect(shadedGuam).toBeInTheDocument()
      expect(getComputedStyle(shadedGuam).fill).not.toBe(unshadedFill)
    })

    const getMatchSummary = () => panel.getByRole('status', { name: 'Geography match summary' }).textContent
    await performAndAssert(
      'City column matches marker names regardless of capitalization',
      getMatchSummary,
      () => userEvent.selectOptions(geography, 'City'),
      (_, after) => after === '13 of 15 rows matched'
    )
    await expect(canvas.getByRole('note', duplicateLocationNote)).toBeVisible()
    await userEvent.click(panel.getByText('Matched locations'))
    const cityMatches = within(panel.getByRole('list', { name: 'Matched map locations' }))
    await expect(cityMatches.getAllByText('City marker')).toHaveLength(11)
    for (const [city, marker] of [
      ['Boston', 'BOSTON'],
      ['Seattle', 'SEATTLE'],
      ['New York City', 'NEW YORK CITY'],
      ['San Francisco', 'SAN FRANCISCO']
    ]) {
      await expect(cityMatches.getByText(city, { selector: 'strong' })).toBeVisible()
      await expect(await waitForPresence(`[data-city-id="${marker}"]`, canvasElement)).toBeVisible()
    }
    const bostonRows = within(cityMatches.getByText('Boston', { selector: 'strong' }).closest('li'))
    await expect(bostonRows.getByText('2 rows')).toBeVisible()
    await expect(bostonRows.getByText('boston', { selector: 'dt', exact: true })).toBeVisible()
    const cityIssues = within(panel.getByRole('list', { name: 'Geography issues by value' }))
    await expect(cityIssues.getByText('Toronto').closest('li')).toHaveTextContent('Unknown location')
    await expect(cityIssues.getByText('(Blank)').closest('li')).toHaveTextContent('Missing location')

    await performAndAssert(
      'Every country matches with one row per location',
      getMatchSummary,
      () => userEvent.selectOptions(geography, 'UniqueCountry'),
      (_, after) => after === 'All 15 rows matched'
    )
    await expect(canvas.queryByRole('note', duplicateLocationNote)).not.toBeInTheDocument()
    const uniqueMatches = within(panel.getByRole('list', { name: 'Matched map locations' }))
    await expect(uniqueMatches.getAllByRole('listitem')).toHaveLength(15)
    const belizeMatch = within(uniqueMatches.getByText('Belize', { selector: 'strong' }).closest('li'))
    await expect(belizeMatch.getByText('BLZ', { selector: 'code' })).toBeVisible()

    await userEvent.selectOptions(geography, '')
    await waitFor(() => expect(panel.queryByText(/rows matched/)).not.toBeInTheDocument())
    await expect(search).toBeVisible()
    await expect(citySearch).toBeVisible()

    await userEvent.selectOptions(geography, 'Country')
    await userEvent.click(countriesSummary)
    await userEvent.click(citiesSummary)
    await userEvent.click(panel.getByText('Matched locations'))
    await userEvent.click(panel.getByText('Review issues'))
  }
}

export const GeographyValidationHiddenByDefault: StoryObj<typeof CdcMap> = {
  args: GeographyColumn.args,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitForEditor(canvas)
    await openAccordion(canvas, 'Columns')
    const geography = canvas.getByRole('combobox', { name: /^Geography\b(?! Display Column)/ })
    const getNote = () => canvas.queryByRole('note', duplicateLocationNote)

    await expect(geography).toBeVisible()
    await expect(canvas.queryByRole('region', { name: 'World map geography validation' })).not.toBeInTheDocument()
    const note = canvas.getByRole('note', duplicateLocationNote)
    await expect(note).toBeVisible()
    await expect(note).toHaveTextContent('Multiple rows match the same location in Country')
    await expect(note.getBoundingClientRect().bottom).toBeLessThan(geography.getBoundingClientRect().top)

    await performAndAssert(
      'Selecting a Geography column with one row per location clears the note',
      () => Boolean(getNote()),
      () => userEvent.selectOptions(geography, 'UniqueCountry'),
      (before, after) => before && !after
    )
    await userEvent.selectOptions(geography, 'Country')
    await expect(await canvas.findByRole('note', duplicateLocationNote)).toBeVisible()
  }
}

export const DuplicateLocationsWithFilter: StoryObj<typeof CdcMap> = {
  parameters: { coveDeveloperMode: true },
  args: {
    isEditor: true,
    config: createNewMapConfig({
      general: { type: 'data', geoType: 'world' },
      columns: { geo: { name: 'Country' }, primary: { name: 'Rate' } },
      filters: [{ columnName: 'Export', label: 'Export', filterStyle: 'dropdown', active: 'Raw' }],
      data: [
        { Country: 'CAN', Export: 'Raw', Rate: 10 },
        { Country: 'Canada', Export: 'Raw', Rate: 20 },
        { Country: 'France', Export: 'Raw', Rate: 30 },
        { Country: 'Canada', Export: 'Validated', Rate: 20 },
        { Country: 'France', Export: 'Validated', Rate: 30 }
      ]
    } as any)
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitForEditor(canvas)
    await openAccordion(canvas, 'Columns')

    const getNote = () => canvas.queryByRole('note', duplicateLocationNote)
    const filter = await canvas.findByRole('combobox', { name: 'Filter by Export' })
    await expect(getNote()).toBeVisible()

    await performAndAssert(
      'Selecting the validated export clears the note while the developer report retains all rows',
      () => Boolean(getNote()),
      () => userEvent.selectOptions(filter, 'Validated'),
      (before, after) => before && !after
    )
    await expect(canvas.getByRole('status', { name: 'Geography match summary' })).toHaveTextContent(
      'All 5 rows matched'
    )
  }
}
