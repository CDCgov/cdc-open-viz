import { markFileToUrlConversion } from '../markFileToUrlConversion'

describe('markFileToUrlConversion', () => {
  it('marks the saved root without mutating it or either source', () => {
    const config = { title: 'Authored title', tracking: { modernizationAccepted: true, customMetadata: 'preserve' } }
    const previousSource = { dataFileSourceType: 'file' }
    const nextSource = { dataFileSourceType: 'url' }

    const result = markFileToUrlConversion(config, previousSource, nextSource)

    expect(result).toEqual({
      title: 'Authored title',
      tracking: { modernizationAccepted: true, customMetadata: 'preserve', fileToUrlConverted: true }
    })
    expect(result).not.toBe(config)
    expect(config.tracking).toEqual({ modernizationAccepted: true, customMetadata: 'preserve' })
    expect(previousSource).toEqual({ dataFileSourceType: 'file' })
    expect(nextSource).toEqual({ dataFileSourceType: 'url' })
  })

  it.each([
    [undefined, { dataFileSourceType: 'url' }],
    [{}, { dataFileSourceType: 'url' }],
    [{ dataFileSourceType: 'file' }, { dataFileSourceType: 'file' }],
    [{ dataFileSourceType: 'url' }, { dataFileSourceType: 'url' }],
    [{ dataFileSourceType: 'url' }, { dataFileSourceType: 'file' }],
    [{ dataFileSourceType: 'file' }, undefined]
  ])('leaves non-conversions unchanged: %j to %j', (previousSource, nextSource) => {
    const config = { tracking: undefined }
    expect(markFileToUrlConversion(config, previousSource, nextSource)).toBe(config)
    expect(config.tracking).toBeUndefined()
  })

  it('creates tracking when absent and retains it through subsequent source changes', () => {
    const file = { dataFileSourceType: 'file' }
    const url = { dataFileSourceType: 'url' }
    const converted = markFileToUrlConversion({ tracking: undefined }, file, url)
    expect(converted.tracking).toEqual({ fileToUrlConverted: true })
    expect(markFileToUrlConversion(converted, url, file).tracking).toEqual({ fileToUrlConverted: true })
  })
})
