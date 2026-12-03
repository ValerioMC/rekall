import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { setPreferredProvider } from '@/common/config/session-launch'
import { useRunProvider } from '@/features/claude/composables/useRunProvider'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import type { SessionProvider } from '@/features/claude/model/session-provider'
import type { Terminal } from '@/features/claude/model/terminal'
import type { TaskStep } from '@/features/steps/model/task-step'
import { useConsoleStore } from '@/stores/console.store'
import type { TaskId, TaskStepId } from '@/model/branded'
import { installStorage } from '../../support/memoryStorage'

const TASK = 't-1' as TaskId

function opener(id: string, position: number, provider: SessionProvider | null): TaskStep {
  return { id: id as TaskStepId, taskId: TASK, position, state: 'OPEN', startsSession: true, sessionProvider: provider } as TaskStep
}

describe('useRunProvider', () => {
  beforeEach(() => {
    installStorage()
    setActivePinia(createPinia())
    setPreferredProvider('CODEX')
  })

  it('takes the provider of the session that holds the next open step', () => {
    useConsoleStore().steps = [opener('a', 0, 'CLAUDE'), opener('b', 1, 'CODEX')]

    expect(useRunProvider(() => TASK).value).toBe('CLAUDE')
  })

  it('falls back to the top bar when the plan stores no provider, or the task has no steps', () => {
    useConsoleStore().steps = [opener('a', 0, null)]

    expect(useRunProvider(() => TASK).value).toBe('CODEX')
    expect(useRunProvider(() => 'other' as TaskId).value).toBe('CODEX')
  })

  it('keeps the provider of a live session over the plan', () => {
    useConsoleStore().steps = [opener('a', 0, 'CLAUDE')]
    useTerminalStore().terminals = [{ id: 'term-1', taskId: TASK, provider: 'ANTIGRAVITY', live: true } as unknown as Terminal]

    expect(useRunProvider(() => TASK).value).toBe('ANTIGRAVITY')
  })
})
