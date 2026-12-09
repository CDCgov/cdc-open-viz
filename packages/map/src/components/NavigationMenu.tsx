import React, { useContext, useMemo, useState } from 'react'
import ConfigContext from '../context'
import { publishAnalyticsEvent } from '@cdc/core/helpers/metrics/helpers'
import { getVizTitle, getVizSubType } from '@cdc/core/helpers/metrics/utils'
import { Select } from '@cdc/core/components/EditorPanel/Inputs'
import Button from '@cdc/core/components/elements/Button'

const NavigationMenu = ({ data, navigationHandler, options, columns, displayGeoName, mapTabbingID }) => {
  const { interactionLabel, config } = useContext(ConfigContext)
  const [activeGeo, setActiveGeo] = useState('')

  const dropdownItems = useMemo(() => {
    const sortedOptions = {}
    const processedDropdown = {}

    Object.keys(data).forEach(val => {
      const displayOverride = data[val]?.[columns.geo?.displayColumn]
      const fullName = displayGeoName(val, displayOverride, config.locale)

      processedDropdown[fullName] = val
    })

    Object.keys(processedDropdown)
      .sort()
      .forEach(key => {
        sortedOptions[key] = processedDropdown[key]
      })

    return sortedOptions
  }, [columns.geo?.displayColumn, data, displayGeoName])

  const dropdownLabels = Object.keys(dropdownItems)
  const selectedGeo = activeGeo && dropdownItems[activeGeo] ? activeGeo : dropdownLabels[0] ?? ''

  const handleSubmit = event => {
    event.preventDefault()
    if (selectedGeo !== '') {
      const urlString = data[dropdownItems[selectedGeo]][columns.navigate.name]

      publishAnalyticsEvent({
        vizType: config.type,
        vizSubType: getVizSubType(config),
        eventType: `map_navigation_menu`,
        eventAction: 'submit',
        eventLabel: `${interactionLabel}`,
        vizTitle: getVizTitle(config),
        specifics: `url: ${urlString}, activeGeo: ${selectedGeo}`
      })

      navigationHandler(urlString)
    }
  }

  let navSelect
  let navGo

  switch (options.language) {
    case 'es':
      navSelect = 'Selecciona un Artículo'
      navGo = 'Ir'
      break
    default:
      navSelect = 'Select a Location'
      navGo = 'Go'
  }

  return (
    <section className='navigation-menu'>
      <form onSubmit={handleSubmit} type='get'>
        <div className='d-flex' style={{ alignItems: 'flex-end' }}>
          <Select
            label={navSelect}
            value={selectedGeo}
            options={dropdownLabels}
            onChange={e => setActiveGeo(e.target.value)}
          />
          <Button
            type='submit'
            variant='primary'
            id='cdcnavmap-dropdown-go'
            style={{ height: '50px', width: '35%', marginLeft: '4px' }}
          >
            {navGo}
          </Button>
        </div>
      </form>
    </section>
  )
}

export default NavigationMenu
