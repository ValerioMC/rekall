import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h, type Component } from 'vue'
import { provideSettingFeedback, useSettingFeedback, type SettingFeedback } from '@/composables/useSettingFeedback'

function componentRunning(setup: () => void, child?: Component): Component {
  return defineComponent({
    setup() {
      setup()
      return () => (child ? h(child) : null)
    }
  })
}

function sectionAlone() {
  let feedback!: SettingFeedback
  const section = mount(componentRunning(() => (feedback = useSettingFeedback())))
  return { feedback, section }
}

function sectionOnPage(): { page: SettingFeedback; section: SettingFeedback } {
  let page!: SettingFeedback
  let section!: SettingFeedback
  const Section = componentRunning(() => (section = useSettingFeedback()))
  mount(componentRunning(() => (page = provideSettingFeedback()), Section))
  return { page, section }
}

describe('useSettingFeedback', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('says on the page what a section under it announces', () => {
    const { page, section } = sectionOnPage()

    section.announce('Saved')

    expect(page.notice.value).toEqual({ text: 'Saved', failed: false })
  })

  it('keeps its own message where no page listens', () => {
    const { feedback } = sectionAlone()

    feedback.announce('Saved')

    expect(feedback.notice.value?.text).toBe('Saved')
  })

  it('tells a failure from a save', () => {
    const { feedback } = sectionAlone()

    feedback.announceFailure('Could not save your choice')

    expect(feedback.notice.value).toEqual({ text: 'Could not save your choice', failed: true })
  })

  it('falls silent by itself, counting from the last message', () => {
    const { feedback } = sectionAlone()
    feedback.announce('Saved')
    vi.advanceTimersByTime(2000)
    feedback.announce('Reduced motion on')

    vi.advanceTimersByTime(2000)
    expect(feedback.notice.value?.text).toBe('Reduced motion on')
    vi.advanceTimersByTime(200)
    expect(feedback.notice.value).toBeNull()
  })

  it('leaves no timer behind when its owner goes', () => {
    const { feedback, section } = sectionAlone()
    feedback.announce('Saved')

    section.unmount()

    expect(vi.getTimerCount()).toBe(0)
  })
})
