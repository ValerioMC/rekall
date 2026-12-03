import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import TimeLogDialog from '@/features/time/components/TimeLogDialog.vue'
import { useConsoleStore } from '@/stores/console.store'
import { asTaskId, asTimeEntryId } from '@/model/branded'
import type { TimeEntry } from '@/features/time/model/time-entry'
import { taskFixture } from '../../support/taskFixture'

const taskId = asTaskId('t-log')
const task = { ...taskFixture(taskId), code: 'VG-7', title: 'Track billing hours', anchor: 'project:vega task:VG-7' }

function makeEntry(id: string, startedAt: string, stoppedAt: string | null): TimeEntry {
  return {
    id: asTimeEntryId(id),
    taskId,
    taskCode: task.code,
    taskTitle: task.title,
    projectLabel: task.projectLabel,
    anchor: task.anchor,
    startedAt,
    stoppedAt,
    createdAt: startedAt,
    updatedAt: startedAt
  }
}

describe('TimeLogDialog', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    document.body.innerHTML = ''
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('lists grouped sessions, edits one inline and saves the updated times', async () => {
    const store = useConsoleStore()
    const entry = makeEntry('te-1', '2026-09-02T09:00:00.000Z', '2026-09-02T10:30:00.000Z')
    const editTimer = vi.spyOn(store, 'editTimer').mockResolvedValue(undefined)

    const wrapper = mount(TimeLogDialog, {
      props: { task, entries: [entry] },
      attachTo: document.body
    })

    const dialog = document.body.querySelector('[data-testid="time-log-dialog"]')!
    expect(dialog.querySelectorAll('[data-testid="time-log-row"]')).toHaveLength(1)

    dialog.querySelector<HTMLButtonElement>('button[aria-label="Edit this session"]')!.click()
    await flushPromises()

    expect(dialog.querySelector('input[aria-label="Session start"]')).not.toBeNull()
    expect(dialog.querySelector('input[aria-label="Session end"]')).not.toBeNull()

    const save = [...dialog.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Save')!
    save.click()
    await flushPromises()

    expect(editTimer).toHaveBeenCalledOnce()
    expect(editTimer.mock.calls[0]![0]).toBe('te-1')
    expect(dialog.querySelector('input[aria-label="Session start"]')).toBeNull()
    wrapper.unmount()
  })

  it('cancels an inline edit without saving and hides delete for a running session', async () => {
    const store = useConsoleStore()
    const editTimer = vi.spyOn(store, 'editTimer')
    const running = makeEntry('te-run', '2026-09-02T09:00:00.000Z', null)

    const wrapper = mount(TimeLogDialog, {
      props: { task, entries: [running] },
      attachTo: document.body
    })

    const dialog = document.body.querySelector('[data-testid="time-log-dialog"]')!
    expect(dialog.querySelector('button[aria-label="Delete this session"]')).toBeNull()
    expect(dialog.textContent).toContain('running')

    dialog.querySelector<HTMLButtonElement>('button[aria-label="Edit this session"]')!.click()
    await flushPromises()
    expect(dialog.querySelector('input[aria-label="Session end"]')).toBeNull()

    const cancel = [...dialog.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Cancel')!
    cancel.click()
    await flushPromises()

    expect(editTimer).not.toHaveBeenCalled()
    expect(dialog.querySelector('input[aria-label="Session start"]')).toBeNull()
    wrapper.unmount()
  })

  it('deletes a stopped session only after confirmation', async () => {
    const store = useConsoleStore()
    const deleteTimer = vi.spyOn(store, 'deleteTimer').mockResolvedValue(undefined)
    const entry = makeEntry('te-del', '2026-09-02T09:00:00.000Z', '2026-09-02T10:00:00.000Z')

    const wrapper = mount(TimeLogDialog, {
      props: { task, entries: [entry] },
      attachTo: document.body
    })

    const dialog = document.body.querySelector('[data-testid="time-log-dialog"]')!
    dialog.querySelector<HTMLButtonElement>('button[aria-label="Delete this session"]')!.click()
    await flushPromises()

    expect(deleteTimer).not.toHaveBeenCalled()
    const confirm = [...document.body.querySelectorAll('[role="alertdialog"] button')].find((button) =>
      button.textContent?.includes('Delete session')
    ) as HTMLButtonElement
    confirm.click()
    await flushPromises()

    expect(deleteTimer).toHaveBeenCalledWith('te-del')
    wrapper.unmount()
  })
})
