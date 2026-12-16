import { createRoot } from 'react-dom/client'
import CdcMap from '../../../map/src/CdcMap'
// The deployable WCMS loader lives outside this repository. Provide its mount contract locally.
Object.assign(window, {
  CDC_Load_Viz: async () => {
    const container = document.querySelector<HTMLElement>('.wcms-viz-container[data-config-url]')
    if (!container || container.dataset.fixtureMounted) return
    container.dataset.fixtureMounted = 'true'
    const response = await fetch(container.dataset.configUrl!)
    const config = await response.json()
    createRoot(container).render(<CdcMap config={config} />)
    document.dispatchEvent(new CustomEvent('cove_loaded', { detail: { config } }))
  }
})
