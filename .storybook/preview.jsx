import { previewTheme } from './coveSbThemes'
import { waitForStoryPlayback } from '@cdc/core/helpers/testing'
import '@cdc/core/styles/cove-main.css'

export const globalTypes = {
  qaPlayback: {
    description: 'QA playback',
    toolbar: {
      title: 'QA playback',
      icon: 'time',
      dynamicTitle: false,
      items: [
        { value: 'standard', title: 'Standard' },
        { value: 'slow', title: 'Slower' }
      ]
    }
  }
}

export const initialGlobals = { qaPlayback: 'standard' }

export const runStep = async (_label, play, context) => {
  await play(context)

  if (
    !('__vitest_browser__' in globalThis) &&
    context.viewMode === 'story' &&
    context.globals.qaPlayback === 'slow' &&
    (context.title === 'Regression Tests' || context.title.startsWith('Regression Tests/'))
  ) {
    await waitForStoryPlayback(2, context.abortSignal)
  }
}

export const parameters = {
  options: {
    storySort: {
      method: 'alphabetical',
      includeNames: true,
      order: [
        'Guides',
        'Components',
        ['Atoms', 'Molecules', 'Organisms', 'Templates', 'Pages'],
        'Regression Tests',
        ['Start Here', '*', '_In Progress']
      ]
    }
  },
  actions: { argTypesRegex: '^on[A-Z].*' },
  controls: {
    matchers: {
      color: /(background|color)$/i,
      date: /Date$/
    }
  },
  a11y: {
    test: 'error',
    options: {
      runOnly: {
        type: 'rule',
        values: ['aria-command-name']
      }
    }
  },
  docs: {
    theme: previewTheme,
    source: {
      excludeDecorators: true
    }
  },
  fetchMock: { mocks: [] }
}

export const decorators = [
  Story => (
    <div className='cove-storybook'>
      <Story />
    </div>
  )
]
