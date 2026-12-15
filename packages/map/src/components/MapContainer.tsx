import React from 'react'
import Modal from './Modal'
import UsaMap from './UsaMap'
import WorldMap from './WorldMap'
import { MapConfig } from '../types/MapConfig'
import { LOGO_HEIGHT } from '../helpers/constants'

interface MapContainerProps {
  config: MapConfig
  modal: any
  currentViewport: string
  geoType: string
  general: any
  logo: string
  mapSvgRef: React.RefObject<HTMLElement>
}

const MapContainer: React.FC<MapContainerProps> = ({
  config,
  modal,
  currentViewport,
  geoType,
  general,
  logo,
  mapSvgRef
}) => {
  return (
    <section className='outline-none geography-container w-100 position-relative' ref={mapSvgRef} tabIndex={0}>
      {currentViewport && (
        <>
          {modal && <Modal />}
          {'single-state' === geoType && <UsaMap.SingleState />}
          {'us' === geoType && 'us-geocode' !== config.general.type && <UsaMap.State />}
          {'us-region' === geoType && <UsaMap.Region />}
          {'us-county' === geoType && <UsaMap.County />}
          {'world' === geoType && <WorldMap />}
          {
            /* logo is handled in UsaMap.State when applicable */
            // prettier-ignore
            'data' === general.type && logo && ('us' !== geoType || 'us-geocode' === general.type) && (
              <div className='map-logo-container'>
                <img src={logo} alt='' className='map-logo' style={{ height: LOGO_HEIGHT, width: 'auto' }} />
              </div>
            )
          }
        </>
      )}
    </section>
  )
}

export default MapContainer
