import { useState } from 'react'
import type { FocusEvent, KeyboardEvent } from 'react'

export const useDashboardTabKeyboard = (activeTab: number) => {
  const [focus, setFocus] = useState<{ index: number; activeTab: number }>()
  const tabStop = focus && focus.activeTab === activeTab ? focus.index : activeTab

  const onKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    if (!(event.target instanceof HTMLElement) || event.target.getAttribute('role') !== 'tab') return

    const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]'))
    const index = tabs.indexOf(event.target)
    let nextIndex: number

    switch (event.key) {
      case 'ArrowLeft':
        nextIndex = (index - 1 + tabs.length) % tabs.length
        break
      case 'ArrowRight':
        nextIndex = (index + 1) % tabs.length
        break
      case 'Home':
        nextIndex = 0
        break
      case 'End':
        nextIndex = tabs.length - 1
        break
      default:
        return
    }

    event.preventDefault()
    tabs[nextIndex]?.focus()
  }

  const onBlur = (event: FocusEvent<HTMLUListElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setFocus(undefined)
  }

  const getTabFocusProps = (index: number) => ({
    tabIndex: index === tabStop ? 0 : -1,
    onFocus: (event: FocusEvent<HTMLElement>) => {
      if (event.target === event.currentTarget) setFocus({ index, activeTab })
    }
  })

  return { tabListKeyboardProps: { onKeyDown, onBlur }, getTabFocusProps }
}
