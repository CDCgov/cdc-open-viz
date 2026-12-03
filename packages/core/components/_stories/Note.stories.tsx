import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, within } from 'storybook/test'

import Note from '../elements/Note'

const meta = {
  title: 'Components/Molecules/Note',
  component: Note
} satisfies Meta<typeof Note>

export default meta

export const DuplicateRows: StoryObj<typeof meta> = {
  args: {
    'aria-label': 'Duplicate rows',
    children: (
      <>
        Multiple rows share the same Date/Category Axis value in <strong>Month</strong>. Use a filter or update your
        source data to resolve rows that overlap within a series.
      </>
    )
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('note', { name: 'Duplicate rows' })).toBeVisible()
  }
}
