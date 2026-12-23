import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useStartTalk } from '@/features/talk/composables/useStartTalk'
import { useTalkStore } from '@/features/talk/store/talk.store'
import { setPreferredSessionKind } from '@/common/config/claude-launch'
import type { Project, Task } from '@/features/catalog/model/catalog'
import type { Terminal } from '@/features/claude/model/terminal'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useProjectSectionsStore } from '@/features/project/store/projectSections.store'
import type { TaskStep } from '@/features/steps/model/task-step'
import type { ProjectId } from '@/model/branded'
import { useConsoleStore } from '@/stores/console.store'
import { useToastStore } from '@/stores/toast.store'
import { chatSession } from '../chat/support'
import { installStorage } from '../../support/memoryStorage'
import { page } from '../knowledge/knowledge-fixtures'
import { ON_KNOWLEDGE, ON_TASK, PROJECT, TASK, projectSession, talkProject, talkTask } from './support'

const openTerminal = vi.hoisted(() => vi.fn())
const fetchProjectSections = vi.hoisted(() => vi.fn())

vi.mock('@/features/claude/api/terminal.api', () => ({
  fetchTerminals: vi.fn(async () => []),
  openTerminal,
  closeTerminal: vi.fn(),
  sendTerminalInput: vi.fn()
}))

vi.mock('@/features/project/api/project-sections.api', () => ({
  fetchProjectSections,
  fetchSectionContexts: vi.fn(async () => [])
}))

function startOn(over: Partial<Task> = {}) {
  useConsoleStore().tasks = [talkTask(over)]
  return useStartTalk(() => ON_TASK)
}

async function startOnKnowledge(over: Partial<Project> = {}, pages = [page('s-1', 'Voice dictation')]) {
  useConsoleStore().projects = [talkProject(over)]
  fetchProjectSections.mockResolvedValue(pages)
  await useProjectSectionsStore().load(PROJECT)
  return useStartTalk(() => ON_KNOWLEDGE)
}

describe('starting a talk', () => {
  beforeEach(() => {
    installStorage()
    setActivePinia(createPinia())
    openTerminal.mockReset()
  })

  it('joins a live discussion and sends nothing', async () => {
    useTerminalStore().upsert(chatSession({ mode: 'DISCUSS' }))

    await startOn().start()

    expect(useTalkStore().subject).toEqual(ON_TASK)
    expect(openTerminal).not.toHaveBeenCalled()
  })

  it('opens a chat in discuss mode even when the person prefers terminals', async () => {
    setPreferredSessionKind('terminal')
    openTerminal.mockResolvedValue(chatSession({ mode: 'DISCUSS' }))

    await startOn().start()

    expect(openTerminal).toHaveBeenCalledWith({ taskId: TASK }, expect.objectContaining({ kind: 'CHAT', mode: 'DISCUSS' }))
    expect(useTalkStore().subject).toEqual(ON_TASK)
  })

  it.each<[string, Partial<Task>, Terminal[], Partial<TaskStep>[], string]>([
    ['the project has no folder', { projectRepoFolder: null }, [], [], 'folder'],
    ['a session is at work', {}, [], [{ taskId: TASK, state: 'RUNNING' }], 'is working'],
    ['a terminal is open', {}, [chatSession({ kind: 'TERMINAL', mode: 'PLAN' })], [], 'terminal session']
  ])('refuses while %s', async (_name, task, sessions, steps, reason) => {
    useTerminalStore().terminals = sessions
    useConsoleStore().steps = steps as TaskStep[]
    const { refusal, start } = startOn(task)

    await start()

    expect(refusal.value).toContain(reason)
    expect(openTerminal).not.toHaveBeenCalled()
    expect(useTalkStore().subject).toBeNull()
  })

  it('floats the terminal a chat fell back to, says so and opens no panel', async () => {
    openTerminal.mockResolvedValue(chatSession({ kind: 'TERMINAL', mode: 'DISCUSS' }))

    await startOn().start()

    expect(useTalkStore().subject).toBeNull()
    expect(useTerminalStore().floatingId).toBe('chat-1')
    expect(useToastStore().toasts[0]?.message).toContain('Talk needs a chat')
  })
})

describe('starting a talk on a project’s knowledge', () => {
  beforeEach(() => {
    installStorage()
    setActivePinia(createPinia())
    openTerminal.mockReset()
  })

  it('joins the live knowledge discussion and sends nothing', async () => {
    useTerminalStore().upsert(projectSession())

    await (await startOnKnowledge()).start()

    expect(useTalkStore().subject).toEqual(ON_KNOWLEDGE)
    expect(openTerminal).not.toHaveBeenCalled()
  })

  it('opens a chat on the project even when the person prefers terminals', async () => {
    setPreferredSessionKind('terminal')
    openTerminal.mockResolvedValue(projectSession())

    await (await startOnKnowledge()).start()

    expect(openTerminal).toHaveBeenCalledWith({ projectId: PROJECT }, expect.objectContaining({ kind: 'CHAT', mode: 'DISCUSS_KNOWLEDGE' }))
    expect(useTalkStore().subject).toEqual(ON_KNOWLEDGE)
  })

  it.each<[string, Partial<Project>, number, Terminal[], string]>([
    ['the project has no folder', { repoFolder: null }, 1, [], 'Set this project’s folder in Settings'],
    ['it has no pages yet', {}, 0, [], 'need at least one page'],
    ['a restructure is open on it', {}, 1, [projectSession({ mode: 'CONSOLIDATE' })], 'Another session is open on this project'],
    ['a page of it is discussed', {}, 1, [projectSession({ mode: 'DISCUSS_PAGE' })], 'Another session is open on this project']
  ])('refuses while %s', async (_name, project, pageCount, sessions, reason) => {
    useTerminalStore().terminals = sessions
    const { refusal, start } = await startOnKnowledge(project, [page('s-1', 'Voice dictation')].slice(0, pageCount))

    await start()

    expect(refusal.value).toContain(reason)
    expect(openTerminal).not.toHaveBeenCalled()
    expect(useTalkStore().subject).toBeNull()
  })

  it('is not held back by a session on a task of the project, or on another project', async () => {
    useTerminalStore().terminals = [chatSession({ mode: 'WORK' }), projectSession({ mode: 'CONSOLIDATE', projectId: 'p-2' as ProjectId })]

    expect((await startOnKnowledge()).refusal.value).toBeNull()
  })

  it('floats the terminal a chat fell back to and names the knowledge base', async () => {
    openTerminal.mockResolvedValue(projectSession({ kind: 'TERMINAL' }))

    await (await startOnKnowledge()).start()

    expect(useTalkStore().subject).toBeNull()
    expect(useTerminalStore().floatingId).toBe('chat-1')
    expect(useToastStore().toasts[0]?.message).toContain('Discuss the knowledge base there')
  })
})
