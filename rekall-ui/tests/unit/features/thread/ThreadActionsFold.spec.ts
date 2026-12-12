import { afterEach, describe, expect, it } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import ThreadActionsFold from '@/features/thread/components/ThreadActionsFold.vue'
import type { ActionsEntry } from '@/features/thread/model/thread-entry'
import { toolItem } from '../chat/support'

let view: VueWrapper | null = null

const ENTRY: ActionsEntry = {
  type: 'actions',
  key: 'a1',
  at: '2026-12-12T10:00:00Z',
  count: 2,
  summary: '1 file read, 1 command run',
  items: [
    toolItem({ toolUseId: 'u1', key: 'tool-u1', input: { tool: 'read', filePath: 'rekall-core/src/step/context.rs' }, state: 'done' }),
    toolItem({ toolUseId: 'u2', key: 'tool-u2', input: { tool: 'bash', command: 'cargo test', description: 'Run the step tests' }, state: 'done' })
  ]
}

function mountFold(over: { canOpenFullChat?: boolean } = {}): VueWrapper {
  setActivePinia(createPinia())
  view = mount(ThreadActionsFold, { attachTo: document.body, props: { entry: ENTRY, canOpenFullChat: true, ...over } })
  return view
}

afterEach(() => {
  view?.unmount()
  view = null
})

describe('the folded actions', () => {
  it('says how many actions and what they were in plain words, and shows no call while closed', () => {
    const wrapper = mountFold()

    expect(wrapper.get('[data-testid=thread-actions-toggle]').text()).toContain('2 actions')
    expect(wrapper.get('[data-testid=thread-actions-toggle]').text()).toContain('1 file read, 1 command run')
    expect(wrapper.get('[data-testid=thread-actions-toggle]').attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('[data-testid=thread-actions-body]').exists()).toBe(false)
  })

  it('opens to the calls, with the arrival after a click and at once from the keyboard', async () => {
    const byPointer = mountFold()
    await byPointer.get('[data-testid=thread-actions-toggle]').trigger('click', { detail: 1 })
    expect(byPointer.get('[data-testid=thread-actions-body]').classes()).toContain('thread-arrive')
    expect(byPointer.get('[data-testid=thread-actions-body]').text()).toContain('context.rs')
    expect(byPointer.emitted('update:open')?.[0]).toEqual([true])
    byPointer.unmount()

    const byKeyboard = mountFold()
    await byKeyboard.get('[data-testid=thread-actions-toggle]').trigger('click', { detail: 0 })
    expect(byKeyboard.get('[data-testid=thread-actions-body]').classes()).not.toContain('thread-arrive')
  })

  it('ends with the key to the session\'s full chat only when there is a session to open', async () => {
    const wrapper = mountFold()
    await wrapper.get('[data-testid=thread-actions-toggle]').trigger('click')
    await wrapper.get('[data-testid=thread-open-full-chat]').trigger('click')
    expect(wrapper.emitted('open-full-chat')?.[0]).toEqual([wrapper.get('[data-testid=thread-open-full-chat]').element])
    wrapper.unmount()

    const without = mountFold({ canOpenFullChat: false })
    await without.get('[data-testid=thread-actions-toggle]').trigger('click')
    expect(without.find('[data-testid=thread-open-full-chat]').exists()).toBe(false)
  })
})
