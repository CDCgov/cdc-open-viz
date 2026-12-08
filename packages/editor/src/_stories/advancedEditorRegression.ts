import { expect, userEvent, waitFor, within } from 'storybook/test'
import { createPacedStoryAction, waitForEditor, waitForPresence } from '@cdc/core/helpers/testing'

type StoryStep = Parameters<typeof createPacedStoryAction>[0]

export const applyAdvancedTitle = async (
  { canvasElement, step }: { canvasElement: HTMLElement; step: StoryStep },
  { initialTitle, updatedTitle, helpLink }: { initialTitle: string; updatedTitle: string; helpLink: string }
) => {
  const canvas = within(canvasElement)
  const user = userEvent.setup()
  const interact = createPacedStoryAction(step)
  await waitForEditor(canvas)
  expect(await canvas.findByRole('heading', { name: initialTitle, exact: true })).toBeVisible()

  const advancedOptions = canvas.getByText('Advanced Options', { exact: true })
  await interact('Open Advanced Options', advancedOptions, () => user.click(advancedOptions))
  expect(canvas.getByRole('link', { name: new RegExp(`Get Help with ${helpLink}`) })).toBeVisible()
  const editor = (await waitForPresence('.advanced-json-editor', canvasElement)) as HTMLElement
  expect(editor).toBeVisible()

  const titleValue = editor.querySelector<HTMLElement>('#title_display')
  expect(titleValue).toBeVisible()
  expect(titleValue).toHaveTextContent(initialTitle)
  await interact('Open the JSON title field', titleValue!, () => user.dblClick(titleValue!))
  const titleInput = (await waitForPresence('#title_textarea', editor)) as HTMLTextAreaElement
  await interact('Change the JSON title', titleInput, async () => {
    await user.clear(titleInput)
    await user.type(titleInput, updatedTitle)
    await user.keyboard('{Enter}')
    await waitFor(() => expect(editor.querySelector('#title_display')).toHaveTextContent(updatedTitle))
  })
  expect(canvas.getByRole('heading', { name: initialTitle, exact: true })).toBeVisible()

  const apply = canvas.getByRole('button', { name: 'Apply Configuration Changes' })
  await interact('Apply the JSON and verify the rendered title', apply, async () => {
    await user.click(apply)
    expect(await canvas.findByRole('heading', { name: updatedTitle, exact: true })).toBeVisible()
  })
}
