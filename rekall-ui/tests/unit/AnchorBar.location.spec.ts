import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import AnchorBar from '@/components/console/AnchorBar.vue'
import { useConsoleStore } from '@/stores/console.store'
import { usePaletteStore } from '@/features/search/store/palette.store'
import { mountWithHeaderChrome } from './support/mountWithHeaderChrome'
import type { Company, Task } from '@/features/catalog/model/catalog'
import type { CompanyId, ProjectId, TaskId } from '@/model/branded'

const task = {
  id: 't1' as TaskId,
  title: 'Report builder',
  projectId: 'p1' as ProjectId,
  anchor: 'project:vega task:report-builder'
} as Task

function render() {
  return mountWithHeaderChrome(AnchorBar, {
    global: { stubs: { HeaderStatus: true } }
  })
}

describe('the anchor bar, at rest', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('shows the selected task as its anchors, the last one lit', () => {
    const store = useConsoleStore()
    store.tasks = [task]
    store.selectedTaskId = task.id

    const wrapper = render()
    const chips = wrapper.findAll('[data-testid="anchor-location"] .anchor-chip')

    expect(chips.map((chip) => chip.text())).toEqual(['project:vega', 'task:report-builder'])
    expect(chips[1]!.classes()).toContain('text-anchor-strong')
    wrapper.unmount()
  })

  it('keeps every chip whole, the task shrinking before the project', () => {
    const store = useConsoleStore()
    store.tasks = [task]
    store.selectedTaskId = task.id

    const wrapper = render()
    const [project, current] = wrapper.findAll('[data-testid="anchor-location"] .anchor-chip')

    expect(project!.classes()).toEqual(expect.arrayContaining(['truncate', 'shrink']))
    expect(current!.classes()).toEqual(expect.arrayContaining(['truncate', 'shrink-[1000]']))
    expect(project!.classes().join(' ')).not.toMatch(/hidden/)
    wrapper.unmount()
  })

  it('puts the live status in its own header slot, apart from the actions', () => {
    const wrapper = render()

    expect(wrapper.find('#app-header-status header-status-stub').exists()).toBe(true)
    expect(wrapper.find('#app-header-actions header-status-stub').exists()).toBe(false)
    wrapper.unmount()
  })

  it('opens the command palette when pressed', async () => {
    const wrapper = render()

    await wrapper.get('[data-testid="anchor-trigger"]').trigger('click')

    expect(usePaletteStore().isOpen).toBe(true)
    wrapper.unmount()
  })

  it('keeps a company whose name has spaces in one chip', () => {
    const store = useConsoleStore()
    store.companies = [{ id: 'c1' as CompanyId, name: 'Acme Robotics' } as Company]
    store.setScope('c1' as CompanyId, null)

    const wrapper = render()
    const chips = wrapper.findAll('[data-testid="anchor-location"] .anchor-chip')

    expect(chips.map((chip) => chip.text())).toEqual(['company:"Acme Robotics"'])
    wrapper.unmount()
  })

  it('shows the search hint when nothing is selected or scoped', () => {
    const wrapper = render()

    expect(wrapper.find('[data-testid="anchor-location"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="anchor-trigger"]').text()).toContain('Jump to a task, project, note or screen')
    wrapper.unmount()
  })
})
