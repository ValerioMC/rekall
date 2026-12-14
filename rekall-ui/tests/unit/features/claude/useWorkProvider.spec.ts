import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { setPreferredProvider } from '@/common/config/session-launch'
import { useWorkProvider } from '@/features/claude/composables/useWorkProvider'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import type { SessionProvider } from '@/features/claude/model/session-provider'
import type { Terminal } from '@/features/claude/model/terminal'
import type { TaskStep } from '@/features/steps/model/task-step'
import { useConsoleStore } from '@/stores/console.store'
import type { TaskId, TaskStepId } from '@/model/branded'
import { installStorage } from '../../support/memoryStorage'

const TASK = 't-1' as TaskId

function opener(provider: SessionProvider | null): TaskStep {
  return { id: 'a' as TaskStepId, taskId: TASK, position: 0, state: 'OPEN', startsSession: true, sessionProvider: provider } as TaskStep
}

function session(fields: Partial<Terminal>): Terminal {
  return { id: 'term-1', taskId: TASK, provider: 'CLAUDE', live: true, worksSteps: false, ...fields } as unknown as Terminal
}

describe('useWorkProvider', () => {
  beforeEach(() => {
    installStorage()
    setActivePinia(createPinia())
    setPreferredProvider('ANTIGRAVITY')
  })

  it('lets the plan choose when the live session is not working steps', () => {
    useConsoleStore().steps = [opener('CODEX')]
    useTerminalStore().terminals = [session({ worksSteps: false })]

    expect(useWorkProvider(() => TASK).value).toBe('CODEX')
  })

  it('keeps the provider of a live session that works the steps', () => {
    useConsoleStore().steps = [opener('CODEX')]
    useTerminalStore().terminals = [session({ worksSteps: true })]

    expect(useWorkProvider(() => TASK).value).toBe('CLAUDE')
  })

  it('takes the plan, then the top bar, when no session is live', () => {
    useConsoleStore().steps = [opener('CODEX')]
    expect(useWorkProvider(() => TASK).value).toBe('CODEX')

    useConsoleStore().steps = [opener(null)]
    expect(useWorkProvider(() => TASK).value).toBe('ANTIGRAVITY')
  })

  it('ignores a session that is not live', () => {
    useConsoleStore().steps = [opener('CODEX')]
    useTerminalStore().terminals = [session({ worksSteps: true, live: false })]

    expect(useWorkProvider(() => TASK).value).toBe('CODEX')
  })
})
