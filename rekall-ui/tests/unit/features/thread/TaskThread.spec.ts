import { afterEach, describe, expect, it } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import TaskThread from '@/features/thread/components/TaskThread.vue'
import type { ThreadEntry } from '@/features/thread/model/thread-entry'
import type { TaskStep, TaskStepState } from '@/features/steps/model/task-step'
import type { TaskId, TaskStepId, TerminalId } from '@/model/branded'
import { MarkdownStub, chatSession, toolItem } from '../chat/support'

const TASK = 't-1' as TaskId
const Page = { render: () => null }

let view: VueWrapper | null = null

function at(hour: number): string {
  return `2026-12-12T${String(hour).padStart(2, '0')}:00:00Z`
}

function step(position: number, state: TaskStepState, over: Partial<TaskStep> = {}): TaskStep {
  return {
    id: `s${position}` as TaskStepId,
    taskId: TASK,
    title: `Step title ${position}`,
    state,
    done: state === 'DONE',
    position,
    startsSession: false,
    sessionProvider: null,
    runningAt: null,
    claimedAt: null,
    doneAt: null,
    passes: [],
    ...over
  } as TaskStep
}

function milestone(key: string, kind: 'stepStarted' | 'stepClaimed' | 'stepAccepted', hour: number, over: Partial<ThreadEntry> = {}): ThreadEntry {
  return { type: 'milestone', key, at: at(hour), kind, stepNumber: 1, pass: 1, title: 'Store the note', detail: null, ...over } as ThreadEntry
}

function mountThread(entries: ThreadEntry[], over: Record<string, unknown> = {}): VueWrapper {
  setActivePinia(createPinia())
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: Page }, { path: '/task/:id/:tab?', name: 'task', component: Page }] })
  view = mount(TaskThread, {
    attachTo: document.body,
    props: {
      taskId: TASK,
      entries,
      steps: [step(1, 'DONE', { runningAt: at(9) }), step(2, 'RUNNING', { runningAt: at(12) })],
      sessions: [],
      session: null,
      status: 'idle',
      liveTerminal: null,
      onOpened: () => {},
      ...over
    },
    global: { plugins: [router], stubs: { AppMarkdownEditor: MarkdownStub } }
  })
  return view
}

afterEach(() => {
  view?.unmount()
  view = null
})

describe('the task thread', () => {
  it('reads milestones as lines with the commit subject on a claim, and the person\'s words as theirs', () => {
    const wrapper = mountThread([
      milestone('a', 'stepStarted', 9),
      milestone('b', 'stepClaimed', 10, { detail: 'feat: keep the note' }),
      { type: 'words', key: 'w', at: at(11), speaker: 'person', provider: null, text: 'Use the existing service', complete: true }
    ])

    const lines = wrapper.findAll('[data-testid=thread-milestone]')
    expect(lines[0]!.text()).toContain('Step 1 started')
    expect(lines[1]!.text()).toContain('Step 1 claimed')
    expect(lines[1]!.text()).toContain('feat: keep the note')
    expect(wrapper.get('[data-testid=thread-words]').text()).toContain('You')
    expect(wrapper.get('[data-testid=thread-words]').text()).toContain('Use the existing service')
  })

  it('names the provider on a divider where a session took over', () => {
    const wrapper = mountThread([
      milestone('a', 'stepAccepted', 11),
      { type: 'divider', key: 'd', at: at(12), ordinal: 2, provider: 'CODEX', kind: 'CHAT', stepNumber: 4 },
      milestone('b', 'stepStarted', 12, { stepNumber: 4 })
    ])

    const divider = wrapper.get('[data-testid=thread-divider]')
    expect(divider.text()).toContain('Session 2')
    expect(wrapper.get('[data-testid=thread-divider-detail]').text()).toBe('Codex · chat · opens step 4')
  })

  it('says the conversation was not kept for an ended session that left only milestones', () => {
    const wrapper = mountThread([
      milestone('a', 'stepStarted', 9),
      { type: 'divider', key: 'd', at: at(12), ordinal: 2, provider: 'CODEX', kind: 'CHAT', stepNumber: 4 },
      milestone('b', 'stepStarted', 12, { stepNumber: 4 })
    ])

    expect(wrapper.findAll('[data-testid=thread-earlier-session]')).toHaveLength(2)
  })

  it('does not say it for the session that is live, nor for a terminal one', () => {
    const wrapper = mountThread(
      [
        { type: 'divider', key: 'd', at: at(9), ordinal: 2, provider: 'CLAUDE', kind: 'TERMINAL', stepNumber: 3 },
        { type: 'terminalStretch', key: 't', at: at(9), line: 'Rekall keeps this stretch’s milestones, not the conversation.', milestones: [milestone('m', 'stepStarted', 9, { stepNumber: 3 })] } as ThreadEntry
      ],
      { session: chatSession({ id: 'c' as TerminalId, taskId: TASK }) }
    )

    expect(wrapper.find('[data-testid=thread-earlier-session]').exists()).toBe(false)
    expect(wrapper.get('[data-testid=thread-terminal-stretch]').text()).toContain('Worked in a terminal session')
    expect(wrapper.get('[data-testid=thread-terminal-stretch]').text()).toContain('Claude Code')
    expect(wrapper.findAll('[data-testid=thread-milestone]')).toHaveLength(1)
  })

  it('shows the plan beside the thread, with the live dot on the session that is working', () => {
    const wrapper = mountThread([milestone('a', 'stepStarted', 12, { stepNumber: 2 })], {
      session: chatSession({ id: 'c' as TerminalId, taskId: TASK })
    })

    const rail = wrapper.get('[data-testid=thread-plan-rail]')
    expect(rail.text()).toContain('1 of 2 accepted')
    expect(rail.findAll('[data-testid=thread-plan-step]')).toHaveLength(2)
    expect(rail.find('[data-testid=thread-live-dot]').exists()).toBe(true)
  })

  it('keeps the plan\'s place and what waits in a strip for the narrow pane', () => {
    const wrapper = mountThread([milestone('a', 'stepStarted', 12, { stepNumber: 2 })], {
      session: chatSession({ id: 'c' as TerminalId, taskId: TASK, provider: 'CODEX' }),
      status: 'waiting'
    })

    const strip = wrapper.get('[data-testid=thread-plan-strip]')
    expect(strip.text()).toContain('Step 2 of 2')
    expect(wrapper.get('[data-testid=thread-waiting]').text()).toBe('Codex is waiting for you')
  })

  it('moves focus down and up the lines with J and K', async () => {
    const wrapper = mountThread([milestone('a', 'stepStarted', 9), milestone('b', 'stepClaimed', 10), milestone('c', 'stepAccepted', 11)])
    const log = wrapper.get('[data-testid=thread-log]')

    await log.trigger('keydown', { key: 'j' })
    await log.trigger('keydown', { key: 'j' })
    await log.trigger('keydown', { key: 'k' })

    const rows = wrapper.findAll('[data-thread-entry]')
    expect(document.activeElement).toBe(rows[0]!.element)
  })

  it('opens a stretch of actions to the session\'s full chat in place of the log, and Esc returns to the same place', async () => {
    const actions = {
      type: 'actions',
      key: 'a1',
      at: at(11),
      count: 1,
      summary: '1 file read',
      items: [toolItem({ input: { tool: 'read', filePath: 'src/lib.rs' }, state: 'done' })]
    } as ThreadEntry
    const wrapper = mountThread([milestone('a', 'stepStarted', 9), actions], { session: chatSession({ id: 'c' as TerminalId, taskId: TASK }) })
    const toggle = wrapper.get('[data-testid=thread-actions-toggle]')
    await toggle.trigger('click')

    await wrapper.get('[data-testid=thread-open-full-chat]').trigger('click')

    expect(wrapper.get('[data-testid=thread-full-chat]').isVisible()).toBe(true)
    expect(wrapper.get('[data-testid=thread-log]').isVisible()).toBe(false)

    await wrapper.get('[data-testid=thread-full-chat]').trigger('keydown', { key: 'Escape' })

    expect(wrapper.find('[data-testid=thread-full-chat]').exists()).toBe(false)
    expect(wrapper.get('[data-testid=thread-log]').isVisible()).toBe(true)
    expect(document.activeElement).toBe(wrapper.get('[data-testid=thread-open-full-chat]').element)
  })
})
