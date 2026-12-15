import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import ThreadPeekActions from '@/features/thread/components/ThreadPeekActions.vue'
import type { TaskStatus } from '@/features/thread/lib/status-of-task'
import * as terminalApi from '@/features/claude/api/terminal.api'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import type { Terminal } from '@/features/claude/model/terminal'
import { useConsoleStore } from '@/stores/console.store'
import { useToastStore } from '@/stores/toast.store'
import type { TaskId, TaskStepId } from '@/model/branded'
import type { TaskStep } from '@/features/steps/model/task-step'
import { installStorage } from '../../support/memoryStorage'
import { chatSession } from '../chat/support'

const TASK = 't-1' as TaskId

let pinia: Pinia
let router: Router
let view: VueWrapper | null = null

function openStep(): TaskStep {
  return { id: 's1' as TaskStepId, taskId: TASK, title: 'Build it', state: 'OPEN', done: false, position: 1 } as unknown as TaskStep
}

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
    installStorage()
    router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }, { path: '/task/:id', component: { render: () => null } }] })
    await router.push('/')
  })

  afterEach(() => {
    view?.unmount()
    view = null
    vi.restoreAllMocks()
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

  it('keeps Start steps busy across peeks until dispatch, then removes it before the first step update', async () => {
    const session = chatSession({ mode: 'PLAN', kind: 'TERMINAL', provider: 'CODEX' })
    useConsoleStore().steps = [openStep()]
    const release = Promise.withResolvers<string | null>()
    vi.spyOn(useConsoleStore(), 'releaseOnRun').mockReturnValue(release.promise)
    const accepted = Promise.withResolvers<Terminal>()
    const openTerminal = vi.spyOn(terminalApi, 'openTerminal').mockReturnValue(accepted.promise)
    const terminals = useTerminalStore()
    terminals.upsert(session)
    const wrapper = mountActions(status(session))

    expect(wrapper.get('[data-testid=thread-peek-handoff]').text()).toContain('/rk task:RV-231')
    const start = wrapper.get<HTMLButtonElement>('[data-testid=thread-peek-start-steps]')
    await start.trigger('click')
    expect(start.element.disabled).toBe(true)
    expect(start.attributes('aria-busy')).toBe('true')
    expect(openTerminal).not.toHaveBeenCalled()

    release.resolve(null)
    await flushPromises()
    wrapper.unmount()
    const reopened = mountActions(status(session))
    const reopenedStart = reopened.get<HTMLButtonElement>('[data-testid=thread-peek-start-steps]')
    expect(reopenedStart.element.disabled).toBe(true)
    await reopenedStart.trigger('click')
    expect(openTerminal).toHaveBeenCalledTimes(1)
    const [target, input] = openTerminal.mock.calls[0]!
    expect(target).toEqual({ taskId: TASK })
    expect(input).toMatchObject({ provider: 'CODEX', kind: 'TERMINAL' })
    expect(input.mode).toBeUndefined()
    expect(input.request).toBeUndefined()

    accepted.resolve({ ...session, worksSteps: true })
    await flushPromises()
    await reopened.setProps({ status: status(terminals.terminalForTask(TASK)!) })

    expect(reopened.find('[data-testid=thread-peek-handoff]').exists()).toBe(false)
  })

  it('restores Start steps and reports the error when dispatch fails', async () => {
    const session = chatSession({ mode: 'PLAN', kind: 'TERMINAL' })
    useConsoleStore().steps = [openStep()]
    vi.spyOn(useConsoleStore(), 'releaseOnRun').mockResolvedValue(null)
    const failure = new Error('Could not send work to the session.')
    vi.spyOn(terminalApi, 'openTerminal').mockRejectedValue(failure)
    const notifyError = vi.spyOn(useToastStore(), 'notifyError')
    const wrapper = mountActions(status(session))
    const start = wrapper.get<HTMLButtonElement>('[data-testid=thread-peek-start-steps]')

    await start.trigger('click')
    await flushPromises()

    expect(start.element.disabled).toBe(false)
    expect(notifyError).toHaveBeenCalledWith(failure)
  })

  it('shows no Start steps on a session that is not a plan', () => {
    useConsoleStore().steps = [openStep()]
    const wrapper = mountActions(status(chatSession({ mode: 'WORK' })))

    expect(wrapper.find('[data-testid=thread-peek-start-steps]').exists()).toBe(false)
  })

  it('keeps only Full thread and Open task once the session has ended', () => {
    const wrapper = mountActions(status(chatSession({ kind: 'TERMINAL', live: false })))

    expect(wrapper.find('[data-testid=thread-peek-full]').exists()).toBe(true)
    expect(wrapper.find('[data-testid=thread-peek-open-task]').exists()).toBe(true)
    expect(wrapper.find('[data-testid=thread-peek-open-terminal]').exists()).toBe(false)
    expect(wrapper.find('[data-testid=thread-peek-close-session]').exists()).toBe(false)
  })
})
