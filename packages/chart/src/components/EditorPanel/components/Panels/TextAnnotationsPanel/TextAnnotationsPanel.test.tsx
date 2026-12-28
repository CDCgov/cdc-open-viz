import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ConfigContext from '../../../../../ConfigContext'
import TextAnnotationsPanel from './TextAnnotationsPanel'

vi.mock('@cdc/core/components/ui/Icon', () => ({ default: () => null }))
vi.mock('../../../useEditorPermissions', () => ({
  useEditorPermissions: () => ({ visSupportsDataAnnotations: () => true })
}))

describe('TextAnnotationsPanel', () => {
  it.each([0, 3])('adds an annotation when there are already %i annotations', count => {
    const annotations = Array.from({ length: count }, (_, index) => ({ text: `Annotation ${index + 1}` }))
    const updateConfig = vi.fn()
    const value = { config: { general: {}, annotations }, transformedData: [], updateConfig } as any
    render(
      <ConfigContext.Provider value={value}>
        <TextAnnotationsPanel name='Text Annotations' />
      </ConfigContext.Provider>
    )
    fireEvent.keyDown(screen.getByRole('button', { name: 'Text Annotations' }), { key: 'Enter' })
    fireEvent.click(screen.getByRole('button', { name: 'Add Annotation' }))
    expect(updateConfig).toHaveBeenCalledWith({
      ...value.config,
      annotations: [...annotations, expect.objectContaining({ text: 'New annotation' })]
    })
  })
})
