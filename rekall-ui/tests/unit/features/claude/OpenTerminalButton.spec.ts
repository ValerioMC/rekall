import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { DOMWrapper, flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import OpenTerminalButton from '@/features/claude/components/OpenTerminalButton.vue'
import { useConsoleStore } from '@/stores/console.store'
import { useToastStore } from '@/stores/toast.store'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useChatStore } from '@/features/chat/store/chat.store'
import AppConfirm from '@/components/ui/AppConfirm.vue'
import { setPreferredEffort, setPreferredModel, setPreferredSessionKind, setSkipsPermissions } from '@/common/config/claude-launch'
import { setCodexEffort, setCodexModel, setPreferredProvider } from '@/common/config/session-launch'
import { useAntigravityStore } from '@/features/antigravity/store/antigravity.store'
import { useCodexStore } from '@/features/codex/store/codex.store'
import { installStorage } from '../../support/memoryStorage'
import { installBothSessionProviders } from '../../support/sessionProviders'
import type { ChatEvent } from '@/features/chat/model/chat-event'
import type { Task } from '@/features/catalog/model/catalog'
import type { TaskStep } from '@/features/steps/model/task-step'
import type { Terminal } from '@/features/claude/model/terminal'
import { EMPTY_RUN_QUEUE, asRunQueueItemId, type RunQueue, type RunQueueItem } from '@/features/queue/model/runQueue'
import type { ProjectId, TaskId, TaskStepId, TerminalId } from '@/model/branded'

const fetchTerminals = vi.fn()
const openTerminal = vi.fn()
const sendTerminalInput = vi.fn()
const releaseOnRun = vi.fn()

vi.mock(import('@/features/claude/api/claude.api'), async (importOriginal) => ({
  ...await importOriginal(),
  fetchClaudeModels: vi.fn().mockRejectedValue(new Error('CLI catalog unavailable'))
}))

vi.mock('@/features/claude/api/terminal.api', () => ({
  fetchTerminals: (...args: unknown[]) => fetchTerminals(...args),
  openTerminal: (...args: unknown[]) => openTerminal(...args),
  closeTerminal: vi.fn(),
  sendTerminalInput: (...args: unknown[]) => sendTerminalInput(...args)
}))

const push = vi.fn()

vi.mock('vue-router', () => ({
  useRouter: () => ({ currentRoute: { value: { name: 'task' } }, push })
}))

const runTaskInQueue = vi.fn()

vi.mock('@/features/queue/api/runQueue.api', () => ({
  runTaskInQueue: (...args: unknown[]) => runTaskInQueue(...args)
}))

const TASK = 't-1' as TaskId
const STEP = 's-1' as TaskStepId

/** Only what the button reads of a task and a step; the rest of the record plays no part. */
function checklistTask(): Task {
  return { id: TASK, title: 'Report builder', anchor: 'task:VG-1', reviewActive: false, reviewState: 'OPEN' } as Task
}

function step(state: TaskStep['state']): TaskStep {
  return { id: STEP, taskId: TASK, state } as TaskStep
}

function terminal(): Terminal {
  return {
    id: 'term-1' as TerminalId,
    projectId: 'p-1' as ProjectId,
    taskId: TASK,
    anchors: 'project:vega task:report-builder',
    workingDir: '/code/vega',
    projectLabel: 'vega',
    taskCode: 'report-builder',
    taskTitle: 'Report builder',
    mode: 'WORK',
    provider: 'CLAUDE',
    skipPermissions: true,
    model: null,
    effort: null,
    kind: 'TERMINAL',
    live: true,
    awaitingPermission: false,
    worksSteps: true,
    chatState: null,
    startedAt: '2026-09-22T10:00:00Z',
    lastActivityAt: '2026-09-22T10:00:00Z',
    connections: []
  }
}

function queueItem(taskId: TaskId, position: number, state: RunQueueItem['state']): RunQueueItem {
  return {
    id: asRunQueueItemId(`item-${position}`),
    provider: 'CLAUDE',
    claudeOptions: null,
    codexOptions: null,
    antigravityOptions: null,
    taskId,
    taskTitle: 'Task',
    taskCode: 'task',
    projectLabel: 'vega',
    anchor: 'project:vega task:task',
    position,
    state,
    detail: null,
    startedAt: null,
    finishedAt: null,
    steps: [],
    waitingFor: []
  }
}

function queueWith(items: RunQueueItem[]): RunQueue {
  return { ...EMPTY_RUN_QUEUE, state: 'RUNNING', items, updatedAt: '2026-09-23T10:00:05Z' }
}

function menuButton(testid: string): HTMLButtonElement {
  return document.body.querySelector<HTMLButtonElement>(`[data-testid="${testid}"]`)!
}

async function openQueueLaunch(wrapper: ReturnType<typeof mountButton>): Promise<void> {
  if (useConsoleStore().tasks.length === 0) useConsoleStore().tasks = [checklistTask()]
  await wrapper.get('[data-testid="run-menu-arrow"]').trigger('click')
  menuButton('run-in-queue').click()
  await flushPromises()
}

function queueDialog(): DOMWrapper<Element> {
  return new DOMWrapper(document.querySelector('[data-testid="queue-launch-dialog"]')!)
}

async function confirmQueueLaunch(): Promise<void> {
  await queueDialog().get('form').trigger('submit')
  await flushPromises()
}

function menuLabels(): string[] {
  return [...document.body.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent?.trim() ?? '')
}

function mountButton(folder: string | null = '/code/vega') {
  useConsoleStore().releaseOnRun = releaseOnRun
  return mount(OpenTerminalButton, {
    props: { taskId: TASK, folder },
    attachTo: document.body,
    global: { stubs: { RouterLink: RouterLinkStub } }
  })
}

describe('the Run here button', () => {
  beforeEach(() => {
    installStorage()
    setActivePinia(createPinia())
    openTerminal.mockReset()
    fetchTerminals.mockReset().mockResolvedValue([])
    releaseOnRun.mockReset().mockResolvedValue(null)
    runTaskInQueue.mockReset()
    push.mockReset()
    vi.useFakeTimers()
  })

  afterEach(() => vi.useRealTimers())

  it('starts the session without switching the console to its terminal', async () => {
    openTerminal.mockResolvedValue(terminal())
    const openPane = vi.spyOn(useConsoleStore(), 'openTerminal')
    const wrapper = mountButton()

    await wrapper.get('[data-testid="open-terminal"]').trigger('click')
    await flushPromises()

    expect(openTerminal).toHaveBeenCalledWith({ taskId: TASK }, expect.anything())
    expect(openTerminal.mock.calls[0]![1]).not.toHaveProperty('stepId')
    expect(openPane).not.toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
  })

  it('moves a task in To do to In progress once its session is open', async () => {
    openTerminal.mockResolvedValue(terminal())
    const wrapper = mountButton()
    useConsoleStore().tasks = [{ ...checklistTask(), status: 'TODO' }]
    const setTaskStatus = vi.spyOn(useConsoleStore(), 'setTaskStatus').mockResolvedValue()

    await wrapper.get('[data-testid="open-terminal"]').trigger('click')
    await vi.advanceTimersByTimeAsync(380)

    expect(setTaskStatus).toHaveBeenCalledWith(TASK, 'IN_PROGRESS')
  })

  it('keeps a task in To do when the server refuses the session', async () => {
    openTerminal.mockRejectedValue(new Error('Folder missing'))
    const wrapper = mountButton()
    useConsoleStore().tasks = [{ ...checklistTask(), status: 'TODO' }]
    const setTaskStatus = vi.spyOn(useConsoleStore(), 'setTaskStatus').mockResolvedValue()

    await wrapper.get('[data-testid="open-terminal"]').trigger('click')
    await flushPromises()

    expect(setTaskStatus).not.toHaveBeenCalled()
  })

  it('shows the chat it opens full-size on its task, as soon as the server answers', async () => {
    openTerminal.mockResolvedValue({ ...terminal(), kind: 'CHAT' })
    const wrapper = mountButton()

    await wrapper.get('[data-testid="open-terminal"]').trigger('click')
    await flushPromises()

    expect([useConsoleStore().selectedTaskId, useConsoleStore().paneFocus]).toEqual([TASK, 'chat'])
    expect(useChatStore().activeChatId).toBe('term-1')
    expect(push).toHaveBeenCalledWith({ name: 'console' })
  })

  it('runs the play mark out, then stamps the amber step seal, then turns the seal of a running step', async () => {
    openTerminal.mockResolvedValue(terminal())
    const wrapper = mountButton()
    const button = wrapper.get('[data-testid="open-terminal"]')

    await button.trigger('click')
    expect(button.attributes('data-phase')).toBe('launching')

    await vi.advanceTimersByTimeAsync(380)
    expect(button.attributes('data-phase')).toBe('done')
    const seal = wrapper.get('.run-seal [data-testid="step-seal"]')
    expect(seal.attributes('data-arrive')).toBe('DONE')
    expect(seal.attributes('data-complete')).toBeUndefined()
    expect(button.classes()).toContain('key-lit')

    await vi.advanceTimersByTimeAsync(1200)
    expect(button.attributes('data-phase')).toBe('working')
    expect(button.classes()).toContain('key-lit')
    expect(wrapper.get('.run-working [data-testid="step-seal"]').attributes('data-state')).toBe('RUNNING')
  })

  /** The server's RUNNING mark may trail the launch; if it never comes, the button is not stuck. */
  it('returns to rest when no session is reported at work after the launch', async () => {
    openTerminal.mockResolvedValue(terminal())
    const button = mountButton().get('[data-testid="open-terminal"]')

    await button.trigger('click')
    await vi.advanceTimersByTimeAsync(380 + 1200 + 8000)

    expect(button.attributes('data-phase')).toBe('idle')
  })

  it('stays working while a step runs, refuses a press, and returns once the step is claimed', async () => {
    const console_ = useConsoleStore()
    console_.tasks = [checklistTask()]
    console_.steps = [step('RUNNING')]
    const wrapper = mountButton()
    const button = wrapper.get('[data-testid="open-terminal"]')
    expect(button.attributes('data-phase')).toBe('working')

    await button.trigger('click')
    expect(openTerminal).not.toHaveBeenCalled()

    console_.applyStepEvent(TASK, [step('CLAIMED')])
    await flushPromises()
    expect(button.attributes('data-phase')).toBe('idle')
    expect(button.text()).toContain('Run here')
  })

  it('hands the launch over to the step once the server marks it running', async () => {
    openTerminal.mockResolvedValue(terminal())
    const console_ = useConsoleStore()
    console_.tasks = [checklistTask()]
    console_.steps = [step('OPEN')]
    const button = mountButton().get('[data-testid="open-terminal"]')

    await button.trigger('click')
    console_.applyStepEvent(TASK, [step('RUNNING')])
    await vi.advanceTimersByTimeAsync(380 + 1200)
    expect(button.attributes('data-phase')).toBe('working')

    console_.applyStepEvent(TASK, [step('CLAIMED')])
    await flushPromises()
    expect(button.attributes('data-phase')).toBe('idle')
  })

  it('says nothing will run, and starts no session, when only drafts are left after the claims', async () => {
    const console_ = useConsoleStore()
    console_.tasks = [checklistTask()]
    console_.steps = [step('CLAIMED'), { ...step('DRAFT'), id: 's-2' as TaskStepId }]
    const toast = useToastStore()
    const wrapper = mountButton()

    await wrapper.get('[data-testid="open-terminal"]').trigger('click')
    await flushPromises()

    expect(openTerminal).not.toHaveBeenCalled()
    expect(toast.toasts[0]?.message).toContain('Nothing to run')
    expect(wrapper.get('[data-testid="open-terminal"]').attributes('data-phase')).toBe('idle')
  })

  it('holds an open, turning ring while the server has not answered', async () => {
    let answer: (value: Terminal) => void = () => undefined
    openTerminal.mockReturnValue(new Promise<Terminal>((resolve) => (answer = resolve)))
    const wrapper = mountButton()
    const button = wrapper.get('[data-testid="open-terminal"]')

    await button.trigger('click')
    await vi.advanceTimersByTimeAsync(380)
    expect(button.attributes('data-phase')).toBe('waiting')
    expect(wrapper.find('.run-ring-open').exists()).toBe(true)

    answer(terminal())
    await flushPromises()
    expect(button.attributes('data-phase')).toBe('done')
  })

  it('ignores a second press while a launch is under way', async () => {
    openTerminal.mockResolvedValue(terminal())
    const button = mountButton().get('[data-testid="open-terminal"]')

    await button.trigger('click')
    await button.trigger('click')
    await flushPromises()

    expect(openTerminal).toHaveBeenCalledTimes(1)
  })

  it('goes back to rest when the server refuses', async () => {
    openTerminal.mockRejectedValue(new Error('no folder on disk'))
    const button = mountButton().get('[data-testid="open-terminal"]')

    await button.trigger('click')
    await vi.advanceTimersByTimeAsync(380)

    expect(button.attributes('data-phase')).toBe('idle')
    expect(useToastStore().toasts.map((toast) => toast.message)).toContain('no folder on disk')
  })

  it("lays the project's release graph before the session starts, and says so", async () => {
    openTerminal.mockResolvedValue(terminal())
    releaseOnRun.mockResolvedValue('Release')

    await mountButton().get('[data-testid="open-terminal"]').trigger('click')
    await flushPromises()

    expect(releaseOnRun).toHaveBeenCalledWith(TASK)
    expect(releaseOnRun.mock.invocationCallOrder[0]!).toBeLessThan(openTerminal.mock.invocationCallOrder[0]!)
    expect(useToastStore().toasts.map((toast) => toast.message)).toContain('Release laid on the task before it runs.')
  })

  it('starts the session anyway when the release graph cannot be laid, saying why', async () => {
    openTerminal.mockResolvedValue(terminal())
    releaseOnRun.mockRejectedValue(new Error('This task has 1 draft steps.'))

    await mountButton().get('[data-testid="open-terminal"]').trigger('click')
    await flushPromises()

    expect(openTerminal).toHaveBeenCalled()
    expect(useToastStore().toasts.map((toast) => toast.message)).toContain('This task has 1 draft steps.')
  })

  it('asks for the project folder instead of launching when there is none', async () => {
    const button = mountButton(null).get('[data-testid="open-terminal"]')

    await button.trigger('click')

    expect(openTerminal).not.toHaveBeenCalled()
    expect(button.attributes('data-phase')).toBe('idle')
  })

  it('says why the shown provider cannot start, links its setup and takes no menu action', async () => {
    installBothSessionProviders()
    setPreferredProvider('CODEX')
    useCodexStore().setup = { status: 'CLI_MISSING' }
    const wrapper = mountButton()

    await wrapper.get('[data-testid="run-menu-arrow"]').trigger('click')
    const menu = document.body.querySelector('[data-testid="run-menu"]')!
    menuButton('discuss').click()
    await flushPromises()

    expect(menu.textContent).toContain('Codex CLI is not installed.')
    expect(wrapper.findComponent(RouterLinkStub).props('to')).toBe('/settings/sessions')
    expect(menuButton('discuss').getAttribute('aria-disabled')).toBe('true')
    expect(openTerminal).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('names the provider the plan gives the next session on the key and in the menu, and says the top bar differs', async () => {
    setPreferredProvider('CODEX')
    useConsoleStore().steps = [{ ...step('OPEN'), startsSession: true, position: 0, sessionProvider: 'CLAUDE' } as TaskStep]
    const wrapper = mountButton()

    expect(wrapper.get('[data-testid="open-terminal"] svg[data-provider]').attributes('data-provider')).toBe('CLAUDE')
    expect(wrapper.get('[data-testid="open-terminal"]').attributes('aria-label')).toBe('Run here: opens the next session in Claude Code')
    await wrapper.get('[data-testid="run-menu-arrow"]').trigger('click')

    expect(document.body.querySelector('[data-testid="run-menu-provider"]')?.textContent).toContain('With Claude Code')
    expect(document.body.querySelector('[data-testid="run-menu-top-bar"]')?.textContent).toContain('The top bar says Codex.')
    wrapper.unmount()
  })

  it('launches the next session on the provider the plan gives it, whatever the top bar says', async () => {
    setPreferredProvider('CODEX')
    useConsoleStore().steps = [{ ...step('OPEN'), startsSession: true, position: 0, sessionProvider: 'CLAUDE' } as TaskStep]
    openTerminal.mockResolvedValue(terminal())
    const wrapper = mountButton()

    await wrapper.get('[data-testid="open-terminal"]').trigger('click')
    await flushPromises()

    expect(openTerminal.mock.calls[0]![1]).toMatchObject({ provider: 'CLAUDE' })
    wrapper.unmount()
  })

  it('opens the provider the plan chose when the live session is only planning', async () => {
    setPreferredProvider('CLAUDE')
    useConsoleStore().steps = [{ ...step('OPEN'), startsSession: true, position: 0, sessionProvider: 'CODEX' } as TaskStep]
    useTerminalStore().terminals = [{ ...terminal(), mode: 'PLAN', provider: 'CLAUDE', worksSteps: false }]
    openTerminal.mockResolvedValue({ ...terminal(), provider: 'CODEX' })
    const wrapper = mountButton()

    expect(wrapper.get('[data-testid="open-terminal"]').attributes('aria-label')).toBe('Run here: opens the next session in Codex')
    await wrapper.get('[data-testid="open-terminal"]').trigger('click')
    await flushPromises()

    expect(openTerminal.mock.calls[0]![1]).toMatchObject({ provider: 'CODEX' })
    wrapper.unmount()
  })

  it('opens the queue dialog on the provider the plan gives the next session, which can still be changed', async () => {
    setPreferredProvider('CODEX')
    useConsoleStore().steps = [{ ...step('OPEN'), startsSession: true, position: 0, sessionProvider: 'CLAUDE' } as TaskStep]
    const wrapper = mountButton()

    await openQueueLaunch(wrapper)

    const checked = queueDialog().get('input[type="radio"]:checked')
    expect((checked.element as HTMLInputElement).value).toBe('CLAUDE')
    expect(queueDialog().get('[data-testid="queue-launch-planned"]').text()).toContain('The plan sets the next session to Claude Code')
    wrapper.unmount()
  })

  it('updates the Run here mark with the top bar when the plan stores no provider', async () => {
    setPreferredProvider('CODEX')
    useConsoleStore().steps = [{ ...step('OPEN'), startsSession: true, position: 0, sessionProvider: null } as TaskStep]
    const wrapper = mountButton()

    const button = wrapper.get('[data-testid="open-terminal"]')
    expect(button.get('svg[data-provider]').attributes('data-provider')).toBe('CODEX')

    setPreferredProvider('ANTIGRAVITY')
    await flushPromises()

    expect(button.get('svg[data-provider]').attributes('data-provider')).toBe('ANTIGRAVITY')
    expect(button.attributes('aria-label')).toBe('Run here in Antigravity')
    wrapper.unmount()
  })

  it('keeps the menu on the provider of a live session that works steps', async () => {
    setPreferredProvider('CODEX')
    useTerminalStore().terminals = [{ ...terminal(), kind: 'CHAT', mode: 'WORK', worksSteps: true }]
    const wrapper = mountButton()

    await wrapper.get('[data-testid="run-menu-arrow"]').trigger('click')

    expect(document.body.querySelector('[data-testid="run-menu-provider"]')?.textContent).toContain('With Claude Code')
    wrapper.unmount()
  })

  it('warns under Run in queue that the live session has to be closed first', async () => {
    useTerminalStore().terminals = [terminal()]
    const wrapper = mountButton()

    await wrapper.get('[data-testid="run-menu-arrow"]').trigger('click')

    expect(menuButton('run-in-queue').textContent).toContain('Close the live Claude Code Terminal before queueing this task.')
    wrapper.unmount()
  })

  it('splits the ways to run from the ways to prepare with one separator', async () => {
    installBothSessionProviders()
    const wrapper = mountButton()

    await wrapper.get('[data-testid="run-menu-arrow"]').trigger('click')

    const rows = [...document.body.querySelector('[data-testid="run-menu"]')!.children].map((row) =>
      row.getAttribute('role') === 'separator' ? '---' : row.textContent?.trim()
    )
    expect(rows).toEqual(['With Claude Code', 'Run in queue', '---', 'Discuss', 'Plan here'])
    wrapper.unmount()
  })

  it('shows a distinct decorative icon for each run action', async () => {
    const wrapper = mountButton()

    await wrapper.get('[data-testid="run-menu-arrow"]').trigger('click')

    const icons = ['run-in-queue', 'discuss', 'plan-here'].map((action) =>
      menuButton(action).querySelector('svg[aria-hidden="true"] path')?.getAttribute('d')
    )
    expect(icons.every(Boolean)).toBe(true)
    expect(new Set(icons).size).toBe(icons.length)
    wrapper.unmount()
  })

  it('walks the menu with the arrow keys straight over the separator', async () => {
    installBothSessionProviders()
    const wrapper = mount(OpenTerminalButton, {
      props: { taskId: TASK, folder: '/code/vega' },
      attachTo: document.body,
      global: { stubs: { RouterLink: RouterLinkStub } }
    })
    await wrapper.get('[data-testid="run-menu-arrow"]').trigger('click')
    const menu = document.body.querySelector<HTMLElement>('[data-testid="run-menu"]')!
    const press = (key: string): string | undefined => {
      menu.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
      return document.activeElement?.textContent?.trim()
    }

    menuButton('run-in-queue').focus()
    expect(press('ArrowDown')).toBe('Discuss')
    expect(press('ArrowUp')).toBe('Run in queue')
    expect(press('ArrowUp')).toBe('Plan here')
    wrapper.unmount()
  })

  it.each([
    { provider: 'CLAUDE', model: 'sonnet', effort: 'low', kind: 'CHAT', skipPermissions: true },
    { provider: 'CODEX', model: 'gpt-test', effort: 'xhigh', kind: 'CHAT', skipPermissions: false }
  ] as const)('runs with the global $provider preference', async (choices) => {
    installBothSessionProviders()
    setPreferredProvider(choices.provider)
    setPreferredModel('sonnet')
    setPreferredEffort('low')
    setPreferredSessionKind('chat')
    setSkipsPermissions(true)
    setCodexModel('gpt-test')
    setCodexEffort('xhigh')
    openTerminal.mockResolvedValue({ ...terminal(), provider: choices.provider, kind: choices.kind })
    const wrapper = mountButton()

    await wrapper.get('[data-testid="open-terminal"]').trigger('click')
    await flushPromises()

    expect(openTerminal).toHaveBeenCalledWith({ taskId: TASK }, expect.objectContaining(choices))
    wrapper.unmount()
  })

  it.each([
    { kind: 'TERMINAL', preferred: 'chat' },
    { kind: 'CHAT', preferred: 'terminal' }
  ] as const)('continues in the open planning $kind session instead of raising a launch conflict', async ({ kind, preferred }) => {
    setPreferredSessionKind(preferred)
    const planning: Terminal = { ...terminal(), mode: 'PLAN', kind, provider: 'CLAUDE', worksSteps: false }
    openTerminal.mockResolvedValue(planning)
    const console_ = useConsoleStore()
    console_.tasks = [checklistTask()]
    console_.steps = [step('OPEN')]
    useTerminalStore().terminals = [planning]
    const wrapper = mountButton()
    const button = wrapper.get('[data-testid="open-terminal"]')
    expect(button.attributes('data-phase')).toBe('idle')

    await button.trigger('click')
    await flushPromises()

    expect(openTerminal).toHaveBeenCalledWith({ taskId: TASK }, expect.objectContaining({ kind, provider: 'CLAUDE' }))
    expect(useTerminalStore().launchConflict).toBeNull()
    wrapper.unmount()
  })

  describe('on an idle planning chat', () => {
    const FINISHED: ChatEvent = {
      seq: 2,
      type: 'turnFinished',
      usage: { inputTokens: 1, cacheCreationInputTokens: 0, cacheReadInputTokens: 0, outputTokens: 1 },
      durationMs: 10,
      outcome: 'completed',
      costUsd: null,
      context: null
    }
    const planningChat: Terminal = { ...terminal(), mode: 'PLAN', kind: 'CHAT', worksSteps: false }

    function idlePlanningChat(): void {
      const console_ = useConsoleStore()
      console_.tasks = [checklistTask()]
      console_.steps = [step('OPEN')]
      useTerminalStore().terminals = [planningChat]
      useChatStore().ingest(planningChat.id, { seq: 1, type: 'userMessage', text: 'plan it' })
      useChatStore().ingest(planningChat.id, { ...FINISHED, seq: 2 })
    }

    it('works in the same chat from the accepted launch, before any step runs and before its event arrives', async () => {
      openTerminal.mockResolvedValue(planningChat)
      idlePlanningChat()
      const button = mountButton().get('[data-testid="open-terminal"]')
      expect(button.attributes('data-phase')).toBe('idle')

      await button.trigger('click')
      await vi.advanceTimersByTimeAsync(380 + 1200 + 8000)

      expect(openTerminal).toHaveBeenCalledWith({ taskId: TASK }, expect.objectContaining({ kind: 'CHAT' }))
      expect(useChatStore().timelineOf(planningChat.id).turn).toBe('working')
      expect(button.attributes('data-phase')).toBe('working')
    })

    it('returns to rest when the execution turn finishes', async () => {
      openTerminal.mockResolvedValue(planningChat)
      idlePlanningChat()
      const button = mountButton().get('[data-testid="open-terminal"]')
      await button.trigger('click')
      await vi.advanceTimersByTimeAsync(380 + 1200)

      useChatStore().ingest(planningChat.id, { seq: 3, type: 'userMessage', text: '/rk task:VG-1' })
      useChatStore().ingest(planningChat.id, { ...FINISHED, seq: 4 })
      await flushPromises()

      expect(useChatStore().timelineOf(planningChat.id).turn).toBe('idle')
      expect(button.attributes('data-phase')).toBe('idle')
    })

    it('keeps the key available while a planning turn works that Run here did not start', async () => {
      idlePlanningChat()
      useChatStore().ingest(planningChat.id, { seq: 3, type: 'userMessage', text: 'one more thing' })
      const button = mountButton().get('[data-testid="open-terminal"]')

      expect(useChatStore().timelineOf(planningChat.id).turn).toBe('working')
      expect(button.attributes('data-phase')).toBe('idle')
    })

    it('shows no work when the launch is refused', async () => {
      openTerminal.mockRejectedValue(new Error('no folder on disk'))
      idlePlanningChat()
      const button = mountButton().get('[data-testid="open-terminal"]')

      await button.trigger('click')
      await vi.advanceTimersByTimeAsync(380)

      expect(useChatStore().timelineOf(planningChat.id).turn).toBe('idle')
      expect(button.attributes('data-phase')).toBe('idle')
    })
  })

  it('uses the preferred kind when no session is open', async () => {
    setPreferredSessionKind('chat')
    openTerminal.mockResolvedValue({ ...terminal(), kind: 'CHAT' })
    const wrapper = mountButton()

    await wrapper.get('[data-testid="open-terminal"]').trigger('click')
    await flushPromises()

    expect(openTerminal).toHaveBeenCalledWith({ taskId: TASK }, expect.objectContaining({ kind: 'CHAT' }))
    wrapper.unmount()
  })

  it('confirms the queue override once through add and arm', async () => {
    setPreferredProvider('CODEX')
    useCodexStore().setup = { status: 'CLI_MISSING' }
    const choice = { model: 'sonnet', effort: 'high' }
    runTaskInQueue.mockResolvedValue(queueWith([{ ...queueItem(TASK, 0, 'RUNNING'), claudeOptions: choice }]))
    const toast = useToastStore()
    const wrapper = mountButton()

    await openQueueLaunch(wrapper)
    const dialog = queueDialog()
    expect(dialog.text()).toContain('Codex CLI is not installed.')
    expect(runTaskInQueue).not.toHaveBeenCalled()
    await dialog.get('input[value="CLAUDE"]').setValue(true)
    await flushPromises()
    await dialog.get('[data-testid="queue-launch-model"] select').setValue('sonnet')
    await dialog.get('[data-testid="queue-launch-effort"] select').setValue('high')
    const form = dialog.get('form')
    await Promise.all([form.trigger('submit'), form.trigger('submit')])
    await flushPromises()

    expect(runTaskInQueue).toHaveBeenCalledTimes(1)
    expect(runTaskInQueue).toHaveBeenCalledWith({ taskId: TASK, provider: 'CLAUDE', claudeOptions: choice })
    expect(openTerminal).not.toHaveBeenCalled()
    expect(toast.toasts[0]?.message).toBe('Started in the run queue')
    wrapper.unmount()
  })

  it('cancels without writing and restores the menu arrow focus', async () => {
    const wrapper = mountButton()
    await openQueueLaunch(wrapper)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()

    expect(document.querySelector('[data-testid="queue-launch-dialog"]')).toBeNull()
    expect(document.activeElement).toBe(wrapper.get('[data-testid="run-menu-arrow"]').element)
    expect(releaseOnRun).not.toHaveBeenCalled()
    expect(runTaskInQueue).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('adds and arms an Antigravity entry with the confirmed model and account effort', async () => {
    const antigravity = useAntigravityStore()
    antigravity.setup = { status: 'CONNECTED' }
    vi.spyOn(antigravity, 'loadModels').mockImplementation(async () => {
      antigravity.models = [{ model: 'gemini-fixture', displayName: 'Gemini fixture' }]
    })
    runTaskInQueue.mockResolvedValue(queueWith([]))
    const wrapper = mountButton()
    await openQueueLaunch(wrapper)

    const dialog = queueDialog()
    await dialog.get('input[value="ANTIGRAVITY"]').setValue(true)
    await flushPromises()
    await dialog.get('[data-testid="queue-launch-model"] select').setValue('gemini-fixture')
    expect(dialog.get('[data-testid="queue-launch-effort-hint"]').text()).toContain('It has no effort setting.')
    await confirmQueueLaunch()

    expect(runTaskInQueue).toHaveBeenCalledWith({
      taskId: TASK, provider: 'ANTIGRAVITY', antigravityOptions: { model: 'gemini-fixture', skipPermissions: false }
    })
    wrapper.unmount()
  })

  it('says how many places wait ahead of a task that has to wait its turn', async () => {
    const other = 't-2' as TaskId
    runTaskInQueue.mockResolvedValue(
      queueWith([queueItem(other, 0, 'RUNNING'), queueItem(other, 1, 'QUEUED'), queueItem(TASK, 2, 'QUEUED')])
    )
    const toast = useToastStore()
    const wrapper = mountButton()

    await openQueueLaunch(wrapper)
    await confirmQueueLaunch()

    expect(toast.toasts[0]?.message).toBe('Queued with Claude Code · 2 ahead')
    wrapper.unmount()
  })

  it('keeps launch choices and shows the refusal when the server refuses the request', async () => {
    runTaskInQueue.mockRejectedValue(new Error('Already in the queue'))
    const wrapper = mountButton()

    await openQueueLaunch(wrapper)
    await queueDialog().get('[data-testid="queue-launch-model"] select').setValue('sonnet')
    await confirmQueueLaunch()

    expect(queueDialog().get('[role="alert"]').text()).toContain('Already in the queue')
    expect(queueDialog().get<HTMLSelectElement>('[data-testid="queue-launch-model"] select').element.value).toBe('sonnet')
    wrapper.unmount()
  })

  it('closes an unstarted planning session on confirmation and submits its session id', async () => {
    const planning: Terminal = {
      ...terminal(),
      id: 'plan-1' as TerminalId,
      mode: 'PLAN',
      kind: 'CHAT',
      worksSteps: false
    }
    useTerminalStore().terminals = [planning]
    runTaskInQueue.mockResolvedValue(queueWith([queueItem(TASK, 0, 'RUNNING')]))
    const wrapper = mountButton()

    await wrapper.get('[data-testid="run-menu-arrow"]').trigger('click')
    expect(menuButton('run-in-queue').textContent).toContain('Closes the live Claude Code Chat planning session.')
    useConsoleStore().tasks = [checklistTask()]
    menuButton('run-in-queue').click()
    await flushPromises()

    const dialog = queueDialog()
    expect(dialog.get('[data-testid="queue-launch-handoff"]').text()).toContain('Claude Code Chat planning session is open.')
    expect(dialog.get('[data-testid="queue-launch-confirm"]').text()).toBe('Close session and start queue')
    await dialog.get('[data-testid="queue-launch-model"] select').setValue('sonnet')
    await confirmQueueLaunch()

    expect(runTaskInQueue).toHaveBeenCalledWith({
      taskId: TASK,
      planningSessionId: 'plan-1',
      provider: 'CLAUDE',
      claudeOptions: { model: 'sonnet', effort: null }
    })
    expect(fetchTerminals).toHaveBeenCalledTimes(1)
    expect(document.querySelector('[data-testid="queue-launch-dialog"]')).toBeNull()
    wrapper.unmount()
  })

  it('cancels a planning handoff without submitting a request', async () => {
    useTerminalStore().terminals = [{ ...terminal(), id: 'plan-2' as TerminalId, mode: 'PLAN', kind: 'CHAT', worksSteps: false }]
    const wrapper = mountButton()

    await openQueueLaunch(wrapper)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()

    expect(runTaskInQueue).not.toHaveBeenCalled()
    expect(document.querySelector('[data-testid="queue-launch-dialog"]')).toBeNull()
    wrapper.unmount()
  })

  it.each([
    { label: 'promoted plan session', session: { mode: 'PLAN' as const, worksSteps: true } },
    { label: 'discuss session', session: { mode: 'DISCUSS' as const, worksSteps: false } }
  ])('keeps blocking a $label in both the menu and dialog', async ({ session }) => {
    useTerminalStore().terminals = [{ ...terminal(), kind: 'CHAT', ...session }]
    const wrapper = mountButton()

    await wrapper.get('[data-testid="run-menu-arrow"]').trigger('click')
    expect(menuButton('run-in-queue').textContent).toContain('Close the live Claude Code Chat before queueing this task.')
    useConsoleStore().tasks = [checklistTask()]
    menuButton('run-in-queue').click()
    await flushPromises()

    const dialog = queueDialog()
    expect(dialog.find('[data-testid="queue-launch-handoff"]').exists()).toBe(false)
    expect(dialog.text()).toContain('Close the live Claude Code Chat before queueing this task.')
    expect(dialog.get('[data-testid="queue-launch-confirm"]').attributes('disabled')).toBeDefined()
    await confirmQueueLaunch()
    expect(runTaskInQueue).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('keeps the dialog open with chosen options when a stale planning handoff is refused', async () => {
    useTerminalStore().terminals = [{ ...terminal(), id: 'plan-stale' as TerminalId, mode: 'PLAN', kind: 'CHAT', worksSteps: false }]
    runTaskInQueue.mockRejectedValue(new Error('The live session changed before queueing.'))
    const wrapper = mountButton()

    await openQueueLaunch(wrapper)
    await queueDialog().get('[data-testid="queue-launch-model"] select').setValue('sonnet')
    await confirmQueueLaunch()

    expect(queueDialog().get('[role="alert"]').text()).toContain('The live session changed before queueing.')
    expect(queueDialog().get<HTMLSelectElement>('[data-testid="queue-launch-model"] select').element.value).toBe('sonnet')
    expect(fetchTerminals).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('asks for the project folder and does not queue when there is none', async () => {
    const toast = useToastStore()
    const wrapper = mountButton(null)

    await openQueueLaunch(wrapper)

    expect(runTaskInQueue).not.toHaveBeenCalled()
    expect(toast.toasts[0]?.message).toContain('folder')
    wrapper.unmount()
  })

  it('says nothing will run and does not queue when only drafts are left', async () => {
    const console_ = useConsoleStore()
    console_.tasks = [checklistTask()]
    console_.steps = [step('CLAIMED'), { ...step('DRAFT'), id: 's-2' as TaskStepId }]
    const wrapper = mountButton()

    await openQueueLaunch(wrapper)
    await confirmQueueLaunch()

    expect(runTaskInQueue).not.toHaveBeenCalled()
    expect(queueDialog().get('[role="alert"]').text()).toContain('Nothing to run')
    wrapper.unmount()
  })

  it('does nothing from the arrow while the key is busy', async () => {
    openTerminal.mockReturnValue(new Promise<Terminal>(() => undefined))
    const wrapper = mountButton()
    await wrapper.get('[data-testid="open-terminal"]').trigger('click')

    await wrapper.get('[data-testid="run-menu-arrow"]').trigger('click')

    expect(document.body.querySelector('[data-testid="run-menu"]')).toBeNull()
    wrapper.unmount()
  })
})

describe('planning from the Run here arrow', () => {
  function stepOf(id: string, state: TaskStep['state']): TaskStep {
    return { id: id as TaskStepId, taskId: TASK, state } as TaskStep
  }

  const planningMounts = new Set<{ unmount: () => void }>()

  function mountPlanning(folder: string | null = '/code/vega') {
    const wrapper = mount(OpenTerminalButton, {
      props: { taskId: TASK, folder },
      global: { stubs: { AppConfirm: true, RouterLink: RouterLinkStub }, renderStubDefaultSlot: true },
      attachTo: document.body
    })
    planningMounts.add(wrapper)
    return wrapper
  }

  async function choose(wrapper: ReturnType<typeof mountPlanning>, testid: string): Promise<void> {
    await wrapper.get('[data-testid="run-menu-arrow"]').trigger('click')
    menuButton(testid).click()
    await flushPromises()
  }

  function liveTerminal(): Terminal {
    return { ...terminal(), live: true }
  }

  beforeEach(() => {
    installStorage()
    setActivePinia(createPinia())
    openTerminal.mockReset()
    sendTerminalInput.mockReset()
  })

  afterEach(() => {
    planningMounts.forEach((wrapper) => wrapper.unmount())
    planningMounts.clear()
  })

  it('opens a planning session when none is live on the task, and stays on the view it is on', async () => {
    openTerminal.mockResolvedValue({ ...terminal(), id: 'term-2' as TerminalId })
    const openPane = vi.spyOn(useConsoleStore(), 'openTerminal')

    await choose(mountPlanning(), 'plan-here')

    expect(openTerminal).toHaveBeenCalledWith({ taskId: TASK }, expect.objectContaining({ mode: 'PLAN' }))
    expect(openPane).not.toHaveBeenCalled()
  })

  it('routes plan to the server when the task already has a session', async () => {
    const existing = liveTerminal()
    useTerminalStore().terminals = [existing]
    openTerminal.mockResolvedValue(existing)

    await choose(mountPlanning(null), 'plan-here')

    expect(openTerminal).toHaveBeenCalledWith({ taskId: TASK }, expect.objectContaining({ mode: 'PLAN', provider: 'CLAUDE' }))
    expect(sendTerminalInput).not.toHaveBeenCalled()
  })

  it('asks for the project folder instead of planning when there is neither a folder nor a session', async () => {
    const toast = useToastStore()

    await choose(mountPlanning(null), 'plan-here')

    expect(openTerminal).not.toHaveBeenCalled()
    expect(toast.toasts[0]?.message).toContain('folder')
  })

  it('offers the flow only while the task has no steps, and the replan only while a step can be replaced', async () => {
    const console_ = useConsoleStore()
    const offered = async (steps: TaskStep[]): Promise<string[]> => {
      console_.steps = steps
      const wrapper = mountPlanning()
      await wrapper.get('[data-testid="run-menu-arrow"]').trigger('click')
      const labels = menuLabels()
      wrapper.unmount()
      planningMounts.delete(wrapper)
      return labels
    }

    expect(await offered([])).toEqual(['Run in queue', 'Discuss', 'Plan here'])
    expect(await offered([stepOf('a', 'DONE'), stepOf('b', 'RUNNING')])).toEqual(['Run in queue', 'Discuss', 'Plan here'])
    expect(await offered([stepOf('a', 'DONE'), stepOf('b', 'OPEN')])).toEqual(['Run in queue', 'Discuss', 'Plan here', 'Replan'])
    expect(await offered([stepOf('a', 'DRAFT')])).toEqual(['Run in queue', 'Discuss', 'Plan here', 'Replan'])
  })

  it('opens a discussion when none is live on the task, says so, and stays on the view it is on', async () => {
    openTerminal.mockResolvedValue({ ...terminal(), id: 'term-2' as TerminalId })
    const openPane = vi.spyOn(useConsoleStore(), 'openTerminal')

    await choose(mountPlanning(), 'discuss')

    expect(openTerminal).toHaveBeenCalledWith({ taskId: TASK }, expect.objectContaining({ mode: 'DISCUSS' }))
    expect(openPane).not.toHaveBeenCalled()
    expect(useToastStore().toasts.map((toast) => toast.message)).toContain('Discussing. What you agree lands on the task.')
  })

  it('routes discuss to the server when the task already has a session', async () => {
    const existing = liveTerminal()
    useTerminalStore().terminals = [existing]
    openTerminal.mockResolvedValue(existing)

    await choose(mountPlanning(null), 'discuss')

    expect(openTerminal).toHaveBeenCalledWith({ taskId: TASK }, expect.objectContaining({ mode: 'DISCUSS', provider: 'CLAUDE' }))
    expect(sendTerminalInput).not.toHaveBeenCalled()
  })

  it('offers no separate way to plan a flow', async () => {
    const wrapper = mountPlanning()

    await wrapper.get('[data-testid="run-menu-arrow"]').trigger('click')

    expect(document.body.querySelector('[data-testid="plan-flow"]')).toBeNull()
    expect(menuLabels()).not.toContain('Plan a flow')
  })

  it.each([
    ['discuss', 'DISCUSS'],
    ['plan-here', 'PLAN']
  ] as const)('dispatches %s once with the global provider', async (testid, mode) => {
    setPreferredProvider('CODEX')
    openTerminal.mockResolvedValue({ ...terminal(), provider: 'CODEX' })
    const wrapper = mountPlanning()

    await choose(wrapper, testid)

    expect(openTerminal).toHaveBeenCalledTimes(1)
    expect(openTerminal).toHaveBeenCalledWith(
      { taskId: TASK },
      expect.objectContaining({ mode, provider: 'CODEX' })
    )
  })

  describe('replanning', () => {
    function withReplaceableSteps(count: number): void {
      useConsoleStore().steps = Array.from({ length: count }, (_, index) => stepOf(`s-${index}`, 'OPEN'))
    }

    it('asks before anything is deleted, saying how many steps go', async () => {
      withReplaceableSteps(3)
      const wrapper = mountPlanning()

      await choose(wrapper, 'replan')

      expect(wrapper.findComponent(AppConfirm).attributes('blast')).toContain('3 steps deleted')
      expect(openTerminal).not.toHaveBeenCalled()
      expect(sendTerminalInput).not.toHaveBeenCalled()
    })

    it('replans with the global provider', async () => {
      withReplaceableSteps(1)
      openTerminal.mockResolvedValue({ ...terminal(), provider: 'CODEX' })
      const wrapper = mountPlanning()
      setPreferredProvider('CODEX')

      await choose(wrapper, 'replan')
      await wrapper.findComponent(AppConfirm).vm.$emit('confirm')
      await flushPromises()

      expect(openTerminal).toHaveBeenCalledWith(
        { taskId: TASK },
        expect.objectContaining({ mode: 'REPLAN', provider: 'CODEX' })
      )
    })

    it('says one step in the singular', async () => {
      withReplaceableSteps(1)
      const wrapper = mountPlanning()

      await choose(wrapper, 'replan')

      expect(wrapper.findComponent(AppConfirm).attributes('blast')).toContain('1 step deleted')
    })

    it('opens a replan session once confirmed, with what the plan missed', async () => {
      withReplaceableSteps(2)
      openTerminal.mockResolvedValue({ ...terminal(), id: 'term-2' as TerminalId })
      const wrapper = mountPlanning()

      await choose(wrapper, 'replan')
      await wrapper.get('[data-testid="replan-message"]').setValue('also cover the csv export')
      await wrapper.findComponent(AppConfirm).vm.$emit('confirm')
      await flushPromises()

      expect(openTerminal).toHaveBeenCalledWith(
        { taskId: TASK },
        expect.objectContaining({ mode: 'REPLAN', request: 'also cover the csv export' })
      )
      expect(wrapper.findComponent(AppConfirm).exists()).toBe(false)
    })

    it('does nothing when the confirmation is dismissed', async () => {
      withReplaceableSteps(2)
      const wrapper = mountPlanning()

      await choose(wrapper, 'replan')
      await wrapper.findComponent(AppConfirm).vm.$emit('cancel')
      await flushPromises()

      expect(wrapper.findComponent(AppConfirm).exists()).toBe(false)
      expect(openTerminal).not.toHaveBeenCalled()
      expect(sendTerminalInput).not.toHaveBeenCalled()
    })
  })
})
