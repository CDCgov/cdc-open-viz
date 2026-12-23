import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { waitForOptionsToPopulate } from '@cdc/core/helpers/testing'
import config from '../../examples/state-county-profiles.json'
import Dashboard from '../CdcDashboard'
import type { DashboardConfig } from '../types/DashboardConfig'

const meta: Meta<typeof Dashboard> = {
  title: 'Components/Pages/Dashboard/State County Profiles',
  component: Dashboard,
  parameters: { layout: 'fullscreen' }
}

export default meta
type Story = StoryObj<typeof Dashboard>

export const StateCountyProfiles: Story = {
  args: {
    config: config as DashboardConfig,
    isEditor: false
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const stateFilter = await canvas.findByLabelText<HTMLSelectElement>('State', { selector: 'select' })
    await waitForOptionsToPopulate(stateFilter, 50)
    const states = Array.from(stateFilter.options, option => option.value)
    expect(states).toHaveLength(50)
    expect(states).toContain('North Dakota')

    await waitFor(() => {
      expect(canvasElement.querySelector('.cdc-callout__value')).toHaveTextContent(/^67$/)
      expect(canvas.getByRole('img', { name: /Alabama county map/ }).querySelector('.county--01001')).toBeVisible()
    })

    const selectNorthDakota = async () => {
      await userEvent.selectOptions(stateFilter, 'North Dakota')
      await waitFor(() => {
        expect(stateFilter).toHaveValue('North Dakota')
        expect(canvas.getByText('No county data available for this state.')).toBeVisible()
        expect(canvasElement.querySelector('.cdc-callout__value')).toBeNull()
        const map = canvas.getByRole('img', { name: /North Dakota county map/ })
        expect(map.querySelector('.state-path[d]')).toBeVisible()
        expect(map.querySelector('.county--Burleigh')).toBeVisible()
        expect(map.querySelector('.county--38015')).toBeNull()
      })
    }

    await selectNorthDakota()

    await userEvent.selectOptions(stateFilter, 'Delaware')
    await waitFor(() => {
      expect(canvasElement.querySelector('.cdc-callout__content')).toHaveTextContent('Delaware')
      expect(canvasElement.querySelector('.cdc-callout__value')).toHaveTextContent(/^3$/)
      expect(canvas.queryByText('No county data available for this state.')).toBeNull()
      const map = canvas.getByRole('img', { name: /Delaware county map/ })
      expect(map.querySelector('.county--10001')).toBeVisible()
      expect(map.querySelector('.county--01001')).toBeNull()
    })

    await selectNorthDakota()
  }
}
