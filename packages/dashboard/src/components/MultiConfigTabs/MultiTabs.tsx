import { useContext, useMemo } from 'react'
import { DashboardContext, DashboardDispatchContext } from '../../DashboardContext'

import './multiconfigtabs.styles.css'
import { updateQueryParam } from '@cdc/core/helpers/queryStringUtils'
import {
  DashboardInactiveTabPanels,
  DashboardTabAnnouncement,
  DashboardTabDescription,
  getDashboardTabDescriptionId,
  getDashboardTabId,
  getDashboardTabPanelId
} from './multiDashboardAccessibility'
import { useDashboardTabKeyboard } from './useDashboardTabKeyboard'

const MultiTabs = ({ tabListId }: { tabListId: string }) => {
  const { config } = useContext(DashboardContext)
  const dispatch = useContext(DashboardDispatchContext)
  const tabs = useMemo<string[]>(
    () => (config.multiDashboards || []).map(({ label }) => label),
    [config.multiDashboards]
  )
  const activeTab = useMemo<number>(() => config.activeDashboard, [config.activeDashboard])
  const { tabListKeyboardProps, getTabFocusProps } = useDashboardTabKeyboard(activeTab)

  const load = (indexToSwitchTo: number) => {
    dispatch({ type: 'SWITCH_CONFIG', payload: indexToSwitchTo })
    updateQueryParam('cove-tab', indexToSwitchTo)
  }

  if (!config.multiDashboards) return null
  return (
    <>
      <ul
        className='nav nav-tabs multi-config-tabs mb-4'
        role='tablist'
        aria-label='Dashboards'
        {...tabListKeyboardProps}
      >
        {tabs.map((tab, index) => (
          <li key={tab + index} className='nav-item' role='presentation'>
            <button
              type='button'
              className={`nav-link${activeTab === index ? ' active' : ''}`}
              id={getDashboardTabId(tabListId, index)}
              role='tab'
              aria-selected={activeTab === index}
              aria-controls={getDashboardTabPanelId(tabListId, index)}
              aria-describedby={getDashboardTabDescriptionId(tabListId, index)}
              aria-posinset={index + 1}
              aria-setsize={tabs.length}
              {...getTabFocusProps(index)}
              onClick={() => load(index)}
            >
              {tab}
            </button>
          </li>
        ))}
      </ul>
      <DashboardInactiveTabPanels id={tabListId} activeTab={activeTab} count={tabs.length} />
      {config.multiDashboards.map((dashboard, index) => (
        <DashboardTabDescription
          key={dashboard.label + index}
          dashboard={dashboard}
          id={getDashboardTabDescriptionId(tabListId, index)}
        />
      ))}
      {config.multiDashboards[activeTab] && (
        <DashboardTabAnnouncement dashboard={config.multiDashboards[activeTab]} index={activeTab} total={tabs.length} />
      )}
    </>
  )
}

export default MultiTabs
