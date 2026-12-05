import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { useContext, useReducer } from 'react'
import { GlobalContext } from '@cdc/core/components/GlobalContext'
import { DashboardContext, DashboardDispatchContext } from '../../DashboardContext'
import dashboardReducer from '../../store/dashboard.reducer'
import MultiConfigTabs from './MultiConfigTabs'

const EditorTabs = () => {
  const context = useContext(DashboardContext)
  const [state, dispatch] = useReducer(dashboardReducer, {
    ...context,
    config: {
      ...context.config,
      activeDashboard: 0,
      multiDashboards: ['First', 'Second'].map(label => ({
        label,
        dashboard: context.config.dashboard,
        rows: [],
        visualizations: {}
      }))
    }
  })

  return (
    <DashboardContext.Provider value={{ ...context, ...state }}>
      <DashboardDispatchContext.Provider value={dispatch}>
        <MultiConfigTabs tabListId='editor-test' />
      </DashboardDispatchContext.Provider>
    </DashboardContext.Provider>
  )
}

const renderEditorTabs = () => {
  const openOverlay = vi.fn()

  render(
    <GlobalContext.Provider
      value={{
        overlay: { object: null, show: false, disableBgClose: false, actions: { openOverlay, toggleOverlay: vi.fn() } }
      }}
    >
      <EditorTabs />
    </GlobalContext.Provider>
  )

  return { openOverlay, user: userEvent.setup() }
}

describe('MultiConfigTabs keyboard editing', () => {
  it('moves focus with an arrow key and selects the focused tab with Enter', async () => {
    const { user } = renderEditorTabs()

    await user.tab()
    expect(screen.getByRole('tab', { name: 'First' })).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Second' })).toHaveFocus()
    await user.keyboard('{Enter}')

    expect(screen.getByRole('tab', { name: 'Second', selected: true })).toHaveFocus()
  })

  it('types a name with spaces and saves it with Enter', async () => {
    const { user } = renderEditorTabs()

    screen.getByRole('tab', { selected: true }).focus()
    await user.keyboard('{Enter}')
    await user.keyboard('New name{Enter}')

    expect(screen.getByRole('tab', { name: 'New name', selected: true })).toHaveFocus()
  })

  it('opens the delete confirmation from the delete button with Space', async () => {
    const { openOverlay, user } = renderEditorTabs()

    const tab = screen.getByRole('tab', { selected: true })
    tab.focus()
    screen.getByRole('button', { name: 'Delete dashboard First' }).focus()
    await user.keyboard(' ')

    expect(openOverlay).toHaveBeenCalledOnce()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(tab).toHaveAttribute('aria-selected', 'true')
  })

  it('keeps the reorder button available when keyboard focus moves to it', async () => {
    const { user } = renderEditorTabs()

    screen.getByRole('tab', { selected: true }).focus()
    await user.keyboard('{Enter}')
    await user.tab()
    expect(screen.getByRole('button', { name: 'Move dashboard tab right' })).toHaveFocus()
    await user.keyboard('{Enter}')

    expect(screen.getByRole('tab', { name: 'First', selected: true })).toHaveFocus()
    expect(screen.getByRole('tab', { name: 'First' })).toHaveAttribute('aria-posinset', '2')
  })
})
