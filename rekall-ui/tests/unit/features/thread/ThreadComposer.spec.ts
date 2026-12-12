import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import ThreadComposer from '@/features/thread/components/ThreadComposer.vue'
import { useChatStore } from '@/features/chat/store/chat.store'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useConsoleStore } from '@/stores/console.store'
import type { ChatStatus } from '@/features/chat/lib/chat-status'
import type { Terminal } from '@/features/claude/model/terminal'
import type { TaskStep, TaskStepState } from '@/features/steps/model/task-step'
import type { TaskId, TaskStepId } from '@/model/branded'
import type { PlanPosition } from '@/features/thread/lib/plan-rail'
import { CHAT_ID, chatSession } from '../chat/support'
import { taskFixture } from '../../support/taskFixture'
import { installStorage } from '../../support/memoryStorage'

const chatApi = vi.hoisted(() => ({ sendMessage: vi.fn(), interrupt: vi.fn(), answerPermission: vi.fn() }))
const terminalApi = vi.hoisted(() => ({ fetchTerminals: vi.fn(), openTerminal: vi.fn(), closeTerminal: vi.fn() }))

vi.mock('@/features/chat/api/chat.api', () => ({
  sendMessage: (...a: unknown[]) => chatApi.sendMessage(...a),
  interrupt: (...a: unknown[]) => chatApi.interrupt(...a),
  answerPermission: (...a: unknown[]) => chatApi.answerPermission(...a)
}))

vi.mock('@/features/claude/api/terminal.api', () => ({
  fetchTerminals: (...a: unknown[]) => terminalApi.fetchTerminals(...a),
  openTerminal: (...a: unknown[]) => terminalApi.openTerminal(...a),
  closeTerminal: (...a: unknown[]) => terminalApi.closeTerminal(...a),
  sendTerminalInput: vi.fn()
}))

const TASK = 't-1' as TaskId
const BASH = { tool: 'bash', command: 'cargo test', description: null } as const
const POSITION: PlanPosition = { stepNumber: 2, total: 3, sessionOrdinal: 2, provider: 'CLAUDE', done: 1, claimed: 0 }

let pinia: Pinia
let view: VueWrapper | null = null

function step(position: number, state: TaskStepState, provider: 'CLAUDE' | 'CODEX'): TaskStep {
  return { id: `s${position}` as TaskStepId, taskId: TASK, title: `Step ${position}`, state, done: state === 'DONE', position, startsSession: true, sessionProvider: provider, passes: [] } as unknown as TaskStep
}

function mountComposer(over: { session?: Terminal | null; terminal?: Terminal | null; status?: ChatStatus; onOpened?: (session: Terminal) => void } = {}): VueWrapper {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }, { path: '/projects/:id?', name: 'project-detail', component: { render: () => null } }] })
  view = mount(ThreadComposer, {
    attachTo: document.body,
    props: { taskId: TASK, session: null, terminal: null, status: 'idle', position: POSITION, onOpened: () => {}, ...over },
    global: { plugins: [pinia, router] }
  })
  return view
}

describe('the thread composer', () => {
  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
    installStorage()
    vi.clearAllMocks()
    useChatStore().noteConnection({ connected: true, reconnecting: false })
    useConsoleStore().tasks = [{ ...taskFixture(TASK), projectRepoFolder: '/code/vega' }]
    useConsoleStore().selectTask(TASK)
    useConsoleStore().steps = [step(1, 'DONE', 'CLAUDE'), step(2, 'OPEN', 'CODEX')]
  })

  afterEach(() => {
    view?.unmount()
    view = null
    document.body.innerHTML = ''
  })

  it('writes to the live chat and names its provider, its session and the step it is at', async () => {
    chatApi.sendMessage.mockResolvedValue(undefined)
    const wrapper = mountComposer({ session: chatSession({ provider: 'CODEX' }), status: 'working' })

    expect(wrapper.get('[data-testid=thread-live-line]').text()).toContain('Codex')
    expect(wrapper.get('[data-testid=thread-live-line]').text()).toContain('session 2 · step 2 of 3 · working')
    expect(wrapper.get('[data-testid=chat-input]').attributes('aria-label')).toBe('Message to Codex')

    await wrapper.get('[data-testid=chat-input]').setValue('Use the existing service')
    await wrapper.get('[data-testid=chat-send]').trigger('click')
    await flushPromises()

    expect(chatApi.sendMessage).toHaveBeenCalledWith(CHAT_ID, 'Use the existing service')
    expect((wrapper.get('[data-testid=chat-input]').element as HTMLTextAreaElement).value).toBe('')
  })

  it('pauses the field on an approval, and Allow answers through the store and hands the field its focus back', async () => {
    chatApi.answerPermission.mockResolvedValue(undefined)
    const wrapper = mountComposer({ session: chatSession(), status: 'waiting' })
    useChatStore().ingest(CHAT_ID, { seq: 1, type: 'permissionRequested', requestId: 'req-1', toolUseId: 'u1', name: 'Bash', input: BASH })
    await flushPromises()

    expect(wrapper.get('[data-testid=thread-approval-sentence]').text()).toContain('wants to run a shell command')
    expect(wrapper.get('[data-testid=chat-input]').isVisible()).toBe(false)

    await wrapper.get('[data-testid=thread-allow]').trigger('click')
    await flushPromises()
    expect(chatApi.answerPermission).toHaveBeenCalledTimes(1)

    useChatStore().ingest(CHAT_ID, { seq: 2, type: 'permissionResolved', requestId: 'req-1', toolUseId: 'u1', allowed: true } as never)
    await flushPromises()
    expect(wrapper.find('[data-testid=thread-approval]').exists()).toBe(false)
    expect(document.activeElement).toBe(wrapper.get('[data-testid=chat-input]').element)
  })

  it('with no live session, names the provider the plan gives the next session and starts it from the key', async () => {
    const opened = chatSession({ provider: 'CODEX' })
    terminalApi.openTerminal.mockResolvedValue(opened)
    const onOpened = vi.fn()
    const wrapper = mountComposer({ onOpened })

    expect(wrapper.get('[data-testid=thread-live-line]').text()).toContain('No session is live on this task')
    expect(wrapper.get('[data-testid=thread-continue]').text()).toBe('Continue in a new Codex session')
    expect(wrapper.get('[data-testid=thread-provider-reason]').text()).toContain('Step 2 is planned on Codex')

    await wrapper.get('[data-testid=thread-continue]').trigger('click')
    await flushPromises()

    expect(terminalApi.openTerminal).toHaveBeenCalledWith({ taskId: TASK }, expect.objectContaining({ provider: 'CODEX', kind: 'CHAT' }))
    expect(onOpened).toHaveBeenCalledWith(opened)
  })

  it('falls back to the header\'s provider when no step plans one', () => {
    useConsoleStore().steps = []
    const wrapper = mountComposer()

    expect(wrapper.get('[data-testid=thread-provider-reason]').text()).toContain('uses the one on the header')
  })

  it('offers only to open a terminal session, and floats it', async () => {
    const terminal = chatSession({ kind: 'TERMINAL' })
    const float = vi.spyOn(useTerminalStore(), 'float')
    const wrapper = mountComposer({ terminal })

    expect(wrapper.find('[data-testid=chat-input]').exists()).toBe(false)
    expect(wrapper.get('[data-testid=thread-live-line]').text()).toContain('terminal session')

    await wrapper.get('[data-testid=thread-open-terminal]').trigger('click')

    expect(float).toHaveBeenCalledWith(terminal.id)
  })
})
