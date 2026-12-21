import { expect, spyOn, userEvent, waitFor, within } from 'storybook/test'
import {
  createPacedStoryAction,
  waitForEditor,
  waitForOptionsToPopulate,
  type StorybookAction
} from '@cdc/core/helpers/testing'

type Canvas = ReturnType<typeof within>
type User = ReturnType<typeof userEvent.setup>
type StoryStep = Parameters<typeof createPacedStoryAction>[0]

export const openMarkupSection = async (scope: Canvas, user: User, name: string) => {
  const button = await scope.findByRole('button', { name, exact: true })
  if (button.getAttribute('aria-expanded') !== 'true') await user.click(button)
  await waitFor(() => expect(button).toHaveAttribute('aria-expanded', 'true'))
}

export const replaceMarkupText = async (user: User, input: HTMLElement, value: string) => {
  await user.click(input)
  await user.clear(input)
  await user.paste(value)
}

export const addMarkupVariable = async (canvasElement: HTMLElement, user: User, interact: StorybookAction) => {
  const canvas = within(canvasElement)
  await waitForEditor(canvas)
  await openMarkupSection(canvas, user, 'Markup Variables')
  const enable = canvas.getByRole('checkbox', { name: 'Enable Markup Variables' })
  expect(enable).not.toBeChecked()
  await interact('Enable markup variables', enable, () => user.click(enable))
  const add = canvas.getByRole('button', { name: /Add Variable/ })
  await interact('Add a markup variable', add, () => user.click(add))
  const row = canvas.getByText('Unnamed Variable').closest<HTMLElement>('.variable-item')!
  const variable = within(row)
  const edit = variable.queryByRole('button', { name: 'Edit' })
  if (edit) await user.click(edit)
  await openMarkupSection(variable, user, 'Basic Settings')
  const column = variable.getByRole<HTMLSelectElement>('combobox', { name: 'Data Column', exact: true })
  await waitForOptionsToPopulate(column)
  return { row, variable, column }
}

type MessageMarkupTest = {
  messageSelector: string
  numberColumn: string
  variableName: string
  numberTag: string
  numberPrefix: string
  firstValue: string
  groupedValue: string
  roundedValue: string
  conditionColumn: string
  conditionValue: string
  conditionalResult: string
}

export const verifyMessageMarkupVariables = async (
  { canvasElement, step }: { canvasElement: HTMLElement; step: StoryStep },
  test: MessageMarkupTest
) => {
  const canvas = within(canvasElement)
  const user = userEvent.setup()
  const interact = createPacedStoryAction(step)
  const { row, variable, column } = await addMarkupVariable(canvasElement, user, interact)
  const tag = () => variable.getByLabelText('Tag (auto-generated)')
  const expectMessage = (text: string) =>
    waitFor(() => {
      const message = canvasElement.querySelector(test.messageSelector)
      expect(message).toBeVisible()
      expect(message?.textContent?.replace(/\s+/g, ' ').trim()).toBe(text)
    })

  const setMessage = async (markup: string, expected: string) => {
    await openMarkupSection(canvas, user, 'General')
    const input = canvas.getByLabelText(/^Message/, { selector: 'textarea' })
    await interact('Insert the variable tag in the message', input, async () => {
      await replaceMarkupText(user, input, markup)
      await expectMessage(expected)
    })
  }

  await interact(`Choose the ${test.numberColumn} column`, column, () => user.selectOptions(column, test.numberColumn))
  const name = variable.getByLabelText('Variable Name')
  await interact('Name the variable and verify its tag', name, async () => {
    await replaceMarkupText(user, name, test.variableName)
    await waitFor(() => expect(tag()).toHaveValue(test.numberTag))
  })
  await openMarkupSection(variable, user, 'Conditions')
  await user.selectOptions(variable.getByLabelText(/^Display all matching rows/), 'no')
  await setMessage(`${test.numberPrefix} ${test.numberTag}`, `${test.numberPrefix} ${test.firstValue}`)

  await openMarkupSection(canvas, user, 'Markup Variables')
  await openMarkupSection(variable, user, 'Formatting Options')
  const commas = variable.getByLabelText('Format numbers with commas')
  await interact('Format numbers with commas', commas, async () => {
    await user.click(commas)
    expect(commas).toBeChecked()
    await expectMessage(`${test.numberPrefix} ${test.groupedValue}`)
  })
  const decimals = variable.getByRole('spinbutton')
  await interact('Show two decimal places', decimals, async () => {
    await user.type(decimals, '2')
    await expectMessage(`${test.numberPrefix} ${test.roundedValue}`)
  })

  const setCondition = async (expected?: string) => {
    await openMarkupSection(variable, user, 'Conditions')
    await user.click(variable.getByRole('button', { name: /Add Condition/ }))
    await user.selectOptions(variable.getByLabelText('Column', { exact: true }), test.conditionColumn)
    const value = variable.getByLabelText('Value', { exact: true })
    await interact(`Use only the ${test.conditionValue} row`, value, async () => {
      await user.selectOptions(value, test.conditionValue)
      if (expected) await expectMessage(expected)
    })
  }

  await setCondition(`${test.numberPrefix} ${test.conditionalResult}`)
  await user.click(variable.getByRole('button', { name: 'Remove Condition', exact: true }))

  await openMarkupSection(variable, user, 'Basic Settings')
  const dateColumn = variable.getByRole('combobox', { name: 'Data Column', exact: true })
  await interact('Switch the variable to Report Date', dateColumn, async () => {
    await user.selectOptions(dateColumn, 'Report Date')
    expect(variable.getByLabelText('Source')).toHaveValue('column')
    expect(tag()).toHaveValue('{{report-date}}')
  })
  await openMarkupSection(variable, user, 'Formatting Options')
  await replaceMarkupText(user, variable.getByLabelText('Date Parse Format'), '%Y-%m-%d')
  await replaceMarkupText(user, variable.getByLabelText('Date Display Format'), '%B %-d, %Y')
  await setMessage('Report date: {{report-date}}', 'Report date: January 15, 2026')
  const locale = canvas.getByLabelText(/^Language for dates and numbers/)
  await interact('Display the report date in Spanish', locale, async () => {
    await user.selectOptions(locale, 'es-MX')
    await expectMessage('Report date: enero 15, 2026')
  })
  await interact('Restore the English report date', locale, async () => {
    await user.selectOptions(locale, 'en-US')
    await expectMessage('Report date: January 15, 2026')
  })

  await openMarkupSection(canvas, user, 'Markup Variables')
  await openMarkupSection(variable, user, 'Basic Settings')
  const optionalColumn = variable.getByRole('combobox', { name: 'Data Column', exact: true })
  await interact('Switch the variable to Optional', optionalColumn, async () => {
    await user.selectOptions(optionalColumn, 'Optional')
    expect(tag()).toHaveValue('{{optional}}')
  })
  await setMessage('Optional: {{optional}}', 'Optional: Present')
  await openMarkupSection(canvas, user, 'Markup Variables')
  await setCondition()
  await openMarkupSection(variable, user, 'Formatting Options')
  const hideOnNull = variable.getByLabelText('Hide section when value is null')
  await interact('Hide the missing value', hideOnNull, async () => {
    await user.click(hideOnNull)
    expect(hideOnNull).toBeChecked()
    await expectMessage('Optional:')
  })

  await user.click(variable.getByRole('button', { name: 'Close', exact: true }))
  const edit = variable.getByRole('button', { name: 'Edit', exact: true })
  expect(edit).toBeVisible()
  await user.click(edit)
  expect(variable.getByRole('button', { name: 'Close', exact: true })).toBeVisible()
  const add = canvas.getByRole('button', { name: /Add Variable/ })
  await interact('Add a second variable', add, () => user.click(add))
  expect(canvasElement.querySelectorAll('.variable-item')).toHaveLength(2)
  const unnamed = canvas.getByText('Unnamed Variable').closest<HTMLElement>('.variable-item')!
  const remove = within(unnamed).getByRole('button', { name: 'Delete Variable' })
  const confirmDelete = spyOn(window, 'confirm').mockReturnValue(true)
  try {
    await interact('Delete only the unused variable', remove, async () => {
      await user.click(remove)
      await waitFor(() => expect(canvasElement.querySelectorAll('.variable-item')).toHaveLength(1))
      expect(confirmDelete).toHaveBeenCalledWith('Are you sure you want to delete the variable "Unnamed Variable"?')
      expect(row).toBeInTheDocument()
      await expectMessage('Optional:')
    })
  } finally {
    confirmDelete.mockRestore()
  }
}
