import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import ConvertToEpicDialog from '@/features/task/components/ConvertToEpicDialog.vue'
import { useConsoleStore } from '@/stores/console.store'
import type { EpicConversion } from '@/features/catalog/model/epic-conversion'
import type { TaskId } from '@/model/branded'
import { taskFixture } from '../../support/taskFixture'

const loaded = vi.hoisted(() => ({ conversion: null as EpicConversion | null }))

vi.mock('@/features/catalog/api/epic-conversion.api', () => ({
  fetchEpicConversion: vi.fn(async () => loaded.conversion)
}))

const id = 't1' as TaskId

function conversion(over: Partial<EpicConversion> = {}): EpicConversion {
  return {
    taskId: id,
    steps: 0,
    stepsDone: 0,
    stepsClaimed: 0,
    routes: 0,
    hasWrapup: false,
    commits: 0,
    stepCommits: 0,
    deviations: 0,
    waitsFor: 0,
    neededBy: 0,
    skills: 0,
    hasPullRequest: false,
    epicCode: null,
    epicTitle: null,
    queued: false,
    ...over
  }
}

function render() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useConsoleStore()
  store.convertTaskToEpic = vi.fn().mockResolvedValue(undefined)
  const wrapper = mount(ConvertToEpicDialog, {
    attachTo: document.body,
    props: { task: { ...taskFixture(id), title: 'Session handoff', code: 'VG-210', documentCount: 3 } },
    global: { plugins: [pinia] }
  })
  return { wrapper, store }
}

describe('ConvertToEpicDialog', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })

  it('closes from the same close key the other dialogs carry', async () => {
    loaded.conversion = conversion()
    const { wrapper } = render()
    await flushPromises()

    await document.body.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!.click()

    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('shows the steps as tasks with their status and moved commits, and warns only about the rest', async () => {
    loaded.conversion = conversion({ steps: 3, stepsDone: 1, stepsClaimed: 1, routes: 2, commits: 2, stepCommits: 1 })
    const { wrapper, store } = render()
    await flushPromises()

    const migrated = wrapper.get('[data-testid="conversion-migrated"]').text()
    expect(migrated).toContain('3 in plan order, one per step')
    expect(migrated).toContain('2 Done (claimed or approved) · 1 In progress')
    expect(migrated).toContain('1 logged commit move with their step')
    expect(wrapper.findAll('[data-testid="conversion-loss"]').map((row) => row.text())).toEqual([
      expect.stringContaining('2 routes between the steps'),
      expect.stringContaining('1 logged commit on the task itself')
    ])
    expect(wrapper.get('[data-testid="convert-to-epic-confirm"]').text()).toBe('Convert and delete')

    await wrapper.get('[data-testid="convert-to-epic-confirm"]').trigger('click')
    await flushPromises()

    expect(store.convertTaskToEpic).toHaveBeenCalledWith(id)
    expect(wrapper.emitted('close')).toHaveLength(1)
    wrapper.unmount()
  })

  it('asks for a plain confirmation when the steps move and nothing is deleted', async () => {
    loaded.conversion = conversion({ steps: 2, stepsDone: 2, commits: 1, stepCommits: 1 })
    const { wrapper } = render()
    await flushPromises()

    expect(wrapper.get('[data-testid="conversion-migrated"]').text()).toContain('2 Done (claimed or approved)')
    expect(wrapper.find('[data-testid="conversion-losses"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="convert-to-epic-confirm"]').text()).toBe('Convert to epic')
    wrapper.unmount()
  })

  it('asks for a plain confirmation when nothing is deleted', async () => {
    loaded.conversion = conversion()
    const { wrapper } = render()
    await flushPromises()

    expect(wrapper.find('[data-testid="conversion-migrated"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="conversion-losses"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="convert-to-epic-confirm"]').text()).toBe('Convert to epic')
    wrapper.unmount()
  })

  it('cannot convert a task that is on the run queue', async () => {
    loaded.conversion = conversion({ queued: true })
    const { wrapper } = render()
    await flushPromises()

    expect(wrapper.get('[data-testid="conversion-queued"]').text()).toContain('run queue')
    expect(wrapper.get('[data-testid="convert-to-epic-confirm"]').attributes('disabled')).toBeDefined()
    wrapper.unmount()
  })
})
