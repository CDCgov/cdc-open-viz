import path from 'node:path'
import fs from 'node:fs'
import vm from 'node:vm'
import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { testStandaloneBuild } from '@cdc/core/helpers/tests/testStandaloneBuild.ts'
import { describe, it, expect, vi, afterEach } from 'vitest'
import fetchRemoteData from '@cdc/core/helpers/fetchRemoteData'
import CdcDataBite from '../CdcDataBite'

vi.mock('@cdc/core/helpers/fetchRemoteData', () => ({
  default: vi.fn()
}))

vi.mock('resize-observer-polyfill', () => ({
  default: vi.fn(function ResizeObserver() {
    return {
      observe: vi.fn(),
      unobserve: vi.fn(),
      disconnect: vi.fn()
    }
  })
}))

vi.mock('@cdc/core/components/ui/TrendArrow', () => ({
  default: ({ label, wrapperClassName = '' }) => (
    <span className={['mock-trend-arrow-wrap', wrapperClassName].join(' ').trim()}>
      <span className='mock-trend-arrow'>{label || 'Trend'}</span>
    </span>
  )
}))

vi.mock('@cdc/core/components/ui/Icon', () => ({
  default: ({ display }) => <span data-testid='mock-icon'>{display}</span>
}))

vi.mock('@cdc/core/components/AdvancedEditor', () => ({
  default: () => null
}))

afterEach(() => {
  vi.restoreAllMocks()
})

const extractMarkedExampleConfig = (content, label) => {
  const match = content.match(
    /<!-- README_EXAMPLE_CONFIG_START -->\s*```jsx\s*([\s\S]*?)\s*```\s*<!-- README_EXAMPLE_CONFIG_END -->/
  )
  expect(match, `${label} should contain a marked README example block`).toBeTruthy()
  const configMatch = match[1].match(/const config = (\{[\s\S]*?\})\n\nfunction App\(\)/)
  expect(configMatch, `${label} should define const config before function App()`).toBeTruthy()
  return vm.runInNewContext(`(${configMatch[1]})`)
}

const fallbackImageUrl = 'https://example.com/limited-no-data.png'
const veryLowImageUrl = 'https://example.com/very-low.png'

const dynamicImageConfig = (value, dataFunction = 'Sum') => ({
  type: 'data-bite',
  theme: 'theme-blue',
  dataColumn: 'value',
  dataFunction,
  bitePosition: 'Bottom',
  biteFontSize: '17',
  biteStyle: 'body',
  biteBody: '',
  dataFormat: {
    prefix: '',
    suffix: '',
    commas: false,
    roundToPlace: 2
  },
  imageData: {
    display: 'dynamic',
    url: fallbackImageUrl,
    alt: 'Limited / No Data',
    options: [
      {
        source: veryLowImageUrl,
        arguments: [{ operator: '<=', threshold: '2.7' }],
        alt: 'Very Low',
        secondArgument: false
      }
    ]
  },
  data: [{ value }]
})

const circleConfig = (visual = {}, overrides = {}) => ({
  type: 'data-bite',
  theme: 'theme-blue',
  biteStyle: 'tp5',
  title: 'Circle metric',
  biteBody: 'Message',
  dataColumn: 'value',
  dataFunction: 'Pass Through',
  dataFormat: { prefix: '$', suffix: '%', commas: true, roundToPlace: 0 },
  visual: { showTitle: true, ...visual },
  data: [{ value: 1234, trend: 'increase', status: 'alert' }],
  ...overrides
})

describe('TP5 circles', () => {
  it.each([
    [false, false, true],
    [true, false, false],
    [false, true, false],
    [true, true, false]
  ])('reserves flag space for white background %s and data colors %s', (whiteBackground, dataColors, hasFlag) => {
    const { container } = render(
      <CdcDataBite
        config={circleConfig(
          { whiteBackground },
          {
            dataColors: dataColors
              ? { column: 'status', mappings: [{ sourceValue: 'alert', color: '#ff0000' }] }
              : undefined
          }
        )}
      />
    )
    const callout = container.querySelector('.cdc-callout')
    expect(callout.classList.contains('cdc-callout--has-flag')).toBe(hasFlag)
    expect(Boolean(callout.querySelector('.cdc-callout__flag'))).toBe(hasFlag)
  })

  it.each([undefined, 'off'])('preserves plain values for circle mode %s', circleStyle => {
    const { container } = render(<CdcDataBite config={circleConfig({ circleStyle })} />)
    expect(container.querySelector('.cdc-callout__value-circle')).not.toBeInTheDocument()
    expect(container.querySelector('.cdc-callout__value')).toHaveTextContent('$1,234%')
  })

  it.each([
    ['light', false, false],
    ['light', true, true],
    ['dark', false, true],
    ['dark', true, false]
  ])('renders %s circles with white background %s and stacked layout %s', (circleStyle, whiteBackground, useWrap) => {
    const { container } = render(<CdcDataBite config={circleConfig({ circleStyle, whiteBackground, useWrap })} />)
    const circle = container.querySelector('.cdc-callout__value-circle')
    expect(circle).toHaveClass(`cdc-callout__value-circle--${circleStyle}`)
    expect(circle).toHaveTextContent('$1,234%')
    expect(circle.querySelector('.cdc-callout__value')).toHaveStyle({ fontSize: '36px' })
    expect(container.querySelector('.cdc-callout__body')).toHaveClass(
      useWrap ? 'cdc-callout__body--content-below' : 'cdc-callout__body--content-right'
    )
    expect(container.querySelector('.cove-visualization__body').classList.contains('white-background-style')).toBe(
      whiteBackground
    )
  })

  it.each([
    [18, 18],
    ['32', 32],
    [undefined, 36],
    ['', 36],
    [0, 36],
    [-2, 36],
    ['invalid', 36],
    [Infinity, 36]
  ])('uses a valid circle font size for %s', (circleFontSize, expected) => {
    const { container } = render(<CdcDataBite config={circleConfig({ circleStyle: 'light', circleFontSize })} />)
    expect(container.querySelector('.cdc-callout__value')).toHaveStyle({ fontSize: `${expected}px` })
  })

  it('ignores circle settings outside TP5', () => {
    const { container } = render(<CdcDataBite config={circleConfig({ circleStyle: 'dark' }, { biteStyle: 'body' })} />)
    expect(container.querySelector('.cdc-callout__value-circle')).not.toBeInTheDocument()
  })

  it.each(['', 'Compared with last year'])('keeps trends outside circles with label "%s"', upLabel => {
    const { container } = render(
      <CdcDataBite
        config={circleConfig(
          { circleStyle: 'dark' },
          {
            trendIndicator: {
              mode: 'categorical',
              column: 'trend',
              upLabel,
              mappings: [{ sourceValue: 'increase', arrowType: 'up' }]
            }
          }
        )}
      />
    )
    expect(container.querySelector('.cdc-callout__value-circle .mock-trend-arrow')).not.toBeInTheDocument()
    expect(container.querySelector('.mock-trend-arrow')).toBeInTheDocument()
    expect(
      container.querySelector(upLabel ? '.cdc-callout__trend-row' : '.cdc-callout__trend-slot--inline')
    ).toBeInTheDocument()
  })

  it.each([false, true])('preserves data-driven card colors with white background %s', whiteBackground => {
    const { container } = render(
      <CdcDataBite
        config={circleConfig(
          { circleStyle: 'dark', whiteBackground },
          {
            dataColors: { column: 'status', mappings: [{ sourceValue: 'alert', color: '#ff0000' }] }
          }
        )}
      />
    )
    expect(container.querySelector('.cdc-callout')).toHaveStyle({ backgroundColor: '#ff0000' })
    expect(container.querySelector('.cdc-callout__value-circle')).toHaveTextContent('$1,234%')
  })
})

describe('Data Bite', () => {
  it('makes the data bite content keyboard focusable', () => {
    const { container } = render(<CdcDataBite config={circleConfig()} />)

    expect(container.querySelector('.cove-visualization__inner')).toHaveAttribute('tabindex', '0')
  })

  it('Can be built in isolation', async () => {
    const pkgDir = path.join(__dirname, '..')
    const result = await testStandaloneBuild(pkgDir)
    expect(result).toBe(true)
  }, 300000)

  it('renders when config.general is omitted', async () => {
    render(
      <CdcDataBite
        config={{
          type: 'data-bite',
          theme: 'theme-blue',
          title: 'Test title',
          biteBody: 'Test body',
          subtext: 'Test subtext',
          data: []
        }}
      />
    )

    expect(await screen.findByText('Test body')).toBeInTheDocument()
    expect(screen.getByText('Test subtext')).toBeInTheDocument()
  })

  it('uses dashboard raw data for editor column options when rendered data is empty', async () => {
    render(
      <CdcDataBite
        isDashboard={true}
        isEditor={true}
        rawData={[{ metric: 42, region: 'East' }]}
        config={{
          type: 'data-bite',
          theme: 'theme-blue',
          title: 'Test title',
          biteBody: 'Test body',
          data: []
        }}
      />
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Data' }, { timeout: 5000 }))

    const dataColumnSelect = screen.getByLabelText('Data Column')
    const options = Array.from(dataColumnSelect.options).map(option => option.value)

    expect(options).toEqual(expect.arrayContaining(['metric', 'region']))
  })

  it('keeps the minimal example in sync with the README docs', () => {
    const pkgRoot = path.join(__dirname, '..', '..')
    const minimalExamplePath = path.join(pkgRoot, 'examples', 'minimal-example.json')
    const readmePath = path.join(pkgRoot, 'README.md')

    const minimalExample = JSON.parse(fs.readFileSync(minimalExamplePath, 'utf8'))
    const readmeBlock = extractMarkedExampleConfig(fs.readFileSync(readmePath, 'utf8'), 'README.md')

    expect(readmeBlock).toEqual(minimalExample)
    expect(minimalExample.version).toBeTruthy()
  })

  it('uses the dynamic image fallback when sum has no numeric values', async () => {
    const { container } = render(<CdcDataBite config={dynamicImageConfig(' ')} />)

    const image = await screen.findByAltText('Limited / No Data')
    expect(image).toHaveAttribute('src', fallbackImageUrl)
    expect(container.querySelector('.bite-value')).toBeEmptyDOMElement()
  })

  it('matches dynamic image options for a real zero sum value', async () => {
    render(<CdcDataBite config={dynamicImageConfig('0')} />)

    const image = await screen.findByAltText('Very Low')
    expect(image).toHaveAttribute('src', veryLowImageUrl)
  })

  it.each(['', ' ', null, undefined])('uses the dynamic image fallback when pass-through value is %s', async value => {
    render(<CdcDataBite config={dynamicImageConfig(value, 'Pass Through')} />)

    const image = await screen.findByAltText('Limited / No Data')
    expect(image).toHaveAttribute('src', fallbackImageUrl)
  })

  it('matches dynamic image options for a real zero pass-through value', async () => {
    render(<CdcDataBite config={dynamicImageConfig('0', 'Pass Through')} />)

    const image = await screen.findByAltText('Very Low')
    expect(image).toHaveAttribute('src', veryLowImageUrl)
  })

  it('renders a bite body markup variable backed by numeric zero', async () => {
    render(
      <CdcDataBite
        config={{
          type: 'data-bite',
          theme: 'theme-blue',
          title: 'Test title',
          biteBody: 'Percent positive: {{percent}}%',
          enableMarkupVariables: true,
          markupVariables: [
            {
              name: 'Percent',
              tag: '{{percent}}',
              columnName: 'percent',
              conditions: [],
              addCommas: false
            }
          ],
          data: [{ percent: 0 }]
        }}
      />
    )

    expect(await screen.findByText('Percent positive: 0%')).toBeInTheDocument()
  })

  it('loads a URL-only config once after remote data and metadata hydrate', async () => {
    vi.mocked(fetchRemoteData).mockResolvedValue({
      data: [{ value: '42' }],
      dataMetadata: { source: 'Remote source' }
    })

    render(
      <CdcDataBite
        config={{
          type: 'data-bite',
          theme: 'theme-blue',
          title: 'Remote data bite',
          biteBody: 'Source: {{source}}',
          dataUrl: '/remote-data.json',
          dataColumn: 'value',
          dataFunction: 'Pass Through',
          enableMarkupVariables: true,
          markupVariables: [
            {
              sourceType: 'metadata',
              name: 'Source',
              tag: '{{source}}',
              metadataKey: 'source',
              conditions: [],
              addCommas: false
            }
          ],
          dataFormat: {
            prefix: '',
            suffix: '',
            commas: false,
            roundToPlace: 0
          }
        }}
      />
    )

    expect(await screen.findByText('42')).toBeInTheDocument()
    expect(screen.getByText('Source: Remote source')).toBeInTheDocument()
    await new Promise(resolve => setTimeout(resolve, 0))

    expect(fetchRemoteData).toHaveBeenCalledTimes(1)
    expect(fetchRemoteData).toHaveBeenCalledWith('/remote-data.json')
  })

  it('does not clear dashboard editing state before the editor config finishes loading', async () => {
    const setConfig = vi.fn()

    render(
      <CdcDataBite
        config={{
          type: 'data-bite',
          theme: 'theme-blue',
          title: '',
          biteBody: '',
          dataColumn: '',
          dataFunction: '',
          editing: true,
          showEditorPanel: true
        }}
        isDashboard={true}
        isEditor={true}
        setConfig={setConfig}
      />
    )

    expect(await screen.findByText('Configure Data Bites')).toBeInTheDocument()
    await waitFor(() => expect(setConfig).toHaveBeenCalled())
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(setConfig.mock.calls.every(([config]) => config.editing && config.showEditorPanel)).toBe(true)
  })

  it('updates the rendered value when parent-provided data changes', async () => {
    const config = {
      type: 'data-bite',
      theme: 'theme-blue',
      title: 'Inline data bite',
      biteBody: '',
      dataColumn: 'value',
      dataFunction: 'Pass Through',
      dataFormat: {
        prefix: '',
        suffix: '',
        commas: false,
        roundToPlace: 0
      },
      data: [{ value: '1' }]
    }

    const { rerender } = render(<CdcDataBite config={config} />)

    expect(await screen.findByText('1')).toBeInTheDocument()

    rerender(<CdcDataBite config={{ ...config, data: [{ value: '2' }] }} />)

    expect(await screen.findByText('2')).toBeInTheDocument()

    rerender(<CdcDataBite config={{ ...config, data: undefined }} />)

    await waitFor(() => expect(screen.queryByText('2')).not.toBeInTheDocument())
  })

  it('updates metadata-backed text and subtext markup variables when dataMetadata changes and data does not', async () => {
    const data = [{ value: 1 }]
    const config = {
      type: 'data-bite',
      theme: 'theme-blue',
      title: 'Test title',
      biteBody: 'Body {{source}}',
      subtext: 'Subtext {{source}}',
      data,
      dataMetadata: {},
      enableMarkupVariables: true,
      markupVariables: [
        {
          sourceType: 'metadata',
          name: 'Source',
          tag: '{{source}}',
          metadataKey: 'source',
          conditions: [],
          addCommas: false
        }
      ]
    }

    const { rerender } = render(<CdcDataBite config={config} />)

    expect(await screen.findByText('Body')).toBeInTheDocument()

    rerender(<CdcDataBite config={{ ...config, dataMetadata: { source: 'June file' } }} />)

    expect(await screen.findByText('Body June file')).toBeInTheDocument()
    expect(screen.getByText('Subtext June file')).toBeInTheDocument()

    rerender(<CdcDataBite config={{ ...config, dataMetadata: {} }} />)

    expect(await screen.findByText('Body')).toBeInTheDocument()
    expect(screen.getByText('Subtext')).toBeInTheDocument()
  })

  it.each(['Mean (Average)', 'Median'])('renders an empty value when %s has no numeric values', dataFunction => {
    const { container } = render(<CdcDataBite config={dynamicImageConfig(' ', dataFunction)} />)

    expect(container.querySelector('.bite-value')).toBeEmptyDOMElement()
  })

  it('moves the trend indicator below the value when a trend label is configured', () => {
    const { container } = render(
      <CdcDataBite
        config={{
          type: 'data-bite',
          theme: 'theme-blue',
          title: 'Test title',
          biteStyle: 'tp5',
          biteBody: 'Test body',
          dataColumn: 'value',
          dataFunction: 'Pass Through',
          dataFormat: {
            prefix: '',
            suffix: '',
            commas: false,
            roundToPlace: 0
          },
          visual: {
            showTitle: true,
            useWrap: false,
            whiteBackground: false,
            border: true
          },
          trendIndicator: {
            mode: 'categorical',
            column: 'trend',
            mappings: [{ sourceValue: 'increase', arrowType: 'up' }],
            upLabel: 'Increasing significantly'
          },
          data: [{ value: '42', trend: 'increase' }]
        }}
      />
    )

    expect(container.querySelector('.cdc-callout__body--trend-below')).toBeInTheDocument()
    expect(container.querySelector('.cdc-callout__trend-slot--below')).toBeInTheDocument()
    expect(container.querySelector('.cdc-callout__trend-slot--inline')).not.toBeInTheDocument()
    expect(container.querySelector('.cdc-callout__body--content-below')).toBeInTheDocument()
    expect(
      container.querySelector('.mock-trend-arrow-wrap.cove-trend-arrow__wrap--below.cove-trend-arrow__wrap--with-label')
    ).toBeInTheDocument()
  })

  it('moves the trend indicator below the value when a footer trend label is configured', () => {
    const { container } = render(
      <CdcDataBite
        config={{
          type: 'data-bite',
          theme: 'theme-blue',
          title: 'Test title',
          biteStyle: 'tp5',
          biteBody: 'Test body',
          dataColumn: 'value',
          dataFunction: 'Pass Through',
          dataFormat: {
            prefix: '',
            suffix: '',
            commas: false,
            roundToPlace: 0
          },
          visual: {
            showTitle: true,
            useWrap: false,
            whiteBackground: false,
            border: true
          },
          trendIndicator: {
            mode: 'categorical',
            column: 'trend',
            mappings: [{ sourceValue: 'increase', arrowType: 'up' }],
            trendLabel: '(compared to one year prior)'
          },
          data: [{ value: '42', trend: 'increase' }]
        }}
      />
    )

    expect(container.querySelector('.cdc-callout__body--trend-below')).toBeInTheDocument()
    expect(container.querySelector('.cdc-callout__trend-footer-label')).toHaveTextContent(
      '(compared to one year prior)'
    )
    expect(
      container.querySelector('.mock-trend-arrow-wrap.cove-trend-arrow__wrap--below.cove-trend-arrow__wrap--with-label')
    ).not.toBeInTheDocument()
  })

  it('keeps the trend indicator inline when no trend label is configured', () => {
    const { container } = render(
      <CdcDataBite
        config={{
          type: 'data-bite',
          theme: 'theme-blue',
          title: 'Test title',
          biteStyle: 'tp5',
          biteBody: 'Test body',
          dataColumn: 'value',
          dataFunction: 'Pass Through',
          dataFormat: {
            prefix: '',
            suffix: '',
            commas: false,
            roundToPlace: 0
          },
          visual: {
            showTitle: true,
            useWrap: false,
            whiteBackground: false,
            border: true
          },
          trendIndicator: {
            mode: 'categorical',
            column: 'trend',
            mappings: [{ sourceValue: 'increase', arrowType: 'up' }]
          },
          data: [{ value: '42', trend: 'increase' }]
        }}
      />
    )

    expect(container.querySelector('.cdc-callout__body--trend-inline')).toBeInTheDocument()
    expect(container.querySelector('.cdc-callout__trend-slot--inline')).toBeInTheDocument()
    expect(container.querySelector('.cdc-callout__trend-slot--below')).not.toBeInTheDocument()
    expect(container.querySelector('.cdc-callout__body--content-right')).toBeInTheDocument()
    expect(container.querySelector('.mock-trend-arrow-wrap.cove-trend-arrow__wrap--inline')).toBeInTheDocument()
  })

  it('renders TP5 subtext without forcing italics', () => {
    const { container } = render(
      <CdcDataBite
        config={{
          type: 'data-bite',
          theme: 'theme-blue',
          title: 'Test title',
          biteStyle: 'tp5',
          biteBody: 'Test body',
          subtext: 'Source: example data',
          dataColumn: 'value',
          dataFunction: 'Pass Through',
          dataFormat: {
            prefix: '',
            suffix: '',
            commas: false,
            roundToPlace: 0
          },
          visual: {
            showTitle: true,
            useWrap: false,
            whiteBackground: false,
            border: true
          },
          data: [{ value: '42' }]
        }}
      />
    )

    const subtext = container.querySelector('.bite__style--tp5 .bite-subtext')

    expect(subtext).toHaveTextContent('Source: example data')
    expect(subtext).not.toHaveClass('fst-italic')
  })

  it('does not apply legacy visual decoration classes to TP5 data bites', () => {
    const { container } = render(
      <CdcDataBite
        config={{
          type: 'data-bite',
          theme: 'theme-green',
          title: 'Test title',
          biteStyle: 'tp5',
          biteBody: 'Test body',
          dataColumn: 'value',
          dataFunction: 'Pass Through',
          dataFormat: {
            prefix: '',
            suffix: '',
            commas: false,
            roundToPlace: 0
          },
          visual: {
            showTitle: true,
            border: true,
            borderColorTheme: true,
            accent: true,
            background: true,
            hideBackgroundColor: true,
            whiteBackground: false,
            useWrap: false
          },
          data: [{ value: '42' }]
        }}
      />
    )

    const body = container.querySelector('.cove-visualization__body')

    expect(body).not.toHaveClass('component--has-legacy-border')
    expect(body).not.toHaveClass('component--has-border-color-theme')
    expect(body).not.toHaveClass('component--has-accent')
    expect(body).not.toHaveClass('component--has-background')
    expect(body).not.toHaveClass('component--hide-background-color')
  })

  it('renders a no-change trend label when numeric no-change arrows are enabled', () => {
    const { container } = render(
      <CdcDataBite
        config={{
          type: 'data-bite',
          theme: 'theme-blue',
          title: 'Test title',
          biteStyle: 'tp5',
          biteBody: 'Test body',
          dataColumn: 'value',
          dataFunction: 'Mean (Average)',
          dataFormat: {
            prefix: '',
            suffix: '',
            commas: false,
            roundToPlace: 0
          },
          visual: {
            showTitle: true,
            useWrap: false,
            whiteBackground: false,
            border: true
          },
          trendIndicator: {
            mode: 'numeric',
            column: 'historical',
            numericThreshold: 5,
            showNoChangeArrows: true,
            noChangeLabel: 'No change'
          },
          data: [
            { value: 10, historical: 8 },
            { value: 10, historical: 12 }
          ]
        }}
      />
    )

    expect(container.querySelector('.mock-trend-arrow')).toHaveTextContent('No change')
  })

  it('does not render a no-change trend arrow when numeric no-change arrows are disabled', () => {
    const { container } = render(
      <CdcDataBite
        config={{
          type: 'data-bite',
          theme: 'theme-blue',
          title: 'Test title',
          biteStyle: 'tp5',
          biteBody: 'Test body',
          dataColumn: 'value',
          dataFunction: 'Mean (Average)',
          dataFormat: {
            prefix: '',
            suffix: '',
            commas: false,
            roundToPlace: 0
          },
          visual: {
            showTitle: true,
            useWrap: false,
            whiteBackground: false,
            border: true
          },
          trendIndicator: {
            mode: 'numeric',
            column: 'historical',
            numericThreshold: 5,
            noChangeLabel: 'No change'
          },
          data: [
            { value: 10, historical: 8 },
            { value: 10, historical: 12 }
          ]
        }}
      />
    )

    expect(container.querySelector('.mock-trend-arrow-wrap')).not.toBeInTheDocument()
  })
})
