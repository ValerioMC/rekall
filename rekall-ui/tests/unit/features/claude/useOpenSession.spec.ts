import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { effectScope } from 'vue'
import { useChatStore } from '@/features/chat/store/chat.store'
import { useOpenSession } from '@/features/claude/composables/useOpenSession'
import { useOpenSessionInPane } from '@/features/claude/composables/useOpenSessionInPane'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useTalkStore } from '@/features/talk/store/talk.store'
import { useConsoleStore } from '@/stores/console.store'
import { asProjectSectionId, type ProjectId, type TaskId, type TerminalId } from '@/model/branded'
import { chatSession } from '../chat/support'
import { taskFixture } from '../../support/taskFixture'

const route = { name: 'projects', params: {}, query: {} }
const push = vi.fn()

vi.mock('vue-router', () => ({
  useRouter: () => ({ currentRoute: { value: route }, push })
}))

const TASK = 't-1' as TaskId
const TERMINAL = 'term-1' as TerminalId
const LOOSE = 'chat-9' as TerminalId

const terminal = chatSession({ id: TERMINAL, kind: 'TERMINAL' })

function open() {
  return effectScope().run(() => useOpenSession())!
}

describe('opening a session', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useConsoleStore().tasks = [taskFixture(TASK)]
    route.name = 'projects'
    push.mockReset()
  })

  it('takes a task\'s chat to the console, full-size', () => {
    open()(chatSession())

    expect([useConsoleStore().selectedTaskId, useConsoleStore().paneFocus]).toEqual([TASK, 'chat'])
    expect(push).toHaveBeenCalledWith({ name: 'console' })
  })

  it('takes a chat on no task there too, named by its session and with no task in view', () => {
    useConsoleStore().selectTask(TASK)

    open()(chatSession({ id: LOOSE, taskId: null }))

    expect(useConsoleStore().location).toMatchObject({ pane: 'chat', taskId: null, chatId: LOOSE })
    expect(useChatStore().activeChatId).toBe(LOOSE)
    expect(push).toHaveBeenCalledWith({ name: 'console' })
  })

  it('minimizes a floating terminal when a chat takes the screen', () => {
    useTerminalStore().float(TERMINAL)

    open()(chatSession())

    expect(useTerminalStore().floatingId).toBeNull()
  })

  it('floats a task\'s terminal over the page', () => {
    open()(terminal)

    expect(useTerminalStore().floatingId).toBe(TERMINAL)
    expect(push).not.toHaveBeenCalled()
  })

  it('shows a terminal full-size when a chat already is', () => {
    route.name = 'console'
    useConsoleStore().selectTask(TASK)
    useConsoleStore().openChat()

    open()(terminal)

    expect(useConsoleStore().paneFocus).toBe('terminal')
    expect(useTerminalStore().activeTerminalId).toBe(TERMINAL)
    expect(useTerminalStore().floatingId).toBeNull()
  })

  it.each([
    ['CONSOLIDATE', { path: '/projects/p-1/knowledge', query: { session: TERMINAL } }],
    ['ASSESS', { name: 'security', query: { project: 'p-1', session: TERMINAL } }],
    ['GENERATE', { name: 'diagrams', query: { session: TERMINAL } }]
  ] as const)('opens a %s terminal on no task in the sheet of its own screen', (mode, location) => {
    open()(chatSession({ id: TERMINAL, kind: 'TERMINAL', taskId: null, projectId: 'p-1' as ProjectId, mode }))

    expect(push).toHaveBeenCalledWith(expect.objectContaining(location))
  })

  describe('knowledge_page_discussion', () => {
    const discussion = { kind: 'page', id: asProjectSectionId('s-1') } as const

    it.each(['TERMINAL', 'CHAT'] as const)('opens a %s discussion beside its page, never full-size on the console', (kind) => {
      open()(chatSession({ id: TERMINAL, kind, taskId: null, projectId: 'p-1' as ProjectId, mode: 'DISCUSS_PAGE', discussion }))

      expect(push).toHaveBeenCalledWith({ path: '/projects/p-1/knowledge/page/s-1', query: { session: TERMINAL } })
      expect(useConsoleStore().paneFocus).not.toBe('chat')
    })
  })

  describe('a talk about a project’s knowledge', () => {
    const talk = chatSession({ id: LOOSE, taskId: null, projectId: 'p-1' as ProjectId, mode: 'DISCUSS_KNOWLEDGE' })
    const subject = { kind: 'knowledge', projectId: 'p-1' }

    it('opens its panel over the page, unfolded, from anywhere a session is opened', () => {
      useTalkStore().open({ kind: 'knowledge', projectId: 'p-1' as ProjectId })
      useTalkStore().fold()

      open()(talk)

      expect(useTalkStore()).toMatchObject({ subject, folded: false })
      expect(push).not.toHaveBeenCalled()
      expect(useConsoleStore().paneFocus).not.toBe('chat')
    })

    it('opens its panel from a session switcher too', () => {
      effectScope().run(() => useOpenSessionInPane())!(talk)

      expect(useTalkStore().subject).toEqual(subject)
      expect(push).not.toHaveBeenCalled()
    })

    it('keeps the sheet of the Knowledge tab when it runs in a terminal', () => {
      open()({ ...talk, kind: 'TERMINAL' })

      expect(useTalkStore().subject).toBeNull()
      expect(push).toHaveBeenCalledWith({ path: '/projects/p-1/knowledge', query: { session: LOOSE } })
    })
  })
})
