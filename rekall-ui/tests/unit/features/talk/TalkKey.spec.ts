import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount, type VueWrapper } from '@vue/test-utils'
import TalkKey from '@/features/talk/components/TalkKey.vue'
import { useTalkStore } from '@/features/talk/store/talk.store'
import type { Task } from '@/features/catalog/model/catalog'
import type { TaskStep } from '@/features/steps/model/task-step'
import { useConsoleStore } from '@/stores/console.store'
import { installStorage } from '../../support/memoryStorage'
import { ON_TASK, TASK, talkTask } from './support'

describe('the Talk key', () => {
  let wrapper: VueWrapper

  beforeEach(() => {
    installStorage()
    setActivePinia(createPinia())
  })

  afterEach(() => wrapper.unmount())

  function key(task: Partial<Task> = {}) {
    const shown = talkTask(task)
    useConsoleStore().tasks = [shown]
    wrapper = mount(TalkKey, { props: { task: shown } })
    return wrapper.get<HTMLButtonElement>('[data-testid=talk-key]')
  }

  it('is off with its reason while no talk can open', () => {
    expect(key({ projectRepoFolder: null }).element.disabled).toBe(true)
    expect(wrapper.attributes('title')).toContain('Set this project’s folder')
  })

  it('stays on for the talk that is open, and brings its folded panel back', async () => {
    useConsoleStore().steps = [{ taskId: TASK, state: 'RUNNING' } as TaskStep]
    const talk = useTalkStore()
    talk.open(ON_TASK)
    talk.fold()

    const opened = key()
    expect(opened.attributes('aria-pressed')).toBe('true')
    await opened.trigger('click')

    expect(talk.folded).toBe(false)
  })
})
