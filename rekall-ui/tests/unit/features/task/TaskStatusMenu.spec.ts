import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import TaskStatusMenu from '@/features/task/components/TaskStatusMenu.vue'
import { taskRows } from '@/features/task/lib/task-rows'
import type { TaskStatus } from '@/features/catalog/model/task-status'
import { useConsoleStore } from '@/stores/console.store'
import { step, task } from '../project/project-task-fixtures'

let wrapper: VueWrapper | null = null

function busyRow(status: TaskStatus) {
  const busy = task('RV-264', { status, stepCount: 3 })
  const steps = [step('s2', 'RV-264', 'CLAIMED'), { ...step('s3', 'RV-264', 'RUNNING'), position: 2 }]
  return taskRows([busy], steps, () => 0)[0]!
}

const pill = () => wrapper!.get('[data-testid="status-pill"]')

beforeEach(() => setActivePinia(createPinia()))

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

describe('the task status pill', () => {
  it('names the stored status while a session works a step and an earlier one waits for review', () => {
    wrapper = mount(TaskStatusMenu, { props: { row: busyRow('BLOCKED') } })

    expect(pill().text()).toBe('Blocked')
    expect(pill().attributes('data-tone')).toBe('danger')
    expect(wrapper.find('[data-testid="status-pill-orb"]').exists()).toBe(false)
  })

  it('opens on the stored status under a Task status heading, and says sessions never change it', async () => {
    wrapper = mount(TaskStatusMenu, { props: { row: busyRow('BLOCKED') }, attachTo: document.body })

    await wrapper.get('[data-testid="task-status"]').trigger('click')

    expect(wrapper.get('[data-testid="popover-menu-list"]').text()).toContain('Task status')
    const current = wrapper.findAll('[data-testid="popover-menu-item"]').filter((item) => item.attributes('aria-current') === 'true')
    expect(current.map((item) => item.text())).toEqual(['Blocked'])
    expect(wrapper.get('[data-testid="popover-menu-note"]').text()).toBe('Sessions never change it. Their work shows under Work.')
  })

  it('saves the status picked and shows it, while the work it does not touch goes on', async () => {
    const setTaskStatus = vi.spyOn(useConsoleStore(), 'setTaskStatus').mockResolvedValue()
    wrapper = mount(TaskStatusMenu, { props: { row: busyRow('BLOCKED') }, attachTo: document.body })

    await wrapper.get('[data-testid="task-status"]').trigger('click')
    await wrapper.findAll('[data-testid="popover-menu-item"]').find((item) => item.text() === 'To do')!.trigger('click')
    await flushPromises()

    expect(setTaskStatus).toHaveBeenCalledWith('RV-264', 'TODO')
    expect(wrapper.emitted('changed')).toHaveLength(1)

    const saved = busyRow('TODO')
    await wrapper.setProps({ row: saved })

    expect(pill().text()).toBe('To do')
    expect(saved).toMatchObject({ running: true, needs: 1, working: { kind: 'step', number: 2 } })
  })
})
