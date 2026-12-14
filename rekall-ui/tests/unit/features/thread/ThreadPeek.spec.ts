import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import ThreadPeek from '@/features/thread/components/ThreadPeek.vue'
import { peekReading } from '@/features/thread/lib/peek-entries'
import type { StatusAction, StatusState, TaskStatus } from '@/features/thread/lib/status-of-task'
import type { MilestoneEntry, ThreadEntry } from '@/features/thread/model/thread-entry'
import { useChatStore } from '@/features/chat/store/chat.store'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useConsoleStore } from '@/stores/console.store'
import type { Terminal } from '@/features/claude/model/terminal'
import type { TaskStep } from '@/features/steps/model/task-step'
import type { TaskId, TaskStepId } from '@/model/branded'
import { CHAT_ID, FakeEventSource, chatSession } from '../chat/support'
import { taskFixture } from '../../support/taskFixture'
import { installStorage } from '../../support/memoryStorage'

const TASK = 't-1' as TaskId
const BASH = { tool: 'bash', command: 'cargo test', description: null } as const

let pinia: Pinia
let router: Router
let view: VueWrapper | null = null

function claimedStep(): TaskStep {
  return { id: 's1' as TaskStepId, taskId: TASK, title: 'Cover send-back', state: 'CLAIMED', done: false, position: 1, startsSession: true, sessionProvider: 'CLAUDE', claimedAt: '2026-12-12T10:00:00Z', passes: [] } as unknown as TaskStep
}

function status(state: StatusState, action: StatusAction | null, session: Terminal = chatSession()): TaskStatus {
  return {
    key: TASK,
    taskId: TASK,
    session,
    state,
    action,
    code: 'RV-231',
    place: { stepNumber: 1, total: 1 },
    stepStates: ['CLAIMED'],
    renewedFrom: null
  }
}

function milestone(number: number): MilestoneEntry {
  return { type: 'milestone', key: `m-${number}`, at: `2026-12-12T10:0${number}:00Z`, kind: 'stepStarted', stepNumber: number, pass: 1, title: `Step ${number}`, detail: null }
}

function mountPeek(value: TaskStatus): VueWrapper {
  view = mount(ThreadPeek, { attachTo: document.body, props: { status: value, now: Date.now() }, global: { plugins: [pinia, router] } })
  return view
}

describe('the peek', () => {
  beforeEach(async () => {
    pinia = createPinia()
    setActivePinia(pinia)
    installStorage()
    FakeEventSource.instances = []
    vi.stubGlobal('EventSource', FakeEventSource)
    router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }, { path: '/task/:id/:tab?', name: 'task', component: { render: () => null } }] })
    await router.push('/')
    useChatStore().noteConnection({ connected: true, reconnecting: false })
    useConsoleStore().tasks = [taskFixture(TASK)]
    useTerminalStore().upsert(chatSession())
  })

  afterEach(() => {
    view?.unmount()
    view = null
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  it('names the task, the place in the plan and the state, and asks for the full thread by its key and Shift+Enter', async () => {
    const wrapper = mountPeek(status('working', null))

    expect(wrapper.get('[data-testid=thread-peek-title]').text()).toBe('Report builder')
    expect(wrapper.get('[data-testid=thread-peek-code]').text()).toBe('RV-231')

    await wrapper.get('[data-testid=thread-peek-full]').trigger('click')
    await wrapper.get('[data-testid=thread-peek]').trigger('keydown', { key: 'Enter', shiftKey: true })

    expect(wrapper.emitted('open-thread')).toHaveLength(2)
  })

  it('carries in its head the newest line that left the dock row', () => {
    const wrapper = mountPeek(status('ended', null))

    expect(wrapper.get('[data-testid=thread-peek-last]').text()).toBe('The session stopped')
  })

  it('leaves Shift+Enter to the field it breaks a line in', async () => {
    const wrapper = mountPeek(status('working', null))

    await wrapper.get('[data-testid=chat-input]').trigger('keydown', { key: 'Enter', shiftKey: true })

    expect(wrapper.emitted('open-thread')).toBeUndefined()
  })

  it('lands on the field when nothing else is asked for', async () => {
    mountPeek(status('working', null))
    await flushPromises()

    expect(document.activeElement?.getAttribute('data-testid')).toBe('chat-input')
  })

  it('lands on the approval card when the session waits, and Allow answers through the same card as the thread', async () => {
    const wrapper = mountPeek(status('waiting', 'approve'))
    useChatStore().ingest(CHAT_ID, { seq: 1, type: 'permissionRequested', requestId: 'req-1', toolUseId: 'u1', name: 'Bash', input: BASH })
    await flushPromises()

    expect(document.activeElement?.getAttribute('data-testid')).toBe('thread-approval')
    expect(wrapper.get('[data-testid=thread-approval-sentence]').text()).toContain('wants to run a shell command')
  })

  it('lands on the review key of a claimed step and opens the plan on that step', async () => {
    useConsoleStore().steps = [claimedStep()]
    const wrapper = mountPeek(status('review', 'review'))
    await flushPromises()

    expect(document.activeElement?.getAttribute('data-testid')).toBe('thread-peek-review')
    expect(wrapper.get('[data-testid=thread-peek-review]').text()).toBe('Review step 1')

    await wrapper.get('[data-testid=thread-peek-review]').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.params.tab).toBe('plan')
    expect(useConsoleStore().stepToOpen).toBe('s1')
  })

  it('keeps the session actions in one row under its head, with Open terminal there only', async () => {
    const terminal = chatSession({ kind: 'TERMINAL' })
    useTerminalStore().upsert(terminal)
    const float = vi.spyOn(useTerminalStore(), 'float')
    const wrapper = mountPeek(status('working', null, terminal))

    expect(wrapper.find('[data-testid=chat-input]').exists()).toBe(false)
    expect(wrapper.find('[data-testid=thread-open-terminal]').exists()).toBe(false)
    expect(wrapper.find('[data-testid=thread-peek-actions] [data-testid=thread-peek-full]').exists()).toBe(true)

    await wrapper.get('[data-testid=thread-peek-open-terminal]').trigger('click')

    expect(float).toHaveBeenCalledWith(terminal.id)
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('says a session has ended instead of offering a field', () => {
    const wrapper = mountPeek(status('ended', null, chatSession({ live: false })))

    expect(wrapper.get('[data-testid=thread-peek-ended]').text()).toContain('The session ended')
    expect(wrapper.find('[data-testid=chat-input]').exists()).toBe(false)
  })

  it('opens the list of every session from its footer', async () => {
    const wrapper = mountPeek(status('working', null))

    await wrapper.get('[data-testid=thread-peek-all]').trigger('click')

    expect(wrapper.emitted('open-sessions')).toHaveLength(1)
  })

  it('hears a chat the console does not follow, and none that it does', () => {
    useChatStore().select(null)
    mountPeek(status('working', null))
    expect(FakeEventSource.instances).toHaveLength(1)
    view?.unmount()

    FakeEventSource.instances = []
    useChatStore().select(CHAT_ID)
    mountPeek(status('working', null))
    expect(FakeEventSource.instances).toHaveLength(0)
  })
})

describe('what the peek reads of a thread', () => {
  it('keeps the newest lines, counts the older ones and leaves out tool work and dividers', () => {
    const entries: ThreadEntry[] = [
      ...[1, 2, 3, 4, 5, 6, 7, 8].map(milestone),
      { type: 'actions', key: 'a', at: '2026-12-12T10:09:00Z', count: 3, summary: 'Ran tests', items: [] },
      { type: 'divider', key: 'd', at: '2026-12-12T10:10:00Z', ordinal: 2, provider: 'CODEX', kind: 'CHAT', stepNumber: 5 }
    ]

    const reading = peekReading(entries)

    expect(reading.shown.map((entry) => entry.key)).toEqual(['m-3', 'm-4', 'm-5', 'm-6', 'm-7', 'm-8'])
    expect(reading.earlier).toBe(2)
  })

  it('reads the milestones a terminal stretch holds, never the stretch', () => {
    const stretch: ThreadEntry = { type: 'terminalStretch', key: 't', at: '2026-12-12T10:00:00Z', line: 'Worked in a terminal', milestones: [milestone(1), milestone(2)] }

    expect(peekReading([stretch]).shown.map((entry) => entry.key)).toEqual(['m-1', 'm-2'])
  })
})
