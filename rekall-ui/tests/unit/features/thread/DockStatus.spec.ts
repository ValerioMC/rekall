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

function mountStatus(value: TaskStatus, open = false, first = true) {
  return mount(DockStatus, { props: { status: value, first, open, controls: 'dock-panel-sessions' } })
}

describe('DockStatus', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it.each([
    ['working', 'Working'],
    ['waiting', 'Approve'],
    ['review', 'Review'],
    ['stuck', 'Stuck'],
    ['idle', 'Idle'],
    ['ended', 'Ended']
  ] as const)('says %s in one short word when it has no key', (state, word) => {
    const wrapper = mountStatus(status(state), false, false)

    expect(wrapper.get('[data-testid=dock-status-state]').text()).toBe(word)
    expect(wrapper.get('[data-testid=status-dot]').attributes('data-state')).toBe(state)
  })

  it('names the task, the step count and draws one tube segment per step', () => {
    const wrapper = mountStatus(status('working'))

    expect(wrapper.get('[data-testid=dock-status-code]').text()).toBe('RV-231')
    expect(wrapper.get('[data-testid=dock-status-place]').text()).toBe('5/6')
    expect(wrapper.findAll('[data-testid=status-tube] i')).toHaveLength(6)
  })

  it('keeps the step count on a claimed step, where the state word no longer names it', () => {
    const wrapper = mountStatus(status('review', 'review', { place: { stepNumber: 4, total: 6 } }))

    expect(wrapper.get('[data-testid=dock-status-place]').text()).toBe('4/6')
    expect(wrapper.get('[data-testid=terminal-dock-toggle]').attributes('title')).toBe('RV-231: Waiting for your review, step 4 of 6')
  })

  it('shows no count on work with no checklist', () => {
    expect(mountStatus(status('working', null, { place: null, stepStates: [] })).find('[data-testid=dock-status-place]').exists()).toBe(false)
  })

  it.each([
    ['waiting', 'approve', 'Approve'],
    ['review', 'review', 'Review']
  ] as const)('reads %s as the key %s in place of the state word', (state, action, label) => {
    const wrapper = mountStatus(status(state, action))

    expect(wrapper.get('[data-testid=dock-status-key]').text()).toBe(label)
    expect(wrapper.find('[data-testid=dock-status-state]').exists()).toBe(false)
  })

  it('offers no key when nothing waits for the person', () => {
    expect(mountStatus(status('working')).find('[data-testid=dock-status-key]').exists()).toBe(false)
  })

  it('draws no key on a piece that is not the first, so there is one amber key on screen', () => {
    const wrapper = mountStatus(status('review', 'review'), false, false)

    expect(wrapper.find('[data-testid=dock-status-key]').exists()).toBe(false)
    expect(wrapper.get('[data-testid=dock-status-state]').text()).toBe('Review')
  })

  it('presses through the piece and through the key', async () => {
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

  it('carries no height of its own: the bar gives every piece the same one', () => {
    const wrapper = mountStatus(status('waiting', 'approve'))

    expect(wrapper.get('[data-testid=dock-status]').classes().filter((name) => /^(h|min-h|max-h)-/.test(name))).toEqual([])
  })

  it('folds the tube below 56rem, and keeps the mark, the code, the count and the key', () => {
    const wrapper = mountStatus(status('waiting', 'approve'))

    expect(wrapper.get('[data-testid=status-tube]').classes()).toContain('@max-[56rem]:hidden')
    expect(wrapper.find('[data-testid=dock-status-place]').classes()).not.toContain('@max-[56rem]:hidden')
    expect(wrapper.find('[data-testid=dock-status-key]').exists()).toBe(true)
  })

  it('breathes only while the session works, and carries no motion query of its own', () => {
    const working = mountStatus(status('working')).get('[data-testid=status-dot]')
    const waiting = mountStatus(status('waiting', 'approve')).get('[data-testid=status-dot]')

    expect(working.classes()).toContain('status-breathe')
    expect(waiting.classes()).not.toContain('status-breathe')
  })

  it('moves focus to the key that waits, or to the piece when nothing does', () => {
    const waiting = mount(DockStatus, {
      attachTo: document.body,
      props: { status: status('waiting', 'approve'), first: true, open: false, controls: 'dock-panel-sessions' }
    })
    waiting.vm.focusWhatWaits()
    expect(document.activeElement?.getAttribute('data-testid')).toBe('dock-status-key')
    waiting.unmount()

    const resting = mount(DockStatus, {
      attachTo: document.body,
      props: { status: status('idle'), first: true, open: false, controls: 'dock-panel-sessions' }
    })
    resting.vm.focusWhatWaits()
    expect(document.activeElement?.getAttribute('data-testid')).toBe('terminal-dock-toggle')
    resting.unmount()
  })
})
