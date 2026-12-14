import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import ThreadPeekActions from '@/features/thread/components/ThreadPeekActions.vue'
import type { TaskStatus } from '@/features/thread/lib/status-of-task'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import type { Terminal } from '@/features/claude/model/terminal'
import type { TaskId } from '@/model/branded'
import { chatSession } from '../chat/support'

const TASK = 't-1' as TaskId

let pinia: Pinia
let router: Router
let view: VueWrapper | null = null

function status(session: Terminal, taskId: TaskId | null = TASK): TaskStatus {
  return { key: taskId ?? session.id, taskId, session, state: 'working', action: null, code: 'RV-231', place: null, stepStates: [], renewedFrom: null }
}

function mountActions(value: TaskStatus): VueWrapper {
  view = mount(ThreadPeekActions, { props: { status: value }, global: { plugins: [pinia, router] } })
  return view
}

describe('the actions of a peek', () => {
  beforeEach(async () => {
    pinia = createPinia()
    setActivePinia(pinia)
    router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }, { path: '/task/:id', component: { render: () => null } }] })
    await router.push('/')
  })

  afterEach(() => {
    view?.unmount()
    view = null
  })

  it('asks for the full thread', async () => {
    const wrapper = mountActions(status(chatSession()))

    await wrapper.get('[data-testid=thread-peek-full]').trigger('click')

    expect(wrapper.emitted('open-thread')).toHaveLength(1)
  })

  it('opens the task and dismisses the peek', async () => {
    const wrapper = mountActions(status(chatSession()))

    await wrapper.get('[data-testid=thread-peek-open-task]').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/task/t-1')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('has no Open task for a session with no task', () => {
    const wrapper = mountActions(status(chatSession({ taskId: null }), null))

    expect(wrapper.find('[data-testid=thread-peek-open-task]').exists()).toBe(false)
  })

  it('floats the terminal of a terminal session and dismisses the peek', async () => {
    const terminal = chatSession({ kind: 'TERMINAL' })
    const float = vi.spyOn(useTerminalStore(), 'float')
    const wrapper = mountActions(status(terminal))

    await wrapper.get('[data-testid=thread-peek-open-terminal]').trigger('click')

    expect(float).toHaveBeenCalledWith(terminal.id)
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('has no Open terminal for a chat', () => {
    const wrapper = mountActions(status(chatSession()))

    expect(wrapper.find('[data-testid=thread-peek-open-terminal]').exists()).toBe(false)
  })

  it('closes the session once while the close is pending', async () => {
    const session = chatSession()
    let finish: () => void = () => undefined
    const close = vi.spyOn(useTerminalStore(), 'close').mockImplementation(() => new Promise<void>((resolve) => (finish = resolve)))
    const wrapper = mountActions(status(session))

    await wrapper.get('[data-testid=thread-peek-close-session]').trigger('click')
    await wrapper.get('[data-testid=thread-peek-close-session]').trigger('click')

    expect(close).toHaveBeenCalledTimes(1)
    expect(close).toHaveBeenCalledWith(session.id)
    expect(wrapper.get('[data-testid=thread-peek-close-session]').attributes('aria-busy')).toBe('true')

    finish()
    await flushPromises()

    expect(wrapper.get('[data-testid=thread-peek-close-session]').attributes('aria-busy')).toBeUndefined()
  })

  it('keeps only Full thread and Open task once the session has ended', () => {
    const wrapper = mountActions(status(chatSession({ kind: 'TERMINAL', live: false })))

    expect(wrapper.find('[data-testid=thread-peek-full]').exists()).toBe(true)
    expect(wrapper.find('[data-testid=thread-peek-open-task]').exists()).toBe(true)
    expect(wrapper.find('[data-testid=thread-peek-open-terminal]').exists()).toBe(false)
    expect(wrapper.find('[data-testid=thread-peek-close-session]').exists()).toBe(false)
  })
})
