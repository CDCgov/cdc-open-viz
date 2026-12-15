import type { Meta, StoryObj } from '@storybook/react-vite'
import { within, userEvent, expect, waitFor } from 'storybook/test'
import CdcMap from '../CdcMap'
import usaStateGradientConfig from './_mock/usa-state-gradient.json'
import {
  createPacedStoryAction,
  openEditorAccordion,
  performAndAssert,
  waitForEditor,
  waitForPresence
} from '@cdc/core/helpers/testing'

type Story = StoryObj<typeof CdcMap>

const mapMeta: Meta<typeof CdcMap> = {
  title: 'Regression Tests/Shared/Data Table/Map',
  component: CdcMap,
  parameters: {
    layout: 'fullscreen'
  }
}

export default mapMeta

const DEFAULT_ARGS = {
  isEditor: true,
  config: {
    ...usaStateGradientConfig,
    general: {
      ...usaStateGradientConfig.general,
      title: 'Download-only map title',
      showTitle: false
    }
  }
}

export const DataTableSectionTests: Story = {
  args: {
    ...DEFAULT_ARGS
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement)

    await waitForEditor(canvas)
    await waitForPresence('.map-container', canvasElement)

    const interact = createPacedStoryAction(step)
    const check = async <T,>(...args: Parameters<typeof performAndAssert<T>>) => {
      await step(args[0], () => performAndAssert(...args))
    }
    const accordion = await canvas.findByRole('button', {
      name: (name, element) =>
        name === 'Data Table' && element?.getAttribute('data-accordion-component') === 'AccordionItemButton'
    })
    if (accordion.getAttribute('aria-expanded') !== 'true') {
      await interact('Open the Data Table editor panel', accordion, () => userEvent.click(accordion))
    }

    const controls = within(accordion.closest<HTMLElement>('[data-accordion-component="AccordionItem"]')!)
    const tableHeading = () => canvasElement.querySelector('.data-table-heading')
    const table = () => canvasElement.querySelector('.data-table-container table.data-table')
    const title = await controls.findByLabelText(/^Data Table Title/)
    await interact('Name the table State Population Data', title, async () => {
      await userEvent.clear(title)
      await userEvent.type(title, 'State Population Data')
      await waitFor(() => expect(tableHeading()).toHaveTextContent('State Population Data'))
    })

    expect(tableHeading()).toHaveClass('collapsed')
    const expanded = controls.getByRole('checkbox', { name: /^Map loads with data table expanded/ })
    await interact('Set the table to open expanded', expanded, async () => {
      await userEvent.click(expanded)
      expect(expanded).toBeChecked()
    })

    const show = controls.getByRole('checkbox', { name: /^Show Data Table/ })
    await interact('Hide the supporting table', show, async () => {
      await userEvent.click(show)
      await waitFor(() => expect(tableHeading()).not.toBeInTheDocument())
    })
    await interact('Show the table with the new expansion setting', show, async () => {
      await userEvent.click(show)
      await waitFor(() => {
        expect(tableHeading()).toHaveTextContent('State Population Data')
        expect(tableHeading()).not.toHaveClass('collapsed')
        expect(table()).toBeVisible()
      })
    })

    const caption = controls.getByLabelText(/^Screen Reader Description/)
    const description = 'Table showing <strong>state population data</strong> by region'
    await interact('Describe the table for screen readers', caption, async () => {
      await userEvent.clear(caption)
      await userEvent.type(caption, description)
      await waitFor(() => expect(table()?.querySelector('caption')).toHaveTextContent(description))
    })

    const wrapColumnsCheckbox = Array.from(canvasElement.querySelectorAll('input[type="checkbox"]')).find(checkbox => {
      const label = checkbox.closest('label')
      return label?.textContent?.includes('WRAP DATA TABLE COLUMNS')
    }) as HTMLInputElement

    await check(
      'Wrap Columns → Toggle wrapping',
      () => {
        const dataTable = canvasElement.querySelector('.data-table')
        const firstCell = dataTable?.querySelector('tbody td')
        const whiteSpace = firstCell ? window.getComputedStyle(firstCell).whiteSpace : ''
        return {
          whiteSpace,
          hasCells: Boolean(firstCell)
        }
      },
      async () => {
        await userEvent.click(wrapColumnsCheckbox)
      },
      (before, after) => {
        // When wrap is enabled, white-space should be 'normal' or 'unset', not 'nowrap'
        return after.hasCells && before.whiteSpace === 'nowrap' && after.whiteSpace !== 'nowrap'
      }
    )

    // ==========================================================================
    // TEST: Show Non Geographic Data
    // ==========================================================================
    const showNonGeoDataCheckbox = Array.from(canvasElement.querySelectorAll('input[type="checkbox"]')).find(
      checkbox => {
        const label = checkbox.closest('label')
        return label?.textContent?.includes('Show Non Geographic Data')
      }
    ) as HTMLInputElement

    await check(
      'Show Non Geographic Data → Toggle visibility',
      () => {
        const dataTable = canvasElement.querySelector('.data-table')
        const rows = Array.from(dataTable?.querySelectorAll('tbody tr') || [])
        const rowCount = rows.length
        return {
          rowCount
        }
      },
      async () => {
        await userEvent.click(showNonGeoDataCheckbox)
      },
      (before, after) => {
        // Toggling non-geographic data should add rows to the table (overall data object)
        return after.rowCount > before.rowCount
      }
    )

    // ==========================================================================
    // TEST: Index Column Header
    // ==========================================================================
    const indexColumnHeaderInput = Array.from(canvasElement.querySelectorAll('input[type="text"]')).find(input => {
      const label = input.closest('label')
      return label?.textContent?.includes('Index Column Header')
    }) as HTMLInputElement

    await check(
      'Index Column Header → Set custom header',
      () => {
        const dataTable = canvasElement.querySelector('.data-table')
        const firstHeader = dataTable?.querySelector('thead th')
        return {
          headerText: firstHeader?.textContent?.trim() || ''
        }
      },
      async () => {
        await userEvent.clear(indexColumnHeaderInput)
        await userEvent.type(indexColumnHeaderInput, 'State/Territory')
      },
      (before, after) => {
        return after.headerText.includes('State/Territory')
      }
    )

    // ==========================================================================
    // TEST: Limit Table Height
    // ==========================================================================
    const limitHeightCheckbox = Array.from(canvasElement.querySelectorAll('input[type="checkbox"]')).find(checkbox => {
      const label = checkbox.closest('label')
      return label?.textContent?.includes('Limit Table Height')
    }) as HTMLInputElement

    await check(
      'Limit Table Height → Enable height limit',
      () => {
        // Check if the "Data Table Height" input field appears (conditional rendering)
        const heightInput = Array.from(canvasElement.querySelectorAll('input[type="number"]')).find(input => {
          const label = input.closest('label')
          return label?.textContent?.includes('Data Table Height')
        })
        return {
          hasHeightInput: Boolean(heightInput)
        }
      },
      async () => {
        await userEvent.click(limitHeightCheckbox)
      },
      (before, after) => {
        // After enabling, the "Data Table Height" input field should appear
        return !before.hasHeightInput && after.hasHeightInput
      }
    )

    // ==========================================================================
    // TEST: Table Cell Min Width
    // ==========================================================================
    const cellMinWidthInput = Array.from(canvasElement.querySelectorAll('input[type="number"]')).find(input => {
      const label = input.closest('label')
      return label?.textContent?.includes('Table Cell Min Width')
    }) as HTMLInputElement

    await check(
      'Table Cell Min Width → Set minimum width',
      () => {
        const dataTable = canvasElement.querySelector('.data-table')
        const firstCell = dataTable?.querySelector('thead th')
        const minWidth = firstCell ? window.getComputedStyle(firstCell).minWidth : ''
        return {
          minWidth
        }
      },
      async () => {
        await userEvent.clear(cellMinWidthInput)
        await userEvent.type(cellMinWidthInput, '150')
      },
      (before, after) => {
        // After setting min width to 150px, cells should have minWidth of 150px
        return before.minWidth !== after.minWidth && after.minWidth === '150px'
      }
    )

    // ==========================================================================
    // TEST: Fix First Column
    // ==========================================================================
    const stickyFirstColumnCheckbox = Array.from(canvasElement.querySelectorAll('input[type="checkbox"]')).find(
      checkbox => checkbox.closest('label')?.textContent?.includes('Fix First Column')
    ) as HTMLInputElement

    await check(
      'Fix First Column → Keep first column visible during horizontal scrolling',
      () => {
        const dataTable = canvasElement.querySelector('table.data-table')
        const firstHeader = dataTable?.querySelector('thead th:first-child')
        const firstCell = dataTable?.querySelector('tbody tr:not(.row-group) td:first-child:not([colspan])')

        return {
          enabled: dataTable?.classList.contains('data-table--sticky-first-column') ?? false,
          headerPosition: firstHeader ? window.getComputedStyle(firstHeader).position : '',
          cellPosition: firstCell ? window.getComputedStyle(firstCell).position : ''
        }
      },
      async () => {
        await userEvent.click(stickyFirstColumnCheckbox)
      },
      (before, after) =>
        !before.enabled && after.enabled && after.headerPosition === 'sticky' && after.cellPosition === 'sticky'
    )

    // ==========================================================================
    // TEST: Show Download CSV Link
    // ==========================================================================
    const showDownloadCheckbox = Array.from(canvasElement.querySelectorAll('input[type="checkbox"]')).find(checkbox => {
      const label = checkbox.closest('label')
      return label?.textContent?.includes('Show Download CSV Link')
    }) as HTMLInputElement

    // First toggle it off, then back on
    await check(
      'Show Download CSV Link → Toggle off',
      () => {
        const downloadLink = canvasElement.querySelector(
          'button[aria-label="Download this data in a CSV file format."]'
        )
        return {
          hasDownloadLink: Boolean(downloadLink)
        }
      },
      async () => {
        await userEvent.click(showDownloadCheckbox)
      },
      (before, after) => {
        // After disabling, the download link should disappear
        return before.hasDownloadLink && !after.hasDownloadLink
      }
    )

    await check(
      'Show Download CSV Link → Toggle back on',
      () => {
        const downloadLink = canvasElement.querySelector(
          'button[aria-label="Download this data in a CSV file format."]'
        )
        return {
          hasDownloadLink: Boolean(downloadLink)
        }
      },
      async () => {
        await userEvent.click(showDownloadCheckbox)
      },
      (before, after) => {
        // After re-enabling, the download link should reappear
        return !before.hasDownloadLink && after.hasDownloadLink
      }
    )

    // ==========================================================================
    // TEST: Download Filename
    // ==========================================================================
    const downloadFilenameInput = await canvas.findByLabelText<HTMLInputElement>(/Download Filename/i)

    await check(
      'Download Filename → Set custom filename',
      () => ({ value: downloadFilenameInput.value }),
      async () => {
        await userEvent.clear(downloadFilenameInput)
        await userEvent.type(downloadFilenameInput, 'map-report')
      },
      (before, after) => before.value !== after.value && after.value === 'map-report'
    )

    // ==========================================================================
    // TEST: Show Link Below Table
    // ==========================================================================
    const showLinkBelowCheckbox = Array.from(canvasElement.querySelectorAll('input[type="checkbox"]')).find(
      checkbox => {
        const label = checkbox.closest('label')
        return label?.textContent?.includes('Show Link Below Table')
      }
    ) as HTMLInputElement

    // First toggle it off (move link above), then back on (move link below)
    await check(
      'Show Link Below Table → Toggle off (move above)',
      () => {
        const dataTableContainer = canvasElement.querySelector('.data-table-container')
        const downloadSection = canvasElement.querySelector('.download-links')
        // Check if download link is positioned after the data table
        const containerRect = dataTableContainer?.getBoundingClientRect()
        const downloadRect = downloadSection?.getBoundingClientRect()
        const isBelow = downloadRect && containerRect && downloadRect.top > containerRect.bottom
        return {
          isBelow: Boolean(isBelow)
        }
      },
      async () => {
        await userEvent.click(showLinkBelowCheckbox)
      },
      (before, after) => {
        // After disabling, download link should move above the table
        return before.isBelow && !after.isBelow
      }
    )

    await check(
      'Show Link Below Table → Toggle back on (move below)',
      () => {
        const dataTableContainer = canvasElement.querySelector('.data-table-container')
        const downloadSection = canvasElement.querySelector('.download-links')
        const containerRect = dataTableContainer?.getBoundingClientRect()
        const downloadRect = downloadSection?.getBoundingClientRect()
        const isBelow = downloadRect && containerRect && downloadRect.top > containerRect.bottom
        return {
          isBelow: Boolean(isBelow)
        }
      },
      async () => {
        await userEvent.click(showLinkBelowCheckbox)
      },
      (before, after) => {
        // After re-enabling, download link should move back below the table
        return !before.isBelow && after.isBelow
      }
    )

    // ==========================================================================
    // TEST: Enable Image Download
    // ==========================================================================
    const enableImageDownloadCheckbox = Array.from(canvasElement.querySelectorAll('input[type="checkbox"]')).find(
      checkbox => {
        const label = checkbox.closest('label')
        return label?.textContent?.includes('Enable Image Download')
      }
    ) as HTMLInputElement

    await check(
      'Enable Image Download → Enable button',
      () => {
        const downloadImgButton = Array.from(canvasElement.querySelectorAll('button')).find(
          button =>
            button.getAttribute('aria-label') === 'Download Map as Image' ||
            button.getAttribute('title') === 'Download Map as Image' ||
            (button.textContent?.includes('Download Map') && button.textContent?.includes('PNG'))
        )
        return {
          hasDownloadImgButton: Boolean(downloadImgButton)
        }
      },
      async () => {
        await userEvent.click(enableImageDownloadCheckbox)
      },
      (before, after) => {
        // After enabling, the download image button should appear
        return !before.hasDownloadImgButton && after.hasDownloadImgButton
      }
    )

    const includeHiddenTitleCheckbox = canvas.getByLabelText<HTMLInputElement>(/Include Hidden Map Title in Download/i)

    await check(
      'Include Hidden Map Title → Add export-only title',
      () => {
        const exportOnlyTitle = canvasElement.querySelector('[data-download-only]')
        return {
          exists: Boolean(exportOnlyTitle),
          isHidden: exportOnlyTitle?.hasAttribute('hidden') ?? false,
          text: exportOnlyTitle?.textContent?.trim() || ''
        }
      },
      async () => {
        await userEvent.click(includeHiddenTitleCheckbox)
      },
      (before, after) => {
        return !before.exists && after.exists && after.isHidden && after.text.includes('Download-only map title')
      }
    )
  }
}

export const NumericColumnSorting: Story = {
  name: 'MAP-002 — Numeric Column Sorting',
  args: {
    ...DEFAULT_ARGS,
    config: {
      ...DEFAULT_ARGS.config,
      data: usaStateGradientConfig.data.filter(row => ['Alabama', 'Alaska', 'Arizona'].includes(row.STATE)),
      formattedData: undefined,
      table: { ...usaStateGradientConfig.table, expanded: true }
    }
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement)
    await waitForEditor(canvas)
    const controls = within(await openEditorAccordion(canvasElement, 'Data Table'))
    const table = (await waitForPresence('.data-table-container table.data-table', canvasElement)) as HTMLTableElement
    const rateHeader = within(table).getByRole('columnheader', { name: /^Rate/ })
    const values = () => Array.from(table.tBodies[0].rows, row => Number(row.cells[1].textContent))
    const interact = createPacedStoryAction(step)

    const defaultColumn = controls.getByRole('combobox', { name: /^Default Sort Column/ })
    await interact('Sort by Rate in ascending order', defaultColumn, async () => {
      await userEvent.selectOptions(defaultColumn, 'primary')
      await waitFor(() => expect(values()).toEqual([0, 40, 130]))
    })
    const direction = controls.getByRole('combobox', { name: /^Sort Direction/ })
    await interact('Change the default sort to descending', direction, async () => {
      await userEvent.selectOptions(direction, 'desc')
      await waitFor(() => expect(values()).toEqual([130, 40, 0]))
    })
    await interact('Clear the sort from the Rate header', rateHeader, async () => {
      await userEvent.click(rateHeader)
      await waitFor(() => expect(rateHeader).not.toHaveAttribute('aria-sort'))
    })
    await interact('Sort ascending from the Rate header', rateHeader, async () => {
      await userEvent.click(rateHeader)
      await waitFor(() => expect(values()).toEqual([0, 40, 130]))
      expect(rateHeader).toHaveAttribute('aria-sort', 'ascending')
    })
  }
}
