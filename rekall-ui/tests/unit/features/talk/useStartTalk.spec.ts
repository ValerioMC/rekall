import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useStartTalk } from '@/features/talk/composables/useStartTalk'
import { useTalkStore } from '@/features/talk/store/talk.store'
import { setPreferredSessionKind } from '@/common/config/claude-launch'
import type { Task } from '@/features/catalog/model/catalog'
import type { Terminal } from '@/features/claude/model/terminal'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import type { TaskStep } from '@/features/steps/model/task-step'
import { useConsoleStore } from '@/stores/console.store'
import { useToastStore } from '@/stores/toast.store'
import { chatSession } from '../chat/support'
import { installStorage } from '../../support/memoryStorage'
import { TASK, talkTask } from './support'

const openTerminal = vi.hoisted(() => vi.fn())

vi.mock('@/features/claude/api/terminal.api', () => ({
  fetchTerminals: vi.fn(async () => []),
  openTerminal,
  closeTerminal: vi.fn(),
  sendTerminalInput: vi.fn()
}))

function startOn(over: Partial<Task> = {}) {
  const task = talkTask(over)
  useConsoleStore().tasks = [task]
  return useStartTalk(() => task)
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

    expect(useTalkStore().taskId).toBe(TASK)
    expect(openTerminal).not.toHaveBeenCalled()
  })

  it('opens a chat in discuss mode even when the person prefers terminals', async () => {
    setPreferredSessionKind('terminal')
    openTerminal.mockResolvedValue(chatSession({ mode: 'DISCUSS' }))

    await startOn().start()

    expect(openTerminal).toHaveBeenCalledWith({ taskId: TASK }, expect.objectContaining({ kind: 'CHAT', mode: 'DISCUSS' }))
    expect(useTalkStore().taskId).toBe(TASK)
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
    expect(useTalkStore().taskId).toBeNull()
  })

  it('floats the terminal a chat fell back to, says so and opens no panel', async () => {
    openTerminal.mockResolvedValue(chatSession({ kind: 'TERMINAL', mode: 'DISCUSS' }))

    await startOn().start()

    expect(useTalkStore().taskId).toBeNull()
    expect(useTerminalStore().floatingId).toBe('chat-1')
    expect(useToastStore().toasts[0]?.message).toContain('Talk needs a chat')
  })
})
