import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import DockStatus from '@/features/thread/components/DockStatus.vue'
import type { StatusAction, StatusState, TaskStatus } from '@/features/thread/lib/status-of-task'
import type { TaskId } from '@/model/branded'
import { chatSession } from '../chat/support'

const NOW = Date.parse('2026-12-12T12:00:00Z')

function status(state: StatusState, action: StatusAction | null = null, over: Partial<TaskStatus> = {}): TaskStatus {
  return {
    key: 't-1',
    taskId: 't-1' as TaskId,
    session: chatSession({ provider: 'CODEX', lastActivityAt: new Date(NOW).toISOString() }),
    state,
    action,
    code: 'RV-231',
    place: { stepNumber: 5, total: 6 },
    stepStates: ['DONE', 'DONE', 'DONE', 'DONE', 'RUNNING', 'OPEN'],
    renewedFrom: null,
    ...over
  }
}

function mountStatus(value: TaskStatus, open = false) {
  return mount(DockStatus, { props: { status: value, now: NOW, open, controls: 'dock-panel-sessions' } })
}

describe('DockStatus', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it.each([
    ['working', 'Working'],
    ['waiting', 'Waiting for you'],
    ['stuck', 'Stuck'],
    ['idle', 'Idle'],
    ['ended', 'Session ended']
  ] as const)('says %s in one word', (state, word) => {
    const wrapper = mountStatus(status(state))

    expect(wrapper.get('[data-testid=dock-status-state]').text()).toBe(word)
    expect(wrapper.get('[data-testid=status-dot]').attributes('data-state')).toBe(state)
  })

  it('names the task, the place in the plan and draws one tube segment per step', () => {
    const wrapper = mountStatus(status('working'))

    expect(wrapper.get('[data-testid=dock-status-code]').text()).toBe('RV-231')
    expect(wrapper.get('[data-testid=dock-status-place]').text()).toBe('Step 5 of 6')
    expect(wrapper.findAll('[data-testid=status-tube] i')).toHaveLength(6)
  })

  it('names the step in the state of a claimed step, and shows no place beside it', () => {
    const wrapper = mountStatus(status('review', 'review', { place: { stepNumber: 4, total: 6 } }))

    expect(wrapper.get('[data-testid=dock-status-state]').text()).toBe('Waiting for your review')
    expect(wrapper.find('[data-testid=dock-status-place]').exists()).toBe(false)
  })

  it.each([
    ['waiting', 'approve', 'Approve'],
    ['review', 'review', 'Review']
  ] as const)('reads %s as the key %s', (state, action, label) => {
    const wrapper = mountStatus(status(state, action))

    expect(wrapper.get('[data-testid=dock-status-key]').text()).toBe(label)
  })

  it('offers no key when nothing waits for the person', () => {
    expect(mountStatus(status('working')).find('[data-testid=dock-status-key]').exists()).toBe(false)
  })

  it('presses through the capsule and through the key', async () => {
    const wrapper = mountStatus(status('waiting', 'approve'))

    await wrapper.get('[data-testid=terminal-dock-toggle]').trigger('click')
    await wrapper.get('[data-testid=dock-status-key]').trigger('click')

    expect(wrapper.emitted('press')).toHaveLength(2)
  })

  it('tells assistive tech which sheet it opens and whether it is open', () => {
    const wrapper = mountStatus(status('working'), true)
    const main = wrapper.get('[data-testid=terminal-dock-toggle]')

    expect(main.attributes('aria-expanded')).toBe('true')
    expect(main.attributes('aria-controls')).toBe('dock-panel-sessions')
  })

  it('folds the last line and the tube below 56rem, and keeps the mark, the step, the state and the key', () => {
    const wrapper = mountStatus(status('waiting', 'approve'))

    expect(wrapper.get('[data-testid=dock-status-last]').classes()).toContain('@max-[56rem]:hidden')
    expect(wrapper.get('[data-testid=status-tube]').classes()).toContain('@max-[56rem]:hidden')
    expect(wrapper.get('[data-testid=dock-status]').classes()).toContain('@max-[56rem]:h-12')
    expect(wrapper.find('[data-testid=dock-status-place]').classes()).not.toContain('@max-[56rem]:hidden')
    expect(wrapper.find('[data-testid=dock-status-key]').exists()).toBe(true)
  })

  it('breathes only while the session works, and carries no motion query of its own', () => {
    const working = mountStatus(status('working')).get('[data-testid=status-dot]')
    const waiting = mountStatus(status('waiting', 'approve')).get('[data-testid=status-dot]')

    expect(working.classes()).toContain('status-breathe')
    expect(waiting.classes()).not.toContain('status-breathe')
  })

  it('moves focus to the key that waits, or to the capsule when nothing does', () => {
    const waiting = mount(DockStatus, {
      attachTo: document.body,
      props: { status: status('waiting', 'approve'), now: NOW, open: false, controls: 'dock-panel-sessions' }
    })
    waiting.vm.focusWhatWaits()
    expect(document.activeElement?.getAttribute('data-testid')).toBe('dock-status-key')
    waiting.unmount()

    const resting = mount(DockStatus, {
      attachTo: document.body,
      props: { status: status('idle'), now: NOW, open: false, controls: 'dock-panel-sessions' }
    })
    resting.vm.focusWhatWaits()
    expect(document.activeElement?.getAttribute('data-testid')).toBe('terminal-dock-toggle')
    resting.unmount()
  })
})
