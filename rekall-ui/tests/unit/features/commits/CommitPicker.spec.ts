import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import CommitPicker from '@/features/commits/components/CommitPicker.vue'
import { fetchRecentCommits } from '@/features/commits/api/commitReference.api'
import { useConsoleStore } from '@/stores/console.store'
import type { TaskId } from '@/model/branded'

vi.mock('@/features/commits/api/commitReference.api', () => ({ fetchRecentCommits: vi.fn() }))

const projectComponents = vi.hoisted(() => ({ current: null as readonly { id: string; name: string }[] | null }))
vi.mock('@/features/project/composables/useSelectedProjectComponents', async () => {
  const { computed } = await import('vue')
  return { useSelectedProjectComponents: () => computed(() => projectComponents.current) }
})

const taskId = 't1' as TaskId

async function render() {
  const store = useConsoleStore()
  store.tasks = [{ id: taskId, projectRepoFolder: '/Users/dev/Projects/rekall-rust' } as (typeof store.tasks)[number]]
  store.selectedTaskId = taskId
  const wrapper = mount(CommitPicker, {
    props: { taskId, anchor: document.body, loggedHashes: [], busy: false }
  })
  await flushPromises()
  return wrapper
}

function choicesOf(wrapper: Awaited<ReturnType<typeof render>>) {
  return wrapper.findAll('[data-testid="commit-picker-repository"]').map((choice) => ({
    name: choice.get('[data-testid="commit-picker-repository-name"]').text(),
    caption: choice.get('[data-testid="commit-picker-repository-caption"]').text()
  }))
}

describe('CommitPicker repository choice', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    vi.mocked(fetchRecentCommits).mockResolvedValue([])
    projectComponents.current = null
  })

  it('shows no repository choice when the project has no component', async () => {
    const wrapper = await render()

    expect(wrapper.find('[data-testid="commit-picker-repositories"]').exists()).toBe(false)
  })

  it('tells the project folder from a component that shares its name', async () => {
    projectComponents.current = [
      { id: 'astro-id', name: 'astro-starter' },
      { id: 'rust-id', name: 'rekall-rust' }
    ]
    const wrapper = await render()

    expect(choicesOf(wrapper)).toEqual([
      { name: 'rekall-rust', caption: 'project folder' },
      { name: 'astro-starter', caption: 'component' },
      { name: 'rekall-rust', caption: 'component' }
    ])
  })

  it('lays the choices out in a grid that never scrolls sideways', async () => {
    projectComponents.current = [{ id: 'astro-id', name: 'astro-starter' }]
    const wrapper = await render()

    const group = wrapper.get('[data-testid="commit-picker-repositories"]')
    expect(group.classes()).toContain('grid')
    expect(group.classes()).not.toContain('overflow-x-auto')
  })

  it('keeps the project folder as the null component when it is picked', async () => {
    projectComponents.current = [{ id: 'rust-id', name: 'rekall-rust' }]
    const wrapper = await render()

    await wrapper.findAll('[data-testid="commit-picker-repository"]')[1]!.trigger('click')
    await wrapper.findAll('[data-testid="commit-picker-repository"]')[0]!.trigger('click')

    expect(fetchRecentCommits).toHaveBeenNthCalledWith(1, taskId, null)
    expect(fetchRecentCommits).toHaveBeenNthCalledWith(2, taskId, 'rust-id')
    expect(fetchRecentCommits).toHaveBeenNthCalledWith(3, taskId, null)
  })
})
