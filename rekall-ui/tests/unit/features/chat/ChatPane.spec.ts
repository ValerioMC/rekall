import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import ChatPane from '@/features/chat/components/ChatPane.vue'
import { useChatStore } from '@/features/chat/store/chat.store'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { setCodexEffort, setCodexModel, setPreferredProvider } from '@/common/config/session-launch'
import type { ChatEvent } from '@/features/chat/model/chat-event'
import { useConsoleStore } from '@/stores/console.store'
import type { Terminal } from '@/features/claude/model/terminal'
import type { ConnectionId, TaskId, TerminalId } from '@/model/branded'
import { CHAT_ID, MarkdownStub, chatSession } from './support'
import { taskFixture } from '../../support/taskFixture'
import { step } from '../project/project-task-fixtures'
import type { TaskStep } from '@/features/steps/model/task-step'
import { installStorage } from '../../support/memoryStorage'

const terminalApi = { fetchTerminals: vi.fn(), openTerminal: vi.fn(), closeTerminal: vi.fn() }

const chatApi = { sendMessage: vi.fn(), interrupt: vi.fn(), answerPermission: vi.fn() }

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
const OTHER = 't-2' as TaskId
const OTHER_CHAT = 'chat-2' as TerminalId
const LOOSE_CHAT = 'chat-9' as TerminalId

const Page = { render: () => null }

let pinia: Pinia
let router: Router
let pane: VueWrapper | null = null

function otherChat(): Terminal {
  return chatSession({ id: OTHER_CHAT, taskId: OTHER, taskTitle: 'Retry policy', anchors: 'task:t-2' })
}

function looseChat(): Terminal {
  return chatSession({ id: LOOSE_CHAT, taskId: null, taskCode: null, taskTitle: null, anchors: 'project:vega' })
}

/** The server's session list, which the store holds from startup and the view reads again. */
function sessions(...listed: Terminal[]): void {
  useTerminalStore().terminals = listed
  terminalApi.fetchTerminals.mockResolvedValue(listed)
}

async function mountPane(): Promise<VueWrapper> {
  await router.push('/console')
  pane = mount(ChatPane, {
    attachTo: document.body,
    global: { plugins: [pinia, router], stubs: { AppMarkdownEditor: MarkdownStub, TerminalConnectionChips: true } }
  })
  await flushPromises()
  return pane
}

function showChatOf(taskId: TaskId): void {
  useConsoleStore().selectTask(taskId)
  useConsoleStore().openChat()
}

describe('the full-size chat', () => {
  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
    installStorage()
    Object.values(terminalApi).forEach((mock) => mock.mockReset())
    terminalApi.closeTerminal.mockResolvedValue(undefined)
    Object.values(chatApi).forEach((mock) => mock.mockReset().mockResolvedValue(undefined))
    useChatStore().noteConnection({ connected: true, reconnecting: false })
    useConsoleStore().tasks = [
      { ...taskFixture(TASK), title: 'Report builder', projectRepoFolder: '/code/vega' },
      { ...taskFixture(OTHER), title: 'Retry policy' }
    ]
    router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/console', name: 'console', component: Page },
        { path: '/task/:id/:tab?', name: 'task', component: Page },
        { path: '/projects/:id?', name: 'project-detail', component: Page }
      ]
    })
  })

  afterEach(() => {
    pane?.unmount()
    pane = null
    document.body.innerHTML = ''
  })

  it('heads the task\'s chat with its title, state, provider and anchors, over the conversation', async () => {
    sessions(chatSession())
    showChatOf(TASK)

    const view = await mountPane()

    expect(view.get('[data-testid=chat-task-link]').text()).toBe('Report builder')
    expect(view.get('[data-testid=chat-task-link]').attributes('href')).toBe('/task/t-1/description')
    expect(view.get('[data-testid=chat-status]').text()).toBe('idle')
    expect(view.get('[data-testid=chat-header]').text()).toContain('Claude Code chat')
    expect(view.get('[data-testid=chat-header]').text()).toContain('project:vega task:report-builder')
    expect(view.find('[data-testid=chat-input]').exists()).toBe(true)
  })

  it('keeps the session settings and connection controls in the task header', async () => {
    sessions(chatSession({
      provider: 'CODEX',
      model: 'gpt-test',
      effort: 'high',
      skipPermissions: true,
      connections: [{ connectionId: 'c-1' as ConnectionId, label: 'repo', kind: 'GITHUB', credentialSet: true }]
    }))
    showChatOf(TASK)

    const view = await mountPane()

    const facts = view.get('[data-testid=chat-header] [data-testid=chat-facts]')
    expect(facts.text()).toContain('gpt-test')
    expect(facts.text()).toContain('high effort')
    expect(facts.get('[data-testid=chat-permissions]').text()).toBe('permissions skipped')
    expect(facts.find('terminal-connection-chips-stub').exists()).toBe(true)
    expect(view.findAll('[data-testid=chat-facts]')).toHaveLength(1)
  })

  describe('after Run here is accepted on an idle planning chat', () => {
    const FINISHED: ChatEvent = {
      seq: 3,
      type: 'turnFinished',
      usage: { inputTokens: 1, cacheCreationInputTokens: 0, cacheReadInputTokens: 0, outputTokens: 1 },
      durationMs: 10,
      outcome: 'completed',
      costUsd: null,
      context: null
    }

    async function mountPlanningChat(): Promise<VueWrapper> {
      sessions(chatSession({ mode: 'PLAN' }))
      showChatOf(TASK)
      const view = await mountPane()
      useChatStore().ingest(CHAT_ID, { seq: 1, type: 'userMessage', text: 'plan it' })
      useChatStore().ingest(CHAT_ID, { ...FINISHED, seq: 2 })
      await flushPromises()
      return view
    }

    it('reports working before the conversation event arrives, then follows the turn', async () => {
      const view = await mountPlanningChat()
      expect(view.get('[data-testid=chat-status]').text()).toBe('idle')

      useChatStore().beginExecution(CHAT_ID)
      await flushPromises()
      expect(view.get('[data-testid=chat-status]').text()).toBe('working')

      useChatStore().ingest(CHAT_ID, { seq: 3, type: 'userMessage', text: '/rk task:VG-1' })
      await flushPromises()
      expect(view.get('[data-testid=chat-status]').text()).toBe('working')

      useChatStore().ingest(CHAT_ID, { ...FINISHED, seq: 4 })
      await flushPromises()
      expect(view.get('[data-testid=chat-status]').text()).toBe('idle')
    })

    it('lets an approval, a lost connection or the end of the session outrank the launch', async () => {
      const view = await mountPlanningChat()
      useChatStore().beginExecution(CHAT_ID)

      useChatStore().noteConnection({ connected: false, reconnecting: true })
      await flushPromises()
      expect(view.get('[data-testid=chat-status]').text()).toBe('reconnecting')

      useChatStore().noteConnection({ connected: true, reconnecting: false })
      useChatStore().ingest(CHAT_ID, { seq: 3, type: 'permissionRequested', requestId: 'req-1', toolUseId: 'u1', name: 'Bash', input: { tool: 'bash', command: 'ls', description: null } })
      await flushPromises()
      expect(view.get('[data-testid=chat-status]').text()).toBe('waiting for approval')

      useChatStore().ingest(CHAT_ID, { seq: 4, type: 'ended', exitCode: 0, detail: '' })
      await flushPromises()
      expect(view.get('[data-testid=chat-status]').text()).toBe('ended')
    })

    it('is not undone by a session list read that is older than the launch', async () => {
      const view = await mountPlanningChat()
      useChatStore().beginExecution(CHAT_ID)

      await useTerminalStore().load()
      await flushPromises()

      expect(view.get('[data-testid=chat-status]').text()).toBe('working')
    })
  })

  it('updates the task header with context and cost after a turn', async () => {
    sessions(chatSession({ model: 'opus' }))
    showChatOf(TASK)
    const view = await mountPane()

    useChatStore().ingest(CHAT_ID, {
      seq: 1,
      type: 'turnFinished',
      usage: { inputTokens: 1, cacheCreationInputTokens: 0, cacheReadInputTokens: 0, outputTokens: 1 },
      durationMs: 10,
      outcome: 'completed',
      costUsd: 0.42,
      context: { usedTokens: 68_000, windowTokens: 200_000 }
    })
    await flushPromises()

    const facts = view.get('[data-testid=chat-header] [data-testid=chat-facts]').text()
    expect(facts).toContain('opus')
    expect(facts).toContain('permissions on')
    expect(view.get('[data-testid=chat-readout-context]').text()).toBe('context 34%')
    expect(view.get('[data-testid=chat-context-tokens]').text()).toBe('68,000 of 200,000 tokens')
    expect(view.get('[data-testid=chat-readout-cost]').text()).toBe('$0.42')
  })

  it('reads the session list when it appears and again when the task changes, moving to that task\'s chat', async () => {
    sessions(chatSession(), otherChat())
    showChatOf(TASK)
    const view = await mountPane()
    expect(terminalApi.fetchTerminals).toHaveBeenCalledTimes(1)

    showChatOf(OTHER)
    await flushPromises()

    expect(terminalApi.fetchTerminals).toHaveBeenCalledTimes(2)
    expect(view.get('[data-testid=chat-task-link]').text()).toBe('Retry policy')
    expect(useChatStore().activeChatId).toBe(OTHER_CHAT)
  })

  it('offers Run here on a task with no chat, never showing a chat of no task in its place', async () => {
    sessions(looseChat())
    useChatStore().select(LOOSE_CHAT)
    showChatOf(TASK)

    const view = await mountPane()

    expect(view.get('[data-testid=chat-empty]').text()).toContain('No chat session on this task')
    expect(view.get('[data-testid=chat-task-link]').text()).toBe('Report builder')
    expect(view.find('[data-testid=chat-status]').exists()).toBe(false)
    expect(view.find('[data-testid=chat-stop-session]').exists()).toBe(false)
  })

  it('updates the Run here mark and opens a chat with that provider', async () => {
    sessions()
    showChatOf(TASK)
    setPreferredProvider('CLAUDE')
    const view = await mountPane()
    const button = view.get('[data-testid=chat-open]')
    expect(button.get('svg[data-provider]').attributes('data-provider')).toBe('CLAUDE')

    setPreferredProvider('CODEX')
    await flushPromises()
    expect(button.get('svg[data-provider]').attributes('data-provider')).toBe('CODEX')
    terminalApi.openTerminal.mockResolvedValue(chatSession({ provider: 'CODEX' }))

    await button.trigger('click')
    await flushPromises()

    expect(terminalApi.openTerminal).toHaveBeenCalledWith({ taskId: TASK }, expect.objectContaining({ kind: 'CHAT', provider: 'CODEX' }))
    expect(view.find('[data-testid=chat-input]').exists()).toBe(true)
  })

  it('shows the terminal view of the task when Run here gets back a terminal', async () => {
    sessions()
    showChatOf(TASK)
    const view = await mountPane()
    terminalApi.openTerminal.mockResolvedValue(chatSession({ id: 'term-1' as TerminalId, kind: 'TERMINAL' }))

    await view.get('[data-testid=chat-open]').trigger('click')
    await flushPromises()

    expect(useConsoleStore().paneFocus).toBe('terminal')
    expect(useTerminalStore().activeTerminalId).toBe('term-1')
  })

  it('shows the empty view once the list is read and an ended chat has left it', async () => {
    sessions(chatSession())
    terminalApi.fetchTerminals.mockResolvedValue([])
    showChatOf(TASK)

    const view = await mountPane()

    expect(view.find('[data-testid=chat-empty]').exists()).toBe(true)
  })

  it('asks for the project folder first when there is none', async () => {
    sessions()
    showChatOf(OTHER)

    const view = await mountPane()

    expect(view.find('[data-testid=chat-open]').exists()).toBe(false)
    expect(view.find('[data-testid=chat-set-folder]').exists()).toBe(true)
  })

  it('moves to another live chat from the switcher, selecting its task', async () => {
    sessions(chatSession(), otherChat(), chatSession({ id: 'term-1' as TerminalId, taskId: 't-3' as TaskId, kind: 'TERMINAL' }))
    showChatOf(TASK)
    const view = await mountPane()

    expect(view.get('[data-testid=other-sessions]').text()).toBe('Sessions 2')
    await view.get('[data-testid=other-sessions]').trigger('click')
    await view.findAll('[data-testid=other-sessions-row]').find((row) => row.text().includes('· Chat'))!.trigger('click')
    await flushPromises()

    expect(useConsoleStore().selectedTaskId).toBe(OTHER)
    expect(useChatStore().activeChatId).toBe(OTHER_CHAT)
  })

  it('opens a terminal in the full-size pane from the chat switcher', async () => {
    const terminal = chatSession({ id: 'term-1' as TerminalId, taskId: OTHER, kind: 'TERMINAL' })
    sessions(chatSession(), terminal)
    showChatOf(TASK)
    const view = await mountPane()

    await view.get('[data-testid=other-sessions]').trigger('click')
    expect(view.get('[data-testid=other-sessions-row]').text()).toContain('· Terminal')
    await view.get('[data-testid=other-sessions-row]').trigger('click')
    await flushPromises()

    expect(useConsoleStore().selectedTaskId).toBe(OTHER)
    expect(useTerminalStore().activeTerminalId).toBe(terminal.id)
  })

  describe('the task\'s thread', () => {
    function startPlan(): void {
      useConsoleStore().steps = [
        { ...step('s1', TASK, 'RUNNING'), runningAt: '2026-12-12T09:00:00Z' } as TaskStep
      ]
    }

    it('reads a task with a live chat as its thread, with the plan beside it and the chat\'s own footer', async () => {
      startPlan()
      sessions(chatSession())
      showChatOf(TASK)

      const view = await mountPane()

      expect(view.find('[data-testid=task-thread]').exists()).toBe(true)
      expect(view.get('[data-testid=thread-milestone]').text()).toContain('Step 1 started')
      expect(view.find('[data-testid=thread-plan-rail]').exists()).toBe(true)
      expect(view.find('[data-testid=chat-input]').exists()).toBe(true)
    })

    it('reads a task whose plan has started but has no live chat as its thread, with a line to start one', async () => {
      startPlan()
      sessions()
      showChatOf(TASK)

      const view = await mountPane()

      expect(view.find('[data-testid=task-thread]').exists()).toBe(true)
      expect(view.find('[data-testid=chat-empty]').exists()).toBe(false)
      expect(view.get('[data-testid=thread-live-line]').text()).toContain('No session is live on this task')
      expect(view.get('[data-testid=thread-continue]').text()).toContain('Continue in a new Claude Code session')
    })

    it('leaves a chat on no task as it was', async () => {
      startPlan()
      sessions(looseChat())
      useConsoleStore().openProjectChat(LOOSE_CHAT)

      const view = await mountPane()

      expect(view.find('[data-testid=task-thread]').exists()).toBe(false)
      expect(view.find('[data-testid=chat-input]').exists()).toBe(true)
    })
  })

  it('shows a chat on no task under its project\'s name, which leads nowhere', async () => {
    sessions(looseChat())
    useConsoleStore().openProjectChat(LOOSE_CHAT)

    const view = await mountPane()

    expect(view.get('[data-testid=chat-header] h2').text()).toBe('Project vega')
    expect(view.find('[data-testid=chat-header] [data-testid=chat-facts]').exists()).toBe(false)
    expect(view.get('[data-testid=chat-facts]').text()).toContain('permissions on')
    expect(view.find('[data-testid=chat-task-link]').exists()).toBe(false)
    expect(view.find('[data-testid=chat-input]').exists()).toBe(true)
  })

  it('says a chat on no task has closed once the list no longer holds it', async () => {
    sessions()
    useConsoleStore().openProjectChat(LOOSE_CHAT)

    const view = await mountPane()

    expect(view.get('[data-testid=chat-closed]').text()).toContain('This chat session has closed')
  })

  async function confirmStop(view: VueWrapper): Promise<void> {
    await view.get('[data-testid=chat-stop-session]').trigger('click')
    expect(terminalApi.closeTerminal).not.toHaveBeenCalled()
    Array.from(document.querySelectorAll('button'))
      .find((button) => button.textContent?.trim() === 'Stop session' && button.closest('[role=alertdialog]'))
      ?.click()
    await flushPromises()
  }

  it('stays on the task with the empty view once its session is stopped', async () => {
    sessions(chatSession())
    showChatOf(TASK)
    const view = await mountPane()

    await confirmStop(view)

    expect(terminalApi.closeTerminal).toHaveBeenCalledWith(CHAT_ID)
    expect(view.find('[data-testid=chat-empty]').exists()).toBe(true)
    expect(router.currentRoute.value.name).toBe('console')
  })

  it('goes to the project\'s page once a chat on no task is stopped', async () => {
    sessions(looseChat())
    useConsoleStore().openProjectChat(LOOSE_CHAT)
    const view = await mountPane()

    await confirmStop(view)

    expect(terminalApi.closeTerminal).toHaveBeenCalledWith(LOOSE_CHAT)
    expect(router.currentRoute.value.fullPath).toBe('/projects/p-1')
  })

  it('marks Stop session busy while closing and moves to the empty state once finished', async () => {
    let finishClose: (() => void) | null = null
    terminalApi.closeTerminal.mockImplementationOnce(
      () => new Promise<void>((resolve) => (finishClose = resolve))
    )
    sessions(chatSession())
    showChatOf(TASK)
    const view = await mountPane()

    await confirmStop(view)

    const stopButton = view.get('[data-testid=chat-stop-session]')
    expect(stopButton.attributes('aria-busy')).toBe('true')
    expect(stopButton.attributes('disabled')).toBeDefined()

    finishClose!()
    await flushPromises()

    expect(view.find('[data-testid=chat-empty]').exists()).toBe(true)
  })

  describe('its conversation', () => {
    const BASH = { tool: 'bash', command: 'ls', description: null } as const

    async function mountConversation(): Promise<VueWrapper> {
      sessions(chatSession())
      showChatOf(TASK)
      return mountPane()
    }

    function ingest(event: ChatEvent): void {
      useChatStore().ingest(CHAT_ID, event)
    }

    function input(view: VueWrapper): HTMLTextAreaElement {
      return view.get('[data-testid=chat-input]').element as HTMLTextAreaElement
    }

    it('reads reconnecting while the followed stream is retried', async () => {
      const view = await mountConversation()

      useChatStore().noteConnection({ connected: false, reconnecting: true })
      await flushPromises()

      expect(view.get('[data-testid=chat-status]').text()).toBe('reconnecting')
      expect(view.find('[data-testid=chat-reconnecting]').exists()).toBe(true)
    })

    it('puts the keyboard in the message field when it opens', async () => {
      const view = await mountConversation()

      expect(document.activeElement).toBe(input(view))
    })

    it('sends the typed message through the store and clears the field', async () => {
      const view = await mountConversation()

      await view.get('[data-testid=chat-input]').setValue('hello')
      await view.get('[data-testid=chat-input]').trigger('keydown', { key: 'Enter' })
      await flushPromises()

      expect(chatApi.sendMessage).toHaveBeenCalledWith(CHAT_ID, 'hello')
      expect(input(view).value).toBe('')
    })

    it('keeps the text and says why when the send fails', async () => {
      chatApi.sendMessage.mockRejectedValue(new Error('Session is gone'))
      const view = await mountConversation()

      await view.get('[data-testid=chat-input]').setValue('hello')
      await view.get('[data-testid=chat-send]').trigger('click')
      await flushPromises()

      expect(input(view).value).toBe('hello')
      expect(view.get('[data-testid=chat-send-error]').text()).toBe('Session is gone')
    })

    it('stops the running turn through interrupt and shows Stopping until the turn ends', async () => {
      const view = await mountConversation()
      ingest({ seq: 1, type: 'userMessage', text: 'go' })
      await flushPromises()

      await view.get('[data-testid=chat-stop]').trigger('click')
      await flushPromises()
      expect(chatApi.interrupt).toHaveBeenCalledWith(CHAT_ID)
      expect(view.get('[data-testid=chat-stop]').text()).toBe('Stopping…')

      ingest({
        seq: 2,
        type: 'turnFinished',
        usage: { inputTokens: 1, cacheCreationInputTokens: 0, cacheReadInputTokens: 0, outputTokens: 1 },
        durationMs: 10,
        outcome: 'interrupted',
        costUsd: null,
        context: null
      })
      await flushPromises()
      expect(view.find('[data-testid=chat-stop]').exists()).toBe(false)
    })

    it('posts Allow, keeps the card disabled until the resolution arrives, then clears it', async () => {
      const view = await mountConversation()
      ingest({ seq: 1, type: 'permissionRequested', requestId: 'req-1', toolUseId: 'u1', name: 'Bash', input: BASH })
      await flushPromises()

      expect(view.get('[data-testid=chat-status]').text()).toBe('waiting for approval')
      expect(view.get('[data-testid=chat-input]').attributes('disabled')).toBeDefined()
      await view.get('[data-testid=thread-allow]').trigger('click')
      await flushPromises()

      expect(chatApi.answerPermission).toHaveBeenCalledWith(CHAT_ID, 'req-1', true)
      expect(view.get('[data-testid=thread-allow]').attributes('disabled')).toBeDefined()

      ingest({ seq: 2, type: 'permissionResolved', requestId: 'req-1', allowed: true })
      await flushPromises()
      expect(view.find('[data-testid=thread-approval]').exists()).toBe(false)
      expect(view.get('[data-testid=chat-input]').attributes('disabled')).toBeUndefined()
    })

    it('posts Deny, and shows a failed answer on the card', async () => {
      chatApi.answerPermission.mockRejectedValueOnce(new Error('Rekall is down'))
      const view = await mountConversation()
      ingest({ seq: 1, type: 'permissionRequested', requestId: 'req-1', toolUseId: 'u1', name: 'Bash', input: BASH })
      await flushPromises()

      await view.get('[data-testid=thread-deny]').trigger('click')
      await flushPromises()
      expect(view.get('[data-testid=thread-approval-error]').text()).toBe('Rekall is down')
      expect(view.get('[data-testid=thread-deny]').attributes('disabled')).toBeUndefined()

      await view.get('[data-testid=thread-deny]').trigger('click')
      await flushPromises()
      expect(chatApi.answerPermission).toHaveBeenLastCalledWith(CHAT_ID, 'req-1', false)
    })

    it('shows a read-only footer once the session ends', async () => {
      const view = await mountConversation()

      useTerminalStore().markEnded(CHAT_ID)
      await flushPromises()

      expect(view.get('[data-testid=chat-status]').text()).toBe('ended')
      expect(view.get('[data-testid=chat-input]').attributes('disabled')).toBeDefined()
      expect(view.get('[data-testid=thread-ended-footer]').text()).toBe('Session ended')
      expect(view.get('[data-testid=chat-input]').isVisible()).toBe(false)
    })
  })

  describe('Run here on a task with no chat', () => {
    async function pressRunHere(view: VueWrapper): Promise<void> {
      await view.get('[data-testid=chat-open]').trigger('click')
      await flushPromises()
    }

    it('opens with the preferred Codex options and shows the actual provider', async () => {
      setPreferredProvider('CODEX')
      setCodexModel('gpt-test')
      setCodexEffort('high')
      sessions()
      showChatOf(TASK)
      const view = await mountPane()
      terminalApi.openTerminal.mockResolvedValue(chatSession({ provider: 'CODEX' }))

      await pressRunHere(view)

      expect(terminalApi.openTerminal).toHaveBeenCalledWith({ taskId: TASK }, expect.objectContaining({
        provider: 'CODEX', kind: 'CHAT', model: 'gpt-test', effort: 'high', skipPermissions: false
      }))
      expect(view.get('[data-testid=chat-header]').text()).toContain('Codex chat')
      expect(view.get('[data-testid=chat-input]').attributes('aria-label')).toBe('Message to Codex')
    })

    it('opens with the provider the task was switched to', async () => {
      setPreferredProvider('CODEX')
      sessions()
      showChatOf(TASK)
      const view = await mountPane()
      terminalApi.openTerminal.mockResolvedValue(chatSession({ provider: 'CODEX' }))

      await pressRunHere(view)

      expect(terminalApi.openTerminal).toHaveBeenCalledWith({ taskId: TASK }, expect.objectContaining({ provider: 'CODEX' }))
    })
  })
})
