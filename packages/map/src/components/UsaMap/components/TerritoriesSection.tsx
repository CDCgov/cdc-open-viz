import React, { useContext } from 'react'

import ConfigContext from '../../../context'
import { MapContext } from '../../../types/MapContext'
import { isMobileTerritoryViewport } from '@cdc/core/helpers/viewports'
import { TERRITORY_DESKTOP_SVG_WIDTH, TERRITORY_MOBILE_SVG_WIDTH } from './Territory/constants'
import { LOGO_HEIGHT } from '../../../helpers/constants'
import { getMapLabels } from '../../../helpers/mapLabels'

type TerritoriesSectionProps = {
  territories: JSX.Element[]
  // Keys of the territories to display
  territoresData: string[]
  logo: string
  config: any
}

const TerritoriesSection: React.FC<TerritoriesSectionProps> = ({ territories, logo, config, territoriesData }) => {
  const { currentViewport, vizViewport } = useContext<MapContext>(ConfigContext)
  const { usTerritories: usTerritoriesLabel, freelyAssociatedStates: freelyAssociatedStatesLabel } = getMapLabels(
    config.locale
  )

  // filter territioriesData into the two groups below
  const freelyAssociatedKeys = territoriesData.filter(territory => {
    return ['US-FM', 'US-MH', 'US-PW'].includes(territory)
  })
  const usTerritoriesKeys = territoriesData.filter(territory => {
    return ['US-AS', 'US-GU', 'US-MP', 'US-PR', 'US-VI'].includes(territory)
  })

  const usTerritories = territories
    .filter(territory => {
      return usTerritoriesKeys.includes(`US-${territory?.props?.label}`)
    })
    .sort((a, b) => {
      return a.props.label.localeCompare(b.props.label)
    })

  const freelyAssociatedStates = territories
    .filter(territory => {
      return freelyAssociatedKeys.includes(`US-${territory?.props?.label}`)
    })
    .sort((a, b) => {
      return a.props.label.localeCompare(b.props.label)
    })

  const isMobileViewport = isMobileTerritoryViewport(vizViewport)
  const useCompactTerritorySpacing = isMobileViewport || currentViewport === 'sm' || currentViewport === 'md'
  const SVG_GAP = 9
  const SVG_WIDTH = isMobileViewport ? TERRITORY_MOBILE_SVG_WIDTH : TERRITORY_DESKTOP_SVG_WIDTH

  return (
    territoriesData.length > 0 && (
      <>
        {/* Temporarily make the max width fit the image width */}
        <div>
          <div className='map-logo-container mt-4'>
            {'data' === config.general.type && logo && (
              <img src={logo} alt='' className='map-logo' style={{ height: LOGO_HEIGHT, width: 'auto' }} />
            )}
          </div>
          <div className='d-flex flex-wrap' style={{ columnGap: '1.5rem' }}>
            {(usTerritories.length > 0 || config.general.territoriesAlwaysShow) && (
              <div>
                <span className='territories-label' style={{ fontSize: isMobileViewport ? '0.8rem' : '1rem' }}>
                  {usTerritoriesLabel}
                </span>
                <span
                  className={`${useCompactTerritorySpacing ? 'mt-1 mb-3' : 'mt-2 '} d-flex territories`}
                  style={
                    {
                      minWidth: `${usTerritories.length * SVG_WIDTH + (usTerritories.length - 1) * SVG_GAP}px`,
                      '--territory-svg-max-width': `${SVG_WIDTH}px`,
                      '--territory-svg-min-width': `${SVG_WIDTH}px`
                    } as React.CSSProperties
                  }
                >
                  {usTerritories}
                </span>
              </div>
            )}
            {(freelyAssociatedStates.length > 0 || config.general.territoriesAlwaysShow) && (
              <div>
                <span className='territories-label' style={{ fontSize: isMobileViewport ? '0.8rem' : '1rem' }}>
                  {freelyAssociatedStatesLabel}
                </span>
                <span
                  className={`${useCompactTerritorySpacing ? 'mt-1 mb-3' : 'mt-2'} d-flex territories`}
                  style={
                    {
                      minWidth: `${
                        freelyAssociatedStates.length * SVG_WIDTH + (freelyAssociatedStates.length - 1) * SVG_GAP
                      }px`,
                      '--territory-svg-max-width': `${SVG_WIDTH}px`,
                      '--territory-svg-min-width': `${SVG_WIDTH}px`
                    } as React.CSSProperties
                  }
                >
                  {freelyAssociatedStates}
                </span>
              </div>
            )}
          </div>
        </div>
      </>
    )
  )
}

export default TerritoriesSection
