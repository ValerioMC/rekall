import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import ProjectTasksSection from '@/features/project/components/ProjectTasksSection.vue'
import { router } from '@/router'
import { useConsoleStore } from '@/stores/console.store'
import { useProjectTasksStore } from '@/features/project/store/projectTasks.store'
import type { Task } from '@/features/catalog/model/catalog'
import { project, step, task } from './project-task-fixtures'

async function mountList(tasks: Task[]) {
  setActivePinia(createPinia())
  const store = useConsoleStore()
  store.isLoading = false
  store.projects = [project('p1', 'Vega')]
  store.tasks = tasks
  const projectTasks = useProjectTasksStore()
  projectTasks.view = 'all'
  const wrapper = mount(ProjectTasksSection, { attachTo: document.body, global: { plugins: [router] } })
  await flushPromises()
  return { wrapper, projectTasks }
}

const many = (count: number) => Array.from({ length: count }, (_, index) => task(`PR-${index + 1}`))

describe('the task list of a project', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'localStorage', { configurable: true, value: undefined })
    document.body.innerHTML = ''
  })

  it('lists a page at a time and walks the pages', async () => {
    const { wrapper } = await mountList(many(30))
    expect(wrapper.findAll('[data-testid="task-row"]')).toHaveLength(25)
    expect(wrapper.get('[data-testid="task-pager-range"]').text()).toBe('1–25 of 30 tasks')

    await wrapper.get('[data-testid="task-pager-next"]').trigger('click')

    expect(wrapper.findAll('[data-testid="task-row"]')).toHaveLength(5)
    expect(wrapper.get('[data-testid="task-pager-range"]').text()).toBe('26–30 of 30 tasks')
  })

  it('holds as many rows as the reader asks for, with no page numbers for one page', async () => {
    const { wrapper } = await mountList(many(30))

    await wrapper.get('[data-testid="segment-50"]').trigger('click')

    expect(wrapper.findAll('[data-testid="task-row"]')).toHaveLength(30)
    expect(wrapper.find('[data-testid="task-pager-next"]').exists()).toBe(false)
  })

  it('narrows the list from a filter and clears it again', async () => {
    const { wrapper } = await mountList([task('PR-1', { quick: true }), task('PR-2')])

    await wrapper.get('[data-testid="task-filter-type"] [data-testid="task-filter-trigger"]').trigger('click')
    await wrapper.get('[data-testid="task-filter-value-quick"]').trigger('change')

    expect(wrapper.findAll('[data-testid="task-row"]')).toHaveLength(1)
    expect(wrapper.get('[data-testid="task-filter-type"] [data-testid="task-filter-summary"]').text()).toBe('Quick')

    await wrapper.get('[data-testid="task-clear"]').trigger('click')

    expect(wrapper.findAll('[data-testid="task-row"]')).toHaveLength(2)
  })

  it('offers to clear the search when nothing matches it', async () => {
    const { wrapper } = await mountList(many(2))

    await wrapper.get('[data-testid="task-filter"]').setValue('zzz')
    expect(wrapper.find('[data-testid="task-pager"]').exists()).toBe(false)

    await wrapper.get('[data-testid="task-no-match-clear"]').trigger('click')

    expect(wrapper.findAll('[data-testid="task-row"]')).toHaveLength(2)
  })

  it('orders by a column head, one way and then the other', async () => {
    const { wrapper } = await mountList([task('PR-1', { title: 'Zeta' }), task('PR-2', { title: 'Alpha' })])
    const titles = () => wrapper.findAll('[data-testid="task-row-title"]').map((title) => title.text())
    const head = () => wrapper.get('[data-testid="task-head-title"] button')
    const originalRows = wrapper.findAll('[data-testid="task-row"]').map((row) => row.element)

    await head().trigger('click')
    expect(titles()).toEqual(['Alpha', 'Zeta'])

    await head().trigger('click')
    expect(titles()).toEqual(['Zeta', 'Alpha'])
    const sortedRows = wrapper.findAll('[data-testid="task-row"]')
    expect(sortedRows[0]!.element).toBe(originalRows[1])
    expect(sortedRows[1]!.element).toBe(originalRows[0])
    expect(wrapper.get('[data-testid="task-head-title"]').attributes('aria-sort')).toBe('descending')
  })

  it('gains columns and a preview beside the list when it is wide', async () => {
    const { wrapper, projectTasks } = await mountList([task('PR-1', { description: 'Do it', documentCount: 2 })])
    expect(wrapper.find('[data-testid="task-row-step"]').exists()).toBe(false)

    projectTasks.measure(2400)
    await nextTick()

    expect(wrapper.get('[data-testid="task-row-step"]').text()).toBe('Do it')
    expect(wrapper.get('[data-testid="task-row-notes"]').text()).toBe('2')
    expect(wrapper.get('[data-testid="task-preview-title"]').text()).toBe('Task PR-1')
  })

  it('previews the row pressed beside the list instead of opening it under the row', async () => {
    const { wrapper, projectTasks } = await mountList(many(2))
    projectTasks.measure(2400)
    await nextTick()

    await wrapper.findAll('[data-testid="task-row"]')[1]!.trigger('click')

    expect(wrapper.get('[data-testid="task-preview-title"]').text()).toBe('Task PR-1')
    expect(wrapper.findAll('[data-testid="task-peek"]')).toHaveLength(1)
  })

  it('shows the stored status beside the work, with words when the list has room and glyphs when it is narrow', async () => {
    const { wrapper, projectTasks } = await mountList([task('PR-1', { status: 'BLOCKED', stepCount: 3 })])
    useConsoleStore().steps = [step('s1', 'PR-1', 'CLAIMED'), { ...step('s2', 'PR-1', 'RUNNING'), position: 2 }]
    projectTasks.measure(1400)
    await nextTick()

    expect(wrapper.get('[data-testid="task-status"]').text()).toBe('Blocked')
    expect(wrapper.get('[data-testid="task-head-work"]').text()).toBe('Work')
    expect(wrapper.get('[data-testid="task-work-session"]').text()).toBe('Working step 2')
    expect(wrapper.get('[data-testid="task-work-review"]').text()).toBe('1 to review')

    projectTasks.measure(880)
    await nextTick()

    expect(wrapper.find('[data-testid="task-row-plan"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="task-row-updated"]').exists()).toBe(false)
    const review = wrapper.get('[data-testid="task-work-review"]')
    expect(wrapper.get('[data-testid="task-status"]').text()).toBe('Blocked')
    expect(wrapper.get('[data-testid="task-work-session"] .sr-only').text()).toBe('A session is working on step 2')
    expect(review.get('[aria-hidden="true"].font-mono').text()).toBe('1')
    expect(review.get('.sr-only').text()).toBe('1 to review, waiting for you')
    expect(review.attributes('title')).toBe('1 to review, waiting for you')
  })

  it('leaves the Work cell empty on a task nobody works and nothing waits on', async () => {
    const { wrapper } = await mountList([task('PR-1', { status: 'IN_PROGRESS' })])

    expect(wrapper.get('[data-testid="task-status"]').text()).toBe('In progress')
    expect(wrapper.get('[data-testid="task-work"]').text()).toBe('')
  })

  it('keeps the stored status under Running and Needs me, and counts them from the work', async () => {
    const { wrapper, projectTasks } = await mountList([
      task('PR-1', { status: 'BLOCKED', stepCount: 2 }),
      task('PR-2', { status: 'TODO', reviewActive: true, reviewState: 'CLAIMED' }),
      task('PR-3', { status: 'IN_PROGRESS' })
    ])
    useConsoleStore().steps = [step('s1', 'PR-1', 'RUNNING'), step('s2', 'PR-1', 'CLAIMED')]
    projectTasks.view = 'running'
    await nextTick()

    expect(projectTasks.counts).toMatchObject({ running: 1, needs: 2, open: 3 })
    expect(wrapper.findAll('[data-testid="task-status"]').map((status) => status.text())).toEqual(['Blocked'])

    projectTasks.view = 'needs'
    await nextTick()

    expect(wrapper.findAll('[data-testid="task-status"]').map((status) => status.text())).toEqual(['To do', 'Blocked'])
  })
})
